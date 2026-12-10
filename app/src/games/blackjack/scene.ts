/*
 * Phaser view for Blackjack. Rules, dealer AI and the table engine live in
 * logic.ts; campaign/progress in levels.ts/session.ts. This file draws the
 * felt, cards and chips and turns pointer, keyboard and touch-pad input into
 * table actions.
 */
import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  CHIPS,
  MIN_BET,
  SUIT_CHARS,
  handValue,
  rankText,
  type BlackjackState,
  type Card,
} from "./logic";
import { BlackjackSession, type BlackjackLevelResult } from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0b1120;
const PANEL = tokenColor("color-surface", "dark") ?? 0x171b23;
const EDGE = tokenColor("color-border", "dark") ?? 0x2b3340;
const TEXT = tokenValue("color-text", "dark") || "#e8ecf3";
const MUTED = tokenValue("color-text-muted", "dark") || "#9aa4b5";
const ACCENT = tokenColor("color-primary", "dark") ?? 0x34d399;
const DANGER = tokenColor("color-danger", "dark") ?? 0xf87171;

const FELT = 0x0f3d2e;
const FELT_EDGE = 0x1f6f4a;
const CARD_FACE = 0xf8fafc;
const CARD_EDGE = 0xcbd5e1;
const CARD_BACK = 0x312e81;
const CARD_BACK_INNER = 0x818cf8;
const CARD_RED = "#dc2626";
const CARD_BLACK = "#1c1917";

const RESULT_DELAY = 450;

export interface BlackjackSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

interface Metrics {
  width: number;
  height: number;
  unit: number;
  margin: number;
  tableTop: number;
  tableBottom: number;
  dealerTop: number;
  dealerCards: number;
  middleTop: number;
  playerTop: number;
  playerCards: number;
  controlsTop: number;
}

interface ButtonOptions {
  enabled?: boolean;
  variant?: "primary" | "danger" | "accent" | "ghost";
  size?: number;
}

export class BlackjackScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: BlackjackSceneHooks;
  private readonly session: BlackjackSession;

  private tableLayer: Phaser.GameObjects.Container | null = null;
  private dealerLayer: Phaser.GameObjects.Container | null = null;
  private playerLayer: Phaser.GameObjects.Container | null = null;
  private controlsLayer: Phaser.GameObjects.Container | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;

  private ready = false;
  private readonly timers = new Set<Phaser.Time.TimerEvent>();
  private toastTimer: Phaser.Time.TimerEvent | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, hooks: BlackjackSceneHooks) {
    super("blackjack");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new BlackjackSession(
      {
        onHud: () => this.refresh(),
        onLevelEnd: (result) => this.handleLevelEnd(result),
      },
      {
        later: (ms, fn) => this.later(ms, fn),
        clearTimers: () => this.clearTimers(),
      },
    );
  }

  /* -------------------------------- lifecycle ----------------------------- */

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.tableLayer = this.add.container(0, 0).setDepth(1);
    this.dealerLayer = this.add.container(0, 0).setDepth(2);
    this.playerLayer = this.add.container(0, 0).setDepth(3);
    this.controlsLayer = this.add.container(0, 0).setDepth(4);
    this.toastText = this.add
      .text(0, 0, "", {
        fontFamily: "monospace",
        fontSize: "12px",
        color: "#ffffff",
        backgroundColor: "#0f172a",
        padding: { left: 12, right: 12, top: 6, bottom: 6 },
        align: "center",
      })
      .setOrigin(0.5)
      .setDepth(20)
      .setVisible(false);

    this.bindInput();
    this.scale.on("resize", this.refresh, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.refresh, this);
      this.clearTimers();
      this.cancelResult();
      this.toastTimer?.remove(false);
      this.toastTimer = null;
      this.input.keyboard?.removeAllListeners();
    });

    this.ready = true;
    this.session.begin();
  }

  update(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (this.shell.consumePress(0, "deal")) this.primary();
    if (this.shell.consumePress(0, "hit")) this.hit();
    if (this.shell.consumePress(0, "stand")) this.stand();
    if (this.shell.consumePress(0, "double")) this.double();
    if (this.shell.consumePress(0, "hint")) this.showHint();
  }

  /* ------------------------------- public API ----------------------------- */

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.cancelResult();
    this.clearTimers();
    this.session.restart();
    this.refresh();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.cancelResult();
    this.clearTimers();
    this.session.next();
    this.refresh();
  }

  /* ------------------------------- cheat bridge ---------------------------- */

  get xrayEnabled(): boolean {
    return this.session.cheats.xray;
  }

  get peekEnabled(): boolean {
    return this.session.cheats.peek;
  }

  get rigArmed(): boolean {
    return this.session.cheats.rig;
  }

  toggleXrayCheat(): boolean {
    const on = !this.session.cheats.xray;
    this.session.setCheat("xray", on);
    return on;
  }

  togglePeekCheat(): boolean {
    const on = !this.session.cheats.peek;
    this.session.setCheat("peek", on);
    return on;
  }

  armRigCheat(): void {
    if (this.session.state?.phase !== "bet") {
      this.toast("Rig only works while placing a bet.");
      return;
    }
    this.session.setCheat("rig", true);
    this.toast("Next deal will be a blackjack.");
  }

  addMoneyCheat(): void {
    this.session.addMoney();
  }

  /* -------------------------------- helpers ------------------------------- */

  private later(ms: number, fn: () => void): void {
    const timer = this.time.delayedCall(ms, () => {
      this.timers.delete(timer);
      if (this.isFrozen()) {
        this.later(120, fn);
        return;
      }
      fn();
    });
    this.timers.add(timer);
  }

  private clearTimers(): void {
    for (const timer of this.timers) timer.remove(false);
    this.timers.clear();
  }

  private cancelResult(): void {
    this.resultTimer?.remove(false);
    this.resultTimer = null;
  }

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen();
  }

  private refresh(): void {
    if (!this.ready) return;
    this.render();
    this.updateHud();
  }

  private toast(message: string): void {
    const text = this.toastText;
    if (!text) return;
    this.toastTimer?.remove(false);
    text.setText(message).setVisible(true).setAlpha(1);
    text.setPosition(this.scale.width / 2, this.metrics().tableTop + 20);
    this.toastTimer = this.time.delayedCall(2200, () => {
      this.toastTimer = null;
      text.setVisible(false);
    });
  }

  /* --------------------------------- input -------------------------------- */

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    keyboard?.on("keydown-ONE", () => this.chip(CHIPS[0]));
    keyboard?.on("keydown-TWO", () => this.chip(CHIPS[1]));
    keyboard?.on("keydown-THREE", () => this.chip(CHIPS[2]));
    keyboard?.on("keydown-FOUR", () => this.chip(CHIPS[3]));
    keyboard?.on("keydown-X", () => this.clearBet());
    keyboard?.on("keydown-B", () => this.rebet());
    keyboard?.on("keydown-SPACE", (event: KeyboardEvent) => {
      event.preventDefault();
      this.primary();
    });
    keyboard?.on("keydown-ENTER", () => this.primary());
    keyboard?.on("keydown-S", () => this.stand());
    keyboard?.on("keydown-D", () => this.double());
    keyboard?.on("keydown-I", () => this.showHint());
    keyboard?.on("keydown-H", () => this.toggleHelp());
    keyboard?.on("keydown-C", () => this.toggleCheats());
    keyboard?.on("keydown-R", () => {
      if (!this.isFrozen()) this.restartLevel();
    });
    keyboard?.on("keydown-N", () => {
      if (this.isFrozen()) return;
      const state = this.session.state;
      if (state?.phase === "over" && state.levelCleared) this.nextLevel();
    });
  }

  private toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    if (this.shell.isDialogOpen()) return;
    this.hooks.onHelp();
  }

  private toggleCheats(): void {
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    if (this.shell.isDialogOpen()) return;
    this.hooks.onCheats();
  }

  /** Space/Enter: deal, hit or continue, depending on the phase. */
  private primary(): void {
    if (this.isFrozen()) return;
    const state = this.session.state;
    if (!state) return;
    if (state.phase === "bet") this.session.deal();
    else if (state.phase === "player") this.session.hit();
    else if (state.phase === "over") {
      if (state.levelCleared) this.nextLevel();
      else this.restartLevel();
    }
  }

  private chip(value: number): void {
    if (this.isFrozen()) return;
    this.session.placeChip(value);
  }

  private clearBet(): void {
    if (this.isFrozen()) return;
    this.session.clearBet();
  }

  private rebet(): void {
    if (this.isFrozen()) return;
    this.session.rebet();
  }

  private hit(): void {
    if (this.isFrozen()) return;
    this.session.hit();
  }

  private stand(): void {
    if (this.isFrozen()) return;
    this.session.stand();
  }

  private double(): void {
    if (this.isFrozen()) return;
    this.session.double();
  }

  private showHint(): void {
    if (this.isFrozen()) return;
    const hint = this.session.hint();
    this.toast(hint ? hint.text : "No decision to hint right now.");
  }

  /* -------------------------------- metrics ------------------------------- */

  private metrics(): Metrics {
    const width = this.scale.width;
    const height = this.scale.height;
    const unit = Math.max(0.7, Math.min(1.2, Math.min(width / 760, height / 620)));
    const margin = 10;
    const controlsHeight = 118 * unit;
    const controlsTop = height - controlsHeight;
    const tableTop = margin;
    const tableBottom = controlsTop - 6;
    const dealerTop = tableTop + 10 * unit;
    const dealerCards = dealerTop + 20 * unit;
    const playerHeight = 116 * unit;
    const playerTop = tableBottom - playerHeight;
    const playerCards = playerTop + 20 * unit;
    return {
      width,
      height,
      unit,
      margin,
      tableTop,
      tableBottom,
      dealerTop,
      dealerCards,
      middleTop: (dealerCards + playerTop) / 2,
      playerTop,
      playerCards,
      controlsTop,
    };
  }

  /* -------------------------------- render -------------------------------- */

  private render(): void {
    const state = this.session.state;
    if (!state || !this.ready) return;
    for (const layer of [this.tableLayer, this.dealerLayer, this.playerLayer, this.controlsLayer]) {
      layer?.removeAll(true);
    }
    const metrics = this.metrics();
    this.renderTable(state, metrics);
    this.renderDealer(state, metrics);
    this.renderPlayer(state, metrics);
    this.renderControls(state, metrics);
  }

  private text(
    layer: Phaser.GameObjects.Container,
    x: number,
    y: number,
    value: string,
    size: number,
    color: string,
    originX = 0,
    originY = 0,
  ): Phaser.GameObjects.Text {
    const label = this.add
      .text(x, y, value, {
        fontFamily: "monospace",
        fontSize: `${Math.max(9, Math.round(size))}px`,
        color,
      })
      .setOrigin(originX, originY);
    layer.add(label);
    return label;
  }

  private card(
    layer: Phaser.GameObjects.Container,
    x: number,
    y: number,
    width: number,
    height: number,
    card: Card | null,
    faceUp: boolean,
  ): void {
    const graphics = this.add.graphics();
    layer.add(graphics);
    const radius = Math.max(3, width * 0.09);
    if (!faceUp || !card) {
      graphics.fillStyle(CARD_BACK, 1);
      graphics.fillRoundedRect(x, y, width, height, radius);
      graphics.lineStyle(1.2, CARD_BACK_INNER, 0.9);
      graphics.strokeRoundedRect(x + width * 0.1, y + height * 0.07, width * 0.8, height * 0.86, radius * 0.7);
      graphics.fillStyle(CARD_BACK_INNER, 0.9);
      graphics.fillCircle(x + width / 2, y + height / 2, Math.max(3, width * 0.14));
      return;
    }

    graphics.fillStyle(CARD_FACE, 1);
    graphics.fillRoundedRect(x, y, width, height, radius);
    graphics.lineStyle(1.2, CARD_EDGE, 1);
    graphics.strokeRoundedRect(x, y, width, height, radius);

    const red = card.s === 1 || card.s === 2;
    const color = red ? CARD_RED : CARD_BLACK;
    const rank = this.add
      .text(x + width * 0.14, y + height * 0.05, rankText(card.r), {
        fontFamily: "monospace",
        fontSize: `${Math.max(9, Math.round(width * 0.3))}px`,
        fontStyle: "bold",
        color,
      })
      .setOrigin(0, 0);
    const suit = this.add
      .text(x + width / 2, y + height * 0.62, SUIT_CHARS[card.s] ?? "?", {
        fontFamily: "monospace",
        fontSize: `${Math.max(12, Math.round(width * 0.52))}px`,
        color,
      })
      .setOrigin(0.5);
    layer.add(rank);
    layer.add(suit);
  }

  private hand(
    layer: Phaser.GameObjects.Container,
    cards: readonly Card[],
    x: number,
    y: number,
    available: number,
    cardWidth: number,
    cardHeight: number,
    hideIndex: number,
    revealHidden: boolean,
  ): void {
    if (cards.length === 0) {
      const graphics = this.add.graphics();
      graphics.lineStyle(1, EDGE, 0.9);
      graphics.strokeRoundedRect(x, y, cardWidth, cardHeight, 5);
      graphics.strokeRoundedRect(x + cardWidth + 6, y, cardWidth, cardHeight, 5);
      layer.add(graphics);
      return;
    }
    const gap = 6;
    const step =
      cards.length > 1 ? Math.min(cardWidth + gap, Math.max(cardWidth * 0.35, (available - cardWidth) / (cards.length - 1))) : 0;
    cards.forEach((card, index) => {
      const faceUp = index !== hideIndex || revealHidden;
      this.card(layer, x + index * step, y, cardWidth, cardHeight, card, faceUp);
    });
  }

  private totalText(cards: readonly Card[], hideSecond: boolean): string {
    if (cards.length === 0) return "-";
    if (hideSecond && cards.length > 1) {
      const first = cards[0];
      return first ? `${handValue([first]).total} + ?` : "?";
    }
    const value = handValue(cards);
    if (value.total > 21) return `BUST ${value.total}`;
    if (value.soft) return `${value.total - 10}/${value.total}`;
    return String(value.total);
  }

  /* --------------------------------- table -------------------------------- */

  private renderTable(_state: BlackjackState, m: Metrics): void {
    const layer = this.tableLayer;
    if (!layer) return;
    const x = m.margin;
    const y = m.tableTop;
    const width = m.width - m.margin * 2;
    const height = m.tableBottom - m.tableTop;

    const felt = this.add.graphics();
    felt.fillStyle(FELT, 0.92);
    felt.fillRoundedRect(x, y, width, height, 16);
    felt.lineStyle(1.4, FELT_EDGE, 0.9);
    felt.strokeRoundedRect(x, y, width, height, 16);
    felt.lineStyle(1, 0xffffff, 0.06);
    felt.strokeRoundedRect(x + 8, y + 8, width - 16, height - 16, 12);
    layer.add(felt);

    // Table legend along the top edge of the felt.
    this.text(layer, x + width / 2, y + 6 * m.unit, "BLACKJACK  \u00b7  PAYS 3:2  \u00b7  DEALER STANDS ON 17", 9 * m.unit, MUTED, 0.5);
  }

  /* --------------------------------- dealer -------------------------------- */

  private renderDealer(state: BlackjackState, m: Metrics): void {
    const layer = this.dealerLayer;
    if (!layer) return;
    const dealer = state.dealer;
    const hideHole = !dealer.revealed && !state.cheats.xray;
    const cardWidth = 52 * m.unit;
    const cardHeight = cardWidth * 1.4;
    const cardsWidth = Math.min(m.width - m.margin * 4, 420 * m.unit);
    const startX = (m.width - cardsWidth) / 2;

    this.text(layer, m.width / 2, m.dealerTop, "DEALER", 10 * m.unit, MUTED, 0.5);
    const badge = this.totalText(dealer.cards, hideHole);
    this.text(layer, m.width / 2, m.dealerTop + 12 * m.unit, badge, 11 * m.unit, TEXT, 0.5);
    if (hideHole && state.cheats.xray) {
      this.text(layer, m.width / 2 + 54 * m.unit, m.dealerTop + 12 * m.unit, "X-RAY", 9 * m.unit, "#6ee7b7", 0.5);
    }
    this.hand(layer, dealer.cards, startX, m.dealerCards, cardsWidth, cardWidth, cardHeight, 1, hideHole ? false : true);
  }

  /* --------------------------------- player -------------------------------- */

  private renderPlayer(state: BlackjackState, m: Metrics): void {
    const layer = this.playerLayer;
    if (!layer) return;
    const player = state.player;
    const cardWidth = 54 * m.unit;
    const cardHeight = cardWidth * 1.4;
    const cardsWidth = Math.min(m.width - m.margin * 4, 360 * m.unit);
    const startX = (m.width - cardsWidth) / 2;

    const tags: string[] = [];
    if (player.doubled) tags.push("2X");
    if (state.phase === "bet" && player.ready) tags.push("READY");
    if (player.out) tags.push("OUT");
    const label = `YOU${tags.length ? ` \u00b7 ${tags.join(" \u00b7 ")}` : ""}`;
    this.text(layer, m.width / 2, m.playerTop, label, 10 * m.unit, "#a7f3d0", 0.5);
    this.text(layer, m.width / 2, m.playerTop + 12 * m.unit, this.totalText(player.cards, false), 11 * m.unit, TEXT, 0.5);

    this.hand(layer, player.cards, startX, m.playerCards, cardsWidth, cardWidth, cardHeight, -1, true);

    const statsY = m.playerCards + cardHeight + 4 * m.unit;
    const shownBet = state.phase === "bet" ? player.bet : player.stake;
    this.text(
      layer,
      m.width / 2,
      statsY,
      `Bank $${player.bank}  \u00b7  Bet $${shownBet}  \u00b7  ${player.wins}W ${player.losses}L`,
      10 * m.unit,
      MUTED,
      0.5,
    );
    if (player.result) {
      const color = player.result.kind === "win" ? "#34d399" : player.result.kind === "lose" ? "#f87171" : "#fcd34d";
      this.text(layer, m.width / 2, statsY + 12 * m.unit, player.result.text, 11 * m.unit, color, 0.5);
    }
  }

  /* -------------------------------- controls ------------------------------- */

  private renderControls(state: BlackjackState, m: Metrics): void {
    const layer = this.controlsLayer;
    if (!layer) return;
    const unit = m.unit;
    const x = m.margin + 6 * unit;
    const width = m.width - (m.margin + 6 * unit) * 2;
    const y = m.controlsTop + 4 * unit;
    const player = state.player;

    // Middle strip: shoe, round, message, peek.
    const roundsLeft = Math.max(0, state.maxRounds - state.roundsDealt);
    const shoeLine =
      `SHOE ${state.shoe.length}  \u00b7  ROUND ${state.roundsDealt}/${state.maxRounds} (${roundsLeft} LEFT)` +
      (state.cheats.rig ? "  \u00b7  RIGGED" : "");
    this.text(layer, m.width / 2, m.middleTop, shoeLine, 9 * m.unit, MUTED, 0.5);
    const nextCard = state.cheats.peek ? this.session.state?.shoe[state.shoe.length - 1] : undefined;
    if (nextCard) {
      this.text(
        layer,
        m.width / 2,
        m.middleTop + 12 * unit,
        `NEXT ${rankText(nextCard.r)}${SUIT_CHARS[nextCard.s] ?? "?"}`,
        10 * unit,
        "#fcd34d",
        0.5,
      );
    }
    if (state.msg) {
      this.text(layer, m.width / 2, m.middleTop + (nextCard ? 28 : 14) * unit, state.msg, 10.5 * unit, TEXT, 0.5);
    }

    if (state.phase === "bet") {
      this.renderBetControls(state, m, layer, x, y, width);
      return;
    }
    if (state.phase === "player" && state.turn === 0 && !player.done) {
      this.renderPlayControls(m, layer, x, y, width);
      return;
    }

    const message =
      state.phase === "dealer"
        ? "Dealer plays\u2026"
        : state.phase === "settle"
          ? "Next hand\u2026"
          : state.phase === "over"
            ? state.levelCleared
              ? "Level cleared - continue from the result dialog."
              : "Target missed - retry from the result dialog."
            : "Waiting\u2026";
    this.text(layer, m.width / 2, y + 44 * unit, message, 12 * unit, MUTED, 0.5);
  }

  private renderBetControls(
    state: BlackjackState,
    m: Metrics,
    layer: Phaser.GameObjects.Container,
    x: number,
    y: number,
    width: number,
  ): void {
    const unit = m.unit;
    const player = state.player;
    if (player.out) {
      this.text(layer, m.width / 2, y + 40 * unit, "You are out of chips.", 12 * unit, MUTED, 0.5);
      return;
    }
    const radius = 19 * unit;
    const gap = 14 * unit;
    const rowWidth = CHIPS.length * radius * 2 + (CHIPS.length - 1) * gap;
    const startX = (m.width - rowWidth) / 2 + radius;
    CHIPS.forEach((value, index) => {
      const enabled = !player.ready && player.bet + value <= player.bank;
      this.chipButton(layer, startX + index * (radius * 2 + gap), y + radius + 2 * unit, radius, value, enabled, () =>
        this.chip(value),
      );
    });

    const buttonY = y + radius * 2 + 12 * unit;
    const buttonHeight = 34 * unit;
    const buttonGap = 6 * unit;
    const smallWidth = (width - buttonGap * 2) * 0.28;
    const dealWidth = width - smallWidth * 2 - buttonGap * 2;
    const canRebet = !player.ready && player.lastBet > 0 && player.lastBet <= player.bank;
    this.button(layer, x, buttonY, smallWidth, buttonHeight, `Clear $${player.bet}`, () => this.clearBet(), {
      enabled: Boolean(player.bet) && !player.ready,
      size: 10 * unit,
    });
    this.button(layer, x + smallWidth + buttonGap, buttonY, smallWidth, buttonHeight, "Rebet", () => this.rebet(), {
      enabled: canRebet,
      size: 10 * unit,
    });
    this.button(
      layer,
      x + (smallWidth + buttonGap) * 2,
      buttonY,
      dealWidth,
      buttonHeight,
      player.ready ? "Dealing\u2026" : player.bet >= MIN_BET ? `Deal $${player.bet}` : `Bet $${MIN_BET}+`,
      () => this.primary(),
      { enabled: player.bet >= MIN_BET && !player.ready, variant: "primary", size: 11.5 * unit },
    );
  }

  private renderPlayControls(
    m: Metrics,
    layer: Phaser.GameObjects.Container,
    x: number,
    y: number,
    width: number,
  ): void {
    const unit = m.unit;
    const hint = this.session.hint();
    const buttonGap = 6 * unit;
    const buttonWidth = (width - buttonGap * 3) / 4;
    const buttonY = y + 30 * unit;
    const buttonHeight = 34 * unit;
    if (hint) this.text(layer, m.width / 2, y + 8 * unit, hint.text, 10.5 * unit, "#fcd34d", 0.5);
    this.button(layer, x, buttonY, buttonWidth, buttonHeight, "Hit", () => this.hit(), {
      enabled: true,
      variant: hint?.action === "hit" ? "primary" : "ghost",
      size: 11 * unit,
    });
    this.button(layer, x + buttonWidth + buttonGap, buttonY, buttonWidth, buttonHeight, "Stand", () => this.stand(), {
      enabled: true,
      variant: hint?.action === "stand" ? "primary" : "ghost",
      size: 11 * unit,
    });
    this.button(
      layer,
      x + (buttonWidth + buttonGap) * 2,
      buttonY,
      buttonWidth,
      buttonHeight,
      "Double",
      () => this.double(),
      {
        enabled: this.session.canDouble,
        variant: hint?.action === "double" ? "accent" : "ghost",
        size: 11 * unit,
      },
    );
    this.button(layer, x + (buttonWidth + buttonGap) * 3, buttonY, buttonWidth, buttonHeight, "Hint", () => this.showHint(), {
      enabled: true,
      variant: "ghost",
      size: 11 * unit,
    });
  }

  private button(
    layer: Phaser.GameObjects.Container,
    x: number,
    y: number,
    width: number,
    height: number,
    label: string,
    onClick: () => void,
    options: ButtonOptions = {},
  ): void {
    const enabled = options.enabled ?? true;
    const variant = options.variant ?? "ghost";
    const fill =
      variant === "primary" ? ACCENT : variant === "danger" ? 0x7f1d1d : variant === "accent" ? 0x1e3a8a : PANEL;
    const edge = variant === "danger" ? DANGER : variant === "accent" ? ACCENT : EDGE;
    const graphics = this.add.graphics();
    graphics.fillStyle(fill, enabled ? 0.95 : 0.4);
    graphics.fillRoundedRect(x, y, width, height, 7);
    graphics.lineStyle(1.3, edge, enabled ? 1 : 0.4);
    graphics.strokeRoundedRect(x, y, width, height, 7);
    layer.add(graphics);
    const text = this.text(
      layer,
      x + width / 2,
      y + height / 2,
      label,
      options.size ?? 11,
      enabled ? "#ffffff" : MUTED,
      0.5,
      0.5,
    );
    if (!enabled) text.setAlpha(0.6);
    if (enabled) {
      const zone = this.add.zone(x, y, width, height).setOrigin(0).setInteractive({ useHandCursor: true });
      zone.on("pointerdown", onClick);
      layer.add(zone);
    }
  }

  private chipButton(
    layer: Phaser.GameObjects.Container,
    x: number,
    y: number,
    radius: number,
    amount: number,
    enabled: boolean,
    onClick: () => void,
  ): void {
    const color = amount >= 100 ? 0x8b5cf6 : amount >= 50 ? 0xef4444 : amount >= 25 ? 0x10b981 : 0x3b82f6;
    const graphics = this.add.graphics();
    graphics.fillStyle(color, enabled ? 1 : 0.35);
    graphics.fillCircle(x, y, radius);
    graphics.lineStyle(2.2, 0xffffff, enabled ? 0.85 : 0.3);
    graphics.strokeCircle(x, y, radius * 0.72);
    layer.add(graphics);
    this.text(layer, x, y, String(amount), Math.max(8, radius * 0.62), enabled ? "#ffffff" : "#94a3b8", 0.5, 0.5);
    if (enabled) {
      const zone = this.add
        .zone(x - radius, y - radius, radius * 2, radius * 2)
        .setOrigin(0)
        .setInteractive({ useHandCursor: true });
      zone.on("pointerdown", onClick);
      layer.add(zone);
    }
  }

  /* ---------------------------------- HUD --------------------------------- */

  private updateHud(): void {
    const state = this.session.state;
    const player = state?.player;
    this.shell.setChip("level", this.session.levelChip);
    this.shell.setChip("bank", player ? `$${player.bank}` : "-");
    this.shell.setChip("bet", player ? `$${state && state.phase === "bet" ? player.bet : player.stake}` : "-");
    this.shell.setChip("target", state ? `$${state.target}` : "-");
    this.shell.setChip("round", state ? `${state.roundsDealt}/${state.maxRounds}` : "-");
    this.shell.setChip("shoe", state ? String(state.shoe.length) : "-");
    this.shell.setChip("best", this.session.bestBank > 0 ? `$${this.session.bestBank}` : "-");
  }

  /* --------------------------------- result -------------------------------- */

  private handleLevelEnd(result: BlackjackLevelResult): void {
    this.updateHud();
    this.cancelResult();
    this.resultTimer = this.time.delayedCall(RESULT_DELAY, () => {
      this.resultTimer = null;
      if (!this.ready) return;
      this.showResult(result);
    });
  }

  private showResult(result: BlackjackLevelResult): void {
    const title = result.cleared
      ? result.cheated
        ? "Level cleared with cheats"
        : result.newBest
          ? "New best bank!"
          : "Level cleared!"
      : "Level failed";
    const player = this.session.state?.player;
    const parts = [
      `Level ${result.level}: bank $${result.bank} / target $${result.target}.`,
      `${result.rounds}/${result.maxRounds} rounds played.`,
    ];
    if (player) parts.push(`${player.wins}W ${player.losses}L.`);
    parts.push(`Best bank $${result.bestBank} \u00b7 best level ${result.bestLevel}.`);
    if (result.cheated) parts.push("Cheat run - best score was not saved.");
    const actions: DialogAction[] = result.cleared
      ? [
          { label: "Replay", onClick: () => this.restartLevel() },
          { label: "Next level", variant: "primary", onClick: () => this.nextLevel() },
        ]
      : [
          { label: "Retry level", variant: "primary", onClick: () => this.restartLevel() },
          {
            label: "Level 1",
            onClick: () => {
              this.session.startAt(1);
              this.refresh();
            },
          },
        ];
    this.shell.showDialog("result", { title, body: parts.join(" "), actions });
  }
}

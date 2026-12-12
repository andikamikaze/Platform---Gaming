/*
 * Phaser view for Poker (Texas Hold'em campaign). Rules, AI and the table
 * engine live in logic.ts; campaign/progress in levels.ts/session.ts. This
 * file draws the table and turns pointer, keyboard and touch-pad input into
 * table actions.
 */
import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  STAGE_LABEL,
  SUIT_CHARS,
  adviceFor,
  describeHand,
  rankText,
  type Card,
  type LegalMoves,
  type PokerState,
} from "./logic";
import { levelLabel } from "./levels";
import { PokerSession, type PokerLevelResult } from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const PANEL = tokenColor("color-surface", "dark") ?? 0x171b23;
const EDGE = tokenColor("color-border", "dark") ?? 0x2b3340;
const TEXT = tokenValue("color-text", "dark") || "#e8ecf3";
const MUTED = tokenValue("color-text-muted", "dark") || "#9aa4b5";
const ACCENT = tokenColor("color-primary", "dark") ?? 0x7aa7ff;
const DANGER = tokenColor("color-danger", "dark") ?? 0xf87171;

const FELT = 0x14532d;
const FELT_EDGE = 0x166534;
const CARD_FACE = 0xf8fafc;
const CARD_EDGE = 0xcbd5e1;
const CARD_BACK = 0x1e3a8a;
const CARD_BACK_INNER = 0x3b82f6;
const CARD_RED = "#dc2626";
const CARD_BLACK = "#0f172a";

const RESULT_DELAY = 480;

export interface PokerSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

interface Metrics {
  width: number;
  height: number;
  unit: number;
  margin: number;
  seatTop: number;
  seatHeight: number;
  tableTop: number;
  tableBottom: number;
  meTop: number;
  meHeight: number;
  controlsTop: number;
}

interface ButtonOptions {
  enabled?: boolean;
  variant?: "primary" | "danger" | "accent" | "ghost";
  size?: number;
}

export class PokerScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: PokerSceneHooks;
  readonly session: PokerSession;

  private seatsLayer: Phaser.GameObjects.Container | null = null;
  private tableLayer: Phaser.GameObjects.Container | null = null;
  private meLayer: Phaser.GameObjects.Container | null = null;
  private controlsLayer: Phaser.GameObjects.Container | null = null;
  private bannerLayer: Phaser.GameObjects.Container | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;

  private ready = false;
  private raiseValue = 0;
  private lastTurnKey = "";
  private draggingRaise = false;
  private knobGraphics: Phaser.GameObjects.Graphics | null = null;
  private knobGeometry = { x: 0, y: 0, width: 1, min: 0, max: 1 };
  private raiseLabel: Phaser.GameObjects.Text | null = null;
  private raiseButtonText: Phaser.GameObjects.Text | null = null;

  private readonly timers = new Set<Phaser.Time.TimerEvent>();
  private toastTimer: Phaser.Time.TimerEvent | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, hooks: PokerSceneHooks) {
    super("poker");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new PokerSession(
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
    this.seatsLayer = this.add.container(0, 0).setDepth(2);
    this.meLayer = this.add.container(0, 0).setDepth(3);
    this.controlsLayer = this.add.container(0, 0).setDepth(4);
    this.bannerLayer = this.add.container(0, 0).setDepth(5);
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
    this.input.on("pointerup", this.releaseRaiseDrag, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.refresh, this);
      this.input.off("pointerup", this.releaseRaiseDrag, this);
      this.clearTimers();
      this.resultTimer?.remove(false);
      this.resultTimer = null;
      this.toastTimer?.remove(false);
      this.toastTimer = null;
      this.input.keyboard?.removeAllListeners();
    });

    this.ready = true;
    this.session.begin();
  }

  update(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (this.shell.consumePress(0, "fold")) this.humanAct("fold");
    if (this.shell.consumePress(0, "call")) this.humanAct("call");
    if (this.shell.consumePress(0, "raise")) this.humanAct("raise", this.raiseValue);
    if (this.shell.consumePress(0, "allin")) this.humanAct("allin");
    if (this.shell.consumePress(0, "next")) this.next();
  }

  /* ------------------------------- public API ----------------------------- */

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.cancelResult();
    this.lastTurnKey = "";
    this.session.restart();
    this.refresh();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.cancelResult();
    this.lastTurnKey = "";
    this.session.next();
    this.refresh();
  }

  /* ------------------------------ cheat bridge ---------------------------- */

  get peekEnabled(): boolean {
    return this.session.cheats.peek;
  }

  get timidEnabled(): boolean {
    return this.session.cheats.timid;
  }

  get turboEnabled(): boolean {
    return this.session.cheats.turbo;
  }

  togglePeekCheat(): boolean {
    const on = !this.session.cheats.peek;
    this.session.setCheat("peek", on);
    return on;
  }

  toggleTimidCheat(): boolean {
    const on = !this.session.cheats.timid;
    this.session.setCheat("timid", on);
    return on;
  }

  toggleTurboCheat(): boolean {
    const on = !this.session.cheats.turbo;
    this.session.setCheat("turbo", on);
    return on;
  }

  armRigCheat(): void {
    this.session.setCheat("rig", true);
    this.toast("Royal flush armed for the next deal.");
  }

  addChipsCheat(): void {
    this.session.addChips();
  }

  forceFoldCheat(): void {
    this.session.forceFold();
  }

  /* -------------------------------- helpers ------------------------------- */

  private later(ms: number, fn: () => void): void {
    const timer = this.time.delayedCall(ms, () => {
      this.timers.delete(timer);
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

  private refresh(): void {
    if (!this.ready) return;
    this.render();
    this.updateHud();
  }

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen();
  }

  private nudgeRaise(direction: number): void {
    const state = this.session.state;
    const legal = this.session.legalMoves();
    if (!state || !legal || !this.session.turnIsHuman) return;
    const step = Math.max(1, Math.round(state.level.sb / 2));
    this.raiseValue = this.clamp(this.raiseValue + direction * step, legal.minTo, Math.max(legal.minTo, legal.maxTo));
    this.refresh();
  }

  private clamp(value: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, value));
  }

  private toast(message: string): void {
    const text = this.toastText;
    if (!text) return;
    this.toastTimer?.remove(false);
    text.setText(message).setVisible(true).setAlpha(1);
    text.setPosition(this.scale.width / 2, this.metrics().tableTop + 18);
    this.toastTimer = this.time.delayedCall(2000, () => {
      this.toastTimer = null;
      text.setVisible(false);
    });
  }

  /* -------------------------------- input --------------------------------- */

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    keyboard?.on("keydown-F", () => this.humanAct("fold"));
    keyboard?.on("keydown-Q", () => this.humanAct("call"));
    keyboard?.on("keydown-B", () => this.humanAct("raise", this.raiseValue));
    keyboard?.on("keydown-A", () => this.humanAct("allin"));
    keyboard?.on("keydown-N", () => this.next());
    keyboard?.on("keydown-H", () => this.toggleHelp());
    keyboard?.on("keydown-C", () => this.toggleCheats());
    keyboard?.on("keydown-R", () => {
      if (!this.isFrozen()) this.restartLevel();
    });
    keyboard?.on("keydown-LEFT", (event: KeyboardEvent) => {
      if (this.isFrozen()) return;
      event.preventDefault();
      this.nudgeRaise(-1);
    });
    keyboard?.on("keydown-RIGHT", (event: KeyboardEvent) => {
      if (this.isFrozen()) return;
      event.preventDefault();
      this.nudgeRaise(1);
    });
    this.input.on(
      "wheel",
      (_pointer: Phaser.Input.Pointer, _objects: unknown, _dx: number, dy: number) => {
        if (this.isFrozen() || !this.session.turnIsHuman) return;
        this.nudgeRaise(dy < 0 ? 1 : -1);
      },
    );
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

  private humanAct(kind: "fold" | "call" | "raise" | "allin", to?: number): void {
    if (this.isFrozen() || !this.session.turnIsHuman) return;
    if (kind === "raise" && !this.session.legalMoves()?.canRaise) return;
    this.session.act(kind, to);
  }

  /** Start / next hand / next level / retry, depending on the table phase. */
  private next(): void {
    if (this.isFrozen()) return;
    const phase = this.session.phase;
    if (phase === "handEnd") this.session.nextHand();
    else if (phase === "levelEnd") this.nextLevel();
    else if (phase === "over") this.restartLevel();
    else if (phase === "idle") this.session.begin();
  }

  private releaseRaiseDrag(): void {
    this.draggingRaise = false;
  }

  /* -------------------------------- render -------------------------------- */

  private metrics(): Metrics {
    const width = this.scale.width;
    const height = this.scale.height;
    const unit = Math.max(0.7, Math.min(1.2, Math.min(width / 760, height / 620)));
    const rivals = Math.max(1, (this.session.state?.players.length ?? 2) - 1);
    const seatHeight = Math.max(70, (rivals >= 3 ? 82 : 92) * unit);
    const seatTop = 8;
    const tableTop = seatTop + seatHeight + 8;
    const controlsHeight = 108 * unit;
    const controlsTop = height - controlsHeight;
    const meHeight = 104 * unit;
    const meTop = controlsTop - meHeight - 6;
    return {
      width,
      height,
      unit,
      margin: 10,
      seatTop,
      seatHeight,
      tableTop,
      tableBottom: Math.max(tableTop + 70, meTop - 8),
      meTop,
      meHeight,
      controlsTop,
    };
  }

  private render(): void {
    const state = this.session.state;
    if (!state || !this.ready) return;
    for (const layer of [this.seatsLayer, this.tableLayer, this.meLayer, this.controlsLayer, this.bannerLayer]) {
      layer?.removeAll(true);
    }
    this.knobGraphics = null;
    this.raiseLabel = null;
    this.raiseButtonText = null;
    const m = this.metrics();
    this.renderSeats(state, m);
    this.renderTable(state, m);
    this.renderMe(state, m);
    this.renderControls(state, m);
    this.renderBanner(state, m);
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
    if (!faceUp || !card) {
      graphics.fillStyle(CARD_BACK, 1);
      graphics.fillRoundedRect(x, y, width, height, Math.max(3, width * 0.09));
      graphics.lineStyle(1.2, CARD_BACK_INNER, 1);
      graphics.strokeRoundedRect(
        x + width * 0.1,
        y + height * 0.07,
        width * 0.8,
        height * 0.86,
        Math.max(2, width * 0.06),
      );
      graphics.fillStyle(CARD_BACK_INNER, 0.9);
      graphics.fillCircle(x + width / 2, y + height / 2, Math.max(3, width * 0.14));
      return;
    }

    graphics.fillStyle(CARD_FACE, 1);
    graphics.fillRoundedRect(x, y, width, height, Math.max(3, width * 0.09));
    graphics.lineStyle(1.2, CARD_EDGE, 1);
    graphics.strokeRoundedRect(x, y, width, height, Math.max(3, width * 0.09));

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

  private chip(
    layer: Phaser.GameObjects.Container,
    x: number,
    y: number,
    radius: number,
    amount: number,
  ): void {
    const graphics = this.add.graphics();
    const color = amount >= 500 ? 0xe11d48 : amount >= 200 ? 0x7c3aed : amount >= 100 ? 0x2563eb : amount >= 50 ? 0x0891b2 : amount >= 20 ? 0x16a34a : 0xb45309;
    graphics.fillStyle(color, 1);
    graphics.fillCircle(x, y, radius);
    graphics.lineStyle(2, 0xffffff, 0.95);
    graphics.strokeCircle(x, y, radius * 0.72);
    layer.add(graphics);
    this.text(layer, x, y, String(amount), Math.max(8, radius * 0.75), "#ffffff", 0.5, 0.5);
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
  ): Phaser.GameObjects.Text {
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
    return text;
  }

  /* --------------------------------- seats -------------------------------- */

  private renderSeats(state: PokerState, m: Metrics): void {
    const layer = this.seatsLayer;
    if (!layer) return;
    const rivals = state.players
      .map((player, index) => ({ player, index }))
      .filter((entry) => entry.index !== 0);
    if (rivals.length === 0) return;

    const gap = 8;
    const total = m.width - m.margin * 2;
    const seatWidth = Math.min(280, (total - gap * (rivals.length - 1)) / rivals.length);
    const rowWidth = seatWidth * rivals.length + gap * (rivals.length - 1);
    const startX = (m.width - rowWidth) / 2;
    const u = m.unit;

    rivals.forEach((entry, order) => {
      const { player, index } = entry;
      const x = startX + order * (seatWidth + gap);
      const y = m.seatTop;
      const height = m.seatHeight;
      const seat = this.add.container(0, 0);
      layer.add(seat);
      const acting = state.phase === "betting" && state.turnIdx === index;
      const graphics = this.add.graphics();
      graphics.fillStyle(PANEL, 0.94);
      graphics.fillRoundedRect(x, y, seatWidth, height, 9);
      graphics.lineStyle(acting ? 2 : 1, acting ? ACCENT : EDGE, 1);
      graphics.strokeRoundedRect(x, y, seatWidth, height, 9);
      seat.add(graphics);

      const dot = this.add.graphics();
      dot.fillStyle(Number.parseInt(player.color.replace("#", ""), 16) || ACCENT, 1);
      dot.fillCircle(x + 12 * u, y + 13 * u, 4 * u);
      seat.add(dot);
      this.text(seat, x + seatWidth / 2 + 4 * u, y + 6 * u, player.name, 11 * u, TEXT, 0.5);
      const styleLabel = player.style?.label ?? "";
      this.text(seat, x + seatWidth / 2, y + 17 * u, styleLabel, 9 * u, MUTED, 0.5);
      this.text(seat, x + seatWidth / 2, y + 28 * u, `${player.chips} chips`, 11 * u, TEXT, 0.5);
      if (player.betRound > 0) {
        this.text(seat, x + seatWidth / 2, y + 38 * u, `BET ${player.betRound}`, 9 * u, `#facc15`, 0.5);
      }

      if (index === state.dealerIdx && state.phase !== "idle") {
        const dealer = this.add.graphics();
        dealer.fillStyle(ACCENT, 1);
        dealer.fillCircle(x + seatWidth - 14 * u, y + 13 * u, 8 * u);
        seat.add(dealer);
        this.text(seat, x + seatWidth - 14 * u, y + 13 * u, "D", 9 * u, "#ffffff", 0.5, 0.5);
      }

      const miniW = Math.min(22, (seatWidth - 30) / 2);
      const miniH = miniW * 1.4;
      const cardsY = y + height - miniH - 5 * u;
      const cardsX = x + seatWidth / 2 - miniW - 3;
      const faceUp = player.showed || (state.cheats.peek && player.ai);
      player.hole.forEach((card, cardIndex) => {
        this.card(seat, cardsX + cardIndex * (miniW + 6), cardsY, miniW, miniH, card, faceUp);
      });

      if (player.out) seat.setAlpha(0.32);
      else if (player.folded) seat.setAlpha(0.5);
    });
  }

  /* --------------------------------- table -------------------------------- */

  private renderTable(state: PokerState, m: Metrics): void {
    const layer = this.tableLayer;
    if (!layer) return;
    const x = m.margin;
    const y = m.tableTop;
    const width = m.width - m.margin * 2;
    const height = m.tableBottom - m.tableTop;

    const felt = this.add.graphics();
    felt.fillStyle(FELT, 0.5);
    felt.fillRoundedRect(x, y, width, height, 14);
    felt.lineStyle(1.2, FELT_EDGE, 0.9);
    felt.strokeRoundedRect(x, y, width, height, 14);
    layer.add(felt);

    const pot = this.session.pot;
    this.text(layer, x + 12, y + 8, STAGE_LABEL[state.phase === "showdown" ? "showdown" : state.stage] ?? "TABLE", 10 * m.unit, MUTED);
    if (pot > 0) {
      this.text(layer, x + width - 12, y + 16, `POT ${pot}`, 12 * m.unit, `#facc15`, 1, 0.5);
      this.chip(layer, x + width - 12 - 62, y + 16, 9 * m.unit, pot);
    } else {
      this.text(layer, x + width - 12, y + 9, "POT 0", 12 * m.unit, MUTED, 1);
    }

    const available = Math.max(40, height - 42);
    const cardW = Math.min(64 * m.unit, (width - 40 - 4 * 8) / 5, available / 1.4);
    const cardH = cardW * 1.4;
    const gap = Math.min(10, Math.max(4, cardW * 0.14));
    const rowWidth = cardW * 5 + gap * 4;
    const startX = (m.width - rowWidth) / 2;
    const cardsY = y + Math.max(28, (height - cardH) / 2 - 10);
    for (let slot = 0; slot < 5; slot += 1) {
      const card = state.community[slot];
      const slotX = startX + slot * (cardW + gap);
      if (!card) {
        const empty = this.add.graphics();
        empty.lineStyle(1, EDGE, 0.9);
        empty.strokeRoundedRect(slotX, cardsY, cardW, cardH, 5);
        layer.add(empty);
      } else {
        this.card(layer, slotX, cardsY, cardW, cardH, card, true);
      }
    }

    const logLines = state.log.slice(0, 3).reverse();
    const logY = y + height - 10 * m.unit - logLines.length * 13 * m.unit;
    logLines.forEach((entry, index) => {
      const color = entry.c === "win" ? "#4ade80" : entry.c === "bad" ? "#f87171" : entry.c === "ev" ? "#93c5fd" : MUTED;
      const line = this.text(layer, m.width / 2, logY + index * 13 * m.unit, entry.m, 9.5 * m.unit, color, 0.5);
      line.setAlpha(0.95);
    });
  }

  /* ---------------------------------- me ---------------------------------- */

  private renderMe(state: PokerState, m: Metrics): void {
    const layer = this.meLayer;
    const me = state.players[this.session.onlineSeat];
    if (!layer || !me) return;
    const x = m.margin;
    const y = m.meTop;
    const width = m.width - m.margin * 2;
    const height = m.meHeight;
    const u = m.unit;

    const panel = this.add.graphics();
    const acting = state.phase === "betting" && state.turnIdx === this.session.onlineSeat;
    panel.fillStyle(PANEL, 0.94);
    panel.fillRoundedRect(x, y, width, height, 10);
    panel.lineStyle(acting ? 2 : 1, acting ? ACCENT : EDGE, 1);
    panel.strokeRoundedRect(x, y, width, height, 10);
    layer.add(panel);

    const cardW = Math.min(50 * u, width * 0.18);
    const cardH = cardW * 1.4;
    const cardsY = y + (height - cardH) / 2;
    me.hole.forEach((card, index) => {
      this.card(layer, x + 10 * u + index * (cardW + 6), cardsY, cardW, cardH, card, true);
    });

    if (state.dealerIdx === this.session.onlineSeat && state.phase !== "idle") {
      const dealer = this.add.graphics();
      dealer.fillStyle(ACCENT, 1);
      dealer.fillCircle(x + 10 * u + cardW * 2 + 12, cardsY + 6, 8 * u);
      layer.add(dealer);
      this.text(layer, x + 10 * u + cardW * 2 + 12, cardsY + 6, "D", 9 * u, "#ffffff", 0.5, 0.5);
    }

    const infoX = x + 16 * u + cardW * 2 + 20;
    this.text(layer, infoX, y + height * 0.1, `YOU - ${me.chips} chips`, 12 * u, TEXT);
    if (me.betRound > 0) this.text(layer, infoX, y + height * 0.25, `BET ${me.betRound}`, 10 * u, "#facc15");
    const handName = describeHand(me.hole, state.community);
    this.text(layer, infoX, y + height * 0.4, handName, 11 * u, TEXT);
    const advice = adviceFor(me.hole, state.community);
    const adviceColor = advice.tone === "good" ? "#4ade80" : advice.tone === "mid" ? "#facc15" : "#f87171";
    this.text(layer, infoX, y + height * 0.55, advice.text, 10 * u, adviceColor);
    if (me.folded) this.text(layer, infoX, y + height * 0.7, "Folded", 10 * u, MUTED);
    else if (me.allIn) this.text(layer, infoX, y + height * 0.7, "All-in", 10 * u, "#facc15");
  }

  /* -------------------------------- controls ------------------------------- */

  private currentMessage(state: PokerState): string {
    if (state.phase === "idle") return "Press Deal to start.";
    if (state.phase === "dealing") return "Dealing hole cards...";
    if (state.phase === "reveal") return `Dealing the ${state.stage}...`;
    if (state.phase === "betting") {
      const actor = state.players[state.turnIdx];
      if (!actor) return "";
      if (state.turnIdx === this.session.onlineSeat) {
        const toCall = Math.max(0, state.curBet - actor.betRound);
        return toCall <= 0 ? "Your turn - check or bet" : `Your turn - call ${toCall}, raise or fold`;
      }
      return `${actor.name} is thinking...`;
    }
    if (state.phase === "showdown") return "Showdown!";
    if (state.phase === "handEnd") return "Hand over - press Next hand (N)";
    if (state.phase === "levelEnd") return "Level cleared!";
    return "Game over - retry from the result dialog.";
  }

  private renderControls(state: PokerState, m: Metrics): void {
    const layer = this.controlsLayer;
    const me = state.players[this.session.onlineSeat];
    if (!layer || !me) return;
    const u = m.unit;
    const x = m.margin;
    const width = m.width - m.margin * 2;
    const y = m.controlsTop;
    const legal = this.session.legalMoves();
    const myTurn =
      state.phase === "betting" &&
      state.turnIdx === this.session.onlineSeat &&
      !me.folded &&
      !me.allIn &&
      !me.out;

    this.text(layer, m.width / 2, y + 2, this.currentMessage(state), 10 * u, MUTED, 0.5);

    if (legal) {
      const turnKey = `${state.handNum}/${state.stage}/${state.curBet}/${state.turnIdx}/${me.chips}`;
      if (turnKey !== this.lastTurnKey) {
        this.lastTurnKey = turnKey;
        this.raiseValue = this.clamp(
          state.curBet + Math.max(state.minRaise, Math.round(this.session.pot * 0.66)),
          legal.minTo,
          Math.max(legal.minTo, legal.maxTo),
        );
      }
      this.raiseValue = this.clamp(this.raiseValue, legal.minTo, Math.max(legal.minTo, legal.maxTo));
      this.renderRaiseSlider(layer, x, y + 20 * u, width, legal, myTurn);
    }

    const buttonY = y + 58 * u;
    const buttonH = 34 * u;
    const gap = 6;
    const buttonW = (width - gap * 3) / 4;
    const toCall = legal?.toCall ?? 0;
    const callLabel = toCall <= 0 ? "Check" : toCall >= me.chips ? `Call ${me.chips}` : `Call ${toCall}`;
    this.button(layer, x, buttonY, buttonW, buttonH, "Fold", () => this.humanAct("fold"), {
      enabled: myTurn,
      variant: "danger",
      size: 11 * u,
    });
    this.button(layer, x + buttonW + gap, buttonY, buttonW, buttonH, callLabel, () => this.humanAct("call"), {
      enabled: myTurn,
      variant: "primary",
      size: 11 * u,
    });
    this.raiseButtonText = this.button(
      layer,
      x + (buttonW + gap) * 2,
      buttonY,
      buttonW,
      buttonH,
      state.curBet > 0 ? `Raise ${this.raiseValue}` : `Bet ${this.raiseValue}`,
      () => this.humanAct("raise", this.raiseValue),
      { enabled: myTurn && Boolean(legal?.canRaise), variant: "accent", size: 11 * u },
    );
    this.button(
      layer,
      x + (buttonW + gap) * 3,
      buttonY,
      buttonW,
      buttonH,
      `All-in ${legal?.maxTo ?? me.chips}`,
      () => this.humanAct("allin"),
      { enabled: myTurn && me.chips > toCall, variant: "ghost", size: 10.5 * u },
    );
  }

  private renderRaiseSlider(
    layer: Phaser.GameObjects.Container,
    x: number,
    y: number,
    width: number,
    legal: LegalMoves,
    enabled: boolean,
  ): void {
    const min = legal.minTo;
    const max = Math.max(legal.minTo, legal.maxTo);
    const value = this.clamp(this.raiseValue, min, max);
    this.raiseValue = value;
    const trackY = y + 7;
    const trackWidth = Math.max(40, width - 70);

    const track = this.add.graphics();
    track.lineStyle(3, EDGE, enabled ? 1 : 0.4);
    track.lineBetween(x, trackY, x + trackWidth, trackY);
    layer.add(track);

    const knob = this.add.graphics();
    layer.add(knob);
    this.knobGraphics = knob;
    this.knobGeometry = { x, y: trackY, width: trackWidth, min, max };

    this.raiseLabel = this.text(layer, x + trackWidth + 8, y, `TO ${value}`, 10, enabled ? TEXT : MUTED);

    if (enabled) {
      const zone = this.add.zone(x, trackY - 10, trackWidth, 20).setOrigin(0).setInteractive({ useHandCursor: true });
      zone.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
        this.draggingRaise = true;
        this.dragRaise(pointer);
      });
      zone.on("pointermove", (pointer: Phaser.Input.Pointer) => {
        if (this.draggingRaise) this.dragRaise(pointer);
      });
      zone.on("pointerup", () => {
        this.draggingRaise = false;
      });
      layer.add(zone);
    }

    const presets: [string, number][] = [
      ["MIN", min],
      ["1/2", this.clamp((this.session.state?.curBet ?? 0) + Math.max(1, Math.round(legal.pot * 0.5)), min, max)],
      ["POT", this.clamp((this.session.state?.curBet ?? 0) + Math.max(1, legal.pot), min, max)],
      ["MAX", max],
    ];
    const presetW = Math.max(34, (trackWidth - 9) / 4);
    presets.forEach(([label, preset], index) => {
      this.button(layer, x + index * (presetW + 3), y + 22, presetW, 14, label, () => {
        this.raiseValue = preset;
        this.refresh();
      }, { enabled, variant: "ghost", size: 8.5 });
    });

    this.redrawKnob();
  }

  private dragRaise(pointer: Phaser.Input.Pointer): void {
    const { x, width, min, max } = this.knobGeometry;
    const ratio = this.clamp((pointer.x - x) / Math.max(1, width), 0, 1);
    const raw = min + ratio * (max - min);
    const step = Math.max(1, Math.round((this.session.state?.level.sb ?? 10) / 2));
    this.raiseValue = this.clamp(Math.round(raw / step) * step, min, max);
    this.redrawKnob();
  }

  private redrawKnob(): void {
    const knob = this.knobGraphics;
    if (!knob) return;
    const { x, y, width, min, max } = this.knobGeometry;
    const value = this.raiseValue;
    const ratio = max > min ? (value - min) / (max - min) : 0;
    knob.clear();
    knob.lineStyle(3, ACCENT, 1);
    knob.lineBetween(x, y, x + width * ratio, y);
    knob.fillStyle(ACCENT, 1);
    knob.fillCircle(x + width * ratio, y, 7);
    this.raiseLabel?.setText(`TO ${value}`);
    const curBet = this.session.state?.curBet ?? 0;
    this.raiseButtonText?.setText(`${curBet > 0 ? "Raise" : "Bet"} ${value}`);
  }

  /* -------------------------------- banner -------------------------------- */

  private renderBanner(state: PokerState, m: Metrics): void {
    const layer = this.bannerLayer;
    if (!layer) return;
    if (state.phase === "idle") {
      const cx = m.width / 2;
      const cy = (m.tableTop + m.tableBottom) / 2;
      this.button(layer, cx - 70, cy - 18, 140, 36, "Deal", () => this.session.begin(), {
        variant: "primary",
        size: 13,
      });
      return;
    }
    if (state.phase !== "handEnd" || !state.banner) return;
    const x = m.margin;
    const y = m.tableTop;
    const width = m.width - m.margin * 2;
    const height = m.tableBottom - m.tableTop;
    const shade = this.add.graphics();
    shade.fillStyle(0x0b1220, 0.78);
    shade.fillRoundedRect(x, y, width, height, 14);
    layer.add(shade);

    const u = m.unit;
    const lines = state.banner.lines.slice(0, 3);
    const title = this.text(layer, m.width / 2, y + height * 0.24, state.banner.title, 14 * u, TEXT, 0.5);
    title.setWordWrapWidth(width - 40);
    title.setAlign("center");
    lines.forEach((line, index) => {
      const label = this.text(layer, m.width / 2, y + height * 0.24 + 20 * u + index * 14 * u, line, 9.5 * u, MUTED, 0.5);
      label.setWordWrapWidth(width - 40);
      label.setAlign("center");
    });
    this.button(layer, m.width / 2 - 70, y + height - 48 * u, 140, 32 * u, "Next hand", () => this.session.nextHand(), {
      variant: "primary",
      size: 11 * u,
    });
  }

  /* ---------------------------------- HUD --------------------------------- */

  private updateHud(): void {
    const state = this.session.state;
    this.shell.setChip(
      "level",
      this.session.onlineMode ? "Online" : levelLabel(this.session.levelIndex),
    );
    this.shell.setChip("blinds", state ? `${state.level.sb}/${state.level.bb}` : "-");
    this.shell.setChip("hand", String(this.session.handNum));
    this.shell.setChip("chips", String(this.session.myChips));
    this.shell.setChip("pot", String(this.session.pot));
    this.shell.setChip(
      "best",
      this.session.onlineMode ? `Room ${this.session.online?.code ?? ""}` : String(this.session.bestLevel),
    );
  }

  /* --------------------------------- result -------------------------------- */

  private handleLevelEnd(result: PokerLevelResult): void {
    this.updateHud();
    this.cancelResult();
    this.resultTimer = this.time.delayedCall(RESULT_DELAY, () => {
      this.resultTimer = null;
      this.showResult(result);
    });
  }

  private showResult(result: PokerLevelResult): void {
    if (this.session.onlineMode) {
      this.shell.showDialog("result", {
        title: result.cleared ? "You win!" : "You lose",
        body: `Room ${this.session.online?.code ?? ""}. ${result.hands} hand${result.hands === 1 ? "" : "s"}.`,
        actions: [
          { label: "Rematch", variant: "primary", onClick: () => this.restartLevel() },
          { label: "Close" },
        ],
      });
      return;
    }
    const title = result.cleared
      ? result.cheated
        ? "Level cleared with cheats"
        : result.newBest
          ? "New best level!"
          : "Level cleared!"
      : "You busted";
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
              this.lastTurnKey = "";
              this.refresh();
            },
          },
        ];
    const parts = [
      `Level ${result.level} \u00b7 ${result.hands} hand${result.hands === 1 ? "" : "s"}.`,
      result.cleared ? "All rivals busted." : "Your stack is gone.",
      `Best level ${result.best}.`,
    ];
    if (result.cheated) parts.push("Cheat run - progress was not saved.");
    this.shell.showDialog("result", { title, body: parts.join(" "), actions });
  }
}

/*
 * Phaser view for Uno. Rules, AI and campaign state live in logic.ts,
 * levels.ts and session.ts; this file draws the table and turns pointer,
 * keyboard and touch-pad input into plays.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  COLORS,
  type UnoCard,
  type UnoColor,
  canPlay,
  cardGlyph,
  cap,
  isWild,
  topCard,
} from "./logic";
import { UnoSession, type UnoResult } from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const PANEL = tokenColor("color-surface", "dark") ?? 0x171b23;
const BORDER = tokenColor("color-border", "dark") ?? 0x2b3340;
const TEXT = tokenValue("color-text", "dark") || "#e8ecf3";
const MUTED = tokenValue("color-text-muted", "dark") || "#9aa4b5";
const ACCENT = tokenColor("color-primary", "dark") ?? 0x7aa7ff;
const HINT = tokenColor("color-warning", "dark") ?? 0xf0b357;

const CARD_HEX: Record<UnoCard["color"], number> = {
  red: 0xef4444,
  yellow: 0xf59e0b,
  green: 0x22c55e,
  blue: 0x3b82f6,
  wild: 0x1e293b,
};

const CARD_TEXT: Record<UnoCard["color"], string> = {
  red: "#ef4444",
  yellow: "#b45309",
  green: "#15803d",
  blue: "#1d4ed8",
  wild: "#1e293b",
};

const AI_DELAY_MIN = 650;
const AI_DELAY_MAX = 1200;
const RESULT_DELAY = 700;
const HINT_MS = 2400;

export interface UnoSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

interface CardStyle {
  alpha?: number;
  edge?: number;
  edgeWidth?: number;
}

interface HandMetrics {
  cardW: number;
  cardH: number;
  perRow: number;
  rows: number;
  gap: number;
  totalHeight: number;
}

export class UnoScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: UnoSceneHooks;
  readonly session: UnoSession;

  private oppLayer: Phaser.GameObjects.Container | null = null;
  private tableLayer: Phaser.GameObjects.Container | null = null;
  private handLayer: Phaser.GameObjects.Container | null = null;
  private pickerLayer: Phaser.GameObjects.Container | null = null;
  private boardBg: Phaser.GameObjects.Graphics | null = null;
  private statusText: Phaser.GameObjects.Text | null = null;

  private selected = 0;
  private pickerIndex: number | null = null;
  private oneShotHint: number | null = null;
  private flashMessage = "";
  private handTop = 0;
  private tableMidY = 0;

  private aiTimer: Phaser.Time.TimerEvent | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;
  private hintTimer: Phaser.Time.TimerEvent | null = null;
  private flashTimer: Phaser.Time.TimerEvent | null = null;
  private pendingResult: UnoResult | null = null;
  private lastHandoffKey = "";

  constructor(shell: GameShell, hooks: UnoSceneHooks) {
    super("uno");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new UnoSession({
      onHud: () => this.updateHud(),
      onRoundEnd: (result) => this.handleRoundEnd(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.boardBg = this.add.graphics().setDepth(0);
    this.oppLayer = this.add.container(0, 0).setDepth(1);
    this.tableLayer = this.add.container(0, 0).setDepth(2);
    this.handLayer = this.add.container(0, 0).setDepth(3);
    this.pickerLayer = this.add.container(0, 0).setDepth(4);
    this.statusText = this.add
      .text(0, 0, "", { fontFamily: "monospace", fontSize: "12px", color: TEXT, align: "center" })
      .setOrigin(0.5)
      .setDepth(10);

    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.cancelTimers();
      this.hintTimer?.remove(false);
      this.flashTimer?.remove(false);
      this.input.keyboard?.off("keydown", this.handleKey, this);
    });

    this.layout();
    this.updateHud();
  }

  update(): void {
    this.pollPad();
    this.updateAi();
    this.syncHandoff();
  }

  /* ------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    this.cancelAi();
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("menu");
    this.cancelTimers();
    this.pendingResult = null;
    this.session.restart();
    this.resetView();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("menu");
    this.cancelTimers();
    this.pendingResult = null;
    this.session.next();
    this.resetView();
  }

  get twoPlayer(): boolean {
    return this.session.twoPlayer;
  }

  get revealEnabled(): boolean {
    return this.session.cheats.reveal;
  }

  get freePlayEnabled(): boolean {
    return this.session.cheats.freePlay;
  }

  toggleRevealCheat(): void {
    this.session.toggleReveal();
    this.renderAll();
    this.updateHud();
  }

  toggleFreePlayCheat(): void {
    this.session.toggleFreePlay();
    this.renderAll();
    this.updateHud();
  }

  addWildCheat(): void {
    if (!this.session.addWild()) return;
    this.renderAll();
    this.updateHud();
  }

  burnCheat(): void {
    if (!this.session.burnThree()) return;
    this.renderAll();
    this.updateHud();
  }

  taxCheat(): void {
    if (!this.session.taxBots()) return;
    this.renderAll();
    this.updateHud();
  }

  winCheat(): void {
    if (!this.session.instantWin()) return;
    this.renderAll();
    this.updateHud();
  }

  showHint(): void {
    if (this.isFrozen()) return;
    const index = this.session.hintIndex();
    if (index === null) return;
    this.oneShotHint = index;
    this.selected = index;
    this.renderAll();
    this.hintTimer?.remove(false);
    this.hintTimer = this.time.delayedCall(HINT_MS, () => {
      this.hintTimer = null;
      this.oneShotHint = null;
      this.renderHand();
    });
  }

  /* -------------------------------- lifecycle ------------------------------- */

  private isFrozen(): boolean {
    return (
      this.shell.isPaused() ||
      this.shell.isDialogOpen() ||
      this.shell.isPassDeviceOpen() ||
      this.session.handoffPending
    );
  }

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
  }

  private handleKey(event: KeyboardEvent): void {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;

    if (event.code === "KeyH") {
      event.preventDefault();
      this.toggleHelp();
      return;
    }
    if (event.code === "KeyC") {
      event.preventDefault();
      this.toggleCheats();
      return;
    }
    if (event.code === "KeyR") {
      event.preventDefault();
      this.restartLevel();
      return;
    }
    if (event.code === "KeyI") {
      event.preventDefault();
      this.showHint();
      return;
    }
    if (this.isFrozen()) return;

    if (this.pickerIndex !== null) {
      const map: Record<string, UnoColor> = {
        Digit1: "red",
        Digit2: "yellow",
        Digit3: "green",
        Digit4: "blue",
      };
      const color = map[event.code];
      if (color) {
        event.preventDefault();
        this.confirmColor(color);
        return;
      }
    }
    if (target instanceof HTMLElement && target.closest("button")) return;

    if (event.code === "ArrowLeft") {
      event.preventDefault();
      this.cycleSelection(-1);
      return;
    }
    if (event.code === "ArrowRight") {
      event.preventDefault();
      this.cycleSelection(1);
      return;
    }
    if (event.code === "Enter" || event.code === "Space") {
      event.preventDefault();
      this.playSelected();
      return;
    }
    if (event.code === "KeyD") {
      event.preventDefault();
      this.drawMove();
    }
  }

  private toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    this.shell.hideDialog("cheats");
    this.hooks.onHelp();
  }

  private toggleCheats(): void {
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    if (this.shell.isDialogOpen("help")) return;
    this.hooks.onCheats();
  }

  /* ---------------------------------- input --------------------------------- */

  private pollPad(): void {
    if (this.isFrozen()) return;
    const seat = this.shell.getActiveSeat();
    const left = this.shell.consumePress(seat, "left");
    const up = this.shell.consumePress(seat, "up");
    if (left || up) this.cycleSelection(-1);
    const right = this.shell.consumePress(seat, "right");
    const down = this.shell.consumePress(seat, "down");
    if (right || down) this.cycleSelection(1);
    if (this.shell.consumePress(seat, "play")) this.playSelected();
    if (this.shell.consumePress(seat, "draw")) this.drawMove();
    if (this.shell.consumePress(seat, "hint")) this.showHint();
    if (this.shell.consumePress(seat, "mode")) this.openMenu();
  }

  private cycleSelection(delta: number): void {
    const count = this.session.hand.length;
    if (!count) return;
    this.selected = (this.selected + delta + count) % count;
    this.renderHand();
  }

  private playSelected(): void {
    if (this.isFrozen() || !this.session.turnIsHuman) return;
    const hand = this.session.hand;
    if (!hand.length) return;
    const index = Math.max(0, Math.min(this.selected, hand.length - 1));
    const card = hand[index];
    if (!card) return;
    if (isWild(card)) {
      if (!this.session.cheats.freePlay && !canPlay(card, topCard(this.session.state), this.session.state.currentColor)) {
        this.flash("Doesn't match - play a glowing card or draw");
        return;
      }
      this.pickerIndex = index;
      this.renderAll();
      return;
    }
    this.doPlay(index);
  }

  private onCardTap(index: number): void {
    if (this.isFrozen() || !this.session.turnIsHuman) return;
    const card = this.session.hand[index];
    if (!card) return;
    this.selected = index;
    if (
      isWild(card) &&
      (this.session.cheats.freePlay || canPlay(card, topCard(this.session.state), this.session.state.currentColor))
    ) {
      this.pickerIndex = index;
      this.renderAll();
      return;
    }
    this.doPlay(index);
  }

  private doPlay(index: number): void {
    if (!this.session.playCard(index)) {
      this.flash("Doesn't match - play a glowing card or draw");
      return;
    }
    this.afterChange();
  }

  private drawMove(): void {
    if (this.isFrozen()) return;
    if (!this.session.turnIsHuman) {
      this.flash("Not your turn yet");
      return;
    }
    if (!this.session.drawCard()) return;
    this.afterChange();
  }

  private confirmColor(color: UnoColor): void {
    const index = this.pickerIndex;
    if (index === null) return;
    this.pickerIndex = null;
    if (!this.session.playCard(index, color)) {
      this.renderAll();
      return;
    }
    this.afterChange();
  }

  private afterChange(): void {
    this.pickerIndex = null;
    this.oneShotHint = null;
    this.renderAll();
    this.updateHud();
  }

  private flash(message: string): void {
    this.flashMessage = message;
    this.renderStatus();
    this.flashTimer?.remove(false);
    this.flashTimer = this.time.delayedCall(1100, () => {
      this.flashTimer = null;
      this.flashMessage = "";
      this.renderStatus();
    });
  }

  /* ---------------------------------- bot ----------------------------------- */

  private updateAi(): void {
    if (this.aiTimer) {
      if (this.isFrozen() || !this.session.needsAi) this.cancelAi();
      return;
    }
    if (this.isFrozen() || !this.session.needsAi) return;
    this.aiTimer = this.time.delayedCall(
      AI_DELAY_MIN + Math.random() * (AI_DELAY_MAX - AI_DELAY_MIN),
      () => {
        this.aiTimer = null;
        if (this.isFrozen() || !this.session.needsAi) return;
        if (this.session.botStep()) {
          this.renderAll();
          this.updateHud();
        }
      },
    );
  }

  private cancelAi(): void {
    this.aiTimer?.remove(false);
    this.aiTimer = null;
  }

  private cancelResult(): void {
    this.resultTimer?.remove(false);
    this.resultTimer = null;
  }

  private cancelTimers(): void {
    this.cancelAi();
    this.cancelResult();
  }

  /* ------------------------------ pass & play ------------------------------- */

  private handoffKey(): string {
    const sizes = this.session.state.players.map((player) => player.hand.length).join(",");
    return `${this.session.levelIndex}|${this.session.state.turn}|${this.session.handoffPending}|${sizes}`;
  }

  private syncHandoff(): void {
    if (!this.session.twoPlayer || !this.session.handoffPending) {
      this.lastHandoffKey = "";
      return;
    }
    if (this.shell.isPaused() || this.shell.isDialogOpen() || this.shell.isPassDeviceOpen()) return;
    const key = this.handoffKey();
    if (key === this.lastHandoffKey) return;
    this.lastHandoffKey = key;
    const seat = this.session.state.turn;
    this.shell.showPassDevice({
      nextPlayer: `Player ${seat + 1} - take the device`,
      message: "Keep your hand hidden. Tap Ready when it is your turn.",
      readyLabel: "I'm ready",
      onReady: () => {
        this.session.confirmHandoff();
        this.renderAll();
        this.updateHud();
      },
      // Cancelling would otherwise leave the round locked with the hand
      // hidden; reopen the shield on the next update instead.
      onCancel: () => {
        this.lastHandoffKey = "";
      },
    });
  }

  /* --------------------------------- layout --------------------------------- */

  private oppRows(): number {
    const count = Math.max(0, this.session.state.nPlayers - 1);
    if (!count) return 0;
    const gap = 6;
    const minW = 132;
    const columns = Math.max(1, Math.floor((this.scale.width - 20 + gap) / (minW + gap)));
    return Math.ceil(count / columns);
  }

  private handMetrics(): HandMetrics {
    const count = Math.max(1, this.session.hand.length);
    const width = this.scale.width;
    const margin = 12;
    const gap = 5;
    const available = Math.max(80, width - margin * 2);
    const minW = 34;
    const maxW = 62;
    const maxPerRow = Math.max(1, Math.floor((available + gap) / (minW + gap)));
    const rows = Math.max(1, Math.ceil(count / maxPerRow));
    const perRow = Math.ceil(count / rows);
    const cardW = Math.max(minW, Math.min(maxW, (available - gap * (perRow - 1)) / perRow));
    const cardH = cardW * 1.45;
    return {
      cardW,
      cardH,
      perRow,
      rows,
      gap,
      totalHeight: rows * cardH + (rows - 1) * 6 + 8,
    };
  }

  private layout(): void {
    const width = this.scale.width;
    const metrics = this.handMetrics();
    this.handTop = this.scale.height - 10 - metrics.totalHeight;
    const rows = this.oppRows();
    const oppBottom = rows === 0 ? 8 : 8 + rows * 60;
    this.tableMidY = Math.max(oppBottom + 72, (oppBottom + this.handTop) / 2);

    this.boardBg?.clear();
    if (this.boardBg) {
      const top = oppBottom + 2;
      const height = Math.max(40, this.handTop - top - 26);
      this.boardBg.fillStyle(PANEL, 0.35);
      this.boardBg.fillRoundedRect(8, top, width - 16, height, 14);
      this.boardBg.lineStyle(1, BORDER, 0.55);
      this.boardBg.strokeRoundedRect(8, top, width - 16, height, 14);
    }
    this.renderAll();
  }

  /* --------------------------------- render --------------------------------- */

  private renderAll(): void {
    if (!this.tableLayer) return;
    const handSize = this.session.hand.length;
    this.selected = Math.max(0, Math.min(this.selected, Math.max(0, handSize - 1)));
    if (this.pickerIndex !== null && !this.canPick(this.pickerIndex)) this.pickerIndex = null;
    this.renderOpponents();
    this.renderTable();
    this.renderPicker();
    this.renderHand();
    this.renderStatus();
  }

  private canPick(index: number): boolean {
    if (!this.session.turnIsHuman) return false;
    const card = this.session.hand[index];
    if (!card || !isWild(card)) return false;
    return (
      this.session.cheats.freePlay ||
      canPlay(card, topCard(this.session.state), this.session.state.currentColor)
    );
  }

  private renderOpponents(): void {
    const layer = this.oppLayer;
    if (!layer) return;
    layer.removeAll(true);
    const width = this.scale.width;
    const me = this.session.mySeat;
    const opponents: number[] = [];
    for (let step = 1; step < this.session.state.nPlayers; step += 1) {
      opponents.push((me + step) % this.session.state.nPlayers);
    }
    if (!opponents.length) return;

    const gap = 6;
    const minW = 132;
    const columns = Math.max(1, Math.floor((width - 20 + gap) / (minW + gap)));
    const panelH = 54;

    opponents.forEach((seat, position) => {
      const row = Math.floor(position / columns);
      const column = position % columns;
      const inRow = Math.min(columns, opponents.length - row * columns);
      const panelW = (width - 20 - gap * (Math.max(1, inRow) - 1)) / Math.max(1, inRow);
      const x = 10 + column * (panelW + gap);
      const y = 8 + row * (panelH + gap);
      const player = this.session.state.players[seat];
      const current = this.session.state.turn === seat && !this.session.over;
      const panel = this.add.graphics();
      panel.fillStyle(PANEL, 0.95);
      panel.fillRoundedRect(x, y, panelW, panelH, 10);
      panel.lineStyle(current ? 2 : 1, current ? ACCENT : BORDER, 1);
      panel.strokeRoundedRect(x, y, panelW, panelH, 10);
      layer.add(panel);

      layer.add(
        this.add
          .text(x + 8, y + 6, this.session.playerName(seat), {
            fontFamily: "monospace",
            fontSize: "11px",
            fontStyle: "bold",
            color: current ? TEXT : MUTED,
          })
          .setOrigin(0, 0),
      );
      const hand = player?.hand ?? [];
      layer.add(
        this.add
          .text(x + panelW - 8, y + 6, hand.length === 1 ? "UNO" : String(hand.length), {
            fontFamily: "monospace",
            fontSize: "11px",
            fontStyle: "bold",
            color: hand.length === 1 ? "#f59e0b" : MUTED,
          })
          .setOrigin(1, 0),
      );
      const reveal = this.session.cheats.reveal && !this.session.twoPlayer;
      const shown = Math.min(hand.length, Math.max(3, Math.floor((panelW - 30) / 11)));
      for (let cardIndex = 0; cardIndex < shown; cardIndex += 1) {
        const cardX = x + 8 + cardIndex * 11;
        const card = hand[cardIndex];
        if (reveal && card) this.drawCardFace(layer, cardX, y + 26, 10, 15, card, {});
        else this.drawCardBack(layer, cardX, y + 26, 10, 15);
      }
      if (hand.length > shown) {
        layer.add(
          this.add
            .text(x + 10 + shown * 11, y + 28, `+${hand.length - shown}`, {
              fontFamily: "monospace",
              fontSize: "9px",
              color: MUTED,
            })
            .setOrigin(0, 0),
        );
      }
    });
  }

  private renderTable(): void {
    const layer = this.tableLayer;
    if (!layer) return;
    layer.removeAll(true);
    const width = this.scale.width;
    const midY = this.tableMidY;
    const cardW = Math.min(64, Math.max(44, width * 0.16));
    const cardH = cardW * 1.45;
    const deckX = width * 0.22;
    const discardX = width * 0.62;
    const state = this.session.state;

    this.drawCardBack(layer, deckX - cardW / 2, midY - cardH / 2, cardW, cardH);
    layer.add(
      this.add
        .text(deckX, midY + cardH / 2 + 9, `DECK ${state.deck.length}`, {
          fontFamily: "monospace",
          fontSize: "10px",
          fontStyle: "bold",
          color: MUTED,
        })
        .setOrigin(0.5, 0),
    );
    const deckZone = this.add
      .zone(deckX - cardW / 2, midY - cardH / 2, cardW, cardH)
      .setOrigin(0)
      .setInteractive({ useHandCursor: this.session.turnIsHuman });
    deckZone.on("pointerdown", () => this.drawMove());
    layer.add(deckZone);

    layer.add(
      this.add
        .text(width * 0.42, midY - 12, state.dir === 1 ? "\u21bb" : "\u21ba", {
          fontFamily: "monospace",
          fontSize: "30px",
          color: TEXT,
        })
        .setOrigin(0.5),
    );
    layer.add(
      this.add
        .text(width * 0.42, midY + 22, state.dir === 1 ? "CLOCKWISE" : "REVERSED", {
          fontFamily: "monospace",
          fontSize: "9px",
          fontStyle: "bold",
          color: MUTED,
        })
        .setOrigin(0.5),
    );

    this.drawCardFace(layer, discardX, midY - cardH / 2, cardW, cardH, topCard(state), {});
    const chipY = midY + cardH / 2 + 9;
    const dot = this.add.graphics();
    dot.fillStyle(CARD_HEX[state.currentColor], 1);
    dot.fillCircle(discardX - 18, chipY + 5, 5);
    dot.lineStyle(1, 0x000000, 0.15);
    dot.strokeCircle(discardX - 18, chipY + 5, 5);
    layer.add(dot);
    layer.add(
      this.add
        .text(discardX - 8, chipY, cap(state.currentColor), {
          fontFamily: "monospace",
          fontSize: "10px",
          fontStyle: "bold",
          color: TEXT,
        })
        .setOrigin(0, 0),
    );
  }

  private renderHand(): void {
    const layer = this.handLayer;
    if (!layer) return;
    layer.removeAll(true);
    if (this.session.handoffPending) return;
    const hand = this.session.hand;
    if (!hand.length) return;
    const metrics = this.handMetrics();
    const width = this.scale.width;
    const legal = new Set(this.session.legalIndexes());
    const hint = this.oneShotHint;

    hand.forEach((card, index) => {
      const row = Math.floor(index / metrics.perRow);
      const inRow = Math.min(metrics.perRow, hand.length - row * metrics.perRow);
      const rowWidth = inRow * metrics.cardW + (inRow - 1) * metrics.gap;
      const x = (width - rowWidth) / 2 + (index % metrics.perRow) * (metrics.cardW + metrics.gap);
      const y = this.handTop + row * (metrics.cardH + 6);
      const playable = this.session.turnIsHuman && legal.has(index);
      const selected = index === this.selected && this.session.turnIsHuman;
      const hinted = hint === index;
      const offset = selected ? 6 : 0;
      this.drawCardFace(layer, x, y - offset, metrics.cardW, metrics.cardH, card, {
        alpha: playable || !this.session.turnIsHuman ? 1 : 0.5,
        edge: hinted ? HINT : selected ? ACCENT : playable ? 0xffffff : 0x000000,
        edgeWidth: hinted || selected ? 3 : playable ? 1.6 : 1,
      });
      if (hinted) {
        layer.add(
          this.add
            .text(x + metrics.cardW - 3, y - offset - 6, "HINT", {
              fontFamily: "monospace",
              fontSize: "9px",
              fontStyle: "bold",
              color: TEXT,
              backgroundColor: "#B7791F",
              padding: { left: 3, right: 3, top: 1, bottom: 1 },
            })
            .setOrigin(1, 0),
        );
      }
      if (playable && !hinted) {
        const glow = this.add.graphics();
        glow.lineStyle(1, ACCENT, 0.55);
        glow.strokeRoundedRect(x - 2, y - offset - 2, metrics.cardW + 4, metrics.cardH + 4, 8);
        layer.add(glow);
      }
      const zone = this.add
        .zone(x, y - offset, metrics.cardW, metrics.cardH)
        .setOrigin(0)
        .setInteractive({ useHandCursor: playable });
      zone.on("pointerdown", () => this.onCardTap(index));
      layer.add(zone);
    });
  }

  private renderPicker(): void {
    const layer = this.pickerLayer;
    if (!layer) return;
    layer.removeAll(true);
    if (this.pickerIndex === null) return;
    const width = this.scale.width;
    const panelW = Math.min(330, width - 24);
    const panelH = 92;
    const x = (width - panelW) / 2;
    const y = Phaser.Math.Clamp(this.tableMidY - panelH / 2, 8, Math.max(8, this.handTop - panelH - 8));
    const panel = this.add.graphics();
    panel.fillStyle(PANEL, 0.98);
    panel.fillRoundedRect(x, y, panelW, panelH, 12);
    panel.lineStyle(2, ACCENT, 1);
    panel.strokeRoundedRect(x, y, panelW, panelH, 12);
    layer.add(panel);
    layer.add(
      this.add
        .text(x + 12, y + 10, "Wild! Pick a color", {
          fontFamily: "monospace",
          fontSize: "11px",
          fontStyle: "bold",
          color: TEXT,
        })
        .setOrigin(0, 0),
    );
    const cancel = this.add
      .text(x + panelW - 12, y + 10, "Cancel", {
        fontFamily: "monospace",
        fontSize: "10px",
        color: MUTED,
      })
      .setOrigin(1, 0)
      .setInteractive({ useHandCursor: true });
    cancel.on("pointerdown", () => {
      this.pickerIndex = null;
      this.renderAll();
    });
    layer.add(cancel);

    const gap = 6;
    const buttonW = (panelW - 24 - gap * 3) / 4;
    COLORS.forEach((color, index) => {
      const bx = x + 12 + index * (buttonW + gap);
      const by = y + 34;
      const button = this.add.graphics();
      button.fillStyle(CARD_HEX[color], 1);
      button.fillRoundedRect(bx, by, buttonW, 32, 8);
      layer.add(button);
      layer.add(
        this.add
          .text(bx + buttonW / 2, by + 16, `${index + 1} ${cap(color)}`, {
            fontFamily: "monospace",
            fontSize: "9px",
            fontStyle: "bold",
            color: "#ffffff",
          })
          .setOrigin(0.5),
      );
      const zone = this.add
        .zone(bx, by, buttonW, 32)
        .setOrigin(0)
        .setInteractive({ useHandCursor: true });
      zone.on("pointerdown", () => this.confirmColor(color));
      layer.add(zone);
    });
  }

  private renderStatus(): void {
    const text = this.statusText;
    if (!text) return;
    text.setPosition(this.scale.width / 2, this.handTop - 16);
    text.setWordWrapWidth(Math.max(120, this.scale.width - 24));
    text.setText(this.flashMessage || this.session.state.lastAction || "");
  }

  /* --------------------------------- card art -------------------------------- */

  private drawCardFace(
    layer: Phaser.GameObjects.Container,
    x: number,
    y: number,
    width: number,
    height: number,
    card: UnoCard,
    style: CardStyle,
  ): void {
    const alpha = style.alpha ?? 1;
    const radius = Math.max(3, width * 0.09);
    const graphics = this.add.graphics();
    graphics.setAlpha(alpha);
    graphics.fillStyle(0x0b1220, 0.55);
    graphics.fillRoundedRect(x + 2, y + 3, width, height, radius);
    graphics.fillStyle(CARD_HEX[card.color], 1);
    graphics.fillRoundedRect(x, y, width, height, radius);
    graphics.lineStyle(style.edgeWidth ?? 1, style.edge ?? 0x000000, style.edge === undefined ? 0.25 : 1);
    graphics.strokeRoundedRect(x, y, width, height, radius);
    if (width >= 16) {
      graphics.fillStyle(0xffffff, 0.92);
      graphics.fillEllipse(x + width / 2, y + height / 2, width * 0.74, height * 0.56);
    }
    layer.add(graphics);

    if (width >= 18) {
      layer.add(
        this.add
          .text(x + width / 2, y + height / 2, cardGlyph(card), {
            fontFamily: "monospace",
            fontSize: `${Math.max(9, Math.floor(height * 0.24))}px`,
            fontStyle: "bold",
            color: CARD_TEXT[card.color],
          })
          .setOrigin(0.5)
          .setAlpha(alpha),
      );
    }
    if (width >= 40) {
      const size = `${Math.max(7, Math.floor(height * 0.1))}px`;
      layer.add(
        this.add
          .text(x + 5, y + 4, cardGlyph(card), {
            fontFamily: "monospace",
            fontSize: size,
            fontStyle: "bold",
            color: "#ffffff",
          })
          .setOrigin(0, 0)
          .setAlpha(alpha),
      );
      layer.add(
        this.add
          .text(x + width - 5, y + height - 4, cardGlyph(card), {
            fontFamily: "monospace",
            fontSize: size,
            fontStyle: "bold",
            color: "#ffffff",
          })
          .setOrigin(1, 1)
          .setAlpha(alpha),
      );
    }
  }

  private drawCardBack(
    layer: Phaser.GameObjects.Container,
    x: number,
    y: number,
    width: number,
    height: number,
  ): void {
    const radius = Math.max(2, width * 0.09);
    const graphics = this.add.graphics();
    graphics.fillStyle(0x0b1220, 0.55);
    graphics.fillRoundedRect(x + 2, y + 2, width, height, radius);
    graphics.fillStyle(0x1e293b, 1);
    graphics.fillRoundedRect(x, y, width, height, radius);
    graphics.lineStyle(1, 0x64748b, 1);
    graphics.strokeRoundedRect(x, y, width, height, radius);
    if (width >= 24) {
      graphics.lineStyle(1, 0x475569, 1);
      graphics.strokeRoundedRect(x + 3, y + 3, width - 6, height - 6, Math.max(1, radius - 1));
    }
    layer.add(graphics);
    if (width >= 22) {
      layer.add(
        this.add
          .text(x + width / 2, y + height / 2, "UNO", {
            fontFamily: "monospace",
            fontSize: `${Math.max(6, Math.floor(width * 0.2))}px`,
            fontStyle: "bold italic",
            color: "#e2e8f0",
          })
          .setOrigin(0.5),
      );
    }
  }

  /* ---------------------------------- HUD ------------------------------------ */

  private statusLine(): string {
    const state = this.session.state;
    if (state.phase === "over") {
      const winner = state.winner;
      if (winner === null) return "Round over";
      if (winner === this.session.mySeat) return "You win!";
      return `${this.session.playerName(winner)} wins`;
    }
    if (this.session.handoffPending) return "Pass device";
    if (this.session.turnIsHuman) {
      return this.session.legalIndexes().length ? "Your turn" : "No match - draw";
    }
    return `${this.session.playerName(state.turn)} is thinking...`;
  }

  private updateHud(): void {
    this.shell.setChip("level", this.session.levelChip);
    this.shell.setChip("status", this.statusLine());
    this.shell.setChip("skill", this.session.skillLabel);
    this.shell.setChip("hand", String(this.session.hand.length));
    this.shell.setChip("deck", String(this.session.state.deck.length));
    this.shell.setChip("best", this.session.bestLabel);
    this.shell.setActiveSeat(this.session.mySeat as 0 | 1 | 2 | 3);
  }

  /* --------------------------------- result ---------------------------------- */

  private handleRoundEnd(result: UnoResult): void {
    this.pendingResult = result;
    this.scheduleResult();
  }

  private scheduleResult(): void {
    if (this.resultTimer || !this.pendingResult) return;
    this.resultTimer = this.time.delayedCall(RESULT_DELAY, () => {
      this.resultTimer = null;
      const result = this.pendingResult;
      if (!result) return;
      this.pendingResult = null;
      this.showResult(result);
    });
  }

  private showResult(result: UnoResult): void {
    if (result.online) {
      const title = result.win ? "You win!" : `${result.winnerName ?? "Player"} wins`;
      const parts = [`Room ${this.session.online?.code ?? ""}.`];
      if (result.reason === "stalemate") parts.push("The piles ran dry - fewest cards took the round.");
      else if (result.win) parts.push("You shed every card first.");
      else parts.push(`${result.winnerName ?? "They"} shed every card first.`);
      this.shell.showDialog("result", {
        title,
        body: parts.join(" "),
        actions: [
          { label: "Rematch", variant: "primary", onClick: () => this.restartLevel() },
          { label: "Close" },
        ],
      });
      return;
    }
    const title = result.win
      ? result.twoPlayer
        ? `${result.winnerName ?? "Player"} wins!`
        : "You win!"
      : `${result.winnerName ?? "Bot"} wins`;

    const parts: string[] = [];
    const tag = result.endless ? `Endless ${result.level}` : `Level ${result.level}/100`;
    parts.push(`${tag} \u00b7 ${result.name}.`);
    if (result.reason === "stalemate") parts.push("The piles ran dry - fewest cards took the round.");
    else if (result.reason === "cheat") parts.push("Instant-win cheat was used.");
    else if (result.win) parts.push("You shed every card first.");
    else {
      const cards = this.session.state.players[this.session.mySeat]?.hand.length ?? 0;
      parts.push(`They shed every card first. You still hold ${cards} card${cards === 1 ? "" : "s"}.`);
    }
    if (result.clearedCampaign) parts.push("Campaign 100 levels cleared! Endless 101+ is now open.");
    if (result.best) parts.push("New best level!");
    else if (result.campaign) parts.push(`Best level ${this.session.bestLabel}.`);
    if (result.cheated) parts.push("Cheats were used - best level not recorded.");

    const actions: DialogAction[] = [];
    if (result.campaign) {
      if (result.win) {
        actions.push({
          label: result.clearedCampaign ? "Start Endless 101" : "Next level",
          variant: "primary",
          onClick: () => this.nextLevel(),
        });
      } else {
        actions.push({ label: "Retry same deal", variant: "primary", onClick: () => this.restartLevel() });
      }
      actions.push({ label: "Replay level", onClick: () => this.restartLevel() });
    } else {
      actions.push({ label: "Rematch", variant: "primary", onClick: () => this.restartLevel() });
    }

    this.shell.showDialog("result", { title, body: parts.join(" "), actions });
  }

  /* ---------------------------------- menu ----------------------------------- */

  private menuButton(label: string, onClick: () => void): HTMLElement {
    return h(
      "button",
      {
        class: "shell-button",
        type: "button",
        onclick: () => {
          this.shell.hideDialog("menu");
          onClick();
        },
      },
      label,
    );
  }

  private openMenu(): void {
    if (this.isFrozen()) return;
    const session = this.session;
    if (session.onlineMode) {
      this.shell.showDialog("menu", {
        title: "Online room",
        body: h("p", {
          text: `Room ${session.online?.code ?? ""}. ${
            session.over ? "Round selesai." : "Mode online aktif - menu campaign dinonaktifkan."
          }`,
        }),
        actions: session.over
          ? [{ label: "Rematch", variant: "primary", onClick: () => session.restart() }]
          : [{ label: "Close" }],
      });
      return;
    }
    const body = h(
      "div",
      { class: "shell-cheats" },
      this.menuButton(`Campaign - Level ${session.unlocked}`, () => {
        if (session.twoPlayer) session.setTwoPlayer(false);
        session.startLevel(session.unlocked);
        this.afterMenu();
      }),
      this.menuButton(`2 players (pass & play): ${session.twoPlayer ? "ON" : "OFF"}`, () => {
        session.setTwoPlayer(!session.twoPlayer);
        this.afterMenu();
        this.openMenu();
      }),
    );
    this.shell.showDialog("menu", { title: "Game mode", body, actions: [{ label: "Close" }] });
  }

  private afterMenu(): void {
    this.shell.hideDialog("result");
    this.cancelTimers();
    this.pendingResult = null;
    this.lastHandoffKey = "";
    this.resetView();
  }

  private resetView(): void {
    this.selected = 0;
    this.pickerIndex = null;
    this.oneShotHint = null;
    this.flashMessage = "";
    this.renderAll();
    this.updateHud();
  }
}

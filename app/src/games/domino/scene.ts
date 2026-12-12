/*
 * Phaser view for Domino. Rules, AI and campaign state live in
 * logic.ts/levels.ts/session.ts; this file draws the board and turns pointer,
 * keyboard and touch-pad input into moves.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { GameShell } from "../../shell/GameShell";
import {
  type DominoMove,
  type DominoTile,
  type Side,
  TARGET,
  otherSeat,
} from "./logic";
import { DominoSession, MODE_NAMES, type DominoResult } from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const PANEL = tokenColor("color-surface", "dark") ?? 0x171b23;
const BORDER = tokenColor("color-border", "dark") ?? 0x2b3340;
const TEXT = tokenValue("color-text", "dark") || "#e8ecf3";
const MUTED = tokenValue("color-text-muted", "dark") || "#9aa4b5";
const ACCENT = tokenColor("color-primary", "dark") ?? 0x7aa7ff;
const HINT = tokenColor("color-warning", "dark") ?? 0xf0b357;

const TILE_FACE = 0xf8fafc;
const TILE_EDGE = 0xcbd5e1;
const TILE_DOT = 0x18181b;
const TILE_SHADOW = 0x0b1220;

const TILE_W = 52;
const TILE_H = 34;
const TILE_VERT_W = 34;
const TILE_VERT_H = 52;
const MINI_W = 34;
const MINI_H = 22;
const CHAIN_GAP = 3;
const END_RADIUS = 20;
const END_LEFT_X = END_RADIUS + 12;
const CHAIN_VIEW_LEFT = END_RADIUS * 2 + 32;

const AI_DELAY_MIN = 650;
const AI_DELAY_MAX = 1200;
const RESULT_DELAY = 700;
const HINT_MS = 2400;

type Pip = readonly [number, number];

/** Normalised pip positions inside one half of a tile. */
const PIPS: Readonly<Record<number, readonly Pip[]>> = {
  0: [],
  1: [[0.5, 0.5]],
  2: [
    [0.28, 0.28],
    [0.72, 0.72],
  ],
  3: [
    [0.28, 0.28],
    [0.5, 0.5],
    [0.72, 0.72],
  ],
  4: [
    [0.28, 0.28],
    [0.72, 0.28],
    [0.28, 0.72],
    [0.72, 0.72],
  ],
  5: [
    [0.28, 0.28],
    [0.72, 0.28],
    [0.5, 0.5],
    [0.28, 0.72],
    [0.72, 0.72],
  ],
  6: [
    [0.28, 0.22],
    [0.72, 0.22],
    [0.28, 0.5],
    [0.72, 0.5],
    [0.28, 0.78],
    [0.72, 0.78],
  ],
};

interface TileStyle {
  width?: number;
  height?: number;
  vertical?: boolean;
  edge?: number;
  edgeWidth?: number;
  alpha?: number;
}

export interface DominoSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

interface ChainDrag {
  startX: number;
  startPan: number;
}

export class DominoScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: DominoSceneHooks;
  readonly session: DominoSession;

  private oppLayer: Phaser.GameObjects.Container | null = null;
  private chainLayer: Phaser.GameObjects.Container | null = null;
  private handLayer: Phaser.GameObjects.Container | null = null;
  private boardBg: Phaser.GameObjects.Graphics | null = null;
  private oppLabel: Phaser.GameObjects.Text | null = null;
  private statusText: Phaser.GameObjects.Text | null = null;
  private chainZone: Phaser.GameObjects.Zone | null = null;

  private selected: number | null = null;
  private oneShotHint: DominoMove | null = null;
  private chainPan = 0;
  private chainDrag: ChainDrag | null = null;
  private chainOverflow = false;
  private flashMessage = "";

  private aiTimer: Phaser.Time.TimerEvent | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;
  private hintTimer: Phaser.Time.TimerEvent | null = null;
  private flashTimer: Phaser.Time.TimerEvent | null = null;
  private pendingResult: DominoResult | null = null;
  private lastHandoffKey = "";

  constructor(shell: GameShell, hooks: DominoSceneHooks) {
    super("domino");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new DominoSession({
      onHud: () => this.updateHud(),
      onRoundEnd: (result) => this.handleRoundEnd(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.boardBg = this.add.graphics().setDepth(0);
    this.oppLayer = this.add.container(0, 0).setDepth(1);
    this.chainLayer = this.add.container(0, 0).setDepth(2);
    this.handLayer = this.add.container(0, 0).setDepth(3);
    this.oppLabel = this.add
      .text(14, 10, "", { fontFamily: "monospace", fontSize: "11px", fontStyle: "bold", color: MUTED })
      .setDepth(10);
    this.statusText = this.add
      .text(0, 0, "", { fontFamily: "monospace", fontSize: "12px", color: TEXT, align: "center" })
      .setOrigin(0.5)
      .setDepth(10);
    this.chainZone = this.add.zone(0, 0, 10, 10).setOrigin(0).setInteractive();
    this.chainZone.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
      this.chainDrag = { startX: pointer.x, startPan: this.chainPan };
    });

    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.cancelTimers();
      this.hintTimer?.remove(false);
      this.flashTimer?.remove(false);
      this.input.off("pointermove", this.onPointerMove, this);
      this.input.off("pointerup", this.onPointerUp, this);
      this.input.off("pointerupoutside", this.onPointerUp, this);
      this.input.off("wheel", this.onWheel, this);
      this.input.keyboard?.off("keydown", this.handleKey, this);
    });

    this.layout();
    this.updateHud();
  }

  update(): void {
    this.pollPad();
    this.updateAi();
    this.syncHandoff();
    this.syncOnline();
  }

  private syncOnline(): void {
    const state = this.session.state;
    const key = this.session.onlineMode ? `${state.round}|${state.turn}|${state.chain.length}|${state.hands[0].length}|${state.hands[1].length}|${this.session.hand.length}` : "";
    if (key === "" || key === this.onlineKey) return;
    this.onlineKey = key;
    this.renderAll();
    this.updateHud();
  }

  private onlineKey = "";

  /* ------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    this.cancelAi();
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.cancelTimers();
    this.pendingResult = null;
    this.session.restart();
    this.selected = null;
    this.oneShotHint = null;
    this.chainPan = 0;
    this.renderAll();
    this.updateHud();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.cancelTimers();
    this.pendingResult = null;
    this.session.next();
    this.selected = null;
    this.oneShotHint = null;
    this.chainPan = 0;
    this.renderAll();
    this.updateHud();
  }

  /* ------------------------------ cheat bridge ------------------------------ */

  get revealEnabled(): boolean {
    return this.session.cheats.reveal;
  }

  get peekEnabled(): boolean {
    return this.session.cheats.peek;
  }

  get hintEnabled(): boolean {
    return this.session.cheats.hint;
  }

  get canUndo(): boolean {
    return this.session.canUndo;
  }

  get canSkipBot(): boolean {
    return !this.session.twoPlayer && !this.session.over && this.session.state.turn === 1;
  }

  get canAddPoints(): boolean {
    return !this.session.twoPlayer && !this.session.over && this.session.state.mode === "fives";
  }

  get canWinRound(): boolean {
    return !this.session.twoPlayer && !this.session.over;
  }

  toggleRevealCheat(): void {
    this.session.toggleReveal();
    this.renderAll();
  }

  togglePeekCheat(): void {
    this.session.togglePeek();
    this.renderAll();
  }

  toggleHintCheat(): void {
    this.session.toggleHint();
    this.renderHand();
  }

  undoCheat(): void {
    this.cancelResult();
    this.pendingResult = null;
    this.shell.hideDialog("result");
    if (!this.session.undo()) return;
    this.cancelAi();
    this.selected = null;
    this.oneShotHint = null;
    this.renderAll();
    this.updateHud();
  }

  skipBotCheat(): void {
    if (!this.session.skipBot()) return;
    this.cancelAi();
    this.renderAll();
    this.updateHud();
  }

  addPointsCheat(): void {
    if (!this.session.addPoints()) return;
    this.renderAll();
    this.updateHud();
  }

  winRoundCheat(): void {
    if (!this.session.winRound()) return;
    this.renderAll();
    this.updateHud();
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
    this.input.on("pointermove", this.onPointerMove, this);
    this.input.on("pointerup", this.onPointerUp, this);
    this.input.on("pointerupoutside", this.onPointerUp, this);
    this.input.on("wheel", this.onWheel, this);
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
    if (event.code === "KeyM") {
      event.preventDefault();
      this.openMenu();
      return;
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
    if (event.code === "KeyL") {
      this.chooseSide("L");
      return;
    }
    if (event.code === "KeyE") {
      this.chooseSide("R");
      return;
    }
    if (event.code === "KeyD") {
      this.drawMove();
      return;
    }
    if (event.code === "KeyK") {
      this.passMove();
      return;
    }
    if (event.code === "KeyU") {
      this.undoCheat();
      return;
    }
    if (event.code === "Escape") {
      this.selected = null;
      this.renderAll();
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

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    if (!this.chainDrag) return;
    this.chainPan = this.chainDrag.startPan + (pointer.x - this.chainDrag.startX);
    this.renderChain();
  }

  private onPointerUp(): void {
    this.chainDrag = null;
  }

  private onWheel(
    _pointer: Phaser.Input.Pointer,
    _over: unknown,
    _dx: number,
    dy: number,
  ): void {
    if (!this.chainOverflow) return;
    this.chainPan -= dy;
    this.renderChain();
  }

  private pollPad(): void {
    if (this.isFrozen()) return;
    const seat = this.shell.getActiveSeat();
    if (this.shell.consumePress(seat, "left")) this.cycleSelection(-1);
    if (this.shell.consumePress(seat, "right")) this.cycleSelection(1);
    if (this.shell.consumePress(seat, "play")) this.playSelected();
    if (this.shell.consumePress(seat, "draw")) this.drawMove();
    if (this.shell.consumePress(seat, "pass")) this.passMove();
    if (this.shell.consumePress(seat, "hint")) this.showHint();
    if (this.shell.consumePress(seat, "mode")) this.openMenu();
  }

  private cycleSelection(delta: number): void {
    const indexes = this.session.legalTileIndexes();
    if (!indexes.length) return;
    const position = this.selected === null ? -1 : indexes.indexOf(this.selected);
    const next =
      position < 0
        ? indexes[delta > 0 ? 0 : indexes.length - 1]
        : indexes[(position + delta + indexes.length) % indexes.length];
    this.selected = next ?? null;
    this.renderAll();
  }

  private playSelected(): void {
    if (!this.session.turnIsHuman) return;
    const indexes = this.session.legalTileIndexes();
    if (!indexes.length) return;
    if (this.selected === null || !indexes.includes(this.selected)) {
      this.selected = indexes[0] ?? null;
    }
    if (this.selected === null) return;
    const sides = this.session.legalSides(this.selected);
    if (sides.length === 2 && this.session.state.leftEnd !== this.session.state.rightEnd) {
      this.renderAll();
      return;
    }
    const side = sides.includes("R") ? "R" : sides[0];
    if (side) this.doPlay(this.selected, side);
  }

  private chooseSide(side: Side): void {
    if (this.selected === null || !this.session.turnIsHuman) return;
    const sides = this.session.legalSides(this.selected);
    if (sides.length === 2 && this.session.state.leftEnd !== this.session.state.rightEnd && sides.includes(side)) {
      this.doPlay(this.selected, side);
    }
  }

  private onTileTap(tileIdx: number): void {
    if (!this.session.turnIsHuman) return;
    const sides = this.session.legalSides(tileIdx);
    if (!sides.length) {
      this.flash("No match");
      return;
    }
    if (sides.length === 2 && this.session.state.leftEnd !== this.session.state.rightEnd) {
      this.selected = this.selected === tileIdx ? null : tileIdx;
      this.renderAll();
      return;
    }
    const side = sides.includes("R") ? "R" : sides[0];
    if (side) this.doPlay(tileIdx, side);
  }

  private doPlay(tileIdx: number, side: Side): void {
    if (!this.session.playTile(tileIdx, side)) return;
    this.selected = null;
    this.oneShotHint = null;
    this.afterChange();
  }

  private drawMove(): void {
    if (!this.session.drawTile()) return;
    this.selected = null;
    this.afterChange();
  }

  private passMove(): void {
    if (!this.session.passMove()) return;
    this.selected = null;
    this.afterChange();
  }

  private afterChange(): void {
    this.renderAll();
    this.updateHud();
  }

  private flash(message: string): void {
    this.flashMessage = message;
    this.renderStatus();
    this.flashTimer?.remove(false);
    this.flashTimer = this.time.delayedCall(900, () => {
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
        if (this.session.botStep()) this.afterChange();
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
    return `${this.session.levelIndex}|${this.session.state.round}|${this.session.state.turn}|${this.session.handoffPending}`;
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
    });
  }

  /* --------------------------------- layout --------------------------------- */

  private layout(): void {
    const { width } = this.scale;
    const chainTop = 74;
    const chainBottom = Math.max(chainTop + 80, this.scale.height - 150);
    this.boardBg?.clear();
    if (this.boardBg) {
      this.boardBg.fillStyle(PANEL, 0.5);
      this.boardBg.fillRoundedRect(8, chainTop - 6, width - 16, chainBottom - chainTop + 12, 14);
      this.boardBg.lineStyle(1, BORDER, 0.7);
      this.boardBg.strokeRoundedRect(8, chainTop - 6, width - 16, chainBottom - chainTop + 12, 14);
    }
    this.chainZone?.setPosition(CHAIN_VIEW_LEFT, chainTop);
    this.chainZone?.setSize(Math.max(40, width - CHAIN_VIEW_LEFT * 2), chainBottom - chainTop);
    this.renderAll();
  }

  private get chainTop(): number {
    return 74;
  }

  private get chainBottom(): number {
    return Math.max(this.chainTop + 80, this.scale.height - 150);
  }

  private get chainMidY(): number {
    return (this.chainTop + this.chainBottom) / 2;
  }

  /* --------------------------------- render --------------------------------- */

  private renderAll(): void {
    if (!this.chainLayer) return;
    this.renderOpponent();
    this.renderChain();
    this.renderStatus();
    this.renderHand();
  }

  private renderOpponent(): void {
    const layer = this.oppLayer;
    if (!layer) return;
    layer.removeAll(true);
    const oppSeat = otherSeat(this.session.mySeat);
    const hand = this.session.state.hands[oppSeat];
    const name = this.seatName(oppSeat);
    this.oppLabel?.setText(`${name} - ${hand.length} tiles`);

    const reveal = this.session.cheats.reveal && !this.session.twoPlayer;
    const gap = 4;
    const perRow = Math.max(4, Math.floor((this.scale.width - 28 + gap) / (MINI_W + gap)));
    const shown = hand.slice(0, perRow * 2);
    shown.forEach((tile, index) => {
      const row = Math.floor(index / perRow);
      const inRow = Math.min(perRow, shown.length - row * perRow);
      const rowWidth = inRow * MINI_W + (inRow - 1) * gap;
      const x = (this.scale.width - rowWidth) / 2 + (index % perRow) * (MINI_W + gap);
      const y = 32 + row * (MINI_H + gap);
      const graphics = this.add.graphics();
      if (reveal) this.drawTile(graphics, x, y, tile, { width: MINI_W, height: MINI_H });
      else this.drawBack(graphics, x, y, MINI_W, MINI_H);
      layer.add(graphics);
    });
  }

  private renderChain(): void {
    const layer = this.chainLayer;
    if (!layer) return;
    layer.removeAll(true);

    const width = this.scale.width;
    const midY = this.chainMidY;
    const viewportLeft = CHAIN_VIEW_LEFT;
    const viewportWidth = Math.max(40, width - viewportLeft * 2);
    const entries = this.session.state.chain;

    const baseWidths = entries.map((entry) => (entry.L === entry.R ? TILE_VERT_W : TILE_W));
    const total =
      baseWidths.reduce((sum, value) => sum + value, 0) + Math.max(0, entries.length - 1) * CHAIN_GAP;
    const scale = total > viewportWidth ? Math.max(0.3, viewportWidth / total) : 1;
    const contentWidth = total * scale;
    const overflow = Math.max(0, contentWidth - viewportWidth);
    this.chainOverflow = overflow > 0;
    this.chainPan = Phaser.Math.Clamp(this.chainPan, -overflow / 2, overflow / 2);

    if (!entries.length) {
      const empty = this.add
        .text(width / 2, midY, "Play any tile to open the chain", {
          fontFamily: "monospace",
          fontSize: "13px",
          color: MUTED,
        })
        .setOrigin(0.5);
      layer.add(empty);
    } else {
      let x = viewportLeft + (viewportWidth - contentWidth) / 2 + this.chainPan;
      for (const entry of entries) {
        const vertical = entry.L === entry.R;
        const baseW = vertical ? TILE_VERT_W : TILE_W;
        const baseH = vertical ? TILE_VERT_H : TILE_H;
        const w = baseW * scale;
        const tileH = baseH * scale;
        const graphics = this.add.graphics();
        this.drawTile(graphics, x, midY - tileH / 2, { a: entry.L, b: entry.R }, {
          width: w,
          height: tileH,
          vertical,
        });
        layer.add(graphics);
        x += w + CHAIN_GAP * scale;
      }
    }

    const sides = this.selected === null ? [] : this.session.legalSides(this.selected);
    const ambiguous =
      sides.length === 2 && this.session.state.leftEnd !== this.session.state.rightEnd;
    this.drawEnd("L", END_LEFT_X, midY, this.session.state.leftEnd, ambiguous && sides.includes("L"));
    this.drawEnd("R", width - END_LEFT_X, midY, this.session.state.rightEnd, ambiguous && sides.includes("R"));
  }

  private drawEnd(side: Side, cx: number, cy: number, value: number | null, live: boolean): void {
    const layer = this.chainLayer;
    if (!layer) return;
    const graphics = this.add.graphics();
    graphics.fillStyle(live ? ACCENT : PANEL, live ? 0.24 : 1);
    graphics.fillCircle(cx, cy, END_RADIUS);
    graphics.lineStyle(live ? 2.4 : 1, live ? ACCENT : BORDER, 1);
    graphics.strokeCircle(cx, cy, END_RADIUS);
    layer.add(graphics);

    const label = this.add
      .text(cx, cy, value === null ? "\u2013" : String(value), {
        fontFamily: "monospace",
        fontSize: "16px",
        fontStyle: "bold",
        color: live ? TEXT : MUTED,
      })
      .setOrigin(0.5);
    layer.add(label);

    if (live) {
      const zone = this.add
        .zone(cx, cy, END_RADIUS * 2, END_RADIUS * 2)
        .setInteractive(new Phaser.Geom.Circle(END_RADIUS, END_RADIUS, END_RADIUS), Phaser.Geom.Circle.Contains);
      zone.on("pointerdown", () => this.chooseSide(side));
      layer.add(zone);
    }
  }

  private renderStatus(): void {
    const text = this.statusText;
    if (!text) return;
    text.setPosition(this.scale.width / 2, this.scale.height - 132);
    text.setWordWrapWidth(Math.max(120, this.scale.width - 28));
    text.setText(this.statusMessage());
  }

  private statusMessage(): string {
    const state = this.session.state;
    if (this.flashMessage) return this.flashMessage;
    if (this.session.handoffPending) return `Pass the device to Player ${state.turn + 1}`;
    if (state.over) return this.endReason();
    if (this.session.turnIsHuman && !this.session.legalTileIndexes().length) {
      return this.session.canDraw ? "No match - draw from the boneyard" : "No match - pass";
    }
    const last = this.lastMessage();
    if (last) return last;
    if (this.session.mode === "campaign") return `Objective: ${this.session.objectiveLabel}`;
    if (this.session.matchOver) return "Match over";
    return this.session.turnIsHuman ? "Your turn" : `${this.seatName(state.turn)} is thinking...`;
  }

  private lastMessage(): string {
    const last = this.session.state.last;
    if (!last) return "";
    const who = this.seatName(last.by);
    switch (last.kind) {
      case "play":
        return `${who} played ${last.a}|${last.b}${last.gained ? ` (+${last.gained})` : ""}`;
      case "draw":
        return `${who} drew ${last.drew}`;
      case "drawpass":
        return `${who} drew ${last.drew} - passed`;
      case "pass":
        return `${who} passed`;
      case "skip":
        return "Bot skipped";
      case "cheat":
        return "Cheat applied";
      default:
        return "";
    }
  }

  private endReason(): string {
    const end = this.session.state.endInfo;
    if (!end) return "";
    const name = end.winner === null ? "Nobody" : this.seatName(end.winner);
    const my = this.session.mySeat;
    if (end.kind === "domino") return `${name} dominoed${end.gained ? ` (+${end.gained})` : ""}`;
    if (end.kind === "locked") {
      return `Locked - ${this.seatName(my)} ${end.pips[my]} / ${this.seatName(otherSeat(my))} ${end.pips[otherSeat(my)]} pips`;
    }
    return `${name} reached ${TARGET}`;
  }

  private renderHand(): void {
    const layer = this.handLayer;
    if (!layer) return;
    layer.removeAll(true);
    if (this.session.handoffPending) return;
    const hand = this.session.hand;
    if (!hand.length) return;

    const width = this.scale.width;
    const margin = 14;
    const gap = 5;
    const available = width - margin * 2;
    const minW = 30;
    const maxPerRow = Math.max(1, Math.floor((available + gap) / (minW + gap)));
    const rows = Math.max(1, Math.ceil(hand.length / maxPerRow));
    const perRow = Math.ceil(hand.length / rows);
    const tileW = Math.min(64, (available - gap * (perRow - 1)) / perRow);
    const tileH = tileW * 0.68;
    const rowGap = 4;
    const totalH = rows * tileH + (rows - 1) * rowGap;
    const baseY = this.scale.height - 12 - totalH;
    const legal = new Set(this.session.legalTileIndexes());
    const hint = this.currentHint();

    hand.forEach((tile, index) => {
      const row = Math.floor(index / perRow);
      const inRow = Math.min(perRow, hand.length - row * perRow);
      const rowWidth = inRow * tileW + (inRow - 1) * gap;
      const x = (width - rowWidth) / 2 + (index % perRow) * (tileW + gap);
      const y = baseY + row * (tileH + rowGap);
      const isLegal = legal.has(index);
      const isSelected = this.selected === index;
      const isHint = hint?.tileIdx === index;
      const graphics = this.add.graphics();
      this.drawTile(graphics, x, isSelected ? y - 3 : y, tile, {
        width: tileW,
        height: tileH,
        edge: isHint ? HINT : isSelected ? ACCENT : isLegal ? 0x94a3b8 : TILE_EDGE,
        edgeWidth: isHint || isSelected ? 2.6 : isLegal ? 1.8 : 1,
        alpha: isLegal ? 1 : 0.42,
      });
      layer.add(graphics);

      if (isHint && hint) {
        const badge = this.add
          .text(x + tileW - 3, y - 6, hint.side, {
            fontFamily: "monospace",
            fontSize: "9px",
            fontStyle: "bold",
            color: TEXT,
            backgroundColor: "#B7791F",
            padding: { left: 3, right: 3, top: 1, bottom: 1 },
          })
          .setOrigin(1, 0);
        layer.add(badge);
      }

      const zone = this.add
        .zone(x, y, tileW, tileH)
        .setOrigin(0)
        .setInteractive({ useHandCursor: isLegal });
      zone.on("pointerdown", () => this.onTileTap(index));
      layer.add(zone);
    });
  }

  private currentHint(): DominoMove | null {
    if (!this.session.turnIsHuman) return null;
    if (this.oneShotHint) return this.oneShotHint;
    if (this.session.cheats.hint) return this.session.hintMove();
    return null;
  }

  private showHint(): void {
    if (this.isFrozen()) return;
    const move = this.session.hintMove();
    if (!move) return;
    this.oneShotHint = move;
    this.selected = move.tileIdx;
    this.renderAll();
    this.hintTimer?.remove(false);
    this.hintTimer = this.time.delayedCall(HINT_MS, () => {
      this.hintTimer = null;
      this.oneShotHint = null;
      this.renderHand();
    });
  }

  /* -------------------------------- tile art -------------------------------- */

  private drawTile(
    graphics: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    tile: DominoTile,
    style: TileStyle = {},
  ): void {
    const vertical = Boolean(style.vertical);
    const width = style.width ?? (vertical ? TILE_VERT_W : TILE_W);
    const height = style.height ?? (vertical ? TILE_VERT_H : TILE_H);
    graphics.setAlpha(style.alpha ?? 1);
    graphics.fillStyle(TILE_SHADOW, 0.8);
    graphics.fillRoundedRect(x + 2, y + 3, width, height, 5);
    graphics.fillStyle(TILE_FACE, 1);
    graphics.fillRoundedRect(x, y, width, height, 5);
    graphics.lineStyle(style.edgeWidth ?? 1, style.edge ?? TILE_EDGE, 1);
    graphics.strokeRoundedRect(x, y, width, height, 5);

    const radius = Math.max(1.1, Math.min(width, height) * 0.08);
    graphics.fillStyle(TILE_DOT, 1);
    if (vertical) {
      const halfH = height / 2;
      graphics.lineStyle(1.2, TILE_EDGE, 1);
      graphics.lineBetween(x + 4, y + halfH, x + width - 4, y + halfH);
      for (const [px, py] of PIPS[tile.a] ?? []) {
        graphics.fillCircle(x + px * width, y + py * halfH, radius);
      }
      for (const [px, py] of PIPS[tile.b] ?? []) {
        graphics.fillCircle(x + px * width, y + halfH + py * halfH, radius);
      }
    } else {
      const halfW = width / 2;
      graphics.lineStyle(1.2, TILE_EDGE, 1);
      graphics.lineBetween(x + halfW, y + 4, x + halfW, y + height - 4);
      for (const [px, py] of PIPS[tile.a] ?? []) {
        graphics.fillCircle(x + px * halfW, y + py * height, radius);
      }
      for (const [px, py] of PIPS[tile.b] ?? []) {
        graphics.fillCircle(x + halfW + px * halfW, y + py * height, radius);
      }
    }
  }

  private drawBack(
    graphics: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    width: number,
    height: number,
  ): void {
    graphics.fillStyle(TILE_SHADOW, 0.8);
    graphics.fillRoundedRect(x + 2, y + 2, width, height, 4);
    graphics.fillStyle(0x334155, 1);
    graphics.fillRoundedRect(x, y, width, height, 4);
    graphics.lineStyle(1, 0x64748b, 1);
    graphics.strokeRoundedRect(x, y, width, height, 4);
    graphics.lineStyle(1, 0x475569, 1);
    graphics.strokeRoundedRect(x + 3, y + 3, width - 6, height - 6, 3);
    graphics.lineStyle(1.4, 0x64748b, 0.8);
    const innerX = x + 4;
    const innerY = y + 4;
    const innerW = Math.max(1, width - 8);
    const innerH = Math.max(1, height - 8);
    for (let offset = -innerH; offset < innerW; offset += 7) {
      const x1 = innerX + Math.max(0, offset);
      const y1 = innerY + Math.max(0, -offset);
      const x2 = innerX + Math.min(innerW, offset + innerH);
      const y2 = innerY + Math.min(innerH, innerW - offset);
      if (x1 < x2) graphics.lineBetween(x1, y1, x2, y2);
    }
  }

  /* ---------------------------------- HUD ----------------------------------- */

  private seatName(seat: number): string {
    if (this.session.onlineMode) {
      return this.session.online?.names[seat] ?? `P${seat + 1}`;
    }
    if (this.session.twoPlayer) return `Player ${seat + 1}`;
    return seat === 0 ? "You" : "Bot";
  }

  private turnText(): string {
    const state = this.session.state;
    if (this.session.handoffPending) return "Pass";
    if (state.over) return "Over";
    if (this.session.onlineMode) {
      return state.turn === this.session.onlineSeat ? "You" : `P${state.turn + 1}`;
    }
    if (state.turn === 0) return this.session.twoPlayer ? "P1" : "You";
    return this.session.twoPlayer ? "P2" : "Bot";
  }

  private scoreText(): string {
    const state = this.session.state;
    if (state.mode === "fives" || this.session.onlineMode) {
      const names: [string, string] = this.session.onlineMode
        ? [this.seatName(0), this.seatName(1)]
        : this.session.twoPlayer
          ? ["P1", "P2"]
          : ["You", "Bot"];
      return `${names[0]} ${state.score[0]} \u00b7 ${names[1]} ${state.score[1]}`;
    }
    const record = this.session.record;
    return `${record.wins}W \u00b7 ${record.losses}L`;
  }

  private updateHud(): void {
    this.shell.setChip("level", this.session.levelChip);
    this.shell.setChip("mode", this.session.modeName);
    this.shell.setChip("turn", this.turnText());
    this.shell.setChip("score", this.scoreText());
    this.shell.setChip("best", this.session.bestLabel);
    this.shell.setChip("yard", String(this.session.state.boneyard.length));
    this.shell.setChip("chain", String(this.session.state.chain.length));
    this.shell.setChip("hand", String(this.session.hand.length));
    this.shell.setActiveSeat(
      (this.session.onlineMode ? this.session.onlineSeat : this.session.twoPlayer ? this.session.viewer : 0) as 0 | 1,
    );
  }

  /* --------------------------------- result --------------------------------- */

  private handleRoundEnd(result: DominoResult): void {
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

  private showResult(result: DominoResult): void {
    if (this.session.onlineMode) {
      const title = result.tie ? "Tie" : result.winner === this.session.onlineSeat ? "You win!" : "You lose";
      this.shell.showDialog("result", {
        title,
        body: `Room ${this.session.online?.code ?? ""}. ${this.endReason()}`,
        actions: [
          { label: "Rematch", variant: "primary", onClick: () => this.restartLevel() },
          { label: "Close" },
        ],
      });
      return;
    }
    const title = this.resultTitle(result);
    const actions: Array<{ label: string; variant?: "primary"; onClick?: () => void }> = [];
    if (result.campaign) {
      actions.push({ label: "Replay", onClick: () => this.restartLevel() });
      actions.push(
        result.met
          ? { label: "Next level", variant: "primary", onClick: () => this.nextLevel() }
          : { label: "Try again", variant: "primary", onClick: () => this.restartLevel() },
      );
    } else if (result.mode === "fives" && !result.matchOver) {
      actions.push({ label: "Next round", variant: "primary", onClick: () => this.nextRound() });
      actions.push({ label: "Menu", onClick: () => this.openMenu() });
    } else {
      actions.push({ label: "Play again", variant: "primary", onClick: () => this.restartLevel() });
      actions.push({ label: "Menu", onClick: () => this.openMenu() });
    }

    this.shell.showDialog("result", {
      title,
      body: this.resultBody(result),
      actions,
    });
  }

  private resultTitle(result: DominoResult): string {
    if (result.campaign) return result.met ? "Level clear!" : "Level failed";
    if (result.tie) return "Tie";
    if (result.mode === "fives" && result.matchOver) {
      if (result.winner === null) return "Match over";
      if (result.winner === 0 && !this.session.twoPlayer) return "You win the match";
      return `${this.seatName(result.winner)} wins the match`;
    }
    if (result.winner === null) return "Tie";
    if (result.winner === 0 && !this.session.twoPlayer) return "You win!";
    return `${this.seatName(result.winner)} wins`;
  }

  private resultBody(result: DominoResult): string {
    const parts: string[] = [];
    parts.push(
      result.campaign
        ? `Level ${result.level} \u00b7 ${result.name}.`
        : `${MODE_NAMES[result.mode]} free play.`,
    );
    parts.push(this.endReason());
    if (result.campaign) {
      parts.push(`Objective: ${this.session.objectiveLabel}.`);
      if (result.objective.type === "score_round") {
        parts.push(`You scored ${result.roundPoints[0]}.`);
      }
      if (result.objective.type === "win_margin") parts.push(`Margin ${result.margin}.`);
      parts.push(result.met ? "Objective met." : "Objective not met.");
    } else if (result.mode === "fives") {
      parts.push(`You ${result.score[0]} / Bot ${result.score[1]}.`);
      if (result.matchOver) parts.push("Match complete.");
      else parts.push("First to 100 wins the match.");
    }
    if (result.best) parts.push("New best!");
    else if (result.campaign) parts.push(`Best ${this.session.bestLabel}.`);
    if (result.cheated) parts.push("Cheat used - best score not saved.");
    return parts.join(" ");
  }

  private nextRound(): void {
    this.shell.hideDialog("result");
    this.cancelTimers();
    this.pendingResult = null;
    this.session.nextRound();
    this.selected = null;
    this.oneShotHint = null;
    this.chainPan = 0;
    this.renderAll();
    this.updateHud();
  }

  /* ---------------------------------- menu ---------------------------------- */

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
    const session = this.session;
    const body = h(
      "div",
      { class: "shell-cheats" },
      this.menuButton(`Campaign - Level ${session.unlocked}`, () => {
        session.startLevel(session.unlocked);
        this.afterMenu();
      }),
      this.menuButton("Free play - Draw", () => {
        session.startFreePlay("draw");
        this.afterMenu();
      }),
      this.menuButton("Free play - Block", () => {
        session.startFreePlay("block");
        this.afterMenu();
      }),
      this.menuButton("Free play - All Fives", () => {
        session.startFreePlay("fives");
        this.afterMenu();
      }),
      this.menuButton(`2 players (pass & play): ${session.twoPlayer ? "ON" : "OFF"}`, () => {
        session.setTwoPlayer(!session.twoPlayer);
        this.afterMenu();
        this.openMenu();
      }),
    );
    this.shell.showDialog("menu", {
      title: "Game mode",
      body,
      actions: [{ label: "Close" }],
    });
  }

  private afterMenu(): void {
    this.shell.hideDialog("result");
    this.cancelTimers();
    this.pendingResult = null;
    this.selected = null;
    this.oneShotHint = null;
    this.chainPan = 0;
    this.lastHandoffKey = "";
    this.renderAll();
    this.updateHud();
  }
}

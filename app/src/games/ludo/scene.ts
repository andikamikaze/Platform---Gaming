/*
 * Phaser view for Ludo. Rules, AI and campaign state live in
 * logic.ts/session.ts; this file draws the board and wires pointer, keyboard
 * and touch-pad input.
 */
import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  BOARD_PX,
  CELL,
  HOME_POS,
  HOME_SPOTS,
  SAFE_TRACK,
  SEAT_LABELS,
  SEAT_START,
  SEAT_STRETCH,
  TRACK,
  YARD_SLOTS,
  type CellCoord,
  type Point,
  type Seat,
  isSeat,
  objectiveText,
  pawnPoint,
  stackOffsets,
  trackCellIndex,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { LudoSession, type LudoResult } from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const PANEL = tokenColor("color-surface", "dark") ?? 0x171b23;
const BORDER = tokenColor("color-border", "dark") ?? 0x2b3340;
const MUTED = tokenValue("color-text-muted", "dark") || "#94a3b8";
const ACCENT = tokenColor("color-primary", "dark") ?? 0x7aa7ff;

const BOARD_BG = 0x0d1526;
const TRACK_FILL = 0x131d33;
const SAFE_STROKE = 0x5b6b85;

interface Palette {
  color: number;
  yard: number;
  stretch: number;
  start: number;
  tri: number;
}

/* Legacy board palette, converted to Phaser hex numbers. */
const RED_PALETTE: Palette = {
  color: 0xef4444,
  yard: 0x2a1418,
  stretch: 0x4c1d24,
  start: 0x7f1d1d,
  tri: 0xdc2626,
};
const BLUE_PALETTE: Palette = {
  color: 0x3b82f6,
  yard: 0x111a30,
  stretch: 0x1c2f55,
  start: 0x1e40af,
  tri: 0x2563eb,
};
const GREEN_PALETTE: Palette = {
  color: 0x22c55e,
  yard: 0x0f2016,
  stretch: 0x16351f,
  start: 0x166534,
  tri: 0x16a34a,
};
const YELLOW_PALETTE: Palette = {
  color: 0xeab308,
  yard: 0x221c0c,
  stretch: 0x3a2f10,
  start: 0x713f12,
  tri: 0xca8a04,
};

const SEAT_PALETTES: readonly Palette[] = [
  RED_PALETTE,
  BLUE_PALETTE,
  GREEN_PALETTE,
  YELLOW_PALETTE,
];

function paletteFor(seat: Seat): Palette {
  return SEAT_PALETTES[seat] ?? RED_PALETTE;
}

const STAR_SHAPE: readonly (readonly [number, number])[] = [
  [0, -7.2],
  [1.8, -2.5],
  [6.9, -2.2],
  [2.9, 0.9],
  [4.2, 5.8],
  [0, 3.1],
  [-4.2, 5.8],
  [-2.9, 0.9],
  [-6.9, -2.2],
  [-1.8, -2.5],
];

const PIPS: Record<number, readonly (readonly [number, number])[]> = {
  1: [[32, 32]],
  2: [[21, 21], [43, 43]],
  3: [[21, 21], [32, 32], [43, 43]],
  4: [[21, 21], [43, 21], [21, 43], [43, 43]],
  5: [[21, 21], [43, 21], [32, 32], [21, 43], [43, 43]],
  6: [[21, 18], [43, 18], [21, 32], [43, 32], [21, 46], [43, 46]],
};

const HINT_MS = 2600;

export interface LudoSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

interface BoardMetrics {
  left: number;
  top: number;
  scale: number;
}

export class LudoScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: LudoSceneHooks;
  readonly session: LudoSession;

  private boardGraphics: Phaser.GameObjects.Graphics | null = null;
  private pawnLayer: Phaser.GameObjects.Container | null = null;
  private onlineVersion = -1;
  private dieGraphics: Phaser.GameObjects.Graphics | null = null;
  private dieZone: Phaser.GameObjects.Rectangle | null = null;
  private forceLabel: Phaser.GameObjects.Text | null = null;
  private msgText: Phaser.GameObjects.Text | null = null;

  private metrics: BoardMetrics = { left: 0, top: 0, scale: 1 };
  private dieX = 0;
  private dieY = 0;

  private selectedPawn: number | null = null;
  private aiTimer: Phaser.Time.TimerEvent | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;
  private hintTimer: Phaser.Time.TimerEvent | null = null;
  private pendingResult: LudoResult | null = null;

  constructor(shell: GameShell, hooks: LudoSceneHooks) {
    super("ludo");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new LudoSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.handleResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.boardGraphics = this.add.graphics().setDepth(0);
    this.pawnLayer = this.add.container(0, 0).setDepth(3);

    this.dieGraphics = this.add.graphics().setDepth(5);
    this.dieZone = this.add
      .rectangle(0, 0, 56, 56, 0xffffff, 0.001)
      .setInteractive({ useHandCursor: true });
    this.dieZone.on("pointerdown", () => this.tryRoll());

    this.forceLabel = this.add
      .text(0, 0, "", {
        fontFamily: "monospace",
        fontSize: "10px",
        fontStyle: "bold",
        color: MUTED,
      })
      .setOrigin(0.5)
      .setDepth(6);

    this.msgText = this.add
      .text(0, 0, "", {
        fontFamily: "monospace",
        fontSize: "11px",
        color: MUTED,
        lineSpacing: 3,
      })
      .setOrigin(0, 0.5)
      .setDepth(6);

    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.cancelTimers();
      this.input.keyboard?.off("keydown", this.handleKey, this);
    });
    this.updateHud();
  }

  update(): void {
    this.pollPad();
    this.updateAi();
    this.syncOnline();
  }

  private syncOnline(): void {
    const version = this.session.online?.version ?? -1;
    if (version === this.onlineVersion) return;
    this.onlineVersion = version;
    this.selectedPawn = this.session.canHumanChoose ? (this.session.state.movable[0] ?? null) : null;
    this.updateHud();
    this.refresh(false);
  }

  /* ------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    this.cancelAi();
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.cancelTimers();
    this.shell.hideDialog("result");
    this.session.restart();
    this.selectedPawn = null;
    this.updateHud();
    this.refresh(false);
  }

  nextLevel(): void {
    this.cancelTimers();
    this.shell.hideDialog("result");
    this.session.next();
    this.selectedPawn = null;
    this.updateHud();
    this.refresh(false);
  }

  get shieldEnabled(): boolean {
    return this.session.state.shield;
  }

  get forcedDice(): number | null {
    return this.session.forceDice;
  }

  armDice(value: number): void {
    this.session.armDice(value);
    this.afterCheat();
  }

  toggleShield(): void {
    this.session.toggleShield();
    this.afterCheat();
  }

  releaseAll(): void {
    this.session.releaseAll();
    this.afterCheat();
  }

  warpHome(): void {
    this.session.warpHome();
    this.afterCheat();
  }

  banishFoes(): void {
    this.session.banishFoes();
    this.afterCheat();
  }

  winInstantly(): void {
    this.session.winInstantly();
    this.afterCheat();
  }

  /* -------------------------------- lifecycle ------------------------------- */

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen();
  }

  private get canRoll(): boolean {
    return !this.isFrozen() && this.session.canHumanRoll;
  }

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
  }

  private handleKey(event: KeyboardEvent): void {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) {
      return;
    }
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
    if (event.code === "KeyI") {
      event.preventDefault();
      this.requestHint();
      return;
    }
    if (event.code === "KeyR") {
      event.preventDefault();
      this.restartLevel();
      return;
    }

    if (this.isFrozen()) return;
    if (target instanceof HTMLElement && target.closest("button")) return;

    if (event.code === "Space") {
      event.preventDefault();
      this.tryRoll();
      return;
    }
    if (event.code === "ArrowLeft" || event.code === "ArrowUp") {
      event.preventDefault();
      this.cyclePawn(-1);
      return;
    }
    if (event.code === "ArrowRight" || event.code === "ArrowDown") {
      event.preventDefault();
      this.cyclePawn(1);
      return;
    }
    const digit = Number(event.key);
    if (Number.isInteger(digit) && digit >= 1 && digit <= 4) {
      event.preventDefault();
      this.tryChoose(digit - 1);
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

  private pollPad(): void {
    if (this.isFrozen()) {
      this.drainPad();
      return;
    }
    if (this.shell.consumePress(0, "roll")) this.tryRoll();
    if (this.shell.consumePress(0, "move")) {
      const pawn = this.selectedPawn ?? this.session.state.movable[0] ?? null;
      if (pawn !== null) this.tryChoose(pawn);
    }
    if (this.shell.consumePress(0, "hint")) this.requestHint();
    const back = this.shell.consumePress(0, "left") || this.shell.consumePress(0, "up");
    const forward = this.shell.consumePress(0, "right") || this.shell.consumePress(0, "down");
    if (back) this.cyclePawn(-1);
    if (forward) this.cyclePawn(1);
  }

  /** Drops pad presses made while a dialog or the pause overlay was up. */
  private drainPad(): void {
    for (const control of ["roll", "move", "hint", "left", "right", "up", "down"]) {
      this.shell.consumePress(0, control);
    }
  }

  private cyclePawn(delta: number): void {
    if (!this.session.canHumanChoose) return;
    const movable = this.session.state.movable;
    if (!movable.length) return;
    const current = this.selectedPawn === null ? -1 : movable.indexOf(this.selectedPawn);
    this.selectedPawn = movable[(current + delta + movable.length) % movable.length] ?? null;
    this.refresh(false);
  }

  /* --------------------------------- actions -------------------------------- */

  private tryRoll(): void {
    if (this.isFrozen()) return;
    if (this.session.rollHuman()) this.afterAction();
  }

  private tryChoose(pawn: number): void {
    if (this.isFrozen()) return;
    if (!this.session.canHumanChoose || !this.session.state.movable.includes(pawn)) return;
    this.selectedPawn = pawn;
    if (this.session.choosePawn(pawn)) this.afterAction();
  }

  private requestHint(): void {
    if (this.isFrozen()) return;
    const pick = this.session.showHint();
    if (pick === null) return;
    this.selectedPawn = pick;
    this.refresh(false);
    this.hintTimer?.remove(false);
    this.hintTimer = this.time.delayedCall(HINT_MS, () => {
      this.hintTimer = null;
      this.session.clearHint();
      this.refresh(false);
    });
  }

  private afterAction(): void {
    this.updateHud();
    this.selectedPawn = this.session.canHumanChoose
      ? (this.session.state.movable[0] ?? null)
      : null;
    this.refresh(true);
  }

  private afterCheat(): void {
    this.updateHud();
    this.selectedPawn = this.session.canHumanChoose
      ? (this.session.state.movable[0] ?? null)
      : null;
    this.refresh(false);
  }

  /* -------------------------------- turn flow ------------------------------- */

  private updateAi(): void {
    if (this.isFrozen()) {
      this.cancelAi();
      return;
    }
    if (this.aiTimer || !this.session.needsAi) return;
    this.aiTimer = this.time.delayedCall(this.session.aiDelay, () => {
      this.aiTimer = null;
      if (this.isFrozen() || !this.session.needsAi) return;
      if (!this.session.aiStep()) return;
      this.updateHud();
      this.selectedPawn = this.session.canHumanChoose
        ? (this.session.state.movable[0] ?? null)
        : null;
      this.refresh(true);
    });
  }

  private cancelAi(): void {
    this.aiTimer?.remove(false);
    this.aiTimer = null;
  }

  private cancelTimers(): void {
    this.cancelAi();
    this.resultTimer?.remove(false);
    this.resultTimer = null;
    this.hintTimer?.remove(false);
    this.hintTimer = null;
    this.pendingResult = null;
    this.tweens.killAll();
  }

  /* ---------------------------------- result -------------------------------- */

  private handleResult(result: LudoResult): void {
    this.pendingResult = result;
    this.scheduleResult();
  }

  private scheduleResult(): void {
    if (this.resultTimer || !this.pendingResult) return;
    this.resultTimer = this.time.delayedCall(520, () => {
      this.resultTimer = null;
      const result = this.pendingResult;
      if (!result) return;
      this.pendingResult = null;
      this.showResult(result);
    });
  }

  private showResult(result: LudoResult): void {
    const title = result.won
      ? result.cleared
        ? "Level cleared!"
        : "You win"
      : "Blue wins";
    const parts = [`Level ${result.level} \u00b7 ${result.name}.`];
    parts.push(
      `Captures \u2014 You ${result.captures[0]} / Blue ${result.captures[1]}. ` +
        `Rolls \u2014 You ${result.rolls[0]} / Blue ${result.rolls[1]}.`,
    );
    parts.push(`Objective: ${objectiveText(result.objective)}${result.tip ? ` \u2014 ${result.tip}` : ""}`);
    if (result.cleared) {
      parts.push(
        result.level >= CAMPAIGN_LEVELS
          ? `Endless scenario ${result.level + 1} unlocked.`
          : `Next: level ${result.level + 1}.`,
      );
    } else if (result.won) {
      parts.push("Objective missed \u2014 retry this scenario to advance.");
    } else {
      parts.push("Try this level again.");
    }
    if (result.cheated) parts.push("Cheat used \u2014 best score not saved.");

    const actions: DialogAction[] = [{ label: "Replay", onClick: () => this.restartLevel() }];
    if (result.cleared) {
      actions.push({ label: "Next level", variant: "primary", onClick: () => this.nextLevel() });
    } else {
      actions.push({ label: "Try again", variant: "primary", onClick: () => this.restartLevel() });
    }
    this.shell.showDialog("result", { title, body: parts.join(" "), actions });
  }

  /* ---------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const state = this.session.state;
    this.shell.setChip(
      "turn",
      this.session.over ? "OVER" : (SEAT_LABELS[state.turn] ?? "?").toUpperCase(),
    );
    this.shell.setChip("status", this.statusText());
    this.shell.setChip("level", this.session.levelLabel);
    this.shell.setChip("objective", this.session.objectiveLabel);
    const seat = this.session.onlineSeat;
    const rivalSeat = (seat + 1) % Math.max(2, state.activeSeats);
    const rival: Seat = isSeat(rivalSeat) ? rivalSeat : 0;
    this.shell.setChip("you", `${this.session.humanHome}/4 \u00b7 ${state.caps[seat]} caps`);
    this.shell.setChip("ai", `${this.session.aiHome}/4 \u00b7 ${state.caps[rival]} caps`);
    this.shell.setChip("best", this.session.bestLabel);
    this.shell.setChip("mode", this.session.modeLabel);
    this.shell.setActiveSeat(seat);
  }

  private statusText(): string {
    const state = this.session.state;
    if (this.session.over) {
      if (this.session.onlineMode) {
        return state.winner === this.session.onlineSeat ? "You win" : "You lose";
      }
      if (state.winner === 0) return state.levelCleared ? "Level cleared" : "You win";
      return "Blue wins";
    }
    if (this.session.onlineMode) {
      if (this.session.humanTurn) return state.phase === "choose" ? "Pick a pawn" : "Your turn";
      return state.phase === "choose" ? `P${state.turn + 1} picking` : `P${state.turn + 1} thinking`;
    }
    if (state.turn === 0) return state.phase === "choose" ? "Pick a pawn" : "Your turn";
    return state.phase === "choose" ? "Blue picking" : "Blue thinking";
  }

  /* --------------------------------- layout --------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const margin = 16;
    const reserveTop = 64;
    const availableWidth = Math.max(160, width - margin * 2);
    const availableHeight = Math.max(160, height - reserveTop - margin * 2);
    const boardSize = Math.min(availableWidth, availableHeight, 640);
    const scale = boardSize / BOARD_PX;
    const left = (width - boardSize) / 2;
    const top = reserveTop + (availableHeight - boardSize) / 2;
    this.metrics = { left, top, scale };

    this.drawBoard();

    this.dieX = Math.min(width - 44, left + boardSize - 30);
    this.dieY = 26;
    this.dieZone?.setPosition(this.dieX, this.dieY);
    this.forceLabel?.setPosition(this.dieX, this.dieY + 30);
    this.msgText?.setPosition(left, 32).setWordWrapWidth(Math.max(110, boardSize - 92));
    this.refresh(false);
  }

  private toScreen(boardX: number, boardY: number): Point {
    const { left, top, scale } = this.metrics;
    return { x: left + boardX * scale, y: top + boardY * scale };
  }

  /* --------------------------------- board ---------------------------------- */

  private drawBoard(): void {
    const graphics = this.boardGraphics;
    if (!graphics) return;
    const { left, top, scale } = this.metrics;
    const px = (value: number): number => left + value * scale;
    const py = (value: number): number => top + value * scale;
    const span = BOARD_PX * scale;
    graphics.clear();

    graphics.fillStyle(PANEL, 0.95);
    graphics.fillRoundedRect(left - 8 * scale, top - 8 * scale, span + 16 * scale, span + 16 * scale, 14);
    graphics.lineStyle(Math.max(1, 1.2 * scale), BORDER, 1);
    graphics.strokeRoundedRect(left - 8 * scale, top - 8 * scale, span + 16 * scale, span + 16 * scale, 14);

    graphics.fillStyle(BOARD_BG, 1);
    graphics.fillRoundedRect(px(1), py(1), (BOARD_PX - 2) * scale, (BOARD_PX - 2) * scale, 16 * scale);
    graphics.lineStyle(Math.max(1, 1.5 * scale), BORDER, 1);
    graphics.strokeRoundedRect(px(1), py(1), (BOARD_PX - 2) * scale, (BOARD_PX - 2) * scale, 16 * scale);

    this.drawYard(graphics, px, py, scale, 0, 0, RED_PALETTE);
    this.drawYard(graphics, px, py, scale, 360, 0, GREEN_PALETTE);
    this.drawYard(graphics, px, py, scale, 0, 360, YELLOW_PALETTE);
    this.drawYard(graphics, px, py, scale, 360, 360, BLUE_PALETTE);

    const trackFill = (trackIndex: number): number => {
      const seat = SEAT_START.indexOf(trackIndex);
      if (isSeat(seat)) return paletteFor(seat).start;
      return TRACK_FILL;
    };
    TRACK.forEach((coord, index) => {
      this.drawCell(graphics, px, py, scale, coord, trackFill(index));
    });

    SEAT_STRETCH.forEach((cells, index) => {
      const seat = isSeat(index) ? index : 0;
      const palette = paletteFor(seat);
      for (const coord of cells) this.drawCell(graphics, px, py, scale, coord, palette.stretch);
    });

    for (const trackIndex of SAFE_TRACK) {
      const coord = TRACK[trackIndex];
      if (!coord) continue;
      const startSeat = SEAT_START.indexOf(trackIndex);
      const color = isSeat(startSeat) ? paletteFor(startSeat).color : SAFE_STROKE;
      this.drawStar(graphics, px(coord[0] * CELL + CELL / 2), py(coord[1] * CELL + CELL / 2), scale, color);
    }

    graphics.fillStyle(RED_PALETTE.tri, 0.95);
    graphics.fillTriangle(px(240), py(240), px(240), py(360), px(300), py(300));
    graphics.fillStyle(GREEN_PALETTE.tri, 0.95);
    graphics.fillTriangle(px(240), py(240), px(360), py(240), px(300), py(300));
    graphics.fillStyle(BLUE_PALETTE.tri, 0.95);
    graphics.fillTriangle(px(360), py(240), px(360), py(360), px(300), py(300));
    graphics.fillStyle(YELLOW_PALETTE.tri, 0.95);
    graphics.fillTriangle(px(240), py(360), px(360), py(360), px(300), py(300));

    YARD_SLOTS.forEach((slots, index) => {
      const seat = isSeat(index) ? index : 0;
      const palette = paletteFor(seat);
      for (const point of slots) {
        graphics.fillStyle(0x0b1220, 1);
        graphics.fillCircle(px(point.x), py(point.y), 17 * scale);
        graphics.lineStyle(Math.max(1, 2 * scale), palette.start, 1);
        graphics.strokeCircle(px(point.x), py(point.y), 17 * scale);
      }
    });

    HOME_SPOTS.forEach((spots, index) => {
      const seat = isSeat(index) ? index : 0;
      const palette = paletteFor(seat);
      for (const point of spots) {
        graphics.fillStyle(0x0b1220, 0.9);
        graphics.fillCircle(px(point.x), py(point.y), 7.5 * scale);
        graphics.lineStyle(Math.max(1, 1.2 * scale), palette.color, 0.8);
        graphics.strokeCircle(px(point.x), py(point.y), 7.5 * scale);
      }
    });
  }

  private drawYard(
    graphics: Phaser.GameObjects.Graphics,
    px: (value: number) => number,
    py: (value: number) => number,
    scale: number,
    x: number,
    y: number,
    palette: Palette,
  ): void {
    graphics.fillStyle(palette.yard, 1);
    graphics.fillRoundedRect(px(x + 8), py(y + 8), 224 * scale, 224 * scale, 16 * scale);
    graphics.fillStyle(0x0e1830, 1);
    graphics.fillRoundedRect(px(x + 36), py(y + 36), 168 * scale, 168 * scale, 12 * scale);
    graphics.lineStyle(Math.max(1, 1.5 * scale), palette.stretch, 1);
    graphics.strokeRoundedRect(px(x + 36), py(y + 36), 168 * scale, 168 * scale, 12 * scale);
  }

  private drawCell(
    graphics: Phaser.GameObjects.Graphics,
    px: (value: number) => number,
    py: (value: number) => number,
    scale: number,
    coord: CellCoord,
    fill: number,
  ): void {
    const x = px(coord[0] * CELL);
    const y = py(coord[1] * CELL);
    const size = CELL * scale;
    graphics.fillStyle(fill, 1);
    graphics.fillRect(x, y, size, size);
    graphics.lineStyle(Math.max(1, scale), BORDER, 0.9);
    graphics.strokeRect(x, y, size, size);
  }

  private drawStar(
    graphics: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    scale: number,
    color: number,
  ): void {
    const points = STAR_SHAPE.map(
      ([sx, sy]) => new Phaser.Math.Vector2(x + sx * scale, y + sy * scale),
    );
    graphics.fillStyle(BOARD_BG, 1);
    graphics.fillPoints(points, true);
    graphics.lineStyle(Math.max(1, 1.4 * scale), color, 1);
    graphics.strokePoints(points, true);
  }

  /* -------------------------------- rendering ------------------------------- */

  private refresh(animate: boolean): void {
    const layer = this.pawnLayer;
    if (!layer) return;
    const move = animate ? this.session.consumeLastMove() : null;
    this.tweens.killAll();
    layer.removeAll(true);

    const state = this.session.state;
    const groups = new Map<string, number[]>();
    for (const seat of [0, 1, 2, 3] as const) {
      if (seat >= state.activeSeats) continue;
      for (let pawn = 0; pawn < 4; pawn += 1) {
        const key = this.locationKey(seat, pawn);
        const list = groups.get(key) ?? [];
        list.push(seat * 4 + pawn);
        groups.set(key, list);
      }
    }

    for (const list of groups.values()) {
      const offsets = stackOffsets(list.length);
      list.forEach((id, order) => {
        const seat = Math.floor(id / 4) as Seat;
        const pawn = id % 4;
        const position = state.pawns[seat][pawn] ?? -1;
        const base = pawnPoint(seat, position, pawn);
        const offset = offsets[order] ?? { x: 0, y: 0 };
        const target = this.toScreen(base.x + offset.x, base.y + offset.y);
        const container = this.makePawn(seat, pawn, target.x, target.y);
        layer.add(container);
        if (move && move.seat === seat && move.pawn === pawn) {
          const fromBase = pawnPoint(seat, move.from, pawn);
          const from = this.toScreen(fromBase.x + offset.x, fromBase.y + offset.y);
          container.setPosition(from.x, from.y);
          this.tweens.add({
            targets: container,
            x: target.x,
            y: target.y,
            duration: 220,
            ease: "Cubic.easeOut",
          });
        }
      });
    }

    this.msgText?.setText(state.msg);
    this.drawDie();
  }

  private locationKey(seat: Seat, pawn: number): string {
    const position = this.session.state.pawns[seat][pawn] ?? -1;
    if (position === -1 || position === HOME_POS) return `u${seat}-${pawn}`;
    if (position <= 50) return `t${trackCellIndex(seat, position)}`;
    return `s${seat}-${position}`;
  }

  private makePawn(
    seat: Seat,
    pawn: number,
    x: number,
    y: number,
  ): Phaser.GameObjects.Container {
    const scale = this.metrics.scale;
    const palette = paletteFor(seat);
    const canPick =
      !this.isFrozen() &&
      this.session.canHumanChoose &&
      seat === this.session.onlineSeat &&
      this.session.state.movable.includes(pawn);
    const hinted = seat === this.session.onlineSeat && this.session.hintPawnIndex === pawn;

    const ring = this.add.circle(0, 0, 15.5 * scale);
    ring.setStrokeStyle(Math.max(1, 3 * scale), hinted ? ACCENT : palette.color, 1);
    ring.setVisible(canPick || hinted);
    if (canPick || hinted) {
      this.tweens.add({
        targets: ring,
        alpha: { from: 1, to: 0.35 },
        duration: 700,
        yoyo: true,
        repeat: -1,
      });
    }

    const body = this.add.circle(0, 0, 11.5 * scale, palette.color);
    body.setStrokeStyle(Math.max(1, 2 * scale), 0xf1f5f9, 1);
    const inner = this.add.circle(0, 0, 3.6 * scale, 0xffffff, 0.95);
    const label = this.add
      .text(0, 3.8 * scale, String(pawn + 1), {
        fontFamily: "monospace",
        fontSize: `${Math.max(7, 10.5 * scale)}px`,
        fontStyle: "bold",
        color: "#ffffff",
      })
      .setOrigin(0.5);

    const container = this.add.container(x, y, [ring, body, inner, label]);
    container.setInteractive(
      new Phaser.Geom.Circle(0, 0, Math.max(10, 19 * scale)),
      Phaser.Geom.Circle.Contains,
    );
    container.on("pointerdown", () => this.tryChoose(pawn));
    return container;
  }

  private drawDie(): void {
    const graphics = this.dieGraphics;
    if (!graphics) return;
    graphics.clear();
    const size = 44;
    const x = this.dieX - size / 2;
    const y = this.dieY - size / 2;
    const armed = this.canRoll;
    graphics.fillStyle(0xe2e8f0, 1);
    graphics.fillRoundedRect(x, y, size, size, 10);
    graphics.lineStyle(Math.max(1, armed ? 2.5 : 1), armed ? ACCENT : BORDER, 1);
    graphics.strokeRoundedRect(x, y, size, size, 10);

    const pips = PIPS[this.session.state.dice] ?? PIPS[6] ?? [];
    const ratio = size / 64;
    graphics.fillStyle(0x0f172a, 1);
    for (const [pipX, pipY] of pips) {
      graphics.fillCircle(x + pipX * ratio, y + pipY * ratio, 4.4 * ratio);
    }

    this.forceLabel?.setText(
      this.session.forceDice ? `next \u00b7 ${this.session.forceDice}` : "",
    );
  }
}

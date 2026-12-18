/*
 * Phaser view for Food Match Swipe. All rules live in logic.ts/session.ts;
 * this file draws the OS 9x treat window - a silver frame on a dithered teal
 * desktop, a sunken board well with cell sockets, chunky VGA food sprites,
 * HUD wells and stepped shard clears - and routes pointer, keyboard and
 * touch-pad input into the session.
 */
import Phaser from "phaser";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  ditherFill,
  hardShadow,
  hex,
  patternTexture,
  pixelRect,
  pixelTextStyle,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import { SIZE, foodAt, type Move } from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { FoodMatchSession, type FoodMatchResult } from "./session";

const C = cartridge("food-match-swipe");

/* OS 9x chrome roles: teal desktop, silver window, navy title, paper wells. */
const COL = {
  desktop: VGA.teal,
  desktopDeep: MIX.deepTeal,
  frame: VGA.silver,
  frameLight: VGA.white,
  frameDark: MIX.inkMuted,
  paper: VGA.white,
  paperShade: MIX.silverLight,
  ink: VGA.black,
  muted: MIX.inkMuted,
  title: VGA.navy,
  titleDeep: MIX.deepNavy,
  titleInk: VGA.white,
  well: MIX.deepNavy,
  wellDeep: VGA.black,
  socketLip: VGA.navy,
  hint: C.reward,
  select: VGA.white,
  cursor: C.accent,
  good: VGA.green,
  bad: VGA.maroon,
  danger: C.danger,
} as const;

const DESKTOP_KEY = "food-match-desktop";
const TITLE_H = 22;
const WELL_PAD = 6;
const HUD_LABELS = ["TARGET", "SCORE", "MOVES"] as const;

const DRAG_THRESHOLD = 24;
const HINT_MS = 2600;

/** Four-frame stepped ease; the design system has no smooth curves. */
const steppedEase = (t: number): number => Math.floor(t * 3) / 3;
const steppedEase4 = (t: number): number => Math.floor(t * 4) / 4;

interface FoodArt {
  rows: readonly string[];
  palette: Record<string, number>;
}

/*
 * 11x11 treat bitmaps: b = body, d = dark rim, w = gloss, l = light leaf,
 * s = stem. They stay chunky at every integer scale the board picks.
 */
const FOOD_ART: readonly FoodArt[] = [
  {
    // Cherry: red fruit with a green stem.
    rows: [
      "...........",
      "........s..",
      ".......s...",
      "....dddd...",
      "...dbbbbd..",
      "..dbbbbbbd.",
      "..dbwbbbbd.",
      "..dbbbbbbd.",
      "..dbbbbbbd.",
      "...dbbbbd..",
      "....dddd...",
    ],
    palette: { d: VGA.maroon, b: VGA.red, w: VGA.white, s: VGA.green },
  },
  {
    // Lemon candy: yellow diamond with a white gloss.
    rows: [
      "...........",
      "...........",
      "....ddd....",
      "...dbbbd...",
      "..dbbbbbd..",
      ".dbbwbbbbd.",
      ".dbbbbbbbd.",
      "..dbbbbbd..",
      "...dbbbd...",
      "....ddd....",
      "...........",
    ],
    palette: { d: VGA.olive, b: VGA.yellow, w: VGA.white },
  },
  {
    // Grape: magenta cluster in a triangle with a stem.
    rows: [
      "...........",
      ".....s.....",
      ".....d.....",
      "....dbd....",
      "...dbbbd...",
      "..dbbbbbd..",
      ".dbbwbbbbd.",
      "dbbbbbbbbbd",
      ".ddddddddd.",
      "...........",
      "...........",
    ],
    palette: { d: VGA.purple, b: VGA.magenta, w: VGA.white, s: VGA.green },
  },
  {
    // Leaf veg: green square with lime veins and a gloss.
    rows: [
      "...........",
      "...........",
      "..ddddddd..",
      "..dbbbbbd..",
      "..dblbbbd..",
      "..dbwbbbd..",
      "..dbbblbd..",
      "..dbbbbbd..",
      "..ddddddd..",
      "...........",
      "...........",
    ],
    palette: { d: MIX.deepGreen, b: VGA.green, l: VGA.lime, w: VGA.white },
  },
  {
    // Orange: warm pentagon fruit with a yellow gloss and stem.
    rows: [
      "...........",
      ".....s.....",
      "....ddd....",
      "..ddbbbdd..",
      ".dbbbbbbbd.",
      ".dbbwbbbbd.",
      ".dbbbbbbbd.",
      ".dbbbbbbbd.",
      "..dbbbbbd..",
      "...ddddd...",
      "...........",
    ],
    palette: { d: MIX.deepMaroon, b: MIX.brown, w: VGA.yellow, s: VGA.green },
  },
];

const SHARD_DIRS: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
  [0, -1],
  [1, -1],
];

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

interface TileNode {
  container: Phaser.GameObjects.Container;
  art: Phaser.GameObjects.Graphics;
  hit: Phaser.GameObjects.Rectangle;
  t: number;
  r: number;
  c: number;
  /** 0..1 shard burst progress once the tile is cleared. */
  burst: number;
  clearing: boolean;
}

interface WellBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface BoardMetrics {
  width: number;
  height: number;
  winX: number;
  winY: number;
  winW: number;
  winH: number;
  titleX: number;
  titleY: number;
  titleW: number;
  innerX: number;
  innerY: number;
  innerW: number;
  innerH: number;
  hudY: number;
  hudH: number;
  wells: WellBox[];
  boardX: number;
  boardY: number;
  boardW: number;
  boardH: number;
  /** Top-left of the 7x7 socket grid. */
  left: number;
  top: number;
  cell: number;
  statusY: number;
  statusH: number;
}

function defaultMetrics(): BoardMetrics {
  return {
    width: 800,
    height: 600,
    winX: 0,
    winY: 0,
    winW: 800,
    winH: 600,
    titleX: 0,
    titleY: 0,
    titleW: 800,
    innerX: 0,
    innerY: 0,
    innerW: 800,
    innerH: 600,
    hudY: 0,
    hudH: 48,
    wells: [],
    boardX: 0,
    boardY: 0,
    boardW: 800,
    boardH: 400,
    left: 0,
    top: 0,
    cell: 48,
    statusY: 0,
    statusH: 22,
  };
}

interface CellPoint {
  r: number;
  c: number;
}

interface DragState {
  pointerId: number;
  x: number;
  y: number;
  r: number;
  c: number;
  moved: boolean;
}

export interface FoodMatchSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

/** Phaser view for Food Match Swipe; rules and campaign state live in logic/session. */
export class FoodMatchSwipeScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: FoodMatchSceneHooks;
  private readonly session: FoodMatchSession;
  private readonly tileNodes = new Map<number, TileNode>();

  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private chromeGfx: Phaser.GameObjects.Graphics | null = null;
  private boardGfx: Phaser.GameObjects.Graphics | null = null;
  private hudGfx: Phaser.GameObjects.Graphics | null = null;
  private marks: Phaser.GameObjects.Graphics | null = null;
  private hintGfx: Phaser.GameObjects.Graphics | null = null;
  private messageText: Phaser.GameObjects.Text | null = null;
  private titleText: Phaser.GameObjects.Text | null = null;
  private titleMeta: Phaser.GameObjects.Text | null = null;
  private readonly hudLabels: Phaser.GameObjects.Text[] = [];
  private readonly hudValues: Phaser.GameObjects.Text[] = [];

  private metrics: BoardMetrics = defaultMetrics();
  private cursor: CellPoint = { r: 3, c: 3 };
  private selected: CellPoint | null = null;
  private showCursor = false;
  private drag: DragState | null = null;

  private hintMove: Move | null = null;
  private hintTween: Phaser.Tweens.Tween | null = null;
  private hintTimer: Phaser.Time.TimerEvent | null = null;
  private resolveTimer: Phaser.Time.TimerEvent | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, hooks: FoodMatchSceneHooks) {
    super("food-match-swipe");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new FoodMatchSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.handleResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(COL.desktop);
    this.input.mouse?.disableContextMenu();

    this.desktop = this.add
      .tileSprite(
        0,
        0,
        10,
        10,
        patternTexture(this, DESKTOP_KEY, COL.desktop, COL.desktopDeep, DITHER.check50, 2),
      )
      .setOrigin(0, 0)
      .setDepth(-1);

    this.chromeGfx = this.add.graphics();
    this.boardGfx = this.add.graphics();
    this.hudGfx = this.add.graphics();
    this.marks = this.add.graphics();
    this.hintGfx = this.add.graphics();

    this.messageText = this.add
      .text(0, 0, "", {
        ...pixelTextStyle(12, hex(COL.muted)),
        align: "center",
        wordWrap: { width: 320 },
      })
      .setOrigin(0.5);
    this.titleText = this.add
      .text(0, 0, "FOOD MATCH.EXE", pixelTextStyle(12, hex(COL.titleInk), { bold: true }))
      .setOrigin(0, 0.5);
    this.titleMeta = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.titleInk)))
      .setOrigin(1, 0.5);

    for (const label of HUD_LABELS) {
      this.hudLabels.push(
        this.add
          .text(0, 0, label, pixelTextStyle(12, hex(COL.muted), { bold: true }))
          .setOrigin(0, 0)
          .setVisible(false),
      );
      this.hudValues.push(
        this.add
          .text(0, 0, "", pixelTextStyle(24, hex(COL.ink), { family: "display" }))
          .setOrigin(0, 0)
          .setVisible(false),
      );
    }

    this.layout();
    this.syncBoard(true);
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.updateHud();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.keyboard?.off("keydown", this.handleKey, this);
      this.input.off("pointermove", this.onPointerMove, this);
      this.input.off("pointerup", this.onPointerUp, this);
      this.input.off("pointercancel", this.onPointerCancel, this);
      this.hintTimer?.remove(false);
      this.resolveTimer?.remove(false);
      this.resultTimer?.remove(false);
      this.hintTween?.stop();
    });
  }

  update(): void {
    const pressed = {
      up: this.shell.consumePress(0, "up"),
      down: this.shell.consumePress(0, "down"),
      left: this.shell.consumePress(0, "left"),
      right: this.shell.consumePress(0, "right"),
      ok: this.shell.consumePress(0, "ok"),
      hint: this.shell.consumePress(0, "hint"),
    };
    if (this.isFrozen()) return;
    if (pressed.up) this.padDirection(-1, 0);
    if (pressed.down) this.padDirection(1, 0);
    if (pressed.left) this.padDirection(0, -1);
    if (pressed.right) this.padDirection(0, 1);
    if (pressed.ok) this.padOk();
    if (pressed.hint) this.hint();
  }

  /* ------------------------------ public actions ----------------------------- */

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.cancelResolve();
    this.resultTimer?.remove(false);
    this.resultTimer = null;
    this.shell.hideDialog("result");
    this.session.restart();
    this.resetBoard();
    this.updateHud();
  }

  nextLevel(): void {
    this.cancelResolve();
    this.resultTimer?.remove(false);
    this.resultTimer = null;
    this.shell.hideDialog("result");
    this.session.next();
    this.resetBoard();
    this.updateHud();
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    this.cancelResolve();
    this.resultTimer?.remove(false);
    this.resultTimer = null;
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.session.newGame();
    this.resetBoard();
    this.updateHud();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.cancelResolve();
    this.resultTimer?.remove(false);
    this.resultTimer = null;
    this.shell.hideDialog("result");
    this.session.cheatJump(Math.max(1, Math.floor(index)));
    this.resetBoard();
    this.updateHud();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    return {
      level: session.levelIndex,
      hint: `Levels 1-${CAMPAIGN_LEVELS}. Jumps are practice runs.`,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
  }

  hint(): void {
    if (this.isFrozen()) return;
    const move = this.session.hint();
    if (!move) return;
    this.clearHint();
    this.hintMove = move;
    this.drawHint();
    this.hintTween = this.tweens.add({
      targets: this.hintGfx,
      alpha: 0.25,
      duration: 480,
      yoyo: true,
      repeat: 4,
      ease: steppedEase,
    });
    this.hintTimer = this.time.delayedCall(HINT_MS, () => this.clearHint());
  }

  cheatMoves(): void {
    this.session.addMoves();
    this.updateHud();
  }

  cheatGoal(): void {
    this.session.addGoal();
    this.syncBoard();
    this.updateHud();
  }

  cheatUnlimited(): void {
    this.session.toggleUnlimited();
    this.updateHud();
  }

  cheatShuffle(): void {
    this.session.shuffleCheat();
    this.syncBoard();
    this.updateHud();
  }

  cheatWin(): void {
    this.session.winCheat();
    this.syncBoard();
    this.updateHud();
  }

  /* -------------------------------- lifecycle -------------------------------- */

  private isFrozen(): boolean {
    return this.shell.isDialogOpen() || this.shell.isPaused();
  }

  private resetBoard(): void {
    this.clearHint();
    this.selected = null;
    this.drag = null;
    this.cursor = { r: 3, c: 3 };
    this.showCursor = false;
    for (const node of this.tileNodes.values()) {
      this.tweens.killTweensOf(node.container);
      node.container.destroy();
    }
    this.tileNodes.clear();
    this.syncBoard(true);
    this.drawMarks();
  }

  /* --------------------------------- input ---------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
    this.input.on("pointermove", this.onPointerMove, this);
    this.input.on("pointerup", this.onPointerUp, this);
    this.input.on("pointercancel", this.onPointerCancel, this);
  }

  private handleKey(event: KeyboardEvent): void {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;

    const code = event.code;
    if (code === "KeyH") {
      event.preventDefault();
      this.toggleHelp();
      return;
    }
    if (code === "KeyC") {
      event.preventDefault();
      this.toggleCheats();
      return;
    }
    if (code === "KeyR") {
      event.preventDefault();
      this.restartLevel();
      return;
    }
    if (code === "Enter" || code === "Space") {
      if (this.shell.isDialogOpen("help")) {
        this.shell.hideDialog("help");
        event.preventDefault();
        return;
      }
      if (this.shell.isDialogOpen("cheats")) {
        this.shell.hideDialog("cheats");
        event.preventDefault();
        return;
      }
      if (!this.isFrozen()) {
        this.padOk();
        event.preventDefault();
      }
      return;
    }
    if (code === "Escape") {
      this.selected = null;
      this.drawMarks();
      return;
    }
    if (this.isFrozen()) return;

    if (code === "ArrowUp" || code === "KeyW") this.padDirection(-1, 0);
    else if (code === "ArrowDown" || code === "KeyS") this.padDirection(1, 0);
    else if (code === "ArrowLeft" || code === "KeyA") this.padDirection(0, -1);
    else if (code === "ArrowRight" || code === "KeyD") this.padDirection(0, 1);
    else if (code === "KeyK") this.hint();
    else return;
    event.preventDefault();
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

  private padDirection(dr: number, dc: number): void {
    if (this.selected) {
      const start = this.selected;
      this.selected = null;
      this.attemptSwap(start.r, start.c, start.r + dr, start.c + dc);
      this.drawMarks();
      return;
    }
    this.showCursor = true;
    this.cursor = {
      r: clamp(this.cursor.r + dr, 0, SIZE - 1),
      c: clamp(this.cursor.c + dc, 0, SIZE - 1),
    };
    this.drawMarks();
  }

  private padOk(): void {
    if (this.selected && this.selected.r === this.cursor.r && this.selected.c === this.cursor.c) {
      this.selected = null;
    } else if (
      this.selected &&
      Math.abs(this.selected.r - this.cursor.r) + Math.abs(this.selected.c - this.cursor.c) === 1
    ) {
      const start = this.selected;
      this.selected = null;
      this.attemptSwap(start.r, start.c, this.cursor.r, this.cursor.c);
    } else {
      this.selected = { r: this.cursor.r, c: this.cursor.c };
    }
    this.drawMarks();
  }

  private attemptSwap(r1: number, c1: number, r2: number, c2: number): void {
    if (this.isFrozen() || this.session.phase !== "playing") return;
    if (r2 < 0 || c2 < 0 || r2 >= SIZE || c2 >= SIZE) return;
    if (Math.abs(r1 - r2) + Math.abs(c1 - c2) !== 1) return;

    this.selected = null;
    this.clearHint();
    const outcome = this.session.swap(r1, c1, r2, c2);
    if (outcome === "rejected") {
      this.shakeCells([
        [r1, c1],
        [r2, c2],
      ]);
      this.updateHud();
      this.drawMarks();
      return;
    }
    if (outcome !== "ok") return;
    this.syncBoard();
    this.updateHud();
    this.drawMarks();
    this.scheduleResolve(260);
  }

  private pointerDownTile(tileId: number, pointer: Phaser.Input.Pointer): void {
    if (this.isFrozen()) return;
    const cell = this.cellOf(tileId);
    if (!cell) return;
    this.drag = { pointerId: pointer.id, x: pointer.x, y: pointer.y, r: cell.r, c: cell.c, moved: false };
    this.cursor = cell;
    this.showCursor = true;
    this.drawMarks();
  }

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    if (this.isFrozen()) return;
    const drag = this.drag;
    if (drag && pointer.id === drag.pointerId) {
      if (drag.moved) return;
      const dx = pointer.x - drag.x;
      const dy = pointer.y - drag.y;
      if (Math.abs(dx) < DRAG_THRESHOLD && Math.abs(dy) < DRAG_THRESHOLD) return;
      drag.moved = true;
      const dr = Math.abs(dx) > Math.abs(dy) ? 0 : dy > 0 ? 1 : -1;
      const dc = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : -1) : 0;
      this.attemptSwap(drag.r, drag.c, drag.r + dr, drag.c + dc);
      return;
    }
    const cell = this.cellAt(pointer.x, pointer.y);
    if (cell && (cell.r !== this.cursor.r || cell.c !== this.cursor.c)) {
      this.cursor = cell;
      this.drawMarks();
    }
  }

  private onPointerUp(pointer: Phaser.Input.Pointer): void {
    const drag = this.drag;
    if (!drag || pointer.id !== drag.pointerId) return;
    const wasDrag = drag.moved;
    const start: CellPoint = { r: drag.r, c: drag.c };
    this.drag = null;
    if (wasDrag || this.isFrozen()) return;

    if (this.selected && this.selected.r === start.r && this.selected.c === start.c) {
      this.selected = null;
    } else if (
      this.selected &&
      Math.abs(this.selected.r - start.r) + Math.abs(this.selected.c - start.c) === 1
    ) {
      const from = this.selected;
      this.selected = null;
      this.attemptSwap(from.r, from.c, start.r, start.c);
    } else {
      this.selected = start;
    }
    this.drawMarks();
  }

  private onPointerCancel(): void {
    this.drag = null;
  }

  private cellOf(tileId: number): CellPoint | null {
    for (let r = 0; r < SIZE; r += 1) {
      const row = this.session.board[r];
      if (!row) continue;
      for (let c = 0; c < SIZE; c += 1) {
        if (row[c]?.id === tileId) return { r, c };
      }
    }
    return null;
  }

  private cellAt(x: number, y: number): CellPoint | null {
    const { left, top, cell } = this.metrics;
    if (x < left || y < top) return null;
    const c = Math.floor((x - left) / cell);
    const r = Math.floor((y - top) / cell);
    if (r < 0 || c < 0 || r >= SIZE || c >= SIZE) return null;
    return { r, c };
  }

  /* -------------------------------- resolving -------------------------------- */

  private scheduleResolve(delay: number): void {
    this.resolveTimer?.remove(false);
    this.resolveTimer = this.time.delayedCall(delay, () => this.runResolve());
  }

  private cancelResolve(): void {
    this.resolveTimer?.remove(false);
    this.resolveTimer = null;
  }

  private runResolve(): void {
    this.resolveTimer = null;
    if (this.isFrozen()) {
      this.scheduleResolve(180);
      return;
    }
    const step = this.session.resolveStep();
    this.syncBoard();
    this.updateHud();
    if (step.done) this.drawMarks();
    else this.scheduleResolve(330);
  }

  /* --------------------------------- layout ---------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const padVisible =
      typeof matchMedia === "function" &&
      (matchMedia("(pointer: coarse)").matches ||
        matchMedia("(max-width: 639px)").matches ||
        matchMedia("(max-height: 480px)").matches);
    this.shell.setPadsVisible(padVisible);
    // The pads overlay the stage on short landscape screens; elsewhere they
    // already take their own row, so only reserve space when they cover it.
    const padOverlay =
      padVisible &&
      typeof matchMedia === "function" &&
      matchMedia("(orientation: landscape) and (max-height: 480px)").matches;
    const padBand = padOverlay ? Math.min(150, Math.max(84, Math.round(height * 0.18))) : 8;

    const margin = Math.max(6, Math.min(14, Math.round(width * 0.015)));
    const availH = Math.max(220, height - padBand - margin * 2);
    const winH = Math.min(availH, 680);
    // Keep the window near-square so the board is not drowned in silver margin.
    const winW = Math.max(240, Math.min(width - margin * 2, 760, Math.max(340, winH)));
    const winX = Math.round((width - winW) / 2);
    const winY = Math.round(margin + (availH - winH) / 2);

    const titleX = winX + 4;
    const titleY = winY + 4;
    const titleW = winW - 8;
    const innerX = winX + 10;
    const innerY = titleY + TITLE_H + 10;
    const innerW = winW - 20;
    const innerH = Math.max(120, winY + winH - 10 - innerY);

    const compact = innerH < 380;
    const tiny = innerH < 260;
    const hudH = tiny ? 0 : compact ? 36 : 48;
    const statusH = tiny ? 16 : compact ? 18 : 22;
    const gap = tiny ? 6 : Math.max(6, Math.min(10, Math.round(innerH * 0.02)));
    const hudY = innerY;
    const statusY = innerY + innerH - statusH;
    const boardX = innerX;
    const boardY = hudY + hudH + gap;
    const boardW = innerW;
    const boardH = Math.max(80, statusY - gap - boardY);

    const wellGap = 6;
    const hudWellW = hudH > 0 ? Math.floor((innerW - wellGap * (HUD_LABELS.length - 1)) / HUD_LABELS.length) : 0;
    const wells: WellBox[] = [];
    if (hudH > 0) {
      for (let index = 0; index < HUD_LABELS.length; index += 1) {
        wells.push({ x: innerX + index * (hudWellW + wellGap), y: hudY, w: hudWellW, h: hudH });
      }
    }

    const panelPad = 8;
    const cell = Math.max(
      10,
      Math.min(
        64,
        Math.floor(
          Math.min(
            (boardW - panelPad * 2 - 12) / SIZE,
            (boardH - panelPad * 2 - 12) / SIZE,
          ),
        ),
      ),
    );
    const gridSize = cell * SIZE;
    const wellSize = gridSize + WELL_PAD * 2;
    const wellX = boardX + Math.round((boardW - wellSize) / 2);
    const wellY = boardY + Math.round((boardH - wellSize) / 2);

    this.metrics = {
      width,
      height,
      winX,
      winY,
      winW,
      winH,
      titleX,
      titleY,
      titleW,
      innerX,
      innerY,
      innerW,
      innerH,
      hudY,
      hudH,
      wells,
      boardX,
      boardY,
      boardW,
      boardH,
      left: wellX + WELL_PAD,
      top: wellY + WELL_PAD,
      cell,
      statusY,
      statusH,
    };

    this.titleText?.setPosition(titleX + 18, titleY + Math.floor(TITLE_H / 2));
    this.titleMeta?.setPosition(titleX + titleW - 6, titleY + Math.floor(TITLE_H / 2));
    this.titleMeta?.setText(this.titleMetaLabel());

    this.hudLabels.forEach((text, index) => {
      const well = wells[index];
      text.setVisible(Boolean(well));
      if (well) text.setPosition(well.x + 6, well.y + 5);
    });
    this.hudValues.forEach((text, index) => {
      const well = wells[index];
      text.setVisible(Boolean(well));
      if (!well) return;
      text.setFontSize(hudH >= 44 ? 24 : 16);
      text.setPosition(well.x + 6, well.y + (hudH >= 44 ? 17 : 15));
    });
    this.messageText
      ?.setPosition(innerX + Math.floor(innerW / 2), statusY + Math.floor(statusH / 2))
      .setWordWrapWidth(Math.max(120, innerW - 16));

    this.drawChrome();
    this.drawBoard();
    for (const node of this.tileNodes.values()) {
      const center = this.cellCenter(node.r, node.c);
      node.container.setPosition(center.x, center.y);
      node.hit.setScale(this.metrics.cell / 10);
      this.drawTile(node);
    }
    this.drawMarks();
    this.drawHint();
    this.drawHudContent();
    this.bringOverlaysToTop();
  }

  private bringOverlaysToTop(): void {
    if (this.marks) this.children.bringToTop(this.marks);
    if (this.hintGfx) this.children.bringToTop(this.hintGfx);
    if (this.messageText) this.children.bringToTop(this.messageText);
  }

  private cellCenter(r: number, c: number): { x: number; y: number } {
    const { left, top, cell } = this.metrics;
    return {
      x: left + c * cell + Math.floor(cell / 2),
      y: top + r * cell + Math.floor(cell / 2),
    };
  }

  /* -------------------------------- rendering -------------------------------- */

  private syncBoard(instant = false): void {
    const desired = new Map<number, { r: number; c: number; t: number }>();
    const newPerColumn = new Array<number>(SIZE).fill(0);
    for (let r = 0; r < SIZE; r += 1) {
      const row = this.session.board[r];
      if (!row) continue;
      for (let c = 0; c < SIZE; c += 1) {
        const tile = row[c];
        if (!tile) continue;
        desired.set(tile.id, { r, c, t: tile.t });
        if (!this.tileNodes.has(tile.id)) newPerColumn[c] = (newPerColumn[c] ?? 0) + 1;
      }
    }

    for (const [id, node] of [...this.tileNodes]) {
      if (desired.has(id)) continue;
      this.tileNodes.delete(id);
      if (instant) {
        node.container.destroy();
        continue;
      }
      this.burstTile(node);
    }

    for (const [id, cell] of desired) {
      const existing = this.tileNodes.get(id);
      if (!existing) {
        const spawnRow = cell.r - (newPerColumn[cell.c] ?? 0);
        this.createTile(id, cell.t, cell.r, cell.c, spawnRow, instant);
        continue;
      }
      if (existing.t !== cell.t) {
        existing.t = cell.t;
        this.drawTile(existing);
      }
      existing.r = cell.r;
      existing.c = cell.c;
      const target = this.cellCenter(cell.r, cell.c);
      if (instant) existing.container.setPosition(target.x, target.y);
      else {
        this.tweens.add({
          targets: existing.container,
          x: target.x,
          y: target.y,
          duration: 220,
          ease: steppedEase4,
        });
      }
    }

    this.bringOverlaysToTop();
  }

  private createTile(id: number, t: number, r: number, c: number, spawnRow: number, instant: boolean): void {
    const art = this.add.graphics();
    const hit = this.add
      .rectangle(0, 0, 10, 10, 0xffffff, 0.001)
      .setInteractive({ useHandCursor: true });
    hit.on("pointerdown", (pointer: Phaser.Input.Pointer) => this.pointerDownTile(id, pointer));
    const container = this.add.container(0, 0, [art, hit]);
    hit.setScale(this.metrics.cell / 10);

    const node: TileNode = { container, art, hit, t, r, c, burst: 0, clearing: false };
    this.tileNodes.set(id, node);
    this.drawTile(node);

    const target = this.cellCenter(r, c);
    const spawn = this.cellCenter(spawnRow, c);
    container.setPosition(instant ? target.x : spawn.x, instant ? target.y : spawn.y);
    if (!instant) {
      this.tweens.add({
        targets: container,
        x: target.x,
        y: target.y,
        duration: 260,
        delay: 90,
        ease: steppedEase4,
      });
    }
  }

  private drawTile(node: TileNode): void {
    if (node.clearing) return;
    const g = node.art;
    g.clear();
    const art = FOOD_ART[node.t] ?? FOOD_ART[0]!;
    stampSprite(g, art.rows, art.palette, 0, 0, this.spriteScale());
  }

  private spriteScale(): number {
    return Math.max(1, Math.round((this.metrics.cell * 0.82) / 11));
  }

  /** Cleared tiles break into stepped shards instead of fading out. */
  private burstTile(node: TileNode): void {
    node.clearing = true;
    node.burst = 0;
    this.drawBurst(node);
    this.tweens.add({
      targets: node,
      burst: 1,
      duration: 240,
      ease: steppedEase,
      onUpdate: () => this.drawBurst(node),
      onComplete: () => node.container.destroy(),
    });
  }

  private drawBurst(node: TileNode): void {
    const g = node.art;
    const art = FOOD_ART[node.t] ?? FOOD_ART[0]!;
    g.clear();
    const cell = this.metrics.cell;
    const spread = Math.round(cell * (0.12 + 0.22 * node.burst));
    const size = Math.max(3, Math.round(cell * 0.08));
    const colors = [art.palette["b"] ?? VGA.white, art.palette["w"] ?? VGA.white, art.palette["d"] ?? VGA.gray];
    for (let index = 0; index < SHARD_DIRS.length; index += 1) {
      if ((index + node.t) % 4 === 3) continue;
      const dir = SHARD_DIRS[index];
      if (!dir) continue;
      const color = colors[index % colors.length] ?? VGA.white;
      pixelRect(g, dir[0] * spread - size / 2, dir[1] * spread - size / 2, size, size, color);
    }
    node.container.setAlpha(1 - Math.floor(node.burst * 3) / 3);
    node.container.setScale(1 + (Math.floor(node.burst * 3) / 3) * 0.2);
  }

  private drawMarks(): void {
    const g = this.marks;
    if (!g) return;
    const { left, top, cell } = this.metrics;
    g.clear();
    if (this.selected) {
      this.drawBrackets(g, left + this.selected.c * cell, top + this.selected.r * cell, cell, COL.select, 2);
    }
    if (
      this.showCursor &&
      (!this.selected || this.selected.r !== this.cursor.r || this.selected.c !== this.cursor.c)
    ) {
      this.drawBrackets(g, left + this.cursor.c * cell, top + this.cursor.r * cell, cell, COL.cursor, 1);
    }
  }

  private drawHint(): void {
    const g = this.hintGfx;
    if (!g) return;
    const { left, top, cell } = this.metrics;
    g.clear();
    if (!this.hintMove) return;
    for (const point of [
      { r: this.hintMove.r1, c: this.hintMove.c1 },
      { r: this.hintMove.r2, c: this.hintMove.c2 },
    ]) {
      this.drawBrackets(g, left + point.c * cell, top + point.r * cell, cell, COL.hint, 2);
    }
  }

  /** Corner brackets: the OS 9x way to outline a cell without rounding it. */
  private drawBrackets(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    cell: number,
    color: number,
    thickness: number,
  ): void {
    const t = Math.max(1, Math.round(thickness));
    const len = Math.max(4, Math.min(10, Math.floor(cell * 0.26)));
    const x0 = x + 1;
    const y0 = y + 1;
    const x1 = x + cell - 1;
    const y1 = y + cell - 1;
    pixelRect(g, x0, y0, len, t, color);
    pixelRect(g, x0, y0, t, len, color);
    pixelRect(g, x1 - len, y0, len, t, color);
    pixelRect(g, x1 - t, y0, t, len, color);
    pixelRect(g, x0, y1 - t, len, t, color);
    pixelRect(g, x0, y1 - len, t, len, color);
    pixelRect(g, x1 - len, y1 - t, len, t, color);
    pixelRect(g, x1 - t, y1 - len, t, len, color);
  }

  private clearHint(): void {
    this.hintTimer?.remove(false);
    this.hintTimer = null;
    this.hintTween?.stop();
    this.hintTween = null;
    this.hintMove = null;
    if (this.hintGfx) {
      this.hintGfx.clear().setAlpha(1);
    }
  }

  private shakeCells(cells: readonly (readonly [number, number])[]): void {
    for (const [r, c] of cells) {
      const tile = this.session.board[r]?.[c];
      if (!tile) continue;
      const node = this.tileNodes.get(tile.id);
      if (!node) continue;
      const baseX = node.container.x;
      this.tweens.add({
        targets: node.container,
        x: baseX - 4,
        duration: 60,
        yoyo: true,
        repeat: 2,
        ease: steppedEase,
        onComplete: () => node.container.setX(baseX),
      });
    }
  }

  /* --------------------------------- chrome ---------------------------------- */

  private drawChrome(): void {
    const g = this.chromeGfx;
    if (!g) return;
    const m = this.metrics;
    g.clear();
    this.desktop?.setPosition(0, 0).setSize(m.width, m.height);

    // Silver application window: hard shadow, raised frame, inner highlight.
    hardShadow(g, m.winX, m.winY, m.winW, m.winH, 3);
    bevelRect(g, m.winX, m.winY, m.winW, m.winH, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    bevelRect(g, m.winX + 2, m.winY + 2, m.winW - 4, m.winH - 4, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 1,
    });

    // Navy title bar with a stamped cherry and a groove underneath.
    pixelRect(g, m.titleX, m.titleY, m.titleW, TITLE_H, COL.title);
    pixelRect(g, m.titleX, m.titleY + TITLE_H - 1, m.titleW, 1, COL.titleDeep);
    pixelRect(g, m.titleX, m.titleY + TITLE_H, m.titleW, 1, COL.frameDark);
    pixelRect(g, m.titleX, m.titleY + TITLE_H + 1, m.titleW, 1, COL.frameLight);
    const icon = FOOD_ART[0]!;
    stampSprite(g, icon.rows, icon.palette, m.titleX + 10, m.titleY + Math.floor(TITLE_H / 2), 1);

    // HUD wells: target, score and moves.
    for (const well of m.wells) {
      wellRect(g, well.x, well.y, well.w, well.h, COL.paper, {
        light: COL.frameLight,
        dark: COL.frameDark,
        thickness: 2,
      });
    }

    // Status line under the board.
    wellRect(g, m.innerX, m.statusY, m.innerW, m.statusH, COL.paper, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
  }

  private drawBoard(): void {
    const g = this.boardGfx;
    if (!g) return;
    const m = this.metrics;
    g.clear();

    // Silver board panel with a light dither weave.
    bevelRect(g, m.boardX, m.boardY, m.boardW, m.boardH, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    ditherFill(
      g,
      m.boardX + 2,
      m.boardY + 2,
      m.boardW - 4,
      m.boardH - 4,
      COL.frame,
      COL.paperShade,
      DITHER.check25,
      8,
    );

    // Sunken navy well holding the 7x7 treat sockets.
    const wellSize = m.cell * SIZE + WELL_PAD * 2;
    wellRect(g, m.left - WELL_PAD, m.top - WELL_PAD, wellSize, wellSize, COL.well, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });

    for (let r = 0; r < SIZE; r += 1) {
      for (let c = 0; c < SIZE; c += 1) {
        const x = m.left + c * m.cell;
        const y = m.top + r * m.cell;
        const inset = Math.max(2, Math.floor(m.cell * 0.06));
        const size = m.cell - inset * 2;
        pixelRect(g, x + inset, y + inset, size, size, COL.wellDeep);
        pixelRect(g, x + inset, y + inset + size - 1, size, 1, COL.socketLip);
        pixelRect(g, x + inset + size - 1, y + inset, 1, size, COL.socketLip);
      }
    }
  }

  private drawHudContent(): void {
    const g = this.hudGfx;
    if (!g) return;
    g.clear();
    const m = this.metrics;
    const target = m.wells[0];
    if (!target) return;
    const art = FOOD_ART[this.session.target] ?? FOOD_ART[0]!;
    const scale = target.w >= 150 && target.h >= 44 ? 2 : 1;
    const iconX = target.x + target.w - 8 - Math.round((11 * scale) / 2);
    stampSprite(g, art.rows, art.palette, iconX, target.y + Math.floor(target.h / 2), scale);
  }

  /* ----------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip("level", session.levelIndex > CAMPAIGN_LEVELS ? `${session.levelIndex} ∞` : String(session.levelIndex));
    this.shell.setChip("goal", `${foodAt(session.target).name} ${session.collected}/${session.goal}`);
    this.shell.setChip("score", String(session.score));
    this.shell.setChip("best", String(session.bestScore));
    this.shell.setChip("moves", session.unlimited ? "∞" : String(session.movesLeft));
    this.shell.setChip("status", session.status);

    this.messageText?.setText(session.message).setColor(hex(this.messageColor()));
    this.titleMeta?.setText(this.titleMetaLabel());
    this.hudValues[0]
      ?.setText(`${session.collected}/${session.goal}`)
      .setColor(hex(session.collected >= session.goal ? COL.good : COL.ink));
    this.hudValues[1]?.setText(String(session.score));
    this.hudValues[2]
      ?.setText(session.unlimited ? "∞" : String(session.movesLeft))
      .setColor(hex(!session.unlimited && session.movesLeft <= 3 ? COL.danger : COL.ink));
    this.drawHudContent();
  }

  private messageColor(): number {
    const session = this.session;
    if (session.phase === "over") return session.winner === "win" ? COL.good : COL.bad;
    return COL.muted;
  }

  private titleMetaLabel(): string {
    const session = this.session;
    const level = `LV ${session.levelIndex}${session.levelIndex > CAMPAIGN_LEVELS ? " ∞" : ""}`;
    if (this.metrics.winW < 460) return level;
    return `${level} · ${foodAt(session.target).name.toUpperCase()}`;
  }

  private handleResult(result: FoodMatchResult): void {
    this.updateHud();
    this.resultTimer?.remove(false);
    this.resultTimer = this.time.delayedCall(420, () => this.showResult(result));
  }

  private showResult(result: FoodMatchResult): void {
    this.resultTimer = null;
    if (this.shell.isDialogOpen()) {
      this.resultTimer = this.time.delayedCall(300, () => this.showResult(result));
      return;
    }

    const isLast = result.level === CAMPAIGN_LEVELS;
    const title = result.won ? (isLast ? "Campaign complete!" : "Level clear!") : "Out of moves";
    const parts = [
      `Level ${result.level}${result.level > CAMPAIGN_LEVELS ? " (Endless)" : ""} · ` +
        `${result.collected}/${result.goal} goal treats · ${result.score} pts · best ${this.session.bestScore}.`,
    ];
    if (result.cheated) parts.push("Cheat run: progress was not saved.");
    if (result.campaignComplete) parts.push("Endless levels 101+ are open!");

    const actions: DialogAction[] = [{ label: "Replay", onClick: () => this.restartLevel() }];
    if (result.won) {
      actions.push({
        label: isLast ? "Start endless" : "Next level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    } else {
      actions.push({ label: "Try again", variant: "primary", onClick: () => this.restartLevel() });
    }

    this.shell.showDialog("result", { title, body: parts.join(" "), actions });
  }
}

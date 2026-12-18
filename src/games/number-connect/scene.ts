/*
 * Phaser view for Number Connect. All rules live in logic.ts/session.ts; this
 * file draws the 6x6 board as an OS 9x puzzle window - a sunken grid well of
 * beveled number chips, a chunky pixel chain under the active selection and a
 * yellow mark on the next tile - and turns pointer/keyboard/pad input into
 * actions.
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
import type { GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import { CAMPAIGN_LEVELS, type Cell, type Pair, SIZE, adjacent, pathValid, sameCell } from "./logic";
import { NumberConnectSession, type RoundResult } from "./session";

const C = cartridge("number-connect");

/* OS 9x chrome roles: teal desktop, silver window, navy title, paper wells. */
const COL = {
  desktop: VGA.teal,
  desktopDeep: MIX.deepTeal,
  frame: VGA.silver,
  frameLight: VGA.white,
  frameDark: MIX.inkMuted,
  paper: VGA.white,
  ink: VGA.black,
  muted: MIX.inkMuted,
  title: VGA.navy,
  titleDeep: MIX.deepNavy,
  titleInk: VGA.white,
  well: MIX.silverLight,
  seam: VGA.gray,
  chain: VGA.navy,
  chainLight: C.accent,
  mark: C.reward,
  ok: VGA.green,
  okLight: VGA.lime,
  bad: VGA.maroon,
  badLight: VGA.red,
} as const;

interface RampStep {
  face: number;
  light: number;
  dark: number;
  ink: number;
}

/* Chip ramp indexed by log2(value): light, cool, dark, hot as tiles grow. */
const RAMP: readonly RampStep[] = [
  { face: VGA.white, light: VGA.white, dark: VGA.silver, ink: VGA.black },
  { face: MIX.silverLight, light: VGA.white, dark: VGA.gray, ink: VGA.black },
  { face: VGA.silver, light: VGA.white, dark: VGA.gray, ink: VGA.black },
  { face: VGA.cyan, light: VGA.white, dark: VGA.teal, ink: VGA.black },
  { face: VGA.teal, light: VGA.cyan, dark: MIX.deepTeal, ink: VGA.white },
  { face: VGA.blue, light: VGA.cyan, dark: VGA.navy, ink: VGA.white },
  { face: VGA.navy, light: VGA.blue, dark: MIX.deepNavy, ink: VGA.white },
  { face: VGA.purple, light: VGA.magenta, dark: MIX.deepPurple, ink: VGA.white },
  { face: VGA.magenta, light: VGA.white, dark: VGA.purple, ink: VGA.black },
  { face: VGA.maroon, light: VGA.red, dark: MIX.deepMaroon, ink: VGA.white },
  { face: VGA.red, light: VGA.magenta, dark: VGA.maroon, ink: VGA.white },
  { face: VGA.olive, light: VGA.yellow, dark: MIX.deepOlive, ink: VGA.white },
  { face: VGA.yellow, light: VGA.white, dark: VGA.olive, ink: VGA.black },
];

const TARGET_STEP: RampStep = {
  face: VGA.green,
  light: VGA.lime,
  dark: MIX.deepGreen,
  ink: VGA.white,
};

const PRESSED_STEP: RampStep = {
  face: VGA.navy,
  light: VGA.blue,
  dark: MIX.deepNavy,
  ink: VGA.white,
};

function rampFor(value: number): RampStep {
  const index = Math.max(0, Math.min(RAMP.length - 1, Math.round(Math.log2(Math.max(2, value))) - 1));
  return RAMP[index] ?? TARGET_STEP;
}

/** Tested pixel-font steps for the numbers; big chips get the big glyphs. */
function labelSize(chip: number, digits: number): number {
  if (digits >= 4 && chip < 56) return 16;
  if (chip >= 72 && digits <= 2) return 32;
  if (chip >= 38) return 24;
  if (chip >= 26) return 16;
  return 12;
}

const TITLE_H = 22;
const DESKTOP_KEY = "number-connect-desktop";
const NOTE_MS = 2200;
const IDLE_STATUS = "CHAIN EQUAL TILES - DRAG OR TAP";

const TITLE_ICON: readonly string[] = [
  "YYYYYYYYY",
  "YNNNNNNNY",
  "YNWWWWWNY",
  "YN....WNY",
  "YNWWWWWNY",
  "YNW....NY",
  "YNWWWWWNY",
  "YNNNNNNNY",
  "YYYYYYYYY",
];
const TITLE_ICON_PALETTE: Record<string, number> = {
  Y: VGA.yellow,
  N: VGA.navy,
  W: VGA.white,
};

const WELL_KEYS = ["moves", "score", "target", "best"] as const;
type WellKey = (typeof WELL_KEYS)[number];
const WELL_LABELS: Record<WellKey, string> = {
  moves: "MOVES",
  score: "SCORE",
  target: "TARGET",
  best: "BEST",
};

interface BoardOrigin {
  left: number;
  top: number;
  cell: number;
}

interface WellBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Metrics {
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
  boardSize: number;
  statusY: number;
  statusH: number;
}

function defaultMetrics(): Metrics {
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
    hudH: 44,
    wells: [],
    boardX: 0,
    boardY: 0,
    boardSize: 400,
    statusY: 0,
    statusH: 22,
  };
}

function steppedEase(t: number): number {
  return Math.floor(t * 4) / 4;
}

export interface NumberConnectSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

/** Phaser view for Number Connect; rules and campaign state live elsewhere. */
export class NumberConnectScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: NumberConnectSceneHooks;
  private readonly session: NumberConnectSession;

  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private chrome: Phaser.GameObjects.Graphics | null = null;
  private boardG: Phaser.GameObjects.Graphics | null = null;
  private titleText: Phaser.GameObjects.Text | null = null;
  private titleMeta: Phaser.GameObjects.Text | null = null;
  private statusText: Phaser.GameObjects.Text | null = null;
  private badge: Phaser.GameObjects.Text | null = null;
  private readonly wellLabels: Phaser.GameObjects.Text[] = [];
  private readonly wellValues: Phaser.GameObjects.Text[] = [];
  private wellKeys: WellKey[] = [];
  private readonly labels: Phaser.GameObjects.Text[] = [];
  private readonly labelKeys: string[] = [];
  private metrics: Metrics = defaultMetrics();
  private noteTimer: Phaser.Time.TimerEvent | null = null;
  private statusLine = "";

  private origin: BoardOrigin = { left: 0, top: 0, cell: 64 };
  private popCell: Cell | null = null;
  private popScale = 1;

  private cursor: Cell = { r: 0, c: 0 };
  private selection: Cell[] = [];
  private hint: Pair | null = null;
  private dragging = false;
  private gesture: "new" | "extend" | "confirmLast" | "" = "";
  private downCell: Cell | null = null;
  private dragMoved = false;

  constructor(shell: GameShell, hooks: NumberConnectSceneHooks) {
    super("number-connect");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new NumberConnectSession({
      onHud: () => this.updateHud(),
      onRound: (result) => this.handleRound(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(COL.desktop);
    this.buildStage();
    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.noteTimer?.remove(false);
      this.input.keyboard?.removeAllListeners();
    });
    this.renderAll();
  }

  update(): void {
    const directions: Array<[string, number, number]> = [
      ["up", -1, 0],
      ["down", 1, 0],
      ["left", 0, -1],
      ["right", 0, 1],
    ];
    for (const [control, dr, dc] of directions) {
      if (this.shell.consumePress(0, control)) this.moveCursor(dr, dc);
    }
    if (this.shell.consumePress(0, "pick")) this.pickAtCursor();
    if (this.shell.consumePress(0, "merge")) this.submitMerge();
    if (this.shell.consumePress(0, "undo")) this.undoSelection();
    if (this.shell.consumePress(0, "clear")) this.clearSelection();
  }

  /* ------------------------------ public actions ----------------------------- */

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.session.restart();
    this.resetSelection();
    this.renderAll();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.session.next();
    this.resetSelection();
    this.renderAll();
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.session.newGame();
    this.resetSelection();
    this.renderAll();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.shell.hideDialog("result");
    this.session.cheatJump(Math.max(1, Math.floor(index)));
    this.resetSelection();
    this.renderAll();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    return {
      level: session.levelIndex,
      hint: `Levels 1-${CAMPAIGN_LEVELS} campaign, 101+ endless. Jumps are practice runs.`,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
  }

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  hintCheat(): void {
    if (this.isFrozen()) return;
    const pair = this.session.hint();
    if (!pair) {
      this.note("No merge - try New board.");
      return;
    }
    this.hint = pair;
    this.renderOverlay();
    this.note("Hint: merge the marked pair");
  }

  bestMoveCheat(): void {
    if (this.isFrozen()) return;
    this.hint = null;
    if (!this.session.playBest()) this.note("No merge - try New board.");
    this.afterBoardAction();
  }

  doubleCheat(): void {
    if (this.isFrozen()) return;
    this.hint = null;
    if (!this.session.doubleAt(this.cursor)) this.note("Nothing to double.");
    this.afterBoardAction();
  }

  scoreCheat(): void {
    if (this.isFrozen()) return;
    this.session.addScore(500);
    this.updateHud();
    this.note("Cheat: +500 score");
  }

  targetCheat(): void {
    if (this.isFrozen()) return;
    this.hint = null;
    if (!this.session.placeTarget(this.cursor)) this.note("Pick a filled cell.");
    this.afterBoardAction();
  }

  reshuffleCheat(): void {
    if (this.isFrozen()) return;
    this.session.reshuffle();
    this.resetSelection();
    this.renderAll();
    this.note("Cheat: new board");
  }

  skipCheat(): void {
    if (this.shell.isPaused()) return;
    this.shell.hideDialog("result");
    this.session.skip();
    this.resetSelection();
    this.renderAll();
    this.note("Cheat: skipped");
  }

  /* -------------------------------- lifecycle -------------------------------- */

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.session.over;
  }

  private resetSelection(): void {
    this.selection = [];
    this.hint = null;
    this.dragging = false;
    this.gesture = "";
    this.downCell = null;
    this.dragMoved = false;
    this.tweens.killTweensOf(this);
    this.popCell = null;
    this.popScale = 1;
  }

  private afterBoardAction(): void {
    this.selection = [];
    this.renderTiles();
    this.renderOverlay();
    this.updateHud();
  }

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    keyboard?.on("keydown-UP", () => this.moveCursor(-1, 0));
    keyboard?.on("keydown-DOWN", () => this.moveCursor(1, 0));
    keyboard?.on("keydown-LEFT", () => this.moveCursor(0, -1));
    keyboard?.on("keydown-RIGHT", () => this.moveCursor(0, 1));
    keyboard?.on("keydown-W", () => this.moveCursor(-1, 0));
    keyboard?.on("keydown-S", () => this.moveCursor(1, 0));
    keyboard?.on("keydown-A", () => this.moveCursor(0, -1));
    keyboard?.on("keydown-D", () => this.moveCursor(0, 1));
    keyboard?.on("keydown-SPACE", (event: KeyboardEvent) => {
      event.preventDefault();
      this.pickAtCursor();
    });
    keyboard?.on("keydown-ENTER", () => this.submitMerge());
    keyboard?.on("keydown-BACKSPACE", (event: KeyboardEvent) => {
      event.preventDefault();
      this.undoSelection();
    });
    keyboard?.on("keydown-R", () => this.restartLevel());
    keyboard?.on("keydown-N", () => {
      if (this.session.over) this.nextLevel();
    });
    keyboard?.on("keydown-H", () => this.toggleHelp());
    keyboard?.on("keydown-C", () => this.toggleCheats());

    this.input.on("pointerdown", this.onPointerDown, this);
    this.input.on("pointermove", this.onPointerMove, this);
    this.input.on("pointerup", this.onPointerUp, this);
    this.input.on("pointerupoutside", this.onPointerUp, this);
    this.input.on("pointercancel", this.onPointerCancel, this);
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

  /* --------------------------------- layout ---------------------------------- */

  private layout(): void {
    const width = this.scale.width;
    const height = this.scale.height;

    const padVisible =
      typeof matchMedia === "function" &&
      (matchMedia("(pointer: coarse)").matches ||
        matchMedia("(max-width: 639px)").matches ||
        matchMedia("(max-height: 480px)").matches);
    this.shell.setPadsVisible(padVisible);
    // The shared touch pad sits below the stage on coarse pointers.
    const padBand = padVisible ? Math.min(150, Math.max(84, Math.round(height * 0.18))) : 8;

    const margin = Math.max(6, Math.min(14, Math.round(width * 0.015)));
    const availH = Math.max(200, height - padBand - margin * 2);
    const winW = Math.max(240, Math.min(width - margin * 2, 620));
    const winH = Math.max(200, Math.min(availH, 640));
    const winX = Math.round((width - winW) / 2);
    const winY = Math.round(margin + (availH - winH) / 2);

    const titleX = winX + 4;
    const titleY = winY + 4;
    const titleW = winW - 8;
    const innerX = winX + 12;
    const innerY = titleY + TITLE_H + 10;
    const innerW = winW - 24;
    const innerH = Math.max(100, winY + winH - 12 - innerY);

    const compact = innerH < 320;
    const hudH = compact ? 36 : 44;
    const statusH = compact ? 18 : 22;
    const gap = 8;
    const hudY = innerY;
    const statusY = innerY + innerH - statusH;

    const wellCount = innerW >= 400 ? 4 : innerW >= 280 ? 3 : 2;
    const wellGap = 6;
    const wellW = Math.floor((innerW - wellGap * (wellCount - 1)) / wellCount);
    const wells: WellBox[] = [];
    for (let index = 0; index < wellCount; index += 1) {
      wells.push({ x: innerX + index * (wellW + wellGap), y: hudY, w: wellW, h: hudH });
    }

    const boardTop = hudY + hudH + gap;
    const boardAvail = Math.max(100, statusY - gap - boardTop);
    const boardSize = Math.max(100, Math.min(innerW, boardAvail));
    const boardX = innerX + Math.floor((innerW - boardSize) / 2);
    const boardY = boardTop + Math.floor((boardAvail - boardSize) / 2);

    const inset = 6;
    const cell = Math.max(12, Math.floor((boardSize - inset * 2) / SIZE));
    const grid = cell * SIZE;
    this.origin = {
      left: boardX + Math.floor((boardSize - grid) / 2),
      top: boardY + Math.floor((boardSize - grid) / 2),
      cell,
    };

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
      boardSize,
      statusY,
      statusH,
    };

    this.wellKeys = WELL_KEYS.slice(0, wellCount);

    this.titleText?.setPosition(titleX + 18, titleY + Math.floor(TITLE_H / 2));
    this.titleMeta?.setPosition(titleX + titleW - 6, titleY + Math.floor(TITLE_H / 2));

    this.wellLabels.forEach((text, index) => {
      const well = wells[index];
      const key = this.wellKeys[index];
      text.setVisible(Boolean(well && key));
      if (!well || !key) return;
      text.setText(WELL_LABELS[key]);
      text.setPosition(well.x + 6, well.y + (compact ? 3 : 4));
    });
    this.wellValues.forEach((text, index) => {
      const well = wells[index];
      const key = this.wellKeys[index];
      text.setVisible(Boolean(well && key));
      if (!well || !key) return;
      text.setFontSize(hudH >= 40 ? 24 : 16);
      text.setPosition(well.x + 6, well.y + (hudH >= 40 ? 16 : 13));
    });

    this.statusText?.setPosition(innerX + 8, statusY + Math.floor(statusH / 2));
    this.statusText?.setWordWrapWidth(Math.max(120, innerW - 16), true);

    for (let r = 0; r < SIZE; r += 1) {
      for (let c = 0; c < SIZE; c += 1) {
        const center = this.cellCenter(r, c);
        this.labels[r * SIZE + c]?.setPosition(center.x, center.y);
      }
    }

    this.drawChrome();
    this.drawBoard();
    this.syncLabels();
    this.updateHud();
  }

  private cellCenter(r: number, c: number): { x: number; y: number } {
    const { left, top, cell } = this.origin;
    return {
      x: left + Math.floor((c + 0.5) * cell),
      y: top + Math.floor((r + 0.5) * cell),
    };
  }

  /* ------------------------------ stage and chrome --------------------------- */

  private buildStage(): void {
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
    this.chrome = this.add.graphics().setDepth(0);
    this.boardG = this.add.graphics().setDepth(1);

    this.titleText = this.add
      .text(0, 0, "NUMBER.EXE", pixelTextStyle(12, hex(COL.titleInk), { bold: true }))
      .setOrigin(0, 0.5)
      .setDepth(2);
    this.titleMeta = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.titleInk)))
      .setOrigin(1, 0.5)
      .setDepth(2);

    WELL_KEYS.forEach(() => {
      this.wellLabels.push(
        this.add
          .text(0, 0, "", pixelTextStyle(12, hex(COL.muted), { bold: true }))
          .setOrigin(0, 0)
          .setDepth(2)
          .setVisible(false),
      );
      this.wellValues.push(
        this.add
          .text(0, 0, "", pixelTextStyle(24, hex(COL.ink), { family: "display" }))
          .setOrigin(0, 0)
          .setDepth(2)
          .setVisible(false),
      );
    });

    this.statusText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.muted), { bold: true }))
      .setOrigin(0, 0.5)
      .setDepth(2);

    this.badge = this.add
      .text(0, 0, "\u00d72", {
        ...pixelTextStyle(12, hex(VGA.black), { bold: true }),
        backgroundColor: hex(COL.mark),
        padding: { left: 3, right: 3, top: 1, bottom: 1 },
      })
      .setOrigin(0.5)
      .setDepth(3)
      .setVisible(false);

    for (let index = 0; index < SIZE * SIZE; index += 1) {
      this.labels.push(
        this.add
          .text(0, 0, "", pixelTextStyle(24, hex(VGA.black), { family: "display", bold: true }))
          .setOrigin(0.5)
          .setDepth(2),
      );
    }
  }

  private drawChrome(): void {
    const g = this.chrome;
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

    // Navy title bar with a stamped chip mark and a groove underneath.
    pixelRect(g, m.titleX, m.titleY, m.titleW, TITLE_H, COL.title);
    pixelRect(g, m.titleX, m.titleY + TITLE_H - 1, m.titleW, 1, COL.titleDeep);
    pixelRect(g, m.titleX, m.titleY + TITLE_H, m.titleW, 1, COL.frameDark);
    pixelRect(g, m.titleX, m.titleY + TITLE_H + 1, m.titleW, 1, COL.frameLight);
    stampSprite(
      g,
      TITLE_ICON,
      TITLE_ICON_PALETTE,
      m.titleX + 9,
      m.titleY + Math.floor(TITLE_H / 2),
      1,
    );

    // HUD wells: moves, score, target and best.
    for (const well of m.wells) {
      wellRect(g, well.x, well.y, well.w, well.h, COL.paper, {
        light: COL.frameLight,
        dark: COL.frameDark,
        thickness: 2,
      });
    }

    // Board well: sunken silver tray with a 1px seam lattice.
    wellRect(g, m.boardX, m.boardY, m.boardSize, m.boardSize, COL.well, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    const { left, top, cell } = this.origin;
    const grid = cell * SIZE;
    ditherFill(g, left, top, grid, grid, COL.well, VGA.white, DITHER.check25, 4);
    for (let index = 0; index <= SIZE; index += 1) {
      pixelRect(g, left + index * cell, top, 1, grid, COL.seam);
      pixelRect(g, left, top + index * cell, grid, 1, COL.seam);
    }

    // Status line under the board.
    wellRect(g, m.innerX, m.statusY, m.innerW, m.statusH, COL.paper, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
  }

  /* -------------------------------- rendering -------------------------------- */

  private renderAll(): void {
    this.renderTiles();
    this.renderOverlay();
    this.updateHud();
  }

  private renderTiles(): void {
    this.drawBoard();
    this.syncLabels();
  }

  private renderOverlay(): void {
    this.drawBoard();
    if (!this.noteTimer) this.setStatus(this.idleStatus());
  }

  private drawBoard(): void {
    const g = this.boardG;
    if (!g) return;
    g.clear();
    const m = this.metrics;
    const { cell } = this.origin;
    const chip = Math.max(10, cell - 6);

    // Round end: green for the target, maroon for a frozen board.
    if (this.session.over) {
      const won = this.session.reason === "target";
      const edge = won ? COL.ok : COL.bad;
      const glow = won ? COL.okLight : COL.badLight;
      this.frameRect(g, m.boardX + 2, m.boardY + 2, m.boardSize - 4, m.boardSize - 4, 2, edge);
      const band = 3;
      ditherFill(g, m.boardX + 4, m.boardY + 4, m.boardSize - 8, band, edge, glow, DITHER.check50, 2);
      ditherFill(g, m.boardX + 4, m.boardY + m.boardSize - 4 - band, m.boardSize - 8, band, edge, glow, DITHER.check50, 2);
      ditherFill(g, m.boardX + 4, m.boardY + 4 + band, band, m.boardSize - 8 - band * 2, edge, glow, DITHER.check50, 2);
      ditherFill(g, m.boardX + m.boardSize - 4 - band, m.boardY + 4 + band, band, m.boardSize - 8 - band * 2, edge, glow, DITHER.check50, 2);
    }

    // Chain runs sit under the chips, so only the gutters show them.
    if (this.selection.length >= 2) {
      for (let index = 1; index < this.selection.length; index += 1) {
        const a = this.selection[index - 1];
        const b = this.selection[index];
        if (!a || !b) continue;
        this.run(g, this.cellCenter(a.r, a.c), this.cellCenter(b.r, b.c), 6, COL.chain);
      }
      for (let index = 1; index < this.selection.length; index += 1) {
        const a = this.selection[index - 1];
        const b = this.selection[index];
        if (!a || !b) continue;
        this.run(g, this.cellCenter(a.r, a.c), this.cellCenter(b.r, b.c), 2, COL.chainLight);
      }
    }
    if (this.hint) {
      this.run(
        g,
        this.cellCenter(this.hint.a.r, this.hint.a.c),
        this.cellCenter(this.hint.b.r, this.hint.b.c),
        2,
        COL.mark,
      );
    }

    for (let r = 0; r < SIZE; r += 1) {
      for (let c = 0; c < SIZE; c += 1) {
        const value = this.session.grid[r]?.[c] ?? 0;
        if (value <= 0) continue;
        const center = this.cellCenter(r, c);
        const selected = this.inSelection({ r, c });
        const reached = value >= this.session.target;
        const step = selected ? PRESSED_STEP : reached ? TARGET_STEP : rampFor(value);
        this.drawChip(g, center.x, center.y, chip, step);
      }
    }

    if (this.hint) {
      for (const point of [this.hint.a, this.hint.b]) {
        const center = this.cellCenter(point.r, point.c);
        this.brackets(
          g,
          center.x,
          center.y,
          Math.floor(chip / 2) + 2,
          Math.max(4, Math.floor(chip * 0.22)),
          2,
          COL.mark,
        );
      }
    }

    // Next tile in the chain: yellow frame plus the x2 tag.
    const last = this.selection[this.selection.length - 1];
    if (last && this.selection.length >= 2) {
      const center = this.cellCenter(last.r, last.c);
      const half = Math.floor(chip / 2);
      this.frameRect(g, center.x - half - 3, center.y - half - 3, half * 2 + 6, half * 2 + 6, 2, COL.mark);
      this.badge?.setPosition(center.x + half - 9, center.y + half - 9).setVisible(true);
    } else {
      this.badge?.setVisible(false);
    }

    // Cursor: black brackets over white ones, readable on any chip.
    const cursor = this.cellCenter(this.cursor.r, this.cursor.c);
    const cursorHalf = Math.floor(cell / 2) - 2;
    const len = Math.max(5, Math.floor(cell * 0.18));
    this.brackets(g, cursor.x, cursor.y, cursorHalf, len, 2, VGA.black);
    this.brackets(g, cursor.x, cursor.y, cursorHalf - 3, Math.max(3, len - 3), 1, VGA.white);

    // Stepped merge flash.
    if (this.popCell) {
      const center = this.cellCenter(this.popCell.r, this.popCell.c);
      const half = Math.floor(chip / 2) + Math.round((this.popScale - 1) * 14);
      this.frameRect(
        g,
        center.x - half,
        center.y - half,
        half * 2,
        half * 2,
        2,
        this.popScale > 1.3 ? VGA.white : COL.mark,
      );
    }
  }

  private syncLabels(): void {
    const chip = Math.max(10, this.origin.cell - 6);
    for (let r = 0; r < SIZE; r += 1) {
      for (let c = 0; c < SIZE; c += 1) {
        const index = r * SIZE + c;
        const label = this.labels[index];
        if (!label) continue;
        const value = this.session.grid[r]?.[c] ?? 0;
        const selected = this.inSelection({ r, c });
        const reached = value >= this.session.target;
        const ink = selected ? PRESSED_STEP.ink : reached ? TARGET_STEP.ink : rampFor(value).ink;
        const size = labelSize(chip, String(value).length);
        const key = `${value}|${ink}|${size}`;
        if (this.labelKeys[index] === key) continue;
        this.labelKeys[index] = key;
        label.setText(String(value)).setColor(hex(ink)).setFontSize(size);
      }
    }
  }

  /** Orthogonal chain run with square joins, centred on the cell centres. */
  private run(
    g: Phaser.GameObjects.Graphics,
    a: { x: number; y: number },
    b: { x: number; y: number },
    thickness: number,
    color: number,
  ): void {
    const t = Math.max(1, Math.round(thickness));
    const half = Math.floor(t / 2);
    const x0 = Math.round(a.x);
    const y0 = Math.round(a.y);
    const x1 = Math.round(b.x);
    const y1 = Math.round(b.y);
    g.fillStyle(color, 1);
    if (y0 === y1) {
      const from = Math.min(x0, x1);
      const to = Math.max(x0, x1);
      g.fillRect(from, y0 - half, to - from + 1, t);
    } else {
      const from = Math.min(y0, y1);
      const to = Math.max(y0, y1);
      g.fillRect(x0 - half, from, t, to - from + 1);
    }
    g.fillRect(x0 - half, y0 - half, t, t);
    g.fillRect(x1 - half, y1 - half, t, t);
  }

  private drawChip(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    size: number,
    step: RampStep,
  ): void {
    const s = Math.max(6, Math.round(size));
    const half = Math.floor(s / 2);
    const x = Math.round(cx) - half;
    const y = Math.round(cy) - half;
    pixelRect(g, x, y, s, s, VGA.black);
    bevelRect(g, x + 1, y + 1, s - 2, s - 2, {
      fill: step.face,
      light: step.light,
      dark: step.dark,
      thickness: s >= 30 ? 2 : 1,
    });
  }

  private brackets(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    half: number,
    len: number,
    thickness: number,
    color: number,
  ): void {
    const x0 = Math.round(cx) - half;
    const y0 = Math.round(cy) - half;
    const x1 = Math.round(cx) + half;
    const y1 = Math.round(cy) + half;
    const t = thickness;
    pixelRect(g, x0, y0, len, t, color);
    pixelRect(g, x0, y0, t, len, color);
    pixelRect(g, x1 - len, y0, len, t, color);
    pixelRect(g, x1 - t, y0, t, len, color);
    pixelRect(g, x0, y1 - t, len, t, color);
    pixelRect(g, x0, y1 - len, t, len, color);
    pixelRect(g, x1 - len, y1 - t, len, t, color);
    pixelRect(g, x1 - t, y1 - len, t, len, color);
  }

  private frameRect(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    width: number,
    height: number,
    thickness: number,
    color: number,
  ): void {
    const px = Math.round(x);
    const py = Math.round(y);
    const w = Math.round(width);
    const h = Math.round(height);
    const t = Math.max(1, Math.round(thickness));
    pixelRect(g, px, py, w, t, color);
    pixelRect(g, px, py + h - t, w, t, color);
    pixelRect(g, px, py, t, h, color);
    pixelRect(g, px + w - t, py, t, h, color);
  }

  /* ---------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    this.shell.setChip("level", String(this.session.levelIndex));
    this.shell.setChip("target", String(this.session.target));
    this.shell.setChip("round", String(this.session.round));
    this.shell.setChip("score", String(this.session.score));
    this.shell.setChip("moves", String(this.session.moves));
    this.shell.setChip("best", String(this.session.bestScore));

    const values: Record<WellKey, string> = {
      moves: String(this.session.moves),
      score: String(this.session.score),
      target: String(this.session.target),
      best: String(this.session.bestScore),
    };
    const done = this.session.over && this.session.reason === "target";
    this.wellKeys.forEach((key, index) => {
      const text = this.wellValues[index];
      if (!text) return;
      text.setText(values[key]);
      text.setColor(hex(key === "target" && done ? COL.ok : COL.ink));
    });
    this.titleMeta?.setText(`LV ${this.session.levelIndex}`);
  }

  private idleStatus(): string {
    if (this.session.over) {
      return this.session.reason === "target" ? "TARGET REACHED - NEXT LEVEL" : "NO MOVES - RESTART OR NEXT";
    }
    if (this.selection.length >= 2) return `CHAIN ${this.selection.length} - ENTER MERGES`;
    if (this.selection.length === 1) return "PICK AN EQUAL NEIGHBOUR";
    return IDLE_STATUS;
  }

  private setStatus(text: string, kind: "info" | "good" | "bad" = "info"): void {
    const key = `${kind}|${text}`;
    if (this.statusLine === key) return;
    this.statusLine = key;
    const color = kind === "good" ? COL.ok : kind === "bad" ? COL.bad : COL.muted;
    this.statusText?.setText(text).setColor(hex(color));
  }

  private handleRound(result: RoundResult): void {
    this.updateHud();
    const won = result.reason === "target";
    this.setStatus(won ? "TARGET REACHED" : "NO MOVES LEFT", won ? "good" : "bad");
    this.drawBoard();
    const level = result.level;
    this.time.delayedCall(350, () => {
      if (!this.session.over || this.session.levelIndex !== level) return;
      const milestone = won && level === CAMPAIGN_LEVELS;
      const title = won ? (milestone ? "Level 100 complete!" : "Target reached") : "Board frozen";
      const detail = won
        ? milestone
          ? "You cleared the final handcrafted level. Endless mode starts at level 101."
          : `You built the ${result.target} tile.`
        : "No adjacent equal tiles are left. Restart or take the next round.";
      this.shell.showDialog("result", {
        title,
        body: `${detail} Score ${result.score} \u00b7 Moves ${result.moves}.${result.best ? " New best!" : ""}`,
        actions: [
          { label: "View board" },
          { label: "Restart", onClick: () => this.restartLevel() },
          { label: "Next level", variant: "primary", onClick: () => this.nextLevel() },
        ],
      });
    });
  }

  private note(message: string): void {
    if (!this.statusText) return;
    this.noteTimer?.remove(false);
    this.setStatus(message);
    this.noteTimer = this.time.delayedCall(NOTE_MS, () => {
      this.noteTimer = null;
      this.setStatus(this.idleStatus());
    });
  }

  /* ---------------------------------- input ---------------------------------- */

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    const cell = this.cellFromPointer(pointer);
    if (!cell) return;
    this.cursor = { ...cell };
    this.renderOverlay();
    if (this.isFrozen()) return;
    this.press(cell);
  }

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    if (!this.dragging) return;
    const cell = this.cellFromPointer(pointer);
    if (!cell) {
      this.dragMoved = true;
      return;
    }
    this.moveSelection(cell);
  }

  private onPointerUp(): void {
    if (!this.dragging) return;
    this.dragging = false;
    if (this.selection.length >= 2 && !this.isFrozen()) {
      if (this.gesture === "new" || (this.gesture === "confirmLast" && !this.dragMoved)) {
        this.submitMerge();
        return;
      }
    }
    this.renderOverlay();
  }

  private onPointerCancel(): void {
    this.dragging = false;
  }

  private cellFromPointer(pointer: Phaser.Input.Pointer): Cell | null {
    const { left, top, cell } = this.origin;
    if (cell <= 0) return null;
    const c = Math.floor((pointer.x - left) / cell);
    const r = Math.floor((pointer.y - top) / cell);
    if (r < 0 || r >= SIZE || c < 0 || c >= SIZE) return null;
    return { r, c };
  }

  private press(cell: Cell): void {
    const value = this.session.grid[cell.r]?.[cell.c];
    const length = this.selection.length;
    const begin = (gesture: "new" | "extend" | "confirmLast"): void => {
      this.dragging = true;
      this.gesture = gesture;
      this.dragMoved = false;
      this.downCell = { ...cell };
    };

    if (length > 0) {
      const last = this.selection[length - 1];
      if (last && sameCell(last, cell)) {
        begin(length >= 2 ? "confirmLast" : "new");
        return;
      }
      const previous = length >= 2 ? this.selection[length - 2] : null;
      if (previous && sameCell(previous, cell)) {
        this.selection.pop();
        begin("extend");
        this.renderOverlay();
        return;
      }
      if (
        last &&
        value !== undefined &&
        !this.inSelection(cell) &&
        this.session.grid[last.r]?.[last.c] === value &&
        adjacent(last, cell)
      ) {
        this.selection.push({ ...cell });
        begin("extend");
        this.renderOverlay();
        return;
      }
    }

    if (value !== undefined) {
      this.selection = [{ ...cell }];
      begin("new");
    } else {
      this.selection = [];
    }
    this.renderOverlay();
  }

  private moveSelection(cell: Cell): void {
    if (this.selection.length === 0) return;
    if (this.downCell && !sameCell(this.downCell, cell)) this.dragMoved = true;
    const length = this.selection.length;
    const last = this.selection[length - 1];
    if (!last || sameCell(last, cell)) return;
    const previous = length >= 2 ? this.selection[length - 2] : null;
    if (previous && sameCell(previous, cell)) {
      this.selection.pop();
      this.renderOverlay();
      return;
    }
    if (this.inSelection(cell)) return;
    const value = this.session.grid[cell.r]?.[cell.c];
    if (
      value !== undefined &&
      this.session.grid[last.r]?.[last.c] === value &&
      adjacent(last, cell)
    ) {
      this.selection.push({ ...cell });
      this.renderOverlay();
    }
  }

  private inSelection(cell: Cell): boolean {
    return this.selection.some((point) => sameCell(point, cell));
  }

  private submitMerge(): void {
    if (this.isFrozen()) return;
    if (this.selection.length < 2) return;
    if (!pathValid(this.session.grid, this.selection)) return;
    const path = this.selection.map((point) => ({ ...point }));
    this.selection = [];
    this.hint = null;
    const last = path[path.length - 1];
    this.session.merge(path);
    if (last) this.popTile(last);
    this.renderTiles();
    this.renderOverlay();
    this.updateHud();
  }

  private popTile(cell: Cell): void {
    this.popCell = { ...cell };
    this.popScale = 1.6;
    this.tweens.add({
      targets: this,
      popScale: 1,
      duration: 180,
      ease: steppedEase,
      onUpdate: () => this.drawBoard(),
      onComplete: () => {
        this.popCell = null;
        this.popScale = 1;
        this.drawBoard();
      },
    });
  }

  private clearSelection(): void {
    this.selection = [];
    this.hint = null;
    this.renderOverlay();
  }

  private undoSelection(): void {
    if (this.selection.length === 0) return;
    this.selection.pop();
    this.renderOverlay();
  }

  private moveCursor(dr: number, dc: number): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.cursor = {
      r: Math.max(0, Math.min(SIZE - 1, this.cursor.r + dr)),
      c: Math.max(0, Math.min(SIZE - 1, this.cursor.c + dc)),
    };
    this.renderOverlay();
  }

  private pickAtCursor(): void {
    if (this.isFrozen()) return;
    const cell = { ...this.cursor };
    if (this.selection.length === 0) {
      this.selection = [cell];
      this.renderOverlay();
      return;
    }
    const last = this.selection[this.selection.length - 1];
    if (!last) return;
    if (sameCell(last, cell)) {
      if (this.selection.length >= 2) this.submitMerge();
      else this.note("Pick an equal neighbour");
      return;
    }
    const previous = this.selection.length >= 2 ? this.selection[this.selection.length - 2] : null;
    if (previous && sameCell(previous, cell)) {
      this.selection.pop();
      this.renderOverlay();
      return;
    }
    const value = this.session.grid[cell.r]?.[cell.c];
    if (
      value !== undefined &&
      !this.inSelection(cell) &&
      this.session.grid[last.r]?.[last.c] === value &&
      adjacent(last, cell)
    ) {
      this.selection.push(cell);
      this.renderOverlay();
      return;
    }
    this.note("Pick an adjacent equal tile");
  }
}

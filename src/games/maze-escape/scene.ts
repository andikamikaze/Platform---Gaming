/*
 * Phaser view for maze-escape. Rules, ghosts and campaign state live in
 * logic.ts/session.ts; this file draws the OS 9x maze window - a silver frame
 * around a sunken checker well, raised stone walls, a bracketed player marker,
 * breadcrumb dots and HUD wells - and wires pointer, keyboard and touch input.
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
  pixelEllipseOutline,
  pixelRect,
  pixelTextStyle,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import type { GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import { CAMPAIGN_LEVELS } from "./levels";
import { type Direction, DIRECTION_ORDER, type Point, shortestPath } from "./logic";
import {
  type CheatKey,
  type LoseResult,
  MazeSession,
  type ToastTone,
  type WinResult,
  formatTime,
  levelLabel,
} from "./session";

const C = cartridge("maze-escape");

/* OS 9x chrome plus maze material roles. */
const COL = {
  desktop: VGA.teal,
  desktopDeep: MIX.deepTeal,
  frame: VGA.silver,
  frameLight: VGA.white,
  frameDark: MIX.inkMuted,
  paper: VGA.white,
  ink: VGA.black,
  muted: MIX.inkMuted,
  floorA: MIX.deepNavy,
  floorB: VGA.black,
  wall: VGA.gray,
  wallLight: VGA.silver,
  wallDark: MIX.inkMuted,
  wallShade: MIX.deepGray,
  player: C.accent,
  playerLight: VGA.white,
  playerDark: MIX.deepNavy,
  bracket: VGA.yellow,
  ghostEye: VGA.white,
  ghostPupil: VGA.black,
  key: C.reward,
  gem: VGA.lime,
  gemLight: VGA.white,
  exitOpen: VGA.green,
  exitOpenLight: VGA.lime,
  exitLocked: VGA.maroon,
  exitLockedLight: VGA.red,
  shield: VGA.lime,
  pathCheat: C.accent,
  pathHint: C.reward,
} as const;

const GHOST_COLORS = [VGA.red, VGA.magenta, VGA.maroon, VGA.purple, VGA.red, VGA.magenta];
const TOAST_COLORS: Record<ToastTone, number> = {
  info: VGA.silver,
  danger: VGA.red,
  gold: VGA.yellow,
  gem: VGA.lime,
  cheat: VGA.cyan,
};

const DESKTOP_KEY = "maze-escape-desktop";
const HUD_LABELS = ["MOVES", "TIME", "LIVES"] as const;
const HUD_INITIAL = ["0", "0:00", "3"] as const;

/** Chunky runner marker; o = eye highlight, x = shaded underside. */
const PLAYER_SPRITE: readonly string[] = [
  "..###..",
  ".#####.",
  "##o#o##",
  "#######",
  "#######",
  ".#####.",
  ".#.#.#.",
];

/** Classic sheet ghost; o = eye, x = pupil. */
const GHOST_SPRITE: readonly string[] = [
  "..####..",
  ".######.",
  "########",
  "##o##o##",
  "##x##x##",
  "########",
  "##.##.##",
  "#..#..#.",
];

/** Golden key: ring, shaft and two teeth. */
const KEY_SPRITE: readonly string[] = [
  ".###......",
  "#...#.....",
  "#...######",
  ".###..#.#.",
  "......#.#.",
];

/** Gem: a stepped diamond with one bright facet. */
const GEM_SPRITE: readonly string[] = ["..#..", ".###.", "##o##", ".###.", "..#.."];

/** Four-frame stepped ease; the design system has no smooth curves. */
const steppedEase = (t: number): number => Math.floor(t * 3) / 3;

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

/** Corner-bracket selection frame drawn from square pixel runs. */
function drawBracket(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  width: number,
  height: number,
  color: number,
  thickness = 2,
  arm = 6,
): void {
  const t = Math.max(1, Math.round(thickness));
  const a = Math.max(1, Math.min(Math.round(arm), Math.floor(Math.min(width, height) / 2)));
  const px = Math.round(x);
  const py = Math.round(y);
  const w = Math.round(width);
  const h = Math.round(height);
  pixelRect(g, px, py, a, t, color);
  pixelRect(g, px, py, t, a, color);
  pixelRect(g, px + w - a, py, a, t, color);
  pixelRect(g, px + w - t, py, t, a, color);
  pixelRect(g, px, py + h - t, a, t, color);
  pixelRect(g, px, py + h - a, t, a, color);
  pixelRect(g, px + w - a, py + h - t, a, t, color);
  pixelRect(g, px + w - t, py + h - a, t, a, color);
}

export interface MazeSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

/** Phaser view for maze-escape; rules and campaign state live in logic/session. */
export class MazeEscapeScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: MazeSceneHooks;
  private readonly session: MazeSession;

  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private floorLayer: Phaser.GameObjects.Graphics | null = null;
  private wallLayer: Phaser.GameObjects.Graphics | null = null;
  private decorLayer: Phaser.GameObjects.Graphics | null = null;
  private ghostLayer: Phaser.GameObjects.Container | null = null;
  private fogLayer: Phaser.GameObjects.Graphics | null = null;
  private pathLayer: Phaser.GameObjects.Graphics | null = null;
  private playerLayer: Phaser.GameObjects.Container | null = null;
  private cursorLayer: Phaser.GameObjects.Graphics | null = null;
  private hudGfx: Phaser.GameObjects.Graphics | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private playerNode: Phaser.GameObjects.Container | null = null;
  private readonly hudLabels: Phaser.GameObjects.Text[] = [];
  private readonly hudValues: Phaser.GameObjects.Text[] = [];
  private readonly ghostNodes = new Map<number, Phaser.GameObjects.Container>();
  private readonly ghostCells = new Map<number, Point>();

  private origin: BoardOrigin = { left: 0, top: 0, cell: 32 };
  private hudWells: WellBox[] = [];
  private moves = 0;
  private readonly held: Direction[] = [];
  private readonly clearHeld = (): void => {
    this.held.length = 0;
  };
  private pointerStart: { x: number; y: number; id: number } | null = null;
  private hintPath: Point[] = [];
  private hintUntil = 0;
  private hintTween: Phaser.Tweens.Tween | null = null;
  private toastTween: Phaser.Tweens.Tween | null = null;
  private lastPlayerCell = "";
  private lastDecorKey = "";
  private lastFogKey = "";
  private lastPathKey = "";
  private lastSecond = -1;
  private shieldRing: Phaser.GameObjects.Graphics | null = null;

  constructor(shell: GameShell, hooks: MazeSceneHooks) {
    super("maze-escape");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new MazeSession({
      onWin: (result) => this.handleWin(result),
      onLose: (result) => this.handleLose(result),
      onHud: () => this.updateHud(),
      onToast: (message, tone) => this.showToast(message, tone),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(COL.desktop);

    // Teal desktop wallpaper: a 2px checker baked once and stretched.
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

    this.floorLayer = this.add.graphics();
    this.wallLayer = this.add.graphics();
    this.decorLayer = this.add.graphics();
    this.ghostLayer = this.add.container(0, 0);
    this.fogLayer = this.add.graphics();
    this.pathLayer = this.add.graphics();
    this.playerLayer = this.add.container(0, 0);
    this.cursorLayer = this.add.graphics();
    this.hudGfx = this.add.graphics();

    HUD_LABELS.forEach((label, index) => {
      this.hudLabels.push(
        this.add.text(0, 0, label, pixelTextStyle(12, hex(COL.muted), { bold: true })).setOrigin(0, 0),
      );
      this.hudValues.push(
        this.add
          .text(0, 0, HUD_INITIAL[index] ?? "", pixelTextStyle(24, hex(COL.ink), { family: "display" }))
          .setOrigin(0, 0),
      );
    });

    this.toastText = this.add
      .text(0, 0, "", {
        ...pixelTextStyle(12, hex(VGA.white), { bold: true }),
        backgroundColor: hex(VGA.black),
        padding: { left: 10, right: 10, top: 4, bottom: 4 },
        align: "center",
      })
      .setOrigin(0.5, 0)
      .setAlpha(0);

    this.bindInput();
    const padVisible =
      typeof matchMedia === "function" &&
      (matchMedia("(pointer: coarse)").matches ||
        matchMedia("(max-width: 639px)").matches ||
        matchMedia("(max-height: 480px)").matches);
    this.shell.setPadsVisible(padVisible);
    window.addEventListener("blur", this.clearHeld);
    this.scale.on("resize", this.rebuild, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      window.removeEventListener("blur", this.clearHeld);
      this.scale.off("resize", this.rebuild, this);
      this.input.keyboard?.removeAllListeners();
    });

    this.rebuild();
  }

  update(time: number, delta: number): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;

    if (this.shell.consumePress(0, "hint")) this.hint();
    for (const direction of DIRECTION_ORDER) {
      if (this.shell.isControlDown(0, direction)) this.tryMove(direction);
    }

    for (const direction of [...this.held]) this.tryMove(direction);

    this.session.tick(delta);
    this.syncGhosts();
    this.syncPlayer();
    this.syncEntities();
    this.syncFog();
    this.syncPath(time);
    this.syncTimer();
  }

  /* --------------------------------- input --------------------------------- */

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    const keys: ReadonlyArray<readonly [string, Direction]> = [
      ["UP", "up"],
      ["DOWN", "down"],
      ["LEFT", "left"],
      ["RIGHT", "right"],
      ["W", "up"],
      ["S", "down"],
      ["A", "left"],
      ["D", "right"],
    ];
    for (const [key, direction] of keys) {
      keyboard?.on(`keydown-${key}`, () => this.pressKey(direction));
      keyboard?.on(`keyup-${key}`, () => this.releaseKey(direction));
    }
    keyboard?.on("keydown-I", () => this.hint());
    keyboard?.on("keydown-R", () => {
      if (!this.shell.isDialogOpen()) this.restartLevel();
    });
    keyboard?.on("keydown-N", () => {
      if (this.session.status === "won") this.nextLevel();
    });
    keyboard?.on("keydown-H", () => this.toggleHelp());
    keyboard?.on("keydown-C", () => this.toggleCheats());

    this.input.on("pointerdown", this.onPointerDown, this);
    this.input.on("pointerup", this.onPointerUp, this);
    this.input.on("pointerupoutside", this.onPointerUp, this);
    this.input.on("pointercancel", this.onPointerCancel, this);
    this.input.on("pointermove", this.onPointerMove, this);
  }

  private pressKey(direction: Direction): void {
    const index = this.held.indexOf(direction);
    if (index >= 0) this.held.splice(index, 1);
    this.held.push(direction);
    this.tryMove(direction);
  }

  private releaseKey(direction: Direction): void {
    const index = this.held.indexOf(direction);
    if (index >= 0) this.held.splice(index, 1);
  }

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.isFrozen()) return;
    this.pointerStart = { x: pointer.x, y: pointer.y, id: pointer.id };
  }

  private onPointerUp(pointer: Phaser.Input.Pointer): void {
    const start = this.pointerStart;
    this.pointerStart = null;
    if (!start || start.id !== pointer.id || this.isFrozen()) return;

    const dx = pointer.x - start.x;
    const dy = pointer.y - start.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) >= 24) {
      const direction: Direction =
        Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up";
      this.session.run(direction);
      return;
    }

    const cell = this.cellFrom(pointer.x, pointer.y);
    if (cell) this.session.walkTo(cell);
  }

  private onPointerCancel(): void {
    this.pointerStart = null;
  }

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    const graphics = this.cursorLayer;
    if (!graphics) return;
    graphics.clear();
    if (this.isFrozen()) return;
    const cell = this.cellFrom(pointer.x, pointer.y);
    if (!cell) return;
    if (this.session.maze.grid[cell.y]?.[cell.x] !== 0) return;
    if (!this.session.cheats.map && !this.session.explored[cell.y]?.[cell.x]) return;
    const { left, top, cell: size } = this.origin;
    drawBracket(
      graphics,
      left + cell.x * size + 1,
      top + cell.y * size + 1,
      size - 2,
      size - 2,
      C.accent,
      2,
      Math.max(3, Math.floor(size * 0.22)),
    );
  }

  private tryMove(direction: Direction): void {
    if (this.isFrozen()) return;
    this.session.cancelAuto();
    if (!this.session.move(direction)) return;
    this.syncPlayer();
    this.syncEntities();
    this.syncFog();
    this.syncPath(this.now());
    this.updateHud();
  }

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.session.over;
  }

  /* ------------------------------ public actions ----------------------------- */

  get cheatState(): Readonly<Record<CheatKey, boolean>> {
    return this.session.cheats;
  }

  get cheatUses(): number {
    return this.session.cheatUses;
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.session.restart();
    this.moves = 0;
    this.rebuild();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.session.next();
    this.moves = 0;
    this.rebuild();
  }

  newRun(): void {
    this.shell.hideDialog("result");
    this.session.newRun();
    this.moves = 0;
    this.rebuild();
  }

  /** Pause menu: wipes progress and starts a brand-new run at level 1. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.session.newGame();
    this.moves = 0;
    this.rebuild();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.shell.hideDialog("result");
    this.session.cheatJump(Math.max(1, Math.floor(index)));
    this.moves = 0;
    this.rebuild();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const level = this.session.levelIndex;
    return {
      level,
      hint: `Levels 1-${CAMPAIGN_LEVELS} campaign, 101+ endless. Jumps are practice runs.`,
      select: (value) => this.loadLevel(value),
      next: () => this.loadLevel(level + 1),
      prev: () => this.loadLevel(level - 1),
    };
  }

  setPaused(paused: boolean): void {
    this.session.pause(paused);
    if (paused) {
      this.clearHeld();
      this.scene.pause();
    } else {
      this.scene.resume();
    }
  }

  toggleCheat(key: CheatKey): boolean {
    const on = this.session.toggleCheat(key);
    if (key === "wallhack") this.wallLayer?.setAlpha(on ? 0.35 : 1);
    if (key === "map") this.syncFog(true);
    if (key === "freezeghosts") {
      for (const node of this.ghostNodes.values()) node.setAlpha(on ? 0.45 : 1);
    }
    if (key === "shield") this.shieldRing?.setVisible(on);
    if (key === "path") this.syncPath(this.now(), true);
    this.updateHud();
    return on;
  }

  disableCheats(): void {
    this.session.disableCheats();
    this.wallLayer?.setAlpha(1);
    this.shieldRing?.setVisible(false);
    for (const node of this.ghostNodes.values()) node.setAlpha(1);
    this.syncFog(true);
    this.syncPath(this.now(), true);
    this.updateHud();
  }

  collectGemsCheat(): void {
    this.session.collectAllGems();
    this.syncEntities();
    this.updateHud();
  }

  warpCheat(): void {
    this.session.warpToExit();
    this.syncPlayer();
    this.syncEntities();
    this.syncFog();
    this.syncPath(this.now(), true);
    this.updateHud();
  }

  hint(): void {
    if (this.isFrozen()) return;
    this.hintPath = this.session.hintPath();
    if (this.hintPath.length === 0) {
      this.showToast("No hint available", "info");
      return;
    }
    this.hintUntil = this.now() + 2600;
    this.syncPath(this.now(), true);
    const layer = this.pathLayer;
    if (!layer) return;
    this.hintTween?.stop();
    layer.setAlpha(1);
    this.hintTween = this.tweens.add({
      targets: layer,
      alpha: 0.3,
      duration: 240,
      ease: steppedEase,
      yoyo: true,
      repeat: 4,
      onComplete: () => layer.setAlpha(1),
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

  /* -------------------------------- lifecycle -------------------------------- */

  private rebuild(): void {
    this.tweens.killAll();
    this.clearHeld();
    this.hintTween = null;
    this.toastTween = null;
    this.ghostNodes.clear();
    this.ghostCells.clear();
    this.lastPlayerCell = "";
    this.lastDecorKey = "";
    this.lastFogKey = "";
    this.lastPathKey = "";
    this.lastSecond = -1;
    this.hintPath = [];
    this.layout();
    this.buildStatic();
    this.buildDecor();
    this.lastDecorKey = this.decorKey();
    this.buildGhosts();
    this.buildPlayer();
    this.syncPlayer(true);
    this.syncFog(true);
    this.syncPath(this.now(), true);
    this.updateHud();
  }

  private layout(): void {
    const { width, height } = this.scale;
    const { cols, rows } = this.session.maze;
    const margin = Math.max(8, Math.min(14, Math.round(width * 0.015)));
    const compact = height < 440;
    const hudH = compact ? 30 : 38;
    const hudGap = compact ? 6 : 8;
    const framePad = 8;

    const availW = Math.max(40, width - margin * 2 - framePad * 2);
    const availH = Math.max(40, height - margin * 2 - framePad * 2 - hudH - hudGap);
    const cell = Math.max(8, Math.floor(Math.min(availW / cols, availH / rows, 56)));
    const boardW = cols * cell;
    const boardH = rows * cell;
    const contentH = hudH + hudGap + framePad * 2 + boardH;
    const hudY = Math.max(margin, Math.floor((height - contentH) / 2));

    this.origin = {
      left: Math.floor((width - boardW) / 2),
      top: hudY + hudH + hudGap + framePad,
      cell,
    };

    // HUD strip: one well per stat, dropping lives on narrow stages.
    const innerW = Math.max(80, Math.min(width - margin * 2, boardW + framePad * 2));
    const wellCount = innerW >= 380 ? 3 : 2;
    const wellGap = 6;
    const wellW = Math.floor((innerW - wellGap * (wellCount - 1)) / wellCount);
    const wellX = Math.floor((width - innerW) / 2);
    this.hudWells = Array.from({ length: wellCount }, (_, index) => ({
      x: wellX + index * (wellW + wellGap),
      y: hudY,
      w: wellW,
      h: hudH,
    }));

    this.hudLabels.forEach((text, index) => {
      const well = this.hudWells[index];
      text.setVisible(Boolean(well));
      if (well) text.setPosition(well.x + 6, well.y + (compact ? 2 : 3));
    });
    this.hudValues.forEach((text, index) => {
      const well = this.hudWells[index];
      text.setVisible(Boolean(well));
      if (!well) return;
      text.setFontSize(hudH >= 34 ? 24 : 16);
      text.setPosition(well.x + 6, well.y + (hudH >= 34 ? 14 : 13));
    });

    this.desktop?.setPosition(0, 0).setSize(width, height);
    this.drawHud();

    if (this.toastText) {
      const boardBottom = this.origin.top + boardH + framePad;
      this.toastText.setPosition(width / 2, Math.min(height - 22, boardBottom + 4));
    }
  }

  private drawHud(): void {
    const g = this.hudGfx;
    if (!g) return;
    g.clear();
    for (const well of this.hudWells) {
      wellRect(g, well.x, well.y, well.w, well.h, COL.paper, {
        light: COL.frameLight,
        dark: COL.frameDark,
        thickness: 2,
      });
      // Corner tick: a tiny navy square keeps the well in the OS family.
      pixelRect(g, well.x + well.w - 8, well.y + well.h - 8, 4, 4, VGA.navy);
    }
  }

  private now(): number {
    return this.time?.now ?? 0;
  }

  private centerOf(point: Point): { x: number; y: number } {
    const { left, top, cell } = this.origin;
    return {
      x: Math.round(left + (point.x + 0.5) * cell),
      y: Math.round(top + (point.y + 0.5) * cell),
    };
  }

  private cellFrom(px: number, py: number): Point | null {
    const { left, top, cell } = this.origin;
    const x = Math.floor((px - left) / cell);
    const y = Math.floor((py - top) / cell);
    if (x < 0 || y < 0 || x >= this.session.maze.cols || y >= this.session.maze.rows) return null;
    return { x, y };
  }

  /* -------------------------------- rendering -------------------------------- */

  private buildStatic(): void {
    const floor = this.floorLayer;
    const wall = this.wallLayer;
    if (!floor || !wall) return;
    const { left, top, cell } = this.origin;
    const { cols, rows, grid } = this.session.maze;
    const boardW = cols * cell;
    const boardH = rows * cell;
    floor.clear();
    wall.clear();

    // Silver application frame with a hard shadow, then the sunken maze well.
    hardShadow(floor, left - 8, top - 8, boardW + 16, boardH + 16, 3);
    bevelRect(floor, left - 8, top - 8, boardW + 16, boardH + 16, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    wellRect(floor, left - 4, top - 4, boardW + 8, boardH + 8, COL.ink, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });

    // Floor: a sunken two-tone checker.
    for (let y = 0; y < rows; y += 1) {
      for (let x = 0; x < cols; x += 1) {
        if (grid[y]?.[x] === 1) continue;
        pixelRect(
          floor,
          left + x * cell,
          top + y * cell,
          cell,
          cell,
          (x + y) % 2 === 0 ? COL.floorA : COL.floorB,
        );
      }
    }

    // Walls: raised stone blocks with a bevel seam and a sparse face dither.
    const bevel = cell >= 20 ? 2 : 1;
    for (let y = 0; y < rows; y += 1) {
      for (let x = 0; x < cols; x += 1) {
        if (grid[y]?.[x] !== 1) continue;
        const px = left + x * cell;
        const py = top + y * cell;
        bevelRect(wall, px, py, cell, cell, {
          fill: COL.wall,
          light: COL.wallLight,
          dark: COL.wallDark,
          thickness: bevel,
        });
        if (cell >= 24) {
          ditherFill(
            wall,
            px + bevel,
            py + bevel,
            cell - bevel * 2,
            cell - bevel * 2,
            COL.wall,
            COL.wallShade,
            DITHER.check25,
            2,
          );
        }
      }
    }
    wall.setAlpha(this.session.cheats.wallhack ? 0.35 : 1);
  }

  private buildDecor(): void {
    const g = this.decorLayer;
    if (!g) return;
    g.clear();
    const { cell } = this.origin;
    const maze = this.session.maze;
    const iconScale = Math.max(1, Math.min(3, Math.floor(cell / 16)));

    // Exit: a checkered goal well, maroon while locked, green once the key is in.
    const door = this.centerOf(maze.exit);
    const open = this.session.keyTaken;
    const inset = Math.max(2, Math.floor(cell * 0.14));
    const x0 = door.x - Math.floor(cell / 2) + inset;
    const y0 = door.y - Math.floor(cell / 2) + inset;
    const size = cell - inset * 2;
    wellRect(g, x0, y0, size, size, COL.ink, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 1,
    });
    ditherFill(
      g,
      x0 + 1,
      y0 + 1,
      size - 2,
      size - 2,
      open ? COL.exitOpen : COL.exitLocked,
      open ? COL.exitOpenLight : COL.exitLockedLight,
      DITHER.check50,
      2,
    );
    if (open) {
      // Up arrow: the way out.
      pixelRect(g, door.x, door.y - 3, 1, 1, COL.paper);
      pixelRect(g, door.x - 1, door.y - 2, 3, 1, COL.paper);
      pixelRect(g, door.x - 2, door.y - 1, 5, 1, COL.paper);
      pixelRect(g, door.x - 3, door.y, 7, 1, COL.paper);
      pixelRect(g, door.x, door.y + 1, 1, 3, COL.paper);
    } else {
      // Keyhole: the door is still locked.
      pixelRect(g, door.x - 1, door.y - 4, 3, 3, COL.ink);
      pixelRect(g, door.x - 2, door.y - 1, 5, 4, COL.ink);
    }

    if (!this.session.keyTaken) {
      const key = this.centerOf(maze.key);
      stampSprite(g, KEY_SPRITE, { "#": COL.key }, key.x, key.y, iconScale);
    }

    for (const gem of this.session.gems) {
      if (gem.taken) continue;
      const center = this.centerOf(gem);
      stampSprite(g, GEM_SPRITE, { "#": COL.gem, o: COL.gemLight }, center.x, center.y, iconScale);
    }
  }

  private buildGhosts(): void {
    const layer = this.ghostLayer;
    if (!layer) return;
    layer.removeAll(true);
    this.ghostNodes.clear();
    this.ghostCells.clear();
    const { cell } = this.origin;
    this.session.ghosts.forEach((ghost, index) => {
      const node = this.createGhostNode(index, cell);
      const center = this.centerOf(ghost);
      node.setPosition(center.x, center.y);
      layer.add(node);
      this.ghostNodes.set(index, node);
      this.ghostCells.set(index, { x: ghost.x, y: ghost.y });
    });
  }

  private createGhostNode(index: number, cell: number): Phaser.GameObjects.Container {
    const color = GHOST_COLORS[index % GHOST_COLORS.length] ?? VGA.red;
    const g = this.add.graphics();
    const scale = Math.max(1, Math.min(4, Math.floor(cell / 10)));
    stampSprite(
      g,
      GHOST_SPRITE,
      { "#": color, o: COL.ghostEye, x: COL.ghostPupil },
      0,
      0,
      scale,
    );
    const node = this.add.container(0, 0, [g]);
    if (this.session.cheats.freezeghosts) node.setAlpha(0.45);
    return node;
  }

  private buildPlayer(): void {
    const layer = this.playerLayer;
    if (!layer) return;
    layer.removeAll(true);
    const { cell } = this.origin;
    const half = Math.floor(cell / 2);

    const shield = this.add.graphics();
    pixelEllipseOutline(shield, 0, 0, half - 1, half - 1, COL.shield, 2);
    shield.setVisible(this.session.cheats.shield);
    this.shieldRing = shield;

    const marker = this.add.graphics();
    const scale = Math.max(1, Math.min(5, Math.floor(cell / 9)));
    stampSprite(
      marker,
      PLAYER_SPRITE,
      { "#": COL.player, o: COL.playerLight, x: COL.playerDark },
      0,
      0,
      scale,
    );
    drawBracket(
      marker,
      -half + 1,
      -half + 1,
      cell - 2,
      cell - 2,
      COL.bracket,
      2,
      Math.max(4, Math.floor(cell * 0.26)),
    );

    this.playerNode = this.add.container(0, 0, [shield, marker]);
    layer.add(this.playerNode);
  }

  private syncPlayer(force = false): void {
    const node = this.playerNode;
    if (!node) return;
    const key = `${this.session.player.x},${this.session.player.y}`;
    if (!force && key === this.lastPlayerCell) return;
    const changed = this.lastPlayerCell !== "";
    this.lastPlayerCell = key;
    const center = this.centerOf(this.session.player);
    if (force) {
      node.setPosition(center.x, center.y);
      return;
    }
    if (changed) {
      this.moves += 1;
      this.updateHud();
    }
    this.tweens.add({
      targets: node,
      x: center.x,
      y: center.y,
      duration: 90,
      ease: steppedEase,
    });
  }

  private syncGhosts(): void {
    for (let index = 0; index < this.session.ghosts.length; index += 1) {
      const ghost = this.session.ghosts[index];
      const node = this.ghostNodes.get(index);
      if (!ghost || !node) continue;
      const previous = this.ghostCells.get(index);
      if (previous && previous.x === ghost.x && previous.y === ghost.y) continue;
      this.ghostCells.set(index, { x: ghost.x, y: ghost.y });
      const center = this.centerOf(ghost);
      this.tweens.add({
        targets: node,
        x: center.x,
        y: center.y,
        duration: Math.max(120, ghost.stepMs - 50),
        ease: steppedEase,
      });
    }
  }

  private syncEntities(): void {
    const key = this.decorKey();
    if (key === this.lastDecorKey) return;
    this.lastDecorKey = key;
    this.buildDecor();
  }

  private decorKey(): string {
    return `${this.session.keyTaken}:${this.session.gemsTaken}`;
  }

  private syncFog(force = false): void {
    const fog = this.fogLayer;
    if (!fog) return;
    const cellKey = `${this.session.player.x},${this.session.player.y},${this.session.cheats.map}`;
    if (!force && cellKey === this.lastFogKey) return;
    this.lastFogKey = cellKey;
    this.drawFog(fog);
  }

  private drawFog(fog: Phaser.GameObjects.Graphics): void {
    const { left, top, cell } = this.origin;
    const { cols, rows } = this.session.maze;
    fog.clear();
    for (let y = 0; y < rows; y += 1) {
      for (let x = 0; x < cols; x += 1) {
        const opacity = this.session.fogOpacity(x, y);
        if (opacity <= 0) continue;
        const px = left + x * cell;
        const py = top + y * cell;
        if (opacity >= 1) {
          pixelRect(fog, px, py, cell, cell, VGA.black);
          continue;
        }
        // Explored but out of sight: a 50% ordered dither, never a blur.
        fog.fillStyle(VGA.black, 1);
        for (let ty = 0; ty < cell; ty += 4) {
          for (let tx = 0; tx < cell; tx += 4) {
            const w1 = Math.min(2, cell - tx);
            const h1 = Math.min(2, cell - ty);
            if (w1 > 0 && h1 > 0) fog.fillRect(px + tx, py + ty, w1, h1);
            const w2 = Math.min(2, cell - tx - 2);
            const h2 = Math.min(2, cell - ty - 2);
            if (w2 > 0 && h2 > 0) fog.fillRect(px + tx + 2, py + ty + 2, w2, h2);
          }
        }
      }
    }
  }

  private syncPath(time: number, force = false): void {
    const graphics = this.pathLayer;
    if (!graphics) return;
    if (time > this.hintUntil) this.hintPath = [];
    const key =
      `${this.session.player.x},${this.session.player.y},${this.session.cheats.path},` +
      `${this.hintPath.length},${this.session.keyTaken},${this.session.over}`;
    if (!force && key === this.lastPathKey) return;
    this.lastPathKey = key;

    graphics.clear();
    if (this.session.over) return;

    // Breadcrumb trail: stepped square dots, bigger every fourth crumb.
    const draw = (path: readonly Point[], color: number, alpha: number): void => {
      if (path.length < 2) return;
      for (let index = 0; index < path.length; index += 1) {
        const point = path[index];
        if (!point) continue;
        const center = this.centerOf(point);
        const step = index % 4;
        const size = step === 0 ? 4 : step === 2 ? 3 : 2;
        graphics.fillStyle(color, alpha);
        graphics.fillRect(
          Math.round(center.x - size / 2),
          Math.round(center.y - size / 2),
          size,
          size,
        );
      }
    };

    if (this.session.cheats.path) {
      draw(this.session.hintPath(), COL.pathCheat, 0.55);
      if (!this.session.keyTaken) {
        draw(
          shortestPath(this.session.maze.grid, this.session.maze.key, this.session.maze.exit) ?? [],
          COL.key,
          0.5,
        );
      }
    }
    if (this.hintPath.length > 1) draw(this.hintPath, COL.pathHint, 0.9);
  }

  private syncTimer(): void {
    const second = Math.ceil(this.session.timeLeft);
    if (second === this.lastSecond) return;
    this.lastSecond = second;
    this.updateHud();
  }

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip("level", levelLabel(session.levelIndex));
    this.shell.setChip("score", String(session.score));
    this.shell.setChip("best", String(session.best));
    this.shell.setChip("time", formatTime(session.timeSec));
    this.shell.setChip("lives", String(session.lives));
    this.shell.setChip("gems", `${session.gemsTaken}/${session.gemsTotal}`);
    this.shell.setChip("key", session.keyTaken ? "GOT" : "NO");

    this.hudValues[0]?.setText(String(this.moves));
    this.hudValues[1]?.setText(formatTime(session.timeSec));
    this.hudValues[2]
      ?.setText(String(session.lives))
      .setColor(hex(session.lives <= 1 ? VGA.red : COL.ink));
  }

  private showToast(message: string, tone: ToastTone = "info"): void {
    const text = this.toastText;
    if (!text) return;
    text.setText(message).setColor(hex(TOAST_COLORS[tone]));
    text.setAlpha(1);
    this.toastTween?.stop();
    this.toastTween = this.tweens.add({
      targets: text,
      alpha: 0,
      delay: 1500,
      duration: 400,
      ease: steppedEase,
    });
  }

  private handleWin(result: WinResult): void {
    this.updateHud();
    const title = result.cheated
      ? "Solved with cheat"
      : result.campaignComplete
        ? "Campaign complete!"
        : "Level complete";
    const suffix = result.cheated
      ? " Cheat run - progress was not saved."
      : result.best
        ? " New best score!"
        : "";
    const endlessNote =
      result.level >= CAMPAIGN_LEVELS ? " Endless mode continues from level 101." : "";
    this.shell.showDialog("result", {
      title,
      body:
        `Level ${result.level} · gems ${result.gems}/${result.gemsTotal} · ` +
        `clear +${result.clearBonus} · time +${result.timeBonus} · lives +${result.lifeBonus} · ` +
        `total ${result.score}.${endlessNote}${suffix}`,
      actions: [
        { label: "Replay", onClick: () => this.restartLevel() },
        { label: "Next level", variant: "primary", onClick: () => this.nextLevel() },
      ],
    });
  }

  private handleLose(result: LoseResult): void {
    this.updateHud();
    const reason = result.reason === "time" ? "The clock ran out." : "The ghosts caught you.";
    const suffix = result.cheated
      ? " Cheat run - best score was not recorded."
      : result.newBest
        ? " New best score!"
        : "";
    this.shell.showDialog("result", {
      title: "Game over",
      body: `Level ${result.level} · score ${result.score} · best ${result.best}. ${reason}${suffix}`,
      actions: [
        { label: "New run", onClick: () => this.newRun() },
        { label: "Retry level", variant: "primary", onClick: () => this.restartLevel() },
      ],
    });
  }
}

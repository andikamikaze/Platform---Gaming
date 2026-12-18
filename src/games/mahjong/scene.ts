/*
 * Phaser view for Mahjong Solitaire. Rules, dealing and campaign state live
 * in logic.ts/session.ts; this file draws the OS 9x table - a silver window on
 * a dithered teal desktop, sunken HUD wells, a green felt well and ivory
 * beveled tiles with stamped VGA suit marks - and turns pointer, keyboard and
 * pad input into session actions.
 */
import Phaser from "phaser";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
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
import type { GameShell } from "../../shell/GameShell";
import {
  allPairs,
  freeIndexes,
  type MahjongPosition,
  type MahjongTile,
  symbolKind,
  symbolNumber,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { MahjongSession, formatTime, levelLabel, type PickOutcome, type WinResult } from "./session";

const TILE_W = 46;
const TILE_H = 56;
const HALF_W = 23;
const HALF_H = 28;
const LAYER_X = 5;
const LAYER_Y = 6;

const DESKTOP_KEY = "mahjong-desktop";
const TITLE_H = 22;
const WELL_LABELS = ["TILES", "TIME", "SHUFFLE"] as const;

/* OS 9x chrome plus the mahjong table roles. */
const COL = {
  desktop: VGA.teal,
  desktopDeep: MIX.deepTeal,
  frame: VGA.silver,
  frameLight: VGA.white,
  frameDark: MIX.inkMuted,
  silverLight: MIX.silverLight,
  paper: VGA.white,
  ink: VGA.black,
  muted: MIX.inkMuted,
  title: VGA.navy,
  titleDeep: MIX.deepNavy,
  titleInk: VGA.white,
  felt: VGA.green,
  feltDeep: MIX.deepGreen,
  ivory: VGA.white,
  ivoryShade: MIX.silverLight,
  tileEdge: VGA.gray,
  tileDim: VGA.silver,
  tileDimLight: MIX.silverLight,
  select: VGA.yellow,
  hint: VGA.lime,
  reveal: VGA.green,
  cursor: VGA.navy,
  dot: VGA.navy,
  bamboo: VGA.green,
} as const;

/* Chunky stamped marks: a 3x5 digit, a dot pip and a bamboo stalk. */
const DIGITS: Readonly<Record<number, readonly string[]>> = {
  1: ["..#", ".##", "..#", "..#", "###"],
  2: ["###", "..#", "###", "#..", "###"],
  3: ["###", "..#", "###", "..#", "###"],
  4: ["#.#", "#.#", "###", "..#", "..#"],
  5: ["###", "#..", "###", "..#", "###"],
  6: ["###", "#..", "###", "#.#", "###"],
  7: ["###", "..#", "..#", "..#", "..#"],
  8: ["###", "#.#", "###", "#.#", "###"],
  9: ["###", "#.#", "###", "..#", "###"],
};

const DOT_PIP = [".#.", "###", ".#."] as const;
const DOT_SINGLE = [".###.", "#...#", "#...#", "#...#", ".###."] as const;
const BAMBOO_PIP = [".#.", ".#.", "###", ".#.", "###", ".#."] as const;

const TITLE_ICON = [
  ".#####.",
  "#.....#",
  "#..Y..#",
  "#.YYY.#",
  "#..Y..#",
  "#.....#",
  ".#####.",
] as const;

type Pip = readonly [number, number];

const DOT_PIPS: Readonly<Record<number, readonly Pip[]>> = {
  1: [[23, 28]],
  2: [[23, 15], [23, 41]],
  3: [[13, 15], [23, 28], [33, 41]],
  4: [[13, 15], [33, 15], [13, 41], [33, 41]],
  5: [[13, 15], [33, 15], [23, 28], [13, 41], [33, 41]],
  6: [[13, 15], [33, 15], [13, 28], [33, 28], [13, 41], [33, 41]],
  7: [[13, 15], [33, 15], [13, 28], [23, 28], [33, 28], [13, 41], [33, 41]],
  8: [[13, 11], [33, 11], [13, 22], [33, 22], [13, 34], [33, 34], [13, 45], [33, 45]],
  9: [[13, 15], [23, 15], [33, 15], [13, 28], [23, 28], [33, 28], [13, 41], [23, 41], [33, 41]],
};

const BAMBOO_PIPS: Readonly<Record<number, readonly Pip[]>> = {
  1: [[23, 28]],
  2: [[23, 15], [23, 41]],
  3: [[23, 15], [13, 41], [33, 41]],
  4: [[13, 15], [33, 15], [13, 41], [33, 41]],
  5: [[13, 15], [33, 15], [23, 28], [13, 41], [33, 41]],
  6: [[13, 15], [23, 15], [33, 15], [13, 41], [23, 41], [33, 41]],
  7: [[23, 12], [13, 28], [23, 28], [33, 28], [13, 44], [23, 44], [33, 44]],
  8: [[13, 11], [33, 11], [13, 23], [33, 23], [13, 35], [33, 35], [13, 47], [33, 47]],
  9: [[13, 15], [23, 15], [33, 15], [13, 28], [23, 28], [33, 28], [13, 41], [23, 41], [33, 41]],
};

interface TileFlags {
  free: boolean;
  selected: boolean;
  hint: boolean;
  reveal: boolean;
  cursor: boolean;
  matched: boolean;
}

interface TileNode {
  root: Phaser.GameObjects.Container;
  fx: Phaser.GameObjects.Container;
  graphics: Phaser.GameObjects.Graphics;
}

interface BoardTransform {
  scale: number;
  offsetX: number;
  offsetY: number;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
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
  hudY: number;
  hudH: number;
  wells: WellBox[];
  tableX: number;
  tableY: number;
  tableW: number;
  tableH: number;
}

function defaultMetrics(): Metrics {
  return {
    width: 800,
    height: 600,
    winX: 0,
    winY: 0,
    winW: 800,
    winH: 600,
    titleX: 4,
    titleY: 4,
    titleW: 792,
    hudY: 34,
    hudH: 46,
    wells: [],
    tableX: 8,
    tableY: 90,
    tableW: 784,
    tableH: 500,
  };
}

/** Four-frame stepped ease; no curves, just discrete pixel-era steps. */
function steppedEase(t: number): number {
  return Math.floor(t * 4) / 4;
}

/** Pulls the classic pip grid in and down so the rank stamp owns the corner. */
function pipPoint(x: number, y: number): [number, number] {
  return [Math.round(23 + (x - 23) * 0.8), Math.round(28 + (y - 28) * 0.8 + 4)];
}

export interface MahjongSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class MahjongScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: MahjongSceneHooks;
  private readonly session: MahjongSession;

  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private chrome: Phaser.GameObjects.Graphics | null = null;
  private boardLayer: Phaser.GameObjects.Container | null = null;
  private titleText: Phaser.GameObjects.Text | null = null;
  private titleMeta: Phaser.GameObjects.Text | null = null;
  private readonly wellLabels: Phaser.GameObjects.Text[] = [];
  private readonly wellValues: Phaser.GameObjects.Text[] = [];
  private readonly tileNodes = new Map<string, TileNode>();
  private metrics: Metrics = defaultMetrics();
  private transform: BoardTransform = {
    scale: 1,
    offsetX: 0,
    offsetY: 0,
    minX: 0,
    minY: 0,
    maxX: TILE_W,
    maxY: TILE_H,
  };

  private cursorId: string | null = null;
  private hintIds: string[] = [];
  private hintTimer: Phaser.Time.TimerEvent | null = null;
  private hintTweens: Phaser.Tweens.Tween[] = [];
  private toastText: Phaser.GameObjects.Text | null = null;
  private toastTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, hooks: MahjongSceneHooks) {
    super("mahjong");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new MahjongSession({
      onHud: () => this.updateHud(),
      onWin: (result) => this.handleWin(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(COL.desktop);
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
    this.boardLayer = this.add.container(0, 0).setDepth(1);

    this.titleText = this.add
      .text(0, 0, "MAHJONG.EXE", pixelTextStyle(12, hex(COL.titleInk), { bold: true }))
      .setOrigin(0, 0.5);
    this.titleMeta = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.titleInk)))
      .setOrigin(1, 0.5);

    for (const label of WELL_LABELS) {
      this.wellLabels.push(
        this.add
          .text(0, 0, label, pixelTextStyle(12, hex(COL.muted), { bold: true }))
          .setOrigin(0, 0)
          .setVisible(false),
      );
      this.wellValues.push(
        this.add
          .text(0, 0, "", pixelTextStyle(24, hex(COL.ink), { family: "display" }))
          .setOrigin(0, 0)
          .setVisible(false),
      );
    }

    this.toastText = this.add
      .text(0, 0, "", {
        ...pixelTextStyle(12, hex(VGA.white), { bold: true }),
        backgroundColor: hex(COL.title),
        padding: { left: 10, right: 10, top: 5, bottom: 5 },
        align: "center",
      })
      .setOrigin(0.5)
      .setDepth(20)
      .setVisible(false);

    this.rebuildBoard();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.toastTimer?.remove(false);
      this.hintTimer?.remove(false);
      this.input.keyboard?.removeAllListeners();
    });
    this.updateHud();
  }

  update(): void {
    this.session.pause(this.shell.isPaused() || this.shell.isDialogOpen());
    this.session.tick();

    for (const direction of ["up", "down", "left", "right"] as const) {
      if (this.shell.consumePress(0, direction)) this.moveCursor(direction);
    }
    if (this.shell.consumePress(0, "act")) this.pickCursor();
    if (this.shell.consumePress(0, "hint")) this.hintCheat();
    if (this.shell.consumePress(0, "shuffle")) this.shuffleCheat();
  }

  /* ------------------------------ public actions ----------------------------- */

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.session.restart();
    this.rebuildBoard();
    this.updateHud();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.session.next();
    this.rebuildBoard();
    this.updateHud();
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.session.newGame();
    this.rebuildBoard();
    this.updateHud();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.shell.hideDialog("result");
    this.session.cheatJump(Math.max(1, Math.floor(index)));
    this.rebuildBoard();
    this.updateHud();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    return {
      level: session.levelIndex,
      hint: "Jumps are practice runs: no progress or bests are saved.",
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
  }

  setPaused(paused: boolean): void {
    this.session.pause(paused);
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  hintCheat(): void {
    if (this.isFrozen()) return;
    const ids = this.session.hint();
    if (!ids || ids.length === 0) return;
    this.showHint(ids);
  }

  shuffleCheat(): void {
    if (this.isFrozen()) return;
    if (!this.session.shuffle()) return;
    this.rebuildBoard();
  }

  toggleInfiniteCheat(): boolean {
    const on = this.session.toggleInfinite();
    this.updateHud();
    return on;
  }

  toggleRevealCheat(): boolean {
    const on = this.session.toggleReveal();
    this.refreshStates();
    return on;
  }

  sweepCheat(): void {
    if (this.isFrozen()) return;
    if (this.session.sweep()) this.rebuildBoard();
  }

  get infiniteEnabled(): boolean {
    return this.session.cheats.infinite;
  }

  get revealEnabled(): boolean {
    return this.session.cheats.reveal;
  }

  /* -------------------------------- lifecycle -------------------------------- */

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.session.over;
  }

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    keyboard?.on("keydown-UP", () => this.moveCursor("up"));
    keyboard?.on("keydown-DOWN", () => this.moveCursor("down"));
    keyboard?.on("keydown-LEFT", () => this.moveCursor("left"));
    keyboard?.on("keydown-RIGHT", () => this.moveCursor("right"));
    keyboard?.on("keydown-ENTER", () => this.pickCursor());
    keyboard?.on("keydown-SPACE", (event: KeyboardEvent) => {
      event.preventDefault();
      this.pickCursor();
    });
    keyboard?.on("keydown-H", () => this.toggleHelp());
    keyboard?.on("keydown-C", () => this.toggleCheats());
    keyboard?.on("keydown-I", () => this.hintCheat());
    keyboard?.on("keydown-S", () => this.shuffleCheat());
    keyboard?.on("keydown-R", () => {
      if (!this.isFrozen()) this.restartLevel();
    });
    keyboard?.on("keydown-N", () => {
      if (this.session.over) this.nextLevel();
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

  /* --------------------------------- layout ---------------------------------- */

  private baseTopLeft(position: MahjongPosition): { x: number; y: number } {
    return {
      x: position.col * HALF_W - position.layer * LAYER_X,
      y: position.row * HALF_H - position.layer * LAYER_Y,
    };
  }

  private computeMetrics(): void {
    const width = this.scale.width;
    const height = this.scale.height;
    const margin = Math.max(6, Math.min(14, Math.round(Math.min(width, height) * 0.02)));
    const winX = margin;
    const winY = margin;
    const winW = Math.max(240, width - margin * 2);
    const winH = Math.max(200, height - margin * 2);

    const titleX = winX + 4;
    const titleY = winY + 4;
    const titleW = winW - 8;

    const innerX = winX + 8;
    const innerW = winW - 16;
    const compact = winH < 380;
    const hudH = compact ? 36 : 46;
    const hudY = titleY + TITLE_H + 8;
    const gap = 6;

    const tableX = innerX;
    const tableY = hudY + hudH + gap;
    const tableW = innerW;
    const tableH = Math.max(80, winY + winH - 8 - tableY);

    const wellGap = 6;
    const wellW = Math.max(40, Math.floor((innerW - wellGap * 2) / 3));
    const wells: WellBox[] = [];
    for (let index = 0; index < 3; index += 1) {
      wells.push({ x: innerX + index * (wellW + wellGap), y: hudY, w: wellW, h: hudH });
    }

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
      hudY,
      hudH,
      wells,
      tableX,
      tableY,
      tableW,
      tableH,
    };
  }

  private computeTransform(): void {
    const m = this.metrics;
    const positions = [...this.session.level.layout, ...this.session.tiles];
    let minX = Number.POSITIVE_INFINITY;
    let minY = Number.POSITIVE_INFINITY;
    let maxX = Number.NEGATIVE_INFINITY;
    let maxY = Number.NEGATIVE_INFINITY;
    for (const position of positions) {
      const topLeft = this.baseTopLeft(position);
      minX = Math.min(minX, topLeft.x);
      minY = Math.min(minY, topLeft.y);
      maxX = Math.max(maxX, topLeft.x + TILE_W);
      maxY = Math.max(maxY, topLeft.y + TILE_H);
    }
    if (!Number.isFinite(minX) || !Number.isFinite(minY)) {
      minX = 0;
      minY = 0;
      maxX = TILE_W;
      maxY = TILE_H;
    }
    const spanX = Math.max(1, maxX - minX);
    const spanY = Math.max(1, maxY - minY);
    const availW = Math.max(80, m.tableW - 24);
    const availH = Math.max(80, m.tableH - 24);
    const scale = Math.max(0.2, Math.min(availW / spanX, availH / spanY, 2.4));
    this.transform = {
      scale,
      offsetX: m.tableX + (m.tableW - spanX * scale) / 2 - minX * scale,
      offsetY: m.tableY + (m.tableH - spanY * scale) / 2 - minY * scale,
      minX,
      minY,
      maxX,
      maxY,
    };
  }

  private layout(): void {
    this.computeMetrics();
    this.computeTransform();
    this.paintBoard();
    const { scale, offsetX, offsetY } = this.transform;
    for (const [id, node] of this.tileNodes) {
      const tile = this.session.tiles.find((entry) => entry.id === id);
      if (!tile) continue;
      const topLeft = this.baseTopLeft(tile);
      node.root.setPosition(
        Math.round(topLeft.x * scale + offsetX),
        Math.round(topLeft.y * scale + offsetY),
      );
      node.root.setScale(scale);
    }
  }

  private paintBoard(): void {
    this.drawChrome();
    this.positionText();
    this.positionToast();
  }

  /* --------------------------------- board ---------------------------------- */

  private rebuildBoard(): void {
    this.clearHint();
    for (const node of this.tileNodes.values()) node.root.destroy(true);
    this.tileNodes.clear();
    this.computeMetrics();
    this.computeTransform();

    const ordered = [...this.session.tiles].sort(
      (a, b) => a.layer - b.layer || a.row - b.row || a.col - b.col,
    );
    for (const tile of ordered) this.createTile(tile);
    this.refreshStates();
    this.paintBoard();
  }

  private createTile(tile: MahjongTile): void {
    const graphics = this.add.graphics();
    const fx = this.add.container(0, 0, [graphics]);
    const root = this.add.container(0, 0, [fx]);

    const { scale, offsetX, offsetY } = this.transform;
    const topLeft = this.baseTopLeft(tile);
    root.setPosition(
      Math.round(topLeft.x * scale + offsetX),
      Math.round(topLeft.y * scale + offsetY),
    );
    root.setScale(scale);

    graphics.setInteractive(
      new Phaser.Geom.Rectangle(0, 0, TILE_W, TILE_H),
      Phaser.Geom.Rectangle.Contains,
    );
    graphics.on("pointerdown", () => this.onTileTap(tile.id));

    this.boardLayer?.add(root);
    this.tileNodes.set(tile.id, { root, fx, graphics });
  }

  private drawTile(
    graphics: Phaser.GameObjects.Graphics,
    tile: MahjongTile,
    flags: TileFlags,
  ): void {
    graphics.clear();
    const dim = !flags.free && !flags.matched;
    const face = dim ? COL.tileDim : COL.ivory;
    const light = dim ? COL.tileDimLight : COL.frameLight;
    const dark = dim ? VGA.gray : COL.tileEdge;
    const ink = dim ? COL.muted : COL.ink;
    const dotInk = dim ? VGA.gray : COL.dot;
    const bambooInk = dim ? VGA.gray : COL.bamboo;

    // Hard offset shadow: depth without blur.
    pixelRect(graphics, 2, 3, TILE_W, TILE_H, COL.feltDeep);

    bevelRect(graphics, 0, 0, TILE_W, TILE_H, { fill: face, light, dark, thickness: 2 });

    // Recessed face keyline.
    const keyline = dim ? VGA.gray : COL.ivoryShade;
    pixelRect(graphics, 3, 3, TILE_W - 6, 1, keyline);
    pixelRect(graphics, 3, 3, 1, TILE_H - 6, keyline);
    pixelRect(graphics, 3, TILE_H - 4, TILE_W - 6, 1, keyline);
    pixelRect(graphics, TILE_W - 4, 3, 1, TILE_H - 6, keyline);

    const number = symbolNumber(tile.sym);
    const dot = symbolKind(tile.sym) === "dot";

    const rank = DIGITS[number];
    if (rank) stampSprite(graphics, rank, { "#": ink }, 8, 10, 2);

    if (dot) {
      for (const [x, y] of DOT_PIPS[number] ?? []) {
        const [px, py] = pipPoint(x, y);
        stampSprite(graphics, number === 1 ? DOT_SINGLE : DOT_PIP, { "#": dotInk }, px, py, 2);
      }
    } else {
      const pipScale = number === 1 ? 3 : 2;
      for (const [x, y] of BAMBOO_PIPS[number] ?? []) {
        const [px, py] = pipPoint(x, y);
        stampSprite(graphics, BAMBOO_PIP, { "#": bambooInk }, px, py, pipScale);
      }
    }

    if (flags.reveal) this.drawBrackets(graphics, COL.reveal, 4, 1);
    if (flags.hint) this.drawBrackets(graphics, COL.hint, 2, 2);
    if (flags.matched) this.drawBrackets(graphics, COL.hint, 1, 2);
    if (flags.selected) this.drawBrackets(graphics, COL.select, 1, 2);
    if (flags.cursor && !flags.selected) this.drawFocusRing(graphics, COL.cursor);
  }

  private drawBrackets(
    graphics: Phaser.GameObjects.Graphics,
    color: number,
    inset = 2,
    thickness = 2,
  ): void {
    const t = Math.max(1, thickness);
    const len = 8;
    const x0 = inset;
    const y0 = inset;
    const x1 = TILE_W - inset - t;
    const y1 = TILE_H - inset - t;
    pixelRect(graphics, x0, y0, len, t, color);
    pixelRect(graphics, x0, y0, t, len, color);
    pixelRect(graphics, x1 - len + t, y0, len, t, color);
    pixelRect(graphics, x1, y0, t, len, color);
    pixelRect(graphics, x0, y1, len, t, color);
    pixelRect(graphics, x0, y1 - len + t, t, len, color);
    pixelRect(graphics, x1 - len + t, y1, len, t, color);
    pixelRect(graphics, x1, y1 - len + t, t, len, color);
  }

  /** Dotted focus ring for the keyboard cursor, in the OS 9x selection style. */
  private drawFocusRing(graphics: Phaser.GameObjects.Graphics, color: number): void {
    const inset = 4;
    const step = 4;
    for (let x = inset; x < TILE_W - inset; x += step) {
      pixelRect(graphics, x, inset, 2, 1, color);
      pixelRect(graphics, x, TILE_H - inset - 1, 2, 1, color);
    }
    for (let y = inset; y < TILE_H - inset; y += step) {
      pixelRect(graphics, inset, y, 1, 2, color);
      pixelRect(graphics, TILE_W - inset - 1, y, 1, 2, color);
    }
  }

  private refreshStates(): void {
    const free = new Set(freeIndexes(this.session.tiles));
    if (
      this.cursorId === null ||
      !this.session.tiles.some((tile, index) => tile.id === this.cursorId && free.has(index))
    ) {
      const first = [...free][0];
      this.cursorId = first === undefined ? null : (this.session.tiles[first]?.id ?? null);
    }

    const reveal = new Set<number>();
    if (this.session.cheats.reveal) {
      for (const [a, b] of allPairs(this.session.tiles)) {
        reveal.add(a);
        reveal.add(b);
      }
    }
    const selectedIndex =
      this.session.selectedId === null
        ? -1
        : this.session.tiles.findIndex((tile) => tile.id === this.session.selectedId);

    this.session.tiles.forEach((tile, index) => {
      const node = this.tileNodes.get(tile.id);
      if (!node) return;
      const isFree = free.has(index);
      const flags: TileFlags = {
        free: isFree,
        selected: index === selectedIndex,
        hint: this.hintIds.includes(tile.id),
        reveal: reveal.has(index) && index !== selectedIndex,
        cursor: this.cursorId === tile.id && isFree && index !== selectedIndex,
        matched: false,
      };
      this.drawTile(node.graphics, tile, flags);
      node.fx.setY(flags.selected ? -3 : 0);
      node.root.setAlpha(1);
    });
  }

  /* ---------------------------------- input ---------------------------------- */

  private onTileTap(id: string): void {
    if (this.isFrozen()) return;
    this.cursorId = id;
    const before = new Map(this.session.tiles.map((tile) => [tile.id, tile] as const));
    const outcome = this.session.pick(id);
    this.applyOutcome(outcome, before);
  }

  private applyOutcome(outcome: PickOutcome, before: ReadonlyMap<string, MahjongTile>): void {
    switch (outcome.type) {
      case "match": {
        for (const id of outcome.ids) {
          const tile = before.get(id);
          if (tile) this.spawnGhost(tile);
        }
        this.rebuildBoard();
        if (outcome.repacked) this.toast("Remaining tiles were repacked.");
        else if (outcome.rescued) this.toast("No pairs left - the board was reshuffled.");
        break;
      }
      case "miss":
        this.shakeIds(outcome.ids);
        this.refreshStates();
        break;
      case "blocked":
        this.shakeIds([outcome.id]);
        break;
      case "select":
      case "deselect":
        this.refreshStates();
        break;
      default:
        break;
    }
  }

  private spawnGhost(tile: MahjongTile): void {
    const node = this.tileNodes.get(tile.id);
    if (!node) return;
    const graphics = this.add.graphics();
    this.drawTile(graphics, tile, {
      free: true,
      selected: false,
      hint: false,
      reveal: false,
      cursor: false,
      matched: true,
    });
    const fx = this.add.container(0, 0, [graphics]);
    const root = this.add.container(node.root.x, node.root.y, [fx]);
    root.setScale(node.root.scaleX);
    this.boardLayer?.add(root);
    this.tweens.add({
      targets: fx,
      alpha: 0,
      y: -10,
      duration: 320,
      ease: steppedEase,
      onComplete: () => root.destroy(true),
    });
  }

  private shakeIds(ids: readonly string[]): void {
    for (const id of ids) {
      const node = this.tileNodes.get(id);
      if (!node) continue;
      this.tweens.killTweensOf(node.fx);
      node.fx.setX(0);
      this.tweens.add({
        targets: node.fx,
        x: -3,
        duration: 60,
        yoyo: true,
        repeat: 3,
        ease: steppedEase,
        onComplete: () => node.fx.setX(0),
      });
    }
  }

  private moveCursor(direction: "up" | "down" | "left" | "right"): void {
    if (this.isFrozen() || this.session.tiles.length === 0) return;
    const free = freeIndexes(this.session.tiles);
    if (free.length === 0) return;

    const cursorIndex = this.session.tiles.findIndex((tile) => tile.id === this.cursorId);
    const first = free[0];
    if (cursorIndex < 0 || !free.includes(cursorIndex)) {
      this.cursorId = first === undefined ? null : (this.session.tiles[first]?.id ?? null);
      this.refreshStates();
      return;
    }

    const center = (tile: MahjongTile): { x: number; y: number } => {
      const topLeft = this.baseTopLeft(tile);
      return { x: topLeft.x + TILE_W / 2, y: topLeft.y + TILE_H / 2 };
    };
    const current = this.session.tiles[cursorIndex];
    if (!current) return;
    const origin = center(current);

    let best = -1;
    let bestScore = Number.POSITIVE_INFINITY;
    for (const index of free) {
      if (index === cursorIndex) continue;
      const tile = this.session.tiles[index];
      if (!tile) continue;
      const point = center(tile);
      const dx = point.x - origin.x;
      const dy = point.y - origin.y;
      let along: number;
      let perpendicular: number;
      if (direction === "left") {
        along = -dx;
        perpendicular = Math.abs(dy);
      } else if (direction === "right") {
        along = dx;
        perpendicular = Math.abs(dy);
      } else if (direction === "up") {
        along = -dy;
        perpendicular = Math.abs(dx);
      } else {
        along = dy;
        perpendicular = Math.abs(dx);
      }
      if (along <= 4) continue;
      const score = along + 2 * perpendicular;
      if (score < bestScore) {
        bestScore = score;
        best = index;
      }
    }
    if (best >= 0) {
      this.cursorId = this.session.tiles[best]?.id ?? this.cursorId;
      this.refreshStates();
    }
  }

  private pickCursor(): void {
    if (this.isFrozen() || this.cursorId === null) return;
    this.onTileTap(this.cursorId);
  }

  /* --------------------------------- effects --------------------------------- */

  private showHint(ids: string[]): void {
    this.clearHint();
    this.hintIds = ids;
    this.refreshStates();
    for (const id of ids) {
      const node = this.tileNodes.get(id);
      if (!node) continue;
      this.hintTweens.push(
        this.tweens.add({
          targets: node.fx,
          alpha: 0.45,
          duration: 220,
          yoyo: true,
          repeat: 3,
          ease: steppedEase,
          onComplete: () => node.fx.setAlpha(1),
        }),
      );
    }
    this.hintTimer = this.time.delayedCall(2100, () => {
      this.clearHint();
      this.refreshStates();
    });
  }

  private clearHint(): void {
    this.hintTimer?.remove(false);
    this.hintTimer = null;
    for (const tween of this.hintTweens) tween.stop();
    this.hintTweens = [];
    for (const node of this.tileNodes.values()) node.fx.setAlpha(1);
    this.hintIds = [];
  }

  private toast(message: string): void {
    const text = this.toastText;
    if (!text || !message) return;
    this.toastTimer?.remove(false);
    text.setText(message).setVisible(true).setAlpha(1);
    this.positionToast();
    this.toastTimer = this.time.delayedCall(2200, () => {
      this.toastTimer = null;
      text.setVisible(false);
    });
  }

  private positionToast(): void {
    const m = this.metrics;
    this.toastText?.setPosition(m.tableX + Math.floor(m.tableW / 2), m.tableY + m.tableH - 16);
  }

  /* ----------------------------------- HUD ----------------------------------- */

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

    // Navy title bar with a stamped tile mark and a groove underneath.
    pixelRect(g, m.titleX, m.titleY, m.titleW, TITLE_H, COL.title);
    pixelRect(g, m.titleX, m.titleY + TITLE_H - 1, m.titleW, 1, COL.titleDeep);
    pixelRect(g, m.titleX, m.titleY + TITLE_H, m.titleW, 1, COL.frameDark);
    pixelRect(g, m.titleX, m.titleY + TITLE_H + 1, m.titleW, 1, COL.frameLight);
    stampSprite(
      g,
      TITLE_ICON,
      { "#": COL.titleInk, Y: VGA.yellow },
      m.titleX + 10,
      m.titleY + Math.floor(TITLE_H / 2),
      1,
    );

    // HUD wells: tiles left, timer and shuffles.
    for (const well of m.wells) {
      wellRect(g, well.x, well.y, well.w, well.h, COL.paper, {
        light: COL.frameLight,
        dark: COL.frameDark,
        thickness: 2,
      });
    }

    // The table: raised silver lip around a sunken green felt well.
    bevelRect(g, m.tableX - 4, m.tableY - 4, m.tableW + 8, m.tableH + 8, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    wellRect(g, m.tableX, m.tableY, m.tableW, m.tableH, COL.felt, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });

    // Dithered felt shading: four border bands instead of a gradient.
    const band = 10;
    ditherFill(g, m.tableX + 2, m.tableY + 2, m.tableW - 4, band, COL.felt, COL.feltDeep, DITHER.check25, 4);
    ditherFill(
      g,
      m.tableX + 2,
      m.tableY + m.tableH - band - 2,
      m.tableW - 4,
      band,
      COL.felt,
      COL.feltDeep,
      DITHER.check25,
      4,
    );
    ditherFill(
      g,
      m.tableX + 2,
      m.tableY + band + 2,
      band,
      m.tableH - band * 2 - 4,
      COL.felt,
      COL.feltDeep,
      DITHER.check25,
      4,
    );
    ditherFill(
      g,
      m.tableX + m.tableW - band - 2,
      m.tableY + band + 2,
      band,
      m.tableH - band * 2 - 4,
      COL.felt,
      COL.feltDeep,
      DITHER.check25,
      4,
    );
  }

  private positionText(): void {
    const m = this.metrics;
    this.titleText?.setPosition(m.titleX + 18, m.titleY + Math.floor(TITLE_H / 2));
    const meta = this.titleMeta;
    if (meta) {
      meta.setPosition(m.titleX + m.titleW - 6, m.titleY + Math.floor(TITLE_H / 2));
      meta.setVisible(m.titleW >= 420);
    }
    this.wellLabels.forEach((text, index) => {
      const well = m.wells[index];
      text.setVisible(Boolean(well));
      if (!well) return;
      text.setText(index === 2 && well.w < 96 ? "SHUF" : (WELL_LABELS[index] ?? ""));
      text.setPosition(well.x + 6, well.y + (m.hudH >= 40 ? 5 : 4));
    });
    this.wellValues.forEach((text, index) => {
      const well = m.wells[index];
      text.setVisible(Boolean(well));
      if (!well) return;
      text.setFontSize(m.hudH >= 40 ? 24 : 16);
      text.setPosition(well.x + 6, well.y + (m.hudH >= 40 ? 17 : 14));
    });
  }

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip("level", levelLabel(session.levelIndex));
    this.shell.setChip("tiles", String(session.tiles.length));
    this.shell.setChip("pairs", String(session.pairs));
    this.shell.setChip("score", String(session.score));
    this.shell.setChip("best", String(session.best));
    this.shell.setChip("moves", String(session.moves));
    this.shell.setChip("time", formatTime(session.timeSec));
    this.shell.setChip("hints", session.cheats.infinite ? "\u221e" : String(session.hintsLeft));
    this.shell.setChip("shuffles", session.cheats.infinite ? "\u221e" : String(session.shufflesLeft));

    this.wellValues[0]?.setText(String(session.tiles.length));
    this.wellValues[1]?.setText(formatTime(session.timeSec));
    this.wellValues[2]?.setText(session.cheats.infinite ? "\u221e" : String(session.shufflesLeft));
    this.titleMeta?.setText(`LV ${session.levelIndex} \u00b7 ${session.level.name.toUpperCase()}`);
  }

  private handleWin(result: WinResult): void {
    this.updateHud();
    const level = result.level;
    this.time.delayedCall(420, () => {
      if (!this.session.over || this.session.levelIndex !== level) return;
      const title = result.won
        ? result.cheated
          ? "Board cleared with cheats"
          : result.best
            ? "New best!"
            : "Board cleared!"
        : "No moves left";
      const cheatNote = result.cheated ? " Cheat run - progress was not saved." : "";
      const campaignNote =
        result.won && level === CAMPAIGN_LEVELS ? " Campaign complete - endless levels unlocked!" : "";
      this.shell.showDialog("result", {
        title,
        body:
          `Level ${level} \u00b7 ${result.name} \u00b7 score ${result.score} \u00b7 best ${this.session.best} \u00b7 ` +
          `${result.moves} moves \u00b7 ${formatTime(result.timeSec)}.${cheatNote}${campaignNote}`,
        actions: result.won
          ? [
              { label: "Replay", onClick: () => this.restartLevel() },
              { label: "Next level", variant: "primary", onClick: () => this.nextLevel() },
            ]
          : [{ label: "Try again", variant: "primary", onClick: () => this.restartLevel() }],
      });
    });
  }
}

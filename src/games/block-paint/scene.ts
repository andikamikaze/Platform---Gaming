/*
 * Phaser view for Block Paint. All rules live in logic.ts/session.ts; this
 * file draws the paint-by-number board and turns pointer, keyboard and pad
 * input into slides.
 *
 * OS 9x skin: a silver application window on a dithered teal desktop, the
 * grid in a sunken paper well, painted cells as solid VGA blocks with a 1px
 * shade edge, and a strip of beveled palette keys with remaining counts (the
 * active colour is bracketed in yellow). Win celebration is stepped confetti.
 */
import Phaser from "phaser";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  ditherFill,
  fillPolygon,
  hardShadow,
  hex,
  patternTexture,
  pixelEllipse,
  pixelRect,
  pixelTextStyle,
  snapToPalette,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import type { GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import { type Direction, type RouteStep } from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { BlockPaintSession, type WinResult } from "./session";

const C = cartridge("block-paint");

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
  accent: C.accent,
  reward: C.reward,
  ok: VGA.green,
  okLight: VGA.lime,
  bad: VGA.maroon,
  badLight: C.danger,
  yellow: VGA.yellow,
  silverLight: MIX.silverLight,
  gray: VGA.gray,
  wall: MIX.inkMuted,
  wallLight: VGA.gray,
  wallDark: MIX.deepGray,
} as const;

const DESKTOP_KEY = "block-paint-desktop";
const TITLE_H = 22;

/** Paint-by-number colours in palette order; cell numbers are 1-based. */
const PAINT_COLORS = [VGA.red, VGA.yellow, VGA.green, VGA.cyan, VGA.magenta] as const;

/** 3x5 pixel digits for the cell numbers and palette indexes. */
const DIGITS: Record<string, readonly string[]> = {
  "1": [".#.", "##.", ".#.", ".#.", "###"],
  "2": ["###", "..#", "###", "#..", "###"],
  "3": ["###", "..#", "###", "..#", "###"],
  "4": ["#.#", "#.#", "###", "..#", "..#"],
  "5": ["###", "#..", "###", "..#", "###"],
};

/** 12x12 paintbrush mark for the window title bar. */
const BRUSH_ICON: readonly string[] = [
  "..........YY",
  ".........YYY",
  "........YYY.",
  ".......YYY..",
  "......YYY...",
  ".....YYY....",
  "....YYY.....",
  "...YYY......",
  "..WWW.......",
  ".WWWW.......",
  "WWWW........",
  "WWW.........",
];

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
  trayX: number;
  trayY: number;
  trayW: number;
  trayH: number;
  left: number;
  top: number;
  cell: number;
  paletteX: number;
  paletteY: number;
  paletteW: number;
  paletteH: number;
  statusX: number;
  statusY: number;
  statusW: number;
  statusH: number;
}

interface Swatch {
  x: number;
  y: number;
  w: number;
  h: number;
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
    trayX: 0,
    trayY: 0,
    trayW: 800,
    trayH: 400,
    left: 0,
    top: 0,
    cell: 48,
    paletteX: 0,
    paletteY: 0,
    paletteW: 800,
    paletteH: 52,
    statusX: 0,
    statusY: 0,
    statusW: 800,
    statusH: 22,
  };
}

export interface BlockPaintSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

/** Seven discrete frames, no easing curve. */
function steppedEase(t: number): number {
  return Math.floor(t * 5) / 5;
}

/** Nearest palette step to a darkened/lightened colour (never an alpha blend). */
function shade(color: number, factor: number): number {
  const channel = (value: number): number => Math.max(0, Math.min(255, Math.round(value * factor)));
  return snapToPalette(
    (channel((color >> 16) & 0xff) << 16) | (channel((color >> 8) & 0xff) << 8) | channel(color & 0xff),
  );
}

/** Corner brackets around a box; the OS 9x way of marking a selection. */
function bracket(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  width: number,
  height: number,
  color: number,
  thickness = 2,
  length = 6,
): void {
  const t = Math.max(1, Math.round(thickness));
  const w = Math.max(t * 2, Math.round(width));
  const h = Math.max(t * 2, Math.round(height));
  const len = Math.max(t + 2, Math.min(Math.round(length), Math.floor(Math.min(w, h) / 2)));
  const x0 = Math.round(x);
  const y0 = Math.round(y);
  const x1 = x0 + w;
  const y1 = y0 + h;
  pixelRect(g, x0, y0, len, t, color);
  pixelRect(g, x0, y0, t, len, color);
  pixelRect(g, x1 - len, y0, len, t, color);
  pixelRect(g, x1 - t, y0, t, len, color);
  pixelRect(g, x0, y1 - t, len, t, color);
  pixelRect(g, x0, y1 - len, t, len, color);
  pixelRect(g, x1 - len, y1 - t, len, t, color);
  pixelRect(g, x1 - t, y1 - len, t, len, color);
}

/** Draws a small integer number in the 3x5 pixel font, top-left anchored. */
function stampNumber(
  g: Phaser.GameObjects.Graphics,
  value: number,
  x: number,
  y: number,
  color: number,
  scale = 1,
  shadow?: number,
): void {
  const label = String(Math.max(0, Math.floor(value)));
  const s = Math.max(1, Math.round(scale));
  let cursor = Math.round(x);
  const top = Math.round(y);
  for (const ch of label) {
    const rows = DIGITS[ch];
    if (rows) {
      if (shadow !== undefined) {
        stampSprite(g, rows, { "#": shadow }, Math.round(cursor + 1.5 * s) + 1, Math.round(top + 2.5 * s) + 1, s);
      }
      stampSprite(g, rows, { "#": color }, Math.round(cursor + 1.5 * s), Math.round(top + 2.5 * s), s);
    }
    cursor += 4 * s;
  }
}

export class BlockPaintScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: BlockPaintSceneHooks;
  private readonly session: BlockPaintSession;

  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private chromeGfx: Phaser.GameObjects.Graphics | null = null;
  private boardGfx: Phaser.GameObjects.Graphics | null = null;
  private paintGfx: Phaser.GameObjects.Graphics | null = null;
  private paletteGfx: Phaser.GameObjects.Graphics | null = null;
  private routeGfx: Phaser.GameObjects.Graphics | null = null;
  private routePulse: Phaser.GameObjects.Graphics | null = null;
  private hintGfx: Phaser.GameObjects.Graphics | null = null;
  private puck: Phaser.GameObjects.Container | null = null;
  private puckGfx: Phaser.GameObjects.Graphics | null = null;
  private titleText: Phaser.GameObjects.Text | null = null;
  private titleMeta: Phaser.GameObjects.Text | null = null;
  private statusText: Phaser.GameObjects.Text | null = null;
  private readonly paletteCounts: Phaser.GameObjects.Text[] = [];
  private toastText: Phaser.GameObjects.Text | null = null;

  private routeTween: Phaser.Tweens.Tween | null = null;
  private hintTween: Phaser.Tweens.Tween | null = null;
  private hintTimer: Phaser.Time.TimerEvent | null = null;
  private toastTimer: Phaser.Time.TimerEvent | null = null;

  private metrics: Metrics = defaultMetrics();
  /** Per-cell paint colour index (-1 for walls), and remaining cells per colour. */
  private colorMap: number[] = [];
  private colorKey = "";
  private remaining: number[] = [];
  private routeShown = false;
  private routeSteps: RouteStep[] | null = null;
  private swipeStart: { x: number; y: number } | null = null;
  private swiped = false;

  constructor(shell: GameShell, hooks: BlockPaintSceneHooks) {
    super("block-paint");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new BlockPaintSession({
      onWin: (result) => this.handleWin(result),
      onHud: () => this.updateHud(),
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
      .setDepth(-2);
    this.chromeGfx = this.add.graphics().setDepth(0);
    this.boardGfx = this.add.graphics().setDepth(1);
    this.paintGfx = this.add.graphics().setDepth(2);
    this.paletteGfx = this.add.graphics().setDepth(3);
    this.routeGfx = this.add.graphics().setDepth(4);
    this.routePulse = this.add.graphics().setDepth(5);
    this.hintGfx = this.add.graphics().setDepth(6);

    this.puckGfx = this.add.graphics();
    this.puck = this.add.container(0, 0, [this.puckGfx]).setDepth(7);

    this.titleText = this.add
      .text(0, 0, "BLOCKPAINT.EXE", pixelTextStyle(12, hex(COL.titleInk), { bold: true }))
      .setOrigin(0, 0.5)
      .setDepth(10);
    this.titleMeta = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.titleInk)))
      .setOrigin(1, 0.5)
      .setDepth(10);
    this.statusText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.muted), { bold: true }))
      .setOrigin(0, 0.5)
      .setDepth(10);
    for (let index = 0; index < PAINT_COLORS.length; index += 1) {
      this.paletteCounts.push(
        this.add
          .text(0, 0, "", pixelTextStyle(12, hex(COL.ink), { bold: true }))
          .setOrigin(0.5, 0.5)
          .setDepth(10)
          .setVisible(false),
      );
    }

    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.clearHint();
      this.stopRouteTween();
      this.toastTimer?.remove(false);
      this.input.keyboard?.removeAllListeners();
    });
    this.updateHud();
  }

  update(): void {
    if (this.shell.consumePress(0, "up")) this.tryMove("up");
    if (this.shell.consumePress(0, "down")) this.tryMove("down");
    if (this.shell.consumePress(0, "left")) this.tryMove("left");
    if (this.shell.consumePress(0, "right")) this.tryMove("right");
    if (this.shell.consumePress(0, "hint")) this.hintCheat();
  }

  /* ------------------------------ public actions ----------------------------- */

  get routeVisible(): boolean {
    return this.routeShown;
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.clearRoute();
    this.clearHint();
    this.session.restart();
    this.rebuild();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.clearRoute();
    this.clearHint();
    this.session.next();
    this.rebuild();
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.clearRoute();
    this.clearHint();
    this.session.newGame();
    this.rebuild();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.shell.hideDialog("result");
    this.clearRoute();
    this.clearHint();
    this.session.cheatLoad(Math.max(1, Math.floor(index)));
    this.rebuild();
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

  /* ---------------------------------- cheats --------------------------------- */

  toggleRouteCheat(): void {
    if (this.shell.isPaused()) return;
    if (this.routeShown) {
      this.clearRoute();
      this.toast("Solution route hidden.");
      return;
    }
    const steps = this.session.route();
    if (!steps) {
      this.toast("No solvable route from this position.");
      return;
    }
    if (steps.length === 0) {
      this.toast("Already cleared.");
      return;
    }
    this.routeShown = true;
    this.routeSteps = steps;
    this.drawRoute();
    this.toast(`${steps.length} move${steps.length === 1 ? "" : "s"} to clear - follow the blinking arrow.`);
  }

  hintCheat(): void {
    if (!this.guardInput()) return;
    const dir = this.session.hint();
    if (!dir) {
      this.toast("No hint available.");
      return;
    }
    this.showHint(dir);
  }

  bestMoveCheat(): void {
    if (this.shell.isPaused() || this.session.over) return;
    const dir = this.session.bestMove();
    if (!dir) {
      this.toast("No move available.");
      return;
    }
    this.applyMove(dir);
  }

  paintCheat(): void {
    if (this.shell.isPaused() || this.session.over) return;
    const painted = this.session.paintSome(5);
    if (painted === 0) {
      this.toast("Nothing left to paint.");
      return;
    }
    this.afterMutation();
    this.toast(`Painted ${painted} cell${painted === 1 ? "" : "s"} (cheat).`);
  }

  paintAllCheat(): void {
    if (this.shell.isPaused() || this.session.over) return;
    this.session.paintAll();
    this.afterMutation();
  }

  skipCheat(): void {
    if (this.shell.isPaused()) return;
    this.shell.hideDialog("result");
    this.clearRoute();
    this.clearHint();
    this.session.skip();
    this.rebuild();
  }

  /* -------------------------------- rendering -------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;

    const padVisible =
      typeof matchMedia === "function" &&
      (matchMedia("(pointer: coarse)").matches ||
        matchMedia("(max-width: 639px)").matches ||
        matchMedia("(max-height: 480px)").matches);
    this.shell.setPadsVisible(padVisible);
    const padBand = padVisible ? Math.min(150, Math.max(84, Math.round(height * 0.18))) : 8;

    const margin = Math.max(6, Math.min(14, Math.round(width * 0.015)));
    const availH = Math.max(200, height - padBand - margin * 2);
    const winW = Math.max(240, Math.min(width - margin * 2, 760));
    const winH = Math.min(availH, 640);
    const winX = Math.round((width - winW) / 2);
    const winY = Math.round(margin + (availH - winH) / 2);

    const titleX = winX + 4;
    const titleY = winY + 4;
    const titleW = winW - 8;
    const innerX = winX + 10;
    const innerY = titleY + TITLE_H + 10;
    const innerW = winW - 20;
    const innerH = Math.max(80, winY + winH - 10 - innerY);

    const compact = innerH < 320;
    const statusH = compact ? 18 : 22;
    const gap = Math.max(4, Math.min(8, Math.round(innerH * 0.015)));
    const paletteH = compact ? 44 : Math.min(60, Math.max(48, Math.round(innerH * 0.12)));
    const trayH = Math.max(48, innerH - statusH - paletteH - gap * 2);
    const trayW = innerW;
    const paletteY = innerY + trayH + gap;
    const statusY = innerY + innerH - statusH;

    const level = this.session.level;
    const pad = compact ? 4 : 6;
    const areaH = Math.max(40, trayH);
    const cell = Math.max(
      10,
      Math.floor(Math.min((trayW - pad * 2) / level.width, (areaH - pad * 2) / level.height, 84)),
    );
    const boardW = cell * level.width;
    const boardH = cell * level.height;
    const trayPaperW = boardW + pad * 2;
    const trayPaperH = boardH + pad * 2;
    const paperX = innerX + Math.round((trayW - trayPaperW) / 2);
    const paperY = innerY + Math.round((areaH - trayPaperH) / 2);
    const left = paperX + pad;
    const top = paperY + pad;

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
      trayX: paperX,
      trayY: paperY,
      trayW: trayPaperW,
      trayH: trayPaperH,
      left,
      top,
      cell,
      paletteX: innerX,
      paletteY,
      paletteW: innerW,
      paletteH,
      statusX: innerX,
      statusY,
      statusW: innerW,
      statusH,
    };

    this.titleText?.setPosition(titleX + 20, titleY + Math.floor(TITLE_H / 2));
    this.titleMeta?.setPosition(titleX + titleW - 6, titleY + Math.floor(TITLE_H / 2));
    this.statusText?.setPosition(innerX + 6, statusY + Math.floor(statusH / 2));
    this.refreshStatus();

    // Colour indexes feed the board digits and painted blocks; resolve them
    // before anything is drawn (a level change rebuilds the map).
    this.refreshPaletteModel();
    this.drawChrome();
    this.drawBoard();
    this.drawPaint();
    this.drawPalette();
    this.drawRoute();
    this.placePuck(false);
    this.positionToast();
  }

  private rebuild(): void {
    this.layout();
    this.updateHud();
  }

  private cellCenter(x: number, y: number): { x: number; y: number } {
    const { left, top, cell } = this.metrics;
    return { x: Math.round(left + (x + 0.5) * cell), y: Math.round(top + (y + 0.5) * cell) };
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

    // Navy title bar with a stamped brush mark and a 2px groove underneath.
    pixelRect(g, m.titleX, m.titleY, m.titleW, TITLE_H, COL.title);
    pixelRect(g, m.titleX, m.titleY + TITLE_H - 1, m.titleW, 1, COL.titleDeep);
    pixelRect(g, m.titleX, m.titleY + TITLE_H, m.titleW, 1, COL.frameDark);
    pixelRect(g, m.titleX, m.titleY + TITLE_H + 1, m.titleW, 1, COL.frameLight);
    stampSprite(
      g,
      BRUSH_ICON,
      { Y: VGA.yellow, W: VGA.white },
      m.titleX + 11,
      m.titleY + Math.floor(TITLE_H / 2),
      1,
    );

    // Sunken white status cell under the palette.
    wellRect(g, m.statusX, m.statusY, m.statusW, m.statusH, COL.paper, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
  }

  /* ---------------------------------- board ---------------------------------- */

  private drawBoard(): void {
    const g = this.boardGfx;
    if (!g) return;
    g.clear();
    const m = this.metrics;
    const level = this.session.level;
    const { left, top, cell } = m;
    if (cell <= 0) return;

    // Sunken paper well with a light dither weave showing around the grid.
    wellRect(g, m.trayX, m.trayY, m.trayW, m.trayH, COL.paper, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    ditherFill(g, m.trayX + 2, m.trayY + 2, m.trayW - 4, m.trayH - 4, COL.paper, COL.paperShade, DITHER.check25, 4);

    const walls = new Set(level.walls);
    for (let y = 0; y < level.height; y += 1) {
      for (let x = 0; x < level.width; x += 1) {
        const px = left + x * cell;
        const py = top + y * cell;
        const index = y * level.width + x;
        if (walls.has(index)) {
          pixelRect(g, px, py, cell, cell, COL.wall);
          pixelRect(g, px, py, cell, 2, COL.wallLight);
          pixelRect(g, px, py, 2, cell, COL.wallLight);
          pixelRect(g, px, py + cell - 2, cell, 2, COL.wallDark);
          pixelRect(g, px + cell - 2, py, 2, cell, COL.wallDark);
          if (cell >= 12) {
            ditherFill(g, px + 2, py + 2, cell - 4, cell - 4, COL.wall, COL.wallDark, DITHER.check25, 4);
          }
          continue;
        }
        pixelRect(g, px, py, cell, cell, COL.paper);
        pixelRect(g, px + cell - 1, py, 1, cell, COL.paperShade);
        pixelRect(g, px, py + cell - 1, cell, 1, COL.paperShade);
      }
    }

    // Paint-by-number digits in the lower-right corner of every open cell.
    if (cell >= 18) {
      const scale = Math.max(1, Math.min(3, Math.floor(cell / 22)));
      const colour = this.colorMap;
      for (let index = 0; index < level.width * level.height; index += 1) {
        const value = colour[index] ?? -1;
        if (value < 0) continue;
        const x = index % level.width;
        const y = Math.floor(index / level.width);
        const dx = left + x * cell + cell - 3 * scale - 3;
        const dy = top + y * cell + cell - 5 * scale - 3;
        stampNumber(g, value + 1, dx, dy, COL.muted, scale);
      }
    }
  }

  private drawPaint(): void {
    const g = this.paintGfx;
    if (!g) return;
    g.clear();
    const m = this.metrics;
    const level = this.session.level;
    const { left, top, cell } = m;
    if (cell <= 0) return;

    for (let index = 0; index < this.session.painted.length; index += 1) {
      if (this.session.painted[index] !== 1) continue;
      const colourIndex = this.colorMap[index] ?? -1;
      if (colourIndex < 0) continue;
      const colour = PAINT_COLORS[colourIndex] ?? COL.accent;
      const x = index % level.width;
      const y = Math.floor(index / level.width);
      const px = left + x * cell + 1;
      const py = top + y * cell + 1;
      const size = cell - 2;
      pixelRect(g, px, py, size, size, colour);
      pixelRect(g, px, py + size - 1, size, 1, shade(colour, 0.55));
      pixelRect(g, px + size - 1, py, 1, size, shade(colour, 0.55));
    }

    // Yellow selection brackets on the puck cell tie the board to the palette.
    if (this.session.puck && this.metrics.cell > 0) {
      bracket(
        g,
        left + this.session.puck.x * cell + 1,
        top + this.session.puck.y * cell + 1,
        cell - 2,
        cell - 2,
        COL.reward,
        2,
        Math.max(4, Math.floor(cell * 0.28)),
      );
    }
  }

  private drawPuck(): void {
    const g = this.puckGfx;
    if (!g) return;
    g.clear();
    const r = Math.max(4, Math.min(13, Math.round(this.metrics.cell * 0.22)));
    const colour = PAINT_COLORS[this.activeColor()] ?? COL.accent;
    pixelEllipse(g, 0, 0, r + 1, r + 1, VGA.black);
    pixelEllipse(g, 0, 0, r, r, VGA.white);
    pixelEllipse(g, 0, 0, Math.max(1, r - 2), Math.max(1, r - 2), colour);
    pixelRect(g, -Math.max(1, r - 4), -Math.max(1, r - 4), 2, 2, VGA.white);
  }

  private placePuck(animate: boolean): void {
    const puck = this.puck;
    if (!puck) return;
    const center = this.cellCenter(this.session.puck.x, this.session.puck.y);
    this.tweens.killTweensOf(puck);
    if (animate) {
      this.tweens.add({
        targets: puck,
        x: center.x,
        y: center.y,
        duration: 160,
        ease: steppedEase,
      });
    } else {
      puck.setPosition(center.x, center.y);
    }
    this.drawPuck();
    this.drawPalette();
  }

  /* --------------------------------- palette --------------------------------- */

  private rebuildColorMap(): void {
    const level = this.session.level;
    const count = PAINT_COLORS.length;
    const walls = new Set(level.walls);
    const open: number[] = [];
    for (let index = 0; index < level.width * level.height; index += 1) {
      if (!walls.has(index)) open.push(index);
    }

    // Deterministic shuffle, then deal round-robin: every colour gets a fair
    // share of the canvas so the palette never opens with an empty swatch.
    let seed = (this.session.levelIndex * 1597334677 + 0x5a17) >>> 0;
    const next = (): number => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    for (let index = open.length - 1; index > 0; index -= 1) {
      const swap = Math.floor(next() * (index + 1));
      const value = open[index] ?? 0;
      open[index] = open[swap] ?? 0;
      open[swap] = value;
    }

    const map = new Array<number>(level.width * level.height).fill(-1);
    open.forEach((index, order) => {
      map[index] = order % count;
    });
    this.colorMap = map;
  }

  private refreshPaletteModel(): void {
    const key = `${this.session.levelIndex}:${this.session.level.width}x${this.session.level.height}`;
    if (key !== this.colorKey) {
      this.colorKey = key;
      this.rebuildColorMap();
    }
    const remaining = new Array<number>(PAINT_COLORS.length).fill(0);
    for (let index = 0; index < this.colorMap.length; index += 1) {
      const colourIndex = this.colorMap[index] ?? -1;
      if (colourIndex < 0 || this.session.painted[index] === 1) continue;
      remaining[colourIndex] = (remaining[colourIndex] ?? 0) + 1;
    }
    this.remaining = remaining;
  }

  private activeColor(): number {
    const level = this.session.level;
    const index = this.session.puck.y * level.width + this.session.puck.x;
    return this.colorMap[index] ?? 0;
  }

  private paletteSlots(): Swatch[] {
    const m = this.metrics;
    const count = PAINT_COLORS.length;
    const gap = count > 4 ? 4 : 6;
    const width = Math.max(20, Math.min(64, Math.floor((m.paletteW - gap * (count - 1)) / count)));
    const rowW = width * count + gap * (count - 1);
    const startX = m.paletteX + Math.floor((m.paletteW - rowW) / 2);
    const slots: Swatch[] = [];
    for (let index = 0; index < count; index += 1) {
      slots.push({ x: startX + index * (width + gap), y: m.paletteY, w: width, h: m.paletteH });
    }
    return slots;
  }

  private drawPalette(): void {
    const g = this.paletteGfx;
    if (!g) return;
    g.clear();
    this.refreshPaletteModel();
    const active = this.activeColor();
    const slots = this.paletteSlots();
    slots.forEach((slot, index) => {
      const colour = PAINT_COLORS[index] ?? VGA.white;
      const left = this.remaining[index] ?? 0;
      bevelRect(g, slot.x, slot.y, slot.w, slot.h, {
        fill: COL.frame,
        light: COL.frameLight,
        dark: COL.frameDark,
        thickness: 2,
      });

      const wellX = slot.x + 4;
      const wellY = slot.y + 4;
      const wellW = slot.w - 8;
      const wellH = slot.h - 18;
      if (wellW > 4 && wellH > 4) {
        wellRect(g, wellX, wellY, wellW, wellH, colour, {
          light: COL.frameLight,
          dark: shade(colour, 0.5),
          thickness: 1,
        });
        if (left === 0) {
          ditherFill(g, wellX + 1, wellY + 1, wellW - 2, wellH - 2, colour, COL.silverLight, DITHER.check75, 4);
        }
        const scale = wellH >= 18 ? 2 : 1;
        stampNumber(g, index + 1, wellX + 2, wellY + 2, VGA.white, scale, VGA.black);
      }

      if (index === active) bracket(g, slot.x - 2, slot.y - 2, slot.w + 4, slot.h + 4, COL.reward, 2, 6);

      const text = this.paletteCounts[index];
      if (text) {
        text
          .setVisible(true)
          .setPosition(Math.round(slot.x + slot.w / 2), Math.round(slot.y + slot.h - 8))
          .setText(String(left))
          .setColor(hex(left === 0 ? COL.muted : COL.ink));
      }
    });
  }

  /* ---------------------------------- route ---------------------------------- */

  private arrow(
    x: number,
    y: number,
    size: number,
    dir: Direction,
  ): [{ x: number; y: number }, { x: number; y: number }, { x: number; y: number }] {
    switch (dir) {
      case "up":
        return [
          { x, y: y - size },
          { x: x + size * 0.8, y: y + size * 0.6 },
          { x: x - size * 0.8, y: y + size * 0.6 },
        ];
      case "down":
        return [
          { x, y: y + size },
          { x: x + size * 0.8, y: y - size * 0.6 },
          { x: x - size * 0.8, y: y - size * 0.6 },
        ];
      case "left":
        return [
          { x: x - size, y },
          { x: x + size * 0.6, y: y + size * 0.8 },
          { x: x + size * 0.6, y: y - size * 0.8 },
        ];
      case "right":
        return [
          { x: x + size, y },
          { x: x - size * 0.6, y: y + size * 0.8 },
          { x: x - size * 0.6, y: y - size * 0.8 },
        ];
    }
  }

  private drawRoute(): void {
    const g = this.routeGfx;
    if (!g) return;
    g.clear();
    this.stopRouteTween();
    const pulse = this.routePulse;
    pulse?.clear().setAlpha(1);
    if (!this.routeShown || !this.routeSteps || this.routeSteps.length === 0) return;

    const cell = this.metrics.cell;
    const size = Math.max(10, Math.min(24, Math.floor(cell * 0.48)));
    this.routeSteps.forEach((step, index) => {
      const center = this.cellCenter(step.x, step.y);
      const next = index === 0;
      const keyX = Math.round(center.x - size / 2);
      const keyY = Math.round(center.y - size / 2);
      bevelRect(g, keyX, keyY, size, size, {
        fill: next ? COL.reward : COL.title,
        light: next ? VGA.white : VGA.blue,
        dark: next ? MIX.deepOlive : MIX.deepNavy,
        thickness: 1,
      });
      const [a, b, c] = this.arrow(center.x, center.y, size * 0.28, step.dir);
      fillPolygon(
        g,
        [
          [a.x, a.y],
          [b.x, b.y],
          [c.x, c.y],
        ],
        next ? COL.ink : COL.titleInk,
      );
    });

    const first = this.routeSteps[0];
    if (first && pulse) {
      const center = this.cellCenter(first.x, first.y);
      bracket(pulse, center.x - size / 2 - 2, center.y - size / 2 - 2, size + 4, size + 4, COL.reward, 2, 5);
      this.routeTween = this.tweens.add({
        targets: pulse,
        alpha: 0.25,
        duration: 360,
        yoyo: true,
        repeat: -1,
        ease: steppedEase,
      });
    }
  }

  private stopRouteTween(): void {
    this.routeTween?.stop();
    this.routeTween = null;
  }

  private clearRoute(): void {
    this.routeShown = false;
    this.routeSteps = null;
    this.drawRoute();
  }

  /** Recompute the shown route from the new position after a move. */
  private refreshRoute(): void {
    if (!this.routeShown) return;
    if (this.session.over) {
      this.routeShown = false;
      this.routeSteps = null;
      this.drawRoute();
      return;
    }
    const steps = this.session.route();
    if (!steps || steps.length === 0) {
      this.routeShown = false;
      this.routeSteps = null;
      this.drawRoute();
      if (!steps) this.toast("No solvable route from here - restart or skip.");
      return;
    }
    this.routeSteps = steps;
    this.drawRoute();
  }

  /* ---------------------------------- hint ----------------------------------- */

  private showHint(dir: Direction): void {
    this.clearHint();
    const g = this.hintGfx;
    if (!g) return;
    const delta =
      dir === "up"
        ? { x: 0, y: -1 }
        : dir === "down"
          ? { x: 0, y: 1 }
          : dir === "left"
            ? { x: -1, y: 0 }
            : { x: 1, y: 0 };
    const level = this.session.level;
    const target = {
      x: Math.max(0, Math.min(level.width - 1, this.session.puck.x + delta.x)),
      y: Math.max(0, Math.min(level.height - 1, this.session.puck.y + delta.y)),
    };
    const { left, top, cell } = this.metrics;
    const x = left + target.x * cell;
    const y = top + target.y * cell;
    bracket(g, x + 3, y + 3, cell - 6, cell - 6, COL.reward, 2, Math.max(4, Math.floor(cell * 0.24)));

    const center = this.cellCenter(target.x, target.y);
    const [a, b, c] = this.arrow(center.x, center.y, Math.max(4, cell * 0.16), dir);
    fillPolygon(
      g,
      [
        [a.x, a.y],
        [b.x, b.y],
        [c.x, c.y],
      ],
      COL.reward,
    );

    this.hintTween = this.tweens.add({
      targets: g,
      alpha: 0.3,
      duration: 260,
      yoyo: true,
      repeat: 3,
      ease: steppedEase,
      onComplete: () => {
        this.hintTween = null;
      },
    });
    this.hintTimer = this.time.delayedCall(2400, () => this.clearHint());
    this.toast(`Hint: slide ${dir}.`);
  }

  private clearHint(): void {
    this.hintTimer?.remove(false);
    this.hintTimer = null;
    this.hintTween?.stop();
    this.hintTween = null;
    this.hintGfx?.clear();
    this.hintGfx?.setAlpha(1);
  }

  /* ---------------------------------- input ---------------------------------- */

  private bindInput(): void {
    this.input.mouse?.disableContextMenu();
    this.input.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
      this.swipeStart = { x: pointer.x, y: pointer.y };
      this.swiped = false;
    });
    this.input.on("pointerup", (pointer: Phaser.Input.Pointer) => this.onPointerUp(pointer));

    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    const move = (dir: Direction) => () => this.tryMove(dir);
    keyboard.on("keydown-UP", move("up"));
    keyboard.on("keydown-DOWN", move("down"));
    keyboard.on("keydown-LEFT", move("left"));
    keyboard.on("keydown-RIGHT", move("right"));
    keyboard.on("keydown-W", move("up"));
    keyboard.on("keydown-S", move("down"));
    keyboard.on("keydown-A", move("left"));
    keyboard.on("keydown-D", move("right"));
    keyboard.on("keydown-I", () => this.hintCheat());
    keyboard.on("keydown-R", () => {
      if (this.shell.isPaused()) return;
      if (this.shell.isDialogOpen() && !this.shell.isDialogOpen("result")) return;
      this.restartLevel();
    });
    keyboard.on("keydown-N", () => {
      if (this.session.over && !this.shell.isDialogOpen()) this.nextLevel();
    });
    keyboard.on("keydown-H", () => this.toggleHelp());
    keyboard.on("keydown-C", () => this.toggleCheats());
    keyboard.addCapture("UP,DOWN,LEFT,RIGHT,SPACE");
  }

  private onPointerUp(pointer: Phaser.Input.Pointer): void {
    const start = this.swipeStart;
    this.swipeStart = null;
    if (!this.guardInput()) return;
    const dx = pointer.x - (start?.x ?? pointer.x);
    const dy = pointer.y - (start?.y ?? pointer.y);
    if (Math.max(Math.abs(dx), Math.abs(dy)) >= 14) {
      this.swiped = true;
      this.tryMove(Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up");
      return;
    }
    if (this.swiped) {
      this.swiped = false;
      return;
    }
    const cell = this.cellAt(pointer.x, pointer.y);
    if (!cell) return;
    const offsetX = cell.x - this.session.puck.x;
    const offsetY = cell.y - this.session.puck.y;
    if (offsetX === 0 && offsetY === 0) return;
    this.tryMove(
      Math.abs(offsetX) >= Math.abs(offsetY) ? (offsetX > 0 ? "right" : "left") : offsetY > 0 ? "down" : "up",
    );
  }

  private cellAt(x: number, y: number): { x: number; y: number } | null {
    const { left, top, cell } = this.metrics;
    if (cell <= 0) return null;
    const level = this.session.level;
    const col = Math.floor((x - left) / cell);
    const row = Math.floor((y - top) / cell);
    if (col < 0 || row < 0 || col >= level.width || row >= level.height) return null;
    return { x: col, y: row };
  }

  private guardInput(): boolean {
    return !this.shell.isPaused() && !this.shell.isDialogOpen() && !this.session.over;
  }

  private tryMove(dir: Direction): void {
    if (!this.guardInput()) return;
    this.applyMove(dir);
  }

  private applyMove(dir: Direction): void {
    if (!this.session.move(dir)) return;
    this.drawPaint();
    this.placePuck(true);
    this.refreshRoute();
    this.updateHud();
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

  /* ---------------------------------- HUD ------------------------------------ */

  private updateHud(): void {
    const session = this.session;
    const label =
      session.levelIndex > CAMPAIGN_LEVELS ? `${session.levelIndex}+` : `${session.levelIndex}/${CAMPAIGN_LEVELS}`;
    this.shell.setChip("level", label);
    this.shell.setChip("painted", `${session.paintedTotal}/${session.level.free}`);
    this.shell.setChip("moves", String(session.moves));
    this.shell.setChip("best", session.best ? `${session.best.moves} mv` : "\u2014");
    this.shell.setChip(
      "status",
      session.phase === "won" ? "CLEARED" : session.phase === "stuck" ? "STUCK" : "PAINT",
    );

    this.titleMeta?.setText(`LV ${session.levelIndex} \u00b7 ${session.level.width}x${session.level.height}`);
    this.refreshStatus();
  }

  private refreshStatus(): void {
    const session = this.session;
    const narrow = this.metrics.innerW < 560;
    if (session.phase === "won") {
      this.statusText?.setText("LEVEL CLEARED - NICE PAINTING!").setColor(hex(COL.ok));
      return;
    }
    if (session.phase === "stuck") {
      this.statusText
        ?.setText(narrow ? "STUCK - RESTART OR SKIP." : "STUCK - NO UNPAINTED CELL IS REACHABLE. RESTART OR SKIP.")
        .setColor(hex(COL.bad));
      return;
    }
    const left = session.level.free - session.paintedTotal;
    this.statusText
      ?.setText(
        narrow
          ? `${session.paintedTotal}/${session.level.free} PAINTED \u00b7 ${left} LEFT`
          : `${session.paintedTotal}/${session.level.free} PAINTED \u00b7 ${left} LEFT \u00b7 ARROWS, WASD OR TAP A CELL`,
      )
      .setColor(hex(COL.muted));
  }

  private toast(message: string): void {
    this.toastTimer?.remove(false);
    this.toastTimer = null;
    if (!this.toastText) {
      this.toastText = this.add
        .text(0, 0, "", {
          ...pixelTextStyle(12, hex(COL.ink), { bold: true }),
          backgroundColor: hex(COL.reward),
          padding: { left: 10, right: 10, top: 5, bottom: 5 },
        })
        .setOrigin(0.5)
        .setDepth(30);
    }
    this.toastText.setText(message).setVisible(true).setAlpha(1);
    this.positionToast();
    this.toastTimer = this.time.delayedCall(2200, () => {
      this.toastTimer = null;
      this.toastText?.setVisible(false);
    });
  }

  private positionToast(): void {
    this.toastText?.setPosition(Math.round(this.scale.width / 2), Math.round(this.scale.height - 18));
  }

  /* --------------------------------- result ---------------------------------- */

  private afterMutation(): void {
    this.drawPaint();
    this.placePuck(false);
    this.refreshRoute();
    this.updateHud();
  }

  /** Stepped pixel confetti: square pieces, discrete frames, no easing curve. */
  private burstConfetti(): void {
    const { left, top, cell } = this.metrics;
    const level = this.session.level;
    const cx = Math.round(left + (level.width * cell) / 2);
    const cy = Math.round(top + (level.height * cell) / 2);
    const colors = [VGA.yellow, VGA.magenta, VGA.lime, VGA.cyan, VGA.red, VGA.white];
    for (let index = 0; index < 24; index += 1) {
      const size = 4 + (index % 3) * 2;
      const piece = this.add
        .rectangle(cx, cy, size, size, colors[index % colors.length] ?? VGA.yellow)
        .setOrigin(0.5);
      const angle = (Math.PI * 2 * index) / 24 + 0.2;
      const distance = 42 + (index % 5) * 20;
      this.tweens.add({
        targets: piece,
        x: Math.round(cx + Math.cos(angle) * distance),
        y: Math.round(cy + Math.sin(angle) * distance + 34),
        alpha: 0,
        duration: 640 + (index % 4) * 120,
        ease: steppedEase,
        onComplete: () => piece.destroy(),
      });
    }
  }

  private handleWin(result: WinResult): void {
    this.updateHud();
    this.drawPaint();
    if (result.won) this.burstConfetti();
    this.time.delayedCall(380, () => {
      if (this.session.phase === "playing" || this.session.levelIndex !== result.level) return;
      const title = result.cheated
        ? "Solved with cheat"
        : result.won
          ? result.campaignComplete
            ? "Campaign complete!"
            : result.best
              ? "New best!"
              : "Level cleared"
          : "Stuck";
      const body = result.won
        ? `Level ${result.level} \u00b7 ${result.moves} moves \u00b7 score ${result.score}.` +
          (result.cheated ? " Cheat run - no best saved." : "") +
          (result.campaignComplete ? " Endless mode unlocked from Level 101+." : "")
        : `No unpainted cell is reachable from here. Restart the level or skip it.`;
      this.shell.showDialog("result", {
        title,
        body,
        actions: [
          { label: "Replay", onClick: () => this.restartLevel() },
          result.won
            ? { label: "Next level", variant: "primary", onClick: () => this.nextLevel() }
            : { label: "Skip level", variant: "primary", onClick: () => this.skipCheat() },
        ],
      });
    });
  }
}

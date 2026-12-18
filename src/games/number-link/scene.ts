/*
 * Phaser view for Number Link. All rules live in logic.ts/session.ts; this
 * file draws the OS 9x window - dithered teal desktop, silver chrome, a sunken
 * paper grid, beveled number chips and pixel path runs - and turns pointer,
 * keyboard and touch-pad input into session actions.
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
  pixelLine,
  pixelRect,
  pixelTextStyle,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import type { GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import { type Cell, isPairComplete } from "./logic";
import { CAMPAIGN_LEVEL_COUNT, tierLabel } from "./levels";
import { NumberLinkSession, formatTime, levelLabel, type WinResult } from "./session";

const C = cartridge("number-link");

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
  seam: MIX.silverLight,
  blocked: MIX.deepGray,
  cursor: VGA.navy,
  ok: VGA.green,
  bad: VGA.maroon,
  reward: C.reward,
} as const;

interface Point {
  x: number;
  y: number;
}

/** One colour per pair, cycled: saturated VGA hues that read on white paper. */
const PAIR_COLORS = [
  VGA.blue,
  VGA.red,
  VGA.green,
  VGA.purple,
  VGA.maroon,
  VGA.teal,
  VGA.olive,
  VGA.magenta,
  VGA.navy,
  MIX.brown,
  MIX.deepPurple,
  VGA.cyan,
];

function pairColor(number: number): number {
  const index = (number - 1) % PAIR_COLORS.length;
  return PAIR_COLORS[index] ?? VGA.blue;
}

/** Black or white ink, whichever reads on the given chip colour. */
function chipInk(color: number): number {
  const r = (color >> 16) & 0xff;
  const g = (color >> 8) & 0xff;
  const b = color & 0xff;
  return r * 0.299 + g * 0.587 + b * 0.114 > 100 ? VGA.black : VGA.white;
}

/** Title-bar mark: two chips joined by a link. */
const TITLE_ICON = {
  rows: [
    "................",
    ".XXXXX....XXXXX.",
    ".X...X....X...X.",
    ".X...X....X...X.",
    ".XXXXX....XXXXX.",
    "....X......X....",
    "....YYYYYYYY....",
    "................",
  ] as const,
  palette: { X: VGA.white, Y: VGA.yellow } as Record<string, number>,
};

const DESKTOP_KEY = "number-link-desktop";
const TITLE_H = 22;
const WELL_LABELS = ["MOVES", "TIME", "LINKED", "HINTS"] as const;

interface EndNode {
  cell: Cell;
  label: Phaser.GameObjects.Text;
}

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
  trayX: number;
  trayY: number;
  trayW: number;
  trayH: number;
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
    trayX: 0,
    trayY: 0,
    trayW: 800,
    trayH: 400,
    statusY: 0,
    statusH: 22,
  };
}

function steppedEase(t: number): number {
  return Math.floor(t * 4) / 4;
}

export interface NumberLinkSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

/** Phaser view for Number Link; rules and campaign state live in logic/session. */
export class NumberLinkScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: NumberLinkSceneHooks;
  private readonly session: NumberLinkSession;

  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private chrome: Phaser.GameObjects.Graphics | null = null;
  private gridGraphics: Phaser.GameObjects.Graphics | null = null;
  private pathGraphics: Phaser.GameObjects.Graphics | null = null;
  private chipGraphics: Phaser.GameObjects.Graphics | null = null;
  private cursorGraphics: Phaser.GameObjects.Graphics | null = null;
  private flashGraphics: Phaser.GameObjects.Graphics | null = null;
  private toastBox: Phaser.GameObjects.Graphics | null = null;
  private titleText: Phaser.GameObjects.Text | null = null;
  private titleMeta: Phaser.GameObjects.Text | null = null;
  private statusText: Phaser.GameObjects.Text | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private toastTimer: Phaser.Time.TimerEvent | null = null;
  private flashTween: Phaser.Tweens.Tween | null = null;
  private readonly wellLabels: Phaser.GameObjects.Text[] = [];
  private readonly wellValues: Phaser.GameObjects.Text[] = [];
  private readonly endNodes = new Map<number, EndNode[]>();

  private metrics: Metrics = defaultMetrics();
  private origin: BoardOrigin = { left: 0, top: 0, cell: 48 };
  private pointerId: number | null = null;
  private cursor: Cell = [0, 0];
  private cursorVisible = false;
  private flashCell: Cell | null = null;
  private flashAlpha = 0;
  private hintPair: number | null = null;

  constructor(shell: GameShell, hooks: NumberLinkSceneHooks) {
    super("number-link");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new NumberLinkSession({
      onWin: (result) => this.handleWin(result),
      onHud: () => this.updateHud(),
      onToast: (message) => this.toast(message),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(COL.desktop);
    this.input.mouse?.disableContextMenu();
    this.buildStage();
    this.buildLevel();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.toastTimer?.remove(false);
      this.toastTimer = null;
      this.flashTween?.stop();
      this.flashTween = null;
      this.input.keyboard?.removeAllListeners();
    });
    this.updateHud();
    this.setStatus("DRAG FROM A NUMBER TO ITS TWIN");
  }

  update(): void {
    this.session.pause(this.shell.isPaused() || this.shell.isDialogOpen());
    this.session.tick();
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;

    if (this.shell.consumePress(0, "up")) this.moveCursor(-1, 0);
    if (this.shell.consumePress(0, "down")) this.moveCursor(1, 0);
    if (this.shell.consumePress(0, "left")) this.moveCursor(0, -1);
    if (this.shell.consumePress(0, "right")) this.moveCursor(0, 1);
    if (this.shell.consumePress(0, "act")) this.padAct();
    if (this.shell.consumePress(0, "undo")) this.undo();
    if (this.shell.consumePress(0, "hint")) this.hint();
    if (this.shell.consumePress(0, "reset")) this.restartLevel();
  }

  /* ------------------------------ public actions ----------------------------- */

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.session.restart();
    this.rebuild();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.session.next();
    this.rebuild();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.shell.hideDialog("result");
    this.session.cheatJump(Math.max(1, Math.floor(index)));
    this.rebuild();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    return {
      level: session.levelIndex,
      hint: `Levels 1-${CAMPAIGN_LEVEL_COUNT} campaign, 101+ endless. Jumps are practice runs.`,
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

  undo(): void {
    if (this.isFrozen()) return;
    if (this.session.undo()) {
      this.hintPair = null;
      this.setStatus("UNDO");
      this.render();
    }
  }

  hint(): void {
    if (this.isFrozen()) return;
    const number = this.session.hint();
    if (number === null) return;
    this.hintPair = number;
    this.setStatus(`HINT: PAIR ${number} COMPLETED`);
    this.render();
  }

  revealPath(): void {
    if (this.isFrozen()) return;
    const number = this.session.revealPath();
    if (number === null) return;
    this.hintPair = number;
    this.setStatus(`CHEAT: PAIR ${number} REVEALED`);
    this.render();
  }

  showSolution(): void {
    if (this.isFrozen()) return;
    if (!this.session.showSolution()) return;
    this.hintPair = null;
    this.shell.hideDialog("cheats");
    this.toast("Solution shown - this run earns one star.");
    this.setStatus("SOLUTION SHOWN - ONE STAR");
    this.render();
  }

  resetProgress(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("cheats");
    this.session.resetProgress();
    this.rebuild();
    this.toast("Progress reset.");
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.session.newGame();
    this.rebuild();
  }

  /* -------------------------------- lifecycle -------------------------------- */

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.session.over || this.session.solutionShown;
  }

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    keyboard?.on("keydown-H", () => this.toggleHelp());
    keyboard?.on("keydown-C", () => this.toggleCheats());
    keyboard?.on("keydown-R", () => {
      if (!this.shell.isDialogOpen()) this.restartLevel();
    });
    keyboard?.on("keydown-U", () => this.undo());
    keyboard?.on("keydown-N", () => {
      if (this.session.over) this.nextLevel();
    });
    keyboard?.on("keydown-ENTER", () => this.confirmKey());

    this.input.on("pointerdown", this.onPointerDown, this);
    this.input.on("pointermove", this.onPointerMove, this);
    this.input.on("pointerup", this.onPointerUp, this);
    this.input.on("pointerupoutside", this.onPointerUp, this);
    this.input.on("pointercancel", this.onPointerUp, this);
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

  private confirmKey(): void {
    for (const name of ["help", "cheats", "result", "reset-progress"]) {
      if (this.shell.isDialogOpen(name)) {
        this.shell.hideDialog(name);
        return;
      }
    }
    if (this.shell.isPaused()) this.shell.setPaused(false);
  }

  /* --------------------------------- stage ----------------------------------- */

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
    this.gridGraphics = this.add.graphics().setDepth(1);
    this.pathGraphics = this.add.graphics().setDepth(2);
    this.chipGraphics = this.add.graphics().setDepth(3);
    this.flashGraphics = this.add.graphics().setDepth(5);
    this.cursorGraphics = this.add.graphics().setDepth(6);
    this.toastBox = this.add.graphics().setDepth(8);

    this.titleText = this.add
      .text(0, 0, "NUMBER.EXE", pixelTextStyle(12, hex(COL.titleInk), { bold: true }))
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

    this.statusText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.muted), { bold: true }))
      .setOrigin(0, 0.5);
    this.toastText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.ink), { bold: true }))
      .setOrigin(0.5)
      .setDepth(9)
      .setVisible(false);
  }

  private rebuild(): void {
    this.pointerId = null;
    this.cursorVisible = false;
    this.hintPair = null;
    this.buildLevel();
    this.updateHud();
    this.setStatus("DRAG FROM A NUMBER TO ITS TWIN");
  }

  private buildLevel(): void {
    for (const nodes of this.endNodes.values()) {
      for (const node of nodes) node.label.destroy();
    }
    this.endNodes.clear();

    for (const pair of this.session.level.pairs) {
      const nodes: EndNode[] = [];
      for (const cell of [pair.a, pair.b]) {
        const label = this.add
          .text(0, 0, String(pair.number), pixelTextStyle(14, hex(VGA.white), { bold: true }))
          .setOrigin(0.5)
          .setDepth(4);
        nodes.push({ cell, label });
      }
      this.endNodes.set(pair.number, nodes);
    }
    this.layout();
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
    const availH = Math.max(220, height - padBand - margin * 2);
    const winW = Math.max(240, Math.min(width - margin * 2, 720));
    const winH = Math.min(availH, 660);
    const winX = Math.round((width - winW) / 2);
    const winY = Math.round(margin + (availH - winH) / 2);

    const titleX = winX + 4;
    const titleY = winY + 4;
    const titleW = winW - 8;
    const innerX = winX + 10;
    const innerY = titleY + TITLE_H + 8;
    const innerW = winW - 20;
    const innerH = Math.max(120, winY + winH - 10 - innerY);

    const compact = innerH < 300;
    const hudH = compact ? 34 : 44;
    const statusH = compact ? 18 : 22;
    const gap = compact ? 6 : 8;
    const hudY = innerY;
    const statusY = innerY + innerH - statusH;
    const trayX = innerX;
    const trayY = hudY + hudH + gap;
    const trayW = innerW;
    const trayH = Math.max(60, statusY - gap - trayY);

    const wellGap = 6;
    const wellW = Math.max(24, Math.floor((innerW - wellGap * 3) / 4));
    const wells: WellBox[] = [];
    for (let index = 0; index < 4; index += 1) {
      wells.push({ x: innerX + index * (wellW + wellGap), y: hudY, w: wellW, h: hudH });
    }

    const size = this.session.level.size;
    const boardPad = compact ? 6 : 10;
    const side = Math.max(60, Math.min(trayW - boardPad * 2, trayH - boardPad * 2));
    const cell = Math.max(10, Math.min(72, Math.floor(side / size)));
    const board = cell * size;
    this.origin = {
      left: trayX + Math.floor((trayW - board) / 2),
      top: trayY + Math.floor((trayH - board) / 2),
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
      trayX,
      trayY,
      trayW,
      trayH,
      statusY,
      statusH,
    };

    this.titleText?.setPosition(titleX + 22, titleY + Math.floor(TITLE_H / 2));
    this.titleMeta?.setPosition(titleX + titleW - 6, titleY + Math.floor(TITLE_H / 2));
    this.wellLabels.forEach((text, index) => {
      const well = wells[index];
      if (!well) {
        text.setVisible(false);
        return;
      }
      text.setVisible(well.w >= 52).setPosition(well.x + 6, well.y + (hudH >= 40 ? 5 : 3));
    });
    this.wellValues.forEach((text, index) => {
      const well = wells[index];
      if (!well) {
        text.setVisible(false);
        return;
      }
      text
        .setVisible(true)
        .setFontSize(hudH >= 40 ? 24 : 16)
        .setPosition(well.x + 6, well.y + (hudH >= 40 ? 17 : 13));
    });
    this.statusText?.setPosition(innerX + 8, statusY + Math.floor(statusH / 2));

    this.drawChrome();
    this.render();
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

    // Navy title bar with a stamped mark and a groove underneath.
    pixelRect(g, m.titleX, m.titleY, m.titleW, TITLE_H, COL.title);
    pixelRect(g, m.titleX, m.titleY + TITLE_H - 1, m.titleW, 1, COL.titleDeep);
    pixelRect(g, m.titleX, m.titleY + TITLE_H, m.titleW, 1, COL.frameDark);
    pixelRect(g, m.titleX, m.titleY + TITLE_H + 1, m.titleW, 1, COL.frameLight);
    stampSprite(
      g,
      TITLE_ICON.rows,
      TITLE_ICON.palette,
      m.titleX + 9,
      m.titleY + Math.floor(TITLE_H / 2),
      1,
    );

    // HUD wells: moves, time, linked and hints.
    for (const well of m.wells) {
      wellRect(g, well.x, well.y, well.w, well.h, COL.paper, {
        light: COL.frameLight,
        dark: COL.frameDark,
        thickness: 2,
      });
    }

    // The board tray is a sunken silver mat with a light dither weave.
    wellRect(g, m.trayX, m.trayY, m.trayW, m.trayH, MIX.silverLight, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    ditherFill(
      g,
      m.trayX + 2,
      m.trayY + 2,
      m.trayW - 4,
      m.trayH - 4,
      MIX.silverLight,
      COL.frame,
      DITHER.check25,
      4,
    );

    // Status line under the board.
    wellRect(g, m.innerX, m.statusY, m.innerW, m.statusH, COL.paper, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
  }

  /* -------------------------------- rendering -------------------------------- */

  private render(): void {
    this.drawGrid();
    this.drawPaths();
    this.drawChips();
    this.updateFx();
    this.updateHud();
  }

  private cellCenter(cell: Cell): Point {
    const { left, top, cell: size } = this.origin;
    return {
      x: left + cell[1] * size + Math.floor(size / 2),
      y: top + cell[0] * size + Math.floor(size / 2),
    };
  }

  private drawGrid(): void {
    const g = this.gridGraphics;
    if (!g) return;
    const { left, top, cell } = this.origin;
    const size = this.session.level.size;
    const board = cell * size;
    const blocked = new Set(this.session.level.blocked.map((entry) => `${entry[0]},${entry[1]}`));
    g.clear();

    // Sunken paper well around the whole grid.
    wellRect(g, left - 4, top - 4, board + 8, board + 8, COL.paper, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });

    // 1px seams between every cell: graph paper, not rounded tiles.
    g.fillStyle(COL.seam, 1);
    for (let index = 0; index <= size; index += 1) {
      g.fillRect(left + index * cell, top, 1, board);
      g.fillRect(left, top + index * cell, board, 1);
    }

    for (let row = 0; row < size; row += 1) {
      for (let column = 0; column < size; column += 1) {
        if (!blocked.has(`${row},${column}`)) continue;
        const x = left + column * cell + 1;
        const y = top + row * cell + 1;
        const w = cell - 1;
        pixelRect(g, x, y, w, w, COL.blocked);
        ditherFill(g, x, y, w, w, COL.blocked, VGA.black, DITHER.check50, 2);
        const inset = Math.max(3, Math.floor(cell * 0.3));
        pixelLine(g, x + inset, y + inset, x + w - inset, y + w - inset, VGA.gray, 2);
        pixelLine(g, x + w - inset, y + inset, x + inset, y + w - inset, VGA.gray, 2);
      }
    }
  }

  /** Path runs stay chunky pixel blocks: 2px on small cells, up to 8px on big ones. */
  private pathWidth(): number {
    return Math.max(2, Math.min(8, Math.round(this.origin.cell / 11)));
  }

  private drawPaths(): void {
    const g = this.pathGraphics;
    if (!g) return;
    g.clear();
    const active = this.session.dragging ? this.session.active : null;
    const pairs = new Map(this.session.level.pairs.map((pair) => [pair.number, pair]));
    const entries = Object.entries(this.session.paths)
      .map(([number, path]) => ({ number: Number(number), path }))
      .sort((a, b) => (a.number === active ? 1 : b.number === active ? -1 : a.number - b.number));

    for (const { number, path } of entries) {
      if (path.length === 0) continue;
      const color = pairColor(number);
      const points = path.map((cell) => this.cellCenter(cell));
      const width = this.pathWidth();
      const pair = pairs.get(number);
      const done = pair ? isPairComplete(pair, path) : false;

      if (this.hintPair === number) this.paintPath(g, points, width + 2, COL.reward);
      else if (number === active) this.paintPath(g, points, width + 2, VGA.black);

      this.paintPath(g, points, width, color);
      if (done) this.paintCore(g, points, VGA.white);
    }
  }

  /** Square runs cell-centre to cell-centre with square corner joins. */
  private paintPath(
    g: Phaser.GameObjects.Graphics,
    points: readonly Point[],
    width: number,
    color: number,
  ): void {
    const w = Math.max(1, Math.round(width));
    const half = Math.floor(w / 2);
    for (let index = 1; index < points.length; index += 1) {
      const from = points[index - 1];
      const to = points[index];
      if (!from || !to) continue;
      if (from.y === to.y) {
        const x0 = Math.min(from.x, to.x);
        pixelRect(g, x0, from.y - half, Math.abs(to.x - from.x) + 1, w, color);
      } else {
        const y0 = Math.min(from.y, to.y);
        pixelRect(g, from.x - half, y0, w, Math.abs(to.y - from.y) + 1, color);
      }
    }
    for (const point of points) pixelRect(g, point.x - half, point.y - half, w, w, color);
  }

  /** 1px centreline used to mark a completed connection. */
  private paintCore(
    g: Phaser.GameObjects.Graphics,
    points: readonly Point[],
    color: number,
  ): void {
    for (let index = 1; index < points.length; index += 1) {
      const from = points[index - 1];
      const to = points[index];
      if (!from || !to) continue;
      if (from.y === to.y) {
        pixelRect(g, Math.min(from.x, to.x), from.y, Math.abs(to.x - from.x) + 1, 1, color);
      } else {
        pixelRect(g, from.x, Math.min(from.y, to.y), 1, Math.abs(to.y - from.y) + 1, color);
      }
    }
    for (const point of points) pixelRect(g, point.x, point.y, 1, 1, color);
  }

  private chipSide(): number {
    return Math.max(10, Math.floor(this.origin.cell * 0.62));
  }

  private chipFontSize(): 12 | 14 | 16 {
    const cell = this.origin.cell;
    return cell >= 46 ? 16 : cell >= 30 ? 14 : 12;
  }

  private drawChips(): void {
    const g = this.chipGraphics;
    if (!g) return;
    g.clear();
    const side = this.chipSide();
    const socket = side + 4;
    const font = this.chipFontSize();

    for (const pair of this.session.level.pairs) {
      const color = pairColor(pair.number);
      const done = isPairComplete(pair, this.session.paths[pair.number]);
      const targeting = this.session.dragging && this.session.active === pair.number && !done;
      const hinted = this.hintPair === pair.number;
      const labels = this.endNodes.get(pair.number) ?? [];

      for (let index = 0; index < labels.length; index += 1) {
        const node = labels[index];
        if (!node) continue;
        const center = this.cellCenter(node.cell);

        // Sunken socket under the chip.
        wellRect(
          g,
          center.x - Math.floor(socket / 2),
          center.y - Math.floor(socket / 2),
          socket,
          socket,
          COL.paper,
          { light: COL.frameLight, dark: COL.frameDark, thickness: 1 },
        );

        const x = center.x - Math.floor(side / 2);
        const y = center.y - Math.floor(side / 2);
        if (done) {
          bevelRect(g, x, y, side, side, {
            fill: COL.paper,
            light: color,
            dark: VGA.black,
            thickness: 2,
          });
          if (side >= 20) {
            pixelRect(g, x + 2, y + 2, side - 4, 1, color);
            pixelRect(g, x + 2, y + 2, 1, side - 4, color);
          }
        } else {
          bevelRect(g, x, y, side, side, {
            fill: color,
            light: VGA.white,
            dark: VGA.black,
            thickness: 2,
          });
        }

        if (targeting || hinted) {
          this.drawBrackets(g, center.x, center.y, socket + 4, COL.reward);
        }

        node.label
          .setVisible(side >= 14)
          .setFontSize(font)
          .setColor(hex(done ? color : chipInk(color)))
          .setPosition(center.x, center.y);
      }
    }
  }

  private drawBrackets(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    span: number,
    color: number,
  ): void {
    const half = Math.floor(span / 2);
    const len = Math.max(4, Math.floor(span * 0.22));
    const t = 2;
    const x0 = cx - half;
    const y0 = cy - half;
    const x1 = cx + half;
    const y1 = cy + half;
    pixelRect(g, x0, y0, len, t, color);
    pixelRect(g, x0, y0, t, len, color);
    pixelRect(g, x1 - len, y0, len, t, color);
    pixelRect(g, x1 - t, y0, t, len, color);
    pixelRect(g, x0, y1 - t, len, t, color);
    pixelRect(g, x0, y1 - len, t, len, color);
    pixelRect(g, x1 - len, y1 - t, len, t, color);
    pixelRect(g, x1 - t, y1 - len, t, len, color);
  }

  private updateFx(): void {
    const cursor = this.cursorGraphics;
    if (cursor) {
      cursor.clear();
      if (this.cursorVisible && !this.isFrozen()) {
        const center = this.cellCenter(this.cursor);
        this.drawBrackets(cursor, center.x, center.y, this.origin.cell - 2, COL.cursor);
      }
    }

    const flash = this.flashGraphics;
    if (!flash) return;
    flash.clear().setAlpha(this.flashAlpha);
    const cell = this.flashCell;
    if (!cell || this.flashAlpha <= 0) return;
    const { left, top, cell: size } = this.origin;
    const x = left + cell[1] * size + 1;
    const y = top + cell[0] * size + 1;
    ditherFill(flash, x, y, size - 2, size - 2, VGA.white, VGA.red, DITHER.check50, 4);
    pixelRect(flash, x, y, size - 2, 2, VGA.maroon);
    pixelRect(flash, x, y + size - 4, size - 2, 2, VGA.maroon);
    pixelRect(flash, x, y, 2, size - 2, VGA.maroon);
    pixelRect(flash, x + size - 4, y, 2, size - 2, VGA.maroon);
  }

  /* ---------------------------------- input ---------------------------------- */

  private cellFromPointer(pointer: Phaser.Input.Pointer): Cell | null {
    const { left, top, cell } = this.origin;
    const column = Math.floor((pointer.x - left) / cell);
    const row = Math.floor((pointer.y - top) / cell);
    const size = this.session.level.size;
    if (row < 0 || column < 0 || row >= size || column >= size) return null;
    return [row, column];
  }

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.isFrozen()) return;
    const cell = this.cellFromPointer(pointer);
    if (!cell) return;
    const outcome = this.session.begin(cell);
    if (outcome === "blocked") {
      this.flash(cell);
      this.toast("Blocked cell.");
      this.setStatus("BLOCKED CELL", "bad");
      return;
    }
    if (outcome !== "started") return;
    this.pointerId = pointer.id;
    this.cursorVisible = false;
    this.hintPair = null;
    this.setStatus("DRAWING - RELEASE TO FINISH");
    this.render();
  }

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    if (!this.session.dragging || pointer.id !== this.pointerId) return;
    const cell = this.cellFromPointer(pointer);
    if (!cell) return;
    const outcome = this.session.stepTo(cell);
    if (outcome === "invalid") {
      this.flash(cell);
      this.cameras.main.shake(120, 0.004);
      this.setStatus("CANNOT CROSS OR BLOCK", "bad");
    } else if (outcome === "connected" && !this.session.over) {
      this.setStatus("PAIR LINKED!", "good");
    }
    this.render();
  }

  private onPointerUp(pointer: Phaser.Input.Pointer): void {
    if (!this.session.dragging) return;
    if (this.pointerId !== null && pointer.id !== this.pointerId) return;
    this.pointerId = null;
    this.session.end();
    this.render();
    if (!this.session.over) this.setStatus("DRAG FROM A NUMBER TO ITS TWIN");
  }

  private moveCursor(dr: number, dc: number): void {
    if (this.isFrozen()) return;
    this.cursorVisible = true;
    const size = this.session.level.size;
    this.cursor = [
      Math.max(0, Math.min(size - 1, this.cursor[0] + dr)),
      Math.max(0, Math.min(size - 1, this.cursor[1] + dc)),
    ];
    if (this.session.dragging) this.session.stepTo(this.cursor);
    this.render();
  }

  private padAct(): void {
    if (this.isFrozen()) return;
    this.cursorVisible = true;
    if (this.session.dragging) {
      this.session.end();
      this.render();
      if (!this.session.over) this.setStatus("DRAG FROM A NUMBER TO ITS TWIN");
      return;
    }
    const outcome = this.session.begin(this.cursor);
    if (outcome === "blocked") {
      this.flash(this.cursor);
      this.toast("Blocked cell.");
      this.setStatus("BLOCKED CELL", "bad");
    }
    this.render();
  }

  /* --------------------------------- effects --------------------------------- */

  private flash(cell: Cell): void {
    this.flashCell = cell;
    this.flashAlpha = 1;
    this.flashTween?.stop();
    this.flashTween = this.tweens.add({
      targets: this,
      flashAlpha: 0,
      duration: 320,
      ease: steppedEase,
      onUpdate: () => this.updateFx(),
      onComplete: () => {
        this.flashCell = null;
        this.flashAlpha = 0;
        this.flashTween = null;
        this.updateFx();
      },
    });
  }

  private toast(message: string): void {
    const text = this.toastText;
    const box = this.toastBox;
    if (!text || !box || !message) return;
    this.toastTimer?.remove(false);
    const width = Math.max(120, message.length * 8 + 24);
    const height = 24;
    const x = Math.round(this.scale.width / 2 - width / 2);
    const y = Math.max(6, this.metrics.statusY - height - 8);
    box.clear();
    hardShadow(box, x, y, width, height, 2);
    bevelRect(box, x, y, width, height, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    text
      .setText(message)
      .setPosition(Math.round(this.scale.width / 2), y + Math.floor(height / 2))
      .setVisible(true);
    this.toastTimer = this.time.delayedCall(2200, () => {
      this.toastTimer = null;
      text.setVisible(false);
      box.clear();
    });
  }

  /* ----------------------------------- HUD ----------------------------------- */

  private setStatus(text: string, kind: "info" | "good" | "bad" = "info"): void {
    const color = kind === "good" ? COL.ok : kind === "bad" ? COL.bad : COL.muted;
    this.statusText?.setText(text).setColor(hex(color));
  }

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip("level", levelLabel(session.levelIndex));
    this.shell.setChip("tier", tierLabel(session.level.tier));
    this.shell.setChip("time", formatTime(session.timeSec));
    this.shell.setChip("moves", String(session.moves));
    this.shell.setChip("linked", `${session.linked}/${session.totalPairs}`);
    this.shell.setChip("hints", String(session.hintsUsed));
    this.shell.setChip("best", `\u2605 ${session.totalStars}`);

    const values = [
      String(session.moves),
      formatTime(session.timeSec),
      `${session.linked}/${session.totalPairs}`,
      String(session.hintsUsed),
    ];
    this.wellValues.forEach((text, index) => text.setText(values[index] ?? ""));
    const overTarget = session.timeSec > session.level.targetTimeSec;
    this.wellValues[1]?.setColor(hex(overTarget ? VGA.red : COL.ink));
    this.titleMeta?.setText(
      this.metrics.winW >= 360
        ? `LV ${session.levelIndex} \u00b7 ${session.level.size}x${session.level.size} \u00b7 GOAL ${formatTime(session.level.targetTimeSec)}`
        : `LV ${session.levelIndex} \u00b7 ${session.level.size}x${session.level.size}`,
    );
  }

  private handleWin(result: WinResult): void {
    this.updateHud();
    this.setStatus("ALL PAIRS LINKED!", "good");
    const level = result.level;
    this.time.delayedCall(400, () => {
      if (!this.session.over || this.session.levelIndex !== level) return;
      const stars = "\u2605".repeat(result.stars) + "\u2606".repeat(3 - result.stars);
      const campaignNote =
        level === CAMPAIGN_LEVEL_COUNT ? " Level 100 cleared - endless levels unlocked!" : "";
      const cheatNote = result.cheated ? " Cheat run - one star." : "";
      this.shell.showDialog("result", {
        title: result.best ? "New best!" : result.cheated ? "Solved with cheat" : "Level complete",
        body:
          `${stars}  Level ${level} \u00b7 ${result.moves} moves \u00b7 ${result.hintsUsed} hints \u00b7 ` +
          `${formatTime(result.timeSec)}.${campaignNote}${cheatNote}`,
        actions: [
          { label: "Replay", onClick: () => this.restartLevel() },
          { label: "Next level", variant: "primary", onClick: () => this.nextLevel() },
        ],
      });
    });
  }
}

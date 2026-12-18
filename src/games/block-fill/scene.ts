/*
 * Phaser view for block-fill. All rules live in logic.ts/session.ts; this file
 * draws the OS 9x board - a silver window over a dithered teal desktop, a
 * sunken grid well, dithered VGA paint fields with bevel borders, a yellow
 * bracket stroke cursor and paper HUD wells - and turns pointer, keyboard and
 * pad input into path moves.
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
import { CAMPAIGN_LEVELS } from "./levels";
import { BlockFillSession, formatTime, type WinResult } from "./session";

const C = cartridge("block-fill");

/* OS 9x chrome roles; the board well carries the VGA paint palette. */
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
  well: VGA.black,
  cell: MIX.night,
  grid: MIX.deepGray,
  wall: MIX.inkMuted,
  wallAlt: MIX.deepGray,
  wallLight: VGA.gray,
  wallDark: MIX.deepGray,
  path: C.field,
  pathAlt: C.accent,
  pathLight: C.accent,
  pathDark: C.fieldDeep,
  head: C.accent,
  headLight: VGA.white,
  headDark: C.fieldDeep,
  cursor: C.reward,
  ghost: C.accent,
  start: VGA.green,
  startDeep: MIX.deepGreen,
  startLight: VGA.lime,
  end: VGA.maroon,
  endDeep: MIX.deepMaroon,
  endLight: VGA.red,
  won: VGA.green,
  wonAlt: VGA.lime,
  wonLight: VGA.lime,
  wonDark: MIX.deepGreen,
  ok: VGA.green,
  bad: VGA.maroon,
  toast: 0xffffe1,
} as const;

const DESKTOP_KEY = "block-fill-desktop";
const TITLE_H = 22;
const HUD_LABELS = ["LEVEL", "FILLED", "TIME", "BEST"] as const;

/* 5x7 marker glyphs and the 7x7 title-bar board mark. */
const START_GLYPH = [".XXX.", "X....", "X....", ".XXX.", "....X", "....X", "XXX.."];
const END_GLYPH = ["XXXXX", "X....", "X....", "XXXX.", "X....", "X....", "XXXXX"];
const TITLE_ICON = ["XXXXXXX", "X.....X", "X.XXX.X", "X.XCX.X", "X.XXX.X", "X.....X", "XXXXXXX"];

type StatusKind = "info" | "good" | "bad";

interface BoardMetrics {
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

interface StageMetrics {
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

function defaultStage(): StageMetrics {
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

export interface BlockFillSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class BlockFillScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: BlockFillSceneHooks;
  private readonly session: BlockFillSession;

  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private chrome: Phaser.GameObjects.Graphics | null = null;
  private gridGfx: Phaser.GameObjects.Graphics | null = null;
  private pathGfx: Phaser.GameObjects.Graphics | null = null;
  private hintGfx: Phaser.GameObjects.Graphics | null = null;
  private toastBox: Phaser.GameObjects.Graphics | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private titleText: Phaser.GameObjects.Text | null = null;
  private titleMeta: Phaser.GameObjects.Text | null = null;
  private statusText: Phaser.GameObjects.Text | null = null;
  private readonly wellLabels: Phaser.GameObjects.Text[] = [];
  private readonly wellValues: Phaser.GameObjects.Text[] = [];

  private stage: StageMetrics = defaultStage();
  private metrics: BoardMetrics = { left: 0, top: 0, cell: 32 };
  private statusMessage = "";
  private statusKind: StatusKind = "info";
  private toastMessage = "";
  private toastActive = false;
  private toastTimer: Phaser.Time.TimerEvent | null = null;
  private hintTimer: Phaser.Time.TimerEvent | null = null;
  private hintTween: Phaser.Tweens.Tween | null = null;
  private hintCell: number | null = null;
  private padVisible = false;
  private dragging = false;
  private heldCell = -1;

  constructor(shell: GameShell, hooks: BlockFillSceneHooks) {
    super("block-fill");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new BlockFillSession({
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
        this.scale.width,
        this.scale.height,
        patternTexture(this, DESKTOP_KEY, COL.desktop, COL.desktopDeep, DITHER.check50, 2),
      )
      .setOrigin(0, 0)
      .setDepth(-1);
    this.chrome = this.add.graphics().setDepth(0);
    this.gridGfx = this.add.graphics().setDepth(1);
    this.pathGfx = this.add.graphics().setDepth(2);
    this.hintGfx = this.add.graphics().setDepth(3);
    this.toastBox = this.add.graphics().setDepth(20);

    this.titleText = this.add
      .text(0, 0, "BLOCK FILL", pixelTextStyle(12, hex(COL.titleInk), { bold: true }))
      .setOrigin(0, 0.5);
    this.titleMeta = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.titleInk)))
      .setOrigin(1, 0.5);

    for (const label of HUD_LABELS) {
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
      .setDepth(21)
      .setVisible(false);

    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.clearHint();
      this.toastTimer?.remove(false);
      this.toastTimer = null;
      this.input.keyboard?.removeAllListeners();
    });
    this.updateHud();
  }

  update(): void {
    this.session.tick();
    if (this.shell.consumePress(0, "up")) this.directionMove(0, -1);
    if (this.shell.consumePress(0, "down")) this.directionMove(0, 1);
    if (this.shell.consumePress(0, "left")) this.directionMove(-1, 0);
    if (this.shell.consumePress(0, "right")) this.directionMove(1, 0);
    if (this.shell.consumePress(0, "undo")) this.undoMove();
  }

  /* ------------------------------ public actions ----------------------------- */

  get ghostOn(): boolean {
    return this.session.ghost;
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.resetLocal();
    this.session.restart();
    this.rebuild();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.resetLocal();
    this.session.next();
    this.rebuild();
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.resetLocal();
    this.session.newGame();
    this.rebuild();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.shell.hideDialog("result");
    this.resetLocal();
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
    this.session.pause(paused);
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  undoMove(): void {
    if (this.shell.isPaused()) return;
    if (this.shell.isDialogOpen("result")) this.shell.hideDialog("result");
    if (this.shell.isDialogOpen()) return;
    if (this.session.undo()) this.drawPath();
    this.updateHud();
  }

  /* ---------------------------------- cheats --------------------------------- */

  toggleGhostCheat(): void {
    this.session.toggleGhost();
    this.drawPath();
    this.updateHud();
  }

  hintCheat(): void {
    this.showHint();
  }

  solveCheat(): void {
    if (!this.session.solve()) {
      this.toast("Dead end - undo a few steps");
      return;
    }
    this.drawPath();
    this.updateHud();
  }

  clearCheat(): void {
    this.clearHint();
    this.session.clearPath();
    this.drawPath();
    this.updateHud();
  }

  skipCheat(): void {
    this.shell.hideDialog("result");
    this.resetLocal();
    this.session.skip();
    this.rebuild();
  }

  /* ---------------------------------- layout --------------------------------- */

  private layout(): void {
    const width = this.scale.width;
    const height = this.scale.height;

    const padVisible =
      typeof matchMedia === "function" &&
      (matchMedia("(pointer: coarse)").matches ||
        matchMedia("(max-width: 639px)").matches ||
        matchMedia("(max-height: 480px)").matches);
    this.shell.setPadsVisible(padVisible);
    this.padVisible = padVisible;
    // The shared touch pad sits below the stage on coarse pointers.
    const padBand = padVisible ? Math.min(150, Math.max(84, Math.round(height * 0.18))) : 8;

    const margin = Math.max(6, Math.min(14, Math.round(width * 0.015)));
    const availH = Math.max(200, height - padBand - margin * 2);
    const winW = Math.max(260, Math.min(width - margin * 2, 720));
    const winH = Math.min(availH, 640);
    const winX = Math.round((width - winW) / 2);
    const winY = Math.round(margin + (availH - winH) / 2);

    const titleX = winX + 4;
    const titleY = winY + 4;
    const titleW = winW - 8;
    const innerX = winX + 10;
    const innerY = titleY + TITLE_H + 10;
    const innerW = winW - 20;
    const innerH = Math.max(100, winY + winH - 10 - innerY);

    const compact = innerH < 300;
    const hudH = compact ? 36 : 44;
    const statusH = compact ? 18 : 22;
    const gap = Math.max(6, Math.min(10, Math.round(innerH * 0.02)));
    const hudY = innerY;
    const statusY = innerY + innerH - statusH;
    const trayX = innerX;
    const trayY = hudY + hudH + gap;
    const trayW = innerW;
    const trayH = Math.max(60, statusY - gap - trayY);

    const wellGap = 6;
    const wellW = Math.floor((innerW - wellGap * 3) / 4);
    const wells: WellBox[] = [];
    for (let index = 0; index < HUD_LABELS.length; index += 1) {
      wells.push({ x: innerX + index * (wellW + wellGap), y: hudY, w: wellW, h: hudH });
    }

    const level = this.session.level;
    const boardPad = 8;
    const cell = Math.max(
      8,
      Math.min(
        56,
        Math.floor(
          Math.min(
            (trayW - boardPad * 2) / level.width,
            (trayH - boardPad * 2) / level.height,
          ),
        ),
      ),
    );
    const boardW = cell * level.width;
    const boardH = cell * level.height;
    this.metrics = {
      left: trayX + Math.round((trayW - boardW) / 2),
      top: trayY + Math.round((trayH - boardH) / 2),
      cell,
    };

    this.stage = {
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

    this.titleText?.setPosition(titleX + 18, titleY + Math.floor(TITLE_H / 2));
    this.titleMeta?.setPosition(titleX + titleW - 6, titleY + Math.floor(TITLE_H / 2));
    this.titleMeta?.setVisible(titleW >= 190);

    this.wellLabels.forEach((text, index) => {
      const well = wells[index];
      text.setVisible(Boolean(well));
      if (well) text.setPosition(well.x + 6, well.y + 5);
    });
    this.wellValues.forEach((text, index) => {
      const well = wells[index];
      text.setVisible(Boolean(well));
      if (!well) return;
      const large = well.w >= 84 && hudH >= 40;
      text.setFontSize(large ? 24 : 16);
      text.setPosition(well.x + 6, well.y + (large ? 17 : 15));
    });
    this.statusText?.setPosition(innerX + 8, statusY + Math.floor(statusH / 2));

    this.drawChrome();
    this.drawGrid();
    this.drawPath();
    this.drawHint();
    this.applyStatus();
    this.positionToast();
  }

  private cellRect(cell: number): { x: number; y: number; size: number } {
    const { left, top, cell: size } = this.metrics;
    const width = this.session.level.width;
    return {
      x: left + (cell % width) * size,
      y: top + Math.floor(cell / width) * size,
      size,
    };
  }

  private cellCenter(cell: number): { x: number; y: number } {
    const rect = this.cellRect(cell);
    return { x: rect.x + Math.floor(rect.size / 2), y: rect.y + Math.floor(rect.size / 2) };
  }

  /* -------------------------------- rendering -------------------------------- */

  private drawChrome(): void {
    const g = this.chrome;
    if (!g) return;
    const m = this.stage;
    g.clear();
    this.desktop?.setPosition(0, 0).setSize(m.width, m.height);

    // Silver application window: hard shadow, raised frame, inner highlight.
    hardShadow(g, m.winX + 2, m.winY + 2, m.winW, m.winH, 3);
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

    // Navy title bar with a stamped board mark and a groove underneath.
    pixelRect(g, m.titleX, m.titleY, m.titleW, TITLE_H, COL.title);
    pixelRect(g, m.titleX, m.titleY + TITLE_H - 1, m.titleW, 1, COL.titleDeep);
    pixelRect(g, m.titleX, m.titleY + TITLE_H, m.titleW, 1, COL.frameDark);
    pixelRect(g, m.titleX, m.titleY + TITLE_H + 1, m.titleW, 1, COL.frameLight);
    stampSprite(
      g,
      TITLE_ICON,
      { X: COL.titleInk, C: COL.head },
      m.titleX + 9,
      m.titleY + Math.floor(TITLE_H / 2),
      1,
    );

    // Paper HUD wells: level, filled, time and best.
    for (const well of m.wells) {
      wellRect(g, well.x, well.y, well.w, well.h, COL.paper, {
        light: COL.frameLight,
        dark: COL.frameDark,
        thickness: 2,
      });
    }

    // Board tray: a sunken black well with a faint navy weave in the margin.
    wellRect(g, m.trayX, m.trayY, m.trayW, m.trayH, COL.well, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 3,
    });
    ditherFill(
      g,
      m.trayX + 3,
      m.trayY + 3,
      m.trayW - 6,
      m.trayH - 6,
      COL.well,
      COL.titleDeep,
      DITHER.check25,
      4,
    );

    // Status line under the tray.
    wellRect(g, m.innerX, m.statusY, m.innerW, m.statusH, COL.paper, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
  }

  private drawGrid(): void {
    const g = this.gridGfx;
    if (!g) return;
    g.clear();
    const { left, top, cell } = this.metrics;
    const level = this.session.level;
    const boardW = cell * level.width;
    const boardH = cell * level.height;
    if (boardW <= 0 || boardH <= 0) return;

    const walls = new Set(level.walls);
    const thickness = cell >= 20 ? 2 : 1;

    // One dark field, then every cell inset by a seam.
    pixelRect(g, left, top, boardW, boardH, COL.grid);

    for (let index = 0; index < level.width * level.height; index += 1) {
      const x = left + (index % level.width) * cell;
      const y = top + Math.floor(index / level.width) * cell;

      if (walls.has(index)) {
        ditherFill(g, x, y, cell, cell, COL.wall, COL.wallAlt, DITHER.check50, 2);
        bevelRect(g, x, y, cell, cell, {
          light: COL.wallLight,
          dark: COL.wallDark,
          thickness,
        });
        if (cell >= 18) {
          const inset = Math.max(3, Math.round(cell * 0.28));
          pixelLine(g, x + inset, y + inset, x + cell - inset, y + cell - inset, COL.wallDark, 1);
          pixelLine(g, x + cell - inset, y + inset, x + inset, y + cell - inset, COL.wallDark, 1);
        }
        continue;
      }

      const isStart = index === level.start;
      const isEnd = index === level.end;
      pixelRect(g, x + 1, y + 1, cell - 2, cell - 2, isStart ? COL.start : isEnd ? COL.end : COL.cell);
      if (isStart || isEnd) {
        bevelRect(g, x + 1, y + 1, cell - 2, cell - 2, {
          light: isStart ? COL.startLight : COL.endLight,
          dark: isStart ? COL.startDeep : COL.endDeep,
          thickness: 1,
        });
      } else if (cell >= 14) {
        const dot = Math.max(2, Math.floor(cell / 12));
        const offset = Math.floor(cell / 2) - Math.floor(dot / 2);
        pixelRect(g, x + offset, y + offset, dot, dot, COL.grid);
      }
    }
  }

  private drawPath(): void {
    const g = this.pathGfx;
    if (!g) return;
    g.clear();
    const path = this.session.path;
    const won = this.session.phase === "won";

    if (this.session.ghost) this.drawGhost(g);

    if (path.length > 0) {
      const base = won ? COL.won : COL.path;
      const alt = won ? COL.wonAlt : COL.pathAlt;
      const light = won ? COL.wonLight : COL.pathLight;
      const dark = won ? COL.wonDark : COL.pathDark;

      for (const index of path) {
        const { x, y, size } = this.cellRect(index);
        ditherFill(g, x + 1, y + 1, size - 2, size - 2, base, alt, DITHER.check25, 2);
        bevelRect(g, x + 1, y + 1, size - 2, size - 2, { light, dark, thickness: 1 });
      }

      // A 2px stroke through the cell centres keeps the fill one figure.
      for (let position = 1; position < path.length; position += 1) {
        const from = path[position - 1];
        const to = path[position];
        if (from === undefined || to === undefined) continue;
        const a = this.cellCenter(from);
        const b = this.cellCenter(to);
        pixelLine(g, a.x, a.y, b.x, b.y, won ? COL.wonLight : COL.head, 2);
      }

      const head = path[path.length - 1];
      if (head !== undefined) {
        const { x, y, size } = this.cellRect(head);
        pixelRect(g, x + 2, y + 2, size - 4, size - 4, won ? COL.wonLight : COL.head);
        bevelRect(g, x + 2, y + 2, size - 4, size - 4, {
          light: won ? VGA.white : COL.headLight,
          dark: won ? COL.won : COL.headDark,
          thickness: 1,
        });
        this.drawBrackets(g, x, y, size, COL.cursor);
      }
    }

    this.drawMarkers(g);
  }

  /** Corner-L brackets around the active cell, the puzzle's cursor idiom. */
  private drawBrackets(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    size: number,
    color: number,
  ): void {
    const t = 2;
    const inset = 2;
    const len = Math.max(4, Math.min(Math.floor(size / 3), 10));
    const x0 = x + inset;
    const y0 = y + inset;
    const x1 = x + size - inset;
    const y1 = y + size - inset;
    pixelRect(g, x0, y0, len, t, color);
    pixelRect(g, x0, y0, t, len, color);
    pixelRect(g, x1 - len, y0, len, t, color);
    pixelRect(g, x1 - t, y0, t, len, color);
    pixelRect(g, x0, y1 - t, len, t, color);
    pixelRect(g, x0, y1 - len, t, len, color);
    pixelRect(g, x1 - len, y1 - t, len, t, color);
    pixelRect(g, x1 - t, y1 - len, t, len, color);
  }

  private drawMarkers(g: Phaser.GameObjects.Graphics): void {
    const level = this.session.level;
    const scale = Math.max(1, Math.floor(this.metrics.cell / 10));

    if (!level.walls.includes(level.start)) {
      const { x, y } = this.cellCenter(level.start);
      stampSprite(g, START_GLYPH, { X: VGA.black }, x + 1, y + 1, scale);
      stampSprite(g, START_GLYPH, { X: VGA.white }, x, y, scale);
    }
    if (!level.walls.includes(level.end)) {
      const { x, y } = this.cellCenter(level.end);
      stampSprite(g, END_GLYPH, { X: VGA.black }, x + 1, y + 1, scale);
      stampSprite(g, END_GLYPH, { X: VGA.white }, x, y, scale);
    }
  }

  private drawGhost(g: Phaser.GameObjects.Graphics): void {
    const solution = this.session.level.solution;
    if (solution.length < 2) return;
    const level = this.session.level;
    const inPath = new Set(this.session.path);
    for (const index of solution) {
      if (inPath.has(index)) continue;
      const { x, y, size } = this.cellRect(index);
      const inset = Math.max(3, Math.round(size * 0.2));
      const base = index === level.start ? COL.start : index === level.end ? COL.end : COL.cell;
      ditherFill(
        g,
        x + inset,
        y + inset,
        size - inset * 2,
        size - inset * 2,
        base,
        COL.ghost,
        DITHER.check25,
        2,
      );
    }
  }

  private drawHint(): void {
    const g = this.hintGfx;
    if (!g) return;
    g.clear();
    if (this.hintCell === null) return;
    const { x, y, size } = this.cellRect(this.hintCell);
    this.drawBrackets(g, x, y, size, COL.cursor);
    this.drawBrackets(g, x + 2, y + 2, size - 4, COL.cursor);
  }

  /* ---------------------------------- input ---------------------------------- */

  private bindInput(): void {
    this.input.mouse?.disableContextMenu();
    this.input.on("pointerdown", (pointer: Phaser.Input.Pointer) => this.onPointerDown(pointer));
    this.input.on("pointermove", (pointer: Phaser.Input.Pointer) => this.onPointerMove(pointer));
    this.input.on("pointerup", () => this.onPointerUp());
    this.input.on("pointerupoutside", () => this.onPointerUp());

    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    keyboard.on("keydown-LEFT", () => this.directionMove(-1, 0));
    keyboard.on("keydown-RIGHT", () => this.directionMove(1, 0));
    keyboard.on("keydown-UP", () => this.directionMove(0, -1));
    keyboard.on("keydown-DOWN", () => this.directionMove(0, 1));
    keyboard.on("keydown-BACKSPACE", (event: KeyboardEvent) => {
      event.preventDefault();
      this.undoMove();
    });
    keyboard.on("keydown-DELETE", () => this.undoMove());
    keyboard.on("keydown-R", () => {
      if (!this.shell.isPaused() && (!this.shell.isDialogOpen() || this.shell.isDialogOpen("result"))) {
        this.restartLevel();
      }
    });
    keyboard.on("keydown-N", () => {
      if (this.session.over && !this.shell.isDialogOpen()) this.nextLevel();
    });
    keyboard.on("keydown-H", () => this.toggleHelp());
    keyboard.on("keydown-C", () => this.toggleCheats());
    keyboard.addCapture("UP,DOWN,LEFT,RIGHT,BACKSPACE,DELETE");
  }

  private cellAt(x: number, y: number): number {
    const { left, top, cell } = this.metrics;
    const col = Math.floor((x - left) / cell);
    const row = Math.floor((y - top) / cell);
    const level = this.session.level;
    if (col < 0 || row < 0 || col >= level.width || row >= level.height) return -1;
    return row * level.width + col;
  }

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    if (!this.guardInput()) return;
    const cell = this.cellAt(pointer.x, pointer.y);
    if (cell < 0) return;
    this.dragging = true;
    this.heldCell = cell;
    const path = this.session.path;
    const position = path.indexOf(cell);
    if (position >= 0) {
      if (position < path.length - 1 && this.session.rewind(position)) this.drawPath();
      return;
    }
    this.tryDrag(cell);
  }

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    if (!this.dragging) return;
    const cell = this.cellAt(pointer.x, pointer.y);
    if (cell < 0 || cell === this.heldCell) return;
    this.heldCell = cell;
    this.tryDrag(cell);
  }

  private onPointerUp(): void {
    this.dragging = false;
    this.heldCell = -1;
  }

  /** Click/drag a cell: extend, undo one step, or bridge a fast drag. */
  private tryDrag(cell: number): void {
    if (!this.guardInput() || this.session.phase !== "playing") return;
    const level = this.session.level;
    const path = this.session.path;
    if (path.length === 0) {
      if (cell === level.start) this.applyExtend(cell);
      return;
    }
    const head = path[path.length - 1];
    if (head === undefined || cell === head) return;
    if (path.length > 1 && cell === path[path.length - 2]) {
      if (this.session.undo()) this.drawPath();
      return;
    }
    if (this.applyExtend(cell)) return;

    /* Fast drags can skip cells: walk the straight line one cell at a time. */
    const headX = head % level.width;
    const headY = Math.floor(head / level.width);
    const targetX = cell % level.width;
    const targetY = Math.floor(cell / level.width);
    if (headX !== targetX && headY !== targetY) return;
    const stepX = Math.sign(targetX - headX);
    const stepY = Math.sign(targetY - headY);
    let x = headX;
    let y = headY;
    while (x !== targetX || y !== targetY) {
      x += stepX;
      y += stepY;
      if (!this.applyExtend(y * level.width + x)) return;
    }
  }

  private applyExtend(cell: number): boolean {
    if (!this.session.extend(cell)) return false;
    this.clearHint();
    this.drawPath();
    return true;
  }

  /** Arrow keys / D-pad move relative to the path head, like the legacy game. */
  private directionMove(dx: number, dy: number): void {
    if (!this.guardInput()) return;
    const level = this.session.level;
    const path = this.session.path;
    if (path.length === 0) {
      this.applyExtend(level.start);
      return;
    }
    const head = path[path.length - 1];
    if (head === undefined) return;
    const x = (head % level.width) + dx;
    const y = Math.floor(head / level.width) + dy;
    if (x < 0 || y < 0 || x >= level.width || y >= level.height) return;
    const cell = y * level.width + x;
    if (path.length > 1 && cell === path[path.length - 2]) {
      if (this.session.undo()) this.drawPath();
      return;
    }
    this.applyExtend(cell);
  }

  private guardInput(): boolean {
    return !this.shell.isPaused() && !this.shell.isDialogOpen();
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

  /* ---------------------------------- hint ----------------------------------- */

  private showHint(): void {
    this.clearHint();
    if (!this.hintGfx) return;
    const next = this.session.hint();
    if (next === null) {
      this.toast("Dead end - undo a few steps");
      this.setStatus("DEAD END - UNDO A FEW STEPS", "bad");
      return;
    }
    this.hintCell = next;
    this.drawHint();
    this.setStatus("HINT: NEXT CELL MARKED");
    this.hintTween = this.tweens.add({
      targets: this.hintGfx,
      alpha: 0.25,
      duration: 380,
      yoyo: true,
      repeat: 3,
      ease: (t: number) => Math.floor(t * 4) / 4,
      onComplete: () => {
        this.hintTween = null;
        this.hintGfx?.setAlpha(1);
      },
    });
    this.hintTimer = this.time.delayedCall(2800, () => {
      this.hintTimer = null;
      this.clearHint();
    });
  }

  private clearHint(): void {
    const hadHint = this.hintCell !== null;
    this.hintTimer?.remove(false);
    this.hintTimer = null;
    this.hintTween?.stop();
    this.hintTween = null;
    this.hintCell = null;
    this.hintGfx?.clear();
    this.hintGfx?.setAlpha(1);
    if (hadHint) this.setStatus(this.defaultStatus());
  }

  /* ---------------------------------- HUD ------------------------------------ */

  private defaultStatus(): string {
    if (this.session.phase === "won") return "STROKE COMPLETE - N FOR NEXT";
    if (this.session.ghost) return "SOLUTION GHOST ON";
    return this.padVisible ? "DRAG TO FILL - UNDO ON THE PAD" : "DRAG TO FILL - BACKSPACE UNDO";
  }

  private setStatus(message: string, kind: StatusKind = "info"): void {
    this.statusMessage = message;
    this.statusKind = kind;
    this.applyStatus();
  }

  private applyStatus(): void {
    if (!this.statusText) return;
    const max = Math.max(10, Math.floor((this.stage.innerW - 16) / 7.2));
    const shown =
      this.statusMessage.length > max
        ? `${this.statusMessage.slice(0, Math.max(1, max - 2))}..`
        : this.statusMessage;
    const color = this.statusKind === "good" ? COL.ok : this.statusKind === "bad" ? COL.bad : COL.muted;
    this.statusText.setText(shown).setColor(hex(color));
  }

  private updateHud(): void {
    const session = this.session;
    const levelText =
      session.levelIndex > 100 ? `${session.levelIndex}/\u221e` : `${session.levelIndex}/100`;
    const filledText = `${session.path.length}/${session.level.free}`;
    const timeText = formatTime(session.timeSec);
    const bestText = session.best ? String(session.best.score) : "\u2014";

    this.shell.setChip("level", levelText);
    this.shell.setChip("filled", filledText);
    this.shell.setChip("time", timeText);
    this.shell.setChip("best", bestText);
    this.shell.setChip(
      "status",
      session.phase === "won" ? "WON" : session.ghost ? "GHOST" : "PLAYING",
    );

    const values = [levelText, filledText, timeText, bestText];
    this.wellValues.forEach((text, index) => text.setText(values[index] ?? ""));
    this.titleMeta?.setText(
      `LV ${session.levelIndex} \u00b7 ${session.level.width}x${session.level.height}`,
    );
    this.setStatus(this.defaultStatus(), session.phase === "won" ? "good" : "info");
  }

  private toast(message: string): void {
    this.toastMessage = message;
    this.toastActive = true;
    this.toastTimer?.remove(false);
    this.toastTimer = null;
    this.drawToast();
    this.toastText?.setText(this.toastCaption()).setVisible(true).setAlpha(1);
    this.toastTimer = this.time.delayedCall(2200, () => {
      this.toastTimer = null;
      this.toastActive = false;
      this.toastText?.setVisible(false);
      this.toastBox?.clear();
    });
  }

  private toastCaption(): string {
    const max = Math.max(8, Math.floor((this.stage.innerW - 24) / 7.2));
    return this.toastMessage.length > max
      ? `${this.toastMessage.slice(0, Math.max(1, max - 2))}..`
      : this.toastMessage;
  }

  private drawToast(): void {
    const box = this.toastBox;
    const text = this.toastText;
    if (!box || !text) return;
    const m = this.stage;
    const width = Math.max(120, Math.min(m.innerW, this.toastCaption().length * 8 + 28));
    const height = 24;
    const x = Math.round(m.innerX + (m.innerW - width) / 2);
    const y = Math.round(m.statusY - height - 6);
    box.clear();
    hardShadow(box, x, y, width, height, 2);
    bevelRect(box, x, y, width, height, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    pixelRect(box, x + 3, y + 3, width - 6, height - 6, COL.toast);
    text.setPosition(x + Math.floor(width / 2), y + Math.floor(height / 2));
  }

  private positionToast(): void {
    if (this.toastActive) this.drawToast();
  }

  /* --------------------------------- result ---------------------------------- */

  private handleWin(result: WinResult): void {
    this.updateHud();
    this.time.delayedCall(400, () => {
      if (this.session.phase !== "won" || this.session.levelIndex !== result.level) return;
      const title = result.cheated
        ? "Level cleared (cheat)"
        : result.campaignComplete
          ? "Campaign complete!"
          : result.best
            ? "New best!"
            : "Level complete";
      const suffix = result.cheated ? " Cheat run: no best saved." : "";
      this.shell.showDialog("result", {
        title,
        body:
          `Level ${result.level} - ${this.session.level.free} cells - ${formatTime(result.timeSec)} - ` +
          `score ${result.score}.${suffix}`,
        actions: [
          { label: "Replay", onClick: () => this.restartLevel() },
          {
            label: result.campaignComplete ? "Start endless" : "Next level",
            variant: "primary",
            onClick: () => this.nextLevel(),
          },
        ],
      });
    });
  }

  /* -------------------------------- lifecycle -------------------------------- */

  private resetLocal(): void {
    this.dragging = false;
    this.heldCell = -1;
    this.clearHint();
    this.toastTimer?.remove(false);
    this.toastTimer = null;
    this.toastActive = false;
    this.toastText?.setVisible(false);
    this.toastBox?.clear();
  }

  private rebuild(): void {
    this.layout();
    this.updateHud();
  }
}

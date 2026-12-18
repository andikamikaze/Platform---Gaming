/*
 * Phaser view for Shikaku. All rules live in logic.ts/session.ts; this file
 * draws the OS 9x puzzle window - a silver frame on a dithered teal desktop,
 * a sunken paper grid well with 2px seams, beveled clue chips, dithered box
 * regions and HUD wells - and turns pointer/keyboard/pad input into session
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
import { type Rect, clueInRect, sameRect, validateRect } from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { ShikakuSession, formatTime, levelLabel, type WinResult } from "./session";

const C = cartridge("shikaku");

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
  seam: VGA.gray,
  title: VGA.navy,
  titleDeep: MIX.deepNavy,
  titleInk: VGA.white,
  chip: VGA.silver,
  active: VGA.yellow,
  conflict: VGA.maroon,
  conflictLight: VGA.red,
  ok: VGA.green,
  okLight: VGA.lime,
  okDeep: MIX.deepGreen,
  hint: C.accent,
} as const;

const DESKTOP_KEY = "shikaku-desktop";
const TITLE_H = 22;
const HUD_LABELS = ["BOXES", "TIME", "MOVES", "SCORE", "BEST"] as const;

/** Tiny tiled-box emblem stamped into the title bar. */
const TITLE_ICON: readonly string[] = ["#####", "#...#", "#.#.#", "#...#", "#####"];

/** Four-frame stepped ease; the design system has no smooth curves. */
const steppedEase = (t: number): number => Math.floor(t * 3) / 3;

interface Cell {
  r: number;
  c: number;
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
  gridX: number;
  gridY: number;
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
    hudH: 44,
    wells: [],
    boardX: 0,
    boardY: 0,
    boardW: 800,
    boardH: 400,
    gridX: 0,
    gridY: 0,
    cell: 24,
    statusY: 0,
    statusH: 22,
  };
}

type StatusKind = "info" | "bad";

interface FlashState {
  rect: Rect;
  step: number;
}

export interface ShikakuSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

/** Phaser view for Shikaku; rules and campaign state live in logic/session. */
export class ShikakuScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: ShikakuSceneHooks;
  private readonly session: ShikakuSession;

  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private chromeGfx: Phaser.GameObjects.Graphics | null = null;
  private boardGfx: Phaser.GameObjects.Graphics | null = null;
  private chipGfx: Phaser.GameObjects.Graphics | null = null;
  private hudGfx: Phaser.GameObjects.Graphics | null = null;
  private placedGraphics: Phaser.GameObjects.Graphics | null = null;
  private ghostGraphics: Phaser.GameObjects.Graphics | null = null;
  private fxGfx: Phaser.GameObjects.Graphics | null = null;

  private readonly clueTexts: Phaser.GameObjects.Text[] = [];
  private readonly hudLabels: Phaser.GameObjects.Text[] = [];
  private readonly hudValues: Phaser.GameObjects.Text[] = [];
  private titleText: Phaser.GameObjects.Text | null = null;
  private titleMeta: Phaser.GameObjects.Text | null = null;
  private statusText: Phaser.GameObjects.Text | null = null;

  private statusMessage = "";
  private statusKind: StatusKind = "info";
  private toastTimer: Phaser.Time.TimerEvent | null = null;
  private flashState: FlashState | null = null;

  private origin: BoardOrigin = { left: 0, top: 0, cell: 48 };
  private metrics: BoardMetrics = defaultMetrics();
  private cursor: Cell = { r: 0, c: 0 };
  private cursorVisible = false;
  private pending: Cell | null = null;
  private dragAnchor: Cell | null = null;
  private dragging = false;
  private preview: Rect | null = null;
  private hint: Rect | null = null;
  private eraseHover: Rect | null = null;
  private eraseMode = false;
  private showSolution = false;

  constructor(shell: GameShell, hooks: ShikakuSceneHooks) {
    super("shikaku");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new ShikakuSession({
      onWin: (result) => this.handleWin(result),
      onHud: () => this.updateHud(),
      onToast: (message) => this.toast(message),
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

    this.chromeGfx = this.add.graphics().setDepth(0);
    this.boardGfx = this.add.graphics().setDepth(0);
    this.ghostGraphics = this.add.graphics().setDepth(1);
    this.placedGraphics = this.add.graphics().setDepth(2);
    this.chipGfx = this.add.graphics().setDepth(3);
    this.hudGfx = this.add.graphics().setDepth(3);
    this.fxGfx = this.add.graphics().setDepth(5);

    this.titleText = this.add
      .text(0, 0, "SHIKAKU.EXE", pixelTextStyle(12, hex(COL.titleInk), { bold: true }))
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

    this.statusText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.muted), { bold: true }))
      .setOrigin(0, 0.5)
      .setDepth(4);

    this.rebuildClues();
    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.toastTimer?.remove(false);
      this.input.keyboard?.removeAllListeners();
    });
    this.updateHud();
  }

  update(): void {
    this.session.pause(this.shell.isPaused() || this.shell.isDialogOpen());
    this.session.tick();

    const directions: Array<[string, number, number]> = [
      ["up", -1, 0],
      ["down", 1, 0],
      ["left", 0, -1],
      ["right", 0, 1],
    ];
    for (const [control, dr, dc] of directions) {
      if (this.shell.consumePress(0, control)) this.moveCursor(dr, dc);
    }
    if (this.shell.consumePress(0, "act")) this.padSet();
    if (this.shell.consumePress(0, "undo")) this.undo();
    if (this.shell.consumePress(0, "erase")) this.toggleErase();
    if (this.shell.consumePress(0, "hint")) this.hintCheat();
    if (this.shell.consumePress(0, "clear")) this.clearBoard();
  }

  /* ------------------------------ public actions ----------------------------- */

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.session.restart();
    this.rebuild();
  }

  /** Pause menu: wipe progress and start over at level 1. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.session.newGame();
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
    this.refreshStatus();
  }

  undo(): void {
    if (this.isFrozen()) return;
    if (!this.session.undo()) return;
    this.clearTransient();
    this.renderBoard();
  }

  clearBoard(): void {
    if (this.isFrozen()) return;
    if (!this.session.clear()) return;
    this.clearTransient();
    this.renderBoard();
  }

  toggleErase(): void {
    if (this.isFrozen()) return;
    this.eraseMode = !this.eraseMode;
    this.cancelDraw();
    this.eraseHover = null;
    this.toast(this.eraseMode ? "Erase mode: tap one of your boxes." : "Erase mode off.");
    this.updateFx();
  }

  toggleSolution(): void {
    this.showSolution = !this.showSolution;
    this.renderGhost();
    this.toast(this.showSolution ? "Solution overlay on." : "Solution overlay off.");
  }

  hintCheat(): void {
    if (this.isFrozen()) return;
    const rect = this.session.hint();
    if (!rect) return;
    this.hint = rect;
    this.updateFx();
  }

  stepCheat(): void {
    if (this.isFrozen()) return;
    if (!this.session.stepCheat()) return;
    this.hint = null;
    this.renderBoard();
  }

  solveCheat(): void {
    if (this.isFrozen()) return;
    this.session.solveCheat();
    this.renderBoard();
  }

  skipCheat(): void {
    if (this.shell.isPaused()) return;
    this.shell.hideDialog("result");
    this.session.skip();
    this.rebuild();
  }

  /* -------------------------------- lifecycle -------------------------------- */

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.session.over;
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
    keyboard?.on("keydown-ENTER", () => this.padSet());
    keyboard?.on("keydown-SPACE", (event: KeyboardEvent) => {
      event.preventDefault();
      this.padSet();
    });
    keyboard?.on("keydown-U", () => this.undo());
    keyboard?.on("keydown-B", () => this.clearBoard());
    keyboard?.on("keydown-X", () => this.toggleErase());
    keyboard?.on("keydown-I", () => this.hintCheat());
    keyboard?.on("keydown-N", () => {
      if (this.session.over) this.nextLevel();
    });
    keyboard?.on("keydown-R", () => this.restartLevel());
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
    const cols = this.session.level.w;
    const rows = this.session.level.h;
    if (cols < 1 || rows < 1) return;

    const padVisible =
      typeof matchMedia === "function" &&
      (matchMedia("(pointer: coarse)").matches ||
        matchMedia("(max-width: 639px)").matches ||
        matchMedia("(max-height: 480px)").matches);
    this.shell.setPadsVisible(padVisible);
    // The shared touch pad sits below the stage on coarse pointers.
    const padBand = padVisible ? Math.min(150, Math.max(84, Math.round(height * 0.18))) : 8;

    const margin = Math.max(6, Math.min(14, Math.round(width * 0.015)));
    const windowAvailH = Math.max(200, height - padBand - margin * 2);
    const winW = Math.max(240, Math.min(width - margin * 2, 760));
    const winH = Math.min(windowAvailH, 640);
    const winX = Math.round((width - winW) / 2);
    const winY = Math.round(margin + (windowAvailH - winH) / 2);

    const titleX = winX + 4;
    const titleY = winY + 4;
    const titleW = winW - 8;
    const innerX = winX + 10;
    const innerY = titleY + TITLE_H + 10;
    const innerW = winW - 20;
    const innerH = Math.max(100, winY + winH - 10 - innerY);

    const compact = innerH < 320;
    const hudH = compact ? 36 : 44;
    const statusH = compact ? 18 : 22;
    const gap = Math.max(6, Math.min(10, Math.round(innerH * 0.02)));
    const hudY = innerY;
    const statusY = innerY + innerH - statusH;
    const boardX = innerX;
    const boardY = hudY + hudH + gap;
    const boardW = innerW;
    const boardH = Math.max(60, statusY - gap - boardY);

    const wellGap = 6;
    const wellCount = innerW >= 560 ? 5 : innerW >= 420 ? 4 : 3;
    const wellW = Math.floor((innerW - wellGap * (wellCount - 1)) / wellCount);
    const wells: WellBox[] = [];
    for (let index = 0; index < wellCount; index += 1) {
      wells.push({ x: innerX + index * (wellW + wellGap), y: hudY, w: wellW, h: hudH });
    }

    const inset = 8;
    const cell = Math.max(
      12,
      Math.floor(Math.min((boardW - inset * 2) / cols, (boardH - inset * 2) / rows, 72)),
    );
    const gridW = cell * cols;
    const gridH = cell * rows;
    const gridX = boardX + Math.round((boardW - gridW) / 2);
    const gridY = boardY + Math.round((boardH - gridH) / 2);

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
      gridX,
      gridY,
      cell,
      statusY,
      statusH,
    };
    this.origin = { left: gridX, top: gridY, cell };

    this.titleText?.setPosition(titleX + 18, titleY + Math.floor(TITLE_H / 2));
    this.titleMeta?.setPosition(titleX + titleW - 6, titleY + Math.floor(TITLE_H / 2));

    this.hudLabels.forEach((text, index) => {
      const well = wells[index];
      text.setVisible(Boolean(well));
      if (well) text.setPosition(well.x + 6, well.y + (hudH >= 40 ? 5 : 4));
    });
    this.hudValues.forEach((text, index) => {
      const well = wells[index];
      text.setVisible(Boolean(well));
      if (!well) return;
      text.setFontSize(hudH >= 40 ? 24 : 16);
      text.setPosition(well.x + 6, well.y + (hudH >= 40 ? 17 : 15));
    });
    this.statusText?.setPosition(innerX + 8, statusY + Math.floor(statusH / 2));

    this.drawChrome();
    this.drawBoard();
    this.renderPlaced();
    this.renderGhost();
    this.updateFx();
    this.drawHudContent();
    this.refreshStatus();
  }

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

    // Navy title bar with a stamped grid emblem and a groove underneath.
    pixelRect(g, m.titleX, m.titleY, m.titleW, TITLE_H, COL.title);
    pixelRect(g, m.titleX, m.titleY + TITLE_H - 1, m.titleW, 1, COL.titleDeep);
    pixelRect(g, m.titleX, m.titleY + TITLE_H, m.titleW, 1, COL.frameDark);
    pixelRect(g, m.titleX, m.titleY + TITLE_H + 1, m.titleW, 1, COL.frameLight);
    stampSprite(
      g,
      TITLE_ICON,
      { "#": COL.titleInk },
      m.titleX + 9,
      m.titleY + Math.floor(TITLE_H / 2),
      2,
    );

    // HUD wells: boxes, time, moves, score and best.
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
    const cols = this.session.level.w;
    const rows = this.session.level.h;
    const gridW = cols * m.cell;
    const gridH = rows * m.cell;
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

    // Sunken paper well holding the grid.
    wellRect(g, m.gridX - 6, m.gridY - 6, gridW + 12, gridH + 12, COL.paper, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });

    // 2px seams between cells.
    for (let col = 1; col < cols; col += 1) {
      pixelRect(g, m.gridX + col * m.cell - 1, m.gridY, 2, gridH, COL.seam);
    }
    for (let row = 1; row < rows; row += 1) {
      pixelRect(g, m.gridX, m.gridY + row * m.cell - 1, gridW, 2, COL.seam);
    }
  }

  /* -------------------------------- rendering -------------------------------- */

  private rebuild(): void {
    this.clearTransient();
    this.eraseMode = false;
    this.eraseHover = null;
    this.showSolution = false;
    this.flashState = null;
    this.toastTimer?.remove(false);
    this.toastTimer = null;
    this.statusMessage = "";
    this.cursor = {
      r: Math.floor(this.session.level.h / 2),
      c: Math.floor(this.session.level.w / 2),
    };
    this.cursorVisible = false;
    this.rebuildClues();
    this.layout();
    this.updateHud();
  }

  private clearTransient(): void {
    this.pending = null;
    this.dragAnchor = null;
    this.dragging = false;
    this.preview = null;
    this.hint = null;
  }

  private rebuildClues(): void {
    for (const text of this.clueTexts) text.destroy();
    this.clueTexts.length = 0;
    for (const clue of this.session.level.clues) {
      const text = this.add
        .text(0, 0, String(clue.n), pixelTextStyle(12, hex(COL.ink), { bold: true }))
        .setOrigin(0.5)
        .setDepth(4);
      this.clueTexts.push(text);
    }
  }

  /** Beveled clue chips plus their numbers; covered chips turn green/maroon. */
  private refreshClues(): void {
    const g = this.chipGfx;
    if (g) g.clear();
    const { left, top, cell } = this.origin;
    const chip = Math.max(10, Math.min(cell - 2, 30));
    const half = Math.floor(chip / 2);
    const fontSize = chip >= 26 ? 16 : chip >= 18 ? 14 : 12;

    this.session.level.clues.forEach((clue, index) => {
      const text = this.clueTexts[index];
      const cx = Math.round(left + (clue.c + 0.5) * cell);
      const cy = Math.round(top + (clue.r + 0.5) * cell);
      const covering = this.session.placed.find((rect) => clueInRect(clue, rect));
      const solution = covering ? this.isSolutionRect(covering) : false;

      if (g) {
        bevelRect(g, cx - half, cy - half, chip, chip, {
          fill: covering ? (solution ? COL.ok : COL.conflict) : COL.chip,
          light: covering
            ? solution
              ? COL.okLight
              : COL.conflictLight
            : COL.frameLight,
          dark: covering ? (solution ? COL.okDeep : MIX.deepMaroon) : COL.frameDark,
          thickness: 2,
        });
      }

      if (!text) return;
      text.setPosition(cx, cy);
      text.setFontSize(fontSize);
      text.setColor(hex(covering ? COL.titleInk : COL.ink));
    });
  }

  private isSolutionRect(rect: Rect): boolean {
    return this.session.level.solution.some((solution) => sameRect(solution, rect));
  }

  private renderBoard(): void {
    this.renderPlaced();
    this.renderGhost();
    this.updateFx();
    this.updateHud();
  }

  private renderPlaced(): void {
    const g = this.placedGraphics;
    if (!g) return;
    const { left, top, cell } = this.origin;
    const pad = cell >= 24 ? 3 : 2;
    g.clear();
    for (const rect of this.session.placed) {
      const solution = this.isSolutionRect(rect);
      const x = left + rect.x * cell + pad;
      const y = top + rect.y * cell + pad;
      const w = rect.w * cell - pad * 2;
      const h = rect.h * cell - pad * 2;
      if (w <= 2 || h <= 2) continue;
      ditherFill(
        g,
        x,
        y,
        w,
        h,
        solution ? COL.ok : COL.conflict,
        solution ? COL.okDeep : MIX.deepMaroon,
        DITHER.check25,
        2,
      );
      bevelRect(g, x, y, w, h, {
        light: solution ? COL.okLight : COL.conflictLight,
        dark: solution ? COL.okDeep : MIX.deepMaroon,
        thickness: 2,
      });
    }
    this.refreshClues();
  }

  private renderGhost(): void {
    const g = this.ghostGraphics;
    if (!g) return;
    g.clear();
    if (!this.showSolution) return;
    const { left, top, cell } = this.origin;
    for (const rect of this.session.level.solution) {
      if (this.session.placed.some((placed) => sameRect(placed, rect))) continue;
      this.dashRect(
        g,
        left + rect.x * cell + 5,
        top + rect.y * cell + 5,
        rect.w * cell - 10,
        rect.h * cell - 10,
        COL.muted,
      );
    }
  }

  /** Dotted perimeter used by the solution overlay. */
  private dashRect(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    color: number,
  ): void {
    if (w <= 0 || h <= 0) return;
    const dash = 3;
    const step = 6;
    for (let i = 0; i < w; i += step) {
      const run = Math.min(dash, w - i);
      pixelRect(g, x + i, y, run, 1, color);
      pixelRect(g, x + i, y + h - 1, run, 1, color);
    }
    for (let j = 0; j < h; j += step) {
      const run = Math.min(dash, h - j);
      pixelRect(g, x, y + j, 1, run, color);
      pixelRect(g, x + w - 1, y + j, 1, run, color);
    }
  }

  private updateFx(): void {
    this.drawFx();
  }

  private drawFx(): void {
    const g = this.fxGfx;
    if (!g) return;
    g.clear();
    const { left, top, cell } = this.origin;

    if (this.preview) {
      const check = validateRect(this.session.state, this.preview);
      const color = check.ok ? COL.active : COL.conflict;
      const x = left + this.preview.x * cell + 2;
      const y = top + this.preview.y * cell + 2;
      const w = this.preview.w * cell - 4;
      const h = this.preview.h * cell - 4;
      if (w > 0 && h > 0) {
        ditherFill(
          g,
          x,
          y,
          w,
          h,
          COL.paper,
          color,
          check.ok ? DITHER.check25 : DITHER.check50,
          2,
        );
        bevelRect(g, x, y, w, h, {
          raised: false,
          light: color,
          dark: color,
          thickness: 2,
        });
      }
    }

    if (this.hint) {
      const x = left + this.hint.x * cell + 3;
      const y = top + this.hint.y * cell + 3;
      const w = this.hint.w * cell - 6;
      const h = this.hint.h * cell - 6;
      if (w > 0 && h > 0) {
        ditherFill(g, x, y, w, h, COL.paper, COL.hint, DITHER.check25, 2);
        bevelRect(g, x, y, w, h, {
          raised: false,
          light: COL.hint,
          dark: COL.hint,
          thickness: 2,
        });
      }
    }

    if (this.eraseHover) {
      const x = left + this.eraseHover.x * cell + 2;
      const y = top + this.eraseHover.y * cell + 2;
      const w = this.eraseHover.w * cell - 4;
      const h = this.eraseHover.h * cell - 4;
      if (w > 0 && h > 0) {
        bevelRect(g, x, y, w, h, {
          raised: false,
          light: COL.conflictLight,
          dark: COL.conflict,
          thickness: 2,
        });
      }
    }

    if (this.pending) this.drawBrackets(g, this.pending, COL.active);

    if (this.flashState) {
      const { rect, step } = this.flashState;
      const pattern =
        step <= 0
          ? DITHER.check75
          : step === 1
            ? DITHER.check50
            : step === 2
              ? DITHER.check25
              : null;
      const x = left + rect.x * cell + 1;
      const y = top + rect.y * cell + 1;
      const w = rect.w * cell - 2;
      const h = rect.h * cell - 2;
      if (w > 0 && h > 0) {
        if (pattern) ditherFill(g, x, y, w, h, COL.conflict, COL.conflictLight, pattern, 2);
        bevelRect(g, x, y, w, h, {
          raised: true,
          light: COL.conflictLight,
          dark: MIX.deepMaroon,
          thickness: 2,
        });
      }
    }

    if (this.cursorVisible && !this.isFrozen()) {
      this.drawBrackets(g, this.cursor, COL.active);
    }
  }

  /** Four corner ticks marking a single cell. */
  private drawBrackets(
    g: Phaser.GameObjects.Graphics,
    cell: Cell,
    color: number,
  ): void {
    const { left, top, cell: size } = this.origin;
    const x = left + cell.c * size;
    const y = top + cell.r * size;
    const t = 2;
    const len = Math.max(4, Math.min(9, Math.floor(size * 0.28)));
    const corners: ReadonlyArray<readonly [number, number, number, number]> = [
      [x, y, len, t],
      [x, y, t, len],
      [x + size - len, y, len, t],
      [x + size - t, y, t, len],
      [x, y + size - t, len, t],
      [x, y + size - len, t, len],
      [x + size - len, y + size - t, len, t],
      [x + size - t, y + size - len, t, len],
    ];
    for (const [bx, by, bw, bh] of corners) pixelRect(g, bx, by, bw, bh, color);
  }

  /* ---------------------------------- input ---------------------------------- */

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.isFrozen()) return;
    const cell = this.cellFromPointer(pointer);
    if (!cell) return;
    this.cursorVisible = false;
    if (pointer.rightButtonDown()) {
      this.cancelDraw();
      return;
    }
    if (this.eraseMode) {
      this.session.removeAt(cell);
      this.renderBoard();
      return;
    }
    if (this.pending) {
      this.tapCell(cell);
      return;
    }
    this.dragAnchor = cell;
    this.dragging = false;
  }

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    if (this.isFrozen()) return;
    const cell = this.cellFromPointer(pointer);
    if (this.eraseMode) {
      const previous = this.eraseHover;
      this.eraseHover = null;
      if (cell) {
        const rect = this.session.placed.find(
          (placed) =>
            cell.r >= placed.y &&
            cell.r < placed.y + placed.h &&
            cell.c >= placed.x &&
            cell.c < placed.x + placed.w,
        );
        if (rect) this.eraseHover = rect;
      }
      if (previous !== this.eraseHover) this.updateFx();
      return;
    }
    if (!cell) return;
    if (this.dragAnchor) {
      if (cell.r !== this.dragAnchor.r || cell.c !== this.dragAnchor.c) this.dragging = true;
      if (this.dragging) {
        this.preview = this.normalizedRect(this.dragAnchor, cell);
        this.updateFx();
      }
    } else if (this.pending && !(this.pending.r === cell.r && this.pending.c === cell.c)) {
      this.preview = this.normalizedRect(this.pending, cell);
      this.updateFx();
    }
  }

  private onPointerUp(pointer: Phaser.Input.Pointer): void {
    const anchor = this.dragAnchor;
    if (!anchor) return;
    const cell = this.cellFromPointer(pointer);
    this.dragAnchor = null;
    if (cell && this.dragging && (cell.r !== anchor.r || cell.c !== anchor.c)) {
      this.dragging = false;
      this.preview = null;
      this.tryPlace(this.normalizedRect(anchor, cell));
    } else if (cell && cell.r === anchor.r && cell.c === anchor.c) {
      this.pending = anchor;
      this.preview = { x: anchor.c, y: anchor.r, w: 1, h: 1 };
      this.updateFx();
    } else {
      this.dragging = false;
      this.preview = null;
      this.updateFx();
    }
  }

  private onPointerCancel(): void {
    this.dragAnchor = null;
    this.dragging = false;
    this.eraseHover = null;
    if (!this.pending) this.preview = null;
    this.updateFx();
  }

  private cellFromPointer(pointer: Phaser.Input.Pointer): Cell | null {
    const { left, top, cell } = this.origin;
    const { w, h } = this.session.level;
    const c = Math.floor((pointer.x - left) / cell);
    const r = Math.floor((pointer.y - top) / cell);
    if (c < 0 || c >= w || r < 0 || r >= h) return null;
    return { r, c };
  }

  private normalizedRect(a: Cell, b: Cell): Rect {
    return {
      x: Math.min(a.c, b.c),
      y: Math.min(a.r, b.r),
      w: Math.abs(a.c - b.c) + 1,
      h: Math.abs(a.r - b.r) + 1,
    };
  }

  private tapCell(cell: Cell): void {
    if (this.eraseMode) {
      this.session.removeAt(cell);
      this.renderBoard();
      return;
    }
    if (this.pending) {
      const anchor = this.pending;
      this.pending = null;
      if (anchor.r === cell.r && anchor.c === cell.c) {
        this.preview = null;
        this.updateFx();
        return;
      }
      this.preview = null;
      this.tryPlace(this.normalizedRect(anchor, cell));
    } else {
      this.pending = cell;
      this.preview = { x: cell.c, y: cell.r, w: 1, h: 1 };
      this.updateFx();
    }
  }

  private tryPlace(rect: Rect): void {
    if (this.isFrozen()) return;
    const check = validateRect(this.session.state, rect);
    if (!check.ok) {
      this.flash(rect);
      this.toast(check.reason, "bad");
      this.updateFx();
      return;
    }
    this.pending = null;
    this.preview = null;
    this.hint = null;
    this.session.place(rect);
    this.renderBoard();
  }

  private cancelDraw(): void {
    this.pending = null;
    this.dragAnchor = null;
    this.dragging = false;
    this.preview = null;
    this.updateFx();
  }

  private moveCursor(dr: number, dc: number): void {
    if (this.isFrozen()) return;
    this.cursorVisible = true;
    this.cursor = {
      r: Math.max(0, Math.min(this.session.level.h - 1, this.cursor.r + dr)),
      c: Math.max(0, Math.min(this.session.level.w - 1, this.cursor.c + dc)),
    };
    if (this.pending) {
      if (this.pending.r === this.cursor.r && this.pending.c === this.cursor.c) {
        this.preview = { x: this.cursor.c, y: this.cursor.r, w: 1, h: 1 };
      } else {
        this.preview = this.normalizedRect(this.pending, this.cursor);
      }
    }
    this.updateFx();
  }

  private padSet(): void {
    if (this.isFrozen()) return;
    this.cursorVisible = true;
    this.tapCell(this.cursor);
  }

  private flash(rect: Rect): void {
    if (this.flashState) this.tweens.killTweensOf(this.flashState);
    const state: FlashState = { rect, step: 0 };
    this.flashState = state;
    this.drawFx();
    this.tweens.add({
      targets: state,
      step: 3,
      duration: 420,
      ease: steppedEase,
      onUpdate: () => {
        if (this.flashState === state) this.drawFx();
      },
      onComplete: () => {
        if (this.flashState !== state) return;
        this.flashState = null;
        this.drawFx();
      },
    });
  }

  /* ---------------------------------- HUD ------------------------------------ */

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip("level", levelLabel(session.levelIndex));
    this.shell.setChip("size", `${session.level.w}\u00d7${session.level.h}`);
    this.shell.setChip("boxes", `${session.placed.length}/${session.totalRects}`);
    this.shell.setChip("moves", String(session.moves));
    this.shell.setChip("score", String(session.score));
    this.shell.setChip("best", session.best ? String(session.best.score) : "\u2014");
    this.shell.setChip("time", formatTime(session.timeSec));

    this.hudValues[0]?.setText(`${session.placed.length}/${session.totalRects}`);
    this.hudValues[1]?.setText(formatTime(session.timeSec));
    this.hudValues[2]?.setText(String(session.moves));
    this.hudValues[3]?.setText(String(session.score));
    this.hudValues[4]?.setText(session.best ? String(session.best.score) : "\u2014");
    this.titleMeta?.setText(`LV ${session.levelIndex} \u00b7 ${session.level.w}\u00d7${session.level.h}`);

    this.drawHudContent();
    this.refreshStatus();
  }

  /** Segmented progress track inside the status well. */
  private drawHudContent(): void {
    const g = this.hudGfx;
    if (!g) return;
    g.clear();
    const m = this.metrics;
    const total = this.session.totalRects;
    const maxSegments = Math.floor((m.innerW / 2 - 16) / 8);
    if (m.innerW < 480 || total < 1 || total > maxSegments) return;
    const segW = 6;
    const gap = 2;
    const width = total * segW + (total - 1) * gap;
    const x0 = m.innerX + m.innerW - 6 - width;
    const y = m.statusY + Math.floor((m.statusH - segW) / 2);
    for (let index = 0; index < total; index += 1) {
      const x = x0 + index * (segW + gap);
      pixelRect(g, x, y, segW, segW, index < this.session.placed.length ? COL.ok : COL.paperShade);
    }
  }

  private toast(message: string, kind: StatusKind = "info"): void {
    if (!message) return;
    this.statusMessage = message;
    this.statusKind = kind;
    this.toastTimer?.remove(false);
    this.toastTimer = this.time.delayedCall(2200, () => {
      this.toastTimer = null;
      this.statusMessage = "";
      this.refreshStatus();
    });
    this.refreshStatus();
  }

  private refreshStatus(): void {
    const text = this.statusMessage || this.defaultStatus();
    const kind: StatusKind = this.statusMessage ? this.statusKind : "info";
    const color = kind === "bad" ? COL.conflict : this.statusMessage ? COL.ink : COL.muted;
    this.statusText?.setText(text).setColor(hex(color));
  }

  private defaultStatus(): string {
    if (this.shell.isPaused()) return "PAUSED - P TO RESUME";
    if (this.shell.isDialogOpen()) return "DIALOG OPEN";
    if (this.session.over) return "PUZZLE COMPLETE - N FOR NEXT LEVEL";
    if (this.eraseMode) return "ERASE MODE - TAP ONE OF YOUR BOXES";
    if (this.showSolution) return "SOLUTION OVERLAY ON";
    if (this.pending) return "TAP THE OPPOSITE CORNER";
    return "DRAG A BOX OR TAP TWO CORNERS - H FOR HELP";
  }

  private handleWin(result: WinResult): void {
    this.updateHud();
    const level = result.level;
    this.time.delayedCall(400, () => {
      if (!this.session.over || this.session.levelIndex !== level) return;
      const title = result.cheated ? "Solved with cheat" : result.best ? "New best!" : "Level complete";
      const campaignNote =
        level === CAMPAIGN_LEVELS ? " Level 100 cleared - endless levels unlocked!" : "";
      const cheatNote = result.cheated ? " Cheat run - progress was not saved." : "";
      this.shell.showDialog("result", {
        title,
        body:
          `Level ${level} \u00b7 ${result.moves} moves \u00b7 ${result.hintsUsed} hints \u00b7 ` +
          `${formatTime(result.timeSec)} \u00b7 score ${result.score}.${campaignNote}${cheatNote}`,
        actions: [
          { label: "Replay", onClick: () => this.restartLevel() },
          { label: "Next level", variant: "primary", onClick: () => this.nextLevel() },
        ],
      });
    });
  }
}

/*
 * Phaser view for nonogram. Rules, the clock and campaign progress live in
 * logic.ts/session.ts/levels.ts; this file draws the OS 9x puzzle window - a
 * silver frame on a dithered teal desktop, sunken paper clue rails, beveled
 * grid cells and HUD wells - and wires pointer, keyboard and touch-pad input
 * into the session.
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
import type { DialogAction, GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import { CAMPAIGN_LEVELS } from "./levels";
import { matchesClue } from "./logic";
import { MAX_MISTAKES, NonogramSession, formatTime, type MarkResult, type WinResult } from "./session";

const C = cartridge("nonogram");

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
  filled: VGA.navy,
  filledLight: VGA.blue,
  filledDark: MIX.deepNavy,
  xInk: MIX.inkMuted,
  accent: C.accent,
  reward: C.reward,
  ok: VGA.green,
  okLight: VGA.lime,
  okDeep: MIX.deepGreen,
  bad: VGA.maroon,
  badLight: C.danger,
  gray: VGA.gray,
} as const;

const DESKTOP_KEY = "nonogram-desktop";
const TITLE_H = 22;
const CLUE_PAD = 6;
const CLUE_GUTTER = 6;
const CLUE_STEP = 14;
const HUD_LABELS = ["FILLED", "MISTAKES", "TIME", "BEST"] as const;

/** Tiny heart picture stamped into the title bar. */
const TITLE_ICON: readonly string[] = [".#.#.", "#####", "#####", ".###.", "..#.."];

/** Checker emblem for the corner block where the two clue rails meet. */
const CORNER_EMBLEM: readonly string[] = ["#o#o#", "o#o#o", "#o#o#", "o#o#o", "#o#o#"];

/** Four-frame stepped ease; the design system has no smooth curves. */
const steppedEase = (t: number): number => Math.floor(t * 3) / 3;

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
  clueW: number;
  clueH: number;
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
    clueW: 0,
    clueH: 0,
    statusY: 0,
    statusH: 22,
  };
}

type StatusKind = "info" | "good" | "bad";

interface FlashState {
  x: number;
  y: number;
  kind: "wrong" | "hint";
  step: number;
}

export interface NonogramSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

/** Phaser view for nonogram; all rules live in logic.ts/session.ts. */
export class NonogramScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: NonogramSceneHooks;
  private readonly session: NonogramSession;

  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private chromeGfx: Phaser.GameObjects.Graphics | null = null;
  private hudGfx: Phaser.GameObjects.Graphics | null = null;
  private boardGfx: Phaser.GameObjects.Graphics | null = null;
  private cellGfx: Phaser.GameObjects.Graphics | null = null;
  private fxGfx: Phaser.GameObjects.Graphics | null = null;
  private clueLayer: Phaser.GameObjects.Container | null = null;
  private hitLayer: Phaser.GameObjects.Container | null = null;

  private titleText: Phaser.GameObjects.Text | null = null;
  private titleMeta: Phaser.GameObjects.Text | null = null;
  private statusText: Phaser.GameObjects.Text | null = null;
  private readonly hudLabels: Phaser.GameObjects.Text[] = [];
  private readonly hudValues: Phaser.GameObjects.Text[] = [];

  private rowClueTexts: Phaser.GameObjects.Text[][] = [];
  private colClueTexts: Phaser.GameObjects.Text[][] = [];
  private cellRects: Phaser.GameObjects.Rectangle[] = [];
  private metrics: BoardMetrics = defaultMetrics();

  private cursor = { x: 0, y: 0 };
  private showCursor = false;
  private flash: FlashState | null = null;
  private statusMessage = "";
  private statusKind: StatusKind = "info";
  private statusTimer: Phaser.Time.TimerEvent | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, hooks: NonogramSceneHooks) {
    super("nonogram");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new NonogramSession({
      onWin: (result) => this.handleWin(result),
      onLose: () => this.handleLose(),
      onHud: () => this.updateHud(),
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
    this.cellGfx = this.add.graphics();
    this.fxGfx = this.add.graphics().setDepth(10);
    this.clueLayer = this.add.container(0, 0);
    this.hitLayer = this.add.container(0, 0);

    this.titleText = this.add
      .text(0, 0, "NONOGRAM.EXE", pixelTextStyle(12, hex(COL.titleInk), { bold: true }))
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
      .setOrigin(0, 0.5);

    this.buildLevel();
    this.bindInput();
    this.scale.on("resize", this.layout, this);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.cancelResult();
      this.statusTimer?.remove(false);
      this.statusTimer = null;
      this.input.keyboard?.off("keydown", this.handleKey, this);
    });
  }

  update(): void {
    this.session.tick();
    const pressed = {
      up: this.shell.consumePress(0, "up"),
      down: this.shell.consumePress(0, "down"),
      left: this.shell.consumePress(0, "left"),
      right: this.shell.consumePress(0, "right"),
      fill: this.shell.consumePress(0, "fill"),
      mark: this.shell.consumePress(0, "mark"),
      hint: this.shell.consumePress(0, "hint"),
    };
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;

    if (pressed.up) this.moveCursor(0, -1);
    if (pressed.down) this.moveCursor(0, 1);
    if (pressed.left) this.moveCursor(-1, 0);
    if (pressed.right) this.moveCursor(1, 0);
    if (pressed.fill) this.actAtCursor(false);
    if (pressed.mark) this.actAtCursor(true);
    if (pressed.hint) this.hint();
  }

  /* ------------------------------ lifecycle ------------------------------ */

  setPaused(paused: boolean): void {
    this.session.pause(paused);
    if (paused) this.scene.pause();
    else this.scene.resume();
    this.updateHud();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.clearStatus();
    this.session.restart();
    this.buildLevel();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.clearStatus();
    this.session.next();
    this.buildLevel();
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.clearStatus();
    this.session.newGame();
    this.buildLevel();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.clearStatus();
    this.session.cheatJump(Math.max(1, Math.floor(index)));
    this.buildLevel();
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

  toggleXMode(): void {
    this.session.toggleXMode();
    this.setStatus(this.session.xMode ? "X MODE ON: CLICKS MARK CELLS EMPTY" : "X MODE OFF: CLICKS FILL CELLS");
    this.updateHud();
  }

  /* -------------------------------- cheats ------------------------------- */

  hint(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    const point = this.session.revealCell();
    if (!point) return;
    this.render();
    this.flashHint(point.x, point.y);
    this.setStatus("HINT: ONE CELL REVEALED", "good");
  }

  completeRowCheat(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    const row = this.session.completeRow();
    if (row === null) return;
    this.render();
    this.updateHud();
    this.setStatus(`ROW ${row + 1} COMPLETED`, "good");
  }

  solveCheat(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.session.solvePicture();
    this.render();
    this.updateHud();
    this.setStatus("PICTURE SOLVED", "good");
  }

  clearMistakesCheat(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.session.clearMistakes();
    this.updateHud();
    this.setStatus("MISTAKES CLEARED", "good");
  }

  resetTimeCheat(): void {
    if (this.shell.isPaused()) return;
    this.session.resetTime();
    this.updateHud();
    this.setStatus("CLOCK RESET");
  }

  /* ------------------------------ rendering ------------------------------ */

  private buildLevel(): void {
    this.cancelResult();
    this.tweens.killAll();
    this.flash = null;
    this.fxGfx?.clear();
    this.clueLayer?.removeAll(true);
    this.hitLayer?.removeAll(true);
    this.rowClueTexts = [];
    this.colClueTexts = [];
    this.cellRects = [];
    this.cursor = { x: 0, y: 0 };
    this.showCursor = false;

    const width = this.session.width;
    const height = this.session.height;

    for (let y = 0; y < height; y += 1) {
      const clues = this.session.rowClues[y] ?? [];
      const list = clues.length > 0 ? clues : [0];
      const texts = list.map((value) => this.makeClueText(value));
      for (const text of texts) this.clueLayer?.add(text);
      this.rowClueTexts.push(texts);
    }
    for (let x = 0; x < width; x += 1) {
      const clues = this.session.colClues[x] ?? [];
      const list = clues.length > 0 ? clues : [0];
      const texts = list.map((value) => this.makeClueText(value));
      for (const text of texts) this.clueLayer?.add(text);
      this.colClueTexts.push(texts);
    }

    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const rect = this.add
          .rectangle(0, 0, 10, 10, 0xffffff, 0.001)
          .setInteractive({ useHandCursor: true });
        rect.on("pointerdown", (pointer: Phaser.Input.Pointer) => this.handleCellPointer(x, y, pointer));
        this.hitLayer?.add(rect);
        this.cellRects.push(rect);
      }
    }

    this.layout();
    this.updateHud();
  }

  private makeClueText(value: number): Phaser.GameObjects.Text {
    return this.add
      .text(0, 0, String(value), pixelTextStyle(12, hex(COL.ink), { bold: true }))
      .setOrigin(0.5);
  }

  private layout(): void {
    const width = this.scale.width;
    const height = this.scale.height;
    const cols = this.session.width;
    const rows = this.session.height;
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
    const wellCount = innerW >= 380 ? 4 : 3;
    const wellW = Math.floor((innerW - wellGap * (wellCount - 1)) / wellCount);
    const wells: WellBox[] = [];
    for (let index = 0; index < wellCount; index += 1) {
      wells.push({ x: innerX + index * (wellW + wellGap), y: hudY, w: wellW, h: hudH });
    }

    // Clue rails: fixed 12px numbers, one step per clue, plus a marker gutter.
    const maxRow = Math.max(1, ...this.session.rowClues.map((clue) => clue.length));
    const maxCol = Math.max(1, ...this.session.colClues.map((clue) => clue.length));
    const clueW = maxRow * CLUE_STEP + CLUE_PAD * 2 + CLUE_GUTTER;
    const clueH = maxCol * CLUE_STEP + CLUE_PAD * 2 + CLUE_GUTTER;

    const inset = 8;
    const boardAvailW = Math.max(40, boardW - inset * 2 - clueW);
    const boardAvailH = Math.max(40, boardH - inset * 2 - clueH);
    const cell = Math.max(8, Math.floor(Math.min(boardAvailW / cols, boardAvailH / rows, 44)));
    const gridW = cell * cols;
    const gridH = cell * rows;
    const totalW = clueW + gridW;
    const totalH = clueH + gridH;
    const gridX = boardX + Math.round((boardW - totalW) / 2) + clueW;
    const gridY = boardY + Math.round((boardH - totalH) / 2) + clueH;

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
      clueW,
      clueH,
      statusY,
      statusH,
    };

    this.titleText?.setPosition(titleX + 18, titleY + Math.floor(TITLE_H / 2));
    this.titleMeta?.setPosition(titleX + titleW - 6, titleY + Math.floor(TITLE_H / 2));

    this.hudLabels.forEach((text, index) => {
      const well = wells[index];
      text.setVisible(Boolean(well));
      if (well) text.setPosition(well.x + 6, well.y + 5);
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
    this.positionClues();
    this.positionCells();
    this.render();
    this.drawHudContent();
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

    // Navy title bar with a stamped heart and a groove underneath.
    pixelRect(g, m.titleX, m.titleY, m.titleW, TITLE_H, COL.title);
    pixelRect(g, m.titleX, m.titleY + TITLE_H - 1, m.titleW, 1, COL.titleDeep);
    pixelRect(g, m.titleX, m.titleY + TITLE_H, m.titleW, 1, COL.frameDark);
    pixelRect(g, m.titleX, m.titleY + TITLE_H + 1, m.titleW, 1, COL.frameLight);
    stampSprite(g, TITLE_ICON, { "#": COL.titleInk }, m.titleX + 9, m.titleY + Math.floor(TITLE_H / 2), 2);

    // HUD wells: filled, mistakes, time and best.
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
    g.clear();
    const m = this.metrics;
    const gridW = this.session.width * m.cell;
    const gridH = this.session.height * m.cell;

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

    // Sunken paper clue rails.
    wellRect(g, m.gridX - m.clueW, m.gridY, m.clueW, gridH, COL.paper, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    wellRect(g, m.gridX, m.gridY - m.clueH, gridW, m.clueH, COL.paper, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });

    // Corner block where the rails meet, with a checker emblem.
    bevelRect(g, m.gridX - m.clueW, m.gridY - m.clueH, m.clueW, m.clueH, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    const scale = Math.max(1, Math.min(4, Math.floor(Math.min(m.clueW, m.clueH) / 14)));
    stampSprite(
      g,
      CORNER_EMBLEM,
      { "#": COL.title, o: COL.reward },
      m.gridX - m.clueW / 2,
      m.gridY - m.clueH / 2,
      scale,
    );

    // Paper grid bed inside a sunken frame.
    pixelRect(g, m.gridX, m.gridY, gridW, gridH, COL.paper);
    bevelRect(g, m.gridX - 2, m.gridY - 2, gridW + 4, gridH + 4, {
      raised: false,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
  }

  private positionClues(): void {
    const { gridX, gridY, cell } = this.metrics;

    this.rowClueTexts.forEach((texts, y) => {
      const count = texts.length;
      texts.forEach((text, k) => {
        text.setPosition(
          Math.round(gridX - CLUE_GUTTER - (count - k) * CLUE_STEP + CLUE_STEP / 2),
          Math.round(gridY + y * cell + cell / 2),
        );
      });
    });

    this.colClueTexts.forEach((texts, x) => {
      const count = texts.length;
      texts.forEach((text, j) => {
        text.setPosition(
          Math.round(gridX + x * cell + cell / 2),
          Math.round(gridY - CLUE_GUTTER - (count - j) * CLUE_STEP + CLUE_STEP / 2),
        );
      });
    });
  }

  private positionCells(): void {
    const { gridX, gridY, cell } = this.metrics;
    const cols = this.session.width;
    this.cellRects.forEach((rect, index) => {
      const x = index % cols;
      const y = Math.floor(index / cols);
      rect.setPosition(gridX + (x + 0.5) * cell, gridY + (y + 0.5) * cell);
      rect.setScale(cell / 10);
    });
  }

  private render(): void {
    this.renderCells();
    this.renderClues();
  }

  private renderCells(): void {
    const g = this.cellGfx;
    if (!g) return;
    const m = this.metrics;
    const cols = this.session.width;
    const rows = this.session.height;
    const phase = this.session.phase;
    const t = m.cell >= 22 ? 2 : 1;

    g.clear();
    for (let y = 0; y < rows; y += 1) {
      for (let x = 0; x < cols; x += 1) {
        const px = m.gridX + x * m.cell;
        const py = m.gridY + y * m.cell;
        const mark = this.session.markAt(x, y);
        const wanted = this.session.solution[y]?.[x] === 1;

        if (phase !== "playing") {
          bevelRect(g, px, py, m.cell, m.cell, {
            fill: COL.paper,
            light: COL.frameLight,
            dark: COL.frameDark,
            thickness: 1,
          });
          if (wanted) {
            if (phase === "won") {
              bevelRect(g, px + 1, py + 1, m.cell - 2, m.cell - 2, {
                fill: COL.ok,
                light: COL.okLight,
                dark: COL.okDeep,
                thickness: t,
              });
            } else {
              ditherFill(
                g,
                px + 2,
                py + 2,
                m.cell - 4,
                m.cell - 4,
                COL.paperShade,
                COL.title,
                DITHER.check50,
                2,
              );
            }
          }
          continue;
        }

        if (mark === 1) {
          // Filled cells press in: navy well with a bright lower lip.
          bevelRect(g, px, py, m.cell, m.cell, {
            raised: false,
            fill: COL.filled,
            light: COL.filledLight,
            dark: COL.filledDark,
            thickness: t,
          });
          if (m.cell >= 16) pixelRect(g, px + 3, py + 3, 2, 2, COL.filledLight);
        } else if (mark === 2) {
          // X-marked cells are known-empty sockets.
          bevelRect(g, px, py, m.cell, m.cell, {
            raised: false,
            fill: COL.paper,
            light: COL.frameLight,
            dark: COL.frameDark,
            thickness: 1,
          });
          this.drawCross(g, px, py, m.cell, COL.xInk);
        } else {
          bevelRect(g, px, py, m.cell, m.cell, {
            fill: COL.paper,
            light: COL.frameLight,
            dark: COL.gray,
            thickness: t,
          });
        }
      }
    }

    // Five-cell major seams: a dark groove with a light lip.
    for (let index = 5; index < cols; index += 5) {
      const x = m.gridX + index * m.cell;
      pixelRect(g, x - 1, m.gridY, 2, rows * m.cell, COL.frameDark);
      pixelRect(g, x + 1, m.gridY, 1, rows * m.cell, COL.frameLight);
    }
    for (let index = 5; index < rows; index += 5) {
      const y = m.gridY + index * m.cell;
      pixelRect(g, m.gridX, y - 1, cols * m.cell, 2, COL.frameDark);
      pixelRect(g, m.gridX, y + 1, cols * m.cell, 1, COL.frameLight);
    }

    this.drawLineMarkers(g);
    this.drawCursor(g);
  }

  private drawCross(
    g: Phaser.GameObjects.Graphics,
    px: number,
    py: number,
    cell: number,
    color: number,
  ): void {
    const inset = Math.max(3, Math.floor(cell * 0.28));
    const size = cell >= 18 ? 2 : 1;
    pixelLine(g, px + inset, py + inset, px + cell - inset - 1, py + cell - inset - 1, color, size);
    pixelLine(g, px + cell - inset - 1, py + inset, px + inset, py + cell - inset - 1, color, size);
  }

  /** Green ticks in the rail gutters for rows and columns that match. */
  private drawLineMarkers(g: Phaser.GameObjects.Graphics): void {
    const m = this.metrics;
    const cols = this.session.width;
    const rows = this.session.height;

    for (let y = 0; y < rows; y += 1) {
      const clues = this.session.rowClues[y] ?? [];
      if (clues.length === 0 || !matchesClue(this.session.marks[y] ?? [], clues)) continue;
      pixelRect(g, m.gridX - CLUE_GUTTER + 1, m.gridY + y * m.cell + 2, 3, m.cell - 4, COL.ok);
    }
    for (let x = 0; x < cols; x += 1) {
      const clues = this.session.colClues[x] ?? [];
      if (clues.length === 0) continue;
      const column: number[] = [];
      for (let y = 0; y < rows; y += 1) column.push(this.session.markAt(x, y) === 1 ? 1 : 0);
      if (!matchesClue(column, clues)) continue;
      pixelRect(g, m.gridX + x * m.cell + 2, m.gridY - CLUE_GUTTER + 1, m.cell - 4, 3, COL.ok);
    }
  }

  private drawCursor(g: Phaser.GameObjects.Graphics): void {
    if (!this.showCursor || this.session.phase !== "playing") return;
    const m = this.metrics;
    const x = m.gridX + this.cursor.x * m.cell;
    const y = m.gridY + this.cursor.y * m.cell;
    const color = this.session.xMode ? VGA.magenta : VGA.yellow;
    const t = 2;
    const len = Math.max(4, Math.min(9, Math.floor(m.cell * 0.28)));
    const corners: ReadonlyArray<readonly [number, number, number, number]> = [
      [x, y, len, t],
      [x, y, t, len],
      [x + m.cell - len, y, len, t],
      [x + m.cell - t, y, t, len],
      [x, y + m.cell - t, len, t],
      [x, y + m.cell - len, t, len],
      [x + m.cell - len, y + m.cell - t, len, t],
      [x + m.cell - t, y + m.cell - len, t, len],
    ];
    for (const [bx, by, bw, bh] of corners) pixelRect(g, bx, by, bw, bh, color);
  }

  private renderClues(): void {
    const rows = this.session.height;
    const cols = this.session.width;

    for (let y = 0; y < rows; y += 1) {
      const clues = this.session.rowClues[y] ?? [];
      const done = clues.length > 0 && matchesClue(this.session.marks[y] ?? [], clues);
      const color = clues.length === 0 ? COL.muted : done ? COL.ok : COL.ink;
      for (const text of this.rowClueTexts[y] ?? []) text.setColor(hex(color));
    }
    for (let x = 0; x < cols; x += 1) {
      const clues = this.session.colClues[x] ?? [];
      const column: number[] = [];
      for (let y = 0; y < rows; y += 1) column.push(this.session.markAt(x, y) === 1 ? 1 : 0);
      const done = clues.length > 0 && matchesClue(column, clues);
      const color = clues.length === 0 ? COL.muted : done ? COL.ok : COL.ink;
      for (const text of this.colClueTexts[x] ?? []) text.setColor(hex(color));
    }
  }

  private drawHudContent(): void {
    const g = this.hudGfx;
    if (!g) return;
    g.clear();
    const m = this.metrics;
    const mistakesWell = m.wells[1];
    if (!mistakesWell || mistakesWell.w < 140) return;

    // Five mistake sockets; used ones stamp in maroon.
    const size = m.hudH >= 40 ? 8 : 6;
    const gap = 2;
    const total = MAX_MISTAKES * size + (MAX_MISTAKES - 1) * gap;
    const x0 = mistakesWell.x + mistakesWell.w - 6 - total;
    const centerY = mistakesWell.y + (m.hudH >= 40 ? 28 : 21);
    const y0 = Math.round(centerY - size / 2);

    for (let index = 0; index < MAX_MISTAKES; index += 1) {
      const x = x0 + index * (size + gap);
      if (index < this.session.mistakes) {
        bevelRect(g, x, y0, size, size, {
          raised: false,
          fill: COL.bad,
          light: COL.badLight,
          dark: MIX.deepMaroon,
          thickness: 1,
        });
      } else {
        bevelRect(g, x, y0, size, size, {
          raised: false,
          fill: COL.paper,
          light: COL.frameLight,
          dark: COL.frameDark,
          thickness: 1,
        });
      }
    }
  }

  /* --------------------------------- status -------------------------------- */

  private setStatus(message: string, kind: StatusKind = "info", holdMs = 1600): void {
    this.statusMessage = message;
    this.statusKind = kind;
    this.statusTimer?.remove(false);
    this.statusTimer = this.time.delayedCall(holdMs, () => {
      this.statusTimer = null;
      this.statusMessage = "";
      this.refreshStatus();
    });
    this.refreshStatus();
  }

  private clearStatus(): void {
    this.statusTimer?.remove(false);
    this.statusTimer = null;
    this.statusMessage = "";
    this.refreshStatus();
  }

  private refreshStatus(): void {
    const text = this.statusMessage || this.defaultStatus();
    const kind: StatusKind = this.statusMessage ? this.statusKind : "info";
    const color = kind === "good" ? COL.ok : kind === "bad" ? COL.bad : COL.muted;
    this.statusText?.setText(text).setColor(hex(color));
  }

  private defaultStatus(): string {
    if (this.shell.isPaused()) return "PAUSED - P TO RESUME";
    if (this.shell.isDialogOpen()) return "DIALOG OPEN";
    if (this.session.phase === "won") return "PICTURE COMPLETE - N FOR NEXT LEVEL";
    if (this.session.phase === "lost") return "TOO MANY MISTAKES - R TO TRY AGAIN";
    if (this.session.xMode) return "X MODE - CLICK MARKS CELLS EMPTY";
    return "CLICK TO FILL / RIGHT-CLICK TO X";
  }

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip("level", session.levelLabel);
    this.shell.setChip("size", `${session.width}\u00d7${session.height} \u00b7 ${session.level.name}`);
    this.shell.setChip("filled", `${session.filledCount}/${session.width * session.height}`);
    this.shell.setChip("mistakes", `${session.mistakes}/${MAX_MISTAKES}`);
    this.shell.setChip("time", formatTime(session.timeSec));
    const best = session.best;
    this.shell.setChip("best", best ? String(best.score) : "\u2014");
    this.shell.setChip("status", this.statusLabel());

    this.hudValues[0]?.setText(`${session.filledCount}/${session.width * session.height}`);
    this.hudValues[1]
      ?.setText(`${session.mistakes}/${MAX_MISTAKES}`)
      .setColor(hex(session.mistakes > 0 ? COL.bad : COL.ink));
    this.hudValues[2]?.setText(formatTime(session.timeSec));
    this.hudValues[3]?.setText(best ? String(best.score) : "\u2014");
    this.titleMeta?.setText(`LV ${session.levelIndex} \u00b7 ${session.width}\u00d7${session.height}`);

    this.drawHudContent();
    this.refreshStatus();
  }

  private statusLabel(): string {
    if (this.session.phase === "won") return "WIN";
    if (this.session.phase === "lost") return "LOSE";
    if (this.shell.isPaused()) return "PAUSED";
    if (this.session.xMode) return "X MODE";
    return "PLAYING";
  }

  /* -------------------------------- input -------------------------------- */

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    keyboard.on("keydown", this.handleKey, this);
    keyboard.addCapture("UP,DOWN,LEFT,RIGHT,SPACE");
  }

  private handleKey(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;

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
    if (event.code === "KeyX") {
      event.preventDefault();
      this.toggleXMode();
      return;
    }
    if (event.code === "KeyN" && this.session.phase === "won") {
      this.nextLevel();
      return;
    }

    if (this.shell.isPaused()) return;
    if (this.shell.isDialogOpen()) {
      if (event.code === "Enter" || event.code === "Space") {
        if (this.shell.isDialogOpen("help")) {
          this.shell.hideDialog("help");
          event.preventDefault();
        } else if (this.shell.isDialogOpen("cheats")) {
          this.shell.hideDialog("cheats");
          event.preventDefault();
        }
      }
      return;
    }

    switch (event.code) {
      case "ArrowUp":
        this.moveCursor(0, -1);
        event.preventDefault();
        break;
      case "ArrowDown":
        this.moveCursor(0, 1);
        event.preventDefault();
        break;
      case "ArrowLeft":
        this.moveCursor(-1, 0);
        event.preventDefault();
        break;
      case "ArrowRight":
        this.moveCursor(1, 0);
        event.preventDefault();
        break;
      case "Space":
      case "Enter":
        this.actAtCursor(false);
        event.preventDefault();
        break;
      default:
        break;
    }
  }

  private moveCursor(dx: number, dy: number): void {
    this.showCursor = true;
    this.cursor = {
      x: Phaser.Math.Clamp(this.cursor.x + dx, 0, this.session.width - 1),
      y: Phaser.Math.Clamp(this.cursor.y + dy, 0, this.session.height - 1),
    };
    this.renderCells();
  }

  private actAtCursor(forceMark: boolean): void {
    this.showCursor = true;
    const result = this.session.act(this.cursor.x, this.cursor.y, forceMark);
    this.afterAction(result, this.cursor.x, this.cursor.y);
  }

  private handleCellPointer(x: number, y: number, pointer: Phaser.Input.Pointer): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen() || this.session.phase !== "playing") return;
    this.cursor = { x, y };
    this.showCursor = true;
    const result = pointer.rightButtonDown() ? this.session.mark(x, y) : this.session.act(x, y);
    this.afterAction(result, x, y);
  }

  private afterAction(result: MarkResult, x: number, y: number): void {
    if (result === "wrong") {
      this.flashCell(x, y);
      this.setStatus(`WRONG CELL - MISTAKE ${this.session.mistakes}/${MAX_MISTAKES}`, "bad");
    } else if (this.session.phase === "playing") {
      if (result === "filled") this.setStatus("CELL FILLED", "good");
      else if (result === "marked") this.setStatus("MARKED EMPTY");
      else if (result === "cleared") this.setStatus("MARK CLEARED");
    }
    this.render();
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

  /* -------------------------------- effects ------------------------------- */

  private flashCell(x: number, y: number): void {
    this.startFlash(x, y, "wrong");
  }

  private flashHint(x: number, y: number): void {
    this.startFlash(x, y, "hint");
  }

  /** Stepped four-frame flash: dithered coverage drops, the frame stays. */
  private startFlash(x: number, y: number, kind: "wrong" | "hint"): void {
    const flash: FlashState = { x, y, kind, step: 0 };
    this.flash = flash;
    this.drawFlash();
    this.tweens.add({
      targets: flash,
      step: 3,
      duration: kind === "hint" ? 640 : 420,
      ease: steppedEase,
      onUpdate: () => {
        if (this.flash === flash) this.drawFlash();
      },
      onComplete: () => {
        if (this.flash !== flash) return;
        this.flash = null;
        this.fxGfx?.clear();
      },
    });
  }

  private drawFlash(): void {
    const g = this.fxGfx;
    if (!g) return;
    g.clear();
    const flash = this.flash;
    if (!flash) return;
    const m = this.metrics;
    const x = m.gridX + flash.x * m.cell;
    const y = m.gridY + flash.y * m.cell;
    const wrong = flash.kind === "wrong";
    const color = wrong ? COL.bad : COL.reward;
    const light = wrong ? COL.badLight : VGA.white;
    const pattern =
      flash.step <= 0
        ? DITHER.check75
        : flash.step === 1
          ? DITHER.check50
          : flash.step === 2
            ? DITHER.check25
            : null;
    if (pattern) ditherFill(g, x + 1, y + 1, m.cell - 2, m.cell - 2, color, light, pattern, 2);
    bevelRect(g, x, y, m.cell, m.cell, {
      raised: true,
      light,
      dark: wrong ? MIX.deepMaroon : MIX.deepOlive,
      thickness: 2,
    });
  }

  /* -------------------------------- result -------------------------------- */

  private handleWin(result: WinResult): void {
    this.clearStatus();
    this.updateHud();
    this.cancelResult();
    this.resultTimer = this.time.delayedCall(450, () => {
      this.resultTimer = null;
      const title = result.cheated
        ? "Picture complete (assist)"
        : result.campaignComplete
          ? "Campaign complete!"
          : "Picture complete";
      const parts = [
        `Level ${result.level} "${result.name}" solved in ${formatTime(result.timeSec)} with ` +
          `${result.mistakes} mistake${result.mistakes === 1 ? "" : "s"}.`,
        `Score ${result.score}.`,
      ];
      if (result.cheated) parts.push("Assist used: best score not saved.");
      else if (result.best) parts.push("New best!");
      if (result.campaignComplete) parts.push("Endless levels 101+ are unlocked.");

      const actions: DialogAction[] = [
        { label: "Play again", onClick: () => this.restartLevel() },
        {
          label: result.level >= CAMPAIGN_LEVELS ? "Start endless 101" : "Next level",
          variant: "primary",
          onClick: () => this.nextLevel(),
        },
      ];
      this.shell.showDialog("result", { title, body: parts.join(" "), actions });
    });
  }

  private handleLose(): void {
    this.clearStatus();
    this.updateHud();
    this.cancelResult();
    this.resultTimer = this.time.delayedCall(900, () => {
      this.resultTimer = null;
      this.shell.showDialog("result", {
        title: "Too many mistakes",
        body: "Five cells were filled that do not belong to the picture. The hidden picture is shown faintly behind the board.",
        actions: [{ label: "Try again", variant: "primary", onClick: () => this.restartLevel() }],
      });
    });
  }

  private cancelResult(): void {
    this.resultTimer?.remove(false);
    this.resultTimer = null;
  }
}

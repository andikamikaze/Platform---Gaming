/*
 * Phaser view for Block Pop. All rules live in logic.ts/session.ts; this file
 * draws the OS 9x board - a silver window on a dithered teal desktop, a sunken
 * tray with grid seams, beveled VGA slabs, stepped pop shards and rings, and
 * sunken HUD wells - and turns pointer/keyboard/pad input into session taps.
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
  snapToPalette,
  stampSprite,
  wellRect,
  type PixelTextSize,
} from "../../engine/pixel";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import {
  COLOR_BY_ID,
  COLS,
  ROWS,
  type Cell,
  type ColorId,
  type PowerKind,
  type TapOutcome,
  goalProgress,
  goalText,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { BlockPopSession, levelLabel, type WinResult } from "./session";

const C = cartridge("block-pop");

/* OS 9x chrome roles: teal desktop, silver window, navy title, paper wells. */
const DESK = VGA.teal;
const DESK_DEEP = MIX.deepTeal;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const INK = VGA.black;
const PAPER = VGA.white;
const MUTED = MIX.inkMuted;
const TITLE = VGA.navy;
const TITLE_DEEP = MIX.deepNavy;
const WELL = VGA.black;
const GRID = MIX.deepGray;
const GRID_MAJOR = MIX.inkMuted;
const CURSOR = C.reward;
const HINT = C.reward;

const HUD_LABELS = ["SCORE", "MOVES", "BEST"] as const;
const TITLE_H = 22;
const GOAL_ROW_H = 18;
const MAX_GOAL_ROWS = 3;
const DESKTOP_KEY = "block-pop-desktop";
const DEFAULT_STATUS = "TAP A GROUP TO POP \u00b7 ARROWS MOVE \u00b7 ENTER POPS";

/* ------------------------------- pixel art -------------------------------- */

interface SlabSkin {
  base: number;
  light: number;
  dark: number;
}

const SLAB: Record<ColorId, SlabSkin> = {
  red: { base: VGA.red, light: VGA.yellow, dark: VGA.maroon },
  yellow: { base: VGA.yellow, light: VGA.white, dark: VGA.olive },
  blue: { base: VGA.blue, light: VGA.cyan, dark: VGA.navy },
  green: { base: VGA.green, light: VGA.lime, dark: MIX.deepGreen },
  purple: { base: VGA.purple, light: VGA.magenta, dark: MIX.deepPurple },
};

/**
 * Data colours are authored as CSS hex; the bevel shade is snapped back onto
 * the VGA set, falling back to the curated shade when the snap collides with
 * the face colour.
 */
function slabSkin(color: ColorId): SlabSkin {
  const skin = SLAB[color];
  const snapped = snapToPalette(COLOR_BY_ID[color].edge);
  return { base: skin.base, light: skin.light, dark: snapped === skin.base ? skin.dark : snapped };
}

const POWER_SKIN: Record<PowerKind, SlabSkin> = {
  rocket: { base: VGA.cyan, light: VGA.white, dark: VGA.blue },
  bomb: { base: VGA.gray, light: VGA.silver, dark: MIX.inkMuted },
  rainbow: { base: VGA.magenta, light: VGA.white, dark: VGA.purple },
};

const COLOR_MARK: Record<ColorId, readonly string[]> = {
  red: [".XX.XX.", "XXXXXXX", "XXXXXXX", "XXXXXXX", ".XXXXX.", "..XXX..", "...X..."],
  yellow: ["...X...", "...X...", "..XXX..", "XXXXXXX", ".XXXXX.", "..XXX..", ".XX.XX."],
  blue: ["...X...", "..XXX..", ".XXXXX.", "XXXXXXX", ".XXXXX.", "..XXX..", "...X..."],
  green: ["..X.X..", ".X.X.X.", "..XXX..", "XXX.XXX", "..XXX..", ".X.X.X.", "..X.X.."],
  purple: ["...X...", "...X...", "..XXX..", "XXXXXXX", "..XXX..", "...X...", "...X..."],
};

const POWER_MARK: Record<PowerKind, readonly string[]> = {
  rocket: ["..X....", "..XX...", "..XXX..", "XXXXXXX", "XXXXXXX", "..XXX..", "..XX...", "..X...."],
  bomb: [".....X.", "....X..", "..XXX..", ".XXXXX.", "XXXXXXX", "XXXXXXX", ".XXXXX.", "..XXX.."],
  rainbow: ["...O...", "..OOO..", ".OIIIO.", "OOIIIOO", ".OIIIO.", "..OOO..", "...O..."],
};

const MARK_PALETTE: Record<string, number> = { X: VGA.white };
const POWER_MARK_PALETTE: Record<PowerKind, Record<string, number>> = {
  rocket: { X: VGA.white },
  bomb: { X: VGA.white },
  rainbow: { O: VGA.white, I: VGA.cyan },
};

const TITLE_ICON: readonly string[] = ["XXX.XXX", "XXX.XXX", "XXX.XXX", ".......", "XXX.XXX", "XXX.XXX", "XXX.XXX"];

function shadowPalette(palette: Record<string, number>): Record<string, number> {
  const shadow: Record<string, number> = {};
  for (const key of Object.keys(palette)) shadow[key] = VGA.black;
  return shadow;
}

function steppedEase(t: number): number {
  return Math.floor(t * 4) / 4;
}

function valueTextSize(wellWidth: number): PixelTextSize {
  if (wellWidth >= 88) return 24;
  if (wellWidth >= 56) return 16;
  return 14;
}

/* -------------------------------- metrics --------------------------------- */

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
  goalY: number;
  goalH: number;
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
    goalY: 0,
    goalH: 22,
    trayX: 0,
    trayY: 0,
    trayW: 800,
    trayH: 400,
    statusY: 0,
    statusH: 22,
  };
}

interface CellNode {
  /** Invisible interactive rectangle; all visuals live in the board graphics. */
  rect: Phaser.GameObjects.Rectangle;
}

export interface BlockPopSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

/** Phaser view for Block Pop; rules and campaign state live in logic/session. */
export class BlockPopScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: BlockPopSceneHooks;
  private readonly session: BlockPopSession;
  private readonly cellNodes: CellNode[] = [];

  private desk: Phaser.GameObjects.TileSprite | null = null;
  private chromeG: Phaser.GameObjects.Graphics | null = null;
  private boardG: Phaser.GameObjects.Graphics | null = null;
  private titleText: Phaser.GameObjects.Text | null = null;
  private titleMeta: Phaser.GameObjects.Text | null = null;
  private statusText: Phaser.GameObjects.Text | null = null;
  private readonly wellLabels: Phaser.GameObjects.Text[] = [];
  private readonly wellValues: Phaser.GameObjects.Text[] = [];
  private readonly goalLabels: Phaser.GameObjects.Text[] = [];
  private readonly goalValues: Phaser.GameObjects.Text[] = [];

  private metrics: Metrics = defaultMetrics();
  private boardLeft = 0;
  private boardTop = 0;
  private cellSize = 40;
  private cursorIndex = 40;

  private hintCells: number[] = [];
  private hintAlpha = 1;
  private hintTween: Phaser.Tweens.Tween | null = null;
  private shakeCell = -1;
  private shakeOffset = 0;
  private spawnCells = new Set<number>();
  private spawnT = 1;
  private spawnTween: Phaser.Tweens.Tween | null = null;

  private idleTimer: Phaser.Time.TimerEvent | null = null;
  private toastTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, hooks: BlockPopSceneHooks) {
    super("block-pop");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new BlockPopSession({
      onHud: () => this.updateHud(),
      onWin: (result) => this.handleWin(result),
      onToast: (message) => this.toast(message),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(DESK);
    this.buildStage();
    this.buildCells();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.idleTimer?.remove(false);
      this.toastTimer?.remove(false);
      this.hintTween?.stop();
      this.spawnTween?.stop();
      this.input.keyboard?.removeAllListeners();
    });

    this.layout();
    this.updateHud();
    this.setStatus(DEFAULT_STATUS);
    this.updateCursor();

    if (!this.session.seenHelp) {
      this.session.markHelpSeen();
      this.hooks.onHelp();
    } else {
      this.resetIdle();
    }
  }

  update(): void {
    const up = this.shell.consumePress(0, "up");
    const down = this.shell.consumePress(0, "down");
    const left = this.shell.consumePress(0, "left");
    const right = this.shell.consumePress(0, "right");
    const hint = this.shell.consumePress(0, "hint");
    const shuffle = this.shell.consumePress(0, "shuffle");
    if (this.isFrozen()) return;
    if (up) this.cursorStep(-1, 0);
    if (down) this.cursorStep(1, 0);
    if (left) this.cursorStep(0, -1);
    if (right) this.cursorStep(0, 1);
    if (hint) this.hint();
    if (shuffle) this.shuffle();
  }

  /* ------------------------------ public actions ----------------------------- */

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.session.restart();
    this.afterLoad();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.session.next();
    this.afterLoad();
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.session.newGame();
    this.afterLoad();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.shell.hideDialog("result");
    this.session.cheatLoad(Math.max(1, Math.floor(index)));
    this.afterLoad();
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

  goHome(): void {
    this.shell.hideDialog("result");
    this.session.load(1);
    this.afterLoad();
  }

  setPaused(paused: boolean): void {
    if (paused) {
      this.idleTimer?.remove(false);
      this.scene.pause();
      return;
    }
    this.scene.resume();
    this.resetIdle();
  }

  hint(): void {
    if (this.isFrozen()) return;
    const group = this.session.hint();
    if (group.length === 0) {
      this.toast("No moves available");
      return;
    }
    this.showHints(group);
    this.toast("Hint highlighted");
  }

  shuffle(): void {
    if (this.isFrozen()) return;
    if (!this.session.shuffle()) return;
    this.clearHints();
    this.renderBoard();
    this.updateHud();
    this.toast("Board shuffled");
    this.resetIdle();
  }

  cheatMoves(): void {
    this.shell.hideDialog("result");
    this.session.addMoves(5);
    this.renderBoard();
    this.updateHud();
    this.toast("+5 moves");
  }

  cheatScore(): void {
    this.shell.hideDialog("result");
    this.session.addScore(500);
    this.renderBoard();
    this.updateHud();
    this.toast("+500 score");
  }

  cheatPower(): void {
    const power = this.session.spawnPowerUp();
    this.renderBoard();
    this.updateHud();
    this.toast(power ? `${power} power-up spawned` : "No space for power-up");
  }

  cheatClear(): void {
    const color = this.session.clearOneColor();
    this.renderBoard();
    this.updateHud();
    this.toast(color ? `Cleared ${COLOR_BY_ID[color].name} blocks` : "No color to clear");
  }

  /* -------------------------------- lifecycle -------------------------------- */

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.session.over;
  }

  private afterLoad(): void {
    this.cursorIndex = 40;
    this.clearHints();
    this.layout();
    this.updateHud();
    this.updateCursor();
    this.resetIdle();
  }

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    keyboard?.on("keydown-UP", () => this.cursorStep(-1, 0));
    keyboard?.on("keydown-DOWN", () => this.cursorStep(1, 0));
    keyboard?.on("keydown-LEFT", () => this.cursorStep(0, -1));
    keyboard?.on("keydown-RIGHT", () => this.cursorStep(0, 1));
    keyboard?.on("keydown-ENTER", () => this.tapCell(this.cursorIndex));
    keyboard?.on("keydown-SPACE", () => this.tapCell(this.cursorIndex));
    keyboard?.on("keydown-H", () => this.toggleHelp());
    keyboard?.on("keydown-C", () => this.toggleCheats());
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

  /* ---------------------------------- stage ---------------------------------- */

  private buildStage(): void {
    this.desk = this.add
      .tileSprite(0, 0, 10, 10, patternTexture(this, DESKTOP_KEY, DESK, DESK_DEEP, DITHER.check50, 2))
      .setOrigin(0, 0)
      .setDepth(-1);
    this.chromeG = this.add.graphics().setDepth(0);
    this.boardG = this.add.graphics().setDepth(1);

    this.titleText = this.add
      .text(0, 0, "BLOCK POP.EXE", pixelTextStyle(12, hex(CHROME_LIGHT), { bold: true }))
      .setOrigin(0, 0.5)
      .setDepth(3);
    this.titleMeta = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(CHROME_LIGHT)))
      .setOrigin(1, 0.5)
      .setDepth(3);

    for (const label of HUD_LABELS) {
      this.wellLabels.push(
        this.add
          .text(0, 0, label, pixelTextStyle(12, hex(MUTED), { bold: true }))
          .setOrigin(0, 0)
          .setDepth(3)
          .setVisible(false),
      );
      this.wellValues.push(
        this.add
          .text(0, 0, "", pixelTextStyle(16, hex(INK), { family: "display" }))
          .setOrigin(0, 0)
          .setDepth(3)
          .setVisible(false),
      );
    }

    for (let index = 0; index < MAX_GOAL_ROWS; index += 1) {
      this.goalLabels.push(
        this.add
          .text(0, 0, "", pixelTextStyle(12, hex(INK), { bold: true }))
          .setOrigin(0, 0)
          .setDepth(3)
          .setVisible(false),
      );
      this.goalValues.push(
        this.add
          .text(0, 0, "", pixelTextStyle(12, hex(MUTED), { bold: true }))
          .setOrigin(1, 0)
          .setDepth(3)
          .setVisible(false),
      );
    }

    this.statusText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(MUTED), { bold: true }))
      .setOrigin(0, 0.5)
      .setDepth(3);
  }

  private buildCells(): void {
    for (let index = 0; index < ROWS * COLS; index += 1) {
      const rect = this.add
        .rectangle(0, 0, 10, 10, VGA.black, 0)
        .setInteractive({ useHandCursor: true });
      rect.on("pointerdown", () => this.tapCell(index));
      this.cellNodes.push({ rect });
    }
  }

  /* --------------------------------- layout ---------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const margin = Math.max(6, Math.min(14, Math.round(width * 0.015)));
    const winW = Math.max(240, Math.min(width - margin * 2, 760));
    const winH = Math.max(220, Math.min(height - margin * 2, 680));
    const winX = Math.round((width - winW) / 2);
    const winY = Math.max(0, Math.round(margin + (height - margin * 2 - winH) / 2));

    const titleX = winX + 4;
    const titleY = winY + 4;
    const titleW = winW - 8;
    const innerX = winX + 10;
    const innerY = titleY + TITLE_H + 10;
    const innerW = winW - 20;
    const innerH = Math.max(100, winY + winH - 10 - innerY);

    const compact = innerH < 330;
    const hudH = compact ? 34 : 44;
    const statusH = compact ? 18 : 22;
    const gap = Math.max(4, Math.min(8, Math.round(innerH * 0.015)));
    const hudY = innerY;
    const statusY = innerY + innerH - statusH;

    const goalRows = Math.min(MAX_GOAL_ROWS, Math.max(1, this.session.level.goals.length));
    const goalH = 6 + goalRows * GOAL_ROW_H;
    const goalY = hudY + hudH + gap;

    const trayX = innerX;
    const trayY = goalY + goalH + gap;
    const trayW = innerW;
    const trayH = Math.max(80, statusY - gap - trayY);

    const wellGap = 6;
    const wellW = Math.floor((innerW - wellGap * (HUD_LABELS.length - 1)) / HUD_LABELS.length);
    const wells: WellBox[] = [];
    for (let index = 0; index < HUD_LABELS.length; index += 1) {
      wells.push({ x: innerX + index * (wellW + wellGap), y: hudY, w: wellW, h: hudH });
    }

    const pad = Math.max(4, Math.min(10, Math.round(trayW * 0.02)));
    const cell = Math.max(
      8,
      Math.floor(Math.min((trayW - pad * 2) / COLS, (trayH - pad * 2) / ROWS)),
    );
    this.cellSize = cell;
    this.boardLeft = trayX + Math.round((trayW - cell * COLS) / 2);
    this.boardTop = trayY + Math.round((trayH - cell * ROWS) / 2);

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
      goalY,
      goalH,
      trayX,
      trayY,
      trayW,
      trayH,
      statusY,
      statusH,
    };

    this.titleText?.setPosition(titleX + 18, titleY + Math.floor(TITLE_H / 2));
    this.titleMeta?.setPosition(titleX + titleW - 6, titleY + Math.floor(TITLE_H / 2));

    this.wellLabels.forEach((text, index) => {
      const well = wells[index];
      text.setVisible(Boolean(well));
      if (well) text.setPosition(well.x + 6, well.y + 4);
    });
    this.wellValues.forEach((text, index) => {
      const well = wells[index];
      text.setVisible(Boolean(well));
      if (!well) return;
      const size = valueTextSize(well.w);
      text.setFontSize(size);
      text.setPosition(well.x + 6, well.y + (size === 24 ? 15 : 14));
    });

    const goals = this.session.level.goals;
    this.goalLabels.forEach((text, index) => {
      const goal = goals[index];
      text.setVisible(Boolean(goal));
      if (!goal) return;
      const swatch = goal.type === "collect" ? 10 : 0;
      text.setPosition(innerX + 8 + swatch, goalY + 4 + index * GOAL_ROW_H);
    });
    this.goalValues.forEach((text, index) => {
      const goal = goals[index];
      text.setVisible(Boolean(goal));
      if (!goal) return;
      text.setPosition(innerX + innerW - 8, goalY + 4 + index * GOAL_ROW_H);
    });

    this.statusText?.setPosition(innerX + 8, statusY + Math.floor(statusH / 2));

    const hit = Math.max(4, this.cellSize - Math.max(2, this.cellSize * 0.08));
    for (let index = 0; index < this.cellNodes.length; index += 1) {
      const node = this.cellNodes[index];
      if (!node) continue;
      const row = Math.floor(index / COLS);
      const col = index % COLS;
      node.rect.setPosition(
        this.boardLeft + (col + 0.5) * this.cellSize,
        this.boardTop + (row + 0.5) * this.cellSize,
      );
      node.rect.setSize(hit, hit);
      // Shape.setSize does not resize the interactive hit area, so sync it.
      const input = node.rect.input;
      if (input?.hitArea instanceof Phaser.Geom.Rectangle) input.hitArea.setSize(hit, hit);
    }

    this.drawChrome();
    this.renderBoard();
  }

  private updateCursor(): void {
    this.renderBoard();
  }

  private cursorStep(deltaRow: number, deltaCol: number): void {
    if (this.isFrozen()) return;
    const row = Phaser.Math.Clamp(Math.floor(this.cursorIndex / COLS) + deltaRow, 0, ROWS - 1);
    const col = Phaser.Math.Clamp((this.cursorIndex % COLS) + deltaCol, 0, COLS - 1);
    this.cursorIndex = row * COLS + col;
    this.updateCursor();
  }

  /* --------------------------------- chrome ---------------------------------- */

  private drawChrome(): void {
    const g = this.chromeG;
    if (!g) return;
    const m = this.metrics;
    g.clear();
    this.desk?.setPosition(0, 0).setSize(m.width, m.height);

    // Silver application window: hard shadow, raised frame, inner highlight.
    hardShadow(g, m.winX, m.winY, m.winW, m.winH, 3);
    bevelRect(g, m.winX, m.winY, m.winW, m.winH, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    bevelRect(g, m.winX + 2, m.winY + 2, m.winW - 4, m.winH - 4, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 1,
    });

    // Navy title bar with a stamped block mark and a groove underneath.
    pixelRect(g, m.titleX, m.titleY, m.titleW, TITLE_H, TITLE);
    pixelRect(g, m.titleX, m.titleY + TITLE_H - 1, m.titleW, 1, TITLE_DEEP);
    pixelRect(g, m.titleX, m.titleY + TITLE_H, m.titleW, 1, CHROME_DARK);
    pixelRect(g, m.titleX, m.titleY + TITLE_H + 1, m.titleW, 1, CHROME_LIGHT);
    stampSprite(
      g,
      TITLE_ICON,
      { X: CHROME_LIGHT },
      m.titleX + 9,
      m.titleY + Math.floor(TITLE_H / 2),
      1,
    );

    // Sunken HUD wells: score, moves, best.
    for (const well of m.wells) {
      wellRect(g, well.x, well.y, well.w, well.h, PAPER, {
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
    }

    // Goal strip: one row per goal with a swatch and a segmented meter.
    wellRect(g, m.innerX, m.goalY, m.innerW, m.goalH, PAPER, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    const goals = this.session.level.goals;
    for (let index = 0; index < goals.length && index < MAX_GOAL_ROWS; index += 1) {
      const goal = goals[index];
      if (!goal) continue;
      const rowY = m.goalY + 4 + index * GOAL_ROW_H;
      if (goal.type === "collect") {
        const swatch = slabSkin(goal.color).base;
        pixelRect(g, m.innerX + 8, rowY + 2, 8, 8, INK);
        pixelRect(g, m.innerX + 9, rowY + 3, 6, 6, swatch);
      }
      const meterX = m.innerX + 8;
      const meterW = m.innerW - 16;
      const meterY = rowY + GOAL_ROW_H - 4;
      pixelRect(g, meterX, meterY, meterW, 2, MIX.silverLight);
      const progress = goalProgress(goal, this.session.state);
      const fraction = goal.value > 0 ? Math.max(0, Math.min(1, progress / goal.value)) : 0;
      const segments = Math.max(1, Math.floor(meterW / 4));
      const filled = Math.min(segments, Math.round(fraction * segments));
      const fill = goal.type === "score" ? VGA.navy : slabSkin(goal.color).base;
      for (let segment = 0; segment < filled; segment += 1) {
        pixelRect(g, meterX + segment * 4, meterY, 3, 2, fill);
      }
    }

    // The board tray: a black sunken well with a faint dither and grid seams.
    wellRect(g, m.trayX, m.trayY, m.trayW, m.trayH, WELL, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    ditherFill(g, m.trayX + 2, m.trayY + 2, m.trayW - 4, m.trayH - 4, WELL, C.fieldDeep, DITHER.check25, 4);
    if (this.cellSize >= 7) {
      for (let col = 1; col < COLS; col += 1) {
        pixelRect(
          g,
          this.boardLeft + col * this.cellSize,
          this.boardTop,
          1,
          this.cellSize * ROWS,
          col % 3 === 0 ? GRID_MAJOR : GRID,
        );
      }
      for (let row = 1; row < ROWS; row += 1) {
        pixelRect(
          g,
          this.boardLeft,
          this.boardTop + row * this.cellSize,
          this.cellSize * COLS,
          1,
          row % 3 === 0 ? GRID_MAJOR : GRID,
        );
      }
    }

    // Status line under the tray.
    wellRect(g, m.innerX, m.statusY, m.innerW, m.statusH, PAPER, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
  }

  /* -------------------------------- rendering -------------------------------- */

  private renderBoard(): void {
    const g = this.boardG;
    if (!g) return;
    g.clear();
    if (this.cellSize <= 0) return;

    for (let index = 0; index < ROWS * COLS; index += 1) {
      const cell = this.session.state.board[index];
      if (!cell) continue;
      const row = Math.floor(index / COLS);
      const col = index % COLS;
      const offset = this.shakeCell === index ? this.shakeOffset : 0;
      const scale = this.spawnCells.has(index) ? this.spawnT : 1;
      this.drawSlab(
        g,
        this.boardLeft + col * this.cellSize + offset,
        this.boardTop + row * this.cellSize,
        cell,
        scale,
      );
    }

    this.drawHints(g);
    this.drawCursor(g);
  }

  /** One beveled VGA slab with a stamped mark; power cells get an extra ring. */
  private drawSlab(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    cell: Cell,
    scale = 1,
  ): void {
    const gap = Math.max(1, Math.floor(this.cellSize * 0.08));
    const size = Math.max(4, Math.round((this.cellSize - gap) * scale));
    const sx = Math.round(x + (this.cellSize - size) / 2);
    const sy = Math.round(y + (this.cellSize - size) / 2);
    const skin = cell.power ? POWER_SKIN[cell.power] : slabSkin(cell.color);
    const thickness = size >= 18 ? 2 : 1;
    bevelRect(g, sx, sy, size, size, {
      fill: skin.base,
      light: skin.light,
      dark: skin.dark,
      thickness,
    });

    const cx = Math.round(sx + size / 2);
    const cy = Math.round(sy + size / 2);
    if (cell.power) {
      const radius = Math.max(4, Math.floor(size * 0.42));
      pixelEllipseOutline(g, cx, cy, radius, radius, skin.light, 1);
    }

    const rows = cell.power ? POWER_MARK[cell.power] : COLOR_MARK[cell.color];
    const palette = cell.power ? POWER_MARK_PALETTE[cell.power] : MARK_PALETTE;
    const markScale = Math.max(1, Math.min(3, Math.floor(size / 16)));
    stampSprite(g, rows, shadowPalette(palette), cx + markScale, cy + markScale, markScale);
    stampSprite(g, rows, palette, cx, cy, markScale);
  }

  private drawHints(g: Phaser.GameObjects.Graphics): void {
    if (this.hintCells.length === 0) return;
    const color = this.hintAlpha > 0.65 ? HINT : VGA.olive;
    const size = Math.round(this.cellSize) - 2;
    for (const index of this.hintCells) {
      const row = Math.floor(index / COLS);
      const col = index % COLS;
      const x = Math.round(this.boardLeft + col * this.cellSize) + 1;
      const y = Math.round(this.boardTop + row * this.cellSize) + 1;
      for (let step = 0; step < size; step += 4) {
        const run = Math.min(2, size - step);
        pixelRect(g, x + step, y, run, 1, color);
        pixelRect(g, x + step, y + size - 1, run, 1, color);
        pixelRect(g, x, y + step, 1, run, color);
        pixelRect(g, x + size - 1, y + step, 1, run, color);
      }
    }
  }

  private drawCursor(g: Phaser.GameObjects.Graphics): void {
    if (this.cellSize <= 0) return;
    const row = Math.floor(this.cursorIndex / COLS);
    const col = this.cursorIndex % COLS;
    const x = Math.round(this.boardLeft + col * this.cellSize) + 1;
    const y = Math.round(this.boardTop + row * this.cellSize) + 1;
    const span = Math.round(this.cellSize) - 2;
    const t = 2;
    const len = Math.max(4, Math.min(9, Math.floor(this.cellSize * 0.24)));
    const x1 = x + span;
    const y1 = y + span;
    pixelRect(g, x, y, len, t, CURSOR);
    pixelRect(g, x, y, t, len, CURSOR);
    pixelRect(g, x1 - len, y, len, t, CURSOR);
    pixelRect(g, x1 - t, y, t, len, CURSOR);
    pixelRect(g, x, y1 - t, len, t, CURSOR);
    pixelRect(g, x, y1 - len, t, len, CURSOR);
    pixelRect(g, x1 - len, y1 - t, len, t, CURSOR);
    pixelRect(g, x1 - t, y1 - len, t, len, CURSOR);
  }

  private showHints(cells: number[]): void {
    this.clearHints();
    this.hintCells = [...cells];
    this.hintAlpha = 1;
    this.renderBoard();
    this.hintTween = this.tweens.add({
      targets: this,
      hintAlpha: 0.3,
      duration: 380,
      yoyo: true,
      repeat: 2,
      ease: steppedEase,
      onUpdate: () => this.renderBoard(),
      onComplete: () => {
        this.hintTween = null;
        this.hintCells = [];
        this.hintAlpha = 1;
        this.renderBoard();
      },
    });
  }

  private clearHints(): void {
    this.hintTween?.stop();
    this.hintTween = null;
    this.hintCells = [];
    this.hintAlpha = 1;
  }

  /* ---------------------------------- input ---------------------------------- */

  private tapCell(index: number): void {
    if (this.isFrozen()) return;
    this.cursorIndex = index;
    this.updateCursor();
    this.clearHints();
    const before = new Map<number, ColorId>();
    this.session.state.board.forEach((cell, cellIndex) => {
      if (cell) before.set(cellIndex, cell.color);
    });
    const outcome = this.session.tap(index);
    if (outcome.kind === "none") {
      this.shake(index);
      this.toast(outcome.reason === "empty" ? "Cell is already empty" : "Single block - tap a group of 2+");
      this.resetIdle();
      return;
    }
    this.animateOutcome(index, outcome, before);
    this.renderBoard();
    this.updateHud();
    this.resetIdle();
  }

  private shake(index: number): void {
    this.shakeCell = index;
    this.shakeOffset = -2;
    this.tweens.add({
      targets: this,
      shakeOffset: 2,
      duration: 60,
      yoyo: true,
      repeat: 2,
      ease: steppedEase,
      onUpdate: () => this.renderBoard(),
      onComplete: () => {
        this.shakeCell = -1;
        this.shakeOffset = 0;
        this.renderBoard();
      },
    });
  }

  private animateOutcome(
    index: number,
    outcome: TapOutcome,
    before: ReadonlyMap<number, ColorId>,
  ): void {
    const row = Math.floor(index / COLS);
    const col = index % COLS;
    const cx = Math.round(this.boardLeft + (col + 0.5) * this.cellSize);
    const cy = Math.round(this.boardTop + (row + 0.5) * this.cellSize);

    for (const cellIndex of outcome.cells.slice(0, 16)) {
      this.burst(cellIndex, slabSkin(before.get(cellIndex) ?? "yellow").base);
    }

    const ringColor = outcome.power
      ? POWER_SKIN[outcome.power].light
      : slabSkin(before.get(index) ?? "yellow").light;
    this.ring(cx, cy, ringColor, Math.max(12, Math.round(this.cellSize * 1.3)));

    if (outcome.gained > 0) this.scorePlate(cx, cy, outcome.gained);

    if (outcome.spawned.length > 0) {
      this.spawnTween?.stop();
      this.spawnCells = new Set(outcome.spawned);
      this.spawnT = 0.4;
      this.spawnTween = this.tweens.add({
        targets: this,
        spawnT: 1,
        duration: 200,
        ease: steppedEase,
        onUpdate: () => this.renderBoard(),
        onComplete: () => {
          this.spawnTween = null;
          this.spawnCells.clear();
          this.renderBoard();
        },
      });
    }

    if (outcome.shuffled) this.toast("No moves left - board shuffled");
  }

  /** Four stepped pixel shards flying out of a popped cell. */
  private burst(index: number, color: number): void {
    const row = Math.floor(index / COLS);
    const col = index % COLS;
    const cx = Math.round(this.boardLeft + (col + 0.5) * this.cellSize);
    const cy = Math.round(this.boardTop + (row + 0.5) * this.cellSize);
    const size = Math.max(2, Math.floor(this.cellSize * 0.16));
    const reach = Math.max(6, Math.round(this.cellSize * 0.55));
    const dirs = [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ] as const;
    for (const [dx, dy] of dirs) {
      const shard = this.add.rectangle(cx, cy, size, size, color).setDepth(5);
      this.tweens.add({
        targets: shard,
        x: cx + dx * reach,
        y: cy + dy * reach,
        alpha: 0,
        scaleX: 0.3,
        scaleY: 0.3,
        duration: 240,
        ease: steppedEase,
        onComplete: () => shard.destroy(),
      });
    }
  }

  /** Expanding stepped pixel ring at the tapped cell. */
  private ring(cx: number, cy: number, color: number, maxRadius: number): void {
    const g = this.add.graphics().setDepth(4);
    const holder = { t: 0 };
    this.tweens.add({
      targets: holder,
      t: 1,
      duration: 260,
      ease: steppedEase,
      onUpdate: () => {
        g.clear();
        const radius = Math.max(3, Math.round(maxRadius * holder.t));
        pixelEllipseOutline(g, cx, cy, radius, radius, color, 2);
      },
      onComplete: () => g.destroy(),
    });
  }

  /** Beveled score plate that lifts off the popped group. */
  private scorePlate(cx: number, cy: number, gained: number): void {
    const label = `+${gained}`;
    const width = Math.max(38, label.length * 8 + 12);
    const g = this.add.graphics().setDepth(6);
    const text = this.add
      .text(0, 0, label, pixelTextStyle(14, hex(INK), { bold: true }))
      .setOrigin(0.5)
      .setDepth(7);
    const holder = { t: 0 };
    const draw = (): void => {
      const lift = Math.round(holder.t * 26);
      const x = Math.round(cx - width / 2);
      const y = Math.round(cy - 12 - lift);
      g.clear();
      hardShadow(g, x, y, width, 16, 1);
      bevelRect(g, x, y, width, 16, {
        fill: CHROME,
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 1,
      });
      wellRect(g, x + 2, y + 2, width - 4, 12, PAPER, { thickness: 1 });
      text.setPosition(Math.round(cx), y + 8).setAlpha(1 - holder.t);
    };
    draw();
    this.tweens.add({
      targets: holder,
      t: 1,
      duration: 700,
      ease: steppedEase,
      onUpdate: draw,
      onComplete: () => {
        g.destroy();
        text.destroy();
      },
    });
  }

  /* ----------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip("level", levelLabel(session.levelIndex));
    this.shell.setChip("goal", session.level.goals.map(goalText).join(" + "));
    this.shell.setChip("score", String(session.state.score));
    this.shell.setChip("best", String(session.bestScore));
    this.shell.setChip("moves", String(session.state.moves));

    this.wellValues[0]?.setText(String(session.state.score));
    this.wellValues[1]?.setText(String(session.state.moves));
    this.wellValues[2]?.setText(String(session.bestScore));
    this.wellValues[1]?.setColor(hex(session.state.moves <= 3 ? VGA.red : INK));
    this.titleMeta?.setText(`LV ${session.levelIndex} \u00b7 ${ROWS}x${COLS}`);

    const goals = session.level.goals;
    this.goalLabels.forEach((text, index) => {
      const goal = goals[index];
      text.setVisible(Boolean(goal));
      if (!goal) return;
      text.setText(goalText(goal));
    });
    this.goalValues.forEach((text, index) => {
      const goal = goals[index];
      text.setVisible(Boolean(goal));
      if (!goal) return;
      text.setText(`${goalProgress(goal, session.state)}/${goal.value}`);
    });

    this.drawChrome();
  }

  private toast(message: string): void {
    this.setStatus(message, "info");
    this.toastTimer?.remove(false);
    this.toastTimer = this.time.delayedCall(1600, () => {
      this.toastTimer = null;
      this.setStatus(DEFAULT_STATUS, "info");
    });
  }

  private setStatus(message: string, kind: "info" | "good" | "bad" = "info"): void {
    const color = kind === "good" ? MIX.deepGreen : kind === "bad" ? VGA.maroon : MUTED;
    const max = Math.max(10, Math.floor((this.metrics.innerW - 16) / 7));
    const shown = message.length > max ? `${message.slice(0, Math.max(1, max - 2))}..` : message;
    this.statusText?.setText(shown).setColor(hex(color));
  }

  private resetIdle(): void {
    this.idleTimer?.remove(false);
    this.idleTimer = null;
    if (this.isFrozen()) return;
    this.idleTimer = this.time.delayedCall(4500, () => {
      this.idleTimer = null;
      if (this.isFrozen()) return;
      const group = this.session.hint();
      if (group.length > 0) this.showHints(group);
    });
  }

  private handleWin(result: WinResult): void {
    this.updateHud();
    this.time.delayedCall(420, () => {
      if (!this.session.over || this.session.levelIndex !== result.level) return;
      const stars = result.won
        ? `${"★".repeat(result.stars)}${"☆".repeat(Math.max(0, 3 - result.stars))}`
        : "☆☆☆";
      const title = result.won
        ? result.level >= CAMPAIGN_LEVELS
          ? "Campaign complete!"
          : "Level complete"
        : "Out of moves";
      const note = result.cheated
        ? " Cheat run - progress was not saved."
        : result.best
          ? " New best!"
          : "";
      const actions: DialogAction[] = [{ label: "Replay", onClick: () => this.restartLevel() }];
      if (result.won) {
        actions.push({
          label: result.level >= CAMPAIGN_LEVELS ? "Start endless" : "Next level",
          variant: "primary",
          onClick: () => this.nextLevel(),
        });
      } else {
        actions.push({ label: "Retry", variant: "primary", onClick: () => this.restartLevel() });
      }
      actions.push({ label: "Home", onClick: () => this.goHome() });
      this.shell.showDialog("result", {
        title,
        body: `${stars}  Score ${result.score} - ${result.moves} moves left - best ${this.session.bestScore}.${note}`,
        actions,
      });
    });
  }
}

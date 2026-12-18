/*
 * Phaser view for word-search: a "papan cari kata" OS 9x window on a navy
 * dithered desk. The 10x10 grid sits on a paper board well; the active
 * selection is a thick navy frame with endpoint markers, the keyboard/pad
 * cursor is a distinct set of outer corner ticks, found words are stamped
 * with a green line on the grid and a tick in the word list, and hints get
 * inner corner brackets plus a diamond marker. Rules and progress live in
 * logic.ts/session.ts; this file renders a session snapshot and forwards
 * pointer, keyboard and pad input.
 */
import Phaser from "phaser";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  ditherFill,
  ditherPolygon,
  fillPolygon,
  hardShadow,
  hex,
  patternTexture,
  pixelEllipse,
  pixelEllipseOutline,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  stampSprite,
  wellRect,
  type PixelTextSize,
} from "../../engine/pixel";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import { CAMPAIGN_LEVELS } from "./levels";
import { SIZE, type Cell } from "./logic";
import { WordSearchSession, formatTime, type SelectResult, type WinResult } from "./session";

const C = cartridge("word-search");

/* Cartridge desk plus OS 9x chrome: silver window, navy title bar, paper. */
const FIELD = C.field;
const FIELD_DEEP = C.fieldDeep;
const PAPER = C.paper;
const INK = C.ink;
const INK_MUTED = MIX.inkMuted;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const TITLE = VGA.navy;
const TITLE_INK = VGA.white;
const GOOD = C.accent;
const REWARD = C.reward;
const DANGER = C.danger;
const PROP = C.prop;
const SLOT_FACE = MIX.silverLight;

const TITLE_H = 22;
const DESKTOP_KEY = "word-search-desktop";

/** Magnifier stamped into the navy title bar. */
const TITLE_ICON: readonly string[] = [
  "..#####....",
  ".#.....#...",
  "#.......#..",
  "#..###..#..",
  "#..###..#..",
  "#.......#..",
  ".#.....#...",
  "..#####....",
  "....#####..",
  ".....#####.",
  "......####.",
];

const PAD_CONTROLS = ["up", "down", "left", "right", "ok", "cancel", "hint"] as const;

export interface WordSearchSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface WordRect extends Rect {
  wordX: number;
  wordY: number;
  wordW: number;
}

interface Metrics {
  winX: number;
  winY: number;
  winW: number;
  winH: number;
  innerX: number;
  innerY: number;
  innerW: number;
  innerH: number;
  statusRect: Rect;
  gridLeft: number;
  gridTop: number;
  cell: number;
  gridSize: number;
  panelX: number;
  panelY: number;
  panelW: number;
  panelH: number;
  messageX: number;
  messageY: number;
  messageWidth: number;
}

interface WordNode {
  word: Phaser.GameObjects.Text;
  clue: Phaser.GameObjects.Text;
  index: number;
  rect: WordRect;
}

function clampInt(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(value)));
}

/** Snap a layout coordinate down to the even pixel grid. */
function snap2(value: number): number {
  return Math.floor(value / 2) * 2;
}

/** Cell letter size is picked from the tested pixel steps only. */
function letterSizeForCell(cell: number): PixelTextSize {
  if (cell >= 40) return 24;
  if (cell >= 32) return 16;
  if (cell >= 24) return 14;
  return 12;
}

function reducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches === true
  );
}

/** Green check stamp drawn with square pixel runs. */
function drawCheck(
  g: Phaser.GameObjects.Graphics,
  cx: number,
  cy: number,
  color: number,
  scale = 1,
): void {
  const arm = 4 * scale;
  const drop = 3 * scale;
  pixelLine(g, cx - arm, cy, cx - 1, cy + drop, color, 2);
  pixelLine(g, cx - 1, cy + drop, cx + arm, cy - drop, color, 2);
}

/** White cross stamped over a rejected (missed) line. */
function drawCross(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  size: number,
  color: number,
): void {
  pixelLine(g, x, y, x + size, y + size, color, 2);
  pixelLine(g, x + size, y, x, y + size, color, 2);
}

/** Thick rectangular frame around a box. */
function frameRect(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  w: number,
  h: number,
  color: number,
  t: number,
): void {
  pixelRect(g, x, y, w, t, color);
  pixelRect(g, x, y + h - t, w, t, color);
  pixelRect(g, x, y, t, h, color);
  pixelRect(g, x + w - t, y, t, h, color);
}

/** Corner brackets hugging the inside edges of a box (hint marker). */
function cornerBrackets(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  w: number,
  h: number,
  color: number,
): void {
  const t = 2;
  const len = Math.max(4, Math.min(10, Math.floor(Math.min(w, h) * 0.3)));
  const x1 = x + w - 1;
  const y1 = y + h - 1;
  pixelRect(g, x, y, len, t, color);
  pixelRect(g, x, y, t, len, color);
  pixelRect(g, x1 - len + 1, y, len, t, color);
  pixelRect(g, x1 - t + 1, y, t, len, color);
  pixelRect(g, x, y1 - t + 1, len, t, color);
  pixelRect(g, x, y1 - len + 1, t, len, color);
  pixelRect(g, x1 - len + 1, y1 - t + 1, len, t, color);
  pixelRect(g, x1 - t + 1, y1 - len + 1, t, len, color);
}

/** Outer corner ticks sitting just outside a cell (pad cursor marker). */
function outerCornerTicks(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  cell: number,
  color: number,
): void {
  const t = 2;
  const len = 7;
  const o = 2;
  pixelRect(g, x - o, y - o, len, t, color);
  pixelRect(g, x - o, y - o, t, len, color);
  pixelRect(g, x + cell + o - len, y - o, len, t, color);
  pixelRect(g, x + cell + o - t, y - o, t, len, color);
  pixelRect(g, x - o, y + cell + o - t, len, t, color);
  pixelRect(g, x - o, y + cell + o - len, t, len, color);
  pixelRect(g, x + cell + o - len, y + cell + o - t, len, t, color);
  pixelRect(g, x + cell + o - t, y + cell + o - len, t, len, color);
}

/**
 * Arrowhead at the far end of a selection, pointing along the pick direction:
 * apex at the cell edge, base wings behind it.
 */
function drawEndArrow(
  g: Phaser.GameObjects.Graphics,
  cx: number,
  cy: number,
  dx: number,
  dy: number,
  cell: number,
  color: number,
): void {
  const diag = dx !== 0 && dy !== 0;
  const shrink = diag ? Math.SQRT1_2 : 1;
  const ux = dx * shrink;
  const uy = dy * shrink;
  const px = -uy;
  const py = ux;
  const reach = Math.max(8, cell / 2 - 2);
  const baseBack = Math.min(12, reach - 2);
  const wing = 6;
  const apexX = cx + ux * reach;
  const apexY = cy + uy * reach;
  const baseX = apexX - ux * baseBack;
  const baseY = apexY - uy * baseBack;
  fillPolygon(
    g,
    [
      [apexX, apexY],
      [baseX + px * wing, baseY + py * wing],
      [baseX - px * wing, baseY - py * wing],
    ],
    color,
  );
}

/** Phaser view for word-search; rules and progress live in logic.ts/session.ts. */
export class WordSearchScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: WordSearchSceneHooks;
  private readonly session: WordSearchSession;

  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private chromeG: Phaser.GameObjects.Graphics | null = null;
  private meterG: Phaser.GameObjects.Graphics | null = null;
  private gridG: Phaser.GameObjects.Graphics | null = null;
  private markG: Phaser.GameObjects.Graphics | null = null;
  private themeText: Phaser.GameObjects.Text | null = null;
  private hintText: Phaser.GameObjects.Text | null = null;
  private messageText: Phaser.GameObjects.Text | null = null;
  private windowTitleText: Phaser.GameObjects.Text | null = null;
  private windowMetaText: Phaser.GameObjects.Text | null = null;
  private readonly cellTexts: Phaser.GameObjects.Text[] = [];
  private readonly hitZones: Phaser.GameObjects.Zone[] = [];
  private wordNodes: WordNode[] = [];

  private metrics: Metrics = {
    winX: 0,
    winY: 0,
    winW: 0,
    winH: 0,
    innerX: 0,
    innerY: 0,
    innerW: 0,
    innerH: 0,
    statusRect: { x: 0, y: 0, width: 0, height: 0 },
    gridLeft: 0,
    gridTop: 0,
    cell: 32,
    gridSize: 320,
    panelX: 0,
    panelY: 0,
    panelW: 200,
    panelH: 200,
    messageX: 0,
    messageY: 0,
    messageWidth: 320,
  };

  private dragging = false;
  private padVisible = true;
  private flashCells: Cell[] = [];
  private flashOk = true;
  private flashTimer: Phaser.Time.TimerEvent | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, hooks: WordSearchSceneHooks) {
    super("word-search");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new WordSearchSession({
      onHud: () => this.updateHud(),
      onWin: (result) => this.handleWin(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(FIELD);

    this.desktop = this.add
      .tileSprite(
        0,
        0,
        this.scale.width,
        this.scale.height,
        patternTexture(this, DESKTOP_KEY, FIELD, FIELD_DEEP, DITHER.check50, 2),
      )
      .setOrigin(0, 0)
      .setDepth(-10);

    this.chromeG = this.add.graphics().setDepth(0);
    this.meterG = this.add.graphics().setDepth(1);
    this.gridG = this.add.graphics().setDepth(2);
    this.markG = this.add.graphics().setDepth(3);

    this.windowTitleText = this.makeText("WORDSEARCH.EXE", 12, TITLE_INK, { bold: true }).setDepth(4);
    this.windowMetaText = this.makeText("", 12, TITLE_INK, { bold: true, originX: 1 }).setDepth(4);

    this.themeText = this.makeText("", 14, TITLE, { bold: true }).setDepth(4);
    this.hintText = this.makeText("", 12, DANGER, { bold: true }).setDepth(4);
    this.messageText = this.makeText("", 12, INK, { bold: true }).setDepth(4).setMaxLines(1);

    this.buildCells();

    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.keyboard?.off("keydown", this.handleKey, this);
      this.input.off("pointermove", this.handlePointerMove, this);
      this.input.off("pointerup", this.handlePointerUp, this);
      this.input.off("pointerupoutside", this.handlePointerUp, this);
      this.cancelFlash();
      this.cancelResult();
    });

    this.rebuildLevel();
    if (this.session.consumeHelpPrompt()) this.hooks.onHelp();
  }

  update(): void {
    this.session.setFrozen(this.shell.isPaused() || this.shell.isDialogOpen());
    this.session.tick();

    const pressed = {
      up: this.shell.consumePress(0, "up"),
      down: this.shell.consumePress(0, "down"),
      left: this.shell.consumePress(0, "left"),
      right: this.shell.consumePress(0, "right"),
      ok: this.shell.consumePress(0, "ok"),
      cancel: this.shell.consumePress(0, "cancel"),
      hint: this.shell.consumePress(0, "hint"),
    };
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;

    if (pressed.up) this.moveCursor(-1, 0);
    if (pressed.down) this.moveCursor(1, 0);
    if (pressed.left) this.moveCursor(0, -1);
    if (pressed.right) this.moveCursor(0, 1);
    if (pressed.ok) this.confirmSelection();
    if (pressed.cancel) {
      this.session.cancelSelection();
      this.render();
    }
    if (pressed.hint) this.hintNow();
  }

  /* ------------------------------ lifecycle ------------------------------ */

  setPaused(paused: boolean): void {
    this.session.setFrozen(paused);
    if (paused) {
      this.scene.pause();
      return;
    }
    this.scene.resume();
    for (const control of PAD_CONTROLS) this.shell.consumePress(0, control);
    this.render();
    this.updateHud();
  }

  restartLevel(): void {
    this.cancelFlash();
    this.cancelResult();
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.session.restart();
    this.rebuildLevel();
  }

  nextLevel(): void {
    this.cancelFlash();
    this.cancelResult();
    this.shell.hideDialog("result");
    this.session.next();
    this.rebuildLevel();
  }

  /** Pause menu: wipe progress and start the campaign over at level 1. */
  newGame(): void {
    this.cancelFlash();
    this.cancelResult();
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.session.newGame();
    this.rebuildLevel();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.cancelFlash();
    this.cancelResult();
    this.shell.hideDialog("result");
    this.session.cheatJump(Math.max(1, Math.floor(index)));
    this.rebuildLevel();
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

  /* -------------------------------- cheats ------------------------------- */

  hintNow(): void {
    if (!this.canPlay()) return;
    if (!this.session.hintNow()) return;
    this.render();
    this.updateHud();
  }

  autoFindCheat(): void {
    if (!this.canPlay()) return;
    this.afterSelection(this.session.autoFind());
  }

  solveCheat(): void {
    if (!this.canPlay()) return;
    this.session.solveAll();
    this.render();
    this.updateHud();
  }

  toggleRevealCheat(): boolean {
    const revealed = this.session.toggleReveal();
    this.render();
    return revealed;
  }

  isRevealed(): boolean {
    return this.session.revealed;
  }

  /* ------------------------------ construction ---------------------------- */

  private makeText(
    content: string,
    size: PixelTextSize,
    color: number,
    options: {
      family?: "ui" | "display";
      bold?: boolean;
      originX?: number;
      originY?: number;
    } = {},
  ): Phaser.GameObjects.Text {
    const text = this.add.text(
      0,
      0,
      content,
      pixelTextStyle(size, hex(color), { family: options.family, bold: options.bold }),
    );
    text.setOrigin(options.originX ?? 0, options.originY ?? 0);
    return text;
  }

  private buildCells(): void {
    for (let index = 0; index < SIZE * SIZE; index += 1) {
      const text = this.makeText("", 16, INK, { bold: true, originX: 0.5, originY: 0.5 }).setDepth(4);
      this.cellTexts.push(text);

      const row = Math.floor(index / SIZE);
      const col = index % SIZE;
      const zone = this.add.zone(0, 0, 10, 10).setInteractive({ useHandCursor: true }).setDepth(6);
      zone.on("pointerdown", () => this.handleCellDown([row, col]));
      this.hitZones.push(zone);
    }
  }

  /* ------------------------------ rendering ------------------------------ */

  private rebuildLevel(): void {
    this.cancelFlash();
    this.cancelResult();
    for (const node of this.wordNodes) {
      node.word.destroy();
      node.clue.destroy();
    }
    this.wordNodes = [];

    this.session.level.words.forEach((entry, index) => {
      const word = this.makeText(entry.word, 14, INK, { bold: true }).setDepth(4);
      const clue = this.makeText(entry.clue, 12, INK_MUTED, {}).setDepth(4);
      this.wordNodes.push({
        word,
        clue,
        index,
        rect: { x: 0, y: 0, width: 0, height: 0, wordX: 0, wordY: 0, wordW: 0 },
      });
    });

    if (this.themeText) {
      const index = this.session.levelIndex;
      this.themeText.setText(
        index <= CAMPAIGN_LEVELS ? `Level ${index} - ${this.session.level.theme}` : `Endless ${index} - ${this.session.level.theme}`,
      );
    }

    this.layout();
    this.updateHud();
  }

  private layout(): void {
    const width = this.scale.width;
    const height = this.scale.height;
    if (width < 2 || height < 2) return;

    const margin = width < 480 ? 8 : 16;
    /* The shared touch pad floats over the bottom of the stage. */
    const padBand = clampInt(height * 0.17, 84, 150);
    const availH = Math.max(200, height - padBand - margin * 2);
    const winW = snap2(Math.min(Math.max(240, width - margin * 2), 880));
    const winH = snap2(Math.min(availH, 720));
    const winX = snap2((width - winW) / 2);
    const winY = snap2(margin + Math.max(0, (availH - winH) / 2));

    const innerX = winX + 8;
    const innerY = winY + TITLE_H + 8;
    const innerW = Math.max(160, winW - 16);
    const innerH = Math.max(120, winH - TITLE_H - 16);
    const innerBottom = innerY + innerH;
    const gap = 6;
    const statusH = 28;

    const sideBySide = width >= 620 && width / Math.max(1, height) >= 1.05 && innerW >= 560;

    let gridLeft: number;
    let gridTop: number;
    let cell: number;
    let statusRect: Rect;
    let panelX: number;
    let panelY: number;
    let panelW: number;
    let panelH: number;

    if (sideBySide) {
      const panelNeedW = clampInt(innerW * 0.34, 180, 340);
      const gridAvailW = Math.max(160, innerW - panelNeedW - gap);
      const gridAvailH = Math.max(120, innerH - statusH - gap);
      cell = Math.max(16, Math.floor(Math.min(gridAvailW, gridAvailH, 520) / SIZE));
      const gridSize = cell * SIZE;
      gridLeft = innerX;
      gridTop = innerY + snap2(Math.max(0, (gridAvailH - gridSize) / 2));
      statusRect = {
        x: gridLeft,
        y: snap2(gridTop + gridSize + gap),
        width: gridSize,
        height: statusH,
      };
      panelX = snap2(gridLeft + gridSize + 12);
      panelY = innerY;
      panelW = Math.max(140, innerX + innerW - panelX);
      panelH = innerH;
    } else {
      const count = Math.max(1, this.session.level.words.length);
      const columns = innerW >= 300 && count > 3 ? 2 : 1;
      const rows = Math.max(1, Math.ceil(count / columns));
      /* Panel budget: header, one two-line row per word, hint lines, padding. */
      const panelNeedH = 38 + rows * 32 + 28 + 8;
      const gridByHeight = innerH - statusH - gap * 2 - panelNeedH;
      const target = Math.min(innerW, innerH * 0.6, 440, gridByHeight);
      cell = Math.max(15, Math.floor(target / SIZE));
      const gridSize = cell * SIZE;
      gridLeft = innerX + snap2((innerW - gridSize) / 2);
      gridTop = innerY;
      statusRect = {
        x: innerX,
        y: snap2(gridTop + gridSize + gap),
        width: innerW,
        height: statusH,
      };
      panelX = innerX;
      panelY = snap2(statusRect.y + statusH + gap);
      panelW = innerW;
      panelH = Math.max(72, innerBottom - panelY);
    }

    const gridSize = cell * SIZE;
    this.metrics = {
      winX,
      winY,
      winW,
      winH,
      innerX,
      innerY,
      innerW,
      innerH,
      statusRect,
      gridLeft,
      gridTop,
      cell,
      gridSize,
      panelX,
      panelY,
      panelW,
      panelH,
      messageX: statusRect.x,
      messageY: statusRect.y,
      messageWidth: statusRect.width,
    };

    this.desktop?.setSize(width, height);
    this.windowTitleText?.setPosition(winX + 24, winY + 6);
    this.windowMetaText?.setPosition(winX + winW - 9, winY + 6);

    this.positionCells();
    this.layoutPanel();
    this.drawChrome();
    this.drawMeter();
    this.render();
  }

  private layoutPanel(): void {
    const { panelX, panelY, panelW, panelH, statusRect } = this.metrics;
    this.themeText?.setPosition(panelX + 8, panelY + 6).setFontSize(14);

    const count = this.wordNodes.length;
    const columns = panelW >= 300 && count > 3 ? 2 : 1;
    const rows = Math.max(1, Math.ceil(count / columns));
    const listTop = panelY + 30;
    const hintReserve = 28;
    const listH = Math.max(20, panelH - 30 - hintReserve - 8);
    const availItemH = listH / rows;
    const twoLine = availItemH >= 32;
    const itemH = twoLine
      ? clampInt(availItemH, 32, 44)
      : clampInt(availItemH, 18, 28);
    const colW = Math.floor((panelW - 16) / columns);

    this.wordNodes.forEach((node, position) => {
      const column = Math.floor(position / rows);
      const row = position % rows;
      const x = panelX + 8 + column * colW;
      const y = listTop + row * itemH;
      const wordX = x + 20;
      node.word.setPosition(wordX, y).setFontSize(14);
      const wordW = node.word.width;
      if (twoLine) {
        node.clue
          .setPosition(wordX, y + 16)
          .setFontSize(12)
          .setWordWrapWidth(Math.max(60, colW - 24))
          .setLineSpacing(2)
          .setMaxLines(2);
      } else {
        const clueX = wordX + wordW + 8;
        node.clue
          .setPosition(clueX, y + 1)
          .setFontSize(12)
          .setWordWrapWidth(Math.max(40, x + colW - clueX))
          .setMaxLines(1);
      }
      node.rect = {
        x,
        y: twoLine ? y + 1 : y + 2,
        width: colW,
        height: itemH,
        wordX,
        wordY: y,
        wordW,
      };
    });

    this.hintText
      ?.setPosition(panelX + 8, panelY + panelH - 26)
      .setFontSize(12)
      .setWordWrapWidth(Math.max(60, panelW - 16))
      .setLineSpacing(2)
      .setMaxLines(2);
    this.messageText
      ?.setPosition(statusRect.x + 8, statusRect.y + 8)
      .setFontSize(12)
      .setWordWrapWidth(Math.max(60, statusRect.width - 16))
      .setMaxLines(1);
  }

  private positionCells(): void {
    const { gridLeft, gridTop, cell } = this.metrics;
    const letterSize = letterSizeForCell(cell);
    this.hitZones.forEach((zone, index) => {
      const row = Math.floor(index / SIZE);
      const col = index % SIZE;
      zone.setPosition(gridLeft + (col + 0.5) * cell, gridTop + (row + 0.5) * cell);
      this.syncZone(zone, cell, cell);
    });
    this.cellTexts.forEach((text, index) => {
      const row = Math.floor(index / SIZE);
      const col = index % SIZE;
      text.setPosition(gridLeft + (col + 0.5) * cell, gridTop + (row + 0.5) * cell);
      text.setFontSize(letterSize);
    });
  }

  private syncZone(zone: Phaser.GameObjects.Zone, w: number, h: number): void {
    zone.setSize(w, h);
    const hitArea = zone.input?.hitArea;
    if (hitArea instanceof Phaser.Geom.Rectangle) hitArea.setSize(w, h);
  }

  private drawChrome(): void {
    const g = this.chromeG;
    if (!g) return;
    const m = this.metrics;
    const width = this.scale.width;
    const height = this.scale.height;
    g.clear();

    pixelEllipseOutline(g, 22, 22, 10, 10, FIELD_DEEP, 2);
    pixelEllipse(g, 22, 22, 2, 2, FIELD_DEEP);
    pixelEllipseOutline(g, Math.max(0, width - 22), 22, 10, 10, FIELD_DEEP, 2);
    pixelEllipse(g, Math.max(0, width - 22), 22, 2, 2, FIELD_DEEP);
    fillPolygon(
      g,
      [
        [0, height],
        [64, height],
        [0, height - 64],
      ],
      FIELD_DEEP,
    );
    ditherPolygon(
      g,
      [
        [width, 0],
        [width - 72, 0],
        [width, 72],
      ],
      FIELD_DEEP,
      { rowStep: 4, period: 8, duty: 4 },
    );

    hardShadow(g, m.winX, m.winY, m.winW, m.winH, 3, INK);
    bevelRect(g, m.winX, m.winY, m.winW, m.winH, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    bevelRect(g, m.winX + 2, m.winY + 2, m.winW - 4, m.winH - 4, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 1,
    });

    const titleX = m.winX + 3;
    const titleY = m.winY + 3;
    const titleW = m.winW - 6;
    pixelRect(g, titleX, titleY, titleW, TITLE_H, TITLE);
    pixelRect(g, titleX, titleY + TITLE_H, titleW, 2, INK);
    stampSprite(g, TITLE_ICON, { "#": TITLE_INK }, titleX + 11, titleY + Math.floor(TITLE_H / 2), 1);

    wellRect(g, m.statusRect.x, m.statusRect.y, m.statusRect.width, m.statusRect.height, PAPER, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });

    wellRect(g, m.panelX, m.panelY, m.panelW, m.panelH, PAPER, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    pixelRect(g, m.panelX + 8, m.panelY + 26, Math.max(0, m.panelW - 16), 2, SLOT_FACE);
    if (m.panelW > 48 && m.panelH > 48) {
      ditherPolygon(
        g,
        [
          [m.panelX + m.panelW - 4, m.panelY + m.panelH - 4],
          [m.panelX + m.panelW - 36, m.panelY + m.panelH - 4],
          [m.panelX + m.panelW - 4, m.panelY + m.panelH - 36],
        ],
        PROP,
        { rowStep: 4, period: 8, duty: 2 },
      );
    }

    wellRect(g, m.gridLeft - 6, m.gridTop - 6, m.gridSize + 12, m.gridSize + 12, PAPER, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
  }

  /** Segmented found meter in the title bar: one block per word in the level. */
  private drawMeter(): void {
    const g = this.meterG;
    if (!g) return;
    g.clear();
    const m = this.metrics;
    const total = Math.max(1, this.session.total);
    const found = this.session.foundCount;
    const segW = 12;
    const segH = 12;
    const segGap = 2;
    const totalW = total * segW + (total - 1) * segGap;
    const endX = m.winX + m.winW - 9 - 44;
    const startX = endX - totalW;
    if (startX < m.winX + 140) return;
    const y = m.winY + 5;
    for (let i = 0; i < total; i += 1) {
      const x = startX + i * (segW + segGap);
      if (i < found) {
        pixelRect(g, x, y, segW, segH, GOOD);
        drawCheck(g, x + Math.floor(segW / 2), y + Math.floor(segH / 2), VGA.white);
      } else {
        pixelRect(g, x, y, segW, segH, VGA.white);
        pixelRect(g, x + 2, y + 2, segW - 4, segH - 4, TITLE);
      }
    }
  }

  /**
   * One board render. Shape-coding, never colour alone: the selection is a
   * thick navy frame on a yellow face with a connecting line and endpoint
   * markers, the pad cursor is a set of outer corner ticks, found words get
   * a green strike line plus a bar in every cell, hints get inner corner
   * brackets and a diamond, a revealed word gets a dithered face with corner
   * dots, and a flash stamps a tick (found) or a cross (miss).
   */
  private render(): void {
    const gfx = this.gridG;
    const marks = this.markG;
    if (!gfx || !marks) return;
    const { gridLeft, gridTop, cell } = this.metrics;
    gfx.clear();
    marks.clear();
    if (cell < 4) return;

    const foundCells = new Set<string>();
    const revealCells = new Set<string>();
    this.session.level.placements.forEach((placement, index) => {
      const target = this.session.found[index] ? foundCells : this.session.revealed ? revealCells : null;
      if (!target) return;
      for (const [row, col] of placement.cells) target.add(`${row},${col}`);
    });

    const hintCells = new Set<string>();
    for (const hint of this.session.hints) {
      if (!this.session.isFound(hint.word)) hintCells.add(`${hint.row},${hint.col}`);
    }

    const selectionList = this.session.selectionCells();
    const selection = new Set<string>();
    for (const [row, col] of selectionList) selection.add(`${row},${col}`);

    const flash = new Set<string>();
    for (const [row, col] of this.flashCells) flash.add(`${row},${col}`);

    const centerOf = (row: number, col: number): [number, number] => [
      gridLeft + (col + 0.5) * cell,
      gridTop + (row + 0.5) * cell,
    ];

    for (let row = 0; row < SIZE; row += 1) {
      for (let col = 0; col < SIZE; col += 1) {
        const key = `${row},${col}`;
        const x = gridLeft + col * cell;
        const y = gridTop + row * cell;
        const ix = x + 2;
        const iy = y + 2;
        const iw = cell - 4;
        const ih = cell - 4;
        const inFlash = flash.has(key);
        const inFound = foundCells.has(key);
        const inSelection = selection.has(key) && !inFound;

        if (inFlash && !this.flashOk) {
          pixelRect(gfx, ix, iy, iw, ih, DANGER);
          frameRect(gfx, ix, iy, iw, ih, VGA.red, 2);
          const inset = Math.max(4, Math.floor(cell * 0.22));
          drawCross(gfx, x + inset, y + inset, cell - inset * 2, VGA.white);
        } else if (inFlash) {
          pixelRect(gfx, ix, iy, iw, ih, GOOD);
          frameRect(gfx, ix, iy, iw, ih, VGA.white, 2);
          const [cx, cy] = centerOf(row, col);
          drawCheck(gfx, cx, cy - 1, VGA.white, cell >= 36 ? 2 : 1);
        } else if (inFound) {
          wellRect(gfx, ix, iy, iw, ih, SLOT_FACE, {
            light: CHROME_LIGHT,
            dark: CHROME_DARK,
            thickness: cell >= 36 ? 2 : 1,
          });
          const barH = cell >= 32 ? 4 : 2;
          pixelRect(gfx, x + 4, y + cell - 4 - barH, cell - 8, barH, GOOD);
        } else if (inSelection) {
          pixelRect(gfx, ix, iy, iw, ih, REWARD);
          frameRect(gfx, ix, iy, iw, ih, TITLE, cell >= 36 ? 4 : 2);
        } else if (revealCells.has(key)) {
          ditherFill(gfx, ix, iy, iw, ih, PAPER, SLOT_FACE, DITHER.check25, 2);
          frameRect(gfx, ix, iy, iw, ih, PROP, 2);
          const dot = cell >= 32 ? 3 : 2;
          const di = 4;
          pixelRect(gfx, ix + di, iy + di, dot, dot, PROP);
          pixelRect(gfx, ix + iw - di - dot, iy + di, dot, dot, PROP);
          pixelRect(gfx, ix + di, iy + ih - di - dot, dot, dot, PROP);
          pixelRect(gfx, ix + iw - di - dot, iy + ih - di - dot, dot, dot, PROP);
        } else {
          wellRect(gfx, ix, iy, iw, ih, PAPER, {
            light: CHROME_LIGHT,
            dark: CHROME_DARK,
            thickness: cell >= 36 ? 2 : 1,
          });
        }
      }
    }

    /* Green strike line through every found word, offset below the letters. */
    this.session.level.placements.forEach((placement, index) => {
      if (!this.session.found[index]) return;
      const first = placement.cells[0];
      const last = placement.cells[placement.cells.length - 1];
      if (!first || !last) return;
      const dr = Math.sign(last[0] - first[0]);
      const dc = Math.sign(last[1] - first[1]);
      const diag = dr !== 0 && dc !== 0;
      const off = (cell * 0.26) / (diag ? Math.SQRT2 : 1);
      let ox = -dr * off;
      let oy = dc * off;
      if (oy < 0) {
        ox = -ox;
        oy = -oy;
      }
      const [x0, y0] = centerOf(first[0], first[1]);
      const [x1, y1] = centerOf(last[0], last[1]);
      pixelLine(gfx, x0 + ox, y0 + oy, x1 + ox, y1 + oy, GOOD, cell >= 36 ? 4 : 2);
    });

    /* Connecting line along a straight in-progress selection. */
    const selFirst = selectionList[0];
    const selLast = selectionList[selectionList.length - 1];
    let selStraight = false;
    let selDx = 0;
    let selDy = 0;
    if (selFirst && selLast && selectionList.length > 1) {
      const dr = selLast[0] - selFirst[0];
      const dc = selLast[1] - selFirst[1];
      selStraight = dr === 0 || dc === 0 || Math.abs(dr) === Math.abs(dc);
      selDx = Math.sign(dc);
      selDy = Math.sign(dr);
      if (selStraight) {
        const [x0, y0] = centerOf(selFirst[0], selFirst[1]);
        const [x1, y1] = centerOf(selLast[0], selLast[1]);
        pixelLine(gfx, x0, y0, x1, y1, TITLE, cell >= 36 ? 4 : 2);
      }
    }

    /* Hint brackets + diamond, then the pad cursor ticks outside the cell. */
    for (let row = 0; row < SIZE; row += 1) {
      for (let col = 0; col < SIZE; col += 1) {
        const key = `${row},${col}`;
        const x = gridLeft + col * cell;
        const y = gridTop + row * cell;
        if (hintCells.has(key) && !foundCells.has(key) && !flash.has(key)) {
          const inSelection = selection.has(key);
          if (!inSelection && !revealCells.has(key)) {
            ditherFill(gfx, x + 4, y + 4, cell - 8, cell - 8, PAPER, REWARD, DITHER.check25, 2);
          }
          const inset = inSelection ? 6 : 2;
          cornerBrackets(gfx, x + inset, y + inset, cell - inset * 2, cell - inset * 2, DANGER);
          const cx = x + Math.floor(cell / 2);
          const ty = y + (inSelection ? 8 : 4);
          fillPolygon(
            gfx,
            [
              [cx, ty],
              [cx + 4, ty + 4],
              [cx, ty + 8],
              [cx - 4, ty + 4],
            ],
            DANGER,
          );
        }
        if (this.session.cursor[0] === row && this.session.cursor[1] === col && !this.session.over) {
          outerCornerTicks(gfx, x, y, cell, TITLE);
        }
      }
    }

    /* Selection endpoint markers: start corner square, end arrow or square. */
    if (selFirst) {
      const sx = gridLeft + selFirst[1] * cell;
      const sy = gridTop + selFirst[0] * cell;
      pixelRect(gfx, sx + 3, sy + 3, 8, 8, TITLE);
    }
    if (selLast && selectionList.length > 1) {
      const ex = gridLeft + selLast[1] * cell;
      const ey = gridTop + selLast[0] * cell;
      if (selStraight) {
        const [cx, cy] = centerOf(selLast[0], selLast[1]);
        drawEndArrow(gfx, cx, cy, selDx, selDy, cell, TITLE);
      } else {
        pixelRect(gfx, ex + cell - 11, ey + cell - 11, 8, 8, TITLE);
      }
    }

    for (let row = 0; row < SIZE; row += 1) {
      for (let col = 0; col < SIZE; col += 1) {
        const text = this.cellTexts[row * SIZE + col];
        if (!text) continue;
        const key = `${row},${col}`;
        let color = INK;
        if (flash.has(key)) color = VGA.white;
        else if (foundCells.has(key)) color = INK;
        else if (revealCells.has(key)) color = INK_MUTED;
        else if (hintCells.has(key)) color = DANGER;
        else if (selection.has(key)) color = INK;
        text.setColor(hex(color));
        text.setText(this.session.level.grid[row]?.[col] ?? "");
      }
    }

    for (const node of this.wordNodes) {
      const entry = this.session.level.words[node.index];
      const done = entry ? this.session.isFound(entry.word) : false;
      node.word.setColor(hex(done ? INK_MUTED : INK));
      node.clue.setColor(hex(INK_MUTED));
      const placement = this.session.level.placements[node.index];
      const first = placement?.cells[0];
      node.clue.setText(
        this.session.revealed && !done && first
          ? `R${first[0] + 1}-C${first[1] + 1} - ${entry?.clue ?? ""}`
          : entry?.clue ?? "",
      );

      const rect = node.rect;
      if (rect.width > 4) {
        if (done) {
          pixelRect(marks, rect.x, rect.y, 16, 16, GOOD);
          drawCheck(marks, rect.x + 8, rect.y + 8, VGA.white);
          const lineY = rect.wordY + 7;
          pixelLine(marks, rect.wordX, lineY, rect.wordX + Math.max(12, rect.wordW), lineY, GOOD, 2);
        } else {
          wellRect(marks, rect.x, rect.y, 16, 16, SLOT_FACE, {
            light: CHROME_LIGHT,
            dark: PROP,
            thickness: 2,
          });
        }
      }
    }

    this.hintText?.setText(
      this.session.hints.length
        ? this.session.hints.map((hint) => `${hint.word} starts at R${hint.row + 1}-C${hint.col + 1}`).join("\n")
        : "",
    );
    this.messageText?.setText(this.session.message);
    this.drawMeter();
  }

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip("level", session.levelLabel);
    this.shell.setChip("found", `${session.foundCount}/${session.total}`);
    this.shell.setChip("time", formatTime(session.timeSec));
    this.shell.setChip("best", session.bestLabel);
    this.shell.setChip("status", this.shell.isPaused() ? "Paused" : session.statusLabel);
    this.windowMetaText?.setText(session.levelLabel);
  }

  /* -------------------------------- input -------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
    this.input.on("pointermove", this.handlePointerMove, this);
    this.input.on("pointerup", this.handlePointerUp, this);
    this.input.on("pointerupoutside", this.handlePointerUp, this);
  }

  private cellAt(x: number, y: number): Cell | null {
    const { gridLeft, gridTop, cell } = this.metrics;
    const col = Math.floor((x - gridLeft) / cell);
    const row = Math.floor((y - gridTop) / cell);
    if (row < 0 || row >= SIZE || col < 0 || col >= SIZE) return null;
    return [row, col];
  }

  private handleCellDown(cell: Cell): void {
    if (!this.canPlay()) return;
    this.dragging = true;
    this.session.pointerDown(cell);
    this.render();
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    if (!this.dragging || !pointer.isDown) return;
    const cell = this.cellAt(pointer.x, pointer.y);
    if (!cell) return;
    this.session.pointerMove(cell);
    this.render();
  }

  private handlePointerUp(pointer: Phaser.Input.Pointer): void {
    if (!this.dragging) return;
    this.dragging = false;
    const result = this.session.pointerUp(this.cellAt(pointer.x, pointer.y));
    this.afterSelection(result);
  }

  private moveCursor(rowDelta: number, colDelta: number): void {
    this.session.moveCursor(rowDelta, colDelta);
    this.render();
  }

  private confirmSelection(): void {
    this.afterSelection(this.session.confirm());
  }

  private afterSelection(result: SelectResult): void {
    if ((result.kind === "found" || result.kind === "miss") && result.cells.length) {
      this.flash(result.cells, result.kind === "found");
    }
    this.render();
    this.updateHud();
  }

  private handleKey(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;

    if (event.code === "KeyH" || event.key === "?") {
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
    if (event.code === "KeyG") {
      event.preventDefault();
      this.togglePad();
      return;
    }

    if (this.shell.isPaused()) return;
    if (this.shell.isDialogOpen()) {
      if (event.code === "Enter" || event.code === "Space") {
        if (this.handleDialogEnter()) event.preventDefault();
      }
      return;
    }

    switch (event.code) {
      case "ArrowUp":
      case "KeyW":
        this.moveCursor(-1, 0);
        break;
      case "ArrowDown":
      case "KeyS":
        this.moveCursor(1, 0);
        break;
      case "ArrowLeft":
      case "KeyA":
        this.moveCursor(0, -1);
        break;
      case "ArrowRight":
      case "KeyD":
        this.moveCursor(0, 1);
        break;
      case "Enter":
      case "Space":
        this.confirmSelection();
        break;
      case "Backspace":
      case "KeyX":
        this.session.cancelSelection();
        this.render();
        break;
      default:
        return;
    }
    event.preventDefault();
  }

  private handleDialogEnter(): boolean {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return true;
    }
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return true;
    }
    if (!this.shell.isDialogOpen("result")) return false;
    const active = document.activeElement;
    if (active instanceof HTMLElement && active.closest("[data-shell-dialogs]")) return false;
    this.nextLevel();
    return true;
  }

  private togglePad(): void {
    this.padVisible = !this.padVisible;
    this.shell.setPadsVisible(this.padVisible);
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

  private canPlay(): boolean {
    return !this.shell.isPaused() && !this.shell.isDialogOpen() && !this.session.over;
  }

  /* -------------------------------- effects ------------------------------- */

  private flash(cells: Cell[], ok: boolean): void {
    if (!cells.length) return;
    if (reducedMotion()) return;
    this.cancelFlash();
    this.flashCells = cells;
    this.flashOk = ok;
    this.render();
    this.flashTimer = this.time.delayedCall(650, () => {
      this.flashTimer = null;
      this.flashCells = [];
      this.render();
    });
  }

  private cancelFlash(): void {
    this.flashTimer?.remove(false);
    this.flashTimer = null;
    this.flashCells = [];
  }

  /* -------------------------------- result -------------------------------- */

  private handleWin(result: WinResult): void {
    this.updateHud();
    this.cancelResult();
    this.resultTimer = this.time.delayedCall(450, () => {
      this.resultTimer = null;
      if (this.session.levelIndex !== result.level) return;

      const milestone = result.level === CAMPAIGN_LEVELS;
      const endless = result.level > CAMPAIGN_LEVELS;
      const title = milestone ? "Campaign complete!" : endless ? "Endless level clear!" : "Level complete!";
      const parts = [`Level ${result.level}: all ${this.session.total} words found in ${formatTime(result.timeSec)}.`];
      if (result.best) parts.push("New best time!");
      if (milestone) parts.push("Endless levels 101+ are unlocked.");

      const actions: DialogAction[] = [
        { label: "Replay", onClick: () => this.restartLevel() },
        {
          label: milestone ? "Start endless" : "Next level",
          variant: "primary",
          onClick: () => this.nextLevel(),
        },
      ];
      this.shell.showDialog("result", { title, body: parts.join(" "), actions });
    });
  }

  private cancelResult(): void {
    this.resultTimer?.remove(false);
    this.resultTimer = null;
  }
}

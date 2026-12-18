/*
 * Phaser view for crossword: a "kartu isian silang" OS 9x window on a navy
 * dithered desk. The 5x5 grid sits on a paper card with patterned black
 * squares; the active slot and cell are framed and arrow-stamped, clue lists
 * live on a high-contrast paper well, and the QWERTY keyboard is a plate of
 * raised cards. Rules and progress live in logic.ts/session.ts; this file
 * renders a session snapshot and forwards pointer, keyboard and pad input.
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
import { GRID_SIZE, type CrosswordSlot, type Direction } from "./logic";
import { CrosswordMiniSession, type PlaceResult, type WinResult } from "./session";

const C = cartridge("crossword");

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
const ACCENT = C.accent;
const DANGER = C.danger;
const SLOT_FACE = MIX.silverLight;
const GOOD = VGA.green;

const TITLE_H = 22;
const DESKTOP_KEY = "crossword-desktop";

/** 3x3 mini-grid stamped into the navy title bar (black squares as dots). */
const TITLE_ICON: readonly string[] = [
  "###########",
  "#...#...#.#",
  "#...#...###",
  "###########",
  "#...#####.#",
  "###.#...#.#",
  "#...#.#.###",
  "###########",
  "#.#...#...#",
  "###.#####.#",
  "###########",
];

const KEY_ROWS: readonly (readonly string[])[] = [
  [..."QWERTYUIOP"],
  [..."ASDFGHJKL"],
  [..."ZXCVBNM", "word", "del"],
];

export interface CrosswordSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface CellNode {
  container: Phaser.GameObjects.Container;
  g: Phaser.GameObjects.Graphics;
  letter: Phaser.GameObjects.Text;
  num: Phaser.GameObjects.Text;
  zone: Phaser.GameObjects.Zone;
  size: number;
}

interface ClueNode {
  slot: CrosswordSlot;
  text: Phaser.GameObjects.Text;
  rect: Rect;
}

interface KeyNode {
  container: Phaser.GameObjects.Container;
  g: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
  zone: Phaser.GameObjects.Zone;
  key: string;
  width: number;
  height: number;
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
  hudWells: Rect[];
  showHudWells: boolean;
  gridPanel: Rect;
  cluePanel: Rect;
  kbPlate: Rect;
  gridX: number;
  gridY: number;
  gridSize: number;
  cell: number;
  keyH: number;
  sideBySide: boolean;
}

type UiSize = PixelTextSize;
type FeedbackTone = "info" | "good" | "bad";

function clampInt(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(value)));
}

/** Cell letter size is picked from the tested pixel steps only. */
function letterSizeForCell(cell: number): UiSize {
  if (cell >= 40) return 24;
  if (cell >= 30) return 16;
  if (cell >= 24) return 14;
  return 12;
}

/** Green check stamp drawn with square pixel runs. */
function drawCheck(g: Phaser.GameObjects.Graphics, cx: number, cy: number, color: number): void {
  pixelLine(g, cx - 4, cy, cx - 1, cy + 3, color, 2);
  pixelLine(g, cx - 1, cy + 3, cx + 4, cy - 4, color, 2);
}

/** White cross stamp used on a wrong-cell flash. */
function drawCross(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  w: number,
  h: number,
  color: number,
): void {
  const inset = Math.max(4, Math.floor(Math.min(w, h) * 0.18));
  pixelLine(g, x + inset, y + inset, x + w - inset, y + h - inset, color, 2);
  pixelLine(g, x + w - inset, y + inset, x + inset, y + h - inset, color, 2);
}

/** Direction arrow stamp: right for across, down for down. */
function drawDirectionArrow(
  g: Phaser.GameObjects.Graphics,
  cx: number,
  cy: number,
  dir: Direction,
  color: number,
): void {
  const arm = 6;
  if (dir === "across") {
    pixelLine(g, cx - arm, cy, cx + arm - 2, cy, color, 2);
    pixelLine(g, cx + arm - 4, cy - 4, cx + arm, cy, color, 2);
    pixelLine(g, cx + arm - 4, cy + 4, cx + arm, cy, color, 2);
  } else {
    pixelLine(g, cx, cy - arm, cx, cy + arm - 2, color, 2);
    pixelLine(g, cx - 4, cy + arm - 4, cx, cy + arm, color, 2);
    pixelLine(g, cx + 4, cy + arm - 4, cx, cy + arm, color, 2);
  }
}

/** Corner brackets framing a hinted cell. */
function cornerBrackets(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  size: number,
  color: number,
): void {
  const t = 2;
  const len = Math.max(4, Math.min(10, Math.floor(size * 0.28)));
  const x1 = x + size - 1;
  const y1 = y + size - 1;
  pixelRect(g, x, y, len, t, color);
  pixelRect(g, x, y, t, len, color);
  pixelRect(g, x1 - len, y, len, t, color);
  pixelRect(g, x1 - t, y, t, len, color);
  pixelRect(g, x, y1 - t, len, t, color);
  pixelRect(g, x, y1 - len, t, len, color);
  pixelRect(g, x1 - len, y1 - t, len, t, color);
  pixelRect(g, x1 - t, y1 - len, t, len, color);
}

/** Phaser view for crossword; rules and progress live in logic.ts/session.ts. */
export class CrosswordMiniScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: CrosswordSceneHooks;
  private readonly session: CrosswordMiniSession;

  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private chromeG: Phaser.GameObjects.Graphics | null = null;
  private clueMarkG: Phaser.GameObjects.Graphics | null = null;
  private feedbackG: Phaser.GameObjects.Graphics | null = null;

  private windowTitleText: Phaser.GameObjects.Text | null = null;
  private windowMetaText: Phaser.GameObjects.Text | null = null;
  private statusText: Phaser.GameObjects.Text | null = null;
  private readonly hudLabels: Phaser.GameObjects.Text[] = [];
  private readonly hudValues: Phaser.GameObjects.Text[] = [];

  private clueHeaders: Partial<Record<Direction, Phaser.GameObjects.Text>> = {};
  private headerRects: Partial<Record<Direction, Rect>> = {};
  private clueNodes: Record<Direction, ClueNode[]> = { across: [], down: [] };
  private readonly cellNodes: CellNode[] = [];
  private readonly keyNodes: KeyNode[] = [];

  private keyboardVisible = false;
  private padsVisible = false;
  private hoveredKey: string | null = null;
  private flashIndex: number | null = null;
  private hintIndex: number | null = null;
  private flashTimer: Phaser.Time.TimerEvent | null = null;
  private hintTimer: Phaser.Time.TimerEvent | null = null;
  private peekTimer: Phaser.Time.TimerEvent | null = null;
  private toastTimer: Phaser.Time.TimerEvent | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;
  private toastActive = false;
  private toastTone: FeedbackTone = "info";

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
    hudWells: [],
    showHudWells: false,
    gridPanel: { x: 0, y: 0, width: 0, height: 0 },
    cluePanel: { x: 0, y: 0, width: 0, height: 0 },
    kbPlate: { x: 0, y: 0, width: 0, height: 0 },
    gridX: 0,
    gridY: 0,
    gridSize: 0,
    cell: 0,
    keyH: 0,
    sideBySide: false,
  };

  constructor(shell: GameShell, hooks: CrosswordSceneHooks) {
    super("crossword");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new CrosswordMiniSession({
      onHud: () => this.updateHud(),
      onWin: (result) => this.handleWin(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(FIELD);
    this.input.mouse?.disableContextMenu();

    const coarse =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(pointer: coarse)").matches === true;
    this.keyboardVisible = coarse;
    this.padsVisible = coarse;
    this.shell.setPadsVisible(coarse);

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
    this.clueMarkG = this.add.graphics().setDepth(1);
    this.feedbackG = this.add.graphics().setDepth(3);

    this.windowTitleText = this.makeText("CROSSWORD.EXE", 12, TITLE_INK, { bold: true });
    this.windowMetaText = this.makeText("", 12, TITLE_INK, { bold: true, originX: 1 });
    this.statusText = this.makeText("", 12, INK, { bold: true, originY: 0.5 }).setDepth(4);

    for (const label of ["LETTERS", "MISSES", "LEFT"]) {
      this.hudLabels.push(
        this.makeText(label, 12, INK_MUTED, { bold: true }).setDepth(2),
      );
      this.hudValues.push(
        this.makeText("0", 16, INK, { family: "display", bold: true }).setDepth(2),
      );
    }

    this.buildCells();
    this.buildKeyboard();
    this.bindInput();

    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.keyboard?.off("keydown", this.handleKey, this);
      window.removeEventListener("keydown", this.captureLetter, true);
      this.cancelTimers();
    });

    this.rebuildLevel();
  }

  update(): void {
    const pressed = {
      up: this.shell.consumePress(0, "up"),
      down: this.shell.consumePress(0, "down"),
      left: this.shell.consumePress(0, "left"),
      right: this.shell.consumePress(0, "right"),
      dir: this.shell.consumePress(0, "dir"),
      next: this.shell.consumePress(0, "next"),
      del: this.shell.consumePress(0, "del"),
      hint: this.shell.consumePress(0, "hint"),
      keys: this.shell.consumePress(0, "keys"),
    };
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;

    let changed = false;
    if (pressed.up) {
      this.session.moveSelection(-1, 0);
      changed = true;
    }
    if (pressed.down) {
      this.session.moveSelection(1, 0);
      changed = true;
    }
    if (pressed.left) {
      this.session.moveSelection(0, -1);
      changed = true;
    }
    if (pressed.right) {
      this.session.moveSelection(0, 1);
      changed = true;
    }
    if (pressed.dir) {
      this.session.toggleDir();
      changed = true;
    }
    if (pressed.next) {
      this.session.nextWord(false);
      changed = true;
    }
    if (pressed.del) {
      this.session.retreat();
      changed = true;
    }
    if (pressed.keys) this.toggleKeyboard();
    if (pressed.hint) this.hint();
    if (changed) this.render();
  }

  /* ------------------------------ lifecycle ------------------------------ */

  setPaused(paused: boolean): void {
    this.session.pause(paused);
    if (paused) {
      this.scene.pause();
      return;
    }
    this.scene.resume();
    for (const control of ["up", "down", "left", "right", "dir", "next", "del", "hint", "keys"]) {
      this.shell.consumePress(0, control);
    }
    this.render();
  }

  restartLevel(): void {
    this.cancelResult();
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.session.restart();
    this.rebuildLevel();
  }

  nextLevel(): void {
    this.cancelResult();
    this.shell.hideDialog("result");
    this.session.next();
    this.rebuildLevel();
  }

  /** Pause menu: wipe progress and start the campaign over at level 1. */
  newGame(): void {
    this.cancelResult();
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.session.newGame();
    this.rebuildLevel();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.cancelResult();
    this.shell.hideDialog("result");
    this.session.cheatJump(index);
    this.rebuildLevel();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    return {
      level: session.levelIndex,
      hint: `Levels 1-${CAMPAIGN_LEVELS}, 101+ endless. Jumps are practice runs.`,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
  }

  /* -------------------------------- cheats ------------------------------- */

  hint(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen() || this.session.over) return;
    const index = this.session.revealLetter();
    if (index === null) return;
    this.render();
    this.flashHint(index);
  }

  revealWordCheat(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    const targets = this.session.revealWord();
    if (!targets.length) return;
    this.render();
    const last = targets[targets.length - 1];
    if (last !== undefined) this.flashHint(last);
  }

  peekCheat(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    const duration = this.session.peek();
    if (!duration) return;
    this.render();
    this.peekTimer?.remove(false);
    this.peekTimer = this.time.delayedCall(duration + 30, () => {
      this.peekTimer = null;
      this.render();
    });
  }

  solveCheat(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.session.solveGrid();
    this.render();
    this.updateHud();
  }

  /* ------------------------------ construction ---------------------------- */

  private makeText(
    content: string,
    size: UiSize,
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
    for (let index = 0; index < GRID_SIZE * GRID_SIZE; index += 1) {
      const g = this.add.graphics();
      const letter = this.makeText("", 24, INK, {
        family: "display",
        bold: true,
        originX: 0.5,
        originY: 0.5,
      });
      const num = this.makeText("", 12, INK_MUTED, { bold: true });
      const zone = this.add.zone(0, 0, 10, 10).setInteractive({ useHandCursor: true });
      zone.on("pointerdown", () => this.handleCellPointer(index));
      const container = this.add.container(0, 0, [g, letter, num, zone]).setDepth(2);
      this.cellNodes.push({ container, g, letter, num, zone, size: 10 });
    }
  }

  private buildKeyboard(): void {
    for (const row of KEY_ROWS) {
      for (const key of row) {
        const g = this.add.graphics();
        const label = this.makeText(
          key === "word" ? "Word" : key === "del" ? "Del" : key,
          key === "word" || key === "del" ? 12 : 14,
          INK,
          { bold: true, originX: 0.5, originY: 0.5 },
        );
        const zone = this.add.zone(0, 0, 10, 10).setInteractive({ useHandCursor: true });
        zone.on("pointerdown", () => this.pressKey(key));
        zone.on("pointerover", () => this.hoverKey(key, true));
        zone.on("pointerout", () => this.hoverKey(key, false));
        const container = this.add.container(0, 0, [g, label, zone]).setDepth(2);
        container.setVisible(this.keyboardVisible);
        this.keyNodes.push({ container, g, label, zone, key, width: 10, height: 10 });
      }
    }
  }

  /* ------------------------------ rendering ------------------------------ */

  private rebuildLevel(): void {
    this.cancelResult();
    this.cancelFlash();
    this.peekTimer?.remove(false);
    this.peekTimer = null;

    for (const header of Object.values(this.clueHeaders)) header?.destroy();
    for (const node of [...this.clueNodes.across, ...this.clueNodes.down]) node.text.destroy();
    this.clueHeaders = {};
    this.headerRects = {};
    this.clueNodes = { across: [], down: [] };

    for (const dir of ["across", "down"] as const) {
      const header = this.makeText(dir === "across" ? "ACROSS" : "DOWN", 12, TITLE, {
        bold: true,
      }).setDepth(3);
      this.clueHeaders[dir] = header;
      for (const slot of this.session.puzzle[dir]) {
        const text = this.makeText(`${slot.n}. ${slot.clue}`, 12, INK).setDepth(3);
        text.setInteractive({ useHandCursor: true });
        text.on("pointerdown", () => {
          if (!this.canPlay()) return;
          this.session.selectCell(this.session.firstEmptyOf(slot), dir);
          this.render();
        });
        this.clueNodes[dir].push({
          slot,
          text,
          rect: { x: 0, y: 0, width: 0, height: 0 },
        });
      }
    }

    for (const node of this.keyNodes) node.container.setVisible(this.keyboardVisible);
    this.layout();
    this.updateHud();
    this.showToast(
      this.session.levelIndex > CAMPAIGN_LEVELS
        ? `Endless ${this.session.levelIndex} - solve the 5x5 grid`
        : `Level ${this.session.levelIndex}/${CAMPAIGN_LEVELS} - solve the 5x5 grid`,
      "info",
    );
  }

  private render(): void {
    this.cellNodes.forEach((node, index) => this.paintCell(node, index));

    const session = this.session;
    const slot = session.currentSlot();
    for (const dir of ["across", "down"] as const) {
      const headerActive = slot !== null && slot.dir === dir && !session.over;
      this.clueHeaders[dir]?.setColor(hex(headerActive ? TITLE : INK_MUTED));
      for (const node of this.clueNodes[dir]) {
        const done = node.slot.cells.every((cell) => session.filled[cell]);
        const active = slot !== null && slot.dir === dir && slot.n === node.slot.n;
        node.text.setColor(hex(active ? TITLE : done ? INK_MUTED : INK));
      }
    }
    this.drawClueMarks(slot);
    for (const node of this.keyNodes) this.paintKey(node);
    this.renderStatus();
  }

  /**
   * One grid cell. Shape-coding, never colour alone: the active slot carries
   * a trailing bar in the slot direction, the selected cell gets a raised
   * frame plus a direction arrow, filled letters get a tick stamp, a peeked
   * ghost letter gets corner dots, and a miss gets a cross stamp.
   */
  private paintCell(node: CellNode, index: number): void {
    const session = this.session;
    const g = node.g;
    const w = node.size;
    const h = node.size;
    g.clear();
    if (w < 4 || h < 4) return;
    const x = -Math.floor(w / 2);
    const y = -Math.floor(h / 2);

    if (session.puzzle.solution[index] === null) {
      ditherFill(g, x, y, w, h, INK, MIX.deepGray, DITHER.check25, 2);
      pixelRect(g, x, y, w, 2, MIX.deepGray);
      pixelRect(g, x, y, 2, h, MIX.deepGray);
      if (w >= 40) pixelEllipseOutline(g, 0, 1, 4, 4, VGA.gray, 1);
      node.letter.setText("");
      node.num.setText("");
      return;
    }

    const slot = session.currentSlot();
    const playable = !session.over;
    const selected = playable && index === session.sel;
    const inWord = playable && slot !== null && slot.cells.includes(index) && !selected;
    const value = session.filled[index] ?? "";
    const ghost = !value && session.isPeeking();
    const wrongFlash = this.flashIndex === index;
    const hintFlash = this.hintIndex === index && !wrongFlash;

    if (wrongFlash) {
      ditherFill(g, x + 1, y + 1, w - 2, h - 2, VGA.maroon, DANGER, DITHER.check50, 2);
      drawCross(g, x, y, w, h, VGA.white);
      bevelRect(g, x, y, w, h, { light: DANGER, dark: MIX.deepMaroon, thickness: 2 });
    } else if (selected) {
      bevelRect(g, x, y, w, h, {
        fill: ACCENT,
        light: CHROME_LIGHT,
        dark: TITLE,
        thickness: 2,
      });
      drawDirectionArrow(g, x + w - 8, y + h - 8, session.dir, VGA.white);
      if (hintFlash) cornerBrackets(g, x, y, w, VGA.white);
    } else {
      wellRect(g, x, y, w, h, inWord ? SLOT_FACE : PAPER, {
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: w >= 40 ? 2 : 1,
      });
      if (inWord && slot) {
        if (slot.dir === "across") {
          pixelRect(g, x + 2, y + h - 6, w - 4, 4, ACCENT);
        } else {
          pixelRect(g, x + w - 6, y + 2, 4, h - 4, ACCENT);
        }
      }
      if (hintFlash) {
        ditherFill(g, x + 2, y + 2, w - 4, h - 4, VGA.white, GOOD, DITHER.check25, 2);
        cornerBrackets(g, x, y, w, GOOD);
      }
    }

    if (!selected && !wrongFlash && value) {
      const tickX = x + w - (w >= 40 ? 9 : 7);
      const tickY = y + (w >= 40 ? 9 : 7);
      drawCheck(g, tickX, tickY, GOOD);
    }
    if (ghost && !selected && !wrongFlash) {
      const dot = 3;
      const inset = 3;
      pixelRect(g, x + inset, y + inset, dot, dot, VGA.gray);
      pixelRect(g, x + w - inset - dot, y + inset, dot, dot, VGA.gray);
      pixelRect(g, x + inset, y + h - inset - dot, dot, dot, VGA.gray);
      pixelRect(g, x + w - inset - dot, y + h - inset - dot, dot, dot, VGA.gray);
    }

    node.letter.setText(value || (ghost ? session.puzzle.solution[index] ?? "" : ""));
    node.letter.setColor(hex(selected ? VGA.white : ghost ? INK_MUTED : INK));
    node.num.setText(session.puzzle.numbers[index] ? String(session.puzzle.numbers[index]) : "");
    node.num.setColor(hex(selected ? VGA.white : INK_MUTED));
  }

  /** Frame + arrow for the active clue, tick stamp for a completed clue. */
  private drawClueMarks(slot: CrosswordSlot | null): void {
    const g = this.clueMarkG;
    if (!g) return;
    g.clear();
    const session = this.session;

    if (slot && !session.over) {
      const header = this.headerRects[slot.dir];
      if (header && header.width > 4) {
        pixelRect(g, header.x, header.y + header.height + 1, header.width, 3, ACCENT);
      }
    }

    for (const dir of ["across", "down"] as const) {
      for (const node of this.clueNodes[dir]) {
        const rect = node.rect;
        if (rect.width <= 4 || rect.height <= 4 || !node.text.visible) continue;
        const active = slot !== null && !session.over && slot.dir === dir && slot.n === node.slot.n;
        const done = node.slot.cells.every((cell) => session.filled[cell]);
        const midY = rect.y + Math.floor(rect.height / 2);
        if (active) {
          bevelRect(g, rect.x - 2, rect.y - 2, rect.width + 4, rect.height + 4, {
            fill: SLOT_FACE,
            light: CHROME_LIGHT,
            dark: TITLE,
            thickness: 2,
            raised: false,
          });
          drawDirectionArrow(g, rect.x + 8, midY, dir, TITLE);
        } else if (done) {
          drawCheck(g, rect.x + rect.width - 8, midY, GOOD);
        }
      }
    }
  }

  private paintKey(node: KeyNode): void {
    const g = node.g;
    const w = node.width;
    const h = node.height;
    if (w <= 4 || h <= 4) return;
    const playing = !this.session.over;
    const hovered = playing && this.hoveredKey === node.key;

    let face: number = CHROME;
    let light: number = CHROME_LIGHT;
    let dark: number = CHROME_DARK;
    let labelColor: number = INK;
    if (!playing) {
      face = SLOT_FACE;
      light = CHROME_LIGHT;
      dark = VGA.silver;
      labelColor = INK_MUTED;
    } else if (node.key === "word") {
      face = TITLE;
      light = VGA.cyan;
      dark = INK;
      labelColor = TITLE_INK;
    } else if (node.key === "del") {
      face = VGA.maroon;
      light = DANGER;
      dark = MIX.deepMaroon;
      labelColor = VGA.white;
    } else if (hovered) {
      face = PAPER;
      light = CHROME_LIGHT;
      dark = TITLE;
    }

    const x = -Math.floor(w / 2);
    const y = -Math.floor(h / 2);
    g.clear();
    bevelRect(g, x, y, w, h, { fill: face, light, dark, thickness: 2 });
    if (hovered && node.key !== "word" && node.key !== "del") {
      pixelRect(g, x + 4, y + h - 6, w - 8, 2, ACCENT);
    }
    node.label.setColor(hex(labelColor));
  }

  /* --------------------------------- layout -------------------------------- */

  private clueLines(textLength: number, columnWidth: number): number {
    const charsPerLine = Math.max(8, Math.floor((columnWidth - 16) / 7.2));
    return Math.max(1, Math.ceil(textLength / charsPerLine));
  }

  /** Height the two-column clue panel needs at a given column width. */
  private estimateCluePanelHeight(columnWidth: number): number {
    let needed = 18;
    for (const dir of ["across", "down"] as const) {
      let height = 0;
      for (const slot of this.session.puzzle[dir]) {
        const textLength = `${slot.n}. ${slot.clue}`.length;
        height += this.clueLines(textLength, columnWidth) * 15 + 8;
      }
      needed = Math.max(needed, height);
    }
    return needed + 34;
  }

  private layout(): void {
    const width = this.scale.width;
    const height = this.scale.height;
    if (width < 2 || height < 2) return;

    const padBand = this.padsVisible ? clampInt(height * 0.17, 84, 150) : 12;
    const margin = width < 480 ? 8 : 16;
    const availW = Math.max(240, width - margin * 2);
    const availH = Math.max(220, height - padBand - margin * 2);
    const winW = Math.min(availW, 880);
    const winH = Math.min(availH, 720);
    const winX = Math.floor((width - winW) / 2);
    const winY = Math.max(margin, Math.floor((height - padBand - winH) / 2));

    const innerX = winX + 9;
    const innerY = winY + TITLE_H + 9;
    const innerW = Math.max(160, winW - 18);
    const innerH = Math.max(120, winH - TITLE_H - 18);
    const gap = 6;
    const statusH = 26;

    let kbPlateH = 0;
    let keyH = 0;
    if (this.keyboardVisible) {
      keyH = clampInt(innerH >= 520 ? 48 : innerH >= 400 ? 44 : 36, 32, 48);
      kbPlateH = keyH * 3 + 8 + 12;
    }

    const showHudWells = !this.keyboardVisible && innerH >= 430;
    const hudH = showHudWells ? 40 : 0;

    const statusRect: Rect = { x: innerX, y: innerY, width: innerW, height: statusH };
    const hudY = innerY + statusH + gap;
    const mainY = hudY + (hudH > 0 ? hudH + gap : 0);
    const kbTop = innerY + innerH - kbPlateH;
    const mainBottom = kbPlateH > 0 ? kbTop - gap : innerY + innerH;
    const mainH = Math.max(120, mainBottom - mainY);

    const hudWells: Rect[] = [];
    if (showHudWells) {
      const wellGap = 6;
      const wellW = Math.floor((innerW - wellGap * 2) / 3);
      for (let i = 0; i < 3; i += 1) {
        hudWells.push({ x: innerX + i * (wellW + wellGap), y: hudY, width: wellW, height: hudH });
      }
    }

    const sideBySide = innerW >= 620 && width >= 760 && width / Math.max(1, height) >= 1.05;

    let gridPanel: Rect;
    let cluePanel: Rect;
    if (sideBySide) {
      const gridPanelW = Math.floor((innerW - gap) * 0.54);
      gridPanel = { x: innerX, y: mainY, width: gridPanelW, height: mainH };
      cluePanel = {
        x: innerX + gridPanelW + gap,
        y: mainY,
        width: innerW - gridPanelW - gap,
        height: mainH,
      };
    } else {
      const columnWidth = Math.max(80, Math.floor((innerW - 16 - gap) / 2));
      const needed = this.estimateCluePanelHeight(columnWidth);
      let clueH = clampInt(Math.min(needed, 176), 92, 176);
      clueH = Math.min(clueH, Math.max(72, mainH - 150));
      const gridPanelH = Math.max(80, mainH - gap - clueH);
      gridPanel = { x: innerX, y: mainY, width: innerW, height: gridPanelH };
      cluePanel = { x: innerX, y: mainY + gridPanelH + gap, width: innerW, height: mainH - gridPanelH - gap };
    }

    const rawGrid = Math.min(gridPanel.width - 18, gridPanel.height - 18, 560);
    const cell = Math.max(20, Math.floor(rawGrid / GRID_SIZE));
    const gridSize = cell * GRID_SIZE;
    const gridX = gridPanel.x + Math.floor((gridPanel.width - gridSize) / 2);
    const gridY = gridPanel.y + Math.floor((gridPanel.height - gridSize) / 2);

    const kbPlate: Rect =
      kbPlateH > 0
        ? { x: innerX, y: kbTop, width: innerW, height: kbPlateH }
        : { x: innerX, y: mainBottom, width: innerW, height: 0 };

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
      hudWells,
      showHudWells,
      gridPanel,
      cluePanel,
      kbPlate,
      gridX,
      gridY,
      gridSize,
      cell,
      keyH,
      sideBySide,
    };

    this.desktop?.setSize(width, height);
    this.windowTitleText?.setPosition(winX + 23, winY + 6);
    this.windowMetaText?.setPosition(winX + winW - 9, winY + 6);
    this.statusText?.setPosition(statusRect.x + 28, statusRect.y + Math.floor(statusH / 2));

    this.hudLabels.forEach((text, index) => {
      const well = hudWells[index];
      text.setVisible(Boolean(well));
      if (well) text.setPosition(well.x + 6, well.y + 3);
    });
    this.hudValues.forEach((text, index) => {
      const well = hudWells[index];
      text.setVisible(Boolean(well));
      if (well) text.setPosition(well.x + 6, well.y + 16);
    });

    this.drawChrome();
    this.positionCells();
    this.layoutClues();
    this.layoutKeyboard();
    this.render();
  }

  private drawChrome(): void {
    const g = this.chromeG;
    if (!g) return;
    const m = this.metrics;
    const width = this.scale.width;
    g.clear();

    pixelEllipseOutline(g, 22, 22, 10, 10, FIELD_DEEP, 2);
    pixelEllipseOutline(g, Math.max(0, width - 22), 22, 10, 10, FIELD_DEEP, 2);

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

    for (const well of m.hudWells) {
      wellRect(g, well.x, well.y, well.width, well.height, PAPER, {
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
    }

    const gp = m.gridPanel;
    bevelRect(g, gp.x, gp.y, gp.width, gp.height, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    if (gp.width > 24 && gp.height > 24) {
      ditherFill(g, gp.x + 2, gp.y + 2, gp.width - 4, gp.height - 4, CHROME, SLOT_FACE, DITHER.check25, 8);
      fillPolygon(
        g,
        [
          [gp.x + 6, gp.y + 6],
          [gp.x + 22, gp.y + 6],
          [gp.x + 6, gp.y + 22],
        ],
        ACCENT,
      );
      fillPolygon(
        g,
        [
          [gp.x + gp.width - 6, gp.y + gp.height - 6],
          [gp.x + gp.width - 22, gp.y + gp.height - 6],
          [gp.x + gp.width - 6, gp.y + gp.height - 22],
        ],
        ACCENT,
      );
      ditherPolygon(
        g,
        [
          [gp.x + 4, gp.y + gp.height - 4],
          [gp.x + 36, gp.y + gp.height - 4],
          [gp.x + 4, gp.y + gp.height - 36],
        ],
        CHROME_DARK,
        { rowStep: 4, period: 8, duty: 4 },
      );
    }
    wellRect(g, m.gridX - 6, m.gridY - 6, m.gridSize + 12, m.gridSize + 12, PAPER, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });

    const cp = m.cluePanel;
    wellRect(g, cp.x, cp.y, cp.width, cp.height, PAPER, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    pixelRect(g, cp.x + 8, cp.y + 4, cp.width - 16, 2, SLOT_FACE);

    const kb = m.kbPlate;
    if (kb.height > 16 && this.keyboardVisible) {
      ditherFill(g, kb.x, kb.y, kb.width, kb.height, SLOT_FACE, CHROME, DITHER.check25, 2);
      bevelRect(g, kb.x, kb.y, kb.width, kb.height, {
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
    }
  }

  private positionCells(): void {
    const { cell, gridX, gridY } = this.metrics;
    const inner = Math.max(8, cell - 4);
    const letterSize = letterSizeForCell(cell);
    this.cellNodes.forEach((node, index) => {
      const row = Math.floor(index / GRID_SIZE);
      const col = index % GRID_SIZE;
      node.container.setPosition(gridX + (col + 0.5) * cell, gridY + (row + 0.5) * cell);
      node.size = inner;
      this.syncZone(node.zone, inner, inner);
      node.letter.setFontSize(letterSize);
      node.num.setFontSize(12).setPosition(-inner / 2 + 3, -inner / 2 + 2);
    });
  }

  private layoutClues(): void {
    const panel = this.metrics.cluePanel;
    const gap = 10;
    const pad = 8;
    const availW = Math.max(80, panel.width - pad * 2);
    const columnWidth = Math.max(60, Math.floor((availW - gap) / 2));
    const headerH = 20;

    const blocks = [
      { dir: "across" as const, header: this.clueHeaders.across, nodes: this.clueNodes.across },
      { dir: "down" as const, header: this.clueHeaders.down, nodes: this.clueNodes.down },
    ];

    blocks.forEach((block, column) => {
      const x = panel.x + pad + column * (columnWidth + gap);
      const y = panel.y + pad + 4;
      block.header?.setPosition(x, y);
      this.headerRects[block.dir] = {
        x,
        y,
        width: block.dir === "across" ? 48 : 32,
        height: 12,
      };
      let cy = y + headerH;
      for (const node of block.nodes) {
        const lines = this.clueLines(node.text.text.length, columnWidth);
        const estH = lines * 15 + 3;
        const rect: Rect = { x: x + 14, y: cy, width: columnWidth - 14, height: estH };
        node.rect = rect;
        const visible = rect.y + rect.height <= panel.y + panel.height - 4;
        node.text.setVisible(visible);
        node.text
          .setPosition(rect.x + 4, cy)
          .setFontSize(12)
          .setWordWrapWidth(Math.max(40, rect.width - 20))
          .setLineSpacing(2);
        cy += estH + 5;
      }
    });
  }

  private layoutKeyboard(): void {
    if (!this.keyboardVisible) return;
    const plate = this.metrics.kbPlate;
    const { keyH } = this.metrics;
    const gap = 4;
    const availW = Math.max(120, plate.width - 12);
    const unit = clampInt(Math.min(46, (availW - gap * 9) / 10), 18, 46);
    KEY_ROWS.forEach((row, rowIndex) => {
      const widths = row.map((key) => (key === "word" || key === "del" ? Math.round(unit * 1.6) : unit));
      const total = widths.reduce((sum, value) => sum + value, 0) + gap * (row.length - 1);
      let x = plate.x + Math.floor((plate.width - total) / 2);
      const y = plate.y + 6 + rowIndex * (keyH + gap);
      row.forEach((key, index) => {
        const node = this.keyNodes.find((entry) => entry.key === key);
        const keyWidth = widths[index] ?? unit;
        if (node) {
          node.width = keyWidth;
          node.height = keyH;
          node.container.setPosition(x + Math.floor(keyWidth / 2), y + Math.floor(keyH / 2));
          this.syncZone(node.zone, keyWidth, keyH);
          node.label.setFontSize(
            key === "word" || key === "del" || unit < 30 ? 12 : 14,
          );
        }
        x += keyWidth + gap;
      });
    });
  }

  private syncZone(zone: Phaser.GameObjects.Zone, w: number, h: number): void {
    zone.setSize(w, h);
    const hitArea = zone.input?.hitArea;
    if (hitArea instanceof Phaser.Geom.Rectangle) hitArea.setSize(w, h);
  }

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip("level", session.levelLabel);
    this.shell.setChip("letters", String(session.score));
    this.shell.setChip("misses", String(session.misses));
    this.shell.setChip("left", String(session.left()));
    this.shell.setChip("best", session.bestLabel);
    this.shell.setChip("status", session.statusLabel);

    const values = [String(session.score), String(session.misses), String(session.left())];
    this.hudValues.forEach((text, index) => {
      const value = values[index];
      if (value !== undefined) text.setText(value);
    });
    this.windowMetaText?.setText(
      session.levelIndex > CAMPAIGN_LEVELS
        ? `ENDLESS ${session.levelIndex}`
        : `LV ${session.levelIndex}/${CAMPAIGN_LEVELS}`,
    );
  }

  /* -------------------------------- effects ------------------------------- */

  private flashCell(index: number): void {
    this.cancelFlash();
    this.flashIndex = index;
    this.render();
    this.flashTimer = this.time.delayedCall(620, () => {
      this.flashTimer = null;
      if (this.flashIndex !== index) return;
      this.flashIndex = null;
      this.render();
    });
  }

  private flashHint(index: number): void {
    this.cancelFlash();
    this.hintIndex = index;
    this.render();
    this.hintTimer = this.time.delayedCall(1240, () => {
      this.hintTimer = null;
      if (this.hintIndex !== index) return;
      this.hintIndex = null;
      this.render();
    });
  }

  private cancelFlash(): void {
    this.flashTimer?.remove(false);
    this.flashTimer = null;
    this.flashIndex = null;
    this.hintTimer?.remove(false);
    this.hintTimer = null;
    this.hintIndex = null;
  }

  private showToast(message: string, tone: FeedbackTone = "info"): void {
    const toast = this.statusText;
    if (!toast) return;
    this.toastActive = true;
    this.toastTone = tone;
    toast.setText(message);
    this.paintStatusMark();
    this.toastTimer?.remove(false);
    this.toastTimer = this.time.delayedCall(1700, () => {
      this.toastTimer = null;
      this.toastActive = false;
      this.toastTone = "info";
      this.renderStatus();
    });
  }

  private renderStatus(): void {
    const text = this.statusText;
    if (!text) return;
    if (!this.toastActive) {
      const session = this.session;
      const slot = session.currentSlot();
      if (session.over) {
        text.setText("COMPLETE - ENTER FOR NEXT LEVEL");
      } else if (slot) {
        text.setText(`${slot.n} ${slot.dir.toUpperCase()} - ${slot.len} LETTERS`);
      } else {
        text.setText("TAP A CELL TO START");
      }
      text.setColor(hex(session.over ? GOOD : INK));
    }
    this.paintStatusMark();
  }

  /** Tone stamp at the left of the status well: check, cross or info bar. */
  private paintStatusMark(): void {
    const g = this.feedbackG;
    if (!g) return;
    g.clear();
    const rect = this.metrics.statusRect;
    if (rect.width <= 16 || rect.height <= 8) return;
    const session = this.session;
    const tone: FeedbackTone = this.toastActive
      ? this.toastTone
      : session.over
        ? "good"
        : "info";
    const size = 16;
    const x = rect.x + 5;
    const y = rect.y + Math.floor((rect.height - size) / 2);
    const cx = x + Math.floor(size / 2);
    const cy = rect.y + Math.floor(rect.height / 2);
    const face = tone === "good" ? GOOD : tone === "bad" ? VGA.maroon : TITLE;
    pixelRect(g, x, y, size, size, face);
    if (tone === "good") {
      drawCheck(g, cx, cy, VGA.white);
    } else if (tone === "bad") {
      drawCross(g, x, y, size, size, VGA.white);
    } else {
      pixelRect(g, cx - 1, cy - 1, 2, 6, VGA.white);
      pixelRect(g, cx - 1, cy - 5, 2, 2, VGA.white);
    }
  }

  /* -------------------------------- result -------------------------------- */

  private handleWin(result: WinResult): void {
    this.updateHud();
    this.cancelResult();
    this.resultTimer = this.time.delayedCall(500, () => {
      this.resultTimer = null;
      if (this.session.levelIndex !== result.level) return;

      const milestone = result.level === CAMPAIGN_LEVELS;
      const endless = result.level > CAMPAIGN_LEVELS;
      const title = result.cheated
        ? "Grid solved (assist)"
        : milestone
          ? "Campaign complete!"
          : endless
            ? "Endless level clear!"
            : "Puzzle complete";
      const parts = [
        `Level ${result.level}`,
        `${result.score} letters`,
        `${result.misses} miss${result.misses === 1 ? "" : "es"}`,
      ];
      if (result.cheated) parts.push("assist used - best score not saved");
      else if (result.best) parts.push("New best!");
      if (milestone) parts.push("Endless levels 101+ are unlocked.");

      const actions: DialogAction[] = [
        { label: "Replay", onClick: () => this.restartLevel() },
        {
          label: milestone ? "Start endless" : "Next level",
          variant: "primary",
          onClick: () => this.nextLevel(),
        },
      ];
      this.shell.showDialog("result", { title, body: parts.join(" \u00b7 "), actions });
    });
  }

  private cancelResult(): void {
    this.resultTimer?.remove(false);
    this.resultTimer = null;
  }

  private cancelTimers(): void {
    this.cancelFlash();
    this.cancelResult();
    this.peekTimer?.remove(false);
    this.peekTimer = null;
    this.toastTimer?.remove(false);
    this.toastTimer = null;
  }

  /* -------------------------------- input -------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
    window.addEventListener("keydown", this.captureLetter, true);
  }

  /**
   * Letters are gameplay input while solving. The capture listener runs before
   * the shared shell's KeyP pause shortcut, so P types a letter; Shift turns
   * H/C/P/R back into shortcuts (legacy behavior).
   */
  private readonly captureLetter = (event: KeyboardEvent): void => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (!/^[a-zA-Z]$/.test(event.key)) return;
    const lower = event.key.toLowerCase();
    if (event.shiftKey && (lower === "h" || lower === "c" || lower === "p" || lower === "r")) return;
    if (!this.canPlay()) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    event.stopImmediatePropagation();
    event.preventDefault();
    this.tryPlace(event.key.toUpperCase());
  };

  private handleKey(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (target instanceof HTMLElement && target.closest("button") && (event.key === "Enter" || event.key === " ")) {
      return;
    }

    const typing = this.canPlay();
    const shortcut = event.shiftKey || !typing;

    if (event.code === "KeyH" && shortcut) {
      event.preventDefault();
      this.toggleHelp();
      return;
    }
    if (event.code === "KeyC" && shortcut) {
      event.preventDefault();
      this.toggleCheats();
      return;
    }
    if (event.code === "KeyR" && shortcut) {
      event.preventDefault();
      this.restartLevel();
      return;
    }

    if (event.key === "Enter" || event.key === " ") {
      if (this.handleDialogEnter()) {
        event.preventDefault();
        return;
      }
      if (this.shell.isPaused()) return;
      if (this.session.over) {
        event.preventDefault();
        this.nextLevel();
        return;
      }
      if (this.canPlay()) {
        event.preventDefault();
        this.session.toggleDir();
        this.render();
      }
      return;
    }

    if (!this.canPlay()) return;
    switch (event.code) {
      case "ArrowLeft":
        this.session.moveSelection(0, -1);
        break;
      case "ArrowRight":
        this.session.moveSelection(0, 1);
        break;
      case "ArrowUp":
        this.session.moveSelection(-1, 0);
        break;
      case "ArrowDown":
        this.session.moveSelection(1, 0);
        break;
      case "Backspace":
        this.session.retreat();
        break;
      case "Tab":
        this.session.nextWord(event.shiftKey);
        break;
      default:
        return;
    }
    event.preventDefault();
    this.render();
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

  private handleCellPointer(index: number): void {
    if (!this.canPlay()) return;
    if (this.session.puzzle.solution[index] === null) return;
    if (index === this.session.sel) this.session.toggleDir();
    else this.session.selectCell(index);
    this.render();
  }

  private pressKey(key: string): void {
    if (!this.canPlay()) return;
    if (key === "del") {
      this.session.retreat();
      this.render();
      return;
    }
    if (key === "word") {
      this.session.nextWord(false);
      this.render();
      return;
    }
    this.tryPlace(key);
  }

  private hoverKey(key: string, over: boolean): void {
    this.hoveredKey = over ? key : this.hoveredKey === key ? null : this.hoveredKey;
    const node = this.keyNodes.find((entry) => entry.key === key);
    if (node) this.paintKey(node);
  }

  private tryPlace(letter: string): void {
    const result: PlaceResult = this.session.place(letter);
    this.render();
    if (result.kind === "wrong") {
      this.flashCell(result.index);
      this.showToast("Not quite - try another letter", "bad");
    } else if (result.kind === "correct") {
      this.showToast("Correct - keep going", "good");
    }
  }

  private toggleKeyboard(): void {
    this.keyboardVisible = !this.keyboardVisible;
    for (const node of this.keyNodes) node.container.setVisible(this.keyboardVisible);
    this.layout();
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
}

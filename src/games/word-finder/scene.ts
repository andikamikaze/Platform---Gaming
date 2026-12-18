/*
 * Phaser view for Word Finder: a "roda huruf kata" OS 9x window on a teal
 * dithered desk. Square raised letter cards sit on a pixel ring around a
 * stamped shuffle centre, the swipe trail is a row of tick stamps, the
 * mini-crossword fills a paper well above, and the running word plus bonus
 * notices read in a paper pill with a shape stamp. Rules and progress live
 * in logic.ts/session.ts; this scene renders a session snapshot and forwards
 * pointer, keyboard and pad input. WordFinderAudio calls are kept as-is.
 */
import Phaser from "phaser";
import { platform } from "../../core/platform";
import { prefersReducedMotion } from "../../core/stores/settings";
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
import { WordFinderAudio } from "./audio";
import { CAMPAIGN_LEVELS, MAX_WHEEL, MIN_WORD_LENGTH, createSeededRandom, wheelCounts } from "./logic";
import {
  WordFinderSession,
  type HintResult,
  type SubmitResult,
  type WinResult,
} from "./session";

const C = cartridge("word-finder");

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
const TITLE_LIGHT = VGA.blue;
const TITLE_INK = VGA.white;
const ACCENT = C.accent;
const ACCENT_LIGHT = VGA.cyan;
const DANGER = C.danger;
const REWARD = C.reward;
const GOOD = VGA.green;
const GOOD_LIGHT = VGA.lime;
const GOOD_DEEP = MIX.deepGreen;
const EMPTY_CELL = MIX.silverLight;

const TITLE_H = 22;
const DESKTOP_KEY = "word-finder-desktop";
const LETTER_RADIUS = 30;

/** Mini wheel stamped into the navy title bar: ring with three letter dots. */
const TITLE_ICON: readonly string[] = [
  "..#####..",
  ".#.....#.",
  "#.......#",
  "#..o....#",
  "#.......#",
  "#....o..#",
  "#.......#",
  "#.o.....#",
  "#.......#",
  ".#.....#.",
  "..#####..",
];

type UiSize = PixelTextSize;
type NoticeTone = "info" | "error" | "success";

function clampInt(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(value)));
}

/** Cell letter size is picked from the tested pixel steps only. */
function letterSizeForCell(cell: number): UiSize {
  if (cell >= 48) return 24;
  if (cell >= 36) return 16;
  if (cell >= 28) return 14;
  return 12;
}

function pillTextSize(length: number): UiSize {
  if (length > 18) return 12;
  if (length > 11) return 14;
  return 16;
}

/** White tick stamp on a solid square face at (x, y). */
function drawTickStamp(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  size: number,
  face: number,
): void {
  pixelRect(g, x, y, size, size, face);
  const cx = x + Math.floor(size / 2);
  const cy = y + Math.floor(size / 2);
  const reach = Math.max(2, Math.floor(size / 3));
  pixelLine(g, cx - reach, cy, cx - 1, cy + reach - 1, VGA.white, 2);
  pixelLine(g, cx - 1, cy + reach - 1, cx + reach, cy - reach, VGA.white, 2);
}

/** White cross stamp centred at (cx, cy). */
function drawCrossStamp(
  g: Phaser.GameObjects.Graphics,
  cx: number,
  cy: number,
  reach: number,
  color: number,
): void {
  pixelLine(g, cx - reach, cy - reach, cx + reach, cy + reach, color, 2);
  pixelLine(g, cx + reach, cy - reach, cx - reach, cy + reach, color, 2);
}

/** White exclamation stamp centred at (cx, cy). */
function drawInfoStamp(
  g: Phaser.GameObjects.Graphics,
  cx: number,
  cy: number,
  color: number,
): void {
  pixelRect(g, cx - 1, cy - 6, 3, 8, color);
  pixelRect(g, cx - 1, cy + 4, 3, 3, color);
}

/** Corner brackets framing a flashed cell. */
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

/** Three dotted squares along the foot of a card: reads as off by shape. */
function dottedFootStrip(
  g: Phaser.GameObjects.Graphics,
  cx: number,
  footY: number,
  color: number,
): void {
  for (let i = 0; i < 3; i += 1) {
    pixelRect(g, cx - 12 + i * 8, footY, 4, 3, color);
  }
}

function syncZone(zone: Phaser.GameObjects.Zone, w: number, h: number): void {
  zone.setSize(w, h);
  const hitArea = zone.input?.hitArea;
  if (hitArea instanceof Phaser.Geom.Rectangle) hitArea.setSize(w, h);
}

export interface WordFinderSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
  onMenu: () => void;
  onLevels: () => void;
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
  text: Phaser.GameObjects.Text;
  row: number;
  col: number;
  size: number;
}

interface WheelNode {
  container: Phaser.GameObjects.Container;
  g: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
  order: Phaser.GameObjects.Text;
  zone: Phaser.GameObjects.Zone;
  size: number;
}

interface ActionNode {
  container: Phaser.GameObjects.Container;
  g: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
  zone: Phaser.GameObjects.Zone;
  width: number;
  height: number;
}

interface Point {
  x: number;
  y: number;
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
  cell: number;
  gap: number;
  gridLeft: number;
  gridTop: number;
  gridWidth: number;
  gridHeight: number;
  gridPlate: Rect;
  wheelPlate: Rect;
  pillY: number;
  pillLeft: number;
  pillRight: number;
  pillHeight: number;
  wheelX: number;
  wheelY: number;
  ring: number;
  card: number;
  centerRadius: number;
}

/** Phaser view for Word Finder; rules and progress live in logic.ts/session.ts. */
export class WordFinderScene extends Phaser.Scene {
  readonly state: WordFinderSession;
  private readonly shell: GameShell;
  private readonly hooks: WordFinderSceneHooks;
  private readonly audio = new WordFinderAudio();

  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private chromeG: Phaser.GameObjects.Graphics | null = null;
  private ringG: Phaser.GameObjects.Graphics | null = null;
  private trailG: Phaser.GameObjects.Graphics | null = null;

  private windowTitleText: Phaser.GameObjects.Text | null = null;
  private windowMetaText: Phaser.GameObjects.Text | null = null;

  private readonly cellNodes = new Map<number, CellNode>();
  private wheelNodes: WheelNode[] = [];
  private wheelPositions: Point[] = [];
  private readonly highlightCells = new Set<number>();

  private pillNode: ActionNode | null = null;
  private pillText: Phaser.GameObjects.Text | null = null;
  private backspaceNode: ActionNode | null = null;
  private submitNode: ActionNode | null = null;
  private centerNode: {
    container: Phaser.GameObjects.Container;
    g: Phaser.GameObjects.Graphics;
    label: Phaser.GameObjects.Text;
    zone: Phaser.GameObjects.Zone;
  } | null = null;

  private metrics: Metrics = {
    winX: 0,
    winY: 0,
    winW: 0,
    winH: 0,
    innerX: 0,
    innerY: 0,
    innerW: 0,
    innerH: 0,
    cell: 40,
    gap: 2,
    gridLeft: 0,
    gridTop: 0,
    gridWidth: 0,
    gridHeight: 0,
    gridPlate: { x: 0, y: 0, width: 0, height: 0 },
    wheelPlate: { x: 0, y: 0, width: 0, height: 0 },
    pillY: 0,
    pillLeft: 0,
    pillRight: 0,
    pillHeight: 44,
    wheelX: 0,
    wheelY: 0,
    ring: 60,
    card: 52,
    centerRadius: 22,
  };

  private dragActive = false;
  private dragMoved = false;
  private reduceMotion = false;
  private notice: { text: string; tone: NoticeTone } | null = null;
  private noticeTimer: Phaser.Time.TimerEvent | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;
  private hintFlashTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, hooks: WordFinderSceneHooks) {
    super("word-finder");
    this.shell = shell;
    this.hooks = hooks;
    this.state = new WordFinderSession({
      onHud: () => this.updateHud(),
      onWin: (result) => this.handleWin(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(FIELD);
    this.input.mouse?.disableContextMenu();
    this.reduceMotion =
      this.state.settings.reducedMotion || (typeof window !== "undefined" && prefersReducedMotion());
    this.audio.enabled = this.state.settings.sound;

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
    this.ringG = this.add.graphics().setDepth(1);
    this.trailG = this.add.graphics().setDepth(2);

    this.windowTitleText = this.makeText("WORD-FINDER.EXE", 12, TITLE_INK, { bold: true });
    this.windowTitleText.setDepth(1);
    this.windowMetaText = this.makeText("", 12, TITLE_INK, { bold: true, originX: 1 });
    this.windowMetaText.setDepth(1);

    this.buildPill();

    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.keyboard?.off("keydown", this.handleKey, this);
      this.input.off("pointermove", this.onPointerMove, this);
      this.input.off("pointerup", this.onPointerUp, this);
      window.removeEventListener("keydown", this.captureLetter, true);
      this.cancelNotice();
      this.resultTimer?.remove(false);
      this.hintFlashTimer?.remove(false);
      this.audio.destroy();
    });

    this.rebuild();
  }

  update(): void {
    const pressed = {
      shuffle: this.shell.consumePress(0, "shuffle"),
      hint: this.shell.consumePress(0, "hint"),
      submit: this.shell.consumePress(0, "submit"),
      menu: this.shell.consumePress(0, "menu"),
    };
    if (pressed.menu && !this.shell.isPaused() && !this.shell.isDialogOpen()) this.hooks.onMenu();
    if (!this.canPlay()) return;
    if (pressed.shuffle) this.shuffle();
    if (pressed.hint) this.hintLetter();
    if (pressed.submit) this.submitSelection();
  }

  /* ------------------------------ lifecycle ------------------------------ */

  setPaused(paused: boolean): void {
    this.state.pause(paused);
    if (paused) this.scene.pause();
    else {
      this.scene.resume();
      this.render();
    }
  }

  restartLevel(): void {
    this.cancelResult();
    this.shell.hideDialog("result");
    this.state.restart();
    this.rebuild();
  }

  nextLevel(): void {
    this.cancelResult();
    this.shell.hideDialog("result");
    this.state.next();
    this.rebuild();
  }

  /** Pause menu: wipe progress and start the campaign over at level 1. */
  newGame(): void {
    this.cancelResult();
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.state.newGame();
    this.rebuild();
  }

  replayLevel(): void {
    this.cancelResult();
    this.shell.hideDialog("result");
    this.state.replay();
    this.rebuild();
  }

  goToLevel(index: number): void {
    if (!this.state.isUnlocked(index)) return;
    this.cancelResult();
    this.shell.hideDialog("result");
    this.state.start(index);
    this.rebuild();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.cancelResult();
    this.shell.hideDialog("result");
    this.state.cheatJump(Math.max(1, Math.floor(index)));
    this.rebuild();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const state = this.state;
    return {
      level: state.levelIndex,
      hint: `Levels 1-${CAMPAIGN_LEVELS} campaign, 101+ endless. Jumps are practice runs.`,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(state.levelIndex + 1),
      prev: () => this.loadLevel(state.levelIndex - 1),
    };
  }

  applySettings(): void {
    this.audio.enabled = this.state.settings.sound;
    this.reduceMotion =
      this.state.settings.reducedMotion || (typeof window !== "undefined" && prefersReducedMotion());
  }

  dispose(): void {
    this.audio.destroy();
  }

  /* -------------------------------- actions ------------------------------ */

  shuffle(): void {
    if (!this.canPlay()) return;
    this.state.shuffle();
    this.audio.play("tap");
    this.haptic("light");
    this.render();
  }

  hintLetter(): void {
    if (!this.canPlay()) return;
    const result = this.state.hintLetter();
    if (result.kind === "none") {
      this.noticeFor(result);
      this.audio.play("invalid");
      this.render();
      return;
    }
    this.audio.play("hint");
    this.haptic("medium");
    this.setNotice(`Hint · ${result.word ?? ""}`, "info");
    if (result.cell !== undefined) this.flashCells([result.cell]);
    this.render();
  }

  hintWord(): void {
    if (!this.canPlay()) return;
    const result = this.state.hintWord();
    if (result.kind === "none") {
      this.noticeFor(result);
      this.audio.play("invalid");
      this.render();
      return;
    }
    this.audio.play("hint");
    this.haptic("medium");
    this.setNotice(`Hint · ${result.word ?? ""}`, "info");
    this.flashCells(this.state.cellsFor(result.word ?? ""));
    this.render();
  }

  solveCheat(): void {
    this.state.solveCheat();
    this.audio.play("found");
    this.render();
  }

  grantCoins(amount: number): void {
    this.state.grantCoins(amount);
    this.render();
  }

  unlockNext(): void {
    this.state.unlockNext();
    this.render();
  }

  private noticeFor(result: HintResult): void {
    if (result.reason === "unaffordable") this.setNotice(`Need ${result.cost} coins`, "error");
    else this.setNotice("Nothing left to hint", "info");
  }

  /* -------------------------------- submit -------------------------------- */

  submitSelection(): void {
    if (!this.canPlay()) return;
    if (this.state.selection.length === 0) return;
    const result = this.state.submit();
    this.afterSubmit(result);
    this.render();
  }

  private afterSubmit(result: SubmitResult): void {
    switch (result.kind) {
      case "short":
        this.audio.play("invalid");
        this.setNotice(`Use at least ${MIN_WORD_LENGTH} letters`, "error");
        this.shake();
        break;
      case "invalid":
        this.audio.play("invalid");
        this.setNotice(`${result.word} is not in the dictionary`, "error");
        this.shake();
        break;
      case "repeat":
        this.audio.play("invalid");
        this.setNotice(`${result.word} is already found`, "info");
        break;
      case "target":
        this.audio.play("found");
        this.haptic("medium");
        this.setNotice(`${result.word}!`, "success");
        this.flashCells(this.state.cellsFor(result.word));
        break;
      case "bonus":
        this.audio.play("bonus");
        this.haptic("light");
        this.setNotice(result.coins > 0 ? `Bonus ${result.word} +${result.coins}` : `Bonus ${result.word}`, "success");
        break;
    }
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

  private makeZone(onDown: () => void): Phaser.GameObjects.Zone {
    const zone = this.add.zone(0, 0, 10, 10).setInteractive({ useHandCursor: true });
    zone.on("pointerdown", onDown);
    return zone;
  }

  private buildPill(): void {
    const backspaceLabel = this.makeText("DEL", 12, INK, { bold: true, originX: 0.5, originY: 0.5 });
    const backspaceZone = this.makeZone(() => {
      if (!this.canPlay()) return;
      this.state.removeLast();
      this.render();
    });
    const backspaceG = this.add.graphics();
    const backspaceContainer = this.add
      .container(0, 0, [backspaceG, backspaceLabel, backspaceZone])
      .setDepth(3);
    this.backspaceNode = {
      container: backspaceContainer,
      g: backspaceG,
      label: backspaceLabel,
      zone: backspaceZone,
      width: 44,
      height: 44,
    };

    const pillZone = this.add.zone(0, 0, 10, 10);
    const pillG = this.add.graphics();
    this.pillText = this.makeText("", 16, INK, { bold: true, originY: 0.5 });
    const pillContainer = this.add.container(0, 0, [pillG, this.pillText, pillZone]).setDepth(3);
    this.pillNode = {
      container: pillContainer,
      g: pillG,
      label: this.pillText,
      zone: pillZone,
      width: 10,
      height: 44,
    };

    const submitLabel = this.makeText("SUBMIT", 12, TITLE_INK, { bold: true, originX: 0.5, originY: 0.5 });
    const submitZone = this.makeZone(() => this.submitSelection());
    const submitG = this.add.graphics();
    const submitContainer = this.add.container(0, 0, [submitG, submitLabel, submitZone]).setDepth(3);
    this.submitNode = {
      container: submitContainer,
      g: submitG,
      label: submitLabel,
      zone: submitZone,
      width: 84,
      height: 44,
    };

    this.buildWheelCenter();
  }

  private buildWheelCenter(): void {
    const g = this.add.graphics();
    const label = this.makeText("SHUF", 12, TITLE_INK, { bold: true, originX: 0.5, originY: 0.5 });
    const zone = this.makeZone(() => this.shuffle());
    const container = this.add.container(0, 0, [g, label, zone]).setDepth(4);
    this.centerNode = { container, g, label, zone };
  }

  /* ------------------------------ rendering ------------------------------ */

  private rebuild(): void {
    this.cancelNotice();
    this.highlightCells.clear();
    for (const node of this.cellNodes.values()) {
      node.container.destroy(true);
    }
    this.cellNodes.clear();
    for (const node of this.wheelNodes) {
      node.container.destroy(true);
    }
    this.wheelNodes = [];
    this.wheelPositions = [];

    const rows = this.state.level.grid.length;
    const cols = this.state.level.grid[0]?.length ?? 0;
    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        if (this.state.level.grid[row]?.[col] === "#") continue;
        const index = row * cols + col;
        const g = this.add.graphics();
        const text = this.makeText("", 16, INK, {
          family: "display",
          bold: true,
          originX: 0.5,
          originY: 0.5,
        });
        const container = this.add.container(0, 0, [g, text]).setDepth(2);
        this.cellNodes.set(index, { container, g, text, row, col, size: 10 });
      }
    }

    this.state.wheel.forEach((_, index) => {
      const g = this.add.graphics();
      const label = this.makeText("", 24, INK, {
        family: "display",
        bold: true,
        originX: 0.5,
        originY: 0.5,
      });
      label.setPosition(0, -2);
      const order = this.makeText("", 12, TITLE_INK, { bold: true });
      order.setVisible(false);
      const zone = this.makeZone(() => this.onLetterDown(index));
      const container = this.add.container(0, 0, [g, label, order, zone]).setDepth(3);
      this.wheelNodes.push({ container, g, label, order, zone, size: 10 });
      this.wheelPositions.push({ x: 0, y: 0 });
    });

    this.layout();
    this.render();
    this.updateHud();
  }

  private layout(): void {
    const width = this.scale.width;
    const height = this.scale.height;
    if (width < 2 || height < 2) return;

    const rows = this.state.level.grid.length;
    const cols = this.state.level.grid[0]?.length ?? 1;
    const count = Math.max(3, Math.min(MAX_WHEEL, this.state.wheel.length));
    const padBand = Math.min(140, Math.max(76, height * 0.16));
    const contentH = Math.max(240, height - padBand);
    const sideBySide = width >= 700 && width / height >= 1.05;
    const gap = 2;
    const pillH = 44;

    const winX = 4;
    const winY = 4;
    const winW = Math.max(240, width - 8);
    const winH = Math.max(220, contentH - 8);
    const innerX = winX + 8;
    const innerY = winY + TITLE_H + 8;
    const innerW = Math.max(200, winW - 16);
    const innerH = Math.max(160, winH - TITLE_H - 16);
    const innerRight = innerX + innerW;

    const minRing = (LETTER_RADIUS * 2 + 6) / (2 * Math.sin(Math.PI / count));
    let ring = Math.max(minRing, LETTER_RADIUS * 1.55);
    let cell = 44;
    let gridLeft = innerX;
    let gridTop = innerY + 6;
    let pillY = 0;
    let pillLeft = innerX;
    let pillRight = innerRight;
    let wheelX = Math.floor(width / 2);
    let wheelY = 0;
    let gridPlate: Rect = { x: innerX, y: innerY, width: innerW, height: 0 };
    let wheelPlate: Rect = { x: innerX, y: 0, width: innerW, height: 0 };

    if (sideBySide) {
      const halfGap = 8;
      const leftW = Math.floor((innerW - halfGap) / 2);
      const rightX = innerX + leftW + halfGap;
      const rightW = innerW - leftW - halfGap;
      cell = Phaser.Math.Clamp(
        Math.min((leftW - 12 - gap * (cols - 1)) / cols, (innerH - 12) / rows),
        24,
        60,
      );
      const gridWidth = cols * cell + (cols - 1) * gap;
      const gridHeight = rows * cell + (rows - 1) * gap;
      gridLeft = innerX + Math.floor((leftW - gridWidth) / 2);
      gridTop = innerY + Math.max(6, Math.floor((innerH - gridHeight - 12) / 2) + 6);
      gridPlate = { x: innerX, y: gridTop - 6, width: leftW, height: gridHeight + 12 };
      pillLeft = rightX;
      pillRight = innerRight;
      ring = Math.min(ring, Math.max(44, rightW / 2 - LETTER_RADIUS - 8));
      const wheelH = (ring + LETTER_RADIUS) * 2;
      const plateH = wheelH + 12;
      const totalH = pillH + 8 + plateH;
      const top = innerY + Math.max(0, Math.floor((innerH - totalH) / 2));
      pillY = top;
      wheelPlate = { x: rightX, y: pillY + pillH + 8, width: rightW, height: plateH };
      wheelX = rightX + Math.floor(rightW / 2);
      wheelY = wheelPlate.y + 6 + ring + LETTER_RADIUS;
    } else {
      cell = Phaser.Math.Clamp(Math.min((innerW - gap * (cols - 1)) / cols, 56), 24, 56);
      for (let step = 0; step < 120; step += 1) {
        const gridHeight = rows * cell + (rows - 1) * gap;
        const wheelH = (ring + LETTER_RADIUS) * 2;
        const total = gridHeight + 12 + 10 + pillH + 8 + wheelH + 12;
        if (total <= innerH) break;
        if (cell > 24) cell = Math.max(24, cell - 1);
        else if (ring > minRing) ring = Math.max(minRing, ring - 1);
        else break;
      }
      const gridWidth = cols * cell + (cols - 1) * gap;
      const gridHeight = rows * cell + (rows - 1) * gap;
      gridLeft = innerX + Math.floor((innerW - gridWidth) / 2);
      gridTop = innerY + 6;
      gridPlate = { x: innerX, y: innerY, width: innerW, height: gridHeight + 12 };
      pillY = gridPlate.y + gridPlate.height + 10;
      pillLeft = innerX;
      pillRight = innerRight;
      const wheelH = (ring + LETTER_RADIUS) * 2;
      wheelPlate = { x: innerX, y: pillY + pillH + 8, width: innerW, height: wheelH + 12 };
      wheelX = innerX + Math.floor(innerW / 2);
      wheelY = wheelPlate.y + 6 + ring + LETTER_RADIUS;
    }

    const centerRadius = Phaser.Math.Clamp(Math.round(ring * 0.3), 18, 26);
    const chord = 2 * ring * Math.sin(Math.PI / Math.max(3, count));
    const cardByChord = clampInt(Math.floor(chord - 6), 36, 60);
    const cardByCenter = clampInt(2 * (ring - centerRadius - 2), 36, 60);
    const card = Math.min(cardByChord, cardByCenter, 60);

    this.metrics = {
      winX,
      winY,
      winW,
      winH,
      innerX,
      innerY,
      innerW,
      innerH,
      cell,
      gap,
      gridLeft,
      gridTop,
      gridWidth: cols * cell + (cols - 1) * gap,
      gridHeight: rows * cell + (rows - 1) * gap,
      gridPlate,
      wheelPlate,
      pillY,
      pillLeft,
      pillRight,
      pillHeight: pillH,
      wheelX,
      wheelY,
      ring,
      card,
      centerRadius,
    };

    this.desktop?.setSize(width, height);
    this.windowTitleText?.setPosition(winX + 23, winY + 6);
    this.windowMetaText?.setPosition(winX + winW - 9, winY + 6);

    this.drawChrome();
    this.drawRing();
    this.positionCells();
    this.positionWheel();
    this.positionPill();
    this.render();
  }

  private drawChrome(): void {
    const g = this.chromeG;
    if (!g) return;
    const m = this.metrics;
    g.clear();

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
    stampSprite(g, TITLE_ICON, { "#": TITLE_INK, o: TITLE_INK }, titleX + 11, titleY + Math.floor(TITLE_H / 2), 1);

    const plate = (rect: Rect): void => {
      if (rect.width <= 24 || rect.height <= 24) return;
      bevelRect(g, rect.x, rect.y, rect.width, rect.height, {
        fill: CHROME,
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
      ditherFill(g, rect.x + 2, rect.y + 2, rect.width - 4, rect.height - 4, CHROME, EMPTY_CELL, DITHER.check25, 8);
      fillPolygon(
        g,
        [
          [rect.x + 6, rect.y + 6],
          [rect.x + 22, rect.y + 6],
          [rect.x + 6, rect.y + 22],
        ],
        ACCENT,
      );
      ditherPolygon(
        g,
        [
          [rect.x + rect.width - 6, rect.y + rect.height - 6],
          [rect.x + rect.width - 22, rect.y + rect.height - 6],
          [rect.x + rect.width - 6, rect.y + rect.height - 22],
        ],
        ACCENT,
      );
    };
    plate(m.gridPlate);
    plate(m.wheelPlate);
  }

  /** Pixel ring around the wheel plus tick stamps between the letter cards. */
  private drawRing(): void {
    const g = this.ringG;
    if (!g) return;
    const m = this.metrics;
    g.clear();
    if (m.ring <= 4) return;
    pixelEllipseOutline(g, m.wheelX, m.wheelY, m.ring, m.ring, TITLE, 2);
    pixelEllipseOutline(g, m.wheelX, m.wheelY, Math.max(4, m.ring - 5), Math.max(4, m.ring - 5), VGA.gray, 1);

    const count = Math.max(1, this.wheelNodes.length);
    for (let index = 0; index < count; index += 1) {
      const angle = -Math.PI / 2 + ((index + 0.5) * Math.PI * 2) / count;
      const x = Math.round(m.wheelX + Math.cos(angle) * m.ring);
      const y = Math.round(m.wheelY + Math.sin(angle) * m.ring);
      pixelRect(g, x - 3, y - 3, 6, 6, TITLE);
      pixelRect(g, x - 1, y - 1, 2, 2, VGA.white);
    }
  }

  private positionCells(): void {
    const { cell, gap, gridLeft, gridTop } = this.metrics;
    const letterSize = letterSizeForCell(cell);
    for (const node of this.cellNodes.values()) {
      node.size = Math.round(cell);
      node.container.setPosition(
        Math.round(gridLeft + node.col * (cell + gap) + cell / 2),
        Math.round(gridTop + node.row * (cell + gap) + cell / 2),
      );
      node.text.setFontSize(letterSize).setPosition(0, -1);
    }
  }

  private positionWheel(): void {
    const { wheelX, wheelY, ring, card, centerRadius } = this.metrics;
    const count = this.wheelNodes.length;
    const letterSize: UiSize = card >= 52 ? 24 : 16;
    this.wheelNodes.forEach((node, index) => {
      const angle = -Math.PI / 2 + (index * Math.PI * 2) / Math.max(1, count);
      const x = Math.round(wheelX + Math.cos(angle) * ring);
      const y = Math.round(wheelY + Math.sin(angle) * ring);
      node.size = card;
      node.container.setPosition(x, y);
      node.label.setFontSize(letterSize);
      node.order.setPosition(-Math.floor(card / 2) + 4, -Math.floor(card / 2) + 3);
      syncZone(node.zone, card, card);
      this.wheelPositions[index] = { x, y };
    });

    if (this.centerNode) {
      this.centerNode.container.setPosition(wheelX, wheelY);
      syncZone(this.centerNode.zone, centerRadius * 2, centerRadius * 2);
      this.paintCenter();
    }
  }

  private paintCenter(): void {
    const node = this.centerNode;
    if (!node) return;
    const r = this.metrics.centerRadius;
    const g = node.g;
    g.clear();
    pixelEllipse(g, 3, 3, r, r, INK);
    pixelEllipse(g, 0, 0, r, r, TITLE);
    pixelEllipseOutline(g, 0, 0, r, r, ACCENT_LIGHT, 2);
    const dot = Math.max(5, Math.floor(r * 0.55));
    pixelRect(g, -dot - 1, -1, 3, 3, VGA.white);
    pixelRect(g, dot - 2, -1, 3, 3, VGA.white);
    pixelRect(g, -1, -dot - 1, 3, 3, VGA.white);
    pixelRect(g, -1, dot - 1, 3, 3, VGA.white);
    node.label.setPosition(0, 1);
  }

  private positionPill(): void {
    const { pillY, pillLeft, pillRight, pillHeight } = this.metrics;
    const centerY = pillY + pillHeight / 2;
    const backspaceSize = 44;
    const submitWidth = 84;
    if (this.backspaceNode) {
      this.backspaceNode.width = backspaceSize;
      this.backspaceNode.height = pillHeight;
      this.backspaceNode.container.setPosition(
        Math.round(pillLeft + backspaceSize / 2),
        Math.round(centerY),
      );
      syncZone(this.backspaceNode.zone, backspaceSize, pillHeight);
    }
    if (this.submitNode) {
      this.submitNode.width = submitWidth;
      this.submitNode.height = pillHeight;
      this.submitNode.container.setPosition(
        Math.round(pillRight - submitWidth / 2),
        Math.round(centerY),
      );
      syncZone(this.submitNode.zone, submitWidth, pillHeight);
    }
    const left = pillLeft + backspaceSize + 6;
    const right = pillRight - submitWidth - 6;
    const pillW = Math.max(40, right - left);
    if (this.pillNode) {
      this.pillNode.width = pillW;
      this.pillNode.height = pillHeight;
      this.pillNode.container.setPosition(Math.round((left + right) / 2), Math.round(centerY));
      syncZone(this.pillNode.zone, pillW, pillHeight);
      this.pillText?.setPosition(-Math.floor(pillW / 2) + 32, 0);
    }
    this.renderPill();
  }

  private render(): void {
    this.renderGrid();
    this.renderWheel();
    this.renderPill();
    this.renderTrail();
  }

  private renderGrid(): void {
    const filled = this.state.filledCells();
    const foundCells = new Set<number>();
    for (const word of this.state.found) {
      for (const cell of this.state.cellsFor(word)) foundCells.add(cell);
    }
    for (const [index, node] of this.cellNodes) {
      this.paintCell(node, filled.get(index) ?? "", foundCells.has(index));
    }
  }

  /**
   * One crossword cell. Shape-coding, never colour alone: a target word that
   * is filled stamps a tick in the corner, a hint-revealed letter carries
   * corner dots, and a flashed cell gets corner brackets.
   */
  private paintCell(node: CellNode, letter: string, found: boolean): void {
    const g = node.g;
    const w = node.size;
    g.clear();
    if (w < 4) return;
    const x = -Math.floor(w / 2);
    const y = -Math.floor(w / 2);
    const flashing = this.highlightCells.has(node.row * (this.state.level.grid[0]?.length ?? 0) + node.col);
    const revealedOnly = Boolean(letter) && !found;

    wellRect(g, x, y, w, w, PAPER, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: w >= 36 ? 2 : 1,
    });
    if (flashing) {
      ditherFill(g, x + 2, y + 2, w - 4, w - 4, PAPER, GOOD_LIGHT, DITHER.check25, 2);
      cornerBrackets(g, x, y, w, GOOD);
    }
    if (found && letter) {
      const stamp = w >= 36 ? 14 : 12;
      drawTickStamp(g, x + w - stamp - 2, y + 2, stamp, GOOD);
      pixelRect(g, x + 4, y + w - 6, w - 8, 3, TITLE);
    } else if (revealedOnly && w >= 28) {
      const dot = 3;
      const inset = 3;
      pixelRect(g, x + inset, y + inset, dot, dot, VGA.gray);
      pixelRect(g, x + w - inset - dot, y + inset, dot, dot, VGA.gray);
      pixelRect(g, x + inset, y + w - inset - dot, dot, dot, VGA.gray);
      pixelRect(g, x + w - inset - dot, y + w - inset - dot, dot, dot, VGA.gray);
      pixelRect(g, x + 4, y + w - 6, w - 8, 3, VGA.gray);
    }

    node.text.setText(letter);
    node.text.setColor(hex(revealedOnly ? INK_MUTED : INK));
  }

  private renderWheel(): void {
    const counts = wheelCounts(this.state.level.letters);
    const used = new Map<string, number>();
    for (const index of this.state.selection) {
      const ch = this.state.wheel[index] ?? "";
      used.set(ch, (used.get(ch) ?? 0) + 1);
    }
    this.wheelNodes.forEach((node, index) => {
      const ch = this.state.wheel[index] ?? "";
      const orderPos = this.state.selection.indexOf(index);
      const selected = orderPos >= 0;
      const exhausted = !selected && (used.get(ch) ?? 0) >= (counts.get(ch) ?? 0);
      this.paintWheelCard(node, selected, exhausted);
      node.label.setText(ch.toUpperCase());
      node.order.setVisible(selected);
      if (selected) node.order.setText(String(orderPos + 1));
    });
  }

  /**
   * Raised paper card, stamped when swiped, sunken dotted card when every
   * copy of the letter is already in the running word. The order number,
   * tick stamp and foot bar carry the state, not colour alone.
   */
  private paintWheelCard(node: WheelNode, selected: boolean, exhausted: boolean): void {
    const g = node.g;
    const w = node.size;
    g.clear();
    if (w < 8) return;
    const x = -Math.floor(w / 2);
    const y = -Math.floor(w / 2);

    if (exhausted) {
      wellRect(g, x, y, w, w, EMPTY_CELL, {
        light: CHROME_LIGHT,
        dark: VGA.gray,
        thickness: 2,
      });
      drawCrossStamp(g, x + w - 11, y + 11, 4, INK_MUTED);
      dottedFootStrip(g, 0, y + w - 9, INK_MUTED);
      node.label.setColor(hex(INK_MUTED));
      node.order.setColor(hex(INK_MUTED));
      return;
    }

    hardShadow(g, x, y, w, w, 4, INK);
    if (selected) {
      bevelRect(g, x, y, w, w, {
        fill: ACCENT,
        light: ACCENT_LIGHT,
        dark: TITLE,
        thickness: 2,
      });
      bevelRect(g, x + 2, y + 2, w - 4, w - 4, {
        light: ACCENT_LIGHT,
        dark: TITLE,
        thickness: 1,
      });
      drawTickStamp(g, x + w - 18, y + 4, 14, GOOD);
      pixelRect(g, x + 4, y + w - 8, w - 8, 3, VGA.white);
      node.label.setColor(hex(TITLE_INK));
      node.order.setColor(hex(TITLE_INK));
      return;
    }

    bevelRect(g, x, y, w, w, {
      fill: PAPER,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    pixelRect(g, x + 4, y + w - 8, w - 8, 3, TITLE);
    node.label.setColor(hex(INK));
    node.order.setColor(hex(INK_MUTED));
  }

  private paintActionButton(
    node: ActionNode,
    kind: "del" | "submit",
    enabled: boolean,
  ): void {
    const g = node.g;
    const w = node.width;
    const h = node.height;
    g.clear();
    if (w <= 8 || h <= 8) return;
    const x = -Math.floor(w / 2);
    const y = -Math.floor(h / 2);
    if (!enabled) {
      /* Sunken silver card with a dotted foot strip: off reads by shape. */
      wellRect(g, x, y, w, h, EMPTY_CELL, {
        light: CHROME_LIGHT,
        dark: VGA.gray,
        thickness: 2,
      });
      dottedFootStrip(g, 0, y + h - 9, INK_MUTED);
      node.label.setColor(hex(INK_MUTED));
      return;
    }
    if (kind === "submit") {
      bevelRect(g, x, y, w, h, {
        fill: TITLE,
        light: TITLE_LIGHT,
        dark: INK,
        thickness: 2,
      });
      node.label.setColor(hex(TITLE_INK));
      return;
    }
    bevelRect(g, x, y, w, h, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    node.label.setColor(hex(INK));
  }

  private renderPill(): void {
    const notice = this.notice;
    const word = this.state.selectionWord();
    const hasSelection = this.state.selection.length > 0;

    if (this.backspaceNode) {
      this.paintActionButton(this.backspaceNode, "del", hasSelection);
      this.backspaceNode.label.setPosition(0, hasSelection ? 0 : -2);
    }
    if (this.submitNode) {
      this.paintActionButton(this.submitNode, "submit", hasSelection);
      this.submitNode.label.setPosition(0, hasSelection ? 0 : -2);
    }

    const pill = this.pillNode;
    if (!pill || !this.pillText) return;
    const w = pill.width;
    const h = pill.height;
    if (w <= 8 || h <= 8) return;
    const g = pill.g;
    const x = -Math.floor(w / 2);
    const y = -Math.floor(h / 2);
    g.clear();
    wellRect(g, x, y, w, h, PAPER, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    if (notice?.tone === "error") {
      bevelRect(g, x, y, w, h, { light: DANGER, dark: MIX.deepMaroon, thickness: 2 });
    } else if (notice?.tone === "success") {
      bevelRect(g, x, y, w, h, { light: GOOD_LIGHT, dark: GOOD_DEEP, thickness: 2 });
    } else if (notice) {
      bevelRect(g, x, y, w, h, { light: TITLE_LIGHT, dark: TITLE, thickness: 2 });
    }

    /* Tone stamp: tick for found words, cross for errors, bar for info. */
    const boxSize = 20;
    const boxX = x + 5;
    const boxY = y + Math.floor((h - boxSize) / 2);
    const cx = boxX + Math.floor(boxSize / 2);
    const cy = y + Math.floor(h / 2);
    const face = notice?.tone === "success" ? GOOD : notice?.tone === "error" ? DANGER : TITLE;
    bevelRect(g, boxX, boxY, boxSize, boxSize, {
      fill: face,
      light: face === GOOD ? GOOD_LIGHT : face === DANGER ? VGA.red : TITLE_LIGHT,
      dark: INK,
      thickness: 2,
    });
    if (notice?.tone === "success") {
      pixelLine(g, cx - 5, cy, cx - 1, cy + 4, VGA.white, 2);
      pixelLine(g, cx - 1, cy + 4, cx + 5, cy - 4, VGA.white, 2);
    } else if (notice?.tone === "error") {
      drawCrossStamp(g, cx, cy, 4, VGA.white);
    } else {
      drawInfoStamp(g, cx, cy, VGA.white);
    }

    const text = notice?.text ?? (word || "SWIPE OR TYPE");
    this.pillText.setText(text);
    this.pillText.setFontSize(pillTextSize(text.length));
    this.pillText.setColor(
      hex(
        notice
          ? notice.tone === "error"
            ? DANGER
            : notice.tone === "success"
              ? GOOD_DEEP
              : TITLE
          : word
            ? INK
            : INK_MUTED,
      ),
    );
  }

  private renderTrail(): void {
    const gfx = this.trailG;
    if (!gfx) return;
    gfx.clear();
    const points = this.state.selection
      .map((index) => this.wheelPositions[index])
      .filter((point): point is Point => point !== undefined);
    if (points.length < 2) return;
    for (let i = 0; i + 1 < points.length; i += 1) {
      const from = points[i];
      const to = points[i + 1];
      if (!from || !to) continue;
      pixelLine(gfx, from.x, from.y, to.x, to.y, TITLE, 4);
      const dist = Math.hypot(to.x - from.x, to.y - from.y);
      const steps = Math.floor(dist / 16);
      for (let s = 1; s < steps; s += 1) {
        const t = s / steps;
        const x = Math.round(from.x + (to.x - from.x) * t);
        const yy = Math.round(from.y + (to.y - from.y) * t);
        pixelRect(gfx, x - 4, yy - 4, 8, 8, TITLE);
        pixelRect(gfx, x - 1, yy - 1, 2, 2, VGA.white);
      }
    }
  }

  /* -------------------------------- effects ------------------------------ */

  private flashCells(cells: readonly number[]): void {
    if (!cells.length) return;
    for (const cell of cells) this.highlightCells.add(cell);
    this.renderGrid();
    this.hintFlashTimer?.remove(false);
    this.hintFlashTimer = this.time.delayedCall(600, () => {
      this.hintFlashTimer = null;
      this.highlightCells.clear();
      this.renderGrid();
    });
  }

  private shake(): void {
    if (this.reduceMotion) return;
    const target = this.pillNode?.container;
    if (!target) return;
    const origin = target.x;
    this.tweens.add({
      targets: target,
      x: origin + 7,
      duration: 55,
      yoyo: true,
      repeat: 3,
      onComplete: () => target.setX(origin),
    });
  }

  private celebrate(): void {
    if (this.reduceMotion) return;
    const width = this.scale.width;
    const random = createSeededRandom((this.state.levelIndex * 7919 + this.state.foundCount) >>> 0);
    const colors = [ACCENT, REWARD, DANGER];
    for (let i = 0; i < 26; i += 1) {
      const x = width / 2 + (random() - 0.5) * 140;
      const y = this.metrics.gridTop + this.metrics.gridHeight / 2;
      const size = 4 + Math.floor(random() * 4);
      const dot = this.add.graphics().setDepth(30);
      pixelRect(dot, 0, 0, size, size, colors[i % colors.length] ?? ACCENT);
      dot.setPosition(Math.round(x), Math.round(y));
      this.tweens.add({
        targets: dot,
        x: Math.round(x + (random() - 0.5) * width * 0.85),
        y: Math.round(y + 40 + random() * 180),
        duration: 650 + random() * 550,
        ease: "Cubic.easeOut",
        onComplete: () => dot.destroy(),
      });
    }
  }

  private setNotice(text: string, tone: NoticeTone): void {
    this.notice = { text, tone };
    this.noticeTimer?.remove(false);
    this.noticeTimer = this.time.delayedCall(1500, () => {
      this.noticeTimer = null;
      this.notice = null;
      this.renderPill();
    });
    this.renderPill();
  }

  private cancelNotice(): void {
    this.noticeTimer?.remove(false);
    this.noticeTimer = null;
    this.notice = null;
  }

  private haptic(style: "light" | "medium" | "heavy"): void {
    if (!this.state.settings.vibration) return;
    void platform.haptic(style);
  }

  /* -------------------------------- result -------------------------------- */

  private handleWin(result: WinResult): void {
    this.updateHud();
    this.audio.play("complete");
    this.celebrate();
    this.cancelResult();
    this.resultTimer = this.time.delayedCall(this.reduceMotion ? 120 : 520, () => {
      this.resultTimer = null;
      if (this.state.levelIndex !== result.level) return;

      const title = result.campaignComplete
        ? "Campaign complete!"
        : result.level > CAMPAIGN_LEVELS
          ? "Endless level clear!"
          : result.firstClear
            ? "Level complete!"
            : "Level cleared";
      const parts = [
        `+${result.coins} coins`,
        `${result.bonus} bonus word${result.bonus === 1 ? "" : "s"}`,
      ];
      if (result.noHint) parts.push("no-hint bonus");
      if (result.allBonus) parts.push("all-bonus bonus");
      if (result.hints > 0) parts.push(`${result.hints} hint${result.hints === 1 ? "" : "s"} used`);
      if (!result.firstClear) parts.push("replay - rewards already claimed");

      const actions: DialogAction[] = [
        { label: "Replay", onClick: () => this.replayLevel() },
        { label: "Levels", onClick: () => this.hooks.onLevels() },
        {
          label: result.campaignComplete ? "Start endless" : "Next level",
          variant: "primary",
          onClick: () => this.nextLevel(),
        },
      ];
      this.shell.showDialog("result", { title, body: parts.join(" · "), actions });
    });
  }

  private cancelResult(): void {
    this.resultTimer?.remove(false);
    this.resultTimer = null;
  }

  /* -------------------------------- input -------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
    this.input.on("pointermove", this.onPointerMove, this);
    this.input.on("pointerup", this.onPointerUp, this);
    window.addEventListener("keydown", this.captureLetter, true);
  }

  private onLetterDown(index: number): void {
    if (!this.canPlay()) return;
    this.cancelNotice();
    this.dragActive = true;
    this.dragMoved = false;
    this.state.toggleWheel(index);
    this.audio.play("tap");
    this.render();
  }

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    if (!this.dragActive) return;
    const index = this.letterAt(pointer.x, pointer.y);
    if (index === null) return;
    if (this.state.selection.includes(index)) {
      if (this.state.trimTo(index)) {
        this.dragMoved = true;
        this.render();
      }
      return;
    }
    if (this.state.appendWheel(index)) {
      this.dragMoved = true;
      this.render();
    }
  }

  private onPointerUp(): void {
    if (!this.dragActive) return;
    this.dragActive = false;
    if (this.dragMoved && this.state.selection.length >= MIN_WORD_LENGTH) this.submitSelection();
  }

  private letterAt(x: number, y: number): number | null {
    let best: number | null = null;
    let bestDistance = LETTER_RADIUS + 8;
    this.wheelPositions.forEach((point, index) => {
      const distance = Math.hypot(point.x - x, point.y - y);
      if (distance <= bestDistance) {
        bestDistance = distance;
        best = index;
      }
    });
    return best;
  }

  private typeLetter(letter: string): void {
    const index = this.state.wheel.findIndex(
      (ch, position) => ch === letter && !this.state.selection.includes(position),
    );
    if (index < 0) return;
    if (!this.state.appendWheel(index)) return;
    this.render();
  }

  private handleKey(event: KeyboardEvent): void {
    if (!this.canPlay()) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (event.key === "Enter") {
      event.preventDefault();
      this.submitSelection();
      return;
    }
    if (event.key === "Backspace") {
      event.preventDefault();
      this.state.removeLast();
      this.render();
    }
  }

  /**
   * Letters are gameplay input. Stopping propagation keeps the shell's global
   * P shortcut from pausing while the player spells a word.
   */
  private readonly captureLetter = (event: KeyboardEvent): void => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (!/^[a-zA-Z]$/.test(event.key)) return;
    if (!this.canPlay()) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    event.stopImmediatePropagation();
    event.preventDefault();
    this.typeLetter(event.key.toLowerCase());
  };

  private canPlay(): boolean {
    return !this.shell.isPaused() && !this.shell.isDialogOpen() && !this.state.over;
  }

  /* --------------------------------- hud ---------------------------------- */

  private updateHud(): void {
    const state = this.state;
    this.shell.setChip("level", state.levelLabel);
    this.shell.setChip("coins", String(state.coins));
    this.shell.setChip("words", `${state.foundCount}/${state.targetCount}`);
    this.shell.setChip("bonus", `${state.bonusFound.size}/${state.bonusTotal}`);
    this.windowMetaText?.setText(
      state.levelIndex > CAMPAIGN_LEVELS ? `LV ${state.levelIndex}+` : `LV ${state.levelIndex}/${CAMPAIGN_LEVELS}`,
    );
  }
}

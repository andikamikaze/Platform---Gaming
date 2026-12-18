/*
 * Phaser view for Word Chain: an OS 9x chain window on the cartridge desk.
 * Played words stand as connected paper/navy/yellow cards on a dithered
 * plate; the active (last) card carries a navy stamp holding the letter the
 * next word must start with, the first card is dotted as the seed, played
 * cards carry a tick stamp, and the per-word clock is a segmented meter.
 * Rules, hints and progress live in logic.ts/session.ts; this file renders a
 * session snapshot and forwards pointer, keyboard and pad input.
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
import type { GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import { CAMPAIGN_LEVELS } from "./levels";
import {
  WordChainSession,
  type CheatKind,
  type FeedbackKind,
  type LoseResult,
  type WinResult,
} from "./session";

const C = cartridge("word-chain");

/* OS 9x chrome over the cartridge desk: silver window, navy title, paper wells. */
const FIELD = C.field;
const FIELD_DEEP = C.fieldDeep;
const PAPER = C.paper;
const INK = C.ink;
const INK_MUTED = MIX.inkMuted;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const EMPTY_CELL = MIX.silverLight;
const TITLE = VGA.navy;
const TITLE_LIGHT = VGA.blue;
const TITLE_INK = VGA.white;
const ACCENT = C.accent;
const ACCENT_DARK = MIX.brown;
const SUCCESS = MIX.deepGreen;
const DANGER = VGA.maroon;
const DANGER_LIGHT = VGA.red;
const CHEAT_INK = MIX.brown;
const HINT_INK = MIX.deepOlive;

const TITLE_H = 22;
/** Legacy turn-clock threshold: the final five seconds run in danger colour. */
export const URGENT_MS = 5000;

/** Two linked tiles stamped into the navy title bar. */
const LINK_ICON_ROWS = ["YY.YY", "Y.G.Y", "YY.YY"] as const;

const KEY_ROWS: readonly (readonly string[])[] = [
  [..."QWERTYUIOP"],
  [..."ASDFGHJKL"],
  ["back", ..."ZXCVBNM", "enter"],
];

/* ------------------------- shape coding (pure) ------------------------- */

export type TileRole = "start-active" | "start" | "active" | "played";

/** Shape role of a chain card: seed, active link, start-active, or played. */
export function tileRole(index: number, total: number): TileRole {
  const first = index === 0;
  const last = index === total - 1;
  if (first && last) return "start-active";
  if (first) return "start";
  if (last) return "active";
  return "played";
}

export type FeedbackStamp = "tick" | "cross" | "bang" | "dot";

/** Stamp shape paired with each feedback kind: good tick, bad cross, cheat bang, info dot. */
export function feedbackStampFor(kind: FeedbackKind): FeedbackStamp {
  if (kind === "good") return "tick";
  if (kind === "bad") return "cross";
  if (kind === "cheat") return "bang";
  return "dot";
}

export type TimerStamp = "clock" | "pause" | "bang";

/** Clock stamp shape: pause bars while held, bang in the last five seconds, else a clock. */
export function timerStampFor(remainingMs: number, frozen: boolean, blocked: boolean): TimerStamp {
  if (frozen || blocked) return "pause";
  if (remainingMs <= URGENT_MS) return "bang";
  return "clock";
}

/** On-screen label for a key id; back/enter read as pixel text, never glyphs. */
export function keyLabelFor(key: string): string {
  if (key === "back") return "Del";
  if (key === "enter") return "Add";
  return key;
}

/** Tested pixel size for a keyboard label at a given key height. */
export function keyFontSize(key: string, height: number): PixelTextSize {
  if (key === "back" || key === "enter") return 12;
  return height >= 42 ? 16 : 14;
}

/** Discrete meter segments that fit a well of the given inner width. */
export function segmentCountForWidth(innerWidth: number): number {
  return Math.max(10, Math.min(36, Math.floor((innerWidth + 2) / 10)));
}

/** Filled segments for a timer ratio; a live clock always shows at least one block. */
export function filledSegmentCount(ratio: number, segments: number, remainingMs: number): number {
  if (remainingMs <= 0 || segments <= 0) return 0;
  const clamped = Math.max(0, Math.min(1, ratio));
  return Math.max(1, Math.min(segments, Math.round(clamped * segments)));
}

/* ------------------------------- helpers ------------------------------- */

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface Metrics {
  centerX: number;
  innerX: number;
  innerW: number;
  innerRight: number;
  gap: number;
  winRect: Rect;
  themeTop: number;
  themeH: number;
  timerTop: number;
  timerH: number;
  timerWellRect: Rect;
  timerStampRect: Rect;
  progressTop: number;
  progressH: number;
  progressWellRect: Rect;
  chainPlateRect: Rect;
  tileRects: Rect[];
  sepRects: (Rect | null)[];
  tileH: number;
  tileFont: PixelTextSize;
  nextRect: Rect;
  nextStampRect: Rect;
  inputRect: Rect;
  messageRect: Rect;
  hintRect: Rect;
  keyboardRect: Rect;
  keyRects: Record<string, Rect>;
  keyH: number;
}

interface ChainTile {
  container: Phaser.GameObjects.Container;
  g: Phaser.GameObjects.Graphics;
  text: Phaser.GameObjects.Text;
  linkText: Phaser.GameObjects.Text;
  zone: Phaser.GameObjects.Zone;
  word: string;
  width: number;
  height: number;
}

interface KeyNode {
  container: Phaser.GameObjects.Container;
  g: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
  key: string;
  width: number;
  height: number;
}

function clampInt(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(value)));
}

function snapEven(value: number): number {
  return Math.round(value / 2) * 2;
}

function snapDownEven(value: number): number {
  return Math.floor(value / 2) * 2;
}

function setHitArea(container: Phaser.GameObjects.Container, width: number, height: number): void {
  const existing = container.input?.hitArea;
  if (existing instanceof Phaser.Geom.Rectangle) {
    existing.setTo(-Math.floor(width / 2), -Math.floor(height / 2), width, height);
    return;
  }
  container.setInteractive(
    new Phaser.Geom.Rectangle(-Math.floor(width / 2), -Math.floor(height / 2), width, height),
    Phaser.Geom.Rectangle.Contains,
  );
}

/** White tick centred at (cx, cy); the played/used stamp shape. */
function drawTick(
  g: Phaser.GameObjects.Graphics,
  cx: number,
  cy: number,
  reach: number,
  color: number,
): void {
  pixelLine(g, cx - reach, cy, cx - 1, cy + Math.max(2, reach - 1), color, 2);
  pixelLine(g, cx - 1, cy + Math.max(2, reach - 1), cx + reach, cy - reach, color, 2);
}

/** White cross centred at (cx, cy); the rejected stamp shape. */
function drawCross(
  g: Phaser.GameObjects.Graphics,
  cx: number,
  cy: number,
  reach: number,
  color: number,
): void {
  pixelLine(g, cx - reach, cy - reach, cx + reach, cy + reach, color, 2);
  pixelLine(g, cx - reach, cy + reach, cx + reach, cy - reach, color, 2);
}

/** Green tick stamp square: a played word has been claimed by the chain. */
function drawTickStamp(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  size: number,
): void {
  pixelRect(g, x, y, size, size, SUCCESS);
  const cx = x + Math.floor(size / 2);
  const cy = y + Math.floor(size / 2);
  drawTick(g, cx, cy, Math.max(2, Math.floor(size / 3)), VGA.white);
}

/** Chevron separator drawn as two pixel lines, never a text glyph. */
function drawChevron(g: Phaser.GameObjects.Graphics, width: number, height: number): void {
  g.clear();
  const cx = Math.floor(width / 2);
  const cy = Math.floor(height / 2);
  const reachX = Math.max(3, Math.floor(width / 2) - 2);
  const reachY = Math.max(4, Math.floor(height / 2) - 1);
  pixelLine(g, cx - reachX, cy - reachY, cx + 1, cy, ACCENT, 2);
  pixelLine(g, cx + 1, cy, cx - reachX, cy + reachY, ACCENT, 2);
}

function feedbackTextColor(kind: FeedbackKind): number {
  if (kind === "good") return SUCCESS;
  if (kind === "bad") return DANGER;
  if (kind === "cheat") return CHEAT_INK;
  return INK_MUTED;
}

function feedbackFace(kind: FeedbackKind): number {
  if (kind === "good") return SUCCESS;
  if (kind === "bad") return DANGER;
  if (kind === "cheat") return CHEAT_INK;
  return TITLE;
}

/* ------------------------------ the scene ------------------------------ */

export interface WordChainSceneOptions {
  onHelp?: () => void;
  onCheats?: () => void;
}

/** Phaser view for word-chain; rules and progress live in logic.ts/session.ts. */
export class WordChainScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly session: WordChainSession;
  private readonly callbacks: WordChainSceneOptions;

  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private staticG: Phaser.GameObjects.Graphics | null = null;
  private dynamicG: Phaser.GameObjects.Graphics | null = null;

  private windowTitleText: Phaser.GameObjects.Text | null = null;
  private windowMetaText: Phaser.GameObjects.Text | null = null;
  private themeText: Phaser.GameObjects.Text | null = null;
  private timeLabel: Phaser.GameObjects.Text | null = null;
  private secsText: Phaser.GameObjects.Text | null = null;
  private chainLabel: Phaser.GameObjects.Text | null = null;
  private chainCountText: Phaser.GameObjects.Text | null = null;
  private nextText: Phaser.GameObjects.Text | null = null;
  private linkLetterText: Phaser.GameObjects.Text | null = null;
  private inputText: Phaser.GameObjects.Text | null = null;
  private messageText: Phaser.GameObjects.Text | null = null;
  private hintText: Phaser.GameObjects.Text | null = null;

  private chainTiles: ChainTile[] = [];
  private sepGraphics: (Phaser.GameObjects.Graphics | undefined)[] = [];
  private chainSignature = "";
  private keyNodes: KeyNode[] = [];
  private keyboardVisible = false;
  private metrics: Metrics | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;
  private timerBucket = "";

  constructor(shell: GameShell, callbacks: WordChainSceneOptions = {}) {
    super("word-chain");
    this.shell = shell;
    this.callbacks = callbacks;
    this.session = new WordChainSession({
      onHud: () => this.updateHud(),
      onWin: (result) => this.handleWin(result),
      onLose: (result) => this.handleLose(result),
      onMessage: () => this.render(),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(FIELD);
    this.input.mouse?.disableContextMenu();
    this.keyboardVisible =
      typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;

    this.desktop = this.add
      .tileSprite(
        0,
        0,
        this.scale.width,
        this.scale.height,
        patternTexture(this, "word-chain-desktop", FIELD, FIELD_DEEP, DITHER.check50, 2),
      )
      .setOrigin(0, 0);
    this.staticG = this.add.graphics();
    this.dynamicG = this.add.graphics();

    this.windowTitleText = this.makeText("WORD-CHAIN.EXE", 12, TITLE_INK, { bold: true });
    this.windowMetaText = this.makeText("", 12, TITLE_INK, { bold: true, originX: 1 });
    this.themeText = this.makeText("", 14, INK, { bold: true });
    this.timeLabel = this.makeText("TIME", 12, INK_MUTED, { bold: true, originY: 0.5 });
    this.secsText = this.makeText("", 14, TITLE, { bold: true, originX: 1, originY: 0.5 });
    this.chainLabel = this.makeText("CHAIN", 12, INK_MUTED, { bold: true, originY: 0.5 });
    this.chainCountText = this.makeText("", 12, INK, { bold: true, originX: 1, originY: 0.5 });
    this.nextText = this.makeText("", 14, INK, { bold: true, originY: 0.5 });
    this.linkLetterText = this.makeText("", 24, TITLE_INK, {
      bold: true,
      originX: 0.5,
      originY: 0.5,
      family: "display",
    });
    this.inputText = this.makeText("", 24, INK, { bold: true, originX: 0.5, originY: 0.5 });
    this.messageText = this.makeText("", 12, INK_MUTED, { originY: 0.5 });
    this.hintText = this.makeText("", 12, HINT_INK, { bold: true, originY: 0.5 });

    this.buildKeyboard();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.keyboard?.off("keydown", this.handleKey, this);
      window.removeEventListener("keydown", this.captureKey, true);
      this.cancelResult();
    });

    this.layout();
    this.render();
  }

  update(_time: number, delta: number): void {
    const pressed = {
      hint: this.shell.consumePress(0, "hint"),
      keys: this.shell.consumePress(0, "keys"),
      skip: this.shell.consumePress(0, "skip"),
      add: this.shell.consumePress(0, "add"),
    };

    if (this.guardInput()) {
      this.session.tick(delta);
    }
    if (this.guardInput()) {
      if (pressed.hint) this.applyCheat("hint");
      if (pressed.keys) this.toggleKeyboard();
      if (pressed.skip) this.skip();
      if (pressed.add) this.submit();
    }
    this.updateTimerVisual();
  }

  /* ------------------------------ lifecycle ------------------------------ */

  setPaused(paused: boolean): void {
    if (paused) {
      this.drawDynamic();
      this.scene.pause();
      return;
    }
    for (const control of ["hint", "keys", "skip", "add"]) {
      this.shell.consumePress(0, control);
    }
    this.scene.resume();
    this.drawDynamic();
  }

  restartLevel(): void {
    this.cancelResult();
    this.shell.hideDialog("result");
    this.session.restart();
    this.render();
  }

  nextLevel(): void {
    this.cancelResult();
    this.shell.hideDialog("result");
    this.session.next();
    this.render();
  }

  /** Pause menu: wipe progress and start the campaign over at level 1. */
  newGame(): void {
    this.cancelResult();
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.session.newGame();
    this.render();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.cancelResult();
    this.shell.hideDialog("result");
    this.session.begin(Math.max(1, Math.floor(index)));
    this.session.cheated = true;
    this.render();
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

  revealCheat(): void {
    this.applyCheat("reveal");
  }

  autoplayCheat(): void {
    this.applyCheat("autoplay");
  }

  timeCheat(): void {
    this.applyCheat("time");
  }

  freezeCheat(): void {
    this.applyCheat("freeze");
  }

  skipsCheat(): void {
    this.applyCheat("skips");
  }

  private applyCheat(kind: CheatKind): void {
    if (!this.guardInput()) return;
    if (!this.session.cheat(kind)) return;
    this.render();
    this.updateHud();
  }

  /* ------------------------------ rendering ------------------------------ */

  private makeText(
    content: string,
    size: PixelTextSize,
    color: number,
    options: {
      bold?: boolean;
      originX?: number;
      originY?: number;
      family?: "ui" | "display";
    } = {},
  ): Phaser.GameObjects.Text {
    const text = this.add.text(
      0,
      0,
      content,
      pixelTextStyle(size, hex(color), { bold: options.bold, family: options.family }),
    );
    text.setOrigin(options.originX ?? 0, options.originY ?? 0);
    return text;
  }

  private render(): void {
    const session = this.session;
    const chainChanged = this.rebuildChainIfNeeded();
    if (chainChanged) {
      this.layout();
    } else if (!this.metrics) {
      this.layout();
    }

    this.windowMetaText?.setText(`LV ${session.levelLabel}`);
    this.themeText?.setText(
      session.levelIndex <= CAMPAIGN_LEVELS
        ? `Level ${session.levelIndex} \u00b7 ${session.level.theme}`
        : `Endless ${session.levelIndex - CAMPAIGN_LEVELS} \u00b7 ${session.level.chainTarget} words`,
    );
    this.nextText?.setText(
      session.phase === "play"
        ? `Next word starts with "${session.nextLetter}"`
        : "Round over",
    );
    this.linkLetterText?.setText(session.phase === "play" ? session.nextLetter : "");

    const typed = session.typed;
    this.inputText?.setText(typed || (session.phase === "play" ? "type a word..." : "-"));
    const inputColor = !typed
      ? INK_MUTED
      : session.feedback.kind === "bad"
        ? DANGER
        : session.feedback.kind === "cheat"
          ? CHEAT_INK
          : session.feedback.kind === "good"
            ? SUCCESS
            : INK;
    this.inputText?.setColor(hex(inputColor));
    this.fitInputText();

    this.messageText?.setText(session.feedback.text);
    this.messageText?.setColor(hex(feedbackTextColor(session.feedback.kind)));
    const hint = session.hintText();
    this.hintText?.setText(hint);
    this.chainCountText?.setText(`${session.chain.length}/${session.chainTarget}`);

    if (this.metrics) {
      this.positionTiles(this.metrics);
      this.positionKeyboard(this.metrics);
    }
    this.drawDynamic();
    this.updateHud();
  }

  private fitInputText(): void {
    const text = this.inputText;
    const metrics = this.metrics;
    if (!text || !metrics) return;
    const maxWidth = Math.max(80, metrics.inputRect.width - 32);
    for (const size of [24, 16, 14, 12] as const) {
      text.setFontSize(size);
      if (text.width <= maxWidth || size === 12) return;
    }
  }

  private rebuildChainIfNeeded(): boolean {
    const signature = this.session.chain.join(">");
    if (signature === this.chainSignature) return false;
    this.chainSignature = signature;

    for (const tile of this.chainTiles) tile.container.destroy(true);
    this.chainTiles = [];
    for (const separator of this.sepGraphics) separator?.destroy();
    this.sepGraphics = [];

    const chain = this.session.chain;
    chain.forEach((word, index) => {
      const g = this.add.graphics();
      const zone = this.add.zone(0, 0, 10, 10).setOrigin(0);
      zone.on("pointerdown", () => {
        if (index === this.session.chain.length - 1) this.seedInput();
      });
      const text = this.makeText(word, 14, INK, { bold: true, originX: 0.5, originY: 0.5 });
      const linkText = this.makeText("", 12, TITLE_INK, {
        bold: true,
        originX: 0.5,
        originY: 0.5,
      });
      const container = this.add.container(0, 0, [g, zone, text, linkText]);
      this.chainTiles.push({ container, g, text, linkText, zone, word, width: 10, height: 10 });
      if (index > 0) {
        this.sepGraphics[index] = this.add.graphics();
      }
    });
    return true;
  }

  /* ------------------------------- layout -------------------------------- */

  private layout = (): void => {
    if (!this.windowTitleText) return;
    this.rebuildChainIfNeeded();
    const metrics = this.computeMetrics();
    this.metrics = metrics;
    this.desktop?.setSize(this.scale.width, this.scale.height);

    const win = metrics.winRect;
    this.windowTitleText.setPosition(win.x + 32, win.y + 5);
    this.windowMetaText?.setPosition(win.x + win.width - 9, win.y + 5);
    this.themeText
      ?.setFontSize(metrics.innerW < 300 ? 12 : 14)
      .setWordWrapWidth(Math.max(80, metrics.innerW))
      .setPosition(metrics.innerX, metrics.themeTop + 2);
    this.timeLabel?.setPosition(metrics.innerX, metrics.timerTop + Math.floor(metrics.timerH / 2));
    this.secsText?.setPosition(
      metrics.innerRight,
      metrics.timerTop + Math.floor(metrics.timerH / 2),
    );
    this.chainLabel
      ?.setVisible(metrics.progressH > 0)
      .setPosition(metrics.innerX, metrics.progressTop + Math.floor(metrics.progressH / 2));
    this.chainCountText
      ?.setVisible(metrics.progressH > 0)
      .setPosition(metrics.innerRight, metrics.progressTop + Math.floor(metrics.progressH / 2));
    this.nextText
      ?.setFontSize(metrics.innerW < 360 ? 12 : 14)
      .setWordWrapWidth(Math.max(80, metrics.innerW - 72))
      .setPosition(
        metrics.nextStampRect.x + metrics.nextStampRect.width + 22,
        metrics.nextRect.y + Math.floor(metrics.nextRect.height / 2),
      );
    this.linkLetterText?.setPosition(
      metrics.nextStampRect.x + Math.floor(metrics.nextStampRect.width / 2),
      metrics.nextStampRect.y + Math.floor(metrics.nextStampRect.height / 2),
    );
    this.inputText?.setPosition(
      metrics.centerX,
      metrics.inputRect.y + Math.floor(metrics.inputRect.height / 2),
    );
    this.messageText
      ?.setWordWrapWidth(Math.max(80, metrics.messageRect.width - 40))
      .setPosition(
        metrics.messageRect.x + 32,
        metrics.messageRect.y + Math.floor(metrics.messageRect.height / 2),
      );
    this.hintText
      ?.setWordWrapWidth(Math.max(80, metrics.hintRect.width - 40))
      .setPosition(
        metrics.hintRect.x + 24,
        metrics.hintRect.y + Math.floor(metrics.hintRect.height / 2),
      );

    this.drawStatic(metrics);
    this.positionTiles(metrics);
    this.positionKeyboard(metrics);
    this.drawDynamic();
  };

  private packChain(
    tileFont: PixelTextSize,
    tilePad: number,
    tileH: number,
    plateInnerW: number,
  ): {
    widths: number[];
    rows: { kind: "tile" | "sep"; index: number; width: number }[][];
    sepW: number;
    rowGap: number;
    height: number;
  } {
    const sepW = 16;
    const rowGap = tileH >= 36 ? 6 : 4;
    const widths = this.chainTiles.map((tile, index) => {
      tile.text.setFontSize(tileFont);
      const extra = index === this.chainTiles.length - 1 ? 28 : 0;
      return snapEven(Math.max(tileH, Math.ceil(tile.text.width) + tilePad + extra));
    });

    const rows: { kind: "tile" | "sep"; index: number; width: number }[][] = [];
    let row: { kind: "tile" | "sep"; index: number; width: number }[] = [];
    let rowWidth = 0;
    this.chainTiles.forEach((_tile, index) => {
      const tileWidth = widths[index] ?? tileH;
      let items: { kind: "tile" | "sep"; index: number; width: number }[] = [];
      if (index > 0) items.push({ kind: "sep", index, width: sepW });
      items.push({ kind: "tile", index, width: tileWidth });
      const added =
        items.reduce((sum, item) => sum + item.width, 0) + rowGap * (items.length - 1);
      const needed = row.length > 0 ? rowWidth + rowGap + added : added;
      if (row.length > 0 && needed > plateInnerW) {
        rows.push(row);
        row = [];
        rowWidth = 0;
        items = [{ kind: "tile", index, width: tileWidth }];
      }
      for (const item of items) {
        if (row.length > 0) rowWidth += rowGap;
        row.push(item);
        rowWidth += item.width;
      }
    });
    if (row.length > 0) rows.push(row);
    const height =
      Math.max(1, rows.length) * tileH + Math.max(0, rows.length - 1) * rowGap + 16;
    return { widths, rows, sepW, rowGap, height };
  }

  private computeMetrics(): Metrics {
    const width = this.scale.width;
    const height = this.scale.height;
    const padReserve = Math.min(104, Math.max(56, height * 0.13));
    const margin = width < 480 ? 8 : 16;
    const availW = Math.max(240, width - margin * 2);
    const availH = Math.max(220, height - padReserve - margin * 2);
    const winW = Math.max(240, snapDownEven(Math.min(availW, 720)));
    const innerW = Math.max(200, winW - 16);
    const innerX = Math.floor((width - winW) / 2) + 8;
    const availInnerH = Math.max(160, availH - TITLE_H - 16);
    const plateInnerW = Math.max(160, innerW - 16);

    interface Config {
      tileH: number;
      tileFont: PixelTextSize;
      tilePad: number;
      keyH: number;
      nextH: number;
      inputH: number;
      messageH: number;
      progressH: number;
    }
    const configs: Config[] = [
      { tileH: 40, tileFont: 14, tilePad: 28, keyH: 44, nextH: 44, inputH: 48, messageH: 36, progressH: 16 },
      { tileH: 36, tileFont: 14, tilePad: 24, keyH: 40, nextH: 40, inputH: 44, messageH: 32, progressH: 16 },
      { tileH: 32, tileFont: 12, tilePad: 20, keyH: 36, nextH: 36, inputH: 40, messageH: 28, progressH: 16 },
      { tileH: 28, tileFont: 12, tilePad: 16, keyH: 32, nextH: 36, inputH: 36, messageH: 28, progressH: 0 },
    ];
    const themeH = 20;
    const timerH = 20;
    const hintH = 20;
    const keyboardH = (keyH: number): number =>
      this.keyboardVisible ? keyH * 3 + 12 + 8 : 0;
    const gapFor = (config: Config, index: number): number => {
      if (index === configs.length - 1) return 4;
      void config;
      return availInnerH >= 520 ? 8 : availInnerH >= 400 ? 6 : 4;
    };
    const totalFor = (config: Config, index: number): number => {
      const packed = this.packChain(config.tileFont, config.tilePad, config.tileH, plateInnerW);
      const fixed =
        themeH + timerH + config.progressH + packed.height + config.nextH + config.inputH +
        config.messageH + hintH + keyboardH(config.keyH);
      const sections = this.keyboardVisible ? 9 : 8;
      return fixed + gapFor(config, index) * (sections - 1);
    };

    let chosen = configs.length - 1;
    let chosenTotal = totalFor(configs[chosen] ?? configs[0]!, chosen);
    for (let index = 0; index < configs.length; index += 1) {
      const config = configs[index]!;
      const total = totalFor(config, index);
      if (total <= availInnerH) {
        chosen = index;
        chosenTotal = total;
        break;
      }
      chosen = index;
      chosenTotal = total;
    }
    const config = configs[chosen]!;
    const gap = gapFor(config, chosen);
    const packed = this.packChain(config.tileFont, config.tilePad, config.tileH, plateInnerW);

    const winH = clampInt(Math.min(availH, TITLE_H + 16 + chosenTotal), 220, Math.max(220, availH));
    const winX = Math.floor((width - winW) / 2);
    const winY = Math.max(4, Math.floor((height - padReserve - winH) / 2));
    let y = winY + TITLE_H + 8;

    const themeTop = y;
    y += themeH + gap;
    const timerTop = y;
    const timerWellRect: Rect = {
      x: innerX + 44,
      y: timerTop + 2,
      width: Math.max(60, innerW - 44 - 22 - 40),
      height: timerH - 4,
    };
    const timerStampRect: Rect = {
      x: timerWellRect.x + timerWellRect.width + 6,
      y: timerTop + 2,
      width: 16,
      height: 16,
    };
    y += timerH + gap;
    const progressH = config.progressH;
    const progressTop = y;
    const progressWellRect: Rect = {
      x: innerX + 52,
      y: progressTop + 2,
      width: Math.max(60, innerW - 52 - 44),
      height: Math.max(0, progressH - 4),
    };
    y += progressH + gap;

    const chainPlateRect: Rect = { x: innerX, y, width: innerW, height: packed.height };
    const tileRects: Rect[] = [];
    const sepRects: (Rect | null)[] = this.chainTiles.map(() => null);
    {
      let tileY = chainPlateRect.y + 8;
      for (const rowItems of packed.rows) {
        const total =
          rowItems.reduce((sum, item) => sum + item.width, 0) +
          Math.max(0, rowItems.length - 1) * packed.rowGap;
        let tileX = chainPlateRect.x + 8 + Math.floor((plateInnerW - total) / 2);
        for (const item of rowItems) {
          if (item.kind === "sep") {
            sepRects[item.index] = {
              x: tileX,
              y: tileY + Math.floor((config.tileH - 16) / 2),
              width: packed.sepW,
              height: 16,
            };
          } else {
            tileRects[item.index] = { x: tileX, y: tileY, width: item.width, height: config.tileH };
          }
          tileX += item.width + packed.rowGap;
        }
        tileY += config.tileH + packed.rowGap;
      }
    }
    y += packed.height + gap;

    const nextRect: Rect = { x: innerX, y, width: innerW, height: config.nextH };
    const stampSize = Math.max(24, config.nextH - 8);
    const nextStampRect: Rect = {
      x: innerX + 6,
      y: y + Math.floor((config.nextH - stampSize) / 2),
      width: stampSize,
      height: stampSize,
    };
    y += config.nextH + gap;
    const inputRect: Rect = { x: innerX, y, width: innerW, height: config.inputH };
    y += config.inputH + gap;
    const messageRect: Rect = { x: innerX, y, width: innerW, height: config.messageH };
    y += config.messageH + gap;
    const hintRect: Rect = { x: innerX, y, width: innerW, height: hintH };
    y += hintH;

    const kbH = keyboardH(config.keyH);
    const keyboardRect: Rect = {
      x: innerX,
      y: this.keyboardVisible ? winY + winH - 8 - kbH : y,
      width: innerW,
      height: kbH,
    };
    const keyRects: Record<string, Rect> = {};
    if (this.keyboardVisible) {
      const keyGap = 4;
      const platePad = 6;
      const keyUnit = Math.max(
        18,
        Math.floor((innerW - platePad * 2 - keyGap * 9) / 10),
      );
      KEY_ROWS.forEach((keys, rowIndex) => {
        const widths = keys.map((key) =>
          key === "back" || key === "enter" ? keyUnit * 1.5 : keyUnit,
        );
        const total = widths.reduce((sum, value) => sum + value, 0) + keyGap * (keys.length - 1);
        let keyX = keyboardRect.x + platePad + Math.max(0, Math.floor((innerW - platePad * 2 - total) / 2));
        const keyY = keyboardRect.y + platePad + rowIndex * (config.keyH + keyGap);
        keys.forEach((key, index) => {
          const keyWidth = widths[index] ?? keyUnit;
          keyRects[key] = { x: keyX, y: keyY, width: keyWidth, height: config.keyH };
          keyX += keyWidth + keyGap;
        });
      });
    }

    return {
      centerX: Math.floor(width / 2),
      innerX,
      innerW,
      innerRight: innerX + innerW,
      gap,
      winRect: { x: winX, y: winY, width: winW, height: winH },
      themeTop,
      themeH,
      timerTop,
      timerH,
      timerWellRect,
      timerStampRect,
      progressTop,
      progressH,
      progressWellRect,
      chainPlateRect,
      tileRects,
      sepRects,
      tileH: config.tileH,
      tileFont: config.tileFont,
      nextRect,
      nextStampRect,
      inputRect,
      messageRect,
      hintRect,
      keyboardRect,
      keyRects,
      keyH: config.keyH,
    };
  }

  private drawStatic(metrics: Metrics): void {
    const g = this.staticG;
    if (!g) return;
    g.clear();
    const win = metrics.winRect;

    hardShadow(g, win.x, win.y, win.width, win.height, 3, INK);
    bevelRect(g, win.x, win.y, win.width, win.height, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    const titleX = win.x + 3;
    const titleY = win.y + 3;
    const titleW = win.width - 6;
    pixelRect(g, titleX, titleY, titleW, TITLE_H, TITLE);
    pixelRect(g, titleX, titleY + TITLE_H, titleW, 2, INK);
    stampSprite(
      g,
      LINK_ICON_ROWS,
      { Y: ACCENT, G: C.reward },
      titleX + 16,
      titleY + Math.floor(TITLE_H / 2),
      4,
    );

    const well = (rect: Rect): void =>
      wellRect(g, rect.x, rect.y, rect.width, rect.height, PAPER, {
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
    well(metrics.timerWellRect);
    well(metrics.progressWellRect);

    /* Chain plate: dithered deep-green mat the linked cards stand on. */
    const plate = metrics.chainPlateRect;
    ditherFill(g, plate.x + 2, plate.y + 2, plate.width - 4, plate.height - 4, FIELD_DEEP, FIELD, DITHER.check25, 2);
    bevelRect(g, plate.x, plate.y, plate.width, plate.height, {
      light: CHROME_LIGHT,
      dark: INK,
      thickness: 2,
      raised: false,
    });
    fillPolygon(
      g,
      [
        [plate.x + 4, plate.y + 4],
        [plate.x + 20, plate.y + 4],
        [plate.x + 4, plate.y + 20],
      ],
      ACCENT,
    );
    ditherPolygon(
      g,
      [
        [plate.x + plate.width - 4, plate.y + plate.height - 4],
        [plate.x + plate.width - 36, plate.y + plate.height - 4],
        [plate.x + plate.width - 4, plate.y + plate.height - 36],
      ],
      FIELD,
      { rowStep: 4, period: 8, duty: 4 },
    );
    for (const [screwX, screwY] of [
      [plate.x + plate.width - 10, plate.y + plate.height - 10],
      [plate.x + 10, plate.y + plate.height - 10],
    ] as const) {
      pixelEllipse(g, screwX, screwY, 3, 3, VGA.gray);
      pixelRect(g, screwX - 1, screwY - 1, 2, 2, INK);
    }

    well(metrics.nextRect);
    well(metrics.inputRect);
    well(metrics.messageRect);
    well(metrics.hintRect);

    if (this.keyboardVisible && metrics.keyboardRect.height > 0) {
      const plateRect = metrics.keyboardRect;
      ditherFill(g, plateRect.x, plateRect.y, plateRect.width, plateRect.height, EMPTY_CELL, CHROME, DITHER.check25, 2);
      bevelRect(g, plateRect.x, plateRect.y, plateRect.width, plateRect.height, {
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
    }
  }

  private drawDynamic(): void {
    const g = this.dynamicG;
    const metrics = this.metrics;
    if (!g || !metrics) return;
    g.clear();
    const session = this.session;
    const blocked = this.shell.isPaused() || this.shell.isDialogOpen();

    /* Segmented turn clock: discrete blocks, never a smooth bar. */
    const timer = metrics.timerWellRect;
    const innerX = timer.x + 3;
    const innerY = timer.y + 3;
    const innerW = Math.max(0, timer.width - 6);
    const innerH = Math.max(0, timer.height - 6);
    if (innerW > 8 && innerH > 2) {
      const segments = segmentCountForWidth(innerW);
      const segGap = 2;
      const cellW = Math.floor((innerW - segGap * (segments - 1)) / segments);
      if (cellW > 0) {
        const filled = filledSegmentCount(session.timerRatio, segments, session.remainingMs);
        const urgent = session.remainingMs <= URGENT_MS;
        const face = urgent ? DANGER : TITLE;
        for (let i = 0; i < segments; i += 1) {
          const cellX = innerX + i * (cellW + segGap);
          pixelRect(g, cellX, innerY, cellW, innerH, i < filled ? face : EMPTY_CELL);
          if (i < filled) pixelRect(g, cellX, innerY, cellW, 2, CHROME_LIGHT);
        }
      }
    }
    const urgentTimer = session.remainingMs <= URGENT_MS;
    this.secsText
      ?.setText(`${session.secondsLeft}s`)
      .setColor(hex(urgentTimer ? DANGER : TITLE));

    /* Clock stamp: clock face, pause bars, or bang, by shape. */
    const stamp = metrics.timerStampRect;
    const stampKind = timerStampFor(session.remainingMs, session.frozen, blocked);
    const stampFace = stampKind === "bang" ? DANGER : TITLE;
    pixelRect(g, stamp.x, stamp.y, stamp.width, stamp.height, stampFace);
    const scx = stamp.x + Math.floor(stamp.width / 2);
    const scy = stamp.y + Math.floor(stamp.height / 2);
    if (stampKind === "pause") {
      pixelRect(g, scx - 5, scy - 5, 3, 10, TITLE_INK);
      pixelRect(g, scx + 2, scy - 5, 3, 10, TITLE_INK);
    } else if (stampKind === "bang") {
      pixelRect(g, scx - 1, scy - 6, 3, 8, TITLE_INK);
      pixelRect(g, scx - 1, scy + 4, 3, 3, TITLE_INK);
    } else {
      pixelEllipseOutline(g, scx, scy, 6, 6, TITLE_INK, 1);
      pixelLine(g, scx, scy, scx, scy - 4, TITLE_INK, 1);
      pixelLine(g, scx, scy, scx + 3, scy + 2, TITLE_INK, 1);
    }

    /* Chain progress pips: one block per word in the target. */
    const progress = metrics.progressWellRect;
    const pInnerX = progress.x + 3;
    const pInnerY = progress.y + 3;
    const pInnerW = Math.max(0, progress.width - 6);
    const pInnerH = Math.max(0, progress.height - 6);
    const target = Math.max(1, session.chainTarget);
    if (pInnerW > 8 && pInnerH > 2) {
      const pipGap = 2;
      const cellW = Math.floor((pInnerW - pipGap * (target - 1)) / target);
      if (cellW > 0) {
        for (let i = 0; i < target; i += 1) {
          const cellX = pInnerX + i * (cellW + pipGap);
          const isLastFilled = i === session.chain.length - 1 && i < session.chain.length;
          const face = i < session.chain.length ? (isLastFilled ? ACCENT : SUCCESS) : EMPTY_CELL;
          pixelRect(g, cellX, pInnerY, cellW, pInnerH, face);
          if (i < session.chain.length && !isLastFilled) {
            pixelRect(g, cellX, pInnerY, cellW, 2, CHROME_LIGHT);
          }
          if (isLastFilled) {
            const dot = Math.max(2, Math.floor(pInnerH / 2));
            pixelRect(
              g,
              cellX + Math.floor((cellW - dot) / 2),
              pInnerY + Math.floor((pInnerH - dot) / 2),
              dot,
              dot,
              INK,
            );
          }
        }
      }
    }

    /* Next-letter stamp: navy box with the letter, maroon cross when over. */
    const nextStamp = metrics.nextStampRect;
    bevelRect(g, nextStamp.x, nextStamp.y, nextStamp.width, nextStamp.height, {
      fill: session.phase === "play" ? TITLE : DANGER,
      light: session.phase === "play" ? TITLE_LIGHT : DANGER_LIGHT,
      dark: INK,
      thickness: 2,
    });
    if (session.phase !== "play") {
      const ncx = nextStamp.x + Math.floor(nextStamp.width / 2);
      const ncy = nextStamp.y + Math.floor(nextStamp.height / 2);
      drawCross(g, ncx, ncy, Math.max(3, Math.floor(nextStamp.width / 4)), TITLE_INK);
    } else {
      /* Arrow from the stamp toward the rule text. */
      const ay = metrics.nextRect.y + Math.floor(metrics.nextRect.height / 2);
      const ax0 = nextStamp.x + nextStamp.width + 4;
      const ax1 = ax0 + 10;
      pixelLine(g, ax0, ay, ax1, ay, TITLE, 2);
      pixelLine(g, ax1 - 4, ay - 4, ax1, ay, TITLE, 2);
      pixelLine(g, ax1 - 4, ay + 4, ax1, ay, TITLE, 2);
    }

    /* Input underline or caret; a rejected word also gets a cross stamp. */
    const input = metrics.inputRect;
    const textW = this.inputText?.width ?? 0;
    const barY = input.y + input.height - 9;
    if (session.typed) {
      const face =
        session.feedback.kind === "bad"
          ? DANGER
          : session.feedback.kind === "cheat"
            ? CHEAT_INK
            : session.feedback.kind === "good"
              ? SUCCESS
              : TITLE;
      const barW = Math.max(12, Math.min(input.width - 24, Math.round(textW)));
      pixelRect(g, Math.floor(metrics.centerX - barW / 2), barY, barW, 4, face);
      if (session.feedback.kind === "bad") {
        const bx = input.x + input.width - 20;
        const by = input.y + Math.floor((input.height - 14) / 2);
        pixelRect(g, bx, by, 14, 14, DANGER);
        drawCross(g, bx + 7, by + 7, 4, TITLE_INK);
      }
    } else if (session.phase === "play" && input.width > 32) {
      pixelRect(g, Math.floor(metrics.centerX - 8), barY, 16, 4, TITLE);
    }

    /* Feedback stamp: tick, cross, bang or dot beside the message words. */
    const message = metrics.messageRect;
    const boxSize = 20;
    const boxX = message.x + 5;
    const boxY = message.y + Math.floor((message.height - boxSize) / 2);
    const bcx = boxX + Math.floor(boxSize / 2);
    const bcy = message.y + Math.floor(message.height / 2);
    const kind = session.feedback.kind;
    bevelRect(g, boxX, boxY, boxSize, boxSize, {
      fill: feedbackFace(kind),
      light: kind === "bad" ? DANGER_LIGHT : kind === "good" ? VGA.lime : TITLE_LIGHT,
      dark: INK,
      thickness: 2,
    });
    const stampShape = feedbackStampFor(kind);
    if (stampShape === "tick") {
      drawTick(g, bcx, bcy, 5, TITLE_INK);
    } else if (stampShape === "cross") {
      drawCross(g, bcx, bcy, 4, TITLE_INK);
    } else if (stampShape === "bang") {
      pixelRect(g, bcx - 1, bcy - 6, 3, 8, TITLE_INK);
      pixelRect(g, bcx - 1, bcy + 4, 3, 3, TITLE_INK);
    } else {
      pixelEllipse(g, bcx, bcy - 4, 2, 2, TITLE_INK);
      pixelRect(g, bcx - 1, bcy - 1, 3, 7, TITLE_INK);
    }

    /* Hint diamond beside the hint words. */
    if (this.hintText?.text) {
      const hint = metrics.hintRect;
      const cx = hint.x + 12;
      const cy = hint.y + Math.floor(hint.height / 2);
      fillPolygon(
        g,
        [
          [cx, cy - 6],
          [cx + 6, cy],
          [cx, cy + 6],
          [cx - 6, cy],
        ],
        ACCENT,
      );
      pixelRect(g, cx - 1, cy - 1, 2, 2, INK);
    }
  }

  private paintTile(tile: ChainTile, index: number, rect: Rect): void {
    const g = tile.g;
    const w = rect.width;
    const h = rect.height;
    tile.width = w;
    tile.height = h;
    g.clear();
    if (w <= 8 || h <= 8) return;
    const total = this.chainTiles.length;
    const role = tileRole(index, total);
    const isLast = index === total - 1;
    const play = this.session.phase === "play";

    if (role === "active" || role === "start-active") {
      hardShadow(g, 0, 0, w, h, 4, INK);
      /* Thick ink frame outside the yellow card: the word to link from. */
      pixelRect(g, -2, -2, w + 4, 2, INK);
      pixelRect(g, -2, h, w + 4, 2, INK);
      pixelRect(g, -2, -2, 2, h + 4, INK);
      pixelRect(g, w, -2, 2, h + 4, INK);
      if (role === "active") {
        bevelRect(g, 0, 0, w, h, {
          fill: ACCENT,
          light: CHROME_LIGHT,
          dark: ACCENT_DARK,
          thickness: 2,
        });
      } else {
        bevelRect(g, 0, 0, w, h, {
          fill: TITLE,
          light: TITLE_LIGHT,
          dark: INK,
          thickness: 2,
        });
      }
    } else if (role === "start") {
      bevelRect(g, 0, 0, w, h, {
        fill: TITLE,
        light: TITLE_LIGHT,
        dark: INK,
        thickness: 2,
      });
    } else {
      wellRect(g, 0, 0, w, h, PAPER, {
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
    }

    /* Played tick: bottom-right, or bottom-left on the active card. */
    if (isLast) {
      drawTickStamp(g, 4, h - 16, 12);
    } else {
      drawTickStamp(g, w - 16, h - 16, 12);
    }

    /* Seed dot: the dealt first word. */
    if (role === "start" || role === "start-active") {
      pixelRect(g, 3, 3, 8, 8, TITLE_INK);
      pixelRect(g, 6, 6, 2, 2, TITLE);
    }

    /* Link stamp on the active card: its final letter, in a navy box. */
    if (isLast) {
      const stampSize = 20;
      const stampX = w - stampSize - 4;
      const stampY = Math.floor((h - stampSize) / 2);
      bevelRect(g, stampX, stampY, stampSize, stampSize, {
        fill: TITLE,
        light: TITLE_LIGHT,
        dark: INK,
        thickness: 2,
      });
      const lastLetter = tile.word.charAt(tile.word.length - 1);
      if (play) {
        tile.linkText.setText(lastLetter).setVisible(true);
      } else {
        tile.linkText.setText("").setVisible(false);
        drawCross(
          g,
          stampX + Math.floor(stampSize / 2),
          stampY + Math.floor(stampSize / 2),
          5,
          TITLE_INK,
        );
      }
      tile.linkText.setPosition(stampX + stampSize / 2, stampY + stampSize / 2 + 1);
    } else {
      tile.linkText.setText("").setVisible(false);
    }

    const textColor = role === "start" || role === "start-active" ? TITLE_INK : INK;
    tile.text
      .setColor(hex(textColor))
      .setFontSize(this.metrics?.tileFont ?? 14)
      .setPosition(isLast ? Math.floor(w / 2) - 12 : Math.floor(w / 2), Math.floor(h / 2));
  }

  private positionTiles(metrics: Metrics): void {
    this.chainTiles.forEach((tile, index) => {
      const rect = metrics.tileRects[index] ?? { x: metrics.innerX, y: metrics.chainPlateRect.y + 8, width: 40, height: metrics.tileH };
      tile.container.setPosition(Math.round(rect.x), Math.round(rect.y));
      this.paintTile(tile, index, rect);
      tile.text.setFontSize(metrics.tileFont);
      tile.zone.setPosition(0, 0).setSize(Math.max(10, rect.width), Math.max(10, rect.height));
      if (index === this.chainTiles.length - 1) {
        tile.zone.removeInteractive();
        tile.zone.setInteractive({ useHandCursor: true });
      } else {
        tile.zone.disableInteractive();
      }
      const sep = metrics.sepRects[index];
      const sepG = this.sepGraphics[index];
      if (sep && sepG) {
        sepG.setPosition(Math.round(sep.x), Math.round(sep.y));
        sepG.setVisible(true);
        drawChevron(sepG, sep.width, sep.height);
      } else if (sepG) {
        sepG.setVisible(false);
      }
    });
  }

  private paintKey(node: KeyNode, enabled: boolean, requiredLetter: string): void {
    const g = node.g;
    const w = node.width;
    const h = node.height;
    g.clear();
    if (w <= 8 || h <= 8) return;
    const x = -Math.floor(w / 2);
    const y = -Math.floor(h / 2);
    const isEnter = node.key === "enter";
    const isRequired = enabled && node.key.length === 1 && node.key === requiredLetter;
    if (!enabled) {
      /* Sunken silver key with a dotted foot strip: off reads by shape. */
      wellRect(g, x, y, w, h, EMPTY_CELL, {
        light: CHROME_LIGHT,
        dark: VGA.gray,
        thickness: 2,
      });
      for (let i = 0; i < 3; i += 1) {
        pixelRect(g, x + Math.floor(w / 2) - 12 + i * 8, y + h - 9, 4, 3, INK_MUTED);
      }
      node.label.setColor(hex(INK_MUTED));
      return;
    }
    if (isEnter) {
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
      fill: isRequired ? PAPER : CHROME,
      light: CHROME_LIGHT,
      dark: isRequired ? INK : CHROME_DARK,
      thickness: 2,
    });
    node.label.setColor(hex(INK));
    if (isRequired) {
      /* Required link letter: yellow foot bar plus a navy corner dot stamp. */
      pixelRect(g, x + 4, y + h - 8, w - 8, 4, ACCENT);
      pixelRect(g, x + w - 14, y + 4, 10, 10, TITLE);
      pixelEllipse(g, x + w - 9, y + 9, 2, 2, TITLE_INK);
    }
  }

  private positionKeyboard(metrics: Metrics): void {
    const enabled = this.session.phase === "play";
    const requiredLetter = enabled ? this.session.nextLetter : "";
    for (const node of this.keyNodes) {
      node.container.setVisible(this.keyboardVisible);
      if (!this.keyboardVisible) continue;
      const rect = metrics.keyRects[node.key];
      if (!rect) continue;
      node.width = Math.round(rect.width);
      node.height = Math.round(rect.height);
      node.container.setPosition(
        Math.round(rect.x + rect.width / 2),
        Math.round(rect.y + rect.height / 2),
      );
      node.label.setFontSize(keyFontSize(node.key, rect.height)).setPosition(0, 0);
      this.paintKey(node, enabled, requiredLetter);
      setHitArea(node.container, node.width, node.height);
    }
  }

  private updateTimerVisual(): void {
    const session = this.session;
    const blocked = this.shell.isPaused() || this.shell.isDialogOpen();
    const segments = segmentCountForWidth(
      Math.max(0, (this.metrics?.timerWellRect.width ?? 0) - 6),
    );
    const bucket = [
      filledSegmentCount(session.timerRatio, segments, session.remainingMs),
      session.secondsLeft,
      session.remainingMs <= URGENT_MS ? 1 : 0,
      session.frozen ? 1 : 0,
      blocked ? 1 : 0,
      session.phase,
      session.chain.length,
      session.feedback.kind,
      session.typed,
    ].join("|");
    if (bucket === this.timerBucket) return;
    this.timerBucket = bucket;
    this.drawDynamic();
  }

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip("level", session.levelLabel);
    this.shell.setChip("chain", `${session.chain.length}/${session.chainTarget}`);
    this.shell.setChip("score", String(session.score));
    this.shell.setChip("skips", String(session.skips));
    this.shell.setChip("best", String(session.bestScore));
    this.shell.setChip("time", `${session.secondsLeft}s`);
  }

  /* ------------------------------ dialogs ------------------------------- */

  private handleWin(result: WinResult): void {
    this.cancelResult();
    this.render();
    this.resultTimer = this.time.delayedCall(500, () => {
      this.resultTimer = null;
      if (this.session.levelIndex !== result.level) return;
      const milestone = result.level === CAMPAIGN_LEVELS;
      const endless = result.level > CAMPAIGN_LEVELS;
      const title = milestone
        ? "Campaign complete!"
        : endless
          ? "Endless level cleared!"
          : "Chain complete!";
      const note = result.cheated ? " Cheats were used - progress was not saved." : "";
      this.shell.showDialog("result", {
        title,
        body: `${this.session.feedback.text}${note} Best on this device: ${result.best}.`,
        actions: [
          { label: "Replay", onClick: () => this.restartLevel() },
          {
            label: milestone ? "Start endless" : "Next level",
            variant: "primary",
            onClick: () => this.nextLevel(),
          },
          { label: "How to play", onClick: () => this.callbacks.onHelp?.() },
        ],
      });
    });
  }

  private handleLose(result: LoseResult): void {
    this.cancelResult();
    this.render();
    this.resultTimer = this.time.delayedCall(500, () => {
      this.resultTimer = null;
      this.shell.showDialog("result", {
        title: "Round over",
        body: `${this.session.feedback.text} Level ${result.level}. The chain was "${this.session.chain.join(" \u2192 ")}".`,
        actions: [
          { label: "Retry", variant: "primary", onClick: () => this.restartLevel() },
          { label: "How to play", onClick: () => this.callbacks.onHelp?.() },
        ],
      });
    });
  }

  private cancelResult(): void {
    this.resultTimer?.remove(false);
    this.resultTimer = null;
  }

  /* -------------------------------- input ------------------------------- */

  private buildKeyboard(): void {
    for (const rowKeys of KEY_ROWS) {
      for (const key of rowKeys) {
        const g = this.add.graphics();
        const label = this.makeText(keyLabelFor(key), 14, INK, {
          bold: true,
          originX: 0.5,
          originY: 0.5,
        });
        const container = this.add.container(0, 0, [g, label]);
        container.on("pointerdown", () => this.pressKey(key));
        this.keyNodes.push({ container, g, label, key, width: 10, height: 10 });
      }
    }
  }

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
    window.addEventListener("keydown", this.captureKey, true);
  }

  /**
   * The shared shell maps KeyP to pause. While a word is being typed, P is just
   * a letter, so this capture-phase listener consumes it first.
   */
  private readonly captureKey = (event: KeyboardEvent): void => {
    if (event.code !== "KeyP" || event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (!this.guardInput()) return;
    event.stopImmediatePropagation();
    event.preventDefault();
    if (this.session.typeChar("P")) this.render();
  };

  private handleKey(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (
      target instanceof HTMLElement &&
      target.closest("button") &&
      (event.key === "Enter" || event.key === " ")
    ) {
      return;
    }

    if (event.key === "Enter") {
      if (this.handleDialogEnter()) {
        event.preventDefault();
        return;
      }
      if (this.guardInput()) {
        event.preventDefault();
        this.submit();
      }
      return;
    }
    if (!this.guardInput()) return;

    if (event.key === "?") {
      event.preventDefault();
      this.callbacks.onHelp?.();
      return;
    }
    if (event.key === "Backspace" || event.key === "Delete") {
      event.preventDefault();
      if (this.session.backspace()) this.render();
      return;
    }
    if (event.key.length === 1 && /[a-z]/i.test(event.key)) {
      event.preventDefault();
      if (this.session.typeChar(event.key)) this.render();
    }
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
    if (this.session.won) this.nextLevel();
    else this.restartLevel();
    return true;
  }

  private pressKey(key: string): void {
    if (!this.guardInput()) return;
    if (key === "enter") {
      this.submit();
      return;
    }
    if (key === "back") {
      if (this.session.backspace()) this.render();
      return;
    }
    if (this.session.typeChar(key)) this.render();
  }

  private seedInput(): void {
    if (!this.guardInput()) return;
    this.session.seedFromLast();
    this.render();
  }

  private submit(): void {
    if (!this.guardInput()) return;
    if (this.session.submit() === "ignored") return;
    this.render();
  }

  private skip(): void {
    if (!this.guardInput()) return;
    if (!this.session.skip()) {
      this.render();
      return;
    }
    this.render();
  }

  private toggleKeyboard(): void {
    this.keyboardVisible = !this.keyboardVisible;
    this.layout();
    this.render();
  }

  private guardInput(): boolean {
    return (
      !this.shell.isPaused() &&
      !this.shell.isDialogOpen() &&
      this.session.phase === "play"
    );
  }
}

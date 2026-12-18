/*
 * Phaser view for Number Learning. All rules and campaign state live in
 * logic.ts/session.ts; this file draws an OS 9x lesson window - an ivory
 * question card with a blocky progress meter, a sunken answer well for the
 * visual question (stamped pixel counters, money, sequences), beveled answer
 * keys with green/red states and the numeric keypad - and turns pointer,
 * keyboard and touch-pad input into answers.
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
  pixelEllipse,
  pixelEllipseOutline,
  pixelRect,
  pixelTextStyle,
  stampSprite,
  wellRect,
  type PixelTextSize,
} from "../../engine/pixel";
import type { GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import {
  QUESTIONS,
  TYPE_LABELS,
  answerText,
  rupiah,
  wordFor,
  type NumberQuestion,
  type QuestionOption,
  type ShapeKind,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { NumberLearningSession } from "./session";

const C = cartridge("number-learning");

/* OS 9x chrome: teal dithered desktop, silver window, navy title bar. */
const DESKTOP = VGA.teal;
const DESKTOP_DEEP = MIX.deepTeal;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const PAPER = VGA.white;
const IVORY_SHADE = MIX.silverLight;
const INK = VGA.black;
const INK_MUTED = MIX.inkMuted;
const TITLE = VGA.navy;
const TITLE_DEEP = MIX.deepNavy;
const TITLE_INK = VGA.white;
const SUCCESS = VGA.green;
const SUCCESS_LIGHT = VGA.lime;
const SUCCESS_DEEP = MIX.deepGreen;
const DANGER = VGA.maroon;
const DANGER_LIGHT = VGA.red;
const DANGER_DEEP = MIX.deepMaroon;
const HINT = C.reward;
const HINT_DEEP = VGA.olive;

const TITLE_H = 22;
const DESKTOP_KEY = "number-learning-desktop";
const HINT_MS = 1800;
const AUTO_MS = 700;
const RESULT_DELAY_MS = 500;
const PAD_CONTROLS = ["left", "right", "up", "down", "ok", "hint", "skip"] as const;

/** 9x9 title icon: a yellow star on a white-framed navy tile. */
const TITLE_MARK = [
  "WWWWWWWWW",
  "WNNNNNNNW",
  "WNNNYNNNW",
  "WNNYYYNNW",
  "WNYYYYYNW",
  "WNNYYYNNW",
  "WNNYNYNNW",
  "WNNNNNNNW",
  "WWWWWWWWW",
] as const;

/* Chunky 8x8 counters stamped for the counted shapes. */
const SHAPE_ART: Readonly<Record<ShapeKind, readonly string[]>> = {
  star: [
    "...AA...",
    "...AA...",
    ".AAAAAA.",
    "AAAAAAAA",
    ".AAAAAA.",
    "..AAAA..",
    ".AA..AA.",
  ],
  circle: [
    "..AAAA..",
    ".AAAAAA.",
    "AAAAAAAA",
    "AAAAAAAA",
    "AAAAAAAA",
    "AAAAAAAA",
    ".AAAAAA.",
    "..AAAA..",
  ],
  triangle: [
    "...AA...",
    "...AA...",
    "..AAAA..",
    "..AAAA..",
    ".AAAAAA.",
    ".AAAAAA.",
    "AAAAAAAA",
    "AAAAAAAA",
  ],
  square: [
    "AAAAAAAA",
    "AAAAAAAA",
    "AAAAAAAA",
    "AAAAAAAA",
    "AAAAAAAA",
    "AAAAAAAA",
    "AAAAAAAA",
    "AAAAAAAA",
  ],
  heart: [
    ".AA..AA.",
    "AAAAAAAA",
    "AAAAAAAA",
    "AAAAAAAA",
    ".AAAAAA.",
    "..AAAA..",
    "...AA...",
  ],
};

const SHAPE_TINT: Readonly<Record<ShapeKind, { face: number; shade: number }>> = {
  star: { face: VGA.yellow, shade: VGA.olive },
  circle: { face: VGA.blue, shade: VGA.navy },
  triangle: { face: VGA.teal, shade: MIX.deepTeal },
  square: { face: VGA.magenta, shade: VGA.purple },
  heart: { face: VGA.red, shade: VGA.maroon },
};

/* 3x5 pixel digits stamped on coins, notes and the title bar. */
const DIGIT_ART: readonly (readonly string[])[] = [
  ["AAA", "A.A", "A.A", "A.A", "AAA"],
  [".A.", "AA.", ".A.", ".A.", "AAA"],
  ["AAA", "..A", "AAA", "A..", "AAA"],
  ["AAA", "..A", "AAA", "..A", "AAA"],
  ["A.A", "A.A", "AAA", "..A", "..A"],
  ["AAA", "A..", "AAA", "..A", "AAA"],
  ["AAA", "A..", "AAA", "A.A", "AAA"],
  ["AAA", "..A", "..A", "..A", "..A"],
  ["AAA", "A.A", "AAA", "A.A", "AAA"],
  ["AAA", "A.A", "AAA", "..A", "AAA"],
];

interface TokenTint {
  face: number;
  light: number;
  shade: number;
  ink: number;
}

const COIN_TINTS: Readonly<Record<number, TokenTint>> = {
  100: { face: VGA.silver, light: VGA.white, shade: VGA.gray, ink: VGA.black },
  200: { face: MIX.silverLight, light: VGA.white, shade: VGA.gray, ink: VGA.black },
  500: { face: VGA.yellow, light: VGA.white, shade: VGA.olive, ink: VGA.black },
  1000: { face: VGA.olive, light: VGA.yellow, shade: MIX.deepOlive, ink: VGA.yellow },
};

const BILL_TINTS: Readonly<Record<number, TokenTint>> = {
  2000: { face: VGA.gray, light: MIX.silverLight, shade: MIX.inkMuted, ink: VGA.white },
  5000: { face: MIX.brown, light: MIX.brownLight, shade: MIX.deepMaroon, ink: VGA.yellow },
  10000: { face: VGA.purple, light: VGA.magenta, shade: MIX.deepPurple, ink: VGA.white },
};

const PLAIN_TOKEN: TokenTint = { face: VGA.silver, light: VGA.white, shade: VGA.gray, ink: VGA.black };

interface BoardMetrics {
  width: number;
  height: number;
  compact: boolean;
  tiny: boolean;
  winX: number;
  winY: number;
  winW: number;
  winH: number;
  titleX: number;
  titleY: number;
  titleW: number;
  cardX: number;
  cardY: number;
  cardW: number;
  cardH: number;
  displayX: number;
  displayY: number;
  displayW: number;
  displayH: number;
  optionsX: number;
  optionsY: number;
  optionsW: number;
  optionsH: number;
  optionGap: number;
  feedbackX: number;
  feedbackY: number;
  feedbackW: number;
  feedbackH: number;
}

interface OptionNode {
  /** Invisible interactive rectangle; the beveled face is painted in `face`. */
  hit: Phaser.GameObjects.Rectangle;
  face: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
  badge: Phaser.GameObjects.Text;
  left: number;
  top: number;
  width: number;
  height: number;
}

interface KeyNode {
  hit: Phaser.GameObjects.Rectangle;
  face: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
  key: string;
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface NumberLearningSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

function optionLabel(question: NumberQuestion, option: QuestionOption): string {
  if (question.type === "money" && typeof option === "number") return rupiah(option);
  return String(option);
}

/** Phaser view for Number Learning; rules and campaign state live elsewhere. */
export class NumberLearningScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: NumberLearningSceneHooks;
  private readonly session: NumberLearningSession;

  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private boardObjects: Phaser.GameObjects.GameObject[] = [];
  private optionNodes: OptionNode[] = [];
  private keyNodes: KeyNode[] = [];
  private feedbackText: Phaser.GameObjects.Text | null = null;
  private bufferText: Phaser.GameObjects.Text | null = null;

  private focusIndex = 0;
  private hintRemaining = 0;
  private autoRemaining = AUTO_MS;
  private resultDelay = 0;
  private resultShown = false;

  constructor(shell: GameShell, hooks: NumberLearningSceneHooks) {
    super("number-learning");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new NumberLearningSession();
  }

  create(): void {
    this.cameras.main.setBackgroundColor(DESKTOP);
    this.desktop = this.add
      .tileSprite(
        0,
        0,
        this.scale.width,
        this.scale.height,
        patternTexture(this, DESKTOP_KEY, DESKTOP, DESKTOP_DEEP, DITHER.check50, 2),
      )
      .setOrigin(0, 0);
    this.buildBoard(true);
    this.bindInput();
    this.scale.on("resize", this.handleResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.handleResize, this);
      this.input.keyboard?.off("keydown", this.handleKey, this);
    });
    this.updateHud();
  }

  update(_time: number, delta: number): void {
    const step = Math.min(delta, 250);
    this.pollPad();

    if (this.hintRemaining > 0) {
      this.hintRemaining -= step;
      if (this.hintRemaining <= 0) {
        this.hintRemaining = 0;
        this.drawOptionStates();
        this.drawKeyStates();
        this.renderFeedback();
      }
    }

    if (this.isFrozen()) return;

    if (this.session.tick(step)) {
      if (this.session.over) this.resultDelay = RESULT_DELAY_MS;
      this.buildBoard(true);
      this.updateHud();
      return;
    }

    if (this.session.over && !this.resultShown) {
      this.resultDelay -= step;
      if (this.resultDelay <= 0) this.showResult();
      return;
    }

    this.driveAuto(step);
  }

  /* ------------------------------ public actions ----------------------------- */

  setPaused(paused: boolean): void {
    if (paused) {
      this.scene.pause();
      return;
    }
    for (const control of PAD_CONTROLS) this.shell.consumePress(0, control);
    this.scene.resume();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.session.restart();
    this.resetRunView();
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.session.newGame();
    this.resetRunView();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.session.next();
    this.resetRunView();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.shell.hideDialog("result");
    this.session.cheatJump(Math.max(1, Math.floor(index)));
    this.resetRunView();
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

  private resetRunView(): void {
    this.resultShown = false;
    this.resultDelay = 0;
    this.autoRemaining = AUTO_MS;
    this.buildBoard(true);
    this.updateHud();
  }

  markHelpSeen(): void {
    this.session.markHelpSeen();
  }

  shouldShowHelp(): boolean {
    return !this.session.seenHelp;
  }

  isRevealOn(): boolean {
    return this.session.cheats.reveal;
  }

  isLivesOn(): boolean {
    return this.session.cheats.lives;
  }

  isAutoOn(): boolean {
    return this.session.cheats.auto;
  }

  toggleReveal(): void {
    this.session.toggleCheat("reveal");
    this.refresh();
  }

  toggleLives(): void {
    this.session.toggleCheat("lives");
    this.refresh();
  }

  toggleAuto(): void {
    this.session.toggleCheat("auto");
    this.autoRemaining = AUTO_MS;
    this.refresh();
  }

  clearCheats(): void {
    this.session.clearCheats();
    this.refresh();
  }

  hint(): void {
    if (!this.canPlay()) return;
    this.hintRemaining = HINT_MS;
    this.renderFeedback();
    this.drawOptionStates();
    this.drawKeyStates();
  }

  solveCheat(): void {
    if (!this.canPlay()) return;
    this.session.cheatSolve();
    this.afterAnswer();
  }

  skipCheat(): void {
    if (!this.canPlay()) return;
    this.session.skip();
    this.afterAnswer();
  }

  private refresh(): void {
    this.drawOptionStates();
    this.drawKeyStates();
    this.renderFeedback();
    this.updateHud();
  }

  /* -------------------------------- lifecycle -------------------------------- */

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen();
  }

  private canPlay(): boolean {
    return this.session.phase === "playing" && !this.session.answered && !this.isFrozen();
  }

  private readonly handleResize = (): void => {
    this.buildBoard(false);
  };

  /* -------------------------------- rendering -------------------------------- */

  private measure(): BoardMetrics {
    const width = this.scale.width;
    const height = this.scale.height;
    const margin = Math.max(6, Math.min(16, Math.round(width * 0.02)));
    // The shared touch pad overlays the bottom of the stage.
    const padBand = Math.min(150, Math.max(92, height * 0.18));
    const usable = Math.max(200, height - padBand - 8);
    const winW = Math.max(200, Math.min(width - margin * 2, 720));
    const winH = Math.max(160, Math.min(usable - margin, 680));
    const winX = Math.round((width - winW) / 2);
    const winY = Math.round(Math.max(margin, (usable - winH) / 2));

    const pad = winW < 360 ? 4 : 6;
    const innerX = winX + pad;
    const innerY = winY + TITLE_H + pad;
    const innerW = winW - pad * 2;
    const innerH = winH - TITLE_H - pad * 2;

    const compact = innerH < 340;
    const tiny = innerH < 250;
    const gap = tiny ? 4 : compact ? 6 : 8;

    const cardH = Math.max(38, Math.min(tiny ? 48 : compact ? 58 : 70, Math.floor(innerH * 0.24)));
    const feedbackH = tiny ? 14 : 22;
    const feedbackY = innerY + innerH - feedbackH;
    const optionsBottom = feedbackY - gap;
    const regionTop = innerY + cardH + gap;
    const regionH = Math.max(80, optionsBottom - regionTop);
    const write = this.session.question.type === "write";
    const optionsH = write
      ? Math.min(regionH * 0.6, 280)
      : Math.min(regionH * 0.52, 220);
    const optionsY = optionsBottom - optionsH;
    const displayY = regionTop;
    const displayH = Math.max(40, optionsY - gap - displayY);

    return {
      width,
      height,
      compact,
      tiny,
      winX,
      winY,
      winW,
      winH,
      titleX: winX + 3,
      titleY: winY + 3,
      titleW: winW - 6,
      cardX: innerX,
      cardY: innerY,
      cardW: innerW,
      cardH,
      displayX: innerX,
      displayY,
      displayW: innerW,
      displayH,
      optionsX: innerX,
      optionsY,
      optionsW: innerW,
      optionsH,
      optionGap: gap,
      feedbackX: innerX,
      feedbackY,
      feedbackW: innerW,
      feedbackH,
    };
  }

  private buildBoard(resetFocus: boolean): void {
    this.clearBoard();
    if (resetFocus) this.focusIndex = 0;
    this.hintRemaining = 0;
    const metrics = this.measure();

    this.drawWindow(metrics);
    this.drawCard(metrics);
    this.drawDisplay(metrics);
    if (this.session.question.type === "write") this.buildKeypad(metrics);
    else this.buildOptions(metrics);
    this.buildFeedback(metrics);

    this.drawOptionStates();
    this.drawKeyStates();
    this.renderFeedback();
  }

  private clearBoard(): void {
    for (const object of this.boardObjects) object.destroy();
    this.boardObjects = [];
    this.optionNodes = [];
    this.keyNodes = [];
    this.feedbackText = null;
    this.bufferText = null;
  }

  private text(
    x: number,
    y: number,
    value: string,
    size: PixelTextSize,
    color: number,
    originX = 0.5,
    originY = 0.5,
    bold = false,
    family: "ui" | "display" = "ui",
    align: "left" | "center" = "left",
  ): Phaser.GameObjects.Text {
    const node = this.add
      .text(Math.round(x), Math.round(y), value, {
        ...pixelTextStyle(size, hex(color), { bold, family }),
        align,
      })
      .setOrigin(originX, originY);
    this.boardObjects.push(node);
    return node;
  }

  /* --------------------------------- window ---------------------------------- */

  private drawWindow(m: BoardMetrics): void {
    this.desktop?.setPosition(0, 0).setSize(this.scale.width, this.scale.height);
    const g = this.add.graphics();
    this.boardObjects.push(g);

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

    // Navy title bar with the stamped star mark.
    pixelRect(g, m.titleX, m.titleY, m.titleW, TITLE_H, TITLE);
    pixelRect(g, m.titleX, m.titleY + TITLE_H, m.titleW, 1, TITLE_DEEP);
    stampSprite(g, TITLE_MARK, { W: CHROME_LIGHT, N: TITLE, Y: HINT }, m.titleX + 12, m.titleY + Math.floor(TITLE_H / 2), 1);

    this.text(m.titleX + 20, m.titleY + Math.floor(TITLE_H / 2), "ANGKA.EXE", 12, TITLE_INK, 0, 0.5, true);
    const level =
      this.session.levelIndex > CAMPAIGN_LEVELS
        ? `E${this.session.levelIndex - CAMPAIGN_LEVELS}`
        : `LV ${this.session.levelIndex}`;
    this.text(m.titleX + m.titleW - 6, m.titleY + Math.floor(TITLE_H / 2), level, 12, TITLE_INK, 1, 0.5, true);
  }

  /* ---------------------------------- card ----------------------------------- */

  private drawCard(m: BoardMetrics): void {
    const question = this.session.question;
    const g = this.add.graphics();
    this.boardObjects.push(g);

    // Ivory card: white with a 25% silver dither and a raised bevel.
    ditherFill(g, m.cardX, m.cardY, m.cardW, m.cardH, PAPER, IVORY_SHADE, DITHER.check25, 2);
    bevelRect(g, m.cardX, m.cardY, m.cardW, m.cardH, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });

    const tag = TYPE_LABELS[question.type] ?? question.type;
    const counter = `SOAL ${Math.min(this.session.qi + 1, QUESTIONS)}/${QUESTIONS}`;
    const eyebrow = m.cardW < 260 ? counter : `${tag.toUpperCase()} \u00b7 ${counter}`;
    this.text(m.cardX + 7, m.cardY + 5, eyebrow, 12, TITLE, 0, 0, true);

    const prompt = this.text(
      m.cardX + 7,
      m.cardY + 19,
      question.prompt,
      m.tiny ? 12 : m.compact ? 14 : 16,
      INK,
      0,
      0,
      true,
    );
    prompt.setWordWrapWidth(m.cardW - 14, true);

    this.drawProgress(g, m);
  }

  /** Twelve pixel blocks: earned (green), missed (red), current (yellow), todo (silver). */
  private drawProgress(g: Phaser.GameObjects.Graphics, m: BoardMetrics): void {
    const height = m.tiny ? 4 : 5;
    const x = m.cardX + 7;
    const y = m.cardY + m.cardH - height - 5;
    const width = m.cardW - 14;
    wellRect(g, x, y, width, height, PAPER, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 1,
    });
    const innerX = x + 1;
    const innerY = y + 1;
    const innerW = width - 2;
    const innerH = height - 2;
    if (innerW <= 0 || innerH <= 0) return;

    const gap = 1;
    const cell = Math.floor((innerW - (QUESTIONS - 1) * gap) / QUESTIONS);
    if (cell <= 0) return;

    const done = this.session.qi;
    const correct = Math.min(this.session.score, done);
    const answered = this.session.answered;
    for (let index = 0; index < QUESTIONS; index += 1) {
      let color: number = IVORY_SHADE;
      if (index < done) {
        color = index < correct ? SUCCESS : DANGER;
      } else if (index === done) {
        color = answered ? (answered.correct ? SUCCESS : DANGER) : HINT;
      }
      pixelRect(g, innerX + index * (cell + gap), innerY, cell, innerH, color);
    }
  }

  /* --------------------------------- display --------------------------------- */

  private drawDisplay(m: BoardMetrics): void {
    const g = this.add.graphics();
    this.boardObjects.push(g);
    wellRect(g, m.displayX, m.displayY, m.displayW, m.displayH, PAPER, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });

    const question = this.session.question;
    const x = m.displayX + 6;
    const y = m.displayY + 6;
    const w = m.displayW - 12;
    const h = m.displayH - 12;

    switch (question.type) {
      case "count":
        this.drawShapes(question.shape ?? "star", question.n ?? 0, x, y, w, h, 52);
        break;
      case "word":
        this.drawWord(question.n ?? 0, x, y, w, h);
        break;
      case "spell":
      case "group":
        this.drawBigNumber(question.n ?? 0, x, y, w, h);
        break;
      case "missing":
        this.drawSequence(question, x, y, w, h);
        break;
      case "compare":
        this.drawCompare(question, x, y, w, h);
        break;
      case "add":
        this.drawAddition(question, x, y, w, h);
        break;
      case "money":
        this.drawMoney(question, x, y, w, h);
        break;
      case "write":
        this.drawWrite(question, x, y, w, h, m.compact);
        break;
    }
  }

  /** Stamps one chunky counter with a one-pixel-art drop shadow. */
  private stampShape(
    g: Phaser.GameObjects.Graphics,
    kind: ShapeKind,
    cx: number,
    cy: number,
    scale: number,
    colorOverride?: number,
  ): void {
    const rows = SHAPE_ART[kind];
    const tint = SHAPE_TINT[kind];
    const face = colorOverride ?? tint.face;
    const shade = colorOverride !== undefined ? MIX.inkMuted : tint.shade;
    const px = Math.round(cx);
    const py = Math.round(cy);
    stampSprite(g, rows, { A: shade }, px + scale, py + scale, scale);
    stampSprite(g, rows, { A: face }, px, py, scale);
  }

  private drawShapes(
    kind: ShapeKind,
    count: number,
    x: number,
    y: number,
    w: number,
    h: number,
    maxSize: number,
    colorOverride?: number,
  ): void {
    const total = Math.max(0, Math.min(30, Math.floor(count)));
    if (total === 0 || w <= 0 || h <= 0) return;
    const cols = Math.min(5, Math.max(1, Math.ceil(Math.sqrt(total))));
    const rows = Math.ceil(total / cols);
    const cell = Math.max(8, Math.min(maxSize, w / cols, h / rows));
    const gridW = cols * cell;
    const gridH = rows * cell;
    const startX = x + (w - gridW) / 2 + cell / 2;
    const startY = y + (h - gridH) / 2 + cell / 2;
    const scale = Math.max(1, Math.round((cell * 0.72) / 8));

    const g = this.add.graphics();
    this.boardObjects.push(g);
    for (let index = 0; index < total; index += 1) {
      const cx = startX + (index % cols) * cell;
      const cy = startY + Math.floor(index / cols) * cell;
      this.stampShape(g, kind, cx, cy, scale, colorOverride);
    }
  }

  /** Raised ivory card with 25% dither, used for the big display text. */
  private drawNumberCard(x: number, y: number, w: number, h: number): { cx: number; cy: number } {
    const pad = Math.max(2, Math.min(12, Math.floor(Math.min(w, h) * 0.12)));
    const cardX = x + pad;
    const cardY = y + pad;
    const cardW = w - pad * 2;
    const cardH = h - pad * 2;
    if (cardW > 24 && cardH > 18) {
      const g = this.add.graphics();
      this.boardObjects.push(g);
      ditherFill(g, cardX, cardY, cardW, cardH, PAPER, IVORY_SHADE, DITHER.check25, 2);
      bevelRect(g, cardX, cardY, cardW, cardH, {
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
    }
    return { cx: x + w / 2, cy: y + h / 2 };
  }

  private drawBigNumber(n: number, x: number, y: number, w: number, h: number): void {
    const { cx, cy } = this.drawNumberCard(x, y, w, h);
    this.text(cx, cy, String(n), h >= 64 ? 32 : 24, TITLE, 0.5, 0.5, true, "display");
  }

  private drawWord(n: number, x: number, y: number, w: number, h: number): void {
    const { cx, cy } = this.drawNumberCard(x, y, w, h);
    const node = this.text(cx, cy, `\u201c${wordFor(n)}\u201d`, h >= 60 ? 32 : 24, TITLE, 0.5, 0.5, true, "display", "center");
    node.setWordWrapWidth(Math.max(40, w - 16), true);
  }

  private drawSequence(question: NumberQuestion, x: number, y: number, w: number, h: number): void {
    const seq = question.seq ?? [];
    const count = Math.max(1, seq.length);
    const gap = 6;
    const box = Math.max(26, Math.min(56, (w - gap * (count - 1)) / count, h * 0.62));
    const totalW = count * box + gap * (count - 1);
    const startX = x + (w - totalW) / 2;
    const centerY = y + h / 2;

    seq.forEach((value, index) => {
      const bx = Math.round(startX + index * (box + gap));
      const by = Math.round(centerY - box / 2);
      const missing = value === null || value === undefined;
      const g = this.add.graphics();
      this.boardObjects.push(g);
      if (missing) {
        wellRect(g, bx, by, box, box, PAPER, {
          light: CHROME_LIGHT,
          dark: CHROME_DARK,
          thickness: 2,
        });
      } else {
        ditherFill(g, bx, by, box, box, PAPER, IVORY_SHADE, DITHER.check25, 2);
        bevelRect(g, bx, by, box, box, {
          light: CHROME_LIGHT,
          dark: CHROME_DARK,
          thickness: 2,
        });
      }
      const size: PixelTextSize = box >= 44 ? 24 : box >= 30 ? 16 : 12;
      this.text(bx + box / 2, centerY, missing ? "?" : String(value), size, missing ? HINT_DEEP : INK, 0.5, 0.5, true, "display");
    });
  }

  private drawCompare(question: NumberQuestion, x: number, y: number, w: number, h: number): void {
    const gap = 8;
    const panelW = Math.floor((w - gap) / 2);
    const sides: Array<[string, number]> = [
      ["KIRI", question.left ?? 0],
      ["KANAN", question.right ?? 0],
    ];
    sides.forEach(([label, count], index) => {
      const px = Math.round(x + index * (panelW + gap));
      const g = this.add.graphics();
      this.boardObjects.push(g);
      ditherFill(g, px, y, panelW, h, PAPER, IVORY_SHADE, DITHER.check25, 2);
      bevelRect(g, px, y, panelW, h, {
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
      this.text(px + panelW / 2, y + 4, label, 12, TITLE, 0.5, 0, true);
      this.drawShapes("circle", count, px + 5, y + 18, panelW - 10, h - 24, 30, VGA.blue);
    });
  }

  private drawAddition(question: NumberQuestion, x: number, y: number, w: number, h: number): void {
    const a = question.a ?? 0;
    const b = question.b ?? 0;
    this.text(x + w / 2, y + h * 0.28, `${a} + ${b} = ?`, h >= 60 ? 32 : 24, TITLE, 0.5, 0.5, true, "display");

    const rowH = h * 0.4;
    const rowY = y + h * 0.72;
    const plusW = 20;
    const groupW = Math.min((w - plusW) / 2, 220);
    const leftX = x + w / 2 - plusW / 2 - groupW;
    const rightX = x + w / 2 + plusW / 2;
    this.drawShapes("circle", a, leftX, rowY - rowH / 2, groupW, rowH, 22, VGA.teal);
    this.text(x + w / 2, rowY, "+", 24, INK_MUTED, 0.5, 0.5, true, "display");
    this.drawShapes("circle", b, rightX, rowY - rowH / 2, groupW, rowH, 22, VGA.teal);
  }

  private drawMoney(question: NumberQuestion, x: number, y: number, w: number, h: number): void {
    const coins = question.coins ?? [];
    if (coins.length === 0) return;
    const gap = 8;
    const cols = Math.min(coins.length, Math.max(2, Math.floor(w / 64)));
    const rows = Math.ceil(coins.length / cols);
    const size = Math.max(26, Math.min(56, (w - gap * (cols - 1)) / cols, (h - gap * (rows - 1)) / rows));
    const gridW = cols * size + gap * (cols - 1);
    const gridH = rows * size + gap * (rows - 1);
    const startX = Math.round(x + (w - gridW) / 2);
    const startY = Math.round(y + (h - gridH) / 2);

    coins.forEach((value, index) => {
      const cx = Math.round(startX + (index % cols) * (size + gap) + size / 2);
      const cy = Math.round(startY + Math.floor(index / cols) * (size + gap) + size / 2);
      this.drawMoneyToken(value, cx, cy, Math.floor(size));
    });
  }

  private drawMoneyToken(value: number, cx: number, cy: number, size: number): void {
    const bill = value >= 2000;
    const tint = (bill ? BILL_TINTS[value] : COIN_TINTS[value]) ?? PLAIN_TOKEN;
    const g = this.add.graphics();
    this.boardObjects.push(g);

    if (bill) {
      const noteW = size;
      const noteH = Math.max(16, Math.round(size * 0.56));
      const left = cx - Math.floor(noteW / 2);
      const top = cy - Math.floor(noteH / 2);
      pixelRect(g, left, top, noteW, noteH, tint.face);
      pixelRect(g, left, top, noteW, 2, tint.light);
      pixelRect(g, left, top, 2, noteH, tint.light);
      pixelRect(g, left, top + noteH - 2, noteW, 2, tint.shade);
      pixelRect(g, left + noteW - 2, top, 2, noteH, tint.shade);
      pixelRect(g, left + 4, top + 3, noteW - 8, 1, tint.shade);
    } else {
      const radius = Math.floor(size / 2);
      pixelEllipse(g, cx, cy, radius, radius, tint.face);
      pixelEllipseOutline(g, cx, cy, radius, radius, tint.shade, 2);
      pixelEllipseOutline(g, cx, cy, Math.max(1, radius - 4), Math.max(1, radius - 4), tint.light, 1);
    }

    this.stampNumber(g, value, cx, cy, size >= 44 ? 2 : 1, tint.ink);
  }

  /** Stamps a number with the 3x5 pixel digit set, centred on (cx, cy). */
  private stampNumber(
    g: Phaser.GameObjects.Graphics,
    value: number,
    cx: number,
    cy: number,
    scale: number,
    color: number,
  ): void {
    const text = String(value);
    const advance = 4 * scale;
    const total = text.length * advance - scale;
    let gx = Math.round(cx - total / 2);
    for (const ch of text) {
      const rows = DIGIT_ART[Number(ch)];
      if (rows) stampSprite(g, rows, { A: color }, gx + Math.floor(scale * 1.5), Math.round(cy), scale);
      gx += advance;
    }
  }

  private drawWrite(
    question: NumberQuestion,
    x: number,
    y: number,
    w: number,
    h: number,
    compact: boolean,
  ): void {
    const topH = Math.floor(h * 0.54);
    if (question.mode === "word") {
      this.drawWord(question.n ?? 0, x, y, w, topH);
    } else {
      this.drawShapes("circle", question.n ?? 0, x, y, w, topH, 34, VGA.magenta);
    }

    const boxW = Math.min(w - 8, compact ? 180 : 220);
    const boxH = Math.max(30, Math.min(44, h - topH - 4));
    const boxX = Math.round(x + (w - boxW) / 2);
    const boxY = Math.round(y + h - boxH);
    const g = this.add.graphics();
    this.boardObjects.push(g);
    wellRect(g, boxX, boxY, boxW, boxH, PAPER, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    this.bufferText = this.text(
      boxX + boxW / 2,
      boxY + boxH / 2,
      this.bufferLabel(),
      boxH >= 38 ? 32 : 24,
      TITLE,
      0.5,
      0.5,
      true,
      "display",
    );
  }

  private bufferLabel(): string {
    const value = this.session.buffer;
    const caret = this.canPlay() ? "|" : "";
    return value.length > 0 ? `${value}${caret}` : `?${caret}`;
  }

  private updateBuffer(): void {
    this.bufferText?.setText(this.bufferLabel());
    this.drawKeyStates();
  }

  /* --------------------------------- answers --------------------------------- */

  private buildOptions(m: BoardMetrics): void {
    const question = this.session.question;
    const options = question.options ?? [];
    const count = Math.max(1, options.length);
    const rows = Math.ceil(count / 2);
    const gap = m.optionGap;
    const optionW = Math.min(m.compact ? 160 : 220, (m.optionsW - gap) / 2);
    const optionH = Math.max(28, Math.min(m.compact ? 58 : 74, (m.optionsH - gap * (rows - 1)) / rows));

    options.forEach((option, index) => {
      const column = index % 2;
      const row = Math.floor(index / 2);
      const gridW = Math.min(2, count) * optionW + (Math.min(2, count) - 1) * gap;
      const gridH = rows * optionH + (rows - 1) * gap;
      const left = Math.round(m.width / 2 - gridW / 2);
      const top = Math.round(m.optionsY + (m.optionsH - gridH) / 2);
      const bx = Math.round(left + column * (optionW + gap));
      const by = Math.round(top + row * (optionH + gap));
      const width = Math.floor(optionW);
      const height = Math.floor(optionH);
      const cx = bx + Math.floor(width / 2);
      const cy = by + Math.floor(height / 2);

      const hit = this.add
        .rectangle(cx, cy, width, height, VGA.black, 0.001)
        .setInteractive({ useHandCursor: true });
      this.boardObjects.push(hit);
      hit.on("pointerdown", () => this.pick(index));
      hit.on("pointerover", () => {
        if (!this.canPlay()) return;
        this.focusIndex = index;
        this.drawOptionStates();
      });

      const face = this.add.graphics();
      this.boardObjects.push(face);

      const showBadge = width >= 52 && height >= 30;
      const badge = this.text(bx + 5, by + 3, String(index + 1), 12, INK_MUTED, 0, 0, true);
      badge.setVisible(showBadge);

      const label = question.type === "group" ? "" : optionLabel(question, option);
      const node = this.text(cx, cy, label, this.optionSize(question, height), INK, 0.5, 0.5, true, "ui", "center");
      node.setWordWrapWidth(Math.max(30, width - 18), true);

      this.optionNodes.push({ hit, face, label: node, badge, left: bx, top: by, width, height });
    });
  }

  private optionSize(question: NumberQuestion, optionH: number): PixelTextSize {
    if (question.type === "spell") return optionH >= 48 ? 14 : 12;
    if (question.type === "money" || question.type === "compare") return optionH >= 40 ? 14 : 12;
    return optionH >= 52 ? 24 : optionH >= 34 ? 16 : 14;
  }

  /** Chunky pixel blocks for the group-count answer options. */
  private drawOptionDots(
    g: Phaser.GameObjects.Graphics,
    left: number,
    top: number,
    width: number,
    height: number,
    count: number,
    color: number,
  ): void {
    const total = Math.max(0, Math.min(30, Math.floor(count)));
    if (total === 0) return;
    const cols = Math.min(6, Math.max(1, Math.ceil(Math.sqrt(total))));
    const rows = Math.ceil(total / cols);
    const cell = Math.max(2, Math.min(8, Math.floor(Math.min((width - 10) / cols, (height - 10) / rows))));
    const dot = Math.max(2, Math.floor(cell * 0.72));
    const startX = Math.round(left + width / 2 - (cols * cell) / 2 + (cell - dot) / 2);
    const startY = Math.round(top + height / 2 - (rows * cell) / 2 + (cell - dot) / 2);
    for (let index = 0; index < total; index += 1) {
      pixelRect(
        g,
        startX + (index % cols) * cell,
        startY + Math.floor(index / cols) * cell,
        dot,
        dot,
        color,
      );
    }
  }

  private buildKeypad(m: BoardMetrics): void {
    const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "back", "0", "ok"];
    const cols = 3;
    const rows = 4;
    const gap = m.optionGap;
    const keyW = Math.min(96, (m.optionsW - gap * (cols - 1)) / cols);
    const keyH = Math.max(20, Math.min(56, (m.optionsH - gap * (rows - 1)) / rows));
    const gridW = cols * keyW + (cols - 1) * gap;
    const gridH = rows * keyH + (rows - 1) * gap;
    const left = m.width / 2 - gridW / 2;
    const top = m.optionsY + (m.optionsH - gridH) / 2;

    keys.forEach((key, index) => {
      const column = index % cols;
      const row = Math.floor(index / cols);
      const bx = Math.round(left + column * (keyW + gap));
      const by = Math.round(top + row * (keyH + gap));
      const width = Math.floor(keyW);
      const height = Math.floor(keyH);
      const cx = bx + Math.floor(width / 2);
      const cy = by + Math.floor(height / 2);

      const hit = this.add
        .rectangle(cx, cy, width, height, VGA.black, 0.001)
        .setInteractive({ useHandCursor: true });
      this.boardObjects.push(hit);
      hit.on("pointerdown", () => this.pressKey(key));
      hit.on("pointerover", () => {
        if (!this.canPlay()) return;
        this.focusIndex = index;
        this.drawKeyStates();
      });

      const face = this.add.graphics();
      this.boardObjects.push(face);

      const label = key === "back" ? "DEL" : key === "ok" ? "Jawab" : key;
      const size: PixelTextSize =
        key === "ok" || key === "back"
          ? height >= 34 ? 14 : 12
          : height >= 48
            ? 24
            : height >= 30
              ? 16
              : 14;
      this.keyNodes.push({
        hit,
        face,
        label: this.text(cx, cy, label, size, INK, 0.5, 0.5, true),
        key,
        left: bx,
        top: by,
        width,
        height,
      });
    });
  }

  private drawOptionStates(): void {
    const question = this.session.question;
    const answered = this.session.answered;
    const playing = this.session.phase === "playing" && !answered;
    const reveal = playing && (this.hintRemaining > 0 || this.session.cheats.reveal);

    this.optionNodes.forEach((node, index) => {
      const g = node.face;
      g.clear();

      let fill: number = CHROME;
      let light: number = CHROME_LIGHT;
      let dark: number = CHROME_DARK;
      let raised = true;
      let ink: number = INK;
      let dim = false;

      if (answered) {
        if (index === question.answerIndex) {
          fill = SUCCESS;
          light = SUCCESS_LIGHT;
          dark = SUCCESS_DEEP;
          ink = VGA.white;
        } else if (answered.value === index && !answered.correct) {
          fill = DANGER;
          light = DANGER_LIGHT;
          dark = DANGER_DEEP;
          raised = false;
          ink = VGA.white;
        } else {
          fill = MIX.silverLight;
          light = CHROME;
          dark = CHROME_DARK;
          raised = false;
          ink = INK_MUTED;
          dim = true;
        }
      }

      bevelRect(g, node.left, node.top, node.width, node.height, {
        fill,
        light,
        dark,
        raised,
        thickness: 2,
      });

      if (question.type === "group") {
        const option = question.options?.[index];
        const count = typeof option === "number" ? option : Number(option ?? 0);
        this.drawOptionDots(g, node.left, node.top, node.width, node.height, count, ink);
      }

      if (reveal && index === question.answerIndex) this.ring(g, node.left, node.top, node.width, node.height, HINT);
      if (playing && index === this.focusIndex) {
        this.ring(g, node.left + 3, node.top + 3, node.width - 6, node.height - 6, TITLE);
      }

      node.label.setColor(hex(ink)).setAlpha(dim ? 0.6 : 1);
      node.badge.setColor(hex(dim ? INK_MUTED : ink === INK ? INK_MUTED : ink)).setAlpha(dim ? 0.6 : 1);
      if (playing) node.hit.setInteractive({ useHandCursor: true });
      else node.hit.disableInteractive();
    });
  }

  private drawKeyStates(): void {
    const answered = this.session.answered !== null || this.session.phase !== "playing";
    const selecting = this.session.question.type === "write" && this.session.phase === "playing" && !answered;

    this.keyNodes.forEach((node, index) => {
      const enabled =
        selecting &&
        (node.key === "back"
          ? this.session.buffer.length > 0
          : node.key === "ok"
            ? this.session.buffer.length > 0
            : true);
      const focused = selecting && index === this.focusIndex;
      const ok = node.key === "ok";
      const g = node.face;
      g.clear();

      if (!enabled) {
        bevelRect(g, node.left, node.top, node.width, node.height, {
          fill: MIX.silverLight,
          light: CHROME,
          dark: CHROME_DARK,
          raised: false,
          thickness: 2,
        });
      } else if (ok) {
        bevelRect(g, node.left, node.top, node.width, node.height, {
          fill: SUCCESS,
          light: SUCCESS_LIGHT,
          dark: SUCCESS_DEEP,
          thickness: 2,
        });
      } else {
        bevelRect(g, node.left, node.top, node.width, node.height, {
          fill: CHROME,
          light: CHROME_LIGHT,
          dark: CHROME_DARK,
          thickness: 2,
        });
      }

      if (focused) {
        this.ring(g, node.left + 3, node.top + 3, node.width - 6, node.height - 6, ok ? VGA.white : TITLE);
      }

      node.label
        .setColor(hex(!enabled ? INK_MUTED : ok ? VGA.white : INK))
        .setAlpha(enabled ? 1 : 0.6);
      if (enabled) node.hit.setInteractive({ useHandCursor: true });
      else node.hit.disableInteractive();
    });
  }

  /** Two-pixel inset ring used for focus and hint states. */
  private ring(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    color: number,
  ): void {
    const t = 2;
    if (w <= t * 2 || h <= t * 2) return;
    pixelRect(g, x, y, w, t, color);
    pixelRect(g, x, y + h - t, w, t, color);
    pixelRect(g, x, y + t, t, h - t * 2, color);
    pixelRect(g, x + w - t, y + t, t, h - t * 2, color);
  }

  private buildFeedback(m: BoardMetrics): void {
    const g = this.add.graphics();
    this.boardObjects.push(g);
    wellRect(g, m.feedbackX, m.feedbackY, m.feedbackW, m.feedbackH, PAPER, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 1,
    });
    this.feedbackText = this.text(
      m.feedbackX + m.feedbackW / 2,
      m.feedbackY + m.feedbackH / 2,
      "",
      12,
      INK_MUTED,
      0.5,
      0.5,
      true,
      "ui",
      "center",
    );
    this.feedbackText.setWordWrapWidth(m.feedbackW - 12, true);
  }

  private renderFeedback(): void {
    const text = this.feedbackText;
    if (!text) return;
    const question = this.session.question;
    const answered = this.session.answered;
    let message: string;
    let color: number = INK_MUTED;

    if (this.session.phase === "over") {
      message = this.session.winner === "win" ? "Level tuntas." : "Permainan selesai.";
    } else if (answered) {
      if (answered.skipped) {
        message = "Soal dilewati (cheat).";
      } else if (answered.correct) {
        message = `Benar! ${answerText(question)}`;
        color = SUCCESS_DEEP;
      } else {
        message = `Belum tepat${answered.protected ? " (nyawa aman)" : ""}. Jawaban: ${answerText(question)}`;
        color = DANGER;
      }
    } else if (this.session.cheats.reveal) {
      message = "Cheat: jawaban disorot.";
      color = HINT_DEEP;
    } else if (this.hintRemaining > 0) {
      message = `Hint: ${question.hint}`;
      color = HINT_DEEP;
    } else if (question.type === "write") {
      message = "Ketik angkanya, lalu tekan Jawab.";
    } else {
      message = "Pilih jawaban yang benar.";
    }
    text.setText(message).setColor(hex(color));
  }

  /* -------------------------------- feedback -------------------------------- */

  private afterAnswer(): void {
    this.drawOptionStates();
    this.drawKeyStates();
    this.updateBuffer();
    this.renderFeedback();
    this.updateHud();
  }

  private pick(index: number): void {
    if (!this.canPlay()) return;
    const outcome = this.session.answer(index);
    if (!outcome.accepted) return;
    this.focusIndex = index;
    this.afterAnswer();
  }

  private pressKey(key: string): void {
    if (!this.canPlay()) return;
    if (key === "back") {
      if (this.session.backspace()) this.updateBuffer();
      return;
    }
    if (key === "ok") {
      if (this.session.buffer.length > 0) this.submitWrite();
      return;
    }
    if (this.session.typeDigit(key)) this.updateBuffer();
  }

  private submitWrite(): void {
    const outcome = this.session.submitWrite();
    if (!outcome.accepted) return;
    this.afterAnswer();
  }

  private activate(): void {
    if (this.isFrozen()) return;
    if (this.session.over) {
      this.resultShown = false;
      this.resultDelay = 0;
      this.showResult();
      return;
    }
    if (!this.canPlay()) return;
    if (this.session.question.type === "write") {
      if (this.session.buffer.length > 0) this.submitWrite();
      else {
        const node = this.keyNodes[this.focusIndex];
        if (node) this.pressKey(node.key);
      }
      return;
    }
    this.pick(this.focusIndex);
  }

  private driveAuto(delta: number): void {
    if (!this.session.cheats.auto || !this.canPlay()) {
      this.autoRemaining = AUTO_MS;
      return;
    }
    this.autoRemaining -= delta;
    if (this.autoRemaining > 0) return;
    this.autoRemaining = AUTO_MS;
    this.session.cheatSolve();
    this.afterAnswer();
  }

  private moveFocus(direction: number): void {
    if (!this.canPlay()) return;
    const size = this.session.question.type === "write" ? this.keyNodes.length : this.optionNodes.length;
    if (size === 0) return;
    this.focusIndex = (this.focusIndex + direction + size) % size;
    this.drawOptionStates();
    this.drawKeyStates();
  }

  /* ---------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip(
      "level",
      session.levelIndex > CAMPAIGN_LEVELS ? `E${session.levelIndex - CAMPAIGN_LEVELS}` : `${session.levelIndex}/${CAMPAIGN_LEVELS}`,
    );
    this.shell.setChip("question", `${Math.min(session.qi + 1, QUESTIONS)}/${QUESTIONS}`);
    this.shell.setChip("score", String(session.score));
    this.shell.setChip("lives", String(session.lives));
    this.shell.setChip("best", session.best > 0 ? `Lv ${session.best}` : "\u2014");
    this.shell.setChip("status", this.statusLabel());
  }

  private statusLabel(): string {
    const session = this.session;
    if (session.over) return session.winner === "win" ? "Tuntas" : "Selesai";
    if (session.answered) {
      if (session.answered.skipped) return "Dilewati";
      return session.answered.correct ? "Benar" : "Salah";
    }
    if (session.cheats.reveal) return "Cheat";
    if (this.hintRemaining > 0) return "Hint";
    return "Jawab";
  }

  /* --------------------------------- input ---------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
  }

  private pollPad(): void {
    const left = this.shell.consumePress(0, "left");
    const right = this.shell.consumePress(0, "right");
    const up = this.shell.consumePress(0, "up");
    const down = this.shell.consumePress(0, "down");
    const ok = this.shell.consumePress(0, "ok");
    const hint = this.shell.consumePress(0, "hint");
    const skip = this.shell.consumePress(0, "skip");

    if (hint) this.hint();
    if (skip && this.canPlay()) this.skipCheat();
    if (this.isFrozen()) return;
    if (left || up) this.moveFocus(-1);
    if (right || down) this.moveFocus(1);
    if (ok) this.activate();
  }

  private handleKey(event: KeyboardEvent): void {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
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
    if (event.code === "Enter") {
      if (this.shell.isDialogOpen("help")) {
        this.shell.hideDialog("help");
        event.preventDefault();
        return;
      }
      if (this.shell.isDialogOpen("cheats")) {
        this.shell.hideDialog("cheats");
        event.preventDefault();
        return;
      }
      if (this.shell.isDialogOpen() || this.isFrozen()) return;
      this.activate();
      event.preventDefault();
      return;
    }

    if (target instanceof HTMLElement && target.tagName === "BUTTON") return;
    if (this.isFrozen()) return;

    const write = this.session.question.type === "write";
    if (write) {
      if (/^[0-9]$/.test(event.key)) {
        if (this.session.typeDigit(event.key)) this.updateBuffer();
        event.preventDefault();
        return;
      }
      if (event.code === "Backspace" || event.code === "Delete") {
        if (this.session.backspace()) this.updateBuffer();
        event.preventDefault();
        return;
      }
    } else if (/^[1-4]$/.test(event.key)) {
      const index = Number(event.key) - 1;
      if (index < (this.session.question.options?.length ?? 0)) {
        this.pick(index);
        event.preventDefault();
      }
      return;
    }

    if (event.code === "ArrowLeft" || event.code === "ArrowUp") {
      this.moveFocus(-1);
      event.preventDefault();
    } else if (event.code === "ArrowRight" || event.code === "ArrowDown") {
      this.moveFocus(1);
      event.preventDefault();
    } else if (event.code === "Space") {
      this.activate();
      event.preventDefault();
    }
  }

  private toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    this.shell.hideDialog("cheats");
    this.markHelpSeen();
    this.hooks.onHelp();
  }

  private toggleCheats(): void {
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    this.shell.hideDialog("help");
    this.hooks.onCheats();
  }

  /* --------------------------------- result --------------------------------- */

  private showResult(): void {
    if (this.resultShown) return;
    this.resultShown = true;
    const session = this.session;
    const win = session.winner === "win";
    const level = session.levelIndex;
    const endless = level > CAMPAIGN_LEVELS;
    const title = win ? (endless ? `Endless ${level - CAMPAIGN_LEVELS} clear!` : `Level ${level} clear!`) : "Game over";
    const best = session.cheated
      ? "Cheat digunakan - rekor tidak dicatat."
      : `Rekor terbaik: level ${session.best}.`;
    const body = `${session.reason} Skor ${session.score}/${QUESTIONS}, nyawa ${session.lives}. ${best}`;

    this.shell.showDialog("result", {
      title,
      body,
      actions: win
        ? [
            {
              label: level === CAMPAIGN_LEVELS ? "Masuk Endless (101)" : `Lanjut ke Level ${level + 1}`,
              variant: "primary",
              onClick: () => this.nextLevel(),
            },
            { label: "Ulangi Level", onClick: () => this.restartLevel() },
          ]
        : [
            { label: "Coba Lagi", variant: "primary", onClick: () => this.restartLevel() },
            { label: "Cara Bermain", onClick: () => this.hooks.onHelp() },
          ],
    });
  }
}

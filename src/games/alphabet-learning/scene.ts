/*
 * Phaser view for Alphabet Learning. All rules and campaign state live in
 * logic.ts/session.ts; this file draws the OS 9x lesson window - an ivory
 * flashcard, a sunken word well, beveled answer keys, pixel progress blocks
 * and the letter tracing pad - and turns pointer, keyboard and touch-pad
 * input into answers.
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
  type PixelTextSize,
} from "../../engine/pixel";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import {
  type Point,
  type Question,
  STROKES,
  WRITE_PASS,
  coverageRatio,
  letterAt,
  letterIndex,
  markCovered,
  samplePath,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { AlphabetLearningSession, type AnswerOutcome, type LastAnswer } from "./session";

const C = cartridge("alphabet-learning");

/* OS 9x chrome: teal desktop, silver window, navy title, paper wells. */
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
  accent: C.accent,
  hint: C.reward,
  ok: VGA.green,
  okLight: VGA.lime,
  okDeep: MIX.deepGreen,
  bad: VGA.maroon,
  badLight: C.danger,
  badDeep: MIX.deepMaroon,
  warn: VGA.olive,
  silverLight: MIX.silverLight,
} as const;

const TITLE_H = 22;
const TRACE_SEGMENTS = 20;
const DESKTOP_KEY = "alphabet-learning-desktop";

const HINT_MS = 1600;
const AUTO_MS = 900;
const RESULT_DELAY_MS = 650;

/** Friendly eyebrow labels per question type; a word's category wins. */
const TYPE_LABEL: Record<string, string> = {
  match: "MATCH",
  case: "LOWER CASE",
  case2: "CAPITAL",
  next: "NEXT",
  prev: "BEFORE",
  gap: "MISSING",
  name: "LETTER NAME",
  word: "WORD",
  wordpick: "PICK WORD",
  vowel: "SORT",
  write: "TRACE",
};

/** 12x10 title icon: a yellow "A" on a white-framed navy tile. */
const TITLE_ICON = [
  "WWWWWWWWWWWW",
  "WNNNNNNNNNNW",
  "WNNYYYNNNNNW",
  "WNNYNNNYNNNW",
  "WNNYYYYYNNNW",
  "WNNYNNNYNNNW",
  "WNNYNNNYNNNW",
  "WNNNNNNNNNNW",
  "WNNNNNNNNNNW",
  "WWWWWWWWWWWW",
] as const;

interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface BoardMetrics {
  width: number;
  height: number;
  compact: boolean;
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
  progressY: number;
  progressH: number;
  optionLeft: number;
  optionTop: number;
  optionW: number;
  optionH: number;
  optionGap: number;
  feedbackX: number;
  feedbackY: number;
  feedbackW: number;
  feedbackH: number;
  traceX: number;
  traceY: number;
  traceW: number;
  traceH: number;
  traceClearX: number;
  traceClearY: number;
  traceClearW: number;
  traceClearH: number;
  traceBarX: number;
  traceBarY: number;
  traceBarW: number;
  traceBarH: number;
}

interface OptionNode {
  /** Invisible interactive rectangle; the key face is drawn in the faces layer. */
  hit: Phaser.GameObjects.Rectangle;
  label: Phaser.GameObjects.Text;
  hotkey: Phaser.GameObjects.Text;
  box: Box;
}

interface KeyState {
  fill: number;
  light: number;
  dark: number;
  raised: boolean;
  label: number;
  hotkey: number;
  hint: boolean;
  cursor: boolean;
  mark: "check" | "cross" | null;
}

interface TraceState {
  samples: Point[];
  covered: boolean[];
  ink: Phaser.GameObjects.Graphics;
  bar: Phaser.GameObjects.Graphics;
  pct: Phaser.GameObjects.Text;
  barX: number;
  barY: number;
  barW: number;
  barH: number;
  drawing: boolean;
  last: Point | null;
  passed: boolean;
  ratio: number;
}

export interface AlphabetLearningSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

/** Phaser view for Alphabet Learning; rules and campaign state live elsewhere. */
export class AlphabetLearningScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: AlphabetLearningSceneHooks;
  private readonly session: AlphabetLearningSession;

  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private chrome: Phaser.GameObjects.Graphics | null = null;
  private faces: Phaser.GameObjects.Graphics | null = null;
  private titleText: Phaser.GameObjects.Text | null = null;
  private titleMeta: Phaser.GameObjects.Text | null = null;

  /** Per-question objects; destroyed and rebuilt on every board refresh. */
  private boardObjects: Phaser.GameObjects.GameObject[] = [];
  private optionNodes: OptionNode[] = [];
  private trace: TraceState | null = null;
  private displayText: Phaser.GameObjects.Text | null = null;
  private displayScale = 1;
  private feedbackText: Phaser.GameObjects.Text | null = null;
  private metrics: BoardMetrics | null = null;

  private cursor = 0;
  private hintRemaining = 0;
  private autoRemaining = AUTO_MS;
  private resultDelay = 0;
  private resultShown = false;
  private padsVisible = false;

  constructor(shell: GameShell, hooks: AlphabetLearningSceneHooks) {
    super("alphabet-learning");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new AlphabetLearningSession();
  }

  create(): void {
    this.cameras.main.setBackgroundColor(COL.desktop);
    this.padsVisible = window.matchMedia?.("(pointer: coarse)").matches ?? false;

    this.desktop = this.add
      .tileSprite(
        0,
        0,
        10,
        10,
        patternTexture(this, DESKTOP_KEY, COL.desktop, COL.desktopDeep, DITHER.check50, 2),
      )
      .setOrigin(0, 0);
    this.chrome = this.add.graphics();
    this.faces = this.add.graphics();

    this.titleText = this.add
      .text(0, 0, "ALPHABET.EXE", pixelTextStyle(12, hex(COL.titleInk), { bold: true }))
      .setOrigin(0, 0.5);
    this.titleMeta = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.titleInk)))
      .setOrigin(1, 0.5);

    this.buildBoard(true);
    this.bindInput();
    this.scale.on("resize", this.handleResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.handleResize, this);
      this.input.off("pointermove", this.traceMove, this);
      this.input.off("pointerup", this.traceUp, this);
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
        this.renderFeedback();
      }
    }

    if (this.isFrozen()) return;

    if (this.session.tick(step)) {
      this.buildBoard(true);
      this.updateHud();
      return;
    }

    if (this.session.phase === "cleared" && !this.resultShown) {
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
    for (const control of ["left", "right", "up", "down", "ok", "hint", "skip"]) {
      this.shell.consumePress(0, control);
    }
    this.scene.resume();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.session.restart();
    this.resultShown = false;
    this.resultDelay = 0;
    this.buildBoard(true);
    this.updateHud();
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.session.newGame();
    this.resultShown = false;
    this.resultDelay = 0;
    this.buildBoard(true);
    this.updateHud();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.session.next();
    this.resultShown = false;
    this.resultDelay = 0;
    this.buildBoard(true);
    this.updateHud();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.shell.hideDialog("result");
    this.session.cheatJump(Math.max(1, Math.floor(Number(index) || 1)));
    this.resultShown = false;
    this.resultDelay = 0;
    this.buildBoard(true);
    this.updateHud();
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

  markHelpSeen(): void {
    this.session.markHelpSeen();
  }

  shouldShowHelp(): boolean {
    return !this.session.seenHelp;
  }

  hint(): void {
    if (!this.canPlay()) return;
    this.hintRemaining = HINT_MS;
    this.drawOptionStates();
    this.renderFeedback();
    if (this.session.question.type === "write") {
      this.say(letterAt(letterIndex(this.session.question.target)).name);
    }
  }

  isRevealOn(): boolean {
    return this.session.cheats.reveal;
  }

  isAutoOn(): boolean {
    return this.session.cheats.auto;
  }

  isSoundOn(): boolean {
    return this.session.cheats.sound;
  }

  toggleReveal(): void {
    this.session.toggleCheat("reveal");
    this.drawOptionStates();
    this.renderFeedback();
  }

  toggleAuto(): void {
    this.session.toggleCheat("auto");
    this.autoRemaining = AUTO_MS;
  }

  toggleSound(): void {
    const on = this.session.toggleCheat("sound");
    if (!on && typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
  }

  skipCheat(): void {
    if (!this.session.skip()) return;
    this.hintRemaining = 0;
    this.drawOptionStates();
    this.renderFeedback();
    this.updateHud();
  }

  learnCheat(): void {
    if (!this.session.cheatLearn(5)) return;
    this.drawOptionStates();
    this.renderFeedback();
    this.updateHud();
    if (this.session.phase === "cleared") this.resultDelay = RESULT_DELAY_MS;
  }

  winCheat(): void {
    if (!this.session.cheatWin()) return;
    this.drawOptionStates();
    this.renderFeedback();
    this.updateHud();
    this.resultDelay = RESULT_DELAY_MS;
  }

  clearCheats(): void {
    this.session.clearCheats();
    this.drawOptionStates();
    this.renderFeedback();
  }

  /* -------------------------------- lifecycle -------------------------------- */

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen();
  }

  private canPlay(): boolean {
    return this.session.phase === "playing" && !this.isFrozen();
  }

  private readonly handleResize = (): void => {
    this.buildBoard(false);
  };

  /* -------------------------------- rendering -------------------------------- */

  private measure(): BoardMetrics {
    const width = this.scale.width;
    const height = this.scale.height;
    const margin = Math.max(8, Math.min(16, Math.round(width * 0.02)));
    // The shared touch pad sits below the stage on coarse pointers.
    const padBand = this.padsVisible ? Math.min(150, Math.max(92, height * 0.18)) : 8;
    const availH = Math.max(220, height - padBand - margin * 2);
    const winW = Math.max(220, Math.min(width - margin * 2, 720));
    const winH = Math.min(availH, 640);
    const winX = Math.round((width - winW) / 2);
    const winY = Math.round(margin + (availH - winH) / 2);

    const titleX = winX + 4;
    const titleY = winY + 4;
    const titleW = winW - 8;

    const innerX = winX + 8;
    const innerY = titleY + TITLE_H + 8;
    const innerW = winW - 16;
    const innerH = winY + winH - 8 - innerY;

    const compact = innerH < 340;
    const gap = compact ? 6 : 10;

    const cardX = innerX;
    const cardY = innerY;
    const cardW = innerW;
    const cardH = Math.max(60, Math.min(compact ? 92 : 132, Math.round(innerH * 0.32)));

    const progressH = 10;
    const progressY = cardY + cardH + (compact ? 3 : 5);

    const feedbackX = innerX;
    const feedbackH = compact ? 16 : 20;
    const feedbackY = innerY + innerH - feedbackH;
    const feedbackW = innerW;

    const optionsTop = progressY + progressH + (compact ? 3 : 5);
    const optionsBottom = feedbackY - gap;
    const gridH = Math.max(56, optionsBottom - optionsTop);
    const optionGap = gap;
    const optionW = Math.min(compact ? 150 : 200, Math.floor((innerW - optionGap) / 2));
    const optionH = Math.max(30, Math.min(compact ? 54 : 72, Math.floor((gridH - optionGap) / 2)));
    const gridW = optionW * 2 + optionGap;
    const optionLeft = Math.round((width - gridW) / 2);
    const optionTop = optionsTop + Math.max(0, Math.floor((gridH - (optionH * 2 + optionGap)) / 2));

    // Tracing pad plus its footer (Clear key, percentage, segmented meter).
    const footerH = 40;
    const traceSpace = optionsBottom - optionsTop - footerH;
    const traceH = Math.max(40, Math.min(Math.max(40, traceSpace), Math.round(innerW * 1.22)));
    const traceW = Math.min(Math.floor(traceH * (100 / 145)), innerW - 16);
    const traceX = Math.round((width - traceW) / 2);
    const traceY = optionsTop + Math.max(0, Math.floor((optionsBottom - optionsTop - footerH - traceH) / 2));

    const traceClearH = 20;
    const traceClearW = Math.min(64, Math.max(44, traceW - 44));
    const traceClearX = traceX;
    const traceClearY = traceY + traceH + 8;
    const traceBarX = traceX;
    const traceBarY = traceClearY + traceClearH + 2;
    const traceBarW = traceW;
    const traceBarH = 10;

    return {
      width,
      height,
      compact,
      winX,
      winY,
      winW,
      winH,
      titleX,
      titleY,
      titleW,
      cardX,
      cardY,
      cardW,
      cardH,
      progressY,
      progressH,
      optionLeft,
      optionTop,
      optionW,
      optionH,
      optionGap,
      feedbackX,
      feedbackY,
      feedbackW,
      feedbackH,
      traceX,
      traceY,
      traceW,
      traceH,
      traceClearX,
      traceClearY,
      traceClearW,
      traceClearH,
      traceBarX,
      traceBarY,
      traceBarW,
      traceBarH,
    };
  }

  private buildBoard(resetCursor: boolean): void {
    this.clearBoard();
    if (resetCursor) this.cursor = 0;
    this.hintRemaining = 0;
    const metrics = this.measure();
    this.metrics = metrics;

    this.drawChrome(metrics);
    this.layoutTitle(metrics);
    this.drawCard(metrics);
    if (this.session.question.type === "write") this.buildTrace(metrics);
    else this.buildOptions(metrics);

    this.feedbackText = this.add
      .text(
        metrics.feedbackX + 22,
        metrics.feedbackY + Math.floor(metrics.feedbackH / 2),
        "",
        pixelTextStyle(12, hex(COL.muted), { bold: true }),
      )
      .setOrigin(0, 0.5);
    this.feedbackText.setWordWrapWidth(Math.max(60, metrics.feedbackW - 30), true);
    this.boardObjects.push(this.feedbackText);

    this.drawOptionStates();
    this.renderFeedback();

    if (resetCursor) {
      const question = this.session.question;
      if (question.type === "word" || question.type === "name") this.say(question.display);
    }
  }

  private clearBoard(): void {
    for (const object of this.boardObjects) {
      this.tweens.killTweensOf(object);
      object.destroy();
    }
    this.boardObjects = [];
    this.optionNodes = [];
    this.trace = null;
    this.displayText = null;
    this.displayScale = 1;
    this.feedbackText = null;
  }

  private layoutTitle(m: BoardMetrics): void {
    this.titleText?.setPosition(m.titleX + 20, m.titleY + Math.floor(TITLE_H / 2));
    this.titleMeta?.setPosition(m.titleX + m.titleW - 6, m.titleY + Math.floor(TITLE_H / 2));
  }

  private drawChrome(m: BoardMetrics): void {
    const g = this.chrome;
    if (!g) return;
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

    // Navy title bar with the stamped mark and a groove underneath.
    pixelRect(g, m.titleX, m.titleY, m.titleW, TITLE_H, COL.title);
    pixelRect(g, m.titleX, m.titleY + TITLE_H - 1, m.titleW, 1, COL.titleDeep);
    pixelRect(g, m.titleX, m.titleY + TITLE_H, m.titleW, 1, COL.frameDark);
    pixelRect(g, m.titleX, m.titleY + TITLE_H + 1, m.titleW, 1, COL.frameLight);
    stampSprite(
      g,
      TITLE_ICON,
      { W: VGA.white, N: COL.title, Y: COL.hint },
      m.titleX + 10,
      m.titleY + Math.floor(TITLE_H / 2),
      1,
    );

    // Flashcard: dithered ivory face under a raised bevel.
    ditherFill(g, m.cardX, m.cardY, m.cardW, m.cardH, VGA.white, MIX.silverLight, DITHER.check25, 4);
    bevelRect(g, m.cardX, m.cardY, m.cardW, m.cardH, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    pixelRect(g, m.cardX + 10, m.cardY + 11, 6, 6, COL.title);
    pixelRect(g, m.cardX + 11, m.cardY + 12, 4, 4, C.accent);

    const well = this.cardWell(m);
    if (this.isWordCard() && well.height >= 24) {
      wellRect(g, well.left, well.top, well.width, well.height, COL.paper, {
        light: COL.frameLight,
        dark: COL.frameDark,
        thickness: 2,
      });
    }

    // Feedback strip: a sunken status well.
    wellRect(g, m.feedbackX, m.feedbackY, m.feedbackW, m.feedbackH, COL.paper, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });

    if (this.session.question.type !== "write") return;

    // Tracing paper well with a dotted baseline.
    wellRect(g, m.traceX - 4, m.traceY - 4, m.traceW + 8, m.traceH + 8, COL.paper, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    const baseY = Math.round(m.traceY + (130 / 145) * m.traceH);
    for (let x = m.traceX; x < m.traceX + m.traceW; x += 6) {
      pixelRect(g, x, baseY, 3, 1, COL.silverLight);
    }

    // Segmented progress track and the Clear key.
    wellRect(g, m.traceBarX, m.traceBarY, m.traceBarW, m.traceBarH, COL.paper, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 1,
    });
    bevelRect(g, m.traceClearX, m.traceClearY, m.traceClearW, m.traceClearH, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
  }

  private isWordCard(): boolean {
    return this.session.question.type === "word" || this.session.question.type === "name";
  }

  private cardWell(m: BoardMetrics): Box {
    return {
      left: m.cardX + 14,
      top: m.cardY + 24,
      width: m.cardW - 28,
      height: m.cardH - 50,
    };
  }

  private drawCard(m: BoardMetrics): void {
    const question = this.session.question;
    const centerX = m.cardX + Math.floor(m.cardW / 2);

    const tag = (question.tag ?? TYPE_LABEL[question.type] ?? question.type).toUpperCase();
    this.boardObjects.push(
      this.add
        .text(m.cardX + 20, m.cardY + 8, tag, pixelTextStyle(12, hex(COL.muted), { bold: true }))
        .setOrigin(0, 0),
    );

    const well = this.cardWell(m);
    const showWell = this.isWordCard() && well.height >= 24;
    const style = this.displayStyle(question, m);
    const cy = showWell
      ? well.top + Math.floor(well.height / 2)
      : m.cardY + Math.floor(m.cardH / 2);
    this.displayScale = style.scale;
    this.displayText = this.add
      .text(centerX, cy, question.display, pixelTextStyle(style.size, hex(COL.ink), { family: "display" }))
      .setOrigin(0.5)
      .setScale(style.scale);
    this.boardObjects.push(this.displayText);

    if (m.cardH >= 84) {
      const prompt = this.add
        .text(centerX, m.cardY + m.cardH - 8, question.prompt, pixelTextStyle(12, hex(COL.muted)))
        .setOrigin(0.5, 1);
      prompt.setWordWrapWidth(m.cardW - 24, true);
      this.boardObjects.push(prompt);
    }
  }

  private displayStyle(question: Question, m: BoardMetrics): { size: PixelTextSize; scale: number } {
    const length = question.display.length;
    if (length <= 2) return { size: 32, scale: m.cardH >= 104 ? 2 : 1 };
    if (length <= 4) return { size: m.cardH >= 76 ? 32 : 24, scale: 1 };
    if (length <= 8) return { size: 24, scale: 1 };
    return { size: length <= 12 ? 24 : 16, scale: 1 };
  }

  private optionBox(m: BoardMetrics, index: number): Box {
    const column = index % 2;
    const row = Math.floor(index / 2);
    return {
      left: m.optionLeft + column * (m.optionW + m.optionGap),
      top: m.optionTop + row * (m.optionH + m.optionGap),
      width: m.optionW,
      height: m.optionH,
    };
  }

  private buildOptions(m: BoardMetrics): void {
    const question = this.session.question;

    question.options.forEach((option, index) => {
      const box = this.optionBox(m, index);
      const cx = box.left + Math.floor(box.width / 2);
      const cy = box.top + Math.floor(box.height / 2);

      const hit = this.add
        .rectangle(cx, cy, box.width, box.height, 0xffffff, 0.001)
        .setInteractive({ useHandCursor: true });
      hit.on("pointerdown", () => this.pick(index));
      hit.on("pointerover", () => {
        if (!this.canPlay()) return;
        this.cursor = index;
        this.drawOptionStates();
      });

      const single = option.length <= 2;
      const label = this.add
        .text(
          cx,
          cy + (single ? 1 : 0),
          option,
          single
            ? pixelTextStyle(m.optionH >= 40 ? 24 : 16, hex(COL.ink), { family: "display" })
            : pixelTextStyle(this.optionTextSize(option, m), hex(COL.ink), { bold: true }),
        )
        .setOrigin(0.5);
      label.setWordWrapWidth(Math.max(40, box.width - 16), true);

      const hotkey = this.add
        .text(box.left + 5, box.top + 3, String(index + 1), pixelTextStyle(12, hex(COL.muted), { bold: true }))
        .setOrigin(0, 0);

      this.optionNodes.push({ hit, label, hotkey, box });
      this.boardObjects.push(hit, label, hotkey);
    });
  }

  private optionTextSize(option: string, m: BoardMetrics): PixelTextSize {
    if (m.optionH < 36) return 12;
    if (option.length > 12) return 12;
    if (option.length > 8) return 14;
    return 16;
  }

  private lastAnswer(): LastAnswer | null {
    const last = this.session.last;
    return last && last.seq === this.session.seq ? last : null;
  }

  private optionState(index: number): KeyState {
    const question = this.session.question;
    const last = this.lastAnswer();
    const playing = this.session.phase === "playing";
    const hinted = playing && (this.hintRemaining > 0 || this.session.cheats.reveal);
    const answered = last !== null && !last.skip;

    const state: KeyState = {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      raised: true,
      label: COL.ink,
      hotkey: COL.muted,
      hint: false,
      cursor: false,
      mark: null,
    };

    if (answered && last) {
      if (index === last.index) {
        if (last.good) {
          Object.assign(state, {
            fill: COL.ok,
            light: COL.okLight,
            dark: COL.okDeep,
            label: VGA.white,
            hotkey: VGA.white,
            mark: "check" as const,
          });
        } else {
          Object.assign(state, {
            fill: COL.bad,
            light: COL.badLight,
            dark: COL.badDeep,
            label: VGA.white,
            hotkey: VGA.white,
            mark: "cross" as const,
          });
        }
      } else if (last.good && index === question.answerIndex) {
        Object.assign(state, {
          fill: COL.ok,
          light: COL.okLight,
          dark: COL.okDeep,
          label: VGA.white,
          hotkey: VGA.white,
          mark: "check" as const,
        });
      } else if (!playing) {
        Object.assign(state, {
          fill: COL.silverLight,
          light: COL.frame,
          dark: COL.frameDark,
          raised: false,
          label: COL.muted,
          hotkey: COL.muted,
        });
      }
    } else if (!playing) {
      Object.assign(state, {
        fill: COL.silverLight,
        light: COL.frame,
        dark: COL.frameDark,
        raised: false,
        label: COL.muted,
        hotkey: COL.muted,
      });
    }

    if (hinted && index === question.answerIndex && !answered) state.hint = true;
    if (playing && index === this.cursor && this.optionNodes.length > 1) state.cursor = true;
    return state;
  }

  private drawOptionStates(): void {
    const enabled = this.session.phase === "playing";
    this.optionNodes.forEach((node, index) => {
      const state = this.optionState(index);
      node.label.setColor(hex(state.label));
      node.hotkey.setColor(hex(state.hotkey));
      if (enabled) node.hit.setInteractive({ useHandCursor: true });
      else node.hit.disableInteractive();
    });
    this.redrawFaces();
  }

  private redrawFaces(): void {
    const g = this.faces;
    if (!g) return;
    g.clear();
    const m = this.metrics;
    if (!m) return;
    this.drawProgressBlocks(g, m);
    this.drawOptionKeys(g);
    this.drawFeedbackIcon(g, m);
  }

  private drawProgressBlocks(g: Phaser.GameObjects.Graphics, m: BoardMetrics): void {
    const target = Math.max(1, this.session.target);
    const done = Math.max(0, Math.min(target, this.session.correct));
    const count = Math.min(target, 24);
    const gap = 2;
    const block = Math.max(3, Math.min(8, Math.floor((m.cardW - 40 - (count - 1) * gap) / count)));
    const totalW = count * block + (count - 1) * gap;
    let x = Math.round(m.width / 2 - totalW / 2);
    const y = m.progressY + Math.floor((m.progressH - block) / 2);
    const shownDone = Math.round((done / target) * count);

    for (let index = 0; index < count; index += 1) {
      if (index < shownDone) {
        pixelRect(g, x, y, block, block, COL.ok);
        pixelRect(g, x, y, block, 1, COL.okLight);
      } else if (index === shownDone && done < target) {
        pixelRect(g, x, y, block, block, COL.hint);
        pixelRect(g, x, y, block, 1, VGA.yellow);
      } else {
        pixelRect(g, x, y, block, block, COL.frameDark);
        pixelRect(g, x + 1, y + 1, block - 2, block - 2, COL.silverLight);
      }
      x += block + gap;
    }
  }

  private drawOptionKeys(g: Phaser.GameObjects.Graphics): void {
    this.optionNodes.forEach((node, index) => {
      const state = this.optionState(index);
      const { left, top, width, height } = node.box;
      bevelRect(g, left, top, width, height, {
        fill: state.fill,
        light: state.light,
        dark: state.dark,
        raised: state.raised,
        thickness: 2,
      });

      if (state.hint) {
        const t = 2;
        pixelRect(g, left + 4, top + 4, width - 8, t, COL.hint);
        pixelRect(g, left + 4, top + height - 6, width - 8, t, COL.hint);
        pixelRect(g, left + 4, top + 4, t, height - 8, COL.hint);
        pixelRect(g, left + width - 6, top + 4, t, height - 8, COL.hint);
      }

      if (state.cursor) {
        const filled = state.mark !== null || state.hint;
        this.drawBrackets(g, node.box, filled ? VGA.yellow : COL.title);
      }

      if (state.mark === "check") this.drawMark(g, node.box, "check");
      else if (state.mark === "cross") this.drawMark(g, node.box, "cross");
    });
  }

  private drawBrackets(g: Phaser.GameObjects.Graphics, box: Box, color: number): void {
    const t = 2;
    const len = Math.max(6, Math.min(10, Math.floor(Math.min(box.width, box.height) * 0.22)));
    const x0 = box.left + 3;
    const y0 = box.top + 3;
    const x1 = box.left + box.width - 3;
    const y1 = box.top + box.height - 3;
    pixelRect(g, x0, y0, len, t, color);
    pixelRect(g, x0, y0, t, len, color);
    pixelRect(g, x1 - len, y0, len, t, color);
    pixelRect(g, x1 - t, y0, t, len, color);
    pixelRect(g, x0, y1 - t, len, t, color);
    pixelRect(g, x0, y1 - len, t, len, color);
    pixelRect(g, x1 - len, y1 - t, len, t, color);
    pixelRect(g, x1 - t, y1 - len, t, len, color);
  }

  private drawMark(g: Phaser.GameObjects.Graphics, box: Box, mark: "check" | "cross"): void {
    const x = box.left + box.width - 12;
    const y = box.top + 5;
    if (mark === "check") {
      pixelLine(g, x, y + 3, x + 2, y + 5, VGA.white, 2);
      pixelLine(g, x + 2, y + 5, x + 7, y, VGA.white, 2);
    } else {
      pixelLine(g, x, y, x + 6, y + 6, VGA.white, 2);
      pixelLine(g, x + 6, y, x, y + 6, VGA.white, 2);
    }
  }

  private drawFeedbackIcon(g: Phaser.GameObjects.Graphics, m: BoardMetrics): void {
    const last = this.lastAnswer();
    let tone: number = COL.title;
    let kind: "info" | "check" | "cross" | "hint" = "info";
    if (last) {
      if (last.skip) {
        tone = COL.muted;
        kind = "hint";
      } else if (last.good) {
        tone = COL.ok;
        kind = "check";
      } else {
        tone = COL.bad;
        kind = "cross";
      }
    } else if (this.session.cheats.reveal || this.hintRemaining > 0) {
      tone = COL.warn;
      kind = "hint";
    }

    const x = m.feedbackX + 8;
    const y = m.feedbackY + Math.floor((m.feedbackH - 10) / 2);
    pixelRect(g, x, y, 10, 10, tone);

    if (kind === "check") {
      pixelLine(g, x + 2, y + 5, x + 4, y + 7, VGA.white, 2);
      pixelLine(g, x + 4, y + 7, x + 8, y + 2, VGA.white, 2);
    } else if (kind === "cross") {
      pixelLine(g, x + 2, y + 2, x + 7, y + 7, VGA.white, 2);
      pixelLine(g, x + 7, y + 2, x + 2, y + 7, VGA.white, 2);
    } else {
      pixelRect(g, x + 4, y + 2, 2, 4, VGA.white);
      pixelRect(g, x + 4, y + 7, 2, 2, VGA.white);
    }
  }

  private renderFeedback(): void {
    const text = this.feedbackText;
    if (!text) return;
    const question = this.session.question;
    const last = this.lastAnswer();
    let message = "";
    let color: number = COL.muted;

    if (last) {
      if (last.skip) {
        message = "Skipped";
      } else if (last.good) {
        message = `Yes - ${question.target} (${letterAt(letterIndex(question.target)).name})`;
        color = COL.ok;
      } else {
        message = "Not quite - try again";
        color = COL.bad;
      }
    } else if (this.session.cheats.reveal) {
      message = "Cheat on: the answer is highlighted.";
      color = COL.warn;
    } else if (this.hintRemaining > 0) {
      message = "Hint: the answer is highlighted.";
      color = COL.warn;
    } else if (question.type === "write") {
      message = "Trace the letter - 70% is enough.";
    } else {
      message = "Pick the answer (keys 1-4).";
    }

    text.setText(message).setColor(hex(color));
    this.redrawFaces();
  }

  private buildTrace(m: BoardMetrics): void {
    const question = this.session.question;
    const guide = this.add.graphics();
    const ink = this.add.graphics();
    const samples: Point[] = [];
    const paths = STROKES[question.target] ?? STROKES.A ?? [];
    const dot = Math.max(3, Math.round(m.traceW * 0.05));

    for (const d of paths) {
      const points = samplePath(d, 3).map((point) => ({
        x: m.traceX + (point.x / 100) * m.traceW,
        y: m.traceY + (point.y / 145) * m.traceH,
      }));
      samples.push(...points);
      // Dotted tracing guide: square beads, no antialiased curves.
      for (const point of points) {
        pixelRect(
          guide,
          Math.round(point.x) - Math.floor(dot / 2),
          Math.round(point.y) - Math.floor(dot / 2),
          dot,
          dot,
          VGA.silver,
        );
      }
    }

    const hit = this.add
      .rectangle(m.traceX + m.traceW / 2, m.traceY + m.traceH / 2, m.traceW, m.traceH, 0xffffff, 0.001)
      .setInteractive({ useHandCursor: true });
    hit.on("pointerdown", (pointer: Phaser.Input.Pointer) => this.traceDown(pointer));

    const bar = this.add.graphics();
    const pct = this.add
      .text(m.traceBarX + m.traceBarW, m.traceBarY - 6, "0%", pixelTextStyle(12, hex(COL.muted), { bold: true }))
      .setOrigin(1, 1);

    const clearHit = this.add
      .rectangle(
        m.traceClearX + Math.floor(m.traceClearW / 2),
        m.traceClearY + Math.floor(m.traceClearH / 2),
        m.traceClearW,
        m.traceClearH,
        0xffffff,
        0.001,
      )
      .setInteractive({ useHandCursor: true });
    clearHit.on("pointerdown", () => this.clearInk());
    const clearLabel = this.add
      .text(
        m.traceClearX + Math.floor(m.traceClearW / 2),
        m.traceClearY + Math.floor(m.traceClearH / 2),
        "CLEAR",
        pixelTextStyle(12, hex(COL.ink), { bold: true }),
      )
      .setOrigin(0.5);

    this.trace = {
      samples,
      covered: new Array(samples.length).fill(false),
      ink,
      bar,
      pct,
      barX: m.traceBarX,
      barY: m.traceBarY,
      barW: m.traceBarW,
      barH: m.traceBarH,
      drawing: false,
      last: null,
      passed: false,
      ratio: 0,
    };
    this.boardObjects.push(guide, ink, hit, bar, pct, clearHit, clearLabel);
    this.drawTraceProgress();
  }

  private traceDown(pointer: Phaser.Input.Pointer): void {
    const trace = this.trace;
    if (!trace || !this.canPlay()) return;
    trace.drawing = true;
    trace.last = { x: pointer.x, y: pointer.y };
    pixelRect(
      trace.ink,
      Math.round(pointer.x) - 2,
      Math.round(pointer.y) - 2,
      5,
      5,
      COL.title,
    );
    this.markTracePoint(trace, trace.last);
  }

  private traceMove(pointer: Phaser.Input.Pointer): void {
    const trace = this.trace;
    if (!trace || !trace.drawing || !trace.last) return;
    const point = { x: pointer.x, y: pointer.y };
    const dx = point.x - trace.last.x;
    const dy = point.y - trace.last.y;
    if (dx * dx + dy * dy < 4) return;
    pixelLine(trace.ink, trace.last.x, trace.last.y, point.x, point.y, COL.title, 4);
    trace.last = point;
    this.markTracePoint(trace, point);
  }

  private traceUp(): void {
    const trace = this.trace;
    if (!trace) return;
    trace.drawing = false;
    trace.last = null;
  }

  private markTracePoint(trace: TraceState, point: Point): void {
    markCovered(trace.samples, trace.covered, point, Math.max(12, trace.barW * 0.07));
    this.drawTraceProgress();
  }

  private drawTraceProgress(): void {
    const trace = this.trace;
    if (!trace) return;
    const ratio = coverageRatio(trace.covered);
    trace.ratio = ratio;
    trace.bar.clear();

    const gap = 2;
    const segW = Math.floor((trace.barW - gap * (TRACE_SEGMENTS - 1)) / TRACE_SEGMENTS);
    const filled = Math.floor(ratio * TRACE_SEGMENTS + 0.0001);
    const color = ratio >= WRITE_PASS ? COL.ok : COL.title;
    const light = ratio >= WRITE_PASS ? COL.okLight : VGA.cyan;

    if (segW > 0) {
      for (let index = 0; index < TRACE_SEGMENTS; index += 1) {
        const x = trace.barX + index * (segW + gap);
        if (index < filled) {
          pixelRect(trace.bar, x, trace.barY, segW, trace.barH, color);
          pixelRect(trace.bar, x, trace.barY, segW, 1, light);
        } else {
          pixelRect(trace.bar, x, trace.barY, segW, trace.barH, COL.silverLight);
        }
      }
    }

    // Pass marker at the 70% threshold.
    const markX = trace.barX + Math.floor(trace.barW * WRITE_PASS);
    pixelRect(trace.bar, markX, trace.barY - 2, 2, trace.barH + 4, COL.title);

    trace.pct.setText(`${Math.round(ratio * 100)}%`);
    trace.pct.setColor(hex(ratio >= WRITE_PASS ? COL.ok : COL.muted));
    if (!trace.passed && ratio >= WRITE_PASS && this.canPlay()) {
      trace.passed = true;
      const outcome = this.session.writeAnswer(ratio);
      if (outcome.accepted) this.afterAnswer(outcome);
    }
  }

  private clearInk(): void {
    const trace = this.trace;
    if (!trace || !this.canPlay()) return;
    trace.ink.clear();
    trace.covered.fill(false);
    trace.passed = false;
    this.drawTraceProgress();
  }

  private afterAnswer(outcome: AnswerOutcome): void {
    this.drawOptionStates();
    this.renderFeedback();
    this.updateHud();
    if (outcome.correct) this.popDisplay();
    if (outcome.correct && outcome.question) {
      this.say(letterAt(letterIndex(outcome.question.target)).name);
    }
    if (outcome.cleared) this.resultDelay = RESULT_DELAY_MS;
  }

  /** Stepped pop on the flashcard letter: three discrete frames, no easing curve. */
  private popDisplay(): void {
    const text = this.displayText;
    if (!text) return;
    const base = this.displayScale;
    text.setScale(base * 1.15);
    this.tweens.add({
      targets: text,
      scaleX: base,
      scaleY: base,
      duration: 200,
      ease: (t: number) => Math.floor(t * 4) / 4,
    });
  }

  private showResult(): void {
    if (this.resultShown) return;
    this.resultShown = true;
    const level = this.session.levelIndex;
    const endless = level > CAMPAIGN_LEVELS;
    const title = endless
      ? `Endless ${level} clear!`
      : level === CAMPAIGN_LEVELS
        ? "Level 100 complete!"
        : `Level ${level} clear!`;
    const slips = this.session.slips;
    const lines = [
      `${this.session.correct}/${this.session.target} correct - ${slips} slip${slips === 1 ? "" : "s"}.`,
      endless
        ? `Best level ${this.session.best}.`
        : level === CAMPAIGN_LEVELS
          ? "Endless levels are open from 101."
          : `Best level ${this.session.best}.`,
    ];
    this.shell.showDialog("result", {
      title,
      body: lines.join(" "),
      actions: [
        {
          label: endless ? "Next endless" : "Next level",
          variant: "primary",
          onClick: () => this.nextLevel(),
        },
        { label: "Replay level", onClick: () => this.restartLevel() },
      ],
    });
  }

  private updateHud(): void {
    const session = this.session;
    const level =
      session.levelIndex > CAMPAIGN_LEVELS ? `E${session.levelIndex}` : `${session.levelIndex}/${CAMPAIGN_LEVELS}`;
    this.shell.setChip("level", level);
    this.shell.setChip("progress", `${session.correct}/${session.target}`);
    this.shell.setChip("slips", String(session.slips));
    this.shell.setChip("best", session.best > 0 ? `Lv ${session.best}` : "\u2014");
    this.titleMeta?.setText(`LV ${level}`);
  }

  /* --------------------------------- input ---------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
    this.input.on("pointermove", this.traceMove, this);
    this.input.on("pointerup", this.traceUp, this);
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
    if (skip && !this.isFrozen()) this.skipCheat();
    if (this.isFrozen()) return;
    if (left || up) this.moveCursor(-1);
    if (right || down) this.moveCursor(1);
    if (ok) this.activate();
  }

  private moveCursor(direction: number): void {
    if (!this.canPlay() || this.optionNodes.length === 0) return;
    const size = this.optionNodes.length;
    this.cursor = (this.cursor + direction + size) % size;
    this.drawOptionStates();
  }

  private activate(): void {
    if (this.isFrozen()) return;
    if (this.session.phase === "cleared") {
      this.resultShown = false;
      this.resultDelay = 0;
      this.showResult();
      return;
    }
    if (!this.canPlay()) return;
    if (this.session.question.type === "write") {
      const trace = this.trace;
      if (!trace) return;
      if (trace.ratio >= WRITE_PASS) {
        const outcome = this.session.writeAnswer(trace.ratio);
        if (outcome.accepted) this.afterAnswer(outcome);
      } else {
        this.feedbackText?.setText("Keep tracing - 70% is enough.").setColor(hex(COL.warn));
      }
      return;
    }
    this.pick(this.cursor);
  }

  private pick(index: number): void {
    if (!this.canPlay()) return;
    const outcome = this.session.answer(index);
    if (!outcome.accepted) return;
    this.cursor = index;
    this.afterAnswer(outcome);
  }

  private driveAuto(delta: number): void {
    if (!this.session.cheats.auto || this.session.phase !== "playing") {
      this.autoRemaining = AUTO_MS;
      return;
    }
    this.autoRemaining -= delta;
    if (this.autoRemaining > 0) return;
    this.autoRemaining = AUTO_MS;
    if (this.session.question.type === "write") {
      const trace = this.trace;
      if (trace) {
        trace.covered.fill(true);
        this.drawTraceProgress();
      } else {
        this.answerWrite(1);
      }
    } else {
      this.pick(this.session.question.answerIndex);
    }
  }

  private answerWrite(coverage: number): void {
    const outcome = this.session.writeAnswer(coverage);
    if (outcome.accepted) this.afterAnswer(outcome);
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
    if (event.code === "KeyS") {
      event.preventDefault();
      this.toggleSound();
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

    if (event.key >= "1" && event.key <= "4") {
      this.pick(Number(event.key) - 1);
      event.preventDefault();
      return;
    }
    if (event.code === "ArrowLeft" || event.code === "ArrowUp") {
      this.moveCursor(-1);
      event.preventDefault();
    } else if (event.code === "ArrowRight" || event.code === "ArrowDown") {
      this.moveCursor(1);
      event.preventDefault();
    } else if (event.code === "Backspace" || event.code === "Delete") {
      if (this.session.question.type === "write") {
        this.clearInk();
        event.preventDefault();
      }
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

  private say(text: string): void {
    if (!this.session.cheats.sound) return;
    if (typeof speechSynthesis === "undefined" || typeof SpeechSynthesisUtterance === "undefined") return;
    try {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = "en-US";
      utterance.rate = 0.95;
      speechSynthesis.cancel();
      speechSynthesis.speak(utterance);
    } catch {
      /* speech is optional */
    }
  }
}

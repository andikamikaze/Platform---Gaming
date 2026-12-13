/*
 * Phaser view for Alphabet Learning. All rules and campaign state live in
 * logic.ts/session.ts; this file draws the lesson card, the answer options or
 * the letter tracing pad, and turns pointer, keyboard and touch-pad input into
 * answers.
 */
import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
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
import { AlphabetLearningSession, type AnswerOutcome } from "./session";

const UI_FONT = "'Inter', 'Segoe UI', system-ui, sans-serif";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0b1020;
const SURFACE = tokenColor("color-surface", "dark") ?? 0x171b23;
const EDGE = tokenColor("color-border", "dark") ?? 0x2b3340;
const ACCENT = tokenColor("color-primary", "dark") ?? 0x6366f1;
const SUCCESS = tokenColor("color-success", "dark") ?? 0x3ecf8e;
const DANGER = tokenColor("color-danger", "dark") ?? 0xf87171;
const HINT = tokenColor("color-warning", "dark") ?? 0xf59e0b;
const TEXT = tokenValue("color-text", "dark") || "#e2e8f0";
const TEXT_MUTED = tokenValue("color-text-muted", "dark") || "#94a3b8";
const TEXT_SUCCESS = tokenValue("color-success", "dark") || "#3ecf8e";
const TEXT_DANGER = tokenValue("color-danger", "dark") || "#f87171";
const TEXT_HINT = tokenValue("color-warning", "dark") || "#f59e0b";

const HINT_MS = 1600;
const AUTO_MS = 900;
const RESULT_DELAY_MS = 650;

const SUCCESS_SOFT = 0x12291f;
const DANGER_SOFT = 0x2a1216;

interface BoardMetrics {
  width: number;
  height: number;
  compact: boolean;
  cardX: number;
  cardY: number;
  cardW: number;
  cardH: number;
  optionLeft: number;
  optionTop: number;
  optionW: number;
  optionH: number;
  optionGap: number;
  feedbackY: number;
  traceX: number;
  traceY: number;
  traceW: number;
  traceH: number;
}

interface OptionNode {
  bg: Phaser.GameObjects.Rectangle;
  num: Phaser.GameObjects.Text;
  value: Phaser.GameObjects.Text;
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

  private boardObjects: Phaser.GameObjects.GameObject[] = [];
  private optionNodes: OptionNode[] = [];
  private trace: TraceState | null = null;
  private feedbackText: Phaser.GameObjects.Text | null = null;

  private cursor = 0;
  private hintRemaining = 0;
  private autoRemaining = AUTO_MS;
  private resultDelay = 0;
  private resultShown = false;

  constructor(shell: GameShell, hooks: AlphabetLearningSceneHooks) {
    super("alphabet-learning");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new AlphabetLearningSession();
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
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

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.session.next();
    this.resultShown = false;
    this.resultDelay = 0;
    this.buildBoard(true);
    this.updateHud();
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
    const margin = Math.max(10, Math.min(20, width * 0.03));
    // The shared touch pad overlays the bottom of the stage.
    const padBand = Math.min(150, Math.max(92, height * 0.18));
    const usable = Math.max(220, height - padBand - 8);
    const contentW = Math.max(210, Math.min(width - margin * 2, 720));
    const compact = usable < 430;
    const gap = compact ? 8 : 12;

    const cardH = Math.min(compact ? 112 : 140, usable * 0.32);
    const cardY = 6;
    const cardW = contentW;
    const cardX = width / 2 - cardW / 2;
    const feedbackY = usable - (compact ? 8 : 12);
    const optionsTop = cardY + cardH + gap;
    const optionsBottom = feedbackY - (compact ? 20 : 26) - gap;
    const optionGap = gap;
    const optionW = Math.min(compact ? 150 : 190, (contentW - optionGap) / 2);
    const gridH = Math.max(96, optionsBottom - optionsTop);
    const optionH = Math.max(40, Math.min(compact ? 56 : 70, (gridH - optionGap) / 2));
    const gridW = optionW * 2 + optionGap;
    const optionLeft = width / 2 - gridW / 2;
    const optionTop = optionsTop + Math.max(0, (gridH - (optionH * 2 + optionGap)) / 2);

    const traceSpace = Math.max(100, optionsBottom - optionsTop - 30);
    const traceH = Math.max(100, Math.min(traceSpace, contentW * 1.22));
    const traceW = traceH * (100 / 145);
    const traceX = width / 2 - traceW / 2;
    const traceY = optionsTop + Math.max(0, (optionsBottom - optionsTop - 30 - traceH) / 2);

    return {
      width,
      height,
      compact,
      cardX,
      cardY,
      cardW,
      cardH,
      optionLeft,
      optionTop,
      optionW,
      optionH,
      optionGap,
      feedbackY,
      traceX,
      traceY,
      traceW,
      traceH,
    };
  }

  private buildBoard(resetCursor: boolean): void {
    this.clearBoard();
    if (resetCursor) this.cursor = 0;
    this.hintRemaining = 0;
    const metrics = this.measure();

    this.drawCard(metrics);
    if (this.session.question.type === "write") this.buildTrace(metrics);
    else this.buildOptions(metrics);

    this.feedbackText = this.add
      .text(metrics.width / 2, metrics.feedbackY, "", {
        fontFamily: UI_FONT,
        fontSize: metrics.compact ? "11px" : "13px",
        fontStyle: "bold",
        color: TEXT_MUTED,
        align: "center",
      })
      .setOrigin(0.5);
    this.feedbackText.setWordWrapWidth(metrics.cardW, true);
    this.boardObjects.push(this.feedbackText);

    this.drawOptionStates();
    this.renderFeedback();

    if (resetCursor) {
      const question = this.session.question;
      if (question.type === "word" || question.type === "name") this.say(question.display);
    }
  }

  private clearBoard(): void {
    for (const object of this.boardObjects) object.destroy();
    this.boardObjects = [];
    this.optionNodes = [];
    this.trace = null;
    this.feedbackText = null;
  }

  private drawCard(metrics: BoardMetrics): void {
    const question = this.session.question;
    const graphics = this.add.graphics();
    graphics.fillStyle(SURFACE, 1);
    graphics.fillRoundedRect(metrics.cardX, metrics.cardY, metrics.cardW, metrics.cardH, 16);
    graphics.lineStyle(1.5, EDGE, 1);
    graphics.strokeRoundedRect(metrics.cardX, metrics.cardY, metrics.cardW, metrics.cardH, 16);
    this.boardObjects.push(graphics);

    const centerX = metrics.width / 2;
    const tag = this.add
      .text(centerX, metrics.cardY + 10, (question.tag ?? question.type).toUpperCase(), {
        fontFamily: UI_FONT,
        fontSize: "10px",
        fontStyle: "bold",
        color: TEXT_HINT,
      })
      .setOrigin(0.5, 0);
    this.boardObjects.push(tag);

    const display = this.add
      .text(centerX, metrics.cardY + (metrics.compact ? 28 : 34), question.display, {
        fontFamily: UI_FONT,
        fontSize: `${this.displaySize(question, metrics.compact)}px`,
        fontStyle: "bold",
        color: TEXT,
        align: "center",
      })
      .setOrigin(0.5, 0);
    display.setWordWrapWidth(metrics.cardW - 24, true);
    this.boardObjects.push(display);

    const prompt = this.add
      .text(centerX, metrics.cardY + metrics.cardH - 10, question.prompt, {
        fontFamily: UI_FONT,
        fontSize: metrics.compact ? "12px" : "14px",
        color: TEXT_MUTED,
        align: "center",
      })
      .setOrigin(0.5, 1);
    prompt.setWordWrapWidth(metrics.cardW - 24, true);
    this.boardObjects.push(prompt);
  }

  private displaySize(question: Question, compact: boolean): number {
    const scale = compact ? 0.8 : 1;
    if (question.type === "name") return Math.round(32 * scale);
    if (question.type === "word") return Math.round(36 * scale);
    if (question.type === "wordpick") return Math.round(42 * scale);
    if (question.display.length > 2) return Math.round(46 * scale);
    return Math.round(66 * scale);
  }

  private buildOptions(metrics: BoardMetrics): void {
    const question = this.session.question;
    const longest = Math.max(1, ...question.options.map((option) => option.length));
    const valueSize = longest > 12 ? 13 : longest > 8 ? 16 : 20;

    question.options.forEach((option, index) => {
      const column = index % 2;
      const row = Math.floor(index / 2);
      const x = metrics.optionLeft + column * (metrics.optionW + metrics.optionGap) + metrics.optionW / 2;
      const y = metrics.optionTop + row * (metrics.optionH + metrics.optionGap) + metrics.optionH / 2;

      const bg = this.add
        .rectangle(x, y, metrics.optionW, metrics.optionH, SURFACE, 1)
        .setStrokeStyle(2, EDGE, 1)
        .setInteractive({ useHandCursor: true });
      bg.on("pointerdown", () => this.pick(index));
      bg.on("pointerover", () => {
        if (!this.canPlay()) return;
        this.cursor = index;
        this.drawOptionStates();
      });

      const num = this.add
        .text(x - metrics.optionW / 2 + 12, y - metrics.optionH / 2 + 8, String(index + 1), {
          fontFamily: UI_FONT,
          fontSize: "10px",
          fontStyle: "bold",
          color: TEXT_MUTED,
        })
        .setOrigin(0, 0);

      const value = this.add
        .text(x, y, option, {
          fontFamily: UI_FONT,
          fontSize: `${valueSize}px`,
          fontStyle: "bold",
          color: TEXT,
          align: "center",
        })
        .setOrigin(0.5);
      value.setWordWrapWidth(metrics.optionW - 28, true);

      this.optionNodes.push({ bg, num, value });
      this.boardObjects.push(bg, num, value);
    });
  }

  private drawOptionStates(): void {
    const question = this.session.question;
    const last = this.session.last && this.session.last.seq === this.session.seq ? this.session.last : null;
    const playing = this.session.phase === "playing";
    const showHint = playing && (this.hintRemaining > 0 || this.session.cheats.reveal);

    this.optionNodes.forEach((node, index) => {
      let fill = SURFACE;
      let stroke = EDGE;
      let textColor = TEXT;
      let lineWidth = 2;

      if (last) {
        if (index === last.index) {
          fill = last.good ? SUCCESS_SOFT : DANGER_SOFT;
          stroke = last.good ? SUCCESS : DANGER;
          textColor = last.good ? TEXT_SUCCESS : TEXT_DANGER;
          lineWidth = 3;
        }
        if (last.good && index === question.answerIndex) {
          fill = SUCCESS_SOFT;
          stroke = SUCCESS;
          textColor = TEXT_SUCCESS;
          lineWidth = 3;
        }
      }
      if (showHint && index === question.answerIndex && !last) {
        stroke = HINT;
        lineWidth = 3;
      }
      if (playing && index === this.cursor && this.optionNodes.length > 1) {
        stroke = ACCENT;
        lineWidth = 3;
      }

      node.bg.setFillStyle(fill, 1).setStrokeStyle(lineWidth, stroke, 1);
      node.value.setColor(textColor);
      node.num.setColor(textColor === TEXT ? TEXT_MUTED : textColor);
      if (!playing) node.bg.disableInteractive();
      else node.bg.setInteractive({ useHandCursor: true });
    });
  }

  private renderFeedback(): void {
    const text = this.feedbackText;
    if (!text) return;
    const question = this.session.question;
    const last = this.session.last && this.session.last.seq === this.session.seq ? this.session.last : null;
    let message = "";
    let color = TEXT_MUTED;

    if (last) {
      if (last.skip) {
        message = "Skipped";
      } else if (last.good) {
        message = `Yes - ${question.target} (${letterAt(letterIndex(question.target)).name})`;
        color = TEXT_SUCCESS;
      } else {
        message = "Not quite - try again";
        color = TEXT_DANGER;
      }
    } else if (this.session.cheats.reveal) {
      message = "Cheat on: the answer is highlighted.";
      color = TEXT_HINT;
    } else if (this.hintRemaining > 0) {
      message = "Hint: the answer is highlighted.";
      color = TEXT_HINT;
    } else if (question.type === "write") {
      message = "Trace the letter - 70% is enough.";
    } else {
      message = "Pick the answer (keys 1-4).";
    }

    text.setText(message).setColor(color);
  }

  private buildTrace(metrics: BoardMetrics): void {
    const question = this.session.question;
    const guide = this.add.graphics();
    const ink = this.add.graphics();
    const samples: Point[] = [];
    const paths = STROKES[question.target] ?? STROKES.A ?? [];

    for (const d of paths) {
      const points = samplePath(d, 3).map((point) => ({
        x: metrics.traceX + (point.x / 100) * metrics.traceW,
        y: metrics.traceY + (point.y / 145) * metrics.traceH,
      }));
      samples.push(...points);
      const first = points[0];
      if (!first || points.length < 2) continue;
      guide.lineStyle(Math.max(3, metrics.traceW * 0.045), EDGE, 1);
      guide.beginPath();
      guide.moveTo(first.x, first.y);
      for (const point of points.slice(1)) guide.lineTo(point.x, point.y);
      guide.strokePath();
    }

    const hit = this.add
      .rectangle(
        metrics.traceX + metrics.traceW / 2,
        metrics.traceY + metrics.traceH / 2,
        metrics.traceW,
        metrics.traceH,
        0xffffff,
        0.001,
      )
      .setInteractive({ useHandCursor: true });
    hit.on("pointerdown", (pointer: Phaser.Input.Pointer) => this.traceDown(pointer));

    const barX = metrics.traceX;
    const barY = metrics.traceY + metrics.traceH + 18;
    const barW = metrics.traceW;
    const bar = this.add.graphics();
    const pct = this.add
      .text(barX + barW, barY - 10, "0%", {
        fontFamily: UI_FONT,
        fontSize: "10px",
        fontStyle: "bold",
        color: TEXT_MUTED,
      })
      .setOrigin(1, 1);
    const clear = this.add
      .text(barX, barY - 10, "Clear", {
        fontFamily: UI_FONT,
        fontSize: "10px",
        fontStyle: "bold",
        color: TEXT_MUTED,
      })
      .setOrigin(0, 1)
      .setInteractive({ useHandCursor: true });
    clear.on("pointerdown", () => this.clearInk());

    this.trace = {
      samples,
      covered: new Array(samples.length).fill(false),
      ink,
      bar,
      pct,
      barX,
      barY,
      barW,
      drawing: false,
      last: null,
      passed: false,
      ratio: 0,
    };
    this.boardObjects.push(guide, ink, hit, bar, pct, clear);
    this.drawTraceProgress();
  }

  private traceDown(pointer: Phaser.Input.Pointer): void {
    const trace = this.trace;
    if (!trace || !this.canPlay()) return;
    trace.drawing = true;
    trace.last = { x: pointer.x, y: pointer.y };
    trace.ink.fillStyle(ACCENT, 0.9);
    trace.ink.fillCircle(pointer.x, pointer.y, 2);
    this.markTracePoint(trace, trace.last);
  }

  private traceMove(pointer: Phaser.Input.Pointer): void {
    const trace = this.trace;
    if (!trace || !trace.drawing || !trace.last) return;
    const point = { x: pointer.x, y: pointer.y };
    const dx = point.x - trace.last.x;
    const dy = point.y - trace.last.y;
    if (dx * dx + dy * dy < 4) return;
    trace.ink.lineStyle(4, ACCENT, 0.9);
    trace.ink.beginPath();
    trace.ink.moveTo(trace.last.x, trace.last.y);
    trace.ink.lineTo(point.x, point.y);
    trace.ink.strokePath();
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
    trace.bar.fillStyle(EDGE, 1);
    trace.bar.fillRoundedRect(trace.barX, trace.barY, trace.barW, 6, 3);
    trace.bar.fillStyle(ratio >= WRITE_PASS ? SUCCESS : ACCENT, 1);
    trace.bar.fillRoundedRect(trace.barX, trace.barY, Math.max(2, trace.barW * ratio), 6, 3);
    trace.pct.setText(`${Math.round(ratio * 100)}%`);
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
    if (outcome.correct && outcome.question) {
      this.say(letterAt(letterIndex(outcome.question.target)).name);
    }
    if (outcome.cleared) this.resultDelay = RESULT_DELAY_MS;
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
    this.shell.setChip(
      "level",
      session.levelIndex > CAMPAIGN_LEVELS ? `E${session.levelIndex}` : `${session.levelIndex}/${CAMPAIGN_LEVELS}`,
    );
    this.shell.setChip("progress", `${session.correct}/${session.target}`);
    this.shell.setChip("slips", String(session.slips));
    this.shell.setChip("best", session.best > 0 ? `Lv ${session.best}` : "\u2014");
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
        this.feedbackText?.setText("Keep tracing - 70% is enough.").setColor(TEXT_HINT);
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

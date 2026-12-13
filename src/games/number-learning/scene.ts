/*
 * Phaser view for Number Learning. All rules and campaign state live in
 * logic.ts/session.ts; this file draws the lesson card, the visual question
 * (shapes, sequences, money, comparison), the answer options or the numeric
 * keypad, and turns pointer, keyboard and touch-pad input into answers.
 */
import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { GameShell } from "../../shell/GameShell";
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

const UI_FONT = "'Inter', 'Segoe UI', system-ui, sans-serif";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0b1020;
const SURFACE = tokenColor("color-surface", "dark") ?? 0x171b23;
const EDGE = tokenColor("color-border", "dark") ?? 0x2b3340;
const ACCENT = tokenColor("color-primary", "dark") ?? 0x8b5cf6;
const SUCCESS = tokenColor("color-success", "dark") ?? 0x3ecf8e;
const DANGER = tokenColor("color-danger", "dark") ?? 0xf87171;
const HINT = tokenColor("color-warning", "dark") ?? 0xf59e0b;
const TEXT = tokenValue("color-text", "dark") || "#e2e8f0";
const TEXT_MUTED = tokenValue("color-text-muted", "dark") || "#94a3b8";
const TEXT_SUCCESS = tokenValue("color-success", "dark") || "#3ecf8e";
const TEXT_DANGER = tokenValue("color-danger", "dark") || "#f87171";
const TEXT_HINT = tokenValue("color-warning", "dark") || "#f59e0b";

const SUCCESS_SOFT = 0x12291f;
const DANGER_SOFT = 0x2a1216;
const HINT_SOFT = 0x2b2210;

const HINT_MS = 1800;
const AUTO_MS = 700;
const RESULT_DELAY_MS = 500;

/* Legacy palette for the counted shapes. */
const SHAPE_COLORS: Readonly<Record<ShapeKind, number>> = {
  star: 0xfbbf24,
  circle: 0x8b5cf6,
  triangle: 0x14b8a6,
  square: 0x0ea5e9,
  heart: 0xf43f5e,
};

const COIN_COLORS: Readonly<Record<number, number>> = { 100: 0xe4e4e7, 200: 0xd4d4d8, 500: 0xfde68a, 1000: 0xfcd34d };
const BILL_COLORS: Readonly<Record<number, number>> = { 2000: 0x9ca3af, 5000: 0xb45309, 10000: 0x7c3aed };

interface BoardMetrics {
  width: number;
  height: number;
  compact: boolean;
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
  feedbackY: number;
}

interface OptionNode {
  bg: Phaser.GameObjects.Rectangle;
  label: Phaser.GameObjects.Text;
  badge: Phaser.GameObjects.Text;
}

interface KeyNode {
  bg: Phaser.GameObjects.Rectangle;
  label: Phaser.GameObjects.Text;
  key: string;
}

export interface NumberLearningSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

function starPoints(cx: number, cy: number, outer: number, inner: number, spikes: number): Phaser.Math.Vector2[] {
  const points: Phaser.Math.Vector2[] = [];
  let angle = -Math.PI / 2;
  const step = Math.PI / spikes;
  for (let index = 0; index < spikes * 2; index += 1) {
    const radius = index % 2 === 0 ? outer : inner;
    points.push(new Phaser.Math.Vector2(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius));
    angle += step;
  }
  return points;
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
    this.cameras.main.setBackgroundColor(BACKGROUND);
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
    for (const control of ["left", "right", "up", "down", "ok", "hint", "skip"]) {
      this.shell.consumePress(0, control);
    }
    this.scene.resume();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.session.restart();
    this.resetRunView();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.session.next();
    this.resetRunView();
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
    const margin = Math.max(10, Math.min(20, width * 0.03));
    // The shared touch pad overlays the bottom of the stage.
    const padBand = Math.min(150, Math.max(92, height * 0.18));
    const usable = Math.max(220, height - padBand - 8);
    const contentW = Math.max(210, Math.min(width - margin * 2, 720));
    const compact = usable < 430;
    const gap = compact ? 8 : 12;

    const cardX = width / 2 - contentW / 2;
    const cardY = 6;
    const cardH = Math.min(compact ? 74 : 88, usable * 0.24);
    const feedbackY = usable - (compact ? 8 : 12);
    const regionTop = cardY + cardH + gap;
    const regionBottom = feedbackY - (compact ? 18 : 24);
    const regionH = Math.max(120, regionBottom - regionTop);
    const write = this.session.question.type === "write";
    const optionsH = write
      ? Math.min(regionH * 0.56, compact ? 210 : 260)
      : Math.min(regionH * 0.5, compact ? 168 : 210);
    const optionsY = regionBottom - optionsH;
    const displayY = regionTop;
    const displayH = Math.max(60, optionsY - gap - displayY);

    return {
      width,
      height,
      compact,
      cardX,
      cardY,
      cardW: contentW,
      cardH,
      displayX: cardX,
      displayY,
      displayW: contentW,
      displayH,
      optionsX: cardX,
      optionsY,
      optionsW: contentW,
      optionsH,
      optionGap: gap,
      feedbackY,
    };
  }

  private buildBoard(resetFocus: boolean): void {
    this.clearBoard();
    if (resetFocus) this.focusIndex = 0;
    this.hintRemaining = 0;
    const metrics = this.measure();

    this.drawCard(metrics);
    this.drawDisplay(metrics);
    if (this.session.question.type === "write") this.buildKeypad(metrics);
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
    size: number,
    color: string,
    originX = 0.5,
    originY = 0.5,
    bold = false,
  ): Phaser.GameObjects.Text {
    const node = this.add
      .text(x, y, value, {
        fontFamily: UI_FONT,
        fontSize: `${Math.round(size)}px`,
        fontStyle: bold ? "bold" : "normal",
        color,
        align: "center",
      })
      .setOrigin(originX, originY);
    this.boardObjects.push(node);
    return node;
  }

  private panel(
    x: number,
    y: number,
    w: number,
    h: number,
    fill: number,
    stroke: number | null,
    radius = 14,
  ): Phaser.GameObjects.Graphics {
    const graphics = this.add.graphics();
    graphics.fillStyle(fill, 1);
    graphics.fillRoundedRect(x, y, w, h, radius);
    if (stroke !== null) {
      graphics.lineStyle(1.5, stroke, 1);
      graphics.strokeRoundedRect(x, y, w, h, radius);
    }
    this.boardObjects.push(graphics);
    return graphics;
  }

  private drawCard(metrics: BoardMetrics): void {
    const question = this.session.question;
    this.panel(metrics.cardX, metrics.cardY, metrics.cardW, metrics.cardH, SURFACE, EDGE, 16);
    const centerX = metrics.width / 2;
    const tag = TYPE_LABELS[question.type] ?? question.type;
    this.text(
      centerX,
      metrics.cardY + 12,
      `${tag.toUpperCase()} \u00b7 SOAL ${Math.min(this.session.qi + 1, QUESTIONS)}/${QUESTIONS}`,
      metrics.compact ? 9 : 10,
      TEXT_HINT,
      0.5,
      0,
      true,
    );
    const prompt = this.text(
      centerX,
      metrics.cardY + (metrics.compact ? 28 : 32),
      question.prompt,
      metrics.compact ? 13 : 15,
      TEXT,
      0.5,
      0,
      true,
    );
    prompt.setWordWrapWidth(metrics.cardW - 24, true);
  }

  /* --------------------------------- display --------------------------------- */

  private drawDisplay(metrics: BoardMetrics): void {
    const question = this.session.question;
    const x = metrics.displayX;
    const y = metrics.displayY;
    const w = metrics.displayW;
    const h = metrics.displayH;

    switch (question.type) {
      case "count":
        this.drawShapes(question.shape ?? "star", question.n ?? 0, x, y, w, h, 46);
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
        this.drawCompare(question, x, y, w, h, metrics.compact);
        break;
      case "add":
        this.drawAddition(question, x, y, w, h);
        break;
      case "money":
        this.drawMoney(question, x, y, w, h);
        break;
      case "write":
        this.drawWrite(question, x, y, w, h, metrics.compact);
        break;
    }
  }

  private drawShape(kind: ShapeKind, cx: number, cy: number, size: number, colorOverride?: number): void {
    const graphics = this.add.graphics();
    const color = colorOverride ?? SHAPE_COLORS[kind];
    const r = size / 2;
    graphics.fillStyle(color, 1);
    switch (kind) {
      case "circle":
        graphics.fillCircle(cx, cy, r);
        break;
      case "square":
        graphics.fillRoundedRect(cx - r, cy - r, size, size, Math.max(2, size * 0.18));
        break;
      case "triangle":
        graphics.fillTriangle(cx, cy - r, cx + r, cy + r * 0.8, cx - r, cy + r * 0.8);
        break;
      case "star":
        graphics.fillPoints(starPoints(cx, cy, r, r * 0.45, 5), true);
        break;
      case "heart":
        graphics.fillCircle(cx - size * 0.18, cy - size * 0.12, size * 0.26);
        graphics.fillCircle(cx + size * 0.18, cy - size * 0.12, size * 0.26);
        graphics.fillTriangle(
          cx - size * 0.42,
          cy + size * 0.02,
          cx + size * 0.42,
          cy + size * 0.02,
          cx,
          cy + size * 0.46,
        );
        break;
    }
    this.boardObjects.push(graphics);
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
    if (total === 0) return;
    const cols = Math.min(5, Math.max(1, Math.ceil(Math.sqrt(total))));
    const rows = Math.ceil(total / cols);
    const cell = Math.max(5, Math.min(maxSize, w / cols, h / rows));
    const gridW = cols * cell;
    const gridH = rows * cell;
    const startX = x + (w - gridW) / 2 + cell / 2;
    const startY = y + (h - gridH) / 2 + cell / 2;
    for (let index = 0; index < total; index += 1) {
      const cx = startX + (index % cols) * cell;
      const cy = startY + Math.floor(index / cols) * cell;
      this.drawShape(kind, cx, cy, cell * 0.72, colorOverride);
    }
  }

  private drawWord(n: number, x: number, y: number, w: number, h: number): void {
    const size = Math.max(22, Math.min(46, Math.min(h * 0.4, w / 6)));
    const node = this.text(x + w / 2, y + h / 2, `\u201c${wordFor(n)}\u201d`, size, "#c4b5fd", 0.5, 0.5, true);
    node.setWordWrapWidth(w - 20, true);
  }

  private drawBigNumber(n: number, x: number, y: number, w: number, h: number): void {
    this.text(x + w / 2, y + h / 2, String(n), Math.max(36, Math.min(84, h * 0.7)), TEXT, 0.5, 0.5, true);
  }

  private drawSequence(question: NumberQuestion, x: number, y: number, w: number, h: number): void {
    const seq = question.seq ?? [];
    const count = Math.max(1, seq.length);
    const gap = 8;
    const box = Math.max(28, Math.min(56, (w - gap * (count - 1)) / count, h * 0.5));
    const totalW = count * box + gap * (count - 1);
    const startX = x + (w - totalW) / 2;
    const centerY = y + h / 2;
    seq.forEach((value, index) => {
      const bx = startX + index * (box + gap);
      const missing = value === null || value === undefined;
      this.panel(
        bx,
        centerY - box / 2,
        box,
        box,
        missing ? HINT_SOFT : SURFACE,
        missing ? HINT : EDGE,
        12,
      );
      this.text(
        bx + box / 2,
        centerY,
        missing ? "?" : String(value),
        box * 0.46,
        missing ? TEXT_HINT : TEXT,
        0.5,
        0.5,
        true,
      );
    });
  }

  private drawCompare(
    question: NumberQuestion,
    x: number,
    y: number,
    w: number,
    h: number,
    compact: boolean,
  ): void {
    const gap = compact ? 8 : 12;
    const panelW = (w - gap) / 2;
    const sides: Array<[string, number]> = [
      ["KIRI", question.left ?? 0],
      ["KANAN", question.right ?? 0],
    ];
    sides.forEach(([label, count], index) => {
      const px = x + index * (panelW + gap);
      this.panel(px, y, panelW, h, SURFACE, EDGE, 12);
      this.text(px + panelW / 2, y + 10, label, compact ? 8 : 10, TEXT_MUTED, 0.5, 0, true);
      this.drawShapes("circle", count, px + 6, y + 24, panelW - 12, h - 30, 30, 0x8b5cf6);
    });
  }

  private drawAddition(question: NumberQuestion, x: number, y: number, w: number, h: number): void {
    const a = question.a ?? 0;
    const b = question.b ?? 0;
    this.text(
      x + w / 2,
      y + h * 0.32,
      `${a} + ${b} = ?`,
      Math.max(22, Math.min(40, h * 0.3)),
      TEXT,
      0.5,
      0.5,
      true,
    );
    const rowH = h * 0.36;
    const rowY = y + h * 0.68;
    const plusW = 20;
    const groupW = Math.min((w - plusW) / 2, 220);
    const leftX = x + w / 2 - plusW / 2 - groupW;
    const rightX = x + w / 2 + plusW / 2;
    this.drawShapes("circle", a, leftX, rowY - rowH / 2, groupW, rowH, 22, 0x14b8a6);
    this.text(x + w / 2, rowY, "+", 20, TEXT_MUTED, 0.5, 0.5, true);
    this.drawShapes("circle", b, rightX, rowY - rowH / 2, groupW, rowH, 22, 0x14b8a6);
  }

  private drawMoney(question: NumberQuestion, x: number, y: number, w: number, h: number): void {
    const coins = question.coins ?? [];
    if (coins.length === 0) return;
    const gap = 10;
    const cols = Math.min(coins.length, Math.max(2, Math.floor(w / 72)));
    const rows = Math.ceil(coins.length / cols);
    const size = Math.max(26, Math.min(56, (w - gap * (cols - 1)) / cols, (h - gap * (rows - 1)) / rows));
    const gridW = cols * size + gap * (cols - 1);
    const gridH = rows * size + gap * (rows - 1);
    const startX = x + (w - gridW) / 2;
    const startY = y + (h - gridH) / 2;
    coins.forEach((value, index) => {
      const cx = startX + (index % cols) * (size + gap) + size / 2;
      const cy = startY + Math.floor(index / cols) * (size + gap) + size / 2;
      this.drawCoin(value, cx, cy, size);
    });
  }

  private drawCoin(value: number, cx: number, cy: number, size: number): void {
    const bill = value >= 2000;
    const graphics = this.add.graphics();
    if (bill) {
      graphics.fillStyle(BILL_COLORS[value] ?? 0x9ca3af, 1);
      graphics.fillRoundedRect(cx - size / 2, cy - size * 0.3, size, size * 0.6, 4);
      graphics.lineStyle(1.5, 0xffffff, 0.45);
      graphics.strokeRoundedRect(cx - size / 2 + 4, cy - size * 0.3 + 4, size - 8, size * 0.6 - 8, 3);
    } else {
      graphics.fillStyle(COIN_COLORS[value] ?? 0xe4e4e7, 1);
      graphics.fillCircle(cx, cy, size / 2);
      graphics.lineStyle(1.5, 0xffffff, 0.55);
      graphics.strokeCircle(cx, cy, size * 0.36);
    }
    this.boardObjects.push(graphics);
    this.text(
      cx,
      cy,
      rupiah(value),
      Math.max(7, Math.min(11, size * 0.2)),
      bill ? "#ffffff" : "#3f3f46",
      0.5,
      0.5,
      true,
    );
  }

  private drawWrite(
    question: NumberQuestion,
    x: number,
    y: number,
    w: number,
    h: number,
    compact: boolean,
  ): void {
    const topH = h * 0.48;
    if (question.mode === "word") {
      const size = Math.max(20, Math.min(40, Math.min(topH * 0.8, w / 6)));
      this.text(x + w / 2, y + topH / 2, `\u201c${wordFor(question.n ?? 0)}\u201d`, size, "#c4b5fd", 0.5, 0.5, true);
    } else {
      this.drawShapes("circle", question.n ?? 0, x, y, w, topH, 30, 0x8b5cf6);
    }

    const boxW = Math.min(w - 20, compact ? 180 : 220);
    const boxH = Math.max(38, Math.min(52, h - topH - 8));
    const boxX = x + (w - boxW) / 2;
    const boxY = y + h - boxH;
    const graphics = this.add.graphics();
    graphics.fillStyle(0x1c1530, 1);
    graphics.fillRoundedRect(boxX, boxY, boxW, boxH, 12);
    graphics.lineStyle(2, 0xa78bfa, 1);
    graphics.strokeRoundedRect(boxX, boxY, boxW, boxH, 12);
    this.boardObjects.push(graphics);
    this.bufferText = this.text(
      boxX + boxW / 2,
      boxY + boxH / 2,
      this.bufferLabel(),
      Math.max(20, boxH * 0.5),
      "#ddd6fe",
      0.5,
      0.5,
      true,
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

  /* -------------------------------- answers --------------------------------- */

  private buildOptions(metrics: BoardMetrics): void {
    const question = this.session.question;
    const options = question.options ?? [];
    const count = Math.max(1, options.length);
    const rows = Math.ceil(count / 2);
    const gap = metrics.optionGap;
    const optionW = Math.min(metrics.compact ? 160 : 220, (metrics.optionsW - gap) / 2);
    const optionH = Math.max(28, Math.min(metrics.compact ? 58 : 74, (metrics.optionsH - gap * (rows - 1)) / rows));

    options.forEach((option, index) => {
      const column = index % 2;
      const row = Math.floor(index / 2);
      const gridW = Math.min(2, count) * optionW + (Math.min(2, count) - 1) * gap;
      const gridH = rows * optionH + (rows - 1) * gap;
      const left = metrics.width / 2 - gridW / 2;
      const top = metrics.optionsY + (metrics.optionsH - gridH) / 2;
      const cx = left + column * (optionW + gap) + optionW / 2;
      const cy = top + row * (optionH + gap) + optionH / 2;

      const bg = this.add
        .rectangle(cx, cy, optionW, optionH, SURFACE, 1)
        .setStrokeStyle(2, EDGE, 1)
        .setInteractive({ useHandCursor: true });
      this.boardObjects.push(bg);
      bg.on("pointerdown", () => this.pick(index));
      bg.on("pointerover", () => {
        if (!this.canPlay()) return;
        this.focusIndex = index;
        this.drawOptionStates();
      });

      const badge = this.text(cx - optionW / 2 + 10, cy - optionH / 2 + 8, String(index + 1), 9, TEXT_MUTED, 0, 0, true);
      let label = "";
      let labelSize = Math.max(14, Math.min(24, optionH * 0.36));
      if (question.type === "group") {
        this.drawOptionDots(cx, cy, optionW - 16, optionH - 12, Number(option));
      } else {
        label = optionLabel(question, option);
        if (question.type === "spell") labelSize = Math.max(11, Math.min(16, optionH * 0.26));
        else if (question.type === "money" || question.type === "compare") labelSize = Math.max(12, Math.min(18, optionH * 0.28));
      }
      const text = this.text(cx, cy, label, labelSize, TEXT, 0.5, 0.5, true);
      text.setWordWrapWidth(optionW - 20, true);
      this.optionNodes.push({ bg, label: text, badge });
    });
  }

  private drawOptionDots(cx: number, cy: number, w: number, h: number, count: number): void {
    const total = Math.max(0, Math.min(30, Math.floor(count)));
    const cols = Math.min(6, Math.max(1, Math.ceil(Math.sqrt(total))));
    const rows = Math.ceil(total / cols);
    const cell = Math.max(3, Math.min(8, w / cols, h / rows));
    const startX = cx - (cols * cell) / 2 + cell / 2;
    const startY = cy - (rows * cell) / 2 + cell / 2;
    const graphics = this.add.graphics();
    graphics.fillStyle(0x8b5cf6, 1);
    for (let index = 0; index < total; index += 1) {
      graphics.fillCircle(startX + (index % cols) * cell, startY + Math.floor(index / cols) * cell, cell * 0.32);
    }
    this.boardObjects.push(graphics);
  }

  private buildKeypad(metrics: BoardMetrics): void {
    const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "back", "0", "ok"];
    const cols = 3;
    const rows = 4;
    const gap = metrics.optionGap;
    const keyW = Math.min(96, (metrics.optionsW - gap * (cols - 1)) / cols);
    const keyH = Math.max(20, Math.min(56, (metrics.optionsH - gap * (rows - 1)) / rows));
    const gridW = cols * keyW + (cols - 1) * gap;
    const gridH = rows * keyH + (rows - 1) * gap;
    const left = metrics.width / 2 - gridW / 2;
    const top = metrics.optionsY + (metrics.optionsH - gridH) / 2;

    keys.forEach((key, index) => {
      const column = index % cols;
      const row = Math.floor(index / cols);
      const cx = left + column * (keyW + gap) + keyW / 2;
      const cy = top + row * (keyH + gap) + keyH / 2;
      const bg = this.add
        .rectangle(cx, cy, keyW, keyH, SURFACE, 1)
        .setStrokeStyle(2, EDGE, 1)
        .setInteractive({ useHandCursor: true });
      this.boardObjects.push(bg);
      bg.on("pointerdown", () => this.pressKey(key));
      bg.on("pointerover", () => {
        if (!this.canPlay()) return;
        this.focusIndex = index;
        this.drawKeyStates();
      });
      const label = key === "back" ? "\u232b" : key === "ok" ? "Jawab" : key;
      const size = key === "ok" ? Math.max(10, keyH * 0.24) : Math.max(14, keyH * 0.36);
      this.keyNodes.push({ bg, label: this.text(cx, cy, label, size, TEXT, 0.5, 0.5, true), key });
    });
  }

  private drawOptionStates(): void {
    const question = this.session.question;
    const answered = this.session.answered;
    const playing = this.session.phase === "playing" && !answered;
    const reveal = playing && (this.hintRemaining > 0 || this.session.cheats.reveal);

    this.optionNodes.forEach((node, index) => {
      let fill = SURFACE;
      let stroke = EDGE;
      let width = 2;
      let color = TEXT;
      let alpha = 1;

      if (answered) {
        if (index === question.answerIndex) {
          fill = SUCCESS_SOFT;
          stroke = SUCCESS;
          width = 3;
          color = TEXT_SUCCESS;
        } else if (answered.value === index && !answered.correct) {
          fill = DANGER_SOFT;
          stroke = DANGER;
          width = 3;
          color = TEXT_DANGER;
        } else {
          alpha = 0.45;
        }
      }
      if (reveal && index === question.answerIndex) {
        stroke = HINT;
        width = 3;
      }
      if (playing && index === this.focusIndex) {
        stroke = ACCENT;
        width = 3;
      }

      node.bg.setFillStyle(fill, 1).setStrokeStyle(width, stroke, 1).setAlpha(alpha);
      node.label.setColor(color).setAlpha(alpha);
      node.badge.setColor(color === TEXT ? TEXT_MUTED : color).setAlpha(alpha);
      if (playing) node.bg.setInteractive({ useHandCursor: true });
      else node.bg.disableInteractive();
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
      node.bg
        .setFillStyle(SURFACE, 1)
        .setStrokeStyle(focused ? 3 : 2, focused ? ACCENT : EDGE, 1)
        .setAlpha(enabled ? 1 : 0.4);
      node.label.setAlpha(enabled ? 1 : 0.5).setColor(node.key === "ok" ? TEXT_HINT : TEXT);
      if (enabled) node.bg.setInteractive({ useHandCursor: true });
      else node.bg.disableInteractive();
    });
  }

  private renderFeedback(): void {
    const text = this.feedbackText;
    if (!text) return;
    const question = this.session.question;
    const answered = this.session.answered;
    let message: string;
    let color = TEXT_MUTED;

    if (this.session.phase === "over") {
      message = this.session.winner === "win" ? "Level tuntas." : "Permainan selesai.";
    } else if (answered) {
      if (answered.skipped) {
        message = "Soal dilewati (cheat).";
      } else if (answered.correct) {
        message = `Benar! ${answerText(question)}`;
        color = TEXT_SUCCESS;
      } else {
        message = `Belum tepat${answered.protected ? " (nyawa dilindungi cheat)" : ""}. Jawaban: ${answerText(question)}`;
        color = TEXT_DANGER;
      }
    } else if (this.session.cheats.reveal) {
      message = "Cheat: jawaban disorot.";
      color = TEXT_HINT;
    } else if (this.hintRemaining > 0) {
      message = `Hint: ${question.hint}`;
      color = TEXT_HINT;
    } else if (question.type === "write") {
      message = "Ketik angkanya, lalu tekan Jawab.";
    } else {
      message = "Pilih jawaban yang benar.";
    }
    text.setText(message).setColor(color);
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

import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  ELEMENTS,
  ELEMENT_BY_SYMBOL,
  FAMILIES,
  KIND_LABELS,
  answerText,
  moveCursor,
  type PqElement,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { PqSession, type PqCheatAction, type PqResult } from "./session";

const UI_FONT = "'Inter', 'Segoe UI', system-ui, sans-serif";
const CELL_TEXT = "#1f2937";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0b1120;
const SURFACE = tokenColor("color-surface", "dark") ?? 0x171b23;
const SURFACE_MUTED = tokenColor("color-surface-muted", "dark") ?? 0x22262e;
const EDGE = tokenColor("color-border", "dark") ?? 0x2b3340;
const SUCCESS = tokenColor("color-success", "dark") ?? 0x3ecf8e;
const WARNING = tokenColor("color-warning", "dark") ?? 0xf59e0b;
const DANGER = tokenColor("color-danger", "dark") ?? 0xf87171;
const ACCENT = tokenColor("accent", "dark") ?? 0xec4899;
const TEXT = tokenValue("color-text", "dark") || "#e5e7eb";
const TEXT_MUTED = tokenValue("color-text-muted", "dark") || "#94a3b8";
const SUCCESS_TEXT = tokenValue("color-success", "dark") || "#3ecf8e";
const WARNING_TEXT = tokenValue("color-warning", "dark") || "#f59e0b";
const DANGER_TEXT = tokenValue("color-danger", "dark") || "#f87171";

interface CellView {
  rect: Phaser.GameObjects.Rectangle;
  symbol: Phaser.GameObjects.Text;
  number: Phaser.GameObjects.Text;
}

interface OptionView {
  container: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Rectangle;
  label: Phaser.GameObjects.Text;
  hotkey: Phaser.GameObjects.Text;
}

export interface PeriodicQuizSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
  onLevels: () => void;
}

function hexColor(hex: string): number {
  return Number.parseInt(hex.replace("#", ""), 16);
}

/** Phaser view for Periodic Quiz; rules live in logic.ts and session.ts. */
export class PeriodicQuizScene extends Phaser.Scene {
  readonly session: PqSession;

  private readonly shell: GameShell;
  private readonly hooks: PeriodicQuizSceneHooks;
  private ready = false;
  private padsVisible = false;
  private wasBlocked = false;
  private layoutKey = "";

  private titleText: Phaser.GameObjects.Text | null = null;
  private kindText: Phaser.GameObjects.Text | null = null;
  private promptText: Phaser.GameObjects.Text | null = null;
  private feedbackText: Phaser.GameObjects.Text | null = null;
  private focusText: Phaser.GameObjects.Text | null = null;
  private secsText: Phaser.GameObjects.Text | null = null;
  private timerBg: Phaser.GameObjects.Rectangle | null = null;
  private timerFill: Phaser.GameObjects.Rectangle | null = null;

  private readonly cellViews = new Map<string, CellView>();
  private readonly optionViews: OptionView[] = [];
  private placeholderLanthanides: Phaser.GameObjects.Text | null = null;
  private placeholderActinides: Phaser.GameObjects.Text | null = null;

  private cursor = "H";
  private optionFocus = 0;
  private resultTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, hooks: PeriodicQuizSceneHooks) {
    super("periodic-quiz");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new PqSession({
      onHud: () => this.handleChange(),
      onFinish: (result) => this.handleFinish(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);

    this.titleText = this.add.text(0, 0, "", { fontFamily: UI_FONT, fontSize: "13px", color: TEXT });
    this.kindText = this.add.text(0, 0, "", { fontFamily: UI_FONT, fontSize: "10px", color: TEXT_MUTED });
    this.promptText = this.add
      .text(0, 0, "", { fontFamily: UI_FONT, fontSize: "18px", color: TEXT, align: "center", fontStyle: "bold" })
      .setOrigin(0.5, 0);
    this.feedbackText = this.add
      .text(0, 0, "", { fontFamily: UI_FONT, fontSize: "12px", color: TEXT_MUTED, align: "center" })
      .setOrigin(0.5, 0);
    this.focusText = this.add
      .text(0, 0, "", { fontFamily: UI_FONT, fontSize: "11px", color: TEXT_MUTED, align: "center" })
      .setOrigin(0.5, 0);
    this.secsText = this.add.text(0, 0, "", { fontFamily: UI_FONT, fontSize: "11px", color: TEXT_MUTED });
    this.timerBg = this.add.rectangle(0, 0, 10, 8, SURFACE_MUTED).setOrigin(0, 0.5);
    this.timerFill = this.add.rectangle(0, 0, 10, 8, SUCCESS).setOrigin(0, 0.5);

    for (const element of ELEMENTS) this.createCell(element);
    this.placeholderLanthanides = this.add
      .text(0, 0, "57-71", { fontFamily: UI_FONT, fontSize: "6px", color: TEXT_MUTED })
      .setOrigin(0.5);
    this.placeholderActinides = this.add
      .text(0, 0, "89-103", { fontFamily: UI_FONT, fontSize: "6px", color: TEXT_MUTED })
      .setOrigin(0.5);

    for (let index = 0; index < 4; index += 1) this.optionViews.push(this.createOption(index));

    this.padsVisible = window.matchMedia?.("(pointer: coarse)").matches ?? false;
    this.shell.setPadsVisible(this.padsVisible);
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.resultTimer?.remove(false);
      this.resultTimer = null;
      this.input.keyboard?.removeAllListeners();
    });

    this.ready = true;
    this.handleChange();
  }

  update(): void {
    const blocked = this.shell.isPaused() || this.shell.isDialogOpen();
    if (blocked !== this.wasBlocked) {
      this.wasBlocked = blocked;
      this.handleChange();
    }
    this.session.setSuspended(blocked);
    this.session.tick();
    this.readPad();
    this.drawTimer();
  }

  /* ------------------------- controls for index.ts ------------------------- */

  setPaused(paused: boolean): void {
    this.session.setSuspended(paused);
    if (paused) {
      this.scene.pause();
      return;
    }
    for (const control of ["pick", "hint", "levels", "next", "up", "down", "left", "right"]) {
      this.shell.consumePress(0, control);
    }
    this.scene.resume();
  }

  restartLevel(): void {
    for (const name of ["result", "help", "cheats", "levels"]) this.shell.hideDialog(name);
    this.resultTimer?.remove(false);
    this.resultTimer = null;
    this.session.restart();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.resultTimer?.remove(false);
    this.resultTimer = null;
    this.session.nextLevel();
  }

  startLevel(index: number): void {
    this.shell.hideDialog("result");
    this.resultTimer?.remove(false);
    this.resultTimer = null;
    this.session.startLevel(index);
  }

  hint(): boolean {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return false;
    return this.session.showHint();
  }

  runCheat(action: PqCheatAction): boolean {
    if (this.shell.isPaused()) return false;
    return this.session.runCheat(action);
  }

  /* -------------------------------- rendering ------------------------------ */

  private handleChange(): void {
    if (!this.ready) return;
    this.render();
    const key = this.currentLayoutKey();
    if (key !== this.layoutKey) {
      this.layoutKey = key;
      this.layout();
    }
    this.updateHud();
  }

  private currentLayoutKey(): string {
    const question = this.session.question;
    return [
      this.session.levelIndex,
      this.session.questionIndex,
      this.session.phase,
      question?.kind ?? "",
      question?.prompt ?? "",
      question?.options?.join("~") ?? "",
      this.session.hintVisible ? "hint" : "",
      this.padsVisible ? "pad" : "",
    ].join("|");
  }

  private render(): void {
    const session = this.session;
    const question = session.question;
    this.titleText?.setText(`Level ${session.levelIndex} \u00b7 ${session.level.name}`);
    this.kindText?.setText(question ? KIND_LABELS[question.kind] : "");
    if (session.phase === "over") {
      this.promptText?.setText(session.cleared ? "Level cleared!" : "Out of lives.");
    } else {
      this.promptText?.setText(question?.prompt ?? "");
    }
    this.renderTable();
    this.renderOptions();
    this.renderFocus();
    this.renderFeedback();
  }

  private renderTable(): void {
    const session = this.session;
    const question = session.question;
    const find = question?.kind === "find";
    const asking = session.phase === "ask";
    const revealing = session.phase === "reveal";

    for (const element of ELEMENTS) {
      const view = this.cellViews.get(element.symbol);
      if (!view) continue;
      view.rect.setFillStyle(hexColor(FAMILIES[element.family].color), 1);

      let stroke = 0x000000;
      let strokeAlpha = 0.12;
      let strokeWidth = 1;
      let alpha = 1;

      if (element.symbol === this.cursor) {
        stroke = ACCENT;
        strokeAlpha = 1;
        strokeWidth = 2;
      }
      if (find && question && revealing) {
        if (element.symbol === question.answer) {
          stroke = SUCCESS;
          strokeAlpha = 1;
          strokeWidth = 2;
        } else if (session.lastGood === false && session.picked === element.symbol) {
          stroke = DANGER;
          strokeAlpha = 1;
          strokeWidth = 2;
          alpha = 0.75;
        }
      }
      if (find && question && asking) {
        if ((session.hintVisible || session.revealAnswer) && element.symbol === question.answer) {
          stroke = ACCENT;
          strokeAlpha = 1;
          strokeWidth = 2;
        }
        if (session.fifty?.row === element.row) {
          stroke = WARNING;
          strokeAlpha = 1;
          strokeWidth = 2;
        }
      }

      view.rect.setStrokeStyle(strokeWidth, stroke, strokeAlpha).setAlpha(alpha);
      view.symbol.setAlpha(alpha);
      view.number.setAlpha(alpha * 0.72);
    }
  }

  private renderOptions(): void {
    const session = this.session;
    const question = session.question;
    if (!question || question.kind === "find") {
      for (const view of this.optionViews) view.container.setVisible(false);
      return;
    }
    const item = question;
    const asking = session.phase === "ask";
    const revealing = session.phase === "reveal";

    this.optionViews.forEach((view, index) => {
      const option = item.options?.[index];
      if (option === undefined) {
        view.container.setVisible(false);
        return;
      }
      const hidden = asking && session.fifty?.hidden.includes(index) === true;
      view.container.setVisible(!hidden);
      if (view.label.text !== option) view.label.setText(option);

      let stroke = EDGE;
      let strokeWidth = 1;
      let fill = SURFACE;
      let fillAlpha = 1;
      let labelColor = TEXT;
      let alpha = 1;

      if (asking) {
        if (index === this.optionFocus) {
          stroke = ACCENT;
          strokeWidth = 2;
        }
        if ((session.hintVisible || session.revealAnswer) && option === item.answer) {
          stroke = WARNING;
          strokeWidth = 3;
          labelColor = WARNING_TEXT;
        }
      } else if (revealing) {
        if (option === item.answer) {
          stroke = SUCCESS;
          strokeWidth = 2;
          fill = SUCCESS;
          fillAlpha = 0.18;
          labelColor = SUCCESS_TEXT;
        } else if (session.picked === index) {
          stroke = DANGER;
          strokeWidth = 2;
          fill = DANGER;
          fillAlpha = 0.18;
          labelColor = DANGER_TEXT;
        } else {
          alpha = 0.45;
        }
      } else {
        alpha = 0.5;
      }

      view.bg.setFillStyle(fill, fillAlpha).setStrokeStyle(strokeWidth, stroke);
      view.container.setAlpha(alpha);
      view.label.setColor(labelColor);
      view.hotkey.setColor(labelColor);
    });
  }

  private renderFocus(): void {
    const question = this.session.question;
    if (!question || question.kind !== "find" || this.session.phase === "over") {
      this.focusText?.setVisible(false);
      return;
    }
    const element = ELEMENT_BY_SYMBOL.get(this.cursor);
    this.focusText?.setVisible(true);
    if (element) {
      this.focusText?.setText(`${element.symbol} ${element.name} \u00b7 #${element.number} \u00b7 ${FAMILIES[element.family].label}`);
    }
  }

  private renderFeedback(): void {
    const feedback = this.feedbackText;
    if (!feedback) return;
    const session = this.session;
    const question = session.question;
    feedback.setColor(TEXT_MUTED);
    if (session.phase === "ask" && question) {
      if (session.hintVisible) {
        feedback.setText(`Hint: ${question.hint}`).setColor(WARNING_TEXT);
      } else if (question.kind === "find") {
        feedback.setText("Tap a cell, or steer with arrows / D-pad and press Enter.");
      } else {
        feedback.setText("Pick an option (keys 1-4).");
      }
      return;
    }
    if (session.phase === "reveal" && question) {
      const extra = question.explanation ? ` ${question.explanation}` : "";
      if (session.lastSkipped) {
        feedback.setText(`Skipped - no penalty, no point.${extra}`);
      } else if (session.lastTimeout) {
        feedback.setText(`Time is up - it was ${answerText(question)}.${extra}`).setColor(DANGER_TEXT);
      } else if (session.lastGood) {
        feedback.setText(`Correct!${extra}`).setColor(SUCCESS_TEXT);
      } else {
        feedback.setText(`Wrong - it was ${answerText(question)}.${extra}`).setColor(DANGER_TEXT);
      }
      return;
    }
    if (session.phase === "over") {
      feedback
        .setText(session.cleared ? "Choose the next level." : "Retry the level or open the level list.")
        .setColor(session.cleared ? SUCCESS_TEXT : DANGER_TEXT);
    }
  }

  private drawTimer(): void {
    if (!this.timerFill) return;
    const active = this.session.phase === "ask";
    const ratio = active ? Math.max(0, Math.min(1, this.session.remainingMs / this.session.timeLimitMs)) : 0;
    this.timerFill.setScale(ratio, 1);
    this.timerFill.setFillStyle(ratio > 0.6 ? SUCCESS : ratio > 0.3 ? WARNING : DANGER);
    this.timerFill.setAlpha(active ? 1 : 0.35);
    this.secsText?.setText(active ? `${this.session.remainingSec}s` : "\u2013");
  }

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip("level", String(session.levelIndex));
    this.shell.setChip(
      "question",
      session.phase === "over" ? "\u2013" : `${Math.min(session.questionIndex + 1, session.total)}/${session.total}`,
    );
    this.shell.setChip("score", String(session.correct));
    this.shell.setChip("lives", String(session.lives));
    this.shell.setChip("best", String(session.bestScore));
    this.shell.setChip("time", session.phase === "ask" ? `${session.remainingSec}s` : "\u2013");
    this.shell.setChip("status", this.statusLabel());
  }

  private statusLabel(): string {
    const session = this.session;
    if (session.phase === "over") return session.cleared ? "Cleared" : "Out of lives";
    if (session.phase === "reveal") {
      if (session.lastSkipped) return "Skipped";
      if (session.lastTimeout) return "Time up";
      return session.lastGood ? "Correct" : "Missed";
    }
    if (session.hintVisible) return "Hint";
    return "Answer now";
  }

  /* --------------------------------- layout -------------------------------- */

  private layout(): void {
    if (!this.ready) return;
    const width = this.scale.width;
    const height = this.scale.height;
    const padBand = this.padsVisible ? Math.min(150, Math.max(84, height * 0.17)) : 12;
    const usable = Math.max(240, height - padBand - 12);
    const margin = Math.max(8, Math.min(24, width * 0.03));
    const contentWidth = Math.max(200, Math.min(width - margin * 2, 760));
    const left = width / 2 - contentWidth / 2;
    const center = width / 2;

    const small = Math.round(Math.max(9, Math.min(13, contentWidth * 0.019)));
    const promptSize = Math.round(Math.max(14, Math.min(22, contentWidth * 0.03)));
    const optionSize = Math.round(Math.max(12, Math.min(16, contentWidth * 0.022)));
    const feedbackSize = Math.round(Math.max(10, Math.min(14, contentWidth * 0.02)));

    this.titleText?.setFontSize(small + 1);
    this.kindText?.setFontSize(Math.max(8, small - 2));
    this.promptText?.setFontSize(promptSize).setWordWrapWidth(Math.max(160, contentWidth - 12));
    this.feedbackText?.setFontSize(feedbackSize).setWordWrapWidth(Math.max(160, contentWidth - 12));
    this.focusText?.setFontSize(small);
    this.secsText?.setFontSize(small);

    const question = this.session.question;
    const showOptions = question !== null && question.kind !== "find";
    const columns = contentWidth >= 340 ? 2 : 1;
    const optionGap = 8;
    const optionWidth = columns === 2 ? (contentWidth - optionGap) / 2 : contentWidth;
    const optionHeight = Math.max(40, Math.min(58, usable * 0.075));
    const optionRows = showOptions ? Math.ceil(4 / columns) : 0;
    const optionsHeight = showOptions ? optionRows * optionHeight + (optionRows - 1) * optionGap : 0;
    const focusHeight = showOptions ? 0 : (this.focusText?.height ?? 14);

    for (const view of this.optionViews) {
      view.bg.setSize(optionWidth, optionHeight);
      view.label.setFontSize(optionSize).setWordWrapWidth(Math.max(80, optionWidth - 28));
      view.hotkey.setFontSize(Math.max(9, small - 2));
      view.label.setPosition(0, 1);
      view.hotkey.setPosition(-optionWidth / 2 + 9, -optionHeight / 2 + 7).setOrigin(0, 0);
    }

    const gap = Math.max(1, Math.min(3, contentWidth * 0.003));
    const rowCount = 10;
    const titleHeight = this.titleText?.height ?? 14;
    const kindHeight = this.kindText?.height ?? 10;
    const promptHeight = this.promptText?.height ?? 20;
    const feedbackHeight = this.feedbackText?.height ?? 16;
    const fixed =
      titleHeight +
      6 +
      8 +
      8 +
      kindHeight +
      4 +
      promptHeight +
      10 +
      optionsHeight +
      (showOptions ? 10 : 6) +
      focusHeight +
      feedbackHeight;
    const tableBudget = Math.max(90, usable - fixed - 18);
    const cellHeight = Math.max(9, Math.min(30, (tableBudget - (rowCount - 1) * gap) / rowCount));
    const cellWidth = Math.max(9, Math.min(cellHeight * 1.5, (contentWidth - 17 * gap) / 18));
    const tableWidth = cellWidth * 18 + gap * 17;
    const tableHeight = cellHeight * rowCount + gap * (rowCount - 1);
    const tableLeft = center - tableWidth / 2;

    const total = fixed + tableHeight;
    let y = Math.max(8, (usable - total) / 2);

    this.titleText?.setPosition(left, y).setOrigin(0, 0);
    y += titleHeight + 6;

    const barWidth = Math.max(80, contentWidth - 42);
    this.timerBg?.setPosition(left, y + 4).setSize(barWidth, 8);
    this.timerFill?.setPosition(left, y + 4).setSize(barWidth, 8);
    this.secsText?.setPosition(left + contentWidth, y + 4).setOrigin(1, 0.5);
    y += 8 + 8;

    this.kindText?.setPosition(center, y).setOrigin(0.5, 0);
    y += kindHeight + 4;

    this.promptText?.setPosition(center, y);
    y += promptHeight + 10;

    const symbolSize = Math.max(5, Math.min(14, cellWidth * 0.36));
    const numberSize = Math.max(4, Math.min(8, cellWidth * 0.2));
    for (const element of ELEMENTS) {
      const view = this.cellViews.get(element.symbol);
      if (!view) continue;
      const x = tableLeft + (element.col - 1) * (cellWidth + gap);
      const cellY = y + (element.row - 1) * (cellHeight + gap);
      view.rect.setPosition(x + cellWidth / 2, cellY + cellHeight / 2).setSize(cellWidth, cellHeight);
      view.symbol.setPosition(x + cellWidth / 2, cellY + cellHeight / 2 + cellHeight * 0.08).setFontSize(symbolSize);
      view.number.setPosition(x + 2, cellY + 1).setFontSize(numberSize);
    }
    const lanthanideX = tableLeft + 2 * (cellWidth + gap);
    this.placeholderLanthanides
      ?.setPosition(lanthanideX + cellWidth / 2, y + 5 * (cellHeight + gap) + cellHeight / 2)
      .setFontSize(numberSize);
    this.placeholderActinides
      ?.setPosition(lanthanideX + cellWidth / 2, y + 6 * (cellHeight + gap) + cellHeight / 2)
      .setFontSize(numberSize);
    y += tableHeight + 10;

    if (showOptions) {
      this.optionViews.forEach((view, index) => {
        if (!view.container.visible) return;
        const row = Math.floor(index / columns);
        const column = index % columns;
        const x = columns === 2 ? center + (column === 0 ? -optionGap / 2 - optionWidth / 2 : optionGap / 2 + optionWidth / 2) : center;
        view.container.setPosition(x, y + row * (optionHeight + optionGap) + optionHeight / 2);
      });
      y += optionsHeight + 10;
    } else {
      this.focusText?.setPosition(center, y);
      y += focusHeight + 6;
    }

    this.feedbackText?.setPosition(center, y);
  }

  /* --------------------------------- widgets ------------------------------- */

  private createCell(element: PqElement): void {
    const rect = this.add
      .rectangle(0, 0, 10, 10, hexColor(FAMILIES[element.family].color))
      .setStrokeStyle(1, 0x000000, 0.12)
      .setInteractive({ useHandCursor: true });
    const symbol = this.add
      .text(0, 0, element.symbol, { fontFamily: UI_FONT, fontSize: "10px", color: CELL_TEXT, fontStyle: "bold" })
      .setOrigin(0.5);
    const number = this.add
      .text(0, 0, String(element.number), { fontFamily: UI_FONT, fontSize: "6px", color: CELL_TEXT })
      .setOrigin(0, 0)
      .setAlpha(0.72);
    rect.on("pointerover", () => {
      if (this.cursor === element.symbol) return;
      this.cursor = element.symbol;
      this.renderTable();
      this.renderFocus();
    });
    rect.on("pointerdown", () => this.chooseElement(element.symbol));
    this.cellViews.set(element.symbol, { rect, symbol, number });
  }

  private createOption(index: number): OptionView {
    const bg = this.add.rectangle(0, 0, 10, 10, SURFACE).setStrokeStyle(1, EDGE);
    const label = this.add
      .text(0, 0, "", { fontFamily: UI_FONT, fontSize: "15px", color: TEXT, align: "center" })
      .setOrigin(0.5);
    const hotkey = this.add
      .text(0, 0, String(index + 1), { fontFamily: UI_FONT, fontSize: "10px", color: TEXT_MUTED })
      .setOrigin(0, 0);
    const container = this.add.container(0, 0, [bg, label, hotkey]);
    bg.setInteractive({ useHandCursor: true }).on("pointerdown", () => this.chooseOption(index));
    return { container, bg, label, hotkey };
  }

  /* ---------------------------------- input -------------------------------- */

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    keyboard.on("keydown", (event: KeyboardEvent) => this.handleKey(event));
    for (const code of ["SPACE", "UP", "DOWN", "LEFT", "RIGHT"]) keyboard.addCapture(code);
  }

  private handleKey(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    const key = event.key;
    const lower = key.length === 1 ? key.toLowerCase() : key;
    if (target instanceof HTMLElement && target.closest("button") && (key === "Enter" || key === " ")) return;

    if (lower === "h" || key === "?") {
      event.preventDefault();
      this.toggleHelp();
      return;
    }
    if (lower === "c") {
      event.preventDefault();
      this.toggleCheats();
      return;
    }
    if (lower === "r") {
      event.preventDefault();
      this.restartLevel();
      return;
    }
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;

    const session = this.session;
    const question = session.question;
    if (session.phase === "reveal") {
      if (key === " " || key === "Enter") {
        event.preventDefault();
        session.advance();
      }
      return;
    }
    if (session.phase !== "ask" || !question) return;

    if (question.kind === "find") {
      const directions: Record<string, readonly [number, number]> = {
        ArrowLeft: [-1, 0],
        ArrowRight: [1, 0],
        ArrowUp: [0, -1],
        ArrowDown: [0, 1],
      };
      const direction = directions[key];
      if (direction) {
        event.preventDefault();
        this.cursor = moveCursor(this.cursor, direction[0], direction[1]);
        this.renderTable();
        this.renderFocus();
        return;
      }
      if (key === "Enter" || key === " ") {
        event.preventDefault();
        this.chooseElement(this.cursor);
      }
      return;
    }

    if (/^[1-4]$/.test(key)) {
      event.preventDefault();
      this.chooseOption(Number(key) - 1);
      return;
    }
    if (key === "ArrowLeft" || key === "ArrowUp" || key === "ArrowRight" || key === "ArrowDown") {
      event.preventDefault();
      const step = key === "ArrowLeft" || key === "ArrowUp" ? -1 : 1;
      this.optionFocus = (this.optionFocus + step + 4) % 4;
      this.renderOptions();
      return;
    }
    if (key === "Enter" || key === " ") {
      event.preventDefault();
      this.chooseOption(this.optionFocus);
    }
  }

  private readPad(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    const seat = 0;
    if (this.shell.consumePress(seat, "up")) this.padDirection(0, -1);
    if (this.shell.consumePress(seat, "down")) this.padDirection(0, 1);
    if (this.shell.consumePress(seat, "left")) this.padDirection(-1, 0);
    if (this.shell.consumePress(seat, "right")) this.padDirection(1, 0);
    if (this.shell.consumePress(seat, "pick")) this.padPick();
    if (this.shell.consumePress(seat, "hint")) this.session.showHint();
    if (this.shell.consumePress(seat, "levels")) this.hooks.onLevels();
    if (this.shell.consumePress(seat, "next")) this.session.advance();
  }

  private padDirection(dx: number, dy: number): void {
    const session = this.session;
    if (session.phase !== "ask") return;
    if (session.question?.kind === "find") {
      this.cursor = moveCursor(this.cursor, dx, dy);
      this.renderTable();
      this.renderFocus();
      return;
    }
    const step = dx < 0 || dy < 0 ? -1 : 1;
    this.optionFocus = (this.optionFocus + step + 4) % 4;
    this.renderOptions();
  }

  private padPick(): void {
    if (this.session.question?.kind === "find") this.chooseElement(this.cursor);
    else this.chooseOption(this.optionFocus);
  }

  private chooseElement(symbol: string): void {
    this.cursor = symbol;
    this.renderTable();
    this.renderFocus();
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (this.session.phase !== "ask" || this.session.question?.kind !== "find") return;
    this.session.answer(symbol);
  }

  private chooseOption(index: number): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (this.session.phase !== "ask" || this.session.question?.kind === "find") return;
    if (this.session.fifty?.hidden.includes(index)) return;
    this.optionFocus = index;
    this.session.answer(index);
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

  /* --------------------------------- results ------------------------------- */

  private handleFinish(result: PqResult): void {
    this.resultTimer?.remove(false);
    this.resultTimer = this.time.delayedCall(450, () => {
      this.resultTimer = null;
      if (!this.session.over || this.session.levelIndex !== result.level) return;
      const title = result.cleared
        ? result.endless
          ? `Endless ${result.level} cleared!`
          : result.level >= CAMPAIGN_LEVELS
            ? "Campaign complete!"
            : `Level ${result.level} cleared!`
        : "Out of lives";
      const parts = [`Score ${result.correct}`, `Answered ${result.answered}`, `Lives ${result.lives}`];
      if (result.cheated) parts.push("Cheats used");
      const actions: DialogAction[] = [{ label: "Retry level", onClick: () => this.restartLevel() }];
      if (result.cleared) {
        actions.push({
          label: result.endless ? "Next endless pack" : `Next: Level ${result.level + 1}`,
          variant: "primary",
          onClick: () => this.nextLevel(),
        });
      }
      actions.push({ label: "Levels", onClick: () => this.hooks.onLevels() });
      this.shell.showDialog("result", {
        title,
        body: `${parts.join(" \u00b7 ")}.`,
        actions,
      });
    });
  }
}

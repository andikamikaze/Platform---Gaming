import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import { CAMPAIGN_LEVELS, flagDesign, type FlagDesign, type GqQuestion } from "./logic";
import { GqSession, type GqCheatAction, type GqPhase, type GqResult } from "./session";

const UI_FONT = "'Inter', 'Segoe UI', system-ui, sans-serif";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0b1120;
const SURFACE = tokenColor("color-surface", "dark") ?? 0x171b23;
const SURFACE_MUTED = tokenColor("color-surface-muted", "dark") ?? 0x22262e;
const EDGE = tokenColor("color-border", "dark") ?? 0x2b3340;
const SUCCESS = tokenColor("color-success", "dark") ?? 0x3ecf8e;
const WARNING = tokenColor("color-warning", "dark") ?? 0xf59e0b;
const DANGER = tokenColor("color-danger", "dark") ?? 0xf87171;
const TEXT = tokenValue("color-text", "dark") || "#e5e7eb";
const TEXT_MUTED = tokenValue("color-text-muted", "dark") || "#94a3b8";
const SUCCESS_TEXT = tokenValue("color-success", "dark") || "#3ecf8e";
const WARNING_TEXT = tokenValue("color-warning", "dark") || "#f59e0b";
const DANGER_TEXT = tokenValue("color-danger", "dark") || "#f87171";

interface OptionButton {
  container: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Rectangle;
  label: Phaser.GameObjects.Text;
  hotkey: Phaser.GameObjects.Text;
}

export interface GeographyQuizSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

function hexColor(hex: string): number {
  return Number.parseInt(hex.replace("#", ""), 16);
}

/** Phaser view for Geography Quiz; rules live in logic.ts and session.ts. */
export class GeographyQuizScene extends Phaser.Scene {
  readonly session: GqSession;

  private readonly shell: GameShell;
  private readonly hooks: GeographyQuizSceneHooks;
  private ready = false;
  private padsVisible = false;
  private wasBlocked = false;

  private titleText: Phaser.GameObjects.Text | null = null;
  private metaText: Phaser.GameObjects.Text | null = null;
  private secsText: Phaser.GameObjects.Text | null = null;
  private promptText: Phaser.GameObjects.Text | null = null;
  private feedbackText: Phaser.GameObjects.Text | null = null;
  private timerBg: Phaser.GameObjects.Rectangle | null = null;
  private timerFill: Phaser.GameObjects.Rectangle | null = null;
  private flagGraphics: Phaser.GameObjects.Graphics | null = null;
  private readonly optionButtons: OptionButton[] = [];
  private resultTimer: Phaser.Time.TimerEvent | null = null;

  private flagX = 0;
  private flagY = 0;
  private flagWidth = 0;

  constructor(shell: GameShell, hooks: GeographyQuizSceneHooks) {
    super("geography-quiz");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new GqSession({
      onHud: () => this.handleChange(),
      onFinish: (result) => this.handleFinish(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);

    this.titleText = this.add.text(0, 0, "", { fontFamily: UI_FONT, fontSize: "13px", color: TEXT });
    this.metaText = this.add.text(0, 0, "", { fontFamily: UI_FONT, fontSize: "11px", color: TEXT_MUTED });
    this.secsText = this.add.text(0, 0, "", { fontFamily: UI_FONT, fontSize: "11px", color: TEXT_MUTED });
    this.promptText = this.add
      .text(0, 0, "", { fontFamily: UI_FONT, fontSize: "20px", color: TEXT, align: "center", fontStyle: "bold" })
      .setOrigin(0.5, 0);
    this.feedbackText = this.add
      .text(0, 0, "", { fontFamily: UI_FONT, fontSize: "12px", color: TEXT_MUTED, align: "center" })
      .setOrigin(0.5, 0);
    this.timerBg = this.add.rectangle(0, 0, 10, 8, SURFACE_MUTED).setOrigin(0, 0.5);
    this.timerFill = this.add.rectangle(0, 0, 10, 8, SUCCESS).setOrigin(0, 0.5);
    this.flagGraphics = this.add.graphics();

    for (let index = 0; index < 4; index += 1) {
      this.optionButtons.push(this.createOptionButton(index));
    }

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
    for (const control of ["hint", "next"]) this.shell.consumePress(0, control);
    this.scene.resume();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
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

  hint(): boolean {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return false;
    return this.session.hint();
  }

  runCheat(action: GqCheatAction): boolean {
    if (this.shell.isPaused()) return false;
    return this.session.runCheat(action);
  }

  /* -------------------------------- rendering ------------------------------ */

  private handleChange(): void {
    if (!this.ready) return;
    this.render();
    this.layout();
    this.updateHud();
  }

  private render(): void {
    const session = this.session;
    const item = session.question;
    const phase = session.phase;

    this.titleText?.setText(`Level ${session.levelIndex} \u00b7 ${session.level.name}`);
    this.metaText?.setText(
      `${session.level.topic} \u00b7 Pass ${session.passMark}/${session.total}${session.level.endless ? " \u00b7 Endless" : ""}`,
    );

    this.promptText?.setText(phase === "over" ? "Level selesai." : (item?.prompt ?? ""));

    this.renderOptions(item, phase);
    this.renderFeedback(item, phase);
  }

  private renderOptions(item: GqQuestion | null, phase: GqPhase): void {
    this.optionButtons.forEach((button, index) => {
      const option = item?.options[index];
      if (option === undefined) {
        button.container.setVisible(false);
        return;
      }
      button.container.setVisible(true);
      button.label.setText(option);

      const isAnswer = item !== null && option === item.answer;
      let stroke = EDGE;
      let strokeWidth = 1;
      let fill = SURFACE;
      let fillAlpha = 1;
      let labelColor = TEXT;
      let alpha = 1;

      if (phase === "reveal") {
        if (isAnswer) {
          stroke = SUCCESS;
          strokeWidth = 2;
          fill = SUCCESS;
          fillAlpha = 0.18;
          labelColor = SUCCESS_TEXT;
        } else if (this.session.picked === index) {
          stroke = DANGER;
          strokeWidth = 2;
          fill = DANGER;
          fillAlpha = 0.18;
          labelColor = DANGER_TEXT;
        } else {
          alpha = 0.45;
        }
      } else if (phase === "ask") {
        if (this.session.hintVisible && isAnswer) {
          stroke = WARNING;
          strokeWidth = 3;
          labelColor = WARNING_TEXT;
        }
      } else {
        alpha = 0.5;
      }

      button.bg.setFillStyle(fill, fillAlpha).setStrokeStyle(strokeWidth, stroke);
      button.container.setAlpha(alpha);
      button.label.setColor(labelColor);
      button.hotkey.setColor(labelColor);
      if (button.bg.input) button.bg.input.enabled = phase === "ask";
    });
  }

  private renderFeedback(item: GqQuestion | null, phase: GqPhase): void {
    const feedback = this.feedbackText;
    if (!feedback) return;
    feedback.setColor(TEXT_MUTED);
    if (phase === "ask") {
      if (this.session.hintVisible && item) {
        feedback.setText(`Hint: ${item.hint}`).setColor(WARNING_TEXT);
      } else {
        feedback.setText("Pick an answer before the timer runs out!");
      }
      return;
    }
    if (phase === "reveal" && item) {
      const prefix =
        this.session.picked === null
          ? `Out of time - answer: ${item.answer}.`
          : this.session.lastGood
            ? "Correct!"
            : `Wrong - answer: ${item.answer}.`;
      feedback
        .setText(`${prefix} ${item.explain}`)
        .setColor(this.session.lastGood ? SUCCESS_TEXT : DANGER_TEXT);
      return;
    }
    feedback
      .setText(this.session.passed ? "Level cleared. Choose the next level." : "Not passed. Try the level again.")
      .setColor(this.session.passed ? SUCCESS_TEXT : DANGER_TEXT);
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
    this.shell.setChip("pass", String(session.passMark));
    this.shell.setChip("time", session.phase === "ask" ? `${session.remainingSec}s` : "\u2013");
    this.shell.setChip("best", session.bestLevel > 0 ? `LV ${session.bestLevel}` : "\u2014");
    this.shell.setChip("status", this.statusLabel());
  }

  private statusLabel(): string {
    if (this.session.phase === "over") return this.session.passed ? "Passed" : "Failed";
    if (this.session.phase === "reveal") {
      if (this.session.picked === null) return "Time up";
      return this.session.lastGood ? "Correct" : "Missed";
    }
    if (this.session.hintVisible) return "Hint";
    return "Answer now";
  }

  /* --------------------------------- layout -------------------------------- */

  private layout(): void {
    if (!this.ready) return;
    const width = this.scale.width;
    const height = this.scale.height;
    const padBand = this.padsVisible ? Math.min(150, Math.max(84, height * 0.17)) : 12;
    const usable = Math.max(240, height - padBand - 12);
    const margin = Math.max(12, Math.min(24, width * 0.03));
    const contentWidth = Math.max(220, Math.min(width - margin * 2, 720));
    const left = width / 2 - contentWidth / 2;
    const right = left + contentWidth;
    const center = width / 2;

    const small = Math.round(Math.max(10, Math.min(13, contentWidth * 0.019)));
    const promptSize = Math.round(Math.max(15, Math.min(24, contentWidth * 0.032)));
    const optionSize = Math.round(Math.max(13, Math.min(17, contentWidth * 0.023)));
    const feedbackSize = Math.round(Math.max(11, Math.min(15, contentWidth * 0.021)));
    const optionGap = 8;
    const optionWidth = (contentWidth - optionGap) / 2;
    const optionHeight = Math.max(46, Math.min(64, usable * 0.085));
    const timerHeight = 8;
    this.flagWidth = Math.min(180, contentWidth * 0.4);

    this.titleText?.setFontSize(small + 1);
    this.metaText?.setFontSize(small);
    this.secsText?.setFontSize(small);
    this.promptText?.setFontSize(promptSize).setWordWrapWidth(Math.max(160, contentWidth - 16));
    this.feedbackText?.setFontSize(feedbackSize).setWordWrapWidth(Math.max(160, contentWidth - 16));

    for (const button of this.optionButtons) {
      button.label.setFontSize(optionSize);
      button.hotkey.setFontSize(Math.max(9, small - 1));
      this.sizeOption(button, optionWidth, optionHeight);
    }

    const titleHeight = Math.max(16, this.titleText?.height ?? 16, this.metaText?.height ?? 16);
    const promptHeight = this.promptText?.height ?? 0;
    const feedbackHeight = this.feedbackText?.height ?? 0;
    const design = flagDesign(this.session.question?.flag);
    const flagHeight = design ? this.flagWidth * (40 / 60) : 0;
    const rows = Math.ceil(Math.max(1, this.session.question?.options.length ?? 4) / 2);
    const optionsHeight = rows * optionHeight + (rows - 1) * optionGap;

    const total =
      titleHeight +
      8 +
      timerHeight +
      10 +
      promptHeight +
      (flagHeight > 0 ? 10 + flagHeight : 0) +
      12 +
      optionsHeight +
      10 +
      feedbackHeight;

    let y = Math.max(8, (usable - total) / 2);

    this.titleText?.setPosition(left, y + titleHeight / 2).setOrigin(0, 0.5);
    this.metaText?.setPosition(right, y + titleHeight / 2).setOrigin(1, 0.5);
    y += titleHeight + 8;

    const barWidth = Math.max(80, contentWidth - 46);
    this.timerBg?.setPosition(left, y + timerHeight / 2).setSize(barWidth, timerHeight);
    this.timerFill?.setPosition(left, y + timerHeight / 2).setSize(barWidth, timerHeight);
    this.secsText?.setPosition(right, y + timerHeight / 2).setOrigin(1, 0.5);
    y += timerHeight + 10;

    this.promptText?.setPosition(center, y);
    y += promptHeight;

    if (flagHeight > 0) {
      y += 10;
      this.flagX = center - this.flagWidth / 2;
      this.flagY = y;
      y += flagHeight;
    }

    y += 12;
    const firstRowTop = y;
    this.optionButtons.forEach((button, index) => {
      if (!button.container.visible) return;
      const row = Math.floor(index / 2);
      const column = index % 2;
      const x = center + (column === 0 ? -optionGap / 2 - optionWidth / 2 : optionGap / 2 + optionWidth / 2);
      button.container.setPosition(x, firstRowTop + row * (optionHeight + optionGap) + optionHeight / 2);
    });
    y += optionsHeight + 10;

    this.feedbackText?.setPosition(center, y);

    this.drawFlag(design);
  }

  private sizeOption(button: OptionButton, width: number, height: number): void {
    button.bg.setSize(width, height);
    button.label.setWordWrapWidth(Math.max(80, width - 24));
    button.label.setPosition(0, 2);
    button.hotkey.setPosition(-width / 2 + 9, -height / 2 + 8).setOrigin(0, 0);
  }

  private drawFlag(design: FlagDesign | null): void {
    const graphics = this.flagGraphics;
    if (!graphics) return;
    graphics.clear();
    if (!design) return;
    const width = this.flagWidth;
    const height = width * (40 / 60);
    const x = this.flagX;
    const y = this.flagY;
    const scaleX = width / 60;
    const scaleY = height / 40;

    graphics.fillStyle(hexColor(design.background), 1);
    graphics.fillRect(x, y, width, height);
    for (const item of design.rects) {
      graphics.fillStyle(hexColor(item.color), 1);
      graphics.fillRect(x + item.x * scaleX, y + item.y * scaleY, item.width * scaleX, item.height * scaleY);
    }
    for (const item of design.circles) {
      graphics.fillStyle(hexColor(item.color), 1);
      graphics.fillCircle(x + item.cx * scaleX, y + item.cy * scaleY, item.radius * Math.min(scaleX, scaleY));
    }
    graphics.lineStyle(1, EDGE, 1);
    graphics.strokeRect(x, y, width, height);
  }

  /* --------------------------------- widgets ------------------------------- */

  private createOptionButton(index: number): OptionButton {
    const bg = this.add.rectangle(0, 0, 10, 10, SURFACE).setStrokeStyle(1, EDGE);
    const label = this.add
      .text(0, 0, "", { fontFamily: UI_FONT, fontSize: "15px", color: TEXT, align: "center" })
      .setOrigin(0.5);
    const hotkey = this.add
      .text(0, 0, String(index + 1), { fontFamily: UI_FONT, fontSize: "10px", color: TEXT_MUTED })
      .setOrigin(0, 0);
    const container = this.add.container(0, 0, [bg, label, hotkey]);
    bg.setInteractive({ useHandCursor: true }).on("pointerdown", () => this.choose(index));
    return { container, bg, label, hotkey };
  }

  private choose(index: number): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.session.answer(index);
  }

  /* ---------------------------------- input -------------------------------- */

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    keyboard.on("keydown", (event: KeyboardEvent) => this.handleKey(event));
    keyboard.addCapture("SPACE");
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

    if (/^[1-4]$/.test(key)) {
      event.preventDefault();
      this.choose(Number(key) - 1);
      return;
    }
    if (key === " " || key === "Enter") {
      event.preventDefault();
      this.session.next();
    }
  }

  private readPad(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (this.shell.consumePress(0, "hint")) this.session.hint();
    if (this.shell.consumePress(0, "next")) this.session.next();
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

  private handleFinish(result: GqResult): void {
    this.resultTimer?.remove(false);
    this.resultTimer = this.time.delayedCall(450, () => {
      this.resultTimer = null;
      if (!this.session.over || this.session.levelIndex !== result.level) return;
      const title = result.passed
        ? result.endless
          ? `Endless ${result.level} cleared!`
          : result.level >= CAMPAIGN_LEVELS
            ? "Campaign complete!"
            : `Level ${result.level} cleared!`
        : "Not passed";
      const parts = [`Score ${result.correct}/${result.total}`, `Pass mark ${result.pass}`];
      if (result.cheated) parts.push("Cheats used");
      const actions: DialogAction[] = [{ label: "Retry level", onClick: () => this.restartLevel() }];
      if (result.passed) {
        actions.push({
          label: result.endless ? "Next expedition" : `Next: Level ${result.level + 1}`,
          variant: "primary",
          onClick: () => this.nextLevel(),
        });
      }
      this.shell.showDialog("result", {
        title,
        body: `${parts.join(" \u00b7 ")}.`,
        actions,
      });
    });
  }
}

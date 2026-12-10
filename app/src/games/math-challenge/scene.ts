import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { GameShell } from "../../shell/GameShell";
import { LIVES, TARGET, type MathQuestion } from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { MathChallengeSession, type MathLoseResult, type MathWinResult } from "./session";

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
const DANGER_TEXT = tokenValue("color-danger", "dark") || "#f87171";

interface OptionButton {
  container: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Rectangle;
  label: Phaser.GameObjects.Text;
  hotkey: Phaser.GameObjects.Text;
}

export interface MathChallengeSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

/** Phaser view for Math Challenge; all rules live in logic.ts/session.ts. */
export class MathChallengeScene extends Phaser.Scene {
  readonly session: MathChallengeSession;

  private readonly shell: GameShell;
  private readonly hooks: MathChallengeSceneHooks;
  private ready = false;
  private padsVisible = false;
  private wasBlocked = false;

  private hearts: Phaser.GameObjects.Text | null = null;
  private scoreText: Phaser.GameObjects.Text | null = null;
  private noticeText: Phaser.GameObjects.Text | null = null;
  private timerBg: Phaser.GameObjects.Rectangle | null = null;
  private timerFill: Phaser.GameObjects.Rectangle | null = null;
  private metaText: Phaser.GameObjects.Text | null = null;
  private secsText: Phaser.GameObjects.Text | null = null;
  private questionText: Phaser.GameObjects.Text | null = null;
  private feedbackText: Phaser.GameObjects.Text | null = null;
  private readonly optionButtons: OptionButton[] = [];
  private resultTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, hooks: MathChallengeSceneHooks) {
    super("math-challenge");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new MathChallengeSession({
      onHud: () => this.handleChange(),
      onWin: (result) => this.handleWin(result),
      onLose: (result) => this.handleLose(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);

    this.hearts = this.add.text(0, 0, "", { fontFamily: UI_FONT, fontSize: "18px", color: DANGER_TEXT });
    this.scoreText = this.add.text(0, 0, "", { fontFamily: UI_FONT, fontSize: "13px", color: TEXT });
    this.noticeText = this.add.text(0, 0, "", { fontFamily: UI_FONT, fontSize: "11px", color: TEXT_MUTED, align: "center" });
    this.timerBg = this.add.rectangle(0, 0, 10, 8, SURFACE_MUTED).setOrigin(0, 0.5);
    this.timerFill = this.add.rectangle(0, 0, 10, 8, SUCCESS).setOrigin(0, 0.5);
    this.metaText = this.add.text(0, 0, "", { fontFamily: UI_FONT, fontSize: "11px", color: TEXT_MUTED });
    this.secsText = this.add.text(0, 0, "", { fontFamily: UI_FONT, fontSize: "11px", color: TEXT_MUTED });
    this.questionText = this.add
      .text(0, 0, "", { fontFamily: UI_FONT, fontSize: "30px", color: TEXT, align: "center" })
      .setOrigin(0.5, 0);
    this.feedbackText = this.add
      .text(0, 0, "", { fontFamily: UI_FONT, fontSize: "12px", color: TEXT_MUTED, align: "center" })
      .setOrigin(0.5, 0);

    this.optionButtons.length = 0;
    for (let index = 0; index < 4; index += 1) this.optionButtons.push(this.createOptionButton(index));
    this.padsVisible = window.matchMedia?.("(pointer: coarse)").matches ?? false;
    this.shell.setPadsVisible(this.padsVisible);
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.resultTimer?.remove(false);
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

  /* --------------------------- controls for index --------------------------- */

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

  addTimeCheat(): boolean {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return false;
    return this.session.addTime();
  }

  solveCheat(): boolean {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return false;
    return this.session.solveQuestion();
  }

  /* -------------------------------- rendering ------------------------------- */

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

    if (this.hearts) {
      this.hearts.setText("\u2665".repeat(session.lives) + "\u2661".repeat(Math.max(0, LIVES - session.lives)));
    }
    this.scoreText?.setText(`Skor ${session.score}`);

    if (this.noticeText) {
      this.noticeText.setText(
        phase === "over"
          ? "Level selesai."
          : `Level ${session.levelIndex} \u00b7 ${session.level.name} \u00b7 Soal ${Math.min(session.questionIndex + 1, TARGET)}/${TARGET}`,
      );
    }
    if (this.metaText) {
      this.metaText.setText(
        session.levelIndex <= CAMPAIGN_LEVELS ? `Level ${session.levelIndex}/${CAMPAIGN_LEVELS}` : `Endless ${session.levelIndex}`,
      );
    }

    this.questionText?.setText(phase === "over" ? "Selesai" : item ? item.text : "Siap?");

    this.renderOptions(item, phase);

    if (this.feedbackText) {
      this.feedbackText.setColor(TEXT_MUTED);
      if (phase === "ask") {
        this.feedbackText.setText(
          session.hintVisible && item ? `Hint: ${item.hint} = ${item.answer}` : "Pilih jawaban sebelum waktu habis!",
        );
      } else if (phase === "reveal" && item) {
        if (session.picked === null) {
          this.feedbackText.setText(`Waktu habis! Jawaban: ${item.answer}`).setColor(DANGER_TEXT);
        } else if (session.lastGood) {
          this.feedbackText.setText(`Benar! +${session.lastGain}`).setColor(SUCCESS_TEXT);
        } else {
          this.feedbackText.setText(`Salah. Jawaban: ${item.answer}`).setColor(DANGER_TEXT);
        }
      } else {
        this.feedbackText.setText(session.winner === "win" ? "Level tuntas." : "Nyawa habis.");
      }
    }
  }

  private renderOptions(item: MathQuestion | null, phase: MathChallengeSession["phase"]): void {
    const canAnswer = this.canAnswer();
    this.optionButtons.forEach((button, index) => {
      const value = item?.options[index];
      if (value === undefined) {
        button.container.setVisible(false);
        return;
      }
      button.container.setVisible(true);
      button.label.setText(String(value));

      let stroke = EDGE;
      let strokeWidth = 1;
      let labelColor = TEXT;
      let alpha = 1;
      let fill = SURFACE;
      let fillAlpha = 1;

      if (phase === "reveal" && item) {
        if (value === item.answer) {
          stroke = SUCCESS;
          strokeWidth = 2;
          labelColor = SUCCESS_TEXT;
          fill = SUCCESS;
          fillAlpha = 0.18;
        } else if (this.session.picked === index) {
          stroke = DANGER;
          strokeWidth = 2;
          labelColor = DANGER_TEXT;
          fill = DANGER;
          fillAlpha = 0.14;
        } else {
          alpha = 0.45;
        }
      } else if (canAnswer && this.session.hintVisible && item && value === item.answer) {
        stroke = WARNING;
        strokeWidth = 3;
      } else if (!canAnswer) {
        alpha = 0.55;
      }

      button.bg.setFillStyle(fill, fillAlpha);
      button.bg.setStrokeStyle(strokeWidth, stroke);
      button.container.setAlpha(alpha);
      button.label.setColor(labelColor);
      button.hotkey.setColor(labelColor === TEXT ? TEXT_MUTED : labelColor);
      if (button.bg.input) button.bg.input.enabled = canAnswer;
    });
  }

  private drawTimer(): void {
    if (!this.timerFill) return;
    const active = this.session.phase === "ask";
    const ratio = active ? Math.max(0, Math.min(1, this.session.remainingMs / this.session.timeLimitMs)) : 0;
    this.timerFill.setScale(ratio, 1);
    this.timerFill.setFillStyle(ratio > 0.6 ? SUCCESS : ratio > 0.3 ? WARNING : DANGER);
    this.timerFill.setAlpha(active ? 1 : 0.35);
    this.secsText?.setText(active ? `${this.session.remainingSec}s` : "\u2014");
  }

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip("level", String(session.levelIndex));
    this.shell.setChip(
      "question",
      session.phase === "over" ? "\u2013" : `${Math.min(session.questionIndex + 1, TARGET)}/${TARGET}`,
    );
    this.shell.setChip("score", String(session.score));
    this.shell.setChip("lives", String(session.lives));
    this.shell.setChip("time", session.phase === "ask" ? `${session.remainingSec}s` : "\u2013");
    this.shell.setChip("best", session.bestScore > 0 ? String(session.bestScore) : "\u2014");
    this.shell.setChip("status", this.statusLabel());
  }

  private statusLabel(): string {
    if (this.session.phase === "over") return this.session.winner === "win" ? "Tuntas" : "Game over";
    if (this.session.phase === "reveal") {
      if (this.session.picked === null) return "Waktu habis";
      return this.session.lastGood ? "Benar!" : "Meleset";
    }
    if (this.session.hintVisible) return "Hint";
    return "Jawab sekarang";
  }

  /* --------------------------------- layout --------------------------------- */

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
    const questionSize = Math.round(Math.max(24, Math.min(40, contentWidth * 0.052)));
    const optionSize = Math.round(Math.max(18, Math.min(26, contentWidth * 0.034)));
    const feedbackSize = Math.round(Math.max(11, Math.min(15, contentWidth * 0.022)));

    const optionGap = 10;
    const optionWidth = Math.min((contentWidth - optionGap) / 2, 330);
    const optionHeight = Math.max(46, Math.min(66, usable * 0.09));
    const optionRowGap = 10;

    this.questionText?.setFontSize(questionSize).setWordWrapWidth(Math.max(180, contentWidth - 16));
    this.feedbackText?.setFontSize(feedbackSize).setWordWrapWidth(Math.max(180, contentWidth - 16));
    this.noticeText?.setFontSize(small).setWordWrapWidth(Math.max(160, contentWidth - 16));
    this.metaText?.setFontSize(small);
    this.secsText?.setFontSize(small);
    this.scoreText?.setFontSize(small + 1);
    if (this.hearts) this.hearts.setFontSize(Math.max(14, small + 6));
    for (const button of this.optionButtons) {
      button.label.setFontSize(optionSize);
      button.hotkey.setFontSize(Math.max(9, small - 2));
    }

    const topRowHeight = Math.max(18, this.hearts?.height ?? 18);
    const timerHeight = 8;
    const metaHeight = Math.max(16, this.metaText?.height ?? 16);
    const noticeHeight = this.noticeText?.height ?? 0;
    const questionHeight = this.questionText?.height ?? 0;
    const feedbackHeight = this.feedbackText?.height ?? 0;
    const optionsHeight = optionHeight * 2 + optionRowGap;

    const total =
      topRowHeight +
      8 +
      timerHeight +
      8 +
      metaHeight +
      6 +
      noticeHeight +
      12 +
      questionHeight +
      14 +
      optionsHeight +
      12 +
      feedbackHeight;

    let y = Math.max(8, (usable - total) / 2);

    this.hearts?.setPosition(left, y + topRowHeight / 2).setOrigin(0, 0.5);
    this.scoreText?.setPosition(right, y + topRowHeight / 2).setOrigin(1, 0.5);
    y += topRowHeight + 8;

    this.timerBg?.setPosition(left, y + timerHeight / 2).setSize(contentWidth, timerHeight);
    this.timerFill?.setPosition(left, y + timerHeight / 2).setSize(contentWidth, timerHeight);
    y += timerHeight + 8;

    this.metaText?.setPosition(left, y + metaHeight / 2).setOrigin(0, 0.5);
    this.secsText?.setPosition(right, y + metaHeight / 2).setOrigin(1, 0.5);
    y += metaHeight + 6;

    this.noticeText?.setPosition(center, y).setOrigin(0.5, 0);
    y += noticeHeight + 12;

    this.questionText?.setPosition(center, y);
    y += questionHeight + 14;

    this.optionButtons.forEach((button, index) => {
      const column = index % 2;
      const row = Math.floor(index / 2);
      const x = center + (column === 0 ? -1 : 1) * (optionGap / 2 + optionWidth / 2);
      const cellY = y + row * (optionHeight + optionRowGap) + optionHeight / 2;
      this.sizeOptionButton(button, optionWidth, optionHeight);
      button.container.setPosition(x, cellY);
    });
    y += optionsHeight + 12;

    this.feedbackText?.setPosition(center, y).setOrigin(0.5, 0);
  }

  private sizeOptionButton(button: OptionButton, width: number, height: number): void {
    button.bg.setSize(width, height);
    button.label.setPosition(0, 0);
    button.hotkey.setPosition(width / 2 - 12, -height / 2 + 14).setOrigin(1, 0.5);
  }

  /* --------------------------------- widgets -------------------------------- */

  private createOptionButton(index: number): OptionButton {
    const bg = this.add.rectangle(0, 0, 10, 10, SURFACE).setStrokeStyle(1, EDGE);
    const label = this.add.text(0, 0, "", { fontFamily: UI_FONT, fontSize: "22px", color: TEXT }).setOrigin(0.5);
    const hotkey = this.add
      .text(0, 0, String(index + 1), { fontFamily: UI_FONT, fontSize: "10px", color: TEXT_MUTED })
      .setOrigin(1, 0.5);
    const container = this.add.container(0, 0, [bg, label, hotkey]);
    bg.setInteractive({ useHandCursor: true }).on("pointerdown", () => {
      if (this.canAnswer()) this.session.answer(index);
    });
    return { container, bg, label, hotkey };
  }

  private canAnswer(): boolean {
    return this.session.phase === "ask" && !this.shell.isPaused() && !this.shell.isDialogOpen();
  }

  /* ---------------------------------- input --------------------------------- */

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

    if (lower === "h") {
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

    if (key === "1" || key === "2" || key === "3" || key === "4") {
      event.preventDefault();
      this.session.answer(Number(key) - 1);
      return;
    }
    if (key === " " || key === "Enter") {
      event.preventDefault();
      if (this.session.phase === "reveal") this.session.next();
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

  /* --------------------------------- results -------------------------------- */

  private handleWin(result: MathWinResult): void {
    this.resultTimer?.remove(false);
    this.resultTimer = this.time.delayedCall(450, () => {
      this.resultTimer = null;
      if (!this.session.over || this.session.levelIndex !== result.level) return;
      const next = result.level + 1;
      const title = result.campaignComplete
        ? "Campaign complete!"
        : result.level > CAMPAIGN_LEVELS
          ? `Endless ${result.level} tuntas`
          : `Level ${result.level} tuntas!`;
      const parts = [`Benar ${result.solved}/${TARGET}`, `Skor ${result.score}`, `Nyawa ${result.lives}`];
      if (result.newBest) parts.push("Rekor baru!");
      if (result.cheated) parts.push("Cheat dipakai");
      this.shell.showDialog("result", {
        title,
        body: `${parts.join(" \u00b7 ")}.`,
        actions: [
          { label: "Ulangi level ini", onClick: () => this.restartLevel() },
          {
            label: result.campaignComplete ? "Masuk Endless (101)" : `Lanjut ke Level ${next}`,
            variant: "primary",
            onClick: () => this.nextLevel(),
          },
        ],
      });
    });
  }

  private handleLose(result: MathLoseResult): void {
    this.resultTimer?.remove(false);
    this.resultTimer = this.time.delayedCall(450, () => {
      this.resultTimer = null;
      if (!this.session.over || this.session.levelIndex !== result.level) return;
      this.shell.showDialog("result", {
        title: "Game over",
        body: `Nyawa habis \u00b7 Benar ${result.solved}/${TARGET} \u00b7 Skor ${result.score}.`,
        actions: [{ label: "Coba lagi", variant: "primary", onClick: () => this.restartLevel() }],
      });
    });
  }
}

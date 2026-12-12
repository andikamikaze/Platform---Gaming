import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { GameShell } from "../../shell/GameShell";
import { DIFF_NAME, LIVES, TOTAL, type TfQuestion } from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { TfSession, type TfCheatKey, type TfLoseResult, type TfWinResult } from "./session";

const UI_FONT = "'Inter', 'Segoe UI', system-ui, sans-serif";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0b1120;
const SURFACE = tokenColor("color-surface", "dark") ?? 0x171b23;
const SURFACE_MUTED = tokenColor("color-surface-muted", "dark") ?? 0x22262e;
const EDGE = tokenColor("color-border", "dark") ?? 0x2b3340;
const ACCENT = tokenColor("color-primary", "dark") ?? 0x6366f1;
const SUCCESS = tokenColor("color-success", "dark") ?? 0x3ecf8e;
const WARNING = tokenColor("color-warning", "dark") ?? 0xf59e0b;
const DANGER = tokenColor("color-danger", "dark") ?? 0xf87171;
const TEXT = tokenValue("color-text", "dark") || "#e5e7eb";
const TEXT_MUTED = tokenValue("color-text-muted", "dark") || "#94a3b8";
const ACCENT_TEXT = tokenValue("color-primary", "dark") || "#818cf8";
const SUCCESS_TEXT = tokenValue("color-success", "dark") || "#3ecf8e";
const DANGER_TEXT = tokenValue("color-danger", "dark") || "#f87171";

interface AnswerButton {
  container: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Rectangle;
  icon: Phaser.GameObjects.Text;
  label: Phaser.GameObjects.Text;
  hotkey: Phaser.GameObjects.Text;
}

interface ActionButton {
  container: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Rectangle;
  label: Phaser.GameObjects.Text;
  hotkey: Phaser.GameObjects.Text;
}

export interface TrueOrFalseSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

/** Phaser view for True or False; all rules live in logic.ts/session.ts. */
export class TrueOrFalseScene extends Phaser.Scene {
  readonly session: TfSession;

  private readonly shell: GameShell;
  private readonly hooks: TrueOrFalseSceneHooks;
  private ready = false;
  private padsVisible = false;
  private wasBlocked = false;

  private hearts: Phaser.GameObjects.Text | null = null;
  private scoreText: Phaser.GameObjects.Text | null = null;
  private noticeText: Phaser.GameObjects.Text | null = null;
  private timerBg: Phaser.GameObjects.Rectangle | null = null;
  private timerFill: Phaser.GameObjects.Rectangle | null = null;
  private metaText: Phaser.GameObjects.Text | null = null;
  private diffText: Phaser.GameObjects.Text | null = null;
  private secsText: Phaser.GameObjects.Text | null = null;
  private statementText: Phaser.GameObjects.Text | null = null;
  private feedbackText: Phaser.GameObjects.Text | null = null;
  private whyBg: Phaser.GameObjects.Rectangle | null = null;
  private whyTitle: Phaser.GameObjects.Text | null = null;
  private whyText: Phaser.GameObjects.Text | null = null;
  private trueBtn: AnswerButton | null = null;
  private falseBtn: AnswerButton | null = null;
  private nextBtn: ActionButton | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, hooks: TrueOrFalseSceneHooks) {
    super("true-or-false");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new TfSession({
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
    this.diffText = this.add.text(0, 0, "", { fontFamily: UI_FONT, fontSize: "11px", color: ACCENT_TEXT });
    this.secsText = this.add.text(0, 0, "", { fontFamily: UI_FONT, fontSize: "11px", color: TEXT_MUTED });
    this.statementText = this.add
      .text(0, 0, "", { fontFamily: UI_FONT, fontSize: "20px", color: TEXT, align: "center" })
      .setOrigin(0.5, 0);
    this.feedbackText = this.add
      .text(0, 0, "", { fontFamily: UI_FONT, fontSize: "12px", color: TEXT_MUTED, align: "center" })
      .setOrigin(0.5, 0);
    this.whyBg = this.add.rectangle(0, 0, 10, 10, SURFACE).setOrigin(0, 0).setStrokeStyle(1, EDGE).setVisible(false);
    this.whyTitle = this.add
      .text(0, 0, "KENAPA BEGITU?", { fontFamily: UI_FONT, fontSize: "10px", color: ACCENT_TEXT })
      .setVisible(false);
    this.whyText = this.add
      .text(0, 0, "", { fontFamily: UI_FONT, fontSize: "12px", color: TEXT })
      .setOrigin(0, 0)
      .setVisible(false);

    this.trueBtn = this.createAnswerButton("\u2713", "BENAR", "T", true);
    this.falseBtn = this.createAnswerButton("\u2715", "SALAH", "F", false);
    this.nextBtn = this.createNextButton();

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
    for (const control of ["true", "false", "next", "hint"]) this.shell.consumePress(0, control);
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

  skipQuestion(): boolean {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return false;
    return this.session.skip();
  }

  toggleCheat(key: TfCheatKey): boolean {
    return this.session.toggleCheat(key);
  }

  get cheats(): TfSession["cheats"] {
    return this.session.cheats;
  }

  get phase(): TfSession["phase"] {
    return this.session.phase;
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
      if (session.onlineMode) {
        this.hearts.setText(`ROUND ${Math.min(session.raceRound, session.raceTotalRounds)}/${session.raceTotalRounds}`);
        this.hearts.setColor(SUCCESS_TEXT);
      } else {
        const on = "\u2665".repeat(session.lives);
        const off = "\u2661".repeat(Math.max(0, LIVES - session.lives));
        this.hearts.setText(on + off);
        this.hearts.setColor(DANGER_TEXT);
      }
    }
    this.scoreText?.setText(
      session.onlineMode ? `Skor ${session.correct}` : `Benar ${session.correct}/${TOTAL}`,
    );

    if (this.noticeText) {
      this.noticeText.setText(
        phase === "over"
          ? "Pertandingan selesai."
          : session.onlineMode
            ? `Room ${session.raceCode} \u00b7 Soal ${Math.min(session.questionIndex + 1, session.raceTotalRounds)} dari ${session.raceTotalRounds}`
            : `Level ${session.levelIndex} \u00b7 ${session.level.theme} \u00b7 Soal ${Math.min(session.questionIndex + 1, TOTAL)} dari ${TOTAL}`,
      );
    }
    if (this.metaText) this.metaText.setText(item ? item.c : "Trivia");
    if (this.diffText) {
      this.diffText.setText(
        item ? `${"\u25cf".repeat(item.d)}${"\u25cb".repeat(3 - item.d)} ${DIFF_NAME[item.d]}` : "",
      );
    }

    if (this.statementText) {
      this.statementText.setText(
        phase === "over" ? "Pertandingan selesai." : item ? `\u201c${item.q}\u201d` : "Siap?",
      );
    }

    this.renderAnswerButtons(item, phase);

    if (this.feedbackText) {
      this.feedbackText.setColor(TEXT_MUTED);
      if (phase === "ask") {
        this.feedbackText.setText("Pilih BENAR atau SALAH sebelum waktu habis!");
      } else if (phase === "reveal" && item) {
        const truth = item.a ? "FAKTA (BENAR)" : "MITOS (SALAH)";
        if (session.picked === null) {
          this.feedbackText.setText(`Waktu habis! Jawabannya: ${truth}.`).setColor(DANGER_TEXT);
        } else if (session.lastGood) {
          this.feedbackText.setText("Benar! +1 poin.").setColor(SUCCESS_TEXT);
        } else {
          this.feedbackText.setText(`Salah. Jawabannya: ${truth}.`).setColor(DANGER_TEXT);
        }
      } else if (session.onlineMode) {
        this.feedbackText.setText("Match selesai.");
      } else {
        this.feedbackText.setText(session.winner === "win" ? "Level tuntas." : "Nyawa habis.");
      }
    }

    const whyVisible = phase === "reveal" && !!item;
    this.whyBg?.setVisible(whyVisible);
    this.whyTitle?.setVisible(whyVisible);
    this.whyText?.setVisible(whyVisible);
    if (whyVisible && item) this.whyText?.setText(item.w);

    const nextVisible = phase === "reveal";
    this.nextBtn?.container.setVisible(nextVisible);
  }

  private renderAnswerButtons(item: TfQuestion | null, phase: TfSession["phase"]): void {
    const canAnswer = phase === "ask" && !this.shell.isPaused() && !this.shell.isDialogOpen();
    const pairs: Array<[AnswerButton | null, boolean]> = [
      [this.trueBtn, true],
      [this.falseBtn, false],
    ];
    for (const [button, value] of pairs) {
      if (!button) continue;
      const base = value ? SUCCESS : DANGER;
      const baseText = value ? SUCCESS_TEXT : DANGER_TEXT;
      let stroke = EDGE;
      let strokeWidth = 1;
      let labelColor = TEXT;
      let alpha = 1;

      if (phase === "reveal" && item) {
        if (item.a === value || this.session.picked === value) {
          stroke = base;
          strokeWidth = 2;
          labelColor = baseText;
          button.bg.setFillStyle(base, 0.18);
        } else {
          alpha = 0.45;
          button.bg.setFillStyle(SURFACE, 1);
        }
      } else if (canAnswer) {
        if (this.session.answerRevealed && item && item.a === value) {
          stroke = WARNING;
          strokeWidth = 3;
        }
        button.bg.setFillStyle(SURFACE, 1);
      } else {
        alpha = 0.55;
        button.bg.setFillStyle(SURFACE, 1);
      }

      button.bg.setStrokeStyle(strokeWidth, stroke);
      button.container.setAlpha(alpha);
      button.label.setColor(labelColor);
      button.icon.setColor(labelColor);
      if (button.bg.input) button.bg.input.enabled = canAnswer;
    }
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
    this.shell.setChip("level", session.onlineMode ? "Online" : String(session.levelIndex));
    this.shell.setChip(
      "question",
      session.phase === "over"
        ? "\u2013"
        : `${Math.min(session.questionIndex + 1, session.onlineMode ? session.raceTotalRounds : TOTAL)}/${session.onlineMode ? session.raceTotalRounds : TOTAL}`,
    );
    this.shell.setChip("score", String(session.correct));
    this.shell.setChip("lives", session.onlineMode ? "\u2013" : String(session.lives));
    this.shell.setChip(
      "best",
      session.onlineMode
        ? `Room ${session.raceCode}`
        : session.bestLevel > 0
          ? `LV ${session.bestLevel}`
          : "\u2014",
    );
    this.shell.setChip("status", this.statusLabel());
  }

  private statusLabel(): string {
    if (this.session.phase === "over") return this.session.winner === "win" ? "Tuntas" : "Game over";
    if (this.session.phase === "reveal") {
      if (this.session.picked === null) return "Waktu habis";
      return this.session.lastGood ? "Benar!" : "Meleset";
    }
    if (this.session.answerRevealed) return "Hint";
    if (this.session.cheats.freeze) return "Waktu beku";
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
    const statementSize = Math.round(Math.max(16, Math.min(27, contentWidth * 0.036)));
    const feedbackSize = Math.round(Math.max(11, Math.min(15, contentWidth * 0.022)));
    const whySize = Math.round(Math.max(11, Math.min(14, contentWidth * 0.021)));
    const answerHeight = Math.max(44, Math.min(58, usable * 0.085));
    const answerGap = 10;
    const answerWidth = Math.min((contentWidth - answerGap) / 2, 260);
    const nextHeight = 36;

    this.statementText?.setFontSize(statementSize).setWordWrapWidth(Math.max(160, contentWidth - 16));
    this.feedbackText?.setFontSize(feedbackSize).setWordWrapWidth(Math.max(160, contentWidth - 16));
    this.whyText?.setFontSize(whySize).setWordWrapWidth(Math.max(140, contentWidth - 44));
    this.whyTitle?.setFontSize(Math.max(9, small - 1));
    this.noticeText?.setFontSize(small).setWordWrapWidth(Math.max(160, contentWidth - 16));
    this.metaText?.setFontSize(small);
    this.diffText?.setFontSize(small);
    this.secsText?.setFontSize(small);
    this.scoreText?.setFontSize(small + 1);
    if (this.hearts) this.hearts.setFontSize(Math.max(14, small + 6));

    const topRowHeight = Math.max(18, this.hearts?.height ?? 18);
    const timerHeight = 8;
    const metaHeight = Math.max(16, this.metaText?.height ?? 16);
    const noticeHeight = this.noticeText?.height ?? 0;
    const statementHeight = this.statementText?.height ?? 0;
    const feedbackHeight = this.feedbackText?.height ?? 0;
    const whyVisible = this.whyBg?.visible ?? false;
    const whyHeight = whyVisible
      ? 12 + (this.whyTitle?.height ?? 0) + 4 + (this.whyText?.height ?? 0) + 12
      : 0;
    const nextVisible = this.nextBtn?.container.visible ?? false;
    const nextWidth = Math.min(230, contentWidth * 0.55);

    const total =
      topRowHeight +
      8 +
      timerHeight +
      8 +
      metaHeight +
      6 +
      noticeHeight +
      10 +
      statementHeight +
      12 +
      answerHeight +
      10 +
      feedbackHeight +
      (whyVisible ? 10 + whyHeight : 0) +
      (nextVisible ? 10 + nextHeight : 0);

    let y = Math.max(8, (usable - total) / 2);

    this.hearts?.setPosition(left, y + topRowHeight / 2);
    this.scoreText?.setPosition(right, y + topRowHeight / 2).setOrigin(1, 0.5);
    y += topRowHeight + 8;

    this.timerBg?.setPosition(left, y + timerHeight / 2).setSize(contentWidth, timerHeight);
    this.timerFill?.setPosition(left, y + timerHeight / 2).setSize(contentWidth, timerHeight);
    y += timerHeight + 8;

    this.metaText?.setPosition(left, y + metaHeight / 2);
    this.diffText?.setPosition(center, y + metaHeight / 2).setOrigin(0.5, 0.5);
    this.secsText?.setPosition(right, y + metaHeight / 2).setOrigin(1, 0.5);
    y += metaHeight + 6;

    this.noticeText?.setPosition(center, y).setOrigin(0.5, 0);
    y += noticeHeight + 10;

    this.statementText?.setPosition(center, y);
    y += statementHeight + 12;

    if (this.trueBtn) {
      this.sizeAnswerButton(this.trueBtn, answerWidth, answerHeight);
      this.trueBtn.container.setPosition(center - answerGap / 2 - answerWidth / 2, y + answerHeight / 2);
    }
    if (this.falseBtn) {
      this.sizeAnswerButton(this.falseBtn, answerWidth, answerHeight);
      this.falseBtn.container.setPosition(center + answerGap / 2 + answerWidth / 2, y + answerHeight / 2);
    }
    y += answerHeight + 10;

    this.feedbackText?.setPosition(center, y);
    y += feedbackHeight;

    if (whyVisible && this.whyBg && this.whyTitle && this.whyText) {
      y += 10;
      this.whyBg.setPosition(left, y).setSize(contentWidth, whyHeight);
      this.whyTitle.setPosition(left + 14, y + 12);
      this.whyText.setPosition(left + 14, y + 12 + this.whyTitle.height + 4);
      y += whyHeight;
    }

    if (nextVisible && this.nextBtn) {
      y += 10;
      this.sizeNextButton(this.nextBtn, nextWidth, nextHeight);
      this.nextBtn.container.setPosition(center, y + nextHeight / 2);
    }
  }

  private sizeAnswerButton(button: AnswerButton, width: number, height: number): void {
    button.bg.setSize(width, height);
    button.icon.setPosition(-width * 0.22, 0);
    button.label.setPosition(8, 0);
    button.hotkey.setPosition(width / 2 - 12, 0).setOrigin(1, 0.5);
  }

  private sizeNextButton(button: ActionButton, width: number, height: number): void {
    button.bg.setSize(width, height);
    button.label.setPosition(-10, 0);
    button.hotkey.setPosition(width / 2 - 12, 0).setOrigin(1, 0.5);
  }

  /* --------------------------------- widgets -------------------------------- */

  private createAnswerButton(iconText: string, label: string, hotkey: string, value: boolean): AnswerButton {
    const bg = this.add.rectangle(0, 0, 10, 10, SURFACE).setStrokeStyle(1, EDGE);
    const icon = this.add.text(0, 0, iconText, { fontFamily: UI_FONT, fontSize: "18px", color: TEXT }).setOrigin(0.5);
    const labelText = this.add.text(0, 0, label, { fontFamily: UI_FONT, fontSize: "15px", color: TEXT }).setOrigin(0.5);
    const key = this.add.text(0, 0, hotkey, { fontFamily: UI_FONT, fontSize: "10px", color: TEXT_MUTED }).setOrigin(1, 0.5);
    const container = this.add.container(0, 0, [bg, icon, labelText, key]);
    bg.setInteractive({ useHandCursor: true }).on("pointerdown", () => {
      if (this.canAnswer()) this.session.answer(value);
    });
    return { container, bg, icon, label: labelText, hotkey: key };
  }

  private createNextButton(): ActionButton {
    const bg = this.add.rectangle(0, 0, 10, 10, SURFACE).setStrokeStyle(1, ACCENT);
    const label = this.add.text(0, 0, "Lanjut", { fontFamily: UI_FONT, fontSize: "13px", color: TEXT }).setOrigin(0.5);
    const hotkey = this.add.text(0, 0, "Spasi", { fontFamily: UI_FONT, fontSize: "9px", color: TEXT_MUTED });
    const container = this.add.container(0, 0, [bg, label, hotkey]);
    bg.setInteractive({ useHandCursor: true }).on("pointerdown", () => {
      if (!this.shell.isPaused() && !this.shell.isDialogOpen()) this.session.next();
    });
    return { container, bg, label, hotkey };
  }

  private canAnswer(): boolean {
    return (
      this.session.phase === "ask" && !this.shell.isPaused() && !this.shell.isDialogOpen()
    );
  }

  /* ---------------------------------- input --------------------------------- */

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    keyboard.on("keydown", (event: KeyboardEvent) => this.handleKey(event));
    keyboard.addCapture("UP,DOWN,LEFT,RIGHT,SPACE");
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

    if (lower === "t" || key === "ArrowLeft") {
      event.preventDefault();
      this.session.answer(true);
      return;
    }
    if (lower === "f" || key === "ArrowRight") {
      event.preventDefault();
      this.session.answer(false);
      return;
    }
    if (key === " " || key === "Enter") {
      event.preventDefault();
      if (this.session.phase === "reveal") this.session.next();
    }
  }

  private readPad(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (this.shell.consumePress(0, "true")) this.session.answer(true);
    if (this.shell.consumePress(0, "false")) this.session.answer(false);
    if (this.shell.consumePress(0, "next")) this.session.next();
    if (this.shell.consumePress(0, "hint")) {
      this.session.hint();
    }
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

  private handleWin(result: TfWinResult): void {
    this.resultTimer?.remove(false);
    this.resultTimer = this.time.delayedCall(450, () => {
      this.resultTimer = null;
      if (this.session.onlineMode) {
        if (!this.session.over) return;
        this.shell.showDialog("result", {
          title: this.session.winner === "win" ? "You win!" : "You lose",
          body: `Room ${this.session.raceCode}. Skor ${result.correct}.`,
          actions: [
            { label: "Rematch", variant: "primary", onClick: () => this.restartLevel() },
            { label: "Close" },
          ],
        });
        return;
      }
      if (!this.session.over || this.session.levelIndex !== result.level) return;
      const next = result.level + 1;
      const title = result.campaignComplete
        ? "Campaign complete!"
        : result.level > CAMPAIGN_LEVELS
          ? `Endless ${result.level} tuntas`
          : `Level ${result.level} tuntas!`;
      const parts = [`Benar ${result.correct}/${TOTAL}`, `Nyawa tersisa ${result.lives}`];
      if (result.cheated) parts.push("Cheat dipakai - tidak dicatat sebagai rekor");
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

  private handleLose(result: TfLoseResult): void {
    this.resultTimer?.remove(false);
    this.resultTimer = this.time.delayedCall(450, () => {
      this.resultTimer = null;
      if (!this.session.over || this.session.levelIndex !== result.level) return;
      this.shell.showDialog("result", {
        title: "Game over",
        body: `Nyawa habis \u00b7 Benar ${result.correct}/${TOTAL}.`,
        actions: [{ label: "Coba lagi", variant: "primary", onClick: () => this.restartLevel() }],
      });
    });
  }
}

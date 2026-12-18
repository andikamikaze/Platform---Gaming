/*
 * Phaser view for True or False: an OS 9x verdict window with a paper
 * statement card, two giant shape-coded BENAR/SALAH buttons, segmented
 * timer and progress meters, pixel hearts and a "KENAPA BEGITU?" well.
 * Rules live in logic.ts/session.ts; this file renders a session snapshot
 * and forwards pointer, keyboard and pad input.
 */
import Phaser from "phaser";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  hardShadow,
  hex,
  patternTexture,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import type { GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import { DIFF_NAME, LIVES, TOTAL, type TfQuestion } from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { TfSession, type TfCheatKey, type TfLoseResult, type TfWinResult } from "./session";

const C = cartridge("true-or-false");

/* OS 9x chrome: teal desktop, silver window, navy title bar, white paper. */
const DESKTOP = VGA.teal;
const DESKTOP_DEEP = MIX.deepTeal;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const PAPER = C.paper;
const INK = C.ink;
const INK_MUTED = MIX.inkMuted;
const TITLE = VGA.navy;
const TITLE_INK = VGA.white;
const ACCENT = C.accent;
const TRUE_FACE = VGA.green;
const TRUE_LIGHT = VGA.lime;
const TRUE_DEEP = MIX.deepGreen;
const FALSE_FACE = VGA.maroon;
const FALSE_LIGHT = VGA.red;
const FALSE_DEEP = MIX.deepMaroon;
const WARN_FACE = VGA.yellow;
const WARN_DEEP = VGA.olive;
const MUTED_FACE = MIX.silverLight;

const TITLE_H = 22;

type UiSize = 12 | 14 | 16 | 24 | 32;
type FeedbackTone = "info" | "good" | "bad" | "warn";

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface AnswerButton {
  container: Phaser.GameObjects.Container;
  g: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
  hotkey: Phaser.GameObjects.Text;
  zone: Phaser.GameObjects.Rectangle;
  width: number;
  height: number;
  value: boolean;
}

interface ActionButton {
  container: Phaser.GameObjects.Container;
  g: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
  hotkey: Phaser.GameObjects.Text;
  zone: Phaser.GameObjects.Rectangle;
  width: number;
  height: number;
}

interface ButtonPaint {
  face: number;
  light: number;
  dark: number;
  text: number;
  hotkey: number;
  icon: number;
}

const HEART_FULL = [".XX.XX.", "XXXXXXX", "XXXXXXX", ".XXXXX.", "..XXX..", "...X..."] as const;
const HEART_EMPTY = [".XX.XX.", "X.....X", "X.....X", ".X...X.", "..X.X..", "...X..."] as const;

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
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

  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private chromeG: Phaser.GameObjects.Graphics | null = null;
  private timerG: Phaser.GameObjects.Graphics | null = null;
  private progressG: Phaser.GameObjects.Graphics | null = null;
  private metaG: Phaser.GameObjects.Graphics | null = null;
  private heartsG: Phaser.GameObjects.Graphics | null = null;
  private cardG: Phaser.GameObjects.Graphics | null = null;
  private feedbackG: Phaser.GameObjects.Graphics | null = null;
  private whyG: Phaser.GameObjects.Graphics | null = null;

  private windowTitleText: Phaser.GameObjects.Text | null = null;
  private windowMetaText: Phaser.GameObjects.Text | null = null;
  private roundText: Phaser.GameObjects.Text | null = null;
  private scoreText: Phaser.GameObjects.Text | null = null;
  private categoryText: Phaser.GameObjects.Text | null = null;
  private diffNameText: Phaser.GameObjects.Text | null = null;
  private secsText: Phaser.GameObjects.Text | null = null;
  private noticeText: Phaser.GameObjects.Text | null = null;
  private statementText: Phaser.GameObjects.Text | null = null;
  private feedbackText: Phaser.GameObjects.Text | null = null;
  private whyTitleText: Phaser.GameObjects.Text | null = null;
  private whyText: Phaser.GameObjects.Text | null = null;
  private trueBtn: AnswerButton | null = null;
  private falseBtn: AnswerButton | null = null;
  private nextBtn: ActionButton | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;

  private winRect: Rect = { x: 0, y: 0, width: 0, height: 0 };
  private timerRect: Rect = { x: 0, y: 0, width: 0, height: 0 };
  private progressRect: Rect = { x: 0, y: 0, width: 0, height: 0 };
  private cardRect: Rect = { x: 0, y: 0, width: 0, height: 0 };
  private feedbackRect: Rect = { x: 0, y: 0, width: 0, height: 0 };
  private whyRect: Rect = { x: 0, y: 0, width: 0, height: 0 };
  private metaPipX = 0;
  private metaPipY = 0;
  private feedbackTone: FeedbackTone = "info";
  private secsUrgent = false;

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
    this.cameras.main.setBackgroundColor(DESKTOP);
    this.desktop = this.add
      .tileSprite(
        0,
        0,
        this.scale.width,
        this.scale.height,
        patternTexture(this, "true-or-false-desktop", DESKTOP, DESKTOP_DEEP, DITHER.check50, 2),
      )
      .setOrigin(0, 0);

    this.chromeG = this.add.graphics();
    this.timerG = this.add.graphics();
    this.progressG = this.add.graphics();
    this.metaG = this.add.graphics();
    this.heartsG = this.add.graphics();
    this.cardG = this.add.graphics();
    this.feedbackG = this.add.graphics();
    this.whyG = this.add.graphics();

    this.windowTitleText = this.makeText("TRUE-FALSE.EXE", 12, hex(TITLE_INK), { bold: true });
    this.windowMetaText = this.makeText("LV 1", 12, hex(TITLE_INK), { originX: 1 });
    this.roundText = this.makeText("", 12, hex(TITLE), { bold: true, originY: 0.5 });
    this.scoreText = this.makeText("", 14, hex(INK), { bold: true, originX: 1, originY: 0.5 });
    this.categoryText = this.makeText("", 12, hex(INK_MUTED), { bold: true, originY: 0.5 });
    this.diffNameText = this.makeText("", 12, hex(INK_MUTED), { originY: 0.5 });
    this.secsText = this.makeText("", 12, hex(TITLE), { bold: true, originX: 1, originY: 0.5 });
    this.noticeText = this.makeText("", 12, hex(INK_MUTED), { originX: 0.5 });
    this.statementText = this.makeText("", 24, hex(INK), { family: "display", originX: 0.5 });
    this.feedbackText = this.makeText("", 12, hex(INK_MUTED), { originY: 0.5 });
    this.whyTitleText = this.makeText("KENAPA BEGITU?", 12, hex(TITLE), { bold: true });
    this.whyText = this.makeText("", 12, hex(INK));

    this.trueBtn = this.createAnswerButton(true);
    this.falseBtn = this.createAnswerButton(false);
    this.nextBtn = this.createNextButton();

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

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    if (this.session.onlineMode) return;
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.resultTimer?.remove(false);
    this.resultTimer = null;
    this.session.newGame();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    if (this.session.onlineMode) return;
    this.shell.hideDialog("result");
    this.resultTimer?.remove(false);
    this.resultTimer = null;
    this.session.start(Math.max(1, Math.floor(index)));
    this.session.cheated = true;
    this.handleChange();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    if (session.onlineMode) {
      return {
        level: 1,
        disabled: true,
        hint: "Level jumps are unavailable in online rooms.",
        select: () => {},
        next: () => {},
        prev: () => {},
      };
    }
    return {
      level: session.levelIndex,
      hint: `Levels 1-${CAMPAIGN_LEVELS} campaign, 101+ endless. Jumps are practice runs.`,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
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

  private makeText(
    content: string,
    size: UiSize,
    color: string,
    options: { family?: "ui" | "display"; bold?: boolean; originX?: number; originY?: number } = {},
  ): Phaser.GameObjects.Text {
    const text = this.add.text(
      0,
      0,
      content,
      pixelTextStyle(size, color, { family: options.family, bold: options.bold }),
    );
    text.setOrigin(options.originX ?? 0, options.originY ?? 0);
    return text;
  }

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

    this.windowMetaText?.setText(session.onlineMode ? `ROOM ${session.raceCode}` : `LV ${session.levelIndex}`);
    this.roundText?.setText(
      `ROUND ${Math.min(session.raceRound, session.raceTotalRounds)}/${session.raceTotalRounds}`,
    );
    this.scoreText?.setText(
      session.onlineMode ? `Skor ${session.correct}` : `Benar ${session.correct}/${TOTAL}`,
    );

    this.noticeText?.setText(
      phase === "over"
        ? "Pertandingan selesai."
        : session.onlineMode
          ? `Room ${session.raceCode} \u00b7 Soal ${Math.min(session.questionIndex + 1, session.raceTotalRounds)} dari ${session.raceTotalRounds}`
          : `Level ${session.levelIndex} \u00b7 ${session.level.theme} \u00b7 Soal ${Math.min(session.questionIndex + 1, TOTAL)} dari ${TOTAL}`,
    );
    this.categoryText?.setText(item ? item.c : "Trivia");
    this.diffNameText?.setText(item ? DIFF_NAME[item.d] : "");

    this.statementText?.setText(
      phase === "over" ? "Pertandingan selesai." : item ? `"${item.q}"` : "Siap?",
    );

    this.renderFeedback(item, phase);
    this.renderAnswerButtons();

    const whyVisible = phase === "reveal" && !!item;
    if (whyVisible && item) this.whyText?.setText(item.w);
    this.whyTitleText?.setVisible(whyVisible);
    this.whyText?.setVisible(whyVisible);
  }

  private renderFeedback(item: TfQuestion | null, phase: TfSession["phase"]): void {
    const feedback = this.feedbackText;
    if (!feedback) return;
    const session = this.session;
    this.feedbackTone = "info";
    feedback.setColor(hex(INK_MUTED));
    if (phase === "ask") {
      feedback.setText("Pilih BENAR atau SALAH sebelum waktu habis!");
      return;
    }
    if (phase === "reveal" && item) {
      const truth = item.a ? "FAKTA (BENAR)" : "MITOS (SALAH)";
      if (session.picked === null) {
        feedback.setText(`Waktu habis! Jawabannya: ${truth}.`).setColor(hex(VGA.maroon));
        this.feedbackTone = "bad";
      } else if (session.lastGood) {
        feedback.setText("Benar! +1 poin.").setColor(hex(MIX.deepGreen));
        this.feedbackTone = "good";
      } else {
        feedback.setText(`Salah. Jawabannya: ${truth}.`).setColor(hex(VGA.maroon));
        this.feedbackTone = "bad";
      }
      return;
    }
    if (session.onlineMode) {
      feedback.setText("Match selesai.");
      return;
    }
    const won = session.winner === "win";
    feedback
      .setText(won ? "Level tuntas." : "Nyawa habis.")
      .setColor(hex(won ? MIX.deepGreen : VGA.maroon));
    this.feedbackTone = won ? "good" : "bad";
  }

  private renderAnswerButtons(): void {
    if (this.trueBtn) this.paintAnswerButton(this.trueBtn);
    if (this.falseBtn) this.paintAnswerButton(this.falseBtn);
  }

  private answerPaint(button: AnswerButton): ButtonPaint {
    const session = this.session;
    const item = session.question;
    const phase = session.phase;
    const muted: ButtonPaint = {
      face: MUTED_FACE,
      light: CHROME_LIGHT,
      dark: VGA.gray,
      text: INK_MUTED,
      hotkey: INK_MUTED,
      icon: INK_MUTED,
    };
    if (phase === "reveal" && item) {
      if (item.a === button.value) {
        return {
          face: TRUE_FACE,
          light: TRUE_LIGHT,
          dark: TRUE_DEEP,
          text: VGA.white,
          hotkey: VGA.white,
          icon: VGA.white,
        };
      }
      if (session.picked === button.value) {
        return {
          face: FALSE_FACE,
          light: FALSE_LIGHT,
          dark: FALSE_DEEP,
          text: VGA.white,
          hotkey: VGA.white,
          icon: VGA.white,
        };
      }
      return muted;
    }
    if (phase === "ask") {
      if (session.answerRevealed && item && item.a === button.value) {
        return {
          face: WARN_FACE,
          light: VGA.white,
          dark: WARN_DEEP,
          text: INK,
          hotkey: MIX.deepOlive,
          icon: INK,
        };
      }
      return {
        face: CHROME,
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        text: INK,
        hotkey: INK_MUTED,
        icon: button.value ? TRUE_FACE : FALSE_FACE,
      };
    }
    return muted;
  }

  private paintAnswerButton(button: AnswerButton): void {
    const paint = this.answerPaint(button);
    const g = button.g;
    const w = button.width;
    const h = button.height;
    if (w > 4 && h > 4) {
      const x = -Math.floor(w / 2);
      const y = -Math.floor(h / 2);
      g.clear();
      bevelRect(g, x, y, w, h, {
        fill: paint.face,
        light: paint.light,
        dark: paint.dark,
        thickness: 2,
      });
      bevelRect(g, x + 2, y + 2, w - 4, h - 4, {
        light: paint.light,
        dark: paint.dark,
        thickness: 1,
      });
      const iconX = x + 20;
      const iconY = y + Math.floor(h / 2);
      if (button.value) {
        pixelLine(g, iconX - 6, iconY - 1, iconX - 2, iconY + 4, paint.icon, 3);
        pixelLine(g, iconX - 2, iconY + 4, iconX + 7, iconY - 5, paint.icon, 3);
      } else {
        pixelLine(g, iconX - 6, iconY - 6, iconX + 6, iconY + 6, paint.icon, 3);
        pixelLine(g, iconX - 6, iconY + 6, iconX + 6, iconY - 6, paint.icon, 3);
      }
    }
    button.label.setColor(hex(paint.text));
    button.hotkey.setColor(hex(paint.hotkey));
    if (button.zone.input) button.zone.input.enabled = this.canAnswer();
  }

  private paintNextButton(): void {
    const button = this.nextBtn;
    if (!button) return;
    const g = button.g;
    const w = button.width;
    const h = button.height;
    if (w > 4 && h > 4) {
      const x = -Math.floor(w / 2);
      const y = -Math.floor(h / 2);
      g.clear();
      bevelRect(g, x, y, w, h, {
        fill: TITLE,
        light: CHROME_LIGHT,
        dark: MIX.deepNavy,
        thickness: 2,
      });
      bevelRect(g, x + 2, y + 2, w - 4, h - 4, {
        light: CHROME_LIGHT,
        dark: MIX.deepNavy,
        thickness: 1,
      });
    }
    button.label.setColor(hex(VGA.white));
    button.hotkey.setColor(hex(MIX.silverLight));
    if (button.zone.input) {
      button.zone.input.enabled =
        this.session.phase === "reveal" && !this.shell.isPaused() && !this.shell.isDialogOpen();
    }
  }

  private drawTimer(): void {
    const g = this.timerG;
    if (!g) return;
    g.clear();
    const { x, y, width, height } = this.timerRect;
    if (width <= 8 || height <= 4) return;
    wellRect(g, x, y, width, height, PAPER, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });

    const active = this.session.phase === "ask";
    const ratio = active ? clamp01(this.session.remainingMs / this.session.timeLimitMs) : 0;
    const innerX = x + 3;
    const innerY = y + 3;
    const innerW = width - 6;
    const innerH = height - 6;
    const segments = Math.max(6, Math.min(40, Math.floor(innerW / 8)));
    const cellW = Math.floor((innerW - (segments - 1)) / segments);
    if (cellW > 0) {
      const filled = ratio <= 0 ? 0 : Math.max(1, Math.round(ratio * segments));
      const color = ratio > 0.5 ? TRUE_FACE : ratio > 0.25 ? WARN_DEEP : FALSE_FACE;
      for (let i = 0; i < filled; i += 1) {
        pixelRect(g, innerX + i * (cellW + 1), innerY, cellW, innerH, color);
      }
    }

    this.secsText?.setText(active ? `${this.session.remainingSec}s` : "\u2013");
    const urgent = active && ratio <= 0.25;
    if (urgent !== this.secsUrgent) {
      this.secsUrgent = urgent;
      this.secsText?.setColor(hex(urgent ? VGA.maroon : TITLE));
    }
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
    const margin = width < 480 ? 8 : 16;
    const winW = Math.max(240, Math.min(width - margin * 2, 720));
    const winH = Math.max(220, Math.min(height - margin * 2 - padBand, 640));
    const winX = Math.floor((width - winW) / 2);
    const winY = Math.max(margin, Math.floor((height - padBand - winH) / 2));
    this.winRect = { x: winX, y: winY, width: winW, height: winH };
    this.desktop?.setSize(width, height);

    const innerX = winX + 9;
    const innerY = winY + TITLE_H + 11;
    const innerW = winW - 18;
    const innerH = winH - TITLE_H - 20;
    const tiny = innerH < 330;
    const gap = tiny ? 4 : 6;
    const centerX = innerX + Math.floor(innerW / 2);

    this.windowTitleText?.setPosition(winX + 32, winY + 6);
    this.windowMetaText?.setPosition(winX + winW - 9, winY + 6);

    const headerH = 16;
    const headerCenterY = innerY + Math.floor(headerH / 2);
    const timerH = tiny ? 10 : 12;
    let progressH = tiny ? 0 : 12;
    const metaH = 14;
    const buttonsH = tiny ? 44 : 52;
    const nextH = 44;

    const whyVisible = this.session.phase === "reveal" && !!this.session.question;
    const nextVisible = this.session.phase === "reveal";
    this.noticeText?.setWordWrapWidth(Math.max(80, innerW - 16));
    this.feedbackText?.setWordWrapWidth(Math.max(80, innerW - 26));
    this.whyText?.setWordWrapWidth(Math.max(80, innerW - 24));
    const noticeH = this.noticeText?.height ?? 0;
    const feedbackH = Math.max(18, (this.feedbackText?.height ?? 0) + 8);
    const whyH = whyVisible ? 10 + 14 + 4 + (this.whyText?.height ?? 0) + 10 : 0;

    const cardFor = (pH: number, nH: number): number => {
      const segs = 6 + (pH > 0 ? 1 : 0) + (nH > 0 ? 1 : 0) + (whyVisible ? 1 : 0) + (nextVisible ? 1 : 0);
      const others =
        headerH + timerH + pH + metaH + nH + buttonsH + feedbackH + whyH + (nextVisible ? nextH : 0);
      return Math.floor(innerH - others - gap * (segs - 1));
    };
    let showNotice = true;
    let cardH = cardFor(progressH, noticeH);
    if (cardH < 64 && progressH > 0) {
      progressH = 0;
      cardH = cardFor(progressH, noticeH);
    }
    if (cardH < 64 && showNotice) {
      showNotice = false;
      cardH = cardFor(progressH, 0);
    }
    cardH = Math.max(40, cardH);
    this.noticeText?.setVisible(showNotice);

    let y = innerY;

    this.roundText?.setVisible(this.session.onlineMode).setPosition(innerX, headerCenterY);
    this.scoreText?.setPosition(innerX + innerW, headerCenterY);
    y += headerH + gap;

    this.timerRect = { x: innerX, y, width: Math.max(60, innerW - 46), height: timerH };
    this.secsText?.setPosition(innerX + innerW, y + Math.floor(timerH / 2));
    y += timerH + gap;

    if (progressH > 0) {
      this.progressRect = { x: innerX, y, width: innerW, height: progressH };
      y += progressH + gap;
    } else {
      this.progressRect = { x: innerX, y, width: innerW, height: 0 };
    }

    this.categoryText?.setPosition(innerX, y + Math.floor(metaH / 2));
    const pipTotal = 3 * 10 + 2 * 4;
    const diffLabelW = this.diffNameText?.width ?? 0;
    const groupW = pipTotal + 6 + diffLabelW;
    const groupX = centerX - Math.floor(groupW / 2);
    this.metaPipX = groupX;
    this.metaPipY = y + 2;
    this.diffNameText?.setPosition(groupX + pipTotal + 6, y + Math.floor(metaH / 2));
    y += metaH + gap;

    if (showNotice) {
      this.noticeText?.setPosition(centerX, y);
      y += noticeH + gap;
    }

    this.cardRect = { x: innerX, y, width: innerW, height: cardH };
    this.fitStatement(innerW - 24, Math.max(24, cardH - 16));
    const statementH = this.statementText?.height ?? 0;
    this.statementText?.setPosition(centerX, y + Math.max(8, Math.floor((cardH - statementH) / 2)));
    y += cardH + gap;

    const btnW = Math.floor((innerW - gap) / 2);
    if (this.trueBtn) {
      this.sizeAnswerButton(this.trueBtn, btnW, buttonsH);
      this.trueBtn.container.setPosition(innerX + Math.floor(btnW / 2), y + Math.floor(buttonsH / 2));
    }
    if (this.falseBtn) {
      this.sizeAnswerButton(this.falseBtn, btnW, buttonsH);
      this.falseBtn.container.setPosition(
        innerX + btnW + gap + Math.floor(btnW / 2),
        y + Math.floor(buttonsH / 2),
      );
    }
    y += buttonsH + gap;

    this.feedbackRect = { x: innerX, y, width: innerW, height: feedbackH };
    this.feedbackText?.setPosition(innerX + 18, y + Math.floor(feedbackH / 2));
    y += feedbackH;

    if (whyVisible) {
      y += gap;
      this.whyRect = { x: innerX, y, width: innerW, height: whyH };
      this.whyTitleText?.setPosition(innerX + 12, y + 10);
      this.whyText?.setPosition(innerX + 12, y + 10 + 14 + 4);
      y += whyH;
    } else {
      this.whyRect = { x: innerX, y, width: innerW, height: 0 };
    }

    if (nextVisible) {
      y += gap;
      if (this.nextBtn) {
        const nextW = Math.min(220, Math.floor(innerW * 0.6));
        this.sizeNextButton(this.nextBtn, nextW, nextH);
        this.nextBtn.container.setPosition(centerX, y + Math.floor(nextH / 2));
      }
    }

    this.whyTitleText?.setVisible(whyVisible);
    this.whyText?.setVisible(whyVisible);
    this.nextBtn?.container.setVisible(nextVisible);

    this.drawChrome();
    this.drawCard();
    this.drawProgress();
    this.drawTimer();
    this.drawMetaPips();
    this.drawHearts(innerX, headerCenterY);
    this.drawFeedback();
    this.drawWhy();
    if (this.trueBtn) this.paintAnswerButton(this.trueBtn);
    if (this.falseBtn) this.paintAnswerButton(this.falseBtn);
    this.paintNextButton();
  }

  /** Steps the statement down 32 -> 24 -> 16 -> 14 -> 12 until it fits the card. */
  private fitStatement(width: number, height: number): void {
    const statement = this.statementText;
    if (!statement) return;
    statement.setWordWrapWidth(Math.max(80, width));
    for (const size of [32, 24, 16, 14, 12] as const) {
      statement.setFontSize(size);
      if (statement.height <= height || size === 12) return;
    }
  }

  private sizeAnswerButton(button: AnswerButton, width: number, height: number): void {
    button.width = width;
    button.height = height;
    button.zone.setSize(width, height);
    const input = button.zone.input;
    if (input?.hitArea instanceof Phaser.Geom.Rectangle) input.hitArea.setSize(width, height);
    button.label.setPosition(14, 0);
    button.hotkey.setPosition(Math.floor(width / 2) - 8, -Math.floor(height / 2) + 4);
  }

  private sizeNextButton(button: ActionButton, width: number, height: number): void {
    button.width = width;
    button.height = height;
    button.zone.setSize(width, height);
    const input = button.zone.input;
    if (input?.hitArea instanceof Phaser.Geom.Rectangle) input.hitArea.setSize(width, height);
    button.label.setPosition(-8, 0);
    button.hotkey.setPosition(Math.floor(width / 2) - 10, 0);
  }

  /* --------------------------------- drawing -------------------------------- */

  private drawChrome(): void {
    const g = this.chromeG;
    if (!g) return;
    g.clear();
    const { x, y, width, height } = this.winRect;
    hardShadow(g, x, y, width, height, 3);
    bevelRect(g, x, y, width, height, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    const titleX = x + 3;
    const titleY = y + 3;
    const titleW = width - 6;
    pixelRect(g, titleX, titleY, titleW, TITLE_H, TITLE);
    pixelRect(g, titleX, titleY + TITLE_H, titleW, 1, INK);
    const cy = titleY + Math.floor(TITLE_H / 2);
    pixelLine(g, titleX + 4, cy - 1, titleX + 7, cy + 2, TRUE_LIGHT, 2);
    pixelLine(g, titleX + 7, cy + 2, titleX + 12, cy - 3, TRUE_LIGHT, 2);
    pixelLine(g, titleX + 17, cy - 4, titleX + 23, cy + 2, FALSE_LIGHT, 2);
    pixelLine(g, titleX + 17, cy + 2, titleX + 23, cy - 4, FALSE_LIGHT, 2);
  }

  private drawCard(): void {
    const g = this.cardG;
    if (!g) return;
    g.clear();
    const { x, y, width, height } = this.cardRect;
    if (width <= 8 || height <= 4) return;
    wellRect(g, x, y, width, height, PAPER, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    pixelRect(g, x + 4, y + height - 5, width - 8, 1, MIX.silverLight);
  }

  private drawProgress(): void {
    const g = this.progressG;
    if (!g) return;
    g.clear();
    const { x, y, width, height } = this.progressRect;
    if (width <= 8 || height <= 4) return;
    wellRect(g, x, y, width, height, PAPER, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    const innerX = x + 3;
    const innerY = y + 3;
    const innerW = width - 6;
    const innerH = height - 6;
    const total = this.session.onlineMode ? this.session.raceTotalRounds : TOTAL;
    const cellGap = total > 24 ? 1 : 2;
    const cellW = Math.floor((innerW - cellGap * (total - 1)) / total);
    if (cellW <= 0) return;
    const current = this.session.questionIndex;
    const over = this.session.phase === "over";
    const reveal = this.session.phase === "reveal";
    for (let i = 0; i < total; i += 1) {
      let color: number;
      if (over) color = i <= current ? (this.session.winner === "win" ? TRUE_FACE : FALSE_FACE) : MUTED_FACE;
      else if (reveal && i === current)
        color = this.session.lastGood ? TRUE_FACE : FALSE_FACE;
      else if (i < current) color = TITLE;
      else if (i === current) color = ACCENT;
      else color = MUTED_FACE;
      pixelRect(g, innerX + i * (cellW + cellGap), innerY, cellW, innerH, color);
    }
  }

  private drawMetaPips(): void {
    const g = this.metaG;
    if (!g) return;
    g.clear();
    const item = this.session.question;
    if (!item) return;
    for (let i = 0; i < 3; i += 1) {
      const x = this.metaPipX + i * 14;
      const y = this.metaPipY;
      if (i < item.d) {
        pixelRect(g, x, y, 10, 10, TITLE);
      } else {
        pixelRect(g, x, y, 10, 10, INK_MUTED);
        pixelRect(g, x + 2, y + 2, 6, 6, PAPER);
      }
    }
  }

  private drawHearts(innerX: number, centerY: number): void {
    const g = this.heartsG;
    if (!g) return;
    g.clear();
    if (this.session.onlineMode) return;
    for (let i = 0; i < LIVES; i += 1) {
      const filled = i < this.session.lives;
      stampSprite(
        g,
        filled ? HEART_FULL : HEART_EMPTY,
        { X: filled ? VGA.red : INK_MUTED },
        innerX + 10 + i * 22,
        centerY,
        2,
      );
    }
  }

  private drawFeedback(): void {
    const g = this.feedbackG;
    if (!g) return;
    g.clear();
    const { x, y, width, height } = this.feedbackRect;
    if (width <= 8 || height <= 4) return;
    wellRect(g, x, y, width, height, PAPER, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    const color =
      this.feedbackTone === "good"
        ? TRUE_FACE
        : this.feedbackTone === "bad"
          ? FALSE_FACE
          : this.feedbackTone === "warn"
            ? WARN_DEEP
            : TITLE;
    pixelRect(g, x + 5, y + Math.floor((height - 8) / 2), 8, 8, color);
  }

  private drawWhy(): void {
    const g = this.whyG;
    if (!g) return;
    g.clear();
    const visible = this.session.phase === "reveal" && !!this.session.question;
    if (!visible) return;
    const { x, y, width, height } = this.whyRect;
    if (width <= 8 || height <= 4) return;
    wellRect(g, x, y, width, height, PAPER, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    pixelRect(g, x + 4, y + height - 5, width - 8, 1, MIX.silverLight);
  }

  /* --------------------------------- widgets -------------------------------- */

  private createAnswerButton(value: boolean): AnswerButton {
    const zone = this.add
      .rectangle(0, 0, 10, 10, VGA.black)
      .setInteractive({ useHandCursor: true });
    zone.on("pointerdown", () => {
      if (this.canAnswer()) this.session.answer(value);
    });
    const g = this.add.graphics();
    const label = this.add
      .text(0, 0, value ? "BENAR" : "SALAH", pixelTextStyle(16, hex(INK), { bold: true }))
      .setOrigin(0.5);
    const hotkey = this.add
      .text(0, 0, value ? "T" : "F", pixelTextStyle(12, hex(INK_MUTED), { bold: true }))
      .setOrigin(1, 0);
    const container = this.add.container(0, 0, [zone, g, label, hotkey]);
    return { container, g, label, hotkey, zone, width: 10, height: 10, value };
  }

  private createNextButton(): ActionButton {
    const zone = this.add
      .rectangle(0, 0, 10, 10, VGA.black)
      .setInteractive({ useHandCursor: true });
    zone.on("pointerdown", () => {
      if (
        this.session.phase === "reveal" &&
        !this.shell.isPaused() &&
        !this.shell.isDialogOpen()
      ) {
        this.session.next();
      }
    });
    const g = this.add.graphics();
    const label = this.add
      .text(0, 0, "Lanjut", pixelTextStyle(14, hex(VGA.white), { bold: true }))
      .setOrigin(0.5);
    const hotkey = this.add
      .text(0, 0, "Spasi", pixelTextStyle(12, hex(MIX.silverLight)))
      .setOrigin(1, 0.5);
    const container = this.add.container(0, 0, [zone, g, label, hotkey]);
    return { container, g, label, hotkey, zone, width: 10, height: 10 };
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

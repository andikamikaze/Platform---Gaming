/*
 * Phaser view for Geography Quiz: an OS 9x quiz window with a paper question
 * card, beveled answer buttons, a segmented progress well and a score HUD.
 * Rules, scoring and progress live in logic.ts/session.ts; this file renders a
 * session snapshot and forwards pointer, keyboard and pad input.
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
  pixelEllipse,
  pixelEllipseOutline,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  snapToPalette,
  wellRect,
} from "../../engine/pixel";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import { CAMPAIGN_LEVELS, flagDesign, type FlagDesign, type GqQuestion } from "./logic";
import { GqSession, type GqCheatAction, type GqPhase, type GqResult } from "./session";

const C = cartridge("geography-quiz");

/* OS 9x chrome: teal desktop, silver window, navy title bar, white paper. */
const DESKTOP = VGA.teal;
const DESKTOP_DEEP = MIX.deepTeal;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const PAPER = VGA.white;
const INK = VGA.black;
const INK_MUTED = MIX.inkMuted;
const TITLE = VGA.navy;
const TITLE_INK = VGA.white;
const ACCENT = C.accent;
const ACCENT_DEEP = VGA.navy;
const SUCCESS = VGA.green;
const SUCCESS_LIGHT = VGA.lime;
const SUCCESS_DEEP = MIX.deepGreen;
const DANGER = VGA.maroon;
const DANGER_LIGHT = VGA.red;
const DANGER_DEEP = MIX.deepMaroon;
const WARN = VGA.olive;
const WARN_LIGHT = VGA.yellow;

const TITLE_H = 22;

type UiSize = 12 | 14 | 16 | 24 | 32;
type FeedbackTone = "info" | "good" | "bad" | "warn";

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface OptionButton {
  container: Phaser.GameObjects.Container;
  g: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
  hotkey: Phaser.GameObjects.Text;
  zone: Phaser.GameObjects.Rectangle;
  width: number;
  height: number;
}

interface OptionPaint {
  face: number;
  light: number;
  dark: number;
  text: number;
  hotkey: number;
  alpha: number;
  mark: "none" | "check" | "cross";
  markColor: number;
}

export interface GeographyQuizSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

/** Small pixel globe: sea disc, blocky continents, meridian and equator. */
function drawGlobe(
  g: Phaser.GameObjects.Graphics,
  cx: number,
  cy: number,
  radius: number,
  sea: number,
  land: number,
  line: number,
): void {
  const r = Math.max(3, Math.round(radius));
  const x = Math.round(cx);
  const y = Math.round(cy);
  pixelEllipse(g, x, y, r, r, sea);
  pixelRect(g, x - r + 2, y - Math.floor(r / 2), Math.max(2, r - 2), Math.max(2, Math.floor(r / 2)), land);
  pixelRect(g, x + 1, y, Math.max(2, r - 2), Math.max(2, Math.floor(r / 2) + 1), land);
  pixelRect(
    g,
    x - Math.floor(r / 2),
    y + Math.floor(r / 2),
    Math.max(2, Math.floor(r / 2)),
    Math.max(1, r - Math.floor(r / 2) - 1),
    land,
  );
  pixelEllipseOutline(g, x, y, Math.max(1, Math.round(r * 0.45)), r, line, 1);
  pixelRect(g, x - r, y, r * 2 + 1, 1, line);
  pixelEllipseOutline(g, x, y, r, r, line, 1);
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

/** Phaser view for Geography Quiz; rules live in logic.ts and session.ts. */
export class GeographyQuizScene extends Phaser.Scene {
  readonly session: GqSession;

  private readonly shell: GameShell;
  private readonly hooks: GeographyQuizSceneHooks;
  private ready = false;
  private padsVisible = false;
  private wasBlocked = false;

  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private chromeG: Phaser.GameObjects.Graphics | null = null;
  private progressG: Phaser.GameObjects.Graphics | null = null;
  private timerG: Phaser.GameObjects.Graphics | null = null;
  private cardG: Phaser.GameObjects.Graphics | null = null;
  private flagG: Phaser.GameObjects.Graphics | null = null;
  private feedbackG: Phaser.GameObjects.Graphics | null = null;
  private wellsG: Phaser.GameObjects.Graphics | null = null;

  private windowTitleText: Phaser.GameObjects.Text | null = null;
  private windowMetaText: Phaser.GameObjects.Text | null = null;
  private titleText: Phaser.GameObjects.Text | null = null;
  private metaText: Phaser.GameObjects.Text | null = null;
  private secsText: Phaser.GameObjects.Text | null = null;
  private promptText: Phaser.GameObjects.Text | null = null;
  private feedbackText: Phaser.GameObjects.Text | null = null;
  private scoreLabel: Phaser.GameObjects.Text | null = null;
  private scoreValue: Phaser.GameObjects.Text | null = null;
  private passLabel: Phaser.GameObjects.Text | null = null;
  private passValue: Phaser.GameObjects.Text | null = null;
  private bestLabel: Phaser.GameObjects.Text | null = null;
  private bestValue: Phaser.GameObjects.Text | null = null;

  private readonly optionButtons: OptionButton[] = [];
  private resultTimer: Phaser.Time.TimerEvent | null = null;

  private winRect: Rect = { x: 0, y: 0, width: 0, height: 0 };
  private progressRect: Rect = { x: 0, y: 0, width: 0, height: 0 };
  private timerRect: Rect = { x: 0, y: 0, width: 0, height: 0 };
  private cardRect: Rect = { x: 0, y: 0, width: 0, height: 0 };
  private feedbackRect: Rect = { x: 0, y: 0, width: 0, height: 0 };
  private scoreWell: Rect = { x: 0, y: 0, width: 0, height: 0 };
  private passWell: Rect = { x: 0, y: 0, width: 0, height: 0 };
  private bestWell: Rect = { x: 0, y: 0, width: 0, height: 0 };

  private flagX = 0;
  private flagY = 0;
  private flagWidth = 0;
  private feedbackTone: FeedbackTone = "info";
  private secsTone: "calm" | "urgent" = "calm";
  private lastMotionKey = "";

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
    this.cameras.main.setBackgroundColor(DESKTOP);
    this.desktop = this.add
      .tileSprite(
        0,
        0,
        this.scale.width,
        this.scale.height,
        patternTexture(this, "geography-quiz-desktop", DESKTOP, DESKTOP_DEEP, DITHER.check50, 2),
      )
      .setOrigin(0, 0);

    this.chromeG = this.add.graphics();
    this.progressG = this.add.graphics();
    this.timerG = this.add.graphics();
    this.cardG = this.add.graphics();
    this.flagG = this.add.graphics();
    this.feedbackG = this.add.graphics();
    this.wellsG = this.add.graphics();

    this.windowTitleText = this.makeText("GEOGRAPHY.EXE", 12, hex(TITLE_INK), { bold: true });
    this.windowMetaText = this.makeText("LV 1", 12, hex(TITLE_INK), { originX: 1 });
    this.titleText = this.makeText("", 14, hex(INK), { bold: true });
    this.metaText = this.makeText("", 12, hex(INK_MUTED), { originX: 1 });
    this.secsText = this.makeText("", 12, hex(ACCENT_DEEP), { bold: true, originX: 1, originY: 0.5 });
    this.promptText = this.makeText("", 24, hex(INK), { family: "display", originX: 0.5 });
    this.feedbackText = this.makeText("", 12, hex(INK_MUTED), { originY: 0.5 });
    this.scoreLabel = this.makeText("SCORE", 12, hex(INK_MUTED), { bold: true });
    this.scoreValue = this.makeText("0", 24, hex(ACCENT_DEEP), { family: "display", originY: 0.5 });
    this.passLabel = this.makeText("PASS", 12, hex(INK_MUTED), { bold: true });
    this.passValue = this.makeText("0", 16, hex(INK), { family: "display", originY: 0.5 });
    this.bestLabel = this.makeText("BEST", 12, hex(INK_MUTED), { bold: true });
    this.bestValue = this.makeText("\u2014", 16, hex(INK), { family: "display", originY: 0.5 });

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

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.resultTimer?.remove(false);
    this.resultTimer = null;
    this.session.newGame();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.resultTimer?.remove(false);
    this.resultTimer = null;
    this.session.nextLevel();
  }

  /** Loads a level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.shell.hideDialog("result");
    this.resultTimer?.remove(false);
    this.resultTimer = null;
    this.session.cheatJump(Math.max(1, Math.floor(index)));
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    return {
      level: session.levelIndex,
      hint: `Levels 1-${CAMPAIGN_LEVELS}, 101+ endless. Jumps are practice runs.`,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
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

    this.windowMetaText?.setText(`LV ${session.levelIndex}`);
    this.titleText?.setText(session.level.name);
    this.metaText?.setText(`PASS ${session.passMark}/${session.total}`);
    this.promptText?.setText(phase === "over" ? "Level selesai." : (item?.prompt ?? ""));

    this.renderFeedback(item, phase);
    this.pulsePrompt();
  }

  /** Stepped fade on the prompt whenever the question or phase changes. */
  private pulsePrompt(): void {
    const prompt = this.promptText;
    if (!prompt) return;
    const key = `${this.session.levelIndex}:${this.session.questionIndex}:${this.session.phase}`;
    if (this.lastMotionKey === key) return;
    this.lastMotionKey = key;
    this.tweens.add({
      targets: prompt,
      alpha: { from: 0, to: 1 },
      duration: 160,
      ease: (t: number) => Math.floor(t * 4) / 4,
    });
  }

  private renderFeedback(item: GqQuestion | null, phase: GqPhase): void {
    const feedback = this.feedbackText;
    if (!feedback) return;
    this.feedbackTone = "info";
    feedback.setColor(hex(INK_MUTED));
    if (phase === "ask") {
      if (this.session.hintVisible && item) {
        feedback.setText(`Hint: ${item.hint}`).setColor(hex(MIX.deepOlive));
        this.feedbackTone = "warn";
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
      feedback.setText(`${prefix} ${item.explain}`).setColor(hex(this.session.lastGood ? SUCCESS : DANGER));
      this.feedbackTone = this.session.lastGood ? "good" : "bad";
      return;
    }
    feedback
      .setText(this.session.passed ? "Level cleared. Choose the next level." : "Not passed. Try the level again.")
      .setColor(hex(this.session.passed ? SUCCESS : DANGER));
    this.feedbackTone = this.session.passed ? "good" : "bad";
  }

  private renderOptions(): void {
    const item = this.session.question;
    const phase = this.session.phase;
    this.optionButtons.forEach((button, index) => {
      const option = item?.options[index];
      if (option === undefined) {
        button.container.setVisible(false);
        if (button.zone.input) button.zone.input.enabled = false;
        return;
      }
      button.container.setVisible(true);
      button.label.setText(option);

      const paint = this.optionPaint(index, option, item, phase);
      this.paintOption(button, paint);
      button.label.setColor(hex(paint.text));
      button.hotkey.setColor(hex(paint.hotkey));
      button.container.setAlpha(paint.alpha);
      if (button.zone.input) button.zone.input.enabled = phase === "ask";
    });
  }

  private optionPaint(index: number, option: string, item: GqQuestion | null, phase: GqPhase): OptionPaint {
    const base: OptionPaint = {
      face: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      text: INK,
      hotkey: INK_MUTED,
      alpha: 1,
      mark: "none",
      markColor: INK_MUTED,
    };
    if (phase === "reveal" && item) {
      if (option === item.answer) {
        return {
          ...base,
          face: SUCCESS,
          light: SUCCESS_LIGHT,
          dark: SUCCESS_DEEP,
          text: VGA.white,
          hotkey: VGA.white,
          mark: "check",
          markColor: VGA.white,
        };
      }
      if (this.session.picked === index) {
        return {
          ...base,
          face: DANGER,
          light: DANGER_LIGHT,
          dark: DANGER_DEEP,
          text: VGA.white,
          hotkey: VGA.white,
          mark: "cross",
          markColor: VGA.white,
        };
      }
      return { ...base, text: INK_MUTED, hotkey: INK_MUTED, alpha: 0.55 };
    }
    if (phase === "ask") {
      if (this.session.hintVisible && item && option === item.answer) {
        return { ...base, face: WARN_LIGHT, light: VGA.white, dark: WARN, hotkey: MIX.deepOlive };
      }
      return base;
    }
    return { ...base, text: INK_MUTED, hotkey: INK_MUTED, alpha: 0.5 };
  }

  private paintOption(button: OptionButton, paint: OptionPaint): void {
    const g = button.g;
    const w = button.width;
    const h = button.height;
    if (w <= 4 || h <= 4) return;
    const x = -Math.floor(w / 2);
    const y = -Math.floor(h / 2);
    g.clear();
    bevelRect(g, x, y, w, h, {
      fill: paint.face,
      light: paint.light,
      dark: paint.dark,
      thickness: 2,
    });
    // Second 1px bevel: the classic double-edged OS button.
    bevelRect(g, x + 2, y + 2, w - 4, h - 4, {
      light: paint.light,
      dark: paint.dark,
      thickness: 1,
    });

    const markX = x + w - 14;
    const markY = y + Math.floor(h / 2);
    if (paint.mark === "check") {
      pixelLine(g, markX - 4, markY, markX - 1, markY + 3, paint.markColor, 2);
      pixelLine(g, markX - 1, markY + 3, markX + 4, markY - 4, paint.markColor, 2);
    } else if (paint.mark === "cross") {
      pixelLine(g, markX - 4, markY - 4, markX + 4, markY + 4, paint.markColor, 2);
      pixelLine(g, markX + 4, markY - 4, markX - 4, markY + 4, paint.markColor, 2);
    }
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

    this.scoreValue?.setText(String(session.correct));
    this.passValue?.setText(`${session.correct}/${session.passMark}`);
    this.bestValue?.setText(session.bestLevel > 0 ? `LV ${session.bestLevel}` : "\u2014");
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
    const compact = innerH < 430;
    const tiny = innerH < 330;
    const gap = tiny ? 4 : 6;

    this.windowTitleText?.setPosition(winX + 23, winY + 6);
    this.windowMetaText?.setPosition(winX + winW - 9, winY + 6);

    const headerH = 16;
    const progressH = tiny ? 10 : 14;
    const timerH = tiny ? 8 : 10;
    const feedbackH = !tiny && innerW < 520 ? 30 : 18;
    const wellH = tiny ? 0 : compact ? 34 : 44;
    const optionGap = tiny ? 4 : 6;
    const optionRows = Math.ceil(Math.max(1, Math.min(4, this.session.question?.options.length ?? 4)) / 2);
    const optionMin = this.padsVisible ? 44 : tiny ? 30 : 36;
    const optionH = Math.max(optionMin, Math.min(56, Math.floor(innerH * 0.12)));
    const optionsH = optionRows * optionH + (optionRows - 1) * optionGap;

    const headerY = innerY;
    const progressY = headerY + headerH + 4;
    const timerY = progressY + progressH + 4;
    const cardY = timerY + timerH + gap;

    const wellsY = innerY + innerH - wellH;
    const feedbackY = (wellH > 0 ? wellsY - gap : innerY + innerH) - feedbackH;
    const optionsTop = feedbackY - gap - optionsH;
    const cardH = Math.max(40, optionsTop - gap - cardY);

    this.progressRect = { x: innerX, y: progressY, width: innerW, height: progressH };
    this.timerRect = { x: innerX, y: timerY, width: Math.max(60, innerW - 46), height: timerH };
    this.cardRect = { x: innerX, y: cardY, width: innerW, height: cardH };
    this.feedbackRect = { x: innerX, y: feedbackY, width: innerW, height: feedbackH };

    this.titleText?.setPosition(innerX, headerY);
    this.metaText?.setPosition(innerX + innerW, headerY);
    this.secsText?.setPosition(innerX + innerW, timerY + Math.floor(timerH / 2));

    /* Question card: flag stamp on top, prompt centred in what is left. */
    const design = flagDesign(this.session.question?.flag);
    const maxFlagH = Math.max(0, Math.floor(cardH * 0.42));
    const flagW = Math.min(150, Math.floor(innerW * 0.35), Math.floor(maxFlagH * 1.5));
    this.flagWidth = flagW >= 40 ? flagW : 0;
    const flagH = this.flagWidth > 0 ? Math.round((this.flagWidth * 40) / 60) : 0;
    this.flagX = innerX + Math.floor((innerW - this.flagWidth) / 2);
    this.flagY = cardY + 10;

    const promptTop = cardY + 10 + (flagH > 0 ? flagH + 10 : 0);
    const promptAreaH = cardH - (promptTop - cardY) - 10;
    this.fitPrompt(innerW - 24, promptAreaH);
    const promptH = this.promptText?.height ?? 0;
    this.promptText?.setPosition(
      innerX + Math.floor(innerW / 2),
      promptTop + Math.max(0, Math.floor((promptAreaH - promptH) / 2)),
    );

    /* Answer buttons: 2x2 beveled OS buttons. */
    const optionW = Math.floor((innerW - optionGap) / 2);
    this.optionButtons.forEach((button, index) => {
      const row = Math.floor(index / 2);
      const column = index % 2;
      const x = innerX + column * (optionW + optionGap) + Math.floor(optionW / 2);
      const y = optionsTop + row * (optionH + optionGap) + Math.floor(optionH / 2);
      button.container.setPosition(x, y);
      this.sizeOption(button, optionW, optionH);
    });

    this.feedbackText?.setPosition(innerX + 18, feedbackY + Math.floor(feedbackH / 2));
    this.feedbackText?.setWordWrapWidth(innerW - 26);

    /* HUD wells mirror the shell chips in-canvas. */
    const wellGap = 6;
    const usable = innerW - wellGap * 2;
    const scoreW = Math.floor(usable * 0.44);
    const passW = Math.floor(usable * 0.24);
    const bestW = usable - scoreW - passW;
    this.scoreWell = { x: innerX, y: wellsY, width: scoreW, height: wellH };
    this.passWell = { x: innerX + scoreW + wellGap, y: wellsY, width: passW, height: wellH };
    this.bestWell = { x: innerX + scoreW + passW + wellGap * 2, y: wellsY, width: bestW, height: wellH };
    const showWells = wellH > 0;
    const valueY = wellsY + Math.floor(wellH * 0.62);
    this.scoreLabel?.setVisible(showWells).setPosition(innerX + 6, wellsY + 2);
    this.scoreValue
      ?.setVisible(showWells)
      .setPosition(innerX + 6, valueY)
      .setFontSize(wellH >= 40 ? 24 : 16);
    this.passLabel?.setVisible(showWells).setPosition(this.passWell.x + 6, wellsY + 2);
    this.passValue?.setVisible(showWells).setPosition(this.passWell.x + 6, valueY);
    this.bestLabel?.setVisible(showWells).setPosition(this.bestWell.x + 6, wellsY + 2);
    this.bestValue?.setVisible(showWells).setPosition(this.bestWell.x + 6, valueY);

    this.drawChrome();
    this.drawCard();
    this.drawFlag(design);
    this.drawWells();
    this.drawProgress();
    this.drawTimer();
    this.renderOptions();
    this.drawFeedback();
  }

  /** Steps the prompt down 32 -> 24 -> 16 until it fits the card. */
  private fitPrompt(width: number, height: number): void {
    const prompt = this.promptText;
    if (!prompt) return;
    prompt.setWordWrapWidth(Math.max(80, width));
    for (const size of [32, 24, 16] as const) {
      prompt.setFontSize(size);
      if (prompt.height <= height || size === 16) return;
    }
  }

  private sizeOption(button: OptionButton, width: number, height: number): void {
    button.width = width;
    button.height = height;
    button.zone.setSize(width, height);
    const input = button.zone.input;
    if (input?.hitArea instanceof Phaser.Geom.Rectangle) input.hitArea.setSize(width, height);
    button.label.setWordWrapWidth(Math.max(40, width - 32));
    button.hotkey.setPosition(-Math.floor(width / 2) + 6, -Math.floor(height / 2) + 3);
  }

  /* --------------------------------- drawing ------------------------------- */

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
    drawGlobe(g, titleX + 9, titleY + Math.floor(TITLE_H / 2), 5, ACCENT, VGA.lime, VGA.white);
  }

  private drawCard(): void {
    const g = this.cardG;
    if (!g) return;
    g.clear();
    const { x, y, width, height } = this.cardRect;
    wellRect(g, x, y, width, height, PAPER, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    pixelRect(g, x + 4, y + height - 5, width - 8, 1, MIX.silverLight);
  }

  private drawWells(): void {
    const g = this.wellsG;
    if (!g) return;
    g.clear();
    for (const well of [this.scoreWell, this.passWell, this.bestWell]) {
      if (well.height <= 0) continue;
      wellRect(g, well.x, well.y, well.width, well.height, PAPER, {
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
    }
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
    const total = Math.max(1, this.session.total);
    const gap = total > 24 ? 1 : 2;
    const cellW = Math.floor((innerW - gap * (total - 1)) / total);
    if (cellW <= 0) return;
    const current = this.session.questionIndex;
    const over = this.session.phase === "over";
    for (let i = 0; i < total; i += 1) {
      let color: number;
      if (over) color = this.session.passed ? SUCCESS : i <= current ? DANGER : MIX.silverLight;
      else if (i < current) color = ACCENT_DEEP;
      else if (i === current) color = WARN_LIGHT;
      else color = MIX.silverLight;
      pixelRect(g, innerX + i * (cellW + gap), innerY, cellW, innerH, color);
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
    const gap = 1;
    const cellW = Math.floor((innerW - gap * (segments - 1)) / segments);
    if (cellW <= 0) return;
    const filled = ratio <= 0 ? 0 : Math.max(1, Math.round(ratio * segments));
    const color = ratio > 0.5 ? ACCENT_DEEP : ratio > 0.25 ? WARN : DANGER;
    for (let i = 0; i < filled; i += 1) {
      pixelRect(g, innerX + i * (cellW + gap), innerY, cellW, innerH, color);
    }

    this.secsText?.setText(active ? `${this.session.remainingSec}s` : "\u2013");
    const urgent = active && ratio <= 0.25;
    const tone = urgent ? "urgent" : "calm";
    if (tone !== this.secsTone) {
      this.secsTone = tone;
      this.secsText?.setColor(hex(urgent ? DANGER : ACCENT_DEEP));
    }
  }

  private drawFeedback(): void {
    const g = this.feedbackG;
    if (!g) return;
    g.clear();
    const { x, y, width, height } = this.feedbackRect;
    wellRect(g, x, y, width, height, PAPER, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    const color =
      this.feedbackTone === "good"
        ? SUCCESS
        : this.feedbackTone === "bad"
          ? DANGER
          : this.feedbackTone === "warn"
            ? WARN
            : ACCENT_DEEP;
    pixelRect(g, x + 5, y + Math.floor((height - 8) / 2), 8, 8, color);
  }

  private drawFlag(design: FlagDesign | null): void {
    const g = this.flagG;
    if (!g) return;
    g.clear();
    if (!design || this.flagWidth < 40) return;
    const w = this.flagWidth;
    const h = Math.round((w * 40) / 60);
    const x = this.flagX;
    const y = this.flagY;
    const sx = w / 60;
    const sy = h / 40;

    pixelRect(g, x - 3, y - 3, w + 6, h + 6, INK);
    pixelRect(g, x - 1, y - 1, w + 2, h + 2, PAPER);
    pixelRect(g, x, y, w, h, snapToPalette(design.background));
    for (const item of design.rects) {
      pixelRect(
        g,
        Math.round(x + item.x * sx),
        Math.round(y + item.y * sy),
        Math.max(1, Math.round(item.width * sx)),
        Math.max(1, Math.round(item.height * sy)),
        snapToPalette(item.color),
      );
    }
    for (const item of design.circles) {
      const r = Math.max(1, Math.round(item.radius * Math.min(sx, sy)));
      pixelEllipse(g, Math.round(x + item.cx * sx), Math.round(y + item.cy * sy), r, r, snapToPalette(item.color));
    }
  }

  /* --------------------------------- widgets ------------------------------- */

  private createOptionButton(index: number): OptionButton {
    const g = this.add.graphics();
    const label = this.add.text(0, 0, "", pixelTextStyle(14, hex(INK), { bold: true })).setOrigin(0.5);
    const hotkey = this.add.text(0, 0, String(index + 1), pixelTextStyle(12, hex(INK_MUTED), { bold: true }));
    const zone = this.add
      .rectangle(0, 0, 10, 10, 0x000000, 0.001)
      .setInteractive({ useHandCursor: true });
    zone.on("pointerdown", () => this.choose(index));
    const container = this.add.container(0, 0, [g, label, hotkey, zone]);
    return { container, g, label, hotkey, zone, width: 10, height: 10 };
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

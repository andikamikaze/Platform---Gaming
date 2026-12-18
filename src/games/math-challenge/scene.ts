/*
 * Phaser view for Math Challenge: an OS 9x exam window with a paper equation
 * well, a beveled answer keypad inside a sunken tray, a segmented clock and
 * score/lives wells. Rules live in logic.ts/session.ts; this scene only renders
 * a session snapshot and forwards input.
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
} from "../../engine/pixel";
import type { GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import { LIVES, TARGET, type MathQuestion } from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { MathChallengeSession, type MathLoseResult, type MathWinResult } from "./session";

const C = cartridge("math-challenge");

/* OS 9x chrome: silver window, navy title, paper wells on a teal desktop. */
const COL = {
  desktop: VGA.teal,
  desktopDeep: MIX.deepTeal,
  frame: VGA.silver,
  frameLight: VGA.white,
  frameDark: MIX.inkMuted,
  paper: VGA.white,
  ink: VGA.black,
  muted: MIX.inkMuted,
  brand: VGA.navy,
  brandDeep: MIX.deepNavy,
  accent: C.reward,
  hint: C.reward,
  ok: VGA.green,
  okLight: VGA.lime,
  okDeep: MIX.deepGreen,
  warn: VGA.olive,
  warnLight: VGA.yellow,
  bad: VGA.maroon,
  badLight: C.danger,
  badDeep: MIX.deepMaroon,
  silverLight: MIX.silverLight,
} as const;

const TITLE_H = 22;
const SEGMENTS = 10;

/** 12x10 title icon: a yellow plus in a white-framed navy tile. */
const TITLE_ICON = [
  "WWWWWWWWWWWW",
  "WNNNNNNNNNNW",
  "WNNNNYYNNNNW",
  "WNNNNYYNNNNW",
  "WNNYYYYYYNNW",
  "WNNYYYYYYNNW",
  "WNNNNYYNNNNW",
  "WNNNNYYNNNNW",
  "WNNNNNNNNNNW",
  "WWWWWWWWWWWW",
] as const;

/** 7x6 hearts for the lives well. */
const HEART_FULL = [
  ".AA.AA.",
  "AAAAAAA",
  "AAAAAAA",
  ".AAAAA.",
  "..AAA..",
  "...A...",
] as const;

const HEART_EMPTY = [
  ".AA.AA.",
  "A..A..A",
  "A.....A",
  ".A...A.",
  "..A.A..",
  "...A...",
] as const;

interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface OptionButton {
  /** Invisible interactive rectangle; the key face is drawn in the faces layer. */
  hit: Phaser.GameObjects.Rectangle;
  label: Phaser.GameObjects.Text;
  hotkey: Phaser.GameObjects.Text;
  box: Box;
}

interface WellNode {
  label: Phaser.GameObjects.Text;
  value: Phaser.GameObjects.Text;
  box: Box;
}

interface KeyState {
  fill: number;
  light: number;
  dark: number;
  raised: boolean;
  label: number;
  hint: boolean;
}

function emptyBox(): Box {
  return { left: 0, top: 0, width: 0, height: 0 };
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

  private backdrop: Phaser.GameObjects.TileSprite | null = null;
  private chrome: Phaser.GameObjects.Graphics | null = null;
  private faces: Phaser.GameObjects.Graphics | null = null;
  private timerG: Phaser.GameObjects.Graphics | null = null;

  private titleText: Phaser.GameObjects.Text | null = null;
  private metaText: Phaser.GameObjects.Text | null = null;
  private timerLabel: Phaser.GameObjects.Text | null = null;
  private eyebrowText: Phaser.GameObjects.Text | null = null;
  private questionText: Phaser.GameObjects.Text | null = null;
  private feedbackText: Phaser.GameObjects.Text | null = null;
  private secsText: Phaser.GameObjects.Text | null = null;
  private readonly wellNodes: WellNode[] = [];
  private readonly optionButtons: OptionButton[] = [];
  private resultTimer: Phaser.Time.TimerEvent | null = null;
  private flashTween: Phaser.Tweens.Tween | null = null;

  private win: Box = emptyBox();
  private titleBar: Box = emptyBox();
  private questionBox: Box = emptyBox();
  private feedbackBox: Box = emptyBox();
  private trayBox: Box = emptyBox();
  private timerTrack: Box = emptyBox();
  private timerInner: Box = emptyBox();

  private pressedIndex: number | null = null;
  private flashLevel = 0;
  private lastPhase: MathChallengeSession["phase"] | null = null;
  private lastSecsLabel = "";
  private lastSecsColor = -1;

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
    this.cameras.main.setBackgroundColor(COL.desktop);

    this.backdrop = this.add
      .tileSprite(
        0,
        0,
        10,
        10,
        patternTexture(this, "math-challenge-desktop", COL.desktop, COL.desktopDeep, DITHER.check50, 2),
      )
      .setOrigin(0, 0);
    this.chrome = this.add.graphics();
    this.faces = this.add.graphics();
    this.timerG = this.add.graphics();

    this.titleText = this.add
      .text(0, 0, "MATH.EXE", pixelTextStyle(12, hex(VGA.white), { bold: true }))
      .setOrigin(0, 0);
    this.metaText = this.add.text(0, 0, "", pixelTextStyle(12, hex(VGA.white))).setOrigin(1, 0);
    this.timerLabel = this.add
      .text(0, 0, "WAKTU", pixelTextStyle(12, hex(COL.muted), { bold: true }))
      .setOrigin(0, 0.5);
    this.eyebrowText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.brand), { bold: true }))
      .setOrigin(0, 0);
    this.questionText = this.add
      .text(0, 0, "", pixelTextStyle(32, hex(COL.ink), { family: "display" }))
      .setOrigin(0.5, 0.5);
    this.feedbackText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.muted), { bold: true }))
      .setOrigin(0, 0.5);
    this.secsText = this.add
      .text(0, 0, "", pixelTextStyle(14, hex(COL.ink), { bold: true }))
      .setOrigin(1, 0.5);

    this.wellNodes.length = 0;
    for (const label of ["SKOR", "NYAWA", "TERBAIK"]) {
      const labelText = this.add
        .text(0, 0, label, pixelTextStyle(12, hex(COL.muted), { bold: true }))
        .setOrigin(0, 0);
      const valueText = this.add
        .text(0, 0, "\u2014", pixelTextStyle(16, hex(COL.brand), { family: "display" }))
        .setOrigin(0, 0);
      this.wellNodes.push({ label: labelText, value: valueText, box: emptyBox() });
    }

    this.optionButtons.length = 0;
    for (let index = 0; index < 4; index += 1) this.optionButtons.push(this.createOptionButton(index));

    this.padsVisible = window.matchMedia?.("(pointer: coarse)").matches ?? false;
    this.shell.setPadsVisible(this.padsVisible);
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.resultTimer?.remove(false);
      this.flashTween?.stop();
      this.flashTween = null;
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

  /** Pause menu: wipes progress and starts a fresh run at level 1. */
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

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.shell.hideDialog("result");
    this.resultTimer?.remove(false);
    this.resultTimer = null;
    this.session.cheatJump(Math.max(1, Math.floor(index)));
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const level = this.session.levelIndex;
    return {
      level,
      hint: `Levels 1-${CAMPAIGN_LEVELS} campaign, 101+ endless. Jumps are practice runs.`,
      select: (value) => this.loadLevel(value),
      next: () => this.loadLevel(level + 1),
      prev: () => this.loadLevel(level - 1),
    };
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
  }

  private render(): void {
    const session = this.session;
    const item = session.question;
    const phase = session.phase;

    this.metaText?.setText(
      `${session.levelIndex <= CAMPAIGN_LEVELS ? "LV" : "ENDLESS"} ${session.levelIndex} \u00b7 ` +
        `${Math.min(session.questionIndex + 1, TARGET)}/${TARGET}`,
    );
    this.eyebrowText?.setText(
      phase === "over"
        ? session.winner === "win"
          ? "LEVEL SELESAI"
          : "GAME OVER"
        : session.level.name.toUpperCase(),
    );
    this.questionText?.setText(phase === "over" ? "Selesai" : item ? item.text : "Siap?");

    this.renderFeedback(item, phase);
    this.renderOptions(item);

    const scoreNode = this.wellNodes[0];
    const bestNode = this.wellNodes[2];
    scoreNode?.value.setText(String(session.score));
    bestNode?.value.setText(session.bestScore > 0 ? String(session.bestScore) : "\u2014");

    this.syncPhaseFx();
    this.layout();
    this.updateHud();
  }

  private renderFeedback(item: MathQuestion | null, phase: MathChallengeSession["phase"]): void {
    if (!this.feedbackText) return;
    let text = "";
    let tone: number = COL.muted;
    if (phase === "ask") {
      if (this.session.hintVisible && item) {
        text = `Hint: ${item.hint} = ${item.answer}`;
        tone = COL.warn;
      } else {
        text = "Pilih jawaban sebelum waktu habis!";
      }
    } else if (phase === "reveal" && item) {
      if (this.session.picked === null) {
        text = `Waktu habis! Jawaban: ${item.answer}`;
        tone = COL.bad;
      } else if (this.session.lastGood) {
        text = `Benar! +${this.session.lastGain}`;
        tone = COL.ok;
      } else {
        text = `Salah. Jawaban: ${item.answer}`;
        tone = COL.bad;
      }
    } else {
      text = this.session.winner === "win" ? "Level tuntas." : "Nyawa habis.";
    }
    this.feedbackText.setText(text).setColor(hex(tone));
  }

  private renderOptions(item: MathQuestion | null): void {
    const canAnswer = this.canAnswer();
    this.optionButtons.forEach((button, index) => {
      const value = item?.options[index];
      const shown = value !== undefined;
      button.hit.setVisible(shown);
      button.label.setVisible(shown);
      button.hotkey.setVisible(shown);
      if (!shown || value === undefined) {
        if (button.hit.input) button.hit.input.enabled = false;
        return;
      }
      const state = this.optionState(index);
      button.label.setText(String(value)).setColor(hex(state.label));
      button.hotkey.setColor(hex(state.hint ? COL.hint : state.label === COL.ink ? COL.muted : state.label));
      if (button.hit.input) button.hit.input.enabled = canAnswer;
    });
  }

  private optionState(index: number): KeyState {
    const item = this.session.question;
    const phase = this.session.phase;
    const value = item?.options[index];
    let fill: number = COL.frame;
    let light: number = COL.frameLight;
    let dark: number = COL.frameDark;
    let raised = true;
    let label: number = COL.ink;
    let hint = false;

    if (phase === "reveal" && item) {
      if (value === item.answer) {
        fill = COL.ok;
        light = COL.okLight;
        dark = COL.okDeep;
        label = VGA.white;
      } else if (this.session.picked === index) {
        fill = COL.bad;
        light = COL.badLight;
        dark = COL.badDeep;
        label = VGA.white;
      } else {
        fill = COL.silverLight;
        light = COL.frame;
        dark = COL.frameDark;
        raised = false;
        label = COL.muted;
      }
    } else if (!this.canAnswer()) {
      fill = COL.silverLight;
      light = COL.frame;
      dark = COL.frameDark;
      raised = false;
      label = COL.muted;
    } else if (this.session.hintVisible && value === item?.answer) {
      hint = true;
    }
    if (this.pressedIndex === index) raised = false;
    return { fill, light, dark, raised, label, hint };
  }

  /** Colour of the feedback status square for the current phase. */
  private feedbackTone(): number {
    if (this.session.phase === "reveal") return this.session.lastGood ? COL.ok : COL.bad;
    if (this.session.phase === "ask" && this.session.hintVisible) return COL.warn;
    return COL.brand;
  }

  /* --------------------------------- layout --------------------------------- */

  private layout(): void {
    if (!this.ready) return;
    const width = this.scale.width;
    const height = this.scale.height;
    const margin = width < 480 ? 8 : 16;
    const padBand = this.padsVisible ? Math.min(150, Math.max(84, height * 0.17)) : 12;
    const usable = Math.max(220, height - padBand - margin);
    const winW = Math.max(220, Math.min(width - margin * 2, 560));
    const winH = Math.max(200, Math.min(usable - margin, 600));
    const winX = Math.floor((width - winW) / 2);
    const winY = Math.max(0, Math.floor((usable - winH) / 2));

    this.win = { left: winX, top: winY, width: winW, height: winH };
    this.titleBar = { left: winX + 4, top: winY + 4, width: winW - 8, height: TITLE_H };
    this.titleText?.setPosition(this.titleBar.left + 20, this.titleBar.top + 4);
    this.metaText
      ?.setVisible(this.titleBar.width >= 280)
      .setPosition(this.titleBar.left + this.titleBar.width - 6, this.titleBar.top + 4);

    const innerX = winX + 10;
    const innerY = winY + 4 + TITLE_H + 8;
    const innerW = winW - 20;
    const innerH = winY + winH - 12 - innerY;

    const compact = innerH < 380;
    const tiny = innerH < 300;
    const gap = tiny ? 4 : compact ? 6 : 8;
    const timerH = tiny ? 14 : 18;
    const feedbackH = tiny ? 16 : 20;
    const wellsH = tiny ? 30 : compact ? 32 : 38;
    const keyGap = tiny ? 4 : 6;
    const trackH = tiny ? 10 : 14;
    const rowSpace = innerH - (timerH + feedbackH + wellsH + gap * 4);
    const questionH = Math.max(tiny ? 32 : 44, Math.min(150, Math.floor(rowSpace * 0.36)));
    const keyH = Math.max(tiny ? 22 : 32, Math.min(64, Math.floor((rowSpace - questionH - keyGap) / 2)));
    const keypadH = keyH * 2 + keyGap;
    const total = timerH + questionH + feedbackH + keypadH + wellsH + gap * 4;
    let y = innerY + Math.max(0, Math.floor((innerH - total) / 2));

    // Timer: label, segmented meter, seconds.
    const labelW = innerW >= 240 ? 46 : 0;
    const secsW = 38;
    const trackLeft = innerX + labelW;
    const trackW = Math.max(40, innerW - labelW - secsW - 4);
    const trackTop = y + Math.floor((timerH - trackH) / 2);
    this.timerTrack = { left: trackLeft, top: trackTop, width: trackW, height: trackH };
    this.timerInner = { left: trackLeft + 2, top: trackTop + 2, width: trackW - 4, height: trackH - 4 };
    const timerMid = y + Math.floor(timerH / 2);
    this.timerLabel?.setVisible(labelW > 0).setPosition(innerX, timerMid);
    this.secsText?.setPosition(innerX + innerW, timerMid);
    y += timerH + gap;

    // Equation paper well.
    this.questionBox = { left: innerX, top: y, width: innerW, height: questionH };
    this.eyebrowText?.setPosition(innerX + 8, y + 5);
    this.questionText
      ?.setFontSize(questionH >= 88 ? 32 : questionH >= 56 ? 24 : 16)
      .setWordWrapWidth(Math.max(80, innerW - 16))
      .setPosition(innerX + Math.floor(innerW / 2), y + 12 + Math.floor((questionH - 12) / 2));
    y += questionH + gap;

    // Feedback strip.
    this.feedbackBox = { left: innerX, top: y, width: innerW, height: feedbackH };
    this.feedbackText
      ?.setPosition(innerX + 22, y + Math.floor(feedbackH / 2))
      .setWordWrapWidth(Math.max(60, innerW - 30));
    y += feedbackH + gap;

    // Answer keys inside the sunken tray.
    const trayPad = 4;
    this.trayBox = { left: innerX, top: y, width: innerW, height: keypadH + trayPad * 2 };
    const keysLeft = innerX + trayPad;
    const keysTop = y + trayPad;
    const keyW = Math.floor((innerW - trayPad * 2 - keyGap) / 2);
    const keySize = keyH >= 52 ? 24 : keyH >= 36 ? 16 : 14;
    this.optionButtons.forEach((button, index) => {
      const column = index % 2;
      const row = Math.floor(index / 2);
      const left = keysLeft + column * (keyW + keyGap);
      const top = keysTop + row * (keyH + keyGap);
      button.box = { left, top, width: keyW, height: keyH };
      const cx = left + Math.floor(keyW / 2);
      const cy = top + Math.floor(keyH / 2);
      button.hit.setPosition(cx, cy).setSize(keyW, keyH);
      // Shape.setSize does not resize the interactive hit area, so sync it.
      const input = button.hit.input;
      if (input?.hitArea instanceof Phaser.Geom.Rectangle) input.hitArea.setSize(keyW, keyH);
      button.label.setFontSize(keySize).setPosition(cx, cy);
      button.hotkey.setPosition(left + keyW - 5, top + 3);
    });
    y += this.trayBox.height + gap;

    // Score / lives / best wells.
    const wellGap = 4;
    const wellW = Math.floor((innerW - wellGap * 2) / 3);
    const valueSize = wellsH >= 36 ? 16 : 14;
    this.wellNodes.forEach((node, index) => {
      node.box = { left: innerX + index * (wellW + wellGap), top: y, width: wellW, height: wellsH };
      node.label.setPosition(node.box.left + 6, y + 3);
      node.value
        .setFontSize(valueSize)
        .setPosition(node.box.left + 6, y + (wellsH >= 36 ? 16 : 14))
        .setVisible(index !== 1);
    });

    this.backdrop?.setPosition(0, 0).setSize(width, height);
    this.drawChrome();
    this.drawFaces();
    this.drawTimer();
  }

  /* --------------------------------- chrome --------------------------------- */

  private drawChrome(): void {
    const g = this.chrome;
    if (!g) return;
    g.clear();
    const win = this.win;
    if (win.width <= 0 || win.height <= 0) return;

    hardShadow(g, win.left, win.top, win.width, win.height, 3);
    bevelRect(g, win.left, win.top, win.width, win.height, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });

    const bar = this.titleBar;
    pixelRect(g, bar.left, bar.top, bar.width, bar.height, COL.brand);
    pixelRect(g, bar.left, bar.top + bar.height - 1, bar.width, 1, COL.brandDeep);
    stampSprite(
      g,
      TITLE_ICON,
      { W: VGA.white, N: COL.brand, Y: COL.accent },
      bar.left + 10,
      bar.top + Math.floor(bar.height / 2),
      1,
    );

    this.drawWell(g, this.questionBox);
    this.drawWell(g, this.feedbackBox);
    this.drawWell(g, this.trayBox);
    this.drawWell(g, this.timerTrack);
    for (const node of this.wellNodes) this.drawWell(g, node.box);
  }

  private drawWell(g: Phaser.GameObjects.Graphics, box: Box): void {
    if (box.width <= 0 || box.height <= 0) return;
    wellRect(g, box.left, box.top, box.width, box.height, COL.paper, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
  }

  /* ---------------------------------- faces --------------------------------- */

  private drawFaces(): void {
    const g = this.faces;
    if (!g) return;
    g.clear();

    this.optionButtons.forEach((button, index) => {
      const { left, top, width, height } = button.box;
      if (width <= 0 || height <= 0) return;
      const state = this.optionState(index);
      bevelRect(g, left, top, width, height, {
        fill: state.fill,
        light: state.light,
        dark: state.dark,
        raised: state.raised,
        thickness: 2,
      });
      if (state.hint) {
        const t = 2;
        pixelRect(g, left + 3, top + 3, width - 6, t, COL.hint);
        pixelRect(g, left + 3, top + height - 5, width - 6, t, COL.hint);
        pixelRect(g, left + 3, top + 3, t, height - 6, COL.hint);
        pixelRect(g, left + width - 5, top + 3, t, height - 6, COL.hint);
      }
    });

    // Lives: filled hearts for remaining, hollow ones for lost.
    const lives = this.wellNodes[1];
    if (lives && lives.box.width > 0) {
      const scale = lives.box.height >= 34 ? 2 : 1;
      const step = scale === 2 ? 16 : 9;
      const startX = lives.box.left + Math.floor((lives.box.width - (LIVES - 1) * step) / 2);
      const bandTop = lives.box.top + 15;
      const bandH = Math.max(6, lives.box.height - 17);
      const cy = bandTop + Math.floor(bandH / 2);
      for (let index = 0; index < LIVES; index += 1) {
        const filled = index < this.session.lives;
        stampSprite(
          g,
          filled ? HEART_FULL : HEART_EMPTY,
          { A: filled ? VGA.red : COL.frameDark },
          startX + index * step,
          cy,
          scale,
        );
      }
    }

    // Feedback status square with an info mark, check or cross.
    const feedback = this.feedbackBox;
    if (feedback.width > 0) {
      const iconX = feedback.left + 8;
      const iconY = feedback.top + Math.floor(feedback.height / 2) - 5;
      pixelRect(g, iconX, iconY, 10, 10, this.feedbackTone());
      const cx = iconX + 2;
      const cy = iconY + 2;
      if (this.session.phase === "reveal" && this.session.lastGood === true) {
        pixelLine(g, cx, cy + 3, cx + 2, cy + 5, VGA.white, 2);
        pixelLine(g, cx + 2, cy + 5, cx + 7, cy, VGA.white, 2);
      } else if (this.session.phase === "reveal") {
        pixelLine(g, cx, cy, cx + 6, cy + 6, VGA.white, 2);
        pixelLine(g, cx + 6, cy, cx, cy + 6, VGA.white, 2);
      } else {
        pixelRect(g, iconX + 4, iconY + 2, 2, 4, VGA.white);
        pixelRect(g, iconX + 4, iconY + 7, 2, 2, VGA.white);
      }
    }

    // Stepped green/red flash dithered inside the equation well.
    const question = this.questionBox;
    if (question.width > 0 && this.flashLevel > 0) {
      const tint = this.session.lastGood === true ? VGA.lime : COL.badLight;
      const pattern = this.flashLevel >= 3 ? DITHER.check50 : DITHER.check25;
      ditherFill(
        g,
        question.left + 2,
        question.top + 2,
        question.width - 4,
        question.height - 4,
        COL.paper,
        tint,
        pattern,
        4,
      );
    }
  }

  /* ---------------------------------- clock ---------------------------------- */

  private drawTimer(): void {
    const g = this.timerG;
    if (!g) return;
    g.clear();
    const inner = this.timerInner;
    const active = this.session.phase === "ask";
    const ratio = active ? Math.max(0, Math.min(1, this.session.remainingMs / this.session.timeLimitMs)) : 0;
    const color = ratio > 0.6 ? COL.ok : ratio > 0.3 ? COL.warn : COL.bad;
    const light = ratio > 0.6 ? COL.okLight : ratio > 0.3 ? COL.warnLight : COL.badLight;

    if (inner.width > 0 && inner.height > 0) {
      const gap = 2;
      const cellW = Math.floor((inner.width - gap * (SEGMENTS - 1)) / SEGMENTS);
      if (cellW > 0) {
        for (let index = 0; index < SEGMENTS; index += 1) {
          const x = inner.left + index * (cellW + gap);
          pixelRect(g, x, inner.top, cellW, inner.height, COL.silverLight);
          pixelRect(g, x, inner.top + inner.height - 1, cellW, 1, COL.frameDark);
        }
        const filled = active ? Math.max(0, Math.ceil(ratio * SEGMENTS)) : 0;
        for (let index = 0; index < filled; index += 1) {
          const x = inner.left + index * (cellW + gap);
          pixelRect(g, x, inner.top, cellW, inner.height, color);
          pixelRect(g, x, inner.top, cellW, 1, light);
        }
      }
    }

    const label = active ? `${this.session.remainingSec}s` : "\u2014";
    const labelColor = active && ratio <= 0.3 ? COL.bad : COL.ink;
    if (label !== this.lastSecsLabel || labelColor !== this.lastSecsColor) {
      this.lastSecsLabel = label;
      this.lastSecsColor = labelColor;
      this.secsText?.setText(label).setColor(hex(labelColor));
    }
  }

  /* --------------------------------- effects -------------------------------- */

  /** Stepped pop + colour flash whenever the phase changes. */
  private syncPhaseFx(): void {
    const phase = this.session.phase;
    if (phase === this.lastPhase) return;
    this.lastPhase = phase;
    this.flashTween?.stop();
    this.flashTween = null;
    this.flashLevel = 0;
    this.questionText?.setScale(1);
    if (phase !== "reveal") return;

    this.flashLevel = 3;
    const text = this.questionText;
    if (text) {
      text.setScale(1.1);
      this.tweens.add({
        targets: text,
        scaleX: 1,
        scaleY: 1,
        duration: 200,
        ease: (t: number) => Math.floor(t * 4) / 4,
      });
    }
    this.flashTween = this.tweens.add({
      targets: this,
      flashLevel: 0,
      duration: 420,
      ease: (t: number) => Math.floor(t * 3) / 3,
      onUpdate: () => this.drawFaces(),
      onComplete: () => {
        this.flashLevel = 0;
        this.drawFaces();
      },
    });
  }

  /* --------------------------------- widgets -------------------------------- */

  private createOptionButton(index: number): OptionButton {
    const hit = this.add
      .rectangle(0, 0, 10, 10, VGA.black, 0.001)
      .setInteractive({ useHandCursor: true });
    const label = this.add.text(0, 0, "", pixelTextStyle(16, hex(COL.ink), { bold: true })).setOrigin(0.5);
    const hotkey = this.add
      .text(0, 0, String(index + 1), pixelTextStyle(12, hex(COL.muted), { bold: true }))
      .setOrigin(1, 0);
    hit.on("pointerdown", () => {
      if (!this.canAnswer()) return;
      this.pressedIndex = index;
      this.drawFaces();
      this.session.answer(index);
    });
    hit.on("pointerup", () => {
      this.pressedIndex = null;
      this.drawFaces();
    });
    hit.on("pointerout", () => {
      this.pressedIndex = null;
      this.drawFaces();
    });
    return { hit, label, hotkey, box: emptyBox() };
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

  /* ---------------------------------- HUD ----------------------------------- */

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

/*
 * Phaser view for Periodic Quiz: an OS 9x periodic-table terminal. A silver
 * application window holds a navy title bar, a segmented clock, a paper
 * question card and a sunken table display of beveled element tiles. Rules
 * live in logic.ts/session.ts; this file only renders a session snapshot and
 * forwards pointer, keyboard and touch-pad input.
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
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  ELEMENTS,
  ELEMENT_BY_SYMBOL,
  FAMILIES,
  KIND_LABELS,
  LIVES,
  TABLE_COLUMNS,
  answerText,
  moveCursor,
  type PqElement,
  type PqFamily,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { PqSession, type PqCheatAction, type PqResult } from "./session";

const C = cartridge("periodic-quiz");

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
  brand: VGA.navy,
  brandDeep: MIX.deepNavy,
  tray: MIX.deepNavy,
  trayLight: VGA.silver,
  trayDark: VGA.black,
  silverLight: MIX.silverLight,
  ok: VGA.green,
  okLight: VGA.lime,
  okDeep: MIX.deepGreen,
  warn: VGA.olive,
  warnLight: VGA.yellow,
  bad: VGA.maroon,
  badLight: C.danger,
  badDeep: MIX.deepMaroon,
  cursor: VGA.yellow,
} as const;

const TITLE_H = 22;
const SEGMENTS = 10;
/** Display rows: periods 1-7, one spacer row, then the f-block rows. */
const GRID_ROWS = 10;
const WELL_LABELS = ["SCORE", "LIVES", "BEST"] as const;

/** 12x9 title icon: a stamped atom with a yellow nucleus. */
const TITLE_ICON = [
  "....WWWW....",
  "..WW....WW..",
  ".W...YY...W.",
  ".W..YYYY..W.",
  "W...YYYY...W",
  ".W..YYYY..W.",
  ".W...YY...W.",
  "..WW....WW..",
  "....WWWW....",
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

/* Family colours snapped to VGA steps; ink follows the fill's contrast. */
const FAMILY_FILL: Record<PqFamily, number> = {
  al: VGA.maroon,
  ae: MIX.brown,
  tm: VGA.olive,
  pt: VGA.green,
  ml: VGA.teal,
  nm: VGA.navy,
  hl: VGA.purple,
  ng: VGA.magenta,
  ln: MIX.brownLight,
  ac: VGA.blue,
  un: VGA.gray,
};

const FAMILY_INK: Record<PqFamily, number> = {
  al: VGA.white,
  ae: VGA.white,
  tm: VGA.white,
  pt: VGA.white,
  ml: VGA.white,
  nm: VGA.white,
  hl: VGA.white,
  ng: VGA.black,
  ln: VGA.black,
  ac: VGA.white,
  un: VGA.black,
};

interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface CellView {
  /** Invisible interactive rectangle; the tile face is drawn in the faces layer. */
  hit: Phaser.GameObjects.Rectangle;
  symbol: Phaser.GameObjects.Text;
  box: Box;
}

interface OptionView {
  container: Phaser.GameObjects.Container;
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

export interface PeriodicQuizSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
  onLevels: () => void;
}

function emptyBox(): Box {
  return { left: 0, top: 0, width: 0, height: 0 };
}

function boxAt(left: number, top: number, width: number, height: number): Box {
  return { left, top, width, height };
}

/** Clamps a computed size to the tested pixel-font steps. */
function snapSize(value: number): PixelTextSize {
  let best: PixelTextSize = 12;
  for (const size of [12, 14, 16, 24, 32] as const) {
    if (size <= value) best = size;
  }
  return best;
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

  private backdrop: Phaser.GameObjects.TileSprite | null = null;
  private chrome: Phaser.GameObjects.Graphics | null = null;
  private faces: Phaser.GameObjects.Graphics | null = null;
  private timerG: Phaser.GameObjects.Graphics | null = null;

  private titleText: Phaser.GameObjects.Text | null = null;
  private metaText: Phaser.GameObjects.Text | null = null;
  private timerLabel: Phaser.GameObjects.Text | null = null;
  private kindText: Phaser.GameObjects.Text | null = null;
  private promptText: Phaser.GameObjects.Text | null = null;
  private feedbackText: Phaser.GameObjects.Text | null = null;
  private focusText: Phaser.GameObjects.Text | null = null;
  private secsText: Phaser.GameObjects.Text | null = null;

  private readonly cellViews = new Map<string, CellView>();
  private readonly optionViews: OptionView[] = [];
  private readonly wellNodes: WellNode[] = [];
  private placeholderLanthanides: Phaser.GameObjects.Text | null = null;
  private placeholderActinides: Phaser.GameObjects.Text | null = null;

  private win: Box = emptyBox();
  private titleBar: Box = emptyBox();
  private timerBox: Box = emptyBox();
  private timerInner: Box = emptyBox();
  private questionBox: Box = emptyBox();
  private tableBox: Box = emptyBox();
  private tableInner: Box = emptyBox();
  private focusBox: Box = emptyBox();
  private feedbackBox: Box = emptyBox();

  private cursor = "H";
  private optionFocus = 0;
  private resultTimer: Phaser.Time.TimerEvent | null = null;
  private flashTween: Phaser.Tweens.Tween | null = null;
  private flashLevel = 0;
  private lastPhase: PqSession["phase"] | null = null;
  private lastSecsLabel = "";
  private lastSecsColor = -1;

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
    this.cameras.main.setBackgroundColor(COL.desktop);

    this.backdrop = this.add
      .tileSprite(
        0,
        0,
        10,
        10,
        patternTexture(this, "periodic-quiz-desktop", COL.desktop, COL.desktopDeep, DITHER.check50, 2),
      )
      .setOrigin(0, 0);
    this.chrome = this.add.graphics();
    this.faces = this.add.graphics();
    this.timerG = this.add.graphics();

    this.titleText = this.add
      .text(0, 0, "PERIODIC.EXE", pixelTextStyle(12, hex(VGA.white), { bold: true }))
      .setOrigin(0, 0.5);
    this.metaText = this.add.text(0, 0, "", pixelTextStyle(12, hex(VGA.white))).setOrigin(1, 0.5);
    this.timerLabel = this.add
      .text(0, 0, "TIME", pixelTextStyle(12, hex(COL.muted), { bold: true }))
      .setOrigin(0, 0.5);
    this.kindText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.brand), { bold: true }))
      .setOrigin(0, 0);
    this.promptText = this.add
      .text(0, 0, "", pixelTextStyle(24, hex(COL.ink), { family: "display" }))
      .setOrigin(0.5, 0.5);
    this.feedbackText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.muted), { bold: true }))
      .setOrigin(0, 0.5);
    this.focusText = this.add.text(0, 0, "", pixelTextStyle(12, hex(COL.muted))).setOrigin(0.5, 0.5);
    this.secsText = this.add
      .text(0, 0, "", pixelTextStyle(14, hex(COL.ink), { bold: true }))
      .setOrigin(1, 0.5);

    for (const label of WELL_LABELS) {
      this.wellNodes.push({
        label: this.add.text(0, 0, label, pixelTextStyle(12, hex(COL.muted), { bold: true })),
        value: this.add.text(0, 0, "\u2014", pixelTextStyle(16, hex(COL.brand), { family: "display" })),
        box: emptyBox(),
      });
    }

    for (const element of ELEMENTS) this.createCell(element);
    this.placeholderLanthanides = this.add
      .text(0, 0, "57-71", pixelTextStyle(12, hex(MIX.silverLight)))
      .setOrigin(0.5)
      .setVisible(false);
    this.placeholderActinides = this.add
      .text(0, 0, "89-103", pixelTextStyle(12, hex(MIX.silverLight)))
      .setOrigin(0.5)
      .setVisible(false);

    for (let index = 0; index < 4; index += 1) this.optionViews.push(this.createOption(index));

    this.padsVisible = window.matchMedia?.("(pointer: coarse)").matches ?? false;
    this.shell.setPadsVisible(this.padsVisible);
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.resultTimer?.remove(false);
      this.resultTimer = null;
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
    this.flashTween?.stop();
    this.flashTween = null;
    this.flashLevel = 0;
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
    for (const name of ["result", "help", "cheats", "levels"]) this.shell.hideDialog(name);
    this.resultTimer?.remove(false);
    this.resultTimer = null;
    this.flashTween?.stop();
    this.flashTween = null;
    this.flashLevel = 0;
    this.session.newGame();
  }

  startLevel(index: number): void {
    this.shell.hideDialog("result");
    this.resultTimer?.remove(false);
    this.resultTimer = null;
    this.session.startLevel(index);
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.startLevel(Math.max(1, Math.floor(index)));
    this.session.cheated = true;
    this.handleChange();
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
    const meta =
      session.phase === "over"
        ? `LV ${session.levelIndex} \u00b7 \u2013`
        : `LV ${session.levelIndex} \u00b7 ${Math.min(session.questionIndex + 1, session.total)}/${session.total}`;
    this.metaText?.setText(meta);
    this.kindText?.setText(
      session.phase === "over"
        ? session.cleared
          ? "LEVEL CLEARED"
          : "GAME OVER"
        : question
          ? KIND_LABELS[question.kind].toUpperCase()
          : "CAMPAIGN",
    );
    if (session.phase === "over") {
      this.promptText?.setText(session.cleared ? "Level cleared!" : "Out of lives.");
    } else {
      this.promptText?.setText(question?.prompt ?? "");
    }
    this.renderOptions();
    this.renderFocus();
    this.renderFeedback();
    this.syncPhaseFx();
    this.drawFaces();
  }

  private renderOptions(): void {
    const session = this.session;
    const question = session.question;
    const showOptions = question !== null && question.kind !== "find";
    this.optionViews.forEach((view, index) => {
      if (!showOptions || !question) {
        view.container.setVisible(false);
        return;
      }
      const option = question.options?.[index];
      if (option === undefined) {
        view.container.setVisible(false);
        return;
      }
      const hidden = session.phase === "ask" && session.fifty?.hidden.includes(index) === true;
      view.container.setVisible(!hidden);
      view.label.setText(option);
      const state = this.optionState(index);
      view.label.setColor(hex(state.label));
      const hotkeyInk = state.label === VGA.white ? MIX.silverLight : COL.muted;
      view.hotkey.setColor(hex(state.hint ? VGA.black : hotkeyInk));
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
    if (!element) return;
    this.focusText?.setText(
      `${element.symbol} ${element.name} \u00b7 #${element.number} \u00b7 ${FAMILIES[element.family].label}`,
    );
  }

  private renderFeedback(): void {
    const feedback = this.feedbackText;
    if (!feedback) return;
    const session = this.session;
    const question = session.question;
    feedback.setColor(hex(COL.muted));
    if (session.phase === "ask" && question) {
      if (session.hintVisible) {
        feedback.setText(`Hint: ${question.hint}`).setColor(hex(COL.warn));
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
        feedback.setText(`Time is up - it was ${answerText(question)}.${extra}`).setColor(hex(COL.bad));
      } else if (session.lastGood) {
        feedback.setText(`Correct!${extra}`).setColor(hex(COL.ok));
      } else {
        feedback.setText(`Wrong - it was ${answerText(question)}.${extra}`).setColor(hex(COL.bad));
      }
      return;
    }
    if (session.phase === "over") {
      feedback
        .setText(session.cleared ? "Choose the next level." : "Retry the level or open the level list.")
        .setColor(hex(session.cleared ? COL.ok : COL.bad));
    }
  }

  /* --------------------------------- faces --------------------------------- */

  private drawFaces(): void {
    const g = this.faces;
    if (!g) return;
    g.clear();
    this.drawTableFaces(g);
    this.drawOptionFaces(g);
    this.drawFeedbackIcon(g);
    this.drawLives(g);
    this.drawFlash(g);
  }

  private drawTableFaces(g: Phaser.GameObjects.Graphics): void {
    const session = this.session;
    const question = session.question;
    const find = question?.kind === "find";
    const asking = session.phase === "ask";
    const revealing = session.phase === "reveal";

    for (const element of ELEMENTS) {
      const view = this.cellViews.get(element.symbol);
      if (!view) continue;
      const box = view.box;
      if (box.width <= 0 || box.height <= 0) continue;
      const fill = FAMILY_FILL[element.family];
      let border: number | null = null;
      let dim = false;

      if (find && question && revealing) {
        if (element.symbol === question.answer) {
          border = VGA.lime;
        } else if (session.lastGood === false && session.picked === element.symbol) {
          border = VGA.red;
          dim = true;
        }
      }
      if (find && question && asking) {
        if ((session.hintVisible || session.revealAnswer) && element.symbol === question.answer) {
          border = VGA.yellow;
        }
        if (session.fifty?.row === element.row) border = VGA.yellow;
      }

      bevelRect(g, box.left, box.top, box.width, box.height, {
        fill,
        light: VGA.white,
        dark: VGA.black,
        thickness: 1,
      });
      if (dim) {
        ditherFill(
          g,
          box.left + 1,
          box.top + 1,
          box.width - 2,
          box.height - 2,
          fill,
          VGA.black,
          DITHER.check50,
          2,
        );
      }
      if (border !== null) this.drawBorder(g, box, border);
      if (element.symbol === this.cursor) this.drawCursor(g, box);
    }
  }

  private drawOptionFaces(g: Phaser.GameObjects.Graphics): void {
    this.optionViews.forEach((view, index) => {
      if (!view.container.visible) return;
      const box = view.box;
      if (box.width <= 0 || box.height <= 0) return;
      const state = this.optionState(index);
      bevelRect(g, box.left, box.top, box.width, box.height, {
        fill: state.fill,
        light: state.light,
        dark: state.dark,
        raised: state.raised,
        thickness: 2,
      });
      if (!state.hint) return;
      const t = 2;
      pixelRect(g, box.left + 3, box.top + 3, box.width - 6, t, VGA.yellow);
      pixelRect(g, box.left + 3, box.top + box.height - 5, box.width - 6, t, VGA.yellow);
      pixelRect(g, box.left + 3, box.top + 3, t, box.height - 6, VGA.yellow);
      pixelRect(g, box.left + box.width - 5, box.top + 3, t, box.height - 6, VGA.yellow);
    });
  }

  private drawFeedbackIcon(g: Phaser.GameObjects.Graphics): void {
    const box = this.feedbackBox;
    if (box.width <= 0 || box.height <= 0) return;
    const session = this.session;
    const tone =
      session.phase === "reveal"
        ? session.lastGood
          ? COL.ok
          : COL.bad
        : session.phase === "ask" && session.hintVisible
          ? COL.warn
          : COL.brand;
    const iconX = box.left + 8;
    const iconY = box.top + Math.floor(box.height / 2) - 5;
    pixelRect(g, iconX, iconY, 10, 10, tone);
    const cx = iconX + 2;
    const cy = iconY + 2;
    if (session.phase === "reveal" && session.lastGood === true) {
      pixelLine(g, cx, cy + 3, cx + 2, cy + 5, VGA.white, 2);
      pixelLine(g, cx + 2, cy + 5, cx + 7, cy, VGA.white, 2);
    } else if (session.phase === "reveal") {
      pixelLine(g, cx, cy, cx + 6, cy + 6, VGA.white, 2);
      pixelLine(g, cx + 6, cy, cx, cy + 6, VGA.white, 2);
    } else {
      pixelRect(g, iconX + 4, iconY + 2, 2, 4, VGA.white);
      pixelRect(g, iconX + 4, iconY + 7, 2, 2, VGA.white);
    }
  }

  private drawLives(g: Phaser.GameObjects.Graphics): void {
    const well = this.wellNodes[1]?.box;
    if (!well || well.width <= 0 || well.height <= 0) return;
    const slots = Math.max(LIVES, this.session.lives);
    const scale = well.height >= 34 && well.width >= slots * 16 ? 2 : 1;
    const step = scale === 2 ? 16 : 9;
    const startX = well.left + Math.floor((well.width - (slots - 1) * step) / 2);
    const cy = well.top + (well.height >= 34 ? 24 : 19);
    for (let index = 0; index < slots; index += 1) {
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

  private drawFlash(g: Phaser.GameObjects.Graphics): void {
    if (this.flashLevel <= 0) return;
    const box = this.questionBox;
    if (box.width <= 0 || box.height <= 0) return;
    const tint = this.session.lastGood === true ? VGA.lime : COL.badLight;
    const pattern = this.flashLevel >= 3 ? DITHER.check50 : DITHER.check25;
    ditherFill(g, box.left + 2, box.top + 2, box.width - 4, box.height - 4, COL.paper, tint, pattern, 4);
  }

  private drawBorder(g: Phaser.GameObjects.Graphics, box: Box, color: number): void {
    const t = Math.min(2, Math.floor(Math.min(box.width, box.height) / 3));
    if (t <= 0) return;
    pixelRect(g, box.left, box.top, box.width, t, color);
    pixelRect(g, box.left, box.top + box.height - t, box.width, t, color);
    pixelRect(g, box.left, box.top, t, box.height, color);
    pixelRect(g, box.left + box.width - t, box.top, t, box.height, color);
  }

  private drawCursor(g: Phaser.GameObjects.Graphics, box: Box): void {
    const t = 2;
    const len = Math.max(2, Math.min(5, Math.floor(Math.min(box.width, box.height) / 3)));
    const x0 = box.left + 1;
    const y0 = box.top + 1;
    const x1 = box.left + box.width - 1;
    const y1 = box.top + box.height - 1;
    pixelRect(g, x0, y0, len, t, COL.cursor);
    pixelRect(g, x0, y0, t, len, COL.cursor);
    pixelRect(g, x1 - len, y0, len, t, COL.cursor);
    pixelRect(g, x1 - t, y0, t, len, COL.cursor);
    pixelRect(g, x0, y1 - t, len, t, COL.cursor);
    pixelRect(g, x0, y1 - len, t, len, COL.cursor);
    pixelRect(g, x1 - len, y1 - t, len, t, COL.cursor);
    pixelRect(g, x1 - t, y1 - len, t, len, COL.cursor);
  }

  private optionState(index: number): KeyState {
    const item = this.session.question;
    const phase = this.session.phase;
    const value = item?.options?.[index];

    if (phase === "ask") {
      if ((this.session.hintVisible || this.session.revealAnswer) && value === item?.answer) {
        return {
          fill: COL.warn,
          light: COL.warnLight,
          dark: MIX.deepOlive,
          raised: true,
          label: VGA.black,
          hint: true,
        };
      }
      if (index === this.optionFocus) {
        return {
          fill: COL.brand,
          light: VGA.blue,
          dark: COL.brandDeep,
          raised: true,
          label: VGA.white,
          hint: false,
        };
      }
      return {
        fill: COL.frame,
        light: COL.frameLight,
        dark: COL.frameDark,
        raised: true,
        label: COL.ink,
        hint: false,
      };
    }
    if (phase === "reveal") {
      if (value !== undefined && value === item?.answer) {
        return {
          fill: COL.ok,
          light: COL.okLight,
          dark: COL.okDeep,
          raised: false,
          label: VGA.white,
          hint: false,
        };
      }
      if (this.session.picked === index) {
        return {
          fill: COL.bad,
          light: COL.badLight,
          dark: COL.badDeep,
          raised: false,
          label: VGA.white,
          hint: false,
        };
      }
      return {
        fill: COL.silverLight,
        light: COL.frame,
        dark: COL.frameDark,
        raised: false,
        label: COL.muted,
        hint: false,
      };
    }
    return {
      fill: COL.silverLight,
      light: COL.frame,
      dark: COL.frameDark,
      raised: false,
      label: COL.muted,
      hint: false,
    };
  }

  /* --------------------------------- clock --------------------------------- */

  private drawTimer(): void {
    const g = this.timerG;
    if (!g) return;
    g.clear();
    const inner = this.timerInner;
    const active = this.session.phase === "ask";
    const ratio = active ? Math.max(0, Math.min(1, this.session.remainingMs / this.session.timeLimitMs)) : 0;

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
        const color = ratio > 0.6 ? COL.ok : ratio > 0.3 ? COL.warn : COL.bad;
        const light = ratio > 0.6 ? COL.okLight : ratio > 0.3 ? COL.warnLight : COL.badLight;
        for (let index = 0; index < filled; index += 1) {
          const x = inner.left + index * (cellW + gap);
          pixelRect(g, x, inner.top, cellW, inner.height, color);
          pixelRect(g, x, inner.top, cellW, 1, light);
        }
      }
    }

    const label = active ? `${this.session.remainingSec}s` : "\u2013";
    const color = active ? (ratio <= 0.3 ? COL.bad : COL.ink) : COL.muted;
    if (label !== this.lastSecsLabel || color !== this.lastSecsColor) {
      this.lastSecsLabel = label;
      this.lastSecsColor = color;
      this.secsText?.setText(label).setColor(hex(color));
    }
  }

  /* --------------------------------- effects -------------------------------- */

  /** Stepped flash + pop whenever the phase changes to a reveal. */
  private syncPhaseFx(): void {
    const phase = this.session.phase;
    if (phase === this.lastPhase) return;
    this.lastPhase = phase;
    this.flashTween?.stop();
    this.flashTween = null;
    this.flashLevel = 0;
    this.promptText?.setScale(1);
    if (phase !== "reveal") return;

    const reduced =
      typeof window !== "undefined" &&
      (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false);
    if (reduced) return;

    this.flashLevel = 3;
    const prompt = this.promptText;
    if (prompt) {
      prompt.setScale(1.08);
      this.tweens.add({
        targets: prompt,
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

  /* --------------------------------- layout -------------------------------- */

  private layout(): void {
    if (!this.ready) return;
    const width = this.scale.width;
    const height = this.scale.height;
    const padBand = this.padsVisible ? Math.min(150, Math.max(84, height * 0.17)) : 12;
    const usable = Math.max(240, Math.floor(height - padBand - 12));
    const margin = Math.max(8, Math.min(16, Math.round(width * 0.02)));
    const winW = Math.max(220, Math.floor(Math.min(width - margin * 2, 760)));
    const winH = Math.max(200, Math.min(usable - margin, 640));
    const winX = Math.floor((width - winW) / 2);
    const winY = Math.max(0, Math.floor((usable - winH) / 2));

    this.win = boxAt(winX, winY, winW, winH);
    this.titleBar = boxAt(winX + 4, winY + 4, winW - 8, TITLE_H);
    this.titleText?.setPosition(this.titleBar.left + 20, this.titleBar.top + Math.floor(TITLE_H / 2));
    this.metaText
      ?.setVisible(this.titleBar.width >= 260)
      .setPosition(this.titleBar.left + this.titleBar.width - 6, this.titleBar.top + Math.floor(TITLE_H / 2));

    const pad = winW < 360 ? 6 : 8;
    const innerX = winX + pad;
    const innerY = winY + 4 + TITLE_H + pad;
    const innerW = winW - pad * 2;
    const innerH = winY + winH - pad - innerY;
    if (innerW <= 0 || innerH <= 0) return;

    const compact = innerH < 420;
    const tiny = innerH < 330;
    const gap = tiny ? 4 : compact ? 6 : 8;
    const timerH = tiny ? 14 : 18;
    const feedbackH = tiny ? 16 : 20;
    const wellsH = tiny ? 28 : compact ? 32 : 38;

    const question = this.session.question;
    const showOptions = question !== null && question.kind !== "find";
    const columns = innerW >= 300 ? 2 : 1;
    const optionRows = showOptions ? Math.ceil(4 / columns) : 0;
    const optionGap = 4;
    const optionH = showOptions ? Math.max(32, Math.min(56, Math.floor(innerH * 0.11))) : 0;
    const optionsH = showOptions ? optionRows * optionH + (optionRows - 1) * optionGap : 0;
    const focusH = showOptions ? 0 : 16;
    const questionH = Math.max(tiny ? 40 : 48, Math.min(120, Math.floor(innerH * 0.22)));
    const fixed = timerH + questionH + optionsH + focusH + feedbackH + wellsH + gap * 5;
    const tableH = Math.max(48, innerH - fixed);
    const total = timerH + questionH + tableH + optionsH + focusH + feedbackH + wellsH + gap * 5;
    let y = innerY + Math.max(0, Math.floor((innerH - total) / 2));

    // Clock row: label, segmented meter, seconds.
    const labelW = innerW >= 260 ? 46 : 0;
    const secsW = 38;
    const trackH = Math.max(8, timerH - 4);
    const trackLeft = innerX + labelW;
    const trackW = Math.max(40, innerW - labelW - secsW - 4);
    const trackTop = y + Math.floor((timerH - trackH) / 2);
    this.timerBox = boxAt(trackLeft, trackTop, trackW, trackH);
    this.timerInner = boxAt(trackLeft + 2, trackTop + 2, trackW - 4, trackH - 4);
    this.timerLabel?.setVisible(labelW > 0).setPosition(innerX, y + Math.floor(timerH / 2));
    this.secsText?.setPosition(innerX + innerW, y + Math.floor(timerH / 2));
    y += timerH + gap;

    // Paper question card.
    this.questionBox = boxAt(innerX, y, innerW, questionH);
    this.kindText?.setPosition(innerX + 8, y + 4);
    this.promptText
      ?.setFontSize(snapSize(questionH >= 110 ? 32 : questionH >= 62 ? 24 : 16))
      .setWordWrapWidth(Math.max(80, innerW - 16))
      .setPosition(innerX + Math.floor(innerW / 2), y + 10 + Math.floor((questionH - 10) / 2));
    y += questionH + gap;

    // Sunken table display.
    this.tableBox = boxAt(innerX, y, innerW, tableH);
    const trayPad = 6;
    this.tableInner = boxAt(innerX + trayPad, y + trayPad, innerW - trayPad * 2, tableH - trayPad * 2);
    this.layoutTable();
    y += tableH + gap;

    // Answer keys, or the focus strip for find questions.
    this.focusBox = emptyBox();
    if (showOptions) {
      const keyGap = 4;
      const keyW = columns === 2 ? Math.floor((innerW - keyGap) / 2) : innerW;
      this.optionViews.forEach((view, index) => {
        const row = Math.floor(index / columns);
        const column = index % columns;
        const left = innerX + column * (keyW + keyGap);
        const top = y + row * (optionH + keyGap);
        view.box = boxAt(left, top, keyW, optionH);
        view.container.setPosition(left + Math.floor(keyW / 2), top + Math.floor(optionH / 2));
        view.hit.setSize(keyW, optionH);
        this.syncHit(view.hit, keyW, optionH);
        view.label
          .setFontSize(snapSize(optionH >= 52 ? 24 : optionH >= 36 ? 16 : 14))
          .setWordWrapWidth(Math.max(60, keyW - 24))
          .setPosition(0, 0);
        view.hotkey.setPosition(-Math.floor(keyW / 2) + 6, -Math.floor(optionH / 2) + 4);
      });
      y += optionsH + gap;
    } else {
      this.focusBox = boxAt(innerX, y, innerW, focusH);
      this.focusText
        ?.setPosition(innerX + Math.floor(innerW / 2), y + Math.floor(focusH / 2))
        .setOrigin(0.5, 0.5);
      y += focusH + gap;
    }

    // Feedback strip.
    this.feedbackBox = boxAt(innerX, y, innerW, feedbackH);
    this.feedbackText
      ?.setFontSize(12)
      .setWordWrapWidth(Math.max(60, innerW - 30))
      .setPosition(innerX + 22, y + Math.floor(feedbackH / 2));
    y += feedbackH + gap;

    // Score / lives / best wells.
    const wellGap = 4;
    const wellW = Math.floor((innerW - wellGap * 2) / 3);
    const valueSize = snapSize(wellsH >= 36 ? 16 : 14);
    this.wellNodes.forEach((node, index) => {
      const left = innerX + index * (wellW + wellGap);
      node.box = boxAt(left, y, wellW, wellsH);
      node.label.setPosition(left + 5, y + 3);
      node.value.setFontSize(valueSize).setPosition(left + 5, y + (wellsH >= 36 ? 15 : 13));
    });

    this.backdrop?.setPosition(0, 0).setSize(width, height);
    this.drawChrome();
    this.drawFaces();
    this.drawTimer();
  }

  private layoutTable(): void {
    const inner = this.tableInner;
    if (inner.width <= 0 || inner.height <= 0) return;
    const gap = inner.width >= 420 ? 2 : 1;
    let cellH = Math.floor((inner.height - gap * (GRID_ROWS - 1)) / GRID_ROWS);
    cellH = Math.max(6, Math.min(30, cellH));
    let cellW = Math.floor((inner.width - gap * (TABLE_COLUMNS - 1)) / TABLE_COLUMNS);
    cellW = Math.max(6, Math.min(cellW, Math.floor(cellH * 1.8)));

    const gridW = cellW * TABLE_COLUMNS + gap * (TABLE_COLUMNS - 1);
    const gridH = cellH * GRID_ROWS + gap * (GRID_ROWS - 1);
    const left = inner.left + Math.floor((inner.width - gridW) / 2);
    const top = inner.top + Math.floor((inner.height - gridH) / 2);

    const symbolSize = snapSize(cellH >= 26 ? 16 : cellH >= 18 ? 14 : 12);

    for (const element of ELEMENTS) {
      const view = this.cellViews.get(element.symbol);
      if (!view) continue;
      const x = left + (element.col - 1) * (cellW + gap);
      const cellY = top + (element.row - 1) * (cellH + gap);
      view.box = boxAt(x, cellY, cellW, cellH);
      view.hit
        .setPosition(x + Math.floor(cellW / 2), cellY + Math.floor(cellH / 2))
        .setSize(cellW, cellH);
      this.syncHit(view.hit, cellW, cellH);
      view.symbol
        .setFontSize(symbolSize)
        .setPosition(x + Math.floor(cellW / 2), cellY + Math.floor(cellH / 2));
    }

    const placeholderX = left + 2 * (cellW + gap) + Math.floor(cellW / 2);
    const showPlaceholder = cellW >= 34 && cellH >= 16;
    this.placeholderLanthanides
      ?.setVisible(showPlaceholder)
      .setFontSize(12)
      .setPosition(placeholderX, top + 5 * (cellH + gap) + Math.floor(cellH / 2));
    this.placeholderActinides
      ?.setVisible(showPlaceholder)
      .setFontSize(12)
      .setPosition(placeholderX, top + 6 * (cellH + gap) + Math.floor(cellH / 2));
  }

  /* --------------------------------- chrome -------------------------------- */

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
    bevelRect(g, win.left + 2, win.top + 2, win.width - 4, win.height - 4, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 1,
    });

    const bar = this.titleBar;
    pixelRect(g, bar.left, bar.top, bar.width, bar.height, COL.brand);
    pixelRect(g, bar.left, bar.top + bar.height - 1, bar.width, 1, COL.brandDeep);
    stampSprite(g, TITLE_ICON, { W: VGA.white, Y: VGA.yellow }, bar.left + 10, bar.top + Math.floor(bar.height / 2), 1);

    this.drawWell(g, this.timerBox);
    this.drawWell(g, this.questionBox);
    if (this.tableBox.width > 0 && this.tableBox.height > 0) {
      bevelRect(g, this.tableBox.left, this.tableBox.top, this.tableBox.width, this.tableBox.height, {
        raised: false,
        fill: COL.tray,
        light: COL.trayLight,
        dark: COL.trayDark,
        thickness: 2,
      });
    }
    this.drawWell(g, this.focusBox);
    this.drawWell(g, this.feedbackBox);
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

  /* -------------------------------- widgets -------------------------------- */

  private createCell(element: PqElement): void {
    const ink = FAMILY_INK[element.family];
    const hit = this.add
      .rectangle(0, 0, 10, 10, VGA.black, 0.001)
      .setInteractive({ useHandCursor: true });
    const symbol = this.add
      .text(0, 0, element.symbol, pixelTextStyle(12, hex(ink), { family: "display" }))
      .setOrigin(0.5);
    hit.on("pointerover", () => {
      if (this.cursor === element.symbol) return;
      this.cursor = element.symbol;
      this.renderFocus();
      this.drawFaces();
    });
    hit.on("pointerdown", () => this.chooseElement(element.symbol));
    this.cellViews.set(element.symbol, { hit, symbol, box: emptyBox() });
  }

  private createOption(index: number): OptionView {
    const hit = this.add
      .rectangle(0, 0, 10, 10, VGA.black, 0.001)
      .setInteractive({ useHandCursor: true });
    const label = this.add.text(0, 0, "", pixelTextStyle(16, hex(COL.ink), { bold: true })).setOrigin(0.5);
    const hotkey = this.add
      .text(0, 0, String(index + 1), pixelTextStyle(12, hex(COL.muted), { bold: true }))
      .setOrigin(0, 0);
    const container = this.add.container(0, 0, [hit, label, hotkey]);
    hit.on("pointerdown", () => this.chooseOption(index));
    hit.on("pointerover", () => {
      if (this.optionFocus === index) return;
      this.optionFocus = index;
      this.renderOptions();
      this.drawFaces();
    });
    return { container, hit, label, hotkey, box: emptyBox() };
  }

  /** Shape.setSize does not resize the interactive hit area, so sync it. */
  private syncHit(hit: Phaser.GameObjects.Rectangle, width: number, height: number): void {
    const input = hit.input;
    if (input?.hitArea instanceof Phaser.Geom.Rectangle) input.hitArea.setSize(width, height);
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
        this.renderFocus();
        this.drawFaces();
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
      this.drawFaces();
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
      this.renderFocus();
      this.drawFaces();
      return;
    }
    const step = dx < 0 || dy < 0 ? -1 : 1;
    this.optionFocus = (this.optionFocus + step + 4) % 4;
    this.renderOptions();
    this.drawFaces();
  }

  private padPick(): void {
    if (this.session.question?.kind === "find") this.chooseElement(this.cursor);
    else this.chooseOption(this.optionFocus);
  }

  private chooseElement(symbol: string): void {
    this.cursor = symbol;
    this.renderFocus();
    this.drawFaces();
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (this.session.phase !== "ask" || this.session.question?.kind !== "find") return;
    this.session.answer(symbol);
  }

  private chooseOption(index: number): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (this.session.phase !== "ask" || this.session.question?.kind === "find") return;
    if (this.session.fifty?.hidden.includes(index)) return;
    this.optionFocus = index;
    this.renderOptions();
    this.drawFaces();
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

  /* ---------------------------------- HUD ----------------------------------- */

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

    const values = [String(session.correct), "", String(session.bestScore)];
    this.wellNodes.forEach((node, index) => node.value.setText(values[index] ?? ""));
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

  /* -------------------------------- results -------------------------------- */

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

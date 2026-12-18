/*
 * Phaser view for charades: an OS 9x game window with a paper prompt card,
 * beveled answer controls, status wells and a segmented round clock. All rules
 * live in logic.ts/session.ts; this scene only renders a session snapshot and
 * forwards input.
 */
import Phaser from "phaser";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  fillPolygon,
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
import {
  CAMPAIGN_LEVELS,
  DEFAULT_PARTY_TIME,
  MAX_LEVEL,
  MAX_TYPED,
  categoryLabel,
  levelLabel,
  type CharadesRound,
} from "./logic";
import {
  CharadesSession,
  type CharadesState,
  type CheatAction,
  type Feedback,
} from "./session";

const C = cartridge("charades");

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
const GAP = 6;
const WELL_H = 38;

/** 12x10 speech-bubble stamp for the window title bar. */
const TITLE_ICON = [
  "..AAAAAAAA..",
  ".AAAAAAAAAA.",
  "AAAAAAAAAAAA",
  "AAAAAAAAAAAA",
  "AAAAAAAAAAAA",
  ".AAAAAAAAAA.",
  "..AAAAAAAA..",
  "...AAA......",
  "..AAA.......",
  ".AAA........",
] as const;

type UiSize = 12 | 14 | 16 | 24 | 32;
type TextFamily = "ui" | "display";

export interface CharadesSceneHooks {
  onHelp?: () => void;
  onCheats?: () => void;
  onParty?: () => void;
}

interface ButtonStyle {
  face?: number;
  light?: number;
  dark?: number;
  textColor?: string;
  disabled?: boolean;
  size?: UiSize;
  family?: TextFamily;
  arrow?: "left" | "right";
}

interface BarRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface FrameMetrics {
  innerX: number;
  innerY: number;
  innerW: number;
  innerH: number;
  compact: boolean;
  tiny: boolean;
}

interface TextOptions {
  bold?: boolean;
  family?: TextFamily;
  originX?: number;
  wrap?: number;
}

/** mm:ss for the round clock. */
function formatClock(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

/** Phaser view for charades; the session owns rules, timer and progress. */
export class CharadesScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: CharadesSceneHooks;
  private readonly session: CharadesSession;

  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private layer: Phaser.GameObjects.Container | null = null;
  private timeBar: Phaser.GameObjects.Graphics | null = null;
  private timeBarRect: BarRect = { x: 0, y: 0, width: 0, height: 0 };
  private resultKey: string | null = null;
  private swipeStart: { x: number; y: number } | null = null;
  private lastPartyIndex = -1;

  constructor(shell: GameShell, hooks: CharadesSceneHooks = {}) {
    super("charades");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new CharadesSession();
    this.session.onChange = (state) => this.handleState(state);
  }

  create(): void {
    this.cameras.main.setBackgroundColor(DESKTOP);
    this.input.mouse?.disableContextMenu();
    this.desktop = this.add
      .tileSprite(
        0,
        0,
        this.scale.width,
        this.scale.height,
        patternTexture(this, "charades-desktop", DESKTOP, DESKTOP_DEEP, DITHER.check50, 2),
      )
      .setOrigin(0, 0);
    this.layer = this.add.container(0, 0);
    this.timeBar = this.add.graphics().setDepth(5);

    this.bindInput();
    this.scale.on("resize", this.handleResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.handleResize, this);
      this.input.keyboard?.off("keydown", this.handleKey, this);
      this.input.off("pointerdown", this.handlePointerDown, this);
      this.input.off("pointerup", this.handlePointerUp, this);
      window.removeEventListener("keydown", this.captureKey, true);
      this.resultKey = null;
      this.lastPartyIndex = -1;
    });

    // Start only now that the view exists: the session emits synchronously.
    this.session.start();
  }

  update(_time: number, delta: number): void {
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    this.session.advance(delta, frozen);
    this.drawTimeBar();
    this.pollPad();
  }

  /* ------------------------------ lifecycle ------------------------------ */

  setPaused(paused: boolean): void {
    this.session.setPaused(paused);
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.resultKey = null;
    this.session.restart();
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("party");
    this.resultKey = null;
    this.lastPartyIndex = -1;
    this.session.newGame();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.resultKey = null;
    this.session.next();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.shell.hideDialog("result");
    this.resultKey = null;
    this.session.cheatJump(Math.max(1, Math.floor(index)));
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const state = this.session.state;
    const level = state && state.mode === "campaign" ? state.levelNum : 1;
    return {
      level,
      max: MAX_LEVEL,
      hint: `Levels 1-${CAMPAIGN_LEVELS} campaign, 101+ endless. Jumps are practice runs.`,
      select: (target) => this.loadLevel(target),
      next: () => this.loadLevel(level + 1),
      prev: () => this.loadLevel(level - 1),
    };
  }

  backToCampaign(): void {
    this.shell.hideDialog("result");
    this.resultKey = null;
    this.lastPartyIndex = -1;
    this.session.backToCampaign();
  }

  startParty(seconds: number): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("party");
    this.resultKey = null;
    this.lastPartyIndex = -1;
    this.session.startParty(seconds);
  }

  partyNext(correct: boolean): void {
    this.session.partyNext(correct);
  }

  applyCheat(action: CheatAction): void {
    this.session.applyCheat(action);
  }

  useHint(): void {
    this.session.useHint();
  }

  pass(): void {
    this.session.pass(false);
  }

  /* ------------------------------ rendering ------------------------------ */

  private handleState(state: CharadesState): void {
    if (!this.layer) return;
    this.render();
    this.updateHud(state);
    this.syncResultDialog(state);
  }

  private readonly handleResize = (): void => {
    this.desktop?.setSize(this.scale.width, this.scale.height);
    this.render();
  };

  private render(): void {
    const layer = this.layer;
    const state = this.session.state;
    if (!layer || !state) return;
    for (const child of layer.getAll()) this.tweens.killTweensOf(child);
    layer.removeAll(true);
    if (state.mode === "party") this.renderParty(state, layer);
    else this.renderCampaign(state, layer);
    this.drawTimeBar();
  }

  /** Centered OS window with a title bar; returns the content box. */
  private drawFrame(
    layer: Phaser.GameObjects.Container,
    title: string,
    meta: string,
  ): FrameMetrics {
    const { width, height } = this.scale;
    const margin = width < 480 ? 8 : 16;
    // Keep the touch pad band at the bottom of the screen clear.
    const padReserve = Math.min(120, Math.max(64, Math.round(height * 0.15)));
    const winW = Math.min(width - margin * 2, 640);
    const winH = Math.min(Math.max(240, height - margin * 2 - padReserve), 560);
    const winX = Math.floor((width - winW) / 2);
    const winY = Math.max(margin, Math.floor((height - padReserve - winH) / 2));

    const chrome = this.add.graphics();
    hardShadow(chrome, winX, winY, winW, winH, 3);
    bevelRect(chrome, winX, winY, winW, winH, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    const titleX = winX + 3;
    const titleY = winY + 3;
    const titleW = winW - 6;
    pixelRect(chrome, titleX, titleY, titleW, TITLE_H, TITLE);
    pixelRect(chrome, titleX, titleY + TITLE_H, titleW, 1, INK);
    stampSprite(chrome, TITLE_ICON, { A: TITLE_INK }, titleX + 10, titleY + 10, 1);
    layer.add(chrome);

    this.addText(layer, titleX + 20, titleY + 4, title, 12, hex(TITLE_INK), { bold: true });
    if (meta && titleW >= 260) {
      this.addText(layer, titleX + titleW - 6, titleY + 4, meta, 12, hex(TITLE_INK), { originX: 1 });
    }

    const innerX = winX + 9;
    const innerY = winY + 33;
    const innerW = winW - 18;
    const innerH = winH - 42;
    return { innerX, innerY, innerW, innerH, compact: innerH < 400, tiny: innerH < 320 };
  }

  /* ------------------------------- campaign ------------------------------- */

  private renderCampaign(state: CharadesState, layer: Phaser.GameObjects.Container): void {
    const round = state.round;
    const config = state.config;
    if (!round || !config) return;

    const frame = this.drawFrame(
      layer,
      "CHARADES.EXE",
      `WORD ${state.index + 1}/${state.rounds.length}`,
    );
    const { innerX, innerY, innerW, innerH, compact, tiny } = frame;
    const gap = tiny ? 4 : GAP;
    const optionGap = 6;
    const optionH = tiny ? 30 : 40;
    const answerH = tiny ? 30 : 36;
    const utilH = tiny ? 26 : 32;
    const feedbackH = 18;
    const timerH = tiny ? 24 : 28;
    const showWells = !tiny;
    const showFeedback = !tiny;
    let y = innerY;

    if (!tiny) {
      this.addText(layer, innerX, y, categoryLabel(round.word.cat).toUpperCase(), 12, hex(TITLE), {
        bold: true,
      });
      this.addText(
        layer,
        innerX + innerW,
        y,
        `CLUE ${Math.min(state.cluesShown, round.clues.length)}/${round.clues.length}`,
        12,
        hex(INK_MUTED),
        { originX: 1 },
      );
      y += 14 + gap;
    }

    /* Fixed rows below the prompt card drive how much it can grow. */
    const below =
      gap +
      optionH * 2 +
      optionGap +
      gap +
      answerH +
      gap +
      utilH +
      gap +
      (showFeedback ? feedbackH + gap : 0) +
      (showWells ? WELL_H + gap : 0) +
      timerH;
    const cardSpace = Math.max(32, innerY + innerH - y - below);

    /* Prompt card: the latest clue in big display type, earlier clues small. */
    const cardPad = compact ? 6 : 10;
    const clueSize: UiSize = cardSpace >= 120 ? 24 : 16;
    const earlier =
      cardSpace >= 190 ? round.clues.slice(0, Math.max(0, state.cluesShown - 1)) : [];
    const earlierTexts = earlier.map((clue, index) => {
      const text = this.add.text(0, 0, `${index + 1}. ${clue}`, pixelTextStyle(12, hex(INK_MUTED)));
      text.setWordWrapWidth(innerW - cardPad * 2);
      return text;
    });
    const latest =
      round.clues[Math.max(0, Math.min(state.cluesShown, round.clues.length) - 1)] ?? "";
    const clueText = this.add.text(0, 0, latest, pixelTextStyle(clueSize, hex(INK), { family: "display" }));
    clueText.setWordWrapWidth(innerW - cardPad * 2);

    let contentH = earlierTexts.reduce((sum, text) => sum + Math.ceil(text.height) + 4, 0);
    if (earlierTexts.length > 0) contentH += 4;
    contentH += Math.ceil(clueText.height);
    const cardH = Math.max(40, cardSpace);

    const card = this.add.graphics();
    wellRect(card, innerX, y, innerW, cardH, PAPER, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    layer.add(card);
    let cardY = y + Math.max(cardPad, Math.floor((cardH - contentH) / 2));
    for (const text of earlierTexts) {
      text.setPosition(innerX + cardPad, cardY);
      layer.add(text);
      cardY += Math.ceil(text.height) + 4;
    }
    if (earlierTexts.length > 0) cardY += 4;
    clueText.setPosition(innerX + cardPad, cardY);
    layer.add(clueText);
    y += cardH + gap;

    /* Four answer options as beveled OS buttons. */
    const optionW = Math.floor((innerW - optionGap) / 2);
    round.options.forEach((option, index) => {
      const column = index % 2;
      const row = Math.floor(index / 2);
      const bx = innerX + column * (optionW + optionGap);
      const by = y + row * (optionH + optionGap);
      const wrong = state.wrongOptions.includes(option.w);
      this.button(
        layer,
        bx,
        by,
        optionW,
        optionH,
        `${index + 1}. ${option.w}`,
        () => this.session.chooseOption(option.w),
        { disabled: state.locked || wrong, size: 14 },
      );
      if (wrong) {
        const cross = this.add.graphics();
        const cx = bx + optionW - 14;
        const cy = by + Math.floor(optionH / 2);
        pixelLine(cross, cx - 4, cy - 4, cx + 4, cy + 4, DANGER_LIGHT, 2);
        pixelLine(cross, cx + 4, cy - 4, cx - 4, cy + 4, DANGER_LIGHT, 2);
        layer.add(cross);
      }
    });
    y += optionH * 2 + optionGap + gap;

    /* Typed answer well plus the primary Guess button. */
    const guessW = Math.max(64, Math.min(96, Math.round(innerW * 0.16)));
    const inputW = innerW - guessW - optionGap;
    const field = this.add.graphics();
    wellRect(field, innerX, y, inputW, answerH, PAPER, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    layer.add(field);
    this.addText(
      layer,
      innerX + 8,
      y + Math.round((answerH - 16) / 2),
      state.typed ? state.typed.toUpperCase() : "TYPE THE ANSWER",
      16,
      hex(state.typed ? INK : INK_MUTED),
      { bold: state.typed.length > 0 },
    );
    this.button(
      layer,
      innerX + inputW + optionGap,
      y,
      guessW,
      answerH,
      "GUESS",
      () => this.session.submitGuess(state.typed),
      {
        disabled: state.locked || state.typed.length === 0,
        face: ACCENT_DEEP,
        light: ACCENT,
        dark: VGA.black,
        textColor: hex(TITLE_INK),
        size: 14,
      },
    );
    y += answerH + gap;

    /* Utility row: hint, pass, party. */
    const utilGap = 6;
    const utilW = Math.floor((innerW - utilGap * 2) / 3);
    const canHint =
      !state.locked && state.hintsLeft > 0 && state.cluesShown < round.clues.length;
    this.button(
      layer,
      innerX,
      y,
      utilW,
      utilH,
      `HINT (${state.hintsLeft})`,
      () => this.session.useHint(),
      {
        disabled: !canHint,
        face: WARN,
        light: WARN_LIGHT,
        dark: MIX.deepOlive,
        textColor: hex(INK),
        size: 12,
      },
    );
    this.button(
      layer,
      innerX + utilW + utilGap,
      y,
      utilW,
      utilH,
      `PASS (${state.passes}/${config.passLimit})`,
      () => this.session.pass(false),
      { disabled: state.locked, size: 12 },
    );
    this.button(
      layer,
      innerX + (utilW + utilGap) * 2,
      y,
      utilW,
      utilH,
      "PARTY",
      () => this.hooks.onParty?.(),
      {
        face: SUCCESS,
        light: SUCCESS_LIGHT,
        dark: SUCCESS_DEEP,
        textColor: hex(VGA.white),
        size: 12,
      },
    );
    y += utilH + gap;

    if (showFeedback) {
      y = this.feedbackRow(layer, innerX, y, innerW, state.feedback, "Read the clue and guess the word");
    }

    /* Score wells mirror the shell HUD in-canvas. */
    if (showWells) {
      const wellGap = 4;
      const wellW = Math.floor((innerW - wellGap * 2) / 3);
      this.well(layer, innerX, y, wellW, WELL_H, "SCORE", `${state.correct}/${config.targetCorrect}`, ACCENT_DEEP);
      this.well(layer, innerX + wellW + wellGap, y, wellW, WELL_H, "PASSES", `${state.passes}/${config.passLimit}`, DANGER);
      this.well(layer, innerX + (wellW + wellGap) * 2, y, wellW, WELL_H, "HINTS", String(state.hintsLeft), WARN);
      y += WELL_H + gap;
    }

    const timerY = innerY + innerH - timerH;
    const seconds = this.session.remainingSeconds;
    const urgent = seconds <= 10;
    this.addText(layer, innerX, timerY, `TIME ${formatClock(seconds)}`, 12, hex(urgent ? DANGER : INK_MUTED), {
      bold: true,
    });
    this.timeBarRect = { x: innerX, y: timerY + 15, width: innerW, height: 12 };
  }

  /* -------------------------------- party -------------------------------- */

  private renderParty(state: CharadesState, layer: Phaser.GameObjects.Container): void {
    const party = state.party;
    if (!party) return;
    const word = party.words[party.index % Math.max(1, party.words.length)];
    if (!word) return;

    const frame = this.drawFrame(layer, "CHARADES - PARTY", `${party.timeSec}s ROUND`);
    const { innerX, innerY, innerW, innerH, tiny } = frame;
    const bottom = innerY + innerH;
    let y = innerY;

    /* Turn indicator plaque. */
    const plaqueH = tiny ? 22 : 28;
    this.plaque(layer, innerX, y, innerW, plaqueH);
    const badgeW = 56;
    const badge = this.add.graphics();
    pixelRect(badge, innerX + 3, y + 3, badgeW, plaqueH - 6, TITLE);
    layer.add(badge);
    this.addText(
      layer,
      innerX + 3 + Math.floor(badgeW / 2),
      y + Math.floor((plaqueH - 12) / 2),
      "PARTY",
      12,
      hex(TITLE_INK),
      { bold: true, originX: 0.5 },
    );
    this.addText(
      layer,
      innerX + badgeW + 12,
      y + Math.floor((plaqueH - 12) / 2),
      state.phase === "over" ? "ROUND OVER" : innerW < 300 ? "ACT IT OUT!" : "ACT IT OUT - NO TALKING",
      12,
      hex(INK),
      { bold: true },
    );
    if (innerW >= 480) {
      this.addText(
        layer,
        innerX + innerW - 6,
        y + Math.floor((plaqueH - 12) / 2),
        `WORD ${party.index + 1}`,
        12,
        hex(INK_MUTED),
        { originX: 1 },
      );
    }
    y += plaqueH + GAP;

    /* Bottom-anchored rows: timer, action buttons, feedback, score wells. */
    const buttonH = tiny ? 44 : 52;
    const timerH = 44;
    const showWells = !tiny;
    const showFeedback = !tiny;
    const timerY = bottom - timerH;
    const buttonY = timerY - GAP - buttonH;
    const feedbackY = buttonY - GAP - 18;
    const wellsY = (showFeedback ? feedbackY : buttonY) - GAP - WELL_H;
    const cardY = y;
    const cardBottom =
      (showWells ? wellsY : showFeedback ? feedbackY : buttonY) - GAP;
    const cardH = Math.max(56, cardBottom - cardY);

    /* Big word card: white sunken panel, VT323 display word. */
    this.panel(layer, innerX, cardY, innerW, cardH);
    if (cardH >= 84) {
      this.addText(
        layer,
        innerX + Math.floor(innerW / 2),
        cardY + 8,
        categoryLabel(word.cat).toUpperCase(),
        12,
        hex(INK_MUTED),
        { bold: true, originX: 0.5 },
      );
    }
    const wordSize: UiSize = word.w.length > 12 || innerW < 340 ? 24 : 32;
    const wordText = this.add
      .text(
        innerX + Math.floor(innerW / 2),
        cardY + Math.floor(cardH / 2),
        word.w,
        pixelTextStyle(wordSize, hex(INK), { family: "display", bold: true }),
      )
      .setOrigin(0.5);
    layer.add(wordText);
    if (this.lastPartyIndex !== party.index) {
      this.lastPartyIndex = party.index;
      wordText.setScale(0.9);
      this.tweens.add({
        targets: wordText,
        scaleX: 1,
        scaleY: 1,
        duration: 160,
        ease: (t: number) => Math.floor(t * 4) / 4,
      });
    }
    if (cardH >= 110 && innerW >= 320) {
      this.addText(
        layer,
        innerX + Math.floor(innerW / 2),
        cardY + cardH - 20,
        "SWIPE RIGHT = CORRECT   SWIPE LEFT = PASS",
        12,
        hex(INK_MUTED),
        { originX: 0.5 },
      );
    }

    if (showWells) {
      const wellGap = 4;
      const wellW = Math.floor((innerW - wellGap * 2) / 3);
      this.well(layer, innerX, wellsY, wellW, WELL_H, "CORRECT", String(party.correctWords.length), SUCCESS);
      this.well(layer, innerX + wellW + wellGap, wellsY, wellW, WELL_H, "PASSED", String(party.passedWords.length), DANGER);
      this.well(layer, innerX + (wellW + wellGap) * 2, wellsY, wellW, WELL_H, "SCORE", String(party.score), ACCENT_DEEP);
    }

    if (showFeedback) {
      this.feedbackRow(layer, innerX, feedbackY, innerW, state.feedback, "Act it out - no talking!");
    }

    /* Red pass / green correct OS buttons. */
    const gap = 6;
    const btnW = Math.floor((innerW - gap) / 2);
    const live = state.phase === "play";
    this.button(layer, innerX, buttonY, btnW, buttonH, "PASS", () => this.session.partyNext(false), {
      disabled: !live,
      face: DANGER,
      light: DANGER_LIGHT,
      dark: DANGER_DEEP,
      textColor: hex(VGA.white),
      size: 16,
      arrow: "left",
    });
    this.button(
      layer,
      innerX + btnW + gap,
      buttonY,
      btnW,
      buttonH,
      "CORRECT",
      () => this.session.partyNext(true),
      {
        disabled: !live,
        face: SUCCESS,
        light: SUCCESS_LIGHT,
        dark: SUCCESS_DEEP,
        textColor: hex(VGA.white),
        size: 16,
        arrow: "right",
      },
    );

    const seconds = this.session.remainingSeconds;
    const urgent = seconds <= 10;
    this.addText(layer, innerX, timerY, formatClock(seconds), 32, hex(urgent ? DANGER : TITLE), {
      family: "display",
      bold: true,
    });
    this.timeBarRect = {
      x: innerX + 86,
      y: timerY + 12,
      width: Math.max(0, innerW - 86),
      height: 20,
    };
  }

  /* ------------------------------- primitives ------------------------------ */

  private addText(
    layer: Phaser.GameObjects.Container,
    x: number,
    y: number,
    content: string,
    size: UiSize,
    color: string,
    options: TextOptions = {},
  ): Phaser.GameObjects.Text {
    const text = this.add.text(
      Math.round(x),
      Math.round(y),
      content,
      pixelTextStyle(size, color, { bold: options.bold, family: options.family }),
    );
    if (options.originX !== undefined) text.setOrigin(options.originX, 0);
    if (options.wrap !== undefined && options.wrap > 0) text.setWordWrapWidth(options.wrap);
    layer.add(text);
    return text;
  }

  private panel(
    layer: Phaser.GameObjects.Container,
    x: number,
    y: number,
    w: number,
    h: number,
  ): void {
    const g = this.add.graphics();
    wellRect(g, x, y, w, h, PAPER, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    layer.add(g);
  }

  private plaque(
    layer: Phaser.GameObjects.Container,
    x: number,
    y: number,
    w: number,
    h: number,
  ): void {
    const g = this.add.graphics();
    bevelRect(g, x, y, w, h, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    layer.add(g);
  }

  /** Sunken white status well: small label, big value. */
  private well(
    layer: Phaser.GameObjects.Container,
    x: number,
    y: number,
    w: number,
    h: number,
    label: string,
    value: string,
    valueColor: number = INK,
  ): void {
    const g = this.add.graphics();
    wellRect(g, x, y, w, h, PAPER, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    layer.add(g);
    this.addText(layer, x + 6, y + 3, label, 12, hex(INK_MUTED), { bold: true });
    this.addText(layer, x + 6, y + 17, value, 16, hex(valueColor), { bold: true, family: "display" });
  }

  /** One-line feedback strip on paper with a status square. */
  private feedbackRow(
    layer: Phaser.GameObjects.Container,
    x: number,
    y: number,
    width: number,
    feedback: Feedback | null,
    fallback: string,
  ): number {
    const height = 18;
    const g = this.add.graphics();
    wellRect(g, x, y, width, height, PAPER, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    const tone = feedback?.tone ?? "info";
    const icon = tone === "good" ? SUCCESS : tone === "bad" ? DANGER : ACCENT_DEEP;
    pixelRect(g, x + 4, y + 5, 8, 8, icon);
    layer.add(g);
    this.addText(layer, x + 16, y + 3, feedback?.text ?? fallback, 12, this.toneColor(feedback), {
      bold: true,
    });
    return y + height + GAP;
  }

  /** Beveled OS button with an invisible hit zone over the same rectangle. */
  private button(
    layer: Phaser.GameObjects.Container,
    x: number,
    y: number,
    width: number,
    height: number,
    label: string,
    onClick: () => void,
    style: ButtonStyle = {},
  ): void {
    const px = Math.round(x);
    const py = Math.round(y);
    const pw = Math.round(width);
    const ph = Math.round(height);
    if (pw <= 0 || ph <= 0) return;

    const disabled = style.disabled ?? false;
    const face = disabled ? CHROME : (style.face ?? CHROME);
    const light = disabled ? CHROME_LIGHT : (style.light ?? CHROME_LIGHT);
    const dark = disabled ? CHROME_DARK : (style.dark ?? CHROME_DARK);
    const textColor = disabled ? hex(INK_MUTED) : (style.textColor ?? hex(INK));

    const g = this.add.graphics();
    layer.add(g);
    const paint = (pressed: boolean): void => {
      g.clear();
      bevelRect(g, px, py, pw, ph, {
        fill: face,
        light,
        dark,
        thickness: 2,
        raised: !pressed,
      });
      if (style.arrow) {
        const ay = py + Math.floor(ph / 2);
        const ax = style.arrow === "left" ? px + 12 : px + pw - 12;
        fillPolygon(
          g,
          style.arrow === "left"
            ? [
                [ax + 4, ay - 5],
                [ax + 4, ay + 5],
                [ax - 4, ay],
              ]
            : [
                [ax - 4, ay - 5],
                [ax - 4, ay + 5],
                [ax + 4, ay],
              ],
          disabled ? INK_MUTED : VGA.white,
        );
      }
    };
    paint(false);

    const labelY = Math.round(py + ph / 2);
    const text = this.add
      .text(
        Math.round(px + pw / 2),
        labelY,
        label,
        pixelTextStyle(style.size ?? 14, textColor, { bold: true, family: style.family }),
      )
      .setOrigin(0.5);
    text.setWordWrapWidth(Math.max(8, pw - 8));
    layer.add(text);

    const zone = this.add.rectangle(px + pw / 2, py + ph / 2, pw, ph, 0x000000, 0.001);
    layer.add(zone);
    if (disabled) return;
    zone.setInteractive({ useHandCursor: true });
    zone.on("pointerdown", () => {
      paint(true);
      text.setY(labelY + 1);
      onClick();
    });
    zone.on("pointerup", () => {
      paint(false);
      text.setY(labelY);
    });
    zone.on("pointerout", () => {
      paint(false);
      text.setY(labelY);
    });
  }

  /* ---------------------------------- HUD ---------------------------------- */

  private updateHud(state: CharadesState): void {
    const party = state.mode === "party" ? state.party : null;
    if (party) {
      this.shell.setChip("level", "Party");
      this.shell.setChip("time", `${this.session.remainingSeconds}s`);
      this.shell.setChip("score", String(party.score));
      this.shell.setChip("target", "free");
      this.shell.setChip("best", String(this.session.progress.partyBest));
      this.shell.setChip("passes", "free");
      this.shell.setChip("hints", "—");
      return;
    }
    const config = state.config;
    this.shell.setChip("level", levelLabel(state.levelNum));
    this.shell.setChip("time", `${this.session.remainingSeconds}s`);
    this.shell.setChip("score", String(state.correct));
    this.shell.setChip("target", String(config?.targetCorrect ?? 0));
    this.shell.setChip("best", String(this.session.progress.bestScore));
    this.shell.setChip("passes", `${state.passes}/${config?.passLimit ?? 0}`);
    this.shell.setChip("hints", String(state.hintsLeft));
  }

  /* -------------------------------- clock -------------------------------- */

  private drawTimeBar(): void {
    const graphics = this.timeBar;
    const state = this.session.state;
    if (!graphics) return;
    graphics.clear();
    if (!state) return;
    const { x, y, width, height } = this.timeBarRect;
    if (width <= 4 || height <= 4) return;
    const ratio = state.limitMs > 0 ? Phaser.Math.Clamp(state.remainingMs / state.limitMs, 0, 1) : 0;

    bevelRect(graphics, x, y, width, height, {
      raised: false,
      fill: PAPER,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    const innerX = x + 3;
    const innerY = y + 3;
    const innerW = width - 6;
    const innerH = height - 6;
    if (innerW <= 0 || innerH <= 0) return;

    const segments = Math.max(8, Math.min(28, Math.floor(innerW / 14)));
    const gap = 2;
    const cellW = Math.floor((innerW - gap * (segments - 1)) / segments);
    if (cellW <= 0) return;
    const filled = ratio <= 0 ? 0 : Math.max(1, Math.round(ratio * segments));
    const color = ratio <= 0.18 ? DANGER : ratio <= 0.4 ? WARN : ACCENT_DEEP;
    for (let i = 0; i < filled; i += 1) {
      pixelRect(graphics, innerX + i * (cellW + gap), innerY, cellW, innerH, color);
    }
  }

  /* -------------------------------- result ------------------------------- */

  private syncResultDialog(state: CharadesState): void {
    if (state.phase !== "over") {
      if (this.resultKey !== null) {
        this.shell.hideDialog("result");
        this.resultKey = null;
      }
      return;
    }

    const key = `${state.mode}:${String(state.overKind)}:${state.levelNum}:${state.correct}:${state.party?.score ?? 0}`;
    if (this.resultKey === key) return;
    this.resultKey = key;

    if (state.mode === "party") {
      const party = state.party;
      const correct = party?.correctWords.map((word) => word.w).join(", ") ?? "";
      const passed = party?.passedWords.map((word) => word.w).join(", ") ?? "";
      this.shell.showDialog("result", {
        title: "Party round over",
        body:
          `Score ${party?.score ?? 0} · ${party?.correctWords.length ?? 0} correct · ` +
          `${party?.passedWords.length ?? 0} passed.` +
          (correct ? ` Guessed: ${correct}.` : " No words guessed this round - run it back!") +
          (passed ? ` Passed: ${passed}.` : ""),
        actions: [
          {
            label: "Play again",
            variant: "primary",
            onClick: () => this.startParty(party?.timeSec ?? DEFAULT_PARTY_TIME),
          },
          { label: "Back to campaign", onClick: () => this.backToCampaign() },
        ],
      });
      return;
    }

    const cleared = state.overKind === "cleared";
    const milestone = cleared && state.levelNum === 100;
    const endless = state.levelNum > 100;
    const title = cleared ? (milestone ? "Campaign complete!" : endless ? "Endless level cleared!" : "Level cleared!") : "Level failed";
    const lastWord = state.round?.word.w ?? "";
    const body = cleared
      ? `Level ${levelLabel(state.levelNum)} cleared · ${state.correct}/${state.config?.targetCorrect ?? 0} correct.` +
        (state.cheated ? " Cleared with cheats - progress was not saved." : " Campaign progress saved.")
      : `Target ${state.config?.targetCorrect ?? 0} · scored ${state.correct}. The last word was ${lastWord}. Retry - no progress was lost.`;

    this.shell.showDialog("result", {
      title,
      body,
      actions: cleared
        ? [
            { label: "Replay", onClick: () => this.restartLevel() },
            {
              label: milestone ? "Start endless" : "Next level",
              variant: "primary",
              onClick: () => this.nextLevel(),
            },
          ]
        : [{ label: "Retry level", variant: "primary", onClick: () => this.restartLevel() }],
    });
  }

  /* -------------------------------- input -------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
    this.input.on("pointerdown", this.handlePointerDown, this);
    this.input.on("pointerup", this.handlePointerUp, this);
    window.addEventListener("keydown", this.captureKey, true);
  }

  /** The shell maps KeyP to pause; while typing an answer P is just a letter. */
  private readonly captureKey = (event: KeyboardEvent): void => {
    if (event.code !== "KeyP" || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return;
    const state = this.session.state;
    if (!state || state.mode !== "campaign" || state.phase !== "play" || state.locked) return;
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    event.stopImmediatePropagation();
    event.preventDefault();
    this.session.typeChar("p");
  };

  private readonly handleKey = (event: KeyboardEvent): void => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (target instanceof HTMLElement && target.closest("button") && (event.key === "Enter" || event.key === " ")) {
      return;
    }

    const state = this.session.state;
    if (!state) return;
    const party = state.mode === "party";
    const playing = state.phase === "play" && !state.locked;
    const shortcut = event.shiftKey || !playing;

    if (this.shell.isDialogOpen()) {
      if (event.key === "Enter" && this.shell.isDialogOpen("result")) {
        event.preventDefault();
        this.activateResult(state);
      }
      return;
    }
    if (this.shell.isPaused()) return;

    if (event.key === "?" || (event.code === "KeyH" && shortcut)) {
      event.preventDefault();
      this.hooks.onHelp?.();
      return;
    }
    if (event.code === "KeyC" && shortcut) {
      event.preventDefault();
      this.hooks.onCheats?.();
      return;
    }
    if (event.code === "KeyR" && shortcut) {
      event.preventDefault();
      this.restartLevel();
      return;
    }

    if (party) {
      if (event.key === "ArrowRight") {
        event.preventDefault();
        this.session.partyNext(true);
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        this.session.partyNext(false);
      }
      return;
    }

    if (event.key === "Enter") {
      event.preventDefault();
      this.session.submitGuess(state.typed);
      return;
    }
    if (event.key === "Backspace") {
      event.preventDefault();
      this.session.backspace();
      return;
    }
    if (/^[1-4]$/.test(event.key)) {
      const option = state.round?.options[Number(event.key) - 1];
      if (option) {
        event.preventDefault();
        this.session.chooseOption(option.w);
      }
      return;
    }
    if (event.key.length === 1 && /[a-z0-9]/i.test(event.key) && state.typed.length < MAX_TYPED) {
      event.preventDefault();
      this.session.typeChar(event.key);
    }
  };

  private activateResult(state: CharadesState): void {
    if (state.mode === "party") this.startParty(state.party?.timeSec ?? DEFAULT_PARTY_TIME);
    else if (state.overKind === "cleared") this.nextLevel();
    else this.restartLevel();
  }

  private readonly handlePointerDown = (pointer: Phaser.Input.Pointer): void => {
    const state = this.session.state;
    if (!state || state.mode !== "party" || state.phase !== "play") return;
    this.swipeStart = { x: pointer.x, y: pointer.y };
  };

  private readonly handlePointerUp = (pointer: Phaser.Input.Pointer): void => {
    const start = this.swipeStart;
    this.swipeStart = null;
    if (!start) return;
    const dx = pointer.x - start.x;
    const dy = pointer.y - start.y;
    if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy)) return;
    this.session.partyNext(dx > 0);
  };

  private pollPad(): void {
    const hint = this.shell.consumePress(0, "hint");
    const pass = this.shell.consumePress(0, "pass");
    const party = this.shell.consumePress(0, "party");
    const correct = this.shell.consumePress(0, "correct");
    if (!hint && !pass && !party && !correct) return;
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    const state = this.session.state;
    if (!state) return;
    const inParty = state.mode === "party";

    if (hint && !inParty) this.session.useHint();
    if (pass) {
      if (inParty) this.session.partyNext(false);
      else this.session.pass(false);
    }
    if (party && !inParty) this.hooks.onParty?.();
    if (correct && inParty) this.session.partyNext(true);
  }

  /* ------------------------------ small helpers ----------------------------- */

  /** Tone colour for the feedback line on paper. */
  private toneColor(feedback: Feedback | null): string {
    if (!feedback) return hex(INK_MUTED);
    return feedback.tone === "good"
      ? hex(SUCCESS)
      : feedback.tone === "bad"
        ? hex(DANGER)
        : hex(INK_MUTED);
  }

  /** Current round, exposed for tests/tools that mount the scene. */
  currentRound(): CharadesRound | null {
    return this.session.state?.round ?? null;
  }
}

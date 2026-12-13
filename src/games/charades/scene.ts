/*
 * Phaser view for charades: clue cards, option buttons, typed answer, party
 * card and the round clock. All rules live in logic.ts/session.ts; this scene
 * only renders a session snapshot and forwards input.
 */
import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { GameShell } from "../../shell/GameShell";
import {
  DEFAULT_PARTY_TIME,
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

const UI_FONT = "'Inter', 'Segoe UI', system-ui, sans-serif";
const MONO_FONT = "ui-monospace, SFMono-Regular, Menlo, monospace";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const SURFACE = tokenColor("color-surface", "dark") ?? 0x171b23;
const SURFACE_MUTED = tokenColor("color-surface-muted", "dark") ?? 0x222833;
const EDGE = tokenColor("color-border", "dark") ?? 0x2b3340;
const ACCENT = tokenColor("color-primary", "dark") ?? 0x7aa7ff;
const SUCCESS = tokenColor("color-success", "dark") ?? 0x3ecf8e;
const DANGER = tokenColor("color-danger", "dark") ?? 0xff6b6b;
const WARNING = tokenColor("color-warning", "dark") ?? 0xf0b357;

const TEXT_INK = tokenValue("color-text", "dark") || "#e8ecf3";
const TEXT_MUTED = tokenValue("color-text-muted", "dark") || "#9aa4b5";
const TEXT_ACCENT = tokenValue("color-primary", "dark") || "#7aa7ff";
const TEXT_ON_ACCENT = tokenValue("color-on-primary", "dark") || "#0f1218";
const TEXT_SUCCESS = tokenValue("color-success", "dark") || "#3ecf8e";
const TEXT_DANGER = tokenValue("color-danger", "dark") || "#ff6b6b";
const TEXT_WARNING = tokenValue("color-warning", "dark") || "#f0b357";

export interface CharadesSceneHooks {
  onHelp?: () => void;
  onCheats?: () => void;
  onParty?: () => void;
}

interface ButtonStyle {
  fill?: number;
  stroke?: number;
  textColor?: string;
  disabled?: boolean;
  fontSize?: number;
}

interface BarRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Phaser view for charades; the session owns rules, timer and progress. */
export class CharadesScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: CharadesSceneHooks;
  private readonly session: CharadesSession;

  private layer: Phaser.GameObjects.Container | null = null;
  private timeBar: Phaser.GameObjects.Graphics | null = null;
  private timeBarRect: BarRect = { x: 0, y: 0, width: 0, height: 6 };
  private resultKey: string | null = null;
  private swipeStart: { x: number; y: number } | null = null;

  constructor(shell: GameShell, hooks: CharadesSceneHooks = {}) {
    super("charades");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new CharadesSession();
    this.session.onChange = (state) => this.handleState(state);
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.input.mouse?.disableContextMenu();
    this.layer = this.add.container(0, 0);
    this.timeBar = this.add.graphics();

    this.bindInput();
    this.scale.on("resize", this.handleResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.handleResize, this);
      this.input.keyboard?.off("keydown", this.handleKey, this);
      this.input.off("pointerdown", this.handlePointerDown, this);
      this.input.off("pointerup", this.handlePointerUp, this);
      window.removeEventListener("keydown", this.captureKey, true);
      this.resultKey = null;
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

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.resultKey = null;
    this.session.next();
  }

  backToCampaign(): void {
    this.shell.hideDialog("result");
    this.resultKey = null;
    this.session.backToCampaign();
  }

  startParty(seconds: number): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("party");
    this.resultKey = null;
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
    this.render();
  };

  private render(): void {
    const layer = this.layer;
    const state = this.session.state;
    if (!layer || !state) return;
    layer.removeAll(true);
    if (state.mode === "party") this.renderParty(state, layer);
    else this.renderCampaign(state, layer);
    this.drawTimeBar();
  }

  private renderCampaign(state: CharadesState, layer: Phaser.GameObjects.Container): void {
    const round = state.round;
    const config = state.config;
    if (!round || !config) return;

    const width = this.scale.width;
    const height = this.scale.height;
    const margin = Math.max(10, Math.min(24, width * 0.04));
    const contentWidth = Math.min(width - margin * 2, 680);
    const left = (width - contentWidth) / 2;
    const padBand = Math.min(130, Math.max(64, height * 0.15));
    const availableHeight = Math.max(240, height - padBand - 16);
    const scale = Phaser.Math.Clamp(Math.min(contentWidth / 600, availableHeight / 470), 0.55, 1.15);

    let y = Math.max(8, (availableHeight - 450 * scale) / 2);
    const gap = Math.max(5, 8 * scale);
    const small = Math.max(9, Math.round(11 * scale));

    const category = this.add.text(left, y, categoryLabel(round.word.cat).toUpperCase(), {
      fontFamily: UI_FONT,
      fontSize: `${small}px`,
      color: TEXT_ACCENT,
      fontStyle: "bold",
    });
    const roundLabel = this.add
      .text(left + contentWidth, y, `WORD ${state.index + 1}/${state.rounds.length}`, {
        fontFamily: MONO_FONT,
        fontSize: `${small}px`,
        color: TEXT_MUTED,
        fontStyle: "bold",
      })
      .setOrigin(1, 0);
    layer.add([category, roundLabel]);
    y += small + gap;

    const shown = round.clues.slice(0, state.cluesShown);
    shown.forEach((clue, index) => {
      const heightOfCard = this.clueCard(
        layer,
        left,
        y,
        contentWidth,
        index,
        clue,
        index === state.cluesShown - 1,
        scale,
      );
      y += heightOfCard + Math.max(3, gap * 0.5);
    });
    y += gap * 0.5;

    const optionGap = Math.max(4, 6 * scale);
    const optionWidth = (contentWidth - optionGap) / 2;
    const optionHeight = Math.max(30, 42 * scale);
    round.options.forEach((option, index) => {
      const column = index % 2;
      const row = Math.floor(index / 2);
      const x = left + column * (optionWidth + optionGap);
      const top = y + row * (optionHeight + optionGap);
      const wrong = state.wrongOptions.includes(option.w);
      this.button(
        layer,
        x,
        top,
        optionWidth,
        optionHeight,
        `${index + 1}. ${option.w}`,
        () => this.session.chooseOption(option.w),
        {
          disabled: state.locked || wrong,
          stroke: wrong ? DANGER : EDGE,
          textColor: wrong ? TEXT_DANGER : TEXT_INK,
          fontSize: Math.max(9, Math.round(11 * scale)),
        },
      );
    });
    y += optionHeight * 2 + optionGap + gap;

    const inputHeight = Math.max(30, 40 * scale);
    const guessWidth = Math.max(62, 88 * scale);
    const inputWidth = contentWidth - guessWidth - optionGap;
    const inputRect = this.add
      .rectangle(left, y, inputWidth, inputHeight, SURFACE)
      .setOrigin(0)
      .setStrokeStyle(1, EDGE);
    const typed = this.add
      .text(left + 10, y + inputHeight / 2, state.typed ? state.typed.toUpperCase() : "TYPE THE ANSWER", {
        fontFamily: MONO_FONT,
        fontSize: `${Math.max(10, Math.round(13 * scale))}px`,
        color: state.typed ? TEXT_INK : TEXT_MUTED,
      })
      .setOrigin(0, 0.5);
    layer.add([inputRect, typed]);
    this.button(
      layer,
      left + inputWidth + optionGap,
      y,
      guessWidth,
      inputHeight,
      "GUESS",
      () => this.session.submitGuess(state.typed),
      {
        disabled: state.locked || state.typed.length === 0,
        fill: ACCENT,
        stroke: ACCENT,
        textColor: TEXT_ON_ACCENT,
        fontSize: Math.max(9, Math.round(11 * scale)),
      },
    );
    y += inputHeight + gap;

    const utilGap = Math.max(4, 6 * scale);
    const utilWidth = (contentWidth - utilGap * 2) / 3;
    const utilHeight = Math.max(24, 30 * scale);
    const canHint = !state.locked && state.hintsLeft > 0 && state.cluesShown < round.clues.length;
    this.button(layer, left, y, utilWidth, utilHeight, `HINT (${state.hintsLeft})`, () => this.session.useHint(), {
      disabled: !canHint,
      stroke: WARNING,
      textColor: TEXT_WARNING,
      fontSize: Math.max(8, Math.round(10 * scale)),
    });
    this.button(
      layer,
      left + utilWidth + utilGap,
      y,
      utilWidth,
      utilHeight,
      `PASS (${state.passes}/${config.passLimit})`,
      () => this.session.pass(false),
      { disabled: state.locked, fontSize: Math.max(8, Math.round(10 * scale)) },
    );
    this.button(
      layer,
      left + (utilWidth + utilGap) * 2,
      y,
      utilWidth,
      utilHeight,
      "PARTY",
      () => this.hooks.onParty?.(),
      { stroke: SUCCESS, textColor: TEXT_SUCCESS, fontSize: Math.max(8, Math.round(10 * scale)) },
    );
    y += utilHeight + gap * 0.5;

    const feedback = state.feedback;
    if (feedback) {
      const feedbackText = this.add
        .text(width / 2, y, feedback.text, {
          fontFamily: UI_FONT,
          fontSize: `${Math.max(9, Math.round(11 * scale))}px`,
          color: this.toneColor(feedback),
          align: "center",
          fontStyle: "bold",
        })
        .setOrigin(0.5, 0);
      feedbackText.setWordWrapWidth(contentWidth);
      layer.add(feedbackText);
    }

    this.timeBarRect = {
      x: left,
      y: height - padBand - 10,
      width: contentWidth,
      height: Math.max(4, 6 * scale),
    };
  }

  private renderParty(state: CharadesState, layer: Phaser.GameObjects.Container): void {
    const party = state.party;
    if (!party) return;
    const word = party.words[party.index % Math.max(1, party.words.length)];
    if (!word) return;

    const width = this.scale.width;
    const height = this.scale.height;
    const margin = Math.max(10, Math.min(24, width * 0.04));
    const contentWidth = Math.min(width - margin * 2, 680);
    const left = (width - contentWidth) / 2;
    const padBand = Math.min(130, Math.max(64, height * 0.15));
    const availableHeight = Math.max(240, height - padBand - 16);
    const scale = Phaser.Math.Clamp(Math.min(contentWidth / 600, availableHeight / 470), 0.55, 1.15);

    const centerX = width / 2;
    let y = Math.max(16, availableHeight * 0.16);

    const eyebrow = this.add
      .text(centerX, y, "PARTY ROUND", {
        fontFamily: UI_FONT,
        fontSize: `${Math.max(9, Math.round(11 * scale))}px`,
        color: TEXT_ACCENT,
        fontStyle: "bold",
      })
      .setOrigin(0.5, 0);
    layer.add(eyebrow);
    y += Math.max(14, 20 * scale);

    const wordSize = Math.max(
      26,
      Math.min(88 * scale, ((contentWidth - 24) / Math.max(4, word.w.length)) * 1.65),
    );
    const wordText = this.add
      .text(centerX, y, word.w, {
        fontFamily: MONO_FONT,
        fontSize: `${Math.round(wordSize)}px`,
        color: TEXT_INK,
        fontStyle: "bold",
        align: "center",
      })
      .setOrigin(0.5, 0);
    wordText.setWordWrapWidth(contentWidth - 12);
    layer.add(wordText);
    y += wordText.height + Math.max(8, 12 * scale);

    const meta = this.add
      .text(
        centerX,
        y,
        `${categoryLabel(word.cat).toUpperCase()} · ${party.timeSec}s ROUND`,
        {
          fontFamily: UI_FONT,
          fontSize: `${Math.max(9, Math.round(11 * scale))}px`,
          color: TEXT_MUTED,
          fontStyle: "bold",
        },
      )
      .setOrigin(0.5, 0);
    layer.add(meta);
    y += Math.max(16, 22 * scale);

    const stats = this.add
      .text(
        centerX,
        y,
        `CORRECT ${party.correctWords.length} · PASSED ${party.passedWords.length}`,
        {
          fontFamily: MONO_FONT,
          fontSize: `${Math.max(9, Math.round(11 * scale))}px`,
          color: TEXT_MUTED,
        },
      )
      .setOrigin(0.5, 0);
    layer.add(stats);

    const buttonGap = Math.max(6, 10 * scale);
    const buttonWidth = (contentWidth - buttonGap) / 2;
    const buttonHeight = Math.max(44, 58 * scale);
    const buttonY = Math.min(availableHeight - buttonHeight - 12, y + Math.max(24, 40 * scale));
    this.button(layer, left, buttonY, buttonWidth, buttonHeight, "PASS", () => this.session.partyNext(false), {
      fill: SURFACE,
      stroke: WARNING,
      textColor: TEXT_WARNING,
      fontSize: Math.max(11, Math.round(14 * scale)),
    });
    this.button(
      layer,
      left + buttonWidth + buttonGap,
      buttonY,
      buttonWidth,
      buttonHeight,
      "CORRECT",
      () => this.session.partyNext(true),
      {
        fill: SUCCESS,
        stroke: SUCCESS,
        textColor: TEXT_ON_ACCENT,
        fontSize: Math.max(11, Math.round(14 * scale)),
      },
    );

    const feedback = state.feedback;
    const feedbackText = this.add
      .text(centerX, buttonY + buttonHeight + Math.max(6, 10 * scale), feedback?.text ?? "Act it out - no talking!", {
        fontFamily: UI_FONT,
        fontSize: `${Math.max(9, Math.round(11 * scale))}px`,
        color: feedback?.tone === "good" ? TEXT_SUCCESS : TEXT_MUTED,
        fontStyle: "bold",
      })
      .setOrigin(0.5, 0);
    layer.add(feedbackText);

    this.timeBarRect = {
      x: left,
      y: height - padBand - 10,
      width: contentWidth,
      height: Math.max(4, 6 * scale),
    };
  }

  private clueCard(
    layer: Phaser.GameObjects.Container,
    x: number,
    y: number,
    width: number,
    index: number,
    content: string,
    active: boolean,
    scale: number,
  ): number {
    const text = this.add.text(x + 10, y + 7, `Clue ${index + 1}. ${content}`, {
      fontFamily: MONO_FONT,
      fontSize: `${Math.max(9, Math.round(11 * scale))}px`,
      color: active ? TEXT_INK : TEXT_MUTED,
    });
    text.setWordWrapWidth(width - 20);
    const height = Math.max(26, text.height + 14);
    const rect = this.add
      .rectangle(x, y, width, height, SURFACE)
      .setOrigin(0)
      .setStrokeStyle(1, active ? ACCENT : EDGE);
    layer.add([rect, text]);
    return height;
  }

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
    const rect = this.add
      .rectangle(x, y, width, height, style.disabled ? SURFACE_MUTED : (style.fill ?? SURFACE))
      .setOrigin(0)
      .setStrokeStyle(1, style.disabled ? EDGE : (style.stroke ?? EDGE));
    if (!style.disabled) {
      rect.setInteractive({ useHandCursor: true }).on("pointerdown", onClick);
    }
    const text = this.add
      .text(x + width / 2, y + height / 2, label, {
        fontFamily: MONO_FONT,
        fontSize: `${style.fontSize ?? 12}px`,
        color: style.disabled ? TEXT_MUTED : (style.textColor ?? TEXT_INK),
        fontStyle: "bold",
        align: "center",
      })
      .setOrigin(0.5);
    text.setWordWrapWidth(width - 12);
    layer.add([rect, text]);
  }

  /* -------------------------------- HUD/clock ------------------------------- */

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

  private drawTimeBar(): void {
    const graphics = this.timeBar;
    const state = this.session.state;
    if (!graphics) return;
    graphics.clear();
    if (!state) return;
    const { x, y, width, height } = this.timeBarRect;
    if (width <= 0) return;
    const ratio = state.limitMs > 0 ? Phaser.Math.Clamp(state.remainingMs / state.limitMs, 0, 1) : 0;
    const radius = height / 2;
    graphics.fillStyle(EDGE, 1);
    graphics.fillRoundedRect(x, y, width, height, radius);
    if (ratio > 0) {
      graphics.fillStyle(this.session.remainingSeconds <= 10 ? DANGER : ACCENT, 1);
      graphics.fillRoundedRect(x, y, width * ratio, height, radius);
    }
  }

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

  /** Tone colour helper kept for the feedback line. */
  private toneColor(feedback: Feedback): string {
    return feedback.tone === "good"
      ? TEXT_SUCCESS
      : feedback.tone === "bad"
        ? TEXT_DANGER
        : TEXT_MUTED;
  }

  /** Current round, exposed for tests/tools that mount the scene. */
  currentRound(): CharadesRound | null {
    return this.session.state?.round ?? null;
  }
}

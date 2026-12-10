/*
 * Phaser view for Rock Paper Scissors. Rules, the machine brain and campaign
 * state live in logic.ts and session.ts; this file draws the arena and turns
 * pointer, keyboard and touch-pad input into throws.
 */
import Phaser from "phaser";
import { tokenColor } from "../../assets/tokens";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import { LABEL, MOVES, type Move } from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { RpsSession, hintFor, type RpsOutcome, type RpsResult } from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0b1120;
const CARD_BG = 0x182148;
const CARD_BORDER = 0x334155;
const ACCENT = 0xa855f7;
const HINT = 0xfbbf24;
const WIN = 0x34d399;
const LOSE = 0xf87171;
const ICON_YOU = 0xc7d2fe;
const ICON_FOE = 0xfca5a5;
const ICON_PICK = 0xc7d2fe;

const TEXT_COLOR = "#e5e7eb";
const MUTED_COLOR = "#8b93a7";
const WIN_TEXT = "#34d399";
const LOSE_TEXT = "#f87171";
const TIE_TEXT = "#fbbf24";
const UI_FONT = "'Segoe UI', system-ui, sans-serif";

const CALLS = ["Rock...", "Paper...", "Scissors...", "Shoot!"] as const;
const CALL_STEP_MS = 420;
const CALL_STEP_FAST_MS = 120;
const NEXT_ROUND_MS = 900;
const NEXT_ROUND_FAST_MS = 250;
const RESULT_MS = 800;
const RESULT_FAST_MS = 300;
const HINT_MS = 2200;

type Mark = "win" | "lose" | null;

interface ArenaMetrics {
  width: number;
  height: number;
  card: number;
  handsY: number;
  pick: number;
  picksY: number;
  tellY: number;
}

interface HandView {
  container: Phaser.GameObjects.Container;
  card: Phaser.GameObjects.Graphics;
  icon: Phaser.GameObjects.Graphics;
  ask: Phaser.GameObjects.Text;
  name: Phaser.GameObjects.Text;
  color: number;
}

interface PickNode {
  move: Move;
  container: Phaser.GameObjects.Container;
  face: Phaser.GameObjects.Graphics;
  icon: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
  key: Phaser.GameObjects.Text;
  hit: Phaser.GameObjects.Rectangle;
}

export interface RpsSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class RpsScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: RpsSceneHooks;
  private readonly session: RpsSession;

  private backdrop: Phaser.GameObjects.Graphics | null = null;
  private youHand: HandView | null = null;
  private foeHand: HandView | null = null;
  private vsText: Phaser.GameObjects.Text | null = null;
  private callText: Phaser.GameObjects.Text | null = null;
  private resultText: Phaser.GameObjects.Text | null = null;
  private tellText: Phaser.GameObjects.Text | null = null;
  private picks: PickNode[] = [];
  private metrics: ArenaMetrics = {
    width: 0,
    height: 0,
    card: 96,
    handsY: 0,
    pick: 64,
    picksY: 0,
    tellY: 0,
  };

  private shown: { you: Move | null; foe: Move | null; youMark: Mark; foeMark: Mark } = {
    you: null,
    foe: null,
    youMark: null,
    foeMark: null,
  };
  private hintPick: Move | null = null;
  private hoverPick: Move | null = null;
  private timers: Phaser.Time.TimerEvent[] = [];
  private hintTimer: Phaser.Time.TimerEvent | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;
  private pendingResult: RpsResult | null = null;

  constructor(shell: GameShell, hooks: RpsSceneHooks) {
    super("rock-paper-scissors");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new RpsSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.handleResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.backdrop = this.add.graphics();
    this.youHand = this.createHand(ICON_YOU, "YOU");
    this.foeHand = this.createHand(ICON_FOE, "MACHINE");
    this.vsText = this.add
      .text(0, 0, "VS", { fontFamily: UI_FONT, fontSize: "14px", fontStyle: "bold", color: MUTED_COLOR })
      .setOrigin(0.5);
    this.callText = this.add
      .text(0, 0, "", { fontFamily: UI_FONT, fontSize: "20px", fontStyle: "bold", color: "#fde047" })
      .setOrigin(0.5);
    this.resultText = this.add
      .text(0, 0, "", { fontFamily: UI_FONT, fontSize: "18px", fontStyle: "bold", color: TEXT_COLOR })
      .setOrigin(0.5);
    this.tellText = this.add
      .text(0, 0, "", { fontFamily: UI_FONT, fontSize: "12px", fontStyle: "bold", color: MUTED_COLOR })
      .setOrigin(0.5);

    for (const move of MOVES) this.picks.push(this.createPick(move));

    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.clearTimers();
      this.input.keyboard?.off("keydown", this.handleKey, this);
    });
    this.resetView();
  }

  update(): void {
    this.pollPad();
  }

  /* ------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.clearTimers();
    this.shell.hideDialog("result");
    this.session.restart();
    this.resetView();
  }

  nextLevel(): void {
    this.clearTimers();
    this.shell.hideDialog("result");
    this.session.next();
    this.resetView();
  }

  get rigEnabled(): boolean {
    return this.session.cheats.rig;
  }

  get revealEnabled(): boolean {
    return this.session.cheats.reveal;
  }

  get fastEnabled(): boolean {
    return this.session.cheats.fast;
  }

  toggleCheat(name: "rig" | "reveal" | "fast"): void {
    this.session.toggleCheat(name);
    this.renderTell();
  }

  winCheat(): void {
    this.clearTimers();
    this.session.winCheat();
  }

  hint(): void {
    if (!this.canPick()) return;
    const ai = this.session.peekAi();
    const best = hintFor(ai);
    if (!ai || !best) return;
    this.hintPick = best;
    this.callText?.setText(`Hint: machine leans ${LABEL[ai]} - try ${LABEL[best]}.`);
    this.hintTimer?.remove(false);
    this.hintTimer = this.time.delayedCall(HINT_MS, () => {
      this.hintTimer = null;
      this.hintPick = null;
      if (this.session.phase === "ready") this.callText?.setText("Pick your throw");
      this.renderPicks();
    });
    this.renderPicks();
  }

  /* -------------------------------- lifecycle ------------------------------- */

  private isBlocked(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen();
  }

  private canPick(): boolean {
    return !this.isBlocked() && this.session.phase === "ready";
  }

  private resetView(): void {
    this.shown = { you: null, foe: null, youMark: null, foeMark: null };
    this.hintPick = null;
    this.hoverPick = null;
    this.callText?.setText(`${this.session.level.name} - first to ${this.session.level.target}`);
    this.resultText?.setText("").setColor(TEXT_COLOR);
    this.renderHands();
    this.renderPicks();
    this.updateHud();
  }

  private clearTimers(): void {
    for (const timer of this.timers) timer.remove(false);
    this.timers = [];
    this.hintTimer?.remove(false);
    this.hintTimer = null;
    this.resultTimer?.remove(false);
    this.resultTimer = null;
    this.pendingResult = null;
  }

  /* --------------------------------- input ---------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
  }

  private handleKey(event: KeyboardEvent): void {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;

    if (event.code === "KeyH") {
      event.preventDefault();
      this.toggleHelp();
      return;
    }
    if (event.code === "KeyC") {
      event.preventDefault();
      this.toggleCheats();
      return;
    }
    if (event.code === "KeyK") {
      event.preventDefault();
      this.hint();
      return;
    }
    if (event.code === "KeyR") {
      event.preventDefault();
      if (!this.shell.isDialogOpen()) this.restartLevel();
      return;
    }
    if (event.code === "KeyN") {
      event.preventDefault();
      if (this.session.phase === "over" && this.session.lastOutcome?.won) this.nextLevel();
      return;
    }

    if (event.code === "Space" || event.code === "Enter") {
      if (this.shell.isDialogOpen("help")) {
        event.preventDefault();
        this.shell.hideDialog("help");
        return;
      }
      if (this.shell.isDialogOpen("cheats")) {
        event.preventDefault();
        this.shell.hideDialog("cheats");
        return;
      }
      if (this.session.phase === "over") {
        event.preventDefault();
        if (this.session.lastOutcome?.won) this.nextLevel();
        else this.restartLevel();
      }
      return;
    }

    if (event.code === "Digit1" || event.code === "Numpad1") {
      event.preventDefault();
      this.pick("rock");
      return;
    }
    if (event.code === "Digit2" || event.code === "Numpad2") {
      event.preventDefault();
      this.pick("paper");
      return;
    }
    if (event.code === "Digit3" || event.code === "Numpad3") {
      event.preventDefault();
      this.pick("scissors");
    }
  }

  private pollPad(): void {
    const pressed = {
      rock: this.shell.consumePress(0, "rock"),
      paper: this.shell.consumePress(0, "paper"),
      scissors: this.shell.consumePress(0, "scissors"),
      hint: this.shell.consumePress(0, "hint"),
    };
    if (this.isBlocked()) return;
    if (pressed.rock) this.pick("rock");
    if (pressed.paper) this.pick("paper");
    if (pressed.scissors) this.pick("scissors");
    if (pressed.hint) this.hint();
  }

  /* -------------------------------- round flow ------------------------------- */

  private pick(move: Move): void {
    if (!this.canPick()) return;
    if (!this.session.throwMove(move)) return;
    this.hintPick = null;
    this.hintTimer?.remove(false);
    this.hintTimer = null;
    this.shown = { you: null, foe: null, youMark: null, foeMark: null };
    this.resultText?.setText("").setColor(TEXT_COLOR);
    this.renderHands();
    this.renderPicks();
    this.updateHud();

    const step = this.session.cheats.fast ? CALL_STEP_FAST_MS : CALL_STEP_MS;
    CALLS.forEach((call, index) => {
      this.timers.push(
        this.time.delayedCall(index * step, () => {
          this.callText?.setText(call);
          if (index < CALLS.length - 1) this.bumpHands();
        }),
      );
    });
    this.timers.push(this.time.delayedCall(CALLS.length * step, () => this.reveal()));
  }

  private reveal(): void {
    const outcome = this.session.resolveRound();
    if (!outcome) return;
    this.applyOutcome(outcome);
    if (outcome.finished) return;

    this.timers.push(
      this.time.delayedCall(this.session.cheats.fast ? NEXT_ROUND_FAST_MS : NEXT_ROUND_MS, () => {
        this.session.startNextRound();
        this.shown = { you: null, foe: null, youMark: null, foeMark: null };
        this.callText?.setText("Pick your throw");
        this.resultText?.setText("").setColor(TEXT_COLOR);
        this.renderHands();
        this.renderPicks();
        this.updateHud();
      }),
    );
  }

  private applyOutcome(outcome: RpsOutcome): void {
    this.shown = {
      you: outcome.player,
      foe: outcome.ai,
      youMark: outcome.result === 1 ? "win" : outcome.result === -1 ? "lose" : null,
      foeMark: outcome.result === -1 ? "win" : outcome.result === 1 ? "lose" : null,
    };
    this.callText?.setText(`${LABEL[outcome.player]} vs ${LABEL[outcome.ai]}`);
    this.resultText
      ?.setText(
        outcome.result === 1
          ? "You take the round!"
          : outcome.result === -1
            ? "Machine takes the round!"
            : "Tie - throw again!",
      )
      .setColor(outcome.result === 1 ? WIN_TEXT : outcome.result === -1 ? LOSE_TEXT : TIE_TEXT);
    this.renderHands();
    this.renderPicks();
    this.updateHud();
  }

  /* --------------------------------- drawing -------------------------------- */

  private createHand(color: number, label: string): HandView {
    const card = this.add.graphics();
    const icon = this.add.graphics();
    const ask = this.add
      .text(0, 0, "?", { fontFamily: UI_FONT, fontStyle: "bold", color: "#c7d2fe" })
      .setOrigin(0.5);
    const name = this.add
      .text(0, 0, label, {
        fontFamily: UI_FONT,
        fontSize: "11px",
        fontStyle: "bold",
        color: MUTED_COLOR,
      })
      .setOrigin(0.5);
    const container = this.add.container(0, 0, [card, icon, ask, name]);
    return { container, card, icon, ask, name, color };
  }

  private createPick(move: Move): PickNode {
    const face = this.add.graphics();
    const icon = this.add.graphics();
    const label = this.add
      .text(0, 0, LABEL[move], { fontFamily: UI_FONT, fontSize: "11px", fontStyle: "bold", color: TEXT_COLOR })
      .setOrigin(0.5);
    const key = this.add
      .text(0, 0, String(MOVES.indexOf(move) + 1), {
        fontFamily: UI_FONT,
        fontSize: "11px",
        fontStyle: "bold",
        color: MUTED_COLOR,
      })
      .setOrigin(0.5);
    const hit = this.add
      .rectangle(0, 0, 10, 10, 0xffffff, 0.001)
      .setInteractive({ useHandCursor: true });
    hit.on("pointerdown", () => this.pick(move));
    hit.on("pointerover", () => {
      this.hoverPick = move;
      this.renderPicks();
    });
    hit.on("pointerout", () => {
      if (this.hoverPick === move) this.hoverPick = null;
      this.renderPicks();
    });
    const container = this.add.container(0, 0, [face, icon, label, key, hit]);
    return { move, container, face, icon, label, key, hit };
  }

  private layout(): void {
    const { width, height } = this.scale;
    const card = Phaser.Math.Clamp(Math.min(width * 0.24, height * 0.22), 48, 150);
    const gap = card * 0.55;
    const handsY = height * 0.3;
    const pick = Phaser.Math.Clamp(Math.min(width * 0.16, height * 0.16), 44, 96);
    const pickGap = pick * 0.32;
    const resultY = handsY + card / 2 + 26;
    const tellY = resultY + 18;
    const picksY = Math.min(
      height - pick / 2 - 72,
      Math.max(tellY + pick / 2 + 10, height * 0.76),
    );
    this.metrics = { width, height, card, handsY, pick, picksY, tellY };

    const backdrop = this.backdrop;
    if (backdrop) {
      backdrop.clear();
      backdrop.fillStyle(ACCENT, 0.06);
      backdrop.fillCircle(width / 2, handsY, Math.min(width, height) * 0.45);
      backdrop.fillStyle(0xffffff, 0.02);
      backdrop.fillCircle(width / 2, handsY, Math.min(width, height) * 0.3);
    }

    const youX = width / 2 - (card + gap) / 2;
    const foeX = width / 2 + (card + gap) / 2;
    for (const [hand, x] of [
      [this.youHand, youX],
      [this.foeHand, foeX],
    ] as const) {
      if (!hand) continue;
      hand.container.setPosition(x, handsY);
      hand.icon.setScale((card * 0.52) / 100);
      hand.ask.setFontSize(Math.round(card * 0.42));
      hand.name.setPosition(0, card / 2 + 15);
    }

    this.vsText?.setPosition(width / 2, handsY);
    this.callText?.setPosition(width / 2, Math.max(18, handsY - card / 2 - 24));
    this.resultText?.setPosition(width / 2, resultY);
    this.tellText?.setPosition(width / 2, tellY);

    const startX = width / 2 - (pick + pickGap);
    this.picks.forEach((node, index) => {
      node.container.setPosition(startX + index * (pick + pickGap), picksY);
      node.icon.setScale((pick * 0.46) / 100);
      node.icon.setPosition(0, -pick * 0.08);
      node.label.setPosition(0, pick * 0.3);
      node.key.setPosition(-pick * 0.34, -pick * 0.34);
      node.hit.setScale(pick / 10);
    });

    this.renderHands();
    this.renderPicks();
    this.renderTell();
  }

  private renderHands(): void {
    const card = this.metrics.card;
    for (const [hand, move, mark] of [
      [this.youHand, this.shown.you, this.shown.youMark],
      [this.foeHand, this.shown.foe, this.shown.foeMark],
    ] as const) {
      if (!hand) continue;
      const border = mark === "win" ? WIN : mark === "lose" ? LOSE : CARD_BORDER;
      hand.card.clear();
      hand.card.fillStyle(0x000000, 0.25);
      hand.card.fillRoundedRect(-card / 2 + 2, -card / 2 + 4, card, card, 16);
      hand.card.fillStyle(CARD_BG, 1);
      hand.card.fillRoundedRect(-card / 2, -card / 2, card, card, 16);
      hand.card.lineStyle(mark ? 3 : 1.5, border, 1);
      hand.card.strokeRoundedRect(-card / 2, -card / 2, card, card, 16);
      if (mark === "win") {
        hand.card.lineStyle(8, WIN, 0.12);
        hand.card.strokeRoundedRect(-card / 2 - 3, -card / 2 - 3, card + 6, card + 6, 19);
      }
      hand.icon.clear();
      hand.ask.setVisible(!move);
      if (move) drawMoveIcon(hand.icon, move, hand.color);
      hand.icon.setAlpha(mark === "lose" ? 0.6 : 1);
      hand.ask.setAlpha(mark === "lose" ? 0.6 : 1);
      hand.ask.setColor(mark === "lose" ? LOSE_TEXT : hand.color === ICON_FOE ? "#fca5a5" : "#c7d2fe");
    }
  }

  private renderPicks(): void {
    const enabled = this.canPick();
    const size = this.metrics.pick;
    for (const node of this.picks) {
      const hinted = this.hintPick === node.move;
      const hovered = this.hoverPick === node.move;
      node.face.clear();
      node.face.fillStyle(0x000000, 0.2);
      node.face.fillRoundedRect(-size / 2 + 2, -size / 2 + 3, size, size, 14);
      node.face.fillStyle(CARD_BG, 1);
      node.face.fillRoundedRect(-size / 2, -size / 2, size, size, 14);
      node.face.lineStyle(hinted ? 3 : hovered ? 2 : 1, hinted ? HINT : hovered ? ACCENT : CARD_BORDER, 1);
      node.face.strokeRoundedRect(-size / 2, -size / 2, size, size, 14);

      const alpha = enabled ? 1 : 0.4;
      node.icon.clear();
      drawMoveIcon(node.icon, node.move, ICON_PICK);
      node.icon.setAlpha(alpha);
      node.label.setAlpha(alpha);
      node.key.setAlpha(alpha);
      if (node.hit.input) node.hit.input.enabled = enabled;
    }
  }

  private bumpHands(): void {
    for (const hand of [this.youHand, this.foeHand]) {
      if (!hand) continue;
      this.tweens.add({
        targets: hand.container,
        scaleX: 1.07,
        scaleY: 1.07,
        duration: 120,
        yoyo: true,
        ease: "Quad.easeOut",
      });
    }
  }

  /* ----------------------------------- HUD ---------------------------------- */

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip(
      "level",
      session.levelIndex > CAMPAIGN_LEVELS ? `E${session.levelIndex - CAMPAIGN_LEVELS}` : String(session.levelIndex),
    );
    this.shell.setChip("round", String(session.roundNo));
    this.shell.setChip("you", String(session.you));
    this.shell.setChip("foe", String(session.foe));
    this.shell.setChip("target", String(session.level.target));
    this.shell.setChip("best", session.bestLabel);
    this.renderTell();
  }

  private renderTell(): void {
    const tell = this.tellText;
    if (!tell) return;
    const ai = this.session.peekAi();
    const show = this.session.cheats.reveal && ai !== null;
    const cramped = this.metrics.picksY - this.metrics.pick / 2 < this.metrics.tellY + 14;
    tell.setVisible(show && !cramped);
    if (show && ai) {
      tell.setText(this.session.cheats.rig ? "TELL: RIGGED" : `TELL: ${LABEL[ai].toUpperCase()}`);
    }
  }

  /* --------------------------------- dialogs -------------------------------- */

  private toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    this.shell.hideDialog("cheats");
    this.hooks.onHelp();
  }

  private toggleCheats(): void {
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    if (this.shell.isDialogOpen("help")) return;
    this.hooks.onCheats();
  }

  private handleResult(result: RpsResult): void {
    this.pendingResult = result;
    this.updateHud();
    if (this.resultTimer || !this.pendingResult) return;
    this.resultTimer = this.time.delayedCall(this.session.cheats.fast ? RESULT_FAST_MS : RESULT_MS, () => {
      this.resultTimer = null;
      const pending = this.pendingResult;
      if (!pending) return;
      this.pendingResult = null;
      this.showResult(pending);
    });
  }

  private showResult(result: RpsResult): void {
    const title = result.won
      ? result.campaignComplete
        ? "Level 100 Clear!"
        : result.level > CAMPAIGN_LEVELS
          ? `Endless ${result.level - CAMPAIGN_LEVELS} Clear!`
          : "Level Clear!"
      : result.level > CAMPAIGN_LEVELS
        ? "Endless Run Failed"
        : "Level Failed";
    const parts = [
      `${result.won ? "You beat" : "Machine wins"} "${result.name}" ${result.you}-${result.foe} in ${result.rounds} rounds.`,
      `Target: first to ${result.target}.`,
      `Best: level ${this.session.bestLevel} \u00b7 ${this.session.bestScore} round wins.`,
    ];
    if (result.cheated) parts.push("Cheats were used.");
    if (result.won) {
      parts.push(
        result.level >= CAMPAIGN_LEVELS
          ? "Endless 101+ is open."
          : `Level ${result.level + 1} unlocked.`,
      );
    } else {
      parts.push("Retry this level.");
    }
    const actions: DialogAction[] = [{ label: "Retry", onClick: () => this.restartLevel() }];
    if (result.won) {
      actions.push({
        label: result.level >= CAMPAIGN_LEVELS ? "Next endless" : "Next level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    } else {
      actions.push({ label: "Try again", variant: "primary", onClick: () => this.restartLevel() });
    }
    this.shell.showDialog("result", { title, body: parts.join(" "), actions });
  }
}

/* ------------------------------ move icons --------------------------------- */

/** Draws a rock/paper/scissors glyph inside a 100x100 box centred at 0,0. */
function drawMoveIcon(graphics: Phaser.GameObjects.Graphics, move: Move, color: number): void {
  if (move === "rock") {
    graphics.fillStyle(color, 1);
    graphics.fillRoundedRect(-30, -16, 58, 42, 16);
    graphics.fillCircle(-15, -20, 12);
    graphics.fillCircle(1, -24, 13);
    graphics.fillCircle(17, -18, 11);
    graphics.fillRoundedRect(-42, -10, 22, 26, 10);
    graphics.fillRoundedRect(-18, 20, 36, 14, 6);
    graphics.lineStyle(3, 0x000000, 0.22);
    graphics.lineBetween(-8, -2, -8, 18);
    graphics.lineBetween(8, 0, 8, 20);
    graphics.lineBetween(22, -2, 22, 16);
    return;
  }
  if (move === "paper") {
    graphics.fillStyle(color, 1);
    graphics.fillRoundedRect(-24, -34, 48, 68, 6);
    graphics.fillStyle(0x000000, 0.25);
    graphics.fillTriangle(10, -34, 24, -20, 10, -20);
    graphics.lineStyle(3, 0x000000, 0.28);
    graphics.lineBetween(-14, -6, 14, -6);
    graphics.lineBetween(-14, 4, 14, 4);
    graphics.lineBetween(-14, 14, 6, 14);
    return;
  }
  graphics.lineStyle(7, color, 1);
  graphics.lineBetween(-18, 22, 20, -24);
  graphics.lineBetween(-18, -24, 20, 22);
  graphics.lineStyle(5, color, 1);
  graphics.strokeCircle(-20, 28, 9);
  graphics.strokeCircle(20, 28, 9);
}

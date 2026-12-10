/*
 * Phaser view for Coin Flip. Rules, the coin stream and campaign state live in
 * logic.ts/session.ts; this file draws the board and turns pointer, keyboard
 * and touch-pad input into calls and flips.
 */
import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import { type CheatKey, type Face, FACES, type SeatState } from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { CoinSession, type CoinResult } from "./session";

const UI_FONT = "'Segoe UI', system-ui, sans-serif";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0b1120;
const SURFACE = tokenColor("color-surface", "dark") ?? 0x171b23;
const SURFACE_MUTED = tokenColor("color-surface-muted", "dark") ?? 0x22262e;
const EDGE = tokenColor("color-border", "dark") ?? 0x2b3340;
const GOLD = tokenColor("color-warning", "dark") ?? 0xeab308;
const SUCCESS = tokenColor("color-success", "dark") ?? 0x3ecf8e;
const DANGER = tokenColor("color-danger", "dark") ?? 0xf87171;
const TEXT = tokenValue("color-text", "dark") || "#e5e7eb";
const TEXT_MUTED = tokenValue("color-text-muted", "dark") || "#94a3b8";
const GOLD_TEXT = "#fde68a";
const SUCCESS_TEXT = tokenValue("color-success", "dark") || "#3ecf8e";
const DANGER_TEXT = tokenValue("color-danger", "dark") || "#f87171";
const INK_ON_GOLD = "#3b2500";

const RESOLVE_MS = 850;
const NEXT_MS = 450;
const BOT_THINK_MS = 900;
const HINT_MS = 2200;

interface SeatView {
  container: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Rectangle;
  name: Phaser.GameObjects.Text;
  score: Phaser.GameObjects.Text;
  detail: Phaser.GameObjects.Text;
  dots: Phaser.GameObjects.Graphics;
}

interface ButtonView {
  container: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Rectangle;
  label: Phaser.GameObjects.Text;
  key: Phaser.GameObjects.Text;
}

export interface CoinFlipSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class CoinFlipScene extends Phaser.Scene {
  readonly session: CoinSession;

  private readonly shell: GameShell;
  private readonly hooks: CoinFlipSceneHooks;
  private ready = false;
  private padsVisible = false;
  private call: Face | null = null;
  private shownFace: Face = "heads";
  private flipping = false;

  private statusText: Phaser.GameObjects.Text | null = null;
  private bannerText: Phaser.GameObjects.Text | null = null;
  private coinFaceText: Phaser.GameObjects.Text | null = null;
  private coin: Phaser.GameObjects.Container | null = null;
  private coinDisc: Phaser.GameObjects.Graphics | null = null;
  private coinGlyph: Phaser.GameObjects.Text | null = null;
  private coinRadius = 70;
  private youSeat: SeatView | null = null;
  private botSeat: SeatView | null = null;
  private seatWidth = 200;
  private callButtons: Partial<Record<Face, ButtonView>> = {};
  private flipButton: ButtonView | null = null;

  private hintFace: Face | null = null;
  private hintTimer: Phaser.Time.TimerEvent | null = null;
  private timers: Phaser.Time.TimerEvent[] = [];

  constructor(shell: GameShell, hooks: CoinFlipSceneHooks) {
    super("coin-flip");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new CoinSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.handleResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);

    this.statusText = this.add
      .text(0, 0, "", { fontFamily: UI_FONT, fontSize: "14px", fontStyle: "bold", color: TEXT })
      .setOrigin(0.5, 0);
    this.bannerText = this.add
      .text(0, 0, "", { fontFamily: UI_FONT, fontSize: "13px", color: TEXT_MUTED, align: "center" })
      .setOrigin(0.5, 0);

    this.youSeat = this.createSeat("YOU");
    this.botSeat = this.createSeat("BOT");
    this.createCoin();

    this.callButtons.heads = this.createButton("HEADS", "1", () => this.selectCall("heads"));
    this.callButtons.tails = this.createButton("TAILS", "2", () => this.selectCall("tails"));
    this.flipButton = this.createButton("FLIP", "SPACE", () => this.flip(), true);

    this.padsVisible = window.matchMedia?.("(pointer: coarse)").matches ?? false;
    this.shell.setPadsVisible(this.padsVisible);
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.clearTimers();
      this.input.keyboard?.off("keydown", this.handleKey, this);
    });

    this.ready = true;
    this.renderCoinFace();
    this.layout();
    this.updateHud();
  }

  update(): void {
    this.readPad();
  }

  /* --------------------------- controls for index --------------------------- */

  setPaused(paused: boolean): void {
    if (paused) {
      this.scene.pause();
      return;
    }
    for (const control of ["heads", "tails", "flip", "hint"]) this.shell.consumePress(0, control);
    this.scene.resume();
  }

  restartLevel(): void {
    this.clearTimers();
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.session.restart();
    this.resetView();
  }

  nextLevel(): void {
    this.clearTimers();
    this.shell.hideDialog("result");
    this.session.next();
    this.resetView();
  }

  hint(): void {
    if (!this.canAct()) return;
    const next = this.session.match.seats[0].next;
    this.hintFace = next;
    this.hintTimer?.remove(false);
    this.hintTimer = this.time.delayedCall(HINT_MS, () => {
      this.hintTimer = null;
      this.hintFace = null;
      this.render();
    });
    this.render();
  }

  /** Used by the cheats dialog in index.ts. */
  applyCheat(key: CheatKey): void {
    if (this.shell.isDialogOpen("result")) return;
    this.session.cheat(key);
    this.render();
  }

  /* -------------------------------- lifecycle ------------------------------ */

  private resetView(): void {
    this.call = null;
    this.hintFace = null;
    this.flipping = false;
    this.shownFace = "heads";
    this.hintTimer?.remove(false);
    this.hintTimer = null;
    this.renderCoinFace();
    this.render();
  }

  private clearTimers(): void {
    for (const timer of this.timers) timer.remove(false);
    this.timers = [];
    this.hintTimer?.remove(false);
    this.hintTimer = null;
    this.hintFace = null;
    this.flipping = false;
  }

  /** Delayed action that waits while a shell overlay is open (legacy freeze). */
  private after(ms: number, fn: () => void): void {
    const timer = this.time.delayedCall(ms, () => {
      if (!this.ready) return;
      if (this.shell.isPaused() || this.shell.isDialogOpen()) {
        this.after(250, fn);
        return;
      }
      fn();
    });
    this.timers.push(timer);
  }

  /* --------------------------------- input ---------------------------------- */

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    keyboard.on("keydown", this.handleKey, this);
    keyboard.addCapture("SPACE,ENTER");
  }

  private handleKey(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (event.repeat) return;
    const code = event.code;
    const key = event.key.toLowerCase();

    if (code === "KeyH" || key === "h") {
      event.preventDefault();
      this.toggleHelp();
      return;
    }
    if (code === "KeyC" || key === "c") {
      event.preventDefault();
      this.toggleCheats();
      return;
    }
    if (code === "KeyK" || key === "k") {
      event.preventDefault();
      this.hint();
      return;
    }
    if (code === "KeyR" || key === "r") {
      event.preventDefault();
      this.restartLevel();
      return;
    }

    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;

    if (code === "Digit1" || code === "Numpad1" || key === "1") {
      event.preventDefault();
      this.selectCall("heads");
      return;
    }
    if (code === "Digit2" || code === "Numpad2" || key === "2" || code === "KeyT") {
      event.preventDefault();
      this.selectCall("tails");
      return;
    }
    if (code === "Space" || code === "Enter") {
      if (target instanceof HTMLElement && target.closest("button")) return;
      event.preventDefault();
      this.flip();
    }
  }

  private readPad(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) {
      for (const control of ["heads", "tails", "flip", "hint"]) this.shell.consumePress(0, control);
      return;
    }
    if (this.shell.consumePress(0, "heads")) this.selectCall("heads");
    if (this.shell.consumePress(0, "tails")) this.selectCall("tails");
    if (this.shell.consumePress(0, "flip")) this.flip();
    if (this.shell.consumePress(0, "hint")) this.hint();
  }

  /* -------------------------------- game flow ------------------------------ */

  private canAct(): boolean {
    const match = this.session.match;
    return (
      this.ready &&
      !this.flipping &&
      !this.shell.isPaused() &&
      !this.shell.isDialogOpen() &&
      match.phase === "call" &&
      match.turn === 0
    );
  }

  private selectCall(face: Face): void {
    if (!this.canAct()) return;
    this.call = face;
    this.render();
  }

  private flip(): void {
    if (!this.canAct()) return;
    const call = this.call;
    if (!call) {
      this.flashBanner("Pick heads or tails first.", DANGER_TEXT);
      return;
    }
    if (!this.session.call(call)) return;
    this.beginFlip();
  }

  private beginFlip(): void {
    const pending = this.session.match.pending;
    if (!pending) return;
    this.flipping = true;
    this.animateCoin(pending.outcome);
    this.render();
    this.after(RESOLVE_MS, () => {
      const result = this.session.resolve();
      this.flipping = false;
      if (!result) {
        this.render();
        return;
      }
      this.shownFace = result.outcome;
      this.renderCoinFace();
      this.render();
      if (this.session.match.phase !== "over") this.after(NEXT_MS, () => this.maybeBot());
    });
  }

  private maybeBot(): void {
    const match = this.session.match;
    if (match.phase !== "call" || match.turn !== 1) {
      this.render();
      return;
    }
    this.render();
    this.after(BOT_THINK_MS, () => {
      if (match.phase !== "call" || match.turn !== 1) return;
      const call = this.session.botCall();
      if (!match.call(1, call)) return;
      this.beginFlip();
    });
  }

  private flashBanner(text: string, color: string): void {
    this.bannerText?.setText(text).setColor(color);
  }

  /* --------------------------------- drawing -------------------------------- */

  private createSeat(name: string): SeatView {
    const bg = this.add.rectangle(0, 0, 10, 10, SURFACE).setStrokeStyle(1, EDGE);
    const nameText = this.add.text(0, 0, name, {
      fontFamily: UI_FONT,
      fontSize: "11px",
      fontStyle: "bold",
      color: TEXT_MUTED,
    });
    const score = this.add.text(0, 0, "0/0", {
      fontFamily: UI_FONT,
      fontSize: "24px",
      fontStyle: "bold",
      color: TEXT,
    });
    const detail = this.add.text(0, 0, "", { fontFamily: UI_FONT, fontSize: "11px", color: TEXT_MUTED });
    const dots = this.add.graphics();
    const container = this.add.container(0, 0, [bg, nameText, score, detail, dots]);
    return { container, bg, name: nameText, score, detail, dots };
  }

  private createCoin(): void {
    const disc = this.add.graphics();
    const glyph = this.add
      .text(0, 0, "\u2605", { fontFamily: UI_FONT, fontSize: "64px", color: "#92400e" })
      .setOrigin(0.5);
    this.coin = this.add.container(0, 0, [disc, glyph]);
    this.coinDisc = disc;
    this.coinGlyph = glyph;
    this.coinFaceText = this.add
      .text(0, 0, "HEADS", { fontFamily: UI_FONT, fontSize: "12px", fontStyle: "bold", color: TEXT_MUTED })
      .setOrigin(0.5);
  }

  private createButton(label: string, key: string, onClick: () => void, primary = false): ButtonView {
    const bg = this.add
      .rectangle(0, 0, 10, 10, primary ? GOLD : SURFACE)
      .setStrokeStyle(1, primary ? GOLD : EDGE);
    const labelText = this.add
      .text(0, 0, label, {
        fontFamily: UI_FONT,
        fontSize: "14px",
        fontStyle: "bold",
        color: primary ? INK_ON_GOLD : TEXT,
      })
      .setOrigin(0.5);
    const keyText = this.add
      .text(0, 0, key, {
        fontFamily: UI_FONT,
        fontSize: "10px",
        color: primary ? INK_ON_GOLD : TEXT_MUTED,
      })
      .setOrigin(1, 0.5);
    const container = this.add.container(0, 0, [bg, labelText, keyText]);
    bg.setInteractive({ useHandCursor: true }).on("pointerdown", onClick);
    return { container, bg, label: labelText, key: keyText };
  }

  private renderCoinFace(): void {
    const face = this.shownFace;
    this.coinGlyph?.setText(face === "heads" ? "\u2605" : "\u263e");
    this.coinFaceText?.setText(face.toUpperCase());
    this.drawCoinDisc();
  }

  private drawCoinDisc(): void {
    const disc = this.coinDisc;
    if (!disc) return;
    const radius = this.coinRadius;
    disc.clear();
    disc.fillStyle(0x92400e, 1);
    disc.fillCircle(0, 2, radius + 3);
    disc.fillStyle(GOLD, 1);
    disc.fillCircle(0, 0, radius);
    disc.fillStyle(0xfbbf24, 1);
    disc.fillCircle(0, -radius * 0.18, radius * 0.82);
    disc.lineStyle(3, 0x92400e, 0.9);
    disc.strokeCircle(0, 0, radius);
    disc.lineStyle(2, 0x92400e, 0.5);
    disc.strokeCircle(0, 0, radius - 10);
  }

  private animateCoin(outcome: Face): void {
    const coin = this.coin;
    if (!coin) return;
    this.tweens.killTweensOf(coin);
    this.coinFaceText?.setText("\u2026");
    this.tweens.add({
      targets: coin,
      scaleY: 0.06,
      duration: 170,
      ease: "Quad.easeIn",
      onComplete: () => {
        this.coinGlyph?.setText(outcome === "heads" ? "\u2605" : "\u263e");
        this.tweens.add({ targets: coin, scaleY: 1, duration: 220, ease: "Quad.easeOut" });
      },
    });
  }

  private render(): void {
    if (!this.ready) return;
    const match = this.session.match;
    const mine = match.seats[0];
    const rival = match.seats[1];

    this.renderSeat(this.youSeat, "YOU", mine, match.phase !== "over" && match.turn === 0);
    this.renderSeat(this.botSeat, "BOT", rival, match.phase !== "over" && match.turn === 1);

    if (this.statusText) {
      const status =
        match.phase === "over"
          ? match.winner === "draw"
            ? "Draw game"
            : match.winner === 0
              ? "You win!"
              : "Bot wins"
          : match.phase === "flipping"
            ? "Coin in the air\u2026"
            : match.turn === 0
              ? "Your turn \u2014 call it"
              : "Bot is thinking\u2026";
      this.statusText.setText(status);
    }

    const result = match.lastResult;
    if (this.bannerText) {
      if (match.phase === "call" && match.turn === 0 && this.call) {
        this.bannerText.setText(`You call ${this.call.toUpperCase()}`).setColor(TEXT_MUTED);
      } else if (result) {
        this.bannerText
          .setText(`${cap(result.outcome)} \u2014 ${result.seat === 0 ? "you" : "bot"} ${result.hit ? "called it" : "missed"}`)
          .setColor(result.hit ? SUCCESS_TEXT : DANGER_TEXT);
      } else {
        this.bannerText.setText("Call heads or tails, then flip.").setColor(TEXT_MUTED);
      }
    }

    const canAct = this.canAct();
    for (const face of FACES) {
      const button = this.callButtons[face];
      if (!button) continue;
      const selected = this.call === face;
      button.bg.setFillStyle(selected ? GOLD : SURFACE, selected ? 0.22 : 1);
      button.bg.setStrokeStyle(selected ? 3 : 1, selected ? GOLD : EDGE);
      button.label.setColor(selected ? GOLD_TEXT : TEXT);
      button.container.setAlpha(canAct ? 1 : 0.55);
      if (button.bg.input) button.bg.input.enabled = canAct;
    }
    if (this.flipButton) {
      const ready = canAct && this.call !== null;
      this.flipButton.bg.setFillStyle(ready ? GOLD : SURFACE_MUTED, 1);
      this.flipButton.bg.setStrokeStyle(1, ready ? GOLD : EDGE);
      this.flipButton.label.setColor(ready ? INK_ON_GOLD : TEXT_MUTED);
      this.flipButton.key.setColor(ready ? INK_ON_GOLD : TEXT_MUTED);
      if (this.flipButton.bg.input) this.flipButton.bg.input.enabled = ready;
    }

    const peek = this.hintFace ?? (mine.peek ? mine.next : null);
    if (this.coinFaceText) {
      if (peek && match.phase !== "over") this.coinFaceText.setText(`NEXT: ${peek.toUpperCase()}`);
      else this.coinFaceText.setText(this.shownFace.toUpperCase());
      this.coinFaceText.setColor(peek ? GOLD_TEXT : TEXT_MUTED);
    }

    this.drawDots(this.youSeat, mine);
    this.drawDots(this.botSeat, rival);
  }

  private updateHud(): void {
    if (!this.ready) return;
    const session = this.session;
    const match = session.match;
    const mine = match.seats[0];
    const rival = match.seats[1];
    this.shell.setChip(
      "level",
      session.levelIndex > CAMPAIGN_LEVELS ? `E${session.levelIndex - CAMPAIGN_LEVELS}` : String(session.levelIndex),
    );
    this.shell.setChip("you", `${mine.correct}/${match.target}`);
    this.shell.setChip("rival", `${rival.correct}/${match.target}`);
    this.shell.setChip("left", String(session.match.remaining(0)));
    this.shell.setChip("streak", String(mine.streak));
    this.shell.setChip("best", Math.max(session.bestStreak, mine.best) > 0 ? String(Math.max(session.bestStreak, mine.best)) : "\u2014");
  }

  private renderSeat(view: SeatView | null, name: string, seat: SeatState, active: boolean): void {
    if (!view) return;
    view.name.setText(name);
    view.score.setText(`${seat.correct}/${this.session.match.target}`);
    view.detail.setText(`${Math.max(0, seat.budget - seat.used)} left \u00b7 streak ${seat.streak}`);
    view.bg.setFillStyle(active ? GOLD : SURFACE, active ? 0.1 : 1);
    view.bg.setStrokeStyle(active ? 2 : 1, active ? GOLD : EDGE);
    view.name.setColor(active ? GOLD_TEXT : TEXT_MUTED);
  }

  private drawDots(view: SeatView | null, seat: SeatState): void {
    if (!view) return;
    const graphics = view.dots;
    graphics.clear();
    const size = 5;
    const gap = 3;
    const perRow = Math.max(6, Math.floor((this.seatWidth - 20) / (size + gap)));
    const limit = Math.min(seat.budget, perRow * 2);
    for (let index = 0; index < limit; index += 1) {
      const row = Math.floor(index / perRow);
      const col = index % perRow;
      const x = col * (size + gap) + size / 2;
      const y = row * (size + gap) + size / 2;
      const hit = seat.history[index];
      graphics.fillStyle(hit === true ? SUCCESS : hit === false ? DANGER : SURFACE_MUTED, 1);
      graphics.fillCircle(x, y, size / 2);
      graphics.lineStyle(1, EDGE, 0.9);
      graphics.strokeCircle(x, y, size / 2);
    }
  }

  /* --------------------------------- layout --------------------------------- */

  private layout(): void {
    if (!this.ready) return;
    const width = this.scale.width;
    const height = this.scale.height;
    const padBand = this.padsVisible ? Math.min(150, Math.max(84, height * 0.17)) : 12;
    const usable = Math.max(240, height - padBand - 12);
    const margin = Math.max(10, Math.min(24, width * 0.03));
    const contentWidth = Math.max(240, Math.min(width - margin * 2, 720));
    const center = width / 2;
    const left = center - contentWidth / 2;

    const gap = 8;
    const seatGap = 10;
    const seatWidth = (contentWidth - seatGap) / 2;
    const seatHeight = Math.max(62, Math.min(104, usable * 0.17));
    const coinSize = Math.max(84, Math.min(180, usable * 0.26, contentWidth * 0.32));
    const buttonHeight = Math.max(38, Math.min(54, usable * 0.08));
    const callWidth = (contentWidth - 10) / 2;
    const statusHeight = 20;
    const faceHeight = 18;
    const bannerHeight = 18;

    const total =
      statusHeight + gap + seatHeight + gap + coinSize + faceHeight + gap + buttonHeight + gap + buttonHeight + gap + bannerHeight;
    let y = Math.max(6, (usable - total) / 2);

    this.seatWidth = seatWidth;
    this.coinRadius = coinSize / 2;

    this.statusText?.setPosition(center, y);
    y += statusHeight + gap;

    const seatY = y + seatHeight / 2;
    this.layoutSeat(this.youSeat, left + seatWidth / 2, seatY, seatWidth, seatHeight);
    this.layoutSeat(this.botSeat, left + seatWidth + seatGap + seatWidth / 2, seatY, seatWidth, seatHeight);
    y += seatHeight + gap;

    this.coin?.setPosition(center, y + coinSize / 2);
    this.coinGlyph?.setFontSize(Math.round(coinSize * 0.5));
    y += coinSize;
    this.coinFaceText?.setPosition(center, y + faceHeight / 2);
    y += faceHeight + gap;

    this.layoutButton(this.callButtons.heads, left + callWidth / 2, y + buttonHeight / 2, callWidth, buttonHeight);
    this.layoutButton(this.callButtons.tails, left + callWidth + 10 + callWidth / 2, y + buttonHeight / 2, callWidth, buttonHeight);
    y += buttonHeight + gap;

    this.layoutButton(this.flipButton, center, y + buttonHeight / 2, contentWidth, buttonHeight);
    y += buttonHeight + gap;

    this.bannerText?.setPosition(center, y).setWordWrapWidth(Math.max(180, contentWidth - 12));

    this.drawCoinDisc();
    this.render();
  }

  private layoutSeat(view: SeatView | null, x: number, y: number, width: number, height: number): void {
    if (!view) return;
    view.container.setPosition(x, y);
    view.bg.setSize(width, height);
    view.name.setPosition(-width / 2 + 10, -height / 2 + 8);
    view.score.setPosition(-width / 2 + 10, -height / 2 + 22).setFontSize(Math.round(Math.min(24, height * 0.28)));
    view.detail.setPosition(-width / 2 + 10, height / 2 - 18);
    view.dots.setPosition(-width / 2 + 10, height / 2 - 10);
  }

  private layoutButton(view: ButtonView | null | undefined, x: number, y: number, width: number, height: number): void {
    if (!view) return;
    view.container.setPosition(x, y);
    view.bg.setSize(width, height);
    view.label.setPosition(-6, 0);
    view.key.setPosition(width / 2 - 10, 0).setVisible(width > 120);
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

  private handleResult(result: CoinResult): void {
    this.after(400, () => {
      const title = result.won
        ? result.campaignComplete
          ? "Campaign Complete!"
          : result.level > CAMPAIGN_LEVELS
            ? `Endless ${result.level - CAMPAIGN_LEVELS} Clear!`
            : `Level ${result.level} Clear!`
        : result.draw
          ? "Draw"
          : result.level > CAMPAIGN_LEVELS
            ? "Endless Run Failed"
            : "Level Failed";
      const parts = [
        `You ${result.you}/${result.target} \u00b7 bot ${result.rival}/${result.target}`,
        `${result.flips} flips`,
        `best streak ${this.session.bestStreak}`,
      ];
      if (result.cheated) parts.push("cheats used");
      const actions: DialogAction[] = [];
      if (result.won) {
        actions.push({
          label: result.level >= CAMPAIGN_LEVELS ? "Next endless" : "Next level",
          variant: "primary",
          onClick: () => this.nextLevel(),
        });
        actions.push({ label: "Replay", onClick: () => this.restartLevel() });
      } else {
        actions.push({ label: "Try again", variant: "primary", onClick: () => this.restartLevel() });
      }
      this.shell.showDialog("result", { title, body: parts.join(" \u00b7 "), actions });
    });
  }
}

function cap(face: Face): string {
  return face.charAt(0).toUpperCase() + face.slice(1);
}

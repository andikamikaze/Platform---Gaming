/*
 * Phaser view for Number Hunt. All rules live in logic.ts/session.ts; this
 * file draws the secret-range console and turns keypad/keyboard/pad input
 * into guesses.
 */
import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import { CAMPAIGN_LEVELS } from "./logic";
import { NumberHuntSession, type HuntResult } from "./session";

const UI_FONT = "'Inter', 'Segoe UI', system-ui, sans-serif";
const MONO_FONT = "'JetBrains Mono', 'Cascadia Mono', 'Consolas', monospace";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const PANEL = tokenColor("color-surface", "dark") ?? 0x171b23;
const EDGE = tokenColor("color-border", "dark") ?? 0x2b3340;
const ACCENT = tokenColor("color-primary", "dark") ?? 0x38bdf8;
const SUCCESS = tokenColor("color-success", "dark") ?? 0x3ecf8e;
const WARNING = tokenColor("color-warning", "dark") ?? 0xf0b357;
const DANGER = tokenColor("color-danger", "dark") ?? 0xff6b6b;
const KEY = 0xffffff;
const TEXT = tokenValue("color-text", "dark") || "#e8ecf3";
const TEXT_MUTED = tokenValue("color-text-muted", "dark") || "#9aa4b5";
const TEXT_SUCCESS = tokenValue("color-success", "dark") || "#3ecf8e";
const TEXT_WARNING = tokenValue("color-warning", "dark") || "#f0b357";
const TEXT_DANGER = tokenValue("color-danger", "dark") || "#ff6b6b";

type Tone = "neutral" | "up" | "down" | "ok" | "bad";

interface KeyNode {
  bg: Phaser.GameObjects.Rectangle;
  label: Phaser.GameObjects.Text;
  key: string;
}

interface HistoryNode {
  bg: Phaser.GameObjects.Rectangle;
  label: Phaser.GameObjects.Text;
}

export interface NumberHuntSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

const KEYPAD: ReadonlyArray<readonly [string, string]> = [
  ["1", "1"],
  ["2", "2"],
  ["3", "3"],
  ["4", "4"],
  ["5", "5"],
  ["6", "6"],
  ["7", "7"],
  ["8", "8"],
  ["9", "9"],
  ["del", "DEL"],
  ["0", "0"],
  ["ok", "OK"],
];

const MAX_DOTS = 16;

/** Phaser view for Number Hunt; rules and campaign state live elsewhere. */
export class NumberHuntScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: NumberHuntSceneHooks;
  private readonly session: NumberHuntSession;

  private panel: Phaser.GameObjects.Rectangle | null = null;
  private displayText: Phaser.GameObjects.Text | null = null;
  private hintText: Phaser.GameObjects.Text | null = null;
  private bar: Phaser.GameObjects.Graphics | null = null;
  private loText: Phaser.GameObjects.Text | null = null;
  private hiText: Phaser.GameObjects.Text | null = null;
  private readonly dots: Phaser.GameObjects.Arc[] = [];
  private readonly historyNodes: HistoryNode[] = [];
  private readonly keys: KeyNode[] = [];

  private entry = "";
  private lastGuess: number | null = null;
  private pausedView = false;

  private centerX = 0;
  private barLeft = 0;
  private barWidth = 0;
  private barY = 0;
  private dotsY = 0;
  private histY = 0;
  private historyVisible = true;

  constructor(shell: GameShell, hooks: NumberHuntSceneHooks) {
    super("number-hunt");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new NumberHuntSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.handleResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.panel = this.add.rectangle(0, 0, 10, 10, PANEL, 0.9).setStrokeStyle(1, EDGE);
    this.displayText = this.add
      .text(0, 0, "--", { fontFamily: MONO_FONT, fontSize: "48px", fontStyle: "bold", color: TEXT })
      .setOrigin(0.5);
    this.hintText = this.add
      .text(0, 0, "", {
        fontFamily: UI_FONT,
        fontSize: "13px",
        color: TEXT_MUTED,
        align: "center",
      })
      .setOrigin(0.5);
    this.bar = this.add.graphics();
    this.loText = this.add
      .text(0, 0, "1", { fontFamily: MONO_FONT, fontSize: "11px", fontStyle: "bold", color: TEXT })
      .setOrigin(0, 0.5);
    this.hiText = this.add
      .text(0, 0, "100", { fontFamily: MONO_FONT, fontSize: "11px", fontStyle: "bold", color: TEXT })
      .setOrigin(1, 0.5);
    for (let index = 0; index < MAX_DOTS; index += 1) {
      this.dots.push(this.add.circle(0, 0, 5, KEY, 0.12).setStrokeStyle(1, KEY, 0.2));
    }
    this.buildKeypad();
    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.keyboard?.removeAllListeners();
    });
    this.resetHint();
  }

  update(): void {
    if (this.shell.consumePress(0, "erase")) this.backspace();
    if (this.shell.consumePress(0, "hint")) this.hintCheat();
    if (this.shell.consumePress(0, "enter")) this.submit();
  }

  /* ------------------------------ public actions ----------------------------- */

  restartLevel(): void {
    this.closeDialogs();
    this.session.restart();
    this.resetRound();
  }

  nextLevel(): void {
    this.closeDialogs();
    this.session.next();
    this.resetRound();
  }

  setPaused(paused: boolean): void {
    this.pausedView = paused;
    if (paused) {
      this.scene.pause();
      this.updateHud();
      return;
    }
    for (const control of ["erase", "hint", "enter"]) this.shell.consumePress(0, control);
    this.scene.resume();
    this.updateHud();
  }

  get revealOn(): boolean {
    return this.session.reveal;
  }

  get quickNarrowOn(): boolean {
    return this.session.quickNarrow;
  }

  toggleRevealCheat(): void {
    const on = this.session.toggleReveal();
    this.updateHud();
    this.setHint(on ? `Secret revealed: ${this.session.state.secret}` : "Secret hidden again", on ? "ok" : "neutral");
  }

  toggleQuickNarrowCheat(): void {
    const on = this.session.toggleQuickNarrow();
    this.setHint(on ? "Auto-narrow on - ranges snap around the secret" : "Auto-narrow off", on ? "ok" : "neutral");
  }

  hintCheat(): void {
    if (this.isFrozen()) return;
    const mid = this.session.hint();
    if (mid === null) return;
    this.setHint(`Try ${mid} - it splits the remaining range`, "neutral");
  }

  refillTriesCheat(): void {
    if (!this.session.refillTries()) return;
    this.renderDots();
    this.setHint("Tries refilled - keep guessing", "neutral");
  }

  /* -------------------------------- lifecycle -------------------------------- */

  private isFrozen(): boolean {
    return this.pausedView || this.shell.isPaused() || this.shell.isDialogOpen() || this.session.over;
  }

  private resetRound(): void {
    this.entry = "";
    this.lastGuess = null;
    this.resetHint();
    this.render();
  }

  private resetHint(): void {
    const { min, max, attempts } = this.session.state;
    this.setHint(`Find ${min}-${max} in ${attempts} tries`, "neutral");
  }

  /* -------------------------------- rendering -------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const margin = 12;
    // The shared touch pad overlays the bottom of the stage.
    const padBand = Math.min(150, Math.max(92, height * 0.18));
    const usable = Math.max(200, height - padBand - 8);
    const contentW = Math.max(220, Math.min(width - margin * 2, 460));
    const left = width / 2 - contentW / 2;
    // Short landscape stages drop the history row and tighten every band.
    const compact = usable < 380;
    const gap = compact ? 5 : 8;

    const displayH = compact
      ? Math.max(30, Math.min(44, usable * 0.12))
      : Math.max(40, Math.min(72, usable * 0.13));
    const hintH = compact ? 16 : 22;
    const barH = compact ? 22 : 30;
    const dotsH = compact ? 10 : 16;
    const histH = compact ? 0 : 28;
    const fixed = displayH + hintH + barH + dotsH + histH + gap * 5;
    const keypadH = Math.min(compact ? 220 : 260, Math.max(88, usable - fixed - 12));
    const keyH = Math.max(compact ? 18 : 24, (keypadH - gap * 3) / 4);
    const keyW = (contentW - gap * 2) / 3;
    const totalH = fixed + keypadH;
    const top = Math.max(6, (usable - totalH) / 2);

    let y = top;
    const displayY = y + displayH / 2;
    y += displayH + gap;
    const hintY = y + hintH / 2;
    y += hintH + gap;
    const barY = y + barH / 2;
    y += barH + gap;
    const dotsY = y + dotsH / 2;
    y += dotsH + gap;
    const histY = y + histH / 2;
    y += histH + gap;
    const keypadTop = y;

    this.centerX = width / 2;
    this.barLeft = left + 4;
    this.barWidth = contentW - 8;
    this.barY = barY;
    this.dotsY = dotsY;
    this.histY = histY;
    this.historyVisible = histH > 0;

    this.displayText
      ?.setPosition(this.centerX, displayY)
      .setFontSize(Math.max(26, Math.min(58, displayH * 0.8)));
    this.hintText
      ?.setPosition(this.centerX, hintY)
      .setFontSize(compact ? 11 : 13)
      .setWordWrapWidth(contentW - 8);
    this.loText?.setPosition(this.barLeft + 8, barY);
    this.hiText?.setPosition(this.barLeft + this.barWidth - 8, barY);

    this.panel?.setPosition(this.centerX, top + totalH / 2).setSize(contentW + 20, totalH + 20);

    for (let index = 0; index < this.keys.length; index += 1) {
      const node = this.keys[index];
      if (!node) continue;
      const row = Math.floor(index / 3);
      const col = index % 3;
      node.bg
        .setPosition(left + col * (keyW + gap) + keyW / 2, keypadTop + row * (keyH + gap) + keyH / 2)
        .setSize(keyW, keyH);
      node.label.setFontSize(Math.max(11, Math.min(22, keyH * 0.42)));
    }

    this.render();
  }

  private render(): void {
    this.renderDisplay();
    this.renderBar();
    this.renderDots();
    this.renderHistory();
    this.renderKeys();
    this.updateHud();
  }

  private renderDisplay(): void {
    const shown = this.entry || (this.lastGuess === null ? "--" : String(this.lastGuess));
    this.displayText?.setText(shown).setColor(this.entry ? TEXT : TEXT_MUTED);
  }

  private renderBar(): void {
    const graphics = this.bar;
    if (!graphics) return;
    graphics.clear();
    const { min, max, range } = this.session.state;
    const span = Math.max(1, max - min);
    const x0 = this.barLeft + ((range[0] - min) / span) * this.barWidth;
    const rawW = ((range[1] - range[0] + 1) / span) * this.barWidth;
    const offset = Math.max(0, Math.min(this.barWidth - 6, x0 - this.barLeft));
    const fillW = Math.max(6, Math.min(this.barWidth - offset, rawW));

    graphics.fillStyle(KEY, 0.08);
    graphics.fillRoundedRect(this.barLeft, this.barY - 8, this.barWidth, 16, 8);
    graphics.fillStyle(ACCENT, 0.85);
    graphics.fillRoundedRect(this.barLeft + offset, this.barY - 8, fillW, 16, 8);

    this.loText
      ?.setText(String(range[0]))
      .setX(Math.min(this.barLeft + this.barWidth - 8, Math.max(this.barLeft + 8, x0 + 4)));
    this.hiText
      ?.setText(String(range[1]))
      .setX(Math.max(this.barLeft + 8, Math.min(this.barLeft + this.barWidth - 8, x0 + fillW - 4)));
  }

  private renderDots(): void {
    const attempts = Math.min(this.dots.length, this.session.state.attempts);
    const tries = this.session.state.tries;
    const spacing = 16;
    const startX = this.centerX - ((attempts - 1) * spacing) / 2;
    for (let index = 0; index < this.dots.length; index += 1) {
      const dot = this.dots[index];
      if (!dot) continue;
      const visible = index < attempts;
      dot.setVisible(visible);
      if (!visible) continue;
      const used = index < tries;
      dot.setPosition(startX + index * spacing, this.dotsY);
      dot.setFillStyle(used ? WARNING : KEY, used ? 1 : 0.12);
      dot.setStrokeStyle(1, used ? 0xb45309 : KEY, used ? 1 : 0.2);
    }
  }

  private renderHistory(): void {
    for (const node of this.historyNodes) {
      node.bg.destroy();
      node.label.destroy();
    }
    this.historyNodes.length = 0;
    if (!this.historyVisible) return;

    const history = this.session.state.history;
    if (history.length === 0) return;

    const chipH = 22;
    const chipW = Math.max(46, 30 + String(this.session.state.max).length * 7);
    const spacing = 6;
    const maxChips = Math.max(1, Math.floor((this.barWidth + spacing) / (chipW + spacing)));
    const shown = history.slice(-maxChips);
    const total = shown.length * (chipW + spacing) - spacing;
    let x = this.centerX - total / 2 + chipW / 2;

    for (const item of shown) {
      const symbol = item.hint === "higher" ? "\u25b2" : item.hint === "lower" ? "\u25bc" : "\u2713";
      const color = item.hint === "lower" ? DANGER : SUCCESS;
      const textColor = item.hint === "lower" ? TEXT_DANGER : TEXT_SUCCESS;
      const bg = this.add
        .rectangle(x, this.histY, chipW, chipH, KEY, 0.06)
        .setStrokeStyle(1, color, 0.5);
      const label = this.add
        .text(x, this.histY, `${item.n} ${symbol}`, {
          fontFamily: MONO_FONT,
          fontSize: "11px",
          fontStyle: "bold",
          color: textColor,
        })
        .setOrigin(0.5);
      this.historyNodes.push({ bg, label });
      x += chipW + spacing;
    }
  }

  private renderKeys(): void {
    for (const node of this.keys) {
      if (node.key === "ok") {
        const active = this.entry.length > 0;
        node.bg
          .setFillStyle(active ? ACCENT : 0x1e293b, 1)
          .setStrokeStyle(1, active ? ACCENT : EDGE, 1);
        node.label.setColor(active ? "#04121f" : TEXT_MUTED);
      } else {
        node.bg.setFillStyle(KEY, 0.08).setStrokeStyle(1, EDGE, 1);
        node.label.setColor(TEXT);
      }
    }
  }

  private updateHud(): void {
    const session = this.session;
    const level = session.levelIndex;
    this.shell.setChip("level", level > CAMPAIGN_LEVELS ? `${level}+` : `${level}/${CAMPAIGN_LEVELS}`);
    this.shell.setChip("tries", `${session.state.tries}/${session.state.attempts}`);
    this.shell.setChip("left", String(Math.max(0, session.state.attempts - session.state.tries)));
    this.shell.setChip("range", `${session.state.range[0]}-${session.state.range[1]}`);
    this.shell.setChip("secret", session.reveal ? String(session.state.secret) : "?");
    this.shell.setChip("best", session.bestTries === null ? "\u2014" : String(session.bestTries));
    this.shell.setChip(
      "status",
      this.pausedView ? "PAUSED" : session.over ? (session.win ? "WON" : "LOST") : "PLAY",
    );
  }

  private setHint(text: string, tone: Tone): void {
    const color =
      tone === "up" || tone === "ok"
        ? TEXT_SUCCESS
        : tone === "down"
          ? TEXT_DANGER
          : tone === "bad"
            ? TEXT_WARNING
            : TEXT_MUTED;
    this.hintText?.setText(text).setColor(color);
  }

  /* --------------------------------- input ---------------------------------- */

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    keyboard.on("keydown", (event: KeyboardEvent) => this.handleKey(event));
  }

  private handleKey(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    const key = event.key;
    const lower = key.length === 1 ? key.toLowerCase() : key;

    if (key === "?") {
      event.preventDefault();
      this.hintCheat();
      return;
    }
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
    if (lower === "t") {
      event.preventDefault();
      this.hintCheat();
      return;
    }
    if (lower === "r") {
      event.preventDefault();
      this.restartLevel();
      return;
    }
    if (key === "Enter") {
      event.preventDefault();
      if (this.shell.isDialogOpen("help")) {
        this.shell.hideDialog("help");
        return;
      }
      if (this.shell.isDialogOpen("cheats")) {
        this.shell.hideDialog("cheats");
        return;
      }
      if (this.shell.isDialogOpen()) return;
      if (this.session.over) {
        if (this.session.win) this.nextLevel();
        else this.restartLevel();
        return;
      }
      this.submit();
      return;
    }

    if (this.isFrozen()) return;
    if (/^[0-9]$/.test(key)) {
      event.preventDefault();
      this.appendDigit(key);
      return;
    }
    if (key === "Backspace" || key === "Delete") {
      event.preventDefault();
      this.backspace();
    }
  }

  private toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    if (this.shell.isDialogOpen("cheats")) this.shell.hideDialog("cheats");
    else if (this.shell.isDialogOpen()) return;
    this.hooks.onHelp();
  }

  private toggleCheats(): void {
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    if (this.shell.isDialogOpen("help")) this.shell.hideDialog("help");
    else if (this.shell.isDialogOpen()) return;
    this.hooks.onCheats();
  }

  private closeDialogs(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
  }

  private pressKey(key: string): void {
    if (this.isFrozen()) return;
    if (key === "ok") {
      this.submit();
      return;
    }
    if (key === "del") {
      this.backspace();
      return;
    }
    this.appendDigit(key);
  }

  private appendDigit(digit: string): void {
    const limit = Math.max(3, String(this.session.state.max).length);
    if (this.entry.length >= limit) return;
    this.entry += digit;
    this.renderDisplay();
    this.renderKeys();
  }

  private backspace(): void {
    if (this.isFrozen()) return;
    if (this.entry.length === 0) return;
    this.entry = this.entry.slice(0, -1);
    this.renderDisplay();
    this.renderKeys();
  }

  private submit(): void {
    if (this.isFrozen() || !this.entry) return;
    const n = Number.parseInt(this.entry, 10);
    const ev = this.session.submit(n);
    if (ev === "bad") {
      this.setHint(`Pick a whole number from ${this.session.state.min} to ${this.session.state.max}`, "bad");
      this.cameras.main.shake(140, 0.004);
      return;
    }

    this.entry = "";
    this.lastGuess = n;
    this.render();
    if (ev === "correct") {
      this.setHint(`\u2713 ${n} is the secret number!`, "ok");
      return;
    }
    if (ev === "out") {
      const last = this.session.state.history[this.session.state.history.length - 1];
      if (last && last.hint !== "correct") {
        this.setHint(
          `${last.hint === "higher" ? "\u25b2" : "\u25bc"} The secret is ${last.hint} than ${n}`,
          last.hint === "higher" ? "up" : "down",
        );
      } else {
        this.setHint(`Out of tries - the secret was ${this.session.state.secret}`, "bad");
      }
      return;
    }
    this.setHint(
      `${ev === "higher" ? "\u25b2" : "\u25bc"} The secret is ${ev} than ${n}`,
      ev === "higher" ? "up" : "down",
    );
  }

  /* --------------------------------- result --------------------------------- */

  private handleResult(result: HuntResult): void {
    this.updateHud();
    this.time.delayedCall(450, () => {
      if (!this.session.over || this.session.levelIndex !== result.level) return;
      const milestone = result.win && result.level === CAMPAIGN_LEVELS;
      const title = result.win ? (milestone ? "Level 100 complete!" : "You got it!") : "Out of tries";
      const detail = result.win
        ? `Found ${result.secret} in ${result.tries} ${result.tries === 1 ? "try" : "tries"}.${result.best ? " New best!" : ""}`
        : `The secret number was ${result.secret}. A first guess near the middle narrows fastest.`;
      const actions: DialogAction[] = result.win
        ? [
            { label: "View board" },
            { label: "Replay", onClick: () => this.restartLevel() },
            {
              label: milestone ? "Start Endless" : "Next level",
              variant: "primary",
              onClick: () => this.nextLevel(),
            },
          ]
        : [
            { label: "View board" },
            { label: "Retry level", variant: "primary", onClick: () => this.restartLevel() },
          ];
      this.shell.showDialog("result", { title, body: detail, actions });
    });
  }

  private buildKeypad(): void {
    for (const [key, label] of KEYPAD) {
      const bg = this.add
        .rectangle(0, 0, 10, 10, KEY, 0.08)
        .setStrokeStyle(1, EDGE)
        .setInteractive({ useHandCursor: true });
      const text = this.add
        .text(0, 0, label, { fontFamily: UI_FONT, fontSize: "18px", fontStyle: "bold", color: TEXT })
        .setOrigin(0.5);
      bg.on("pointerdown", () => this.pressKey(key));
      this.keys.push({ bg, label: text, key });
    }
  }
}

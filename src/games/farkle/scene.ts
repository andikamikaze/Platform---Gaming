/*
 * Phaser view for Farkle. Rules, scoring and the turn engine live in
 * logic.ts; campaign progress in session.ts. This file draws the dice table
 * and turns pointer, keyboard and touch-pad input into game actions.
 */
import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  formatNumber,
  selectionScore,
  type CheatKind,
  type FarkleState,
  type FarkleTimer,
} from "./logic";
import { FarkleSession, type FarkleLevelResult } from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const PANEL = tokenColor("color-surface", "dark") ?? 0x171b23;
const EDGE = tokenColor("color-border", "dark") ?? 0x2b3340;
const ACCENT = tokenColor("color-primary", "dark") ?? 0x7aa7ff;
const SUCCESS = tokenColor("color-success", "dark") ?? 0x3ecf8e;
const DANGER = tokenColor("color-danger", "dark") ?? 0xf87171;
const WARNING = tokenColor("color-warning", "dark") ?? 0xf0b357;
const TEXT = tokenValue("color-text", "dark") || "#e8ecf3";
const MUTED = tokenValue("color-text-muted", "dark") || "#9aa4b5";

const DIE_FACE = 0xf8fafc;
const DIE_EDGE = 0xcbd5e1;
const DIE_PIP = 0x0f172a;
const DIE_SELECTED = 0xe0e7ff;
const DIE_HINT = 0xfef3c7;
const DIE_DEAD = 0x3f1212;

const RESULT_DELAY = 460;
const FONT = "ui-monospace, SFMono-Regular, Menlo, monospace";

/* pip layout on a 60x60 die face (legacy PIP) */
const PIPS: Readonly<Record<number, readonly (readonly [number, number])[]>> = {
  0: [],
  1: [[30, 30]],
  2: [
    [20, 20],
    [40, 40],
  ],
  3: [
    [20, 20],
    [30, 30],
    [40, 40],
  ],
  4: [
    [20, 20],
    [40, 20],
    [20, 40],
    [40, 40],
  ],
  5: [
    [20, 20],
    [40, 20],
    [30, 30],
    [20, 40],
    [40, 40],
  ],
  6: [
    [20, 20],
    [40, 20],
    [20, 30],
    [40, 30],
    [20, 40],
    [40, 40],
  ],
};

interface Metrics {
  width: number;
  height: number;
  unit: number;
  margin: number;
  scoreTop: number;
  scoreH: number;
  trayTop: number;
  trayBottom: number;
  controlsTop: number;
  controlsH: number;
}

interface TrayRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface DiceLayout {
  size: number;
  gap: number;
  perRow: number;
  rows: number;
  centerX: number;
  centerY: number;
}

interface ButtonOptions {
  enabled?: boolean;
  variant?: "primary" | "accent" | "ghost";
}

export interface FarkleSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class FarkleScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: FarkleSceneHooks;
  readonly session: FarkleSession;

  private boardLayer: Phaser.GameObjects.Container | null = null;
  private diceLayer: Phaser.GameObjects.Container | null = null;
  private controlsLayer: Phaser.GameObjects.Container | null = null;

  private ready = false;
  private hintKeep: number[] = [];
  private hintMessage = "";
  private hintRollSeq = -1;

  private readonly timers = new Set<Phaser.Time.TimerEvent>();
  private resultTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, hooks: FarkleSceneHooks) {
    super("farkle");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new FarkleSession(
      {
        onHud: () => this.refresh(),
        onLevelEnd: (result) => this.handleLevelEnd(result),
        isFrozen: () => this.isFrozen(),
      },
      { later: (ms, fn) => this.later(ms, fn) },
    );
  }

  /* -------------------------------- lifecycle ----------------------------- */

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.boardLayer = this.add.container(0, 0).setDepth(1);
    this.diceLayer = this.add.container(0, 0).setDepth(2);
    this.controlsLayer = this.add.container(0, 0).setDepth(3);

    this.bindInput();
    this.scale.on("resize", this.refresh, this);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.refresh, this);
      this.cancelResult();
      for (const timer of this.timers) timer.remove(false);
      this.timers.clear();
      this.session.dispose();
      this.input.keyboard?.removeAllListeners();
    });

    this.ready = true;
    this.session.begin();
  }

  update(): void {
    const roll = this.shell.consumePress(0, "roll");
    const bank = this.shell.consumePress(0, "bank");
    const hint = this.shell.consumePress(0, "hint");
    if (this.isFrozen()) return;
    if (roll) this.act(() => this.session.roll());
    if (bank) this.act(() => this.session.bank());
    if (hint) this.act(() => this.showHint());
  }

  /* ------------------------------- public API ----------------------------- */

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.closeDialogs();
    this.cancelResult();
    this.clearHint();
    this.session.restart();
  }

  nextLevel(): void {
    this.closeDialogs();
    this.cancelResult();
    this.clearHint();
    this.session.next();
  }

  private closeDialogs(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
  }

  /** Cheat bridge for the shell cheats dialog (works while the dialog is open). */
  cheat(kind: CheatKind): void {
    this.clearHint();
    this.session.cheat(kind);
  }

  /* -------------------------------- helpers ------------------------------- */

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen();
  }

  private act(fn: () => void): void {
    if (this.isFrozen()) return;
    this.clearHint();
    fn();
  }

  private later(ms: number, fn: () => void): FarkleTimer {
    const timer = this.time.delayedCall(ms, () => {
      this.timers.delete(timer);
      fn();
    });
    this.timers.add(timer);
    return {
      cancel: () => {
        this.timers.delete(timer);
        timer.remove(false);
      },
    };
  }

  private cancelResult(): void {
    this.resultTimer?.remove(false);
    this.resultTimer = null;
  }

  private refresh(): void {
    if (!this.ready) return;
    const state = this.session.state;
    if (this.hintRollSeq >= 0 && state && state.rollSeq !== this.hintRollSeq) this.clearHint();
    this.render();
    this.updateHud();
  }

  private clearHint(): void {
    this.hintKeep = [];
    this.hintMessage = "";
    this.hintRollSeq = -1;
  }

  private showHint(): void {
    const hint = this.session.hint();
    if (!hint) return;
    this.hintKeep = hint.keep;
    this.hintMessage = hint.message;
    this.hintRollSeq = this.session.state?.rollSeq ?? -1;
    this.render();
  }

  /* --------------------------------- input -------------------------------- */

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    keyboard?.on("keydown-SPACE", (event: KeyboardEvent) => {
      event.preventDefault();
      this.act(() => this.session.roll());
    });
    keyboard?.on("keydown-ENTER", (event: KeyboardEvent) => {
      event.preventDefault();
      this.act(() => this.session.roll());
    });
    keyboard?.on("keydown-B", () => this.act(() => this.session.bank()));
    keyboard?.on("keydown-I", () => this.act(() => this.showHint()));
    keyboard?.on("keydown-R", () => this.restartLevel());
    keyboard?.on("keydown-N", () => this.nextLevel());
    keyboard?.on("keydown-H", () => this.toggleHelp());
    keyboard?.on("keydown-C", () => this.toggleCheats());
    keyboard?.on("keydown", (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
      const match = /^Digit([1-6])$/.exec(event.code);
      if (match) {
        const digit = Number(match[1]);
        this.act(() => this.session.toggle(digit - 1));
      }
    });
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

  /* -------------------------------- layout -------------------------------- */

  private metrics(): Metrics {
    const width = this.scale.width;
    const height = this.scale.height;
    const unit = Math.max(0.72, Math.min(1.15, Math.min(width / 760, height / 560)));
    const margin = 12;
    const scoreTop = 10;
    const scoreH = Math.round(68 * unit);
    const controlsH = Math.round(62 * unit);
    const controlsTop = height - controlsH - 8;
    return {
      width,
      height,
      unit,
      margin,
      scoreTop,
      scoreH,
      trayTop: scoreTop + scoreH + 8,
      trayBottom: controlsTop - 8,
      controlsTop,
      controlsH,
    };
  }

  private trayRect(m: Metrics): TrayRect {
    return {
      x: m.margin,
      y: m.trayTop,
      width: m.width - m.margin * 2,
      height: Math.max(90, m.trayBottom - m.trayTop),
    };
  }

  private diceLayout(m: Metrics): DiceLayout {
    const tray = this.trayRect(m);
    const gap = Math.round(10 * m.unit);
    const available = Math.max(120, tray.width - 28 * m.unit);
    let perRow = 6;
    let size = Math.floor((available - gap * 5) / 6);
    if (size < 40 * m.unit) {
      perRow = 3;
      size = Math.floor((available - gap * 2) / 3);
    }
    size = Math.max(30, Math.min(size, 82));
    const rows = Math.ceil(6 / perRow);
    return {
      size,
      gap,
      perRow,
      rows,
      centerX: tray.x + tray.width / 2,
      centerY: tray.y + tray.height * 0.4,
    };
  }

  /* -------------------------------- render -------------------------------- */

  private render(): void {
    for (const layer of [this.boardLayer, this.diceLayer, this.controlsLayer]) layer?.removeAll(true);
    const state = this.session.state;
    const m = this.metrics();
    this.renderScoreboard(state, m);
    this.renderTray(state, m);
    this.renderDice(state, m);
    this.renderControls(state, m);
  }

  private label(
    layer: Phaser.GameObjects.Container,
    x: number,
    y: number,
    value: string,
    size: number,
    color: string | number,
    originX = 0,
    originY = 0,
  ): Phaser.GameObjects.Text {
    const css = typeof color === "number" ? `#${color.toString(16).padStart(6, "0")}` : color;
    const text = this.add
      .text(x, y, value, {
        fontFamily: FONT,
        fontSize: `${Math.max(8, Math.round(size))}px`,
        color: css,
      })
      .setOrigin(originX, originY);
    layer.add(text);
    return text;
  }

  private renderScoreboard(state: FarkleState | null, m: Metrics): void {
    const layer = this.boardLayer;
    if (!layer) return;
    const gap = 8;
    const panelW = (m.width - m.margin * 2 - gap) / 2;
    const target = state?.level.target ?? 0;

    for (let seat = 0; seat < 2; seat += 1) {
      const x = m.margin + seat * (panelW + gap);
      const y = m.scoreTop;
      const total = state ? (state.totals[seat] ?? 0) : 0;
      const active = Boolean(state && state.phase !== "over" && state.turn === seat);
      const reached = target > 0 && total >= target;
      const streak = state ? (state.streak[seat] ?? 0) : 0;
      const lucky = Boolean(state && state.lucky[seat]);

      const graphics = this.add.graphics();
      layer.add(graphics);
      graphics.fillStyle(PANEL, 0.95);
      graphics.fillRoundedRect(x, y, panelW, m.scoreH, 9);
      graphics.lineStyle(active ? 2 : 1, active ? ACCENT : EDGE, 1);
      graphics.strokeRoundedRect(x, y, panelW, m.scoreH, 9);

      const barX = x + 12 * m.unit;
      const barW = panelW - 24 * m.unit;
      const barY = y + m.scoreH - 11 * m.unit;
      graphics.fillStyle(EDGE, 0.6);
      graphics.fillRoundedRect(barX, barY, barW, 5 * m.unit, 2.5);
      const ratio = target > 0 ? Math.min(1, total / target) : 0;
      if (ratio > 0) {
        graphics.fillStyle(seat === this.session.onlineSeat ? SUCCESS : WARNING, 1);
        graphics.fillRoundedRect(barX, barY, Math.max(3, barW * ratio), 5 * m.unit, 2.5);
      }

      this.label(
        layer,
        x + 12 * m.unit,
        y + 8 * m.unit,
        seat === this.session.onlineSeat
          ? "YOU"
          : this.session.onlineMode
            ? (this.session.online?.names[seat] ?? "RIVAL").toUpperCase()
            : "RIVAL",
        11 * m.unit,
        active ? ACCENT : MUTED,
      );
      this.label(layer, x + panelW - 12 * m.unit, y + 5 * m.unit, formatNumber(total), 18 * m.unit, TEXT, 1, 0);

      const badges: string[] = [];
      if (streak > 0) badges.push(`F\u00d7${streak}`);
      if (lucky) badges.push("LUCKY");
      if (badges.length > 0) {
        this.label(layer, x + 12 * m.unit, y + m.scoreH - 28 * m.unit, badges.join(" \u00b7 "), 9 * m.unit, WARNING);
      }
      this.label(
        layer,
        x + panelW - 12 * m.unit,
        y + m.scoreH - 28 * m.unit,
        reached ? "TARGET" : `/${formatNumber(target)}`,
        9 * m.unit,
        reached ? SUCCESS : MUTED,
        1,
        0,
      );
    }
  }

  private renderTray(state: FarkleState | null, m: Metrics): void {
    const layer = this.boardLayer;
    if (!layer) return;
    const tray = this.trayRect(m);
    const graphics = this.add.graphics();
    layer.add(graphics);
    graphics.fillStyle(PANEL, 0.78);
    graphics.fillRoundedRect(tray.x, tray.y, tray.width, tray.height, 14);
    graphics.lineStyle(1.2, EDGE, 0.95);
    graphics.strokeRoundedRect(tray.x, tray.y, tray.width, tray.height, 14);
    graphics.lineStyle(1, ACCENT, 0.1);
    graphics.strokeRoundedRect(tray.x + 6, tray.y + 6, tray.width - 12, tray.height - 12, 10);

    if (state) {
      this.label(layer, tray.x + 14 * m.unit, tray.y + 8 * m.unit, `LEVEL ${state.level.num} \u00b7 ${state.level.name}`, 10 * m.unit, MUTED);
      const left = this.session.turnsLeft();
      this.label(
        layer,
        tray.x + tray.width - 14 * m.unit,
        tray.y + 8 * m.unit,
        left === null ? "TURNS \u221e" : `TURNS ${left}`,
        10 * m.unit,
        left !== null && left <= 6 ? WARNING : MUTED,
        1,
        0,
      );
    }

    const bottom = tray.y + tray.height - 9 * m.unit;
    const legend = this.label(
      layer,
      tray.x + tray.width / 2,
      bottom,
      "1s 100 \u00b7 5s 50 \u00b7 three of a kind \u00d7100 (1s 1,000) \u00b7 4/5/6-kind \u00d72/\u00d74/\u00d78 \u00b7 straight 1,500 \u00b7 3 pairs 1,500 \u00b7 2 triplets 2,500",
      8.5 * m.unit,
      MUTED,
      0.5,
      1,
    );
    legend.setWordWrapWidth(tray.width - 28, true);
    legend.setAlign("center");

    const potY = bottom - 20 * m.unit;
    const selPts = state ? selectionScore(state.dice, state.sel) : 0;
    const pot = state ? state.turnPts + selPts : 0;
    this.label(
      layer,
      tray.x + tray.width / 2,
      potY,
      `TURN POT ${formatNumber(pot)}${selPts > 0 ? ` \u00b7 SELECTED +${formatNumber(selPts)}` : ""}`,
      10 * m.unit,
      selPts > 0 ? ACCENT : TEXT,
      0.5,
      1,
    );

    const noteY = potY - 16 * m.unit;
    const note = this.label(layer, tray.x + tray.width / 2, noteY, state?.note ?? "", 10.5 * m.unit, TEXT, 0.5, 1);
    note.setWordWrapWidth(tray.width - 28, true);
    note.setAlign("center");

    if (this.hintMessage) {
      const hint = this.label(
        layer,
        tray.x + tray.width / 2,
        noteY - 15 * m.unit,
        this.hintMessage,
        9.5 * m.unit,
        WARNING,
        0.5,
        1,
      );
      hint.setWordWrapWidth(tray.width - 28, true);
      hint.setAlign("center");
    }
  }

  private renderDice(state: FarkleState | null, m: Metrics): void {
    const layer = this.diceLayer;
    if (!layer) return;
    const layout = this.diceLayout(m);
    const half = layout.size / 2;
    const radius = Math.max(6, layout.size * 0.16);
    const scale = layout.size / 60;

    for (let index = 0; index < 6; index += 1) {
      const face = state && index < state.dice.length ? (state.dice[index] ?? 0) : 0;
      const ghost = !state || index >= state.dice.length;
      const selected = Boolean(state && !ghost && state.sel.includes(index));
      const dead = Boolean(state && !ghost && state.phase === "farkle");
      const spent = Boolean(state && !ghost && state.phase === "banked");
      const hinted = !ghost && this.hintKeep.includes(index);

      const row = Math.floor(index / layout.perRow);
      const col = index % layout.perRow;
      const inRow = Math.min(layout.perRow, 6 - row * layout.perRow);
      const rowWidth = inRow * layout.size + (inRow - 1) * layout.gap;
      const x = layout.centerX - rowWidth / 2 + col * (layout.size + layout.gap) + half;
      const y =
        layout.centerY +
        (row - (layout.rows - 1) / 2) * (layout.size + layout.gap) +
        (selected ? -6 * m.unit : 0);

      const die = this.add.container(x, y);
      layer.add(die);
      if (spent) die.setAlpha(0.55);

      const graphics = this.add.graphics();
      die.add(graphics);

      if (ghost) {
        graphics.lineStyle(2, EDGE, 0.55);
        graphics.strokeRoundedRect(-half, -half, layout.size, layout.size, radius);
      } else {
        graphics.fillStyle(0x000000, 0.22);
        graphics.fillRoundedRect(-half + 2, -half + 4, layout.size, layout.size, radius);

        const fill = dead ? DIE_DEAD : selected ? DIE_SELECTED : hinted ? DIE_HINT : DIE_FACE;
        const edge = dead ? DANGER : selected ? ACCENT : hinted ? WARNING : DIE_EDGE;
        const pip = dead ? DANGER : selected ? ACCENT : hinted ? 0x92400e : DIE_PIP;
        graphics.fillStyle(fill, 1);
        graphics.fillRoundedRect(-half, -half, layout.size, layout.size, radius);
        graphics.lineStyle(selected || hinted || dead ? 3 : 2, edge, 1);
        graphics.strokeRoundedRect(-half, -half, layout.size, layout.size, radius);

        graphics.fillStyle(pip, 1);
        for (const point of PIPS[face] ?? []) {
          graphics.fillCircle((point[0] - 30) * scale, (point[1] - 30) * scale, Math.max(2.2, 5 * scale));
        }
      }

      if (!ghost && state && state.phase === "select" && state.turn === this.session.onlineSeat) {
        const zone = this.add
          .zone(x, y, layout.size, layout.size)
          .setOrigin(0.5)
          .setInteractive({ useHandCursor: true });
        zone.on("pointerdown", () => this.act(() => this.session.toggle(index)));
        layer.add(zone);
      }
    }
  }

  private renderControls(state: FarkleState | null, m: Metrics): void {
    const layer = this.controlsLayer;
    if (!layer) return;
    const myTurn = Boolean(state && state.phase !== "over" && state.turn === this.session.onlineSeat);
    const phase = state?.phase ?? "over";
    const selected = state?.sel.length ?? 0;
    const selPts = state ? selectionScore(state.dice, state.sel) : 0;
    const canRoll = myTurn && (phase === "roll" || (phase === "select" && selected > 0));
    const canBank = myTurn && phase === "select" && selected > 0;
    const canHint = myTurn && (phase === "roll" || phase === "select");

    const gap = 8;
    const width = (m.width - m.margin * 2 - gap * 2) / 3;
    const height = m.controlsH - 6;
    const y = m.controlsTop;

    const remaining = state ? state.dice.length - state.sel.length : 6;
    const rollLabel =
      phase === "select" ? (remaining === 0 ? "Hot dice \u00b7 Roll 6" : `Roll ${remaining}`) : "Roll 6 dice";
    const bankLabel = selPts > 0 ? `Bank ${formatNumber((state?.turnPts ?? 0) + selPts)}` : "Bank";

    this.button(layer, m.margin, y, width, height, `${rollLabel} (Space)`, () => this.act(() => this.session.roll()), {
      enabled: canRoll,
      variant: "primary",
    });
    this.button(layer, m.margin + width + gap, y, width, height, `${bankLabel} (B)`, () => this.act(() => this.session.bank()), {
      enabled: canBank,
      variant: "accent",
    });
    this.button(layer, m.margin + (width + gap) * 2, y, width, height, "Hint (I)", () => this.act(() => this.showHint()), {
      enabled: canHint,
      variant: "ghost",
    });
  }

  private button(
    layer: Phaser.GameObjects.Container,
    x: number,
    y: number,
    width: number,
    height: number,
    label: string,
    onClick: () => void,
    options: ButtonOptions = {},
  ): void {
    const enabled = options.enabled ?? true;
    const variant = options.variant ?? "ghost";
    const fill = variant === "primary" ? ACCENT : variant === "accent" ? 0x1e3a8a : PANEL;
    const edge = variant === "ghost" ? EDGE : ACCENT;
    const graphics = this.add.graphics();
    layer.add(graphics);
    graphics.fillStyle(fill, enabled ? 0.95 : 0.35);
    graphics.fillRoundedRect(x, y, width, height, 8);
    graphics.lineStyle(1.3, edge, enabled ? 1 : 0.35);
    graphics.strokeRoundedRect(x, y, width, height, 8);
    this.label(layer, x + width / 2, y + height / 2, label, Math.max(8, height * 0.3), enabled ? "#ffffff" : MUTED, 0.5, 0.5);
    if (enabled) {
      const zone = this.add.zone(x, y, width, height).setOrigin(0).setInteractive({ useHandCursor: true });
      zone.on("pointerdown", onClick);
      layer.add(zone);
    }
  }

  /* ---------------------------------- HUD --------------------------------- */

  private updateHud(): void {
    const state = this.session.state;
    const seat = this.session.onlineSeat;
    const rival = seat === 0 ? 1 : 0;
    this.shell.setChip("level", this.session.onlineMode ? "Online" : this.session.levelLabel);
    this.shell.setChip("target", formatNumber(state?.level.target ?? 0));
    const left = this.session.turnsLeft();
    this.shell.setChip("turns", left === null ? "\u221e" : String(left));
    this.shell.setChip("score", formatNumber(state?.totals[seat] ?? 0));
    this.shell.setChip("rival", formatNumber(state?.totals[rival] ?? 0));
    this.shell.setChip("pot", formatNumber((state?.turnPts ?? 0) + (state ? selectionScore(state.dice, state.sel) : 0)));
    const best = this.session.bestForLevel;
    this.shell.setChip(
      "best",
      this.session.onlineMode ? `Room ${this.session.online?.code ?? ""}` : best > 0 ? formatNumber(best) : "\u2014",
    );
    this.shell.setActiveSeat(seat);
  }

  /* --------------------------------- result -------------------------------- */

  private handleLevelEnd(result: FarkleLevelResult): void {
    this.cancelResult();
    this.resultTimer = this.time.delayedCall(RESULT_DELAY, () => {
      this.resultTimer = null;
      this.showResult(result);
    });
  }

  private showResult(result: FarkleLevelResult): void {
    if (this.session.onlineMode) {
      this.shell.showDialog("result", {
        title: result.cleared ? "You win!" : result.winner === -1 ? "Draw" : "You lose",
        body: `Room ${this.session.online?.code ?? ""}. ${result.playerScore} - ${result.rivalScore}.`,
        actions: [
          { label: "Rematch", variant: "primary", onClick: () => this.restartLevel() },
          { label: "Close" },
        ],
      });
      return;
    }
    const target = this.session.state?.level.target ?? 0;
    const title = result.cleared
      ? result.newBest
        ? "Level cleared - new best!"
        : "Level cleared!"
      : result.winner === -1
        ? "Draw"
        : "Rival wins";
    const parts = [
      `You ${formatNumber(result.playerScore)} - Rival ${formatNumber(result.rivalScore)} (target ${formatNumber(target)}).`,
      result.cleared ? `Best for this level: ${formatNumber(result.best)}.` : "Try this level again.",
    ];
    if (result.cheated) parts.push("Cheats were used.");
    const actions: DialogAction[] = result.cleared
      ? [
          { label: "Replay", onClick: () => this.restartLevel() },
          { label: "Next level", variant: "primary", onClick: () => this.nextLevel() },
        ]
      : [{ label: "Retry level", variant: "primary", onClick: () => this.restartLevel() }];
    this.shell.showDialog("result", { title, body: parts.join(" "), actions });
  }
}

/*
 * Phaser view for Slot Machine. Rules, paytable and the duel state machine
 * live in logic.ts; campaign/progress in levels.ts/session.ts. This file draws
 * the cabinet, reels, seats and controls, animates the reels and turns
 * pointer, keyboard and touch-pad input into duel actions.
 */
import Phaser from "phaser";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  BET_VALUES,
  REEL_DUR,
  TURBO_DUR,
  comboMult,
  weightedSym,
  type SlotCheatOp,
  type SlotRoundState,
  type SlotSpinRecord,
  type SpinSyms,
  type SymbolId,
} from "./logic";
import { THEMES, type SlotTheme } from "./levels";
import { SlotMachineSession, type SlotLevelResult } from "./session";

const FALLBACK_SYMBOLS: SpinSyms = ["lemon", "bell", "diamond"];

function fallbackReels(): SpinSyms {
  return [FALLBACK_SYMBOLS[0], FALLBACK_SYMBOLS[1], FALLBACK_SYMBOLS[2]];
}

export interface SlotSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

interface Metrics {
  width: number;
  height: number;
  unit: number;
  margin: number;
  seatTop: number;
  seatHeight: number;
  machineTop: number;
  machineBottom: number;
  reelSize: number;
  controlsTop: number;
}

interface ButtonOptions {
  enabled?: boolean;
  variant?: "primary" | "ghost" | "soft";
  size?: number;
}

function toColor(value: string): number {
  return Phaser.Display.Color.HexStringToColor(value).color;
}

export class SlotMachineScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: SlotSceneHooks;
  private readonly session: SlotMachineSession;

  private chromeLayer: Phaser.GameObjects.Container | null = null;
  private machineLayer: Phaser.GameObjects.Container | null = null;
  private symbolLayer: Phaser.GameObjects.Container | null = null;
  private overlayLayer: Phaser.GameObjects.Container | null = null;

  private reelSymbols: Array<Phaser.GameObjects.Container | null> = [null, null, null];
  private reels: SpinSyms = fallbackReels();
  private metricsCache: Metrics | null = null;
  private theme: SlotTheme = THEMES[0];

  private ready = false;
  private spinning = false;
  private pendingSpin = false;
  private tossActive = false;
  private turbo = false;
  private reducedMotion = false;
  private themeOverride: number | null = null;
  private seenRound = 0;
  private toastText = "";
  private pendingResult: SlotLevelResult | null = null;

  private animTimers: Phaser.Time.TimerEvent[] = [];
  private tossTimer: Phaser.Time.TimerEvent | null = null;
  private botTimer: Phaser.Time.TimerEvent | null = null;
  private toastTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, hooks: SlotSceneHooks) {
    super("slot-machine");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new SlotMachineSession({
      onHud: () => this.refresh(),
      onLevelEnd: (result) => this.handleLevelEnd(result),
    });
    this.reducedMotion = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
  }

  /* -------------------------------- lifecycle ----------------------------- */

  create(): void {
    this.cameras.main.setBackgroundColor(0x0b1120);
    this.machineLayer = this.add.container(0, 0).setDepth(1);
    this.chromeLayer = this.add.container(0, 0).setDepth(2);
    this.symbolLayer = this.add.container(0, 0).setDepth(3);
    this.overlayLayer = this.add.container(0, 0).setDepth(6);

    this.bindInput();
    this.scale.on("resize", this.refresh, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.refresh, this);
      this.cancelAnim();
      this.cancelBot();
      this.tossTimer?.remove(false);
      this.tossTimer = null;
      this.toastTimer?.remove(false);
      this.toastTimer = null;
      this.input.keyboard?.removeAllListeners();
    });

    this.ready = true;
    this.session.begin();
  }

  update(): void {
    if (!this.ready) return;
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (this.shell.consumePress(0, "spin")) this.doSpin();
    if (this.shell.consumePress(0, "bet-down")) this.session.betStep(-1);
    if (this.shell.consumePress(0, "bet-up")) this.session.betStep(1);
    if (this.shell.consumePress(0, "max")) this.session.betMax();
    if (this.shell.consumePress(0, "turbo")) this.toggleTurbo();
    if (this.shell.consumePress(0, "hint")) this.showHint();
    if (!this.spinning && !this.tossActive) this.maybeScheduleBot();
  }

  /* ------------------------------- public API ----------------------------- */

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.cancelBot();
    this.cancelAnim();
    this.pendingSpin = false;
    this.pendingResult = null;
    this.session.restart();
    this.refresh();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.cancelBot();
    this.cancelAnim();
    this.pendingSpin = false;
    this.pendingResult = null;
    this.session.next();
    this.refresh();
  }

  startAt(index: number): void {
    this.shell.hideDialog("result");
    this.cancelBot();
    this.cancelAnim();
    this.pendingSpin = false;
    this.pendingResult = null;
    this.session.startAt(index);
    this.refresh();
  }

  /* ------------------------------- cheat bridge ---------------------------- */

  get cheats() {
    return this.session.cheats;
  }

  applyCheat(op: SlotCheatOp, sym?: SymbolId): void {
    this.session.cheat(op, sym);
    this.refresh();
  }

  /* -------------------------------- helpers ------------------------------- */

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen();
  }

  private refresh(): void {
    if (!this.ready) return;
    this.updateHud();
    if (this.spinning) return;
    this.render();
  }

  private updateHud(): void {
    const state = this.session.state;
    const mine = state?.seats[this.session.mySeat];
    this.shell.setChip("level", this.session.levelChip);
    this.shell.setChip("target", state ? String(state.level.target) : "-");
    this.shell.setChip("spins", state ? String(state.level.spins) : "-");
    this.shell.setChip("rate", state ? `${state.level.rate}%` : "-");
    this.shell.setChip("credit", mine ? String(mine.credits) : "-");
    this.shell.setChip(
      "turn",
      !state ? "-" : state.phase === "over" ? "Over" : state.turn === this.session.mySeat ? "You" : "Bot",
    );
    this.shell.setChip("best", this.session.bestLevel > 0 ? String(this.session.bestLevel) : "\u2014");
  }

  private toast(message: string): void {
    if (this.spinning) return;
    this.toastText = message;
    this.toastTimer?.remove(false);
    this.toastTimer = this.time.delayedCall(1900, () => {
      this.toastTimer = null;
      this.toastText = "";
      this.refresh();
    });
    this.refresh();
  }

  /* --------------------------------- input -------------------------------- */

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    keyboard.on("keydown-SPACE", (event: KeyboardEvent) => {
      if (this.isFrozen()) return;
      event.preventDefault();
      this.doSpin();
    });
    keyboard.on("keydown-ENTER", () => {
      if (this.isFrozen()) return;
      const state = this.session.state;
      if (state?.phase === "over") this.nextLevel();
      else this.doSpin();
    });
    keyboard.on("keydown-UP", () => {
      if (!this.isFrozen()) this.session.betStep(1);
    });
    keyboard.on("keydown-DOWN", () => {
      if (!this.isFrozen()) this.session.betStep(-1);
    });
    keyboard.on("keydown-ONE", () => {
      if (!this.isFrozen()) this.session.placeBet(BET_VALUES[0]);
    });
    keyboard.on("keydown-TWO", () => {
      if (!this.isFrozen()) this.session.placeBet(BET_VALUES[1]);
    });
    keyboard.on("keydown-THREE", () => {
      if (!this.isFrozen()) this.session.placeBet(BET_VALUES[2]);
    });
    keyboard.on("keydown-M", () => {
      if (!this.isFrozen()) this.session.betMax();
    });
    keyboard.on("keydown-T", () => {
      if (!this.isFrozen()) this.toggleTurbo();
    });
    keyboard.on("keydown-V", () => {
      if (!this.isFrozen()) this.cycleTheme();
    });
    keyboard.on("keydown-I", () => {
      if (!this.isFrozen()) this.showHint();
    });
    keyboard.on("keydown-H", () => this.toggleHelp());
    keyboard.on("keydown-C", () => this.toggleCheats());
    keyboard.on("keydown-R", () => {
      if (!this.isFrozen()) this.restartLevel();
    });
    keyboard.on("keydown-N", () => {
      if (!this.isFrozen()) this.nextLevel();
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

  /* ------------------------------- game flow ------------------------------- */

  private doSpin(): void {
    if (this.isFrozen() || this.spinning || this.tossActive) return;
    if (!this.session.canSpin) return;
    this.pendingSpin = true;
    const record = this.session.spin();
    if (record) this.startSpinAnim(record);
    else {
      this.pendingSpin = false;
      this.refresh();
    }
  }

  private toggleTurbo(): void {
    this.turbo = !this.turbo;
    this.toast(this.turbo ? "Turbo on" : "Turbo off");
  }

  private cycleTheme(): void {
    const state = this.session.state;
    const current = this.themeOverride ?? state?.level.themeIndex ?? 0;
    this.themeOverride = (current + 1) % THEMES.length;
    const theme = THEMES[this.themeOverride] ?? THEMES[0];
    this.toast(`Theme: ${theme.name}`);
  }

  private showHint(): void {
    this.toast(this.session.hint());
  }

  private maybeScheduleBot(): void {
    if (!this.ready || this.botTimer) return;
    const state = this.session.state;
    if (!state || state.phase !== "playing") return;
    if (state.turn !== this.session.botSeat) return;
    if (this.spinning || this.tossActive) return;
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.botTimer = this.time.delayedCall(850, () => {
      this.botTimer = null;
      if (!this.ready) return;
      if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
      const current = this.session.state;
      if (!current || current.phase !== "playing" || current.turn !== this.session.botSeat) return;
      this.pendingSpin = true;
      const record = this.session.botTurn();
      if (record) this.startSpinAnim(record);
      else {
        this.pendingSpin = false;
        this.refresh();
      }
    });
  }

  private cancelBot(): void {
    this.botTimer?.remove(false);
    this.botTimer = null;
  }

  /* ------------------------------ reel animation --------------------------- */

  private startSpinAnim(record: SlotSpinRecord): void {
    this.cancelAnim();
    this.spinning = true;
    const fast = this.turbo || this.reducedMotion;
    const durations = fast ? TURBO_DUR : REEL_DUR;
    for (const reel of [0, 1, 2] as const) {
      const cycle = this.time.addEvent({
        delay: fast ? 40 : 60,
        loop: true,
        callback: () => this.setReelSymbol(reel, weightedSym(reel, Math.random, false)),
      });
      this.animTimers.push(cycle);
      const stop = this.time.delayedCall((durations[reel] ?? 1) * 1000, () => {
        cycle.remove(false);
        this.setReelSymbol(reel, record.syms[reel]);
      });
      this.animTimers.push(stop);
    }
    const settle = this.time.delayedCall(((durations[2] ?? 1) + 0.15) * 1000, () => this.finishSpin(record));
    this.animTimers.push(settle);
  }

  private finishSpin(record: SlotSpinRecord): void {
    this.reels = [record.syms[0], record.syms[1], record.syms[2]];
    this.cancelAnim();
    this.pendingSpin = false;
    this.refresh();
    this.maybeShowResult();
    this.maybeScheduleBot();
  }

  private cancelAnim(): void {
    for (const timer of this.animTimers) timer.remove(false);
    this.animTimers = [];
    this.spinning = false;
  }

  private setReelSymbol(reel: number, symbol: SymbolId): void {
    const layer = this.reelSymbols[reel] ?? null;
    if (!layer) return;
    layer.removeAll(true);
    const size = this.metricsCache?.reelSize ?? 60;
    this.drawSymbol(layer, symbol, 0, 0, size * 0.7);
  }

  /* -------------------------------- metrics -------------------------------- */

  private metrics(): Metrics {
    const width = this.scale.width;
    const height = this.scale.height;
    const unit = Math.max(0.58, Math.min(1.2, Math.min(width / 880, height / 640)));
    const margin = 8 * unit;
    const seatTop = margin;
    const seatHeight = 72 * unit;
    const controlsHeight = 106 * unit;
    const controlsTop = height - controlsHeight;
    const machineTop = seatTop + seatHeight + 8 * unit;
    const machineBottom = controlsTop - 6 * unit;
    const machineHeight = Math.max(120, machineBottom - machineTop);
    const reelSize = Math.max(
      42,
      Math.min(96 * unit, (width - margin * 2 - 90 * unit) / 3, machineHeight - 96 * unit),
    );
    return { width, height, unit, margin, seatTop, seatHeight, machineTop, machineBottom, reelSize, controlsTop };
  }

  /* --------------------------------- render -------------------------------- */

  private render(): void {
    if (!this.ready) return;
    const state = this.session.state;
    if (!state) return;
    const metrics = this.metrics();
    this.metricsCache = metrics;
    const themeIndex = ((this.themeOverride ?? state.level.themeIndex) % THEMES.length + THEMES.length) % THEMES.length;
    const theme = THEMES[themeIndex] ?? THEMES[0];
    this.theme = theme;

    this.cameras.main.setBackgroundColor(toColor(theme.bg));

    this.chromeLayer?.removeAll(true);
    this.machineLayer?.removeAll(true);
    this.symbolLayer?.removeAll(true);
    this.overlayLayer?.removeAll(true);
    this.reelSymbols = [null, null, null];

    if (state.roundId !== this.seenRound) {
      this.seenRound = state.roundId;
      this.cancelAnim();
      this.cancelBot();
      this.pendingSpin = false;
      this.reels = fallbackReels();
      this.startToss();
    }

    this.renderMachine(state, theme, metrics);
    this.renderSeats(state, theme, metrics);
    this.renderControls(state, theme, metrics);
    this.renderOverlays(state, theme, metrics);
  }

  private label(
    layer: Phaser.GameObjects.Container,
    x: number,
    y: number,
    value: string,
    size: number,
    color: string,
    originX = 0,
    originY = 0,
    bold = false,
  ): Phaser.GameObjects.Text {
    const node = this.add
      .text(x, y, value, {
        fontFamily: "monospace",
        fontSize: `${Math.max(8, Math.round(size))}px`,
        color,
        fontStyle: bold ? "bold" : "normal",
      })
      .setOrigin(originX, originY);
    layer.add(node);
    return node;
  }

  private renderMachine(state: SlotRoundState, theme: SlotTheme, metrics: Metrics): void {
    const layer = this.machineLayer;
    if (!layer) return;
    const unit = metrics.unit;
    const x = metrics.margin;
    const y = metrics.machineTop;
    const width = metrics.width - metrics.margin * 2;
    const height = metrics.machineBottom - metrics.machineTop;

    const cabinet = this.add.graphics();
    layer.add(cabinet);
    cabinet.fillStyle(toColor(theme.panel), 1);
    cabinet.fillRoundedRect(x, y, width, height, 14 * unit);
    cabinet.lineStyle(1.4, toColor(theme.line), 1);
    cabinet.strokeRoundedRect(x, y, width, height, 14 * unit);

    this.label(
      layer,
      metrics.width / 2,
      y + 13 * unit,
      state.level.marquee.toUpperCase(),
      10 * unit,
      theme.gold,
      0.5,
      0,
      true,
    );

    const gap = 10 * unit;
    const total = metrics.reelSize * 3 + gap * 2;
    const startX = (metrics.width - total) / 2;
    const top = y + 28 * unit;
    const bottom = y + height - 24 * unit;
    const reelY = top + Math.max(0, (bottom - top - metrics.reelSize) / 2);

    cabinet.lineStyle(1.5, toColor(theme.gold), 0.45);
    cabinet.beginPath();
    cabinet.moveTo(startX - 6 * unit, reelY + metrics.reelSize / 2);
    cabinet.lineTo(startX + total + 6 * unit, reelY + metrics.reelSize / 2);
    cabinet.strokePath();

    for (const reel of [0, 1, 2] as const) {
      const wx = startX + reel * (metrics.reelSize + gap);
      cabinet.fillStyle(toColor(theme.reel), 1);
      cabinet.fillRoundedRect(wx, reelY, metrics.reelSize, metrics.reelSize, 10 * unit);
      cabinet.lineStyle(1.4, toColor(theme.line), 1);
      cabinet.strokeRoundedRect(wx, reelY, metrics.reelSize, metrics.reelSize, 10 * unit);

      const cell = this.add.container(wx + metrics.reelSize / 2, reelY + metrics.reelSize / 2);
      this.symbolLayer?.add(cell);
      this.reelSymbols[reel] = cell;
      this.drawSymbol(cell, this.reels[reel] ?? "cherry", 0, 0, metrics.reelSize * 0.7);
    }

    const last = state.last;
    let winText = "Place your bet";
    let winColor = theme.muted;
    if (this.spinning) {
      winText = "Spinning\u2026";
    } else if (last) {
      if (last.win > 0) {
        winText = `WIN +${last.win}  (x${comboMult(last.syms)})`;
        winColor = theme.accent;
      } else {
        winText = "No win";
      }
    }
    this.label(
      layer,
      metrics.width / 2,
      reelY + metrics.reelSize + 12 * unit,
      winText,
      13 * unit,
      winColor,
      0.5,
      0,
      true,
    );

    const hint = this.add
      .text(
        metrics.width / 2,
        y + height - 11 * unit,
        "SPACE spin \u00b7 \u2191/\u2193 bet \u00b7 1-3 chips \u00b7 M max \u00b7 T turbo \u00b7 V theme \u00b7 H/C help",
        {
          fontFamily: "monospace",
          fontSize: `${Math.max(8, Math.round(8.5 * unit))}px`,
          color: theme.muted,
          align: "center",
          wordWrap: { width: width - 20 * unit },
        },
      )
      .setOrigin(0.5, 1);
    layer.add(hint);
  }

  private renderSeats(state: SlotRoundState, theme: SlotTheme, metrics: Metrics): void {
    const layer = this.chromeLayer;
    if (!layer) return;
    const unit = metrics.unit;
    const gap = 8 * unit;
    const cardWidth = (metrics.width - metrics.margin * 2 - gap) / 2;
    const cardHeight = metrics.seatHeight;

    for (const seat of [0, 1] as const) {
      const player = state.seats[seat];
      const x = metrics.margin + seat * (cardWidth + gap);
      const y = metrics.seatTop;
      const mine = seat === this.session.mySeat;
      const active = state.phase === "playing" && state.turn === seat;
      const graphics = this.add.graphics();
      layer.add(graphics);
      graphics.fillStyle(toColor(theme.panel), 1);
      graphics.fillRoundedRect(x, y, cardWidth, cardHeight, 12 * unit);
      graphics.lineStyle(active ? 2 : 1.2, active ? toColor(theme.accent) : toColor(theme.line), 1);
      graphics.strokeRoundedRect(x, y, cardWidth, cardHeight, 12 * unit);
      if (active) {
        graphics.lineStyle(1, toColor(theme.accent), 0.3);
        graphics.strokeRoundedRect(x - 2, y - 2, cardWidth + 4, cardHeight + 4, 14 * unit);
      }

      const pad = 10 * unit;
      this.label(layer, x + pad, y + 7 * unit, mine ? "YOU" : "BOT", 10 * unit, mine ? theme.accent : theme.ink, 0, 0, true);
      if (seat === state.firstSeat) {
        this.label(layer, x + cardWidth - pad, y + 7 * unit, "FIRST", 8 * unit, theme.gold, 1, 0, true);
      }
      this.label(layer, x + pad, y + 20 * unit, String(player.credits), 20 * unit, theme.ink, 0, 0, true);
      this.label(
        layer,
        x + cardWidth - pad,
        y + 26 * unit,
        player.bust ? "BUST" : player.done ? "DONE" : `SPIN ${player.spinsLeft}`,
        9 * unit,
        player.bust ? "#dc2626" : theme.muted,
        1,
      );

      const barY = y + cardHeight - 20 * unit;
      const barWidth = cardWidth - pad * 2;
      graphics.fillStyle(toColor(theme.reel), 1);
      graphics.fillRoundedRect(x + pad, barY, barWidth, 4 * unit, 2 * unit);
      const ratio = Math.max(0, Math.min(1, player.credits / Math.max(1, state.level.target)));
      if (ratio > 0) {
        graphics.fillStyle(toColor(theme.accent), 1);
        graphics.fillRoundedRect(x + pad, barY, Math.max(3, barWidth * ratio), 4 * unit, 2 * unit);
      }
      this.label(layer, x + pad, barY + 7 * unit, `bet ${player.bet}`, 8.5 * unit, theme.muted);
      this.label(layer, x + cardWidth - pad, barY + 7 * unit, `target ${state.level.target}`, 8.5 * unit, theme.muted, 1);
    }
  }

  private renderControls(state: SlotRoundState, theme: SlotTheme, metrics: Metrics): void {
    const layer = this.chromeLayer;
    if (!layer) return;
    const unit = metrics.unit;
    const playing = state.phase === "playing";
    const player = state.seats[this.session.mySeat];
    const y1 = metrics.controlsTop + 4 * unit;
    const height = 28 * unit;
    const stepWidth = 30 * unit;
    const gap = 4 * unit;
    let x = metrics.margin + gap;

    this.button(layer, x, y1, stepWidth, height, "\u2212", () => this.session.betStep(-1), {
      enabled: playing,
      size: 15 * unit,
    });
    x += stepWidth + gap;

    const betWidth = 56 * unit;
    this.box(layer, x, y1, betWidth, height, `BET ${player.bet}`, theme);
    x += betWidth + gap;

    this.button(layer, x, y1, stepWidth, height, "+", () => this.session.betStep(1), {
      enabled: playing,
      size: 15 * unit,
    });
    x += stepWidth + gap * 2;

    for (const value of BET_VALUES) {
      const width = 34 * unit;
      this.button(layer, x, y1, width, height, String(value), () => this.session.placeBet(value), {
        enabled: playing && value <= player.credits,
        variant: player.bet === value ? "soft" : "ghost",
        size: 10 * unit,
      });
      x += width + gap;
    }

    const maxWidth = 42 * unit;
    this.button(layer, x, y1, maxWidth, height, "MAX", () => this.session.betMax(), {
      enabled: playing,
      size: 9.5 * unit,
    });
    x += maxWidth + gap * 2;

    const turboWidth = 48 * unit;
    this.button(layer, x, y1, turboWidth, height, "TURBO", () => this.toggleTurbo(), {
      enabled: true,
      variant: this.turbo ? "soft" : "ghost",
      size: 8.5 * unit,
    });

    const y2 = y1 + height + 6 * unit;
    const height2 = 34 * unit;
    const smallWidth = 52 * unit;
    const totalWidth = metrics.width - (metrics.margin + gap) * 2;
    const spinWidth = totalWidth - (smallWidth + gap) * 2;
    this.button(layer, metrics.margin + gap, y2, smallWidth, height2, "THEME", () => this.cycleTheme(), {
      enabled: true,
      size: 8.5 * unit,
    });
    this.button(
      layer,
      metrics.margin + gap + smallWidth + gap,
      y2,
      spinWidth,
      height2,
      this.spinning ? "SPINNING\u2026" : "SPIN",
      () => this.doSpin(),
      {
        enabled: this.session.canSpin && !this.tossActive && !this.spinning,
        variant: "primary",
        size: 13 * unit,
      },
    );
    this.button(
      layer,
      metrics.margin + gap + smallWidth + gap + spinWidth + gap,
      y2,
      smallWidth,
      height2,
      "HINT",
      () => this.showHint(),
      { enabled: true, size: 8.5 * unit },
    );
  }

  private renderOverlays(state: SlotRoundState, theme: SlotTheme, metrics: Metrics): void {
    const layer = this.overlayLayer;
    if (!layer) return;
    const unit = metrics.unit;

    if (this.tossActive) {
      const width = Math.min(metrics.width - metrics.margin * 2, 330 * unit);
      const height = 56 * unit;
      const x = (metrics.width - width) / 2;
      const y = metrics.machineTop + (metrics.machineBottom - metrics.machineTop) / 2 - height / 2;
      const graphics = this.add.graphics();
      layer.add(graphics);
      graphics.fillStyle(toColor(theme.panel), 0.98);
      graphics.fillRoundedRect(x, y, width, height, 12 * unit);
      graphics.lineStyle(1.5, toColor(theme.gold), 1);
      graphics.strokeRoundedRect(x, y, width, height, 12 * unit);
      graphics.fillStyle(toColor(theme.gold), 1);
      graphics.fillCircle(x + 24 * unit, y + height / 2, 12 * unit);
      graphics.lineStyle(1.5, toColor(theme.panel), 0.75);
      graphics.strokeCircle(x + 24 * unit, y + height / 2, 7 * unit);

      const first = state.firstSeat === this.session.mySeat ? "You go first" : "Bot goes first";
      this.label(layer, x + 44 * unit, y + 11 * unit, "COIN TOSS", 8.5 * unit, theme.muted, 0, 0, true);
      this.label(layer, x + 44 * unit, y + 23 * unit, first, 12 * unit, theme.ink, 0, 0, true);
      this.label(
        layer,
        x + 44 * unit,
        y + 39 * unit,
        `Your seat: ${this.session.mySeat === 0 ? "P1" : "P2"} (seats swap each round)`,
        8.5 * unit,
        theme.muted,
      );
    }

    if (this.toastText) {
      const width = Math.min(
        metrics.width - metrics.margin * 2,
        this.toastText.length * 6.4 * unit + 26 * unit,
      );
      const height = 24 * unit;
      const x = (metrics.width - width) / 2;
      const y = metrics.machineBottom - height - 8 * unit;
      const graphics = this.add.graphics();
      layer.add(graphics);
      graphics.fillStyle(toColor(theme.ink), 0.92);
      graphics.fillRoundedRect(x, y, width, height, height / 2);
      this.label(layer, metrics.width / 2, y + height / 2, this.toastText, 9.5 * unit, theme.bg, 0.5, 0.5, true);
    }
  }

  /* -------------------------------- widgets -------------------------------- */

  private box(
    layer: Phaser.GameObjects.Container,
    x: number,
    y: number,
    width: number,
    height: number,
    text: string,
    theme: SlotTheme,
  ): void {
    const graphics = this.add.graphics();
    graphics.fillStyle(toColor(theme.panel), 1);
    graphics.fillRoundedRect(x, y, width, height, 8);
    graphics.lineStyle(1.2, toColor(theme.line), 1);
    graphics.strokeRoundedRect(x, y, width, height, 8);
    layer.add(graphics);
    this.label(layer, x + width / 2, y + height / 2, text, 10, theme.ink, 0.5, 0.5, true);
  }

  private button(
    layer: Phaser.GameObjects.Container,
    x: number,
    y: number,
    width: number,
    height: number,
    text: string,
    onClick: () => void,
    options: ButtonOptions = {},
  ): void {
    const enabled = options.enabled ?? true;
    const variant = options.variant ?? "ghost";
    const theme = this.theme;
    const fill =
      variant === "primary" ? toColor(theme.accent) : variant === "soft" ? toColor(theme.soft) : toColor(theme.panel);
    const edge =
      variant === "primary" ? toColor(theme.accent) : variant === "soft" ? toColor(theme.accent) : toColor(theme.line);
    const ink = variant === "primary" ? "#ffffff" : variant === "soft" ? theme.accent : theme.ink;

    const graphics = this.add.graphics();
    graphics.fillStyle(fill, enabled ? 1 : 0.4);
    graphics.fillRoundedRect(x, y, width, height, 8);
    graphics.lineStyle(1.2, edge, enabled ? 1 : 0.35);
    graphics.strokeRoundedRect(x, y, width, height, 8);
    layer.add(graphics);

    const label = this.label(
      layer,
      x + width / 2,
      y + height / 2,
      text,
      options.size ?? 11,
      enabled ? ink : theme.muted,
      0.5,
      0.5,
      true,
    );
    if (!enabled) label.setAlpha(0.65);
    else {
      const zone = this.add.zone(x, y, width, height).setOrigin(0).setInteractive({ useHandCursor: true });
      zone.on("pointerdown", onClick);
      layer.add(zone);
    }
  }

  /* -------------------------------- symbols -------------------------------- */

  private drawSymbol(
    container: Phaser.GameObjects.Container,
    id: SymbolId,
    x: number,
    y: number,
    size: number,
  ): void {
    const radius = size / 2;
    if (id === "seven") {
      const text = this.add
        .text(x, y, "7", {
          fontFamily: "monospace",
          fontSize: `${Math.max(12, Math.round(size * 0.86))}px`,
          fontStyle: "bold",
          color: "#ef4444",
          stroke: "#7f1d1d",
          strokeThickness: Math.max(1, Math.round(size * 0.025)),
        })
        .setOrigin(0.5);
      container.add(text);
      return;
    }

    const graphics = this.add.graphics();
    container.add(graphics);

    switch (id) {
      case "cherry": {
        graphics.lineStyle(Math.max(1.2, size * 0.045), 0x4ade80, 1);
        graphics.beginPath();
        graphics.moveTo(x - radius * 0.25, y + radius * 0.1);
        graphics.lineTo(x - radius * 0.05, y - radius * 0.55);
        graphics.strokePath();
        graphics.beginPath();
        graphics.moveTo(x + radius * 0.2, y + radius * 0.15);
        graphics.lineTo(x + radius * 0.05, y - radius * 0.55);
        graphics.strokePath();
        graphics.fillStyle(0xef4444, 1);
        graphics.fillCircle(x - radius * 0.32, y + radius * 0.3, radius * 0.3);
        graphics.fillStyle(0xdc2626, 1);
        graphics.fillCircle(x + radius * 0.28, y + radius * 0.38, radius * 0.27);
        graphics.fillStyle(0xfca5a5, 0.9);
        graphics.fillCircle(x - radius * 0.4, y + radius * 0.2, radius * 0.07);
        break;
      }
      case "lemon": {
        graphics.fillStyle(0xfde047, 1);
        graphics.fillEllipse(x, y, size * 0.72, size * 0.52);
        graphics.lineStyle(Math.max(1, size * 0.03), 0xa16207, 1);
        graphics.strokeEllipse(x, y, size * 0.72, size * 0.52);
        graphics.fillStyle(0x4ade80, 1);
        graphics.fillEllipse(x + radius * 0.25, y - radius * 0.35, size * 0.22, size * 0.1);
        break;
      }
      case "bell": {
        graphics.fillStyle(0xf59e0b, 1);
        graphics.beginPath();
        graphics.moveTo(x - radius * 0.55, y + radius * 0.45);
        graphics.lineTo(x - radius * 0.42, y - radius * 0.1);
        graphics.lineTo(x - radius * 0.2, y - radius * 0.55);
        graphics.lineTo(x + radius * 0.2, y - radius * 0.55);
        graphics.lineTo(x + radius * 0.42, y - radius * 0.1);
        graphics.lineTo(x + radius * 0.55, y + radius * 0.45);
        graphics.closePath();
        graphics.fillPath();
        graphics.fillStyle(0x92400e, 1);
        graphics.fillCircle(x, y + radius * 0.52, radius * 0.12);
        graphics.fillCircle(x, y - radius * 0.6, radius * 0.09);
        break;
      }
      case "star": {
        const points: Phaser.Math.Vector2[] = [];
        for (let point = 0; point < 10; point += 1) {
          const angle = -Math.PI / 2 + (point * Math.PI) / 5;
          const distance = point % 2 === 0 ? radius * 0.68 : radius * 0.3;
          points.push(new Phaser.Math.Vector2(x + Math.cos(angle) * distance, y + Math.sin(angle) * distance));
        }
        graphics.fillStyle(0xfbbf24, 1);
        graphics.fillPoints(points, true);
        graphics.lineStyle(Math.max(1, size * 0.03), 0x92400e, 1);
        graphics.strokePoints(points, true);
        break;
      }
      case "diamond": {
        graphics.fillStyle(0x38bdf8, 1);
        graphics.fillPoints(
          [
            new Phaser.Math.Vector2(x, y - radius * 0.68),
            new Phaser.Math.Vector2(x + radius * 0.55, y),
            new Phaser.Math.Vector2(x, y + radius * 0.68),
            new Phaser.Math.Vector2(x - radius * 0.55, y),
          ],
          true,
        );
        graphics.lineStyle(Math.max(1, size * 0.03), 0x0369a1, 1);
        graphics.strokePoints(
          [
            new Phaser.Math.Vector2(x, y - radius * 0.68),
            new Phaser.Math.Vector2(x + radius * 0.55, y),
            new Phaser.Math.Vector2(x, y + radius * 0.68),
            new Phaser.Math.Vector2(x - radius * 0.55, y),
          ],
          true,
        );
        graphics.fillStyle(0x7dd3fc, 0.75);
        graphics.fillPoints(
          [
            new Phaser.Math.Vector2(x, y - radius * 0.34),
            new Phaser.Math.Vector2(x + radius * 0.26, y),
            new Phaser.Math.Vector2(x, y + radius * 0.34),
            new Phaser.Math.Vector2(x - radius * 0.26, y),
          ],
          true,
        );
        break;
      }
    }
  }

  /* --------------------------------- toss ---------------------------------- */

  private startToss(): void {
    this.tossTimer?.remove(false);
    this.tossActive = true;
    this.tossTimer = this.time.delayedCall(1300, () => {
      this.tossTimer = null;
      this.tossActive = false;
      this.refresh();
      this.maybeScheduleBot();
    });
  }

  /* --------------------------------- result -------------------------------- */

  private handleLevelEnd(result: SlotLevelResult): void {
    this.pendingResult = result;
    this.maybeShowResult();
  }

  private maybeShowResult(): void {
    const result = this.pendingResult;
    if (!result || this.spinning || this.pendingSpin) return;
    this.pendingResult = null;
    this.showResult(result);
  }

  private showResult(result: SlotLevelResult): void {
    const state = this.session.state;
    const title = result.cleared
      ? result.cheated
        ? "Level cleared with cheats"
        : result.newBest
          ? "New best!"
          : "Level cleared!"
      : "Level failed";
    const reason = !state
      ? ""
      : state.reason === "target"
        ? "Target reached."
        : state.reason === "bust"
          ? "A seat went bust."
          : state.reason === "cheat"
            ? "Finished by cheat."
            : "Spins ran out - credits compared.";
    const parts = [
      `Level ${result.level}: ${result.credits} / ${result.target} credits.`,
      reason,
      `Best level ${result.bestLevel} \u00b7 best win ${result.bestWin}.`,
    ];
    if (result.cheated) parts.push("Cheat run - best score was not saved.");
    const actions: DialogAction[] = result.cleared
      ? [
          { label: "Replay", onClick: () => this.restartLevel() },
          { label: "Next level", variant: "primary", onClick: () => this.nextLevel() },
        ]
      : [
          { label: "Retry level", variant: "primary", onClick: () => this.restartLevel() },
          {
            label: "Level 1",
            onClick: () => this.startAt(1),
          },
        ];
    this.shell.showDialog("result", { title, body: parts.filter(Boolean).join(" "), actions });
  }
}

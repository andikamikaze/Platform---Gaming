/*
 * Phaser view for Farkle. Rules, scoring and the turn engine live in
 * logic.ts; campaign progress in session.ts. This file draws the dice table
 * in the shared pixel kit and turns pointer, keyboard and touch-pad input into
 * game actions.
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
  pixelLine,
  pixelRect,
  pixelTextStyle,
  wellRect,
  type PixelTextSize,
} from "../../engine/pixel";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import {
  formatNumber,
  selectionScore,
  type CheatKind,
  type FarkleState,
  type FarkleTimer,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { FarkleSession, type FarkleLevelResult } from "./session";

const C = cartridge("farkle");

/* Table room, felt and chrome in discrete VGA steps; no gradients. */
const WALL = VGA.teal;
const WALL_DEEP = MIX.deepTeal;
const FELT = VGA.green;
const FELT_DEEP = MIX.deepGreen;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const PAPER = VGA.white;
const INK = VGA.black;
const IVORY = VGA.white;
const IVORY_SHADE = MIX.silverLight;
const PIP = VGA.black;
const GOLD = VGA.yellow;
const TITLE = VGA.navy;
const TITLE_ACTIVE = VGA.blue;
const HINT_FRAME = VGA.cyan;

const TEXT = {
  white: hex(VGA.white),
  black: hex(VGA.black),
  muted: hex(MIX.inkMuted),
  navy: hex(VGA.navy),
  gold: hex(VGA.yellow),
  green: hex(VGA.green),
  red: hex(VGA.red),
  silver: hex(VGA.silver),
  silverLight: hex(MIX.silverLight),
  maroon: hex(VGA.maroon),
} as const;

/** Pip centres on a 3x3 grid; 0 hugs one edge, 2 the opposite edge. */
const PIPS: Readonly<Record<number, readonly (readonly [number, number])[]>> = {
  0: [],
  1: [[1, 1]],
  2: [
    [0, 0],
    [2, 2],
  ],
  3: [
    [0, 0],
    [1, 1],
    [2, 2],
  ],
  4: [
    [0, 0],
    [2, 0],
    [0, 2],
    [2, 2],
  ],
  5: [
    [0, 0],
    [2, 0],
    [1, 1],
    [0, 2],
    [2, 2],
  ],
  6: [
    [0, 0],
    [2, 0],
    [0, 1],
    [2, 1],
    [0, 2],
    [2, 2],
  ],
};

const LEGEND =
  "1s 100 \u00b7 5s 50 \u00b7 three of a kind \u00d7100 (1s 1,000) \u00b7 4/5/6-kind \u00d72/\u00d74/\u00d78 \u00b7 straight 1,500 \u00b7 3 pairs 1,500 \u00b7 2 triplets 2,500";

const RESULT_DELAY = 460;

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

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

interface DiceLayout {
  size: number;
  gap: number;
  perRow: number;
  rows: number;
  centerX: number;
  centerY: number;
}

/** Vertical plan for the felt's status stack, measured from the bottom up. */
interface StatusPlan {
  pot: number;
  selPts: number;
  noteLines: number;
  noteY: number;
  hintLines: number;
  hintY: number;
  potY: number;
  legendLines: number;
  legendY: number;
  diceBottom: number;
}

interface DieMode {
  ghost: boolean;
  dead: boolean;
  spent: boolean;
  selected: boolean;
  hinted: boolean;
}

interface ButtonOptions {
  enabled?: boolean;
  variant?: "primary" | "bank" | "ghost";
}

/** Monospace character budget for a pixel-font line. */
function charsFor(width: number, size: number): number {
  return Math.max(3, Math.floor(width / (size * 0.6)));
}

/** Trim a line to the space it has; "..." keeps it honest. */
function fitText(value: string, maxChars: number): string {
  if (maxChars <= 3) return "";
  return value.length <= maxChars ? value : `${value.slice(0, maxChars - 3)}...`;
}

export interface FarkleSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class FarkleScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: FarkleSceneHooks;
  readonly session: FarkleSession;

  private wall: Phaser.GameObjects.TileSprite | null = null;
  private felt: Phaser.GameObjects.TileSprite | null = null;
  private boardLayer: Phaser.GameObjects.Container | null = null;
  private diceLayer: Phaser.GameObjects.Container | null = null;
  private controlsLayer: Phaser.GameObjects.Container | null = null;

  private ready = false;
  private lastRollSeq = -1;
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
    this.cameras.main.setBackgroundColor(WALL_DEEP);
    this.wall = this.add
      .tileSprite(0, 0, this.scale.width, this.scale.height, patternTexture(this, "farkle-wall", WALL, WALL_DEEP, DITHER.check50, 2))
      .setOrigin(0)
      .setDepth(0);
    this.felt = this.add
      .tileSprite(0, 0, 16, 16, patternTexture(this, "farkle-felt", FELT, FELT_DEEP, DITHER.check25, 2))
      .setOrigin(0)
      .setDepth(0);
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

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    if (this.session.onlineMode) return;
    this.closeDialogs();
    this.cancelResult();
    this.clearHint();
    this.session.newGame();
  }

  nextLevel(): void {
    this.closeDialogs();
    this.cancelResult();
    this.clearHint();
    this.session.next();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    if (this.session.onlineMode) return;
    this.closeDialogs();
    this.cancelResult();
    this.clearHint();
    this.session.cheatGoTo(index);
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    if (session.onlineMode) {
      return {
        level: session.levelIndex,
        disabled: true,
        hint: "Cheats are disabled in online rooms.",
        select: () => {},
        next: () => {},
        prev: () => {},
      };
    }
    return {
      level: session.levelIndex,
      hint: `Levels 1-${CAMPAIGN_LEVELS} campaign, 101+ endless. Jumps are practice runs.`,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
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
    const scoreH = Math.round(Math.max(68, Math.min(88, 74 * unit)));
    const controlsH = Math.round(Math.max(52, Math.min(72, 64 * unit)));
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

  private trayRect(m: Metrics): Box {
    return {
      x: m.margin,
      y: m.trayTop,
      width: m.width - m.margin * 2,
      height: Math.max(90, m.trayBottom - m.trayTop),
    };
  }

  private feltRect(tray: Box): Box {
    const y = tray.y + 26;
    return {
      x: tray.x + 6,
      y,
      width: tray.width - 12,
      height: Math.max(48, tray.y + tray.height - 8 - y),
    };
  }

  /** Measures the bottom status stack so the dice get whatever is left. */
  private statusPlan(state: FarkleState | null, felt: Box): StatusPlan {
    const chars = charsFor(felt.width - 28, 12);
    const note = state?.note ?? "";
    const noteLines = note ? Math.min(3, Math.max(1, Math.ceil(note.length / chars))) : 0;
    const hintLines = this.hintMessage ? Math.min(2, Math.max(1, Math.ceil(this.hintMessage.length / chars))) : 0;
    const legendLines = felt.height >= 250 ? Math.min(3, Math.max(1, Math.ceil(LEGEND.length / chars))) : 0;

    const legendH = legendLines * 14;
    const legendY = felt.y + felt.height - 8 - legendH;
    const potY = legendY - (legendH > 0 ? 8 : 0) - 18;
    const noteH = noteLines > 0 ? noteLines * 14 + 8 : 0;
    const noteY = potY - (noteH > 0 ? 8 : 0) - noteH;
    const hintH = hintLines > 0 ? hintLines * 14 + 8 : 0;
    const hintY = hintLines > 0 ? noteY - 6 - hintH : noteY;

    const selPts = state ? selectionScore(state.dice, state.sel) : 0;
    return {
      pot: state ? state.turnPts + selPts : 0,
      selPts,
      noteLines,
      noteY,
      hintLines,
      hintY,
      potY,
      legendLines,
      legendY,
      diceBottom: (hintLines > 0 ? hintY : noteY) - 8,
    };
  }

  private diceLayout(m: Metrics, felt: Box, plan: StatusPlan): DiceLayout {
    const gap = Math.max(6, Math.round(9 * m.unit));
    const areaX = felt.x + 12;
    const areaW = felt.width - 24;
    const areaY = felt.y + 8;
    const areaH = Math.max(60, plan.diceBottom - areaY);

    let perRow = 6;
    let size = Math.floor((areaW - gap * 5) / 6);
    if (size < 34) {
      perRow = 3;
      size = Math.floor((areaW - gap * 2) / 3);
    }
    const rows = Math.ceil(6 / perRow);
    const maxByHeight = Math.floor((areaH - (rows - 1) * gap - 16) / rows);
    size = Math.max(20, Math.min(size, 76, maxByHeight));
    size = Math.max(20, Math.floor(size / 2) * 2);

    return {
      size,
      gap,
      perRow,
      rows,
      centerX: Math.round(areaX + areaW / 2),
      centerY: Math.round(areaY + areaH / 2 + 4),
    };
  }

  /* -------------------------------- render -------------------------------- */

  private render(): void {
    for (const layer of [this.boardLayer, this.diceLayer, this.controlsLayer]) layer?.removeAll(true);
    const state = this.session.state;
    const m = this.metrics();
    this.wall?.setSize(m.width, m.height);
    const tray = this.trayRect(m);
    const felt = this.feltRect(tray);
    const plan = this.statusPlan(state, felt);
    this.renderScoreboard(state, m);
    this.renderTray(state, tray, felt, plan);
    this.renderDice(state, m, felt, plan);
    this.renderControls(state, m);
    this.settleDice(state?.rollSeq ?? 0);
  }

  /** One text factory so every label stays on the tested pixel-font steps. */
  private text(
    layer: Phaser.GameObjects.Container,
    x: number,
    y: number,
    value: string,
    size: PixelTextSize,
    color: string,
    originX = 0,
    originY = 0,
    options: { family?: "ui" | "display"; bold?: boolean } = {},
  ): Phaser.GameObjects.Text {
    const label = this.add
      .text(Math.round(x), Math.round(y), value, pixelTextStyle(size, color, options))
      .setOrigin(originX, originY);
    layer.add(label);
    return label;
  }

  private rivalLabel(seat: number): string {
    const name = this.session.onlineMode ? this.session.online?.names[seat] : undefined;
    return (name ?? "RIVAL").toUpperCase().slice(0, 12);
  }

  /* ------------------------------- scoreboard ------------------------------ */

  private renderScoreboard(state: FarkleState | null, m: Metrics): void {
    const layer = this.boardLayer;
    if (!layer) return;
    const gap = 8;
    const panelW = Math.floor((m.width - m.margin * 2 - gap) / 2);
    const target = state?.level.target ?? 0;

    for (let seat = 0; seat < 2; seat += 1) {
      const x = m.margin + seat * (panelW + gap);
      const y = m.scoreTop;
      const h = m.scoreH;
      const total = state?.totals[seat] ?? 0;
      const active = Boolean(state && state.phase !== "over" && state.turn === seat);
      const reached = target > 0 && total >= target;
      const streak = state?.streak[seat] ?? 0;
      const lucky = Boolean(state?.lucky[seat]);
      const mine = seat === this.session.onlineSeat;

      const g = this.add.graphics();
      layer.add(g);
      hardShadow(g, x, y, panelW, h, 2, MIX.night);
      bevelRect(g, x, y, panelW, h, { fill: CHROME, light: CHROME_LIGHT, dark: CHROME_DARK, thickness: 2 });

      // Mini title bar: active seat gets the bright navy, like an active window.
      const stripY = y + 4;
      pixelRect(g, x + 4, stripY, panelW - 8, 16, active ? TITLE_ACTIVE : TITLE);
      pixelRect(g, x + 8, stripY + 5, 6, 6, mine ? C.accent : C.rival);
      this.text(layer, x + 18, stripY + 2, mine ? "YOU" : this.rivalLabel(seat), 12, TEXT.white, 0, 0, { bold: true });
      if (active) {
        this.text(layer, x + panelW - 8, stripY + 2, "TURN", 12, TEXT.gold, 1, 0, { bold: true });
      }

      // Sunken score well with a 12px label and a display-font total.
      const wellY = stripY + 20;
      wellRect(g, x + 6, wellY, panelW - 12, 20, PAPER, { thickness: 1, light: PAPER, dark: CHROME_DARK });
      this.text(layer, x + 10, wellY + 4, "SCORE", 12, TEXT.muted);
      this.text(
        layer,
        x + panelW - 10,
        wellY + 10,
        formatNumber(total),
        24,
        reached ? TEXT.green : TEXT.navy,
        1,
        0.5,
        { family: "display" },
      );

      const rowY = y + h - 20;
      this.text(layer, x + 8, rowY, `TARGET ${formatNumber(target)}`, 12, TEXT.muted);
      const badges: string[] = [];
      if (streak > 0) badges.push(`F\u00d7${streak}`);
      if (lucky) badges.push("LUCKY");
      if (panelW < 190) badges.length = Math.min(1, badges.length);
      if (badges.length > 0) {
        this.text(layer, x + panelW - 8, rowY, badges.join(" "), 12, TEXT.gold, 1, 0, { bold: true });
      } else if (reached) {
        this.text(layer, x + panelW - 8, rowY, "REACHED", 12, TEXT.green, 1, 0, { bold: true });
      }

      // Segmented progress track: blocky cells, never a smooth gradient.
      const trackX = x + 8;
      const trackY = y + h - 8;
      const trackW = panelW - 16;
      wellRect(g, trackX, trackY, trackW, 5, MIX.silverLight, { thickness: 1, light: PAPER, dark: CHROME_DARK });
      const ratio = target > 0 ? Math.min(1, total / target) : 0;
      const segments = Math.max(1, Math.floor((trackW - 4) / 5));
      const filled = Math.round(ratio * segments);
      for (let index = 0; index < filled; index += 1) {
        pixelRect(g, trackX + 2 + index * 5, trackY + 2, 3, 1, reached ? VGA.green : mine ? VGA.navy : VGA.maroon);
      }
    }
  }

  /* --------------------------------- tray ---------------------------------- */

  private renderTray(state: FarkleState | null, tray: Box, felt: Box, plan: StatusPlan): void {
    const layer = this.boardLayer;
    if (!layer) return;
    const g = this.add.graphics();
    layer.add(g);

    hardShadow(g, tray.x, tray.y, tray.width, tray.height, 3, MIX.night);
    bevelRect(g, tray.x, tray.y, tray.width, tray.height, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });

    // Title bar of the table window.
    const strip = { x: tray.x + 4, y: tray.y + 4, width: tray.width - 8, height: 18 };
    pixelRect(g, strip.x, strip.y, strip.width, strip.height, TITLE);
    pixelRect(g, strip.x, strip.y + strip.height - 1, strip.width, 1, MIX.deepNavy);
    this.dieIcon(g, strip.x + 6, strip.y + 5, 8);
    this.text(layer, strip.x + 18, strip.y + 3, "FARKLE", 12, TEXT.white, 0, 0, { bold: true });

    const levelLabel = state ? `LEVEL ${state.level.num} \u00b7 ${state.level.name.toUpperCase()}` : "DICE DUEL";
    this.text(
      layer,
      strip.x + strip.width / 2,
      strip.y + 3,
      fitText(levelLabel, charsFor(strip.width - 200, 12)),
      12,
      TEXT.silverLight,
      0.5,
      0,
    );

    const left = this.session.turnsLeft();
    const lowTurns = left !== null && left <= 6;
    this.text(
      layer,
      strip.x + strip.width - 6,
      strip.y + 3,
      left === null ? "TURNS \u221e" : `TURNS ${left}`,
      12,
      lowTurns ? TEXT.gold : TEXT.white,
      1,
      0,
      { bold: true },
    );

    // Sunken felt well; the dithered TileSprite sits behind the board layer.
    bevelRect(g, felt.x, felt.y, felt.width, felt.height, {
      raised: false,
      fill: FELT_DEEP,
      light: INK,
      dark: CHROME_LIGHT,
      thickness: 2,
    });
    this.felt?.setPosition(felt.x + 2, felt.y + 2).setSize(felt.width - 4, felt.height - 4);

    const innerX = felt.x + 8;
    const innerW = felt.width - 16;

    // Turn pot readout.
    wellRect(g, innerX, plan.potY, innerW, 18, MIX.night, { thickness: 1, light: MIX.inkMuted, dark: INK });
    this.text(layer, innerX + 6, plan.potY + 3, `POT ${formatNumber(plan.pot)}`, 12, TEXT.gold, 0, 0, { bold: true });
    if (plan.selPts > 0) {
      this.text(
        layer,
        innerX + innerW - 6,
        plan.potY + 3,
        `SELECTED +${formatNumber(plan.selPts)}`,
        12,
        TEXT.white,
        1,
        0,
        { bold: true },
      );
    }

    // Engine message: a sunken paper field, like an OS status line.
    if (plan.noteLines > 0) {
      const noteH = plan.noteLines * 14 + 8;
      wellRect(g, innerX, plan.noteY, innerW, noteH, PAPER, { thickness: 1, light: PAPER, dark: CHROME_DARK });
      const note = this.text(layer, innerX + 6, plan.noteY + 4, state?.note ?? "", 12, TEXT.black);
      note.setWordWrapWidth(innerW - 12, true);
    }

    // Hint: a yellow sticky strip so it reads as advice, not a rule.
    if (plan.hintLines > 0) {
      const hintH = plan.hintLines * 14 + 8;
      wellRect(g, innerX, plan.hintY, innerW, hintH, GOLD, { thickness: 1, light: VGA.white, dark: MIX.deepOlive });
      const hint = this.text(layer, innerX + 6, plan.hintY + 4, this.hintMessage, 12, TEXT.black);
      hint.setWordWrapWidth(innerW - 12, true);
    }

    // Scoring legend sits straight on the felt.
    if (plan.legendLines > 0) {
      const legend = this.text(layer, felt.x + felt.width / 2, plan.legendY, LEGEND, 12, TEXT.silverLight, 0.5, 0);
      legend.setWordWrapWidth(felt.width - 28, true);
      legend.setAlign("center");
    }
  }

  /** 8x8 stamped die used in the table title bar. */
  private dieIcon(g: Phaser.GameObjects.Graphics, x: number, y: number, size: number): void {
    const s = Math.max(6, Math.round(size));
    pixelRect(g, x, y, s, s, IVORY);
    pixelRect(g, x, y, s, 1, CHROME_LIGHT);
    pixelRect(g, x, y, 1, s, CHROME_LIGHT);
    pixelRect(g, x, y + s - 1, s, 1, CHROME_DARK);
    pixelRect(g, x + s - 1, y, 1, s, CHROME_DARK);
    const p = Math.max(1, Math.floor(s / 4));
    pixelRect(g, x + Math.floor(s / 3), y + Math.floor(s / 2) - Math.floor(p / 2), p, p, PIP);
    pixelRect(g, x + s - Math.floor(s / 3) - p, y + Math.floor(s / 2) - Math.floor(p / 2), p, p, PIP);
  }

  /* --------------------------------- dice ---------------------------------- */

  private renderDice(state: FarkleState | null, m: Metrics, felt: Box, plan: StatusPlan): void {
    const layer = this.diceLayer;
    if (!layer) return;
    const layout = this.diceLayout(m, felt, plan);
    const g = this.add.graphics();
    layer.add(g);
    const lift = Math.max(4, Math.round(6 * m.unit));
    const half = layout.size / 2;

    for (let index = 0; index < 6; index += 1) {
      const face = state && index < state.dice.length ? (state.dice[index] ?? 0) : 0;
      const ghost = !state || index >= state.dice.length;
      const selected = Boolean(state && !ghost && state.sel.includes(index));
      const dead = Boolean(state && !ghost && state.phase === "farkle");
      const spent = Boolean(state && !ghost && state.phase === "banked");
      const hinted = !ghost && !selected && this.hintKeep.includes(index);

      const row = Math.floor(index / layout.perRow);
      const col = index % layout.perRow;
      const inRow = Math.min(layout.perRow, 6 - row * layout.perRow);
      const rowWidth = inRow * layout.size + (inRow - 1) * layout.gap;
      const x = Math.round(layout.centerX - rowWidth / 2 + col * (layout.size + layout.gap) + half);
      const y = Math.round(
        layout.centerY + (row - (layout.rows - 1) / 2) * (layout.size + layout.gap) + (selected ? -lift : 0),
      );

      // Kept dice lift out of a dark socket so the table stays readable.
      if (selected) {
        wellRect(g, x - half, y + lift - half, layout.size, layout.size, FELT_DEEP, {
          thickness: 1,
          light: INK,
          dark: FELT,
        });
      }

      this.drawDie(g, x - half, y - half, layout.size, face, { ghost, dead, spent, selected, hinted });

      if (!ghost && state && state.phase === "select" && state.turn === this.session.onlineSeat) {
        // Grow the tap target toward the gap, but never past a neighbour.
        const hit = Math.max(layout.size, Math.min(layout.size + layout.gap - 2, 48));
        const zone = this.add
          .zone(x, y, hit, hit)
          .setOrigin(0.5)
          .setInteractive({ useHandCursor: true });
        zone.on("pointerdown", () => this.act(() => this.session.toggle(index)));
        layer.add(zone);
      }
    }
  }

  private drawDie(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    size: number,
    face: number,
    mode: DieMode,
  ): void {
    const s = Math.max(8, Math.round(size));
    const left = Math.round(x);
    const top = Math.round(y);

    if (mode.ghost) {
      wellRect(g, left, top, s, s, FELT_DEEP, { thickness: 2, light: INK, dark: FELT });
      const dot = Math.max(2, Math.floor(s / 8));
      pixelRect(g, left + Math.floor(s / 2) - Math.floor(dot / 2), top + Math.floor(s / 2) - Math.floor(dot / 2), dot, dot, FELT);
      return;
    }

    hardShadow(g, left, top, s, s, 2, MIX.night);

    const faceColor = mode.dead ? MIX.deepMaroon : mode.spent ? MIX.silverLight : IVORY;
    const light = mode.dead ? VGA.maroon : mode.spent ? CHROME : CHROME_LIGHT;
    const dark = mode.dead ? INK : mode.spent ? VGA.gray : VGA.gray;
    bevelRect(g, left, top, s, s, { fill: faceColor, light, dark, thickness: 2 });

    if (!mode.dead && !mode.spent) {
      pixelRect(g, left + 2, top + 2, s - 4, s - 4, IVORY);
      pixelRect(g, left + 2, top + s - 4, s - 4, 2, IVORY_SHADE);
      pixelRect(g, left + s - 4, top + 2, 2, s - 4, IVORY_SHADE);
    }

    const pipColor = mode.dead ? VGA.red : mode.spent ? MIX.inkMuted : PIP;
    const inset = Math.max(5, Math.round(s * 0.2));
    const span = s - inset * 2;
    const rawPip = Math.max(3, Math.round(s * 0.1));
    const pip = rawPip % 2 === 0 ? rawPip + 1 : rawPip;
    const offset = (pip - 1) / 2;
    for (const [gx, gy] of PIPS[face] ?? []) {
      const cx = Math.round(left + inset + (gx * span) / 2);
      const cy = Math.round(top + inset + (gy * span) / 2);
      pixelRect(g, cx - offset, cy - offset, pip, pip, pipColor);
    }

    if (mode.dead) {
      pixelLine(g, left + 4, top + 4, left + s - 5, top + s - 5, VGA.red, 2);
      pixelLine(g, left + s - 5, top + 4, left + 4, top + s - 5, VGA.red, 2);
    }

    if (mode.selected) {
      // Yellow "kept" frame.
      pixelRect(g, left - 4, top - 4, s + 8, 2, GOLD);
      pixelRect(g, left - 4, top + s + 2, s + 8, 2, GOLD);
      pixelRect(g, left - 4, top - 4, 2, s + 8, GOLD);
      pixelRect(g, left + s + 2, top - 4, 2, s + 8, GOLD);
    } else if (mode.hinted) {
      // Cyan corner brackets for the hint, distinct from the kept frame.
      const len = Math.max(4, Math.floor(s / 4));
      for (const [cx, cy, dx, dy] of [
        [left - 3, top - 3, 1, 1],
        [left + s + 2, top - 3, -1, 1],
        [left - 3, top + s + 2, 1, -1],
        [left + s + 2, top + s + 2, -1, -1],
      ] as const) {
        pixelRect(g, dx > 0 ? cx : cx - len + 1, cy, len, 2, HINT_FRAME);
        pixelRect(g, cx, dy > 0 ? cy : cy - len + 1, 2, len, HINT_FRAME);
      }
    }
  }

  /** Stepped drop-in for a fresh roll; short and mechanical, no easing curve. */
  private settleDice(rollSeq: number): void {
    if (rollSeq === this.lastRollSeq) return;
    this.lastRollSeq = rollSeq;
    const layer = this.diceLayer;
    if (!layer || rollSeq <= 0) return;
    this.tweens.killTweensOf(layer);
    layer.y = -6;
    this.tweens.add({
      targets: layer,
      y: 0,
      duration: 160,
      ease: (t: number) => Math.floor(t * 3) / 3,
    });
  }

  /* -------------------------------- controls ------------------------------- */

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

    const g = this.add.graphics();
    layer.add(g);
    const bar: Box = { x: m.margin, y: m.controlsTop, width: m.width - m.margin * 2, height: m.controlsH };
    hardShadow(g, bar.x, bar.y, bar.width, bar.height, 2, MIX.night);
    bevelRect(g, bar.x, bar.y, bar.width, bar.height, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });

    const inset = 5;
    const gap = 6;
    const buttonW = Math.floor((bar.width - inset * 2 - gap * 2) / 3);
    const buttonH = bar.height - inset * 2;
    const buttonY = bar.y + inset;
    const withKeys = buttonW >= 150;

    const remaining = state ? state.dice.length - state.sel.length : 6;
    const rollLabel = phase === "select" ? (remaining === 0 ? "HOT DICE \u00b7 ROLL 6" : `ROLL ${remaining}`) : "ROLL 6";
    const bankLabel = selPts > 0 ? `BANK ${formatNumber((state?.turnPts ?? 0) + selPts)}` : "BANK";

    this.button(
      layer,
      bar.x + inset,
      buttonY,
      buttonW,
      buttonH,
      withKeys ? `${rollLabel} [SPACE]` : rollLabel,
      () => this.act(() => this.session.roll()),
      { enabled: canRoll, variant: "primary" },
    );
    this.button(
      layer,
      bar.x + inset + buttonW + gap,
      buttonY,
      buttonW,
      buttonH,
      withKeys ? `${bankLabel} [B]` : bankLabel,
      () => this.act(() => this.session.bank()),
      { enabled: canBank, variant: "bank" },
    );
    this.button(
      layer,
      bar.x + inset + (buttonW + gap) * 2,
      buttonY,
      buttonW,
      buttonH,
      withKeys ? "HINT [I]" : "HINT",
      () => this.act(() => this.showHint()),
      { enabled: canHint, variant: "ghost" },
    );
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
    const g = this.add.graphics();
    layer.add(g);

    const fill = !enabled
      ? CHROME
      : variant === "primary"
        ? TITLE
        : variant === "bank"
          ? VGA.green
          : CHROME;
    const light = !enabled
      ? CHROME_LIGHT
      : variant === "primary"
        ? VGA.blue
        : variant === "bank"
          ? VGA.lime
          : CHROME_LIGHT;
    const dark = !enabled
      ? VGA.gray
      : variant === "primary"
        ? MIX.deepNavy
        : variant === "bank"
          ? MIX.deepGreen
          : CHROME_DARK;
    bevelRect(g, x, y, width, height, { fill, light, dark, thickness: 2 });
    if (enabled && variant === "ghost") {
      pixelRect(g, x + 3, y + 3, width - 6, 1, CHROME_LIGHT);
      pixelRect(g, x + 3, y + 3, 1, height - 6, CHROME_LIGHT);
    }

    const size: PixelTextSize = width >= 150 ? 14 : 12;
    const color = !enabled
      ? TEXT.muted
      : variant === "primary" || variant === "bank"
        ? TEXT.white
        : TEXT.black;
    const caption = fitText(label, charsFor(width - 12, size));
    if (!enabled) {
      // OS-style embossed disabled text: white drop, then gray.
      this.text(layer, x + width / 2 + 1, y + height / 2 + 1, caption, size, TEXT.white, 0.5, 0.5, { bold: true });
    }
    this.text(layer, x + width / 2, y + height / 2, caption, size, color, 0.5, 0.5, { bold: true });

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

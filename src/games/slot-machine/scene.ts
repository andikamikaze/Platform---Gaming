/*
 * Phaser view for Slot Machine. Rules, paytable and the duel state machine
 * live in logic.ts; campaign/progress in levels.ts/session.ts. This file draws
 * the cabinet as an OS 9x window, the reels as sunken wells with stamped VGA
 * symbol sprites, and the seats and controls as beveled chrome, then turns
 * pointer, keyboard and touch-pad input into duel actions.
 */
import Phaser from "phaser";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  ditherFill,
  fillPolygon,
  hardShadow,
  hex,
  integerScale,
  patternTexture,
  pixelEllipse,
  pixelEllipseOutline,
  pixelRect,
  pixelTextStyle,
  snapToPalette,
  stampSprite,
  wellRect,
  type PixelTextSize,
} from "../../engine/pixel";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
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
import { CAMPAIGN_LEVELS, THEMES, type SlotTheme } from "./levels";
import { SlotMachineSession, type SlotLevelResult } from "./session";

const C = cartridge("slot-machine");

/* Cabinet chrome, reel bay and VGA symbol inks. */
const WALL = MIX.deepTeal;
const WALL_DEEP = MIX.night;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const SILVER_LIGHT = MIX.silverLight;
const PAPER = VGA.white;
const INK = VGA.black;
const NAVY = VGA.navy;
const NAVY_LIGHT = VGA.blue;
const NAVY_DARK = MIX.deepNavy;
const GOLD = C.reward;

const TEXT = {
  white: hex(VGA.white),
  black: hex(VGA.black),
  muted: hex(MIX.inkMuted),
  navy: hex(VGA.navy),
  red: hex(VGA.red),
  maroon: hex(VGA.maroon),
  green: hex(VGA.green),
  gold: hex(VGA.yellow),
  silver: hex(MIX.silverLight),
  cyan: hex(VGA.cyan),
} as const;

const FALLBACK_SYMBOLS: SpinSyms = ["lemon", "bell", "diamond"];

function fallbackReels(): SpinSyms {
  return [FALLBACK_SYMBOLS[0], FALLBACK_SYMBOLS[1], FALLBACK_SYMBOLS[2]];
}

/** Clamp arbitrary layout sizes onto the tested pixel-font steps. */
function snapTextSize(size: number): PixelTextSize {
  if (size <= 13) return 12;
  if (size <= 15) return 14;
  if (size <= 20) return 16;
  if (size <= 28) return 24;
  return 32;
}

/** Trim a line to the well it has to live in; "..." keeps it honest. */
function fitText(value: string, maxChars: number): string {
  if (maxChars <= 3) return "";
  return value.length <= maxChars ? value : `${value.slice(0, maxChars - 3)}...`;
}

/* --------------------------------------------------------------------------
 * Reel symbols: 16x16 character grids stamped into the reel wells. Each grid
 * keeps its own VGA palette so the same sprite reads at every integer scale.
 * ------------------------------------------------------------------------ */

interface SymbolArt {
  palette: Record<string, number>;
  rows: readonly string[];
}

const SYMBOL_ART: Record<SymbolId, SymbolArt> = {
  cherry: {
    palette: { G: VGA.green, D: MIX.deepGreen, R: VGA.red, M: VGA.maroon, W: VGA.white },
    rows: [
      "................",
      ".......GG.......",
      "......G..G......",
      ".....G....G.....",
      "....G......G....",
      "...G........G...",
      "..G..........G..",
      ".RRW........RRW.",
      "RRRRR......RRRRR",
      "RRRRR......RRRRR",
      ".RRMR......RRMR.",
      "..MM........MM..",
      "................",
      "................",
      "................",
      "................",
    ],
  },
  lemon: {
    palette: { Y: VGA.yellow, O: VGA.olive, W: VGA.white, G: VGA.green, D: MIX.deepGreen },
    rows: [
      "................",
      "................",
      "..........GG....",
      ".........GGG....",
      "........GG......",
      "...OOOOOOOO.....",
      "..OYYYYYYYYO....",
      ".OYYWWYYYYYYO...",
      ".OYYWWYYYYYYO...",
      ".OYYYYYYYYYYO...",
      ".OYYYYYYYYYO....",
      "..OYYYYYYYO.....",
      "...OOOOOOO......",
      "................",
      "................",
      "................",
    ],
  },
  bell: {
    palette: { Y: VGA.yellow, O: MIX.brown, D: MIX.deepOlive, W: VGA.white, K: VGA.black },
    rows: [
      "................",
      ".......YY.......",
      "......YYYY......",
      "......YYYY......",
      ".....YYYYYY.....",
      ".....YYWYYY.....",
      "....YYYWYYYY....",
      "....YYYWYYYY....",
      "...YYYYYYYYYY...",
      "...YYYYYYYYYY...",
      "..YYYYYYYYYYYY..",
      "..OOOOOOOOOOOO..",
      "..YYYYYYYYYYYY..",
      ".......OO.......",
      "......OOOO......",
      "................",
    ],
  },
  star: {
    palette: { Y: VGA.yellow, W: VGA.white, O: VGA.olive },
    rows: [
      "................",
      ".......YY.......",
      ".......YY.......",
      "......YYYY......",
      "......YWYY......",
      ".....YWYYYY.....",
      ".....YYYYYY.....",
      "YYYYYYYYYYYYYYYY",
      ".YYYYYYYYYYYYYY.",
      "..YYYYYYYYYYYY..",
      "...YYYYYYYYYY...",
      "....YYYYYYYY....",
      "....YYYYYYYY....",
      "...YYYYYYYYYY...",
      "...YYY....YYY...",
      "..YY........YY..",
    ],
  },
  diamond: {
    palette: { N: VGA.navy, C: VGA.cyan, B: VGA.blue, W: VGA.white },
    rows: [
      "................",
      "................",
      ".......NN.......",
      "......NCCN......",
      ".....NCCCCN.....",
      "....NCCWCCCN....",
      "...NCCWWCCCCN...",
      "..NCCCCCCCCCCN..",
      "..NCCCCCCBBCCN..",
      "...NCCCCBBCCN...",
      "....NCCBBCCN....",
      ".....NCBCCN.....",
      "......NBBN......",
      ".......NN.......",
      "................",
      "................",
    ],
  },
  seven: {
    palette: { R: VGA.red, M: VGA.maroon, W: VGA.white },
    rows: [
      "................",
      "................",
      "...WWWWWWWWWW...",
      "...RRRRRRRRRR...",
      "...MMMMMMMMMM...",
      "........RRRRM...",
      "........RRRRM...",
      ".......RRRRM....",
      ".......RRRRM....",
      "......RRRRM.....",
      "......RRRRM.....",
      ".....RRRRM......",
      ".....RRRRM......",
      "....RRRRM.......",
      "....RRRRM.......",
      "................",
    ],
  },
};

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

interface TextOptions {
  family?: "ui" | "display";
  bold?: boolean;
}

export class SlotMachineScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: SlotSceneHooks;
  private readonly session: SlotMachineSession;

  private wall: Phaser.GameObjects.TileSprite | null = null;
  private chromeLayer: Phaser.GameObjects.Container | null = null;
  private machineLayer: Phaser.GameObjects.Container | null = null;
  private symbolLayer: Phaser.GameObjects.Container | null = null;
  private overlayLayer: Phaser.GameObjects.Container | null = null;

  private reelSymbols: Array<Phaser.GameObjects.Container | null> = [null, null, null];
  private reels: SpinSyms = fallbackReels();
  private metricsCache: Metrics | null = null;
  private flashTween: Phaser.Tweens.Tween | null = null;
  private flashedSeq = -1;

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
    this.cameras.main.setBackgroundColor(WALL_DEEP);
    this.wall = this.add
      .tileSprite(
        0,
        0,
        this.scale.width,
        this.scale.height,
        patternTexture(this, "slot-machine-wall", WALL_DEEP, WALL, DITHER.check25, 2),
      )
      .setOrigin(0)
      .setDepth(0);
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
      this.flashTween?.stop();
      this.flashTween = null;
      this.input.keyboard?.removeAllListeners();
      this.wall = null;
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

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.cancelBot();
    this.cancelAnim();
    this.pendingSpin = false;
    this.pendingResult = null;
    this.session.newGame();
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

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    return {
      level: session.levelIndex,
      hint: `Levels 1-${CAMPAIGN_LEVELS} campaign, 101+ endless. Jumps are practice runs.`,
      select: (level) => this.startAt(level),
      next: () => this.startAt(session.levelIndex + 1),
      prev: () => this.startAt(session.levelIndex - 1),
    };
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
    this.wall?.setSize(this.scale.width, this.scale.height);
    const metrics = this.metrics();
    this.metricsCache = metrics;
    const themeIndex = ((this.themeOverride ?? state.level.themeIndex) % THEMES.length + THEMES.length) % THEMES.length;
    const theme = THEMES[themeIndex] ?? THEMES[0];

    this.flashTween?.stop();
    this.flashTween = null;
    this.chromeLayer?.removeAll(true);
    this.machineLayer?.removeAll(true);
    this.symbolLayer?.removeAll(true);
    this.overlayLayer?.removeAll(true);
    this.reelSymbols = [null, null, null];

    if (state.roundId !== this.seenRound) {
      this.seenRound = state.roundId;
      this.flashedSeq = -1;
      this.cancelAnim();
      this.cancelBot();
      this.pendingSpin = false;
      this.reels = fallbackReels();
      this.startToss();
    }

    this.renderMachine(state, theme, metrics);
    this.renderSeats(state, theme, metrics);
    this.renderControls(state, theme, metrics);
    this.renderOverlays(state, metrics);
  }

  /** One text factory so every label snaps to the tested pixel-font steps. */
  private text(
    layer: Phaser.GameObjects.Container,
    x: number,
    y: number,
    value: string,
    size: number,
    color: string,
    originX = 0,
    originY = 0,
    options: TextOptions = {},
  ): Phaser.GameObjects.Text {
    const node = this.add
      .text(Math.round(x), Math.round(y), value, pixelTextStyle(snapTextSize(size), color, options))
      .setOrigin(originX, originY);
    layer.add(node);
    return node;
  }

  /* -------------------------------- machine -------------------------------- */

  private renderMachine(state: SlotRoundState, theme: SlotTheme, metrics: Metrics): void {
    const layer = this.machineLayer;
    if (!layer) return;
    const unit = metrics.unit;
    const x = Math.round(metrics.margin);
    const y = Math.round(metrics.machineTop);
    const width = Math.round(metrics.width - metrics.margin * 2);
    const height = Math.round(metrics.machineBottom - metrics.machineTop);
    if (width < 48 || height < 48) return;
    const accent = snapToPalette(theme.accent);
    const cx = Math.round(metrics.width / 2);

    const g = this.add.graphics();
    layer.add(g);

    /* Cabinet: raised silver OS window with a hard offset shadow. */
    hardShadow(g, x, y, width, height, 3, INK);
    bevelRect(g, x, y, width, height, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });

    const titleH = Math.max(16, Math.min(24, Math.round(20 * unit)));
    pixelRect(g, x + 2, y + 2, width - 4, titleH, NAVY);
    pixelRect(g, x + 2, y + 2, width - 4, 1, NAVY_LIGHT);
    pixelRect(g, x + 2, y + titleH, width - 4, 2, NAVY_DARK);

    /* Marquee: the level's machine name in the window title bar. */
    const marquee = state.level.marquee.toUpperCase();
    this.text(
      layer,
      cx,
      y + 2 + titleH / 2,
      fitText(marquee, Math.floor((width - 60) / 7)),
      titleH >= 20 ? 16 : 12,
      TEXT.white,
      0.5,
      0.5,
      { family: titleH >= 20 ? "display" : "ui" },
    );
    pixelRect(g, x + width - 14, y + 7, 6, 6, accent);
    pixelRect(g, x + width - 14, y + 7, 6, 1, CHROME_LIGHT);

    /* Bulb strip under the title bar, alternating gold and the theme lamp. */
    const lampY = y + titleH + 4;
    for (let index = 0; x + 8 + index * 10 + 4 <= x + width - 8; index += 1) {
      pixelRect(g, x + 8 + index * 10, lampY, 4, 3, index % 2 === 0 ? GOLD : accent);
    }

    /* Reel bay: sunken dark well with a dithered backdrop. */
    const bayPad = Math.round(10 * unit);
    const bayX = x + bayPad;
    const bayW = width - bayPad * 2;
    const bayH = Math.round(metrics.reelSize + 20 * unit);
    const winH = 20;
    const hudH = 18;
    const payH = 16;
    const contentH = bayH + 8 + winH + 6 + hudH + 4 + payH;
    const bodyTop = y + titleH + 10;
    const bodyBottom = y + height - 18;
    const bayY = bodyTop + Math.max(0, Math.floor((bodyBottom - bodyTop - contentH) / 2));

    wellRect(g, bayX, bayY, bayW, bayH, MIX.night, {
      thickness: 2,
      light: MIX.inkMuted,
      dark: INK,
    });
    ditherFill(g, bayX + 2, bayY + 2, bayW - 4, bayH - 4, MIX.night, NAVY_DARK, DITHER.check25, 4);
    pixelRect(g, bayX + 2, bayY + 2, bayW - 4, 2, accent);
    pixelRect(g, bayX + 2, bayY + bayH - 4, bayW - 4, 2, MIX.deepGray);

    /* The help promises a clickable cabinet, so the bay doubles as a spin target. */
    const bayZone = this.add.zone(bayX, bayY, bayW, bayH).setOrigin(0).setInteractive({ useHandCursor: true });
    bayZone.on("pointerdown", () => this.doSpin());
    layer.add(bayZone);

    const gap = Math.round(10 * unit);
    const total = metrics.reelSize * 3 + gap * 2;
    const startX = Math.round((metrics.width - total) / 2);
    const reelY = bayY + Math.round((bayH - metrics.reelSize) / 2);
    const midY = Math.round(reelY + metrics.reelSize / 2);
    const winning = Boolean(state.last && state.last.win > 0 && !this.spinning);

    /* Payline: a hairline through the gaps and arrow markers at both ends. */
    const tri = Math.max(4, Math.round(6 * unit));
    pixelRect(g, startX - tri - 2, midY, total + tri * 2 + 4, 1, GOLD);
    fillPolygon(
      g,
      [
        [startX - tri - 3, midY - tri],
        [startX - tri - 3, midY + tri],
        [startX - 3, midY],
      ],
      GOLD,
    );
    fillPolygon(
      g,
      [
        [startX + total + tri + 3, midY - tri],
        [startX + total + tri + 3, midY + tri],
        [startX + total + 3, midY],
      ],
      GOLD,
    );

    for (const reel of [0, 1, 2] as const) {
      const wx = startX + reel * (metrics.reelSize + gap);
      wellRect(g, wx, reelY, metrics.reelSize, metrics.reelSize, MIX.night, {
        thickness: 2,
        light: MIX.inkMuted,
        dark: INK,
      });
      ditherFill(
        g,
        wx + 2,
        reelY + 2,
        metrics.reelSize - 4,
        metrics.reelSize - 4,
        MIX.night,
        NAVY_DARK,
        DITHER.check25,
        4,
      );
      if (winning) {
        pixelRect(g, wx + 2, reelY + 2, metrics.reelSize - 4, 1, GOLD);
        pixelRect(g, wx + 2, reelY + metrics.reelSize - 3, metrics.reelSize - 4, 1, GOLD);
        pixelRect(g, wx + 2, reelY + 2, 1, metrics.reelSize - 4, GOLD);
        pixelRect(g, wx + metrics.reelSize - 3, reelY + 2, 1, metrics.reelSize - 4, GOLD);
      }

      const cell = this.add.container(wx + metrics.reelSize / 2, reelY + metrics.reelSize / 2);
      this.symbolLayer?.add(cell);
      this.reelSymbols[reel] = cell;
      this.drawSymbol(cell, this.reels[reel] ?? "cherry", 0, 0, metrics.reelSize * 0.7);
    }

    /* Result line: navy plaque with a paper well, like an OS message box. */
    const winY = bayY + bayH + 8;
    const winW = Math.min(bayW - 16, Math.round(300 * unit));
    const winX = Math.round((metrics.width - winW) / 2);
    bevelRect(g, winX, winY, winW, winH, {
      fill: NAVY,
      light: NAVY_LIGHT,
      dark: NAVY_DARK,
      thickness: 2,
    });
    wellRect(g, winX + 3, winY + 3, winW - 6, winH - 6, PAPER, {
      thickness: 1,
      light: PAPER,
      dark: CHROME_DARK,
    });

    const last = state.last;
    let winText = "PLACE YOUR BET";
    let winColor = TEXT.navy;
    if (this.spinning) {
      winText = "SPINNING...";
      winColor = TEXT.muted;
    } else if (last) {
      if (last.win > 0) {
        winText = `WIN +${last.win}  (x${comboMult(last.syms)})`;
        winColor = TEXT.maroon;
      } else {
        winText = "NO WIN";
        winColor = TEXT.muted;
      }
    }
    const winNode = this.text(
      layer,
      cx,
      winY + winH / 2,
      fitText(winText, Math.floor((winW - 16) / 7)),
      12,
      winColor,
      0.5,
      0.5,
      { bold: true },
    );

    /* Credits / bet / payout dashboard in sunken wells. */
    const hudY = winY + winH + 6;
    const hudGap = 4;
    const hudW = Math.floor((bayW - hudGap * 2) / 3);
    const mine = state.seats[this.session.mySeat];
    const payout = last && !this.spinning ? last.win : 0;
    const hudItems: ReadonlyArray<readonly [string, string, string]> = [
      ["CREDIT", String(mine.credits), TEXT.black],
      ["BET", String(mine.bet), TEXT.black],
      ["PAYOUT", payout > 0 ? `+${payout}` : "0", payout > 0 ? TEXT.maroon : TEXT.muted],
    ];
    hudItems.forEach(([label, value, color], index) => {
      const hx = bayX + index * (hudW + hudGap);
      wellRect(g, hx, hudY, hudW, hudH, PAPER, { thickness: 1, light: PAPER, dark: CHROME_DARK });
      const room = Math.max(3, Math.floor((hudW - 10) / 7));
      const valueRoom = Math.min(value.length, Math.max(1, room - 4));
      const short = hudW < 80 ? label.slice(0, 3) : label;
      this.text(
        layer,
        hx + 4,
        hudY + hudH / 2,
        fitText(short, Math.max(1, room - valueRoom - 1)),
        12,
        TEXT.navy,
        0,
        0.5,
      );
      this.text(
        layer,
        hx + hudW - 4,
        hudY + hudH / 2,
        fitText(value, valueRoom),
        12,
        color,
        1,
        0.5,
        { bold: true },
      );
    });

    /* Paytable strip: triple pays, kept short enough to fit the bay. */
    const payY = hudY + hudH + 4;
    wellRect(g, bayX, payY, bayW, payH, MIX.deepOlive, {
      thickness: 1,
      light: GOLD,
      dark: INK,
    });
    this.text(
      layer,
      cx,
      payY + payH / 2,
      fitText("TRIPLE 7 x100  DIAMOND x50  BELL x25  STAR x15", Math.floor((bayW - 12) / 7)),
      12,
      TEXT.gold,
      0.5,
      0.5,
    );

    /* Key legend along the cabinet's bottom edge. */
    this.text(
      layer,
      cx,
      y + height - 7,
      fitText(
        "SPACE SPIN \u00b7 \u2191\u2193 BET \u00b7 1-3 CHIPS \u00b7 M MAX \u00b7 T TURBO \u00b7 V THEME \u00b7 H/C HELP",
        Math.floor((width - 24) / 7),
      ),
      12,
      TEXT.muted,
      0.5,
      1,
    );

    /* Stepped bounce on a winning payout line, once per spin. */
    if (last && last.win > 0 && !this.spinning && last.seq !== this.flashedSeq) {
      this.flashedSeq = last.seq;
      const node = winNode;
      const baseY = node.y;
      this.flashTween = this.tweens.add({
        targets: node,
        y: baseY - 3,
        duration: 360,
        ease: (t: number) => Math.floor(t * 3) / 3,
        yoyo: true,
        onComplete: () => {
          node.y = baseY;
          this.flashTween = null;
        },
      });
    }
  }

  /* --------------------------------- seats --------------------------------- */

  private renderSeats(state: SlotRoundState, theme: SlotTheme, metrics: Metrics): void {
    const layer = this.chromeLayer;
    if (!layer) return;
    const unit = metrics.unit;
    const gap = Math.round(8 * unit);
    const cardWidth = Math.round((metrics.width - metrics.margin * 2 - gap) / 2);
    const cardHeight = Math.round(metrics.seatHeight);
    const accent = snapToPalette(theme.accent);

    for (const seat of [0, 1] as const) {
      const player = state.seats[seat];
      const x = Math.round(metrics.margin + seat * (cardWidth + gap));
      const y = Math.round(metrics.seatTop);
      const mine = seat === this.session.mySeat;
      const active = state.phase === "playing" && state.turn === seat;

      const g = this.add.graphics();
      layer.add(g);
      hardShadow(g, x, y, cardWidth, cardHeight, 2, INK);
      bevelRect(g, x, y, cardWidth, cardHeight, {
        fill: CHROME,
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });

      const titleH = Math.max(14, Math.min(18, Math.round(cardHeight * 0.26)));
      pixelRect(g, x + 2, y + 2, cardWidth - 4, titleH, active ? NAVY : MIX.inkMuted);
      pixelRect(g, x + 2, y + 2, cardWidth - 4, 1, active ? NAVY_LIGHT : SILVER_LIGHT);
      pixelRect(g, x + 6, y + 2 + Math.floor((titleH - 6) / 2), 6, 6, active ? GOLD : mine ? accent : MIX.deepGray);
      this.text(layer, x + 17, y + 2 + titleH / 2, mine ? "YOU" : "BOT", 12, TEXT.white, 0, 0.5, {
        bold: true,
      });
      if (seat === state.firstSeat) {
        this.text(layer, x + cardWidth - 6, y + 2 + titleH / 2, "FIRST", 12, TEXT.gold, 1, 0.5, {
          bold: true,
        });
      }

      const wellX = x + 4;
      const wellY = y + titleH + 4;
      const wellW = cardWidth - 8;
      const wellH = cardHeight - titleH - 8;
      wellRect(g, wellX, wellY, wellW, wellH, PAPER, {
        thickness: 1,
        light: PAPER,
        dark: CHROME_DARK,
      });

      const pad = 4;
      const barH = 4;
      const barY = wellY + wellH - barH - 2;
      const barX = wellX + pad;
      const barW = Math.max(0, wellW - pad * 2);

      if (wellH >= 34) {
        this.text(layer, wellX + pad, wellY + 1, "CREDITS", 12, TEXT.navy);
        this.text(layer, wellX + pad, wellY + 10, String(player.credits), 24, TEXT.black, 0, 0, {
          family: "display",
        });
        this.text(layer, wellX + wellW - pad, wellY + 3, `BET ${player.bet}`, 12, TEXT.black, 1, 0);
        this.text(
          layer,
          wellX + wellW - pad,
          wellY + 16,
          player.bust ? "BUST" : player.done ? "DONE" : `SPINS ${player.spinsLeft}`,
          12,
          player.bust ? TEXT.red : TEXT.muted,
          1,
          0,
        );
      } else {
        this.text(layer, wellX + pad, wellY + 2, `CR ${player.credits}`, 12, TEXT.black, 0, 0, {
          bold: true,
        });
        this.text(
          layer,
          wellX + wellW - pad,
          wellY + 2,
          player.bust ? "BUST" : `B${player.bet} S${player.spinsLeft}`,
          12,
          player.bust ? TEXT.red : TEXT.muted,
          1,
          0,
        );
      }

      if (barW > 8) {
        wellRect(g, barX, barY, barW, barH, SILVER_LIGHT, {
          thickness: 1,
          light: PAPER,
          dark: CHROME_DARK,
        });
        const target = Math.max(1, state.level.target);
        const ratio = Math.max(0, Math.min(1, player.credits / target));
        const segments = Math.max(4, Math.min(12, Math.floor(barW / 10)));
        const segmentW = Math.floor((barW - 2) / segments);
        const filled = Math.round(ratio * segments);
        for (let index = 0; index < Math.min(segments, filled); index += 1) {
          pixelRect(
            g,
            barX + 1 + index * segmentW,
            barY + 1,
            Math.max(1, segmentW - 1),
            barH - 2,
            ratio >= 1 ? VGA.green : NAVY,
          );
        }
      }
    }
  }

  /* -------------------------------- controls -------------------------------- */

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

    /* Control deck: a second OS panel carrying the chunky buttons. */
    const deck = this.add.graphics();
    layer.add(deck);
    const deckX = Math.round(metrics.margin);
    const deckY = Math.round(metrics.controlsTop + 1);
    const deckW = Math.round(metrics.width - metrics.margin * 2);
    const deckH = Math.round(metrics.height - metrics.controlsTop - 3);
    bevelRect(deck, deckX, deckY, deckW, deckH, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    pixelRect(deck, deckX + deckW - 10, deckY + 4, 6, 6, snapToPalette(theme.accent));

    let x = metrics.margin + gap;

    this.button(layer, x, y1, stepWidth, height, "\u2212", () => this.session.betStep(-1), {
      enabled: playing,
      size: 15 * unit,
    });
    x += stepWidth + gap;

    const betWidth = 56 * unit;
    this.box(layer, x, y1, betWidth, height, `BET ${player.bet}`);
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
      this.spinning ? "SPINNING..." : "SPIN",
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

  /* -------------------------------- overlays -------------------------------- */

  private renderOverlays(state: SlotRoundState, metrics: Metrics): void {
    const layer = this.overlayLayer;
    if (!layer) return;
    const unit = metrics.unit;

    if (this.tossActive) {
      const width = Math.max(260, Math.min(metrics.width - metrics.margin * 2, Math.round(340 * unit)));
      const height = Math.max(66, Math.round(66 * unit));
      const x = Math.round((metrics.width - width) / 2);
      const y = Math.round(
        metrics.machineTop + (metrics.machineBottom - metrics.machineTop) / 2 - height / 2,
      );
      const titleH = 16;
      const g = this.add.graphics();
      layer.add(g);
      hardShadow(g, x, y, width, height, 3, INK);
      bevelRect(g, x, y, width, height, {
        fill: CHROME,
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
      pixelRect(g, x + 2, y + 2, width - 4, titleH, NAVY);
      pixelRect(g, x + 2, y + 2, width - 4, 1, NAVY_LIGHT);
      this.text(layer, x + width / 2, y + 2 + titleH / 2, "COIN TOSS", 12, TEXT.white, 0.5, 0.5, {
        bold: true,
      });

      const wellX = x + 4;
      const wellY = y + titleH + 4;
      const wellW = width - 8;
      const wellH = height - titleH - 8;
      wellRect(g, wellX, wellY, wellW, wellH, PAPER, {
        thickness: 1,
        light: PAPER,
        dark: CHROME_DARK,
      });

      const coinX = wellX + 18;
      const coinY = Math.round(wellY + wellH / 2);
      pixelEllipse(g, coinX, coinY, 9, 9, GOLD);
      pixelEllipseOutline(g, coinX, coinY, 9, 9, VGA.olive, 2);
      this.text(layer, coinX, coinY, "1", 12, TEXT.maroon, 0.5, 0.5, { bold: true });

      const first = state.firstSeat === this.session.mySeat ? "You go first" : "Bot goes first";
      const seatName = this.session.mySeat === 0 ? "P1" : "P2";
      this.text(layer, wellX + 36, wellY + 4, first, 14, TEXT.navy, 0, 0, { bold: true });
      this.text(
        layer,
        wellX + 36,
        wellY + 20,
        fitText(`Your seat: ${seatName} \u00b7 seats swap each round`, Math.floor((wellW - 44) / 7)),
        12,
        TEXT.muted,
      );
    }

    if (this.toastText) {
      const width = Math.min(
        metrics.width - metrics.margin * 2,
        Math.max(140, this.toastText.length * 7 + 36),
      );
      const height = 22;
      const x = Math.round((metrics.width - width) / 2);
      const y = Math.round(metrics.machineBottom - height - 8 * unit);
      const g = this.add.graphics();
      layer.add(g);
      hardShadow(g, x, y, width, height, 2, INK);
      bevelRect(g, x, y, width, height, {
        fill: CHROME,
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
      pixelRect(g, x + 5, y + 8, 6, 6, GOLD);
      pixelRect(g, x + 5, y + 8, 6, 1, CHROME_LIGHT);
      this.text(
        layer,
        x + width / 2 + 5,
        y + height / 2,
        fitText(this.toastText, Math.floor((width - 28) / 7)),
        12,
        TEXT.black,
        0.5,
        0.5,
        { bold: true },
      );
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
  ): void {
    const g = this.add.graphics();
    layer.add(g);
    const px = Math.round(x);
    const py = Math.round(y);
    const w = Math.max(4, Math.round(width));
    const h = Math.max(4, Math.round(height));
    wellRect(g, px, py, w, h, PAPER, { thickness: 2, light: PAPER, dark: CHROME_DARK });
    this.text(
      layer,
      px + w / 2,
      py + h / 2,
      fitText(text, Math.max(3, Math.floor((w - 8) / 7))),
      12,
      TEXT.navy,
      0.5,
      0.5,
      { bold: true },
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
  ): Phaser.GameObjects.Text {
    const enabled = options.enabled ?? true;
    const variant = options.variant ?? "ghost";
    const g = this.add.graphics();
    layer.add(g);
    const px = Math.round(x);
    const py = Math.round(y);
    const w = Math.max(4, Math.round(width));
    const h = Math.max(4, Math.round(height));

    if (variant === "primary") {
      bevelRect(g, px, py, w, h, {
        fill: enabled ? NAVY : CHROME,
        light: enabled ? NAVY_LIGHT : CHROME_LIGHT,
        dark: enabled ? NAVY_DARK : CHROME_DARK,
        thickness: 2,
      });
      if (enabled) {
        bevelRect(g, px + 3, py + 3, w - 6, h - 6, {
          raised: false,
          fill: NAVY,
          light: NAVY_DARK,
          dark: NAVY_LIGHT,
          thickness: 1,
        });
      }
    } else if (variant === "soft") {
      wellRect(g, px, py, w, h, PAPER, { thickness: 2, light: CHROME_LIGHT, dark: CHROME_DARK });
      pixelRect(g, px + 3, py + 3, w - 6, 2, NAVY);
    } else {
      bevelRect(g, px, py, w, h, {
        fill: enabled ? CHROME : SILVER_LIGHT,
        light: enabled ? CHROME_LIGHT : CHROME,
        dark: CHROME_DARK,
        thickness: 2,
      });
      if (enabled) pixelRect(g, px + 2, py + 2, w - 4, 1, CHROME_LIGHT);
    }

    const color =
      !enabled ? TEXT.muted : variant === "primary" ? TEXT.white : variant === "soft" ? TEXT.navy : TEXT.black;
    const node = this.text(
      layer,
      px + w / 2,
      py + h / 2,
      fitText(label, Math.max(3, Math.floor((w - 8) / 7))),
      options.size ?? 12,
      color,
      0.5,
      0.5,
      { bold: true },
    );
    if (!enabled) node.setAlpha(0.6);
    else {
      const zone = this.add.zone(px, py, w, h).setOrigin(0).setInteractive({ useHandCursor: true });
      zone.on("pointerdown", onClick);
      layer.add(zone);
    }
    return node;
  }

  /* -------------------------------- symbols -------------------------------- */

  private drawSymbol(
    container: Phaser.GameObjects.Container,
    id: SymbolId,
    x: number,
    y: number,
    size: number,
  ): void {
    const art = SYMBOL_ART[id];
    const g = this.add.graphics();
    container.add(g);
    const scale = Math.max(1, Math.min(5, integerScale(size / 16)));
    stampSprite(g, art.rows, art.palette, x, y, scale);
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

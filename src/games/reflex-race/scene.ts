/*
 * Phaser view for Reflex Race. Round generation, bot timing and match state
 * live in logic.ts/session.ts; this file draws the prompt card, signal lamps,
 * target grid, timing meter and status bar as a retro OS arcade cabinet, and
 * turns pointer, keyboard and touch-pad input into taps.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import { createAudioContext } from "../../core/audio/unlock";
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
  pixelEllipse,
  pixelRect,
  pixelTextStyle,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import { clamp, shapeName, type CardSpec } from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { type CheatKey, type MatchResult, type SfxName, ReflexRaceSession, levelLabel } from "./session";

const C = cartridge("reflex-race");

/* Dark arena and silver chrome, all on the VGA palette. */
const ARENA = MIX.night;
const ARENA_DOT = MIX.deepNavy;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const INK = VGA.black;
const PAPER = VGA.white;
const WELL = MIX.deepNavy;
const LABEL = MIX.inkMuted;

/*
 * The Okabe-Ito attribute colours remapped onto the bright VGA set: five
 * distinct hues that stay readable on the dark wells. Shape geometry carries
 * the same information, so the remap never hides an answer.
 */
const TARGET_COLORS: readonly number[] = [VGA.cyan, VGA.yellow, VGA.lime, VGA.magenta, VGA.red];

/* Names of the remapped VGA colours, so the prompt never says "Orange" over a
 * yellow shape. Indexed like TARGET_COLORS. */
const TARGET_COLOR_NAMES = ["Cyan", "Yellow", "Lime", "Magenta", "Red"] as const;

function targetColor(index: number): number {
  const size = TARGET_COLORS.length;
  return TARGET_COLORS[((index % size) + size) % size] ?? VGA.cyan;
}

function targetColorName(index: number): string {
  const size = TARGET_COLOR_NAMES.length;
  return TARGET_COLOR_NAMES[((index % size) + size) % size] ?? "Cyan";
}

function prefersReducedMotion(): boolean {
  try {
    return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

/* Title-bar crosshair, stamped at 2x into a 16x16 pixel icon. */
const TARGET_ICON = [
  "..WWWW..",
  ".W....W.",
  "W..CC..W",
  "W.CCCC.W",
  "W.CCCC.W",
  "W..CC..W",
  ".W....W.",
  "..WWWW..",
] as const;

const SIGNAL_LAMPS: ReadonlyArray<readonly [bright: number, dark: number]> = [
  [VGA.red, MIX.deepMaroon],
  [VGA.yellow, MIX.deepOlive],
  [VGA.lime, MIX.deepGreen],
];

const DESIGN_W = 640;
const DESIGN_H = 700;
const CARD_X = 40;
const CARD_Y = 20;
const CARD_W = 560;
const CARD_H = 112;
const GRID_X = 40;
const GRID_Y = 148;
const GRID_W = 560;
const GRID_H = 420;
const TIMER_X = 40;
const TIMER_Y = 584;
const TIMER_W = 560;
const TIMER_H = 40;
const TIMER_WELL_X = TIMER_X + 86;
const TIMER_WELL_Y = TIMER_Y + 8;
const TIMER_WELL_W = TIMER_W - 94;
const TIMER_WELL_H = 24;
const SEG_COUNT = 28;
const SEG_X = TIMER_WELL_X + 6;
const SEG_Y = TIMER_WELL_Y + 3;
const SEG_PITCH = 16;
const SEG_W = 12;
const SEG_H = 18;
const STATUS_Y = 632;
const STATUS_H = 36;
const STATUS_TEXT_Y = STATUS_Y + STATUS_H / 2;

const BACKDROP_TEXTURE = "reflex-race-backdrop";
const ARENA_TEXTURE = "reflex-race-arena";

const SHAPE_PATHS = [
  '<circle cx="50" cy="50" r="34"/>',
  '<rect x="17" y="17" width="66" height="66"/>',
  '<path d="M50 13 87 84H13Z"/>',
  '<path d="M50 10 90 50 50 90 10 50Z"/>',
  '<path d="M50 8 61.8 38.4 94 40.2 69 60.6 77.4 92 50 73.8 22.6 92 31 60.6 6 40.2 38.2 38.4Z"/>',
] as const;

/** Inline SVG for the help tutorial; colors and paths are constants. */
export function shapeSvg(shape: number, colorHex: string): string {
  const index = clamp(Math.trunc(shape), 0, SHAPE_PATHS.length - 1);
  return (
    '<svg viewBox="0 0 100 100" width="100%" height="100%" aria-hidden="true" focusable="false">' +
    `<g fill="${colorHex}" stroke="#000000" stroke-width="4" stroke-linejoin="round">${SHAPE_PATHS[index] ?? ""}</g>` +
    "</svg>"
  );
}

export interface ReflexRaceSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

interface ObjectNode {
  index: number;
  container: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Rectangle;
  mark: Phaser.GameObjects.Graphics;
}

interface GridMetrics {
  left: number;
  top: number;
  cellW: number;
  cellH: number;
  gap: number;
}

export class ReflexRaceScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: ReflexRaceSceneHooks;
  private readonly session: ReflexRaceSession;

  private world: Phaser.GameObjects.Container | null = null;
  private backdropTile: Phaser.GameObjects.TileSprite | null = null;
  private arenaTile: Phaser.GameObjects.TileSprite | null = null;
  private chromeLayer: Phaser.GameObjects.Graphics | null = null;
  private cardLayer: Phaser.GameObjects.Container | null = null;
  private gridLayer: Phaser.GameObjects.Container | null = null;
  private selectionLayer: Phaser.GameObjects.Graphics | null = null;
  private timerLayer: Phaser.GameObjects.Graphics | null = null;
  private statusLabel: Phaser.GameObjects.Text | null = null;
  private scoreLabel: Phaser.GameObjects.Text | null = null;
  private secondsLabel: Phaser.GameObjects.Text | null = null;
  private timeoutStamp: Phaser.GameObjects.Text | null = null;
  private roundWasActive = true;
  private lastSeconds = "";
  private lastScores: [number, number] = [0, 0];
  private readonly reducedMotion = prefersReducedMotion();

  private readonly objectNodes: ObjectNode[] = [];
  private metrics: GridMetrics = { left: 0, top: 0, cellW: 0, cellH: 0, gap: 12 };
  private selected = 0;
  private renderedToken = "";
  private padVisible = false;
  private hudAccumulator = 0;
  private resultTimer: Phaser.Time.TimerEvent | null = null;
  private resultPending: MatchResult | null = null;
  private audio: AudioContext | null = null;
  private lastStatus = "";

  constructor(shell: GameShell, hooks: ReflexRaceSceneHooks) {
    super("reflex-race");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new ReflexRaceSession({
      onHud: () => this.updateHud(),
      onMatchEnd: (result) => this.handleMatchEnd(result),
      onSfx: (name) => this.playSfx(name),
      onFeedback: (seat, index, correct) => this.showFeedback(seat, index, correct),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(ARENA);

    this.backdropTile = this.add
      .tileSprite(
        0,
        0,
        DESIGN_W,
        DESIGN_H,
        patternTexture(this, BACKDROP_TEXTURE, ARENA, ARENA_DOT, DITHER.check25, 4),
      )
      .setOrigin(0, 0);
    this.arenaTile = this.add
      .tileSprite(
        GRID_X,
        GRID_Y,
        GRID_W,
        GRID_H,
        patternTexture(this, ARENA_TEXTURE, ARENA, ARENA_DOT, DITHER.check25, 4),
      )
      .setOrigin(0, 0);

    this.chromeLayer = this.add.graphics();
    this.cardLayer = this.add.container(0, 0);
    this.gridLayer = this.add.container(0, 0);
    this.selectionLayer = this.add.graphics();
    this.timerLayer = this.add.graphics();
    this.statusLabel = this.add
      .text(DESIGN_W / 2, STATUS_TEXT_Y, "", pixelTextStyle(16, hex(INK), { bold: true }))
      .setOrigin(0.5);
    const timerLabel = this.add
      .text(TIMER_X + 10, TIMER_Y + TIMER_H / 2, "TIME", pixelTextStyle(12, hex(INK), { bold: true }))
      .setOrigin(0, 0.5);
    this.secondsLabel = this.add
      .text(TIMER_X + 78, TIMER_Y + TIMER_H / 2, "--", pixelTextStyle(14, hex(INK), { bold: true }))
      .setOrigin(1, 0.5);
    this.scoreLabel = this.add
      .text(CARD_X + CARD_W - 12, CARD_Y + 15, "", pixelTextStyle(12, hex(VGA.white), { bold: true }))
      .setOrigin(1, 0.5);

    this.world = this.add.container(0, 0, [
      this.backdropTile,
      this.arenaTile,
      this.chromeLayer,
      this.cardLayer,
      this.gridLayer,
      this.selectionLayer,
      this.timerLayer,
      timerLabel,
      this.secondsLabel,
      this.statusLabel,
      this.scoreLabel,
    ]);

    this.drawChrome();

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);

    this.layout();
    this.syncRound();
    this.updateHud();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.handleShutdown, this);

    if (!this.session.seenHelp) {
      this.session.markHelpSeen();
      this.hooks.onHelp();
    }
  }

  update(_time: number, delta: number): void {
    this.pollPad();
    if (!this.frozen()) this.session.advance(delta);
    if (
      this.roundWasActive &&
      !this.session.roundActive &&
      this.session.lastResult?.reason === "timeout"
    ) {
      this.showTimeoutStamp();
    }
    this.roundWasActive = this.session.roundActive;
    this.syncRound();
    this.drawTimer();
    this.drawSelection();
    this.updateStatus();
    this.hudAccumulator += delta;
    if (this.hudAccumulator >= 100) {
      this.hudAccumulator = 0;
      this.updateHud();
    }
  }

  /* ------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    this.session.setPaused(paused);
    if (paused) {
      if (this.scene.isActive()) this.scene.pause();
    } else if (this.scene.isPaused()) {
      this.scene.resume();
    }
  }

  restartMatch(): void {
    this.closeDialogs();
    this.cancelResult();
    this.shell.setPaused(false);
    this.session.restart();
    this.resetView();
  }

  nextLevel(): void {
    this.closeDialogs();
    this.cancelResult();
    this.shell.setPaused(false);
    this.session.next();
    this.resetView();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.closeDialogs();
    this.cancelResult();
    this.shell.setPaused(false);
    this.session.load(Math.max(1, Math.floor(index)));
    this.session.cheated = true;
    this.resetView();
  }

  /** Pause menu: wipe progress and start the campaign over. */
  newGame(): void {
    this.closeDialogs();
    this.cancelResult();
    this.shell.setPaused(false);
    this.session.newGame();
    this.resetView();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    return {
      level: session.levelIndex,
      hint: `Levels 1-${CAMPAIGN_LEVELS}, 101+ endless. Jumps are practice runs.`,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
  }

  cheatEnabled(key: CheatKey): boolean {
    return this.session.cheatEnabled(key);
  }

  get soundEnabled(): boolean {
    return this.session.soundOn;
  }

  get vibrationEnabled(): boolean {
    return this.session.vibrationOn;
  }

  toggleCheat(key: CheatKey): boolean {
    const on = this.session.toggleCheat(key);
    this.drawSelection();
    this.updateHud();
    return on;
  }

  toggleSound(): boolean {
    const on = this.session.toggleSound();
    if (on) this.playSfx("tick");
    return on;
  }

  toggleVibration(): boolean {
    const on = this.session.toggleVibration();
    if (on) this.buzz(30);
    return on;
  }

  markHelpSeen(): void {
    this.session.markHelpSeen();
  }

  /* ------------------------------- lifecycle -------------------------------- */

  private frozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen();
  }

  private handleShutdown(): void {
    this.scale.off("resize", this.layout, this);
    this.input.keyboard?.off("keydown", this.handleKeyDown, this);
    this.resultTimer?.remove(false);
    this.resultTimer = null;
    const audio = this.audio;
    this.audio = null;
    if (audio) void audio.close().catch(() => undefined);
  }

  private layout(): void {
    const { width, height } = this.scale;
    const padReserve = this.padVisible ? Math.min(180, height * 0.3) : 0;
    const usableHeight = Math.max(160, height - padReserve);
    const scale = clamp(
      Math.min((width - 16) / DESIGN_W, (usableHeight - 16) / DESIGN_H),
      0.1,
      2.4,
    );
    const offsetX = (width - DESIGN_W * scale) / 2;
    const offsetY = (usableHeight - DESIGN_H * scale) / 2;
    this.world?.setPosition(offsetX, offsetY).setScale(scale);
  }

  private resetView(): void {
    this.renderedToken = "";
    this.syncRound();
    this.updateHud();
  }

  /* --------------------------------- input ---------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKeyDown, this);
  }

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) {
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (/^[1-9]$/.test(event.key)) {
      if (this.frozen()) return;
      event.preventDefault();
      this.tapIndex(Number(event.key) - 1);
      return;
    }
    switch (event.code) {
      case "KeyH":
        event.preventDefault();
        this.toggleHelp();
        break;
      case "KeyC":
        event.preventDefault();
        this.toggleCheats();
        break;
      case "KeyR":
        event.preventDefault();
        this.restartMatch();
        break;
      default:
        break;
    }
  };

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
    this.shell.hideDialog("help");
    this.hooks.onCheats();
  }

  private pollPad(): void {
    if (this.frozen()) {
      for (const control of ["left", "right", "up", "down", "tap"]) {
        this.shell.consumePress(0, control);
      }
      return;
    }
    if (this.shell.consumePress(0, "left")) this.moveSelection(-1);
    if (this.shell.consumePress(0, "right")) this.moveSelection(1);
    if (this.shell.consumePress(0, "up")) this.moveSelection(-3);
    if (this.shell.consumePress(0, "down")) this.moveSelection(3);
    if (this.shell.consumePress(0, "tap")) this.tapIndex(this.selected);
  }

  private moveSelection(delta: number): void {
    const size = this.session.objects.length;
    if (size === 0) return;
    const col = this.selected % 3;
    let next = this.selected;
    if (delta === -1 && col > 0) next = this.selected - 1;
    else if (delta === 1 && col < 2 && this.selected + 1 < size) next = this.selected + 1;
    else if (delta === -3 && this.selected >= 3) next = this.selected - 3;
    else if (delta === 3 && this.selected + 3 < size) next = this.selected + 3;
    this.selected = clamp(next, 0, size - 1);
    this.drawSelection();
  }

  private tapIndex(index: number): void {
    if (index < 0 || index >= this.session.objects.length) return;
    this.selected = index;
    this.session.tap(index);
    this.drawSelection();
  }

  /* -------------------------------- rendering ------------------------------- */

  private syncRound(): void {
    const token = `${this.session.levelIndex}:${this.session.roundNo}`;
    if (token === this.renderedToken) return;
    this.renderedToken = token;
    this.selected = 0;
    this.renderCard();
    this.buildObjects();
    this.drawSelection();
    this.drawTimer();
    this.updateStatus();
  }

  private drawChrome(): void {
    const g = this.chromeLayer;
    if (!g) return;
    g.clear();

    // Target grid window: silver frame around a sunken dithered arena.
    hardShadow(g, GRID_X - 6, GRID_Y - 6, GRID_W + 16, GRID_H + 16, 3);
    bevelRect(g, GRID_X - 8, GRID_Y - 8, GRID_W + 16, GRID_H + 16, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    bevelRect(g, GRID_X, GRID_Y, GRID_W, GRID_H, {
      raised: false,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });

    // Timing meter toolbar with its sunken segment well.
    bevelRect(g, TIMER_X, TIMER_Y, TIMER_W, TIMER_H, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    wellRect(g, TIMER_WELL_X, TIMER_WELL_Y, TIMER_WELL_W, TIMER_WELL_H, PAPER, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 1,
    });

    // Status readout.
    bevelRect(g, TIMER_X, STATUS_Y, TIMER_W, STATUS_H, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    wellRect(g, TIMER_X + 6, STATUS_Y + 6, TIMER_W - 12, STATUS_H - 12, PAPER, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 1,
    });
  }

  private renderCard(): void {
    const layer = this.cardLayer;
    if (!layer) return;
    layer.removeAll(true);

    const card: CardSpec | null = this.session.card;
    const isMatch = this.session.isMatch;
    const g = this.add.graphics();

    hardShadow(g, CARD_X + 2, CARD_Y + 2, CARD_W, CARD_H, 2);
    bevelRect(g, CARD_X, CARD_Y, CARD_W, CARD_H, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    pixelRect(g, CARD_X + 4, CARD_Y + 4, CARD_W - 8, 22, VGA.navy);
    stampSprite(g, TARGET_ICON, { W: VGA.white, C: VGA.cyan }, CARD_X + 18, CARD_Y + 15, 2);
    wellRect(g, CARD_X + 12, CARD_Y + 32, 68, 68, WELL, {
      light: VGA.gray,
      dark: INK,
      thickness: 2,
    });
    this.drawSignal(g, CARD_X + CARD_W - 124, CARD_Y + 30, isMatch ? "go" : "stop");

    layer.add(g);

    const title = this.add
      .text(
        CARD_X + 40,
        CARD_Y + 15,
        `ROUND ${this.session.roundNo}`,
        pixelTextStyle(12, hex(VGA.white), { bold: true }),
      )
      .setOrigin(0, 0.5);
    layer.add(title);
    if (!card) return;

    const shape = this.add.graphics();
    this.drawTarget(shape, card.shape, CARD_X + 46, CARD_Y + 66, 52, targetColor(card.color));

    const label = this.add.text(
      CARD_X + 96,
      CARD_Y + 40,
      `${targetColorName(card.color)} ${shapeName(card.shape).toLowerCase()}`,
      pixelTextStyle(16, hex(INK), { bold: true }),
    );
    const hint = this.add.text(
      CARD_X + 96,
      CARD_Y + 64,
      isMatch ? "Tap the shape with both" : "Tap the shape with neither",
      pixelTextStyle(14, hex(LABEL)),
    );
    const caption = this.add
      .text(
        CARD_X + CARD_W - 72,
        CARD_Y + 76,
        isMatch ? "MATCH" : "ODD ONE",
        pixelTextStyle(12, hex(INK), { bold: true }),
      )
      .setOrigin(0.5, 0);

    layer.add([shape, label, hint, caption]);
  }

  private drawSignal(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    state: "go" | "stop" | "wait",
  ): void {
    bevelRect(g, x, y, 104, 40, {
      fill: MIX.deepGray,
      light: VGA.gray,
      dark: INK,
      thickness: 2,
    });
    const lit = state === "stop" ? 0 : state === "wait" ? 1 : 2;
    SIGNAL_LAMPS.forEach(([bright, dark], index) => {
      const lx = x + 8 + index * 32;
      pixelRect(g, lx - 2, y + 6, 28, 28, INK);
      pixelRect(g, lx, y + 8, 24, 24, index === lit ? bright : dark);
      if (index === lit) pixelRect(g, lx + 3, y + 11, 7, 4, VGA.white);
    });
  }

  /** Chunky stamped target: black silhouette with the colour inset on top. */
  private drawTarget(
    g: Phaser.GameObjects.Graphics,
    shape: number,
    x: number,
    y: number,
    size: number,
    color: number,
  ): void {
    const half = Math.max(6, Math.round(size / 2));
    const kind = ((Math.trunc(shape) % 5) + 5) % 5;
    const edge = Math.max(2, Math.round(size * 0.06));

    if (kind === 0) {
      pixelEllipse(g, x, y, half, half, INK);
      pixelEllipse(g, x, y, half - edge, half - edge, color);
      pixelRect(g, x - Math.round(half * 0.45), y - Math.round(half * 0.45), 3, 2, VGA.white);
      return;
    }
    if (kind === 1) {
      pixelRect(g, x - half, y - half, half * 2, half * 2, INK);
      pixelRect(g, x - half + edge, y - half + edge, (half - edge) * 2, (half - edge) * 2, color);
      pixelRect(g, x - half + edge, y - half + edge, Math.max(2, half - edge), 2, VGA.white);
      return;
    }
    fillPolygon(g, this.targetPoints(kind, x, y, half), INK);
    fillPolygon(g, this.targetPoints(kind, x, y, half - edge), color);
    pixelRect(g, x - 1, y - Math.round(half * 0.5), 2, 2, VGA.white);
  }

  private targetPoints(kind: number, x: number, y: number, radius: number): Array<[number, number]> {
    if (kind === 2) {
      return [
        [x, y - radius],
        [x + radius, y + radius],
        [x - radius, y + radius],
      ];
    }
    if (kind === 3) {
      return [
        [x, y - radius],
        [x + radius, y],
        [x, y + radius],
        [x - radius, y],
      ];
    }
    const points: Array<[number, number]> = [];
    for (let index = 0; index < 10; index += 1) {
      const angle = -Math.PI / 2 + (index * Math.PI) / 5;
      const length = index % 2 === 0 ? radius : radius * 0.45;
      points.push([x + Math.cos(angle) * length, y + Math.sin(angle) * length]);
    }
    return points;
  }

  private buildObjects(): void {
    const layer = this.gridLayer;
    if (!layer) return;
    layer.removeAll(true);
    this.objectNodes.length = 0;

    const size = this.session.objects.length;
    if (size === 0) {
      const empty = this.add
        .text(
          GRID_X + GRID_W / 2,
          GRID_Y + GRID_H / 2,
          "GET READY",
          pixelTextStyle(16, hex(VGA.silver), { bold: true }),
        )
        .setOrigin(0.5);
      layer.add(empty);
      return;
    }

    const rows = Math.ceil(size / 3);
    const gap = 12;
    const cellW = 2 * Math.floor((GRID_W - gap * 2) / 6);
    const cellH = Math.min(168, 2 * Math.floor((GRID_H - gap * (rows - 1)) / (rows * 2)));
    const totalW = cellW * 3 + gap * 2;
    const totalH = rows * cellH + (rows - 1) * gap;
    this.metrics = {
      left: GRID_X + Math.floor((GRID_W - totalW) / 2),
      top: GRID_Y + Math.floor((GRID_H - totalH) / 2),
      cellW,
      cellH,
      gap,
    };

    const wellW = cellW - 8;
    const wellH = cellH - 8;

    for (let index = 0; index < size; index += 1) {
      const center = this.cellCenter(index);
      const entry = this.session.objects[index];

      const well = this.add.graphics();
      wellRect(well, -wellW / 2, -wellH / 2, wellW, wellH, WELL, {
        light: VGA.gray,
        dark: INK,
        thickness: 2,
      });

      const bg = this.add.rectangle(0, 0, wellW - 4, wellH - 4, WELL, 0);
      bg.setInteractive({ useHandCursor: true });
      bg.on("pointerdown", () => this.tapIndex(index));
      bg.on("pointerover", () => bg.setFillStyle(VGA.navy, 1));
      bg.on("pointerout", () => bg.setFillStyle(WELL, 0));

      const shape = this.add.graphics();
      if (entry) {
        this.drawTarget(
          shape,
          entry.shape,
          0,
          -2,
          Math.round(Math.min(wellW, wellH) * 0.46),
          targetColor(entry.color),
        );
      }

      const mark = this.add.graphics();

      const key = this.add
        .text(wellW / 2 - 6, wellH / 2 - 6, String(index + 1), {
          ...pixelTextStyle(14, hex(VGA.white), { bold: true }),
          backgroundColor: hex(INK),
          padding: { left: 4, right: 4, top: 1, bottom: 1 },
        })
        .setOrigin(1, 1);

      const container = this.add.container(center.x, center.y, [well, bg, shape, mark, key]);
      layer.add(container);
      this.objectNodes.push({ index, container, bg, mark });
    }
  }

  private cellCenter(index: number): { x: number; y: number } {
    const col = index % 3;
    const row = Math.floor(index / 3);
    const { left, top, cellW, cellH, gap } = this.metrics;
    return {
      x: left + col * (cellW + gap) + cellW / 2,
      y: top + row * (cellH + gap) + cellH / 2,
    };
  }

  private cellRect(index: number): { x: number; y: number; w: number; h: number } {
    const center = this.cellCenter(index);
    const w = this.metrics.cellW - 8;
    const h = this.metrics.cellH - 8;
    return {
      x: Math.round(center.x - w / 2),
      y: Math.round(center.y - h / 2),
      w,
      h,
    };
  }

  private drawSelection(): void {
    const graphics = this.selectionLayer;
    if (!graphics) return;
    graphics.clear();
    if (this.objectNodes.length === 0) return;
    const rect = this.cellRect(this.selected);
    this.drawDashedFrame(graphics, rect.x - 4, rect.y - 4, rect.w + 8, rect.h + 8, PAPER, 2);
    if (this.session.cheatEnabled("reveal") && this.session.answerIndex >= 0) {
      const answer = this.cellRect(this.session.answerIndex);
      this.drawFrame(graphics, answer.x - 8, answer.y - 8, answer.w + 16, answer.h + 16, C.reward, 2);
      const corners: ReadonlyArray<readonly [number, number]> = [
        [answer.x - 8, answer.y - 8],
        [answer.x + answer.w + 8, answer.y - 8],
        [answer.x - 8, answer.y + answer.h + 8],
        [answer.x + answer.w + 8, answer.y + answer.h + 8],
      ];
      for (const [cx, cy] of corners) pixelRect(graphics, cx - 3, cy - 3, 6, 6, C.reward);
    }
  }

  private drawFrame(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    color: number,
    thickness: number,
  ): void {
    const t = Math.max(1, Math.round(thickness));
    pixelRect(g, x, y, w, t, color);
    pixelRect(g, x, y + h - t, w, t, color);
    pixelRect(g, x, y, t, h, color);
    pixelRect(g, x + w - t, y, t, h, color);
  }

  /** Dashed focus ring: keyboard/touch selection, never a success colour. */
  private drawDashedFrame(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    color: number,
    thickness: number,
  ): void {
    const t = Math.max(1, Math.round(thickness));
    const dash = 4;
    const step = dash * 2;
    for (let dx = 0; dx < w; dx += step) {
      const len = Math.min(dash, w - dx);
      pixelRect(g, x + dx, y, len, t, color);
      pixelRect(g, x + dx, y + h - t, len, t, color);
    }
    for (let dy = 0; dy < h; dy += step) {
      const len = Math.min(dash, h - dy);
      pixelRect(g, x, y + dy, t, len, color);
      pixelRect(g, x + w - t, y + dy, t, len, color);
    }
  }

  private drawTimer(): void {
    const g = this.timerLayer;
    if (!g) return;
    g.clear();
    const ratio = this.session.roundActive ? this.session.timerRatio : 0;
    const filled = Math.round(ratio * SEG_COUNT);
    const color = ratio === 0 ? VGA.navy : ratio < 0.28 ? VGA.red : ratio < 0.55 ? VGA.olive : VGA.navy;
    for (let segment = 0; segment < SEG_COUNT; segment += 1) {
      pixelRect(
        g,
        SEG_X + segment * SEG_PITCH,
        SEG_Y,
        SEG_W,
        SEG_H,
        segment < filled ? color : MIX.silverLight,
      );
    }
    const seconds = this.session.roundActive ? (this.session.roundLeft / 1000).toFixed(1) : "--";
    if (seconds !== this.lastSeconds) {
      this.lastSeconds = seconds;
      this.secondsLabel?.setText(seconds);
    }
  }

  private updateStatus(): void {
    const text = this.session.statusText();
    if (text === this.lastStatus) return;
    this.lastStatus = text;
    this.statusLabel?.setText(text);
  }

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip("level", levelLabel(session.levelIndex));
    this.shell.setChip("you", String(session.scores[0]));
    this.shell.setChip("bot", String(session.scores[1]));
    this.shell.setChip("target", String(session.target));
    this.shell.setChip("round", session.card ? (session.isMatch ? "MATCH" : "NO MATCH") : "-");
    this.shell.setChip("best", levelLabel(session.unlocked));
    this.shell.setChip("status", session.statusText());

    const label = this.scoreLabel;
    if (label) {
      const sudden = session.suddenDeath ? " \u00b7 SUDDEN" : "";
      label.setText(
        `YOU ${session.scores[0]} : ${session.scores[1]} BOT \u00b7 TO ${session.target}${sudden}`,
      );
      const [prevYou, prevBot] = this.lastScores;
      if (session.scores[0] !== prevYou || session.scores[1] !== prevBot) {
        const flash =
          session.scores[0] > prevYou ? VGA.lime : session.scores[1] > prevBot ? VGA.yellow : VGA.white;
        label.setColor(hex(flash));
        this.time.delayedCall(450, () => label.setColor(hex(VGA.white)));
      }
      this.lastScores = [session.scores[0], session.scores[1]];
    }
  }

  private showFeedback(seat: 0 | 1, index: number, correct: boolean): void {
    const node = this.objectNodes[index];
    if (!node) return;
    const color = correct ? (seat === 0 ? VGA.lime : VGA.yellow) : VGA.red;
    this.drawMark(node, color);
    this.time.delayedCall(420, () => {
      if (node.mark.active) node.mark.clear();
    });
    if (!correct) this.shake(node);
    const text = correct ? (seat === 0 ? "+1" : "BOT +1") : `-${this.session.level.mods.penalty}`;
    this.floatText(index, text, color);
  }

  private drawMark(node: ObjectNode, color: number): void {
    const g = node.mark;
    g.clear();
    const w = this.metrics.cellW - 8;
    const h = this.metrics.cellH - 8;
    this.drawFrame(g, -w / 2 - 2, -h / 2 - 2, w + 4, h + 4, color, 3);
    this.drawFrame(g, -w / 2 - 7, -h / 2 - 7, w + 14, h + 14, color, 1);
  }

  private showTimeoutStamp(): void {
    if (this.timeoutStamp) return;
    const label = this.add
      .text(GRID_X + GRID_W / 2, GRID_Y + GRID_H / 2, "TOO SLOW", {
        ...pixelTextStyle(24, hex(VGA.red), { family: "display" }),
        backgroundColor: hex(INK),
        padding: { left: 10, right: 10, top: 4, bottom: 4 },
      })
      .setOrigin(0.5);
    this.gridLayer?.add(label);
    this.timeoutStamp = label;
    this.time.delayedCall(700, () => {
      if (this.timeoutStamp === label) this.timeoutStamp = null;
      if (label.active) label.destroy();
    });
  }

  private floatText(index: number, text: string, color: number): void {
    const center = this.cellCenter(index);
    const label = this.add
      .text(center.x, center.y - 12, text, {
        ...pixelTextStyle(16, hex(color), { bold: true }),
        backgroundColor: hex(INK),
        padding: { left: 5, right: 5, top: 2, bottom: 2 },
      })
      .setOrigin(0.5);
    this.gridLayer?.add(label);
    if (this.reducedMotion) {
      this.time.delayedCall(500, () => label.destroy());
      return;
    }
    this.tweens.add({
      targets: label,
      y: center.y - 58,
      alpha: 0,
      duration: 720,
      ease: (t: number) => Math.floor(t * 6) / 6,
      onComplete: () => label.destroy(),
    });
  }

  private shake(node: ObjectNode): void {
    if (this.reducedMotion) return;
    const baseX = node.container.x;
    this.tweens.add({
      targets: node.container,
      x: baseX + 7,
      duration: 45,
      yoyo: true,
      repeat: 3,
      ease: (t: number) => Math.floor(t * 4) / 4,
      onComplete: () => node.container.setX(baseX),
    });
  }

  /* --------------------------------- audio ---------------------------------- */

  private playSfx(name: SfxName): void {
    if (!this.session.soundOn) return;
    switch (name) {
      case "good":
        this.tone(660, 0.08, "triangle", 0.04);
        this.tone(990, 0.1, "triangle", 0.035, 0.07);
        this.buzz(25);
        break;
      case "bad":
        this.tone(150, 0.16, "sawtooth", 0.045);
        this.buzz([40, 40, 40]);
        break;
      case "bot":
        this.tone(300, 0.12, "sine", 0.03);
        break;
      case "win":
        [523, 659, 784, 1047].forEach((freq, index) =>
          this.tone(freq, 0.14, "triangle", 0.04, index * 0.1),
        );
        this.buzz([30, 50, 30]);
        break;
      case "lose":
        [392, 330, 262].forEach((freq, index) => this.tone(freq, 0.16, "sine", 0.035, index * 0.12));
        break;
      case "tick":
        this.tone(880, 0.05, "square", 0.02);
        break;
    }
  }

  private tone(
    frequency: number,
    duration: number,
    type: OscillatorType,
    gain: number,
    delay = 0,
  ): void {
    try {
      const context = (this.audio ??= createAudioContext());
      if (!context) return;
      if (context.state === "suspended") void context.resume();
      const start = context.currentTime + delay;
      const oscillator = context.createOscillator();
      const volume = context.createGain();
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(frequency, start);
      volume.gain.setValueAtTime(gain, start);
      volume.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      oscillator.connect(volume).connect(context.destination);
      oscillator.start(start);
      oscillator.stop(start + duration + 0.02);
    } catch {
      /* audio unavailable */
    }
  }

  private buzz(pattern: number | number[]): void {
    if (!this.session.vibrationOn) return;
    try {
      if (typeof navigator.vibrate === "function") navigator.vibrate(pattern);
    } catch {
      /* haptics unavailable */
    }
  }

  /* --------------------------------- results -------------------------------- */

  private handleMatchEnd(result: MatchResult): void {
    this.updateHud();
    this.resultPending = result;
    this.resultTimer?.remove(false);
    this.resultTimer = this.time.delayedCall(600, () => {
      this.resultTimer = null;
      const pending = this.resultPending;
      this.resultPending = null;
      if (pending) this.showResult(pending);
    });
  }

  private scoreCell(label: string, value: number, highlight: boolean): HTMLElement {
    return h(
      "div",
      {
        style:
          "flex:1;min-width:96px;padding:6px 10px;background:#c0c0c0;border:2px solid;" +
          "border-color:#fff #404040 #404040 #fff;display:flex;align-items:baseline;" +
          "justify-content:space-between;gap:12px",
      },
      h("span", {
        style: "font-size:12px;font-weight:700;letter-spacing:.04em",
        text: label,
      }),
      h("b", {
        style: `font-size:24px;line-height:1;color:${highlight ? "#000080" : "#000000"}`,
        text: String(value),
      }),
    );
  }

  private showResult(result: MatchResult): void {
    const title = result.won ? "You win!" : result.draw ? "Draw" : "Bot wins";
    const lines: string[] = [`Level ${levelLabel(result.level)} - ${result.name}.`];
    if (result.won) {
      lines.push(
        result.campaignComplete
          ? "Campaign 100 cleared - endless 101+ unlocked!"
          : `Level ${result.level + 1} unlocked.`,
      );
    } else if (result.draw) {
      lines.push("No winner. Retry to keep going.");
    } else {
      lines.push("The bot took it. Retry the level - progress is safe.");
    }
    if (result.cheated) lines.push("Cheat match: progress was not saved.");
    if (result.best) lines.push("New best level!");

    const scoreboard = h(
      "div",
      { style: "display:flex;gap:8px;margin:0 0 10px;flex-wrap:wrap" },
      this.scoreCell("YOU", result.scores[0], result.won),
      this.scoreCell("BOT", result.scores[1], !result.won && !result.draw),
      this.scoreCell("TARGET", result.target, false),
    );

    const actions: DialogAction[] = [];
    if (result.won) {
      actions.push({ label: "Next level", variant: "primary", onClick: () => this.nextLevel() });
      actions.push({ label: "Replay", onClick: () => this.restartMatch() });
    } else {
      actions.push({ label: "Retry", variant: "primary", onClick: () => this.restartMatch() });
    }
    actions.push({ label: "Levels", onClick: () => this.openLevels() });

    this.shell.showDialog("result", {
      title,
      body: h("div", {}, scoreboard, ...lines.map((line) => h("p", { text: line }))),
      actions,
    });
  }

  private cancelResult(): void {
    this.resultPending = null;
    this.resultTimer?.remove(false);
    this.resultTimer = null;
  }

  private closeDialogs(): void {
    for (const name of ["help", "cheats", "levels", "result"]) this.shell.hideDialog(name);
  }

  openLevels(): void {
    const session = this.session;
    const row = (label: string, value: string): HTMLElement =>
      h(
        "div",
        {
          style:
            "display:flex;justify-content:space-between;gap:12px;padding:3px 6px;" +
            "border-bottom:1px solid #dfdfdf",
        },
        h("span", { style: "font-size:12px;color:#404040", text: label }),
        h("b", { style: "font-size:12px", text: value }),
      );
    const panel = h(
      "div",
      {
        style:
          "background:#fff;border:2px solid;border-color:#404040 #fff #fff #404040;" +
          "padding:4px;margin:0 0 10px",
      },
      row("LEVEL", `${session.levelIndex} - ${session.level.name}`),
      row("TARGET", `${session.level.targetPoints} points`),
      row("BOT", `~${Math.round(session.level.bot.reactionMs)} ms`),
      row("BOARD", `${session.level.boardSize} objects`),
      row("CLOCK", `${session.level.timeLimitSec}s per round`),
      row("UNLOCKED", String(session.unlocked)),
    );
    const body = h(
      "div",
      {},
      panel,
      h("p", {
        style: "margin:0 0 8px;font-size:12px",
        text: `${CAMPAIGN_LEVELS} handcrafted levels, then a deterministic endless generator from 101.`,
      }),
    );
    const actions: DialogAction[] = [
      {
        label: "Previous",
        close: false,
        onClick: () => {
          if (session.goTo(session.levelIndex - 1)) this.resetView();
          this.openLevels();
        },
      },
      {
        label: "Next",
        close: false,
        onClick: () => {
          if (session.goTo(session.levelIndex + 1)) this.resetView();
          this.openLevels();
        },
      },
      { label: "Start level", variant: "primary", onClick: () => this.restartMatch() },
    ];
    this.shell.showDialog("levels", { title: "Levels", body, actions });
  }
}

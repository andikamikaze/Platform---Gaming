/*
 * Phaser view for Poker (Texas Hold'em campaign). Rules, AI and the table
 * engine live in logic.ts; campaign/progress in levels.ts/session.ts. This
 * file draws the table in the shared pixel kit and turns pointer, keyboard
 * and touch-pad input into table actions.
 */
import Phaser from "phaser";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  ditherFill,
  hardShadow,
  hex,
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
import type { CheatLevelNav } from "../../shell/CheatMenu";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  STAGE_LABEL,
  adviceFor,
  describeHand,
  rankText,
  type Card,
  type LegalMoves,
  type PokerState,
} from "./logic";
import { CAMPAIGN_LEVELS, levelLabel } from "./levels";
import { PokerSession, type PokerLevelResult } from "./session";

const C = cartridge("poker");

/* Table room, felt, rail and chrome, all in discrete VGA steps. */
const WALL = MIX.deepTeal;
const WALL_DEEP = MIX.night;
const FELT = VGA.green;
const FELT_DEEP = MIX.deepGreen;
const RAIL = MIX.brown;
const RAIL_LIGHT = MIX.brownLight;
const RAIL_DARK = MIX.deepMaroon;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const PAPER = VGA.white;
const INK = VGA.black;
/* Maroon keeps the red suits readable on white paper at 12px (VGA red is 4:1). */
const CARD_RED = VGA.maroon;
const CARD_BLACK = VGA.black;
const CARD_BACK = VGA.navy;
const CARD_BACK_EDGE = VGA.blue;
/* Turn highlight: yellow reads as "act now" and never doubles as a suit colour. */
const HILITE = VGA.yellow;

/* Layout constants: the controls reserve real 44px touch rows at every size. */
const CONTROLS_H = 116;
const ACTION_H = 44;
const PRESET_W = 44;
const STATUS_H = 18;
const SLIDER_ROW_H = 44;

/* Up / down pointers drawn as pixel triangles (shape cue next to the colour). */
const TRI_UP: readonly string[] = ["...#...", "..###..", ".#####.", "#######"];
const TRI_DOWN: readonly string[] = ["#######", ".#####.", "..###..", "...#..."];
const TRI_RIGHT: readonly string[] = ["#...", "##..", "###.", "####", "###.", "##..", "#..."];

const TEXT = {
  white: hex(VGA.white),
  black: hex(VGA.black),
  muted: hex(MIX.inkMuted),
  navy: hex(VGA.navy),
  red: hex(VGA.red),
  maroon: hex(VGA.maroon),
  lime: hex(VGA.lime),
  cyan: hex(VGA.cyan),
  green: hex(VGA.green),
  silver: hex(MIX.silverLight),
} as const;

/* 7x7 suit pips, stamped instead of typed so they stay chunky at any size. */
const SUIT_PIPS: ReadonlyArray<readonly string[]> = [
  // Spade.
  ["...o...", "..ooo..", ".ooooo.", "ooooooo", ".ooooo.", "...o...", "..ooo.."],
  // Heart.
  [".oo.oo.", "ooooooo", "ooooooo", ".ooooo.", "..ooo..", "...o..."],
  // Diamond.
  ["...o...", "..ooo..", ".ooooo.", "ooooooo", ".ooooo.", "..ooo..", "...o..."],
  // Club.
  ["..ooo..", "..ooo..", ".ooooo.", "ooooooo", ".ooooo.", "...o...", "..ooo.."],
];

const RESULT_DELAY = 480;

/** Clamp arbitrary layout sizes onto the tested pixel-font steps. */
function snapTextSize(size: number): PixelTextSize {
  if (size <= 13) return 12;
  if (size <= 15) return 14;
  if (size <= 20) return 16;
  if (size <= 28) return 24;
  return 32;
}

/** Trim a line to the wells it has to live in; "..." keeps it honest. */
function fitText(value: string, maxChars: number): string {
  if (maxChars <= 3) return "";
  return value.length <= maxChars ? value : `${value.slice(0, maxChars - 3)}...`;
}

export interface PokerSceneHooks {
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
  tableTop: number;
  tableBottom: number;
  meTop: number;
  meHeight: number;
  controlsTop: number;
}

interface ButtonOptions {
  enabled?: boolean;
  variant?: "primary" | "danger" | "accent" | "ghost";
  size?: number;
  /** Keyboard shortcut printed under the label. */
  hint?: string;
}

export class PokerScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: PokerSceneHooks;
  readonly session: PokerSession;

  private wall: Phaser.GameObjects.TileSprite | null = null;
  private seatsLayer: Phaser.GameObjects.Container | null = null;
  private tableLayer: Phaser.GameObjects.Container | null = null;
  private meLayer: Phaser.GameObjects.Container | null = null;
  private controlsLayer: Phaser.GameObjects.Container | null = null;
  private bannerLayer: Phaser.GameObjects.Container | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;

  private ready = false;
  private raiseValue = 0;
  private lastTurnKey = "";
  private blindCache = { hand: -1, bb: -1, sb: -1 };
  private draggingRaise = false;
  private knobGraphics: Phaser.GameObjects.Graphics | null = null;
  private knobGeometry = { x: 0, y: 0, width: 1, min: 0, max: 1 };
  private raiseLabel: Phaser.GameObjects.Text | null = null;
  private raiseButtonText: Phaser.GameObjects.Text | null = null;

  private readonly timers = new Set<Phaser.Time.TimerEvent>();
  private toastTimer: Phaser.Time.TimerEvent | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, hooks: PokerSceneHooks) {
    super("poker");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new PokerSession(
      {
        onHud: () => this.refresh(),
        onLevelEnd: (result) => this.handleLevelEnd(result),
      },
      {
        later: (ms, fn) => this.later(ms, fn),
        clearTimers: () => this.clearTimers(),
      },
    );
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
        patternTexture(this, "poker-wall", WALL_DEEP, WALL, DITHER.check25, 2),
      )
      .setOrigin(0)
      .setDepth(0);
    this.tableLayer = this.add.container(0, 0).setDepth(1);
    this.seatsLayer = this.add.container(0, 0).setDepth(2);
    this.meLayer = this.add.container(0, 0).setDepth(3);
    this.controlsLayer = this.add.container(0, 0).setDepth(4);
    this.bannerLayer = this.add.container(0, 0).setDepth(5);
    this.toastText = this.add
      .text(0, 0, "", {
        ...pixelTextStyle(12, TEXT.white, { bold: true }),
        backgroundColor: hex(VGA.black),
        padding: { left: 12, right: 12, top: 6, bottom: 6 },
        align: "center",
      })
      .setOrigin(0.5)
      .setDepth(20)
      .setVisible(false);

    this.bindInput();
    this.scale.on("resize", this.refresh, this);
    this.input.on("pointerup", this.releaseRaiseDrag, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.refresh, this);
      this.input.off("pointerup", this.releaseRaiseDrag, this);
      this.clearTimers();
      this.resultTimer?.remove(false);
      this.resultTimer = null;
      this.toastTimer?.remove(false);
      this.toastTimer = null;
      this.input.keyboard?.removeAllListeners();
    });

    this.ready = true;
    this.session.begin();
  }

  update(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (this.shell.consumePress(0, "fold")) this.humanAct("fold");
    if (this.shell.consumePress(0, "call")) this.humanAct("call");
    if (this.shell.consumePress(0, "raise")) this.humanAct("raise", this.raiseValue);
    if (this.shell.consumePress(0, "allin")) this.humanAct("allin");
    if (this.shell.consumePress(0, "next")) this.next();
  }

  /* ------------------------------- public API ----------------------------- */

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.cancelResult();
    this.lastTurnKey = "";
    this.session.restart();
    this.refresh();
  }

  /** Pause menu: wipe progress and start the campaign over at level 1. */
  newGame(): void {
    if (this.session.onlineMode) return;
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.cancelResult();
    this.lastTurnKey = "";
    this.session.newGame();
    this.refresh();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.cancelResult();
    this.lastTurnKey = "";
    this.session.next();
    this.refresh();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.shell.hideDialog("result");
    this.cancelResult();
    this.lastTurnKey = "";
    this.session.cheatJump(Math.max(1, Math.floor(index)));
    this.refresh();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    if (session.onlineMode) {
      return {
        level: 1,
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

  /* ------------------------------ cheat bridge ---------------------------- */

  get peekEnabled(): boolean {
    return this.session.cheats.peek;
  }

  get timidEnabled(): boolean {
    return this.session.cheats.timid;
  }

  get turboEnabled(): boolean {
    return this.session.cheats.turbo;
  }

  togglePeekCheat(): boolean {
    const on = !this.session.cheats.peek;
    this.session.setCheat("peek", on);
    return on;
  }

  toggleTimidCheat(): boolean {
    const on = !this.session.cheats.timid;
    this.session.setCheat("timid", on);
    return on;
  }

  toggleTurboCheat(): boolean {
    const on = !this.session.cheats.turbo;
    this.session.setCheat("turbo", on);
    return on;
  }

  armRigCheat(): void {
    this.session.setCheat("rig", true);
    this.toast("Royal flush armed for the next deal.");
  }

  addChipsCheat(): void {
    this.session.addChips();
  }

  forceFoldCheat(): void {
    this.session.forceFold();
  }

  /* -------------------------------- helpers ------------------------------- */

  private later(ms: number, fn: () => void): void {
    const timer = this.time.delayedCall(ms, () => {
      this.timers.delete(timer);
      fn();
    });
    this.timers.add(timer);
  }

  private clearTimers(): void {
    for (const timer of this.timers) timer.remove(false);
    this.timers.clear();
  }

  private cancelResult(): void {
    this.resultTimer?.remove(false);
    this.resultTimer = null;
  }

  private refresh(): void {
    if (!this.ready) return;
    this.render();
    this.updateHud();
  }

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen();
  }

  private nudgeRaise(direction: number): void {
    const state = this.session.state;
    const legal = this.session.legalMoves();
    if (!state || !legal || !this.session.turnIsHuman) return;
    const step = Math.max(1, Math.round(state.level.sb / 2));
    this.raiseValue = this.clamp(this.raiseValue + direction * step, legal.minTo, Math.max(legal.minTo, legal.maxTo));
    this.refresh();
  }

  private clamp(value: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, value));
  }

  private toast(message: string): void {
    const text = this.toastText;
    if (!text) return;
    this.toastTimer?.remove(false);
    text.setText(message).setVisible(true);
    text.setPosition(Math.round(this.scale.width / 2), Math.round(this.metrics().tableTop + 18));
    this.toastTimer = this.time.delayedCall(2000, () => {
      this.toastTimer = null;
      text.setVisible(false);
    });
  }

  /* -------------------------------- input --------------------------------- */

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    keyboard?.on("keydown-F", () => this.humanAct("fold"));
    keyboard?.on("keydown-Q", () => this.humanAct("call"));
    keyboard?.on("keydown-B", () => this.humanAct("raise", this.raiseValue));
    keyboard?.on("keydown-A", () => this.humanAct("allin"));
    keyboard?.on("keydown-N", () => this.next());
    keyboard?.on("keydown-H", () => this.toggleHelp());
    keyboard?.on("keydown-C", () => this.toggleCheats());
    keyboard?.on("keydown-R", () => {
      if (!this.isFrozen()) this.restartLevel();
    });
    keyboard?.on("keydown-LEFT", (event: KeyboardEvent) => {
      if (this.isFrozen()) return;
      event.preventDefault();
      this.nudgeRaise(-1);
    });
    keyboard?.on("keydown-RIGHT", (event: KeyboardEvent) => {
      if (this.isFrozen()) return;
      event.preventDefault();
      this.nudgeRaise(1);
    });
    this.input.on(
      "wheel",
      (_pointer: Phaser.Input.Pointer, _objects: unknown, _dx: number, dy: number) => {
        if (this.isFrozen() || !this.session.turnIsHuman) return;
        this.nudgeRaise(dy < 0 ? 1 : -1);
      },
    );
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

  private humanAct(kind: "fold" | "call" | "raise" | "allin", to?: number): void {
    if (this.isFrozen() || !this.session.turnIsHuman) return;
    if (kind === "raise" && !this.session.legalMoves()?.canRaise) return;
    this.session.act(kind, to);
  }

  /** Start / next hand / next level / retry, depending on the table phase. */
  private next(): void {
    if (this.isFrozen()) return;
    const phase = this.session.phase;
    if (phase === "handEnd") this.session.nextHand();
    else if (phase === "levelEnd") this.nextLevel();
    else if (phase === "over") this.restartLevel();
    else if (phase === "idle") this.session.begin();
  }

  private releaseRaiseDrag(): void {
    this.draggingRaise = false;
  }

  /* -------------------------------- render -------------------------------- */

  private metrics(): Metrics {
    const width = this.scale.width;
    const height = this.scale.height;
    const unit = Math.max(0.7, Math.min(1.2, Math.min(width / 760, height / 620)));
    const rivals = Math.max(1, (this.session.state?.players.length ?? 2) - 1);
    const seatHeight = Math.max(70, (rivals >= 3 ? 82 : 92) * unit);
    const seatTop = 8;
    const tableTop = seatTop + seatHeight + 8;
    const controlsHeight = CONTROLS_H;
    const controlsTop = height - controlsHeight;
    const meHeight = 104 * unit;
    const meTop = controlsTop - meHeight - 6;
    return {
      width,
      height,
      unit,
      margin: 10,
      seatTop,
      seatHeight,
      tableTop,
      tableBottom: Math.max(tableTop + 70, meTop - 8),
      meTop,
      meHeight,
      controlsTop,
    };
  }

  private render(): void {
    const state = this.session.state;
    if (!state || !this.ready) return;
    this.wall?.setSize(this.scale.width, this.scale.height);
    for (const layer of [this.seatsLayer, this.tableLayer, this.meLayer, this.controlsLayer, this.bannerLayer]) {
      layer?.removeAll(true);
    }
    this.knobGraphics = null;
    this.raiseLabel = null;
    this.raiseButtonText = null;
    const m = this.metrics();
    this.renderSeats(state, m);
    this.renderTable(state, m);
    this.renderMe(state, m);
    this.renderControls(state, m);
    this.renderBanner(state, m);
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
    family: "ui" | "display" = "ui",
    bold = false,
  ): Phaser.GameObjects.Text {
    const label = this.add
      .text(Math.round(x), Math.round(y), value, pixelTextStyle(snapTextSize(size), color, { family, bold }))
      .setOrigin(originX, originY);
    layer.add(label);
    return label;
  }

  /** Dashed 1px frame: the "inactive" cue that does not rely on colour. */
  private dashedFrame(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    width: number,
    height: number,
    color: number,
    dash = 3,
    gap = 3,
  ): void {
    const w = Math.round(width);
    const h = Math.round(height);
    if (w <= 2 || h <= 2) return;
    const step = dash + gap;
    for (let dx = 0; dx < w; dx += step) {
      const run = Math.min(dash, w - dx);
      pixelRect(g, x + dx, y, run, 1, color);
      pixelRect(g, x + dx, y + h - 1, run, 1, color);
    }
    for (let dy = 0; dy < h; dy += step) {
      const run = Math.min(dash, h - dy);
      pixelRect(g, x, y + dy, 1, run, color);
      pixelRect(g, x + w - 1, y + dy, 1, run, color);
    }
  }

  /**
   * Small blind seat for the marker: derived from the big blind once per hand
   * (the seat before it among live seats), then cached so folds cannot move it.
   */
  private smallBlindSeat(state: PokerState): number {
    if (state.phase === "idle") return -1;
    if (state.handNum !== this.blindCache.hand || state.bbSeat !== this.blindCache.bb) {
      const count = state.players.length;
      let seat = state.bbSeat;
      for (let step = 0; step < count; step += 1) {
        seat = (seat - 1 + count) % count;
        if (state.players[seat] && !state.players[seat]?.out) break;
      }
      this.blindCache = { hand: state.handNum, bb: state.bbSeat, sb: seat };
    }
    return this.blindCache.sb;
  }

  /* --------------------------------- cards -------------------------------- */

  private card(
    layer: Phaser.GameObjects.Container,
    x: number,
    y: number,
    width: number,
    height: number,
    card: Card | null,
    faceUp: boolean,
    dimmed = false,
  ): void {
    const g = this.add.graphics();
    layer.add(g);
    const w = Math.max(12, Math.round(width));
    const h = Math.max(18, Math.round(height));
    const px = Math.round(x);
    const py = Math.round(y);
    const notch = Math.max(1, Math.min(3, Math.floor(w / 10)));
    const border = Math.max(1, Math.min(3, Math.floor(w / 18)));

    // Notched-corner card silhouette instead of a rounded rect.
    const shape = (color: number, inset: number): void => {
      const left = px + inset;
      const top = py + inset;
      const sw = w - inset * 2;
      const sh = h - inset * 2;
      if (sw <= 2 || sh <= 2) return;
      const n = Math.min(notch, Math.floor(Math.min(sw, sh) / 2));
      pixelRect(g, left + n, top, sw - n * 2, n, color);
      pixelRect(g, left, top + n, sw, sh - n * 2, color);
      pixelRect(g, left + n, top + sh - n, sw - n * 2, n, color);
    };

    shape(dimmed ? MIX.inkMuted : INK, 0);

    if (!faceUp || !card) {
      shape(dimmed ? MIX.deepGray : CARD_BACK, border);
      if (w >= 24 && h >= 30) {
        const inset = border + 3;
        const innerW = w - inset * 2;
        const innerH = h - inset * 2;
        if (innerW > 4 && innerH > 4) {
          const edge = dimmed ? MIX.inkMuted : CARD_BACK_EDGE;
          pixelRect(g, px + inset, py + inset, innerW, 1, edge);
          pixelRect(g, px + inset, py + inset + innerH - 1, innerW, 1, edge);
          pixelRect(g, px + inset, py + inset, 1, innerH, edge);
          pixelRect(g, px + inset + innerW - 1, py + inset, 1, innerH, edge);
          for (let yy = py + inset + 3; yy < py + h - inset - 2; yy += 5) {
            const phase = Math.floor((yy - py) / 5) % 2 === 0 ? 0 : 3;
            for (let xx = px + inset + 3 + phase; xx < px + w - inset - 2; xx += 6) {
              pixelRect(g, xx, yy, 2, 2, edge);
            }
          }
        }
      }
      stampSprite(
        g,
        SUIT_PIPS[2] ?? [],
        { o: dimmed ? MIX.inkMuted : VGA.white },
        px + w / 2,
        py + h / 2,
        w >= 40 ? 2 : 1,
      );
      return;
    }

    shape(PAPER, border);

    const red = card.s === 1 || card.s === 2;
    const color = red ? CARD_RED : CARD_BLACK;
    const rankSize: PixelTextSize = w >= 48 ? 16 : w >= 34 ? 14 : 12;
    const rank = this.add
      .text(px + border + 2, py + border, rankText(card.r), pixelTextStyle(rankSize, hex(color), { bold: true }))
      .setOrigin(0, 0);
    layer.add(rank);

    // The suit pip follows the rank on every card that can hold it, so a
    // face-up rank never appears without its suit (colour is never the only cue).
    const pipScale = w >= 40 ? 2 : 1;
    const pipY = py + border + rankSize + 5;
    if (pipY + 7 * pipScale <= py + h - border) {
      stampSprite(
        g,
        SUIT_PIPS[card.s] ?? [],
        { o: color },
        px + border + Math.round(rankSize / 2) + 1,
        pipY,
        pipScale,
      );
    }
    if (w >= 44 && h >= 52) {
      stampSprite(
        g,
        SUIT_PIPS[card.s] ?? [],
        { o: MIX.silverLight },
        px + w / 2,
        py + h - Math.round(h * 0.22),
        Math.max(2, Math.floor(w / 18)),
      );
    }
  }

  /* --------------------------------- chips -------------------------------- */

  private chip(layer: Phaser.GameObjects.Container, x: number, y: number, radius: number, amount: number): void {
    const g = this.add.graphics();
    layer.add(g);
    const r = Math.max(4, Math.round(radius));
    const ry = Math.max(2, Math.round(r * 0.6));
    const cx = Math.round(x);
    const cy = Math.round(y);
    const color =
      amount >= 500
        ? VGA.magenta
        : amount >= 200
          ? VGA.navy
          : amount >= 100
            ? VGA.blue
            : amount >= 50
              ? VGA.cyan
              : amount >= 20
                ? VGA.green
                : VGA.maroon;
    // Two offset slabs read as a stack; the top face carries the ring.
    pixelEllipse(g, cx, cy + 2, r, ry, MIX.deepGray);
    pixelEllipse(g, cx, cy + 1, r, ry, color);
    pixelEllipse(g, cx, cy, r, ry, color);
    pixelEllipseOutline(g, cx, cy, r + 1, ry + 1, MIX.inkMuted, 1);
    pixelEllipseOutline(g, cx, cy, r, ry, VGA.white, 1);
    pixelEllipse(g, cx, cy, Math.max(2, r - 3), Math.max(1, ry - 1), VGA.white);
    pixelEllipse(g, cx, cy, Math.max(1, r - 5), Math.max(1, Math.floor(ry / 2)), color);
  }

  /* -------------------------------- buttons ------------------------------- */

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
    const fill =
      !enabled
        ? MIX.silverLight
        : variant === "primary"
          ? VGA.navy
          : variant === "danger"
            ? VGA.maroon
            : variant === "accent"
              ? VGA.cyan
              : CHROME;
    const light =
      !enabled
        ? CHROME_LIGHT
        : variant === "primary"
          ? VGA.blue
          : variant === "danger"
            ? C.danger
            : variant === "accent"
              ? VGA.white
              : CHROME_LIGHT;
    const dark =
      !enabled
        ? MIX.inkMuted
        : variant === "primary"
          ? MIX.deepNavy
          : variant === "danger"
            ? MIX.deepMaroon
            : variant === "accent"
              ? VGA.teal
              : CHROME_DARK;
    bevelRect(g, x, y, width, height, { fill, light, dark, thickness: 2 });
    if (enabled && variant === "ghost") {
      pixelRect(g, x + 3, y + 3, width - 6, 1, CHROME_LIGHT);
    }
    layer.add(g);

    const textColor =
      !enabled
        ? TEXT.muted
        : variant === "primary" || variant === "danger"
          ? TEXT.white
          : TEXT.black;
    const hint = options.hint;
    const caption = fitText(label, Math.max(3, Math.floor((width - 8) / 7)));
    const text = this.text(
      layer,
      x + width / 2,
      hint ? y + Math.round(height / 2) - 12 : y + height / 2,
      caption,
      options.size ?? 12,
      textColor,
      0.5,
      hint ? 0 : 0.5,
      "ui",
      true,
    );
    if (hint) {
      const hintColor = !enabled
        ? TEXT.muted
        : variant === "accent"
          ? TEXT.navy
          : variant === "ghost"
            ? TEXT.muted
            : TEXT.silver;
      this.text(layer, x + width / 2, y + Math.round(height / 2) + 2, hint, 12, hintColor, 0.5, 0);
    }
    if (enabled) {
      const zone = this.add.zone(x, y, width, height).setOrigin(0).setInteractive({ useHandCursor: true });
      zone.on("pointerdown", onClick);
      layer.add(zone);
    }
    return text;
  }

  /* --------------------------------- seats -------------------------------- */

  private renderSeats(state: PokerState, m: Metrics): void {
    const layer = this.seatsLayer;
    if (!layer) return;
    const mySeat = this.session.onlineSeat;
    const rivals = state.players
      .map((player, index) => ({ player, index }))
      .filter((entry) => entry.index !== mySeat);
    if (rivals.length === 0) return;

    const gap = 8;
    const total = m.width - m.margin * 2;
    const seatWidth = Math.min(280, (total - gap * (rivals.length - 1)) / rivals.length);
    const rowWidth = seatWidth * rivals.length + gap * (rivals.length - 1);
    const startX = (m.width - rowWidth) / 2;
    const u = m.unit;
    const sbSeat = this.smallBlindSeat(state);

    rivals.forEach((entry, order) => {
      const { player, index } = entry;
      const x = Math.round(startX + order * (seatWidth + gap));
      const y = Math.round(m.seatTop);
      const height = Math.round(m.seatHeight);
      const seat = this.add.container(0, 0);
      layer.add(seat);

      const acting = state.phase === "betting" && state.turnIdx === index;
      const out = player.out;
      const folded = player.folded && !out;
      const g = this.add.graphics();
      seat.add(g);

      hardShadow(g, x, y, seatWidth, height, 2);
      bevelRect(g, x, y, seatWidth, height, {
        fill: out ? MIX.silverLight : CHROME,
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
      if (folded) {
        // Dashed inset frame: the seat reads as "sitting out" without a tint.
        this.dashedFrame(g, x + 3, y + 3, seatWidth - 6, height - 6, MIX.inkMuted, 3, 3);
      }
      if (acting) {
        // Yellow frame plus the pointer and strip text: never colour alone.
        pixelRect(g, x + 3, y + 3, seatWidth - 6, 2, HILITE);
        pixelRect(g, x + 3, y + height - 5, seatWidth - 6, 2, HILITE);
        pixelRect(g, x + 3, y + 3, 2, height - 6, HILITE);
        pixelRect(g, x + seatWidth - 5, y + 3, 2, height - 6, HILITE);
      }

      // Nameplate strip with a palette-snapped player marker and seat tags.
      const strip = out || folded ? MIX.inkMuted : VGA.navy;
      pixelRect(g, x + 4, y + 4, seatWidth - 8, 16, strip);
      const marker = player.color ? snapToPalette(player.color) : C.rival;
      pixelRect(g, x + 8, y + 8, 8, 8, marker);
      pixelRect(g, x + 8, y + 8, 8, 1, VGA.white);
      this.text(
        seat,
        x + 20,
        y + 5,
        fitText(player.name, Math.max(4, Math.floor((seatWidth - 66) / 7))),
        12,
        out ? TEXT.silver : TEXT.white,
      );

      let tagX = x + seatWidth - 6;
      if (index === state.dealerIdx && state.phase !== "idle") {
        const dx = tagX - 6;
        const dy = y + 12;
        pixelEllipse(g, dx, dy, 6, 6, VGA.white);
        pixelEllipseOutline(g, dx, dy, 6, 6, INK, 1);
        this.text(seat, dx, dy, "D", 12, TEXT.black, 0.5, 0.5);
        tagX -= 14;
      }
      const blind = index === state.bbSeat ? "BB" : index === sbSeat ? "SB" : "";
      if (blind && state.phase !== "idle") {
        const bx = tagX - 16;
        pixelRect(g, bx, y + 6, 16, 13, VGA.yellow);
        pixelRect(g, bx, y + 6, 16, 1, VGA.white);
        this.text(seat, bx + 8, y + 7, blind, 12, TEXT.black, 0.5, 0);
      }

      const miniW = seatWidth >= 180 ? Math.round(26 * Math.min(1.2, Math.max(0.85, u))) : 20;
      const miniH = Math.round(miniW * 1.45);
      const cardsW = miniW * 2 + 4;
      const infoX = x + 6;
      const infoW = Math.max(40, seatWidth - cardsW - 14);
      const maxChars = Math.max(3, Math.floor((infoW - 8) / 7));

      wellRect(g, infoX, y + 24, infoW, 18, PAPER, { thickness: 1, dark: CHROME_DARK, light: PAPER });
      const stackLabel = player.allIn ? "ALL-IN" : String(player.chips);
      this.text(
        seat,
        infoX + 4,
        y + 27,
        fitText(stackLabel, maxChars),
        12,
        player.allIn ? TEXT.maroon : out ? TEXT.muted : TEXT.black,
      );
      if (seatWidth >= 190 && player.style) {
        this.text(seat, infoX + infoW - 4, y + 27, player.style.label.toUpperCase(), 12, TEXT.muted, 1, 0);
      }

      wellRect(g, infoX, y + 44, infoW, 16, player.betRound > 0 ? MIX.silverLight : PAPER, {
        thickness: 1,
        dark: CHROME_DARK,
        light: PAPER,
      });
      const betLabel =
        player.betRound > 0
          ? `BET ${player.betRound}`
          : folded
            ? "FOLD"
            : out
              ? "OUT"
              : player.allIn
                ? "ALL-IN"
                : "";
      if (betLabel) {
        this.text(seat, infoX + 4, y + 45, fitText(betLabel, maxChars), 12, player.betRound > 0 ? TEXT.maroon : TEXT.muted);
      }

      const cardsX = x + seatWidth - cardsW - 6;
      const cardsY = y + Math.max(24, height - miniH - 6);
      const faceUp = player.showed || (state.cheats.peek && player.ai);
      if (!out) {
        player.hole.forEach((card, cardIndex) => {
          this.card(seat, cardsX + cardIndex * (miniW + 4), cardsY, miniW, miniH, card, faceUp, folded);
        });
      }

      if (acting) stampSprite(g, TRI_UP, { "#": HILITE }, x + seatWidth / 2, y + height + 4, 1);
    });
  }

  /* --------------------------------- table -------------------------------- */

  private renderTable(state: PokerState, m: Metrics): void {
    const layer = this.tableLayer;
    if (!layer) return;
    const x = Math.round(m.margin);
    const y = Math.round(m.tableTop);
    const width = Math.round(m.width - m.margin * 2);
    const height = Math.round(m.tableBottom - m.tableTop);
    const u = m.unit;

    const frame = this.add.graphics();
    layer.add(frame);
    const rail = Math.max(3, Math.round(4 * u));
    hardShadow(frame, x, y, width, height, 3);
    bevelRect(frame, x, y, width, height, {
      fill: RAIL,
      light: RAIL_LIGHT,
      dark: RAIL_DARK,
      thickness: rail,
    });
    bevelRect(frame, x + rail + 2, y + rail + 2, width - (rail + 2) * 2, height - (rail + 2) * 2, {
      raised: false,
      fill: RAIL_DARK,
      light: RAIL_LIGHT,
      dark: INK,
      thickness: 2,
    });
    const feltX = x + rail + 6;
    const feltY = y + rail + 6;
    const feltW = width - (rail + 6) * 2;
    const feltH = height - (rail + 6) * 2;
    bevelRect(frame, feltX, feltY, feltW, feltH, {
      raised: false,
      fill: FELT_DEEP,
      light: INK,
      dark: RAIL_LIGHT,
      thickness: 2,
    });
    for (const [rx, ry] of [
      [x + rail - 2, y + rail - 2],
      [x + width - rail - 4, y + rail - 2],
      [x + rail - 2, y + height - rail - 4],
      [x + width - rail - 4, y + height - rail - 4],
    ] as const) {
      bevelRect(frame, rx, ry, 6, 6, { fill: RAIL_LIGHT, light: VGA.white, dark: RAIL_DARK, thickness: 1 });
    }

    // Large felt surface: one cached dither tile stretched by a TileSprite.
    const felt = this.add
      .tileSprite(
        feltX + 2,
        feltY + 2,
        feltW - 4,
        feltH - 4,
        patternTexture(this, "poker-felt", FELT, FELT_DEEP, DITHER.check25, 2),
      )
      .setOrigin(0);
    layer.add(felt);

    const ui = this.add.graphics();
    layer.add(ui);

    // Layered felt: dense dither at the rail, plain cloth in the middle where
    // the community cards and the pot live.
    const inlay = Math.max(6, Math.round(10 * u));
    const inlayX = feltX + 2 + inlay;
    const inlayY = feltY + 2 + inlay;
    const inlayW = feltW - 4 - inlay * 2;
    const inlayH = feltH - 4 - inlay * 2;
    if (inlayW > 24 && inlayH > 24) {
      pixelRect(ui, inlayX - 2, inlayY - 2, inlayW + 4, inlayH + 4, FELT_DEEP);
      pixelRect(ui, inlayX, inlayY, inlayW, inlayH, FELT);
    }

    wellRect(ui, x + 12, y + 10, 84, 18, PAPER, { thickness: 1, dark: CHROME_DARK, light: PAPER });
    this.text(
      layer,
      x + 54,
      y + 19,
      STAGE_LABEL[state.phase === "showdown" ? "showdown" : state.stage] ?? "TABLE",
      12,
      TEXT.navy,
      0.5,
      0.5,
    );

    const pot = this.session.pot;
    const potW = 138;
    const potX = x + width - 12 - potW;
    wellRect(ui, potX, y + 9, potW, 24, PAPER, {
      thickness: 1,
      dark: CHROME_DARK,
      light: PAPER,
    });
    if (pot > 0) this.chip(layer, potX + 13, y + 21, 8, pot);
    this.text(layer, potX + potW - 8, y + 21, `POT ${pot}`, 16, TEXT.maroon, 1, 0.5, "display");

    if (state.curBet > 0) {
      const betW = 70;
      const betX = potX - 8 - betW;
      wellRect(ui, betX, y + 12, betW, 18, PAPER, { thickness: 1, dark: CHROME_DARK, light: PAPER });
      this.text(layer, betX + betW / 2, y + 21, fitText(`BET ${state.curBet}`, 8), 12, TEXT.navy, 0.5, 0.5, "ui", true);
    }

    // Reserve the top strip and the log, then size the board to what is left.
    const topH = 36;
    let logLines = height >= 260 ? 3 : height >= 180 ? 2 : 1;
    let logSpace = logLines * 14 + 20;
    let cardArea = height - topH - logSpace;
    if (cardArea < 34) {
      logLines = 0;
      logSpace = 8;
      cardArea = height - topH - logSpace;
    }
    cardArea = Math.max(24, cardArea);
    const cardW = Math.min(64 * u, (width - 40 - 4 * 8) / 5, cardArea / 1.4);
    const cardH = cardW * 1.4;
    const gap = Math.min(10, Math.max(4, cardW * 0.14));
    const rowWidth = cardW * 5 + gap * 4;
    const startX = (m.width - rowWidth) / 2;
    const cardsY = Math.round(y + topH + (cardArea - cardH) / 2);
    for (let slot = 0; slot < 5; slot += 1) {
      const card = state.community[slot];
      const slotX = Math.round(startX + slot * (cardW + gap));
      if (!card) {
        const empty = this.add.graphics();
        layer.add(empty);
        bevelRect(empty, slotX, cardsY, cardW, cardH, {
          raised: false,
          fill: FELT_DEEP,
          light: INK,
          dark: FELT,
          thickness: 1,
        });
        this.dashedFrame(empty, slotX + 4, cardsY + 4, cardW - 8, cardH - 8, FELT, 3, 3);
        stampSprite(empty, SUIT_PIPS[0] ?? [], { o: FELT }, slotX + cardW / 2, cardsY + cardH / 2, cardW >= 36 ? 2 : 1);
      } else {
        this.card(layer, slotX, cardsY, cardW, cardH, card, true);
      }
    }

    const logEntries = logLines > 0 ? state.log.slice(0, logLines).reverse() : [];
    if (logEntries.length > 0) {
      const logH = logEntries.length * 14 + 8;
      const logY = y + height - logH - 8;
      const logX = x + 12;
      const logW = width - 24;
      wellRect(ui, logX, logY, logW, logH, MIX.night, { thickness: 1, light: MIX.inkMuted, dark: INK });
      const maxChars = Math.max(8, Math.floor((logW - 12) / 7));
      logEntries.forEach((entry, index) => {
        const tone =
          entry.c === "win"
            ? TEXT.lime
            : entry.c === "bad"
              ? TEXT.red
              : entry.c === "ev"
                ? TEXT.cyan
                : TEXT.silver;
        this.text(layer, logX + 6, logY + 4 + index * 14, fitText(entry.m, maxChars), 12, tone);
      });
    }
  }

  /* ---------------------------------- me ---------------------------------- */

  private renderMe(state: PokerState, m: Metrics): void {
    const layer = this.meLayer;
    const me = state.players[this.session.onlineSeat];
    if (!layer || !me) return;
    const x = Math.round(m.margin);
    const y = Math.round(m.meTop);
    const width = Math.round(m.width - m.margin * 2);
    const height = Math.round(m.meHeight);
    const u = m.unit;
    const acting = state.phase === "betting" && state.turnIdx === this.session.onlineSeat;

    const panel = this.add.graphics();
    layer.add(panel);
    hardShadow(panel, x, y, width, height, 2);
    bevelRect(panel, x, y, width, height, { fill: CHROME, light: CHROME_LIGHT, dark: CHROME_DARK, thickness: 2 });
    if (acting) {
      pixelRect(panel, x + 3, y + 3, width - 6, 2, HILITE);
      pixelRect(panel, x + 3, y + height - 5, width - 6, 2, HILITE);
      pixelRect(panel, x + 3, y + 3, 2, height - 6, HILITE);
      pixelRect(panel, x + width - 5, y + 3, 2, height - 6, HILITE);
      stampSprite(panel, TRI_DOWN, { "#": HILITE }, x + width / 2, y - 4, 1);
    }

    const cardW = Math.min(50 * u, width * 0.18);
    const cardH = cardW * 1.4;
    const trayX = x + 8;
    const trayY = y + 8;
    const trayW = cardW * 2 + 16;
    const trayH = height - 16;
    wellRect(panel, trayX, trayY, trayW, trayH, FELT_DEEP, { thickness: 2, light: INK, dark: RAIL_LIGHT });

    const cardsY = y + (height - cardH) / 2;
    me.hole.forEach((card, index) => {
      this.card(layer, trayX + 5 + index * (cardW + 6), cardsY, cardW, cardH, card, true);
    });

    if (state.dealerIdx === this.session.onlineSeat && state.phase !== "idle") {
      const dx = trayX + trayW + 2;
      const dy = trayY + 8;
      const dealerG = this.add.graphics();
      layer.add(dealerG);
      pixelEllipse(dealerG, dx, dy, 7, 7, VGA.white);
      pixelEllipseOutline(dealerG, dx, dy, 7, 7, INK, 1);
      this.text(layer, dx, dy, "D", 12, TEXT.black, 0.5, 0.5);
    }

    const infoX = trayX + trayW + 14;
    const infoW = Math.max(60, x + width - 10 - infoX);
    const advice = adviceFor(me.hole, state.community);
    const adviceColor =
      advice.tone === "good" ? TEXT.green : advice.tone === "mid" ? hex(MIX.deepOlive) : TEXT.maroon;
    const status = me.folded ? "FOLDED" : me.allIn ? "ALL-IN" : me.betRound > 0 ? `BET ${me.betRound}` : "";
    const rows: Array<{ value: string; color: string; right?: string }> = [
      { value: `${me.name.toUpperCase()}  ${me.chips} CHIPS`, color: TEXT.black, right: status },
      { value: describeHand(me.hole, state.community), color: TEXT.navy },
      { value: advice.text, color: adviceColor },
    ];
    rows.forEach((row, index) => {
      const top = y + 8 + index * 22;
      wellRect(panel, infoX, top, infoW, 18, PAPER, { thickness: 1, dark: CHROME_DARK, light: PAPER });
      const maxChars = Math.max(6, Math.floor((infoW - 10) / 7));
      this.text(layer, infoX + 4, top + 3, fitText(row.value, maxChars), 12, row.color);
      if (row.right) {
        this.text(layer, infoX + infoW - 4, top + 3, row.right, 12, TEXT.maroon, 1, 0);
      }
    });
  }

  /* -------------------------------- controls ------------------------------- */

  private currentMessage(state: PokerState): string {
    if (state.phase === "idle") return "PRESS DEAL TO START";
    if (state.phase === "dealing") return "DEALING HOLE CARDS...";
    if (state.phase === "reveal") return `DEALING THE ${state.stage.toUpperCase()}...`;
    if (state.phase === "betting") {
      const actor = state.players[state.turnIdx];
      if (!actor) return "ALL-IN RUNOUT - DEALING THE BOARD...";
      if (state.turnIdx === this.session.onlineSeat) {
        const toCall = Math.max(0, state.curBet - actor.betRound);
        return toCall <= 0 ? "YOUR TURN - CHECK OR BET" : `YOUR TURN - CALL ${toCall}, RAISE OR FOLD`;
      }
      return `${actor.name.toUpperCase()} IS THINKING...`;
    }
    if (state.phase === "showdown") return "SHOWDOWN!";
    if (state.phase === "handEnd") return "HAND OVER - NEXT HAND (N)";
    if (state.phase === "levelEnd") return "LEVEL CLEARED!";
    return "GAME OVER - RETRY FROM THE RESULT DIALOG";
  }

  /** One-line status rail: yellow when you must act, night well otherwise. */
  private renderStatusStrip(
    layer: Phaser.GameObjects.Container,
    x: number,
    y: number,
    width: number,
    state: PokerState,
    myTurn: boolean,
  ): void {
    const g = this.add.graphics();
    layer.add(g);
    if (myTurn) {
      bevelRect(g, x, y, width, STATUS_H, { fill: VGA.yellow, light: VGA.white, dark: MIX.deepOlive, thickness: 1 });
      stampSprite(g, TRI_RIGHT, { "#": VGA.black }, x + 9, y + STATUS_H / 2, 1);
    } else {
      wellRect(g, x, y, width, STATUS_H, MIX.night, { thickness: 1, light: MIX.inkMuted, dark: VGA.black });
      stampSprite(g, TRI_RIGHT, { "#": MIX.inkMuted }, x + 9, y + STATUS_H / 2, 1);
    }
    const message = this.currentMessage(state);
    const maxChars = Math.max(6, Math.floor((width - 28) / 7));
    this.text(
      layer,
      x + 20,
      y + 3,
      fitText(message, maxChars),
      12,
      myTurn ? TEXT.black : TEXT.silver,
      0,
      0,
      "ui",
      myTurn,
    );
  }

  private renderControls(state: PokerState, m: Metrics): void {
    const layer = this.controlsLayer;
    const me = state.players[this.session.onlineSeat];
    if (!layer || !me) return;
    const x = Math.round(m.margin);
    const width = Math.round(m.width - m.margin * 2);
    const y = Math.round(m.controlsTop);
    const legal = this.session.legalMoves();
    const myTurn =
      state.phase === "betting" &&
      state.turnIdx === this.session.onlineSeat &&
      !me.folded &&
      !me.allIn &&
      !me.out;

    this.renderStatusStrip(layer, x, y, width, state, myTurn);

    if (legal) {
      const turnKey = `${state.handNum}/${state.stage}/${state.curBet}/${state.turnIdx}/${me.chips}`;
      if (turnKey !== this.lastTurnKey) {
        this.lastTurnKey = turnKey;
        this.raiseValue = this.clamp(
          state.curBet + Math.max(state.minRaise, Math.round(this.session.pot * 0.66)),
          legal.minTo,
          Math.max(legal.minTo, legal.maxTo),
        );
      }
      this.raiseValue = this.clamp(this.raiseValue, legal.minTo, Math.max(legal.minTo, legal.maxTo));
      this.renderRaiseSlider(layer, x, y + STATUS_H + 4, width, legal, myTurn);
    }

    const buttonY = y + CONTROLS_H - ACTION_H - 4;
    const gap = 6;
    const buttonW = (width - gap * 3) / 4;
    const toCall = legal?.toCall ?? 0;
    const callLabel = toCall <= 0 ? "Check" : toCall >= me.chips ? `Call ${me.chips}` : `Call ${toCall}`;
    this.button(layer, x, buttonY, buttonW, ACTION_H, "Fold", () => this.humanAct("fold"), {
      enabled: myTurn,
      variant: "danger",
      hint: "F",
    });
    this.button(layer, x + buttonW + gap, buttonY, buttonW, ACTION_H, callLabel, () => this.humanAct("call"), {
      enabled: myTurn,
      variant: "primary",
      hint: "Q",
    });
    this.raiseButtonText = this.button(
      layer,
      x + (buttonW + gap) * 2,
      buttonY,
      buttonW,
      ACTION_H,
      state.curBet > 0 ? `Raise ${this.raiseValue}` : `Bet ${this.raiseValue}`,
      () => this.humanAct("raise", this.raiseValue),
      { enabled: myTurn && Boolean(legal?.canRaise), variant: "accent", hint: "B" },
    );
    this.button(
      layer,
      x + (buttonW + gap) * 3,
      buttonY,
      buttonW,
      ACTION_H,
      "All-in",
      () => this.humanAct("allin"),
      { enabled: myTurn && me.chips > toCall, variant: "ghost", hint: `A ${legal?.maxTo ?? me.chips}` },
    );
  }

  private renderRaiseSlider(
    layer: Phaser.GameObjects.Container,
    x: number,
    y: number,
    width: number,
    legal: LegalMoves,
    enabled: boolean,
  ): void {
    const min = legal.minTo;
    const max = Math.max(legal.minTo, legal.maxTo);
    const value = this.clamp(this.raiseValue, min, max);
    this.raiseValue = value;
    const presetsW = PRESET_W * 4 + 3 * 3;
    const trackWidth = Math.max(48, width - presetsW - 8);
    const trackY = Math.round(y + SLIDER_ROW_H / 2);

    const track = this.add.graphics();
    layer.add(track);
    wellRect(track, x, trackY - 5, trackWidth, 10, MIX.silverLight, {
      thickness: 1,
      light: PAPER,
      dark: CHROME_DARK,
    });
    for (let tick = 10; tick < trackWidth - 2; tick += 10) {
      pixelRect(track, x + tick, trackY - 3, 1, 6, CHROME_DARK);
    }

    const knob = this.add.graphics();
    layer.add(knob);
    this.knobGraphics = knob;
    this.knobGeometry = { x, y: trackY, width: trackWidth, min, max };
    this.raiseLabel = null;

    if (enabled) {
      const zone = this.add.zone(x, y, trackWidth, SLIDER_ROW_H).setOrigin(0).setInteractive({ useHandCursor: true });
      zone.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
        this.draggingRaise = true;
        this.dragRaise(pointer);
      });
      zone.on("pointermove", (pointer: Phaser.Input.Pointer) => {
        if (this.draggingRaise) this.dragRaise(pointer);
      });
      zone.on("pointerup", () => {
        this.draggingRaise = false;
      });
      layer.add(zone);
    }

    const presets: [string, number][] = [
      ["MIN", min],
      ["1/2", this.clamp((this.session.state?.curBet ?? 0) + Math.max(1, Math.round(legal.pot * 0.5)), min, max)],
      ["POT", this.clamp((this.session.state?.curBet ?? 0) + Math.max(1, legal.pot), min, max)],
      ["MAX", max],
    ];
    presets.forEach(([label, preset], index) => {
      this.button(
        layer,
        x + trackWidth + 8 + index * (PRESET_W + 3),
        y,
        PRESET_W,
        SLIDER_ROW_H,
        label,
        () => {
          this.raiseValue = preset;
          this.refresh();
        },
        { enabled, variant: "ghost", size: 12 },
      );
    });

    this.redrawKnob();
  }

  private dragRaise(pointer: Phaser.Input.Pointer): void {
    const { x, width, min, max } = this.knobGeometry;
    const ratio = this.clamp((pointer.x - x) / Math.max(1, width), 0, 1);
    const raw = min + ratio * (max - min);
    const step = Math.max(1, Math.round((this.session.state?.level.sb ?? 10) / 2));
    this.raiseValue = this.clamp(Math.round(raw / step) * step, min, max);
    this.redrawKnob();
  }

  private redrawKnob(): void {
    const knob = this.knobGraphics;
    if (!knob) return;
    const { x, y, width, min, max } = this.knobGeometry;
    const value = this.raiseValue;
    const ratio = max > min ? (value - min) / (max - min) : 0;
    const knobX = Math.round(x + width * ratio);
    knob.clear();
    if (knobX - x > 2) {
      pixelRect(knob, x + 2, y - 1, knobX - x - 2, 3, VGA.navy);
    }
    bevelRect(knob, knobX - 5, y - 6, 10, 13, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 1,
    });
    pixelRect(knob, knobX - 1, y - 3, 2, 7, VGA.navy);
    this.raiseLabel?.setText(`TO ${value}`);
    const curBet = this.session.state?.curBet ?? 0;
    this.raiseButtonText?.setText(`${curBet > 0 ? "Raise" : "Bet"} ${value}`);
  }

  /* -------------------------------- banner -------------------------------- */

  private renderBanner(state: PokerState, m: Metrics): void {
    const layer = this.bannerLayer;
    if (!layer) return;
    const u = m.unit;
    if (state.phase === "idle") {
      const cx = m.width / 2;
      const cy = (m.tableTop + m.tableBottom) / 2;
      this.text(layer, cx, cy - 40, "TEXAS HOLD'EM", 24, TEXT.silver, 0.5, 0.5, "display");
      this.button(layer, cx - 80, cy - 10, 160, ACTION_H, "DEAL", () => this.session.begin(), {
        variant: "primary",
        size: 14,
        hint: "N",
      });
      return;
    }
    if (state.phase !== "handEnd" || !state.banner) return;
    const x = Math.round(m.margin);
    const y = Math.round(m.tableTop);
    const width = Math.round(m.width - m.margin * 2);
    const height = Math.round(m.tableBottom - m.tableTop);

    const shade = this.add.graphics();
    layer.add(shade);
    ditherFill(shade, x, y, width, height, MIX.night, VGA.black, DITHER.check25, 4);

    const panelW = Math.min(width - 40, 460);
    const buttonY = y + height - ACTION_H - 4;
    const panelH = Math.max(56, Math.min(buttonY - y - 10, Math.round(150 * Math.max(0.9, u))));
    const panelX = Math.round(m.width / 2 - panelW / 2);
    const panelY = Math.min(
      Math.round(y + Math.max(6, (height - panelH) / 2 - 12)),
      buttonY - panelH - 6,
    );

    const frame = this.add.graphics();
    layer.add(frame);
    hardShadow(frame, panelX, panelY, panelW, panelH, 3);
    bevelRect(frame, panelX, panelY, panelW, panelH, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    pixelRect(frame, panelX + 4, panelY + 4, panelW - 8, 20, VGA.navy);
    pixelRect(frame, panelX + 4, panelY + 24, panelW - 8, 2, MIX.deepNavy);

    this.text(layer, panelX + panelW / 2, panelY + 14, state.banner.title, 14, TEXT.white, 0.5, 0.5);

    const bodyX = panelX + 10;
    const bodyY = panelY + 32;
    const bodyW = panelW - 20;
    const bodyH = Math.max(16, panelH - 32 - 8);
    wellRect(frame, bodyX, bodyY, bodyW, bodyH, PAPER, { thickness: 1, light: PAPER, dark: CHROME_DARK });
    const lineCount = Math.max(1, Math.min(3, Math.floor((bodyH - 6) / 15)));
    const lines = state.banner.lines.slice(0, lineCount);
    lines.forEach((line, index) => {
      this.text(
        layer,
        bodyX + bodyW / 2,
        bodyY + 6 + index * 15,
        fitText(line, Math.floor((bodyW - 12) / 7)),
        12,
        TEXT.black,
        0.5,
        0,
      );
    });

    this.button(layer, m.width / 2 - 80, buttonY, 160, ACTION_H, "NEXT HAND", () => this.session.nextHand(), {
      variant: "primary",
      size: 14,
      hint: "N",
    });
  }

  /* ---------------------------------- HUD --------------------------------- */

  private updateHud(): void {
    const state = this.session.state;
    this.shell.setChip(
      "level",
      this.session.onlineMode ? "Online" : levelLabel(this.session.levelIndex),
    );
    this.shell.setChip("blinds", state ? `${state.level.sb}/${state.level.bb}` : "-");
    this.shell.setChip("hand", String(this.session.handNum));
    this.shell.setChip("chips", String(this.session.myChips));
    this.shell.setChip("pot", String(this.session.pot));
    this.shell.setChip(
      "best",
      this.session.onlineMode ? `Room ${this.session.online?.code ?? ""}` : String(this.session.bestLevel),
    );
  }

  /* --------------------------------- result -------------------------------- */

  private handleLevelEnd(result: PokerLevelResult): void {
    this.updateHud();
    this.cancelResult();
    this.resultTimer = this.time.delayedCall(RESULT_DELAY, () => {
      this.resultTimer = null;
      this.showResult(result);
    });
  }

  private showResult(result: PokerLevelResult): void {
    if (this.session.onlineMode) {
      this.shell.showDialog("result", {
        title: result.cleared ? "You win!" : "You lose",
        body: `Room ${this.session.online?.code ?? ""}. ${result.hands} hand${result.hands === 1 ? "" : "s"}.`,
        actions: [
          { label: "Rematch", variant: "primary", onClick: () => this.restartLevel() },
          { label: "Close" },
        ],
      });
      return;
    }
    const title = result.cleared
      ? result.cheated
        ? "Level cleared with cheats"
        : result.newBest
          ? "New best level!"
          : "Level cleared!"
      : "You busted";
    const actions: DialogAction[] = result.cleared
      ? [
          { label: "Replay", onClick: () => this.restartLevel() },
          { label: "Next level", variant: "primary", onClick: () => this.nextLevel() },
        ]
      : [
          { label: "Retry level", variant: "primary", onClick: () => this.restartLevel() },
          {
            label: "Level 1",
            onClick: () => {
              this.session.startAt(1);
              this.lastTurnKey = "";
              this.refresh();
            },
          },
        ];
    const parts = [
      `Level ${result.level} \u00b7 ${result.hands} hand${result.hands === 1 ? "" : "s"}.`,
      result.cleared ? "All rivals busted." : "Your stack is gone.",
      `Best level ${result.best}.`,
    ];
    if (result.cheated) parts.push("Cheat run - progress was not saved.");
    this.shell.showDialog("result", { title, body: parts.join(" "), actions });
  }
}

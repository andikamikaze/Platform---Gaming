/*
 * Phaser view for Roulette. Rules, payouts, the duel engine and the bot live
 * in logic.ts; campaign/progress in levels.ts/session.ts. This file draws the
 * wheel, betting table, chips and player cards in the shared pixel kit (OS 9x
 * chrome, dithered felt, VT323 display numbers), and turns pointer, keyboard
 * and touch-pad input into table actions.
 */
import Phaser from "phaser";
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
  pixelEllipseOutline,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  wellRect,
  type PixelTextSize,
} from "../../engine/pixel";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import {
  OUTSIDE_BETS,
  WHEEL_ORDER,
  pocketColor,
  type Bets,
  type CheatKind,
  type PocketColor,
  type RouletteState,
} from "./logic";
import { RouletteSession, type RouletteLevelResult } from "./session";

const C = cartridge("roulette");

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
const NAVY = VGA.navy;
const GOLD = C.reward;

const TEXT = {
  white: hex(VGA.white),
  black: hex(VGA.black),
  muted: hex(MIX.inkMuted),
  navy: hex(VGA.navy),
  red: hex(VGA.red),
  maroon: hex(VGA.maroon),
  green: hex(VGA.green),
  lime: hex(VGA.lime),
  gold: hex(VGA.yellow),
  silver: hex(MIX.silverLight),
} as const;

interface TileTone {
  fill: number;
  light: number;
  dark: number;
  text: string;
}

/* Pocket colours: saturated wedges on the wheel, beveled tiles on the table. */
const POCKET_FILL: Readonly<Record<PocketColor, number>> = {
  red: VGA.red,
  black: MIX.deepGray,
  green: VGA.green,
};

const POCKET_TILE: Readonly<Record<PocketColor, TileTone>> = {
  red: { fill: VGA.maroon, light: VGA.red, dark: MIX.deepMaroon, text: TEXT.white },
  black: { fill: MIX.deepGray, light: MIX.inkMuted, dark: VGA.black, text: TEXT.white },
  green: { fill: VGA.green, light: VGA.lime, dark: MIX.deepGreen, text: TEXT.white },
};

const POCKET_TEXT: Readonly<Record<PocketColor, string>> = {
  red: TEXT.maroon,
  black: TEXT.black,
  green: TEXT.green,
};

const OUTSIDE_TILE: Readonly<Record<"red" | "black" | "plain", TileTone>> = {
  red: { fill: VGA.maroon, light: VGA.red, dark: MIX.deepMaroon, text: TEXT.white },
  black: { fill: MIX.deepGray, light: MIX.inkMuted, dark: VGA.black, text: TEXT.white },
  plain: { fill: CHROME, light: CHROME_LIGHT, dark: CHROME_DARK, text: TEXT.black },
};

const STEP = 360 / WHEEL_ORDER.length;
const RESULT_DELAY = 450;

export interface RouletteSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

interface Metrics {
  width: number;
  height: number;
  unit: number;
  margin: number;
  gap: number;
  cardsTop: number;
  cardsHeight: number;
  wheelTop: number;
  wheelSize: number;
  wheelRow: number;
  infoLeft: number;
  infoWidth: number;
  outsideTop: number;
  outsideHeight: number;
  outsideCols: number;
  gridTop: number;
  cellHeight: number;
  chipsTop: number;
  chipsHeight: number;
  controlsTop: number;
  controlsHeight: number;
}

interface ButtonOptions {
  enabled?: boolean;
  variant?: "primary" | "danger" | "accent" | "ghost";
  size?: number;
}

interface TextOptions {
  family?: "ui" | "display";
  bold?: boolean;
  wrap?: number;
}

/** Clamp arbitrary layout sizes onto the tested pixel-font steps. */
function snapTextSize(size: number): PixelTextSize {
  if (size <= 13) return 12;
  if (size <= 15) return 14;
  if (size <= 20) return 16;
  if (size <= 28) return 24;
  return 32;
}

/** Trim a line to the room it has; the ellipsis keeps it honest. */
function fitText(value: string, maxChars: number): string {
  if (maxChars <= 3) return "";
  return value.length <= maxChars ? value : `${value.slice(0, maxChars - 3)}...`;
}

/** Casino chip colours per denomination, kept inside the VGA set. */
function chipColor(value: number): number {
  if (value >= 100) return VGA.black;
  if (value >= 50) return VGA.red;
  if (value >= 25) return VGA.green;
  if (value >= 10) return VGA.blue;
  return VGA.maroon;
}

function chipDark(value: number): number {
  if (value >= 100) return MIX.deepGray;
  if (value >= 50) return MIX.deepMaroon;
  if (value >= 25) return MIX.deepGreen;
  if (value >= 10) return VGA.navy;
  return MIX.deepMaroon;
}

export class RouletteScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: RouletteSceneHooks;
  private readonly session: RouletteSession;

  private wall: Phaser.GameObjects.TileSprite | null = null;
  private cardsLayer: Phaser.GameObjects.Container | null = null;
  private wheelLayer: Phaser.GameObjects.Container | null = null;
  private infoLayer: Phaser.GameObjects.Container | null = null;
  private tableLayer: Phaser.GameObjects.Container | null = null;
  private controlsLayer: Phaser.GameObjects.Container | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;

  private wheel: Phaser.GameObjects.Container | null = null;
  private ball: Phaser.GameObjects.Graphics | null = null;
  private wheelCenter = { x: 0, y: 0 };
  private wheelRadius = 60;
  private wheelAngle = 0;
  private ballAngle = -Math.PI / 2;

  private chip = 5;
  private cursor = { row: 1, col: 6 };
  private peekOn = false;

  private ready = false;
  private readonly timers = new Set<Phaser.Time.TimerEvent>();
  private resultTimer: Phaser.Time.TimerEvent | null = null;
  private toastTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, hooks: RouletteSceneHooks) {
    super("roulette");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new RouletteSession(
      {
        onHud: () => this.refresh(),
        onLevelEnd: (result) => this.handleLevelEnd(result),
      },
      {
        later: (ms, fn) => this.later(ms, fn),
        clearTimers: () => this.clearTimers(),
      },
    );
    this.chip = this.session.level.chips[0] ?? this.session.level.minBet;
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
        patternTexture(this, "roulette-wall", WALL_DEEP, WALL, DITHER.check25, 2),
      )
      .setOrigin(0)
      .setDepth(0);
    this.cardsLayer = this.add.container(0, 0).setDepth(1);
    this.wheelLayer = this.add.container(0, 0).setDepth(2);
    this.infoLayer = this.add.container(0, 0).setDepth(3);
    this.tableLayer = this.add.container(0, 0).setDepth(4);
    this.controlsLayer = this.add.container(0, 0).setDepth(5);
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

    this.input.mouse?.disableContextMenu();
    this.bindInput();
    this.scale.on("resize", this.refresh, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.refresh, this);
      this.clearTimers();
      this.cancelResult();
      this.toastTimer?.remove(false);
      this.toastTimer = null;
      this.input.keyboard?.removeAllListeners();
      this.wall = null;
    });

    this.ready = true;
    this.session.begin();
  }

  update(_time: number, delta: number): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (this.shell.consumePress(0, "bet")) this.bet(this.cursorSpot());
    if (this.shell.consumePress(0, "spin")) this.spin();
    if (this.shell.consumePress(0, "undo")) this.undo();
    if (this.shell.consumePress(0, "hint")) this.showHint();
    if (this.shell.consumePress(0, "up")) this.moveCursor(0, -1);
    if (this.shell.consumePress(0, "down")) this.moveCursor(0, 1);
    if (this.shell.consumePress(0, "left")) this.moveCursor(-1, 0);
    if (this.shell.consumePress(0, "right")) this.moveCursor(1, 0);

    const state = this.session.state;
    if (state?.phase === "spinning" && this.wheel) {
      this.wheelAngle = (this.wheelAngle + delta * 0.5) % 360;
      this.wheel.setAngle(this.wheelAngle);
      this.ballAngle -= delta * 0.0016;
      this.positionBall();
    }
  }

  /* ------------------------------- public API ----------------------------- */

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.cancelResult();
    this.clearTimers();
    this.session.restart();
    this.chip = this.session.level.chips[0] ?? this.session.level.minBet;
    this.refresh();
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.cancelResult();
    this.clearTimers();
    this.session.newGame();
    this.chip = this.session.level.chips[0] ?? this.session.level.minBet;
    this.refresh();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.cancelResult();
    this.clearTimers();
    this.session.next();
    this.chip = this.session.level.chips[0] ?? this.session.level.minBet;
    this.refresh();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.shell.hideDialog("result");
    this.cancelResult();
    this.clearTimers();
    this.session.cheatGoTo(index);
    this.chip = this.session.level.chips[0] ?? this.session.level.minBet;
    this.refresh();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    return {
      level: session.levelIndex,
      hint: "Jumps are practice runs; progress and best scores are not saved.",
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
  }

  /* ------------------------------- cheat bridge ---------------------------- */

  get peekEnabled(): boolean {
    return this.peekOn;
  }

  get cheated(): boolean {
    return this.session.cheated;
  }

  nextNumberText(): string {
    const next = this.session.peekNext();
    return next === null ? "?" : `${next} (${pocketColor(next)})`;
  }

  togglePeek(): boolean {
    this.peekOn = !this.peekOn;
    this.refresh();
    return this.peekOn;
  }

  cheat(kind: CheatKind): void {
    const ok = this.session.cheat(kind);
    if (!ok) this.toast("That cheat is not available right now.");
    this.refresh();
  }

  /* -------------------------------- helpers ------------------------------- */

  private later(ms: number, fn: () => void): void {
    const timer = this.time.delayedCall(ms, () => {
      this.timers.delete(timer);
      if (this.shell.isPaused() || this.shell.isDialogOpen()) {
        this.later(120, fn);
        return;
      }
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

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen();
  }

  private refresh(): void {
    if (!this.ready) return;
    this.render();
    this.updateHud();
    this.session.maybeBot();
  }

  private toast(message: string): void {
    const text = this.toastText;
    if (!text) return;
    this.toastTimer?.remove(false);
    text.setText(message).setVisible(true).setAlpha(1);
    text.setPosition(Math.round(this.scale.width / 2), Math.round(this.metrics().wheelTop + 8));
    this.toastTimer = this.time.delayedCall(2400, () => {
      this.toastTimer = null;
      text.setVisible(false);
    });
  }

  /* --------------------------------- input -------------------------------- */

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    const chips = (): readonly number[] => this.session.level.chips;
    const pickChip = (index: number): void => {
      const value = chips()[index];
      if (value !== undefined) {
        this.chip = value;
        this.render();
      }
    };
    keyboard?.on("keydown-ONE", () => pickChip(0));
    keyboard?.on("keydown-TWO", () => pickChip(1));
    keyboard?.on("keydown-THREE", () => pickChip(2));
    keyboard?.on("keydown-FOUR", () => pickChip(3));
    keyboard?.on("keydown-FIVE", () => pickChip(4));
    keyboard?.on("keydown-Q", () => this.bet("red"));
    keyboard?.on("keydown-W", () => this.bet("black"));
    keyboard?.on("keydown-E", () => this.bet("even"));
    keyboard?.on("keydown-O", () => this.bet("odd"));
    keyboard?.on("keydown-L", () => this.bet("low"));
    keyboard?.on("keydown-I", () => this.bet("high"));
    keyboard?.on("keydown-SPACE", (event: KeyboardEvent) => {
      event.preventDefault();
      this.spin();
    });
    keyboard?.on("keydown-ENTER", () => this.bet(this.cursorSpot()));
    keyboard?.on("keydown-U", () => this.undo());
    keyboard?.on("keydown-BACKSPACE", (event: KeyboardEvent) => {
      event.preventDefault();
      this.undo();
    });
    keyboard?.on("keydown-K", () => this.clear());
    keyboard?.on("keydown-F", () => this.showHint());
    keyboard?.on("keydown-H", () => this.toggleHelp());
    keyboard?.on("keydown-C", () => this.toggleCheats());
    keyboard?.on("keydown-R", () => {
      if (!this.isFrozen()) this.restartLevel();
    });
    keyboard?.on("keydown-LEFT", () => this.moveCursor(-1, 0));
    keyboard?.on("keydown-RIGHT", () => this.moveCursor(1, 0));
    keyboard?.on("keydown-UP", () => this.moveCursor(0, -1));
    keyboard?.on("keydown-DOWN", () => this.moveCursor(0, 1));

    // Wheel over the chip row changes the selected chip (legacy behaviour).
    this.input.on(
      "wheel",
      (
        _pointer: Phaser.Input.Pointer,
        _over: Phaser.GameObjects.GameObject[],
        _deltaX: number,
        deltaY: number,
      ) => {
        if (this.isFrozen()) return;
        const chips = this.session.level.chips;
        const index = chips.indexOf(this.chip);
        if (index < 0) return;
        const next = chips[(index + (deltaY > 0 ? 1 : -1) + chips.length) % chips.length];
        if (next !== undefined) {
          this.chip = next;
          this.render();
        }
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

  private moveCursor(dx: number, dy: number): void {
    this.cursor.col = Math.max(0, Math.min(12, this.cursor.col + dx));
    this.cursor.row = Math.max(0, Math.min(2, this.cursor.row + dy));
    this.render();
  }

  private cursorSpot(): string {
    return this.cursor.col === 0 ? "n0" : `n${this.cursor.col * 3 - this.cursor.row}`;
  }

  private bet(spot: string): void {
    if (this.isFrozen()) return;
    if (!this.session.isMyTurn()) return;
    const bank = this.session.bank();
    const chip = this.chip <= bank ? this.chip : (this.session.level.chips.filter((v) => v <= bank).pop() ?? this.chip);
    if (chip > bank) return;
    this.chip = chip;
    this.session.bet(spot, chip);
  }

  private undo(): void {
    if (this.isFrozen()) return;
    this.session.undo();
  }

  private remove(spot: string): void {
    if (this.isFrozen()) return;
    this.session.remove(spot);
  }

  private clear(): void {
    if (this.isFrozen()) return;
    this.session.clear();
  }

  private spin(): void {
    if (this.isFrozen()) return;
    if (!this.session.spin()) this.toast("Place at least one chip before spinning.");
  }

  private showHint(): void {
    if (this.isFrozen()) return;
    const hint = this.session.hint();
    this.toast(hint ?? "No decision to hint right now.");
  }

  /* -------------------------------- metrics ------------------------------- */

  private metrics(): Metrics {
    const width = this.scale.width;
    const height = this.scale.height;
    const unit = Math.max(0.55, Math.min(1.15, Math.min(width / 720, height / 640)));
    const margin = 8;
    const gap = 5 * unit;
    const cardsHeight = Math.max(32, 52 * unit);
    const cardsTop = margin;
    const outsideCols = width >= 560 ? 6 : 3;
    const outsideRows = Math.ceil(OUTSIDE_BETS.length / outsideCols);
    // 12px labels are the smallest tested font, so outside cells keep a floor.
    const outsideHeight = outsideRows * Math.max(20, 24 * unit);
    const cellHeight = Math.max(20 * unit, Math.min(30 * unit, height * 0.045));
    const gridHeight = cellHeight * 3;
    const chipsHeight = 34 * unit;
    const controlsHeight = 34 * unit;
    const controlsTop = height - margin - controlsHeight;
    const chipsTop = controlsTop - gap - chipsHeight;
    const gridTop = chipsTop - gap - gridHeight;
    const outsideTop = gridTop - gap - outsideHeight;
    const wheelTop0 = cardsTop + cardsHeight + gap;
    const wheelRow = Math.max(70 * unit, outsideTop - gap - wheelTop0);
    const wheelSize = Math.max(70 * unit, Math.min(wheelRow, width * 0.4, 190 * unit));
    const wheelTop = wheelTop0 + (wheelRow - wheelSize) / 2;
    const infoLeft = margin + wheelSize + gap * 2;
    return {
      width,
      height,
      unit,
      margin,
      gap,
      cardsTop,
      cardsHeight,
      wheelTop,
      wheelSize,
      wheelRow,
      infoLeft,
      infoWidth: width - margin - infoLeft,
      outsideTop,
      outsideHeight,
      outsideCols,
      gridTop,
      cellHeight,
      chipsTop,
      chipsHeight,
      controlsTop,
      controlsHeight,
    };
  }

  /* -------------------------------- render -------------------------------- */

  private render(): void {
    const state = this.session.state;
    if (!state || !this.ready) return;
    this.wall?.setSize(this.scale.width, this.scale.height);
    for (const layer of [this.cardsLayer, this.wheelLayer, this.infoLayer, this.tableLayer, this.controlsLayer]) {
      layer?.removeAll(true);
    }
    this.wheel = null;
    this.ball = null;
    const m = this.metrics();
    this.renderCards(state, m);
    this.renderWheel(state, m);
    this.renderInfo(state, m);
    this.renderTable(state, m);
    this.renderControls(state, m);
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
    const style = pixelTextStyle(snapTextSize(size), color, {
      family: options.family,
      bold: options.bold,
    });
    if (options.wrap && options.wrap > 0) style.wordWrap = { width: Math.max(40, Math.round(options.wrap)) };
    const label = this.add.text(Math.round(x), Math.round(y), value, style).setOrigin(originX, originY);
    layer.add(label);
    return label;
  }

  /* --------------------------------- cards -------------------------------- */

  private renderCards(state: RouletteState, m: Metrics): void {
    const layer = this.cardsLayer;
    if (!layer) return;
    const gap = m.gap;
    const width = Math.round((m.width - m.margin * 2 - gap) / 2);
    const height = Math.round(m.cardsHeight);
    const compact = height < 52;
    const mySeat = this.session.mySeat();
    for (let seat = 0; seat < 2; seat += 1) {
      const x = Math.round(m.margin + seat * (width + gap));
      const y = Math.round(m.cardsTop);
      const active = state.phase === "bet" && state.turn === seat;
      const mine = seat === mySeat;
      const g = this.add.graphics();
      layer.add(g);

      hardShadow(g, x, y, width, height, 2, INK);
      bevelRect(g, x, y, width, height, {
        fill: CHROME,
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
      pixelRect(g, x + 2, y + 2, width - 4, 14, active ? VGA.blue : NAVY);
      if (active) {
        pixelRect(g, x + 2, y + 16, width - 4, 2, GOLD);
      }

      const name = `${mine ? "YOU" : "BOT"} \u00b7 P${seat + 1}`;
      this.text(layer, x + 6, y + 4, fitText(name, Math.max(3, Math.floor((width - 14) / 7))), 12, TEXT.white, 0, 0, {
        bold: true,
      });

      const wellY = compact ? y + 17 : y + 19;
      const wellH = compact ? 12 : 14;
      wellRect(g, x + 4, wellY, width - 8, wellH, PAPER, { thickness: 1, light: PAPER, dark: CHROME_DARK });
      this.text(layer, x + 8, wellY, "BANK", 12, TEXT.navy);
      this.text(layer, x + width - 8, wellY, String(state.banks[seat] ?? 0), 12, TEXT.black, 1, 0);

      if (!compact) {
        const spins = state.spins[seat] ?? 0;
        const onTable = Object.values(state.bets[seat] ?? {}).reduce((total, bet) => total + bet.amount, 0);
        this.text(layer, x + 6, y + height - 14, `SPINS ${spins}/${state.level.limit}`, 12, TEXT.muted);
        this.text(
          layer,
          x + width - 6,
          y + height - 14,
          `TABLE ${onTable}`,
          12,
          onTable > 0 ? TEXT.maroon : TEXT.muted,
          1,
          0,
        );
      }
    }
  }

  /* --------------------------------- wheel -------------------------------- */

  private renderWheel(state: RouletteState, m: Metrics): void {
    const layer = this.wheelLayer;
    if (!layer) return;
    const size = m.wheelSize;
    const cx = Math.round(m.margin + size / 2);
    const cy = Math.round(m.wheelTop + size / 2);
    this.wheelCenter = { x: cx, y: cy };
    const radius = Math.max(24, Math.round(size / 2 - 8));
    this.wheelRadius = radius;

    /* Hard offset shade instead of a blur. */
    const shade = this.add.graphics();
    layer.add(shade);
    pixelEllipse(shade, cx + 2, cy + 3, radius + 3, radius + 3, MIX.night);

    const container = this.add.container(cx, cy);
    const g = this.add.graphics();
    container.add(g);

    /* Wooden rim, then the pocket disc. Red is the base; black wedges and the
     * green zero are scanned on top so the disc stays pixel-stepped. */
    pixelEllipse(g, 0, 0, radius + 3, radius + 3, RAIL);
    pixelEllipseOutline(g, 0, 0, radius + 3, radius + 3, RAIL_LIGHT, 1);
    pixelEllipseOutline(g, 0, 0, radius + 1, radius + 1, RAIL_DARK, 1);
    pixelEllipse(g, 0, 0, radius, radius, POCKET_FILL.red);
    const half = (STEP / 2) * (Math.PI / 180);
    const samples = Math.max(2, Math.ceil(STEP / 3));
    for (let index = 0; index < WHEEL_ORDER.length; index += 1) {
      const color = pocketColor(WHEEL_ORDER[index] ?? 0);
      if (color === "red") continue;
      const center = (index * STEP - 90) * (Math.PI / 180);
      const points: Array<[number, number]> = [[0, 0]];
      for (let step = 0; step <= samples; step += 1) {
        const angle = center - half + (2 * half * step) / samples;
        points.push([Math.round(Math.cos(angle) * radius), Math.round(Math.sin(angle) * radius)]);
      }
      fillPolygon(g, points, POCKET_FILL[color]);
    }

    /* Pocket separators and the white zero marker. */
    if (radius >= 40) {
      for (let index = 0; index < WHEEL_ORDER.length; index += 1) {
        const angle = (index * STEP - 90 - STEP / 2) * (Math.PI / 180);
        pixelLine(g, 0, 0, Math.cos(angle) * radius, Math.sin(angle) * radius, MIX.silverLight, 1);
      }
    }
    const zeroAngle = (WHEEL_ORDER.indexOf(0) * STEP - 90) * (Math.PI / 180);
    pixelLine(
      g,
      Math.cos(zeroAngle) * radius * 0.55,
      Math.sin(zeroAngle) * radius * 0.55,
      Math.cos(zeroAngle) * radius,
      Math.sin(zeroAngle) * radius,
      VGA.white,
      2,
    );

    if (state.phase !== "spinning" && state.last) {
      this.wheelAngle = -WHEEL_ORDER.indexOf(state.last.n) * STEP;
      this.ballAngle = -Math.PI / 2;
    } else if (state.phase === "spinning") {
      this.ballAngle = -Math.PI / 2;
    }
    container.setAngle(this.wheelAngle);
    layer.add(container);
    this.wheel = container;

    /* Static hub: the winning pocket reads out in the middle. */
    const hub = this.add.graphics();
    layer.add(hub);
    const hubR = Math.max(10, Math.round(radius * 0.42));
    pixelEllipse(hub, cx, cy, hubR, hubR, PAPER);
    pixelEllipseOutline(hub, cx, cy, hubR, hubR, CHROME_DARK, 1);
    pixelEllipseOutline(hub, cx, cy, Math.max(6, hubR - 3), Math.max(6, hubR - 3), NAVY, 2);
    const shown = state.phase === "spinning" ? "?" : state.last ? String(state.last.n) : "\u2014";
    const shownColor =
      state.last && state.phase !== "spinning" ? POCKET_TEXT[pocketColor(state.last.n)] : TEXT.navy;
    this.text(layer, cx, cy, shown, hubR >= 22 ? 24 : 12, shownColor, 0.5, 0.5, { family: "display" });

    /* Fixed pointer at the top of the wheel. */
    const pointer = this.add.graphics();
    layer.add(pointer);
    const tipY = cy - radius - 1;
    const baseY = Math.max(Math.round(m.wheelTop) + 2, cy - radius - 7);
    fillPolygon(pointer, [[cx - 6, baseY], [cx + 6, baseY], [cx, tipY]], INK);
    fillPolygon(pointer, [[cx - 4, baseY + 1], [cx + 4, baseY + 1], [cx, tipY - 1]], GOLD);

    /* Ball: a small pixel dot that keeps its own orbit. */
    this.ball = this.add.graphics();
    layer.add(this.ball);
    this.positionBall();
  }

  private positionBall(): void {
    const ball = this.ball;
    if (!ball) return;
    const radius = this.wheelRadius * 0.84;
    const x = Math.round(this.wheelCenter.x + Math.cos(this.ballAngle) * radius);
    const y = Math.round(this.wheelCenter.y + Math.sin(this.ballAngle) * radius);
    const r = this.wheelRadius >= 50 ? 2 : 1;
    ball.clear();
    pixelEllipse(ball, x, y, r + 1, r + 1, INK);
    pixelEllipse(ball, x, y, r, r, PAPER);
  }

  /* --------------------------------- info --------------------------------- */

  private renderInfo(state: RouletteState, m: Metrics): void {
    const layer = this.infoLayer;
    if (!layer) return;
    const x = Math.round(m.infoLeft);
    const y = Math.round(m.wheelTop);
    const width = Math.max(80, Math.round(m.infoWidth));
    const height = Math.max(40, Math.round(m.wheelSize));
    const pad = 6;
    const innerW = width - pad * 2;

    const g = this.add.graphics();
    layer.add(g);
    hardShadow(g, x, y, width, height, 2, INK);
    bevelRect(g, x, y, width, height, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    pixelRect(g, x + 2, y + 2, width - 4, 14, NAVY);
    this.text(layer, x + pad, y + 4, "ROULETTE", 12, TEXT.white, 0, 0, { bold: true });
    if (width >= 150) {
      this.text(layer, x + width - pad, y + 4, `LVL ${state.level.num}`, 12, TEXT.silver, 1, 0);
    }

    /* Result banner: pocket swatch plus the display number. */
    const bannerY = y + 19;
    const bannerH = height >= 64 ? 24 : 16;
    wellRect(g, x + pad, bannerY, innerW, bannerH, PAPER, { thickness: 1, light: PAPER, dark: CHROME_DARK });
    const spinning = state.phase === "spinning";
    const last = state.last;
    const tone = last ? POCKET_TILE[pocketColor(last.n)] : null;
    const swatch = Boolean(tone) && !spinning && bannerH >= 24;
    if (tone && swatch) {
      pixelRect(g, x + pad + 4, bannerY + 6, 12, 12, tone.fill);
      pixelRect(g, x + pad + 4, bannerY + 6, 12, 1, tone.light);
      pixelRect(g, x + pad + 4, bannerY + 6, 1, 12, tone.light);
    }
    const banner = spinning ? "NO MORE BETS" : last ? `${last.n} ${pocketColor(last.n).toUpperCase()}` : "PLACE YOUR BETS";
    const bannerColor = spinning ? TEXT.navy : last ? POCKET_TEXT[pocketColor(last.n)] : TEXT.navy;
    const bannerX = swatch ? x + pad + 20 : x + pad + 4;
    const bannerSize = bannerH >= 24 ? 24 : 12;
    this.text(
      layer,
      bannerX,
      bannerY + bannerH / 2,
      fitText(banner, Math.max(4, Math.floor((x + pad + innerW - bannerX) / (bannerSize * 0.6)))),
      bannerSize,
      bannerColor,
      0,
      0.5,
      { family: bannerSize >= 24 ? "display" : "ui" },
    );

    /* Stacked lines, bottom-capped by the results strip. */
    const showResults = height >= 96;
    const resultsY = showResults ? y + height - 18 : y + height + 1;
    const bottomLimit = resultsY - 2;
    let rowY = bannerY + bannerH + 4;
    const row = (value: string, color: string, options: TextOptions = {}): void => {
      if (rowY + 13 > bottomLimit) return;
      this.text(layer, x + pad, rowY, fitText(value, Math.max(4, Math.floor(innerW / 7))), 12, color, 0, 0, options);
      rowY += 14;
    };

    const mySeat = this.session.mySeat();
    const myTurn = state.phase === "bet" && state.turn === mySeat;
    const sub = spinning
      ? "The wheel is spinning..."
      : last
        ? last.ret > 0
          ? `Paid ${last.ret} (net ${last.delta >= 0 ? "+" : ""}${last.delta})`
          : `No winning bet (stake ${last.stake})`
        : "Choose a chip, tap the table, spin.";
    row(sub, TEXT.muted);

    const status = this.shell.isPaused()
      ? "Paused"
      : state.phase === "over"
        ? state.winner === -1
          ? "Draw"
          : state.winner === mySeat
            ? "You win!"
            : "You lose"
        : spinning
          ? "Wheel spinning..."
          : myTurn
            ? "Your turn - place bets"
            : "Bot is thinking...";
    const statusColor = this.shell.isPaused()
      ? TEXT.maroon
      : state.phase === "over"
        ? state.winner === mySeat
          ? TEXT.green
          : state.winner === -1
            ? TEXT.navy
            : TEXT.maroon
        : myTurn
          ? TEXT.green
          : TEXT.navy;
    row(status, statusColor, { bold: myTurn });

    row(`Draw: ${state.first === mySeat ? "you" : "bot"} start - you are P${mySeat + 1}`, TEXT.muted);
    if (this.peekOn) row(`Peek: next ${state.nextN} (${pocketColor(state.nextN)})`, TEXT.maroon);
    row("Numbers 35:1 - outside bets 1:1", TEXT.muted);

    if (showResults) {
      pixelRect(g, x + pad, resultsY - 4, innerW, 1, CHROME_DARK);
      pixelRect(g, x + pad, resultsY - 3, innerW, 1, CHROME_LIGHT);
      this.text(layer, x + pad, resultsY + 1, "LAST", 12, TEXT.navy);
      if (state.results.length === 0) {
        this.text(layer, x + pad + 32, resultsY + 1, "NO SPINS YET", 12, TEXT.muted);
      } else {
        let rx = x + pad + 32;
        for (const n of state.results) {
          if (rx + 18 > x + width - pad) break;
          const pocket = POCKET_TILE[pocketColor(n)];
          bevelRect(g, rx, resultsY, 18, 14, {
            fill: pocket.fill,
            light: pocket.light,
            dark: pocket.dark,
            thickness: 1,
          });
          this.text(layer, rx + 9, resultsY + 2, String(n), 12, TEXT.white, 0.5, 0);
          rx += 20;
        }
      }
    }
  }

  /* --------------------------------- table -------------------------------- */

  private renderTable(state: RouletteState, m: Metrics): void {
    const layer = this.tableLayer;
    if (!layer) return;
    const myTurn = state.phase === "bet" && state.turn === this.session.mySeat();
    const bets: Bets = this.session.bets();

    /* Rail frame around a sunken, dithered felt well. */
    const feltX = Math.round(m.margin - 3);
    const feltY = Math.round(m.outsideTop - 3);
    const feltW = Math.round(m.width - feltX * 2);
    const feltH = Math.round(m.gridTop + m.cellHeight * 3 - feltY + 3);
    const frame = this.add.graphics();
    layer.add(frame);
    hardShadow(frame, feltX, feltY, feltW, feltH, 2, INK);
    bevelRect(frame, feltX, feltY, feltW, feltH, {
      fill: RAIL,
      light: RAIL_LIGHT,
      dark: RAIL_DARK,
      thickness: 2,
    });
    bevelRect(frame, feltX + 2, feltY + 2, feltW - 4, feltH - 4, {
      raised: false,
      fill: FELT_DEEP,
      light: INK,
      dark: RAIL_LIGHT,
      thickness: 2,
    });
    const felt = this.add
      .tileSprite(
        feltX + 4,
        feltY + 4,
        feltW - 8,
        feltH - 8,
        patternTexture(this, "roulette-felt", FELT_DEEP, FELT, DITHER.check25, 4),
      )
      .setOrigin(0);
    layer.add(felt);

    /* Outside bets. */
    const columns = m.outsideCols;
    const gap = 3;
    const cellWidth = (m.width - m.margin * 2 - gap * (columns - 1)) / columns;
    const cellHeight = m.outsideHeight / Math.ceil(OUTSIDE_BETS.length / columns) - gap;
    OUTSIDE_BETS.forEach((entry, index) => {
      const col = index % columns;
      const row = Math.floor(index / columns);
      const x = m.margin + col * (cellWidth + gap);
      const y = m.outsideTop + row * (cellHeight + gap);
      this.spotButton(layer, x, y, cellWidth, cellHeight, entry.label, entry.id, bets, myTurn, entry.tone);
    });

    /* Number grid: zero spans three rows, then 12 columns x 3 rows. */
    const gridWidth = m.width - m.margin * 2;
    const colWidth = gridWidth / 13;
    const cellGap = 2;
    const cursor = this.cursorSpot();
    const winning = state.phase === "spinning" ? -1 : state.last?.n ?? -1;
    const zeroHeight = m.cellHeight * 3 - cellGap;
    this.numberCell(
      layer, m.margin, m.gridTop, colWidth - cellGap, zeroHeight, 0, cursor, bets, myTurn, winning === 0,
    );
    for (let row = 0; row < 3; row += 1) {
      for (let col = 1; col <= 12; col += 1) {
        const n = col * 3 - row;
        const x = m.margin + col * colWidth;
        const y = m.gridTop + row * m.cellHeight;
        this.numberCell(
          layer,
          x,
          y,
          colWidth - cellGap,
          m.cellHeight - cellGap,
          n,
          cursor,
          bets,
          myTurn,
          n === winning,
        );
      }
    }
  }

  private spotButton(
    layer: Phaser.GameObjects.Container,
    x: number,
    y: number,
    width: number,
    height: number,
    label: string,
    spot: string,
    bets: Bets,
    enabled: boolean,
    tone: "red" | "black" | "plain",
  ): void {
    const g = this.add.graphics();
    layer.add(g);
    const px = Math.round(x);
    const py = Math.round(y);
    const w = Math.round(width);
    const h = Math.round(height);
    const palette = OUTSIDE_TILE[tone];
    bevelRect(g, px, py, w, h, {
      fill: enabled ? palette.fill : MIX.silverLight,
      light: enabled ? palette.light : CHROME_LIGHT,
      dark: enabled ? palette.dark : VGA.gray,
      thickness: 2,
    });
    if (enabled && tone === "plain") pixelRect(g, px + 3, py + 3, w - 6, 1, CHROME_LIGHT);
    this.text(
      layer,
      px + w / 2,
      py + h / 2,
      label,
      12,
      enabled ? palette.text : TEXT.muted,
      0.5,
      0.5,
    );
    const bet = bets[spot];
    if (bet && bet.amount > 0) this.chipBadge(layer, px, py, w, h, bet.amount);
    if (!enabled) return;
    const zone = this.add.zone(x, y, width, height).setOrigin(0).setInteractive({ useHandCursor: true });
    zone.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
      if (pointer.rightButtonDown()) this.remove(spot);
      else this.bet(spot);
    });
    layer.add(zone);
  }

  private numberCell(
    layer: Phaser.GameObjects.Container,
    x: number,
    y: number,
    width: number,
    height: number,
    n: number,
    cursor: string,
    bets: Bets,
    enabled: boolean,
    winning: boolean,
  ): void {
    const spot = `n${n}`;
    const g = this.add.graphics();
    layer.add(g);
    const px = Math.round(x);
    const py = Math.round(y);
    const w = Math.round(width);
    const h = Math.round(height);
    const pocket = POCKET_TILE[pocketColor(n)];
    const thickness = h >= 22 ? 2 : 1;
    bevelRect(g, px, py, w, h, {
      fill: enabled ? pocket.fill : MIX.silverLight,
      light: enabled ? pocket.light : CHROME_LIGHT,
      dark: enabled ? pocket.dark : VGA.gray,
      thickness,
    });
    if (winning) {
      pixelRect(g, px, py, w, 2, GOLD);
      pixelRect(g, px, py + h - 2, w, 2, GOLD);
      pixelRect(g, px, py, 2, h, GOLD);
      pixelRect(g, px + w - 2, py, 2, h, GOLD);
    } else if (cursor === spot) {
      pixelRect(g, px, py, w, 2, VGA.cyan);
      pixelRect(g, px, py + h - 2, w, 2, VGA.cyan);
      pixelRect(g, px, py, 2, h, VGA.cyan);
      pixelRect(g, px + w - 2, py, 2, h, VGA.cyan);
    }

    const bet = bets[spot];
    const hasBet = Boolean(bet && bet.amount > 0);
    this.text(
      layer,
      hasBet ? px + 4 : px + w / 2,
      hasBet ? py + 2 : py + h / 2,
      String(n),
      h >= 26 ? 14 : 12,
      enabled ? TEXT.white : TEXT.muted,
      hasBet ? 0 : 0.5,
      hasBet ? 0 : 0.5,
    );
    if (bet && bet.amount > 0) this.chipBadge(layer, px, py, w, h, bet.amount);
    if (!enabled) return;
    const zone = this.add.zone(x, y, width, height).setOrigin(0).setInteractive({ useHandCursor: true });
    zone.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
      if (pointer.rightButtonDown()) this.remove(spot);
      else this.bet(spot);
    });
    layer.add(zone);
  }

  /** Beveled chip stack in a cell corner; the amount prints when it fits. */
  private chipBadge(
    layer: Phaser.GameObjects.Container,
    x: number,
    y: number,
    width: number,
    height: number,
    amount: number,
  ): void {
    const w = Math.round(width);
    const h = Math.round(height);
    if (w < 10 || h < 8) return;
    const g = this.add.graphics();
    layer.add(g);
    const rx = Math.max(4, Math.min(12, Math.floor(w / 2) - 1));
    const ry = Math.max(3, Math.min(7, Math.floor(h / 2) - 1));
    const cx = Math.round(x + w - rx - 1);
    const cy = Math.round(y + h - ry - 1);
    const color = chipColor(amount);
    const dark = chipDark(amount);
    if (ry >= 4) pixelEllipse(g, cx, cy + 1, rx, ry, dark);
    pixelEllipse(g, cx, cy, rx, ry, color);
    pixelEllipseOutline(g, cx, cy, rx, ry, VGA.white, 1);
    if (rx >= 8 && ry >= 5) {
      pixelEllipseOutline(g, cx, cy, rx - 3, Math.max(1, ry - 2), VGA.white, 1);
    }
    const value = String(amount);
    if (rx * 2 >= value.length * 7 + 4 && ry >= 6) {
      this.text(layer, cx, cy, value, 12, TEXT.white, 0.5, 0.5);
    }
  }

  /* -------------------------------- controls ------------------------------- */

  private renderControls(state: RouletteState, m: Metrics): void {
    const layer = this.controlsLayer;
    if (!layer) return;
    const myTurn = state.phase === "bet" && state.turn === this.session.mySeat();
    const bank = this.session.bank();
    const stake = this.session.tableTotal();

    /* Chip stacks: beveled ellipses, gold brackets on the selected one. */
    const chips = state.level.chips;
    if (!chips.includes(this.chip)) this.chip = chips[0] ?? state.level.minBet;
    const radius = Math.min(13 * m.unit, (m.chipsHeight - 4) / 2);
    let x = m.margin + radius + 2;
    const cy = Math.round(m.chipsTop + m.chipsHeight / 2);
    for (const value of chips) {
      this.chipButton(layer, x, cy, radius, value, myTurn && value <= bank, value === this.chip, () => {
        this.chip = value;
        this.render();
      });
      x += radius * 2 + 8;
    }

    /* Bet tally in a sunken well at the right of the chip row. */
    const betW = Math.min(100, Math.max(64, Math.round(m.width * 0.16)));
    const betX = Math.round(m.width - m.margin - betW);
    const betY = cy - 8;
    const betG = this.add.graphics();
    layer.add(betG);
    wellRect(betG, betX, betY, betW, 16, PAPER, { thickness: 1, light: PAPER, dark: CHROME_DARK });
    this.text(layer, betX + 4, betY + 2, "BET", 12, TEXT.navy);
    this.text(layer, betX + betW - 4, betY + 2, String(stake), 12, stake > 0 ? TEXT.maroon : TEXT.muted, 1, 0);

    /* Action buttons. */
    const gap = 4;
    const y = Math.round(m.controlsTop);
    const height = Math.round(m.controlsHeight);
    const smallWidth = (m.width - m.margin * 2 - gap * 3) * 0.2;
    const spinWidth = m.width - m.margin * 2 - smallWidth * 3 - gap * 3;
    this.button(
      layer,
      m.margin,
      y,
      spinWidth,
      height,
      stake > 0 ? `Spin \u00b7 ${stake}` : "Spin",
      () => this.spin(),
      { enabled: myTurn && stake > 0, variant: "primary", size: 14 },
    );
    this.button(layer, m.margin + spinWidth + gap, y, smallWidth, height, "Undo", () => this.undo(), {
      enabled: myTurn && stake > 0,
    });
    this.button(layer, m.margin + spinWidth + (smallWidth + gap) * 2, y, smallWidth, height, "Clear", () => this.clear(), {
      enabled: myTurn && stake > 0,
    });
    this.button(
      layer,
      m.margin + spinWidth + (smallWidth + gap) * 3,
      y,
      smallWidth,
      height,
      "Hint",
      () => this.showHint(),
      { enabled: true, variant: "accent" },
    );
  }

  private chipButton(
    layer: Phaser.GameObjects.Container,
    x: number,
    y: number,
    radius: number,
    value: number,
    enabled: boolean,
    selected: boolean,
    onClick: () => void,
  ): void {
    const g = this.add.graphics();
    layer.add(g);
    const r = Math.max(4, Math.round(radius));
    const ry = Math.max(2, Math.round(r * 0.6));
    const cx = Math.round(x);
    const cy = Math.round(y);
    const color = enabled ? chipColor(value) : MIX.silverLight;
    const dark = enabled ? chipDark(value) : VGA.gray;

    pixelEllipse(g, cx, cy + 2, r, ry, dark);
    pixelEllipse(g, cx, cy + 1, r, ry, color);
    pixelEllipse(g, cx, cy, r, ry, color);
    pixelEllipseOutline(g, cx, cy, r, ry, enabled ? VGA.white : VGA.gray, 1);
    if (r >= 8) {
      pixelEllipseOutline(g, cx, cy, Math.max(2, r - 3), Math.max(1, ry - 1), enabled ? VGA.white : VGA.gray, 1);
    }

    if (selected) {
      const bx = cx - r - 3;
      const by = cy - ry - 4;
      const spanX = r * 2 + 6;
      const spanY = ry * 2 + 8;
      const len = Math.max(4, Math.round(r * 0.45));
      const t = 2;
      pixelRect(g, bx, by, len, t, GOLD);
      pixelRect(g, bx, by, t, len, GOLD);
      pixelRect(g, bx + spanX - len, by, len, t, GOLD);
      pixelRect(g, bx + spanX - t, by, t, len, GOLD);
      pixelRect(g, bx, by + spanY - t, len, t, GOLD);
      pixelRect(g, bx, by + spanY - len, t, len, GOLD);
      pixelRect(g, bx + spanX - len, by + spanY - t, len, t, GOLD);
      pixelRect(g, bx + spanX - t, by + spanY - len, t, len, GOLD);
    }

    const valueText = String(value);
    if (r >= 9 && r * 2 >= valueText.length * 7 + 2) {
      this.text(layer, cx, cy, valueText, 12, enabled ? TEXT.white : TEXT.muted, 0.5, 0.5);
    }
    if (!enabled) return;
    const zone = this.add
      .zone(x - radius, y - radius, radius * 2, radius * 2)
      .setOrigin(0)
      .setInteractive({ useHandCursor: true });
    zone.on("pointerdown", onClick);
    layer.add(zone);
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
        ? NAVY
        : variant === "danger"
          ? VGA.maroon
          : variant === "accent"
            ? VGA.cyan
            : CHROME;
    const light = !enabled
      ? CHROME_LIGHT
      : variant === "primary"
        ? VGA.blue
        : variant === "danger"
          ? C.danger
          : variant === "accent"
            ? VGA.white
            : CHROME_LIGHT;
    const dark = !enabled
      ? VGA.gray
      : variant === "primary"
        ? MIX.deepNavy
        : variant === "danger"
          ? MIX.deepMaroon
          : variant === "accent"
            ? VGA.teal
            : CHROME_DARK;
    bevelRect(g, x, y, width, height, { fill, light, dark, thickness: 2 });
    if (enabled && variant === "ghost") pixelRect(g, x + 3, y + 3, width - 6, 1, CHROME_LIGHT);

    const textColor = !enabled
      ? TEXT.muted
      : variant === "primary" || variant === "danger"
        ? TEXT.white
        : TEXT.black;
    const size = options.size ?? 12;
    this.text(
      layer,
      x + width / 2,
      y + height / 2,
      fitText(label, Math.max(3, Math.floor((width - 8) / (size * 0.6)))),
      size,
      textColor,
      0.5,
      0.5,
    );
    if (!enabled) return;
    const zone = this.add.zone(x, y, width, height).setOrigin(0).setInteractive({ useHandCursor: true });
    zone.on("pointerdown", onClick);
    layer.add(zone);
  }

  /* ---------------------------------- HUD --------------------------------- */

  private updateHud(): void {
    const state = this.session.state;
    const level = this.session.level;
    const mySeat = this.session.mySeat();
    this.shell.setChip("level", this.session.levelChip);
    this.shell.setChip("bank", String(state?.banks[mySeat] ?? level.start));
    this.shell.setChip("bet", String(this.session.tableTotal()));
    this.shell.setChip("target", String(level.target));
    this.shell.setChip("spins", `${state?.spins[mySeat] ?? 0}/${level.limit}`);
    this.shell.setChip("best", this.session.bestBank > 0 ? String(this.session.bestBank) : "\u2014");
  }

  /* --------------------------------- result -------------------------------- */

  private handleLevelEnd(result: RouletteLevelResult): void {
    this.updateHud();
    this.cancelResult();
    this.resultTimer = this.time.delayedCall(RESULT_DELAY, () => {
      this.resultTimer = null;
      if (!this.ready) return;
      if (this.shell.isDialogOpen()) {
        this.handleLevelEnd(result);
        return;
      }
      this.showResult(result);
    });
  }

  private showResult(result: RouletteLevelResult): void {
    const title = result.cleared
      ? result.cheated
        ? "Level cleared with cheats"
        : result.newBest
          ? "New best bankroll!"
          : "Level cleared!"
      : "Level failed";
    const parts = [
      `Level ${result.level}: bank ${result.bank} / target ${result.target}.`,
      `${result.spins}/${result.limit} spins.`,
      `Best bank ${result.bestBank} \u00b7 best level ${result.bestLevel}.`,
    ];
    if (result.cheated) parts.push("Cheat run - campaign progress was not saved.");
    const actions: DialogAction[] = result.cleared
      ? [
          { label: "Replay", onClick: () => this.restartLevel() },
          {
            label: result.endless ? `Endless ${result.level + 1}` : `Next level ${result.level + 1}`,
            variant: "primary",
            onClick: () => this.nextLevel(),
          },
        ]
      : [
          { label: "Retry level", variant: "primary", onClick: () => this.restartLevel() },
          {
            label: "Level 1",
            onClick: () => {
              this.session.startAt(1);
              this.chip = this.session.level.chips[0] ?? this.session.level.minBet;
              this.refresh();
            },
          },
        ];
    this.shell.showDialog("result", { title, body: parts.join(" "), actions });
  }
}

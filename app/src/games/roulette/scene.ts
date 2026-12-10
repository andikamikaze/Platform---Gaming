/*
 * Phaser view for Roulette. Rules, payouts, the duel engine and the bot live
 * in logic.ts; campaign/progress in levels.ts/session.ts. This file draws the
 * wheel, betting table, chips and player cards, and turns pointer, keyboard
 * and touch-pad input into table actions.
 */
import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  OUTSIDE_BETS,
  POCKET_COLORS,
  WHEEL_ORDER,
  pocketColor,
  type Bets,
  type CheatKind,
  type PocketColor,
  type RouletteState,
} from "./logic";
import { RouletteSession, type RouletteLevelResult } from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0b1120;
const PANEL = tokenColor("color-surface", "dark") ?? 0x171b23;
const EDGE = tokenColor("color-border", "dark") ?? 0x2b3340;
const TEXT = tokenValue("color-text", "dark") || "#e8ecf3";
const MUTED = tokenValue("color-text-muted", "dark") || "#9aa4b5";
const ACCENT = tokenColor("color-primary", "dark") ?? 0x34d399;
const DANGER = tokenColor("color-danger", "dark") ?? 0xf87171;
const AMBER = 0xf59e0b;

const FELT = 0x0f3d2e;
const FELT_EDGE = 0x1f6f4a;
const WHEEL_RIM = 0xd1d5db;
const WHEEL_HUB = 0xf9fafb;

const POCKET_FILL: Readonly<Record<PocketColor, number>> = {
  red: 0xdc2626,
  black: 0x1f2937,
  green: 0x059669,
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

export class RouletteScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: RouletteSceneHooks;
  private readonly session: RouletteSession;

  private cardsLayer: Phaser.GameObjects.Container | null = null;
  private wheelLayer: Phaser.GameObjects.Container | null = null;
  private infoLayer: Phaser.GameObjects.Container | null = null;
  private tableLayer: Phaser.GameObjects.Container | null = null;
  private controlsLayer: Phaser.GameObjects.Container | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;

  private wheel: Phaser.GameObjects.Container | null = null;
  private ball: Phaser.GameObjects.Arc | null = null;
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
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.cardsLayer = this.add.container(0, 0).setDepth(1);
    this.wheelLayer = this.add.container(0, 0).setDepth(2);
    this.infoLayer = this.add.container(0, 0).setDepth(3);
    this.tableLayer = this.add.container(0, 0).setDepth(4);
    this.controlsLayer = this.add.container(0, 0).setDepth(5);
    this.toastText = this.add
      .text(0, 0, "", {
        fontFamily: "monospace",
        fontSize: "11px",
        color: "#ffffff",
        backgroundColor: "#0f172a",
        padding: { left: 10, right: 10, top: 5, bottom: 5 },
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

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.cancelResult();
    this.clearTimers();
    this.session.next();
    this.chip = this.session.level.chips[0] ?? this.session.level.minBet;
    this.refresh();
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
    text.setPosition(this.scale.width / 2, this.metrics().wheelTop + 8);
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
    const cardsHeight = 52 * unit;
    const cardsTop = margin;
    const outsideCols = width >= 560 ? 6 : 3;
    const outsideRows = Math.ceil(OUTSIDE_BETS.length / outsideCols);
    const outsideHeight = outsideRows * 24 * unit;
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

  private label(
    layer: Phaser.GameObjects.Container,
    x: number,
    y: number,
    value: string,
    size: number,
    color: string,
    originX = 0,
    originY = 0,
    wrapWidth = 0,
  ): Phaser.GameObjects.Text {
    const text = this.add
      .text(x, y, value, {
        fontFamily: "monospace",
        fontSize: `${Math.max(8, Math.round(size))}px`,
        color,
        ...(wrapWidth > 0 ? { wordWrap: { width: Math.max(40, wrapWidth) } } : {}),
      })
      .setOrigin(originX, originY);
    layer.add(text);
    return text;
  }

  /* --------------------------------- cards -------------------------------- */

  private renderCards(state: RouletteState, m: Metrics): void {
    const layer = this.cardsLayer;
    if (!layer) return;
    const gap = m.gap;
    const width = (m.width - m.margin * 2 - gap) / 2;
    const mySeat = this.session.mySeat();
    for (let seat = 0; seat < 2; seat += 1) {
      const x = m.margin + seat * (width + gap);
      const y = m.cardsTop;
      const active = state.phase === "bet" && state.turn === seat;
      const graphics = this.add.graphics();
      graphics.fillStyle(PANEL, 0.96);
      graphics.fillRoundedRect(x, y, width, m.cardsHeight, 8);
      graphics.lineStyle(active ? 2 : 1, active ? AMBER : EDGE, active ? 1 : 0.8);
      graphics.strokeRoundedRect(x, y, width, m.cardsHeight, 8);
      layer.add(graphics);

      const name = seat === mySeat ? "YOU" : "BOT";
      const tag = `P${seat + 1}`;
      this.label(layer, x + 8, y + 5, `${name} \u00b7 ${tag}`, 9 * m.unit, active ? "#fcd34d" : MUTED);
      this.label(layer, x + 8, y + 17, String(state.banks[seat] ?? 0), 17 * m.unit, TEXT);
      const spins = state.spins[seat] ?? 0;
      const onTable = Object.values(state.bets[seat] ?? {}).reduce((total, bet) => total + bet.amount, 0);
      this.label(
        layer,
        x + 8,
        y + m.cardsHeight - 13 * m.unit,
        `Spins ${spins}/${state.level.limit} \u00b7 Table ${onTable}`,
        8.5 * m.unit,
        MUTED,
      );
    }
  }

  /* --------------------------------- wheel -------------------------------- */

  private renderWheel(state: RouletteState, m: Metrics): void {
    const layer = this.wheelLayer;
    if (!layer) return;
    const size = m.wheelSize;
    const cx = m.margin + size / 2;
    const cy = m.wheelTop + size / 2;
    this.wheelCenter = { x: cx, y: cy };
    const radius = Math.max(30, size / 2 - 8);
    this.wheelRadius = radius;

    const container = this.add.container(cx, cy);
    const graphics = this.add.graphics();
    for (let index = 0; index < WHEEL_ORDER.length; index += 1) {
      const n = WHEEL_ORDER[index] ?? 0;
      const color = pocketColor(n);
      const center = (index * STEP - 90) * (Math.PI / 180);
      const half = (STEP / 2) * (Math.PI / 180);
      graphics.fillStyle(POCKET_FILL[color], 1);
      graphics.beginPath();
      graphics.slice(0, 0, radius, center - half, center + half, false, 0.001);
      graphics.closePath();
      graphics.fillPath();
    }
    graphics.lineStyle(1, 0xffffff, 0.45);
    for (let index = 0; index < WHEEL_ORDER.length; index += 1) {
      const angle = (index * STEP - 90 - STEP / 2) * (Math.PI / 180);
      graphics.lineBetween(0, 0, Math.cos(angle) * radius, Math.sin(angle) * radius);
    }
    graphics.lineStyle(2.5, WHEEL_RIM, 1);
    graphics.strokeCircle(0, 0, radius);
    graphics.fillStyle(WHEEL_HUB, 1);
    graphics.fillCircle(0, 0, radius * 0.42);
    graphics.lineStyle(1, WHEEL_RIM, 1);
    graphics.strokeCircle(0, 0, radius * 0.42);
    graphics.fillStyle(AMBER, 1);
    graphics.fillCircle(0, 0, radius * 0.12);
    container.add(graphics);

    if (radius >= 46) {
      for (let index = 0; index < WHEEL_ORDER.length; index += 1) {
        const n = WHEEL_ORDER[index] ?? 0;
        const angle = (index * STEP - 90) * (Math.PI / 180);
        const text = this.add
          .text(Math.cos(angle) * radius * 0.72, Math.sin(angle) * radius * 0.72, String(n), {
            fontFamily: "monospace",
            fontSize: `${Math.max(5, Math.round(radius * 0.1))}px`,
            color: "#ffffff",
          })
          .setOrigin(0.5);
        container.add(text);
      }
    }

    // Pointer at the top of the wheel (fixed, does not rotate).
    const pointer = this.add.graphics();
    pointer.fillStyle(AMBER, 1);
    pointer.fillTriangle(cx - 6, cy - radius - 15, cx + 6, cy - radius - 15, cx, cy - radius - 3);
    layer.add(pointer);

    if (state.phase !== "spinning" && state.last) {
      this.wheelAngle = -WHEEL_ORDER.indexOf(state.last.n) * STEP;
      this.ballAngle = -Math.PI / 2;
    } else if (state.phase === "spinning") {
      this.ballAngle = -Math.PI / 2;
    }
    container.setAngle(this.wheelAngle);
    layer.add(container);
    this.wheel = container;

    this.ball = this.add.circle(0, 0, Math.max(3, size * 0.022), 0xffffff).setStrokeStyle(1, 0x94a3b8);
    layer.add(this.ball);
    this.positionBall();
  }

  private positionBall(): void {
    if (!this.ball) return;
    const radius = this.wheelRadius * 0.84;
    this.ball.setPosition(
      this.wheelCenter.x + Math.cos(this.ballAngle) * radius,
      this.wheelCenter.y + Math.sin(this.ballAngle) * radius,
    );
  }

  /* --------------------------------- info --------------------------------- */

  private renderInfo(state: RouletteState, m: Metrics): void {
    const layer = this.infoLayer;
    if (!layer) return;
    const x = m.infoLeft;
    const y = m.wheelTop;
    const width = Math.max(80, m.infoWidth);
    const height = m.wheelSize;
    const graphics = this.add.graphics();
    graphics.fillStyle(PANEL, 0.94);
    graphics.fillRoundedRect(x, y, width, height, 8);
    graphics.lineStyle(1, EDGE, 0.9);
    graphics.strokeRoundedRect(x, y, width, height, 8);
    layer.add(graphics);

    const pad = 7;
    const mySeat = this.session.mySeat();
    const myTurn = state.phase === "bet" && state.turn === mySeat;
    const banner = state.phase === "spinning" ? "NO MORE BETS" : state.last ? `${state.last.n} ${pocketColor(state.last.n).toUpperCase()}` : "Place your bets";
    const bannerColor = state.last && state.phase !== "spinning" ? POCKET_COLORS[pocketColor(state.last.n)] : TEXT;
    this.label(layer, x + pad, y + pad, banner, 14 * m.unit, bannerColor);

    const sub = state.phase === "spinning"
      ? "The wheel is spinning\u2026"
      : state.last
        ? state.last.ret > 0
          ? `Paid ${state.last.ret} (net ${state.last.delta >= 0 ? "+" : ""}${state.last.delta})`
          : `No winning bet (stake ${state.last.stake})`
        : "Choose a chip, tap the table, spin.";
    this.label(layer, x + pad, y + pad + 18 * m.unit, sub, 8.5 * m.unit, MUTED, 0, 0, width - pad * 2);

    const status = this.shell.isPaused()
      ? "Paused"
      : state.phase === "over"
        ? state.winner === -1
          ? "Draw"
          : state.winner === mySeat
            ? "You win!"
            : "You lose"
        : state.phase === "spinning"
          ? "Wheel spinning\u2026"
          : myTurn
            ? "Your turn - place bets"
            : "Bot is thinking\u2026";
    this.label(layer, x + pad, y + pad + 38 * m.unit, status, 9.5 * m.unit, myTurn ? "#a7f3d0" : TEXT);

    if (height >= 84) {
      this.label(
        layer,
        x + pad,
        y + pad + 52 * m.unit,
        `Draw: ${state.first === mySeat ? "you" : "bot"} start \u00b7 you are P${mySeat + 1}`,
        8 * m.unit,
        MUTED,
      );
    }

    if (this.peekOn) {
      this.label(layer, x + pad, y + pad + 64 * m.unit, `Peek: next ${state.nextN} (${pocketColor(state.nextN)})`, 8.5 * m.unit, "#fcd34d");
    }

    const resultsY = y + height - 16 * m.unit;
    if (height >= 96 && state.results.length > 0) {
      this.label(layer, x + pad, resultsY, "LAST", 7.5 * m.unit, MUTED);
      let rx = x + pad + 26 * m.unit;
      for (const n of state.results.slice(0, 8)) {
        const color = pocketColor(n);
        const chipGraphics = this.add.graphics();
        chipGraphics.fillStyle(POCKET_FILL[color], 1);
        chipGraphics.fillRoundedRect(rx, resultsY - 2, 16 * m.unit, 12 * m.unit, 3);
        layer.add(chipGraphics);
        this.label(layer, rx + 8 * m.unit, resultsY + 4 * m.unit, String(n), 7.5 * m.unit, "#ffffff", 0.5, 0.5);
        rx += 18 * m.unit;
        if (rx > x + width - 18 * m.unit) break;
      }
    }
  }

  /* --------------------------------- table -------------------------------- */

  private renderTable(state: RouletteState, m: Metrics): void {
    const layer = this.tableLayer;
    if (!layer) return;
    const myTurn = state.phase === "bet" && state.turn === this.session.mySeat();
    const bets: Bets = this.session.bets();

    // Felt backdrop behind the outside bets and the number grid.
    const felt = this.add.graphics();
    const feltX = m.margin - 3;
    const feltY = m.outsideTop - 3;
    const feltW = m.width - feltX * 2;
    const feltH = m.gridTop + m.cellHeight * 3 - feltY + 3;
    felt.fillStyle(FELT, 0.5);
    felt.fillRoundedRect(feltX, feltY, feltW, feltH, 8);
    felt.lineStyle(1, FELT_EDGE, 0.8);
    felt.strokeRoundedRect(feltX, feltY, feltW, feltH, 8);
    layer.add(felt);

    // Outside bets.
    const columns = m.outsideCols;
    const gap = 3;
    const cellWidth = (m.width - m.margin * 2 - gap * (columns - 1)) / columns;
    const cellHeight = m.outsideHeight / Math.ceil(OUTSIDE_BETS.length / columns) - gap;
    OUTSIDE_BETS.forEach((entry, index) => {
      const col = index % columns;
      const row = Math.floor(index / columns);
      const x = m.margin + col * (cellWidth + gap);
      const y = m.outsideTop + row * (cellHeight + gap);
      const fill = entry.tone === "red" ? 0xdc2626 : entry.tone === "black" ? 0x1f2937 : PANEL;
      this.spotButton(layer, x, y, cellWidth, cellHeight, entry.label, entry.id, bets, myTurn, fill, 9 * m.unit);
    });

    // Number grid: zero spans three rows, then 12 columns x 3 rows.
    const gridWidth = m.width - m.margin * 2;
    const colWidth = gridWidth / 13;
    const cellGap = 2;
    const cursor = this.cursorSpot();
    const zeroHeight = m.cellHeight * 3 - cellGap;
    this.numberCell(
      layer, m.margin, m.gridTop, colWidth - cellGap, zeroHeight, 0, cursor, bets, myTurn, 0x059669,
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
          POCKET_FILL[pocketColor(n)],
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
    fill: number,
    size: number,
  ): void {
    const graphics = this.add.graphics();
    graphics.fillStyle(fill, enabled ? 1 : 0.45);
    graphics.fillRoundedRect(x, y, width, height, 5);
    graphics.lineStyle(1, EDGE, 0.7);
    graphics.strokeRoundedRect(x, y, width, height, 5);
    layer.add(graphics);
    this.label(layer, x + width / 2, y + height / 2, label, size, "#ffffff", 0.5, 0.5);
    const bet = bets[spot];
    if (bet && bet.amount > 0) this.badge(layer, x + width - 2, y + 1, bet.amount);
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
    fill: number,
  ): void {
    const spot = `n${n}`;
    const graphics = this.add.graphics();
    graphics.fillStyle(fill, enabled ? 1 : 0.45);
    graphics.fillRoundedRect(x, y, width, height, 4);
    if (cursor === spot) {
      graphics.lineStyle(2, 0x3b82f6, 1);
      graphics.strokeRoundedRect(x + 1, y + 1, width - 2, height - 2, 4);
    }
    layer.add(graphics);
    this.label(layer, x + width / 2, y + height / 2, String(n), Math.min(10, height * 0.42), "#ffffff", 0.5, 0.5);
    const bet = bets[spot];
    if (bet && bet.amount > 0) this.badge(layer, x + width - 2, y + 1, bet.amount);
    if (!enabled) return;
    const zone = this.add.zone(x, y, width, height).setOrigin(0).setInteractive({ useHandCursor: true });
    zone.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
      if (pointer.rightButtonDown()) this.remove(spot);
      else this.bet(spot);
    });
    layer.add(zone);
  }

  private badge(layer: Phaser.GameObjects.Container, x: number, y: number, amount: number): void {
    const graphics = this.add.graphics();
    graphics.fillStyle(AMBER, 1);
    graphics.fillRoundedRect(x - 18, y - 5, 20, 10, 4);
    layer.add(graphics);
    this.label(layer, x - 8, y, String(amount), 7, "#ffffff", 0.5, 0.5);
  }

  /* -------------------------------- controls ------------------------------- */

  private renderControls(state: RouletteState, m: Metrics): void {
    const layer = this.controlsLayer;
    if (!layer) return;
    const myTurn = state.phase === "bet" && state.turn === this.session.mySeat();
    const bank = this.session.bank();
    const stake = this.session.tableTotal();

    // Chips.
    const chips = state.level.chips;
    if (!chips.includes(this.chip)) this.chip = chips[0] ?? state.level.minBet;
    const radius = Math.min(13 * m.unit, (m.chipsHeight - 4) / 2);
    let x = m.margin + radius + 2;
    const cy = m.chipsTop + m.chipsHeight / 2;
    for (const value of chips) {
      const enabled = myTurn && value <= bank;
      const selected = value === this.chip;
      const color = chipColor(value);
      const graphics = this.add.graphics();
      graphics.fillStyle(color, enabled ? 1 : 0.35);
      graphics.fillCircle(x, cy, radius);
      graphics.lineStyle(selected ? 3 : 1.5, selected ? AMBER : 0xffffff, enabled ? 0.9 : 0.3);
      graphics.strokeCircle(x, cy, selected ? radius - 1 : radius * 0.72);
      layer.add(graphics);
      this.label(layer, x, cy, String(value), Math.max(7, radius * 0.62), enabled ? "#ffffff" : "#94a3b8", 0.5, 0.5);
      if (enabled) {
        const zone = this.add.zone(x - radius, cy - radius, radius * 2, radius * 2).setOrigin(0).setInteractive({ useHandCursor: true });
        zone.on("pointerdown", () => {
          this.chip = value;
          this.render();
        });
        layer.add(zone);
      }
      x += radius * 2 + 8;
    }
    this.label(layer, m.width - m.margin, cy, `BET ${stake}`, 9 * m.unit, stake > 0 ? "#fcd34d" : MUTED, 1, 0.5);

    // Action buttons.
    const gap = 4;
    const y = m.controlsTop;
    const height = m.controlsHeight;
    const smallWidth = (m.width - m.margin * 2 - gap * 3) * 0.2;
    const spinWidth = m.width - m.margin * 2 - smallWidth * 3 - gap * 3;
    this.button(layer, m.margin, y, spinWidth, height, stake > 0 ? `Spin \u00b7 ${stake}` : "Spin", () => this.spin(), {
      enabled: myTurn && stake > 0,
      variant: "primary",
      size: 10.5 * m.unit,
    });
    this.button(layer, m.margin + spinWidth + gap, y, smallWidth, height, "Undo", () => this.undo(), {
      enabled: myTurn && stake > 0,
      size: 9 * m.unit,
    });
    this.button(layer, m.margin + spinWidth + (smallWidth + gap) * 2, y, smallWidth, height, "Clear", () => this.clear(), {
      enabled: myTurn && stake > 0,
      size: 9 * m.unit,
    });
    this.button(layer, m.margin + spinWidth + (smallWidth + gap) * 3, y, smallWidth, height, "Hint", () => this.showHint(), {
      enabled: true,
      variant: "accent",
      size: 9 * m.unit,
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
    const fill =
      variant === "primary" ? ACCENT : variant === "danger" ? 0x7f1d1d : variant === "accent" ? 0x1e3a8a : PANEL;
    const edge = variant === "danger" ? DANGER : variant === "accent" ? ACCENT : EDGE;
    const graphics = this.add.graphics();
    graphics.fillStyle(fill, enabled ? 0.95 : 0.4);
    graphics.fillRoundedRect(x, y, width, height, 6);
    graphics.lineStyle(1.2, edge, enabled ? 1 : 0.4);
    graphics.strokeRoundedRect(x, y, width, height, 6);
    layer.add(graphics);
    const text = this.label(
      layer,
      x + width / 2,
      y + height / 2,
      label,
      options.size ?? 10,
      enabled ? "#ffffff" : MUTED,
      0.5,
      0.5,
    );
    if (!enabled) text.setAlpha(0.6);
    if (enabled) {
      const zone = this.add.zone(x, y, width, height).setOrigin(0).setInteractive({ useHandCursor: true });
      zone.on("pointerdown", onClick);
      layer.add(zone);
    }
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

function chipColor(value: number): number {
  if (value >= 100) return 0x8b5cf6;
  if (value >= 50) return 0xf59e0b;
  if (value >= 25) return 0x10b981;
  if (value >= 10) return 0x3b82f6;
  return 0xef4444;
}

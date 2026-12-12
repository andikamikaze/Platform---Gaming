/*
 * Phaser view for Snakes and Ladders. Rules, board generation and campaign
 * state live in logic.ts/levels.ts/session.ts; this file draws the 10x10 board,
 * ladders, snakes, tokens and die, then turns pointer, keyboard and touch-pad
 * input into rolls.
 */
import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  BOARD_SIDE,
  DICE_FACES,
  LAST_SQUARE,
  START_SQUARE,
  type BoardJump,
  type RollOutcome,
  boardCell,
  cellSquare,
  jumpAt,
} from "./logic";
import { CAMPAIGN_LEVELS, levelLabel } from "./levels";
import { SnakesSession, type SnakesResult } from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const PANEL = tokenColor("color-surface", "dark") ?? 0x171b23;
const BORDER = tokenColor("color-border", "dark") ?? 0x2b3340;
const MUTED_TEXT = tokenValue("color-text-muted", "dark") || "#667085";
const HINT = tokenColor("color-warning", "dark") ?? 0xf0b357;
const HIGHLIGHT = tokenColor("color-primary", "dark") ?? 0x3b82f6;

const PLAYER_COLORS = [0xef4444, 0x3b82f6, 0x22c55e, 0xf59e0b] as const;
const SNAKE_COLORS = [0x63b189, 0x8fbf6a, 0x5bb3ae, 0xa9b95c] as const;
const LADDER_RAIL = 0xc98a3d;
const LADDER_RUNG = 0xe0a35c;
const CELL_LIGHT = 0xffffff;
const CELL_ALT = 0xeef1f4;
const START_FILL = 0xe9f7ef;
const FINISH_FILL = 0xfdeeee;
const SNAKE_EDGE = 0x1f2937;
const DIE_FILL = 0xffffff;
const DIE_PIP = 0x0f172a;

/** Pip positions as fractions of the die box. */
const DIE_PIPS: Record<number, ReadonlyArray<readonly [number, number]>> = {
  1: [[0.5, 0.5]],
  2: [
    [0.29, 0.29],
    [0.71, 0.71],
  ],
  3: [
    [0.29, 0.29],
    [0.5, 0.5],
    [0.71, 0.71],
  ],
  4: [
    [0.29, 0.29],
    [0.71, 0.29],
    [0.29, 0.71],
    [0.71, 0.71],
  ],
  5: [
    [0.29, 0.29],
    [0.71, 0.29],
    [0.5, 0.5],
    [0.29, 0.71],
    [0.71, 0.71],
  ],
  6: [
    [0.29, 0.22],
    [0.71, 0.22],
    [0.29, 0.5],
    [0.71, 0.5],
    [0.29, 0.78],
    [0.71, 0.78],
  ],
};

const HOP_MS = 140;
const PRE_JUMP_MS = 260;
const SLIDE_MS = 420;
const TAIL_MS = 180;
const DIE_TICK_MS = 80;
const DIE_TICKS = 7;
const HINT_MS = 2600;

export interface SnakesSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

interface BoardMetrics {
  left: number;
  top: number;
  cell: number;
  size: number;
}

interface DieMetrics {
  x: number;
  y: number;
  size: number;
}

interface Point {
  x: number;
  y: number;
}

export class SnakesScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: SnakesSceneHooks;
  readonly session: SnakesSession;

  private boardGraphics: Phaser.GameObjects.Graphics | null = null;
  private overlayGraphics: Phaser.GameObjects.Graphics | null = null;
  private dieGraphics: Phaser.GameObjects.Graphics | null = null;
  private boardZone: Phaser.GameObjects.Rectangle | null = null;
  private dieZone: Phaser.GameObjects.Rectangle | null = null;
  private captionText: Phaser.GameObjects.Text | null = null;
  private readonly labels: Phaser.GameObjects.Text[] = [];
  private readonly tokens: Phaser.GameObjects.Container[] = [];
  private readonly tokenDots: Array<[Phaser.GameObjects.Arc, Phaser.GameObjects.Arc]> = [];
  private readonly tokenSquares: number[] = [
    START_SQUARE,
    START_SQUARE,
    START_SQUARE,
    START_SQUARE,
  ];

  private metrics: BoardMetrics = { left: 0, top: 0, cell: 40, size: 400 };
  private dieMetrics: DieMetrics = { x: 0, y: 0, size: 52 };
  private busy = false;
  private hoverSquare: number | null = null;
  private hint: { die: number; final: number } | null = null;

  private animTimer: Phaser.Time.TimerEvent | null = null;
  private onlineVersion = -1;
  private aiTimer: Phaser.Time.TimerEvent | null = null;
  private hintTimer: Phaser.Time.TimerEvent | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, hooks: SnakesSceneHooks) {
    super("snakes-and-ladders");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new SnakesSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.handleResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.boardGraphics = this.add.graphics().setDepth(0);

    for (let square = START_SQUARE; square <= LAST_SQUARE; square += 1) {
      const label = this.add
        .text(0, 0, String(square), {
          fontFamily: "monospace",
          fontSize: "9px",
          color: MUTED_TEXT,
        })
        .setDepth(1);
      this.labels.push(label);
    }

    this.overlayGraphics = this.add.graphics().setDepth(2);
    this.boardZone = this.add
      .rectangle(0, 0, 10, 10, 0xffffff, 0.001)
      .setDepth(3)
      .setInteractive({ useHandCursor: true });
    this.boardZone.on("pointerdown", () => this.tryRoll());
    this.boardZone.on("pointermove", (pointer: Phaser.Input.Pointer) => this.inspectAt(pointer));
    this.boardZone.on("pointerout", () => this.clearInspect());

    for (let seat = 0; seat < 4; seat += 1) this.tokens.push(this.makeToken(seat));

    this.dieGraphics = this.add.graphics().setDepth(6);
    this.dieZone = this.add
      .rectangle(0, 0, 72, 72, 0xffffff, 0.001)
      .setDepth(7)
      .setInteractive({ useHandCursor: true });
    this.dieZone.on("pointerdown", () => this.tryRoll());

    this.captionText = this.add
      .text(0, 0, "", {
        fontFamily: "monospace",
        fontSize: "11px",
        color: MUTED_TEXT,
        align: "center",
        wordWrap: { width: 400, useAdvancedWrap: true },
      })
      .setOrigin(0.5)
      .setDepth(8);

    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.shutdown());

    this.showDie(this.session.die);
    this.setCaption(this.defaultCaption());
    this.updateHud();
  }

  update(): void {
    this.pollPad();
    this.updateAi();
    this.syncOnline();
  }

  private syncOnline(): void {
    const version = this.session.online?.version ?? -1;
    if (version === this.onlineVersion) return;
    this.onlineVersion = version;
    this.updateHud();
    if (this.busy) return;
    if (this.session.phase === "anim" && this.session.lastMove) {
      this.startRollAnimation(this.session.lastMove.outcome);
      return;
    }
    for (let seat = 0; seat < this.tokenSquares.length; seat += 1) {
      this.tokenSquares[seat] = this.session.positionOf(seat);
    }
    this.paintTokens(true);
    if (!this.shell.isDialogOpen() && !this.shell.isPaused()) {
      this.setCaption(this.defaultCaption());
    }
  }

  /* ------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    if (paused) {
      this.drainPad();
      this.scene.pause();
    } else {
      this.scene.resume();
    }
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.cancelAnimation();
    this.cancelResult();
    this.cancelAi();
    this.cancelHint();
    this.tweens.killAll();
    this.drainPad();
    this.session.restart();
    this.resetView();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.cancelAnimation();
    this.cancelResult();
    this.cancelAi();
    this.cancelHint();
    this.tweens.killAll();
    this.drainPad();
    this.session.next();
    this.resetView();
  }

  toggleSpeed(): number {
    if (this.busy) return this.session.speed;
    const speed = this.session.toggleSpeed();
    this.updateHud();
    this.setCaption(`Speed: ${this.session.speedLabel}.`);
    return speed;
  }

  showHint(): void {
    if (this.isFrozen() || !this.session.canRoll(this.session.onlineSeat)) return;
    const hint = this.session.hint();
    this.hint = { die: hint.die, final: hint.outcome.final };
    this.redrawOverlay();
    const jump = hint.outcome.jump;
    this.setCaption(
      `Hint: roll ${hint.die} to reach square ${hint.outcome.final}${jump ? ` (${jump.kind})` : ""}.`,
    );
    this.cancelHint();
    this.hintTimer = this.time.delayedCall(HINT_MS, () => {
      this.hintTimer = null;
      this.hint = null;
      this.redrawOverlay();
      this.setCaption(this.defaultCaption());
    });
  }

  get nextRoll(): number | null {
    return this.session.cheats.nextRoll;
  }

  get shield(): boolean {
    return this.session.cheats.shield;
  }

  get speedLabel(): string {
    return this.session.speedLabel;
  }

  cycleNextRoll(): number | null {
    return this.session.cycleNextRoll();
  }

  toggleShield(): boolean {
    return this.session.toggleShield();
  }

  teleport(square: number): boolean {
    if (!this.session.teleport(square)) return false;
    this.tokenSquares[0] = this.session.positions[0];
    this.paintTokens(true);
    this.updateHud();
    this.setCaption(this.session.message);
    return true;
  }

  skipBotTurn(): boolean {
    this.cancelAi();
    if (!this.session.skipBotTurn()) return false;
    this.updateHud();
    this.setCaption(this.session.message);
    return true;
  }

  instantWin(): void {
    if (!this.session.instantWin()) return;
    this.resetView();
  }

  loadSeed(raw: string): boolean {
    if (!this.session.loadSeed(raw)) return false;
    this.cancelAnimation();
    this.cancelAi();
    this.cancelHint();
    this.tweens.killAll();
    this.resetView();
    this.setCaption(this.session.message);
    return true;
  }

  /* ------------------------------- lifecycle -------------------------------- */

  private shutdown(): void {
    this.scale.off("resize", this.layout, this);
    this.cancelAnimation();
    this.cancelAi();
    this.cancelHint();
    this.cancelResult();
    this.tweens.killAll();
    this.input.keyboard?.removeAllListeners();
  }

  private resetView(): void {
    for (let seat = 0; seat < this.tokenSquares.length; seat += 1) {
      this.tokenSquares[seat] = this.session.positionOf(seat);
    }
    this.showDie(this.session.die);
    this.drawBoard();
    this.redrawOverlay();
    this.paintTokens(true);
    this.updateHud();
    this.setCaption(this.defaultCaption());
  }

  private cancelAnimation(): void {
    this.animTimer?.remove(false);
    this.animTimer = null;
    this.busy = false;
  }

  private cancelAi(): void {
    this.aiTimer?.remove(false);
    this.aiTimer = null;
  }

  private cancelHint(): void {
    this.hintTimer?.remove(false);
    this.hintTimer = null;
    this.hint = null;
  }

  private cancelResult(): void {
    this.resultTimer?.remove(false);
    this.resultTimer = null;
  }

  private drainPad(): void {
    for (const control of ["roll", "hint", "speed"]) this.shell.consumePress(0, control);
  }

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.session.over || this.busy;
  }

  /* --------------------------------- input ---------------------------------- */

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    keyboard.on("keydown-SPACE", (event: KeyboardEvent) => {
      event.preventDefault();
      this.tryRoll();
    });
    keyboard.on("keydown-ENTER", (event: KeyboardEvent) => {
      event.preventDefault();
      this.tryRoll();
    });
    keyboard.on("keydown-H", () => this.toggleHelp());
    keyboard.on("keydown-C", () => this.toggleCheats());
    keyboard.on("keydown-I", () => this.showHint());
    keyboard.on("keydown-R", () => {
      if (!this.shell.isPaused() && !this.shell.isDialogOpen()) this.restartLevel();
    });
    keyboard.on("keydown-N", () => {
      if (!this.shell.isPaused() && !this.shell.isDialogOpen()) this.restartLevel();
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

  private pollPad(): void {
    const roll = this.shell.consumePress(0, "roll");
    const hint = this.shell.consumePress(0, "hint");
    const speed = this.shell.consumePress(0, "speed");
    if (this.shell.isPaused()) return;
    if (roll) this.tryRoll();
    if (hint) this.showHint();
    if (speed) this.toggleSpeed();
  }

  private tryRoll(): void {
    if (this.isFrozen() || !this.session.canRoll(this.session.onlineSeat)) return;
    const outcome = this.session.roll(this.session.onlineSeat);
    if (!outcome) return;
    this.cancelHint();
    this.redrawOverlay();
    this.startRollAnimation(outcome);
  }

  /* -------------------------------- animation ------------------------------- */

  private scaled(ms: number): number {
    return Math.max(20, Math.round(ms * this.session.speed));
  }

  private startRollAnimation(outcome: RollOutcome): void {
    this.busy = true;
    this.updateHud();
    this.setCaption(this.session.message);
    const seat = this.session.lastMove?.seat ?? 0;
    this.animateDie(outcome.die, () => this.hopTo(outcome, seat, 0));
  }

  private animateDie(finalFace: number, done: () => void): void {
    let ticks = 0;
    const tick = (): void => {
      ticks += 1;
      this.showDie(Phaser.Math.Between(1, DICE_FACES));
      if (ticks < DIE_TICKS) {
        this.animTimer = this.time.delayedCall(this.scaled(DIE_TICK_MS), tick);
      } else {
        this.showDie(finalFace);
        this.animTimer = this.time.delayedCall(this.scaled(140), done);
      }
    };
    tick();
  }

  private hopTo(outcome: RollOutcome, seat: number, index: number): void {
    const square = outcome.path[index];
    if (square !== undefined) {
      this.tokenSquares[seat] = square;
      this.paintTokens(true);
      this.animTimer = this.time.delayedCall(this.scaled(HOP_MS), () => this.hopTo(outcome, seat, index + 1));
      return;
    }

    const jump = outcome.jump;
    if (jump) {
      this.animTimer = this.time.delayedCall(this.scaled(PRE_JUMP_MS), () => {
        this.tokenSquares[seat] = jump.to;
        this.paintTokens(false, this.scaled(SLIDE_MS));
        this.animTimer = this.time.delayedCall(this.scaled(SLIDE_MS), () => this.finishAnimation());
      });
      return;
    }

    this.animTimer = this.time.delayedCall(this.scaled(TAIL_MS), () => this.finishAnimation());
  }

  private finishAnimation(): void {
    this.animTimer = null;
    this.busy = false;
    for (let seat = 0; seat < this.tokenSquares.length; seat += 1) {
      this.tokenSquares[seat] = this.session.positionOf(seat);
    }
    this.paintTokens(true);
    this.session.completeMove();
    this.updateHud();
    if (!this.shell.isDialogOpen() && !this.shell.isPaused()) {
      this.setCaption(this.defaultCaption());
    }
  }

  private updateAi(): void {
    if (this.aiTimer) {
      if (this.isFrozen() || !this.session.aiNeedsRoll()) this.cancelAi();
      return;
    }
    if (this.isFrozen() || !this.session.aiNeedsRoll()) return;
    this.aiTimer = this.time.delayedCall(this.session.aiDelayMs, () => {
      this.aiTimer = null;
      if (this.isFrozen() || !this.session.aiNeedsRoll()) return;
      const outcome = this.session.aiRoll();
      if (outcome) this.startRollAnimation(outcome);
    });
  }

  /* ---------------------------------- board --------------------------------- */

  private makeToken(seat: number): Phaser.GameObjects.Container {
    const outer = this.add
      .circle(0, 0, 10, PLAYER_COLORS[seat] ?? 0xef4444)
      .setStrokeStyle(2, 0xffffff);
    const inner = this.add.circle(0, 0, 3, 0xffffff, 0.9);
    this.tokenDots.push([outer, inner]);
    return this.add.container(0, 0, [outer, inner]).setDepth(5);
  }

  private squareCenter(square: number): Point {
    const { left, top, cell } = this.metrics;
    const { row, col } = boardCell(square);
    return {
      x: left + (col + 0.5) * cell,
      y: top + (BOARD_SIDE - 1 - row + 0.5) * cell,
    };
  }

  private layout(): void {
    const { width, height } = this.scale;
    const margin = 10;
    const reserve = Math.min(150, Math.max(84, height * 0.22));
    const size = Math.max(120, Math.min(width - margin * 2, height - reserve - margin * 2));
    const left = (width - size) / 2;
    const top = margin + Math.max(0, (height - reserve - margin - size) / 2);
    const cell = size / BOARD_SIDE;
    this.metrics = { left, top, cell, size };

    if (this.boardZone) {
      this.boardZone.setPosition(left + size / 2, top + size / 2).setSize(size, size);
      const input = this.boardZone.input;
      if (input?.hitArea instanceof Phaser.Geom.Rectangle) input.hitArea.setSize(size, size);
    }

    const remaining = Math.max(0, height - (top + size));
    const dieSize = Math.max(30, Math.min(56, size * 0.12, remaining * 0.42));
    const dieX = (width - dieSize) / 2;
    const dieY = top + size + Math.max(4, (remaining - dieSize - 18) / 2);
    this.dieMetrics = { x: dieX, y: dieY, size: dieSize };
    this.dieZone?.setPosition(dieX + dieSize / 2, dieY + dieSize / 2);

    this.captionText
      ?.setPosition(width / 2, dieY + dieSize + 10)
      .setFontSize(Math.max(9, Math.min(12, dieSize * 0.24)))
      .setWordWrapWidth(Math.max(160, width - 24));

    for (let square = START_SQUARE; square <= LAST_SQUARE; square += 1) {
      const label = this.labels[square - 1];
      if (!label) continue;
      const { row, col } = boardCell(square);
      label
        .setPosition(left + col * cell + 3, top + (BOARD_SIDE - 1 - row) * cell + 1)
        .setFontSize(Math.max(7, Math.min(11, cell * 0.22)))
        .setColor(square === START_SQUARE ? "#15803d" : square === LAST_SQUARE ? "#b91c1c" : MUTED_TEXT);
    }

    for (const dots of this.tokenDots) {
      dots[0].setRadius(Math.max(5, cell * 0.22));
      dots[1].setRadius(Math.max(2, cell * 0.07));
    }

    this.drawBoard();
    this.redrawOverlay();
    this.paintTokens(true);
    this.showDie(this.session.die);
  }

  private drawBoard(): void {
    const graphics = this.boardGraphics;
    if (!graphics) return;
    const { left, top, cell, size } = this.metrics;
    graphics.clear();

    graphics.fillStyle(PANEL, 1);
    graphics.fillRoundedRect(left - 4, top - 4, size + 8, size + 8, 10);
    graphics.lineStyle(1, BORDER, 1);
    graphics.strokeRoundedRect(left - 4, top - 4, size + 8, size + 8, 10);

    for (let square = START_SQUARE; square <= LAST_SQUARE; square += 1) {
      const { row, col } = boardCell(square);
      const x = left + col * cell;
      const y = top + (BOARD_SIDE - 1 - row) * cell;
      const fill =
        square === START_SQUARE
          ? START_FILL
          : square === LAST_SQUARE
            ? FINISH_FILL
            : (row + col) % 2 === 0
              ? CELL_LIGHT
              : CELL_ALT;
      graphics.fillStyle(fill, 1);
      graphics.fillRect(x, y, cell, cell);
      graphics.lineStyle(1, BORDER, 0.8);
      graphics.strokeRect(x, y, cell, cell);
    }

    const board = this.session.board;
    for (const ladder of board.ladders) this.drawLadder(graphics, ladder.from, ladder.to);
    board.snakes.forEach((snake, index) => {
      this.drawSnake(
        graphics,
        snake.from,
        snake.to,
        SNAKE_COLORS[index % SNAKE_COLORS.length] ?? 0x63b189,
      );
    });
  }

  private drawLadder(
    graphics: Phaser.GameObjects.Graphics,
    from: number,
    to: number,
  ): void {
    const a = this.squareCenter(from);
    const b = this.squareCenter(to);
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const length = Math.hypot(dx, dy) || 1;
    const px = -dy / length;
    const py = dx / length;
    const offset = Math.max(3, this.metrics.cell * 0.14);

    graphics.lineStyle(Math.max(1.5, this.metrics.cell * 0.05), LADDER_RAIL, 0.95);
    for (const sign of [1, -1]) {
      graphics.lineBetween(
        a.x + px * offset * sign,
        a.y + py * offset * sign,
        b.x + px * offset * sign,
        b.y + py * offset * sign,
      );
    }

    const rungs = Math.max(3, Math.round(length / (this.metrics.cell * 0.55)));
    graphics.lineStyle(Math.max(1.2, this.metrics.cell * 0.045), LADDER_RUNG, 0.95);
    for (let rung = 1; rung < rungs; rung += 1) {
      const t = rung / rungs;
      const cx = a.x + dx * t;
      const cy = a.y + dy * t;
      graphics.lineBetween(cx + px * offset, cy + py * offset, cx - px * offset, cy - py * offset);
    }
  }

  private drawSnake(
    graphics: Phaser.GameObjects.Graphics,
    from: number,
    to: number,
    color: number,
  ): void {
    const head = this.squareCenter(from);
    const tail = this.squareCenter(to);
    const dx = tail.x - head.x;
    const dy = tail.y - head.y;
    const length = Math.hypot(dx, dy) || 1;
    const px = -dy / length;
    const py = dx / length;
    const waves = Math.max(2, Math.round(length / (this.metrics.cell * 2)));
    const segments = 10 + waves * 3;
    const points: Point[] = [];
    for (let step = 0; step <= segments; step += 1) {
      const t = step / segments;
      const wobble =
        Math.sin(t * Math.PI * waves) *
        this.metrics.cell *
        0.22 *
        (0.5 + 0.5 * Math.sin(t * Math.PI));
      points.push({ x: head.x + dx * t + px * wobble, y: head.y + dy * t + py * wobble });
    }

    this.strokePolyline(graphics, points, Math.max(4, this.metrics.cell * 0.16), SNAKE_EDGE, 0.85);
    this.strokePolyline(graphics, points, Math.max(2.5, this.metrics.cell * 0.11), color, 1);

    const headRadius = Math.max(3.5, this.metrics.cell * 0.16);
    graphics.fillStyle(color, 1);
    graphics.fillCircle(head.x, head.y, headRadius);
    graphics.lineStyle(1.5, SNAKE_EDGE, 1);
    graphics.strokeCircle(head.x, head.y, headRadius);
    const eye = Math.max(1.2, this.metrics.cell * 0.035);
    graphics.fillStyle(0xffffff, 1);
    graphics.fillCircle(head.x - this.metrics.cell * 0.05, head.y - this.metrics.cell * 0.05, eye);
    graphics.fillCircle(head.x + this.metrics.cell * 0.05, head.y - this.metrics.cell * 0.05, eye);
    graphics.fillStyle(SNAKE_EDGE, 1);
    graphics.fillCircle(head.x - this.metrics.cell * 0.05, head.y - this.metrics.cell * 0.05, eye * 0.5);
    graphics.fillCircle(head.x + this.metrics.cell * 0.05, head.y - this.metrics.cell * 0.05, eye * 0.5);
  }

  private strokePolyline(
    graphics: Phaser.GameObjects.Graphics,
    points: readonly Point[],
    width: number,
    color: number,
    alpha: number,
  ): void {
    const first = points[0];
    if (!first) return;
    graphics.lineStyle(width, color, alpha);
    graphics.beginPath();
    graphics.moveTo(first.x, first.y);
    for (let index = 1; index < points.length; index += 1) {
      const point = points[index];
      if (point) graphics.lineTo(point.x, point.y);
    }
    graphics.strokePath();
  }

  private paintTokens(instant: boolean, duration = 220): void {
    const visible = this.session.onlinePlayers;
    const groups = new Map<number, number[]>();
    for (let seat = 0; seat < visible; seat += 1) {
      const square = this.tokenSquares[seat] ?? START_SQUARE;
      const group = groups.get(square) ?? [];
      group.push(seat);
      groups.set(square, group);
    }

    for (let seat = 0; seat < this.tokens.length; seat += 1) {
      const token = this.tokens[seat];
      if (!token) continue;
      token.setVisible(seat < visible);
      if (seat >= visible) continue;
      const square = this.tokenSquares[seat] ?? START_SQUARE;
      const center = this.squareCenter(square);
      const group = groups.get(square) ?? [seat];
      const slot = Math.max(0, group.indexOf(seat));
      const count = Math.max(1, group.length);
      const angle = (Math.PI * 2 * slot) / count - Math.PI / 2;
      const radius = count > 1 ? this.metrics.cell * 0.18 : 0;
      const x = center.x + Math.cos(angle) * radius;
      const y = center.y + Math.sin(angle) * radius;
      this.tweens.killTweensOf(token);
      if (instant) {
        token.setPosition(x, y);
      } else {
        this.tweens.add({ targets: token, x, y, duration, ease: "Sine.easeInOut" });
      }
    }
  }

  private inspectAt(pointer: Phaser.Input.Pointer): void {
    const { left, top, cell, size } = this.metrics;
    const x = pointer.x - left;
    const y = pointer.y - top;
    if (x < 0 || y < 0 || x > size || y > size) {
      this.clearInspect();
      return;
    }
    const col = Math.floor(x / cell);
    const rowFromTop = Math.floor(y / cell);
    const row = BOARD_SIDE - 1 - rowFromTop;
    const square = cellSquare(row, col);
    this.hoverSquare = square;
    this.redrawOverlay();
    this.setCaption(this.describeSquare(square));
  }

  private clearInspect(): void {
    this.hoverSquare = null;
    this.redrawOverlay();
    this.setCaption(this.defaultCaption());
  }

  private describeSquare(square: number): string {
    if (square === START_SQUARE) return "Square 1 - start.";
    if (square === LAST_SQUARE) return "Square 100 - finish. Land exactly.";
    const jump: BoardJump | null = jumpAt(this.session.board, square);
    if (jump) {
      return `Square ${square} - ${jump.kind === "ladder" ? "ladder up to" : "snake down to"} ${jump.to}.`;
    }
    return `Square ${square}.`;
  }

  private redrawOverlay(): void {
    const graphics = this.overlayGraphics;
    if (!graphics) return;
    graphics.clear();

    if (this.hoverSquare !== null) {
      const { row, col } = boardCell(this.hoverSquare);
      const { left, top, cell } = this.metrics;
      const x = left + col * cell;
      const y = top + (BOARD_SIDE - 1 - row) * cell;
      graphics.fillStyle(HIGHLIGHT, 0.12);
      graphics.fillRoundedRect(x + 1, y + 1, cell - 2, cell - 2, 4);
      graphics.lineStyle(2, HIGHLIGHT, 0.75);
      graphics.strokeRoundedRect(x + 1, y + 1, cell - 2, cell - 2, 4);
    }

    if (this.hint) {
      const center = this.squareCenter(this.hint.final);
      const radius = this.metrics.cell * 0.42;
      graphics.fillStyle(HINT, 0.18);
      graphics.fillCircle(center.x, center.y, radius);
      graphics.lineStyle(3, HINT, 0.95);
      graphics.strokeCircle(center.x, center.y, radius);
    }
  }

  /* ----------------------------------- die ---------------------------------- */

  private showDie(face: number): void {
    const graphics = this.dieGraphics;
    if (!graphics) return;
    const { x, y, size } = this.dieMetrics;
    graphics.clear();
    graphics.fillStyle(DIE_FILL, 1);
    graphics.fillRoundedRect(x, y, size, size, size * 0.22);
    graphics.lineStyle(2, BORDER, 1);
    graphics.strokeRoundedRect(x, y, size, size, size * 0.22);
    const pips = DIE_PIPS[face] ?? DIE_PIPS[1] ?? [];
    graphics.fillStyle(DIE_PIP, 1);
    for (const [px, py] of pips) graphics.fillCircle(x + px * size, y + py * size, size * 0.07);
  }

  /* ---------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const session = this.session;
    const online = session.onlineMode;
    this.shell.setChip("level", online ? "Online" : levelLabel(session.levelIndex));
    this.shell.setChip("target", online ? "\u2013" : String(session.level.targetRolls));
    this.shell.setChip(
      "turn",
      session.phase === "over"
        ? "Finished"
        : this.busy
          ? "Moving"
          : session.turn === session.onlineSeat
            ? "You"
            : `P${session.turn + 1}`,
    );
    this.shell.setChip("you", String(session.positionOf(session.onlineSeat)));
    this.shell.setChip(
      "bot",
      String(session.positionOf(online ? (session.onlineSeat + 1) % 4 : 1)),
    );
    this.shell.setChip("rolls", String(session.totalRolls));
    this.shell.setChip(
      "best",
      online ? `Room ${session.online?.code ?? ""}` : session.bestLabel,
    );
    this.shell.setChip("speed", session.speedLabel);
    this.shell.setActiveSeat(session.onlineSeat);
  }

  private defaultCaption(): string {
    if (this.session.over) return "Game over - check the result dialog.";
    if (this.busy) return this.session.message;
    if (this.session.phase !== "roll") return this.session.message;
    if (this.session.turnIsHuman) return "Your move - tap the board, the die, or Roll.";
    return "Rival is rolling...";
  }

  private setCaption(message: string): void {
    this.captionText?.setText(message);
  }

  private handleResult(result: SnakesResult): void {
    this.updateHud();
    this.cancelResult();
    this.resultTimer = this.time.delayedCall(650, () => {
      this.resultTimer = null;
      if (this.session.onlineMode) {
        this.shell.showDialog("result", {
          title: result.won ? "You win!" : "You lose",
          body: `Room ${this.session.online?.code ?? ""}. ${result.rolls} rolls.`,
          actions: [
            { label: "Rematch", variant: "primary", onClick: () => this.restartLevel() },
            { label: "Close" },
          ],
        });
        return;
      }
      const title = result.won ? "You win!" : "Bot wins";
      const lines = [
        `Level ${result.level}${result.endless ? " (endless)" : `/${CAMPAIGN_LEVELS}`} - ${result.name}.`,
        `${result.rolls} rolls (target ${result.targetRolls}).`,
      ];
      if (result.metTarget) lines.push("Target met!");
      if (result.best) lines.push("New best!");
      if (result.cheated) lines.push("Assisted run - best and unlock are not saved.");
      if (result.campaignComplete) lines.push("Campaign complete - endless levels unlocked.");
      const actions: DialogAction[] = [{ label: "Retry", onClick: () => this.restartLevel() }];
      if (result.won && !result.cheated) {
        actions.push({ label: "Next level", variant: "primary", onClick: () => this.nextLevel() });
      }
      this.shell.showDialog("result", { title, body: lines.join(" "), actions });
    });
  }
}

/*
 * Phaser view for Snakes and Ladders. Rules, board generation and campaign
 * state live in logic.ts/levels.ts/session.ts; this file draws the 10x10 board,
 * ladders, snakes, tokens and die, then turns pointer, keyboard and touch-pad
 * input into rolls.
 *
 * Visuals follow the retro OS 9x pixel kit: a dithered teal desktop, a silver
 * window with a navy title bar, a beveled numbered board in a sunken well,
 * stepped snake coils, beveled ladder rails, chunky team tokens and a raised
 * pixel die. All game rules stay in the session.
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
  pixelEllipseOutline,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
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

const C = cartridge("snakes-and-ladders");

/* OS 9x chrome. */
const DESKTOP = VGA.teal;
const DESKTOP_DEEP = MIX.deepTeal;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const PAPER = VGA.white;
const INK = VGA.black;
const INK_MUTED = MIX.inkMuted;
const TITLE = C.field;
const TITLE_DEEP = MIX.deepNavy;
const HINT = C.reward;
const HOVER = VGA.navy;

/* Board path: alternating VGA steps with green start and maroon finish. */
const CELL_LIGHT = MIX.silverLight;
const CELL_DARK = VGA.silver;
const START_FILL = VGA.green;
const FINISH_FILL = VGA.maroon;

/* Ladder wood and metal. */
const LADDER_RAIL = MIX.brown;
const LADDER_RAIL_LIGHT = MIX.brownLight;
const LADDER_RAIL_DARK = MIX.deepMaroon;
const LADDER_RUNG = VGA.yellow;

/* Snake bodies cycle through four VGA pairs. */
interface SnakeStyle {
  body: number;
  shade: number;
  belly: number;
}
const SNAKE_STYLES: readonly SnakeStyle[] = [
  { body: VGA.green, shade: MIX.deepGreen, belly: VGA.lime },
  { body: VGA.olive, shade: MIX.deepOlive, belly: VGA.yellow },
  { body: VGA.teal, shade: MIX.deepTeal, belly: VGA.cyan },
  { body: VGA.maroon, shade: MIX.deepMaroon, belly: VGA.red },
];
const DEFAULT_SNAKE: SnakeStyle = { body: VGA.green, shade: MIX.deepGreen, belly: VGA.lime };
const SNAKE_EDGE = VGA.black;
const SNAKE_TONGUE = VGA.red;

/* Team tokens: face, shade and highlight per seat. */
const PLAYER_COLORS = [VGA.blue, VGA.red, VGA.green, VGA.yellow] as const;
const PLAYER_SHADE = [VGA.navy, VGA.maroon, MIX.deepGreen, MIX.brown] as const;
const PLAYER_LIGHT = [VGA.cyan, VGA.magenta, VGA.lime, VGA.white] as const;

/* A chunky 7x7 pawn: o outline, O face, h highlight. */
const TOKEN_ROWS: readonly string[] = [
  "..ooo..",
  ".oOhOo.",
  ".oOOOo.",
  "..ooo..",
  ".oOhOo.",
  "oOOOOOo",
  "ooooooo",
];

/* Raised die. */
const DIE_FILL = VGA.white;
const DIE_PIP = VGA.black;
const DIE_EDGE = MIX.inkMuted;
const DIE_SHADE = VGA.silver;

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

interface WellRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface BoardMetrics {
  left: number;
  top: number;
  cell: number;
  size: number;
  frameX: number;
  frameY: number;
  frameW: number;
  frameH: number;
  titleX: number;
  titleY: number;
  titleW: number;
  titleH: number;
  footerY: number;
  footerH: number;
  trayX: number;
  trayY: number;
  traySize: number;
  turnWell: WellRect;
  rollsWell: WellRect;
  captionY: number;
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

const EMPTY_WELL: WellRect = { x: 0, y: 0, w: 0, h: 0 };

const EMPTY_METRICS: BoardMetrics = {
  left: 0,
  top: 0,
  cell: 40,
  size: 400,
  frameX: 0,
  frameY: 0,
  frameW: 400,
  frameH: 400,
  titleX: 0,
  titleY: 0,
  titleW: 0,
  titleH: 18,
  footerY: 0,
  footerH: 0,
  trayX: 0,
  trayY: 0,
  traySize: 0,
  turnWell: EMPTY_WELL,
  rollsWell: EMPTY_WELL,
  captionY: 0,
};

/** Paint step for stepped tweens: chunky frames, no smooth easing. */
function stepped(t: number, frames: number): number {
  return Math.floor(t * frames) / frames;
}

export class SnakesScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: SnakesSceneHooks;
  readonly session: SnakesSession;

  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private boardGraphics: Phaser.GameObjects.Graphics | null = null;
  private jumpGraphics: Phaser.GameObjects.Graphics | null = null;
  private overlayGraphics: Phaser.GameObjects.Graphics | null = null;
  private statusGraphics: Phaser.GameObjects.Graphics | null = null;
  private dieGraphics: Phaser.GameObjects.Graphics | null = null;
  private boardZone: Phaser.GameObjects.Rectangle | null = null;
  private dieZone: Phaser.GameObjects.Rectangle | null = null;
  private titleText: Phaser.GameObjects.Text | null = null;
  private captionText: Phaser.GameObjects.Text | null = null;
  private turnLabel: Phaser.GameObjects.Text | null = null;
  private turnValue: Phaser.GameObjects.Text | null = null;
  private rollsLabel: Phaser.GameObjects.Text | null = null;
  private rollsValue: Phaser.GameObjects.Text | null = null;
  private readonly labels: Phaser.GameObjects.Text[] = [];
  private readonly tokens: Phaser.GameObjects.Container[] = [];
  private readonly tokenGlyphs: Phaser.GameObjects.Graphics[] = [];
  private readonly tokenSquares: number[] = [
    START_SQUARE,
    START_SQUARE,
    START_SQUARE,
    START_SQUARE,
  ];

  private metrics: BoardMetrics = EMPTY_METRICS;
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
    this.cameras.main.setBackgroundColor(DESKTOP);

    this.desktop = this.add
      .tileSprite(
        0,
        0,
        this.scale.width,
        this.scale.height,
        patternTexture(this, "snl-desktop", DESKTOP, DESKTOP_DEEP, DITHER.check50, 2),
      )
      .setOrigin(0, 0)
      .setDepth(-1);

    this.boardGraphics = this.add.graphics().setDepth(0);

    for (let square = START_SQUARE; square <= LAST_SQUARE; square += 1) {
      const label = this.add
        .text(0, 0, String(square), pixelTextStyle(12, hex(INK_MUTED), { bold: true }))
        .setDepth(1);
      this.labels.push(label);
    }

    this.jumpGraphics = this.add.graphics().setDepth(2);
    this.overlayGraphics = this.add.graphics().setDepth(3);
    this.statusGraphics = this.add.graphics().setDepth(4);

    this.boardZone = this.add
      .rectangle(0, 0, 10, 10, VGA.black, 0.001)
      .setDepth(5)
      .setInteractive({ useHandCursor: true });
    this.boardZone.on("pointerdown", () => this.tryRoll());
    this.boardZone.on("pointermove", (pointer: Phaser.Input.Pointer) => this.inspectAt(pointer));
    this.boardZone.on("pointerout", () => this.clearInspect());

    for (let seat = 0; seat < 4; seat += 1) this.tokens.push(this.makeToken());

    this.dieGraphics = this.add.graphics().setDepth(7);
    this.dieZone = this.add
      .rectangle(0, 0, 72, 72, VGA.black, 0.001)
      .setDepth(8)
      .setInteractive({ useHandCursor: true });
    this.dieZone.on("pointerdown", () => this.tryRoll());

    this.titleText = this.add
      .text(0, 0, "SNAKES & LADDERS", pixelTextStyle(12, hex(VGA.white), { bold: true }))
      .setDepth(9);

    this.turnLabel = this.add
      .text(0, 0, "TURN", pixelTextStyle(12, hex(INK_MUTED), { bold: true }))
      .setDepth(9);
    this.turnValue = this.add
      .text(0, 0, "", pixelTextStyle(14, hex(INK), { bold: true }))
      .setDepth(9);
    this.rollsLabel = this.add
      .text(0, 0, "ROLLS", pixelTextStyle(12, hex(INK_MUTED), { bold: true }))
      .setDepth(9);
    this.rollsValue = this.add
      .text(0, 0, "", pixelTextStyle(14, hex(INK), { bold: true }))
      .setDepth(9);

    this.captionText = this.add
      .text(0, 0, "", {
        ...pixelTextStyle(12, hex(INK_MUTED)),
        align: "center",
        wordWrap: { width: 400, useAdvancedWrap: true },
      })
      .setOrigin(0.5, 0.5)
      .setDepth(9);

    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.shutdown());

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

  /** Pause menu: wipe progress and start the campaign over. */
  newGame(): void {
    if (this.session.onlineMode) return;
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.cancelAnimation();
    this.cancelResult();
    this.cancelAi();
    this.cancelHint();
    this.tweens.killAll();
    this.drainPad();
    this.session.newGame();
    this.resetView();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    if (this.session.onlineMode) return;
    this.shell.hideDialog("result");
    this.cancelAnimation();
    this.cancelResult();
    this.cancelAi();
    this.cancelHint();
    this.tweens.killAll();
    this.drainPad();
    this.session.cheatJump(Math.max(1, Math.floor(Number(index) || 1)));
    this.resetView();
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
      min: 1,
      max: CAMPAIGN_LEVELS + 9999,
      hint: `Levels 1-${CAMPAIGN_LEVELS} campaign, 101+ endless. Jumps are practice runs.`,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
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
    this.cancelHint();
    this.hint = { die: hint.die, final: hint.outcome.final };
    this.redrawOverlay();
    const jump = hint.outcome.jump;
    this.setCaption(
      `Hint: roll ${hint.die} to reach square ${hint.outcome.final}${jump ? ` (${jump.kind})` : ""}.`,
    );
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
    this.drawJumps();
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

  private makeToken(): Phaser.GameObjects.Container {
    const glyph = this.add.graphics();
    this.tokenGlyphs.push(glyph);
    return this.add.container(0, 0, [glyph]).setDepth(6);
  }

  private cellOrigin(square: number): Point {
    const { left, top, cell } = this.metrics;
    const { row, col } = boardCell(square);
    return {
      x: left + col * cell,
      y: top + (BOARD_SIDE - 1 - row) * cell,
    };
  }

  private squareCenter(square: number): Point {
    const { cell } = this.metrics;
    const { x, y } = this.cellOrigin(square);
    return { x: x + Math.floor(cell / 2), y: y + Math.floor(cell / 2) };
  }

  private cellFill(square: number): number {
    if (square === START_SQUARE) return START_FILL;
    if (square === LAST_SQUARE) return FINISH_FILL;
    const { row, col } = boardCell(square);
    return (row + col) % 2 === 0 ? CELL_LIGHT : CELL_DARK;
  }

  private layout(): void {
    const { width, height } = this.scale;
    const margin = 8;
    const pad = 8;
    const gap = 6;
    const titleH = 18;
    const wellPad = 6;
    const captionH = 24;
    const wellH = 34;

    const cellW = Math.floor((width - margin * 2 - pad * 2 - wellPad * 2) / BOARD_SIDE);
    const provisional = Math.max(12, Math.min(64, cellW));
    const provisionalFooter = Math.max(46, Math.min(48, Math.floor(provisional * 0.9)) + 14);
    const cellH = Math.floor(
      (height -
        margin * 2 -
        pad * 2 -
        titleH -
        gap -
        wellPad * 2 -
        gap -
        provisionalFooter -
        gap -
        captionH) /
        BOARD_SIDE,
    );
    const cell = Math.max(10, Math.min(64, cellW, cellH));
    const size = cell * BOARD_SIDE;

    const dieSize = Math.max(26, Math.min(48, Math.floor(cell * 0.9)));
    const traySize = dieSize + 12;
    const footerH = Math.max(46, dieSize + 14);

    const frameW = size + wellPad * 2 + pad * 2;
    const frameH =
      pad * 2 + titleH + gap + size + wellPad * 2 + gap + footerH + gap + captionH;
    const frameX = Math.floor((width - frameW) / 2);
    const frameY = Math.max(4, Math.floor((height - frameH) / 2));

    const left = frameX + pad + wellPad;
    const top = frameY + pad + titleH + gap + wellPad;
    const footerY = top + size + wellPad + gap;
    const captionY = footerY + footerH + gap + Math.floor(captionH / 2);

    const trayX = frameX + pad;
    const trayY = footerY + Math.floor((footerH - traySize) / 2);
    const dieX = trayX + 6;
    const dieY = trayY + 6;

    const wellsX = trayX + traySize + gap;
    const wellsW = frameX + frameW - pad - wellsX;
    const wellY = footerY + Math.floor((footerH - wellH) / 2);
    let turnWell = EMPTY_WELL;
    let rollsWell = EMPTY_WELL;
    if (wellsW >= 96) {
      const turnW = Math.floor((wellsW - 4) * 0.58);
      turnWell = { x: wellsX, y: wellY, w: turnW, h: wellH };
      rollsWell = { x: wellsX + turnW + 4, y: wellY, w: wellsW - turnW - 4, h: wellH };
    }

    this.metrics = {
      left,
      top,
      cell,
      size,
      frameX,
      frameY,
      frameW,
      frameH,
      titleX: frameX + 4,
      titleY: frameY + 4,
      titleW: frameW - 8,
      titleH,
      footerY,
      footerH,
      trayX,
      trayY,
      traySize,
      turnWell,
      rollsWell,
      captionY,
    };
    this.dieMetrics = { x: dieX, y: dieY, size: dieSize };

    this.desktop?.setSize(width, height);

    if (this.boardZone) {
      this.boardZone
        .setPosition(left + Math.floor(size / 2), top + Math.floor(size / 2))
        .setSize(size, size);
      // Shape.setSize does not resize the interactive hit area, so sync it.
      const input = this.boardZone.input;
      if (input?.hitArea instanceof Phaser.Geom.Rectangle) input.hitArea.setSize(size, size);
    }

    if (this.dieZone) {
      const target = Math.max(72, dieSize + 24);
      this.dieZone
        .setPosition(dieX + Math.floor(dieSize / 2), dieY + Math.floor(dieSize / 2))
        .setSize(target, target);
      const input = this.dieZone.input;
      if (input?.hitArea instanceof Phaser.Geom.Rectangle) input.hitArea.setSize(target, target);
    }

    this.titleText
      ?.setVisible(frameW >= 190)
      .setPosition(this.metrics.titleX + 5, this.metrics.titleY + 3);
    this.positionWells();
    this.positionLabels();
    this.paintTokenGlyphs();

    this.captionText
      ?.setPosition(Math.round(frameX + frameW / 2), captionY)
      .setWordWrapWidth(Math.max(160, frameW - 24));

    this.drawBoard();
    this.drawJumps();
    this.redrawOverlay();
    this.paintTokens(true);
    this.showDie(this.session.die);
  }

  private positionWells(): void {
    const m = this.metrics;
    const show = m.turnWell.w > 0;
    this.turnLabel?.setVisible(show).setPosition(m.turnWell.x + 5, m.turnWell.y + 3);
    this.turnValue?.setVisible(show).setPosition(m.turnWell.x + 5, m.turnWell.y + 16);
    this.rollsLabel?.setVisible(show).setPosition(m.rollsWell.x + 5, m.rollsWell.y + 3);
    this.rollsValue?.setVisible(show).setPosition(m.rollsWell.x + 5, m.rollsWell.y + 16);
    this.drawStatusChip();
  }

  private positionLabels(): void {
    const { left, top, cell } = this.metrics;
    const visible = cell >= 24;
    for (let square = START_SQUARE; square <= LAST_SQUARE; square += 1) {
      const label = this.labels[square - 1];
      if (!label) continue;
      const { row, col } = boardCell(square);
      label
        .setPosition(left + col * cell + 2, top + (BOARD_SIDE - 1 - row) * cell + 1)
        .setFontSize(cell >= 40 ? 14 : 12)
        .setVisible(visible)
        .setColor(
          square === START_SQUARE || square === LAST_SQUARE ? hex(VGA.white) : hex(INK_MUTED),
        );
    }
  }

  private paintTokenGlyphs(): void {
    const { cell } = this.metrics;
    const scale = Math.max(1, Math.floor((cell * 0.55) / TOKEN_ROWS.length));
    this.tokenGlyphs.forEach((glyph, seat) => {
      glyph.clear();
      const palette: Record<string, number> = {
        o: PLAYER_SHADE[seat % 4] ?? VGA.navy,
        O: PLAYER_COLORS[seat % 4] ?? VGA.blue,
        h: PLAYER_LIGHT[seat % 4] ?? VGA.cyan,
      };
      stampSprite(glyph, TOKEN_ROWS, palette, 0, 0, scale);
    });
  }

  private drawBoard(): void {
    const g = this.boardGraphics;
    if (!g) return;
    const m = this.metrics;
    g.clear();

    // Silver application window with a hard offset shadow, no blur.
    hardShadow(g, m.frameX, m.frameY, m.frameW, m.frameH, 3);
    bevelRect(g, m.frameX, m.frameY, m.frameW, m.frameH, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });

    // Navy title strip with a stamped ladder icon.
    pixelRect(g, m.titleX, m.titleY, m.titleW, m.titleH, TITLE);
    pixelRect(g, m.titleX, m.titleY + m.titleH - 2, m.titleW, 2, TITLE_DEEP);
    if (m.titleW >= 180) this.drawTitleIcon(g, m.titleX + m.titleW - 14, m.titleY + 3);

    // Sunken paper well that holds the 10x10 path.
    wellRect(g, m.left - 6, m.top - 6, m.size + 12, m.size + 12, PAPER, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });

    // Dice tray and the two status wells.
    wellRect(g, m.trayX, m.trayY, m.traySize, m.traySize, PAPER, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    for (const well of [m.turnWell, m.rollsWell]) {
      if (well.w <= 0) continue;
      wellRect(g, well.x, well.y, well.w, well.h, PAPER, {
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
    }

    // Numbered path: alternating VGA cells with a 1-2px bevel each.
    const thick = m.cell >= 28 ? 2 : 1;
    for (let square = START_SQUARE; square <= LAST_SQUARE; square += 1) {
      const { x, y } = this.cellOrigin(square);
      bevelRect(g, x, y, m.cell, m.cell, {
        fill: this.cellFill(square),
        light: VGA.white,
        dark: MIX.inkMuted,
        thickness: thick,
      });
      if (square === START_SQUARE || square === LAST_SQUARE) {
        const edge = square === START_SQUARE ? MIX.deepGreen : MIX.deepMaroon;
        pixelRect(g, x + thick, y + thick, m.cell - thick * 2, 1, edge);
        pixelRect(g, x + thick, y + thick, 1, m.cell - thick * 2, edge);
      }
    }
  }

  private drawTitleIcon(g: Phaser.GameObjects.Graphics, x: number, y: number): void {
    pixelRect(g, x, y, 2, 12, VGA.white);
    pixelRect(g, x + 8, y, 2, 12, VGA.white);
    for (let rung = 2; rung < 12; rung += 4) {
      pixelRect(g, x, y + rung, 10, 2, VGA.cyan);
    }
  }

  private drawJumps(): void {
    const g = this.jumpGraphics;
    if (!g) return;
    g.clear();
    const board = this.session.board;
    for (const ladder of board.ladders) this.drawLadder(g, ladder.from, ladder.to);
    board.snakes.forEach((snake, index) => {
      const style = SNAKE_STYLES[index % SNAKE_STYLES.length] ?? DEFAULT_SNAKE;
      this.drawSnake(g, snake.from, snake.to, style);
    });
  }

  private drawLadder(
    g: Phaser.GameObjects.Graphics,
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
    const offset = Math.max(4, Math.floor(this.metrics.cell * 0.16));
    const railW = Math.max(2, Math.floor(this.metrics.cell * 0.07));

    for (const sign of [1, -1]) {
      const ax = Math.round(a.x + px * offset * sign);
      const ay = Math.round(a.y + py * offset * sign);
      const bx = Math.round(b.x + px * offset * sign);
      const by = Math.round(b.y + py * offset * sign);
      pixelLine(g, ax + 1, ay + 1, bx + 1, by + 1, LADDER_RAIL_DARK, railW);
      pixelLine(g, ax, ay, bx, by, LADDER_RAIL, railW);
      if (railW > 2) pixelLine(g, ax, ay, bx, by, LADDER_RAIL_LIGHT, railW - 2);
    }

    const rungs = Math.max(2, Math.round(length / (this.metrics.cell * 0.55)));
    const rungW = Math.max(1, Math.floor(this.metrics.cell * 0.05));
    for (let rung = 1; rung < rungs; rung += 1) {
      const t = rung / rungs;
      const cx = a.x + dx * t;
      const cy = a.y + dy * t;
      const x1 = Math.round(cx + px * offset);
      const y1 = Math.round(cy + py * offset);
      const x2 = Math.round(cx - px * offset);
      const y2 = Math.round(cy - py * offset);
      pixelLine(g, x1 + 1, y1 + 1, x2 + 1, y2 + 1, LADDER_RAIL_DARK, rungW);
      pixelLine(g, x1, y1, x2, y2, LADDER_RUNG, rungW);
    }
  }

  private drawSnake(
    g: Phaser.GameObjects.Graphics,
    from: number,
    to: number,
    style: SnakeStyle,
  ): void {
    const head = this.squareCenter(from);
    const tail = this.squareCenter(to);
    const dx = tail.x - head.x;
    const dy = tail.y - head.y;
    const length = Math.hypot(dx, dy) || 1;
    const px = -dy / length;
    const py = dx / length;
    const cell = this.metrics.cell;
    const block = Math.max(3, Math.round(cell * 0.16));
    const waves = Math.max(2, Math.round(length / (cell * 2.2)));
    const steps = Math.max(8, Math.min(64, Math.round(length / Math.max(2, block * 0.8))));

    // Stepped coil: square-wave offsets along the head-to-tail line, tapering.
    for (let step = 0; step <= steps; step += 1) {
      const t = step / steps;
      const taper = 1 - 0.45 * t;
      const size = Math.max(2, Math.round(block * taper));
      const envelope = Math.sin(t * Math.PI);
      const phase = Math.floor(t * waves * 2) % 2 === 0 ? 1 : -1;
      const wobble = phase * cell * 0.2 * envelope;
      const x = Math.round(head.x + dx * t + px * wobble - size / 2);
      const y = Math.round(head.y + dy * t + py * wobble - size / 2);
      pixelRect(g, x - 1, y - 1, size + 2, size + 2, SNAKE_EDGE);
      pixelRect(g, x, y, size, size, style.body);
      if (step % 3 === 0 && size > 2) {
        pixelRect(g, x, y, Math.max(1, size - 2), 1, style.belly);
      }
    }

    // Head block with eyes, a shaded jaw and a forked tongue.
    const hs = Math.max(4, Math.round(block * 1.35));
    pixelRect(g, head.x - hs - 1, head.y - hs - 1, hs * 2 + 2, hs * 2 + 2, SNAKE_EDGE);
    pixelRect(g, head.x - hs, head.y - hs, hs * 2, hs * 2, style.body);
    pixelRect(g, head.x - hs, head.y - hs, hs * 2, 2, style.belly);
    pixelRect(g, head.x - hs, head.y + hs - 2, hs * 2, 2, style.shade);

    const eyeY = head.y - hs + 3;
    pixelRect(g, head.x - hs + 2, eyeY, 2, 2, VGA.white);
    pixelRect(g, head.x + hs - 4, eyeY, 2, 2, VGA.white);
    pixelRect(g, head.x - hs + 3, eyeY + 1, 1, 1, SNAKE_EDGE);
    pixelRect(g, head.x + hs - 3, eyeY + 1, 1, 1, SNAKE_EDGE);

    const ux = (head.x - tail.x) / length;
    const uy = (head.y - tail.y) / length;
    const mouthX = Math.round(head.x + ux * (hs - 1));
    const mouthY = Math.round(head.y + uy * (hs - 1));
    const tipX = Math.round(mouthX + ux * 6);
    const tipY = Math.round(mouthY + uy * 6);
    pixelLine(g, mouthX, mouthY, tipX, tipY, SNAKE_TONGUE, 2);
    pixelLine(g, tipX, tipY, Math.round(tipX + ux * 3 - uy * 3), Math.round(tipY + uy * 3 + ux * 3), SNAKE_TONGUE, 1);
    pixelLine(g, tipX, tipY, Math.round(tipX + ux * 3 + uy * 3), Math.round(tipY + uy * 3 - ux * 3), SNAKE_TONGUE, 1);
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
      const x = Math.round(center.x + Math.cos(angle) * radius);
      const y = Math.round(center.y + Math.sin(angle) * radius);
      this.tweens.killTweensOf(token);
      if (instant) {
        token.setPosition(x, y);
      } else {
        this.tweens.add({
          targets: token,
          x,
          y,
          duration,
          ease: (t: number) => stepped(t, 6),
        });
      }
    }
    this.redrawOverlay();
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

  private cornerTicks(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    size: number,
    color: number,
    len: number,
    thickness: number,
  ): void {
    const l = Math.min(len, Math.floor(size / 2));
    const t = thickness;
    pixelRect(g, x, y, l, t, color);
    pixelRect(g, x, y, t, l, color);
    pixelRect(g, x + size - l, y, l, t, color);
    pixelRect(g, x + size - t, y, t, l, color);
    pixelRect(g, x, y + size - t, l, t, color);
    pixelRect(g, x, y + size - l, t, l, color);
    pixelRect(g, x + size - l, y + size - t, l, t, color);
    pixelRect(g, x + size - t, y + size - l, t, l, color);
  }

  private redrawOverlay(): void {
    const g = this.overlayGraphics;
    if (!g) return;
    g.clear();
    const m = this.metrics;
    if (m.cell <= 0) return;

    if (this.hoverSquare !== null) {
      const { x, y } = this.cellOrigin(this.hoverSquare);
      ditherFill(
        g,
        x + 2,
        y + 2,
        m.cell - 4,
        m.cell - 4,
        this.cellFill(this.hoverSquare),
        HOVER,
        DITHER.check25,
        2,
      );
      this.cornerTicks(g, x, y, m.cell, HOVER, Math.max(4, Math.floor(m.cell * 0.28)), 2);
    }

    if (this.hint) {
      const { x, y } = this.cellOrigin(this.hint.final);
      ditherFill(
        g,
        x + 2,
        y + 2,
        m.cell - 4,
        m.cell - 4,
        this.cellFill(this.hint.final),
        HINT,
        DITHER.check25,
        2,
      );
      const center = this.squareCenter(this.hint.final);
      const radius = Math.max(4, Math.floor(m.cell * 0.34));
      pixelEllipseOutline(g, center.x, center.y, radius, radius, MIX.deepOlive, 2);
      pixelRect(g, center.x - 2, center.y - 2, 4, 4, MIX.deepOlive);
      this.cornerTicks(g, x, y, m.cell, MIX.deepOlive, Math.max(4, Math.floor(m.cell * 0.22)), 2);
    }

    // Stepped chevron above the token whose turn it is.
    if (!this.session.over && !this.busy) {
      const seat = this.session.turn;
      const square = this.tokenSquares[seat] ?? START_SQUARE;
      const center = this.squareCenter(square);
      const color = PLAYER_COLORS[seat % 4] ?? VGA.yellow;
      const y = center.y - Math.max(8, Math.floor(m.cell * 0.34));
      pixelRect(g, center.x - 3, y, 6, 2, color);
      pixelRect(g, center.x - 2, y + 2, 4, 2, color);
      pixelRect(g, center.x - 1, y + 4, 2, 2, color);
    }
  }

  /* ----------------------------------- die ---------------------------------- */

  private showDie(face: number): void {
    const g = this.dieGraphics;
    if (!g) return;
    const { x, y, size } = this.dieMetrics;
    g.clear();
    hardShadow(g, x, y, size, size, 2);
    bevelRect(g, x, y, size, size, {
      fill: DIE_FILL,
      light: CHROME_LIGHT,
      dark: DIE_EDGE,
      thickness: 2,
    });
    pixelRect(g, x + 2, y + size - 3, size - 4, 1, DIE_SHADE);

    const pips = DIE_PIPS[face] ?? DIE_PIPS[1] ?? [];
    const pip = Math.max(2, Math.floor(size * 0.11));
    const span = size - 8;
    for (const [fx, fy] of pips) {
      const cx = Math.round(x + 4 + fx * span);
      const cy = Math.round(y + 4 + fy * span);
      const half = face === 1 ? Math.floor(pip * 0.75) : Math.floor(pip / 2);
      pixelRect(g, cx - half, cy - half, half * 2, half * 2, DIE_PIP);
    }
    pixelRect(g, x + 2, y + 2, Math.max(3, Math.floor(size * 0.18)), 1, VGA.white);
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
    this.shell.setChip("best", online ? `Room ${session.online?.code ?? ""}` : session.bestLabel);
    this.shell.setChip("speed", session.speedLabel);
    this.shell.setActiveSeat(session.onlineSeat);

    const seat = session.phase === "over" ? (session.winner ?? session.turn) : session.turn;
    const turnText = session.over
      ? "OVER"
      : seat === session.onlineSeat
        ? "YOU"
        : online
          ? `P${seat + 1}`
          : seat === 1
            ? "BOT"
            : `P${seat + 1}`;
    this.turnValue?.setText(turnText);
    this.rollsValue?.setText(String(session.totalRolls));
    this.drawStatusChip();
  }

  private drawStatusChip(): void {
    const g = this.statusGraphics;
    if (!g) return;
    g.clear();
    const m = this.metrics;
    if (m.turnWell.w <= 0) return;

    const session = this.session;
    const seat = session.phase === "over" ? (session.winner ?? session.turn) : session.turn;
    const size = 10;
    bevelRect(g, m.turnWell.x + m.turnWell.w - size - 5, m.turnWell.y + 5, size, size, {
      fill: PLAYER_COLORS[seat % 4] ?? VGA.blue,
      light: PLAYER_LIGHT[seat % 4] ?? VGA.cyan,
      dark: PLAYER_SHADE[seat % 4] ?? VGA.navy,
      thickness: 1,
    });

    // Yellow corner ticks around the die tray while the local player can roll.
    const canAct = !session.over && session.phase === "roll" && session.turn === session.onlineSeat;
    if (canAct && m.traySize > 0) {
      this.cornerTicks(g, m.trayX - 3, m.trayY - 3, m.traySize + 6, HINT, 6, 2);
    }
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

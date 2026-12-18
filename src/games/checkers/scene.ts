/*
 * Phaser view for checkers. Rules, AI and campaign state live in
 * logic.ts/levels.ts/session.ts; this file draws the board and wires pointer,
 * keyboard and touch-pad input.
 *
 * Visuals follow the retro OS 9x pixel kit: a teal dithered desktop, a silver
 * window with a navy title bar, a red/black checkerboard in a sunken well and
 * chunky beveled disc pieces. All game rules stay in the session.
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
  pixelEllipse,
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
  BOARD_SIZE,
  CELL_COUNT,
  type Piece,
  type StepMove,
  colorName,
  colorOf,
  countPieces,
  isKing,
  movesFor,
  pieceAt,
} from "./logic";
import { CheckersSession, type CheckersResult } from "./session";

/* Checkers has no cartridge entry yet, so this is the neutral fallback set. */
const C = cartridge("checkers");

const DESKTOP = VGA.teal;
const DESKTOP_DEEP = MIX.deepTeal;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const TITLE = C.field;
const TITLE_INK = VGA.white;

/* Red/black board on the VGA set: playable squares are near-black. */
const SQUARE_LIGHT = VGA.maroon;
const SQUARE_DARK = MIX.deepGray;
const SQUARE_SEAM = VGA.black;

/* Discs: dark edge, bright bevel, face, gloss and an inlaid ring. */
const RED_EDGE = VGA.maroon;
const RED_SHADE = MIX.deepMaroon;
const RED_FACE = VGA.red;
const BLACK_EDGE = VGA.gray;
const BLACK_SHADE = VGA.black;
const BLACK_FACE = VGA.black;
const RED_GLOSS = VGA.white;
const BLACK_GLOSS = VGA.silver;
const RED_RING = VGA.white;
const BLACK_RING = VGA.silver;

const CROWN = VGA.yellow;
const CROWN_EDGE = MIX.brown;
const CROWN_MAP = [
  "X...X...X",
  "X...X...X",
  "XX.XXX.XX",
  "XXXXrXXXX",
  "XXXXXXXXX",
  "ooooooooo",
] as const;
const CROWN_PALETTE: Record<string, number> = {
  X: CROWN,
  r: VGA.maroon,
  o: CROWN_EDGE,
};

/* Marker inks, one meaning each. */
const MOVE_TICK = C.accent;
const JUMP_TICK = C.danger;
const FORCE_TICK = C.reward;
const HINT_TICK = VGA.lime;
const LAST_TICK = VGA.white;
const CURSOR_TICK = VGA.yellow;

const AI_DELAY_MS = 380;
const AI_CHAIN_DELAY_MS = 340;
const AUTO_HOP_MS = 430;
const HINT_MS = 3200;

const TITLE_H = 20;
const STATUS_H = 28;
const FRAME_PAD = 8;
const FRAME_GAP = 6;

type Direction = "up" | "down" | "left" | "right";

interface BoardMetrics {
  left: number;
  top: number;
  cell: number;
  board: number;
  frameX: number;
  frameY: number;
  frameW: number;
  frameH: number;
  titleY: number;
  statusY: number;
}

export interface CheckersSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class CheckersScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: CheckersSceneHooks;
  readonly session: CheckersSession;
  private readonly squares: Phaser.GameObjects.Rectangle[] = [];

  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private boardFrame: Phaser.GameObjects.Graphics | null = null;
  private scoreG: Phaser.GameObjects.Graphics | null = null;
  private onlineVersion = -1;
  private highlight: Phaser.GameObjects.Graphics | null = null;
  private pieces: Phaser.GameObjects.Graphics | null = null;
  private toastBox: Phaser.GameObjects.Graphics | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private titleText: Phaser.GameObjects.Text | null = null;
  private turnText: Phaser.GameObjects.Text | null = null;
  private redText: Phaser.GameObjects.Text | null = null;
  private blackText: Phaser.GameObjects.Text | null = null;

  private metrics: BoardMetrics = {
    left: 0,
    top: 0,
    cell: 56,
    board: 448,
    frameX: 0,
    frameY: 0,
    frameW: 0,
    frameH: 0,
    titleY: 0,
    statusY: 0,
  };
  private cursor = 40;
  private cursorVisible = false;
  private hoverIndex = -1;

  private popIndex = -1;
  private popScale = 1;
  private popToken = 0;

  private aiTimer: Phaser.Time.TimerEvent | null = null;
  private aiStepTimer: Phaser.Time.TimerEvent | null = null;
  private aiQueue: StepMove[] = [];
  private hopTimer: Phaser.Time.TimerEvent | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;
  private toastTimer: Phaser.Time.TimerEvent | null = null;
  private hintTimer: Phaser.Time.TimerEvent | null = null;
  private pendingResult: CheckersResult | null = null;

  constructor(shell: GameShell, hooks: CheckersSceneHooks) {
    super("checkers");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new CheckersSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.handleResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(DESKTOP);

    const desktopKey = patternTexture(
      this,
      "checkers-desktop",
      DESKTOP,
      DESKTOP_DEEP,
      DITHER.check50,
      2,
    );
    this.desktop = this.add.tileSprite(0, 0, 2, 2, desktopKey).setOrigin(0, 0).setDepth(0);
    this.boardFrame = this.add.graphics().setDepth(1);
    this.scoreG = this.add.graphics().setDepth(2);
    this.highlight = this.add.graphics().setDepth(3);
    this.pieces = this.add.graphics().setDepth(4);
    this.buildSquares();
    this.buildTexts();

    const padVisible =
      typeof matchMedia === "function" &&
      (matchMedia("(pointer: coarse)").matches ||
        matchMedia("(max-width: 639px)").matches ||
        matchMedia("(max-height: 480px)").matches);
    this.shell.setPadsVisible(padVisible);

    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.cancelTimers();
      this.input.keyboard?.off("keydown", this.handleKey, this);
    });

    this.updateHud();
    this.refresh();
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
    this.refresh();
  }

  /* ------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    this.cancelAi();
    this.cancelHop();
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.cancelAll();
    this.shell.hideDialog("result");
    this.session.restart();
    this.cursorVisible = false;
    this.hoverIndex = -1;
    this.updateHud();
    this.refresh();
  }

  /** Pause menu: wipe progress and start the campaign over. */
  newGame(): void {
    if (this.session.onlineMode) return;
    this.cancelAll();
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.session.newGame();
    this.cursorVisible = false;
    this.hoverIndex = -1;
    this.updateHud();
    this.refresh();
  }

  nextLevel(): void {
    this.cancelAll();
    this.shell.hideDialog("result");
    this.session.next();
    this.cursorVisible = false;
    this.hoverIndex = -1;
    this.updateHud();
    this.refresh();
  }

  previousLevel(): void {
    this.cancelAll();
    this.shell.hideDialog("result");
    this.session.previousLevel();
    this.cursorVisible = false;
    this.hoverIndex = -1;
    this.updateHud();
    this.refresh();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.cancelAll();
    this.shell.hideDialog("result");
    this.session.cheatJump(Math.max(1, Math.floor(index)));
    this.cursorVisible = false;
    this.hoverIndex = -1;
    this.updateHud();
    this.refresh();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    const online = session.onlineMode;
    return {
      level: session.levelIndex,
      disabled: online,
      hint: online
        ? "Cheats are disabled in online rooms."
        : "Jumps are practice runs: no progress, best or unlocks are saved.",
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
  }

  undoCheat(): void {
    this.cancelAi();
    this.cancelHop();
    if (this.session.undo()) {
      this.updateHud();
      this.refresh();
    }
  }

  cycleMode(): void {
    this.cancelAll();
    this.shell.hideDialog("result");
    this.session.cycleMode();
    this.updateHud();
    this.refresh();
  }

  cycleElo(): void {
    this.session.cycleElo();
    this.updateHud();
  }

  get modeLabel(): string {
    return this.session.modeLabel;
  }

  get aiLabel(): string {
    return this.session.aiLabel;
  }

  get removeEnabled(): boolean {
    return this.session.cheats.remove;
  }

  get freeEnabled(): boolean {
    return this.session.cheats.free;
  }

  get extraEnabled(): boolean {
    return this.session.cheats.extra;
  }

  toggleCheat(key: "remove" | "free" | "extra"): void {
    this.session.toggleCheat(key);
    this.refresh();
  }

  crownCheat(): void {
    if (this.session.cheatCrown()) this.refresh();
  }

  winCheat(): void {
    if (this.session.cheatWin()) this.refresh();
  }

  requestHint(): void {
    if (this.isFrozen()) return;
    const hint = this.session.showHint();
    if (!hint) {
      this.showToast("No hint available.");
      return;
    }
    this.refresh();
    this.hintTimer?.remove(false);
    this.hintTimer = this.time.delayedCall(HINT_MS, () => {
      this.hintTimer = null;
      this.session.clearHint();
      this.refresh();
    });
    this.showToast("Best move marked.");
  }

  /* --------------------------------- input ---------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
  }

  private handleKey(event: KeyboardEvent): void {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) {
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return;

    if (event.code === "KeyH") {
      event.preventDefault();
      this.toggleHelp();
      return;
    }
    if (event.code === "KeyC") {
      event.preventDefault();
      this.toggleCheats();
      return;
    }
    if (event.code === "KeyI") {
      event.preventDefault();
      this.requestHint();
      return;
    }
    if (event.code === "KeyU") {
      event.preventDefault();
      this.undoCheat();
      return;
    }
    if (event.code === "KeyR") {
      event.preventDefault();
      this.restartLevel();
      return;
    }
    if (event.code === "KeyN") {
      event.preventDefault();
      this.nextLevel();
      return;
    }
    if (event.code === "KeyB") {
      event.preventDefault();
      this.previousLevel();
      return;
    }

    if (this.isFrozen()) return;
    if (target instanceof HTMLElement && target.closest("button")) return;

    if (
      event.code === "ArrowUp" ||
      event.code === "ArrowDown" ||
      event.code === "ArrowLeft" ||
      event.code === "ArrowRight"
    ) {
      event.preventDefault();
      this.moveCursor(
        event.code === "ArrowUp"
          ? "up"
          : event.code === "ArrowDown"
            ? "down"
            : event.code === "ArrowLeft"
              ? "left"
              : "right",
      );
      return;
    }
    if (event.code === "Enter" || event.code === "Space") {
      event.preventDefault();
      this.onSquare(this.cursor);
    }
  }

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
    if (this.shell.isDialogOpen("help")) return;
    this.hooks.onCheats();
  }

  private pollPad(): void {
    if (this.isFrozen()) {
      this.drainPad();
      return;
    }
    for (const direction of ["up", "down", "left", "right"] as const) {
      if (this.shell.consumePress(0, direction)) this.moveCursor(direction);
    }
    if (this.shell.consumePress(0, "select")) this.onSquare(this.cursor);
    if (this.shell.consumePress(0, "hint")) this.requestHint();
    if (this.shell.consumePress(0, "undo")) this.undoCheat();
  }

  /** Drops pad presses made while a dialog or the pause overlay was up. */
  private drainPad(): void {
    for (const control of ["up", "down", "left", "right", "select", "hint", "undo"]) {
      this.shell.consumePress(0, control);
    }
  }

  private moveCursor(direction: Direction): void {
    let row = this.cursor >> 3;
    let col = this.cursor & 7;
    if (direction === "up") row = Math.max(0, row - 1);
    else if (direction === "down") row = Math.min(7, row + 1);
    else if (direction === "left") col = Math.max(0, col - 1);
    else col = Math.min(7, col + 1);
    this.cursor = row * 8 + col;
    this.cursorVisible = true;
    this.refresh();
  }

  private onSquare(index: number): void {
    if (this.isFrozen()) return;
    this.cursor = index;
    if (this.session.selectSquare(index)) this.afterMove();
    else this.refresh();
  }

  private afterMove(): void {
    this.updateHud();
    this.refresh();
    this.animateMove();
    this.scheduleAutoHop();
  }

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen();
  }

  /* -------------------------------- turn flow ------------------------------- */

  private scheduleAutoHop(): void {
    this.cancelHop();
    const session = this.session;
    if (session.over || session.chain < 0 || !session.humanTurn) return;
    const options = movesFor(session.state).list;
    if (options.length !== 1) return;
    const move = options[0];
    if (!move) return;
    this.hopTimer = this.time.delayedCall(AUTO_HOP_MS, () => {
      this.hopTimer = null;
      if (this.isFrozen()) return;
      if (this.session.chain !== move.f || !this.session.humanTurn) return;
      if (this.session.applyMove(move.f, move.t)) this.afterMove();
    });
  }

  private updateAi(): void {
    if (this.isFrozen()) {
      this.cancelAi();
      return;
    }
    if (this.aiQueue.length > 0) return;
    if (this.aiTimer || this.aiStepTimer) return;
    if (!this.session.needsAi) return;
    this.aiTimer = this.time.delayedCall(AI_DELAY_MS, () => {
      this.aiTimer = null;
      if (this.isFrozen() || !this.session.needsAi) return;
      const turn = this.session.chooseAiTurn();
      this.aiQueue = turn ? turn.steps.slice() : [];
      this.runAiStep();
    });
  }

  private runAiStep(): void {
    if (this.isFrozen()) {
      this.aiQueue = [];
      return;
    }
    const step = this.aiQueue.shift();
    if (!step) return;
    if (!this.session.applyMove(step.f, step.t, true)) {
      this.aiQueue = [];
      this.refresh();
      return;
    }
    this.updateHud();
    this.refresh();
    this.animateMove();
    if (this.aiQueue.length > 0 && this.session.chain >= 0) {
      this.aiStepTimer = this.time.delayedCall(AI_CHAIN_DELAY_MS, () => {
        this.aiStepTimer = null;
        this.runAiStep();
      });
    } else {
      this.aiQueue = [];
    }
  }

  private cancelAi(): void {
    this.aiTimer?.remove(false);
    this.aiTimer = null;
    this.aiStepTimer?.remove(false);
    this.aiStepTimer = null;
    this.aiQueue = [];
  }

  private cancelHop(): void {
    this.hopTimer?.remove(false);
    this.hopTimer = null;
  }

  private cancelTimers(): void {
    this.cancelAi();
    this.cancelHop();
    this.resultTimer?.remove(false);
    this.resultTimer = null;
    this.toastTimer?.remove(false);
    this.toastTimer = null;
    this.hintTimer?.remove(false);
    this.hintTimer = null;
  }

  private cancelAll(): void {
    this.cancelTimers();
    this.pendingResult = null;
    this.tweens.killAll();
    this.popToken += 1;
    this.popIndex = -1;
    this.popScale = 1;
  }

  /* --------------------------------- board ---------------------------------- */

  private buildSquares(): void {
    for (let index = 0; index < CELL_COUNT; index += 1) {
      // Invisible hit rectangle; every visual is drawn in the graphics layers.
      const square = this.add
        .rectangle(0, 0, 10, 10, VGA.black, 0)
        .setDepth(5)
        .setInteractive({ useHandCursor: true });
      square.on("pointerdown", () => this.onSquare(index));
      square.on("pointerover", () => {
        this.hoverIndex = index;
        this.refresh();
      });
      square.on("pointerout", () => {
        if (this.hoverIndex === index) this.hoverIndex = -1;
        this.refresh();
      });
      this.squares.push(square);
    }
  }

  private buildTexts(): void {
    this.titleText = this.add
      .text(0, 0, "CHECKERS", pixelTextStyle(12, hex(TITLE_INK), { bold: true }))
      .setOrigin(0, 0.5)
      .setDepth(6);
    this.turnText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(TITLE_INK), { bold: true }))
      .setOrigin(1, 0.5)
      .setDepth(6);
    this.redText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(VGA.black), { bold: true }))
      .setOrigin(0, 0.5)
      .setDepth(6);
    this.blackText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(VGA.black), { bold: true }))
      .setOrigin(0, 0.5)
      .setDepth(6);
    this.toastText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(VGA.black), { bold: true }))
      .setOrigin(0.5)
      .setDepth(20)
      .setVisible(false);
    this.toastBox = this.add.graphics().setDepth(19).setVisible(false);
  }

  private cellCenter(index: number): { x: number; y: number } {
    const { left, top, cell } = this.metrics;
    return {
      x: Math.floor(left + ((index & 7) + 0.5) * cell),
      y: Math.floor(top + ((index >> 3) + 0.5) * cell),
    };
  }

  private layout(): void {
    const { width, height } = this.scale;
    const margin = 12;
    const availW = width - margin * 2 - FRAME_PAD * 2;
    const availH =
      height - margin * 2 - FRAME_PAD * 2 - TITLE_H - STATUS_H - FRAME_GAP * 2;
    const boardSize = Math.max(160, Math.min(availW, availH, 560));
    const cell = Math.max(20, Math.floor(boardSize / BOARD_SIZE));
    const board = cell * BOARD_SIZE;
    const frameW = board + FRAME_PAD * 2;
    const frameH = FRAME_PAD * 2 + TITLE_H + FRAME_GAP + board + FRAME_GAP + STATUS_H;
    const frameX = Math.floor((width - frameW) / 2);
    const frameY = Math.max(4, Math.floor((height - frameH) / 2));
    const left = frameX + FRAME_PAD;
    const top = frameY + FRAME_PAD + TITLE_H + FRAME_GAP;
    this.metrics = {
      left,
      top,
      cell,
      board,
      frameX,
      frameY,
      frameW,
      frameH,
      titleY: frameY + FRAME_PAD,
      statusY: top + board + FRAME_GAP,
    };

    this.desktop?.setSize(width, height);

    this.squares.forEach((square, index) => {
      const center = this.cellCenter(index);
      square.setPosition(center.x, center.y);
      square.setSize(cell, cell);
      // Shape.setSize does not resize the interactive hit area, so sync it.
      const input = square.input;
      if (input?.hitArea instanceof Phaser.Geom.Rectangle) {
        input.hitArea.setSize(cell, cell);
      }
    });

    this.drawChrome();
    this.placeTexts();
    this.updateScore();
    this.updateTurn();
    if (this.toastText?.visible) this.drawToast();
    this.refresh();
  }

  private drawChrome(): void {
    const g = this.boardFrame;
    if (!g) return;
    g.clear();
    const { left, top, cell, board, frameX, frameY, frameW, frameH, titleY, statusY } =
      this.metrics;

    // Silver application window with a hard offset shadow, no blur.
    hardShadow(g, frameX, frameY, frameW, frameH, 3);
    bevelRect(g, frameX, frameY, frameW, frameH, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });

    // Navy title bar with a checkerboard app icon.
    pixelRect(g, left, titleY, board, TITLE_H, TITLE);
    pixelRect(g, left, titleY + TITLE_H - 1, board, 1, VGA.black);
    const iconX = left + 5;
    const iconY = titleY + Math.floor((TITLE_H - 8) / 2);
    for (let iy = 0; iy < 4; iy += 1) {
      for (let ix = 0; ix < 4; ix += 1) {
        pixelRect(
          g,
          iconX + ix * 2,
          iconY + iy * 2,
          2,
          2,
          (ix + iy) % 2 === 0 ? VGA.white : SQUARE_LIGHT,
        );
      }
    }

    // Sunken playfield well, then the red/black checkerboard.
    wellRect(g, left - 2, top - 2, board + 4, board + 4, VGA.black, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    for (let index = 0; index < CELL_COUNT; index += 1) {
      const row = index >> 3;
      const col = index & 7;
      const x = left + col * cell;
      const y = top + row * cell;
      const playable = (row + col) % 2 === 1;
      pixelRect(g, x, y, cell, cell, playable ? SQUARE_DARK : SQUARE_LIGHT);
      pixelRect(g, x, y, cell, 1, SQUARE_SEAM);
      pixelRect(g, x, y, 1, cell, SQUARE_SEAM);
    }

    // Two sunken status cells: score on the left, score on the right.
    const statusCell = Math.floor((board - FRAME_GAP) / 2);
    const statusRight = board - statusCell - FRAME_GAP;
    wellRect(g, left, statusY, statusCell, STATUS_H, CHROME, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    wellRect(g, left + statusCell + FRAME_GAP, statusY, statusRight, STATUS_H, CHROME, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
  }

  private placeTexts(): void {
    const { left, board, titleY, statusY } = this.metrics;
    const statusCell = Math.floor((board - FRAME_GAP) / 2);
    const rightX = left + statusCell + FRAME_GAP;
    const titleMid = titleY + Math.floor(TITLE_H / 2);
    const statusMid = statusY + Math.floor(STATUS_H / 2);
    this.titleText?.setPosition(left + 17, titleMid).setVisible(board >= 240);
    this.turnText?.setPosition(left + board - 6, titleMid);
    this.redText?.setPosition(left + 16, statusMid);
    this.blackText?.setPosition(rightX + 16, statusMid);
  }

  private updateScore(): void {
    const g = this.scoreG;
    const red = this.redText;
    const black = this.blackText;
    if (!g || !red || !black) return;
    g.clear();
    const { left, board, statusY } = this.metrics;
    const statusCell = Math.floor((board - FRAME_GAP) / 2);
    const rightW = board - statusCell - FRAME_GAP;
    const rightX = left + statusCell + FRAME_GAP;
    const midY = statusY + Math.floor(STATUS_H / 2);
    const compact = statusCell < 110;

    const counts = countPieces(this.session.board);
    red.setText(compact ? `R${counts.red}` : `RED ${counts.red}`);
    black.setText(compact ? `B${counts.black}` : `BLACK ${counts.black}`);

    this.drawMiniDisc(g, left + 9, midY, 4, false);
    this.drawMiniDisc(g, rightX + 9, midY, 4, true);

    // Captured pieces sit as mini discs in the tray at the end of each cell.
    this.drawCaptureTray(g, left, statusCell, midY, this.session.capturedByRed, true, Math.ceil(red.width));
    this.drawCaptureTray(g, rightX, rightW, midY, this.session.capturedByBlack, false, Math.ceil(black.width));
  }

  private drawCaptureTray(
    g: Phaser.GameObjects.Graphics,
    x: number,
    width: number,
    midY: number,
    count: number,
    blackDisc: boolean,
    textWidth: number,
  ): void {
    if (count <= 0) return;
    const reserved = 16 + textWidth + 6;
    const fit = Math.max(0, Math.floor((width - reserved) / 6));
    const shown = Math.min(count, fit);
    for (let i = 0; i < shown; i += 1) {
      this.drawMiniDisc(g, x + width - 7 - i * 6, midY, 2, blackDisc);
    }
  }

  private drawMiniDisc(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    r: number,
    black: boolean,
  ): void {
    pixelEllipse(g, cx, cy, r, r, black ? VGA.black : RED_EDGE);
    pixelEllipse(
      g,
      cx,
      cy - 1,
      Math.max(1, r - 1),
      Math.max(1, r - 1),
      black ? MIX.deepGray : RED_FACE,
    );
    if (r >= 3) pixelRect(g, cx - 1, cy - 2, 1, 1, black ? VGA.gray : RED_GLOSS);
  }

  private updateTurn(): void {
    this.turnText?.setText(this.turnLabel());
  }

  private turnLabel(): string {
    const session = this.session;
    if (session.over) return "GAME OVER";
    if (session.onlineMode) return session.humanTurn ? "YOUR TURN" : "OPPONENT";
    if (session.needsAi) return "BOT THINKING";
    if (session.chain >= 0) return "CHAIN JUMP";
    if (session.humanTurn && session.legalNow().forced.length > 0) return "FORCED JUMP";
    return `${colorName(session.turn).toUpperCase()} TO MOVE`;
  }

  private refresh(): void {
    const highlight = this.highlight;
    const pieces = this.pieces;
    if (!highlight || !pieces) return;
    highlight.clear();
    pieces.clear();

    const session = this.session;
    const state = session.state;
    const cell = this.metrics.cell;

    if (state.last) {
      this.cornerTicks(highlight, state.last.f, LAST_TICK, 2);
      this.cornerTicks(highlight, state.last.t, LAST_TICK, 2);
    }

    const legal = session.legalNow();
    for (const index of legal.forced) {
      if (index !== session.selected) this.cornerTicks(highlight, index, FORCE_TICK, 2);
    }

    if (session.selected >= 0) {
      this.outline(highlight, session.selected, VGA.white, 2);
      this.cornerTicks(highlight, session.selected, CURSOR_TICK, 2);
    }

    if (session.humanTurn && session.selected >= 0) {
      for (const move of legal.list) {
        if (move.f !== session.selected) continue;
        this.cornerTicks(highlight, move.t, move.mid !== undefined ? JUMP_TICK : MOVE_TICK, 3);
      }
    }

    if (session.cheats.remove && session.humanTurn) {
      for (let index = 0; index < CELL_COUNT; index += 1) {
        const piece = pieceAt(state.board, index);
        if (!piece || colorOf(piece) === state.turn) continue;
        const center = this.cellCenter(index);
        const reach = Math.max(3, Math.floor(cell * 0.24));
        pixelLine(
          highlight,
          center.x - reach,
          center.y - reach,
          center.x + reach,
          center.y + reach,
          C.danger,
          2,
        );
        pixelLine(
          highlight,
          center.x + reach,
          center.y - reach,
          center.x - reach,
          center.y + reach,
          C.danger,
          2,
        );
      }
    }

    if (session.hint) {
      const from = this.cellCenter(session.hint.f);
      const to = this.cellCenter(session.hint.t);
      pixelLine(highlight, from.x, from.y, to.x, to.y, HINT_TICK, 2);
      this.cornerTicks(highlight, session.hint.f, HINT_TICK, 2);
      this.cornerTicks(highlight, session.hint.t, HINT_TICK, 2);
    }

    if (session.chain >= 0) this.outline(highlight, session.chain, FORCE_TICK, 1);

    if (this.hoverIndex >= 0 && this.hoverIndex !== session.selected && !this.isFrozen()) {
      this.outline(highlight, this.hoverIndex, MIX.silverLight, 1);
    }

    for (let index = 0; index < CELL_COUNT; index += 1) {
      const piece = pieceAt(state.board, index);
      if (!piece) continue;
      const center = this.cellCenter(index);
      const scale = index === this.popIndex ? this.popScale : 1;
      this.drawPiece(pieces, center.x, center.y, piece, cell, scale);
    }

    if (this.cursorVisible && !this.isFrozen()) {
      this.cornerTicks(highlight, this.cursor, CURSOR_TICK, 3, 3);
    }
  }

  /* ------------------------------ pixel drawing ----------------------------- */

  private outline(
    g: Phaser.GameObjects.Graphics,
    index: number,
    color: number,
    thickness: number,
  ): void {
    const { left, top, cell } = this.metrics;
    const x = left + (index & 7) * cell;
    const y = top + (index >> 3) * cell;
    pixelRect(g, x, y, cell, thickness, color);
    pixelRect(g, x, y + cell - thickness, cell, thickness, color);
    pixelRect(g, x, y, thickness, cell, color);
    pixelRect(g, x + cell - thickness, y, thickness, cell, color);
  }

  /** Corner brackets mark legal squares without covering the pieces. */
  private cornerTicks(
    g: Phaser.GameObjects.Graphics,
    index: number,
    color: number,
    thickness = 2,
    inset = 4,
  ): void {
    const { left, top, cell } = this.metrics;
    const x = left + (index & 7) * cell;
    const y = top + (index >> 3) * cell;
    const t = Math.max(1, Math.min(thickness, 3));
    const i = Math.max(0, Math.min(inset, Math.floor(cell / 4)));
    const len = Math.max(4, Math.floor(cell * 0.22));
    this.tickCorners(g, x, y, cell, len, t, i + 1, VGA.black);
    this.tickCorners(g, x, y, cell, len, t, i, color);
  }

  private tickCorners(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    cell: number,
    len: number,
    t: number,
    inset: number,
    color: number,
  ): void {
    // Top-left.
    pixelRect(g, x + inset, y + inset, len, t, color);
    pixelRect(g, x + inset, y + inset, t, len, color);
    // Top-right.
    pixelRect(g, x + cell - inset - len, y + inset, len, t, color);
    pixelRect(g, x + cell - inset - t, y + inset, t, len, color);
    // Bottom-left.
    pixelRect(g, x + inset, y + cell - inset - t, len, t, color);
    pixelRect(g, x + inset, y + cell - inset - len, t, len, color);
    // Bottom-right.
    pixelRect(g, x + cell - inset - len, y + cell - inset - t, len, t, color);
    pixelRect(g, x + cell - inset - t, y + cell - inset - len, t, len, color);
  }

  private drawPiece(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    piece: Piece,
    cell: number,
    scale = 1,
  ): void {
    const red = colorOf(piece) === "r";
    const king = isKing(piece);
    const r = Math.max(4, Math.round(cell * 0.34 * scale));
    const edge = red ? RED_EDGE : BLACK_EDGE;
    const shade = red ? RED_SHADE : BLACK_SHADE;
    const face = red ? RED_FACE : BLACK_FACE;
    const ring = red ? RED_RING : BLACK_RING;
    const gloss = red ? RED_GLOSS : BLACK_GLOSS;

    // Hard seat shadow, then stacked ellipses: dark base, lit lip, face, gloss.
    pixelEllipse(g, cx + 1, cy + 2, r, Math.max(1, r - 1), VGA.black);
    pixelEllipse(g, cx, cy, r, r, edge);
    pixelEllipse(g, cx - 1, cy - 1, Math.max(1, r - 1), Math.max(1, r - 1), ring);
    pixelEllipse(g, cx + 1, cy + 1, Math.max(1, r - 2), Math.max(1, r - 2), shade);
    pixelEllipse(g, cx, cy, Math.max(1, r - 3), Math.max(1, r - 3), face);
    pixelEllipse(
      g,
      cx - Math.max(1, Math.floor(r / 3)),
      cy - Math.max(1, Math.floor(r / 3)),
      Math.max(1, Math.floor(r / 3)),
      Math.max(1, Math.floor(r / 5)),
      gloss,
    );
    if (r >= 8) {
      pixelEllipseOutline(g, cx, cy, r - 5, r - 5, edge, 1);
      if (king) pixelEllipseOutline(g, cx, cy, r - 8, r - 8, ring, 1);
    }
    if (king) {
      const s = Math.max(1, Math.round(cell / 28));
      stampSprite(
        g,
        CROWN_MAP,
        { X: VGA.black, r: VGA.black, o: VGA.black },
        cx + 1,
        cy + 1,
        s,
      );
      stampSprite(g, CROWN_MAP, CROWN_PALETTE, cx, cy, s);
    }
  }

  /* -------------------------------- animation ------------------------------- */

  private animateMove(): void {
    const last = this.session.last;
    if (!last) return;
    this.popToken += 1;
    const token = this.popToken;
    this.popIndex = last.t;
    this.popScale = 1.5;
    this.tweens.add({
      targets: this,
      popScale: 1,
      duration: 240,
      ease: (t: number) => Phaser.Math.Easing.Stepped(t, 4),
      onUpdate: () => this.refresh(),
      onComplete: () => {
        if (token !== this.popToken) return;
        this.popIndex = -1;
        this.popScale = 1;
        this.refresh();
      },
    });
  }

  /* ---------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip(
      "turn",
      session.onlineMode ? (session.humanTurn ? "YOU" : "THEM") : colorName(session.turn).toUpperCase(),
    );
    this.shell.setChip("status", session.statusText());
    this.shell.setChip(
      "captured",
      `R ${session.capturedByRed} \u00b7 B ${session.capturedByBlack}`,
    );
    this.shell.setChip("level", session.levelLabel);
    this.shell.setChip("objective", session.objectiveLabel);
    this.shell.setChip("best", session.bestLabel);
    this.shell.setChip("mode", session.modeLabel);
    this.shell.setActiveSeat((session.onlineMode ? session.onlineSeat : 0) as 0 | 1 | 2 | 3);
    this.updateTurn();
    this.updateScore();
  }

  private handleResult(result: CheckersResult): void {
    this.pendingResult = result;
    this.updateHud();
    this.refresh();
    if (this.resultTimer) return;
    this.resultTimer = this.time.delayedCall(700, () => {
      this.resultTimer = null;
      const info = this.pendingResult;
      if (!info) return;
      this.pendingResult = null;
      this.showResult(info);
    });
  }

  private showResult(result: CheckersResult): void {
    if (this.session.onlineMode) {
      this.shell.showDialog("result", {
        title: result.title,
        body: `Room ${this.session.online?.code ?? ""}. ${result.detail}`,
        actions: [
          { label: "Rematch", variant: "primary", onClick: () => this.restartLevel() },
          { label: "Close" },
        ],
      });
      return;
    }
    const lines = [result.detail];
    if (result.best) lines.push(`New best: ${result.moves} moves.`);
    if (result.cheated) lines.push("Cheat run: no best score saved.");
    const actions: DialogAction[] = [];
    if (result.mode === "campaign") {
      actions.push({ label: "Replay", onClick: () => this.restartLevel() });
      actions.push(
        result.winner === "r" && result.objectiveMet
          ? { label: "Next level", variant: "primary", onClick: () => this.nextLevel() }
          : { label: "Try again", variant: "primary", onClick: () => this.restartLevel() },
      );
    } else {
      actions.push({ label: "Play again", variant: "primary", onClick: () => this.restartLevel() });
    }
    this.shell.showDialog("result", {
      title: result.title,
      body: lines.join(" "),
      actions,
    });
  }

  /* --------------------------------- effects --------------------------------- */

  private showToast(message: string): void {
    const text = this.toastText;
    if (!text) return;
    this.toastTimer?.remove(false);
    text.setText(message).setVisible(true);
    this.drawToast();
    this.toastTimer = this.time.delayedCall(1800, () => {
      this.toastTimer = null;
      text.setVisible(false);
      this.toastBox?.setVisible(false);
    });
  }

  private drawToast(): void {
    const text = this.toastText;
    const box = this.toastBox;
    if (!text || !box) return;
    const w = Math.max(40, Math.ceil(text.width) + 16);
    const h = Math.max(20, Math.ceil(text.height) + 8);
    const x = Math.floor(this.scale.width / 2 - w / 2);
    const y = Math.floor(this.scale.height - h - 12);
    text.setPosition(x + Math.floor(w / 2), y + Math.floor(h / 2));
    box.clear().setVisible(true);
    hardShadow(box, x, y, w, h, 2);
    bevelRect(box, x, y, w, h, {
      fill: VGA.yellow,
      light: VGA.white,
      dark: MIX.inkMuted,
      thickness: 2,
    });
  }
}

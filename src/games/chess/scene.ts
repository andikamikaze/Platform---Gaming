/*
 * Phaser view for chess. Rules, AI and campaign state live in
 * logic.ts/levels.ts/session.ts; this file draws the board and pieces with the
 * shared pixel kit and wires pointer, keyboard and touch-pad input.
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
  pixelRect,
  pixelTextStyle,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import {
  FILES,
  type Color,
  type Piece,
  type PieceType,
  inCheck,
  kingSquare,
  pieceColor,
  pieceType,
} from "./logic";
import { ChessSession, CLASS_LABELS, type ChessResult } from "./session";

const C = cartridge("chess");
const BACKGROUND = C.fieldDeep;
const DESK_SHADE = MIX.night;
const SQUARE_LIGHT = MIX.brownLight;
const SQUARE_DARK = MIX.brown;
const SQUARE_SEAM = MIX.deepMaroon;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const PAPER = VGA.white;
const INK = VGA.black;
const SELECTED = VGA.yellow;
const LAST_MOVE = C.accent;
const CHECK = C.danger;
const HINT = VGA.lime;
const CHEAT = VGA.magenta;
const LEGAL_DOT = C.accent;

/*
 * Piece art: compact 12x12 character grids. `o` is the contour, `w` the body,
 * `s` the shadow side and `h` the highlight; two palettes recolour them.
 */
const PIECE_ROWS: Record<PieceType, readonly string[]> = {
  p: [
    "............",
    "....oooo....",
    "...owwwwo...",
    "...owhhso...",
    "...owwwso...",
    "....oooo....",
    ".....owo....",
    "....owwwo...",
    "...owwwwwo..",
    "...owwwsso..",
    "..oooooooo..",
    "............",
  ],
  n: [
    "............",
    "......oooo..",
    ".....owwwwo.",
    "....owwwwwo.",
    "....owwowwo.",
    "...owwwwwwo.",
    "...owwwwwwo.",
    "..owwwwwwwo.",
    "..owwwwwwwo.",
    ".owwwwwwwwo.",
    ".oooooooooo.",
    "............",
  ],
  b: [
    "............",
    "......oo....",
    ".....owwo...",
    ".....owwo...",
    "....owwwwo..",
    "....owhwwo..",
    "....owwwwo..",
    ".....owwo...",
    ".....owwo...",
    "...owwwwwwo.",
    "..oooooooo..",
    "............",
  ],
  r: [
    "............",
    ".oo..oo..oo.",
    ".owwowwowwo.",
    ".owwwwwwwwo.",
    "..owwwwwwo..",
    "..owwwsswo..",
    "..owwwsswo..",
    "..owwwsswo..",
    ".owwwwwwwwo.",
    ".owwwwwwwwo.",
    ".oooooooooo.",
    "............",
  ],
  q: [
    "............",
    ".o..o..o..o.",
    ".owwowwowwo.",
    "..owwwwwwo..",
    "..owwwwwwo..",
    "...owwwwo...",
    "...owwwso...",
    "..owwwwwwo..",
    "..owwwwwwo..",
    ".owwwwwwwwo.",
    ".oooooooooo.",
    "............",
  ],
  k: [
    "............",
    ".....oo.....",
    ".....oo.....",
    "...oooooo...",
    "..owwwwwwo..",
    "..owwwwwwo..",
    "...owwwwo...",
    "...owwwso...",
    "..owwwwwwo..",
    ".owwwwwwwwo.",
    ".oooooooooo.",
    "............",
  ],
};

const WHITE_PIECE = { o: VGA.black, w: VGA.white, s: VGA.silver, h: VGA.white };
const BLACK_PIECE = { o: VGA.silver, w: VGA.black, s: MIX.inkMuted, h: VGA.gray };

const AI_DELAY_MS = 420;
const HINT_MS = 3200;

type Direction = "up" | "down" | "left" | "right";

interface BoardMetrics {
  left: number;
  top: number;
  cell: number;
  size: number;
  sidebarX: number;
  sidebarWidth: number;
  showSidebar: boolean;
}

interface SidebarFrame {
  show: boolean;
  x: number;
  y: number;
  w: number;
  h: number;
  evalTop: number;
  movesTop: number;
  movesH: number;
  trayWTop: number;
  trayBTop: number;
  trayH: number;
  infoTop: number;
  infoH: number;
}

export interface ChessSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

/** Integer art scale for a piece grid inside a board cell. */
function pieceScale(cell: number): number {
  return Math.max(1, Math.floor((cell * 0.72) / 12));
}

export class ChessScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: ChessSceneHooks;
  readonly session: ChessSession;
  private readonly squares: Phaser.GameObjects.Rectangle[] = [];
  private readonly rankTexts: Phaser.GameObjects.Text[] = [];
  private readonly fileTexts: Phaser.GameObjects.Text[] = [];

  private desk: Phaser.GameObjects.TileSprite | null = null;
  private boardFrame: Phaser.GameObjects.Graphics | null = null;
  private boardG: Phaser.GameObjects.Graphics | null = null;
  private highlight: Phaser.GameObjects.Graphics | null = null;
  private pieceG: Phaser.GameObjects.Graphics | null = null;
  private cursorG: Phaser.GameObjects.Graphics | null = null;
  private sideG: Phaser.GameObjects.Graphics | null = null;

  private onlineVersion = -1;
  private toastText: Phaser.GameObjects.Text | null = null;
  private movesText: Phaser.GameObjects.Text | null = null;
  private infoText: Phaser.GameObjects.Text | null = null;
  private sideTitle: Phaser.GameObjects.Text | null = null;
  private evalCaption: Phaser.GameObjects.Text | null = null;
  private evalText: Phaser.GameObjects.Text | null = null;
  private movesCaption: Phaser.GameObjects.Text | null = null;
  private trayWText: Phaser.GameObjects.Text | null = null;
  private trayBText: Phaser.GameObjects.Text | null = null;

  private metrics: BoardMetrics = {
    left: 0,
    top: 0,
    cell: 56,
    size: 448,
    sidebarX: 0,
    sidebarWidth: 0,
    showSidebar: false,
  };
  private side: SidebarFrame = {
    show: false,
    x: 0,
    y: 0,
    w: 0,
    h: 0,
    evalTop: 0,
    movesTop: 0,
    movesH: 0,
    trayWTop: 0,
    trayBTop: 0,
    trayH: 44,
    infoTop: 0,
    infoH: 64,
  };
  private cursor = 52;
  private cursorVisible = false;
  private flipped = false;
  private piecePop = 1;

  private aiTimer: Phaser.Time.TimerEvent | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;
  private toastTimer: Phaser.Time.TimerEvent | null = null;
  private hintTimer: Phaser.Time.TimerEvent | null = null;
  private pendingResult: ChessResult | null = null;

  constructor(shell: GameShell, hooks: ChessSceneHooks) {
    super("chess");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new ChessSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.handleResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.desk = this.add
      .tileSprite(
        0,
        0,
        this.scale.width,
        this.scale.height,
        patternTexture(this, "chess-desk", BACKGROUND, DESK_SHADE, DITHER.check50, 2),
      )
      .setOrigin(0)
      .setDepth(-1);
    this.boardFrame = this.add.graphics().setDepth(0);
    this.boardG = this.add.graphics().setDepth(1);
    this.highlight = this.add.graphics().setDepth(2);
    this.pieceG = this.add.graphics().setDepth(3);
    this.cursorG = this.add.graphics().setDepth(4);
    this.sideG = this.add.graphics().setDepth(1);
    this.buildSquares();
    this.buildCoordinates();
    this.buildSidebar();

    this.toastText = this.add
      .text(0, 0, "", {
        ...pixelTextStyle(12, hex(VGA.white), { bold: true }),
        backgroundColor: hex(VGA.black),
        padding: { left: 12, right: 12, top: 6, bottom: 6 },
        align: "center",
      })
      .setOrigin(0.5)
      .setDepth(20)
      .setVisible(false);

    this.syncOrientation();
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
    this.maybeAi();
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
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.cancelTimers();
    this.tweens.killAll();
    this.piecePop = 1;
    this.shell.hideDialog("result");
    this.session.restart();
    this.syncOrientation();
    this.cursorVisible = false;
    this.updateHud();
    this.refresh();
  }

  /** Pause menu: wipe progress and start the campaign over. */
  newGame(): void {
    if (this.session.onlineMode) return;
    this.cancelTimers();
    this.tweens.killAll();
    this.piecePop = 1;
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.session.newGame();
    this.syncOrientation();
    this.cursorVisible = false;
    this.updateHud();
    this.refresh();
  }

  nextLevel(): void {
    this.cancelTimers();
    this.tweens.killAll();
    this.piecePop = 1;
    this.shell.hideDialog("result");
    this.session.next();
    this.syncOrientation();
    this.cursorVisible = false;
    this.updateHud();
    this.refresh();
  }

  previousLevel(): void {
    this.cancelTimers();
    this.tweens.killAll();
    this.piecePop = 1;
    this.shell.hideDialog("result");
    this.session.previousLevel();
    this.syncOrientation();
    this.cursorVisible = false;
    this.updateHud();
    this.refresh();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.cancelTimers();
    this.tweens.killAll();
    this.piecePop = 1;
    this.shell.hideDialog("result");
    this.session.cheatJump(Math.max(1, Math.floor(index)));
    this.syncOrientation();
    this.cursorVisible = false;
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

  cycleMode(): void {
    this.cancelTimers();
    this.tweens.killAll();
    this.piecePop = 1;
    this.shell.hideDialog("result");
    this.session.cycleMode();
    this.syncOrientation();
    this.updateHud();
    this.refresh();
  }

  cycleElo(): void {
    this.session.cycleElo();
    this.updateHud();
  }

  cycleNext(): void {
    if (this.session.mode !== "campaign") {
      this.restartLevel();
      return;
    }
    if (this.session.levelIndex < this.session.unlocked) this.nextLevel();
    else this.restartLevel();
  }

  undoCheat(): void {
    this.cancelAi();
    this.shell.hideDialog("result");
    if (this.session.undo()) {
      this.updateHud();
      this.refresh();
    }
  }

  cheatSkip(): void {
    this.cancelAi();
    if (this.session.cheatSkip()) {
      this.updateHud();
      this.refresh();
    }
  }

  flipBoard(): void {
    this.flipped = !this.flipped;
    this.layout();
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

  toggleFreeze(): boolean {
    const frozen = this.session.toggleFreeze();
    if (frozen) this.cancelAi();
    this.refresh();
    return frozen;
  }

  armCheat(kind: "remove" | "promote"): void {
    this.session.armCheat(kind);
    this.refresh();
  }

  get freezeEnabled(): boolean {
    return this.session.cheats.freeze;
  }

  get modeLabel(): string {
    return this.session.modeLabel;
  }

  get aiLabel(): string {
    return this.session.aiLabel;
  }

  get pendingCheat(): string | null {
    return this.session.pendingCheat;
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
    const code = event.code;

    if (code === "KeyH") {
      event.preventDefault();
      this.toggleHelp();
      return;
    }
    if (code === "KeyC") {
      event.preventDefault();
      this.toggleCheats();
      return;
    }
    if (code === "KeyI") {
      event.preventDefault();
      this.requestHint();
      return;
    }
    if (code === "KeyU") {
      event.preventDefault();
      this.undoCheat();
      return;
    }
    if (code === "KeyR") {
      event.preventDefault();
      this.restartLevel();
      return;
    }
    if (code === "KeyN") {
      event.preventDefault();
      this.cycleNext();
      return;
    }
    if (code === "KeyB") {
      event.preventDefault();
      this.previousLevel();
      return;
    }
    if (code === "KeyF") {
      event.preventDefault();
      this.flipBoard();
      return;
    }

    if (this.isFrozen()) return;
    if (target instanceof HTMLElement && target.closest("button")) {
      if (event.code !== "ArrowUp" && event.code !== "ArrowDown" && event.code !== "ArrowLeft" && event.code !== "ArrowRight") {
        return;
      }
    }

    if (code === "ArrowUp" || code === "ArrowDown" || code === "ArrowLeft" || code === "ArrowRight") {
      event.preventDefault();
      this.moveCursor(
        code === "ArrowUp" ? "up" : code === "ArrowDown" ? "down" : code === "ArrowLeft" ? "left" : "right",
      );
      return;
    }
    if (code === "Enter" || code === "Space") {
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
    if (this.shell.consumePress(0, "flip")) this.flipBoard();
  }

  private drainPad(): void {
    for (const control of ["up", "down", "left", "right", "select", "hint", "undo", "flip"]) {
      this.shell.consumePress(0, control);
    }
  }

  private moveCursor(direction: Direction): void {
    let display = this.flipped ? 63 - this.cursor : this.cursor;
    let row = display >> 3;
    let col = display & 7;
    if (direction === "up") row = Math.max(0, row - 1);
    else if (direction === "down") row = Math.min(7, row + 1);
    else if (direction === "left") col = Math.max(0, col - 1);
    else col = Math.min(7, col + 1);
    display = row * 8 + col;
    this.cursor = this.flipped ? 63 - display : display;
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
  }

  private animateMove(): void {
    this.piecePop = 1.25;
    this.tweens.add({
      targets: this,
      piecePop: 1,
      duration: 180,
      ease: (t: number) => Math.floor(t * 4) / 4,
      onUpdate: () => this.drawPieces(),
      onComplete: () => {
        this.piecePop = 1;
        this.drawPieces();
      },
    });
  }

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen();
  }

  /* -------------------------------- turn flow ------------------------------- */

  private maybeAi(): void {
    if (this.isFrozen() || this.session.cheats.freeze) {
      this.cancelAi();
      return;
    }
    if (this.aiTimer || !this.session.needsAi) return;
    this.updateHud();
    this.aiTimer = this.time.delayedCall(AI_DELAY_MS, () => {
      this.aiTimer = null;
      if (this.isFrozen() || this.session.cheats.freeze || !this.session.needsAi) return;
      const move = this.session.chooseAiMove();
      if (move) {
        this.session.applyMove(move.f, move.t, true);
        this.updateHud();
        this.refresh();
        this.animateMove();
      }
    });
  }

  private cancelAi(): void {
    this.aiTimer?.remove(false);
    this.aiTimer = null;
  }

  private cancelTimers(): void {
    this.cancelAi();
    this.resultTimer?.remove(false);
    this.resultTimer = null;
    this.toastTimer?.remove(false);
    this.toastTimer = null;
    this.hintTimer?.remove(false);
    this.hintTimer = null;
  }

  /* --------------------------------- board ---------------------------------- */

  private buildSquares(): void {
    for (let index = 0; index < 64; index += 1) {
      // Invisible hit area; every square pixel is drawn by the board graphics.
      const square = this.add
        .rectangle(0, 0, 10, 10, VGA.black, 0)
        .setDepth(5)
        .setInteractive({ useHandCursor: true });
      square.on("pointerdown", () => this.onSquare(index));
      this.squares.push(square);
    }
  }

  private buildCoordinates(): void {
    for (let index = 0; index < 8; index += 1) {
      this.rankTexts.push(
        this.add
          .text(0, 0, "", pixelTextStyle(12, hex(MIX.silverLight)))
          .setOrigin(0.5)
          .setDepth(1),
      );
      this.fileTexts.push(
        this.add
          .text(0, 0, "", pixelTextStyle(12, hex(MIX.silverLight)))
          .setOrigin(0.5)
          .setDepth(1),
      );
    }
  }

  private buildSidebar(): void {
    this.sideTitle = this.add
      .text(0, 0, "CHESS", pixelTextStyle(12, hex(VGA.white), { bold: true }))
      .setDepth(2);
    this.evalCaption = this.add
      .text(0, 0, "EVAL", pixelTextStyle(12, hex(VGA.navy), { bold: true }))
      .setDepth(2);
    this.evalText = this.add
      .text(0, 0, "", pixelTextStyle(16, hex(VGA.navy), { family: "display", bold: true }))
      .setOrigin(1, 0)
      .setDepth(2);
    this.movesCaption = this.add
      .text(0, 0, "MOVES", pixelTextStyle(12, hex(MIX.inkMuted), { bold: true }))
      .setDepth(2);
    this.trayWText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(MIX.inkMuted), { bold: true }))
      .setDepth(2);
    this.trayBText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(MIX.inkMuted), { bold: true }))
      .setDepth(2);
    this.movesText = this.add
      .text(0, 0, "", { ...pixelTextStyle(12, hex(INK)), lineSpacing: 2 })
      .setDepth(2);
    this.infoText = this.add
      .text(0, 0, "", { ...pixelTextStyle(12, hex(INK)), lineSpacing: 2 })
      .setDepth(2);
  }

  private displayIndex(index: number): number {
    return this.flipped ? 63 - index : index;
  }

  private cellCenter(index: number): { x: number; y: number } {
    const { left, top, cell } = this.metrics;
    const display = this.displayIndex(index);
    return {
      x: left + ((display & 7) + 0.5) * cell,
      y: top + ((display >> 3) + 0.5) * cell,
    };
  }

  private syncOrientation(): void {
    const player: Color = this.session.mode === "campaign" ? this.session.level.player : "w";
    this.flipped = player === "b";
    this.cursor = this.flipped ? 11 : 52;
  }

  private layout(): void {
    const width = this.scale.width;
    const height = this.scale.height;
    const showSidebar = width >= 900;
    const sidebarWidth = showSidebar ? Math.floor(Math.min(240, width * 0.24)) : 0;
    const boardArea = width - sidebarWidth;
    const raw = Math.max(160, Math.min(boardArea - 64, height - 64, 640));
    const cell = Math.max(16, Math.floor(raw / 8));
    const size = cell * 8;
    const left = Math.floor(boardArea / 2 - size / 2);
    const top = Math.floor((height - size) / 2);
    this.metrics = {
      left,
      top,
      cell,
      size,
      sidebarX: boardArea + 16,
      sidebarWidth: sidebarWidth - 32,
      showSidebar,
    };

    this.desk?.setSize(width, height);

    const frame = this.boardFrame;
    if (frame) {
      frame.clear();
      hardShadow(frame, left - 14, top - 14, size + 28, size + 28, 3);
      bevelRect(frame, left - 14, top - 14, size + 28, size + 28, {
        fill: CHROME,
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
      bevelRect(frame, left - 10, top - 10, size + 20, size + 20, {
        raised: false,
        fill: INK,
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
    }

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

    for (let dr = 0; dr < 8; dr += 1) {
      const rank = this.rankTexts[dr];
      rank?.setText(String(this.flipped ? dr + 1 : 8 - dr));
      rank?.setPosition(left - 20, top + Math.floor((dr + 0.5) * cell));
    }
    for (let dc = 0; dc < 8; dc += 1) {
      const file = this.fileTexts[dc];
      file?.setText(FILES[this.flipped ? 7 - dc : dc] ?? "");
      file?.setPosition(left + Math.floor((dc + 0.5) * cell), top + size + 18);
    }

    this.toastText?.setPosition(Math.floor(width / 2), height - 20);

    const side = this.side;
    side.show = showSidebar;
    side.x = this.metrics.sidebarX;
    side.y = top;
    side.w = this.metrics.sidebarWidth;
    side.h = size;
    side.evalTop = side.y + 20;
    side.infoH = 64;
    side.infoTop = side.y + side.h - side.infoH;
    side.trayH = 44;
    side.trayBTop = side.infoTop - 6 - side.trayH;
    side.trayWTop = side.trayBTop - 6 - side.trayH;
    side.movesTop = side.evalTop + 58;
    side.movesH = Math.max(0, side.trayWTop - 6 - side.movesTop);

    const visible = showSidebar;
    const movesVisible = visible && side.movesH >= 40;
    this.sideTitle?.setPosition(side.x + 20, side.y - 4).setVisible(visible);
    this.evalCaption?.setPosition(side.x + 8, side.evalTop + 5).setVisible(visible);
    this.evalText?.setPosition(side.x + side.w - 6, side.evalTop + 4).setVisible(visible);
    this.movesCaption?.setPosition(side.x + 6, side.movesTop + 4).setVisible(movesVisible);
    this.trayWText?.setPosition(side.x + 6, side.trayWTop + 3).setVisible(visible);
    this.trayBText?.setPosition(side.x + 6, side.trayBTop + 3).setVisible(visible);
    this.movesText
      ?.setPosition(side.x + 6, side.movesTop + 22)
      .setWordWrapWidth(Math.max(40, side.w - 12))
      .setVisible(movesVisible);
    this.infoText
      ?.setPosition(side.x + 6, side.infoTop + 6)
      .setWordWrapWidth(Math.max(40, side.w - 12))
      .setVisible(visible);

    this.refresh();
  }

  private refresh(): void {
    this.drawBoard();
    this.drawHighlights();
    this.drawPieces();
    this.drawCursor();
    this.drawSidebar();

    const session = this.session;
    this.movesText?.setText(this.moveListText());
    this.infoText?.setText(this.infoTextValue());
    this.evalText?.setText(session.evalLabel());
    this.trayWText?.setText(`W TOOK ${session.state.capW.length}`);
    this.trayBText?.setText(`B TOOK ${session.state.capB.length}`);
  }

  /* ------------------------------- drawing ---------------------------------- */

  private drawBoard(): void {
    const g = this.boardG;
    if (!g) return;
    g.clear();
    const { left, top, cell } = this.metrics;
    for (let index = 0; index < 64; index += 1) {
      const display = this.displayIndex(index);
      const x = left + (display & 7) * cell;
      const y = top + (display >> 3) * cell;
      const light = (((index >> 3) + (index & 7)) & 1) === 0;
      pixelRect(g, x, y, cell, cell, light ? SQUARE_LIGHT : SQUARE_DARK);
      pixelRect(g, x, y, cell, 1, SQUARE_SEAM);
      pixelRect(g, x, y, 1, cell, SQUARE_SEAM);
    }
  }

  private drawHighlights(): void {
    const g = this.highlight;
    if (!g) return;
    g.clear();

    const session = this.session;
    const state = session.state;

    if (state.last) {
      this.squareBorder(g, state.last.f, LAST_MOVE, 2, 1);
      this.squareBorder(g, state.last.t, LAST_MOVE, 2, 1);
      this.cornerTicks(g, state.last.t, VGA.white, 2);
    }
    if (inCheck(state.b, state.turn)) {
      this.squareBorder(g, kingSquare(state.b, state.turn), CHECK, 3, 1);
      this.cornerTicks(g, kingSquare(state.b, state.turn), CHECK, 3);
    }
    if (session.selected >= 0) {
      this.squareBorder(g, session.selected, SELECTED, 3, 2);
    }

    if (session.humanTurn && session.selected >= 0) {
      for (const move of session.legalNow()) {
        if (move.f !== session.selected) continue;
        if (state.b[move.t] || move.flag === "ep") this.captureRing(g, move.t);
        else this.legalDot(g, move.t);
      }
    }

    if (session.pendingCheat) {
      for (let index = 0; index < 64; index += 1) {
        const piece = state.b[index];
        if (!piece) continue;
        const enemy = pieceColor(piece) !== state.turn && pieceType(piece) !== "k";
        const pawn = pieceColor(piece) === state.turn && pieceType(piece) === "p";
        if ((session.pendingCheat === "remove" && enemy) || (session.pendingCheat === "promote" && pawn)) {
          this.captureRing(g, index, CHEAT);
        }
      }
    }

    if (session.hint) {
      this.squareBorder(g, session.hint.f, HINT, 3, 2);
      this.squareBorder(g, session.hint.t, HINT, 3, 2);
      this.cornerTicks(g, session.hint.t, HINT, 2);
    }
  }

  private squareOrigin(index: number): { x: number; y: number } {
    const { left, top, cell } = this.metrics;
    const display = this.displayIndex(index);
    return { x: left + (display & 7) * cell, y: top + (display >> 3) * cell };
  }

  private squareBorder(
    g: Phaser.GameObjects.Graphics,
    index: number,
    color: number,
    thickness: number,
    inset: number,
  ): void {
    const { cell } = this.metrics;
    const { x, y } = this.squareOrigin(index);
    const px = x + inset;
    const py = y + inset;
    const span = cell - inset * 2;
    const t = Math.min(thickness, span);
    pixelRect(g, px, py, span, t, color);
    pixelRect(g, px, py + span - t, span, t, color);
    pixelRect(g, px, py, t, span, color);
    pixelRect(g, px + span - t, py, t, span, color);
  }

  private cornerTicks(
    g: Phaser.GameObjects.Graphics,
    index: number,
    color: number,
    thickness: number,
  ): void {
    const { cell } = this.metrics;
    const { x, y } = this.squareOrigin(index);
    const len = Math.max(5, Math.floor(cell * 0.22));
    const t = thickness;
    for (const [cx, cy, dx, dy] of [
      [x + 3, y + 3, 1, 1],
      [x + cell - 4, y + 3, -1, 1],
      [x + 3, y + cell - 4, 1, -1],
      [x + cell - 4, y + cell - 4, -1, -1],
    ] as const) {
      pixelRect(g, dx > 0 ? cx : cx - len + 1, cy, len, t, color);
      pixelRect(g, cx, dy > 0 ? cy : cy - len + 1, t, len, color);
    }
  }

  private legalDot(g: Phaser.GameObjects.Graphics, index: number): void {
    const center = this.cellCenter(index);
    const radius = Math.max(3, Math.floor(this.metrics.cell * 0.1));
    pixelEllipse(g, center.x, center.y, radius, radius, LEGAL_DOT);
    pixelRect(g, center.x - 1, center.y - radius, 2, 2, VGA.white);
  }

  private captureRing(g: Phaser.GameObjects.Graphics, index: number, color = CHECK): void {
    const center = this.cellCenter(index);
    const radius = Math.max(5, Math.floor(this.metrics.cell * 0.42));
    pixelEllipseOutline(g, center.x, center.y, radius, radius, color, 3);
  }

  private drawPieces(): void {
    const g = this.pieceG;
    if (!g) return;
    g.clear();
    const state = this.session.state;
    const base = pieceScale(this.metrics.cell);
    const destination = state.last?.t ?? -1;
    for (let index = 0; index < 64; index += 1) {
      const piece = state.b[index];
      if (!piece) continue;
      const center = this.cellCenter(index);
      const white = pieceColor(piece) === "w";
      const scale =
        index === destination ? Math.max(1, Math.round(base * this.piecePop)) : base;
      stampSprite(
        g,
        PIECE_ROWS[pieceType(piece)],
        white ? WHITE_PIECE : BLACK_PIECE,
        center.x,
        center.y,
        scale,
      );
    }
  }

  private drawCursor(): void {
    const g = this.cursorG;
    if (!g) return;
    g.clear();
    if (!this.cursorVisible || this.isFrozen()) return;
    const { cell } = this.metrics;
    const { x, y } = this.squareOrigin(this.cursor);
    const t = 3;
    const len = Math.max(6, Math.floor(cell * 0.28));
    for (const [bx, by, bw, bh] of [
      [x, y, len, t],
      [x, y, t, len],
      [x + cell - len, y, len, t],
      [x + cell - t, y, t, len],
      [x, y + cell - t, len, t],
      [x, y + cell - len, t, len],
      [x + cell - len, y + cell - t, len, t],
      [x + cell - t, y + cell - len, t, len],
    ] as const) {
      pixelRect(g, bx, by, bw, bh, SELECTED);
    }
  }

  /* -------------------------------- sidebar --------------------------------- */

  private drawSidebar(): void {
    const g = this.sideG;
    if (!g) return;
    g.clear();
    const s = this.side;
    if (!s.show) return;

    hardShadow(g, s.x - 8, s.y - 8, s.w + 16, s.h + 16, 2);
    bevelRect(g, s.x - 8, s.y - 8, s.w + 16, s.h + 16, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });

    // Navy title strip with a stamped king icon.
    pixelRect(g, s.x - 6, s.y - 6, s.w + 12, 20, VGA.navy);
    pixelRect(g, s.x - 6, s.y + 12, s.w + 12, 2, MIX.deepNavy);
    stampSprite(g, PIECE_ROWS.k, WHITE_PIECE, s.x + 4, s.y + 4, 1);

    // Evaluation well: label chip, value text and a segmented bar.
    wellRect(g, s.x, s.evalTop, s.w, 52, PAPER);
    pixelRect(g, s.x + 4, s.evalTop + 4, Math.min(56, s.w - 8), 15, MIX.silverLight);
    pixelRect(g, s.x + 4, s.evalTop + 19, Math.min(56, s.w - 8), 1, CHROME_DARK);
    this.drawEvalBar(g, s.x + 6, s.evalTop + 34, s.w - 12, 10);

    // Captured-piece wells.
    this.drawTray(g, s.trayWTop, this.session.state.capW, false);
    this.drawTray(g, s.trayBTop, this.session.state.capB, true);

    // Move list and position readout wells.
    if (s.movesH >= 40) {
      wellRect(g, s.x, s.movesTop, s.w, s.movesH, PAPER);
      pixelRect(g, s.x + 4, s.movesTop + 18, s.w - 8, 1, CHROME_DARK);
    }
    wellRect(g, s.x, s.infoTop, s.w, s.infoH, PAPER);
  }

  private drawEvalBar(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number): void {
    if (w < 24) return;
    bevelRect(g, x, y, w, h, {
      raised: false,
      fill: MIX.silverLight,
      light: PAPER,
      dark: CHROME_DARK,
      thickness: 1,
    });
    const inner = w - 4;
    const segments = 20;
    const gap = 1;
    const segW = Math.max(1, Math.floor((inner - (segments - 1) * gap) / segments));
    const total = segments * segW + (segments - 1) * gap;
    const startX = x + 2 + Math.floor((inner - total) / 2);
    const mid = segments / 2;
    const value = Math.max(-10, Math.min(10, this.session.state.eval / 100));
    const units = Math.abs(value);
    for (let i = 0; i < segments; i += 1) {
      const offset = i - mid + 0.5;
      const filled = value >= 0 ? offset > 0 && offset <= units : offset < 0 && -offset <= units;
      pixelRect(
        g,
        startX + i * (segW + gap),
        y + 2,
        segW,
        h - 4,
        filled ? (value >= 0 ? VGA.navy : VGA.maroon) : PAPER,
      );
    }
    pixelRect(g, x + Math.floor(w / 2) - 1, y - 1, 2, h + 2, SELECTED);
  }

  private drawTray(
    g: Phaser.GameObjects.Graphics,
    top: number,
    pieces: readonly Piece[],
    whiteArt: boolean,
  ): void {
    const s = this.side;
    wellRect(g, s.x, top, s.w, s.trayH, PAPER);
    const pitch = 14;
    const perRow = Math.max(1, Math.floor((s.w - 12) / pitch));
    const rows = 2;
    const max = perRow * rows;
    pieces.forEach((piece, i) => {
      if (i >= max) return;
      const col = i % perRow;
      const row = Math.floor(i / perRow);
      stampSprite(
        g,
        PIECE_ROWS[pieceType(piece)],
        whiteArt ? WHITE_PIECE : BLACK_PIECE,
        s.x + 10 + col * pitch,
        top + 23 + row * 12,
        1,
      );
    });
    if (pieces.length > max) {
      pixelRect(g, s.x + s.w - 12, top + 34, 4, 4, MIX.inkMuted);
    }
  }

  /* --------------------------------- text ----------------------------------- */

  private moveListText(): string {
    const moves = this.session.state.moves;
    if (!moves.length) return "No moves yet";
    const start = Math.max(0, (Math.floor((moves.length - 18) / 2) * 2) | 0);
    const lines: string[] = [];
    if (start > 0) lines.push("\u2026");
    for (let index = start; index < moves.length; index += 2) {
      const number = index / 2 + 1;
      const whiteMove = moves[index];
      const blackMove = moves[index + 1];
      const white = whiteMove ? `${whiteMove.san}${CLASS_LABELS[whiteMove.cls].symbol}` : "";
      const black = blackMove ? `${blackMove.san}${CLASS_LABELS[blackMove.cls].symbol}` : "";
      lines.push(`${number}. ${white}${black ? ` ${black}` : ""}`);
    }
    return lines.join("\n");
  }

  private infoTextValue(): string {
    const session = this.session;
    const lines = [
      `Lv ${session.levelIndex} \u00b7 ${session.materialLabel()} material`,
      `Captured ${session.capturedLabel()}`,
      `Last ${session.lastMoveLabel()}`,
      session.cheats.freeze ? `Bot ${session.aiLabel} (frozen)` : `Bot ${session.aiLabel}`,
    ];
    return lines.join("\n");
  }

  /* ---------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip(
      "turn",
      session.onlineMode ? (session.humanTurn ? "YOU" : "THEM") : session.turnLabel,
    );
    this.shell.setChip("status", session.statusText());
    this.shell.setChip("level", session.levelLabel);
    this.shell.setChip("objective", session.objectiveLabel);
    this.shell.setChip("eval", session.evalLabel());
    this.shell.setChip("last", session.lastMoveLabel());
    this.shell.setChip("best", session.bestLabel);
    this.shell.setChip("mode", session.modeLabel);
    this.shell.setActiveSeat((session.onlineMode ? session.onlineSeat : 0) as 0 | 1 | 2 | 3);
  }

  private handleResult(result: ChessResult): void {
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

  private showResult(result: ChessResult): void {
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
        result.objectiveMet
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
    text.setText(message).setVisible(true).setAlpha(1);
    this.toastTimer = this.time.delayedCall(1800, () => {
      this.toastTimer = null;
      text.setVisible(false);
    });
  }
}

/*
 * Phaser view for Solitaire (Klondike race). Rules, deals and campaign state
 * live in logic.ts/levels.ts/session.ts; this file draws the table as a retro
 * OS window - beveled chrome, a dithered felt well, stamped card sprites - and
 * turns pointer, keyboard and touch-pad input into session actions.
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
  integerScale,
  patternTexture,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import type { GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import {
  type Board,
  type Card,
  MAX_PASSES,
  canFoundation,
  canTableau,
  foundTotal,
  isRed,
  rankLabel,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { SolitaireSession, levelLabel, type SolitaireResult } from "./session";

const C = cartridge("solitaire");

/* Table and chrome. */
const DESK = VGA.teal;
const DESK_SHADE = MIX.deepTeal;
const FELT = C.field;
const FELT_DEEP = C.fieldDeep;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const INK = VGA.black;
const PAPER = VGA.white;
const NAVY = VGA.navy;
const TITLE_INK = VGA.white;
const MUTED_INK = MIX.inkMuted;

/* Card art. Rank and index ink is maroon (10.9:1 on paper) while the big pip
 * and court crest keep the bright VGA red. */
const FACE_EDGE = VGA.gray;
const FACE_LINE = MIX.silverLight;
const RED_SUIT = VGA.maroon;
const RED_BRIGHT = VGA.red;
const RED_DEEP = MIX.deepMaroon;
const BLACK_SUIT = VGA.black;
const BACK = NAVY;
const BACK_LIGHT = VGA.blue;
const BACK_DEEP = MIX.deepNavy;
const CARD_SHADOW = MIX.night;

/* Interaction states. */
const SELECTED = C.accent;
const HINT = C.rival;
const VALID = VGA.lime;
const CURSOR = VGA.white;

/* Suit pips, 7px grids stamped at card scale. `r` and `k` are recoloured. */
const PIP_ROWS: Record<Card["s"], readonly string[]> = {
  0: ["...k...", "..kkk..", ".kkkkk.", "kkkkkkk", ".kkkkk.", "...k...", "...k..."],
  1: [".rr.rr.", "rrrrrrr", "rrrrrrr", ".rrrrr.", "..rrr..", "...r..."],
  2: ["...r...", "..rrr..", ".rrrrr.", "rrrrrrr", ".rrrrr.", "..rrr..", "...r..."],
  3: ["..kkk..", ".kkkkk.", "..kkk..", "kkk.kkk", "kkkkkkk", ".kkkkk.", "...k..."],
};

/* Court crests, 9x7 grids. `o` outline, `y` fill, `r` jewel. */
const JACK_ROWS = [
  "....o....",
  "...oo....",
  "..oooo...",
  ".oyyyyyo.",
  ".oyyryyo.",
  ".oyyyyyo.",
  "ooooooooo",
];
const QUEEN_ROWS = [
  "..o...o..",
  "..oo.oo..",
  ".oyo.oyo.",
  ".oyyoyyo.",
  ".oyyryyo.",
  ".oyyyyyo.",
  "ooooooooo",
];
const KING_ROWS = [
  ".o.....o.",
  ".oo...oo.",
  ".oyo.oyo.",
  ".oyyoyyo.",
  ".oyyryyo.",
  ".oyyyyyo.",
  "ooooooooo",
];

/* 3x5 pixel glyphs for the card corner rank and stock count: stamped as runs
 * so they stay crisp at every board scale, unlike a scaled font texture. */
const GLYPHS: Record<string, readonly string[]> = {
  "0": ["###", "#.#", "#.#", "#.#", "###"],
  "1": [".#.", "##.", ".#.", ".#.", "###"],
  "2": ["##.", "..#", ".#.", "#..", "###"],
  "3": ["##.", "..#", ".#.", "..#", "##."],
  "4": ["#.#", "#.#", "###", "..#", "..#"],
  "5": ["###", "#..", "##.", "..#", "##."],
  "6": [".##", "#..", "###", "#.#", "###"],
  "7": ["###", "..#", ".#.", ".#.", ".#."],
  "8": ["###", "#.#", "###", "#.#", "###"],
  "9": ["###", "#.#", "###", "..#", "##."],
  A: [".#.", "#.#", "###", "#.#", "#.#"],
  J: ["..#", "..#", "..#", "#.#", ".#."],
  Q: ["###", "#.#", "#.#", "###", "..#"],
  K: ["#.#", "##.", "#..", "##.", "#.#"],
};

/* Logical board geometry, ported from the legacy DOM layout. */
const CW = 64;
const CH = 90;
const PITCH = 72;
const PAD = 12;
const BOARD_W = 520;
const TOP_Y = PAD;
const WASTE_X = PAD + PITCH;
const FOUND_X = PAD + 3 * PITCH;
const COL_Y = PAD + CH + 20;
const UP_OFF = 26;
const DOWN_OFF = 12;
const STACK_BUDGET = 330;

const TITLE_H = 18;

interface CardFlags {
  selected?: boolean;
  hint?: boolean;
  valid?: boolean;
}

interface SlotOptions {
  valid?: boolean;
  hint?: boolean;
  icon?: "recycle" | "empty";
}

export interface SolitaireSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class SolitaireScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: SolitaireSceneHooks;
  private readonly session: SolitaireSession;

  private desk: Phaser.GameObjects.TileSprite | null = null;
  private felt: Phaser.GameObjects.TileSprite | null = null;
  private oppFelt: Phaser.GameObjects.TileSprite | null = null;
  private bg: Phaser.GameObjects.Graphics | null = null;
  private oppBg: Phaser.GameObjects.Graphics | null = null;
  private mainLayer: Phaser.GameObjects.Container | null = null;
  private oppLayer: Phaser.GameObjects.Container | null = null;

  private boardTitle: Phaser.GameObjects.Text | null = null;
  private boardLevel: Phaser.GameObjects.Text | null = null;
  private turnText: Phaser.GameObjects.Text | null = null;
  private oppLabel: Phaser.GameObjects.Text | null = null;
  private statusText: Phaser.GameObjects.Text | null = null;
  private foundCaption: Phaser.GameObjects.Text | null = null;
  private foundValue: Phaser.GameObjects.Text | null = null;
  private movesCaption: Phaser.GameObjects.Text | null = null;
  private movesValue: Phaser.GameObjects.Text | null = null;
  private timeCaption: Phaser.GameObjects.Text | null = null;
  private timeValue: Phaser.GameObjects.Text | null = null;

  private msgWidth = 160;
  private clockStart = 0;
  private clockShown = -1;

  private lastTap: { key: string; time: number } | null = null;
  private flashMessage = "";
  private flashTimer: Phaser.Time.TimerEvent | null = null;
  private hintTimer: Phaser.Time.TimerEvent | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, hooks: SolitaireSceneHooks) {
    super("solitaire");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new SolitaireSession({
      onHud: () => this.refresh(),
      onResult: (result) => this.handleResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(DESK);

    // Teal desktop dither behind the felt window.
    this.desk = this.add
      .tileSprite(
        0,
        0,
        this.scale.width,
        this.scale.height,
        patternTexture(this, "solitaire-desk", DESK, DESK_SHADE, DITHER.check50, 2),
      )
      .setOrigin(0)
      .setDepth(-4);
    this.felt = this.add
      .tileSprite(0, 0, 16, 16, patternTexture(this, "solitaire-felt", FELT, FELT_DEEP, DITHER.check50, 2))
      .setOrigin(0)
      .setDepth(1);
    this.oppFelt = this.add
      .tileSprite(0, 0, 16, 16, patternTexture(this, "solitaire-felt", FELT, FELT_DEEP, DITHER.check50, 2))
      .setOrigin(0)
      .setDepth(7)
      .setVisible(false);

    this.bg = this.add.graphics().setDepth(0);
    this.oppBg = this.add.graphics().setDepth(6);
    this.oppLayer = this.add.container(0, 0).setDepth(8);
    this.mainLayer = this.add.container(0, 0).setDepth(5);

    this.boardTitle = this.add
      .text(0, 0, "KLONDIKE", pixelTextStyle(12, hex(TITLE_INK), { bold: true }))
      .setDepth(6);
    this.boardLevel = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(VGA.yellow), { bold: true }))
      .setOrigin(1, 0)
      .setDepth(6);
    this.turnText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(HINT), { bold: true }))
      .setOrigin(0.5, 0)
      .setDepth(6);
    this.oppLabel = this.add
      .text(0, 0, "BOT", pixelTextStyle(12, hex(TITLE_INK), { bold: true }))
      .setDepth(9)
      .setVisible(false);

    this.statusText = this.add.text(0, 0, "", pixelTextStyle(12, hex(INK))).setDepth(6);
    const captionStyle = pixelTextStyle(12, hex(MUTED_INK), { bold: true });
    const valueStyle = pixelTextStyle(16, hex(NAVY), { family: "display" });
    this.foundCaption = this.add.text(0, 0, "FOUND", captionStyle).setDepth(6);
    this.foundValue = this.add.text(0, 0, "0/52", valueStyle).setDepth(6);
    this.movesCaption = this.add.text(0, 0, "MOVES", captionStyle).setDepth(6);
    this.movesValue = this.add.text(0, 0, "0", valueStyle).setDepth(6);
    this.timeCaption = this.add.text(0, 0, "TIME", captionStyle).setDepth(6);
    this.timeValue = this.add.text(0, 0, "00:00", valueStyle).setDepth(6);

    this.input.mouse?.disableContextMenu();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.flashTimer?.remove(false);
      this.hintTimer?.remove(false);
      this.resultTimer?.remove(false);
      this.input.keyboard?.removeAllListeners();
    });

    this.resetClock();
    this.refresh();
  }

  update(time?: number): void {
    this.session.pause(this.shell.isPaused() || this.shell.isDialogOpen());
    this.session.tick();
    this.pollPad();
    if (typeof time === "number") this.tickClock(time);
  }

  /* ------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    this.session.pause(paused);
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.resultTimer?.remove(false);
    this.resultTimer = null;
    this.cancelBanners();
    this.session.restart();
    this.lastTap = null;
    this.resetClock();
    this.refresh();
  }

  /** Pause menu: wipe progress and start the campaign over at level 1. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.resultTimer?.remove(false);
    this.resultTimer = null;
    this.cancelBanners();
    this.session.newGame();
    this.lastTap = null;
    this.resetClock();
    this.refresh();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.resultTimer?.remove(false);
    this.resultTimer = null;
    this.cancelBanners();
    this.session.next();
    this.lastTap = null;
    this.resetClock();
    this.refresh();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.shell.hideDialog("result");
    this.resultTimer?.remove(false);
    this.resultTimer = null;
    this.cancelBanners();
    this.session.cheatGoTo(Math.max(1, Math.floor(Number(index) || 1)));
    this.lastTap = null;
    this.resetClock();
    this.refresh();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    return {
      level: session.levelIndex,
      min: 1,
      max: CAMPAIGN_LEVELS + 9999,
      hint: `Levels 1-${CAMPAIGN_LEVELS} campaign deals, 101+ endless. Jumps are practice runs.`,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
  }

  private cancelBanners(): void {
    this.hintTimer?.remove(false);
    this.hintTimer = null;
    this.flashTimer?.remove(false);
    this.flashTimer = null;
    this.flashMessage = "";
    this.session.hint = null;
  }

  hint(): void {
    if (this.frozen()) return;
    const hint = this.session.hintMove();
    if (!hint) {
      this.flash("No hint available right now.");
      return;
    }
    this.refresh();
    this.hintTimer?.remove(false);
    this.hintTimer = this.time.delayedCall(2600, () => {
      this.hintTimer = null;
      this.session.hint = null;
      this.refresh();
    });
  }

  undoCheat(): void {
    if (this.session.undo()) this.flash("Undid your last move.");
    else this.flash("Nothing to undo.");
  }

  collectCheat(): void {
    if (this.frozen()) return;
    if (this.session.match.turn !== 0) {
      this.flash("Auto-collect only works on your turn.");
      return;
    }
    this.session.collectFoundations();
  }

  revealCheat(): void {
    this.session.revealAll();
  }

  resetPassesCheat(): void {
    this.session.resetPasses();
  }

  wildCheat(): void {
    this.session.armWild();
  }

  get canUndo(): boolean {
    return this.session.canUndo;
  }

  /* -------------------------------- lifecycle ------------------------------- */

  private frozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.session.over;
  }

  private refresh(): void {
    this.updateHud();
    this.renderAll();
  }

  private updateHud(): void {
    const session = this.session;
    const match = session.match;
    let turn: string;
    if (match.phase === "over") {
      turn = match.winner === "draw" ? "Draw" : match.winner === 0 ? "You win" : "You lose";
    } else if (match.turn === 1) {
      turn = "Bot";
    } else {
      turn = session.board.stuck ? "Stuck" : "You";
    }
    this.shell.setChip("level", levelLabel(session.levelIndex));
    this.shell.setChip("turn", turn);
    this.shell.setChip("found", `${foundTotal(session.board)}/52`);
    this.shell.setChip("moves", String(session.board.moves));
    this.shell.setChip("pass", `${session.passesLeft}/3`);
    this.shell.setChip("bot", `${foundTotal(session.botBoard)}/52`);
    this.shell.setChip("best", session.bestLabel);
    this.updateStatus();
  }

  private updateStatus(): void {
    const last = this.session.match.turn === 1 ? this.session.match.last[1] : this.session.match.last[0];
    const message = this.flashMessage || last || this.idleMessage();
    const max = Math.max(8, Math.floor((this.msgWidth - 12) / 7));
    this.statusText?.setText(
      message.length > max ? `${message.slice(0, Math.max(1, max - 3))}...` : message,
    );
  }

  /** Fallback prompt when there is no move or flash to report. */
  private idleMessage(): string {
    if (this.session.match.turn === 1) return "Bot is playing...";
    if (this.session.selected) return "Choose a destination, or tap the card again.";
    if (this.session.board.stuck) return "No moves left on your board.";
    return "Click a card, then a destination.";
  }

  private flash(message: string): void {
    this.flashMessage = message;
    this.updateStatus();
    this.flashTimer?.remove(false);
    this.flashTimer = this.time.delayedCall(2200, () => {
      this.flashTimer = null;
      this.flashMessage = "";
      this.updateStatus();
    });
  }

  private resetClock(): void {
    this.clockStart = typeof this.time.now === "number" ? this.time.now : 0;
    this.clockShown = -1;
    this.timeValue?.setText("00:00");
  }

  private tickClock(now: number): void {
    const seconds = Math.max(0, Math.floor((now - this.clockStart) / 1000));
    if (seconds === this.clockShown) return;
    this.clockShown = seconds;
    this.timeValue?.setText(formatClock(seconds));
  }

  /* ---------------------------------- input --------------------------------- */

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    // Arrow / space / enter also scroll or activate the page: consume them
    // while the board is live, and leave them alone under dialogs.
    const nav = (run: () => void) => (event: KeyboardEvent) => {
      if (this.frozen()) return;
      event.preventDefault();
      run();
    };
    keyboard?.on("keydown-D", () => this.guard(() => this.session.drawOrRecycle()));
    keyboard?.on("keydown-SPACE", nav(() => this.session.drawOrRecycle()));
    keyboard?.on("keydown-A", () => this.guard(() => this.session.autoFoundation()));
    keyboard?.on("keydown-F", () => this.guard(() => this.sendSelectedToFoundation()));
    keyboard?.on("keydown-UP", nav(() => this.sendSelectedToFoundation()));
    keyboard?.on("keydown-LEFT", nav(() => this.session.moveCursor(-1)));
    keyboard?.on("keydown-RIGHT", nav(() => this.session.moveCursor(1)));
    keyboard?.on("keydown-ENTER", nav(() => this.activateCursor()));
    keyboard?.on("keydown-DOWN", nav(() => this.activateCursor()));
    for (let c = 0; c < 7; c += 1) {
      keyboard?.on(`keydown-${["ONE", "TWO", "THREE", "FOUR", "FIVE", "SIX", "SEVEN"][c]}`, () =>
        this.guard(() => this.session.columnKey(c)),
      );
    }
    keyboard?.on("keydown-H", () => this.toggleHelp());
    keyboard?.on("keydown-C", () => this.toggleCheats());
    keyboard?.on("keydown-R", () => this.guard(() => this.restartLevel()));
    keyboard?.on("keydown-N", () => {
      if (this.session.over) this.nextLevel();
    });
    keyboard?.on("keydown-V", () => this.session.toggleOpponent());
    keyboard?.on("keydown-U", () => this.undoCheat());
    keyboard?.on("keydown-I", () => this.hint());
  }

  private guard(run: () => void): void {
    if (this.frozen()) return;
    run();
  }

  /** Pointer action: frozen boards ignore input, and off-turn taps explain why. */
  private act(run: () => void): void {
    if (this.frozen() || this.offTurn()) return;
    run();
  }

  private offTurn(): boolean {
    if (this.session.myTurn) return false;
    this.flash(
      this.session.match.turn === 1 ? "Wait - the bot is playing." : "No moves left on this board.",
    );
    return true;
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
    const shell = this.shell;
    if (shell.consumePress(0, "left")) this.guard(() => this.session.moveCursor(-1));
    if (shell.consumePress(0, "right")) this.guard(() => this.session.moveCursor(1));
    // The stick mirrors the keyboard: Up sends to a foundation, Down activates
    // the cursor. Draw and Auto keep their own pad buttons.
    if (shell.consumePress(0, "up")) this.guard(() => this.sendSelectedToFoundation());
    if (shell.consumePress(0, "down")) this.guard(() => this.activateCursor());
    if (shell.consumePress(0, "act")) this.guard(() => this.activateCursor());
    if (shell.consumePress(0, "draw")) this.guard(() => this.session.drawOrRecycle());
    if (shell.consumePress(0, "auto")) this.guard(() => this.session.autoFoundation());
    if (shell.consumePress(0, "cancel")) {
      this.session.selected = null;
      this.session.hint = null;
      this.refresh();
    }
    if (shell.consumePress(0, "opp")) this.session.toggleOpponent();
    if (shell.consumePress(0, "hint")) this.hint();
  }

  private activateCursor(): void {
    if (this.session.cursor >= 0) this.session.columnKey(this.session.cursor);
  }

  private sendSelectedToFoundation(): void {
    const selected = this.session.selected;
    if (!selected || selected.cards.length !== 1) {
      this.flash("Select a single card first.");
      return;
    }
    const from =
      selected.src === "waste"
        ? ({ z: "waste" } as const)
        : ({ z: "col", c: selected.col, i: selected.idx } as const);
    if (!this.session.sendTopToFoundation(from)) this.flash("That card cannot reach a foundation yet.");
  }

  /** Single click vs double click vs right click on the same target. */
  private tapped(
    key: string,
    pointer: Phaser.Input.Pointer,
    single: () => void,
    double?: () => void,
  ): void {
    if (double && pointer.rightButtonDown()) {
      double();
      return;
    }
    const now = this.time.now;
    if (double && this.lastTap && this.lastTap.key === key && now - this.lastTap.time < 320) {
      this.lastTap = null;
      double();
      return;
    }
    this.lastTap = { key, time: now };
    single();
  }

  /* --------------------------------- board ---------------------------------- */

  private colOffsets(col: readonly Card[]): { up: number; down: number } {
    let need = 0;
    for (let i = 0; i < col.length - 1; i += 1) need += col[i]?.up ? UP_OFF : DOWN_OFF;
    if (need <= STACK_BUDGET) return { up: UP_OFF, down: DOWN_OFF };
    const k = STACK_BUDGET / need;
    return { up: Math.max(11, UP_OFF * k), down: Math.max(3, DOWN_OFF * k) };
  }

  private stackY(col: readonly Card[], idx: number, off: { up: number; down: number }): number {
    let y = 0;
    for (let i = 0; i < idx; i += 1) y += col[i]?.up ? off.up : off.down;
    return Math.round(y);
  }

  private boardHeight(board: Board): number {
    let maxBottom = CH;
    for (const col of board.cols) {
      const stackH = col.length > 0 ? this.stackY(col, col.length - 1, this.colOffsets(col)) + CH : CH;
      if (stackH > maxBottom) maxBottom = stackH;
    }
    return COL_Y + maxBottom + PAD;
  }

  private renderAll(): void {
    if (this.mainLayer) {
      this.mainLayer.removeAll(true);
      this.paintBoard(this.mainLayer, this.session.board, !this.frozen());
    }
    if (this.oppLayer) {
      this.oppLayer.removeAll(true);
      if (this.session.opponentOpen) this.paintBoard(this.oppLayer, this.session.botBoard, false);
      this.oppLayer.setVisible(this.session.opponentOpen);
    }
    this.layout();
    this.updateStatus();
  }

  private paintBoard(layer: Phaser.GameObjects.Container, board: Board, interactive: boolean): void {
    const myTurn = interactive && this.session.match.turn === 0 && !board.stuck;
    const selected = interactive ? this.session.selected : null;
    const hint = interactive ? this.session.hint : null;
    const cursor = interactive ? this.session.cursor : -1;

    const okCol = (c: number): boolean => {
      if (!selected || !myTurn) return false;
      if (selected.src === "col" && selected.col === c) return false;
      const head = selected.cards[0];
      if (!head) return false;
      const dest = board.cols[c] ?? [];
      return board.wild || canTableau(head, dest[dest.length - 1] ?? null);
    };
    const okFound = (f: number): boolean => {
      if (!selected || !myTurn || selected.cards.length !== 1) return false;
      const head = selected.cards[0];
      if (!head) return false;
      const pile = board.found[f] ?? [];
      return board.wild || canFoundation(head, pile[pile.length - 1] ?? null);
    };

    const hintFromCol = hint && "from" in hint && hint.from.z === "col" ? hint.from : null;
    const hintFromWaste = hint && "from" in hint && hint.from.z === "waste";
    const hintToCol = hint && "to" in hint && hint.to.z === "col" ? hint.to.c : -1;
    const hintToFound = hint && "to" in hint && hint.to.z === "found" ? hint.to.f : -1;
    const hintDraw = Boolean(hint && "type" in hint && hint.type === "draw");

    /* stock */
    if (board.stock.length > 0) {
      layer.add(
        this.makeBack(
          PAD,
          TOP_Y,
          board.stock.length,
          interactive ? (pointer) => this.tapped("stock", pointer, () => this.onStock()) : undefined,
          hintDraw,
        ),
      );
    } else if (this.session.canRecycle && board === this.session.board) {
      layer.add(
        this.makeSlot(
          PAD,
          TOP_Y,
          CW,
          CH,
          "",
          interactive ? () => this.onStock() : undefined,
          { hint: hintDraw, icon: "recycle" },
        ),
      );
    } else {
      layer.add(
        this.makeSlot(PAD, TOP_Y, CW, CH, "", interactive ? () => this.onStock() : undefined, {
          icon: "empty",
        }),
      );
    }
    if (board === this.session.board) {
      const pips = this.add.graphics();
      this.drawPassPips(pips, PAD + 2, TOP_Y + CH + 5, board.passes);
      layer.add(pips);
    }

    /* waste */
    const wasteTop = board.waste[board.waste.length - 1];
    if (wasteTop) {
      const isSelected = selected?.src === "waste";
      const isHint = Boolean(hintFromWaste);
      layer.add(
        this.makeCard(
          wasteTop,
          WASTE_X,
          TOP_Y,
          { selected: isSelected, hint: isHint },
          interactive
            ? (pointer) =>
                this.tapped(
                  "waste",
                  pointer,
                  () => this.act(() => this.session.selectWaste()),
                  () => this.act(() => this.session.sendTopToFoundation({ z: "waste" })),
                )
            : undefined,
        ),
      );
    } else {
      layer.add(this.makeSlot(WASTE_X, TOP_Y, CW, CH, ""));
    }

    /* foundations */
    for (let f = 0; f < 4; f += 1) {
      const x = FOUND_X + f * PITCH;
      const pile = board.found[f] ?? [];
      const top = pile[pile.length - 1];
      const valid = okFound(f);
      const hinted = hintToFound === f;
      const onClick = interactive
        ? () =>
            this.act(() => {
              if (!this.session.dropToFoundation(f)) {
                this.flash("Foundations build up by suit from the Ace.");
              }
            })
        : undefined;
      if (top) {
        layer.add(this.makeCard(top, x, TOP_Y, { valid, hint: hinted }, onClick));
      } else {
        layer.add(this.makeSlot(x, TOP_Y, CW, CH, "A", onClick, { valid, hint: hinted }));
      }
    }

    /* tableau */
    for (let c = 0; c < 7; c += 1) {
      const col = board.cols[c] ?? [];
      const x = PAD + c * PITCH;
      const off = this.colOffsets(col);
      const stackH = col.length > 0 ? this.stackY(col, col.length - 1, off) + CH : CH;
      layer.add(
        this.makeSlot(
          x,
          COL_Y,
          CW,
          stackH,
          col.length === 0 ? "K" : "",
          interactive
            ? () =>
                this.act(() => {
                  if (this.session.selected) {
                    if (!this.session.dropToColumn(c)) this.flash("That column cannot take these cards.");
                  } else {
                    this.session.columnKey(c);
                  }
                })
            : undefined,
          { valid: okCol(c), hint: hintToCol === c },
        ),
      );

      for (let i = 0; i < col.length; i += 1) {
        const card = col[i];
        if (!card) continue;
        const y = COL_Y + this.stackY(col, i, off);
        const inSel = Boolean(selected && selected.src === "col" && selected.col === c && i >= selected.idx);
        const inHint = Boolean(hintFromCol && hintFromCol.c === c && i >= hintFromCol.i);
        if (card.up) {
          layer.add(
            this.makeCard(
              card,
              x,
              y - (inSel ? 2 : 0),
              { selected: inSel, hint: inHint },
              interactive ? (pointer) => this.onColumnCard(c, i, pointer) : undefined,
            ),
          );
        } else {
          layer.add(
            this.makeBack(
              x,
              y,
              undefined,
              interactive ? (pointer) => this.onColumnCard(c, i, pointer) : undefined,
            ),
          );
        }
      }

      // Destination marks sit above the fan; on the well they would be hidden
      // behind the cards that cover it.
      if (col.length > 0) {
        const destination = hintToCol === c ? HINT : okCol(c) ? VALID : 0;
        if (destination) {
          const topY = COL_Y + this.stackY(col, col.length - 1, off);
          const mark = this.add.graphics();
          this.cornerBrackets(mark, x - 2, topY - 2, CW + 4, CH + 4, destination, hintToCol === c ? 14 : 10, 2);
          layer.add(mark);
        }
      }

      if (cursor === c) {
        const topY = COL_Y + (col.length > 0 ? this.stackY(col, col.length - 1, off) : 0);
        const mark = this.add.graphics();
        this.dottedRect(mark, x - 3, topY - 3, CW + 6, CH + 6, INK);
        this.dottedRect(mark, x - 2, topY - 2, CW + 4, CH + 4, CURSOR);
        layer.add(mark);
      }
    }
  }

  /** Three pass marks under the stock: filled up to the pass in play. */
  private drawPassPips(g: Phaser.GameObjects.Graphics, x: number, y: number, passes: number): void {
    for (let i = 0; i < MAX_PASSES; i += 1) {
      const px = x + i * 12;
      if (i <= passes) {
        pixelRect(g, px, y, 8, 6, MIX.silverLight);
        pixelRect(g, px, y + 6, 8, 1, INK);
      } else {
        pixelRect(g, px, y, 8, 1, VGA.gray);
        pixelRect(g, px, y + 5, 8, 1, VGA.gray);
        pixelRect(g, px, y, 1, 6, VGA.gray);
        pixelRect(g, px + 7, y, 1, 6, VGA.gray);
      }
    }
  }

  private onStock(): void {
    if (this.frozen()) return;
    if (this.offTurn()) return;
    if (this.session.drawOrRecycle()) return;
    this.flash(
      this.session.board.waste.length > 0
        ? "No passes left - finish from the tableau."
        : "The stock and waste are empty.",
    );
  }

  private onColumnCard(c: number, i: number, pointer: Phaser.Input.Pointer): void {
    if (this.frozen()) return;
    if (this.offTurn()) return;
    const card = this.session.board.cols[c]?.[i];
    const selected = this.session.selected;
    if (card && !card.up) {
      // Face-down cards only act as drop targets; they flip when uncovered.
      if (selected && !this.session.dropToColumn(c)) this.flash("That column cannot take these cards.");
      return;
    }
    const key = `col-${c}-${i}`;
    this.tapped(
      key,
      pointer,
      () => {
        if (selected && !(selected.src === "col" && selected.col === c)) {
          if (!this.session.dropToColumn(c)) {
            if (!this.session.selectColumn(c, i)) this.flash("A run must descend in alternating colors.");
          }
          return;
        }
        if (selected && selected.src === "col" && selected.col === c && selected.idx === i) {
          this.session.selected = null;
          this.refresh();
          return;
        }
        if (!this.session.selectColumn(c, i)) this.flash("A run must descend in alternating colors.");
      },
      () => {
        const col = this.session.board.cols[c] ?? [];
        if (i === col.length - 1) this.session.sendTopToFoundation({ z: "col", c });
        else this.session.selectColumn(c, i);
      },
    );
  }

  /* --------------------------------- drawing -------------------------------- */

  private makeCard(
    card: Card,
    x: number,
    y: number,
    flags: CardFlags,
    onClick?: (pointer: Phaser.Input.Pointer) => void,
  ): Phaser.GameObjects.Container {
    const root = this.add.container(x, y);
    const graphics = this.add.graphics();
    this.drawFace(graphics, card, flags);
    root.add(graphics);
    if (onClick) this.makeHit(graphics, CW, CH, onClick);
    return root;
  }

  /** Inflates the hit rect past the art so taps stay >=44px at small scales. */
  private makeHit(
    target: Phaser.GameObjects.Graphics,
    width: number,
    height: number,
    run: (pointer: Phaser.Input.Pointer) => void,
  ): void {
    const padX = 4;
    const padY = 6;
    target.setInteractive({
      hitArea: new Phaser.Geom.Rectangle(-padX, -padY, width + padX * 2, height + padY * 2),
      hitAreaCallback: Phaser.Geom.Rectangle.Contains,
      useHandCursor: true,
    });
    target.on("pointerdown", run);
  }

  private drawFace(g: Phaser.GameObjects.Graphics, card: Card, flags: CardFlags): void {
    hardShadow(g, 2, 3, CW, CH, 2, CARD_SHADOW);
    pixelRect(g, 0, 0, CW, CH, INK);
    bevelRect(g, 1, 1, CW - 2, CH - 2, {
      fill: PAPER,
      light: VGA.white,
      dark: FACE_EDGE,
      thickness: 1,
    });
    pixelRect(g, 2, 2, CW - 4, 1, FACE_LINE);
    pixelRect(g, 2, 2, 1, CH - 4, FACE_LINE);

    const red = isRed(card.s);
    const ink = red ? RED_SUIT : BLACK_SUIT;
    const palette = { r: red ? RED_BRIGHT : BLACK_SUIT, k: BLACK_SUIT };
    const rows = PIP_ROWS[card.s];
    // Rank and index pip sit in the corner so they stay visible when fanned.
    this.drawRank(g, rankLabel(card.r), 5, 4, 2, ink);
    stampSprite(g, rows, palette, 34, 9, 1);

    if (card.r >= 11) this.drawCourt(g, card);
    else stampSprite(g, rows, palette, Math.floor(CW / 2), CH / 2 + 12, card.r === 1 ? 4 : 3);

    if (flags.selected) this.cornerBrackets(g, 0, 0, CW, CH, SELECTED, 12, 3);
    else if (flags.hint) this.cornerBrackets(g, 0, 0, CW, CH, HINT, 12, 3);
    else if (flags.valid) this.cornerBrackets(g, 0, 0, CW, CH, VALID, 10, 2);
  }

  /** Stamps a rank label as 3x5 pixel runs; returns the drawn width. */
  private drawRank(
    g: Phaser.GameObjects.Graphics,
    label: string,
    x: number,
    y: number,
    scale: number,
    color: number,
  ): number {
    let cx = Math.round(x);
    for (const ch of label) {
      const rows = GLYPHS[ch];
      if (rows) {
        stampSprite(
          g,
          rows,
          { "#": color },
          cx + Math.round((3 * scale) / 2),
          y + Math.round((5 * scale) / 2),
          scale,
        );
      }
      cx += 4 * scale;
    }
    return cx - scale - Math.round(x);
  }

  private drawCourt(g: Phaser.GameObjects.Graphics, card: Card): void {
    wellRect(g, 8, 30, CW - 16, 44, PAPER, { light: VGA.white, dark: FACE_EDGE, thickness: 1 });
    ditherFill(g, 10, 32, CW - 20, 40, PAPER, MIX.silverLight, DITHER.check25, 2);
    const rows = card.r === 11 ? JACK_ROWS : card.r === 12 ? QUEEN_ROWS : KING_ROWS;
    const palette = isRed(card.s)
      ? { o: INK, y: RED_BRIGHT, r: RED_DEEP }
      : { o: INK, y: VGA.olive, r: RED_BRIGHT };
    stampSprite(g, rows, palette, Math.floor(CW / 2), 52, 3);
  }

  private makeBack(
    x: number,
    y: number,
    count?: number,
    onClick?: (pointer: Phaser.Input.Pointer) => void,
    hint = false,
  ): Phaser.GameObjects.Container {
    const root = this.add.container(x, y);
    const graphics = this.add.graphics();
    this.drawBack(graphics, hint, count);
    root.add(graphics);
    if (onClick) this.makeHit(graphics, CW, CH, onClick);
    return root;
  }

  private drawBack(g: Phaser.GameObjects.Graphics, hint: boolean, count?: number): void {
    const layers = count === undefined ? 0 : Math.min(3, Math.floor(count / 12) + 1);
    hardShadow(g, 2, 3, CW, CH, 2, CARD_SHADOW);
    for (let i = layers; i >= 1; i -= 1) {
      pixelRect(g, i * 2, i * 2, CW, CH, INK);
      pixelRect(g, i * 2 + 1, i * 2 + 1, CW - 2, CH - 2, PAPER);
    }
    pixelRect(g, 0, 0, CW, CH, INK);
    bevelRect(g, 1, 1, CW - 2, CH - 2, {
      fill: PAPER,
      light: VGA.white,
      dark: FACE_EDGE,
      thickness: 1,
    });
    pixelRect(g, 3, 3, CW - 6, CH - 6, BACK);
    pixelRect(g, 4, 4, CW - 8, 1, BACK_LIGHT);
    pixelRect(g, 4, 4, 1, CH - 8, BACK_LIGHT);
    pixelRect(g, 4, CH - 5, CW - 8, 1, BACK_DEEP);
    pixelRect(g, CW - 5, 4, 1, CH - 8, BACK_DEEP);
    ditherFill(g, 5, 5, CW - 10, CH - 10, BACK, BACK_DEEP, DITHER.check25, 2);
    for (let py = 9; py <= CH - 12; py += 8) {
      for (let px = 9; px <= CW - 12; px += 8) {
        pixelRect(g, px + 1, py, 1, 1, BACK_LIGHT);
        pixelRect(g, px, py + 1, 3, 1, BACK_LIGHT);
        pixelRect(g, px + 1, py + 2, 1, 1, BACK_LIGHT);
      }
    }
    if (count !== undefined) {
      const label = String(count);
      const w = label.length * 8 + 4;
      pixelRect(g, CW - 4 - w, CH - 18, w, 14, INK);
      this.drawRank(g, label, CW - 2 - w, CH - 16, 2, VGA.white);
    }
    if (hint) this.cornerBrackets(g, 0, 0, CW, CH, HINT, 12, 3);
  }

  private makeSlot(
    x: number,
    y: number,
    width: number,
    height: number,
    label: string,
    onClick?: () => void,
    options: SlotOptions = {},
  ): Phaser.GameObjects.Container {
    const root = this.add.container(x, y);
    const graphics = this.add.graphics();
    bevelRect(graphics, 0, 0, width, height, {
      raised: false,
      fill: FELT_DEEP,
      light: FELT,
      dark: INK,
      thickness: 2,
    });
    pixelRect(graphics, 2, 2, width - 4, 1, INK);
    pixelRect(graphics, 2, 2, 1, height - 4, INK);
    if (options.icon === "recycle") {
      this.drawRecycleIcon(graphics, Math.floor(width / 2), Math.floor(height / 2));
    } else if (options.icon === "empty") {
      this.drawEmptyIcon(graphics, Math.floor(width / 2), Math.floor(height / 2));
    }
    if (options.hint) this.cornerBrackets(graphics, 0, 0, width, height, HINT, 12, 3);
    else if (options.valid) this.cornerBrackets(graphics, 0, 0, width, height, VALID, 12, 2);
    root.add(graphics);
    if (label) {
      root.add(
        this.add
          .text(
            Math.floor(width / 2),
            Math.floor(height / 2),
            label,
            pixelTextStyle(24, hex(MIX.silverLight), { family: "display" }),
          )
          .setOrigin(0.5),
      );
    }
    if (onClick) this.makeHit(graphics, width, height, () => onClick());
    return root;
  }

  private drawRecycleIcon(g: Phaser.GameObjects.Graphics, cx: number, cy: number): void {
    const colour = MIX.silverLight;
    pixelLine(g, cx - 8, cy - 8, cx + 8, cy - 8, colour, 2);
    pixelLine(g, cx + 8, cy - 8, cx + 8, cy + 2, colour, 2);
    pixelLine(g, cx + 8, cy + 2, cx - 4, cy + 2, colour, 2);
    pixelLine(g, cx - 8, cy - 5, cx - 8, cy + 2, colour, 2);
    pixelRect(g, cx - 11, cy + 1, 6, 2, colour);
    pixelRect(g, cx - 9, cy + 3, 2, 2, colour);
    pixelRect(g, cx - 7, cy + 5, 2, 2, colour);
  }

  private drawEmptyIcon(g: Phaser.GameObjects.Graphics, cx: number, cy: number): void {
    const colour = VGA.gray;
    pixelLine(g, cx - 6, cy - 6, cx + 6, cy + 6, colour, 2);
    pixelLine(g, cx + 6, cy - 6, cx - 6, cy + 6, colour, 2);
  }

  /** Corner L markers with an ink underlay so they read on paper and felt. */
  private cornerBrackets(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    color: number,
    len = 10,
    t = 2,
  ): void {
    this.bracketRuns(g, x - 1, y - 1, w + 2, h + 2, INK, len + 2, t + 2);
    this.bracketRuns(g, x, y, w, h, color, len, t);
  }

  private bracketRuns(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    color: number,
    len: number,
    t: number,
  ): void {
    pixelRect(g, x, y, len, t, color);
    pixelRect(g, x, y, t, len, color);
    pixelRect(g, x + w - len, y, len, t, color);
    pixelRect(g, x + w - t, y, t, len, color);
    pixelRect(g, x, y + h - t, len, t, color);
    pixelRect(g, x, y + h - len, t, len, color);
    pixelRect(g, x + w - len, y + h - t, len, t, color);
    pixelRect(g, x + w - t, y + h - len, t, len, color);
  }

  private dottedRect(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    color: number,
  ): void {
    const dash = 3;
    const gap = 3;
    const t = 2;
    for (let px = x; px < x + w; px += dash + gap) {
      const run = Math.min(dash, x + w - px);
      pixelRect(g, px, y, run, t, color);
      pixelRect(g, px, y + h - t, run, t, color);
    }
    for (let py = y; py < y + h; py += dash + gap) {
      const run = Math.min(dash, y + h - py);
      pixelRect(g, x, py, t, run, color);
      pixelRect(g, x + w - t, py, t, run, color);
    }
  }

  /* --------------------------------- layout --------------------------------- */

  private layout(): void {
    if (!this.mainLayer || !this.bg) return;
    const { width, height } = this.scale;
    const margin = 8;
    // Narrow stages stack the status bar so the message keeps a readable width.
    const narrow = width < 620;
    const statusH = narrow ? 68 : 42;
    const statusW = Math.max(160, width - margin * 2);
    const statusY = height - statusH - margin;

    const oppOpen = this.session.opponentOpen;
    const oppScale = 0.5;
    const oppH = oppOpen ? Math.round(this.boardHeight(this.session.botBoard) * oppScale) : 0;
    const oppPanelH = oppOpen ? oppH + 38 : 0;

    const availW = Math.max(160, width - 32);
    const availH = Math.max(120, height - 42 - statusH - margin - 22 - oppPanelH);
    const boardH = this.boardHeight(this.session.board);
    const raw = Math.min(availW / BOARD_W, availH / boardH, 2);
    const scale = Math.max(0.28, integerScale(raw));
    const boardW = Math.round(BOARD_W * scale);
    const boardHPx = Math.round(boardH * scale);
    const ox = Math.round((width - boardW) / 2);
    const oy = 42 + Math.max(0, Math.floor((availH - boardHPx) / 2));

    this.mainLayer.setPosition(ox, oy).setScale(scale);
    this.desk?.setSize(width, height);

    const feltX = ox - 8;
    const feltY = oy - 8;
    const feltW = boardW + 16;
    const feltH = boardHPx + 16;
    const frameX = feltX - 6;
    const frameY = feltY - 26;
    const frameW = feltW + 12;
    const frameH = feltH + 32;
    this.felt?.setPosition(feltX, feltY).setSize(feltW, feltH);

    const g = this.bg;
    g.clear();

    // Active-play window: silver frame, navy title strip, sunken felt well.
    hardShadow(g, frameX, frameY, frameW, frameH, 3);
    bevelRect(g, frameX, frameY, frameW, frameH, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    bevelRect(g, frameX + 4, frameY + 4, frameW - 8, frameH - 8, {
      raised: false,
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 1,
    });
    pixelRect(g, frameX + 5, frameY + 5, frameW - 10, TITLE_H - 1, NAVY);
    pixelRect(g, frameX + 5, frameY + 4 + TITLE_H, frameW - 10, 2, MIX.deepNavy);
    bevelRect(g, feltX - 2, feltY - 2, feltW + 4, feltH + 4, {
      raised: false,
      light: FELT,
      dark: INK,
      thickness: 2,
    });
    this.boardTitle?.setPosition(frameX + 10, frameY + 7);
    this.boardLevel
      ?.setPosition(frameX + frameW - 10, frameY + 7)
      .setText(levelLabel(this.session.levelIndex));
    const turn = this.turnLabel();
    this.turnText
      ?.setPosition(frameX + Math.floor(frameW / 2), frameY + 7)
      .setText(turn.text)
      .setColor(hex(turn.color));

    // Status bar: sunken cells for the message, foundations, moves and clock.
    hardShadow(g, margin, statusY, statusW, statusH, 2);
    bevelRect(g, margin, statusY, statusW, statusH, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    const pad = 4;
    const captions = [this.foundCaption, this.movesCaption, this.timeCaption];
    const values = [this.foundValue, this.movesValue, this.timeValue];
    if (narrow) {
      const innerW = statusW - pad * 2;
      wellRect(g, margin + pad, statusY + pad, innerW, 24, PAPER);
      const rowY = statusY + pad + 28;
      const cellW = Math.floor((innerW - 8) / 3);
      const cellH = statusH - pad * 2 - 28;
      for (let i = 0; i < 3; i += 1) wellRect(g, margin + pad + i * (cellW + 4), rowY, cellW, cellH, PAPER);
      this.statusText?.setPosition(margin + pad + 6, statusY + pad + 5);
      for (let i = 0; i < 3; i += 1) {
        const cx = margin + pad + i * (cellW + 4) + 5;
        captions[i]?.setPosition(cx, rowY + 1);
        values[i]?.setPosition(cx, rowY + 13);
      }
      this.msgWidth = innerW;
    } else {
      const cellW = Math.max(48, Math.min(64, Math.floor((statusW - 84) / 3)));
      const msgW = Math.max(48, statusW - 24 - cellW * 3);
      const msgX = margin + pad;
      const cellX = msgX + msgW + 4;
      const cellY = statusY + pad;
      const cellH = statusH - pad * 2;
      wellRect(g, msgX, cellY, msgW, cellH, PAPER);
      for (let i = 0; i < 3; i += 1) wellRect(g, cellX + i * (cellW + 4), cellY, cellW, cellH, PAPER);
      this.statusText?.setPosition(msgX + 6, cellY + 10);
      for (let i = 0; i < 3; i += 1) {
        const cx = cellX + i * (cellW + 4) + 5;
        captions[i]?.setPosition(cx, cellY + 1);
        values[i]?.setPosition(cx, cellY + 13);
      }
      this.msgWidth = msgW;
    }
    this.foundValue?.setText(`${foundTotal(this.session.board)}/52`);
    this.movesValue?.setText(String(this.session.board.moves));

    // Opponent peek: its own little window when toggled. It lives on a
    // separate graphics layer so it sits above the felt instead of under it.
    const ob = this.oppBg;
    ob?.clear();
    if (oppOpen && ob) {
      const oppW = Math.round(BOARD_W * oppScale);
      const oppFrameX = width - oppW - 30;
      const oppFrameY = Math.max(8, statusY - oppH - 46);
      const oppFrameW = oppW + 20;
      const oppFrameH = oppH + 38;
      hardShadow(ob, oppFrameX, oppFrameY, oppFrameW, oppFrameH, 2);
      bevelRect(ob, oppFrameX, oppFrameY, oppFrameW, oppFrameH, {
        fill: CHROME,
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
      pixelRect(ob, oppFrameX + 4, oppFrameY + 4, oppFrameW - 8, 18, NAVY);
      pixelRect(ob, oppFrameX + 4, oppFrameY + 22, oppFrameW - 8, 2, MIX.deepNavy);
      const ofx = oppFrameX + 6;
      const ofy = oppFrameY + 26;
      const ofw = oppFrameW - 12;
      const ofh = oppFrameH - 32;
      this.oppFelt?.setPosition(ofx, ofy).setSize(ofw, ofh).setVisible(true);
      this.oppLayer?.setPosition(ofx + 2, ofy + 2).setScale(oppScale);
      this.oppLabel
        ?.setText(`BOT ${foundTotal(this.session.botBoard)}/52`)
        .setPosition(oppFrameX + 10, oppFrameY + 7)
        .setVisible(true);
    } else {
      this.oppFelt?.setVisible(false);
      this.oppLabel?.setVisible(false);
    }
  }

  /** Whose turn it is, mirrored from the HUD so it reads with the HUD collapsed. */
  private turnLabel(): { text: string; color: number } {
    const match = this.session.match;
    if (match.phase === "over") return { text: "OVER", color: VGA.magenta };
    if (match.turn === 1) return { text: "BOT", color: C.rival };
    if (this.session.board.stuck) return { text: "STUCK", color: VGA.magenta };
    return { text: "YOU", color: VGA.lime };
  }

  /* --------------------------------- result --------------------------------- */

  private handleResult(result: SolitaireResult): void {
    this.resultTimer?.remove(false);
    this.resultTimer = this.time.delayedCall(450, () => {
      this.resultTimer = null;
      const title =
        result.winner === "draw" ? "It's a draw" : result.won ? "Victory" : "Defeat";
      const cheatNote = result.cheated ? " Cheat run - progress was not saved." : "";
      const campaignNote =
        result.won && result.level === 100 ? " Campaign complete - endless levels unlocked!" : "";
      this.shell.showDialog("result", {
        title,
        body:
          `${result.reason} Foundations - You: ${result.myFound}/52, Bot: ${result.botFound}/52.` +
          `${cheatNote}${campaignNote}`,
        actions: [
          { label: "View board" },
          {
            label: result.won ? "Next level" : "Play again",
            variant: "primary",
            onClick: () => (result.won ? this.nextLevel() : this.restartLevel()),
          },
        ],
      });
    });
  }
}

function formatClock(total: number): string {
  const seconds = Math.max(0, Math.floor(total));
  const minutes = Math.floor(seconds / 60);
  return `${String(minutes).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}

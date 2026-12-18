/*
 * Phaser view for Ludo. Rules, AI and campaign state live in
 * logic.ts/session.ts; this file draws the board and wires pointer, keyboard
 * and touch-pad input.
 *
 * Visuals follow the retro OS 9x pixel kit: a teal dithered desktop, a silver
 * board window, four team-coloured yard panels, beveled path cells, a sunken
 * home triangle and chunky beveled pawns. All game rules stay in the session.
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
  patternTexture,
  pixelEllipse,
  pixelEllipseOutline,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  BOARD_CELLS,
  CELL,
  HOME_POS,
  HOME_SPOTS,
  SAFE_TRACK,
  SEAT_LABELS,
  SEAT_START,
  SEAT_STRETCH,
  TRACK,
  YARD_SLOTS,
  type CellCoord,
  type Point,
  type Seat,
  homeCount,
  isSeat,
  objectiveText,
  pawnPoint,
  stackOffsets,
  trackCellIndex,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { LudoSession, type LudoResult } from "./session";

/* Ludo has no cartridge entry yet, so this is the neutral fallback set. */
const C = cartridge("ludo");

const DESKTOP = VGA.teal;
const DESKTOP_DEEP = MIX.deepTeal;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const PAPER = VGA.white;
const INK = VGA.black;
const SAFE_STAR = C.field;

interface TeamStyle {
  main: number;
  dark: number;
  /** Readable text on the team colour. */
  ink: number;
}

const RED_TEAM: TeamStyle = { main: VGA.red, dark: MIX.deepMaroon, ink: VGA.white };
const BLUE_TEAM: TeamStyle = { main: VGA.blue, dark: MIX.deepNavy, ink: VGA.white };
const GREEN_TEAM: TeamStyle = { main: VGA.green, dark: MIX.deepGreen, ink: VGA.white };
const YELLOW_TEAM: TeamStyle = { main: VGA.yellow, dark: MIX.deepOlive, ink: VGA.black };
const TEAMS = [RED_TEAM, BLUE_TEAM, GREEN_TEAM, YELLOW_TEAM] as const;

/** Yard origin in board cells, one per seat (Red, Blue, Green, Yellow). */
const YARD_COL = [0, 9, 9, 0] as const;
const YARD_ROW = [0, 9, 0, 9] as const;

function teamFor(seat: Seat): TeamStyle {
  return TEAMS[seat] ?? RED_TEAM;
}

/* Safe-cell marker: an eight-point pixel sparkle. */
const SPARKLE = [
  "...#...",
  "...#...",
  ".#.#.#.",
  "#######",
  ".#.#.#.",
  "...#...",
  "...#...",
] as const;

/* Pip centres in the legacy 64px die space. */
const PIPS: Record<number, readonly (readonly [number, number])[]> = {
  1: [[32, 32]],
  2: [[21, 21], [43, 43]],
  3: [[21, 21], [32, 32], [43, 43]],
  4: [[21, 21], [43, 21], [21, 43], [43, 43]],
  5: [[21, 21], [43, 21], [32, 32], [21, 43], [43, 43]],
  6: [[21, 18], [43, 18], [21, 32], [43, 32], [21, 46], [43, 46]],
};

const HINT_MS = 2600;

export interface LudoSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

interface BoardMetrics {
  left: number;
  top: number;
  cell: number;
  size: number;
}

export class LudoScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: LudoSceneHooks;
  readonly session: LudoSession;

  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private boardGraphics: Phaser.GameObjects.Graphics | null = null;
  private turnGraphics: Phaser.GameObjects.Graphics | null = null;
  private pawnLayer: Phaser.GameObjects.Container | null = null;
  private onlineVersion = -1;
  private dieGraphics: Phaser.GameObjects.Graphics | null = null;
  private dieZone: Phaser.GameObjects.Rectangle | null = null;
  private forceLabel: Phaser.GameObjects.Text | null = null;
  private msgText: Phaser.GameObjects.Text | null = null;
  private turnText: Phaser.GameObjects.Text | null = null;
  private readonly yardTexts: Phaser.GameObjects.Text[] = [];

  private metrics: BoardMetrics = { left: 0, top: 0, cell: 40, size: 600 };
  private dieX = 0;
  private dieY = 0;

  private selectedPawn: number | null = null;
  private aiTimer: Phaser.Time.TimerEvent | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;
  private hintTimer: Phaser.Time.TimerEvent | null = null;
  private pendingResult: LudoResult | null = null;

  constructor(shell: GameShell, hooks: LudoSceneHooks) {
    super("ludo");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new LudoSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.handleResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(DESKTOP);
    const desktopKey = patternTexture(
      this,
      "ludo-desktop",
      DESKTOP,
      DESKTOP_DEEP,
      DITHER.check50,
      2,
    );
    this.desktop = this.add.tileSprite(0, 0, 2, 2, desktopKey).setOrigin(0, 0).setDepth(0);
    this.boardGraphics = this.add.graphics().setDepth(1);
    this.turnGraphics = this.add.graphics().setDepth(2);
    this.pawnLayer = this.add.container(0, 0).setDepth(3);
    this.dieGraphics = this.add.graphics().setDepth(4);

    this.dieZone = this.add
      .rectangle(0, 0, 56, 56, 0xffffff, 0.001)
      .setInteractive({ useHandCursor: true });
    this.dieZone.on("pointerdown", () => this.tryRoll());

    this.forceLabel = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(CHROME_LIGHT), { bold: true }))
      .setOrigin(0.5)
      .setDepth(5);
    this.msgText = this.add
      .text(0, 0, "", { ...pixelTextStyle(12, hex(INK)), lineSpacing: 2 })
      .setOrigin(0, 0.5)
      .setDepth(5);
    this.turnText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(INK), { bold: true }))
      .setOrigin(0, 0.5)
      .setDepth(5);
    for (const team of TEAMS) {
      this.yardTexts.push(
        this.add
          .text(0, 0, "", pixelTextStyle(12, hex(team.ink), { bold: true }))
          .setOrigin(0, 0.5)
          .setDepth(2),
      );
    }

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
    this.selectedPawn = this.session.canHumanChoose ? (this.session.state.movable[0] ?? null) : null;
    this.updateHud();
    this.refresh(false);
  }

  /* ------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    this.cancelAi();
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.cancelTimers();
    this.shell.hideDialog("result");
    this.session.restart();
    this.selectedPawn = null;
    this.updateHud();
    this.refresh(false);
  }

  nextLevel(): void {
    this.cancelTimers();
    this.shell.hideDialog("result");
    this.session.next();
    this.selectedPawn = null;
    this.updateHud();
    this.refresh(false);
  }

  /** Pause menu: wipe progress and start the campaign over. */
  newGame(): void {
    if (this.session.onlineMode) return;
    this.cancelTimers();
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.session.newGame();
    this.selectedPawn = null;
    this.updateHud();
    this.refresh(false);
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    if (this.session.onlineMode) return;
    this.cancelTimers();
    this.shell.hideDialog("result");
    this.session.cheatJump(Math.max(1, Math.floor(index)));
    this.selectedPawn = null;
    this.updateHud();
    this.refresh(false);
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    if (session.onlineMode) {
      return {
        level: 1,
        disabled: true,
        hint: "Level jumps are disabled in online rooms.",
        select: () => {},
        next: () => {},
        prev: () => {},
      };
    }
    return {
      level: session.levelIndex,
      hint: "Jumps are practice runs: no progress or bests are saved.",
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
  }

  get shieldEnabled(): boolean {
    return this.session.state.shield;
  }

  get forcedDice(): number | null {
    return this.session.forceDice;
  }

  armDice(value: number): void {
    this.session.armDice(value);
    this.afterCheat();
  }

  toggleShield(): void {
    this.session.toggleShield();
    this.afterCheat();
  }

  releaseAll(): void {
    this.session.releaseAll();
    this.afterCheat();
  }

  warpHome(): void {
    this.session.warpHome();
    this.afterCheat();
  }

  banishFoes(): void {
    this.session.banishFoes();
    this.afterCheat();
  }

  winInstantly(): void {
    this.session.winInstantly();
    this.afterCheat();
  }

  /* -------------------------------- lifecycle ------------------------------- */

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen();
  }

  private get canRoll(): boolean {
    return !this.isFrozen() && this.session.canHumanRoll;
  }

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
    if (event.code === "KeyR") {
      event.preventDefault();
      this.restartLevel();
      return;
    }

    if (this.isFrozen()) return;
    if (target instanceof HTMLElement && target.closest("button")) return;

    if (event.code === "Space") {
      event.preventDefault();
      this.tryRoll();
      return;
    }
    if (event.code === "ArrowLeft" || event.code === "ArrowUp") {
      event.preventDefault();
      this.cyclePawn(-1);
      return;
    }
    if (event.code === "ArrowRight" || event.code === "ArrowDown") {
      event.preventDefault();
      this.cyclePawn(1);
      return;
    }
    const digit = Number(event.key);
    if (Number.isInteger(digit) && digit >= 1 && digit <= 4) {
      event.preventDefault();
      this.tryChoose(digit - 1);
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
    if (this.shell.consumePress(0, "roll")) this.tryRoll();
    if (this.shell.consumePress(0, "move")) {
      const pawn = this.selectedPawn ?? this.session.state.movable[0] ?? null;
      if (pawn !== null) this.tryChoose(pawn);
    }
    if (this.shell.consumePress(0, "hint")) this.requestHint();
    const back = this.shell.consumePress(0, "left") || this.shell.consumePress(0, "up");
    const forward = this.shell.consumePress(0, "right") || this.shell.consumePress(0, "down");
    if (back) this.cyclePawn(-1);
    if (forward) this.cyclePawn(1);
  }

  /** Drops pad presses made while a dialog or the pause overlay was up. */
  private drainPad(): void {
    for (const control of ["roll", "move", "hint", "left", "right", "up", "down"]) {
      this.shell.consumePress(0, control);
    }
  }

  private cyclePawn(delta: number): void {
    if (!this.session.canHumanChoose) return;
    const movable = this.session.state.movable;
    if (!movable.length) return;
    const current = this.selectedPawn === null ? -1 : movable.indexOf(this.selectedPawn);
    this.selectedPawn = movable[(current + delta + movable.length) % movable.length] ?? null;
    this.refresh(false);
  }

  /* --------------------------------- actions -------------------------------- */

  private tryRoll(): void {
    if (this.isFrozen()) return;
    if (this.session.rollHuman()) this.afterAction();
  }

  private tryChoose(pawn: number): void {
    if (this.isFrozen()) return;
    if (!this.session.canHumanChoose || !this.session.state.movable.includes(pawn)) return;
    this.selectedPawn = pawn;
    if (this.session.choosePawn(pawn)) this.afterAction();
  }

  private requestHint(): void {
    if (this.isFrozen()) return;
    const pick = this.session.showHint();
    if (pick === null) return;
    this.selectedPawn = pick;
    this.refresh(false);
    this.hintTimer?.remove(false);
    this.hintTimer = this.time.delayedCall(HINT_MS, () => {
      this.hintTimer = null;
      this.session.clearHint();
      this.refresh(false);
    });
  }

  private afterAction(): void {
    this.updateHud();
    this.selectedPawn = this.session.canHumanChoose
      ? (this.session.state.movable[0] ?? null)
      : null;
    this.refresh(true);
  }

  private afterCheat(): void {
    this.updateHud();
    this.selectedPawn = this.session.canHumanChoose
      ? (this.session.state.movable[0] ?? null)
      : null;
    this.refresh(false);
  }

  /* -------------------------------- turn flow ------------------------------- */

  private updateAi(): void {
    if (this.isFrozen()) {
      this.cancelAi();
      return;
    }
    if (this.aiTimer || !this.session.needsAi) return;
    this.aiTimer = this.time.delayedCall(this.session.aiDelay, () => {
      this.aiTimer = null;
      if (this.isFrozen() || !this.session.needsAi) return;
      if (!this.session.aiStep()) return;
      this.updateHud();
      this.selectedPawn = this.session.canHumanChoose
        ? (this.session.state.movable[0] ?? null)
        : null;
      this.refresh(true);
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
    this.hintTimer?.remove(false);
    this.hintTimer = null;
    this.pendingResult = null;
    this.tweens.killAll();
  }

  /* ---------------------------------- result -------------------------------- */

  private handleResult(result: LudoResult): void {
    this.pendingResult = result;
    this.scheduleResult();
  }

  private scheduleResult(): void {
    if (this.resultTimer || !this.pendingResult) return;
    this.resultTimer = this.time.delayedCall(520, () => {
      this.resultTimer = null;
      const result = this.pendingResult;
      if (!result) return;
      this.pendingResult = null;
      this.showResult(result);
    });
  }

  private showResult(result: LudoResult): void {
    const title = result.won
      ? result.cleared
        ? "Level cleared!"
        : "You win"
      : "Blue wins";
    const parts = [`Level ${result.level} \u00b7 ${result.name}.`];
    parts.push(
      `Captures \u2014 You ${result.captures[0]} / Blue ${result.captures[1]}. ` +
        `Rolls \u2014 You ${result.rolls[0]} / Blue ${result.rolls[1]}.`,
    );
    parts.push(`Objective: ${objectiveText(result.objective)}${result.tip ? ` \u2014 ${result.tip}` : ""}`);
    if (result.cleared) {
      parts.push(
        result.level >= CAMPAIGN_LEVELS
          ? `Endless scenario ${result.level + 1} unlocked.`
          : `Next: level ${result.level + 1}.`,
      );
    } else if (result.won) {
      parts.push("Objective missed \u2014 retry this scenario to advance.");
    } else {
      parts.push("Try this level again.");
    }
    if (result.cheated) parts.push("Cheat used \u2014 best score not saved.");

    const actions: DialogAction[] = [{ label: "Replay", onClick: () => this.restartLevel() }];
    if (result.cleared) {
      actions.push({ label: "Next level", variant: "primary", onClick: () => this.nextLevel() });
    } else {
      actions.push({ label: "Try again", variant: "primary", onClick: () => this.restartLevel() });
    }
    this.shell.showDialog("result", { title, body: parts.join(" "), actions });
  }

  /* ---------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const state = this.session.state;
    this.shell.setChip(
      "turn",
      this.session.over ? "OVER" : (SEAT_LABELS[state.turn] ?? "?").toUpperCase(),
    );
    this.shell.setChip("status", this.statusText());
    this.shell.setChip("level", this.session.levelLabel);
    this.shell.setChip("objective", this.session.objectiveLabel);
    const seat = this.session.onlineSeat;
    const rivalSeat = (seat + 1) % Math.max(2, state.activeSeats);
    const rival: Seat = isSeat(rivalSeat) ? rivalSeat : 0;
    this.shell.setChip("you", `${this.session.humanHome}/4 \u00b7 ${state.caps[seat]} caps`);
    this.shell.setChip("ai", `${this.session.aiHome}/4 \u00b7 ${state.caps[rival]} caps`);
    this.shell.setChip("best", this.session.bestLabel);
    this.shell.setChip("mode", this.session.modeLabel);
    this.shell.setActiveSeat(seat);
  }

  private statusText(): string {
    const state = this.session.state;
    if (this.session.over) {
      if (this.session.onlineMode) {
        return state.winner === this.session.onlineSeat ? "You win" : "You lose";
      }
      if (state.winner === 0) return state.levelCleared ? "Level cleared" : "You win";
      return "Blue wins";
    }
    if (this.session.onlineMode) {
      if (this.session.humanTurn) return state.phase === "choose" ? "Pick a pawn" : "Your turn";
      return state.phase === "choose" ? `P${state.turn + 1} picking` : `P${state.turn + 1} thinking`;
    }
    if (state.turn === 0) return state.phase === "choose" ? "Pick a pawn" : "Your turn";
    return state.phase === "choose" ? "Blue picking" : "Blue thinking";
  }

  /** Short turn label for the in-board plaque; the seat name is added there. */
  private plaqueStatus(): string {
    const state = this.session.state;
    if (this.session.over) {
      if (this.session.onlineMode) return state.winner === this.session.onlineSeat ? "WIN" : "LOSS";
      return state.winner === 0 ? "WIN" : "LOSS";
    }
    if (this.session.onlineMode) {
      if (this.session.humanTurn) return state.phase === "choose" ? "PICK A PAWN" : "YOUR TURN";
      return state.phase === "choose" ? "PICKING" : "THINKING";
    }
    if (state.turn === 0) return state.phase === "choose" ? "PICK A PAWN" : "YOUR TURN";
    return state.phase === "choose" ? "PICKING" : "THINKING";
  }

  /* --------------------------------- layout --------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const margin = 12;
    const reserveTop = 68;
    const pad = 8;
    const availableWidth = Math.max(120, width - margin * 2 - pad * 2);
    const availableHeight = Math.max(120, height - reserveTop - margin - pad * 2);
    const cell = Math.max(
      12,
      Math.floor(Math.min(availableWidth, availableHeight, 660) / BOARD_CELLS),
    );
    const size = cell * BOARD_CELLS;
    const left = Math.floor((width - size) / 2);
    const top =
      reserveTop + Math.max(0, Math.floor((height - reserveTop - margin - size) / 2));
    this.metrics = { left, top, cell, size };

    this.desktop?.setSize(width, height);

    this.dieX = Math.min(width - 44, left + size - 30);
    this.dieY = 26;
    this.dieZone?.setPosition(this.dieX, this.dieY);
    this.forceLabel?.setPosition(this.dieX, this.dieY + 30);

    const msgWidth = Math.max(80, this.dieX - left - 76);
    this.msgText?.setPosition(left + 6, 45).setWordWrapWidth(msgWidth - 12);
    this.turnText?.setPosition(left + 22, 15);
    this.yardTexts.forEach((text, index) => {
      const col = YARD_COL[index] ?? 0;
      const row = YARD_ROW[index] ?? 0;
      text.setPosition(left + col * cell + 8, top + row * cell + 12);
    });

    this.drawBoard();
    this.refresh(false);
  }

  /** Legacy 600px board space to screen pixels, snapped to whole pixels. */
  private toScreen(boardX: number, boardY: number): Point {
    const { left, top, cell } = this.metrics;
    return {
      x: Math.round(left + (boardX / CELL) * cell),
      y: Math.round(top + (boardY / CELL) * cell),
    };
  }

  /* --------------------------------- board ---------------------------------- */

  private drawBoard(): void {
    const g = this.boardGraphics;
    if (!g) return;
    const { left, top, size } = this.metrics;
    const pad = 8;
    g.clear();

    // Silver application frame with a hard shadow, then a black sunken well.
    hardShadow(g, left - pad, top - pad, size + pad * 2, size + pad * 2, 3);
    bevelRect(g, left - pad, top - pad, size + pad * 2, size + pad * 2, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    bevelRect(g, left - pad + 2, top - pad + 2, size + pad * 2 - 4, size + pad * 2 - 4, {
      raised: false,
      fill: INK,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });

    // Paper playing surface; every cell sits on the 15x15 board grid.
    pixelRect(g, left, top, size, size, PAPER);

    TEAMS.forEach((team, seat) => this.drawYard(g, team, seat));
    this.drawTrack(g);
    this.drawCenter(g);
  }

  private drawYard(g: Phaser.GameObjects.Graphics, team: TeamStyle, seat: number): void {
    const { left, top, cell } = this.metrics;
    const x = left + (YARD_COL[seat] ?? 0) * cell;
    const y = top + (YARD_ROW[seat] ?? 0) * cell;
    const w = 6 * cell;

    // Team frame, navy title strip and a sunken, dithered field.
    bevelRect(g, x + 2, y + 2, w - 4, w - 4, {
      fill: team.dark,
      light: team.main,
      dark: INK,
      thickness: 2,
    });
    pixelRect(g, x + 4, y + 4, w - 8, 16, team.main);
    pixelRect(g, x + 4, y + 19, w - 8, 1, INK);
    wellRect(g, x + 4, y + 20, w - 8, w - 24, team.dark, {
      light: INK,
      dark: team.main,
      thickness: 2,
    });
    ditherFill(g, x + 6, y + 22, w - 12, w - 28, team.dark, team.main, DITHER.check25, 4);

    // Parking sockets: a raised team ring around a dark hole.
    for (const point of YARD_SLOTS[seat] ?? []) {
      const centre = this.toScreen(point.x, point.y);
      const r = Math.max(7, Math.floor(cell * 0.55));
      bevelRect(g, centre.x - r, centre.y - r, r * 2, r * 2, {
        fill: team.main,
        light: CHROME_LIGHT,
        dark: team.dark,
        thickness: 2,
      });
      wellRect(g, centre.x - r + 3, centre.y - r + 3, r * 2 - 6, r * 2 - 6, MIX.night, {
        light: INK,
        dark: team.main,
        thickness: 2,
      });
    }
  }

  private drawTrack(g: Phaser.GameObjects.Graphics): void {
    TRACK.forEach((coord, index) => {
      const startSeat = SEAT_START.indexOf(index);
      const team = isSeat(startSeat) ? teamFor(startSeat) : null;
      const safe = SAFE_TRACK.includes(index);
      this.drawPathCell(g, coord, team, safe ? (team ? CHROME_LIGHT : SAFE_STAR) : null);
    });
    SEAT_STRETCH.forEach((cells, index) => {
      const team = teamFor(isSeat(index) ? index : 0);
      for (const coord of cells) this.drawPathCell(g, coord, team, null, true);
    });
  }

  private drawPathCell(
    g: Phaser.GameObjects.Graphics,
    coord: CellCoord,
    team: TeamStyle | null,
    star: number | null,
    stretch = false,
  ): void {
    const { left, top, cell } = this.metrics;
    const x = left + coord[0] * cell;
    const y = top + coord[1] * cell;
    const inset = 1;
    const span = cell - inset * 2;
    bevelRect(g, x + inset, y + inset, span, span, {
      fill: team ? team.main : CHROME,
      light: CHROME_LIGHT,
      dark: team ? team.dark : CHROME_DARK,
      thickness: 2,
    });
    if (stretch) {
      const mid = Math.floor(cell / 2);
      pixelRect(g, x + mid - 1, y + 6, 2, Math.max(2, cell - 12), team ? team.dark : CHROME_DARK);
    }
    if (star !== null) {
      stampSprite(
        g,
        SPARKLE,
        { "#": star },
        x + Math.floor(cell / 2),
        y + Math.floor(cell / 2),
        cell >= 32 ? 2 : 1,
      );
    }
  }

  private drawCenter(g: Phaser.GameObjects.Graphics): void {
    const { left, top, cell } = this.metrics;
    const x = left + 6 * cell;
    const y = top + 6 * cell;
    const w = 3 * cell;
    const mx = x + Math.floor(w / 2);
    const my = y + Math.floor(w / 2);

    wellRect(g, x, y, w, w, INK, { light: INK, dark: CHROME, thickness: 2 });

    const tri = (points: readonly (readonly [number, number])[], seat: Seat): void => {
      const team = teamFor(seat);
      fillPolygon(g, points, team.main);
      const [a, b] = points;
      if (!a || !b) return;
      pixelLine(g, a[0], a[1], mx, my, team.dark, 2);
      pixelLine(g, b[0], b[1], mx, my, team.dark, 2);
      pixelLine(g, a[0], a[1], b[0], b[1], CHROME_LIGHT, 2);
    };
    tri([[x, y], [x, y + w], [mx, my]], 0);
    tri([[x, y], [x + w, y], [mx, my]], 2);
    tri([[x + w, y], [x + w, y + w], [mx, my]], 1);
    tri([[x, y + w], [x + w, y + w], [mx, my]], 3);

    // Home sockets inside each triangle.
    HOME_SPOTS.forEach((spots, index) => {
      const team = teamFor(isSeat(index) ? index : 0);
      for (const point of spots) {
        const centre = this.toScreen(point.x, point.y);
        const r = Math.max(3, Math.floor(cell * 0.14));
        pixelEllipse(g, centre.x, centre.y, r, r, team.dark);
        pixelEllipseOutline(g, centre.x, centre.y, r, r, CHROME_LIGHT, 1);
      }
    });

    // Centre hub, a small beveled diamond.
    const hub = Math.max(7, Math.floor(cell * 0.28));
    fillPolygon(
      g,
      [[mx, my - hub], [mx + hub, my], [mx, my + hub], [mx - hub, my]],
      CHROME,
    );
    pixelLine(g, mx, my - hub, mx + hub, my, CHROME_LIGHT, 2);
    pixelLine(g, mx, my - hub, mx - hub, my, CHROME_LIGHT, 2);
    pixelLine(g, mx, my + hub, mx + hub, my, CHROME_DARK, 2);
    pixelLine(g, mx, my + hub, mx - hub, my, CHROME_DARK, 2);
    pixelRect(g, mx - 2, my - 2, 4, 4, VGA.yellow);
  }

  /* -------------------------------- rendering ------------------------------- */

  private refresh(animate: boolean): void {
    const layer = this.pawnLayer;
    if (!layer) return;
    const move = animate ? this.session.consumeLastMove() : null;
    this.tweens.killAll();
    layer.removeAll(true);

    const state = this.session.state;
    const groups = new Map<string, number[]>();
    for (const seat of [0, 1, 2, 3] as const) {
      if (seat >= state.activeSeats) continue;
      for (let pawn = 0; pawn < 4; pawn += 1) {
        const key = this.locationKey(seat, pawn);
        const list = groups.get(key) ?? [];
        list.push(seat * 4 + pawn);
        groups.set(key, list);
      }
    }

    for (const list of groups.values()) {
      const offsets = stackOffsets(list.length);
      list.forEach((id, order) => {
        const seat = Math.floor(id / 4) as Seat;
        const pawn = id % 4;
        const position = state.pawns[seat][pawn] ?? -1;
        const base = pawnPoint(seat, position, pawn);
        const offset = offsets[order] ?? { x: 0, y: 0 };
        const target = this.toScreen(base.x + offset.x, base.y + offset.y);
        const container = this.makePawn(seat, pawn, target.x, target.y);
        layer.add(container);
        if (move && move.seat === seat && move.pawn === pawn) {
          const fromBase = pawnPoint(seat, move.from, pawn);
          const from = this.toScreen(fromBase.x + offset.x, fromBase.y + offset.y);
          container.setPosition(from.x, from.y);
          this.tweens.add({
            targets: container,
            x: target.x,
            y: target.y,
            duration: 240,
            ease: (t: number) => Math.floor(t * 4) / 4,
          });
        }
      });
    }

    this.msgText?.setText(state.msg || "Roll the die to move.");
    this.drawDie();
    this.drawTurn();
    this.updateLabels();
  }

  private locationKey(seat: Seat, pawn: number): string {
    const position = this.session.state.pawns[seat][pawn] ?? -1;
    if (position === -1 || position === HOME_POS) return `u${seat}-${pawn}`;
    if (position <= 50) return `t${trackCellIndex(seat, position)}`;
    return `s${seat}-${position}`;
  }

  private makePawn(
    seat: Seat,
    pawn: number,
    x: number,
    y: number,
  ): Phaser.GameObjects.Container {
    const cell = this.metrics.cell;
    const team = teamFor(seat);
    const position = this.session.state.pawns[seat][pawn] ?? -1;
    const homed = position >= HOME_POS;
    const r = Math.max(homed ? 4 : 5, Math.floor(cell * (homed ? 0.16 : 0.3)));
    const canPick =
      !this.isFrozen() &&
      this.session.canHumanChoose &&
      seat === this.session.onlineSeat &&
      this.session.state.movable.includes(pawn);
    const hinted = seat === this.session.onlineSeat && this.session.hintPawnIndex === pawn;

    // Chunky beveled token: hard shadow, dark rim, bright face, gloss, pip.
    // Drawn around the container origin so the container carries the position.
    const body = this.add.graphics();
    pixelEllipse(body, 1, 2, r, Math.max(1, r - 1), INK);
    pixelEllipse(body, 0, 0, r, r, team.dark);
    pixelEllipse(body, -1, -1, Math.max(1, r - 1), Math.max(1, r - 1), team.main);
    pixelEllipse(body, 1, 1, Math.max(1, r - 2), Math.max(1, r - 2), team.dark);
    pixelEllipse(body, 0, 0, Math.max(1, r - 2), Math.max(1, r - 2), team.main);
    if (r >= 5) {
      const gloss = Math.max(2, r - 3);
      pixelRect(body, -gloss, -Math.max(2, r - 2), gloss, 1, CHROME_LIGHT);
      pixelRect(body, -Math.max(2, r - 2), -gloss, 1, gloss, CHROME_LIGHT);
      pixelRect(body, -1, -1, 2, 2, team.dark);
    }

    const ring = this.add.graphics();
    if (canPick || hinted) {
      pixelEllipseOutline(ring, 0, 0, r + 3, r + 3, hinted ? VGA.lime : VGA.yellow, 2);
      this.tweens.add({
        targets: ring,
        alpha: { from: 1, to: 0.35 },
        duration: 640,
        ease: (t: number) => Math.floor(t * 3) / 3,
        yoyo: true,
        repeat: -1,
      });
    }

    const container = this.add.container(x, y, [ring, body]);
    container.setInteractive(
      new Phaser.Geom.Circle(0, 0, Math.max(12, r + 8)),
      Phaser.Geom.Circle.Contains,
    );
    container.on("pointerdown", () => this.tryChoose(pawn));
    return container;
  }

  private drawDie(): void {
    const g = this.dieGraphics;
    if (!g) return;
    g.clear();
    const size = 44;
    const x = Math.round(this.dieX - size / 2);
    const y = Math.round(this.dieY - size / 2);
    const armed = this.canRoll;

    hardShadow(g, x, y, size, size, 2);
    bevelRect(g, x, y, size, size, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    wellRect(g, x + 4, y + 4, size - 8, size - 8, PAPER, {
      light: CHROME_LIGHT,
      dark: CHROME,
      thickness: 1,
    });
    if (armed) {
      const t = 2;
      pixelRect(g, x - 2, y - 2, size + 4, t, VGA.yellow);
      pixelRect(g, x - 2, y + size, size + 4, t, VGA.yellow);
      pixelRect(g, x - 2, y - 2, t, size + 4, VGA.yellow);
      pixelRect(g, x + size, y - 2, t, size + 4, VGA.yellow);
    }

    const pips = PIPS[this.session.state.dice] ?? PIPS[6] ?? [];
    const ratio = size / 64;
    const pip = Math.max(3, Math.round(size / 8));
    const half = Math.floor(pip / 2);
    for (const [pipX, pipY] of pips) {
      const cx = Math.round(x + pipX * ratio);
      const cy = Math.round(y + pipY * ratio);
      pixelRect(g, cx - half + 1, cy - half + 1, pip, pip, CHROME);
      pixelRect(g, cx - half, cy - half, pip, pip, INK);
    }

    const forced = this.session.forceDice;
    this.forceLabel?.setText(forced ? `NEXT \u00b7 ${forced}` : armed ? "ROLL" : "");
    this.forceLabel?.setColor(hex(forced ? VGA.yellow : armed ? CHROME_LIGHT : CHROME));
  }

  private drawTurn(): void {
    const g = this.turnGraphics;
    if (!g) return;
    g.clear();
    const { left, top, cell } = this.metrics;
    const state = this.session.state;
    const seat = this.session.over ? (state.winner ?? state.turn) : state.turn;
    const team = teamFor(seat);

    // Turn plaque and message well in the strip above the board.
    const plaqueW = Math.max(96, Math.min(220, this.dieX - 30 - left - 8));
    bevelRect(g, left, 4, plaqueW, 22, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    pixelRect(g, left + 6, 10, 10, 10, team.main);
    pixelRect(g, left + 6, 19, 10, 1, team.dark);
    pixelRect(g, left + 15, 10, 1, 10, team.dark);

    const msgWidth = Math.max(80, this.dieX - left - 76);
    wellRect(g, left, 30, msgWidth, 30, PAPER, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });

    if (this.session.over) return;

    // Active yard: a yellow frame around the field plus a title-bar lamp.
    const x = left + (YARD_COL[seat] ?? 0) * cell;
    const y = top + (YARD_ROW[seat] ?? 0) * cell;
    const w = 6 * cell;
    const t = 2;
    pixelRect(g, x + 4, y + 20, w - 8, t, VGA.yellow);
    pixelRect(g, x + 4, y + w - 6, w - 8, t, VGA.yellow);
    pixelRect(g, x + 4, y + 20, t, w - 24, VGA.yellow);
    pixelRect(g, x + w - 6, y + 20, t, w - 24, VGA.yellow);
    pixelRect(g, x + w - 16, y + 9, 6, 6, VGA.yellow);
  }

  private updateLabels(): void {
    const state = this.session.state;
    const { left } = this.metrics;
    const seat = this.session.over ? (state.winner ?? state.turn) : state.turn;

    this.yardTexts.forEach((text, index) => {
      const name = SEAT_LABELS[index]?.toUpperCase() ?? "?";
      const active = index < state.activeSeats;
      const home = homeCount(state.pawns[index as Seat] ?? []);
      text.setText(active ? `${name} ${home}/4` : name);
    });

    const plaqueW = Math.max(96, Math.min(220, this.dieX - 30 - left - 8));
    const status = this.plaqueStatus();
    const name = SEAT_LABELS[seat]?.toUpperCase() ?? "";
    this.turnText?.setText(plaqueW < 160 ? status : `${name} \u00b7 ${status}`);
  }
}

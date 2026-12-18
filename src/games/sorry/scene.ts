/*
 * Phaser view for Sorry. Rules and campaign state live in logic.ts /
 * levels.ts / session.ts; this file rebuilds the legacy 13x9 board, draws the
 * pawns and card rack, and wires pointer, keyboard and touch-pad input.
 *
 * Visuals follow the retro OS 9x pixel kit: a dithered desktop, a silver board
 * window with beveled track cells, four VGA team home areas, a mini card rack
 * and chunky beveled pawns. Rules, scoring and AI stay in the session.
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
  pixelRect,
  pixelTextStyle,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import {
  BOARD_HEIGHT,
  BOARD_WIDTH,
  BRANCH,
  CELL,
  LOOP,
  PAWNS_PER_SEAT,
  PEN,
  SEAT_LABELS,
  SEAT_START,
  cardHint,
  cardName,
  homeCount,
  homeSlot,
  locationKey,
  progressPos,
  stackOffsets,
  type Point,
  type Seat,
  type SorryCard,
} from "./logic";
import { CAMPAIGN_LEVELS, levelLabel } from "./levels";
import {
  SorrySession,
  type SorryHint,
  type SorryMove,
  type SorryMoveEntry,
  type SorryResult,
} from "./session";

/* Sorry has no cartridge entry in the shared palette yet, so this keeps the
 * neutral fallback while the four seats layer the VGA team colours on top. */
const C = cartridge("sorry");

const DESKTOP = C.field;
const DESKTOP_DEEP = C.fieldDeep;

const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const PAPER = VGA.white;
const INK = VGA.black;

interface TeamStyle {
  main: number;
  dark: number;
  /** Readable marker/text on the team colour. */
  ink: number;
}

const RED_TEAM: TeamStyle = { main: VGA.red, dark: MIX.deepMaroon, ink: VGA.white };
const BLUE_TEAM: TeamStyle = { main: VGA.blue, dark: MIX.deepNavy, ink: VGA.white };
const GREEN_TEAM: TeamStyle = { main: VGA.green, dark: MIX.deepGreen, ink: VGA.white };
const GOLD_TEAM: TeamStyle = { main: VGA.yellow, dark: MIX.deepOlive, ink: VGA.black };
const TEAMS = [RED_TEAM, BLUE_TEAM, GREEN_TEAM, GOLD_TEAM] as const;

function teamFor(seat: Seat): TeamStyle {
  return TEAMS[seat] ?? RED_TEAM;
}

/* Pennant stamped at the end of each home branch; `#` takes the seat ink. */
const FLAG = [
  "#.....",
  "###...",
  "#####.",
  "###...",
  "#.....",
  "#.....",
  "#.....",
  "#.....",
] as const;

const HOP_MS = 170;
const HOP_LEAD_MS = 140;
const HINT_MS = 2600;
const RESULT_DELAY_MS = 650;
const DISCARD_MS = 1100;
const REVEAL_MS = 6000;

export interface SorrySceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

interface BoardMetrics {
  left: number;
  top: number;
  scale: number;
}

interface PawnNode {
  container: Phaser.GameObjects.Container;
}

interface CellStyle {
  fill: number;
  dark: number;
  light?: number;
  arrow?: boolean;
  arrowColor?: number;
  arrowDx?: number;
  arrowDy?: number;
}

export class SorryScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: SorrySceneHooks;
  readonly session: SorrySession;

  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private boardGraphics: Phaser.GameObjects.Graphics | null = null;
  private cardGraphics: Phaser.GameObjects.Graphics | null = null;
  private labelLayer: Phaser.GameObjects.Container | null = null;
  private pawnLayer: Phaser.GameObjects.Container | null = null;
  private cardZone: Phaser.GameObjects.Rectangle | null = null;
  private cardGlyph: Phaser.GameObjects.Text | null = null;
  private cardTitleText: Phaser.GameObjects.Text | null = null;
  private cardHintText: Phaser.GameObjects.Text | null = null;
  private cardButtonText: Phaser.GameObjects.Text | null = null;

  private metrics: BoardMetrics = { left: 0, top: 0, scale: 1 };
  private cardY = 0;
  private cardH = 72;

  private pawnNodes: Array<PawnNode | null> = [];
  private hint: SorryHint = null;
  private notice: string | null = null;
  private busy = false;
  private lastMoveId = 0;
  private hopToken = 0;

  private aiTimer: Phaser.Time.TimerEvent | null = null;
  private autoTimer: Phaser.Time.TimerEvent | null = null;
  private hintTimer: Phaser.Time.TimerEvent | null = null;
  private animTimer: Phaser.Time.TimerEvent | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, hooks: SorrySceneHooks) {
    super("sorry");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new SorrySession({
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
        patternTexture(this, "sorry-desktop", DESKTOP, DESKTOP_DEEP, DITHER.check50, 2),
      )
      .setOrigin(0, 0)
      .setDepth(-1);
    this.boardGraphics = this.add.graphics().setDepth(0);
    this.cardGraphics = this.add.graphics().setDepth(1);
    this.labelLayer = this.add.container(0, 0).setDepth(2);
    this.pawnLayer = this.add.container(0, 0).setDepth(4);

    this.cardGlyph = this.add
      .text(0, 0, "", pixelTextStyle(32, hex(INK), { family: "display" }))
      .setOrigin(0.5)
      .setDepth(2);
    this.cardTitleText = this.add
      .text(0, 0, "", pixelTextStyle(14, hex(INK), { bold: true }))
      .setDepth(2);
    this.cardHintText = this.add
      .text(0, 0, "", { ...pixelTextStyle(12, hex(MIX.inkMuted)), lineSpacing: 2 })
      .setDepth(2);
    this.cardButtonText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(VGA.white), { bold: true }))
      .setOrigin(0.5)
      .setDepth(2);
    this.cardZone = this.add
      .rectangle(0, 0, 10, 10, 0xffffff, 0.001)
      .setDepth(3)
      .setInteractive({ useHandCursor: true });
    this.cardZone.on("pointerdown", () => this.primary());

    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.shutdown());
    this.updateHud();
  }

  private onlineSeq = -1;

  private syncOnline(): void {
    if (!this.session.onlineMode) return;
    const seq = this.session.state.seq;
    if (seq === this.onlineSeq) return;
    this.onlineSeq = seq;
    this.afterSession();
  }

  update(): void {
    this.syncOnline();
    this.pollPad();
    this.drive();
  }

  /* ------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    this.drainPad();
    this.cancelFlow();
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.cancelAll();
    this.tweens.killAll();
    this.session.restart();
    this.resetView();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.cancelAll();
    this.tweens.killAll();
    this.session.next();
    this.resetView();
  }

  /** Pause menu: wipe progress and start the campaign over. */
  newGame(): void {
    if (this.session.onlineMode) return;
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.cancelAll();
    this.tweens.killAll();
    this.session.newGame();
    this.resetView();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    if (this.session.onlineMode) return;
    this.shell.hideDialog("result");
    this.cancelAll();
    this.tweens.killAll();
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

  get forcedCard(): SorryCard | null {
    return this.session.state.forcedCard;
  }

  get over(): boolean {
    return this.session.over;
  }

  armCard(card: SorryCard): void {
    this.cancelAnimation();
    this.session.armCard(card);
    this.afterSession();
  }

  warpHome(index: number): void {
    this.cancelAnimation();
    this.session.warpHome(index);
    this.afterSession();
  }

  resetFoe(): void {
    this.cancelAnimation();
    this.session.resetFoe();
    this.afterSession();
  }

  skipFoe(): void {
    this.cancelAi();
    this.session.skipFoe();
    this.afterSession();
  }

  winInstantly(): void {
    this.cancelAnimation();
    this.session.winInstantly();
    this.afterSession();
  }

  /* -------------------------------- lifecycle ------------------------------- */

  private shutdown(): void {
    this.scale.off("resize", this.layout, this);
    this.cancelAll();
    this.tweens.killAll();
    this.input.keyboard?.off("keydown", this.handleKey, this);
  }

  private resetView(): void {
    this.hint = null;
    this.notice = null;
    this.busy = false;
    this.lastMoveId = 0;
    this.paintPawns();
    this.drawCardPanel();
    this.updateHud();
  }

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.session.over;
  }

  private cancelAnimation(): void {
    this.hopToken += 1;
    this.animTimer?.remove(false);
    this.animTimer = null;
    this.busy = false;
  }

  private cancelAi(): void {
    this.aiTimer?.remove(false);
    this.aiTimer = null;
  }

  private cancelAuto(): void {
    this.autoTimer?.remove(false);
    this.autoTimer = null;
  }

  private cancelFlow(): void {
    this.cancelAi();
    this.cancelAuto();
  }

  private cancelAll(): void {
    this.cancelAnimation();
    this.cancelFlow();
    this.hintTimer?.remove(false);
    this.hintTimer = null;
    this.resultTimer?.remove(false);
    this.resultTimer = null;
  }

  private drainPad(): void {
    for (const control of ["draw", "pawn1", "pawn2", "pawn3", "split13", "split22", "hint"]) {
      this.shell.consumePress(0, control);
    }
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
    if (target instanceof HTMLElement && target.closest("button") && (event.code === "Space" || event.code === "Enter")) {
      return;
    }

    switch (event.code) {
      case "KeyH":
        event.preventDefault();
        this.toggleHelp();
        return;
      case "KeyC":
        event.preventDefault();
        this.toggleCheats();
        return;
      case "KeyI":
        event.preventDefault();
        this.showHint();
        return;
      case "KeyR":
        if (this.shell.isPaused()) return;
        event.preventDefault();
        this.restartLevel();
        return;
      case "KeyN":
        if (this.shell.isPaused()) return;
        event.preventDefault();
        this.nextLevel();
        return;
      case "Space":
      case "Enter":
        event.preventDefault();
        this.primary();
        return;
      case "Digit1":
      case "Numpad1":
        event.preventDefault();
        this.tryPick(0);
        return;
      case "Digit2":
      case "Numpad2":
        event.preventDefault();
        this.tryPick(1);
        return;
      case "Digit3":
      case "Numpad3":
        event.preventDefault();
        this.tryPick(2);
        return;
      case "KeyZ":
        event.preventDefault();
        this.trySplit("1+3");
        return;
      case "KeyX":
        event.preventDefault();
        this.trySplit("2+2");
        return;
      default:
        return;
    }
  }

  private toggleHelp(): void {
    if (this.shell.isPaused()) return;
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    this.shell.hideDialog("cheats");
    this.hooks.onHelp();
  }

  private toggleCheats(): void {
    if (this.shell.isPaused()) return;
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
    if (this.shell.consumePress(0, "draw")) this.primary();
    if (this.shell.consumePress(0, "pawn1")) this.tryPick(0);
    if (this.shell.consumePress(0, "pawn2")) this.tryPick(1);
    if (this.shell.consumePress(0, "pawn3")) this.tryPick(2);
    if (this.shell.consumePress(0, "split13")) this.trySplit("1+3");
    if (this.shell.consumePress(0, "split22")) this.trySplit("2+2");
    if (this.shell.consumePress(0, "hint")) this.showHint();
  }

  /* --------------------------------- actions -------------------------------- */

  private primary(): void {
    if (this.isFrozen() || this.busy) return;
    const state = this.session.state;
    if (state.turn !== this.session.onlineSeat) return;
    if (state.phase === "draw") {
      if (this.session.draw()) this.afterSession();
    } else if (state.phase === "reveal") {
      if (this.session.playCard()) this.afterSession();
    } else if (state.phase === "discard") {
      this.cancelAuto();
      this.session.endTurn();
      this.afterSession();
    }
  }

  private tryPick(index: number): void {
    if (this.isFrozen() || this.busy) return;
    const state = this.session.state;
    const seat = this.session.onlineSeat;
    if (state.turn !== seat) return;
    const pl: Seat =
      state.phase === "choose" && state.pick?.kind === "sorry"
        ? (this.session.targets().find((entry) => entry.kind === "target" && entry.pi === index)?.pl ?? seat)
        : seat;
    if (this.session.pick(pl, index)) this.afterSession();
  }

  private tryPickPawn(pl: Seat, pi: number): void {
    if (this.isFrozen() || this.busy) return;
    const state = this.session.state;
    if (state.turn !== this.session.onlineSeat) return;
    if (this.session.pick(pl, pi)) this.afterSession();
  }

  private trySplit(mode: string): void {
    if (this.isFrozen() || this.busy) return;
    if (this.session.setSplit(mode)) this.afterSession();
  }

  private showHint(): void {
    if (this.isFrozen() || this.busy) return;
    const hint = this.session.showHint();
    this.hint = hint;
    if (!hint) {
      this.setNotice("No hint available right now.");
      return;
    }
    this.setNotice(
      hint.kind === "pawn"
        ? `Hint: ${SEAT_LABELS[hint.pl]} pawn ${hint.pi + 1}.`
        : `Hint: split ${hint.mode}.`,
    );
    this.paintPawns();
    this.hintTimer?.remove(false);
    this.hintTimer = this.time.delayedCall(HINT_MS, () => {
      this.hintTimer = null;
      this.hint = null;
      this.notice = null;
      this.session.clearHint();
      this.paintPawns();
      this.drawCardPanel();
    });
  }

  private setNotice(text: string | null): void {
    this.notice = text;
    this.drawCardPanel();
  }

  /** Runs after any session action: animates a move or repaints the board. */
  private afterSession(): void {
    this.cancelAuto();
    this.clearHintState();
    this.updateHud();
    this.drawCardPanel();
    const state = this.session.state;
    if (state.moves && state.moves.id !== this.lastMoveId) {
      this.lastMoveId = state.moves.id;
      this.startAnimation(state.moves);
      return;
    }
    this.paintPawns();
  }

  private clearHintState(): void {
    this.hintTimer?.remove(false);
    this.hintTimer = null;
    this.hint = null;
    this.notice = null;
    this.session.clearHint();
  }

  /* ------------------------------- turn driver ------------------------------ */

  private drive(): void {
    if (this.isFrozen()) {
      this.cancelFlow();
      return;
    }
    const state = this.session.state;
    if (this.busy || state.phase === "anim") return;
    if (this.session.onlineMode && state.turn !== this.session.onlineSeat) return;
    if (state.phase === "discard") {
      if (!this.autoTimer) {
        this.autoTimer = this.time.delayedCall(DISCARD_MS, () => {
          this.autoTimer = null;
          if (this.isFrozen()) return;
          this.session.endTurn();
          this.afterSession();
        });
      }
      return;
    }
    if (state.phase === "reveal" && state.turn === this.session.onlineSeat) {
      if (!this.autoTimer) {
        this.autoTimer = this.time.delayedCall(REVEAL_MS, () => {
          this.autoTimer = null;
          if (this.isFrozen()) return;
          if (this.session.playCard()) this.afterSession();
        });
      }
      return;
    }
    if (this.session.onlineMode) return;
    if (state.turn !== 1) return;
    if (this.aiTimer) return;
    this.aiTimer = this.time.delayedCall(this.aiDelay(), () => {
      this.aiTimer = null;
      if (this.isFrozen()) return;
      if (!this.session.aiStep()) return;
      this.afterSession();
    });
  }

  private aiDelay(): number {
    switch (this.session.state.phase) {
      case "draw":
        return 900;
      case "reveal":
        return 1300;
      case "choose":
        return 850;
      case "splitpick":
        return 750;
      case "leg":
        return 750;
      default:
        return 600;
    }
  }

  /* -------------------------------- animation ------------------------------- */

  private startAnimation(move: SorryMove): void {
    this.busy = true;
    this.cancelFlow();
    const token = ++this.hopToken;
    const entries: SorryMoveEntry[] = move.list.slice();
    const next = (): void => {
      if (token !== this.hopToken) return;
      const entry = entries.shift();
      if (!entry) {
        this.finishAnimation();
        return;
      }
      this.hopEntry(entry, 0, next, token);
    };
    next();
  }

  private hopEntry(entry: SorryMoveEntry, index: number, done: () => void, token: number): void {
    if (token !== this.hopToken) return;
    const node = this.pawnNodes[entry.pl * PAWNS_PER_SEAT + entry.pi];
    const target = entry.path[index];
    if (!node || target === undefined) {
      done();
      return;
    }
    const base = progressPos(entry.pl, entry.pi, target);
    const point = this.toScreen(base.x, base.y);
    node.container.setPosition(point.x, point.y);
    // Stepped hop: a quick pop on each cell instead of a smooth glide.
    node.container.setScale(1.14);
    this.tweens.add({
      targets: node.container,
      scaleX: 1,
      scaleY: 1,
      duration: Math.max(60, HOP_MS - 30),
      ease: (t: number) => Math.floor(t * 3) / 3,
    });
    this.animTimer = this.time.delayedCall(index === 0 ? HOP_LEAD_MS : HOP_MS, () => {
      this.animTimer = null;
      this.hopEntry(entry, index + 1, done, token);
    });
  }

  private finishAnimation(): void {
    this.animTimer = null;
    this.busy = false;
    this.session.completeAnim();
    this.updateHud();
    this.paintPawns();
    this.drawCardPanel();
  }

  /* ---------------------------------- board --------------------------------- */

  private layout(): void {
    const width = this.scale.width;
    const height = this.scale.height;
    const margin = 10;
    const padReserve = width < 480 ? 96 : 82;
    const cardH = Math.max(64, Math.min(92, height * 0.17));
    const availH = Math.max(120, height - padReserve - cardH - 20);
    const scale = Math.max(
      0.2,
      Math.min((width - margin * 2) / BOARD_WIDTH, availH / BOARD_HEIGHT),
    );
    const boardW = BOARD_WIDTH * scale;
    const boardH = BOARD_HEIGHT * scale;
    const left = (width - boardW) / 2;
    const top = margin + Math.max(0, (availH - boardH) / 2);
    this.metrics = { left, top, scale };
    this.cardH = cardH;
    this.cardY = Math.min(top + boardH + 10, height - padReserve - cardH);

    this.desktop?.setSize(width, height);

    this.drawBoard();
    this.paintPawns();
    this.drawCardPanel();
  }

  private toScreen(boardX: number, boardY: number): Point {
    const { left, top, scale } = this.metrics;
    return { x: left + boardX * scale, y: top + boardY * scale };
  }

  /** Nearest tested pixel-font step for UI labels. */
  private uiTextSize(): 12 | 14 | 16 {
    const scale = this.metrics.scale;
    if (scale >= 1.5) return 16;
    if (scale >= 0.95) return 14;
    return 12;
  }

  /** Nearest tested pixel-font step for the display face. */
  private displayTextSize(): 16 | 24 | 32 {
    const scale = this.metrics.scale;
    if (scale >= 1.5) return 32;
    if (scale >= 0.95) return 24;
    return 16;
  }

  private drawBoard(): void {
    const graphics = this.boardGraphics;
    if (!graphics) return;
    this.labelLayer?.removeAll(true);
    const { left, top, scale } = this.metrics;
    const px = (value: number): number => Math.round(left + value * scale);
    const py = (value: number): number => Math.round(top + value * scale);
    const span = (value: number): number => Math.max(1, Math.round(value * scale));
    graphics.clear();

    const boardW = Math.round(BOARD_WIDTH * scale);
    const boardH = Math.round(BOARD_HEIGHT * scale);
    const pad = 5;

    // Silver application frame with a hard shadow, then a sunken black well.
    hardShadow(graphics, px(0) - pad, py(0) - pad, boardW + pad * 2, boardH + pad * 2, 3);
    bevelRect(graphics, px(0) - pad, py(0) - pad, boardW + pad * 2, boardH + pad * 2, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    bevelRect(graphics, px(0) - pad + 2, py(0) - pad + 2, boardW + pad * 2 - 4, boardH + pad * 2 - 4, {
      raised: false,
      fill: INK,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });

    // Paper playing surface with a faint dither so large white areas breathe.
    pixelRect(graphics, px(0), py(0), boardW, boardH, PAPER);
    ditherFill(graphics, px(0), py(0), boardW, boardH, PAPER, MIX.silverLight, DITHER.check25, 4);

    // Shared loop: beveled cells, team start squares and direction arrows.
    LOOP.forEach((coord, index) => {
      const [column, row] = coord;
      const startSeat = SEAT_START.indexOf(index);
      const team = startSeat >= 0 ? teamFor(startSeat as Seat) : null;
      const next = LOOP[(index + 1) % LOOP.length] ?? coord;
      this.drawTrackCell(graphics, px, py, column, row, {
        fill: team ? team.main : CHROME,
        dark: team ? team.dark : CHROME_DARK,
        arrow: startSeat >= 0 || index % 5 === 0,
        arrowColor: team ? team.ink : CHROME_DARK,
        arrowDx: next[0] - column,
        arrowDy: next[1] - row,
      });
    });

    // Home branches: two team cells then a dark flag cell.
    BRANCH.forEach((cells, seatIndex) => {
      const team = teamFor(seatIndex as Seat);
      cells.forEach(([column, row], index) => {
        const last = index === cells.length - 1;
        const next = cells[index + 1];
        this.drawTrackCell(graphics, px, py, column, row, {
          fill: last ? team.dark : team.main,
          dark: last ? INK : team.dark,
          light: last ? team.main : CHROME_LIGHT,
          arrow: next !== undefined,
          arrowColor: team.ink,
          arrowDx: next ? next[0] - column : 0,
          arrowDy: next ? next[1] - row : 0,
        });
      });
    });

    // Flags and three finish berths around each branch end.
    BRANCH.forEach((cells, seatIndex) => {
      const cell = cells[cells.length - 1];
      if (!cell) return;
      const seat = seatIndex as Seat;
      const team = teamFor(seat);
      const cx = px(cell[0] * CELL + CELL / 2);
      const cy = py(cell[1] * CELL + CELL / 2);
      stampSprite(graphics, FLAG, { "#": team.ink }, cx, cy, Math.max(1, Math.round(scale)));
      for (let pawn = 0; pawn < PAWNS_PER_SEAT; pawn += 1) {
        const slot = homeSlot(seat, pawn);
        const sx = px(slot.x);
        const sy = py(slot.y);
        const r = Math.max(2, Math.round(3 * scale));
        pixelRect(graphics, sx - r, sy - r, r * 2, r * 2, INK);
        pixelRect(graphics, sx - r + 1, sy - r + 1, r * 2 - 2, r * 2 - 2, team.main);
      }
    });

    // Four team home areas (pen parking) in VGA colours.
    for (let seat = 0; seat < TEAMS.length; seat += 1) {
      this.drawHome(graphics, px, py, scale, seat as Seat);
    }

    this.drawCenter(graphics, px, py, span);
  }

  private drawTrackCell(
    graphics: Phaser.GameObjects.Graphics,
    px: (value: number) => number,
    py: (value: number) => number,
    column: number,
    row: number,
    style: CellStyle,
  ): void {
    // Derive both edges from the board transform so neighbouring cells tile.
    const x = px(column * CELL);
    const y = py(row * CELL);
    const width = px((column + 1) * CELL) - x;
    const height = py((row + 1) * CELL) - y;
    if (width <= 2 || height <= 2) return;
    const inset = 1;
    bevelRect(graphics, x + inset, y + inset, width - inset * 2, height - inset * 2, {
      fill: style.fill,
      light: style.light ?? CHROME_LIGHT,
      dark: style.dark,
      thickness: 2,
    });
    if (style.arrow && (style.arrowDx || style.arrowDy)) {
      this.drawArrow(
        graphics,
        x + Math.floor(width / 2),
        y + Math.floor(height / 2),
        style.arrowDx ?? 0,
        style.arrowDy ?? 0,
        style.arrowColor ?? CHROME_DARK,
        Math.max(2, Math.round(Math.min(width, height) * 0.14)),
      );
    }
  }

  /** Solid pixel triangle pointing along (dx, dy). */
  private drawArrow(
    graphics: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    dx: number,
    dy: number,
    color: number,
    size: number,
  ): void {
    const len = Math.max(2, Math.round(size));
    const half = Math.max(1, Math.round(size * 0.75));
    const tipX = Math.round(cx + dx * len);
    const tipY = Math.round(cy + dy * len);
    const baseX = Math.round(cx - dx * len * 0.5);
    const baseY = Math.round(cy - dy * len * 0.5);
    const perpX = -dy * half;
    const perpY = dx * half;
    fillPolygon(
      graphics,
      [
        [tipX, tipY],
        [Math.round(baseX + perpX), Math.round(baseY + perpY)],
        [Math.round(baseX - perpX), Math.round(baseY - perpY)],
      ],
      color,
    );
  }

  private drawHome(
    graphics: Phaser.GameObjects.Graphics,
    px: (value: number) => number,
    py: (value: number) => number,
    scale: number,
    seat: Seat,
  ): void {
    const team = teamFor(seat);
    const spots = PEN[seat] ?? [];
    if (!spots.length) return;
    const xs = spots.map((point) => px(point.x));
    const ys = spots.map((point) => py(point.y));
    const r = Math.max(4, Math.round(7 * scale));
    const pad = r + 3;
    const x0 = Math.min(...xs) - pad;
    const y0 = Math.min(...ys) - pad;
    const w = Math.max(24, Math.max(...xs) + pad - x0);
    const h = Math.max(20, Math.max(...ys) + pad - y0);

    // Team window: raised frame with a dithered field and parking pads.
    bevelRect(graphics, x0, y0, w, h, {
      fill: team.main,
      light: CHROME_LIGHT,
      dark: team.dark,
      thickness: 2,
    });
    if (w > 12 && h > 12) {
      ditherFill(graphics, x0 + 2, y0 + 2, w - 4, h - 4, team.main, team.dark, DITHER.check25, 2);
    }
    for (const point of spots) {
      const cx = px(point.x);
      const cy = py(point.y);
      const socket = Math.max(3, Math.round(5 * scale));
      bevelRect(graphics, cx - socket, cy - socket, socket * 2, socket * 2, {
        raised: false,
        fill: team.dark,
        light: team.main,
        dark: INK,
        thickness: 1,
      });
    }
  }

  private drawCenter(
    graphics: Phaser.GameObjects.Graphics,
    px: (value: number) => number,
    py: (value: number) => number,
    span: (value: number) => number,
  ): void {
    const x = px(144);
    const y = py(108);
    const w = span(180);
    const h = span(108);
    if (w < 60 || h < 44) return;

    // Mini OS window: silver frame, navy title strip, sunken content well.
    bevelRect(graphics, x, y, w, h, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    const titleSize = this.displayTextSize();
    const titleH = Math.max(18, titleSize + 4);
    pixelRect(graphics, x + 2, y + 2, w - 4, titleH, VGA.navy);
    pixelRect(graphics, x + 2, y + 2 + titleH, w - 4, 1, MIX.deepNavy);

    const wellX = x + 4;
    const wellY = y + 4 + titleH;
    const wellW = w - 8;
    const wellH = h - titleH - 8;
    wellRect(graphics, wellX, wellY, wellW, wellH, PAPER, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    ditherFill(graphics, wellX + 2, wellY + 2, wellW - 4, wellH - 4, PAPER, MIX.silverLight, DITHER.check25, 2);

    const title = this.add
      .text(x + 6, y + 2 + Math.floor(titleH / 2), "SORRY!", pixelTextStyle(titleSize, hex(VGA.white), { family: "display" }))
      .setOrigin(0, 0.5);
    this.labelLayer?.add(title);
    const levelTag = this.add
      .text(x + w - 6, y + 2 + Math.floor(titleH / 2), `LV ${this.session.levelIndex}`, pixelTextStyle(12, hex(VGA.white), { bold: true }))
      .setOrigin(1, 0.5);
    this.labelLayer?.add(levelTag);

    const ui = this.uiTextSize();
    const cx = wellX + 4;
    const cw = wellW - 8;
    const top = wellY + 4;

    // Turn field: sunken strip with the active seat's colour tick.
    const turnH = ui + 10;
    wellRect(graphics, cx, top, cw, turnH, CHROME_LIGHT, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 1,
    });
    const turnTeam = teamFor(this.session.state.turn);
    pixelRect(graphics, cx + 3, top + 4, 4, turnH - 8, turnTeam.main);
    const status = this.add
      .text(cx + 10, top + 5, this.plaqueText(), pixelTextStyle(ui, hex(INK), { bold: true }))
      .setOrigin(0, 0);
    status.setWordWrapWidth(cw - 14);
    this.labelLayer?.add(status);

    const scenarioY = top + turnH + 5;
    const scoreH = 18;
    const scoreY = wellY + wellH - scoreH - 4;
    if (scoreY - scenarioY >= 16) {
      const scenario = this.add
        .text(cx, scenarioY, `L${this.session.levelIndex} \u00b7 ${this.session.level.scenario}`, pixelTextStyle(12, hex(MIX.inkMuted)))
        .setOrigin(0, 0);
      scenario.setWordWrapWidth(cw);
      this.labelLayer?.add(scenario);
    }

    if (wellH >= 120) {
      this.drawScoreRows(graphics, cx, scenarioY + 16, cw);
    } else if (scoreY > scenarioY + 4) {
      this.drawScoreChips(graphics, cx, scoreY, cw);
    }
  }

  /** Compact seat chips for small plaques. */
  private drawScoreChips(
    graphics: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    width: number,
  ): void {
    const seats = this.session.seats;
    const full = width >= seats.length * 34;
    seats.forEach((seat, index) => {
      const team = teamFor(seat);
      const bx = x + index * (full ? 34 : 20);
      pixelRect(graphics, bx, y + 3, 8, 8, team.main);
      pixelRect(graphics, bx, y + 10, 8, 1, team.dark);
      const count = homeCount(this.session.state.pawns[seat] ?? []);
      const label = this.add
        .text(bx + 10, y, full ? `${count}/3` : String(count), pixelTextStyle(12, hex(INK)))
        .setOrigin(0, 0);
      this.labelLayer?.add(label);
    });
  }

  /** Full scoreboard rows for large plaques: team name and three home slots. */
  private drawScoreRows(
    graphics: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    width: number,
  ): void {
    const rowH = 18;
    for (let seat = 0; seat < TEAMS.length; seat += 1) {
      const team = teamFor(seat as Seat);
      const ry = y + seat * rowH;
      const active = this.session.seats.includes(seat as Seat);
      pixelRect(graphics, x, ry + 3, 8, 8, active ? team.main : CHROME);
      if (active) pixelRect(graphics, x, ry + 10, 8, 1, team.dark);
      const name = this.add
        .text(x + 12, ry, SEAT_LABELS[seat] ?? "", pixelTextStyle(12, hex(active ? INK : CHROME_DARK), { bold: active }))
        .setOrigin(0, 0);
      this.labelLayer?.add(name);
      const count = homeCount(this.session.state.pawns[seat as Seat] ?? []);
      const segW = Math.max(6, Math.floor((width - 96) / PAWNS_PER_SEAT) - 2);
      for (let slot = 0; slot < PAWNS_PER_SEAT; slot += 1) {
        const sx = x + width - (PAWNS_PER_SEAT - slot) * (segW + 2);
        bevelRect(graphics, sx, ry + 2, segW, 9, {
          raised: false,
          fill: slot < count ? team.main : PAPER,
          light: CHROME_LIGHT,
          dark: CHROME_DARK,
          thickness: 1,
        });
      }
    }
  }

  /** Short turn line for the board plaque. */
  private plaqueText(): string {
    const state = this.session.state;
    if (this.session.over) return state.winner === 0 ? "YOU WIN" : "GAME OVER";
    const turn = (SEAT_LABELS[state.turn] ?? "?").toUpperCase();
    const phase =
      state.phase === "choose"
        ? "PICK PAWN"
        : state.phase === "splitpick"
          ? "PICK SPLIT"
          : state.phase === "reveal"
            ? "PLAY CARD"
            : state.phase === "discard"
              ? "PASS"
              : state.phase === "anim"
                ? "MOVING"
                : "DRAW";
    return `${turn} \u00b7 ${phase}`;
  }

  /* ---------------------------------- pawns --------------------------------- */

  private paintPawns(): void {
    const layer = this.pawnLayer;
    if (!layer) return;
    this.tweens.killAll();
    layer.removeAll(true);
    this.pawnNodes = Array.from({ length: PAWNS_PER_SEAT * 4 }, () => null);
    const state = this.session.state;
    const groups = new Map<string, number[]>();
    for (let pl = 0; pl < 4; pl += 1) {
      for (let pi = 0; pi < PAWNS_PER_SEAT; pi += 1) {
        const key = locationKey(pl as Seat, pi, state.pawns[pl]?.[pi] ?? -1);
        const list = groups.get(key) ?? [];
        list.push(pl * PAWNS_PER_SEAT + pi);
        groups.set(key, list);
      }
    }
    for (const list of groups.values()) {
      const offsets = stackOffsets(list.length);
      list.forEach((id, order) => {
        const pl = Math.floor(id / PAWNS_PER_SEAT) as Seat;
        const pi = id % PAWNS_PER_SEAT;
        const progress = state.pawns[pl]?.[pi] ?? -1;
        const base = progressPos(pl, pi, progress);
        const offset = offsets[order] ?? { x: 0, y: 0 };
        const point = this.toScreen(base.x + offset.x, base.y + offset.y);
        const node = this.makePawn(pl, pi, point.x, point.y);
        layer.add(node.container);
        this.pawnNodes[id] = node;
      });
    }
  }

  private makePawn(seat: Seat, pawn: number, x: number, y: number): PawnNode {
    const scale = this.metrics.scale;
    const team = teamFor(seat);
    const r = Math.max(5, Math.floor(CELL * scale * 0.3));

    const ring = this.add.graphics();
    const body = this.add.graphics();
    this.drawPawn(body, r, team);

    const targets = this.session.targets();
    const target = targets.some((entry) => entry.pl === seat && entry.pi === pawn && entry.kind === "target");
    const movable = targets.some((entry) => entry.pl === seat && entry.pi === pawn && entry.kind === "movable");
    const hinted = this.hint?.kind === "pawn" && this.hint.pl === seat && this.hint.pi === pawn;
    if (target || movable || hinted) {
      pixelEllipseOutline(ring, 0, 0, r + 3, r + 3, target ? VGA.yellow : hinted ? VGA.lime : CHROME_LIGHT, 2);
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
      new Phaser.Geom.Circle(0, 0, Math.max(10, 15 * scale)),
      Phaser.Geom.Circle.Contains,
    );
    container.on("pointerdown", () => this.tryPickPawn(seat, pawn));
    return { container };
  }

  /** Chunky beveled pawn: outlined base, tapered body and a round head. */
  private drawPawn(graphics: Phaser.GameObjects.Graphics, r: number, team: TeamStyle): void {
    const baseY = Math.round(r * 0.5);
    const headY = -Math.round(r * 0.55);
    const headR = Math.max(2, Math.round(r * 0.46));
    const baseRy = Math.max(2, Math.round(r * 0.34));
    const neck = Math.max(2, Math.round(r * 0.34));

    // Ink silhouette first so the pawn pops off any socket colour.
    fillPolygon(
      graphics,
      [
        [-Math.round(r * 0.78), baseY],
        [-neck - 1, headY + headR - 1],
        [neck + 1, headY + headR - 1],
        [Math.round(r * 0.78), baseY],
      ],
      INK,
    );
    pixelEllipse(graphics, 0, baseY, r + 1, baseRy + 1, INK);
    pixelEllipse(graphics, 0, headY, headR + 1, headR + 1, INK);

    // Base.
    pixelEllipse(graphics, 0, baseY, r, baseRy, team.dark);
    pixelEllipse(graphics, 0, baseY - 1, Math.max(2, r - 1), baseRy, team.main);

    // Body: dark bevel first, then the bright face shifted up-left.
    fillPolygon(
      graphics,
      [
        [-Math.round(r * 0.66), baseY - 1],
        [-neck, headY + headR],
        [neck, headY + headR],
        [Math.round(r * 0.66), baseY - 1],
      ],
      team.dark,
    );
    fillPolygon(
      graphics,
      [
        [-Math.round(r * 0.56), baseY - 2],
        [-neck + 1, headY + headR - 1],
        [neck - 1, headY + headR - 1],
        [Math.round(r * 0.56), baseY - 2],
      ],
      team.main,
    );

    // Head with a one-pixel bevel and a gloss chip.
    pixelEllipse(graphics, 0, headY, headR, headR, team.dark);
    pixelEllipse(graphics, -1, headY - 1, Math.max(1, headR - 1), Math.max(1, headR - 1), team.main);
    pixelRect(
      graphics,
      -Math.max(1, headR - 3),
      headY - Math.max(2, headR - 1),
      3,
      2,
      CHROME_LIGHT,
    );
  }

  /* -------------------------------- card panel ------------------------------ */

  private drawCardPanel(): void {
    const graphics = this.cardGraphics;
    if (!graphics) return;
    const width = this.scale.width;
    const panelW = Math.min(width - 24, 760);
    const x = Math.round((width - panelW) / 2);
    const y = Math.round(this.cardY);
    const height = Math.round(this.cardH);
    const state = this.session.state;
    const seat = this.session.onlineSeat;
    const canAct =
      !this.busy &&
      !this.isFrozen() &&
      state.turn === seat &&
      (state.phase === "draw" || state.phase === "reveal" || state.phase === "discard");

    graphics.clear();

    // Raised silver card rack with a hard shadow.
    hardShadow(graphics, x, y, panelW, height, 2);
    bevelRect(graphics, x, y, panelW, height, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });

    const innerX = x + 4;
    const innerY = y + 4;
    const innerW = panelW - 8;
    const innerH = height - 8;

    // Team strip marks whose rack this is.
    const team = teamFor(state.turn);
    pixelRect(graphics, innerX, innerY, innerW, 3, team.main);
    pixelRect(graphics, innerX, innerY + 3, innerW, 1, team.dark);

    const wellSize = Math.max(32, Math.min(innerH - 10, 64));
    const wellX = innerX + 2;
    const wellY = innerY + 8 + Math.floor((innerH - 10 - wellSize) / 2);

    // Card stack edge behind the face, then the sunken face well.
    pixelRect(graphics, wellX + 2, wellY + 2, wellSize, wellSize, CHROME_DARK);
    wellRect(graphics, wellX, wellY, wellSize, wellSize, PAPER, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });

    // Pixel suit: a team-coloured diamond in the card corner.
    const suit = teamFor(state.cardBy ?? seat).main;
    const suitX = wellX + 4;
    const suitY = wellY + 4;
    pixelRect(graphics, suitX + 1, suitY, 3, 1, suit);
    pixelRect(graphics, suitX, suitY + 1, 5, 3, suit);
    pixelRect(graphics, suitX + 1, suitY + 4, 3, 1, suit);

    this.drawCardGlyph(
      wellX + Math.floor(wellSize / 2),
      wellY + Math.floor(wellSize / 2) + 1,
      wellSize,
      state.card,
    );

    const buttonW = 72;
    const buttonH = 24;
    const buttonX = x + panelW - buttonW - 8;
    const buttonY = wellY + Math.floor((wellSize - buttonH) / 2);
    const button =
      state.phase === "draw" && state.turn === seat
        ? "DRAW"
        : state.phase === "reveal" && state.cardBy === seat
          ? "PLAY"
          : state.phase === "discard"
            ? "PASS"
            : state.turn !== seat
              ? SEAT_LABELS[state.turn].toUpperCase()
              : "";
    if (button) {
      if (canAct) {
        pixelRect(graphics, buttonX, buttonY, buttonW, buttonH, VGA.navy);
        pixelRect(graphics, buttonX, buttonY, buttonW, 2, VGA.blue);
        pixelRect(graphics, buttonX, buttonY + buttonH - 2, buttonW, 2, MIX.deepNavy);
        pixelRect(graphics, buttonX, buttonY, 2, buttonH, VGA.blue);
        pixelRect(graphics, buttonX + buttonW - 2, buttonY, 2, buttonH, MIX.deepNavy);
      } else {
        bevelRect(graphics, buttonX, buttonY, buttonW, buttonH, {
          fill: CHROME,
          light: CHROME_LIGHT,
          dark: CHROME_DARK,
          thickness: 2,
        });
      }
      this.cardButtonText
        ?.setPosition(buttonX + buttonW / 2, buttonY + buttonH / 2)
        .setColor(hex(canAct ? VGA.white : MIX.inkMuted))
        .setText(button);
    } else {
      this.cardButtonText?.setText("");
    }

    const textX = wellX + wellSize + 10;
    const textW = Math.max(60, buttonX - textX - 8);
    const card = state.card;
    const title = card
      ? `${cardName(card)}${
          state.cardBy === seat
            ? " \u00b7 you"
            : ` \u00b7 ${state.cardBy === null ? "" : SEAT_LABELS[state.cardBy]}`
        }`
      : state.phase === "over"
        ? "Game over"
        : "Draw a card";
    this.cardTitleText?.setPosition(textX, wellY + 1).setText(title);

    const hint = this.notice ?? (card ? cardHint(card) : "Tap this panel, Draw or Space.");
    this.cardHintText
      ?.setPosition(textX, wellY + 19)
      .setWordWrapWidth(textW)
      .setText(hint);

    this.cardZone?.setPosition(x + panelW / 2, y + height / 2).setSize(panelW, height);
    const input = this.cardZone?.input;
    if (input?.hitArea instanceof Phaser.Geom.Rectangle) input.hitArea.setSize(panelW, height);
  }

  private drawCardGlyph(cx: number, cy: number, wellSize: number, card: SorryCard | null): void {
    const glyph = this.cardGlyph;
    if (!glyph) return;
    const text = card ? glyphFor(card) : "?";
    const display = !card || card.t === "n" || card.t === "sorry" || card.t === "split";
    const size = display ? (wellSize >= 56 ? 32 : 24) : 12;
    glyph
      .setStyle(pixelTextStyle(size, hex(INK), { family: display ? "display" : "ui", bold: !display }))
      .setPosition(cx, cy)
      .setText(text);
  }

  /* ---------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const state = this.session.state;
    const seat = this.session.onlineSeat;
    const rival = this.session.seats.find((other) => other !== seat) ?? 0;
    this.shell.setChip("turn", this.session.over ? "OVER" : SEAT_LABELS[state.turn]);
    this.shell.setChip("you", SEAT_LABELS[seat]);
    this.shell.setChip("home", `${homeCount(state.pawns[seat])}/3`);
    this.shell.setChip("foe", `${homeCount(state.pawns[rival])}/3`);
    this.shell.setChip("cards", String(state.cards.reduce((total, value) => total + value, 0)));
    this.shell.setChip(
      "level",
      this.session.onlineMode ? "Online" : levelLabel(this.session.levelIndex),
    );
    this.shell.setChip(
      "best",
      this.session.onlineMode ? `Room ${this.session.online?.code ?? ""}` : this.session.bestLabel,
    );
    this.shell.setChip("status", this.statusText());
    this.shell.setActiveSeat(seat);
  }

  private statusText(): string {
    const state = this.session.state;
    if (state.phase === "over") {
      if (this.session.onlineMode) return state.winner === this.session.onlineSeat ? "You win" : "You lose";
      return state.winner === 0 ? "You win" : "Blue wins";
    }
    if (this.busy) return "Moving";
    if (this.session.onlineMode && state.turn !== this.session.onlineSeat) {
      const label = SEAT_LABELS[state.turn];
      return state.phase === "anim" ? `${label} moving` : `${label} turn`;
    }
    if (!this.session.onlineMode && state.turn === 1) return state.phase === "anim" ? "Blue moving" : "Blue turn";
    switch (state.phase) {
      case "draw":
        return "Draw";
      case "reveal":
        return "Play card";
      case "choose":
        return state.pick?.kind === "sorry" ? "Pick foe" : "Pick pawn";
      case "splitpick":
        return "Pick split";
      case "leg":
        return "Split leg";
      case "discard":
        return "Pass";
      default:
        return "Your turn";
    }
  }

  /* ---------------------------------- result -------------------------------- */

  private handleResult(result: SorryResult): void {
    this.resultTimer?.remove(false);
    this.resultTimer = this.time.delayedCall(RESULT_DELAY_MS, () => {
      this.resultTimer = null;
      this.showResult(result);
    });
  }

  private showResult(result: SorryResult): void {
    if (this.session.onlineMode) {
      this.shell.showDialog("result", {
        title: result.won ? "You win!" : "You lose",
        body: `Room ${this.session.online?.code ?? ""}. Cards ${result.cards.join(" - ")}.`,
        actions: [
          { label: "Rematch", variant: "primary", onClick: () => this.restartLevel() },
          { label: "Close" },
        ],
      });
      return;
    }
    const title = result.won ? (result.cheated ? "You win (assisted)" : "You win!") : "Blue wins";
    const lines = [
      `Level ${result.level}${result.endless ? " (endless)" : `/${CAMPAIGN_LEVELS}`} \u00b7 ${result.name}.`,
      `Cards \u2014 You ${result.cards[0]} / Blue ${result.cards[1]}. ` +
        `Kills ${result.kills[0]}\u2013${result.kills[1]}. Swaps ${result.swaps[0]}\u2013${result.swaps[1]}.`,
    ];
    if (result.won) lines.push(`Level ${result.level + 1} unlocked.`);
    if (result.best) lines.push("New best!");
    if (result.cheated) lines.push("Cheat used \u2014 best score not saved.");
    if (result.campaignComplete) lines.push("Campaign complete \u2014 endless levels await.");

    const actions: DialogAction[] = [{ label: "Replay", onClick: () => this.restartLevel() }];
    if (result.won) {
      actions.push({ label: "Next level", variant: "primary", onClick: () => this.nextLevel() });
    } else {
      actions.push({ label: "Try again", variant: "primary", onClick: () => this.restartLevel() });
    }
    this.shell.showDialog("result", { title, body: lines.join(" "), actions });
  }
}

function glyphFor(card: SorryCard): string {
  if (card.t === "n") return String(card.v);
  if (card.t === "swipe") return "SWAP";
  if (card.t === "sorry") return "!";
  return "+";
}

/*
 * Phaser view for Sorry. Rules and campaign state live in logic.ts /
 * levels.ts / session.ts; this file rebuilds the legacy 13x9 board, draws the
 * pawns and card panel, and wires pointer, keyboard and touch-pad input.
 */
import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  BOARD_HEIGHT,
  BOARD_WIDTH,
  BRANCH,
  CELL,
  LOOP,
  PAWNS_PER_SEAT,
  PEN,
  SEAT_CSS_COLORS,
  SEAT_DARK_CSS,
  SEAT_LABELS,
  SEAT_START,
  cardHint,
  cardName,
  homeCount,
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

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const PANEL = tokenColor("color-surface", "dark") ?? 0x171b23;
const BORDER = tokenColor("color-border", "dark") ?? 0x2b3340;
const MUTED_TEXT = tokenValue("color-text-muted", "dark") || "#94a3b8";
const TEXT_COLOR = tokenValue("color-text", "dark") || "#e2e8f0";
const ACCENT = tokenColor("color-primary", "dark") ?? 0x7aa7ff;
const WARNING = tokenColor("color-warning", "dark") ?? 0xf59e0b;

const BOARD_BG = 0x0b1220;
const CELL_FILL = 0x111a2e;
const CELL_LINE = 0x263349;
const INK = 0xf8fafc;
const RED = 0xef4444;
const BLUE = 0x3b82f6;
const GREEN = 0x22c55e;
const GOLD = 0xeab308;
const RED_PALE = 0x2a1418;
const BLUE_PALE = 0x14213d;
const GREEN_PALE = 0x122a1b;
const GOLD_PALE = 0x2a2410;
const RED_DARK = 0xb91c1c;
const BLUE_DARK = 0x1d4ed8;
const GREEN_DARK = 0x15803d;
const GOLD_DARK = 0xa16207;
const PEN_BG = 0x0e1830;

const SEAT_FILL = [RED, BLUE, GREEN, GOLD] as const;
const SEAT_PALE = [RED_PALE, BLUE_PALE, GREEN_PALE, GOLD_PALE] as const;
const SEAT_DARK = [RED_DARK, BLUE_DARK, GREEN_DARK, GOLD_DARK] as const;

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
  ring: Phaser.GameObjects.Arc;
}

export class SorryScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: SorrySceneHooks;
  readonly session: SorrySession;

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
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.boardGraphics = this.add.graphics().setDepth(0);
    this.cardGraphics = this.add.graphics().setDepth(1);
    this.labelLayer = this.add.container(0, 0).setDepth(2);
    this.pawnLayer = this.add.container(0, 0).setDepth(4);

    this.cardGlyph = this.add
      .text(0, 0, "", {
        fontFamily: "monospace",
        fontSize: "18px",
        fontStyle: "bold",
        color: TEXT_COLOR,
      })
      .setOrigin(0.5)
      .setDepth(2);
    this.cardTitleText = this.add
      .text(0, 0, "", {
        fontFamily: "monospace",
        fontSize: "13px",
        fontStyle: "bold",
        color: TEXT_COLOR,
      })
      .setDepth(2);
    this.cardHintText = this.add
      .text(0, 0, "", {
        fontFamily: "monospace",
        fontSize: "11px",
        color: MUTED_TEXT,
        lineSpacing: 2,
      })
      .setDepth(2);
    this.cardButtonText = this.add
      .text(0, 0, "", {
        fontFamily: "monospace",
        fontSize: "12px",
        fontStyle: "bold",
        color: `#${ACCENT.toString(16).padStart(6, "0")}`,
      })
      .setOrigin(1, 0.5)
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

    this.drawBoard();
    this.paintPawns();
    this.drawCardPanel();
  }

  private toScreen(boardX: number, boardY: number): Point {
    const { left, top, scale } = this.metrics;
    return { x: left + boardX * scale, y: top + boardY * scale };
  }

  private drawBoard(): void {
    const graphics = this.boardGraphics;
    if (!graphics) return;
    this.labelLayer?.removeAll(true);
    const { left, top, scale } = this.metrics;
    const px = (value: number): number => left + value * scale;
    const py = (value: number): number => top + value * scale;
    graphics.clear();

    graphics.fillStyle(PANEL, 0.96);
    graphics.fillRoundedRect(px(-6), py(-6), (BOARD_WIDTH + 12) * scale, (BOARD_HEIGHT + 12) * scale, 14 * scale);
    graphics.lineStyle(Math.max(1, scale), BORDER, 1);
    graphics.strokeRoundedRect(px(-6), py(-6), (BOARD_WIDTH + 12) * scale, (BOARD_HEIGHT + 12) * scale, 14 * scale);

    graphics.fillStyle(BOARD_BG, 1);
    graphics.fillRoundedRect(px(1), py(1), (BOARD_WIDTH - 2) * scale, (BOARD_HEIGHT - 2) * scale, 10 * scale);
    graphics.lineStyle(Math.max(1, 1.2 * scale), BORDER, 1);
    graphics.strokeRoundedRect(px(1), py(1), (BOARD_WIDTH - 2) * scale, (BOARD_HEIGHT - 2) * scale, 10 * scale);

    for (const [column, row] of LOOP) this.drawCell(graphics, px, py, scale, column, row, CELL_FILL);

    for (let seat = 0; seat < SEAT_FILL.length; seat += 1) {
      const start = LOOP[SEAT_START[seat] ?? 0];
      if (start) {
        this.drawCell(graphics, px, py, scale, start[0], start[1], SEAT_PALE[seat] ?? CELL_FILL);
      }
      const marker = LOOP[((SEAT_START[seat] ?? 0) - 1 + 40) % 40];
      if (marker) {
        this.drawCell(graphics, px, py, scale, marker[0], marker[1], CELL_FILL, SEAT_FILL[seat] ?? RED, 2.5);
      }
    }

    BRANCH.forEach((cells, seat) => {
      cells.forEach(([column, row], index) => {
        if (index < 2) {
          this.drawCell(graphics, px, py, scale, column, row, SEAT_PALE[seat] ?? CELL_FILL, SEAT_FILL[seat] ?? RED, 1.2);
        } else {
          this.drawCell(graphics, px, py, scale, column, row, SEAT_FILL[seat] ?? RED, SEAT_DARK[seat] ?? RED_DARK, 2);
        }
      });
    });

    BRANCH.forEach((cells) => {
      const cell = cells[2];
      if (!cell) return;
      this.drawFlag(graphics, px(cell[0] * CELL + CELL / 2), py(cell[1] * CELL + CELL / 2), scale);
    });

    // Pen trays and parking spots.
    this.tray(graphics, px(126), py(216), 192 * scale, 36 * scale, 10 * scale, RED_PALE, RED);
    this.tray(graphics, px(174), py(72), 168 * scale, 36 * scale, 10 * scale, BLUE_PALE, BLUE);
    this.tray(graphics, px(246), py(252), 192 * scale, 36 * scale, 10 * scale, GREEN_PALE, GREEN);
    this.tray(graphics, px(54), py(36), 168 * scale, 36 * scale, 10 * scale, GOLD_PALE, GOLD);
    PEN.forEach((spots, seat) => {
      for (const spot of spots) {
        graphics.fillStyle(PEN_BG, 1);
        graphics.fillCircle(px(spot.x), py(spot.y), 12 * scale);
        graphics.lineStyle(Math.max(1, 1.4 * scale), SEAT_FILL[seat] ?? RED, 0.9);
        graphics.strokeCircle(px(spot.x), py(spot.y), 12 * scale);
      }
    });

    // Centre plaque.
    graphics.fillStyle(0x111a2e, 1);
    graphics.fillRoundedRect(px(144), py(108), 180 * scale, 108 * scale, 14 * scale);
    graphics.lineStyle(Math.max(1, 1.2 * scale), BORDER, 1);
    graphics.strokeRoundedRect(px(144), py(108), 180 * scale, 108 * scale, 14 * scale);

    const level = this.session.level;
    this.boardLabel(px(234), py(146), "SORRY", 26 * scale, TEXT_COLOR, 800, 0.5);
    this.boardLabel(px(234), py(170), "Ludo meets cards", 9.5 * scale, MUTED_TEXT, 400, 0.5);
    this.boardLabel(px(234), py(192), `Level ${this.session.levelIndex} \u00b7 ${level.scenario}`, 9 * scale, MUTED_TEXT, 600, 0.5);
    this.boardLabel(px(234), py(206), `deck ${level.deck.length} \u00b7 solvable`, 8.5 * scale, MUTED_TEXT, 400, 0.5);

    // Start / home signs and direction arrows.
    this.boardLabel(px(18), py(296), "START", 6.5 * scale, SEAT_DARK_CSS[0], 700, 0.5);
    this.chevron(graphics, px(18), py(309), 0, RED_DARK, scale);
    this.boardLabel(px(450), py(10), "START", 6.5 * scale, SEAT_DARK_CSS[1], 700, 0.5);
    this.chevron(graphics, px(450), py(23), Math.PI, BLUE_DARK, scale);
    this.boardLabel(px(18), py(258), "HOME", 6 * scale, SEAT_DARK_CSS[0], 700, 0.5);
    this.chevron(graphics, px(18), py(271), 0, RED_DARK, scale);
    this.boardLabel(px(450), py(44), "HOME", 6 * scale, SEAT_DARK_CSS[1], 700, 0.5);
    this.chevron(graphics, px(450), py(57), Math.PI, BLUE_DARK, scale);
    this.chevron(graphics, px(234), py(306), 0, 0x64748b, scale);
    this.chevron(graphics, px(450), py(162), -Math.PI / 2, 0x64748b, scale);
    this.chevron(graphics, px(234), py(18), Math.PI, 0x64748b, scale);
    this.chevron(graphics, px(18), py(162), Math.PI / 2, 0x64748b, scale);

    this.boardLabel(px(118), py(238), "RED", 9 * scale, SEAT_CSS_COLORS[0], 800, 0.5);
    this.boardLabel(px(166), py(94), "BLUE", 9 * scale, SEAT_CSS_COLORS[1], 800, 0.5);
    this.boardLabel(px(238), py(274), "GREEN", 9 * scale, SEAT_CSS_COLORS[2], 800, 0.5);
    this.boardLabel(px(46), py(58), "GOLD", 9 * scale, SEAT_CSS_COLORS[3], 800, 0.5);
  }

  private drawCell(
    graphics: Phaser.GameObjects.Graphics,
    px: (value: number) => number,
    py: (value: number) => number,
    scale: number,
    column: number,
    row: number,
    fill: number,
    stroke?: number,
    strokeWidth = 1,
  ): void {
    const x = px(column * CELL);
    const y = py(row * CELL);
    const size = CELL * scale;
    graphics.fillStyle(fill, 1);
    graphics.fillRect(x, y, size, size);
    graphics.lineStyle(Math.max(1, strokeWidth * scale * 0.6), stroke ?? CELL_LINE, 1);
    graphics.strokeRect(x, y, size, size);
  }

  private tray(
    graphics: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    width: number,
    height: number,
    radius: number,
    fill: number,
    stroke: number,
  ): void {
    graphics.fillStyle(fill, 1);
    graphics.fillRoundedRect(x, y, width, height, radius);
    graphics.lineStyle(Math.max(1, radius * 0.15), stroke, 0.7);
    graphics.strokeRoundedRect(x, y, width, height, radius);
  }

  private drawFlag(graphics: Phaser.GameObjects.Graphics, x: number, y: number, scale: number): void {
    graphics.lineStyle(Math.max(1, 2 * scale), INK, 1);
    graphics.lineBetween(x, y - 7 * scale, x, y + 7 * scale);
    graphics.fillStyle(INK, 1);
    graphics.fillTriangle(x, y - 7 * scale, x, y - 1 * scale, x + 7 * scale, y - 4 * scale);
  }

  private chevron(
    graphics: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    rotation: number,
    color: number,
    scale: number,
  ): void {
    const cos = Math.cos(rotation);
    const sin = Math.sin(rotation);
    const points = [
      [-4, -4.5],
      [3.5, 0],
      [-4, 4.5],
    ].map(([dx = 0, dy = 0]) => ({ x: x + (dx * cos - dy * sin) * scale, y: y + (dx * sin + dy * cos) * scale }));
    const [first, second, third] = points;
    if (!first || !second || !third) return;
    graphics.lineStyle(Math.max(1, 2.2 * scale), color, 1);
    graphics.beginPath();
    graphics.moveTo(first.x, first.y);
    graphics.lineTo(second.x, second.y);
    graphics.lineTo(third.x, third.y);
    graphics.strokePath();
  }

  private boardLabel(
    x: number,
    y: number,
    text: string,
    size: number,
    color: string,
    weight: number,
    originX: number,
  ): void {
    const label = this.add
      .text(x, y, text, {
        fontFamily: "monospace",
        fontSize: `${Math.max(7, Math.round(size))}px`,
        color,
        fontStyle: weight >= 600 ? "bold" : "normal",
      })
      .setOrigin(originX, 0.5);
    this.labelLayer?.add(label);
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
    const color = SEAT_FILL[seat] ?? RED;
    const ring = this.add
      .circle(0, 0, 14 * scale)
      .setStrokeStyle(Math.max(1, 2.6 * scale), color, 1)
      .setVisible(false);
    const body = this.add
      .circle(0, 0, 10.5 * scale, color)
      .setStrokeStyle(Math.max(1, 2.2 * scale), INK, 1);
    const inner = this.add.circle(0, 0, 3.4 * scale, 0xffffff, 0.9);
    const label = this.add
      .text(0, 3.4 * scale, String(pawn + 1), {
        fontFamily: "monospace",
        fontSize: `${Math.max(6, 9 * scale)}px`,
        fontStyle: "bold",
        color: "#ffffff",
      })
      .setOrigin(0.5);
    const container = this.add.container(x, y, [ring, body, inner, label]);
    container.setInteractive(
      new Phaser.Geom.Circle(0, 0, Math.max(10, 15 * scale)),
      Phaser.Geom.Circle.Contains,
    );
    container.on("pointerdown", () => this.tryPickPawn(seat, pawn));

    const targets = this.session.targets();
    const target = targets.some((entry) => entry.pl === seat && entry.pi === pawn && entry.kind === "target");
    const movable = targets.some((entry) => entry.pl === seat && entry.pi === pawn && entry.kind === "movable");
    const hinted = this.hint?.kind === "pawn" && this.hint.pl === seat && this.hint.pi === pawn;
    if (target || movable || hinted) {
      ring.setVisible(true);
      ring.setStrokeStyle(
        Math.max(1, 2.6 * scale),
        target ? WARNING : hinted ? ACCENT : color,
        1,
      );
      this.tweens.add({
        targets: ring,
        alpha: { from: 1, to: 0.35 },
        duration: 700,
        yoyo: true,
        repeat: -1,
      });
    }
    return { container, ring };
  }

  /* -------------------------------- card panel ------------------------------ */

  private drawCardPanel(): void {
    const graphics = this.cardGraphics;
    if (!graphics) return;
    const width = this.scale.width;
    const panelW = Math.min(width - 24, 760);
    const x = (width - panelW) / 2;
    const y = this.cardY;
    const height = this.cardH;
    const state = this.session.state;
    const seat = this.session.onlineSeat;
    const canAct =
      !this.busy &&
      !this.isFrozen() &&
      state.turn === seat &&
      (state.phase === "draw" || state.phase === "reveal" || state.phase === "discard");

    graphics.clear();
    graphics.fillStyle(PANEL, 0.96);
    graphics.fillRoundedRect(x, y, panelW, height, 12);
    graphics.lineStyle(Math.max(1, 1.2), canAct ? ACCENT : BORDER, 1);
    graphics.strokeRoundedRect(x, y, panelW, height, 12);

    const glyphSize = Math.min(42, height - 22);
    const glyphX = x + 12;
    const glyphY = y + (height - glyphSize) / 2;
    graphics.fillStyle(0x1e293b, 1);
    graphics.fillRoundedRect(glyphX, glyphY, glyphSize, glyphSize, 10);
    graphics.lineStyle(1, BORDER, 1);
    graphics.strokeRoundedRect(glyphX, glyphY, glyphSize, glyphSize, 10);

    const card = state.card;
    this.cardGlyph
      ?.setPosition(glyphX + glyphSize / 2, glyphY + glyphSize / 2)
      .setFontSize(Math.max(12, glyphSize * 0.44))
      .setText(card ? glyphFor(card) : "?");

    const title = card
      ? `${cardName(card)}${
          state.cardBy === seat
            ? " \u00b7 you"
            : ` \u00b7 ${state.cardBy === null ? "" : SEAT_LABELS[state.cardBy]}`
        }`
      : state.phase === "over"
        ? "Game over"
        : "Draw a card";
    this.cardTitleText
      ?.setPosition(glyphX + glyphSize + 12, y + 10)
      .setFontSize(Math.max(11, Math.min(14, height * 0.2)))
      .setText(title);

    const hint = this.notice ?? (card ? cardHint(card) : "Tap this panel, Draw or Space.");
    this.cardHintText
      ?.setPosition(glyphX + glyphSize + 12, y + 30)
      .setFontSize(Math.max(9, Math.min(11, height * 0.15)))
      .setWordWrapWidth(Math.max(80, panelW - glyphSize - 130))
      .setText(hint);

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
    this.cardButtonText?.setPosition(x + panelW - 12, y + height / 2).setText(button);

    this.cardZone?.setPosition(x + panelW / 2, y + height / 2).setSize(panelW, height);
    const input = this.cardZone?.input;
    if (input?.hitArea instanceof Phaser.Geom.Rectangle) input.hitArea.setSize(panelW, height);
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
  if (card.t === "swipe") return "\u21c4";
  if (card.t === "sorry") return "!";
  return "4";
}

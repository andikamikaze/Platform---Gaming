/*
 * Phaser view for Candy Land. Rules and state live in logic.ts/session.ts;
 * this file draws the serpentine rainbow path in a silver OS 9x window,
 * gingerbread tokens and the deck card, then turns pointer, keyboard and
 * touch-pad input into draws.
 */
import Phaser from "phaser";
import { MIX, VGA, bevelRect, hardShadow, hex, pixelRect, pixelTextStyle, wellRect } from "../../engine/pixel";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  BOARD_COLS,
  BOARD_ROWS,
  CASTLE_INDEX,
  COLOR_LETTER,
  cellCoord,
  type CandyCard,
  type CandyColor,
} from "./logic";
import { CandyLandSession, type DrawOutcome, type SetupKind } from "./session";

const DESKTOP = VGA.teal;
const CHROME = VGA.silver;
const TITLE = VGA.navy;
const INK = VGA.black;
const PAPER = VGA.white;

const SPACE_COLORS: Record<CandyColor, number> = {
  red: VGA.red,
  purple: VGA.purple,
  yellow: VGA.yellow,
  blue: VGA.blue,
  orange: 0xd26900,
  green: VGA.green,
};

const SEAT_COLORS = [VGA.maroon, VGA.blue, VGA.green, VGA.purple] as const;
const SEAT_NAMES = ["You", "Bot", "Bot 2", "Bot 3"] as const;

export interface CandyHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class CandyLandScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: CandyHooks;
  readonly session: CandyLandSession;

  private layer: Phaser.GameObjects.Container | null = null;
  private busy = false;
  private destroyed = false;
  private created = false;
  private botTimer: Phaser.Time.TimerEvent | null = null;
  private animTimer: Phaser.Time.TimerEvent | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;
  /** Token positions while a hop animation is running, per seat. */
  private readonly displayPos = new Map<number, number>();

  constructor(shell: GameShell, hooks: CandyHooks) {
    super("candy-land");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new CandyLandSession({
      onHud: () => this.refreshHud(),
      onResult: (winner) => this.handleResult(winner),
    });
  }

  create(): void {
    this.created = true;
    this.cameras.main.setBackgroundColor(DESKTOP);
    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.shutdown());
    this.refreshHud();
    this.maybeScheduleBot();
  }

  update(): void {
    if (this.shell.consumePress(0, "draw")) this.tryDraw();
    if (this.shell.consumePress(0, "hint")) this.showHint();
  }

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
    this.cancelTimers();
    this.displayPos.clear();
    this.session.restart();
    this.layout();
    this.refreshHud();
    this.maybeScheduleBot();
  }

  /** Pause menu: wipes saved wins and starts a fresh board. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.cancelTimers();
    this.displayPos.clear();
    this.session.newGame();
    this.layout();
    this.refreshHud();
    this.maybeScheduleBot();
  }

  /** Called from the main menu actions before the host mounts. */
  setupGame(kind: SetupKind, seatCount: number): void {
    this.cancelTimers();
    this.displayPos.clear();
    this.session.setup(kind, seatCount);
    if (this.created && !this.destroyed) {
      this.layout();
      this.refreshHud();
      this.maybeScheduleBot();
    }
  }

  /* --------------------------------- layout -------------------------------- */

  private layout(): void {
    if (this.destroyed || !this.created) return;
    this.layer?.destroy();
    this.layer = this.add.container(0, 0).setDepth(0);
    const g = this.add.graphics().setDepth(1);
    this.layer.add(g);
    const W = this.scale.width;
    const H = this.scale.height;

    // Dithered desktop corners outside the window.
    g.fillStyle(MIX.deepTeal, 1);
    for (let y = 0; y < H; y += 16) {
      for (let x = 0; x < W; x += 16) {
        if ((x / 16 + y / 16) % 2 === 0) g.fillRect(x, y, 8, 8);
      }
    }

    const winX = 8;
    const winY = 8;
    const winW = W - 16;
    const winH = H - 16;
    hardShadow(g, winX, winY, winW, winH, 3);
    bevelRect(g, winX, winY, winW, winH, { fill: CHROME });

    // Title bar.
    pixelRect(g, winX + 2, winY + 2, winW - 4, 24, TITLE);
    this.addText(this.layer, winX + 10, winY + 6, "CANDY LAND", 14, hex(VGA.white), true);
    const turn = this.session.seats[this.session.turn];
    const turnText = this.session.over
      ? "GAME OVER"
      : turn
        ? `${turn.name.toUpperCase()} TO DRAW`
        : "";
    this.addText(this.layer, winX + winW - 10, winY + 6, turnText, 12, hex(VGA.yellow), true, 1);

    // Standings strip under the title bar.
    const standings = this.session.seats
      .map((seat) => `${seat.name} @${seat.pos}`)
      .join("   ");
    this.addText(this.layer, winX + 10, winY + 32, standings, 12, hex(INK), true);

    // Bottom strip: deck card (left) + message (right).
    const stripH = 96;
    const stripY = winY + winH - stripH - 6;
    const cardW = 150;
    const cardX = winX + 8;
    const cardY = stripY + 6;
    const cardH = stripH - 12;

    // Board well between standings and bottom strip.
    const boardX = winX + 8;
    const boardY = winY + 52;
    const boardW = winW - 16;
    const boardH = stripY - boardY - 8;
    wellRect(g, boardX, boardY, boardW, boardH, PAPER);
    const cell = Math.max(16, Math.floor(Math.min(boardW / BOARD_COLS, boardH / BOARD_ROWS)));
    const gridW = cell * BOARD_COLS;
    const gridH = cell * BOARD_ROWS;
    const gridX = Math.round(boardX + (boardW - gridW) / 2);
    const gridY = Math.round(boardY + (boardH - gridH) / 2);

    for (const space of this.session.path) {
      const [col, row] = cellCoord(space.index);
      const x = gridX + col * cell;
      const y = gridY + row * cell;
      const fill = space.castle ? TITLE : SPACE_COLORS[space.color];
      pixelRect(g, x, y, cell, cell, fill);
      g.lineStyle(1, VGA.silver, 0.9);
      g.strokeRect(x + 0.5, y + 0.5, cell - 1, cell - 1);
      if (space.castle) {
        this.addText(this.layer, x + cell / 2, y + cell / 2 - 6, "END", 12, hex(VGA.yellow), true, 0.5);
      } else if (space.picture) {
        this.addText(
          this.layer,
          x + cell / 2,
          y + cell / 2 - 6,
          space.picture[0] as string,
          12,
          hex(INK),
          true,
          0.5,
        );
      } else if (space.shortcutTo !== undefined) {
        this.addText(this.layer, x + cell / 2, y + cell / 2 - 6, ">>", 12, hex(VGA.white), true, 0.5);
      } else if (space.sticky) {
        this.addText(this.layer, x + cell / 2, y + cell / 2 - 6, "X", 12, hex(VGA.white), true, 0.5);
      } else if (cell >= 28) {
        this.addText(
          this.layer,
          x + cell / 2,
          y + cell / 2 - 6,
          COLOR_LETTER[space.color],
          12,
          hex(space.color === "yellow" ? INK : VGA.white),
          true,
          0.5,
        );
      }
    }

    // Tokens (offset in a 2x2 arrangement inside shared cells).
    this.session.seats.forEach((seat, seatIndex) => {
      const pos = this.displayPos.get(seatIndex) ?? seat.pos;
      const [col, row] = cellCoord(Math.min(pos, CASTLE_INDEX));
      const offsets: readonly (readonly [number, number])[] = [
        [0.26, 0.32],
        [0.72, 0.32],
        [0.26, 0.74],
        [0.72, 0.74],
      ];
      const [fx, fy] = offsets[seatIndex % 4] as readonly [number, number];
      const tx = gridX + col * cell + cell * fx;
      const ty = gridY + row * cell + cell * fy;
      const r = Math.max(5, Math.floor(cell * 0.16));
      g.fillStyle(INK, 1);
      g.fillRect(Math.round(tx - r - 1), Math.round(ty - r - 1), r * 2 + 2, r * 2 + 2);
      g.fillStyle(SEAT_COLORS[seat.colorIndex] ?? VGA.red, 1);
      g.fillRect(Math.round(tx - r), Math.round(ty - r), r * 2, r * 2);
      g.fillStyle(VGA.white, 1);
      g.fillRect(Math.round(tx - 1), Math.round(ty - 1), 2, 2);
      const isTurn = !this.session.over && this.session.turn === seatIndex;
      if (isTurn) {
        g.lineStyle(2, VGA.yellow, 1);
        g.strokeRect(gridX + col * cell + 1, gridY + row * cell + 1, cell - 2, cell - 2);
      }
    });

    // Deck card.
    hardShadow(g, cardX, cardY, cardW, cardH, 2);
    bevelRect(g, cardX, cardY, cardW, cardH, { fill: PAPER });
    const card = this.session.lastCard;
    const cx = cardX + cardW / 2;
    if (card) {
      this.drawCardFace(g, card, cx, cardY + cardH / 2 - 6);
    } else {
      this.addText(this.layer, cx, cardY + cardH / 2 - 14, "DECK", 16, hex(INK), true, 0.5);
    }
    const canDraw = this.canHumanDraw();
    this.addText(
      this.layer,
      cx,
      cardY + cardH - 18,
      this.session.over ? "" : canDraw ? "TAP TO DRAW" : "WAIT...",
      12,
      hex(canDraw ? VGA.maroon : MIX.inkMuted),
      true,
      0.5,
    );
    const zone = this.add
      .rectangle(cardX, cardY, cardW, cardH, VGA.black, 0.001)
      .setOrigin(0, 0)
      .setInteractive({ useHandCursor: true });
    zone.on("pointerdown", () => this.tryDraw());
    this.layer.add(zone);

    // Message.
    const msg = this.add
      .text(cardX + cardW + 12, cardY + 4, this.session.message, {
        ...pixelTextStyle(14, hex(INK)),
        wordWrap: { width: Math.max(120, winX + winW - (cardX + cardW + 20)), useAdvancedWrap: true },
      })
      .setDepth(2);
    this.layer.add(msg);
  }

  private drawCardFace(g: Phaser.GameObjects.Graphics, card: CandyCard, cx: number, cy: number): void {
    if (card.type === "picture") {
      this.addText(this.layer as Phaser.GameObjects.Container, cx, cy - 20, card.landmark[0] as string, 32, hex(TITLE), true, 0.5);
      this.addText(this.layer as Phaser.GameObjects.Container, cx, cy + 10, card.landmark, 12, hex(INK), true, 0.5);
      return;
    }
    const color = SPACE_COLORS[card.color];
    const r = 14;
    g.fillStyle(INK, 1);
    g.fillRect(cx - r - 1, cy - r - 15, r * 2 + 2, r * 2 + 2);
    g.fillStyle(color, 1);
    g.fillRect(cx - r, cy - r - 14, r * 2, r * 2);
    if (card.type === "double") {
      g.fillStyle(INK, 1);
      g.fillRect(cx + 4, cy - r - 15, r * 2 + 2, r * 2 + 2);
      g.fillStyle(color, 1);
      g.fillRect(cx + 5, cy - r - 14, r * 2, r * 2);
    }
  }

  private addText(
    layer: Phaser.GameObjects.Container,
    x: number,
    y: number,
    text: string,
    size: 12 | 14 | 16 | 24 | 32,
    color: string,
    bold = false,
    originX = 0,
  ): void {
    const t = this.add.text(x, y, text, pixelTextStyle(size, color, { bold })).setOrigin(originX, 0);
    layer.add(t);
  }

  /* --------------------------------- input --------------------------------- */

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    keyboard.on("keydown-SPACE", (event: KeyboardEvent) => {
      event.preventDefault();
      this.tryDraw();
    });
    keyboard.on("keydown-ENTER", (event: KeyboardEvent) => {
      event.preventDefault();
      this.tryDraw();
    });
    keyboard.on("keydown-H", () => this.toggleDialog("help", this.hooks.onHelp));
    keyboard.on("keydown-C", () => this.toggleDialog("cheats", this.hooks.onCheats));
    keyboard.on("keydown-I", () => this.showHint());
    keyboard.on("keydown-R", () => {
      if (!this.shell.isPaused() && !this.shell.isDialogOpen()) this.restartLevel();
    });
  }

  private toggleDialog(name: "help" | "cheats", open: () => void): void {
    if (this.shell.isDialogOpen(name)) {
      this.shell.hideDialog(name);
      return;
    }
    if (this.shell.isDialogOpen()) return;
    open();
  }

  private drainPad(): void {
    this.shell.consumePress(0, "draw");
    this.shell.consumePress(0, "hint");
  }

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.busy;
  }

  private canHumanDraw(): boolean {
    if (this.session.over || this.isFrozen()) return false;
    const seat = this.session.seats[this.session.turn];
    return seat?.kind === "human";
  }

  private tryDraw(): void {
    if (!this.canHumanDraw()) return;
    const outcome = this.session.draw();
    if (!outcome) return;
    this.animateOutcome(outcome, () => this.maybeScheduleBot());
  }

  private showHint(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    const seats = [...this.session.seats].sort((a, b) => b.pos - a.pos);
    const leader = seats[0];
    if (!leader) return;
    const left = CASTLE_INDEX - leader.pos;
    this.session.message = `${leader.name} leads @${leader.pos} - ${left} spaces to Candy Castle.`;
    this.layout();
  }

  /* -------------------------------- animation ------------------------------ */

  private animateOutcome(outcome: DrawOutcome, done: () => void): void {
    this.busy = true;
    this.layout();
    const steps = outcome.path.length <= 1 ? [] : outcome.path;
    const stride = steps.length > 18 ? Math.ceil(steps.length / 18) : 1;
    const points = steps.filter((_, i) => i % stride === 0 || i === steps.length - 1);
    let index = 0;
    const tick = (): void => {
      if (this.destroyed) return;
      if (index < points.length) {
        this.displayPos.set(outcome.seat, points[index] as number);
        index += 1;
        this.layout();
        this.animTimer = this.time.delayedCall(150, tick);
        return;
      }
      this.displayPos.delete(outcome.seat);
      this.busy = false;
      this.layout();
      this.refreshHud();
      done();
    };
    this.animTimer = this.time.delayedCall(160, tick);
  }

  private maybeScheduleBot(): void {
    this.cancelBot();
    if (this.destroyed || !this.created || this.session.over) return;
    const seat = this.session.seats[this.session.turn];
    if (!seat || seat.kind !== "bot") return;
    this.botTimer = this.time.delayedCall(650, () => {
      if (this.destroyed) return;
      if (this.isFrozen()) {
        this.maybeScheduleBot();
        return;
      }
      const outcome = this.session.draw();
      if (outcome) this.animateOutcome(outcome, () => this.maybeScheduleBot());
    });
  }

  private cancelBot(): void {
    this.botTimer?.remove(false);
    this.botTimer = null;
  }

  private cancelTimers(): void {
    this.cancelBot();
    this.animTimer?.remove(false);
    this.animTimer = null;
    this.resultTimer?.remove(false);
    this.resultTimer = null;
    this.busy = false;
  }

  /* ---------------------------------- hud ---------------------------------- */

  private refreshHud(): void {
    const session = this.session;
    const turnSeat = session.seats[session.turn];
    this.shell.setChip("turn", session.over ? "Over" : (turnSeat?.name ?? "-"));
    const leader = [...session.seats].sort((a, b) => b.pos - a.pos)[0];
    this.shell.setChip("leader", leader ? `${leader.name} @${leader.pos}` : "-");
    this.shell.setChip("deck", String(session.deck.length + session.discard.length));
    this.shell.setChip("draws", String(session.seats[0]?.draws ?? 0));
    this.shell.setChip("best", session.fastestWin === null ? "-" : String(session.fastestWin));
  }

  private handleResult(winner: number): void {
    this.refreshHud();
    this.cancelTimers();
    this.resultTimer = this.time.delayedCall(600, () => {
      if (this.destroyed) return;
      const seat = this.session.seats[winner];
      const title =
        this.session.setupKind === "vsBot"
          ? winner === 0
            ? "You win!"
            : "Bot wins"
          : `${seat?.name ?? "Player"} wins!`;
      const actions: DialogAction[] = [
        { label: "Play again", variant: "primary", onClick: () => this.restartLevel() },
        { label: "Close" },
      ];
      this.shell.showDialog("result", {
        title,
        body: `${seat?.name ?? "Someone"} reached Candy Castle. Great job - play again?`,
        actions,
      });
    });
  }

  private shutdown(): void {
    this.destroyed = true;
    this.cancelTimers();
    this.scale.off("resize", this.layout, this);
  }
}

export { SEAT_NAMES };

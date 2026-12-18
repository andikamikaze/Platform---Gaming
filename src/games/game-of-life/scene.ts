/*
 * Phaser view for The Game of Life. Rules and state live in
 * logic.ts/session.ts; this file draws the branching path in a silver OS 9x
 * window, car tokens with family pegs, the spinner, and the decision panel
 * for path/career/house/invest/stop-sign choices.
 */
import Phaser from "phaser";
import { MIX, VGA, bevelRect, hardShadow, hex, pixelRect, pixelTextStyle, wellRect } from "../../engine/pixel";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  BOARD_COLS,
  BOARD_ROWS,
  RETIRE_ID,
  cellCoord,
  drawIndexOf,
  formatMoney,
  type SpaceType,
} from "./logic";
import { LifeSession, type SetupKind, type SpinOutcome } from "./session";

const DESKTOP = VGA.teal;
const CHROME = VGA.silver;
const TITLE = VGA.navy;
const INK = VGA.black;
const PAPER = VGA.white;

const TYPE_COLORS: Record<SpaceType, number> = {
  start: VGA.white,
  careerLane: 0xd26900,
  college: VGA.blue,
  collegeStudy: VGA.blue,
  graduateStop: VGA.red,
  payday: VGA.green,
  career: 0xd26900,
  house: VGA.purple,
  invest: 0xd26900,
  pet: VGA.blue,
  friend: VGA.blue,
  baby: VGA.purple,
  action: VGA.yellow,
  stopMarried: VGA.red,
  stopFamily: VGA.red,
  midlifeStop: VGA.red,
  retireEarlyStop: VGA.red,
  retire: VGA.navy,
};

const TYPE_GLYPH: Partial<Record<SpaceType, string>> = {
  start: "S",
  careerLane: "C",
  college: "U",
  collegeStudy: "U",
  graduateStop: "!",
  payday: "$",
  career: "C",
  house: "H",
  invest: "#",
  pet: "p",
  friend: "f",
  baby: "b",
  action: "?",
  stopMarried: "!",
  stopFamily: "!",
  midlifeStop: "!",
  retireEarlyStop: "!",
  retire: "END",
};

const SEAT_COLORS = [VGA.red, VGA.blue, VGA.green, VGA.purple] as const;

export interface LifeHooks {
  onHelp: () => void;
  onCheats: () => void;
}

interface ButtonSpec {
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  primary?: boolean;
  onClick: () => void;
}

export class LifeScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: LifeHooks;
  readonly session: LifeSession;

  private layer: Phaser.GameObjects.Container | null = null;
  private busy = false;
  private destroyed = false;
  private created = false;
  private botTimer: Phaser.Time.TimerEvent | null = null;
  private animTimer: Phaser.Time.TimerEvent | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;
  private readonly displayPos = new Map<number, number>();

  constructor(shell: GameShell, hooks: LifeHooks) {
    super("game-of-life");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new LifeSession({
      onHud: () => this.refreshHud(),
      onResult: (result) => this.handleResult(result.winner),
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
    if (this.shell.consumePress(0, "spin")) this.primaryAction();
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

  /** Pause menu: start a brand-new life run. */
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
    pixelRect(g, winX + 2, winY + 2, winW - 4, 24, TITLE);
    this.addText(winX + 10, winY + 6, "THE GAME OF LIFE", 14, hex(VGA.white), true);
    const turnSeat = this.session.seats[this.session.turn];
    this.addText(
      winX + winW - 10,
      winY + 6,
      this.session.over ? "GAME OVER" : turnSeat ? `${turnSeat.name.toUpperCase()} TO PLAY` : "",
      12,
      hex(VGA.yellow),
      true,
      1,
    );

    // Standings under the title bar.
    const standings = this.session.seats
      .map(
        (s) =>
          `${s.name} ${formatMoney(s.money)}${s.career ? ` ${s.career.name}` : ""} fam${s.family}`,
      )
      .join("  |  ");
    const standText = this.add
      .text(winX + 10, winY + 32, standings, {
        ...pixelTextStyle(12, hex(INK), { bold: true }),
        wordWrap: { width: winW - 20, useAdvancedWrap: true },
      })
      .setDepth(2);
    this.layer.add(standText);

    const stripH = 110;
    const stripY = winY + winH - stripH - 6;
    const boardX = winX + 8;
    const boardY = winY + 54;
    const boardW = winW - 16;
    const boardH = stripY - boardY - 8;
    wellRect(g, boardX, boardY, boardW, boardH, PAPER);
    const cell = Math.max(18, Math.floor(Math.min(boardW / BOARD_COLS, boardH / BOARD_ROWS)));
    const gridW = cell * BOARD_COLS;
    const gridH = cell * BOARD_ROWS;
    const gridX = Math.round(boardX + (boardW - gridW) / 2);
    const gridY = Math.round(boardY + (boardH - gridH) / 2);

    for (const space of this.session.board) {
      const [col, row] = cellCoord(drawIndexOf(space.id));
      const x = gridX + col * cell;
      const y = gridY + row * cell;
      pixelRect(g, x, y, cell, cell, TYPE_COLORS[space.type]);
      g.lineStyle(1, VGA.silver, 0.9);
      g.strokeRect(x + 0.5, y + 0.5, cell - 1, cell - 1);
      const glyph = TYPE_GLYPH[space.type] ?? "";
      const darkText = space.type === "action" || space.type === "payday" || space.type === "start";
      if (glyph) {
        this.addText(x + cell / 2, y + cell / 2 - 6, glyph, 12, hex(darkText ? INK : VGA.white), true, 0.5);
      }
    }

    // Car tokens with family pegs.
    this.session.seats.forEach((seat, seatIndex) => {
      const pos = this.displayPos.get(seatIndex) ?? seat.pos;
      const [col, row] = cellCoord(drawIndexOf(Math.min(pos, RETIRE_ID)));
      const offsets: readonly (readonly [number, number])[] = [
        [0.3, 0.62],
        [0.7, 0.62],
        [0.3, 0.32],
        [0.7, 0.32],
      ];
      const [fx, fy] = offsets[seatIndex % 4] as readonly [number, number];
      const cx = gridX + col * cell + cell * fx;
      const cy = gridY + row * cell + cell * fy;
      const w = Math.max(12, Math.floor(cell * 0.42));
      const seatColor = SEAT_COLORS[seatIndex] ?? VGA.red;
      g.fillStyle(INK, 1);
      g.fillRect(Math.round(cx - w / 2 - 1), Math.round(cy - 5), w + 2, 12);
      g.fillStyle(seatColor, 1);
      g.fillRect(Math.round(cx - w / 2), Math.round(cy - 4), w, 10);
      g.fillStyle(VGA.white, 1);
      g.fillRect(Math.round(cx - 2), Math.round(cy - 1), 4, 3);
      // Family pegs riding on top of the car.
      const pegs = Math.min(6, seat.family);
      for (let p = 0; p < pegs; p += 1) {
        g.fillStyle(seatColor, 1);
        g.fillRect(Math.round(cx - w / 2 + 2 + p * 4), Math.round(cy - 9), 3, 5);
      }
      if (!this.session.over && this.session.turn === seatIndex && !seat.finished) {
        g.lineStyle(2, VGA.yellow, 1);
        g.strokeRect(gridX + col * cell + 1, gridY + row * cell + 1, cell - 2, cell - 2);
      }
    });

    // Bottom strip: spinner wheel (left), message (middle), decisions (right/below).
    const panelX = winX + 8;
    const panelY = stripY + 4;
    const panelW = winW - 16;
    const wheelSize = 76;
    hardShadow(g, panelX, panelY, wheelSize, wheelSize, 2);
    bevelRect(g, panelX, panelY, wheelSize, wheelSize, { fill: PAPER });
    this.addText(
      panelX + wheelSize / 2,
      panelY + 16,
      this.session.lastSpin > 0 ? String(this.session.lastSpin) : "?",
      32,
      hex(TITLE),
      true,
      0.5,
    );
    this.addText(panelX + wheelSize / 2, panelY + 56, "SPIN", 12, hex(INK), true, 0.5);
    const wheelZone = this.add
      .rectangle(panelX, panelY, wheelSize, wheelSize, VGA.black, 0.001)
      .setOrigin(0, 0)
      .setInteractive({ useHandCursor: true });
    wheelZone.on("pointerdown", () => this.primaryAction());
    this.layer.add(wheelZone);

    const msgX = panelX + wheelSize + 12;
    const msgW = Math.max(110, panelX + panelW - msgX - 12);
    const msg = this.add
      .text(msgX, panelY + 2, this.session.message, {
        ...pixelTextStyle(12, hex(INK)),
        wordWrap: { width: msgW, useAdvancedWrap: true },
      })
      .setDepth(2);
    this.layer.add(msg);

    this.drawDecisions(g, msgX, panelY + 52, Math.max(140, panelX + panelW - msgX - 12));
  }

  private drawDecisions(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number): void {
    const pending = this.session.pending;
    const seat = this.session.current;
    if (this.session.over || !seat) return;
    const mine = seat.kind === "human" && !this.isFrozen();
    const buttons: ButtonSpec[] = [];
    if (!pending) {
      if (mine) {
        buttons.push({
          label: seat.pathChosen ? "SPIN" : "CHOOSE PATH",
          x,
          y,
          w: Math.min(170, w),
          h: 40,
          primary: true,
          onClick: () => this.primaryAction(),
        });
      }
      this.drawButtons(g, buttons);
      return;
    }
    if (seat.kind !== "human") {
      this.addText(x, y + 6, `${seat.name} is deciding...`, 12, hex(MIX.inkMuted), true);
      return;
    }
    const half = Math.floor((w - 8) / 2);
    switch (pending.kind) {
      case "pathChoice":
        buttons.push(
          { label: "Career Path", x, y, w: half, h: 40, primary: true, onClick: () => this.decide(() => this.session.choosePath(false)) },
          { label: "College $100K", x: x + half + 8, y, w: half, h: 40, onClick: () => this.decide(() => this.session.choosePath(true)) },
        );
        break;
      case "pickCareer":
        pending.options.forEach((card, i) => {
          buttons.push({
            label: `${card.name} ${formatMoney(card.salary)}`,
            x: x + i * (half + 8),
            y,
            w: half,
            h: 40,
            primary: i === 0,
            onClick: () => this.decide(() => this.session.chooseCareer(i)),
          });
        });
        break;
      case "houseOffer":
        buttons.push(
          { label: `Buy ${formatMoney(pending.house.price)}`, x, y, w: half, h: 40, primary: true, onClick: () => this.decide(() => this.session.buyHouse(true)) },
          { label: "Skip", x: x + half + 8, y, w: half, h: 40, onClick: () => this.decide(() => this.session.buyHouse(false)) },
        );
        break;
      case "yesNo":
        buttons.push(
          { label: "Yes", x, y, w: half, h: 40, primary: true, onClick: () => this.decide(() => this.session.answerYesNo(true)) },
          { label: "No", x: x + half + 8, y, w: half, h: 40, onClick: () => this.decide(() => this.session.answerYesNo(false)) },
        );
        break;
      case "graduateSpin":
        buttons.push({
          label: "Spin to Graduate",
          x,
          y,
          w: Math.min(220, w),
          h: 40,
          primary: true,
          onClick: () => this.decide(() => this.session.spinToGraduate()),
        });
        break;
      case "investPick": {
        const bw = Math.floor((w - 9 * 6) / 10);
        for (let n = 1; n <= 10; n += 1) {
          buttons.push({
            label: String(n),
            x: x + (n - 1) * (bw + 6),
            y: y + 4,
            w: bw,
            h: 32,
            onClick: () => this.decide(() => this.session.chooseInvestment(n)),
          });
        }
        this.addText(x, y - 14, "Pick your lucky number:", 12, hex(INK), true);
        break;
      }
    }
    this.drawButtons(g, buttons);
  }

  private drawButtons(g: Phaser.GameObjects.Graphics, buttons: readonly ButtonSpec[]): void {
    for (const button of buttons) {
      hardShadow(g, button.x, button.y, button.w, button.h, 2);
      bevelRect(g, button.x, button.y, button.w, button.h, {
        fill: button.primary ? TITLE : CHROME,
      });
      this.addText(button.x + button.w / 2, button.y + button.h / 2 - 6, button.label, 12, hex(button.primary ? VGA.white : INK), true, 0.5);
      const zone = this.add
        .rectangle(button.x, button.y, button.w, button.h, VGA.black, 0.001)
        .setOrigin(0, 0)
        .setInteractive({ useHandCursor: true });
      zone.on("pointerdown", button.onClick);
      this.layer?.add(zone);
    }
  }

  private addText(x: number, y: number, text: string, size: 12 | 14 | 16 | 24 | 32, color: string, bold = false, originX = 0): void {
    if (!this.layer) return;
    const t = this.add.text(x, y, text, pixelTextStyle(size, color, { bold })).setOrigin(originX, 0);
    this.layer.add(t);
  }

  /* --------------------------------- input --------------------------------- */

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    keyboard.on("keydown-SPACE", (event: KeyboardEvent) => {
      event.preventDefault();
      this.primaryAction();
    });
    keyboard.on("keydown-ENTER", (event: KeyboardEvent) => {
      event.preventDefault();
      this.primaryAction();
    });
    keyboard.on("keydown-Y", () => {
      if (this.session.pending?.kind === "yesNo") this.decide(() => this.session.answerYesNo(true));
    });
    keyboard.on("keydown-N", () => {
      if (this.session.pending?.kind === "yesNo") this.decide(() => this.session.answerYesNo(false));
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
    this.shell.consumePress(0, "spin");
    this.shell.consumePress(0, "hint");
  }

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.busy;
  }

  private canHumanAct(): boolean {
    if (this.session.over || this.isFrozen()) return false;
    return this.session.current?.kind === "human";
  }

  private primaryAction(): void {
    if (!this.canHumanAct()) return;
    const pending = this.session.pending;
    if (pending?.kind === "graduateSpin") {
      this.decide(() => this.session.spinToGraduate());
      return;
    }
    if (pending) return;
    const outcome = this.session.spin();
    if (!outcome) return;
    if (outcome.path.length > 1) {
      this.animateOutcome(outcome, () => this.maybeScheduleBot());
    } else {
      this.layout();
      this.refreshHud();
      this.maybeScheduleBot();
    }
  }

  private decide(run: () => void): void {
    run();
    this.layout();
    this.refreshHud();
    this.maybeScheduleBot();
  }

  private showHint(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    const leader = [...this.session.seats].sort((a, b) => b.money - a.money)[0];
    if (!leader) return;
    this.session.message = `${leader.name} leads with ${formatMoney(leader.money)}${leader.career ? ` as ${leader.career.name}` : ""}. Paydays collect salary - watch your bonus number!`;
    this.layout();
  }

  /* -------------------------------- animation ------------------------------ */

  private animateOutcome(outcome: SpinOutcome, done: () => void): void {
    this.busy = true;
    this.layout();
    let index = 0;
    const tick = (): void => {
      if (this.destroyed) return;
      if (index < outcome.path.length) {
        this.displayPos.set(outcome.seat, outcome.path[index] as number);
        index += 1;
        this.layout();
        this.animTimer = this.time.delayedCall(170, tick);
        return;
      }
      this.displayPos.delete(outcome.seat);
      this.busy = false;
      this.layout();
      this.refreshHud();
      done();
    };
    this.animTimer = this.time.delayedCall(170, tick);
  }

  private maybeScheduleBot(): void {
    this.cancelBot();
    if (this.destroyed || !this.created || this.session.over) return;
    if (this.session.current?.kind !== "bot") return;
    this.botTimer = this.time.delayedCall(650, () => {
      if (this.destroyed) return;
      if (this.isFrozen()) {
        this.maybeScheduleBot();
        return;
      }
      const acted = this.session.botAct();
      if (!acted) return;
      this.layout();
      this.refreshHud();
      this.maybeScheduleBot();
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
    const me = session.seats[0];
    this.shell.setChip("turn", session.over ? "Over" : (session.current?.name ?? "-"));
    this.shell.setChip("money", me ? formatMoney(me.money) : "-");
    this.shell.setChip("salary", me?.career ? formatMoney(me.career.salary) : "-");
    this.shell.setChip("family", String(me?.family ?? 0));
    this.shell.setChip("loans", me ? formatMoney(me.loans) : "-");
  }

  private handleResult(winner: number): void {
    this.refreshHud();
    this.cancelTimers();
    this.resultTimer = this.time.delayedCall(600, () => {
      if (this.destroyed) return;
      const session = this.session;
      const winnerSeat = session.seats[winner];
      const lines = session.seats
        .map((seat, i) => `${seat.name}: ${formatMoney(this.estimate(seat, i))}`)
        .join("  |  ");
      const actions: DialogAction[] = [
        { label: "Play again", variant: "primary", onClick: () => this.restartLevel() },
        { label: "Close" },
      ];
      this.shell.showDialog("result", {
        title: this.session.setupKind === "vsBot" ? (winner === 0 ? "You win!" : "Bot wins") : `${winnerSeat?.name ?? "Someone"} wins!`,
        body: `What a life! Final scores - ${lines}.`,
        actions,
      });
    });
  }

  private estimate(seat: (typeof this.session.seats)[number], index: number): number {
    void index;
    return (
      seat.money -
      seat.loans * 1.2 +
      seat.houses.reduce((sum, h) => sum + h.resale, 0) +
      seat.family * 10_000 +
      seat.pets * 10_000
    );
  }

  private shutdown(): void {
    this.destroyed = true;
    this.cancelTimers();
    this.scale.off("resize", this.layout, this);
  }
}

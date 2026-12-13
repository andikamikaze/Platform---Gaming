/*
 * Phaser view for Carrom. Rules, physics and campaign state live in
 * logic.ts / session.ts; this scene draws the board and turns pointer,
 * keyboard and touch-pad input into shots.
 */
import Phaser from "phaser";
import { tokenColor } from "../../assets/tokens";
import type { SeatIndex } from "../../shared/player";
import type { GameShell } from "../../shell/GameShell";
import {
  BASE_Y,
  BOARD,
  POCKET_R,
  POCKETS,
  R_STR,
  WALL,
  type Body,
  clamp01,
  predictPath,
} from "./logic";
import { CarromSession, type CarromRoundResult, type CheatKey } from "./session";

const UI_FONT = "'Inter', 'Segoe UI', system-ui, sans-serif";
const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0b1120;

const BOARD_LIGHT = 0xf4f1e8;
const BOARD_EDGE = 0xe2ddcf;
const BOARD_INNER = 0xfbf9f3;
const BOARD_INNER_EDGE = 0xece7da;
const POCKET = 0x2e2a24;
const CENTER_RING = 0xe3ddcc;
const QUEEN_RING = 0xe8c9c4;
const BASELINE = 0xd8d2c2;
const BASELINE_DOT = 0xcf6b5f;
const STRIKER = 0x4c7dff;
const WHITE_FILL = 0xffffff;
const WHITE_EDGE = 0xc9c4b8;
const BLACK_FILL = 0x2b2f36;
const BLACK_EDGE = 0x171a1f;
const QUEEN_FILL = 0xd9534f;
const QUEEN_EDGE = 0xb03e3a;
const GUIDE_LOW = 0x4c7dff;
const GUIDE_MID = 0xdfa63e;
const GUIDE_HIGH = 0xd9534f;
const PULL = 0x9aa1ab;

export interface CarromSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

interface BoardRect {
  x: number;
  y: number;
  size: number;
  scale: number;
}

interface Point {
  x: number;
  y: number;
}

export class CarromScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: CarromSceneHooks;
  readonly session: CarromSession;

  private boardRoot: Phaser.GameObjects.Container | null = null;
  private boardGfx: Phaser.GameObjects.Graphics | null = null;
  private coinGfx: Phaser.GameObjects.Graphics | null = null;
  private guideGfx: Phaser.GameObjects.Graphics | null = null;
  private fxLayer: Phaser.GameObjects.Container | null = null;
  private rect: BoardRect = { x: 0, y: 0, size: 0, scale: 1 };

  private aimAngle = -Math.PI / 2;
  private aimPower = 0.55;
  private pulling = false;
  private pullPt: Point | null = null;
  private ptrMode: "pull" | "slide" | null = null;
  private lastTurnId = -1;
  private aiTimer: Phaser.Time.TimerEvent | null = null;
  private readonly padNext = new Map<string, number>();

  constructor(shell: GameShell, hooks: CarromSceneHooks) {
    super("carrom");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new CarromSession({
      onHud: () => this.syncHud(),
      onEnd: (result) => this.handleEnd(result),
      onPop: (text, x, y) => this.pop(text, x, y),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.boardRoot = this.add.container(0, 0);
    this.boardGfx = this.add.graphics();
    this.coinGfx = this.add.graphics();
    this.guideGfx = this.add.graphics();
    this.fxLayer = this.add.container(0, 0);
    this.boardRoot.add([this.boardGfx, this.coinGfx, this.guideGfx, this.fxLayer]);

    this.input.mouse?.disableContextMenu();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.aiTimer?.remove(false);
      this.aiTimer = null;
      this.input.keyboard?.removeAllListeners();
      this.input.off("pointerdown", this.onPointerDown, this);
      this.input.off("pointermove", this.onPointerMove, this);
      this.input.off("pointerup", this.onPointerUp, this);
      this.input.off("pointerupoutside", this.onPointerUp, this);
    });

    this.layout();
    this.lastTurnId = -1;
    this.syncHud();
    this.scheduleAi();
  }

  update(_time: number, delta: number): void {
    if (!this.shell.isPaused()) this.session.advance(delta / 1000);
    this.syncTurnAim();
    this.handlePad();
    this.renderDynamics();
    this.scheduleAi();
  }

  /* ------------------------------ public controls ---------------------------- */

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.session.restart();
    this.lastTurnId = -1;
    this.aimAngle = -Math.PI / 2;
    this.aimPower = 0.55;
    this.syncHud();
    this.scheduleAi();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.session.next();
    this.lastTurnId = -1;
    this.aimAngle = -Math.PI / 2;
    this.aimPower = 0.55;
    this.syncHud();
    this.scheduleAi();
  }

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  toggleCheat(key: CheatKey): boolean {
    const on = this.session.toggleCheat(key);
    if (key === "assist") this.pop(on ? "Aim assist ON" : "Aim assist OFF", 220, 190);
    return on;
  }

  toggleAssist(): boolean {
    return this.toggleCheat("assist");
  }

  get cheats(): CarromSession["cheats"] {
    return this.session.cheats;
  }

  skipAiCheat(): void {
    if (this.session.skipAiTurn()) this.scheduleAi();
  }

  pocketWhiteCheat(): void {
    this.session.pocketWhiteCheat();
  }

  /* -------------------------------- lifecycle ------------------------------- */

  private isBlocked(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.shell.isPassDeviceOpen();
  }

  private canAim(): boolean {
    return this.session.canAim && !this.isBlocked();
  }

  private syncTurnAim(): void {
    if (this.session.state.turnId === this.lastTurnId) return;
    this.lastTurnId = this.session.state.turnId;
    this.pulling = false;
    this.pullPt = null;
    this.ptrMode = null;
    if (this.session.state.phase === "aim" && this.session.state.turn === "w") {
      this.aimAngle = -Math.PI / 2;
      this.aimPower = 0.55;
      this.syncHud();
    }
  }

  private scheduleAi(): void {
    const active = this.session.needsAi() && !this.isBlocked();
    if (active) {
      if (!this.aiTimer) {
        this.aiTimer = this.time.delayedCall(900, () => {
          this.aiTimer = null;
          if (!this.session.needsAi() || this.isBlocked()) {
            this.scheduleAi();
            return;
          }
          this.session.aiShoot();
        });
      }
      return;
    }
    if (this.aiTimer) {
      this.aiTimer.remove(false);
      this.aiTimer = null;
    }
  }

  /* ---------------------------------- layout --------------------------------- */

  private layout(): void {
    const width = this.scale.width;
    const height = this.scale.height;
    const padReserve = Math.min(150, height * 0.28);
    const margin = 10;
    const size = Math.max(180, Math.min(width - margin * 2, height - padReserve - margin * 2));
    const x = (width - size) / 2;
    const y = Math.max(margin, (height - padReserve - size) / 2);
    this.rect = { x, y, size, scale: size / BOARD };
    this.boardRoot?.setPosition(x, y).setScale(this.rect.scale);
    this.drawBoard();
  }

  private drawBoard(): void {
    const g = this.boardGfx;
    if (!g) return;
    g.clear();
    g.fillStyle(BOARD_LIGHT, 1);
    g.fillRoundedRect(1, 1, BOARD - 2, BOARD - 2, 16);
    g.lineStyle(2, BOARD_EDGE, 1);
    g.strokeRoundedRect(1, 1, BOARD - 2, BOARD - 2, 16);

    g.fillStyle(BOARD_INNER, 1);
    g.fillRoundedRect(WALL, WALL, BOARD - WALL * 2, BOARD - WALL * 2, 10);
    g.lineStyle(1.5, BOARD_INNER_EDGE, 1);
    g.strokeRoundedRect(WALL, WALL, BOARD - WALL * 2, BOARD - WALL * 2, 10);

    for (const pocket of POCKETS) {
      g.fillStyle(POCKET, 1);
      g.fillCircle(pocket[0], pocket[1], POCKET_R);
    }

    g.lineStyle(1.5, CENTER_RING, 1);
    g.strokeCircle(220, 220, 54);
    g.lineStyle(1.5, QUEEN_RING, 1);
    g.strokeCircle(220, 220, 14);

    for (const y of [BASE_Y.w, BASE_Y.b]) {
      g.lineStyle(2, BASELINE, 1);
      g.lineBetween(70, y, 370, y);
      g.fillStyle(BASELINE_DOT, 1);
      g.fillCircle(70, y, 4);
      g.fillCircle(370, y, 4);
    }
  }

  /* --------------------------------- rendering -------------------------------- */

  private renderDynamics(): void {
    const coins = this.coinGfx;
    const guide = this.guideGfx;
    if (!coins || !guide) return;
    coins.clear();
    guide.clear();
    for (const coin of this.session.state.coins) this.drawCoin(coins, coin);
    this.drawStriker(coins, this.session.state.striker);
    this.drawGuide(guide);
  }

  private drawCoin(g: Phaser.GameObjects.Graphics, body: Body): void {
    if (body.pocketed) return;
    let fill = WHITE_FILL;
    let edge = WHITE_EDGE;
    if (body.queen) {
      fill = QUEEN_FILL;
      edge = QUEEN_EDGE;
    } else if (body.color === "black") {
      fill = BLACK_FILL;
      edge = BLACK_EDGE;
    }
    g.fillStyle(fill, 1);
    g.fillCircle(body.x, body.y, body.r);
    g.lineStyle(1.5, edge, 1);
    g.strokeCircle(body.x, body.y, body.r);
  }

  private drawStriker(g: Phaser.GameObjects.Graphics, body: Body): void {
    if (body.pocketed) return;
    g.fillStyle(STRIKER, 1);
    g.fillCircle(body.x, body.y, body.r);
    g.lineStyle(2, 0xffffff, 1);
    g.strokeCircle(body.x, body.y, body.r);
    g.fillStyle(0xffffff, 1);
    g.fillCircle(body.x, body.y, 3.5);
    if (this.canAim()) {
      g.lineStyle(1.5, STRIKER, 0.4);
      g.strokeCircle(body.x, body.y, body.r + 7);
    }
  }

  private drawGuide(g: Phaser.GameObjects.Graphics): void {
    if (!this.canAim()) return;
    const striker = this.session.state.striker;
    const color = this.aimPower > 0.75 ? GUIDE_HIGH : this.aimPower > 0.45 ? GUIDE_MID : GUIDE_LOW;
    if (this.session.cheats.assist) {
      const path = predictPath(this.session.state, this.aimAngle);
      g.lineStyle(2, color, 0.85);
      g.beginPath();
      path.pts.forEach(([px, py], index) => {
        if (index === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      });
      g.strokePath();
      if (path.hit) {
        g.lineStyle(1.5, color, 0.7);
        g.strokeCircle(path.hit.x, path.hit.y, R_STR);
        const coin = path.hit.coin;
        let nx = coin.x - path.hit.x;
        let ny = coin.y - path.hit.y;
        const distance = Math.hypot(nx, ny) || 1;
        nx /= distance;
        ny /= distance;
        g.lineStyle(2, color, 0.8);
        g.lineBetween(coin.x, coin.y, coin.x + nx * 52, coin.y + ny * 52);
        g.fillStyle(color, 1);
        g.fillCircle(coin.x + nx * 52, coin.y + ny * 52, 3.5);
      }
    } else {
      const length = 54 + this.aimPower * 130;
      const ux = Math.cos(this.aimAngle);
      const uy = Math.sin(this.aimAngle);
      g.lineStyle(2.5, color, 1);
      g.lineBetween(striker.x, striker.y, striker.x + ux * length, striker.y + uy * length);
      g.fillStyle(color, 1);
      g.fillCircle(striker.x + ux * length, striker.y + uy * length, 4.5);
    }
    if (this.pulling && this.pullPt) {
      g.lineStyle(1.5, PULL, 0.8);
      g.lineBetween(striker.x, striker.y, this.pullPt.x, this.pullPt.y);
      g.strokeCircle(this.pullPt.x, this.pullPt.y, 5);
    }
  }

  private pop(text: string, x: number, y: number): void {
    const layer = this.fxLayer;
    if (!layer) return;
    const node = this.add
      .text(x, y - 18, text, {
        fontFamily: UI_FONT,
        fontSize: "16px",
        fontStyle: "800",
        color: "#1f2937",
        stroke: "#fbf9f3",
        strokeThickness: 3,
      })
      .setOrigin(0.5);
    layer.add(node);
    this.tweens.add({
      targets: node,
      y: y - 52,
      alpha: 0,
      duration: 850,
      ease: "Cubic.easeOut",
      onComplete: () => node.destroy(),
    });
  }

  /* ----------------------------------- input ---------------------------------- */

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    keyboard?.on("keydown-LEFT", (event: KeyboardEvent) => {
      event.preventDefault();
      this.slideBy(-8);
    });
    keyboard?.on("keydown-RIGHT", (event: KeyboardEvent) => {
      event.preventDefault();
      this.slideBy(8);
    });
    keyboard?.on("keydown-UP", (event: KeyboardEvent) => {
      event.preventDefault();
      this.adjustPower(0.05);
    });
    keyboard?.on("keydown-DOWN", (event: KeyboardEvent) => {
      event.preventDefault();
      this.adjustPower(-0.05);
    });
    keyboard?.on("keydown-A", () => this.rotateAim(-0.035));
    keyboard?.on("keydown-D", () => this.rotateAim(0.035));
    keyboard?.on("keydown-SPACE", (event: KeyboardEvent) => {
      event.preventDefault();
      this.fireShot();
    });
    keyboard?.on("keydown-ENTER", () => this.fireShot());
    keyboard?.on("keydown-H", () => this.toggleHelp());
    keyboard?.on("keydown-C", () => this.toggleCheats());
    keyboard?.on("keydown-I", () => this.toggleAssist());
    keyboard?.on("keydown-R", () => {
      if (!this.isBlocked()) this.restartLevel();
    });

    this.input.on("pointerdown", this.onPointerDown, this);
    this.input.on("pointermove", this.onPointerMove, this);
    this.input.on("pointerup", this.onPointerUp, this);
    this.input.on("pointerupoutside", this.onPointerUp, this);
  }

  private toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    if (this.shell.isDialogOpen()) return;
    this.session.markHelpSeen();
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

  private toBoard(pointer: Phaser.Input.Pointer): Point {
    return {
      x: (pointer.x - this.rect.x) / this.rect.scale,
      y: (pointer.y - this.rect.y) / this.rect.scale,
    };
  }

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    if (!this.canAim()) return;
    const point = this.toBoard(pointer);
    if (point.x < 0 || point.y < 0 || point.x > BOARD || point.y > BOARD) return;
    const striker = this.session.state.striker;
    const distance = Math.hypot(point.x - striker.x, point.y - striker.y);
    if (distance < 46) {
      this.ptrMode = "pull";
      this.pulling = true;
      this.updatePull(point);
    } else if (Math.abs(point.y - BASE_Y.w) < 24) {
      this.ptrMode = "slide";
      this.session.slideStriker(point.x);
    }
  }

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    if (!this.ptrMode || !this.canAim()) return;
    const point = this.toBoard(pointer);
    if (this.ptrMode === "pull") this.updatePull(point);
    else this.session.slideStriker(point.x);
  }

  private onPointerUp(pointer: Phaser.Input.Pointer): void {
    if (this.ptrMode === "pull") {
      const point = this.toBoard(pointer);
      const striker = this.session.state.striker;
      const distance = Math.hypot(striker.x - point.x, striker.y - point.y);
      this.pulling = false;
      this.pullPt = null;
      this.ptrMode = null;
      if (distance >= 14) this.fireShot();
    } else {
      this.ptrMode = null;
    }
  }

  private updatePull(point: Point): void {
    this.pullPt = point;
    const striker = this.session.state.striker;
    const dx = striker.x - point.x;
    const dy = striker.y - point.y;
    const distance = Math.hypot(dx, dy);
    if (distance > 4) {
      this.aimAngle = Math.atan2(dy, dx);
      this.aimPower = clamp01(distance / 150);
      this.syncHud();
    }
  }

  private slideBy(dx: number): void {
    if (!this.canAim()) return;
    this.session.slideStriker(this.session.state.striker.x + dx);
  }

  private rotateAim(delta: number): void {
    if (!this.canAim()) return;
    this.aimAngle += delta;
  }

  private adjustPower(delta: number): void {
    if (!this.canAim()) return;
    this.aimPower = clamp01(this.aimPower + delta);
    this.syncHud();
  }

  private fireShot(): void {
    if (!this.canAim()) return;
    this.session.shoot(this.session.state.striker.x, this.aimAngle, this.aimPower);
  }

  private handlePad(): void {
    const seat: SeatIndex = this.shell.getActiveSeat();
    this.padRepeat(seat, "left", () => this.slideBy(-6));
    this.padRepeat(seat, "right", () => this.slideBy(6));
    this.padRepeat(seat, "up", () => this.adjustPower(0.04));
    this.padRepeat(seat, "down", () => this.adjustPower(-0.04));
    if (this.shell.consumePress(seat, "shoot")) this.fireShot();
    if (this.shell.consumePress(seat, "hint")) this.toggleAssist();
  }

  private padRepeat(seat: SeatIndex, control: string, action: () => void): void {
    if (!this.shell.isControlDown(seat, control)) {
      this.padNext.delete(control);
      return;
    }
    const now = this.time.now;
    const next = this.padNext.get(control) ?? 0;
    if (now < next) return;
    action();
    this.padNext.set(control, now + 110);
  }

  /* ------------------------------------ HUD ----------------------------------- */

  private syncHud(): void {
    const state = this.session.state;
    this.shell.setChip("level", `Level ${this.session.levelIndex}${this.session.levelIndex > 100 ? "+" : ""}`);
    this.shell.setChip(
      "shots",
      state.shotsLimit != null
        ? `${Math.max(0, state.shotsLimit - state.shotsUsed)}/${state.shotsLimit}`
        : "Duel",
    );
    const whiteLeft = state.coins.filter((coin) => !coin.queen && coin.color === "white" && !coin.pocketed).length;
    const blackLeft = state.coins.filter((coin) => !coin.queen && coin.color === "black" && !coin.pocketed).length;
    this.shell.setChip("white", String(whiteLeft));
    this.shell.setChip("black", String(blackLeft));
    this.shell.setChip("turn", this.turnText());
    this.shell.setChip("power", `${Math.round(this.aimPower * 100)}%`);
    this.shell.setChip("note", shorten(state.note, 46));
    this.shell.setChip("best", String(this.session.bestScore));
  }

  private turnText(): string {
    const state = this.session.state;
    if (state.phase === "over") return "GAME OVER";
    if (state.phase === "sim") return "IN PLAY";
    return state.turn === "w" ? "YOUR TURN" : "AI TURN";
  }

  /* ----------------------------------- result --------------------------------- */

  private handleEnd(result: CarromRoundResult): void {
    const title = result.won
      ? result.campaignComplete
        ? "Campaign complete!"
        : "Level clear!"
      : "Level failed";
    const shots = result.shotsLimit != null ? ` Shots ${result.shotsUsed}/${result.shotsLimit}.` : "";
    const body = `Level ${result.level}${result.level > 100 ? " (endless)" : ""} - ${result.name}. White score ${result.score}, best ${result.best}.${shots}`;
    const actions = result.won
      ? [
          {
            label: result.campaignComplete ? "Start endless (101)" : "Next level",
            variant: "primary" as const,
            onClick: () => this.nextLevel(),
          },
          { label: "Replay", onClick: () => this.restartLevel() },
        ]
      : [{ label: "Try again", variant: "primary" as const, onClick: () => this.restartLevel() }];
    this.shell.showDialog("result", { title, body, actions });
  }
}

function shorten(value: string, max: number): string {
  if (value.length <= max) return value;
  return `${value.slice(0, max - 1)}\u2026`;
}

/*
 * Phaser view for Basketball Shot. Rules, physics, the bot and campaign state
 * live in logic.ts/session.ts; this file rebuilds the legacy court and turns
 * pointer, keyboard and touch-pad input into shots.
 */
import Phaser from "phaser";
import { tokenColor } from "../../assets/tokens";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  BALL_RADIUS,
  BOARD_BOT,
  BOARD_TOP,
  BOARD_X,
  DT,
  FLOOR,
  HAND_Y,
  HEIGHT,
  MAX_ANGLE,
  MAX_STEPS,
  MIN_ANGLE,
  PREVIEW_SAMPLES,
  RIM_W,
  RIM_X,
  RIM_Y,
  WORLD,
  clamp,
  findPowerForAngle,
  findSolution,
  launchSpeed,
  pointsFor,
  simStep,
  simulateShot,
  type Ball,
  type Seat,
  type ShotSolution,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import {
  BasketballShotSession,
  type CheatKey,
  type RoundResult,
  type ShotRecord,
} from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;

const COURT_DARK = 0x0f1830;
const FLOOR_FILL = 0x131f3a;
const LINE = 0x2c3a5c;
const BOARD_LINE = 0x94a3b8;
const BOARD_FILL = 0x22304f;
const RIM_COLOR = 0xf87171;
const NET_COLOR = 0x64748b;
const HAND_BLUE = 0x38bdf8;
const BOT_PURPLE = 0xa78bfa;
const BALL_FILL = 0xfb923c;
const BALL_LINE = 0x9a3412;
const AMBER = 0xfbbf24;
const GREEN = 0x34d399;
const RED = 0xf87171;
const YELLOW = 0xfde047;

const HUD_INTERVAL_MS = 200;
const RESULT_DELAY_MS = 650;
const PREVIEW_THROTTLE_MS = 140;

export interface BasketballSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

interface AnimatedBall extends Ball {
  rot: number;
}

interface ShotAnimation {
  record: ShotRecord;
  ball: AnimatedBall;
  trail: Array<[number, number]>;
  made: boolean;
  madeSteps: number;
  steps: number;
  acc: number;
}

export class BasketballShotScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: BasketballSceneHooks;
  private readonly session: BasketballShotSession;

  private staticG: Phaser.GameObjects.Graphics | null = null;
  private dynamicG: Phaser.GameObjects.Graphics | null = null;
  private ballG: Phaser.GameObjects.Graphics | null = null;
  private flashText: Phaser.GameObjects.Text | null = null;
  private spotText: Phaser.GameObjects.Text | null = null;
  private angleText: Phaser.GameObjects.Text | null = null;
  private threeTextL: Phaser.GameObjects.Text | null = null;
  private threeTextR: Phaser.GameObjects.Text | null = null;

  private camX = 0;
  private viewWidth = 880;
  private scrollY = 0;

  private angle = 52;
  private angleLocked = false;
  private powerPhase = 0;
  private power = 0;
  private markerPower: number | null = null;
  private markerSpotX = -1;
  private markerAngle = -1;

  private anim: ShotAnimation | null = null;
  private flashT = 0;
  private dragging = false;
  private lastPreviewAt = 0;
  private previewPoints: Array<[number, number]> = [];

  private padVisible = false;
  private readonly padRepeat = new Map<string, number>();
  private hudAccumulator = 0;

  private resultPending: RoundResult | null = null;
  private resultAt = 0;

  constructor(shell: GameShell, hooks: BasketballSceneHooks) {
    super("basketball-shot");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new BasketballShotSession({
      onHud: () => this.updateHud(),
      onRoundEnd: (result) => this.handleRoundEnd(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.staticG = this.add.graphics();
    this.dynamicG = this.add.graphics();
    this.ballG = this.add.graphics();
    this.drawBallShape(this.ballG);

    const mono = { fontFamily: "monospace" };
    this.flashText = this.add
      .text(0, 0, "", { ...mono, fontSize: "22px", fontStyle: "bold", color: "#fbbf24" })
      .setOrigin(0.5)
      .setDepth(3);
    this.spotText = this.add
      .text(0, 0, "", { ...mono, fontSize: "11px", color: "#8ea0c0" })
      .setOrigin(0.5, 0);
    this.angleText = this.add
      .text(0, 0, "", { ...mono, fontSize: "13px", fontStyle: "bold", color: "#fde047" })
      .setOrigin(0.5);
    this.threeTextL = this.add.text(0, 352, "3 PTS", { ...mono, fontSize: "11px", color: "#5c6f96" }).setOrigin(1, 0);
    this.threeTextR = this.add.text(0, 352, "2 PTS", { ...mono, fontSize: "11px", color: "#5c6f96" }).setOrigin(0, 0);

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);

    this.layout();
    this.drawStatic();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.updateHud();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.off("pointerdown", this.handlePointerDown, this);
      this.input.off("pointermove", this.handlePointerMove, this);
      this.input.off("pointerup", this.handlePointerUp, this);
      this.input.keyboard?.off("keydown", this.handleKey, this);
    });
  }

  update(time: number, delta: number): void {
    const dt = Math.min(0.05, delta / 1000);
    this.pollPad(delta);

    if (this.frozen()) {
      this.redraw();
      return;
    }

    if (this.session.phase !== "over") {
      this.powerPhase += dt / (this.session.cheats.slow ? 2.7 : 0.9);
      const cycle = this.powerPhase % 2;
      this.power = cycle < 1 ? cycle : 2 - cycle;
    }

    this.session.advance(dt);

    const pending = this.session.pending;
    if (pending && (!this.anim || this.anim.record.id !== pending.id)) {
      this.startAnimation(pending);
    }

    if (this.anim) {
      this.anim.acc += dt;
      let guard = 0;
      while (this.anim && this.anim.acc >= DT && guard < 48) {
        this.anim.acc -= DT;
        this.stepAnimation();
        guard += 1;
      }
    }

    this.refreshMarker();
    this.followCamera(dt);
    this.redraw();

    if (this.flashT > 0) this.flashT = Math.max(0, this.flashT - dt);

    if (this.resultPending && time >= this.resultAt && !this.shell.isDialogOpen()) {
      const result = this.resultPending;
      this.resultPending = null;
      this.showResult(result);
    }

    this.hudAccumulator += delta;
    if (this.hudAccumulator >= HUD_INTERVAL_MS) {
      this.hudAccumulator = 0;
      this.updateHud();
    }
  }

  /* ------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    if (paused) {
      this.dragging = false;
      this.scene.pause();
    } else {
      this.scene.resume();
    }
  }

  restartLevel(): void {
    this.closeDialogs();
    this.anim = null;
    this.resultPending = null;
    this.session.restart();
    this.resetLocal();
    this.updateHud();
  }

  nextLevel(): void {
    this.closeDialogs();
    this.anim = null;
    this.resultPending = null;
    this.session.next();
    this.resetLocal();
    this.updateHud();
  }

  cheatEnabled(key: CheatKey): boolean {
    return this.session.cheatEnabled(key);
  }

  toggleCheat(key: CheatKey): boolean {
    const on = this.session.toggleCheat(key);
    if (key === "perfect") {
      this.markerPower = null;
      this.markerSpotX = -1;
      this.markerAngle = -1;
    }
    this.updateHud();
    return on;
  }

  /* ------------------------------- lifecycle -------------------------------- */

  private frozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen();
  }

  private bindInput(): void {
    this.input.on("pointerdown", this.handlePointerDown, this);
    this.input.on("pointermove", this.handlePointerMove, this);
    this.input.on("pointerup", this.handlePointerUp, this);
    this.input.mouse?.disableContextMenu();
    this.input.keyboard?.on("keydown", this.handleKey, this);
  }

  private layout(): void {
    const { width, height } = this.scale;
    const padReserve = this.padVisible ? Math.min(170, height * 0.28) : 0;
    const usable = Math.max(120, height - padReserve);
    const zoom = clamp(usable / HEIGHT, 0.32, 1.6);
    this.cameras.main.setZoom(zoom);
    this.viewWidth = width / zoom;
    this.scrollY = HEIGHT / 2 - usable / (2 * zoom);
    this.followCamera(0, true);
  }

  private cameraTarget(): number {
    const spot = this.session.currentSpot();
    const focus = this.anim ? this.anim.ball.x : (spot?.x ?? 800);
    if (this.viewWidth >= WORLD) return (WORLD - this.viewWidth) / 2;
    if (this.session.phase === "over") return WORLD - this.viewWidth;
    const anchor = this.anim ? 0.43 : 0.18;
    return clamp(focus - this.viewWidth * anchor, 0, WORLD - this.viewWidth);
  }

  private followCamera(dt: number, snap = false): void {
    const target = this.cameraTarget();
    if (snap) {
      this.camX = target;
    } else {
      this.camX += (target - this.camX) * Math.min(1, dt * 6);
      if (Math.abs(target - this.camX) < 0.5) this.camX = target;
    }
    this.cameras.main.setScroll(this.camX, this.scrollY);
  }

  /* --------------------------------- input ---------------------------------- */

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.frozen()) return;
    if (pointer.rightButtonDown()) return;
    if (pointer.wasTouch) {
      this.dragging = true;
      this.aimFromPointer(pointer);
      return;
    }
    this.aimFromPointer(pointer);
    this.tapAction();
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    if (this.frozen()) return;
    if (pointer.wasTouch && !this.dragging) return;
    this.aimFromPointer(pointer);
  }

  private handlePointerUp(pointer: Phaser.Input.Pointer): void {
    if (!this.dragging) return;
    this.dragging = false;
    if (this.frozen()) return;
    this.aimFromPointer(pointer);
    this.tapAction();
  }

  private aimFromPointer(pointer: Phaser.Input.Pointer): void {
    if (!this.session.canAim() || this.angleLocked) return;
    const spot = this.session.currentSpot();
    if (!spot) return;
    const degrees =
      (Math.atan2(HAND_Y - pointer.worldY, pointer.worldX - spot.x) * 180) / Math.PI;
    this.setAngle(degrees);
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
    if (event.code === "KeyB") {
      event.preventDefault();
      this.togglePad();
      return;
    }
    if (this.frozen()) {
      event.preventDefault();
      return;
    }
    if (event.code === "KeyI") {
      event.preventDefault();
      this.useHint();
      return;
    }
    if (event.code === "KeyR") {
      event.preventDefault();
      this.restartLevel();
      return;
    }
    if (event.code === "BracketLeft" || event.code === "BracketRight") {
      event.preventDefault();
      this.stepLevel(event.code === "BracketRight" ? 1 : -1);
      return;
    }
    if (event.code === "ArrowUp" || event.code === "ArrowDown" || event.code === "KeyW" || event.code === "KeyS") {
      event.preventDefault();
      if (this.session.canAim()) {
        this.unlockAngle();
        const delta = event.code === "ArrowUp" || event.code === "KeyW" ? 1 : -1;
        this.setAngle(this.angle + delta);
      }
      return;
    }
    if (event.code === "Space" || event.code === "Enter") {
      if (target instanceof HTMLElement && target.closest("button")) return;
      event.preventDefault();
      if (event.repeat) return;
      if (this.session.phase === "over") {
        this.restartLevel();
        return;
      }
      this.tapAction();
    }
  }

  private pollPad(delta: number): void {
    if (this.frozen()) {
      this.padRepeat.clear();
      return;
    }
    const repeatable = new Set(["up", "down"]);
    for (const control of ["up", "down", "shoot", "hint"]) {
      const pressed = this.shell.consumePress(0, control);
      const down = this.shell.isControlDown(0, control);
      if (pressed) {
        this.actPad(control);
        if (repeatable.has(control)) this.padRepeat.set(control, 280);
      } else if (down && repeatable.has(control)) {
        const remaining = (this.padRepeat.get(control) ?? 0) - delta;
        if (remaining <= 0) {
          this.actPad(control);
          this.padRepeat.set(control, 90);
        } else {
          this.padRepeat.set(control, remaining);
        }
      } else if (!down) {
        this.padRepeat.delete(control);
      }
    }
  }

  private actPad(control: string): void {
    switch (control) {
      case "up":
      case "down":
        if (this.session.canAim()) {
          this.unlockAngle();
          this.setAngle(this.angle + (control === "up" ? 1 : -1));
        }
        break;
      case "shoot":
        this.tapAction();
        break;
      case "hint":
        this.useHint();
        break;
      default:
        break;
    }
  }

  private togglePad(): void {
    this.padVisible = !this.padVisible;
    this.shell.setPadsVisible(this.padVisible);
    this.layout();
  }

  /* ------------------------------ aim helpers ------------------------------- */

  private setAngle(value: number): void {
    this.angle = clamp(Math.round(value * 10) / 10, MIN_ANGLE, MAX_ANGLE);
  }

  private unlockAngle(): void {
    this.angleLocked = false;
  }

  private tapAction(): void {
    if (this.frozen() || !this.session.canShoot()) return;
    if (!this.angleLocked) {
      this.angleLocked = true;
      this.refreshMarker(true);
      this.toast("Angle locked - click again to shoot", 1.4);
      return;
    }
    this.shootNow();
  }

  private shootNow(): void {
    if (!this.session.canShoot()) return;
    let power = this.power;
    const spot = this.session.currentSpot();
    if (
      this.markerPower !== null &&
      spot &&
      this.markerSpotX === spot.x &&
      Math.abs(power - this.markerPower) <= 0.06
    ) {
      power = this.markerPower;
    }
    const record = this.session.shoot(this.angle, power);
    this.angleLocked = false;
    this.markerPower = null;
    this.markerSpotX = -1;
    this.markerAngle = -1;
    if (record) this.startAnimation(record);
    this.updateHud();
  }

  private useHint(): void {
    if (this.frozen() || !this.session.canAim()) return;
    const hint = this.session.hint();
    if (!hint) return;
    this.angleLocked = false;
    this.setAngle(hint.angle);
    this.markerSpotX = hint.x;
    this.markerAngle = this.angle;
    this.markerPower = hint.power;
    this.toast(`Hint: ${Math.round(hint.angle)}\u00b0 at ${Math.round(hint.power * 100)}% power`, 2.4);
  }

  /** Perfect-shot cheat: arm on a new spot and follow the current angle. */
  private refreshMarker(force = false): void {
    const spot = this.session.currentSpot();
    if (!spot) {
      this.markerPower = null;
      return;
    }
    if (this.markerSpotX !== spot.x && this.markerPower !== null && !this.session.cheats.perfect) {
      this.markerPower = null;
      this.markerSpotX = -1;
      this.markerAngle = -1;
    }
    if (!this.session.cheats.perfect || !this.session.canAim()) return;
    if (this.markerSpotX !== spot.x) {
      const solution = findSolution(spot.x);
      if (!solution) {
        this.markerPower = null;
        return;
      }
      this.markerSpotX = spot.x;
      this.markerAngle = solution.angle;
      this.markerPower = solution.power;
      this.setAngle(solution.angle);
      return;
    }
    if (force || this.markerAngle !== this.angle) {
      this.markerAngle = this.angle;
      this.markerPower = findPowerForAngle(spot.x, this.angle);
    }
  }

  /* --------------------------------- panels --------------------------------- */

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

  private closeDialogs(): void {
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("result");
  }

  /* -------------------------------- animation ------------------------------- */

  private startAnimation(record: ShotRecord): void {
    const angle = (record.angle * Math.PI) / 180;
    const speed = launchSpeed(record.power);
    this.anim = {
      record,
      ball: {
        x: record.x0,
        y: HAND_Y,
        py: HAND_Y,
        vx: Math.cos(angle) * speed,
        vy: -Math.sin(angle) * speed,
        rim: false,
        board: false,
        rest: 0,
        rot: 0,
      },
      trail: [],
      made: false,
      madeSteps: 0,
      steps: 0,
      acc: 0,
    };
    this.flashT = 0;
  }

  private stepAnimation(): void {
    const anim = this.anim;
    if (!anim) return;
    const ball = anim.ball;
    const event = simStep(ball);
    anim.steps += 1;
    ball.rot += (ball.vx * DT) / BALL_RADIUS;
    if (anim.steps % 4 === 0) {
      anim.trail.push([ball.x, ball.y]);
      if (anim.trail.length > 90) anim.trail.shift();
    }
    if (event === "made" && !anim.made) {
      anim.made = true;
      this.toast(`+${pointsFor(anim.record.x0, this.session.threeX)} pts`, 1.2);
    }
    if (anim.made) {
      anim.madeSteps += 1;
      if (anim.madeSteps > 300 || event === "rest" || event === "out") this.finishAnimation();
    } else if (event === "rest" || event === "out" || anim.steps > MAX_STEPS) {
      this.finishAnimation();
    }
  }

  private finishAnimation(): void {
    const anim = this.anim;
    if (!anim) return;
    const made = anim.made;
    const rim = anim.ball.rim;
    const board = anim.ball.board;
    this.anim = null;
    if (!made) this.toast(rim ? "Rim out" : board ? "Off the glass" : "Miss", 1.1);
    this.session.resolvePending();
    this.updateHud();
  }

  private toast(message: string, seconds: number): void {
    this.flashT = seconds;
    this.flashText?.setText(message);
  }

  /* ---------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const session = this.session;
    const round = session.roundOf();
    this.shell.setChip("level", session.endless ? `${session.levelIndex}+` : `${session.levelIndex}/${CAMPAIGN_LEVELS}`);
    this.shell.setChip(
      "round",
      session.phase === "over"
        ? "Final"
        : round < session.totalRounds
          ? `${round + 1}/${session.totalRounds}`
          : "Sudden death",
    );
    this.shell.setChip("you", String(session.scores[0]));
    this.shell.setChip("bot", String(session.scores[1]));
    this.shell.setChip("angle", `${Math.round(this.angle)}\u00b0`);
    const best = session.bestForLevel();
    this.shell.setChip("best", best > 0 ? String(best) : "\u2013");
    this.shell.setChip("status", this.statusText());
  }

  private statusText(): string {
    const session = this.session;
    if (session.phase === "over") {
      if (session.winner === "draw") return "Draw";
      return session.winner === 0 ? "You win" : "Bot wins";
    }
    if (session.phase === "flight") return "Flight";
    if (session.turn === 1) return "Bot aiming";
    if (this.angleLocked) return "Ready to shoot";
    return "Aim";
  }

  private handleRoundEnd(result: RoundResult): void {
    this.updateHud();
    this.resultPending = result;
    this.resultAt = this.time.now + RESULT_DELAY_MS;
  }

  private showResult(result: RoundResult): void {
    const title = result.draw ? "Draw" : result.won ? "Level Clear!" : "Bot wins";
    const parts = [`You ${result.score[0]} - ${result.score[1]} Bot.`];
    if (result.won) parts.push(`Level ${result.level} cleared.`);
    if (result.best) parts.push("New best score!");
    if (result.campaignComplete) parts.push("Campaign complete - endless levels unlocked.");
    else if (result.endless) parts.push("Endless challenge.");

    const actions: DialogAction[] = [{ label: "Replay", onClick: () => this.restartLevel() }];
    if (result.won || result.draw) {
      actions.push({
        label: result.level >= CAMPAIGN_LEVELS ? "Endless 101" : "Next level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    } else {
      actions.push({ label: "Try again", variant: "primary", onClick: () => this.restartLevel() });
    }
    this.shell.showDialog("result", { title, body: parts.join(" "), actions });
  }

  private resetLocal(): void {
    this.angle = 52;
    this.angleLocked = false;
    this.markerPower = null;
    this.markerSpotX = -1;
    this.markerAngle = -1;
    this.powerPhase = 0;
    this.power = 0;
    this.anim = null;
    this.dragging = false;
    this.flashT = 0;
    this.previewPoints = [];
    this.flashText?.setText("");
    this.drawStatic();
    this.followCamera(0, true);
  }

  private stepLevel(direction: number): void {
    const target = this.session.levelIndex + direction;
    if (!this.session.goTo(target)) return;
    this.anim = null;
    this.resultPending = null;
    this.closeDialogs();
    this.resetLocal();
    this.updateHud();
  }

  /* -------------------------------- rendering ------------------------------- */

  private drawBallShape(graphics: Phaser.GameObjects.Graphics): void {
    graphics.fillStyle(BALL_FILL, 1);
    graphics.fillCircle(0, 0, BALL_RADIUS);
    graphics.lineStyle(1.5, BALL_LINE, 1);
    graphics.strokeCircle(0, 0, BALL_RADIUS);
    graphics.beginPath();
    graphics.moveTo(-BALL_RADIUS, 0);
    graphics.lineTo(BALL_RADIUS, 0);
    graphics.moveTo(0, -BALL_RADIUS);
    graphics.lineTo(0, BALL_RADIUS);
    graphics.strokePath();
    graphics.beginPath();
    graphics.arc(-6.5, 0, 14.5, -0.85, 0.85);
    graphics.strokePath();
    graphics.beginPath();
    graphics.arc(6.5, 0, 14.5, Math.PI - 0.85, Math.PI + 0.85);
    graphics.strokePath();
  }

  private drawStatic(): void {
    const graphics = this.staticG;
    if (!graphics) return;
    graphics.clear();
    const threeX = this.session.threeX;

    graphics.fillStyle(FLOOR_FILL, 1);
    graphics.fillRect(0, FLOOR, WORLD, HEIGHT - FLOOR);
    graphics.lineStyle(2, LINE, 1);
    graphics.beginPath();
    graphics.moveTo(0, FLOOR);
    graphics.lineTo(WORLD, FLOOR);
    graphics.strokePath();

    this.drawDashedLine(graphics, threeX, 336, threeX, FLOOR, LINE, 2, 6, 8);
    this.threeTextL?.setPosition(threeX - 14, 352);
    this.threeTextR?.setPosition(threeX + 14, 352);

    graphics.fillStyle(BOARD_FILL, 1);
    graphics.fillRect(BOARD_X + 8, 120, 10, FLOOR - 120);
    graphics.fillStyle(COURT_DARK, 1);
    graphics.fillRect(BOARD_X, BOARD_TOP, 8, BOARD_BOT - BOARD_TOP);
    graphics.lineStyle(2, BOARD_LINE, 1);
    graphics.strokeRect(BOARD_X, BOARD_TOP, 8, BOARD_BOT - BOARD_TOP);
    graphics.lineStyle(1.5, RIM_COLOR, 1);
    graphics.strokeRect(BOARD_X + 1.5, 252, 5, 48);

    graphics.lineStyle(4, RIM_COLOR, 1);
    graphics.beginPath();
    graphics.moveTo(RIM_X + RIM_W, RIM_Y + 3);
    graphics.lineTo(BOARD_X, RIM_Y + 10);
    graphics.strokePath();
    graphics.lineStyle(5, RIM_COLOR, 1);
    graphics.beginPath();
    graphics.moveTo(RIM_X, RIM_Y);
    graphics.lineTo(RIM_X + RIM_W, RIM_Y);
    graphics.strokePath();

    graphics.lineStyle(1.2, NET_COLOR, 0.55);
    const net: Array<[number, number, number, number]> = [
      [RIM_X + 3, RIM_Y + 6, RIM_X + 12, RIM_Y + 52],
      [RIM_X + 19, RIM_Y + 6, RIM_X + 21, RIM_Y + 52],
      [RIM_X + 36, RIM_Y + 6, RIM_X + 34, RIM_Y + 52],
      [RIM_X + 52, RIM_Y + 6, RIM_X + 46, RIM_Y + 52],
      [RIM_X + 69, RIM_Y + 6, RIM_X + 58, RIM_Y + 52],
      [RIM_X + 5, RIM_Y + 26, RIM_X + 67, RIM_Y + 26],
      [RIM_X + 8, RIM_Y + 42, RIM_X + 62, RIM_Y + 42],
    ];
    for (const [x1, y1, x2, y2] of net) {
      graphics.beginPath();
      graphics.moveTo(x1, y1);
      graphics.lineTo(x2, y2);
      graphics.strokePath();
    }
  }

  private redraw(): void {
    const graphics = this.dynamicG;
    if (!graphics) return;
    graphics.clear();

    const session = this.session;
    const spot = session.currentSpot();
    const phase = session.phase;
    const showField = spot !== null && phase !== "over";

    if (spot && showField) {
      const shooter: Seat = this.anim ? this.anim.record.by : session.turn;
      this.drawPlayer(graphics, spot.x, shooter === 0 ? HAND_BLUE : BOT_PURPLE);

      graphics.fillStyle(AMBER, 1);
      graphics.fillTriangle(spot.x - 7, FLOOR, spot.x + 7, FLOOR, spot.x, FLOOR - 11);
      this.spotText?.setText(`${spot.label} - ${spot.pts} pts`.toUpperCase());
      this.spotText?.setPosition(spot.x, FLOOR + 27);
      this.spotText?.setVisible(true);

      const power = this.power;
      graphics.fillStyle(COURT_DARK, 1);
      graphics.fillRoundedRect(spot.x - 49, 306, 98, 10, 5);
      graphics.lineStyle(1, 0x475569, 1);
      graphics.strokeRoundedRect(spot.x - 49, 306, 98, 10, 5);
      const fillColor = power < 0.5 ? GREEN : power < 0.8 ? AMBER : RED;
      graphics.fillStyle(fillColor, 1);
      graphics.fillRect(spot.x - 48, 307, Math.max(0, power * 96), 8);
      if (this.markerPower !== null && this.markerSpotX === spot.x) {
        graphics.fillStyle(0xffffff, 1);
        graphics.fillRoundedRect(spot.x - 48 + this.markerPower * 96 - 1.5, 303, 3, 16, 1.5);
      }

      this.drawAim(graphics, spot.x);
    } else {
      this.spotText?.setVisible(false);
      this.angleText?.setVisible(false);
    }

    if (this.anim) {
      this.drawTrail(graphics, this.anim.trail);
      this.ballG?.setPosition(this.anim.ball.x, this.anim.ball.y);
      this.ballG?.setRotation(this.anim.ball.rot);
      this.ballG?.setVisible(true);
    } else if (spot && showField) {
      this.ballG?.setPosition(spot.x, HAND_Y);
      this.ballG?.setRotation(0);
      this.ballG?.setVisible(true);
    } else {
      this.ballG?.setVisible(false);
    }

    if (this.flashText) {
      this.flashText.setPosition(spot?.x ?? 800, 110);
      this.flashText.setAlpha(this.flashT > 0 ? 1 : 0);
    }

    this.drawPreview(graphics, spot);
  }

  private drawPlayer(graphics: Phaser.GameObjects.Graphics, x: number, color: number): void {
    graphics.fillStyle(color, 1);
    graphics.fillCircle(x, 362, 9);
    graphics.lineStyle(7, color, 1);
    graphics.beginPath();
    graphics.moveTo(x, 374);
    graphics.lineTo(x, 424);
    graphics.strokePath();
    graphics.lineStyle(5, color, 1);
    const limbs: Array<[number, number, number, number]> = [
      [x, 380, x - 11, 352],
      [x, 380, x + 11, 348],
      [x, 424, x - 9, 468],
      [x, 424, x + 9, 468],
    ];
    for (const [x1, y1, x2, y2] of limbs) {
      graphics.beginPath();
      graphics.moveTo(x1, y1);
      graphics.lineTo(x2, y2);
      graphics.strokePath();
    }
  }

  private drawAim(graphics: Phaser.GameObjects.Graphics, x: number): void {
    const session = this.session;
    const mine = session.canAim();
    const bot = !mine && session.phase === "aim" && session.turn === 1 && session.botAim !== null;
    if (!mine && !bot) {
      this.angleText?.setVisible(false);
      return;
    }
    const aim: ShotSolution = mine
      ? { angle: this.angle, power: this.power }
      : (session.botAim ?? { angle: 52, power: 0 });
    const length = 34 + 44 * (mine ? this.power : 0);
    const color = mine && this.angleLocked ? GREEN : YELLOW;
    const radians = (aim.angle * Math.PI) / 180;
    const dx = Math.cos(radians);
    const dy = -Math.sin(radians);
    const px = -dy;
    const py = dx;
    const startX = x + dx * 18;
    const startY = HAND_Y + dy * 18;
    const endX = x + dx * (18 + length);
    const endY = HAND_Y + dy * (18 + length);

    graphics.lineStyle(3, color, 1);
    graphics.beginPath();
    graphics.moveTo(startX, startY);
    graphics.lineTo(endX, endY);
    graphics.strokePath();
    graphics.fillStyle(color, 1);
    graphics.fillTriangle(
      endX + dx * 14,
      endY + dy * 14,
      endX + px * 6,
      endY + py * 6,
      endX - px * 6,
      endY - py * 6,
    );

    if (mine) {
      this.angleText?.setText(`${Math.round(this.angle)}\u00b0${this.angleLocked ? " \u2713" : ""}`);
      this.angleText?.setPosition(x, HAND_Y - 44);
      this.angleText?.setVisible(true);
    } else {
      this.angleText?.setVisible(false);
    }
  }

  private drawPreview(graphics: Phaser.GameObjects.Graphics, spot: { x: number } | null): void {
    if (!spot || !this.session.cheats.preview || !this.session.canAim()) {
      this.previewPoints = [];
      return;
    }
    const now = this.time.now;
    if (now - this.lastPreviewAt >= PREVIEW_THROTTLE_MS) {
      this.lastPreviewAt = now;
      const sim = simulateShot(spot.x, HAND_Y, this.angle, this.power, PREVIEW_SAMPLES);
      this.previewPoints = sim.samples.slice(1);
    }
    graphics.fillStyle(GREEN, 0.7);
    for (const [x, y] of this.previewPoints) graphics.fillCircle(x, y, 1.6);
  }

  private drawTrail(graphics: Phaser.GameObjects.Graphics, trail: ReadonlyArray<[number, number]>): void {
    if (trail.length < 2) return;
    graphics.lineStyle(2, AMBER, 0.3);
    for (let index = 1; index < trail.length; index += 1) {
      const from = trail[index - 1];
      const to = trail[index];
      if (!from || !to) continue;
      graphics.beginPath();
      graphics.moveTo(from[0], from[1]);
      graphics.lineTo(to[0], to[1]);
      graphics.strokePath();
    }
  }

  private drawDashedLine(
    graphics: Phaser.GameObjects.Graphics,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    color: number,
    width: number,
    dash: number,
    gap: number,
  ): void {
    const length = Math.hypot(x2 - x1, y2 - y1);
    if (length <= 0) return;
    const ux = (x2 - x1) / length;
    const uy = (y2 - y1) / length;
    graphics.lineStyle(width, color, 1);
    let travelled = 0;
    while (travelled < length) {
      const end = Math.min(length, travelled + dash);
      graphics.beginPath();
      graphics.moveTo(x1 + ux * travelled, y1 + uy * travelled);
      graphics.lineTo(x1 + ux * end, y1 + uy * end);
      graphics.strokePath();
      travelled = end + gap;
    }
  }
}

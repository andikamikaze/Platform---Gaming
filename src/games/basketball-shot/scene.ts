/*
 * Phaser view for Basketball Shot. Rules, physics, the bot and campaign state
 * live in logic.ts/session.ts; this file draws the pixel-art aiming table and
 * turns pointer, keyboard and touch-pad input into shots.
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

const C = cartridge("basketball-shot");
const BACKGROUND = MIX.night;

/* Courtroom identity: brown parquet, chrome hoop, yellow aiming lines. */
const INK = VGA.black;
const PAPER = VGA.white;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const COURT = C.field;
const COURT_DEEP = C.fieldDeep;
const COURT_LINE = MIX.brownLight;
const PLAYER = C.accent;
const PLAYER_DEEP = MIX.deepOlive;
const RIVAL = C.rival;
const RIVAL_DEEP = MIX.deepNavy;
const GOOD = C.reward;
const WARN = C.accent;
const HOT = C.danger;
const BALL_BODY = MIX.brownLight;
const BALL_SHADE = MIX.brown;
const BALL_SEAM = MIX.deepMaroon;

const TEXT = {
  accent: hex(WARN),
  silver: hex(CHROME),
  white: hex(PAPER),
  muted: hex(MIX.inkMuted),
} as const;

/* 13x13 basketball stamped at 2x: 26px across, matching BALL_RADIUS. */
const BALL_SPRITE: readonly string[] = [
  "....kkkkk....",
  "..kkbbbbbkk..",
  ".kbwwbbbbbbk.",
  ".kbwbbbbbbbk.",
  "kbbbbbkbbbbbk",
  "kbbbbbkabbbbk",
  "kkkkkkkkkkkkk",
  "ksssssksssssk",
  "ksssssksssssk",
  ".ksssskssssk.",
  ".kssssssssssk",
  "..kkssssskk..",
  "....kkkkk....",
];
const BALL_INK: Record<string, number> = {
  k: BALL_SEAM,
  b: BALL_BODY,
  s: BALL_SHADE,
  w: PAPER,
  a: WARN,
};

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
  private powerText: Phaser.GameObjects.Text | null = null;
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

    // Large dithered surfaces are baked once and tiled, never redrawn.
    this.add
      .tileSprite(
        0,
        0,
        WORLD,
        FLOOR,
        patternTexture(this, "basketball-wall", MIX.night, COURT_DEEP, DITHER.check25, 4),
      )
      .setOrigin(0);
    this.add
      .tileSprite(
        0,
        FLOOR,
        WORLD,
        HEIGHT - FLOOR,
        patternTexture(this, "basketball-floor", COURT, COURT_LINE, DITHER.check25, 4),
      )
      .setOrigin(0);

    this.staticG = this.add.graphics();
    this.dynamicG = this.add.graphics();
    this.ballG = this.add.graphics();
    this.drawBallShape(this.ballG);

    this.flashText = this.add
      .text(0, 0, "", pixelTextStyle(24, TEXT.accent, { family: "display" }))
      .setOrigin(0.5)
      .setDepth(3);
    this.spotText = this.add
      .text(0, 0, "", pixelTextStyle(12, TEXT.white))
      .setOrigin(0.5, 0);
    this.angleText = this.add
      .text(0, 0, "", pixelTextStyle(14, TEXT.accent, { bold: true }))
      .setOrigin(0.5);
    this.powerText = this.add
      .text(0, 0, "", pixelTextStyle(12, TEXT.white, { bold: true }))
      .setOrigin(0, 0.5);
    this.threeTextL = this.add
      .text(0, 352, "3 PTS", pixelTextStyle(12, TEXT.silver))
      .setOrigin(1, 0);
    this.threeTextR = this.add
      .text(0, 352, "2 PTS", pixelTextStyle(12, TEXT.silver))
      .setOrigin(0, 0);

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

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    this.closeDialogs();
    this.anim = null;
    this.resultPending = null;
    this.session.newGame();
    this.resetLocal();
    this.updateHud();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.closeDialogs();
    this.anim = null;
    this.resultPending = null;
    this.session.cheatLoad(Math.max(1, Math.floor(index)));
    this.resetLocal();
    this.updateHud();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    return {
      level: session.levelIndex,
      hint: `Levels 1-${CAMPAIGN_LEVELS} campaign, 101+ endless. Jumps are practice runs.`,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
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
    stampSprite(graphics, BALL_SPRITE, BALL_INK, 0, 0, 2);
  }

  private drawStatic(): void {
    const g = this.staticG;
    if (!g) return;
    g.clear();
    const threeX = this.session.threeX;

    // Centre-court emblem stamped on the back wall.
    pixelEllipseOutline(g, Math.round(WORLD / 2), 250, 150, 110, COURT_DEEP, 4);
    pixelEllipseOutline(g, Math.round(WORLD / 2), 250, 118, 86, COURT, 2);
    pixelEllipse(g, Math.round(WORLD / 2), 250, 8, 8, COURT);

    // Floor edge: chrome rail over a hard shadow, then parquet seams.
    pixelRect(g, 0, FLOOR - 3, WORLD, 3, CHROME);
    pixelRect(g, 0, FLOOR, WORLD, 2, MIX.inkMuted);
    for (let x = 0; x < WORLD; x += 80) {
      pixelRect(g, x, FLOOR + 8, 2, HEIGHT - FLOOR - 8, COURT_DEEP);
    }
    pixelRect(g, 0, FLOOR + 24, WORLD, 1, COURT_DEEP);
    pixelRect(g, 0, HEIGHT - 6, WORLD, 6, COURT_DEEP);

    // Three-point line: a dashed chrome column, 3 on the far side, 2 near.
    this.dashedLine(g, threeX, 336, threeX, FLOOR - 6, CHROME, 2, 6, 8);
    this.threeTextL?.setPosition(threeX - 14, 352);
    this.threeTextR?.setPosition(threeX + 14, 352);

    // Painted key along the floor from the free-throw line to the hoop base.
    pixelRect(g, 1240, FLOOR - 8, BOARD_X - 1240, 8, COURT_DEEP);
    for (let x = 1244; x < BOARD_X; x += 16) {
      pixelRect(g, x, FLOOR - 8, 8, 2, CHROME);
    }

    // Chrome pole on a stepped base.
    bevelRect(g, BOARD_X + 12, 140, 12, FLOOR - 140, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    bevelRect(g, BOARD_X + 2, FLOOR - 14, 32, 14, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });

    // Backboard: a chrome panel carrying the stamped target square.
    bevelRect(g, BOARD_X, BOARD_TOP, 10, BOARD_BOT - BOARD_TOP, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    pixelRect(g, BOARD_X + 2, BOARD_TOP + 2, 6, BOARD_BOT - BOARD_TOP - 4, MIX.silverLight);
    this.drawTargetSquare(g);

    // Rim: support arm, stamped ring, red tube with a white glint.
    pixelLine(g, RIM_X + RIM_W, RIM_Y + 6, BOARD_X, RIM_Y + 14, HOT, 4);
    pixelEllipseOutline(
      g,
      Math.round(RIM_X + RIM_W / 2),
      RIM_Y + 2,
      Math.round(RIM_W / 2) + 4,
      10,
      WARN,
      2,
    );
    pixelEllipseOutline(
      g,
      Math.round(RIM_X + RIM_W / 2),
      RIM_Y + 2,
      Math.round(RIM_W / 2),
      7,
      HOT,
      2,
    );
    pixelLine(g, RIM_X, RIM_Y, RIM_X + RIM_W, RIM_Y, HOT, 5);
    pixelLine(g, RIM_X + 3, RIM_Y - 3, RIM_X + RIM_W - 3, RIM_Y - 3, PAPER, 1);

    this.drawNet(g);
  }

  private drawTargetSquare(g: Phaser.GameObjects.Graphics): void {
    const x = BOARD_X - 2;
    const y = 246;
    const w = 6;
    const h = 56;
    pixelRect(g, x, y, w, 2, WARN);
    pixelRect(g, x, y + h - 2, w, 2, WARN);
    pixelRect(g, x, y, 2, h, WARN);
    pixelRect(g, x + w - 2, y, 2, h, WARN);
  }

  private drawNet(g: Phaser.GameObjects.Graphics): void {
    const top = RIM_Y + 5;
    const bottom = RIM_Y + 52;
    const left = RIM_X + 6;
    const right = RIM_X + RIM_W - 6;
    const centre = RIM_X + RIM_W / 2;
    const strands = 5;
    for (let i = 0; i < strands; i += 1) {
      const t = i / (strands - 1);
      const x0 = Math.round(left + (right - left) * t);
      const x1 = Math.round(centre + (x0 - centre) * 0.45);
      pixelLine(g, x0, top, x1, bottom, CHROME, 1);
    }
    for (const [y, shrink] of [
      [RIM_Y + 24, 0.78],
      [RIM_Y + 40, 0.55],
    ] as const) {
      const half = ((right - left) / 2) * shrink;
      pixelLine(g, Math.round(centre - half), y, Math.round(centre + half), y, MIX.inkMuted, 1);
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
      this.drawPlayer(
        graphics,
        spot.x,
        shooter === 0 ? PLAYER : RIVAL,
        shooter === 0 ? PLAYER_DEEP : RIVAL_DEEP,
      );

      fillPolygon(
        graphics,
        [
          [spot.x - 7, FLOOR],
          [spot.x + 7, FLOOR],
          [spot.x, FLOOR - 11],
        ],
        WARN,
      );
      pixelRect(graphics, spot.x - 9, FLOOR - 2, 18, 2, COURT_DEEP);
      this.spotText?.setText(`${spot.label} - ${spot.pts} pts`.toUpperCase());
      this.spotText?.setPosition(spot.x, FLOOR + 27);
      this.spotText?.setVisible(true);

      this.drawPowerMeter(graphics, spot.x, this.power);
      this.drawAim(graphics, spot.x);
    } else {
      this.spotText?.setVisible(false);
      this.angleText?.setVisible(false);
      this.powerText?.setVisible(false);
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
      this.flashText.setVisible(this.flashT > 0);
    }

    this.drawPreview(graphics, spot);
  }

  /** Stamped pixel athlete: dither jersey, pixel limbs, aiming arms. */
  private drawPlayer(
    graphics: Phaser.GameObjects.Graphics,
    x: number,
    color: number,
    deep: number,
  ): void {
    const px = Math.round(x);

    pixelEllipse(graphics, px, FLOOR - 2, 18, 3, COURT_DEEP);

    pixelLine(graphics, px - 2, 412, px - 10, FLOOR - 4, color, 5);
    pixelLine(graphics, px + 2, 412, px + 10, FLOOR - 4, color, 5);
    pixelRect(graphics, px - 13, FLOOR - 6, 11, 5, INK);
    pixelRect(graphics, px + 3, FLOOR - 6, 11, 5, INK);

    pixelRect(graphics, px - 6, 374, 12, 40, color);
    ditherFill(graphics, px - 6, 374, 12, 40, color, deep, DITHER.check25, 2);
    pixelRect(graphics, px - 6, 374, 12, 3, PAPER);
    pixelRect(graphics, px - 6, 390, 12, 2, deep);

    pixelLine(graphics, px, 380, px - 14, 352, color, 5);
    pixelLine(graphics, px, 380, px + 14, 348, color, 5);

    pixelEllipse(graphics, px, 362, 9, 9, color);
    pixelEllipseOutline(graphics, px, 362, 9, 9, INK, 1);
    pixelRect(graphics, px - 3, 368, 6, 7, color);
  }

  /** Segmented power meter: discrete VGA blocks, never a gradient. */
  private drawPowerMeter(
    graphics: Phaser.GameObjects.Graphics,
    x: number,
    power: number,
  ): void {
    const segments = 16;
    const segW = 5;
    const gap = 1;
    const totalW = segments * segW + (segments - 1) * gap;
    const left = Math.round(x - totalW / 2);
    const top = 306;

    wellRect(graphics, left - 4, top - 4, totalW + 8, 18, MIX.night, {
      thickness: 1,
      light: CHROME,
      dark: INK,
    });

    const lit = Math.round(clamp(power, 0, 1) * segments);
    for (let i = 0; i < segments; i += 1) {
      const sx = left + i * (segW + gap);
      if (i < lit) {
        const color = i < 8 ? GOOD : i < 12 ? WARN : HOT;
        pixelRect(graphics, sx, top, segW, 10, color);
        pixelRect(graphics, sx, top, segW, 2, PAPER);
      } else {
        pixelRect(graphics, sx, top, segW, 10, MIX.deepGray);
        pixelRect(graphics, sx, top + 8, segW, 2, INK);
      }
    }

    if (this.markerPower !== null && this.markerSpotX === x) {
      const mx = Math.round(left + this.markerPower * totalW);
      pixelRect(graphics, mx, top - 5, 2, 20, PAPER);
    }

    this.powerText?.setText(`${Math.round(clamp(power, 0, 1) * 100)}%`);
    this.powerText?.setPosition(left + totalW + 8, top + 5);
    this.powerText?.setVisible(true);
  }

  /** Labelled pixel arrow: degrees text, ticked shaft, polygon head. */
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
    const color = mine && this.angleLocked ? GOOD : WARN;
    const radians = (aim.angle * Math.PI) / 180;
    const dx = Math.cos(radians);
    const dy = -Math.sin(radians);
    const px = -dy;
    const py = dx;
    const startX = x + dx * 18;
    const startY = HAND_Y + dy * 18;
    const endX = x + dx * (18 + length);
    const endY = HAND_Y + dy * (18 + length);

    pixelLine(graphics, startX, startY, endX, endY, color, 3);
    for (const t of [0.34, 0.67]) {
      const tx = startX + (endX - startX) * t;
      const ty = startY + (endY - startY) * t;
      pixelLine(graphics, tx - px * 4, ty - py * 4, tx + px * 4, ty + py * 4, color, 1);
    }
    fillPolygon(
      graphics,
      [
        [endX + dx * 14, endY + dy * 14],
        [endX + px * 6, endY + py * 6],
        [endX - px * 6, endY - py * 6],
      ],
      color,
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
    for (let index = 0; index < this.previewPoints.length; index += 1) {
      const point = this.previewPoints[index];
      if (!point) continue;
      const size = index % 2 === 0 ? 3 : 2;
      pixelRect(
        graphics,
        Math.round(point[0] - size / 2),
        Math.round(point[1] - size / 2),
        size,
        size,
        GOOD,
      );
    }
  }

  /** Flight trail as a discrete dither fade instead of an alpha line. */
  private drawTrail(
    graphics: Phaser.GameObjects.Graphics,
    trail: ReadonlyArray<[number, number]>,
  ): void {
    for (let index = 0; index < trail.length; index += 1) {
      const point = trail[index];
      if (!point) continue;
      if (index % 4 === 0) {
        pixelRect(graphics, Math.round(point[0]), Math.round(point[1]), 3, 3, WARN);
      } else if (index % 4 === 2) {
        pixelRect(graphics, Math.round(point[0]), Math.round(point[1]), 2, 2, COURT_LINE);
      }
    }
  }

  private dashedLine(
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
    let travelled = 0;
    while (travelled < length) {
      const end = Math.min(length, travelled + dash);
      pixelLine(
        graphics,
        x1 + ux * travelled,
        y1 + uy * travelled,
        x1 + ux * end,
        y1 + uy * end,
        color,
        width,
      );
      travelled = end + gap;
    }
  }
}

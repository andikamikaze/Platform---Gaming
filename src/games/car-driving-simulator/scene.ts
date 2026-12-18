/*
 * Phaser view for Car Driving Simulator. All rules, traffic and scoring live
 * in logic.ts/session.ts; this file draws the road, traffic, car and dashboard
 * with the shared pixel kit and turns keyboard, pointer and touch-pad input
 * into steering.
 */
import Phaser from "phaser";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  ditherFill,
  ditherPolygon,
  hardShadow,
  hex,
  integerScale,
  pixelEllipse,
  pixelRect,
  pixelTextStyle,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import {
  CAR_H,
  CAR_W,
  CAR_Y,
  MOD_LABELS,
  VIEW_H,
  VIEW_W,
  type DriveInput,
  type Obstacle,
  clamp,
  hasMod,
  roadBounds,
} from "./logic";
import { CAMPAIGN_LEVELS, levelLabel } from "./levels";
import { CarDrivingSession, type RunResult } from "./session";

const C = cartridge("car-driving-simulator");

/* ------------------------------- VGA roles ------------------------------- */

const ROAD_X = 40;
const ROAD_W = VIEW_W - ROAD_X * 2;
const LANE_A = 333;
const LANE_B = 626;

const DASH_Y = 510;
const DASH_H = VIEW_H - DASH_Y;
const DASH_CELL_W = 308;

const DASH_LEN = 22;
const DASH_GAP = 18;
const DASH_PERIOD = DASH_LEN + DASH_GAP;
const DASH_W = 4;

const HUD_INTERVAL_MS = 100;
const RESULT_DELAY_MS = 420;

/* -------------------------------- bitmaps -------------------------------- */

/** 20x30 top-down car, stamped at 2x to match the 40x60 playfield hitbox. */
const CAR_ROWS = [
  "......KKKKKKKK......",
  ".....KRRRRRRRRK.....",
  "....KRRRRRRRRRRK....",
  "....KRWWWWWWWWRK....",
  "....KRRRRRRRRRRK....",
  "....KRYYRRRRYYRK....",
  "....KRYYRRRRYYRK....",
  "....KRRRRRRRRRRK....",
  "....KRrrrrrrrrRK....",
  "....KGGGGGGGGGGK....",
  "....KGggggggggGK....",
  "....KGggggggggGK....",
  "....KGGGGGGGGGGK....",
  "....KRRRRRRRRRRK....",
  "...KRRRRRRRRRRRRK...",
  "...KRRWWWWWWWWRRK...",
  "...KRRWWWWWWWWRRK...",
  "...KRRRRRRRRRRRRK...",
  "...KRRRRRRRRRRRRK...",
  "...KRrrrrrrrrrrRK...",
  "....KGGGGGGGGGGK....",
  "....KGggggggggGK....",
  "....KGGGGGGGGGGK....",
  "....KRRRRRRRRRRK....",
  "....KRRRRRRRRRRK....",
  "....KROORRRROORK....",
  "....KRRRRRRRRRRK....",
  "....KSSSSSSSSSSK....",
  ".....KSSSSSSSSK.....",
  "......KKKKKKKK......",
] as const;

const PLAYER_PALETTE: Record<string, number> = {
  K: VGA.black,
  R: VGA.red,
  r: VGA.maroon,
  W: VGA.white,
  G: VGA.cyan,
  g: VGA.teal,
  Y: VGA.yellow,
  S: VGA.silver,
  O: VGA.olive,
};

const TRAFFIC_PALETTE: Record<string, number> = {
  K: VGA.black,
  R: VGA.blue,
  r: VGA.navy,
  W: VGA.white,
  G: VGA.cyan,
  g: VGA.teal,
  Y: VGA.yellow,
  S: VGA.silver,
  O: VGA.red,
};

/** Oncoming traffic is the same grid flipped so its nose points down-screen. */
const ONCOMING_ROWS: readonly string[] = [...CAR_ROWS].reverse();

interface WorldMetrics {
  originX: number;
  originY: number;
  scale: number;
}

export interface CarDrivingSceneHooks {
  onHelp: () => void;
}

export class CarDrivingScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: CarDrivingSceneHooks;
  private readonly session: CarDrivingSession;

  private world: Phaser.GameObjects.Container | null = null;
  private roadG: Phaser.GameObjects.Graphics | null = null;
  private laneG: Phaser.GameObjects.Graphics | null = null;
  private trafficG: Phaser.GameObjects.Graphics | null = null;
  private carG: Phaser.GameObjects.Graphics | null = null;
  private dashG: Phaser.GameObjects.Graphics | null = null;
  private overlayG: Phaser.GameObjects.Graphics | null = null;
  private overlayDim: Phaser.GameObjects.Rectangle | null = null;
  private overlayTitle: Phaser.GameObjects.Text | null = null;
  private overlayHeadline: Phaser.GameObjects.Text | null = null;
  private overlayBody: Phaser.GameObjects.Text | null = null;
  private dashSpeed: Phaser.GameObjects.Text | null = null;
  private dashGear: Phaser.GameObjects.Text | null = null;
  private dashTime: Phaser.GameObjects.Text | null = null;

  private metrics: WorldMetrics = { originX: 0, originY: 0, scale: 1 };
  private readonly keys = { left: false, right: false };
  private pointerDown = false;
  private pointerDir = 0;
  private steerLeft = false;
  private steerRight = false;
  private padVisible = false;
  private hudAccumulator = 0;
  private roadKey = "";
  private overlayKey = "";
  private scrollY = 0;

  private resultPending: RunResult | null = null;
  private resultScheduled = false;
  private resultTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, hooks: CarDrivingSceneHooks) {
    super("car-driving-simulator");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new CarDrivingSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.handleResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(VGA.black);
    this.roadKey = "";
    this.overlayKey = "";
    this.scrollY = 0;
    this.world = this.add.container(0, 0);

    this.roadG = this.add.graphics();
    this.laneG = this.add.graphics();
    this.trafficG = this.add.graphics();
    this.carG = this.add.graphics();
    this.dashG = this.add.graphics();
    this.overlayG = this.add.graphics();

    this.overlayDim = this.add
      .rectangle(VIEW_W / 2, VIEW_H / 2, VIEW_W, VIEW_H, VGA.black, 0.6)
      .setVisible(false);
    this.overlayTitle = this.add
      .text(0, 0, "", pixelTextStyle(14, hex(VGA.white), { bold: true }))
      .setOrigin(0)
      .setVisible(false);
    this.overlayHeadline = this.add
      .text(0, 0, "", pixelTextStyle(32, hex(VGA.navy), { family: "display", bold: true }))
      .setOrigin(0)
      .setVisible(false);
    this.overlayBody = this.add
      .text(0, 0, "", { ...pixelTextStyle(14, hex(VGA.black)), lineSpacing: 6 })
      .setOrigin(0)
      .setVisible(false);

    this.dashSpeed = this.add
      .text(0, 0, "", pixelTextStyle(14, hex(VGA.white), { bold: true }))
      .setOrigin(0, 0.5);
    this.dashGear = this.add
      .text(0, 0, "", pixelTextStyle(14, hex(VGA.yellow), { bold: true }))
      .setOrigin(0.5);
    this.dashTime = this.add
      .text(0, 0, "", pixelTextStyle(14, hex(VGA.white), { bold: true }))
      .setOrigin(0, 0.5);

    this.world.add([
      this.roadG,
      this.laneG,
      this.trafficG,
      this.carG,
      this.dashG,
      this.dashSpeed,
      this.dashGear,
      this.dashTime,
      this.overlayDim,
      this.overlayG,
      this.overlayTitle,
      this.overlayHeadline,
      this.overlayBody,
    ]);

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);

    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.updateHud();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.off("pointerdown", this.handlePointerDown, this);
      this.input.off("pointermove", this.handlePointerMove, this);
      this.input.off("pointerup", this.handlePointerUp, this);
      this.input.off("pointerupoutside", this.handlePointerUp, this);
      this.input.keyboard?.off("keydown", this.handleKeyDown, this);
      this.input.keyboard?.off("keyup", this.handleKeyUp, this);
      this.cancelResult();
    });
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(0.1, delta / 1000);
    this.pollPad();
    const steering = this.steeringInput();
    this.steerLeft = steering.left;
    this.steerRight = steering.right;
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    if (!frozen) this.session.advance(dt, steering);
    this.render(dt);
    this.hudAccumulator += delta;
    if (this.hudAccumulator >= HUD_INTERVAL_MS) {
      this.hudAccumulator = 0;
      this.updateHud();
    }
  }

  /* -------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.closeDialogs();
    this.cancelResult();
    this.session.restart();
  }

  /** Pause menu: wipe progress and start the campaign over. */
  newGame(): void {
    this.closeDialogs();
    this.cancelResult();
    this.session.newGame();
  }

  nextLevel(): void {
    this.closeDialogs();
    this.cancelResult();
    this.session.next();
  }

  goLevel(delta: number): void {
    const target = this.session.levelIndex + delta;
    if (!this.session.canNavigate(target)) return;
    this.closeDialogs();
    this.cancelResult();
    this.session.goTo(target);
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.closeDialogs();
    this.cancelResult();
    this.session.cheatJump(Math.max(1, Math.floor(index)));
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

  togglePad(): void {
    this.padVisible = !this.padVisible;
    this.shell.setPadsVisible(this.padVisible);
    this.layout();
  }

  /* ---------------------------------- input ---------------------------------- */

  private bindInput(): void {
    this.input.on("pointerdown", this.handlePointerDown, this);
    this.input.on("pointermove", this.handlePointerMove, this);
    this.input.on("pointerup", this.handlePointerUp, this);
    this.input.on("pointerupoutside", this.handlePointerUp, this);
    this.input.mouse?.disableContextMenu();
    this.input.keyboard?.on("keydown", this.handleKeyDown, this);
    this.input.keyboard?.on("keyup", this.handleKeyUp, this);
  }

  private localX(pointer: Phaser.Input.Pointer): number {
    return (pointer.x - this.metrics.originX) / this.metrics.scale;
  }

  private localY(pointer: Phaser.Input.Pointer): number {
    return (pointer.y - this.metrics.originY) / this.metrics.scale;
  }

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (pointer.rightButtonDown()) return;
    const x = this.localX(pointer);
    const y = this.localY(pointer);
    if (x < 0 || x > VIEW_W || y < 0 || y > VIEW_H) return;
    this.pointerDown = true;
    this.pointerDir = x < VIEW_W / 2 ? -1 : 1;
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    if (!this.pointerDown) return;
    const x = this.localX(pointer);
    this.pointerDir = x < VIEW_W / 2 ? -1 : 1;
  }

  private handlePointerUp(): void {
    this.pointerDown = false;
    this.pointerDir = 0;
  }

  private handleKeyDown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement) {
      if (target.closest("input, textarea, select, [contenteditable]")) return;
      if (target.closest("button") && (event.code === "Space" || event.code === "Enter")) return;
    }
    if (event.code === "ArrowLeft" || event.code === "KeyA") {
      this.keys.left = true;
      event.preventDefault();
      return;
    }
    if (event.code === "ArrowRight" || event.code === "KeyD") {
      this.keys.right = true;
      event.preventDefault();
      return;
    }
    if (event.repeat) return;
    switch (event.code) {
      case "Space":
      case "Enter":
        event.preventDefault();
        this.actStart();
        break;
      case "KeyH":
        event.preventDefault();
        this.toggleHelp();
        break;
      case "KeyR":
        event.preventDefault();
        this.restartLevel();
        break;
      case "BracketLeft":
        event.preventDefault();
        this.goLevel(-1);
        break;
      case "BracketRight":
        event.preventDefault();
        this.goLevel(1);
        break;
      case "KeyB":
        event.preventDefault();
        this.togglePad();
        break;
      default:
        break;
    }
  }

  private handleKeyUp(event: KeyboardEvent): void {
    if (event.code === "ArrowLeft" || event.code === "KeyA") this.keys.left = false;
    if (event.code === "ArrowRight" || event.code === "KeyD") this.keys.right = false;
  }

  private pollPad(): void {
    if (this.shell.consumePress(0, "start")) this.actStart();
  }

  private actStart(): void {
    if (this.shell.isPaused()) return;
    if (this.shell.isDialogOpen()) {
      if (!this.shell.isDialogOpen("result")) return;
      this.shell.hideDialog("result");
    }
    if (this.session.phase === "won") {
      this.nextLevel();
      return;
    }
    if (this.session.phase === "lost") {
      this.restartLevel();
      return;
    }
    if (this.session.phase === "ready") this.session.start();
  }

  private toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    if (this.shell.isDialogOpen("result")) return;
    this.hooks.onHelp();
  }

  private steeringInput(): DriveInput {
    return {
      left:
        this.keys.left ||
        this.shell.isControlDown(0, "left") ||
        (this.pointerDown && this.pointerDir < 0),
      right:
        this.keys.right ||
        this.shell.isControlDown(0, "right") ||
        (this.pointerDown && this.pointerDir > 0),
    };
  }

  private closeDialogs(): void {
    this.shell.hideDialog("help");
    this.shell.hideDialog("result");
  }

  /* --------------------------------- layout ---------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const marginX = 12;
    const topReserve = 10;
    const padReserve = this.padVisible ? Math.min(120, height * 0.2) : 0;
    const availableW = Math.max(120, width - marginX * 2);
    const availableH = Math.max(160, height - topReserve - padReserve);
    const raw = Math.min(availableW / VIEW_W, availableH / VIEW_H);
    // Whole-pixel steps above 1x keep the VGA art crisp; small screens pass through.
    const scale = clamp(raw >= 1 ? integerScale(raw) : raw, 0.15, 2.4);
    this.metrics = {
      originX: (width - VIEW_W * scale) / 2,
      originY: topReserve + Math.max(0, (availableH - VIEW_H * scale) / 2),
      scale,
    };
    this.world?.setPosition(this.metrics.originX, this.metrics.originY);
    this.world?.setScale(scale);
  }

  /* -------------------------------- rendering -------------------------------- */

  private render(dt: number): void {
    const state = this.session.state;
    if (this.session.phase === "running" && state) {
      this.scrollY = (this.scrollY + state.speed * dt) % DASH_PERIOD;
    }
    this.drawRoad();
    this.drawLanes();
    this.drawTraffic();
    this.drawCar();
    this.drawDashboard();
    this.drawOverlay();
  }

  private drawRoad(): void {
    const g = this.roadG;
    if (!g) return;
    const level = this.session.level;
    const night = hasMod(level, "night");
    const key = `${level.id}:${night ? "night" : "day"}`;
    if (key === this.roadKey) return;
    this.roadKey = key;
    g.clear();

    const shoulder = night ? VGA.black : MIX.deepGray;
    const shoulderDither = night ? MIX.night : MIX.inkMuted;
    const road = night ? MIX.deepGray : MIX.inkMuted;
    const band = night ? VGA.black : VGA.gray;

    pixelRect(g, 0, 0, VIEW_W, VIEW_H, shoulder);
    ditherFill(g, 0, 0, 16, VIEW_H, shoulder, shoulderDither, DITHER.check25, 4);
    ditherFill(g, VIEW_W - 16, 0, 16, VIEW_H, shoulder, shoulderDither, DITHER.check25, 4);

    pixelRect(g, ROAD_X, 0, ROAD_W, VIEW_H, road);
    for (let y = 0; y < VIEW_H; y += 72) {
      ditherFill(g, ROAD_X, y, ROAD_W, 12, road, band, DITHER.check25, 4);
    }
    ditherFill(g, ROAD_X, 0, 8, VIEW_H, road, band, DITHER.check50, 4);
    ditherFill(g, ROAD_X + ROAD_W - 8, 0, 8, VIEW_H, road, band, DITHER.check50, 4);

    this.drawCurbs(g, night);
    this.drawRoadside(g, night);
  }

  private drawCurbs(g: Phaser.GameObjects.Graphics, night: boolean): void {
    const light = night ? VGA.silver : VGA.white;
    const dark = night ? VGA.maroon : VGA.red;
    for (let y = 0, step = 0; y < VIEW_H; y += 16, step += 1) {
      const color = step % 2 === 0 ? light : dark;
      pixelRect(g, ROAD_X - 8, y, 8, 16, color);
      pixelRect(g, ROAD_X + ROAD_W, y, 8, 16, color);
    }
    pixelRect(g, ROAD_X, 0, 2, VIEW_H, night ? VGA.gray : VGA.white);
    pixelRect(g, ROAD_X + ROAD_W - 2, 0, 2, VIEW_H, night ? VGA.gray : VGA.white);
  }

  private drawRoadside(g: Phaser.GameObjects.Graphics, night: boolean): void {
    const rail = night ? MIX.inkMuted : VGA.gray;
    const railLight = night ? VGA.gray : VGA.silver;
    for (let y = 0; y < VIEW_H; y += 48) {
      for (const left of [true, false]) {
        const x = left ? 8 : VIEW_W - 10;
        const postX = left ? 4 : VIEW_W - 14;
        pixelRect(g, x, y, 2, 48, rail);
        pixelRect(g, x, y, 1, 48, railLight);
        pixelRect(g, postX, y + 20, 10, 6, railLight);
        pixelRect(g, postX, y + 26, 10, 2, VGA.black);
      }
    }
    for (let y = 56; y < VIEW_H; y += 160) {
      this.drawLamp(g, 12, y, 1, night);
      this.drawLamp(g, VIEW_W - 12, y + 80, -1, night);
    }
  }

  /** A stepped lamp base plus, at night, a dithered light cone over the road. */
  private drawLamp(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    dir: -1 | 1,
    night: boolean,
  ): void {
    bevelRect(g, x - 6, y - 6, 12, 12, {
      fill: VGA.gray,
      light: VGA.silver,
      dark: VGA.black,
      thickness: 2,
    });
    pixelRect(g, x - 2, y - 2, 4, 4, VGA.yellow);
    if (!night) return;
    const tip = x + dir * 6;
    ditherPolygon(
      g,
      [
        [tip, y - 2],
        [tip + dir * 54, y - 30],
        [tip + dir * 54, y + 30],
        [tip, y + 2],
      ],
      VGA.yellow,
      { rowStep: 6, period: 10, duty: 3 },
    );
  }

  private drawLanes(): void {
    const g = this.laneG;
    if (!g) return;
    g.clear();
    const night = hasMod(this.session.level, "night");
    const phase = Math.round(this.scrollY) % DASH_PERIOD;
    const color = night ? VGA.gray : VGA.white;

    for (const x of [LANE_A, LANE_B]) {
      for (let y = -DASH_PERIOD; y < VIEW_H + DASH_PERIOD; y += DASH_PERIOD) {
        const top = y + phase;
        pixelRect(g, x - DASH_W / 2, top, DASH_W, DASH_LEN, color);
        pixelRect(g, x - 1, top + 2, 2, 2, night ? VGA.yellow : VGA.silver);
      }
    }

    const road = roadBounds(this.session.level);
    if (road.min > 60) {
      const warnPhase = Math.round(this.scrollY * 1.5) % 28;
      for (const x of [road.min - 20, road.max + 20]) {
        for (let y = -28; y < VIEW_H + 28; y += 28) {
          pixelRect(g, x - 2, y + warnPhase, 4, 14, VGA.yellow);
        }
      }
    }
  }

  private drawTraffic(): void {
    const g = this.trafficG;
    if (!g) return;
    g.clear();
    const state = this.session.state;
    if (!state) return;
    for (const obstacle of state.obstacles) {
      if (obstacle.y > VIEW_H || obstacle.y + obstacle.h < 0) continue;
      if (obstacle.h > 70) this.drawTruck(g, obstacle);
      else this.drawTrafficCar(g, obstacle);
    }
  }

  private drawTrafficCar(g: Phaser.GameObjects.Graphics, obstacle: Obstacle): void {
    const cx = Math.round(obstacle.x + obstacle.w / 2);
    const cy = Math.round(obstacle.y + obstacle.h / 2);
    pixelEllipse(g, cx + 3, Math.round(obstacle.y + obstacle.h - 3), Math.round(obstacle.w / 2) + 2, 4, VGA.black);
    stampSprite(g, ONCOMING_ROWS, TRAFFIC_PALETTE, cx, cy, 2);
  }

  private drawTruck(g: Phaser.GameObjects.Graphics, obstacle: Obstacle): void {
    const x = Math.round(obstacle.x);
    const y = Math.round(obstacle.y);
    const w = Math.round(obstacle.w);
    const h = Math.round(obstacle.h);

    pixelEllipse(g, x + Math.round(w / 2) + 3, y + h - 4, Math.round(w / 2) + 2, 5, VGA.black);

    bevelRect(g, x + 2, y + 2, w - 4, h - 26, {
      fill: VGA.blue,
      light: VGA.white,
      dark: VGA.navy,
      thickness: 2,
    });
    pixelRect(g, x + 6, y + 8, w - 12, 2, VGA.cyan);
    pixelRect(g, x + 6, y + h - 32, w - 12, 2, VGA.navy);

    bevelRect(g, x, y + h - 24, w, 22, {
      fill: VGA.blue,
      light: VGA.white,
      dark: VGA.navy,
      thickness: 2,
    });
    pixelRect(g, x + 6, y + h - 20, w - 12, 8, VGA.cyan);
    pixelRect(g, x + 8, y + h - 18, w - 16, 3, VGA.teal);
    pixelRect(g, x + 4, y + h - 5, 8, 3, VGA.yellow);
    pixelRect(g, x + w - 12, y + h - 5, 8, 3, VGA.yellow);

    pixelRect(g, x + 1, y + 12, 3, 12, VGA.black);
    pixelRect(g, x + w - 4, y + 12, 3, 12, VGA.black);
    pixelRect(g, x + 1, y + h - 34, 3, 10, VGA.black);
    pixelRect(g, x + w - 4, y + h - 34, 3, 10, VGA.black);
  }

  private drawCar(): void {
    const g = this.carG;
    if (!g) return;
    g.clear();
    const x = Math.round(this.session.state?.carX ?? VIEW_W / 2);
    const cy = CAR_Y + CAR_H / 2;

    pixelEllipse(g, x + 3, CAR_Y + CAR_H - 2, Math.round(CAR_W / 2) + 2, 5, VGA.black);
    stampSprite(g, CAR_ROWS, PLAYER_PALETTE, x, cy, 2);

    if (this.session.phase !== "running") return;
    // Stepped steering chevrons: touch and keyboard feedback beside the car.
    if (this.steerLeft) {
      pixelRect(g, x - 34, cy - 2, 4, 4, C.accent);
      pixelRect(g, x - 30, cy - 4, 4, 8, C.accent);
      pixelRect(g, x - 26, cy - 6, 4, 12, C.accent);
    }
    if (this.steerRight) {
      pixelRect(g, x + 30, cy - 2, 4, 4, C.accent);
      pixelRect(g, x + 26, cy - 4, 4, 8, C.accent);
      pixelRect(g, x + 22, cy - 6, 4, 12, C.accent);
    }
  }

  private drawDashboard(): void {
    const g = this.dashG;
    if (!g) return;
    g.clear();

    bevelRect(g, 0, DASH_Y, VIEW_W, DASH_H, {
      fill: VGA.silver,
      light: VGA.white,
      dark: MIX.inkMuted,
      thickness: 2,
    });
    for (let cell = 0; cell < 3; cell += 1) {
      wellRect(g, 6 + cell * 320, DASH_Y + 4, DASH_CELL_W, DASH_H - 8, VGA.black, {
        light: VGA.silver,
        dark: MIX.inkMuted,
        thickness: 2,
      });
    }
    pixelRect(g, 320, DASH_Y + 4, 2, DASH_H - 8, MIX.inkMuted);
    pixelRect(g, 640, DASH_Y + 4, 2, DASH_H - 8, MIX.inkMuted);

    const state = this.session.state;
    const speedCells = Math.min(10, Math.max(0, Math.round((state?.speed ?? 0) / 80)));
    this.drawSegmentBar(g, 200, DASH_Y + 11, 10, speedCells, VGA.cyan);
    const pct = state
      ? clamp(state.timeLeftMs / (this.session.level.timeLimitSec * 1000), 0, 1)
      : 1;
    const timeColor = pct < 0.25 ? VGA.red : pct < 0.5 ? VGA.yellow : VGA.lime;
    this.drawSegmentBar(g, 840, DASH_Y + 11, 10, Math.ceil(pct * 10), timeColor);
  }

  private drawSegmentBar(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    count: number,
    filled: number,
    color: number,
  ): void {
    const lit = Math.max(0, Math.min(count, filled));
    for (let i = 0; i < count; i += 1) {
      pixelRect(g, x + i * 10, y, 8, 8, i < lit ? color : MIX.deepGray);
    }
  }

  private drawOverlay(): void {
    const g = this.overlayG;
    const dim = this.overlayDim;
    const title = this.overlayTitle;
    const headline = this.overlayHeadline;
    const body = this.overlayBody;
    if (!g || !dim || !title || !headline || !body) return;

    if (this.session.phase !== "ready") {
      dim.setVisible(false);
      g.setVisible(false);
      title.setVisible(false);
      headline.setVisible(false);
      body.setVisible(false);
      this.overlayKey = "";
      return;
    }

    const level = this.session.level;
    const mods = level.mods.map((mod) => MOD_LABELS[mod]).join(" + ");
    const lines = [
      `${levelLabel(this.session.levelIndex)} - Target ${level.targetScore} - ${level.timeLimitSec}s`,
    ];
    if (mods) lines.push(mods);
    lines.push("Press Start to drive");

    const key = `${level.id}:${lines.join("|")}`;
    if (key !== this.overlayKey) {
      this.overlayKey = key;
      title.setText("CAR DRIVING SIMULATOR");
      headline.setText(level.name);
      body.setText(lines.join("\n"));
    }

    const pad = 14;
    const contentW = Math.max(320, title.width + 24, headline.width, body.width);
    const w = Math.min(VIEW_W - 64, Math.ceil(contentW) + pad * 2 + 12);
    const headH = Math.ceil(headline.height);
    const bodyH = Math.ceil(body.height);
    const h = 24 + 12 + headH + 8 + bodyH + 14;
    const x = Math.round((VIEW_W - w) / 2);
    const y = Math.round((DASH_Y - h) / 2);

    dim.setVisible(true);
    g.setVisible(true).clear();
    hardShadow(g, x, y, w, h, 3, VGA.black);
    bevelRect(g, x, y, w, h, {
      fill: VGA.silver,
      light: VGA.white,
      dark: MIX.inkMuted,
      thickness: 2,
    });
    pixelRect(g, x + 5, y + 5, w - 10, 22, VGA.navy);
    pixelRect(g, x + 5, y + 5, w - 10, 1, VGA.blue);
    wellRect(g, x + 6, y + 31, w - 12, h - 37, VGA.white);

    title.setPosition(x + 11, y + 8).setVisible(true);
    headline.setPosition(x + 14, y + 38).setVisible(true);
    body.setPosition(x + 14, y + 38 + headH + 8).setVisible(true);
  }

  /* ---------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const session = this.session;
    const state = session.state;
    this.shell.setChip("level", levelLabel(session.levelIndex));
    this.shell.setChip("road", session.level.name);
    this.shell.setChip("score", String(state?.score ?? 0));
    this.shell.setChip("target", String(session.level.targetScore));
    this.shell.setChip(
      "time",
      String(state ? Math.max(0, Math.ceil(state.timeLeftMs / 1000)) : session.level.timeLimitSec),
    );
    this.shell.setChip("best", String(session.bestScore));
    this.shell.setChip("status", this.statusText());

    const running = session.phase === "running" && state !== null;
    const seconds = state
      ? Math.max(0, Math.ceil(state.timeLeftMs / 1000))
      : session.level.timeLimitSec;
    const pct = state
      ? clamp(state.timeLeftMs / (session.level.timeLimitSec * 1000), 0, 1)
      : 1;
    this.dashSpeed
      ?.setText(`SPEED ${String(Math.round((state?.speed ?? 0) / 2.5)).padStart(3, "0")}`)
      .setPosition(16, DASH_Y + 15);
    const gear = running && state ? String(Math.min(5, Math.max(1, Math.round(state.speed / 110)))) : "N";
    this.dashGear
      ?.setText(gear)
      .setColor(hex(running ? VGA.yellow : VGA.silver))
      .setPosition(VIEW_W / 2, DASH_Y + 15);
    this.dashTime
      ?.setText(`TIME ${seconds}s`)
      .setColor(hex(pct < 0.25 ? VGA.red : pct < 0.5 ? VGA.yellow : VGA.white))
      .setPosition(656, DASH_Y + 15);
  }

  private statusText(): string {
    switch (this.session.phase) {
      case "running":
        return "Driving";
      case "won":
        return "Level won";
      case "lost":
        return "Level failed";
      default:
        return "Ready";
    }
  }

  /* --------------------------------- results --------------------------------- */

  private handleResult(result: RunResult): void {
    this.updateHud();
    this.resultPending = result;
    if (this.resultScheduled) return;
    this.resultScheduled = true;
    this.resultTimer = this.time.delayedCall(RESULT_DELAY_MS, () => {
      this.resultTimer = null;
      this.resultScheduled = false;
      const pending = this.resultPending;
      this.resultPending = null;
      if (pending) this.showResult(pending);
    });
  }

  private showResult(result: RunResult): void {
    const endless = result.level > CAMPAIGN_LEVELS;
    const title = result.won
      ? endless
        ? `Endless ${result.level - CAMPAIGN_LEVELS} cleared!`
        : result.campaignComplete
          ? "Campaign complete!"
          : `Level ${result.level} cleared!`
      : endless
        ? `Endless ${result.level - CAMPAIGN_LEVELS} failed`
        : `Level ${result.level} failed`;

    const reason =
      result.reason === "time" ? "time up" : result.reason === "target" ? "target reached" : "crashed";
    const lines = [
      `${result.name}: score ${result.score} / ${result.targetScore} - ${reason} - ${result.timeLeftSec}s left - best ${result.bestScore}.`,
    ];
    if (result.best) lines.push("New best score!");
    if (result.won && !endless) lines.push(`Next: level ${result.level + 1}.`);

    const actions: DialogAction[] = [{ label: "Replay", onClick: () => this.restartLevel() }];
    if (result.won) {
      actions.push({
        label: endless ? "Next endless" : result.level >= CAMPAIGN_LEVELS ? "Start endless" : "Next level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    } else {
      actions.push({ label: "Try again", variant: "primary", onClick: () => this.restartLevel() });
    }

    this.shell.showDialog("result", {
      title,
      body: lines.join(" "),
      actions,
    });
  }

  private cancelResult(): void {
    this.resultTimer?.remove(false);
    this.resultTimer = null;
    this.resultScheduled = false;
    this.resultPending = null;
  }
}

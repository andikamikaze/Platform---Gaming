/*
 * Phaser view for Bowling. Rules, physics, scoring and campaign state live in
 * logic.ts/session.ts; this file draws the lane table with the shared pixel kit
 * and turns pointer, keyboard and touch-pad input into rolls.
 */
import Phaser from "phaser";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  ditherPolygon,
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
import type { DialogAction, GameShell, PadEvent } from "../../shell/GameShell";
import { BowlingAudio } from "./audio";
import {
  AIM_LIMIT,
  BALL_R,
  HEAD_Z,
  LANE_HALF,
  PIN_H,
  PIN_POS,
  PIN_R,
  SWEEP_MS,
  clamp,
  frameMarks,
  pinRadius,
  predictPath,
  scoreGame,
  type FrameScore,
  type GuidePath,
  type SimPin,
  type Vec2,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import {
  BowlingSession,
  type BowlingRoundResult,
  type CheatKey,
  type PendingRoll,
  type RollBanner,
} from "./session";

const C = cartridge("bowling");
const BACKGROUND = MIX.night;

/* Lane table: wooden boards, sunken gutters, stamped pins, yellow aim. */
const INK = VGA.black;
const PAPER = VGA.white;
const LANE = C.surface;
const LANE_DEEP = C.surfaceDeep;
const LANE_SHADE = MIX.deepMaroon;
const APPROACH = MIX.brown;
const RAIL = MIX.brown;
const RAIL_DARK = MIX.deepMaroon;
const RAIL_LIGHT = MIX.deepOlive;
const GUTTER = MIX.deepGray;
const GUTTER_DEEP = VGA.black;
const GUTTER_LIP = VGA.gray;
const PLAYER = C.accent;
const RIVAL = C.rival;
const GOOD = C.reward;
const WARN = C.accent;
const HOT = C.danger;
const MUTED = MIX.silverLight;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;

const SEAT_COLOR: readonly [number, number] = [PLAYER, RIVAL];

const TEXT = {
  white: hex(PAPER),
  muted: hex(MUTED),
  accent: hex(WARN),
  spare: hex(RIVAL),
  warn: hex(VGA.yellow),
  black: hex(INK),
} as const;

/* Deterministic seed range used by every roll; kept as a decimal constant. */
const SEED_MAX = 2_147_483_647;

const HUD_INTERVAL_MS = 150;
const RESULT_DELAY_MS = 700;
const CHARGE_PERIOD = 0.55;

type PinVisual = Pick<
  SimPin,
  "i" | "x" | "z" | "active" | "down" | "tilt" | "tx" | "tz" | "wob" | "ph"
>;

interface Confetti {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  size: number;
  color: number;
}

/* 9x18 ten-pin stamp: white body, red neck bands, hard black outline. */
const PIN_ROWS: readonly string[] = [
  "...kkk...",
  "..kwwwk..",
  ".kwwwwwk.",
  ".kwwwwwk.",
  "..kwwwk..",
  "...kwk...",
  "...kwk...",
  "..kwwwk..",
  "..kwwwk..",
  ".kwrrrwk.",
  ".kwrrrwk.",
  ".kwwwwwk.",
  ".kwwwwwk.",
  ".kwwwwwk.",
  ".kwwwwwk.",
  "..kwwwk..",
  "..kwwwk..",
  "...kkk...",
];
const PIN_INK: Record<string, number> = {
  k: INK,
  w: PAPER,
  r: VGA.red,
};

/* 3x5 stamp glyphs for frame marks: chunky at any well width. */
const MARK_ROWS: Readonly<Record<string, readonly string[]>> = {
  "0": ["111", "101", "101", "101", "111"],
  "1": ["010", "110", "010", "010", "111"],
  "2": ["111", "001", "111", "100", "111"],
  "3": ["111", "001", "111", "001", "111"],
  "4": ["101", "101", "111", "001", "001"],
  "5": ["111", "100", "111", "001", "111"],
  "6": ["111", "100", "111", "101", "111"],
  "7": ["111", "001", "010", "010", "010"],
  "8": ["111", "101", "111", "101", "111"],
  "9": ["111", "101", "111", "001", "111"],
  X: ["101", "101", "010", "101", "101"],
  "/": ["001", "001", "010", "100", "100"],
  "-": ["000", "000", "111", "000", "000"],
};

export interface BowlingSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class BowlingScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: BowlingSceneHooks;
  readonly session: BowlingSession;

  private wall: Phaser.GameObjects.TileSprite | null = null;
  private laneGfx: Phaser.GameObjects.Graphics | null = null;
  private foulGfx: Phaser.GameObjects.Graphics | null = null;
  private pinGfx: Phaser.GameObjects.Graphics | null = null;
  private ballGfx: Phaser.GameObjects.Graphics | null = null;
  private guideGfx: Phaser.GameObjects.Graphics | null = null;
  private meterGfx: Phaser.GameObjects.Graphics | null = null;
  private hudGfx: Phaser.GameObjects.Graphics | null = null;
  private confettiGfx: Phaser.GameObjects.Graphics | null = null;
  private scoreLayer: Phaser.GameObjects.Container | null = null;
  private bannerWord: Phaser.GameObjects.Text | null = null;
  private bannerSub: Phaser.GameObjects.Text | null = null;
  private aimText: Phaser.GameObjects.Text | null = null;
  private powerText: Phaser.GameObjects.Text | null = null;

  private readonly audio: BowlingAudio;
  private offPad: (() => void) | null = null;
  private aiTimer: Phaser.Time.TimerEvent | null = null;
  private bannerTimer: Phaser.Time.TimerEvent | null = null;
  private resultPending: BowlingRoundResult | null = null;
  private resultScheduled = false;

  private viewW = 1;
  private viewH = 1;
  private scoreH = 56;
  private laneH = 1;
  private cam = { cx: 0, horizon: 0, f: 1, camY: 130, camZ: -180 };

  private aimX = 0;
  private hook = 0;
  private steer = 0;
  private charging = false;
  private chargeTime = 0;
  private power = 0;
  private hintPower: number | null = null;
  private padVisible = false;
  private padRepeat = new Map<string, number>();
  private padSteerActive = false;
  private lastTurnKey = "";
  private hudAccumulator = 0;
  private lastScoreKey = "";
  private laneKey = "";
  private trail: Vec2[] = [];
  private confetti: Confetti[] = [];
  private sweepAt = 0;
  private guideCache: { key: string; path: GuidePath } = {
    key: "",
    path: { pts: [], hit: false, gutter: false },
  };
  private seenImpact = 0;
  private seenDown = 0;
  private seenGutter = false;

  constructor(shell: GameShell, hooks: BowlingSceneHooks) {
    super("bowling");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new BowlingSession({
      onHud: () => this.updateHud(),
      onRollStart: () => this.handleRollStart(),
      onRollEnd: (pending) => this.handleRollEnd(pending),
      onBanner: (banner) => this.showBanner(banner),
      onGameEnd: (result) => this.handleGameEnd(result),
    });
    this.audio = new BowlingAudio(this.session.muted);
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.wall = this.add
      .tileSprite(
        0,
        0,
        1,
        1,
        patternTexture(this, "bowling-alley", BACKGROUND, MIX.deepGray, DITHER.check25, 2),
      )
      .setOrigin(0);
    this.laneGfx = this.add.graphics();
    this.foulGfx = this.add.graphics();
    this.pinGfx = this.add.graphics();
    this.ballGfx = this.add.graphics();
    this.guideGfx = this.add.graphics();
    this.meterGfx = this.add.graphics();
    this.hudGfx = this.add.graphics();
    this.confettiGfx = this.add.graphics();
    this.scoreLayer = this.add.container(0, 0);
    this.bannerWord = this.add
      .text(0, 0, "", pixelTextStyle(24, TEXT.white, { family: "display", bold: true }))
      .setOrigin(0.5)
      .setDepth(20)
      .setVisible(false);
    this.bannerSub = this.add
      .text(0, 0, "", pixelTextStyle(12, TEXT.muted))
      .setOrigin(0.5)
      .setDepth(20)
      .setVisible(false);
    this.aimText = this.add
      .text(0, 0, "", pixelTextStyle(12, TEXT.accent, { bold: true }))
      .setOrigin(0.5, 1)
      .setDepth(6)
      .setVisible(false);
    this.powerText = this.add
      .text(0, 0, "", pixelTextStyle(12, TEXT.white, { bold: true }))
      .setOrigin(0, 0.5)
      .setDepth(6)
      .setVisible(false);

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);
    this.offPad = this.shell.onPad((event) => this.onPadEvent(event));

    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.updateHud();
    this.scheduleAi();
    if (!this.session.seenHelp) {
      this.session.markHelpSeen();
      this.time.delayedCall(0, () => this.hooks.onHelp());
    }

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.off("pointerdown", this.onPointerDown, this);
      this.input.off("pointermove", this.onPointerMove, this);
      this.input.off("pointerup", this.onPointerUp, this);
      this.input.off("pointerupoutside", this.onPointerUp, this);
      this.input.keyboard?.off("keydown", this.onKeyDown, this);
      this.input.keyboard?.off("keyup", this.onKeyUp, this);
      window.removeEventListener("blur", this.onBlur);
      this.offPad?.();
      this.offPad = null;
      this.clearAiTimer();
      this.bannerTimer?.remove(false);
      this.bannerTimer = null;
      this.audio.dispose();
    });
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(0.05, delta / 1000);
    if (this.frozen()) {
      if (this.charging) this.cancelCharge();
    } else {
      if (this.charging) {
        this.chargeTime += dt;
        this.power = 1 - Math.abs(1 - ((this.chargeTime / CHARGE_PERIOD) % 2));
      }
      this.pollPad(delta);
      this.session.advance(dt);
      this.trackAudio();
      this.syncTurn();
    }
    this.renderLane();
    this.renderPins();
    this.renderBall();
    this.renderGuide();
    this.renderScoreboard();
    this.renderConfetti(dt);
    this.hudAccumulator += delta;
    if (this.hudAccumulator >= HUD_INTERVAL_MS) {
      this.hudAccumulator = 0;
      this.updateHud();
    }
    this.scheduleAi();
  }

  /* ------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    if (paused) {
      this.cancelCharge();
      this.clearAiTimer();
      this.scene.pause();
    } else {
      this.scene.resume();
      this.scheduleAi();
    }
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.clearAiTimer();
    this.cancelCharge();
    this.resetVisuals();
    this.session.restart();
    this.resetAim();
    this.updateHud();
    this.scheduleAi();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.clearAiTimer();
    this.cancelCharge();
    this.resetVisuals();
    this.session.next();
    this.resetAim();
    this.updateHud();
    this.scheduleAi();
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("result");
    this.clearAiTimer();
    this.cancelCharge();
    this.resetVisuals();
    this.session.newGame();
    this.resetAim();
    this.updateHud();
    this.scheduleAi();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.shell.hideDialog("result");
    this.clearAiTimer();
    this.cancelCharge();
    this.resetVisuals();
    this.session.cheatLoad(Math.max(1, Math.floor(index)));
    this.resetAim();
    this.updateHud();
    this.scheduleAi();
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

  get cheats(): BowlingSession["cheats"] {
    return this.session.cheats;
  }

  toggleCheat(key: CheatKey): boolean {
    const on = this.session.toggleCheat(key);
    this.guideCache.key = "";
    if (key === "pocket" && on && this.session.canAct) this.aimX = 7;
    this.updateHud();
    return on;
  }

  /* ------------------------------- lifecycle -------------------------------- */

  private frozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.shell.isPassDeviceOpen();
  }

  private canAct(): boolean {
    return this.session.canAct && !this.frozen();
  }

  private clearAiTimer(): void {
    this.aiTimer?.remove(false);
    this.aiTimer = null;
  }

  private scheduleAi(): void {
    /* `time` is absent when the scene is constructed without a Phaser game (unit tests). */
    if (!this.time) return;
    const active = this.session.needsAi && !this.frozen();
    if (!active) {
      this.clearAiTimer();
      return;
    }
    if (this.aiTimer) return;
    this.aiTimer = this.time.delayedCall(950, () => {
      this.aiTimer = null;
      if (!this.session.needsAi || this.frozen()) {
        this.scheduleAi();
        return;
      }
      if (this.session.botRoll()) this.updateHud();
      this.scheduleAi();
    });
  }

  private resetVisuals(): void {
    this.trail = [];
    this.confetti = [];
    this.sweepAt = 0;
    this.guideCache.key = "";
    this.seenImpact = 0;
    this.seenDown = 0;
    this.seenGutter = false;
    this.hideBanner();
  }

  private resetAim(): void {
    this.aimX = this.session.cheats.pocket ? 7 : 0;
    this.hook = 0;
    this.steer = 0;
    this.hintPower = null;
    this.lastTurnKey = "";
  }

  private syncTurn(): void {
    const s = this.session.state;
    const key = `${s.frame}:${s.turn}:${s.pending ? s.pending.id : "idle"}:${s.phase}`;
    if (key === this.lastTurnKey) return;
    this.lastTurnKey = key;
    if (this.session.canAct && !this.charging) {
      this.aimX = this.session.cheats.pocket ? 7 : 0;
      this.hook = 0;
      this.steer = 0;
    }
  }

  /* --------------------------------- input ---------------------------------- */

  private bindInput(): void {
    this.input.on("pointerdown", this.onPointerDown, this);
    this.input.on("pointermove", this.onPointerMove, this);
    this.input.on("pointerup", this.onPointerUp, this);
    this.input.on("pointerupoutside", this.onPointerUp, this);
    this.input.mouse?.disableContextMenu();
    this.input.keyboard?.on("keydown", this.onKeyDown, this);
    this.input.keyboard?.on("keyup", this.onKeyUp, this);
    window.addEventListener("blur", this.onBlur);
  }

  private readonly onBlur = (): void => {
    this.cancelCharge();
  };

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    this.audio.ensure();
    if (this.frozen() || pointer.rightButtonDown()) return;
    if (!this.session.canAct || pointer.y < this.scoreH) return;
    this.setAim(this.worldXAtFoul(pointer.x));
    if (!pointer.wasTouch) this.startCharge();
  }

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    if (this.frozen()) return;
    if (this.session.simulating && this.session.pending?.by === 0 && !pointer.wasTouch) {
      this.pushSteer(((pointer.x - this.viewW / 2) / (this.viewW / 2)) * 0.85);
      return;
    }
    if (!this.session.canAct) return;
    if (pointer.isDown && pointer.wasTouch) this.setAim(this.worldXAtFoul(pointer.x));
    else if (!pointer.wasTouch && !this.charging) this.setAim(this.worldXAtFoul(pointer.x));
  }

  private onPointerUp(): void {
    this.releaseCharge();
  }

  private onKeyDown(event: KeyboardEvent): void {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const code = event.code;
    if (code === "KeyH") {
      event.preventDefault();
      this.toggleHelp();
      return;
    }
    if (code === "KeyC") {
      event.preventDefault();
      this.toggleCheats();
      return;
    }
    if (code === "KeyM") {
      event.preventDefault();
      this.toggleMute();
      return;
    }
    if (this.frozen()) return;
    if (code === "KeyR") {
      event.preventDefault();
      this.restartLevel();
      return;
    }
    if (code === "KeyI") {
      event.preventDefault();
      this.useHint();
      return;
    }
    const state = this.session.state;
    if (code === "Space") {
      event.preventDefault();
      if (state.phase === "over") {
        this.restartLevel();
        return;
      }
      if (!event.repeat) this.startCharge();
      return;
    }
    if (code === "Enter" && state.phase === "over") {
      event.preventDefault();
      this.restartLevel();
      return;
    }
    if (this.charging) return;
    if (state.phase === "rolling") {
      if (code === "ArrowLeft") {
        event.preventDefault();
        this.pushSteer(clamp(this.steer - 0.2, -1, 1));
      } else if (code === "ArrowRight") {
        event.preventDefault();
        this.pushSteer(clamp(this.steer + 0.2, -1, 1));
      }
      return;
    }
    if (!this.session.canAct) return;
    if (code === "ArrowLeft") {
      event.preventDefault();
      this.setAim(this.aimX - 5);
    } else if (code === "ArrowRight") {
      event.preventDefault();
      this.setAim(this.aimX + 5);
    } else if (code === "KeyA") {
      this.hook = -1;
      this.updateHud();
    } else if (code === "KeyS") {
      this.hook = 0;
      this.updateHud();
    } else if (code === "KeyD") {
      this.hook = 1;
      this.updateHud();
    }
  }

  private onKeyUp(event: KeyboardEvent): void {
    if (event.code === "Space") this.releaseCharge();
  }

  private onPadEvent(event: PadEvent): void {
    if (event.seat !== 0 || event.control !== "bowl") return;
    if (event.pressed) {
      this.audio.ensure();
      this.startCharge();
    } else {
      this.releaseCharge();
    }
  }

  private pollPad(delta: number): void {
    if (this.frozen()) {
      this.padRepeat.clear();
      return;
    }
    const repeatable = new Set(["left", "right", "up", "down"]);
    for (const control of ["left", "right", "up", "down", "hint"]) {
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
    if (
      this.padSteerActive &&
      this.session.simulating &&
      !this.shell.isControlDown(0, "left") &&
      !this.shell.isControlDown(0, "right")
    ) {
      this.pushSteer(0);
      this.padSteerActive = false;
    }
  }

  private actPad(control: string): void {
    if (control === "hint") {
      this.useHint();
      return;
    }
    if (control === "left" || control === "right") {
      const direction = control === "left" ? -1 : 1;
      if (this.session.simulating) {
        this.pushSteer(clamp(this.steer + direction * 0.2, -1, 1));
        this.padSteerActive = true;
      } else if (this.session.canAct) {
        this.setAim(this.aimX + direction * 5);
      }
      return;
    }
    if (control === "up" || control === "down") {
      if (!this.session.canAct) return;
      const direction = control === "up" ? 1 : -1;
      this.hook = this.hook === direction ? 0 : direction;
      this.updateHud();
    }
  }

  /* ------------------------------ aim helpers ------------------------------- */

  private worldXAtFoul(px: number): number {
    return (px - this.cam.cx) / (this.cam.f / -this.cam.camZ);
  }

  private setAim(x: number): void {
    if (!this.canAct() || this.charging) return;
    this.aimX = clamp(x, -AIM_LIMIT, AIM_LIMIT);
    this.guideCache.key = "";
  }

  private pushSteer(value: number): void {
    const v = clamp(value, -1, 1);
    this.steer = v;
    this.session.pushSteer(v);
  }

  private startCharge(): void {
    if (!this.canAct() || this.charging) return;
    this.audio.ensure();
    this.audio.resume();
    this.charging = true;
    this.chargeTime = 0;
    this.power = 0;
  }

  private releaseCharge(): void {
    if (!this.charging) return;
    this.charging = false;
    const held = this.chargeTime;
    let power = held < 0.15 ? (this.hintPower ?? 0.85) : this.power;
    this.hintPower = null;
    if (this.session.cheats.power) power = 1;
    if (this.session.cheats.pocket) this.aimX = 7;
    this.power = 0;
    if (!this.canAct()) return;
    this.audio.click();
    const seed = (Math.random() * SEED_MAX) | 0;
    if (
      this.session.roll({
        x0: this.aimX,
        hook: this.hook,
        power,
        seed,
        cheat: this.session.cheats.strike,
      })
    ) {
      this.updateHud();
    }
  }

  private cancelCharge(): void {
    this.charging = false;
    this.power = 0;
    this.chargeTime = 0;
  }

  private useHint(): void {
    if (this.frozen() || !this.session.canAct) return;
    const hint = this.session.hint();
    if (!hint) return;
    this.aimX = hint.x0;
    this.hook = hint.hook;
    this.hintPower = hint.power;
    this.guideCache.key = "";
    this.updateHud();
  }

  private toggleMute(): void {
    this.audio.ensure();
    const muted = this.session.toggleMuted();
    this.audio.setMuted(muted);
  }

  /* --------------------------------- panels --------------------------------- */

  private toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    this.shell.hideDialog("cheats");
    this.session.markHelpSeen();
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

  /* --------------------------------- layout --------------------------------- */

  private layout(): void {
    const width = Math.max(1, this.scale.width);
    const height = Math.max(1, this.scale.height);
    this.viewW = width;
    this.viewH = height;
    const padReserve = this.padVisible ? Math.min(170, height * 0.28) : 0;
    const usable = Math.max(160, height - padReserve);
    /* The ledger wells need 12px type: 14px header + two rows of marks + total. */
    this.scoreH = clamp(usable * 0.14, 56, 72);
    this.laneH = usable - this.scoreH;
    this.cam = {
      cx: width / 2,
      horizon: this.scoreH + Math.max(30, this.laneH * 0.14),
      f: this.laneH * 1.02,
      camY: 130,
      camZ: -180,
    };
    this.bannerWord?.setPosition(width / 2, this.scoreH + this.laneH * 0.32);
    this.bannerSub?.setPosition(width / 2, this.scoreH + this.laneH * 0.32 + 34);
    this.wall?.setSize(width, height);
    this.laneKey = "";
    this.lastScoreKey = "";
    this.guideCache.key = "";
  }

  private project(x: number, z: number, h = 0): { x: number; y: number; s: number } {
    const s = this.cam.f / (z - this.cam.camZ);
    return {
      x: this.cam.cx + x * s,
      y: this.cam.horizon + (this.cam.camY - h) * s,
      s,
    };
  }

  /* -------------------------------- rendering ------------------------------- */

  private renderLane(): void {
    const key = `${this.viewW}x${this.viewH}`;
    if (key !== this.laneKey) {
      this.laneKey = key;
      this.drawLaneTable();
    }
    this.foulGfx?.clear();
    if (this.foulGfx) this.drawFoulLine(this.foulGfx);
    const g = this.meterGfx;
    if (!g) return;
    g.clear();
    this.drawMeters(g);
  }

  /** Static lane table: drawn once per layout, never per frame. */
  private drawLaneTable(): void {
    const g = this.laneGfx;
    if (!g) return;
    g.clear();

    /* Pit and surround behind the lane. */
    this.quad(g, -LANE_HALF - 30, -20, LANE_HALF + 30, -20, LANE_HALF + 30, 520, -LANE_HALF - 30, 520, MIX.deepGray);
    this.quad(g, -LANE_HALF - 30, 505, LANE_HALF + 30, 505, LANE_HALF + 30, 545, -LANE_HALF - 30, 545, INK);

    /* Approach boards, a step darker than the lane. */
    this.quad(g, -LANE_HALF, -20, LANE_HALF, -20, LANE_HALF, 0, -LANE_HALF, 0, APPROACH);
    this.line3(g, -LANE_HALF, -18, -LANE_HALF, 0, RAIL_DARK, 2);
    this.line3(g, LANE_HALF, -18, LANE_HALF, 0, RAIL_DARK, 2);

    /* Lane: ten longitudinal boards alternating two VGA wood steps. */
    const boards = 10;
    for (let i = 0; i < boards; i += 1) {
      const x0 = -LANE_HALF + (2 * LANE_HALF * i) / boards;
      const x1 = -LANE_HALF + (2 * LANE_HALF * (i + 1)) / boards;
      this.quad(g, x0, 0, x1, 0, x1, 510, x0, 510, i % 2 === 0 ? LANE : LANE_DEEP);
    }
    /* Oiled sheen toward the pins: cached dither, not a per-frame gradient. */
    this.ditherQuad(g, -LANE_HALF, 240, LANE_HALF, 240, LANE_HALF, 510, -LANE_HALF, 510, PAPER, 6, 12, 1);
    for (let x = -80; x <= 80; x += 20) this.line3(g, x, 0, x, 505, LANE_SHADE, 1);

    /* Pin deck: lighter boards with stamped spots. */
    this.ditherQuad(g, -LANE_HALF, 330, LANE_HALF, 330, LANE_HALF, 505, -LANE_HALF, 505, MUTED, 4, 10, 2);
    for (const spot of PIN_POS) {
      const p = this.project(spot.x, spot.z);
      pixelEllipse(g, p.x, p.y, Math.max(1, 2.4 * p.s), Math.max(1, 1.2 * p.s), LANE_SHADE);
    }

    /* Gutters: sunken channels (dark floor, hard lip) on both sides. */
    this.drawGutter(g, -1);
    this.drawGutter(g, 1);
    this.drawRail(g, -1);
    this.drawRail(g, 1);

    /* Range-finder arrows in a V, then approach dots. */
    for (let k = -3; k <= 3; k += 1) {
      const x = k * 20;
      const z = 128 + (3 - Math.abs(k)) * 14;
      const p = this.project(x, z);
      const s = Math.max(1.6, p.s);
      fillPolygon(
        g,
        [
          [p.x, p.y + 5 * s],
          [p.x - 3.6 * s, p.y - 4 * s],
          [p.x + 3.6 * s, p.y - 4 * s],
        ],
        LANE_SHADE,
      );
    }
    for (let k = -3; k <= 3; k += 1) {
      const p = this.project(k * 20, 46);
      pixelEllipse(g, p.x, p.y, Math.max(1, 1.7 * p.s), Math.max(1, 1.2 * p.s), LANE_SHADE);
    }

    /* Kickback walls at the pin deck edges. */
    this.line3(g, -LANE_HALF - 18, 330, -LANE_HALF - 18, 505, GUTTER_LIP, 2);
    this.line3(g, LANE_HALF + 18, 330, LANE_HALF + 18, 505, GUTTER_LIP, 2);
  }

  private drawGutter(g: Phaser.GameObjects.Graphics, side: -1 | 1): void {
    const inner = side * LANE_HALF;
    const outer = side * (LANE_HALF + 18);
    this.quad(g, inner, 0, outer, 0, outer, 505, inner, 505, GUTTER);
    /* Channel floor next to the lane, then the dark seam at the outside. */
    this.quad(g, inner, 0, inner + side * 6, 0, inner + side * 6, 505, inner, 505, GUTTER_DEEP);
    this.line3(g, outer, 0, outer, 505, GUTTER_LIP, 1);
    this.line3(g, inner, 0, inner, 505, INK, 1);
  }

  private drawRail(g: Phaser.GameObjects.Graphics, side: -1 | 1): void {
    const inner = side * (LANE_HALF + 18);
    const outer = side * (LANE_HALF + 30);
    this.quad(g, inner, 0, outer, 0, outer, 505, inner, 505, RAIL);
    this.line3(g, outer, 0, outer, 505, RAIL_LIGHT, 2);
    this.line3(g, inner, 0, inner, 505, RAIL_DARK, 1);
  }

  private drawFoulLine(g: Phaser.GameObjects.Graphics): void {
    const a = this.project(-LANE_HALF, 0);
    const b = this.project(LANE_HALF, 0);
    if (this.charging) {
      pixelLine(g, a.x, a.y, b.x, b.y, WARN, 3);
      pixelLine(g, a.x, a.y - 3, b.x, b.y - 3, PAPER, 1);
    } else {
      pixelLine(g, a.x, a.y, b.x, b.y, PAPER, 2);
    }
  }

  /** Segmented power, spin and steer meters: VGA blocks, never a gradient. */
  private drawMeters(g: Phaser.GameObjects.Graphics): void {
    const baseY = this.scoreH + this.laneH;

    if (this.charging) {
      const w = Math.min(240, this.viewW * 0.62);
      const segments = 16;
      const gap = 1;
      const segW = Math.max(3, Math.floor((w - (segments - 1) * gap) / segments));
      const totalW = segments * segW + (segments - 1) * gap;
      const left = Math.round(this.viewW / 2 - totalW / 2);
      const y = Math.round(baseY - 26);
      wellRect(g, left - 4, y - 4, totalW + 8, 20, MIX.night, {
        thickness: 1,
        light: CHROME,
        dark: INK,
      });
      const lit = Math.round(clamp(this.power, 0, 1) * segments);
      for (let i = 0; i < segments; i += 1) {
        const sx = left + i * (segW + gap);
        const fraction = (i + 0.5) / segments;
        if (i < lit) {
          const color = fraction < 0.55 ? GOOD : fraction < 0.8 ? WARN : HOT;
          pixelRect(g, sx, y, segW, 12, color);
          pixelRect(g, sx, y, segW, 2, PAPER);
        } else {
          pixelRect(g, sx, y, segW, 12, MIX.deepGray);
          pixelRect(g, sx, y + 10, segW, 2, INK);
        }
      }
      /* Sweet-spot bracket: the band the help dialog calls the bright band. */
      const bandFrom = Math.round(left + 0.68 * totalW);
      const bandTo = Math.round(left + 0.92 * totalW);
      pixelRect(g, bandFrom, y - 6, bandTo - bandFrom, 2, PAPER);
      pixelRect(g, bandFrom, y + 14, 2, 2, PAPER);
      pixelRect(g, bandTo - 2, y + 14, 2, 2, PAPER);
      if (this.hintPower !== null) {
        const hx = Math.round(left + clamp(this.hintPower, 0, 1) * totalW);
        pixelRect(g, hx, y - 2, 2, 16, GOOD);
      }
      this.powerText
        ?.setText(`${Math.round(clamp(this.power, 0, 1) * 100)}%`)
        .setPosition(left + totalW + 8, y + 6)
        .setVisible(true);
    } else {
      this.powerText?.setVisible(false);
    }

    if (this.session.canAct && !this.frozen()) {
      const cell = 14;
      const gap = 2;
      const bx = 8;
      const by = Math.round(baseY - 26);
      for (let i = 0; i < 3; i += 1) {
        const active = i - 1 === this.hook;
        const cx = bx + i * (cell + gap);
        pixelRect(g, cx, by, cell, cell, active ? WARN : MIX.deepGray);
        pixelRect(g, cx, by, cell, 2, active ? PAPER : VGA.gray);
        pixelRect(g, cx, by + cell - 2, cell, 2, INK);
        pixelRect(g, cx, by, 2, cell, active ? PAPER : VGA.gray);
        pixelRect(g, cx + cell - 2, by, 2, cell, INK);
        this.spinGlyph(g, cx + 4, by + 4, i, active ? INK : MUTED);
      }
    }

    if (this.session.state.phase === "rolling") {
      const tw = Math.min(150, this.viewW * 0.34);
      const cx = this.viewW / 2;
      const by = Math.round(baseY - 12);
      wellRect(g, cx - tw / 2 - 2, by - 4, tw + 4, 12, MIX.night, {
        thickness: 1,
        light: CHROME,
        dark: INK,
      });
      pixelRect(g, cx - 1, by - 1, 2, 6, PAPER);
      const mx = cx + (this.steer * tw) / 2;
      pixelRect(g, Math.round(mx) - 2, by - 3, 5, 10, SEAT_COLOR[this.session.state.turn]);
    }
  }

  private spinGlyph(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    index: number,
    color: number,
  ): void {
    if (index === 0) {
      pixelLine(g, x, y, x, y + 5, color, 1);
      pixelLine(g, x, y + 5, x + 4, y + 5, color, 1);
    } else if (index === 1) {
      pixelRect(g, x + 1, y + 2, 3, 3, color);
    } else {
      pixelLine(g, x, y, x, y + 5, color, 1);
      pixelLine(g, x, y, x + 4, y + 2, color, 1);
      pixelLine(g, x + 4, y + 2, x, y + 5, color, 1);
    }
  }

  private renderPins(): void {
    const g = this.pinGfx;
    if (!g) return;
    g.clear();
    const sim = this.session.sim;
    const pending = this.session.pending;
    const pins: PinVisual[] = sim ? sim.pins : this.staticPins();
    const sweep =
      pending && pending.knocked !== null
        ? clamp((this.time.now - this.sweepAt - 140) / SWEEP_MS, 0, 1)
        : 0;
    const sorted = [...pins].sort((a, b) => b.z - a.z);
    for (const pin of sorted) {
      this.drawPin(g, pin, sweep);
    }
  }

  private staticPins(): PinVisual[] {
    const s = this.session.state;
    const standing = s.pending ? s.pending.standing : s.standing[s.turn];
    return standing.map((index) => {
      const spot = PIN_POS[index] ?? { x: 0, z: HEAD_Z };
      return {
        i: index,
        x: spot.x,
        z: spot.z,
        active: true,
        down: false,
        tilt: 0,
        tx: 0,
        tz: 0,
        wob: 0,
        ph: 0,
      };
    });
  }

  /** Stamped pin when upright; a stepped, shrinking run when knocked/swept. */
  private drawPin(g: Phaser.GameObjects.Graphics, pin: PinVisual, sweep: number): void {
    if (!pin.active) return;
    const lying = pin.down;
    if (lying && sweep >= 0.95) return;
    const tilt = pin.tilt || (lying ? 1 : 0);
    const ax = lying ? pin.tx || 0 : 0;
    const az = lying ? pin.tz || 0.2 : 0;
    const len = PIN_H * (lying ? tilt : 1);
    const wob = lying ? 0 : pin.wob * Math.sin(this.time.now * 0.02 + pin.ph) * 5;
    const base = this.project(pin.x, pin.z, 0);

    if (lying) {
      const mid = this.project(pin.x + ax * len * 0.5, pin.z + az * len * 0.5, 0);
      pixelEllipse(g, mid.x, mid.y, Math.max(2, PIN_H * mid.s * 0.24), Math.max(1, 1.4 * mid.s), INK);
      const steps = Math.max(1, Math.round(8 * (1 - sweep)));
      for (let i = 0; i <= steps; i += 1) {
        const t = i / steps;
        const c = this.project(pin.x + ax * len * t, pin.z + az * len * t, PIN_R * 0.8);
        const w = Math.max(1, pinRadius(t) * c.s * 0.55);
        const band = (t > 0.6 && t < 0.72) || (t > 0.76 && t < 0.86);
        pixelEllipse(g, c.x, c.y, w, Math.max(1, w * 0.7), band ? VGA.red : PAPER);
      }
      return;
    }

    pixelEllipse(g, base.x, base.y, Math.max(2, 5 * base.s), Math.max(1, 1.6 * base.s), INK);
    const scale = clamp(Math.round((PIN_H * base.s) / PIN_ROWS.length), 1, 4);
    stampSprite(
      g,
      PIN_ROWS,
      PIN_INK,
      base.x + wob,
      base.y - (PIN_ROWS.length * scale) / 2,
      scale,
    );
  }

  private renderBall(): void {
    const g = this.ballGfx;
    if (!g) return;
    g.clear();
    const s = this.session;
    if (s.state.phase === "over") return;
    const sim = s.sim;
    if (sim) {
      this.drawBall(g, sim.ball.x, sim.ball.z, sim.ball.r, sim.ball.gutter, s.pending?.by ?? s.state.turn);
    } else if (s.canAct) {
      this.drawBall(g, this.aimX, 0, BALL_R, false, 0);
    } else {
      this.drawBall(g, 0, 0, BALL_R, false, s.state.turn);
    }
  }

  private drawBall(
    g: Phaser.GameObjects.Graphics,
    x: number,
    z: number,
    radius: number,
    gutter: boolean,
    seat: number,
  ): void {
    const h = gutter ? -4 : radius;
    const ground = this.project(x, z, 0);
    const center = this.project(x, z, h);
    const rad = Math.max(2, radius * center.s);
    const body = SEAT_COLOR[seat === 1 ? 1 : 0];
    pixelEllipse(g, ground.x + 1, ground.y, Math.max(2, rad * 1.05), Math.max(1, rad * 0.32), INK);
    pixelEllipse(g, center.x, center.y, rad, rad, body);
    pixelEllipseOutline(g, center.x, center.y, rad, rad, INK, Math.max(1, Math.round(rad / 10)));
    pixelEllipse(
      g,
      center.x - rad * 0.35,
      center.y - rad * 0.4,
      Math.max(1, rad * 0.3),
      Math.max(1, rad * 0.22),
      PAPER,
    );
    const hole = Math.max(1, Math.round(rad * 0.14));
    for (const [dx, dy] of [
      [-0.28, -0.3],
      [0.05, -0.42],
      [0.28, -0.12],
    ] as const) {
      pixelRect(g, Math.round(center.x + dx * rad), Math.round(center.y + dy * rad), hole, hole, MIX.deepGray);
    }
  }

  private renderGuide(): void {
    const g = this.guideGfx;
    if (!g) return;
    g.clear();
    const s = this.session;
    if (s.state.phase === "rolling") {
      this.aimText?.setVisible(false);
      for (let i = 0; i < this.trail.length; i += 1) {
        const point = this.trail[i];
        if (!point) continue;
        const p = this.project(point.x, point.z, BALL_R * 0.6);
        const bucket = Math.floor((i / Math.max(1, this.trail.length)) * 3);
        const color = bucket === 2 ? WARN : bucket === 1 ? LANE : LANE_SHADE;
        const size = bucket === 2 ? 3 : 2;
        pixelRect(g, p.x - size / 2, p.y - size / 2, size, size, color);
      }
      return;
    }
    if (!s.canAct || this.frozen()) {
      this.aimText?.setVisible(false);
      return;
    }
    if (s.cheats.guide) {
      const path = this.guidePath();
      if (!path) {
        this.aimText?.setVisible(false);
        return;
      }
      let previous = this.project(path.pts[0]?.x ?? 0, path.pts[0]?.z ?? 0);
      for (let i = 1; i < path.pts.length; i += 1) {
        const point = path.pts[i];
        if (!point) continue;
        const current = this.project(point.x, point.z);
        this.dashedLine(g, previous.x, previous.y, current.x, current.y, WARN, 2, 5, 7);
        previous = current;
      }
      const end = path.pts[path.pts.length - 1];
      if (end) {
        const p = this.project(end.x, end.z);
        if (path.hit) {
          pixelEllipseOutline(g, p.x, p.y, Math.max(3, 5 * p.s), Math.max(2, 3 * p.s), WARN, 2);
        } else if (path.gutter) {
          const r = Math.max(3, 4 * p.s);
          pixelLine(g, p.x - r, p.y - r, p.x + r, p.y + r, MUTED, 2);
          pixelLine(g, p.x + r, p.y - r, p.x - r, p.y + r, MUTED, 2);
        }
      }
      this.aimText?.setVisible(false);
      return;
    }

    const a = this.project(this.aimX, 4);
    const b = this.project(this.aimX, 78);
    pixelLine(g, a.x, a.y, b.x, b.y, PAPER, 2);
    fillPolygon(
      g,
      [
        [b.x, b.y - 7],
        [b.x - 5, b.y + 3],
        [b.x + 5, b.y + 3],
      ],
      WARN,
    );
    const deg = Math.round((Math.atan2(this.aimX, HEAD_Z) * 180) / Math.PI);
    this.aimText
      ?.setText(`${deg >= 0 ? "+" : ""}${deg}\u00b0`)
      .setPosition(Math.round(b.x), Math.round(b.y - 10))
      .setVisible(true);
  }

  private guidePath(): GuidePath | null {
    const s = this.session;
    if (!s.canAct) return null;
    const standing = s.state.standing[0];
    const arena = s.arena();
    const power = this.charging ? this.power : (this.hintPower ?? 0.85);
    const key = `${this.aimX.toFixed(1)}|${this.hook}|${Math.round(power * 20)}|${standing.join(",")}|${arena.oil}:${arena.bite}`;
    if (this.guideCache.key === key) return this.guideCache.path;
    const path = predictPath({ x0: this.aimX, hook: this.hook, power, seed: 4242 }, standing, arena);
    this.guideCache = { key, path };
    return path;
  }

  /** Scorecard as a ledger: silver plate, one sunken well per frame cell. */
  private renderScoreboard(): void {
    const layer = this.scoreLayer;
    const g = this.hudGfx;
    if (!layer || !g) return;
    const s = this.session.state;
    const key = JSON.stringify([s.rolls, s.frame, s.turn, s.phase, s.names]);
    if (key === this.lastScoreKey) return;
    this.lastScoreKey = key;
    layer.removeAll(true);
    g.clear();

    bevelRect(g, 0, 0, this.viewW, this.scoreH, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    const nameW = clamp(this.viewW * 0.14, 40, 72);
    const totalW = clamp(this.viewW * 0.07, 28, 44);
    const frameW = Math.max(18, (this.viewW - nameW - totalW) / 10);
    const headerH = 14;
    const rowH = Math.max(18, (this.scoreH - headerH - 4) / 2);
    const textY = Math.round(headerH / 2);

    for (let f = 0; f < 10; f += 1) {
      layer.add(
        this.add
          .text(nameW + frameW * (f + 0.5), textY, String(f + 1), pixelTextStyle(12, TEXT.black))
          .setOrigin(0.5),
      );
    }
    layer.add(
      this.add
        .text(nameW + frameW * 10 + totalW / 2, textY, "TOT", pixelTextStyle(12, TEXT.black))
        .setOrigin(0.5),
    );

    for (let seat = 0; seat < 2; seat += 1) {
      const y = Math.round(headerH + rowH * seat);
      const score = scoreGame(s.rolls[seat] ?? []);
      wellRect(g, 3, y + 1, nameW - 5, rowH - 2, PAPER, {
        thickness: 1,
        light: PAPER,
        dark: CHROME_DARK,
      });
      layer.add(
        this.add
          .text((nameW - 2) / 2 + 1, y + rowH / 2, s.names[seat] ?? `P${seat + 1}`, pixelTextStyle(12, TEXT.black, { bold: true }))
          .setOrigin(0.5),
      );
      score.frames.forEach((frame: FrameScore, f: number) => {
        const x = nameW + frameW * f;
        const current = s.phase !== "over" && f === s.frame && seat === s.turn;
        wellRect(g, x + 1, y + 1, frameW - 2, rowH - 2, current ? VGA.navy : PAPER, {
          thickness: 1,
          light: current ? VGA.blue : PAPER,
          dark: CHROME_DARK,
        });
        const markColor = current ? PAPER : VGA.maroon;
        let mx = x + 2;
        for (const mark of frameMarks(frame)) {
          const glyph = mark.t === "\u2013" ? "-" : mark.t;
          const rows = MARK_ROWS[glyph];
          if (rows) {
            stampSprite(
              g,
              rows,
              { "1": mark.c === "x" || mark.c === "sp" ? markColor : current ? PAPER : INK },
              mx + 1.5,
              y + 4,
              1,
            );
          }
          mx += 4;
        }
        if (rowH >= 20) {
          layer.add(
            this.add
              .text(
                x + frameW / 2,
                y + rowH - 2,
                frame.cum === null ? "" : String(frame.cum),
                pixelTextStyle(12, current ? TEXT.white : TEXT.black, { bold: true }),
              )
              .setOrigin(0.5, 1),
          );
        }
      });
      wellRect(g, nameW + frameW * 10 + 1, y + 1, totalW - 2, rowH - 2, PAPER, {
        thickness: 1,
        light: PAPER,
        dark: CHROME_DARK,
      });
      layer.add(
        this.add
          .text(
            nameW + frameW * 10 + totalW / 2 + 1,
            y + rowH / 2,
            String(score.total),
            pixelTextStyle(12, TEXT.black, { bold: true }),
          )
          .setOrigin(0.5),
      );
    }
  }

  /* ------------------------------ pixel helpers ----------------------------- */

  private quad(
    g: Phaser.GameObjects.Graphics,
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    x3: number,
    z3: number,
    x4: number,
    z4: number,
    color: number,
  ): void {
    const a = this.project(x1, z1);
    const b = this.project(x2, z2);
    const c = this.project(x3, z3);
    const d = this.project(x4, z4);
    fillPolygon(
      g,
      [
        [a.x, a.y],
        [b.x, b.y],
        [c.x, c.y],
        [d.x, d.y],
      ],
      color,
    );
  }

  private ditherQuad(
    g: Phaser.GameObjects.Graphics,
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    x3: number,
    z3: number,
    x4: number,
    z4: number,
    color: number,
    rowStep: number,
    period: number,
    duty: number,
  ): void {
    const a = this.project(x1, z1);
    const b = this.project(x2, z2);
    const c = this.project(x3, z3);
    const d = this.project(x4, z4);
    ditherPolygon(
      g,
      [
        [a.x, a.y],
        [b.x, b.y],
        [c.x, c.y],
        [d.x, d.y],
      ],
      color,
      { rowStep, period, duty },
    );
  }

  private line3(
    g: Phaser.GameObjects.Graphics,
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    color: number,
    size = 1,
  ): void {
    const a = this.project(x1, z1);
    const b = this.project(x2, z2);
    pixelLine(g, a.x, a.y, b.x, b.y, color, size);
  }

  private dashedLine(
    g: Phaser.GameObjects.Graphics,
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
      pixelLine(g, x1 + ux * travelled, y1 + uy * travelled, x1 + ux * end, y1 + uy * end, color, width);
      travelled = end + gap;
    }
  }

  /* -------------------------------- banners --------------------------------- */

  private showBanner(banner: RollBanner): void {
    const wordEl = this.bannerWord;
    const subEl = this.bannerSub;
    if (!wordEl || !subEl) return;
    let word = "";
    let sub = "";
    let tone = "";
    switch (banner.kind) {
      case "strike": {
        const streak = banner.streak;
        word = streak >= 4 ? `${streak} IN A ROW` : streak === 3 ? "TURKEY" : streak === 2 ? "DOUBLE" : "STRIKE";
        sub = "+10 + next two rolls";
        tone = "strike";
        this.audio.strike();
        this.burstConfetti(26);
        this.cameras.main.shake(140, 0.004);
        break;
      }
      case "spare":
        word = "SPARE";
        sub = "clean pickup";
        tone = "spare";
        this.audio.spare();
        this.burstConfetti(14);
        this.cameras.main.shake(100, 0.002);
        break;
      case "split":
        word = "SPLIT";
        sub = "tough leave";
        tone = "warn";
        break;
      case "gutter":
        word = "GUTTER";
        sub = "into the channel";
        break;
      case "miss":
        word = "MISS";
        sub = "no count";
        break;
      default:
        word = `${banner.count} PIN${banner.count === 1 ? "" : "S"}`;
        sub = "down";
        break;
    }
    wordEl.setText(word).setColor(tone === "strike" ? TEXT.accent : TEXT.white);
    subEl
      .setText(sub)
      .setColor(
        tone === "strike"
          ? TEXT.accent
          : tone === "spare"
            ? TEXT.spare
            : tone === "warn"
              ? TEXT.warn
              : TEXT.muted,
      );
    this.tweens.killTweensOf([wordEl, subEl]);
    wordEl.setVisible(true).setScale(0.92);
    subEl.setVisible(true);
    this.tweens.add({
      targets: wordEl,
      scaleX: 1,
      scaleY: 1,
      duration: 160,
      ease: "Stepped",
      easeParams: [4],
    });
    this.bannerTimer?.remove(false);
    const hold = tone === "strike" ? 1400 : tone === "spare" ? 1150 : 900;
    this.bannerTimer = this.time.delayedCall(hold, () => {
      this.bannerTimer = null;
      wordEl.setVisible(false);
      subEl.setVisible(false);
    });
  }

  private hideBanner(): void {
    this.bannerTimer?.remove(false);
    this.bannerTimer = null;
    if (this.bannerWord) {
      this.tweens.killTweensOf(this.bannerWord);
      this.bannerWord.setVisible(false);
    }
    if (this.bannerSub) {
      this.tweens.killTweensOf(this.bannerSub);
      this.bannerSub.setVisible(false);
    }
  }

  private burstConfetti(count: number): void {
    const origin = this.project(0, HEAD_Z + 10, 26);
    const colors = [PLAYER, PAPER, RIVAL, VGA.gray];
    for (let i = 0; i < count && i < 40; i += 1) {
      this.confetti.push({
        x: origin.x + (Math.random() - 0.5) * 40,
        y: origin.y + (Math.random() - 0.5) * 12,
        vx: (Math.random() - 0.5) * 220,
        vy: 40 + Math.random() * 120,
        life: 0.7 + Math.random() * 0.5,
        size: 2 + Math.floor(Math.random() * 3),
        color: colors[Math.floor(Math.random() * colors.length)] ?? PLAYER,
      });
    }
    if (this.confetti.length > 60) this.confetti.splice(0, this.confetti.length - 60);
  }

  /** Stepped pixel confetti; blinks out instead of fading (no alpha). */
  private renderConfetti(dt: number): void {
    const g = this.confettiGfx;
    if (!g) return;
    g.clear();
    if (!this.confetti.length) return;
    const alive: Confetti[] = [];
    for (const particle of this.confetti) {
      particle.life -= dt;
      if (particle.life <= 0) continue;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vy += 260 * dt;
      if (particle.life < 0.2 && Math.floor(particle.life * 40) % 2 === 0) {
        alive.push(particle);
        continue;
      }
      pixelRect(
        g,
        particle.x,
        particle.y,
        particle.size,
        Math.max(1, Math.round(particle.size * 0.6)),
        particle.color,
      );
      alive.push(particle);
    }
    this.confetti = alive;
  }

  /* --------------------------------- audio ---------------------------------- */

  private handleRollStart(): void {
    this.trail = [];
    this.sweepAt = 0;
    this.seenImpact = 0;
    this.seenDown = 0;
    this.seenGutter = false;
    this.audio.rollStart();
  }

  private handleRollEnd(_pending: PendingRoll): void {
    this.sweepAt = this.time.now;
    this.audio.rollStop();
  }

  private trackAudio(): void {
    const sim = this.session.sim;
    if (!sim) return;
    if (sim.impact > this.seenImpact) {
      this.audio.hit(clamp((sim.impact - this.seenImpact) / 650, 0.25, 1));
      this.seenImpact = sim.impact;
    }
    if (sim.downCount > this.seenDown) {
      this.audio.crash(sim.downCount - this.seenDown);
      this.seenDown = sim.downCount;
    }
    if (sim.ball.gutter && !this.seenGutter) {
      this.seenGutter = true;
      this.audio.gutter();
    }
    this.audio.rollUpdate(Math.hypot(sim.ball.vx, sim.ball.vz), sim.ball.gutter);
    if (sim.ball.active && sim.steps % 2 === 0) {
      this.trail.push({ x: sim.ball.x, z: sim.ball.z });
      if (this.trail.length > 22) this.trail.shift();
    }
  }

  /* ---------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const s = this.session.state;
    const level = this.session.currentLevel;
    this.shell.setChip(
      "level",
      this.session.endless ? `${this.session.levelIndex}+` : `${this.session.levelIndex}/${CAMPAIGN_LEVELS}`,
    );
    this.shell.setChip("target", String(level.target));
    this.shell.setChip("frame", `${Math.min(s.frame + 1, 10)}/10`);
    this.shell.setChip("turn", this.statusText());
    this.shell.setChip("you", String(scoreGame(s.rolls[0]).total));
    this.shell.setChip("bot", String(scoreGame(s.rolls[1]).total));
    const sim = this.session.sim;
    const standing = sim
      ? sim.pins.filter((pin) => pin.active && !pin.down).length
      : s.pending
        ? s.pending.standing.length
        : s.standing[s.turn].length;
    this.shell.setChip("pins", String(Math.max(0, standing)));
    this.shell.setChip("best", this.session.bestScore > 0 ? String(this.session.bestScore) : "\u2013");
  }

  private statusText(): string {
    const s = this.session.state;
    if (s.phase === "over") return "Game over";
    if (s.pending) return `${s.names[s.pending.by] ?? "Player"} rolls`;
    if (s.turn === 0) return "Your turn";
    return "Bot to bowl";
  }

  /* --------------------------------- result --------------------------------- */

  private handleGameEnd(result: BowlingRoundResult): void {
    this.updateHud();
    this.resultPending = result;
    if (this.resultScheduled) return;
    this.resultScheduled = true;
    this.time.delayedCall(RESULT_DELAY_MS, () => {
      this.resultScheduled = false;
      const pending = this.resultPending;
      this.resultPending = null;
      if (pending) this.showResult(pending);
    });
  }

  private showResult(result: BowlingRoundResult): void {
    const title = result.won
      ? result.campaignComplete
        ? "Campaign complete!"
        : "Level cleared!"
      : "Level failed";
    const parts = [
      `Level ${result.level} - ${result.name}.`,
      `You ${result.score} - ${result.botScore} Bot (target ${result.target}).`,
    ];
    if (result.best) parts.push("New best score!");
    else if (result.assisted) parts.push("Hint or cheat used - best score not saved.");
    if (result.campaignComplete) parts.push("Endless levels are unlocked.");
    const actions: DialogAction[] = [];
    if (result.won) {
      actions.push({
        label: result.level >= CAMPAIGN_LEVELS ? "Endless 101" : "Next level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    }
    actions.push({ label: "Replay", onClick: () => this.restartLevel() });
    this.shell.showDialog("result", { title, body: parts.join(" "), actions });
  }
}

/*
 * Phaser view for Stickman Ninja. Rules, stealth simulation and level data
 * live in logic.ts/session.ts; this file draws the dojo, the ninja, guards and
 * effects, and turns keyboard, pointer and touch-pad input into a game input.
 */
import Phaser from "phaser";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  ditherEllipse,
  ditherFill,
  ditherPolygon,
  hardShadow,
  hex,
  integerScale,
  pixelEllipse,
  pixelEllipseOutline,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  stampSprite,
} from "../../engine/pixel";
import { h } from "../../app/dom";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  ALARM_MAX,
  GROUND_Y,
  GRAVITY,
  type CheatAction,
  type CheatKey,
  type CheatState,
  type Archetype,
  type Guard,
  type HideSpot,
  type InputState,
  type Ladder,
  type LevelLayout,
  type MatchFx,
  type MatchKind,
  type Racer,
  type Weather,
  VIEW_H,
  VIEW_W,
  clamp,
  groundAt,
  lerp,
  mulberry32,
  rayCircleT,
  rayRectT,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { type NinjaResult, NinjaSession, gadgetText, hintLine } from "./session";
import { NinjaAudio } from "./audio";
import { HIDDEN_PALETTE, type NinjaPose, mirrorRows, ninjaPalette, ninjaRows } from "./sprites";

const HUD_INTERVAL_MS = 120;
/** Camera magnification over the natural fit. */
const CAMERA_ZOOM = 2;

const C = cartridge("stickman-ninja");

/** Scene-local prop colours; the cartridge covers the game's identity. */
const ART = {
  sky: C.field,
  skyDeep: C.fieldDeep,
  star: VGA.silver,
  starDim: VGA.gray,
  moon: VGA.silver,
  moonCrater: VGA.gray,
  moonRim: MIX.silverLight,
  hillFar: MIX.deepNavy,
  hillNear: VGA.navy,
  pagoda: MIX.deepPurple,
  ground: MIX.brown,
  groundLip: VGA.gray,
  groundDeep: MIX.deepMaroon,
  crate: MIX.brown,
  crateLight: MIX.brownLight,
  crateDark: MIX.deepMaroon,
  lamp: VGA.yellow,
  lampDim: MIX.deepOlive,
  lampPole: VGA.gray,
  cone: VGA.yellow,
  coneAlert: VGA.red,
  guard: C.rival,
  guardAlert: VGA.yellow,
  guardDark: MIX.deepMaroon,
  ninja: VGA.cyan,
  rival: VGA.magenta,
  scarf: VGA.red,
  bush: MIX.deepGreen,
  bushLight: VGA.green,
  scroll: VGA.yellow,
  scrollPaper: VGA.white,
  scrollRibbon: VGA.red,
  coin: VGA.yellow,
  coinDark: VGA.olive,
  gate: VGA.red,
  gateDark: MIX.deepMaroon,
  gateReady: VGA.lime,
  smoke: VGA.silver,
  /* Edo town dressing: plaster walls, kawara roof tile, paper windows. */
  plaster: MIX.inkMuted,
  tile: VGA.black,
  tileEdge: VGA.gray,
  window: VGA.yellow,
  windowDim: MIX.deepOlive,
  stone: VGA.gray,
  stoneDark: MIX.inkMuted,
} as const;

interface Projection {
  s: number;
  ox: number;
  oy: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
  life: number;
  color: number;
  size: number;
  kind: "dust" | "spark" | "poof" | "conf";
  gravity: number;
}

interface HeldKeys {
  l: boolean;
  r: boolean;
  j: boolean;
  c: boolean;
  a: boolean;
  s1: boolean;
  s2: boolean;
  b: boolean;
}

export interface NinjaSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class StickmanNinjaScene extends Phaser.Scene {
  readonly session: NinjaSession;

  private readonly shell: GameShell;
  private readonly hooks: NinjaSceneHooks;
  private readonly audio = new NinjaAudio();

  private bgG: Phaser.GameObjects.Graphics | null = null;
  private townG: Phaser.GameObjects.Graphics | null = null;
  private worldG: Phaser.GameObjects.Graphics | null = null;
  private entityG: Phaser.GameObjects.Graphics | null = null;
  private bambooG: Phaser.GameObjects.Graphics | null = null;
  private frontG: Phaser.GameObjects.Graphics | null = null;
  private fxG: Phaser.GameObjects.Graphics | null = null;
  private countText: Phaser.GameObjects.Text | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private promptText: Phaser.GameObjects.Text | null = null;
  private hintText: Phaser.GameObjects.Text | null = null;
  private playerLabel: Phaser.GameObjects.Text | null = null;
  private rivalLabel: Phaser.GameObjects.Text | null = null;

  private projection: Projection = { s: 1, ox: 0, oy: 0 };
  private camX = 0;
  private bgKey = "";
  private townKey = "";
  private bambooKey = "";
  private reduced = false;
  private clockMs = 0;
  private hudAcc = 0;
  private readonly held: HeldKeys = { l: false, r: false, j: false, c: false, a: false, s1: false, s2: false, b: false };
  private taps = { j: 0, a: 0, s1: 0, s2: 0, b: 0 };
  private particles: Particle[] = [];
  private scarf: Array<{ x: number; y: number }> = [];
  private toast: { text: string; until: number } | null = null;
  private alarmUntil = 0;
  private padVisible = false;
  /** Brief freeze on a sword hit, for weight. */
  private hitStopT = 0;
  /** Per-seat animation cues: landing window, footstep accumulator, last ground state. */
  private readonly landT = new Map<number, number>();
  private readonly stepAcc = new Map<number, number>();
  private readonly wasOnGround = new Map<number, boolean>();
  /** World units visible at the current zoom, and the vertical camera. */
  private viewW = VIEW_W;
  private viewH = VIEW_H;
  private camY = 0;
  /** True when the zoom is close enough that the camera must follow vertically. */
  private followY = false;

  /** Level family and night mood, read from the current level definition. */
  private get archetype(): Archetype {
    return this.session.match.layout.def?.archetype ?? "street";
  }

  private get weather(): Weather {
    return this.session.match.layout.def?.weather ?? "clear";
  }

  constructor(shell: GameShell, hooks: NinjaSceneHooks) {
    super("stickman-ninja");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new NinjaSession({
      onEnd: (result) => this.showResult(result),
      onHud: () => this.updateHud(),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(ART.sky);
    this.bgG = this.add.graphics();
    this.townG = this.add.graphics();
    this.worldG = this.add.graphics();
    this.entityG = this.add.graphics();
    this.bambooG = this.add.graphics();
    this.frontG = this.add.graphics();
    this.fxG = this.add.graphics();
    this.reduced = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

    this.countText = this.add
      .text(0, 0, "", pixelTextStyle(32, hex(VGA.cyan), { family: "display" }))
      .setOrigin(0.5)
      .setAlpha(0);
    this.toastText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(VGA.black), { bold: true }))
      .setOrigin(0.5, 0)
      .setAlpha(0);
    this.promptText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(VGA.black), { bold: true }))
      .setOrigin(0.5)
      .setBackgroundColor("#c0c0c0")
      .setPadding(4, 2, 4, 2)
      .setAlpha(0);
    this.hintText = this.add
      .text(0, 0, "", { ...pixelTextStyle(12, hex(MIX.silverLight)), wordWrap: { width: 520 } })
      .setAlpha(0);
    this.playerLabel = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(ART.ninja), { bold: true }))
      .setOrigin(0.5, 1)
      .setBackgroundColor("#000000")
      .setPadding(3, 1, 3, 1)
      .setAlpha(0);
    this.rivalLabel = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(ART.rival), { bold: true }))
      .setOrigin(0.5, 1)
      .setBackgroundColor("#000000")
      .setPadding(3, 1, 3, 1)
      .setAlpha(0);

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);
    this.audio.muted = this.session.muted;
    this.layout();
    this.resetView();
    this.bindInput();
    this.updateHud();

    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.off("pointerdown", this.handlePointerDown, this);
      this.input.off("pointerup", this.handlePointerUp, this);
      this.input.off("pointerupoutside", this.handlePointerUp, this);
      this.input.keyboard?.off("keydown", this.handleKeyDown, this);
      this.input.keyboard?.off("keyup", this.handleKeyUp, this);
      window.removeEventListener("blur", this.handleBlur);
      this.audio.destroy();
    });
  }

  update(_time: number, delta: number): void {
    this.clockMs += delta;
    const dt = Math.min(0.05, delta / 1000);
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    this.pollPad(frozen);
    const stopping = this.hitStopT > 0;
    if (stopping) this.hitStopT = Math.max(0, this.hitStopT - dt);
    if (!frozen && !stopping) {
      this.session.advance(dt, this.collectInput());
      this.taps = { j: 0, a: 0, s1: 0, s2: 0, b: 0 };
      this.drainEvents();
    }
    this.updateParticles(dt);
    this.updateMotionCues(dt);
    this.updateCam(dt);
    this.render();
    this.updateToast();
    this.hudAcc += delta;
    if (this.hudAcc >= HUD_INTERVAL_MS) {
      this.hudAcc = 0;
      this.updateHud();
    }
  }

  /* ------------------------------ public API ------------------------------ */

  setPaused(_paused: boolean): void {
    /* The shell overlay freezes the sim through shell.isPaused(). */
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.session.restart();
    this.resetView();
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.session.newGame();
    this.resetView();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.session.next();
    this.resetView();
  }

  previousLevel(): void {
    this.shell.hideDialog("result");
    this.session.previous();
    this.resetView();
  }

  loadLevel(index: number): void {
    this.shell.hideDialog("levels");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("result");
    if (this.session.cheatGoTo(index)) this.resetView();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    return {
      level: session.levelIndex,
      hint: `Levels 1-${CAMPAIGN_LEVELS}, 101+ endless. Jumps are practice runs.`,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
  }

  applyCheat(key: CheatKey | CheatAction): void {
    const message = this.session.applyCheat(key);
    if (message) this.toastMsg(message);
    this.updateHud();
  }

  toggleHint(): void {
    this.session.toggleHint();
    this.updateHud();
  }

  toggleMode(): MatchKind {
    const mode = this.session.toggleMode();
    this.resetView();
    this.toastMsg(mode === "bot" ? "Mode: balapan vs bot" : "Mode: solo");
    this.updateHud();
    return mode;
  }

  toggleMute(): void {
    const muted = this.session.toggleMute();
    this.audio.muted = muted;
    this.toastMsg(muted ? "Sound off" : "Sound on");
  }

  cheatState(): CheatState {
    return this.session.cheatState();
  }

  cheatActive(): boolean {
    return this.session.cheatActive();
  }

  private resetView(): void {
    const me = this.session.racer;
    const width = this.session.match.layout.W;
    this.camX = me ? clamp(me.x - this.viewW * 0.42, 0, Math.max(0, width - this.viewW)) : 0;
    this.camY = me ? clamp(me.y - this.viewH * 0.72, 0, Math.max(0, VIEW_H - this.viewH)) : 0;
    this.bgKey = "";
    this.townKey = "";
    this.bambooKey = "";
    this.scarf = [];
    this.particles = [];
  }

  /* -------------------------------- input -------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKeyDown, this);
    this.input.keyboard?.on("keyup", this.handleKeyUp, this);
    this.input.on("pointerdown", this.handlePointerDown, this);
    this.input.on("pointerup", this.handlePointerUp, this);
    this.input.on("pointerupoutside", this.handlePointerUp, this);
    this.input.mouse?.disableContextMenu();
    window.addEventListener("blur", this.handleBlur);
  }

  private readonly handleBlur = (): void => {
    this.held.l = false;
    this.held.r = false;
    this.held.j = false;
    this.held.c = false;
    this.held.a = false;
    this.held.s1 = false;
    this.held.s2 = false;
    this.held.b = false;
  };

  private readonly handlePointerDown = (pointer: Phaser.Input.Pointer): void => {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (pointer.rightButtonDown()) this.held.b = true;
    else this.held.a = true;
  };

  private readonly handlePointerUp = (): void => {
    this.held.j = false;
    this.held.a = false;
    this.held.b = false;
  };

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (this.shell.isDialogOpen()) {
      if (event.repeat) return;
      if (event.code === "KeyH") {
        event.preventDefault();
        this.toggleHelp();
      } else if (event.code === "KeyC") {
        event.preventDefault();
        this.toggleCheats();
      }
      return;
    }
    switch (event.code) {
      case "ArrowLeft":
      case "KeyA":
        this.held.l = true;
        event.preventDefault();
        return;
      case "ArrowRight":
      case "KeyD":
        this.held.r = true;
        event.preventDefault();
        return;
      case "ArrowUp":
      case "KeyW":
      case "Space":
        this.held.j = true;
        event.preventDefault();
        return;
      case "ArrowDown":
      case "KeyS":
        this.held.c = true;
        event.preventDefault();
        return;
      case "KeyE":
      case "KeyJ":
        this.held.a = true;
        event.preventDefault();
        return;
      case "Digit1":
      case "Numpad1":
        this.held.s1 = true;
        event.preventDefault();
        return;
      case "Digit2":
      case "Numpad2":
        this.held.s2 = true;
        event.preventDefault();
        return;
      case "KeyK":
        this.held.b = true;
        event.preventDefault();
        return;
      default:
        break;
    }
    if (event.repeat) return;
    if (event.code === "KeyH") {
      event.preventDefault();
      this.toggleHelp();
    } else if (event.code === "KeyC") {
      event.preventDefault();
      this.toggleCheats();
    } else if (event.code === "KeyR") {
      if (!this.shell.isDialogOpen()) {
        event.preventDefault();
        this.restartLevel();
      }
    } else if (event.code === "KeyI") {
      event.preventDefault();
      this.toggleHint();
    } else if (event.code === "KeyM") {
      event.preventDefault();
      this.toggleMute();
    } else if (event.code === "BracketLeft") {
      event.preventDefault();
      this.previousLevel();
    } else if (event.code === "BracketRight") {
      event.preventDefault();
      this.nextLevel();
    } else if (event.code === "Enter") {
      if (this.shell.isDialogOpen()) return;
      event.preventDefault();
      if (this.session.match.phase === "end") {
        if (this.session.match.winner === 0) this.nextLevel();
        else this.restartLevel();
      }
    }
  };

  private readonly handleKeyUp = (event: KeyboardEvent): void => {
    switch (event.code) {
      case "ArrowLeft":
      case "KeyA":
        this.held.l = false;
        break;
      case "ArrowRight":
      case "KeyD":
        this.held.r = false;
        break;
      case "ArrowUp":
      case "KeyW":
      case "Space":
        this.held.j = false;
        break;
      case "ArrowDown":
      case "KeyS":
        this.held.c = false;
        break;
      case "KeyE":
      case "KeyJ":
        this.held.a = false;
        break;
      case "Digit1":
      case "Numpad1":
        this.held.s1 = false;
        break;
      case "Digit2":
      case "Numpad2":
        this.held.s2 = false;
        break;
      case "KeyK":
        this.held.b = false;
        break;
      default:
        break;
    }
  };

  private pollPad(frozen: boolean): void {
    // Always drain the edge queue so a press made behind a dialog/pause does
    // not fire later, when the game resumes.
    const jump = this.shell.consumePress(0, "jump");
    const action = this.shell.consumePress(0, "action");
    const smoke = this.shell.consumePress(0, "smoke");
    const stone = this.shell.consumePress(0, "stone");
    const hint = this.shell.consumePress(0, "hint");
    const bow = this.shell.consumePress(0, "bow");
    if (frozen) return;
    if (jump) this.taps.j += 1;
    if (action) this.taps.a += 1;
    if (smoke) this.taps.s1 += 1;
    if (stone) this.taps.s2 += 1;
    if (bow) this.taps.b += 1;
    if (hint) this.toggleHint();
  }

  private collectInput(): InputState {
    return {
      l: this.held.l || this.shell.isControlDown(0, "left"),
      r: this.held.r || this.shell.isControlDown(0, "right"),
      j: this.held.j || this.taps.j > 0 || this.shell.isControlDown(0, "up"),
      c: this.held.c || this.shell.isControlDown(0, "down") || this.shell.isControlDown(0, "crouch"),
      a: this.held.a || this.taps.a > 0,
      s1: this.held.s1 || this.taps.s1 > 0,
      s2: this.held.s2 || this.taps.s2 > 0,
      b: this.held.b || this.taps.b > 0,
      aimX: (this.input.activePointer.x - this.projection.ox) / this.projection.s + this.camX,
      aimY: (this.input.activePointer.y - this.projection.oy) / this.projection.s,
    };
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

  /* -------------------------------- layout -------------------------------- */

  private readonly layout = (): void => {
    const width = this.scale.width;
    const height = this.scale.height;
    // Whole-pixel scale above 1x, doubled for a closer camera. Below 1x the
    // fraction is unavoidable on small screens.
    const raw = Math.min(width / VIEW_W, height / VIEW_H) * CAMERA_ZOOM;
    const s = Math.max(0.2, integerScale(raw) || raw);
    this.viewW = width / s;
    this.viewH = height / s;
    this.followY = this.viewH < VIEW_H - 1;
    // When the whole design height fits, keep it centred; otherwise the
    // vertical camera below owns the offset.
    const baseOy = this.followY ? 0 : Math.round((height - Math.min(this.viewH, VIEW_H) * s) / 2);
    this.projection = { s, ox: 0, oy: baseOy };
    this.bgKey = "";
    this.townKey = "";
    this.bambooKey = "";
    this.camX = clamp(this.camX, 0, Math.max(0, this.session.match.layout.W - this.viewW));
    this.camY = clamp(this.camY, 0, Math.max(0, VIEW_H - this.viewH));
  };

  private sx(x: number): number {
    return (x - this.camX) * this.projection.s + this.projection.ox;
  }

  private sy(y: number): number {
    return y * this.projection.s + this.projection.oy;
  }

  private ss(value: number): number {
    return value * this.projection.s;
  }

  private updateCam(dt: number): void {
    const me = this.session.racer;
    const width = this.session.match.layout.W;
    const target = me ? clamp(me.x - this.viewW * 0.42 + me.face * 50, 0, Math.max(0, width - this.viewW)) : 0;
    this.camX = lerp(this.camX, target, Math.min(1, dt * 8));
    // Vertical follow keeps every floor reachable while the camera is close.
    if (me && this.followY) {
      const targetY = clamp(me.y - this.viewH * 0.72, 0, Math.max(0, VIEW_H - this.viewH));
      this.camY = lerp(this.camY, targetY, Math.min(1, dt * 8));
    } else {
      this.camY = 0;
    }
    this.projection.oy = Math.round(-this.camY * this.projection.s);
  }

  /* ---------------------------------- HUD ---------------------------------- */

  private updateHud(): void {
    const match = this.session.match;
    const me = match.racers[0];
    const level = this.session.levelIndex;
    this.shell.setChip("level", `${level}${level > 100 ? " \u221e" : `/${CAMPAIGN_LEVELS}`}`);
    this.shell.setChip("time", `${match.t.toFixed(1)}s`);
    this.shell.setChip("scroll", match.scrollTaken < 0 ? "belum" : match.scrollTaken === 0 ? "dibawamu" : "dibawa lawan");
    this.shell.setChip("alarm", `${me?.alarms ?? 0}/${ALARM_MAX}`);
    this.shell.setChip("gadgets", gadgetText(me, this.session.cheats.gad));
    this.shell.setChip("best", this.session.bestScore ? String(this.session.bestScore) : "\u2014");
    this.shell.setChip("status", this.statusText());
  }

  private statusText(): string {
    const match = this.session.match;
    const suffix = this.session.cheatActive() ? " \u00b7 CHEAT" : "";
    if (match.phase === "count") return "Bersiap" + suffix;
    if (match.phase === "end") {
      const won = match.winner === 0;
      return (won ? "Menang" : match.winner === -1 ? "Gagal" : "Kalah") + suffix;
    }
    if (match.racers[0]?.scroll) return "Ke gerbang!" + suffix;
    return (this.session.mode === "bot" ? "Balapan" : "Menyelinap") + suffix;
  }

  private showResult(result: NinjaResult): void {
    this.updateHud();
    if (!result.won) this.audio.lose();
    const title = result.won ? "Misi Selesai!" : "Misi Gagal";
    const lines = [
      `Level ${result.level}${result.endless ? " (Endless)" : `/${CAMPAIGN_LEVELS}`}`,
      result.won ? "Gulungan aman dan gerbang tercapai." : "Alarm habis atau kalah balapan.",
      `Waktu ${result.time.toFixed(1)}s \u00b7 Skor ${result.score} (${result.rank})`,
      `Takedown ${result.takedowns} \u00b7 Koin ${result.coins} \u00b7 Alarm ${result.alarms}/${ALARM_MAX}`,
    ];
    if (result.cheated) lines.push("Cheat aktif \u2014 skor tidak disimpan.");
    else if (result.best) lines.push(`Rekor baru: ${result.bestScore}!`);
    else lines.push(`Rekor: ${result.bestScore || "\u2014"}`);
    if (result.campaignComplete) lines.push("Campaign selesai! Level 101+ endless terbuka.");

    const actions: DialogAction[] = [];
    if (result.won) {
      actions.push({
        label: result.level >= CAMPAIGN_LEVELS ? "Mulai endless" : "Level berikutnya",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
      actions.push({ label: "Ulangi level", onClick: () => this.restartLevel() });
    } else {
      actions.push({ label: "Coba lagi", variant: "primary", onClick: () => this.restartLevel() });
    }

    this.shell.showDialog("result", {
      title,
      wide: true,
      body: h("div", {}, ...lines.map((line) => h("p", { text: line }))),
      actions,
    });
  }

  /* ------------------------------- particles ------------------------------- */

  private addParticle(p: Particle): void {
    this.particles.push(p);
    if (this.particles.length > 240) this.particles.splice(0, this.particles.length - 240);
  }

  private burst(x: number, y: number, count: number, color: number, speed: number, kind: Particle["kind"]): void {
    const n = this.reduced ? Math.min(count, 3) : count;
    for (let i = 0; i < n; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const v = speed * (0.4 + Math.random());
      this.addParticle({
        x,
        y,
        vx: Math.cos(angle) * v,
        vy: Math.sin(angle) * v - 30,
        t: 0,
        life: 0.4 + Math.random() * 0.4,
        color,
        size: 2 + Math.random() * 3,
        kind,
        gravity: kind === "conf" ? 300 : kind === "spark" ? 0 : 500,
      });
    }
  }

  private confetti(x: number, y: number): void {
    const colors = [VGA.cyan, VGA.yellow, VGA.lime, VGA.red, VGA.magenta];
    const n = this.reduced ? 12 : 60;
    for (let i = 0; i < n; i += 1) {
      this.addParticle({
        x,
        y,
        vx: (Math.random() - 0.5) * 320,
        vy: -120 - Math.random() * 260,
        t: 0,
        life: 1 + Math.random(),
        color: colors[i % colors.length] ?? 0xe2e8f0,
        size: 3 + Math.random() * 3,
        kind: "conf",
        gravity: 300,
      });
    }
  }

  private updateParticles(dt: number): void {
    for (const p of this.particles) {
      p.t += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.gravity * dt;
    }
    this.particles = this.particles.filter((p) => p.t < p.life && p.y < VIEW_H + 80);
  }

  /** Landing dust and footstep puffs, derived from the racer's own motion. */
  private updateMotionCues(dt: number): void {
    for (const r of this.session.match.racers) {
      if (!r) continue;
      const was = this.wasOnGround.get(r.seat) ?? true;
      if (!was && r.onGround) {
        this.landT.set(r.seat, 0.12);
        this.burst(r.x, r.y, 5, VGA.gray, 30, "dust");
      } else {
        this.landT.set(r.seat, Math.max(0, (this.landT.get(r.seat) ?? 0) - dt));
      }
      this.wasOnGround.set(r.seat, r.onGround);
      if (r.onGround && Math.abs(r.vx) > 60 && !r.crouch) {
        const acc = (this.stepAcc.get(r.seat) ?? 0) + dt;
        if (acc > 0.16) {
          this.stepAcc.set(r.seat, 0);
          this.burst(r.x, r.y, 2, VGA.gray, 20, "dust");
        } else {
          this.stepAcc.set(r.seat, acc);
        }
      } else {
        this.stepAcc.set(r.seat, 0);
      }
    }
  }

  private drainEvents(): void {
    const match = this.session.match;
    for (const fx of match.fx.splice(0)) this.spawnFx(fx);
    for (const text of match.events.splice(0)) this.toastMsg(text);
  }

  private spawnFx(fx: MatchFx): void {
    switch (fx.kind) {
      case "coin":
        this.burst(fx.x, fx.y, 5, VGA.yellow, 50, "spark");
        this.audio.coin();
        break;
      case "scroll":
        this.burst(fx.x, fx.y, 12, VGA.yellow, 70, "spark");
        this.audio.scroll();
        break;
      case "checkpoint":
        this.audio.checkpoint();
        break;
      case "poof":
        this.burst(fx.x, fx.y, 12, VGA.red, 80, "poof");
        this.audio.ko();
        break;
      case "alarm":
        this.alarmUntil = this.clockMs + 900;
        this.burst(fx.x, fx.y, 14, VGA.red, 90, "poof");
        this.audio.alarm();
        break;
      case "confetti":
        this.confetti(fx.x, fx.y);
        this.audio.win();
        break;
      case "jump":
        this.burst(fx.x, fx.y, 5, VGA.gray, 40, "dust");
        this.audio.jump();
        break;
      case "double-jump":
        this.burst(fx.x, fx.y, 6, VGA.cyan, 50, "dust");
        this.audio.doubleJump();
        break;
      case "smoke":
        this.burst(fx.x, fx.y, 10, VGA.silver, 70, "poof");
        this.audio.smoke();
        break;
      case "stone":
        this.audio.stone();
        break;
      case "swing":
        this.audio.swing();
        break;
      case "block":
        this.audio.block();
        this.burst(fx.x, fx.y, 6, VGA.silver, 40, "spark");
        break;
      case "spark":
        this.audio.hit();
        this.hitStopT = this.reduced ? 0 : 0.04;
        this.burst(fx.x, fx.y, 4, VGA.yellow, 40, "spark");
        break;
      case "dust":
      default:
        this.burst(fx.x, fx.y, 4, VGA.gray, 35, "dust");
        break;
    }
  }

  /* -------------------------------- render -------------------------------- */

  private render(): void {
    this.drawBackground();
    this.drawTown();
    this.drawWorld();
    this.drawEntities();
    this.drawBamboo();
    this.drawFront();
    this.drawParticles();
    this.drawTexts();
  }

  /**
   * Sky layer: three flat night bands with dithered seams, a stepped moon and
   * three sizes of stars. Cached against the canvas size only; the celestial
   * bodies stay put while the terrain scrolls beneath them.
   */
  private drawBackground(): void {
    const g = this.bgG;
    if (!g) return;
    const width = this.scale.width;
    const height = this.scale.height;
    const weather = this.weather;
    const key = `${width}x${height}|${this.projection.s.toFixed(3)}|${this.projection.oy}|${weather}`;
    if (key === this.bgKey) return;
    this.bgKey = key;
    g.clear();

    const { s, ox, oy } = this.projection;
    const T = this.clockMs / 1000;
    const horizon = Math.round(oy + GROUND_Y * s);
    const seam = Math.max(0, Math.min(height, horizon) - Math.round(26 * s));
    const seamH = Math.max(0, Math.min(height - seam, Math.round(22 * s)));

    // Night field: flat bands joined by a dithered seam, never a gradient.
    pixelRect(g, 0, 0, width, seam, ART.sky);
    ditherFill(g, 0, seam, width, seamH, ART.sky, ART.skyDeep, DITHER.check50, 4);
    pixelRect(g, 0, seam + seamH, width, Math.max(0, height - seam - seamH), ART.skyDeep);

    // Stars: three size classes. Only the brightest blink, in two-frame steps.
    for (const star of this.session.match.layout.stars) {
      const x = Math.round(ox + star[0] * s);
      const y = Math.round(oy + star[1] * s);
      const kind = star[2] > 5.4 ? 2 : star[2] > 3.6 ? 1 : 0;
      // Mist hides the faint stars, rain thins everything.
      if (weather === "mist" && kind < 2) continue;
      if (weather === "rain" && kind === 0) continue;
      if (kind === 2 && !this.reduced && Math.floor(T * 2 + star[2]) % 4 === 0) continue;
      if (kind === 0) {
        pixelRect(g, x, y, 1, 1, ART.starDim);
      } else if (kind === 1) {
        pixelRect(g, x, y, 2, 2, ART.starDim);
      } else {
        pixelRect(g, x, y, 2, 2, ART.star);
        pixelRect(g, x - 3, y, 8, 1, ART.starDim);
        pixelRect(g, x, y - 3, 1, 8, ART.starDim);
      }
    }

    // Mist veil: two dithered bands, drawn before the moon so it still reads.
    if (weather === "mist") {
      ditherFill(g, 0, Math.round(oy + 84 * s), width, Math.max(8, Math.round(30 * s)), ART.sky, MIX.inkMuted, DITHER.check25, 4);
      ditherFill(g, 0, horizon - Math.round(74 * s), width, Math.max(8, Math.round(44 * s)), ART.sky, MIX.inkMuted, DITHER.check25, 4);
    }

    this.drawMoon(g);
  }

  /** Stepped moon: one-pixel rim, crater steps and a dithered terminator. */
  private drawMoon(g: Phaser.GameObjects.Graphics): void {
    const { s, ox, oy } = this.projection;
    const mx = Math.round(ox + (VIEW_W - 140) * s);
    const my = Math.round(oy + 82 * s);
    const mr = Math.max(10, Math.round(28 * s));

    // Sparse halo: a light-source cue, capped at two dither rings.
    ditherEllipse(g, mx, my, mr + Math.round(10 * s), mr + Math.round(10 * s), ART.moonCrater, { cellX: 4, cellY: 4 });
    ditherEllipse(g, mx, my, mr + Math.round(18 * s), mr + Math.round(18 * s), ART.moonCrater, { cellX: 4, cellY: 4 });

    for (let dy = -mr; dy <= mr; dy += 1) {
      const span = Math.floor(mr * Math.sqrt(Math.max(0, 1 - (dy * dy) / (mr * mr))));
      if (span <= 0) continue;
      pixelRect(g, mx - span, my + dy, span * 2 + 1, 1, ART.moon);
    }
    // Craters sit on the lit side.
    pixelEllipse(g, mx - Math.round(mr * 0.4), my - Math.round(mr * 0.3), Math.max(2, Math.round(mr * 0.3)), Math.max(2, Math.round(mr * 0.24)), ART.moonCrater);
    pixelEllipse(g, mx + Math.round(mr * 0.34), my + Math.round(mr * 0.34), Math.max(1, Math.round(mr * 0.2)), Math.max(1, Math.round(mr * 0.16)), ART.moonCrater);
    pixelEllipse(g, mx + Math.round(mr * 0.1), my - Math.round(mr * 0.55), Math.max(1, Math.round(mr * 0.12)), Math.max(1, Math.round(mr * 0.1)), ART.moonCrater);
    // Terminator: a dithered shadow band hugging the lower-right edge.
    for (let dy = -mr; dy <= mr; dy += 1) {
      const span = Math.floor(mr * Math.sqrt(Math.max(0, 1 - (dy * dy) / (mr * mr))));
      const phase = (dy + mr) / (2 * mr);
      const depth = Math.round(span * phase * 0.55);
      for (let dx = span - depth; dx <= span; dx += 1) {
        if (((dx + dy) & 1) !== 0) continue;
        pixelRect(g, mx + dx, my + dy, 1, 1, ART.moonCrater);
      }
    }
    // Rim light only on the upper-left arc.
    for (let dy = -mr; dy <= 0; dy += 1) {
      const span = Math.floor(mr * Math.sqrt(Math.max(0, 1 - (dy * dy) / (mr * mr))));
      pixelRect(g, mx - span, my + dy, 2, 1, ART.moonRim);
    }
  }

  /**
   * Backdrop layer: far ridge, Edo machiya rows and pagoda towers. Cached per
   * four-pixel camera bucket so slow parallax does not redraw every frame.
   */
  private drawTown(): void {
    const g = this.townG;
    if (!g) return;
    const { s, ox, oy } = this.projection;
    const key = `${Math.floor(this.camX / 4)}|${s.toFixed(3)}|${ox}|${oy}`;
    if (key === this.townKey) return;
    this.townKey = key;
    g.clear();

    const width = this.scale.width;
    const layout = this.session.match.layout;
    const base = Math.round(oy + GROUND_Y * s);

    // Far ridge: one value step darker than the town, no bright lip.
    const hills = layout.hills;
    for (let i = 0; i < hills.length; i += 1) {
      const hill = hills[i];
      const next = hills[(i + 1) % hills.length];
      if (!hill) continue;
      const x0 = Math.round(ox + (hill[0] - this.camX * 0.08) * s);
      const x1 = Math.round(ox + ((next?.[0] ?? hill[0] + 170) - this.camX * 0.08) * s);
      if (x1 < -20 || x0 > width + 20) continue;
      const top = Math.round((oy + (GROUND_Y - 96 - hill[1] * 0.8) * s) / 8) * 8;
      if (top >= base) continue;
      pixelRect(g, x0, top, Math.max(2, x1 - x0), base - top, ART.hillFar);
      pixelRect(g, x0, top, Math.max(2, x1 - x0), 1, ART.hillNear);
    }

    // Tall temple facade: the level reads as layered interiors, not a strip.
    const archetype = this.archetype;
    if (archetype === "forest") {
      this.drawGrove(g, layout, base, width);
      return;
    }
    this.drawTempleWall(g, layout, base, width);

    if (archetype === "castle") this.drawCastleBanners(g, layout, width);

    // Mid catwalks: a third tier between the facade and the street, with
    // railings, struts and hanging lanterns.
    const catScroll = this.camX * 0.6;
    const catStep = 520;
    const catStart = Math.floor((catScroll - catStep) / catStep) * catStep;
    for (let wx = catStart; wx < catScroll + VIEW_W + catStep; wx += catStep) {
      const index = Math.floor(wx / catStep);
      const rr2 = mulberry32((layout.seed ^ Math.imul(index + 7, 0x9e3779b1)) >>> 0);
      if (rr2() < 0.4) continue;
      const x = Math.round(ox + (wx - catScroll) * s);
      if (x < -240 || x > width + 240) continue;
      const w = Math.round((120 + rr2() * 120) * s);
      const y = Math.round(oy + (150 + rr2() * 90) * s);
      const deck = Math.max(2, Math.round(3 * s));
      const railH = Math.max(6, Math.round(10 * s));
      // Deck and railing.
      pixelRect(g, x, y, w, deck, ART.crateDark);
      pixelRect(g, x, y, w, 1, ART.crate);
      for (let rx = x + 2; rx < x + w - 2; rx += Math.max(6, Math.round(10 * s))) {
        pixelRect(g, rx, y - railH, 1, railH, ART.crateDark);
      }
      pixelRect(g, x, y - railH, w, 1, ART.crateDark);
      // Struts up into the facade.
      pixelRect(g, x + Math.round(6 * s), y + deck, 1, Math.round(12 * s), ART.crateDark);
      pixelRect(g, x + w - Math.round(6 * s), y + deck, 1, Math.round(12 * s), ART.crateDark);
      // Hanging chochin below the deck.
      const lx = x + Math.round(w * (0.3 + rr2() * 0.4));
      pixelRect(g, lx, y + deck, 1, Math.round(6 * s), ART.crateDark);
      pixelRect(g, lx - Math.round(2 * s), y + deck + Math.round(6 * s), Math.max(3, Math.round(4 * s)), Math.max(4, Math.round(5 * s)), ART.lampDim);
      pixelRect(g, lx - 1, y + deck + Math.round(7 * s), 2, 2, ART.lamp);
    }
  }

  /** Tall temple facade behind the street: beams, bays and window openings. */
  private drawTempleWall(g: Phaser.GameObjects.Graphics, layout: LevelLayout, base: number, width: number): void {
    const { s, ox } = this.projection;
    const top = Math.round(this.projection.oy + 118 * s);
    if (base - top < 40) return;
    const scroll = this.camX * 0.2;
    const bay = 220;
    const first = Math.floor((scroll - bay) / bay) * bay;
    for (let wx = first; wx < scroll + VIEW_W + bay; wx += bay) {
      const index = Math.floor(wx / bay);
      const rr = mulberry32((layout.seed ^ Math.imul(index + 3, 0x85ebca6b)) >>> 0);
      const x = Math.round(ox + (wx - scroll) * s);
      const bx = Math.round(ox + (wx + bay - scroll) * s);
      if (bx < -40 || x > width + 40) continue;
      const w = Math.max(4, bx - x);
      const post = Math.max(2, Math.round(5 * s));
      // Background stays dark and quiet: silhouette first, detail second.
      pixelRect(g, x, top, post, base - top, VGA.black);
      pixelRect(g, x, top, 1, base - top, MIX.deepNavy);
      if (index % 3 === 0) {
        // Window bay: open lattice, sky and moon read through the holes.
        const wy = top + Math.round(26 * s);
        const wh = Math.max(20, Math.round(96 * s));
        pixelRect(g, x + post, wy, w - post, 2, VGA.black);
        pixelRect(g, x + post, wy + wh, w - post, 2, VGA.black);
        for (let lx = x + post + 8; lx < x + w - 4; lx += Math.max(6, Math.round(14 * s))) {
          pixelRect(g, lx, wy, 1, wh, VGA.black);
        }
        for (let ly = wy + 10; ly < wy + wh; ly += Math.max(8, Math.round(16 * s))) {
          pixelRect(g, x + post, ly, w - post, 1, VGA.black);
        }
        if (rr() < 0.5) {
          pixelRect(g, x + post + 6, wy + Math.round(wh * 0.5), Math.max(6, Math.round(w * 0.25)), Math.max(4, Math.round(wh * 0.22)), ART.windowDim);
        }
      } else {
        // Shoji bay: dark paper grid with one small warm square.
        const py = top + Math.round(30 * s);
        const ph = Math.max(20, base - py - Math.round(6 * s));
        pixelRect(g, x + post, py, w - post, ph, MIX.deepNavy);
        for (let lx = x + post + 10; lx < x + w - 4; lx += Math.max(8, Math.round(16 * s))) {
          pixelRect(g, lx, py, 1, ph, VGA.black);
        }
        for (let ly = py + 12; ly < base - 6; ly += Math.max(10, Math.round(18 * s))) {
          pixelRect(g, x + post, ly, w - post, 1, VGA.black);
        }
        pixelRect(
          g,
          x + Math.round((w - post) * 0.22),
          py + Math.round(ph * 0.4),
          Math.max(4, Math.round(12 * s)),
          Math.max(3, Math.round(7 * s)),
          ART.windowDim,
        );
      }
    }
    // Long beams tie the facade together at three heights.
    for (let level = 0; level < 3; level += 1) {
      const by = top + Math.round((base - top) * (0.16 + level * 0.28));
      pixelRect(g, 0, by, width, Math.max(2, Math.round(3 * s)), VGA.black);
      pixelRect(g, 0, by, width, 1, MIX.deepNavy);
    }
    // Eave at the top edge.
    pixelRect(g, 0, top - Math.max(2, Math.round(4 * s)), width, Math.max(2, Math.round(4 * s)), VGA.black);
    pixelRect(g, 0, top - Math.max(2, Math.round(4 * s)), width, 1, MIX.deepNavy);
  }

  /** Bamboo grove backdrop for forest levels: two parallax layers of stalks. */
  private drawGrove(g: Phaser.GameObjects.Graphics, layout: LevelLayout, base: number, width: number): void {
    const { s, ox, oy } = this.projection;
    const layers = [
      { par: 0.16, step: 56, col: MIX.deepGreen, rim: VGA.green, tall: 150 },
      { par: 0.42, step: 38, col: MIX.deepGreen, rim: MIX.deepGreen, tall: 210 },
    ];
    for (const layer of layers) {
      const scroll = this.camX * layer.par;
      const first = Math.floor((scroll - layer.step) / layer.step) * layer.step;
      for (let wx = first; wx < scroll + VIEW_W + layer.step; wx += layer.step) {
        const index = Math.floor(wx / layer.step);
        const rr = mulberry32((layout.seed ^ Math.imul(index + 11, 0x9e3779b1)) >>> 0);
        const x = Math.round(ox + (wx - scroll) * s);
        if (x < -30 || x > width + 30) continue;
        const top = Math.round(base - layer.tall * (0.6 + rr() * 0.6) * s);
        const wStalk = Math.max(1, Math.round((layer.par < 0.3 ? 2 : 3) * s));
        pixelRect(g, x, top, wStalk, base - top, layer.col);
        pixelRect(g, x, top, 1, base - top, layer.rim);
        for (let ny = top + Math.round(22 * s); ny < base; ny += Math.round(36 * s)) {
          pixelRect(g, x - 1, ny, wStalk + 2, 1, VGA.black);
        }
        // Leaf fan on a few nodes.
        for (let lf = 0; lf < 3; lf += 1) {
          const ly = top + Math.round((8 + lf * 26) * s);
          const ld = rr() < 0.5 ? -1 : 1;
          const lx = ld > 0 ? x + wStalk : x - Math.round(7 * s);
          pixelRect(g, lx, ly, Math.round(7 * s), 1, layer.col);
          pixelRect(g, ld > 0 ? lx + Math.round(7 * s) : lx, ly - Math.round(3 * s), 1, Math.round(3 * s), layer.col);
        }
      }
    }
    // Dark canopy across the top.
    ditherFill(g, 0, Math.round(oy + 10 * s), width, Math.max(10, Math.round(46 * s)), ART.sky, VGA.black, DITHER.check50, 4);
  }

  /** Hanging war banners for castle levels. */
  private drawCastleBanners(g: Phaser.GameObjects.Graphics, layout: LevelLayout, width: number): void {
    const { s, ox, oy } = this.projection;
    const scroll = this.camX * 0.35;
    const step = 300;
    const first = Math.floor((scroll - step) / step) * step;
    const top = Math.round(oy + 150 * s);
    for (let wx = first; wx < scroll + VIEW_W + step; wx += step) {
      const index = Math.floor(wx / step);
      const rr = mulberry32((layout.seed ^ Math.imul(index + 5, 0x27d4eb2d)) >>> 0);
      if (rr() < 0.35) continue;
      const x = Math.round(ox + (wx - scroll) * s);
      if (x < -20 || x > width + 20) continue;
      const h = Math.round((30 + rr() * 22) * s);
      pixelRect(g, x, top, Math.max(6, Math.round(10 * s)), h, ART.gateDark);
      pixelRect(g, x + Math.round(2 * s), top + Math.round(6 * s), Math.max(3, Math.round(6 * s)), Math.max(3, Math.round(6 * s)), ART.windowDim);
      pixelRect(g, x, top, Math.max(6, Math.round(10 * s)), 1, ART.gate);
      pixelRect(g, x + Math.round(4 * s), top - Math.round(4 * s), 1, Math.round(4 * s), ART.crateDark);
    }
  }

  private drawWorld(): void {
    const g = this.worldG;
    if (!g) return;
    g.clear();
    const layout = this.session.match.layout;
    const s = this.projection.s;
    const screenW = this.scale.width;
    const T = this.clockMs / 1000;
    const groundY = Math.round(this.sy(GROUND_Y));
    const bottom = Math.round(this.scale.height);

    // Interior scaffolding: wooden posts, ladders and hanging platforms in the
    // style of a 2.5D stealth stage, kept dim so they stay backdrop.
    this.drawScaffolds(g, layout, groundY, screenW);
    this.drawRooms(g, layout, groundY, screenW);

    // Castle keep behind the goal gate: the silhouette the level ends on.
    this.drawCastle(g, layout.gate.x - 230);

    // Lamps: paper lantern, stepped halo and a pool of warm light on the path.
    for (const lamp of layout.lamps) {
      const x = Math.round(this.sx(lamp.x + 12));
      if (x < -140 || x > screenW + 140) continue;
      const y = Math.round(this.sy(GROUND_Y - 70));
      const flicker = this.reduced ? 1 : 1 + (Math.floor(T * 6 + lamp.x) % 5 === 0 ? 0.03 : 0);
      const radius = Math.max(8, Math.round(this.ss(Math.min(lamp.r, 36) * flicker)));
      // Halo: fine-grained dither, two steps only. Never a solid checkerball.
      ditherEllipse(g, x, y, radius, radius, ART.lampDim, { cellX: 2, cellY: 2 });
      ditherEllipse(g, x, y, Math.round(radius * 0.5), Math.round(radius * 0.5), ART.lamp, { cellX: 2, cellY: 2 });
      pixelEllipse(g, x, y, Math.max(2, Math.round(radius * 0.2)), Math.max(2, Math.round(radius * 0.2)), VGA.white);
      // Warm pool directly under the lantern on the path.
      ditherEllipse(g, x, groundY, Math.round(radius * 0.55), Math.max(2, Math.round(radius * 0.1)), ART.lampDim, { cellX: 2, cellY: 2 });
      pixelLine(g, x, y, x, groundY, ART.lampPole, Math.max(1, Math.round(2 * s)));
      // Chochin: ribbed paper body with a dark cap and a white core.
      const lw = Math.max(4, Math.round(4 * s));
      const lh = Math.max(6, Math.round(10 * s));
      pixelRect(g, x - lw, y - Math.round(lh / 2), lw * 2, lh, ART.lamp);
      pixelRect(g, x - lw, y - Math.round(lh / 2), lw * 2, 1, MIX.deepOlive);
      pixelRect(g, x - lw, y + Math.round(lh / 2) - 1, lw * 2, 1, MIX.deepOlive);
      pixelRect(g, x - lw, y - 1, 1, 2, MIX.deepOlive);
      pixelRect(g, x + lw - 1, y - 1, 1, 2, MIX.deepOlive);
      pixelRect(g, x - 1, y - 1, 2, 2, VGA.white);
      pixelRect(g, x - Math.round(lw / 2), y - Math.round(lh / 2) - 2, Math.max(2, lw), 2, MIX.deepOlive);
    }

    // Ground: terraced stone face, full canvas height, with open cliff edges.
    for (let gi = 0; gi < layout.grounds.length; gi += 1) {
      const ground = layout.grounds[gi];
      if (!ground) continue;
      const x0 = Math.round(this.sx(ground[0]));
      const x1 = Math.round(this.sx(ground[1]));
      if (x1 < -60 || x0 > screenW + 60) continue;
      const gh = Math.max(0, bottom - groundY);
      if (gh <= 0) continue;
      pixelRect(g, x0, groundY, x1 - x0, gh, ART.ground);
      // Moonlit lip, a seam, then a stone face that fades into the dark.
      pixelRect(g, x0, groundY, x1 - x0, 1, ART.groundLip);
      pixelRect(g, x0, groundY + 1, x1 - x0, 1, MIX.inkMuted);
      ditherFill(g, x0, groundY + 2, x1 - x0, Math.min(14, gh - 2), ART.ground, ART.groundDeep, DITHER.check25, 4);
      for (let jx = x0 + 24; jx < x1 - 4; jx += 32) {
        pixelRect(g, jx, groundY + 4, 1, Math.min(10, gh - 4), ART.groundDeep);
        pixelRect(g, jx + 8, groundY + 12, 1, Math.min(4, gh - 12), ART.groundDeep);
      }
      for (let gx = x0 + 12; gx < x1 - 4; gx += 56) {
        const tall = (((gx + gi * 7) / 56) | 0) % 3 === 0 ? 4 : 2;
        pixelRect(g, gx, groundY - tall, 1, tall, ART.bushLight);
        pixelRect(g, gx + 2, groundY - Math.max(1, tall - 1), 1, Math.max(1, tall - 1), ART.bush);
      }
      const leftOpen = gi === 0 || (layout.grounds[gi - 1]?.[1] ?? ground[0]) < ground[0] - 1;
      const rightOpen = gi === layout.grounds.length - 1 || (layout.grounds[gi + 1]?.[0] ?? ground[1]) > ground[1] + 1;
      if (leftOpen) this.drawCliff(g, x0, groundY, gh, -1);
      if (rightOpen) this.drawCliff(g, x1, groundY, gh, 1);
    }

    // Wet street: one-pixel puddles catch the lantern light.
    if (this.weather === "rain") {
      for (let gx = 40; gx < layout.W; gx += 140) {
        const x = Math.round(this.sx(gx));
        if (x < -30 || x > screenW + 30) continue;
        if (!groundAt(layout, gx)) continue;
        pixelRect(g, x, groundY - 1, 18, 1, MIX.inkMuted);
        pixelRect(g, x + 4, groundY - 2, 8, 1, VGA.gray);
      }
    }

    // Hiding spots: crouch inside to vanish. Each kind reads differently by
    // silhouette, and the occupied one gets a one-pixel marker.
    for (const spot of layout.hide) {
      const x = Math.round(this.sx(spot.x));
      const w = Math.round(this.ss(spot.w));
      if (x + w < -40 || x > screenW + 40) continue;
      this.drawHideSpot(g, spot, x, w, Math.round(this.sy(spot.y)));
    }

    // Crates: wooden boxes with a moonlit rim, plank seams and an X brace.
    for (const crate of layout.crates) {
      const x = Math.round(this.sx(crate[0]));
      const y = Math.round(this.sy(crate[1]));
      const w = Math.round(this.ss(crate[2]));
      const hh = Math.round(this.ss(crate[3]));
      if (x + w < -40 || x > screenW + 40) continue;
      pixelRect(g, x, y, w, hh, ART.crate);
      pixelRect(g, x, y, w, 1, ART.crateLight);
      pixelRect(g, x, y, 1, hh, ART.crateLight);
      pixelRect(g, x, y + hh - 2, w, 2, VGA.black);
      pixelRect(g, x + w - 2, y, 2, hh, ART.crateDark);
      pixelRect(g, x + 2, y + Math.round(hh / 2), Math.max(0, w - 4), 1, ART.crateDark);
      pixelRect(g, x + Math.round(w / 2), y + 2, 1, Math.max(0, hh - 4), ART.crateDark);
      pixelLine(g, x + 2, y + 2, x + w - 3, y + hh - 3, ART.crateDark, 2);
      pixelLine(g, x + w - 3, y + 2, x + 2, y + hh - 3, ART.crateDark, 2);
      pixelRect(g, x + 2, y + 2, 2, 2, ART.crateLight);
      pixelRect(g, x + w - 4, y + 2, 2, 2, ART.crateLight);
    }

    // Platforms: engawa planks with visible brackets under the edge.
    for (const plat of layout.plats) {
      const x = Math.round(this.sx(plat[0]));
      const y = Math.round(this.sy(plat[1]));
      const w = Math.round(this.ss(plat[2]));
      if (x + w < -40 || x > screenW + 40) continue;
      const ph = Math.max(4, Math.round(this.ss(6)));
      // Back railing: reads as a catwalk edge instead of a floating plank.
      const railH = Math.max(4, Math.round(6 * s));
      for (let bx = x + 4; bx < x + w - 4; bx += Math.max(8, Math.round(12 * s))) {
        pixelRect(g, bx, y - railH, 1, railH, ART.crateDark);
      }
      pixelRect(g, x, y - railH, w, 1, ART.crateDark);
      pixelRect(g, x, y, w, ph, ART.crate);
      pixelRect(g, x, y, w, 1, ART.crateLight);
      pixelRect(g, x, y + ph - 1, w, 1, VGA.black);
      pixelRect(g, x, y + 2, w, 1, ART.crateDark);
      for (let bx = x + 8; bx < x + w - 6; bx += 24) {
        pixelRect(g, bx, y + ph, 2, Math.max(2, Math.round(4 * s)), ART.crateDark);
      }
      // Posts down to the ground where there is ground: a balcony, not a floater.
      for (let bx = x + 10; bx < x + w - 6; bx += Math.max(24, Math.round(64 * s))) {
        const worldX = plat[0] + (bx - x) / s;
        if (!groundAt(layout, worldX)) continue;
        const sh = groundY - (y + ph);
        if (sh > 0) pixelRect(g, bx, y + ph, 2, sh, ART.crateDark);
      }
    }

    // Checkpoints: a nobori banner that lights up once it is reached.
    for (const cp of layout.cps) {
      const x = Math.round(this.sx(cp));
      if (x < -30 || x > screenW + 30) continue;
      const reached = (this.session.racer?.cpX ?? 0) >= cp;
      const color = reached ? VGA.cyan : VGA.gray;
      const top = Math.round(this.sy(GROUND_Y - 34));
      pixelLine(g, x, groundY, x, top, color, Math.max(1, Math.round(2 * s)));
      const wave = this.reduced ? 0 : Math.round(Math.sin(T * 3 + cp) * 2);
      const bw = Math.max(4, Math.round(9 * s));
      const bh = Math.max(10, Math.round(18 * s));
      pixelRect(g, x + 2, top, bw, bh, color);
      pixelRect(g, x + 2, top, bw, 2, reached ? VGA.white : MIX.silverLight);
      for (let i = 0; i < 3; i += 1) {
        pixelRect(g, x + 4, top + 4 + i * 4, Math.max(2, bw - 4) + wave, 1, VGA.black);
      }
      if (reached) {
        pixelRect(g, x + 2, top - 4, Math.max(2, bw - 2), 4, VGA.yellow);
        pixelRect(g, x + 3, top - 3, Math.max(1, bw - 4), 2, VGA.white);
      }
    }

    // Goal gate: torii on the street, a castle mon in the keep, a shrine gate
    // in the forest. Ready state keeps the structure and adds a lime accent.
    const ready = this.session.match.scrollTaken >= 0;
    const gx = Math.round(this.sx(layout.gate.x));
    if (gx > -90 && gx < screenW + 90 && this.archetype === "castle") {
      this.drawCastleGate(g, gx, groundY, ready);
    } else if (gx > -90 && gx < screenW + 90) {
      const base = groundY;
      const top = Math.round(this.sy(GROUND_Y - 78));
      const pillar = Math.max(3, Math.round(6 * s));
      const half = Math.max(9, Math.round(26 * s));
      const wide = Math.max(13, Math.round(38 * s));
      pixelRect(g, gx - half, top + 8, pillar, base - top - 8, ART.gate);
      pixelRect(g, gx + half - pillar, top + 8, pillar, base - top - 8, ART.gate);
      pixelRect(g, gx - half, top + 8, 1, base - top - 8, ART.gateDark);
      pixelRect(g, gx + half - 1, top + 8, 1, base - top - 8, ART.gateDark);
      // Kasagi: top beam with upturned ends.
      pixelRect(g, gx - wide, top, wide * 2, Math.max(3, Math.round(5 * s)), ART.gate);
      pixelRect(g, gx - wide - 4, top - 2, 4, 3, ART.gate);
      pixelRect(g, gx + wide, top - 2, 4, 3, ART.gate);
      pixelRect(g, gx - wide, top + Math.max(3, Math.round(5 * s)), wide * 2, 1, ART.gateDark);
      // Nuki and plaque.
      pixelRect(g, gx - half - 4, top + Math.round(18 * s), half * 2 + 8, 2, ART.gate);
      pixelRect(g, gx - 5, top + Math.round(10 * s), 10, Math.max(4, Math.round(7 * s)), ART.gateDark);
      pixelRect(g, gx - 3, top + Math.round(12 * s), 6, Math.max(2, Math.round(3 * s)), ART.scroll);
      if (ready) {
        // Paper streamers and two lit chochin mark the exit.
        const ly = top + Math.round(20 * s);
        for (const lx of [gx - half + pillar, gx + half - pillar]) {
          pixelRect(g, lx - 2, ly, 5, Math.max(4, Math.round(7 * s)), VGA.yellow);
          pixelRect(g, lx - 1, ly + 1, 3, Math.max(2, Math.round(5 * s)), VGA.white);
          pixelRect(g, lx - 2, ly - 2, 5, 2, ART.gateDark);
        }
        for (let i = 0; i < 4; i += 1) {
          pixelRect(g, gx - 12 + i * 6, top + Math.round(5 * s) + (i % 2), 1, Math.max(3, Math.round((6 + (i % 3) * 2) * s)), ART.gateReady);
        }
      }
      if (this.archetype === "forest") {
        // Vines and a mossy stone base: a forgotten shrine gate.
        for (let i = 0; i < 6; i += 1) {
          const vx = gx - wide + Math.round((wide * 2 * i) / 5);
          pixelRect(g, vx, top - 2, 1, Math.max(3, Math.round((6 + (i % 3) * 4) * s)), MIX.deepGreen);
        }
        pixelRect(g, gx - half - 6, base - 2, half * 2 + 12, 2, ART.stoneDark);
      }
    }

    // Scroll pickup: rolled paper with end caps, a red ribbon and a stepped halo.
    if (this.session.match.scrollTaken < 0) {
      const px = Math.round(this.sx(layout.scroll.x));
      const py = Math.round(this.sy(layout.scroll.y));
      const frame = this.reduced ? 0 : Math.floor(T * 3) % 2;
      const halo = Math.max(4, Math.round(this.ss(11 + frame * 3)));
      let row = 0;
      for (let dy = -halo; dy <= halo; dy += 4, row += 1) {
        if (row % 2 !== 0) continue;
        const span = Math.floor(halo * Math.sqrt(Math.max(0, 1 - (dy * dy) / (halo * halo))));
        pixelRect(g, px - span, py - Math.round(this.ss(16)) + dy, 2, 2, ART.scroll);
        pixelRect(g, px + span - 2, py - Math.round(this.ss(16)) + dy, 2, 2, ART.scroll);
      }
      const sw = Math.max(14, Math.round(this.ss(24)));
      const sh = Math.max(6, Math.round(this.ss(8)));
      const sy = py - Math.round(this.ss(18));
      pixelRect(g, px - Math.round(sw / 2), sy, sw, sh, ART.scrollPaper);
      pixelRect(g, px - Math.round(sw / 2), sy + sh - 2, sw, 2, MIX.silverLight);
      pixelRect(g, px - Math.round(sw / 2) - 3, sy - 1, 3, sh + 2, ART.crate);
      pixelRect(g, px + Math.round(sw / 2), sy - 1, 3, sh + 2, ART.crate);
      pixelRect(g, px - 1, sy, 2, sh, ART.scrollRibbon);
      pixelRect(g, px - 3, sy + sh, 6, 2, ART.scrollRibbon);
    }

    // Coins: a four-frame spin, dark base and one pixel of shine.
    for (const coin of layout.coins) {
      if (this.session.match.coinsTaken[coin.id] !== undefined) continue;
      const x = Math.round(this.sx(coin.x));
      if (x < -20 || x > screenW + 20) continue;
      const bob = this.reduced ? 0 : Math.round(Math.sin(T * 2 + coin.id) * 2);
      const y = Math.round(this.sy(coin.y + bob));
      const spin = this.reduced ? 0 : Math.floor(T * 4 + coin.id) % 4;
      const rx = Math.max(1, Math.round(this.ss([5, 3, 1, 3][spin] ?? 5)));
      const ry = Math.max(2, Math.round(this.ss(5)));
      pixelEllipse(g, x, y, rx, ry, ART.coin);
      pixelRect(g, x - rx, y + Math.max(1, ry - 2), rx * 2, 1, ART.coinDark);
      if (rx > 1) pixelRect(g, x - 1, y - Math.max(1, ry - 2), 1, 2, VGA.white);
    }
  }

  /** Castle gate (mon): stone base, heavy pillars, tiled roof, ready lanterns. */
  private drawCastleGate(g: Phaser.GameObjects.Graphics, gx: number, groundY: number, ready: boolean): void {
    const s = this.projection.s;
    const top = Math.round(this.sy(GROUND_Y - 96));
    const half = Math.max(12, Math.round(34 * s));
    const pillar = Math.max(4, Math.round(8 * s));
    const bodyTop = top + Math.round(22 * s);
    // Stone base and pillars.
    pixelRect(g, gx - half - 8, groundY - Math.max(3, Math.round(6 * s)), half * 2 + 16, Math.max(3, Math.round(6 * s)), ART.stoneDark);
    pixelRect(g, gx - half, bodyTop, pillar, groundY - bodyTop, ART.gate);
    pixelRect(g, gx + half - pillar, bodyTop, pillar, groundY - bodyTop, ART.gate);
    pixelRect(g, gx - half, bodyTop, 1, groundY - bodyTop, ART.gateDark);
    pixelRect(g, gx + half - 1, bodyTop, 1, groundY - bodyTop, ART.gateDark);
    // Double doors, studded.
    const doorW = half * 2 - pillar * 2;
    const doorH = Math.round(46 * s);
    pixelRect(g, gx - half + pillar, groundY - doorH, doorW, doorH, ART.gateDark);
    for (let i = 1; i < 4; i += 1) {
      pixelRect(g, gx - half + pillar + Math.round((doorW * i) / 4), groundY - doorH, 1, doorH, VGA.black);
    }
    for (let dy = 1; dy < 4; dy += 1) {
      pixelRect(g, gx - half + pillar, groundY - Math.round(dy * 12 * s), doorW, Math.max(1, Math.round(2 * s)), ART.gate);
    }
    // Tiled roof, stepped.
    pixelRect(g, gx - half - 16, top + Math.round(8 * s), (half + 16) * 2, Math.max(3, Math.round(6 * s)), ART.tile);
    pixelRect(g, gx - half - 12, top + Math.round(4 * s), (half + 12) * 2, Math.max(2, Math.round(4 * s)), ART.tile);
    pixelRect(g, gx - half - 8, top, (half + 8) * 2, Math.max(2, Math.round(4 * s)), ART.tileEdge);
    for (let tx = gx - half - 14; tx < gx + half + 14; tx += Math.max(4, Math.round(7 * s))) {
      pixelRect(g, tx, top + Math.round(8 * s), 1, Math.max(3, Math.round(6 * s)), ART.tileEdge);
    }
    if (ready) {
      for (const lx of [gx - half + Math.round(pillar / 2), gx + half - Math.round(pillar / 2)]) {
        pixelRect(g, lx - 2, bodyTop + Math.round(6 * s), 5, Math.max(4, Math.round(8 * s)), VGA.yellow);
        pixelRect(g, lx - 1, bodyTop + Math.round(7 * s), 3, Math.max(2, Math.round(6 * s)), VGA.white);
      }
      pixelRect(g, gx - Math.round(10 * s), top - Math.round(2 * s), Math.round(20 * s), Math.max(2, Math.round(3 * s)), ART.gateReady);
    }
  }

  /** Stepped cliff face and hanging vines at an open ground edge. */
  private drawCliff(g: Phaser.GameObjects.Graphics, x: number, groundY: number, height: number, dir: 1 | -1): void {
    const face = 2;
    pixelRect(g, dir > 0 ? x : x - face, groundY, face, height, ART.groundDeep);
    for (let step = 0; step < 3; step += 1) {
      const w = 4 - step;
      const y = groundY + 6 + step * 10;
      if (y >= groundY + height) break;
      pixelRect(g, dir > 0 ? x : x - w, y, w, Math.min(8, groundY + height - y), ART.groundDeep);
    }
    for (let v = 0; v < 3; v += 1) {
      const vy = groundY + 2 + v * 5;
      pixelRect(g, dir > 0 ? x + 2 + v : x - 3 - v, vy, 1, 4 + (v % 3), ART.bush);
    }
    pixelRect(g, dir > 0 ? x - 1 : x, groundY - 1, 1, 3, ART.groundLip);
  }

  /** Castle keep on a stepped stone base: the silhouette the level ends on. */
  private drawCastle(g: Phaser.GameObjects.Graphics, worldX: number): void {
    const s = this.projection.s;
    const x = Math.round(this.sx(worldX));
    const screenW = this.scale.width;
    if (x < -220 || x > screenW + 220) return;
    const base = Math.round(this.sy(GROUND_Y));

    // Ishigaki base: three stepped courses of stone.
    for (let i = 0; i < 3; i += 1) {
      const w = Math.round((92 - i * 16) * s);
      const h = Math.max(2, Math.round(8 * s));
      pixelRect(g, x - w, base - (i + 1) * h, w * 2, h, i % 2 === 0 ? ART.stoneDark : ART.stone);
    }

    let y = base - Math.round(24 * s);
    for (let tier = 0; tier < 3; tier += 1) {
      const w = Math.round((56 - tier * 12) * s);
      const h = Math.max(8, Math.round(15 * s));
      pixelRect(g, x - w, y - h, w * 2, h, ART.pagoda);
      // Eave: a hard 3px overhang with a lit edge.
      pixelRect(g, x - w - 7, y - h - 3, w * 2 + 14, 3, ART.tile);
      pixelRect(g, x - w - 7, y - h - 3, w * 2 + 14, 1, ART.tileEdge);
      // Paper windows.
      for (let wx = -w + 8; wx < w - 8; wx += Math.max(6, Math.round(12 * s))) {
        pixelRect(g, x + wx, y - h + Math.round(5 * s), Math.max(2, Math.round(3 * s)), Math.max(2, Math.round(3 * s)), ART.windowDim);
      }
      y -= h + Math.round(5 * s);
    }
    pixelRect(g, x - Math.round(2 * s), y - Math.round(8 * s), Math.max(2, Math.round(4 * s)), Math.round(8 * s), ART.tileEdge);
  }

  /** One hiding spot: doorway alcove, noren curtain or a shadow pool. */
  private drawHideSpot(g: Phaser.GameObjects.Graphics, spot: HideSpot, x: number, w: number, groundY: number): void {
    const s = this.projection.s;
    const occupied = this.session.match.racers.some(
      (q) => q && q.hidden && q.crouch && q.onGround && q.x > spot.x && q.x < spot.x + spot.w,
    );
    let top = groundY;
    if (spot.kind === "alcove") {
      const h = Math.max(18, Math.round(42 * s));
      top = groundY - h;
      pixelRect(g, x, top, w, h, VGA.black);
      pixelRect(g, x, top, w, 2, ART.crate);
      pixelRect(g, x, top, 2, h, ART.crate);
      pixelRect(g, x + w - 2, top, 2, h, ART.crate);
      pixelRect(g, x + 2, top + 2, w - 4, Math.max(2, Math.round(10 * s)), ART.windowDim);
      for (let gx = x + 6; gx < x + w - 4; gx += 8) {
        pixelRect(g, gx, top + 2, 1, Math.max(2, Math.round(10 * s)), VGA.black);
      }
      pixelRect(g, x, groundY - 1, w, 1, ART.groundDeep);
    } else if (spot.kind === "curtain") {
      const h = Math.max(14, Math.round(30 * s));
      const cloth = groundY - h;
      top = cloth - 2;
      pixelRect(g, x - 2, top, w + 4, 2, ART.crateDark);
      const half = Math.floor(w / 2) - 1;
      pixelRect(g, x, cloth, half, h, ART.gate);
      pixelRect(g, x + half + 2, cloth, w - half - 2, h, ART.gate);
      pixelRect(g, x + half, cloth, 2, h, VGA.black);
      pixelRect(g, x, cloth, half, 1, ART.gateDark);
      pixelRect(g, x + half + 2, cloth, w - half - 2, 1, ART.gateDark);
      for (let i = 0; i < 3; i += 1) {
        pixelRect(g, x + 4 + i * 7, cloth + 5, 2, 2, ART.gateDark);
        pixelRect(g, x + half + 4 + i * 7, cloth + 5, 2, 2, ART.gateDark);
      }
      top = cloth;
    } else {
      // Shadow pool under a low lintel.
      const h = Math.max(6, Math.round(12 * s));
      top = groundY - h - 2;
      pixelRect(g, x + 4, top, w - 8, 2, MIX.deepPurple);
      ditherEllipse(g, x + Math.round(w / 2), groundY - 2, Math.round(w / 2), h, VGA.black, { cellX: 4, cellY: 2 });
      pixelRect(g, x + 8, top + 2, w - 16, 1, MIX.deepPurple);
    }
    if (occupied) pixelRect(g, x, top, w, 1, VGA.cyan);
  }

  /**
   * Decorative multi-tier interior structures behind the play plane: posts,
   * cross beams, ladders and hanging red platforms, dim enough to stay
   * backdrop. Deterministic from the level seed.
   */
  private drawScaffolds(g: Phaser.GameObjects.Graphics, layout: LevelLayout, groundY: number, screenW: number): void {
    const s = this.projection.s;
    const step = 760;
    const start = Math.floor((this.camX - step) / step) * step;
    for (let wx = start; wx < this.camX + VIEW_W + step; wx += step) {
      const index = Math.floor(wx / step);
      const rr = mulberry32((layout.seed ^ Math.imul(index + 1, 0x27d4eb2d)) >>> 0);
      if (rr() < 0.3) continue;
      const x = Math.round(this.sx(wx));
      if (x < -180 || x > screenW + 180) continue;
      const h = Math.round((80 + rr() * 70) * s);
      const w = Math.round((110 + rr() * 90) * s);
      const post = Math.max(2, Math.round(3 * s));
      // Frame.
      pixelRect(g, x, groundY - h, post, h, ART.crateDark);
      pixelRect(g, x + w, groundY - h, post, h, ART.crateDark);
      pixelRect(g, x, groundY - h, w, Math.max(2, Math.round(2 * s)), ART.crateDark);
      pixelRect(g, x, groundY - Math.round(h * 0.55), w, Math.max(1, Math.round(2 * s)), ART.crateDark);
      // Ladder.
      const lx = x + Math.round(w * 0.28);
      const lw = Math.max(6, Math.round(10 * s));
      pixelRect(g, lx, groundY - h, 2, h, ART.crateDark);
      pixelRect(g, lx + lw, groundY - h, 2, h, ART.crateDark);
      for (let ry = groundY - h + 6; ry < groundY - 4; ry += 10) pixelRect(g, lx, ry, lw, 1, MIX.inkMuted);
      // Hanging red platform, straight from the reference.
      if (rr() < 0.6) {
        const hx = x + Math.round(w * 0.55);
        const hy = groundY - Math.round(h * 0.72);
        const hw = Math.round((26 + rr() * 16) * s);
        const ropeTop = groundY - h;
        pixelRect(g, hx + 2, ropeTop, 1, Math.max(0, hy - ropeTop), ART.crateDark);
        pixelRect(g, hx + hw - 2, ropeTop, 1, Math.max(0, hy - ropeTop), ART.crateDark);
        pixelRect(g, hx - 2, hy, hw + 4, Math.max(3, Math.round(5 * s)), ART.gate);
        pixelRect(g, hx - 2, hy, hw + 4, 1, VGA.gray);
      }
      // Dim warm window.
      pixelRect(g, x + Math.round(w * 0.7), groundY - Math.round(h * 0.36), 3, 3, ART.windowDim);
    }
  }

  /** Multi-floor room framing: posts, shoji walls, hanging lanterns, ladders. */
  private drawRooms(g: Phaser.GameObjects.Graphics, layout: LevelLayout, groundY: number, screenW: number): void {
    const s = this.projection.s;
    const T = this.clockMs / 1000;
    for (const room of layout.rooms) {
      const x0 = Math.round(this.sx(room.x0));
      const x1 = Math.round(this.sx(room.x1));
      if (x1 < -80 || x0 > screenW + 80) continue;
      const topFloor = room.floors[room.floors.length - 1] ?? GROUND_Y;
      const topY = Math.round(this.sy(topFloor));
      const post = Math.max(2, Math.round(4 * s));
      const cap = Math.round(26 * s);
      // Frame posts and a ceiling beam.
      pixelRect(g, x0, topY - cap, post, groundY - topY + cap, ART.crate);
      pixelRect(g, x1 - post, topY - cap, post, groundY - topY + cap, ART.crate);
      pixelRect(g, x0, topY - cap, 1, groundY - topY + cap, ART.crateLight);
      pixelRect(g, x1 - post, topY - cap, 1, groundY - topY + cap, ART.crateLight);
      pixelRect(g, x0, topY - cap, x1 - x0, Math.max(2, Math.round(4 * s)), ART.crateDark);
      pixelRect(g, x0, topY - cap, x1 - x0, 1, ART.crate);

      for (let f = 0; f < room.floors.length; f += 1) {
        const floorY = Math.round(this.sy(room.floors[f] ?? GROUND_Y));
        if (f + 1 < room.floors.length) {
          const upperY = Math.round(this.sy(room.floors[f + 1] ?? GROUND_Y));
          const wallH = floorY - upperY;
          if (wallH > 10) {
            const panelH = Math.max(12, Math.round(wallH * 0.55));
            const panelTop = floorY - panelH;
            // Warm wood partition: olive paper in a black grid, open above.
            pixelRect(g, x0 + post, panelTop, x1 - x0 - post * 2, panelH, MIX.deepNavy);
            const panelW = Math.max(26, Math.round(60 * s));
            for (let px = x0 + post + 4; px < x1 - post - 4; px += panelW) {
              const pw = Math.min(panelW - 6, x1 - post - 4 - px);
              if (pw <= 6) break;
              const ph = panelH - 8;
              pixelRect(g, px, panelTop + 4, pw, ph, MIX.deepOlive);
              for (let gx2 = px + 5; gx2 < px + pw; gx2 += 10) pixelRect(g, gx2, panelTop + 4, 1, ph, VGA.black);
              for (let gy2 = panelTop + 10; gy2 < floorY - 6; gy2 += 9) pixelRect(g, px, gy2, pw, 1, VGA.black);
            }
            // Handrail on the partition, baseboard below, beam overhead.
            pixelRect(g, x0 + post, panelTop, x1 - x0 - post * 2, Math.max(2, Math.round(3 * s)), ART.crate);
            pixelRect(g, x0 + post, panelTop, x1 - x0 - post * 2, 1, ART.crateLight);
            pixelRect(g, x0 + post, floorY - 2, x1 - x0 - post * 2, 2, ART.crateDark);
            pixelRect(g, x0 + post, upperY, x1 - x0 - post * 2, Math.max(2, Math.round(3 * s)), ART.crateDark);
            // One warm paper panel stays lit.
            pixelRect(g, x0 + post + 8, panelTop + 6, Math.max(6, Math.round(20 * s)), Math.max(4, Math.round(8 * s)), ART.windowDim);
          }
        }
        // Hanging lantern from the beam above each floor.
        const lx = x0 + Math.round((x1 - x0) * 0.5);
        const ly = floorY - Math.round(34 * s);
        const sway = this.reduced ? 0 : Math.round(Math.sin(T * 1.1 + f) * 1);
        pixelRect(g, lx + sway, ly - Math.round(8 * s), 1, Math.round(8 * s), ART.crateDark);
        pixelRect(g, lx - Math.round(3 * s) + sway, ly, Math.max(4, Math.round(6 * s)), Math.max(5, Math.round(8 * s)), ART.lampDim);
        pixelRect(g, lx - Math.round(1 * s) + sway, ly + Math.round(2 * s), Math.max(2, Math.round(2 * s)), Math.max(2, Math.round(3 * s)), ART.lamp);
      }

      // Theme dressing: each room gets one readable set piece.
      if (room.theme === "dojo") {
        const rackX = x0 + Math.round(26 * s);
        const rackY = groundY - Math.round(30 * s);
        pixelRect(g, rackX, rackY, Math.max(8, Math.round(30 * s)), 2, ART.crateDark);
        for (let i = 0; i < 3; i += 1) {
          const kx = rackX + Math.round((4 + i * 9) * s);
          pixelRect(g, kx, rackY - Math.round(26 * s), Math.max(1, Math.round(2 * s)), Math.round(26 * s), ART.crateDark);
          pixelRect(g, kx, rackY - Math.round(26 * s), Math.max(2, Math.round(5 * s)), Math.max(1, Math.round(2 * s)), VGA.silver);
        }
        // Hanging scroll on the back wall of the first upper floor.
        const scrollX = x0 + Math.round((x1 - x0) * 0.72);
        const scrollY = Math.round(this.sy((room.floors[1] ?? GROUND_Y) - 70));
        pixelRect(g, scrollX, scrollY, Math.max(6, Math.round(14 * s)), Math.max(10, Math.round(30 * s)), ART.windowDim);
        pixelRect(g, scrollX - 1, scrollY - 2, Math.max(8, Math.round(16 * s)), 2, ART.crateDark);
      } else if (room.theme === "tower") {
        // Hanging bell between the floors.
        const bx = x0 + Math.round((x1 - x0) / 2);
        const by = Math.round(this.sy((room.floors[1] ?? GROUND_Y) - 64));
        pixelRect(g, bx - 1, by - Math.round(44 * s), 2, Math.round(44 * s), ART.crateDark);
        pixelRect(g, bx - Math.round(8 * s), by, Math.round(16 * s), Math.round(16 * s), ART.crateDark);
        pixelRect(g, bx - Math.round(6 * s), by + Math.round(2 * s), Math.round(12 * s), Math.round(10 * s), MIX.brown);
        pixelRect(g, bx - Math.round(2 * s), by + Math.round(16 * s), Math.round(4 * s), Math.round(4 * s), ART.crateDark);
      } else {
        // Courtyard: stone lantern and a bamboo clump.
        const tx = x0 + Math.round(34 * s);
        pixelRect(g, tx, groundY - Math.round(18 * s), Math.max(2, Math.round(4 * s)), Math.round(18 * s), ART.stoneDark);
        pixelRect(g, tx - Math.round(4 * s), groundY - Math.round(23 * s), Math.max(4, Math.round(12 * s)), Math.max(2, Math.round(4 * s)), ART.stone);
        pixelRect(g, tx - Math.round(2 * s), groundY - Math.round(27 * s), Math.max(2, Math.round(8 * s)), Math.max(2, Math.round(4 * s)), ART.stone);
        for (let i = 0; i < 4; i += 1) {
          const bx = x1 - Math.round((18 + i * 8) * s);
          const bh = Math.round((34 + i * 16) * s);
          pixelRect(g, bx, groundY - bh, Math.max(1, Math.round(2 * s)), bh, MIX.deepGreen);
          for (let ly = groundY - bh + Math.round(8 * s); ly < groundY - Math.round(10 * s); ly += Math.round(14 * s)) {
            pixelRect(g, bx - Math.round(4 * s), ly, Math.max(2, Math.round(4 * s)), 1, MIX.deepGreen);
            pixelRect(g, bx + Math.round(2 * s), ly + Math.round(4 * s), Math.max(2, Math.round(4 * s)), 1, MIX.deepGreen);
          }
        }
      }

      for (const ladder of layout.ladders) {
        if (ladder.x < room.x0 || ladder.x > room.x1) continue;
        this.drawLadder(g, ladder, screenW);
      }
    }
  }

  /** Wooden ladder shaft: two rails and rungs on the pixel grid. */
  private drawLadder(g: Phaser.GameObjects.Graphics, ladder: Ladder, screenW: number): void {
    const s = this.projection.s;
    const lx = Math.round(this.sx(ladder.x));
    if (lx < -30 || lx > screenW + 30) return;
    const ty = Math.round(this.sy(ladder.top));
    const by = Math.round(this.sy(ladder.bottom));
    const rail = Math.max(1, Math.round(2 * s));
    const half = Math.max(5, Math.round(6 * s));
    pixelRect(g, lx - half, ty, rail, by - ty, ART.crate);
    pixelRect(g, lx + half - rail, ty, rail, by - ty, ART.crate);
    const rungStep = Math.max(5, Math.round(8 * s));
    for (let ry = ty + 4; ry < by; ry += rungStep) {
      pixelRect(g, lx - half, ry, half * 2, rail, ART.crateLight);
    }
    pixelRect(g, lx - half, ty - 2, half * 2, 2, ART.crateDark);
  }

  private drawEntities(): void {
    const g = this.entityG;
    if (!g) return;
    g.clear();
    const match = this.session.match;
    for (const guard of match.guards) if (guard.state !== "ko") this.drawCone(g, guard);
    for (const guard of match.guards) this.drawGuard(g, guard);
    for (const racer of match.racers) if (racer) this.drawRacer(g, racer);
    for (const stone of match.stones) {
      const sx = Math.round(this.sx(stone.x));
      const sy = Math.round(this.sy(stone.y));
      if (stone.kind === "arrow") {
        const back = stone.vx >= 0 ? -1 : 1;
        const len = Math.max(6, Math.round(10 * this.projection.s));
        pixelLine(g, sx + back * len, sy + (stone.vy > 0 ? 2 : 0), sx, sy, VGA.silver, 1);
        pixelRect(g, sx - 1, sy - 1, 2, 2, ART.guardDark);
      } else {
        pixelRect(g, sx - 2, sy - 2, 5, 5, VGA.silver);
        pixelRect(g, sx - 1, sy - 1, 3, 3, MIX.inkMuted);
      }
    }
  }

  private drawCone(g: Phaser.GameObjects.Graphics, guard: Guard): void {
    const layout = this.session.match.layout;
    const range = 150 * (guard.alertT > 0 ? 1.25 : 1);
    const ox = guard.x;
    const oy = guard.y - 40;
    const base = guard.dir > 0 ? 0 : Math.PI;
    const color = guard.alertT > 0 ? ART.coneAlert : ART.cone;
    const points: Array<[number, number]> = [];
    for (let i = 0; i <= 12; i += 1) {
      const angle = base - 0.5 + i / 12;
      const ex = ox + Math.cos(angle) * range;
      const ey = oy + Math.sin(angle) * range;
      let t = 1;
      for (const crate of layout.crates) {
        const tt = rayRectT(ox, oy, ex, ey, crate);
        if (tt !== null) t = Math.min(t, tt);
      }
      for (const plat of layout.plats) {
        const tt = rayRectT(ox, oy, ex, ey, [plat[0], plat[1], plat[2], 6]);
        if (tt !== null) t = Math.min(t, tt);
      }
      for (const smoke of this.session.match.smokes) {
        const tt = rayCircleT(ox, oy, ex, ey, smoke.x, smoke.y, smoke.r);
        if (tt !== null) t = Math.min(t, tt);
      }
      points.push([this.sx(ox + (ex - ox) * t), this.sy(oy + (ey - oy) * t)]);
    }

    // Rasterise the light fan as stepped scanlines with a 50% dither, so the
    // cone reads as a two-colour pixel shape instead of a smooth gradient.
    const apexX = this.sx(ox);
    const apexY = this.sy(oy);
    ditherPolygon(g, [[apexX, apexY], ...points], color, { rowStep: 4, period: 8, duty: 4 });
    // Crisp 1px boundary: the hazard edge must read at a glance.
    const first = points[0];
    const last = points[points.length - 1];
    if (first) pixelLine(g, apexX, apexY, first[0], first[1], color, 1);
    if (last) pixelLine(g, apexX, apexY, last[0], last[1], color, 1);
    for (let i = 0; i < points.length - 1; i += 1) {
      const a = points[i];
      const b = points[i + 1];
      if (a && b) pixelLine(g, a[0], a[1], b[0], b[1], color, 1);
    }
    pixelRect(g, Math.round(apexX) - 1, Math.round(apexY) - 1, 3, 3, color);
  }

  private drawGuard(g: Phaser.GameObjects.Graphics, guard: Guard): void {
    const s = this.projection.s;
    const x = Math.round(this.sx(guard.x));
    const y = Math.round(this.sy(guard.y));
    if (x < -50 || x > this.scale.width + 50) return;
    const color = guard.alertT > 0 ? ART.guardAlert : ART.guard;
    const limb = Math.max(1, Math.round(2.6 * s));
    const outline = Math.max(1, Math.round(2 * s));
    const headR = Math.max(3, Math.round(5.5 * s));
    ditherEllipse(g, x, y, Math.max(6, Math.round(12 * s)), Math.max(2, Math.round(3 * s)), VGA.black);

    if (guard.state === "ko") {
      if (guard.koT >= 0.7) return;
      const hx = x + Math.round(8 * s);
      const hy = y - Math.round(4 * s);
      pixelEllipse(g, hx, hy, headR, headR, VGA.black);
      pixelEllipseOutline(g, hx, hy, headR, headR, ART.guardDark, outline);
      pixelLine(g, x + Math.round(4 * s), y - Math.round(4 * s), x - Math.round(10 * s), y - Math.round(2 * s), ART.guardDark, limb);
      pixelLine(g, x - Math.round(10 * s), y - Math.round(2 * s), x - Math.round(20 * s), y - Math.round(6 * s), ART.guardDark, limb);
      pixelLine(g, x - Math.round(10 * s), y - Math.round(2 * s), x - Math.round(18 * s), y + Math.round(1 * s), ART.guardDark, limb);
      return;
    }

    const face = guard.dir;
    const walk = Math.round(Math.sin(guard.x * 0.08) * 5 * s);
    const headX = x + face * Math.round(2 * s);
    const headY = y - Math.round(39 * s) - Math.round(Math.abs(Math.sin(guard.x * 0.08)) * 1.5 * s);

    // Head and body as stepped pixels.
    pixelEllipse(g, headX, headY, headR, headR, VGA.black);
    pixelEllipseOutline(g, headX, headY, headR, headR, color, outline);
    pixelLine(g, x, y - Math.round(33 * s), x, y - Math.round(16 * s), color, limb);
    pixelLine(g, x, y - Math.round(16 * s), x + walk, y, color, limb);
    pixelLine(g, x, y - Math.round(16 * s), x - walk, y, color, limb);
    pixelLine(g, x, y - Math.round(29 * s), x + face * Math.round(8 * s), y - Math.round(24 * s), color, limb);
    pixelLine(g, x, y - Math.round(29 * s), x - face * Math.round(6 * s), y - Math.round(23 * s), color, limb);

    // Gear per archetype: silhouette first, colour second.
    const hatW = Math.max(7, Math.round(9 * s));
    if (guard.kind === "samurai") {
      // Kabuto with a crest and shoulder plates.
      pixelRect(g, headX - hatW, headY - Math.round(7 * s), hatW * 2, 3, ART.guardDark);
      pixelRect(g, headX - hatW, headY - Math.round(7 * s), hatW * 2, 1, VGA.silver);
      pixelRect(g, headX - 1, headY - Math.round(13 * s), 2, Math.round(7 * s), VGA.yellow);
      pixelRect(g, headX - Math.round(4 * s), headY - Math.round(10 * s), Math.round(8 * s), 1, VGA.yellow);
      pixelRect(g, x - Math.round(7 * s), y - Math.round(31 * s), Math.round(14 * s), 3, ART.guardDark);
      // Katana at the hip.
      pixelLine(g, x - face * Math.round(6 * s), y - Math.round(14 * s), x - face * Math.round(14 * s), y - Math.round(26 * s), VGA.silver, 1);
    } else if (guard.kind === "oni") {
      // Horns and a fanged mask over a heavier body.
      pixelRect(g, headX - Math.round(5 * s), headY - Math.round(10 * s), 2, Math.round(5 * s), VGA.yellow);
      pixelRect(g, headX + Math.round(3 * s), headY - Math.round(10 * s), 2, Math.round(5 * s), VGA.yellow);
      pixelRect(g, headX - Math.round(4 * s), headY - Math.round(2 * s), 3, 2, VGA.white);
      pixelRect(g, headX + Math.round(2 * s), headY - Math.round(2 * s), 3, 2, VGA.white);
      pixelRect(g, headX - Math.round(2 * s), headY + Math.round(2 * s), 4, 1, VGA.white);
      // Kanabo club.
      pixelLine(g, x + face * Math.round(10 * s), y - Math.round(30 * s), x + face * Math.round(14 * s), y - Math.round(4 * s), ART.guardDark, 2);
      pixelRect(g, x + face * Math.round(14 * s) - 2, y - Math.round(40 * s), 5, Math.round(10 * s), MIX.deepMaroon);
    } else if (guard.kind === "scout") {
      // Hood and short cloak, a slim silhouette.
      pixelRect(g, headX - Math.round(5 * s), headY - Math.round(7 * s), Math.round(10 * s), Math.round(4 * s), color);
      pixelRect(g, headX - Math.round(5 * s), headY - Math.round(3 * s), 2, Math.round(6 * s), color);
      pixelRect(g, headX + Math.round(3 * s), headY - Math.round(3 * s), 2, Math.round(6 * s), color);
      pixelRect(g, x - Math.round(5 * s), y - Math.round(30 * s), Math.round(10 * s), Math.round(12 * s), ART.guardDark);
      // Kunai.
      pixelLine(g, x + face * Math.round(9 * s), y - Math.round(26 * s), x + face * Math.round(12 * s), y - Math.round(18 * s), VGA.silver, 1);
    } else {
      // Ashigaru: kasa hat and yari spear.
      pixelRect(g, headX - hatW, headY - Math.round(6 * s), hatW * 2, 2, color);
      pixelRect(g, headX - hatW, headY - Math.round(5 * s), hatW * 2, 1, ART.guardDark);
      pixelRect(g, headX - Math.round(hatW * 0.66), headY - Math.round(9 * s), Math.round(hatW * 1.32), 2, color);
      pixelRect(g, headX - Math.round(hatW * 0.3), headY - Math.round(12 * s), Math.round(hatW * 0.6), 2, color);
      const spearX = x + face * Math.round(11 * s);
      pixelLine(g, spearX, y - Math.round(48 * s), spearX, y - Math.round(6 * s), ART.guardDark, 1);
      pixelRect(g, spearX - 1, y - Math.round(53 * s), 3, 5, VGA.silver);
    }
    if (guard.listening) {
      // Hearing ring: dashed, ground-hugging, only while the scout listens.
      const ringX = Math.round(70 * s);
      const ringY = Math.max(3, Math.round(10 * s));
      for (let a = 0; a < Math.PI * 2; a += Math.PI / 12) {
        const dotX = x + Math.round(Math.cos(a) * ringX);
        const dotY = y - Math.round(18 * s) + Math.round(Math.sin(a) * ringY);
        pixelRect(g, dotX, dotY, 2, 2, ART.guardAlert);
      }
    }

    if (guard.alertT > 0 || guard.state === "chase") {
      const bob = this.reduced ? 0 : Math.round(Math.sin(this.clockMs / 100) * 3 * s);
      const tall = guard.state === "chase" ? Math.max(8, Math.round(11 * s)) : 8;
      pixelRect(g, x - 2, y - Math.round(62 * s) + bob, 4, tall, ART.coneAlert);
      pixelRect(g, x - 2, y - Math.round(62 * s) + bob + tall + 2, 4, 3, ART.coneAlert);
    }
    if (guard.attackT > 0) {
      // Pre-strike telegraph: a hard white arc that grows for 0.4s.
      const reach = Math.round((14 + guard.attackT * 30) * s);
      const swingY = y - Math.round(30 * s);
      pixelLine(g, x + face * Math.round(5 * s), swingY + Math.round(8 * s), x + face * reach, swingY - Math.round(6 * s), VGA.white, 2);
      pixelLine(g, x + face * Math.round(5 * s), swingY + Math.round(14 * s), x + face * Math.round(reach * 0.8), swingY, VGA.silver, 1);
    }
  }

  private drawRacer(g: Phaser.GameObjects.Graphics, r: Racer): void {
    const s = this.projection.s;
    // A short lunge toward the takedown target sells the grab.
    const lunge = r.tdT > 0 ? Math.round((this.sx(r.tdX) - this.sx(r.x)) * Math.min(1, r.tdT / 0.15) * 0.8) : 0;
    const x = Math.round(this.sx(r.x)) + lunge;
    const y = Math.round(this.sy(r.y));
    if (x < -60 || x > this.scale.width + 60) return;
    const face = r.face;
    const limb = Math.max(1, Math.round(2.6 * s));

    if (r.onGround) {
      ditherEllipse(g, x, y, Math.max(4, Math.round((r.crouch ? 7 : 10) * s)), Math.max(2, Math.round(2 * s)), VGA.black);
    }

    if (r.seat === 0 && !r.elim) {
      this.scarf.unshift({ x: r.x - face * 5, y: r.y - (r.crouch ? 28 : 44) + 9 });
      if (this.scarf.length > 10) this.scarf.pop();
      for (let i = 1; i < this.scarf.length; i += 1) {
        const a = this.scarf[i - 1];
        const b = this.scarf[i];
        if (!a || !b || i % 2 === 0) continue;
        pixelLine(
          g,
          Math.round(this.sx(a.x)),
          Math.round(this.sy(a.y + Math.sin(r.run * 4 + i) * 1.5)),
          Math.round(this.sx(b.x)),
          Math.round(this.sy(b.y + Math.sin(r.run * 4 + i - 1) * 1.5)),
          ART.scarf,
          Math.max(1, limb - 1),
        );
      }
    }

    // Pixel-data ninja: one frame per pose, mirrored by facing direction.
    let pose: NinjaPose = "idle";
    if (r.climbing) pose = Math.floor(r.run * 4) % 2 === 0 ? "climbA" : "climbB";
    else if (!r.onGround) pose = r.vy < 0 ? "jump" : "fall";
    else if ((this.landT.get(r.seat) ?? 0) > 0) pose = "land";
    else if (r.aiming) pose = "aim";
    else if (r.crouch) pose = "crouch";
    else if (r.atkPhase !== "idle") pose = "strike";
    else if (Math.abs(r.vx) > 20) pose = (["runA", "runB", "runC", "runD"] as const)[Math.floor(r.run * 0.8) % 4] ?? "runA";
    const rows = ninjaRows(pose);
    const artScale = Math.max(1, Math.round(s * 2));
    const artH = rows.length * artScale;
    const palette = r.hidden || r.elim ? HIDDEN_PALETTE : ninjaPalette(r.seat);
    stampSprite(g, face < 0 ? mirrorRows(rows) : rows, palette, x, y - artH / 2, artScale);

    // Aim preview: a dotted arc that matches the arrow's real flight toward
    // the cursor.
    if (r.aiming) {
      const pointer = this.input.activePointer;
      const wx = (pointer.x - this.projection.ox) / this.projection.s + this.camX;
      const wy = (pointer.y - this.projection.oy) / this.projection.s;
      const dx = wx - r.x;
      const dy = wy - (r.y - 32);
      const len = Math.hypot(dx, dy) || 1;
      let px = r.x + (dx / len) * 12;
      let py = r.y - 32 + (dy / len) * 12;
      let vy = (dy / len) * 420;
      const vx = (dx / len) * 420;
      for (let i = 0; i < 24; i += 1) {
        vy += GRAVITY * 0.35 * 0.035;
        px += vx * 0.035;
        py += vy * 0.035;
        if (i % 2 === 0) {
          pixelRect(
            g,
            Math.round(this.sx(px)),
            Math.round(this.sy(py)),
            i < 10 ? 2 : 1,
            i < 10 ? 2 : 1,
            i < 10 ? VGA.white : MIX.silverLight,
          );
        }
      }
      // Drawn bow at the hands, on the aim side.
      const bx = x + Math.round((dx / len) * 8 * s);
      const by = y - Math.round(30 * s) + Math.round((dy / len) * 8 * s);
      pixelLine(g, bx, by - Math.round(7 * s), bx + Math.round((dx / len) * 3 * s), by, MIX.silverLight, 1);
      pixelLine(g, bx + Math.round((dx / len) * 3 * s), by, bx, by + Math.round(7 * s), MIX.silverLight, 1);
    }

    // Sword: blade and sweeping trail, driven by the real swing phases.
    if (r.atkPhase !== "idle") {
      const timing = r.combo === 1 ? { w: 0.05, a: 0.09 } : { w: 0.07, a: 0.1 };
      const t =
        r.atkPhase === "windup" ? (r.atkT / timing.w) * 0.3 : r.atkPhase === "active" ? 0.3 + (r.atkT / timing.a) * 0.7 : 1;
      const sweep = -0.7 + t * 1.6;
      const hx = x + face * Math.round(4 * s);
      const hy = y - Math.round(28 * s);
      const len = Math.round((16 + t * 16) * s);
      const dx = Math.cos(sweep) * face;
      const dy = Math.sin(sweep);
      pixelLine(g, hx, hy, hx + Math.round(dx * len), hy + Math.round(dy * len), VGA.silver, Math.max(1, Math.round(2 * s)));
      if (r.atkPhase === "active") {
        for (let i = 1; i <= 4; i += 1) {
          const aa = sweep - i * 0.16;
          pixelRect(g, hx + Math.round(Math.cos(aa) * face * len), hy + Math.round(Math.sin(aa) * len), 2, 2, i === 1 ? VGA.white : MIX.silverLight);
        }
      }
    }

    if (r.scroll) {
      const scrollY = y - Math.round((r.crouch ? 46 : 62) * s);
      pixelRect(g, x - Math.round(6 * s), scrollY, Math.max(4, Math.round(12 * s)), Math.max(3, Math.round(7 * s)), ART.scroll);
      pixelRect(g, x - Math.round(6 * s), scrollY, 2, Math.max(3, Math.round(7 * s)), ART.scrollPaper);
    }

    if (r.stun > 0) {
      for (let i = 0; i < 3; i += 1) {
        const angle = this.clockMs / 160 + i * 2.1;
        const stx = Math.round(x + Math.cos(angle) * 12 * s);
        const sty = Math.round(y - 50 * s + Math.sin(angle) * 4 * s);
        pixelRect(g, stx - 1, sty, 3, 1, VGA.yellow);
        pixelRect(g, stx, sty - 1, 1, 3, VGA.yellow);
      }
    }

    if (r.meter > 1) {
      const my = y - Math.round((r.crouch ? 32 : 48) * s);
      const mw = Math.max(16, Math.round(28 * s));
      const mx = x - Math.floor(mw / 2);
      pixelRect(g, mx - 1, my - 1, mw + 2, 5, VGA.black);
      const segs = 7;
      const segW = Math.max(1, Math.floor((mw - (segs - 1)) / segs));
      for (let i = 0; i < segs; i += 1) {
        const filled = (r.meter / 100) * segs > i;
        pixelRect(g, mx + i * (segW + 1), my, segW, 3, filled ? (r.meter > 60 ? ART.guard : VGA.yellow) : MIX.deepGray);
      }
      // Eye opens as detection fills: the state is a shape, not just a colour.
      const ex = mx + mw - 5;
      const ey = my - 8;
      const pupil = Math.max(1, Math.round((r.meter / 100) * 3));
      pixelRect(g, ex, ey, 7, 1, VGA.white);
      pixelRect(g, ex, ey + 4, 7, 1, VGA.white);
      pixelRect(g, ex, ey + 1, 1, 3, VGA.white);
      pixelRect(g, ex + 6, ey + 1, 1, 3, VGA.white);
      pixelRect(g, ex + 3 - Math.floor(pupil / 2), ey + 2 - Math.floor(pupil / 2), pupil, pupil, r.meter > 60 ? VGA.red : VGA.white);
    }
  }

  /**
   * Foreground bamboo at the screen edges. Fixed to the viewport (a stage
   * frame, not a scrolling prop) so it can never cover the player, with a
   * two-frame sway shared with the wind motif.
   */
  private drawBamboo(): void {
    const g = this.bambooG;
    if (!g) return;
    const frame = this.reduced ? 0 : Math.floor((this.clockMs / 1000) * 0.9) % 2;
    const key = `${frame}|${this.scale.width}x${this.scale.height}`;
    if (key === this.bambooKey) return;
    this.bambooKey = key;
    g.clear();

    const width = this.scale.width;
    const height = this.scale.height;
    const sway = frame === 0 ? 0 : 2;
    const stalk = (x: number, w: number, h: number, lean: number): void => {
      for (let y = 0; y < h; y += 4) {
        const dx = Math.round(Math.sin((y / h) * Math.PI) * lean);
        pixelRect(g, x + dx, y, w, 4, VGA.black);
      }
      for (let y = 0; y < h; y += 34) {
        pixelRect(g, x - 1, y, w + 2, 2, MIX.deepGreen);
        pixelRect(g, x + w - 1, y + 2, 1, 12, MIX.deepNavy);
      }
    };
    const leaf = (x: number, y: number, dir: 1 | -1, size: number): void => {
      for (let i = 0; i < size; i += 2) {
        pixelRect(g, x + dir * i, y - Math.floor(i / 2), 4, 2, VGA.black);
      }
      pixelRect(g, x + dir * size, y - Math.floor(size / 2), 3, 1, MIX.deepGreen);
    };

    stalk(2 + sway, 7, height, 6);
    stalk(16, 4, Math.round(height * 0.82), 4);
    stalk(width - 9 - sway, 8, height, -6);
    stalk(width - 22, 4, Math.round(height * 0.9), -4);
    leaf(8 + sway, Math.round(height * 0.12), 1, 22);
    leaf(8 + sway, Math.round(height * 0.32), 1, 16);
    leaf(width - 12 - sway, Math.round(height * 0.18), -1, 24);
    leaf(width - 12 - sway, Math.round(height * 0.4), -1, 18);
  }

  private drawFront(): void {
    const g = this.frontG;
    if (!g) return;
    g.clear();
    const layout = this.session.match.layout;
    const T = this.clockMs / 1000;

    // Rain: hard 1px streaks, deterministic, frozen under reduced motion.
    if (this.weather === "rain" && !this.reduced) {
      const w = this.scale.width;
      const h = this.scale.height;
      for (let i = 0; i < 42; i += 1) {
        const x = Math.round((((i * 137 + this.camX * 0.9) % w) + w) % w);
        const y = Math.round(((i * 89 + T * (420 + (i % 5) * 60)) % (h + 40)) - 20);
        const len = 6 + (i % 4) * 3;
        pixelLine(g, x, y, x - 2, y + len, i % 3 === 0 ? VGA.gray : MIX.inkMuted, 1);
      }
    }

    // Smoke: stepped ellipses filled with a checkerboard, not translucent discs.
    for (const smoke of this.session.match.smokes) {
      if (smoke.t <= 0) continue;
      const x = Math.round(this.sx(smoke.x + Math.sin(T * 2) * 3));
      const y = Math.round(this.sy(smoke.y));
      const rr = Math.max(4, Math.round(this.ss(smoke.r)));
      ditherEllipse(g, x, y, rr, Math.max(3, Math.round(rr * 0.8)), ART.smoke);
      ditherEllipse(
        g,
        x - Math.round(rr * 0.4),
        y - Math.round(rr * 0.4),
        Math.max(3, Math.round(rr * 0.6)),
        Math.max(2, Math.round(rr * 0.5)),
        MIX.silverLight,
      );
    }

    // Bushes: stepped foreground mounds with a few lit leaves.
    for (const bush of layout.bushes) {
      const sway = this.reduced ? 0 : Math.round(Math.sin(T * 1.3 + bush.x) * 2);
      const x = Math.round(this.sx(bush.x));
      const w = Math.round(this.ss(bush.w));
      const y = Math.round(this.sy(GROUND_Y - 12));
      if (x + w < -40 || x > this.scale.width + 40) continue;
      const mounds = [
        { cx: x + Math.round(w * 0.25) + sway, r: Math.max(3, Math.round(16 * this.projection.s)), lift: 0 },
        { cx: x + Math.round(w * 0.5) + sway, r: Math.max(3, Math.round(20 * this.projection.s)), lift: Math.round(6 * this.projection.s) },
        { cx: x + Math.round(w * 0.75) + sway, r: Math.max(3, Math.round(16 * this.projection.s)), lift: 0 },
      ];
      for (const m of mounds) {
        for (let dy = 0; dy <= m.r; dy += 4) {
          const span = Math.floor(m.r * Math.sqrt(Math.max(0, 1 - (dy * dy) / (m.r * m.r))));
          pixelRect(g, m.cx - span, y - dy - m.lift, span * 2, 4, ART.bush);
        }
      }
      for (let i = 0; i < 5; i += 1) {
        const lx = x + Math.round(((i * 37) % Math.max(1, w)));
        const ly = y - Math.round(((i * 13) % 14) * this.projection.s) - 4;
        pixelRect(g, lx, ly, 2, 2, ART.bushLight);
      }
      pixelRect(g, x, y, w, 2, ART.groundDeep);
    }

    // Alarm: red dithered frame flash on guard alert or a caught alarm.
    const alarmed =
      this.session.match.guards.some((guard) => guard.alertT > 0) || this.clockMs < this.alarmUntil;
    if (alarmed && (this.reduced || Math.floor(this.clockMs / 160) % 2 === 0)) {
      const w = this.scale.width;
      const hh = this.scale.height;
      ditherFill(g, 0, 0, w, 6, VGA.maroon, VGA.red, DITHER.check50, 4);
      ditherFill(g, 0, hh - 6, w, 6, VGA.maroon, VGA.red, DITHER.check50, 4);
      ditherFill(g, 0, 0, 6, hh, VGA.maroon, VGA.red, DITHER.check50, 4);
      ditherFill(g, w - 6, 0, 6, hh, VGA.maroon, VGA.red, DITHER.check50, 4);
    }

    // Toast: raised silver box with a hard shadow behind the label.
    if (this.toast && this.toast.until > this.clockMs) {
      const tw = Math.max(160, this.toast.text.length * 8 + 20);
      const th = 24;
      const tx = Math.round((this.scale.width - tw) / 2);
      const ty = Math.round(this.projection.oy + 4);
      hardShadow(g, tx, ty, tw, th, 2);
      bevelRect(g, tx, ty, tw, th, { fill: VGA.silver, light: VGA.white, dark: MIX.inkMuted, thickness: 2 });
    }
  }

  /** Dithered pixel ellipse: a checkerboard fill for smoke and shadows. */
  private drawParticles(): void {
    const g = this.fxG;
    if (!g) return;
    g.clear();
    for (const p of this.particles) {
      const alpha = Math.max(0, 1 - p.t / p.life);
      if (alpha <= 0.12) continue;
      const x = Math.round(this.sx(p.x));
      const y = Math.round(this.sy(p.y));
      const size = Math.max(1, Math.round(this.ss(p.size) * alpha));
      if (p.kind === "conf") {
        pixelRect(g, x, y, Math.max(2, Math.round(this.ss(p.size))), Math.max(1, Math.round(this.ss(p.size * 0.6))), p.color);
      } else if (p.kind === "spark") {
        pixelRect(g, x - 1, y - size, 2, size * 2, p.color);
        pixelRect(g, x - size, y - 1, size * 2, 2, p.color);
      } else if (p.kind === "poof") {
        pixelRect(g, x, y, size + 2, size, p.color);
        pixelRect(g, x - size, y + size, size, 2, p.color);
      } else {
        pixelRect(g, x, y, size, size, p.color);
      }
    }
  }

  private drawTexts(): void {
    const match = this.session.match;
    const me = match.racers[0];

    if (this.countText) {
      if (match.phase === "count") {
        const label = match.count > 0.4 ? String(Math.ceil(match.count - 0.4)) : "GO!";
        const phase = match.count > 0.4 ? (match.count - 0.4) % 1 : 1;
        const step = this.reduced ? 0 : Math.min(3, Math.floor((1 - phase) * 4));
        this.countText
          .setText(label)
          .setAlpha(1)
          .setScale(1 + step * 0.08)
          .setPosition(Math.round(this.scale.width / 2), Math.round(this.scale.height * 0.34));
      } else {
        this.countText.setAlpha(0);
      }
    }

    if (this.promptText) {
      const guard = me && me.tk >= 0 && match.phase === "run" ? match.guards.find((q) => q.id === me.tk) : null;
      if (guard) {
        this.promptText
          .setText(this.padVisible ? "ACT" : "E")
          .setAlpha(1)
          .setPosition(Math.round(this.sx(guard.x)), Math.round(this.sy(GROUND_Y - 60 + Math.sin(this.clockMs / 160) * 3)));
      } else {
        this.promptText.setAlpha(0);
      }
    }

    if (this.hintText) {
      if (this.session.hintOn) {
        this.hintText
          .setText(hintLine(match, this.session.mode))
          .setAlpha(1)
          .setPosition(Math.round(this.projection.ox + 10 * this.projection.s), Math.round(this.scale.height - 8));
      } else {
        this.hintText.setAlpha(0);
      }
    }

    this.placeLabel(this.playerLabel, me, "KAMU");
    this.placeLabel(this.rivalLabel, match.racers[1], this.session.mode === "bot" ? "BOT" : "P2");
  }

  private placeLabel(label: Phaser.GameObjects.Text | null, racer: Racer | null, text: string): void {
    if (!label) return;
    if (!racer || racer.elim) {
      label.setAlpha(0);
      return;
    }
    label
      .setText(text)
      .setAlpha(0.9)
      .setPosition(Math.round(this.sx(racer.x)), Math.round(this.sy(racer.y - (racer.crouch ? 36 : 52))));
  }

  private toastMsg(text: string, ms = 2600): void {
    this.toast = { text, until: this.clockMs + ms };
  }

  private updateToast(): void {
    const node = this.toastText;
    if (!node) return;
    if (!this.toast) {
      node.setAlpha(0);
      return;
    }
    const left = this.toast.until - this.clockMs;
    if (left <= 0) {
      this.toast = null;
      node.setAlpha(0);
      return;
    }
    node.setText(this.toast.text).setAlpha(Math.min(1, left / 200)).setPosition(Math.round(this.scale.width / 2), Math.round(this.projection.oy + 10));
  }
}

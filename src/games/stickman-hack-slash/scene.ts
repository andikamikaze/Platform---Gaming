/*
 * Phaser view for Stickman Hack Slash. Rules, physics and combat live in
 * logic.ts/session.ts; this file draws the midnight side-scroller in the
 * shared pixel kit (VGA palette, stepped shapes, integer-grid primitives) and
 * turns keyboard, pointer and touch-pad input into session input.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import { createAudioContext } from "../../core/audio/unlock";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  ditherFill,
  hex,
  pixelEllipse,
  pixelEllipseOutline,
  pixelLine,
  pixelRect,
  pixelTextStyle,
} from "../../engine/pixel";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  PLAYER_HP,
  SPEC,
  SWING,
  WORLD_H,
  clamp,
  genStars,
  hintLine,
  type SimEvent,
  type Star,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";
import { type HackResult, HackSession } from "./session";

const HUD_INTERVAL_MS = 120;
const MAX_PARTICLES = 240;

const C = cartridge("stickman-hack-slash");

/** Scene-local prop colours; the cartridge covers the game's identity. */
const ART = {
  sky: C.field,
  skyDeep: C.fieldDeep,
  star: VGA.white,
  starDim: VGA.silver,
  moon: VGA.silver,
  moonShade: VGA.gray,
  hillFar: MIX.deepNavy,
  hillNear: MIX.deepPurple,
  platform: C.surface,
  platformLip: VGA.silver,
  platformDark: VGA.black,
  spike: C.danger,
  spikeDeep: MIX.deepMaroon,
  hero: C.accent,
  heroAlt: VGA.magenta,
  enemy: C.rival,
  enemyBrute: VGA.purple,
  blade: VGA.white,
  trail: VGA.yellow,
  trailDim: VGA.olive,
  heart: VGA.red,
  heartLight: VGA.magenta,
  checkpoint: C.reward,
  checkpointOff: VGA.gray,
  flag: VGA.yellow,
  flagInk: VGA.olive,
  pole: VGA.gray,
  ink: VGA.black,
  hudTrack: MIX.deepGray,
  dust: VGA.gray,
  hurt: VGA.red,
  heal: VGA.lime,
  magic: VGA.cyan,
  white: VGA.white,
} as const;

/** Pixel heart, one character per cell. */
const HEART_ROWS = [
  "0110110",
  "1111111",
  "1111111",
  "0111110",
  "0011100",
  "0001000",
] as const;

type ParticleKind = "dot" | "ring" | "confetti";

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
  life: number;
  color: number;
  r: number;
  grav: number;
  kind: ParticleKind;
}

interface Floater {
  x: number;
  y: number;
  txt: string;
  color: string;
  t: number;
}

export interface HackSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

/** Tiny WebAudio synth so the game keeps its legacy sound cues. */
class Synth {
  enabled = true;
  private ctx: AudioContext | null = null;

  play(freq: number, dur = 0.08, type: OscillatorType = "square", vol = 0.035, slide = 0): void {
    if (!this.enabled) return;
    try {
      this.ctx ??= createAudioContext();
      const ctx = this.ctx;
      if (!ctx) return;
      if (ctx.state === "suspended") void ctx.resume().catch(() => undefined);
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), now + dur);
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    } catch {
      /* audio blocked: stay silent */
    }
  }

  win(): void {
    this.play(523, 0.12, "triangle", 0.05);
    window.setTimeout(() => this.play(659, 0.12, "triangle", 0.05), 110);
    window.setTimeout(() => this.play(784, 0.2, "triangle", 0.05), 220);
  }

  close(): void {
    if (!this.ctx) return;
    void this.ctx.close().catch(() => undefined);
    this.ctx = null;
  }
}

/** Stickman Hack Slash Phaser scene; state lives in HackSession. */
export class StickmanHackSlashScene extends Phaser.Scene {
  readonly session: HackSession;

  private readonly shell: GameShell;
  private readonly hooks: HackSceneHooks;
  private readonly synth = new Synth();

  private bgG: Phaser.GameObjects.Graphics | null = null;
  private worldG: Phaser.GameObjects.Graphics | null = null;
  private fxG: Phaser.GameObjects.Graphics | null = null;
  private bannerText: Phaser.GameObjects.Text | null = null;
  private hintText: Phaser.GameObjects.Text | null = null;
  private readonly floaterTexts: Phaser.GameObjects.Text[] = [];

  private s = 1;
  private viewW = 960;
  private camX = 0;
  private shakeT = 0;
  private shakeMag = 0;
  private shakeX = 0;
  private shakeY = 0;
  private clockMs = 0;
  private visualT = 0;
  private bannerUntil = 0;
  private hudAcc = 0;
  private lastPhase: HackSession["phase"] = "menu";
  private levelKey = "";
  private stars: Star[] = [];

  private readonly keys = { l: false, r: false, j: false, a: false };
  private pointerAttack = false;
  private padVisible = false;

  private particles: Particle[] = [];
  private floaters: Floater[] = [];

  constructor(shell: GameShell, hooks: HackSceneHooks) {
    super("stickman-hack-slash");
    this.shell = shell;
    this.hooks = hooks;
    this.stars = genStars(1);
    this.session = new HackSession({
      onHud: () => this.updateHud(),
      onEnd: (result) => this.handleEnd(result),
      onEvent: (event) => this.spawnFx(event),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(ART.sky);
    this.bgG = this.add.graphics();
    this.worldG = this.add.graphics();
    this.fxG = this.add.graphics();

    this.bannerText = this.add
      .text(0, 0, "", pixelTextStyle(24, hex(ART.white), { family: "display" }))
      .setOrigin(0.5, 0.5)
      .setAlpha(0);
    this.hintText = this.add
      .text(0, 0, "", pixelTextStyle(14, hex(VGA.silver)))
      .setAlpha(0.9);
    for (let i = 0; i < 16; i += 1) {
      this.floaterTexts.push(
        this.add
          .text(0, 0, "", pixelTextStyle(14, hex(ART.white)))
          .setOrigin(0.5, 1)
          .setAlpha(0),
      );
    }

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);

    this.bindInput();
    this.updateHud();
    this.showMenu();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.input.off("pointerdown", this.handlePointerDown, this);
      this.input.off("pointerup", this.handlePointerUp, this);
      this.input.off("pointerupoutside", this.handlePointerUp, this);
      this.input.keyboard?.off("keydown", this.handleKeyDown, this);
      this.input.keyboard?.off("keyup", this.handleKeyUp, this);
      window.removeEventListener("blur", this.handleBlur);
      this.synth.close();
    });
  }

  update(_time: number, delta: number): void {
    this.clockMs += delta;
    const dt = Math.min(0.1, delta / 1000);
    this.layout();
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    this.pollPad();
    this.session.setInput(this.readInput());
    if (!frozen) {
      this.visualT += dt;
      this.session.advance(dt);
      this.updateParticles(dt);
    }
    this.syncPhase();
    this.updateCamera(dt);
    this.render();
    this.updateBanner();
    this.hudAcc += delta;
    if (this.hudAcc >= HUD_INTERVAL_MS) {
      this.hudAcc = 0;
      this.updateHud();
    }
  }

  /** Recomputes the world-to-screen projection from the current stage size. */
  private layout(): void {
    const width = Math.max(1, this.scale.width);
    const height = Math.max(1, this.scale.height);
    this.s = height / WORLD_H;
    this.viewW = width / this.s;
  }

  /* ------------------------------ public API ------------------------------ */

  setPaused(paused: boolean): void {
    if (paused) {
      this.keys.l = this.keys.r = this.keys.j = this.keys.a = false;
      this.pointerAttack = false;
    }
  }

  restartLevel(): void {
    this.closeDialogs();
    this.session.restart();
    this.resetView();
  }

  nextLevel(): void {
    this.closeDialogs();
    this.session.next();
    this.resetView();
  }

  previousLevel(): void {
    this.closeDialogs();
    this.session.previous();
    this.resetView();
  }

  loadLevel(index: number): void {
    this.closeDialogs();
    if (this.session.goTo(index)) this.resetView();
  }

  toggleHint(): void {
    this.session.toggleHint();
    this.updateHud();
  }

  toggleCheat(key: Parameters<HackSession["toggleCheat"]>[0]): void {
    this.session.toggleCheat(key);
    this.updateHud();
  }

  cheatAction(action: Parameters<HackSession["cheatAction"]>[0]): void {
    this.session.cheatAction(action);
    this.updateHud();
  }

  private resetView(): void {
    this.camX = 0;
    this.particles = [];
    this.floaters = [];
    this.lastPhase = "menu";
  }

  /* -------------------------------- input -------------------------------- */

  private bindInput(): void {
    this.input.on("pointerdown", this.handlePointerDown, this);
    this.input.on("pointerup", this.handlePointerUp, this);
    this.input.on("pointerupoutside", this.handlePointerUp, this);
    this.input.keyboard?.on("keydown", this.handleKeyDown, this);
    this.input.keyboard?.on("keyup", this.handleKeyUp, this);
    window.addEventListener("blur", this.handleBlur);
  }

  private readonly handleBlur = (): void => {
    this.keys.l = this.keys.r = this.keys.j = this.keys.a = false;
    this.pointerAttack = false;
  };

  private readonly handlePointerDown = (): void => {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (this.session.phase === "menu") {
      this.shell.hideDialog("menu");
      this.startRun();
      return;
    }
    this.pointerAttack = true;
  };

  private readonly handlePointerUp = (): void => {
    this.pointerAttack = false;
  };

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (this.shell.isDialogOpen()) {
      if (event.code === "Enter" && this.shell.isDialogOpen("menu")) {
        event.preventDefault();
        this.shell.hideDialog("menu");
        this.startRun();
      }
      return;
    }
    switch (event.code) {
      case "ArrowLeft":
      case "KeyA":
        event.preventDefault();
        this.keys.l = true;
        break;
      case "ArrowRight":
      case "KeyD":
        event.preventDefault();
        this.keys.r = true;
        break;
      case "ArrowUp":
      case "KeyW":
      case "Space":
        event.preventDefault();
        this.keys.j = true;
        break;
      case "KeyJ":
      case "KeyX":
      case "KeyF":
        event.preventDefault();
        this.keys.a = true;
        break;
      case "Enter":
        event.preventDefault();
        this.handleEnter();
        break;
      case "KeyH":
        event.preventDefault();
        this.toggleHelp();
        break;
      case "KeyC":
        event.preventDefault();
        this.toggleCheats();
        break;
      case "KeyR":
        event.preventDefault();
        this.restartLevel();
        break;
      case "KeyI":
        event.preventDefault();
        this.toggleHint();
        break;
      case "KeyB":
        event.preventDefault();
        this.togglePad();
        break;
      case "KeyM":
        event.preventDefault();
        this.toggleSound();
        break;
      case "BracketLeft":
        event.preventDefault();
        this.previousLevel();
        break;
      case "BracketRight":
        event.preventDefault();
        this.nextLevel();
        break;
      default:
        break;
    }
  };

  private readonly handleKeyUp = (event: KeyboardEvent): void => {
    switch (event.code) {
      case "ArrowLeft":
      case "KeyA":
        this.keys.l = false;
        break;
      case "ArrowRight":
      case "KeyD":
        this.keys.r = false;
        break;
      case "ArrowUp":
      case "KeyW":
      case "Space":
        this.keys.j = false;
        break;
      case "KeyJ":
      case "KeyX":
      case "KeyF":
        this.keys.a = false;
        break;
      default:
        break;
    }
  };

  private handleEnter(): void {
    if (this.session.phase === "menu") {
      this.shell.hideDialog("menu");
      this.startRun();
      return;
    }
    if (this.session.phase === "end") {
      if (this.session.sim.winner === 0) this.nextLevel();
      else this.restartLevel();
    }
  }

  private readInput(): { l: boolean; r: boolean; j: boolean; a: boolean } {
    const held = (control: string): boolean => this.shell.isControlDown(0, control);
    return {
      l: this.keys.l || held("left"),
      r: this.keys.r || held("right"),
      j: this.keys.j || held("up") || held("jump"),
      a: this.keys.a || held("attack") || this.pointerAttack,
    };
  }

  private pollPad(): void {
    if (this.shell.consumePress(0, "hint")) this.toggleHint();
    if (this.shell.consumePress(0, "sound")) this.toggleSound();
  }

  private togglePad(): void {
    this.padVisible = !this.padVisible;
    this.shell.setPadsVisible(this.padVisible);
    this.showBanner(this.padVisible ? "PAD ON" : "PAD OFF", 700);
  }

  private toggleSound(): void {
    this.synth.enabled = !this.synth.enabled;
    this.showBanner(this.synth.enabled ? "SUARA ON" : "SUARA OFF", 700);
    if (this.synth.enabled) this.synth.play(440, 0.05, "square", 0.02);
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

  private startRun(): void {
    if (this.session.phase !== "menu") return;
    this.session.start();
  }

  private closeDialogs(): void {
    for (const name of ["menu", "result", "help", "cheats", "levels"]) this.shell.hideDialog(name);
  }

  /* -------------------------------- camera -------------------------------- */

  private updateCamera(dt: number): void {
    const me = this.session.sim.players[0];
    if (me) {
      const maxCam = Math.max(0, this.session.sim.level.w - this.viewW);
      const target = clamp(me.x - this.viewW * 0.38, 0, maxCam);
      this.camX += (target - this.camX) * Math.min(1, dt * 7);
      this.camX = clamp(this.camX, 0, maxCam);
    }
    this.shakeT = Math.max(0, this.shakeT - dt);
    if (this.shakeT > 0) {
      const k = this.shakeT / 0.3;
      this.shakeX = (Math.random() - 0.5) * 2 * this.shakeMag * k;
      this.shakeY = (Math.random() - 0.5) * 2 * this.shakeMag * k;
    } else {
      this.shakeX = 0;
      this.shakeY = 0;
      this.shakeMag = 0;
    }
  }

  private shake(mag: number): void {
    this.shakeT = 0.3;
    this.shakeMag = Math.max(this.shakeMag, mag);
  }

  private sx(x: number): number {
    return (x - this.camX) * this.s + this.shakeX;
  }

  private sy(y: number): number {
    return y * this.s + this.shakeY;
  }

  /* ------------------------------- rendering ------------------------------- */

  private render(): void {
    const width = Math.max(1, this.scale.width);
    const height = Math.max(1, this.scale.height);
    this.ensureLevelVisuals();
    this.drawBackground(width, height);
    this.drawWorld();
    this.drawFx();
    this.drawTexts(width, height);
  }

  private ensureLevelVisuals(): void {
    const key = String(this.session.levelIndex);
    if (key === this.levelKey) return;
    this.levelKey = key;
    this.stars = genStars(this.session.level.seed);
    this.camX = 0;
  }

  private drawBackground(width: number, height: number): void {
    const g = this.bgG;
    if (!g) return;
    g.clear();
    const w = Math.max(1, Math.round(width));
    const hgt = Math.max(1, Math.round(height));

    pixelRect(g, 0, 0, w, hgt, ART.sky);

    // Horizon dither: a coarse checker between the sky and the far hills.
    const bandY = Math.round(360 * this.s);
    const bandH = Math.max(8, Math.round(60 * this.s));
    ditherFill(g, 0, bandY, w, bandH, ART.sky, ART.hillFar, DITHER.check25, 4);

    // Stamp stars, twinkling by palette step instead of alpha.
    const span = this.viewW + 60;
    for (const star of this.stars) {
      const wx = ((((star.x - this.camX * 0.12) % span) + span) % span) - 30;
      if (wx < -2 || wx > this.viewW + 2) continue;
      const bright = Math.sin(this.visualT * 1.5 + star.p) > 0;
      const size = star.r > 1.2 ? 2 : 1;
      pixelRect(
        g,
        Math.round(wx * this.s),
        Math.round(star.y * this.s),
        size,
        size,
        bright ? ART.star : ART.starDim,
      );
    }

    // Moon: a pixel-stepped disc with stamped craters.
    const mr = Math.max(4, Math.round(22 * this.s));
    const mx = Math.round((this.viewW * 0.78 - this.camX * 0.03) * this.s);
    const my = Math.round(86 * this.s);
    pixelEllipse(g, mx, my, mr, mr, ART.moon);
    pixelEllipse(g, mx + Math.round(mr * 0.4), my - Math.round(mr * 0.3), Math.max(1, Math.round(mr * 0.5)), Math.max(1, Math.round(mr * 0.5)), ART.moonShade);
    pixelEllipse(g, mx - Math.round(mr * 0.45), my + Math.round(mr * 0.35), Math.max(1, Math.round(mr * 0.3)), Math.max(1, Math.round(mr * 0.3)), ART.moonShade);
    pixelEllipse(g, mx - Math.round(mr * 0.05), my + Math.round(mr * 0.55), Math.max(1, Math.round(mr * 0.2)), Math.max(1, Math.round(mr * 0.2)), ART.moonShade);

    this.drawHills(g, 0.25, 430, 60, ART.hillFar, 1.3, 4.1);
    this.drawHills(g, 0.5, 480, 46, ART.hillNear, 2.7, 0.6);
  }

  /** Stepped ridge line: one column of flat colour per 8px strip. */
  private drawHills(
    g: Phaser.GameObjects.Graphics,
    par: number,
    base: number,
    amp: number,
    color: number,
    s1: number,
    s2: number,
  ): void {
    const step = 8;
    const bottom = Math.round(WORLD_H * this.s);
    for (let x = 0; x <= this.viewW + step; x += step) {
      const wx = x + this.camX * par;
      const y = base - (Math.sin(wx * 0.004 + s1) * amp + Math.sin(wx * 0.011 + s2) * amp * 0.5);
      const left = Math.round(x * this.s);
      const top = Math.round(y * this.s);
      pixelRect(g, left, top, Math.ceil(step * this.s) + 1, bottom - top, color);
    }
  }

  private drawWorld(): void {
    const g = this.worldG;
    if (!g) return;
    g.clear();
    const level = this.session.sim.level;
    const t = this.visualT;

    // Pit spikes between platforms, drawn as stepped triangles.
    for (let i = 0; i < level.plats.length - 1; i += 1) {
      const a = level.plats[i];
      const b = level.plats[i + 1];
      if (!a || !b) continue;
      const g0 = a.x + a.w;
      const g1 = b.x;
      if (g1 - g0 < 12 || g1 < this.camX - 40 || g0 > this.camX + this.viewW + 40) continue;
      for (let x = g0 + 4; x < g1 - 4; x += 14) {
        this.drawSpike(g, x + 7);
      }
    }

    // Beveled platform slabs with a dithered underside.
    for (const pl of level.plats) {
      if (pl.x + pl.w < this.camX - 40 || pl.x > this.camX + this.viewW + 40) continue;
      const x = Math.round(this.sx(pl.x));
      const y = Math.round(this.sy(pl.y));
      const pw = Math.max(2, Math.round(pl.w * this.s));
      const ph = Math.max(4, Math.round(16 * this.s));
      bevelRect(g, x, y, pw, ph, {
        fill: ART.platform,
        light: ART.platformLip,
        dark: ART.platformDark,
        thickness: 2,
      });
      ditherFill(g, x + 2, y + ph - 6, Math.max(0, pw - 4), 4, ART.platform, ART.platformDark, DITHER.check25, 2);
      pixelRect(g, x + 2, y + ph - 2, Math.max(0, pw - 4), 2, ART.platformDark);
    }

    // Checkpoint post.
    const me = this.session.sim.players[0];
    const cpColor = me?.cpSet ? ART.checkpoint : ART.checkpointOff;
    const cpx = Math.round(this.sx(level.cpX));
    const cpy = Math.round(this.sy(level.cpY));
    pixelLine(g, cpx, cpy, cpx, cpy - Math.round(44 * this.s), ART.pole, Math.max(1, Math.round(3 * this.s)));
    const bulb = Math.max(2, Math.round((5 + (me?.cpSet && Math.sin(t * 4) > 0 ? 2 : 0)) * this.s));
    pixelEllipse(g, cpx, cpy - Math.round(48 * this.s), bulb, bulb, cpColor);
    pixelEllipseOutline(g, cpx, cpy - Math.round(48 * this.s), bulb, bulb, ART.ink, 1);

    // Finish flag: stepped pennant on a pole.
    const fx = Math.round(this.sx(level.flagX));
    const fy = Math.round(this.sy(level.flagY));
    const topY = fy - Math.round(92 * this.s);
    pixelLine(g, fx, fy, fx, topY, ART.pole, Math.max(1, Math.round(3 * this.s)));
    const wave = Math.sin(t * 5) > 0 ? 2 : 0;
    for (let row = 0; row < 20; row += 2) {
      const len = Math.max(2, Math.round((20 - row) * 1.9 * this.s) + wave);
      pixelRect(g, fx, topY + row, len, 2, row % 4 === 0 ? ART.flag : ART.flagInk);
    }

    // Healing hearts.
    for (const heart of this.session.sim.hearts) {
      if (heart.taken) continue;
      const hx = Math.round(this.sx(heart.x));
      const hy = Math.round(this.sy(heart.y - 26 + Math.sin(t * 3 + heart.id) * 4));
      this.drawHeart(g, hx, hy);
    }

    // Foes then racers.
    for (const enemy of this.session.sim.enemies) {
      if (enemy.hp <= 0) continue;
      if (enemy.x < this.camX - 60 || enemy.x > this.camX + this.viewW + 60) continue;
      this.drawStickman(g, {
        x: enemy.x,
        y: enemy.y,
        color: enemy.type === "brute" ? ART.enemyBrute : ART.enemy,
        face: enemy.face,
        run: enemy.run,
        moving: true,
        grounded: true,
        scale: SPEC[enemy.type].scale,
        isEnemy: true,
        brute: enemy.type === "brute",
        atkT: enemy.atkT,
        hurtT: enemy.hurtT,
        t,
      });
      const sc = SPEC[enemy.type].scale;
      const bw = Math.round(26 * this.s);
      const bx = Math.round(this.sx(enemy.x) - bw / 2);
      const by = Math.round(this.sy(enemy.y - 52 * sc));
      this.drawMeter(g, bx, by, bw, clamp(enemy.hp / enemy.maxHp, 0, 1), ART.enemy);
    }
    for (const player of this.session.sim.players) {
      this.drawStickman(g, {
        x: player.x,
        y: player.y,
        color: player.slot === 1 ? ART.heroAlt : ART.hero,
        face: player.face,
        run: player.run,
        moving: Math.abs(player.vx) > 10 && player.onGround,
        grounded: player.onGround,
        scale: 1,
        isEnemy: false,
        atkT: player.atkT,
        hurtT: player.hurtT,
        dead: player.dead,
        deadT: player.deadT,
        invuln: player.invuln,
        landT: player.landT,
        stun: player.stun,
        slot: player.slot,
        t,
      });
      if (!player.dead) {
        const bw = Math.round(30 * this.s);
        const bx = Math.round(this.sx(player.x) - bw / 2);
        const by = Math.round(this.sy(player.y - 64));
        this.drawMeter(g, bx, by, bw, clamp(player.hp / PLAYER_HP, 0, 1), player.slot === 1 ? ART.heroAlt : ART.hero);
      }
    }
  }

  private drawSpike(g: Phaser.GameObjects.Graphics, worldX: number): void {
    const cx = Math.round(this.sx(worldX));
    const baseY = Math.round(this.sy(616));
    const topY = Math.round(this.sy(598));
    const height = Math.max(2, baseY - topY);
    const half = Math.max(2, Math.round(7 * this.s));
    for (let row = 0; row < height; row += 2) {
      const span = Math.round(half * (1 - row / height));
      pixelRect(g, cx - span, baseY - row - 2, span * 2 + 1, 2, row < height / 2 ? ART.spike : ART.spikeDeep);
    }
  }

  private drawHeart(g: Phaser.GameObjects.Graphics, x: number, y: number): void {
    const cell = Math.max(1, Math.round(this.s));
    const ox = x - 3 * cell;
    for (let row = 0; row < HEART_ROWS.length; row += 1) {
      const line = HEART_ROWS[row] ?? "";
      for (let col = 0; col < line.length; col += 1) {
        if (line[col] !== "1") continue;
        pixelRect(g, ox + col * cell, y + row * cell, cell, cell, ART.heart);
      }
    }
    pixelRect(g, ox + cell, y + cell, cell, cell, ART.heartLight);
  }

  private drawMeter(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    width: number,
    k: number,
    color: number,
  ): void {
    const w = Math.max(2, Math.round(width));
    const fill = Math.round(w * clamp(k, 0, 1));
    pixelRect(g, x - 1, y - 1, w + 2, 5, ART.ink);
    pixelRect(g, x, y, w, 3, ART.hudTrack);
    if (fill > 0) pixelRect(g, x, y, fill, 3, color);
  }

  private drawStickman(
    g: Phaser.GameObjects.Graphics,
    o: {
      x: number;
      y: number;
      color: number;
      face: number;
      run: number;
      moving: boolean;
      grounded: boolean;
      scale: number;
      isEnemy: boolean;
      brute?: boolean;
      atkT?: number;
      hurtT?: number;
      dead?: boolean;
      deadT?: number;
      invuln?: number;
      landT?: number;
      stun?: number;
      slot?: number;
      t: number;
    },
  ): void {
    const sc = this.s * o.scale;
    const ox = Math.round(this.sx(o.x));
    const oy = Math.round(this.sy(o.y));
    let fade = 1;
    if (o.dead) fade = Math.max(0, (o.deadT ?? 0) / 1.2);
    else if ((o.invuln ?? 0) > 0) fade = 0.6 + 0.3 * Math.sin(o.t * 26);
    if (fade <= 0.34) return;
    const flash = (o.hurtT ?? 0) > 0 && Math.floor(o.t * 30) % 2 === 0;
    const color = flash ? ART.white : fade < 0.67 ? VGA.gray : o.color;
    const moving = o.isEnemy ? true : o.moving;
    const grounded = o.isEnemy ? true : o.grounded;
    const bob = grounded && !moving ? Math.sin(o.t * 2.6 + (o.slot ?? 0) * 2) * 1.3 : 0;
    const rot = o.dead
      ? o.face * 1.4 * Math.min(1, Math.max(0, (1.2 - (o.deadT ?? 0)) / 0.25))
      : o.isEnemy && (o.atkT ?? 0) > 0
        ? o.face * 0.14
        : 0;
    const cos = Math.cos(rot);
    const sin = Math.sin(rot);
    const P = (lx: number, ly: number): [number, number] => {
      const rx = lx * cos - (ly + bob) * sin;
      const ry = lx * sin + (ly + bob) * cos;
      return [Math.round(ox + rx * sc), Math.round(oy + ry * sc)];
    };
    const limb = Math.max(1, Math.round((o.isEnemy ? 3 : 3.4) * this.s * o.scale));
    const line = (x1: number, y1: number, x2: number, y2: number): void => {
      const a = P(x1, y1);
      const b = P(x2, y2);
      pixelLine(g, a[0], a[1], b[0], b[1], color, limb);
    };
    const hip = o.isEnemy ? -20 : -24;
    const sh = o.isEnemy ? -32 : -38;
    const head = o.isEnemy ? -40 : -47;
    const hr = Math.max(3, Math.round((o.isEnemy ? 5.6 : 6.6) * sc));

    let a1: number;
    let a2: number;
    if (!grounded) {
      a1 = 0.6;
      a2 = -0.45;
    } else if (moving) {
      a1 = Math.sin(o.run) * 0.75;
      a2 = Math.sin(o.run + Math.PI) * 0.75;
    } else {
      a1 = 0.14;
      a2 = -0.14;
    }
    const fy = grounded ? 0 : -7;
    const lift1 = moving && grounded ? Math.max(0, Math.cos(o.run)) * 4 : 0;
    const lift2 = moving && grounded ? Math.max(0, Math.cos(o.run + Math.PI)) * 4 : 0;
    line(0, hip, Math.sin(a1) * 13 * o.face, fy - lift1);
    line(0, hip, Math.sin(a2) * 13 * o.face, fy - lift2);
    line(0, hip, 0, sh);

    const headPt = P(0, head);
    pixelEllipse(g, headPt[0], headPt[1], hr, hr, ART.ink);
    pixelEllipseOutline(g, headPt[0], headPt[1], hr, hr, color, Math.max(1, Math.round(2 * this.s)));

    if (o.isEnemy) {
      line(0, sh + 3, o.face * 10, sh + 7 + Math.sin(o.run) * 2);
      line(0, sh + 3, o.face * 9, sh + 11 - Math.sin(o.run) * 2);
      if (o.brute) {
        line(-4, head - hr, -7, head - hr - 6);
        line(4, head - hr, 7, head - hr - 6);
      }
      return;
    }

    // Back arm.
    line(0, sh, -o.face * 9, sh + 9 + (moving ? Math.sin(o.run) * 3 : 0));
    // Sword arm + blade.
    const prog = (o.atkT ?? 0) > 0 ? 1 - (o.atkT ?? 0) / SWING.t : -1;
    const th = prog >= 0 ? -1.35 + prog * 2.35 : -0.45;
    const ang = o.face === 1 ? th : Math.PI - th;
    const hx = Math.cos(ang) * 13;
    const hy = sh + Math.sin(ang) * 13;
    line(0, sh, hx, hy);
    const hand = P(hx, hy);
    const blade = P(hx + Math.cos(ang) * 24, hy + Math.sin(ang) * 24);
    pixelLine(g, hand[0], hand[1], blade[0], blade[1], ART.blade, Math.max(2, Math.round(3 * this.s * o.scale)));
    if (prog >= 0) {
      const a0 = o.face === 1 ? -1.35 : Math.PI + 1.35;
      const lo = Math.min(a0, ang);
      const hi = Math.max(a0, ang);
      const center = P(0, sh);
      for (let radius = 20; radius <= 38; radius += 6) {
        for (let i = 0; i <= 10; i += 1) {
          const a = lo + ((hi - lo) * i) / 10;
          const px = Math.round(center[0] + Math.cos(a) * radius * sc);
          const py = Math.round(center[1] + Math.sin(a) * radius * sc);
          pixelRect(g, px, py, 2, 2, radius < 26 ? ART.trailDim : ART.trail);
        }
      }
    }
    if ((o.stun ?? 0) > 0) {
      for (let k = 0; k < 3; k += 1) {
        const a = o.t * 5 + k * 2.09;
        const pt = P(Math.cos(a) * 11, head - 11 + Math.sin(a) * 4);
        pixelRect(g, pt[0] - 1, pt[1] - 1, 3, 3, ART.trail);
      }
    }
  }

  private drawFx(): void {
    const g = this.fxG;
    if (!g) return;
    g.clear();

    for (const p of this.particles) {
      const k = 1 - p.t / p.life;
      if (k <= 0) continue;
      const x = Math.round(this.sx(p.x));
      const y = Math.round(this.sy(p.y));
      if (p.kind === "ring") {
        const radius = Math.max(2, Math.round((p.r + (1 - k) * 30) * this.s));
        pixelEllipseOutline(g, x, y, radius, radius, p.color, 2);
      } else if (p.kind === "confetti") {
        const w = Math.max(1, Math.round((p.r * this.s) / 2));
        pixelRect(g, x, y, w, Math.max(2, Math.round(w * 1.6)), p.color);
      } else {
        const size = Math.max(1, Math.round(p.r * k * this.s));
        pixelRect(g, x, y, size, size, p.color);
      }
    }

    let node = 0;
    for (const f of this.floaters) {
      const text = this.floaterTexts[node];
      node += 1;
      if (!text) break;
      text
        .setText(f.txt)
        .setColor(f.color)
        .setPosition(Math.round(this.sx(f.x)), Math.round(this.sy(f.y) - f.t * 34 * this.s))
        .setAlpha(Math.max(0, 1 - f.t / 0.8))
        .setVisible(true);
    }
    for (; node < this.floaterTexts.length; node += 1) {
      this.floaterTexts[node]?.setVisible(false);
    }
  }

  private drawTexts(width: number, height: number): void {
    this.bannerText?.setPosition(Math.round(width / 2), Math.round(height * 0.26));
    this.hintText
      ?.setText(this.session.hintOn ? hintLine(this.session.sim) : "")
      .setPosition(10, Math.round(height - 10))
      .setOrigin(0, 1);
  }

  /* -------------------------------- effects -------------------------------- */

  private puff(x: number, y: number, color: number, n: number, spd: number, grav: number): void {
    for (let i = 0; i < n; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const sp = spd * (0.3 + Math.random() * 0.7);
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - spd * 0.3,
        t: 0,
        life: 0.4 + Math.random() * 0.3,
        color,
        r: 1.5 + Math.random() * 2.5,
        grav,
        kind: "dot",
      });
    }
    this.trimParticles();
  }

  private ring(x: number, y: number, color: number): void {
    this.particles.push({ x, y, vx: 0, vy: 0, t: 0, life: 0.45, color, r: 6, grav: 0, kind: "ring" });
  }

  private floater(x: number, y: number, txt: string, color: string): void {
    this.floaters.push({ x, y, txt, color, t: 0 });
    if (this.floaters.length > this.floaterTexts.length) this.floaters.splice(0, this.floaters.length - this.floaterTexts.length);
  }

  private confetti(x: number, y: number): void {
    const colors = [VGA.yellow, VGA.cyan, VGA.magenta, VGA.lime, VGA.red];
    for (let i = 0; i < 36; i += 1) {
      this.particles.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 320,
        vy: -120 - Math.random() * 260,
        t: 0,
        life: 0.9 + Math.random() * 0.5,
        color: colors[i % colors.length] ?? VGA.white,
        r: 2 + Math.random() * 3,
        grav: 700,
        kind: "confetti",
      });
    }
    this.trimParticles();
  }

  private trimParticles(): void {
    if (this.particles.length > MAX_PARTICLES) this.particles.splice(0, this.particles.length - MAX_PARTICLES);
  }

  private updateParticles(dt: number): void {
    for (const p of this.particles) {
      p.t += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.grav * dt;
    }
    this.particles = this.particles.filter((p) => p.t < p.life);
    for (const f of this.floaters) f.t += dt;
    this.floaters = this.floaters.filter((f) => f.t < 0.8);
  }

  private spawnFx(event: SimEvent): void {
    const mine = event.slot === 0;
    switch (event.k) {
      case "jump":
        this.puff(event.x, event.y, ART.dust, 5, 60, 300);
        this.synth.play(300, 0.09, "square", 0.025, 160);
        break;
      case "land":
        this.puff(event.x, event.y, ART.dust, 6, 70, 300);
        this.synth.play(140, 0.05, "square", 0.02);
        break;
      case "hit":
        this.puff(event.x, event.y, ART.trail, 7, 130, 400);
        this.floater(event.x, event.y - 10, `-${event.n ?? 0}`, hex(ART.trail));
        this.shake(3);
        this.synth.play(200, 0.06, "sawtooth", 0.03, -80);
        break;
      case "die":
        this.puff(event.x, event.y, ART.enemy, 12, 160, 500);
        this.ring(event.x, event.y, ART.enemy);
        this.shake(4);
        this.synth.play(520, 0.12, "triangle", 0.04, 200);
        break;
      case "hurt":
        this.puff(event.x, event.y, ART.hurt, 8, 120, 400);
        this.shake(mine ? 7 : 2);
        if (mine) this.synth.play(110, 0.12, "square", 0.04);
        break;
      case "dead":
        this.puff(event.x, event.y, ART.dust, 16, 180, 500);
        this.ring(event.x, event.y, ART.dust);
        this.shake(mine ? 9 : 3);
        break;
      case "heal":
        this.floater(event.x, event.y - 20, "+25", hex(ART.heal));
        this.puff(event.x, event.y - 20, ART.heal, 8, 80, -60);
        this.synth.play(660, 0.1, "triangle", 0.035, 120);
        break;
      case "cp":
        this.ring(event.x, event.y - 20, ART.heal);
        if (mine) {
          this.showBanner("CHECKPOINT \u2713", 900);
          this.synth.play(587, 0.12, "triangle", 0.04);
        }
        break;
      case "spawn":
        this.ring(event.x, event.y - 20, ART.magic);
        break;
      case "win":
        this.confetti(event.x, event.y);
        this.synth.win();
        break;
      default:
        break;
    }
  }

  /* -------------------------------- banners -------------------------------- */

  private showBanner(text: string, ms = 1200): void {
    const node = this.bannerText;
    if (!node) return;
    node.setText(text).setAlpha(1);
    this.bannerUntil = this.clockMs + ms;
  }

  private updateBanner(): void {
    const node = this.bannerText;
    if (!node) return;
    if (this.session.phase === "menu") {
      node.setText("SIAP \u2014 Enter / ketuk arena untuk mulai").setAlpha(0.9);
      return;
    }
    if (this.session.phase === "end" && this.clockMs >= this.bannerUntil && !this.shell.isDialogOpen()) {
      node
        .setText(this.session.sim.winner === 0 ? "MENANG! Enter lanjut \u00b7 R ulang" : "KALAH \u00b7 Enter / R ulang")
        .setAlpha(0.9);
      return;
    }
    if (this.clockMs >= this.bannerUntil) node.setAlpha(0);
  }

  private syncPhase(): void {
    const phase = this.session.phase;
    if (phase === this.lastPhase) return;
    if (phase === "count") {
      const suffix = this.session.endless ? " ENDLESS" : `/${CAMPAIGN_LEVELS}`;
      this.showBanner(`LEVEL ${this.session.levelIndex}${suffix} \u00b7 ${this.session.level.name}`, 1500);
    } else if (phase === "play" && this.lastPhase === "count") {
      const first = this.session.sim.first === 0;
      this.showBanner(first ? "GO! KAMU DULUAN" : "GO! BOT DULUAN", 1300);
    } else if (phase === "end") {
      this.showBanner("FINISH!", 1200);
    }
    this.lastPhase = phase;
  }

  /* ---------------------------------- HUD ---------------------------------- */

  private updateHud(): void {
    const sim = this.session.sim;
    const me = sim.players[0];
    this.shell.setChip(
      "level",
      this.session.endless ? `E${this.session.levelIndex}` : `${this.session.levelIndex}/${CAMPAIGN_LEVELS}`,
    );
    this.shell.setChip("hp", String(Math.max(0, Math.ceil(me?.hp ?? 0))));
    this.shell.setChip("kills", String(me?.kills ?? 0));
    this.shell.setChip("score", String(sim.score));
    this.shell.setChip("progress", `${Math.round(clamp(((me?.x ?? 0) / Math.max(1, sim.level.flagX)) * 100, 0, 100))}%`);
    this.shell.setChip("best", String(this.session.bestScore));
    this.shell.setChip("status", this.statusText());
  }

  private statusText(): string {
    const sim = this.session.sim;
    if (sim.phase === "menu") return "Siap";
    if (sim.phase === "count") return "Bersiap";
    if (sim.phase === "play") return "Balapan";
    return sim.winner === 0 ? "Menang" : "Kalah";
  }

  /* -------------------------------- dialogs -------------------------------- */

  private showMenu(): void {
    this.shell.showDialog("menu", {
      title: "Siap bertarung?",
      wide: true,
      body: h(
        "div",
        {},
        h("p", {
          text: `Balapan ke bendera melawan BOT. Level ${this.session.levelIndex}: ${this.session.level.name}.`,
        }),
        h("ul", {},
          h("li", { text: "Tebas musuh, lompati jurang, dan capai bendera lebih dulu." }),
          h("li", { text: "Tahan serang untuk combo damage lebih besar. Hati memulihkan 25 HP." }),
          h("li", { text: "Checkpoint hijau menyimpan titik respawn. Jatuh ke jurang: -25 HP." }),
        ),
      ),
      actions: [
        {
          label: "Mulai",
          variant: "primary",
          onClick: () => this.startRun(),
        },
      ],
    });
  }

  private handleEnd(result: HackResult): void {
    this.updateHud();
    const next = levelConfig(result.level + 1);
    const lines = [
      `Level ${result.level}${result.endless ? " (endless)" : `/${CAMPAIGN_LEVELS}`} \u00b7 ${result.name}`,
      result.won ? "Kamu mencapai bendera lebih dulu!" : "Bot mencapai bendera lebih dulu. Coba lagi!",
      `Skor ${result.score} \u00b7 Kill ${result.kills} \u00b7 HP ${result.hp} \u00b7 Best ${result.bestScore}`,
    ];
    if (result.cheated) lines.push("Catatan: cheat dipakai di ronde ini.");
    else if (result.newBest) lines.push("Rekor baru!");
    if (result.campaignComplete) lines.push("Campaign selesai! Mode endless 101+ terbuka.");
    if (result.won) lines.push(`Berikutnya: level ${result.level + 1} \u2014 ${next.name}.`);

    const stats = h(
      "div",
      { class: "shell-stats" },
      h("div", { class: "shell-stat" }, h("b", { text: "Skor" }), h("span", { text: String(result.score) })),
      h("div", { class: "shell-stat" }, h("b", { text: "Kill" }), h("span", { text: String(result.kills) })),
      h("div", { class: "shell-stat" }, h("b", { text: "HP" }), h("span", { text: String(result.hp) })),
    );

    const actions: DialogAction[] = [{ label: "Ulangi", onClick: () => this.restartLevel() }];
    if (result.won) {
      actions.push({
        label: result.level >= CAMPAIGN_LEVELS ? "Mulai endless" : "Level berikutnya",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    } else {
      actions.push({ label: "Coba lagi", variant: "primary", onClick: () => this.restartLevel() });
    }

    this.shell.showDialog("result", {
      title: result.won ? "Menang!" : "Kalah",
      wide: true,
      body: h("div", {}, ...lines.map((line) => h("p", { text: line })), stats),
      actions,
    });
  }
}

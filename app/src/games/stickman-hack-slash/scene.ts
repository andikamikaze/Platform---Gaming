/*
 * Phaser view for Stickman Hack Slash. Rules, physics and combat live in
 * logic.ts/session.ts; this file draws the night side-scroller, the stickman
 * racers and effects, and turns keyboard, pointer and touch-pad input into
 * session input.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import { createAudioContext } from "../../core/audio/unlock";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  PLAYER_HP,
  SLOT_COLOR,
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

const SKY_TOP = 0x0b0e1a;
const SKY_BOTTOM = 0x151b38;
const HILL_FAR = 0x131a36;
const HILL_NEAR = 0x182148;
const PLATFORM = 0x1d2547;
const PLATFORM_EDGE = 0x5562b8;
const SPIKE = 0x4c1024;
const STAR = 0xcbd5e1;
const MOON = 0xe2e8f0;
const CHECKPOINT = 0x34d399;
const CHECKPOINT_OFF = 0x64748b;
const FLAG = 0xfde047;
const HEART = 0xf472b6;
const INK = 0x0b0e1a;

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

function hexColor(css: string): number {
  return Number.parseInt(css.replace("#", ""), 16) || 0xffffff;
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
    this.cameras.main.setBackgroundColor(SKY_TOP);
    this.bgG = this.add.graphics();
    this.worldG = this.add.graphics();
    this.fxG = this.add.graphics();

    const style = { fontFamily: "system-ui, sans-serif", fontStyle: "bold", color: "#e2e8f0" } as const;
    this.bannerText = this.add.text(0, 0, "", { ...style, fontSize: "18px" }).setOrigin(0.5, 0.5).setAlpha(0);
    this.hintText = this.add.text(0, 0, "", { ...style, fontSize: "11px", color: "#94a3b8" }).setAlpha(0.9);
    for (let i = 0; i < 16; i += 1) {
      this.floaterTexts.push(this.add.text(0, 0, "", { ...style, fontSize: "13px" }).setOrigin(0.5, 1).setAlpha(0));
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
    g.fillGradientStyle(SKY_TOP, SKY_TOP, SKY_BOTTOM, SKY_BOTTOM, 1);
    g.fillRect(0, 0, width, height);

    const span = this.viewW + 60;
    for (const star of this.stars) {
      const sx = ((((star.x - this.camX * 0.12) % span) + span) % span) - 30;
      const alpha = 0.35 + 0.35 * Math.sin(this.visualT * 1.5 + star.p);
      g.fillStyle(STAR, alpha);
      g.fillCircle(sx * this.s, star.y * this.s, Math.max(0.6, star.r * this.s));
    }

    g.fillStyle(MOON, 0.9);
    g.fillCircle((this.viewW * 0.78 - this.camX * 0.03) * this.s, 86 * this.s, 22 * this.s);

    this.drawHills(g, 0.25, 430, 60, HILL_FAR, 1.3, 4.1);
    this.drawHills(g, 0.5, 480, 46, HILL_NEAR, 2.7, 0.6);
  }

  private drawHills(
    g: Phaser.GameObjects.Graphics,
    par: number,
    base: number,
    amp: number,
    color: number,
    s1: number,
    s2: number,
  ): void {
    g.fillStyle(color, 1);
    g.beginPath();
    g.moveTo(0, WORLD_H * this.s);
    for (let x = 0; x <= this.viewW + 24; x += 24) {
      const wx = x + this.camX * par;
      const y = base - (Math.sin(wx * 0.004 + s1) * amp + Math.sin(wx * 0.011 + s2) * amp * 0.5);
      g.lineTo(x * this.s, y * this.s);
    }
    g.lineTo(this.viewW * this.s, WORLD_H * this.s);
    g.closePath();
    g.fillPath();
  }

  private drawWorld(): void {
    const g = this.worldG;
    if (!g) return;
    g.clear();
    const level = this.session.sim.level;
    const t = this.visualT;

    // Pit spikes (kept from the legacy art; below the visible band).
    g.fillStyle(SPIKE, 1);
    for (let i = 0; i < level.plats.length - 1; i += 1) {
      const a = level.plats[i];
      const b = level.plats[i + 1];
      if (!a || !b) continue;
      const g0 = a.x + a.w;
      const g1 = b.x;
      if (g1 - g0 < 12 || g1 < this.camX - 40 || g0 > this.camX + this.viewW + 40) continue;
      for (let x = g0 + 4; x < g1 - 4; x += 14) {
        g.fillTriangle(this.sx(x), this.sy(616), this.sx(x + 7), this.sy(598), this.sx(x + 14), this.sy(616));
      }
    }

    // Platforms.
    for (const pl of level.plats) {
      if (pl.x + pl.w < this.camX - 40 || pl.x > this.camX + this.viewW + 40) continue;
      g.fillStyle(PLATFORM, 1);
      g.fillRoundedRect(this.sx(pl.x), this.sy(pl.y), pl.w * this.s, 16 * this.s, 5 * this.s);
      g.lineStyle(2.5 * this.s, PLATFORM_EDGE, 1);
      g.lineBetween(this.sx(pl.x + 4), this.sy(pl.y + 1.5), this.sx(pl.x + pl.w - 4), this.sy(pl.y + 1.5));
    }

    // Checkpoint.
    const me = this.session.sim.players[0];
    const cpColor = me?.cpSet ? CHECKPOINT : CHECKPOINT_OFF;
    g.lineStyle(3 * this.s, cpColor, 1);
    g.lineBetween(this.sx(level.cpX), this.sy(level.cpY), this.sx(level.cpX), this.sy(level.cpY - 44));
    g.fillStyle(cpColor, 1);
    g.fillCircle(this.sx(level.cpX), this.sy(level.cpY - 48), (4.5 + (me?.cpSet ? Math.sin(t * 4) * 1.2 : 0)) * this.s);

    // Finish flag.
    g.lineStyle(3.5 * this.s, 0x94a3b8, 1);
    g.lineBetween(this.sx(level.flagX), this.sy(level.flagY), this.sx(level.flagX), this.sy(level.flagY - 92));
    const wv = Math.sin(t * 5) * 3;
    g.fillStyle(FLAG, 1);
    g.fillTriangle(
      this.sx(level.flagX),
      this.sy(level.flagY - 92),
      this.sx(level.flagX + 36 + wv),
      this.sy(level.flagY - 82),
      this.sx(level.flagX),
      this.sy(level.flagY - 72),
    );
    g.fillStyle(FLAG, 0.25 + 0.15 * Math.sin(t * 3));
    g.fillCircle(this.sx(level.flagX), this.sy(level.flagY - 4), 14 * this.s);

    // Hearts.
    for (const heart of this.session.sim.hearts) {
      if (heart.taken) continue;
      const hy = this.sy(heart.y - 26 + Math.sin(t * 3 + heart.id) * 4);
      const hx = this.sx(heart.x);
      g.fillStyle(HEART, 1);
      g.fillCircle(hx - 4 * this.s, hy - 2 * this.s, 5 * this.s);
      g.fillCircle(hx + 4 * this.s, hy - 2 * this.s, 5 * this.s);
      g.fillTriangle(hx - 8.5 * this.s, hy, hx + 8.5 * this.s, hy, hx, hy + 9 * this.s);
    }

    // Foes then racers.
    for (const enemy of this.session.sim.enemies) {
      if (enemy.hp <= 0) continue;
      if (enemy.x < this.camX - 60 || enemy.x > this.camX + this.viewW + 60) continue;
      this.drawStickman(g, {
        x: enemy.x,
        y: enemy.y,
        color: hexColor(SPEC[enemy.type].color),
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
      const bw = 26;
      const bx = this.sx(enemy.x - bw / 2);
      const by = this.sy(enemy.y - 52 * sc);
      g.fillStyle(0x1e2749, 1);
      g.fillRoundedRect(bx, by, bw * this.s, 3.5 * this.s, 2 * this.s);
      g.fillStyle(hexColor(SPEC[enemy.type].color), 1);
      g.fillRoundedRect(bx, by, bw * this.s * clamp(enemy.hp / enemy.maxHp, 0, 1), 3.5 * this.s, 2 * this.s);
    }
    for (const player of this.session.sim.players) {
      this.drawStickman(g, {
        x: player.x,
        y: player.y,
        color: hexColor(SLOT_COLOR[player.slot === 1 ? 1 : 0]),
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
        const bw = 30;
        const bx = this.sx(player.x - bw / 2);
        const by = this.sy(player.y - 64);
        g.fillStyle(0x1e2749, 1);
        g.fillRoundedRect(bx, by, bw * this.s, 3.5 * this.s, 2 * this.s);
        g.fillStyle(hexColor(SLOT_COLOR[player.slot === 1 ? 1 : 0]), 1);
        g.fillRoundedRect(bx, by, bw * this.s * clamp(player.hp / PLAYER_HP, 0, 1), 3.5 * this.s, 2 * this.s);
      }
    }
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
    const ox = this.sx(o.x);
    const oy = this.sy(o.y);
    let alpha = 1;
    if (o.dead) alpha = Math.max(0, (o.deadT ?? 0) / 1.2);
    else if ((o.invuln ?? 0) > 0) alpha = 0.6 + 0.3 * Math.sin(o.t * 26);
    if (alpha <= 0.01) return;
    const flash = (o.hurtT ?? 0) > 0 && Math.floor(o.t * 30) % 2 === 0;
    const color = flash ? 0xffffff : o.color;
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
      return [ox + rx * sc, oy + ry * sc];
    };
    const line = (x1: number, y1: number, x2: number, y2: number): void => {
      const a = P(x1, y1);
      const b = P(x2, y2);
      g.lineBetween(a[0], a[1], b[0], b[1]);
    };
    const width = (o.isEnemy ? 3 : 3.4) * this.s;
    g.lineStyle(width, color, alpha);
    const hip = o.isEnemy ? -20 : -24;
    const sh = o.isEnemy ? -32 : -38;
    const head = o.isEnemy ? -40 : -47;
    const hr = o.isEnemy ? 5.6 : 6.6;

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
    g.fillStyle(INK, alpha);
    g.fillCircle(headPt[0], headPt[1], hr * sc);
    g.lineStyle(width, color, alpha);
    g.strokeCircle(headPt[0], headPt[1], hr * sc);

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
    // Sword arm + blade + swing trail.
    const prog = (o.atkT ?? 0) > 0 ? 1 - (o.atkT ?? 0) / SWING.t : -1;
    const th = prog >= 0 ? -1.35 + prog * 2.35 : -0.45;
    const ang = o.face === 1 ? th : Math.PI - th;
    const hx = Math.cos(ang) * 13;
    const hy = sh + Math.sin(ang) * 13;
    line(0, sh, hx, hy);
    g.lineStyle(4 * this.s, 0xe2e8f0, alpha);
    const blade = P(hx + Math.cos(ang) * 24, hy + Math.sin(ang) * 24);
    const hand = P(hx, hy);
    g.lineBetween(hand[0], hand[1], blade[0], blade[1]);
    if (prog >= 0) {
      const a0 = o.face === 1 ? -1.35 : Math.PI + 1.35;
      const center = P(0, sh);
      g.fillStyle(0xfde047, 0.32 * (1 - prog));
      g.beginPath();
      g.moveTo(center[0], center[1]);
      g.arc(center[0], center[1], 38 * sc, Math.min(a0, ang), Math.max(a0, ang));
      g.closePath();
      g.fillPath();
    }
    if ((o.stun ?? 0) > 0) {
      g.fillStyle(0xfde047, 1);
      for (let k = 0; k < 3; k += 1) {
        const a = o.t * 5 + k * 2.09;
        const pt = P(Math.cos(a) * 11, head - 11 + Math.sin(a) * 4);
        g.fillCircle(pt[0], pt[1], 2 * this.s);
      }
    }
  }

  private drawFx(): void {
    const g = this.fxG;
    if (!g) return;
    g.clear();

    for (const p of this.particles) {
      const k = 1 - p.t / p.life;
      const alpha = Math.max(0, k);
      const x = this.sx(p.x);
      const y = this.sy(p.y);
      if (p.kind === "ring") {
        g.lineStyle(2.5 * this.s, p.color, alpha);
        g.strokeCircle(x, y, (p.r + (1 - k) * 30) * this.s);
      } else if (p.kind === "confetti") {
        g.fillStyle(p.color, alpha);
        g.fillRect(x - (p.r * this.s) / 2, y - (p.r * this.s) / 2, p.r * this.s, p.r * 1.6 * this.s);
      } else {
        g.fillStyle(p.color, alpha);
        g.fillCircle(x, y, Math.max(0.4, p.r * k) * this.s);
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
        .setPosition(this.sx(f.x), this.sy(f.y) - f.t * 34 * this.s)
        .setAlpha(Math.max(0, 1 - f.t / 0.8))
        .setVisible(true)
        .setFontSize(Math.max(10, 13 * this.s));
    }
    for (; node < this.floaterTexts.length; node += 1) {
      this.floaterTexts[node]?.setVisible(false);
    }
  }

  private drawTexts(width: number, height: number): void {
    this.bannerText?.setPosition(width / 2, height * 0.26);
    this.hintText
      ?.setText(this.session.hintOn ? hintLine(this.session.sim) : "")
      .setPosition(10, height - 10)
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
    const colors = [0xfde047, 0x7dd3fc, 0xf472b6, 0x34d399, 0xfda4af];
    for (let i = 0; i < 36; i += 1) {
      this.particles.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 320,
        vy: -120 - Math.random() * 260,
        t: 0,
        life: 0.9 + Math.random() * 0.5,
        color: colors[i % colors.length] ?? 0xffffff,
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
        this.puff(event.x, event.y, 0x64748b, 5, 60, 300);
        this.synth.play(300, 0.09, "square", 0.025, 160);
        break;
      case "land":
        this.puff(event.x, event.y, 0x64748b, 6, 70, 300);
        this.synth.play(140, 0.05, "square", 0.02);
        break;
      case "hit":
        this.puff(event.x, event.y, 0xfde047, 7, 130, 400);
        this.floater(event.x, event.y - 10, `-${event.n ?? 0}`, "#fde047");
        this.shake(3);
        this.synth.play(200, 0.06, "sawtooth", 0.03, -80);
        break;
      case "die":
        this.puff(event.x, event.y, hexColor(event.c ?? "#f87171"), 12, 160, 500);
        this.ring(event.x, event.y, hexColor(event.c ?? "#f87171"));
        this.shake(4);
        this.synth.play(520, 0.12, "triangle", 0.04, 200);
        break;
      case "hurt":
        this.puff(event.x, event.y, 0xef4444, 8, 120, 400);
        this.shake(mine ? 7 : 2);
        if (mine) this.synth.play(110, 0.12, "square", 0.04);
        break;
      case "dead":
        this.puff(event.x, event.y, 0x94a3b8, 16, 180, 500);
        this.ring(event.x, event.y, 0x94a3b8);
        this.shake(mine ? 9 : 3);
        break;
      case "heal":
        this.floater(event.x, event.y - 20, "+25", "#34d399");
        this.puff(event.x, event.y - 20, 0x34d399, 8, 80, -60);
        this.synth.play(660, 0.1, "triangle", 0.035, 120);
        break;
      case "cp":
        this.ring(event.x, event.y - 20, 0x34d399);
        if (mine) {
          this.showBanner("CHECKPOINT \u2713", 900);
          this.synth.play(587, 0.12, "triangle", 0.04);
        }
        break;
      case "spawn":
        this.ring(event.x, event.y - 20, 0x7dd3fc);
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

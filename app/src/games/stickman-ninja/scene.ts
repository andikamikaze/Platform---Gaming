/*
 * Phaser view for Stickman Ninja. Rules, stealth simulation and level data
 * live in logic.ts/session.ts; this file draws the dojo, the ninja, guards and
 * effects, and turns keyboard, pointer and touch-pad input into a game input.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  ALARM_MAX,
  GROUND_Y,
  type CheatAction,
  type CheatKey,
  type CheatState,
  type Guard,
  type InputState,
  type MatchFx,
  type MatchKind,
  type Racer,
  VIEW_H,
  VIEW_W,
  clamp,
  lerp,
  rayCircleT,
  rayRectT,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { type NinjaResult, NinjaSession, gadgetText, hintLine } from "./session";
import { NinjaAudio } from "./audio";

const HUD_INTERVAL_MS = 120;

const SKY = {
  top: 0x0b0f1a,
  bottom: 0x0e1424,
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
  private worldG: Phaser.GameObjects.Graphics | null = null;
  private entityG: Phaser.GameObjects.Graphics | null = null;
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
  private clockMs = 0;
  private hudAcc = 0;
  private readonly held: HeldKeys = { l: false, r: false, j: false, c: false, a: false, s1: false, s2: false };
  private taps = { j: 0, a: 0, s1: 0, s2: 0 };
  private particles: Particle[] = [];
  private scarf: Array<{ x: number; y: number }> = [];
  private toast: { text: string; until: number } | null = null;
  private padVisible = false;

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
    this.cameras.main.setBackgroundColor(SKY.top);
    this.bgG = this.add.graphics();
    this.worldG = this.add.graphics();
    this.entityG = this.add.graphics();
    this.frontG = this.add.graphics();
    this.fxG = this.add.graphics();

    const style = {
      fontFamily: "system-ui, sans-serif",
      fontStyle: "bold",
      color: "#e2e8f0",
    } as const;
    this.countText = this.add.text(0, 0, "", { ...style, fontSize: "88px", color: "#22d3ee" }).setOrigin(0.5).setAlpha(0);
    this.toastText = this.add
      .text(0, 0, "", { ...style, fontSize: "12px", backgroundColor: "rgba(15,21,38,0.92)", padding: { x: 10, y: 4 } })
      .setOrigin(0.5, 0)
      .setAlpha(0);
    this.promptText = this.add.text(0, 0, "", { ...style, fontSize: "11px", color: "#22d3ee" }).setOrigin(0.5).setAlpha(0);
    this.hintText = this.add.text(0, 0, "", { ...style, fontSize: "10px", color: "#7c8db5", wordWrap: { width: 520 } }).setAlpha(0);
    this.playerLabel = this.add.text(0, 0, "", { ...style, fontSize: "9px", color: "#22d3ee" }).setOrigin(0.5, 1).setAlpha(0);
    this.rivalLabel = this.add.text(0, 0, "", { ...style, fontSize: "9px", color: "#fb7185" }).setOrigin(0.5, 1).setAlpha(0);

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
    if (!frozen) {
      this.session.advance(dt, this.collectInput());
      this.taps = { j: 0, a: 0, s1: 0, s2: 0 };
      this.drainEvents();
    }
    this.updateParticles(dt);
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
    if (this.session.goTo(index)) this.resetView();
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
    this.camX = me ? clamp(me.x - VIEW_W * 0.42, 0, Math.max(0, width - VIEW_W)) : 0;
    this.bgKey = "";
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
  };

  private readonly handlePointerDown = (pointer: Phaser.Input.Pointer): void => {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (pointer.rightButtonDown()) this.held.a = true;
    else this.held.j = true;
  };

  private readonly handlePointerUp = (): void => {
    this.held.j = false;
    this.held.a = false;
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
    if (frozen) return;
    if (jump) this.taps.j += 1;
    if (action) this.taps.a += 1;
    if (smoke) this.taps.s1 += 1;
    if (stone) this.taps.s2 += 1;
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
    const s = Math.max(0.2, Math.min(width / VIEW_W, height / VIEW_H));
    this.projection = { s, ox: (width - VIEW_W * s) / 2, oy: (height - VIEW_H * s) / 2 };
    this.bgKey = "";
    this.camX = clamp(this.camX, 0, Math.max(0, this.session.match.layout.W - VIEW_W));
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
    const target = me ? clamp(me.x - VIEW_W * 0.42 + me.face * 50, 0, Math.max(0, width - VIEW_W)) : 0;
    this.camX = lerp(this.camX, target, Math.min(1, dt * 8));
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
    const reduce = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    const n = reduce ? Math.min(count, 3) : count;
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
    const colors = [0x22d3ee, 0xfbbf24, 0x34d399, 0xfb7185, 0xa78bfa];
    const reduce = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    const n = reduce ? 12 : 60;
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

  private drainEvents(): void {
    const match = this.session.match;
    for (const fx of match.fx.splice(0)) this.spawnFx(fx);
    for (const text of match.events.splice(0)) this.toastMsg(text);
  }

  private spawnFx(fx: MatchFx): void {
    const color = fx.color ? parseInt(fx.color.replace("#", ""), 16) : 0xe2e8f0;
    switch (fx.kind) {
      case "coin":
        this.burst(fx.x, fx.y, 5, 0xfde68a, 50, "spark");
        this.audio.coin();
        break;
      case "scroll":
        this.burst(fx.x, fx.y, 12, 0xfbbf24, 70, "spark");
        this.audio.scroll();
        break;
      case "checkpoint":
        this.audio.checkpoint();
        break;
      case "poof":
        this.burst(fx.x, fx.y, 12, 0xf87171, 80, "poof");
        this.audio.ko();
        break;
      case "alarm":
        this.burst(fx.x, fx.y, 14, 0xf87171, 90, "poof");
        this.audio.alarm();
        break;
      case "confetti":
        this.confetti(fx.x, fx.y);
        this.audio.win();
        break;
      case "jump":
        this.burst(fx.x, fx.y, 5, 0x334155, 40, "dust");
        this.audio.jump();
        break;
      case "double-jump":
        this.burst(fx.x, fx.y, 6, 0x67e8f9, 50, "dust");
        this.audio.doubleJump();
        break;
      case "smoke":
        this.burst(fx.x, fx.y, 10, 0xcbd5e1, 70, "poof");
        this.audio.smoke();
        break;
      case "stone":
        this.audio.stone();
        break;
      case "spark":
        this.burst(fx.x, fx.y, 4, color, 40, "spark");
        break;
      case "dust":
      default:
        this.burst(fx.x, fx.y, 4, color, 35, "dust");
        break;
    }
  }

  /* -------------------------------- render -------------------------------- */

  private render(): void {
    this.drawBackground();
    this.drawWorld();
    this.drawEntities();
    this.drawFront();
    this.drawParticles();
    this.drawTexts();
  }

  private drawBackground(): void {
    const g = this.bgG;
    if (!g) return;
    const width = this.scale.width;
    const height = this.scale.height;
    const key = `${Math.round(this.camX)}|${this.projection.s.toFixed(3)}|${width}x${height}`;
    if (key === this.bgKey) return;
    this.bgKey = key;
    g.clear();

    g.fillGradientStyle(SKY.top, SKY.top, SKY.bottom, SKY.bottom, 1);
    g.fillRect(0, 0, width, height);

    const { s, ox, oy } = this.projection;
    const layout = this.session.match.layout;
    const T = this.clockMs / 1000;
    for (const star of layout.stars) {
      const alpha = 0.3 + 0.3 * Math.sin(T * 1.5 + star[2]);
      g.fillStyle(0xe2e8f0, alpha);
      const size = Math.max(1, 1.6 * s);
      g.fillRect(ox + star[0] * s, oy + star[1] * s, size, size);
    }
    g.fillStyle(0xe2e8f0, 0.9);
    g.fillCircle(ox + (VIEW_W - 130 - this.camX * 0.03) * s, oy + 78 * s, 26 * s);

    g.fillStyle(0x0e1526, 1);
    g.beginPath();
    g.moveTo(0, height);
    for (const hill of layout.hills) g.lineTo(ox + (hill[0] - this.camX * 0.15) * s, oy + (GROUND_Y - 60 - hill[1]) * s);
    g.lineTo(width, height);
    g.closePath();
    g.fillPath();

    g.fillStyle(0x101a33, 1);
    for (const pagoda of layout.pagodas) {
      const px = ox + (pagoda[0] - this.camX * 0.4) * s;
      if (px < -80 || px > width + 80) continue;
      const bh = pagoda[1];
      for (let tier = 0; tier < 3; tier += 1) {
        const tw = 56 - tier * 14;
        const ty = oy + (GROUND_Y - 30 - tier * (bh / 3)) * s;
        g.beginPath();
        g.moveTo(px - (tw / 2 + 8) * s, ty);
        g.lineTo(px + (tw / 2 + 8) * s, ty);
        g.lineTo(px + (tw / 2 - 4) * s, ty - (bh / 3 - 6) * s);
        g.lineTo(px - (tw / 2 - 4) * s, ty - (bh / 3 - 6) * s);
        g.closePath();
        g.fillPath();
      }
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

    for (const lamp of layout.lamps) {
      const x = this.sx(lamp.x + 12);
      if (x < -120 || x > screenW + 120) continue;
      const y = this.sy(GROUND_Y - 70);
      const flicker = 1 + Math.sin(T * 7 + lamp.x) * 0.03;
      const radius = this.ss(lamp.r * flicker);
      g.fillStyle(0xfde68a, 0.05);
      g.fillCircle(x, y, radius);
      g.fillCircle(x, y, radius * 0.65);
      g.fillCircle(x, y, radius * 0.35);
      g.lineStyle(Math.max(1, 2 * s), 0x475569, 1);
      g.lineBetween(x, y, x, this.sy(GROUND_Y));
      g.fillStyle(0xfde68a, 0.9);
      g.fillCircle(x, y, Math.max(2, 4 * s));
    }

    const groundBottom = this.sy(VIEW_H);
    for (const ground of layout.grounds) {
      const x0 = this.sx(ground[0]);
      const x1 = this.sx(ground[1]);
      if (x1 < -60 || x0 > screenW + 60) continue;
      const gy = this.sy(GROUND_Y);
      const gh = Math.max(0, groundBottom - gy);
      g.fillStyle(0x131a2e, 1);
      g.fillRect(x0, gy, x1 - x0, gh);
      g.lineStyle(2 * s, 0x2b3a63, 1);
      g.lineBetween(x0, gy, x1, gy);
      g.fillStyle(0x0a0e1c, 1);
      g.fillRect(x0 - 3 * s, gy, 3 * s, gh);
      g.fillRect(x1, gy, 3 * s, gh);
    }

    for (const crate of layout.crates) {
      const x = this.sx(crate[0]);
      const y = this.sy(crate[1]);
      const w = this.ss(crate[2]);
      const hh = this.ss(crate[3]);
      if (x + w < -40 || x > screenW + 40) continue;
      g.fillStyle(0x1a2340, 1);
      g.fillRect(x, y, w, hh);
      g.lineStyle(Math.max(1, 1.5 * s), 0x31406e, 1);
      g.strokeRect(x, y, w, hh);
      g.lineStyle(Math.max(1, s), 0x31406e, 0.5);
      g.lineBetween(x, y, x + w, y + hh);
      g.lineBetween(x + w, y, x, y + hh);
    }

    for (const plat of layout.plats) {
      const x = this.sx(plat[0]);
      const y = this.sy(plat[1]);
      const w = this.ss(plat[2]);
      if (x + w < -40 || x > screenW + 40) continue;
      g.fillStyle(0x223055, 1);
      g.fillRoundedRect(x, y, w, Math.max(2, this.ss(6)), Math.max(1, this.ss(3)));
      g.lineStyle(Math.max(1, s), 0x3a4c85, 1);
      g.lineBetween(x, y, x + w, y);
    }

    for (const cp of layout.cps) {
      const x = this.sx(cp);
      if (x < -30 || x > screenW + 30) continue;
      const reached = (this.session.racer?.cpX ?? 0) >= cp;
      const color = reached ? 0x22d3ee : 0x475569;
      g.lineStyle(2 * s, color, 1);
      g.lineBetween(x, this.sy(GROUND_Y), x, this.sy(GROUND_Y - 26));
      g.fillStyle(color, 1);
      g.beginPath();
      g.moveTo(x, this.sy(GROUND_Y - 26));
      g.lineTo(x + this.ss(12 + Math.sin(T * 3 + cp) * 2), this.sy(GROUND_Y - 21));
      g.lineTo(x, this.sy(GROUND_Y - 16));
      g.closePath();
      g.fillPath();
    }

    const ready = this.session.match.scrollTaken >= 0;
    const gateColor = ready ? 0x34d399 : 0x475569;
    const gx = this.sx(layout.gate.x);
    if (gx > -80 && gx < screenW + 80) {
      if (ready) {
        g.fillStyle(0x34d399, 0.07);
        g.fillRect(gx - this.ss(26), this.sy(GROUND_Y - 160), this.ss(52), this.ss(160));
      }
      g.lineStyle(Math.max(2, 5 * s), gateColor, 1);
      g.lineBetween(gx - this.ss(22), this.sy(GROUND_Y), gx - this.ss(22), this.sy(GROUND_Y - 66));
      g.lineBetween(gx + this.ss(22), this.sy(GROUND_Y), gx + this.ss(22), this.sy(GROUND_Y - 66));
      g.lineStyle(Math.max(2, 6 * s), gateColor, 1);
      g.lineBetween(gx - this.ss(34), this.sy(GROUND_Y - 66), gx + this.ss(34), this.sy(GROUND_Y - 66));
      g.lineStyle(Math.max(1, 3 * s), gateColor, 1);
      g.lineBetween(gx - this.ss(28), this.sy(GROUND_Y - 54), gx + this.ss(28), this.sy(GROUND_Y - 54));
    }

    if (this.session.match.scrollTaken < 0) {
      const px = this.sx(layout.scroll.x);
      const py = this.sy(layout.scroll.y);
      const pulse = this.ss(12 + Math.sin(T * 3) * 3);
      g.lineStyle(Math.max(1, 2 * s), 0xfbbf24, 0.5);
      g.strokeCircle(px, py - this.ss(16), pulse);
      g.fillStyle(0x1a2340, 1);
      g.fillRect(px - this.ss(14), py - this.ss(8), this.ss(28), this.ss(8));
      g.fillStyle(0xfbbf24, 1);
      g.fillRoundedRect(px - this.ss(9), py - this.ss(21), this.ss(18), this.ss(10), this.ss(3));
      g.fillStyle(0xfde68a, 1);
      g.fillCircle(px - this.ss(9), py - this.ss(16), this.ss(5));
      g.fillCircle(px + this.ss(9), py - this.ss(16), this.ss(5));
    }

    for (const coin of layout.coins) {
      if (this.session.match.coinsTaken[coin.id] !== undefined) continue;
      const x = this.sx(coin.x);
      if (x < -20 || x > screenW + 20) continue;
      const y = this.sy(coin.y + Math.sin(T * 2 + coin.id) * 2);
      const spin = Math.abs(Math.sin(T * 3 + coin.id));
      g.fillStyle(0xfde68a, 1);
      g.fillCircle(x, y, Math.max(1.5, this.ss(5 * Math.max(0.25, spin))));
      g.lineStyle(1, 0xf59e0b, 0.9);
      g.strokeCircle(x, y, Math.max(1.5, this.ss(5 * Math.max(0.25, spin))));
    }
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
      g.fillStyle(0xcbd5e1, 1);
      g.fillCircle(this.sx(stone.x), this.sy(stone.y), Math.max(1.5, this.ss(3)));
    }
  }

  private drawCone(g: Phaser.GameObjects.Graphics, guard: Guard): void {
    const layout = this.session.match.layout;
    const range = 150 * (guard.alertT > 0 ? 1.25 : 1);
    const ox = guard.x;
    const oy = GROUND_Y - 40;
    const base = guard.dir > 0 ? 0 : Math.PI;
    const color = guard.alertT > 0 ? 0xfb923c : 0xfbbf24;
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
    g.fillStyle(color, 0.1);
    g.beginPath();
    g.moveTo(this.sx(ox), this.sy(oy));
    for (const point of points) g.lineTo(point[0], point[1]);
    g.closePath();
    g.fillPath();
    g.lineStyle(1, color, 0.3);
    g.strokePath();
  }

  private drawGuard(g: Phaser.GameObjects.Graphics, guard: Guard): void {
    const s = this.projection.s;
    const x = this.sx(guard.x);
    const y = this.sy(GROUND_Y);
    if (x < -50 || x > this.scale.width + 50) return;
    const color = guard.alertT > 0 ? 0xfb923c : 0xf87171;
    if (guard.state === "ko") {
      const alpha = Math.max(0, 1 - guard.koT / 0.7);
      g.lineStyle(2.6 * s, color, alpha);
      g.strokeCircle(x + 8 * s, y - 4 * s, 5 * s);
      g.lineBetween(x + 4 * s, y - 4 * s, x - 10 * s, y - 2 * s);
      g.lineBetween(x - 10 * s, y - 2 * s, x - 20 * s, y - 6 * s);
      g.lineBetween(x - 10 * s, y - 2 * s, x - 18 * s, y + 1 * s);
      return;
    }
    const face = guard.dir;
    const walk = Math.sin(guard.x * 0.08) * 5;
    g.lineStyle(2.6 * s, color, 1);
    g.strokeCircle(x + face * 2 * s, y - 39 * s, 5.5 * s);
    g.lineBetween(x, y - 33 * s, x, y - 16 * s);
    g.lineBetween(x, y - 16 * s, x + walk * s, y);
    g.lineBetween(x, y - 16 * s, x - walk * s, y);
    g.lineBetween(x, y - 29 * s, x + face * 8 * s, y - 24 * s);
    g.lineBetween(x, y - 29 * s, x - face * 6 * s, y - 23 * s);
    g.fillStyle(color, 1);
    g.fillTriangle(x + face * 2 * s - 8 * s, y - 42 * s, x + face * 2 * s + 8 * s, y - 42 * s, x + face * 2 * s, y - 50 * s);
    if (guard.alertT > 0) {
      const bob = Math.sin(this.clockMs / 100) * 3 * s;
      g.fillStyle(0xf87171, 1);
      g.fillRect(x - 1.5 * s, y - 62 * s + bob, 3 * s, 7 * s);
      g.fillCircle(x, y - 53 * s + bob, 1.5 * s);
    }
  }

  private drawRacer(g: Phaser.GameObjects.Graphics, r: Racer): void {
    const s = this.projection.s;
    const x = this.sx(r.x);
    const y = this.sy(r.y);
    if (x < -60 || x > this.scale.width + 60) return;
    const color = parseInt(r.col.replace("#", ""), 16) || 0x22d3ee;
    const alpha = r.elim ? 0.25 : r.hidden ? 0.5 : 1;
    const hgt = (r.crouch ? 28 : 44) * s;
    const face = r.face;
    const air = !r.onGround;
    const swing = air ? 0.5 : Math.sin(r.run * 6) * (Math.abs(r.vx) > 20 ? 0.9 : 0.12);
    const hipY = y - (r.crouch ? 10 : 16) * s;
    const neckY = y - hgt + 10 * s;
    const headY = y - hgt + 5 * s;

    if (r.seat === 0 && alpha >= 1) {
      this.scarf.unshift({ x: r.x - face * 5, y: (r.y - (r.crouch ? 28 : 44) + 9) });
      if (this.scarf.length > 10) this.scarf.pop();
      g.lineStyle(2.4 * s, 0xf87171, 0.9);
      g.beginPath();
      const first = this.scarf[0];
      if (first) g.moveTo(this.sx(first.x), this.sy(first.y));
      for (let i = this.scarf.length - 1; i >= 0; i -= 1) {
        const point = this.scarf[i];
        if (point) g.lineTo(this.sx(point.x), this.sy(point.y + Math.sin(r.run * 4 + i) * 1.5));
      }
      g.strokePath();
    }

    g.lineStyle(2.6 * s, color, alpha);
    g.beginPath();
    g.moveTo(x, neckY);
    g.lineTo(x, hipY);
    g.strokePath();
    g.beginPath();
    if (air) {
      g.moveTo(x, hipY);
      g.lineTo(x + face * 7 * s, y - 8 * s);
      g.moveTo(x, hipY);
      g.lineTo(x - face * 4 * s, y - 6 * s);
    } else {
      g.moveTo(x, hipY);
      g.lineTo(x + Math.sin(swing) * 9 * s, y);
      g.moveTo(x, hipY);
      g.lineTo(x - Math.sin(swing) * 9 * s, y);
    }
    g.strokePath();
    g.beginPath();
    g.moveTo(x, neckY + 4 * s);
    g.lineTo(x - Math.sin(swing) * 8 * face * s, neckY + 12 * s);
    g.moveTo(x, neckY + 4 * s);
    g.lineTo(x + Math.sin(swing) * 8 * face * s, neckY + 12 * s);
    g.strokePath();

    g.fillStyle(0x0b0f1f, 1);
    g.fillCircle(x + face * 2 * s, headY, 5.5 * s);
    g.lineStyle(2.6 * s, color, alpha);
    g.strokeCircle(x + face * 2 * s, headY, 5.5 * s);
    g.fillStyle(color, alpha);
    g.fillRect(x + face * 2 * s - 4 * s, headY - 2 * s, 8 * s, 2.4 * s);

    if (r.scroll) {
      g.fillStyle(0xfbbf24, 1);
      g.fillRoundedRect(x - 6 * s, y - (r.crouch ? 46 : 62) * s, 12 * s, 7 * s, 2 * s);
    }

    if (r.stun > 0) {
      for (let i = 0; i < 3; i += 1) {
        const angle = this.clockMs / 160 + i * 2.1;
        g.fillStyle(0xfde047, 1);
        g.fillCircle(x + Math.cos(angle) * 12 * s, y - 50 * s + Math.sin(angle) * 4 * s, 2 * s);
      }
    }

    if (r.meter > 1) {
      const my = y - (r.crouch ? 32 : 48) * s;
      g.fillStyle(0x1e293b, 1);
      g.fillRect(x - 14 * s, my, 28 * s, 3 * s);
      g.fillStyle(r.meter > 60 ? 0xf87171 : 0xfbbf24, 1);
      g.fillRect(x - 14 * s, my, (28 * s * r.meter) / 100, 3 * s);
    }
  }

  private drawFront(): void {
    const g = this.frontG;
    if (!g) return;
    g.clear();
    const layout = this.session.match.layout;
    const T = this.clockMs / 1000;

    for (const smoke of this.session.match.smokes) {
      const fade = Math.min(1, smoke.t);
      const x = this.sx(smoke.x + Math.sin(T * 2) * 3);
      const y = this.sy(smoke.y);
      g.fillStyle(0x94a3b8, 0.35 * fade);
      g.fillCircle(x, y, this.ss(smoke.r));
      g.fillStyle(0xcbd5e1, 0.25 * fade);
      g.fillCircle(x - this.ss(8), y - this.ss(8), this.ss(smoke.r * 0.65));
    }

    for (const bush of layout.bushes) {
      const sway = Math.sin(T * 1.3 + bush.x) * 2;
      const x = this.sx(bush.x);
      const w = this.ss(bush.w);
      const y = this.sy(GROUND_Y - 12);
      if (x + w < -40 || x > this.scale.width + 40) continue;
      g.fillStyle(0x123524, 0.88);
      g.fillCircle(x + w * 0.25 + sway, y, this.ss(16));
      g.fillCircle(x + w * 0.5 + sway, y - this.ss(6), this.ss(20));
      g.fillCircle(x + w * 0.75 + sway, y, this.ss(16));
    }
  }

  private drawParticles(): void {
    const g = this.fxG;
    if (!g) return;
    g.clear();
    for (const p of this.particles) {
      const alpha = Math.max(0, 1 - p.t / p.life);
      const x = this.sx(p.x);
      const y = this.sy(p.y);
      if (p.kind === "conf") {
        g.fillStyle(p.color, alpha);
        g.fillRect(x, y, this.ss(p.size), this.ss(p.size * 0.6));
      } else if (p.kind === "spark") {
        g.fillStyle(p.color, alpha);
        g.fillRect(x - 1, y - this.ss(p.size), 2, this.ss(p.size * 2));
        g.fillRect(x - this.ss(p.size), y - 1, this.ss(p.size * 2), 2);
      } else {
        g.fillStyle(p.color, alpha);
        g.fillCircle(x, y, this.ss(p.size * alpha));
      }
    }
  }

  private drawTexts(): void {
    const match = this.session.match;
    const me = match.racers[0];

    if (this.countText) {
      if (match.phase === "count") {
        const label = match.count > 0.4 ? String(Math.ceil(match.count - 0.4)) : "GO!";
        this.countText.setText(label).setAlpha(1).setPosition(this.scale.width / 2, this.scale.height * 0.34);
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
          .setPosition(this.sx(guard.x), this.sy(GROUND_Y - 60 + Math.sin(this.clockMs / 160) * 3));
      } else {
        this.promptText.setAlpha(0);
      }
    }

    if (this.hintText) {
      if (this.session.hintOn) {
        this.hintText
          .setText(hintLine(match, this.session.mode))
          .setAlpha(1)
          .setPosition(this.projection.ox + 10 * this.projection.s, this.scale.height - 8);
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
      .setPosition(this.sx(racer.x), this.sy(racer.y - (racer.crouch ? 36 : 52)));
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
    node.setText(this.toast.text).setAlpha(Math.min(1, left / 200)).setPosition(this.scale.width / 2, this.projection.oy + 10);
  }
}

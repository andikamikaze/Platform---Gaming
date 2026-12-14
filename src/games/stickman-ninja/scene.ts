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
  pixelEllipse,
  pixelEllipseOutline,
  pixelLine,
  pixelRect,
  pixelTextStyle,
} from "../../engine/pixel";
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

const C = cartridge("stickman-ninja");

/** Scene-local prop colours; the cartridge covers the game's identity. */
const ART = {
  sky: C.field,
  skyDeep: C.fieldDeep,
  star: VGA.silver,
  starDim: VGA.gray,
  moon: VGA.silver,
  moonCrater: VGA.gray,
  hillFar: MIX.deepNavy,
  hillNear: VGA.navy,
  pagoda: MIX.deepPurple,
  pagodaLight: VGA.gray,
  pagodaWindow: VGA.yellow,
  ground: MIX.deepNavy,
  groundLip: VGA.gray,
  groundDeep: VGA.black,
  crate: MIX.brown,
  crateLight: MIX.brownLight,
  crateDark: MIX.deepMaroon,
  plat: MIX.deepPurple,
  platLight: VGA.gray,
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
  private alarmUntil = 0;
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
    this.cameras.main.setBackgroundColor(ART.sky);
    this.bgG = this.add.graphics();
    this.worldG = this.add.graphics();
    this.entityG = this.add.graphics();
    this.frontG = this.add.graphics();
    this.fxG = this.add.graphics();

    this.countText = this.add
      .text(0, 0, "", pixelTextStyle(32, hex(VGA.cyan), { family: "display" }))
      .setOrigin(0.5)
      .setAlpha(0);
    this.toastText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(VGA.black), { bold: true }))
      .setOrigin(0.5, 0)
      .setAlpha(0);
    this.promptText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(VGA.cyan)))
      .setOrigin(0.5)
      .setAlpha(0);
    this.hintText = this.add
      .text(0, 0, "", { ...pixelTextStyle(12, hex(MIX.silverLight)), wordWrap: { width: 520 } })
      .setAlpha(0);
    this.playerLabel = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(ART.ninja), { bold: true }))
      .setOrigin(0.5, 1)
      .setAlpha(0);
    this.rivalLabel = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(ART.rival), { bold: true }))
      .setOrigin(0.5, 1)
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
    const colors = [VGA.cyan, VGA.yellow, VGA.lime, VGA.red, VGA.magenta];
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
      case "spark":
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

    // Night field: flat bands joined by a dithered seam, never a gradient.
    const horizon = Math.round(this.projection.oy + GROUND_Y * this.projection.s);
    const seam = Math.max(0, Math.min(height, horizon) - 20);
    pixelRect(g, 0, 0, width, seam, ART.sky);
    ditherFill(g, 0, seam, width, Math.min(20, height - seam), ART.sky, ART.skyDeep, DITHER.check50, 4);
    pixelRect(g, 0, seam + 20, width, Math.max(0, height - seam - 20), ART.skyDeep);

    const { s, ox, oy } = this.projection;
    const layout = this.session.match.layout;
    const T = this.clockMs / 1000;

    for (const star of layout.stars) {
      if (Math.sin(T * 1.5 + star[2]) <= -0.3) continue;
      const x = Math.round(ox + star[0] * s);
      const y = Math.round(oy + star[1] * s);
      const big = star[2] > 4.5;
      pixelRect(g, x, y, 2, 2, big ? ART.star : ART.starDim);
      if (big) {
        pixelRect(g, x - 2, y, 6, 2, ART.starDim);
        pixelRect(g, x, y - 2, 2, 6, ART.starDim);
      }
    }

    // Pixel moon with crater steps, no glow.
    const mx = Math.round(ox + (VIEW_W - 130 - this.camX * 0.03) * s);
    const my = Math.round(oy + 78 * s);
    const mr = Math.max(8, Math.round(26 * s));
    pixelEllipse(g, mx, my, mr, mr, ART.moon);
    pixelEllipse(
      g,
      mx - Math.round(mr * 0.35),
      my - Math.round(mr * 0.2),
      Math.max(2, Math.round(mr * 0.28)),
      Math.max(2, Math.round(mr * 0.28)),
      ART.moonCrater,
    );
    pixelEllipse(
      g,
      mx + Math.round(mr * 0.3),
      my + Math.round(mr * 0.35),
      Math.max(1, Math.round(mr * 0.18)),
      Math.max(1, Math.round(mr * 0.18)),
      ART.moonCrater,
    );

    // Stepped hill silhouettes: each plateau is a quantised block.
    const hills = layout.hills;
    const base = Math.round(oy + GROUND_Y * s);
    for (let i = 0; i < hills.length; i += 1) {
      const hill = hills[i];
      const next = hills[(i + 1) % hills.length];
      if (!hill) continue;
      const x0 = Math.round(ox + (hill[0] - this.camX * 0.15) * s);
      const x1 = Math.round(ox + ((next?.[0] ?? hill[0] + 170) - this.camX * 0.15) * s);
      if (x1 < -20 || x0 > width + 20) continue;
      const top = Math.round((oy + (GROUND_Y - 60 - hill[1]) * s) / 8) * 8;
      if (top >= base) continue;
      pixelRect(g, x0, top, Math.max(2, x1 - x0), base - top, ART.hillFar);
      pixelRect(g, x0, top, Math.max(2, x1 - x0), 2, ART.hillNear);
    }

    // Pixel pines on the ridge: stepped triangles, deterministic from hills.
    for (let i = 1; i < hills.length; i += 4) {
      const hill = hills[i];
      if (!hill) continue;
      const tx = Math.round(ox + (hill[0] + 46 - this.camX * 0.15) * s);
      if (tx < -24 || tx > width + 24) continue;
      const ridge = Math.round((oy + (GROUND_Y - 60 - hill[1]) * s) / 8) * 8;
      const trunkH = Math.max(2, Math.round(3 * s));
      const th = Math.max(6, Math.round(18 * s));
      const tip = ridge - trunkH - th;
      pixelRect(g, tx - 1, ridge - trunkH, 2, trunkH, ART.hillFar);
      for (let tier = 0; tier < 4; tier += 1) {
        const half = Math.max(2, Math.round((3 + tier * 2) * s));
        const bandH = Math.max(2, Math.round(th / 4) + 1);
        pixelRect(g, tx - half, tip + tier * Math.round(th / 4), half * 2, bandH, ART.hillNear);
      }
    }

    // Pagodas: stepped roofs instead of smooth trapezoids.
    for (const pagoda of layout.pagodas) {
      const px = Math.round(ox + (pagoda[0] - this.camX * 0.4) * s);
      if (px < -80 || px > width + 80) continue;
      const bh = Math.max(6, Math.round(pagoda[1] * s));
      const pagodaBase = Math.round(oy + (GROUND_Y - 30) * s);
      const tierH = Math.max(4, Math.round(bh / 3));
      for (let tier = 0; tier < 3; tier += 1) {
        const tierW = Math.max(4, Math.round((56 - tier * 14) * s));
        const roofY = pagodaBase - tier * tierH;
        pixelRect(g, px - Math.round(tierW / 2) - 8, roofY - tierH, tierW + 16, 2, ART.pagoda);
        pixelRect(g, px - Math.round(tierW / 2) - 4, roofY - tierH + 2, tierW + 8, 2, ART.pagoda);
        pixelRect(g, px - Math.round(tierW / 2), roofY - tierH + 4, tierW, Math.max(2, tierH - 4), ART.pagoda);
        if (tier === 2) pixelRect(g, px - 1, roofY - tierH + 6, 2, 2, ART.pagodaWindow);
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

    // Lamps: a pole, a head and a stepped dithered glow.
    for (const lamp of layout.lamps) {
      const x = Math.round(this.sx(lamp.x + 12));
      if (x < -120 || x > screenW + 120) continue;
      const y = Math.round(this.sy(GROUND_Y - 70));
      const flicker = 1 + Math.sin(T * 7 + lamp.x) * 0.03;
      const radius = Math.max(8, Math.round(this.ss(lamp.r * flicker)));
      for (let ring = 3; ring >= 1; ring -= 1) {
        const rr = Math.round((radius * ring) / 3);
        const color = ring === 1 ? ART.lamp : ART.lampDim;
        let row = 0;
        for (let dy = -rr; dy <= rr; dy += 4, row += 1) {
          if ((row + ring) % 2 !== 0) continue;
          const span = Math.floor(rr * Math.sqrt(Math.max(0, 1 - (dy * dy) / (rr * rr))));
          const segW = Math.min(4, Math.max(1, span * 2));
          pixelRect(g, x - span, y + dy, segW, 2, color);
          pixelRect(g, x + span - segW, y + dy, segW, 2, color);
        }
      }
      pixelLine(g, x, y, x, Math.round(this.sy(GROUND_Y)), ART.lampPole, Math.max(1, Math.round(2 * s)));
      pixelRect(g, x - 3, y - 5, 6, 7, ART.lamp);
      pixelRect(g, x - 1, y - 3, 2, 3, VGA.white);
    }

    const groundBottom = Math.round(this.sy(VIEW_H));
    for (const ground of layout.grounds) {
      const x0 = Math.round(this.sx(ground[0]));
      const x1 = Math.round(this.sx(ground[1]));
      if (x1 < -60 || x0 > screenW + 60) continue;
      const gy = Math.round(this.sy(GROUND_Y));
      const gh = Math.max(0, groundBottom - gy);
      pixelRect(g, x0, gy, x1 - x0, gh, ART.ground);
      pixelRect(g, x0, gy, x1 - x0, 2, ART.groundLip);
      ditherFill(g, x0, gy + 2, x1 - x0, Math.min(12, Math.max(0, gh - 2)), ART.ground, ART.groundDeep, DITHER.check25, 4);
      pixelRect(g, x0 - 3, gy, 3, gh, ART.groundDeep);
      pixelRect(g, x1, gy, 3, gh, ART.groundDeep);
    }

    for (const crate of layout.crates) {
      const x = Math.round(this.sx(crate[0]));
      const y = Math.round(this.sy(crate[1]));
      const w = Math.round(this.ss(crate[2]));
      const hh = Math.round(this.ss(crate[3]));
      if (x + w < -40 || x > screenW + 40) continue;
      bevelRect(g, x, y, w, hh, { fill: ART.crate, light: ART.crateLight, dark: VGA.black, thickness: 2 });
      pixelRect(g, x + 2, y + Math.round(hh / 2), Math.max(0, w - 4), 2, ART.crateDark);
      pixelLine(g, x + 2, y + 2, x + w - 3, y + hh - 3, ART.crateDark, 2);
      pixelLine(g, x + w - 3, y + 2, x + 2, y + hh - 3, ART.crateDark, 2);
    }

    for (const plat of layout.plats) {
      const x = Math.round(this.sx(plat[0]));
      const y = Math.round(this.sy(plat[1]));
      const w = Math.round(this.ss(plat[2]));
      if (x + w < -40 || x > screenW + 40) continue;
      const ph = Math.max(4, Math.round(this.ss(6)));
      bevelRect(g, x, y, w, ph, { fill: ART.plat, light: ART.platLight, dark: VGA.black, thickness: 2 });
      pixelRect(g, x + 2, y + 2, Math.max(0, w - 4), 2, ART.platLight);
    }

    for (const cp of layout.cps) {
      const x = Math.round(this.sx(cp));
      if (x < -30 || x > screenW + 30) continue;
      const reached = (this.session.racer?.cpX ?? 0) >= cp;
      const color = reached ? VGA.cyan : VGA.gray;
      const top = Math.round(this.sy(GROUND_Y - 26));
      const base = Math.round(this.sy(GROUND_Y));
      pixelLine(g, x, base, x, top, color, Math.max(1, Math.round(2 * s)));
      const wave = Math.round(Math.sin(T * 3 + cp) * 2);
      for (let i = 0; i < 5; i += 1) {
        pixelRect(g, x + 2, top + i * 2, Math.max(2, 10 - i * 2 + wave), 2, color);
      }
    }

    const ready = this.session.match.scrollTaken >= 0;
    const gateColor = ready ? ART.gateReady : ART.gate;
    const gx = Math.round(this.sx(layout.gate.x));
    if (gx > -80 && gx < screenW + 80) {
      const base = Math.round(this.sy(GROUND_Y));
      const top = Math.round(this.sy(GROUND_Y - 66));
      const beam = Math.round(this.sy(GROUND_Y - 54));
      const pillar = Math.max(3, Math.round(5 * s));
      const half = Math.max(8, Math.round(22 * s));
      const wide = Math.max(12, Math.round(34 * s));
      if (ready) {
        ditherFill(g, gx - half + pillar, top, half * 2 - pillar * 2, base - top, ART.gateReady, VGA.green, DITHER.check25, 4);
      }
      pixelRect(g, gx - half, top, pillar, base - top, gateColor);
      pixelRect(g, gx + half - pillar, top, pillar, base - top, gateColor);
      pixelRect(g, gx - wide, top, wide * 2, Math.max(3, Math.round(6 * s)), gateColor);
      pixelRect(g, gx - half, beam, half * 2, Math.max(2, Math.round(3 * s)), gateColor);
      pixelRect(g, gx - wide, top, wide * 2, 2, ART.gateDark);
    }

    if (this.session.match.scrollTaken < 0) {
      const px = Math.round(this.sx(layout.scroll.x));
      const py = Math.round(this.sy(layout.scroll.y));
      const pulse = Math.max(4, Math.round(this.ss(12 + Math.sin(T * 3) * 3)));
      let row = 0;
      for (let dy = -pulse; dy <= pulse; dy += 4, row += 1) {
        if (row % 2 !== 0) continue;
        const span = Math.floor(pulse * Math.sqrt(Math.max(0, 1 - (dy * dy) / (pulse * pulse))));
        pixelRect(g, px - span, py - Math.round(this.ss(16)) + dy, 2, 2, ART.scroll);
        pixelRect(g, px + span - 2, py - Math.round(this.ss(16)) + dy, 2, 2, ART.scroll);
      }
      pixelRect(g, px - Math.round(this.ss(14)), py - Math.round(this.ss(8)), Math.round(this.ss(28)), Math.round(this.ss(8)), ART.crateDark);
      pixelRect(g, px - Math.round(this.ss(9)), py - Math.round(this.ss(21)), Math.round(this.ss(18)), Math.round(this.ss(10)), ART.scroll);
      pixelEllipse(g, px - Math.round(this.ss(9)), py - Math.round(this.ss(16)), Math.max(2, Math.round(this.ss(5))), Math.max(2, Math.round(this.ss(5))), ART.scrollPaper);
      pixelEllipse(g, px + Math.round(this.ss(9)), py - Math.round(this.ss(16)), Math.max(2, Math.round(this.ss(5))), Math.max(2, Math.round(this.ss(5))), ART.scrollPaper);
      pixelRect(g, px - 1, py - Math.round(this.ss(21)), 2, Math.round(this.ss(10)), ART.scrollRibbon);
    }

    for (const coin of layout.coins) {
      if (this.session.match.coinsTaken[coin.id] !== undefined) continue;
      const x = Math.round(this.sx(coin.x));
      if (x < -20 || x > screenW + 20) continue;
      const y = Math.round(this.sy(coin.y + Math.sin(T * 2 + coin.id) * 2));
      const spin = Math.abs(Math.sin(T * 3 + coin.id));
      const rx = Math.max(1, Math.round(this.ss(5 * Math.max(0.25, spin))));
      const ry = Math.max(2, Math.round(this.ss(5)));
      pixelEllipse(g, x, y, rx, ry, ART.coin);
      pixelRect(g, x - rx, y + Math.max(1, ry - 2), rx * 2, 1, ART.coinDark);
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
      const sx = Math.round(this.sx(stone.x));
      const sy = Math.round(this.sy(stone.y));
      pixelRect(g, sx - 2, sy - 2, 5, 5, VGA.silver);
      pixelRect(g, sx - 1, sy - 1, 3, 3, MIX.inkMuted);
    }
  }

  private drawCone(g: Phaser.GameObjects.Graphics, guard: Guard): void {
    const layout = this.session.match.layout;
    const range = 150 * (guard.alertT > 0 ? 1.25 : 1);
    const ox = guard.x;
    const oy = GROUND_Y - 40;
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
    pixelRect(g, Math.round(apexX) - 1, Math.round(apexY) - 1, 3, 3, color);
  }

  private drawGuard(g: Phaser.GameObjects.Graphics, guard: Guard): void {
    const s = this.projection.s;
    const x = Math.round(this.sx(guard.x));
    const y = Math.round(this.sy(GROUND_Y));
    if (x < -50 || x > this.scale.width + 50) return;
    const color = guard.alertT > 0 ? ART.guardAlert : ART.guard;
    const limb = Math.max(1, Math.round(2.6 * s));
    const outline = Math.max(1, Math.round(2 * s));
    const headR = Math.max(3, Math.round(5.5 * s));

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
    const headY = y - Math.round(39 * s);

    // Head and body as stepped pixels.
    pixelEllipse(g, headX, headY, headR, headR, VGA.black);
    pixelEllipseOutline(g, headX, headY, headR, headR, color, outline);
    pixelLine(g, x, y - Math.round(33 * s), x, y - Math.round(16 * s), color, limb);
    pixelLine(g, x, y - Math.round(16 * s), x + walk, y, color, limb);
    pixelLine(g, x, y - Math.round(16 * s), x - walk, y, color, limb);
    pixelLine(g, x, y - Math.round(29 * s), x + face * Math.round(8 * s), y - Math.round(24 * s), color, limb);
    pixelLine(g, x, y - Math.round(29 * s), x - face * Math.round(6 * s), y - Math.round(23 * s), color, limb);

    // Stepped conical hat.
    const hatW = Math.max(6, Math.round(8 * s));
    pixelRect(g, headX - hatW, headY - Math.round(6 * s), hatW * 2, 2, color);
    pixelRect(g, headX - Math.round(hatW * 0.6), headY - Math.round(10 * s), Math.round(hatW * 1.2), 2, color);
    pixelRect(g, headX - Math.round(hatW * 0.25), headY - Math.round(14 * s), Math.round(hatW * 0.5), 2, color);

    if (guard.alertT > 0) {
      const bob = Math.round(Math.sin(this.clockMs / 100) * 3 * s);
      pixelRect(g, x - 2, y - Math.round(62 * s) + bob, 4, 8, ART.coneAlert);
      pixelRect(g, x - 2, y - Math.round(52 * s) + bob, 4, 3, ART.coneAlert);
    }
  }

  private drawRacer(g: Phaser.GameObjects.Graphics, r: Racer): void {
    const s = this.projection.s;
    const x = Math.round(this.sx(r.x));
    const y = Math.round(this.sy(r.y));
    if (x < -60 || x > this.scale.width + 60) return;
    const body = r.elim ? MIX.deepGray : r.hidden ? VGA.gray : r.seat === 0 ? ART.ninja : ART.rival;
    const hgt = Math.round((r.crouch ? 28 : 44) * s);
    const face = r.face;
    const air = !r.onGround;
    const swing = air ? 0.5 : Math.sin(r.run * 6) * (Math.abs(r.vx) > 20 ? 0.9 : 0.12);
    const hipY = y - Math.round((r.crouch ? 10 : 16) * s);
    const neckY = y - hgt + Math.round(10 * s);
    const headY = y - hgt + Math.round(5 * s);
    const limb = Math.max(1, Math.round(2.6 * s));
    const headR = Math.max(3, Math.round(5.5 * s));
    const outline = Math.max(1, Math.round(2 * s));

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

    pixelLine(g, x, neckY, x, hipY, body, limb);
    if (air) {
      pixelLine(g, x, hipY, x + face * Math.round(7 * s), y - Math.round(8 * s), body, limb);
      pixelLine(g, x, hipY, x - face * Math.round(4 * s), y - Math.round(6 * s), body, limb);
    } else {
      pixelLine(g, x, hipY, x + Math.round(Math.sin(swing) * 9 * s), y, body, limb);
      pixelLine(g, x, hipY, x - Math.round(Math.sin(swing) * 9 * s), y, body, limb);
    }
    pixelLine(g, x, neckY + Math.round(4 * s), x - Math.round(Math.sin(swing) * 8 * face * s), neckY + Math.round(12 * s), body, limb);
    pixelLine(g, x, neckY + Math.round(4 * s), x + Math.round(Math.sin(swing) * 8 * face * s), neckY + Math.round(12 * s), body, limb);

    const headX = x + face * Math.round(2 * s);
    pixelEllipse(g, headX, headY, headR, headR, VGA.black);
    pixelEllipseOutline(g, headX, headY, headR, headR, body, outline);
    pixelRect(g, headX - Math.round(4 * s), headY - Math.round(2 * s), Math.max(2, Math.round(8 * s)), Math.max(1, Math.round(2.4 * s)), body);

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
    }
  }

  private drawFront(): void {
    const g = this.frontG;
    if (!g) return;
    g.clear();
    const layout = this.session.match.layout;
    const T = this.clockMs / 1000;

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
      const sway = Math.round(Math.sin(T * 1.3 + bush.x) * 2);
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
    }

    // Alarm: red dithered frame flash on guard alert or a caught alarm.
    const alarmed =
      this.session.match.guards.some((guard) => guard.alertT > 0) || this.clockMs < this.alarmUntil;
    if (alarmed && Math.floor(this.clockMs / 160) % 2 === 0) {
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
        this.countText.setText(label).setAlpha(1).setPosition(Math.round(this.scale.width / 2), Math.round(this.scale.height * 0.34));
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

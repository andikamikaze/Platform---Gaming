/*
 * Phaser view for Stickman Shooter. All rules and the duel simulation live in
 * logic.ts/session.ts; this file draws the side-scrolling arena, the stickmen,
 * crates, bullets and effects, and turns keyboard, pointer and touch-pad input
 * into the P1 input state.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  GROUND,
  SPAWN,
  VIEW_H,
  VIEW_W,
  WORLD_W,
  type InputState,
  type ShooterCheatKey,
  type SimEvent,
  clamp,
  rng,
} from "./logic";
import { CAMPAIGN_LEVELS, levelLabel } from "./levels";
import { ShooterSession, type ShooterResult } from "./session";

const HUD_INTERVAL_MS = 120;

const COL = {
  skyTop: 0xf8fafc,
  skyBottom: 0xe8eef5,
  sun: 0xfde68a,
  cloud: 0xffffff,
  farHill: 0xe7edf4,
  nearHill: 0xdbe3ee,
  ground: 0xdfe7f0,
  groundLine: 0x94a3b8,
  groundTick: 0xb6c2d2,
  crateFill: 0xffffff,
  crateStroke: 0x94a3b8,
  crateBrace: 0xe2e8f0,
  crateCrack: 0x64748b,
  ink: 0x0f172a,
  muted: 0x64748b,
  hurt: 0xef4444,
  bullet: 0xfbbf24,
  white: 0xffffff,
} as const;

const SEAT_FILL = [0x2563eb, 0xe11d48] as const;
const SEAT_STROKE = [0x1d4ed8, 0xbe123c] as const;
const SEAT_LIGHT = [0x60a5fa, 0xfb7185] as const;

interface Projection {
  s: number;
  ox: number;
  oy: number;
}

interface Cloud {
  base: number;
  y: number;
  scale: number;
  speed: number;
}

interface Scenery {
  clouds: Cloud[];
  far: number[];
  near: number[];
}

interface Particle {
  kind: "spark" | "dust" | "shard" | "ring";
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
  life: number;
  color: number;
  size: number;
}

interface FloatTextState {
  text: string;
  x: number;
  y: number;
  t: number;
  life: number;
  color: string;
}

export interface ShooterSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class StickmanShooterScene extends Phaser.Scene {
  readonly session: ShooterSession;

  private readonly shell: GameShell;
  private readonly hooks: ShooterSceneHooks;

  private bgG: Phaser.GameObjects.Graphics | null = null;
  private worldG: Phaser.GameObjects.Graphics | null = null;
  private fxG: Phaser.GameObjects.Graphics | null = null;
  private bannerText: Phaser.GameObjects.Text | null = null;
  private subText: Phaser.GameObjects.Text | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private nameTexts: Phaser.GameObjects.Text[] = [];
  private floatTexts: Phaser.GameObjects.Text[] = [];

  private projection: Projection = { s: 1, ox: 0, oy: 0 };
  private camX = 0;
  private shx = 0;
  private shy = 0;
  private shake = 0;
  private flashT = 0;
  private parts: Particle[] = [];
  private floats: FloatTextState[] = [];
  private scenery: Scenery | null = null;
  private sceneryKey = "";

  private padVisible = false;
  private hudAccumulator = 0;
  private clockMs = 0;
  private toast: { text: string; until: number } | null = null;
  private started = false;

  private readonly keys = new Set<string>();
  private jumpQueued = false;
  private pointerFire = false;
  private pointerAim: number | null = null;
  private aimUntil = 0;

  constructor(shell: GameShell, hooks: ShooterSceneHooks) {
    super("stickman-shooter");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new ShooterSession({
      onMatchEnd: (result) => this.showResult(result),
      onHud: () => this.updateHud(),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(COL.skyBottom);
    this.bgG = this.add.graphics();
    this.worldG = this.add.graphics();
    this.fxG = this.add.graphics();

    const textStyle = {
      fontFamily: "system-ui, sans-serif",
      fontStyle: "bold",
      color: "#0f172a",
    } as const;
    this.bannerText = this.add.text(0, 0, "", { ...textStyle, fontSize: "38px" }).setOrigin(0.5).setAlpha(0);
    this.subText = this.add
      .text(0, 0, "", { ...textStyle, fontSize: "13px", color: "#475569" })
      .setOrigin(0.5)
      .setAlpha(0);
    this.toastText = this.add
      .text(0, 0, "", { ...textStyle, fontSize: "12px", backgroundColor: "rgba(255,255,255,0.92)", padding: { x: 10, y: 4 } })
      .setOrigin(0.5, 0)
      .setAlpha(0);
    for (let seat = 0; seat < 2; seat += 1) {
      this.nameTexts.push(this.add.text(0, 0, "", { ...textStyle, fontSize: "10px", color: "#64748b" }).setOrigin(0.5, 1));
    }
    for (let index = 0; index < 12; index += 1) {
      this.floatTexts.push(this.add.text(0, 0, "", { ...textStyle, fontSize: "13px" }).setOrigin(0.5, 1).setAlpha(0));
    }

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);
    this.layout();
    this.resetView();
    this.bindInput();
    this.updateHud();
    this.openStartDialog();

    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.off("pointerdown", this.handlePointerDown, this);
      this.input.off("pointermove", this.handlePointerMove, this);
      this.input.off("pointerup", this.handlePointerUp, this);
      this.input.off("pointerupoutside", this.handlePointerUp, this);
      this.input.keyboard?.off("keydown", this.handleKeyDown, this);
      this.input.keyboard?.off("keyup", this.handleKeyUp, this);
      window.removeEventListener("blur", this.handleBlur);
    });
  }

  update(_time: number, delta: number): void {
    this.clockMs += delta;
    const dt = Math.min(0.1, delta / 1000);
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    if (this.started && !frozen) {
      this.session.advance(dt, this.buildInput());
    } else {
      this.jumpQueued = false;
      for (const control of ["left", "right", "up", "down", "jump", "fire"]) {
        this.shell.consumePress(0, control);
      }
    }
    for (const event of this.session.takeEvents()) this.handleEvent(event);
    this.updateCamera(dt);
    this.stepEffects(dt);
    this.render();
    this.hudAccumulator += delta;
    if (this.hudAccumulator >= HUD_INTERVAL_MS) {
      this.hudAccumulator = 0;
      this.updateHud();
    }
  }

  /* ------------------------------ public API ------------------------------ */

  setPaused(paused: boolean): void {
    /* The shell overlay freezes the sim through shell.isPaused(); keeping the
       Phaser scene alive lets P/Esc still toggle the pause. */
    if (paused) {
      this.keys.clear();
      this.pointerFire = false;
      this.jumpQueued = false;
    }
  }

  restartLevel(): void {
    this.closeDialogs();
    this.session.restart();
    this.started = true;
    this.resetView();
    this.updateHud();
  }

  nextLevel(): void {
    this.closeDialogs();
    this.session.next();
    this.started = true;
    this.resetView();
    this.updateHud();
  }

  previousLevel(): void {
    this.closeDialogs();
    this.session.previous();
    this.started = true;
    this.resetView();
    this.updateHud();
  }

  loadLevel(index: number): void {
    this.closeDialogs();
    if (!this.session.goTo(index)) return;
    this.started = true;
    this.resetView();
    this.updateHud();
  }

  toggleHint(): void {
    /* No legacy hint toggle: the status chip already reports the phase. */
    this.toastMsg(this.hintText());
  }

  toggleCheat(key: ShooterCheatKey): void {
    this.session.toggleCheat(key);
  }

  cheatHeal(): void {
    this.session.cheatHeal();
  }

  cheatWinRound(): void {
    this.session.cheatWinRound();
  }

  togglePad(): void {
    this.padVisible = !this.padVisible;
    this.shell.setPadsVisible(this.padVisible);
    this.layout();
  }

  /* -------------------------------- input -------------------------------- */

  private bindInput(): void {
    this.input.on("pointerdown", this.handlePointerDown, this);
    this.input.on("pointermove", this.handlePointerMove, this);
    this.input.on("pointerup", this.handlePointerUp, this);
    this.input.on("pointerupoutside", this.handlePointerUp, this);
    this.input.mouse?.disableContextMenu();
    this.input.keyboard?.on("keydown", this.handleKeyDown, this);
    this.input.keyboard?.on("keyup", this.handleKeyUp, this);
    window.addEventListener("blur", this.handleBlur);
  }

  private readonly handleBlur = (): void => {
    this.keys.clear();
    this.pointerFire = false;
    this.jumpQueued = false;
  };

  private readonly handlePointerDown = (pointer: Phaser.Input.Pointer): void => {
    if (!this.started) {
      this.startMatch();
      return;
    }
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.pointerFire = true;
    this.aimAt(pointer);
  };

  private readonly handlePointerMove = (pointer: Phaser.Input.Pointer): void => {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (pointer.isDown || pointer.wasTouch === false) this.aimAt(pointer);
  };

  private readonly handlePointerUp = (): void => {
    this.pointerFire = false;
  };

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const code = event.code;
    this.keys.add(code);
    if (event.repeat) return;
    switch (code) {
      case "KeyH":
        event.preventDefault();
        this.toggleHelp();
        return;
      case "KeyC":
        event.preventDefault();
        this.toggleCheats();
        return;
      case "KeyR":
        if (this.shell.isDialogOpen() || this.shell.isPaused()) return;
        event.preventDefault();
        this.restartLevel();
        return;
      case "KeyB":
        event.preventDefault();
        this.togglePad();
        return;
      case "Enter":
        if (this.shell.isPaused()) return;
        if (!this.started) {
          event.preventDefault();
          this.startMatch();
          return;
        }
        if (this.shell.isDialogOpen()) return;
        if (this.session.state.phase === "matchEnd") {
          event.preventDefault();
          if (this.session.state.matchWinner === 0) this.nextLevel();
          else this.restartLevel();
        }
        return;
      case "KeyW":
      case "ArrowUp":
        event.preventDefault();
        this.jumpQueued = true;
        return;
      case "Space":
      case "ArrowLeft":
      case "ArrowRight":
        event.preventDefault();
        return;
      default:
        return;
    }
  };

  private readonly handleKeyUp = (event: KeyboardEvent): void => {
    this.keys.delete(event.code);
  };

  private buildInput(): InputState {
    const held = (code: string): boolean => this.keys.has(code);
    const jump = this.jumpQueued || this.shell.consumePress(0, "jump") || this.shell.consumePress(0, "up");
    this.jumpQueued = false;
    return {
      l: held("KeyA") || held("ArrowLeft") || this.shell.isControlDown(0, "left"),
      r: held("KeyD") || held("ArrowRight") || this.shell.isControlDown(0, "right"),
      j: jump,
      f: held("Space") || held("KeyJ") || this.pointerFire || this.shell.isControlDown(0, "fire"),
      aim: this.clockMs < this.aimUntil ? this.pointerAim : null,
    };
  }

  private aimAt(pointer: Phaser.Input.Pointer): void {
    const me = this.session.state.players[0];
    const { s, ox, oy } = this.projection;
    const worldX = this.camX + (pointer.x - ox) / s;
    const worldY = (pointer.y - oy) / s;
    this.pointerAim = Math.atan2(me.y - 36 - worldY, worldX - me.x);
    this.aimUntil = this.clockMs + 1200;
  }

  /* -------------------------------- dialogs -------------------------------- */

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
    for (const name of ["start", "result", "help", "cheats", "levels"]) this.shell.hideDialog(name);
  }

  private openStartDialog(): void {
    this.started = false;
    const session = this.session;
    const level = session.level;
    const button =
      session.levelIndex > CAMPAIGN_LEVELS
        ? `Mulai Endless ${session.levelIndex - CAMPAIGN_LEVELS}`
        : `Mulai Level ${session.levelIndex}`;
    this.shell.showDialog("start", {
      title: "Stickman Shooter",
      wide: true,
      body: h(
        "div",
        {},
        h("p", { class: "shell-cheat-note", text: `Level ${levelLabel(session.levelIndex)} \u00b7 ${level.name}` }),
        h("p", {
          class: "shell-cheat-note",
          text: `Menang ${level.target.wins} ronde \u00b7 ${level.target.time} detik/ronde \u00b7 HP kamu ${level.playerHp} \u00b7 lawan: Bot.`,
        }),
        h(
          "ul",
          {},
          h("li", { text: "A/D atau panah: gerak. W/panah atas: lompat. Spasi/J: tembak." }),
          h("li", { text: "Bidik otomatis ke lawan; gerakkan mouse di arena untuk bidik manual sesaat." }),
          h("li", { text: "Peti menahan peluru dan bisa hancur. Giliran awal diundi tiap ronde." }),
          h("li", { text: "H bantuan \u00b7 C cheat \u00b7 P jeda \u00b7 R ulang." }),
        ),
      ),
      actions: [{ label: button, variant: "primary", onClick: () => this.startMatch() }],
    });
  }

  private startMatch(): void {
    this.shell.hideDialog("start");
    this.shell.hideDialog("result");
    this.session.start();
    this.started = true;
    this.resetView();
    this.updateHud();
  }

  private showResult(result: ShooterResult): void {
    this.updateHud();
    const won = result.won;
    const actions: DialogAction[] = [];
    if (won) {
      actions.push({
        label: result.level >= CAMPAIGN_LEVELS ? "Mulai Endless 101" : `Lanjut Level ${result.level + 1}`,
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
      actions.push({ label: "Ulangi level", onClick: () => this.restartLevel() });
    } else {
      actions.push({ label: "Coba lagi", variant: "primary", onClick: () => this.restartLevel() });
    }

    const lines = [
      `Level ${levelLabel(result.level)} \u00b7 ${result.name}`,
      `Ronde ${result.rounds[0]}-${result.rounds[1]} \u00b7 Skor ${result.score} \u00b7 Rekor ${result.bestScore}`,
    ];
    if (result.cheated) lines.push("Cheat aktif: progres tidak disimpan.");
    else if (result.newBest) lines.push("Rekor baru!");
    if (result.campaignComplete) lines.push("Campaign selesai! Mode endless 101+ terbuka.");

    this.shell.showDialog("result", {
      title: won ? "Level selesai!" : "Level gagal",
      wide: true,
      body: h("div", {}, ...lines.map((line) => h("p", { text: line }))),
      actions,
    });
  }

  /* -------------------------------- layout -------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const margin = 6;
    const padReserve = this.padVisible ? Math.min(170, height * 0.3) : 0;
    const availW = Math.max(120, width - margin * 2);
    const availH = Math.max(140, height - margin * 2 - padReserve);
    const s = clamp(Math.min(availW / VIEW_W, availH / VIEW_H), 0.1, 3);
    this.projection = {
      s,
      ox: (width - VIEW_W * s) / 2,
      oy: margin + (availH - VIEW_H * s) / 2,
    };
    this.camX = clamp(this.camX, 0, Math.max(0, WORLD_W - VIEW_W));
  }

  private sx(x: number): number {
    return this.projection.ox + (x - this.camX) * this.projection.s + this.shx;
  }

  private sy(y: number): number {
    return this.projection.oy + y * this.projection.s + this.shy;
  }

  /* -------------------------------- camera -------------------------------- */

  private cameraTarget(): number {
    const p = this.session.state.players[0];
    return clamp(p.x + p.face * 90 - VIEW_W / 2, 0, WORLD_W - VIEW_W);
  }

  private updateCamera(dt: number): void {
    const target = this.cameraTarget();
    if (Math.abs(this.camX - target) > 420) this.camX = target;
    else this.camX += (target - this.camX) * (1 - Math.exp(-dt * 6));
    this.shake *= Math.exp(-dt * 7);
    if (this.shake < 0.05) this.shake = 0;
    this.shx = Math.sin(this.clockMs * 0.012) * this.shake;
    this.shy = Math.cos(this.clockMs * 0.015) * this.shake * 0.6;
    this.flashT = Math.max(0, this.flashT - dt);
  }

  private resetView(): void {
    this.parts = [];
    this.floats = [];
    this.shake = 0;
    this.flashT = 0;
    this.sceneryKey = "";
    this.keys.clear();
    this.pointerFire = false;
    this.jumpQueued = false;
    this.camX = this.cameraTarget();
  }

  /* -------------------------------- effects ------------------------------- */

  private handleEvent(event: SimEvent): void {
    switch (event.k) {
      case "shot":
        this.burst(event.x ?? 0, event.y ?? 0, COL.bullet, 3, 70, 0.16);
        break;
      case "hit": {
        const seat = event.seat ?? 0;
        this.burst(event.x ?? 0, event.y ?? 0, SEAT_LIGHT[seat], 8, 170, 0.35);
        this.floatText(event.x ?? 0, event.y ?? 0, `-${event.d ?? 0}`, "#ef4444");
        if (seat === 0) {
          this.shake = Math.max(this.shake, 7);
          this.flashT = 0.28;
        } else {
          this.shake = Math.max(this.shake, 2);
        }
        break;
      }
      case "shield":
        this.burst(event.x ?? 0, event.y ?? 0, 0x22d3ee, 8, 140, 0.3);
        break;
      case "crate":
        this.burst(event.x ?? 0, event.y ?? 0, 0x94a3b8, 4, 110, 0.25);
        break;
      case "break":
        this.debris(event.x ?? 0, event.y ?? 0, 12);
        this.shake = Math.max(this.shake, 3);
        break;
      case "puff":
        this.dust(event.x ?? 0, event.y ?? 0, 2);
        break;
      case "jump":
        this.dust(event.x ?? 0, event.y ?? 0, 3);
        break;
      case "land":
        this.dust(event.x ?? 0, event.y ?? 0, 4);
        break;
      case "death":
        this.burst(event.x ?? 0, event.y ?? 0, SEAT_LIGHT[event.seat ?? 0], 22, 250, 0.6);
        this.shake = Math.max(this.shake, 10);
        break;
      case "heal":
        this.burst(event.x ?? 0, event.y ?? 0, 0x4ade80, 12, 130, 0.5);
        this.floatText(event.x ?? 0, event.y ?? 0, "HP", "#22c55e");
        break;
      case "round":
        this.toastMsg(`Ronde ${event.n ?? 1}`);
        break;
      case "first":
        this.toastMsg(`${this.seatName(event.seat ?? 0)} jalan duluan!`);
        break;
      case "ko":
        this.toastMsg(`K.O.! ${this.seatName(event.seat ?? 0)} menang ronde`);
        this.burst(this.session.state.players[event.seat ?? 0].x, GROUND - 50, SEAT_LIGHT[event.seat ?? 0], 14, 220, 0.5);
        break;
      case "time":
        this.toastMsg("Waktu habis!");
        break;
      case "draw":
        this.toastMsg("Seri - ronde diulang");
        break;
      case "match":
        if ((event.seat ?? 1) === 0) {
          const me = this.session.state.players[0];
          this.confetti(me.x, me.y - 60);
        }
        break;
      default:
        break;
    }
  }

  private burst(x: number, y: number, color: number, count: number, speed: number, life: number): void {
    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const velocity = speed * (0.4 + Math.random() * 0.6);
      this.parts.push({
        kind: "spark",
        x,
        y,
        vx: Math.cos(angle) * velocity,
        vy: Math.sin(angle) * velocity - 40,
        t: 0,
        life,
        color,
        size: 2 + Math.random() * 2,
      });
    }
  }

  private dust(x: number, y: number, count: number): void {
    for (let i = 0; i < count; i += 1) {
      this.parts.push({
        kind: "dust",
        x: x + (Math.random() - 0.5) * 14,
        y: y - 2,
        vx: (Math.random() - 0.5) * 70,
        vy: -30 - Math.random() * 50,
        t: 0,
        life: 0.4,
        color: 0xcbd5e1,
        size: 2.5 + Math.random() * 2,
      });
    }
  }

  private debris(x: number, y: number, count: number): void {
    for (let i = 0; i < count; i += 1) {
      this.parts.push({
        kind: "shard",
        x,
        y,
        vx: (Math.random() - 0.5) * 260,
        vy: -120 - Math.random() * 180,
        t: 0,
        life: 0.7,
        color: Math.random() < 0.5 ? 0x94a3b8 : 0xcbd5e1,
        size: 2.5 + Math.random() * 3,
      });
    }
  }

  private confetti(x: number, y: number): void {
    const colors = [0x2563eb, 0xf59e0b, 0x22c55e, 0xe11d48, 0xa855f7];
    for (let i = 0; i < 40; i += 1) {
      this.parts.push({
        kind: "shard",
        x,
        y,
        vx: (Math.random() - 0.5) * 420,
        vy: -200 - Math.random() * 260,
        t: 0,
        life: 1.2,
        color: colors[Math.floor(Math.random() * colors.length)] ?? 0x2563eb,
        size: 2.5 + Math.random() * 3,
      });
    }
  }

  private floatText(x: number, y: number, text: string, color: string): void {
    this.floats.push({ text, x, y: y - 14, t: 0, life: 0.7, color });
  }

  private toastMsg(text: string, ms = 1600): void {
    this.toast = { text, until: this.clockMs + ms };
  }

  private stepEffects(dt: number): void {
    for (const p of this.parts) {
      p.t += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === "dust" || p.kind === "shard") p.vy += 500 * dt;
    }
    this.parts = this.parts.filter((p) => p.t < p.life);
    if (this.parts.length > 240) this.parts.splice(0, this.parts.length - 240);
    for (const f of this.floats) {
      f.t += dt;
      f.y -= 46 * dt;
    }
    this.floats = this.floats.filter((f) => f.t < f.life);
  }

  /* ------------------------------- rendering ------------------------------- */

  private render(): void {
    this.drawBackground();
    this.drawWorld();
    this.drawEffects();
    this.drawTexts();
  }

  private buildScenery(): void {
    const seed = this.session.state.arena.seed;
    const key = String(seed);
    if (this.sceneryKey === key) return;
    this.sceneryKey = key;
    const random = rng((seed ^ 0x5f3759df) >>> 0);
    const clouds: Cloud[] = [];
    for (let i = 0; i < 6; i += 1) {
      clouds.push({ base: random() * 1200, y: 26 + random() * 100, scale: 0.6 + random() * 0.8, speed: 6 + random() * 10 });
    }
    const far: number[] = [];
    for (let x = 0; x <= WORLD_W * 0.25 + VIEW_W + 240; x += 140) far.push(GROUND - 60 - random() * 90);
    const near: number[] = [];
    for (let x = 0; x <= WORLD_W * 0.5 + VIEW_W + 240; x += 140) near.push(GROUND - 26 - random() * 62);
    this.scenery = { clouds, far, near };
  }

  private drawBackground(): void {
    const g = this.bgG;
    if (!g) return;
    const { width, height } = this.scale;
    const s = this.projection.s;
    g.clear();
    g.fillGradientStyle(COL.skyTop, COL.skyTop, COL.skyBottom, COL.skyBottom, 1);
    g.fillRect(0, 0, width, height);

    g.fillStyle(COL.sun, 0.9);
    g.fillCircle(width * 0.89, Math.max(26, height * 0.12), Math.max(14, 26 * Math.max(0.7, s)));

    this.buildScenery();
    const scenery = this.scenery;
    if (!scenery) return;

    const cloudT = this.clockMs / 1000;
    for (const cloud of scenery.clouds) {
      const cx = ((cloud.base + cloudT * cloud.speed) % (VIEW_W + 260)) - 130;
      const screenX = this.projection.ox + cx * s;
      const screenY = this.projection.oy + cloud.y * s;
      g.fillStyle(COL.cloud, 0.85);
      g.fillEllipse(screenX, screenY, 68 * cloud.scale, 26 * cloud.scale);
      g.fillEllipse(screenX + 22 * s, screenY - 7 * s, 44 * cloud.scale, 22 * cloud.scale);
      g.fillEllipse(screenX - 24 * s, screenY - 5 * s, 36 * cloud.scale, 18 * cloud.scale);
    }

    const groundScreen = this.sy(GROUND);
    const layer = (values: number[], parallax: number, step: number, color: number): void => {
      const off = -this.camX * parallax * s;
      g.fillStyle(color, 1);
      g.beginPath();
      g.moveTo(-20, groundScreen);
      const count = values.length;
      for (let x = -step; x <= this.scale.width + step; x += step) {
        const worldIndex = Math.round((x - off) / step);
        const value = values[((worldIndex % count) + count) % count] ?? GROUND;
        g.lineTo(x, this.sy(value));
      }
      g.lineTo(this.scale.width + 20, groundScreen);
      g.closePath();
      g.fillPath();
    };
    layer(scenery.far, 0.18, 90 * s, COL.farHill);
    layer(scenery.near, 0.45, 70 * s, COL.nearHill);
  }

  private drawWorld(): void {
    const g = this.worldG;
    if (!g) return;
    g.clear();
    const st = this.session.state;
    const s = this.projection.s;
    const groundY = this.sy(GROUND);

    g.fillStyle(COL.ground, 1);
    g.fillRect(0, groundY, this.scale.width, this.scale.height - groundY);
    g.lineStyle(2, COL.groundLine, 1);
    g.lineBetween(0, groundY, this.scale.width, groundY);

    g.lineStyle(2, COL.groundTick, 1);
    const step = 160;
    const first = Math.floor(this.camX / step) * step;
    for (let wx = first; wx < this.camX + VIEW_W + step; wx += step) {
      const x = this.sx(wx);
      g.lineBetween(x, this.sy(GROUND + 9), x, this.sy(GROUND + 15));
    }

    for (const seat of [0, 1] as const) {
      g.fillStyle(SEAT_LIGHT[seat], 0.8);
      const x = this.sx(SPAWN[seat] - 26);
      g.fillRoundedRect(x, this.sy(GROUND - 3), 52 * s, 6 * s, 3 * s);
    }

    for (const crate of st.arena.crates) {
      const x = this.sx(crate.x);
      const top = this.sy(GROUND - crate.h);
      const w = crate.w * s;
      const h = crate.h * s;
      g.fillStyle(COL.crateFill, 1);
      g.fillRect(x, top, w, h);
      g.lineStyle(2 * s, COL.crateStroke, 1);
      g.strokeRect(x, top, w, h);
      g.lineStyle(2 * s, COL.crateBrace, 1);
      g.lineBetween(x + 4 * s, top + 4 * s, x + w - 4 * s, top + h - 4 * s);
      g.lineBetween(x + w - 4 * s, top + 4 * s, x + 4 * s, top + h - 4 * s);
      if (crate.h === 88) g.lineBetween(x, top + h / 2, x + w, top + h / 2);
      if (crate.hp < crate.max) {
        const damage = 1 - crate.hp / crate.max;
        g.lineStyle(1.5 * s, COL.crateCrack, damage);
        g.lineBetween(x + w * 0.3, top + 6 * s, x + w * 0.3 + 6 * s, top + 16 * s);
        g.lineBetween(x + w * 0.7, top + 12 * s, x + w * 0.7 - 6 * s, top + 24 * s);
        if (damage > 0.5) g.lineBetween(x + w * 0.5, top + 20 * s, x + w * 0.5 + 8 * s, top + 34 * s);
      }
    }

    this.drawPlayer(g, 1);
    this.drawPlayer(g, 0);

    for (const bullet of st.bullets) {
      const x = this.sx(bullet.x);
      const y = this.sy(bullet.y);
      const fill = SEAT_FILL[bullet.o];
      g.lineStyle(3 * s, fill, 0.35);
      g.lineBetween(x - bullet.vx * 0.03 * s, y - bullet.vy * 0.03 * s, x, y);
      g.fillStyle(fill, 1);
      g.fillCircle(x, y, Math.max(2, 4.5 * s));
      g.fillStyle(COL.white, 1);
      g.fillCircle(x, y, Math.max(1, 2 * s));
    }

    if (this.clockMs < this.aimUntil && this.pointerAim !== null && st.phase === "play" && !st.players[0].dead) {
      const me = st.players[0];
      const startX = this.sx(me.x);
      const startY = this.sy(me.y - 36);
      const dx = Math.cos(this.pointerAim);
      const dy = -Math.sin(this.pointerAim);
      g.lineStyle(2 * s, COL.muted, 0.4);
      for (let d = 32; d < 110; d += 12) {
        g.lineBetween(startX + dx * d * s, startY + dy * d * s, startX + dx * (d + 7) * s, startY + dy * (d + 7) * s);
      }
    }

    const foe = st.players[1];
    const foeX = this.sx(foe.x);
    if ((foeX < 0 || foeX > this.scale.width) && !foe.dead) {
      const edgeX = foeX < 0 ? 16 : this.scale.width - 16;
      const edgeY = clamp(this.sy(foe.y - 36), 40, this.scale.height - 40);
      const dir = foeX < 0 ? -1 : 1;
      g.fillStyle(COL.white, 0.9);
      g.fillCircle(edgeX, edgeY, 11 * Math.max(0.8, s));
      g.lineStyle(2.4 * s, SEAT_FILL[1], 1);
      g.strokeCircle(edgeX, edgeY, 11 * Math.max(0.8, s));
      g.fillStyle(SEAT_FILL[1], 1);
      g.fillTriangle(edgeX + dir * 6 * s, edgeY, edgeX - dir * 2 * s, edgeY - 5 * s, edgeX - dir * 2 * s, edgeY + 5 * s);
    }
  }

  private drawPlayer(g: Phaser.GameObjects.Graphics, seat: 0 | 1): void {
    const st = this.session.state;
    const p = st.players[seat];
    const s = this.projection.s;
    const x = this.sx(p.x);
    const y = this.sy(p.y);
    const frozen = st.phase === "play" && st.initT > 0 && seat !== st.first && !p.dead;

    if (p.dead) {
      const d = p.face || 1;
      g.fillStyle(COL.white, 1);
      g.lineStyle(2.6 * s, SEAT_STROKE[seat], 0.85);
      g.fillCircle(x - d * 22 * s, y - 8 * s, 8 * s);
      g.strokeCircle(x - d * 22 * s, y - 8 * s, 8 * s);
      g.lineBetween(x - d * 14 * s, y - 8 * s, x + d * 10 * s, y - 8 * s);
      g.lineBetween(x + d * 10 * s, y - 8 * s, x + d * 20 * s, y - 16 * s);
      g.lineBetween(x + d * 10 * s, y - 8 * s, x + d * 22 * s, y - 3 * s);
      g.lineBetween(x - d * 2 * s, y - 8 * s, x - d * 6 * s, y - 1 * s);
      return;
    }

    const stroke = p.hurt > 0 ? COL.hurt : SEAT_STROKE[seat];
    const alpha = frozen ? 0.55 : 1;
    g.lineStyle(2.6 * s, stroke, alpha);

    const headY = y - 50 * s;
    g.fillStyle(COL.white, alpha);
    g.fillCircle(x, headY, 8 * s);
    g.strokeCircle(x, headY, 8 * s);
    g.fillStyle(stroke, alpha);
    g.fillCircle(x + p.face * 3 * s, headY - 2 * s, Math.max(0.8, 1.6 * s));
    g.lineBetween(x, y - 42 * s, x, y - 20 * s);

    if (!p.onGround) {
      g.lineBetween(x, y - 20 * s, x - 7 * s, y - 6 * s);
      g.lineBetween(x, y - 20 * s, x + 8 * s, y - 10 * s);
    } else {
      const swing = Math.abs(p.vx) > 1 ? Math.sin(p.walk) * 6 * s : 0;
      g.lineBetween(x, y - 20 * s, x - 7 * s + swing, y);
      g.lineBetween(x, y - 20 * s, x + 7 * s - swing, y);
    }

    g.lineBetween(x, y - 36 * s, x - p.face * 7 * s, y - 28 * s);

    const ca = Math.cos(p.aim);
    const sa = -Math.sin(p.aim);
    g.lineBetween(x, y - 36 * s, x + ca * 12 * s, y - 36 * s + sa * 12 * s);
    g.lineStyle(4.5 * s, 0x334155, alpha);
    const gunLength = 26 - 60 * p.recoil;
    g.lineBetween(x + ca * 12 * s, y - 36 * s + sa * 12 * s, x + ca * gunLength * s, y - 36 * s + sa * gunLength * s);
    if (p.recoil > 0.055) {
      g.fillStyle(COL.bullet, Math.min(1, p.recoil / 0.1));
      g.fillCircle(x + ca * 32 * s, y - 36 * s + sa * 32 * s, 4 * s);
    }

    g.fillStyle(0xe2e8f0, 1);
    g.fillRect(x - 15 * s, y - 70 * s, 30 * s, 3.5 * s);
    g.fillStyle(SEAT_FILL[seat], 1);
    g.fillRect(x - 15 * s, y - 70 * s, 30 * s * clamp(p.hp / 100, 0, 1), 3.5 * s);

    if (frozen) {
      g.lineStyle(2 * s, 0xf59e0b, 0.9);
      g.strokeCircle(x, y - 84 * s, 4 * s);
      g.fillStyle(0xf59e0b, 0.9);
      g.fillRect(x - 5 * s, y - 82 * s, 10 * s, 8 * s);
    }
  }

  private drawEffects(): void {
    const g = this.fxG;
    if (!g) return;
    const s = this.projection.s;
    g.clear();

    for (const p of this.parts) {
      const progress = p.t / p.life;
      const alpha = Math.max(0, 1 - progress);
      const x = this.sx(p.x);
      const y = this.sy(p.y);
      if (p.kind === "spark") {
        g.fillStyle(p.color, alpha);
        g.fillCircle(x, y, Math.max(1, p.size * (1 - progress * 0.5) * s));
      } else if (p.kind === "dust") {
        g.fillStyle(p.color, 0.5 * alpha);
        g.fillCircle(x, y, Math.max(1, p.size * s));
      } else if (p.kind === "ring") {
        g.lineStyle(2 * s, p.color, 0.7 * alpha);
        g.strokeCircle(x, y, (4 + 14 * progress) * s);
      } else {
        g.fillStyle(p.color, alpha);
        g.fillRect(x - p.size * s, y - p.size * s, p.size * 2 * s, p.size * 2 * s);
      }
    }

    if (this.flashT > 0) {
      g.fillStyle(COL.hurt, this.flashT * 2.4);
      g.fillRect(0, 0, this.scale.width, this.scale.height);
    }
  }

  private drawTexts(): void {
    const st = this.session.state;
    const s = this.projection.s;
    const centerX = this.scale.width / 2;
    const centerY = this.sy(VIEW_H * 0.42);

    let banner = "";
    let sub = "";
    if (!this.started) {
      banner = "STICKMAN SHOOTER";
      sub = "Tekan Enter atau Mulai untuk duel";
    } else if (st.phase === "countdown") {
      banner = String(Math.max(1, Math.ceil(st.t / 0.8)));
      sub = "Mengundi giliran awal...";
    } else if (st.phase === "play") {
      if (st.initT > 0) sub = `${this.seatName(st.first)} jalan duluan!`;
    } else if (st.phase === "roundEnd") {
      banner = st.players.some((p) => p.dead) ? "K.O.!" : "SERI";
      sub = "Ronde berikutnya...";
    } else if (st.phase === "matchEnd") {
      banner = st.matchWinner === 0 ? "KAMU MENANG" : "KAMU KALAH";
      sub = `Skor ${st.score[0]} - ${st.score[1]}`;
    }

    this.bannerText
      ?.setText(banner)
      .setAlpha(banner ? 1 : 0)
      .setFontSize(Math.max(16, 38 * Math.min(1.2, s)))
      .setPosition(centerX, centerY);
    this.subText
      ?.setText(sub)
      .setAlpha(sub ? 1 : 0)
      .setFontSize(Math.max(10, 13 * Math.min(1.2, s)))
      .setPosition(centerX, centerY + 28 * Math.min(1.2, s));

    for (const seat of [0, 1] as const) {
      const p = st.players[seat];
      const node = this.nameTexts[seat];
      node
        ?.setText(seat === 0 ? "KAMU" : "BOT")
        .setColor(seat === 0 ? "#2563eb" : "#e11d48")
        .setPosition(this.sx(p.x), this.sy(p.y) - 76 * s)
        .setAlpha(p.dead ? 0.4 : 1);
    }

    for (let i = 0; i < this.floatTexts.length; i += 1) {
      const node = this.floatTexts[i];
      const state = this.floats[i];
      if (!node) continue;
      if (!state) {
        node.setAlpha(0);
        continue;
      }
      node
        .setText(state.text)
        .setColor(state.color)
        .setPosition(this.sx(state.x), this.sy(state.y))
        .setAlpha(Math.max(0, 1 - state.t / state.life));
    }

    if (this.toastText) {
      const left = this.toast ? this.toast.until - this.clockMs : 0;
      if (!this.toast || left <= 0) {
        this.toastText.setAlpha(0);
      } else {
        this.toastText
          .setText(this.toast.text)
          .setAlpha(Math.min(1, left / 200))
          .setPosition(centerX, 6);
      }
    }
  }

  /* ---------------------------------- HUD ---------------------------------- */

  private seatName(seat: 0 | 1): string {
    return seat === 0 ? "Kamu" : "Bot";
  }

  private hintText(): string {
    const st = this.session.state;
    if (st.phase === "countdown") return "Bersiap: giliran awal sedang diundi.";
    if (st.phase === "matchEnd") return st.matchWinner === 0 ? "Menang! Lanjut level berikutnya atau ulangi." : "Kalah. Coba lacak peti dan tembak dari jarak aman.";
    if (st.players[0].hp <= 25) return "HP rendah: pakai peti sebagai tameng dan hindari tembakan.";
    if (st.bullets.some((b) => b.o === 1)) return "Peluru lawan masuk: lompat ke samping peti.";
    return "Jaga jarak, lompati peti, dan tembak saat garis tembak bersih.";
  }

  private statusText(): string {
    if (!this.started) return "Siap";
    if (this.shell.isPaused()) return "Jeda";
    const st = this.session.state;
    switch (st.phase) {
      case "countdown":
        return "Bersiap";
      case "play":
        return st.initT > 0 ? "Giliran awal" : "Bermain";
      case "roundEnd":
        return "Ronde selesai";
      case "matchEnd":
        return st.matchWinner === 0 ? "Menang" : "Kalah";
      default:
        return "Siap";
    }
  }

  private updateHud(): void {
    const st = this.session.state;
    const me = st.players[0];
    const foe = st.players[1];
    this.shell.setChip("level", this.session.endless ? `E${this.session.levelIndex - CAMPAIGN_LEVELS}` : `${this.session.levelIndex}/${CAMPAIGN_LEVELS}`);
    this.shell.setChip("score", `${st.score[0]} : ${st.score[1]}`);
    this.shell.setChip("timer", String(Math.max(0, Math.ceil(st.roundT))));
    this.shell.setChip("round", `R${Math.max(1, st.round)}`);
    this.shell.setChip("wins", `${st.wins[0]}-${st.wins[1]}`);
    this.shell.setChip("hp", `${Math.max(0, Math.ceil(me.hp))}/${Math.max(0, Math.ceil(foe.hp))}`);
    this.shell.setChip("best", String(this.session.bestScore));
    this.shell.setChip("status", this.statusText());
  }
}

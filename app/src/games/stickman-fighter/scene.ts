/*
 * Phaser view for Stickman Fighter. All rules, combat and bot AI live in
 * logic.ts/session.ts; this file draws the side-scrolling arena, stickman
 * fighters, projectiles and effects, and turns keyboard, pointer and
 * touch-pad input into P1 input.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  GROUND,
  HEROES,
  MOVES,
  VH,
  VW,
  type Fighter,
  type InputState,
  type SimEvent,
  type SimState,
  clamp,
  diffAt,
  floorAt,
  mulberry,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { FighterSession, type FighterResult } from "./session";

const HUD_INTERVAL_MS = 120;

interface Projection {
  s: number;
  ox: number;
  oy: number;
}

interface Particle {
  kind: "spark" | "ring" | "dust" | "shard";
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
  life: number;
  color: number;
}

interface FloatTextState {
  text: string;
  x: number;
  y: number;
  t: number;
  life: number;
  color: string;
}

interface Scenery {
  far: number[];
  mid: number[];
  towers: Array<{ x: number; h: number }>;
}

export interface StickmanSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

function hexColor(css: string): number {
  return Number.parseInt(css.replace("#", ""), 16) || 0xffffff;
}

export class StickmanFighterScene extends Phaser.Scene {
  readonly session: FighterSession;

  private readonly shell: GameShell;
  private readonly hooks: StickmanSceneHooks;

  private bgG: Phaser.GameObjects.Graphics | null = null;
  private worldG: Phaser.GameObjects.Graphics | null = null;
  private fxG: Phaser.GameObjects.Graphics | null = null;
  private bannerText: Phaser.GameObjects.Text | null = null;
  private subText: Phaser.GameObjects.Text | null = null;
  private hintText: Phaser.GameObjects.Text | null = null;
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

  private readonly keys = new Set<string>();
  private attackHeld = false;
  private blockHeld = false;
  private pending = { jump: false, special: false };

  constructor(shell: GameShell, hooks: StickmanSceneHooks) {
    super("stickman-fighter");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new FighterSession({
      onMatchEnd: (result) => this.showResult(result),
      onHud: () => this.updateHud(),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(0x0b1026);
    this.bgG = this.add.graphics();
    this.worldG = this.add.graphics();
    this.fxG = this.add.graphics();

    const textStyle = {
      fontFamily: "system-ui, sans-serif",
      fontStyle: "bold",
      color: "#e2e8f0",
    } as const;
    this.bannerText = this.add.text(0, 0, "", { ...textStyle, fontSize: "38px" }).setOrigin(0.5, 0.5).setAlpha(0);
    this.subText = this.add
      .text(0, 0, "", { ...textStyle, fontSize: "12px", color: "#9aa4b5" })
      .setOrigin(0.5, 0.5)
      .setAlpha(0);
    this.toastText = this.add
      .text(0, 0, "", { ...textStyle, fontSize: "12px", backgroundColor: "rgba(11,16,38,0.92)", padding: { x: 10, y: 4 } })
      .setOrigin(0.5, 0)
      .setAlpha(0);
    this.hintText = this.add.text(0, 0, "", { ...textStyle, fontSize: "10px", color: "#94a3b8" }).setOrigin(0, 1).setAlpha(0.9);
    for (let i = 0; i < 2; i += 1) {
      this.nameTexts.push(this.add.text(0, 0, "", { ...textStyle, fontSize: "10px" }).setOrigin(0.5, 1));
    }
    for (let i = 0; i < 12; i += 1) {
      this.floatTexts.push(this.add.text(0, 0, "", { ...textStyle, fontSize: "13px" }).setOrigin(0.5, 1).setAlpha(0));
    }

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);
    this.layout();
    this.resetView();
    this.bindInput();
    this.updateHud();
    this.openMenu();

    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.off("pointerdown", this.handlePointerDown, this);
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
    // The hero menu is the only way to start a level: re-show it if the shell
    // closed it (Escape) instead of leaving the match stuck in the menu phase.
    if (this.session.state.phase === "menu" && !this.shell.isPaused() && !this.shell.isDialogOpen()) {
      this.renderMenuDialog();
    }
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    if (!frozen) {
      const input = this.playerInput();
      this.session.advance(dt, input);
      for (const event of this.session.takeEvents()) this.handleEvent(event);
    } else {
      this.session.takeEvents();
      this.pending.jump = false;
      this.pending.special = false;
      // Drop pad presses accumulated while paused/dialog-blocked so they do
      // not fire a stale jump or special on resume.
      for (const control of ["left", "right", "up", "down", "attack", "block", "special", "jump", "hint"]) {
        this.shell.consumePress(0, control);
      }
    }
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

  setPaused(_paused: boolean): void {
    /* The shell overlay freezes the sim through shell.isPaused(); keeping the
       Phaser scene alive lets P/Esc still toggle the pause. */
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

  /** Opens the pre-match hero select for the current level. */
  openHeroMenu(): void {
    this.openMenu();
  }

  toggleHint(): void {
    this.session.toggleHint();
    this.updateHud();
  }

  private resetView(): void {
    this.parts = [];
    this.floats = [];
    this.shake = 0;
    this.flashT = 0;
    this.sceneryKey = "";
    this.camX = this.cameraTarget();
    this.updateHud();
  }

  private cameraTarget(): number {
    const S = this.session.state;
    const mid = (S.f[0].x + S.f[1].x) / 2 - VW / 2;
    // Keep the player between 40% and 60% of the view when the duel spreads
    // out; the off-screen arrow points at the opponent.
    const biased = clamp(mid, S.f[0].x - VW * 0.6, S.f[0].x - VW * 0.4);
    return clamp(biased, 0, Math.max(0, S.worldW - VW));
  }

  /* -------------------------------- input -------------------------------- */

  private bindInput(): void {
    this.input.on("pointerdown", this.handlePointerDown, this);
    this.input.on("pointerup", this.handlePointerUp, this);
    this.input.on("pointerupoutside", this.handlePointerUp, this);
    this.input.mouse?.disableContextMenu();
    this.input.keyboard?.on("keydown", this.handleKeyDown, this);
    this.input.keyboard?.on("keyup", this.handleKeyUp, this);
    window.addEventListener("blur", this.handleBlur);
  }

  private readonly handleBlur = (): void => {
    this.keys.clear();
    this.attackHeld = false;
    this.blockHeld = false;
  };

  private readonly handlePointerDown = (pointer: Phaser.Input.Pointer): void => {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (pointer.rightButtonDown()) this.blockHeld = true;
    else this.attackHeld = true;
  };

  private readonly handlePointerUp = (): void => {
    this.attackHeld = false;
    this.blockHeld = false;
  };

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const code = event.code;
    this.keys.add(code);
    if (event.repeat) return;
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
    if (code === "Enter") {
      const phase = this.session.state.phase;
      const blocked =
        this.shell.isDialogOpen("help") || this.shell.isDialogOpen("cheats") || this.shell.isDialogOpen("levels");
      if (!blocked && phase === "menu") {
        event.preventDefault();
        this.startMatch();
        return;
      }
      if (!blocked && phase === "matchend") {
        event.preventDefault();
        if (this.session.state.matchWinner === 0) this.nextLevel();
        else this.restartLevel();
        return;
      }
    }
    if (this.shell.isDialogOpen() || this.shell.isPaused()) return;
    switch (code) {
      case "KeyI":
        event.preventDefault();
        this.toggleHint();
        break;
      case "KeyR":
        event.preventDefault();
        this.restartLevel();
        break;
      case "KeyB":
        event.preventDefault();
        this.togglePad();
        break;
      case "Space":
      case "ArrowUp":
      case "KeyW":
        event.preventDefault();
        this.pending.jump = true;
        break;
      case "KeyL":
      case "KeyE":
        event.preventDefault();
        this.pending.special = true;
        break;
      default:
        break;
    }
  };

  private readonly handleKeyUp = (event: KeyboardEvent): void => {
    this.keys.delete(event.code);
  };

  private playerInput(): InputState {
    const held = (code: string): boolean => this.keys.has(code);
    const jump = this.pending.jump || this.shell.consumePress(0, "jump") || this.shell.consumePress(0, "up");
    const special = this.pending.special || this.shell.consumePress(0, "special");
    this.pending.jump = false;
    this.pending.special = false;
    return {
      l: held("KeyA") || held("ArrowLeft") || this.shell.isControlDown(0, "left"),
      r: held("KeyD") || held("ArrowRight") || this.shell.isControlDown(0, "right"),
      j: jump,
      a:
        held("KeyJ") ||
        held("KeyZ") ||
        this.attackHeld ||
        this.shell.isControlDown(0, "attack"),
      b:
        held("KeyK") ||
        held("KeyX") ||
        held("ShiftLeft") ||
        held("ShiftRight") ||
        this.blockHeld ||
        this.shell.isControlDown(0, "block"),
      s: special,
    };
  }

  private togglePad(): void {
    this.padVisible = !this.padVisible;
    this.shell.setPadsVisible(this.padVisible);
    this.layout();
  }

  /* -------------------------------- panels -------------------------------- */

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
    for (const name of ["menu", "help", "cheats", "levels", "result"]) this.shell.hideDialog(name);
  }

  private openMenu(): void {
    this.closeDialogs();
    this.session.openMenu();
    this.resetView();
    this.renderMenuDialog();
  }

  private renderMenuDialog(): void {
    const session = this.session;
    const level = session.level;
    const heroButtons = HEROES.map((hero, index) => {
      const button = h(
        "button",
        {
          class: `shell-button${index === session.hero ? " primary" : ""}`,
          type: "button",
          style: `border-color:${hero.color}`,
        },
        `${hero.name} \u00b7 ${hero.sp}`,
      );
      button.addEventListener("click", () => {
        session.setHero(index);
        this.resetView();
        this.renderMenuDialog();
      });
      return button;
    });
    const info = [
      `Level ${session.levelIndex}${session.endless ? " (endless)" : `/${CAMPAIGN_LEVELS}`} \u00b7 ${level.name}`,
      `Lawan: ${level.enemy.name} (${level.enemy.hero}) \u00b7 ${level.rules.wins} ronde \u00b7 ${level.rules.time}s`,
      "Arena baru tiap ronde; siapa dapat serangan pertama diundi.",
    ];
    this.shell.showDialog("menu", {
      title: "Pilih jagoanmu",
      wide: true,
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text: "Gerak + tahan SERANG (combo otomatis) + jurus. Pijakan bisa ditembus dari bawah.",
        }),
        h("div", { class: "shell-cheats" }, ...heroButtons),
        ...info.map((line) => h("p", { class: "shell-cheat-note", text: line })),
        h("p", { class: "shell-cheat-note", text: `Rekor menang: ${session.bestScore} \u00b7 Level terbaik: ${session.bestLevel}` }),
      ),
      actions: [{ label: "Mulai duel", variant: "primary", onClick: () => this.startMatch() }],
    });
  }

  private startMatch(): void {
    this.shell.hideDialog("menu");
    this.session.start();
    this.resetView();
    const S = this.session.state;
    this.toastMsg(`Ronde ${S.round}: ${S.names[S.first]} dapat serangan pertama!`);
  }

  private showResult(result: FighterResult): void {
    this.updateHud();
    const won = result.won;
    const actions: DialogAction[] = [{ label: "Main lagi", onClick: () => this.restartLevel() }];
    if (won) {
      actions.push({
        label: result.level >= CAMPAIGN_LEVELS ? "Mulai endless" : "Level berikutnya",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    } else {
      actions.push({ label: "Coba lagi", variant: "primary", onClick: () => this.restartLevel() });
    }
    actions.push({ label: "Ganti jagoan", onClick: () => this.openMenu() });

    const lines = [
      `Level ${result.level}${result.endless ? "" : `/${CAMPAIGN_LEVELS}`} \u00b7 ${result.name}`,
      won ? "Juara! Lawan tumbang." : "Kalah... coba strategi lain!",
    ];
    if (result.cheated) lines.push("Rekor tidak dicatat (cheat aktif).");
    else if (result.newBest) lines.push(`Rekor baru: ${result.bestScore} kemenangan!`);
    else lines.push(`Rekor: ${result.bestScore} kemenangan`);
    if (result.campaignComplete) lines.push("Campaign selesai! Mode endless 101+ terbuka.");

    const stats = h(
      "div",
      { class: "shell-stats" },
      h("div", { class: "shell-stat" }, h("b", { text: "Ronde" }), h("span", { text: `${result.rounds[0]}-${result.rounds[1]}` })),
      h("div", { class: "shell-stat" }, h("b", { text: "Best" }), h("span", { text: String(result.bestScore) })),
      h("div", { class: "shell-stat" }, h("b", { text: "Level" }), h("span", { text: String(result.level) })),
    );

    this.shell.showDialog("result", {
      title: won ? "Menang!" : "Kalah",
      wide: true,
      body: h("div", {}, ...lines.map((line) => h("p", { text: line })), stats),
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
    const s = clamp(Math.min(availW / VW, availH / VH), 0.1, 3);
    this.projection = {
      s,
      ox: (width - VW * s) / 2,
      oy: margin + (availH - VH * s) / 2,
    };
    this.camX = clamp(this.camX, 0, Math.max(0, this.session.state.worldW - VW));
  }

  private sx(x: number): number {
    return this.projection.ox + (x - this.camX) * this.projection.s + this.shx;
  }

  private sy(y: number): number {
    return this.projection.oy + y * this.projection.s + this.shy;
  }

  /* -------------------------------- camera -------------------------------- */

  private updateCamera(dt: number): void {
    const target = this.cameraTarget();
    if (Math.abs(this.camX - target) > 420) this.camX = target;
    else this.camX += (target - this.camX) * (1 - Math.exp(-dt * 6));
    this.shake *= Math.exp(-dt * 7);
    if (this.shake < 0.05) this.shake = 0;
    this.shx = Math.sin(this.clockMs * 0.12) * this.shake;
    this.shy = Math.cos(this.clockMs * 0.15) * this.shake * 0.6;
    this.flashT = Math.max(0, this.flashT - dt);
  }

  /* -------------------------------- effects -------------------------------- */

  private handleEvent(event: SimEvent): void {
    if (event.k === "hit") {
      this.spark(event.x, event.y, hexColor(event.c ?? "#fde047"));
      if (event.d) this.floatText(event.x, event.y - 8, `-${event.d}`, "#fca5a5");
      this.shake = Math.min(10, this.shake + 4);
    } else if (event.k === "block") {
      this.spark(event.x, event.y, 0x60a5fa);
      this.floatText(event.x, event.y - 8, "TANGKIS", "#93c5fd");
      this.shake = Math.min(6, this.shake + 2);
    } else if (event.k === "land" || event.k === "dust") {
      this.dust(event.x, event.y);
    } else if (event.k === "trail") {
      this.parts.push({ kind: "ring", x: event.x, y: event.y, vx: 0, vy: 0, t: 0, life: 0.3, color: hexColor(event.c ?? "#facc15") });
    } else if (event.k === "freeze") {
      this.shards(event.x, event.y);
      this.floatText(event.x, event.y - 16, "BEKU!", "#7dd3fc");
    } else if (event.k === "sp") {
      this.parts.push({ kind: "ring", x: event.x, y: event.y, vx: 0, vy: 0, t: 0, life: 0.35, color: hexColor(event.c ?? "#fde047") });
    } else if (event.k === "ko") {
      this.shake = 16;
      this.flashT = 0.4;
      this.spark(event.x, event.y, 0xffffff);
      this.floatText(event.x, event.y - 20, "K.O.!", "#fde047");
    }
  }

  private spark(x: number, y: number, color: number): void {
    this.parts.push({ kind: "spark", x, y, vx: 0, vy: 0, t: 0, life: 0.32, color });
  }

  private dust(x: number, y: number): void {
    for (let i = 0; i < 4; i += 1) {
      this.parts.push({
        kind: "dust",
        x: x + (Math.random() * 16 - 8),
        y: y - 2,
        vx: Math.random() * 40 - 20,
        vy: -20 - Math.random() * 25,
        t: 0,
        life: 0.4,
        color: 0x8b95a7,
      });
    }
  }

  private shards(x: number, y: number): void {
    for (let i = 0; i < 6; i += 1) {
      this.parts.push({
        kind: "shard",
        x,
        y,
        vx: Math.random() * 160 - 80,
        vy: -60 - Math.random() * 90,
        t: 0,
        life: 0.5,
        color: 0x7dd3fc,
      });
    }
  }

  private floatText(x: number, y: number, text: string, color: string): void {
    this.floats.push({ text, x, y, t: 0, life: 0.75, color });
  }

  private stepEffects(dt: number): void {
    for (const p of this.parts) {
      p.t += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === "shard") p.vy += 600 * dt;
    }
    this.parts = this.parts.filter((p) => p.t < p.life);
    if (this.parts.length > 220) this.parts.splice(0, this.parts.length - 220);
    for (const f of this.floats) {
      f.t += dt;
      f.y -= 46 * dt;
    }
    this.floats = this.floats.filter((f) => f.t < f.life);
  }

  private toastMsg(text: string, ms = 2400): void {
    this.toast = { text, until: this.clockMs + ms };
  }

  /* ------------------------------- rendering ------------------------------- */

  private render(): void {
    this.drawBackground();
    this.drawWorld();
    this.drawEffects();
    this.drawTexts();
  }

  private buildScenery(S: SimState): void {
    const key = `${S.seed}:${S.worldW}`;
    if (this.sceneryKey === key) return;
    this.sceneryKey = key;
    const r = mulberry((S.seed ^ 0x5f3759df) >>> 0);
    const wFar = Math.ceil(S.worldW * 0.2) + VW + 240;
    const wMid = Math.ceil(S.worldW * 0.5) + VW + 240;
    const far: number[] = [];
    for (let x = 0; x <= wFar; x += 90) far.push(GROUND - 50 - r() * 110);
    const mid: number[] = [];
    for (let x = 0; x <= wMid; x += 70) mid.push(GROUND - 16 - r() * 64);
    const towers: Array<{ x: number; h: number }> = [];
    for (let x = 60; x < wMid; x += 150) if (r() < 0.6) towers.push({ x, h: 26 + r() * 30 });
    this.scenery = { far, mid, towers };
  }

  private drawBackground(): void {
    const g = this.bgG;
    if (!g) return;
    const { width, height } = this.scale;
    const s = this.projection.s;
    g.clear();
    g.fillGradientStyle(0x0b1026, 0x0b1026, 0x171d3a, 0x171d3a, 1);
    g.fillRect(0, 0, width, height);

    const moonX = width * 0.82;
    const moonY = Math.max(24, height * 0.14);
    const moonR = Math.max(10, 24 * s);
    g.fillStyle(0xe2e8f0, 0.07);
    g.fillCircle(moonX, moonY, moonR * 1.7);
    g.fillStyle(0xe2e8f0, 0.85);
    g.fillCircle(moonX, moonY, moonR);

    this.buildScenery(this.session.state);
    const sc = this.scenery;
    if (!sc) return;
    const oy = this.projection.oy;
    const groundScreen = oy + GROUND * s;

    const layer = (values: number[], parallax: number, step: number, color: number): void => {
      const off = -this.camX * parallax * s;
      g.fillStyle(color, 1);
      g.beginPath();
      g.moveTo(-20, groundScreen);
      for (let x = -step; x <= width + step; x += step) {
        const worldIndex = Math.round((x - off) / step);
        const n = values.length;
        const value = values[((worldIndex % n) + n) % n] ?? GROUND;
        g.lineTo(x, oy + value * s);
      }
      g.lineTo(width + 20, groundScreen);
      g.closePath();
      g.fillPath();
    };

    layer(sc.far, 0.18, 90 * s, 0x141b36);
    layer(sc.mid, 0.45, 70 * s, 0x1a2240);

    g.fillStyle(0x212b50, 1);
    for (const tower of sc.towers) {
      const x = this.projection.ox + (tower.x - this.camX * 0.45) * s;
      if (x < -80 || x > width + 80) continue;
      g.fillTriangle(x, groundScreen, x + 10 * s, groundScreen - tower.h * s, x + 20 * s, groundScreen);
    }
  }

  private drawWorld(): void {
    const g = this.worldG;
    if (!g) return;
    g.clear();
    const S = this.session.state;
    const s = this.projection.s;
    const width = this.scale.width;
    const groundY = this.sy(GROUND);

    g.fillStyle(0x10162b, 1);
    g.fillRect(0, groundY, width, this.scale.height - groundY);
    g.lineStyle(2 * s, 0x31406e, 1);
    g.lineBetween(0, groundY, width, groundY);

    g.lineStyle(1.5 * s, 0x1b2340, 1);
    const gs = 90;
    const g0 = Math.floor(this.camX / gs) * gs;
    for (let wx = g0; wx < this.camX + VW + gs; wx += gs) {
      const x = this.sx(wx);
      g.lineBetween(x, this.sy(GROUND + 16), x + 26 * s, this.sy(GROUND + 16));
    }

    g.fillStyle(0x31406e, 1);
    for (const fx of [10, S.worldW - 14]) g.fillRect(this.sx(fx), this.sy(GROUND - 90), 4 * s, 90 * s);

    for (const p of S.plats) {
      const x = this.sx(p.x);
      const y = this.sy(p.y);
      const w = p.w * s;
      g.fillStyle(0x232c44, 1);
      g.fillRoundedRect(x, y, w, 10 * s, 5 * s);
      g.fillStyle(0x3d4c78, 1);
      g.fillRoundedRect(x, y, w, 3 * s, 1.5 * s);
    }

    this.drawFighter(g, S.f[1]);
    this.drawFighter(g, S.f[0]);

    for (const p of S.pr) {
      const px = this.sx(p.x);
      const py = this.sy(p.y);
      const sg = Math.sign(p.vx) || 1;
      if (p.kind === "blaze") {
        g.fillStyle(0xfb923c, 0.5);
        g.fillCircle(px - sg * 12 * s, py, 5 * s);
        g.fillStyle(0xfdba74, 1);
        g.fillCircle(px, py, 8 * s);
        g.fillStyle(0xfff7ed, 1);
        g.fillCircle(px, py, 4 * s);
      } else {
        g.fillStyle(0xbae6fd, 0.5);
        g.fillCircle(px, py, 9 * s);
        g.fillStyle(0x7dd3fc, 1);
        g.fillCircle(px, py, 5 * s);
        g.lineStyle(1.5 * s, 0xe0f2fe, 1);
        g.lineBetween(px - 8 * s, py, px + 8 * s, py);
        g.lineBetween(px, py - 8 * s, px, py + 8 * s);
      }
    }
  }

  private drawFighter(g: Phaser.GameObjects.Graphics, f: Fighter): void {
    const S = this.session.state;
    const s = this.projection.s;
    const x = this.sx(f.x);
    const y = this.sy(f.y);
    const d = f.face;
    const col = hexColor(f.flash > 0 ? "#ffffff" : f.frz > 0 ? "#7dd3fc" : f.color);
    const fy = this.sy(floorAt(S, f));
    const hgt = Math.max(0, (fy - y) / s);
    const shadowR = Math.max(6, 14 - hgt * 0.05) * s;
    g.fillStyle(0x000000, 0.4);
    g.fillEllipse(x, fy + 7 * s, shadowR * 2, 8 * s);

    if (f.ko) {
      g.lineStyle(3 * s, col, 0.9);
      g.fillStyle(0x0a0d16, 1);
      g.fillCircle(x - d * 24 * s, y - 9 * s, 8 * s);
      g.strokeCircle(x - d * 24 * s, y - 9 * s, 8 * s);
      g.lineBetween(x - d * 16 * s, y - 8 * s, x + d * 10 * s, y - 8 * s);
      g.lineBetween(x + d * 10 * s, y - 8 * s, x + d * 22 * s, y - 13 * s);
      g.lineBetween(x + d * 10 * s, y - 8 * s, x + d * 20 * s, y - 4 * s);
      g.lineBetween(x - d * 6 * s, y - 8 * s, x - d * 14 * s, y - 16 * s);
      g.lineBetween(x - d * 2 * s, y - 8 * s, x - d * 6 * s, y - 2 * s);
      const a = (this.clockMs / 1000) * 4;
      g.fillStyle(0xfde047, 1);
      g.fillCircle(x - d * 24 * s + Math.cos(a) * 12 * s, y - 26 * s + Math.sin(a) * 4 * s, 2 * s);
      return;
    }

    const pin = S.pIn[f === S.f[0] ? 0 : 1];
    const moving = !!(pin.l || pin.r) && !f.blk && f.onG;
    const bob = f.onG && !moving && !f.atk ? Math.sin((this.clockMs / 1000) * 3 + (f === S.f[1] ? 2 : 0)) * 1.3 * s : 0;
    const hy = y - 62 * s + bob;
    const shoulderY = y - 54 * s + bob;
    const armY = y - 46 * s + bob;
    const hipY = y - 28 * s + bob;

    g.lineStyle(3 * s, col, 1);
    g.fillStyle(0x0a0d16, 1);
    g.fillCircle(x, hy, 8 * s);
    g.strokeCircle(x, hy, 8 * s);
    g.fillStyle(col, 1);
    g.fillCircle(x + d * 3.5 * s, hy - s, 1.6 * s);
    g.lineBetween(x, shoulderY, x, hipY);

    if (!f.onG) {
      g.lineBetween(x, hipY, x - 8 * s, hipY + 12 * s);
      g.lineBetween(x - 8 * s, hipY + 12 * s, x - s, hipY + 16 * s);
      g.lineBetween(x, hipY, x + 9 * s, hipY + 11 * s);
      g.lineBetween(x + 9 * s, hipY + 11 * s, x + 3 * s, hipY + 16 * s);
    } else if (f.atk && f.atk.kind === "kick") {
      const m = MOVES.kick;
      const p = clamp((f.atk.t - m.wind) / m.act, 0, 1);
      const ext = Math.sin(p * Math.PI);
      g.lineBetween(x, hipY, x - d * 5 * s, hipY + 28 * s);
      g.lineBetween(x, hipY, x + d * (10 + 24 * ext) * s, hipY + (-2 - 6 * ext) * s);
    } else {
      const sw = moving ? Math.sin(f.walk * 12) * 7 : 0;
      g.lineBetween(x, hipY, x + (-7 + sw) * s, hipY + 28 * s);
      g.lineBetween(x, hipY, x + (7 - sw) * s, hipY + 28 * s);
    }

    if (f.blk) {
      g.lineBetween(x, armY, x + d * 10 * s, armY - 8 * s);
      g.lineBetween(x, armY, x + d * 14 * s, armY + 3 * s);
      g.lineBetween(x + d * 14 * s, armY + 3 * s, x + d * 16 * s, armY - 9 * s);
      g.lineStyle(2 * s, 0x60a5fa, 0.85);
      g.beginPath();
      if (d > 0) g.arc(x + d * 19 * s, armY - 2 * s, 15 * s, -Math.PI / 2, Math.PI / 2);
      else g.arc(x + d * 19 * s, armY - 2 * s, 15 * s, Math.PI / 2, Math.PI * 1.5);
      g.strokePath();
    } else if (f.atk && f.atk.kind === "punch") {
      const m = MOVES.punch;
      const p = clamp((f.atk.t - m.wind) / m.act, 0, 1);
      const ext = Math.sin(p * Math.PI);
      g.lineBetween(x, armY, x - d * 8 * s, armY + 10 * s);
      g.lineBetween(x, armY, x + d * (8 + 22 * ext) * s, armY - 2 * s);
    } else if (f.dash > 0) {
      g.lineBetween(x, armY, x - d * 14 * s, armY + 6 * s);
      g.lineBetween(x, armY, x - d * 12 * s, armY + 10 * s);
    } else if (f.spPose > 0) {
      g.lineBetween(x, armY, x + d * 20 * s, armY - 6 * s);
      g.lineBetween(x, armY, x + d * 18 * s, armY + 5 * s);
    } else {
      const swA = moving ? Math.sin(f.walk * 12) * 4 : 0;
      g.lineBetween(x, armY, x + (-d * 9 + swA) * s, armY + 12 * s);
      g.lineBetween(x, armY, x + (d * 9 - swA) * s, armY + 12 * s);
    }

    if (f.frz > 0) {
      g.fillStyle(0x7dd3fc, 0.22);
      g.fillRoundedRect(x - 14 * s, y - 74 * s, 28 * s, 76 * s, 6 * s);
      g.lineStyle(s, 0xbae6fd, 1);
      g.strokeRoundedRect(x - 14 * s, y - 74 * s, 28 * s, 76 * s, 6 * s);
    }
    if (f.lock > 0 && S.phase === "fight") {
      g.fillStyle(0xcbd5e1, 0.8);
      for (let i = 0; i < 3; i += 1) {
        g.fillCircle(x - 8 * s + Math.sin(this.clockMs * 0.004 + i) * 3 * s, hy - (14 + i * 6) * s, (1.2 + i * 0.4) * s);
      }
    }
    if (f === S.f[0] && (S.phase === "fight" || S.phase === "intro")) {
      g.fillStyle(0x34d399, 1);
      g.fillTriangle(x, hy - 18 * s, x - 5 * s, hy - 26 * s, x + 5 * s, hy - 26 * s);
    }

    const ratio = clamp(f.hp / f.maxHp, 0, 1);
    const bw = 40 * s;
    const bh = 3 * s;
    const bx = x - bw / 2;
    const by = hy - 36 * s;
    g.fillStyle(0x0a0d16, 0.65);
    g.fillRect(bx, by, bw, bh);
    g.fillStyle(col, 1);
    g.fillRect(bx, by, bw * ratio, bh);

    const spRatio = f.spMax > 0 ? clamp(1 - f.sp / f.spMax, 0, 1) : 1;
    const spy = by + bh + 1.5 * s;
    g.fillStyle(0x0a0d16, 0.65);
    g.fillRect(bx, spy, bw, 2 * s);
    g.fillStyle(f.sp <= 0 ? 0xfde047 : 0x38bdf8, 1);
    g.fillRect(bx, spy, bw * spRatio, 2 * s);
  }

  private drawEffects(): void {
    const g = this.fxG;
    if (!g) return;
    const s = this.projection.s;
    g.clear();

    for (const p of this.parts) {
      const pr = p.t / p.life;
      const al = Math.max(0, 1 - pr);
      const px = this.sx(p.x);
      const py = this.sy(p.y);
      if (p.kind === "spark") {
        const r = (6 + 18 * pr) * s;
        g.lineStyle(2.5 * s, p.color, al);
        g.lineBetween(px - r, py, px + r, py);
        g.lineBetween(px, py - r, px, py + r);
        g.lineBetween(px - r * 0.7, py - r * 0.7, px + r * 0.7, py + r * 0.7);
        g.lineBetween(px + r * 0.7, py - r * 0.7, px - r * 0.7, py + r * 0.7);
      } else if (p.kind === "ring") {
        g.lineStyle(2 * s, p.color, 0.7 * al);
        g.strokeCircle(px, py, (4 + 14 * pr) * s);
      } else if (p.kind === "dust") {
        g.fillStyle(p.color, 0.5 * al);
        g.fillCircle(px, py, 2.5 * s);
      } else {
        g.lineStyle(2 * s, p.color, al);
        g.lineBetween(px, py, px + p.vx * 0.03 * s, py + p.vy * 0.03 * s);
      }
    }

    const S = this.session.state;
    const op = S.f[1];
    if (!op.ko) {
      const ox = this.sx(op.x);
      const ay = clamp(this.sy(op.y - 70), 56, this.scale.height - 40);
      const alpha = 0.55 + 0.35 * Math.sin((this.clockMs / 1000) * 6);
      g.fillStyle(hexColor(op.color), alpha);
      if (ox < -8) g.fillTriangle(16, ay, 28, ay - 8, 28, ay + 8);
      else if (ox > this.scale.width + 8) g.fillTriangle(this.scale.width - 16, ay, this.scale.width - 28, ay - 8, this.scale.width - 28, ay + 8);
    }

    if (this.flashT > 0 && g) {
      g.fillStyle(0xffffff, this.flashT);
      g.fillRect(0, 0, this.scale.width, this.scale.height);
    }
  }

  private drawTexts(): void {
    const S = this.session.state;
    const s = this.projection.s;
    if (this.bannerText) {
      this.bannerText
        .setText(S.banner)
        .setAlpha(S.banner ? 1 : 0)
        .setPosition(this.scale.width / 2, this.projection.oy + VH * 0.42 * s)
        .setFontSize(Math.max(18, 38 * Math.min(1.2, s)));
    }
    if (this.subText) {
      this.subText
        .setText(S.sub)
        .setAlpha(S.sub ? 1 : 0)
        .setPosition(this.scale.width / 2, this.projection.oy + VH * 0.42 * s + 30 * Math.min(1.2, s));
    }
    for (let i = 0; i < this.nameTexts.length; i += 1) {
      const f = S.f[i === 0 ? 0 : 1];
      const node = this.nameTexts[i];
      if (!node) continue;
      const label = i === 0 ? (f.name === "Kamu" ? "KAMU" : f.name) : f.name;
      node
        .setText(label)
        .setColor(f.color)
        .setPosition(this.sx(f.x), this.sy(f.y) - 100 * s)
        .setVisible(!f.ko);
    }
    for (let i = 0; i < this.floatTexts.length; i += 1) {
      const node = this.floatTexts[i];
      const state = this.floats[i];
      if (!node) continue;
      if (!state) {
        node.setAlpha(0);
        continue;
      }
      const p = state.t / state.life;
      node
        .setText(state.text)
        .setColor(state.color)
        .setPosition(this.sx(state.x), this.sy(state.y))
        .setAlpha(Math.max(0, 1 - p));
    }
    if (this.hintText) {
      this.hintText
        .setText(this.session.hintOn ? this.session.hintText() : "")
        .setPosition(10, this.scale.height - 8);
    }
    if (this.toastText) {
      const left = this.toast ? this.toast.until - this.clockMs : 0;
      if (!this.toast || left <= 0) {
        this.toastText.setAlpha(0);
      } else {
        this.toastText
          .setText(this.toast.text)
          .setAlpha(Math.min(1, left / 200))
          .setPosition(this.scale.width / 2, 6);
      }
    }
  }

  /* ---------------------------------- HUD ---------------------------------- */

  private updateHud(): void {
    const S = this.session.state;
    const me = S.f[0];
    const foe = S.f[1];
    this.shell.setChip("level", this.session.endless ? `E${this.session.levelIndex}` : `${this.session.levelIndex}/${CAMPAIGN_LEVELS}`);
    this.shell.setChip("timer", String(Math.max(0, Math.ceil(S.timer))));
    this.shell.setChip("round", `R${S.round}`);
    this.shell.setChip("wins", `${S.wins[0]}-${S.wins[1]}`);
    this.shell.setChip("hp", `${Math.max(0, Math.ceil(me.hp))}/${Math.max(0, Math.ceil(foe.hp))}`);
    this.shell.setChip("best", String(this.session.bestScore));
    this.shell.setChip("status", this.statusText());
  }

  private statusText(): string {
    const S = this.session.state;
    if (S.phase === "menu") return "Pilih jagoan";
    if (S.phase === "intro") return "Bersiap";
    if (S.phase === "fight") return `vs Bot \u00b7 ${diffAt(S.diff).name}`;
    if (S.phase === "ko") return "K.O.!";
    if (S.phase === "roundend") return "Jeda ronde";
    return S.matchWinner === 0 ? "Menang" : "Kalah";
  }
}

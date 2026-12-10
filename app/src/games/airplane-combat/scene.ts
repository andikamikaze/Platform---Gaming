/*
 * Phaser view for Airplane Combat. Rules and the simulation live in
 * logic.ts/session.ts; this file draws the sky, terrain, foes, player craft,
 * projectiles and effects with Phaser Graphics, and turns keyboard, pointer and
 * touch-pad input into one seat input. All HUD/overlay chrome comes from the
 * shared GameShell.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  ARENA_H,
  ARENA_W,
  AIRCRAFT,
  CAMPAIGN_TOTAL,
  CHEAT_ACTIONS,
  CHEAT_TOGGLES,
  type CheatActionKey,
  type CheatKey,
  CRAFTS,
  ENEMY,
  type FoeState,
  GROUND,
  type InputState,
  SPECIAL_LABEL,
  clamp,
  enemyOf,
  foeCenterY,
  themeOf,
} from "./logic";
import { CAMPAIGN_LEVELS, levelLabel, missionName } from "./levels";
import { AirplaneCombatSession, type AirplaneResult, clampCampaignLevel } from "./session";

const HUD_INTERVAL_MS = 120;

/* Enemy intel text, ported from the legacy overlay (FOE_LABEL / FOE_ROLE). */
const FOE_LABEL: Record<string, string> = {
  dart: "Dart",
  wing: "Heli",
  gunship: "Gunship",
  drone: "Drone",
  seeker: "Seeker",
  orbiter: "Orbiter",
  lancer: "Lancer",
  miner: "Miner",
  ace: "Ace",
  flak: "Flak",
  tank: "Howitzer",
  sam: "SAM",
  warship: "Warship",
  cram: "C-RAM",
  mortar: "Mortar",
  tesla: "Tesla",
  core: "Core",
  dread: "Dreadnought",
};

const FOE_ROLE: Record<string, string> = {
  dart: "Fast strafing runs",
  wing: "Escort helicopter · tail chase",
  gunship: "Armored, 3-round burst",
  drone: "Guided rammer · divertible by flares",
  seeker: "Fast straight rammer",
  orbiter: "Circles · radial bullet rings",
  lancer: "Telegraphed charge laser",
  miner: "Lays floating proximity mines",
  ace: "Air boss · 4 phases incl. spiral & dash",
  flak: "Long-range flak bursts",
  tank: "Self-propelled · 3-round burst",
  sam: "Homing missiles",
  warship: "Naval gun · 3-round salvo",
  cram: "Intercepts missiles & rockets",
  mortar: "Arcing airburst shrapnel",
  tesla: "Charged area pulse",
  core: "Bunker · launches darts",
  dread: "Ground boss · 4 phases",
};

const PICKUP_COLOR: Record<string, number> = {
  hp: 0x10b981,
  ammo: 0x0ea5e9,
  pow: 0xef4444,
  shield: 0x38bdf8,
  gem: 0xf59e0b,
};

const PICKUP_LETTER: Record<string, string> = { hp: "+", ammo: "A", pow: "P", shield: "S", gem: "$" };

interface Projection {
  s: number;
  ox: number;
  oy: number;
}

function hex(color: string, fallback = 0xffffff): number {
  const value = Number.parseInt(color.replace("#", ""), 16);
  return Number.isFinite(value) ? value : fallback;
}

function hash(n: number): number {
  const x = Math.sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
}

/** Phaser view for airplane-combat; all rules live in logic.ts/session.ts. */
export class AirplaneCombatScene extends Phaser.Scene {
  readonly session: AirplaneCombatSession;

  private readonly shell: GameShell;

  private bgG: Phaser.GameObjects.Graphics | null = null;
  private worldG: Phaser.GameObjects.Graphics | null = null;
  private bannerText: Phaser.GameObjects.Text | null = null;
  private bannerSub: Phaser.GameObjects.Text | null = null;
  private bossText: Phaser.GameObjects.Text | null = null;
  private fxTexts: Phaser.GameObjects.Text[] = [];

  private projection: Projection = { s: 1, ox: 0, oy: 0 };
  private padVisible = false;
  private hudAccumulator = 0;
  private clockMs = 0;

  private readonly keys = new Set<string>();
  private aim = { active: false, x: 0, y: 0 };
  private pointerFire = false;
  private specialQueued = false;
  private flareQueued = false;

  constructor(shell: GameShell) {
    super("airplane-combat");
    this.shell = shell;
    this.session = new AirplaneCombatSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.showResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(0x0b1120);
    this.bgG = this.add.graphics();
    this.worldG = this.add.graphics();

    const style = { fontFamily: "ui-monospace, monospace", fontStyle: "bold", color: "#f8fafc" } as const;
    this.bannerText = this.add.text(0, 0, "", { ...style, fontSize: "30px" }).setOrigin(0.5).setDepth(6).setAlpha(0);
    this.bannerSub = this.add.text(0, 0, "", { ...style, fontSize: "12px" }).setOrigin(0.5).setDepth(6).setAlpha(0);
    this.bossText = this.add.text(0, 0, "", { ...style, fontSize: "9px" }).setOrigin(0.5).setDepth(6).setAlpha(0);
    this.fxTexts = Array.from({ length: 14 }, () =>
      this.add.text(0, 0, "", { ...style, fontSize: "11px" }).setOrigin(0.5).setDepth(5).setVisible(false),
    );

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);
    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.updateHud();
    this.showHangar();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.off("pointerdown", this.onPointerDown, this);
      this.input.off("pointermove", this.onPointerMove, this);
      this.input.off("pointerup", this.onPointerUp, this);
      this.input.off("pointerupoutside", this.onPointerUp, this);
      this.input.keyboard?.off("keydown", this.onKeyDown, this);
      this.input.keyboard?.off("keyup", this.onKeyUp, this);
    });
  }

  update(_time: number, delta: number): void {
    this.clockMs += delta;
    this.pollPad();
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    if (!frozen && this.session.state.phase !== "select") {
      this.session.advance(delta / 1000, this.buildInput());
    } else {
      this.specialQueued = false;
      this.flareQueued = false;
    }
    this.render();
    this.hudAccumulator += delta;
    if (this.hudAccumulator >= HUD_INTERVAL_MS) {
      this.hudAccumulator = 0;
      this.updateHud();
    }
  }

  /* ------------------------------ public API ------------------------------ */

  setPaused(paused: boolean): void {
    this.session.pause(paused);
    this.keys.clear();
    this.pointerFire = false;
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("levels");
    this.session.restart();
    this.updateHud();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.session.next();
    this.updateHud();
  }

  loadLevel(index: number): void {
    this.shell.hideDialog("levels");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("result");
    if (!this.session.load(index)) return;
    this.updateHud();
  }

  openHangar(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("levels");
    this.session.toHangar();
    this.updateHud();
    this.showHangar();
  }

  toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    this.shell.hideDialog("cheats");
    this.shell.showDialog("help", {
      title: "How to play - Airplane Combat",
      wide: true,
      body: this.helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  toggleCheats(): void {
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    if (this.shell.isDialogOpen("help")) return;
    this.showCheatsDialog();
  }

  /* -------------------------------- hangar -------------------------------- */

  private showHangar(): void {
    const session = this.session;
    const selected = session.player?.veh ?? "fighter";
    const cards = CRAFTS.map((key) => {
      const a = AIRCRAFT[key];
      const on = key === selected;
      return h(
        "button",
        {
          class: "shell-button",
          type: "button",
          "aria-pressed": on ? "true" : "false",
          onclick: () => {
            session.selectCraft(key);
            this.updateHud();
            this.showHangar();
          },
        },
        h("strong", { text: a.label }),
        h("span", { text: ` · ${SPECIAL_LABEL[a.special]} x${a.ammo}` }),
        h("span", { text: ` · SPD ${a.spd} · ARM ${a.armor} · PWR ${a.gun}` }),
        h("span", { text: ` · BOMB x${a.bombs} · FLR 3` }),
        h("span", { text: on ? " · SELECTED" : "" }),
      );
    });

    this.shell.showDialog("hangar", {
      title: `Hangar - ${missionName(session.levelIndex)}`,
      wide: true,
      body: h(
        "div",
        {},
        h("p", {
          text: `Mission ${session.levelIndex} of ${CAMPAIGN_LEVELS}+ · Unlocked ${session.unlocked} · Best ${session.best} · Clears ${session.clears}`,
        }),
        h("p", { text: "Pick an aircraft, inspect the enemy fleet or launch the mission." }),
        h("div", { class: "shell-cheats" }, ...cards),
      ),
      actions: [
        { label: "Enemy fleet", onClick: () => this.showEnemyFleet() },
        { label: "Launch", variant: "primary", onClick: () => this.launch() },
      ],
    });
  }

  private launch(): void {
    this.shell.hideDialog("hangar");
    this.session.launch();
    this.updateHud();
  }

  private showEnemyFleet(): void {
    const rows = Object.entries(ENEMY).map(([kind, d]) => {
      const tags = [
        d.boss ? "BOSS" : "",
        d.ram ? "RAM" : "",
        kind === "core" ? "SPAWNER" : "",
        kind === "sam" ? "HOMING" : "",
        kind === "orbiter" ? "RADIAL" : "",
        kind === "lancer" ? "LASER" : "",
        kind === "miner" ? "MINES" : "",
        kind === "tesla" ? "PULSE" : "",
        kind === "mortar" ? "AIRBURST" : "",
        kind === "gunship" && d.air ? "BURST" : "",
      ].filter(Boolean);
      return h(
        "p",
        {},
        h("strong", { text: `${FOE_LABEL[kind] ?? kind} · ${d.air ? "AIR" : "GROUND"}` }),
        h("span", { text: ` · HP ${d.hp} · DMG ${d.dmg} · PTS ${d.score}` }),
        h("span", { text: ` · ${FOE_ROLE[kind] ?? ""}` }),
        tags.length ? h("span", { text: ` [${tags.join(" ")}]` }) : null,
      );
    });
    this.shell.showDialog("enemy", {
      title: "Enemy fleet",
      wide: true,
      body: h("div", {}, ...rows),
      actions: [{ label: "Back to hangar", variant: "primary", onClick: () => this.showHangar() }],
    });
  }

  /* -------------------------------- cheats -------------------------------- */

  private showCheatsDialog(): void {
    const s = this.session.state;
    const toggle = (key: CheatKey, label: string): HTMLElement =>
      h(
        "button",
        {
          class: "shell-button",
          type: "button",
          onclick: () => {
            this.session.toggleCheat(key);
            this.showCheatsDialog();
          },
        },
        `${label}: ${s.cheats[key] ? "ON" : "OFF"}`,
      );
    const action = (key: CheatActionKey, label: string): HTMLElement =>
      h(
        "button",
        {
          class: "shell-button",
          type: "button",
          onclick: () => {
            this.session.cheatAction(key);
            if (s.phase === "takeoff" || s.phase === "play") this.showCheatsDialog();
            else this.shell.hideDialog("cheats");
          },
        },
        label,
      );

    this.shell.showDialog("cheats", {
      title: "Cheats",
      wide: true,
      body: h(
        "div",
        {},
        h("p", { text: "Local only. The legacy game keeps progress with cheats on; use them freely." }),
        h("div", { class: "shell-cheats" }, ...CHEAT_TOGGLES.map((c) => toggle(c.key, c.label))),
        h("div", { class: "shell-cheats" }, ...CHEAT_ACTIONS.map((c) => action(c.key, c.label))),
        h(
          "div",
          { class: "shell-cheats" },
          h("button", { class: "shell-button", type: "button", onclick: () => this.loadLevel(this.session.levelIndex - 1) }, "Previous mission"),
          h("button", { class: "shell-button", type: "button", onclick: () => this.loadLevel(this.session.levelIndex + 1) }, "Next mission"),
          h("button", { class: "shell-button", type: "button", onclick: () => this.showLevelsDialog() }, "Pick mission..."),
        ),
      ),
    });
  }

  private showLevelsDialog(): void {
    const input = h("input", {
      type: "number",
      min: 1,
      max: 9999,
      value: String(this.session.levelIndex),
      "aria-label": "Mission number",
    });
    const load = (index: number): void => {
      if (!Number.isFinite(index) || index < 1) return;
      this.loadLevel(Math.floor(index));
    };
    this.shell.showDialog("levels", {
      title: "Mission list",
      body: h(
        "div",
        {},
        h("p", {
          text: `${CAMPAIGN_LEVELS} handcrafted missions, then a deterministic endless generator from 101+. Unlocked: ${this.session.unlocked}. Best score: ${this.session.best}.`,
        }),
        h(
          "div",
          { class: "shell-cheats" },
          h("button", { class: "shell-button", type: "button", onclick: () => load(this.session.levelIndex - 1) }, "Previous"),
          h("button", { class: "shell-button", type: "button", onclick: () => load(this.session.levelIndex + 1) }, "Next"),
          input,
          h("button", { class: "shell-button", type: "button", onclick: () => load(clampCampaignLevel(Number(input.value))) }, "Load mission"),
        ),
      ),
    });
  }

  /* --------------------------------- help --------------------------------- */

  private helpBody(): HTMLElement {
    const section = (title: string, items: string[]): HTMLElement =>
      h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

    return h(
      "div",
      {},
      section("Desktop", [
        "W A S D / arrows - fly. Space - fire (hold).",
        "X / K / Shift - special weapon. B - drop bombs (unlimited, hold). V - flares.",
        "Mouse - aim · click - fire · right-click - special.",
        "P pause · H help · C cheats · R restart.",
      ]),
      section("Mobile", [
        "On-screen D-pad to fly, FIRE, ORD, BOMB and FLR buttons.",
        "Drag on the canvas to aim (touch fires from the FIRE pad).",
      ]),
      section("Rules", [
        "Campaign: 100 handcrafted missions, then an endless generator from level 101+.",
        "Clear a mission by destroying every aircraft and ground target in its wave.",
        "Difficulty rises with scroll speed, spawn density, enemy HP and enemy damage.",
        "Pickups: HULL repair, AMMO refill, GEM score, POW gun upgrade (single to double to triple), SHIELD barrier.",
        "Flares (V) bend SAMs and rammer drones away from you; 3 charges, slow regen.",
        "Boss every 5th mission (Ace, 4 phases); every 10th a ground Dreadnought. Mission 100 has both.",
        "New threats: Orbiter radial rings, Lancer charge-laser, Miner floating mines, Mortar airburst, Tesla area pulse.",
        "Progress unlocks the next mission; Retry resumes from your highest unlocked mission.",
        "Combos, remaining hull and boss kills grant bonus points.",
      ]),
    );
  }

  /* -------------------------------- result -------------------------------- */

  private showResult(result: AirplaneResult): void {
    this.updateHud();
    const next = result.level + 1;
    if (result.kind === "clear") {
      const actions: DialogAction[] = [
        { label: "Replay", onClick: () => this.restartLevel() },
        { label: "Next mission", variant: "primary", onClick: () => this.nextLevel() },
        { label: "Hangar", onClick: () => this.openHangar() },
      ];
      this.shell.showDialog("result", {
        title: result.campaignComplete ? "Campaign complete!" : "Mission clear",
        body: h(
          "div",
          {},
          h("p", { text: `${result.name} · ${result.endless ? `Endless ${result.level}` : `LV ${result.level}/${CAMPAIGN_LEVELS}`}` }),
          h("p", { text: `Bonus +${result.bonus} · Score ${result.score} · Best ${result.best} · Kills ${result.kills}` }),
          h("p", { text: result.campaignComplete ? "The endless campaign is next." : this.nextMissionText(next) }),
        ),
        actions,
      });
      return;
    }
    this.shell.showDialog("result", {
      title: "Game over",
      body: h(
        "div",
        {},
        h("p", { text: `${result.name} · ${result.endless ? `Endless ${result.level}` : `LV ${result.level}/${CAMPAIGN_LEVELS}`}` }),
        h("p", { text: `Score ${result.score} · Best ${result.best} · Kills ${result.kills}` }),
        h("p", { text: `Retry resumes mission ${result.level}.` }),
      ),
      actions: [
        { label: "Retry", variant: "primary", onClick: () => this.restartLevel() },
        { label: "Hangar", onClick: () => this.openHangar() },
      ],
    });
  }

  private nextMissionText(level: number): string {
    const n = Math.max(1, level | 0);
    if (n <= CAMPAIGN_TOTAL) return `Next: Mission ${n} · ${missionName(n)}`;
    return `Next: Endless ${n}`;
  }

  /* -------------------------------- input -------------------------------- */

  private bindInput(): void {
    this.input.mouse?.disableContextMenu();
    this.input.on("pointerdown", this.onPointerDown, this);
    this.input.on("pointermove", this.onPointerMove, this);
    this.input.on("pointerup", this.onPointerUp, this);
    this.input.on("pointerupoutside", this.onPointerUp, this);
    this.input.keyboard?.on("keydown", this.onKeyDown, this);
    this.input.keyboard?.on("keyup", this.onKeyUp, this);
  }

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    const pos = this.toLogical(pointer.x, pointer.y);
    this.aim.active = true;
    this.aim.x = pos.x;
    this.aim.y = pointer.wasTouch ? clamp(pos.y - 34, 0, ARENA_H) : pos.y;
    if (pointer.wasTouch) return;
    if (pointer.rightButtonDown()) this.specialQueued = true;
    else this.pointerFire = true;
  }

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    const pos = this.toLogical(pointer.x, pointer.y);
    if (pointer.wasTouch) {
      if (!pointer.isDown) return;
      this.aim.active = true;
      this.aim.x = pos.x;
      this.aim.y = clamp(pos.y - 34, 0, ARENA_H);
      return;
    }
    this.aim.active = true;
    this.aim.x = pos.x;
    this.aim.y = pos.y;
  }

  private onPointerUp(): void {
    this.pointerFire = false;
  }

  private onKeyDown(event: KeyboardEvent): void {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    this.keys.add(event.code);
    if (event.repeat) return;
    switch (event.code) {
      case "KeyX":
      case "KeyK":
      case "ShiftLeft":
        this.specialQueued = true;
        event.preventDefault();
        break;
      case "KeyV":
        this.flareQueued = true;
        event.preventDefault();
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
      case "KeyA":
      case "KeyD":
      case "KeyW":
      case "KeyS":
      case "ArrowLeft":
      case "ArrowRight":
      case "ArrowUp":
      case "ArrowDown":
        this.aim.active = false;
        break;
      default:
        break;
    }
  }

  private onKeyUp(event: KeyboardEvent): void {
    this.keys.delete(event.code);
  }

  private pollPad(): void {
    if (this.shell.consumePress(0, "special")) this.specialQueued = true;
    if (this.shell.consumePress(0, "flare")) this.flareQueued = true;
  }

  private buildInput(): InputState {
    const left = this.keys.has("KeyA") || this.keys.has("ArrowLeft") || this.shell.isControlDown(0, "left");
    const right = this.keys.has("KeyD") || this.keys.has("ArrowRight") || this.shell.isControlDown(0, "right");
    const up = this.keys.has("KeyW") || this.keys.has("ArrowUp") || this.shell.isControlDown(0, "up");
    const down = this.keys.has("KeyS") || this.keys.has("ArrowDown") || this.shell.isControlDown(0, "down");
    const kx = (right ? 1 : 0) - (left ? 1 : 0);
    const ky = (down ? 1 : 0) - (up ? 1 : 0);
    const special = this.specialQueued;
    const flare = this.flareQueued;
    this.specialQueued = false;
    this.flareQueued = false;
    return {
      kx,
      ky,
      fire: this.keys.has("Space") || this.pointerFire || this.shell.isControlDown(0, "fire"),
      special,
      bomb: this.keys.has("KeyB") || this.shell.isControlDown(0, "bomb"),
      flare,
      aim: kx === 0 && ky === 0 && this.aim.active ? { x: this.aim.x, y: this.aim.y } : null,
    };
  }

  /* -------------------------------- layout -------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const margin = 8;
    const padReserve = this.padVisible ? Math.min(170, height * 0.28) : 0;
    const availableW = Math.max(120, width - margin * 2);
    const availableH = Math.max(160, height - margin * 2 - padReserve);
    const s = clamp(Math.min(availableW / ARENA_W, availableH / ARENA_H), 0.1, 4);
    this.projection = {
      s,
      ox: width / 2 - (ARENA_W * s) / 2,
      oy: margin + (availableH - ARENA_H * s) / 2,
    };
  }

  private px(x: number): number {
    return this.projection.ox + x * this.projection.s;
  }

  private py(y: number): number {
    return this.projection.oy + y * this.projection.s;
  }

  private toLogical(x: number, y: number): { x: number; y: number } {
    const { s, ox, oy } = this.projection;
    return { x: clamp((x - ox) / s, 0, ARENA_W), y: clamp((y - oy) / s, 0, ARENA_H) };
  }

  /* ------------------------------- rendering ------------------------------- */

  private render(): void {
    const state = this.session.state;
    this.drawBackground(state.phase, state.theme, state.scroll, state.t, state.bolt);
    this.drawWorld();
    this.drawTexts();
  }

  private drawBackground(phase: string, themeIndex: number, scroll: number, time: number, bolt: number): void {
    const g = this.bgG;
    if (!g) return;
    g.clear();
    const { width, height } = this.scale;
    g.fillStyle(0x0b1120, 1);
    g.fillRect(0, 0, width, height);

    const th = themeOf(themeIndex);
    const s = this.projection.s;
    g.fillGradientStyle(hex(th.top), hex(th.top), hex(th.bot), hex(th.bot), 1);
    g.fillRect(this.px(0), this.py(0), ARENA_W * s, GROUND * s);

    /* stars */
    if (th.star > 0) {
      for (let i = 0; i < 60; i += 1) {
        const sx = hash(i * 3.7) * ARENA_W;
        const sy = hash(i * 9.1) * (GROUND - 120);
        const alpha = th.star * (0.3 + 0.7 * Math.abs(Math.sin(time * 1.5 + i)));
        g.fillStyle(0xe2e8f0, alpha);
        g.fillRect(this.px(sx), this.py(sy), Math.max(1, 1.6 * s), Math.max(1, 1.6 * s));
      }
    }

    /* sun / moon glow */
    const sunX = this.px(ARENA_W - 140);
    const sunY = this.py(th.sunY);
    g.fillStyle(hex(th.sun), 0.12);
    g.fillCircle(sunX, sunY, 70 * s);
    g.fillStyle(hex(th.sun), 0.18);
    g.fillCircle(sunX, sunY, 44 * s);
    g.fillStyle(hex(th.sun), 1);
    g.fillCircle(sunX, sunY, (th.night ? 16 : 22) * s);

    /* clouds (3 parallax layers) */
    for (let layer = 0; layer < 3; layer += 1) {
      const par = 0.1 + layer * 0.12;
      const step = 260 - layer * 40;
      const baseY = 70 + layer * 60;
      const off = scroll * par;
      const alpha = 0.5 - layer * 0.12;
      g.fillStyle(hex(th.cloud), alpha);
      const start = Math.floor(off / step) - 1;
      const end = Math.floor(off / step) + Math.ceil(ARENA_W / step) + 2;
      for (let i = start; i < end; i += 1) {
        const cx = i * step - off + hash(i * 7.3 + layer) * 80;
        const cy = baseY + hash(i * 3.1 + layer) * 40;
        const r = 18 + hash(i * 5.9 + layer) * 16;
        g.fillEllipse(this.px(cx), this.py(cy), r * 2 * s, r * s);
        g.fillEllipse(this.px(cx + r * 0.9), this.py(cy + 4), r * 1.4 * s, r * 0.7 * s);
        g.fillEllipse(this.px(cx - r * 0.9), this.py(cy + 5), r * 1.2 * s, r * 0.6 * s);
      }
    }

    /* far mountains with snow caps */
    const mOff = scroll * 0.18;
    const mStep = 150;
    for (let i = Math.floor(mOff / mStep) - 1; i < Math.floor(mOff / mStep) + Math.ceil(ARENA_W / mStep) + 2; i += 1) {
      const mx = i * mStep - mOff;
      const mh = 70 + hash(i * 1.7) * 90;
      const mw = mStep * 0.9;
      g.fillStyle(hex(th.far), 1);
      g.fillTriangle(this.px(mx), this.py(GROUND), this.px(mx + mw / 2), this.py(GROUND - mh), this.px(mx + mw), this.py(GROUND));
      if (mh > 110) {
        g.fillStyle(hex(th.farCap), 1);
        g.fillTriangle(
          this.px(mx + mw / 2 - 12),
          this.py(GROUND - mh + 22),
          this.px(mx + mw / 2),
          this.py(GROUND - mh),
          this.px(mx + mw / 2 + 12),
          this.py(GROUND - mh + 22),
        );
      }
    }

    /* near hills */
    const nOff = scroll * 0.42;
    const nStep = 90;
    g.fillStyle(hex(th.near), 1);
    for (let i = Math.floor(nOff / nStep) - 1; i < Math.floor(nOff / nStep) + Math.ceil(ARENA_W / nStep) + 2; i += 1) {
      const nx = i * nStep - nOff;
      const nh = 24 + hash(i * 3.1) * 46;
      const nw = nStep * 0.8;
      g.fillEllipse(this.px(nx + nw / 2), this.py(GROUND), nw * s, nh * 2 * s);
    }

    /* ground */
    g.fillStyle(hex(th.ground), 1);
    g.fillRect(this.px(0), this.py(GROUND), ARENA_W * s, (ARENA_H - GROUND) * s);
    g.lineStyle(Math.max(1, 2 * s), hex(th.edge), 1);
    g.lineBetween(this.px(0), this.py(GROUND), this.px(ARENA_W), this.py(GROUND));

    /* runway + airport during the hangar / takeoff */
    const runway = phase === "select" || phase === "takeoff";
    if (runway) {
      g.fillStyle(th.night ? 0x1e293b : 0xe2e8f0, 1);
      g.fillRect(this.px(0), this.py(GROUND), ARENA_W * s, 30 * s);
      g.lineStyle(1, hex(th.edge), 1);
      g.lineBetween(this.px(0), this.py(GROUND + 0.5), this.px(ARENA_W), this.py(GROUND + 0.5));
      g.fillStyle(th.night ? 0x38bdf8 : 0xcbd5e1, 1);
      for (let i = 0; i < 22; i += 1) {
        const rx = (((i * 70 - scroll) % 1540) + 1540) % 1540 - 200;
        g.fillRect(this.px(rx), this.py(GROUND + 14), 34 * s, Math.max(1, 2 * s));
      }
      /* hangar + tower */
      const bx = this.px(70 - scroll);
      g.fillStyle(hex(th.far), 1);
      g.fillRect(bx, this.py(GROUND - 44), 190 * s, 44 * s);
      g.lineStyle(1.6, hex(th.near), 1);
      g.strokeRect(bx, this.py(GROUND - 44), 190 * s, 44 * s);
      g.fillStyle(hex(th.near), 1);
      for (let i = 0; i < 7; i += 1) g.fillRect(bx + (12 + i * 25) * s, this.py(GROUND - 32), 14 * s, 12 * s);
      const tx = this.px(320 - scroll);
      g.fillStyle(hex(th.far), 1);
      g.fillRect(tx, this.py(GROUND - 92), 24 * s, 92 * s);
      g.fillRect(tx - 9 * s, this.py(GROUND - 112), 42 * s, 22 * s);
      g.lineStyle(1.6, hex(th.accent), 1);
      g.lineBetween(tx + 12 * s, this.py(GROUND - 112), tx + 12 * s, this.py(GROUND - 128));
    }

    /* rain + lightning */
    if (th.rain) {
      g.lineStyle(1, 0xe2e8f0, 0.5);
      for (let i = 0; i < 60; i += 1) {
        const rx = ((((i * 37 + time * 300) % (ARENA_W + 80)) + ARENA_W + 80) % (ARENA_W + 80)) - 40;
        const ry = ((((i * 53 + time * 600) % (ARENA_H + 40)) + ARENA_H + 40) % (ARENA_H + 40)) - 20;
        g.lineBetween(this.px(rx), this.py(ry), this.px(rx - 6), this.py(ry + 14));
      }
      if (bolt > 0) {
        g.lineStyle(2, 0xf8fafc, 0.9);
        let bx = hash(Math.floor(time)) * ARENA_W;
        let by = 0;
        let lastX = bx;
        let lastY = by;
        while (by < GROUND - 60) {
          by += 40;
          bx += hash(Math.floor(time) * 10 + by) * 60 - 30;
          g.lineBetween(this.px(lastX), this.py(lastY), this.px(bx), this.py(by));
          lastX = bx;
          lastY = by;
        }
      }
    }
  }

  private drawWorld(): void {
    const g = this.worldG;
    if (!g) return;
    g.clear();
    const state = this.session.state;
    const s = this.projection.s;

    /* ground foes behind everything on the ground line */
    for (const foe of state.foes) if (!enemyOf(foe.kind).air) this.drawFoe(g, foe, s);

    /* mines */
    for (const mine of state.mines) {
      const x = this.px(mine.x);
      const y = this.py(mine.y);
      g.fillStyle(0x3f6212, 1);
      g.fillCircle(x, y, 8 * s);
      g.lineStyle(Math.max(1, 1.6 * s), 0x65a30d, 1);
      for (let i = 0; i < 6; i += 1) {
        const a = i * 1.047 + mine.t;
        g.lineBetween(x + Math.cos(a) * 8 * s, y + Math.sin(a) * 8 * s, x + Math.cos(a) * 12 * s, y + Math.sin(a) * 12 * s);
      }
      g.fillStyle(Math.sin(mine.t * 8) > 0 ? 0xfde047 : 0xdc2626, 1);
      g.fillCircle(x, y, 2.4 * s);
    }

    /* pickups */
    for (const pickup of state.pickups) {
      const x = this.px(pickup.x);
      const y = this.py(pickup.y);
      const col = PICKUP_COLOR[pickup.kind] ?? 0xf59e0b;
      g.fillStyle(col, 0.3 + 0.2 * Math.sin(pickup.t * 6));
      g.fillCircle(x, y, 14 * s);
      g.fillStyle(col, 1);
      g.fillRect(x - 8 * s, y - 8 * s, 16 * s, 16 * s);
      g.lineStyle(Math.max(1, 1.4 * s), 0xffffff, 1);
      g.strokeRect(x - 8 * s, y - 8 * s, 16 * s, 16 * s);
      g.fillStyle(0xffffff, 1);
      const letter = PICKUP_LETTER[pickup.kind] ?? "?";
      if (letter === "+") {
        g.fillRect(x - Math.max(1, s), y - 4 * s, Math.max(2, 2 * s), 8 * s);
        g.fillRect(x - 4 * s, y - Math.max(1, s), 8 * s, Math.max(2, 2 * s));
      } else if (letter === "A") {
        g.fillTriangle(x, y - 4 * s, x - 4 * s, y + 4 * s, x + 4 * s, y + 4 * s);
      } else if (letter === "P") {
        g.fillTriangle(x - 4 * s, y - 4 * s, x + 4 * s, y, x - 4 * s, y + 4 * s);
      } else if (letter === "S") {
        g.fillCircle(x, y, 3.6 * s);
      } else {
        g.fillTriangle(x, y - 4 * s, x + 4 * s, y, x, y + 4 * s);
        g.fillTriangle(x, y - 4 * s, x - 4 * s, y, x, y + 4 * s);
      }
    }

    /* air foes */
    for (const foe of state.foes) if (enemyOf(foe.kind).air) this.drawFoe(g, foe, s);

    /* support drones */
    for (const drone of state.drones) {
      const x = this.px(drone.x);
      const y = this.py(drone.y);
      g.fillStyle(0x7c3aed, 0.9);
      g.fillTriangle(x + 9 * s, y, x - 6 * s, y - 5 * s, x - 6 * s, y + 5 * s);
      g.lineStyle(1, 0xc084fc, 0.8);
      g.strokeCircle(x, y, 9 * s);
    }

    /* players */
    for (const player of state.players) {
      if (!player.alive) continue;
      const x = this.px(player.x);
      const y = this.py(player.y);
      const theme = themeOf(state.theme);
      const col = player.flash > 0 ? 0x0f172a : hex(theme.accent);
      const tilt = player.tilt;
      const cos = Math.cos(tilt);
      const sin = Math.sin(tilt);
      const pt = (lx: number, ly: number): [number, number] => [x + (lx * cos - ly * sin) * s, y + (lx * sin + ly * cos) * s];
      const alpha = player.cloak > 0 ? 0.3 : 1;
      g.fillStyle(col, alpha);
      this.poly(g, [pt(24, 0), pt(4, -5), pt(-14, -4), pt(-10, 0), pt(-14, 4), pt(4, 5)], col, alpha);
      this.poly(g, [pt(2, -2), pt(-8, -12), pt(-2, -12), pt(6, -2)], col, alpha);
      this.poly(g, [pt(2, 2), pt(-8, 12), pt(-2, 12), pt(6, 2)], col, alpha);
      g.fillStyle(0xdbeafe, alpha);
      g.fillCircle(x + 8 * s * cos, y + 8 * s * sin, Math.max(1, 3 * s));
      /* exhaust */
      g.fillStyle(0xfbbf24, alpha * 0.8);
      g.fillTriangle(...pt(-16, -2), ...pt(-28 - Math.sin(this.clockMs * 0.04) * 4, 0), ...pt(-16, 2));
      if (player.shield > 0) {
        g.lineStyle(Math.max(1, 1.6 * s), 0x38bdf8, 0.5 + 0.3 * Math.sin(player.spin * 6));
        const points: Array<[number, number]> = [];
        for (let i = 0; i < 6; i += 1) {
          const a = i * 1.047 + player.spin;
          points.push([x + Math.cos(a) * 26 * s, y + Math.sin(a) * 26 * s]);
        }
        this.strokePoly(g, points);
      }
      if (player.cloak > 0) {
        g.lineStyle(Math.max(1, 1.2 * s), 0xa21caf, 0.6);
        g.strokeCircle(x, y, (22 + Math.sin(player.spin * 8) * 2) * s);
      }
    }

    /* player shots */
    for (const shot of state.shots) {
      const x = this.px(shot.x);
      const y = this.py(shot.y);
      g.lineStyle(Math.max(1, (shot.crit ? 3 : 2.4) * s), shot.crit ? 0xe879f9 : 0xfbbf24, 1);
      g.lineBetween(x - shot.vx * 0.014 * s, y - shot.vy * 0.014 * s, x, y);
    }

    /* enemy shots */
    for (const shot of state.eshots) {
      const x = this.px(shot.x);
      const y = this.py(shot.y);
      if (shot.kind === "sam") {
        g.lineStyle(Math.max(1, 3 * s), 0x38bdf8, 1);
        g.lineBetween(x - shot.vx * 0.03 * s, y - shot.vy * 0.03 * s, x, y);
      } else if (shot.kind === "orb" || shot.kind === "shrap") {
        g.fillStyle(shot.kind === "orb" ? 0x22d3ee : 0xfbbf24, 1);
        g.fillCircle(x, y, 3.4 * s);
      } else {
        const col = shot.kind === "shell" || shot.kind === "mortar" ? 0xea580c : shot.kind === "flak" ? 0xa16207 : 0xdc2626;
        g.fillStyle(col, 1);
        g.fillCircle(x, y, (shot.kind === "bullet" ? 3 : 4) * s);
      }
    }

    /* specials */
    for (const sp of state.specials) {
      if (sp.delay > 0) continue;
      const x = this.px(sp.x);
      const y = this.py(sp.y);
      if (sp.kind === "bomb") {
        g.fillStyle(0x475569, 1);
        g.fillEllipse(x, y, 9 * s, 15 * s);
        g.fillStyle(0xfb923c, 1);
        g.fillCircle(x, y - 6.5 * s, 1.5 * s);
      } else {
        g.lineStyle(Math.max(1, (sp.heavy ? 5 : sp.small ? 2 : 3.6) * s), sp.kind === "rocket" ? 0xf87171 : sp.heavy ? 0xfbbf24 : 0xe879f9, 1);
        g.lineBetween(x - sp.vx * (sp.heavy ? 0.045 : 0.03) * s, y - sp.vy * (sp.heavy ? 0.045 : 0.03) * s, x, y);
        g.fillStyle(0xfff7ed, 1);
        g.fillCircle(x, y, (sp.heavy ? 3.5 : 2) * s);
      }
    }

    /* beams */
    for (const beam of state.beams) {
      const active = beam.t > beam.charge;
      if (!active) continue;
      const ex = beam.x + Math.cos(beam.ang) * beam.len;
      const ey = beam.y + Math.sin(beam.ang) * beam.len;
      g.lineStyle(Math.max(2, 10 * s), 0xbe185d, 0.6);
      g.lineBetween(this.px(beam.x), this.py(beam.y), this.px(ex), this.py(ey));
      g.lineStyle(Math.max(1, 4 * s), 0xfbcfe8, 1);
      g.lineBetween(this.px(beam.x), this.py(beam.y), this.px(ex), this.py(ey));
      g.lineStyle(Math.max(1, 1.6 * s), 0xffffff, 1);
      g.lineBetween(this.px(beam.x), this.py(beam.y), this.px(ex), this.py(ey));
    }

    /* flares */
    for (const flare of state.flares) {
      g.fillStyle(0xfde047, 1);
      g.fillCircle(this.px(flare.x), this.py(flare.y), (3 + Math.sin(flare.t * 30)) * s);
    }

    /* particles */
    for (const part of state.parts) {
      const k = clamp(part.t / part.life, 0, 1);
      const x = this.px(part.x);
      const y = this.py(part.y);
      if (part.k === "smoke") {
        g.fillStyle(hex(part.c), 1 - k);
        g.fillCircle(x, y, part.r * (0.6 + k * 1.9) * s);
      } else if (part.k === "debris") {
        g.fillStyle(hex(part.c), 1 - k);
        g.fillRect(x - (part.r * s) / 2, y - (part.r * s) / 2, part.r * s, part.r * s);
      } else {
        g.fillStyle(hex(part.c), 1 - k);
        g.fillCircle(x, y, part.r * (1 - k * 0.5) * s);
      }
    }

    /* fx shapes */
    for (const fx of state.fx) {
      if (fx.kind === "text" || fx.kind === "dmg" || fx.kind === "combo") continue;
      const k = clamp(fx.t / fx.life, 0, 1);
      const x = this.px(fx.x);
      const y = this.py(fx.y);
      if (fx.kind === "muzzle") {
        g.fillStyle(hex(fx.c), 1 - k);
        g.fillCircle(x, y, fx.r0 * (1 + k) * s);
      } else if (fx.kind === "flash") {
        g.fillStyle(hex(fx.c), 1 - k);
        g.fillCircle(x, y, fx.r0 * (1 + k * 2) * s);
      } else if (fx.kind === "fire") {
        g.fillStyle(0xf97316, 1 - k);
        g.fillCircle(x, y, fx.r0 * (0.5 + k) * s);
        g.fillStyle(0xfde047, 1 - k);
        g.fillCircle(x, y, fx.r0 * (0.5 + k) * 0.6 * s);
        g.fillStyle(0xfff7ed, 1 - k);
        g.fillCircle(x, y, fx.r0 * (0.5 + k) * 0.3 * s);
      } else if (fx.kind === "pulse") {
        g.lineStyle(Math.max(1, 3 * s), hex(fx.c), 1 - k);
        g.strokeCircle(x, y, fx.r0 * k * s);
        g.lineStyle(Math.max(1, s), 0xfde047, 1 - k);
        for (let i = 0; i < 6; i += 1) {
          const a = i * 1.047 + k * 4;
          g.lineBetween(
            x + Math.cos(a) * fx.r0 * k * 0.6 * s,
            y + Math.sin(a) * fx.r0 * k * 0.6 * s,
            x + Math.cos(a + 0.3) * fx.r0 * k * s,
            y + Math.sin(a + 0.3) * fx.r0 * k * s,
          );
        }
      } else if (fx.kind === "nuke") {
        const r = fx.r0 * (0.45 + k * 2.1) * s;
        const cy = y - r * 0.35;
        g.fillStyle(0xf97316, 1 - k);
        g.fillCircle(x, cy, r);
        g.fillStyle(0xfde047, 1 - k);
        g.fillCircle(x, cy, r * 0.68);
        g.fillStyle(0xfff7ed, 1 - k);
        g.fillCircle(x, cy, r * 0.36);
        g.fillStyle(0x94a3b8, 1 - k);
        g.fillRect(x - r * 0.14, cy + r * 0.3 - k * 46 * s, r * 0.28, k * 70 * s);
      } else {
        g.lineStyle(Math.max(1, 2 * s), hex(fx.c), 1 - k);
        g.strokeCircle(x, y, fx.r0 * (0.5 + k * 1.6) * s);
      }
    }

    /* boss bar */
    const boss = state.foes.find((foe) => enemyOf(foe.kind).boss);
    if (boss && this.bossText) {
      const bw = 320 * s;
      const bx = this.px(ARENA_W / 2) - bw / 2;
      const by = this.py(44);
      g.fillStyle(0x0f172a, 0.75);
      g.fillRect(bx - 3 * s, by - 3 * s, bw + 6 * s, 22 * s);
      g.fillStyle(0xdc2626, 1);
      g.fillRect(bx, by, bw * clamp(boss.hp / Math.max(1, boss.maxHp), 0, 1), 10 * s);
      g.lineStyle(1, 0xffffff, 0.4);
      for (let i = 1; i < 4; i += 1) g.lineBetween(bx + (bw * i) / 4, by, bx + (bw * i) / 4, by + 10 * s);
      this.bossText
        .setText(`${(FOE_LABEL[boss.kind] ?? boss.kind).toUpperCase()}  ·  PHASE ${boss.ph + 1}`)
        .setPosition(this.px(ARENA_W / 2), this.py(60))
        .setFontSize(Math.max(8, 9 * s))
        .setAlpha(1);
    } else {
      this.bossText?.setAlpha(0);
    }

    /* low HP vignette + flash */
    const me = state.players[0];
    if (me && me.alive && me.hp / me.maxHp < 0.3) {
      const alpha = 0.25 + 0.15 * Math.sin(state.t * 6);
      g.fillStyle(0xdc2626, alpha);
      g.fillRect(this.px(0), this.py(0), ARENA_W * s, 14 * s);
      g.fillRect(this.px(0), this.py(ARENA_H) - 14 * s, ARENA_W * s, 14 * s);
      g.fillRect(this.px(0), this.py(0), 14 * s, ARENA_H * s);
      g.fillRect(this.px(ARENA_W) - 14 * s, this.py(0), 14 * s, ARENA_H * s);
    }
    if (state.flash > 0) {
      g.fillStyle(0xfff7ed, clamp(state.flash, 0, 0.85));
      g.fillRect(this.px(0), this.py(0), ARENA_W * s, ARENA_H * s);
    }

    /* screen shake */
    if (state.shake > 0.2) {
      this.cameras.main.setScroll(Math.sin(this.clockMs * 0.07) * state.shake * 0.4, Math.cos(this.clockMs * 0.09) * state.shake * 0.4);
    } else {
      this.cameras.main.setScroll(0, 0);
    }
  }

  private drawFoe(g: Phaser.GameObjects.Graphics, foe: FoeState, s: number): void {
    const d = enemyOf(foe.kind);
    const col = foe.hit > 0 ? 0x0f172a : hex(d.col);
    const x = this.px(foe.x);
    const y = this.py(foeCenterY(foe));
    const r = d.r * s * (foe.kind === "ace" ? 1.5 : foe.kind === "dread" ? 1.4 : 1);

    if (d.air) {
      const guided = foe.kind === "drone" || foe.kind === "seeker";
      const rot = guided ? Math.atan2(foe.vy, foe.vx) : 0;
      const flip = !guided;
      const cos = Math.cos(rot);
      const sin = Math.sin(rot);
      const pt = (lx: number, ly: number): [number, number] => {
        const fx = flip ? -lx : lx;
        return [x + fx * cos - ly * sin, y + fx * sin + ly * cos];
      };
      this.poly(g, [pt(r, 0), pt(r * 0.2, -r * 0.4), pt(-r * 0.7, -r * 0.25), pt(-r * 0.7, r * 0.25), pt(r * 0.2, r * 0.4)], col, 1);
      this.poly(g, [pt(-r * 0.1, -r * 0.25), pt(-r * 0.7, -r * 0.75), pt(-r * 0.35, -r * 0.75), pt(r * 0.15, -r * 0.25)], col, 1);
      this.poly(g, [pt(-r * 0.1, r * 0.25), pt(-r * 0.7, r * 0.75), pt(-r * 0.35, r * 0.75), pt(r * 0.15, r * 0.25)], col, 1);
      g.fillStyle(0xdbeafe, 1);
      g.fillCircle(...pt(r * 0.45, 0), Math.max(1, r * 0.18));
      if (foe.kind === "ace") {
        g.fillStyle(0xfde047, 1);
        g.fillCircle(x, y, r * 0.22);
      }
      if (foe.kind === "orbiter") {
        g.lineStyle(Math.max(1, 1.4 * s), 0x67e8f9, 0.8);
        g.strokeEllipse(x, y + s, r * 2.2, r * 0.6);
      }
      if (foe.kind === "lancer" && foe.charge > 0) {
        g.lineStyle(1, 0xf472b6, 0.6);
        const ang = foe.lockAng ?? 0;
        g.lineBetween(x - 14 * s, y, x - 14 * s + Math.cos(ang) * 900 * s, y + Math.sin(ang) * 900 * s);
      }
    } else {
      const baseY = this.py(GROUND);
      g.fillStyle(col, 1);
      g.fillRect(x - r, baseY - r * 0.5, r * 2, r * 0.5);
      g.fillRect(x - r * 0.16, baseY - r * 1.3, r * 0.32, r * 0.8);
      if (foe.kind === "warship") g.fillRect(x - r * 1.7, baseY - r * 0.55, r * 3.4, r * 0.55);
      if (foe.kind === "core" || foe.kind === "dread") {
        g.fillRect(x - r, baseY - r * 1.6, r * 2, r * 1.6);
        g.fillStyle(0xdc2626, 1);
        g.fillTriangle(x + r * 0.1, baseY - r * 2.3, x + r * 1.1, baseY - r * 1.95, x + r * 0.1, baseY - r * 1.6);
        g.fillStyle(col, 1);
      }
      if (foe.kind === "tesla") {
        g.lineStyle(Math.max(1, 1.6 * s), 0xa78bfa, 1);
        for (let i = 0; i < 3; i += 1) g.strokeEllipse(x, baseY - r * (1.4 + i * 0.25), r * (0.8 - i * 0.16), r * 0.25);
        g.fillStyle(0xfde047, 1);
        g.fillCircle(x, baseY - r * 2, Math.max(1, (2.4 + Math.sin(foe.t * 8) * 0.8) * s));
      }
      if (foe.kind === "mortar" || foe.kind === "tank" || foe.kind === "cram") {
        g.fillRect(x - r * 0.1, baseY - r * 1.9, r * 0.25, r * 0.7);
      }
      if (foe.kind === "sam") {
        g.fillStyle(0xdc2626, 1);
        g.fillCircle(x - r * 0.2, baseY - r * 1.6, Math.max(1, r * 0.18));
      }
      if (foe.kind === "tesla" && foe.charge > 0) {
        const k = 1 - foe.charge / 0.9;
        g.lineStyle(Math.max(1, 2 * s), 0xa78bfa, 0.7);
        g.strokeCircle(x, baseY - 24 * s, 150 * k * s);
      }
    }

    if (!d.boss && foe.hp < foe.maxHp) {
      const w = Math.max(16, r * 2);
      const by = d.air ? y - r - 10 * s : this.py(GROUND) - r * 1.9 - 6 * s;
      g.fillStyle(0x0f172a, 0.35);
      g.fillRect(x - w / 2, by, w, Math.max(2, 3 * s));
      g.fillStyle(col, 1);
      g.fillRect(x - w / 2, by, w * clamp(foe.hp / Math.max(1, foe.maxHp), 0, 1), Math.max(2, 3 * s));
    }
  }

  private drawTexts(): void {
    const state = this.session.state;
    const s = this.projection.s;

    /* banner */
    const banner = state.banner;
    if (banner && this.bannerText && this.bannerSub) {
      const k = clamp(banner.t / banner.life, 0, 1);
      const alpha = k < 0.15 ? k / 0.15 : k > 0.8 ? (1 - k) / 0.2 : 1;
      this.bannerText
        .setText(banner.txt)
        .setColor(banner.col)
        .setPosition(this.px(ARENA_W / 2), this.py(ARENA_H / 2 - 8))
        .setFontSize(Math.max(12, 30 * s))
        .setAlpha(alpha);
      this.bannerSub
        .setText(banner.sub)
        .setColor(banner.col)
        .setPosition(this.px(ARENA_W / 2), this.py(ARENA_H / 2 + 14))
        .setFontSize(Math.max(8, 12 * s))
        .setAlpha(alpha);
    } else {
      this.bannerText?.setAlpha(0);
      this.bannerSub?.setAlpha(0);
    }

    /* floating fx text */
    let index = 0;
    for (const fx of state.fx) {
      if (fx.kind !== "text" && fx.kind !== "dmg" && fx.kind !== "combo") continue;
      const node = this.fxTexts[index];
      if (!node) break;
      const k = clamp(fx.t / fx.life, 0, 1);
      const scale = fx.kind === "combo" ? 1 + (1 - k) * 0.4 : 1;
      node
        .setText(fx.txt)
        .setVisible(true)
        .setAlpha(1 - k)
        .setColor(fx.c)
        .setFontSize(Math.max(7, (fx.kind === "combo" ? 14 : fx.kind === "dmg" ? 9 : 11) * Math.max(0.8, s) * scale))
        .setPosition(this.px(fx.x), this.py(fx.y - 18 * k));
      index += 1;
    }
    for (; index < this.fxTexts.length; index += 1) this.fxTexts[index]?.setVisible(false);
  }

  /* --------------------------------- shapes -------------------------------- */

  private poly(
    g: Phaser.GameObjects.Graphics,
    points: ReadonlyArray<readonly [number, number]>,
    color: number,
    alpha = 1,
  ): void {
    const first = points[0];
    if (!first) return;
    g.fillStyle(color, alpha);
    g.beginPath();
    g.moveTo(first[0], first[1]);
    for (let i = 1; i < points.length; i += 1) {
      const point = points[i];
      if (point) g.lineTo(point[0], point[1]);
    }
    g.closePath();
    g.fillPath();
  }

  private strokePoly(g: Phaser.GameObjects.Graphics, points: ReadonlyArray<readonly [number, number]>): void {
    const first = points[0];
    if (!first) return;
    g.beginPath();
    g.moveTo(first[0], first[1]);
    for (let i = 1; i < points.length; i += 1) {
      const point = points[i];
      if (point) g.lineTo(point[0], point[1]);
    }
    g.closePath();
    g.strokePath();
  }

  /* ---------------------------------- HUD ---------------------------------- */

  private updateHud(): void {
    const state = this.session.state;
    const me = state.players[0];
    this.shell.setChip("level", levelLabel(this.session.levelIndex));
    this.shell.setChip("score", String(state.score));
    this.shell.setChip("hp", me ? (me.alive ? String(Math.round(me.hp)) : "DOWN") : "-");
    this.shell.setChip("best", String(this.session.best));
    this.shell.setChip("left", String(state.left));
    this.shell.setChip("ammo", state.cheats.ammo ? "INF" : String(me?.ammo ?? 0));
    this.shell.setChip("combo", `x${state.combo}`);
  }
}

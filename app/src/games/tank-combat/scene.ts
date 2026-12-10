/*
 * Phaser view for Tank Combat. Rules, ballistics and bot AI live in
 * logic.ts/session.ts; this file draws the battlefield, tanks, bunkers, the
 * aim guide, flying shells and explosions, and turns keyboard, pointer and
 * touch-pad input into session calls.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  BARREL_Y,
  GRAV,
  GROUND,
  P_DMG,
  P_HP,
  PICKABLE,
  TANKS,
  VIEW_H,
  VIEW_W,
  WORLD_W,
  type CheatKey,
  type EnemyState,
  type TankKey,
  clamp,
  makeProjs,
  minRange,
  rng,
  shotPos,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { MAX_LEVEL, TankCombatSession, type TankCombatResult } from "./session";

const HUD_INTERVAL_MS = 120;
const ROLLOUT_MS = 2450;

const COL = {
  skyTop: 0x0b0f14,
  skyBottom: 0x0b0f14,
  star: 0x223041,
  hillFar: 0x10161f,
  hillMid: 0x131b26,
  building: 0x182230,
  ground: 0x10161d,
  groundLine: 0x2a3648,
  base: 0x131b26,
  baseLine: 0x2a3648,
  shadow: 0x0d1319,
  track: 0x1f2a37,
  body: 0x151c26,
  white: 0xffffff,
  danger: 0xef4444,
  green: 0x4ade80,
  amber: 0xf59e0b,
  elite: 0xfde047,
} as const;

const TANK_COLORS: Record<TankKey, number> = {
  light: 0xfbbf24,
  medium: 0xa3e635,
  mortar: 0xf97316,
  mbt: 0xf87171,
  rocket: 0xc084fc,
  artillery: 0x38bdf8,
  bunker: 0x94a3b8,
};

type EffectKind = "muzzle" | "dirt" | "boom" | "kill";

interface Effect {
  x: number;
  y: number;
  kind: EffectKind;
  col: number;
  t: number;
  life: number;
}

interface Projection {
  s: number;
  ox: number;
  oy: number;
}

export class TankCombatScene extends Phaser.Scene {
  readonly session: TankCombatSession;

  private readonly shell: GameShell;

  private bgG: Phaser.GameObjects.Graphics | null = null;
  private worldG: Phaser.GameObjects.Graphics | null = null;
  private fxG: Phaser.GameObjects.Graphics | null = null;
  private bannerText: Phaser.GameObjects.Text | null = null;
  private bannerSub: Phaser.GameObjects.Text | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;

  private projection: Projection = { s: 1, ox: 0, oy: 0 };
  private cam = 0;
  private padVisible = false;
  private hudAccumulator = 0;
  private clockMs = 0;

  private readonly keys = new Set<string>();
  private dragging = false;

  private effects: Effect[] = [];
  private lastFxSeq = 0;
  private lastShotSeq = 0;
  private lastMsgSeq = 0;
  private toastUntil = 0;
  private flashMs = 0;

  private rolloutMs = 0;
  private flightMs = 0;
  private botTurnNo = -1;
  private botElapsed = 0;
  private botMoved = false;
  private botFired = false;

  private waveKey = "";
  private dispPlayerX = 200;
  private dispPlayerAim = 0.6;
  private dispEnemies: number[] = [];
  private dispEnemyAims: number[] = [];

  constructor(shell: GameShell) {
    super("tank-combat");
    this.shell = shell;
    this.session = new TankCombatSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.showResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(COL.skyTop);
    this.bgG = this.add.graphics();
    this.worldG = this.add.graphics();
    this.fxG = this.add.graphics();

    const textStyle = {
      fontFamily: "system-ui, sans-serif",
      fontStyle: "bold",
      color: "#e5e7eb",
    } as const;
    this.bannerText = this.add
      .text(0, 0, "", { ...textStyle, fontSize: "34px" })
      .setOrigin(0.5)
      .setAlpha(0);
    this.bannerSub = this.add
      .text(0, 0, "", { ...textStyle, fontSize: "12px", color: "#8b98a9" })
      .setOrigin(0.5)
      .setAlpha(0);
    this.toastText = this.add
      .text(0, 0, "", { ...textStyle, fontSize: "12px", color: "#e5e7eb" })
      .setOrigin(0.5, 0)
      .setAlpha(0);

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);
    this.layout();
    this.bindInput();
    this.lastFxSeq = this.session.state.fx?.id ?? 0;
    this.lastShotSeq = this.session.state.shot?.id ?? 0;
    this.lastMsgSeq = this.session.state.msg?.id ?? 0;
    this.syncDisplay(true);
    this.updateHud();
    this.openPickDialog();

    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.off("pointerdown", this.handlePointerDown, this);
      this.input.off("pointermove", this.handlePointerMove, this);
      this.input.off("pointerup", this.handlePointerUp, this);
      this.input.off("pointerupoutside", this.handlePointerUp, this);
      this.input.keyboard?.off("keydown", this.handleKeyDown, this);
      this.input.keyboard?.off("keyup", this.handleKeyUp, this);
    });
  }

  update(_time: number, delta: number): void {
    this.clockMs += delta;
    const dt = Math.min(0.05, delta / 1000);
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    this.pollPad();
    if (!frozen) {
      this.stepTimers(delta);
      this.stepPlayer(dt);
    }
    this.syncDisplay(false);
    this.stepDisplay(dt);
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
    if (paused) {
      this.keys.clear();
      this.updateHud();
      this.scene.pause();
    } else {
      this.scene.resume();
      this.updateHud();
    }
  }

  restartLevel(): void {
    this.closeDialogs();
    this.session.restart();
    this.resetView();
    if (this.session.state.phase === "pick") this.openPickDialog();
  }

  help(): void {
    this.shell.hideDialog("cheats");
    this.shell.showDialog("help", {
      title: "How to play \u2014 Tank Combat",
      wide: true,
      body: this.helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  cheats(): void {
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    if (this.shell.isDialogOpen("help")) return;
    this.showCheatsDialog();
  }

  private toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    this.help();
  }

  levelIndex(): number {
    return this.session.levelIndex;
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
  }

  private myTurn(): boolean {
    const state = this.session.state;
    return (
      state.phase === "battle" &&
      state.turn === 0 &&
      !this.shell.isPaused() &&
      !this.shell.isDialogOpen()
    );
  }

  private toWorld(px: number, py: number): { x: number; y: number } {
    const { s, ox, oy } = this.projection;
    return { x: (px - ox) / s + this.cam, y: (py - oy) / s };
  }

  private aimFromPointer(pointer: Phaser.Input.Pointer): void {
    const state = this.session.state;
    const player = state.player;
    if (!this.myTurn() || !player) return;
    const world = this.toWorld(pointer.x, pointer.y);
    const a = Math.atan2(BARREL_Y - world.y, world.x - player.x);
    if (a > 0.03) this.session.pose(player.x, a);
  }

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (!this.myTurn()) return;
    this.aimFromPointer(pointer);
    if (pointer.wasTouch) {
      this.dragging = true;
    } else {
      this.tryFire();
    }
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    if (this.dragging || !pointer.wasTouch) this.aimFromPointer(pointer);
  }

  private handlePointerUp(): void {
    this.dragging = false;
  }

  private handleKeyDown(event: KeyboardEvent): void {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) {
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const code = event.code;
    this.keys.add(code);
    if (event.repeat) return;
    switch (code) {
      case "KeyH":
        event.preventDefault();
        this.toggleHelp();
        break;
      case "KeyC":
        event.preventDefault();
        this.cheats();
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
        event.preventDefault();
        this.tryFire();
        break;
      case "KeyE":
        event.preventDefault();
        this.tryEnd();
        break;
      default:
        break;
    }
  }

  private handleKeyUp(event: KeyboardEvent): void {
    this.keys.delete(event.code);
  }

  private pollPad(): void {
    if (this.shell.consumePress(0, "fire")) this.tryFire();
    if (this.shell.consumePress(0, "end")) this.tryEnd();
  }

  private tryFire(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (this.session.state.phase !== "battle" || this.session.state.turn !== 0) return;
    this.session.fire();
  }

  private tryEnd(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.session.endTurn();
  }

  private togglePad(): void {
    this.padVisible = !this.padVisible;
    this.shell.setPadsVisible(this.padVisible);
    this.layout();
  }

  /* -------------------------------- timing -------------------------------- */

  private stepPlayer(dt: number): void {
    const state = this.session.state;
    const player = state.player;
    if (state.phase !== "battle" || state.turn !== 0 || !player) return;
    const spec = TANKS[player.veh];
    const left = this.keys.has("KeyA") || this.keys.has("ArrowLeft") || this.shell.isControlDown(0, "left");
    const right = this.keys.has("KeyD") || this.keys.has("ArrowRight") || this.shell.isControlDown(0, "right");
    const up = this.keys.has("KeyW") || this.keys.has("ArrowUp") || this.shell.isControlDown(0, "up");
    const down = this.keys.has("KeyS") || this.keys.has("ArrowDown") || this.shell.isControlDown(0, "down");
    const mv = (right ? 1 : 0) - (left ? 1 : 0);
    let x = player.x;
    let aim = player.aim;
    if (mv !== 0) x += mv * spec.fuel * 1.35 * dt;
    if (up) aim += 1.25 * dt;
    if (down) aim -= 1.25 * dt;
    if (mv !== 0 || up || down) this.session.pose(x, aim);
  }

  private stepTimers(delta: number): void {
    const state = this.session.state;
    if (state.phase === "rollout") {
      this.rolloutMs += delta;
      if (this.rolloutMs >= ROLLOUT_MS) {
        this.rolloutMs = 0;
        this.session.beginBattle();
      }
      return;
    }
    this.rolloutMs = 0;
    if (state.phase === "flight") {
      this.flightMs += delta;
      const shot = state.shot;
      const wait = shot ? shot.dur * 1000 * (shot.slow ? 2.2 : 1) + 150 : 160;
      if (this.flightMs >= wait) {
        this.flightMs = 0;
        this.session.resolve();
      }
      return;
    }
    this.flightMs = 0;
    if (state.phase === "battle" && state.turn === 1) {
      if (this.botTurnNo !== state.turnNo) {
        this.botTurnNo = state.turnNo;
        this.botElapsed = 0;
        this.botMoved = false;
        this.botFired = false;
      }
      this.botElapsed += delta;
      if (!this.botMoved && this.botElapsed >= 700) {
        this.botMoved = true;
        this.session.botManeuver();
      }
      if (!this.botFired && this.botElapsed >= 1500) {
        this.botFired = true;
        this.session.botFire();
      }
    }
  }

  private stepDisplay(dt: number): void {
    const state = this.session.state;
    const k = 1 - Math.exp(-dt * 6);
    const ka = 1 - Math.exp(-dt * 8);
    this.dispPlayerX += ((state.player?.x ?? 200) - this.dispPlayerX) * k;
    this.dispPlayerAim += ((state.player?.aim ?? 0.6) - this.dispPlayerAim) * ka;
    state.enemies.forEach((e, i) => {
      const dx = this.dispEnemies[i];
      this.dispEnemies[i] = dx === undefined ? e.x : dx + (e.x - dx) * k;
      const da = this.dispEnemyAims[i];
      this.dispEnemyAims[i] = da === undefined ? e.aim : da + (e.aim - da) * ka;
    });
    this.stepCamera(dt);
  }

  private stepCamera(dt: number): void {
    const state = this.session.state;
    let target = this.cam;
    if (state.phase === "rollout") {
      target = this.dispPlayerX - 240;
    } else if (state.phase === "flight" && state.shot) {
      const shot = state.shot;
      const p = shot.projs[0];
      if (p) {
        const elapsed = this.flightMs / 1000 / (shot.slow ? 2.2 : 1);
        target = shotPos(p, Math.min(elapsed, shot.dur)).x - 320;
      }
    } else if (state.phase === "battle") {
      target = state.turn === 0 ? this.dispPlayerX - 260 : (this.dispEnemies[state.activeEnemy] ?? 1200) - 380;
    }
    this.cam += (clamp(target, 0, WORLD_W - VIEW_W) - this.cam) * (1 - Math.exp(-dt * 3.2));
  }

  private syncDisplay(force: boolean): void {
    const state = this.session.state;
    const key = `${state.wave}:${state.turnNo}`;
    const changed = key !== this.waveKey;
    if (changed) this.waveKey = key;
    if (changed && state.phase === "rollout") {
      this.dispPlayerX = 82;
      this.dispPlayerAim = state.player?.aim ?? 0.6;
      this.dispEnemies = state.enemies.map(() => 1318);
      this.dispEnemyAims = state.enemies.map((e) => e.aim);
      return;
    }
    if (force) {
      this.dispPlayerX = state.player?.x ?? 200;
      this.dispPlayerAim = state.player?.aim ?? 0.6;
      this.dispEnemies = state.enemies.map((e) => e.x);
      this.dispEnemyAims = state.enemies.map((e) => e.aim);
      return;
    }
    if (this.dispEnemies.length !== state.enemies.length) {
      this.dispEnemies = state.enemies.map((e, i) => this.dispEnemies[i] ?? e.x);
      this.dispEnemyAims = state.enemies.map((e, i) => this.dispEnemyAims[i] ?? e.aim);
    }
  }

  private stepEffects(dt: number): void {
    this.spawnFx();
    this.spawnMuzzle();
    for (const effect of this.effects) effect.t += dt;
    this.effects = this.effects.filter((effect) => effect.t < effect.life);
    if (this.effects.length > 160) this.effects.splice(0, this.effects.length - 160);
    this.flashMs = Math.max(0, this.flashMs - dt * 1000);
  }

  private spawnFx(): void {
    const fx = this.session.state.fx;
    if (!fx || fx.id === this.lastFxSeq) return;
    this.lastFxSeq = fx.id;
    if (fx.hitSide === 0) this.flashMs = 350;
    for (const im of fx.impacts) {
      this.effects.push({
        x: im.x,
        y: im.y,
        kind: im.kind,
        col: Number.parseInt(im.col.slice(1), 16),
        t: 0,
        life: im.kind === "kill" ? 0.8 : 0.5,
      });
    }
  }

  private spawnMuzzle(): void {
    const shot = this.session.state.shot;
    if (!shot || shot.id === this.lastShotSeq) return;
    this.lastShotSeq = shot.id;
    const p = shot.projs[0];
    if (p) {
      this.effects.push({
        x: p.x,
        y: p.y,
        kind: "muzzle",
        col: shot.side === 0 ? 0xfde047 : 0xfb923c,
        t: 0,
        life: 0.3,
      });
    }
  }

  private resetView(): void {
    this.effects = [];
    this.lastFxSeq = this.session.state.fx?.id ?? 0;
    this.lastShotSeq = this.session.state.shot?.id ?? 0;
    this.lastMsgSeq = this.session.state.msg?.id ?? 0;
    this.toastUntil = 0;
    this.rolloutMs = 0;
    this.flightMs = 0;
    this.botTurnNo = -1;
    this.waveKey = "";
    this.syncDisplay(true);
    this.updateHud();
  }

  /* -------------------------------- dialogs ------------------------------- */

  private openPickDialog(): void {
    const grid = h("div", { class: "shell-cheats" });
    for (const key of PICKABLE) {
      const spec = TANKS[key];
      const button = h(
        "button",
        { class: "shell-button", type: "button" },
        `${spec.label} \u00b7 HP ${Math.round(spec.hp * P_HP)} \u00b7 DMG ${Math.round(spec.dmg * P_DMG)}${
          spec.salvo > 1 ? "\u00d72" : ""
        } \u00b7 range ${Math.round(minRange(key))}-${spec.rng}`,
      );
      button.addEventListener("click", () => this.startRun(key));
      grid.append(button);
    }
    this.shell.showDialog("start", {
      title: "Pick your tank",
      wide: true,
      body: h(
        "div",
        {},
        h("p", {
          text: `Campaign level ${this.session.unlocked}${
            this.session.unlocked > CAMPAIGN_LEVELS ? " (endless)" : ""
          }. Choose a class to roll out.`,
        }),
        h("p", {
          text: "Drive within the fuel budget, aim the barrel, fire one shell per turn. Cheats and level select live in the Cheats dialog.",
        }),
        grid,
      ),
      actions: [{ label: "Random tank", onClick: () => this.randomPick() }],
    });
  }

  private randomPick(): void {
    const key = PICKABLE[Math.floor(this.session.random() * PICKABLE.length)] ?? "medium";
    this.startRun(key);
  }

  private startRun(veh: TankKey): void {
    this.shell.hideDialog("start");
    this.shell.hideDialog("result");
    this.session.begin(veh);
    this.resetView();
  }

  private showCheatsDialog(): void {
    const cheats = this.session.state.cheats;
    const button = (label: string, run: () => void): HTMLElement => {
      const node = h("button", { class: "shell-button", type: "button" }, label);
      node.addEventListener("click", run);
      return node;
    };
    const toggle = (key: CheatKey, label: string): HTMLElement =>
      button(`${label}: ${cheats[key] ? "ON" : "OFF"}`, () => {
        this.session.toggleCheat(key);
        this.showCheatsDialog();
      });

    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text: "Local only. Cheated runs do not unlock levels or save best scores.",
        }),
        h(
          "div",
          { class: "shell-cheats" },
          toggle("god", "God mode"),
          toggle("onehit", "One-hit kill"),
          toggle("aim", "Full aim guide"),
          toggle("slow", "Slow shell"),
          button("Repair hull", () => {
            this.session.cheatHeal();
            this.showCheatsDialog();
          }),
          button("+500 score", () => {
            this.session.cheatScore();
            this.showCheatsDialog();
          }),
          button("Skip level", () => {
            this.shell.hideDialog("cheats");
            this.session.cheatSkip();
          }),
        ),
        h(
          "div",
          { class: "shell-cheats" },
          button("Previous level", () => {
            this.shell.hideDialog("cheats");
            this.loadLevel(this.session.levelIndex - 1);
          }),
          button("Next level", () => {
            this.shell.hideDialog("cheats");
            this.loadLevel(this.session.levelIndex + 1);
          }),
          button("Pick level...", () => {
            this.shell.hideDialog("cheats");
            this.showLevelsDialog();
          }),
        ),
      ),
    });
  }

  private showLevelsDialog(): void {
    const input = h("input", {
      type: "number",
      min: 1,
      max: MAX_LEVEL,
      value: String(this.session.levelIndex),
      "aria-label": "Level number",
    });
    const load = (index: number): void => {
      if (!Number.isFinite(index) || index < 1) return;
      this.loadLevel(Math.floor(index));
    };
    this.shell.showDialog("levels", {
      title: "Campaign levels",
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text: `${CAMPAIGN_LEVELS} handcrafted levels, then the deterministic endless generator from 101+. Unlocked: ${this.session.unlocked}. Best score: ${this.session.bestScore}. Clears: ${this.session.clears}.`,
        }),
        h(
          "div",
          { class: "shell-cheats" },
          h("button", { class: "shell-button", type: "button", onclick: () => load(this.session.levelIndex - 1) }, "Previous"),
          h("button", { class: "shell-button", type: "button", onclick: () => load(this.session.levelIndex + 1) }, "Next"),
          input,
          h("button", { class: "shell-button", type: "button", onclick: () => load(Number(input.value)) }, "Load level"),
        ),
      ),
      actions: [{ label: "Close" }],
    });
  }

  private loadLevel(index: number): void {
    this.shell.hideDialog("levels");
    this.shell.hideDialog("start");
    this.shell.hideDialog("result");
    if (index < 1 || !this.session.load(index)) return;
    this.resetView();
  }

  private nextLevel(): void {
    this.shell.hideDialog("result");
    this.session.next();
    this.resetView();
  }

  private retryLevel(): void {
    this.shell.hideDialog("result");
    this.session.retry();
    this.resetView();
  }

  private newRun(): void {
    this.shell.hideDialog("result");
    this.session.newRun();
    this.resetView();
    this.openPickDialog();
  }

  private closeDialogs(): void {
    for (const name of ["start", "help", "cheats", "levels", "result"]) this.shell.hideDialog(name);
  }

  private helpBody(): HTMLElement {
    const section = (title: string, items: string[]): HTMLElement =>
      h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

    return h(
      "div",
      {},
      section("Turn rules", [
        "A coin toss decides who moves first in every level.",
        "Each turn you may drive (limited by the tank's fuel), aim freely, then one shot ends the turn.",
        "The Skip button passes the turn without firing so you can reposition.",
      ]),
      section("Controls - desktop", [
        "A/D or arrows drive, W/S or up/down adjust the barrel, the mouse aims.",
        "Space or click fires, E ends the turn, H help, C cheats, P pause, R restart, B toggles the pad.",
      ]),
      section("Controls - touch", [
        "Hold the left/right pad buttons to drive, up/down to adjust the barrel, drag the arena to aim, then tap FIRE.",
        "END passes the turn without firing.",
      ]),
      section("Tips", [
        "The dotted line previews your shell: gravity pulls it down.",
        "Every tank has a minimum and maximum effective range - mortars close in, artillery keeps its distance.",
        "Armor reduces incoming damage; elite enemies (star) hit harder and score double.",
        "Campaign: 100 handcrafted levels with curated enemy mixes, scenery and modifiers; 101+ is the endless generator, validated so every enemy is reachable.",
        "Cheats only work against the bot, and cheated scores are not saved.",
      ]),
    );
  }

  private showResult(result: TankCombatResult): void {
    this.updateHud();
    const title = result.cleared ? "Level clear!" : "Tank destroyed";
    const lines: string[] = [
      `Level ${result.level}${result.endless ? " (endless)" : `/${CAMPAIGN_LEVELS}`} \u00b7 ${result.name}`,
      `Score ${result.score} \u00b7 best ${result.best}`,
    ];
    if (result.cleared) {
      lines.push(
        `Bonus +${result.bonus}. Tank fully repaired. Estimated shots: ${result.need} (margin \u00d7${result.margin}).`,
      );
      if (result.campaignComplete) lines.push("Campaign complete! Endless 101+ is next.");
      else lines.push(`Next: level ${result.level + 1}.`);
      if (result.newBest) lines.push("New best score!");
    } else {
      lines.push("Your tank was destroyed. Retry the level or start a new run.");
    }
    if (result.cheated) lines.push("Cheats were on: this run did not unlock anything or save a record.");

    const actions: DialogAction[] = [];
    if (result.cleared) {
      actions.push({
        label: result.level >= CAMPAIGN_LEVELS ? "Start endless" : "Next level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
      actions.push({ label: "Replay level", onClick: () => this.retryLevel() });
    } else {
      actions.push({ label: "Retry level", variant: "primary", onClick: () => this.retryLevel() });
    }
    actions.push({ label: "New run", onClick: () => this.newRun() });

    this.shell.showDialog("result", {
      title,
      wide: true,
      body: h("div", {}, ...lines.map((line) => h("p", { text: line }))),
      actions,
    });
  }

  /* -------------------------------- layout -------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const margin = 8;
    const padReserve = this.padVisible ? Math.min(190, height * 0.3) : 0;
    const availableW = Math.max(120, width - margin * 2);
    const availableH = Math.max(140, height - margin * 2 - padReserve);
    const s = clamp(Math.min(availableW / VIEW_W, availableH / VIEW_H), 0.1, 4);
    this.projection = {
      s,
      ox: width / 2 - (VIEW_W * s) / 2,
      oy: margin + (availableH - VIEW_H * s) / 2,
    };
  }

  private px(x: number): number {
    return this.projection.ox + (x - this.cam) * this.projection.s;
  }

  private py(y: number): number {
    return this.projection.oy + y * this.projection.s;
  }

  /* ------------------------------- rendering ------------------------------ */

  private render(): void {
    this.drawBackground();
    this.drawWorld();
    this.drawEffects();
    this.drawTexts();
  }

  private drawBackground(): void {
    const g = this.bgG;
    if (!g) return;
    g.clear();
    const { width, height } = this.scale;
    const s = this.projection.s;
    const ox = this.projection.ox;
    const oy = this.projection.oy;
    g.fillGradientStyle(COL.skyTop, COL.skyTop, COL.skyBottom, COL.skyBottom, 1);
    g.fillRect(0, 0, width, height);

    const r = rng(this.session.state.scenery >>> 0);
    const farX = -this.cam * 0.35;
    const midX = -this.cam * 0.65;

    /* far: stars, moon, distant ridge */
    for (let i = 0; i < 26; i += 1) {
      const cx = r() * 950;
      const cy = 10 + r() * 150;
      const radius = 0.7 + r() * 1.1;
      g.fillStyle(COL.star, 0.9);
      g.fillCircle(ox + (cx + farX) * s, oy + cy * s, Math.max(0.5, radius * s));
    }
    g.lineStyle(Math.max(1, 2 * s), COL.star, 1);
    g.strokeCircle(ox + (780 + farX) * s, oy + 64 * s, Math.max(2, 22 * s));
    g.fillStyle(COL.hillFar, 1);
    g.beginPath();
    g.moveTo(ox + farX * s, oy + 310 * s);
    for (let x = 0; x <= 960; x += 80) g.lineTo(ox + (x + farX) * s, oy + (175 + r() * 70) * s);
    g.lineTo(ox + (960 + farX) * s, oy + 310 * s);
    g.closePath();
    g.fillPath();

    /* mid: closer ridge and ruins */
    g.fillStyle(COL.hillMid, 1);
    g.beginPath();
    g.moveTo(ox + midX * s, oy + 320 * s);
    for (let x = 0; x <= 1140; x += 90) g.lineTo(ox + (x + midX) * s, oy + (252 + r() * 46) * s);
    g.lineTo(ox + (1140 + midX) * s, oy + 320 * s);
    g.closePath();
    g.fillPath();
    for (let i = 0; i < 14; i += 1) {
      const x = 30 + r() * 1100;
      const bh = 22 + r() * 42;
      const style = r();
      g.fillStyle(COL.building, 1);
      if (style < 0.5) {
        g.fillRect(ox + (x + midX) * s, oy + (300 - bh) * s, Math.max(1, 7 * s), bh * s);
      } else {
        g.beginPath();
        g.moveTo(ox + (x + midX) * s, oy + 300 * s);
        g.lineTo(ox + (x + 7 + midX) * s, oy + (300 - bh) * s);
        g.lineTo(ox + (x + 14 + midX) * s, oy + 300 * s);
        g.closePath();
        g.fillPath();
      }
    }

    /* ground and bases (world space) */
    const groundY = oy + GROUND * s;
    g.fillStyle(COL.ground, 1);
    g.fillRect(0, groundY, width, Math.max(0, height - groundY));
    g.lineStyle(Math.max(1, 2 * s), COL.groundLine, 1);
    g.lineBetween(0, groundY, width, groundY);
    g.lineStyle(Math.max(1, 1.5 * s), COL.groundLine, 0.8);
    for (let x = 100; x < WORLD_W; x += 100) {
      const sx = this.px(x);
      if (sx < -10 || sx > width + 10) continue;
      g.lineBetween(sx, groundY + 2 * s, sx, groundY + 7 * s);
    }

    const base = (bx: number, doorX: number): void => {
      const x = this.px(bx);
      if (x < -140 || x > width + 40) return;
      g.fillStyle(COL.base, 1);
      g.fillRect(x, this.py(GROUND - 70), 104 * s, 70 * s);
      g.lineStyle(Math.max(1, 2 * s), COL.baseLine, 1);
      g.strokeRect(x, this.py(GROUND - 70), 104 * s, 70 * s);
      g.beginPath();
      g.moveTo(x - 4 * s, this.py(GROUND - 70));
      g.lineTo(x + 52 * s, this.py(GROUND - 88));
      g.lineTo(x + 108 * s, this.py(GROUND - 70));
      g.strokePath();
      g.fillStyle(0x0b0f14, 1);
      g.fillRect(this.px(doorX), this.py(GROUND - 58), 36 * s, 58 * s);
    };
    base(30, 96);
    base(1266, 1268);

    /* scattered rocks between the bases */
    g.fillStyle(0x151c26, 1);
    for (let i = 0; i < 6; i += 1) {
      const x = 620 + r() * 190;
      const w = 10 + r() * 12;
      const sx = this.px(x);
      if (sx < -40 || sx > width + 40) continue;
      g.fillRect(sx, this.py(GROUND - w), w * s, w * s);
      g.lineStyle(Math.max(1, 1.5 * s), COL.star, 1);
      g.strokeRect(sx, this.py(GROUND - w), w * s, w * s);
    }

    g.lineStyle(Math.max(1, 1.5 * s), COL.groundLine, 0.9);
    g.strokeRect(ox, oy, VIEW_W * s, VIEW_H * s);
  }

  private drawWorld(): void {
    const g = this.worldG;
    if (!g) return;
    g.clear();
    this.drawAimGuide(g);
    this.drawEnemies(g);
    this.drawPlayer(g);
    this.drawShot(g);
  }

  private drawEnemies(g: Phaser.GameObjects.Graphics): void {
    const state = this.session.state;
    const botActive = state.turn === 1 && (state.phase === "battle" || state.phase === "flight");
    state.enemies.forEach((enemy: EnemyState, i: number) => {
      if (enemy.hp <= 0) return;
      const x = this.dispEnemies[i] ?? enemy.x;
      const aim = this.dispEnemyAims[i] ?? enemy.aim;
      const active = botActive && i === state.activeEnemy;
      if (enemy.type === "bunker") this.drawBunker(g, x, aim, enemy.hp / enemy.maxHp, active);
      else this.drawTank(g, x, aim, -1, enemy.type, enemy.hp / enemy.maxHp, { elite: enemy.elite, active });
    });
  }

  private drawPlayer(g: Phaser.GameObjects.Graphics): void {
    const player = this.session.state.player;
    if (!player) return;
    const active = this.session.state.phase === "battle" && this.session.state.turn === 0;
    this.drawTank(g, this.dispPlayerX, this.dispPlayerAim, 1, player.veh, player.hp / Math.max(1, player.maxHp), {
      mine: true,
      active,
    });
  }

  private drawTank(
    g: Phaser.GameObjects.Graphics,
    x: number,
    aim: number,
    face: number,
    veh: TankKey,
    hpFrac: number,
    opts: { elite?: boolean; active?: boolean; mine?: boolean },
  ): void {
    const s = this.projection.s;
    const color = TANK_COLORS[veh];
    const w = veh === "light" ? 46 : veh === "mbt" ? 62 : veh === "mortar" ? 50 : veh === "rocket" ? 56 : 54;
    const sx = this.px(x);

    /* tracks */
    g.fillStyle(COL.shadow, 1);
    g.fillRoundedRect(sx - 30 * s, this.py(GROUND - 12), 60 * s, 12 * s, 5 * s);
    g.fillStyle(COL.track, 1);
    for (let i = -2; i <= 2; i += 1) g.fillCircle(sx + i * 11 * s, this.py(GROUND - 6), Math.max(1, 4 * s));
    g.lineStyle(Math.max(1, 2 * s), COL.groundLine, 1);
    g.lineBetween(sx - 28 * s, this.py(GROUND - 11), sx + 28 * s, this.py(GROUND - 11));

    /* hull */
    g.fillStyle(COL.body, 1);
    g.lineStyle(Math.max(1, 2 * s), color, 1);
    g.beginPath();
    g.moveTo(sx - (w / 2) * s, this.py(GROUND - 12));
    g.lineTo(sx - (w / 2 - 6) * s, this.py(GROUND - 24));
    g.lineTo(sx + (w / 2 - 6) * s, this.py(GROUND - 24));
    g.lineTo(sx + (w / 2) * s, this.py(GROUND - 12));
    g.closePath();
    g.fillPath();
    g.strokePath();

    const px = sx;
    const py = this.py(BARREL_Y);
    const dx = face * Math.cos(aim);
    const dy = -Math.sin(aim);

    if (veh === "rocket") {
      g.fillStyle(COL.body, 1);
      g.lineStyle(Math.max(1, 2 * s), color, 1);
      g.fillRoundedRect(sx - 12 * s, this.py(GROUND - 44), 24 * s, 12 * s, 3 * s);
      g.strokeRoundedRect(sx - 12 * s, this.py(GROUND - 44), 24 * s, 12 * s, 3 * s);
      for (const k of [-4, 0, 4]) {
        const ox = Math.sin(aim) * k;
        const oy = face * Math.cos(aim) * k;
        g.lineStyle(Math.max(1, 3 * s), color, 1);
        g.lineBetween(
          px + (ox - dx * 4) * s,
          py + (oy - dy * 4) * s,
          px + (ox + dx * 26) * s,
          py + (oy + dy * 26) * s,
        );
      }
    } else if (veh === "mortar") {
      g.fillStyle(COL.body, 1);
      g.lineStyle(Math.max(1, 2 * s), color, 1);
      g.fillRoundedRect(sx - 10 * s, this.py(GROUND - 30), 20 * s, 8 * s, 2 * s);
      g.strokeRoundedRect(sx - 10 * s, this.py(GROUND - 30), 20 * s, 8 * s, 2 * s);
      g.fillStyle(COL.body, 1);
      g.fillCircle(px, this.py(GROUND - 30), Math.max(2, 5 * s));
      g.lineStyle(Math.max(2, 8 * s), color, 1);
      g.lineBetween(px, this.py(GROUND - 30), px + dx * 16 * s, this.py(GROUND - 30) + dy * 16 * s);
    } else {
      const tw = veh === "mbt" ? 32 : 26;
      const th = veh === "mbt" ? 16 : 14;
      g.fillStyle(COL.body, 1);
      g.lineStyle(Math.max(1, 2 * s), color, 1);
      g.fillRoundedRect(sx - (tw / 2 - face * 2) * s, this.py(GROUND - 34 - th + 2), tw * s, th * s, 3 * s);
      g.strokeRoundedRect(sx - (tw / 2 - face * 2) * s, this.py(GROUND - 34 - th + 2), tw * s, th * s, 3 * s);
      const len = veh === "artillery" ? 34 : 26;
      g.lineStyle(Math.max(2, (veh === "mbt" ? 6 : 5) * s), color, 1);
      g.lineBetween(px, py, px + dx * len * s, py + dy * len * s);
      if (veh === "artillery") {
        g.lineStyle(Math.max(2, 8 * s), color, 1);
        g.lineBetween(px + dx * (len - 5) * s, py + dy * (len - 5) * s, px + dx * len * s, py + dy * len * s);
        g.lineStyle(Math.max(1, 3 * s), color, 1);
        g.lineBetween(sx - face * 26 * s, this.py(GROUND - 12), sx - face * 33 * s, this.py(GROUND - 2));
      }
    }

    /* health bar */
    g.fillStyle(0x1f2a37, 1);
    g.fillRoundedRect(sx - 26 * s, this.py(GROUND - 56), 52 * s, Math.max(2, 4 * s), 2 * s);
    g.fillStyle(opts.mine ? COL.green : color, 1);
    g.fillRoundedRect(sx - 26 * s, this.py(GROUND - 56), Math.max(0, 52 * hpFrac) * s, Math.max(2, 4 * s), 2 * s);

    if (opts.elite) {
      const ex = sx + 30 * s;
      const ey = this.py(GROUND - 50);
      g.fillStyle(COL.elite, 1);
      g.beginPath();
      g.moveTo(ex, ey - 4 * s);
      g.lineTo(ex + 4 * s, ey);
      g.lineTo(ex, ey + 4 * s);
      g.lineTo(ex - 4 * s, ey);
      g.closePath();
      g.fillPath();
    }
    if (opts.mine) {
      g.fillStyle(COL.green, 0.9);
      g.beginPath();
      g.moveTo(sx - 5 * s, this.py(GROUND - 64));
      g.lineTo(sx + 5 * s, this.py(GROUND - 64));
      g.lineTo(sx, this.py(GROUND - 58));
      g.closePath();
      g.fillPath();
    }
    if (opts.active) {
      const by = this.py(GROUND - 78) + Math.sin(this.clockMs / 220) * 3 * s;
      g.fillStyle(COL.amber, 1);
      g.beginPath();
      g.moveTo(sx - 6 * s, by);
      g.lineTo(sx + 6 * s, by);
      g.lineTo(sx, by + 8 * s);
      g.closePath();
      g.fillPath();
    }
  }

  private drawBunker(
    g: Phaser.GameObjects.Graphics,
    x: number,
    aim: number,
    hpFrac: number,
    active: boolean,
  ): void {
    const s = this.projection.s;
    const sx = this.px(x);
    g.fillStyle(0x1a212b, 1);
    g.fillRect(sx - 52 * s, this.py(GROUND - 58), 104 * s, 58 * s);
    g.lineStyle(Math.max(1, 2.5 * s), 0x3a4656, 1);
    g.strokeRect(sx - 52 * s, this.py(GROUND - 58), 104 * s, 58 * s);
    g.fillStyle(0x10161d, 1);
    g.fillRect(sx - 34 * s, this.py(GROUND - 40), 68 * s, 26 * s);
    g.lineStyle(Math.max(1, 2 * s), COL.groundLine, 1);
    g.strokeRect(sx - 34 * s, this.py(GROUND - 40), 68 * s, 26 * s);
    g.fillStyle(0x0b0f14, 1);
    g.fillRect(sx - 10 * s, this.py(GROUND - 30), 20 * s, 16 * s);

    const dx = -Math.cos(aim);
    const dy = -Math.sin(aim);
    g.lineStyle(Math.max(2, 6 * s), 0x94a3b8, 1);
    g.lineBetween(sx - 40 * s, this.py(GROUND - 40), sx - 40 * s + dx * 30 * s, this.py(GROUND - 40) + dy * 30 * s);
    g.lineStyle(Math.max(1, 2.5 * s), 0x3a4656, 1);
    g.lineBetween(sx, this.py(GROUND - 58), sx, this.py(GROUND - 78));
    g.fillStyle(COL.danger, 1);
    g.beginPath();
    g.moveTo(sx, this.py(GROUND - 78));
    g.lineTo(sx + 22 * s, this.py(GROUND - 72));
    g.lineTo(sx, this.py(GROUND - 66));
    g.closePath();
    g.fillPath();

    g.fillStyle(0x1f2a37, 1);
    g.fillRoundedRect(sx - 52 * s, this.py(GROUND - 68), 104 * s, Math.max(2, 5 * s), 2 * s);
    g.fillStyle(0x94a3b8, 1);
    g.fillRoundedRect(sx - 52 * s, this.py(GROUND - 68), Math.max(0, 104 * hpFrac) * s, Math.max(2, 5 * s), 2 * s);

    if (active) {
      const by = this.py(GROUND - 92) + Math.sin(this.clockMs / 220) * 3 * s;
      g.fillStyle(COL.amber, 1);
      g.beginPath();
      g.moveTo(sx - 6 * s, by);
      g.lineTo(sx + 6 * s, by);
      g.lineTo(sx, by + 8 * s);
      g.closePath();
      g.fillPath();
    }
  }

  private drawAimGuide(g: Phaser.GameObjects.Graphics): void {
    const state = this.session.state;
    const player = state.player;
    if (state.phase !== "battle" || state.turn !== 0 || !player) return;
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    const s = this.projection.s;
    const p = makeProjs(player.x, player.aim, 1, player.veh)[0];
    if (!p) return;
    const full = state.cheats.aim;
    const dt = 1 / 60;
    const gE = GRAV * p.g;
    let x = p.x;
    let y = p.y;
    let vy = p.vy;
    const maxSteps = full ? 300 : 34;
    const targets = state.enemies
      .filter((e) => e.hp > 0)
      .map((e) => ({
        x: e.x,
        y: e.type === "bunker" ? GROUND - 30 : GROUND - 24,
        r: e.type === "bunker" ? 48 : 24,
      }));
    let hit: { x: number; y: number } | null = null;
    for (let i = 0; i < maxSteps; i += 1) {
      x += p.vx * dt;
      vy += gE * dt;
      y += vy * dt;
      if (i % 2 === 0) {
        g.fillStyle(COL.elite, full ? 0.5 : 0.35);
        g.fillCircle(this.px(x), this.py(y), Math.max(1, 1.4 * s));
      }
      if (y > GROUND - 2) {
        hit = { x, y: GROUND - 4 };
        break;
      }
      if (full) {
        let done = false;
        for (const tg of targets) {
          const ddx = x - tg.x;
          const ddy = y - tg.y;
          const rr = tg.r + 4;
          if (ddx * ddx + ddy * ddy < rr * rr) {
            hit = { x, y };
            done = true;
            break;
          }
        }
        if (done) break;
      }
      if (x < -40 || x > WORLD_W + 40) break;
    }
    if (full && hit) {
      g.lineStyle(Math.max(1, 2 * s), COL.elite, 0.8);
      g.lineBetween(this.px(hit.x - 5), this.py(hit.y - 5), this.px(hit.x + 5), this.py(hit.y + 5));
      g.lineBetween(this.px(hit.x + 5), this.py(hit.y - 5), this.px(hit.x - 5), this.py(hit.y + 5));
    }
  }

  private drawShot(g: Phaser.GameObjects.Graphics): void {
    const state = this.session.state;
    const shot = state.shot;
    if (state.phase !== "flight" || !shot) return;
    const s = this.projection.s;
    const elapsed = this.flightMs / 1000 / (shot.slow ? 2.2 : 1);
    if (elapsed > shot.dur + 0.05) return;
    const t = Math.min(elapsed, shot.dur);
    for (const p of shot.projs) {
      const pos = shotPos(p, t);
      const prev = shotPos(p, Math.max(0, t - 0.05));
      const color = shot.side === 0 ? COL.elite : 0xfb923c;
      g.lineStyle(Math.max(1, 2 * s), color, 0.4);
      g.lineBetween(this.px(prev.x), this.py(prev.y), this.px(pos.x), this.py(pos.y));
      g.fillStyle(color, 1);
      g.fillCircle(this.px(pos.x), this.py(pos.y), Math.max(2, (p.g < 0.5 ? 4.5 : 3.5) * s));
    }
  }

  private drawEffects(): void {
    const g = this.fxG;
    if (!g) return;
    g.clear();
    const s = this.projection.s;
    for (const effect of this.effects) {
      const p = effect.t / effect.life;
      const radius =
        effect.kind === "muzzle"
          ? 3 + 7 * p
          : effect.kind === "dirt"
            ? 5 + 10 * p
            : effect.kind === "kill"
              ? 10 + 40 * p
              : 8 + 26 * p;
      const alpha = Math.max(0, 1 - p);
      g.lineStyle(Math.max(1, (effect.kind === "boom" || effect.kind === "kill" ? 3 : 2) * s), effect.col, alpha);
      g.strokeCircle(this.px(effect.x), this.py(effect.y), Math.max(1, radius * s));
      if (effect.kind === "kill") {
        g.lineStyle(Math.max(1, 2 * s), COL.elite, alpha);
        g.strokeCircle(this.px(effect.x), this.py(effect.y), Math.max(1, radius * 0.55 * s));
      }
    }
    if (this.flashMs > 0) {
      g.lineStyle(Math.max(2, 6 * s), COL.danger, Math.max(0, this.flashMs / 350));
      g.strokeRect(this.projection.ox, this.projection.oy, VIEW_W * s, VIEW_H * s);
    }
  }

  private drawTexts(): void {
    const state = this.session.state;
    const banner = this.bannerText;
    const sub = this.bannerSub;
    const toast = this.toastText;
    if (!banner || !sub || !toast) return;
    const { width } = this.scale;
    const s = this.projection.s;
    const showBanner = state.phase === "rollout";
    const progress = clamp(this.rolloutMs / ROLLOUT_MS, 0, 1);
    const alpha = showBanner ? Math.sin(progress * Math.PI) : 0;
    banner
      .setText(state.endless ? `ENDLESS ${state.wave - CAMPAIGN_LEVELS}` : `LEVEL ${state.wave}`)
      .setAlpha(alpha)
      .setFontSize(34 * clamp(s, 0.6, 1.6))
      .setPosition(width / 2, this.py(150));
    sub
      .setText("ROLL OUT\u2026")
      .setAlpha(alpha)
      .setFontSize(11 * clamp(s, 0.6, 1.6))
      .setPosition(width / 2, this.py(176));

    if (state.msg && state.msg.id !== this.lastMsgSeq) {
      this.lastMsgSeq = state.msg.id;
      this.toastUntil = this.clockMs + 3000;
    }
    const toastVisible = this.clockMs < this.toastUntil && state.msg;
    toast
      .setText(state.msg?.text ?? "")
      .setAlpha(toastVisible ? 0.95 : 0)
      .setFontSize(12 * clamp(s, 0.7, 1.4))
      .setPosition(width / 2, this.projection.oy + 44 * s);
  }

  /* ---------------------------------- HUD --------------------------------- */

  private updateHud(): void {
    const state = this.session.state;
    const player = state.player;
    this.shell.setChip("level", this.session.endless ? `E${state.wave}` : `${state.wave}/${CAMPAIGN_LEVELS}`);
    this.shell.setChip("tank", player ? TANKS[player.veh].label : "\u2014");
    this.shell.setChip("hp", player ? `${Math.max(0, Math.round(player.hp))}/${player.maxHp}` : "-");
    this.shell.setChip("fuel", this.fuelText());
    this.shell.setChip("enemies", String(state.enemies.filter((e) => e.hp > 0).length));
    this.shell.setChip("score", String(state.score));
    this.shell.setChip("best", String(this.session.bestScore));
    this.shell.setChip("status", this.statusText());
  }

  private fuelText(): string {
    const state = this.session.state;
    const player = state.player;
    if (!player) return "100%";
    if (state.phase !== "battle" || state.turn !== 0) return "100%";
    const frac = 1 - Math.abs(player.x - state.turnStartX) / Math.max(1, TANKS[player.veh].fuel);
    return `${Math.round(clamp(frac, 0, 1) * 100)}%`;
  }

  private statusText(): string {
    if (this.shell.isPaused()) return "Paused";
    const state = this.session.state;
    switch (state.phase) {
      case "pick":
        return "Pick a tank";
      case "rollout":
        return "Rolling out";
      case "flight":
        return "Shell in flight";
      case "clear":
        return "Level clear";
      case "over":
        return "Tank destroyed";
      case "battle":
        return state.turn === 0 ? "Your turn - aim & fire" : "Enemy aiming";
      default:
        return "Ready";
    }
  }
}

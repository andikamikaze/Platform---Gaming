/*
 * Phaser view for Tank Combat. Rules, ballistics and bot AI live in
 * logic.ts/session.ts; this file draws the battlefield, tanks, bunkers, the
 * aim guide, flying shells and explosions in the retro OS 9x pixel style, and
 * turns keyboard, pointer and touch-pad input into session calls.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  ditherEllipse,
  ditherFill,
  fillPolygon,
  hardShadow,
  hex,
  pixelEllipse,
  pixelEllipseOutline,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  snapToPalette,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import type { GameMenuData } from "../../engine/types";
import { cheatAction, cheatSection, cheatToggle } from "../../shell/CheatMenu";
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
  type EnemyState,
  type TankKey,
  barrelLen,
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

const C = cartridge("tank-combat");

/* Night battlefield roles on top of the cartridge palette. */
const SKY_TOP = MIX.night;
const SKY_MID = C.fieldDeep;
const SKY_LOW = C.field;
const STAR_DIM = MIX.inkMuted;
const STAR = VGA.gray;
const MOON = VGA.silver;
const HILL_FAR = MIX.deepNavy;
const HILL_MID = MIX.deepGray;
const HILL_EDGE = MIX.inkMuted;
const RUIN = MIX.inkMuted;
const RUIN_LIGHT = VGA.gray;
const RUIN_DARK = MIX.deepGray;
const GROUND_BASE = MIX.deepOlive;
const GROUND_ALT = VGA.olive;
const GROUND_DEEP = MIX.deepGreen;
const GROUND_EDGE = VGA.olive;
const GROUND_SPECK = MIX.brownLight;
const BASE_FILL = MIX.deepGray;
const BASE_LIGHT = VGA.gray;
const BASE_DARK = VGA.black;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;

interface TankSkin {
  base: number;
  light: number;
  dark: number;
}

/** Vehicle identities snapped onto the VGA set: one skin per tank type. */
const TANK_SKINS: Record<TankKey, TankSkin> = {
  light: { base: VGA.yellow, light: VGA.white, dark: VGA.olive },
  medium: { base: VGA.lime, light: VGA.white, dark: VGA.green },
  mortar: { base: MIX.brown, light: VGA.yellow, dark: MIX.deepMaroon },
  mbt: { base: VGA.red, light: VGA.yellow, dark: VGA.maroon },
  rocket: { base: VGA.purple, light: VGA.magenta, dark: MIX.deepPurple },
  artillery: { base: VGA.cyan, light: VGA.white, dark: VGA.teal },
  bunker: { base: VGA.gray, light: VGA.silver, dark: MIX.deepGray },
};

/** Elite marker: a small stamped starburst. */
const ELITE_STAR = ["..X..", "XXXXX", ".XXX.", "XXXXX", "..X.."] as const;

/** Player marker: a chevron pointing at your tank. */
const YOU_MARK = ["X.....X", "XX...XX", ".XX.XX.", "..XXX..", "...X..."] as const;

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

interface BannerState {
  visible: boolean;
  alpha: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

interface ToastState {
  visible: boolean;
  alpha: number;
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export class TankCombatScene extends Phaser.Scene {
  readonly session: TankCombatSession;

  private readonly shell: GameShell;

  private bgG: Phaser.GameObjects.Graphics | null = null;
  private worldG: Phaser.GameObjects.Graphics | null = null;
  private fxG: Phaser.GameObjects.Graphics | null = null;
  private uiG: Phaser.GameObjects.Graphics | null = null;
  private bannerText: Phaser.GameObjects.Text | null = null;
  private bannerSub: Phaser.GameObjects.Text | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private hintText: Phaser.GameObjects.Text | null = null;
  private readoutText: Phaser.GameObjects.Text | null = null;

  private projection: Projection = { s: 1, ox: 0, oy: 0 };
  private cam = 0;
  private padVisible = false;
  private hudAccumulator = 0;
  private clockMs = 0;
  private bgKey = "";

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

  constructor(shell: GameShell, private readonly openMenu?: () => void) {
    super("tank-combat");
    this.shell = shell;
    this.session = new TankCombatSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.showResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(SKY_TOP);
    this.bgG = this.add.graphics();
    this.worldG = this.add.graphics();
    this.fxG = this.add.graphics();
    this.uiG = this.add.graphics();

    this.bannerText = this.add
      .text(0, 0, "", pixelTextStyle(24, hex(VGA.white), { family: "display", bold: true }))
      .setOrigin(0.5)
      .setAlpha(0);
    this.bannerSub = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(MIX.inkMuted), { bold: true }))
      .setOrigin(0.5)
      .setAlpha(0);
    this.toastText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(VGA.black), { bold: true }))
      .setOrigin(0.5)
      .setAlpha(0);
    this.hintText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(MIX.silverLight)))
      .setOrigin(0, 0.5);
    this.readoutText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(C.reward), { bold: true }))
      .setOrigin(1, 0.5);

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);
    this.layout();
    this.bindInput();
    this.lastFxSeq = this.session.state.fx?.id ?? 0;
    this.lastShotSeq = this.session.state.shot?.id ?? 0;
    this.lastMsgSeq = this.session.state.msg?.id ?? 0;
    this.syncDisplay(true);
    this.updateHud();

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
    if (this.shell.isMainMenuOpen()) return;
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
    if (this.session.state.phase === "pick") this.openMenu?.();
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
        col: snapToPalette(im.col),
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
        col: shot.side === 0 ? VGA.yellow : VGA.red,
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
    this.bgKey = "";
    this.syncDisplay(true);
    this.updateHud();
  }

  /* -------------------------------- dialogs ------------------------------- */

  menuData(): GameMenuData {
    const actions: GameMenuData["actions"] = [];
    for (const key of PICKABLE) {
      const spec = TANKS[key];
      actions.push({
        id: `tank-${key}`,
        label: spec.label,
        hint: `HP ${Math.round(spec.hp * P_HP)} · DMG ${Math.round(spec.dmg * P_DMG)}${
          spec.salvo > 1 ? " ×2" : ""
        } · range ${Math.round(minRange(key))}-${spec.rng}`,
        onSelect: () => this.startRun(key),
      });
    }
    actions.push({ id: "random", label: "Random tank", primary: true, onSelect: () => this.randomPick() });
    actions.push({ id: "help", label: "How to play", keepOpen: true, onSelect: () => this.help() });

    const unlocked = this.session.unlocked;
    return {
      eyebrow: "Arcade",
      title: "Tank Combat",
      tagline:
        "Artillery tank duel: pick a tank, arc shells across the battlefield and clear 100 curated campaign levels, then endless 101+.",
      badges: ["Vs Bot"],
      stats: [
        { label: "LEVEL", value: String(unlocked) },
        { label: "BEST", value: String(this.session.bestScore) },
      ],
      actions,
      note: `Campaign level ${unlocked}${unlocked > CAMPAIGN_LEVELS ? " (endless)" : ""} · pilih tank untuk roll out.`,
    };
  }

  private randomPick(): void {
    const key = PICKABLE[Math.floor(this.session.random() * PICKABLE.length)] ?? "medium";
    this.startRun(key);
  }

  private startRun(veh: TankKey): void {
    this.shell.hideDialog("result");
    this.session.begin(veh);
    this.resetView();
  }

  private showCheatsDialog(): void {
    this.shell.showCheats(() => {
      const cheats = this.session.state.cheats;
      return {
        note: "Local only. Cheated runs do not unlock levels or save best scores.",
        sections: [
          cheatSection("toggles", "Toggles", [
            cheatToggle("god", "God mode", cheats.god, () => this.session.toggleCheat("god")),
            cheatToggle("onehit", "One-hit kill", cheats.onehit, () =>
              this.session.toggleCheat("onehit"),
            ),
            cheatToggle("aim", "Full aim guide", cheats.aim, () => this.session.toggleCheat("aim")),
            cheatToggle("slow", "Slow shell", cheats.slow, () => this.session.toggleCheat("slow")),
          ]),
          cheatSection("actions", "Actions", [
            cheatAction("heal", "Repair hull", () => this.session.cheatHeal()),
            cheatAction("score", "+500 score", () => this.session.cheatScore()),
            cheatAction("skip", "Skip level", () => {
              this.shell.hideDialog("cheats");
              this.session.cheatSkip();
            }),
          ]),
          cheatSection("levels", "Levels", [
            cheatAction("previous", "Previous level", () => {
              this.shell.hideDialog("cheats");
              this.loadLevel(this.session.levelIndex - 1);
            }),
            cheatAction("next", "Next level", () => {
              this.shell.hideDialog("cheats");
              this.loadLevel(this.session.levelIndex + 1);
            }),
            cheatAction("pick", "Pick level...", () => {
              this.shell.hideDialog("cheats");
              this.showLevelsDialog();
            }),
          ]),
        ],
      };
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
    this.openMenu?.();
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

  /** World-space pixel block: converts a world rect to integer screen runs. */
  private tb(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    color: number,
  ): void {
    const s = this.projection.s;
    pixelRect(
      g,
      this.px(x),
      this.py(y),
      Math.max(1, Math.round(w * s)),
      Math.max(1, Math.round(h * s)),
      color,
    );
  }

  /* ------------------------------- rendering ------------------------------ */

  private render(): void {
    const msg = this.session.state.msg;
    if (msg && msg.id !== this.lastMsgSeq) {
      this.lastMsgSeq = msg.id;
      this.toastUntil = this.clockMs + 3000;
    }
    this.drawBackground();
    this.drawWorld();
    this.drawEffects();
    this.drawOverlay();
    this.drawTexts();
  }

  private drawBackground(): void {
    const g = this.bgG;
    if (!g) return;
    const { width, height } = this.scale;
    const s = this.projection.s;
    const ox = this.projection.ox;
    const oy = this.projection.oy;

    // The backdrop only changes with the camera, scale or level scenery.
    const key = `${Math.round(s * 100)}|${Math.round(this.projection.ox)}|${Math.round(oy)}|${width}|${height}|${this.session.state.scenery}|${Math.round(this.cam)}`;
    if (key === this.bgKey) return;
    this.bgKey = key;
    g.clear();

    const horizon = Math.round(this.py(GROUND));
    const h1 = Math.round(oy + VIEW_H * 0.24 * s);
    const h2 = Math.round(oy + VIEW_H * 0.58 * s);
    const bottom = Math.max(horizon, height);

    /* Sky: flat VGA bands joined by dithered seams, never a gradient. */
    pixelRect(g, 0, 0, width, horizon, SKY_TOP);
    if (h1 > 0 && h1 < horizon) {
      ditherFill(g, 0, h1, width, 8, SKY_TOP, SKY_MID, DITHER.check50, 4);
      pixelRect(g, 0, h1 + 8, width, Math.max(0, h2 - h1 - 8), SKY_MID);
    }
    if (h2 > 0 && h2 < horizon) {
      ditherFill(g, 0, h2, width, 8, SKY_MID, SKY_LOW, DITHER.check50, 4);
      pixelRect(g, 0, h2 + 8, width, Math.max(0, horizon - h2 - 8), SKY_LOW);
    }
    ditherFill(
      g,
      0,
      Math.max(0, horizon - 12),
      width,
      12,
      SKY_LOW,
      HILL_FAR,
      DITHER.check50,
      4,
    );

    const r = rng(this.session.state.scenery >>> 0);
    const farX = -this.cam * 0.35;
    const midX = -this.cam * 0.65;

    /* Stars: stamped square pixels, dim except for a bright few. */
    for (let i = 0; i < 28; i += 1) {
      const cx = r() * 950;
      const cy = 8 + r() * 150;
      const size = r() < 0.2 ? 2 : 1;
      const sx = Math.round(ox + (cx + farX) * s);
      if (sx < -2 || sx > width + 2) continue;
      pixelRect(g, sx, Math.round(oy + cy * s), size, size, i % 4 === 0 ? STAR : STAR_DIM);
    }

    /* Moon: stepped disc with a cut crescent and a couple of craters. */
    const moonX = Math.round(ox + (780 + farX) * s);
    const moonY = Math.round(oy + 64 * s);
    const moonR = Math.max(4, Math.round(20 * s));
    pixelEllipse(g, moonX, moonY, moonR, moonR, MOON);
    pixelEllipse(
      g,
      moonX + Math.max(2, Math.round(moonR * 0.5)),
      moonY - Math.max(1, Math.round(moonR * 0.25)),
      Math.max(2, Math.round(moonR * 0.8)),
      Math.max(2, Math.round(moonR * 0.8)),
      SKY_TOP,
    );
    pixelRect(g, moonX - Math.max(2, Math.round(moonR * 0.4)), moonY + 1, 2, 2, MIX.inkMuted);
    pixelRect(g, moonX - Math.max(1, Math.round(moonR * 0.1)), moonY - Math.max(2, Math.round(moonR * 0.35)), 2, 2, MIX.inkMuted);

    /* Distant ridges as filled polygons with a lit ridge line. */
    const farPoints: Array<[number, number]> = [[ox + farX * s, horizon]];
    for (let x = 0; x <= 960; x += 80) {
      farPoints.push([ox + (x + farX) * s, oy + (178 + r() * 60) * s]);
    }
    farPoints.push([ox + (960 + farX) * s, horizon]);
    fillPolygon(g, farPoints, HILL_FAR);
    for (let i = 1; i < farPoints.length - 2; i += 1) {
      const a = farPoints[i];
      const b = farPoints[i + 1];
      if (!a || !b) continue;
      pixelLine(g, a[0], a[1], b[0], b[1], HILL_EDGE, 1);
    }

    const midPoints: Array<[number, number]> = [[ox + midX * s, horizon]];
    for (let x = 0; x <= 1140; x += 90) {
      midPoints.push([ox + (x + midX) * s, oy + (255 + r() * 45) * s]);
    }
    midPoints.push([ox + (1140 + midX) * s, horizon]);
    fillPolygon(g, midPoints, HILL_MID);

    /* Ruined skyline: beveled brick towers and stepped ziggurats. */
    for (let i = 0; i < 12; i += 1) {
      const x = 30 + r() * 1100;
      const bh = 22 + r() * 42;
      const style = r();
      this.drawRuin(g, ox + (x + midX) * s, oy + 300 * s, Math.max(4, Math.round(bh * s)), style, s);
    }

    /* Ground: VGA checker dither over the full battlefield floor. */
    ditherFill(g, 0, horizon, width, bottom - horizon, GROUND_BASE, GROUND_ALT, DITHER.check50, 8);
    const deepStart = horizon + Math.round((bottom - horizon) * 0.55);
    ditherFill(g, 0, deepStart, width, bottom - deepStart, GROUND_BASE, GROUND_DEEP, DITHER.check25, 8);
    pixelRect(g, 0, horizon, width, Math.max(1, Math.round(2 * s)), GROUND_EDGE);
    for (let i = 0; i < 44; i += 1) {
      const wx = r() * WORLD_W;
      const wy = GROUND + 5 + r() * 52;
      const size = r() < 0.3 ? 3 : 2;
      const sx = Math.round(this.px(wx));
      if (sx < -4 || sx > width + 4) continue;
      pixelRect(g, sx, Math.round(this.py(wy)), size, 1, GROUND_SPECK);
    }

    /* Base hangars at both ends, then the mid-field rocks. */
    this.drawBase(g, 30, 96);
    this.drawBase(g, 1266, 1268);
    for (let i = 0; i < 6; i += 1) {
      const x = 620 + r() * 190;
      const w = 10 + r() * 12;
      const sx = Math.round(this.px(x));
      if (sx < -40 || sx > width + 40) continue;
      const size = Math.max(3, Math.round(w * s));
      bevelRect(g, sx, Math.round(this.py(GROUND - w)), size, size, {
        fill: RUIN,
        light: RUIN_LIGHT,
        dark: VGA.black,
        thickness: 1,
      });
    }
  }

  private drawRuin(
    g: Phaser.GameObjects.Graphics,
    sx: number,
    baseY: number,
    height: number,
    style: number,
    s: number,
  ): void {
    const x = Math.round(sx);
    const base = Math.round(baseY);
    const h = Math.max(4, Math.round(height));
    if (x < -80 || x > this.scale.width + 80) return;
    const w = Math.max(5, Math.round((style < 0.5 ? 10 : 16) * s));

    if (style < 0.5) {
      const top = base - h;
      bevelRect(g, x, top, w, h, {
        fill: RUIN,
        light: RUIN_LIGHT,
        dark: VGA.black,
        thickness: 1,
      });
      for (let yy = top + 4; yy < base - 2; yy += 5) {
        pixelRect(g, x + 1, yy, w - 2, 1, RUIN_DARK);
        const joint = ((yy - top) / 5) % 2 === 0 ? 3 : 5;
        pixelRect(g, x + joint, yy - 5, 1, 5, RUIN_DARK);
      }
      if (h > 18) pixelRect(g, x + Math.max(1, w - 4), top + 6, 2, 3, VGA.yellow);
    } else {
      const rows = Math.max(3, Math.floor(h / 6));
      const rowH = Math.max(2, Math.floor(h / rows));
      for (let k = 0; k < rows; k += 1) {
        const rw = Math.max(4, Math.round(w * (1 - k / rows)));
        const ry = base - (k + 1) * rowH;
        pixelRect(g, x + Math.round((w - rw) / 2), ry, rw, rowH, RUIN);
        pixelRect(g, x + Math.round((w - rw) / 2), ry, rw, 1, RUIN_LIGHT);
        pixelRect(g, x + Math.round((w - rw) / 2), ry + rowH - 1, rw, 1, VGA.black);
      }
    }
  }

  private drawBase(g: Phaser.GameObjects.Graphics, bx: number, doorX: number): void {
    const s = this.projection.s;
    const x = Math.round(this.px(bx));
    const groundY = Math.round(this.py(GROUND));
    const w = Math.max(8, Math.round(104 * s));
    const hgt = Math.max(8, Math.round(70 * s));
    if (x < -w - 60 || x > this.scale.width + 60) return;
    const top = groundY - hgt;

    hardShadow(g, x, top, w, hgt, Math.max(1, Math.round(2 * s)), VGA.black);
    bevelRect(g, x, top, w, hgt, {
      fill: BASE_FILL,
      light: BASE_LIGHT,
      dark: BASE_DARK,
      thickness: 2,
    });

    const rowH = Math.max(4, Math.round(8 * s));
    for (let yy = top + rowH; yy < groundY - 2; yy += rowH) {
      pixelRect(g, x + 2, yy, w - 4, 1, MIX.deepGray);
      const phase = (Math.floor((yy - top) / rowH) % 2) * rowH;
      for (let xx = x + 2 + phase; xx < x + w - 2; xx += rowH * 2) {
        pixelRect(g, xx, yy - rowH, 1, rowH, MIX.deepGray);
      }
    }

    /* Stepped roof parapet. */
    for (let k = 0; k < 3; k += 1) {
      const rw = Math.round(w * (1 - (k + 1) * 0.18));
      const rh = Math.max(2, Math.round(5 * s));
      bevelRect(g, x + Math.round((w - rw) / 2), top - (k + 1) * rh, rw, rh, {
        fill: BASE_FILL,
        light: BASE_LIGHT,
        dark: BASE_DARK,
        thickness: 1,
      });
    }

    /* Sunken door well with a dither floor. */
    const dx = Math.round(this.px(doorX));
    const dw = Math.max(6, Math.round(36 * s));
    const dh = Math.max(8, Math.round(58 * s));
    wellRect(g, dx, groundY - dh, dw, dh, VGA.black, {
      light: BASE_LIGHT,
      dark: BASE_DARK,
      thickness: 1,
    });
    ditherFill(
      g,
      dx + 2,
      groundY - dh + 2,
      Math.max(1, dw - 4),
      Math.max(1, dh - 4),
      VGA.black,
      MIX.deepGray,
      DITHER.check25,
      Math.max(2, Math.round(4 * s)),
    );

    /* Lit slit windows. */
    for (let k = 0; k < 2; k += 1) {
      pixelRect(
        g,
        x + Math.round(8 * s),
        top + Math.round((12 + k * 16) * s),
        Math.max(2, Math.round(6 * s)),
        Math.max(2, Math.round(4 * s)),
        VGA.yellow,
      );
    }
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

  /** One side-view tank: treads, hull, turret and an aimed barrel. */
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
    const skin = TANK_SKINS[veh];
    const big = veh === "mbt" ? 1.18 : veh === "light" ? 0.84 : veh === "mortar" ? 0.94 : 1;
    const half = 22 * big;
    const hullTop = GROUND - 22;

    // Contact shadow and treads.
    this.tb(g, x - half + 2, GROUND - 1, half * 2, 3, VGA.black);
    this.tb(g, x - half, GROUND - 9, half * 2, 9, VGA.black);
    this.tb(g, x - half + 1, GROUND - 7, half * 2 - 2, 5, MIX.inkMuted);
    for (let k = -half + 4; k < half - 4; k += 6) this.tb(g, x + k, GROUND - 7, 2, 5, skin.dark);
    for (let k = -half + 5; k <= half - 5; k += 9) {
      this.tb(g, x + k - 2, GROUND - 6, 4, 4, VGA.gray);
      this.tb(g, x + k - 1, GROUND - 5, 2, 2, MIX.deepGray);
    }

    // Hull slab with a lit top edge and dark skirt.
    fillPolygon(
      g,
      [
        [this.px(x - half), this.py(GROUND - 9)],
        [this.px(x - half + 4), this.py(hullTop)],
        [this.px(x + half - 4), this.py(hullTop)],
        [this.px(x + half), this.py(GROUND - 9)],
      ],
      skin.base,
    );
    this.tb(g, x - half + 4, hullTop, half * 2 - 8, 2, skin.light);
    this.tb(g, x - half + 1, GROUND - 11, half * 2 - 2, 2, skin.dark);
    this.tb(g, x + face * (half - 4) - (face > 0 ? 2 : 0), GROUND - 20, 4, 10, skin.dark);
    this.tb(g, x + face * (half - 4) - (face > 0 ? 1 : 0), GROUND - 19, 2, 8, skin.light);

    // Turret block.
    const turretW = 16 * big;
    const turretH = 16;
    const turretX = x - turretW / 2 + face * 2;
    const turretY = BARREL_Y - 4;
    this.tb(g, turretX, turretY, turretW, turretH, VGA.black);
    this.tb(g, turretX + 1, turretY + 1, turretW - 2, turretH - 2, skin.base);
    this.tb(g, turretX + 1, turretY + 1, turretW - 2, 2, skin.light);
    this.tb(g, turretX + 1, turretY + turretH - 3, turretW - 2, 2, skin.dark);
    this.tb(g, turretX + turretW / 2 - 2, turretY + 3, 4, 3, skin.dark);

    // Barrel(s) from the real projectile pivot, with a hard pixel edge.
    const len = barrelLen(veh);
    const dx = face * Math.cos(aim);
    const dy = -Math.sin(aim);
    const thick = Math.max(1, Math.round((veh === "mortar" ? 5 : veh === "artillery" ? 4 : 3) * s));
    const barrel = (offX: number, offY: number): void => {
      const x0 = x + face * 3 + offX;
      const y0 = BARREL_Y + offY;
      pixelLine(g, this.px(x0), this.py(y0), this.px(x0 + dx * len), this.py(y0 + dy * len), skin.dark, thick + 2);
      pixelLine(g, this.px(x0), this.py(y0), this.px(x0 + dx * len), this.py(y0 + dy * len), skin.base, thick);
      pixelLine(g, this.px(x0), this.py(y0), this.px(x0 + dx * len), this.py(y0 + dy * len), skin.light, 1);
    };
    if (veh === "rocket") {
      const ox = -dy * 3;
      const oy = dx * 3;
      barrel(ox, oy);
      barrel(-ox, -oy);
    } else {
      barrel(0, 0);
    }
    const tipX = x + face * 3 + dx * len;
    const tipY = BARREL_Y + dy * len;
    this.tb(g, tipX - 1, tipY - 1, 2, 2, VGA.white);
    if (veh === "artillery") {
      this.tb(g, x + face * 3 + dx * (len - 7) - 2, BARREL_Y + dy * (len - 7) - 2, 4, 4, skin.light);
    }
    if (veh === "mortar") this.tb(g, x - 4, BARREL_Y + 2, 8, 4, skin.dark);

    // Sunken hull well.
    this.drawHpWell(g, x, GROUND - 58, 52, hpFrac, opts.mine ? VGA.lime : skin.base);

    if (opts.elite) {
      stampSprite(
        g,
        ELITE_STAR,
        { X: VGA.yellow },
        Math.round(this.px(x) + Math.max(12, 30 * s)),
        Math.round(this.py(GROUND - 50)),
        Math.max(1, Math.round(s * 1.5)),
      );
    }
    if (opts.mine) {
      stampSprite(
        g,
        YOU_MARK,
        { X: VGA.lime },
        Math.round(this.px(x)),
        Math.round(this.py(GROUND - 70)),
        Math.max(1, Math.round(s * 1.2)),
      );
    }
    if (opts.active) {
      const step = Math.floor(this.clockMs / 220) % 3;
      const bob = step === 1 ? 2 : 0;
      const ay = GROUND - 80 - bob;
      for (let row = 0; row < 4; row += 1) {
        this.tb(g, x - 4 + row, ay + row, 8 - row * 2, 1, C.reward);
      }
    }
  }

  /** Segment HUD well used above every tank and bunker. */
  private drawHpWell(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    worldWidth: number,
    hpFrac: number,
    color: number,
  ): void {
    const s = this.projection.s;
    const w = Math.max(22, Math.round(worldWidth * s));
    const hgt = Math.max(5, Math.round(7 * s));
    const bx = Math.round(this.px(x) - w / 2);
    const by = Math.round(this.py(y));
    wellRect(g, bx, by, w, hgt, VGA.black, {
      light: VGA.white,
      dark: MIX.inkMuted,
      thickness: 1,
    });
    const innerW = w - 4;
    const innerH = Math.max(1, hgt - 4);
    const segs = Math.max(1, Math.min(10, Math.floor((innerW + 1) / 3)));
    const segW = Math.max(1, Math.floor((innerW - (segs - 1)) / segs));
    const filled = Math.round(clamp(hpFrac, 0, 1) * segs);
    const fill = hpFrac > 0.55 ? color : hpFrac > 0.28 ? VGA.yellow : VGA.red;
    for (let i = 0; i < filled; i += 1) {
      pixelRect(g, bx + 2 + i * (segW + 1), by + 2, segW, innerH, fill);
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
    const left = x - 52;
    const top = GROUND - 58;

    this.tb(g, left + 3, GROUND - 1, 104, 2, VGA.black);

    /* Concrete block with a lit top and dark base. */
    bevelRect(
      g,
      Math.round(this.px(left)),
      Math.round(this.py(top)),
      Math.max(4, Math.round(104 * s)),
      Math.max(4, Math.round(58 * s)),
      { fill: MIX.inkMuted, light: VGA.silver, dark: VGA.black, thickness: 2 },
    );

    /* Brick courses. */
    for (let wy = top + 8; wy < GROUND - 2; wy += 8) {
      this.tb(g, left + 2, wy, 100, 1, MIX.deepGray);
      const phase = (Math.floor((wy - top) / 8) % 2) * 8;
      for (let wx = left + 6 + phase; wx < left + 100; wx += 16) {
        this.tb(g, wx, wy - 8, 1, 8, MIX.deepGray);
      }
    }

    /* Sunken embrasure and the bunker gun. */
    const portW = 44;
    const portH = 16;
    wellRect(
      g,
      Math.round(this.px(x - portW / 2)),
      Math.round(this.py(BARREL_Y - portH / 2)),
      Math.max(2, Math.round(portW * s)),
      Math.max(2, Math.round(portH * s)),
      VGA.black,
      { light: VGA.silver, dark: MIX.deepGray, thickness: 1 },
    );
    const dx = -Math.cos(aim);
    const dy = -Math.sin(aim);
    const len = barrelLen("bunker");
    pixelLine(g, this.px(x), this.py(BARREL_Y), this.px(x + dx * len), this.py(BARREL_Y + dy * len), MIX.deepGray, Math.max(2, Math.round(6 * s)));
    pixelLine(g, this.px(x), this.py(BARREL_Y), this.px(x + dx * len), this.py(BARREL_Y + dy * len), VGA.gray, Math.max(1, Math.round(3 * s)));

    /* Parapet bricks. */
    for (let wx = left; wx < left + 104; wx += 13) {
      bevelRect(
        g,
        Math.round(this.px(wx)),
        Math.round(this.py(top - 7)),
        Math.max(3, Math.round(12 * s)),
        Math.max(2, Math.round(8 * s)),
        { fill: MIX.inkMuted, light: VGA.gray, dark: VGA.black, thickness: 1 },
      );
    }

    /* Antenna, stepped flag and a blinking lamp. */
    pixelLine(g, this.px(x), this.py(top - 7), this.px(x), this.py(top - 42), VGA.silver, Math.max(1, Math.round(2 * s)));
    for (let row = 0; row < 5; row += 1) {
      this.tb(g, x + 1, top - 42 + row, 12 - row * 2, 1, C.danger);
    }
    if (Math.floor(this.clockMs / 400) % 2 === 0) this.tb(g, x - 1, top - 45, 3, 3, C.reward);

    this.drawHpWell(g, x, GROUND - 112, 104, hpFrac, VGA.gray);

    if (active) {
      const step = Math.floor(this.clockMs / 220) % 3;
      const bob = step === 1 ? 2 : 0;
      const ay = GROUND - 132 - bob;
      for (let row = 0; row < 4; row += 1) {
        this.tb(g, x - 4 + row, ay + row, 8 - row * 2, 1, C.reward);
      }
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
    const dot = Math.max(2, Math.round(2 * s));
    for (let i = 0; i < maxSteps; i += 1) {
      x += p.vx * dt;
      vy += gE * dt;
      y += vy * dt;
      if (i % 2 === 0) {
        const size = i % 8 === 0 ? dot + 1 : dot;
        pixelRect(
          g,
          Math.round(this.px(x) - size / 2),
          Math.round(this.py(y) - size / 2),
          size,
          size,
          full ? C.reward : VGA.yellow,
        );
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
      const hx = Math.round(this.px(hit.x));
      const hy = Math.round(this.py(hit.y));
      const arm = Math.max(3, Math.round(5 * s));
      pixelRect(g, hx - arm, hy - 1, arm * 2, 2, VGA.white);
      pixelRect(g, hx - 1, hy - arm, 2, arm * 2, VGA.white);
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
    const color = shot.side === 0 ? VGA.yellow : VGA.red;
    const dark = shot.side === 0 ? VGA.olive : VGA.maroon;
    for (const p of shot.projs) {
      const pos = shotPos(p, t);
      const prev = shotPos(p, Math.max(0, t - 0.02));
      pixelLine(
        g,
        this.px(prev.x),
        this.py(prev.y),
        this.px(pos.x),
        this.py(pos.y),
        dark,
        Math.max(1, Math.round(2 * s)),
      );
      for (let k = 5; k >= 0; k -= 1) {
        const q = shotPos(p, Math.max(0, t - k * 0.018));
        const size = Math.max(1, Math.round((k === 0 ? 4 : k < 3 ? 3 : 2) * s));
        pixelRect(
          g,
          Math.round(this.px(q.x) - size / 2),
          Math.round(this.py(q.y) - size / 2),
          size,
          size,
          k === 0 ? VGA.white : k < 3 ? color : dark,
        );
      }
    }
  }

  private drawEffects(): void {
    const g = this.fxG;
    if (!g) return;
    g.clear();
    const s = this.projection.s;
    for (const effect of this.effects) {
      const p = clamp(effect.t / effect.life, 0, 1);
      const frame = Math.min(3, Math.floor(p * 4));
      const cx = Math.round(this.px(effect.x));
      const cy = Math.round(this.py(effect.y));
      const unit = Math.max(1, Math.round(2 * s));

      if (effect.kind === "muzzle") {
        const arm = Math.max(3, Math.round((3 + frame * 3) * s));
        pixelRect(g, cx - arm, cy - unit, arm * 2, unit * 2, VGA.yellow);
        pixelRect(g, cx - unit, cy - arm, unit * 2, arm * 2, VGA.yellow);
        pixelRect(g, cx - unit, cy - unit, unit * 2, unit * 2, VGA.white);
        continue;
      }

      if (effect.kind === "dirt") {
        const radius = Math.max(2, Math.round((5 + frame * 5) * s));
        ditherEllipse(
          g,
          cx,
          cy,
          radius,
          Math.max(2, Math.round(radius * 0.6)),
          GROUND_ALT,
          { cellX: Math.max(2, Math.round(3 * s)), cellY: Math.max(2, Math.round(2 * s)) },
        );
        for (let i = 0; i < 5; i += 1) {
          const dx = ((i % 3) - 1) * radius;
          const dy = -Math.floor(i / 3) * radius - frame * unit;
          pixelRect(g, cx + dx, cy + dy, unit + 1, unit + 1, i % 2 === 0 ? GROUND_SPECK : GROUND_ALT);
        }
        continue;
      }

      // boom / kill: a stepped pixel burst.
      const scale = effect.kind === "kill" ? 1.45 : 1;
      const radius = Math.max(2, Math.round((7 + frame * 8) * scale * s));
      const ry = Math.max(2, Math.round(radius * 0.72));
      const ring = frame === 0 ? VGA.white : frame === 1 ? VGA.yellow : frame === 2 ? VGA.red : VGA.maroon;
      pixelEllipseOutline(g, cx, cy, radius, ry, ring, Math.max(1, Math.round(2 * s)));
      if (frame >= 1) {
        const inner = Math.max(1, radius - Math.round(6 * s));
        pixelEllipseOutline(
          g,
          cx,
          cy,
          inner,
          Math.max(1, Math.round(inner * 0.6)),
          frame >= 2 ? VGA.yellow : VGA.white,
          Math.max(1, Math.round(2 * s)),
        );
      }
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
        [1, 1],
        [1, -1],
        [-1, 1],
        [-1, -1],
      ] as const) {
        const dist = radius + unit * 2;
        pixelRect(
          g,
          cx + Math.round(dx * dist) - unit,
          cy + Math.round(dy * dist * 0.7) - unit,
          unit * 2,
          unit * 2,
          frame < 2 ? VGA.yellow : effect.col,
        );
      }
      if (effect.kind === "kill") {
        pixelEllipse(
          g,
          cx,
          cy,
          Math.max(1, Math.round(4 * s)),
          Math.max(1, Math.round(3 * s)),
          frame < 2 ? VGA.white : VGA.yellow,
        );
      }
    }

    if (this.flashMs > 0) {
      const x = Math.round(this.projection.ox);
      const y = Math.round(this.projection.oy);
      const w = Math.round(VIEW_W * s);
      const hgt = Math.round(VIEW_H * s);
      const band = Math.max(2, Math.round(5 * s));
      const col = Math.floor(this.flashMs / 90) % 2 === 0 ? VGA.red : VGA.maroon;
      ditherFill(g, x, y, w, band, VGA.black, col, DITHER.check50, 2);
      ditherFill(g, x, y + hgt - band, w, band, VGA.black, col, DITHER.check50, 2);
      ditherFill(g, x, y, band, hgt, VGA.black, col, DITHER.check50, 2);
      ditherFill(g, x + w - band, y, band, hgt, VGA.black, col, DITHER.check50, 2);
    }
  }

  /* -------------------------------- overlay ------------------------------- */

  private drawOverlay(): void {
    const g = this.uiG;
    if (!g) return;
    g.clear();
    const s = this.projection.s;
    const x = Math.round(this.projection.ox);
    const y = Math.round(this.projection.oy);
    const w = Math.round(VIEW_W * s);
    const hgt = Math.round(VIEW_H * s);

    /* Application-window frame around the battlefield. */
    bevelRect(g, x - 2, y - 2, w + 4, hgt + 4, {
      raised: true,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    pixelRect(g, x, y, w, 1, MIX.deepGray);
    pixelRect(g, x, y, 1, hgt, MIX.deepGray);

    this.drawBannerPanel(g);
    this.drawToast(g);
    this.drawHudWells(g);
  }

  private bannerState(): BannerState {
    const state = this.session.state;
    const w = Math.min(320, Math.max(140, this.scale.width - 24));
    const h = 58;
    const x = Math.round((this.scale.width - w) / 2);
    const y = Math.round(this.py(118));
    if (state.phase === "pick") return { visible: true, alpha: 1, x, y, w, h };
    if (state.phase !== "rollout") return { visible: false, alpha: 0, x, y, w, h };
    const progress = clamp(this.rolloutMs / ROLLOUT_MS, 0, 1);
    const wave = Math.sin(progress * Math.PI);
    // Stepped alpha, never a smooth tween.
    const alpha = Math.min(1, Math.floor(wave * 3) / 2);
    return { visible: alpha > 0, alpha, x, y, w, h };
  }

  private drawBannerPanel(g: Phaser.GameObjects.Graphics): void {
    const b = this.bannerState();
    if (!b.visible) return;
    hardShadow(g, b.x, b.y, b.w, b.h, 2, VGA.black);
    bevelRect(g, b.x, b.y, b.w, b.h, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    pixelRect(g, b.x + 3, b.y + 3, b.w - 6, 22, VGA.navy);
    pixelRect(g, b.x + 3, b.y + 24, b.w - 6, 1, MIX.deepNavy);
    wellRect(g, b.x + 8, b.y + 30, b.w - 16, 20, C.paper, { thickness: 1 });
    stampSprite(g, ELITE_STAR, { X: VGA.yellow }, b.x + 13, b.y + 14, 1);
  }

  private toastState(): ToastState {
    const state = this.session.state;
    const raw = state.msg?.text ?? "";
    const remain = this.toastUntil - this.clockMs;
    const hidden: ToastState = { visible: false, alpha: 0, label: "", x: 0, y: 0, w: 0, h: 0 };
    if (!raw || remain <= 0) return hidden;
    const w = Math.min(this.scale.width - 16, Math.max(120, Math.ceil(raw.length * 7.2) + 20));
    const h = 26;
    const x = Math.round((this.scale.width - w) / 2);
    const y = Math.round(this.projection.oy + 8);
    const maxChars = Math.max(8, Math.floor((w - 16) / 7.2));
    const label = raw.length > maxChars ? `${raw.slice(0, Math.max(1, maxChars - 2))}..` : raw;
    const alpha = remain < 400 ? Math.max(0.25, Math.floor((remain / 400) * 3) / 3) : 1;
    return { visible: true, alpha, label, x, y, w, h };
  }

  private drawToast(g: Phaser.GameObjects.Graphics): void {
    const t = this.toastState();
    if (!t.visible) return;
    hardShadow(g, t.x, t.y, t.w, t.h, 2, VGA.black);
    bevelRect(g, t.x, t.y, t.w, t.h, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    wellRect(g, t.x + 3, t.y + 3, t.w - 6, t.h - 6, C.paper, { thickness: 1 });
  }

  private hudMetrics(): {
    x: number;
    by: number;
    w: number;
    wellH: number;
    hint: string;
    readout: string;
    hintW: number;
    readW: number;
  } {
    const s = this.projection.s;
    const x = Math.round(this.projection.ox);
    const bottom = Math.round(this.projection.oy + VIEW_H * s);
    const w = Math.round(VIEW_W * s);
    // Shrink the wells on short arenas so they never cover the tank line.
    const wellH = Math.max(16, Math.min(22, Math.round(VIEW_H * s * 0.12)));
    const by = bottom - wellH - 6;
    const hint = this.hintLabel();
    const readout = this.readoutLabel();
    const hintW = Math.min(Math.floor(w * 0.52), Math.ceil(hint.length * 7.2) + 14);
    const readW = Math.min(Math.floor(w * 0.4), Math.ceil(readout.length * 7.2) + 14);
    return { x, by, w, wellH, hint, readout, hintW, readW };
  }

  private fitLabel(text: string, wellWidth: number): string {
    const max = Math.max(4, Math.floor((wellWidth - 12) / 7.2));
    return text.length > max ? `${text.slice(0, Math.max(1, max - 2))}..` : text;
  }

  private drawHudWells(g: Phaser.GameObjects.Graphics): void {
    const hud = this.hudMetrics();
    wellRect(g, hud.x + 6, hud.by, hud.hintW, hud.wellH, VGA.black, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 1,
    });
    wellRect(g, hud.x + hud.w - 6 - hud.readW, hud.by, hud.readW, hud.wellH, VGA.black, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 1,
    });
  }

  private hintLabel(): string {
    const state = this.session.state;
    if (state.phase === "pick") return "H HELP  C CHEATS";
    if (state.phase === "rollout") return "A/D DRIVE  W/S AIM";
    if (state.phase === "flight") return "SHELL IN FLIGHT";
    if (state.phase === "clear") return "LEVEL CLEAR";
    if (state.phase === "over") return "TANK DESTROYED";
    if (state.turn === 1) return "ENEMY TURN - HOLD POSITION";
    const wide = VIEW_W * this.projection.s >= 460;
    if (this.padVisible) return wide ? "DRAG AIM  TAP FIRE  END PASSES" : "DRAG AIM  TAP FIRE";
    return wide ? "A/D DRIVE  W/S AIM  SPACE FIRE  E END" : "A/D DRIVE  W/S AIM  FIRE";
  }

  private readoutLabel(): string {
    const state = this.session.state;
    const player = state.player;
    if (state.phase === "pick" || !player) return "PICK A TANK";
    if (state.phase === "rollout") return "ROLL OUT";
    if (state.phase === "flight") return "IN FLIGHT";
    if (state.phase === "clear") return "CLEAR";
    if (state.phase === "over") return "DESTROYED";
    if (state.turn === 1) return "ENEMY TURN";
    const deg = Math.round((player.aim * 180) / Math.PI);
    return `AIM ${deg}\u00b0  FUEL ${this.fuelText()}`;
  }

  private drawTexts(): void {
    const state = this.session.state;
    const banner = this.bannerText;
    const sub = this.bannerSub;
    const toast = this.toastText;
    const hint = this.hintText;
    const readout = this.readoutText;
    if (!banner || !sub || !toast || !hint || !readout) return;

    const b = this.bannerState();
    if (b.visible) {
      const title =
        state.phase === "pick"
          ? "TANK COMBAT"
          : state.endless
            ? `ENDLESS ${state.wave - CAMPAIGN_LEVELS}`
            : `LEVEL ${state.wave}`;
      banner
        .setText(title)
        .setAlpha(b.alpha)
        .setPosition(b.x + b.w / 2, b.y + 14);
      sub
        .setText(state.phase === "pick" ? "PICK A TANK TO ROLL OUT" : "ROLL OUT\u2026")
        .setAlpha(b.alpha)
        .setPosition(b.x + b.w / 2, b.y + 40);
    } else {
      banner.setAlpha(0);
      sub.setAlpha(0);
    }

    const t = this.toastState();
    toast
      .setText(t.label)
      .setAlpha(t.visible ? t.alpha : 0)
      .setPosition(t.x + t.w / 2, t.y + t.h / 2);

    const hud = this.hudMetrics();
    const textY = hud.by + Math.floor(hud.wellH / 2);
    hint
      .setText(this.fitLabel(hud.hint, hud.hintW))
      .setPosition(hud.x + 13, textY)
      .setAlpha(1);
    readout
      .setText(this.fitLabel(hud.readout, hud.readW))
      .setPosition(hud.x + hud.w - 13, textY)
      .setAlpha(1);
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

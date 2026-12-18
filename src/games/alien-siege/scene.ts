/*
 * Phaser battlefield for Alien Siege. All rules live in logic.ts and all
 * campaign state in session.ts; this file draws the 64x44 world, drives the
 * camera and turns pointer, keyboard and touch-pad input into player actions.
 * Rendering goes through the shared pixel kit: stamped unit sprites, beveled
 * building blocks, segmented meters and stepped telegraphs (no alpha tints).
 */
import Phaser from "phaser";
import { createAudioContext } from "../../core/audio/unlock";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  ditherFill,
  ditherPolygon,
  fillPolygon,
  hex,
  patternTexture,
  pixelEllipse,
  pixelEllipseOutline,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  snapToPalette,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import {
  BUILD_IDS,
  DEFENSE_IDS,
  DEFS,
  DIFFICULTY,
  MH,
  MW,
  POWERS,
  PRIORITIES,
  RESEARCH,
  TS,
  WAVE_KINDS,
  type Entity,
  type EntityDef,
  type GameState,
  type PlayerAction,
  type ResourceKey,
  RESOURCE_KEYS,
  RESOURCE_LABEL,
  availablePower,
  availableUnit,
  bestProducer,
  canPlaceBuilding,
  myResources,
  nextHint,
  objectiveText,
  researchState,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { AlienSiegeSession, type AlienSiegeResult } from "./session";

const C = cartridge("alien-siege");

/* Cartridge identity plus the VGA steps the night siege arena is built from. */
const COL = {
  field: C.field,
  fieldDeep: C.fieldDeep,
  surface: C.surface,
  surfaceDeep: C.surfaceDeep,
  ink: C.ink,
  paper: C.paper,
  accent: C.accent,
  rival: C.rival,
  danger: C.danger,
  reward: C.reward,
  prop: C.prop,
  text: C.text,
  water: VGA.navy,
  waterLight: VGA.blue,
  rock: MIX.inkMuted,
  rockLight: VGA.gray,
  grid: MIX.deepNavy,
  alien: C.rival,
  alienDeep: MIX.deepPurple,
  boss: VGA.yellow,
} as const;

const humanColor = (owner: number): number => (owner === 1 ? VGA.cyan : C.accent);
const humanDeep = (owner: number): number => (owner === 1 ? MIX.deepTeal : MIX.deepGreen);

const COLOR_RES: Record<ResourceKey, number> = {
  e: VGA.yellow,
  m: VGA.silver,
  c: VGA.lime,
  f: MIX.brown,
  b: VGA.magenta,
  d: VGA.cyan,
};

/* Character-grid stamps keep every unit shape-coded per side and class. */
const STAMP_INF: readonly string[] = [
  "..A..",
  ".AAA.",
  ".AWA.",
  "..A..",
  ".AAA.",
  "..A..",
  ".A.A.",
];
const STAMP_VEH: readonly string[] = [
  ".AAAAAAA.",
  "AAAAAAAAA",
  "AAWWAAAAA",
  "AAAAAAAAA",
  ".DDDDDDD.",
  ".D.D.D.D.",
];
const STAMP_NAV: readonly string[] = [
  "....A....",
  "..AAAAA..",
  ".AAAAAAA.",
  "AAAAAAAAA",
  ".DDDDDDD.",
];
const STAMP_AIR: readonly string[] = [
  "....A....",
  "...AAA...",
  "..AAAAA..",
  "AAAAAAAAA",
  ".AA...AA.",
  "...A.A...",
];
const STAMP_ROB: readonly string[] = [
  ".AAAAA.",
  ".AWAWA.",
  ".AAAAA.",
  "..AAA..",
  ".A...A.",
];
const STAMP_ALIEN_GROUND: readonly string[] = [
  "A.A...A.A",
  ".A.A.A.A.",
  "..AAAAA..",
  ".AAWAWAA.",
  "..AAAAA..",
  ".A.A.A.A.",
];
const STAMP_ALIEN_SEA: readonly string[] = [
  "...AAA...",
  ".AAAAAAA.",
  "AAAAAAAAA",
  ".AA.AA.AA",
];
const STAMP_ALIEN_AIR: readonly string[] = [
  "A.......A",
  ".AA...AA.",
  "..AAAAA..",
  "...AAA...",
  "..A.A.A..",
];

const stampPalette = (main: number, deep: number): Record<string, number> => ({
  A: main,
  D: deep,
  W: VGA.white,
});

function stampRows(e: Entity, d: EntityDef): readonly string[] {
  if (e.tm === "h") {
    if (d.cl === "inf") return STAMP_INF;
    if (d.cl === "veh") return STAMP_VEH;
    if (d.cl === "nav") return STAMP_NAV;
    if (d.cl === "air") return STAMP_AIR;
    return STAMP_ROB;
  }
  return d.d === "s" ? STAMP_ALIEN_SEA : d.d === "a" ? STAMP_ALIEN_AIR : STAMP_ALIEN_GROUND;
}

export type MenuKind = "build" | "defense" | "units" | "research" | "powers";

export interface AlienSiegeSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
  onMenu: (kind: MenuKind) => void;
  onLevels: () => void;
}

interface DragState {
  mode: "box" | "pan";
  sx: number;
  sy: number;
  x: number;
  y: number;
  wx: number;
  wy: number;
  moved: boolean;
  additive: boolean;
}

const fmt = (n: number): string => {
  const v = Math.floor(n);
  if (Math.abs(v) >= 100000) return `${(v / 1000).toFixed(0)}k`;
  if (Math.abs(v) >= 10000) return `${(v / 1000).toFixed(1)}k`;
  return String(v);
};

const resourceLine = (r: Record<ResourceKey, number>): string =>
  RESOURCE_KEYS.map((k) => `${RESOURCE_LABEL[k][0]} ${fmt(r[k])}`).join("  ");

const costLine = (cost: Partial<Record<ResourceKey, number>>): string =>
  RESOURCE_KEYS.filter((k) => (cost[k] ?? 0) > 0)
    .map((k) => `${k.toUpperCase()}${cost[k]}`)
    .join(" ") || "free";

export class AlienSiegeScene extends Phaser.Scene {
  readonly session: AlienSiegeSession;
  private readonly shell: GameShell;
  private readonly hooks: AlienSiegeSceneHooks;

  private terrain: Phaser.GameObjects.Image | null = null;
  private terrainKey = "";
  private miniImage: Phaser.GameObjects.Image | null = null;
  private miniKey = "";

  private entityLayer!: Phaser.GameObjects.Graphics;
  private fxLayer!: Phaser.GameObjects.Graphics;
  private miniDots!: Phaser.GameObjects.Graphics;
  private uiGraphics!: Phaser.GameObjects.Graphics;

  private resTexts = new Map<ResourceKey, Phaser.GameObjects.Text>();
  private hintText!: Phaser.GameObjects.Text;
  private missionText!: Phaser.GameObjects.Text;
  private waveText!: Phaser.GameObjects.Text;
  private toastText!: Phaser.GameObjects.Text;
  private selectText!: Phaser.GameObjects.Text;
  private speedText!: Phaser.GameObjects.Text;
  private baseText!: Phaser.GameObjects.Text;

  private selection = new Set<number>();
  private groups: Record<string, number[]> = {};
  private placing: string | null = null;
  private commandMode: "" | "amove" | "patrol" | "rally" | `power:${string}` = "";
  private drag: DragState | null = null;
  private pointerWorld = { x: 0, y: 0 };
  private lastClick = { id: 0, at: 0 };
  private lastTap = { at: 0, x: 0, y: 0 };
  private toastUntil = 0;
  private hintUntil = 0;
  private uiSignature = "";
  private spaceHeld = false;
  private resultShown = false;
  private hudClock = 0;
  private miniClock = 0;
  private miniRect = { x: 0, y: 0, w: 128, h: 88 };
  private moveKeys: Record<string, Phaser.Input.Keyboard.Key> | null = null;
  private pingColor: number = VGA.white;
  private pingAt = 0;
  private pingPos = { x: 0, y: 0 };
  private audio: AudioContext | null = null;
  private audioOn = true;
  private readonly lastSound: Record<string, number> = {};
  private lastMessageId = 0;

  constructor(shell: GameShell, hooks: AlienSiegeSceneHooks) {
    super("alien-siege");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new AlienSiegeSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.handleResult(result),
    });
  }

  /* ------------------------------- lifecycle ------------------------------- */

  create(): void {
    this.cameras.main.setBackgroundColor(COL.fieldDeep);
    this.add
      .tileSprite(0, 0, MW * TS, MH * TS, patternTexture(this, "as-night-field", COL.field, COL.fieldDeep, DITHER.check25, 4))
      .setOrigin(0, 0)
      .setDepth(-1);
    this.entityLayer = this.add.graphics().setDepth(20);
    this.fxLayer = this.add.graphics().setDepth(30);
    this.miniDots = this.add.graphics().setDepth(102).setScrollFactor(0);
    this.uiGraphics = this.add.graphics().setDepth(100).setScrollFactor(0);
    this.createTexts();
    this.layoutUi();
    this.loadLevel(this.session.levelIndex);
    this.bindInput();
    this.scale.on("resize", this.onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.cleanup());
    this.updateHud();
  }

  update(_time: number, delta: number): void {
    this.pollPad();
    this.panCamera(delta);
    if (!this.isFrozen()) {
      if (this.session.online) this.session.online.update();
      else this.session.step(delta / 1000);
    }
    this.drawEntities();
    this.drawFx();
    this.checkMessageSound();
    this.miniClock += delta;
    if (this.miniClock > 90) {
      this.miniClock = 0;
      this.drawMini();
    }
    this.hudClock += delta;
    if (this.hudClock > 220) {
      this.hudClock = 0;
      this.refreshUi();
      this.updateHud();
    }
    if (this.toastText.visible && this.time.now > this.toastUntil) this.toastText.setVisible(false);
    if (this.hintText.visible && this.hintUntil && this.time.now > this.hintUntil) {
      this.hintText.setVisible(false);
      this.hintUntil = 0;
    }
  }

  setPaused(paused: boolean): void {
    this.session.paused = paused;
  }

  toggleSound(): boolean {
    this.audioOn = !this.audioOn;
    return this.audioOn;
  }

  get soundOn(): boolean {
    return this.audioOn;
  }

  private sfx(kind: "shot" | "boom" | "alert" | "ui"): void {
    if (!this.audioOn) return;
    const now = performance.now();
    const limits: Record<string, number> = { shot: 90, boom: 130, alert: 700, ui: 40 };
    if (now - (this.lastSound[kind] ?? 0) < (limits[kind] ?? 80)) return;
    this.lastSound[kind] = now;
    try {
      if (!this.audio) this.audio = createAudioContext();
      if (!this.audio) return;
      if (this.audio.state === "suspended") void this.audio.resume();
      const osc = this.audio.createOscillator();
      const gain = this.audio.createGain();
      const t = this.audio.currentTime;
      const spec: Record<string, [number, number, OscillatorType, number]> = {
        shot: [520, 0.05, "square", 0.012],
        boom: [120, 0.2, "sawtooth", 0.035],
        alert: [660, 0.3, "triangle", 0.05],
        ui: [880, 0.05, "sine", 0.03],
      };
      const [freq, dur, type, volume] = spec[kind]!;
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      if (kind === "boom") osc.frequency.exponentialRampToValueAtTime(40, t + dur);
      else if (kind === "shot") osc.frequency.exponentialRampToValueAtTime(260, t + dur);
      gain.gain.setValueAtTime(volume, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain);
      gain.connect(this.audio.destination);
      osc.start(t);
      osc.stop(t + dur);
    } catch {
      /* audio unavailable or blocked */
    }
  }

  private checkMessageSound(): void {
    const S = this.state;
    if (!S || S.msg.id === this.lastMessageId) return;
    this.lastMessageId = S.msg.id;
    if (/Wave|attack|incoming|Airstrike|destroyed/i.test(S.msg.text)) this.sfx("alert");
    if (S.over) this.sfx(S.over === "win" ? "alert" : "boom");
  }

  restartLevel(): void {
    if (this.session.online) return;
    this.shell.hideDialog("result");
    this.resultShown = false;
    this.loadLevel(this.session.levelIndex);
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    if (this.session.online) return;
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.resultShown = false;
    this.session.newGame();
    this.loadLevel(this.session.levelIndex);
  }

  nextLevel(): void {
    if (this.session.online) return;
    this.shell.hideDialog("result");
    this.resultShown = false;
    this.loadLevel(this.session.levelIndex + 1);
  }

  prevLevel(): void {
    if (this.session.online) return;
    this.shell.hideDialog("result");
    this.resultShown = false;
    this.loadLevel(Math.max(1, this.session.levelIndex - 1));
  }

  /** Host pressed Start in the room lobby. */
  startRoom(): void {
    this.shell.hideDialog("result");
    this.resultShown = false;
    this.updateHud();
  }

  loadLevel(index: number): void {
    if (!this.session.online) this.session.start(Math.max(1, Math.floor(Number(index) || 1)));
    this.selection.clear();
    this.placing = null;
    this.commandMode = "";
    this.drag = null;
    this.uiSignature = "";
    this.buildTerrain();
    this.layoutUi();
    this.centerOnBase();
    this.refreshUi();
    this.updateHud();
    if (!this.session.online) this.showToast(`Level ${this.session.levelIndex}: ${this.session.levelName}`);
  }

  /** Loads a level for practice; progress, stars and best scores are never saved. */
  cheatJump(index: number): void {
    if (this.session.online) return;
    this.shell.hideDialog("result");
    this.resultShown = false;
    this.loadLevel(index);
    const S = this.session.state;
    if (S) S.cheated = 1;
    this.updateHud();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    const online = Boolean(session.online);
    return {
      level: session.levelIndex,
      disabled: online,
      hint: online
        ? "Cheats are disabled in a room."
        : `Levels 1-${CAMPAIGN_LEVELS}, 101+ endless. Jumps are practice runs.`,
      select: (level) => this.cheatJump(level),
      next: () => this.cheatJump(session.levelIndex + 1),
      prev: () => this.cheatJump(session.levelIndex - 1),
    };
  }

  /* -------------------------------- getters -------------------------------- */

  get state(): GameState | null {
    return this.session.state;
  }

  get levelIndex(): number {
    return this.session.levelIndex;
  }

  /* ------------------------- commands from dialogs ------------------------- */

  beginPlacement(id: string): void {
    this.placing = id;
    this.commandMode = "";
    this.showToast(`Place ${DEFS[id]?.n ?? id}: click the map (Shift keeps placing)`);
    this.refreshUi();
  }

  queueUnit(id: string): void {
    const S = this.state;
    if (!S) return;
    const why = availableUnit(S, id, 0);
    if (why) {
      this.showToast(why);
      return;
    }
    const producer = bestProducer(S, id, 0);
    if (!producer) return;
    this.session.apply({ t: "prod", b: producer.id, u: id });
    this.showToast(`Training ${DEFS[id]?.n ?? id} at ${DEFS[producer.t]!.n}`);
    this.refreshUi();
  }

  startResearch(id: string): void {
    this.session.apply({ t: "rsch", c: id });
    this.refreshUi();
  }

  activatePower(id: string): void {
    const S = this.state;
    if (!S) return;
    const power = POWERS[id];
    if (!power) return;
    const why = availablePower(S, id, 0);
    if (why) {
      this.showToast(why);
      return;
    }
    if (power.target) this.beginMode(`power:${id}`);
    else {
      this.session.apply({ t: "power", p: id });
      this.refreshUi();
    }
  }

  cheat(code: string): void {
    if (this.session.online) return;
    this.session.cheat(code);
    this.updateHud();
  }

  /* --------------------------------- input --------------------------------- */

  private bindInput(): void {
    this.input.mouse?.disableContextMenu();
    this.moveKeys = this.input.keyboard?.addKeys("W,A,S,D,UP,DOWN,LEFT,RIGHT") as Record<string, Phaser.Input.Keyboard.Key> | null;
    this.input.on("pointerdown", this.onPointerDown, this);
    this.input.on("pointermove", this.onPointerMove, this);
    this.input.on("pointerup", this.onPointerUp, this);
    this.input.on("wheel", this.onWheel, this);
    this.input.keyboard?.on("keydown", this.onKeyDown, this);
    this.input.keyboard?.on("keyup", this.onKeyUp, this);
    document.addEventListener("visibilitychange", this.onVisibility);
  }

  private cleanup(): void {
    this.scale.off("resize", this.onResize, this);
    this.input.off("pointerdown", this.onPointerDown, this);
    this.input.off("pointermove", this.onPointerMove, this);
    this.input.off("pointerup", this.onPointerUp, this);
    this.input.off("wheel", this.onWheel, this);
    this.input.keyboard?.off("keydown", this.onKeyDown, this);
    this.input.keyboard?.off("keyup", this.onKeyUp, this);
    document.removeEventListener("visibilitychange", this.onVisibility);
    this.terrain?.destroy();
    this.miniImage?.destroy();
    if (this.terrainKey) this.textures.remove(this.terrainKey);
    if (this.miniKey) this.textures.remove(this.miniKey);
  }

  private readonly onVisibility = (): void => {
    if (document.hidden && !this.session.over) this.shell.setPaused(true);
  };

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen();
  }

  private worldPoint(pointer: Phaser.Input.Pointer): { x: number; y: number } {
    return this.cameras.main.getWorldPoint(pointer.x, pointer.y);
  }

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    const S = this.state;
    if (!S) return;
    if (pointer.button === 0 && this.hitMini(pointer.x, pointer.y)) {
      this.centerFromMini(pointer.x, pointer.y);
      return;
    }
    if (this.isFrozen()) return;
    const world = this.worldPoint(pointer);
    this.pointerWorld = world;
    if (pointer.button === 2) {
      if (this.placing || this.commandMode) {
        this.placing = null;
        this.commandMode = "";
        this.refreshUi();
        return;
      }
      this.issueCommand(world.x, world.y);
      return;
    }
    if (pointer.button !== 0) {
      this.drag = { mode: "pan", sx: pointer.x, sy: pointer.y, x: pointer.x, y: pointer.y, wx: world.x, wy: world.y, moved: false, additive: false };
      return;
    }
    if (this.placing) {
      this.tryPlace(world.x, world.y, pointer.event instanceof MouseEvent && pointer.event.shiftKey);
      return;
    }
    if (this.commandMode) {
      this.executeMode(world.x, world.y);
      return;
    }
    this.drag = {
      mode: this.spaceHeld ? "pan" : "box",
      sx: pointer.x,
      sy: pointer.y,
      x: pointer.x,
      y: pointer.y,
      wx: world.x,
      wy: world.y,
      moved: false,
      additive: pointer.event instanceof MouseEvent && pointer.event.shiftKey,
    };
  }

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    const world = this.worldPoint(pointer);
    this.pointerWorld = world;
    const drag = this.drag;
    if (!drag) return;
    drag.x = pointer.x;
    drag.y = pointer.y;
    if (Math.hypot(pointer.x - drag.sx, pointer.y - drag.sy) > 8) drag.moved = true;
    if (drag.mode === "pan" && pointer.isDown) {
      const cam = this.cameras.main;
      cam.scrollX -= (pointer.x - pointer.prevPosition.x) / cam.zoom;
      cam.scrollY -= (pointer.y - pointer.prevPosition.y) / cam.zoom;
    } else if (drag.mode === "box") {
      this.drawUi();
    }
  }

  private onPointerUp(pointer: Phaser.Input.Pointer): void {
    const drag = this.drag;
    this.drag = null;
    if (!drag || !this.state) return;
    if (drag.mode === "pan") return;
    const world = this.worldPoint(pointer);
    if (drag.moved) {
      this.boxSelect(drag.wx, drag.wy, world.x, world.y, drag.additive);
      this.refreshUi();
      return;
    }
    this.clickSelect(world.x, world.y, drag.additive, pointer);
  }

  private onWheel(pointer: Phaser.Input.Pointer, _over: unknown, _dx: number, dy: number): void {
    const cam = this.cameras.main;
    const before = cam.getWorldPoint(pointer.x, pointer.y);
    const minZoom = Math.max(this.scale.width / (MW * TS), this.scale.height / (MH * TS));
    cam.setZoom(Phaser.Math.Clamp(cam.zoom * (dy < 0 ? 1.12 : 1 / 1.12), minZoom, 1.8));
    const after = cam.getWorldPoint(pointer.x, pointer.y);
    cam.scrollX += before.x - after.x;
    cam.scrollY += before.y - after.y;
  }

  private onKeyDown(event: KeyboardEvent): void {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (event.code === "Space") this.spaceHeld = true;
    if (this.isFrozen() && event.code !== "Escape") return;
    if (event.ctrlKey || event.metaKey) {
      if (event.code === "KeyA") {
        event.preventDefault();
        this.selectAllArmy();
      } else if (/^Digit[1-9]$/.test(event.code)) {
        event.preventDefault();
        this.groups[event.code.slice(5)] = [...this.selection];
      }
      return;
    }
    if (/^Digit[1-9]$/.test(event.code)) {
      const group = this.groups[event.code.slice(5)];
      if (group) {
        this.selection = new Set(group.filter((id) => this.state?.byid.get(id) && !this.state.byid.get(id)?.dead));
        this.refreshUi();
      }
      return;
    }
    switch (event.code) {
      case "KeyB":
        this.hooks.onMenu("build");
        break;
      case "KeyT":
        this.hooks.onMenu("defense");
        break;
      case "KeyU":
        this.hooks.onMenu("units");
        break;
      case "KeyR":
        this.hooks.onMenu("research");
        break;
      case "KeyG":
        this.hooks.onMenu("powers");
        break;
      case "KeyQ":
        this.beginMode("amove");
        break;
      case "KeyV":
        this.beginMode("patrol");
        break;
      case "KeyX":
        this.applySelectionOrder("stop");
        break;
      case "KeyH":
        this.applySelectionOrder("hold");
        break;
      case "KeyE":
        this.useSelectedAbility();
        break;
      case "KeyZ":
        this.unloadSelected();
        break;
      case "KeyF":
        this.centerOnBase();
        break;
      case "KeyI":
        this.showHint();
        break;
      case "Escape":
        if (this.placing || this.commandMode) {
          this.placing = null;
          this.commandMode = "";
          this.refreshUi();
        } else {
          this.selection.clear();
          this.refreshUi();
        }
        break;
      default:
        break;
    }
  }

  private onKeyUp(event: KeyboardEvent): void {
    if (event.code === "Space") this.spaceHeld = false;
  }

  private pollPad(): void {
    if (this.isFrozen()) return;
    const held = (control: string): boolean => this.shell.isControlDown(0, control);
    const press = (control: string): boolean => this.shell.consumePress(0, control);
    if (held("up")) this.panBy(0, -1);
    if (held("down")) this.panBy(0, 1);
    if (held("left")) this.panBy(-1, 0);
    if (held("right")) this.panBy(1, 0);
    if (press("menu")) this.hooks.onMenu("build");
    if (press("units")) this.hooks.onMenu("units");
    if (press("army")) this.selectAllArmy();
    if (press("attack")) this.beginMode("amove");
    if (press("stop")) this.applySelectionOrder("stop");
    if (press("power")) this.hooks.onMenu("powers");
    if (press("hint")) this.showHint();
  }

  private panCamera(_delta: number): void {
    const keys = this.moveKeys;
    if (!keys) return;
    let dx = 0;
    let dy = 0;
    if (keys.A?.isDown || keys.LEFT?.isDown) dx -= 1;
    if (keys.D?.isDown || keys.RIGHT?.isDown) dx += 1;
    if (keys.W?.isDown || keys.UP?.isDown) dy -= 1;
    if (keys.S?.isDown || keys.DOWN?.isDown) dy += 1;
    if (dx || dy) this.panBy(dx, dy);
  }

  private panBy(dx: number, dy: number, amount = 12): void {
    const cam = this.cameras.main;
    cam.scrollX += (dx * amount) / cam.zoom;
    cam.scrollY += (dy * amount) / cam.zoom;
  }

  /* ------------------------------ selection -------------------------------- */

  private pickAt(wx: number, wy: number): Entity | null {
    const S = this.state;
    if (!S) return null;
    let best: Entity | null = null;
    let bestDist = 1e9;
    for (const e of S.ents) {
      if (e.k !== "u" || e.dead || e.inside) continue;
      const d = DEFS[e.t]!;
      const dd = Math.hypot(wx - e.x, wy - e.y) - (d.d === "a" ? 40 : 0);
      if (dd <= d.z + 8 && dd < bestDist) {
        bestDist = dd;
        best = e;
      }
    }
    if (best) return best;
    for (const e of S.ents) {
      if (e.k === "b" && !e.dead && Math.abs(wx - e.x) <= DEFS[e.t]!.z && Math.abs(wy - e.y) <= DEFS[e.t]!.z) return e;
    }
    return null;
  }

  private canCommand(e: Entity): boolean {
    const S = this.state;
    return Boolean(S) && e.tm === "h" && !e.dead && (S!.shared || e.o === 0);
  }

  private clickSelect(wx: number, wy: number, additive: boolean, pointer: Phaser.Input.Pointer): void {
    const hit = this.pickAt(wx, wy);
    const now = this.time.now;
    const touch = pointer.wasTouch;
    if (!hit) {
      if (touch && now - this.lastTap.at < 350 && Math.hypot(wx - this.lastTap.x, wy - this.lastTap.y) < 30) {
        this.issueCommand(wx, wy);
        this.lastTap = { at: 0, x: 0, y: 0 };
        return;
      }
      if (!additive) this.selection.clear();
      this.lastTap = { at: now, x: wx, y: wy };
      this.refreshUi();
      return;
    }
    if (hit.k === "u" && this.canCommand(hit) && this.lastClick.id === hit.id && now - this.lastClick.at < 380) {
      const cam = this.cameras.main;
      const view = cam.worldView;
      for (const e of this.state?.ents ?? []) {
        if (e.t === hit.t && this.canCommand(e) && !e.inside && e.x > view.x && e.x < view.right && e.y > view.y && e.y < view.bottom) {
          this.selection.add(e.id);
        }
      }
    } else if (touch && now - this.lastTap.at < 350 && Math.hypot(wx - this.lastTap.x, wy - this.lastTap.y) < 30) {
      this.issueCommand(wx, wy);
      this.lastTap = { at: 0, x: 0, y: 0 };
      this.lastClick = { id: 0, at: 0 };
      this.refreshUi();
      return;
    } else {
      if (!additive) this.selection.clear();
      this.selection.add(hit.id);
    }
    this.lastClick = { id: hit.id, at: now };
    this.lastTap = { at: now, x: wx, y: wy };
    this.refreshUi();
  }

  private boxSelect(x0: number, y0: number, x1: number, y1: number, additive: boolean): void {
    const S = this.state;
    if (!S) return;
    const xa = Math.min(x0, x1);
    const xb = Math.max(x0, x1);
    const ya = Math.min(y0, y1);
    const yb = Math.max(y0, y1);
    const inBox = (e: Entity): boolean => e.x >= xa && e.x <= xb && e.y >= ya && e.y <= yb;
    const units = S.ents.filter((e) => e.k === "u" && this.canCommand(e) && !e.inside && inBox(e));
    if (!additive) this.selection.clear();
    if (units.length) units.forEach((e) => this.selection.add(e.id));
    else {
      const building = S.ents.find((e) => e.k === "b" && this.canCommand(e) && inBox(e));
      if (building) this.selection.add(building.id);
    }
  }

  private selectedEntities(): Entity[] {
    const S = this.state;
    if (!S) return [];
    const out: Entity[] = [];
    for (const id of this.selection) {
      const e = S.byid.get(id);
      if (e && !e.dead) out.push(e);
    }
    return out;
  }

  private selectedUnits(): Entity[] {
    return this.selectedEntities().filter((e) => e.k === "u" && this.canCommand(e) && !e.inside);
  }

  selectAllArmy(): void {
    const S = this.state;
    if (!S) return;
    this.selection = new Set(
      S.ents.filter((e) => e.k === "u" && this.canCommand(e) && !e.inside && DEFS[e.t]!.dmg > 0).map((e) => e.id),
    );
    this.refreshUi();
  }

  private issueCommand(wx: number, wy: number): void {
    const S = this.state;
    if (!S) return;
    const units = this.selectedUnits();
    if (!units.length) return;
    const hit = this.pickAt(wx, wy);
    let order: PlayerAction["o"];
    if (hit && hit.tm === "a") order = { k: "atk", id: hit.id };
    else if (hit && hit.tm === "h" && DEFS[hit.t]!.cap && !this.selection.has(hit.id) && units.some((e) => DEFS[e.t]!.cl === "inf")) {
      order = { k: "board", id: hit.id };
    } else {
      order = { k: "move", x: wx, y: wy };
    }
    this.session.apply({ t: "order", ids: units.map((e) => e.id), o: order });
    this.pingsPush(wx, wy, order.k === "atk" ? VGA.red : VGA.white);
    this.sfx("ui");
    this.commandMode = "";
    this.refreshUi();
  }

  private pingsPush(x: number, y: number, c: number): void {
    this.pingColor = c;
    this.pingAt = this.time.now;
    this.pingPos = { x, y };
  }

  private beginMode(mode: "amove" | "patrol" | "rally" | `power:${string}`): void {
    if ((mode === "amove" || mode === "patrol") && !this.selectedUnits().length) return;
    this.commandMode = mode;
    this.placing = null;
    this.showToast(
      mode === "amove"
        ? "Attack-move: tap the destination"
        : mode === "patrol"
          ? "Patrol: tap the destination"
          : mode === "rally"
            ? "Rally: tap a location"
            : "Select the target location",
    );
    this.refreshUi();
  }

  private executeMode(wx: number, wy: number): void {
    const mode = this.commandMode;
    if (!mode) return;
    if (mode === "amove" || mode === "patrol") {
      const units = this.selectedUnits();
      this.session.apply({ t: "order", ids: units.map((e) => e.id), o: { k: mode, x: wx, y: wy } });
      this.pingsPush(wx, wy, VGA.yellow);
    } else if (mode === "rally") {
      const target = this.selectedEntities()[0];
      if (target) this.session.apply({ t: "rally", b: target.id, x: Math.round(wx), y: Math.round(wy) });
    } else if (mode.startsWith("power:")) {
      this.session.apply({ t: "power", p: mode.slice(6), x: Math.round(wx), y: Math.round(wy) });
    }
    this.commandMode = "";
    this.refreshUi();
  }

  private tryPlace(wx: number, wy: number, keep: boolean): void {
    const S = this.state;
    const def = this.placing ? DEFS[this.placing] : null;
    if (!S || !def || !this.placing) return;
    const ox = Math.round(wx / TS - (def.sz ?? 0) / 2);
    const oy = Math.round(wy / TS - (def.sz ?? 0) / 2);
    if (canPlaceBuilding(S, def, ox, oy, 0) && this.canAfford(def.c)) {
      this.session.apply({ t: "build", k: this.placing, x: ox, y: oy });
      this.sfx("ui");
      if (!keep && this.placing !== "wl") this.placing = null;
      this.refreshUi();
    } else {
      this.showToast(this.canAfford(def.c) ? "Invalid location" : "Not enough resources");
    }
  }

  private canAfford(cost: Partial<Record<ResourceKey, number>>): boolean {
    const S = this.state;
    if (!S) return false;
    if (S.cheats.inf) return true;
    const res = myResources(S, 0);
    return RESOURCE_KEYS.every((k) => res[k] >= (cost[k] ?? 0));
  }

  private applySelectionOrder(kind: string): void {
    const units = this.selectedUnits();
    if (!units.length) return;
    this.session.apply({ t: "order", ids: units.map((e) => e.id), o: { k: kind } });
    this.refreshUi();
  }

  private useSelectedAbility(): void {
    const units = this.selectedUnits().filter((e) => DEFS[e.t]!.ab);
    if (!units.length) return;
    this.session.apply({ t: "abil", ids: units.map((e) => e.id) });
    this.refreshUi();
  }

  private unloadSelected(): void {
    const targets = this.selectedEntities();
    if (!targets.length) return;
    this.session.apply({ t: "unload", ids: targets.map((e) => e.id) });
    this.refreshUi();
  }

  /* ------------------------------ drawer commands --------------------------- */

  /** Contextual commands surfaced by the shared actions drawer. */
  commandItems(): Array<{ label: string; action: string; enabled: boolean }> {
    const S = this.state;
    const items: Array<{ label: string; action: string; enabled: boolean }> = [];
    const push = (label: string, action: string, enabled = true): void => {
      items.push({ label, action, enabled });
    };

    const hasUnits = this.selectedUnits().length > 0;
    push("Army", "army");
    push("Hint", "hint");
    if (hasUnits) {
      push("Stop", "ord:stop");
      push("Hold", "ord:hold");
      push("A-Move", "mode:amove");
      push("Patrol", "mode:patrol");
      if (this.selectedUnits().some((e) => DEFS[e.t]!.ab)) push("Ability", "abil");
      if (this.selectedEntities().some((e) => (e.cargo?.length ?? 0) > 0)) push("Unload", "unload");
    }
    const single = this.selectedEntities().length === 1 ? this.selectedEntities()[0] : null;
    if (single && single.k === "b") {
      const d = DEFS[single.t]!;
      if (d.pr) push("Rally", "mode:rally");
      if ((d.dmg || d.inc || d.pr) && single.lv < 2) push("Upgrade", "upgrade");
      if (d.dmg && !d.cap) push(`Target: ${PRIORITIES[single.pri ?? 0]}`, "priority");
      if (single.t !== "hq" && single.t !== S?.ms.prot) push("Sell", "sell");
      if ((single.cargo?.length ?? 0) > 0) push("Unload", "unload");
    }
    return items;
  }

  /** Runs a command emitted by the shared actions drawer. */
  runCommand(action: string): void {
    this.sfx("ui");
    if (action.startsWith("ord:")) {
      this.applySelectionOrder(action.slice(4));
      return;
    }
    if (action.startsWith("mode:")) {
      const mode = action.slice(5);
      if (mode === "amove" || mode === "patrol" || mode === "rally") this.beginMode(mode);
      return;
    }
    switch (action) {
      case "army":
        this.selectAllArmy();
        break;
      case "hint":
        this.showHint();
        break;
      case "abil":
        this.useSelectedAbility();
        break;
      case "unload":
        this.unloadSelected();
        break;
      case "upgrade": {
        const single = this.selectedEntities()[0];
        if (single) this.session.apply({ t: "upg", id: single.id });
        this.refreshUi();
        break;
      }
      case "sell": {
        const single = this.selectedEntities()[0];
        if (single) this.session.apply({ t: "sell", id: single.id });
        this.selection.clear();
        this.refreshUi();
        break;
      }
      case "priority": {
        const single = this.selectedEntities()[0];
        if (single) this.session.apply({ t: "pri", id: single.id, v: ((single.pri ?? 0) + 1) % 4 });
        this.refreshUi();
        break;
      }
      default:
        break;
    }
  }

  private barHeight(): number {
    return 24;
  }

  private barTop(): number {
    return this.scale.height - this.barHeight();
  }

  /* ------------------------------ dialogs/menu ----------------------------- */

  showHint(): void {
    const S = this.state;
    if (!S) return;
    const hint = nextHint(S, 0) || "No hint: keep expanding, defend every approach and complete the mission.";
    this.hintText.setText(hint).setVisible(true);
    this.hintUntil = this.time.now + 6000;
    this.showToast(hint);
  }

  private showToast(message: string): void {
    this.toastText.setText(message).setVisible(true);
    this.toastUntil = this.time.now + 3200;
  }

  private handleResult(result: AlienSiegeResult): void {
    if (this.resultShown) return;
    this.resultShown = true;
    this.selection.clear();
    this.refreshUi();
    const minutes = Math.floor(result.time / 60);
    const seconds = String(Math.floor(result.time % 60)).padStart(2, "0");
    const lines = [
      `Level ${result.level} - ${result.name}`,
      result.message,
      `Waves ${this.state?.wave.n ?? 0} - Aliens killed ${result.kills} - Units lost ${result.lostUnits} - Buildings lost ${result.lostBuildings}`,
      `Time ${minutes}:${seconds} - Score ${result.score}${result.cheated ? " (cheat: not saved)" : ` - Best ${result.best}`}`,
    ];
    if (result.win) lines.push(`Stars ${"\u2605".repeat(result.stars)}${"\u2606".repeat(3 - result.stars)}`);
    const actions = result.win
      ? [
          { label: "Next level", variant: "primary" as const, onClick: () => this.nextLevel() },
          { label: "Replay", onClick: () => this.restartLevel() },
          { label: "Levels", onClick: () => this.hooks.onLevels() },
        ]
      : [
          { label: "Try again", variant: "primary" as const, onClick: () => this.restartLevel() },
          { label: "Levels", onClick: () => this.hooks.onLevels() },
        ];
    this.shell.showDialog("result", {
      title: result.win ? "Mission complete" : "Mission failed",
      body: lines.join("\n"),
      actions,
    });
  }

  /* --------------------------------- drawing -------------------------------- */

  private buildTerrain(): void {
    const S = this.state;
    if (!S) return;
    if (this.terrain) {
      this.terrain.destroy();
      this.terrain = null;
    }
    if (this.miniImage) {
      this.miniImage.destroy();
      this.miniImage = null;
    }
    if (this.terrainKey) this.textures.remove(this.terrainKey);
    if (this.miniKey) this.textures.remove(this.miniKey);
    this.terrainKey = `as-terrain-${this.levelIndex}`;
    this.miniKey = `as-mini-${this.levelIndex}`;

    // The ground itself is the cached night-field dither tilesprite; this
    // per-level texture only stamps water, rock and the 2px survey grid.
    const g = this.add.graphics();
    const mini = this.add.graphics();
    for (let y = 0; y < MH; y += 1) {
      for (let x = 0; x < MW; x += 1) {
        const tile = S.map.t[y * MW + x] ?? 0;
        const px = x * TS;
        const py = y * TS;
        if (tile === 1) {
          pixelRect(g, px, py, TS, TS, COL.water);
          ditherFill(g, px, py, TS, 10, COL.water, COL.waterLight, DITHER.check25, 2);
          pixelRect(mini, x * 2, y * 2, 2, 2, COL.water);
        } else if (tile === 2) {
          bevelRect(g, px + 1, py + 1, TS - 2, TS - 2, {
            fill: COL.rock,
            light: COL.rockLight,
            dark: VGA.black,
            thickness: 2,
          });
          ditherFill(g, px + 3, py + 3, TS - 6, TS - 6, COL.rock, MIX.deepGray, DITHER.check25, 4);
          pixelRect(mini, x * 2, y * 2, 2, 2, COL.rock);
        } else {
          pixelRect(mini, x * 2, y * 2, 2, 2, COL.fieldDeep);
        }
      }
    }
    for (let x = 0; x <= MW; x += 1) pixelRect(g, x * TS, 0, 1, MH * TS, COL.grid);
    for (let y = 0; y <= MH; y += 1) pixelRect(g, 0, y * TS, MW * TS, 1, COL.grid);
    g.generateTexture(this.terrainKey, MW * TS, MH * TS);
    g.destroy();
    mini.generateTexture(this.miniKey, 128, 88);
    mini.destroy();

    this.terrain = this.add.image(0, 0, this.terrainKey).setOrigin(0, 0).setDepth(0);
    this.miniImage = this.add.image(0, 0, this.miniKey).setOrigin(0, 0).setScrollFactor(0).setDepth(101);
  }

  private drawEntities(): void {
    const S = this.state;
    const g = this.entityLayer;
    g.clear();
    if (!S) return;
    for (const e of S.ents) {
      if (e.dead || e.inside) continue;
      const d = DEFS[e.t]!;
      if (e.k === "b") this.drawBuilding(g, e, d);
      else this.drawUnit(g, e, d);
    }
  }

  private drawBuilding(g: Phaser.GameObjects.Graphics, e: Entity, d: EntityDef): void {
    const size = (d.sz ?? 1) * TS;
    const half = size / 2;
    const left = Math.round(e.x - half);
    const top = Math.round(e.y - half);
    const cx = Math.round(e.x);
    const cy = Math.round(e.y);
    const human = e.tm === "h";
    const main = human ? humanColor(e.o) : COL.alien;
    const deep = human ? humanDeep(e.o) : COL.alienDeep;

    // Stamped footprint shadow instead of an alpha ellipse.
    pixelRect(g, left + 4, Math.round(e.y + half * 0.2), size - 4, 6, VGA.black);

    if (human) {
      // Defender structures are raised OS-9x blocks: bevel, then a dithered roof.
      bevelRect(g, left + 2, top + 2, size - 4, size - 4, {
        fill: deep,
        light: main,
        dark: VGA.black,
        thickness: 2,
      });
      ditherFill(g, left + 6, top + 6, size - 12, size - 12, deep, main, DITHER.check25, 4);
    } else {
      // Alien hives are angular chitin diamonds, never rectangles.
      const pts: Array<[number, number]> = [
        [e.x, top],
        [left + size, e.y],
        [e.x, top + size],
        [left, e.y],
      ];
      fillPolygon(g, pts, deep);
      ditherPolygon(g, pts, main, { rowStep: 6, period: 6, duty: 2 });
      pixelRect(g, cx - 2, top - 4, 4, 6, main);
      pixelRect(g, cx - 2, top + size - 2, 4, 6, main);
      pixelRect(g, left - 4, cy - 2, 6, 4, main);
      pixelRect(g, left + size - 2, cy - 2, 6, 4, main);
    }

    // Barrel: dark under-line then a lighter 2px core.
    if (d.dmg > 0 && !d.cap) {
      pixelLine(g, cx, cy, cx + Math.cos(e.a) * size * 0.55, cy + Math.sin(e.a) * size * 0.55, VGA.black, 3);
      pixelLine(g, cx, cy, cx + Math.cos(e.a) * size * 0.5, cy + Math.sin(e.a) * size * 0.5, main, 2);
    }

    // Role mark stays shape-coded: weapon triangle, economy square,
    // production cross, HQ star.
    if (e.t === "hq") {
      pixelRect(g, cx - 4, cy - 4, 8, 8, VGA.yellow);
      pixelRect(g, cx - 2, cy - 2, 4, 4, deep);
    } else if (d.dmg > 0) {
      fillPolygon(g, [[cx, cy - 5], [cx + 5, cy + 3], [cx - 5, cy + 3]], COL.paper);
    } else if (d.inc) {
      pixelRect(g, cx - 3, cy - 3, 6, 6, COL.paper);
      pixelRect(g, cx - 1, cy - 1, 2, 2, deep);
    } else if (d.pr) {
      pixelRect(g, cx - 5, cy - 1, 10, 2, COL.paper);
      pixelRect(g, cx - 1, cy - 5, 2, 10, COL.paper);
    }

    if (e.prog < 1) {
      const inner = size - 12;
      const built = Math.max(2, inner * Phaser.Math.Clamp(e.prog, 0, 1));
      ditherFill(g, left + 6, top + 6, inner, built, deep, main, DITHER.check50, 4);
      wellRect(g, left + 6, top + size - 10, inner, 6, VGA.black, {
        thickness: 1,
        light: VGA.gray,
        dark: MIX.deepGray,
      });
      const segs = 6;
      const segW = Math.floor((inner - 2) / segs);
      for (let i = 0; i < segs; i += 1) {
        if ((i + 0.5) / segs > e.prog) break;
        pixelRect(g, left + 7 + i * segW, top + size - 9, segW - 1, 4, main);
      }
    }

    if (e.lv) {
      for (let i = 0; i < e.lv; i += 1) pixelRect(g, left + 5 + i * 6, top + 5, 4, 4, VGA.yellow);
    }

    if (this.selection.has(e.id)) {
      pixelRect(g, left, top, size, 2, VGA.white);
      pixelRect(g, left, top + size - 2, size, 2, VGA.white);
      pixelRect(g, left, top, 2, size, VGA.white);
      pixelRect(g, left + size - 2, top, 2, size, VGA.white);
      if (d.r > 0) {
        const range = d.r * (1 + 0.08 * (e.lv || 0));
        pixelEllipseOutline(g, cx, cy, range, range, VGA.white, 1);
      }
      if (e.ra) {
        pixelLine(g, cx, cy, e.ra.x, e.ra.y, VGA.silver, 1);
        fillPolygon(
          g,
          [[e.ra.x, e.ra.y - 6], [e.ra.x + 6, e.ra.y], [e.ra.x, e.ra.y + 6], [e.ra.x - 6, e.ra.y]],
          VGA.silver,
        );
      }
    }
    if (this.selection.has(e.id) || e.hp < e.mh) {
      this.drawHpBar(g, cx, top - 8, Math.max(20, size * 0.8), e);
    }
  }

  private drawUnit(g: Phaser.GameObjects.Graphics, e: Entity, d: (typeof DEFS)[string]): void {
    const human = e.tm === "h";
    const main = human ? humanColor(e.o) : COL.alien;
    const deep = human ? humanDeep(e.o) : COL.alienDeep;
    const z = d.z;
    const air = d.d === "a";
    const lift = air ? 14 : 0;
    const x = Math.round(e.x);
    const y = Math.round(e.y - lift);

    // Flat one-step shadow; aircraft get a smaller, offset pad.
    pixelEllipse(g, x + 2, Math.round(e.y + z * 0.5), z * (air ? 0.7 : 0.9), z * (air ? 0.25 : 0.4), VGA.black);

    // Side shape-code under the stamp: square bracket for defenders,
    // chitin ring for aliens.
    if (!air) {
      if (human) pixelRect(g, x - Math.round(z), Math.round(e.y + z * 0.5), Math.round(z * 2), 1, deep);
      else pixelEllipseOutline(g, x, Math.round(e.y + z * 0.5), z, z * 0.5, deep, 1);
    }

    const scale = Phaser.Math.Clamp(Math.round(z / 5), 1, 4);
    stampSprite(g, stampRows(e, d), stampPalette(main, deep), x, y, scale);

    // Facing tick survives the unrotated stamp.
    pixelLine(g, x, y, x + Math.cos(e.a) * z * 1.3, y + Math.sin(e.a) * z * 1.3, deep, 1);

    if (d.boss) pixelEllipseOutline(g, x, Math.round(e.y + z * 0.5), z * 1.5, z * 0.8, COL.boss, 2);
    if (e.el) pixelEllipseOutline(g, x, Math.round(e.y + z * 0.5), z * 1.2, z * 0.7, COL.boss, 1);
    if ((e.sl !== undefined && e.sl > (this.state?.t ?? 0)) || e.po) {
      pixelEllipseOutline(g, x, Math.round(e.y + z * 0.5), z * 1.35, z * 0.75, e.po ? VGA.lime : VGA.cyan, 1);
    }
    if (this.selection.has(e.id)) {
      pixelEllipseOutline(g, x, Math.round(e.y + z * 0.5), z * 1.15, z * 0.65, VGA.white, 1);
    }
    if (this.selection.has(e.id) || e.hp < e.mh) {
      this.drawHpBar(g, x, y - z - (air ? 14 : 8), Math.max(14, z * 1.6), e);
    }
  }

  private drawHpBar(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, e: Entity): void {
    const frac = Phaser.Math.Clamp(e.hp / Math.max(1, e.mh), 0, 1);
    const width = Math.max(10, Math.round(w));
    const left = Math.round(x - width / 2);
    const top = Math.round(y);
    wellRect(g, left - 1, top - 1, width + 2, 7, VGA.black, {
      thickness: 1,
      light: VGA.gray,
      dark: MIX.deepGray,
    });
    const segs = Math.max(3, Math.min(10, Math.floor(width / 4)));
    const segW = Math.floor((width - 1) / segs);
    const color = frac > 0.5 ? VGA.lime : frac > 0.25 ? VGA.yellow : VGA.red;
    for (let i = 0; i < segs; i += 1) {
      if ((i + 0.5) / segs > frac) break;
      pixelRect(g, left + i * segW + 1, top + 1, segW - 1, 3, color);
    }
  }

  private drawFx(): void {
    const S = this.state;
    const g = this.fxLayer;
    g.clear();
    if (!S) return;

    // Effects step through three hard ages instead of fading alpha.
    for (const f of S.fx) {
      const life = Phaser.Math.Clamp(f.ttl / (f.k === "line" ? 0.12 : 0.35), 0, 1);
      const step = life > 0.66 ? 2 : life > 0.33 ? 1 : 0;
      const color = snapToPalette(f.c);
      if (f.k === "line" && f.x2 !== undefined && f.y2 !== undefined) {
        pixelLine(g, f.x, f.y, f.x2, f.y2, step > 0 ? color : MIX.inkMuted, step + 1);
      } else if (f.k === "ring" || f.k === "boom") {
        const r = (f.r ?? 20) * (0.6 + step * 0.32);
        pixelEllipseOutline(g, f.x, f.y, r, r * 0.72, color, step + 1);
      } else if (f.k === "spark") {
        const size = 2 + step;
        pixelRect(g, Math.round(f.x - size / 2), Math.round(f.y - size / 2), size, size, color);
      }
    }

    // Recent command ping: three stepped rings, no fade.
    if (this.pingAt && this.time.now - this.pingAt < 500) {
      const age = (this.time.now - this.pingAt) / 500;
      const step = age < 0.33 ? 3 : age < 0.66 ? 2 : 1;
      pixelEllipseOutline(g, this.pingPos.x, this.pingPos.y, 8 + step * 6, 5 + step * 4, this.pingColor, 2);
    }

    // Capture points: diamond marker with an eight-tick capture ring.
    for (const c of S.caps) {
      fillPolygon(g, [[c.x, c.y - 8], [c.x + 8, c.y], [c.x, c.y + 8], [c.x - 8, c.y]], c.done ? VGA.lime : MIX.deepOlive);
      for (let i = 0; i < 8; i += 1) {
        if (i / 8 >= c.p) break;
        const a = -Math.PI / 2 + (i / 8) * Math.PI * 2;
        pixelRect(g, Math.round(c.x + Math.cos(a) * 12) - 1, Math.round(c.y + Math.sin(a) * 12) - 1, 2, 2, c.done ? VGA.lime : VGA.yellow);
      }
    }

    // Placement / command preview.
    const pointer = this.pointerWorld;
    if (this.placing) {
      const d = DEFS[this.placing]!;
      const ox = Math.round(pointer.x / TS - (d.sz ?? 0) / 2);
      const oy = Math.round(pointer.y / TS - (d.sz ?? 0) / 2);
      const ok = S ? canPlaceBuilding(S, d, ox, oy, 0) && this.canAfford(d.c) : false;
      const left = ox * TS;
      const top = oy * TS;
      const w = (d.sz ?? 1) * TS;
      const edge = ok ? VGA.lime : VGA.red;
      ditherFill(g, left, top, w, w, ok ? MIX.deepGreen : MIX.deepMaroon, edge, DITHER.check25, 4);
      pixelRect(g, left, top, w, 2, edge);
      pixelRect(g, left, top + w - 2, w, 2, edge);
      pixelRect(g, left, top, 2, w, edge);
      pixelRect(g, left + w - 2, top, 2, w, edge);
      if (d.r) {
        pixelEllipseOutline(g, (ox + (d.sz ?? 1) / 2) * TS, (oy + (d.sz ?? 1) / 2) * TS, d.r, d.r, VGA.white, 1);
      }
    } else if (this.commandMode.startsWith("power:")) {
      const id = this.commandMode.slice(6);
      const radius = id === "air" ? 140 : id === "orb" ? 95 : 150;
      pixelEllipseOutline(g, pointer.x, pointer.y, radius, radius, VGA.purple, 2);
      pixelEllipseOutline(g, pointer.x, pointer.y, Math.round(radius / 2), Math.round(radius / 2), MIX.deepPurple, 1);
    }
    // Box select rectangle is drawn in the UI pass (screen space).
  }

  private drawMini(): void {
    const S = this.state;
    const g = this.miniDots;
    g.clear();
    if (!S) return;
    const { x: mx, y: my } = this.miniRect;
    const sx = this.miniRect.w / (MW * TS);
    const sy = this.miniRect.h / (MH * TS);
    for (const e of S.ents) {
      if (e.dead || e.inside) continue;
      if (e.tm === "a" && !hasRadarFor(S)) continue;
      const color = e.tm === "a" ? COL.alien : humanColor(e.o);
      const size = e.k === "b" ? 4 : 2;
      pixelRect(g, Math.round(mx + e.x * sx - size / 2), Math.round(my + e.y * sy - size / 2), size, size, color);
      if (e.k === "b") {
        pixelRect(g, Math.round(mx + e.x * sx) - 1, Math.round(my + e.y * sy) - 1, 2, 2, VGA.white);
      }
    }
    for (const c of S.caps) {
      const cx = Math.round(mx + c.x * sx);
      const cy = Math.round(my + c.y * sy);
      pixelRect(g, cx - 2, cy - 1, 4, 2, c.done ? VGA.lime : VGA.yellow);
      pixelRect(g, cx - 1, cy - 2, 2, 4, c.done ? VGA.lime : VGA.yellow);
    }
    const cam = this.cameras.main;
    const vx = Math.round(mx + cam.worldView.x * sx);
    const vy = Math.round(my + cam.worldView.y * sy);
    const vw = Math.round(cam.worldView.width * sx);
    const vh = Math.round(cam.worldView.height * sy);
    pixelRect(g, vx, vy, vw, 1, VGA.white);
    pixelRect(g, vx, vy + vh, vw, 1, VGA.white);
    pixelRect(g, vx, vy, 1, vh, VGA.white);
    pixelRect(g, vx + vw, vy, 1, vh, VGA.white);
  }

  /* --------------------------------- layout -------------------------------- */

  private createTexts(): void {
    const style = (color: number): Phaser.Types.GameObjects.Text.TextStyle => pixelTextStyle(12, hex(color));
    let offset = 10;
    for (const key of RESOURCE_KEYS) {
      const text = this.add.text(offset, 8, `${RESOURCE_LABEL[key][0]} 0`, style(COLOR_RES[key])).setDepth(103).setScrollFactor(0);
      this.resTexts.set(key, text);
      offset += 82;
    }
    this.hintText = this.add
      .text(10, 28, "", { ...style(MIX.silverLight), backgroundColor: hex(MIX.night), padding: { x: 2, y: 1 } })
      .setDepth(103)
      .setScrollFactor(0)
      .setVisible(false);
    this.missionText = this.add.text(0, 0, "", style(VGA.white)).setDepth(103).setScrollFactor(0).setOrigin(1, 0);
    this.waveText = this.add.text(0, 0, "", style(VGA.silver)).setDepth(103).setScrollFactor(0).setOrigin(1, 0);
    this.toastText = this.add
      .text(0, 0, "", { ...style(VGA.white), backgroundColor: hex(MIX.night), padding: { x: 4, y: 2 } })
      .setDepth(104)
      .setScrollFactor(0)
      .setOrigin(0.5, 0)
      .setVisible(false);
    this.selectText = this.add.text(10, 0, "", style(MIX.silverLight)).setDepth(103).setScrollFactor(0);
    this.speedText = this.add.text(0, 8, "", style(VGA.yellow)).setDepth(103).setScrollFactor(0).setOrigin(1, 0);
    this.baseText = this.add.text(0, 0, "HQ", style(VGA.white)).setDepth(103).setScrollFactor(0).setOrigin(1, 0);
  }

  private layoutUi(): void {
    const width = this.scale.width;
    const miniW = width < 560 ? 78 : 128;
    const miniH = Math.round((miniW * 88) / 128);
    this.miniRect = { x: width - miniW - 8, y: 44, w: miniW, h: miniH };
    this.miniImage?.setPosition(this.miniRect.x, this.miniRect.y);
    this.miniImage?.setDisplaySize(miniW, miniH);
    this.missionText?.setPosition(width - 10, this.miniRect.y + this.miniRect.h + 6);
    this.waveText?.setPosition(width - 10, this.miniRect.y + this.miniRect.h + 24);
    this.toastText?.setPosition(width / 2, 46);
    this.speedText?.setPosition(width - 10, 8);
    const spacing = Math.max(46, Math.min(82, (width - 20) / 6));
    let offset = 10;
    for (const key of RESOURCE_KEYS) {
      this.resTexts.get(key)?.setPosition(offset, 8);
      offset += spacing;
    }
    this.selectText?.setPosition(10, this.barTop() + 5);
    this.baseText?.setPosition(width - 10, this.miniRect.y + this.miniRect.h + 54);
    this.uiSignature = "";
    this.refreshUi();
  }

  private onResize(): void {
    this.layoutUi();
  }

  private refreshUi(): void {
    const S = this.state;
    if (!S) return;
    const signature = [
      [...this.selection].sort((a, b) => a - b).join(","),
      this.placing ?? "",
      this.commandMode,
      this.session.speed,
      this.selectedEntities()
        .map((e) => `${e.id}:${e.hp > 0 ? 1 : 0}:${e.q.length}:${e.cargo?.length ?? 0}:${e.lv}:${e.pri ?? 0}:${e.prog >= 1 ? 1 : 0}`)
        .join("|"),
    ].join("~");
    if (signature === this.uiSignature) return;
    this.uiSignature = signature;

    this.selectText.setPosition(10, this.barTop() + 5);
    this.drawUi();
    this.selectText.setText(this.selectionSummary());
  }

  private drawUi(): void {
    const g = this.uiGraphics;
    const width = this.scale.width;
    const height = this.scale.height;
    g.clear();

    // HUD chrome: raised night panels with a 2px bevel, OS 9x silver
    // re-tinted for the night siege arena.
    bevelRect(g, 0, 0, width, 42, { fill: MIX.night, light: MIX.inkMuted, dark: VGA.black, thickness: 2 });
    const barTop = this.barTop();
    bevelRect(g, 0, barTop, width, height - barTop, {
      fill: MIX.night,
      light: MIX.inkMuted,
      dark: VGA.black,
      thickness: 2,
    });

    // Minimap frame: sunken well.
    wellRect(g, this.miniRect.x - 2, this.miniRect.y - 2, this.miniRect.w + 4, this.miniRect.h + 4, VGA.black, {
      thickness: 2,
      light: VGA.gray,
      dark: VGA.black,
    });

    this.drawWaveMeter(g, width);
    this.drawBaseMeter(g, width);

    if (this.drag && this.drag.mode === "box" && this.drag.moved) {
      const x = Math.min(this.drag.sx, this.drag.x);
      const y = Math.min(this.drag.sy, this.drag.y);
      const w = Math.abs(this.drag.x - this.drag.sx);
      const h = Math.abs(this.drag.y - this.drag.sy);
      ditherFill(g, x, y, w, h, MIX.deepNavy, VGA.cyan, DITHER.check25, 2);
      pixelRect(g, x, y, w, 1, VGA.cyan);
      pixelRect(g, x, y + h - 1, w, 1, VGA.cyan);
      pixelRect(g, x, y, 1, h, VGA.cyan);
      pixelRect(g, x + w - 1, y, 1, h, VGA.cyan);
    }
  }

  /** Wave progress: one block per wave, capped so it fits at 360px. */
  private drawWaveMeter(g: Phaser.GameObjects.Graphics, width: number): void {
    const S = this.state;
    if (!S) return;
    const segs = Math.min(12, Math.max(4, S.ms.tot));
    const filled = Phaser.Math.Clamp(Math.round((S.wave.n / Math.max(1, S.ms.tot)) * segs), 0, segs);
    const segW = 5;
    const gap = 1;
    const x0 = width - 10 - segs * (segW + gap);
    const y0 = this.miniRect.y + this.miniRect.h + 42;
    for (let i = 0; i < segs; i += 1) {
      pixelRect(g, x0 + i * (segW + gap), y0, segW, 4, i < filled ? VGA.cyan : MIX.deepGray);
    }
  }

  /** HQ integrity: ten segments, green to yellow to red at 25% steps. */
  private drawBaseMeter(g: Phaser.GameObjects.Graphics, width: number): void {
    const hq = this.state?.ents.find((e) => e.t === "hq");
    const frac = hq ? Phaser.Math.Clamp(hq.hp / Math.max(1, hq.mh), 0, 1) : 0;
    const color = frac > 0.5 ? VGA.lime : frac > 0.25 ? VGA.yellow : VGA.red;
    const segs = 10;
    const segW = 5;
    const gap = 1;
    const x0 = width - 10 - 22 - segs * (segW + gap);
    const y0 = this.miniRect.y + this.miniRect.h + 57;
    for (let i = 0; i < segs; i += 1) {
      const on = (i + 0.5) / segs <= frac;
      pixelRect(g, x0 + i * (segW + gap), y0, segW, 8, on ? color : MIX.deepGray);
    }
  }

  private selectionSummary(): string {
    const S = this.state;
    if (!S) return "";
    const entities = this.selectedEntities();
    if (!entities.length) {
      return `Lv ${this.levelIndex} - ${S.levelDef?.name ?? ""} - ${DIFFICULTY[S.cfg.diff].name} - ${objectiveText(S)}`;
    }
    if (entities.length === 1) {
      const e = entities[0]!;
      const d = DEFS[e.t]!;
      const bits = [`${d.n}${e.lv ? ` Lv${e.lv + 1}` : ""}`, `HP ${Math.ceil(e.hp)}/${Math.ceil(e.mh)}`];
      if (d.dmg) bits.push(`DMG ${d.dmg} - Range ${Math.round(d.r * (1 + 0.08 * (e.lv || 0)))}`);
      if (e.q.length) bits.push(`Queue ${e.q.map((q) => `${DEFS[q.t]!.n} ${Math.round((1 - q.left / q.total) * 100)}%`).join(", ")}`);
      if (e.cargo?.length) bits.push(`Cargo ${e.cargo.length}/${d.cap ?? 0}`);
      if (e.ra) bits.push("Rally set");
      return bits.join("  -  ");
    }
    const counts: Record<string, number> = {};
    for (const e of entities) counts[e.t] = (counts[e.t] ?? 0) + 1;
    return `${entities.length} selected: ` + Object.keys(counts).slice(0, 6).map((t) => `${DEFS[t]!.n} x${counts[t]}`).join(", ");
  }

  private updateHud(): void {
    const S = this.state;
    if (!S) return;
    const res = myResources(S, 0);
    for (const key of RESOURCE_KEYS) this.resTexts.get(key)?.setText(`${RESOURCE_LABEL[key][0]} ${fmt(res[key])}`);
    this.shell.setChip("level", this.session.label);
    this.shell.setChip("wave", `${S.wave.n}${S.ms.fin ? `/${S.ms.tot}` : ""}`);
    this.shell.setChip("mission", objectiveText(S));
    this.shell.setChip("resources", resourceLine(res));
    this.shell.setChip("score", String(S.score));
    this.shell.setChip("best", String(Math.max(this.session.bestScore, this.session.bestFor())));
    this.shell.setChip(
      "status",
      S.over
        ? S.over === "win"
          ? "Victory"
          : "Defeat"
        : this.session.speed > 1
          ? `Speed x${this.session.speed}`
          : this.shell.isPaused()
            ? "Paused"
            : "Ready",
    );
    this.speedText?.setText(this.session.speed > 1 ? `x${this.session.speed}` : "");
    const mission = S.ms;
    this.missionText?.setText(`Lv ${this.levelIndex} - ${S.levelDef?.name ?? ""}\n${objectiveText(S)}`);
    this.waveText?.setText(
      `Wave ${S.wave.n}${mission.fin ? `/${mission.tot}` : ""} - next in ${Math.max(0, Math.ceil(S.wave.timer))}s` +
        (hasRadarFor(S) ? ` - ${WAVE_KINDS[S.wave.kind]}` : ""),
    );
    this.drawUi();
  }

  /* --------------------------------- camera -------------------------------- */

  private centerOnBase(): void {
    const S = this.state;
    if (!S) return;
    const hq = S.ents.find((e) => e.t === "hq" && (S.shared || e.o === 0)) ?? S.ents.find((e) => e.t === "hq");
    const cam = this.cameras.main;
    const minZoom = Math.max(this.scale.width / (MW * TS), this.scale.height / (MH * TS));
    cam.setZoom(Phaser.Math.Clamp(this.scale.width / (26 * TS), Math.max(0.5, minZoom), 1.1));
    cam.setBounds(0, 0, MW * TS, MH * TS);
    if (hq) cam.centerOn(hq.x, hq.y);
    else cam.centerOn((MW * TS) / 2, (MH * TS) / 2);
  }

  private hitMini(x: number, y: number): boolean {
    const r = this.miniRect;
    return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
  }

  private centerFromMini(x: number, y: number): void {
    const r = this.miniRect;
    const wx = ((x - r.x) / r.w) * MW * TS;
    const wy = ((y - r.y) / r.h) * MH * TS;
    this.cameras.main.centerOn(wx, wy);
  }
}

const hasRadarFor = (S: GameState): boolean =>
  Boolean(S.cheats.reveal) || S.ents.some((e) => e.t === "rs" && e.prog >= 1 && e.tm === "h" && !e.dead);

/* re-exported menu helpers used by index.ts to build the command dialogs */
export function buildingOptions(kind: "build" | "defense"): Array<{ id: string; name: string; cost: string; why: string }> {
  const ids = kind === "build" ? BUILD_IDS : DEFENSE_IDS;
  return ids.map((id) => {
    const d = DEFS[id]!;
    return { id, name: d.n, cost: costLine(d.c), why: "" };
  });
}

export function unitOptions(S: GameState | null): Array<{ id: string; name: string; cost: string; why: string }> {
  return Object.keys(DEFS)
    .filter((id) => DEFS[id]!.k === "u" && DEFS[id]!.tm === "h")
    .map((id) => {
      const d = DEFS[id]!;
      return { id, name: d.n, cost: costLine(d.c), why: S ? availableUnit(S, id, 0) : "" };
    });
}

export function researchOptions(S: GameState | null): Array<{ id: string; name: string; why: string }> {
  return Object.keys(RESEARCH).map((id) => {
    if (!S) return { id, name: RESEARCH[id]!.name, why: "" };
    const state = researchState(S, id, 0);
    const why = state.level >= 3 ? "Maximum" : state.running ? `Researching ${state.pct}%` : state.why;
    return { id, name: RESEARCH[id]!.name, why };
  });
}

export function powerOptions(S: GameState | null): Array<{ id: string; name: string; cost: string; why: string }> {
  return Object.keys(POWERS).map((id) => {
    const p = POWERS[id]!;
    return { id, name: p.name, cost: costLine(p.cost), why: S ? availablePower(S, id, 0) : "" };
  });
}

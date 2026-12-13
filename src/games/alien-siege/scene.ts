/*
 * Phaser battlefield for Alien Siege. All rules live in logic.ts and all
 * campaign state in session.ts; this file draws the 64x44 world, drives the
 * camera and turns pointer, keyboard and touch-pad input into player actions.
 */
import Phaser from "phaser";
import { createAudioContext } from "../../core/audio/unlock";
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
  RESOURCE_COLOR,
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
import { AlienSiegeSession, type AlienSiegeResult } from "./session";

const BG = 0x0b1016;
const HUMAN_COLORS = [0x38bdf8, 0x4ade80];
const ALIEN_COLORS: Record<string, number> = { l: 0xfb923c, s: 0x2dd4bf, a: 0xe879f9 };

const COLOR_RES: Record<ResourceKey, string> = RESOURCE_COLOR as Record<ResourceKey, string>;

export type MenuKind = "build" | "defense" | "units" | "research" | "powers";

export interface AlienSiegeSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
  onMenu: (kind: MenuKind) => void;
  onLevels: () => void;
}

interface UiButton {
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  action: string;
  enabled: boolean;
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
  private buttonTexts: Phaser.GameObjects.Text[] = [];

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
  private uiButtons: UiButton[] = [];
  private uiSignature = "";
  private spaceHeld = false;
  private resultShown = false;
  private hudClock = 0;
  private miniClock = 0;
  private miniRect = { x: 0, y: 0, w: 128, h: 88 };
  private moveKeys: Record<string, Phaser.Input.Keyboard.Key> | null = null;
  private pingColor = "#e5e9f0";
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
    this.cameras.main.setBackgroundColor(BG);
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
    if (!this.session.online) this.session.start(index);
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
    if (pointer.button === 0 && this.hitUi(pointer.x, pointer.y)) return;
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
    this.pingsPush(wx, wy, order.k === "atk" ? "#f87171" : "#e5e9f0");
    this.sfx("ui");
    this.commandMode = "";
    this.refreshUi();
  }

  private pingsPush(x: number, y: number, c: string): void {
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
      this.pingsPush(wx, wy, "#fbbf24");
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

  /* ------------------------------- UI buttons ------------------------------ */

  private pushBaseButtons(): void {
    const S = this.state;
    const hasUnits = this.selectedUnits().length > 0;
    this.pushButton("Build", "menu:build", true);
    this.pushButton("Defense", "menu:defense", true);
    this.pushButton("Units", "menu:units", true);
    this.pushButton("Research", "menu:research", true);
    this.pushButton("Powers", "menu:powers", true);
    this.pushButton("Army", "army", true);
    this.pushButton("Hint", "hint", true);
    if (hasUnits) {
      this.pushButton("Stop", "ord:stop", true);
      this.pushButton("Hold", "ord:hold", true);
      this.pushButton("A-Move", "mode:amove", true);
      this.pushButton("Patrol", "mode:patrol", true);
      if (this.selectedUnits().some((e) => DEFS[e.t]!.ab)) this.pushButton("Ability", "abil", true);
      if (this.selectedEntities().some((e) => (e.cargo?.length ?? 0) > 0)) this.pushButton("Unload", "unload", true);
    }
    const single = this.selectedEntities().length === 1 ? this.selectedEntities()[0] : null;
    if (single && single.k === "b") {
      const d = DEFS[single.t]!;
      if (d.pr) this.pushButton("Rally", "mode:rally", true);
      if ((d.dmg || d.inc || d.pr) && single.lv < 2) this.pushButton("Upgrade", "upgrade", true);
      if (d.dmg && !d.cap) this.pushButton(`Target: ${PRIORITIES[single.pri ?? 0]}`, "priority", true);
      if (single.t !== "hq" && single.t !== S?.ms.prot) this.pushButton("Sell", "sell", true);
      if ((single.cargo?.length ?? 0) > 0) this.pushButton("Unload", "unload", true);
    }
  }

  private pushButton(label: string, action: string, enabled: boolean): void {
    this.uiButtons.push({ x: 0, y: 0, w: 0, h: 22, label, action, enabled });
  }

  private buttonMetrics(): { width: number; perRow: number; rows: number } {
    const width = Math.min(96, Math.max(58, this.scale.width / 8));
    const perRow = Math.max(1, Math.floor((this.scale.width - 16) / (width + 4)));
    const rows = Math.max(1, Math.ceil(this.uiButtons.length / perRow));
    return { width, perRow, rows };
  }

  private layoutButtons(): void {
    const { width, perRow } = this.buttonMetrics();
    this.uiButtons.forEach((button, index) => {
      button.w = width;
      button.h = 22;
      button.x = 8 + (index % perRow) * (width + 4);
      button.y = this.barTop() + 8 + Math.floor(index / perRow) * 26;
    });
  }

  private barHeight(): number {
    const { rows } = this.buttonMetrics();
    return 12 + rows * 26 + 26;
  }

  private barTop(): number {
    return this.scale.height - this.barHeight();
  }

  private hitUi(x: number, y: number): boolean {
    for (const button of this.uiButtons) {
      if (x >= button.x && x <= button.x + button.w && y >= button.y && y <= button.y + button.h) {
        if (button.enabled) this.runButton(button.action);
        return true;
      }
    }
    return false;
  }

  private runButton(action: string): void {
    this.sfx("ui");
    if (action.startsWith("menu:")) {
      this.hooks.onMenu(action.slice(5) as MenuKind);
      return;
    }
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

    const g = this.add.graphics();
    const mini = this.add.graphics();
    for (let y = 0; y < MH; y += 1) {
      for (let x = 0; x < MW; x += 1) {
        const tile = S.map.t[y * MW + x] ?? 0;
        const px = x * TS;
        const py = y * TS;
        if (tile === 1) {
          g.fillStyle(0x0a2236, 1);
          g.fillRect(px, py, TS, TS);
          g.fillStyle(0x7db4dc, 0.05);
          g.fillRect(px, py, TS, TS * 0.45);
          mini.fillStyle(0x0a2236, 1);
        } else if (tile === 2) {
          g.fillStyle(0x18222e, 1);
          g.fillRect(px, py, TS, TS);
          g.fillStyle(0x273442, 1);
          g.fillRect(px + 2, py + 2, TS - 5, TS - 6);
          mini.fillStyle(0x273442, 1);
        } else {
          g.fillStyle(0x131c26, 1);
          g.fillRect(px, py, TS, TS);
          g.fillStyle(0xffffff, 0.03);
          g.fillRect(px, py, TS, 1);
          g.fillRect(px, py, 1, TS);
          mini.fillStyle(0x131c26, 1);
        }
        mini.fillRect(x * 2, y * 2, 2, 2);
      }
    }
    g.lineStyle(1, 0xffffff, 0.025);
    for (let x = 0; x <= MW; x += 1) g.lineBetween(x * TS, 0, x * TS, MH * TS);
    for (let y = 0; y <= MH; y += 1) g.lineBetween(0, y * TS, MW * TS, y * TS);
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
    const human = e.tm === "h";
    const color = human ? HUMAN_COLORS[e.o] ?? HUMAN_COLORS[0]! : 0xfb7185;
    const alpha = e.prog >= 1 ? 0.95 : 0.55;
    g.fillStyle(0x000000, 0.35);
    g.fillEllipse(e.x + 4, e.y + size * 0.18, size * 0.9, size * 0.4);
    g.fillStyle(color, alpha);
    g.fillRoundedRect(e.x - size / 2 + 2, e.y - size / 2 + 2, size - 4, size - 4, 7);
    g.lineStyle(1.5, 0x0f172a, 0.8);
    g.strokeRoundedRect(e.x - size / 2 + 2, e.y - size / 2 + 2, size - 4, size - 4, 7);
    g.fillStyle(0xffffff, 0.14);
    g.fillRect(e.x - size / 2 + 5, e.y - size / 2 + 4, size - 10, 2);
    if (d.dmg > 0 && !d.cap) {
      g.lineStyle(3, 0x0f172a, 0.55);
      g.lineBetween(e.x, e.y, e.x + Math.cos(e.a) * size * 0.55, e.y + Math.sin(e.a) * size * 0.55);
      g.lineStyle(2, color, 1);
      g.lineBetween(e.x, e.y, e.x + Math.cos(e.a) * size * 0.5, e.y + Math.sin(e.a) * size * 0.5);
    }
    if (e.prog < 1) {
      g.fillStyle(0x000000, 0.65);
      g.fillRect(e.x - size / 2 + 4, e.y + size / 2 - 8, size - 8, 4);
      g.fillStyle(color, 1);
      g.fillRect(e.x - size / 2 + 4, e.y + size / 2 - 8, (size - 8) * e.prog, 4);
    }
    if (e.lv) {
      g.fillStyle(0xfacc15, 1);
      for (let i = 0; i < e.lv; i += 1) g.fillRect(e.x - size / 2 + 5 + i * 6, e.y - size / 2 + 5, 4, 4);
    }
    if (this.selection.has(e.id)) {
      g.lineStyle(1.5, 0xffffff, 0.95);
      g.strokeRect(e.x - size / 2, e.y - size / 2, size, size);
      if (d.r > 0) {
        g.lineStyle(1, 0xffffff, 0.25);
        g.strokeCircle(e.x, e.y, d.r * (1 + 0.08 * (e.lv || 0)));
      }
      if (e.ra) {
        g.lineStyle(1, 0xe5e9f0, 0.7);
        g.lineBetween(e.x, e.y, e.ra.x, e.ra.y);
      }
    }
    if (this.selection.has(e.id) || e.hp < e.mh) {
      this.drawHpBar(g, e.x, e.y - size / 2 - 6, Math.max(20, size * 0.8), e);
    }
  }

  private drawUnit(g: Phaser.GameObjects.Graphics, e: Entity, d: (typeof DEFS)[string]): void {
    const human = e.tm === "h";
    const color = human ? HUMAN_COLORS[e.o] ?? HUMAN_COLORS[0]! : ALIEN_COLORS[d.d] ?? 0xfb923c;
    const boss = Boolean(d.boss);
    const z = d.z;
    const air = d.d === "a";
    const lift = air ? 14 : 0;
    const x = e.x;
    const y = e.y - lift;
    g.fillStyle(0x000000, air ? 0.18 : 0.35);
    g.fillEllipse(x + 2, e.y + z * 0.5, z * (air ? 1.4 : 1.8), z * 0.8);
    if (human && !air) {
      g.lineStyle(1.2, color, 0.45);
      g.strokeCircle(x, y, z * 1.15);
    }
    g.fillStyle(color, 0.95);
    if (d.d === "a") {
      g.fillTriangle(x + z * 1.1, y, x - z * 0.8, y - z * 0.65, x - z * 0.8, y + z * 0.65);
    } else if (d.d === "s") {
      g.fillEllipse(x, y, z * 2.1, z * 1.1);
      g.fillStyle(0x0f172a, 0.55);
      g.fillEllipse(x - z * 0.2, y, z * 0.7, z * 0.45);
    } else if (human && d.cl === "inf") {
      g.fillRoundedRect(x - z * 0.7, y - z * 0.6, z * 1.4, z * 1.2, z * 0.4);
    } else {
      g.fillEllipse(x, y, z * 2.1, z * 1.5);
    }
    g.lineStyle(1.5, 0x0f172a, 0.5);
    g.lineBetween(x, y, x + Math.cos(e.a) * z * 1.3, y + Math.sin(e.a) * z * 1.3);
    if (boss) {
      g.lineStyle(2, 0xfbbf24, 0.8);
      g.strokeEllipse(x, e.y + z * 0.5, z * 3, z * 1.7);
    }
    if (e.el) {
      g.lineStyle(1.4, 0xfbbf24, 0.7);
      g.strokeEllipse(x, e.y + z * 0.5, z * 2.4, z * 1.4);
    }
    if ((e.sl !== undefined && e.sl > (this.state?.t ?? 0)) || e.po) {
      g.lineStyle(1.4, e.po ? 0xa3e635 : 0x67e8f9, 0.9);
      g.strokeEllipse(x, e.y + z * 0.5, z * 2.7, z * 1.5);
    }
    if (this.selection.has(e.id)) {
      g.lineStyle(1.5, 0xffffff, 0.9);
      g.strokeEllipse(x, e.y + z * 0.5, z * 2.3, z * 1.35);
    }
    if (this.selection.has(e.id) || e.hp < e.mh) {
      this.drawHpBar(g, x, y - z - (air ? 14 : 8), Math.max(14, z * 1.6), e);
    }
  }

  private drawHpBar(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, e: Entity): void {
    const frac = Phaser.Math.Clamp(e.hp / e.mh, 0, 1);
    g.fillStyle(0x000000, 0.72);
    g.fillRect(x - w / 2 - 1, y - 1, w + 2, 5.5);
    g.fillStyle(frac > 0.5 ? 0x4ade80 : frac > 0.25 ? 0xfacc15 : 0xf87171, 1);
    g.fillRect(x - w / 2, y + 1, w * frac, 3.5);
  }

  private drawFx(): void {
    const S = this.state;
    const g = this.fxLayer;
    g.clear();
    if (!S) return;
    for (const f of S.fx) {
      const alpha = Phaser.Math.Clamp(f.ttl / (f.k === "line" ? 0.12 : 0.35), 0, 1);
      if (f.k === "line" && f.x2 !== undefined && f.y2 !== undefined) {
        g.lineStyle(1.6, Phaser.Display.Color.HexStringToColor(f.c).color, alpha);
        g.lineBetween(f.x, f.y, f.x2, f.y2);
      } else if (f.k === "ring" || f.k === "boom") {
        g.lineStyle(2, Phaser.Display.Color.HexStringToColor(f.c).color, alpha);
        g.strokeCircle(f.x, f.y, (f.r ?? 20) * (1.25 - alpha * 0.6));
      } else if (f.k === "spark") {
        g.fillStyle(Phaser.Display.Color.HexStringToColor(f.c).color, alpha);
        g.fillCircle(f.x, f.y, 2);
      }
    }
    // recent command ping
    if (this.pingAt && this.time.now - this.pingAt < 500) {
      const a = 1 - (this.time.now - this.pingAt) / 500;
      g.lineStyle(2, Phaser.Display.Color.HexStringToColor(this.pingColor).color, a);
      g.strokeCircle(this.pingPos.x, this.pingPos.y, 22 - a * 24);
    }
    // placement / command preview
    const pointer = this.pointerWorld;
    if (this.placing) {
      const d = DEFS[this.placing]!;
      const ox = Math.round(pointer.x / TS - (d.sz ?? 0) / 2);
      const oy = Math.round(pointer.y / TS - (d.sz ?? 0) / 2);
      const ok = S ? canPlaceBuilding(S, d, ox, oy, 0) && this.canAfford(d.c) : false;
      g.fillStyle(ok ? 0x4ade80 : 0xf87171, 0.25);
      g.fillRect(ox * TS, oy * TS, (d.sz ?? 1) * TS, (d.sz ?? 1) * TS);
      g.lineStyle(1.5, ok ? 0x4ade80 : 0xf87171, 0.9);
      g.strokeRect(ox * TS, oy * TS, (d.sz ?? 1) * TS, (d.sz ?? 1) * TS);
      if (d.r) {
        g.lineStyle(1, 0xffffff, 0.3);
        g.strokeCircle((ox + (d.sz ?? 1) / 2) * TS, (oy + (d.sz ?? 1) / 2) * TS, d.r);
      }
    } else if (this.commandMode.startsWith("power:")) {
      const id = this.commandMode.slice(6);
      const radius = id === "air" ? 140 : id === "orb" ? 95 : 150;
      g.lineStyle(2, 0xc4b5fd, 0.9);
      g.strokeCircle(pointer.x, pointer.y, radius);
    }
    // box select rectangle (screen space is drawn in the UI pass)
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
      const color = e.tm === "a" ? 0xfb923c : HUMAN_COLORS[e.o] ?? HUMAN_COLORS[0]!;
      const size = e.k === "b" ? 3.5 : 2;
      g.fillStyle(color, 1);
      g.fillRect(mx + e.x * sx - size / 2, my + e.y * sy - size / 2, size, size);
    }
    g.fillStyle(0xfacc15, 1);
    for (const c of S.caps) g.fillRect(mx + c.x * sx - 1.5, my + c.y * sy - 1.5, 3, 3);
    const cam = this.cameras.main;
    g.lineStyle(1, 0xffffff, 0.8);
    g.strokeRect(mx + cam.worldView.x * sx, my + cam.worldView.y * sy, cam.worldView.width * sx, cam.worldView.height * sy);
  }

  /* --------------------------------- layout -------------------------------- */

  private createTexts(): void {
    const style = (size: number, color: string): Phaser.Types.GameObjects.Text.TextStyle => ({
      fontFamily: "ui-sans-serif, system-ui, sans-serif",
      fontSize: `${size}px`,
      color,
    });
    let offset = 10;
    for (const key of RESOURCE_KEYS) {
      const text = this.add.text(offset, 8, `${RESOURCE_LABEL[key][0]} 0`, style(12, COLOR_RES[key])).setDepth(103).setScrollFactor(0);
      this.resTexts.set(key, text);
      offset += 82;
    }
    this.hintText = this.add.text(10, 28, "", style(11, "#94a3b8")).setDepth(103).setScrollFactor(0).setVisible(false);
    this.missionText = this.add.text(0, 0, "", style(12, "#e2e8f0")).setDepth(103).setScrollFactor(0).setOrigin(1, 0);
    this.waveText = this.add.text(0, 0, "", style(11, "#94a3b8")).setDepth(103).setScrollFactor(0).setOrigin(1, 0);
    this.toastText = this.add.text(0, 0, "", style(12, "#e2e8f0")).setDepth(104).setScrollFactor(0).setOrigin(0.5, 0).setVisible(false);
    this.selectText = this.add.text(10, 0, "", style(11, "#cbd5e1")).setDepth(103).setScrollFactor(0);
    this.speedText = this.add.text(0, 8, "", style(11, "#facc15")).setDepth(103).setScrollFactor(0).setOrigin(1, 0);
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
    this.selectText?.setPosition(10, Math.max(44, this.barTop() - 16));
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

    this.uiButtons = [];
    this.pushBaseButtons();
    this.layoutButtons();
    for (const text of this.buttonTexts) text.destroy();
    this.buttonTexts = [];
    for (const button of this.uiButtons) {
      const text = this.add
        .text(button.x + button.w / 2, button.y + button.h / 2, button.label, {
          fontFamily: "ui-sans-serif, system-ui, sans-serif",
          fontSize: "10px",
          color: button.enabled ? "#e2e8f0" : "#64748b",
        })
        .setOrigin(0.5)
        .setDepth(104)
        .setScrollFactor(0);
      this.buttonTexts.push(text);
    }
    this.selectText.setPosition(10, this.barTop() - 16);
    this.drawUi();
    this.selectText.setText(this.selectionSummary());
  }

  private drawUi(): void {
    const g = this.uiGraphics;
    const width = this.scale.width;
    const height = this.scale.height;
    g.clear();
    g.fillStyle(0x0b1016, 0.82);
    g.fillRect(0, 0, width, 42);
    g.lineStyle(1, 0x1e293b, 0.9);
    g.lineBetween(0, 42, width, 42);
    const barTop = this.barTop();
    g.fillStyle(0x0b1016, 0.86);
    g.fillRect(0, barTop, width, height - barTop);
    g.lineStyle(1, 0x1e293b, 0.9);
    g.lineBetween(0, barTop, width, barTop);
    for (const button of this.uiButtons) {
      g.fillStyle(button.enabled ? 0x1e293b : 0x111827, 0.95);
      g.fillRoundedRect(button.x, button.y, button.w, button.h, 5);
      g.lineStyle(1, button.enabled ? 0x38bdf8 : 0x334155, 0.5);
      g.strokeRoundedRect(button.x, button.y, button.w, button.h, 5);
    }
    g.lineStyle(1, 0x334155, 1);
    g.strokeRect(this.miniRect.x - 1, this.miniRect.y - 1, this.miniRect.w + 2, this.miniRect.h + 2);
    if (this.drag && this.drag.mode === "box" && this.drag.moved) {
      const x = Math.min(this.drag.sx, this.drag.x);
      const y = Math.min(this.drag.sy, this.drag.y);
      const w = Math.abs(this.drag.x - this.drag.sx);
      const h = Math.abs(this.drag.y - this.drag.sy);
      g.fillStyle(0x38bdf8, 0.1);
      g.fillRect(x, y, w, h);
      g.lineStyle(1, 0x38bdf8, 0.9);
      g.strokeRect(x, y, w, h);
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

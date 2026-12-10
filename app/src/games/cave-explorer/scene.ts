/*
 * Phaser view for Cave Explorer. Rules, physics and race state live in
 * logic.ts/session.ts; this file draws the scrolling cave, hazards, racers and
 * effects, and turns keyboard, pointer and touch-pad input into session input.
 */
import Phaser from "phaser";
import { tokenColor } from "../../assets/tokens";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  GEM_SCORE,
  HP0,
  PW,
  ST_LEN,
  ST_Y0,
  VIEW_H,
  VIEW_W,
  type CaveLevel,
  type RaceEvent,
  type RaceState,
  batPos,
  camClamp,
  clamp,
  sawX,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import {
  CaveSession,
  type CaveResult,
  type CheatAction,
  type CheatKey,
  type PlayerInput,
} from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0e1322;

/* Cave art palette, kept from the legacy SVG look. */
const CAVE_BG = 0x0e1322;
const CAVE_DECOR = 0x161d33;
const GROUND = 0x232c47;
const GROUND_TOP = 0x303b60;
const PLATFORM = 0x2c3654;
const PLATFORM_EDGE = 0x3a4670;
const SPIKE = 0x8b95ad;
const SPIKE_EDGE = 0x5b6577;
const CRUMBLE = 0x4a4258;
const CRUMBLE_EDGE = 0x332d40;
const CRUMBLE_CRACK = 0x1f2437;
const STAL = 0x7c87a3;
const STAL_EDGE = 0x4a5470;
const SAW = 0xa7b0c4;
const SAW_EDGE = 0x5b6577;
const BAT_WING = 0x8b7cf0;
const BAT_BODY = 0xb7a6f7;
const BAT_EDGE = 0x6d5bd0;
const EXIT_GREEN = 0x34d399;
const FLAME = 0xf59e0b;
const FLAME_CORE = 0xfde047;

const SLOT_COLORS = [
  { main: 0x38bdf8, dark: 0x0c4a6e, css: "#38bdf8" },
  { main: 0xfbbf24, dark: 0x78350f, css: "#fbbf24" },
] as const;

const INK = "#e2e8f0";
const MUTED_INK = "#94a3b8";
const COUNT_INK = "#e2e8f0";
const GO_INK = "#34d399";

const HUD_INTERVAL_MS = 100;
const FX_LIFE = 0.7;

interface WorldMetrics {
  originX: number;
  originY: number;
  scale: number;
}

interface RacerNode {
  root: Phaser.GameObjects.Container;
  inner: Phaser.GameObjects.Container;
  legA: Phaser.GameObjects.Rectangle;
  legB: Phaser.GameObjects.Rectangle;
  label: Phaser.GameObjects.Text;
}

interface SawNode {
  node: Phaser.GameObjects.Container;
  inner: Phaser.GameObjects.Container;
}

interface BatNode {
  node: Phaser.GameObjects.Container;
  inner: Phaser.GameObjects.Container;
}

interface FxNode {
  text: Phaser.GameObjects.Text;
  age: number;
  baseY: number;
  active: boolean;
}

type TouchZone = "l" | "r" | "j";

export interface CaveSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

/** Phaser view for cave-explorer; rules and campaign state live in logic/session. */
export class CaveExplorerScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: CaveSceneHooks;
  private readonly session: CaveSession;

  private world: Phaser.GameObjects.Container | null = null;
  private bgLayer: Phaser.GameObjects.Graphics | null = null;
  private staticLayer: Phaser.GameObjects.Graphics | null = null;
  private crumbleLayer: Phaser.GameObjects.Graphics | null = null;
  private stalLayer: Phaser.GameObjects.Graphics | null = null;
  private gemLayer: Phaser.GameObjects.Container | null = null;
  private sawLayer: Phaser.GameObjects.Container | null = null;
  private batLayer: Phaser.GameObjects.Container | null = null;
  private racerLayer: Phaser.GameObjects.Container | null = null;
  private fxLayer: Phaser.GameObjects.Container | null = null;
  private countText: Phaser.GameObjects.Text | null = null;
  private countHint: Phaser.GameObjects.Text | null = null;
  private hintText: Phaser.GameObjects.Text | null = null;

  private gemNodes: Phaser.GameObjects.Container[] = [];
  private sawNodes: SawNode[] = [];
  private batNodes: BatNode[] = [];
  private racerNodes: RacerNode[] = [];
  private levelTexts: Phaser.GameObjects.Text[] = [];
  private fxNodes: FxNode[] = [];

  private metrics: WorldMetrics = { originX: 0, originY: 0, scale: 1 };
  private levelKey = "";
  private camX = 0;
  private hudAccumulator = 0;

  private readonly keys = { left: false, right: false, jump: false };
  private jumpEdge = false;
  private padJump = false;
  private readonly touchZones = new Map<number, TouchZone>();
  private pointerJump = false;
  private padVisible = false;

  constructor(shell: GameShell, hooks: CaveSceneHooks) {
    super("cave-explorer");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new CaveSession({
      onHud: () => this.updateHud(),
      onRaceEnd: (result) => this.handleRaceEnd(result),
      onEvent: (event) => this.handleRaceEvent(event),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.world = this.add.container(0, 0);
    this.bgLayer = this.add.graphics();
    this.staticLayer = this.add.graphics();
    this.crumbleLayer = this.add.graphics();
    this.gemLayer = this.add.container(0, 0);
    this.stalLayer = this.add.graphics();
    this.sawLayer = this.add.container(0, 0);
    this.batLayer = this.add.container(0, 0);
    this.racerLayer = this.add.container(0, 0);
    this.fxLayer = this.add.container(0, 0);

    this.countText = this.add
      .text(0, 0, "", {
        fontFamily: "monospace",
        fontSize: "92px",
        fontStyle: "bold",
        color: COUNT_INK,
        stroke: "#0e1322",
        strokeThickness: 10,
        align: "center",
      })
      .setOrigin(0.5);
    this.countHint = this.add
      .text(0, 0, "GET READY", {
        fontFamily: "monospace",
        fontSize: "13px",
        fontStyle: "bold",
        color: MUTED_INK,
        align: "center",
      })
      .setOrigin(0.5);
    this.hintText = this.add
      .text(0, 0, "", {
        fontFamily: "monospace",
        fontSize: "13px",
        fontStyle: "bold",
        color: "#fde047",
        backgroundColor: "rgba(14,19,34,0.72)",
        padding: { x: 8, y: 4 },
      })
      .setOrigin(0.5)
      .setVisible(false);

    this.world.add([
      this.bgLayer,
      this.staticLayer,
      this.crumbleLayer,
      this.gemLayer,
      this.stalLayer,
      this.sawLayer,
      this.batLayer,
      this.racerLayer,
      this.fxLayer,
      this.countText,
      this.countHint,
      this.hintText,
    ]);

    this.buildRacers();
    for (let index = 0; index < 16; index += 1) {
      const text = this.add
        .text(0, 0, "", {
          fontFamily: "monospace",
          fontSize: "16px",
          fontStyle: "bold",
          color: INK,
        })
        .setOrigin(0.5)
        .setVisible(false);
      this.fxLayer.add(text);
      this.fxNodes.push({ text, age: 0, baseY: 0, active: false });
    }

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);

    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.updateHud();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.off("pointerdown", this.onPointerDown, this);
      this.input.off("pointermove", this.onPointerMove, this);
      this.input.off("pointerup", this.onPointerUp, this);
      this.input.off("pointerupoutside", this.onPointerUp, this);
      this.input.off("pointercancel", this.onPointerUp, this);
      this.input.keyboard?.removeAllListeners();
    });
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(0.05, delta / 1000);
    this.pollPad();
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    if (!frozen) this.session.advance(dt, this.readInput());
    else this.clearEdges();
    this.render(dt);
    this.hudAccumulator += delta;
    if (this.hudAccumulator >= HUD_INTERVAL_MS) {
      this.hudAccumulator = 0;
      this.updateHud();
    }
  }

  /* ------------------------------- public API ------------------------------ */

  setPaused(paused: boolean): void {
    if (paused) {
      this.clearAll();
      this.scene.pause();
    } else {
      this.scene.resume();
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

  goLevel(delta: number): void {
    const target = this.session.levelIndex + delta;
    if (!this.session.canNavigate(target)) return;
    this.closeDialogs();
    this.session.goTo(target);
    this.resetView();
  }

  get cheatState(): Readonly<Record<CheatKey, boolean>> {
    return this.session.cheats;
  }

  toggleCheat(key: CheatKey): boolean {
    const on = this.session.toggleCheat(key);
    this.updateHud();
    return on;
  }

  disableCheats(): void {
    this.session.disableCheats();
    this.updateHud();
  }

  applyCheatAction(action: CheatAction): void {
    this.session.applyCheatAction(action);
    this.updateHud();
  }

  hint(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.session.hint();
  }

  private resetView(): void {
    this.levelKey = "";
    this.clearFx();
    this.updateHud();
  }

  /* ---------------------------------- input --------------------------------- */

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    keyboard?.on("keydown-LEFT", () => (this.keys.left = true));
    keyboard?.on("keyup-LEFT", () => (this.keys.left = false));
    keyboard?.on("keydown-A", () => (this.keys.left = true));
    keyboard?.on("keyup-A", () => (this.keys.left = false));
    keyboard?.on("keydown-RIGHT", () => (this.keys.right = true));
    keyboard?.on("keyup-RIGHT", () => (this.keys.right = false));
    keyboard?.on("keydown-D", () => (this.keys.right = true));
    keyboard?.on("keyup-D", () => (this.keys.right = false));
    for (const key of ["UP", "W", "SPACE"]) {
      keyboard?.on(`keydown-${key}`, () => {
        if (!this.keys.jump) this.jumpEdge = true;
        this.keys.jump = true;
      });
      keyboard?.on(`keyup-${key}`, () => (this.keys.jump = false));
    }
    keyboard?.on("keydown-H", () => this.toggleHelp());
    keyboard?.on("keydown-C", () => this.toggleCheats());
    keyboard?.on("keydown-I", () => this.hint());
    keyboard?.on("keydown-R", () => {
      if (!this.shell.isDialogOpen()) this.restartLevel();
    });
    keyboard?.on("keydown-BRACKETLEFT", () => this.goLevel(-1));
    keyboard?.on("keydown-BRACKETRIGHT", () => this.goLevel(1));
    keyboard?.on("keydown-B", () => this.togglePad());

    this.input.on("pointerdown", this.onPointerDown, this);
    this.input.on("pointermove", this.onPointerMove, this);
    this.input.on("pointerup", this.onPointerUp, this);
    this.input.on("pointerupoutside", this.onPointerUp, this);
    this.input.on("pointercancel", this.onPointerUp, this);
    this.input.mouse?.disableContextMenu();
  }

  private pollPad(): void {
    if (this.shell.consumePress(0, "jump")) this.padJump = true;
    if (this.shell.consumePress(0, "up")) this.padJump = true;
    if (this.shell.consumePress(0, "hint")) this.hint();
  }

  private readInput(): PlayerInput {
    let left = this.keys.left;
    let right = this.keys.right;
    let jump = this.keys.jump || this.pointerJump;
    for (const zone of this.touchZones.values()) {
      if (zone === "l") left = true;
      else if (zone === "r") right = true;
      else jump = true;
    }
    left = left || this.shell.isControlDown(0, "left");
    right = right || this.shell.isControlDown(0, "right");
    jump =
      jump ||
      this.shell.isControlDown(0, "jump") ||
      this.shell.isControlDown(0, "up");
    const jumpPressed = this.jumpEdge || this.padJump;
    this.clearEdges();
    return { l: left, r: right, jh: jump, jp: jumpPressed };
  }

  private clearEdges(): void {
    this.jumpEdge = false;
    this.padJump = false;
  }

  private clearAll(): void {
    this.keys.left = false;
    this.keys.right = false;
    this.keys.jump = false;
    this.pointerJump = false;
    this.touchZones.clear();
    this.clearEdges();
  }

  private zoneAt(pointer: Phaser.Input.Pointer): TouchZone {
    const logicalX = (pointer.x - this.metrics.originX) / this.metrics.scale;
    const ratio = clamp(logicalX / VIEW_W, 0, 1);
    return ratio < 0.34 ? "l" : ratio < 0.62 ? "r" : "j";
  }

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (!pointer.wasTouch) {
      if (pointer.button === 0) this.pointerJump = true;
      return;
    }
    this.touchZones.set(pointer.id, this.zoneAt(pointer));
  }

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    if (!this.touchZones.has(pointer.id)) return;
    this.touchZones.set(pointer.id, this.zoneAt(pointer));
  }

  private onPointerUp(pointer: Phaser.Input.Pointer): void {
    if (!pointer.wasTouch) this.pointerJump = false;
    else this.touchZones.delete(pointer.id);
  }

  private toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    if (this.shell.isDialogOpen()) return;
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

  private togglePad(): void {
    this.padVisible = !this.padVisible;
    this.shell.setPadsVisible(this.padVisible);
    this.layout();
  }

  private closeDialogs(): void {
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("result");
  }

  /* --------------------------------- layout --------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const margin = 8;
    const padReserve = this.padVisible ? Math.min(120, height * 0.2) : 0;
    const availableW = Math.max(160, width - margin * 2);
    const availableH = Math.max(180, height - margin * 2 - padReserve);
    const scale = clamp(Math.min(availableW / VIEW_W, availableH / VIEW_H), 0.15, 3);
    this.metrics = {
      originX: (width - VIEW_W * scale) / 2,
      originY: margin + Math.max(0, (availableH - VIEW_H * scale) / 2),
      scale,
    };
    this.world?.setScale(scale);
  }

  /* -------------------------------- rendering ------------------------------- */

  private render(dt: number): void {
    const level = this.session.level;
    const state = this.session.state;
    this.syncLevel(level);
    const player = this.session.player;
    const follow = player.dead && !player.fin ? this.session.rival : player;
    this.camX = camClamp(follow.x + PW / 2, level.worldW);
    this.world?.setPosition(this.metrics.originX - this.camX * this.metrics.scale, this.metrics.originY);
    this.drawCrumbles(level, state);
    this.drawStalactites(level, state);
    this.syncSaws(level, state.t);
    this.syncBats(level, state.t);
    this.syncGems();
    this.syncRacers();
    this.syncCountdown();
    this.syncHint();
    this.updateFx(dt);
  }

  private syncLevel(level: CaveLevel): void {
    const key = `${this.session.levelIndex}:${level.seed}:${level.worldW}:${level.gems.length}`;
    if (key === this.levelKey) return;
    this.levelKey = key;
    this.rebuildLevel(level);
  }

  private rebuildLevel(level: CaveLevel): void {
    for (const node of this.gemNodes) node.destroy();
    for (const entry of this.sawNodes) entry.node.destroy();
    for (const entry of this.batNodes) entry.node.destroy();
    for (const text of this.levelTexts) text.destroy();
    this.gemNodes = [];
    this.sawNodes = [];
    this.batNodes = [];
    this.levelTexts = [];
    this.clearFx();

    this.drawBackdrop(level);
    this.drawStatic(level);
    this.buildGems(level);
    this.buildSaws(level);
    this.buildBats(level);
  }

  private drawBackdrop(level: CaveLevel): void {
    const g = this.bgLayer;
    if (!g) return;
    g.clear();
    g.fillStyle(CAVE_BG, 1);
    g.fillRect(0, 0, level.worldW, VIEW_H);
    g.fillStyle(CAVE_DECOR, 1);
    for (let x = 40; x < level.worldW; x += 130) {
      const len = 40 + ((x * 7) % 60);
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x + 14, len);
      g.lineTo(x + 28, 0);
      g.closePath();
      g.fillPath();
    }
  }

  private drawStatic(level: CaveLevel): void {
    const g = this.staticLayer;
    if (!g) return;
    g.clear();

    for (const ground of level.ground) {
      g.fillStyle(GROUND, 1);
      g.fillRoundedRect(ground.x, ground.y, ground.w, ground.h, 6);
      g.fillStyle(GROUND_TOP, 1);
      g.fillRoundedRect(ground.x, ground.y, ground.w, 8, 4);
    }

    for (const plat of level.plats) {
      if (plat.kind === "c") continue;
      g.fillStyle(PLATFORM, 1);
      g.fillRoundedRect(plat.x, plat.y, plat.w, plat.h, 6);
      g.lineStyle(1.5, PLATFORM_EDGE, 1);
      g.strokeRoundedRect(plat.x, plat.y, plat.w, plat.h, 6);
    }

    for (const spike of level.spikes) {
      const count = Math.max(1, Math.round(spike.w / 20));
      const width = spike.w / count;
      g.fillStyle(SPIKE, 1);
      g.lineStyle(1.2, SPIKE_EDGE, 1);
      for (let i = 0; i < count; i += 1) {
        const x0 = spike.x + i * width;
        g.beginPath();
        g.moveTo(x0, spike.y + spike.h);
        g.lineTo(x0 + width / 2, spike.y);
        g.lineTo(x0 + width, spike.y + spike.h);
        g.closePath();
        g.fillPath();
        g.strokePath();
      }
    }

    for (const cp of level.cps) {
      g.fillStyle(0x78350f, 1);
      g.fillRoundedRect(cp.x + 8, cp.y + 12, 5, 34, 2);
      g.fillStyle(FLAME, 1);
      g.beginPath();
      g.moveTo(cp.x + 10.5, cp.y + 12);
      g.lineTo(cp.x + 5, cp.y + 2);
      g.lineTo(cp.x + 10.5, cp.y - 8);
      g.lineTo(cp.x + 16, cp.y + 2);
      g.closePath();
      g.fillPath();
      g.fillStyle(FLAME_CORE, 1);
      g.fillCircle(cp.x + 10.5, cp.y + 4, 3);
    }

    const e = level.exit;
    g.fillStyle(0x0b1020, 1);
    g.fillRoundedRect(e.x, e.y, e.w, e.h, 18);
    g.lineStyle(3, EXIT_GREEN, 1);
    g.strokeRoundedRect(e.x, e.y, e.w, e.h, 18);
    g.beginPath();
    g.moveTo(e.x + 12, e.y + e.h - 6);
    g.lineTo(e.x + 12, e.y + e.h - 46);
    g.lineTo(e.x + 42, e.y + e.h - 46);
    g.lineTo(e.x + 42, e.y + e.h - 6);
    g.lineStyle(3, EXIT_GREEN, 1);
    g.strokePath();

    const label = this.add
      .text(e.x + e.w / 2, e.y - 10, "EXIT", {
        fontFamily: "monospace",
        fontSize: "13px",
        fontStyle: "bold",
        color: "#34d399",
      })
      .setOrigin(0.5);
    this.racerLayer?.add(label);
    this.levelTexts.push(label);
  }

  private buildGems(level: CaveLevel): void {
    const layer = this.gemLayer;
    if (!layer) return;
    for (const gem of level.gems) {
      const diamond = this.add.rectangle(0, 0, 15, 15, 0x22d3ee).setAngle(45);
      diamond.setStrokeStyle(2, 0x0e7490);
      const facet = this.add.rectangle(0, -2, 6, 6, 0xa5f3fc).setAngle(45);
      const node = this.add.container(gem.x + 10, gem.y + 10, [diamond, facet]);
      layer.add(node);
      this.gemNodes.push(node);
    }
  }

  private buildSaws(level: CaveLevel): void {
    const layer = this.sawLayer;
    if (!layer) return;
    for (const saw of level.saws) {
      const node = this.add.container(0, 0);
      const inner = this.add.container(0, 0);
      const g = this.add.graphics();
      g.fillStyle(SAW, 1);
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * Math.PI * 2;
        const x1 = Math.cos(a) * saw.r;
        const y1 = Math.sin(a) * saw.r;
        const a2 = a + 0.22;
        const x2 = Math.cos(a2) * (saw.r + 6);
        const y2 = Math.sin(a2) * (saw.r + 6);
        const a3 = a + 0.44;
        const x3 = Math.cos(a3) * saw.r;
        const y3 = Math.sin(a3) * saw.r;
        g.beginPath();
        g.moveTo(x1, y1);
        g.lineTo(x2, y2);
        g.lineTo(x3, y3);
        g.closePath();
        g.fillPath();
      }
      g.fillStyle(SAW, 1);
      g.fillCircle(0, 0, saw.r);
      g.lineStyle(2, SAW_EDGE, 1);
      g.strokeCircle(0, 0, saw.r);
      g.fillStyle(SAW_EDGE, 1);
      g.fillCircle(0, 0, 4);
      inner.add(g);
      node.add(inner);
      layer.add(node);
      this.sawNodes.push({ node, inner });
    }
  }

  private buildBats(level: CaveLevel): void {
    const layer = this.batLayer;
    if (!layer) return;
    for (let index = 0; index < level.bats.length; index += 1) {
      const node = this.add.container(0, 0);
      const inner = this.add.container(0, 0);
      const wings = this.add.graphics();
      wings.fillStyle(BAT_WING, 1);
      wings.beginPath();
      wings.moveTo(-6, -1);
      wings.lineTo(-22, -7);
      wings.lineTo(-16, 4);
      wings.closePath();
      wings.fillPath();
      wings.beginPath();
      wings.moveTo(6, -1);
      wings.lineTo(22, -7);
      wings.lineTo(16, 4);
      wings.closePath();
      wings.fillPath();
      const body = this.add.ellipse(0, 0, 18, 13, BAT_BODY).setStrokeStyle(1.5, BAT_EDGE);
      const earL = this.add.triangle(-4, -6, 0, 0, 4, 0, 2, -5, BAT_EDGE);
      const earR = this.add.triangle(4, -6, 0, 0, 4, 0, 2, -5, BAT_EDGE);
      const eyeL = this.add.circle(-3, -1, 1.4, 0x1e1b4b);
      const eyeR = this.add.circle(3, -1, 1.4, 0x1e1b4b);
      inner.add([wings, body, earL, earR, eyeL, eyeR]);
      node.add(inner);
      layer.add(node);
      this.batNodes.push({ node, inner });
    }
  }

  private drawCrumbles(level: CaveLevel, state: RaceState): void {
    const g = this.crumbleLayer;
    if (!g) return;
    g.clear();
    for (const plat of level.plats) {
      if (plat.kind !== "c") continue;
      const crumble = state.cr[plat.ci ?? -1];
      if (!crumble) continue;
      let offsetX = 0;
      let offsetY = 0;
      let alpha = 1;
      if (crumble.s === 1) offsetX = Math.sin(state.t * 40 + (plat.ci ?? 0)) * 2;
      else if (crumble.s === 2) {
        offsetY = Math.min(crumble.t * 520, 620);
        alpha = Math.max(0, 1 - crumble.t * 1.3);
      }
      if (alpha <= 0) continue;
      g.fillStyle(CRUMBLE, alpha);
      g.fillRoundedRect(plat.x + offsetX, plat.y + offsetY, plat.w, plat.h, 6);
      g.lineStyle(1.5, CRUMBLE_EDGE, alpha);
      g.strokeRoundedRect(plat.x + offsetX, plat.y + offsetY, plat.w, plat.h, 6);
      g.lineStyle(1.5, CRUMBLE_CRACK, alpha);
      g.lineBetween(
        plat.x + offsetX + plat.w * 0.3,
        plat.y + offsetY,
        plat.x + offsetX + plat.w * 0.3 + 4,
        plat.y + offsetY + plat.h,
      );
      g.lineBetween(
        plat.x + offsetX + plat.w * 0.65,
        plat.y + offsetY,
        plat.x + offsetX + plat.w * 0.65 - 4,
        plat.y + offsetY + plat.h,
      );
    }
  }

  private drawStalactites(level: CaveLevel, state: RaceState): void {
    const g = this.stalLayer;
    if (!g) return;
    g.clear();
    level.stals.forEach((stal, index) => {
      const st = state.st[index];
      if (!st || st.s === 3) return;
      const x = stal.x + (st.s === 1 ? Math.sin(state.t * 50) * 2 : 0);
      const y = st.s === 2 ? st.y : ST_Y0;
      const alpha = st.s === 1 ? 0.6 + Math.abs(Math.sin(state.t * 20)) * 0.4 : 1;
      g.fillStyle(STAL, alpha);
      g.lineStyle(1.5, STAL_EDGE, alpha);
      g.beginPath();
      g.moveTo(x - 8, y);
      g.lineTo(x + 8, y);
      g.lineTo(x, y + ST_LEN);
      g.closePath();
      g.fillPath();
      g.strokePath();
    });
  }

  private syncSaws(level: CaveLevel, t: number): void {
    level.saws.forEach((saw, index) => {
      const node = this.sawNodes[index];
      if (!node) return;
      node.node.setPosition(sawX(saw, t), saw.y);
      node.inner.setRotation(Phaser.Math.DegToRad((t * 240) % 360));
    });
  }

  private syncBats(level: CaveLevel, t: number): void {
    level.bats.forEach((bat, index) => {
      const node = this.batNodes[index];
      if (!node) return;
      const [bx, by] = batPos(bat, t);
      node.node.setPosition(bx, by);
      const span = bat.x1 - bat.x0;
      const u = span > 0 ? ((t * bat.v) / span + bat.ph) % 2 : 0;
      node.inner.setScale(u < 1 ? 1 : -1, 1);
    });
  }

  private syncGems(): void {
    const { player, rival } = this.session;
    this.gemNodes.forEach((node, index) => {
      node.setVisible(!player.gems[index] && !rival.gems[index]);
    });
  }

  private buildRacers(): void {
    const layer = this.racerLayer;
    if (!layer) return;
    for (let slot = 0; slot < 2; slot += 1) {
      const colors = SLOT_COLORS[slot] ?? SLOT_COLORS[0];
      const label = this.add
        .text(PW / 2, -8, slot === 0 ? "YOU" : "BOT", {
          fontFamily: "monospace",
          fontSize: "9px",
          fontStyle: "bold",
          color: slot === 0 ? INK : MUTED_INK,
        })
        .setOrigin(0.5);
      const inner = this.add.container(0, 0);
      const legA = this.add.rectangle(5, 26, 6, 8, colors.dark).setOrigin(0, 0);
      const legB = this.add.rectangle(15, 26, 6, 8, colors.dark).setOrigin(0, 0);
      const pack = this.add.rectangle(-1, 13, 5, 11, colors.dark).setOrigin(0, 0);
      const body = this.add
        .rectangle(2, 8, 22, 20, colors.main)
        .setOrigin(0, 0)
        .setStrokeStyle(2, colors.dark);
      const cap = this.add.rectangle(2, 6, 22, 9, colors.dark).setOrigin(0, 0);
      const visor = this.add
        .circle(21, 10, 3, 0xfde047)
        .setStrokeStyle(1, colors.dark);
      const eye = this.add.circle(17, 18, 2.2, 0x0b1020);
      const mouth = this.add.rectangle(14, 23, 5, 1.6, 0x0b1020).setOrigin(0, 0.5);
      inner.add([legA, legB, pack, body, cap, visor, eye, mouth]);
      const root = this.add.container(0, 0, [inner, label]);
      layer.add(root);
      this.racerNodes.push({ root, inner, legA, legB, label });
    }
  }

  private syncRacers(): void {
    const state = this.session.state;
    for (let slot = 0; slot < 2; slot += 1) {
      const racer = state.racers[slot];
      const node = this.racerNodes[slot];
      if (!racer || !node) continue;
      node.root.setPosition(racer.x, racer.y);
      node.inner.setScale(racer.face < 0 ? -1 : 1, 1);
      node.inner.setX(racer.face < 0 ? PW : 0);
      const running = racer.og && Math.abs(racer.vx) > 10 && !racer.dead && racer.go;
      const swing = running ? Math.sin(state.t * 24) * 2.5 : 0;
      node.legA.setY(26 + swing);
      node.legB.setY(26 - swing);
      let alpha = 1;
      if (racer.dead) alpha = 0.22;
      else if (!racer.go) alpha = 0.45;
      else if (racer.inv > 0) alpha = Math.sin(state.t * 30) > 0 ? 0.35 : 1;
      node.root.setAlpha(alpha);
    }
  }

  private syncCountdown(): void {
    const text = this.countText;
    const hint = this.countHint;
    if (!text || !hint) return;
    const state = this.session.state;
    const left = Math.min(state.rel[0], state.rel[1]) - state.t;
    if (state.phase === "play" && left > 0) {
      text.setVisible(true).setText(String(Math.max(1, Math.ceil(left))));
      text.setColor(COUNT_INK);
      hint.setVisible(true);
    } else if (state.phase === "play" && left > -0.7) {
      text.setVisible(true).setText("GO!").setColor(GO_INK);
      hint.setVisible(false);
    } else {
      text.setVisible(false);
      hint.setVisible(false);
    }
    text.setPosition(this.camX + VIEW_W / 2, 236);
    hint.setPosition(this.camX + VIEW_W / 2, 278);
  }

  private syncHint(): void {
    const hint = this.hintText;
    if (!hint) return;
    if (this.session.hintTime <= 0 || this.session.over) {
      hint.setVisible(false);
      return;
    }
    const player = this.session.player;
    const remaining = Math.max(0, Math.round(this.session.level.exit.x - player.x));
    hint
      .setVisible(true)
      .setText(`EXIT \u2192 ${remaining}px`)
      .setPosition(player.x + PW / 2, player.y - 26);
  }

  private handleRaceEvent(event: RaceEvent): void {
    const racers = this.session.state.racers;
    switch (event.kind) {
      case "gem":
        this.popText(
          event.x + 10,
          event.y - 4,
          `+${GEM_SCORE}`,
          SLOT_COLORS[event.racer]?.css ?? INK,
        );
        break;
      case "cp":
        if (event.racer === 0) this.popText(event.x + 10, event.y - 30, "CHECKPOINT", "#fbbf24");
        break;
      case "hurt": {
        const racer = racers[event.racer];
        if (racer) this.popText(racer.x + PW / 2, racer.y - 6, "-1", "#f87171");
        break;
      }
      case "go": {
        const racer = racers[event.racer];
        if (racer) this.popText(racer.x + PW / 2, racer.y - 14, "GO!", INK);
        break;
      }
      case "fin": {
        const racer = racers[event.racer];
        if (racer) this.popText(racer.x + PW / 2, racer.y - 14, "FINISH!", "#34d399");
        break;
      }
      case "dead": {
        const racer = racers[event.racer];
        if (racer) this.popText(racer.x + PW / 2, racer.y - 14, "DOWN", MUTED_INK);
        break;
      }
      case "shatter":
        this.popText(event.x, event.y - 12, "!", "#94a3b8");
        break;
    }
  }

  private popText(x: number, y: number, message: string, color: string): void {
    const node = this.fxNodes.find((entry) => !entry.active);
    if (!node) return;
    node.active = true;
    node.age = 0;
    node.baseY = y;
    node.text.setText(message).setColor(color).setPosition(x, y).setAlpha(1).setVisible(true);
  }

  private updateFx(dt: number): void {
    for (const node of this.fxNodes) {
      if (!node.active) continue;
      node.age += dt;
      const k = node.age / FX_LIFE;
      if (k >= 1) {
        node.active = false;
        node.text.setVisible(false);
        continue;
      }
      node.text.setY(node.baseY - 30 * k);
      node.text.setAlpha(1 - k);
    }
  }

  private clearFx(): void {
    for (const node of this.fxNodes) {
      node.active = false;
      node.text.setVisible(false);
    }
  }

  /* ---------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const session = this.session;
    const hp = session.hp;
    this.shell.setChip(
      "level",
      session.endless ? `E${session.levelIndex}` : `${session.levelIndex}/${CAMPAIGN_LEVELS}`,
    );
    this.shell.setChip("status", session.statusText());
    this.shell.setChip("hearts", "\u2665".repeat(hp) + "\u2661".repeat(Math.max(0, HP0 - hp)));
    this.shell.setChip("gems", `${session.gems}/${session.gemsTotal}`);
    this.shell.setChip("time", `${session.elapsed}s`);
    this.shell.setChip("par", `${session.level.parTime}s`);
    const best = session.bestForLevel;
    this.shell.setChip("best", best === null ? "\u2013" : `${best}s`);
    this.shell.setChip("rival", `BOT ${"\u2665".repeat(session.rivalHp)}`);
  }

  private handleRaceEnd(result: CaveResult): void {
    this.updateHud();
    const title = result.draw
      ? "Draw"
      : result.won
        ? "You escaped!"
        : result.reason === "dead"
          ? "Out of hearts"
          : "Bot wins";
    const lines: string[] = [
      `Level ${result.level} \u00b7 ${result.name}`,
      `Gems ${result.gems}/${result.gemsTotal} \u00b7 ${result.time}s \u00b7 par ${result.par}s \u00b7 ${result.score} pts`,
    ];
    if (result.best) lines.push("New best time for this level!");
    else if (result.bestTime !== null) lines.push(`Best ${result.bestTime}s.`);
    if (result.assisted) lines.push("Assisted run \u2014 the campaign does not advance.");
    if (result.won && !result.assisted) {
      if (result.campaignComplete) lines.push("Campaign complete! Endless 101+ unlocked.");
      else lines.push(`Level ${result.level} cleared \u2014 next: ${result.level + 1}.`);
    } else if (result.endless && result.won) {
      lines.push(`Endless ${result.level} cleared.`);
    }

    const actions: DialogAction[] = [{ label: "Replay", onClick: () => this.restartLevel() }];
    if (result.won) {
      actions.push({
        label: result.level >= CAMPAIGN_LEVELS ? "Start endless" : "Next level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    } else {
      actions.push({ label: "Try again", variant: "primary", onClick: () => this.restartLevel() });
    }

    this.shell.showDialog("result", {
      title,
      body: lines.join(" "),
      actions,
    });
  }
}

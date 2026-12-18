/*
 * Phaser view for Cave Explorer. Rules, physics and race state live in
 * logic.ts/session.ts; this file draws the scrolling cave, hazards, racers and
 * effects in the shared pixel kit (VGA palette, bevels, dither, bitmap
 * sprites), and turns keyboard, pointer and touch-pad input into session input.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import { tokenColor } from "../../assets/tokens";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  bitmapTexture,
  cartridge,
  ditherEllipse,
  ditherFill,
  hardShadow,
  hex,
  patternTexture,
  pixelEllipse,
  pixelEllipseOutline,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  snapToPalette,
  wellRect,
} from "../../engine/pixel";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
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

const C = cartridge("cave-explorer");

/** Theme background snapped onto the VGA set; the cave itself is cartridge navy. */
const BACKGROUND = snapToPalette(tokenColor("color-bg", "dark") ?? 0x0e1322);

/** Cave props: the cartridge carries the identity, these are the materials. */
const ART = {
  backdrop: C.field,
  backdropDeep: C.fieldDeep,
  backdropEdge: VGA.navy,
  rock: C.surface,
  rockLight: MIX.brownLight,
  rockMid: VGA.olive,
  rockDark: C.surfaceDeep,
  ink: VGA.black,
  silver: VGA.silver,
  silverLight: MIX.silverLight,
  danger: C.danger,
  dangerDeep: MIX.deepPurple,
  reward: C.reward,
  prop: C.prop,
} as const;

/** Legacy racer hues snapped onto the palette: cyan miner vs amber bot. */
const SLOT_COLORS = [
  { main: snapToPalette(0x38bdf8), dark: MIX.deepNavy, css: hex(snapToPalette(0x38bdf8)) },
  { main: snapToPalette(0xfbbf24), dark: VGA.maroon, css: hex(snapToPalette(0xfbbf24)) },
] as const;

const INK = hex(VGA.white);
const MUTED_INK = hex(VGA.silver);
const COUNT_INK = hex(VGA.white);
const GO_INK = hex(VGA.lime);

const HUD_INTERVAL_MS = 100;
const FX_LIFE = 0.7;
/** Saw rotation updates in 45-degree frames so the pixels stay square. */
const SAW_STEP = Math.PI / 4;

/** 13x13 miner bust; legs are separate rectangles below it. */
const MINER_ROWS = [
  "....HHHHH....",
  "...HHHHHHH...",
  "...HHLLLHH...",
  "...HHHHHHH...",
  "...HFFFFFH...",
  "...HFKFKFH...",
  "...HFFFFFH...",
  "....FFFFF....",
  "..HHHHHHHHH..",
  ".HHHBBBBHHHH.",
  ".HHBBBBBBHH..",
  "..HBBBBBBH...",
  "..HBBBBBBH...",
] as const;

const GEM_ROWS = [
  "....K....",
  "...KLK...",
  "..KLWLK..",
  ".KLWWWLK.",
  "KLWWLLWLK",
  ".KLLLLLK.",
  "..KLLLK..",
  "...KLK...",
  "....K....",
] as const;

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
  private caveBackdrop: Phaser.GameObjects.TileSprite | null = null;
  private bgLayer: Phaser.GameObjects.Graphics | null = null;
  private staticLayer: Phaser.GameObjects.Graphics | null = null;
  private crumbleLayer: Phaser.GameObjects.Graphics | null = null;
  private stalLayer: Phaser.GameObjects.Graphics | null = null;
  private gemLayer: Phaser.GameObjects.Container | null = null;
  private sawLayer: Phaser.GameObjects.Container | null = null;
  private batLayer: Phaser.GameObjects.Container | null = null;
  private racerLayer: Phaser.GameObjects.Container | null = null;
  private fxLayer: Phaser.GameObjects.Container | null = null;
  private countBox: Phaser.GameObjects.Graphics | null = null;
  private countText: Phaser.GameObjects.Text | null = null;
  private countHint: Phaser.GameObjects.Text | null = null;
  private hintBox: Phaser.GameObjects.Graphics | null = null;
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
    this.caveBackdrop = this.add
      .tileSprite(
        0,
        0,
        VIEW_W,
        VIEW_H,
        patternTexture(this, "cave-rock", ART.backdrop, ART.backdropDeep, DITHER.check50, 2),
      )
      .setOrigin(0, 0);
    this.bgLayer = this.add.graphics();
    this.staticLayer = this.add.graphics();
    this.crumbleLayer = this.add.graphics();
    this.gemLayer = this.add.container(0, 0);
    this.stalLayer = this.add.graphics();
    this.sawLayer = this.add.container(0, 0);
    this.batLayer = this.add.container(0, 0);
    this.racerLayer = this.add.container(0, 0);
    this.fxLayer = this.add.container(0, 0);

    this.countBox = this.add.graphics();
    this.countText = this.add
      .text(0, 0, "", pixelTextStyle(32, COUNT_INK, { family: "display" }))
      .setOrigin(0.5);
    this.countHint = this.add
      .text(0, 0, "GET READY", pixelTextStyle(12, hex(VGA.black), { bold: true }))
      .setOrigin(0.5);
    this.hintBox = this.add.graphics();
    this.hintText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(VGA.black), { bold: true }))
      .setOrigin(0.5)
      .setVisible(false);

    this.world.add([
      this.caveBackdrop,
      this.bgLayer,
      this.staticLayer,
      this.crumbleLayer,
      this.gemLayer,
      this.stalLayer,
      this.sawLayer,
      this.batLayer,
      this.racerLayer,
      this.fxLayer,
      this.countBox,
      this.countText,
      this.countHint,
      this.hintBox,
      this.hintText,
    ]);

    this.buildRacers();
    for (let index = 0; index < 16; index += 1) {
      const text = this.add
        .text(0, 0, "", pixelTextStyle(16, INK, { bold: true }))
        .setOrigin(0.5)
        .setVisible(false);
      text.setShadow(1, 1, hex(VGA.black), 0, true, true);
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

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    this.closeDialogs();
    this.session.newGame();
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

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.closeDialogs();
    this.session.cheatLoad(Math.max(1, Math.floor(index)));
    this.resetView();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    return {
      level: session.levelIndex,
      hint: `Levels 1-${CAMPAIGN_LEVELS} campaign, 101+ endless. Jumps are practice runs.`,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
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
      originX: Math.round((width - VIEW_W * scale) / 2),
      originY: margin + Math.round(Math.max(0, (availableH - VIEW_H * scale) / 2)),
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
    this.world?.setPosition(
      Math.round(this.metrics.originX - this.camX * this.metrics.scale),
      Math.round(this.metrics.originY),
    );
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

    this.caveBackdrop?.setSize(Math.round(level.worldW), VIEW_H);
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
    const width = Math.round(level.worldW);

    // Jagged ceiling lip in two navy steps, with a dithered underside.
    for (let x = 0; x < width; x += 8) {
      const depth = 8 + (Math.floor(x / 8) % 4) * 6;
      pixelRect(g, x, 0, 8, depth, MIX.deepNavy);
    }
    for (let x = 0; x < width; x += 4) {
      const depth = 8 + (Math.floor(x / 8) % 4) * 6;
      pixelRect(g, x, depth, 4, 2, ART.backdropEdge);
    }

    // Distant stalactite silhouettes.
    for (let x = 40; x < width; x += 130) {
      const len = 36 + ((x * 7) % 64);
      for (let row = 0; row < len; row += 2) {
        const half = Math.max(1, Math.round(9 * (1 - row / len)));
        pixelRect(g, x - half, 16 + row, half * 2, 2, MIX.deepNavy);
        if (row % 6 === 0) pixelRect(g, x - half, 16 + row, 2, 2, ART.backdropEdge);
      }
    }
  }

  private drawStatic(level: CaveLevel): void {
    const g = this.staticLayer;
    if (!g) return;
    g.clear();

    for (const ground of level.ground) {
      const x = Math.round(ground.x);
      const y = Math.round(ground.y);
      const w = Math.round(ground.w);
      const hgt = Math.round(ground.h);
      // Brown rock with a lit lip and a black underside.
      bevelRect(g, x, y, w, hgt, {
        fill: ART.rock,
        light: ART.rockLight,
        dark: ART.ink,
        thickness: 2,
      });
      pixelRect(g, x + 2, y + 2, w - 4, 6, ART.rockLight);
      pixelRect(g, x + 2, y + 8, w - 4, 2, ART.rockMid);
      ditherFill(
        g,
        x + 2,
        y + 12,
        w - 4,
        Math.min(16, hgt - 18),
        ART.rock,
        ART.rockDark,
        DITHER.check25,
        4,
      );
      pixelRect(g, x + 2, y + hgt - 6, w - 4, 4, MIX.deepMaroon);
      for (let crack = x + 64; crack < x + w - 40; crack += 180) {
        pixelLine(g, crack, y + 16, crack + 6, y + 30, ART.ink, 2);
        pixelLine(g, crack + 6, y + 30, crack + 2, y + 44, ART.ink, 2);
      }
    }

    for (const plat of level.plats) {
      if (plat.kind === "c") continue;
      const x = Math.round(plat.x);
      const y = Math.round(plat.y);
      const w = Math.round(plat.w);
      const hgt = Math.round(plat.h);
      bevelRect(g, x, y, w, hgt, {
        fill: ART.rock,
        light: ART.rockLight,
        dark: ART.ink,
        thickness: 2,
      });
      pixelRect(g, x + 2, y + 2, w - 4, 3, ART.rockLight);
      ditherFill(g, x + 2, y + 7, w - 4, hgt - 9, ART.rock, ART.rockDark, DITHER.check25, 2);
    }

    for (const spike of level.spikes) {
      const sx = Math.round(spike.x);
      const sy = Math.round(spike.y);
      const sw = Math.round(spike.w);
      const sh = Math.round(spike.h);
      const count = Math.max(1, Math.round(sw / 20));
      const tooth = Math.max(4, Math.floor(sw / count));
      for (let i = 0; i < count; i += 1) {
        const mid = sx + i * tooth + Math.floor(tooth / 2);
        for (let row = 0; row < sh; row += 1) {
          const half = Math.max(1, Math.round(((sh - row) / sh) * (tooth / 2)));
          const top = sy + sh - row - 1;
          pixelRect(g, mid - half, top, half * 2, 1, ART.silver);
          pixelRect(g, mid - half, top, 1, 1, VGA.white);
          pixelRect(g, mid + half - 1, top, 1, 1, MIX.inkMuted);
        }
      }
      pixelRect(g, sx, sy + sh - 2, tooth * count, 2, ART.ink);
    }

    for (const cp of level.cps) {
      this.drawTorch(g, Math.round(cp.x) + 10, Math.round(cp.y) + 34);
    }

    this.drawExit(g, level.exit);
  }

  private drawTorch(g: Phaser.GameObjects.Graphics, cx: number, baseY: number): void {
    // Stepped amber light: a dithered halo, never a gradient.
    ditherEllipse(g, cx, baseY - 26, 22, 18, VGA.olive, { cellX: 4, cellY: 2 });
    ditherEllipse(g, cx, baseY - 28, 12, 10, MIX.brown, { cellX: 2, cellY: 2 });

    bevelRect(g, cx - 3, baseY - 24, 6, 24, {
      fill: MIX.brown,
      light: MIX.brownLight,
      dark: ART.ink,
      thickness: 1,
    });
    pixelRect(g, cx - 7, baseY - 4, 14, 4, ART.ink);
    pixelRect(g, cx - 5, baseY - 6, 10, 2, VGA.gray);

    pixelEllipse(g, cx, baseY - 30, 6, 8, VGA.olive);
    pixelEllipse(g, cx, baseY - 29, 4, 6, MIX.brown);
    pixelEllipse(g, cx, baseY - 28, 3, 4, VGA.yellow);
    pixelRect(g, cx - 1, baseY - 27, 2, 2, VGA.white);
    pixelRect(g, cx + 4, baseY - 42, 2, 2, VGA.yellow);
    pixelRect(g, cx - 5, baseY - 38, 2, 2, MIX.brown);
  }

  private drawExit(g: Phaser.GameObjects.Graphics, exit: CaveLevel["exit"]): void {
    const ex = Math.round(exit.x);
    const ey = Math.round(exit.y);
    const ew = Math.round(exit.w);
    const eh = Math.round(exit.h);

    hardShadow(g, ex, ey, ew, eh, 4);
    bevelRect(g, ex, ey, ew, eh, {
      fill: ART.silver,
      light: VGA.white,
      dark: MIX.inkMuted,
      thickness: 2,
    });
    wellRect(g, ex + 4, ey + 4, ew - 8, eh - 8, ART.ink, {
      light: VGA.white,
      dark: MIX.inkMuted,
    });

    // Stepped mine doorway with a lime frame and a ladder.
    const dx = ex + 12;
    const dy = ey + 14;
    const dw = ew - 24;
    const dh = eh - 20;
    pixelRect(g, dx + 4, dy, dw - 8, dh, ART.ink);
    pixelRect(g, dx, dy + 4, dw, dh - 4, ART.ink);
    pixelRect(g, dx + 4, dy - 2, dw - 8, 2, ART.reward);
    pixelRect(g, dx - 2, dy + 4, 2, dh - 4, ART.reward);
    pixelRect(g, dx + dw, dy + 4, 2, dh - 4, ART.reward);
    pixelRect(g, dx, dy + dh, dw, 2, ART.reward);

    pixelRect(g, dx + 8, dy + 10, 2, dh - 12, MIX.inkMuted);
    pixelRect(g, dx + dw - 10, dy + 10, 2, dh - 12, MIX.inkMuted);
    for (let rung = dy + 14; rung < dy + dh - 4; rung += 8) {
      pixelRect(g, dx + 8, rung, dw - 16, 2, MIX.inkMuted);
    }

    const label = this.add
      .text(ex + ew / 2, ey - 12, "EXIT", pixelTextStyle(14, hex(ART.reward), { bold: true }))
      .setOrigin(0.5);
    label.setShadow(1, 1, hex(VGA.black), 0, true, true);
    this.racerLayer?.add(label);
    this.levelTexts.push(label);
  }

  private buildGems(level: CaveLevel): void {
    const layer = this.gemLayer;
    if (!layer) return;
    const texture = bitmapTexture(this, "cave-gem", {
      palette: { K: ART.ink, L: ART.reward, W: VGA.white },
      rows: GEM_ROWS,
    });
    for (const gem of level.gems) {
      const node = this.add.container(Math.round(gem.x) + 10, Math.round(gem.y) + 10, [
        this.add.image(0, 0, texture).setOrigin(0.5).setScale(2),
      ]);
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
      const r = Math.max(6, Math.round(saw.r));

      pixelEllipse(g, 0, 0, r, r, ART.silver);
      pixelEllipseOutline(g, 0, 0, r, r, ART.ink, 2);
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * Math.PI * 2;
        const a2 = a + 0.24;
        const a3 = a + 0.48;
        pixelLine(
          g,
          Math.round(Math.cos(a) * (r - 2)),
          Math.round(Math.sin(a) * (r - 2)),
          Math.round(Math.cos(a2) * (r + 6)),
          Math.round(Math.sin(a2) * (r + 6)),
          VGA.white,
          2,
        );
        pixelLine(
          g,
          Math.round(Math.cos(a2) * (r + 6)),
          Math.round(Math.sin(a2) * (r + 6)),
          Math.round(Math.cos(a3) * (r - 2)),
          Math.round(Math.sin(a3) * (r - 2)),
          ART.silver,
          2,
        );
      }
      pixelEllipse(g, 0, 0, 4, 4, MIX.inkMuted);
      pixelRect(g, -1, -1, 2, 2, VGA.white);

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
      const g = this.add.graphics();
      // Stepped wings, then the body and face.
      pixelLine(g, -3, 0, -12, -5, ART.dangerDeep, 3);
      pixelLine(g, -12, -5, -10, 3, ART.danger, 2);
      pixelLine(g, 3, 0, 12, -5, ART.dangerDeep, 3);
      pixelLine(g, 12, -5, 10, 3, ART.danger, 2);
      pixelRect(g, -6, -8, 2, 4, ART.danger);
      pixelRect(g, 4, -8, 2, 4, ART.danger);
      pixelEllipse(g, 0, 0, 4, 5, ART.danger);
      pixelEllipse(g, 0, -1, 2, 3, ART.dangerDeep);
      pixelRect(g, -2, -2, 1, 1, VGA.white);
      pixelRect(g, 2, -2, 1, 1, VGA.white);
      pixelRect(g, -1, 4, 1, 2, VGA.white);
      pixelRect(g, 1, 4, 1, 2, VGA.white);
      inner.add(g);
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
      if (crumble.s === 1) offsetX = Math.round(Math.sin(state.t * 40 + (plat.ci ?? 0)) * 2);
      else if (crumble.s === 2) {
        offsetY = Math.round(Math.min(crumble.t * 520, 620));
        alpha = Math.max(0, 1 - crumble.t * 1.3);
      }
      if (alpha <= 0) continue;
      const x = Math.round(plat.x) + offsetX;
      const y = Math.round(plat.y) + offsetY;
      const w = Math.round(plat.w);
      const hgt = Math.round(plat.h);

      g.fillStyle(ART.prop, alpha);
      g.fillRect(x, y, w, hgt);
      g.fillStyle(ART.silverLight, alpha);
      g.fillRect(x, y, w, 2);
      g.fillRect(x, y, 2, hgt);
      g.fillStyle(ART.ink, alpha);
      g.fillRect(x, y + hgt - 2, w, 2);
      g.fillRect(x + w - 2, y, 2, hgt);
      for (let crack = 8; crack < w - 6; crack += 18) {
        g.fillRect(x + crack, y + 2, 2, 4);
        g.fillRect(x + crack - 2, y + 6, 2, 4);
        g.fillRect(x + crack + 1, y + 10, 1, 2);
      }
      if (crumble.s === 1 && Math.floor(state.t * 20) % 2 === 0) {
        g.fillStyle(VGA.yellow, alpha);
        g.fillRect(x, y, w, 2);
      }
    }
  }

  private drawStalactites(level: CaveLevel, state: RaceState): void {
    const g = this.stalLayer;
    if (!g) return;
    g.clear();
    level.stals.forEach((stal, index) => {
      const st = state.st[index];
      if (!st || st.s === 3) return;
      const x = Math.round(stal.x + (st.s === 1 ? Math.sin(state.t * 50) * 2 : 0));
      const y = Math.round(st.s === 2 ? st.y : ST_Y0);
      const alpha = st.s === 1 ? 0.6 + Math.abs(Math.sin(state.t * 20)) * 0.4 : 1;
      const body = st.s === 1 ? ART.silver : ART.prop;
      for (let row = 0; row < ST_LEN; row += 2) {
        const half = Math.max(1, Math.round(8 * (1 - row / ST_LEN)));
        g.fillStyle(body, alpha);
        g.fillRect(x - half, y + row, half * 2, 2);
        g.fillStyle(ART.silverLight, alpha);
        g.fillRect(x - half, y + row, 1, 2);
        g.fillStyle(ART.ink, alpha);
        g.fillRect(x + half - 1, y + row, 1, 2);
      }
      g.fillStyle(VGA.white, alpha);
      g.fillRect(x - 2, y, 2, 4);
    });
  }

  private syncSaws(level: CaveLevel, t: number): void {
    level.saws.forEach((saw, index) => {
      const node = this.sawNodes[index];
      if (!node) return;
      node.node.setPosition(Math.round(sawX(saw, t)), Math.round(saw.y));
      node.inner.setRotation((Math.floor(t * 8) % 8) * SAW_STEP);
    });
  }

  private syncBats(level: CaveLevel, t: number): void {
    level.bats.forEach((bat, index) => {
      const node = this.batNodes[index];
      if (!node) return;
      const [bx, by] = batPos(bat, t);
      node.node.setPosition(Math.round(bx), Math.round(by));
      const span = bat.x1 - bat.x0;
      const u = span > 0 ? ((t * bat.v) / span + bat.ph) % 2 : 0;
      const flap = Math.sin(t * 12 + index) > 0 ? 1 : 0.8;
      node.inner.setScale(u < 1 ? 1 : -1, flap);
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
        .text(PW / 2, -10, slot === 0 ? "YOU" : "BOT", pixelTextStyle(12, colors.css, { bold: true }))
        .setOrigin(0.5);
      label.setShadow(1, 1, hex(VGA.black), 0, true, true);
      const inner = this.add.container(0, 0);
      const legA = this.add.rectangle(5, 26, 6, 8, colors.dark).setOrigin(0, 0);
      const legB = this.add.rectangle(15, 26, 6, 8, colors.dark).setOrigin(0, 0);
      const body = this.add
        .image(
          0,
          0,
          bitmapTexture(this, `cave-miner-${slot}`, {
            palette: {
              H: colors.main,
              L: VGA.yellow,
              F: MIX.brownLight,
              K: VGA.black,
              B: colors.dark,
            },
            rows: MINER_ROWS,
          }),
        )
        .setOrigin(0, 0)
        .setScale(2);
      inner.add([legA, legB, body]);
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
      node.root.setPosition(Math.round(racer.x), Math.round(racer.y));
      node.inner.setScale(racer.face < 0 ? -1 : 1, 1);
      node.inner.setX(racer.face < 0 ? PW : 0);
      const running = racer.og && Math.abs(racer.vx) > 10 && !racer.dead && racer.go;
      const swing = running ? Math.sin(state.t * 24) * 2.5 : 0;
      node.legA.setY(Math.round(26 + swing));
      node.legB.setY(Math.round(26 - swing));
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
    const box = this.countBox;
    if (!text || !hint) return;
    const state = this.session.state;
    const left = Math.min(state.rel[0], state.rel[1]) - state.t;
    const cx = Math.round(this.camX + VIEW_W / 2);

    let show = false;
    let hintOn = false;
    let label = "";
    let color = COUNT_INK;
    if (state.phase === "play" && left > 0) {
      show = true;
      hintOn = true;
      label = String(Math.max(1, Math.ceil(left)));
    } else if (state.phase === "play" && left > -0.7) {
      show = true;
      label = "GO!";
      color = GO_INK;
    }

    text.setVisible(show);
    hint.setVisible(show && hintOn);
    if (!show) {
      box?.clear();
      return;
    }
    text.setText(label).setColor(color).setPosition(cx, 230);
    hint.setPosition(cx, 268);

    if (!box) return;
    box.clear();
    hardShadow(box, cx - 78, 198, 156, 88, 3);
    bevelRect(box, cx - 78, 198, 156, 88, {
      fill: VGA.silver,
      light: VGA.white,
      dark: MIX.inkMuted,
      thickness: 3,
    });
    wellRect(box, cx - 70, 206, 140, 48, VGA.black, {
      light: VGA.white,
      dark: MIX.inkMuted,
    });
  }

  private syncHint(): void {
    const hint = this.hintText;
    const box = this.hintBox;
    if (!hint || !box) return;
    if (this.session.hintTime <= 0 || this.session.over) {
      hint.setVisible(false);
      box.clear();
      return;
    }
    const player = this.session.player;
    const remaining = Math.max(0, Math.round(this.session.level.exit.x - player.x));
    hint.setVisible(true).setText(`EXIT \u2192 ${remaining}px`);
    const width = Math.round(hint.width) + 14;
    const height = 22;
    const x = Math.round(player.x + PW / 2 - width / 2);
    const y = Math.round(player.y - 40);
    hint.setPosition(Math.round(player.x + PW / 2), y + height / 2);
    box.clear();
    hardShadow(box, x, y, width, height, 2);
    bevelRect(box, x, y, width, height, {
      fill: VGA.silver,
      light: VGA.white,
      dark: MIX.inkMuted,
    });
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
        if (event.racer === 0) this.popText(event.x + 10, event.y - 30, "CHECKPOINT", hex(VGA.yellow));
        break;
      case "hurt": {
        const racer = racers[event.racer];
        if (racer) this.popText(racer.x + PW / 2, racer.y - 6, "-1", hex(VGA.red));
        break;
      }
      case "go": {
        const racer = racers[event.racer];
        if (racer) this.popText(racer.x + PW / 2, racer.y - 14, "GO!", INK);
        break;
      }
      case "fin": {
        const racer = racers[event.racer];
        if (racer) this.popText(racer.x + PW / 2, racer.y - 14, "FINISH!", hex(ART.reward));
        break;
      }
      case "dead": {
        const racer = racers[event.racer];
        if (racer) this.popText(racer.x + PW / 2, racer.y - 14, "DOWN", MUTED_INK);
        break;
      }
      case "shatter":
        this.popText(event.x, event.y - 12, "!", hex(ART.prop));
        break;
    }
  }

  private popText(x: number, y: number, message: string, color: string): void {
    const node = this.fxNodes.find((entry) => !entry.active);
    if (!node) return;
    node.active = true;
    node.age = 0;
    node.baseY = Math.round(y);
    node.text
      .setText(message)
      .setColor(color)
      .setPosition(Math.round(x), Math.round(y))
      .setAlpha(1)
      .setVisible(true);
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
      node.text.setY(Math.round(node.baseY - 30 * k));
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
      body: resultBody(result),
      actions,
    });
  }
}

/** Result dialog body: one stat per line instead of a run-on sentence. */
function resultBody(result: CaveResult): HTMLElement {
  const wrap = h("div", {});
  const line = (text: string): HTMLElement => h("p", { text });
  wrap.append(
    line(`Level ${result.level} \u00b7 ${result.name}`),
    line(
      `Gems ${result.gems}/${result.gemsTotal} \u00b7 ${result.time}s \u00b7 par ${result.par}s \u00b7 ${result.score} pts`,
    ),
  );
  if (result.best) wrap.append(line("New best time for this level!"));
  else if (result.bestTime !== null) wrap.append(line(`Best ${result.bestTime}s.`));
  if (result.assisted) wrap.append(line("Assisted run \u2014 the campaign does not advance."));
  if (result.won && !result.assisted) {
    wrap.append(
      line(
        result.campaignComplete
          ? "Campaign complete! Endless 101+ unlocked."
          : `Level ${result.level} cleared \u2014 next: ${result.level + 1}.`,
      ),
    );
  } else if (result.endless && result.won) {
    wrap.append(line(`Endless ${result.level} cleared.`));
  }
  return wrap;
}

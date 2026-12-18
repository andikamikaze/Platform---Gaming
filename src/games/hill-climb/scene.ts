/*
 * Phaser view for Hill Climb. Terrain generation, physics, AI and race state
 * live in logic.ts/session.ts; this file rebuilds the side-scrolling hills in
 * Phaser, draws the cars, pickups and weather, and turns keyboard, pointer and
 * touch-pad input into gas/brake.
 *
 * All drawing goes through the shared pixel kit (src/engine/pixel): integer
 * rects, dither fills, rasterised polygons and pixel typography.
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
  ditherPolygon,
  fillPolygon,
  hex,
  pixelEllipse,
  pixelEllipseOutline,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  wellRect,
} from "../../engine/pixel";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import {
  CAMPAIGN_LEVELS,
  CAR_HALF_H,
  G,
  STEP_MS,
  type CheatKey,
  type DriveInput,
  type Seat,
  type Weather,
  clamp,
  formatSeconds,
  UPGRADE_KEYS,
} from "./logic";
import { HillClimbSession, type HillResult } from "./session";

const C = cartridge("hill-climb");

const BACKGROUND = MIX.night;
const HUD_INTERVAL_MS = 120;
const RESULT_DELAY_MS = 700;
/** Virtual board size: same height as the legacy viewBox, wide like a desktop board. */
const VIEW_W = 960;
const VIEW_H = 420;
const CAR_COLORS: readonly [number, number] = [C.accent, C.rival];
const CAR_DARK: readonly [number, number] = [MIX.deepOlive, MIX.deepMaroon];

/** Stepped VGA sky pairs per weather; the scene dithers top into bottom. */
const SKY: Record<Weather, { top: number; bottom: number; sun: number; cloud: number; haze: number | null }> = {
  clear: { top: VGA.cyan, bottom: VGA.white, sun: VGA.yellow, cloud: VGA.white, haze: null },
  cloudy: { top: VGA.silver, bottom: VGA.white, sun: MIX.silverLight, cloud: VGA.white, haze: null },
  dusk: { top: VGA.purple, bottom: VGA.maroon, sun: VGA.yellow, cloud: MIX.brownLight, haze: VGA.olive },
  windy: { top: VGA.cyan, bottom: MIX.silverLight, sun: VGA.yellow, cloud: VGA.white, haze: null },
  rain: { top: VGA.gray, bottom: MIX.inkMuted, sun: MIX.silverLight, cloud: VGA.silver, haze: VGA.gray },
};

interface WorldMetrics {
  originX: number;
  originY: number;
  scale: number;
}

interface CarView {
  container: Phaser.GameObjects.Container;
  wheels: Phaser.GameObjects.Graphics[];
}

interface FxParticle {
  x: number;
  y: number;
  life: number;
  color: number;
  radius: number;
}

export interface HillClimbSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class HillClimbScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: HillClimbSceneHooks;
  private readonly session: HillClimbSession;

  private world: Phaser.GameObjects.Container | null = null;
  private camLayer: Phaser.GameObjects.Container | null = null;
  private skyG: Phaser.GameObjects.Graphics | null = null;
  private parGraphics: [Phaser.GameObjects.Graphics | null, Phaser.GameObjects.Graphics | null] = [null, null];
  private terrainG: Phaser.GameObjects.Graphics | null = null;
  private flagG: Phaser.GameObjects.Graphics | null = null;
  private itemsLayer: Phaser.GameObjects.Container | null = null;
  private carViews: [CarView, CarView] | null = null;
  private fxG: Phaser.GameObjects.Graphics | null = null;
  private hintG: Phaser.GameObjects.Graphics | null = null;
  private youTag: Phaser.GameObjects.Text | null = null;
  private hintText: Phaser.GameObjects.Text | null = null;
  private countText: Phaser.GameObjects.Text | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private markerTexts: Phaser.GameObjects.Text[] = [];
  private itemObjects: Phaser.GameObjects.Graphics[] = [];

  private metrics: WorldMetrics = { originX: 0, originY: 0, scale: 1 };
  private cam = 0;
  private trackKey = "";
  private accumulator = 0;
  private hudAccumulator = 0;
  private wheelAngle: [number, number] = [0, 0];
  private readonly fxParticles: FxParticle[] = [];
  private toastUntil = 0;

  private readonly keys = new Set<string>();
  private readonly pointerSides = new Map<number, "gas" | "brake">();
  private padVisible = false;

  private resultPending: HillResult | null = null;
  private resultScheduled = false;

  constructor(shell: GameShell, hooks: HillClimbSceneHooks) {
    super("hill-climb");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new HillClimbSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.handleResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.world = this.add.container(0, 0);
    this.skyG = this.add.graphics();
    this.parGraphics = [this.add.graphics(), this.add.graphics()];
    this.camLayer = this.add.container(0, 0);
    this.terrainG = this.add.graphics();
    this.flagG = this.add.graphics();
    this.itemsLayer = this.add.container(0, 0);
    this.fxG = this.add.graphics();
    this.hintG = this.add.graphics();
    this.youTag = this.add
      .text(0, 0, "YOU", {
        ...pixelTextStyle(12, hex(VGA.white), { bold: true }),
        backgroundColor: hex(VGA.navy),
        padding: { x: 5, y: 2 },
      })
      .setOrigin(0.5, 1);
    this.hintText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(VGA.yellow), { bold: true }))
      .setOrigin(0.5, 1)
      .setVisible(false);
    this.camLayer.add([
      this.terrainG,
      this.flagG,
      this.itemsLayer,
      this.fxG,
      this.hintG,
      this.hintText,
      this.youTag,
    ]);

    for (let i = 0; i < 9; i += 1) {
      const text = this.add
        .text(0, 0, "", pixelTextStyle(12, hex(VGA.white), { bold: true }))
        .setAlpha(0.7)
        .setVisible(false);
      this.markerTexts.push(text);
      this.camLayer.add(text);
    }

    this.buildCars();

    this.countText = this.add
      .text(VIEW_W / 2, VIEW_H / 2, "", {
        ...pixelTextStyle(40, hex(VGA.white), { family: "display", bold: true }),
        stroke: hex(VGA.black),
        strokeThickness: 6,
      })
      .setOrigin(0.5)
      .setVisible(false);
    this.toastText = this.add
      .text(VIEW_W / 2, 54, "", {
        ...pixelTextStyle(12, hex(VGA.white), { bold: true }),
        backgroundColor: hex(VGA.navy),
        padding: { x: 12, y: 5 },
      })
      .setOrigin(0.5)
      .setAlpha(0);

    this.addToWorld([this.skyG, this.parGraphics[0], this.parGraphics[1], this.camLayer, this.countText, this.toastText]);

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);

    this.layout();
    this.rebuildTrack();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.updateHud();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.keyboard?.off("keydown", this.handleKeyDown, this);
      this.input.keyboard?.off("keyup", this.handleKeyUp, this);
      this.input.off("pointerdown", this.handlePointerDown, this);
      this.input.off("pointermove", this.handlePointerMove, this);
      this.input.off("pointerup", this.handlePointerUp, this);
      this.input.off("pointerupoutside", this.handlePointerUp, this);
      window.removeEventListener("blur", this.handleBlur);
    });
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(0.05, delta / 1000);
    this.pollPad();
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    if (!frozen) {
      this.accumulator += Math.min(100, delta);
      let steps = 0;
      while (this.accumulator >= STEP_MS && steps < 8) {
        this.session.advance(STEP_MS / 1000, this.readInput());
        this.accumulator -= STEP_MS;
        steps += 1;
      }
      if (steps >= 8) this.accumulator = 0;
      this.drainEvents();
    }
    this.render(frozen ? 0 : dt);
    this.hudAccumulator += delta;
    if (this.hudAccumulator >= HUD_INTERVAL_MS) {
      this.hudAccumulator = 0;
      this.updateHud();
    }
  }

  /* ------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    if (paused) {
      this.clearInput();
      this.scene.pause();
    } else {
      this.scene.resume();
    }
    this.updateHud();
  }

  restartLevel(): void {
    this.closeDialogs();
    this.cancelResult();
    this.shell.setPaused(false);
    this.session.restart();
    this.resetView();
    this.updateHud();
  }

  nextLevel(): void {
    this.closeDialogs();
    this.cancelResult();
    this.shell.setPaused(false);
    this.session.next();
    this.resetView();
    this.updateHud();
  }

  /** Pause menu: wipes progress and opens the campaign again at level 1. */
  newGame(): void {
    this.closeDialogs();
    this.cancelResult();
    this.shell.setPaused(false);
    this.session.newGame();
    this.resetView();
    this.updateHud();
  }

  stepLevel(delta: number): void {
    if (this.shell.isPaused()) return;
    if (this.session.goTo(this.session.levelIndex + delta)) {
      this.resetView();
      this.updateHud();
    }
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.closeDialogs();
    this.cancelResult();
    this.shell.setPaused(false);
    this.session.cheatGoTo(Math.max(1, Math.floor(index)));
    this.resetView();
    this.updateHud();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    return {
      level: session.levelIndex,
      hint: `Levels 1-${CAMPAIGN_LEVELS}, 101+ endless. Jumps are practice runs.`,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
  }

  startRace(): void {
    this.closeDialogs();
    this.cancelResult();
    this.shell.setPaused(false);
    this.session.startRace();
    this.resetView();
    this.updateHud();
  }

  toGarage(): void {
    this.closeDialogs();
    this.cancelResult();
    this.session.toGarage();
    this.resetView();
    this.updateHud();
    this.openLevels();
  }

  openLevels(): void {
    const session = this.session;
    const level = session.level;
    const best = session.bestForLevel();
    const endless = session.endless;

    const upgradeRows = UPGRADE_KEYS.map((key) => {
      const levelNow = session.upgradeLevel(key);
      const cost = session.upgradeCostFor(key);
      const pips = Array.from({ length: 4 }, (_, i) => (i <= levelNow ? "\u25aa" : "\u25ab")).join("");
      const buy = h(
        "button",
        {
          class: "shell-button",
          type: "button",
          disabled: cost === null || session.bank < cost,
          onclick: () => {
            if (session.buyUpgrade(key)) this.openLevels();
          },
        },
        cost === null ? "MAX" : `${cost} coins`,
      );
      return h(
        "div",
        { class: "shell-level-row" },
        h("span", { text: `${session.upgradeLabel(key)} ${pips}` }),
        buy,
      );
    });

    const body = h(
      "div",
      {},
      h("p", { text: `Level ${session.levelIndex}${endless ? " (endless)" : ` / ${CAMPAIGN_LEVELS}`} \u00b7 ${level.name}` }),
      h("p", { text: `Target ${level.targetTime}s \u00b7 Best ${best === null ? "\u2013" : formatSeconds(best)} \u00b7 Weather ${level.weather}` }),
      h("p", { text: `Bank ${session.bank} coins \u00b7 Unlocked ${session.unlocked}` }),
      ...upgradeRows,
    );

    const actions: DialogAction[] = [
      {
        label: "\u25c0 Previous",
        close: false,
        onClick: () => {
          session.previous();
          this.resetView();
          this.updateHud();
          this.openLevels();
        },
      },
      {
        label: "Next \u25b6",
        close: false,
        onClick: () => {
          if (session.goTo(session.levelIndex + 1)) {
            this.resetView();
            this.updateHud();
            this.openLevels();
          }
        },
      },
      { label: "Start race", variant: "primary", onClick: () => this.startRace() },
    ];
    this.shell.showDialog("levels", { title: "Garage", body, actions });
  }

  toggleHint(): boolean {
    const on = this.session.toggleHint();
    this.updateHud();
    return on;
  }

  cheatEnabled(key: CheatKey): boolean {
    return this.session.cheatEnabled(key);
  }

  toggleCheat(key: CheatKey): boolean {
    const on = this.session.toggleCheat(key);
    this.updateHud();
    return on;
  }

  cheatOnce(action: "refill" | "skip" | "win"): void {
    this.session.cheatOnce(action);
    this.updateHud();
  }

  toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    this.shell.hideDialog("cheats");
    this.hooks.onHelp();
  }

  toggleCheats(): void {
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    this.shell.hideDialog("help");
    this.hooks.onCheats();
  }

  /* ------------------------------- lifecycle -------------------------------- */

  private resetView(): void {
    this.trackKey = "";
    this.cam = 0;
    this.accumulator = 0;
    this.fxParticles.length = 0;
    this.wheelAngle = [0, 0];
  }

  /** Adds every non-null node to the world container. */
  private addToWorld(nodes: Array<Phaser.GameObjects.GameObject | null>): void {
    if (!this.world) return;
    for (const node of nodes) if (node) this.world.add(node);
  }

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKeyDown, this);
    this.input.keyboard?.on("keyup", this.handleKeyUp, this);
    this.input.on("pointerdown", this.handlePointerDown, this);
    this.input.on("pointermove", this.handlePointerMove, this);
    this.input.on("pointerup", this.handlePointerUp, this);
    this.input.on("pointerupoutside", this.handlePointerUp, this);
    this.input.mouse?.disableContextMenu();
    this.input.addPointer(2);
    window.addEventListener("blur", this.handleBlur);
  }

  private readonly handleBlur = (): void => {
    this.keys.clear();
    this.pointerSides.clear();
  };

  private clearInput(): void {
    this.keys.clear();
    this.pointerSides.clear();
  }

  private layout(): void {
    const { width, height } = this.scale;
    const margin = 8;
    const padReserve = this.padVisible ? Math.min(170, height * 0.28) : 0;
    const usableHeight = Math.max(140, height - padReserve);
    const scale = clamp(
      Math.min((width - margin * 2) / VIEW_W, (usableHeight - margin * 2) / VIEW_H),
      0.1,
      2.4,
    );
    this.metrics = {
      originX: (width - VIEW_W * scale) / 2,
      originY: Math.max(0, (usableHeight - VIEW_H * scale) / 2),
      scale,
    };
    this.world?.setPosition(this.metrics.originX, this.metrics.originY).setScale(scale);
  }

  /* --------------------------------- input ---------------------------------- */

  private readonly GAS_KEYS = ["ArrowRight", "ArrowUp", "KeyD", "KeyW"];
  private readonly BRAKE_KEYS = ["ArrowLeft", "ArrowDown", "KeyA", "KeyS"];

  private handleKeyDown(event: KeyboardEvent): void {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) {
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (this.GAS_KEYS.includes(event.code) || this.BRAKE_KEYS.includes(event.code)) {
      this.keys.add(event.code);
      if (event.code.startsWith("Arrow")) event.preventDefault();
      return;
    }
    if (event.repeat) return;
    switch (event.code) {
      case "KeyH":
        event.preventDefault();
        this.toggleHelp();
        break;
      case "KeyC":
        event.preventDefault();
        this.toggleCheats();
        break;
      case "KeyI":
        event.preventDefault();
        this.toggleHint();
        break;
      case "KeyL":
        event.preventDefault();
        this.openLevels();
        break;
      case "KeyR":
        event.preventDefault();
        this.restartLevel();
        break;
      case "BracketLeft":
        event.preventDefault();
        this.stepLevel(-1);
        break;
      case "BracketRight":
        event.preventDefault();
        this.stepLevel(1);
        break;
      default:
        break;
    }
  }

  private handleKeyUp(event: KeyboardEvent): void {
    this.keys.delete(event.code);
  }

  private viewPoint(pointer: Phaser.Input.Pointer): { x: number; y: number } {
    return {
      x: (pointer.x - this.metrics.originX) / this.metrics.scale,
      y: (pointer.y - this.metrics.originY) / this.metrics.scale,
    };
  }

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (!pointer.wasTouch && pointer.rightButtonDown()) return;
    const point = this.viewPoint(pointer);
    if (point.x < 0 || point.x > VIEW_W || point.y < 0 || point.y > VIEW_H) return;
    this.pointerSides.set(pointer.id, point.x < VIEW_W / 2 ? "brake" : "gas");
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    if (!this.pointerSides.has(pointer.id)) return;
    const point = this.viewPoint(pointer);
    this.pointerSides.set(pointer.id, point.x < VIEW_W / 2 ? "brake" : "gas");
  }

  private handlePointerUp(pointer: Phaser.Input.Pointer): void {
    this.pointerSides.delete(pointer.id);
  }

  private pollPad(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) {
      this.shell.consumePress(0, "hint");
      this.shell.consumePress(0, "levels");
      return;
    }
    if (this.shell.consumePress(0, "hint")) this.toggleHint();
    if (this.shell.consumePress(0, "levels")) this.openLevels();
  }

  private readInput(): DriveInput {
    const pointerGas = Array.from(this.pointerSides.values()).includes("gas");
    const pointerBrake = Array.from(this.pointerSides.values()).includes("brake");
    return {
      gas:
        this.keys.has("ArrowRight") ||
        this.keys.has("ArrowUp") ||
        this.keys.has("KeyD") ||
        this.keys.has("KeyW") ||
        pointerGas ||
        this.shell.isControlDown(0, "gas"),
      brake:
        this.keys.has("ArrowLeft") ||
        this.keys.has("ArrowDown") ||
        this.keys.has("KeyA") ||
        this.keys.has("KeyS") ||
        pointerBrake ||
        this.shell.isControlDown(0, "brake"),
    };
  }

  /* -------------------------------- rendering ------------------------------- */

  private buildCars(): void {
    if (!this.camLayer) return;
    const player = this.buildCar(0);
    const rival = this.buildCar(1);
    this.camLayer.add([rival.container, player.container]);
    this.carViews = [player, rival];
  }

  private buildCar(seat: Seat): CarView {
    const container = this.add.container(0, 0);
    const body = this.add.graphics();
    const fill = CAR_COLORS[seat];
    const dark = CAR_DARK[seat];
    const light = seat === 0 ? VGA.white : MIX.silverLight;

    // Soft ground shadow as a sparse dither instead of a translucent blur.
    ditherEllipse(body, 0, 15, 20, 5, VGA.black, { cellX: 3, cellY: 2 });

    // Chassis: black outline, beveled paint and a highlight strip.
    pixelRect(body, -21, -9, 42, 16, VGA.black);
    bevelRect(body, -20, -8, 40, 14, { fill, light, dark, thickness: 2 });
    pixelRect(body, -16, -5, 14, 3, light);

    // Cabin with a sunken window.
    pixelRect(body, -10, -18, 20, 13, VGA.black);
    bevelRect(body, -9, -17, 18, 11, { fill: dark, light, dark: VGA.black, thickness: 2 });
    wellRect(body, -5, -15, 10, 7, VGA.navy, { light: VGA.gray, dark: VGA.black, thickness: 1 });

    // Headlight.
    pixelEllipse(body, 4, -21, 4, 4, VGA.yellow);
    pixelEllipseOutline(body, 4, -21, 4, 4, MIX.deepOlive, 1);

    const wheels: Phaser.GameObjects.Graphics[] = [];
    for (const wx of [-12, 12]) {
      const wheel = this.add.graphics();
      pixelEllipse(wheel, 0, 0, 7, 7, MIX.deepGray);
      pixelEllipseOutline(wheel, 0, 0, 7, 7, VGA.silver, 2);
      pixelLine(wheel, -5, 0, 5, 0, VGA.silver, 2);
      pixelRect(wheel, -1, -1, 3, 3, VGA.gray);
      wheel.setPosition(wx, 9.5);
      wheels.push(wheel);
    }
    container.add([body, ...wheels]);
    return { container, wheels };
  }

  private rebuildTrack(): void {
    const key = `${this.session.levelIndex}:${this.session.track.seed}`;
    if (key === this.trackKey) return;
    this.trackKey = key;
    this.cam = 0;
    this.drawSky();
    this.drawParallax();
    this.buildItems();
    this.drawFlag();
  }

  /** Stepped sky: solid top band, then 75/50/25% dither down into the base. */
  private paintSky(graphics: Phaser.GameObjects.Graphics, top: number, bottom: number): void {
    pixelRect(graphics, 0, 0, VIEW_W, VIEW_H, bottom);
    const band = Math.ceil(VIEW_H / 5);
    pixelRect(graphics, 0, 0, VIEW_W, band, top);
    ditherFill(graphics, 0, band, VIEW_W, band, bottom, top, DITHER.check75, 4);
    ditherFill(graphics, 0, band * 2, VIEW_W, band, bottom, top, DITHER.check50, 4);
    ditherFill(graphics, 0, band * 3, VIEW_W, band, bottom, top, DITHER.check25, 4);
  }

  private drawSky(): void {
    const graphics = this.skyG;
    if (!graphics) return;
    graphics.clear();
    const weather = this.session.track.weather;
    const sky = SKY[weather] ?? SKY.clear;
    this.paintSky(graphics, sky.top, sky.bottom);
    if (weather !== "rain") {
      pixelEllipse(graphics, VIEW_W - 84, 64, 24, 24, sky.sun);
    }
    for (const [fraction, cy, r] of [
      [0.16, 70, 24],
      [0.42, 104, 18],
      [0.68, 52, 14],
    ] as const) {
      const cx = fraction * VIEW_W;
      pixelEllipse(graphics, cx, cy, r * 1.8, r * 0.7, sky.cloud);
      pixelEllipse(graphics, cx + r, cy + 4, r * 1.3, r * 0.6, sky.cloud);
    }
    if (sky.haze !== null) {
      ditherPolygon(
        graphics,
        [
          [0, 250],
          [VIEW_W, 250],
          [VIEW_W, VIEW_H],
          [0, VIEW_H],
        ],
        sky.haze,
        { rowStep: 8, period: 8, duty: 2 },
      );
    }
    if (weather === "rain") {
      for (let i = 0; i < 40; i += 1) {
        const x = ((i * 97) % VIEW_W) + 12;
        const y = (i * 53) % VIEW_H;
        pixelLine(graphics, x, y, x - 3, y + 11, MIX.silverLight, 1);
      }
    }
  }

  private drawParallax(): void {
    const track = this.session.track;
    const defs = [
      [0.3, 252, 26, 0.004, VGA.teal, VGA.cyan],
      [0.55, 274, 34, 0.0032, MIX.deepTeal, VGA.teal],
    ] as const;
    for (let layer = 0; layer < 2; layer += 1) {
      const graphics = this.parGraphics[layer];
      const def = defs[layer];
      if (!graphics || !def) continue;
      const [factor, baseY, amp, freq, color, ridge] = def;
      graphics.clear();
      const width = (track.len + 600) * factor + VIEW_W + 240;
      const points: Array<[number, number]> = [[0, VIEW_H + 90]];
      for (let x = 0; x <= width; x += 26) {
        const y =
          baseY -
          amp * Math.sin(x * freq + layer * 2.1 + (track.seed % 7)) -
          amp * 0.4 * Math.sin(x * freq * 2.7 + layer);
        points.push([x, y]);
      }
      points.push([width, VIEW_H + 90]);
      fillPolygon(graphics, points, color);
      // Ridge highlight between the hill samples only, not down the side walls.
      for (let i = 1; i + 2 < points.length; i += 1) {
        const from = points[i];
        const to = points[i + 1];
        if (!from || !to) continue;
        pixelLine(graphics, from[0], from[1], to[0], to[1], ridge, 2);
      }
    }
  }

  private buildItems(): void {
    const layer = this.itemsLayer;
    if (!layer) return;
    layer.removeAll(true);
    this.itemObjects = this.session.track.items.map((item) => {
      const graphics = this.add.graphics();
      if (item.kind === "coin") {
        pixelEllipse(graphics, 0, 0, 7, 7, VGA.yellow);
        pixelEllipseOutline(graphics, 0, 0, 7, 7, MIX.deepOlive, 2);
        pixelRect(graphics, -2, -2, 3, 3, VGA.white);
      } else {
        pixelRect(graphics, -8, -10, 16, 21, VGA.black);
        bevelRect(graphics, -7, -9, 14, 19, {
          fill: C.rival,
          light: MIX.silverLight,
          dark: MIX.deepMaroon,
          thickness: 2,
        });
        pixelRect(graphics, -4, -12, 8, 4, C.danger);
        pixelRect(graphics, -2, -4, 4, 8, VGA.white);
      }
      graphics.setPosition(item.x, item.y);
      layer.add(graphics);
      return graphics;
    });
  }

  private drawFlag(): void {
    const graphics = this.flagG;
    if (!graphics) return;
    graphics.clear();
    const track = this.session.track;
    const ground = track.groundY(track.len);
    pixelLine(graphics, track.len, ground - 54, track.len, ground, C.prop, 3);
    for (let row = 0; row < 2; row += 1) {
      for (let col = 0; col < 3; col += 1) {
        pixelRect(
          graphics,
          track.len + col * 7,
          ground - 54 + row * 7,
          7,
          7,
          (row + col) % 2 ? VGA.white : VGA.black,
        );
      }
    }
  }

  private render(dt: number): void {
    const track = this.session.track;
    const me = this.session.playerCar;
    const target = clamp(me.x - VIEW_W * 0.34, 0, Math.max(0, track.len + 260 - VIEW_W));
    this.cam += (target - this.cam) * Math.min(1, 8 * (dt || 0.016));
    this.camLayer?.setX(-this.cam);
    this.parGraphics[0]?.setX(-this.cam * 0.3);
    this.parGraphics[1]?.setX(-this.cam * 0.55);

    this.drawTerrain();
    this.drawMarkers();
    this.updateItems();
    this.updateCars(dt);
    this.drawHint();
    this.drawFx(dt);
    this.drawCountdown();
    this.drawToast();
  }

  private drawTerrain(): void {
    const graphics = this.terrainG;
    if (!graphics) return;
    const track = this.session.track;
    const x0 = this.cam - 60;
    const x1 = this.cam + VIEW_W + 60;
    graphics.clear();

    const ridge: Array<[number, number]> = [];
    for (let x = x0; x <= x1; x += 10) ridge.push([x, track.groundY(x)]);
    const first = ridge[0];
    const last = ridge[ridge.length - 1];
    if (!first || !last) return;
    const body: Array<[number, number]> = [[x0, VIEW_H + 90], ...ridge, [x1, VIEW_H + 90]];
    fillPolygon(graphics, body, C.fieldDeep);
    // Dither only a band under the crest; the deep fill below stays flat.
    const band: Array<[number, number]> = ridge.map(([x, y]) => [x, y + 70] as [number, number]);
    for (let i = ridge.length - 1; i >= 0; i -= 1) {
      const point = ridge[i];
      if (point) band.push([point[0], point[1]]);
    }
    ditherPolygon(graphics, band, C.field, { rowStep: 6, period: 8, duty: 4 });

    for (let i = 1; i < ridge.length; i += 1) {
      const from = ridge[i - 1];
      const to = ridge[i];
      if (!from || !to) continue;
      pixelLine(graphics, from[0], from[1], to[0], to[1], C.reward, 3);
    }

    for (let x = Math.ceil(x0 / 34) * 34; x <= x1; x += 34) {
      const ground = track.groundY(x);
      pixelLine(graphics, x, ground + 8, x + 12, ground + 20, C.surfaceDeep, 1);
    }

    for (let d = Math.max(250, Math.floor(x0 / 250) * 250); d < x1; d += 250) {
      if (d >= track.len) break;
      const ground = track.groundY(d);
      pixelLine(graphics, d, ground - 22, d, ground, C.paper, 2);
    }
  }

  private drawMarkers(): void {
    const track = this.session.track;
    let used = 0;
    for (let d = Math.max(250, Math.floor((this.cam - 60) / 250) * 250); d < this.cam + VIEW_W + 300; d += 250) {
      if (d >= track.len) break;
      const text = this.markerTexts[used];
      if (!text) break;
      text.setVisible(true).setText(String(d)).setPosition(d + 4, track.groundY(d) - 26);
      used += 1;
    }
    for (let i = used; i < this.markerTexts.length; i += 1) this.markerTexts[i]?.setVisible(false);
  }

  private updateItems(): void {
    const got = this.session.world.got;
    const x0 = this.cam - 80;
    const x1 = this.cam + VIEW_W + 80;
    this.session.track.items.forEach((item, index) => {
      const node = this.itemObjects[index];
      if (!node) return;
      node.setVisible(!got.has(index) && item.x >= x0 && item.x <= x1);
    });
  }

  private updateCars(dt: number): void {
    if (!this.carViews) return;
    for (const seat of [0, 1] as const) {
      const car = this.session.world.cars[seat];
      const view = this.carViews[seat];
      view.container.setPosition(car.x, car.y);
      view.container.setRotation(Phaser.Math.DegToRad(car.a));
      view.container.setAlpha(car.stun > 0 ? 0.45 + 0.4 * Math.abs(Math.sin(car.stun * 14)) : 1);
      this.wheelAngle[seat] += (car.air ? car.vx : car.s) * dt * 7.6;
      for (const wheel of view.wheels) wheel.setRotation(Phaser.Math.DegToRad(this.wheelAngle[seat] % 360));
      if (seat === 0) {
        this.youTag?.setVisible(!car.fin).setPosition(car.x, car.y - 30);
      }
    }
  }

  private drawHint(): void {
    const graphics = this.hintG;
    const text = this.hintText;
    if (!graphics || !text) return;
    graphics.clear();
    if (!this.session.hintOn || this.session.phase === "result") {
      text.setVisible(false);
      return;
    }
    const car = this.session.playerCar;
    const track = this.session.track;
    const slope = track.slopeAt(car.x);
    let x = car.x;
    let y = car.y;
    let vx = car.air ? car.vx : Math.cos(slope) * car.s;
    let vy = car.air ? car.vy : Math.sin(slope) * car.s;
    let px = x;
    let py = y;
    for (let i = 0; i < 60; i += 1) {
      const step = 0.04;
      vy += G * step;
      x += vx * step;
      y += vy * step;
      if (i % 2 === 0) pixelLine(graphics, px, py, x, y, C.accent, 2);
      px = x;
      py = y;
      if (y >= track.groundY(x) - CAR_HALF_H) break;
    }
    pixelEllipseOutline(graphics, x, track.groundY(x) - CAR_HALF_H, 10, 10, C.accent, 2);
    const advice = this.session.hintAdvice();
    text
      .setVisible(true)
      .setText(`HINT \u00b7 ${advice.gas ? "GAS" : advice.brake ? "BRAKE" : "COAST"}`)
      .setPosition(car.x, car.y - 38);
  }

  private drawFx(dt: number): void {
    const graphics = this.fxG;
    if (!graphics) return;
    graphics.clear();
    for (let i = this.fxParticles.length - 1; i >= 0; i -= 1) {
      const particle = this.fxParticles[i];
      if (!particle) continue;
      particle.life -= dt;
      if (particle.life <= 0) {
        this.fxParticles.splice(i, 1);
        continue;
      }
      const radius = Math.max(1, Math.round(particle.radius * Math.max(0.25, particle.life)));
      pixelEllipse(
        graphics,
        particle.x,
        particle.y - (1 - particle.life) * 26,
        radius,
        radius,
        particle.color,
      );
    }
  }

  private drawCountdown(): void {
    const text = this.countText;
    if (!text) return;
    if (this.session.phase === "countdown") {
      text
        .setVisible(true)
        .setText(String(clamp(Math.ceil(this.session.countdown), 1, 3)))
        .setColor(hex(VGA.white))
        .setAlpha(1);
      return;
    }
    if (this.session.phase === "race" && this.session.raceTime < 0.8) {
      text
        .setVisible(true)
        .setText("GO")
        .setColor(hex(VGA.lime))
        .setAlpha(1 - this.session.raceTime / 0.8);
      return;
    }
    text.setVisible(false);
  }

  private drawToast(): void {
    const text = this.toastText;
    if (!text) return;
    const left = this.toastUntil - this.time.now;
    if (left <= 0) {
      text.setAlpha(0);
      return;
    }
    text.setAlpha(Math.min(1, left / 250));
  }

  private drainEvents(): void {
    const events = this.session.world.events;
    for (const event of events) {
      if (event.type === "coin") {
        this.fxParticles.push({ x: event.x, y: event.y, life: 0.5, color: VGA.yellow, radius: 8 });
      } else if (event.type === "can") {
        this.fxParticles.push({ x: event.x, y: event.y, life: 0.5, color: VGA.red, radius: 8 });
      } else if (event.type === "crash") {
        this.fxParticles.push({ x: event.x, y: event.y, life: 0.7, color: MIX.brown, radius: 16 });
        if (event.seat === 0) this.showToast("CRASH!");
      } else if (event.type === "finish") {
        this.showToast(event.seat === 0 ? "FINISH!" : "RIVAL FINISHED");
      } else if (event.type === "dnf") {
        this.showToast(event.seat === 0 ? "OUT OF FUEL" : "RIVAL OUT OF FUEL");
      }
    }
    events.length = 0;
  }

  private showToast(message: string): void {
    this.toastText?.setText(message);
    this.toastUntil = this.time.now + 1400;
  }

  /* ----------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const session = this.session;
    const level = session.level;
    this.shell.setChip(
      "level",
      session.endless ? `E${session.levelIndex - CAMPAIGN_LEVELS}` : `${session.levelIndex}/${CAMPAIGN_LEVELS}`,
    );
    this.shell.setChip("target", level.targetTime ? `${level.targetTime}s` : "\u2013");
    this.shell.setChip("dist", `${Math.floor(clamp(session.playerCar.x, 0, session.track.len))} m`);
    const gap = Math.round(session.playerCar.x - session.rivalCar.x);
    this.shell.setChip("gap", `${gap >= 0 ? "+" : ""}${gap} m`);
    this.shell.setChip("coins", String(session.bank));
    this.shell.setChip("fuel", `${Math.round(session.fuelPercent())}%`);
    this.shell.setChip("status", this.statusText());
    const best = session.bestForLevel();
    this.shell.setChip("best", best === null ? "\u2013" : formatSeconds(best).toUpperCase());
  }

  private statusText(): string {
    const session = this.session;
    if (this.shell.isPaused()) return "Paused";
    if (session.phase === "garage") return "Garage";
    if (session.phase === "countdown") return `Get ready \u00b7 ${session.first === 0 ? "you first" : "rival first"}`;
    if (session.phase === "result") return session.winner === 0 ? "You win" : "Rival wins";
    let text = "Racing";
    if (session.hintOn) text += " \u00b7 hint";
    if (session.cheated) text += " \u00b7 cheats";
    return text;
  }

  /* --------------------------------- results -------------------------------- */

  private handleResult(result: HillResult): void {
    this.updateHud();
    this.resultPending = result;
    if (this.resultScheduled) return;
    this.resultScheduled = true;
    this.time.delayedCall(RESULT_DELAY_MS, () => {
      this.resultScheduled = false;
      const pending = this.resultPending;
      this.resultPending = null;
      if (pending) this.showResult(pending);
    });
  }

  private showResult(result: HillResult): void {
    const lines: string[] = [
      `Level ${result.level} \u00b7 ${result.name}`,
      `Time ${formatSeconds(result.time)} \u00b7 Target ${result.targetTime}s${result.targetMet ? " \u2713" : ""} \u00b7 Coins ${result.coins} \u00b7 Gap ${result.gap} m`,
    ];
    if (result.reason === "stall") lines.push(result.won ? "The rival ran dry." : "You ran dry.");
    if (result.practice) lines.push("Practice run: no coins, progress or best time saved.");
    else if (result.cheated) lines.push("Cheat run: the best time was not saved.");
    else if (result.best) lines.push("New best time for this level!");
    if (result.won && !result.practice) {
      lines.push(result.campaignComplete ? "Campaign complete! Endless 101+ unlocked." : `Level cleared \u2014 bank +15 coins.`);
    }

    const actions: DialogAction[] = [];
    if (result.won && !result.practice) {
      actions.push({
        label: result.level >= CAMPAIGN_LEVELS ? "Endless 101" : "Next level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    } else if (!result.won) {
      actions.push({ label: "Try again", variant: "primary", onClick: () => this.restartLevel() });
    }
    actions.push({ label: "Replay", onClick: () => this.restartLevel() });
    actions.push({ label: "Garage", onClick: () => this.toGarage() });

    this.shell.showDialog("result", {
      title: result.won ? "You win!" : "Rival wins",
      body: h("div", {}, ...lines.map((line) => h("p", { text: line }))),
      actions,
    });
  }

  private cancelResult(): void {
    this.resultPending = null;
    this.resultScheduled = false;
  }

  private closeDialogs(): void {
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("levels");
    this.shell.hideDialog("result");
  }
}

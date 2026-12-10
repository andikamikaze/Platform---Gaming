/*
 * Phaser view for Hill Climb. Terrain generation, physics, AI and race state
 * live in logic.ts/session.ts; this file rebuilds the side-scrolling hills in
 * Phaser, draws the cars, pickups and weather, and turns keyboard, pointer and
 * touch-pad input into gas/brake.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import type { DialogAction, GameShell } from "../../shell/GameShell";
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

const BACKGROUND = 0x0f1218;
const HUD_INTERVAL_MS = 120;
const RESULT_DELAY_MS = 700;
/** Virtual board size: same height as the legacy viewBox, wide like a desktop board. */
const VIEW_W = 960;
const VIEW_H = 420;
const CAR_COLORS: readonly [number, number] = [0xef4444, 0x3b82f6];
const CAR_DARK: readonly [number, number] = [0x7f1d1d, 0x1e3a8a];

const SKY: Record<Weather, { top: number; bottom: number; sun: number; cloud: number; haze: number | null }> = {
  clear: { top: 0xf7fbff, bottom: 0xe3eef9, sun: 0xfde68a, cloud: 0xffffff, haze: null },
  cloudy: { top: 0xeef3f8, bottom: 0xd7e3ee, sun: 0xfef3c7, cloud: 0xf8fafc, haze: null },
  dusk: { top: 0xfde68a, bottom: 0xfdba74, sun: 0xfb923c, cloud: 0xedb285, haze: 0xfb923c },
  windy: { top: 0xecfeff, bottom: 0xdbeafe, sun: 0xfde68a, cloud: 0xf0f9ff, haze: null },
  rain: { top: 0xcbd5e1, bottom: 0x94a3b8, sun: 0xe2e8f0, cloud: 0xe2e8f0, haze: 0x94a3b8 },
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
        fontFamily: "monospace",
        fontStyle: "bold",
        fontSize: "9px",
        color: "#ffffff",
        backgroundColor: "#0f172a",
        padding: { x: 5, y: 2 },
      })
      .setOrigin(0.5, 1);
    this.hintText = this.add
      .text(0, 0, "", {
        fontFamily: "monospace",
        fontStyle: "bold",
        fontSize: "11px",
        color: "#facc15",
      })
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
        .text(0, 0, "", {
          fontFamily: "monospace",
          fontStyle: "bold",
          fontSize: "11px",
          color: "#ffffff",
        })
        .setAlpha(0.7)
        .setVisible(false);
      this.markerTexts.push(text);
      this.camLayer.add(text);
    }

    this.buildCars();

    this.countText = this.add
      .text(VIEW_W / 2, VIEW_H / 2, "", {
        fontFamily: "monospace",
        fontStyle: "bold",
        fontSize: "84px",
        color: "#f8fafc",
        stroke: "#0f172a",
        strokeThickness: 8,
      })
      .setOrigin(0.5)
      .setVisible(false);
    this.toastText = this.add
      .text(VIEW_W / 2, 54, "", {
        fontFamily: "monospace",
        fontStyle: "bold",
        fontSize: "12px",
        color: "#f8fafc",
        backgroundColor: "rgba(15,23,42,0.82)",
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

  stepLevel(delta: number): void {
    if (this.shell.isPaused()) return;
    if (this.session.goTo(this.session.levelIndex + delta)) {
      this.resetView();
      this.updateHud();
    }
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
    body.fillStyle(0x000000, 0.18);
    body.fillEllipse(0, 15, 42, 9);
    body.fillStyle(fill, 1);
    body.lineStyle(2, dark, 1);
    body.fillRoundedRect(-20, -8, 40, 14, 4);
    body.strokeRoundedRect(-20, -8, 40, 14, 4);
    body.fillStyle(fill, 0.82);
    body.fillRoundedRect(-9, -17, 18, 11, 3);
    body.strokeRoundedRect(-9, -17, 18, 11, 3);
    body.fillStyle(0x0f172a, 0.45);
    body.fillRoundedRect(-4, -14, 9, 6, 2);
    body.fillStyle(0xfbbf24, 1);
    body.fillCircle(4, -21, 4);
    body.lineStyle(1.5, 0x92400e, 1);
    body.strokeCircle(4, -21, 4);
    const wheels: Phaser.GameObjects.Graphics[] = [];
    for (const wx of [-12, 12]) {
      const wheel = this.add.graphics();
      wheel.fillStyle(0x0f172a, 1);
      wheel.fillCircle(0, 0, 7.5);
      wheel.lineStyle(2.5, 0x94a3b8, 1);
      wheel.strokeCircle(0, 0, 7.5);
      wheel.lineStyle(2, 0x94a3b8, 1);
      wheel.lineBetween(-5, 0, 5, 0);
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

  private drawSky(): void {
    const graphics = this.skyG;
    if (!graphics) return;
    graphics.clear();
    const weather = this.session.track.weather;
    const palette = SKY[weather] ?? SKY.clear;
    graphics.fillStyle(palette.bottom, 1);
    graphics.fillRect(0, 0, VIEW_W, VIEW_H);
    graphics.fillGradientStyle(palette.top, palette.top, palette.bottom, palette.bottom, 1);
    graphics.fillRect(0, 0, VIEW_W, VIEW_H);
    if (weather !== "rain") {
      graphics.fillStyle(palette.sun, 1);
      graphics.fillCircle(VIEW_W - 84, 64, 24);
    }
    for (const [fraction, cy, r] of [
      [0.16, 70, 24],
      [0.42, 104, 18],
      [0.68, 52, 14],
    ] as const) {
      const cx = fraction * VIEW_W;
      graphics.fillStyle(palette.cloud, weather === "rain" ? 0.95 : 0.85);
      graphics.fillEllipse(cx, cy, r * 3.6, r * 1.4);
      graphics.fillEllipse(cx + r, cy + 4, r * 2.6, r * 1.2);
    }
    if (palette.haze !== null) {
      graphics.fillStyle(palette.haze, 0.08);
      graphics.fillRect(0, 0, VIEW_W, VIEW_H);
    }
    if (weather === "rain") {
      graphics.lineStyle(1, 0x64748b, 0.35);
      for (let i = 0; i < 40; i += 1) {
        const x = ((i * 97) % VIEW_W) + 12;
        const y = (i * 53) % VIEW_H;
        graphics.lineBetween(x, y, x - 3, y + 11);
      }
    }
  }

  private drawParallax(): void {
    const track = this.session.track;
    const defs = [
      [0.3, 252, 26, 0.004, 0xd7e5f2],
      [0.55, 274, 34, 0.0032, 0xc2d6e8],
    ] as const;
    for (let layer = 0; layer < 2; layer += 1) {
      const graphics = this.parGraphics[layer];
      const def = defs[layer];
      if (!graphics || !def) continue;
      const [factor, baseY, amp, freq, color] = def;
      graphics.clear();
      const width = (track.len + 600) * factor + VIEW_W + 240;
      graphics.fillStyle(color, 1);
      graphics.beginPath();
      graphics.moveTo(0, VIEW_H + 90);
      for (let x = 0; x <= width; x += 26) {
        const y =
          baseY -
          amp * Math.sin(x * freq + layer * 2.1 + (track.seed % 7)) -
          amp * 0.4 * Math.sin(x * freq * 2.7 + layer);
        graphics.lineTo(x, y);
      }
      graphics.lineTo(width, VIEW_H + 90);
      graphics.closePath();
      graphics.fillPath();
    }
  }

  private buildItems(): void {
    const layer = this.itemsLayer;
    if (!layer) return;
    layer.removeAll(true);
    this.itemObjects = this.session.track.items.map((item) => {
      const graphics = this.add.graphics();
      if (item.kind === "coin") {
        graphics.fillStyle(0xf59e0b, 1);
        graphics.fillCircle(0, 0, 7);
        graphics.lineStyle(1.5, 0xb45309, 1);
        graphics.strokeCircle(0, 0, 7);
        graphics.fillStyle(0xfde68a, 0.9);
        graphics.fillCircle(-2, -2, 2.2);
      } else {
        graphics.fillStyle(0xef4444, 1);
        graphics.fillRoundedRect(-7, -9, 14, 18, 3);
        graphics.lineStyle(1.5, 0x7f1d1d, 1);
        graphics.strokeRoundedRect(-7, -9, 14, 18, 3);
        graphics.fillStyle(0x7f1d1d, 1);
        graphics.fillRect(-4, -12, 8, 4);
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
    graphics.lineStyle(3, 0x334155, 1);
    graphics.lineBetween(track.len, ground - 54, track.len, ground);
    for (let row = 0; row < 2; row += 1) {
      for (let col = 0; col < 3; col += 1) {
        graphics.fillStyle((row + col) % 2 ? 0xffffff : 0x0f172a, 1);
        graphics.fillRect(track.len + col * 7, ground - 54 + row * 7, 7, 7);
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

    graphics.fillStyle(0x3f6212, 1);
    graphics.beginPath();
    graphics.moveTo(x0, VIEW_H + 90);
    for (let x = x0; x <= x1; x += 10) graphics.lineTo(x, track.groundY(x));
    graphics.lineTo(x1, VIEW_H + 90);
    graphics.closePath();
    graphics.fillPath();

    graphics.lineStyle(3, 0x65a30d, 1);
    graphics.beginPath();
    let first = true;
    for (let x = x0; x <= x1; x += 10) {
      const y = track.groundY(x);
      if (first) {
        graphics.moveTo(x, y);
        first = false;
      } else {
        graphics.lineTo(x, y);
      }
    }
    graphics.strokePath();

    graphics.lineStyle(1.5, 0x4d7c0f, 0.55);
    for (let x = Math.ceil(x0 / 34) * 34; x <= x1; x += 34) {
      const ground = track.groundY(x);
      graphics.lineBetween(x, ground + 8, x + 12, ground + 20);
    }

    graphics.lineStyle(2, 0xffffff, 0.35);
    for (let d = Math.max(250, Math.floor(x0 / 250) * 250); d < x1; d += 250) {
      if (d >= track.len) break;
      const ground = track.groundY(d);
      graphics.lineBetween(d, ground - 22, d, ground);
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
    graphics.lineStyle(2, 0xfacc15, 0.75);
    let px = x;
    let py = y;
    for (let i = 0; i < 60; i += 1) {
      const step = 0.04;
      vy += G * step;
      x += vx * step;
      y += vy * step;
      if (i % 2 === 0) graphics.lineBetween(px, py, x, y);
      px = x;
      py = y;
      if (y >= track.groundY(x) - CAR_HALF_H) break;
    }
    graphics.lineStyle(2, 0xfacc15, 0.9);
    graphics.strokeCircle(x, track.groundY(x) - CAR_HALF_H, 10);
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
      graphics.fillStyle(particle.color, Math.max(0, particle.life));
      graphics.fillCircle(particle.x, particle.y - (1 - particle.life) * 26, particle.radius);
    }
  }

  private drawCountdown(): void {
    const text = this.countText;
    if (!text) return;
    if (this.session.phase === "countdown") {
      text
        .setVisible(true)
        .setText(String(clamp(Math.ceil(this.session.countdown), 1, 3)))
        .setColor("#f8fafc")
        .setAlpha(1);
      return;
    }
    if (this.session.phase === "race" && this.session.raceTime < 0.8) {
      text
        .setVisible(true)
        .setText("GO")
        .setColor("#4ade80")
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
        this.fxParticles.push({ x: event.x, y: event.y, life: 0.5, color: 0xfbbf24, radius: 8 });
      } else if (event.type === "can") {
        this.fxParticles.push({ x: event.x, y: event.y, life: 0.5, color: 0xf87171, radius: 8 });
      } else if (event.type === "crash") {
        this.fxParticles.push({ x: event.x, y: event.y, life: 0.7, color: 0xfb923c, radius: 16 });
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
    if (result.cheated) lines.push("Cheat run: the best time was not saved.");
    else if (result.best) lines.push("New best time for this level!");
    if (result.won) {
      lines.push(result.campaignComplete ? "Campaign complete! Endless 101+ unlocked." : `Level cleared \u2014 bank +15 coins.`);
    }

    const actions: DialogAction[] = [];
    if (result.won) {
      actions.push({
        label: result.level >= CAMPAIGN_LEVELS ? "Endless 101" : "Next level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    } else {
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

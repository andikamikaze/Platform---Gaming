/*
 * Phaser view for Drag Strip. Rules, tree timing, ET physics and match state
 * live in logic.ts/session.ts; this file draws the side-scrolling strip, the
 * Christmas tree, the cars and the gauges, and turns keyboard, pointer and
 * touch-pad input into session actions.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  AMBERS,
  CAM_LEAD,
  FINISH,
  GROUND,
  LANE_TOP,
  NOSE_OFF,
  SPAN,
  START,
  VIEW_H,
  VIEW_W,
  WORLD,
  type DragLevelData,
  type TrackId,
  type Vehicle,
  VEHICLES,
  bandsOf,
  clamp,
  formatEt,
  obstacleOf,
  shiftQuality,
  trackOf,
  weatherOf,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { DragStripSession, type CheatKey, type DragResult } from "./session";

const HUD_INTERVAL_MS = 120;
const RESULT_DIALOG_DELAY_MS = 500;

const THEMES: Record<TrackId, Theme> = {
  city: {
    skyTop: 0x38bdf8,
    skyBottom: 0xe0f2fe,
    horizon: 0x94a3b8,
    far: 0xcbd5e1,
    mid: 0x64748b,
    midDark: 0x475569,
    roadTop: 0x4b5563,
    roadBottom: 0x1f2937,
    edge: 0x94a3b8,
  },
  desert: {
    skyTop: 0xfbbf24,
    skyBottom: 0xfef3c7,
    horizon: 0xd97706,
    far: 0xfcd34d,
    mid: 0xb45309,
    midDark: 0x92400e,
    roadTop: 0x57534e,
    roadBottom: 0x292524,
    edge: 0xa8a29e,
  },
  coastal: {
    skyTop: 0x22d3ee,
    skyBottom: 0xcffafe,
    horizon: 0x0e7490,
    far: 0xa5f3fc,
    mid: 0x0891b2,
    midDark: 0x155e75,
    roadTop: 0x475569,
    roadBottom: 0x1e293b,
    edge: 0x7dd3fc,
  },
  mountain: {
    skyTop: 0x7dd3fc,
    skyBottom: 0xf1f5f9,
    horizon: 0x64748b,
    far: 0xcbd5e1,
    mid: 0x475569,
    midDark: 0x334155,
    roadTop: 0x52525b,
    roadBottom: 0x27272a,
    edge: 0xa1a1aa,
  },
  airport: {
    skyTop: 0x60a5fa,
    skyBottom: 0xe0f2fe,
    horizon: 0x94a3b8,
    far: 0xbfdbfe,
    mid: 0x64748b,
    midDark: 0x475569,
    roadTop: 0x3f3f46,
    roadBottom: 0x18181b,
    edge: 0xd4d4d8,
  },
  neon: {
    skyTop: 0x1e1b4b,
    skyBottom: 0x4c1d95,
    horizon: 0xa855f7,
    far: 0x6d28d9,
    mid: 0x7c3aed,
    midDark: 0x4c1d95,
    roadTop: 0x312e81,
    roadBottom: 0x0f172a,
    edge: 0xc084fc,
  },
};

const WEATHER_TINTS: Partial<Record<string, { color: number; alpha: number }>> = {
  night: { color: 0x0f172a, alpha: 0.55 },
  rain: { color: 0x64748b, alpha: 0.25 },
  storm: { color: 0x334155, alpha: 0.45 },
  dusk: { color: 0xfb923c, alpha: 0.2 },
  hot: { color: 0xfde047, alpha: 0.12 },
  fog: { color: 0xe2e8f0, alpha: 0.3 },
};

interface Theme {
  skyTop: number;
  skyBottom: number;
  horizon: number;
  far: number;
  mid: number;
  midDark: number;
  roadTop: number;
  roadBottom: number;
  edge: number;
}

interface CarShape {
  body: ReadonlyArray<readonly [number, number]>;
  glass: ReadonlyArray<readonly [number, number]>;
  front: number;
  rear: number;
  wheel: number;
}

const SEDAN_SHAPE: CarShape = {
  body: [
    [-54, -8],
    [-54, -16],
    [-50, -20],
    [-40, -21],
    [-26, -22],
    [-14, -32],
    [16, -32],
    [28, -22],
    [46, -19],
    [52, -18],
    [54, -14],
    [54, -8],
  ],
  glass: [
    [-12, -30],
    [14, -30],
    [24, -22],
    [-22, -22],
  ],
  front: 34,
  rear: -34,
  wheel: 9,
};

const CAR_SHAPES: Record<string, CarShape> = {
  sedan: SEDAN_SHAPE,
  muscle: {
    body: [
      [-56, -8],
      [-54, -20],
      [-34, -22],
      [-24, -30],
      [2, -30],
      [12, -22],
      [50, -18],
      [56, -8],
    ],
    glass: [
      [-22, -28],
      [0, -28],
      [8, -22],
      [-30, -22],
    ],
    front: 36,
    rear: -36,
    wheel: 10,
  },
  hatch: {
    body: [
      [-46, -8],
      [-44, -24],
      [-30, -32],
      [8, -32],
      [20, -22],
      [44, -18],
      [48, -8],
    ],
    glass: [
      [-28, -30],
      [6, -30],
      [16, -22],
      [-38, -22],
    ],
    front: 30,
    rear: -30,
    wheel: 8.5,
  },
  dragster: {
    body: [
      [-50, -10],
      [-46, -16],
      [-10, -16],
      [2, -22],
      [14, -22],
      [20, -16],
      [58, -12],
      [58, -8],
    ],
    glass: [
      [2, -21],
      [12, -21],
      [16, -16],
      [-2, -16],
    ],
    front: 44,
    rear: -38,
    wheel: 13,
  },
  ev: {
    body: [
      [-50, -8],
      [-52, -20],
      [-40, -30],
      [-16, -31],
      [10, -31],
      [30, -30],
      [44, -22],
      [50, -12],
      [50, -8],
    ],
    glass: [
      [-30, -27],
      [12, -27],
      [26, -19],
      [-38, -19],
    ],
    front: 32,
    rear: -32,
    wheel: 9,
  },
  roadster: {
    body: [
      [-52, -8],
      [-50, -16],
      [-20, -18],
      [-14, -24],
      [-2, -24],
      [4, -18],
      [44, -14],
      [52, -8],
    ],
    glass: [
      [-12, -23],
      [-2, -23],
      [2, -18],
      [-16, -18],
    ],
    front: 34,
    rear: -34,
    wheel: 8.5,
  },
};

function carShapeOf(body: string): CarShape {
  return CAR_SHAPES[body] ?? SEDAN_SHAPE;
}

function hexColor(hex: string): number {
  return Number.parseInt(hex.replace("#", ""), 16);
}

function mixColor(from: number, to: number, t: number): number {
  const fr = (from >> 16) & 0xff;
  const fg = (from >> 8) & 0xff;
  const fb = from & 0xff;
  const tr = (to >> 16) & 0xff;
  const tg = (to >> 8) & 0xff;
  const tb = to & 0xff;
  const r = Math.round(fr + (tr - fr) * t);
  const g = Math.round(fg + (tg - fg) * t);
  const b = Math.round(fb + (tb - fb) * t);
  return (r << 16) | (g << 8) | b;
}

interface Metrics {
  scale: number;
  ox: number;
  oy: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  size: number;
}

export interface DragStripSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class DragStripScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: DragStripSceneHooks;
  private readonly session: DragStripSession;

  private root: Phaser.GameObjects.Container | null = null;
  private skyG: Phaser.GameObjects.Graphics | null = null;
  private farLayer: Phaser.GameObjects.Container | null = null;
  private midLayer: Phaser.GameObjects.Container | null = null;
  private worldLayer: Phaser.GameObjects.Container | null = null;
  private dynamicG: Phaser.GameObjects.Graphics | null = null;
  private bannerTitle: Phaser.GameObjects.Text | null = null;
  private bannerSub: Phaser.GameObjects.Text | null = null;
  private hintText: Phaser.GameObjects.Text | null = null;
  private shiftText: Phaser.GameObjects.Text | null = null;
  private laneLabels: Array<Phaser.GameObjects.Text | null> = [null, null];

  private metrics: Metrics = { scale: 1, ox: 0, oy: 0 };
  private trackKey = "";
  private padVisible = false;
  private hudAccumulator = 0;
  private resultScheduled = false;

  private lastShiftCount = 0;
  private shiftFlash = "";
  private shiftFlashColor = "#facc15";
  private shiftFlashUntil = 0;

  private particles: Particle[] = [];
  private particleSeq = 0;

  constructor(shell: GameShell, hooks: DragStripSceneHooks) {
    super("drag-strip");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new DragStripSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.handleResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(0x0b1120);

    this.root = this.add.container(0, 0);
    this.skyG = this.add.graphics();
    this.farLayer = this.add.container(0, 0);
    this.midLayer = this.add.container(0, 0);
    this.worldLayer = this.add.container(0, 0);
    this.dynamicG = this.add.graphics();
    this.root.add([this.skyG, this.farLayer, this.midLayer, this.worldLayer, this.dynamicG]);

    this.bannerTitle = this.add
      .text(VIEW_W / 2, 148, "", {
        fontFamily: "system-ui, sans-serif",
        fontStyle: "bold",
        fontSize: "26px",
        color: "#e2e8f0",
      })
      .setOrigin(0.5)
      .setVisible(false);
    this.bannerSub = this.add
      .text(VIEW_W / 2, 174, "", {
        fontFamily: "monospace",
        fontSize: "12px",
        color: "#94a3b8",
      })
      .setOrigin(0.5)
      .setVisible(false);
    this.hintText = this.add
      .text(424, 44, "", {
        fontFamily: "monospace",
        fontStyle: "bold",
        fontSize: "10px",
        color: "#facc15",
      })
      .setOrigin(0, 0.5)
      .setVisible(false);
    this.shiftText = this.add
      .text(0, 0, "", {
        fontFamily: "monospace",
        fontStyle: "bold",
        fontSize: "15px",
        color: "#facc15",
        stroke: "#0f172a",
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setVisible(false);
    for (const lane of [0, 1] as const) {
      this.laneLabels[lane] = this.add
        .text(0, 0, "", {
          fontFamily: "monospace",
          fontStyle: "bold",
          fontSize: "10px",
          color: lane === 0 ? "#bfdbfe" : "#fecaca",
        })
        .setOrigin(0.5)
        .setVisible(false);
    }
    this.root.add([
      this.bannerTitle,
      this.bannerSub,
      this.hintText,
      this.shiftText,
      ...this.laneLabels.filter((label): label is Phaser.GameObjects.Text => label !== null),
    ]);

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);

    this.layout();
    this.drawStatic(true);
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.updateHud();

    if (this.session.phase === "pick") this.openVehicle();
  }

  update(time: number, delta: number): void {
    this.pollPad();
    if (!this.frozen()) this.session.advance(delta);
    this.drawDynamic(time, delta);
    this.drawBanner();
    this.hudAccumulator += delta;
    if (this.hudAccumulator >= HUD_INTERVAL_MS) {
      this.hudAccumulator = 0;
      this.updateHud();
    }
  }

  /* ------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartMatch(): void {
    this.closeDialogs();
    this.shell.setPaused(false);
    this.session.restart();
    this.resetView();
    if (this.session.phase === "pick") this.openVehicle();
  }

  nextLevel(): void {
    this.closeDialogs();
    this.shell.setPaused(false);
    this.session.next();
    this.resetView();
  }

  stepLevel(delta: number): void {
    const target = this.session.levelIndex + delta;
    if (this.session.goTo(target)) this.resetView();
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

  private resetView(): void {
    this.trackKey = "";
    this.lastShiftCount = 0;
    this.particles = [];
    this.drawStatic(true);
    this.updateHud();
  }

  /* ---------------------------------- input --------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKeyDown, this);
    this.input.on("pointerdown", this.handlePointerDown, this);
    this.input.mouse?.disableContextMenu();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.keyboard?.off("keydown", this.handleKeyDown, this);
      this.input.off("pointerdown", this.handlePointerDown, this);
    });
  }

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.frozen() || pointer.rightButtonDown()) return;
    this.act();
  }

  private handleKeyDown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (
      target instanceof HTMLElement &&
      target.closest("button") &&
      (event.code === "Space" || event.code === "Enter")
    ) {
      return;
    }
    if (event.repeat) return;
    const frozen = this.frozen();
    switch (event.code) {
      case "Space":
      case "Enter":
        if (frozen) return;
        event.preventDefault();
        this.act();
        break;
      case "KeyH":
        event.preventDefault();
        this.toggleHelp();
        break;
      case "KeyC":
        event.preventDefault();
        this.toggleCheats();
        break;
      case "KeyI":
        if (frozen) return;
        event.preventDefault();
        this.toggleHint();
        break;
      case "KeyL":
        if (frozen) return;
        event.preventDefault();
        this.openLevels();
        break;
      case "KeyV":
        if (frozen) return;
        event.preventDefault();
        this.openVehicle();
        break;
      case "KeyR":
        event.preventDefault();
        this.restartMatch();
        break;
      case "BracketLeft":
        if (frozen) return;
        event.preventDefault();
        this.stepLevel(-1);
        break;
      case "BracketRight":
        if (frozen) return;
        event.preventDefault();
        this.stepLevel(1);
        break;
      default:
        break;
    }
  }

  private pollPad(): void {
    if (this.shell.consumePress(0, "go") && !this.frozen()) this.act();
    if (this.shell.consumePress(0, "hint") && !this.frozen()) this.toggleHint();
    if (this.shell.consumePress(0, "levels") && !this.frozen()) this.openLevels();
  }

  private act(): void {
    const outcome = this.session.act();
    if (outcome === "pick") this.openVehicle();
    this.updateHud();
  }

  private frozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen();
  }

  /* --------------------------------- dialogs -------------------------------- */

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
    this.shell.hideDialog("help");
    this.hooks.onCheats();
  }

  private closeDialogs(): void {
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("levels");
    this.shell.hideDialog("vehicle");
    this.shell.hideDialog("result");
  }

  private openVehicle(): void {
    if (
      this.session.phase === "tree" ||
      this.session.phase === "run" ||
      this.session.phase === "result"
    ) {
      return;
    }
    const grid = h("div", { class: "shell-cheats" });
    for (const vehicle of VEHICLES) {
      const selected = this.session.vehicleId === vehicle.id;
      const button = h(
        "button",
        { class: "shell-button", type: "button" },
        `${selected ? "\u25cf " : ""}${vehicle.name} \u00b7 ${vehicle.tag} \u00b7 ET ${vehicle.base.toFixed(2)}s \u00b7 ${vehicle.gears} gears \u00b7 ${vehicle.specs.hp} HP ${vehicle.specs.drivetrain}`,
      );
      button.addEventListener("click", () => {
        this.session.pickVehicle(vehicle.id);
        this.shell.hideDialog("vehicle");
        this.resetView();
      });
      grid.append(button);
    }
    this.shell.showDialog("vehicle", {
      title: "Choose your vehicle",
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text: "Legacy vehicle table: balance gears, launch RPM and shift windows to the level.",
        }),
        grid,
      ),
    });
  }

  private openLevels(): void {
    const session = this.session;
    const level = session.level;
    const best = session.bestForLevel();
    const body = h(
      "div",
      {},
      h("p", { text: `Level ${session.levelIndex} \u00b7 ${level.name}${session.endless ? " (endless)" : ""}` }),
      h("p", {
        text: `${trackOf(level).name} \u00b7 ${weatherOf(level).name} \u00b7 ${obstacleOf(level).name}`,
      }),
      h("p", {
        text: `Target ET ${level.targetEt.toFixed(2)}s \u00b7 Rival ${session.opponentVehicle.name}`,
      }),
      h("p", { text: best === null ? "Best: \u2013" : `Best: ${formatEt(best)}s` }),
      h("p", { text: `Highest unlocked level: ${session.unlocked}` }),
    );
    const actions: DialogAction[] = [
      {
        label: "\u25c0 Previous",
        close: false,
        onClick: () => {
          this.stepLevel(-1);
          this.openLevels();
        },
      },
      {
        label: "Next \u25b6",
        close: false,
        onClick: () => {
          this.stepLevel(1);
          this.openLevels();
        },
      },
      {
        label: "Start level",
        variant: "primary",
        onClick: () => {
          this.closeDialogs();
          this.session.restart();
          this.resetView();
        },
      },
    ];
    this.shell.showDialog("levels", { title: "Levels", body, actions });
  }

  /* --------------------------------- results -------------------------------- */

  private handleResult(result: DragResult): void {
    this.updateHud();
    if (this.resultScheduled) return;
    this.resultScheduled = true;
    this.time.delayedCall(RESULT_DIALOG_DELAY_MS, () => {
      this.resultScheduled = false;
      this.showResult(result);
    });
  }

  private showResult(result: DragResult): void {
    const lines: string[] = [`Level ${result.level} \u00b7 ${result.name}`];
    lines.push(
      result.falseStart
        ? "Red light \u2014 false start."
        : `You ${formatEt(result.playerEt)}s vs rival ${formatEt(result.opponentEt)}s \u00b7 target ${result.targetEt.toFixed(2)}s`,
    );
    if (result.best) lines.push("New best ET!");
    if (result.assisted) lines.push("Assisted run \u2014 cheats do not save best times or unlock levels.");
    if (result.won && !result.assisted) {
      if (result.campaignComplete) lines.push("Campaign complete \u2014 endless levels 101+ unlocked.");
      else if (result.endless) lines.push(`Endless ${result.level} cleared.`);
      else lines.push(`Level ${result.level} cleared \u2014 next: ${result.level + 1}.`);
    }

    const actions: DialogAction[] = [];
    if (result.won) {
      actions.push({
        label: result.level >= CAMPAIGN_LEVELS ? "Start endless" : "Next level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    } else {
      actions.push({ label: "Try again", variant: "primary", onClick: () => this.restartMatch() });
    }
    actions.push({ label: "Replay", onClick: () => this.restartMatch() });
    actions.push({
      label: "Change vehicle",
      onClick: () => {
        this.session.repick();
        this.resetView();
        this.openVehicle();
      },
    });
    actions.push({ label: "Levels", onClick: () => this.openLevels() });

    this.shell.showDialog("result", {
      title: result.won ? "Level Clear!" : "Try Again",
      body: h(
        "div",
        {},
        ...lines.map((line) => h("p", { text: line })),
      ),
      actions,
    });
  }

  /* --------------------------------- layout --------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const margin = 8;
    const padReserve = this.padVisible ? Math.min(160, height * 0.28) : 0;
    const usableHeight = Math.max(120, height - padReserve);
    const scale = clamp(
      Math.min((width - margin * 2) / VIEW_W, (usableHeight - margin * 2) / VIEW_H),
      0.1,
      2.2,
    );
    this.metrics = {
      scale,
      ox: (width - VIEW_W * scale) / 2,
      oy: (usableHeight - VIEW_H * scale) / 2,
    };
    this.root?.setPosition(this.metrics.ox, this.metrics.oy).setScale(scale);
  }

  /* -------------------------------- rendering ------------------------------- */

  private cameraX(): number {
    return clamp(START + this.session.run[0].p * SPAN - NOSE_OFF - CAM_LEAD, 0, WORLD - VIEW_W);
  }

  private drawStatic(force = false): void {
    const level = this.session.level;
    const key = `${this.session.levelIndex}:${level.track}`;
    if (!force && key === this.trackKey) return;
    this.trackKey = key;
    const theme = THEMES[trackOf(level).id];
    this.drawSky(theme, level);
    this.drawFar(theme);
    this.drawMid(theme);
    this.drawWorld(theme);
  }

  private drawSky(theme: Theme, level: DragLevelData): void {
    const g = this.skyG;
    if (!g) return;
    g.clear();
    const steps = 6;
    for (let step = 0; step < steps; step += 1) {
      const t = step / (steps - 1);
      g.fillStyle(mixColor(theme.skyTop, theme.skyBottom, t), 1);
      g.fillRect(0, (VIEW_H * step) / steps, VIEW_W, VIEW_H / steps + 1);
    }
    g.lineStyle(2, theme.horizon, 0.8);
    g.lineBetween(0, 150, VIEW_W, 150);

    const tint = WEATHER_TINTS[level.weather];
    if (tint) {
      g.fillStyle(tint.color, tint.alpha);
      g.fillRect(0, 0, VIEW_W, 150);
    }
  }

  private drawFar(theme: Theme): void {
    const layer = this.farLayer;
    if (!layer) return;
    layer.removeAll(true);
    const g = this.add.graphics();
    layer.add(g);
    for (let i = 0; i < 40; i += 1) {
      const x = i * 70 + ((i * 53) % 70);
      const w = 70 + ((i * 37) % 90);
      const height = 26 + ((i * 29) % 78);
      g.fillStyle(theme.far, 0.6);
      g.fillRect(x, 140 - height, w, height);
    }
  }

  private drawMid(theme: Theme): void {
    const layer = this.midLayer;
    if (!layer) return;
    layer.removeAll(true);
    const g = this.add.graphics();
    layer.add(g);
    for (let x = 80; x < 3600; x += 460) {
      g.lineStyle(4, theme.mid, 1);
      g.lineBetween(x, 150, x, 78);
      g.fillStyle(theme.midDark, 1);
      g.fillRect(x - 14, 72, 28, 7);
    }
  }

  private drawWorld(theme: Theme): void {
    const layer = this.worldLayer;
    if (!layer) return;
    layer.removeAll(true);
    const g = this.add.graphics();
    layer.add(g);

    for (const lane of [0, 1] as const) {
      g.fillStyle(lane === 0 ? theme.roadTop : theme.roadBottom, 1);
      g.fillRect(0, LANE_TOP[lane], WORLD, 102);
      g.lineStyle(2, theme.edge, 0.45);
      g.lineBetween(0, LANE_TOP[lane], WORLD, LANE_TOP[lane]);
      g.lineBetween(0, LANE_TOP[lane] + 102, WORLD, LANE_TOP[lane] + 102);
    }

    for (const y of [242, 368]) {
      g.fillStyle(0xfbbf24, 0.8);
      for (let x = 0; x < WORLD; x += 64) g.fillRect(x, y, 30, 4);
    }

    g.fillStyle(0xef4444, 1);
    for (const lane of [0, 1] as const) g.fillRect(START - 4, LANE_TOP[lane], 4, 102);

    const marks: ReadonlyArray<readonly [number, string]> = [
      [60 / 1320, "60 FT"],
      [330 / 1320, "330 FT"],
      [0.5, "1/8 MI"],
      [1000 / 1320, "1000 FT"],
    ];
    for (const [fraction, label] of marks) {
      const x = START + fraction * SPAN;
      g.lineStyle(3, 0xfbbf24, 1);
      for (const lane of [0, 1] as const) {
        g.lineBetween(x, LANE_TOP[lane], x, LANE_TOP[lane] + 10);
      }
      this.worldText(layer, x, 146, label, "10px", "#fbbf24");
    }

    for (const lane of [0, 1] as const) {
      const top = LANE_TOP[lane];
      for (let row = 0; row * 12 < 102; row += 1) {
        for (let column = 0; column < 2; column += 1) {
          const height = Math.min(12, 102 - row * 12);
          g.fillStyle((row + column) % 2 === 0 ? 0x111827 : 0xffffff, 1);
          g.fillRect(FINISH + column * 9, top + row * 12, 9, height);
        }
      }
    }
    this.worldText(layer, FINISH + 9, 146, "FINISH", "11px", "#ef4444");

    g.fillStyle(0x9ca3af, 1);
    for (let x = 200; x < WORLD; x += 300) g.fillRect(x, 386, 4, 12);
  }

  private worldText(
    layer: Phaser.GameObjects.Container,
    x: number,
    y: number,
    text: string,
    size: string,
    color: string,
  ): void {
    const label = this.add
      .text(x, y, text, {
        fontFamily: "monospace",
        fontStyle: "bold",
        fontSize: size,
        color,
      })
      .setOrigin(0.5, 1);
    layer.add(label);
  }

  private drawDynamic(time: number, delta: number): void {
    const g = this.dynamicG;
    if (!g) return;
    g.clear();
    const cam = this.cameraX();
    if (this.farLayer) this.farLayer.x = -cam * 0.25;
    if (this.midLayer) this.midLayer.x = -cam * 0.55;
    if (this.worldLayer) this.worldLayer.x = -cam;

    for (const actor of [0, 1] as const) {
      const vehicle = this.session.vehicleFor(actor);
      const run = this.session.run[actor];
      const label = this.laneLabels[actor];
      if (!vehicle) {
        label?.setVisible(false);
        continue;
      }
      const x = START + run.p * SPAN - NOSE_OFF - cam;
      const y = GROUND[actor];
      const tilt = run.launched && run.simMs < 600 ? -4 * (1 - run.simMs / 600) : 0;
      this.drawCar(g, x, y, vehicle, run.simMs * 0.35, tilt, actor === 0);
      if (label) {
        label
          .setVisible(true)
          .setText(actor === 0 ? "YOU" : this.session.opponentLabel)
          .setPosition(clamp(x, 44, VIEW_W - 44), y - 48);
      }
    }

    this.drawTree(g);
    if (this.session.hintOn) this.drawHint(g);
    else this.hintText?.setVisible(false);
    this.updateParticles(delta);
    this.drawParticles(g);
    this.updateShiftFlash(time);
    this.drawProgress(g);
  }

  private drawCar(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    vehicle: Vehicle,
    wheelDeg: number,
    tilt: number,
    mine: boolean,
  ): void {
    const shape = carShapeOf(vehicle.body);
    const color = hexColor(vehicle.color);
    g.fillStyle(0x000000, 0.22);
    g.fillEllipse(x, y + 5, 126, 12);
    g.save();
    g.translateCanvas(x, y);
    g.rotateCanvas(Phaser.Math.DegToRad(tilt));

    this.tracePolygon(g, shape.body);
    g.fillStyle(color, 1);
    g.fillPath();
    this.tracePolygon(g, shape.body);
    g.lineStyle(1.5, 0x1f2937, 1);
    g.strokePath();

    this.tracePolygon(g, shape.glass);
    g.fillStyle(0xffffff, 0.4);
    g.fillPath();

    g.lineStyle(2, 0xffffff, 0.35);
    g.lineBetween(shape.rear + 8, -18, shape.front - 8, -13);

    this.drawWheel(g, shape.rear, shape.wheel, wheelDeg * 0.94);
    this.drawWheel(g, shape.front, shape.wheel, wheelDeg);

    if (mine) {
      g.lineStyle(1.5, 0x7aa7ff, 0.55);
      g.strokeRoundedRect(-60, -42, 122, 42, 8);
    }
    g.restore();
  }

  private tracePolygon(
    g: Phaser.GameObjects.Graphics,
    points: ReadonlyArray<readonly [number, number]>,
  ): void {
    g.beginPath();
    points.forEach(([x, y], index) => {
      if (index === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    });
    g.closePath();
  }

  private drawWheel(
    g: Phaser.GameObjects.Graphics,
    x: number,
    radius: number,
    angleDeg: number,
  ): void {
    g.fillStyle(0x1f2937, 1);
    g.fillCircle(x, 0, radius);
    const angle = Phaser.Math.DegToRad(angleDeg);
    g.lineStyle(2, 0x9aa3af, 1);
    for (let spoke = 0; spoke < 4; spoke += 1) {
      const a = angle + (spoke * Math.PI) / 2;
      g.lineBetween(
        x - Math.cos(a) * (radius - 2),
        -Math.sin(a) * (radius - 2),
        x + Math.cos(a) * (radius - 2),
        Math.sin(a) * (radius - 2),
      );
    }
    g.fillStyle(0x6b7280, 1);
    g.fillCircle(x, 0, 2.5);
  }

  private drawTree(g: Phaser.GameObjects.Graphics): void {
    const session = this.session;
    const now = session.clockMs;
    const live = session.phase === "tree" || session.phase === "run" || session.phase === "result";
    const amberPhase = session.phase === "tree";
    for (const lane of [0, 1] as const) {
      const top = LANE_TOP[lane] + 8;
      const cx = 35;
      g.fillStyle(0xffffff, 1);
      g.fillRect(cx - 11, top, 22, 90);
      g.lineStyle(2, 0xd1d5db, 1);
      g.strokeRect(cx - 11, top, 22, 90);

      const fs = session.run[lane].fs;
      const greenOn = live && !fs && session.greenAt[lane] > 0 && now >= session.greenAt[lane];
      const bulbs: Array<{ y: number; on: boolean; color: number }> = [];
      for (let step = 0; step < AMBERS.length; step += 1) {
        bulbs.push({
          y: top + 13 + step * 16,
          on: amberPhase && now >= session.treeT0 + (AMBERS[step] ?? 0),
          color: 0xf59e0b,
        });
      }
      bulbs.push({ y: top + 63, on: greenOn, color: 0x10b981 });
      bulbs.push({ y: top + 79, on: fs, color: 0xef4444 });

      for (const bulb of bulbs) {
        g.fillStyle(bulb.on ? bulb.color : 0xe5e7eb, 1);
        g.fillCircle(cx, bulb.y, 5.5);
        g.lineStyle(2, bulb.on ? bulb.color : 0x9ca3af, 1);
        g.strokeCircle(cx, bulb.y, 5.5);
        if (bulb.on) {
          g.fillStyle(bulb.color, 0.6);
          g.fillCircle(cx, bulb.y, 3.5);
        }
      }
    }
  }

  private drawHint(g: Phaser.GameObjects.Graphics): void {
    const vehicle = this.session.playerVehicle;
    const run = this.session.run[0];
    if (!vehicle) return;
    const wide = this.session.cheats.wideBand;
    const bands = bandsOf(vehicle, wide);
    const x0 = 420;
    const x1 = 860;
    const y = 18;
    const height = 12;

    g.fillStyle(0x0f172a, 0.72);
    g.fillRect(x0 - 4, y - 4, x1 - x0 + 8, height + 8);
    g.lineStyle(1, 0x94a3b8, 0.8);
    g.strokeRect(x0 - 4, y - 4, x1 - x0 + 8, height + 8);

    g.fillStyle(0x22c55e, 0.35);
    g.fillRect(x0 + bands.green[0] * (x1 - x0), y, (bands.green[1] - bands.green[0]) * (x1 - x0), height);
    g.fillStyle(0xfacc15, 0.55);
    g.fillRect(x0 + bands.band[0] * (x1 - x0), y, (bands.band[1] - bands.band[0]) * (x1 - x0), height);

    const marker = x0 + clamp(run.rpm, 0, 1) * (x1 - x0);
    g.fillStyle(0xffffff, 1);
    g.fillRect(marker - 1.5, y - 5, 3, height + 10);

    const quality = shiftQuality(run.rpm, vehicle, wide);
    this.hintText
      ?.setVisible(true)
      .setText(
        `HINT \u00b7 ${quality.toUpperCase()} \u00b7 PERFECT ${Math.round(bands.band[0] * 100)}-${Math.round(
          bands.band[1] * 100,
        )}%`,
      )
      .setPosition(424, 42);
  }

  private updateParticles(delta: number): void {
    const dt = Math.min(48, delta);
    for (const particle of this.particles) {
      particle.x += (particle.vx * dt) / 16;
      particle.y += (particle.vy * dt) / 16;
      particle.life -= (0.03 * dt) / 16;
    }
    this.particles = this.particles.filter((particle) => particle.life > 0);

    const run = this.session.run[0];
    if (!run.launched || run.done) return;
    const cam = this.cameraX();
    const x = START + run.p * SPAN - NOSE_OFF - cam - 52;
    const y = GROUND[0] - 2;
    for (let burst = 0; burst < 2; burst += 1) {
      this.particleSeq += 1;
      const wobble = Math.sin(this.particleSeq * 1.7);
      this.particles.push({
        x,
        y,
        vx: -2 - (this.particleSeq % 3),
        vy: -0.5 - wobble * 0.8,
        life: 1,
        size: 3 + (this.particleSeq % 3),
      });
    }
    if (this.particles.length > 60) this.particles.splice(0, this.particles.length - 60);
  }

  private drawParticles(g: Phaser.GameObjects.Graphics): void {
    for (const particle of this.particles) {
      g.fillStyle(0x9ca3af, particle.life * 0.5);
      g.fillCircle(particle.x, particle.y, particle.size * particle.life);
    }
  }

  private updateShiftFlash(time: number): void {
    const count = this.session.run[0].shifts.length;
    if (count < this.lastShiftCount) this.lastShiftCount = count;
    if (count > this.lastShiftCount) {
      const quality = this.session.run[0].shifts[count - 1];
      if (quality) {
        this.shiftFlash = quality.toUpperCase();
        this.shiftFlashColor =
          quality === "perfect"
            ? "#4ade80"
            : quality === "good"
              ? "#facc15"
              : quality === "late"
                ? "#fb923c"
                : "#f87171";
        this.shiftFlashUntil = time + 750;
      }
      this.lastShiftCount = count;
    }
    const text = this.shiftText;
    if (!text) return;
    if (time < this.shiftFlashUntil) {
      const x = START + this.session.run[0].p * SPAN - NOSE_OFF - this.cameraX();
      text
        .setVisible(true)
        .setText(this.shiftFlash)
        .setColor(this.shiftFlashColor)
        .setPosition(clamp(x, 50, VIEW_W - 50), GROUND[0] - 66);
    } else {
      text.setVisible(false);
    }
  }

  private drawProgress(g: Phaser.GameObjects.Graphics): void {
    const x0 = 140;
    const x1 = VIEW_W - 140;
    const y = VIEW_H - 22;
    g.fillStyle(0x0f172a, 0.72);
    g.fillRoundedRect(x0 - 8, y - 10, x1 - x0 + 16, 20, 10);
    g.lineStyle(1, 0x94a3b8, 0.5);
    g.strokeRoundedRect(x0 - 8, y - 10, x1 - x0 + 16, 20, 10);
    for (const actor of [0, 1] as const) {
      const vehicle = this.session.vehicleFor(actor);
      const dotY = y + (actor === 0 ? -4 : 4);
      const dotX = x0 + this.session.run[actor].p * (x1 - x0);
      g.fillStyle(vehicle ? hexColor(vehicle.color) : 0x94a3b8, 1);
      g.fillCircle(dotX, dotY, 5);
      g.lineStyle(2, 0xffffff, 0.8);
      g.strokeCircle(dotX, dotY, 5);
    }
  }

  private drawBanner(): void {
    const session = this.session;
    let title = "";
    let sub = "";
    let color = "#e2e8f0";

    if (session.phase === "pick") {
      title = "PICK A VEHICLE";
      sub = "GO opens the garage";
    } else if (session.phase === "stage") {
      title = `LEVEL ${session.levelIndex}`;
      sub = `vs ${session.opponentLabel} \u00b7 ${trackOf(session.level).name}`;
    } else if (session.phase === "tree") {
      title = "GET READY";
      sub = "Wait for the green";
    } else if (session.phase === "result" && session.result) {
      if (session.result.reason === "fs") {
        title = "RED LIGHT";
        sub = "False start";
        color = "#f87171";
      } else {
        const win = session.result.winner === 0;
        title = win ? "YOU WIN" : "RIVAL WINS";
        sub = `${formatEt(session.result.ets[0])}s vs ${formatEt(session.result.ets[1])}s \u00b7 target ${session.level.targetEt.toFixed(2)}s`;
        color = win ? "#4ade80" : "#f87171";
      }
    } else if (session.phase === "over") {
      title = session.won ? "LEVEL CLEAR" : "LEVEL FAILED";
      sub = session.won ? "Next level unlocked" : "Try again";
      color = session.won ? "#4ade80" : "#f87171";
    }

    const banner = this.bannerTitle;
    const subtitle = this.bannerSub;
    if (!banner || !subtitle) return;
    if (!title) {
      banner.setVisible(false);
      subtitle.setVisible(false);
      return;
    }
    banner.setVisible(true).setText(title).setColor(color);
    subtitle.setVisible(true).setText(sub);
  }

  /* ----------------------------------- HUD ---------------------------------- */

  private updateHud(): void {
    const session = this.session;
    const run = session.run[0];
    const vehicle = session.playerVehicle;
    this.shell.setChip(
      "level",
      session.endless ? `E${session.levelIndex}` : `${session.levelIndex}/${CAMPAIGN_LEVELS}`,
    );
    this.shell.setChip("target", `${session.level.targetEt.toFixed(2)}s`);
    const best = session.bestForLevel();
    this.shell.setChip("best", best === null ? "\u2013" : `${formatEt(best)}s`);
    const weather = weatherOf(session.level);
    const obstacle = obstacleOf(session.level);
    this.shell.setChip(
      "weather",
      obstacle.id === "none" ? weather.name : `${weather.name} \u00b7 ${obstacle.name}`,
    );
    const cheatOn = Object.values(session.cheats).some(Boolean);
    this.shell.setChip("status", cheatOn ? `${session.statusText()} \u00b7 CHEAT` : session.statusText());
    this.shell.setChip("gear", vehicle ? `${run.gear}/${vehicle.gears}` : "\u2013");
    this.shell.setChip("rpm", String(Math.round(run.rpm * 8000)));
    this.shell.setChip("mph", String(Math.round(run.mph)));
    this.shell.setChip("rt", run.fs ? "FS" : run.rt === null ? "\u2013" : `${(run.rt / 1000).toFixed(3)}`);
    this.shell.setChip(
      "et",
      run.fs ? "FS" : run.et !== null ? formatEt(run.et) : (run.simMs / 1000).toFixed(2),
    );
    this.shell.setChip("opp", session.opponentLabel);
  }
}

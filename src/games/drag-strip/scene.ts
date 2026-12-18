/*
 * Phaser view for Drag Strip. Rules, tree timing, ET physics and match state
 * live in logic.ts/session.ts; this file draws the side-scrolling strip, the
 * Christmas tree, the cars and the gauges, and turns keyboard, pointer and
 * touch-pad input into session actions.
 *
 * All drawing goes through the shared pixel kit (src/engine/pixel): VGA/MIX
 * colours only, integer primitives, stamped polygons and pixel typography.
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

const C = cartridge("drag-strip");

const HUD_INTERVAL_MS = 120;
const RESULT_DIALOG_DELAY_MS = 500;

/* ------------------------------- VGA themes ------------------------------- */

const THEMES: Record<TrackId, Theme> = {
  city: {
    skyTop: VGA.blue,
    skyBottom: VGA.cyan,
    horizon: VGA.gray,
    far: VGA.silver,
    mid: VGA.gray,
    midDark: MIX.inkMuted,
    roadTop: MIX.inkMuted,
    roadBottom: MIX.deepGray,
    edge: VGA.silver,
  },
  desert: {
    skyTop: MIX.brown,
    skyBottom: VGA.yellow,
    horizon: MIX.brownLight,
    far: VGA.yellow,
    mid: MIX.brown,
    midDark: MIX.deepOlive,
    roadTop: VGA.gray,
    roadBottom: MIX.deepGray,
    edge: VGA.silver,
  },
  coastal: {
    skyTop: VGA.teal,
    skyBottom: VGA.cyan,
    horizon: VGA.teal,
    far: VGA.cyan,
    mid: VGA.teal,
    midDark: MIX.deepTeal,
    roadTop: MIX.inkMuted,
    roadBottom: MIX.deepGray,
    edge: VGA.cyan,
  },
  mountain: {
    skyTop: VGA.cyan,
    skyBottom: VGA.white,
    horizon: VGA.gray,
    far: VGA.silver,
    mid: MIX.inkMuted,
    midDark: MIX.deepGray,
    roadTop: MIX.inkMuted,
    roadBottom: MIX.deepGray,
    edge: VGA.silver,
  },
  airport: {
    skyTop: VGA.blue,
    skyBottom: MIX.silverLight,
    horizon: VGA.gray,
    far: VGA.silver,
    mid: VGA.gray,
    midDark: MIX.inkMuted,
    roadTop: MIX.inkMuted,
    roadBottom: MIX.night,
    edge: VGA.silver,
  },
  neon: {
    skyTop: MIX.deepPurple,
    skyBottom: VGA.purple,
    horizon: VGA.magenta,
    far: VGA.purple,
    mid: VGA.magenta,
    midDark: MIX.deepPurple,
    roadTop: MIX.deepNavy,
    roadBottom: MIX.night,
    edge: VGA.magenta,
  },
};

/** Weather replaces the sky pair with a discrete VGA dither, never an alpha tint. */
const WEATHER_TINTS: Partial<Record<string, { top: number; bottom: number }>> = {
  night: { top: MIX.deepNavy, bottom: MIX.night },
  rain: { top: VGA.gray, bottom: MIX.inkMuted },
  storm: { top: MIX.inkMuted, bottom: MIX.deepGray },
  dusk: { top: MIX.brown, bottom: MIX.brownLight },
  hot: { top: VGA.yellow, bottom: VGA.olive },
  fog: { top: VGA.silver, bottom: MIX.silverLight },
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

/** VGA partner for a car body colour, used as the sprite shade. */
const SHADES: Readonly<Record<number, number>> = {
  [VGA.red]: VGA.maroon,
  [VGA.maroon]: MIX.deepMaroon,
  [VGA.green]: MIX.deepGreen,
  [VGA.lime]: VGA.green,
  [VGA.purple]: MIX.deepPurple,
  [VGA.magenta]: VGA.purple,
  [VGA.yellow]: VGA.olive,
  [VGA.olive]: MIX.deepOlive,
  [VGA.cyan]: VGA.teal,
  [VGA.teal]: MIX.deepTeal,
  [VGA.blue]: VGA.navy,
  [VGA.navy]: MIX.deepNavy,
  [VGA.gray]: MIX.inkMuted,
  [VGA.silver]: VGA.gray,
  [VGA.white]: VGA.silver,
  [MIX.deepTeal]: VGA.navy,
};

function shadeOf(color: number): number {
  return SHADES[color] ?? MIX.inkMuted;
}

/** Cached two-colour sky dither; one texture per colour pair. */
function skyKey(scene: Phaser.Scene, top: number, bottom: number): string {
  return patternTexture(
    scene,
    `drag-sky-${top.toString(16)}-${bottom.toString(16)}`,
    top,
    bottom,
    DITHER.check50,
    4,
  );
}

/* -------------------------------- car shapes ------------------------------- */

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
  private skySprite: Phaser.GameObjects.TileSprite | null = null;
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
  private shiftFlashColor = hex(VGA.yellow);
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
    this.cameras.main.setBackgroundColor(MIX.night);

    this.root = this.add.container(0, 0);
    this.skySprite = this.add
      .tileSprite(0, 0, VIEW_W, VIEW_H, skyKey(this, MIX.deepNavy, MIX.night))
      .setOrigin(0, 0);
    this.skyG = this.add.graphics();
    this.farLayer = this.add.container(0, 0);
    this.midLayer = this.add.container(0, 0);
    this.worldLayer = this.add.container(0, 0);
    this.dynamicG = this.add.graphics();
    this.root.add([this.skySprite, this.skyG, this.farLayer, this.midLayer, this.worldLayer, this.dynamicG]);

    this.bannerTitle = this.add
      .text(VIEW_W / 2, 148, "", {
        ...pixelTextStyle(24, hex(VGA.white), { family: "display", bold: true }),
      })
      .setOrigin(0.5)
      .setVisible(false);
    this.bannerSub = this.add
      .text(VIEW_W / 2, 174, "", pixelTextStyle(12, hex(VGA.silver)))
      .setOrigin(0.5)
      .setVisible(false);
    this.hintText = this.add
      .text(424, 44, "", pixelTextStyle(12, hex(VGA.yellow), { bold: true }))
      .setOrigin(0, 0.5)
      .setVisible(false);
    this.shiftText = this.add
      .text(0, 0, "", {
        ...pixelTextStyle(16, hex(VGA.yellow), { bold: true }),
        stroke: hex(VGA.black),
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setVisible(false);
    for (const lane of [0, 1] as const) {
      this.laneLabels[lane] = this.add
        .text(0, 0, "", pixelTextStyle(12, hex(lane === 0 ? C.accent : C.rival), { bold: true }))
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

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    this.closeDialogs();
    this.shell.setPaused(false);
    this.session.newGame();
    this.resetView();
    if (this.session.phase === "pick") this.openVehicle();
  }

  stepLevel(delta: number): void {
    const target = this.session.levelIndex + delta;
    if (this.session.goTo(target)) this.resetView();
  }

  /** Loads an arbitrary level for practice; best ETs are never saved. */
  loadLevel(index: number): void {
    this.closeDialogs();
    this.shell.setPaused(false);
    this.session.cheatGoTo(index);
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
    const tint = WEATHER_TINTS[level.weather];
    const top = tint ? tint.top : theme.skyTop;
    const bottom = tint ? tint.bottom : theme.skyBottom;
    this.skySprite?.setTexture(skyKey(this, top, bottom));

    const g = this.skyG;
    if (!g) return;
    g.clear();
    pixelLine(g, 0, 150, VIEW_W, 150, theme.horizon, 2);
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
      pixelRect(g, x, 140 - height, w, height, i % 3 === 0 ? theme.mid : theme.far);
      pixelRect(g, x, 140 - height, w, 2, theme.horizon);
    }
  }

  private drawMid(theme: Theme): void {
    const layer = this.midLayer;
    if (!layer) return;
    layer.removeAll(true);
    const g = this.add.graphics();
    layer.add(g);
    for (let x = 80; x < 3600; x += 460) {
      pixelLine(g, x, 150, x, 78, theme.mid, 4);
      pixelRect(g, x - 14, 72, 28, 7, theme.midDark);
    }
  }

  private drawWorld(theme: Theme): void {
    const layer = this.worldLayer;
    if (!layer) return;
    layer.removeAll(true);
    const g = this.add.graphics();
    layer.add(g);

    for (const lane of [0, 1] as const) {
      const top = LANE_TOP[lane];
      const base = lane === 0 ? theme.roadTop : theme.roadBottom;
      pixelRect(g, 0, top, WORLD, 102, base);
      // Stepped shoulder shading instead of an alpha-blended edge.
      ditherFill(g, 0, top, WORLD, 8, base, theme.edge, DITHER.check25, 4);
      ditherFill(g, 0, top + 94, WORLD, 8, base, VGA.black, DITHER.check25, 4);
      pixelLine(g, 0, top, WORLD, top, theme.edge, 2);
      pixelLine(g, 0, top + 102, WORLD, top + 102, theme.edge, 2);
    }

    for (const y of [242, 368]) {
      for (let x = 0; x < WORLD; x += 64) pixelRect(g, x, y, 30, 4, VGA.yellow);
    }

    for (const lane of [0, 1] as const) pixelRect(g, START - 4, LANE_TOP[lane], 4, 102, C.danger);

    const marks: ReadonlyArray<readonly [number, string]> = [
      [60 / 1320, "60 FT"],
      [330 / 1320, "330 FT"],
      [0.5, "1/8 MI"],
      [1000 / 1320, "1000 FT"],
    ];
    for (const [fraction, label] of marks) {
      const x = START + fraction * SPAN;
      for (const lane of [0, 1] as const) {
        pixelLine(g, x, LANE_TOP[lane], x, LANE_TOP[lane] + 10, VGA.yellow, 3);
      }
      this.worldText(layer, x, 146, label, VGA.yellow);
    }

    for (const lane of [0, 1] as const) {
      const top = LANE_TOP[lane];
      for (let row = 0; row * 12 < 102; row += 1) {
        for (let column = 0; column < 2; column += 1) {
          const height = Math.min(12, 102 - row * 12);
          pixelRect(
            g,
            FINISH + column * 9,
            top + row * 12,
            9,
            height,
            (row + column) % 2 === 0 ? VGA.black : C.paper,
          );
        }
      }
    }
    this.worldText(layer, FINISH + 9, 146, "FINISH", C.danger);

    // Ground apron under the lanes so the posts sit on a surface.
    pixelRect(g, 0, 378, WORLD, VIEW_H - 378, MIX.deepGray);
    ditherFill(g, 0, 378, WORLD, 10, MIX.deepGray, VGA.gray, DITHER.check25, 4);
    for (let x = 200; x < WORLD; x += 300) pixelRect(g, x, 386, 4, 12, VGA.silver);
  }

  private worldText(
    layer: Phaser.GameObjects.Container,
    x: number,
    y: number,
    text: string,
    color: number,
  ): void {
    const label = this.add
      .text(x, y, text, pixelTextStyle(12, hex(color), { bold: true }))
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
    const color = snapToPalette(vehicle.color);
    const shade = shadeOf(color);

    ditherEllipse(g, x, y + 5, 63, 6, VGA.black, { cellX: 6, cellY: 2 });

    g.save();
    g.translateCanvas(x, y);
    g.rotateCanvas(Phaser.Math.DegToRad(tilt));

    // Shaded under-edge, then the flat body: two discrete VGA steps.
    fillPolygon(
      g,
      shape.body.map(([px, py]) => [px + 1, py + 2] as const),
      shade,
    );
    fillPolygon(g, shape.body, color);
    this.outlinePolygon(g, shape.body, VGA.black);

    fillPolygon(g, shape.glass, VGA.navy);
    this.outlinePolygon(g, shape.glass, VGA.cyan);

    pixelLine(g, shape.rear + 8, -18, shape.front - 8, -13, VGA.silver, 2);

    this.drawWheel(g, shape.rear, shape.wheel, wheelDeg * 0.94);
    this.drawWheel(g, shape.front, shape.wheel, wheelDeg);

    if (mine) {
      bevelRect(g, -61, -44, 124, 46, {
        light: C.accent,
        dark: C.rival,
        thickness: 1,
      });
    }
    g.restore();
  }

  private outlinePolygon(
    g: Phaser.GameObjects.Graphics,
    points: ReadonlyArray<readonly [number, number]>,
    color: number,
  ): void {
    for (let i = 0; i < points.length; i += 1) {
      const from = points[i];
      const to = points[(i + 1) % points.length];
      if (!from || !to) continue;
      pixelLine(g, from[0], from[1], to[0], to[1], color, 1);
    }
  }

  private drawWheel(
    g: Phaser.GameObjects.Graphics,
    x: number,
    radius: number,
    angleDeg: number,
  ): void {
    pixelEllipse(g, x, 0, radius, radius, VGA.black);
    pixelEllipse(g, x, 0, radius - 2, radius - 2, MIX.deepGray);
    const angle = Phaser.Math.DegToRad(angleDeg);
    for (let spoke = 0; spoke < 4; spoke += 1) {
      const a = angle + (spoke * Math.PI) / 2;
      pixelLine(
        g,
        x - Math.cos(a) * (radius - 3),
        -Math.sin(a) * (radius - 3),
        x + Math.cos(a) * (radius - 3),
        Math.sin(a) * (radius - 3),
        VGA.silver,
        2,
      );
    }
    pixelEllipse(g, x, 0, 2, 2, VGA.silver);
  }

  private drawTree(g: Phaser.GameObjects.Graphics): void {
    const session = this.session;
    const now = session.clockMs;
    const live = session.phase === "tree" || session.phase === "run" || session.phase === "result";
    const amberPhase = session.phase === "tree";
    for (const lane of [0, 1] as const) {
      const top = LANE_TOP[lane] + 8;
      const cx = 35;
      wellRect(g, cx - 11, top, 22, 90, VGA.white, {
        light: VGA.silver,
        dark: MIX.inkMuted,
        thickness: 2,
      });

      const fs = session.run[lane].fs;
      const greenOn = live && !fs && session.greenAt[lane] > 0 && now >= session.greenAt[lane];
      const bulbs: Array<{ y: number; on: boolean; color: number }> = [];
      for (let step = 0; step < AMBERS.length; step += 1) {
        bulbs.push({
          y: top + 13 + step * 16,
          on: amberPhase && now >= session.treeT0 + (AMBERS[step] ?? 0),
          color: VGA.yellow,
        });
      }
      bulbs.push({ y: top + 63, on: greenOn, color: C.reward });
      bulbs.push({ y: top + 79, on: fs, color: C.danger });

      for (const bulb of bulbs) {
        pixelEllipse(g, cx, bulb.y, 5, 5, bulb.on ? bulb.color : VGA.silver);
        pixelEllipseOutline(g, cx, bulb.y, 5, 5, bulb.on ? bulb.color : VGA.gray, 2);
        if (bulb.on) pixelEllipse(g, cx, bulb.y, 2, 2, VGA.white);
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

    hardShadow(g, x0 - 3, y - 3, x1 - x0 + 6, height + 6, 2, VGA.black);
    wellRect(g, x0 - 4, y - 4, x1 - x0 + 8, height + 8, VGA.black, {
      light: VGA.silver,
      dark: MIX.inkMuted,
      thickness: 1,
    });

    ditherFill(
      g,
      x0 + bands.green[0] * (x1 - x0),
      y,
      (bands.green[1] - bands.green[0]) * (x1 - x0),
      height,
      VGA.green,
      MIX.deepGreen,
      DITHER.check50,
      2,
    );
    ditherFill(
      g,
      x0 + bands.band[0] * (x1 - x0),
      y,
      (bands.band[1] - bands.band[0]) * (x1 - x0),
      height,
      VGA.yellow,
      VGA.olive,
      DITHER.check50,
      2,
    );

    const marker = x0 + clamp(run.rpm, 0, 1) * (x1 - x0);
    pixelRect(g, marker - 1.5, y - 5, 3, height + 10, VGA.white);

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
      const size = Math.max(1, Math.round(particle.size * particle.life));
      pixelRect(g, particle.x, particle.y, size, size, particle.life > 0.5 ? VGA.silver : VGA.gray);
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
            ? hex(C.reward)
            : quality === "good"
              ? hex(C.accent)
              : quality === "late"
                ? hex(MIX.brownLight)
                : hex(C.danger);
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
    hardShadow(g, x0 - 5, y - 7, x1 - x0 + 10, 14, 2, VGA.black);
    wellRect(g, x0 - 8, y - 10, x1 - x0 + 16, 20, VGA.black, {
      light: VGA.silver,
      dark: MIX.inkMuted,
      thickness: 1,
    });
    for (const actor of [0, 1] as const) {
      const vehicle = this.session.vehicleFor(actor);
      const dotY = y + (actor === 0 ? -4 : 4);
      const dotX = x0 + this.session.run[actor].p * (x1 - x0);
      pixelEllipse(g, dotX, dotY, 5, 5, vehicle ? snapToPalette(vehicle.color) : VGA.silver);
      pixelEllipseOutline(g, dotX, dotY, 5, 5, VGA.white, 1);
    }
  }

  private drawBanner(): void {
    const session = this.session;
    let title = "";
    let sub = "";
    let color = hex(VGA.white);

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
        color = hex(C.danger);
      } else {
        const win = session.result.winner === 0;
        title = win ? "YOU WIN" : "RIVAL WINS";
        sub = `${formatEt(session.result.ets[0])}s vs ${formatEt(session.result.ets[1])}s \u00b7 target ${session.level.targetEt.toFixed(2)}s`;
        color = win ? hex(C.reward) : hex(C.danger);
      }
    } else if (session.phase === "over") {
      title = session.won ? "LEVEL CLEAR" : "LEVEL FAILED";
      sub = session.won ? "Next level unlocked" : "Try again";
      color = session.won ? hex(C.reward) : hex(C.danger);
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

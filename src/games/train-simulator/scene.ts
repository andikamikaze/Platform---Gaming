/*
 * Phaser view for Train Simulator: a rail operations board. All rules,
 * physics and economy live in logic.ts/session.ts; this file draws the route
 * through the shared pixel kit - the board and ground as cached dither tiles,
 * rail lines as pixel runs, the platform as a sunken well, shape-coded signals,
 * a stamped locomotive and a timetable ledger - and turns keyboard and
 * touch-pad input into gas/brake actions. HUD, pause and dialogs come from the
 * shared GameShell.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  fillPolygon,
  hex,
  patternTexture,
  pixelEllipse,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import { botParMoney, clamp, eventProfile, formatClock, formatMoney } from "./logic";
import { CAMPAIGN_LEVELS, levelLabel } from "./levels";
import { TrainSession, type TrainAction, type TrainResult } from "./session";

const VIEW_W = 960;
const VIEW_H = 540;
const TRAIN_X = VIEW_W * 0.2;
const GROUND_Y = VIEW_H - 100;
const HUD_INTERVAL_MS = 100;
const PAD_REPEAT_SEC = 0.15;

const C = cartridge("train-simulator");

/* ------------------------------- VGA roles ------------------------------- */

/** Earth, ballast and sleepers read as the cartridge's brown field. */
const EARTH = C.field;
const EARTH_DEEP = C.fieldDeep;
/** Board panels, the depot and the locomotive livery. */
const PANEL = C.surface;
const PANEL_DEEP = C.surfaceDeep;
const INK = C.ink;
const PAPER = C.paper;
/** The locomotive, route markers and the live timetable fill. */
const SELECT = C.accent;
/** Clear signals and the destination flag. */
const GO = C.reward;
/** Buffers, red signals and the passed-station mark. */
const STOP = C.danger;
/** Weather ink: glass glints, wind and rain. */
const WEATHER = C.rival;

interface WorldMetrics {
  originX: number;
  originY: number;
  scale: number;
}

interface SkyPalette {
  base: number;
  deep: number;
  glow: number;
}

const SKY_CLEAR: SkyPalette = { base: VGA.teal, deep: MIX.deepTeal, glow: VGA.yellow };
const SKY_BY_WEATHER: Record<string, SkyPalette> = {
  night: { base: VGA.navy, deep: MIX.deepNavy, glow: MIX.silverLight },
  storm: { base: MIX.inkMuted, deep: MIX.deepGray, glow: VGA.silver },
  rain: { base: VGA.gray, deep: MIX.inkMuted, glow: MIX.silverLight },
  fog: { base: VGA.silver, deep: VGA.gray, glow: VGA.white },
};

function skyFor(key: string): SkyPalette {
  return SKY_BY_WEATHER[key] ?? SKY_CLEAR;
}

interface GroundPalette {
  base: number;
  deep: number;
}

const GROUND_DAY: GroundPalette = { base: PANEL, deep: PANEL_DEEP };
const GROUND_NIGHT: GroundPalette = { base: MIX.deepOlive, deep: MIX.deepGray };

/* -------------------------------- sprites -------------------------------- */

/** 40x17 side-view locomotive; stamped at 4x into the legacy 160 px box. */
const LOCO_ROWS = [
  "........................................",
  "......................KKKKKKKKKK........",
  "............KKKK......KYYYYYYYYK........",
  "............KOOK......KYNNNNNNYK........",
  "............KOOK......KYNNNNNNYK........",
  "......KKKKKKKKKKKKKKKKKYYYYYYYYKK.......",
  "......KYYYYYYYYYYYYYYYYYYYYYYYYK........",
  "......KYYYYYYYYYYYYYYYYYYYYYYYYK........",
  "......KYWNNNNYYYWNNNNYYYWNNNNYYK........",
  "......KYNNNNNYYYNNNNNYYYNNNNNYYK........",
  "......KYOOOOOOOOOOOOOOOOOOOOOOYK........",
  "......KYYYYYYYYYYYYYYYYYYYYYYYYK........",
  ".....KKYYYYYYYYYYYYYYYYYYYYYYYYKK.......",
  "....KKYYYYYYYYYYYYYYYYYYYYYYYYYYKK......",
  "..KKKYYYYYYYYYYYYYYYYYYYYYYYYYYYYKKK....",
  "..KRRRYYYYYYYYYYYYYYYYYYYYYYYYYYRRRK....",
  "..KKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKK....",
] as const;

const LOCO_PALETTE: Record<string, number> = {
  K: INK,
  Y: SELECT,
  O: PANEL_DEEP,
  N: VGA.navy,
  W: WEATHER,
  R: STOP,
};

export interface TrainSceneHooks {
  onHelp: () => void;
}

/** Phaser view for train-simulator; all rules live in logic.ts/session.ts. */
export class TrainSimulatorScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: TrainSceneHooks;
  private readonly session: TrainSession;

  private world: Phaser.GameObjects.Container | null = null;
  private skySprite: Phaser.GameObjects.TileSprite | null = null;
  private skyG: Phaser.GameObjects.Graphics | null = null;
  private mountainG: Phaser.GameObjects.Graphics | null = null;
  private groundSprite: Phaser.GameObjects.TileSprite | null = null;
  private trackG: Phaser.GameObjects.Graphics | null = null;
  private trainG: Phaser.GameObjects.Graphics | null = null;
  private overlayG: Phaser.GameObjects.Graphics | null = null;
  private barG: Phaser.GameObjects.Graphics | null = null;
  private stationLabel: Phaser.GameObjects.Text | null = null;
  private platformLabel: Phaser.GameObjects.Text | null = null;
  private signalLabel: Phaser.GameObjects.Text | null = null;
  private routeLabel: Phaser.GameObjects.Text | null = null;

  private metrics: WorldMetrics = { originX: 0, originY: 0, scale: 1 };
  private padVisible = false;
  private hudAccumulator = 0;
  private readonly padCooldown: Record<TrainAction, number> = { gas: 0, brake: 0 };
  private skyKey = "";
  private groundKey = "";

  constructor(shell: GameShell, hooks: TrainSceneHooks) {
    super("train-simulator");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new TrainSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.showResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(EARTH_DEEP);
    this.world = this.add.container(0, 0);

    const initial = eventProfile(this.session.state.level.modifiers.eventBias);
    const sky = skyFor(initial.key);
    this.skySprite = this.add
      .tileSprite(
        0,
        0,
        VIEW_W,
        VIEW_H,
        patternTexture(this, `train-sky-${initial.key}`, sky.base, sky.deep, DITHER.check50, 4),
      )
      .setOrigin(0, 0);
    this.skyG = this.add.graphics();
    this.mountainG = this.add.graphics();
    const ground = initial.key === "night" ? GROUND_NIGHT : GROUND_DAY;
    this.groundSprite = this.add
      .tileSprite(
        0,
        GROUND_Y,
        VIEW_W,
        VIEW_H - GROUND_Y,
        patternTexture(
          this,
          `train-ground-${initial.key === "night" ? "night" : "day"}`,
          ground.base,
          ground.deep,
          DITHER.check50,
          4,
        ),
      )
      .setOrigin(0, 0);
    this.trackG = this.add.graphics();
    this.trainG = this.add.graphics();
    this.overlayG = this.add.graphics();
    this.barG = this.add.graphics();

    this.stationLabel = this.add
      .text(0, 0, "STASIUN", pixelTextStyle(14, hex(INK), { bold: true }))
      .setOrigin(0.5)
      .setVisible(false);
    this.platformLabel = this.add
      .text(0, 0, "", {
        ...pixelTextStyle(12, hex(INK), { bold: true }),
        backgroundColor: hex(PAPER),
        padding: { left: 4, right: 4, top: 2, bottom: 2 },
      })
      .setOrigin(0.5)
      .setVisible(false);
    this.signalLabel = this.add
      .text(0, 0, "", {
        ...pixelTextStyle(12, hex(PAPER), { bold: true }),
        backgroundColor: hex(INK),
        padding: { left: 3, right: 3, top: 1, bottom: 1 },
      })
      .setOrigin(0.5)
      .setVisible(false);
    this.routeLabel = this.add.text(0, 0, "", pixelTextStyle(12, hex(INK), { bold: true })).setOrigin(0, 1);

    this.world.add([
      this.skySprite,
      this.skyG,
      this.mountainG,
      this.groundSprite,
      this.trackG,
      this.trainG,
      this.overlayG,
      this.barG,
      this.stationLabel,
      this.platformLabel,
      this.signalLabel,
      this.routeLabel,
    ]);

    this.drawTrain();

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);

    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.updateHud();
    this.render();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.keyboard?.off("keydown", this.handleKeyDown, this);
    });
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(0.1, delta / 1000);
    this.pollPad(dt);
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    if (!frozen) this.session.advance(dt);
    this.render();
    this.hudAccumulator += delta;
    if (this.hudAccumulator >= HUD_INTERVAL_MS) {
      this.hudAccumulator = 0;
      this.updateHud();
    }
  }

  /* -------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    this.padCooldown.gas = 0;
    this.padCooldown.brake = 0;
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.session.restart();
    this.updateHud();
  }

  /** Pause menu: wipe progress and start the campaign over at level 1. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.session.newGame();
    this.updateHud();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.session.next();
    this.updateHud();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.shell.hideDialog("result");
    this.session.cheatGoTo(index);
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

  addTimeCheat(): void {
    this.session.addTimeCheat();
    this.updateHud();
  }

  addMoneyCheat(): void {
    this.session.addMoneyCheat();
    this.updateHud();
  }

  /* ---------------------------------- input ---------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKeyDown, this);
  }

  private handleKeyDown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    switch (event.code) {
      case "ArrowUp":
      case "KeyW":
        event.preventDefault();
        if (this.canDrive()) this.session.applyAction("gas");
        break;
      case "ArrowDown":
      case "KeyS":
        event.preventDefault();
        if (this.canDrive()) this.session.applyAction("brake");
        break;
      case "KeyR":
        event.preventDefault();
        if (!this.shell.isPaused() && !this.shell.isDialogOpen("help") && !this.shell.isDialogOpen("cheats")) {
          this.restartLevel();
        }
        break;
      case "KeyH":
        event.preventDefault();
        this.toggleHelp();
        break;
      case "KeyB":
        event.preventDefault();
        this.togglePad();
        break;
      default:
        break;
    }
  }

  private toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    if (this.shell.isDialogOpen("result")) return;
    this.hooks.onHelp();
  }

  private canDrive(): boolean {
    return !this.shell.isPaused() && !this.shell.isDialogOpen();
  }

  private togglePad(): void {
    this.padVisible = !this.padVisible;
    this.shell.setPadsVisible(this.padVisible);
    this.layout();
  }

  /** Pad buttons are held: repeat the legacy one-shot action while pressed. */
  private pollPad(dt: number): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.pollPadAction("gas", dt);
    this.pollPadAction("brake", dt);
  }

  private pollPadAction(action: TrainAction, dt: number): void {
    if (this.shell.consumePress(0, action)) {
      this.session.applyAction(action);
      this.padCooldown[action] = PAD_REPEAT_SEC;
      return;
    }
    if (!this.shell.isControlDown(0, action)) {
      this.padCooldown[action] = 0;
      return;
    }
    this.padCooldown[action] -= dt;
    if (this.padCooldown[action] <= 0) {
      this.padCooldown[action] += PAD_REPEAT_SEC;
      this.session.applyAction(action);
    }
  }

  /* --------------------------------- layout ---------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const marginX = 12;
    const topReserve = 10;
    const padReserve = this.padVisible ? Math.min(120, height * 0.2) : 0;
    const availableW = Math.max(120, width - marginX * 2);
    const availableH = Math.max(160, height - topReserve - padReserve);
    const scale = clamp(Math.min(availableW / VIEW_W, availableH / VIEW_H), 0.15, 2.4);
    this.metrics = {
      originX: (width - VIEW_W * scale) / 2,
      originY: topReserve + Math.max(0, (availableH - VIEW_H * scale) / 2),
      scale,
    };
    this.world?.setPosition(this.metrics.originX, this.metrics.originY);
    this.world?.setScale(scale);
  }

  /* -------------------------------- rendering -------------------------------- */

  private render(): void {
    this.drawSky();
    this.drawTrack();
    this.drawOverlay();
    this.drawProgress();
  }

  private basePixelsPerMeter(): number {
    return clamp((0.5 * 2600) / Math.max(1200, this.session.level.distance), 0.25, 0.65);
  }

  /* ----------------------------------- sky ----------------------------------- */

  private drawSky(): void {
    const weather = eventProfile(this.session.state.level.modifiers.eventBias);
    if (weather.key === this.skyKey) return;
    this.skyKey = weather.key;
    const sky = skyFor(weather.key);
    this.skySprite?.setTexture(
      patternTexture(this, `train-sky-${weather.key}`, sky.base, sky.deep, DITHER.check50, 4),
    );
    this.drawSkyDecor(weather.key, sky);
  }

  private drawSkyDecor(key: string, sky: SkyPalette): void {
    const g = this.skyG;
    if (!g) return;
    g.clear();

    if (key === "night") {
      for (let i = 0; i < 42; i += 1) {
        const x = (i * 97) % VIEW_W;
        const y = ((i * 53) % 200) + 18;
        pixelRect(g, x, y, 2, 2, i % 3 === 0 ? VGA.white : MIX.silverLight);
      }
      pixelEllipse(g, 150, 84, 24, 24, sky.glow);
      pixelEllipse(g, 162, 76, 22, 22, sky.base);
      return;
    }

    if (key === "clear") {
      pixelEllipse(g, 132, 92, 22, 22, sky.glow);
      for (let i = 0; i < 8; i += 1) {
        const angle = (i / 8) * Math.PI * 2;
        pixelRect(
          g,
          Math.round(132 + Math.cos(angle) * 32) - 2,
          Math.round(92 + Math.sin(angle) * 32) - 2,
          4,
          4,
          sky.glow,
        );
      }
    }

    const dark = key === "storm" || key === "rain";
    const cloud = (cx: number, cy: number, width: number): void => {
      const body = dark ? MIX.deepGray : VGA.white;
      const shade = dark ? VGA.gray : MIX.silverLight;
      pixelRect(g, cx + 6, cy, width - 12, 6, body);
      pixelRect(g, cx, cy + 6, width, 6, body);
      pixelRect(g, cx + 4, cy + 12, width - 8, 4, shade);
    };
    cloud(260, 64, 110);
    cloud(540, 38, 86);
    cloud(700, 120, 130);

    if (key === "fog") {
      for (let i = 0; i < 5; i += 1) {
        pixelRect(g, 40 + i * 170, 74 + (i % 2) * 42, 120, 4, VGA.white);
      }
    }
    if (key === "breeze" || key === "tailwind") {
      for (let i = 0; i < 4; i += 1) {
        pixelRect(g, 320 + i * 60, 92 + i * 14, 40 - i * 6, 2, WEATHER);
      }
    }
  }

  /* ---------------------------------- track ---------------------------------- */

  private drawTrack(): void {
    const g = this.trackG;
    if (!g) return;
    const state = this.session.state;
    const weather = eventProfile(state.level.modifiers.eventBias);
    const night = weather.key === "night";
    const basePpm = this.basePixelsPerMeter();

    this.drawMountains(night, state.distance);

    const groundKey = night ? "night" : "day";
    if (groundKey !== this.groundKey) {
      this.groundKey = groundKey;
      const ground = night ? GROUND_NIGHT : GROUND_DAY;
      this.groundSprite?.setTexture(
        patternTexture(this, `train-ground-${groundKey}`, ground.base, ground.deep, DITHER.check50, 4),
      );
    }

    g.clear();

    /* Rail bed: ballast, moving sleepers and two lit rails. */
    const bedY = VIEW_H - 80;
    pixelRect(g, 0, bedY, VIEW_W, 40, EARTH);
    pixelRect(g, 0, bedY, VIEW_W, 2, MIX.brownLight);
    const offset = -((state.distance * basePpm) % 40);
    for (let i = 0; i < VIEW_W / 40 + 2; i += 1) {
      const x = Math.round(i * 40 + offset);
      pixelRect(g, x, bedY + 6, 12, 28, EARTH_DEEP);
      pixelRect(g, x, bedY + 6, 12, 3, MIX.brownLight);
    }
    for (const railY of [VIEW_H - 76, VIEW_H - 44]) {
      pixelRect(g, 0, railY, VIEW_W, 4, VGA.silver);
      pixelRect(g, 0, railY, VIEW_W, 1, VGA.white);
      pixelRect(g, 0, railY + 3, VIEW_W, 1, MIX.inkMuted);
    }

    /* Station, platform well and signal; the approach zooms so narrow platforms read. */
    const distToStation = state.targetDistance - state.distance;
    const zoom = clamp(1 - Math.max(0, distToStation) / 900, 0, 1);
    const ppm = basePpm + (Math.max(basePpm, 0.5) - basePpm) * zoom;
    const stationX = TRAIN_X + distToStation * ppm;
    const halfW = Math.max(10, state.level.platformHalfWidth || 50);
    const halfPx = Math.max(8, halfW * ppm);
    if (stationX > -320 && stationX < VIEW_W + 320) {
      this.drawStation(g, stationX, halfPx, distToStation >= 0);
      const bx = stationX + halfPx + 12;
      const by = VIEW_H - 230;
      this.stationLabel?.setVisible(true).setPosition(bx + 90, by + 44);
      this.platformLabel
        ?.setVisible(true)
        .setPosition(stationX, VIEW_H - 104)
        .setText(`PERON \u00b1${Math.round(halfW)} m`);
      this.signalLabel
        ?.setVisible(true)
        .setPosition(stationX, VIEW_H - 150)
        .setText(distToStation >= 0 ? "MASUK" : "LEWAT");
    } else {
      this.stationLabel?.setVisible(false);
      this.platformLabel?.setVisible(false);
      this.signalLabel?.setVisible(false);
    }
  }

  private drawMountains(night: boolean, distance: number): void {
    const g = this.mountainG;
    if (!g) return;
    g.clear();
    const rock = night ? MIX.inkMuted : VGA.gray;
    const cap = night ? MIX.silverLight : VGA.white;
    for (let i = 0; i < 6; i += 1) {
      const raw = (i * 250 - distance * 0.1) % (VIEW_W + 250);
      const drawX = raw < -125 ? raw + VIEW_W + 250 : raw;
      fillPolygon(
        g,
        [
          [drawX, VIEW_H],
          [drawX + 125, VIEW_H - 180],
          [drawX + 250, VIEW_H],
        ],
        rock,
      );
      fillPolygon(
        g,
        [
          [drawX + 84, VIEW_H - 120],
          [drawX + 125, VIEW_H - 180],
          [drawX + 166, VIEW_H - 120],
        ],
        cap,
      );
    }
  }

  private drawStation(
    g: Phaser.GameObjects.Graphics,
    stationX: number,
    halfPx: number,
    approaching: boolean,
  ): void {
    /* Platform: a sunken concrete well with a hazard edge. */
    wellRect(g, stationX - halfPx, GROUND_Y, halfPx * 2, 20, VGA.silver, {
      light: VGA.white,
      dark: MIX.inkMuted,
      thickness: 2,
    });
    for (let x = stationX - halfPx + 6; x < stationX + halfPx - 6; x += 14) {
      pixelRect(g, x, GROUND_Y + 4, 8, 4, SELECT);
    }

    /* Depot: raised paper block, shaded roof and a lit window row. */
    const bx = stationX + halfPx + 12;
    const by = VIEW_H - 230;
    const bw = 180;
    const bh = 130;
    bevelRect(g, bx, by, bw, bh, {
      fill: PAPER,
      light: VGA.white,
      dark: MIX.inkMuted,
      thickness: 2,
    });
    fillPolygon(
      g,
      [
        [bx - 20, by],
        [bx + bw / 2, by - 50],
        [bx + bw + 20, by],
      ],
      STOP,
    );
    fillPolygon(
      g,
      [
        [bx - 20, by],
        [bx + bw / 2, by - 50],
        [bx + bw / 2, by],
      ],
      MIX.deepMaroon,
    );
    for (let i = 0; i < 3; i += 1) {
      const wx = bx + 16 + i * 44;
      wellRect(g, wx, by + 54, 26, 26, VGA.navy, {
        light: VGA.white,
        dark: MIX.inkMuted,
        thickness: 2,
      });
      pixelRect(g, wx + 4, by + 58, 8, 8, WEATHER);
    }
    wellRect(g, bx + bw / 2 - 18, by + bh - 46, 36, 44, PANEL_DEEP, {
      light: VGA.gray,
      dark: INK,
      thickness: 2,
    });
    pixelRect(g, bx + bw / 2 + 8, by + bh - 26, 4, 4, SELECT);
    wellRect(g, bx + 50, by + 20, 80, 40, PAPER, {
      light: VGA.white,
      dark: MIX.inkMuted,
      thickness: 2,
    });

    /* Signal mast: circle = clear to enter, X = station passed. */
    pixelRect(g, stationX - 2, VIEW_H - 118, 4, 38, VGA.silver);
    pixelRect(g, stationX - 6, VIEW_H - 84, 12, 4, MIX.inkMuted);
    bevelRect(g, stationX - 11, VIEW_H - 138, 22, 22, {
      fill: MIX.deepGray,
      light: VGA.gray,
      dark: INK,
      thickness: 2,
    });
    if (approaching) {
      pixelEllipse(g, stationX, VIEW_H - 127, 6, 6, GO);
      pixelRect(g, stationX - 2, VIEW_H - 130, 2, 2, VGA.white);
    } else {
      pixelLine(g, stationX - 5, VIEW_H - 132, stationX + 5, VIEW_H - 122, STOP, 2);
      pixelLine(g, stationX + 5, VIEW_H - 132, stationX - 5, VIEW_H - 122, STOP, 2);
    }
  }

  /* ---------------------------------- train ---------------------------------- */

  private drawTrain(): void {
    const g = this.trainG;
    if (!g) return;
    const trainY = VIEW_H - 160;
    stampSprite(g, LOCO_ROWS, LOCO_PALETTE, TRAIN_X + 80, trainY + 34, 4);

    const wheels: ReadonlyArray<readonly [number, number, number]> = [
      [TRAIN_X + 30, trainY + 80, 20],
      [TRAIN_X + 90, trainY + 80, 20],
      [TRAIN_X + 140, trainY + 80, 15],
    ];
    for (const [wx, wy, r] of wheels) {
      pixelEllipse(g, wx, wy, r, r, INK);
      pixelEllipse(g, wx, wy, r - 3, r - 3, MIX.inkMuted);
      pixelEllipse(g, wx, wy, Math.max(4, Math.round(r * 0.4)), Math.max(4, Math.round(r * 0.4)), VGA.silver);
    }
    pixelLine(g, TRAIN_X + 30, trainY + 80, TRAIN_X + 140, trainY + 80, VGA.silver, 3);
    for (const [wx, wy] of wheels) {
      pixelRect(g, wx - 2, wy - 2, 4, 4, INK);
    }

    /* Headlamp and buffer beam at the front of the cab. */
    pixelRect(g, TRAIN_X + 122, trainY + 12, 8, 8, INK);
    pixelRect(g, TRAIN_X + 124, trainY + 14, 4, 4, VGA.white);
    pixelRect(g, TRAIN_X + 130, trainY + 58, 8, 6, STOP);
  }

  /* --------------------------------- overlay --------------------------------- */

  private drawOverlay(): void {
    const g = this.overlayG;
    if (!g) return;
    const state = this.session.state;
    const weather = eventProfile(state.level.modifiers.eventBias);
    g.clear();
    if (weather.key === "rain" || weather.key === "storm") {
      const shift = (state.time * 420) % 60;
      for (let i = 0; i < 60; i += 1) {
        const x = (i * 83 + shift * 3) % VIEW_W;
        const y = (i * 47 + shift * 5) % VIEW_H;
        pixelLine(g, x, y, x - 6, y + 18, MIX.silverLight, 2);
      }
    } else if (weather.key === "fog") {
      for (let band = 0; band < 6; band += 1) {
        const y = 60 + band * 74;
        for (let x = (band % 2) * 12; x < VIEW_W; x += 24) {
          pixelRect(g, x, y, 12, 6, MIX.silverLight);
        }
      }
    }
  }

  /* -------------------------------- timetable -------------------------------- */

  private drawProgress(): void {
    const g = this.barG;
    if (!g) return;
    const state = this.session.state;
    const weather = eventProfile(state.level.modifiers.eventBias);
    const panelX = 16;
    const panelY = 12;
    const barX = panelX + 8;
    const barY = panelY + 38;
    const barW = Math.min(420, VIEW_W * 0.45);
    const barH = 8;
    const frac = clamp(state.distance / Math.max(1, state.targetDistance), 0, 1);
    g.clear();

    /* Timetable slip: raised paper panel with a sunken ledger track. */
    bevelRect(g, panelX, panelY, barW + 16, 46, {
      fill: PAPER,
      light: VGA.white,
      dark: MIX.inkMuted,
      thickness: 2,
    });
    wellRect(g, barX, barY - 2, barW, barH + 4, VGA.black, {
      light: MIX.inkMuted,
      dark: VGA.white,
      thickness: 2,
    });
    const segs = Math.floor((barW - 4) / 10);
    const filled = Math.round(frac * segs);
    for (let i = 0; i < segs; i += 1) {
      pixelRect(g, barX + 2 + i * 10, barY, 8, barH, i < filled ? SELECT : MIX.deepGray);
    }

    /* Destination flag at the end of the line and the live position pin. */
    pixelRect(g, barX + barW - 3, barY - 8, 2, barH + 20, MIX.inkMuted);
    fillPolygon(
      g,
      [
        [barX + barW - 1, barY - 8],
        [barX + barW + 7, barY - 4],
        [barX + barW - 1, barY],
      ],
      GO,
    );
    const markerX = Math.round(barX + (barW - 4) * frac);
    pixelRect(g, markerX - 1, barY - 6, 3, 4, INK);
    fillPolygon(
      g,
      [
        [markerX - 4, barY - 6],
        [markerX + 4, barY - 6],
        [markerX, barY - 12],
      ],
      INK,
    );

    this.routeLabel
      ?.setPosition(barX, panelY + 24)
      .setText(`RUTE ${Math.round(frac * 100)}%  \u00b7  ${weather.label}`);
  }

  /* ----------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const session = this.session;
    const state = session.state;
    this.shell.setChip("level", levelLabel(session.levelIndex));
    this.shell.setChip(
      "money",
      formatMoney(session.phase === "playing" ? session.projectedBalance : state.money),
    );
    this.shell.setChip("target", formatMoney(state.level.targetMoney));
    this.shell.setChip(
      "time",
      state.timeLimit > 0 ? formatClock(Math.max(0, state.timeLimit - state.time)) : formatClock(state.time),
    );
    this.shell.setChip("speed", `${Math.round(state.speed)} km/h`);
    this.shell.setChip("distance", `${Math.max(0, Math.round(state.targetDistance - state.distance))} m`);
    this.shell.setChip("weather", eventProfile(state.level.modifiers.eventBias).label);
  }

  /* --------------------------------- results --------------------------------- */

  private showResult(result: TrainResult): void {
    this.updateHud();
    const tag = result.endless ? `Endless ${result.level}` : `Level ${result.level}`;
    const rows: HTMLElement[] = [
      h("p", { text: result.reason }),
      h("p", { text: `Target ${formatMoney(result.targetMoney)} \u00b7 Result ${formatMoney(result.money)}` }),
      h("p", {
        text:
          `Platform gap ${result.errorM >= 0 ? "+" : ""}${Math.round(result.errorM)} m ` +
          `(tolerance \u00b1${result.tolerance} m)`,
      }),
      h("p", {
        text:
          `Time ${formatClock(result.timeSec)}` +
          `${result.timeLimitSec ? ` / ${formatClock(result.timeLimitSec)}` : ""} \u00b7 Score ${result.score}`,
      }),
    ];
    if (result.earnings) {
      const e = result.earnings;
      rows.push(
        h("p", {
          text:
            `Fare ${formatMoney(e.fare)} + accuracy ${formatMoney(e.accBonus)} + ` +
            `punctual ${formatMoney(e.punctual)} - cost ${formatMoney(e.cost)}`,
        }),
      );
    }
    const par = botParMoney(this.session.level);
    if (par !== null) rows.push(h("p", { text: `Bot par ${formatMoney(par)}` }));
    rows.push(h("p", { text: this.session.level.note }));
    rows.push(h("p", { text: this.resultNote(result) }));

    const actions: DialogAction[] = [{ label: "Replay", onClick: () => this.restartLevel() }];
    if (result.won) {
      actions.push({
        label: result.endless
          ? "Next endless"
          : result.level >= CAMPAIGN_LEVELS
            ? "Start endless"
            : "Next level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    } else {
      actions.push({ label: "Try again", variant: "primary", onClick: () => this.restartLevel() });
    }

    this.shell.showDialog("result", {
      title: result.won ? `${tag} cleared!` : `${tag} failed`,
      body: h("div", {}, ...rows),
      actions,
    });
  }

  private resultNote(result: TrainResult): string {
    if (result.cheated) return "Cheat active - progress was not saved.";
    if (!result.won) return "Replay this level to unlock the next one.";
    if (result.campaignComplete) return "Level 100 cleared! Endless 101+ unlocked.";
    if (result.endless) return "Endless run cleared. Progress saved.";
    return "Progress saved. Next level unlocked.";
  }
}

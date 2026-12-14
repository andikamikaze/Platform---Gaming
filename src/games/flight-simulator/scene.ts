/*
 * Phaser view for Flight Simulator. Rules and the flight model live in
 * logic.ts/session.ts; this file draws the VGA sky bands, parallax hills,
 * tiled ground and runway, the pixel plane and the cockpit instrument strip,
 * and turns keyboard and touch-pad input into the two-axis flight input. All
 * dialog chrome comes from the shared GameShell.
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
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  ARENA_H,
  ARENA_W,
  GROUND_Y,
  PLANE_X,
  type Obstacle,
  clampNum,
  fmtDist,
  windAt,
} from "./logic";
import { CAMPAIGN_LEVELS, levelLabel } from "./levels";
import { FlightSimulatorSession, type FlightResult } from "./session";

const HUD_INTERVAL_MS = 120;

const C = cartridge("flight-simulator");

/* VGA scene palette: teal sky, olive hills, green field, silver cockpit. */
const COL = {
  frame: VGA.silver,
  frameLight: VGA.white,
  frameDark: MIX.inkMuted,
  skyTop: C.fieldDeep,
  skyMid: C.field,
  skyLow: VGA.teal,
  horizon: C.accent,
  sun: C.reward,
  sunRim: MIX.brown,
  cloud: VGA.white,
  cloudShade: VGA.silver,
  cloudMist: MIX.silverLight,
  hillFar: MIX.deepOlive,
  hillFarEdge: VGA.olive,
  hillNear: VGA.green,
  hillNearEdge: VGA.lime,
  grass: VGA.green,
  grassDeep: MIX.deepGreen,
  runway: VGA.gray,
  runwayLight: MIX.silverLight,
  runwayDark: MIX.inkMuted,
  runwayLine: VGA.white,
  light: VGA.yellow,
  panel: VGA.silver,
  panelLight: VGA.white,
  panelDark: MIX.inkMuted,
  well: VGA.white,
  inkMuted: MIX.inkMuted,
  navy: VGA.navy,
  reward: C.reward,
} as const;

/*
 * Pixel plane, side view facing right. Authored on an integer grid: K outline,
 * W fuselage, S wing/silver bevel, G shading, C canopy, L canopy highlight,
 * R tail stripe, Y nose light. The propeller is drawn separately so it can
 * spin in stepped frames.
 */
const PLANE_ROWS = [
  ".......KK..............K............",
  "......KWWK..........KKKCKKK.........",
  "......KWWK.........KCCLLCCCK........",
  ".....KWWRWK.......KCCCCCCCCCKK......",
  ".....KWWRWKKKKKKKKWKGGGGGGGKKWKKK...",
  "....KWWWWWWWWWWWWWWWWWWGWWWWWWWWWK..",
  "....KWWWWWWWWWWWWWWWWWWWWWWWWWWWWWK.",
  "..KKWWWWWWWWWWWWWWWWWWWWWWWWWWWWYYWK",
  ".KGGGGGWWWWWWWWWWWWWWWWWWWWWWWWWWWK.",
  "..KGGGGGGKSSSSSSSSSSSSSSSSSSSSSSSK..",
  "...KKGGKK.KSSSSSKSSSSSSSSSKKKSKKK...",
  ".....KK..KSSSSSSKSSSSSSSSSK..K......",
  "........KSSSSSSSKSSSSSSSSK..........",
  ".........KKKKKSSKSSSSSSSSK..........",
  "..............KKKKKGGGGGK...........",
  ".............KKKKKKKKKKK............",
  "..............KKKKK.................",
  "...............KKK..................",
] as const;

const PLANE_PALETTE: Record<string, number> = {
  K: VGA.black,
  W: VGA.white,
  S: VGA.silver,
  G: MIX.inkMuted,
  C: VGA.cyan,
  L: VGA.white,
  R: VGA.red,
  Y: VGA.yellow,
};

const PLANE_WIDTH = Math.max(...PLANE_ROWS.map((row) => row.length));

/* Flapping bird, two integer frames. */
const BIRD_UP = [
  ".......K........",
  "......KGK...K...",
  "......KGK..KWK..",
  ".KK..KGGWKKWEWK.",
  "KGGKKWWWWWWWWYYK",
  ".KGGWWWWWWWWWWK.",
  ".KGKKWWWWWWWWK..",
  "..K..KKKWKKKK...",
  "........K.......",
  "................",
] as const;

const BIRD_DOWN = [
  "................",
  "............K...",
  "........K..KWK..",
  ".KK..KKKWKKWEWK.",
  "KGGKKWWWWWWWWYYK",
  ".KGGWWWWWWWWWWK.",
  ".KGKKWWWWWWWWK..",
  "..K..KKGWKKKK...",
  ".......KGK......",
  "........K.......",
] as const;

const BIRD_PALETTE: Record<string, number> = {
  K: VGA.black,
  W: VGA.gray,
  G: MIX.inkMuted,
  Y: VGA.yellow,
  E: VGA.white,
};

interface Projection {
  s: number;
  ox: number;
  oy: number;
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface GaugeTexts {
  label: Phaser.GameObjects.Text;
  value: Phaser.GameObjects.Text;
}

/** Phaser view for flight-simulator; all rules live in logic.ts/session.ts. */
export class FlightSimulatorScene extends Phaser.Scene {
  readonly session: FlightSimulatorSession;

  private readonly shell: GameShell;
  private skyG: Phaser.GameObjects.Graphics | null = null;
  private worldG: Phaser.GameObjects.Graphics | null = null;
  private bannerTitle: Phaser.GameObjects.Text | null = null;
  private bannerSub: Phaser.GameObjects.Text | null = null;
  private bannerNote: Phaser.GameObjects.Text | null = null;
  private missionLabel: Phaser.GameObjects.Text | null = null;
  private windLabel: Phaser.GameObjects.Text | null = null;
  private progressText: Phaser.GameObjects.Text | null = null;
  private windText: Phaser.GameObjects.Text | null = null;
  private readonly gauges: GaugeTexts[] = [];

  private projection: Projection = { s: 1, ox: 0, oy: 0 };
  private bannerT = 0;
  private padVisible = false;
  private hudAccumulator = 0;
  private clockMs = 0;
  private readonly keys = new Set<string>();

  constructor(shell: GameShell) {
    super("flight-simulator");
    this.shell = shell;
    this.session = new FlightSimulatorSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.showResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(MIX.night);
    this.skyG = this.add.graphics();
    this.worldG = this.add.graphics();

    this.bannerTitle = this.add
      .text(0, 0, "", pixelTextStyle(14, hex(VGA.white), { bold: true }))
      .setOrigin(0, 0)
      .setDepth(5)
      .setAlpha(0);
    this.bannerSub = this.add
      .text(0, 0, "", pixelTextStyle(24, hex(VGA.black), { family: "display" }))
      .setOrigin(0.5)
      .setDepth(5)
      .setAlpha(0);
    this.bannerNote = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(MIX.inkMuted)))
      .setOrigin(0.5)
      .setDepth(5)
      .setAlpha(0);
    this.missionLabel = this.add
      .text(0, 0, "MISSION", pixelTextStyle(12, hex(VGA.black), { bold: true }))
      .setDepth(5);
    this.windLabel = this.add
      .text(0, 0, "WIND", pixelTextStyle(12, hex(VGA.black), { bold: true }))
      .setDepth(5);
    this.progressText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(VGA.navy), { bold: true }))
      .setOrigin(1, 0)
      .setDepth(5);
    this.windText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(VGA.black), { bold: true }))
      .setOrigin(1, 0)
      .setDepth(5);

    for (const label of ["ALT", "SPD", "HDG"]) {
      this.gauges.push({
        label: this.add.text(0, 0, label, pixelTextStyle(12, hex(VGA.black), { bold: true })).setDepth(5),
        value: this.add
          .text(0, 0, "000", pixelTextStyle(24, hex(VGA.navy), { family: "display" }))
          .setOrigin(0.5)
          .setDepth(5),
      });
    }

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);
    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.bannerT = 1.8;
    this.updateHud();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.keyboard?.off("keydown", this.onKeyDown, this);
      this.input.keyboard?.off("keyup", this.onKeyUp, this);
    });
  }

  update(_time: number, delta: number): void {
    this.clockMs += delta;
    const dt = Math.min(delta / (1000 / 60), 3);
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    if (!frozen) {
      if (this.bannerT > 0) this.bannerT = Math.max(0, this.bannerT - dt / 60);
      if (!this.session.state.gameOver) {
        this.session.advance(dt, { up: this.isUp(), down: this.isDown() });
      }
    }
    this.render();
    this.hudAccumulator += delta;
    if (this.hudAccumulator >= HUD_INTERVAL_MS) {
      this.hudAccumulator = 0;
      this.updateHud();
    }
  }

  /* ------------------------------ public API ------------------------------ */

  setPaused(paused: boolean): void {
    this.keys.clear();
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.session.restart();
    this.bannerT = 1.8;
    this.updateHud();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.session.next();
    this.bannerT = 1.8;
    this.updateHud();
  }

  loadLevel(index: number): void {
    this.shell.hideDialog("levels");
    this.shell.hideDialog("result");
    if (!this.session.load(index)) return;
    this.bannerT = 1.8;
    this.updateHud();
  }

  toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    this.shell.showDialog("help", {
      title: "How to play - Flight Simulator",
      wide: true,
      body: this.helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  toggleLevels(): void {
    if (this.shell.isDialogOpen("levels")) {
      this.shell.hideDialog("levels");
      return;
    }
    const input = h("input", {
      type: "number",
      min: 1,
      max: 9999,
      value: String(this.session.levelIndex),
      "aria-label": "Level number",
    });
    const load = (index: number): void => {
      if (!Number.isFinite(index) || index < 1) return;
      this.loadLevel(Math.floor(index));
    };
    this.shell.showDialog("levels", {
      title: "Mission list",
      body: h(
        "div",
        {},
        h("p", {
          text: `${CAMPAIGN_LEVELS} handcrafted levels, then a deterministic endless generator from 101+. Unlocked: ${this.session.unlocked}. Clears: ${this.session.clears}. Best score: ${this.session.storedBest}.`,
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
    });
  }

  /* -------------------------------- input -------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.onKeyDown, this);
    this.input.keyboard?.on("keyup", this.onKeyUp, this);
  }

  private onKeyDown(event: KeyboardEvent): void {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    this.keys.add(event.code);
    if (event.repeat) return;
    switch (event.code) {
      case "KeyH":
        event.preventDefault();
        this.toggleHelp();
        break;
      case "KeyR":
        event.preventDefault();
        if (!this.shell.isDialogOpen()) this.restartLevel();
        break;
      case "KeyL":
        event.preventDefault();
        this.toggleLevels();
        break;
      case "Space":
        if (this.session.state.gameOver && this.shell.isDialogOpen("result")) {
          event.preventDefault();
          if (this.session.state.cleared) this.nextLevel();
          else this.restartLevel();
        }
        break;
      case "ArrowUp":
      case "ArrowDown":
        event.preventDefault();
        break;
      default:
        break;
    }
  }

  private onKeyUp(event: KeyboardEvent): void {
    this.keys.delete(event.code);
  }

  private isUp(): boolean {
    return this.keys.has("ArrowUp") || this.keys.has("KeyW") || this.shell.isControlDown(0, "up");
  }

  private isDown(): boolean {
    return this.keys.has("ArrowDown") || this.keys.has("KeyS") || this.shell.isControlDown(0, "down");
  }

  /* -------------------------------- layout -------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const margin = 8;
    const padReserve = this.padVisible ? Math.min(170, height * 0.28) : 0;
    const availableW = Math.max(120, width - margin * 2);
    const availableH = Math.max(160, height - margin * 2 - padReserve);
    const s = clampNum(Math.min(availableW / ARENA_W, availableH / ARENA_H), 0.1, 4);
    this.projection = {
      s,
      ox: width / 2 - (ARENA_W * s) / 2,
      oy: margin + (availableH - ARENA_H * s) / 2,
    };
  }

  private px(x: number): number {
    return this.projection.ox + x * this.projection.s;
  }

  private py(y: number): number {
    return this.projection.oy + y * this.projection.s;
  }

  /* ------------------------------- rendering ------------------------------- */

  private render(): void {
    this.drawSky();
    this.drawWorld();
    this.drawTexts();
  }

  private drawSky(): void {
    const g = this.skyG;
    if (!g) return;
    g.clear();
    const s = this.projection.s;
    const { width, height } = this.scale;

    pixelRect(g, 0, 0, width, height, MIX.night);

    const left = Math.round(this.px(0));
    const top = Math.round(this.py(0));
    const fieldW = Math.round(ARENA_W * s);
    const fieldH = Math.round(ARENA_H * s);

    /* Raised silver frame around the sunken playfield. */
    bevelRect(g, left - 4, top - 4, fieldW + 8, fieldH + 8, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 4,
    });

    /* Flat VGA sky bands, never a gradient. */
    const bands: ReadonlyArray<readonly [number, number, number]> = [
      [0, 130, COL.skyTop],
      [130, 270, COL.skyMid],
      [270, 390, COL.skyLow],
      [390, GROUND_Y, COL.horizon],
    ];
    for (const [y0, y1, color] of bands) {
      const bandTop = Math.round(this.py(y0));
      const bandBottom = Math.round(this.py(y1));
      pixelRect(g, left, bandTop, fieldW, bandBottom - bandTop, color);
    }

    /* Dithered seams between bands: discrete steps, no blending. */
    const cell = Math.max(1, Math.round(2 * s));
    const seams: ReadonlyArray<readonly [number, number, number]> = [
      [130, COL.skyTop, COL.skyMid],
      [270, COL.skyMid, COL.skyLow],
      [390, COL.skyLow, COL.horizon],
    ];
    for (const [y, from, to] of seams) {
      const seamY = Math.round(this.py(y)) - Math.round(4 * s);
      ditherFill(g, left, seamY, fieldW, Math.max(2, Math.round(8 * s)), from, to, DITHER.check50, cell);
    }

    this.drawSun(g);
    this.drawBackgroundClouds(g);
    this.drawHillLayer(g, 446, 58, 300, 0.16, COL.hillFar, COL.hillFarEdge);
    this.drawHillLayer(g, 472, 34, 190, 0.34, COL.hillNear, COL.hillNearEdge);
    this.drawGround(g);
  }

  private drawSun(g: Phaser.GameObjects.Graphics): void {
    const s = this.projection.s;
    const sx = Math.round(this.px(808));
    const sy = Math.round(this.py(104));
    const r = Math.max(5, Math.round(20 * s));
    ditherEllipse(g, sx, sy, r * 2, r * 2, COL.sun, {
      cellX: Math.max(2, Math.round(6 * s)),
      cellY: Math.max(2, Math.round(4 * s)),
    });
    pixelEllipse(g, sx, sy, r, r, COL.sun);
    pixelEllipseOutline(g, sx, sy, r, r, COL.sunRim, Math.max(1, Math.round(2 * s)));
  }

  private drawBackgroundClouds(g: Phaser.GameObjects.Graphics): void {
    const s = this.projection.s;
    const puffs: ReadonlyArray<readonly [number, number, number]> = [
      [140, 352, 30],
      [430, 330, 22],
      [690, 360, 34],
      [900, 338, 20],
    ];
    const span = ARENA_W + 160;
    const scroll = this.session.state.distance * 0.08;
    for (const [x, y, r] of puffs) {
      const wrapped = (((x - scroll) % span) + span) % span;
      const cx = Math.round(this.px(wrapped - 80));
      const cy = Math.round(this.py(y + Math.sin(this.clockMs / 900 + x) * 3));
      const rx = Math.max(3, Math.round(r * s));
      const ry = Math.max(2, Math.round(r * 0.55 * s));
      this.drawPuff(g, cx, cy, rx, ry, COL.cloudMist, VGA.silver);
    }
  }

  /** Stepped pixel puff: three ellipse lobes over a flat base with a shaded lip. */
  private drawPuff(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    fill: number,
    shade: number,
  ): void {
    pixelEllipse(g, cx - Math.round(rx * 0.45), cy + Math.round(ry * 0.2), Math.round(rx * 0.6), Math.round(ry * 0.65), fill);
    pixelEllipse(g, cx + Math.round(rx * 0.45), cy + Math.round(ry * 0.15), Math.round(rx * 0.55), Math.round(ry * 0.6), fill);
    pixelEllipse(g, cx, cy - Math.round(ry * 0.15), Math.round(rx * 0.7), Math.round(ry * 0.8), fill);
    pixelRect(g, cx - rx, cy + Math.round(ry * 0.35), rx * 2, Math.max(1, Math.round(ry * 0.45)), fill);
    pixelRect(g, cx - rx, cy + Math.round(ry * 0.8), rx * 2, Math.max(1, Math.round(ry * 0.2)), shade);
  }

  private drawHillLayer(
    g: Phaser.GameObjects.Graphics,
    baseY: number,
    amp: number,
    wavelength: number,
    speed: number,
    color: number,
    edge: number,
  ): void {
    const s = this.projection.s;
    const scroll = this.session.state.distance * speed;
    const shift = ((scroll % wavelength) + wavelength) % wavelength;
    const step = 48;
    const ridge: Array<[number, number]> = [];
    for (let x = -step; x <= ARENA_W + step; x += step) {
      const phase = ((x + shift) / wavelength) * Math.PI * 2;
      const raw = baseY - Math.abs(Math.sin(phase)) * amp;
      const y = Math.round(raw / 10) * 10;
      ridge.push([Math.round(this.px(x)), Math.round(this.py(y))]);
    }
    const points: Array<[number, number]> = [
      ...ridge,
      [Math.round(this.px(ARENA_W + step)), Math.round(this.py(GROUND_Y))],
      [Math.round(this.px(-step)), Math.round(this.py(GROUND_Y))],
    ];
    fillPolygon(g, points, color);
    const thick = Math.max(1, Math.round(2 * s));
    for (let i = 0; i + 1 < ridge.length; i += 1) {
      const a = ridge[i];
      const b = ridge[i + 1];
      if (a && b) pixelLine(g, a[0], a[1], b[0], b[1], edge, thick);
    }
  }

  private drawGround(g: Phaser.GameObjects.Graphics): void {
    const s = this.projection.s;
    const state = this.session.state;
    const left = Math.round(this.px(0));
    const width = Math.round(ARENA_W * s);
    const at = (y: number): number => Math.round(this.py(y));
    const cell = Math.max(1, Math.round(2 * s));

    /* Grass field. */
    pixelRect(g, left, at(GROUND_Y), width, at(ARENA_H) - at(GROUND_Y), COL.grass);
    const lip = Math.max(2, Math.round(3 * s));
    pixelRect(g, left, at(GROUND_Y), width, lip, COL.grassDeep);
    ditherFill(
      g,
      left,
      at(GROUND_Y) + lip,
      width,
      Math.max(2, Math.round(8 * s)),
      COL.grass,
      COL.grassDeep,
      DITHER.check50,
      cell,
    );

    /* Runway band: tiled asphalt with scrolling dashes and edge lights. */
    const runwayTop = at(496);
    const runwayBottom = at(524);
    if (runwayBottom > runwayTop) {
      pixelRect(g, left, runwayTop, width, runwayBottom - runwayTop, COL.runway);
      pixelRect(g, left, runwayTop, width, Math.max(1, Math.round(2 * s)), COL.runwayLight);
      pixelRect(
        g,
        left,
        runwayBottom - Math.max(1, Math.round(2 * s)),
        width,
        Math.max(1, Math.round(2 * s)),
        COL.runwayDark,
      );

      const period = Math.max(16, Math.round(46 * s));
      const offset = ((state.distance * 1.6) % period + period) % period;
      const dashW = Math.max(6, Math.round(22 * s));
      const dashH = Math.max(1, Math.round(3 * s));
      const dashY = at(508);
      for (let dx = -period; dx < width + period; dx += period) {
        const dashX = left + Math.round(dx - offset);
        const from = Math.max(left, dashX);
        const to = Math.min(left + width, dashX + dashW);
        if (to > from) pixelRect(g, from, dashY, to - from, dashH, COL.runwayLine);
      }

      const lightPeriod = Math.max(24, Math.round(64 * s));
      const lightOffset = ((state.distance * 1.6) % lightPeriod + lightPeriod) % lightPeriod;
      const lightSize = Math.max(2, Math.round(3 * s));
      const topLightY = Math.min(runwayBottom - lightSize, runwayTop + Math.max(2, lip));
      const bottomLightY = Math.max(runwayTop, runwayBottom - Math.max(4, lip + 2));
      for (let dx = -lightPeriod; dx < width + lightPeriod; dx += lightPeriod) {
        const lx = left + Math.round(dx - lightOffset);
        if (lx < left || lx + lightSize > left + width) continue;
        pixelRect(g, lx, topLightY, lightSize, lightSize, COL.light);
        pixelRect(g, lx, bottomLightY, lightSize, lightSize, COL.light);
      }
    }

    /* Darker field under the runway. */
    ditherFill(
      g,
      left,
      runwayBottom,
      width,
      Math.max(0, at(ARENA_H) - runwayBottom),
      COL.grass,
      COL.grassDeep,
      DITHER.check25,
      cell,
    );
  }

  private drawWorld(): void {
    const g = this.worldG;
    if (!g) return;
    const s = this.projection.s;
    const state = this.session.state;
    g.clear();

    for (const obs of state.obstacles) this.drawObstacle(g, obs, s);
    this.drawPlane(g);
    this.drawHudPanels(g);
    this.drawBanner(g);
  }

  private drawObstacle(g: Phaser.GameObjects.Graphics, obs: Obstacle, s: number): void {
    if (obs.type === "bird") {
      const scale = Math.max(1, Math.round(1.6 * s));
      const frame = Math.floor(this.clockMs / 140) % 2;
      stampSprite(
        g,
        frame === 0 ? BIRD_UP : BIRD_DOWN,
        BIRD_PALETTE,
        this.px(obs.x + obs.width / 2),
        this.py(obs.y + obs.height / 2),
        scale,
      );
      return;
    }
    const cx = Math.round(this.px(obs.x + obs.width / 2));
    const cy = Math.round(this.py(obs.y + obs.height / 2));
    const rx = Math.max(4, Math.round(16 * s));
    const ry = Math.max(3, Math.round(10 * s));
    this.drawPuff(g, cx + 1, cy + 3, rx + 1, ry + 1, COL.inkMuted, COL.inkMuted);
    this.drawPuff(g, cx, cy, rx, ry, COL.cloud, COL.cloudShade);
    ditherEllipse(g, cx, cy + Math.round(ry * 0.5), rx, Math.round(ry * 0.6), COL.cloudShade, {
      cellX: Math.max(2, Math.round(4 * s)),
      cellY: Math.max(1, Math.round(2 * s)),
    });
  }

  private drawPlane(g: Phaser.GameObjects.Graphics): void {
    const state = this.session.state;
    const s = this.projection.s;
    const cx = Math.round(this.px(PLANE_X));
    const cy = Math.round(this.py(state.planeY));
    const scale = Math.max(1, Math.min(3, Math.round(2 * s)));
    const pitch = clampNum(state.planeVelY / 6, -1, 1);

    this.stampPlane(g, cx, cy, scale, pitch);

    /* Spinning prop: stepped two-frame vertical blur plus a yellow hub. */
    const noseX = Math.round(cx + (PLANE_WIDTH / 2 - 1) * scale);
    const noseY = cy + Math.round(pitch * 3) * scale;
    const spin = Math.floor(this.clockMs / 90) % 2;
    const propLen = (spin ? 5 : 8) * scale;
    pixelRect(g, noseX, noseY - propLen, Math.max(2, scale), propLen * 2, MIX.silverLight);
    pixelRect(g, noseX - scale, noseY - scale, scale * 2, scale * 2, VGA.yellow);
  }

  /**
   * Stamps the plane bitmap column by column, shifting each column a stepped
   * amount so pitch reads as a chunky shear instead of a rotated, blurry sprite.
   */
  private stampPlane(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    scale: number,
    pitch: number,
  ): void {
    const height = PLANE_ROWS.length;
    const ox = Math.round(cx - (PLANE_WIDTH * scale) / 2);
    const oy = Math.round(cy - (height * scale) / 2);
    const half = Math.max(1, PLANE_WIDTH / 2);
    for (let x = 0; x < PLANE_WIDTH; x += 1) {
      const shift = Math.round(pitch * ((x - half) / half) * 3);
      let y = 0;
      while (y < height) {
        const ch = PLANE_ROWS[y]?.[x] ?? ".";
        const color = PLANE_PALETTE[ch];
        if (color === undefined) {
          y += 1;
          continue;
        }
        let run = 1;
        while (y + run < height && (PLANE_ROWS[y + run]?.[x] ?? ".") === ch) run += 1;
        g.fillStyle(color, 1);
        g.fillRect(ox + x * scale, oy + (y + shift) * scale, scale, run * scale);
        y += run;
      }
    }
  }

  /* --------------------------------- HUD --------------------------------- */

  /** True when the arena is a short strip and the HUD belongs in the margins. */
  private hudInMargins(): boolean {
    return ARENA_H * this.projection.s < this.scale.height * 0.55;
  }

  private missionRect(): Rect {
    const s = this.projection.s;
    const arenaW = ARENA_W * s;
    const w = Math.max(120, Math.min(320, Math.round(arenaW - 16)));
    if (this.hudInMargins()) {
      return { x: Math.round((this.scale.width - w) / 2), y: 8, w, h: 52 };
    }
    return {
      x: Math.round(this.px(0) + arenaW - 8 - w),
      y: Math.round(this.py(0) + 8),
      w,
      h: 52,
    };
  }

  private panelRect(): Rect {
    const s = this.projection.s;
    const h = 56;
    const w = Math.max(120, Math.min(340, Math.round(ARENA_W * s - 16)));
    if (this.hudInMargins()) {
      const padReserve = this.padVisible ? Math.min(170, this.scale.height * 0.28) : 0;
      return { x: 8, y: Math.round(this.scale.height - h - 8 - padReserve), w, h };
    }
    return {
      x: Math.round(this.px(0) + 8),
      y: Math.round(this.py(ARENA_H) - h - 8),
      w,
      h,
    };
  }

  private gaugeWells(): Rect[] {
    const panel = this.panelRect();
    const margin = 8;
    const gap = 6;
    const w = Math.floor((panel.w - margin * 2 - gap * 2) / 3);
    const h = panel.h - 16;
    return [0, 1, 2].map((i) => ({
      x: panel.x + margin + i * (w + gap),
      y: panel.y + 8,
      w,
      h,
    }));
  }

  private drawHudPanels(g: Phaser.GameObjects.Graphics): void {
    this.drawMissionWell(g);
    this.drawInstrumentPanel(g);
  }

  private drawMissionWell(g: Phaser.GameObjects.Graphics): void {
    const rect = this.missionRect();
    wellRect(g, rect.x, rect.y, rect.w, rect.h, COL.well, {
      dark: COL.panelDark,
      thickness: 2,
    });

    /* Segmented progress track in a sunken groove. */
    const tx = rect.x + 8;
    const ty = rect.y + 22;
    const tw = rect.w - 16;
    const th = 12;
    pixelRect(g, tx, ty, tw, th, COL.panelDark);
    pixelRect(g, tx + 2, ty + 2, tw - 4, th - 4, COL.well);
    const target = this.session.level.target.distance;
    const frac = clampNum(this.session.state.distance / Math.max(1, target), 0, 1);
    const inner = tw - 4;
    const blocks = Math.max(1, Math.floor(inner / 8));
    const filled = Math.round(blocks * frac);
    const fillColor = frac >= 1 ? VGA.green : COL.navy;
    for (let i = 0; i < filled; i += 1) {
      pixelRect(g, tx + 2 + i * 8, ty + 2, 6, th - 4, fillColor);
    }
    pixelRect(g, tx + inner - 1, ty + 1, 2, th - 2, COL.reward);

    /* Wind arrow: down pushes the plane toward the ground, up lifts it. */
    const wind = windAt(this.session.level, this.session.state.elapsed);
    const down = wind >= 0;
    const arrowX = rect.x + 52;
    const arrowY = rect.y + 40;
    const calm = Math.abs(wind) < 0.02;
    const arrowColor = calm ? COL.inkMuted : down ? COL.navy : VGA.maroon;
    if (!calm) {
      pixelRect(g, arrowX, arrowY - 4, 2, 8, arrowColor);
      fillPolygon(
        g,
        down
          ? [[arrowX - 4, arrowY + 2], [arrowX + 6, arrowY + 2], [arrowX + 1, arrowY + 8]]
          : [[arrowX - 4, arrowY - 2], [arrowX + 6, arrowY - 2], [arrowX + 1, arrowY - 8]],
        arrowColor,
      );
    } else {
      pixelRect(g, arrowX - 3, arrowY, 8, 2, arrowColor);
    }
  }

  private drawInstrumentPanel(g: Phaser.GameObjects.Graphics): void {
    const panel = this.panelRect();
    bevelRect(g, panel.x, panel.y, panel.w, panel.h, {
      fill: COL.panel,
      light: COL.panelLight,
      dark: COL.panelDark,
      thickness: 2,
    });
    for (const well of this.gaugeWells()) {
      wellRect(g, well.x, well.y, well.w, well.h, COL.well, {
        dark: COL.panelDark,
        thickness: 2,
      });
    }
  }

  private bannerRect(): Rect {
    const s = this.projection.s;
    const arenaW = ARENA_W * s;
    const arenaH = ARENA_H * s;
    const w = Math.max(160, Math.min(520, Math.round(arenaW - 16)));
    return {
      x: Math.round(this.px(0) + (arenaW - w) / 2),
      y: Math.round(this.py(0) + Math.min(arenaH * 0.2, 140)),
      w,
      h: 92,
    };
  }

  private drawBanner(g: Phaser.GameObjects.Graphics): void {
    if (this.bannerT <= 0) return;
    const rect = this.bannerRect();
    hardShadow(g, rect.x, rect.y, rect.w, rect.h, 3);
    bevelRect(g, rect.x, rect.y, rect.w, rect.h, {
      fill: COL.panel,
      light: COL.panelLight,
      dark: COL.panelDark,
      thickness: 2,
    });
    /* Title bar with a two-tone groove underneath. */
    pixelRect(g, rect.x + 2, rect.y + 2, rect.w - 4, 20, COL.navy);
    pixelRect(g, rect.x + 2, rect.y + 22, rect.w - 4, 1, COL.panelDark);
    pixelRect(g, rect.x + 2, rect.y + 23, rect.w - 4, 1, COL.panelLight);
  }

  private drawTexts(): void {
    const level = this.session.level;

    /* Mission well labels. */
    const mission = this.missionRect();
    this.missionLabel?.setPosition(mission.x + 8, mission.y + 5);
    this.progressText?.setPosition(mission.x + mission.w - 8, mission.y + 5);
    this.windLabel?.setPosition(mission.x + 8, mission.y + 34);
    this.windText?.setPosition(mission.x + mission.w - 8, mission.y + 34);

    /* Gauge labels and values inside their wells. */
    const wells = this.gaugeWells();
    this.gauges.forEach((gauge, i) => {
      const well = wells[i];
      if (!well) return;
      gauge.label.setPosition(well.x + 5, well.y + 3);
      gauge.value.setPosition(Math.round(well.x + well.w / 2), Math.round(well.y + well.h / 2 + 5));
    });

    /* Mission briefing banner, faded in stepped quarters (no easing curves). */
    const alpha = this.bannerT <= 0 ? 0 : Math.ceil(Math.min(1, this.bannerT / 0.6) * 4) / 4;
    const rect = this.bannerRect();
    if (this.bannerTitle && this.bannerSub && this.bannerNote) {
      this.bannerTitle
        .setText(`LEVEL ${this.session.levelIndex}${this.session.endless ? " \u00b7 ENDLESS" : ""} \u00b7 ${level.name}`)
        .setPosition(rect.x + 10, rect.y + 5)
        .setAlpha(alpha);
      this.bannerSub
        .setText(`TARGET ${fmtDist(level.target.distance).toUpperCase()} \u00b7 LIMIT ${level.timeLimitSec}S`)
        .setPosition(Math.round(rect.x + rect.w / 2), rect.y + 50)
        .setAlpha(alpha);
      this.bannerNote
        .setText(level.note)
        .setPosition(Math.round(rect.x + rect.w / 2), rect.y + 74)
        .setAlpha(alpha * 0.9);
    }
  }

  /* --------------------------------- values -------------------------------- */

  private updateInstruments(): void {
    const state = this.session.state;
    const altitude = Math.max(0, Math.round(GROUND_Y - state.planeY));
    const speed = Math.max(0, Math.round(state.speed * 18));
    const heading = ((90 + Math.round(state.planeVelY * 4)) % 360 + 360) % 360;
    const values = [
      String(altitude).padStart(3, "0"),
      String(speed).padStart(3, "0"),
      String(heading).padStart(3, "0"),
    ];
    this.gauges.forEach((gauge, i) => gauge.value.setText(values[i] ?? "000"));

    const target = this.session.level.target.distance;
    const frac = clampNum(state.distance / Math.max(1, target), 0, 1);
    this.progressText?.setText(
      `${String(Math.round(frac * 100)).padStart(3, "0")}% \u00b7 ${fmtDist(state.distance)} / ${fmtDist(target)}`,
    );
    const wind = windAt(this.session.level, state.elapsed);
    this.windText?.setText(Math.abs(wind) < 0.02 ? "CALM" : `${wind > 0 ? "+" : "-"}${Math.abs(wind).toFixed(2)}`);
  }

  /* --------------------------------- result -------------------------------- */

  private showResult(result: FlightResult): void {
    this.updateHud();
    const cleared = result.kind === "clear";
    const note = cleared
      ? result.campaignComplete
        ? "Endless 101+ unlocked!"
        : result.endless
          ? "Keep flying without limits."
          : "Continue to the next level?"
      : result.reason || "Try again";
    const actions: DialogAction[] = [{ label: "Retry", onClick: () => this.restartLevel() }];
    if (cleared) actions.push({ label: "Next Level", variant: "primary", onClick: () => this.nextLevel() });

    this.shell.showDialog("result", {
      title: cleared ? `Level ${result.level} Clear!` : "Mission failed",
      body: h(
        "div",
        {},
        h("p", {
          text: `${result.name} \u00b7 ${result.endless ? `ENDLESS ${result.level}` : `LV ${result.level}/${CAMPAIGN_LEVELS}`}`,
        }),
        h("p", {
          text: `Distance ${fmtDist(result.distance)} \u00b7 Score ${result.score} \u00b7 Time ${Math.round(result.timeSec)}s`,
        }),
        h("p", { text: `Best score ${result.bestScore} \u00b7 Unlocked Lv ${this.session.unlocked}` }),
        h("p", { text: note }),
      ),
      actions,
    });
  }

  /* ---------------------------------- help --------------------------------- */

  private helpBody(): HTMLElement {
    const section = (title: string, items: string[]): HTMLElement =>
      h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

    return h(
      "div",
      {},
      section("Controls", [
        "Up / Down arrows or W / S climb and dive.",
        "Avoid birds and clouds - a collision ends the mission.",
        "Space retries (or continues after a clear). R restarts. H opens this help.",
        "L opens the mission list. P pauses; Esc closes overlays.",
        "Mobile: the \u25b2 / \u25bc buttons under the arena.",
      ]),
      section("Cockpit", [
        "The bottom strip shows ALT (altitude), SPD (speed) and HDG (heading).",
        "The top-right well tracks mission distance against the target and shows the wind pushing you up or down.",
      ]),
      section("Campaign rules", [
        "The campaign has 100 handcrafted levels; 101+ is the endless generator.",
        "Reach the target distance before the time limit without hitting an obstacle.",
        "Difficulty rises through scroll speed, obstacle traffic, tighter gaps and wind.",
        "Progress saves automatically (gamespace.v2.flight-simulator). Clearing a level unlocks the next one.",
        "Clearing level 100 opens endless 101+.",
      ]),
      section("Tips", [
        "Watch obstacles from the right edge and line up with the gap early.",
        "Wind pushes the plane up or down - counter it with the opposite input.",
        "Speed rises with distance, so reactions must get faster too.",
      ]),
    );
  }

  /* ---------------------------------- HUD ---------------------------------- */

  private updateHud(): void {
    const session = this.session;
    const state = session.state;
    const level = session.level;
    this.shell.setChip("level", levelLabel(session.levelIndex));
    this.shell.setChip("score", String(state.score));
    this.shell.setChip("best", String(session.bestScore));
    this.shell.setChip("unlocked", `Lv ${session.unlocked}`);
    this.shell.setChip("distance", fmtDist(state.distance));
    this.shell.setChip("target", fmtDist(level.target.distance));
    this.shell.setChip("time", `${Math.max(0, Math.ceil(level.timeLimitSec - state.elapsed))}s`);
    this.updateInstruments();
  }
}

/*
 * Phaser view for Flight Simulator. Rules and the flight model live in
 * logic.ts/session.ts; this file paints a top-down world (terrain cells,
 * runways, buildings, birds, clouds), stamps the plane with a hard shadow that
 * reads as altitude, and turns keyboard and touch-pad input into the flight
 * controls. Flaps, gear and brake are edge-triggered cockpit switches.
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
  pixelLine,
  pixelRect,
  pixelTextStyle,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  ARENA_H,
  ARENA_W,
  type Obstacle,
  type Runway,
  clampNum,
  cycleFlaps,
  fmtDist,
  landingRunway,
  ROTATE_SPEED,
  stallSpeedFor,
  takeoffRunway,
  toggleGear,
  windAt,
} from "./logic";
import { CAMPAIGN_LEVELS, levelLabel } from "./levels";
import { FlightSimulatorSession, type FlightResult } from "./session";

const HUD_INTERVAL_MS = 120;

const C = cartridge("flight-simulator");

/* VGA palette: green world, silver cockpit, navy instrument faces. */
const COL = {
  frame: VGA.silver,
  frameLight: VGA.white,
  frameDark: MIX.inkMuted,
  grass: VGA.green,
  grassDeep: MIX.deepGreen,
  pasture: VGA.olive,
  forest: MIX.deepOlive,
  forestEdge: VGA.olive,
  water: VGA.teal,
  waterDeep: MIX.deepTeal,
  town: VGA.gray,
  townDeep: MIX.inkMuted,
  road: MIX.brownLight,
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
  danger: VGA.red,
  warn: VGA.yellow,
} as const;

/* ------------------------- top-down stamped art -------------------------- */

/** Flapping bird seen from above: wide V, then folded wings. */
const BIRD_WIDE = [
  "K.............K",
  "KWK.........KWK",
  "KWWK.......KWWK",
  ".KWWK.....KWWK.",
  "..KWWK...KWWK..",
  "...KWWKKKWWK...",
  ".....KWWWK.....",
  "......KWK......",
  ".......K.......",
] as const;

const BIRD_FOLD = [
  "................",
  "..KK........KK..",
  "..KWK......KWK..",
  "...KWWK..KWWK...",
  "....KWWKKWWK....",
  ".....KWWWK......",
  "......KWK.......",
  ".......K........",
  "................",
] as const;

const BIRD_PALETTE: Record<string, number> = {
  K: VGA.black,
  W: VGA.white,
};

type Pt = readonly [number, number];

/* Plane seen from above, nose toward -y. */
const PLANE_BODY: readonly Pt[] = [
  [0, -24],
  [3, -18],
  [4, -6],
  [4, 8],
  [2, 16],
  [1.5, 20],
  [-1.5, 20],
  [-2, 16],
  [-4, 8],
  [-4, -6],
  [-3, -18],
];
const PLANE_WING_L: readonly Pt[] = [
  [-3, -5],
  [-27, 4],
  [-27, 9],
  [-3, 7],
];
const PLANE_WING_R: readonly Pt[] = [
  [3, -5],
  [27, 4],
  [27, 9],
  [3, 7],
];
const PLANE_TAIL_L: readonly Pt[] = [
  [-2, 14],
  [-13, 18],
  [-13, 20],
  [-2, 17],
];
const PLANE_TAIL_R: readonly Pt[] = [
  [2, 14],
  [13, 18],
  [13, 20],
  [2, 17],
];
const PLANE_CANOPY: readonly Pt[] = [
  [0, -15],
  [2, -10],
  [2, -2],
  [-2, -2],
  [-2, -10],
];
const PLANE_STRIPE: readonly Pt[] = [
  [-2, 15],
  [2, 15],
  [2, 19],
  [-2, 19],
];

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

/** Stable pseudo-random stream for terrain decoration. */
function hashCell(x: number, y: number): number {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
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
  private statusText: Phaser.GameObjects.Text | null = null;
  private warnText: Phaser.GameObjects.Text | null = null;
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
    this.statusText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(VGA.navy), { bold: true }))
      .setDepth(5);
    this.warnText = this.add
      .text(0, 0, "", pixelTextStyle(24, hex(VGA.red), { family: "display" }))
      .setOrigin(0.5)
      .setDepth(6)
      .setAlpha(0);

    for (const label of ["ALT", "SPD", "VSI", "HDG"]) {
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
        /* Cockpit switches are edge-triggered on the touch pad. */
        if (this.shell.consumePress(0, "flap")) cycleFlaps(this.session.state);
        if (this.shell.consumePress(0, "gear")) toggleGear(this.session.state);
        this.session.advance(dt, {
          up: this.isUp(),
          down: this.isDown(),
          left: this.isLeft(),
          right: this.isRight(),
          brake: this.isBrake(),
        });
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

  /** Pause menu: wipe progress and start the campaign over. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("levels");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.keys.clear();
    this.session.newGame();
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

  /** Loads a mission for practice; progress, bests and unlocks are never saved. */
  cheatJump(index: number): void {
    this.shell.hideDialog("levels");
    this.shell.hideDialog("result");
    if (!this.session.cheatJump(index)) return;
    this.bannerT = 1.8;
    this.updateHud();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    return {
      level: session.levelIndex,
      hint: `Levels 1-${CAMPAIGN_LEVELS}, 101+ endless. Jumps are practice runs.`,
      select: (level) => this.cheatJump(level),
      next: () => this.cheatJump(session.levelIndex + 1),
      prev: () => this.cheatJump(session.levelIndex - 1),
    };
  }

  /** Opens the shared cheat menu (the Level block is injected by the shell). */
  openCheats(): void {
    this.shell.showCheats({ sections: [] });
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
      case "KeyF":
        event.preventDefault();
        if (!this.session.state.gameOver) cycleFlaps(this.session.state);
        break;
      case "KeyG":
        event.preventDefault();
        if (!this.session.state.gameOver) toggleGear(this.session.state);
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
      case "ArrowLeft":
      case "ArrowRight":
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

  private isLeft(): boolean {
    return this.keys.has("ArrowLeft") || this.keys.has("KeyA") || this.shell.isControlDown(0, "left");
  }

  private isRight(): boolean {
    return this.keys.has("ArrowRight") || this.keys.has("KeyD") || this.shell.isControlDown(0, "right");
  }

  private isBrake(): boolean {
    return this.keys.has("Space") || this.keys.has("KeyB") || this.shell.isControlDown(0, "brake");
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

  /** Logical arena length to whole screen pixels, at least one. */
  private sc(v: number): number {
    return Math.max(1, Math.round(v * this.projection.s));
  }

  /* ------------------------------ world camera ---------------------------- */

  private camX(): number {
    return this.session.state.posX;
  }

  private camY(): number {
    return this.session.state.posY;
  }

  /** World x to arena-logical x. */
  private wx(x: number): number {
    return ARENA_W / 2 + (x - this.camX());
  }

  /** World y to arena-logical y; the plane sits low so more sky shows ahead. */
  private wy(y: number): number {
    return ARENA_H * 0.62 + (y - this.camY());
  }

  /** Clipped arena-space rectangle. Edges snap once so neighbouring cells share them. */
  private rect(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, color: number): void {
    const x0 = Math.max(0, x);
    const y0 = Math.max(0, y);
    const x1 = Math.min(ARENA_W, x + w);
    const y1 = Math.min(ARENA_H, y + h);
    if (x1 <= x0 || y1 <= y0) return;
    const left = Math.round(this.px(x0));
    const right = Math.round(this.px(x1));
    const top = Math.round(this.py(y0));
    const bottom = Math.round(this.py(y1));
    pixelRect(g, left, top, Math.max(1, right - left), Math.max(1, bottom - top), color);
  }

  /* ------------------------------- rendering ------------------------------- */

  private render(): void {
    this.drawBackdrop();
    this.drawWorld();
    this.drawTexts();
  }

  private drawBackdrop(): void {
    const g = this.skyG;
    if (!g) return;
    g.clear();
    const { width, height } = this.scale;
    pixelRect(g, 0, 0, width, height, MIX.night);
  }

  private drawWorld(): void {
    const g = this.worldG;
    if (!g) return;
    g.clear();
    this.drawTerrain(g);
    this.drawRunways(g);
    this.drawObstacles(g);
    this.drawPlane(g);
    this.drawHudPanels(g);
    this.drawBanner(g);
    this.drawWarnings(g);
    this.drawFrame(g);
  }

  /* -------------------------------- terrain -------------------------------- */

  private drawTerrain(g: Phaser.GameObjects.Graphics): void {
    const cell = 80;
    const left = this.camX() - ARENA_W / 2;
    const top = this.camY() - ARENA_H * 0.62;
    const cx0 = Math.floor(left / cell);
    const cx1 = Math.floor((left + ARENA_W) / cell);
    const cy0 = Math.floor(top / cell);
    const cy1 = Math.floor((top + ARENA_H) / cell);

    for (let cy = cy0; cy <= cy1; cy += 1) {
      for (let cx = cx0; cx <= cx1; cx += 1) {
        const roll = hashCell(cx, cy);
        const ax = ARENA_W / 2 + cx * cell - this.camX();
        const ay = ARENA_H * 0.62 + cy * cell - this.camY();

        let base: number = COL.grass;
        if (roll < 0.08) base = COL.water;
        else if (roll < 0.26) base = COL.forest;
        else if (roll < 0.36) base = COL.town;
        else if (roll < 0.56) base = COL.pasture;
        this.rect(g, ax, ay, cell, cell, base);

        /* Stable decoration per cell, a couple of runs each. */
        const detail = hashCell(cx * 7 + 3, cy * 13 + 5);
        if (base === COL.water) {
          this.rect(g, ax + 10, ay + Math.round(detail * 50), 28, 2, COL.waterDeep);
          this.rect(g, ax + 44, ay + Math.round((1 - detail) * 50), 18, 2, COL.waterDeep);
        } else if (base === COL.forest) {
          for (let i = 0; i < 4; i += 1) {
            const hx = Math.floor(hashCell(cx * 11 + i, cy * 17 - i) * 70);
            const hy = Math.floor(hashCell(cx * 23 - i, cy * 5 + i) * 70);
            this.rect(g, ax + 6 + hx, ay + 6 + hy, 5, 5, COL.forestEdge);
            this.rect(g, ax + 7 + hx, ay + 7 + hy, 3, 3, COL.grassDeep);
          }
        } else if (base === COL.town) {
          for (let i = 0; i < 3; i += 1) {
            const hx = Math.floor(hashCell(cx * 3 + i, cy * 19 + 2) * 58);
            const hy = Math.floor(hashCell(cx * 29 - i, cy * 7 + 4) * 58);
            this.rect(g, ax + 8 + hx, ay + 8 + hy, 14, 11, COL.townDeep);
            this.rect(g, ax + 9 + hx, ay + 9 + hy, 12, 8, VGA.silver);
          }
        } else if (base === COL.pasture) {
          this.rect(g, ax, ay + Math.round(detail * 60), cell, 2, COL.grass);
        } else {
          this.rect(g, ax + Math.round(detail * 40), ay + 12, 2, 44, COL.grassDeep);
          this.rect(g, ax + 20 + Math.round(detail * 30), ay + 30, 2, 30, COL.grassDeep);
        }

        /* Dithered seam between cells keeps the tiling from reading as a grid. */
        const seamY = ay + cell - 4;
        if (roll > 0.5 && ax >= 0 && ax + cell <= ARENA_W && seamY >= 0 && seamY + 4 <= ARENA_H) {
          ditherFill(g, this.px(ax), this.py(seamY), this.sc(cell), this.sc(4), base, COL.grassDeep, DITHER.check25, this.sc(2));
        }
      }
    }
  }

  /* -------------------------------- runways -------------------------------- */

  private drawRunways(g: Phaser.GameObjects.Graphics): void {
    const state = this.session.state;
    const take = takeoffRunway();
    const land = landingRunway(this.session.level);
    if (Number.isFinite(land.nearY)) this.drawRunway(g, land, true);
    this.drawRunway(g, take, false);
    /* Night touchdown lights blink on the destination strip. */
    if (Number.isFinite(land.nearY) && state.targetReached) {
      const y = this.wy(land.nearY - 40);
      if (y > -20 && y < ARENA_H + 20) {
        const on = Math.floor(this.clockMs / 400) % 2 === 0;
        this.rect(g, this.wx(land.centerX) - 3, y, 6, 6, on ? COL.light : COL.runwayDark);
      }
    }
  }

  private drawRunway(g: Phaser.GameObjects.Graphics, runway: Runway, destination: boolean): void {
    const left = this.wx(runway.centerX - runway.width / 2);
    const right = this.wx(runway.centerX + runway.width / 2);
    const top = this.wy(runway.farY);
    const bottom = this.wy(runway.nearY);
    const width = right - left;
    const height = bottom - top;
    if (height <= 0) return;

    /* Only paint when any part intersects the arena. */
    if (bottom < 0 || top > ARENA_H || right < 0 || left > ARENA_W) return;

    this.rect(g, left, top, width, height, COL.runway);
    this.rect(g, left, top, 3, height, COL.runwayLight);
    this.rect(g, left + width - 3, top, 3, height, COL.runwayDark);

    /* Centreline dashes anchored to the world, so they scroll correctly. */
    const step = 72;
    const from = Math.floor((this.camY() + ARENA_H * 0.5) / step) * step;
    const to = Math.floor((this.camY() - ARENA_H * 0.7) / step) * step;
    for (let y = from; y >= to; y -= step) {
      if (y > runway.nearY - 40 || y < runway.farY + 20) continue;
      this.rect(g, this.wx(runway.centerX) - 2, this.wy(y) - 36, 4, 36, COL.runwayLine);
    }

    /* Threshold piano keys and touchdown markers. */
    const bars = 6;
    for (let i = 0; i < bars; i += 1) {
      const barX = left + 12 + i * ((width - 24) / bars);
      this.rect(g, barX, this.wy(runway.nearY) - 30, 8, 20, COL.runwayLine);
    }
    for (const back of [220, 420, 620]) {
      const y = runway.nearY - back;
      if (y < runway.farY + 40) continue;
      this.rect(g, left + 16, this.wy(y), 10, 22, COL.runwayLine);
      this.rect(g, left + width - 26, this.wy(y), 10, 22, COL.runwayLine);
    }

    /* Edge lights. */
    const lightStep = 90;
    const lightFrom = Math.floor((this.camY() + ARENA_H * 0.5) / lightStep) * lightStep;
    for (let y = lightFrom; y >= lightFrom - ARENA_H - lightStep; y -= lightStep) {
      if (y > runway.nearY || y < runway.farY) continue;
      this.rect(g, left, this.wy(y), 3, 3, COL.light);
      this.rect(g, left + width - 3, this.wy(y), 3, 3, COL.light);
    }

    if (destination) {
      /* Localizer and approach lights reach well south of the threshold so
       * the runway is readable before it scrolls into view. */
      for (let d = 40; d <= 520; d += 60) {
        this.rect(g, this.wx(runway.centerX) - 2, this.wy(runway.nearY + d), 4, 26, COL.light);
      }
      for (let d = 560; d <= 900; d += 100) {
        this.rect(g, this.wx(runway.centerX) - 1, this.wy(runway.nearY + d), 2, 14, COL.runwayLine);
      }
      this.rect(g, left, this.wy(runway.nearY + 8), width, 4, COL.light);
    }
  }

  /* ------------------------------- obstacles ------------------------------- */

  private drawObstacles(g: Phaser.GameObjects.Graphics): void {
    const state = this.session.state;
    for (const obs of state.obstacles) {
      if (obs.kind === "building") this.drawBuilding(g, obs);
      else if (obs.kind === "bird") this.drawBird(g, obs);
      else this.drawCloud(g, obs);
    }
  }

  private drawBuilding(g: Phaser.GameObjects.Graphics, obs: Obstacle): void {
    const ax = this.wx(obs.x - obs.width / 2);
    const ay = this.wy(obs.y - obs.height / 2);
    if (ax > ARENA_W + 40 || ax + obs.width < -40 || ay > ARENA_H + 40 || ay + obs.height < -40) return;
    const danger = this.session.state.altitude < obs.altitude;
    const off = 6 + obs.altitude * 0.02;
    this.rect(g, ax + off, ay + off, obs.width, obs.height, MIX.inkMuted);
    this.rect(g, ax, ay, obs.width, obs.height, VGA.silver);
    this.rect(g, ax, ay, obs.width, 3, VGA.white);
    this.rect(g, ax, ay + obs.height - 3, obs.width, 3, MIX.inkMuted);
    this.rect(g, ax + 6, ay + 6, obs.width - 12, obs.height - 12, VGA.gray);
    this.rect(g, ax + 10, ay + 10, Math.max(2, obs.width - 20), 3, MIX.silverLight);
    if (danger) {
      this.rect(g, ax - 1, ay - 1, obs.width + 2, 1, COL.danger);
      this.rect(g, ax - 1, ay + obs.height, obs.width + 2, 1, COL.danger);
      this.rect(g, ax - 1, ay, 1, obs.height, COL.danger);
      this.rect(g, ax + obs.width, ay, 1, obs.height, COL.danger);
    }
  }

  private drawBird(g: Phaser.GameObjects.Graphics, obs: Obstacle): void {
    const state = this.session.state;
    const ax = this.wx(obs.x);
    const ay = this.wy(obs.y);
    if (ax < -20 || ax > ARENA_W + 20 || ay < -20 || ay > ARENA_H + 20) return;

    /* Shadow on the ground hints at the bird's altitude. */
    const shX = ax + 10 + obs.altitude * 0.02;
    const shY = ay + 14 + obs.altitude * 0.03;
    pixelEllipse(g, this.px(shX), this.py(shY), this.sc(8), this.sc(3), MIX.inkMuted);

    /* Only draw birds that can actually hit you at this altitude. */
    const delta = Math.abs(state.altitude - obs.altitude);
    if (delta > 260) return;
    const frame = Math.floor(this.clockMs / 140) % 2;
    const scale = delta > 150 ? 1 : Math.max(1, Math.round(1.4 * this.projection.s));
    stampSprite(g, frame === 0 ? BIRD_WIDE : BIRD_FOLD, BIRD_PALETTE, this.px(ax), this.py(ay), scale);
  }

  private drawCloud(g: Phaser.GameObjects.Graphics, obs: Obstacle): void {
    const ax = this.wx(obs.x);
    const ay = this.wy(obs.y);
    if (ax < -120 || ax > ARENA_W + 120 || ay < -80 || ay > ARENA_H + 80) return;
    const cx = Math.round(this.px(ax));
    const cy = Math.round(this.py(ay));
    const rx = this.sc(obs.width / 2);
    const ry = this.sc(obs.height / 2);
    this.drawPuff(g, cx + 3, cy + 4, rx + 2, ry + 2, MIX.inkMuted);
    this.drawPuff(g, cx, cy, rx, ry, VGA.white);
    ditherEllipse(g, cx, cy + Math.round(ry * 0.4), rx, Math.round(ry * 0.6), VGA.silver, {
      cellX: this.sc(4),
      cellY: this.sc(2),
    });
  }

  /** Stepped pixel puff: three ellipse lobes over a flat base with a shaded lip. */
  private drawPuff(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    fill: number,
    shade = fill,
  ): void {
    pixelEllipse(g, cx - Math.round(rx * 0.45), cy + Math.round(ry * 0.2), Math.round(rx * 0.6), Math.round(ry * 0.65), fill);
    pixelEllipse(g, cx + Math.round(rx * 0.45), cy + Math.round(ry * 0.15), Math.round(rx * 0.55), Math.round(ry * 0.6), fill);
    pixelEllipse(g, cx, cy - Math.round(ry * 0.15), Math.round(rx * 0.7), Math.round(ry * 0.8), fill);
    pixelRect(g, cx - rx, cy + Math.round(ry * 0.35), rx * 2, Math.max(1, Math.round(ry * 0.45)), fill);
    pixelRect(g, cx - rx, cy + Math.round(ry * 0.8), rx * 2, Math.max(1, Math.round(ry * 0.2)), shade);
  }

  /* --------------------------------- plane --------------------------------- */

  private drawPlane(g: Phaser.GameObjects.Graphics): void {
    const state = this.session.state;
    const ax = this.wx(state.posX);
    const ay = this.wy(state.posY);
    const alt = state.altitude;

    /* Hard shadow: the farther the plane climbs, the farther it drifts. */
    const shX = ax + 14 + alt * 0.03;
    const shY = ay + 20 + alt * 0.05;
    ditherEllipse(g, this.px(shX), this.py(shY), this.sc(16), this.sc(7), VGA.black, {
      cellX: this.sc(3),
      cellY: this.sc(2),
    });

    const heading = state.heading;
    const bank = state.bank;
    this.stampShape(g, PLANE_WING_L, ax, ay, heading, bank, VGA.silver);
    this.stampShape(g, PLANE_WING_R, ax, ay, heading, bank, VGA.silver);
    this.stampShape(g, PLANE_TAIL_L, ax, ay, heading, bank, VGA.silver);
    this.stampShape(g, PLANE_TAIL_R, ax, ay, heading, bank, VGA.silver);
    this.stampShape(g, PLANE_BODY, ax, ay, heading, bank, VGA.white);
    this.stampShape(g, PLANE_STRIPE, ax, ay, heading, bank, VGA.red);
    this.stampShape(g, PLANE_CANOPY, ax, ay, heading, bank, VGA.cyan);

    /* Blinking prop disc at the nose. */
    const spin = Math.floor(this.clockMs / 90) % 2;
    const propLen = spin ? 5 : 9;
    const propA = this.rotatePoint([-propLen, -24], heading, bank);
    const propB = this.rotatePoint([propLen, -24], heading, bank);
    pixelLine(
      g,
      Math.round(this.px(ax + propA[0])),
      Math.round(this.py(ay + propA[1])),
      Math.round(this.px(ax + propB[0])),
      Math.round(this.py(ay + propB[1])),
      MIX.silverLight,
      Math.max(1, this.sc(1)),
    );
    const hub = this.rotatePoint([0, -25], heading, bank);
    this.rect(g, ax + hub[0] - 1, ay + hub[1] - 1, 2, 2, VGA.yellow);
  }

  private rotatePoint([lx, ly]: Pt, heading: number, bank: number): [number, number] {
    const wing = 0.35 + 0.65 * Math.abs(Math.cos(bank * 0.9));
    const sx = lx * wing;
    const cos = Math.cos(heading);
    const sin = Math.sin(heading);
    return [sx * cos - ly * sin, sx * sin + ly * cos];
  }

  private stampShape(
    g: Phaser.GameObjects.Graphics,
    local: readonly Pt[],
    ax: number,
    ay: number,
    heading: number,
    bank: number,
    color: number,
  ): void {
    const outline: Array<[number, number]> = [];
    const fill: Array<[number, number]> = [];
    for (const point of local) {
      const [rx, ry] = this.rotatePoint(point, heading, bank);
      outline.push([Math.round(this.px(ax + rx)) + 1, Math.round(this.py(ay + ry)) + 1]);
      fill.push([Math.round(this.px(ax + rx)), Math.round(this.py(ay + ry))]);
    }
    fillPolygon(g, outline, VGA.black);
    fillPolygon(g, fill, color);
  }

  /* ---------------------------------- HUD ---------------------------------- */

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
    const h = 70;
    const w = Math.max(140, Math.min(420, Math.round(ARENA_W * s - 16)));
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
    const w = Math.floor((panel.w - margin * 2 - gap * 3) / 4);
    const h = panel.h - 26;
    return [0, 1, 2, 3].map((i) => ({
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

    /* Crosswind arrow: pushes the plane left or right of the centreline. */
    const wind = windAt(this.session.level, this.session.state.elapsed);
    const right = wind >= 0;
    const arrowX = rect.x + 52;
    const arrowY = rect.y + 40;
    const calm = Math.abs(wind) < 0.02;
    const arrowColor = calm ? COL.inkMuted : right ? COL.navy : VGA.maroon;
    if (!calm) {
      pixelRect(g, arrowX - 4, arrowY - 1, 8, 2, arrowColor);
      fillPolygon(
        g,
        right
          ? [[arrowX + 2, arrowY - 4], [arrowX + 2, arrowY + 6], [arrowX + 8, arrowY + 1]]
          : [[arrowX - 2, arrowY - 4], [arrowX - 2, arrowY + 6], [arrowX - 8, arrowY + 1]],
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
    /* Gear / flaps / brake strip under the gauges. */
    pixelRect(g, panel.x + 8, panel.y + panel.h - 16, panel.w - 16, 10, COL.panelDark);
    pixelRect(g, panel.x + 9, panel.y + panel.h - 15, panel.w - 18, 8, COL.well);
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
    pixelRect(g, rect.x + 2, rect.y + 2, rect.w - 4, 20, COL.navy);
    pixelRect(g, rect.x + 2, rect.y + 22, rect.w - 4, 1, COL.panelDark);
    pixelRect(g, rect.x + 2, rect.y + 23, rect.w - 4, 1, COL.panelLight);
  }

  private drawWarnings(g: Phaser.GameObjects.Graphics): void {
    const state = this.session.state;
    if (state.gameOver || !state.warn) return;
    const blink = Math.floor(this.clockMs / 260) % 2 === 0;
    if (!blink) return;
    const rect: Rect = {
      x: Math.round(this.px(0) + ARENA_W * this.projection.s / 2 - 60),
      y: Math.round(this.py(ARENA_H * 0.3)),
      w: 120,
      h: 24,
    };
    pixelRect(g, rect.x, rect.y, rect.w, rect.h, VGA.black);
    pixelRect(g, rect.x + 2, rect.y + 2, rect.w - 4, rect.h - 4, state.warn === "STALL" ? COL.danger : COL.warn);
    pixelRect(g, rect.x + 3, rect.y + 3, rect.w - 6, rect.h - 6, VGA.black);
  }

  private drawFrame(g: Phaser.GameObjects.Graphics): void {
    const left = Math.round(this.px(0));
    const top = Math.round(this.py(0));
    const fieldW = Math.round(ARENA_W * this.projection.s);
    const fieldH = Math.round(ARENA_H * this.projection.s);
    const t = 4;
    pixelRect(g, left - t, top - t, fieldW + t * 2, t, COL.frameLight);
    pixelRect(g, left - t, top - t, t, fieldH + t * 2, COL.frameLight);
    pixelRect(g, left - t, top + fieldH, fieldW + t * 2, t, COL.frameDark);
    pixelRect(g, left + fieldW, top - t, t, fieldH + t * 2, COL.frameDark);
    pixelRect(g, left - t + 1, top - t + 1, fieldW + t * 2 - 2, 1, COL.frame);
  }

  /* --------------------------------- texts --------------------------------- */

  private drawTexts(): void {
    const level = this.session.level;

    const mission = this.missionRect();
    this.missionLabel?.setPosition(mission.x + 8, mission.y + 5);
    this.progressText?.setPosition(mission.x + mission.w - 8, mission.y + 5);
    this.windLabel?.setPosition(mission.x + 8, mission.y + 34);
    this.windText?.setPosition(mission.x + mission.w - 8, mission.y + 34);

    const wells = this.gaugeWells();
    this.gauges.forEach((gauge, i) => {
      const well = wells[i];
      if (!well) return;
      gauge.label.setPosition(well.x + 5, well.y + 3);
      gauge.value.setPosition(Math.round(well.x + well.w / 2), Math.round(well.y + well.h / 2 + 5));
    });

    const panel = this.panelRect();
    this.statusText?.setPosition(panel.x + 10, panel.y + panel.h - 15);

    const state = this.session.state;
    const warnVisible = !state.gameOver && state.warn && Math.floor(this.clockMs / 260) % 2 === 0;
    this.warnText
      ?.setText(state.warn)
      .setPosition(
        Math.round(this.px(ARENA_W / 2)),
        Math.round(this.py(ARENA_H * 0.3) + this.sc(4)),
      )
      .setAlpha(warnVisible ? 1 : 0);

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

  private phaseLabel(): string {
    const state = this.session.state;
    if (state.gameOver) return state.cleared ? "LANDED" : "CRASHED";
    if (state.phase === "takeoff") return "TAKEOFF";
    if (state.phase === "rollout") return "ROLLOUT";
    if (state.targetReached) return "LAND";
    if (state.phase === "approach") return "APPROACH";
    return "CRUISE";
  }

  private updateInstruments(): void {
    const state = this.session.state;
    const altitude = Math.max(0, Math.round(state.altitude));
    const speed = Math.max(0, Math.round(state.airspeed * 0.5));
    const vs = Math.round(state.verticalSpeed);
    const heading = ((Math.round((state.heading * 180) / Math.PI) % 360) + 360) % 360;
    const values = [
      String(altitude).padStart(3, "0"),
      String(speed).padStart(3, "0"),
      `${vs >= 0 ? "+" : "-"}${String(Math.abs(vs)).padStart(2, "0")}`,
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

    const bits = [
      this.phaseLabel(),
      state.gear ? "GEAR DOWN" : "GEAR UP",
      `FLAPS ${state.flaps}`,
      state.onGround && state.phase === "takeoff" && state.airspeed >= ROTATE_SPEED ? "ROTATE" : "",
      state.airspeed < stallSpeedFor(state.flaps) * 1.12 ? "SLOW" : "",
    ].filter(Boolean);
    if (state.phase === "approach" || state.targetReached) {
      bits.push(`RWY ${fmtDist(Math.max(0, target - state.distance))}`);
    }
    this.statusText?.setText(bits.join(" \u00b7 "));
  }

  /* --------------------------------- result -------------------------------- */

  private showResult(result: FlightResult): void {
    this.updateHud();
    const cleared = result.kind === "clear";
    const touchdown = this.session.state.touchdown;
    const rating = cleared
      ? touchdown > -180
        ? "Smooth landing!"
        : touchdown > -360
          ? "Firm landing."
          : "Hard landing, but down safe."
      : "";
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
        rating ? h("p", { text: `${rating} Touchdown ${Math.round(touchdown)} ft/s.` }) : null,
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
        "Left / Right or A / D bank and turn; Up / Down or W / S pull up or push down.",
        "F cycles flaps (0 - 1 - 2), G raises or lowers the gear, Space or B holds the brake on the ground.",
        "Space retries (or continues after a clear). R restarts. H opens this help.",
        "L opens the mission list. P pauses; Esc closes overlays.",
        "Mobile: the stick steers, the FLAP / GEAR / BRAKE buttons run the cockpit.",
      ]),
      section("Flying", [
        "On the runway, hold full power and pull up at rotation speed to lift off.",
        "Climbing bleeds speed, diving gains it. Below stall speed the nose drops and you sink.",
        "Birds only hit at your altitude - climb over or dive under them. Buildings are lethal when you fly below their roof.",
        "Clouds buffet the plane but will not down it.",
      ]),
      section("Landing", [
        "Once the target distance is reached the destination runway opens under you.",
        "Line up with the centreline, gear down, flaps 2, and keep the descent shallow.",
        "Touchdown needs a shallow vertical speed, a low airspeed and a level heading - then brake before the runway ends.",
      ]),
      section("Campaign rules", [
        "The campaign has 100 handcrafted levels; 101+ is the endless generator.",
        "A level clears only after a safe landing and a full stop. The time limit applies until the runway is reached.",
        "Progress saves automatically (gamespace.v2.flight-simulator). Clearing a level unlocks the next one.",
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
    this.shell.setChip(
      "time",
      state.targetReached
        ? "LAND"
        : `${Math.max(0, Math.ceil(level.timeLimitSec - state.elapsed))}s`,
    );
    this.updateInstruments();
  }
}

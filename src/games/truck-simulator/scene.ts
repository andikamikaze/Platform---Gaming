/*
 * Phaser view for Truck Simulator. All rules, physics and scoring live in
 * logic.ts/session.ts; this file draws the depot yard, traffic, cargo,
 * destination and truck, and turns keyboard and touch-pad input into driving.
 * HUD, pause and dialogs come from the shared GameShell.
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
  hardShadow,
  hex,
  integerScale,
  patternTexture,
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
  START_X,
  START_Y,
  mulberry32,
  type TrafficRect,
  type TruckInput,
  type TruckPose,
} from "./logic";
import { CAMPAIGN_LEVELS, levelLabel } from "./levels";
import { TruckSession, type TruckResult, formatTime } from "./session";

const C = cartridge("truck-simulator");
const BACKGROUND = C.fieldDeep;

/** Scene-local prop colours; the cartridge covers the game's identity. */
const ART = {
  asphalt: MIX.inkMuted,
  asphaltDeep: MIX.deepGray,
  dirt: MIX.brown,
  dirtDeep: MIX.deepOlive,
  paint: VGA.olive,
  paintBright: VGA.silver,
  traffic: VGA.maroon,
  trafficLight: MIX.brownLight,
  trafficDeep: MIX.deepMaroon,
  hazard: VGA.yellow,
  trailer: VGA.silver,
  trailerLight: VGA.white,
  trailerDark: MIX.inkMuted,
  stripe: C.accent,
  cab: VGA.blue,
  cabLight: VGA.cyan,
  cabDark: MIX.deepNavy,
  cabRoof: VGA.navy,
  glass: VGA.cyan,
  tire: VGA.black,
  hub: VGA.gray,
  headlight: VGA.yellow,
  taillight: VGA.red,
  beacon: VGA.yellow,
  cargo: MIX.brownLight,
  cargoLight: VGA.white,
  cargoDark: MIX.brown,
  cargoStrap: VGA.yellow,
  goal: VGA.lime,
  goalDeep: VGA.green,
  pad: MIX.deepGray,
  panel: VGA.silver,
  panelLight: VGA.white,
  panelDark: MIX.inkMuted,
  well: VGA.black,
  gauge: VGA.lime,
  gaugeWarn: VGA.yellow,
  gaugeDanger: VGA.red,
  gaugeDim: MIX.deepGray,
} as const;

/** 10x10 cargo crate: light top/left, dark bottom/right, yellow straps. */
const CRATE_ROWS = [
  "LLLLLLLLLL",
  "LBBBBBBBBD",
  "LBSSBBSSBD",
  "LBSSBBSSBD",
  "LBBBBBBBBD",
  "LBBBBBBBBD",
  "LBSSBBSSBD",
  "LBSSBBSSBD",
  "LBBBBBBBBD",
  "LDDDDDDDDD",
] as const;

const CRATE_PALETTE: Record<string, number> = {
  L: ART.cargoLight,
  B: ART.cargo,
  S: ART.cargoStrap,
  D: ART.cargoDark,
};

/** Chunky down arrow stamped in the drop pad. */
const GOAL_ARROW = [
  "...AAA...",
  "...AAA...",
  "...AAA...",
  "AAAAAAAAA",
  ".AAAAAAA.",
  "..AAAAA..",
  "...AAA...",
  "....A....",
] as const;

const HUD_INTERVAL_MS = 100;
/** Height of the in-canvas dashboard strip. */
const DASH_HEIGHT = 58;
const SHOULDER_X = 20;
const SHOULDER_Y = 26;

type Graphics = Phaser.GameObjects.Graphics;

interface WorldMetrics {
  originX: number;
  originY: number;
  scale: number;
}

interface ScenerySpot {
  x: number;
  y: number;
  kind: number;
}

/** Phaser view for truck-simulator; all rules live in logic.ts/session.ts. */
export class TruckSimulatorScene extends Phaser.Scene {
  readonly session: TruckSession;

  private readonly shell: GameShell;
  private world: Phaser.GameObjects.Container | null = null;
  private road: Phaser.GameObjects.TileSprite | null = null;
  private yardG: Graphics | null = null;
  private goalG: Graphics | null = null;
  private truckG: Graphics | null = null;
  private dashG: Graphics | null = null;
  private destinationLabel: Phaser.GameObjects.Text | null = null;
  private cargoLabel: Phaser.GameObjects.Text | null = null;
  private readonly dashLabels: Phaser.GameObjects.Text[] = [];
  private readonly dashValues: Phaser.GameObjects.Text[] = [];

  private metrics: WorldMetrics = { originX: 0, originY: 0, scale: 1 };
  private dashRect = { x: 0, y: 0, w: 0, h: 0 };
  private shownLevel = -1;
  private clockMs = 0;

  private readonly keys = new Set<string>();
  private padVisible = false;
  private hudAccumulator = 0;

  constructor(shell: GameShell) {
    super("truck-simulator");
    this.shell = shell;
    this.session = new TruckSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.showResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.world = this.add.container(0, 0);
    this.road = this.add
      .tileSprite(
        0,
        0,
        ARENA_W,
        ARENA_H,
        patternTexture(this, "truck-asphalt", ART.asphalt, ART.asphaltDeep, DITHER.check25, 4),
      )
      .setOrigin(0, 0);
    this.yardG = this.add.graphics();
    this.goalG = this.add.graphics();
    this.truckG = this.add.graphics();

    this.destinationLabel = this.add
      .text(0, 0, "DROP", pixelTextStyle(12, hex(ART.goal), { bold: true }))
      .setOrigin(0.5, 1)
      .setShadow(1, 1, hex(VGA.black), 0, true, true);
    this.cargoLabel = this.add
      .text(0, 0, "CARGO", pixelTextStyle(12, hex(ART.cargoStrap), { bold: true }))
      .setOrigin(0.5, 1)
      .setShadow(1, 1, hex(VGA.black), 0, true, true);

    const world = this.world;
    if (world) world.add([this.road, this.yardG, this.goalG, this.truckG]);

    this.dashG = this.add.graphics();
    for (let i = 0; i < 3; i += 1) {
      this.dashLabels.push(this.add.text(0, 0, "", pixelTextStyle(12, hex(VGA.silver), { bold: true })));
      this.dashValues.push(this.add.text(0, 0, "", pixelTextStyle(16, hex(ART.gauge), { bold: true })));
    }

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);

    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.updateHud();
    this.showIntro();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.keyboard?.off("keydown", this.onKeyDown, this);
      this.input.keyboard?.off("keyup", this.onKeyUp, this);
      this.shell.hideDialog("intro");
      this.shell.hideDialog("result");
      this.shell.hideDialog("help");
    });
  }

  update(_time: number, delta: number): void {
    this.clockMs += delta;
    const dt = Math.min(0.1, delta / 1000);
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    if (!frozen) this.session.advance(dt, this.inputState());
    this.render();
    this.hudAccumulator += delta;
    if (this.hudAccumulator >= HUD_INTERVAL_MS) {
      this.hudAccumulator = 0;
      this.updateHud();
    }
  }

  /* -------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    this.keys.clear();
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.closeDialogs();
    this.session.restart();
    this.updateHud();
  }

  nextLevel(): void {
    this.closeDialogs();
    this.session.next();
    this.updateHud();
  }

  toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    if (this.shell.isDialogOpen("result")) return;
    this.shell.showDialog("help", {
      title: "How to play - Truck Simulator",
      wide: true,
      body: this.helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  /* ---------------------------------- input ---------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.onKeyDown, this);
    this.input.keyboard?.on("keyup", this.onKeyUp, this);
  }

  private onKeyDown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    this.keys.add(event.code);
    if (event.code.startsWith("Arrow")) event.preventDefault();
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
      case "Space":
      case "Enter":
        event.preventDefault();
        this.actPrimary();
        break;
      default:
        break;
    }
  }

  private onKeyUp(event: KeyboardEvent): void {
    this.keys.delete(event.code);
  }

  private inputState(): TruckInput {
    return {
      up: this.keys.has("ArrowUp") || this.keys.has("KeyW") || this.shell.isControlDown(0, "up"),
      down: this.keys.has("ArrowDown") || this.keys.has("KeyS") || this.shell.isControlDown(0, "down"),
      left: this.keys.has("ArrowLeft") || this.keys.has("KeyA") || this.shell.isControlDown(0, "left"),
      right: this.keys.has("ArrowRight") || this.keys.has("KeyD") || this.shell.isControlDown(0, "right"),
    };
  }

  private actPrimary(): void {
    if (this.shell.isPaused()) return;
    if (this.shell.isDialogOpen("help")) return;
    if (this.shell.isDialogOpen("intro")) {
      this.shell.hideDialog("intro");
      this.session.start();
      return;
    }
    if (this.shell.isDialogOpen("result")) {
      if (this.session.phase === "won") this.nextLevel();
      else this.restartLevel();
      return;
    }
    if (this.shell.isDialogOpen()) return;
    if (this.session.phase === "intro") this.session.start();
    else if (this.session.phase === "won") this.nextLevel();
    else if (this.session.phase === "lost") this.restartLevel();
  }

  private closeDialogs(): void {
    this.shell.hideDialog("intro");
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
  }

  /* ---------------------------------- layout --------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const margin = 8;
    const padReserve = this.padVisible ? Math.min(120, height * 0.2) : 0;
    const dashH = height >= 300 ? DASH_HEIGHT : 0;
    const availableW = Math.max(120, width - margin * 2);
    const availableH = Math.max(160, height - margin * 2 - padReserve - dashH - (dashH > 0 ? 8 : 0));
    const scale = Math.max(
      0.15,
      Math.min(3, integerScale(Math.min(availableW / ARENA_W, availableH / ARENA_H))),
    );
    this.metrics = {
      originX: (width - ARENA_W * scale) / 2,
      originY: margin + Math.max(0, (availableH - ARENA_H * scale) / 2),
      scale,
    };
    this.world?.setPosition(this.metrics.originX, this.metrics.originY);
    this.world?.setScale(scale);

    const dashW = Math.min(availableW, 620);
    this.dashRect = {
      x: Math.round((width - dashW) / 2),
      y: Math.round(height - padReserve - margin - dashH),
      w: Math.round(dashW),
      h: dashH,
    };
  }

  /* -------------------------------- rendering -------------------------------- */

  private render(): void {
    this.syncYard();
    this.drawGoalAndCargo();
    this.drawTruck();
    this.syncLabels();
    this.drawDashboard();
  }

  /** The yard is static per level: rebuild only when the level changes. */
  private syncYard(): void {
    const id = this.session.level.id;
    if (id === this.shownLevel) return;
    this.shownLevel = id;
    this.drawYard();
  }

  private drawYard(): void {
    const g = this.yardG;
    if (!g) return;
    g.clear();

    /* Dirt shoulders as VGA dither bands over the asphalt tile. */
    ditherFill(g, 0, 0, ARENA_W, SHOULDER_Y, ART.dirt, ART.dirtDeep, DITHER.check50, 4);
    ditherFill(g, 0, ARENA_H - SHOULDER_Y, ARENA_W, SHOULDER_Y, ART.dirt, ART.dirtDeep, DITHER.check50, 4);
    ditherFill(g, 0, SHOULDER_Y, SHOULDER_X, ARENA_H - SHOULDER_Y * 2, ART.dirt, ART.dirtDeep, DITHER.check50, 4);
    ditherFill(
      g,
      ARENA_W - SHOULDER_X,
      SHOULDER_Y,
      SHOULDER_X,
      ARENA_H - SHOULDER_Y * 2,
      ART.dirt,
      ART.dirtDeep,
      DITHER.check50,
      4,
    );

    /* Torn shoulder edge: a sparse dirt step back onto the asphalt. */
    ditherFill(g, SHOULDER_X, SHOULDER_Y, ARENA_W - SHOULDER_X * 2, 4, ART.asphalt, ART.dirt, DITHER.check25, 2);
    ditherFill(
      g,
      SHOULDER_X,
      ARENA_H - SHOULDER_Y - 4,
      ARENA_W - SHOULDER_X * 2,
      4,
      ART.asphalt,
      ART.dirt,
      DITHER.check25,
      2,
    );

    /* Lot boundary. */
    pixelRect(g, SHOULDER_X, SHOULDER_Y, ARENA_W - SHOULDER_X * 2, 2, ART.asphaltDeep);
    pixelRect(g, SHOULDER_X, ARENA_H - SHOULDER_Y - 2, ARENA_W - SHOULDER_X * 2, 2, ART.asphaltDeep);

    /* Painted centre cross, faded like old depot paint. */
    for (let x = 48; x < ARENA_W - 48; x += 72) {
      pixelRect(g, x, Math.round(ARENA_H / 2) - 2, 40, 4, ART.paint);
    }
    for (let y = 48; y < ARENA_H - 48; y += 72) {
      pixelRect(g, Math.round(ARENA_W / 2) - 2, y, 4, 40, ART.paint);
    }

    /* Bay ticks along the shoulders. */
    for (let x = 64; x < ARENA_W - 64; x += 80) {
      pixelRect(g, x, SHOULDER_Y + 10, 2, 12, ART.paintBright);
      pixelRect(g, x, ARENA_H - SHOULDER_Y - 22, 2, 12, ART.paintBright);
    }

    this.paintBay(g, START_X, START_Y);
    this.drawWear(g);
    for (const r of this.session.level.traffic) this.drawTraffic(g, r);
    this.drawScenery(g);

    /* Raised silver frame around the sunken lot. */
    bevelRect(g, 0, 0, ARENA_W, ARENA_H, {
      raised: true,
      light: ART.trailerLight,
      dark: ART.panelDark,
      thickness: 3,
    });
  }

  /** Dashed spawn bay painted around the truck's start point. */
  private paintBay(g: Graphics, cx: number, cy: number): void {
    const x = cx - 40;
    const y = cy - 32;
    const w = 80;
    const hh = 64;
    for (let i = 0; i < w; i += 12) {
      pixelRect(g, x + i, y, 6, 2, ART.paintBright);
      pixelRect(g, x + i, y + hh - 2, 6, 2, ART.paintBright);
    }
    for (let i = 0; i < hh; i += 12) {
      pixelRect(g, x, y + i, 2, 6, ART.paintBright);
      pixelRect(g, x + w - 2, y + i, 2, 6, ART.paintBright);
    }
  }

  /** Oil stains, patches and cracks scattered with a level-seeded RNG. */
  private drawWear(g: Graphics): void {
    const rng = mulberry32(0x9e37 + this.session.level.id * 131);
    for (let i = 0; i < 7; i += 1) {
      const x = Math.round(60 + rng() * (ARENA_W - 120));
      const y = Math.round(60 + rng() * (ARENA_H - 120));
      const rx = 12 + Math.floor(rng() * 12);
      const ry = 5 + Math.floor(rng() * 4);
      if (this.blocked(x, y, 30)) continue;
      pixelEllipse(g, x, y, rx, ry, ART.asphaltDeep);
      pixelEllipse(g, x + 2, y - 1, Math.max(4, rx - 5), Math.max(2, ry - 2), MIX.night);
    }
    for (let i = 0; i < 4; i += 1) {
      let x = Math.round(80 + rng() * (ARENA_W - 160));
      let y = Math.round(80 + rng() * (ARENA_H - 160));
      if (this.blocked(x, y, 24)) continue;
      for (let step = 0; step < 4; step += 1) {
        const nx = Math.round(x + (rng() - 0.5) * 34);
        const ny = Math.round(y + (rng() - 0.5) * 34);
        pixelLine(g, x, y, nx, ny, ART.asphaltDeep, 2);
        x = nx;
        y = ny;
      }
    }
  }

  /** True when a prop at (x, y) would sit on traffic, cargo, the drop pad or the spawn. */
  private blocked(x: number, y: number, pad: number): boolean {
    for (const r of this.session.level.traffic) {
      if (x > r.x - pad && x < r.x + r.w + pad && y > r.y - pad && y < r.y + r.h + pad) return true;
    }
    for (const job of this.session.level.jobs) {
      if (Math.hypot(x - job.cargo.x, y - job.cargo.y) < 50 + pad) return true;
      if (Math.hypot(x - job.drop.x, y - job.drop.y) < 60 + pad) return true;
    }
    return Math.hypot(x - START_X, y - START_Y) < 62 + pad;
  }

  /* --------------------------------- traffic --------------------------------- */

  private drawTraffic(g: Graphics, r: TrafficRect): void {
    const x = Math.round(r.x);
    const y = Math.round(r.y);
    const w = Math.round(r.w);
    const hh = Math.round(r.h);
    if (w < 6 || hh < 6) return;
    const horiz = w >= hh;

    pixelRect(g, x + 4, y + 4, w, hh, MIX.deepGray);
    bevelRect(g, x, y, w, hh, {
      fill: ART.traffic,
      light: ART.trafficLight,
      dark: VGA.black,
      thickness: 2,
    });

    const ix = x + 4;
    const iy = y + 4;
    const iw = w - 8;
    const ih = hh - 8;
    if (iw <= 2 || ih <= 2) return;

    /* Shaded lower half in a discrete dither step. */
    ditherFill(
      g,
      ix,
      iy + Math.floor(ih / 2),
      iw,
      Math.ceil(ih / 2),
      ART.traffic,
      ART.trafficDeep,
      DITHER.check25,
      2,
    );

    /* Corrugated ribs along the long axis. */
    if (horiz) {
      for (let rx = ix + 8; rx < ix + iw - 4; rx += 16) {
        pixelRect(g, rx, iy, 2, ih, ART.trafficDeep);
      }
    } else {
      for (let ry = iy + 8; ry < iy + ih - 4; ry += 16) {
        pixelRect(g, ix, ry, iw, 2, ART.trafficDeep);
      }
    }

    /* Yellow latch bar and corner castings. */
    if (horiz) {
      pixelRect(g, ix + iw - 6, iy + 2, 3, ih - 4, ART.hazard);
    } else {
      pixelRect(g, ix + 2, iy + ih - 6, iw - 4, 3, ART.hazard);
    }
    pixelRect(g, x + 2, y + 2, 3, 3, ART.trafficLight);
    pixelRect(g, x + w - 5, y + 2, 3, 3, ART.trafficLight);
    pixelRect(g, x + 2, y + hh - 5, 3, 3, ART.trafficLight);
    pixelRect(g, x + w - 5, y + hh - 5, 3, 3, ART.trafficLight);
  }

  /* -------------------------------- scenery ---------------------------------- */

  private drawScenery(g: Graphics): void {
    const rng = mulberry32(0x51ce + this.session.level.id * 977);
    const spots: ScenerySpot[] = [];
    for (let i = 0; i < 22; i += 1) {
      const side = Math.floor(rng() * 3);
      let x: number;
      let y: number;
      if (side === 0) {
        x = 40 + rng() * (ARENA_W - 80);
        y = ARENA_H - 8;
      } else if (side === 1) {
        x = 14;
        y = 40 + rng() * (ARENA_H - 80);
      } else {
        x = ARENA_W - 14;
        y = 40 + rng() * (ARENA_H - 80);
      }
      x = Math.round(x);
      y = Math.round(y);
      const kind = Math.floor(rng() * 5);
      if (this.blocked(x, y, 26)) continue;
      if (spots.some((spot) => Math.hypot(spot.x - x, spot.y - y) < 34)) continue;
      spots.push({ x, y, kind });
      if (spots.length >= 12) break;
    }
    for (const spot of spots) this.drawProp(g, spot);
  }

  private drawProp(g: Graphics, spot: ScenerySpot): void {
    switch (spot.kind) {
      case 0:
        this.drawCone(g, spot.x, spot.y);
        break;
      case 1:
        this.drawBarrel(g, spot.x, spot.y);
        break;
      case 2:
        this.drawBush(g, spot.x, spot.y);
        break;
      case 3:
        this.drawSign(g, spot.x, spot.y);
        break;
      default:
        this.drawTire(g, spot.x, spot.y);
        break;
    }
  }

  private drawCone(g: Graphics, x: number, y: number): void {
    pixelRect(g, x - 5, y - 2, 10, 3, VGA.black);
    for (let row = 0; row < 9; row += 1) {
      const half = Math.floor(row / 2) + 1;
      pixelRect(g, x - half, y - 3 - row, half * 2 + 1, 1, row === 4 || row === 5 ? VGA.white : VGA.red);
    }
  }

  private drawBarrel(g: Graphics, x: number, y: number): void {
    pixelEllipse(g, x, y - 6, 6, 6, ART.traffic);
    pixelRect(g, x - 6, y - 10, 12, 3, ART.trailerLight);
    pixelRect(g, x - 6, y - 5, 12, 2, ART.trafficDeep);
    pixelEllipse(g, x, y - 12, 6, 2, ART.trafficLight);
  }

  private drawBush(g: Graphics, x: number, y: number): void {
    pixelRect(g, x - 1, y - 4, 2, 4, ART.cargoDark);
    pixelEllipse(g, x, y - 5, 8, 5, VGA.green);
    pixelEllipse(g, x - 4, y - 9, 6, 5, MIX.deepGreen);
    pixelEllipse(g, x + 4, y - 9, 6, 5, VGA.green);
    pixelEllipse(g, x, y - 12, 5, 4, VGA.lime);
  }

  private drawSign(g: Graphics, x: number, y: number): void {
    pixelRect(g, x - 1, y - 10, 2, 10, ART.cargoDark);
    pixelRect(g, x - 6, y - 19, 12, 9, VGA.yellow);
    pixelRect(g, x - 5, y - 18, 10, 7, ART.paint);
    pixelRect(g, x - 1, y - 17, 2, 4, VGA.black);
    pixelRect(g, x - 1, y - 12, 2, 1, VGA.black);
  }

  private drawTire(g: Graphics, x: number, y: number): void {
    pixelEllipse(g, x, y - 4, 7, 4, VGA.black);
    pixelEllipse(g, x, y - 4, 3, 2, ART.hub);
  }

  /* ---------------------------- goal and cargo ------------------------------- */

  private bracket(
    g: Graphics,
    cx: number,
    cy: number,
    halfW: number,
    halfH: number,
    len: number,
    color: number,
  ): void {
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        const x = cx + sx * halfW - (sx > 0 ? len : 0);
        const y = cy + sy * halfH - (sy > 0 ? len : 0);
        pixelRect(g, x, y, len, 2, color);
        pixelRect(g, x, y, 2, len, color);
      }
    }
  }

  private drawGoalAndCargo(): void {
    const g = this.goalG;
    if (!g) return;
    g.clear();
    const st = this.session.state;
    const blink = Math.floor(this.clockMs / 320) % 2 === 0;

    /* Destination: painted drop pad with a blinking beacon. */
    const dx = Math.round(st.destination.x);
    const dy = Math.round(st.destination.y);
    pixelEllipse(g, dx, dy, 54, 54, ART.pad);
    pixelEllipseOutline(g, dx, dy, 54, 54, VGA.black, 2);
    ditherEllipse(g, dx, dy, 48, 48, ART.goalDeep, { cellX: 4, cellY: 4 });
    pixelEllipseOutline(g, dx, dy, 48, 48, ART.goalDeep, 2);
    pixelEllipseOutline(g, dx, dy, 40, 40, blink ? ART.goal : VGA.green, 2);
    this.bracket(g, dx, dy, 58, 58, 12, blink ? VGA.white : ART.goal);
    stampSprite(g, GOAL_ARROW, { A: blink ? VGA.white : ART.goal }, dx, dy + 2, 4);

    /* Cargo crate with a stepped bob; hidden once it is on the truck. */
    if (st.cargo.collected) return;
    const bob = Math.floor(this.clockMs / 260) % 2;
    const cx = Math.round(st.cargo.x);
    const cy = Math.round(st.cargo.y) - bob;
    pixelEllipse(g, cx + 2, cy + 16, 16, 5, ART.pad);
    stampSprite(g, CRATE_ROWS, CRATE_PALETTE, cx, cy, 3);
    this.bracket(g, cx, cy, 19, 19, 8, blink ? VGA.white : ART.cargoStrap);
  }

  /* ---------------------------------- truck ---------------------------------- */

  private worldPoint(pose: TruckPose, lx: number, ly: number): [number, number] {
    const cos = Math.cos(pose.angle);
    const sin = Math.sin(pose.angle);
    return [pose.x + lx * cos - ly * sin, pose.y + lx * sin + ly * cos];
  }

  private localCorners(
    pose: TruckPose,
    lx: number,
    ly: number,
    w: number,
    hh: number,
  ): Array<[number, number]> {
    return [
      this.worldPoint(pose, lx, ly),
      this.worldPoint(pose, lx + w, ly),
      this.worldPoint(pose, lx + w, ly + hh),
      this.worldPoint(pose, lx, ly + hh),
    ];
  }

  private drawTruck(): void {
    const g = this.truckG;
    if (!g) return;
    g.clear();
    const st = this.session.state;
    const pose = st.truck;
    const shadow: TruckPose = { x: pose.x + 4, y: pose.y + 4, angle: pose.angle, speed: pose.speed };
    const block = (
      p: TruckPose,
      lx: number,
      ly: number,
      w: number,
      hh: number,
      color: number,
    ): void => {
      fillPolygon(g, this.localCorners(p, lx, ly, w, hh), color);
    };

    /* Ground shadow, then the headlight wedge. */
    block(shadow, -32, -18, 62, 38, MIX.deepGray);
    block(shadow, 10, -18, 24, 38, MIX.deepGray);

    const p = (lx: number, ly: number): [number, number] => {
      const [x, y] = this.worldPoint(pose, lx, ly);
      return [Math.max(0, Math.min(ARENA_W, x)), Math.max(0, Math.min(ARENA_H, y))];
    };
    ditherPolygon(g, [p(28, -10), p(28, 10), p(78, 26), p(78, -26)], ART.headlight, {
      rowStep: 8,
      period: 10,
      duty: 2,
    });

    /* Wheels with hubs. */
    for (const wx of [-26, -14, 10, 22]) {
      block(pose, wx, -21, 10, 6, ART.tire);
      block(pose, wx, 15, 10, 6, ART.tire);
      block(pose, wx + 2, -20, 4, 3, ART.hub);
      block(pose, wx + 2, 17, 4, 3, ART.hub);
    }

    /* Trailer: silver box with a livery stripe and corrugated ribs. */
    block(pose, -30, -16, 40, 32, ART.trailer);
    block(pose, -30, -16, 40, 3, ART.trailerLight);
    block(pose, -30, -16, 3, 32, ART.trailerLight);
    block(pose, -30, 13, 40, 3, ART.trailerDark);
    block(pose, 7, -16, 3, 32, ART.trailerDark);
    for (let rx = -24; rx <= 0; rx += 8) block(pose, rx, -12, 2, 24, ART.trailerDark);
    block(pose, -30, -3, 40, 6, ART.stripe);
    block(pose, -30, -3, 40, 2, VGA.white);

    /* Loaded crate rides on the trailer. */
    if (st.cargo.collected) {
      block(pose, -24, -9, 16, 18, ART.cargo);
      block(pose, -24, -9, 16, 2, ART.cargoLight);
      block(pose, -24, 7, 16, 2, ART.cargoDark);
      block(pose, -17, -9, 3, 18, ART.cargoStrap);
    }

    /* Cab: blue block, navy roof, cyan glass, bevel edges. */
    block(pose, 10, -16, 21, 32, ART.cab);
    block(pose, 10, -16, 21, 3, ART.cabLight);
    block(pose, 10, -16, 3, 32, ART.cabLight);
    block(pose, 10, 13, 21, 3, ART.cabDark);
    block(pose, 28, -16, 3, 32, ART.cabDark);
    block(pose, 13, -13, 9, 26, ART.cabRoof);
    block(pose, 23, -12, 4, 24, ART.glass);
    block(pose, 23, -12, 4, 3, VGA.white);
    block(pose, 14, -13, 8, 3, ART.glass);
    block(pose, 14, 10, 8, 3, ART.glass);

    /* Front bumper, headlights and marker lamps. */
    block(pose, 31, -14, 2, 28, ART.cabDark);
    block(pose, 31, -12, 3, 5, ART.headlight);
    block(pose, 31, 7, 3, 5, ART.headlight);
    for (const mx of [14, 19, 24]) {
      block(pose, mx, -14, 2, 2, ART.beacon);
      block(pose, mx, 12, 2, 2, ART.beacon);
    }

    /* Tail lamps and exhaust. */
    block(pose, -32, -13, 2, 5, ART.taillight);
    block(pose, -32, 8, 2, 5, ART.taillight);
    block(pose, 6, -19, 2, 4, VGA.gray);

    /* Exhaust puff while rolling. */
    if (Math.abs(pose.speed) > 150) {
      const [ex, ey] = this.worldPoint(pose, 4, -22);
      const phase = Math.floor(this.clockMs / 140) % 2;
      ditherEllipse(g, Math.round(ex), Math.round(ey), 7 + phase * 2, 4, MIX.brownLight, {
        cellX: 2,
        cellY: 2,
      });
    }
  }

  /* --------------------------------- labels ---------------------------------- */

  private syncLabels(): void {
    const st = this.session.state;
    const { originX, originY, scale } = this.metrics;
    const dx = Math.round(originX + st.destination.x * scale);
    const dy = Math.round(originY + st.destination.y * scale - (54 * scale + 8));
    this.destinationLabel?.setPosition(dx, dy);
    const cx = Math.round(originX + st.cargo.x * scale);
    const cy = Math.round(originY + st.cargo.y * scale - (18 * scale + 8));
    this.cargoLabel?.setPosition(cx, cy).setVisible(!st.cargo.collected);
  }

  /* -------------------------------- dashboard -------------------------------- */

  private drawDashboard(): void {
    const g = this.dashG;
    if (!g) return;
    g.clear();
    const { x, y, w, h } = this.dashRect;
    const st = this.session.state;
    const level = this.session.level;
    const visible = h > 0;
    for (const text of this.dashLabels) text.setVisible(visible);
    for (const text of this.dashValues) text.setVisible(visible);
    if (!visible) return;

    hardShadow(g, x, y, w, h, 2);
    bevelRect(g, x, y, w, h, {
      fill: ART.panel,
      light: ART.panelLight,
      dark: ART.panelDark,
      thickness: 2,
    });

    const pad = 6;
    const gap = 6;
    const wellW = Math.floor((w - pad * 2 - gap * 2) / 3);
    const wellH = h - pad * 2;
    const speedK = Math.min(
      1,
      Math.abs(st.truck.speed) / Math.max(1, 350 * (level.speedMul || 1)),
    );
    const timeK = level.timeLimitSec > 0 ? Math.max(0, st.timeLeftSec / level.timeLimitSec) : 0;
    const timeColor =
      st.timeLeftSec <= 10 ? ART.gaugeDanger : timeK <= 0.33 ? ART.gaugeWarn : ART.gauge;
    const values = [
      String(Math.round(Math.abs(st.truck.speed))).padStart(3, "0"),
      `${st.delivered}/${this.session.target}`,
      formatTime(st.timeLeftSec),
    ];
    const colors = [ART.gauge, ART.gaugeWarn, timeColor];

    for (let i = 0; i < 3; i += 1) {
      const wx = x + pad + i * (wellW + gap);
      const wy = y + pad;
      wellRect(g, wx, wy, wellW, wellH, ART.well, {
        light: ART.panelLight,
        dark: ART.panelDark,
      });
      const label = this.dashLabels[i];
      const value = this.dashValues[i];
      label?.setText(["SPEED", "CARGO", "TIME"][i] ?? "").setPosition(wx + 6, wy + 3);
      value
        ?.setText(values[i] ?? "")
        .setColor(hex(colors[i] ?? ART.gauge))
        .setPosition(wx + 6, wy + 17);
      const barX = wx + 6;
      const barY = wy + wellH - 7;
      const barW = wellW - 12;
      if (i === 0) this.drawMeter(g, barX, barY, barW, 10, speedK, ART.gauge);
      else if (i === 1) this.drawPips(g, barX, barY, barW, Math.max(1, this.session.target), st.delivered, ART.gaugeWarn);
      else this.drawMeter(g, barX, barY, barW, 10, timeK, timeColor);
    }
  }

  /** Segmented gauge, like a row of blocky VGA LEDs. */
  private drawMeter(
    g: Graphics,
    x: number,
    y: number,
    w: number,
    segments: number,
    k: number,
    color: number,
  ): void {
    const gap = 2;
    const segW = Math.max(2, Math.floor((w - (segments - 1) * gap) / segments));
    const lit = Math.round(Math.max(0, Math.min(1, k)) * segments);
    for (let i = 0; i < segments; i += 1) {
      pixelRect(g, x + i * (segW + gap), y, segW, 4, i < lit ? color : ART.gaugeDim);
    }
  }

  /** One pip per cargo delivery. */
  private drawPips(
    g: Graphics,
    x: number,
    y: number,
    w: number,
    total: number,
    filled: number,
    color: number,
  ): void {
    const count = Math.min(8, Math.max(1, total));
    const gap = 2;
    const pipW = Math.max(3, Math.floor((w - (count - 1) * gap) / count));
    for (let i = 0; i < count; i += 1) {
      pixelRect(g, x + i * (pipW + gap), y, pipW, 4, i < filled ? color : ART.gaugeDim);
    }
  }

  /* -------------------------------- dialogs ---------------------------------- */

  private showIntro(): void {
    const session = this.session;
    const level = session.level;
    const body = h(
      "div",
      {},
      h(
        "p",
        {},
        h("b", { text: `${session.endless ? `Endless ${session.levelIndex}` : `Level ${session.levelIndex}/${CAMPAIGN_LEVELS}`} - ${level.name}` }),
      ),
      h(
        "p",
        {},
        "Deliver ",
        h("b", { text: String(level.target.deliveries) }),
        " cargo to the green destination before the timer runs out.",
      ),
      h("p", {}, "Time limit: ", h("b", { text: `${level.timeLimitSec} seconds` })),
      h("p", {}, "The dashboard tracks speed, cargo and time; the green pad is the drop zone."),
      level.note ? h("p", { text: level.note }) : null,
    );
    this.shell.showDialog("intro", {
      title: "Truck Simulator",
      body,
      actions: [
        {
          label: "Start level",
          variant: "primary",
          onClick: () => {
            session.start();
            this.updateHud();
          },
        },
        { label: "How to play", close: false, onClick: () => this.toggleHelp() },
      ],
    });
  }

  private showResult(result: TruckResult): void {
    this.updateHud();
    const title = result.won ? "Level complete!" : "Time up";
    const reason = result.won
      ? "All cargo was delivered."
      : "Not all cargo was delivered before the timer ran out.";
    const note = result.won
      ? result.campaignComplete
        ? "Level 100 cleared! Endless 101+ unlocked."
        : `Level ${result.level + 1} unlocked.`
      : "Try a cleaner route.";

    const actions: DialogAction[] = [];
    if (result.won) {
      actions.push({ label: "Replay", onClick: () => this.restartLevel() });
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
      body: h(
        "div",
        {},
        h("p", { text: `${result.name}: ${reason}` }),
        h("p", { text: `Cargo ${result.delivered}/${result.target} - Score ${result.score} - Best ${result.bestScore}` }),
        h("p", { text: note }),
      ),
      actions,
    });
  }

  private helpBody(): HTMLElement {
    const section = (title: string, items: string[]): HTMLElement =>
      h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

    return h(
      "div",
      {},
      section("Goal", [
        "Drive the truck to the cargo crate (amber box) to pick it up, then bring it to the green destination circle.",
        "Deliver every cargo on the level before the time limit runs out. The campaign has 100 handcrafted levels; 101+ is the endless generator.",
      ]),
      section("Controls", [
        "W / Up accelerates, S / Down brakes and reverses, A / D or Left / Right steers.",
        "The truck has inertia: start turning early and release the throttle before the destination.",
        "Space / Enter starts a level, H opens help, P pauses and R restarts. The touch pad mirrors the same controls.",
      ]),
      section("Traffic & time", [
        "Static trailers and containers block the road: find a gap and do not ram them.",
        "Collisions kill your speed. Every level has a time limit; unfinished cargo at zero means failure.",
      ]),
    );
  }

  /* ----------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip("level", levelLabel(session.levelIndex));
    this.shell.setChip("score", String(session.state.score));
    this.shell.setChip("best", String(session.bestScore));
    this.shell.setChip("cargo", `${session.state.delivered}/${session.target}`);
    this.shell.setChip("time", formatTime(session.state.timeLeftSec));
  }
}

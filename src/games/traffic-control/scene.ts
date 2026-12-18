/*
 * Phaser view for Traffic Control: an operations board. Rules and the
 * simulation live in logic.ts/session.ts; this file only draws the board
 * through the shared pixel kit (roads as pixel lines, a sunken junction,
 * shape-coded signals, stamped cars) and forwards input.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  ditherFill,
  hex,
  patternTexture,
  pixelEllipse,
  pixelEllipseOutline,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  snapToPalette,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import {
  CAR_COLORS,
  CAR_LEN,
  CAR_W,
  MAX_PREDEFINED,
  THEMES,
  VIEW_H,
  VIEW_W,
  demandStars,
  lanesFor,
  longestQueue,
  mulberry32,
  type Car,
  type LaneKey,
  type TrafficMap,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { TrafficSession, type TrafficResult } from "./session";

const C = cartridge("traffic-control");

/* ------------------------------- VGA roles ------------------------------- */

/** Plotting-table field: the cartridge's night surface, dithered. */
const BOARD = C.field;
const BOARD_DEEP = C.fieldDeep;
/** Raised city blocks and the signal housings. */
const PANEL = C.surface;
const PANEL_DEEP = C.surfaceDeep;
/** Asphalt is the lit operating surface; blocks stay darker around it. */
const ASPHALT = VGA.gray;
const ASPHALT_DEEP = MIX.inkMuted;
const INK = VGA.black;
const PAPER = VGA.white;
const CURB = VGA.silver;
/** Selection reticle and hint flash. */
const SELECT = C.accent;

/** Theme faces kept inside the VGA set: paper, mint, sand, slate. */
const THEME_STEPS = [
  { build: VGA.silver, tree: VGA.green },
  { build: VGA.lime, tree: VGA.lime },
  { build: VGA.yellow, tree: VGA.olive },
  { build: MIX.silverLight, tree: VGA.teal },
] as const;

/** Stable decoration seed for the blocks (independent of the car stream). */
const BLOCK_SEED = 5352252;

type SignalPhase = "go" | "wait" | "stop";

interface CarNode {
  container: Phaser.GameObjects.Container;
  glow: Phaser.GameObjects.Graphics;
  runner: boolean;
}

export interface TrafficSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

/* -------------------------------- sprites -------------------------------- */

/** 9x17 top-down car pointing down; stamped at 2x into an 18x34 body. */
const CAR_ROWS = [
  "..KKKKK..",
  ".KBBBBBK.",
  "TKBBBBBKT",
  "TKBBBBBKT",
  ".KBWWWBK.",
  ".KBWWWBK.",
  ".KBBBBBK.",
  ".KBBBBBK.",
  ".KBWWWBK.",
  ".KBBBBBK.",
  ".KBBBBBK.",
  "TKBBBBBKT",
  "TKBBBBBKT",
  ".KBBBBBK.",
  ".KBBBBBK.",
  ".KBBBBBK.",
  "..KKKKK..",
] as const;

function transposeRows(rows: readonly string[]): string[] {
  const width = Math.max(0, ...rows.map((row) => row.length));
  return Array.from({ length: width }, (_, x) => rows.map((row) => row[x] ?? ".").join(""));
}

/** Same car rotated for the horizontal lanes. */
const CAR_ROWS_H = transposeRows(CAR_ROWS);

const TREE_ROWS = ["..G..", ".GGG.", "GGGGG", ".GGG.", "..T.."] as const;

/* ------------------------------- primitives ------------------------------- */

/** Dashed / dotted bar: the phase reads as density, not colour alone. */
function signalBar(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  width: number,
  height: number,
  color: number,
  phase: SignalPhase,
): void {
  const px = Math.round(x);
  const py = Math.round(y);
  const w = Math.round(width);
  const h = Math.round(height);
  if (w <= 0 || h <= 0) return;
  const vertical = h > w;
  const span = vertical ? h : w;
  const step = 8;
  const duty = phase === "go" ? step : phase === "wait" ? 4 : 2;
  for (let d = 0; d < span; d += step) {
    const run = Math.min(duty, span - d);
    if (vertical) pixelRect(g, px, py + d, w, run, color);
    else pixelRect(g, px + d, py, run, h, color);
  }
}

function checkerRect(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  width: number,
  height: number,
  color: number,
  cell = 4,
): void {
  for (let yy = 0; yy < height; yy += cell) {
    for (let xx = 0; xx < width; xx += cell) {
      if (((Math.floor(xx / cell) + Math.floor(yy / cell)) & 1) !== 0) continue;
      pixelRect(g, x + xx, y + yy, Math.min(cell, width - xx), Math.min(cell, height - yy), color);
    }
  }
}

/** Axis arrow: orientation = approach axis, fill = solid / dithered. */
function signalArrow(
  g: Phaser.GameObjects.Graphics,
  cx: number,
  cy: number,
  axis: "v" | "h",
  color: number,
  checked: boolean,
  hole = PANEL_DEEP,
): void {
  const x = Math.round(cx);
  const y = Math.round(cy);
  const parts: ReadonlyArray<readonly [number, number, number, number]> =
    axis === "v"
      ? [
          [x - 2, y - 8, 4, 10],
          [x - 5, y + 2, 10, 2],
          [x - 3, y + 4, 6, 2],
          [x - 1, y + 6, 2, 2],
        ]
      : [
          [x - 8, y - 2, 10, 4],
          [x + 2, y - 5, 2, 10],
          [x + 4, y - 3, 2, 6],
          [x + 6, y - 1, 2, 2],
        ];
  for (const [px, py, w, h] of parts) pixelRect(g, px, py, w, h, color);
  if (!checked) return;
  checkerRect(g, axis === "v" ? x - 6 : x - 8, axis === "v" ? y - 8 : y - 6, axis === "v" ? 12 : 16, axis === "v" ? 16 : 12, hole, 4);
}

/** Hazard triangle with an exclamation mark for a jammed approach. */
function hazardMark(g: Phaser.GameObjects.Graphics, cx: number, cy: number): void {
  const x = Math.round(cx);
  const y = Math.round(cy);
  const widths = [4, 8, 12, 16];
  widths.forEach((w, i) => pixelRect(g, x - w / 2, y - 8 + i * 4, w, 4, VGA.yellow));
  pixelRect(g, x - 1, y - 4, 2, 6, INK);
  pixelRect(g, x - 1, y + 4, 2, 2, INK);
}

/** Phaser view for traffic-control; rules and simulation live in logic.ts. */
export class TrafficScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: TrafficSceneHooks;
  private readonly session: TrafficSession;

  private field!: Phaser.GameObjects.TileSprite;
  private world!: Phaser.GameObjects.Container;
  private staticGfx!: Phaser.GameObjects.Graphics;
  private dynamicGfx!: Phaser.GameObjects.Graphics;
  private carLayer!: Phaser.GameObjects.Container;
  private fxGfx!: Phaser.GameObjects.Graphics;
  private caption!: Phaser.GameObjects.Text;

  private readonly carNodes = new Map<number, CarNode>();
  private builtKey = "";
  private fit = 1;
  private offset = { x: 0, y: 0 };
  private hudSignature = "";

  private toastText: Phaser.GameObjects.Text | null = null;
  private toastTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, hooks: TrafficSceneHooks) {
    super("traffic-control");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new TrafficSession({
      onResult: (result) => this.handleResult(result),
      onHud: () => this.refreshHud(),
    });
  }

  get map(): TrafficMap {
    return this.session.map;
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BOARD);
    this.world = this.add.container(0, 0);
    this.field = this.add
      .tileSprite(
        0,
        0,
        VIEW_W,
        VIEW_H,
        patternTexture(this, "traffic-field", BOARD, BOARD_DEEP, DITHER.check50, 4),
      )
      .setOrigin(0, 0);
    this.staticGfx = this.add.graphics();
    this.dynamicGfx = this.add.graphics();
    this.carLayer = this.add.container(0, 0);
    this.fxGfx = this.add.graphics();
    this.world.add([this.field, this.staticGfx, this.dynamicGfx, this.carLayer, this.fxGfx]);

    this.caption = this.add
      .text(12, 8, "", {
        ...pixelTextStyle(12, hex(PAPER)),
        backgroundColor: hex(BOARD_DEEP),
        padding: { left: 6, right: 6, top: 3, bottom: 3 },
      })
      .setDepth(10);

    this.syncMap(true);
    this.bindInput();
    this.refreshHud();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.off("pointerdown", this.onPointerDown, this);
      this.input.keyboard?.removeAllListeners();
      this.toastTimer?.remove(false);
      this.toastTimer = null;
      this.carNodes.clear();
    });
    if (this.session.state.phase === "intro") this.openIntro();
  }

  update(_time: number, delta: number): void {
    if (!this.shell.isPaused() && !this.shell.isDialogOpen()) {
      this.session.tick(delta);
      this.consumePad();
    }
    this.syncMap(false);
    this.syncCars();
    this.drawDynamic();
    this.refreshHud();
  }

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  /* ------------------------------ lifecycle ------------------------------ */

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("intro");
    this.session.restart();
    this.syncMap(true);
    this.refreshHud();
  }

  /** Pause menu: wipe progress and start the campaign over at level 1. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("intro");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.session.newGame();
    this.syncMap(true);
    this.refreshHud();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("intro");
    this.session.next();
    this.syncMap(true);
    this.refreshHud();
  }

  prevLevel(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("intro");
    this.session.prev();
    this.syncMap(true);
    this.refreshHud();
  }

  goToLevel(index: number): void {
    this.loadLevel(index);
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("intro");
    this.session.cheatGoTo(Math.max(1, Math.floor(index)));
    this.syncMap(true);
    this.refreshHud();
    if (this.session.state.phase === "intro") this.openIntro();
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

  /* ------------------------------- geometry ------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    this.fit = Math.min(width / VIEW_W, height / VIEW_H);
    this.offset = { x: (width - VIEW_W * this.fit) / 2, y: (height - VIEW_H * this.fit) / 2 };
    this.world.setPosition(this.offset.x, this.offset.y).setScale(this.fit);
    this.positionToast();
  }

  private syncMap(force: boolean): void {
    const map = this.map;
    const key = [map.seed, map.theme, map.roadW, map.pad, map.cx, map.cy, map.level].join("|");
    if (!force && key === this.builtKey) return;
    this.builtKey = key;
    for (const node of this.carNodes.values()) node.container.destroy();
    this.carNodes.clear();
    this.drawStatic();
    this.layout();
    this.caption.setText(
      `${this.session.levelLabel} \u00b7 ${map.name} \u00b7 ${(THEMES[map.theme] ?? THEMES[0])?.name ?? "Paper"} \u00b7 ${map.event.replace(/-/g, " ")}`,
    );
  }

  /* -------------------------------- scenery -------------------------------- */

  private drawStatic(): void {
    const g = this.staticGfx;
    const map = this.map;
    g.clear();

    const lanes = lanesFor(map);
    const edge = map.roadW / 2;
    const rx0 = Math.round(map.cx - edge);
    const rx1 = Math.round(map.cx + edge);
    const ry0 = Math.round(map.cy - edge);
    const ry1 = Math.round(map.cy + edge);
    const roadW = rx1 - rx0;
    const roadH = ry1 - ry0;
    const themeIndex = ((map.theme % THEMES.length) + THEMES.length) % THEMES.length;
    const steps = THEME_STEPS[themeIndex % THEME_STEPS.length] ?? THEME_STEPS[0];

    /* City blocks: raised silver-grey panels with stamped buildings and trees. */
    const blocks = [
      { x: 8, y: 8, w: rx0 - 18, h: ry0 - 18 },
      { x: rx1 + 10, y: 8, w: VIEW_W - rx1 - 18, h: ry0 - 18 },
      { x: 8, y: ry1 + 10, w: rx0 - 18, h: VIEW_H - ry1 - 18 },
      { x: rx1 + 10, y: ry1 + 10, w: VIEW_W - rx1 - 18, h: VIEW_H - ry1 - 18 },
    ];
    const rng = mulberry32((map.seed ^ BLOCK_SEED) >>> 0);
    for (const block of blocks) {
      if (block.w <= 0 || block.h <= 0) continue;
      bevelRect(g, block.x, block.y, block.w, block.h, {
        fill: PANEL,
        light: VGA.gray,
        dark: BOARD_DEEP,
        thickness: 2,
      });
      ditherFill(g, block.x + 4, block.y + 4, block.w - 8, 8, PANEL, PANEL_DEEP, DITHER.check25, 4);
      ditherFill(g, block.x + 4, block.y + block.h - 12, block.w - 8, 8, PANEL, PANEL_DEEP, DITHER.check25, 4);

      const buildings = 2 + Math.floor(rng() * 3);
      for (let i = 0; i < buildings; i += 1) {
        const bw = Math.round(34 + rng() * 46);
        const bh = Math.round(26 + rng() * 40);
        const bx = Math.round(block.x + 18 + rng() * Math.max(1, block.w - bw - 36));
        const by = Math.round(block.y + 18 + rng() * Math.max(1, block.h - bh - 36));
        pixelRect(g, bx, by, bw, bh, steps.build);
        pixelRect(g, bx, by, bw, 3, PAPER);
        pixelRect(g, bx, by + bh - 3, bw, 3, MIX.deepGray);
        for (let wy = by + 6; wy < by + bh - 6; wy += 8) {
          for (let wx = bx + 4; wx < bx + bw - 4; wx += 8) {
            pixelRect(g, wx, wy, 3, 3, BOARD_DEEP);
          }
        }
      }
      const trees = 1 + Math.floor(rng() * 2);
      for (let i = 0; i < trees; i += 1) {
        const tx = Math.round(block.x + 24 + rng() * Math.max(1, block.w - 48));
        const ty = Math.round(block.y + 24 + rng() * Math.max(1, block.h - 48));
        stampSprite(g, TREE_ROWS, { G: steps.tree, T: MIX.brown }, tx, ty, 2);
      }
    }

    /* Roads: asphalt strips with a dithered shoulder. */
    pixelRect(g, rx0, 0, roadW, VIEW_H, ASPHALT);
    pixelRect(g, 0, ry0, VIEW_W, roadH, ASPHALT);
    const shoulders: ReadonlyArray<readonly [number, number, number, number]> = [
      [rx0, 0, 6, VIEW_H],
      [rx1 - 6, 0, 6, VIEW_H],
      [0, ry0, VIEW_W, 6],
      [0, ry1 - 6, VIEW_W, 6],
    ];
    for (const [x, y, w, hh] of shoulders) {
      ditherFill(g, x, y, w, hh, ASPHALT, ASPHALT_DEEP, DITHER.check50, 4);
    }

    /* Junction well: the four-way crossing sits sunken in the board. */
    wellRect(g, rx0, ry0, roadW, roadH, MIX.deepGray, {
      light: VGA.gray,
      dark: INK,
      thickness: 2,
    });

    /* Curbs stop at the junction, like a real kerb line. */
    for (const x of [rx0, rx1 - 2]) {
      pixelRect(g, x, 0, 2, ry0, CURB);
      pixelRect(g, x, ry1, 2, VIEW_H - ry1, CURB);
    }
    for (const y of [ry0, ry1 - 2]) {
      pixelRect(g, 0, y, rx0, 2, CURB);
      pixelRect(g, rx1, y, VIEW_W - rx1, 2, CURB);
    }

    /* Centre dashes, broken at the junction like the original map. */
    const dash = (x1: number, y1: number, x2: number, y2: number): void => {
      const length = Math.hypot(x2 - x1, y2 - y1);
      if (length <= 0) return;
      const ux = (x2 - x1) / length;
      const uy = (y2 - y1) / length;
      for (let d = 0; d < length; d += 26) {
        const end = Math.min(length, d + 14);
        pixelLine(g, x1 + ux * d, y1 + uy * d, x1 + ux * end, y1 + uy * end, PAPER, 2);
      }
    };
    dash(map.cx, 0, map.cx, lanes.sb.stop - 10);
    dash(map.cx, lanes.nb.stop + 10, map.cx, VIEW_H);
    dash(0, map.cy, lanes.eb.stop - 10, map.cy);
    dash(lanes.wb.stop + 10, map.cy, VIEW_W, map.cy);

    /* Stop lines across each approach half-road. */
    const cx = Math.round(map.cx);
    const cy = Math.round(map.cy);
    pixelRect(g, rx0 + 2, Math.round(lanes.sb.stop) - 2, cx - rx0 - 2, 4, PAPER);
    pixelRect(g, cx, Math.round(lanes.nb.stop) - 2, rx1 - cx - 2, 4, PAPER);
    pixelRect(g, Math.round(lanes.wb.stop) - 2, ry0 + 2, 4, cy - ry0 - 2, PAPER);
    pixelRect(g, Math.round(lanes.eb.stop) - 2, cy, 4, ry1 - cy - 2, PAPER);

    /* Hub disc under the live axis marker. */
    pixelEllipse(g, map.cx, map.cy, 5, 5, BOARD_DEEP);
  }

  /* ------------------------------ dynamic layer ------------------------------ */

  private drawDynamic(): void {
    const g = this.dynamicGfx;
    const fx = this.fxGfx;
    g.clear();
    fx.clear();
    const state = this.session.state;
    const map = this.map;
    const lanes = lanesFor(map);
    const edge = map.roadW / 2;
    const rx0 = Math.round(map.cx - edge);
    const rx1 = Math.round(map.cx + edge);
    const ry0 = Math.round(map.cy - edge);
    const ry1 = Math.round(map.cy + edge);
    const cx = Math.round(map.cx);
    const cy = Math.round(map.cy);
    const quarter = map.roadW / 4;

    const nsGreen = state.green === "ns";
    const yellow = state.yellow > 0;
    const phaseFor = (axis: "v" | "h"): SignalPhase => {
      if ((axis === "v") !== nsGreen) return "stop";
      return yellow ? "wait" : "go";
    };
    const colorFor = (phase: SignalPhase): number =>
      phase === "go" ? VGA.lime : phase === "wait" ? VGA.yellow : VGA.red;

    /* Bars along each approach: solid = go, dashed = yellow, dotted = stop. */
    const bars: Array<[number, number, number, number, "v" | "h"]> = [
      [rx0 + 3, lanes.sb.stop, quarter - 6, 4, "v"],
      [cx + 3, lanes.nb.stop - 4, quarter - 6, 4, "v"],
      [lanes.wb.stop, ry0 + 3, 4, quarter - 6, "h"],
      [lanes.eb.stop - 4, cy + 3, 4, quarter - 6, "h"],
    ];
    for (const [x, y, w, hh, axis] of bars) {
      const phase = phaseFor(axis);
      signalBar(g, x, y, w, hh, colorFor(phase), phase);
    }

    /* Corner signal heads: arrow = go, dithered arrow = yellow, X = stop. */
    const heads: Array<[number, number, "v" | "h"]> = [
      [rx0 - 16, ry0 - 16, "v"],
      [rx1 + 16, ry1 + 16, "v"],
      [rx1 + 16, ry0 - 16, "h"],
      [rx0 - 16, ry1 + 16, "h"],
    ];
    for (const [x, y, axis] of heads) this.drawSignalHead(g, x, y, axis, phaseFor(axis));

    /* Junction axis arrow: orientation and fill carry the live phase. */
    pixelEllipse(g, cx, cy, 9, 9, PANEL_DEEP);
    pixelEllipse(g, cx, cy, 7, 7, BOARD_DEEP);
    signalArrow(g, cx, cy, nsGreen ? "v" : "h", colorFor(yellow ? "wait" : "go"), yellow, BOARD_DEEP);

    if (state.gridlock && state.jamLane) {
      let rect: { x: number; y: number; w: number; h: number };
      if (state.jamLane === "sb") rect = { x: rx0, y: 0, w: edge, h: lanes.sb.stop };
      else if (state.jamLane === "nb") rect = { x: cx, y: lanes.nb.stop, w: edge, h: VIEW_H - lanes.nb.stop };
      else if (state.jamLane === "wb") rect = { x: lanes.wb.stop, y: ry0, w: VIEW_W - lanes.wb.stop, h: edge };
      else rect = { x: 0, y: cy, w: lanes.eb.stop, h: edge };
      ditherFill(g, rect.x, rect.y, rect.w, rect.h, ASPHALT, C.danger, DITHER.check50, 4);

      const marks: Record<LaneKey, readonly [number, number]> = {
        sb: [cx - quarter, 28],
        nb: [cx + quarter, VIEW_H - 28],
        wb: [VIEW_W - 28, cy - quarter],
        eb: [28, cy + quarter],
      };
      const [hx, hy] = marks[state.jamLane];
      hazardMark(g, hx, hy);
    }

    if (state.crash && state.crashPos) {
      const { x, y } = state.crashPos;
      pixelEllipseOutline(fx, x, y, 17, 17, VGA.red, 3);
      pixelLine(fx, x - 9, y - 9, x + 9, y + 9, VGA.yellow, 3);
      pixelLine(fx, x + 9, y - 9, x - 9, y + 9, VGA.yellow, 3);
    }
  }

  private drawSignalHead(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    axis: "v" | "h",
    phase: SignalPhase,
  ): void {
    const size = 24;
    const px = Math.round(x);
    const py = Math.round(y);
    bevelRect(g, px - size / 2, py - size / 2, size, size, {
      fill: PANEL_DEEP,
      light: VGA.gray,
      dark: INK,
      thickness: 2,
    });
    if (phase === "stop") {
      pixelLine(g, px - 6, py - 6, px + 6, py + 6, VGA.red, 2);
      pixelLine(g, px + 6, py - 6, px - 6, py + 6, VGA.red, 2);
      return;
    }
    signalArrow(g, px, py, axis, phase === "go" ? VGA.lime : VGA.yellow, phase === "wait");
  }

  /* --------------------------------- cars ---------------------------------- */

  private createCarNode(car: Car): CarNode {
    const lane = lanesFor(this.map)[car.lane];
    const horizontal = lane.axis === "h";
    const shadow = this.add.graphics();
    this.stampCar(shadow, car.lane, horizontal, true);
    const body = this.add.graphics();
    this.stampCar(body, car.lane, horizontal, false);
    const glow = this.add.graphics();
    this.drawReticle(glow, horizontal, lane.dir);
    glow.setVisible(false);
    const container = this.add.container(0, 0, [shadow, body, glow]);
    this.carLayer.add(container);
    return { container, glow, runner: false };
  }

  private stampCar(
    g: Phaser.GameObjects.Graphics,
    key: LaneKey,
    horizontal: boolean,
    shadow: boolean,
  ): void {
    const lane = lanesFor(this.map)[key];
    const rows = horizontal ? CAR_ROWS_H : CAR_ROWS;
    const palette: Record<string, number> = shadow
      ? { K: INK, T: INK, W: INK, B: INK }
      : { K: INK, T: MIX.deepGray, W: VGA.navy, B: snapToPalette(CAR_COLORS[key]) };
    const offset = shadow ? 2 : 0;
    const ox = horizontal ? (lane.dir === 1 ? -CAR_LEN / 2 : CAR_LEN / 2) : 0;
    const oy = horizontal ? 0 : (lane.dir === 1 ? -CAR_LEN / 2 : CAR_LEN / 2);
    stampSprite(g, rows, palette, ox + offset, oy + offset, 2);
  }

  private drawReticle(g: Phaser.GameObjects.Graphics, horizontal: boolean, dir: 1 | -1): void {
    const halfW = horizontal ? CAR_LEN / 2 : CAR_W / 2;
    const halfH = horizontal ? CAR_W / 2 : CAR_LEN / 2;
    const ox = horizontal ? (dir === 1 ? -CAR_LEN / 2 : CAR_LEN / 2) : 0;
    const oy = horizontal ? 0 : dir === 1 ? -CAR_LEN / 2 : CAR_LEN / 2;
    const x0 = Math.round(ox - halfW - 3);
    const y0 = Math.round(oy - halfH - 3);
    const x1 = Math.round(ox + halfW + 3);
    const y1 = Math.round(oy + halfH + 3);
    const arm = 8;
    for (const [x, y, sx, sy] of [
      [x0, y0, 1, 1],
      [x1, y0, -1, 1],
      [x0, y1, 1, -1],
      [x1, y1, -1, -1],
    ] as const) {
      const bx = sx === 1 ? x : x - arm;
      const by = sy === 1 ? y : y - arm;
      pixelRect(g, bx, by, arm, 2, SELECT);
      pixelRect(g, bx, by, 2, arm, SELECT);
    }
  }

  private syncCars(): void {
    const state = this.session.state;
    const lanes = lanesFor(this.map);
    const seen = new Set<number>();
    for (const car of state.cars) {
      seen.add(car.id);
      let node = this.carNodes.get(car.id);
      if (!node) {
        node = this.createCarNode(car);
        this.carNodes.set(car.id, node);
      }
      const lane = lanes[car.lane];
      node.container.setPosition(
        lane.axis === "v" ? lane.pos : car.p,
        lane.axis === "v" ? car.p : lane.pos,
      );
      if (node.runner !== car.runner) {
        node.runner = car.runner;
        node.glow.setVisible(car.runner);
      }
    }
    for (const [id, node] of [...this.carNodes.entries()]) {
      if (!seen.has(id)) {
        node.container.destroy();
        this.carNodes.delete(id);
      }
    }
  }

  /* --------------------------------- input ---------------------------------- */

  private bindInput(): void {
    this.input.on("pointerdown", this.onPointerDown, this);
    this.input.keyboard?.on("keydown", this.onKeyDown, this);
    this.input.keyboard?.addCapture("SPACE");
  }

  private isUiTarget(event: KeyboardEvent): boolean {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return false;
    if (target.closest("input, textarea, select, [contenteditable]")) return true;
    return target.tagName === "BUTTON" && (event.key === "Enter" || event.key === " ");
  }

  private onPointerDown(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.trySwitchOrPhase();
  }

  private onKeyDown(event: KeyboardEvent): void {
    if (this.shell.isPaused()) return;
    if (this.shell.isDialogOpen("help") && event.code === "KeyH") {
      this.shell.hideDialog("help");
      event.preventDefault();
      return;
    }
    if (this.shell.isDialogOpen("cheats") && event.code === "KeyC") {
      this.shell.hideDialog("cheats");
      event.preventDefault();
      return;
    }
    if (this.isUiTarget(event)) return;
    if (this.shell.isDialogOpen("intro")) {
      if (event.code === "Space" || event.code === "Enter") {
        this.shell.hideDialog("intro");
        this.session.startGame();
        this.refreshHud();
        event.preventDefault();
      }
      return;
    }
    if (this.shell.isDialogOpen("result")) {
      if (event.code === "Space" || event.code === "Enter") {
        this.restartLevel();
        event.preventDefault();
      } else if (event.code === "KeyN") {
        this.nextLevel();
        event.preventDefault();
      }
      return;
    }
    if (this.shell.isDialogOpen()) return;
    switch (event.code) {
      case "Space":
        event.preventDefault();
        this.trySwitchOrPhase();
        break;
      case "KeyR":
        event.preventDefault();
        this.restartLevel();
        break;
      case "KeyH":
        event.preventDefault();
        this.hooks.onHelp();
        break;
      case "KeyC":
        event.preventDefault();
        this.hooks.onCheats();
        break;
      case "KeyI":
        event.preventDefault();
        this.showHint();
        break;
      default:
        break;
    }
  }

  private trySwitchOrPhase(): void {
    const phase = this.session.state.phase;
    if (phase === "intro") {
      this.openIntro();
    } else if (phase === "over") {
      this.restartLevel();
    } else if (phase === "running") {
      this.session.trySwitch();
      this.refreshHud();
    }
  }

  private consumePad(): void {
    if (this.shell.consumePress(0, "switch")) {
      this.trySwitchOrPhase();
    }
    if (this.shell.consumePress(0, "hint")) {
      this.showHint();
    }
  }

  /* ------------------------------- actions ------------------------------- */

  toggleCheat(key: "ghost" | "noJam" | "freeze" | "slow" | "auto"): boolean {
    const on = this.session.toggleCheat(key);
    this.refreshHud();
    return on;
  }

  cheatEnabled(key: "ghost" | "noJam" | "freeze" | "slow" | "auto"): boolean {
    return this.session.cheatEnabled(key);
  }

  cheatAction(action: "pass5" | "clear" | "skip"): void {
    this.session.cheatAction(action);
    this.refreshHud();
  }

  showHint(): void {
    const hint = this.session.hint();
    this.toast(hint.text);
    if (hint.switchNow) {
      const flash = VGA.yellow;
      this.cameras.main.flash(
        120,
        (flash >> 16) & 255,
        (flash >> 8) & 255,
        flash & 255,
        false,
      );
    }
  }

  /* -------------------------------- dialogs -------------------------------- */

  private openIntro(): void {
    if (this.shell.isDialogOpen("intro") || this.session.state.phase !== "intro") return;
    const map = this.map;
    const theme = THEMES[map.theme] ?? THEMES[0];
    const duel = this.session.mode === "duel";
    this.shell.showDialog("intro", {
      title: "Traffic Control",
      wide: true,
      body: h(
        "div",
        {},
        h("p", {
          text: "Green serves one axis. Switch with the big button, Space, or a tap anywhere on the board. A fast car near the line runs the yellow - switch only when the crossing is clear, and never let a road fill up.",
        }),
        h("p", {
          text: `${this.session.levelLabel} \u00b7 ${map.name} \u00b7 ${theme?.name ?? "Paper"} \u00b7 ${map.event.replace(/-/g, " ")} \u00b7 Target ${map.target} cars \u00b7 Jam at ${map.gridlock} \u00b7 Demand ${demandStars(map)}`,
        }),
        h("p", {
          text: duel
            ? "Vs Bot: control alternates every 12 s. Cars that exit on your shift score for you; a crash or jam on your shift loses the duel."
            : "Solo: you have the wheel. Green starts N-S.",
        }),
      ),
      actions: [
        {
          label: "Start game",
          variant: "primary",
          onClick: () => {
            this.session.startGame();
            this.refreshHud();
          },
        },
        {
          label: duel ? "Switch to Solo" : "Play vs Bot",
          close: false,
          onClick: () => {
            this.shell.hideDialog("intro");
            this.session.setMode(duel ? "solo" : "duel");
            this.refreshHud();
            this.openIntro();
          },
        },
        {
          label: "How to play",
          close: false,
          onClick: () => this.hooks.onHelp(),
        },
      ],
    });
  }

  private handleResult(result: TrafficResult): void {
    this.shell.hideDialog("intro");
    const state = this.session.state;
    const scores = `You ${state.scores[0]} - ${state.scores[1]} Bot`;
    const title = result.won
      ? result.duel
        ? result.winner === -1
          ? "Dead heat!"
          : result.winner === 0
            ? "You win the duel!"
            : "Bot wins the duel"
        : "Traffic flowing!"
      : result.kind === "crash"
        ? result.duel
          ? `${this.session.seatName(result.fault)} caused a crash`
          : "Crash!"
        : result.duel
          ? `${this.session.seatName(result.fault)} let it jam`
          : "Gridlock!";

    let body: string;
    if (result.won) {
      body = result.duel
        ? `Target reached. Every car that exited on a shift scored for its controller. ${scores}.`
        : `You guided ${result.target} cars through ${this.map.name} without a scratch.`;
      if (result.level === CAMPAIGN_LEVELS) body += " Campaign complete - endless 101+ unlocked!";
    } else if (result.kind === "crash") {
      body = "Two cars met inside the junction - a fast car ran the yellow. Wait for the crossing to clear before you switch.";
    } else {
      const lane = state.jamLane ?? "sb";
      body = `The ${lane === "sb" ? "north" : lane === "nb" ? "south" : lane === "wb" ? "east" : "west"} approach filled up (${this.map.gridlock} cars). Give the busy road green more often.`;
    }
    if (result.duel && !result.won && result.winner !== null) body += " The other seat wins the duel.";
    if (result.cheated) body += " Cheats were on - best score not saved.";

    this.shell.showDialog("result", {
      title,
      body,
      actions: [
        ...(result.won && !result.duel
          ? [
              {
                label: result.level >= MAX_PREDEFINED ? "Start Endless (101+)" : "Next level",
                variant: "primary" as const,
                onClick: () => this.nextLevel(),
              },
            ]
          : []),
        {
          label: result.won ? "Replay" : "Retry",
          variant: result.won && result.duel ? ("primary" as const) : result.won ? undefined : ("primary" as const),
          onClick: () => this.restartLevel(),
        },
      ],
    });
  }

  /* --------------------------------- HUD ---------------------------------- */

  private statusText(): string {
    const state = this.session.state;
    if (this.shell.isPaused()) return "Paused";
    if (state.phase === "intro") return "Ready";
    if (state.phase === "over") {
      const over = state.over;
      if (!over) return "Game over";
      if (over.kind === "win") {
        if (state.mode === "solo") return "You win!";
        return over.winner === -1 ? "Draw" : over.winner === 0 ? "You win!" : "Bot wins";
      }
      return over.kind === "crash" ? "Crash!" : "Gridlock!";
    }
    if (state.mode === "solo") return "Your turn";
    return state.controller === 0 ? "Your turn" : "Bot driving";
  }

  private refreshHud(): void {
    const state = this.session.state;
    const map = this.map;
    const lanes = lanesFor(map);
    const queue = longestQueue(state, lanes);
    const turn =
      state.mode === "solo"
        ? this.session.cheated
          ? "Assisted"
          : "Solo"
        : `${this.session.seatName(state.controller)} \u00b7 ${Math.ceil(state.shiftLeft / 1000)}s`;
    const signature = [
      this.session.levelIndex,
      state.phase,
      state.green,
      state.yellow > 0 ? 1 : 0,
      state.passed,
      map.target,
      queue,
      map.gridlock,
      this.session.best,
      turn,
      this.session.cheated ? 1 : 0,
    ].join("|");
    if (signature === this.hudSignature) return;
    this.hudSignature = signature;
    this.shell.setChip("level", this.session.endless ? `E${this.session.levelIndex - MAX_PREDEFINED}` : `${this.session.levelIndex}/${CAMPAIGN_LEVELS}`);
    this.shell.setChip("status", this.statusText());
    this.shell.setChip("passed", `${state.passed}/${map.target}`);
    this.shell.setChip("queue", `${queue}/${this.session.queueLimit}${queue >= map.gridlock - 2 ? " !" : ""}`);
    this.shell.setChip("green", `${state.green === "ns" ? "N\u2013S" : "E\u2013W"}${state.yellow > 0 ? " \u00b7 yellow" : ""}`);
    this.shell.setChip("best", String(this.session.best));
    this.shell.setChip("turn", turn);
  }

  /* -------------------------------- toasts -------------------------------- */

  private toast(message: string): void {
    this.toastTimer?.remove(false);
    this.toastTimer = null;
    if (!this.toastText) {
      this.toastText = this.add
        .text(0, 0, "", {
          ...pixelTextStyle(14, hex(INK), { bold: true }),
          backgroundColor: hex(VGA.yellow),
          padding: { left: 12, right: 12, top: 6, bottom: 6 },
        })
        .setOrigin(0.5)
        .setDepth(20);
    }
    this.toastText.setText(message).setVisible(true);
    this.positionToast();
    this.toastTimer = this.time.delayedCall(2600, () => {
      this.toastTimer = null;
      this.toastText?.setVisible(false);
    });
  }

  private positionToast(): void {
    this.toastText?.setPosition(this.scale.width / 2, this.scale.height - 20);
  }
}

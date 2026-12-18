/*
 * Pixel tank art shared by the Phaser scene and the main-menu thumbnails.
 * Every shape is a rotated integer rectangle painted through a small graphics
 * sink, so the same code draws to Phaser Graphics or a canvas context.
 *
 * The 22 tanks are a parametric style table: hull size, treads, turret shape,
 * barrel and add-ons. Two tiers never share a silhouette, and the palette adds
 * a second layer of difference on top.
 */
import type Phaser from "phaser";
import { MIX, VGA, cartridge, fillPolygon } from "../../engine/pixel";
import { MAX_TIER, tankType, type EnemyRole } from "./logic";

const C = cartridge("tank-battle");

/** Minimal drawing surface: Phaser Graphics and a canvas wrapper both fit. */
export interface ArtSink {
  fillStyle(color: number, alpha?: number): unknown;
  fillRect(x: number, y: number, width: number, height: number): unknown;
}

export interface HullColors {
  body: number;
  accent: number;
  tread: number;
}

type TurretShape = "box" | "round" | "dome" | "wedge" | "offset" | "twin";
type TankExtra = "armor" | "skirt" | "antenna" | "fins" | "pods" | "scope" | "ammo";

interface TankStyle {
  /** Hull half-width and half-length in art units. */
  hullW: number;
  hullL: number;
  treadW: number;
  /** Gap between hull and treads. */
  treadGap: number;
  turret: TurretShape;
  turretSize: number;
  barrel: number;
  barrelW: number;
  brake?: boolean;
  extras?: TankExtra[];
}

/** One silhouette per tier, ordered from light scout to siege monster. */
const TANK_STYLES: readonly TankStyle[] = [
  { hullW: 2, hullL: 3, treadW: 1, treadGap: 1, turret: "round", turretSize: 1, barrel: 3, barrelW: 1, extras: ["antenna"] },
  { hullW: 3, hullL: 4, treadW: 2, treadGap: 0, turret: "box", turretSize: 2, barrel: 4, barrelW: 2 },
  { hullW: 3, hullL: 4, treadW: 2, treadGap: 0, turret: "twin", turretSize: 2, barrel: 3, barrelW: 1, extras: ["ammo"] },
  { hullW: 2, hullL: 5, treadW: 1, treadGap: 1, turret: "wedge", turretSize: 1, barrel: 7, barrelW: 1, extras: ["scope"] },
  { hullW: 4, hullL: 4, treadW: 2, treadGap: 0, turret: "box", turretSize: 3, barrel: 3, barrelW: 3, brake: true, extras: ["armor"] },
  { hullW: 3, hullL: 5, treadW: 2, treadGap: 1, turret: "dome", turretSize: 3, barrel: 2, barrelW: 3, brake: true },
  { hullW: 2, hullL: 4, treadW: 1, treadGap: 1, turret: "round", turretSize: 2, barrel: 6, barrelW: 1, extras: ["fins"] },
  { hullW: 4, hullL: 4, treadW: 2, treadGap: 0, turret: "dome", turretSize: 3, barrel: 4, barrelW: 3, extras: ["pods"] },
  { hullW: 3, hullL: 3, treadW: 1, treadGap: 1, turret: "offset", turretSize: 2, barrel: 4, barrelW: 2 },
  { hullW: 2, hullL: 4, treadW: 2, treadGap: 0, turret: "wedge", turretSize: 2, barrel: 6, barrelW: 1, extras: ["scope", "antenna"] },
  { hullW: 4, hullL: 4, treadW: 1, treadGap: 1, turret: "twin", turretSize: 2, barrel: 4, barrelW: 1, extras: ["ammo", "armor"] },
  { hullW: 4, hullL: 5, treadW: 2, treadGap: 0, turret: "round", turretSize: 2, barrel: 2, barrelW: 4, brake: true },
  { hullW: 2, hullL: 5, treadW: 1, treadGap: 0, turret: "wedge", turretSize: 1, barrel: 8, barrelW: 1, extras: ["fins"] },
  { hullW: 3, hullL: 4, treadW: 1, treadGap: 1, turret: "dome", turretSize: 2, barrel: 5, barrelW: 2, extras: ["pods"] },
  { hullW: 4, hullL: 5, treadW: 2, treadGap: 1, turret: "box", turretSize: 3, barrel: 4, barrelW: 3, extras: ["armor", "skirt"] },
  { hullW: 2, hullL: 3, treadW: 1, treadGap: 0, turret: "offset", turretSize: 1, barrel: 5, barrelW: 1, extras: ["antenna"] },
  { hullW: 3, hullL: 5, treadW: 2, treadGap: 0, turret: "twin", turretSize: 2, barrel: 4, barrelW: 2, extras: ["pods"] },
  { hullW: 2, hullL: 5, treadW: 1, treadGap: 1, turret: "round", turretSize: 2, barrel: 6, barrelW: 2, extras: ["fins"] },
  { hullW: 4, hullL: 4, treadW: 2, treadGap: 1, turret: "wedge", turretSize: 3, barrel: 3, barrelW: 3, brake: true, extras: ["armor"] },
  { hullW: 3, hullL: 3, treadW: 1, treadGap: 0, turret: "offset", turretSize: 2, barrel: 6, barrelW: 1, extras: ["scope"] },
  { hullW: 4, hullL: 5, treadW: 2, treadGap: 0, turret: "box", turretSize: 3, barrel: 5, barrelW: 4, brake: true, extras: ["armor", "ammo"] },
  { hullW: 4, hullL: 5, treadW: 2, treadGap: 1, turret: "twin", turretSize: 3, barrel: 5, barrelW: 2, extras: ["pods", "armor", "fins"] },
];

/** Player hull colours cycle through the VGA families as tiers climb. */
const HULL_FAMILIES: readonly HullColors[] = [
  { body: C.accent, accent: VGA.cyan, tread: MIX.deepNavy },
  { body: VGA.blue, accent: VGA.white, tread: MIX.deepNavy },
  { body: VGA.teal, accent: VGA.cyan, tread: MIX.deepTeal },
  { body: VGA.green, accent: VGA.lime, tread: MIX.deepGreen },
  { body: VGA.olive, accent: VGA.yellow, tread: MIX.deepOlive },
  { body: MIX.brown, accent: VGA.yellow, tread: MIX.deepMaroon },
  { body: VGA.purple, accent: VGA.magenta, tread: MIX.deepPurple },
  { body: VGA.magenta, accent: VGA.white, tread: MIX.deepPurple },
];

/** Enemy hulls by tier band, echoing the four-colour sprite sheet. */
const ENEMY_PALETTE: readonly HullColors[] = [
  { body: VGA.maroon, accent: VGA.red, tread: MIX.deepMaroon },
  { body: VGA.olive, accent: VGA.yellow, tread: MIX.deepOlive },
  { body: VGA.teal, accent: VGA.lime, tread: MIX.deepTeal },
  { body: VGA.navy, accent: VGA.blue, tread: MIX.deepNavy },
];

function playerColors(tier: number): HullColors {
  return HULL_FAMILIES[tier % HULL_FAMILIES.length] ?? HULL_FAMILIES[0]!;
}

function enemyColors(tier: number): HullColors {
  const band = Math.min(ENEMY_PALETTE.length - 1, Math.floor(tier / 6));
  return ENEMY_PALETTE[band] ?? ENEMY_PALETTE[0]!;
}

/** Hull palette for a tier and faction; the scene tints shells with it too. */
export function tankColors(tier: number, faction = 0): HullColors {
  return faction === 0 ? playerColors(tier) : enemyColors(tier);
}

export interface TankLook {
  /** Tank tier 0-21. */
  kind: number;
  /** 0 = player palette, 1+ = enemy palette. */
  faction?: number;
  role?: EnemyRole;
  /** Hull and turret angles in radians; default facing up. */
  body?: number;
  turret?: number;
  frozen?: boolean;
  flash?: boolean;
  carrierBlink?: boolean;
  hp?: number;
  maxHp?: number;
  /** Draw the HP pips above the hull. */
  pips?: boolean;
  muzzle?: boolean;
}

/** One tank: shadow, treads, hull, turret and barrel, all rotated. */
export function drawTankArt(sink: ArtSink, cx: number, cy: number, u: number, look: TankLook): void {
  const tier = Math.max(0, Math.min(MAX_TIER, Math.floor(look.kind) || 0));
  const style = TANK_STYLES[tier] ?? TANK_STYLES[0]!;
  const faction = look.faction ?? 0;
  const colors = faction === 0 ? playerColors(tier) : enemyColors(tier);
  const frozen = look.frozen ?? false;
  const maxHp = Math.max(1, look.maxHp ?? tankType(tier).hp);
  const hp = Math.max(0, Math.min(maxHp, look.hp ?? maxHp));
  const hurt = faction > 0 && hp / maxHp < 0.5;
  const body = look.flash
    ? VGA.white
    : frozen
      ? VGA.cyan
      : look.carrierBlink
        ? VGA.red
        : hurt
          ? VGA.maroon
          : colors.body;
  const accent = frozen
    ? VGA.white
    : look.carrierBlink
      ? VGA.white
      : hurt
        ? VGA.red
        : colors.accent;
  const hull = look.body ?? -Math.PI / 2;
  const turret = look.turret ?? hull;
  const role = look.role ?? "basic";
  const hw = style.hullW;
  const hl = style.hullL;
  const extras = style.extras ?? [];

  const rect = (angle: number, lx: number, ly: number, lw: number, lh: number, color: number): void =>
    rotRect(sink, cx, cy, angle, lx * u, ly * u, lw * u, lh * u, color);

  // Hard offset ground shadow under the hull footprint.
  rotRect(sink, cx + u, cy + u, hull, -hw * u, -hl * u, hw * 2 * u, hl * 2 * u, MIX.night);

  // Treads on both flanks, with light notches.
  const inner = hw + style.treadGap;
  for (const side of [-1, 1] as const) {
    const lx = side < 0 ? -inner - style.treadW : inner;
    rect(hull, lx, -hl, style.treadW, hl * 2, VGA.black);
    rect(hull, lx, -hl + 1, style.treadW, hl * 2 - 2, colors.tread);
    for (let k = -hl + 1; k < hl - 1; k += 2) rect(hull, lx, k, style.treadW, 1, accent);
  }

  // Hull with a lit rear edge and a bright front plate.
  rect(hull, -hw, -hl, hw * 2, hl * 2, VGA.black);
  rect(hull, -hw + 1, -hl + 1, hw * 2 - 2, hl * 2 - 2, body);
  rect(hull, -hw + 1, -hl + 1, hw * 2 - 2, 1, MIX.deepGray);
  rect(hull, -hw + 1, hl - 2, hw * 2 - 2, 1, accent);

  if (extras.includes("armor")) {
    rect(hull, -hw - 1, -hl + 1, 1, hl * 2 - 2, VGA.silver);
    rect(hull, hw, -hl + 1, 1, hl * 2 - 2, VGA.silver);
  }
  if (extras.includes("skirt")) {
    rect(hull, -inner - style.treadW - 1, -hl + 2, 1, hl * 2 - 4, colors.tread);
    rect(hull, inner + style.treadW, -hl + 2, 1, hl * 2 - 4, colors.tread);
  }
  if (extras.includes("antenna")) rect(hull, 0, -hl - 2, 1, 2, VGA.silver);
  if (extras.includes("fins")) {
    rect(hull, -hw - 2, -hl, 1, 2, accent);
    rect(hull, hw + 1, -hl, 1, 2, accent);
  }
  if (extras.includes("ammo")) rect(hull, -hw + 1, -hl - 1, 2, 1, VGA.olive);
  if (role === "armor") {
    rect(hull, -hw - 1, -1, 1, 3, VGA.silver);
    rect(hull, hw, -1, 1, 3, VGA.silver);
  }

  // Turret: each shape keeps the 2px ink outline of the pixel kit.
  const ts = style.turretSize;
  if (style.turret === "twin") {
    for (const side of [-1, 1] as const) {
      const lx = side < 0 ? -ts : 1;
      rect(turret, lx, -ts + 1, ts, ts * 2 - 2, VGA.black);
      rect(turret, lx + (side < 0 ? 1 : 0), -ts + 2, Math.max(1, ts - 1), ts * 2 - 4, accent);
    }
  } else if (style.turret === "offset") {
    rect(turret, -ts + 1, -ts, ts * 2, ts * 2, VGA.black);
    rect(turret, -ts + 2, -ts + 1, ts * 2 - 2, ts * 2 - 2, accent);
  } else {
    rect(turret, -ts, -ts, ts * 2, ts * 2, VGA.black);
    if (style.turret === "box") {
      rect(turret, -ts + 1, -ts + 1, ts * 2 - 2, ts * 2 - 2, accent);
    } else if (style.turret === "wedge") {
      rect(turret, -ts + 1, -ts + 1, ts * 2 - 2, ts, accent);
      rect(turret, -ts + 2, 1, ts * 2 - 4, ts - 1, accent);
    } else {
      // round / dome: stepped octagon
      rect(turret, -ts + 1, -ts + 2, ts * 2 - 2, ts * 2 - 4, accent);
      rect(turret, -ts + 2, -ts + 1, ts * 2 - 4, ts * 2 - 2, accent);
      if (style.turret === "dome") rect(turret, -1, -1, 2, 2, VGA.white);
    }
  }

  // Barrel(s) from the turret front.
  if (style.turret === "twin") {
    rect(turret, -1, ts, 1, style.barrel, accent);
    rect(turret, 1, ts, 1, style.barrel, accent);
  } else {
    const bx = style.turret === "offset" ? 1 : 0;
    const bw = style.barrelW;
    rect(turret, bx - Math.floor(bw / 2), ts, bw, style.barrel, accent);
    if (style.brake) rect(turret, bx - Math.floor(bw / 2) - 1, ts + style.barrel - 1, bw + 2, 1, VGA.black);
  }

  if (extras.includes("pods")) {
    rect(turret, -ts - 2, -1, 1, 2, accent);
    rect(turret, ts + 1, -1, 1, 2, accent);
  }
  if (extras.includes("scope")) rect(turret, 1, -ts, 1, 2, VGA.white);

  if (look.muzzle) {
    const tip = ts + style.barrel;
    rect(turret, -2, tip, 4, 2, VGA.white);
    rect(turret, -3, tip + 1, 6, 1, VGA.yellow);
  }

  // Hull pips above the tank.
  if (look.pips ?? true) {
    const pip = Math.max(2, u);
    const gap = Math.max(1, Math.round(u / 2));
    const total = maxHp * pip + (maxHp - 1) * gap;
    const px0 = cx - Math.round(total / 2);
    const py0 = cy - 6 * u - Math.max(4, u * 2);
    for (let k = 0; k < maxHp; k += 1) {
      const color = k < hp ? accent : MIX.deepGray;
      sink.fillStyle(color, 1);
      sink.fillRect(
        Math.round(px0 + k * (pip + gap)),
        Math.round(py0),
        pip,
        Math.max(2, Math.round(u * 0.6)),
      );
    }
  }
}

/** Fills a rotated local rect: x runs across the hull, y runs forward. */
function rotRect(
  sink: ArtSink,
  cx: number,
  cy: number,
  angle: number,
  lx: number,
  ly: number,
  lw: number,
  lh: number,
  color: number,
): void {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const point = (x: number, y: number): [number, number] => [
    cx - sin * x + cos * y,
    cy + cos * x + sin * y,
  ];
  fillPolygon(
    sink as unknown as Phaser.GameObjects.Graphics,
    [point(lx, ly), point(lx + lw, ly), point(lx + lw, ly + lh), point(lx, ly + lh)],
    color,
  );
}

function canvasSink(ctx: CanvasRenderingContext2D): ArtSink {
  return {
    fillStyle(color: number) {
      ctx.fillStyle = `#${color.toString(16).padStart(6, "0")}`;
    },
    fillRect(x: number, y: number, width: number, height: number) {
      ctx.fillRect(x, y, width, height);
    },
  };
}

/** Small tank portrait for the menu, or null when canvas is unavailable. */
export function tankThumb(kind: number, size = 44): string | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const type = tankType(kind);
  const u = Math.max(1, Math.floor(size / 14));
  drawTankArt(canvasSink(ctx), size / 2, size / 2 + u, u, {
    kind,
    faction: 0,
    hp: type.hp,
    maxHp: type.hp,
  });
  return canvas.toDataURL();
}

/*
 * Pixel-art drawing for Truck Simulator: the rig (rigid truck or tractor plus
 * articulated trailer), ambient traffic, buildings and loading bays.
 *
 * Every input is in world metres; helpers convert to the render scale
 * (PX_PER_M). No game rules live here.
 */
import type Phaser from "phaser";
import { DITHER, MIX, VGA, ditherFill, fillPolygon, pixelEllipse, pixelRect } from "../../engine/pixel";
import { hashSeed, mulberry32 } from "./rng";
import type { TrafficCar } from "./traffic";
import { hitchPoint, type RigState, type TruckSpec } from "./truck";
import { PX_PER_M, type Building, type Dock, type Lot } from "./world";

const S = PX_PER_M;

type Graphics = Phaser.GameObjects.Graphics;

/** Scene palette shared with the renderer. */
export const ART = {
  asphalt: MIX.inkMuted,
  asphaltDeep: MIX.deepGray,
  shoulder: MIX.brown,
  shoulderDeep: MIX.deepOlive,
  paint: VGA.yellow,
  paintFaded: VGA.olive,
  paintWhite: VGA.silver,
  grass: MIX.deepGreen,
  grassLight: VGA.green,
  dirt: MIX.brown,
  dirtDeep: MIX.deepOlive,
  cab: VGA.blue,
  cabLight: VGA.cyan,
  cabDark: MIX.deepNavy,
  cabRoof: VGA.navy,
  glass: VGA.cyan,
  tire: VGA.black,
  hub: VGA.gray,
  trailer: VGA.silver,
  trailerLight: VGA.white,
  trailerDark: MIX.inkMuted,
  stripe: VGA.cyan,
  hazard: VGA.yellow,
  headlight: VGA.yellow,
  taillight: VGA.red,
  cargo: MIX.brownLight,
  cargoDark: MIX.brown,
  dock: MIX.deepGray,
  dockLine: VGA.yellow,
  dockActive: VGA.lime,
  panel: VGA.silver,
  panelLight: VGA.white,
  panelDark: MIX.inkMuted,
  well: VGA.black,
  gauge: VGA.lime,
  gaugeWarn: VGA.yellow,
  gaugeDanger: VGA.red,
  gaugeDim: MIX.deepGray,
  night: MIX.night,
} as const;

/** Fast axis-aligned-ish rotated box: centre and size in metres. */
export function box(
  g: Graphics,
  cx: number,
  cy: number,
  angle: number,
  w: number,
  h: number,
  color: number,
): void {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const ax = (c * w) / 2;
  const ay = (s * w) / 2;
  const bx = (-s * h) / 2;
  const by = (c * h) / 2;
  fillPolygon(
    g,
    [
      [(cx + ax + bx) * S, (cy + ay + by) * S],
      [(cx + ax - bx) * S, (cy + ay - by) * S],
      [(cx - ax - bx) * S, (cy - ay - by) * S],
      [(cx - ax + bx) * S, (cy - ay + by) * S],
    ],
    color,
  );
}

/* ---------------------------------- rig ----------------------------------- */

export interface RigDrawOptions {
  cargo: boolean;
  night: boolean;
  braking: boolean;
}

function drawTrailer(g: Graphics, rig: RigState, spec: TruckSpec, shadow: boolean): void {
  const hitch = hitchPoint(rig, spec);
  const angle = rig.trailer.angle;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const length = spec.trailerLength;
  const width = spec.trailerWidth;
  const cx = hitch.x - c * (length / 2);
  const cy = hitch.y - s * (length / 2);

  if (shadow) {
    box(g, cx + 0.5, cy + 0.5, angle, length + 2, width + 0.4, MIX.deepGray);
    return;
  }

  /* Body, edge highlights and livery stripe. */
  box(g, cx, cy, angle, length + 2, width, ART.trailer);
  box(g, cx, cy, angle, length + 2, 0.5, ART.trailerLight);
  box(g, cx, cy, angle, length + 2, 0.4, ART.trailerDark);
  box(g, cx, cy, angle, length * 0.9, 0.9, ART.stripe);
  for (let d = -length / 2 + 1.5; d < length / 2 - 1; d += 2.2) {
    box(g, hitch.x - c * (length / 2 + d), hitch.y - s * (length / 2 + d), angle, 0.35, width - 0.6, ART.trailerDark);
  }
  /* Rear bumper, lights and triple axle. */
  const rear = { x: hitch.x - c * (length + 2), y: hitch.y - s * (length + 2) };
  box(g, rear.x, rear.y, angle, 0.8, width, ART.trailerDark);
  for (const side of [-1, 1]) {
    box(g, rear.x + s * side * (width / 2 - 0.4), rear.y - c * side * (width / 2 - 0.4), angle, 0.5, 0.6, rig.speed > 0.5 ? ART.taillight : MIX.deepMaroon);
  }
  for (const d of [1.2, 2.6, 4]) {
    const wx = hitch.x - c * d;
    const wy = hitch.y - s * d;
    box(g, wx, wy, angle, 1.2, 0.9, ART.tire);
    box(g, wx, wy, angle, 0.5, 0.5, ART.hub);
  }
  /* Landing legs halfway down. */
  box(g, hitch.x - c * (length * 0.35), hitch.y - s * (length * 0.35), angle, 0.6, width + 0.8, ART.trailerDark);
}

export function drawRig(g: Graphics, rig: RigState, spec: TruckSpec, options: RigDrawOptions): void {
  const heading = rig.heading;
  const c = Math.cos(heading);
  const s = Math.sin(heading);
  const at = (fwd: number, side: number): { x: number; y: number } => ({
    x: rig.x + c * fwd - s * side,
    y: rig.y + s * fwd + c * side,
  });

  /* Shadows first. */
  box(g, rig.x + 0.5, rig.y + 0.5, heading, spec.length + 1, spec.width + 0.4, MIX.deepGray);
  if (spec.kind === "semi") drawTrailer(g, rig, spec, true);

  /* Wheels under the body. */
  const wheelRows = spec.kind === "semi" ? [-2.8, -1.4, 2.2] : [-2.8, 2.2];
  for (const wx of wheelRows) {
    for (const side of [-1, 1]) {
      const p = at(wx, side * (spec.width / 2 + 0.2));
      box(g, p.x, p.y, heading, 1.4, 0.7, ART.tire);
    }
  }

  /* Cab. */
  box(g, rig.x, rig.y, heading, spec.length, spec.width, ART.cab);
  box(g, rig.x, rig.y, heading, spec.length, 0.4, ART.cabLight);
  box(g, rig.x, rig.y, heading, spec.length, 0.35, ART.cabDark);
  box(g, at(0.2, 0).x, at(0.2, 0).y, heading, spec.length * 0.55, spec.width - 0.8, ART.cabRoof);
  const glass = at(spec.length / 2 - 1.2, 0);
  box(g, glass.x, glass.y, heading, 1.2, spec.width - 0.7, ART.glass);
  const bumper = at(spec.length / 2 + 0.2, 0);
  box(g, bumper.x, bumper.y, heading, 0.6, spec.width + 0.2, ART.cabDark);
  for (const side of [-1, 1]) {
    const lamp = at(spec.length / 2 + 0.1, side * (spec.width / 2 - 0.5));
    box(g, lamp.x, lamp.y, heading, 0.4, 0.7, options.night ? ART.headlight : MIX.deepOlive);
  }
  if (!options.night) {
    /* Mirrors read better in daylight. */
    for (const side of [-1, 1]) {
      const m = at(spec.length / 2 - 1.4, side * (spec.width / 2 + 0.6));
      box(g, m.x, m.y, heading, 0.4, 0.4, ART.cabDark);
    }
  }

  if (spec.kind === "rigid") {
    /* Cargo box behind the cab. */
    const cargoCenter = at(-spec.length * 0.22, 0);
    box(g, cargoCenter.x, cargoCenter.y, heading, spec.length * 0.55, spec.width + 0.3, ART.trailer);
    box(g, cargoCenter.x, cargoCenter.y, heading, spec.length * 0.55, 0.4, ART.trailerLight);
    box(g, cargoCenter.x, cargoCenter.y, heading, spec.length * 0.55, 0.35, ART.trailerDark);
    box(g, cargoCenter.x, cargoCenter.y, heading, spec.length * 0.5, 0.8, ART.stripe);
    if (options.cargo) {
      box(g, cargoCenter.x, cargoCenter.y, heading, spec.length * 0.3, spec.width - 0.6, ART.cargo);
    }
  } else {
    drawTrailer(g, rig, spec, false);
    /* Fifth wheel and exhaust stacks. */
    const fifth = at(-1.6, 0);
    box(g, fifth.x, fifth.y, heading, 1.6, 1.2, ART.trailerDark);
    for (const side of [-1, 1]) {
      const stack = at(-2.4, side * (spec.width / 2 + 0.1));
      box(g, stack.x, stack.y, heading, 0.5, 0.4, ART.hub);
    }
  }

  /* Brake lights on the back of the tractor. */
  for (const side of [-1, 1]) {
    const lamp = at(-spec.length / 2 - 0.2, side * (spec.width / 2 - 0.4));
    box(g, lamp.x, lamp.y, heading, 0.4, 0.6, options.braking ? ART.taillight : MIX.deepMaroon);
  }
}

/* -------------------------------- traffic --------------------------------- */

const CAR_COLORS = [VGA.red, VGA.blue, VGA.green, VGA.silver, VGA.maroon, VGA.teal, VGA.purple];

export function drawTrafficCar(g: Graphics, car: TrafficCar, night: boolean): void {
  const size =
    car.kind === "truck" ? { l: 9, w: 2.4 } : car.kind === "bus" ? { l: 10, w: 2.5 } : car.kind === "van" ? { l: 5.4, w: 2 } : { l: 4.4, w: 1.8 };
  const color =
    car.kind === "bus" ? VGA.yellow : car.kind === "truck" ? ART.trailer : CAR_COLORS[car.id % CAR_COLORS.length] ?? VGA.red;
  box(g, car.x + 0.3, car.y + 0.3, car.heading, size.l, size.w, MIX.deepGray);
  box(g, car.x, car.y, car.heading, size.l, size.w, color);
  box(g, car.x, car.y, car.heading, size.l * 0.5, size.w * 0.62, MIX.deepNavy);
  if (night) {
    const c = Math.cos(car.heading);
    const s = Math.sin(car.heading);
    for (const side of [-1, 1]) {
      box(g, car.x + c * (size.l / 2) - s * side * (size.w / 3), car.y + s * (size.l / 2) + c * side * (size.w / 3), car.heading, 0.4, 0.4, ART.headlight);
    }
    for (const side of [-1, 1]) {
      box(g, car.x - c * (size.l / 2) - s * side * (size.w / 3), car.y - s * (size.l / 2) + c * side * (size.w / 3), car.heading, 0.3, 0.4, ART.taillight);
    }
  }
}

/* ------------------------------- buildings -------------------------------- */

/** City block ground: paved yard with bay lines or a pocket park. */
export function drawLot(g: Graphics, lot: Lot): void {
  const x = Math.round(lot.x * S);
  const y = Math.round(lot.y * S);
  const w = Math.round(lot.w * S);
  const h = Math.round(lot.h * S);
  if (w < 4 || h < 4) return;
  if (lot.kind === "yard") {
    g.fillStyle(MIX.deepGray, 1);
    g.fillRect(x, y, w, h);
    ditherFill(g, x, y, w, h, MIX.inkMuted, MIX.deepGray, DITHER.check25, 8);
    g.fillStyle(VGA.olive, 1);
    for (let i = 8; i < w - 4; i += 44) {
      g.fillRect(x + i, y + 6, 2, 20);
      g.fillRect(x + i, y + h - 26, 2, 20);
    }
    g.fillStyle(MIX.deepOlive, 1);
    g.fillRect(x + 4, y + Math.floor(h / 2) - 1, w - 8, 2);
  } else {
    ditherFill(g, x, y, w, h, MIX.deepGreen, VGA.green, DITHER.check25, 8);
    const rand = mulberry32(hashSeed(Math.round(lot.x), Math.round(lot.y)));
    for (let i = 0; i < 5; i += 1) {
      const tx = Math.round(x + 24 + rand() * Math.max(1, w - 48));
      const ty = Math.round(y + 24 + rand() * Math.max(1, h - 48));
      pixelEllipse(g, tx, ty, 6, 6, VGA.green);
      pixelEllipse(g, tx - 1, ty - 1, 4, 4, VGA.lime);
      pixelRect(g, tx, ty + 5, 2, 4, MIX.brown);
    }
  }
}

interface BuildingStyle {
  roof: number;
  light: number;
  dark: number;
}

const STYLES: Record<Building["kind"], BuildingStyle> = {
  house: { roof: MIX.brown, light: MIX.brownLight, dark: MIX.deepMaroon },
  shop: { roof: VGA.teal, light: VGA.cyan, dark: MIX.deepTeal },
  block: { roof: VGA.gray, light: VGA.silver, dark: MIX.inkMuted },
  shed: { roof: MIX.inkMuted, light: VGA.gray, dark: MIX.deepGray },
  warehouse: { roof: VGA.blue, light: VGA.cyan, dark: MIX.deepNavy },
  industry: { roof: MIX.brown, light: MIX.brownLight, dark: MIX.deepMaroon },
  station: { roof: VGA.olive, light: VGA.yellow, dark: MIX.deepOlive },
  garage: { roof: VGA.maroon, light: MIX.brownLight, dark: MIX.deepMaroon },
  dealer: { roof: VGA.navy, light: VGA.cyan, dark: MIX.deepNavy },
  workshop: { roof: VGA.olive, light: VGA.silver, dark: MIX.deepOlive },
  toll: { roof: VGA.gray, light: VGA.silver, dark: MIX.deepGray },
  weigh: { roof: VGA.gray, light: VGA.yellow, dark: MIX.deepGray },
};

export function drawBuilding(g: Graphics, b: Building): void {
  const x = Math.round(b.x * S);
  const y = Math.round(b.y * S);
  const w = Math.round(b.w * S);
  const h = Math.round(b.h * S);
  if (w < 4 || h < 4) return;
  const style = STYLES[b.kind];
  pixelRect(g, x + 3, y + 3, w, h, MIX.deepGray);
  pixelRect(g, x, y, w, h, style.roof);
  pixelRect(g, x, y, w, 2, style.light);
  pixelRect(g, x, y, 2, h, style.light);
  pixelRect(g, x, y + h - 2, w, 2, style.dark);
  pixelRect(g, x + w - 2, y, 2, h, style.dark);

  switch (b.kind) {
    case "house": {
      pixelRect(g, x + 4, y + Math.floor(h / 2) - 1, w - 8, 2, style.dark);
      pixelRect(g, x + Math.floor(w / 2) - 1, y + 4, 2, h - 8, style.dark);
      pixelRect(g, x + w - 8, y + 4, 4, 4, VGA.red);
      break;
    }
    case "shop": {
      for (let i = 4; i < w - 4; i += 8) {
        pixelRect(g, x + i, y + 3, 4, 3, VGA.white);
        pixelRect(g, x + i, y + 6, 4, 3, style.dark);
      }
      break;
    }
    case "block": {
      for (let yy = y + 6; yy < y + h - 6; yy += 10) {
        for (let xx = x + 6; xx < x + w - 6; xx += 12) {
          pixelRect(g, xx, yy, 5, 4, style.dark);
          pixelRect(g, xx, yy, 5, 1, MIX.night);
        }
      }
      break;
    }
    case "shed": {
      for (let yy = y + 4; yy < y + h - 4; yy += 6) pixelRect(g, x + 2, yy, w - 4, 1, style.dark);
      break;
    }
    case "warehouse": {
      pixelRect(g, x + 6, y + 6, w - 12, 4, style.light);
      pixelRect(g, x + 6, y + h - 14, w - 12, 8, style.dark);
      for (let i = 8; i < w - 8; i += 16) pixelRect(g, x + i, y + h - 13, 2, 6, VGA.yellow);
      break;
    }
    case "industry": {
      pixelEllipse(g, x + w * 0.25, y + h * 0.3, 6, 6, style.dark);
      pixelEllipse(g, x + w * 0.25, y + h * 0.3, 3, 3, MIX.deepGray);
      pixelEllipse(g, x + w * 0.6, y + h * 0.3, 5, 5, style.dark);
      pixelEllipse(g, x + w * 0.6, y + h * 0.3, 2, 2, MIX.deepGray);
      pixelRect(g, x + 4, y + h - 8, w - 8, 4, VGA.yellow);
      break;
    }
    case "station": {
      for (let i = 4; i < w - 4; i += 10) pixelRect(g, x + i, y + 4, 5, h - 8, VGA.white);
      pixelRect(g, x + w / 2 - 4, y + h / 2 - 4, 8, 8, VGA.red);
      break;
    }
    case "garage": {
      pixelRect(g, x + 4, y + h - 10, 10, 8, MIX.night);
      pixelRect(g, x + w - 14, y + h - 10, 10, 8, MIX.night);
      break;
    }
    case "dealer": {
      pixelRect(g, x + 4, y + 4, w - 8, 3, VGA.cyan);
      pixelRect(g, x + 4, y + h - 7, w - 8, 3, VGA.cyan);
      pixelRect(g, x + w / 2 - 6, y + h / 2 - 3, 12, 6, VGA.white);
      break;
    }
    case "workshop": {
      for (let i = 4; i < w - 4; i += 8) pixelRect(g, x + i, y + 4, 3, 3, VGA.yellow);
      pixelRect(g, x + w / 2 - 2, y + h / 2 - 2, 4, 4, VGA.silver);
      break;
    }
    case "toll": {
      pixelRect(g, x + 2, y + h / 2 - 2, w - 4, 4, VGA.yellow);
      break;
    }
    case "weigh": {
      pixelRect(g, x + 3, y + 3, w - 6, h - 6, style.dark);
      pixelRect(g, x + 4, y + 4, w - 8, h - 8, style.roof);
      break;
    }
  }
}

/* --------------------------------- docks ---------------------------------- */

export function drawDock(g: Graphics, dock: Dock, active: boolean, blink: boolean): void {
  const x = Math.round((dock.x - dock.w / 2) * S);
  const y = Math.round((dock.y - dock.h / 2) * S);
  const w = Math.round(dock.w * S);
  const h = Math.round(dock.h * S);
  const line = active ? (blink ? ART.dockActive : VGA.white) : ART.dockLine;
  pixelRect(g, x, y, w, h, ART.dock);
  for (let i = 0; i < w; i += 16) {
    pixelRect(g, x + i, y, Math.min(8, w - i), 2, line);
    pixelRect(g, x + i, y + h - 2, Math.min(8, w - i), 2, line);
  }
  for (let i = 0; i < h; i += 16) {
    pixelRect(g, x, y + i, 2, Math.min(8, h - i), line);
    pixelRect(g, x + w - 2, y + i, 2, Math.min(8, h - i), line);
  }
  /* Chevrons pointing into the bay. */
  const cx = x + w / 2;
  const cy = y + h / 2;
  const horizontal = w >= h;
  for (let i = -2; i <= 2; i += 1) {
    if (horizontal) {
      pixelRect(g, cx + i * 10, cy - 4, 4, 8, line);
    } else {
      pixelRect(g, cx - 4, cy + i * 10, 8, 4, line);
    }
  }
}

/** Small facility marker: a coloured dot with a letter-like glyph block. */
export function drawPoiMarker(g: Graphics, x: number, y: number, color: number): void {
  const px = Math.round(x * S);
  const py = Math.round(y * S);
  pixelRect(g, px - 6, py - 6, 12, 12, MIX.deepGray);
  pixelRect(g, px - 5, py - 5, 10, 10, color);
  pixelRect(g, px - 2, py - 2, 4, 4, VGA.white);
}

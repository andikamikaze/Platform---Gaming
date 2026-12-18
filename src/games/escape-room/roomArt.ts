/*
 * Hand-drawn object art for the bespoke Escape Room campaign. Every art kind
 * is a small pixel drawing built from the shared kit; rooms place these
 * objects freely on the 720x440 canvas, so no two rooms share a layout.
 */
import type Phaser from "phaser";
import { VGA, bevelRect, pixelEllipse, pixelLine, pixelRect, wellRect } from "../../engine/pixel";

export interface ArtSpec {
  x: number;
  y: number;
  w: number;
  h: number;
  color: number;
  accent: number;
}

export type ArtFn = (g: Phaser.GameObjects.Graphics, spec: ArtSpec) => void;

const INK = VGA.black;

function panel(g: Phaser.GameObjects.Graphics, s: ArtSpec): void {
  bevelRect(g, s.x, s.y, s.w, s.h, {
    fill: s.color,
    light: s.accent,
    dark: INK,
    thickness: 2,
  });
}

function legs(g: Phaser.GameObjects.Graphics, s: ArtSpec): void {
  const legH = Math.max(6, Math.round(s.h * 0.22));
  pixelRect(g, s.x + 6, s.y + s.h - legH, 6, legH, INK);
  pixelRect(g, s.x + s.w - 12, s.y + s.h - legH, 6, legH, INK);
}

const bed: ArtFn = (g, s) => {
  pixelRect(g, s.x + 4, s.y + s.h - 14, s.w - 8, 12, s.accent);
  bevelRect(g, s.x, s.y + s.h - 34, s.w, 24, { fill: s.color, light: s.accent, dark: INK, thickness: 2 });
  bevelRect(g, s.x + 4, s.y + 8, Math.round(s.w * 0.3), 26, {
    fill: VGA.white,
    light: VGA.silver,
    dark: INK,
    thickness: 2,
  });
  for (let row = 0; row < 3; row += 1) {
    pixelRect(g, s.x + Math.round(s.w * 0.36), s.y + 14 + row * 8, s.w - Math.round(s.w * 0.4), 4, VGA.magenta);
  }
};

const teddy: ArtFn = (g, s) => {
  const cx = s.x + s.w / 2;
  pixelEllipse(g, cx, s.y + 16, 12, 11, s.color);
  pixelEllipse(g, cx - 12, s.y + 8, 5, 5, s.color);
  pixelEllipse(g, cx + 12, s.y + 8, 5, 5, s.color);
  pixelEllipse(g, cx, s.y + Math.round(s.h * 0.62), 15, 17, s.color);
  pixelRect(g, cx - 6, s.y + 12, 3, 3, INK);
  pixelRect(g, cx + 4, s.y + 12, 3, 3, INK);
  pixelEllipse(g, cx, s.y + 19, 3, 2, s.accent);
  pixelEllipse(g, cx, s.y + Math.round(s.h * 0.62), 7, 9, s.accent);
};

const wardrobe: ArtFn = (g, s) => {
  panel(g, s);
  pixelLine(g, s.x + Math.round(s.w / 2), s.y + 4, s.x + Math.round(s.w / 2), s.y + s.h - 4, INK, 2);
  pixelRect(g, s.x + Math.round(s.w / 2) - 6, s.y + Math.round(s.h / 2), 3, 8, s.accent);
  pixelRect(g, s.x + Math.round(s.w / 2) + 3, s.y + Math.round(s.h / 2), 3, 8, s.accent);
};

const table: ArtFn = (g, s) => {
  bevelRect(g, s.x, s.y + 10, s.w, 10, { fill: s.color, light: s.accent, dark: INK, thickness: 2 });
  legs(g, s);
  pixelRect(g, s.x + 10, s.y + 20, 4, Math.max(4, s.h - 24), s.accent);
  pixelRect(g, s.x + s.w - 14, s.y + 20, 4, Math.max(4, s.h - 24), s.accent);
};

const wallClock: ArtFn = (g, s) => {
  const r = Math.min(s.w, s.h) / 2 - 3;
  const cx = s.x + s.w / 2;
  const cy = s.y + s.h / 2;
  pixelEllipse(g, cx, cy, r, r, s.color);
  pixelEllipse(g, cx, cy, r - 4, r - 4, VGA.white);
  pixelLine(g, cx, cy, cx, cy - Math.round(r * 0.6), INK, 2);
  pixelLine(g, cx, cy, cx + Math.round(r * 0.45), cy, INK, 2);
  pixelRect(g, cx - 2, cy - 2, 4, 4, s.accent);
};

const crate: ArtFn = (g, s) => {
  panel(g, s);
  pixelLine(g, s.x + 4, s.y + 4, s.x + s.w - 4, s.y + s.h - 4, s.accent, 2);
  pixelLine(g, s.x + s.w - 4, s.y + 4, s.x + 4, s.y + s.h - 4, s.accent, 2);
};

const blocks: ArtFn = (g, s) => {
  const size = Math.min(24, Math.round(s.w / 4));
  const colors = [VGA.red, VGA.green, VGA.blue, VGA.yellow];
  colors.forEach((color, index) => {
    const x = s.x + index * (size + 4);
    bevelRect(g, x, s.y + s.h - size, size, size, { fill: color, light: VGA.white, dark: INK, thickness: 1 });
    pixelRect(g, x + 6, s.y + s.h - size + 6, size - 12, 2, INK);
    pixelRect(g, x + 6, s.y + s.h - size + 12, size - 12, 2, INK);
  });
};

const bookshelf: ArtFn = (g, s) => {
  panel(g, s);
  for (let row = 0; row < 3; row += 1) {
    const y = s.y + 8 + row * Math.max(14, Math.round((s.h - 16) / 3));
    pixelRect(g, s.x + 6, y + 12, s.w - 12, 2, INK);
    for (let book = 0; book < Math.floor((s.w - 16) / 6); book += 1) {
      const colors = [VGA.red, VGA.blue, VGA.green, VGA.yellow, VGA.magenta];
      pixelRect(g, s.x + 8 + book * 6, y, 4, 12, colors[book % colors.length] ?? VGA.red);
    }
  }
};

const globe: ArtFn = (g, s) => {
  const cx = s.x + s.w / 2;
  const cy = s.y + Math.round(s.h * 0.45);
  const r = Math.min(s.w, s.h) / 3;
  pixelEllipse(g, cx, cy, r, r, VGA.blue);
  pixelLine(g, cx - r, cy, cx + r, cy, VGA.green, 2);
  pixelLine(g, cx, cy - r, cx, cy + r, VGA.green, 2);
  pixelRect(g, cx - 2, cy + r, 4, Math.round(s.h * 0.3), s.color);
  pixelRect(g, cx - 10, s.y + s.h - 6, 20, 4, s.accent);
};

const book: ArtFn = (g, s) => {
  bevelRect(g, s.x, s.y, s.w, s.h, { fill: s.color, light: s.accent, dark: INK, thickness: 2 });
  pixelRect(g, s.x + 4, s.y + 4, 3, s.h - 8, VGA.white);
};

const lamp: ArtFn = (g, s) => {
  const cx = s.x + s.w / 2;
  pixelRect(g, cx - 2, s.y + Math.round(s.h * 0.45), 4, Math.round(s.h * 0.45), INK);
  pixelRect(g, cx - 10, s.y + s.h - 6, 20, 4, s.color);
  for (let row = 0; row < Math.round(s.h * 0.4); row += 2) {
    const half = Math.round((row / Math.max(1, s.h * 0.4)) * (s.w / 2 - 2));
    pixelRect(g, cx - half, s.y + row, half * 2 + 1, 2, row % 4 === 0 ? s.accent : s.color);
  }
  pixelEllipse(g, cx, s.y + Math.round(s.h * 0.4), 3, 3, VGA.yellow);
};

const pot: ArtFn = (g, s) => {
  const cx = s.x + s.w / 2;
  const potTop = s.y + Math.round(s.h * 0.55);
  bevelRect(g, cx - Math.round(s.w * 0.3), potTop, Math.round(s.w * 0.6), s.y + s.h - potTop, {
    fill: s.color,
    light: s.accent,
    dark: INK,
    thickness: 2,
  });
  for (let leaf = 0; leaf < 5; leaf += 1) {
    const angle = -2.4 + leaf * 0.6;
    const len = Math.round(s.h * 0.35);
    pixelLine(
      g,
      cx,
      potTop,
      cx + Math.round(Math.cos(angle) * len),
      potTop + Math.round(Math.sin(angle) * len),
      leaf % 2 === 0 ? VGA.green : s.accent,
      2,
    );
  }
};

const picture: ArtFn = (g, s) => {
  bevelRect(g, s.x, s.y, s.w, s.h, { fill: s.accent, light: VGA.white, dark: INK, thickness: 3 });
  wellRect(g, s.x + 6, s.y + 6, s.w - 12, s.h - 12, s.color, { thickness: 1 });
  pixelRect(g, s.x + 10, s.y + s.h - 16, s.w - 20, 6, VGA.green);
  pixelEllipse(g, s.x + s.w - 22, s.y + 16, 5, 5, VGA.yellow);
  for (let step = 0; step < 4; step += 1) {
    pixelRect(g, s.x + 12 + step * 8, s.y + s.h - 22 - step * 5, 8, 5, VGA.teal);
  }
};

const machine: ArtFn = (g, s) => {
  panel(g, s);
  wellRect(g, s.x + 6, s.y + 6, s.w - 12, Math.round(s.h * 0.45), VGA.navy, { thickness: 1 });
  for (let index = 0; index < 4; index += 1) {
    pixelRect(g, s.x + 10 + index * 8, s.y + s.h - 12, 5, 5, index % 2 === 0 ? VGA.green : VGA.red);
  }
  pixelRect(g, s.x + s.w - 14, s.y + s.h - 14, 6, 6, s.accent);
};

const chest: ArtFn = (g, s) => {
  panel(g, s);
  pixelRect(g, s.x + 2, s.y + Math.round(s.h * 0.4), s.w - 4, 3, s.accent);
  bevelRect(g, s.x + Math.round(s.w / 2) - 6, s.y + Math.round(s.h * 0.35), 12, 14, {
    fill: VGA.yellow,
    light: VGA.white,
    dark: INK,
    thickness: 1,
  });
  pixelRect(g, s.x + Math.round(s.w / 2) - 1, s.y + Math.round(s.h * 0.35) + 5, 2, 6, INK);
};

const phone: ArtFn = (g, s) => {
  panel(g, s);
  bevelRect(g, s.x + 4, s.y + 4, s.w - 8, 8, { fill: s.accent, light: VGA.white, dark: INK, thickness: 1 });
  for (let key = 0; key < 6; key += 1) {
    pixelRect(g, s.x + 8 + (key % 3) * 8, s.y + 18 + Math.floor(key / 3) * 8, 5, 5, INK);
  }
};

const statue: ArtFn = (g, s) => {
  pixelRect(g, s.x + 4, s.y + s.h - 10, s.w - 8, 10, s.accent);
  bevelRect(g, s.x + Math.round(s.w * 0.25), s.y + Math.round(s.h * 0.3), Math.round(s.w * 0.5), Math.round(s.h * 0.65), {
    fill: s.color,
    light: s.accent,
    dark: INK,
    thickness: 2,
  });
  pixelEllipse(g, s.x + s.w / 2, s.y + Math.round(s.h * 0.22), Math.round(s.w * 0.18), Math.round(s.h * 0.16), s.color);
};

const mirror: ArtFn = (g, s) => {
  bevelRect(g, s.x, s.y, s.w, s.h, { fill: s.accent, light: VGA.white, dark: INK, thickness: 3 });
  wellRect(g, s.x + 6, s.y + 6, s.w - 12, s.h - 12, VGA.silver, { thickness: 1 });
  for (let row = 0; row < s.h - 20; row += 6) {
    pixelRect(g, s.x + 10 + (row % 12), s.y + 10 + row, 8, 2, VGA.white);
  }
};

const piano: ArtFn = (g, s) => {
  panel(g, s);
  pixelRect(g, s.x + 4, s.y + s.h - 18, s.w - 8, 12, VGA.white);
  for (let key = 0; key < Math.floor((s.w - 12) / 8); key += 1) {
    pixelRect(g, s.x + 6 + key * 8, s.y + s.h - 18, 2, 8, INK);
    if (key % 2 === 0) pixelRect(g, s.x + 8 + key * 8, s.y + s.h - 18, 4, 5, INK);
  }
  pixelRect(g, s.x + 6, s.y + 6, s.w - 12, 8, INK);
};

const instrument: ArtFn = (g, s) => {
  const cx = s.x + s.w / 2;
  pixelEllipse(g, cx, s.y + s.h - 24, Math.round(s.w * 0.3), Math.round(s.h * 0.22), s.color);
  pixelEllipse(g, cx, s.y + s.h - 24, 5, 4, INK);
  pixelLine(g, cx, s.y + s.h - 30, cx, s.y + 4, s.accent, 5);
  pixelRect(g, cx - 6, s.y + 2, 12, 5, INK);
};

const aquarium: ArtFn = (g, s) => {
  bevelRect(g, s.x, s.y, s.w, s.h, { fill: s.accent, light: VGA.white, dark: INK, thickness: 2 });
  wellRect(g, s.x + 4, s.y + 4, s.w - 8, s.h - 8, VGA.teal, { thickness: 1 });
  pixelRect(g, s.x + 8, s.y + s.h - 18, s.w - 16, 8, VGA.yellow);
  for (let fish = 0; fish < 4; fish += 1) {
    const fx = s.x + 14 + fish * 18;
    const fy = s.y + 18 + (fish % 2) * 16;
    pixelEllipse(g, fx, fy, 5, 3, fish % 2 === 0 ? VGA.red : VGA.blue);
    pixelRect(g, fx + 4, fy - 1, 3, 2, VGA.white);
  }
};

const fish: ArtFn = (g, s) => {
  const cx = s.x + s.w / 2;
  const cy = s.y + s.h / 2;
  pixelEllipse(g, cx, cy, Math.round(s.w * 0.3), Math.round(s.h * 0.2), s.color);
  pixelRect(g, cx - Math.round(s.w * 0.3) - 6, cy - 6, 6, 12, s.accent);
  pixelRect(g, cx + 6, cy - 2, 3, 3, INK);
};

const gear: ArtFn = (g, s) => {
  const cx = s.x + s.w / 2;
  const cy = s.y + s.h / 2;
  const r = Math.min(s.w, s.h) / 3;
  for (let tooth = 0; tooth < 8; tooth += 1) {
    const angle = (tooth / 8) * Math.PI * 2;
    pixelRect(
      g,
      cx + Math.round(Math.cos(angle) * (r + 3)) - 3,
      cy + Math.round(Math.sin(angle) * (r + 3)) - 3,
      6,
      6,
      s.color,
    );
  }
  pixelEllipse(g, cx, cy, r, r, s.color);
  pixelEllipse(g, cx, cy, Math.round(r / 3), Math.round(r / 3), INK);
};

const telescope: ArtFn = (g, s) => {
  const midY = s.y + Math.round(s.h * 0.4);
  pixelLine(g, s.x + 8, midY, s.x + s.w - 8, s.y + 10, s.color, 8);
  pixelRect(g, s.x + s.w - 14, s.y + 4, 10, 14, s.accent);
  pixelLine(g, s.x + Math.round(s.w / 2), midY, s.x + Math.round(s.w / 2) - 8, s.y + s.h - 2, INK, 3);
  pixelLine(g, s.x + Math.round(s.w / 2), midY, s.x + Math.round(s.w / 2) + 8, s.y + s.h - 2, INK, 3);
};

const map: ArtFn = (g, s) => {
  bevelRect(g, s.x, s.y, s.w, s.h, { fill: s.accent, light: VGA.white, dark: INK, thickness: 2 });
  for (let line = 0; line < 3; line += 1) {
    pixelLine(g, s.x + 8, s.y + 12 + line * 14, s.x + s.w - 12, s.y + 8 + line * 14, VGA.blue, 1);
  }
  pixelRect(g, s.x + Math.round(s.w * 0.6), s.y + Math.round(s.h * 0.5), 8, 8, VGA.red);
};

const bottle: ArtFn = (g, s) => {
  const cx = s.x + s.w / 2;
  bevelRect(g, cx - Math.round(s.w * 0.25), s.y + 10, Math.round(s.w * 0.5), s.h - 12, {
    fill: s.accent,
    light: VGA.white,
    dark: INK,
    thickness: 2,
  });
  pixelRect(g, cx - 4, s.y, 8, 12, VGA.silver);
  pixelRect(g, cx - Math.round(s.w * 0.2), s.y + 20, Math.round(s.w * 0.4), s.h - 26, s.color);
};

const mask: ArtFn = (g, s) => {
  pixelEllipse(g, s.x + s.w / 2, s.y + s.h / 2, Math.round(s.w * 0.32), Math.round(s.h * 0.36), s.color);
  pixelEllipse(g, s.x + s.w / 2 - 8, s.y + s.h / 2 - 4, 3, 2, INK);
  pixelEllipse(g, s.x + s.w / 2 + 8, s.y + s.h / 2 - 4, 3, 2, INK);
  pixelRect(g, s.x + s.w / 2 - 4, s.y + s.h / 2 + 8, 8, 2, s.accent);
};

const crystal: ArtFn = (g, s) => {
  const cx = s.x + s.w / 2;
  const top = s.y + 4;
  const bottom = s.y + s.h - 4;
  for (let row = 0; row < bottom - top; row += 2) {
    const half = Math.round(Math.sin((row / (bottom - top)) * Math.PI) * (s.w / 2 - 2)) + 1;
    pixelRect(g, cx - half, top + row, half * 2, 2, row % 6 === 0 ? VGA.white : s.color);
  }
  pixelLine(g, cx, top, cx, bottom, s.accent, 1);
};

const panelArt: ArtFn = (g, s) => {
  panel(g, s);
  for (let row = 0; row < 3; row += 1) {
    for (let col = 0; col < 4; col += 1) {
      const lit = (row + col) % 3 !== 0;
      pixelRect(g, s.x + 8 + col * 12, s.y + 8 + row * 12, 8, 8, lit ? s.accent : VGA.navy);
      if (lit) pixelRect(g, s.x + 10 + col * 12, s.y + 10 + row * 12, 4, 4, VGA.white);
    }
  }
};

const shelf: ArtFn = (g, s) => {
  panel(g, s);
  pixelRect(g, s.x + 4, s.y + Math.round(s.h / 2), s.w - 8, 3, INK);
  for (let index = 0; index < 4; index += 1) {
    pixelRect(g, s.x + 8 + index * 10, s.y + 6, 6, Math.round(s.h / 2) - 8, index % 2 === 0 ? s.accent : VGA.navy);
  }
};

const seat: ArtFn = (g, s) => {
  bevelRect(g, s.x + 4, s.y, s.w - 8, Math.round(s.h * 0.55), {
    fill: s.color,
    light: s.accent,
    dark: INK,
    thickness: 2,
  });
  bevelRect(g, s.x, s.y + Math.round(s.h * 0.5), s.w, Math.round(s.h * 0.3), {
    fill: s.color,
    light: s.accent,
    dark: INK,
    thickness: 2,
  });
  pixelRect(g, s.x + 6, s.y + s.h - 8, 5, 8, INK);
  pixelRect(g, s.x + s.w - 11, s.y + s.h - 8, 5, 8, INK);
};

const tent: ArtFn = (g, s) => {
  for (let row = 0; row < s.h - 4; row += 2) {
    const half = Math.round(((s.w - 8) / 2) * (row / (s.h - 4)));
    pixelRect(g, s.x + s.w / 2 - half, s.y + s.h - 4 - row, half * 2, 2, row % 6 === 0 ? s.accent : s.color);
  }
  pixelRect(g, s.x + s.w / 2 - 6, s.y + s.h - 18, 12, 18, INK);
  pixelLine(g, s.x + 2, s.y + s.h - 2, s.x + s.w - 2, s.y + s.h - 2, INK, 2);
};

export type ArtId =
  | "bed"
  | "teddy"
  | "wardrobe"
  | "table"
  | "wallClock"
  | "crate"
  | "blocks"
  | "bookshelf"
  | "globe"
  | "book"
  | "lamp"
  | "pot"
  | "picture"
  | "machine"
  | "chest"
  | "phone"
  | "statue"
  | "mirror"
  | "piano"
  | "instrument"
  | "aquarium"
  | "fish"
  | "gear"
  | "telescope"
  | "map"
  | "bottle"
  | "mask"
  | "crystal"
  | "panel"
  | "shelf"
  | "seat"
  | "tent";

export const ROOM_ART: Record<ArtId, ArtFn> = {
  bed,
  teddy,
  wardrobe,
  table,
  wallClock,
  crate,
  blocks,
  bookshelf,
  globe,
  book,
  lamp,
  pot,
  picture,
  machine,
  chest,
  phone,
  statue,
  mirror,
  piano,
  instrument,
  aquarium,
  fish,
  gear,
  telescope,
  map,
  bottle,
  mask,
  crystal,
  panel: panelArt,
  shelf,
  seat,
  tent,
};

/** Draws one art kind; unknown ids fall back to a plain beveled panel. */
export function drawRoomArt(
  g: Phaser.GameObjects.Graphics,
  art: ArtId,
  spec: ArtSpec,
): void {
  (ROOM_ART[art] ?? panel)(g, spec);
}

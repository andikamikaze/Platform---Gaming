/*
 * Procedural face art ported from Gaming/who-is-it.js. Pure SVG strings - no
 * Phaser here; scene.ts turns them into textures.
 */
import type { Character, HairColor, SkinTone } from "./logic";

const SKIN: Record<SkinTone, string> = { light: "#ffd9b3", medium: "#e0a878", dark: "#8d5a3b" };
const HAIR: Record<HairColor, string> = {
  black: "#2f2a33",
  brown: "#6b4226",
  blonde: "#e8c46b",
  red: "#c9502e",
  white: "#d9d9de",
  none: "#6b7280",
};
const SHIRTS = ["#ef4444", "#3b82f6", "#10b981", "#f59e0b", "#8b5cf6", "#ec4899", "#14b8a6", "#f97316"];
const BGS = ["#fde68a", "#bfdbfe", "#bbf7d0", "#fbcfe8", "#ddd6fe", "#fed7aa", "#a5f3fc", "#fecaca"];
const EYES = ["#312e81", "#3f2d20", "#14532d", "#1e3a8a"];
const HATS = ["#dc2626", "#2563eb", "#059669", "#7c3aed"];

function seeded(n: number): () => number {
  let t = (n + 1) >>> 0;
  return () => {
    t = (t * 1664525 + 1013904223) >>> 0;
    return t / 4294967296;
  };
}

function pick(list: readonly string[], random: () => number): string {
  return list[Math.floor(random() * list.length)] ?? list[0] ?? "#94a3b8";
}

const cache = new Map<number, string>();

/** Deterministic per-character face, identical to the legacy SVG art. */
export function faceSvg(character: Character): string {
  const cached = cache.get(character.id);
  if (cached) return cached;

  const random = seeded(character.id * 7 + 3);
  const skin = SKIN[character.skin];
  const hair = HAIR[character.hair];
  const shirt = pick(SHIRTS, random);
  const bg = pick(BGS, random);
  const eye = pick(EYES, random);
  const hatCol = pick(HATS, random);
  const female = character.gender === "f";

  let svg = `<svg viewBox="0 0 120 120" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${character.name}">`;
  svg += `<rect width="120" height="120" fill="${bg}"/>`;
  if (character.style === "long") svg += `<rect x="28" y="38" width="64" height="64" rx="22" fill="${hair}"/>`;
  svg += `<path d="M20 120 Q20 96 42 92 L78 92 Q100 96 100 120 Z" fill="${shirt}"/>`;
  svg += `<rect x="52" y="76" width="16" height="20" rx="6" fill="${skin}"/>`;
  svg += `<circle cx="33" cy="58" r="6" fill="${skin}"/><circle cx="87" cy="58" r="6" fill="${skin}"/>`;
  if (character.earrings) svg += `<circle cx="33" cy="66" r="2.6" fill="#fbbf24"/><circle cx="87" cy="66" r="2.6" fill="#fbbf24"/>`;
  svg += `<ellipse cx="60" cy="58" rx="26" ry="30" fill="${skin}"/>`;
  if (character.style === "bald") svg += `<path d="M46 34 Q52 29 58 31" stroke="#ffffff88" stroke-width="3" fill="none" stroke-linecap="round"/>`;
  if (character.style === "short" || character.style === "long") svg += `<path d="M33 56 Q33 26 60 26 Q87 26 87 56 Q80 42 60 42 Q40 42 33 56 Z" fill="${hair}"/>`;
  if (character.style === "curly") svg += `<g fill="${hair}"><circle cx="36" cy="42" r="9"/><circle cx="46" cy="32" r="9"/><circle cx="60" cy="28" r="9"/><circle cx="74" cy="32" r="9"/><circle cx="84" cy="42" r="9"/><circle cx="32" cy="52" r="8"/><circle cx="88" cy="52" r="8"/></g>`;
  const brow = character.style === "bald" ? "#5b6472" : hair;
  svg += `<rect x="44" y="47" width="12" height="3" rx="1.5" fill="${brow}"/><rect x="64" y="47" width="12" height="3" rx="1.5" fill="${brow}"/>`;
  svg += `<circle cx="50" cy="56" r="5" fill="#fff"/><circle cx="70" cy="56" r="5" fill="#fff"/><circle cx="50" cy="56" r="2.4" fill="${eye}"/><circle cx="70" cy="56" r="2.4" fill="${eye}"/>`;
  if (female) svg += `<path d="M44 51 L41 49 M76 51 L79 49" stroke="#334155" stroke-width="1.6" stroke-linecap="round"/>`;
  svg += `<path d="M58 60 Q56 66 60 68" stroke="#00000033" stroke-width="2.4" fill="none" stroke-linecap="round"/>`;
  svg += `<path d="M50 76 Q60 84 70 76" stroke="${female ? "#be185d" : "#7f1d1d"}" stroke-width="${female ? 3 : 2.6}" fill="none" stroke-linecap="round"/>`;
  if (character.facial === "mustache") svg += `<path d="M48 72 Q60 66 72 72 Q66 77 60 75 Q54 77 48 72 Z" fill="${hair}"/>`;
  if (character.facial === "beard") svg += `<path d="M34 60 Q34 94 60 96 Q86 94 86 60 Q86 80 78 84 Q70 88 60 88 Q50 88 42 84 Q34 80 34 60 Z" fill="${hair}"/>`;
  if (random() < 0.35 && character.skin === "light") svg += `<g fill="#00000026"><circle cx="44" cy="64" r="1.1"/><circle cx="48" cy="66" r="1.1"/><circle cx="42" cy="67" r="1.1"/><circle cx="76" cy="64" r="1.1"/><circle cx="72" cy="66" r="1.1"/><circle cx="78" cy="67" r="1.1"/></g>`;
  if (character.glasses) svg += `<g fill="none" stroke="#1f2937" stroke-width="2.4"><circle cx="50" cy="56" r="8"/><circle cx="70" cy="56" r="8"/><path d="M58 56 L62 56 M42 56 L34 54 M78 56 L86 54"/></g>`;
  if (character.hat) {
    if (character.hatType === "beanie") {
      svg += `<path d="M32 44 Q32 16 60 16 Q88 16 88 44 Z" fill="${hatCol}"/><rect x="31" y="38" width="58" height="9" rx="4" fill="#00000033"/><circle cx="60" cy="14" r="6" fill="#fff"/>`;
    } else {
      svg += `<path d="M32 42 Q32 16 60 16 Q88 16 88 42 Z" fill="${hatCol}"/><rect x="26" y="40" width="68" height="7" rx="3.5" fill="${hatCol}"/><rect x="26" y="40" width="68" height="7" rx="3.5" fill="#00000022"/>`;
    }
  }
  svg += "</svg>";

  cache.set(character.id, svg);
  return svg;
}

/** SVG data URL sized for a Phaser texture. */
export function faceDataUrl(character: Character, size = 240): string {
  const svg = faceSvg(character).replace(
    "<svg ",
    `<svg width="${size}" height="${size}" `,
  );
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

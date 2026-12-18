/*
 * Equippable charms for Stickman Hack Slash. The selection persists in
 * localStorage and resolves into plain CharmMods for the pure sim, so
 * logic.ts never touches storage or the DOM.
 */
import { type CharmMods, NO_CHARMS } from "./logic";

export type CharmId = "mask" | "blade" | "swift" | "soul" | "wing" | "leech" | "prayer" | "guard";

export interface CharmDef {
  id: CharmId;
  name: string;
  desc: string;
  /** Notch cost. */
  notch: number;
}

/** Total notches available for charms. */
export const CHARM_NOTCHES = 3;

export const CHARMS: readonly CharmDef[] = [
  { id: "mask", name: "Mask Tambahan", desc: "+25 HP maksimum", notch: 2 },
  { id: "blade", name: "Bilah Tajam", desc: "+20% damage pedang", notch: 1 },
  { id: "swift", name: "Langkah Cepat", desc: "Cooldown dash -30%", notch: 1 },
  { id: "soul", name: "Jiwa Lapar", desc: "+50% perolehan SP", notch: 1 },
  { id: "wing", name: "Sayap Bayangan", desc: "+1 lompatan udara", notch: 2 },
  { id: "leech", name: "Cakar Hisap", desc: "+2 HP tiap hit", notch: 1 },
  { id: "prayer", name: "Doa", desc: "Focus heal +10 HP", notch: 1 },
  { id: "guard", name: "Pelindung", desc: "-20% damage diterima", notch: 2 },
];

const STORAGE_KEY = "gamespace.v2.stickman-hack-slash.charms";

const VALID = new Set<string>(CHARMS.map((charm) => charm.id));

/** Notch cost of a set of charms. */
export function notchesUsed(ids: readonly CharmId[]): number {
  let total = 0;
  for (const id of ids) total += CHARMS.find((charm) => charm.id === id)?.notch ?? 1;
  return total;
}

/** Equipped charms, oldest first (empty when storage is blocked). */
export function loadCharms(): CharmId[] {
  try {
    const raw: unknown = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "[]");
    if (!Array.isArray(raw)) return [];
    const out: CharmId[] = [];
    for (const value of raw) {
      if (typeof value !== "string" || !VALID.has(value) || out.includes(value as CharmId)) continue;
      const id = value as CharmId;
      if (notchesUsed([...out, id]) > CHARM_NOTCHES) continue;
      out.push(id);
    }
    return out;
  } catch {
    return [];
  }
}

export function saveCharms(ids: readonly CharmId[]): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(ids));
  } catch {
    /* storage blocked: the choice lasts for this session only */
  }
}

/** Toggles a charm when the notch budget allows it. */
export function toggleCharm(ids: readonly CharmId[], id: CharmId): CharmId[] {
  if (ids.includes(id)) return ids.filter((charm) => charm !== id);
  if (notchesUsed([...ids, id]) > CHARM_NOTCHES) return [...ids];
  return [...ids, id];
}

/** Resolves the equipped charms into sim modifiers. */
export function charmMods(ids: readonly CharmId[]): CharmMods {
  const mods: CharmMods = { ...NO_CHARMS };
  for (const id of ids) {
    switch (id) {
      case "mask":
        mods.maxHp += 25;
        break;
      case "blade":
        mods.dmgMul += 0.2;
        break;
      case "swift":
        mods.dashCdMul *= 0.7;
        break;
      case "soul":
        mods.spGainMul += 0.5;
        break;
      case "wing":
        mods.airJumps += 1;
        break;
      case "leech":
        mods.lifesteal += 2;
        break;
      case "prayer":
        mods.focusHeal += 10;
        break;
      case "guard":
        mods.damageTakenMul *= 0.8;
        break;
    }
  }
  return mods;
}

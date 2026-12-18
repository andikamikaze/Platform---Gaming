/*
 * Crests for Stickman Hack Slash (a Silksong nod): each crest reshapes the
 * basic sword into a different fighting stance. The choice persists in
 * localStorage and resolves into plain CrestMods for the pure sim.
 */
import { type CrestMods, NO_CREST } from "./logic";

export type CrestId = "hunter" | "reaper" | "wanderer";

export interface CrestDef {
  id: CrestId;
  name: string;
  desc: string;
  /** Campaign level that opens this crest. */
  unlockLevel: number;
  mods: CrestMods;
}

export const CRESTS: readonly CrestDef[] = [
  {
    id: "hunter",
    name: "Hunter",
    desc: "Seimbang - serangan standar",
    unlockLevel: 1,
    mods: NO_CREST,
  },
  {
    id: "reaper",
    name: "Reaper",
    desc: "Lambat tapi berat - jangkauan & damage besar",
    unlockLevel: 90,
    mods: { cdMul: 1.4, rangeMul: 1.35, dmgMul: 1.45 },
  },
  {
    id: "wanderer",
    name: "Wanderer",
    desc: "Cepat & presisi - cooldown pendek",
    unlockLevel: 100,
    mods: { cdMul: 0.7, rangeMul: 0.82, dmgMul: 0.8 },
  },
];

const STORAGE_KEY = "gamespace.v2.stickman-hack-slash.crest";

export function loadCrest(): CrestId {
  try {
    const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
    return CRESTS.find((crest) => crest.id === raw)?.id ?? "hunter";
  } catch {
    return "hunter";
  }
}

export function saveCrest(id: CrestId): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, id);
  } catch {
    /* storage blocked: the choice lasts for this session only */
  }
}

export function crestDef(id: CrestId): CrestDef {
  return CRESTS.find((crest) => crest.id === id) ?? CRESTS[0]!;
}

/** True when the campaign level has opened this crest. */
export function crestUnlocked(id: CrestId, level: number): boolean {
  return Math.max(1, Math.floor(level) || 1) >= crestDef(id).unlockLevel;
}

/** Stored crest, falling back to Hunter when it is still locked. */
export function resolveCrest(level: number): CrestId {
  const stored = loadCrest();
  return crestUnlocked(stored, level) ? stored : "hunter";
}

export function crestMods(id: CrestId): CrestMods {
  return crestDef(id).mods;
}

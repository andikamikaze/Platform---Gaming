/*
 * Persisted player tank choice for Tank Battle. The main menu writes it and
 * the session reads it whenever a battle starts, so the pick survives reloads.
 */
import { MAX_TIER } from "./logic";

const KEY = "gamespace.v2.tank-battle.loadout";

function clampTier(tier: number): number {
  const n = Math.floor(Number(tier));
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(MAX_TIER, n));
}

/** Chosen starting tank tier; 0 (Scout) when nothing was saved. */
export function loadTankChoice(): number {
  try {
    return clampTier(Number(globalThis.localStorage?.getItem(KEY)));
  } catch {
    return 0;
  }
}

/** Saves the choice and returns the clamped value. */
export function saveTankChoice(tier: number): number {
  const value = clampTier(tier);
  try {
    globalThis.localStorage?.setItem(KEY, String(value));
  } catch {
    /* storage blocked: the choice lasts for this session */
  }
  return value;
}

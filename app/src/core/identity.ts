import { profileStore } from "./stores/profile";

/**
 * Display name shared by rooms and the community page. Backed by the fresh
 * v2 profile store, so legacy `gamespace_*` data is not read.
 */
export function getPlayerName(): string {
  return profileStore.getState().name.trim();
}

export function setPlayerName(name: string): void {
  profileStore.getState().setName(name);
}

export function ensurePlayerName(fallback = "Player"): string {
  return getPlayerName() || fallback;
}

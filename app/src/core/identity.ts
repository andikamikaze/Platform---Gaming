/**
 * Display name shared by rooms and the community page. It keeps the legacy
 * key on purpose so a player's name survives the rewrite; all other legacy
 * progress keys stay untouched.
 */
const NAME_KEY = "gamespace_player_name";

export function getPlayerName(): string {
  try {
    return (globalThis.localStorage?.getItem(NAME_KEY) ?? "").trim();
  } catch {
    return "";
  }
}

export function setPlayerName(name: string): void {
  const value = name.trim();
  try {
    if (value) globalThis.localStorage?.setItem(NAME_KEY, value);
    else globalThis.localStorage?.removeItem(NAME_KEY);
  } catch {
    /* storage blocked: the name stays in memory for this session */
  }
}

export function ensurePlayerName(fallback = "Player"): string {
  return getPlayerName() || fallback;
}

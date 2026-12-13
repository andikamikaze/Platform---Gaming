import { GAME_MODES, MODE_LABELS, MODE_OPTIONS } from "../data/game-modes.generated";

export { GAME_MODES, MODE_LABELS, MODE_OPTIONS };

const MODE_CATEGORY: Record<string, string> = {
  solo: "solo",
  soloBot: "soloBot",
  coopBot: "coopBot",
  versusLocal: "versus",
  versusOnline: "versus",
  team2v2: "team2v2",
  party: "party",
};

/** Curated play-mode tokens for a game (legacy game-modes.js). */
export function playModes(id: string): string[] {
  return GAME_MODES[id] ?? [];
}

/** Unique filter categories derived from the play modes. */
export function modeCategories(id: string): string[] {
  return [...new Set(playModes(id).map((token) => MODE_CATEGORY[token]).filter((value): value is string => Boolean(value)))];
}

export function modeLabels(id: string): string[] {
  return modeCategories(id).map((category) => MODE_LABELS[category] ?? category);
}

export function modeOptionLabel(value: string): string {
  return MODE_OPTIONS.find((option) => option.value === value)?.label ?? value;
}

export function modeCount(value: string, games: readonly { id: string }[]): number {
  if (value === "all") return games.length;
  return games.filter((game) => modeCategories(game.id).includes(value)).length;
}

import { LAUNCH_MODE_INFO } from "../data/game-modes.generated";
import { statsFor } from "../core/stores/stats";
import type { GameMenuAction, GameMenuData, GameMeta } from "../engine/types";
import { playModes } from "./game-modes";

export interface StandardMenuOptions {
  meta: GameMeta;
  /** Present when the host can route to the private-rooms workspace. */
  onRoom?: () => void;
  /** Opens the game's shared help dialog. */
  onHelp?: () => void;
  /** Opens the game's own guide (enemy stats, skills) when it has one. */
  onGuide?: () => void;
  /** Game-specific setup actions placed right after Start. */
  extraActions?: GameMenuAction[];
  /** Runs when Start is chosen, before the game mounts. */
  onStart?: () => void;
}

/**
 * Default main-menu content for every game: title and description come from
 * the game meta, modes from the legacy mode map, best score from local stats.
 * Games with special needs override pieces through `GameInstance.menu()`.
 */
export function standardMenuData({
  meta,
  onRoom,
  onHelp,
  onGuide,
  extraActions,
  onStart,
}: StandardMenuOptions): GameMenuData {
  const infos = [];
  const seen = new Set<string>();
  for (const token of playModes(meta.id)) {
    const info = LAUNCH_MODE_INFO[token];
    if (!info || seen.has(info.value)) continue;
    seen.add(info.value);
    infos.push(info);
  }

  const actions: GameMenuAction[] = [
    { id: "start", label: "Mulai", hint: "Buka permainan", primary: true, ...(onStart ? { onSelect: onStart } : {}) },
    ...(extraActions ?? []),
  ];
  if (onRoom && infos.some((info) => info.value === "room" || info.value === "coop")) {
    actions.push({
      id: "room",
      label: "Main di Room",
      hint: "Buat atau gabung room privat",
      keepOpen: true,
      start: false,
      onSelect: onRoom,
    });
  }
  if (onGuide) {
    actions.push({
      id: "guide",
      label: "Guide",
      hint: "Daftar enemy & skill",
      keepOpen: true,
      onSelect: onGuide,
    });
  }
  if (onHelp) {
    actions.push({ id: "help", label: "Cara main", keepOpen: true, onSelect: onHelp });
  }

  const best = statsFor(meta.id).best;
  return {
    eyebrow: meta.catLabel,
    title: meta.name,
    tagline: meta.description,
    badges: infos.map((info) => info.title),
    stats: [
      { label: "PEMAIN", value: String(meta.maxPlayers) },
      { label: "BEST", value: best > 0 ? best.toLocaleString("en-US") : "\u2014" },
    ],
    actions,
  };
}

import { h } from "../dom";
import { icon } from "./icon";
import type { GameEntry } from "../../data/types";
import { modeLabels } from "../game-modes";

/** Dark cover gradients per category, tuned for the white line icons. */
const CATEGORY_ART: Record<string, [string, string]> = {
  puzzle: ["#312e81", "#6366f1"],
  board: ["#3b0764", "#a855f7"],
  arcade: ["#7c2d12", "#f97316"],
  action: ["#7f1d1d", "#ef4444"],
  strategy: ["#064e3b", "#10b981"],
  cards: ["#1e3a8a", "#3b82f6"],
  casino: ["#713f12", "#eab308"],
  words: ["#164e63", "#06b6d4"],
  trivia: ["#4c1d95", "#8b5cf6"],
  educational: ["#14532d", "#22c55e"],
  kids: ["#831843", "#ec4899"],
  music: ["#581c87", "#c084fc"],
  sports: ["#0c4a6e", "#0ea5e9"],
  racing: ["#7c2d12", "#fb923c"],
  simulation: ["#134e4a", "#14b8a6"],
  adventure: ["#3f3f46", "#a1a1aa"],
  rpg: ["#4a044e", "#d946ef"],
  casual: ["#1e293b", "#64748b"],
};

export function artColors(game: GameEntry): [string, string] {
  return CATEGORY_ART[game.category] ?? CATEGORY_ART.casual ?? ["#1e293b", "#64748b"];
}

export function gameArt(game: GameEntry, index: number): HTMLElement {
  const [a, b] = artColors(game);
  return h(
    "div",
    { class: "game-art", style: `--art-a:${a};--art-b:${b}` },
    h("span", { class: "game-art-label", text: game.catLabel || game.category }),
    h("span", { class: "art-orbit", "aria-hidden": "true" }),
    h("span", { class: "art-glyph", "aria-hidden": "true" }, icon(game.icon)),
    h("span", { class: "art-index", text: String(index) }),
  );
}

export interface GameCardOptions {
  game: GameEntry;
  index: number;
  favorite: boolean;
  best: number;
  onPlay(): void;
  onInfo(): void;
  onFavorite(): void;
}

export function gameCard(options: GameCardOptions): HTMLElement {
  const { game } = options;
  const tags = [game.catLabel || game.category, ...modeLabels(game.id)];
  if (options.best > 0) tags.push(`Best ${options.best.toLocaleString("en-US")}`);

  return h(
    "article",
    { class: "game-card", "data-game-card": game.id },
    gameArt(game, options.index),
    h(
      "div",
      { class: "game-body" },
      h(
        "div",
        { class: "game-title-row" },
        h("h3", { text: game.name }),
        h(
          "button",
          {
            class: "favorite-button",
            type: "button",
            "aria-pressed": String(options.favorite),
            "aria-label": `${options.favorite ? "Remove" : "Add"} ${game.name} ${
              options.favorite ? "from" : "to"
            } favorites`,
            onclick: options.onFavorite,
          },
          icon("heart"),
        ),
      ),
      h("p", { class: "game-description", text: game.description }),
      h(
        "div",
        { class: "game-card-footer" },
        h(
          "div",
          { class: "game-tags" },
          ...tags.map((tag, position) =>
            h("span", {
              class: `game-tag${position === tags.length - 1 && options.best > 0 ? " game-tag-best" : ""}`,
              text: tag,
            }),
          ),
        ),
        h(
          "div",
          { class: "game-card-actions" },
          h(
            "button",
            { class: "info-button", type: "button", "aria-label": `Detail ${game.name}`, onclick: options.onInfo },
            icon("info"),
          ),
          h(
            "button",
            { class: "play-button", type: "button", onclick: options.onPlay },
            "Play ",
            icon("arrowUpRight"),
          ),
        ),
      ),
    ),
  );
}

export function pickerCard(game: GameEntry, onPlay: () => void): HTMLElement {
  const [a, b] = artColors(game);
  return h(
    "button",
    { class: "picker-card", type: "button", onclick: onPlay },
    h("span", { class: "picker-glyph", style: `--art-a:${a};--art-b:${b}` }, icon(game.icon)),
    h("span", { class: "picker-copy" }, h("strong", { text: game.name }), h("small", { text: game.catLabel || game.category })),
    h("span", { class: "picker-arrow" }, icon("arrowUpRight")),
  );
}

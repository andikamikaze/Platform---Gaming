import { h } from "../dom";
import { icon } from "./icon";
import type { GameEntry } from "../../data/types";
import { modeLabels } from "../game-modes";

/** Retro cover palettes per category, tuned for the white pixel icons. */
const CATEGORY_ART: Record<string, [string, string]> = {
  puzzle: ["#000080", "#1084D0"],
  board: ["#600060", "#A000A0"],
  arcade: ["#A00000", "#E00000"],
  action: ["#600000", "#A00000"],
  strategy: ["#003000", "#006400"],
  cards: ["#000060", "#0000A8"],
  casino: ["#604000", "#A08000"],
  words: ["#003030", "#006666"],
  trivia: ["#300030", "#600060"],
  educational: ["#003000", "#008000"],
  kids: ["#600030", "#A00050"],
  music: ["#300060", "#6000A0"],
  sports: ["#003040", "#006080"],
  racing: ["#601000", "#A03000"],
  simulation: ["#003030", "#006060"],
  adventure: ["#303030", "#606060"],
  rpg: ["#400040", "#800080"],
  casual: ["#102030", "#304050"],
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
    h(
      "div",
      { class: "game-card-title" },
      h("span", { class: "game-card-title-icon" }, icon(game.icon)),
      h("span", { class: "game-card-title-text", text: game.name }),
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
    gameArt(game, options.index),
    h(
      "div",
      { class: "game-body" },
      h("p", { class: "game-description", text: game.description }),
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
          "View Game ",
          icon("arrowRight"),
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

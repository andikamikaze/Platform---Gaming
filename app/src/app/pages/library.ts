import { GAMES } from "../../data/games.generated";
import { libraryStore, favoriteSet } from "../../core/stores/library";
import { statsFor, statsStore } from "../../core/stores/stats";
import { openLaunchDialog } from "../launch";
import { h } from "../dom";
import { icon } from "../components/icon";
import { gameCard } from "../components/game-card";
import { emptyState } from "../components/ui";
import { MODE_LABELS, MODE_OPTIONS, modeCategories, modeCount } from "../game-modes";
import type { PageContext } from "../context";
import type { GameEntry } from "../../data/types";
import type { Page } from "./types";

export function createLibraryPage(context: PageContext): Page {
  let filter = "all";
  let mode = "all";
  let query = "";

  const grid = h("div", { class: "game-grid", "aria-live": "polite" });
  const empty = h("div", {});
  const shown = h("span", { class: "game-total" });
  const chips = h("div", { class: "filter-list", role: "group", "aria-label": "Filter games" });
  const modeSelect = h("select", { class: "mode-select", "aria-label": "Filter by play mode" });
  const search = h("input", {
    class: "search-input",
    type: "search",
    placeholder: "Search games",
    "aria-label": "Search games",
  });
  search.addEventListener("input", () => {
    query = search.value;
    renderGrid();
  });
  modeSelect.addEventListener("change", () => {
    mode = modeSelect.value;
    renderGrid();
  });

  const categories = [...new Map(GAMES.map((game) => [game.category, game.catLabel || game.category])).entries()].sort(
    (a, b) => a[1].localeCompare(b[1], "en", { sensitivity: "base" }),
  );

  function filtered(): GameEntry[] {
    const favorites = favoriteSet();
    const text = query.trim().toLowerCase();
    return GAMES.filter((game) => {
      const cats = modeCategories(game.id);
      const labels = cats.map((category) => MODE_LABELS[category] ?? category);
      const haystack =
        `${game.name} ${game.description} ${game.catLabel} ${game.category} ${labels.join(" ")}`.toLowerCase();
      if (text && !haystack.includes(text)) return false;
      if (filter === "favorites" && !favorites.has(game.id)) return false;
      if (filter !== "all" && filter !== "favorites" && game.category !== filter) return false;
      if (mode !== "all" && !cats.includes(mode)) return false;
      return true;
    });
  }

  function showInfo(game: GameEntry): void {
    // The resolved legacy info table is a large chunk; load it on demand.
    void import("../game-info-dialog").then(({ showGameInfo }) =>
      showGameInfo(game, context.dialogs, statsFor(game.id).best),
    );
  }

  function renderChips(): void {
    const favorites = favoriteSet().size;
    const items = [
      { value: "all", label: "All games", count: GAMES.length, iconName: "" },
      ...categories.map(([value, label]) => ({
        value,
        label,
        count: GAMES.filter((game) => game.category === value).length,
        iconName: "",
      })),
      { value: "favorites", label: "Favorites", count: favorites, iconName: "heart" },
    ];
    chips.replaceChildren(
      ...items.map((item) => {
        const active = item.value === filter;
        return h(
          "button",
          {
            class: `filter-chip${active ? " active" : ""}`,
            type: "button",
            "aria-pressed": String(active),
            onclick: () => {
              filter = item.value;
              renderChips();
              renderGrid();
            },
          },
          item.iconName ? icon(item.iconName) : null,
          item.label,
          h("span", { text: String(item.count) }),
        );
      }),
    );
  }

  function renderModes(): void {
    const current = mode;
    modeSelect.replaceChildren(
      ...MODE_OPTIONS.map((option) =>
        h("option", { value: option.value, text: `${option.label} (${modeCount(option.value, GAMES)})` }),
      ),
    );
    modeSelect.value = current;
  }

  function renderGrid(): void {
    const favorites = favoriteSet();
    const games = filtered();
    grid.replaceChildren(
      ...games.map((game) =>
        gameCard({
          game,
          index: GAMES.indexOf(game) + 1,
          favorite: favorites.has(game.id),
          best: statsFor(game.id).best,
          onPlay: () => openLaunchDialog(game, context),
          onInfo: () => showInfo(game),
          onFavorite: () => libraryStore.getState().toggleFavorite(game.id),
        }),
      ),
    );
    shown.textContent = `${games.length} ${games.length === 1 ? "game" : "games"}`;
    empty.replaceChildren(
      ...(games.length === 0 ? [emptyState("No games found", "Try another name or category.")] : []),
    );
  }

  const unsubLibrary = libraryStore.subscribe(() => {
    renderChips();
    renderGrid();
  });
  const unsubStats = statsStore.subscribe(renderGrid);

  renderChips();
  renderModes();
  renderGrid();

  const el = h(
    "section",
    { class: "page-view", id: "library" },
    h(
      "div",
      { class: "section-heading library-heading" },
      h(
        "div",
        {},
        h("p", { class: "eyebrow", text: "THE COLLECTION" }),
        h("h2", { text: "Game library" }),
        h("p", { class: "section-description", text: "Pick a game. Choose your opponent. Start playing." }),
      ),
      shown,
    ),
    h(
      "div",
      { class: "library-toolbar" },
      h("label", { class: "mode-filter" }, icon("users"), modeSelect),
      chips,
      h("label", { class: "search-box" }, icon("search"), search),
    ),
    grid,
    empty,
  );

  return {
    el,
    destroy: () => {
      unsubLibrary();
      unsubStats();
    },
  };
}

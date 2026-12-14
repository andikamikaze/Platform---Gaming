import { GAMES } from "../../data/games.generated";
import { libraryStore, favoriteSet } from "../../core/stores/library";
import { statsFor, statsStore } from "../../core/stores/stats";
import { h } from "../dom";
import { icon } from "../components/icon";
import { gameCard } from "../components/game-card";
import { emptyState } from "../components/ui";
import { MODE_LABELS, MODE_OPTIONS, modeCategories, modeCount } from "../game-modes";
import type { PageContext } from "../context";
import type { GameEntry } from "../../data/types";
import type { Page } from "./types";

interface LibraryViewState {
  filter: string;
  mode: string;
  query: string;
  scrollTop: number;
  filtersOpen: boolean;
}

const VIEW_KEY = "gamespace.v2.library-view";

function loadView(): Partial<LibraryViewState> {
  try {
    const raw = localStorage.getItem(VIEW_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Partial<LibraryViewState> | null;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function saveView(view: LibraryViewState): void {
  try {
    localStorage.setItem(VIEW_KEY, JSON.stringify(view));
  } catch {
    /* storage blocked: filters just reset next time */
  }
}

export function createLibraryPage(context: PageContext): Page {
  const saved = loadView();
  let filter = typeof saved.filter === "string" ? saved.filter : "all";
  let mode = typeof saved.mode === "string" ? saved.mode : "all";
  let query = typeof saved.query === "string" ? saved.query : "";
  let scrollTop = typeof saved.scrollTop === "number" ? saved.scrollTop : 0;
  // Filters start hidden; the toggle in the heading brings them back.
  let filtersOpen = saved.filtersOpen === true;
  let scrollContainer: HTMLElement | null = null;
  let scrollFrame = 0;

  const persist = (resetScroll = false): void => {
    if (resetScroll && scrollContainer) {
      scrollContainer.scrollTop = 0;
      scrollTop = 0;
    }
    saveView({ filter, mode, query, scrollTop, filtersOpen });
  };

  const grid = h("div", { class: "game-grid", "aria-live": "polite" });
  // Desktop keeps the card grid; phones (portrait or short landscape) switch
  // to compact list rows.
  const listQuery =
    typeof window.matchMedia === "function"
      ? window.matchMedia("(max-width: 639px), (max-height: 480px)")
      : null;
  const syncViewMode = (): void => {
    grid.classList.toggle("game-list", listQuery?.matches === true);
  };
  syncViewMode();
  listQuery?.addEventListener("change", syncViewMode);
  const empty = h("div", {});
  const shown = h("span", { class: "game-total" });
  const chips = h("div", { class: "filter-list", role: "group", "aria-label": "Filter games" });
  const modeSelect = h("select", { class: "mode-select", "aria-label": "Filter by play mode" });
  const search = h("input", {
    class: "search-input",
    type: "search",
    placeholder: "Search games",
    "aria-label": "Search games",
    value: query,
  });
  search.addEventListener("input", () => {
    query = search.value;
    persist(true);
    syncReset();
    renderGrid();
  });
  modeSelect.addEventListener("change", () => {
    mode = modeSelect.value;
    persist(true);
    syncReset();
    renderGrid();
  });

  const resetFilters = h(
    "button",
    { class: "filter-chip reset-filters", type: "button", onclick: () => resetView() },
    icon("rotateCcw"),
    "Reset",
  );

  const filtersToggle = h(
    "button",
    {
      class: "filter-chip filter-toggle",
      type: "button",
      "aria-expanded": String(filtersOpen),
      "aria-controls": "library-filters",
    },
    icon(filtersOpen ? "chevronUp" : "chevronDown"),
    h("span", { text: "Filters" }),
  );

  const toolbar = h(
    "div",
    { class: "library-toolbar", id: "library-filters" },
    h("label", { class: "mode-filter" }, icon("users"), modeSelect),
    chips,
    h("label", { class: "search-box" }, icon("search"), search),
  );

  const syncFiltersToggle = (): void => {
    filtersToggle.setAttribute("aria-expanded", String(filtersOpen));
    filtersToggle.replaceChildren(
      icon(filtersOpen ? "chevronUp" : "chevronDown"),
      h("span", { text: "Filters" }),
    );
    toolbar.hidden = !filtersOpen;
  };

  filtersToggle.addEventListener("click", () => {
    filtersOpen = !filtersOpen;
    syncFiltersToggle();
    persist();
  });

  const categories = [...new Map(GAMES.map((game) => [game.category, game.catLabel || game.category])).entries()].sort(
    (a, b) => a[1].localeCompare(b[1], "en", { sensitivity: "base" }),
  );

  // A stored filter may belong to a game that was removed since the last visit.
  const validFilters = new Set(["all", "favorites", ...categories.map(([value]) => value)]);
  if (!validFilters.has(filter)) filter = "all";
  const validModes = new Set(MODE_OPTIONS.map((option) => option.value));
  if (!validModes.has(mode)) mode = "all";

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
              persist(true);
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
    syncReset();
  }

  function syncReset(): void {
    resetFilters.disabled = filter === "all" && mode === "all" && !query.trim();
  }

  function resetView(): void {
    filter = "all";
    mode = "all";
    query = "";
    search.value = "";
    modeSelect.value = "all";
    persist(true);
    renderChips();
    renderGrid();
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
          onPlay: () => context.navigate(`/play/${game.id}`),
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
  syncFiltersToggle();

  const el = h(
    "section",
    { class: "page-view", id: "library" },
    h(
      "div",
      { class: "library-sticky" },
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
        h("div", { class: "library-heading-tools" }, filtersToggle, resetFilters, shown),
      ),
      toolbar,
    ),
    grid,
    empty,
  );

  const onScroll = (): void => {
    if (scrollFrame) return;
    scrollFrame = requestAnimationFrame(() => {
      scrollFrame = 0;
      scrollTop = scrollContainer?.scrollTop ?? 0;
      saveView({ filter, mode, query, scrollTop, filtersOpen });
    });
  };

  return {
    el,
    mounted: () => {
      scrollContainer = el.closest<HTMLElement>(".window-body");
      if (!scrollContainer) return;
      scrollContainer.scrollTop = scrollTop;
      scrollContainer.addEventListener("scroll", onScroll, { passive: true });
    },
    destroy: () => {
      unsubLibrary();
      unsubStats();
      listQuery?.removeEventListener("change", syncViewMode);
      if (scrollFrame) cancelAnimationFrame(scrollFrame);
      scrollContainer?.removeEventListener("scroll", onScroll);
    },
  };
}

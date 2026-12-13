import { GAMES } from "../../data/games.generated";
import { libraryStore } from "../../core/stores/library";
import { openLaunchDialog } from "../launch";
import { h } from "../dom";
import { icon } from "../components/icon";
import { pickerCard } from "../components/game-card";
import { emptyState, pageHeading } from "../components/ui";
import type { PageContext } from "../context";
import type { Page } from "./types";

export function createPlayHubPage(context: PageContext): Page {
  const recentGrid = h("div", { class: "recent-list" });
  const favoritesGrid = h("div", { class: "recent-list" });

  const byId = new Map(GAMES.map((game) => [game.id, game]));

  function render(): void {
    const { recent, favorites } = libraryStore.getState();
    const recentGames = recent.map((id) => byId.get(id)).filter((game) => game !== undefined);
    const favoriteGames = favorites.map((id) => byId.get(id)).filter((game) => game !== undefined);

    recentGrid.replaceChildren(
      ...(recentGames.length
        ? recentGames.map((game) => pickerCard(game, () => openLaunchDialog(game, context)))
        : [
            emptyState(
              "No recent games",
              "Your recently played games will appear here after your first session.",
            ),
          ]),
    );
    favoritesGrid.replaceChildren(
      ...(favoriteGames.length
        ? favoriteGames.map((game) => pickerCard(game, () => openLaunchDialog(game, context)))
        : [emptyState("No favorites yet", "Use the heart on a game card to save it here.")]),
    );
  }

  const unsubscribe = libraryStore.subscribe(render);
  render();

  const el = h(
    "section",
    { class: "page-view" },
    pageHeading("WORKSPACE / PLAY", "Play", "Jump back into a game you played recently, or open one of your favorites."),
    h(
      "aside",
      { class: "recent-panel" },
      h(
        "div",
        { class: "recent-panel-heading" },
        h("p", { class: "eyebrow", text: "YOUR SPACE" }),
        h("h2", { text: "Recently played" }),
        h("p", { text: "Games you have opened on this device." }),
      ),
      recentGrid,
      h(
        "section",
        { class: "favorites-panel" },
        h(
          "div",
          { class: "recent-panel-heading" },
          h("p", { class: "eyebrow", text: "YOUR SPACE" }),
          h("h2", { text: "Favorites" }),
          h("p", { text: "Games you saved with the heart button." }),
        ),
        favoritesGrid,
      ),
    ),
    h(
      "div",
      { class: "page-card page-card-soft play-browse" },
      h("p", { class: "eyebrow", text: "LOOKING FOR MORE?" }),
      h("h3", { text: "Browse the full library" }),
      h("p", { text: "All available games live in one catalog with search and filters." }),
      h(
        "button",
        { class: "text-action", type: "button", onclick: () => context.navigate("/library") },
        "Open game library",
        icon("arrowUpRight"),
      ),
    ),
  );

  return { el, destroy: () => unsubscribe() };
}

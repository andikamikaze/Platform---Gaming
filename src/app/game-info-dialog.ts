import { h } from "./dom";
import { GAME_INFO } from "../data/game-info.generated";
import type { GameEntry } from "../data/types";
import type { DialogHost } from "./components/dialog";

/** Info dialog is lazy-loaded: the resolved legacy data is a big chunk. */
export function showGameInfo(game: GameEntry, dialogs: DialogHost, best: number): void {
  const info = GAME_INFO[game.id];
  const badges = h(
    "div",
    { class: "info-badges" },
    h("span", { class: "game-tag", text: game.catLabel || game.category }),
    best > 0 ? h("span", { class: "game-tag", text: `Best ${best.toLocaleString("en-US")}` }) : null,
  );
  const list = (title: string, items: string[]): HTMLElement | null =>
    items.length
      ? h(
          "div",
          {},
          h("h3", { class: "info-section-title", text: title }),
          h("ul", { class: "info-list" }, ...items.map((item) => h("li", { text: item }))),
        )
      : null;

  dialogs.open({
    title: game.name,
    eyebrow: game.catLabel || game.category,
    wide: true,
    body: h(
      "div",
      { class: "info-copy" },
      badges,
      h("p", { text: info?.overview ?? game.description }),
      list("Musuh / rintangan", info?.obstacles ?? []),
      list("Mode", info?.modes ?? []),
      h("h3", { class: "info-section-title", text: "Kontrol" }),
      h("p", { text: info?.controls ?? "Keyboard, mouse, dan touch pad." }),
    ),
  });
}

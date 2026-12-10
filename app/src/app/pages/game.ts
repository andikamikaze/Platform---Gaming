import { GAMES } from "../../data/games.generated";
import { hasGameLoader } from "../../games/registry";
import { h } from "../dom";
import { migrationStatus } from "../migration-status";
import { navigate } from "../router";
import type { Page } from "./types";

export function createGamePage(id: string): Page {
  const game = GAMES.find((entry) => entry.id === id);
  if (!game) return createNotFoundPage(`/game/${id}`);

  const status = migrationStatus(game.id);
  const el = h(
    "section",
    { class: "page" },
    h(
      "header",
      { class: "page-header" },
      h(
        "div",
        {},
        h("p", { class: "eyebrow", text: game.catLabel }),
        h("h1", { text: game.name }),
        h("p", { class: "lede", text: game.description }),
      ),
      h("button", { class: "button", type: "button", onclick: () => navigate("/audit") }, "Audit"),
    ),
    h(
      "div",
      { class: "panel" },
      h("span", { class: `status status-${status}`, text: status }),
      h("p", {
        text:
          status === "legacy"
            ? "Game ini masih memakai runtime lama. Setelah dimigrasi, halaman ini akan me-mount GameShell + Phaser."
            : "Game ini sudah memakai runtime Phaser.",
      }),
      hasGameLoader(game.id)
        ? h(
            "button",
            { class: "button", type: "button", onclick: () => navigate(`/play/${game.id}`) },
            "Play",
          )
        : null,
      h("dl", { class: "meta-list" },
        h("div", {}, h("dt", { text: "ID" }), h("dd", { text: game.id })),
        h("div", {}, h("dt", { text: "Kategori" }), h("dd", { text: game.category })),
        h("div", {}, h("dt", { text: "Legacy module" }), h("dd", { text: game.legacyModule })),
        h("div", {}, h("dt", { text: "Best key" }), h("dd", { text: game.bestKey ?? "—" })),
      ),
    ),
  );

  return { el, destroy: () => {} };
}

export function createNotFoundPage(path: string): Page {
  const el = h(
    "section",
    { class: "page" },
    h("p", { class: "eyebrow", text: "404" }),
    h("h1", { text: "Halaman tidak ditemukan" }),
    h("p", { class: "lede", text: path }),
    h("button", { class: "button", type: "button", onclick: () => navigate("/") }, "Kembali ke dashboard"),
  );
  return { el, destroy: () => {} };
}

import { settingsStore, type ThemeMode } from "../../core/stores/settings";
import { GAMES } from "../../data/games.generated";
import { h } from "../dom";
import { migrationCounts } from "../migration-status";
import { navigate } from "../router";
import type { Page } from "./types";

const THEME_ORDER: ThemeMode[] = ["system", "light", "dark"];

export function createDashboardPage(): Page {
  const categories = new Set(GAMES.map((game) => game.category)).size;
  const counts = migrationCounts();

  const themeButton = h("button", { class: "button", type: "button" });
  const syncTheme = (): void => {
    themeButton.textContent = `Theme: ${settingsStore.getState().theme}`;
  };
  themeButton.addEventListener("click", () => {
    const current = settingsStore.getState().theme;
    const next = THEME_ORDER[(THEME_ORDER.indexOf(current) + 1) % THEME_ORDER.length] ?? "system";
    settingsStore.getState().setTheme(next);
  });
  const unsubscribeTheme = settingsStore.subscribe(syncTheme);
  syncTheme();

  const stat = (value: string, label: string): HTMLElement =>
    h("div", { class: "stat-card" }, h("strong", { text: value }), h("span", { text: label }));

  const action = (title: string, description: string, onClick: () => void): HTMLElement =>
    h(
      "button",
      { class: "home-action", type: "button", onclick: onClick },
      h("span", { class: "home-action-title", text: title }),
      h("span", { class: "home-action-desc", text: description }),
    );

  const el = h(
    "section",
    { class: "page" },
    h(
      "header",
      { class: "page-header" },
      h(
        "div",
        {},
        h("p", { class: "eyebrow", text: "Game Platform" }),
        h("h1", { text: "Rewrite dashboard" }),
        h("p", {
          class: "lede",
          text: "Fondasi Phaser + TypeScript. Versi lama tetap jalan di root sampai cutover.",
        }),
      ),
      themeButton,
    ),
    h(
      "div",
      { class: "stat-grid" },
      stat(String(GAMES.length), "game"),
      stat(String(categories), "kategori"),
      stat(String(counts.migrated), "migrated"),
      stat(String(counts.legacy), "legacy"),
    ),
    h(
      "div",
      { class: "home-actions" },
      action("Private Rooms", "Buat atau join room online, lalu main bersama lewat kode 6 karakter.", () => navigate("/rooms")),
      action("Game Audit", `Mainkan dan test logic/UI/gameplay semua ${GAMES.length} game langsung di browser.`, () => navigate("/audit")),
      action("Engine Smoke Test", "Cek Phaser, resize, input, HUD, dan pause berjalan.", () => navigate("/smoke")),
    ),
    h("p", {
      class: "note",
      text: "Progress pemain lama sengaja di-reset. Data baru memakai namespace gamespace.v2.*.",
    }),
  );

  return { el, destroy: () => unsubscribeTheme() };
}

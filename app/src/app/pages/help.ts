import { h } from "../dom";
import { icon } from "../components/icon";
import { pageHeading } from "../components/ui";
import type { PageContext } from "../context";
import type { Page } from "./types";

interface ModeRow {
  aspect: string;
  cells: string[];
}

const MODE_COLUMNS = ["Solo", "Solo VS Bot", "Coop VS Bot", "2-4 Player Versus", "2vs2 Team", "Party Games"];

const MODE_ROWS: ModeRow[] = [
  { aspect: "Konsep", cells: ["Bermain sendiri", "Pemain melawan AI", "Pemain bekerja sama melawan AI", "Pemain saling melawan", "Dua tim saling melawan", "Permainan sosial / mini-games"] },
  { aspect: "Jumlah pemain manusia", cells: ["1", "1", "2-4+", "2-4", "4 (2+2)", "2-8+"] },
  { aspect: "Lawan utama", cells: ["Environment / sistem", "AI / Bot", "AI / Bot / Environment", "Pemain lain", "Tim lawan", "Pemain lain / tantangan"] },
  { aspect: "AI / Bot", cells: ["Optional", "Wajib", "Wajib", "Optional", "Optional", "Optional"] },
  { aspect: "Kerja sama pemain", cells: ["Tidak", "Tidak", "Ya", "Tidak wajib", "Ya", "Tergantung game"] },
  { aspect: "Kompetisi PvP", cells: ["Tidak", "Tidak", "Tidak", "Ya", "Ya", "Biasanya ya"] },
  { aspect: "Multiplayer", cells: ["Tidak wajib", "Tidak wajib", "Ya", "Ya", "Ya", "Ya"] },
  { aspect: "Local Multiplayer", cells: ["Tidak", "Tidak", "Ya", "Ya", "Ya", "Ya"] },
  { aspect: "Online Multiplayer", cells: ["Optional", "Optional", "Ya", "Ya", "Ya", "Ya"] },
  { aspect: "Split Screen", cells: ["Tidak", "Tidak", "Optional", "Optional", "Optional", "Optional"] },
  { aspect: "Hot Seat", cells: ["Tidak wajib", "Tidak wajib", "Tidak umum", "Bisa", "Bisa", "Sering"] },
  { aspect: "Matchmaking", cells: ["Tidak", "Tidak wajib", "Optional", "Optional / Ya", "Optional / Ya", "Optional / Ya"] },
];

const GLOSSARY: Array<[string, string]> = [
  ["Own Screen", "Setiap pemain punya layar sendiri, biasanya di perangkat masing-masing."],
  ["Split Screen", "Beberapa pemain berbagi satu layar fisik yang dibagi menjadi beberapa area."],
  ["Shared Screen", "Semua pemain melihat kamera atau area game yang sama."],
  ["Hot Seat", "Pemain bergiliran memakai satu perangkat, bukan bermain bersamaan."],
  ["LAN", "Multiplayer lewat jaringan lokal tanpa server internet publik."],
];

export function createHelpPage(context: PageContext): Page {
  const card = (iconName: string, title: string, copy: string, actionLabel: string, onClick: () => void): HTMLElement =>
    h(
      "article",
      { class: "page-card help-card" },
      h("span", { class: "help-icon" }, icon(iconName)),
      h("h2", { text: title }),
      h("p", { text: copy }),
      h("button", { class: "text-action", type: "button", onclick: onClick }, actionLabel, icon("arrowUpRight")),
    );

  const el = h(
    "section",
    { class: "page-view" },
    pageHeading("PREFERENCES", "Help & Support", "Quick answers for using Game Space."),
    h(
      "div",
      { class: "help-grid" },
      card("play", "Play against AI", "Open Play, choose a game, then pick Solo or Solo VS Bot. This mode runs locally in your browser.", "Go to Play", () => context.navigate("/play")),
      card("users", "Play with a friend", "Create a private room and share its six-character code. Your friend can join from another browser.", "Create a room", () => context.navigate("/rooms")),
      card("settings", "Online setup", "Online rooms use Firebase configuration and anonymous authentication. Configure it from the environment file.", "Open Settings", () => context.navigate("/settings")),
      card("users", "Meet the community", "Open Community to find groups, share posts, and RSVP to game nights.", "Open Community", () => context.navigate("/community")),
      card("clock", "Local data", "Favorites, recently played games, session counts, and preferences are stored in this browser's local storage.", "Manage local data", () => context.navigate("/settings")),
    ),
    h(
      "div",
      { class: "page-card table-card help-table-card" },
      h(
        "div",
        { class: "table-card-heading" },
        h("div", {}, h("h2", { text: "Game mode categories" }), h("p", { text: "Comparison of modes by players, teams, opponents, and multiplayer support." })),
      ),
      h(
        "div",
        { class: "responsive-table" },
        h(
          "table",
          { class: "history-table mode-table" },
          h("thead", {}, h("tr", {}, h("th", { scope: "col", text: "Aspek" }), ...MODE_COLUMNS.map((column) => h("th", { scope: "col", text: column })))),
          h(
            "tbody",
            {},
            ...MODE_ROWS.map((row) =>
              h("tr", {}, h("th", { scope: "row", text: row.aspect }), ...row.cells.map((cell) => h("td", { text: cell }))),
            ),
          ),
        ),
      ),
      h(
        "div",
        { class: "mode-notes" },
        h("h3", { text: "Glossary" }),
        h(
          "dl",
          {},
          ...GLOSSARY.map(([term, definition]) =>
            h("div", { class: "mode-note" }, h("dt", { text: term }), h("dd", { text: definition })),
          ),
        ),
      ),
    ),
  );

  return { el, destroy: () => {} };
}

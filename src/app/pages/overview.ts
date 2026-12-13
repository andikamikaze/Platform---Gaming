import { h } from "../dom";
import { GAMES } from "../../data/games.generated";
import { statsStore, totalRooms, totalSessions } from "../../core/stores/stats";
import { statCard } from "../components/ui";
import { icon } from "../components/icon";
import type { Page } from "./types";

export interface OverviewContext {
  navigate(path: string): void;
}

function quickAction(
  iconName: string,
  title: string,
  copy: string,
  tone: string,
  onClick: () => void,
): HTMLElement {
  return h(
    "button",
    { class: "quick-action", type: "button", onclick: onClick },
    h("span", { class: `quick-symbol quick-symbol-${tone}` }, icon(iconName)),
    h("span", { class: "quick-copy" }, h("strong", { text: title }), h("small", { text: copy })),
    h("span", { class: "quick-arrow" }, icon("arrowUpRight")),
  );
}

export function createOverviewPage(context: OverviewContext): Page {
  const available = h("strong", { class: "stat-value" });
  const played = h("strong", { class: "stat-value" });
  const rooms = h("strong", { class: "stat-value" });

  const sync = (): void => {
    available.textContent = String(GAMES.length).padStart(2, "0");
    played.textContent = String(totalSessions()).padStart(2, "0");
    rooms.textContent = String(totalRooms()).padStart(2, "0");
  };
  const unsubscribe = statsStore.subscribe(sync);
  sync();

  const el = h(
    "section",
    { class: "page-view" },
    h(
      "section",
      { class: "welcome-row" },
      h(
        "div",
        {},
        h("p", { class: "eyebrow", text: "YOUR GAME SPACE" }),
        h("h1", {}, "What are we playing ", h("span", { text: "today?" })),
        h("p", {
          class: "welcome-copy",
          text: "Choose a quick match, challenge the AI, or make a room for a friend.",
        }),
      ),
      h(
        "button",
        {
          class: "button button-primary",
          type: "button",
          onclick: () => context.navigate("/rooms"),
        },
        icon("plus"),
        "Create a room",
      ),
    ),
    h(
      "section",
      { class: "stats-grid", "aria-label": "Your gaming activity" },
      statCard({ label: "Available games", value: available, foot: "Ready to play", iconName: "layoutDashboard" }),
      statCard({ label: "Games played", value: played, foot: "Saved on this device", iconName: "arrowUpRight" }),
      statCard({ label: "Rooms created", value: rooms, foot: "This browser profile", iconName: "users" }),
    ),
    h(
      "section",
      { class: "quick-section", "aria-labelledby": "quickTitle" },
      h(
        "div",
        { class: "section-heading" },
        h(
          "div",
          {},
          h("p", { class: "eyebrow", text: "GET STARTED" }),
          h("h2", { id: "quickTitle", text: "Jump right in" }),
        ),
        h("span", { class: "section-hint", text: "A few ways to start" }),
      ),
      h(
        "div",
        { class: "quick-grid" },
        quickAction("play", "Play", "Choose a game and start a match", "violet", () => context.navigate("/play")),
        quickAction("plus", "Create a private room", "Invite a friend with a room code", "green", () =>
          context.navigate("/rooms"),
        ),
        quickAction("arrowUpRight", "Rooms", "Join a friend with an invite code", "amber", () =>
          context.navigate("/rooms"),
        ),
        quickAction("layoutDashboard", "Game library", "Browse all available games", "violet", () =>
          context.navigate("/library"),
        ),
        quickAction("users", "Community", "Meet players, share posts, join events", "green", () =>
          context.navigate("/community"),
        ),
      ),
    ),
  );

  return { el, destroy: () => unsubscribe() };
}

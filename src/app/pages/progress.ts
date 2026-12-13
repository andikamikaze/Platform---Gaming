import { GAMES } from "../../data/games.generated";
import {
  activeEntries,
  bestOverall,
  statsStore,
  totalRooms,
  totalSessions,
  totalWins,
  uniqueGamesPlayed,
} from "../../core/stores/stats";
import { h } from "../dom";
import { icon } from "../components/icon";
import { pageHeading } from "../components/ui";
import type { Page } from "./types";

const byId = new Map(GAMES.map((game) => [game.id, game]));

function gameName(id: string): string {
  return byId.get(id)?.name ?? id;
}

export function createProgressPage(): Page {
  const historyList = h("div", { class: "history-list" });
  const totalValue = h("strong", { class: "stat-value" });
  const uniqueValue = h("strong", { class: "stat-value" });
  const roomsValue = h("strong", { class: "stat-value" });
  const usageList = h("div", { class: "usage-list" });
  const achievementGrid = h("div", { class: "achievement-grid" });

  function renderHistory(): void {
    const rows = activeEntries();
    historyList.replaceChildren(
      ...(rows.length
        ? rows.map((row) =>
            h(
              "article",
              { class: "history-list-row" },
              h(
                "div",
                { class: "history-list-top" },
                h("strong", { text: gameName(row.id) }),
                h("span", {
                  class: "history-sessions",
                  text: `${row.sessions} ${row.sessions === 1 ? "session" : "sessions"}`,
                }),
              ),
              h(
                "div",
                { class: "history-list-meta" },
                h("span", { text: `Best ${row.best > 0 ? row.best.toLocaleString("en-US") : "—"}` }),
                h("span", { text: `${row.wins}W / ${row.losses}L` }),
              ),
            ),
          )
        : [h("p", { class: "usage-empty", text: "No play history yet. Start a game to create your first entry." })]),
    );
  }

  function renderStats(): void {
    const total = totalSessions();
    const unique = uniqueGamesPlayed();
    totalValue.textContent = String(total).padStart(2, "0");
    uniqueValue.textContent = `${unique}/${GAMES.length}`;
    roomsValue.textContent = String(totalRooms()).padStart(2, "0");

    const rows = activeEntries();
    usageList.replaceChildren(
      ...(rows.length
        ? rows.map((row) => {
            const percent = total ? Math.round((row.sessions / total) * 100) : 0;
            const best = row.best > 0 ? ` · Best ${row.best.toLocaleString("en-US")}` : "";
            return h(
              "div",
              { class: "usage-row" },
              h(
                "div",
                { class: "usage-meta" },
                h("strong", { text: gameName(row.id) }),
                h("span", { text: `${row.sessions} ${row.sessions === 1 ? "session" : "sessions"}${best}` }),
              ),
              h("div", { class: "usage-track" }, h("span", { style: `width:${percent}%` })),
            );
          })
        : [
            h("p", {
              class: "usage-empty",
              text: "No sessions recorded yet on this device. Start a game to build your statistics.",
            }),
          ]),
    );
  }

  function renderAchievements(): void {
    const total = totalSessions();
    const unique = uniqueGamesPlayed();
    const rooms = totalRooms();
    const wins = totalWins();
    const best = bestOverall();
    const explorerTarget = Math.min(10, GAMES.length);
    const achievements = [
      { title: "First Session", description: "Start your first game.", current: Math.min(total, 1), target: 1, reward: "1 session" },
      { title: "Curious Explorer", description: `Try ${explorerTarget} different games.`, current: Math.min(unique, explorerTarget), target: explorerTarget, reward: `${explorerTarget} games` },
      { title: "Regular Player", description: "Start ten game sessions.", current: Math.min(total, 10), target: 10, reward: "10 sessions" },
      { title: "Room Host", description: "Create your first private room.", current: Math.min(rooms, 1), target: 1, reward: "1 room" },
      { title: "First Victory", description: "Win any game once.", current: Math.min(wins, 1), target: 1, reward: "1 win" },
      { title: "High Scorer", description: "Set a best score in any game.", current: best > 0 ? 1 : 0, target: 1, reward: "1 record" },
    ];
    achievementGrid.replaceChildren(
      ...achievements.map((item) => {
        const complete = item.current >= item.target;
        const percent = Math.min(100, Math.round((item.current / item.target) * 100));
        return h(
          "article",
          { class: `page-card achievement-card${complete ? " is-earned" : ""}` },
          h(
            "div",
            { class: "achievement-top" },
            h("span", { class: "achievement-symbol" }, icon(complete ? "check" : "star")),
            h("span", { class: "achievement-state", text: complete ? "UNLOCKED" : "IN PROGRESS" }),
          ),
          h("h2", { text: item.title }),
          h("p", { text: item.description }),
          h("div", { class: "achievement-progress" }, h("span", { style: `width:${percent}%` })),
          h("small", { text: `${item.current}/${item.target} ${item.reward}` }),
        );
      }),
    );
  }

  function render(): void {
    renderHistory();
    renderStats();
    renderAchievements();
  }

  const unsubscribe = statsStore.subscribe(render);
  render();

  const el = h(
    "section",
    { class: "page-view" },
    pageHeading("YOUR SPACE", "Progress", "A local snapshot of everything you have played on this device."),
    h(
      "div",
      { class: "progress-layout" },
      h(
        "section",
        { class: "page-card progress-card" },
        h(
          "div",
          { class: "progress-card-heading" },
          h("h2", { text: "Play History" }),
          h("p", { text: "Sessions started on this browser." }),
        ),
        historyList,
        h("p", { class: "page-footnote", text: "Tracks sessions started, not exact timestamps." }),
      ),
      h(
        "section",
        { class: "page-card progress-card" },
        h(
          "div",
          { class: "progress-card-heading" },
          h("h2", { text: "My Statistics" }),
          h("p", { text: "A snapshot of your local activity." }),
        ),
        h(
          "div",
          { class: "progress-stat-grid" },
          h("article", { class: "stat-card" }, h("span", { class: "stat-label", text: "Total sessions" }), totalValue),
          h("article", { class: "stat-card" }, h("span", { class: "stat-label", text: "Games explored" }), uniqueValue),
          h("article", { class: "stat-card" }, h("span", { class: "stat-label", text: "Rooms created" }), roomsValue),
        ),
        h(
          "div",
          { class: "progress-subheading" },
          h("h3", { text: "Sessions by game" }),
          h("p", { text: "Compare how often you have launched each title." }),
        ),
        usageList,
      ),
      h(
        "section",
        { class: "page-card progress-card" },
        h(
          "div",
          { class: "progress-card-heading" },
          h("h2", { text: "Achievements" }),
          h("p", { text: "Small milestones from local activity." }),
        ),
        achievementGrid,
        h("p", {
          class: "page-footnote",
          text: "Progress is calculated locally and is not synced to a cloud profile.",
        }),
      ),
    ),
  );

  return { el, destroy: () => unsubscribe() };
}

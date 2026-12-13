import { ensurePlayerName, setPlayerName } from "../../core/identity";
import { hasFirebaseConfig } from "../../core/firebase/client";
import { createFirestoreRoom, joinFirestoreRoom } from "../../core/rooms/firestore-room";
import { RoomSession } from "../../core/rooms/room-session";
import type { RoomContext, RoomPlayer } from "../../core/rooms/types";
import {
  clearRoomResume,
  leaveActiveRoom,
  readRoomResume,
  roomStore,
  saveRoomResume,
} from "../../core/stores/room";
import { GAMES } from "../../data/games.generated";
import { ROOM_GAMES } from "../../games/registry";
import { statsStore } from "../../core/stores/stats";
import { h } from "../dom";
import { icon } from "../components/icon";
import { navigate } from "../router";
import type { Page } from "./types";

function gameName(id: string): string {
  return GAMES.find((game) => game.id === id)?.name ?? id;
}

function toContext(session: RoomSession<unknown, unknown>): RoomContext<unknown, unknown> {
  return session;
}

export function createRoomsPage(): Page {
  const nameInput = h("input", {
    class: "input",
    type: "text",
    value: ensurePlayerName(),
    placeholder: "Your name",
    maxlength: 20,
  });

  const gameSelect = h(
    "select",
    { class: "input" },
    ...Object.keys(ROOM_GAMES).map((id) => h("option", { value: id, text: gameName(id) })),
  );

  const codeInput = h("input", {
    class: "input",
    type: "text",
    placeholder: "ABC123",
    maxlength: 6,
    autocapitalize: "characters",
  });

  const message = h("p", { class: "note" });
  const activeSlot = h("div", {});
  const resumeSlot = h("div", {});

  let busy = false;
  let stopPlayers: (() => void) | null = null;

  const say = (text: string): void => {
    message.textContent = text;
  };

  const playerLine = (player: RoomPlayer, me: number): string => {
    const tag = player.role === "host" ? " (host)" : "";
    const you = player.seat === me ? " \u2190 you" : "";
    return `P${player.seat + 1} \u00b7 ${player.name}${tag}${you}`;
  };

  const renderActive = (): void => {
    stopPlayers?.();
    stopPlayers = null;
    activeSlot.replaceChildren();
    resumeSlot.replaceChildren();

    const active = roomStore.getState().active;
    if (!active) {
      const resume = readRoomResume();
      if (resume) {
        resumeSlot.append(
          h(
            "div",
            { class: "panel" },
            h("h2", { text: "Room sebelumnya" }),
            h("p", {
              text: `Kode ${resume.code} \u00b7 ${gameName(resume.gameId)}. Koneksi hilang saat reload?`,
            }),
            h(
              "div",
              { class: "home-actions" },
              h(
                "button",
                {
                  class: "button",
                  type: "button",
                  onclick: () => {
                    void reconnect(resume.code);
                  },
                },
                "Reconnect",
              ),
              h(
                "button",
                {
                  class: "button",
                  type: "button",
                  onclick: () => {
                    clearRoomResume();
                    renderActive();
                  },
                },
                "Forget",
              ),
            ),
          ),
        );
      }
      return;
    }

    const players = h("ul", { class: "room-players" });
    const seatText = h("p");
    const syncPlayers = (list: RoomPlayer[]): void => {
      players.replaceChildren(
        ...list.map((player) => h("li", { text: playerLine(player, active.seat) })),
      );
      seatText.textContent = `${gameName(active.gameId)} \u00b7 ${active.maxPlayers} pemain maksimal \u00b7 kamu di seat P${active.seat + 1}.`;
    };
    syncPlayers(active.players());
    stopPlayers = active.onPlayers(syncPlayers);

    activeSlot.append(
      h(
        "div",
        { class: "panel" },
        h("h2", { text: `Room ${active.code}` }),
        seatText,
        players,
        h(
          "div",
          { class: "home-actions" },
          h(
            "button",
            {
              class: "button",
              type: "button",
              onclick: () => navigate(`/play/${active.gameId}`),
            },
            "Open game",
          ),
          active.isHost
            ? h(
                "button",
                {
                  class: "button",
                  type: "button",
                  onclick: () => active.swapSeats(),
                },
                "Swap seats",
              )
            : null,
          h(
            "button",
            {
              class: "button danger",
              type: "button",
              onclick: () => {
                void leave();
              },
            },
            "Leave room",
          ),
        ),
      ),
    );
  };

  const setBusy = (value: boolean): void => {
    busy = value;
    for (const button of actionButtons) button.disabled = value;
  };

  const actionButtons: HTMLButtonElement[] = [];

  const openRoom = (session: RoomSession<unknown, unknown>): void => {
    const context = toContext(session);
    roomStore.getState().setActive(context);
    saveRoomResume({ code: context.code, gameId: context.gameId });
    navigate(`/play/${context.gameId}`);
  };

  const create = async (): Promise<void> => {
    if (busy) return;
    const name = nameInput.value.trim() || "Player";
    setPlayerName(name);
    const gameId = gameSelect.value;
    setBusy(true);
    try {
      const adapter = await createFirestoreRoom({
        gameId,
        playerName: name,
        maxPlayers: ROOM_GAMES[gameId]?.maxPlayers ?? 2,
      });
      openRoom(new RoomSession(adapter));
      statsStore.getState().recordRoom();
    } catch (error) {
      say(error instanceof Error ? error.message : String(error));
      setBusy(false);
    }
  };

  const join = async (): Promise<void> => {
    if (busy) return;
    const name = nameInput.value.trim() || "Player";
    setPlayerName(name);
    setBusy(true);
    try {
      const adapter = await joinFirestoreRoom(codeInput.value, name);
      openRoom(new RoomSession(adapter));
    } catch (error) {
      say(error instanceof Error ? error.message : String(error));
      setBusy(false);
    }
  };

  const reconnect = async (code: string): Promise<void> => {
    if (busy) return;
    const name = nameInput.value.trim() || ensurePlayerName();
    setPlayerName(name);
    setBusy(true);
    try {
      const adapter = await joinFirestoreRoom(code, name);
      openRoom(new RoomSession(adapter));
    } catch (error) {
      say(error instanceof Error ? error.message : String(error));
      setBusy(false);
    }
  };

  const leave = async (): Promise<void> => {
    await leaveActiveRoom();
    say("Keluar dari room.");
    renderActive();
  };

  const createButton = h(
    "button",
    { class: "button", type: "button", onclick: () => void create() },
    "Create room",
  );
  const joinButton = h(
    "button",
    { class: "button", type: "button", onclick: () => void join() },
    "Join room",
  );
  actionButtons.push(createButton, joinButton);

  const el = h(
    "section",
    { class: "page-view" },
    h(
      "div",
      { class: "subpage-heading" },
      h(
        "div",
        {},
        h("p", { class: "eyebrow", text: "WORKSPACE / MULTIPLAYER" }),
        h("h1", { text: "Rooms" }),
        h("p", {
          class: "welcome-copy",
          text: "Create a private room or join a friend with an invite code.",
        }),
      ),
    ),
    hasFirebaseConfig()
      ? null
      : h("p", {
          class: "note",
          text: "Firebase belum dikonfigurasi. Isi .env.local dari .env.example untuk memakai room online.",
        }),
    h(
      "section",
      { class: "room-create-section" },
      h(
        "div",
        { class: "section-heading" },
        h(
          "div",
          {},
          h("p", { class: "eyebrow", text: "GET STARTED" }),
          h("h2", { text: "Create a Room" }),
          h("p", { class: "section-description", text: "Host a private match in three short steps." }),
        ),
        createButton,
      ),
      h(
        "div",
        { class: "room-steps" },
        h("div", { class: "room-step" }, h("span", { text: "01" }), h("strong", { text: "Choose a game" }), h("small", { text: "Select the game you want to host." })),
        h("div", { class: "room-step" }, h("span", { text: "02" }), h("strong", { text: "Create a room" }), h("small", { text: "The platform creates a private invite code." })),
        h("div", { class: "room-step" }, h("span", { text: "03" }), h("strong", { text: "Invite a friend" }), h("small", { text: "Share the code so another player can join." })),
      ),
      h(
        "div",
        { class: "room-form-row" },
        h("label", { class: "field-label" }, "Your name", nameInput),
        h("label", { class: "field-label" }, "Game", gameSelect),
      ),
    ),
    h(
      "div",
      { class: "rooms-layout" },
      h(
        "div",
        { class: "page-card join-page-card" },
        h("span", { class: "large-feature-icon" }, icon("arrowUpRight")),
        h("h2", { text: "Have an invite code?" }),
        h("p", {
          text: "Room codes connect you to a private match. Make sure you and your friend are using the same game version.",
        }),
        h("label", { class: "field-label" }, "Room code", codeInput),
        h("div", { class: "join-code-row" }, joinButton),
        h("p", { class: "form-hint", text: "Codes are not case-sensitive. Spaces and dashes are ignored." }),
      ),
      h(
        "aside",
        { class: "page-card page-card-soft" },
        h("p", { class: "eyebrow", text: "PRIVATE BY DESIGN" }),
        h("h3", { text: "No public room list" }),
        h("p", {
          text: "This platform only uses private rooms. A room can be joined only through the invite code shared by its host - there is nothing to browse.",
        }),
      ),
    ),
    message,
    resumeSlot,
    activeSlot,
  );

  const unsubscribe = roomStore.subscribe(renderActive);
  renderActive();

  return {
    el,
    destroy() {
      unsubscribe();
      stopPlayers?.();
    },
  };
}

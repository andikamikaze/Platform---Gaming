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
import { h } from "../dom";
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
    { class: "page" },
    h(
      "header",
      { class: "page-header" },
      h(
        "div",
        {},
        h("p", { class: "eyebrow", text: "Multiplayer" }),
        h("h1", { text: "Private rooms" }),
        h("p", {
          class: "lede",
          text: "Buat room, bagikan kode 6 karakter, lalu main bersama di Firestore.",
        }),
      ),
      h("button", { class: "button", type: "button", onclick: () => navigate("/") }, "Dashboard"),
    ),
    hasFirebaseConfig()
      ? null
      : h("p", {
          class: "note",
          text: "Firebase belum dikonfigurasi. Isi .env.local dari .env.example untuk memakai room online.",
        }),
    h(
      "div",
      { class: "panel" },
      h("h2", { text: "Identity" }),
      h("p", { text: "Nama ini dipakai di room dan halaman komunitas." }),
      nameInput,
    ),
    h(
      "div",
      { class: "room-grid" },
      h(
        "div",
        { class: "panel" },
        h("h2", { text: "Create" }),
        h("p", { text: "Pilih game lalu buat room baru." }),
        gameSelect,
        createButton,
      ),
      h(
        "div",
        { class: "panel" },
        h("h2", { text: "Join" }),
        h("p", { text: "Masukkan kode dari host." }),
        codeInput,
        joinButton,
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

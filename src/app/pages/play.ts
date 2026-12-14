import { roomStore } from "../../core/stores/room";
import { libraryStore } from "../../core/stores/library";
import { statsStore } from "../../core/stores/stats";
import { createGamePreview } from "../game-preview";
import { navigate } from "../router";
import { createNotFoundPage } from "./not-found";
import type { Page } from "./types";

export async function createPlayPage(id: string): Promise<Page> {
  const active = roomStore.getState().active;
  const room = active && active.gameId === id ? active : undefined;
  const preview = await createGamePreview(id, {
    onExit: () => {
      navigate(room ? "/rooms" : "/library");
    },
    onNavigate: (path) => navigate(path),
    ...(room ? { room } : {}),
  });
  if (!preview) return createNotFoundPage(`/play/${id}`);

  // Opening the session is what counts as "playing" in local stats.
  statsStore.getState().recordSession(id);
  libraryStore.getState().pushRecent(id);

  return {
    el: preview.el,
    mounted() {
      // Phaser measures its parent, so it must run after the shell is in the DOM.
      preview.mount();
    },
    destroy() {
      preview.destroy();
    },
  };
}

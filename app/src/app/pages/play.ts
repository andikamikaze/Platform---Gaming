import { createGamePreview } from "../game-preview";
import { navigate } from "../router";
import { createGamePage } from "./game";
import type { Page } from "./types";

export async function createPlayPage(id: string): Promise<Page> {
  const preview = await createGamePreview(id, { onExit: () => navigate(`/game/${id}`) });
  if (!preview) return createGamePage(id);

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

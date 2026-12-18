import { roomStore } from "../../core/stores/room";
import { libraryStore } from "../../core/stores/library";
import { statsStore } from "../../core/stores/stats";
import { h } from "../dom";
import { createGamePreview, type GamePreview } from "../game-preview";
import { navigate } from "../router";
import { createNotFoundPage } from "./not-found";
import type { Page } from "./types";

/** Loading plate shown while the game module (and Phaser) is fetched. */
function loadingCard(message: string): HTMLElement {
  return h(
    "div",
    { class: "play-loading-card", role: "status", "aria-live": "polite" },
    h("p", { class: "play-loading-title", text: message }),
    h("div", { class: "play-loading-bar", "aria-hidden": "true" }, h("span")),
  );
}

/** Failure plate: without it a rejected import leaves a blank window forever. */
function errorCard(message: string, onRetry: () => void): HTMLElement {
  return h(
    "div",
    { class: "play-loading-card play-loading-error", role: "alert" },
    h("p", { class: "play-loading-title", text: "Permainan gagal dimuat" }),
    h("p", { class: "play-loading-message", text: message }),
    h("button", { class: "button button-primary", type: "button", onclick: onRetry }, "Coba lagi"),
  );
}

export async function createPlayPage(id: string): Promise<Page> {
  const active = roomStore.getState().active;
  const room = active && active.gameId === id ? active : undefined;

  const holder = h("div", { class: "play-loading" }, loadingCard("Memuat permainan..."));
  let currentEl: HTMLElement = holder;
  let preview: GamePreview | null = null;
  let fallback: Page | null = null;
  let loading = false;
  let disposed = false;

  /** Swaps whatever the page currently shows for `el`, even after a failed retry. */
  const show = (el: HTMLElement): void => {
    if (currentEl === el) return;
    if (currentEl.isConnected) currentEl.replaceWith(el);
    else (document.getElementById("page-content") ?? document.body).append(el);
    currentEl = el;
  };

  const retry = (): void => {
    loading = false;
    void load();
  };

  const load = async (): Promise<void> => {
    if (loading || disposed) return;
    loading = true;
    show(holder);
    holder.replaceChildren(loadingCard("Memuat permainan..."));
    try {
      const created = await createGamePreview(id, {
        onExit: () => {
          navigate(room ? "/rooms" : "/library");
        },
        onNavigate: (path) => navigate(path),
        ...(room ? { room } : {}),
      });
      if (disposed) {
        created?.destroy();
        return;
      }
      if (!created) {
        fallback = createNotFoundPage(`/play/${id}`);
        show(fallback.el);
        fallback.mounted?.();
        return;
      }
      preview = created;
      // Opening the session is what counts as "playing" in local stats.
      statsStore.getState().recordSession(id);
      libraryStore.getState().pushRecent(id);
      show(created.el);
      try {
        // Phaser measures its parent, so it must run after the shell is in the DOM.
        created.mount();
      } catch (error) {
        preview = null;
        created.destroy();
        show(errorCard(error instanceof Error ? error.message : String(error), retry));
      }
    } catch (error) {
      if (!disposed) show(errorCard(error instanceof Error ? error.message : String(error), retry));
    } finally {
      loading = false;
    }
  };

  return {
    el: holder,
    mounted() {
      void load();
    },
    destroy() {
      disposed = true;
      preview?.destroy();
      fallback?.destroy();
      holder.remove();
      currentEl.remove();
    },
  };
}

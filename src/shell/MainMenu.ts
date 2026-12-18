import { h } from "../app/dom";
import { icon } from "../app/components/icon";
import type { GameMenuAction, GameMenuData } from "../engine/types";

export interface MainMenuOptions extends GameMenuData {
  onAction(action: GameMenuAction): void;
  onExit?: () => void;
}

/**
 * Shared main menu window: one retro OS card rendered above the game stage.
 * Games only supply data (title, stats, actions); layout and styling live here.
 */
export class MainMenu {
  readonly el: HTMLElement;
  private readonly buttons = new Map<string, HTMLButtonElement>();

  constructor(options: MainMenuOptions) {
    const actionButtons = options.actions.map((action) => {
      const button = h(
        "button",
        {
          class: `main-menu-action${action.primary ? " primary" : ""}`,
          type: "button",
          "data-action-id": action.id,
          onclick: () => options.onAction(action),
        },
        action.thumb
          ? h("img", {
              class: "main-menu-action-thumb",
              src: action.thumb,
              alt: "",
              width: 36,
              height: 36,
            })
          : h("span", { class: "main-menu-action-icon" }, icon(action.primary ? "play" : "arrowRight")),        h(
          "span",
          { class: "main-menu-action-copy" },
          h("strong", { text: action.label }),
          action.hint ? h("small", { text: action.hint }) : null,
        ),
      );
      this.buttons.set(action.id, button);
      return button;
    });

    this.el = h(
      "div",
      { class: "shell-overlay main-menu-overlay", "data-overlay": "main-menu" },
      h(
        "div",
        {
          class: "shell-overlay-card main-menu-card",
          role: "dialog",
          "aria-modal": "true",
          "aria-labelledby": "shell-main-menu-title",
          tabindex: "-1",
        },
        h(
          "div",
          { class: "shell-window-titlebar main-menu-titlebar" },
          h("span", { class: "shell-window-title", text: "GAME.EXE" }),
          options.onExit
            ? h(
                "button",
                {
                  class: "shell-button shell-window-close",
                  type: "button",
                  "aria-label": "Exit game",
                  onclick: options.onExit,
                },
                icon("logOut"),
              )
            : null,
        ),
        h(
          "div",
          { class: "main-menu-body" },
          h("p", { class: "shell-overlay-eyebrow", text: options.eyebrow ?? "GAME" }),
          h("h2", { class: "main-menu-heading", id: "shell-main-menu-title", text: options.title ?? "Main Menu" }),
          options.tagline ? h("p", { class: "main-menu-tagline", text: options.tagline }) : null,
          options.badges?.length
            ? h(
                "div",
                { class: "main-menu-badges" },
                ...options.badges.map((badge) => h("span", { class: "game-tag", text: badge })),
              )
            : null,
          options.stats?.length
            ? h(
                "dl",
                { class: "main-menu-stats" },
                ...options.stats.flatMap((stat) => [
                  h("dt", { text: stat.label }),
                  h("dd", { text: stat.value }),
                ]),
              )
            : null,
          options.progress
            ? (() => {
                const progress = options.progress;
                const max = Math.max(1, progress.max);
                const clamped = Math.max(0, Math.min(progress.value, max));
                const filled =
                  clamped > 0 ? Math.max(1, Math.round((clamped / max) * 20)) : 0;
                return h(
                  "div",
                  { class: "main-menu-progress" },
                  h("span", {
                    class: "main-menu-progress-label",
                    text: `${progress.label} ${progress.value}/${progress.max}`,
                  }),
                  h(
                    "div",
                    {
                      class: "main-menu-progress-track",
                      role: "progressbar",
                      "aria-valuemin": "0",
                      "aria-valuemax": String(max),
                      "aria-valuenow": String(progress.value),
                    },
                    ...Array.from({ length: 20 }, (_, index) =>
                      h("i", { class: "main-menu-progress-seg", "data-on": index < filled ? "true" : "false" }),
                    ),
                  ),
                );
              })()
            : null,
          h("div", { class: "main-menu-actions" }, ...actionButtons),
          options.note ? h("p", { class: "main-menu-note", text: options.note }) : null,
        ),
      ),
    );

    // Keep Tab inside the menu window while it is the only interactive surface.
    this.el.addEventListener("keydown", (event) => {
      if (event.key !== "Tab") return;
      const focusable = [...this.el.querySelectorAll<HTMLElement>("button:not([disabled])")];
      if (focusable.length === 0) return;
      const first = focusable[0]!;
      const last = focusable[focusable.length - 1]!;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    });
  }

  actionButton(id: string): HTMLButtonElement | null {
    return this.buttons.get(id) ?? null;
  }

  /** Clicks the primary action (or the first one when none is marked). */
  pressPrimary(): boolean {
    const primary =
      this.el.querySelector<HTMLButtonElement>(".main-menu-action.primary") ??
      this.el.querySelector<HTMLButtonElement>(".main-menu-action");
    if (!primary) return false;
    primary.click();
    return true;
  }

  focusPrimary(): void {
    const primary =
      this.el.querySelector<HTMLButtonElement>(".main-menu-action.primary") ??
      this.el.querySelector<HTMLButtonElement>(".main-menu-action");
    primary?.focus();
  }
}

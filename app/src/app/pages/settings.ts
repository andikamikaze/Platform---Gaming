import { h } from "../dom";
import { icon } from "../components/icon";
import { pageHeading } from "../components/ui";
import { profileStore, playerName } from "../../core/stores/profile";
import { settingsStore, type ThemeMode } from "../../core/stores/settings";
import { libraryStore } from "../../core/stores/library";
import { statsStore } from "../../core/stores/stats";
import type { PageContext } from "../context";
import type { Page } from "./types";

const THEMES: Array<{ value: ThemeMode; label: string; icon: string }> = [
  { value: "light", label: "Light", icon: "sun" },
  { value: "dark", label: "Dark", icon: "moon" },
  { value: "system", label: "System", icon: "circle" },
];

export function createSettingsPage(context: PageContext): Page {
  const profileName = h("small", { text: playerName() });

  const toggleRow = (id: string, title: string, copy: string, checked: boolean, onChange: (value: boolean) => void): HTMLElement => {
    const input = h("input", { class: "toggle-input", id, type: "checkbox", checked });
    input.addEventListener("change", () => onChange(input.checked));
    return h("label", { class: "settings-row", for: id }, h("span", {}, h("strong", { text: title }), h("small", { text: copy })), input);
  };

  const themeOptions = h(
    "div",
    { class: "theme-options", role: "group", "aria-label": "Theme" },
    ...THEMES.map((theme) => {
      const input = h("input", { type: "radio", name: "themeMode", value: theme.value });
      input.checked = settingsStore.getState().theme === theme.value;
      input.addEventListener("change", () => {
        if (input.checked) settingsStore.getState().setTheme(theme.value);
      });
      return h("label", { class: "theme-option" }, input, h("span", {}, icon(theme.icon), theme.label));
    }),
  );

  const el = h(
    "section",
    { class: "page-view" },
    pageHeading("PREFERENCES", "Settings", "Adjust the interface for this browser."),
    h(
      "div",
      { class: "settings-layout" },
      h(
        "div",
        { class: "page-card settings-card" },
        h(
          "div",
          { class: "table-card-heading" },
          h("div", {}, h("h2", { text: "Appearance" }), h("p", { text: "These preferences are stored locally on this device." })),
        ),
        toggleRow("compactLayoutToggle", "Compact layout", "Reduce spacing between cards and sections.", settingsStore.getState().compact, (value) =>
          settingsStore.getState().setCompact(value),
        ),
        toggleRow("reduceMotionToggle", "Reduce motion", "Limit interface transitions and animations.", settingsStore.getState().reduceMotion, (value) =>
          settingsStore.getState().setReduceMotion(value),
        ),
        h("div", { class: "settings-row settings-theme-row" }, h("span", {}, h("strong", { text: "Theme" }), h("small", { text: "Light, dark, or follow your device." })), themeOptions),
      ),
      h(
        "div",
        { class: "page-card settings-card" },
        h("div", { class: "table-card-heading" }, h("div", {}, h("h2", { text: "Player profile" }), h("p", { text: "Change the display name shown in rooms." }))),
        h(
          "div",
          { class: "settings-row settings-profile-row" },
          h("span", {}, h("strong", { text: "Display name" }), profileName),
          h("button", { class: "button", type: "button", onclick: () => context.shell.openProfile() }, "Edit profile"),
        ),
      ),
      h(
        "div",
        { class: "page-card settings-card" },
        h(
          "div",
          { class: "table-card-heading" },
          h(
            "div",
            {},
            h("h2", { text: "Local data" }),
            h("p", { text: "Everything is stored on this device only. Resetting clears your name, favorites, history, best scores, and settings." }),
          ),
        ),
        h(
          "div",
          { class: "settings-row settings-profile-row" },
          h("span", {}, h("strong", { text: "Reset local data" }), h("small", { text: "Start fresh like a first-time visitor." })),
          h("button", { class: "button button-danger", type: "button", onclick: resetLocalData }, "Reset data"),
        ),
      ),
    ),
  );

  function resetLocalData(): void {
    const confirmed = window.confirm(
      "Reset all local data? This clears your name, favorites, history, best scores, room counter, and preferences on this device.",
    );
    if (!confirmed) return;
    profileStore.getState().setName("");
    libraryStore.getState().reset();
    statsStore.getState().reset();
    const settings = settingsStore.getState();
    settings.setTheme("system");
    settings.setCompact(false);
    settings.setReduceMotion(false);
    window.location.hash = "/";
    window.location.reload();
  }

  const unsubscribe = profileStore.subscribe(() => {
    profileName.textContent = playerName();
  });

  return { el, destroy: () => unsubscribe() };
}

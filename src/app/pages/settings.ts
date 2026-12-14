import { h } from "../dom";
import { icon } from "../components/icon";
import { pageHeading } from "../components/ui";
import { createWheelPicker } from "../components/wheel-picker";
import { profileStore, playerName } from "../../core/stores/profile";
import { AUTO_LOCK_DEFAULT_MINUTES, settingsStore, type CrtMode, type ThemeMode } from "../../core/stores/settings";
import { libraryStore } from "../../core/stores/library";
import { statsStore } from "../../core/stores/stats";
import type { PageContext } from "../context";
import type { Page } from "./types";

const THEMES: Array<{ value: ThemeMode; label: string; icon: string }> = [
  { value: "light", label: "Classic", icon: "monitor" },
  { value: "dark", label: "Midnight", icon: "moon" },
  { value: "system", label: "System", icon: "circle" },
];

const CRT_MODES: Array<{ value: CrtMode; label: string; icon: string }> = [
  { value: "off", label: "Off", icon: "circle" },
  { value: "scanlines", label: "Scanlines", icon: "eye" },
  { value: "full", label: "Full", icon: "monitor" },
];

/** Zero still waits a minute, matching the idle timer's floor. */
function minuteLabel(minutes: number): string {
  const count = Math.max(1, minutes);
  return `${count} minute${count === 1 ? "" : "s"}`;
}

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

  const crtOptions = h(
    "div",
    { class: "theme-options", role: "group", "aria-label": "CRT effect" },
    ...CRT_MODES.map((mode) => {
      const input = h("input", { type: "radio", name: "crtMode", value: mode.value });
      input.checked = settingsStore.getState().crt === mode.value;
      input.addEventListener("change", () => {
        if (input.checked) settingsStore.getState().setCrt(mode.value);
      });
      return h("label", { class: "theme-option" }, input, h("span", {}, icon(mode.icon), mode.label));
    }),
  );

  const autoLockCopy = h("small");
  const autoLockToggle = h("input", {
    class: "toggle-input",
    id: "autoLockToggle",
    type: "checkbox",
    checked: settingsStore.getState().autoLock,
    "aria-label": "Enable auto-lock",
  });
  autoLockToggle.addEventListener("change", () => {
    settingsStore.getState().setAutoLock(autoLockToggle.checked);
    syncAutoLock();
  });
  const autoLockWheel = createWheelPicker({
    label: "Auto-lock timeout in minutes",
    value: settingsStore.getState().autoLockMinutes,
    valueText: (minutes) => `${minuteLabel(minutes)} idle timeout`,
    onChange: (minutes) => {
      settingsStore.getState().setAutoLockMinutes(minutes);
      syncAutoLock();
    },
  });

  function syncAutoLock(): void {
    const { autoLock, autoLockMinutes } = settingsStore.getState();
    autoLockWheel.setDisabled(!autoLock);
    autoLockCopy.textContent = autoLock
      ? `Lock the desktop after ${minuteLabel(autoLockMinutes)} idle.`
      : "The desktop stays unlocked while idle.";
  }
  syncAutoLock();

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
        h("div", { class: "settings-row settings-theme-row" }, h("span", {}, h("strong", { text: "Theme" }), h("small", { text: "Classic, Midnight, or follow your device." })), themeOptions),
        h("div", { class: "settings-row settings-theme-row" }, h("span", {}, h("strong", { text: "CRT effect" }), h("small", { text: "Scanlines or the full aperture mask. Full needs a wide screen." })), crtOptions),
        h(
          "div",
          { class: "settings-row settings-autolock-row" },
          h("span", {}, h("strong", { text: "Auto-lock" }), autoLockCopy),
          h(
            "div",
            { class: "settings-autolock-controls" },
            autoLockToggle,
            h("div", { class: "settings-autolock-wheel" }, autoLockWheel.el, h("small", { text: "minutes" })),
          ),
        ),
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
    profileStore.getState().setAvatar(0);
    libraryStore.getState().reset();
    statsStore.getState().reset();
    const settings = settingsStore.getState();
    settings.setTheme("system");
    settings.setCrt("off");
    settings.setAutoLock(true);
    settings.setAutoLockMinutes(AUTO_LOCK_DEFAULT_MINUTES);
    settings.setCompact(false);
    settings.setReduceMotion(false);
    window.location.hash = "/";
    window.location.reload();
  }

  const unsubscribe = profileStore.subscribe(() => {
    profileName.textContent = playerName();
  });

  return {
    el,
    destroy: () => {
      unsubscribe();
      autoLockWheel.destroy();
    },
  };
}

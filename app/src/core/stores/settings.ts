import { createStore } from "zustand/vanilla";
import { persist } from "zustand/middleware";

export type ThemeMode = "light" | "dark" | "system";

interface SettingsState {
  theme: ThemeMode;
  sound: boolean;
  reduceMotion: boolean;
  setTheme(theme: ThemeMode): void;
  toggleSound(): void;
  setReduceMotion(value: boolean): void;
}

/**
 * New storage namespace: legacy progress is intentionally reset, per the
 * migration decision. Old `gamespace_*` keys are left untouched.
 */
export const settingsStore = createStore<SettingsState>()(
  persist(
    (set) => ({
      theme: "system",
      sound: true,
      reduceMotion: false,
      setTheme: (theme) => set({ theme }),
      toggleSound: () => set((state) => ({ sound: !state.sound })),
      setReduceMotion: (reduceMotion) => set({ reduceMotion }),
    }),
    { name: "gamespace.v2.settings" },
  ),
);

export function prefersReducedMotion(): boolean {
  return (
    settingsStore.getState().reduceMotion ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

export function applyTheme(): void {
  const { theme } = settingsStore.getState();
  const dark =
    theme === "dark" ||
    (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
}

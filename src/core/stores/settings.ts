import { createStore } from "zustand/vanilla";
import { persist } from "zustand/middleware";

export type ThemeMode = "light" | "dark" | "system";
export type CrtMode = "off" | "scanlines" | "full";

export const AUTO_LOCK_DEFAULT_MINUTES = 5;
export const AUTO_LOCK_MAX_MINUTES = 99;

/** Keeps a stored or picked timeout inside the wheel's 00-99 range. */
export function clampAutoLockMinutes(minutes: number): number {
  if (!Number.isFinite(minutes)) return AUTO_LOCK_DEFAULT_MINUTES;
  return Math.min(AUTO_LOCK_MAX_MINUTES, Math.max(0, Math.round(minutes)));
}

/** Idle timeout in milliseconds. Zero still waits a minute rather than locking instantly. */
export function autoLockDelayMs(minutes: number): number {
  return Math.max(1, clampAutoLockMinutes(minutes)) * 60_000;
}

interface SettingsState {
  theme: ThemeMode;
  crt: CrtMode;
  autoLock: boolean;
  autoLockMinutes: number;
  sound: boolean;
  reduceMotion: boolean;
  compact: boolean;
  setTheme(theme: ThemeMode): void;
  setCrt(crt: CrtMode): void;
  setAutoLock(value: boolean): void;
  setAutoLockMinutes(minutes: number): void;
  toggleSound(): void;
  setReduceMotion(value: boolean): void;
  setCompact(value: boolean): void;
}

/**
 * New storage namespace: legacy progress is intentionally reset, per the
 * migration decision. Old `gamespace_*` keys are left untouched.
 */
export const settingsStore = createStore<SettingsState>()(
  persist(
    (set) => ({
      theme: "system",
      crt: "off",
      autoLock: true,
      autoLockMinutes: AUTO_LOCK_DEFAULT_MINUTES,
      sound: true,
      reduceMotion: false,
      compact: false,
      setTheme: (theme) => set({ theme }),
      setCrt: (crt) => set({ crt }),
      setAutoLock: (autoLock) => set({ autoLock }),
      setAutoLockMinutes: (autoLockMinutes) => set({ autoLockMinutes: clampAutoLockMinutes(autoLockMinutes) }),
      toggleSound: () => set((state) => ({ sound: !state.sound })),
      setReduceMotion: (reduceMotion) => set({ reduceMotion }),
      setCompact: (compact) => set({ compact }),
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
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#0A0A12" : "#008080");
}

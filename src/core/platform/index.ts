export type PlatformKind = "web" | "capacitor" | "tauri";

export type LockableOrientation = "portrait" | "landscape" | "any";

/**
 * Small native-capability surface used by the shell and games. Everything is
 * best effort: the web implementation falls back to browser APIs and resolves
 * quietly when the browser refuses (orientation lock needs fullscreen).
 */
export interface PlatformAdapter {
  readonly kind: PlatformKind;
  readonly isNative: boolean;
  lockOrientation(orientation: LockableOrientation): Promise<boolean>;
  haptic(style?: "light" | "medium" | "heavy"): Promise<void>;
}

export interface PlatformProbe {
  Capacitor?: { isNativePlatform?: () => boolean };
  __TAURI_INTERNALS__?: unknown;
}

export function detectPlatform(probe: PlatformProbe = window as PlatformProbe): PlatformKind {
  if (probe.Capacitor?.isNativePlatform?.()) return "capacitor";
  if (probe.__TAURI_INTERNALS__ !== undefined) return "tauri";
  return "web";
}

/* ------------------------------- web ------------------------------------- */

function createWebPlatform(): PlatformAdapter {
  return {
    kind: "web",
    isNative: false,
    async lockOrientation(orientation) {
      const orientationApi = screen.orientation;
      // Browsers only honour the lock in fullscreen; skip the noisy rejection.
      if (!orientationApi || !document.fullscreenElement) return false;
      try {
        if (orientation === "any") {
          orientationApi.unlock?.();
          return true;
        }
        if (!orientationApi.lock) return false;
        await orientationApi.lock(orientation);
        return true;
      } catch {
        return false;
      }
    },
    async haptic(style = "light") {
      const pattern = style === "heavy" ? 30 : style === "medium" ? 18 : 8;
      try {
        navigator.vibrate?.(pattern);
      } catch {
        /* vibration is optional */
      }
    },
  };
}

/* ----------------------------- capacitor --------------------------------- */

interface ScreenOrientationPlugin {
  lock(options: { orientation: "portrait" | "landscape" }): Promise<void>;
  unlock(): Promise<void>;
}

interface HapticsPlugin {
  impact(options: { style: "LIGHT" | "MEDIUM" | "HEAVY" }): Promise<void>;
}

function createCapacitorPlatform(): PlatformAdapter {
  let screenOrientation: Promise<ScreenOrientationPlugin | null> | null = null;
  let haptics: Promise<HapticsPlugin | null> | null = null;

  const loadScreenOrientation = (): Promise<ScreenOrientationPlugin | null> => {
    screenOrientation ??= import("@capacitor/screen-orientation")
      .then((module) => module.ScreenOrientation as ScreenOrientationPlugin)
      .catch(() => null);
    return screenOrientation;
  };

  const loadHaptics = (): Promise<HapticsPlugin | null> => {
    haptics ??= import("@capacitor/haptics")
      .then((module) => module.Haptics as HapticsPlugin)
      .catch(() => null);
    return haptics;
  };

  return {
    kind: "capacitor",
    isNative: true,
    async lockOrientation(orientation) {
      const plugin = await loadScreenOrientation();
      if (!plugin) return false;
      try {
        if (orientation === "any") await plugin.unlock();
        else await plugin.lock({ orientation });
        return true;
      } catch {
        return false;
      }
    },
    async haptic(style = "light") {
      const plugin = await loadHaptics();
      if (!plugin) return;
      const mapped = style === "heavy" ? "HEAVY" : style === "medium" ? "MEDIUM" : "LIGHT";
      try {
        await plugin.impact({ style: mapped });
      } catch {
        /* haptics are optional */
      }
    },
  };
}

/* ------------------------------- tauri ----------------------------------- */

function createTauriPlatform(): PlatformAdapter {
  // Desktop (Fase 5) has no orientation or haptics; keep the same surface.
  return {
    kind: "tauri",
    isNative: true,
    async lockOrientation() {
      return false;
    },
    async haptic() {},
  };
}

export function createPlatform(probe: PlatformProbe = window as PlatformProbe): PlatformAdapter {
  switch (detectPlatform(probe)) {
    case "capacitor":
      return createCapacitorPlatform();
    case "tauri":
      return createTauriPlatform();
    default:
      return createWebPlatform();
  }
}

export const platform: PlatformAdapter = createPlatform();

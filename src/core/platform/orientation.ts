export type ScreenOrientationMode = "portrait" | "landscape";

interface OrientationScope {
  innerWidth: number;
  innerHeight: number;
}

/**
 * Phone-first orientation: the CSS pads and shell chrome key off this. Square
 * viewports count as landscape so desktop windows keep the wide layout.
 */
export function readOrientation(scope: OrientationScope = window): ScreenOrientationMode {
  return scope.innerHeight > scope.innerWidth ? "portrait" : "landscape";
}

export function applyOrientation(orientation: ScreenOrientationMode): void {
  if (typeof document === "undefined") return;
  document.documentElement.dataset.orientation = orientation;
}

/**
 * Keeps `html[data-orientation]` in sync and reports real changes. Phaser's
 * RESIZE scale mode already listens to window resize, so consumers only need
 * this for CSS/layout decisions.
 */
export function watchOrientation(
  onChange?: (orientation: ScreenOrientationMode) => void,
): () => void {
  let current = readOrientation();
  applyOrientation(current);

  const handleChange = (): void => {
    const next = readOrientation();
    applyOrientation(next);
    if (next === current) return;
    current = next;
    onChange?.(next);
  };

  window.addEventListener("resize", handleChange);
  window.addEventListener("orientationchange", handleChange);
  screen.orientation?.addEventListener?.("change", handleChange);

  return () => {
    window.removeEventListener("resize", handleChange);
    window.removeEventListener("orientationchange", handleChange);
    screen.orientation?.removeEventListener?.("change", handleChange);
  };
}

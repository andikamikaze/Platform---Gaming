/**
 * Stepped camera zoom for the haunted-house stage. Targets a 640x400 world
 * window so one enlarged room fills the view, snaps to half steps
 * (near-even pixel edges), and clamps to 1x-3x.
 */
export function hauntedZoom(width: number, height: number): number {
  const raw = Math.min(width / 640, height / 400);
  const stepped = Math.round(raw * 2) / 2;
  return Math.min(3, Math.max(1, stepped));
}

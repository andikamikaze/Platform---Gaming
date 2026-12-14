/*
 * Pixel art scales by whole steps. Above 1x the factor is floored so every
 * source pixel becomes the same square; below 1x a fraction is unavoidable on
 * small screens and passes through.
 */
export function integerScale(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return value >= 1 ? Math.floor(value) : value;
}

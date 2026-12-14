/*
 * Ordered dither patterns for pixel surfaces. A pattern is a small matrix of
 * 0/1 cells repeated at an integer cell size, so shading stays a discrete
 * two-colour step instead of a gradient.
 */

export type DitherPattern = readonly (readonly number[])[];

export const DITHER = {
  /** 25% coverage: one lit cell in a 2x2 tile. */
  check25: [
    [1, 0],
    [0, 0],
  ],
  /** 50% checkerboard. */
  check50: [
    [1, 0],
    [0, 1],
  ],
  /** 75% coverage. */
  check75: [
    [1, 1],
    [0, 1],
  ],
} as const satisfies Record<string, DitherPattern>;

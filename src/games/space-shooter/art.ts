/*
 * Shared pixel bitmaps for Space Shooter. The Phaser scene stamps them into
 * the arena and the guide renders the enemy portraits from the same rows.
 */

/** Player ship bitmap: 15x12, nose up. */
export const SHIP_ROWS = [
  ".......C.......",
  "......CCC......",
  "......CCC......",
  ".....CCCCC.....",
  ".....CWWWC.....",
  "....CCWWWCC....",
  "....CCCCCCC....",
  "...CCCCCCCCC...",
  "..CCCCCCCCCCC..",
  "..CD.CCCCC.DC..",
  ".CD...CCC...DC.",
  "......D.D......",
] as const;

/** Drone bitmap: 13x9, magenta saucer. */
export const ENEMY_ROWS = [
  "......E......",
  ".....EEE.....",
  ".....EEE.....",
  "....EEEEE....",
  "...EEWWWEE...",
  "..EEEEEEEEE..",
  ".EEEEEEEEEEE.",
  "E.EEEEEEEEE.E",
  "...E.....E...",
] as const;

/** Flagship bitmap: 29x13, purple hull with a magenta canopy. */
export const BOSS_ROWS = [
  ".............BBB.............",
  "...........BBBBBBB...........",
  ".........BBBBBBBBBBB.........",
  "........BBBBBDDBBBBBB........",
  "..BBBBBBBBBBBBBBBBBBBBBBBBB..",
  "BBBBBBBBBBBBBBBBBBBBBBBBBBBBB",
  "BBBBBBBBBBBBBWWWBBBBBBBBBBBBB",
  "BBBBBBBBBBBBBBBBBBBBBBBBBBBBB",
  ".BBBBBBBBBBBBBBBBBBBBBBBBBBB.",
  "..BBBBBBBBBBB...BBBBBBBBBBB..",
  "....BBBBBBB.......BBBBBBB....",
  "......BBB...........BBB......",
  ".............BBB.............",
] as const;

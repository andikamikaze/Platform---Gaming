/*
 * Pixel art tables for pairs-memory: chunky 12x12 card faces, the card-back
 * emblem and the title-bar mark. Every colour comes from the VGA palette so
 * the cards sit inside the same 16-colour family as the OS chrome.
 */
import type Phaser from "phaser";
import { MIX, VGA, pixelLine } from "../../engine/pixel";

export interface IconSpec {
  /** Character grid; "M" main, "D" dark edge, "L" light accent, "." empty. */
  rows: readonly string[];
  palette: Record<string, number>;
}

export const ICONS: Record<string, IconSpec> = {
  sun: {
    rows: [
      "....M..M....",
      "....M..M....",
      ".M..LLLL..M.",
      "..LLLLLLLL..",
      "..LLLLLLLL..",
      ".MLLLLLLLLM.",
      ".MLLLLLLLLM.",
      "..LLLLLLLL..",
      "..LLLLLLLL..",
      ".M..LLLL..M.",
      "....M..M....",
      "....M..M....",
    ],
    palette: { M: VGA.olive, L: VGA.yellow },
  },
  moon: {
    rows: [
      "....MMMM....",
      "..MMMMMM....",
      ".MMMMMM.....",
      ".MMMMM......",
      "MMMMM.......",
      "MMMML.......",
      "MMMML.......",
      ".MMMML......",
      ".MMMMM......",
      "..MMMMM.....",
      "...MMMM.....",
      "............",
    ],
    palette: { M: VGA.gray, L: MIX.silverLight },
  },
  tri: {
    rows: [
      ".....MM.....",
      ".....MM.....",
      "....MMMM....",
      "....MMMM....",
      "...MMMMMM...",
      "...MMMMMM...",
      "..MMMMMMMM..",
      "..MMMMMMMM..",
      ".MMMMMMMMMM.",
      ".MMDDDDDDMM.",
      "MMMMMMMMMMMM",
      "DDDDDDDDDDDD",
    ],
    palette: { M: VGA.lime, D: VGA.green },
  },
  dia: {
    rows: [
      ".....MM.....",
      "....MMMM....",
      "...MMLLMM...",
      "..MMLLLLMM..",
      ".MMLLLLLLMM.",
      "MMLLLLLLLLMM",
      "MMLLLLLLLLMM",
      ".MMLLLLLLMM.",
      "..MMLLLLMM..",
      "...MMLLMM...",
      "....MMMM....",
      ".....MM.....",
    ],
    palette: { M: VGA.purple, L: VGA.magenta },
  },
  star: {
    rows: [
      ".....MM.....",
      ".....MM.....",
      "....MLLM....",
      "....MLLM....",
      "MMMMMLLMMMMM",
      ".MMMLLLLMMM.",
      "..MMLLLLMM..",
      "...MLLLLM...",
      "...MMMMMM...",
      "..MMM..MMM..",
      ".MM......MM.",
      "............",
    ],
    palette: { M: VGA.olive, L: VGA.yellow },
  },
  heart: {
    rows: [
      ".MM......MM.",
      "MMMM....MMMM",
      "MMMMM..MMMMM",
      "MMMLLLLLLMMM",
      "MMMLLLLLLMMM",
      "MMMLLLLLLMMM",
      ".MMLLLLLLMM.",
      "..MMLLLLMM..",
      "...MMLLMM...",
      "....MMMM....",
      ".....MM.....",
      "............",
    ],
    palette: { M: VGA.maroon, L: VGA.red },
  },
  cross: {
    rows: [
      "....MMMM....",
      "....MMMM....",
      "....MMMM....",
      "....MMMM....",
      "MMMMLLLLMMMM",
      "MMMMLLLLMMMM",
      "MMMMLLLLMMMM",
      "MMMMLLLLMMMM",
      "....MMMM....",
      "....MMMM....",
      "....MMMM....",
      "....MMMM....",
    ],
    palette: { M: VGA.blue, L: VGA.cyan },
  },
  ring: {
    rows: [
      "...LLLLLL...",
      "..LLMMMMLL..",
      ".LLMM..MMLL.",
      ".LMM....MML.",
      "LMM......MML",
      "LMM......MML",
      "LMM......MML",
      "LMM......MML",
      ".LMM....MML.",
      ".LLMM..MMLL.",
      "..LLMMMMLL..",
      "...LLLLLL...",
    ],
    palette: { L: VGA.cyan, M: VGA.teal },
  },
  hex: {
    rows: [
      "....MMMM....",
      "...MMLLMM...",
      "..MMLLLLMM..",
      ".MMLLLLLLMM.",
      "MMLLLLLLLLMM",
      "MMLLLLLLLLMM",
      "MMLLLLLLLLMM",
      "MMLLLLLLLLMM",
      ".MMLLLLLLMM.",
      "..MMLLLLMM..",
      "...MMLLMM...",
      "....MMMM....",
    ],
    palette: { M: VGA.purple, L: VGA.magenta },
  },
  bolt: {
    rows: [
      "......MMMD..",
      ".....MMMD...",
      "....MMMD....",
      "...MMMD.....",
      "..MMMMMD....",
      ".MMMMMD.....",
      "...MMMD.....",
      "..MMMD......",
      ".MMMD.......",
      "MMMD........",
      "............",
      "............",
    ],
    palette: { M: VGA.yellow, D: VGA.olive },
  },
  drop: {
    rows: [
      ".....MM.....",
      ".....MM.....",
      "....MMMM....",
      "....MMMM....",
      "...MMMMMM...",
      "...MMMMMM...",
      "..MMLLLLMM..",
      "..MMLLLLMM..",
      ".MMMLLLLMMM.",
      ".MMMLLLLMMM.",
      "..MMLLLLMM..",
      "...MMMMMM...",
    ],
    palette: { M: VGA.blue, L: VGA.cyan },
  },
  leaf: {
    rows: [
      ".........MMM",
      ".......MMMMM",
      ".....MMMMMM.",
      "....MMMMM...",
      "...MMMMM....",
      "..MMMMM.....",
      ".MMMMM......",
      "MMMMM.......",
      "MMMM........",
      "MMMD........",
      "MMD.........",
      "............",
    ],
    palette: { M: VGA.lime, D: VGA.green },
  },
  clover: {
    rows: [
      "...MM..MM...",
      "..MLLM.MLL..",
      "..MLLM.MLL..",
      "...MMMMMM...",
      "..MMLLLLMM..",
      ".MMLLLLLLLL.",
      ".MMLLLLLLLL.",
      "..MMLLLLMM..",
      "...MM..MM...",
      "...MM..MM...",
      "....MMMM....",
      "............",
    ],
    palette: { M: VGA.green, L: VGA.lime },
  },
  spade: {
    rows: [
      ".....MM.....",
      "....MLLM....",
      "...MLLLLM...",
      "..MLLLLLLM..",
      ".MLLLLLLLLM.",
      "MLLLLLLLLLLM",
      "MLLLLLLLLLLM",
      ".MLLLLLLLLM.",
      "...MM..MM...",
      ".....MM.....",
      ".....MM.....",
      "............",
    ],
    palette: { M: VGA.gray, L: MIX.silverLight },
  },
  club: {
    rows: [
      "...MM..MM...",
      "..MLLM.MLL..",
      "..MLLM.MLL..",
      "...MMMMMM...",
      "..MMLLLLMM..",
      ".MMLLLLLLMM.",
      ".MMLLLLLLMM.",
      "..MMLLLLMM..",
      "...MMMMMM...",
      ".....MM.....",
      ".....MM.....",
      "............",
    ],
    palette: { M: VGA.gray, L: MIX.silverLight },
  },
  note: {
    rows: [
      "......MMMMM.",
      "......MMMMM.",
      "......MM..M.",
      "......MM....",
      "......MM....",
      "......MM....",
      "...MMMMM....",
      "..MMLLMM....",
      "..MMLLM.....",
      "..MMMM......",
      "............",
      "............",
    ],
    palette: { M: VGA.purple, L: VGA.magenta },
  },
  cloud: {
    rows: [
      "............",
      ".....MMMM...",
      "...MMLLLLMM.",
      "..MLLLLLLLLM",
      ".MLLLLLLLLLM",
      "MLLLLLLLLLLM",
      "MLLLLLLLLLLM",
      "MLLLLLLLLLLM",
      ".MLLLLLLLLM.",
      "..MMMMMMMM..",
      "............",
      "............",
    ],
    palette: { M: VGA.gray, L: MIX.silverLight },
  },
  flame: {
    rows: [
      ".....MM.....",
      "....MMMM....",
      "....MMMM....",
      "...MMMMM....",
      "...MMMMMM...",
      "..MMMMMMMM..",
      "..MMLLLLMM..",
      ".MMMLLLLMMM.",
      ".MMMLLLLMMM.",
      "..MMLLLLMM..",
      "...MMMMMM...",
      "............",
    ],
    palette: { M: VGA.red, L: VGA.yellow },
  },
  dot: {
    rows: [
      "..MMMMMMMM..",
      ".MMMMMMMMMM.",
      "MMMMMMMMMMMM",
      "MMMMMMMMMMMM",
      "MMMMMMMMMMMM",
      "MMMMMMMMMMMM",
      "MMMMMMMMMMMM",
      "MMMMMMMMMMMM",
      ".MMMMMMMMMM.",
      "..MMMMMMMM..",
      "............",
      "............",
    ],
    palette: { M: VGA.gray, D: MIX.inkMuted },
  },
};

export const FALLBACK_ICON: IconSpec = ICONS.dot ?? {
  rows: ["MMMM"],
  palette: { M: VGA.gray },
};

/** Centre emblem stamped over the dithered card-back lattice. */
export const BACK_EMBLEM: IconSpec = {
  rows: [
    "...M...",
    "..MLM..",
    ".MLWLM.",
    "MLWWWLM",
    ".MLWLM.",
    "..MLM..",
    "...M...",
  ],
  palette: { M: VGA.cyan, L: VGA.blue, W: VGA.white },
};

/** 8x9 title-bar mark: a navy card with a yellow diamond pip. */
export const TITLE_ICON = [
  "WWWWWWWW",
  "WNNNNNNW",
  "WNYNNNNW",
  "WNNYNNNW",
  "WNNNYNNW",
  "WNNYNNNW",
  "WNYNNNNW",
  "WNNNNNNW",
  "WWWWWWWW",
] as const;

/**
 * Clipped 45-degree lattice used on card backs. Both diagonals are drawn as
 * one-pixel Bresenham runs so the weave stays crisp at any card size.
 */
export function drawLattice(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  size: number,
  color: number,
  step = 8,
): void {
  const w = Math.max(2, Math.round(size));
  const px = Math.round(x);
  const py = Math.round(y);
  const s = Math.max(2, Math.round(step));
  for (let k = -w; k <= w; k += s) {
    const a0 = Math.max(0, k);
    const b0 = Math.max(0, -k);
    const a1 = Math.min(w, w + k);
    const b1 = Math.min(w, w - k);
    if (a1 > a0) pixelLine(g, px + a0, py + b0, px + a1 - 1, py + b1 - 1, color, 1);
  }
  for (let k = 0; k <= 2 * w; k += s) {
    const a0 = Math.max(0, k - w);
    const b0 = Math.min(w, k);
    const a1 = Math.min(w, k);
    const b1 = Math.max(0, k - w);
    if (a1 > a0) pixelLine(g, px + a0, py + b0, px + a1 - 1, py + b1 + 1, color, 1);
  }
}

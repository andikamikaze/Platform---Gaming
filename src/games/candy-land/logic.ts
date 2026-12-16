/*
 * Pure Candy Land rules: winding rainbow path, card deck, card movement,
 * shortcuts and sticky spaces. No Phaser, no DOM: shared by the scene, the
 * session and unit tests. All moves are automatic - the drawn card decides.
 */

export type RandomFn = () => number;

export function mulberry32(seed: number): RandomFn {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(items: readonly T[], rng: RandomFn): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i] as T;
    copy[i] = copy[j] as T;
    copy[j] = tmp;
  }
  return copy;
}

export const CANDY_COLORS = ["red", "purple", "yellow", "blue", "orange", "green"] as const;
export type CandyColor = (typeof CANDY_COLORS)[number];

export const COLOR_LETTER: Record<CandyColor, string> = {
  red: "R",
  purple: "P",
  yellow: "Y",
  blue: "B",
  orange: "O",
  green: "G",
};

export interface CandySpace {
  index: number;
  color: CandyColor;
  /** Landmark name when this is a picture space. */
  picture?: string;
  /** Shortcut destination index when this space starts a shortcut. */
  shortcutTo?: number;
  sticky?: boolean;
  castle?: boolean;
}

export const LANDMARKS: readonly { index: number; name: string }[] = [
  { index: 14, name: "Peppermint Forest" },
  { index: 34, name: "Gumdrop Mountains" },
  { index: 55, name: "Chocolate Falls" },
  { index: 76, name: "Ice Cream Peaks" },
  { index: 98, name: "Almost There" },
];

const SHORTCUTS: readonly { from: number; to: number }[] = [
  { from: 22, to: 41 },
  { from: 58, to: 79 },
  { from: 84, to: 103 },
];

const STICKY_SPACES: readonly number[] = [27, 63, 91];

export const PATH_LENGTH = 120;
export const CASTLE_INDEX = PATH_LENGTH - 1;

const COLOR_PATTERN: readonly CandyColor[] = [
  "red", "blue", "yellow", "green", "orange", "purple",
  "blue", "red", "purple", "yellow", "green", "orange",
];

/** The full winding path from Start to Candy Castle. */
export function buildPath(): CandySpace[] {
  const spaces: CandySpace[] = [];
  for (let index = 0; index < PATH_LENGTH; index += 1) {
    const color = COLOR_PATTERN[index % COLOR_PATTERN.length] as CandyColor;
    const landmark = LANDMARKS.find((l) => l.index === index);
    const shortcut = SHORTCUTS.find((s) => s.from === index);
    spaces.push({
      index,
      color,
      picture: landmark?.name,
      shortcutTo: shortcut?.to,
      sticky: STICKY_SPACES.includes(index),
      castle: index === CASTLE_INDEX,
    });
  }
  return spaces;
}

export type CandyCard =
  | { type: "single"; color: CandyColor }
  | { type: "double"; color: CandyColor }
  | { type: "picture"; landmark: string };

export function cardLabel(card: CandyCard): string {
  if (card.type === "picture") return card.landmark;
  const name = card.color[0]?.toUpperCase() + card.color.slice(1);
  return card.type === "double" ? `Double ${name}` : name;
}

/** 52-card deck: 5 singles and 2 doubles per colour, 2 per landmark picture. */
export function buildDeck(rng: RandomFn): CandyCard[] {
  const deck: CandyCard[] = [];
  for (const color of CANDY_COLORS) {
    for (let i = 0; i < 5; i += 1) deck.push({ type: "single", color });
    for (let i = 0; i < 2; i += 1) deck.push({ type: "double", color });
  }
  for (const landmark of LANDMARKS) {
    deck.push({ type: "picture", landmark: landmark.name });
    deck.push({ type: "picture", landmark: landmark.name });
  }
  return shuffle(deck, rng);
}

export function landmarkIndex(name: string): number {
  return LANDMARKS.find((l) => l.name === name)?.index ?? CASTLE_INDEX;
}

/**
 * Destination space for a drawn card. Single/double colour cards step to the
 * next (or second next) space of that colour; picture cards jump straight to
 * their landmark, forward or backward. Running out of matching spaces sends
 * the token to Candy Castle.
 */
export function destinationForCard(
  path: readonly CandySpace[],
  position: number,
  card: CandyCard,
): number {
  if (card.type === "picture") return landmarkIndex(card.landmark);
  const steps = card.type === "double" ? 2 : 1;
  let found = 0;
  for (let i = position + 1; i < path.length; i += 1) {
    if (path[i]?.color === card.color) {
      found += 1;
      if (found === steps) return i;
    }
  }
  return CASTLE_INDEX;
}

export interface LandingResult {
  /** Final space after shortcut resolution. */
  pos: number;
  shortcutTo: number | null;
  sticky: boolean;
}

/** Apply the landing space: shortcut jumps forward once, sticky flags a skip. */
export function resolveLanding(path: readonly CandySpace[], pos: number): LandingResult {
  const space = path[pos];
  if (space?.shortcutTo !== undefined) {
    const dest = (path[space.shortcutTo] as CandySpace).castle ? CASTLE_INDEX : space.shortcutTo;
    return { pos: dest, shortcutTo: dest, sticky: false };
  }
  if (pos >= CASTLE_INDEX) return { pos: CASTLE_INDEX, shortcutTo: null, sticky: false };
  return { pos, shortcutTo: null, sticky: space?.sticky === true };
}

/** Serpentine cell coordinates for the board render: 10 columns per row. */
export function cellCoord(index: number): readonly [number, number] {
  const row = Math.floor(index / 10);
  const colInRow = index % 10;
  const col = row % 2 === 0 ? colInRow : 9 - colInRow;
  return [col, row];
}

export const BOARD_ROWS = Math.ceil(PATH_LENGTH / 10);
export const BOARD_COLS = 10;

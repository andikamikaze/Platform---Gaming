/*
 * Pure Counting Farm rules ported from Gaming/counting-farm.js. No Phaser,
 * no DOM: reused by the scene, the campaign validator and unit tests.
 */

export const KINDS = [
  "cow",
  "pig",
  "sheep",
  "duck",
  "chicken",
  "horse",
  "goat",
  "rabbit",
] as const;

export type AnimalKind = (typeof KINDS)[number];

export const KIND_LABEL: Record<AnimalKind, string> = {
  cow: "cow",
  pig: "pig",
  sheep: "sheep",
  duck: "duck",
  chicken: "chicken",
  horse: "horse",
  goat: "goat",
  rabbit: "rabbit",
};

export const PRAISE = ["Great job!", "Exactly right!", "Awesome!", "Correct!", "Well done!"] as const;

export const CAMPAIGN_LEVELS = 100;
export const MAX_ANIMALS = 12;
/** Highest playable campaign level (legacy cap: 100 predefined + 9999 endless). */
export const MAX_LEVEL = CAMPAIGN_LEVELS + 9999;

/** One curated counting round. Plain serialisable data. */
export interface CountingFarmLevel {
  /** null counts every animal, otherwise only this kind. */
  target: AnimalKind | null;
  animals: AnimalKind[];
  options: number[];
  correct: number;
  /** Seconds on the clock; 0 means untimed. */
  timer: number;
  /** Static seed for deterministic placement. */
  layoutSeed: number;
}

/** Legacy LEVELS entry shape (id + layout seed). */
export interface LegacyCountingFarmLevel {
  id: number;
  target: AnimalKind | null;
  animals: AnimalKind[];
  options: number[];
  correct: number;
  timer: number;
  layout: number;
}

export interface PlacedAnimal {
  kind: AnimalKind;
  x: number;
  y: number;
  flip: -1 | 1;
  delay: number;
  bob: number;
}

export interface AnimalPlacement {
  placed: PlacedAnimal[];
  scale: number;
}

/** Legacy mulberry32 RNG: deterministic placement and generator rolls. */
export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function isAnimalKind(value: string): value is AnimalKind {
  return (KINDS as readonly string[]).includes(value);
}

export function pluralLabel(kind: AnimalKind): string {
  return kind === "sheep" ? "sheep" : `${KIND_LABEL[kind]}s`;
}

function swap<T>(values: T[], i: number, j: number): void {
  const a = values[i];
  const b = values[j];
  if (a === undefined || b === undefined) return;
  values[i] = b;
  values[j] = a;
}

/**
 * Deterministic placement ported from the legacy placeAnimals(): the 12
 * paddock cells are shuffled by the level seed and jittered per animal.
 * Coordinates live in the legacy 640x420 design space.
 */
export function placeAnimals(kinds: readonly AnimalKind[], layoutSeed: number): AnimalPlacement {
  const random = mulberry32((layoutSeed >>> 0) || 1);
  const total = kinds.length;
  const scale = total <= 3 ? 1.22 : total <= 6 ? 1.1 : 1;
  const jitterX = total <= 3 ? 12 : total <= 6 ? 14 : 16;
  const jitterY = total <= 3 ? 8 : total <= 6 ? 10 : 12;

  const cells: Array<{ x: number; y: number }> = [];
  for (const x of [112, 250, 388, 526]) {
    for (const y of [100, 212, 324]) cells.push({ x, y });
  }
  for (let i = cells.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    swap(cells, i, j);
  }

  const placed = kinds.map((kind, index) => {
    const cell = cells[index % cells.length] ?? { x: 320, y: 210 };
    const flip: -1 | 1 = random() < 0.5 ? -1 : 1;
    return {
      kind,
      x: cell.x + (random() * 2 - 1) * jitterX,
      y: cell.y + (random() * 2 - 1) * jitterY,
      flip,
      delay: index * 70,
      bob: -Math.floor(random() * 2800),
    };
  });

  return { placed, scale };
}

/** How many animals the round asks for (all animals or one kind). */
export function targetCount(level: CountingFarmLevel): number {
  if (level.target === null) return level.animals.length;
  return level.animals.filter((kind) => kind === level.target).length;
}

/** The options that answer the level (exactly one for valid levels). */
export function solutionOptions(level: CountingFarmLevel): number[] {
  const answer = targetCount(level);
  return level.options.filter((value) => value === answer);
}

/** Normalises a legacy LEVELS entry into campaign data. */
export function normalizeLevel(def: LegacyCountingFarmLevel): CountingFarmLevel {
  return {
    target: def.target,
    animals: [...def.animals],
    options: [...def.options],
    correct: def.correct,
    timer: Math.max(0, Math.floor(def.timer) || 0),
    layoutSeed: (def.layout || def.id || 1) >>> 0,
  };
}

/** Human-readable structural problems; empty when the level is playable. */
export function levelProblems(level: CountingFarmLevel): string[] {
  const problems: string[] = [];
  const total = level.animals.length;

  if (total < 1 || total > MAX_ANIMALS) {
    problems.push(`Expected 1-${MAX_ANIMALS} animals, got ${total}.`);
  }
  if (!level.animals.every((kind) => isAnimalKind(kind))) {
    problems.push("Unknown animal kind.");
  }
  if (level.target !== null && !isAnimalKind(level.target)) {
    problems.push(`Unknown target "${level.target}".`);
  }
  if (level.options.length !== 3 || new Set(level.options).size !== 3) {
    problems.push("There must be exactly three distinct options.");
  }
  if (!level.options.every((value) => Number.isInteger(value) && value >= 1 && value <= 20)) {
    problems.push("Options must be whole numbers from 1 to 20.");
  }
  if (level.correct < 1 || level.correct > 20) {
    problems.push(`Answer ${level.correct} is outside 1-20.`);
  }
  if (level.options.filter((value) => value === level.correct).length !== 1) {
    problems.push("The answer must appear in the options exactly once.");
  }
  if (targetCount(level) !== level.correct) {
    problems.push(`The answer ${level.correct} does not match the ${targetCount(level)} countable animals.`);
  }
  if (!Number.isFinite(level.timer) || level.timer < 0) {
    problems.push(`Invalid timer ${level.timer}.`);
  }
  if (!Number.isInteger(level.layoutSeed) || level.layoutSeed < 1) {
    problems.push(`Invalid layout seed ${level.layoutSeed}.`);
  }

  const { placed } = placeAnimals(level.animals, level.layoutSeed);
  for (const animal of placed) {
    if (animal.x < 40 || animal.x > 600 || animal.y < 40 || animal.y > 380) {
      problems.push(`${animal.kind} is placed outside the paddock.`);
      break;
    }
  }

  return problems;
}

export function isValidLevel(level: CountingFarmLevel): boolean {
  return levelProblems(level).length === 0;
}

/**
 * Endless generator for 101+, ported from the legacy generateEndlessLevel().
 * Deterministic by level number and seed; retries until the round validates.
 */
export function generateEndlessLevel(levelNum: number, seed: number): CountingFarmLevel {
  const tier = Math.max(1, levelNum - CAMPAIGN_LEVELS);

  for (let attempt = 0; attempt < 12; attempt += 1) {
    const random = mulberry32(
      ((levelNum + 1) * 2654435761 + (seed + attempt * 97 + 1) * 40503 + 0x1f123bb5) >>> 0,
    );
    const total = Math.min(MAX_ANIMALS, 7 + Math.floor(Math.min(tier, 20) / 4) + Math.floor(random() * 3));
    const kindCount = Math.min(total, 2 + Math.floor(random() * 4));

    const bag: AnimalKind[] = [...KINDS];
    const kinds: AnimalKind[] = [];
    for (let i = 0; i < kindCount; i += 1) {
      const picked = bag.splice(Math.floor(random() * bag.length), 1)[0];
      if (picked) kinds.push(picked);
    }

    const counts = kinds.map(() => 1);
    for (let i = kindCount; i < total; i += 1) {
      const slot = Math.floor(random() * kindCount);
      counts[slot] = (counts[slot] ?? 1) + 1;
    }

    const animals: AnimalKind[] = [];
    kinds.forEach((kind, index) => {
      for (let copy = 0; copy < (counts[index] ?? 0); copy += 1) animals.push(kind);
    });

    let target: AnimalKind | null = null;
    const eligible = kinds.filter((_kind, index) => {
      const count = counts[index] ?? 0;
      return count >= 1 && count <= 8;
    });
    if (random() < 0.6 && eligible.length > 0) {
      target = eligible[Math.floor(random() * eligible.length)] ?? null;
    }
    const correct = target ? (counts[kinds.indexOf(target)] ?? 0) : total;

    const pool: number[] = [];
    for (let value = 1; value <= 20; value += 1) {
      if (value !== correct && Math.abs(value - correct) <= 2) pool.push(value);
    }
    if (pool.length < 2) continue;

    const distractors: number[] = [];
    while (distractors.length < 2 && pool.length > 0) {
      const picked = pool.splice(Math.floor(random() * pool.length), 1)[0];
      if (picked !== undefined) distractors.push(picked);
    }
    if (distractors.length < 2) continue;

    const options: number[] = [correct];
    for (const distractor of distractors) options.push(distractor);
    for (let i = options.length - 1; i > 0; i -= 1) {
      swap(options, i, Math.floor(random() * (i + 1)));
    }
    for (let i = animals.length - 1; i > 0; i -= 1) {
      swap(animals, i, Math.floor(random() * (i + 1)));
    }

    const timer = tier <= 20 ? 12 : tier <= 50 ? 10 : 9;
    const layoutSeed = (levelNum * 131 + seed + attempt * 17) >>> 0 || 1;
    const level: CountingFarmLevel = { target, animals, options, correct, timer, layoutSeed };
    if (isValidLevel(level)) return level;
  }

  return {
    target: null,
    animals: ["cow", "pig", "sheep", "duck", "chicken", "rabbit", "goat"],
    options: [6, 7, 8],
    correct: 7,
    timer: 12,
    layoutSeed: (levelNum * 17) >>> 0 || 1,
  };
}

/** Difficulty curve for the HUD/audit page, following the legacy level tiers. */
export function difficultyFor(index: number): number {
  if (index <= 10) return 1 + Math.floor((index - 1) / 6);
  if (index <= 20) return 3;
  if (index <= 35) return 4;
  if (index <= 50) return 5;
  if (index <= 65) return 6;
  if (index <= 80) return 7;
  if (index <= 95) return 8;
  return 10;
}

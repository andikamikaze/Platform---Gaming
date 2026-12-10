/*
 * Pure Geography Quiz rules, fact bank and endless generator, ported from
 * Gaming/geography-quiz.js. No Phaser, no DOM: reused by the scene, the level
 * campaign and the unit tests.
 */

export const CAMPAIGN_LEVELS = 100;
/** Legacy auto-advance delay after an answer is revealed (950 ms). */
export const REVEAL_AUTO_MS = 950;

/** One quiz question. Plain serialisable data. */
export interface GqQuestion {
  prompt: string;
  options: string[];
  answer: string;
  hint: string;
  explain: string;
  /** Country whose simplified flag is drawn above the prompt. */
  flag?: string;
}

/** One playable level: a question pack with a per-question clock. */
export interface GqLevelData {
  name: string;
  topic: string;
  /** Seconds per question. */
  timeLimit: number;
  /** Questions that must be correct to clear the level. */
  pass: number;
  questions: GqQuestion[];
  endless?: boolean;
}

/** Raw legacy question shape (q/o/a/h/e and an optional flag country). */
export interface RawQuestion {
  q: string;
  o: string[];
  a: string;
  h?: string;
  e?: string;
  art?: string;
}

/** Raw legacy level shape. */
export interface RawLevel {
  name?: string;
  topic?: string;
  time?: number;
  pass?: number;
  questions: RawQuestion[];
}

/* ------------------------------- fact bank ------------------------------- */

export interface CountryFact {
  country: string;
  capital: string;
  continent: string;
}

/** Legacy COUNTRIES: [country, capital, continent]. */
export const COUNTRIES: readonly CountryFact[] = [
  { country: "Japan", capital: "Tokyo", continent: "Asia" },
  { country: "Egypt", capital: "Cairo", continent: "Africa" },
  { country: "Brazil", capital: "Brasilia", continent: "South America" },
  { country: "Canada", capital: "Ottawa", continent: "North America" },
  { country: "Australia", capital: "Canberra", continent: "Oceania" },
  { country: "France", capital: "Paris", continent: "Europe" },
  { country: "Kenya", capital: "Nairobi", continent: "Africa" },
  { country: "India", capital: "New Delhi", continent: "Asia" },
  { country: "Italy", capital: "Rome", continent: "Europe" },
  { country: "Mexico", capital: "Mexico City", continent: "North America" },
  { country: "Peru", capital: "Lima", continent: "South America" },
  { country: "Norway", capital: "Oslo", continent: "Europe" },
  { country: "China", capital: "Beijing", continent: "Asia" },
  { country: "Morocco", capital: "Rabat", continent: "Africa" },
  { country: "Spain", capital: "Madrid", continent: "Europe" },
  { country: "Germany", capital: "Berlin", continent: "Europe" },
  { country: "United Kingdom", capital: "London", continent: "Europe" },
  { country: "Russia", capital: "Moscow", continent: "Europe" },
  { country: "Argentina", capital: "Buenos Aires", continent: "South America" },
  { country: "South Korea", capital: "Seoul", continent: "Asia" },
  { country: "Thailand", capital: "Bangkok", continent: "Asia" },
  { country: "Turkey", capital: "Ankara", continent: "Asia" },
  { country: "United States", capital: "Washington, D.C.", continent: "North America" },
  { country: "Indonesia", capital: "Jakarta", continent: "Asia" },
  { country: "Nigeria", capital: "Abuja", continent: "Africa" },
  { country: "South Africa", capital: "Pretoria", continent: "Africa" },
  { country: "New Zealand", capital: "Wellington", continent: "Oceania" },
  { country: "Sweden", capital: "Stockholm", continent: "Europe" },
  { country: "Poland", capital: "Warsaw", continent: "Europe" },
  { country: "Greece", capital: "Athens", continent: "Europe" },
  { country: "Portugal", capital: "Lisbon", continent: "Europe" },
  { country: "Chile", capital: "Santiago", continent: "South America" },
  { country: "Colombia", capital: "Bogota", continent: "South America" },
  { country: "Vietnam", capital: "Hanoi", continent: "Asia" },
  { country: "Saudi Arabia", capital: "Riyadh", continent: "Asia" },
  { country: "Ethiopia", capital: "Addis Ababa", continent: "Africa" },
  { country: "Mongolia", capital: "Ulaanbaatar", continent: "Asia" },
  { country: "Ukraine", capital: "Kyiv", continent: "Europe" },
  { country: "Ireland", capital: "Dublin", continent: "Europe" },
  { country: "Philippines", capital: "Manila", continent: "Asia" },
];

export const CONTINENTS: readonly string[] = [
  "Asia",
  "Africa",
  "Europe",
  "North America",
  "South America",
  "Oceania",
];

/* --------------------------- simplified flags ---------------------------- */

/** A filled rectangle in the 60x40 flag space. */
export interface FlagRect {
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
}

/** A filled circle in the 60x40 flag space. */
export interface FlagCircle {
  cx: number;
  cy: number;
  radius: number;
  color: string;
}

/** Plain-data flag design; the scene draws it with Phaser graphics. */
export interface FlagDesign {
  background: string;
  rects: readonly FlagRect[];
  circles: readonly FlagCircle[];
}

function rect(x: number, y: number, width: number, height: number, color: string): FlagRect {
  return { x, y, width, height, color };
}

function circle(cx: number, cy: number, radius: number, color: string): FlagCircle {
  return { cx, cy, radius, color };
}

/**
 * The eight flags the legacy flagSVG() supported, as plain shapes on a 60x40
 * canvas. The scene scales them; logic stays renderer-free.
 */
export const FLAG_DESIGNS: Readonly<Record<string, FlagDesign>> = {
  Japan: { background: "#ffffff", rects: [], circles: [circle(30, 20, 9, "#bc002d")] },
  France: {
    background: "#ffffff",
    rects: [rect(0, 0, 20, 40, "#0055a4"), rect(40, 0, 20, 40, "#ef4135")],
    circles: [],
  },
  Italy: {
    background: "#ffffff",
    rects: [rect(0, 0, 20, 40, "#008c45"), rect(40, 0, 20, 40, "#cd212a")],
    circles: [],
  },
  Germany: {
    background: "#000000",
    rects: [rect(0, 13.333, 60, 13.333, "#dd0000"), rect(0, 26.666, 60, 13.334, "#ffce00")],
    circles: [],
  },
  Indonesia: { background: "#ffffff", rects: [rect(0, 0, 60, 20, "#ce1126")], circles: [] },
  Nigeria: {
    background: "#ffffff",
    rects: [rect(0, 0, 20, 40, "#008751"), rect(40, 0, 20, 40, "#008751")],
    circles: [],
  },
  Sweden: {
    background: "#006aa7",
    rects: [rect(16, 0, 8, 40, "#fecc00"), rect(0, 16, 60, 8, "#fecc00")],
    circles: [],
  },
  Poland: { background: "#ffffff", rects: [rect(0, 20, 60, 20, "#dc143c")], circles: [] },
};

/** Legacy FLAG_POOL: countries with a simplified flag. */
export const FLAG_POOL: readonly string[] = Object.keys(FLAG_DESIGNS);

export function flagDesign(country: string | undefined): FlagDesign | null {
  if (!country) return null;
  return FLAG_DESIGNS[country] ?? null;
}

/* --------------------------- seeded randomness --------------------------- */

/** mulberry32: small, fast, deterministic across runs and platforms. */
export function createSeededRandom(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), t | 1);
    r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export function seededShuffle<T>(items: readonly T[], random: () => number): T[] {
  const copy = items.slice();
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const a = copy[i];
    const b = copy[j];
    if (a === undefined || b === undefined) continue;
    copy[i] = b;
    copy[j] = a;
  }
  return copy;
}

function pickDistractors(pool: readonly string[], correct: string, random: () => number, count: number): string[] {
  return seededShuffle(pool.filter((item) => item !== correct), random).slice(0, count);
}

/** Wrapping list access that keeps noUncheckedIndexedAccess happy. */
function at<T>(items: readonly T[], index: number): T {
  const item = items[index % items.length];
  if (item === undefined) throw new Error("Cannot pick from an empty pool.");
  return item;
}

/* ----------------------------- normalization ----------------------------- */

export function normalizeQuestion(raw: RawQuestion): GqQuestion {
  const question: GqQuestion = {
    prompt: raw.q,
    options: raw.o.slice(),
    answer: raw.a,
    hint: raw.h ?? "",
    explain: raw.e ?? "",
  };
  if (raw.art) question.flag = raw.art;
  return question;
}

export function normalizeLevel(def: RawLevel, endless: boolean): GqLevelData {
  const questions = def.questions.map(normalizeQuestion);
  const fallbackPass = Math.ceil(Math.max(1, questions.length) * 0.7);
  const level: GqLevelData = {
    name: def.name ?? "Geography",
    topic: def.topic ?? "Geography",
    timeLimit: Math.max(8, Number(def.time) || 15),
    pass: Math.max(1, Math.min(Math.max(1, questions.length), Number(def.pass) || fallbackPass)),
    questions,
  };
  if (endless) level.endless = true;
  return level;
}

/* ------------------------- 101+ endless generator ------------------------ */

/**
 * Endless expedition for level 101+, ported from generateEndlessLevel().
 * Seeded by the level number, so the same index always deals the same pack.
 */
export function generateEndlessLevel(levelNum: number): GqLevelData {
  const rand = createSeededRandom(((levelNum * 2654435761) ^ 0x9e3779b9) >>> 0);
  const n = 10 + Math.min(5, Math.floor((levelNum - 101) / 20)); // 10..15
  const pass = Math.min(n, 7 + Math.min(2, Math.floor((levelNum - 101) / 25))); // 7..9
  const time = Math.max(9, 14 - Math.floor((levelNum - 101) / 30)); // 14 down to 9
  const kinds = ["capital", "continent", "flag"];
  const usedPrompts = new Set<string>();
  const questions: GqQuestion[] = [];
  const countryPool = seededShuffle(COUNTRIES, rand);
  const flagPool = FLAG_POOL.slice();

  for (let i = 0; i < n; i += 1) {
    const kind = at(kinds, Math.floor(rand() * kinds.length));
    let question: GqQuestion | null = null;
    let guard = 0;
    while (!question && guard < 30) {
      guard += 1;
      if (kind === "capital") {
        const fact = at(countryPool, i + guard);
        const prompt = `What is the capital of ${fact.country}?`;
        if (usedPrompts.has(prompt)) continue;
        const options = seededShuffle(
          [fact.capital].concat(pickDistractors(COUNTRIES.map((entry) => entry.capital), fact.capital, rand, 3)),
          rand,
        );
        question = {
          prompt,
          options,
          answer: fact.capital,
          hint: "Think of the country's official capital.",
          explain: `${fact.capital} is the capital of ${fact.country}.`,
        };
        usedPrompts.add(prompt);
      } else if (kind === "continent") {
        const fact = at(countryPool, i * 3 + guard);
        const prompt = `Which continent is ${fact.country} in?`;
        if (usedPrompts.has(prompt)) continue;
        const options = seededShuffle(
          [fact.continent].concat(pickDistractors(CONTINENTS, fact.continent, rand, 3)),
          rand,
        );
        question = {
          prompt,
          options,
          answer: fact.continent,
          hint: "Use the region as a clue.",
          explain: `${fact.country} is in ${fact.continent}.`,
        };
        usedPrompts.add(prompt);
      } else {
        const flagCountry = at(flagPool, Math.floor(rand() * flagPool.length));
        const prompt = "Which country does this flag belong to?";
        const key = `${prompt}:${flagCountry}:${i}`;
        if (usedPrompts.has(key)) continue;
        const options = seededShuffle(
          [flagCountry].concat(pickDistractors(flagPool, flagCountry, rand, 3)),
          rand,
        );
        question = {
          prompt,
          options,
          answer: flagCountry,
          hint: "Look at colors and layout.",
          explain: `This is the flag of ${flagCountry}.`,
          flag: flagCountry,
        };
        usedPrompts.add(key);
      }
    }
    if (!question) {
      const fact = at(COUNTRIES, i);
      question = {
        prompt: `What is the capital of ${fact.country}?`,
        options: seededShuffle(
          [fact.capital].concat(pickDistractors(COUNTRIES.map((entry) => entry.capital), fact.capital, rand, 3)),
          rand,
        ),
        answer: fact.capital,
        hint: "Capital city.",
        explain: `${fact.capital} is the capital of ${fact.country}.`,
      };
    }
    questions.push(question);
  }

  const tier = Math.floor((levelNum - 101) / 10) + 1;
  return normalizeLevel(
    {
      name: `Endless Expedition ${tier}`,
      topic: "Mixed Geography (Endless)",
      time,
      pass,
      questions: questions.map((question) => ({
        q: question.prompt,
        o: question.options,
        a: question.answer,
        h: question.hint,
        e: question.explain,
        ...(question.flag ? { art: question.flag } : {}),
      })),
    },
    true,
  );
}

/* ------------------------------- validation ------------------------------ */

/** True when a question carries everything the board needs to render it. */
export function isQuestionValid(question: GqQuestion): boolean {
  return (
    typeof question.prompt === "string" &&
    question.prompt.trim().length > 0 &&
    Array.isArray(question.options) &&
    question.options.length >= 2 &&
    question.options.every((option) => typeof option === "string" && option.trim().length > 0) &&
    new Set(question.options).size === question.options.length &&
    question.options.includes(question.answer) &&
    typeof question.hint === "string" &&
    question.hint.trim().length > 0 &&
    typeof question.explain === "string" &&
    question.explain.trim().length > 0 &&
    (question.flag === undefined || flagDesign(question.flag) !== null)
  );
}

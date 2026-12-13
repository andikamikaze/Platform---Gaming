/*
 * Pure Periodic Quiz rules, element table and endless generator, ported from
 * Gaming/periodic-quiz.js. No Phaser, no DOM: reused by the scene, the level
 * campaign and the unit tests.
 */

export const CAMPAIGN_LEVELS = 100;
/** Lives per run (legacy LIVES). */
export const LIVES = 3;
/** Cheat cap for +1 life (legacy MAX_LIVES). */
export const MAX_LIVES = 5;
/** Per-question clock (legacy TURN_MS). */
export const TURN_MS = 25_000;
/** Legacy auto-advance delays after the answer is revealed. */
export const REVEAL_GOOD_MS = 1_200;
export const REVEAL_BAD_MS = 1_700;
/** The periodic table is 18 groups wide. */
export const TABLE_COLUMNS = 18;

export type PqFamily = "al" | "ae" | "tm" | "pt" | "ml" | "nm" | "hl" | "ng" | "ln" | "ac" | "un";
export type PqKind = "find" | "name" | "symbol" | "number";

/** One element of the legacy table: symbol, name, atomic number, group, period row, family. */
export interface PqElement {
  symbol: string;
  name: string;
  number: number;
  col: number;
  row: number;
  family: PqFamily;
}

/** One quiz question. Plain serialisable data, same shape as the legacy LEVELS items. */
export interface PqQuestion {
  kind: PqKind;
  sym: string;
  name: string;
  z: number;
  prompt: string;
  /** Null for "find on table" questions. */
  options: string[] | null;
  answer: string;
  hint: string;
  explanation: string;
}

/** One campaign level: a question pack with a per-question clock. */
export interface PqLevelData {
  name: string;
  /** Seconds per question. */
  timeLimit: number;
  questions: PqQuestion[];
  endless?: boolean;
}

/** A picked answer: element symbol for "find", option index otherwise. */
export type PqPick = string | number;

/** Raw legacy level shape (LEVELS[] entries). */
export interface LegacyQuestion {
  kind: PqKind;
  sym: string;
  name: string;
  z: number;
  prompt: string;
  options: string[] | null;
  answer: string;
  hint: string;
  explanation: string;
}

export interface LegacyLevel {
  id: number;
  name: string;
  items: LegacyQuestion[];
}

/* ------------------------------ element table ----------------------------- */

type ElementTuple = readonly [
  symbol: string,
  name: string,
  number: number,
  col: number,
  row: number,
  family: PqFamily,
];

/* Ported verbatim from Gaming/periodic-quiz.js: rows 1-7 = main table,
   row 8 = spacer, rows 9-10 = f-block. */
const ELEMENT_TUPLES: readonly ElementTuple[] = [
  ["H", "Hydrogen", 1, 1, 1, "nm"],
  ["He", "Helium", 2, 18, 1, "ng"],
  ["Li", "Lithium", 3, 1, 2, "al"],
  ["Be", "Beryllium", 4, 2, 2, "ae"],
  ["B", "Boron", 5, 13, 2, "ml"],
  ["C", "Carbon", 6, 14, 2, "nm"],
  ["N", "Nitrogen", 7, 15, 2, "nm"],
  ["O", "Oxygen", 8, 16, 2, "nm"],
  ["F", "Fluorine", 9, 17, 2, "hl"],
  ["Ne", "Neon", 10, 18, 2, "ng"],
  ["Na", "Sodium", 11, 1, 3, "al"],
  ["Mg", "Magnesium", 12, 2, 3, "ae"],
  ["Al", "Aluminium", 13, 13, 3, "pt"],
  ["Si", "Silicon", 14, 14, 3, "ml"],
  ["P", "Phosphorus", 15, 15, 3, "nm"],
  ["S", "Sulfur", 16, 16, 3, "nm"],
  ["Cl", "Chlorine", 17, 17, 3, "hl"],
  ["Ar", "Argon", 18, 18, 3, "ng"],
  ["K", "Potassium", 19, 1, 4, "al"],
  ["Ca", "Calcium", 20, 2, 4, "ae"],
  ["Sc", "Scandium", 21, 3, 4, "tm"],
  ["Ti", "Titanium", 22, 4, 4, "tm"],
  ["V", "Vanadium", 23, 5, 4, "tm"],
  ["Cr", "Chromium", 24, 6, 4, "tm"],
  ["Mn", "Manganese", 25, 7, 4, "tm"],
  ["Fe", "Iron", 26, 8, 4, "tm"],
  ["Co", "Cobalt", 27, 9, 4, "tm"],
  ["Ni", "Nickel", 28, 10, 4, "tm"],
  ["Cu", "Copper", 29, 11, 4, "tm"],
  ["Zn", "Zinc", 30, 12, 4, "tm"],
  ["Ga", "Gallium", 31, 13, 4, "pt"],
  ["Ge", "Germanium", 32, 14, 4, "ml"],
  ["As", "Arsenic", 33, 15, 4, "ml"],
  ["Se", "Selenium", 34, 16, 4, "nm"],
  ["Br", "Bromine", 35, 17, 4, "hl"],
  ["Kr", "Krypton", 36, 18, 4, "ng"],
  ["Rb", "Rubidium", 37, 1, 5, "al"],
  ["Sr", "Strontium", 38, 2, 5, "ae"],
  ["Y", "Yttrium", 39, 3, 5, "tm"],
  ["Zr", "Zirconium", 40, 4, 5, "tm"],
  ["Nb", "Niobium", 41, 5, 5, "tm"],
  ["Mo", "Molybdenum", 42, 6, 5, "tm"],
  ["Tc", "Technetium", 43, 7, 5, "tm"],
  ["Ru", "Ruthenium", 44, 8, 5, "tm"],
  ["Rh", "Rhodium", 45, 9, 5, "tm"],
  ["Pd", "Palladium", 46, 10, 5, "tm"],
  ["Ag", "Silver", 47, 11, 5, "tm"],
  ["Cd", "Cadmium", 48, 12, 5, "tm"],
  ["In", "Indium", 49, 13, 5, "pt"],
  ["Sn", "Tin", 50, 14, 5, "pt"],
  ["Sb", "Antimony", 51, 15, 5, "ml"],
  ["Te", "Tellurium", 52, 16, 5, "ml"],
  ["I", "Iodine", 53, 17, 5, "hl"],
  ["Xe", "Xenon", 54, 18, 5, "ng"],
  ["Cs", "Caesium", 55, 1, 6, "al"],
  ["Ba", "Barium", 56, 2, 6, "ae"],
  ["La", "Lanthanum", 57, 3, 9, "ln"],
  ["Ce", "Cerium", 58, 4, 9, "ln"],
  ["Pr", "Praseodymium", 59, 5, 9, "ln"],
  ["Nd", "Neodymium", 60, 6, 9, "ln"],
  ["Pm", "Promethium", 61, 7, 9, "ln"],
  ["Sm", "Samarium", 62, 8, 9, "ln"],
  ["Eu", "Europium", 63, 9, 9, "ln"],
  ["Gd", "Gadolinium", 64, 10, 9, "ln"],
  ["Tb", "Terbium", 65, 11, 9, "ln"],
  ["Dy", "Dysprosium", 66, 12, 9, "ln"],
  ["Ho", "Holmium", 67, 13, 9, "ln"],
  ["Er", "Erbium", 68, 14, 9, "ln"],
  ["Tm", "Thulium", 69, 15, 9, "ln"],
  ["Yb", "Ytterbium", 70, 16, 9, "ln"],
  ["Lu", "Lutetium", 71, 17, 9, "ln"],
  ["Hf", "Hafnium", 72, 4, 6, "tm"],
  ["Ta", "Tantalum", 73, 5, 6, "tm"],
  ["W", "Tungsten", 74, 6, 6, "tm"],
  ["Re", "Rhenium", 75, 7, 6, "tm"],
  ["Os", "Osmium", 76, 8, 6, "tm"],
  ["Ir", "Iridium", 77, 9, 6, "tm"],
  ["Pt", "Platinum", 78, 10, 6, "tm"],
  ["Au", "Gold", 79, 11, 6, "tm"],
  ["Hg", "Mercury", 80, 12, 6, "tm"],
  ["Tl", "Thallium", 81, 13, 6, "pt"],
  ["Pb", "Lead", 82, 14, 6, "pt"],
  ["Bi", "Bismuth", 83, 15, 6, "pt"],
  ["Po", "Polonium", 84, 16, 6, "pt"],
  ["At", "Astatine", 85, 17, 6, "hl"],
  ["Rn", "Radon", 86, 18, 6, "ng"],
  ["Fr", "Francium", 87, 1, 7, "al"],
  ["Ra", "Radium", 88, 2, 7, "ae"],
  ["Ac", "Actinium", 89, 3, 10, "ac"],
  ["Th", "Thorium", 90, 4, 10, "ac"],
  ["Pa", "Protactinium", 91, 5, 10, "ac"],
  ["U", "Uranium", 92, 6, 10, "ac"],
  ["Np", "Neptunium", 93, 7, 10, "ac"],
  ["Pu", "Plutonium", 94, 8, 10, "ac"],
  ["Am", "Americium", 95, 9, 10, "ac"],
  ["Cm", "Curium", 96, 10, 10, "ac"],
  ["Bk", "Berkelium", 97, 11, 10, "ac"],
  ["Cf", "Californium", 98, 12, 10, "ac"],
  ["Es", "Einsteinium", 99, 13, 10, "ac"],
  ["Fm", "Fermium", 100, 14, 10, "ac"],
  ["Md", "Mendelevium", 101, 15, 10, "ac"],
  ["No", "Nobelium", 102, 16, 10, "ac"],
  ["Lr", "Lawrencium", 103, 17, 10, "ac"],
  ["Rf", "Rutherfordium", 104, 4, 7, "tm"],
  ["Db", "Dubnium", 105, 5, 7, "tm"],
  ["Sg", "Seaborgium", 106, 6, 7, "tm"],
  ["Bh", "Bohrium", 107, 7, 7, "tm"],
  ["Hs", "Hassium", 108, 8, 7, "tm"],
  ["Mt", "Meitnerium", 109, 9, 7, "un"],
  ["Ds", "Darmstadtium", 110, 10, 7, "un"],
  ["Rg", "Roentgenium", 111, 11, 7, "un"],
  ["Cn", "Copernicium", 112, 12, 7, "tm"],
  ["Nh", "Nihonium", 113, 13, 7, "pt"],
  ["Fl", "Flerovium", 114, 14, 7, "pt"],
  ["Mc", "Moscovium", 115, 15, 7, "pt"],
  ["Lv", "Livermorium", 116, 16, 7, "pt"],
  ["Ts", "Tennessine", 117, 17, 7, "hl"],
  ["Og", "Oganesson", 118, 18, 7, "ng"],
];

export const ELEMENTS: readonly PqElement[] = ELEMENT_TUPLES.map(([symbol, name, number, col, row, family]) => ({
  symbol,
  name,
  number,
  col,
  row,
  family,
}));

export const ELEMENT_BY_SYMBOL: ReadonlyMap<string, PqElement> = new Map(
  ELEMENTS.map((element) => [element.symbol, element]),
);

export function elementFor(symbol: string): PqElement | null {
  return ELEMENT_BY_SYMBOL.get(symbol) ?? null;
}

/** Non-empty table rows in display order (1-7, then the 9/10 f-block rows). */
export const TABLE_ROWS: readonly number[] = [...new Set(ELEMENTS.map((element) => element.row))].sort(
  (a, b) => a - b,
);

export interface PqFamilyInfo {
  color: string;
  label: string;
}

/** Legacy FAM palette and labels. */
export const FAMILIES: Readonly<Record<PqFamily, PqFamilyInfo>> = {
  al: { color: "#fca5a5", label: "Alkali metal" },
  ae: { color: "#fdba74", label: "Alkaline earth" },
  tm: { color: "#fde047", label: "Transition metal" },
  pt: { color: "#86efac", label: "Post-transition" },
  ml: { color: "#5eead4", label: "Metalloid" },
  nm: { color: "#93c5fd", label: "Nonmetal" },
  hl: { color: "#c4b5fd", label: "Halogen" },
  ng: { color: "#f0abfc", label: "Noble gas" },
  ln: { color: "#fbcfe8", label: "Lanthanide" },
  ac: { color: "#a5b4fc", label: "Actinide" },
  un: { color: "#e5e7eb", label: "Unknown" },
};

export const KIND_LABELS: Readonly<Record<PqKind, string>> = {
  find: "Find on table",
  name: "Name",
  symbol: "Symbol",
  number: "Atomic number",
};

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

/* ------------------------- 101+ endless generator ------------------------ */

function pickDistractors(
  pool: readonly PqElement[],
  element: PqElement,
  random: () => number,
  get: (item: PqElement) => string,
): string[] {
  let source = pool.filter((item) => item.number !== element.number);
  if (source.length < 3) source = ELEMENTS.filter((item) => item.number !== element.number);
  return seededShuffle(source, random)
    .slice(0, 3)
    .map(get);
}

/**
 * Endless pack for level 101+, ported from generateEndlessLevel().
 * Seeded by the level number, so the same index always deals the same pack.
 */
export function generateEndlessLevel(levelNum: number): PqLevelData {
  const random = createSeededRandom((levelNum * 2654435761) >>> 0);
  const tier = Math.max(0, levelNum - 101);
  const count = Math.min(20, 12 + Math.floor(tier / 10));
  const maxZ = Math.min(118, 36 + tier * 2);
  const pool = ELEMENTS.filter((element) => element.number <= Math.max(36, maxZ));
  const picks = seededShuffle(pool, random).slice(0, count);
  const kinds: readonly PqKind[] = ["find", "name", "symbol", "number"];
  const offset = Math.floor(random() * kinds.length);

  const questions: PqQuestion[] = picks.map((element, index) => {
    const kind = kinds[(index + offset) % kinds.length] ?? "name";
    const question: PqQuestion = {
      kind,
      sym: element.symbol,
      name: element.name,
      z: element.number,
      prompt: "",
      options: null,
      answer: "",
      hint: `Think about element #${element.number} (${element.name}).`,
      explanation: `${element.name} (${element.symbol}) is element #${element.number}.`,
    };
    if (kind === "find") {
      const period = element.row <= 7 ? String(element.row) : element.row === 9 ? "6 (lanthanide row)" : "7 (actinide row)";
      question.prompt = `Tap ${element.name} (${element.symbol}) on the table.`;
      question.answer = element.symbol;
      question.hint = `Look around period ${period}, group ${element.col}.`;
      return question;
    }
    if (kind === "name") {
      question.prompt = `Which element has atomic number ${element.number}?`;
      question.answer = element.name;
      question.options = seededShuffle(
        [element.name, ...pickDistractors(pool, element, random, (item) => item.name)],
        random,
      );
    } else if (kind === "symbol") {
      question.prompt = `Which symbol belongs to ${element.name}?`;
      question.answer = element.symbol;
      question.options = seededShuffle(
        [element.symbol, ...pickDistractors(pool, element, random, (item) => item.symbol)],
        random,
      );
    } else {
      question.prompt = `What is the atomic number of ${element.name} (${element.symbol})?`;
      question.answer = String(element.number);
      const candidates: string[] = [];
      for (let delta = 1; delta <= 18; delta += 1) {
        if (element.number - delta >= 1) candidates.push(String(element.number - delta));
        if (element.number + delta <= 118) candidates.push(String(element.number + delta));
      }
      question.options = seededShuffle(
        [String(element.number), ...seededShuffle(candidates, random).slice(0, 3)],
        random,
      );
    }
    return question;
  });

  return { name: `Endless Pack ${levelNum}`, timeLimit: TURN_MS / 1000, questions, endless: true };
}

/* --------------------------- rules and helpers --------------------------- */

/** Turns a legacy LEVELS entry into plain level data. */
export function normalizeLegacyLevel(entry: LegacyLevel): PqLevelData {
  return {
    name: entry.name,
    timeLimit: TURN_MS / 1000,
    questions: entry.items.map((item) => ({
      ...item,
      options: item.options ? item.options.slice() : null,
    })),
  };
}

/** True when the pick answers the question. */
export function judge(question: PqQuestion, pick: PqPick): boolean {
  if (question.kind === "find") return pick === question.answer;
  return typeof pick === "number" && question.options?.[pick] === question.answer;
}

/** The pick that answers the question (element symbol for find, option index otherwise). */
export function correctPick(question: PqQuestion): PqPick {
  if (question.kind === "find") return question.answer;
  return question.options ? question.options.indexOf(question.answer) : -1;
}

/** Human readable answer used in the reveal feedback. */
export function answerText(question: PqQuestion): string {
  if (question.kind === "find") return `${question.name} (${question.sym})`;
  if (question.kind === "name") return question.answer;
  if (question.kind === "symbol") return `${question.answer} - ${question.name}`;
  return `#${question.answer}`;
}

/**
 * Moves the table cursor like the legacy D-pad: horizontally inside the same
 * row, vertically to the nearest column of the next non-empty row.
 */
export function moveCursor(symbol: string, dx: number, dy: number): string {
  const current = ELEMENT_BY_SYMBOL.get(symbol) ?? ELEMENTS[0];
  if (!current) return symbol;
  if (dx !== 0) {
    const row = ELEMENTS.filter((element) => element.row === current.row).sort((a, b) => a.col - b.col);
    const index = row.findIndex((element) => element.symbol === current.symbol);
    const next = row[(index + dx + row.length) % row.length];
    return next ? next.symbol : current.symbol;
  }
  if (dy !== 0) {
    let rowIndex = TABLE_ROWS.indexOf(current.row);
    for (let step = 0; step < TABLE_ROWS.length; step += 1) {
      rowIndex = (rowIndex + dy + TABLE_ROWS.length) % TABLE_ROWS.length;
      const rowValue = TABLE_ROWS[rowIndex];
      if (rowValue === undefined) continue;
      const candidates = ELEMENTS.filter((element) => element.row === rowValue);
      const first = candidates[0];
      if (!first) continue;
      let best = first;
      for (const candidate of candidates) {
        if (Math.abs(candidate.col - current.col) < Math.abs(best.col - current.col)) best = candidate;
      }
      return best.symbol;
    }
  }
  return current.symbol;
}

/** True when a question carries everything the board needs to render it. */
export function isQuestionValid(question: PqQuestion): boolean {
  const element = ELEMENT_BY_SYMBOL.get(question.sym);
  if (!element || element.name !== question.name || element.number !== question.z) return false;
  if (typeof question.prompt !== "string" || question.prompt.trim().length === 0) return false;
  if (typeof question.hint !== "string" || question.hint.trim().length === 0) return false;
  if (typeof question.explanation !== "string" || question.explanation.trim().length === 0) return false;
  if (question.kind === "find") {
    return question.options === null && question.answer === question.sym;
  }
  const options = question.options;
  if (!Array.isArray(options) || options.length < 2) return false;
  if (options.some((option) => typeof option !== "string" || option.trim().length === 0)) return false;
  if (new Set(options).size !== options.length || !options.includes(question.answer)) return false;
  if (question.kind === "name") return question.answer === question.name;
  if (question.kind === "symbol") return question.answer === question.sym;
  return question.answer === String(question.z);
}

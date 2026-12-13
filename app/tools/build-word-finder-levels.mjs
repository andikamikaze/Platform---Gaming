#!/usr/bin/env node
/*
 * Word Finder level builder + validator.
 *
 * Builds crossword-style levels for src/games/word-finder from the game's own
 * dictionary: a 3-7 letter wheel, a connected grid of crossing target words
 * (longest placed first) and a deterministic seed. It can also validate the
 * LEVELS block already committed in levels.ts.
 *
 *   node tools/build-word-finder-levels.mjs                # build + validate 100 fresh levels
 *   node tools/build-word-finder-levels.mjs --check        # validate the block in levels.ts
 *   node tools/build-word-finder-levels.mjs --emit         # print a fresh LEVELS block
 *   node tools/build-word-finder-levels.mjs --write        # rewrite the block in levels.ts
 *
 * Options: --count <n> --seed <n> --no-unique --verbose
 *
 * Rules enforced per level:
 *   - 3-7 lowercase wheel letters, no other characters;
 *   - every target word is 3+ letters, in the dictionary and buildable from
 *     the wheel (a wheel letter can be used once per word);
 *   - the grid is rectangular (A-Z letters or "#" blocks), tightly cropped,
 *     single connected, and every letter cell belongs to a target word;
 *   - every maximal run of two or more cells is exactly one target word and
 *     each target word appears exactly once (intersections share letters);
 *   - optionally, the grid has exactly one dictionary solution.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const APP_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const GAME_DIR = join(APP_ROOT, "src", "games", "word-finder");
const DICTIONARY_PATH = join(GAME_DIR, "dictionary.txt");
const LEVELS_PATH = join(GAME_DIR, "levels.ts");
const LEVELS_BEGIN = "WORD_FINDER_LEVELS_BEGIN";
const LEVELS_END = "WORD_FINDER_LEVELS_END";

const MIN_WORD = 3;
const MIN_WHEEL = 3;
const MAX_WHEEL = 7;
const MAX_GRID = 11;
const WORK_SIZE = 15;
const DEFAULT_COUNT = 100;
const DEFAULT_SEED = 20261213;
const COMMON_RANK = 12000;
/** Targets come from a tighter slice: rarer words make a level unfair to guess. */
const TARGET_RANK = 8000;
/** Below this frequency rank words are mostly function words ("the", "and"), poor targets. */
const MIN_TARGET_RANK = 400;
/** Valid dictionary entries that make poor puzzle answers (names, interjections, slang). */
const WEAK_TARGETS = new Set(
  `pam wha yah takin heil lucifer meth puke hong lang bam ciao gosh arse patsy feces
   aids hank hale dale dean earl alec carl mac padre vicar dame bro`
    .split(/\s+/)
    .filter(Boolean),
);
const MAX_ATTEMPTS = 600;
const SOLVER_NODE_BUDGET = 400_000;

/* --------------------------------- rng ---------------------------------- */

export function mulberry32(seed) {
  let value = seed >>> 0;
  return () => {
    value = (value + 0x6d2b79f5) >>> 0;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle(items, random) {
  const result = items.slice();
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const a = result[i];
    const b = result[j];
    result[i] = b;
    result[j] = a;
  }
  return result;
}

/* ------------------------------ dictionary ------------------------------- */

function sortedLetters(word) {
  return [...word].sort().join("");
}

function letterCounts(letters) {
  const counts = new Map();
  for (const ch of letters) counts.set(ch, (counts.get(ch) ?? 0) + 1);
  return counts;
}

/** True when `word` can be spelled without reusing a wheel letter. */
export function canBuild(word, letters) {
  const counts = letterCounts(letters);
  for (const ch of word) {
    const left = counts.get(ch) ?? 0;
    if (left <= 0) return false;
    counts.set(ch, left - 1);
  }
  return true;
}

export class WordIndex {
  constructor(words) {
    this.words = words;
    this.rank = new Map();
    words.forEach((word, index) => this.rank.set(word, index));
    this.byKey = new Map();
    for (const word of words) {
      const key = sortedLetters(word);
      const list = this.byKey.get(key);
      if (list) list.push(word);
      else this.byKey.set(key, [word]);
    }
  }

  rankOf(word) {
    return this.rank.get(word) ?? Number.MAX_SAFE_INTEGER;
  }

  /** Every dictionary word that can be built from the wheel letters. */
  subAnagrams(letters) {
    const counts = letterCounts(letters);
    const keys = [...counts.keys()].sort();
    const found = new Set();
    const walk = (position, key) => {
      if (position === keys.length) {
        for (const word of this.byKey.get(key) ?? []) found.add(word);
        return;
      }
      const ch = keys[position];
      const max = counts.get(ch) ?? 0;
      for (let n = 0; n <= max; n += 1) walk(position + 1, key + ch.repeat(n));
    };
    walk(0, "");
    return [...found];
  }
}

export function loadDictionary(path = DICTIONARY_PATH) {
  const words = readFileSync(path, "utf8")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => /^[a-z]{3,10}$/.test(line));
  return [...new Set(words)];
}

/* -------------------------------- shapes --------------------------------- */

export function levelShape(index) {
  let wheelSize;
  if (index <= 3) wheelSize = 3;
  else if (index <= 12) wheelSize = 4;
  else if (index <= 32) wheelSize = 5;
  else if (index <= 62) wheelSize = 6;
  else wheelSize = 7;

  let targetCount;
  if (index <= 10) targetCount = 2;
  else if (index <= 30) targetCount = 3;
  else if (index <= 55) targetCount = 4;
  else if (index <= 80) targetCount = 5;
  else targetCount = 6;
  return { wheelSize, targetCount };
}

export function difficultyFor(index) {
  const { wheelSize, targetCount } = levelShape(index);
  return Math.max(1, Math.min(10, wheelSize + targetCount - 3));
}

/* ------------------------------- placement -------------------------------- */

function canPlace(grid, orient, word, row, col, horiz) {
  const length = word.length;
  const dr = horiz ? 0 : 1;
  const dc = horiz ? 1 : 0;
  const endRow = row + dr * (length - 1);
  const endCol = col + dc * (length - 1);
  if (row < 0 || col < 0 || endRow >= WORK_SIZE || endCol >= WORK_SIZE) return null;
  const beforeRow = row - dr;
  const beforeCol = col - dc;
  const afterRow = endRow + dr;
  const afterCol = endCol + dc;
  if (beforeRow >= 0 && beforeCol >= 0 && grid[beforeRow][beforeCol]) return null;
  if (afterRow < WORK_SIZE && afterCol < WORK_SIZE && grid[afterRow][afterCol]) return null;

  const bit = horiz ? 1 : 2;
  let crossings = 0;
  let fresh = 0;
  for (let k = 0; k < length; k += 1) {
    const r = row + dr * k;
    const c = col + dc * k;
    const current = grid[r][c];
    if (current) {
      if (current !== word[k]) return null;
      if ((orient[r][c] & bit) !== 0) return null;
      crossings += 1;
    } else {
      fresh += 1;
      if (horiz) {
        if (r > 0 && grid[r - 1][c]) return null;
        if (r < WORK_SIZE - 1 && grid[r + 1][c]) return null;
      } else {
        if (c > 0 && grid[r][c - 1]) return null;
        if (c < WORK_SIZE - 1 && grid[r][c + 1]) return null;
      }
    }
  }
  if (crossings === 0 || fresh === 0) return null;
  return { crossings, fresh };
}

function placeWord(grid, orient, placed, word, row, col, horiz) {
  const dr = horiz ? 0 : 1;
  const dc = horiz ? 1 : 0;
  const bit = horiz ? 1 : 2;
  const cells = [];
  for (let k = 0; k < word.length; k += 1) {
    const r = row + dr * k;
    const c = col + dc * k;
    grid[r][c] = word[k];
    orient[r][c] |= bit;
    cells.push([r, c]);
  }
  placed.push({ word, row, col, horiz, cells });
}

/** Places words longest-first, each one crossing the existing block. */
export function buildCrossword(words, random, maxWords = words.length) {
  const unique = [...new Set(words)];
  const shuffled = shuffle(unique, random);
  shuffled.sort((a, b) => b.length - a.length || a.localeCompare(b));
  const first = shuffled[0];
  if (!first) return null;

  const grid = Array.from({ length: WORK_SIZE }, () => new Array(WORK_SIZE).fill(""));
  const orient = Array.from({ length: WORK_SIZE }, () => new Array(WORK_SIZE).fill(0));
  const placed = [];
  placeWord(
    grid,
    orient,
    placed,
    first,
    Math.floor(WORK_SIZE / 2),
    Math.floor((WORK_SIZE - first.length) / 2),
    true,
  );

  for (const word of shuffled.slice(1)) {
    if (placed.length >= maxWords) break;
    const options = [];
    for (const entry of placed) {
      for (const [r, c] of entry.cells) {
        const ch = grid[r][c];
        for (let j = 0; j < word.length; j += 1) {
          if (word[j] !== ch) continue;
          const horiz = !entry.horiz;
          const row = horiz ? r : r - j;
          const col = horiz ? c - j : c;
          const fit = canPlace(grid, orient, word, row, col, horiz);
          if (fit) {
            options.push({
              word,
              row,
              col,
              horiz,
              score: fit.crossings * 4 + fit.fresh + word.length,
            });
          }
        }
      }
    }
    if (!options.length) continue;
    options.sort((a, b) => b.score - a.score || a.word.localeCompare(b.word));
    const top = options.slice(0, Math.min(3, options.length));
    const chosen = top[Math.floor(random() * top.length)];
    placeWord(grid, orient, placed, chosen.word, chosen.row, chosen.col, chosen.horiz);
  }

  if (placed.length < 2) return null;
  const gridRows = trimGrid(grid);
  if (!gridRows) return null;
  return { grid: gridRows, words: placed.map((entry) => entry.word) };
}

function trimGrid(grid) {
  let minRow = WORK_SIZE;
  let maxRow = -1;
  let minCol = WORK_SIZE;
  let maxCol = -1;
  for (let r = 0; r < WORK_SIZE; r += 1) {
    for (let c = 0; c < WORK_SIZE; c += 1) {
      if (!grid[r][c]) continue;
      minRow = Math.min(minRow, r);
      maxRow = Math.max(maxRow, r);
      minCol = Math.min(minCol, c);
      maxCol = Math.max(maxCol, c);
    }
  }
  if (maxRow < 0) return null;
  const rows = [];
  for (let r = minRow; r <= maxRow; r += 1) {
    let row = "";
    for (let c = minCol; c <= maxCol; c += 1) row += grid[r][c] || "#";
    rows.push(row.toUpperCase());
  }
  return rows;
}

/* ------------------------------- structure ------------------------------- */

export function gridRuns(rows) {
  const runs = [];
  const height = rows.length;
  const width = rows[0]?.length ?? 0;

  for (let r = 0; r < height; r += 1) {
    let start = -1;
    for (let c = 0; c <= width; c += 1) {
      const letter = c < width && rows[r][c] !== "#";
      if (letter && start < 0) start = c;
      if (!letter && start >= 0) {
        const length = c - start;
        if (length >= 2) {
          const cells = [];
          for (let x = start; x < c; x += 1) cells.push([r, x]);
          runs.push({ dir: "across", cells, length, text: cells.map(([rr, cc]) => rows[rr][cc]).join("") });
        }
        start = -1;
      }
    }
  }

  for (let c = 0; c < width; c += 1) {
    let start = -1;
    for (let r = 0; r <= height; r += 1) {
      const letter = r < height && rows[r][c] !== "#";
      if (letter && start < 0) start = r;
      if (!letter && start >= 0) {
        const length = r - start;
        if (length >= 2) {
          const cells = [];
          for (let y = start; y < r; y += 1) cells.push([y, c]);
          runs.push({ dir: "down", cells, length, text: cells.map(([rr, cc]) => rows[rr][cc]).join("") });
        }
        start = -1;
      }
    }
  }
  return runs;
}

function connectedCells(rows) {
  const height = rows.length;
  const width = rows[0]?.length ?? 0;
  const seen = new Set();
  let start = null;
  let total = 0;
  for (let r = 0; r < height; r += 1) {
    for (let c = 0; c < width; c += 1) {
      if (rows[r][c] === "#") continue;
      total += 1;
      start ??= [r, c];
    }
  }
  if (!start) return false;
  const queue = [start];
  seen.add(`${start[0]},${start[1]}`);
  while (queue.length) {
    const [r, c] = queue.pop();
    for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nr >= height || nc < 0 || nc >= width) continue;
      if (rows[nr][nc] === "#") continue;
      const key = `${nr},${nc}`;
      if (seen.has(key)) continue;
      seen.add(key);
      queue.push([nr, nc]);
    }
  }
  return seen.size === total;
}

/* ------------------------------ validation ------------------------------- */

export function validateLevel(level, dictionary) {
  const problems = [];
  const letters = level.letters ?? "";
  if (!/^[a-z]{3,7}$/.test(letters)) {
    problems.push(`letters must be 3-7 lowercase a-z, got "${letters}"`);
  }

  const rows = level.grid ?? [];
  if (rows.length === 0) {
    problems.push("grid is empty");
    return problems;
  }
  const width = rows[0].length;
  if (width > MAX_GRID || rows.length > MAX_GRID) problems.push(`grid is larger than ${MAX_GRID}x${MAX_GRID}`);
  rows.forEach((row, index) => {
    if (row.length !== width) problems.push(`row ${index + 1} has width ${row.length}, expected ${width}`);
    if (!/^[A-Z#]+$/.test(row)) problems.push(`row ${index + 1} may only contain A-Z or #`);
  });
  if (rows.some((row) => row.length !== width)) return problems;

  const words = level.words ?? [];
  const wordSet = new Set(words);
  if (words.length < 2) problems.push("a level needs at least two target words");
  if (wordSet.size !== words.length) problems.push("target words must be unique");
  for (const word of words) {
    if (!/^[A-Z]{3,}$/.test(word)) problems.push(`invalid target "${word}"`);
    else if (!dictionary.has(word.toLowerCase())) problems.push(`target "${word}" is not in the dictionary`);
    if (!canBuild(word.toLowerCase(), letters)) problems.push(`target "${word}" is not buildable from "${letters}"`);
  }

  const runs = gridRuns(rows);
  for (const run of runs) {
    if (!wordSet.has(run.text)) problems.push(`grid run "${run.text}" is not a target word`);
  }
  for (const word of words) {
    const matches = runs.filter((run) => run.text === word);
    if (matches.length !== 1) problems.push(`target "${word}" appears ${matches.length} times in the grid`);
  }

  const covered = new Set();
  for (const run of runs) {
    for (const [r, c] of run.cells) covered.add(`${r},${c}`);
  }
  for (let r = 0; r < rows.length; r += 1) {
    for (let c = 0; c < width; c += 1) {
      if (rows[r][c] !== "#" && !covered.has(`${r},${c}`)) problems.push(`cell ${r},${c} belongs to no target`);
    }
  }
  if (!connectedCells(rows)) problems.push("grid is not connected");

  const borderEmpty =
    rows[0].split("").every((ch) => ch === "#") ||
    rows[rows.length - 1].split("").every((ch) => ch === "#") ||
    rows.every((row) => row[0] === "#") ||
    rows.every((row) => row[width - 1] === "#");
  if (borderEmpty) problems.push("grid is not tightly cropped");

  return problems;
}

/* -------------------------------- solver --------------------------------- */

/**
 * Counts distinct dictionary fillings of the grid shape, up to `limit`.
 * Returns -1 when the node budget runs out before the count is known.
 */
export function countSolutions(level, index, limit = 2) {
  const runs = gridRuns(level.grid);
  if (!runs.length) return 0;
  const wheelWords = index.subAnagrams(level.letters);
  const byLength = new Map();
  for (const word of wheelWords) {
    const list = byLength.get(word.length);
    if (list) list.push(word);
    else byLength.set(word.length, [word]);
  }
  const slots = runs.map((run, id) => ({
    id,
    cells: run.cells,
    candidates: (byLength.get(run.length) ?? []).slice(),
  }));
  if (slots.some((slot) => slot.candidates.length === 0)) return 0;

  const letters = level.grid.map((row) => new Array(row.length).fill(""));
  const used = new Set();
  let count = 0;
  let nodes = 0;
  let exhausted = false;

  const search = (remaining) => {
    if (count >= limit) return;
    if (nodes > SOLVER_NODE_BUDGET) {
      exhausted = true;
      return;
    }
    nodes += 1;
    if (!remaining.length) {
      count += 1;
      return;
    }

    let best = null;
    let bestOptions = null;
    for (const slot of remaining) {
      const options = slot.candidates.filter((word) => {
        if (used.has(word)) return false;
        for (let k = 0; k < slot.cells.length; k += 1) {
          const [r, c] = slot.cells[k];
          if (letters[r][c] && letters[r][c] !== word[k]) return false;
        }
        return true;
      });
      if (!bestOptions || options.length < bestOptions.length) {
        best = slot;
        bestOptions = options;
      }
      if (!options.length) break;
    }
    if (!best || !bestOptions || !bestOptions.length) return;

    const rest = remaining.filter((slot) => slot !== best);
    for (const word of bestOptions) {
      const previous = [];
      for (let k = 0; k < best.cells.length; k += 1) {
        const [r, c] = best.cells[k];
        previous.push(letters[r][c]);
        letters[r][c] = word[k];
      }
      used.add(word);
      search(rest);
      used.delete(word);
      for (let k = best.cells.length - 1; k >= 0; k -= 1) {
        const [r, c] = best.cells[k];
        letters[r][c] = previous[k];
      }
      if (count >= limit || exhausted) return;
    }
  };

  search(slots);
  return exhausted && count < limit ? -1 : count;
}

/* ------------------------------- generation ------------------------------- */

/**
 * Deterministic level for `index`: retries seeded attempts until a level
 * passes validation (and, when asked, has a unique solution).
 */
export function generateLevel(index, index299, baseSeed, options = {}) {
  const unique = options.unique ?? false;
  const { wheelSize, targetCount } = levelShape(index);
  const random = mulberry32((baseSeed ^ Math.imul(index, 0x9e3779b1)) >>> 0);
  const commonByLength = new Map();
  for (const word of index299.words) {
    if (word.length < MIN_WHEEL || word.length > MAX_WHEEL) continue;
    if (index299.rankOf(word) >= COMMON_RANK) continue;
    const list = commonByLength.get(word.length);
    if (list) list.push(word);
    else commonByLength.set(word.length, [word]);
  }

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    const seeds = commonByLength.get(wheelSize) ?? [];
    if (!seeds.length) return null;
    const distinctSeeds = seeds.filter((word) => new Set(word).size === word.length);
    const seedPool = distinctSeeds.length >= 20 ? distinctSeeds : seeds;
    const seedWord = seedPool[Math.floor(random() * seedPool.length)];
    const wheel = shuffle([...seedWord], random);
    const candidates = index299
      .subAnagrams(wheel)
      .filter((word) => word.length >= MIN_WORD && word.length <= wheelSize);
    if (candidates.length < 2) continue;

    const pool = candidates.filter(
      (word) =>
        index299.rankOf(word) >= MIN_TARGET_RANK &&
        index299.rankOf(word) < TARGET_RANK &&
        !WEAK_TARGETS.has(word),
    );
    if (pool.length < 2) continue;
    const layout = buildCrossword(pool, random, targetCount);
    if (!layout) continue;
    const level = {
      letters: wheel.join(""),
      grid: layout.grid,
      words: layout.words.map((word) => word.toUpperCase()),
    };
    const problems = validateLevel(level, new Set(index299.words));
    if (problems.length) continue;
    if (unique && countSolutions(level, index299, 2) !== 1) continue;
    return level;
  }
  return null;
}

/* --------------------------------- output --------------------------------- */

export function formatLevel(level) {
  return `{ "letters": ${JSON.stringify(level.letters)}, "grid": ${JSON.stringify(level.grid)}, "words": ${JSON.stringify(level.words)} }`;
}

export function formatLevelsBlock(levels) {
  return levels.map((level) => `  ${formatLevel(level)},`).join("\n");
}

export function readLevelsBlock(path = LEVELS_PATH) {
  if (!existsSync(path)) return null;
  const text = readFileSync(path, "utf8");
  const begin = text.indexOf(LEVELS_BEGIN);
  const end = text.indexOf(LEVELS_END);
  if (begin < 0 || end < 0 || end < begin) return null;
  const endLine = text.lastIndexOf("\n", end) + 1;
  const body = text.slice(text.indexOf("\n", begin) + 1, endLine).replace(/,\s*$/, "");
  try {
    return JSON.parse(`[${body}]`);
  } catch {
    return null;
  }
}

export function writeLevelsBlock(levels, path = LEVELS_PATH) {
  const text = readFileSync(path, "utf8");
  const begin = text.indexOf(LEVELS_BEGIN);
  const end = text.indexOf(LEVELS_END);
  if (begin < 0 || end < 0) throw new Error(`levels.ts is missing the ${LEVELS_BEGIN}/${LEVELS_END} markers`);
  const start = text.indexOf("\n", begin) + 1;
  const endLine = text.lastIndexOf("\n", end) + 1;
  const block = `${formatLevelsBlock(levels)}\n`;
  writeFileSync(path, text.slice(0, start) + block + text.slice(endLine), "utf8");
}

/* ---------------------------------- cli ---------------------------------- */

function parseArgs(argv) {
  const args = {
    action: "build",
    count: DEFAULT_COUNT,
    seed: DEFAULT_SEED,
    unique: false,
    verbose: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--check") args.action = "check";
    else if (arg === "--emit") args.action = "emit";
    else if (arg === "--write") args.action = "write";
    else if (arg === "--unique") args.unique = true;
    else if (arg === "--verbose") args.verbose = true;
    else if (arg === "--count") args.count = Number(argv[++i]);
    else if (arg === "--seed") args.seed = Number(argv[++i]);
    else throw new Error(`Unknown argument: ${arg}`);
  }
  if (!Number.isInteger(args.count) || args.count < 1) throw new Error("--count must be a positive integer");
  if (!Number.isFinite(args.seed)) throw new Error("--seed must be a number");
  return args;
}

function checkLevels(levels, index, dictionary, unique, verbose) {
  const failures = [];
  levels.forEach((level, position) => {
    const problems = validateLevel(level, dictionary);
    if (problems.length) failures.push({ position: position + 1, problems });
    if (verbose) {
      const solutions = countSolutions(level, index, 2);
      console.log(
        `  level ${String(position + 1).padStart(3)}: ${level.letters} ` +
          `${level.grid.length}x${level.grid[0].length} words=${level.words.length} solutions=${solutions}`,
      );
    }
    if (unique) {
      const solutions = countSolutions(level, index, 2);
      if (solutions !== 1) {
        failures.push({
          position: position + 1,
          problems: [solutions < 0 ? "solution count ran out of budget" : `expected 1 solution, got ${solutions}`],
        });
      }
    }
  });
  return failures;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const words = loadDictionary();
  const index = new WordIndex(words);
  const dictionary = new Set(words);
  console.log(`dictionary: ${words.length} words from ${DICTIONARY_PATH}`);

  if (args.action === "check") {
    const levels = readLevelsBlock();
    if (!levels) {
      console.error(`No LEVELS block found in ${LEVELS_PATH}`);
      process.exit(1);
    }
    const failures = checkLevels(levels, index, dictionary, args.unique, args.verbose);
    if (levels.length !== DEFAULT_COUNT) {
      failures.push({ position: 0, problems: [`expected ${DEFAULT_COUNT} levels, found ${levels.length}`] });
    }
    if (failures.length) {
      for (const failure of failures) console.error(`  level ${failure.position}: ${failure.problems.join("; ")}`);
      console.error(`\nFAILED: ${failures.length} level(s) invalid`);
      process.exit(1);
    }
    console.log(`OK: ${levels.length} static levels valid${args.unique ? " and uniquely solvable" : ""}`);
    return;
  }

  const levels = [];
  for (let level = 1; level <= args.count; level += 1) {
    const built = generateLevel(level, index, args.seed, { unique: args.unique });
    if (!built) {
      console.error(`\nFAILED at level ${level}: no valid layout found`);
      process.exit(1);
    }
    levels.push(built);
  }
  const failures = checkLevels(levels, index, dictionary, args.unique, args.verbose);
  if (failures.length) {
    for (const failure of failures) console.error(`  level ${failure.position}: ${failure.problems.join("; ")}`);
    console.error(`\nFAILED: ${failures.length} level(s) invalid`);
    process.exit(1);
  }
  console.log(`OK: built and validated ${levels.length} levels (seed ${args.seed}, unique=${args.unique})`);

  if (args.action === "emit") console.log(`\n${formatLevelsBlock(levels)}`);
  if (args.action === "write") {
    writeLevelsBlock(levels);
    console.log(`Wrote ${levels.length} levels into ${LEVELS_PATH}`);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main();
}

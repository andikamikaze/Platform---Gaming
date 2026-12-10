import { defineCampaign, staticLevels } from "../../engine/levels";
import type {
  LevelCampaign,
  LevelEnvelope,
  LevelProblem,
  LevelValidator,
} from "../../engine/levels";
import {
  SIZES,
  TRIBE_IDS,
  generateMap,
  isPassable,
  newState,
  endTurnFor,
  runBot,
} from "./logic";
import type { AiProfile, Objective, ObjectiveType, PolyLevelData, SizeKey, Slot, TribeId } from "./logic";

export const GAME_ID = "poly-tribes";
export const LEGACY_LEVEL_COUNT = 100;

/* The legacy campaign is already exactly 100 handcrafted levels, so all of
 * them are kept first, in their original order (level 1 "Pantai Pertama" ...
 * level 100 "Penakluk Polytopia"). Nothing had to be extended. */
type LevelRow = readonly [
  name: string,
  size: SizeKey,
  playerTribe: TribeId,
  aiTribe: TribeId,
  first: number,
  objType: ObjectiveType,
  objN: number,
  turnLimit: number,
  bonusStars: number,
  aiAggr: number,
  aiTrain: number,
  aiTechRush: number,
];

/**
 * Verbatim copy of the legacy `D` campaign table from `Gaming/poly-tribes.js`.
 * Each row: [name, size, playerTribe, aiTribe, first, objType, objN, turnLimit,
 * bonusStars, aiAggr, aiTrain, aiTechRush].
 */
export const LEVEL_ROWS: readonly LevelRow[] = [
  ["Pantai Pertama", "s", "imperius", "bardur", 0, "capture_capital", 0, 0, 3, 0, 0, 0],
  ["Hutan Pagi", "s", "imperius", "xinxi", 0, "capture_capital", 0, 0, 2, 0, 0, 0],
  ["Bukit Tenang", "s", "xinxi", "bardur", 0, "capture_capital", 0, 0, 2, 0, 0, 0],
  ["Danau Cermin", "s", "bardur", "imperius", 0, "capture_capital", 0, 0, 2, 0, 0, 0],
  ["Lembah Awal", "s", "imperius", "bardur", 0, "capture_cities", 2, 0, 2, 0, 0, 0],
  ["Jalur Kabut", "s", "xinxi", "imperius", 0, "capture_capital", 0, 0, 1, 0, 1, 0],
  ["Reruntuhan Kecil", "s", "bardur", "xinxi", 0, "capture_capital", 0, 30, 2, 0, 0, 0],
  ["Padang Buah", "s", "imperius", "xinxi", 0, "capture_cities", 2, 0, 1, 0, 1, 0],
  ["Tebing Merah", "s", "xinxi", "bardur", 1, "capture_capital", 0, 0, 2, 0, 0, 0],
  ["Gerbang Desa", "s", "bardur", "imperius", 0, "capture_capital", 0, 25, 2, 1, 0, 0],
  ["Dua Sungai", "s", "imperius", "xinxi", 0, "capture_capital", 0, 0, 1, 1, 1, 0],
  ["Hutan Pinus", "m", "xinxi", "bardur", 0, "capture_capital", 0, 0, 2, 0, 1, 0],
  ["Pesisir Kabut", "s", "bardur", "imperius", 1, "capture_cities", 2, 0, 1, 1, 0, 0],
  ["Jembatan Batu", "m", "imperius", "bardur", 0, "capture_capital", 0, 0, 1, 1, 1, 0],
  ["Ladang Terbuka", "m", "xinxi", "imperius", 0, "capture_cities", 3, 0, 2, 1, 0, 0],
  ["Rawa Kelabu", "s", "bardur", "xinxi", 0, "survive_turns", 18, 0, 2, 1, 1, 0],
  ["Benteng Kayu", "m", "imperius", "xinxi", 0, "capture_capital", 0, 28, 1, 1, 1, 0],
  ["Teluk Bintang", "s", "xinxi", "bardur", 0, "capture_cities", 3, 0, 1, 1, 1, 0],
  ["Gunung Pecah", "m", "bardur", "imperius", 1, "capture_capital", 0, 0, 1, 1, 1, 0],
  ["Jejak Rusa", "s", "imperius", "bardur", 0, "eliminate_units", 0, 30, 1, 1, 1, 0],
  ["Perbukitan Angin", "m", "xinxi", "xinxi", 0, "capture_capital", 0, 0, 1, 1, 1, 0],
  ["Hutan Tua", "m", "bardur", "bardur", 0, "capture_capital", 0, 0, 1, 1, 1, 0],
  ["Delta Tiga", "m", "imperius", "imperius", 0, "capture_cities", 3, 0, 1, 1, 1, 0],
  ["Padang Rumput", "m", "xinxi", "bardur", 1, "capture_capital", 0, 0, 1, 1, 1, 0],
  ["Karang Laut", "m", "bardur", "xinxi", 0, "survive_turns", 20, 0, 1, 1, 2, 0],
  ["Lembah Emas", "m", "imperius", "xinxi", 0, "capture_cities", 4, 0, 1, 1, 1, 0],
  ["Celah Gunung", "m", "xinxi", "imperius", 0, "capture_capital", 0, 26, 1, 1, 1, 1],
  ["Hutan Kabut", "m", "bardur", "bardur", 0, "capture_capital", 0, 0, 1, 1, 2, 0],
  ["Danau Besar", "m", "imperius", "bardur", 1, "capture_cities", 3, 0, 1, 1, 1, 0],
  ["Jalur Perdagangan", "m", "xinxi", "xinxi", 0, "capture_capital", 0, 24, 0, 1, 2, 0],
  ["Benteng Pasir", "m", "bardur", "imperius", 0, "eliminate_units", 0, 28, 1, 1, 1, 0],
  ["Puncak Berkabut", "m", "imperius", "xinxi", 0, "capture_capital", 0, 0, 0, 1, 2, 1],
  ["Rimba Buah", "m", "xinxi", "bardur", 0, "capture_cities", 4, 0, 1, 1, 1, 0],
  ["Muara Sungai", "m", "bardur", "xinxi", 1, "capture_capital", 0, 0, 1, 2, 1, 0],
  ["Dataran Tinggi", "m", "imperius", "imperius", 0, "survive_turns", 22, 0, 1, 1, 1, 0],
  ["Badai Gurun", "m", "xinxi", "bardur", 0, "capture_capital", 0, 0, 0, 2, 1, 0],
  ["Hutan Berduri", "m", "bardur", "imperius", 0, "capture_capital", 0, 22, 0, 2, 1, 1],
  ["Tebing Serigala", "m", "imperius", "xinxi", 1, "capture_cities", 4, 0, 0, 2, 1, 0],
  ["Lembah Petir", "m", "xinxi", "xinxi", 0, "capture_capital", 0, 0, 0, 2, 2, 0],
  ["Rawa Gelap", "m", "bardur", "bardur", 0, "eliminate_units", 0, 26, 0, 2, 1, 0],
  ["Garis Depan", "m", "imperius", "bardur", 0, "capture_capital", 0, 20, 0, 2, 2, 1],
  ["Bukit Bara", "m", "xinxi", "imperius", 0, "capture_cities", 4, 0, 0, 2, 1, 0],
  ["Kota Tua", "m", "bardur", "xinxi", 1, "capture_capital", 0, 0, 0, 2, 2, 0],
  ["Padang Es", "m", "imperius", "imperius", 0, "survive_turns", 24, 0, 0, 2, 1, 0],
  ["Lereng Merah", "m", "xinxi", "bardur", 0, "capture_capital", 0, 22, 0, 2, 2, 1],
  ["Sungai Darah", "m", "bardur", "imperius", 0, "capture_cities", 5, 0, 0, 2, 1, 0],
  ["Benteng Batu", "m", "imperius", "xinxi", 0, "capture_capital", 0, 0, 0, 2, 2, 0],
  ["Hutan Malam", "m", "xinxi", "bardur", 1, "eliminate_units", 0, 24, 0, 2, 2, 0],
  ["Punggung Naga", "m", "bardur", "xinxi", 0, "capture_capital", 0, 20, 0, 2, 2, 1],
  ["Gerbang Besi", "m", "imperius", "bardur", 0, "capture_cities", 5, 0, 0, 2, 2, 0],
  ["Kerajaan Utara", "l", "xinxi", "imperius", 0, "capture_capital", 0, 0, 1, 1, 2, 0],
  ["Samudra Kabut", "l", "bardur", "xinxi", 0, "capture_cities", 4, 0, 1, 1, 1, 0],
  ["Dataran Luas", "l", "imperius", "bardur", 0, "capture_capital", 0, 0, 1, 1, 2, 1],
  ["Pulau Tiga", "l", "xinxi", "bardur", 1, "capture_cities", 5, 0, 1, 2, 1, 0],
  ["Hutan Raksasa", "l", "bardur", "imperius", 0, "survive_turns", 26, 0, 1, 1, 2, 0],
  ["Lembah Raja", "l", "imperius", "xinxi", 0, "capture_capital", 0, 28, 0, 2, 2, 0],
  ["Peta Perang", "l", "xinxi", "xinxi", 0, "capture_cities", 5, 0, 0, 2, 2, 1],
  ["Gurun Batu", "l", "bardur", "bardur", 0, "capture_capital", 0, 0, 0, 2, 2, 0],
  ["Teluk Naga", "l", "imperius", "imperius", 1, "eliminate_units", 0, 30, 0, 2, 2, 0],
  ["Perbatasan", "l", "xinxi", "bardur", 0, "capture_capital", 0, 24, 0, 2, 2, 1],
  ["Kepulauan", "l", "bardur", "xinxi", 0, "capture_cities", 5, 0, 0, 2, 2, 0],
  ["Hutan Petir", "l", "imperius", "bardur", 0, "capture_capital", 0, 0, 0, 2, 2, 1],
  ["Dunia Lama", "l", "xinxi", "imperius", 0, "survive_turns", 28, 0, 0, 2, 2, 0],
  ["Benteng Agung", "l", "bardur", "xinxi", 1, "capture_capital", 0, 22, 0, 2, 2, 1],
  ["Lautan Rumput", "l", "imperius", "xinxi", 0, "capture_cities", 6, 0, 0, 2, 2, 0],
  ["Pegunungan Es", "l", "xinxi", "bardur", 0, "capture_capital", 0, 0, 0, 2, 2, 1],
  ["Rawa Raksasa", "l", "bardur", "imperius", 0, "eliminate_units", 0, 28, 0, 2, 2, 0],
  ["Sabuk Hijau", "l", "imperius", "bardur", 0, "capture_cities", 6, 0, 0, 2, 2, 0],
  ["Tanduk Naga", "l", "xinxi", "xinxi", 1, "capture_capital", 0, 22, 0, 2, 2, 1],
  ["Kota Tujuh", "l", "bardur", "bardur", 0, "capture_cities", 6, 0, 0, 2, 2, 0],
  ["Medan Baja", "l", "imperius", "xinxi", 0, "capture_capital", 0, 0, 0, 2, 2, 1],
  ["Badai Utara", "l", "xinxi", "imperius", 1, "capture_capital", 0, 22, 0, 2, 2, 1],
  ["Rimba Gelap", "l", "bardur", "bardur", 0, "capture_cities", 6, 0, 0, 2, 2, 1],
  ["Puncak Dunia", "l", "imperius", "bardur", 0, "survive_turns", 30, 0, 0, 2, 2, 0],
  ["Lembah Tulang", "l", "xinxi", "xinxi", 0, "capture_capital", 0, 20, 0, 2, 2, 1],
  ["Jurang Api", "l", "bardur", "imperius", 0, "eliminate_units", 0, 26, 0, 2, 2, 1],
  ["Benteng Terakhir", "l", "imperius", "xinxi", 1, "capture_capital", 0, 0, 0, 2, 2, 1],
  ["Laut Badai", "l", "xinxi", "bardur", 0, "capture_cities", 6, 0, 0, 2, 2, 1],
  ["Kerajaan Kabut", "l", "bardur", "xinxi", 0, "capture_capital", 0, 20, 0, 2, 2, 1],
  ["Padang Perang", "l", "imperius", "imperius", 0, "capture_cities", 7, 0, 0, 2, 2, 1],
  ["Gunung Api", "l", "xinxi", "bardur", 0, "capture_capital", 0, 0, 0, 2, 2, 1],
  ["Hutan Abadi", "l", "bardur", "imperius", 1, "survive_turns", 30, 0, 0, 2, 2, 0],
  ["Kota Besi", "l", "imperius", "xinxi", 0, "capture_capital", 0, 20, 0, 2, 2, 1],
  ["Sungai Beku", "l", "xinxi", "xinxi", 0, "capture_cities", 7, 0, 0, 2, 2, 1],
  ["Gerbang Akhir", "l", "bardur", "bardur", 0, "capture_capital", 0, 18, 0, 2, 2, 1],
  ["Murka Bardur", "l", "imperius", "bardur", 1, "capture_capital", 0, 0, 0, 2, 2, 1],
  ["Badai Xin-Xi", "l", "bardur", "xinxi", 0, "capture_capital", 0, 18, 0, 2, 2, 1],
  ["Imperium Bangkit", "l", "xinxi", "imperius", 0, "capture_cities", 7, 0, 0, 2, 2, 1],
  ["Dunia Pecah", "l", "imperius", "bardur", 0, "eliminate_units", 0, 24, 0, 2, 2, 1],
  ["Tanah Asing", "l", "bardur", "xinxi", 1, "capture_capital", 0, 18, 0, 2, 2, 1],
  ["Pusaran Perang", "l", "xinxi", "imperius", 0, "survive_turns", 32, 0, 0, 2, 2, 1],
  ["Mahkota Terakhir", "l", "imperius", "xinxi", 0, "capture_cities", 7, 0, 0, 2, 2, 1],
  ["Api Abadi", "l", "bardur", "bardur", 0, "capture_capital", 0, 16, 0, 2, 2, 1],
  ["Kabut Penutup", "l", "xinxi", "xinxi", 1, "capture_capital", 0, 18, 0, 2, 2, 1],
  ["Tujuh Benteng", "l", "imperius", "imperius", 0, "capture_cities", 7, 0, 0, 2, 2, 1],
  ["Malam Panjang", "l", "bardur", "xinxi", 0, "eliminate_units", 0, 24, 0, 2, 2, 1],
  ["Raja Gunung", "l", "xinxi", "bardur", 0, "capture_capital", 0, 16, 0, 2, 2, 1],
  ["Pertempuran Agung", "l", "imperius", "bardur", 1, "capture_cities", 7, 0, 0, 2, 2, 1],
  ["Akhir Musim", "l", "bardur", "imperius", 0, "capture_capital", 0, 16, 0, 2, 2, 1],
  ["Penakluk Polytopia", "l", "imperius", "xinxi", 0, "capture_capital", 0, 15, 0, 2, 2, 1],
];

/** Stable legacy seed: `PT<id>-<first 10 alphanumerics of the name>`. */
export function levelSeed(id: number, name: string): string {
  return `PT${String(id).padStart(3, "0")}-${name.replace(/[^A-Za-z0-9]/g, "").slice(0, 10).toUpperCase()}`;
}

function levelFromRow(row: LevelRow, id: number): PolyLevelData {
  const objType = row[5];
  const objN = row[6];
  const objective: Objective =
    objType === "survive_turns"
      ? { type: objType, turns: objN }
      : objType === "capture_cities"
        ? { type: objType, count: objN }
        : { type: objType };
  const ai: AiProfile = { aggr: row[9], train: row[10], techRush: row[11] === 1 };
  return {
    id,
    name: row[0],
    size: row[1],
    seed: levelSeed(id, row[0]),
    playerTribe: row[2],
    aiTribe: row[3],
    first: (row[4] === 1 ? 1 : 0) as Slot,
    objective,
    turnLimit: row[7],
    bonusStars: row[8],
    ai,
  };
}

/** The 100 handcrafted campaign levels as plain level payloads. */
export const POLY_LEVELS: readonly PolyLevelData[] = LEVEL_ROWS.map((row, i) => levelFromRow(row, i + 1));

/** Deterministic endless generator for 101+, ported from the legacy generator. */
export function generateEndlessLevel(n: number): PolyLevelData {
  const k = n - 100;
  const tribes: readonly TribeId[] = ["imperius", "xinxi", "bardur"];
  const sizes: readonly SizeKey[] = ["m", "l", "l"];
  const size = sizes[k % sizes.length] ?? "m";
  const playerTribe = tribes[(k + Math.floor(k / 3)) % tribes.length] ?? "imperius";
  const aiTribe = tribes[(k + 1 + Math.floor(k / 2)) % tribes.length] ?? "bardur";
  const first = k % 3 === 0 ? 1 : 0;
  const pool: readonly ObjectiveType[] = [
    "capture_capital",
    "capture_cities",
    "capture_capital",
    "eliminate_units",
    "survive_turns",
  ];
  const objType = pool[k % pool.length] ?? "capture_capital";
  const objective: Objective =
    objType === "capture_cities"
      ? { type: objType, count: Math.min(8, 4 + Math.floor(k / 6)) }
      : objType === "survive_turns"
        ? { type: objType, turns: Math.min(40, 24 + Math.floor(k / 5)) }
        : { type: objType };
  const turnLimit =
    objType === "capture_capital"
      ? Math.max(14, 26 - Math.floor(k / 8))
      : objType === "eliminate_units"
        ? Math.max(18, 30 - Math.floor(k / 10))
        : 0;
  const bonusStars = Math.max(0, 2 - Math.floor(k / 10));
  const seed = `PTEND-${n}-${((n * 2654435761) >>> 0).toString(36).toUpperCase()}`;
  return {
    id: n,
    name: `Endless #${k}`,
    size,
    seed,
    playerTribe,
    aiTribe,
    first: (first === 1 ? 1 : 0) as Slot,
    objective,
    turnLimit,
    bonusStars,
    ai: { aggr: 2, train: 2, techRush: k % 2 === 0 },
    endless: true,
  };
}

/** Level payload for a 1-based campaign index (static 1-100, generated 101+). */
export function levelFor(index: number): PolyLevelData {
  const level = Math.max(1, Math.floor(index) || 1);
  if (level <= POLY_LEVELS.length) {
    const data = POLY_LEVELS[level - 1];
    if (!data) throw new Error(`Missing static level ${level}`);
    return data;
  }
  return generateEndlessLevel(level);
}

export function levelLabel(index: number): string {
  const data = levelFor(index);
  return `Level ${data.id} - ${data.name}${data.endless ? " (endless)" : ""}`;
}

function difficultyFor(index: number): number {
  return Math.min(10, 1 + Math.floor((index - 1) / 10));
}

export const polyTribesCampaign: LevelCampaign<PolyLevelData> = defineCampaign({
  gameId: GAME_ID,
  levels: staticLevels(GAME_ID, POLY_LEVELS, { difficulty: difficultyFor }),
  generate(index: number): LevelEnvelope<PolyLevelData> {
    return {
      id: `${GAME_ID}-endless-${index}`,
      index,
      difficulty: 10,
      data: generateEndlessLevel(index),
    };
  },
});

/* ------------------------------ validation ------------------------------ */

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function inRange(value: unknown, min: number, max: number): boolean {
  return isFiniteNumber(value) && value >= min && value <= max;
}

const OBJECTIVE_TYPES: readonly ObjectiveType[] = [
  "capture_capital",
  "capture_cities",
  "survive_turns",
  "eliminate_units",
];

/** Structural checks shared by static and generated levels. */
export function validatePolyLevel(data: PolyLevelData, index: number): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const push = (
    code: string,
    message: string,
    severity: LevelProblem["severity"] = "error",
  ): void => {
    problems.push({ severity, code, message });
  };

  if (!Number.isInteger(data.id) || data.id !== index) {
    push("poly/id", `Level id ${data.id} does not match index ${index}.`);
  }
  if (typeof data.name !== "string" || data.name.trim() === "") {
    push("poly/name", "Level name is empty.");
  }
  if (!(data.size in SIZES)) {
    push("poly/size", `Unknown map size ${String(data.size)}.`);
  }
  if (typeof data.seed !== "string" || data.seed.trim() === "") {
    push("poly/seed", "Seed is empty.");
  }
  if (!TRIBE_IDS.includes(data.playerTribe)) {
    push("poly/player-tribe", `Unknown player tribe ${String(data.playerTribe)}.`);
  }
  if (!TRIBE_IDS.includes(data.aiTribe)) {
    push("poly/ai-tribe", `Unknown AI tribe ${String(data.aiTribe)}.`);
  }
  if (data.first !== 0 && data.first !== 1) {
    push("poly/first", `first must be 0 or 1, got ${String(data.first)}.`);
  }
  if (!OBJECTIVE_TYPES.includes(data.objective.type)) {
    push("poly/objective", `Unknown objective ${String(data.objective.type)}.`);
  } else if (data.objective.type === "capture_cities") {
    if (!inRange(data.objective.count, 1, 10)) {
      push("poly/objective-count", `capture_cities count ${String(data.objective.count)} outside 1..10.`);
    }
  } else if (data.objective.type === "survive_turns") {
    if (!inRange(data.objective.turns, 1, 200)) {
      push("poly/objective-turns", `survive_turns turns ${String(data.objective.turns)} outside 1..200.`);
    }
  }
  if (!inRange(data.turnLimit, 0, 500)) {
    push("poly/turn-limit", `turnLimit ${data.turnLimit} outside 0..500.`);
  }
  if (!inRange(data.bonusStars, 0, 50)) {
    push("poly/bonus-stars", `bonusStars ${data.bonusStars} outside 0..50.`);
  }
  if (!inRange(data.ai.aggr, 0, 2)) {
    push("poly/ai-aggr", `ai.aggr ${data.ai.aggr} outside 0..2.`);
  }
  if (!inRange(data.ai.train, 0, 2)) {
    push("poly/ai-train", `ai.train ${data.ai.train} outside 0..2.`);
  }
  if (typeof data.ai.techRush !== "boolean") {
    push("poly/ai-tech-rush", "ai.techRush must be a boolean.");
  }
  return problems;
}

/**
 * A level is solvable when its seeded map connects every city to the player
 * capital, both capitals are owned by their tribe, both sides start with a
 * unit, and a short deterministic bot simulation leaves the state healthy.
 * The map generator already carves connectivity; this re-checks the real board.
 */
export function isPolyLevelSolvable(data: PolyLevelData): boolean {
  try {
    const map = generateMap(data.seed, data.size);
    const caps = map.cities.filter((c) => c.cap);
    if (caps.length !== 2) return false;
    const [a, b] = caps;
    if (!a || !b || (a.x === b.x && a.y === b.y)) return false;

    const seen: boolean[][] = Array.from({ length: map.h }, () =>
      Array.from({ length: map.w }, () => false),
    );
    const startRow = seen[a.y];
    if (!startRow) return false;
    startRow[a.x] = true;
    const stack: { x: number; y: number }[] = [{ x: a.x, y: a.y }];
    while (stack.length > 0) {
      const cur = stack.pop();
      if (!cur) continue;
      for (const d of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const nx = cur.x + d[0];
        const ny = cur.y + d[1];
        if (nx < 0 || ny < 0 || nx >= map.w || ny >= map.h) continue;
        const row = seen[ny];
        if (!row || row[nx]) continue;
        if (!isPassable(map.rows[ny]?.[nx] ?? "m")) continue;
        row[nx] = true;
        stack.push({ x: nx, y: ny });
      }
    }
    for (const city of map.cities) {
      if (!seen[city.y]?.[city.x]) return false;
    }

    const st = newState(data);
    const myCap = st.cities.find((c) => c.cap && c.owner === 0);
    const foeCap = st.cities.find((c) => c.cap && c.owner === 1);
    if (!myCap || !foeCap) return false;
    if (!st.units.some((u) => u.owner === 0) || !st.units.some((u) => u.owner === 1)) return false;
    if (data.objective.type === "capture_cities" && (data.objective.count ?? 2) > st.cities.length) {
      return false;
    }

    for (let step = 0; step < 8 && st.phase === "playing"; step += 1) {
      if (st.active === 1) {
        runBot(st);
        if (st.phase === "playing") endTurnFor(st);
      } else {
        endTurnFor(st);
      }
    }
    return (
      st.units.every((u) => Number.isFinite(u.hp) && u.hp > 0) &&
      Number.isFinite(st.stars[0]) &&
      Number.isFinite(st.stars[1])
    );
  } catch {
    return false;
  }
}

export const polyLevelValidator: LevelValidator<PolyLevelData> = {
  validate(level) {
    return validatePolyLevel(level.data, level.index);
  },
  isSolvable(level) {
    return isPolyLevelSolvable(level.data);
  },
  // No countSolutions: a tribe conquest match has many valid ways to win.
};

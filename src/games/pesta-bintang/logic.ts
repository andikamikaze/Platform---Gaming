/*
 * Pure Party Superstar rules, board geometry, minigame engines and match
 * helpers, ported from Gaming/pesta-bintang.js. No Phaser, no DOM: shared by
 * the session, the Phaser scene, the campaign validator and unit tests.
 */

export type RandomFn = () => number;

/* ------------------------------- cast & kit ------------------------------- */

export interface PestaCharacter {
  name: string;
  emoji: string;
  color: string;
}

export const CHARACTERS: readonly PestaCharacter[] = [
  { name: "Pip", emoji: "\u{1F98A}", color: "#f97316" },
  { name: "Momo", emoji: "\u{1F430}", color: "#14b8a6" },
  { name: "Bubu", emoji: "\u{1F43B}", color: "#8b5cf6" },
  { name: "Kiki", emoji: "\u{1F438}", color: "#ec4899" },
];

export type ItemId = "double" | "magnet" | "swap";

export interface PestaItem {
  id: ItemId;
  name: string;
  emoji: string;
  desc: string;
}

export const ITEMS: readonly PestaItem[] = [
  { id: "double", name: "Double Dice", emoji: "\u{1F3B2}", desc: "Roll two dice this turn" },
  { id: "magnet", name: "Coin Magnet", emoji: "\u{1F9F2}", desc: "Steal 5 coins from the player ahead of you" },
  { id: "swap", name: "Swap Places", emoji: "\u{1F500}", desc: "Swap board position with a chosen player" },
];

export function itemDef(id: ItemId): PestaItem | undefined {
  return ITEMS.find((item) => item.id === id);
}

export const MEMO = ["\u{1F34E}", "\u{1F34B}", "\u{1F347}", "\u{1F340}"] as const;
export const KEY_LABELS = ["A", "L", "\u25C0", "\u25B6"] as const;
export const MAX_SEATS = 4;
export const MAX_ITEMS = 3;

/* --------------------------------- minigames ------------------------------- */

export type MiniGameId =
  | "coin-catch"
  | "button-dash"
  | "dodge-spikes"
  | "memory-match"
  | "tug-rope"
  | "paint-zone"
  | "relay-run"
  | "boss-chase"
  | "fortress"
  | "bomb-pass";

export type MiniGameType = "ffa" | "2v2" | "1v3";
export type MiniGameEngine = "coin" | "mash" | "spike" | "memory" | "paint" | "lane" | "bomb";
export type MiniGamePhase = "intro" | "play" | "done";

export interface MiniGameDef {
  id: MiniGameId;
  name: string;
  type: MiniGameType;
  engine: MiniGameEngine;
  /** Duration in engine ticks (1 tick = 100 ms). */
  dur: number;
  icon: string;
  how: string;
}

export const MINIGAMES: readonly MiniGameDef[] = [
  {
    id: "coin-catch",
    name: "Coin Catch",
    type: "ffa",
    engine: "coin",
    dur: 200,
    icon: "\u{1FA99}",
    how: "Press while the marker is inside the green zone to catch a coin. Most catches win!",
  },
  {
    id: "button-dash",
    name: "Button Dash",
    type: "ffa",
    engine: "mash",
    dur: 150,
    icon: "\u{1F3C3}",
    how: "Mash your button as fast as you can! The runner furthest ahead when time runs out wins.",
  },
  {
    id: "dodge-spikes",
    name: "Dodge the Spikes",
    type: "ffa",
    engine: "spike",
    dur: 200,
    icon: "\u{1F335}",
    how: "Jump just before a red spike arrives (green window). You have 3 lives. Most dodges win!",
  },
  {
    id: "memory-match",
    name: "Memory Match",
    type: "ffa",
    engine: "memory",
    dur: 200,
    icon: "\u{1F9E0}",
    how: "Memorise the 4-fruit order, then repeat it with your buttons. 2 rounds. Most correct, fewest misses wins!",
  },
  {
    id: "tug-rope",
    name: "Tug of Rope",
    type: "2v2",
    engine: "mash",
    dur: 150,
    icon: "\u{1FAA2}",
    how: "Teams mash to pull the rope 15 steps to their side, or lead when time runs out.",
  },
  {
    id: "paint-zone",
    name: "Paint Zone",
    type: "2v2",
    engine: "paint",
    dur: 180,
    icon: "\u{1F3A8}",
    how: "Press to paint neutral tiles for your team (enemy tiles can be stolen). Largest area wins!",
  },
  {
    id: "relay-run",
    name: "Relay Run",
    type: "2v2",
    engine: "mash",
    dur: 160,
    icon: "\u{1F3C1}",
    how: "Relay! First half: runner 1 of each team presses. Second half: runner 2. Team total wins.",
  },
  {
    id: "boss-chase",
    name: "Boss Chase",
    type: "1v3",
    engine: "lane",
    dur: 180,
    icon: "\u{1F479}",
    how: "6 waves. Solo (boss) picks a lane to catch runners. Trio switches lanes to dodge. Solo wins by catching everyone!",
  },
  {
    id: "fortress",
    name: "Fortress Defense",
    type: "1v3",
    engine: "lane",
    dur: 180,
    icon: "\u{1F3F0}",
    how: "6 waves. Solo attacks a gate (goal if unguarded). Trio guards gates. Solo needs 4 goals; 3 goals is a draw.",
  },
  {
    id: "bomb-pass",
    name: "Bomb Pass",
    type: "1v3",
    engine: "bomb",
    dur: 150,
    icon: "\u{1F4A3}",
    how: "Trio: keep passing the bomb to stay unpredictable! Solo: guess who holds it when time runs out. Correct guess wins.",
  },
];

export function miniGameDef(id: string): MiniGameDef | undefined {
  return MINIGAMES.find((game) => game.id === id);
}

export function miniGameTypeLabel(def: MiniGameDef, mg: MiniGameState): string {
  if (def.type === "ffa") return "Free for all";
  if (def.type === "2v2") return `Team ${mg.teams?.[0].length ?? 0}v${mg.teams?.[1].length ?? 0}`;
  return `1 vs ${mg.group.length}`;
}

export function miniGameRewardHint(def: MiniGameDef): string {
  if (def.type === "ffa") return "Winner +10 coins \u00b7 Runner-up +5 (ties split)";
  if (def.type === "2v2") return "Winning team: +10 coins each \u00b7 draw: +5";
  return "Solo win +10 \u00b7 Trio win +10 each";
}

/* ---------------------------------- board ---------------------------------- */

export const N_OUT = 44;
export const FORK = 10;
export const JOIN = 18;
export const N_BRANCH = 6;
export const BOARD_LENGTH = N_OUT + N_BRANCH;

export const BOARD_DESIGN = { width: 960, height: 620, cx: 480, cy: 310, rx: 408, ry: 242 } as const;

export type SpaceType = "start" | "blue" | "red" | "event" | "item";

export interface BoardSpace {
  x: number;
  y: number;
  type: SpaceType;
  next: readonly number[];
}

export function buildBoardSpaces(): BoardSpace[] {
  const { cx, cy, rx, ry } = BOARD_DESIGN;
  const points: { x: number; y: number }[] = [];
  for (let index = 0; index < N_OUT; index += 1) {
    const angle = ((-90 + (index * 360) / N_OUT) * Math.PI) / 180;
    points.push({
      x: Math.round(cx + rx * Math.cos(angle)),
      y: Math.round(cy + ry * Math.sin(angle)),
    });
  }
  const forkPoint = points[FORK] ?? { x: cx, y: cy };
  const joinPoint = points[JOIN] ?? { x: cx, y: cy };
  const branch: { x: number; y: number }[] = [];
  for (let step = 1; step <= N_BRANCH; step += 1) {
    const t = step / (N_BRANCH + 1);
    const bx = forkPoint.x + (joinPoint.x - forkPoint.x) * t;
    const by = forkPoint.y + (joinPoint.y - forkPoint.y) * t;
    branch.push({ x: Math.round(bx + (cx - bx) * 0.5), y: Math.round(by + (cy - by) * 0.5) });
  }

  const red = new Set([3, 7, 13, 17, 22, 27, 31, 36, 40, 45]);
  const event = new Set([5, 15, 24, 33, 38, 46]);
  const item = new Set([9, 20, 29, 41, 48]);

  const spaces: BoardSpace[] = [];
  for (let index = 0; index < BOARD_LENGTH; index += 1) {
    const point = index < N_OUT ? points[index] : branch[index - N_OUT];
    if (!point) continue;
    const type: SpaceType =
      index === 0 ? "start" : red.has(index) ? "red" : event.has(index) ? "event" : item.has(index) ? "item" : "blue";
    let next: number[];
    if (index === FORK) next = [FORK + 1, N_OUT];
    else if (index === N_OUT - 1) next = [0];
    else if (index === BOARD_LENGTH - 1) next = [JOIN];
    else next = [index + 1];
    spaces.push({ x: point.x, y: point.y, type, next });
  }
  return spaces;
}

export const BOARD: readonly BoardSpace[] = buildBoardSpaces();

export const SPACE_FILL: Readonly<Record<SpaceType, string>> = {
  blue: "#3b82f6",
  red: "#ef4444",
  event: "#22c55e",
  item: "#a855f7",
  start: "#f59e0b",
};

export const SPACE_ICON: Readonly<Record<SpaceType, string>> = {
  blue: "+",
  red: "\u2212",
  event: "!",
  item: "\u{1F381}",
  start: "\u{1F6A9}",
};

/* -------------------------------- randomness ------------------------------- */

/** Legacy seeded RNG (mulberry32). Never Math.random in level data. */
export function mulberry32(seed: number): RandomFn {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), 1 | value);
    value ^= value + Math.imul(value ^ (value >>> 7), 61 | value);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function randInt(random: RandomFn, maxExclusive: number): number {
  const bound = Math.max(1, Math.floor(maxExclusive));
  return Math.min(bound - 1, Math.floor(random() * bound));
}

export function shuffleWithRng<T>(items: readonly T[], random: RandomFn): T[] {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swap = randInt(random, index + 1);
    const a = result[index] as T;
    const b = result[swap] as T;
    result[index] = b;
    result[swap] = a;
  }
  return result;
}

/* --------------------------------- levels ---------------------------------- */

export interface PestaTarget {
  stars: number;
  coins: number;
  rank: number;
}

export interface PestaAiConfig {
  skill: number;
  handicapCoins: number;
}

export interface PestaLevelData {
  name: string;
  turns: number;
  players: number;
  startCoins: number;
  starPrice: number;
  target: PestaTarget;
  ai: PestaAiConfig;
  minigamePool: MiniGameId[];
  bonusCoins: { first: number; second: number };
  board: { startStar: number };
  note: string;
  endless?: boolean;
}

export function levelLabel(levelNum: number): string {
  return levelNum > 100 ? `Level ${levelNum} (Endless)` : `Level ${levelNum}/100`;
}

export function describeTarget(levelDef: PestaLevelData): string {
  const target = levelDef.target;
  const parts: string[] = [];
  if (target.stars) parts.push(`\u2B50${target.stars}+`);
  if (target.coins) parts.push(`\u{1FA99}${target.coins}+`);
  parts.push(`Rank #${Math.max(1, target.rank)}`);
  return parts.join(" \u00b7 ");
}

/* ------------------------------ match state -------------------------------- */

export interface PestaStats {
  mg: number;
  gained: number;
  events: number;
}

export interface PestaPlayer {
  name: string;
  char: number;
  human: boolean;
  cpu: boolean;
  coins: number;
  stars: number;
  pos: number;
  items: ItemId[];
  stats: PestaStats;
}

export type PestaPhase = "order" | "board" | "mg" | "bonus" | "results";
export type PestaSub = "pre" | "rolling" | "moving" | "shop" | "done";

export type PestaPrompt =
  | { kind: "fork"; opts: number[] }
  | { kind: "shop" }
  | { kind: "shopPass" }
  | { kind: "swap" };

export interface BonusRow {
  label: string;
  winners: number[];
  none?: boolean;
}

export interface CampaignResult {
  passed: boolean;
  myPlace: number;
  needStars: number;
  needCoins: number;
  needRank: number;
  reason: string;
}

export interface PestaMatchState {
  phase: PestaPhase;
  sub: PestaSub;
  levelNum: number;
  levelDef: PestaLevelData;
  count: number;
  turns: number;
  players: PestaPlayer[];
  order: number[];
  orderRolls: number[];
  round: number;
  turnIdx: number;
  current: number | null;
  dice: number[] | null;
  double: boolean;
  itemUsed: boolean;
  stepsLeft: number;
  prompt: PestaPrompt | null;
  star: number;
  banner: string | null;
  log: string[];
  mg: MiniGameState | null;
  lastMG: string | null;
  bonus: BonusRow[];
  ranking: number[];
  shared: boolean;
  campaignResult: CampaignResult | null;
  forceMG: boolean;
  skipTurn: boolean;
  skipTarget: number | null;
}

export function normalizeHumanSeats(raw?: readonly boolean[]): boolean[] {
  return [0, 1, 2, 3].map((seat) => Boolean(raw?.[seat]));
}

export function createPlayers(levelDef: PestaLevelData, humans: readonly boolean[]): PestaPlayer[] {
  return [0, 1, 2, 3].map((seat) => {
    const human = Boolean(humans[seat]);
    const char = seat % CHARACTERS.length;
    const character = CHARACTERS[char] ?? CHARACTERS[0];
    return {
      name: seat === 0 ? "You" : human ? `P${seat + 1}` : (character?.name ?? `P${seat + 1}`),
      char,
      human,
      cpu: !human,
      coins: Math.max(0, Math.floor(levelDef.startCoins)),
      stars: 0,
      pos: 0,
      items: [] as ItemId[],
      stats: { mg: 0, gained: 0, events: 0 },
    };
  });
}

export function createMatchState(
  levelNum: number,
  levelDef: PestaLevelData,
  humans: readonly boolean[],
): PestaMatchState {
  const count = Math.max(2, Math.min(MAX_SEATS, Math.floor(levelDef.players) || 2));
  return {
    phase: "order",
    sub: "pre",
    levelNum,
    levelDef,
    count,
    turns: Math.max(5, Math.floor(levelDef.turns) || 10),
    players: createPlayers(levelDef, humans),
    order: [],
    orderRolls: [],
    round: 0,
    turnIdx: 0,
    current: null,
    dice: null,
    double: false,
    itemUsed: false,
    stepsLeft: 0,
    prompt: null,
    star: 25,
    banner: null,
    log: [],
    mg: null,
    lastMG: null,
    bonus: [],
    ranking: [],
    shared: false,
    campaignResult: null,
    forceMG: false,
    skipTurn: false,
    skipTarget: null,
  };
}

/* -------------------------------- board rules ------------------------------ */

export function starPriceOf(state: PestaMatchState): number {
  return Math.max(1, Math.floor(state.levelDef.starPrice || 20));
}

export function aiSkillOf(state: PestaMatchState): number {
  return Math.max(0.05, Math.min(0.99, Number(state.levelDef.ai.skill) || 0.35));
}

/** Legacy standings: stars, coins, minigame wins, coins earned, then seat. */
export function standingCmp(a: number, b: number, players: readonly PestaPlayer[]): number {
  const A = players[a];
  const B = players[b];
  if (!A || !B) return a - b;
  return (
    B.stars - A.stars ||
    B.coins - A.coins ||
    B.stats.mg - A.stats.mg ||
    B.stats.gained - A.stats.gained ||
    a - b
  );
}

export function frontOf(player: number, players: readonly PestaPlayer[], count: number): number {
  const others = Array.from({ length: count }, (_, index) => index)
    .filter((index) => index !== player)
    .sort((a, b) => standingCmp(a, b, players));
  return others[0] ?? player;
}

export function relocateStar(exclude: number, random: RandomFn): number {
  const candidates = BOARD.map((space, index) => (space.type !== "start" ? index : -1)).filter(
    (index) => index >= 0 && index !== exclude,
  );
  if (!candidates.length) return 0;
  return candidates[randInt(random, candidates.length)] ?? 0;
}

/** Shortest number of steps from a space to the star, capped at `max`. */
export function distToStar(start: number, star: number, max = 12): number {
  let frontier = [start];
  for (let depth = 0; depth < max; depth += 1) {
    const next: number[] = [];
    for (const index of frontier) {
      if (index === star) return depth;
      const space = BOARD[index];
      if (space) next.push(...space.next);
    }
    frontier = next;
  }
  return 99;
}

export function cpuFork(opts: readonly number[], star: number, random: RandomFn): number {
  const distances = opts.map((option) => distToStar(option, star));
  const best = Math.min(...distances);
  if (best < 99) return opts[distances.indexOf(best)] ?? opts[0] ?? 0;
  return opts[randInt(random, opts.length)] ?? opts[0] ?? 0;
}

export function evaluateCampaign(state: PestaMatchState, playerIndex = 0): CampaignResult {
  const levelDef = state.levelDef;
  const me = state.players[playerIndex];
  const rank = state.ranking;
  const myPlace = Math.max(1, rank.indexOf(playerIndex) + 1);
  const target = levelDef.target;
  const needStars = Math.max(0, Math.floor(Number(target.stars) || 0));
  const needCoins = Math.max(0, Math.floor(Number(target.coins) || 0));
  const needRank = Math.max(1, Math.floor(Number(target.rank) || 1));
  if (!me) {
    return { passed: false, myPlace, needStars, needCoins, needRank, reason: "Level not found." };
  }
  const okStars = me.stars >= needStars;
  const okCoins = me.coins >= needCoins;
  const okRank = myPlace <= needRank;
  const passed = okStars && okCoins && okRank;
  const reasons: string[] = [];
  if (!okRank) reasons.push(`rank P1 #${myPlace} (need #${needRank})`);
  if (!okStars) reasons.push(`stars ${me.stars}/${needStars}`);
  if (!okCoins) reasons.push(`coins ${me.coins}/${needCoins}`);
  return {
    passed,
    myPlace,
    needStars,
    needCoins,
    needRank,
    reason: passed ? "Target reached!" : `Not yet: ${reasons.join(", ")}.`,
  };
}

/* ------------------------------- minigame state ---------------------------- */

export interface PestaResultRow {
  p: number;
  place: number;
  coins: number;
  win: boolean;
  score: number;
}

export interface MiniGameResult {
  rows: PestaResultRow[];
  headline: string;
}

export interface MiniGameState {
  id: MiniGameId;
  phase: MiniGamePhase;
  tick: number;
  dur: number;
  players: number[];
  scores: number[];
  count: number;
  sudden: boolean;
  early: boolean;
  flash: string;
  teams: [number[], number[]] | null;
  solo: number | null;
  group: number[];
  off: number[];
  lock: number[];
  arr: number[];
  lives: number[];
  dead: number[];
  dodge: number[];
  round: number;
  stage: "show" | "input";
  seq: number[];
  idx: number[];
  miss: number[];
  ok: number[];
  next: number[];
  grid: number[];
  mode: "chase" | "defend";
  lane: number[];
  out: boolean[];
  goals: number;
  pulse: number;
  holder: number;
  guess: number;
  passes: number;
  last: number[];
  results: PestaResultRow[] | null;
  headline: string;
  hintUntil: number;
}

export function buildMinigame(
  id: MiniGameId,
  parts: readonly number[],
  state: PestaMatchState,
  random: RandomFn,
  sudden = false,
): MiniGameState {
  const def = miniGameDef(id);
  if (!def) throw new Error(`Unknown minigame: ${id}`);
  const mg: MiniGameState = {
    id: def.id,
    phase: "intro",
    tick: 0,
    dur: def.dur,
    players: [...parts],
    scores: parts.map(() => 0),
    count: 5,
    sudden,
    early: false,
    flash: "",
    teams: null,
    solo: null,
    group: [],
    off: [],
    lock: [],
    arr: [],
    lives: [],
    dead: [],
    dodge: [],
    round: 0,
    stage: "show",
    seq: [],
    idx: [],
    miss: [],
    ok: [],
    next: [],
    grid: [],
    mode: "defend",
    lane: [],
    out: [],
    goals: 0,
    pulse: 0,
    holder: 0,
    guess: -1,
    passes: 0,
    last: parts.map(() => -9),
    results: null,
    headline: "",
    hintUntil: 0,
  };

  const shuffled = shuffleWithRng(parts, random);
  if (def.type === "2v2") {
    const half = Math.ceil(shuffled.length / 2);
    mg.teams = [shuffled.slice(0, half), shuffled.slice(half)];
  }
  if (def.type === "1v3") {
    const ranked = [...parts].sort((a, b) => standingCmp(a, b, state.players));
    mg.solo = ranked[ranked.length - 1] ?? null;
    mg.group = ranked.slice(0, -1);
  }
  if (def.engine === "coin") {
    mg.off = parts.map(() => randInt(random, 100));
    mg.lock = parts.map(() => 0);
  }
  if (def.engine === "spike") {
    mg.arr = parts.map(() => 30 + randInt(random, 25));
    mg.lives = parts.map(() => 3);
    mg.dead = parts.map(() => 0);
    mg.dodge = parts.map(() => 0);
  }
  if (def.engine === "memory") {
    mg.round = 0;
    mg.stage = "show";
    mg.seq = Array.from({ length: 4 }, () => randInt(random, 4));
    mg.idx = parts.map(() => 0);
    mg.miss = parts.map(() => 0);
    mg.ok = parts.map(() => 0);
    mg.next = parts.map(() => 0);
  }
  if (def.engine === "paint") mg.grid = Array.from({ length: 35 }, () => -1);
  if (def.engine === "lane") {
    mg.mode = id === "boss-chase" ? "chase" : "defend";
    mg.lane = parts.map(() => randInt(random, 3));
    mg.out = parts.map(() => false);
    mg.goals = 0;
    mg.pulse = 0;
  }
  if (def.engine === "bomb") {
    mg.holder = 0;
    mg.guess = -1;
    mg.passes = 0;
  }
  return mg;
}

export function markerPos(mg: MiniGameState, slot: number): number {
  return (mg.tick * 3 + (mg.off[slot] ?? 0)) % 100;
}

export function teamScores(mg: MiniGameState): number[] {
  if (!mg.teams) return [0, 0];
  return mg.teams.map((team) =>
    team.reduce((sum, player) => sum + (mg.scores[mg.players.indexOf(player)] ?? 0), 0),
  );
}

/** Applies one press of a player's action button. Mutates the minigame. */
export function doPress(mg: MiniGameState, slot: number, random: RandomFn): void {
  const def = miniGameDef(mg.id);
  if (!def) return;
  if (def.engine === "mash") {
    if (mg.id === "relay-run" && mg.teams) {
      const leg = mg.tick < mg.dur / 2 ? 0 : 1;
      const team = mg.teams.findIndex((members) => members.includes(mg.players[slot] ?? -1));
      const members = team >= 0 ? mg.teams[team] : undefined;
      if (members && members.indexOf(mg.players[slot] ?? -1) !== leg) return;
    }
    mg.scores[slot] = (mg.scores[slot] ?? 0) + 1;
    if (mg.id === "tug-rope") {
      const [a, b] = teamScores(mg);
      if (Math.abs((a ?? 0) - (b ?? 0)) >= 15) mg.early = true;
    }
  } else if (def.engine === "coin") {
    if (mg.tick < (mg.lock[slot] ?? 0)) return;
    const pos = markerPos(mg, slot);
    if (pos >= 42 && pos <= 58) {
      mg.scores[slot] = (mg.scores[slot] ?? 0) + 1;
      mg.off[slot] = randInt(random, 100);
    } else {
      mg.lock[slot] = mg.tick + 5;
    }
  } else if (def.engine === "spike") {
    if (mg.dead[slot]) return;
    const distance = (mg.arr[slot] ?? 0) - mg.tick;
    if (distance >= 0 && distance <= 4) {
      mg.dodge[slot] = (mg.dodge[slot] ?? 0) + 1;
      mg.scores[slot] = (mg.scores[slot] ?? 0) + 1;
      mg.arr[slot] = mg.tick + 22 + randInt(random, 26);
    }
  } else if (def.engine === "paint") {
    if (!mg.teams) return;
    const team = mg.teams.findIndex((members) => members.includes(mg.players[slot] ?? -1));
    if (team < 0) return;
    const neutral = mg.grid.map((value, index) => (value < 0 ? index : -1)).filter((index) => index >= 0);
    let cell: number;
    if (neutral.length) {
      cell = neutral[randInt(random, neutral.length)] ?? neutral[0] ?? 0;
    } else {
      const enemy = mg.grid
        .map((value, index) => (value >= 0 && value !== team ? index : -1))
        .filter((index) => index >= 0);
      if (!enemy.length) return;
      cell = enemy[randInt(random, enemy.length)] ?? enemy[0] ?? 0;
    }
    mg.grid[cell] = team;
    const count0 = mg.grid.filter((value) => value === 0).length;
    const count1 = mg.grid.filter((value) => value === 1).length;
    mg.teams[0].forEach((player) => {
      mg.scores[mg.players.indexOf(player)] = count0;
    });
    mg.teams[1].forEach((player) => {
      mg.scores[mg.players.indexOf(player)] = count1;
    });
  } else if (def.engine === "bomb") {
    if (mg.group[mg.holder] === mg.players[slot]) {
      mg.holder = (mg.holder + 1) % Math.max(1, mg.group.length);
      mg.passes += 1;
    }
  }
}

export function seqInput(mg: MiniGameState, slot: number, value: number): void {
  if ((mg.idx[slot] ?? 0) >= 4 || ![0, 1, 2, 3].includes(value)) return;
  const expected = mg.seq[mg.idx[slot] ?? 0];
  if (value === expected) mg.ok[slot] = (mg.ok[slot] ?? 0) + 1;
  else mg.miss[slot] = (mg.miss[slot] ?? 0) + 1;
  mg.idx[slot] = (mg.idx[slot] ?? 0) + 1;
}

export type MiniGameInput =
  | { k: "press"; p: number }
  | { k: "lane"; p: number; v: number }
  | { k: "seq"; p: number; v: number }
  | { k: "guess"; p: number; v: number };

/** Human minigame input with the legacy one-action-per-tick gate. */
export function miniGameInput(
  mg: MiniGameState,
  input: MiniGameInput,
  players: readonly PestaPlayer[],
  random: RandomFn,
): boolean {
  if (mg.phase !== "play") return false;
  const slot = mg.players.indexOf(input.p);
  if (slot < 0) return false;
  if (players[input.p]?.cpu) return false;
  if (mg.tick - (mg.last[slot] ?? 0) < 1) return false;
  mg.last[slot] = mg.tick;
  const def = miniGameDef(mg.id);
  if (!def) return false;
  if (input.k === "press") {
    doPress(mg, slot, random);
    return true;
  }
  if (input.k === "lane" && def.engine === "lane" && input.v >= 0 && input.v <= 2 && !mg.out[slot]) {
    mg.lane[slot] = input.v;
    return true;
  }
  if (input.k === "seq" && def.engine === "memory" && mg.stage === "input") {
    seqInput(mg, slot, input.v);
    return true;
  }
  if (
    input.k === "guess" &&
    def.engine === "bomb" &&
    input.p === mg.solo &&
    mg.guess < 0 &&
    mg.group.includes(input.v)
  ) {
    mg.guess = input.v;
    return true;
  }
  return false;
}

/** Advances the CPU side of a minigame by one tick. Mutates the minigame. */
export function engineTick(
  mg: MiniGameState,
  players: readonly PestaPlayer[],
  skill: number,
  random: RandomFn,
): void {
  const n = mg.players.length;
  const isCpu = (slot: number): boolean => Boolean(players[mg.players[slot] ?? -1]?.cpu);
  const def = miniGameDef(mg.id);
  if (!def) return;

  if (def.engine === "mash") {
    for (let slot = 0; slot < n; slot += 1) {
      if (mg.id === "relay-run" && mg.teams) {
        const leg = mg.tick < mg.dur / 2 ? 0 : 1;
        const team = mg.teams.findIndex((members) => members.includes(mg.players[slot] ?? -1));
        const members = team >= 0 ? mg.teams[team] : undefined;
        if (members && members.indexOf(mg.players[slot] ?? -1) !== leg) continue;
      }
      if (isCpu(slot) && random() < 0.18 + skill * 0.28) doPress(mg, slot, random);
    }
  } else if (def.engine === "coin") {
    for (let slot = 0; slot < n; slot += 1) {
      if (!isCpu(slot)) continue;
      const pos = markerPos(mg, slot);
      if (pos >= 44 && pos <= 56 && mg.tick >= (mg.lock[slot] ?? 0) && random() < 0.25 + skill * 0.45) {
        doPress(mg, slot, random);
      }
    }
  } else if (def.engine === "spike") {
    for (let slot = 0; slot < n; slot += 1) {
      if (mg.dead[slot]) continue;
      if (mg.tick > (mg.arr[slot] ?? 0)) {
        mg.lives[slot] = (mg.lives[slot] ?? 0) - 1;
        mg.arr[slot] = mg.tick + 22 + randInt(random, 26);
        if ((mg.lives[slot] ?? 0) <= 0) mg.dead[slot] = mg.tick;
      } else if (isCpu(slot) && (mg.arr[slot] ?? 0) - mg.tick === 2 && random() < 0.55 + skill * 0.4) {
        doPress(mg, slot, random);
      }
    }
  } else if (def.engine === "memory") {
    const t = mg.tick;
    const round = t < 100 ? 0 : 1;
    if (round !== mg.round) {
      mg.round = round;
      mg.seq = Array.from({ length: 4 }, () => randInt(random, 4));
      mg.idx = mg.players.map(() => 0);
    }
    mg.stage = t % 100 < 30 ? "show" : "input";
    if (mg.stage === "input") {
      for (let slot = 0; slot < n; slot += 1) {
        if (isCpu(slot) && (mg.idx[slot] ?? 0) < 4 && t >= (mg.next[slot] ?? 0)) {
          mg.next[slot] = t + 6;
          const want = mg.seq[mg.idx[slot] ?? 0] ?? 0;
          seqInput(mg, slot, random() < 0.55 + skill * 0.38 ? want : (want + 1 + randInt(random, 3)) % 4);
        }
      }
    }
  } else if (def.engine === "paint") {
    for (let slot = 0; slot < n; slot += 1) {
      if (isCpu(slot) && random() < 0.16 + skill * 0.24) doPress(mg, slot, random);
    }
  } else if (def.engine === "lane") {
    if (mg.tick % 30 === 0 && mg.tick > 0) {
      mg.pulse += 1;
      if (mg.mode === "chase") {
        const bossSlot = mg.solo === null ? -1 : mg.players.indexOf(mg.solo);
        const bossLane = bossSlot >= 0 ? (mg.lane[bossSlot] ?? 0) : 0;
        let caught = 0;
        mg.players.forEach((player, slot) => {
          if (player !== mg.solo && !mg.out[slot] && mg.lane[slot] === bossLane) {
            mg.out[slot] = true;
            caught += 1;
          }
        });
        mg.flash = caught ? `\u{1F479} ${caught} caught!` : "\u{1F4A8} Everyone escaped!";
      } else {
        const attackerSlot = mg.solo === null ? -1 : mg.players.indexOf(mg.solo);
        const attackLane = attackerSlot >= 0 ? (mg.lane[attackerSlot] ?? 0) : 0;
        const blocked = mg.players.some(
          (player, slot) => player !== mg.solo && mg.lane[slot] === attackLane,
        );
        if (!blocked) {
          mg.goals += 1;
          mg.flash = `\u26BD GOAL! (${mg.goals})`;
        } else {
          mg.flash = "\u{1F6E1}\uFE0F Blocked!";
        }
      }
    } else if (mg.tick % 30 === 20) {
      mg.players.forEach((player, slot) => {
        if (!isCpu(slot) || mg.out[slot]) return;
        if (mg.mode === "chase" && player === mg.solo) {
          const alive = mg.players
            .map((q, j) => ({ q, j }))
            .filter((entry) => entry.q !== mg.solo && !mg.out[entry.j]);
          if (alive.length && random() < 0.25 + skill * 0.45) {
            const counts = [0, 1, 2].map(
              (lane) => alive.filter((entry) => mg.lane[entry.j] === lane).length,
            );
            mg.lane[slot] = counts.indexOf(Math.max(...counts));
          } else {
            mg.lane[slot] = randInt(random, 3);
          }
        } else {
          mg.lane[slot] = randInt(random, 3);
        }
      });
    }
    if (mg.mode === "chase" && mg.players.every((player, slot) => player === mg.solo || mg.out[slot])) {
      mg.early = true;
    }
  } else if (def.engine === "bomb") {
    if (mg.tick % 20 === 0) mg.holder = (mg.holder + 1) % Math.max(1, mg.group.length);
    mg.group.forEach((player) => {
      if (players[player]?.cpu && mg.group[mg.holder] === player && random() < 0.03 + skill * 0.08) {
        doPress(mg, mg.players.indexOf(player), random);
      }
    });
    if (mg.solo !== null && players[mg.solo]?.cpu && mg.guess < 0 && mg.tick === 90) {
      mg.guess = mg.group[randInt(random, mg.group.length)] ?? -1;
    }
  }
}

export function minigameResults(
  mg: MiniGameState,
  levelDef: PestaLevelData,
  sudden: boolean,
): MiniGameResult {
  const def = miniGameDef(mg.id);
  const rows: PestaResultRow[] = [];
  if (!def) return { rows, headline: "" };
  const bonusFirst = Math.max(0, Math.floor(Number(levelDef.bonusCoins.first) || 10));
  const bonusSecond = Math.max(0, Math.floor(Number(levelDef.bonusCoins.second) || 5));
  let headline = "";

  if (def.type === "ffa") {
    const values = mg.players.map((_, slot) =>
      def.engine === "spike"
        ? (mg.dodge[slot] ?? 0) * 1000 + (mg.dead[slot] || mg.dur)
        : def.engine === "memory"
          ? (mg.ok[slot] ?? 0) * 10 - (mg.miss[slot] ?? 0) * 3
          : (mg.scores[slot] ?? 0),
    );
    const order = mg.players
      .map((player, slot) => ({ player, value: values[slot] ?? 0 }))
      .sort((a, b) => b.value - a.value);
    const pot = [bonusFirst, bonusSecond, 0, 0];
    let position = 0;
    let place = 1;
    while (position < order.length) {
      let end = position;
      while (end + 1 < order.length && order[end + 1]?.value === order[position]?.value) end += 1;
      const size = end - position + 1;
      let sum = 0;
      for (let rankIndex = position; rankIndex <= end; rankIndex += 1) sum += pot[rankIndex] ?? 0;
      const each = Math.floor(sum / size);
      for (let rankIndex = position; rankIndex <= end; rankIndex += 1) {
        const entry = order[rankIndex];
        if (!entry) continue;
        rows.push({
          p: entry.player,
          place,
          coins: sudden ? 0 : each,
          win: place === 1,
          score: entry.value,
        });
      }
      position = end + 1;
      place += size;
    }
    headline = `${def.icon} ${def.name}: winner ${rows
      .filter((row) => row.win)
      .map((row) => row.p + 1)
      .join(" & ")}`;
  } else if (def.type === "2v2") {
    const scores =
      def.engine === "paint"
        ? [mg.grid.filter((value) => value === 0).length, mg.grid.filter((value) => value === 1).length]
        : teamScores(mg);
    const first = scores[0] ?? 0;
    const second = scores[1] ?? 0;
    const winner = first === second ? -1 : first > second ? 0 : 1;
    mg.teams?.forEach((team, teamIndex) => {
      team.forEach((player) => {
        rows.push({
          p: player,
          place: winner < 0 ? 1 : teamIndex === winner ? 1 : 2,
          coins: sudden ? 0 : winner < 0 ? bonusSecond : teamIndex === winner ? bonusFirst : 0,
          win: winner < 0 || teamIndex === winner,
          score: scores[teamIndex] ?? 0,
        });
      });
    });
    headline =
      winner < 0
        ? `${def.icon} ${def.name}: draw!`
        : `${def.icon} ${def.name}: Team ${winner === 0 ? "Blue \u{1F535}" : "Red \u{1F534}"} wins!`;
  } else {
    let outcome: "solo" | "group" | "draw";
    if (def.engine === "lane" && mg.mode === "chase") {
      outcome = mg.players.every((player, slot) => player === mg.solo || mg.out[slot]) ? "solo" : "group";
    } else if (def.engine === "lane") {
      outcome = mg.goals >= 4 ? "solo" : mg.goals === 3 ? "draw" : "group";
    } else {
      outcome = mg.guess === mg.group[mg.holder] ? "solo" : "group";
    }
    if (mg.solo !== null) {
      rows.push({
        p: mg.solo,
        place: outcome === "group" ? 2 : 1,
        coins: sudden ? 0 : outcome === "solo" ? bonusFirst : outcome === "draw" ? bonusSecond : 0,
        win: outcome === "solo",
        score: outcome === "solo" ? 1 : 0,
      });
    }
    mg.group.forEach((player) => {
      rows.push({
        p: player,
        place: outcome === "solo" ? 2 : 1,
        coins:
          sudden
            ? 0
            : outcome === "group"
              ? bonusFirst
              : outcome === "draw"
                ? Math.max(1, Math.floor(bonusSecond * 0.6))
                : 0,
        win: outcome === "group",
        score: outcome === "group" ? 1 : 0,
      });
    });
    headline =
      outcome === "draw"
        ? `${def.icon} ${def.name}: draw!`
        : outcome === "solo"
          ? `${def.icon} ${def.name}: solo wins!`
          : `${def.icon} ${def.name}: trio wins!`;
  }
  return { rows, headline };
}

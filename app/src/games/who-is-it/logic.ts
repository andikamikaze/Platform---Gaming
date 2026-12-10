/*
 * Pure Who Is It? rules ported from Gaming/who-is-it.js. No Phaser, no DOM:
 * shared by the Phaser scene, the level validator and unit tests.
 */

export type Random = () => number;

export type Gender = "m" | "f";
export type SkinTone = "light" | "medium" | "dark";
export type HairColor = "black" | "brown" | "blonde" | "red" | "white" | "none";
export type HairStyle = "short" | "long" | "curly" | "bald";
export type FacialHair = "none" | "mustache" | "beard";
export type HatType = "cap" | "beanie";

export interface Character {
  id: number;
  name: string;
  gender: Gender;
  hair: HairColor;
  style: HairStyle;
  glasses: boolean;
  hat: boolean;
  hatType: HatType | null;
  facial: FacialHair;
  skin: SkinTone;
  earrings: boolean;
}

/* Roster ported verbatim from the legacy game. */
export const CHARS: readonly Character[] = [
  { id: 0, name: "Peter", gender: "m", hair: "white", style: "short", glasses: false, hat: false, hatType: null, facial: "none", skin: "light", earrings: false },
  { id: 1, name: "Kevin", gender: "m", hair: "brown", style: "short", glasses: false, hat: false, hatType: null, facial: "mustache", skin: "medium", earrings: false },
  { id: 2, name: "Paul", gender: "m", hair: "black", style: "short", glasses: true, hat: false, hatType: null, facial: "none", skin: "dark", earrings: false },
  { id: 3, name: "Michael", gender: "m", hair: "brown", style: "curly", glasses: false, hat: false, hatType: null, facial: "beard", skin: "light", earrings: false },
  { id: 4, name: "Emma", gender: "f", hair: "blonde", style: "long", glasses: false, hat: false, hatType: null, facial: "none", skin: "light", earrings: true },
  { id: 5, name: "Richard", gender: "m", hair: "none", style: "bald", glasses: false, hat: false, hatType: null, facial: "beard", skin: "medium", earrings: false },
  { id: 6, name: "Daniel", gender: "m", hair: "black", style: "short", glasses: false, hat: true, hatType: "cap", facial: "none", skin: "medium", earrings: false },
  { id: 7, name: "Amy", gender: "f", hair: "red", style: "long", glasses: true, hat: false, hatType: null, facial: "none", skin: "light", earrings: false },
  { id: 8, name: "Jenny", gender: "f", hair: "blonde", style: "short", glasses: false, hat: false, hatType: null, facial: "none", skin: "light", earrings: true },
  { id: 9, name: "Joshua", gender: "m", hair: "black", style: "curly", glasses: false, hat: false, hatType: null, facial: "none", skin: "dark", earrings: false },
  { id: 10, name: "John", gender: "m", hair: "blonde", style: "short", glasses: true, hat: false, hatType: null, facial: "mustache", skin: "light", earrings: false },
  { id: 11, name: "Anne", gender: "f", hair: "black", style: "long", glasses: false, hat: false, hatType: null, facial: "none", skin: "medium", earrings: true },
  { id: 12, name: "Kate", gender: "f", hair: "red", style: "long", glasses: false, hat: true, hatType: "beanie", facial: "none", skin: "light", earrings: false },
  { id: 13, name: "Graham", gender: "m", hair: "white", style: "short", glasses: false, hat: false, hatType: null, facial: "mustache", skin: "light", earrings: false },
  { id: 14, name: "Andrew", gender: "m", hair: "blonde", style: "curly", glasses: false, hat: false, hatType: null, facial: "none", skin: "light", earrings: false },
  { id: 15, name: "Sarah", gender: "f", hair: "brown", style: "long", glasses: true, hat: false, hatType: null, facial: "none", skin: "medium", earrings: true },
  { id: 16, name: "Thomas", gender: "m", hair: "none", style: "bald", glasses: true, hat: false, hatType: null, facial: "mustache", skin: "dark", earrings: false },
  { id: 17, name: "Harry", gender: "m", hair: "red", style: "short", glasses: false, hat: false, hatType: null, facial: "beard", skin: "light", earrings: false },
  { id: 18, name: "Neil", gender: "m", hair: "brown", style: "short", glasses: false, hat: true, hatType: "cap", facial: "none", skin: "medium", earrings: false },
  { id: 19, name: "Simon", gender: "m", hair: "black", style: "short", glasses: true, hat: false, hatType: null, facial: "none", skin: "light", earrings: false },
  { id: 20, name: "Megan", gender: "f", hair: "blonde", style: "long", glasses: false, hat: false, hatType: null, facial: "none", skin: "dark", earrings: true },
  { id: 21, name: "Olivia", gender: "f", hair: "brown", style: "curly", glasses: false, hat: false, hatType: null, facial: "none", skin: "dark", earrings: false },
  { id: 22, name: "Victor", gender: "m", hair: "white", style: "long", glasses: false, hat: false, hatType: null, facial: "beard", skin: "medium", earrings: false },
  { id: 23, name: "Lucy", gender: "f", hair: "black", style: "short", glasses: false, hat: true, hatType: "beanie", facial: "none", skin: "light", earrings: false },
];

export const FACE_COUNT = CHARS.length;

export interface Question {
  id: string;
  group: string;
  text: string;
  test: (character: Character) => boolean;
}

/* Question bank ported verbatim from the legacy game. */
export const QUESTIONS: readonly Question[] = [
  { id: "woman", group: "Look", text: "Is your character a woman?", test: (c) => c.gender === "f" },
  { id: "skin-light", group: "Look", text: "Does your character have a light skin tone?", test: (c) => c.skin === "light" },
  { id: "skin-medium", group: "Look", text: "Does your character have a medium skin tone?", test: (c) => c.skin === "medium" },
  { id: "skin-dark", group: "Look", text: "Does your character have a dark skin tone?", test: (c) => c.skin === "dark" },
  { id: "hair-black", group: "Hair", text: "Does your character have black hair?", test: (c) => c.hair === "black" },
  { id: "hair-brown", group: "Hair", text: "Does your character have brown hair?", test: (c) => c.hair === "brown" },
  { id: "hair-blonde", group: "Hair", text: "Does your character have blonde hair?", test: (c) => c.hair === "blonde" },
  { id: "hair-red", group: "Hair", text: "Does your character have red hair?", test: (c) => c.hair === "red" },
  { id: "hair-white", group: "Hair", text: "Does your character have white hair?", test: (c) => c.hair === "white" },
  { id: "hair-short", group: "Hair", text: "Does your character have short hair?", test: (c) => c.style === "short" },
  { id: "hair-long", group: "Hair", text: "Does your character have long hair?", test: (c) => c.style === "long" },
  { id: "hair-curly", group: "Hair", text: "Does your character have curly hair?", test: (c) => c.style === "curly" },
  { id: "bald", group: "Hair", text: "Is your character bald?", test: (c) => c.style === "bald" },
  { id: "mustache", group: "Face", text: "Does your character have a mustache?", test: (c) => c.facial === "mustache" },
  { id: "beard", group: "Face", text: "Does your character have a beard?", test: (c) => c.facial === "beard" },
  { id: "facial", group: "Face", text: "Does your character have any facial hair?", test: (c) => c.facial !== "none" },
  { id: "glasses", group: "Accessories", text: "Does your character wear glasses?", test: (c) => c.glasses },
  { id: "hat", group: "Accessories", text: "Does your character wear a hat?", test: (c) => c.hat },
  { id: "earrings", group: "Accessories", text: "Does your character wear earrings?", test: (c) => c.earrings },
];

const QUESTION_MAP = new Map(QUESTIONS.map((question) => [question.id, question] as const));

export function questionById(id: string): Question | undefined {
  return QUESTION_MAP.get(id);
}

export function characterById(id: number): Character | undefined {
  return isCharacterId(id) ? CHARS[id] : undefined;
}

export function characterAt(id: number): Character {
  const character = CHARS[id];
  if (!character) throw new Error(`Unknown character: ${id}`);
  return character;
}

export function isCharacterId(id: number): boolean {
  return Number.isInteger(id) && id >= 0 && id < CHARS.length;
}

/* ------------------------------- campaign -------------------------------- */

export type Difficulty = "easy" | "normal";

/** One handcrafted case: both mystery cards plus the round options. */
export interface CampaignCase {
  p0: number;
  p1: number;
  diff: Difficulty;
  miss: boolean;
}

export const CAMPAIGN_LEVELS = 100;
export const MAX_LEVEL = CAMPAIGN_LEVELS + 9999;

export function clampLevel(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.max(1, Math.min(MAX_LEVEL, Math.floor(value)));
}

/* -------------------------------- engine --------------------------------- */

export const TARGET = 5;
export const MAX_MISS = 3;
export const MAX_SKIP = 3;
export const TURN_MS = 30_000;

export type Seat = 0 | 1;
export type Phase = "setup" | "playing" | "roundEnd" | "matchEnd";
export type RoundReason = "guess" | "misses" | "timeout";

export interface QaLog {
  t: "qa";
  a: Seat;
  q: string;
  ans: boolean;
}

export interface GuessLog {
  t: "guess";
  a: Seat;
  card: number;
  ok: boolean;
  miss?: number;
}

export interface SkipLog {
  t: "skip";
  a: Seat;
  skip: number;
}

export type LogEntry = QaLog | GuessLog | SkipLog;

export interface RoundResult {
  winner: Seat;
  reason: RoundReason;
}

export interface WhoIsItSettings {
  threeMiss: boolean;
  autoFlip: [boolean, boolean];
  difficulty: Difficulty;
}

export interface WhoIsItState {
  phase: Phase;
  vsBot: boolean;
  campaign: boolean;
  levelNum: number;
  levelCase: CampaignCase | null;
  round: number;
  starter0: Seat;
  secrets: [number, number];
  scores: [number, number];
  actions: [number, number];
  flipped: [boolean[], boolean[]];
  wrong: [number[], number[]];
  skipped: [number, number];
  log: LogEntry[];
  turn: Seat;
  roundResult: RoundResult | null;
  matchWinner: Seat | null;
  settings: WhoIsItSettings;
}

export type WhoIsItAction =
  | {
      type: "start";
      campaign?: boolean;
      vsBot?: boolean;
      threeMiss?: boolean;
      difficulty?: Difficulty;
      levelNum?: number;
      levelCase?: CampaignCase;
    }
  | { type: "flip"; card: number }
  | { type: "ask"; qid: string }
  | { type: "guess"; card: number }
  | { type: "timeout" }
  | { type: "next" }
  | { type: "rematch"; levelCase?: CampaignCase }
  | { type: "restart" }
  | { type: "rule"; key: "autoFlip"; value: boolean };

function otherSeat(seat: Seat): Seat {
  return seat === 0 ? 1 : 0;
}

function asSeat(value: number): Seat {
  return value === 1 ? 1 : 0;
}

function emptyBoard(): boolean[] {
  return CHARS.map(() => false);
}

export function createInitialState(): WhoIsItState {
  return {
    phase: "setup",
    vsBot: true,
    campaign: false,
    levelNum: 1,
    levelCase: null,
    round: 0,
    starter0: 0,
    secrets: [0, 1],
    scores: [0, 0],
    actions: [0, 0],
    flipped: [emptyBoard(), emptyBoard()],
    wrong: [[], []],
    skipped: [0, 0],
    log: [],
    turn: 0,
    roundResult: null,
    matchWinner: null,
    settings: { threeMiss: true, autoFlip: [false, false], difficulty: "easy" },
  };
}

function cloneState(state: WhoIsItState): WhoIsItState {
  return {
    ...state,
    secrets: [state.secrets[0], state.secrets[1]],
    scores: [state.scores[0], state.scores[1]],
    actions: [state.actions[0], state.actions[1]],
    flipped: [state.flipped[0].slice(), state.flipped[1].slice()],
    wrong: [state.wrong[0].slice(), state.wrong[1].slice()],
    skipped: [state.skipped[0], state.skipped[1]],
    log: state.log.slice(),
    settings: {
      threeMiss: state.settings.threeMiss,
      autoFlip: [state.settings.autoFlip[0], state.settings.autoFlip[1]],
      difficulty: state.settings.difficulty,
    },
    roundResult: state.roundResult ? { ...state.roundResult } : null,
  };
}

export function shuffle<T>(items: readonly T[], random: Random): T[] {
  const values = items.slice();
  for (let index = values.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    const a = values[index];
    const b = values[swap];
    if (a === undefined || b === undefined) continue;
    values[index] = b;
    values[swap] = a;
  }
  return values;
}

/** Legacy mulberry32-style RNG used for deterministic game and bot choices. */
export function createSeededRandom(seed: number): Random {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function isLocal2p(state: WhoIsItState): boolean {
  return !state.vsBot;
}

/** In local 2P the player whose turn it is owns the visible board. */
export function viewerSeat(state: WhoIsItState): Seat {
  return isLocal2p(state) && state.phase !== "setup" ? state.turn : 0;
}

export function playerName(seat: Seat, vsBot: boolean): string {
  if (seat === 0) return vsBot ? "You" : "Player 1";
  return vsBot ? "Bot" : "Player 2";
}

function startRound(state: WhoIsItState, roundNo: number, random: Random): WhoIsItState {
  const next = cloneState(state);
  if (next.campaign) {
    const level = next.levelCase ?? { p0: 0, p1: 1, diff: "easy" as const, miss: true };
    next.round = next.levelNum;
    next.secrets = [level.p0, level.p1];
    next.settings.difficulty = level.diff;
    next.settings.threeMiss = level.miss;
    next.turn = asSeat(next.starter0 + next.levelNum - 1);
  } else {
    const ids = shuffle(
      CHARS.map((character) => character.id),
      random,
    );
    const first = ids[0] ?? 0;
    let second = ids[1] ?? 1;
    if (second === first) second = (first + 1) % CHARS.length;
    next.round = roundNo;
    next.secrets = [first, second];
    next.turn = asSeat(next.starter0 + roundNo - 1);
  }
  next.flipped = [emptyBoard(), emptyBoard()];
  next.wrong = [[], []];
  next.skipped = [0, 0];
  next.log = [];
  next.roundResult = null;
  next.phase = "playing";
  if (next.vsBot) next.settings.autoFlip[1] = true;
  return next;
}

function passTurn(state: WhoIsItState): void {
  state.turn = otherSeat(state.turn);
}

/** All characters still consistent with everything `actor` has learned. */
export function candidatesFor(state: WhoIsItState, actor: Seat): Character[] {
  let list = CHARS.slice();
  for (const entry of state.log) {
    if (entry.a !== actor) continue;
    if (entry.t === "qa") {
      const question = questionById(entry.q);
      if (!question) continue;
      list = list.filter((character) => question.test(character) === entry.ans);
    } else if (entry.t === "guess" && !entry.ok) {
      list = list.filter((character) => character.id !== entry.card);
    }
  }
  return list;
}

/** Board with every character that can no longer be the opponent flipped down. */
export function eliminatedBoard(state: WhoIsItState, actor: Seat): boolean[] {
  const keep = new Set(candidatesFor(state, actor).map((character) => character.id));
  return CHARS.map((character) => !keep.has(character.id));
}

function endRound(state: WhoIsItState, winner: Seat, reason: RoundReason): void {
  state.roundResult = { winner, reason };
  if (state.campaign) {
    if (winner === 0) {
      state.scores[0] = TARGET;
      state.phase = "matchEnd";
      state.matchWinner = 0;
    } else {
      state.phase = "roundEnd";
    }
    return;
  }
  if (state.scores[winner] >= TARGET) {
    state.phase = "matchEnd";
    state.matchWinner = winner;
  } else {
    state.phase = "roundEnd";
  }
}

/** Applies one action. Invalid actions return the same state object. */
export function applyAction(
  state: WhoIsItState,
  action: WhoIsItAction,
  actor: Seat,
  random: Random = Math.random,
): WhoIsItState {
  switch (action.type) {
    case "start": {
      if (state.phase !== "setup") return state;
      const next = cloneState(state);
      next.campaign = Boolean(action.campaign);
      next.vsBot = next.campaign ? true : action.vsBot === true;
      next.settings.threeMiss = action.threeMiss !== false;
      next.settings.difficulty = action.difficulty === "normal" ? "normal" : "easy";
      next.settings.autoFlip = [false, next.vsBot];
      next.scores = [0, 0];
      next.actions = [0, 0];
      next.matchWinner = null;
      next.starter0 = random() < 0.5 ? 0 : 1;
      next.levelNum = next.campaign ? clampLevel(action.levelNum ?? 1) : 1;
      next.levelCase = next.campaign ? (action.levelCase ?? null) : null;
      return startRound(next, 1, random);
    }
    case "flip": {
      if (state.phase !== "playing") return state;
      if (!isCharacterId(action.card)) return state;
      const next = cloneState(state);
      next.flipped[actor][action.card] = !next.flipped[actor][action.card];
      return next;
    }
    case "ask": {
      if (state.phase !== "playing" || actor !== state.turn) return state;
      const question = questionById(action.qid);
      if (!question) return state;
      const next = cloneState(state);
      const answer = question.test(characterAt(next.secrets[otherSeat(actor)]));
      next.log.push({ t: "qa", a: actor, q: action.qid, ans: answer });
      next.actions[actor] += 1;
      next.skipped[actor] = 0;
      if (next.settings.autoFlip[actor]) next.flipped[actor] = eliminatedBoard(next, actor);
      passTurn(next);
      return next;
    }
    case "guess": {
      if (state.phase !== "playing" || actor !== state.turn) return state;
      if (!isCharacterId(action.card)) return state;
      const next = cloneState(state);
      next.actions[actor] += 1;
      next.skipped[actor] = 0;
      if (action.card === next.secrets[otherSeat(actor)]) {
        next.log.push({ t: "guess", a: actor, card: action.card, ok: true });
        next.scores[actor] += 1;
        endRound(next, actor, "guess");
      } else {
        next.wrong[actor].push(action.card);
        next.log.push({
          t: "guess",
          a: actor,
          card: action.card,
          ok: false,
          miss: next.wrong[actor].length,
        });
        if (next.settings.threeMiss && next.wrong[actor].length >= MAX_MISS) {
          endRound(next, otherSeat(actor), "misses");
        } else {
          passTurn(next);
        }
      }
      return next;
    }
    case "timeout": {
      if (state.phase !== "playing" || actor !== state.turn) return state;
      const next = cloneState(state);
      next.skipped[actor] += 1;
      next.log.push({ t: "skip", a: actor, skip: next.skipped[actor] });
      if (next.skipped[actor] >= MAX_SKIP) endRound(next, otherSeat(actor), "timeout");
      else passTurn(next);
      return next;
    }
    case "next": {
      if (state.phase !== "roundEnd") return state;
      const next = cloneState(state);
      if (next.campaign) {
        next.scores = [0, 0];
        next.actions = [0, 0];
        next.matchWinner = null;
        return startRound(next, next.round, random);
      }
      return startRound(next, next.round + 1, random);
    }
    case "rematch": {
      if (state.phase !== "matchEnd") return state;
      const next = cloneState(state);
      next.scores = [0, 0];
      next.actions = [0, 0];
      next.matchWinner = null;
      next.starter0 = random() < 0.5 ? 0 : 1;
      if (next.campaign) {
        next.levelNum = clampLevel(next.levelNum + 1);
        next.levelCase = action.levelCase ?? next.levelCase;
        return startRound(next, next.levelNum, random);
      }
      return startRound(next, 1, random);
    }
    case "restart": {
      if (state.phase === "setup") return state;
      const next = cloneState(state);
      next.scores = [0, 0];
      next.actions = [0, 0];
      next.matchWinner = null;
      next.starter0 = random() < 0.5 ? 0 : 1;
      if (next.campaign) return startRound(next, next.levelNum, random);
      return startRound(next, 1, random);
    }
    case "rule": {
      if (action.key !== "autoFlip") return state;
      const next = cloneState(state);
      next.settings.autoFlip[actor] = Boolean(action.value);
      return next;
    }
    default:
      return state;
  }
}

/** Cheat: award a point to `actor` (and end the round at the target). */
export function awardScore(state: WhoIsItState, actor: Seat): WhoIsItState {
  if (state.phase !== "playing") return state;
  const next = cloneState(state);
  if (next.scores[actor] < TARGET) next.scores[actor] += 1;
  if (next.scores[actor] >= TARGET) endRound(next, actor, "guess");
  return next;
}

/* ---------------------------------- bot ---------------------------------- */

function pick<T>(items: readonly T[], random: Random): T | undefined {
  if (items.length === 0) return undefined;
  return items[Math.floor(random() * items.length)];
}

/** Bot decision ported from the legacy `botMove`. */
export function botAction(state: WhoIsItState, random: Random = Math.random): WhoIsItAction | null {
  if (state.phase !== "playing" || state.turn !== 1 || !state.vsBot) return null;
  const candidates = candidatesFor(state, 1);
  const hard = state.settings.difficulty === "normal";

  if (candidates.length === 1) {
    const only = candidates[0];
    return only ? { type: "guess", card: only.id } : null;
  }
  if (candidates.length > 0 && candidates.length <= (hard ? 2 : 3) && random() < (hard ? 0.8 : 0.25)) {
    const card = pick(candidates, random);
    if (card) return { type: "guess", card: card.id };
  }

  const asked = new Set<string>();
  for (const entry of state.log) {
    if (entry.t === "qa" && entry.a === 1) asked.add(entry.q);
  }
  const options: Array<{ question: Question; spread: number }> = [];
  for (const question of QUESTIONS) {
    if (asked.has(question.id)) continue;
    const yes = candidates.filter((character) => question.test(character)).length;
    if (yes > 0 && yes < candidates.length) {
      options.push({ question, spread: Math.abs(yes - (candidates.length - yes)) });
    }
  }
  if (options.length > 0) {
    options.sort((a, b) => a.spread - b.spread);
    const pool = options.slice(0, hard ? 3 : 6);
    const choice = pick(pool, random);
    if (choice) return { type: "ask", qid: choice.question.id };
  }
  const fallback = pick(candidates, random);
  if (fallback) return { type: "guess", card: fallback.id };
  return { type: "ask", qid: QUESTIONS[0]?.id ?? "woman" };
}

/** Question that splits the remaining candidates most evenly (hint). */
export function bestQuestion(state: WhoIsItState, actor: Seat): Question | null {
  const candidates = candidatesFor(state, actor);
  if (candidates.length <= 1) return null;
  const asked = new Set<string>();
  for (const entry of state.log) {
    if (entry.t === "qa" && entry.a === actor) asked.add(entry.q);
  }
  let best: Question | null = null;
  let bestSpread = Number.POSITIVE_INFINITY;
  for (const question of QUESTIONS) {
    if (asked.has(question.id)) continue;
    const yes = candidates.filter((character) => question.test(character)).length;
    if (yes === 0 || yes === candidates.length) continue;
    const spread = Math.abs(yes - (candidates.length - yes));
    if (spread < bestSpread) {
      bestSpread = spread;
      best = question;
    }
  }
  return best;
}

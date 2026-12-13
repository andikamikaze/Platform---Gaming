/*
 * Pure Yahtzee rules, bot AI and turn engine. No Phaser, no DOM: reused by the
 * scene, the campaign validator and unit tests.
 *
 * Ported from the legacy DOM version (Gaming/yahtzee.js): the official
 * scorecard, +35 upper bonus, +100 Yahtzee bonus with Joker rules, the greedy
 * hold planner and the skill/blunder bot.
 */

export type Seat = 0 | 1;

export type CategoryId =
  | "ones"
  | "twos"
  | "threes"
  | "fours"
  | "fives"
  | "sixes"
  | "threeKind"
  | "fourKind"
  | "fullHouse"
  | "smallStraight"
  | "largeStraight"
  | "yahtzee"
  | "chance";

export type Section = "upper" | "lower";

export interface Category {
  id: CategoryId;
  label: string;
  sec: Section;
  rule: string;
  pts: string;
}

export type Scores = Partial<Record<CategoryId, number>>;

export const ROUNDS = 13;
export const MAX_ROLLS = 3;
export const UPPER_BONUS_TARGET = 63;
export const UPPER_BONUS = 35;
export const YAHTZEE_BONUS = 100;

/** Highest grand total one scorecard can reach (upper 105+35, lower 235). */
export const MAX_SCORECARD = 375;

export const CATS: readonly Category[] = [
  { id: "ones", label: "Ones", sec: "upper", rule: "Add all dice showing 1", pts: "1 each" },
  { id: "twos", label: "Twos", sec: "upper", rule: "Add all dice showing 2", pts: "2 each" },
  { id: "threes", label: "Threes", sec: "upper", rule: "Add all dice showing 3", pts: "3 each" },
  { id: "fours", label: "Fours", sec: "upper", rule: "Add all dice showing 4", pts: "4 each" },
  { id: "fives", label: "Fives", sec: "upper", rule: "Add all dice showing 5", pts: "5 each" },
  { id: "sixes", label: "Sixes", sec: "upper", rule: "Add all dice showing 6", pts: "6 each" },
  { id: "threeKind", label: "3 of a Kind", sec: "lower", rule: "3+ alike: sum of all 5 dice", pts: "sum" },
  { id: "fourKind", label: "4 of a Kind", sec: "lower", rule: "4+ alike: sum of all 5 dice", pts: "sum" },
  { id: "fullHouse", label: "Full House", sec: "lower", rule: "3 of one + 2 of another", pts: "25" },
  { id: "smallStraight", label: "Small Straight", sec: "lower", rule: "Any 4 in a row", pts: "30" },
  { id: "largeStraight", label: "Large Straight", sec: "lower", rule: "5 in a row", pts: "40" },
  { id: "yahtzee", label: "Yahtzee", sec: "lower", rule: "All 5 alike (again: +100)", pts: "50" },
  { id: "chance", label: "Chance", sec: "lower", rule: "Anything: sum of all dice", pts: "sum" },
];

export const UPPER: readonly CategoryId[] = ["ones", "twos", "threes", "fours", "fives", "sixes"];
export const LOWER: readonly CategoryId[] = CATS.filter((category) => category.sec === "lower").map((category) => category.id);

export const LABEL = Object.fromEntries(CATS.map((category) => [category.id, category.label])) as Record<
  CategoryId,
  string
>;

const FACE_BY_CAT: Partial<Record<CategoryId, number>> = {
  ones: 1,
  twos: 2,
  threes: 3,
  fours: 4,
  fives: 5,
  sixes: 6,
};

const CAT_BY_FACE: Readonly<Record<number, CategoryId>> = {
  1: "ones",
  2: "twos",
  3: "threes",
  4: "fours",
  5: "fives",
  6: "sixes",
};

/* --------------------------------- RNG ---------------------------------- */

/** Legacy mulberry32: deterministic and shared with the endless generator. */
export function mulberry32(seed: number): () => number {
  let state = (seed >>> 0) || 1;
  return () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Rng {
  next(): number;
  int(max: number): number;
}

export function makeRng(seed: number): Rng {
  const next = mulberry32(seed);
  return {
    next,
    int: (max) => Math.floor(next() * Math.max(1, Math.floor(max))),
  };
}

export function rollDie(rng: Rng): number {
  return 1 + Math.floor(rng.next() * 6);
}

/* ------------------------------ scorecard ------------------------------- */

/** Legacy score table: upper faces, then the seven lower combinations. */
export function scoreCategory(cat: CategoryId, dice: readonly number[]): number {
  const counts = [0, 0, 0, 0, 0, 0, 0];
  let sum = 0;
  let maxCount = 0;
  for (const value of dice) {
    if (value >= 1 && value <= 6) {
      counts[value] = (counts[value] ?? 0) + 1;
      sum += value;
      if ((counts[value] ?? 0) > maxCount) maxCount = counts[value] ?? 0;
    }
  }

  const face = FACE_BY_CAT[cat];
  if (face !== undefined) return (counts[face] ?? 0) * face;

  switch (cat) {
    case "threeKind":
      return maxCount >= 3 ? sum : 0;
    case "fourKind":
      return maxCount >= 4 ? sum : 0;
    case "fullHouse": {
      let three = false;
      let two = false;
      for (let value = 1; value <= 6; value += 1) {
        if (counts[value] === 3) three = true;
        else if (counts[value] === 2) two = true;
      }
      return three && two ? 25 : 0;
    }
    case "smallStraight": {
      for (let start = 1; start <= 3; start += 1) {
        let ok = true;
        for (let offset = 0; offset < 4; offset += 1) {
          if ((counts[start + offset] ?? 0) === 0) ok = false;
        }
        if (ok) return 30;
      }
      return 0;
    }
    case "largeStraight": {
      let low = true;
      let high = true;
      for (let offset = 1; offset <= 5; offset += 1) {
        if ((counts[offset] ?? 0) === 0) low = false;
        if ((counts[offset + 1] ?? 0) === 0) high = false;
      }
      return low || high ? 40 : 0;
    }
    case "yahtzee":
      return maxCount >= 5 ? 50 : 0;
    case "chance":
      return sum;
    default:
      return 0;
  }
}

export function isYahtzee(dice: readonly number[]): boolean {
  if (dice.length !== 5) return false;
  const first = dice[0] ?? 0;
  return first >= 1 && first <= 6 && dice.every((value) => value === first);
}

/** Joker active: another Yahtzee while the Yahtzee box is already filled (50 or 0). */
export function jokerActive(scores: Scores, dice: readonly number[]): boolean {
  return isYahtzee(dice) && scores.yahtzee !== undefined;
}

export function yahtzeeBonusFor(scores: Scores, dice: readonly number[]): number {
  return isYahtzee(dice) && scores.yahtzee === 50 ? YAHTZEE_BONUS : 0;
}

/** Boxes the Joker rule allows this turn (all open boxes outside a Joker). */
export function legalCats(scores: Scores, dice: readonly number[]): CategoryId[] {
  const open = CATS.map((category) => category.id).filter((id) => scores[id] === undefined);
  if (!jokerActive(scores, dice)) return open;
  const upper = CAT_BY_FACE[dice[0] ?? 0];
  if (upper !== undefined && open.includes(upper)) return [upper];
  const lower = open.filter((id) => LOWER.includes(id));
  return lower.length > 0 ? lower : open;
}

/** Points for a box, with the Joker keeping full house / straight values. */
export function scoreFor(cat: CategoryId, dice: readonly number[], scores: Scores): number {
  if (jokerActive(scores, dice)) {
    if (cat === "fullHouse") return 25;
    if (cat === "smallStraight") return 30;
    if (cat === "largeStraight") return 40;
  }
  return scoreCategory(cat, dice);
}

export function upperSum(scores: Scores): number {
  let sum = 0;
  for (const id of UPPER) sum += scores[id] ?? 0;
  return sum;
}

export function upperBonus(subtotal: number): number {
  return subtotal >= UPPER_BONUS_TARGET ? UPPER_BONUS : 0;
}

export function lowerSum(scores: Scores): number {
  let sum = 0;
  for (const id of LOWER) sum += scores[id] ?? 0;
  return sum;
}

export function grand(scores: Scores, bonus = 0): number {
  const upper = upperSum(scores);
  return upper + upperBonus(upper) + lowerSum(scores) + bonus;
}

export function bestCategory(
  dice: readonly number[],
  cats: readonly CategoryId[],
  scores: Scores,
): { cat: CategoryId | null; pts: number } {
  let cat: CategoryId | null = null;
  let pts = -1;
  for (const id of cats) {
    const points = scoreFor(id, dice, scores);
    if (points > pts) {
      pts = points;
      cat = id;
    }
  }
  return { cat, pts: Math.max(0, pts) };
}

export function worstCategory(
  dice: readonly number[],
  cats: readonly CategoryId[],
  scores: Scores,
): { cat: CategoryId | null; pts: number } {
  let cat: CategoryId | null = cats[0] ?? null;
  let pts = Number.POSITIVE_INFINITY;
  for (const id of cats) {
    const points = scoreFor(id, dice, scores);
    if (points < pts) {
      pts = points;
      cat = id;
    }
  }
  return { cat, pts: pts === Number.POSITIVE_INFINITY ? 0 : pts };
}

/** Greedy hold plan while chasing one category (legacy keepMask). */
export function keepMask(dice: readonly number[], cat: CategoryId): boolean[] {
  const counts = [0, 0, 0, 0, 0, 0, 0];
  for (const value of dice) {
    if (value >= 1 && value <= 6) counts[value] = (counts[value] ?? 0) + 1;
  }
  const keep = dice.map(() => false);

  const face = FACE_BY_CAT[cat];
  if (face !== undefined) return dice.map((value) => value === face);

  if (cat === "smallStraight" || cat === "largeStraight") {
    let bestStart = 1;
    let bestLength = 0;
    for (let start = 1; start <= 6; start += 1) {
      let length = 0;
      while (start + length <= 6 && (counts[start + length] ?? 0) > 0) length += 1;
      if (length > bestLength) {
        bestLength = length;
        bestStart = start;
      }
    }
    const used = [false, false, false, false, false, false, false];
    for (let index = 0; index < dice.length; index += 1) {
      const value = dice[index] ?? 0;
      if (value >= bestStart && value < bestStart + bestLength && !used[value]) {
        keep[index] = true;
        used[value] = true;
      }
    }
    return keep;
  }

  if (cat === "chance") return dice.map((value) => value >= 4);

  let modal = 1;
  for (let value = 2; value <= 6; value += 1) {
    if ((counts[value] ?? 0) > (counts[modal] ?? 0)) modal = value;
  }
  for (let index = 0; index < dice.length; index += 1) {
    if (dice[index] === modal) keep[index] = true;
  }
  if (cat === "fullHouse") {
    let second = 0;
    for (let value = 1; value <= 6; value += 1) {
      if (value !== modal && (counts[value] ?? 0) >= 2) second = value;
    }
    if (second > 0) {
      for (let index = 0; index < dice.length; index += 1) {
        if (dice[index] === second) keep[index] = true;
      }
    }
  }
  return keep;
}

/* -------------------------------- levels -------------------------------- */

/** Plain, serialisable level payload (levels.ts owns the campaign data). */
export interface YahtzeeLevel {
  id: number;
  /** Extra starting bonus counted like Yahtzee bonuses (legacy modalAwal). */
  startBonus: number;
  target: number;
  rounds: number;
  seed: number;
  bot: { skill: number; blunder: number; name: string };
  endless?: boolean;
}

/* -------------------------------- engine -------------------------------- */

export interface YahtzeeRoll {
  id: number;
  idx: number[];
}

export interface YahtzeeScore {
  seat: Seat;
  cat: CategoryId;
  pts: number;
  bonus: number;
}

export interface YahtzeeResult {
  /** Player grand total. */
  a: number;
  /** Bot grand total. */
  b: number;
  winner: Seat | -1;
  target: number;
  cleared: boolean;
  levelId: number;
  endless: boolean;
}

export interface YahtzeeOutcome extends YahtzeeResult {
  cheated: boolean;
}

export interface YahtzeeState {
  status: "playing" | "over";
  round: number;
  first: Seat;
  turn: Seat;
  dice: number[];
  held: boolean[];
  rolls: number;
  scores: [Scores, Scores];
  bonuses: [number, number];
  rollId: number;
  lastRoll: YahtzeeRoll | null;
  lastScore: YahtzeeScore | null;
  result: YahtzeeResult | null;
  msg: string;
  level: YahtzeeLevel;
}

export interface CheatSnapshot {
  loaded: number;
  infinite: boolean;
  dumb: boolean;
  used: boolean;
}

export interface YahtzeeHint {
  cat: CategoryId | null;
  pts: number;
  keep: boolean[];
  message: string;
}

export interface YahtzeeTimer {
  cancel(): void;
}

export type YahtzeeLater = (ms: number, fn: () => void) => YahtzeeTimer;

export interface YahtzeeEngineDeps {
  later: YahtzeeLater;
  publish?: () => void;
  onLevelEnd?: (outcome: YahtzeeOutcome) => void;
  /** Dialog/pause guard: scheduled bot steps wait instead of running. */
  isFrozen?: () => boolean;
  /** Private room: both seats are humans, so never schedule the bot. */
  isOnline?: () => boolean;
}

/** Legal categories for any seat, used by the online view and the engine. */
export function legalCategories(state: YahtzeeState, seat: Seat): CategoryId[] {
  if (state.status !== "playing" || state.turn !== seat || state.rolls < 1) return [];
  return legalCats(state.scores[seat], state.dice);
}

function seatName(seat: Seat, level: YahtzeeLevel): string {
  return seat === 0 ? "You" : level.bot.name;
}

/**
 * Host-authoritative solo Yahtzee match against the bot. `load` prepares a
 * level silently, `begin` publishes it; the injected scheduler drives the bot
 * so the scene can render every intermediate state.
 */
export class YahtzeeEngine {
  private current: YahtzeeState | null = null;
  private rng: Rng = makeRng(1);
  private readonly deps: YahtzeeEngineDeps;
  private botTimer: YahtzeeTimer | null = null;
  private cheatsState: CheatSnapshot = { loaded: 0, infinite: false, dumb: false, used: false };

  constructor(deps: YahtzeeEngineDeps) {
    this.deps = deps;
  }

  get state(): YahtzeeState | null {
    return this.current;
  }

  get cheats(): CheatSnapshot {
    return { ...this.cheatsState };
  }

  get cheated(): boolean {
    const cheats = this.cheatsState;
    return cheats.used || cheats.loaded > 0 || cheats.infinite || cheats.dumb;
  }

  /** Loads a level without publishing (safe inside a session constructor). */
  load(level: YahtzeeLevel, rng: Rng): void {
    this.cancelBot();
    this.rng = rng;
    const first: Seat = this.rng.int(2) === 1 ? 1 : 0;
    this.current = {
      status: "playing",
      round: 1,
      first,
      turn: first,
      dice: [0, 0, 0, 0, 0],
      held: [false, false, false, false, false],
      rolls: 0,
      scores: [{}, {}],
      bonuses: [Math.max(0, level.startBonus), 0],
      rollId: 0,
      lastRoll: null,
      lastScore: null,
      result: null,
      msg: `Level ${level.id} target ${level.target}. Coin toss \u2014 ${seatName(first, level)} goes first.`,
      level,
    };
  }

  /** Announces the loaded level and starts the flow. */
  begin(): void {
    if (!this.current) return;
    this.publish();
  }

  dispose(): void {
    this.cancelBot();
  }

  /* --------------------------------- actions ------------------------------ */

  action(action: YahtzeeAction, seat: Seat): void {
    const state = this.current;
    if (!state || state.status !== "playing") return;
    if (seat !== state.turn) return;

    switch (action.type) {
      case "roll": {
        const unlimited = seat === 0 && this.cheatsState.infinite;
        if (state.rolls >= MAX_ROLLS && !unlimited) return;
        const idx: number[] = [];
        for (let index = 0; index < 5; index += 1) {
          if (!state.held[index]) idx.push(index);
        }
        if (idx.length === 0) return;
        const loaded = seat === 0 && this.cheatsState.loaded > 0 ? this.cheatsState.loaded : 0;
        for (const index of idx) state.dice[index] = loaded || rollDie(this.rng);
        state.rolls += 1;
        state.rollId += 1;
        state.lastRoll = { id: state.rollId, idx };
        state.msg =
          seat === 1
            ? "Bot rolls the dice."
            : state.rolls >= MAX_ROLLS && !unlimited
              ? "No rolls left \u2014 pick a category to score."
              : `Roll ${state.rolls}${unlimited ? " (unlimited)" : " of 3"} \u2014 hold dice, roll again, or score.`;
        this.publish();
        return;
      }
      case "hold": {
        if (state.rolls < 1) return;
        const index = action.i;
        if (!(index >= 0 && index < 5)) return;
        state.held[index] = !state.held[index];
        this.publish();
        return;
      }
      case "holdSet": {
        if (state.rolls < 1 || action.mask.length !== 5) return;
        state.held = action.mask.map(Boolean);
        this.publish();
        return;
      }
      case "score": {
        if (state.rolls < 1) return;
        const scores = state.scores[seat];
        const cats = legalCats(scores, state.dice);
        if (!cats.includes(action.cat)) return;
        const pts = scoreFor(action.cat, state.dice, scores);
        const bonus = yahtzeeBonusFor(scores, state.dice);
        scores[action.cat] = pts;
        state.bonuses[seat] += bonus;
        state.lastScore = { seat, cat: action.cat, pts, bonus };
        state.msg = `${seatName(seat, state.level)} scored ${pts} in ${LABEL[action.cat]}${
          bonus > 0 ? ` (+${YAHTZEE_BONUS} Yahtzee bonus!)` : ""
        }.`;
        this.advance(seat);
        this.publish();
        return;
      }
      default:
        return;
    }
  }

  /** Player-only convenience actions used by the touch pad and cheats. */
  toggleHold(index: number): void {
    this.action({ type: "hold", i: index }, 0);
  }

  holdAll(value: boolean): void {
    this.action({ type: "holdSet", mask: [value, value, value, value, value] }, 0);
  }

  scoreBest(): void {
    const state = this.current;
    if (!state || state.status !== "playing" || state.turn !== 0 || state.rolls < 1) return;
    const cats = legalCats(state.scores[0], state.dice);
    const best = bestCategory(state.dice, cats, state.scores[0]);
    if (best.cat) this.action({ type: "score", cat: best.cat }, 0);
  }

  legalForPlayer(): CategoryId[] {
    const state = this.current;
    return state ? legalCategories(state, 0) : [];
  }

  legalForSeat(seat: Seat): CategoryId[] {
    const state = this.current;
    return state ? legalCategories(state, seat) : [];
  }

  setCheat(kind: "loaded" | "infinite" | "dumb" | "off", value = 0): void {
    const cheats = this.cheatsState;
    if (kind === "off") {
      cheats.loaded = 0;
      cheats.infinite = false;
      cheats.dumb = false;
    } else if (kind === "loaded") {
      const face = Math.floor(value);
      cheats.loaded = face >= 1 && face <= 6 ? face : 0;
      if (cheats.loaded > 0) cheats.used = true;
    } else if (kind === "infinite") {
      cheats.infinite = !cheats.infinite;
      if (cheats.infinite) cheats.used = true;
    } else if (kind === "dumb") {
      cheats.dumb = !cheats.dumb;
      if (cheats.dumb) cheats.used = true;
    }
    this.publish();
  }

  editDie(index: number, delta: number): void {
    const state = this.current;
    if (!state || state.status !== "playing" || state.turn !== 0) return;
    if (!(index >= 0 && index < 5)) return;
    state.dice[index] = Math.min(6, Math.max(1, (state.dice[index] ?? 1) + delta));
    state.rolls = Math.max(1, state.rolls);
    this.cheatsState.used = true;
    this.publish();
  }

  instantYahtzee(): void {
    const state = this.current;
    if (!state || state.status !== "playing" || state.turn !== 0) return;
    state.dice = [6, 6, 6, 6, 6];
    state.rolls = Math.max(1, state.rolls);
    this.cheatsState.used = true;
    this.publish();
  }

  hint(): YahtzeeHint | null {
    const state = this.current;
    if (!state || state.status !== "playing" || state.turn !== 0) return null;
    if (state.rolls === 0) {
      return { cat: null, pts: 0, keep: [false, false, false, false, false], message: "Hint: roll all five dice to open your turn." };
    }
    const cats = legalCats(state.scores[0], state.dice);
    const best = bestCategory(state.dice, cats, state.scores[0]);
    if (!best.cat) return null;
    const keep = state.rolls < MAX_ROLLS ? keepMask(state.dice, best.cat) : [true, true, true, true, true];
    const kept = keep.filter(Boolean).length;
    const message =
      state.rolls < MAX_ROLLS
        ? `Hint: bank ${LABEL[best.cat]} for ${best.pts}, or keep ${kept} dice and reroll.`
        : `Hint: bank ${LABEL[best.cat]} for ${best.pts}.`;
    return { cat: best.cat, pts: best.pts, keep, message };
  }

  /* -------------------------------- internals ----------------------------- */

  private advance(seat: Seat): void {
    const state = this.current;
    if (!state) return;
    const rounds = Math.max(1, state.level.rounds || ROUNDS);
    const done = seat !== state.first && state.round >= rounds;
    if (done) {
      this.finishGame();
      return;
    }
    if (seat !== state.first) state.round += 1;
    state.turn = (seat === state.first ? 1 - seat : state.first) as Seat;
    state.dice = [0, 0, 0, 0, 0];
    state.held = [false, false, false, false, false];
    state.rolls = 0;
    state.msg = `${seatName(state.turn, state.level)} to play.`;
  }

  private finishGame(): void {
    const state = this.current;
    if (!state) return;
    state.status = "over";
    const a = grand(state.scores[0], state.bonuses[0]);
    const b = grand(state.scores[1], state.bonuses[1]);
    const winner: Seat | -1 = a > b ? 0 : b > a ? 1 : -1;
    const cleared = a >= state.level.target;
    state.result = {
      a,
      b,
      winner,
      target: state.level.target,
      cleared,
      levelId: state.level.id,
      endless: Boolean(state.level.endless),
    };
    state.msg = cleared
      ? `Level ${state.level.id} clear! ${a} / ${state.level.target}.`
      : `Level ${state.level.id} failed \u2014 ${a} / ${state.level.target}.`;
    this.deps.onLevelEnd?.({ ...state.result, cheated: this.cheated });
  }

  private publish(): void {
    this.deps.publish?.();
    this.scheduleBot();
  }

  private scheduleBot(): void {
    this.cancelBot();
    if (this.deps.isOnline?.()) return;
    const state = this.current;
    if (!state || state.status !== "playing" || state.turn !== 1) return;
    if (this.deps.isFrozen?.()) {
      this.botTimer = this.deps.later(250, () => {
        this.botTimer = null;
        this.scheduleBot();
      });
      return;
    }
    const delay = state.rolls === 0 ? 900 : 1050;
    this.botTimer = this.deps.later(delay, () => {
      this.botTimer = null;
      this.botStep();
    });
  }

  private cancelBot(): void {
    this.botTimer?.cancel();
    this.botTimer = null;
  }

  /** One legacy aiStep: roll, reroll holding the best plan, or bank a box. */
  private botStep(): void {
    const state = this.current;
    if (!state || state.status !== "playing" || state.turn !== 1) return;
    if (this.deps.isFrozen?.()) {
      this.scheduleBot();
      return;
    }
    if (state.rolls === 0) {
      this.action({ type: "roll" }, 1);
      return;
    }
    const scores = state.scores[1];
    const cats = legalCats(scores, state.dice);
    if (cats.length === 0) return;
    const blunder = this.cheatsState.dumb ? 1 : state.level.bot.blunder;
    const skill = this.cheatsState.dumb ? 0 : state.level.bot.skill;
    if (this.cheatsState.dumb || this.rng.next() < blunder) {
      if (state.rolls < MAX_ROLLS && this.rng.next() < 0.5) {
        this.action({ type: "roll" }, 1);
        return;
      }
      const worst = worstCategory(state.dice, cats, scores).cat ?? cats[0] ?? "chance";
      this.action({ type: "score", cat: worst }, 1);
      return;
    }
    const best = bestCategory(state.dice, cats, scores);
    const cat = best.cat ?? cats[0] ?? "chance";
    const threshold = 40 - Math.floor((1 - skill) * 10);
    if (state.rolls >= MAX_ROLLS || best.pts >= threshold) {
      this.action({ type: "score", cat }, 1);
      return;
    }
    const mask = keepMask(state.dice, cat);
    if (mask.every(Boolean)) {
      this.action({ type: "score", cat }, 1);
      return;
    }
    if (skill < 0.4 && this.rng.next() > skill) {
      const simple = mask.map((keep, index) => keep && ((state.dice[index] ?? 0) >= 4 || this.rng.next() < skill + 0.3));
      this.botTurn(simple.some(Boolean) ? simple : mask, cat);
      return;
    }
    this.botTurn(mask, cat);
  }

  /** Bot sets its holds and rolls the rest in one legacy aiTurn action. */
  private botTurn(mask: boolean[], chase: CategoryId): void {
    const state = this.current;
    if (!state || state.rolls < 1 || state.rolls >= MAX_ROLLS) return;
    state.held = mask.map(Boolean);
    const idx: number[] = [];
    for (let index = 0; index < 5; index += 1) {
      if (!state.held[index]) idx.push(index);
    }
    if (idx.length === 0) return;
    for (const index of idx) state.dice[index] = rollDie(this.rng);
    state.rolls += 1;
    state.rollId += 1;
    state.lastRoll = { id: state.rollId, idx };
    const kept = state.held.filter(Boolean).length;
    state.msg = `Bot holds ${kept} ${kept === 1 ? "die" : "dice"}, chasing ${LABEL[chase]}\u2026`;
    this.publish();
  }
}

export type YahtzeeAction =
  | { type: "roll" }
  | { type: "hold"; i: number }
  | { type: "holdSet"; mask: boolean[] }
  | { type: "score"; cat: CategoryId };

/*
 * Pure Farkle rules. No Phaser, no DOM: scoring, seeded dice, the greedy bot
 * and the two-seat turn engine are reused by the scene, the campaign
 * validator and unit tests.
 *
 * Ported from the legacy DOM version (Gaming/farkle.js) with the same
 * scoring table, farkle penalties, hot-dice rule and bot heuristics.
 */
export type Seat = 0 | 1;
export type FarklePhase = "roll" | "select" | "farkle" | "banked" | "over";
export type CheatKind = "turn500" | "score1000" | "lucky" | "straight" | "win";
export type BotPlan = "roll" | "bank";

export interface Rng {
  next(): number;
  int(max: number): number;
}

/** Legacy mulberry32: deterministic and shared with the endless generator. */
export function mulberry32(seed: number): () => number {
  let t = (seed >>> 0) || 1;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeRng(seed: number): Rng {
  const rand = mulberry32(seed);
  return {
    next: () => rand(),
    int: (max) => Math.floor(rand() * max),
  };
}

export const DEFAULT_TARGET = 10000;
export const DEFAULT_FARKLE_LIMIT = 3;
export const DEFAULT_FARKLE_PENALTY = 1000;
export const STRAIGHT_PTS = 1500;
export const PAIRS_PTS = 1500;
export const TWO_TRIPLETS_PTS = 2500;

/** Chance a fresh roll of n dice has no scoring combo (legacy table). */
export const FARKLE_RISK: Readonly<Record<number, number>> = {
  1: 0.67,
  2: 0.44,
  3: 0.28,
  4: 0.13,
  5: 0.08,
  6: 0.02,
};

export function formatNumber(value: number): string {
  return Math.round(value).toLocaleString("en-US");
}

export function seatName(seat: Seat): string {
  return seat === 0 ? "You" : "Rival";
}

export function otherSeat(seat: Seat): Seat {
  return seat === 0 ? 1 : 0;
}

export function rollDice(count: number, rng: Rng): number[] {
  const dice: number[] = [];
  for (let index = 0; index < count; index += 1) dice.push(1 + rng.int(6));
  return dice;
}

/** Counts per face (index 1-6); null when a die is out of range. */
export function tally(dice: readonly number[]): number[] | null {
  const counts = [0, 0, 0, 0, 0, 0, 0];
  for (const value of dice) {
    if (!Number.isInteger(value) || value < 1 || value > 6) return null;
    counts[value] = (counts[value] ?? 0) + 1;
  }
  return counts;
}

export function tripleVal(face: number): number {
  return face === 1 ? 1000 : face * 100;
}

/** 4-kind x2, 5-kind x4, 6-kind x8. */
export function oakMult(kind: number): number {
  return 2 ** (kind - 3);
}

const scoreMemo = new Map<string, number>();

/** Best score using EVERY die in counts; -1 when they cannot all score. */
export function bestScore(counts: number[]): number {
  const key = counts.join("");
  const hit = scoreMemo.get(key);
  if (hit !== undefined) return hit;

  let total = 0;
  for (let face = 1; face <= 6; face += 1) total += counts[face] ?? 0;

  let best = -1;
  if (total === 0) {
    best = 0;
  } else {
    if ((counts[1] ?? 0) > 0) {
      counts[1] = (counts[1] ?? 0) - 1;
      const score = bestScore(counts);
      counts[1] = (counts[1] ?? 0) + 1;
      if (score >= 0 && 100 + score > best) best = 100 + score;
    }
    if ((counts[5] ?? 0) > 0) {
      counts[5] = (counts[5] ?? 0) - 1;
      const score = bestScore(counts);
      counts[5] = (counts[5] ?? 0) + 1;
      if (score >= 0 && 50 + score > best) best = 50 + score;
    }
    for (let face = 1; face <= 6; face += 1) {
      const available = counts[face] ?? 0;
      if (available < 3) continue;
      for (let kind = 3; kind <= available; kind += 1) {
        counts[face] = available - kind;
        const score = bestScore(counts);
        counts[face] = available;
        if (score >= 0) {
          const points = tripleVal(face) * oakMult(kind) + score;
          if (points > best) best = points;
        }
      }
    }
    if (total === 6) {
      let straight = true;
      let allPairs = true;
      let triplets = 0;
      for (let face = 1; face <= 6; face += 1) {
        const count = counts[face] ?? 0;
        if (count !== 1) straight = false;
        if (count % 2 !== 0) allPairs = false;
        if (count === 3) triplets += 1;
      }
      if (straight && best < STRAIGHT_PTS) best = STRAIGHT_PTS;
      if (allPairs && best < PAIRS_PTS) best = PAIRS_PTS; // incl. 4-of-a-kind + pair
      if (triplets === 2 && best < TWO_TRIPLETS_PTS) best = TWO_TRIPLETS_PTS;
    }
  }

  scoreMemo.set(key, best);
  return best;
}

/** Points for the selected subset; 0 when the selection is not valid. */
export function selectionScore(dice: readonly number[], sel: readonly number[]): number {
  if (dice.length === 0 || sel.length === 0) return 0;
  if (!tally(dice)) return 0;
  const counts = [0, 0, 0, 0, 0, 0, 0];
  for (const index of sel) {
    if (!Number.isInteger(index) || index < 0 || index >= dice.length) return 0;
    const face = dice[index];
    if (face === undefined) return 0;
    counts[face] = (counts[face] ?? 0) + 1;
  }
  const score = bestScore(counts);
  return score > 0 ? score : 0;
}

/** Any scoring die or combo present? (farkle detection) */
export function hasAnyScore(dice: readonly number[]): boolean {
  const counts = tally(dice);
  if (!counts) return false;
  if ((counts[1] ?? 0) > 0 || (counts[5] ?? 0) > 0) return true;
  for (let face = 1; face <= 6; face += 1) if ((counts[face] ?? 0) >= 3) return true;
  if (dice.length === 6) {
    let straight = true;
    let allPairs = true;
    for (let face = 1; face <= 6; face += 1) {
      const count = counts[face] ?? 0;
      if (count !== 1) straight = false;
      if (count % 2 !== 0) allPairs = false;
    }
    if (straight || allPairs) return true;
  }
  return false;
}

/** Cheat: a roll that is guaranteed to contain something scoring. */
export function luckyRoll(count: number, rng: Rng): number[] {
  let dice = rollDice(count, rng);
  for (let attempt = 0; attempt < 80 && !hasAnyScore(dice); attempt += 1) {
    dice = rollDice(count, rng);
  }
  return dice;
}

/** Dice the bot sets aside: one clean combo, else combos + all 1s and 5s. */
export function aiKeepDice(dice: readonly number[]): number[] {
  const all = dice.map((_, index) => index);
  if (selectionScore(dice, all) >= 300) return all;

  const counts = tally(dice);
  if (!counts) return [];

  const keep: number[] = [];
  for (let face = 1; face <= 6; face += 1) {
    if ((counts[face] ?? 0) >= 3) {
      dice.forEach((value, index) => {
        if (value === face) keep.push(index);
      });
    }
  }
  dice.forEach((value, index) => {
    if ((value === 1 || value === 5) && !keep.includes(index)) keep.push(index);
  });
  return keep.sort((a, b) => a - b);
}

export interface BotContext {
  turn: Seat;
  turnPts: number;
  dice: readonly number[];
  target: number;
  ai: number;
  totals: readonly [number, number];
  targetBy: Seat | null;
  maxTurns: number;
  turnsUsed: number;
}

/** Bot decision: bank the turn pot or roll again (legacy heuristic). */
export function botPlan(st: BotContext): BotPlan {
  const me = st.turn;
  const opp = otherSeat(me);
  const tp = st.turnPts;
  const diceCount = st.dice.length;
  const target = st.target || DEFAULT_TARGET;
  const ai = typeof st.ai === "number" ? st.ai : 0.5;
  if ((st.totals[me] ?? 0) + tp >= target) return "bank";
  if (st.targetBy === opp) {
    /* final turn: nothing to lose, must overtake the leader */
    return (st.totals[me] ?? 0) + tp > (st.totals[opp] ?? 0) ? "bank" : "roll";
  }
  // turn-limit pressure: if turns are low, play more aggressively when behind
  const turnsLeft = st.maxTurns > 0 ? Math.max(0, st.maxTurns - (st.turnsUsed | 0)) : null;
  if (turnsLeft !== null && turnsLeft <= 4) {
    const behind = (st.totals[opp] ?? 0) - ((st.totals[me] ?? 0) + tp);
    if (behind > 0 && tp < 350 && diceCount >= 3) return "roll";
    if (tp >= 200) return "bank";
  }
  if (diceCount === 0) return "roll"; // hot dice
  const risk = FARKLE_RISK[diceCount] ?? 0.3;
  // higher ai = slightly more willing to bank smartly / protect a lead
  const bankThreshold = Math.max(200, Math.round(risk * 900 * (0.85 + (1 - ai) * 0.3)));
  if (tp >= bankThreshold) return "bank";
  if (tp >= 200 && diceCount <= 2) return "bank";
  // when far behind, take a bit more risk
  const deficit = (st.totals[opp] ?? 0) - (st.totals[me] ?? 0);
  if (deficit > 1500 && tp < 400 && diceCount >= 3) return "roll";
  return "roll";
}

/* ------------------------------ level shape ------------------------------ */

/** Plain, serialisable level payload (campaign levels.ts owns the data). */
export interface FarkleLevel {
  num: number;
  name: string;
  target: number;
  startP: number;
  startR: number;
  maxTurns: number;
  seed: number;
  farkleLimit: number;
  farklePenalty: number;
  ai: number;
  endless?: boolean;
}

export interface ScoreCombo {
  faces: readonly number[];
  label: string;
  points: number;
}

/** Scoring guide shown beside the table (legacy COMBOS). */
export const SCORING_COMBOS: readonly ScoreCombo[] = [
  { faces: [1], label: "Single 1", points: 100 },
  { faces: [5], label: "Single 5", points: 50 },
  { faces: [1, 1, 1], label: "Three 1s", points: 1000 },
  { faces: [2, 2, 2], label: "Three 2s", points: 200 },
  { faces: [3, 3, 3], label: "Three 3s", points: 300 },
  { faces: [4, 4, 4], label: "Three 4s", points: 400 },
  { faces: [5, 5, 5], label: "Three 5s", points: 500 },
  { faces: [6, 6, 6], label: "Three 6s", points: 600 },
  { faces: [1, 2, 3], label: "Straight", points: 1500 },
  { faces: [2, 2, 3], label: "3 pairs", points: 1500 },
  { faces: [1, 1, 6], label: "2 triplets", points: 2500 },
];

/* -------------------------------- engine -------------------------------- */

export interface FarkleState {
  phase: FarklePhase;
  turn: Seat;
  totals: [number, number];
  turnPts: number;
  dice: number[];
  sel: number[];
  rollSeq: number;
  streak: [number, number];
  lucky: [boolean, boolean];
  targetBy: Seat | null;
  winner: Seat | -1 | null;
  note: string;
  level: FarkleLevel;
  turnsUsed: number;
  cleared: boolean;
  failReason: string;
}

export interface FarkleOutcome {
  level: number;
  cleared: boolean;
  cheated: boolean;
  winner: Seat | -1;
  playerScore: number;
  rivalScore: number;
}

export type FarkleAction =
  | { type: "toggle"; index: number }
  | { type: "roll" }
  | { type: "bank" }
  | { type: "cheat"; kind: CheatKind };

export interface FarkleTimer {
  cancel(): void;
}

export type FarkleLater = (ms: number, fn: () => void) => FarkleTimer;

export interface FarkleEngineDeps {
  later: FarkleLater;
  publish?: () => void;
  onLevelEnd?: (outcome: FarkleOutcome) => void;
  /** Dialog/pause guard: scheduled bot steps wait instead of running. */
  isFrozen?: () => boolean;
  /** Private room: both seats are humans, so never drive the bot. */
  isOnline?: () => boolean;
}

export interface FarkleHint {
  keep: number[];
  message: string;
}

/**
 * Host-authoritative Farkle duel (you vs the rival bot). `load` prepares a
 * level silently, `begin` publishes it; the injected scheduler drives the bot
 * and the between-turn pauses so the scene can render every intermediate
 * state.
 */
export class FarkleEngine {
  private current: FarkleState | null = null;
  private rng: Rng = makeRng(1);
  private readonly deps: FarkleEngineDeps;
  private flowTimer: FarkleTimer | null = null;
  private botKeptFor = -1;
  private cheated = false;

  constructor(deps: FarkleEngineDeps) {
    this.deps = deps;
  }

  get state(): FarkleState | null {
    return this.current;
  }

  /** Loads a level without publishing (safe inside a session constructor). */
  load(level: FarkleLevel, rng: Rng): void {
    this.cancelFlow();
    this.rng = rng;
    this.botKeptFor = -1;
    this.cheated = false;
    this.current = {
      phase: "roll",
      turn: this.rng.next() < 0.5 ? 0 : 1,
      totals: [level.startP || 0, level.startR || 0],
      turnPts: 0,
      dice: [],
      sel: [],
      rollSeq: 0,
      streak: [0, 0],
      lucky: [false, false],
      targetBy: null,
      winner: null,
      note: "",
      level,
      turnsUsed: 0,
      cleared: false,
      failReason: "",
    };
  }

  /** Announces the loaded level and starts the flow. */
  begin(): void {
    const S = this.current;
    if (!S) return;
    const left = this.turnsLeft();
    const leftTxt = left === null ? "" : ` \u00b7 ${left} turns`;
    S.note =
      `Level ${S.level.num}: ${S.level.name}. Target ${formatNumber(S.level.target)}` +
      `${leftTxt}. ${seatName(S.turn)} rolls first.`;
    this.publish();
  }

  dispose(): void {
    this.cancelFlow();
  }

  turnsLeft(): number | null {
    const S = this.current;
    if (!S || !S.level.maxTurns) return null;
    return Math.max(0, S.level.maxTurns - S.turnsUsed);
  }

  selectedScore(): number {
    const S = this.current;
    return S ? selectionScore(S.dice, S.sel) : 0;
  }

  action(action: FarkleAction, seat: Seat): void {
    const S = this.current;
    if (!S || S.phase === "over") return;

    if (action.type === "toggle") {
      if (seat !== S.turn || S.phase !== "select") return;
      const index = action.index | 0;
      if (index < 0 || index >= S.dice.length) return;
      const at = S.sel.indexOf(index);
      if (at >= 0) {
        S.sel.splice(at, 1);
      } else {
        const trial = [...S.sel, index];
        if (selectionScore(S.dice, trial) <= 0) return;
        S.sel = trial;
      }
      this.publish();
      return;
    }

    if (action.type === "roll") {
      if (seat !== S.turn) return;
      if (S.phase === "roll") {
        this.doRoll(seat, 6, false);
        return;
      }
      if (S.phase === "select") {
        if (!S.sel.length) return;
        const points = selectionScore(S.dice, S.sel);
        if (points <= 0) return;
        S.turnPts += points;
        const remaining = S.dice.filter((_, index) => !S.sel.includes(index)).length;
        this.doRoll(seat, remaining || 6, remaining === 0);
      }
      return;
    }

    if (action.type === "bank") {
      if (seat !== S.turn || S.phase !== "select" || !S.sel.length) return;
      const points = selectionScore(S.dice, S.sel);
      if (points <= 0) return;
      const banked = S.turnPts + points;
      S.totals[seat] += banked;
      S.turnPts = 0;
      S.sel = [];
      S.streak[seat] = 0;
      if (S.targetBy === null && S.totals[seat] >= S.level.target) S.targetBy = seat;
      S.phase = "banked";
      S.note = `${seatName(seat)} banked ${formatNumber(banked)}.`;
      this.publish();
      return;
    }

    const kind = action.kind;
    const myTurn = seat === S.turn;
    const usable = S.phase === "roll" || S.phase === "select";
    if (kind === "turn500" && myTurn && usable) {
      S.turnPts += 500;
      S.note = `${seatName(seat)}: +500 turn pot.`;
    } else if (kind === "score1000") {
      S.totals[seat] += 1000;
      S.note = `${seatName(seat)}: +1,000 score.`;
    } else if (kind === "lucky") {
      S.lucky[seat] = true;
      S.note = `${seatName(seat)} armed lucky dice.`;
    } else if (kind === "straight" && myTurn && usable) {
      S.dice = [1, 2, 3, 4, 5, 6];
      S.sel = [];
      S.rollSeq += 1;
      S.phase = "select";
      S.note = `${seatName(seat)} served a straight.`;
    } else if (kind === "win") {
      const target = S.level.target;
      S.totals[seat] = Math.max(target, S.totals[otherSeat(seat)] + 1);
      this.cheated = true;
      this.finish(seat);
      this.publish();
      return;
    } else {
      return;
    }
    this.cheated = true;
    this.publish();
  }

  /** Highlights the dice the bot would keep and suggests the next step. */
  hint(): FarkleHint | null {
    const S = this.current;
    if (!S || S.phase === "over" || S.turn !== 0) return null;
    if (S.phase === "select") {
      const keep = aiKeepDice(S.dice);
      const points = selectionScore(S.dice, keep);
      return {
        keep,
        message: `Hint: keep ${keep.length} dice for ${formatNumber(points)} - bank or roll the rest.`,
      };
    }
    if (S.phase === "roll") return { keep: [], message: "Hint: roll all six dice to open the turn." };
    return null;
  }

  /* ------------------------------- internals ------------------------------- */

  private doRoll(seat: Seat, count: number, hot: boolean): void {
    const S = this.current;
    if (!S) return;
    const dice = S.lucky[seat] ? luckyRoll(count, this.rng) : rollDice(count, this.rng);
    S.lucky[seat] = false;
    S.dice = dice;
    S.sel = [];
    S.rollSeq += 1;

    if (hasAnyScore(dice)) {
      S.phase = "select";
      S.note = hot ? "Hot dice! All six roll again." : `${seatName(seat)}: select scoring dice.`;
    } else {
      const lost = S.turnPts;
      S.turnPts = 0;
      S.streak[seat] += 1;
      let extra = "";
      const limit = S.level.farkleLimit || DEFAULT_FARKLE_LIMIT;
      const penalty = S.level.farklePenalty || DEFAULT_FARKLE_PENALTY;
      if (S.streak[seat] >= limit) {
        S.totals[seat] -= penalty;
        S.streak[seat] = 0;
        extra = ` ${limit} farkles in a row: -${formatNumber(penalty)}.`;
      }
      S.phase = "farkle";
      S.note = `${seatName(seat)} FARKLED - lost ${formatNumber(lost)}.${extra}`;
    }
    this.publish();
  }

  private endTurn(): void {
    const S = this.current;
    if (!S || S.phase === "over") return;
    S.turnsUsed += 1;

    /* the final turn (opponent of the target-reacher) just ended */
    if (S.targetBy !== null && S.turn !== S.targetBy) {
      this.finish(null);
      this.publish();
      return;
    }

    // Turn limit reached: compare scores (a tie is not a clear).
    if (S.level.maxTurns > 0 && S.turnsUsed >= S.level.maxTurns) {
      const player = S.totals[0];
      const rival = S.totals[1];
      if (player === rival) this.finish(-1, "Turn limit reached.");
      else this.finish(player > rival ? 0 : 1, "Turn limit reached.");
      this.publish();
      return;
    }

    S.turn = otherSeat(S.turn);
    S.turnPts = 0;
    S.dice = [];
    S.sel = [];
    S.phase = "roll";
    this.botKeptFor = -1;
    const left = this.turnsLeft();
    const leftTxt = left === null ? "" : ` (${left} turns left)`;
    S.note =
      S.targetBy !== null
        ? `Final turn: ${seatName(S.turn)} must beat ${formatNumber(S.totals[S.targetBy])}.${leftTxt}`
        : `${seatName(S.turn)} to roll.${leftTxt}`;
    this.publish();
  }

  private finish(winner: Seat | -1 | null, reason = ""): void {
    const S = this.current;
    if (!S) return;
    const resolved: Seat | -1 =
      winner === null
        ? S.totals[0] === S.totals[1]
          ? -1
          : S.totals[0] > S.totals[1]
            ? 0
            : 1
        : winner;
    S.winner = resolved;
    S.phase = "over";
    S.sel = [];
    S.failReason = reason;
    S.cleared = resolved === 0;
    if (S.cleared) {
      S.note = `Level ${S.level.num} clear! You win.`;
    } else if (resolved === -1) {
      S.note = reason ? `Draw. ${reason}` : "Draw!";
    } else {
      S.note = `${reason ? `${reason} ` : ""}Rival wins.`;
    }
    this.deps.onLevelEnd?.({
      level: S.level.num,
      cleared: S.cleared,
      cheated: this.cheated,
      winner: resolved,
      playerScore: S.totals[0],
      rivalScore: S.totals[1],
    });
  }

  private botKeep(): void {
    const S = this.current;
    if (!S || S.turn !== 1 || S.phase !== "select") return;
    const keep = aiKeepDice(S.dice);
    const points = selectionScore(S.dice, keep);
    S.sel = keep;
    this.botKeptFor = S.rollSeq;
    S.note = `Rival keeps ${keep.length} dice (+${formatNumber(points)}).`;
    this.publish();
  }

  private botMove(): void {
    const S = this.current;
    if (!S || S.turn !== 1 || S.phase !== "select") return;
    this.action({ type: botPlan(this.botContext(S)) }, 1);
  }

  private botContext(S: FarkleState): BotContext {
    return {
      turn: S.turn,
      turnPts: S.turnPts,
      dice: S.dice,
      target: S.level.target,
      ai: S.level.ai,
      totals: S.totals,
      targetBy: S.targetBy,
      maxTurns: S.level.maxTurns,
      turnsUsed: S.turnsUsed,
    };
  }

  private publish(): void {
    this.deps.publish?.();
    this.scheduleFlow();
  }

  private scheduleFlow(): void {
    this.cancelFlow();
    const S = this.current;
    if (!S || S.phase === "over") return;

    if (S.phase === "farkle") {
      this.flowTimer = this.later(1400, () => {
        this.flowTimer = null;
        this.endTurn();
      });
      return;
    }
    if (S.phase === "banked") {
      this.flowTimer = this.later(1000, () => {
        this.flowTimer = null;
        this.endTurn();
      });
      return;
    }
    if (this.deps.isOnline?.()) return;
    if (S.turn !== 1) return;

    if (S.phase === "roll") {
      this.flowTimer = this.later(800, () => {
        this.flowTimer = null;
        this.action({ type: "roll" }, 1);
      });
    } else if (S.phase === "select") {
      if (this.botKeptFor !== S.rollSeq) {
        this.flowTimer = this.later(850, () => {
          this.flowTimer = null;
          this.botKeep();
        });
      } else {
        this.flowTimer = this.later(700, () => {
          this.flowTimer = null;
          this.botMove();
        });
      }
    }
  }

  /** Schedules a step, re-queueing it while a dialog or the pause overlay is open. */
  private later(ms: number, fn: () => void): FarkleTimer {
    let current: FarkleTimer | null = null;
    const handle: FarkleTimer = {
      cancel: () => {
        current?.cancel();
        current = null;
      },
    };
    const run = (): void => {
      current = null;
      if (this.deps.isFrozen?.()) {
        current = this.later(250, fn);
        return;
      }
      fn();
    };
    current = this.deps.later(ms, run);
    return handle;
  }

  private cancelFlow(): void {
    this.flowTimer?.cancel();
    this.flowTimer = null;
  }
}

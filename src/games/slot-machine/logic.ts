/*
 * Slot Machine rules, paytable, duel state machine and level simulation,
 * ported from Gaming/slot-machine.js. No Phaser, DOM or timers here: the
 * scene injects its own RNG/timers so the same rules run headlessly in tests
 * and the campaign validator.
 *
 * Legacy rules kept: 3 weighted reels, the exact paytable, bets 5/10/25, a
 * coin toss decides who acts first, seats are swapped every round, reaching
 * the level target wins instantly, going below the minimum bet busts, and when
 * both seats run out of spins the credits are compared (a draw is possible).
 */

export type RandomFn = () => number;

export type SymbolId = "cherry" | "lemon" | "bell" | "star" | "diamond" | "seven";

export interface SymbolDef {
  id: SymbolId;
  /** Per-reel weight; each reel is biased differently so triples stay rare. */
  weights: readonly [number, number, number];
}

export const SYMBOLS: readonly SymbolDef[] = [
  { id: "cherry", weights: [3, 2, 2] },
  { id: "lemon", weights: [6, 2, 2] },
  { id: "bell", weights: [2, 6, 2] },
  { id: "star", weights: [2, 2, 6] },
  { id: "diamond", weights: [2, 2, 2] },
  { id: "seven", weights: [1, 1, 1] },
];

/** Extra weight per symbol while the lucky-reels cheat is on. */
export const LUCKY_BOOST: Readonly<Record<SymbolId, number>> = {
  cherry: 2,
  lemon: 1,
  bell: 2,
  star: 2,
  diamond: 4,
  seven: 6,
};

export const PAYTABLE = {
  seven3: 100,
  diamond3: 50,
  bell3: 25,
  star3: 15,
  lemon3: 10,
  cherry3: 8,
  seven2: 4,
  cherry2: 2,
  cherry1: 1,
} as const;

export type PayKey = keyof typeof PAYTABLE;

const TRIPLE_PAY: Readonly<Record<SymbolId, number>> = {
  seven: PAYTABLE.seven3,
  diamond: PAYTABLE.diamond3,
  bell: PAYTABLE.bell3,
  star: PAYTABLE.star3,
  lemon: PAYTABLE.lemon3,
  cherry: PAYTABLE.cherry3,
};

export const BET_VALUES = [5, 10, 25] as const;
export type BetValue = (typeof BET_VALUES)[number];
export const MIN_BET = 5;
export const MAX_BET = 25;

/** Reel stop times in seconds (normal / turbo), legacy values. */
export const REEL_DUR = [1.15, 1.85, 2.55] as const;
export const TURBO_DUR = [0.3, 0.5, 0.7] as const;

/** mulberry32: the same seeded RNG the legacy game used. */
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

export function reelTotal(reel: number, lucky: boolean): number {
  let total = 0;
  for (const symbol of SYMBOLS) {
    const weight = symbol.weights[reel] ?? 0;
    total += weight * (lucky ? LUCKY_BOOST[symbol.id] : 1);
  }
  return total;
}

export function weightedSym(reel: number, rng: RandomFn = Math.random, lucky = false): SymbolId {
  let roll = rng() * reelTotal(reel, lucky);
  for (const symbol of SYMBOLS) {
    roll -= (symbol.weights[reel] ?? 0) * (lucky ? LUCKY_BOOST[symbol.id] : 1);
    if (roll < 0) return symbol.id;
  }
  return SYMBOLS[0]?.id ?? "cherry";
}

export type SpinSyms = [SymbolId, SymbolId, SymbolId];

export function spinReels(rng: RandomFn = Math.random, lucky = false): SpinSyms {
  return [weightedSym(0, rng, lucky), weightedSym(1, rng, lucky), weightedSym(2, rng, lucky)];
}

/** Multiplier for one 3-symbol combination (legacy paytable order). */
export function comboMult(syms: readonly SymbolId[]): number {
  const [a, b, c] = syms;
  if (a !== undefined && a === b && b === c) return TRIPLE_PAY[a];
  const count = (symbol: SymbolId): number => syms.filter((entry) => entry === symbol).length;
  if (count("seven") === 2) return PAYTABLE.seven2;
  if (count("cherry") === 2) return PAYTABLE.cherry2;
  if (count("cherry") === 1) return PAYTABLE.cherry1;
  return 0;
}

export function evaluate(syms: readonly SymbolId[], bet: number): number {
  return comboMult(syms) * bet;
}

/**
 * Exact return-to-player for the weighted reels (legacy computed ~98.9%).
 * Every symbol combo is enumerated with its exact probability.
 */
export function computeRtp(): number {
  const totals = [0, 1, 2].map((reel) => reelTotal(reel, false));
  let rtp = 0;
  for (const a of SYMBOLS) {
    for (const b of SYMBOLS) {
      for (const c of SYMBOLS) {
        const pa = (a.weights[0] ?? 0) / (totals[0] ?? 1);
        const pb = (b.weights[1] ?? 0) / (totals[1] ?? 1);
        const pc = (c.weights[2] ?? 0) / (totals[2] ?? 1);
        rtp += pa * pb * pc * comboMult([a.id, b.id, c.id]);
      }
    }
  }
  return rtp;
}

export const RTP = computeRtp();

/* --------------------------------- levels --------------------------------- */

/** Plain, serialisable campaign payload (levels 1-100 + generator 101+). */
export interface SlotLevelData {
  /** Starting bankroll for each seat. */
  start: number;
  /** Credits needed to win the level. */
  target: number;
  /** Spins per seat for the whole level. */
  spins: number;
  /** Scenario identity; drives the deterministic level simulation. */
  seed: number;
  /** Index into the presentation themes. */
  themeIndex: number;
  /** Machine marquee label. */
  marquee: string;
  /** Legacy Monte-Carlo clear estimate (percent), shown in the HUD. */
  rate: number;
}

/** A loaded level: campaign payload plus its 1-based number. */
export interface SlotLevel extends SlotLevelData {
  num: number;
  endless: boolean;
}

/* ------------------------------ duel state ------------------------------- */

export type SeatIndex = 0 | 1;

export interface SlotSeatState {
  credits: number;
  spinsLeft: number;
  bet: number;
  done: boolean;
  bust: boolean;
  best: number;
  lastWin: number;
}

export interface SlotCheats {
  free: boolean;
  lucky: boolean;
  force: SymbolId | null;
}

export type SlotCheatOp = "credits" | "free" | "lucky" | "force" | "win" | "reroll";

export interface SlotSpinRecord {
  seat: SeatIndex;
  syms: SpinSyms;
  bet: number;
  win: number;
  seq: number;
}

export type SlotPhase = "playing" | "over";

/** Fully serialisable round state (the legacy room payload shape). */
export interface SlotRoundState {
  v: 2;
  roundId: number;
  level: SlotLevel;
  /** Seats are reshuffled every round. */
  swap: boolean;
  firstSeat: SeatIndex;
  turn: SeatIndex;
  phase: SlotPhase;
  winner: SeatIndex | -1 | null;
  reason: string;
  seats: [SlotSeatState, SlotSeatState];
  spinSeq: number;
  last: SlotSpinRecord | null;
  cheats: SlotCheats;
  cheated: boolean;
}

export type SlotAction =
  | { type: "bet"; bet: number }
  | { type: "spin"; bet?: number }
  | { type: "cheat"; op: SlotCheatOp; sym?: SymbolId };

export function otherSeat(seat: SeatIndex): SeatIndex {
  return seat === 0 ? 1 : 0;
}

export function createSeat(level: SlotLevelData): SlotSeatState {
  return {
    credits: level.start,
    spinsLeft: level.spins,
    bet: 10,
    done: false,
    bust: false,
    best: 0,
    lastWin: 0,
  };
}

export interface NewRoundOptions {
  prev?: SlotRoundState | null;
  level: SlotLevel;
  random: RandomFn;
}

/** Fresh round: coin toss for the first turn and a random seat swap. */
export function newRound({ prev = null, level, random }: NewRoundOptions): SlotRoundState {
  const first: SeatIndex = random() < 0.5 ? 0 : 1;
  return {
    v: 2,
    roundId: (prev?.roundId ?? 0) + 1,
    level,
    swap: random() < 0.5,
    firstSeat: first,
    turn: first,
    phase: "playing",
    winner: null,
    reason: "",
    seats: [createSeat(level), createSeat(level)],
    spinSeq: prev?.spinSeq ?? 0,
    last: null,
    cheats: { free: false, lucky: false, force: null },
    cheated: prev?.cheated ?? false,
  };
}

/** Connection index (0 = human/host) mapped to the physical seat. */
export function seatOf(state: SlotRoundState, connection: SeatIndex): SeatIndex {
  if (!state.swap) return connection;
  return connection === 0 ? 1 : 0;
}

export function canAct(state: SlotRoundState, seat: SeatIndex): boolean {
  const player = state.seats[seat];
  return state.phase === "playing" && !player.done && !player.bust && player.credits >= MIN_BET;
}

export function affordableBets(credits: number): BetValue[] {
  return BET_VALUES.filter((value) => value <= credits);
}

function finish(state: SlotRoundState, winner: SeatIndex | -1, reason: string): void {
  state.phase = "over";
  state.winner = winner;
  state.reason = reason;
}

function afterSpin(state: SlotRoundState, seat: SeatIndex): void {
  const player = state.seats[seat];
  const level = state.level;
  const other = otherSeat(seat);
  if (player.credits >= level.target) {
    finish(state, seat, "target");
    return;
  }
  if (player.credits < MIN_BET) {
    player.bust = true;
    finish(state, other, "bust");
    return;
  }
  if (player.spinsLeft <= 0) player.done = true;
  if (player.bet > player.credits) {
    const affordable = affordableBets(player.credits);
    player.bet = affordable[affordable.length - 1] ?? MIN_BET;
  }
  if (!canAct(state, other) && !canAct(state, seat)) {
    const a = state.seats[0].credits;
    const b = state.seats[1].credits;
    finish(state, a === b ? -1 : a > b ? 0 : 1, "compare");
    return;
  }
  state.turn = canAct(state, other) ? other : seat;
}

/**
 * Applies one action in place and returns the state (legacy `applyToState`).
 * `actor` is the connection index: 0 = human/host, 1 = bot/guest. Cheats only
 * work for the human seat and never online.
 */
export function applyToState(
  state: SlotRoundState,
  action: SlotAction,
  actor: SeatIndex,
  random: RandomFn = Math.random,
  online = false,
): SlotRoundState {
  const seat = seatOf(state, actor);
  const mine = state.seats[seat];
  switch (action.type) {
    case "bet": {
      if (state.phase !== "playing") return state;
      const value = Math.trunc(action.bet);
      if (!(BET_VALUES as readonly number[]).includes(value) || value > mine.credits) return state;
      mine.bet = value;
      return state;
    }
    case "spin": {
      if (state.phase !== "playing" || state.turn !== seat || !canAct(state, seat)) return state;
      const human = !online && actor === 0;
      const affordable = affordableBets(mine.credits);
      const top = affordable[affordable.length - 1] ?? MIN_BET;
      const requested =
        action.bet !== undefined && (BET_VALUES as readonly number[]).includes(action.bet)
          ? action.bet
          : mine.bet;
      const bet = Math.min(requested, top);
      mine.bet = bet;

      let syms: SpinSyms;
      if (human && state.cheats.force) {
        const forced = state.cheats.force;
        syms = [forced, forced, forced];
        state.cheats.force = null;
        state.cheated = true;
      } else {
        syms = spinReels(random, human && state.cheats.lucky);
        if (human && state.cheats.lucky) state.cheated = true;
      }
      if (human && state.cheats.free) state.cheated = true;
      else mine.credits -= bet;
      mine.spinsLeft -= 1;

      const win = evaluate(syms, bet);
      mine.credits += win;
      mine.lastWin = win;
      if (win > mine.best) mine.best = win;

      state.spinSeq += 1;
      state.last = { seat, syms, bet, win, seq: state.spinSeq };
      afterSpin(state, seat);
      return state;
    }
    case "cheat": {
      if (online || actor !== 0 || state.phase !== "playing") return state;
      state.cheated = true;
      switch (action.op) {
        case "credits":
          mine.credits += 100;
          break;
        case "free":
          state.cheats.free = !state.cheats.free;
          break;
        case "lucky":
          state.cheats.lucky = !state.cheats.lucky;
          break;
        case "force":
          if (action.sym && SYMBOLS.some((symbol) => symbol.id === action.sym)) {
            state.cheats.force = action.sym;
          }
          break;
        case "win":
          mine.credits = Math.max(mine.credits, state.level.target);
          break;
        case "reroll":
          // Level data lives in levels.ts; the session reloads the round.
          break;
      }
      if (mine.credits >= state.level.target) finish(state, seat, "cheat");
      return state;
    }
  }
}

/** Simple legacy bot: bold when behind or low on spins, safe when ahead. */
export function botBet(state: SlotRoundState, seat: SeatIndex, random: RandomFn = Math.random): number {
  const player = state.seats[seat];
  const foe = state.seats[otherSeat(seat)];
  const level = state.level;
  const affordable = affordableBets(player.credits);
  if (affordable.length === 0) return MIN_BET;
  const top = affordable[affordable.length - 1] ?? MIN_BET;
  const gap = level.target - player.credits;
  let want = 10;
  if (player.spinsLeft <= 4 && gap > 0) want = 25;
  else if (foe.done || foe.bust) want = player.credits <= foe.credits ? 25 : 5;
  else if (gap <= 20) want = 5;
  else if (player.credits - foe.credits >= 40) want = 5;
  if (random() < 0.2) want = BET_VALUES[Math.floor(random() * BET_VALUES.length)] ?? 10;
  want = Math.min(want, top);
  return affordable.includes(want as BetValue) ? want : top;
}

/* ------------------------------- simulation ------------------------------ */

/**
 * Legacy Monte-Carlo clear rate: bet 10 normally, 25 in the last few spins,
 * stop when the target or the minimum bet is hit. Deterministic for a seed.
 */
export function simClearRate(
  start: number,
  target: number,
  spins: number,
  runs: number,
  rng: RandomFn,
): number {
  let wins = 0;
  for (let run = 0; run < runs; run += 1) {
    let credits = start;
    for (let spin = 0; spin < spins; spin += 1) {
      if (credits < MIN_BET) break;
      const want = spins - spin <= 4 && credits < target ? 25 : 10;
      let bet = 0;
      for (const value of BET_VALUES) if (value <= credits && value <= want) bet = value;
      if (!bet) break;
      credits -= bet;
      credits += evaluate(spinReels(rng, false), bet);
      if (credits >= target) {
        wins += 1;
        break;
      }
    }
  }
  return wins / runs;
}

/** Deterministic clear estimate for one campaign level (used by validation). */
export function simulateLevelRate(level: SlotLevelData, runs: number): number {
  return simClearRate(level.start, level.target, level.spins, runs, mulberry32(level.seed));
}

/* ---------------------------------- hint --------------------------------- */

/** Short bet advice for the human seat (the legacy hint line, upgraded). */
export function hintFor(state: SlotRoundState, seat: SeatIndex): string {
  if (state.phase !== "playing") return "Round over: continue from the result dialog.";
  const player = state.seats[seat];
  if (player.bust) return "This seat is bust.";
  if (player.done) return "No spins left: the credits decide the round.";
  if (state.turn !== seat) return "Wait for your turn.";
  const gap = state.level.target - player.credits;
  const spins = Math.max(1, player.spinsLeft);
  const perSpin = Math.ceil(Math.max(0, gap) / spins);
  const affordable = affordableBets(player.credits);
  const top = affordable[affordable.length - 1] ?? MIN_BET;
  if (gap <= 0) return "Target reached: one more spin seals it.";
  if (perSpin >= 100) return `Need ${gap} in ${spins} spins: max bet (${Math.min(25, top)}) is the only real shot.`;
  if (perSpin >= 25) return `Need ${gap} in ${spins} spins: bet 25 when you can afford it.`;
  if (perSpin >= 10) return `Need ${gap} in ${spins} spins: bet 10 keeps you alive.`;
  return `Only ${gap} to go: keep the bet small (5) and protect your credits.`;
}

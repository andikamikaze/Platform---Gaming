/*
 * Roulette rules, payouts, the headless duel table engine and the seeded
 * endless generator, ported from Gaming/roulette.js. European single-zero
 * wheel (37 pockets). No Phaser, DOM or timers of its own: the scene injects
 * `later` / `clearTimers` so the same engine also runs in tests and in the
 * campaign validator.
 *
 * Legacy behaviour kept: outside bets pay 1:1 (stake x2 returned), a single
 * number returns 35x the stake, zero beats every outside bet, seats and the
 * first turn are drawn from the level seed, the bot stakes ~15% of its
 * bankroll, and the level ends on target reached, a player going broke, or
 * both spin budgets running out (highest bankroll wins).
 */

export type RandomFn = () => number;

/* ------------------------------- wheel data ------------------------------ */

/** Clockwise pocket order of the European wheel. */
export const WHEEL_ORDER: readonly number[] = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5,
  24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
];

export const REDS: readonly number[] = [
  1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36,
];

export const POCKETS = 37;
/** Spin animation length before the round settles. */
export const SPIN_MS = 4300;

export type PocketColor = "red" | "black" | "green";

export function pocketColor(n: number): PocketColor {
  if (n === 0) return "green";
  return REDS.includes(n) ? "red" : "black";
}

/** Text/table colours shared by the scene. */
export const POCKET_COLORS: Readonly<Record<PocketColor, string>> = {
  red: "#dc2626",
  black: "#1f2937",
  green: "#059669",
};

export type OutsideBetId = "red" | "black" | "even" | "odd" | "low" | "high";

export interface OutsideBetDef {
  id: OutsideBetId;
  label: string;
  tone: "red" | "black" | "plain";
}

export const OUTSIDE_BETS: readonly OutsideBetDef[] = [
  { id: "red", label: "Red", tone: "red" },
  { id: "black", label: "Black", tone: "black" },
  { id: "even", label: "Even", tone: "plain" },
  { id: "odd", label: "Odd", tone: "plain" },
  { id: "low", label: "1-18", tone: "plain" },
  { id: "high", label: "19-36", tone: "plain" },
];

/* -------------------------------- betting ------------------------------- */

export type BetType = OutsideBetId | "number";

export interface Bet {
  type: BetType;
  /** Pocket number for number bets, -1 for outside bets. */
  num: number;
  amount: number;
}

export type Bets = Record<string, Bet>;

export interface BetHistoryEntry {
  spot: string;
  val: number;
}

/**
 * Amount returned for `betValue` on `betType` when the ball lands on `n`.
 * Outside wins return stake x2 (1:1), a number returns stake x35.
 */
export function payout(betType: string, betValue: number, n: number, betNum = -1): number {
  if (!Number.isFinite(n) || n < 0 || n > 36) return 0;
  const color = pocketColor(n);
  if (betType === "red") return color === "red" ? betValue * 2 : 0;
  if (betType === "black") return color === "black" ? betValue * 2 : 0;
  if (betType === "even") return n > 0 && n % 2 === 0 ? betValue * 2 : 0;
  if (betType === "odd") return n % 2 === 1 ? betValue * 2 : 0;
  if (betType === "low") return n >= 1 && n <= 18 ? betValue * 2 : 0;
  if (betType === "high") return n >= 19 && n <= 36 ? betValue * 2 : 0;
  if (betType === "number") {
    const picked = betNum >= 0 ? betNum : n;
    return n === picked ? betValue * 35 : 0;
  }
  return 0;
}

/** "n17" -> { type: "number", num: 17 }; "red" -> { type: "red", num: -1 }. */
export function spotBet(spot: string): { type: BetType; num: number } | null {
  if (OUTSIDE_BETS.some((entry) => entry.id === spot)) {
    return { type: spot as OutsideBetId, num: -1 };
  }
  const match = /^n(\d{1,2})$/.exec(spot);
  if (!match?.[1]) return null;
  const n = Number(match[1]);
  if (n < 0 || n > 36) return null;
  return { type: "number", num: n };
}

export function validSpot(spot: string): boolean {
  return spotBet(spot) !== null;
}

/** Most profitable pocket for a set of bets (legacy rig cheat). */
export function bestPocket(bets: Bets, random: RandomFn = Math.random): number {
  let score = -1;
  let picks: number[] = [];
  for (let n = 0; n <= 36; n += 1) {
    let sum = 0;
    for (const bet of Object.values(bets)) sum += payout(bet.type, bet.amount, n, bet.num);
    if (sum > score) {
      score = sum;
      picks = [n];
    } else if (sum === score) {
      picks.push(n);
    }
  }
  return picks[Math.floor(random() * picks.length)] ?? 0;
}

/* ------------------------------ seeded random ---------------------------- */

/** mulberry32, the same seeded RNG the legacy campaign used. */
export function mulberry32(seed: number): RandomFn {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ------------------------------- level shape ----------------------------- */

/** Plain, serialisable campaign payload (levels 1-100 + generator 101+). */
export interface RouletteLevelData {
  start: number;
  target: number;
  limit: number;
  minBet: number;
  chips: number[];
  seed: number;
}

/** A loaded level: campaign payload plus its 1-based number. */
export interface RouletteLevel extends RouletteLevelData {
  num: number;
  endless: boolean;
}

export interface GeneratedRouletteLevel {
  seed: number;
  start: number;
  target: number;
  minBet: number;
  chips: number[];
  limit: number;
}

/** Legacy endless seed for level 101+: index mixed through imul. */
export function endlessSeed(index: number): number {
  const n = Math.trunc(index) || 0;
  return ((Math.imul(n, 2654435761) >>> 0) ^ ((n * 97) >>> 0)) >>> 0;
}

/**
 * Legacy endless scenario generator. It retries until the scenario is fair:
 * target at most 3x the bankroll, enough spins for the even-money doubling
 * requirement (log2) plus reserve, and a minimum bet of at most 10% of the
 * bankroll. Deterministic for a given seeded RNG.
 */
export function generateLevel(rng: RandomFn, seed: number): GeneratedRouletteLevel {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const start = [150, 200, 250, 300][Math.floor(rng() * 4)] ?? 200;
    const mult = [2, 2.5, 3][Math.floor(rng() * 3)] ?? 2;
    const target = Math.round((start * mult) / 25) * 25;
    const chipSets = [
      [5, 10, 25],
      [5, 10, 25, 50],
      [5, 10, 25, 50, 100],
    ];
    const chips = (chipSets[Math.floor(rng() * 3)] ?? chipSets[0] ?? [5, 10, 25]).slice();
    const minBet = chips[0] ?? 5;
    let limit = 8 + Math.floor(rng() * 9); // 8..16 spins per player
    const need = Math.ceil(Math.log2(target / start)) + 4;
    if (limit < need) limit = need;
    if (minBet <= start / 10 && target <= start * 3 && limit >= need) {
      return { seed, start, target, minBet, chips, limit };
    }
  }
  return { seed, start: 200, target: 500, minBet: 5, chips: [5, 10, 25, 50], limit: 12 };
}

/** Fairness contract shared by the generator and the campaign validator. */
export function isFairLevel(level: RouletteLevelData): boolean {
  const need = Math.ceil(Math.log2(level.target / level.start)) + 4;
  return (
    level.start > 0 &&
    level.target > level.start &&
    level.target <= level.start * 3 &&
    level.minBet > 0 &&
    level.minBet <= level.start / 10 &&
    level.limit >= need &&
    level.chips.length > 0 &&
    level.chips.includes(level.minBet)
  );
}

/* ------------------------------ table engine ----------------------------- */

export type RoulettePhase = "bet" | "spinning" | "over";

export interface SpinRecord {
  id: number;
  n: number;
  idx: number;
  seat: number;
}

export interface LastSpin {
  n: number;
  seat: number;
  ret: number;
  stake: number;
  delta: number;
}

/** Fully serialisable table state (indexed by seat 0/1). */
export interface RouletteState {
  level: RouletteLevel;
  /** seats[actor] = seat number; actor 0 is the human, actor 1 the bot. */
  seats: [number, number];
  /** Seat that goes first this match. */
  first: number;
  turn: number;
  phase: RoulettePhase;
  banks: [number, number];
  spins: [number, number];
  bets: [Bets, Bets];
  hist: [BetHistoryEntry[], BetHistoryEntry[]];
  spinSeq: number;
  spin: SpinRecord | null;
  last: LastSpin | null;
  results: number[];
  /** Winning seat, -1 for a draw, null while playing. */
  winner: number | null;
  reason: string;
  /** Seat whose next spin is rigged, or null. */
  rig: number | null;
  nextN: number;
  cheated: boolean;
  levelCleared: boolean;
  levelFailed: boolean;
}

export type CheatKind = "cash" | "near" | "rig" | "turn" | "win";

export interface RouletteLevelResult {
  level: number;
  cleared: boolean;
  cheated: boolean;
  /** Human bankroll at the end. */
  bank: number;
  opponentBank: number;
  spins: number;
  target: number;
  limit: number;
  winner: number | null;
  reason: string;
}

export interface RouletteDeps {
  later: (ms: number, fn: () => void) => void;
  clearTimers?: () => void;
  publish?: () => void;
  onLevelEnd?: (result: RouletteLevelResult) => void;
  /** Pocket/seat randomness. Defaults to Math.random; tests pass a seeded RNG. */
  random?: RandomFn;
}

export class RouletteEngine {
  private S: RouletteState | null = null;
  private random: RandomFn = Math.random;
  private readonly deps: RouletteDeps;
  private botScheduled = false;

  constructor(deps: RouletteDeps) {
    this.deps = deps;
  }

  get state(): RouletteState | null {
    return this.S;
  }

  private require(): RouletteState {
    if (!this.S) throw new Error("Roulette engine has no table loaded.");
    return this.S;
  }

  private publish(): void {
    this.deps.publish?.();
  }

  /* ------------------------------- lifecycle ------------------------------ */

  /** Loads a level without publishing HUD events (safe from a constructor). */
  load(level: RouletteLevel): void {
    this.clearPending();
    this.random = this.deps.random ?? Math.random;
    // Legacy freshState: seats and first turn are drawn from the level seed.
    const draw = mulberry32((level.seed ^ 0x5bf03635) >>> 0);
    const seats: [number, number] = draw() < 0.5 ? [0, 1] : [1, 0];
    const first = draw() < 0.5 ? 0 : 1;
    this.S = {
      level,
      seats,
      first,
      turn: first,
      phase: "bet",
      banks: [level.start, level.start],
      spins: [0, 0],
      bets: [{}, {}],
      hist: [[], []],
      spinSeq: 0,
      spin: null,
      last: null,
      results: [],
      winner: null,
      reason: "",
      rig: null,
      nextN: this.randomPocket(),
      cheated: false,
      levelCleared: false,
      levelFailed: false,
    };
  }

  /** Publishes the loaded level; call from the scene once the view exists. */
  begin(): void {
    this.publish();
  }

  private randomPocket(): number {
    const n = WHEEL_ORDER[Math.floor(this.random() * WHEEL_ORDER.length)];
    return n ?? 0;
  }

  private clearPending(): void {
    this.botScheduled = false;
    this.deps.clearTimers?.();
  }

  /* -------------------------------- queries ------------------------------- */

  /** Seat played by the human (actor 0). */
  mySeat(): number {
    return this.S?.seats[0] ?? 0;
  }

  seatOf(actor: number): number {
    return this.S?.seats[actor] ?? actor;
  }

  bank(seat: number): number {
    return this.S?.banks[seat] ?? 0;
  }

  tableTotal(seat: number): number {
    const bets = this.S?.bets[seat];
    if (!bets) return 0;
    return Object.values(bets).reduce((total, bet) => total + bet.amount, 0);
  }

  betsFor(seat: number): Bets {
    return this.S?.bets[seat] ?? {};
  }

  canPlaySeat(seat: number): boolean {
    const S = this.S;
    if (!S) return false;
    return (S.banks[seat] ?? 0) >= S.level.minBet && (S.spins[seat] ?? 0) < S.level.limit;
  }

  isMyTurn(): boolean {
    const S = this.S;
    return Boolean(S && S.phase === "bet" && S.turn === this.mySeat());
  }

  canSpin(): boolean {
    return this.isMyTurn() && this.tableTotal(this.mySeat()) > 0;
  }

  peekNext(): number | null {
    return this.S?.nextN ?? null;
  }

  /* -------------------------------- actions ------------------------------- */

  placeBet(spot: string, chip: number, actor = 0): boolean {
    const S = this.S;
    if (!S || S.phase !== "bet") return false;
    const seat = this.seatOf(actor);
    if (S.turn !== seat) return false;
    const def = spotBet(spot);
    if (!def || !S.level.chips.includes(chip) || chip <= 0) return false;
    if ((S.banks[seat] ?? 0) < chip) return false;
    const bets = S.bets[seat];
    if (!bets) return false;
    const existing = bets[spot];
    if (existing) existing.amount += chip;
    else bets[spot] = { type: def.type, num: def.num, amount: chip };
    S.banks[seat] = (S.banks[seat] ?? 0) - chip;
    S.hist[seat]?.push({ spot, val: chip });
    this.publish();
    return true;
  }

  undo(actor = 0): boolean {
    const S = this.S;
    if (!S || S.phase !== "bet") return false;
    const seat = this.seatOf(actor);
    if (S.turn !== seat) return false;
    const history = S.hist[seat];
    const last = history?.pop();
    if (!last) return false;
    const bets = S.bets[seat];
    const bet = bets?.[last.spot];
    if (bet && bets) {
      bet.amount -= last.val;
      if (bet.amount <= 0) delete bets[last.spot];
    }
    S.banks[seat] = (S.banks[seat] ?? 0) + last.val;
    this.publish();
    return true;
  }

  /** Right-click: pull the most recent chip from one spot. */
  remove(spot: string, actor = 0): boolean {
    const S = this.S;
    if (!S || S.phase !== "bet") return false;
    const seat = this.seatOf(actor);
    if (S.turn !== seat) return false;
    const history = S.hist[seat];
    const bets = S.bets[seat];
    if (!history || !bets) return false;
    for (let index = history.length - 1; index >= 0; index -= 1) {
      const entry = history[index];
      if (entry?.spot !== spot) continue;
      history.splice(index, 1);
      const bet = bets[spot];
      if (bet) {
        bet.amount -= entry.val;
        if (bet.amount <= 0) delete bets[spot];
      }
      S.banks[seat] = (S.banks[seat] ?? 0) + entry.val;
      this.publish();
      return true;
    }
    return false;
  }

  clearBets(actor = 0): boolean {
    const S = this.S;
    if (!S || S.phase !== "bet") return false;
    const seat = this.seatOf(actor);
    if (S.turn !== seat) return false;
    const total = this.tableTotal(seat);
    if (total <= 0) return false;
    S.banks[seat] = (S.banks[seat] ?? 0) + total;
    S.bets[seat] = {};
    S.hist[seat] = [];
    this.publish();
    return true;
  }

  /** Spins for the acting seat and schedules the settle after SPIN_MS. */
  spin(actor = 0): boolean {
    const S = this.S;
    if (!S || S.phase !== "bet") return false;
    const seat = this.seatOf(actor);
    if (S.turn !== seat) return false;
    const bets = S.bets[seat];
    if (!bets || Object.keys(bets).length === 0) return false;
    const n = S.rig === seat ? bestPocket(bets, this.random) : S.nextN;
    S.spinSeq += 1;
    S.spin = { id: S.spinSeq, n, idx: WHEEL_ORDER.indexOf(n), seat };
    S.rig = null;
    S.nextN = this.randomPocket();
    S.phase = "spinning";
    this.publish();
    this.deps.later(SPIN_MS, () => {
      this.settle();
    });
    return true;
  }

  private settle(): void {
    const S = this.S;
    if (!S || S.phase !== "spinning" || !S.spin) return;
    const { seat, n } = S.spin;
    const bets = S.bets[seat] ?? {};
    let ret = 0;
    let stake = 0;
    for (const bet of Object.values(bets)) {
      ret += payout(bet.type, bet.amount, n, bet.num);
      stake += bet.amount;
    }
    S.banks[seat] = (S.banks[seat] ?? 0) + ret;
    S.spins[seat] = (S.spins[seat] ?? 0) + 1;
    S.last = { n, seat, ret, stake, delta: ret - stake };
    S.results.unshift(n);
    S.results = S.results.slice(0, 12);
    S.bets[seat] = {};
    S.hist[seat] = [];
    S.spin = null;
    S.phase = "bet";
    const other = 1 - seat;
    const level = S.level;
    if ((S.banks[seat] ?? 0) >= level.target) {
      this.endLevel(seat, `P${seat + 1} reached the target ${level.target}.`);
    } else if ((S.banks[seat] ?? 0) < level.minBet) {
      this.endLevel(other, `P${seat + 1} went broke (bankroll < ${level.minBet}).`);
    } else if (!this.canPlaySeat(seat) && !this.canPlaySeat(other)) {
      const a = S.banks[0] ?? 0;
      const b = S.banks[1] ?? 0;
      this.endLevel(a === b ? -1 : a > b ? 0 : 1, "Spin budget exhausted - highest bankroll wins.");
    } else {
      S.turn = this.canPlaySeat(other) ? other : seat;
      this.publish();
    }
  }

  /* --------------------------------- cheats -------------------------------- */

  cheat(kind: CheatKind, actor = 0): boolean {
    const S = this.S;
    if (!S || S.phase === "over") return false;
    const seat = this.seatOf(actor);
    if (kind === "rig" || kind === "turn") {
      if (S.phase !== "bet") return false;
    }
    if (kind === "cash") S.banks[seat] = (S.banks[seat] ?? 0) + 100;
    else if (kind === "near") S.banks[seat] = Math.max(S.banks[seat] ?? 0, S.level.target - 25);
    else if (kind === "rig") S.rig = seat;
    else if (kind === "turn") S.turn = seat;
    else if (kind === "win") {
      S.cheated = true;
      this.endLevel(seat, "Cheat: instant win.");
      return true;
    } else return false;
    S.cheated = true;
    this.publish();
    return true;
  }

  /* ---------------------------------- bot ---------------------------------- */

  /** Schedules one bot move when it is the bot's turn (legacy ensureBot). */
  maybeBot(): void {
    const S = this.S;
    if (!S || this.botScheduled || S.phase !== "bet" || S.turn !== S.seats[1]) return;
    this.botScheduled = true;
    this.deps.later(800 + this.random() * 600, () => {
      this.botScheduled = false;
      this.botStep();
    });
  }

  private botStep(): void {
    const S = this.S;
    if (!S || S.phase !== "bet" || S.turn !== S.seats[1]) return;
    const seat = S.seats[1];
    const bank = S.banks[seat] ?? 0;
    const staked = this.tableTotal(seat);
    const desired = Math.max(
      S.level.minBet,
      Math.min(bank + staked, Math.round(((bank + staked) * 0.15) / S.level.minBet) * S.level.minBet),
    );
    if (staked >= desired || staked >= bank) {
      this.spin(1);
      return;
    }
    const remain = Math.min(desired - staked, bank);
    const afford = S.level.chips.filter((value) => value <= remain);
    const chip = afford[afford.length - 1];
    if (chip === undefined) {
      this.spin(1);
      return;
    }
    const spot =
      this.random() < 0.65
        ? (OUTSIDE_BETS[Math.floor(this.random() * OUTSIDE_BETS.length)]?.id ?? "red")
        : `n${Math.floor(this.random() * POCKETS)}`;
    this.placeBet(spot, chip, 1);
  }

  /* --------------------------------- ending -------------------------------- */

  private endLevel(winner: number, reason: string): void {
    const S = this.require();
    this.clearPending();
    S.winner = winner;
    S.reason = reason;
    S.phase = "over";
    S.levelCleared = winner === this.mySeat();
    S.levelFailed = !S.levelCleared;
    this.publish();
    const mine = this.mySeat();
    this.deps.onLevelEnd?.({
      level: S.level.num,
      cleared: S.levelCleared,
      cheated: S.cheated,
      bank: S.banks[mine] ?? 0,
      opponentBank: S.banks[1 - mine] ?? 0,
      spins: S.spins[mine] ?? 0,
      target: S.level.target,
      limit: S.level.limit,
      winner: S.winner,
      reason: S.reason,
    });
  }
}

/* --------------------------------- hint ---------------------------------- */

/**
 * Bet-sizing advice for the human seat. Roulette is a casino game, so the
 * hint sizes an even-money stake instead of pretending to predict a pocket.
 */
export function betHint(state: RouletteState, mySeat: number): string | null {
  if (state.phase !== "bet" || state.turn !== mySeat) return null;
  const bank = state.banks[mySeat] ?? 0;
  const staked = Object.values(state.bets[mySeat] ?? {}).reduce((total, bet) => total + bet.amount, 0);
  const left = Math.max(0, state.level.limit - (state.spins[mySeat] ?? 0));
  if (staked > 0) {
    return `Hint: ${staked} on the table. Spin when ready, or add chips to cover more spots.`;
  }
  const needed = Math.max(0, state.level.target - bank);
  if (needed === 0) return "Hint: you are already at the target - spin to bank the round.";
  if (left <= 1) return "Hint: last spin - cover as much of the table as you can afford and spin.";
  const perSpin = Math.ceil(needed / left);
  const affordable = state.level.chips.filter((value) => value <= bank);
  const chip =
    affordable.find((value) => value >= Math.max(perSpin, state.level.minBet)) ??
    affordable[affordable.length - 1] ??
    state.level.minBet;
  return `Hint: ${needed} to the target with ${left} spins left. An even-money bet of ${chip} (red/black, even/odd, 1-18/19-36) pays 1:1; a single number pays 35:1.`;
}

/* -------------------------------- playout -------------------------------- */

export interface RoulettePlayout {
  over: boolean;
  cleared: boolean;
  spins: number;
  finalBank: number;
  target: number;
}

/**
 * Deterministic headless playout for the campaign validator: the human bets
 * the smallest affordable chip on red, the bot uses its normal AI, and a
 * queue stands in for real timers. Proves a seeded level runs legally to a
 * terminal state; reaching the target is luck, so `cleared` is reported but
 * not required.
 */
export function playOutLevel(level: RouletteLevel, maxSteps = 4000): RoulettePlayout {
  const queue: Array<() => void> = [];
  const engine = new RouletteEngine({
    later: (_ms, fn) => {
      queue.push(fn);
    },
    random: mulberry32((level.seed ^ 0x9e3779b9) >>> 0),
  });
  engine.load(level);
  engine.begin();
  let steps = 0;
  while (engine.state && engine.state.phase !== "over" && steps < maxSteps) {
    steps += 1;
    const S = engine.state;
    if (S.phase === "bet" && S.turn === S.seats[0]) {
      const bank = S.banks[S.seats[0]] ?? 0;
      const chip = S.level.chips.find((value) => value <= bank && value >= S.level.minBet);
      if (chip === undefined) break;
      engine.placeBet("red", chip, 0);
      engine.spin(0);
      continue;
    }
    if (S.phase === "bet" && S.turn === S.seats[1]) {
      engine.maybeBot();
      const next = queue.shift();
      if (!next) break;
      next();
      continue;
    }
    const next = queue.shift();
    if (!next) break;
    next();
  }
  const state = engine.state;
  const mine = state?.seats[0] ?? 0;
  return {
    over: Boolean(state && state.phase === "over"),
    cleared: Boolean(state?.levelCleared),
    spins: state?.spins[mine] ?? 0,
    finalBank: state?.banks[mine] ?? 0,
    target: level.target,
  };
}

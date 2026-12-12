/*
 * Texas Hold'em rules, hand evaluation, AI and the table engine.
 * Ported from Gaming/poker.js (offline campaign); no Phaser, DOM or timers of
 * its own: the scene injects `later`/`clearTimers` so the engine can also run
 * headlessly in tests.
 */

export type RandomFn = () => number;
export type Suit = 0 | 1 | 2 | 3;

export interface Card {
  r: number;
  s: Suit;
}

export interface EvalResult {
  rank: number;
  tb: number[];
  name: string;
}

export interface AiStyle {
  id: string;
  label: string;
  bias: number;
  aggr: number;
}

/** Plain, serialisable rival entry used by level data. */
export interface RivalSpec {
  name: string;
  color: string;
  styleId: string;
  chips: number;
}

export interface PokerLevelData {
  sb: number;
  bb: number;
  playerChips: number;
  objective: string;
  rivals: RivalSpec[];
}

export interface PokerLevel extends PokerLevelData {
  num: number;
}

export const RANK_NAMES: Readonly<Record<number, string>> = {
  2: "Two",
  3: "Three",
  4: "Four",
  5: "Five",
  6: "Six",
  7: "Seven",
  8: "Eight",
  9: "Nine",
  10: "Ten",
  11: "Jack",
  12: "Queen",
  13: "King",
  14: "Ace",
};

const RANK_TEXT: Readonly<Record<number, string>> = { 11: "J", 12: "Q", 13: "K", 14: "A" };
const SUIT_LETTERS = ["s", "h", "d", "c"] as const;
export const SUIT_CHARS = ["\u2660", "\u2665", "\u2666", "\u2663"] as const;

export const STAGE_LABEL: Readonly<Record<string, string>> = {
  preflop: "PRE-FLOP",
  flop: "FLOP",
  turn: "TURN",
  river: "RIVER",
  showdown: "SHOWDOWN",
};

export function rankText(rank: number): string {
  return RANK_TEXT[rank] ?? String(rank);
}

export function cardText(card: Card): string {
  return rankText(card.r) + (SUIT_LETTERS[card.s] ?? "?");
}

export function cardKey(card: Card): string {
  return `${card.r}.${card.s}`;
}

export function plural(rank: number): string {
  return rank === 6 ? "Sixes" : `${RANK_NAMES[rank] ?? "?"}s`;
}

export const AI_STYLES: readonly AiStyle[] = [
  { id: "rock", label: "Tight", bias: -0.05, aggr: 0.7 },
  { id: "station", label: "Loose", bias: 0.06, aggr: 0.6 },
  { id: "shark", label: "Balanced", bias: 0, aggr: 1 },
  { id: "maniac", label: "Aggro", bias: 0.03, aggr: 1.6 },
];

export const AI_POOL: readonly { name: string; color: string }[] = [
  { name: "Amber", color: "#db2777" },
  { name: "Cole", color: "#059669" },
  { name: "Daisy", color: "#d97706" },
  { name: "Rex", color: "#0891b2" },
  { name: "Nova", color: "#7c3aed" },
];

export function styleById(id: string): AiStyle {
  return AI_STYLES.find((style) => style.id === id) ?? AI_STYLES[2]!;
}

/* ----------------------------- seeded random ----------------------------- */

/** mulberry32: small, fast and deterministic for level generation/tests. */
export function createSeededRandom(seed: number): RandomFn {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* -------------------------------- deck ---------------------------------- */

export function makeDeck(): Card[] {
  const deck: Card[] = [];
  for (let s = 0; s < 4; s += 1) {
    for (let r = 2; r <= 14; r += 1) deck.push({ r, s: s as Suit });
  }
  return deck;
}

export function shuffle(cards: Card[], rng: RandomFn): Card[] {
  for (let i = cards.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const a = cards[i];
    const b = cards[j];
    if (a === undefined || b === undefined) continue;
    cards[i] = b;
    cards[j] = a;
  }
  return cards;
}

/* --------------------------- hand evaluation ---------------------------- */

function highCard(cards: readonly Card[]): EvalResult {
  const ranks = cards.map((card) => card.r).sort((a, b) => b - a);
  const top = ranks[0];
  return { rank: 0, tb: ranks, name: top === undefined ? "No hand" : `${RANK_NAMES[top] ?? "High"} High` };
}

/** Evaluate exactly five cards -> { rank 0-8, tie-breakers, display name }. */
export function eval5(cards: readonly Card[]): EvalResult {
  const first = cards[0];
  if (!first || cards.length !== 5) return highCard(cards);

  const ranks = cards.map((card) => card.r).sort((a, b) => b - a);
  const flush = cards.every((card) => card.s === first.s);
  const counts: Record<number, number> = {};
  for (const rank of ranks) counts[rank] = (counts[rank] ?? 0) + 1;
  const groups = Object.keys(counts)
    .map(Number)
    .sort((a, b) => (counts[b] ?? 0) - (counts[a] ?? 0) || b - a);
  const unique = ranks.filter((rank, index) => index === 0 || ranks[index - 1] !== rank);

  let straightHigh = 0;
  const top = unique[0];
  const last = unique[4];
  if (unique.length === 5 && top !== undefined && last !== undefined) {
    if (top - last === 4) straightHigh = top;
    else if (top === 14 && unique[1] === 5 && last === 2) straightHigh = 5; // wheel A-5
  }

  if (flush && straightHigh) {
    return {
      rank: 8,
      tb: [straightHigh],
      name: straightHigh === 14 ? "Royal Flush" : "Straight Flush",
    };
  }

  const g0 = groups[0];
  const g1 = groups[1];
  if (groups.length === 2 && g0 !== undefined && g1 !== undefined) {
    if (counts[g0] === 4) return { rank: 7, tb: groups.slice(), name: `Four of a Kind: ${plural(g0)}` };
    return { rank: 6, tb: groups.slice(), name: `Full House: ${plural(g0)} over ${plural(g1)}` };
  }
  if (flush) return { rank: 5, tb: ranks.slice(), name: `Flush, ${RANK_NAMES[ranks[0] ?? 0] ?? "High"} high` };
  if (straightHigh) return { rank: 4, tb: [straightHigh], name: `Straight to the ${RANK_NAMES[straightHigh] ?? "?"}` };
  if (groups.length === 3 && g0 !== undefined && g1 !== undefined) {
    if (counts[g0] === 3) return { rank: 3, tb: groups.slice(), name: `Three of a Kind: ${plural(g0)}` };
    return { rank: 2, tb: groups.slice(), name: `Two Pair: ${plural(g0)} and ${plural(g1)}` };
  }
  if (groups.length === 4 && g0 !== undefined) return { rank: 1, tb: groups.slice(), name: `Pair of ${plural(g0)}` };
  return highCard(cards);
}

/** Best five-card hand from 5-7 cards (fewer -> high-card fallback). */
export function evalBest(cards: readonly Card[]): EvalResult {
  if (cards.length === 5) return eval5(cards);
  if (cards.length < 5) return highCard(cards);
  const n = cards.length;
  let best: EvalResult | null = null;
  for (let a = 0; a < n - 4; a += 1) {
    for (let b = a + 1; b < n - 3; b += 1) {
      for (let c = b + 1; c < n - 2; c += 1) {
        for (let d = c + 1; d < n - 1; d += 1) {
          for (let e = d + 1; e < n; e += 1) {
            const c1 = cards[a];
            const c2 = cards[b];
            const c3 = cards[c];
            const c4 = cards[d];
            const c5 = cards[e];
            if (!c1 || !c2 || !c3 || !c4 || !c5) continue;
            const value = eval5([c1, c2, c3, c4, c5]);
            if (!best || compareHands(value, best) > 0) best = value;
          }
        }
      }
    }
  }
  return best ?? highCard(cards);
}

/** Compare two evaluations -> -1 / 0 / 1. */
export function compareHands(a: EvalResult, b: EvalResult): number {
  if (a.rank !== b.rank) return a.rank < b.rank ? -1 : 1;
  const length = Math.max(a.tb.length, b.tb.length);
  for (let i = 0; i < length; i += 1) {
    const x = a.tb[i] ?? 0;
    const y = b.tb[i] ?? 0;
    if (x !== y) return x < y ? -1 : 1;
  }
  return 0;
}

/* ------------------------------ strength/AI ----------------------------- */

/** Preflop: two hole cards -> 0..1 on the same scale as strengthOf. */
export function holeStrength(hole: readonly Card[]): number {
  const a = hole[0];
  const b = hole[1];
  if (!a || !b) return 0;
  const high = Math.max(a.r, b.r);
  const low = Math.min(a.r, b.r);
  if (high === low) return 0.1 + (high / 14) * 0.15;
  let value = ((high + low) / 28) * 0.16;
  if (a.s === b.s) value += 0.025;
  const gap = high - low;
  if (gap === 1) value += 0.02;
  else if (gap === 2) value += 0.01;
  if (high === 14) value += 0.02;
  if (low >= 12) value += 0.01;
  return Math.min(0.28, value);
}

/** Two hole cards (preflop) or 5-7 cards (made hand, no draws) -> 0..1. */
export function strengthOf(cards: readonly Card[]): number {
  if (cards.length < 5) return holeStrength(cards);
  const evaluated = evalBest(cards);
  return Math.min(1, (evaluated.rank * 14 + (evaluated.tb[0] ?? 0)) / 126);
}

export type AiAction = "raise" | "call" | "fold";

/**
 * AI betting decision: strong raise/call, medium call, weak fold.
 * Style tweaks thresholds (bias) and raise frequency (aggr); timid never
 * raises and folds to any bet.
 */
export function aiDecide(
  strength: number,
  toCall: number,
  pot: number,
  chips: number,
  rand: number,
  style: AiStyle | null,
  timid: boolean,
): AiAction {
  if (timid) return toCall > 0 ? "fold" : "call";
  const bias = style?.bias ?? 0;
  const aggr = style?.aggr ?? 1;
  const s = Math.max(0, Math.min(1, strength + bias));
  const raise = (probability: number): boolean => rand < Math.min(0.95, probability * aggr);

  if (toCall <= 0) {
    if (s >= 0.62) return raise(0.85) ? "raise" : "call";
    if (s >= 0.42) return raise(0.55) ? "raise" : "call";
    if (s >= 0.28) return raise(0.25) ? "raise" : "call";
    if (s >= 0.17) return raise(0.12) ? "raise" : "call";
    return raise(0.08) ? "raise" : "call";
  }

  const odds = toCall / (pot + toCall);
  const allIn = toCall >= chips;
  if (allIn && s < 0.14 && rand < 0.7) return "fold";
  if (s >= 0.62) return raise(0.82) ? "raise" : "call";
  if (s >= 0.42) return raise(0.45) ? "raise" : "call";
  if (s >= 0.28) return raise(0.22) ? "raise" : "call";
  if (s >= 0.17) return raise(0.1) ? "raise" : "call";
  if (s >= 0.12) return odds <= 0.22 || rand < 0.25 ? "call" : "fold";
  if (rand < Math.min(0.2, 0.05 * aggr)) return "raise";
  if (rand < 0.14 && odds <= 0.15) return "call";
  return "fold";
}

/* -------------------------- player / table types ------------------------ */

export interface PlayerState {
  name: string;
  ai: boolean;
  color: string;
  style: AiStyle | null;
  chips: number;
  hole: Card[];
  folded: boolean;
  allIn: boolean;
  out: boolean;
  betRound: number;
  contributed: number;
  acted: boolean;
  showed: boolean;
  dealPos: number;
}

export type Phase = "idle" | "dealing" | "betting" | "reveal" | "showdown" | "handEnd" | "levelEnd" | "over";
export type Stage = "preflop" | "flop" | "turn" | "river" | "showdown";
export type LogTone = "" | "win" | "bad" | "ev";

export interface LogEntry {
  m: string;
  c: LogTone;
}

export interface Banner {
  title: string;
  lines: string[];
}

export interface PokerOver {
  win: boolean;
  reason: string;
}

export interface CheatState {
  peek: boolean;
  rig: boolean;
  timid: boolean;
  turbo: boolean;
}

export interface PokerState {
  v: number;
  phase: Phase;
  stage: Stage;
  level: PokerLevel;
  players: PlayerState[];
  deck: Card[];
  community: Card[];
  rigBoard: Card[];
  dealerIdx: number;
  handNum: number;
  curBet: number;
  minRaise: number;
  turnIdx: number;
  bbSeat: number;
  runoutRevealed: boolean;
  log: LogEntry[];
  banner: Banner | null;
  over: PokerOver | null;
  cheats: CheatState;
  cheatsUsed: boolean;
}

export interface LegalMoves {
  toCall: number;
  maxTo: number;
  minTo: number;
  pot: number;
  canRaise: boolean;
}

export interface PotPart {
  label: string;
  amt: number;
  winners: number[];
  evName: string;
}

export interface PotResult {
  win: number[];
  parts: PotPart[];
  refunds: { seat: number; amt: number }[];
}

/* ------------------------------ pot math -------------------------------- */

/**
 * Layered pots from total contributions. An all-in player only competes for
 * layers up to their contribution; folded players' chips stay as dead money.
 * Uncontested layers are refunded; odd chips go to the first winner left of
 * the button.
 */
export function computePots(
  players: readonly PlayerState[],
  evs: readonly (EvalResult | null)[],
  dealerIdx: number,
): PotResult {
  const n = players.length;
  const live: number[] = [];
  players.forEach((player, index) => {
    if (!player.out && !player.folded) live.push(index);
  });
  const contributions = players.map((player) => player.contributed);
  const levels = Array.from(new Set(contributions.filter((chips) => chips > 0))).sort((a, b) => a - b);
  const win = players.map(() => 0);
  const parts: PotPart[] = [];
  const refunds: { seat: number; amt: number }[] = [];
  let previous = 0;

  for (const level of levels) {
    const layer = contributions.map((chips) => Math.max(0, Math.min(chips, level) - previous));
    previous = level;
    const amount = layer.reduce((sum, chips) => sum + chips, 0);
    if (amount <= 0) continue;
    const eligible = live.filter((index) => (contributions[index] ?? 0) >= level);
    if (eligible.length === 0) {
      layer.forEach((chips, index) => {
        if (chips > 0) {
          win[index] = (win[index] ?? 0) + chips;
          refunds.push({ seat: index, amt: chips });
        }
      });
      continue;
    }

    let winners: number[] = [];
    for (const index of eligible) {
      const ev = evs[index];
      if (!ev) continue;
      const leader = winners[0];
      const leaderEv = leader === undefined ? undefined : evs[leader];
      if (leader === undefined || !leaderEv) {
        winners = [index];
        continue;
      }
      const cmp = compareHands(ev, leaderEv);
      if (cmp > 0) winners = [index];
      else if (cmp === 0) winners.push(index);
    }
    winners.sort(
      (a, b) => ((a - dealerIdx - 1 + n) % n) - ((b - dealerIdx - 1 + n) % n),
    );
    const share = Math.floor(amount / Math.max(1, winners.length));
    const odd = amount - share * winners.length;
    winners.forEach((index, order) => {
      win[index] = (win[index] ?? 0) + share + (order < odd ? 1 : 0);
    });
    const firstWinner = winners[0];
    parts.push({
      label: parts.length === 0 ? (levels.length > 1 ? "Main pot" : "Pot") : `Side pot ${parts.length}`,
      amt: amount,
      winners,
      evName: firstWinner === undefined ? "" : (evs[firstWinner]?.name ?? ""),
    });
  }

  return { win, parts, refunds };
}

/** Legal raise window for a seat (UI + engine validation). */
export function legalMoves(state: PokerState, seat: number): LegalMoves {
  const player = state.players[seat];
  const betRound = player?.betRound ?? 0;
  const chips = player?.chips ?? 0;
  const toCall = Math.max(0, state.curBet - betRound);
  const maxTo = betRound + chips;
  const minTo = state.curBet + state.minRaise;
  const pot = state.players.reduce((sum, entry) => sum + entry.contributed, 0);
  return { toCall, maxTo, minTo, pot, canRaise: chips > toCall && maxTo >= minTo };
}

/* ----------------------------- table engine ----------------------------- */

export interface OnlineTableConfig {
  active: boolean;
  names: string[];
  chips: number;
}

export interface PokerDeps {
  rng?: RandomFn;
  later: (ms: number, fn: () => void) => void;
  clearTimers?: () => void;
  publish?: () => void;
  onLevelClear?: (num: number, cheated: boolean) => void;
  onGameOver?: () => void;
  /** Mutable switch used by private rooms: all seats are human. */
  onlineTable?: OnlineTableConfig;
}

function freshPlayer(
  name: string,
  ai: boolean,
  color: string,
  style: AiStyle | null,
  chips: number,
): PlayerState {
  return {
    name,
    ai,
    color,
    style,
    chips,
    hole: [],
    folded: false,
    allIn: false,
    out: false,
    betRound: 0,
    contributed: 0,
    acted: false,
    showed: false,
    dealPos: 0,
  };
}

export function buildAiPlayers(level: PokerLevel): PlayerState[] {
  const players = [freshPlayer("You", false, "#4f46e5", null, level.playerChips)];
  for (const rival of level.rivals) {
    players.push(freshPlayer(rival.name, true, rival.color, styleById(rival.styleId), rival.chips));
  }
  return players;
}

/** Every seat is a human, used by the private-room table. */
export function buildHumanPlayers(names: readonly string[], chips: number): PlayerState[] {
  const colors = ["#4f46e5", "#dc2626", "#059669", "#d97706"];
  return names.slice(0, 4).map((name, index) =>
    freshPlayer(name, false, colors[index] ?? "#4f46e5", null, chips),
  );
}

/**
 * Host-authoritative Hold'em table for the solo campaign. Call `load` with a
 * level, then `begin`; the injected scheduler drives dealing, bot turns and
 * showdown so the scene can render each intermediate state.
 */
export class PokerEngine {
  private S: PokerState | null = null;
  private readonly deps: PokerDeps;

  constructor(deps: PokerDeps) {
    this.deps = deps;
  }

  get state(): PokerState | null {
    return this.S;
  }

  private require(): PokerState {
    if (!this.S) throw new Error("Poker engine has no table loaded.");
    return this.S;
  }

  private rng(): number {
    return (this.deps.rng ?? Math.random)();
  }

  private publish(): void {
    this.deps.publish?.();
  }

  private delay(ms: number): number {
    return this.S?.cheats.turbo ? Math.min(60, ms) : ms;
  }

  private N(): number {
    return this.S?.players.length ?? 0;
  }

  private makePlayers(level: PokerLevel): PlayerState[] {
    const online = this.deps.onlineTable;
    if (online?.active) return buildHumanPlayers(online.names, online.chips);
    return buildAiPlayers(level);
  }

  private potTotal(): number {
    return this.S?.players.reduce((sum, player) => sum + player.contributed, 0) ?? 0;
  }

  private inHand(player: PlayerState): boolean {
    return !player.out && !player.folded;
  }

  private canAct(player: PlayerState): boolean {
    return this.inHand(player) && !player.allIn;
  }

  private needsAction(player: PlayerState): boolean {
    const S = this.S;
    return Boolean(S && this.canAct(player) && (!player.acted || player.betRound < S.curBet));
  }

  private liveSeats(): number[] {
    const seats: number[] = [];
    this.S?.players.forEach((player, index) => {
      if (this.inHand(player)) seats.push(index);
    });
    return seats;
  }

  private verb(player: PlayerState, base: string): string {
    return player.name === "You" ? base : `${base}s`;
  }

  private log(message: string, tone: LogTone = ""): void {
    const S = this.S;
    if (!S) return;
    S.log.unshift({ m: message, c: tone });
    if (S.log.length > 40) S.log.pop();
  }

  /** Loads a level without starting a hand or touching the HUD. */
  load(level: PokerLevel): void {
    this.deps.clearTimers?.();
    this.S = {
      v: 1,
      phase: "idle",
      stage: "preflop",
      level,
      players: this.makePlayers(level),
      deck: [],
      community: [],
      rigBoard: [],
      dealerIdx: 0,
      handNum: 0,
      curBet: 0,
      minRaise: level.bb,
      turnIdx: -1,
      bbSeat: 0,
      runoutRevealed: false,
      log: [],
      banner: null,
      over: null,
      cheats: { peek: false, rig: false, timid: false, turbo: false },
      cheatsUsed: false,
    };
  }

  /** Starts a fresh session on the loaded level (legacy newSession). */
  begin(): void {
    const S = this.require();
    this.deps.clearTimers?.();
    S.players = this.makePlayers(S.level);
    S.banner = null;
    S.over = null;
    S.handNum = 0;
    S.log = [];
    S.cheats.rig = false;
    S.cheatsUsed = Boolean(S.cheats.peek || S.cheats.timid);
    S.dealerIdx = Math.floor(this.rng() * this.N());
    const dealer = S.players[S.dealerIdx];
    this.log(`Coin toss: the button starts on ${dealer?.name ?? "You"}`, "ev");
    this.startHand();
  }

  nextHand(): void {
    const S = this.require();
    if (S.phase !== "handEnd") return;
    this.startHand();
  }

  private nextChips(from: number): number {
    const S = this.require();
    let index = from;
    for (let guard = 0; guard < this.N() * 2 + 2; guard += 1) {
      index = (index + 1) % this.N();
      const player = S.players[index];
      if (player && !player.out && player.chips > 0) return index;
    }
    return from;
  }

  private postBlind(player: PlayerState, amount: number): void {
    const paid = Math.min(amount, player.chips);
    player.chips -= paid;
    player.betRound += paid;
    player.contributed += paid;
    if (player.chips === 0) player.allIn = true;
  }

  private startHand(): void {
    const S = this.require();
    this.deps.clearTimers?.();
    S.banner = null;
    S.handNum += 1;
    S.deck = shuffle(makeDeck(), () => this.rng());
    S.community = [];
    S.rigBoard = [];
    for (const player of S.players) {
      player.hole = [];
      player.folded = false;
      player.allIn = false;
      player.betRound = 0;
      player.contributed = 0;
      player.acted = false;
      player.showed = false;
      player.out = player.chips <= 0;
    }
    S.runoutRevealed = false;
    if (this.liveSeats().length < 2) {
      this.finishHand();
      return;
    }

    do {
      S.dealerIdx = (S.dealerIdx + 1) % this.N();
    } while (S.players[S.dealerIdx]?.out);

    S.stage = "preflop";
    S.curBet = S.level.bb;
    S.minRaise = S.level.bb;
    S.turnIdx = -1;

    const order: number[] = [];
    for (let step = 1; step <= this.N(); step += 1) {
      const seat = (S.dealerIdx + step) % this.N();
      if (!S.players[seat]?.out) order.push(seat);
    }
    order.forEach((seat, position) => {
      const player = S.players[seat];
      if (player) player.dealPos = position;
    });
    for (let round = 0; round < 2; round += 1) {
      for (const seat of order) {
        const player = S.players[seat];
        const card = S.deck.pop();
        if (player && card) player.hole.push(card);
      }
    }

    // Cheat: rig a royal flush for the local player. Remove the five rig
    // cards from the deck first, then swap any copies in rivals' holes.
    if (S.cheats.rig && !S.players[0]?.out) {
      const wanted: Card[] = [
        { r: 14, s: 0 },
        { r: 13, s: 0 },
      ];
      const board: Card[] = [
        { r: 12, s: 0 },
        { r: 11, s: 0 },
        { r: 10, s: 0 },
      ];
      const keys = new Set([...wanted, ...board].map(cardKey));
      S.deck = S.deck.filter((card) => !keys.has(cardKey(card)));
      S.players.forEach((player, index) => {
        if (index === 0) return;
        player.hole = player.hole.map((card) => (keys.has(cardKey(card)) ? (S.deck.pop() ?? card) : card));
      });
      const me = S.players[0];
      if (me) me.hole = wanted;
      S.rigBoard = board;
      S.cheats.rig = false;
      S.cheatsUsed = true;
      this.log("Cheat: royal flush deal armed for you", "ev");
    }

    let sbSeat: number;
    let bbSeat: number;
    if (order.length === 2) {
      sbSeat = S.dealerIdx;
      bbSeat = this.nextChips(sbSeat);
    } else {
      sbSeat = this.nextChips(S.dealerIdx);
      bbSeat = this.nextChips(sbSeat);
    }
    const smallBlind = S.players[sbSeat];
    const bigBlind = S.players[bbSeat];
    if (smallBlind) this.postBlind(smallBlind, S.level.sb);
    if (bigBlind) this.postBlind(bigBlind, S.level.bb);
    S.bbSeat = bbSeat;
    this.log(`Hand ${S.handNum}: blinds ${S.level.sb}/${S.level.bb}, button on ${S.players[S.dealerIdx]?.name ?? "You"}`, "ev");

    S.phase = "dealing";
    this.publish();
    this.deps.later(this.delay(700), () => {
      const state = this.S;
      if (!state || state.phase !== "dealing") return;
      state.phase = "betting";
      this.proceed(state.bbSeat);
    });
  }

  /* --------------------------- betting round flow -------------------------- */

  private proceed(startAfter: number): void {
    const S = this.require();
    if (S.phase !== "betting") return;
    if (this.liveSeats().length <= 1) {
      this.endHandByFold();
      return;
    }
    const actors = S.players.filter((player) => this.canAct(player));
    const firstActor = actors[0];
    if (actors.length === 0 || (actors.length === 1 && firstActor && firstActor.betRound >= S.curBet)) {
      this.endRound();
      return;
    }
    let index = -1;
    for (let step = 1; step <= this.N(); step += 1) {
      const seat = (((startAfter + step) % this.N()) + this.N()) % this.N();
      const player = S.players[seat];
      if (player && this.needsAction(player)) {
        index = seat;
        break;
      }
    }
    if (index < 0) {
      this.endRound();
      return;
    }
    S.turnIdx = index;
    this.publish();
    if (S.players[index]?.ai) {
      this.deps.later(this.delay(500 + this.rng() * 600), () => this.aiMove(index));
    }
  }

  private endRound(): void {
    const S = this.require();
    for (const player of S.players) {
      player.betRound = 0;
      player.acted = false;
    }
    S.curBet = 0;
    S.minRaise = S.level.bb;
    S.turnIdx = -1;
    const actors = S.players.filter((player) => this.canAct(player));
    if (!S.runoutRevealed && actors.length <= 1) {
      S.runoutRevealed = true;
      for (const player of S.players) if (this.inHand(player)) player.showed = true;
      this.log("All-in - cards face up for the runout", "ev");
    }
    if (S.stage === "preflop") this.revealStage("flop");
    else if (S.stage === "flop") this.revealStage("turn");
    else if (S.stage === "turn") this.revealStage("river");
    else this.showdown();
  }

  private firstInHandAfter(from: number): number {
    const S = this.require();
    let seat = from;
    for (let guard = 0; guard < this.N() + 1; guard += 1) {
      seat = (seat + 1) % this.N();
      const player = S.players[seat];
      if (player && this.inHand(player)) return seat;
    }
    return from;
  }

  private revealStage(next: Stage): void {
    const S = this.require();
    S.stage = next;
    S.phase = "reveal";
    this.publish();
    this.revealCards(next === "flop" ? 3 : 1, () => {
      const state = this.S;
      if (!state) return;
      state.phase = "betting";
      const first = this.firstInHandAfter(state.dealerIdx);
      this.proceed((first + this.N() - 1) % this.N());
    });
  }

  private revealCards(count: number, done: () => void): void {
    if (count <= 0) {
      this.deps.later(this.delay(250), done);
      return;
    }
    this.deps.later(this.delay(400), () => {
      const S = this.S;
      if (!S) return;
      const card = S.rigBoard.length > 0 ? S.rigBoard.shift() : S.deck.pop();
      if (card) S.community.push(card);
      const label = S.community.length === 3 ? "Flop" : S.community.length === 4 ? "Turn" : "River";
      this.log(`${label}: ${S.community.map(cardText).join(" ")}`, "ev");
      this.publish();
      this.revealCards(count - 1, done);
    });
  }

  private showdown(): void {
    const S = this.require();
    S.phase = "showdown";
    while (S.community.length < 5) {
      const card = S.rigBoard.length > 0 ? S.rigBoard.shift() : S.deck.pop();
      if (!card) break;
      S.community.push(card);
    }
    for (const player of S.players) if (this.inHand(player)) player.showed = true;
    this.log("Showdown", "ev");
    this.publish();
    this.deps.later(this.delay(900), () => this.settle());
  }

  private settle(): void {
    const S = this.require();
    const evaluations = S.players.map((player) =>
      this.inHand(player) ? evalBest(player.hole.concat(S.community)) : null,
    );
    const result = computePots(S.players, evaluations, S.dealerIdx);
    result.win.forEach((amount, index) => {
      const player = S.players[index];
      if (player && amount > 0) player.chips += amount;
    });
    for (const refund of result.refunds) {
      this.log(`Uncalled ${refund.amt} returned to ${S.players[refund.seat]?.name ?? "player"}`);
    }
    for (const part of result.parts) {
      const names = part.winners.map((index) => S.players[index]?.name ?? "?").join(" and ");
      if (part.winners.length === 1) {
        const winner = S.players[part.winners[0] ?? 0];
        if (winner) {
          this.log(
            `${names} ${this.verb(winner, "win")} ${part.label.toLowerCase()} of ${part.amt} with ${part.evName}`,
            winner.ai ? "bad" : "win",
          );
        }
      } else {
        this.log(`${names} split ${part.label.toLowerCase()} of ${part.amt} (${part.evName})`);
      }
    }

    let title = "Showdown";
    const only = result.parts[0];
    if (result.parts.length === 1 && only && only.winners.length === 1) {
      const winner = S.players[only.winners[0] ?? 0];
      if (winner) title = `${winner.name} ${this.verb(winner, "win")} ${only.amt}`;
    }
    const lines = result.parts.map(
      (part) =>
        `${part.label} ${part.amt} -> ${part.winners.map((index) => S.players[index]?.name ?? "?").join(", ")} (${part.evName})`,
    );
    for (const refund of result.refunds) {
      lines.push(`Uncalled ${refund.amt} back to ${S.players[refund.seat]?.name ?? "player"}`);
    }
    S.banner = { title, lines };
    this.finishHand();
  }

  private endHandByFold(): void {
    const S = this.require();
    S.phase = "handEnd";
    const winner = S.players[this.liveSeats()[0] ?? 0];
    const amount = this.potTotal();
    if (winner) {
      winner.chips += amount;
      this.log(
        `${winner.name} ${this.verb(winner, "take")} the pot of ${amount} - everyone folded`,
        winner.ai ? "bad" : "win",
      );
      S.banner = { title: `${winner.name} ${this.verb(winner, "win")} ${amount}`, lines: ["Everyone else folded."] };
    }
    this.finishHand();
  }

  private finishHand(): void {
    const S = this.require();
    S.phase = "handEnd";
    for (const player of S.players) {
      player.contributed = 0;
      player.betRound = 0;
      if (player.chips <= 0 && !player.out) {
        player.out = true;
        this.log(`${player.name} is busted out`, "bad");
      }
    }
    S.turnIdx = -1;
    if (this.deps.onlineTable?.active) {
      const alive = S.players.filter((player) => !player.out);
      if (alive.length <= 1) {
        S.phase = "over";
        S.over = { win: false, reason: "Match over" };
        S.banner = null;
        this.deps.onGameOver?.();
      }
      this.publish();
      return;
    }
    const me = S.players[0];
    if (!me) return;
    if (me.out) {
      S.phase = "over";
      S.over = { win: false, reason: "You lost your stack." };
      S.banner = null;
      this.deps.onGameOver?.();
    } else if (S.players.slice(1).every((player) => player.out)) {
      S.phase = "levelEnd";
      S.banner = null;
      this.deps.onLevelClear?.(S.level.num, S.cheatsUsed);
    }
    this.publish();
  }

  /* --------------------------- betting actions ---------------------------- */

  private doCall(index: number): void {
    const S = this.require();
    const player = S.players[index];
    if (!player) return;
    const toCall = Math.max(0, S.curBet - player.betRound);
    const added = Math.min(toCall, player.chips);
    player.chips -= added;
    player.betRound += added;
    player.contributed += added;
    if (player.chips === 0) player.allIn = true;
    player.acted = true;
    if (toCall <= 0) this.log(`${player.name} checks`);
    else if (added < toCall) this.log(`${player.name} calls all-in for ${player.betRound}`);
    else this.log(`${player.name} calls ${added}`);
    this.proceed(index);
  }

  private doFold(index: number): void {
    const S = this.require();
    const player = S.players[index];
    if (!player) return;
    player.folded = true;
    player.acted = true;
    this.log(`${player.name} folds`);
    if (this.liveSeats().length <= 1) {
      this.endHandByFold();
      return;
    }
    this.proceed(index);
  }

  private doRaise(index: number, to: number): void {
    const S = this.require();
    const player = S.players[index];
    if (!player) return;
    const maxTo = player.betRound + player.chips;
    let target = Math.min(Math.max(Math.floor(to) || 0, 0), maxTo);
    const minTo = S.curBet + S.minRaise;
    if (target > S.curBet && target < minTo && maxTo >= minTo) target = minTo;
    if (target <= S.curBet) {
      this.doCall(index);
      return;
    }
    const added = target - player.betRound;
    player.chips -= added;
    player.betRound = target;
    player.contributed += added;
    if (player.chips === 0) player.allIn = true;
    const increase = target - S.curBet;
    if (increase >= S.minRaise) S.minRaise = increase;
    S.curBet = target;
    S.players.forEach((other, seat) => {
      if (seat !== index) other.acted = false;
    });
    player.acted = true;
    this.log(
      `${player.name}${player.allIn ? " raises ALL-IN to " : " raises to "}${target}`,
      player.ai ? "bad" : "win",
    );
    this.proceed(index);
  }

  private aiMove(index: number): void {
    const S = this.S;
    if (!S || S.phase !== "betting" || S.turnIdx !== index) return;
    const player = S.players[index];
    if (!player || !player.ai || !this.canAct(player)) return;
    const toCall = Math.max(0, S.curBet - player.betRound);
    const strength = strengthOf(player.hole.concat(S.community));
    const action = aiDecide(
      strength,
      toCall,
      this.potTotal(),
      player.chips,
      this.rng(),
      player.style,
      S.cheats.timid,
    );
    if (action === "raise") {
      let target = S.curBet + Math.max(S.minRaise, Math.round(this.potTotal() * (0.5 + this.rng() * 0.6)));
      if (strength >= 0.55 && this.rng() < 0.25) target = player.betRound + player.chips;
      this.doRaise(index, target);
    } else if (action === "call") {
      this.doCall(index);
    } else {
      this.doFold(index);
    }
  }

  /* ------------------------------- public API ----------------------------- */

  /** Human action for seat 0; returns false when it is not your turn. */
  act(kind: "fold" | "call" | "raise" | "allin", to?: number): boolean {
    return this.actFor(0, kind, to);
  }

  /** Same action for any seat; the online host validates the acting seat. */
  actFor(seat: number, kind: "fold" | "call" | "raise" | "allin", to?: number): boolean {
    const S = this.require();
    if (S.phase !== "betting" || S.turnIdx !== seat) return false;
    const player = S.players[seat];
    if (!player || !this.canAct(player)) return false;
    if (!this.deps.onlineTable?.active && player.ai) return false;
    if (kind === "fold") this.doFold(seat);
    else if (kind === "call") this.doCall(seat);
    else if (kind === "allin") this.doRaise(seat, player.betRound + player.chips);
    else this.doRaise(seat, to ?? 0);
    return true;
  }

  setCheat(key: keyof CheatState, on: boolean): void {
    const S = this.require();
    S.cheats[key] = on;
    if (on && key !== "turbo") S.cheatsUsed = true;
    this.log(`Cheat: ${key} ${on ? "on" : "off"}`, "ev");
    this.publish();
  }

  addChips(): void {
    const S = this.require();
    if (S.phase === "over") return;
    const me = S.players[0];
    if (me) me.chips += 1000;
    S.cheatsUsed = true;
    this.log("Cheat: +1000 chips", "ev");
    this.publish();
  }

  forceFold(): void {
    const S = this.require();
    if (S.phase !== "betting") return;
    const me = S.players[0];
    if (!me || !this.inHand(me)) return;
    S.players.forEach((player, index) => {
      if (index !== 0 && this.inHand(player)) {
        player.folded = true;
        player.acted = true;
      }
    });
    S.cheatsUsed = true;
    this.log("Cheat: all rivals fold", "ev");
    this.endHandByFold();
  }
}

/* ------------------------------ presentation ---------------------------- */

export interface Advice {
  text: string;
  tone: "good" | "mid" | "bad";
}

/** Coach hint shown under your cards (legacy advice()). */
export function adviceFor(hole: readonly Card[], community: readonly Card[]): Advice {
  const all = hole.concat(community);
  if (all.length < 5) {
    const value = holeStrength(hole);
    if (value >= 0.2) return { text: "Premium - raise it", tone: "good" };
    if (value >= 0.15) return { text: "Good - call or raise", tone: "good" };
    if (value >= 0.115) return { text: "Playable - see a cheap flop", tone: "mid" };
    return { text: "Weak - fold to pressure", tone: "bad" };
  }
  const value = strengthOf(all);
  if (value >= 0.6) return { text: "Monster - raise big", tone: "good" };
  if (value >= 0.42) return { text: "Strong - raise", tone: "good" };
  if (value >= 0.28) return { text: "Good - call, raise if cheap", tone: "good" };
  if (value >= 0.17) return { text: "Okay - call small bets", tone: "mid" };
  if (value >= 0.12) return { text: "Weak - check or fold", tone: "bad" };
  return { text: "Very weak - fold to any bet", tone: "bad" };
}

/** Current made hand (or preflop nickname) for the player panel. */
export function describeHand(hole: readonly Card[], community: readonly Card[]): string {
  if (hole.length === 0) return "";
  const all = hole.concat(community);
  if (all.length >= 5) return evalBest(all).name;
  const a = hole[0];
  const b = hole[1];
  if (!a || !b) return "";
  const high = Math.max(a.r, b.r);
  const low = Math.min(a.r, b.r);
  if (a.r === b.r) return `Pocket ${plural(a.r)}`;
  return `${RANK_NAMES[high] ?? "?"}-${RANK_NAMES[low] ?? "?"}${a.s === b.s ? " suited" : ""}`;
}

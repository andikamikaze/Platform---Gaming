/*
 * Pure Domino rules, scoring and AI, ported from Gaming/domino.js.
 * No Phaser, no DOM: shared by the scene, the campaign validator and the
 * unit tests. Three legacy modes are kept: Draw, Block and All Fives.
 */

export const TARGET = 100;
export const MAX_PIP = 6;
export const SET_SIZE = 28;
export const HAND_SIZE = 7;

export type Seat = 0 | 1;
export type Side = "L" | "R";
export type DominoMode = "draw" | "block" | "fives";
export type DominoAi = "easy" | "normal" | "hard";
export type RandomFn = () => number;

export interface DominoTile {
  a: number;
  b: number;
}

/** One tile as it sits in the open chain, left-to-right. */
export interface ChainEntry {
  L: number;
  R: number;
}

export interface DominoMove {
  side: Side;
  tileIdx: number;
}

export type LastAction =
  | { by: Seat; kind: "play"; a: number; b: number; gained: number }
  | { by: Seat; kind: "draw"; drew: number }
  | { by: Seat; kind: "drawpass"; drew: number }
  | { by: Seat; kind: "pass" }
  | { by: Seat; kind: "skip" }
  | { by: Seat; kind: "cheat" };

export interface EndInfo {
  kind: "domino" | "locked" | "target";
  winner: Seat | null;
  pips: [number, number];
  gained: number;
}

/** Fully serialisable round state (same shape the legacy game kept). */
export interface DominoRound {
  mode: DominoMode;
  hands: [DominoTile[], DominoTile[]];
  boneyard: DominoTile[];
  chain: ChainEntry[];
  leftEnd: number | null;
  rightEnd: number | null;
  turn: Seat;
  score: [number, number];
  roundPoints: [number, number];
  passes: number;
  over: boolean;
  winner: Seat | null;
  locked: boolean;
  round: number;
  last: LastAction | null;
  endInfo: EndInfo | null;
  ai: DominoAi;
}

export type DominoObjective =
  | { type: "win" }
  | { type: "win_margin"; margin: number }
  | { type: "score_round"; points: number };

/* --------------------------------- helpers -------------------------------- */

export function tilePips(tile: DominoTile): number {
  return tile.a + tile.b;
}

export function handPips(hand: readonly DominoTile[]): number {
  return hand.reduce((total, tile) => total + tilePips(tile), 0);
}

export function roundToFive(value: number): number {
  return Math.round(value / 5) * 5;
}

export function otherSeat(seat: Seat): Seat {
  return seat === 0 ? 1 : 0;
}

/** Mulberry32: the same seeded RNG the legacy campaign used. */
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

export function shuffleSeeded<T>(items: readonly T[], random: RandomFn): T[] {
  const copy = items.slice();
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    const a = copy[index];
    const b = copy[swap];
    if (a === undefined || b === undefined) continue;
    copy[index] = b;
    copy[swap] = a;
  }
  return copy;
}

/** The double-six set: 28 tiles, a <= b. */
export function makeSet(): DominoTile[] {
  const tiles: DominoTile[] = [];
  for (let a = 0; a <= MAX_PIP; a += 1) {
    for (let b = a; b <= MAX_PIP; b += 1) tiles.push({ a, b });
  }
  return tiles;
}

/* --------------------------------- dealing -------------------------------- */

export interface DealOptions {
  seed?: number;
  turn?: Seat | "random";
  ai?: DominoAi;
  round?: number;
  score?: readonly [number, number];
  random?: RandomFn;
}

/**
 * Deals one round: 7 tiles each, 14 in the boneyard. A seed makes the deal
 * deterministic (campaign), otherwise the injected random source is used.
 */
export function dealRound(mode: DominoMode, options: DealOptions = {}): DominoRound {
  const random = options.random ?? Math.random;
  const deck =
    options.seed !== undefined
      ? shuffleSeeded(makeSet(), mulberry32((options.seed | 0) || 1))
      : shuffleSeeded(makeSet(), random);

  let turn: Seat;
  if (options.turn === 0 || options.turn === 1) {
    turn = options.turn;
  } else {
    const pick = options.seed !== undefined ? mulberry32(options.seed + 999)() : random();
    turn = pick < 0.5 ? 0 : 1;
  }

  const score = options.score ?? [0, 0];
  return {
    mode,
    hands: [deck.slice(0, HAND_SIZE), deck.slice(HAND_SIZE, HAND_SIZE * 2)],
    boneyard: deck.slice(HAND_SIZE * 2),
    chain: [],
    leftEnd: null,
    rightEnd: null,
    turn,
    score: [score[0], score[1]],
    roundPoints: [0, 0],
    passes: 0,
    over: false,
    winner: null,
    locked: false,
    round: options.round ?? 1,
    last: null,
    endInfo: null,
    ai: options.ai ?? "normal",
  };
}

/* ---------------------------------- rules --------------------------------- */

/** Every legal (tile, side) pair for one seat. An empty chain accepts any tile. */
export function playable(state: DominoRound, seat: Seat): DominoMove[] {
  const moves: DominoMove[] = [];
  const hand = state.hands[seat];
  if (!state.chain.length) {
    hand.forEach((_tile, tileIdx) => moves.push({ side: "R", tileIdx }));
    return moves;
  }
  hand.forEach((tile, tileIdx) => {
    if (tile.a === state.leftEnd || tile.b === state.leftEnd) moves.push({ side: "L", tileIdx });
    if (tile.a === state.rightEnd || tile.b === state.rightEnd) moves.push({ side: "R", tileIdx });
  });
  return moves;
}

export interface PlaceResult {
  state: DominoRound | null;
  gained: number;
  tile: DominoTile | null;
}

/** Places a tile for `seat`; returns the next state or a null state when illegal. */
export function placeTile(
  state: DominoRound,
  seat: Seat,
  tileIdx: number,
  side: Side,
): PlaceResult {
  if (!playable(state, seat).some((move) => move.tileIdx === tileIdx && move.side === side)) {
    return { state: null, gained: 0, tile: null };
  }
  const hand = state.hands[seat].slice();
  const tile = hand.splice(tileIdx, 1)[0];
  if (!tile) return { state: null, gained: 0, tile: null };
  const hands: [DominoTile[], DominoTile[]] = [state.hands[0].slice(), state.hands[1].slice()];
  hands[seat] = hand;

  const chain = state.chain.map((entry) => ({ ...entry }));
  let left = state.leftEnd;
  let right = state.rightEnd;
  if (!chain.length) {
    chain.push({ L: tile.a, R: tile.b });
    left = tile.a;
    right = tile.b;
  } else if (side === "L") {
    const entry = tile.a === left ? { L: tile.b, R: tile.a } : { L: tile.a, R: tile.b };
    chain.unshift(entry);
    left = entry.L;
  } else {
    const entry = tile.a === right ? { L: tile.a, R: tile.b } : { L: tile.b, R: tile.a };
    chain.push(entry);
    right = entry.R;
  }

  let gained = 0;
  if (state.mode === "fives") {
    const total = (left ?? 0) + (right ?? 0);
    if (total > 0 && total % 5 === 0) gained = total;
  }

  const score: [number, number] = [state.score[0], state.score[1]];
  const roundPoints: [number, number] = [state.roundPoints[0], state.roundPoints[1]];
  if (gained) {
    score[seat] += gained;
    roundPoints[seat] += gained;
  }

  return {
    state: {
      ...state,
      hands,
      chain,
      leftEnd: left,
      rightEnd: right,
      score,
      roundPoints,
      passes: 0,
      turn: otherSeat(seat),
      last: { by: seat, kind: "play", a: tile.a, b: tile.b, gained },
    },
    gained,
    tile,
  };
}

export interface DrawResult {
  state: DominoRound;
  drew: number;
  stuck: boolean;
}

/** One tap: draw until something fits, or the boneyard runs dry. */
export function drawAuto(state: DominoRound, seat: Seat): DrawResult {
  const hands: [DominoTile[], DominoTile[]] = [state.hands[0].slice(), state.hands[1].slice()];
  const boneyard = state.boneyard.slice();
  let current: DominoRound = { ...state, hands, boneyard };
  let drew = 0;
  while (boneyard.length && !playable(current, seat).length) {
    const tile = boneyard.shift();
    if (!tile) break;
    hands[seat].push(tile);
    drew += 1;
  }
  current = { ...current, last: { by: seat, kind: "draw", drew } };
  return { state: current, drew, stuck: !playable(current, seat).length };
}

/** Passes the turn; two passes in a row lock the round and score the pips. */
export function passTurn(state: DominoRound): DominoRound {
  const passes = state.passes + 1;
  const next: DominoRound = {
    ...state,
    passes,
    turn: otherSeat(state.turn),
    last: { by: state.turn, kind: "pass" },
  };
  if (passes >= 2) {
    const pips: [number, number] = [handPips(state.hands[0]), handPips(state.hands[1])];
    const winner: Seat | null = pips[0] < pips[1] ? 0 : pips[1] < pips[0] ? 1 : null;
    return finishRound(next, winner, "locked");
  }
  return next;
}

/** Closes the round: a player emptied their hand or the board locked. */
export function finishRound(
  state: DominoRound,
  winner: Seat | null,
  kind: "domino" | "locked",
): DominoRound {
  const pips: [number, number] = [handPips(state.hands[0]), handPips(state.hands[1])];
  const score: [number, number] = [state.score[0], state.score[1]];
  const roundPoints: [number, number] = [state.roundPoints[0], state.roundPoints[1]];
  let gained = 0;
  if (state.mode === "fives" && winner !== null) {
    gained = roundToFive(pips[otherSeat(winner)]);
    score[winner] += gained;
    roundPoints[winner] += gained;
  }
  return {
    ...state,
    score,
    roundPoints,
    over: true,
    winner,
    locked: kind === "locked",
    endInfo: { kind, winner, pips, gained },
  };
}

/** All Fives: the round stops as soon as a seat reaches the target score. */
export function finishOnTarget(state: DominoRound, seat: Seat, gained: number): DominoRound {
  return {
    ...state,
    over: true,
    winner: seat,
    endInfo: {
      kind: "target",
      winner: seat,
      pips: [handPips(state.hands[0]), handPips(state.hands[1])],
      gained,
    },
  };
}

/* ----------------------------------- AI ----------------------------------- */

/** Heuristic used by the bot and the hint: score gain, shed pips, love doubles. */
export function bestMove(state: DominoRound, seat: Seat): DominoMove | null {
  const moves = playable(state, seat);
  let best: DominoMove | null = null;
  let bestValue = Number.NEGATIVE_INFINITY;
  for (const move of moves) {
    const result = placeTile(state, seat, move.tileIdx, move.side);
    if (!result.state) continue;
    const tile = state.hands[seat][move.tileIdx];
    if (!tile) continue;
    const value = result.gained * 100 + tilePips(tile) + (tile.a === tile.b ? 5 : 0);
    if (value > bestValue) {
      bestValue = value;
      best = move;
    }
  }
  return best;
}

/** Legacy bot personalities: easy blunders often, normal sometimes, hard never. */
export function pickBotMove(
  state: DominoRound,
  seat: Seat,
  random: RandomFn = Math.random,
): DominoMove | null {
  const moves = playable(state, seat);
  if (!moves.length) return null;
  const ai = state.ai;
  if (ai === "easy") {
    if (random() < 0.55) return moves[Math.floor(random() * moves.length)] ?? moves[0] ?? null;
    return bestMove(state, seat);
  }
  if (ai === "normal") {
    if (random() < 0.15) return moves[Math.floor(random() * moves.length)] ?? moves[0] ?? null;
    return bestMove(state, seat);
  }
  return bestMove(state, seat);
}

/* -------------------------------- objective ------------------------------- */

export function objectiveMet(
  state: DominoRound,
  objective: DominoObjective,
  seat: Seat,
): boolean {
  const end = state.endInfo;
  if (!end) return false;
  if (objective.type === "score_round") return state.roundPoints[seat] >= objective.points;
  if (end.winner !== seat) return false;
  if (objective.type === "win_margin") {
    const mine = end.pips[seat];
    const theirs = end.pips[otherSeat(seat)];
    return theirs - mine >= objective.margin;
  }
  return true;
}

export function objectiveText(objective: DominoObjective | null | undefined): string {
  if (!objective) return "Win the round";
  if (objective.type === "win_margin") return `Win by margin ${objective.margin}+ pips`;
  if (objective.type === "score_round") return `Score ${objective.points}+ points this round`;
  return "Win the round";
}

/* --------------------------------- playout -------------------------------- */

export interface PlayoutSetup {
  mode: DominoMode;
  seed: number;
  turn: Seat;
  ai: DominoAi;
}

export interface PlayoutSummary {
  plies: number;
  over: boolean;
  winner: Seat | null;
  kind: EndInfo["kind"] | null;
  score: [number, number];
  roundPoints: [number, number];
  remaining: [number, number];
}

/**
 * Deterministic best-vs-best playout of one round. Proves a level's seeded
 * deal is legal and reaches a terminal position (used by the campaign
 * validator; objective balance is a tuning question, not a search).
 */
export function playOutRound(setup: PlayoutSetup, maxPlies = 400): PlayoutSummary {
  let state = dealRound(setup.mode, { seed: setup.seed, turn: setup.turn, ai: setup.ai });
  let plies = 0;
  while (!state.over && plies < maxPlies) {
    plies += 1;
    const seat = state.turn;
    const moves = playable(state, seat);
    if (moves.length) {
      const move = bestMove(state, seat) ?? moves[0];
      if (!move) break;
      const placed = placeTile(state, seat, move.tileIdx, move.side);
      if (!placed.state) break;
      state = placed.state;
      if (!state.hands[seat].length) state = finishRound(state, seat, "domino");
      else if (state.mode === "fives" && state.score[seat] >= TARGET) {
        state = finishOnTarget(state, seat, placed.gained);
      }
    } else if (state.mode === "draw" && state.boneyard.length) {
      const drawn = drawAuto(state, seat);
      state = drawn.stuck ? passTurn(drawn.state) : drawn.state;
    } else {
      state = passTurn(state);
    }
  }
  return {
    plies,
    over: state.over,
    winner: state.winner,
    kind: state.endInfo?.kind ?? null,
    score: state.score,
    roundPoints: state.roundPoints,
    remaining: [state.hands[0].length, state.hands[1].length],
  };
}

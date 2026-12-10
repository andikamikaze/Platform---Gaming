/*
 * Pure Uno rules, AI and seeded deal generator, ported from Gaming/uno.js.
 * No Phaser, no DOM: shared by the scene, the campaign validator and tests.
 */

export const COLORS = ["red", "yellow", "green", "blue"] as const;
export type UnoColor = (typeof COLORS)[number];
export type UnoCardColor = UnoColor | "wild";
export type UnoKind = "num" | "skip" | "rev" | "draw2" | "wild" | "wild4";
export type RandomFn = () => number;

export interface UnoCard {
  color: UnoCardColor;
  kind: UnoKind;
  /** Only present on number cards (0-9). */
  rank?: number;
}

export interface UnoPlayer {
  name: string;
  ai: boolean;
  hand: UnoCard[];
  calledUno: boolean;
}

export type UnoWinReason = "shed" | "stalemate" | "cheat";

/** Fully serialisable round state (same shape the legacy game kept). */
export interface UnoState {
  nPlayers: number;
  players: UnoPlayer[];
  deck: UnoCard[];
  discard: UnoCard[];
  turn: number;
  dir: 1 | -1;
  currentColor: UnoColor;
  phase: "play" | "over";
  winner: number | null;
  winReason: UnoWinReason | null;
  /** 0 casual, 1 smart, 2 sharp. */
  skill: number;
  starter: number;
  cheated: boolean;
  lastAction: string;
}

/* --------------------------------- helpers -------------------------------- */

export function cap(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export function isWild(card: UnoCard): boolean {
  return card.kind === "wild" || card.kind === "wild4";
}

/** Stable key for deck-integrity checks (a standard deck has duplicate keys). */
export function cardKey(card: UnoCard): string {
  return `${card.color}|${card.kind}|${card.rank ?? ""}`;
}

export function cardLabel(card: UnoCard): string {
  if (card.kind === "num") return `${cap(card.color)} ${card.rank ?? 0}`;
  if (card.kind === "skip") return `${cap(card.color)} Skip`;
  if (card.kind === "rev") return `${cap(card.color)} Reverse`;
  if (card.kind === "draw2") return `${cap(card.color)} Draw Two`;
  if (card.kind === "wild") return "Wild";
  return "Wild Draw Four";
}

/** Short centre/corner glyph used by the table renderer. */
export function cardGlyph(card: UnoCard): string {
  if (card.kind === "num") return String(card.rank ?? 0);
  if (card.kind === "skip") return "\u2298";
  if (card.kind === "rev") return "\u21c4";
  if (card.kind === "draw2") return "+2";
  if (card.kind === "wild") return "W";
  return "+4";
}

/** Mulberry32: the same seeded RNG the legacy campaign used. */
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

export function shuffle<T>(items: readonly T[], random: RandomFn = Math.random): T[] {
  const copy = items.slice();
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const a = copy[i];
    const b = copy[j];
    if (a === undefined || b === undefined) continue;
    copy[i] = b;
    copy[j] = a;
  }
  return copy;
}

/** Standard 108-card Uno deck. */
export function makeDeck(): UnoCard[] {
  const deck: UnoCard[] = [];
  for (const color of COLORS) {
    deck.push({ color, kind: "num", rank: 0 });
    for (let rank = 1; rank <= 9; rank += 1) {
      deck.push({ color, kind: "num", rank }, { color, kind: "num", rank });
    }
    for (const kind of ["skip", "rev", "draw2"] as const) {
      deck.push({ color, kind }, { color, kind });
    }
  }
  for (let i = 0; i < 4; i += 1) {
    deck.push({ color: "wild", kind: "wild" }, { color: "wild", kind: "wild4" });
  }
  return deck;
}

/* --------------------------------- dealing -------------------------------- */

export interface UnoDeal {
  deck: UnoCard[];
  hands: UnoCard[][];
  first: UnoCard;
  starter: number;
}

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 4;

export function clampPlayers(value: number): number {
  return Math.max(MIN_PLAYERS, Math.min(MAX_PLAYERS, Math.trunc(value) || MIN_PLAYERS));
}

/**
 * Legacy campaign deal: shuffle, deal 7 cards per player, flip a number card.
 * Retries up to 80 deals so the opening is playable (player 0 has two playable
 * cards and two colors, every opponent has one option) and falls back to the
 * best-scoring attempt. The starter is drawn from the same seeded stream.
 */
export function generateDeal(seed: number, nPlayers: number): UnoDeal {
  const count = clampPlayers(nPlayers);
  const random = mulberry32(seed);
  let best: UnoDeal | null = null;
  let bestScore = -1;

  for (let attempt = 0; attempt < 80; attempt += 1) {
    const deck = shuffle(makeDeck(), random);
    const hands: UnoCard[][] = [];
    for (let i = 0; i < count; i += 1) hands.push(deck.splice(0, 7));
    const firstIndex = deck.findIndex((card) => card.kind === "num");
    if (firstIndex < 0) continue;
    const first = deck.splice(firstIndex, 1)[0];
    if (!first) continue;
    const counts = hands.map(
      (hand) => hand.filter((card) => canPlay(card, first, colorOf(first))).length,
    );
    const firstHand = hands[0] ?? [];
    const myColors = new Set(firstHand.filter((card) => card.color !== "wild").map((card) => card.color));
    const candidate: UnoDeal = { deck, hands, first, starter: 0 };
    if (
      (counts[0] ?? 0) >= 2 &&
      counts.slice(1).every((value) => value >= 1) &&
      myColors.size >= 2
    ) {
      best = candidate;
      break;
    }
    const score = Math.min(...counts) * 10 + (counts[0] ?? 0);
    if (score > bestScore) {
      bestScore = score;
      best = candidate;
    }
  }

  if (!best) throw new Error("Could not deal an Uno round");
  best.starter = Math.floor(random() * count);
  return best;
}

/* ---------------------------------- rules --------------------------------- */

export function colorOf(card: UnoCard): UnoColor {
  return card.color === "wild" ? "red" : card.color;
}

/** Legacy match rule: same color, same number, or same action symbol; wilds fit. */
export function canPlay(card: UnoCard | undefined, top: UnoCard | undefined, color: UnoColor): boolean {
  if (!card || !top) return false;
  if (isWild(card)) return true;
  if (card.color === color) return true;
  if (card.kind === "num" && top.kind === "num" && card.rank === top.rank) return true;
  if (card.kind !== "num" && card.kind === top.kind) return true;
  return false;
}

/* ----------------------------------- AI ----------------------------------- */

/**
 * Legacy bot brain. Skill 0 sometimes plays a random legal card, skill 1
 * plays the heuristic best card, skill 2 also counts its dominant color.
 */
export function aiPick(
  hand: readonly UnoCard[],
  top: UnoCard,
  color: UnoColor,
  oppMin: number | null,
  skill = 1,
  random: RandomFn = Math.random,
): number {
  const playable: number[] = [];
  for (let i = 0; i < hand.length; i += 1) {
    const card = hand[i];
    if (card && canPlay(card, top, color)) playable.push(i);
  }
  if (!playable.length) return -1;
  if (skill <= 0 && random() < 0.5) {
    return playable[Math.floor(random() * playable.length)] ?? -1;
  }
  const threat = (oppMin === null ? 99 : oppMin) <= 2;
  const counts: Record<UnoColor, number> = { red: 0, yellow: 0, green: 0, blue: 0 };
  if (skill >= 2) {
    for (const card of hand) if (card.color !== "wild") counts[card.color] += 1;
  }
  let best = -1;
  let bestScore = Number.NEGATIVE_INFINITY;
  for (const index of playable) {
    const card = hand[index];
    if (!card) continue;
    let score: number;
    if (threat) {
      if (card.kind === "draw2") score = 40;
      else if (card.kind === "wild4") score = 39;
      else if (card.kind === "skip") score = 38;
      else if (card.kind === "rev") score = 24;
      else if (card.kind === "num") score = 10 + (card.rank ?? 0) * 0.5;
      else score = 5;
    } else if (card.kind === "num") {
      score = card.color === color ? 20 + (card.rank ?? 0) : 8 + (card.rank ?? 0) * 0.5;
    } else if (card.kind === "draw2") score = card.color === color ? 16 : 7;
    else if (card.kind === "skip") score = card.color === color ? 15 : 6.5;
    else if (card.kind === "rev") score = card.color === color ? 14 : 6;
    else score = card.kind === "wild" ? 2 : 1;
    if (skill >= 2) {
      if (card.color !== "wild") score += counts[card.color] * 0.8;
      if (isWild(card) && hand.length <= 3) score += 6;
    }
    if (score > bestScore) {
      bestScore = score;
      best = index;
    }
  }
  return best;
}

/** Picks the color the hand holds most of (legacy aiColorChoice). */
export function aiColorChoice(hand: readonly UnoCard[]): UnoColor {
  const counts: Record<UnoColor, number> = { red: 0, yellow: 0, green: 0, blue: 0 };
  for (const card of hand) if (card.color !== "wild") counts[card.color] += 1;
  let best: UnoColor = "red";
  let bestCount = -1;
  for (const color of COLORS) {
    if (counts[color] > bestCount) {
      bestCount = counts[color];
      best = color;
    }
  }
  return best;
}

/* ------------------------------- round setup ------------------------------- */

export interface RoundConfig {
  seed: number;
  nPlayers: number;
  skill: number;
  names?: readonly string[];
  humanSeats?: readonly number[];
}

export function defaultPlayerName(seat: number): string {
  return ["You", "Ada", "Ben", "Cleo"][seat] ?? `Player ${seat + 1}`;
}

export function createRound(config: RoundConfig): UnoState {
  const nPlayers = clampPlayers(config.nPlayers);
  const deal = generateDeal(config.seed, nPlayers);
  const humans = new Set(config.humanSeats ?? [0]);
  const players: UnoPlayer[] = deal.hands.map((hand, seat) => ({
    name: config.names?.[seat] ?? defaultPlayerName(seat),
    ai: !humans.has(seat),
    hand,
    calledUno: false,
  }));
  const starterName = players[deal.starter]?.name ?? "Player";
  return {
    nPlayers,
    players,
    deck: deal.deck,
    discard: [deal.first],
    turn: deal.starter,
    dir: 1,
    currentColor: colorOf(deal.first),
    phase: "play",
    winner: null,
    winReason: null,
    skill: Math.max(0, Math.min(2, Math.trunc(config.skill))),
    starter: deal.starter,
    cheated: false,
    lastAction: `${starterName} goes first`,
  };
}

export function topCard(state: UnoState): UnoCard {
  const card = state.discard[state.discard.length - 1];
  if (!card) throw new Error("Discard pile is empty");
  return card;
}

export function advanceSeat(state: Pick<UnoState, "dir" | "nPlayers">, seat: number, steps: number): number {
  let next = seat;
  for (let step = 0; step < steps; step += 1) {
    next = (next + state.dir + state.nPlayers) % state.nPlayers;
  }
  return next;
}

/* ------------------------------ engine internals --------------------------- */

interface DrawOutcome {
  deck: UnoCard[];
  discard: UnoCard[];
  players: UnoPlayer[];
  got: UnoCard[];
}

function refillDeck(
  deck: UnoCard[],
  discard: UnoCard[],
  random: RandomFn,
): { deck: UnoCard[]; discard: UnoCard[] } {
  if (discard.length <= 1) return { deck, discard };
  const top = discard[discard.length - 1];
  const rest = discard.slice(0, -1);
  return { deck: shuffle(rest, random), discard: top ? [top] : [] };
}

function drawCards(
  deck: UnoCard[],
  discard: UnoCard[],
  players: UnoPlayer[],
  seat: number,
  count: number,
  random: RandomFn,
): DrawOutcome {
  const nextPlayers = players.map((player) => ({ ...player, hand: player.hand.slice() }));
  const player = nextPlayers[seat];
  let nextDeck = deck.slice();
  let nextDiscard = discard.slice();
  const got: UnoCard[] = [];
  if (!player) return { deck: nextDeck, discard: nextDiscard, players: nextPlayers, got };
  for (let drawn = 0; drawn < count; drawn += 1) {
    if (!nextDeck.length) {
      const refilled = refillDeck(nextDeck, nextDiscard, random);
      nextDeck = refilled.deck;
      nextDiscard = refilled.discard;
    }
    if (!nextDeck.length) break;
    const card = nextDeck.pop();
    if (!card) break;
    player.hand.push(card);
    player.calledUno = player.hand.length === 1;
    got.push(card);
  }
  return { deck: nextDeck, discard: nextDiscard, players: nextPlayers, got };
}

/** Draws `count` cards into one seat (used by cheats as well as the engine). */
export function drawInto(state: UnoState, seat: number, count: number, random: RandomFn = Math.random): UnoState {
  const outcome = drawCards(state.deck, state.discard, state.players, seat, count, random);
  return {
    ...state,
    deck: outcome.deck,
    discard: outcome.discard,
    players: outcome.players,
  };
}

export function checkStalemate(state: UnoState): UnoState {
  if (state.phase === "over") return state;
  if (state.deck.length || state.discard.length > 1) return state;
  const top = topCard(state);
  if (state.players.some((player) => player.hand.some((card) => canPlay(card, top, state.currentColor)))) {
    return state;
  }
  let winner = 0;
  for (let seat = 1; seat < state.players.length; seat += 1) {
    const player = state.players[seat];
    const leader = state.players[winner];
    if (player && leader && player.hand.length < leader.hand.length) winner = seat;
  }
  return {
    ...state,
    phase: "over",
    winner,
    winReason: "stalemate",
    lastAction: "The piles ran dry - fewest cards wins",
  };
}

export interface PlayOptions {
  color?: UnoColor;
  /** Free-play cheat: ignore color/number matching. */
  free?: boolean;
  random?: RandomFn;
}

/** Plays one card for `seat`; returns the next state or null when illegal. */
export function applyPlay(state: UnoState, seat: number, index: number, options: PlayOptions = {}): UnoState | null {
  if (state.phase !== "play" || state.turn !== seat) return null;
  const source = state.players[seat];
  const card = source?.hand[index];
  if (!source || !card) return null;
  if (!options.free && !canPlay(card, topCard(state), state.currentColor)) return null;

  let players = state.players.map((player) => ({ ...player, hand: player.hand.slice() }));
  const actor = players[seat];
  if (!actor) return null;
  actor.hand.splice(index, 1);
  actor.calledUno = actor.hand.length === 1;

  let deck = state.deck.slice();
  let discard = [...state.discard, card];
  const color: UnoColor = isWild(card) ? (options.color ?? "red") : card.color === "wild" ? "red" : card.color;
  let message = `${actor.name} played ${cardLabel(card)}`;
  if (isWild(card)) message += ` -> ${cap(color)}`;

  if (!actor.hand.length) {
    return {
      ...state,
      players,
      deck,
      discard,
      currentColor: color,
      phase: "over",
      winner: seat,
      winReason: "shed",
      lastAction: `${message} - round over`,
    };
  }

  const random = options.random ?? Math.random;
  let dir = state.dir;
  let skip = 0;
  const victimSeat = advanceSeat(state, seat, 1);
  const victim = players[victimSeat];
  if (card.kind === "skip") {
    skip = 1;
    message += ` - ${victim?.name ?? "next player"} skipped`;
  } else if (card.kind === "rev") {
    dir = state.dir === 1 ? -1 : 1;
    if (state.nPlayers === 2) skip = 1;
    message += " - direction reversed";
  } else if (card.kind === "draw2") {
    const outcome = drawCards(deck, discard, players, victimSeat, 2, random);
    deck = outcome.deck;
    discard = outcome.discard;
    players = outcome.players;
    skip = 1;
    message += ` - ${victim?.name ?? "next player"} +2 & skipped`;
  } else if (card.kind === "wild4") {
    const outcome = drawCards(deck, discard, players, victimSeat, 4, random);
    deck = outcome.deck;
    discard = outcome.discard;
    players = outcome.players;
    skip = 1;
    message += ` - ${victim?.name ?? "next player"} +4 & skipped`;
  }
  if (actor.hand.length === 1) message += " - UNO!";

  const next: UnoState = {
    ...state,
    players,
    deck,
    discard,
    dir,
    currentColor: color,
    turn: advanceSeat({ dir, nPlayers: state.nPlayers }, seat, 1 + skip),
    lastAction: message,
  };
  return checkStalemate(next);
}

/** Draws one card; a matching card is auto-played (legacy simplification). */
export function applyDraw(state: UnoState, seat: number, random: RandomFn = Math.random): UnoState | null {
  if (state.phase !== "play" || state.turn !== seat) return null;
  const outcome = drawCards(state.deck, state.discard, state.players, seat, 1, random);
  const name = state.players[seat]?.name ?? "Player";
  if (!outcome.got.length) {
    return checkStalemate({
      ...state,
      deck: outcome.deck,
      discard: outcome.discard,
      players: outcome.players,
      turn: advanceSeat(state, seat, 1),
      lastAction: `${name} could not draw - turn passes`,
    });
  }
  const drawn = outcome.got[0];
  const intermediate: UnoState = {
    ...state,
    deck: outcome.deck,
    discard: outcome.discard,
    players: outcome.players,
  };
  if (drawn && canPlay(drawn, topCard(intermediate), state.currentColor)) {
    const hand = outcome.players[seat]?.hand ?? [];
    const index = hand.length - 1;
    const color = isWild(drawn)
      ? aiColorChoice(hand.filter((_, position) => position !== index))
      : undefined;
    const played = applyPlay(intermediate, seat, index, { color, random });
    if (played) {
      const label = cardLabel(drawn);
      const suffix = isWild(drawn) ? ` -> ${cap(played.currentColor)}` : "";
      const ending = played.phase === "over" ? " - round over" : "";
      return { ...played, lastAction: `${name} drew & auto-played ${label}${suffix}${ending}` };
    }
  }
  return checkStalemate({
    ...intermediate,
    turn: advanceSeat(state, seat, 1),
    lastAction: `${name} drew a card - turn passes`,
  });
}

/** One bot decision: play the AI's pick or draw. */
export function botPlay(state: UnoState, seat: number, random: RandomFn = Math.random): UnoState | null {
  if (state.phase !== "play" || state.turn !== seat) return null;
  const player = state.players[seat];
  if (!player) return null;
  let oppMin = 99;
  for (let i = 0; i < state.players.length; i += 1) {
    if (i === seat) continue;
    const other = state.players[i];
    if (other) oppMin = Math.min(oppMin, other.hand.length);
  }
  const index = aiPick(player.hand, topCard(state), state.currentColor, oppMin, state.skill, random);
  if (index >= 0) {
    const card = player.hand[index];
    const color = card && isWild(card) ? aiColorChoice(player.hand.filter((_, k) => k !== index)) : undefined;
    const played = applyPlay(state, seat, index, { color, random });
    if (played) return played;
  }
  return applyDraw(state, seat, random);
}

/* --------------------------------- playout -------------------------------- */

export interface PlayoutConfig {
  seed: number;
  players: number;
  skill: number;
}

export interface PlayoutSummary {
  steps: number;
  over: boolean;
  winner: number | null;
  handCounts: number[];
}

/**
 * Deterministic all-bot playout of one level deal. Proves the seeded deal is
 * legal and reaches a terminal position (used by the campaign validator).
 */
export function playOutRound(config: PlayoutConfig, maxSteps = 1500): PlayoutSummary {
  const random = mulberry32((config.seed ^ 0x9e3779b9) >>> 0);
  let state = createRound({ seed: config.seed, nPlayers: config.players, skill: config.skill });
  let steps = 0;
  while (state.phase === "play" && steps < maxSteps) {
    steps += 1;
    const next = botPlay(state, state.turn, random);
    if (!next) break;
    state = next;
  }
  return {
    steps,
    over: state.phase === "over",
    winner: state.winner,
    handCounts: state.players.map((player) => player.hand.length),
  };
}

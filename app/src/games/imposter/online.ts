/*
 * Online Imposter: the host keeps the authoritative table state and deals one
 * private payload per seat. The public state only carries what every player may
 * see (turn, phase, clues, votes, ejections, scores); the crew word and each
 * seat's role travel exclusively through publishSecret.
 */

import {
  CATEGORIES,
  WORD_BANK,
  mulberry32,
  normalizeGuess,
  seedFor,
  type WordEntry,
} from "./logic";

export const ONLINE_SEATS = 4;

export type OnlinePhase =
  | "reveal"
  | "clue"
  | "discussion"
  | "vote"
  | "runoff"
  | "guess"
  | "result";

export type OnlineRole = "crew" | "imposter";
export type OnlineTeam = "crew" | "imposters";

/** Public per-seat information: never a role, a word or a category. */
export interface OnlineSeatState {
  seat: number;
  name: string;
  alive: boolean;
}

export interface OnlineClue {
  seat: number;
  round: number;
  text: string;
}

/** Host-authoritative state published to every seat. */
export interface OnlineImposterState {
  /** 1-based match number; increments on every rematch. */
  match: number;
  round: number;
  phase: OnlinePhase;
  /** Seat that must give the next clue, or -1 outside the clue phase. */
  turn: number;
  seats: OnlineSeatState[];
  clues: OnlineClue[];
  /** Current vote per seat (null until cast); reset for a runoff. */
  votes: Array<number | null>;
  runoff: number[];
  ejected: number | null;
  guessSeat: number | null;
  scores: number[];
  over: boolean;
  winner: OnlineTeam | null;
  reason: string;
  /** Completed rematches; match = rematch + 1. */
  rematch: number;
}

/** Private payload written for one seat only. */
export interface OnlineImposterSecret {
  seat: number;
  role: OnlineRole;
  /** The crew word; empty for the imposter. */
  word: string;
  /** Category hint; the imposter only learns this, never the word. */
  category: string;
}

export type OnlineImposterAction =
  | { type: "advance" }
  | { type: "clue"; text: string }
  | { type: "vote"; target: number }
  | { type: "runoff"; target: number }
  | { type: "guess"; text: string }
  | { type: "rematch" };

/** What ImposterSession needs from the room controller. */
export interface ImposterOnlineBridge {
  readonly seat: number;
  readonly isHost: boolean;
  readonly code: string;
  readonly names: string[];
  start(): void;
  send(action: OnlineImposterAction): void;
}

export interface DealOnlineMatchOptions {
  names: readonly string[];
  seed: number;
  scores?: readonly number[];
  rematch?: number;
}

export interface OnlineDeal {
  state: OnlineImposterState;
  secrets: OnlineImposterSecret[];
}

export interface OnlineActionResult {
  state: OnlineImposterState;
  changed: boolean;
  error?: string;
  /** The host controller deals a fresh match when this is set. */
  rematch?: boolean;
}

/* -------------------------------- helpers -------------------------------- */

export function aliveSeats(state: OnlineImposterState): number[] {
  return state.seats.filter((seat) => seat.alive).map((seat) => seat.seat);
}

export function onlineSeatName(state: OnlineImposterState, seat: number): string {
  return state.seats[seat]?.name ?? `P${seat + 1}`;
}

export function secretFor(
  secrets: readonly OnlineImposterSecret[],
  seat: number,
): OnlineImposterSecret | undefined {
  return secrets.find((secret) => secret.seat === seat);
}

export function crewWord(secrets: readonly OnlineImposterSecret[]): string {
  return secrets.find((secret) => secret.role === "crew")?.word ?? "";
}

function imposterSeats(secrets: readonly OnlineImposterSecret[]): number[] {
  return secrets.filter((secret) => secret.role === "imposter").map((secret) => secret.seat);
}

function namesFor(names: readonly string[]): string[] {
  return Array.from(
    { length: ONLINE_SEATS },
    (_, seat) => names[seat] ?? `P${seat + 1}`,
  );
}

function scoresFor(scores: readonly number[] | undefined): number[] {
  return Array.from({ length: ONLINE_SEATS }, (_, seat) =>
    Math.max(0, Math.floor(scores?.[seat] ?? 0)),
  );
}

function emptyVotes(): Array<number | null> {
  return Array.from({ length: ONLINE_SEATS }, () => null);
}

function cloneState(state: OnlineImposterState): OnlineImposterState {
  return {
    ...state,
    seats: state.seats.map((seat) => ({ ...seat })),
    clues: state.clues.map((clue) => ({ ...clue })),
    votes: state.votes.slice(),
    runoff: state.runoff.slice(),
    scores: state.scores.slice(),
  };
}

function rejected(state: OnlineImposterState, error: string): OnlineActionResult {
  return { state, changed: false, error };
}

function wordTokens(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

/** Clues may not contain the crew word (or a word of a multi-word answer). */
function leaksWord(text: string, word: string): boolean {
  if (!word) return false;
  const clue = wordTokens(text);
  const parts = wordTokens(word).filter((part) => part.length >= 2);
  return parts.some((part) => clue.includes(part));
}

function tallyVotes(
  state: OnlineImposterState,
  votes: ReadonlyArray<number | null>,
): { max: number; tied: number[] } {
  const counts = new Map<number, number>();
  for (const seat of aliveSeats(state)) counts.set(seat, 0);
  for (const target of votes) {
    if (target === null) continue;
    counts.set(target, (counts.get(target) ?? 0) + 1);
  }
  let max = 0;
  for (const count of counts.values()) max = Math.max(max, count);
  const tied = [...counts.entries()]
    .filter(([, count]) => count === max)
    .map(([seat]) => seat);
  return { max, tied };
}

function nextClueSeat(state: OnlineImposterState, from: number): number {
  const alive = aliveSeats(state);
  if (!alive.length) return -1;
  const given = new Set(
    state.clues.filter((clue) => clue.round === state.round).map((clue) => clue.seat),
  );
  const start = Math.max(0, alive.indexOf(from));
  for (let offset = 1; offset <= alive.length; offset += 1) {
    const seat = alive[(start + offset) % alive.length];
    if (seat !== undefined && !given.has(seat)) return seat;
  }
  return -1;
}

function beginClues(state: OnlineImposterState): OnlineImposterState {
  const next = cloneState(state);
  next.phase = "clue";
  next.turn = aliveSeats(next)[0] ?? -1;
  next.votes = emptyVotes();
  next.runoff = [];
  next.guessSeat = null;
  return next;
}

function nextRound(state: OnlineImposterState): OnlineImposterState {
  const next = cloneState(state);
  next.round += 1;
  return beginClues(next);
}

function finish(
  state: OnlineImposterState,
  winner: OnlineTeam,
  reason: string,
  secrets: readonly OnlineImposterSecret[],
): OnlineImposterState {
  const next = cloneState(state);
  next.phase = "result";
  next.over = true;
  next.winner = winner;
  next.reason = reason;
  next.turn = -1;
  next.guessSeat = null;
  for (const seat of next.seats) {
    const secret = secretFor(secrets, seat.seat);
    const team: OnlineTeam = secret?.role === "imposter" ? "imposters" : "crew";
    if (team === winner) next.scores[seat.seat] = (next.scores[seat.seat] ?? 0) + 1;
  }
  return next;
}

function resolveEjection(
  state: OnlineImposterState,
  secrets: readonly OnlineImposterSecret[],
  target: number,
): OnlineImposterState {
  const next = cloneState(state);
  const seat = next.seats[target];
  if (!seat) return next;
  seat.alive = false;
  next.ejected = target;
  next.votes = emptyVotes();
  next.runoff = [];
  const secret = secretFor(secrets, target);
  if (secret?.role !== "imposter") {
    return finish(next, "imposters", "innocent", secrets);
  }
  next.phase = "guess";
  next.guessSeat = target;
  next.turn = -1;
  return next;
}

/* --------------------------------- dealing -------------------------------- */

/** Deals a match: one crew word, one imposter seat and four private payloads. */
export function dealOnlineMatch(options: DealOnlineMatchOptions): OnlineDeal {
  const rng = mulberry32(seedFor(Math.max(1, Math.floor(options.seed))));
  const category =
    CATEGORIES[Math.floor(rng() * CATEGORIES.length)] ?? CATEGORIES[0] ?? "Animals";
  const entries = WORD_BANK[category] ?? [];
  const entry: WordEntry =
    entries[Math.floor(rng() * entries.length)] ?? { w: "Mystery", d: 1, c: [] };
  const imposterSeat = Math.min(ONLINE_SEATS - 1, Math.floor(rng() * ONLINE_SEATS));
  const rematch = Math.max(0, Math.floor(options.rematch ?? 0));

  const secrets = Array.from({ length: ONLINE_SEATS }, (_, seat): OnlineImposterSecret => {
    const imposter = seat === imposterSeat;
    return {
      seat,
      role: imposter ? "imposter" : "crew",
      word: imposter ? "" : entry.w,
      category,
    };
  });

  return {
    state: {
      match: rematch + 1,
      round: 1,
      phase: "reveal",
      turn: -1,
      seats: namesFor(options.names).map((name, seat) => ({ seat, name, alive: true })),
      clues: [],
      votes: emptyVotes(),
      runoff: [],
      ejected: null,
      guessSeat: null,
      scores: scoresFor(options.scores),
      over: false,
      winner: null,
      reason: "",
      rematch,
    },
    secrets,
  };
}

/* -------------------------------- reducer --------------------------------- */

/**
 * Host-only reducer. `actor` is the seat that sent the intent; the host rejects
 * intents that do not match the actor's seat, turn or the current phase.
 */
export function applyOnlineAction(
  state: OnlineImposterState,
  secrets: readonly OnlineImposterSecret[],
  actor: number,
  action: OnlineImposterAction,
): OnlineActionResult {
  if (!Number.isInteger(actor) || actor < 0 || actor >= ONLINE_SEATS) {
    return rejected(state, "Unknown seat.");
  }
  const seat = state.seats[actor];
  if (!seat) return rejected(state, "Unknown seat.");
  if (state.over && action.type !== "rematch") return rejected(state, "The match is over.");

  switch (action.type) {
    case "advance": {
      if (!seat.alive) return rejected(state, "Ejected players cannot advance.");
      if (state.phase === "reveal") {
        return { state: beginClues(state), changed: true };
      }
      if (state.phase === "discussion") {
        const next = cloneState(state);
        next.phase = "vote";
        next.turn = -1;
        next.votes = emptyVotes();
        return { state: next, changed: true };
      }
      return rejected(state, "Nothing to advance.");
    }

    case "clue": {
      if (state.phase !== "clue") return rejected(state, "Not the clue phase.");
      if (!seat.alive) return rejected(state, "Ejected players cannot give clues.");
      if (state.turn !== actor) return rejected(state, "Not your turn.");
      const text = action.text.trim().replace(/\s+/g, " ");
      if (!text) return rejected(state, "Write a clue first.");
      if (text.split(" ").length > 3) return rejected(state, "Keep it to 3 words or fewer.");
      if (state.clues.some((clue) => clue.text.toLowerCase() === text.toLowerCase())) {
        return rejected(state, "That clue was already used.");
      }
      if (leaksWord(text, crewWord(secrets))) {
        return rejected(state, "Do not use the secret word.");
      }
      const next = cloneState(state);
      next.clues.push({ seat: actor, round: next.round, text });
      const turn = nextClueSeat(next, actor);
      if (turn < 0) {
        next.phase = "discussion";
        next.turn = -1;
      } else {
        next.turn = turn;
      }
      return { state: next, changed: true };
    }

    case "vote": {
      if (state.phase !== "vote") return rejected(state, "Not the vote phase.");
      if (!seat.alive) return rejected(state, "Ejected players cannot vote.");
      if (state.votes[actor] !== null) return rejected(state, "You already voted.");
      const target = state.seats[action.target];
      if (!target || !target.alive) return rejected(state, "Pick a living player.");
      if (action.target === actor) return rejected(state, "You cannot vote for yourself.");
      const next = cloneState(state);
      next.votes[actor] = action.target;
      if (aliveSeats(next).every((id) => next.votes[id] !== null)) {
        const tally = tallyVotes(next, next.votes);
        if (tally.tied.length === 1) {
          return { state: resolveEjection(next, secrets, tally.tied[0] ?? 0), changed: true };
        }
        next.phase = "runoff";
        next.runoff = tally.tied.slice();
        next.votes = emptyVotes();
      }
      return { state: next, changed: true };
    }

    case "runoff": {
      if (state.phase !== "runoff") return rejected(state, "Not the runoff phase.");
      if (!seat.alive) return rejected(state, "Ejected players cannot vote.");
      if (state.votes[actor] !== null) return rejected(state, "You already voted.");
      if (!state.runoff.includes(action.target)) {
        return rejected(state, "Pick a runoff candidate.");
      }
      if (action.target === actor) return rejected(state, "You cannot vote for yourself.");
      const next = cloneState(state);
      next.votes[actor] = action.target;
      if (aliveSeats(next).every((id) => next.votes[id] !== null)) {
        const tally = tallyVotes(next, next.votes);
        if (tally.tied.length === 1) {
          return { state: resolveEjection(next, secrets, tally.tied[0] ?? 0), changed: true };
        }
        return { state: finish(next, "imposters", "doubleTie", secrets), changed: true };
      }
      return { state: next, changed: true };
    }

    case "guess": {
      if (state.phase !== "guess") return rejected(state, "Not the guess phase.");
      if (state.guessSeat !== actor) return rejected(state, "Only the ejected imposter can guess.");
      const text = action.text.trim();
      if (!text) return rejected(state, "Write a guess first.");
      const next = cloneState(state);
      if (normalizeGuess(text) === normalizeGuess(crewWord(secrets))) {
        return { state: finish(next, "imposters", "lastGuess", secrets), changed: true };
      }
      const remaining = imposterSeats(secrets).filter((id) => next.seats[id]?.alive).length;
      if (remaining === 0) {
        return { state: finish(next, "crew", "caught", secrets), changed: true };
      }
      return { state: nextRound(next), changed: true };
    }

    case "rematch": {
      if (state.phase !== "result" || !state.over) {
        return rejected(state, "The match is not over.");
      }
      return { state, changed: false, rematch: true };
    }
  }
}

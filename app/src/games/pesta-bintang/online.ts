/*
 * Online Party Superstar rules. The host keeps the full campaign snapshot plus
 * the decision log; replaying that log through the existing PestaSession
 * (same seed, same seats) reproduces the exact board and minigame state, so
 * every rule stays in session.ts / logic.ts.
 *
 * applyPestaOnline is pure: invalid actions return the original state with an
 * error and never mutate the snapshot.
 */
import {
  type MiniGameInput,
  type PestaMatchState,
  miniGameDef,
  mulberry32,
} from "./logic";
import { clampLevelNum } from "./levels";
import { PestaSession, type PestaAction } from "./session";

export const ONLINE_SEATS = 4;
export const DEFAULT_ONLINE_SEED = 0x51ed270b;

/** One minigame input from a seat (the seat itself comes from the room). */
export type PestaOnlineMiniAction =
  | { t: "press" }
  | { t: "lane"; v: number }
  | { t: "seq"; v: number }
  | { t: "guess"; v: number };

/** A seat decision, a minigame input, a host clock tick, or a rematch request. */
export type PestaOnlineAction =
  | PestaAction
  | PestaOnlineMiniAction
  | { t: "tick"; ms?: number }
  | { t: "rematch" };

export type PestaOnlineLogEntry =
  | { t: "act"; seat: number; action: PestaAction }
  | { t: "mg"; input: MiniGameInput }
  | { t: "tick"; ms: number };

export interface PestaOnlineState {
  levelNum: number;
  seed: number;
  hostSeat: number;
  seatCount: number;
  names: string[];
  /** Full serialisable match snapshot: board, dice, items, prompts, minigame, scores. */
  match: PestaMatchState;
  /** Everything the host replayed to reach `match`. */
  log: PestaOnlineLogEntry[];
  /** Seat expected to act, or -1 while the host clock / minigame runs. */
  turn: number;
  /** Match wins per seat, kept across rematches. */
  scores: number[];
  rematch: number;
  over: boolean;
  winner: number | null;
  message: string;
}

export interface PestaOnlineApplyResult {
  state: PestaOnlineState;
  error?: string;
}

export interface CreatePestaOnlineOptions {
  level?: number;
  names?: readonly string[];
  hostSeat?: number;
  seed?: number;
  scores?: readonly number[];
  rematch?: number;
}

interface ReplaySource {
  levelNum: number;
  seed: number;
  seatCount: number;
  names: readonly string[];
}

const PUMP_STEP_MS = 100;
const PUMP_LIMIT = 50_000;
const TICK_MIN_MS = 100;
const TICK_MAX_MS = 2000;

function normalizeNames(raw?: readonly string[]): { names: string[]; seatCount: number } {
  const names = [0, 1, 2, 3].map((seat) => raw?.[seat]?.trim() || `P${seat + 1}`);
  let seatCount = 2;
  for (let seat = 0; seat < ONLINE_SEATS; seat += 1) {
    if (raw?.[seat]?.trim()) seatCount = Math.max(seatCount, seat + 1);
  }
  return { names, seatCount: Math.min(ONLINE_SEATS, seatCount) };
}

function clampHostSeat(value: number | undefined): number {
  const seat = Math.floor(Number(value) || 0);
  return Math.max(0, Math.min(ONLINE_SEATS - 1, seat));
}

function humanSeats(count: number): boolean[] {
  return [0, 1, 2, 3].map((seat) => seat < count);
}

/** Runs the session clock until it needs a player decision or a minigame tick. */
function pump(session: PestaSession): void {
  for (let step = 0; step < PUMP_LIMIT; step += 1) {
    const state = session.state;
    if (state.phase === "results") return;
    if (state.mg) return;
    if (session.waitingKinds.length > 0) return;
    session.advance(PUMP_STEP_MS);
  }
  throw new Error("Pesta online replay stalled.");
}

function feed(session: PestaSession, input: MiniGameInput): boolean {
  switch (input.k) {
    case "press":
      return session.press(input.p);
    case "lane":
      return session.lane(input.p, input.v);
    case "seq":
      return session.sequence(input.p, input.v);
    case "guess":
      return session.guess(input.p, input.v);
  }
}

function replayMatch(
  source: ReplaySource,
  log: readonly PestaOnlineLogEntry[],
): PestaMatchState {
  const session = new PestaSession({
    level: source.levelNum,
    humanSeats: humanSeats(source.seatCount),
    random: mulberry32(source.seed),
    persist: false,
    playerCount: source.seatCount,
    names: source.names,
  });
  session.begin();
  pump(session);
  for (const entry of log) {
    if (entry.t === "act") {
      if (session.waitingPlayer !== entry.seat) throw new Error("Seat mismatch.");
      if (!session.submit(entry.action)) throw new Error("Rejected action.");
    } else if (entry.t === "mg") {
      if (!feed(session, entry.input)) throw new Error("Rejected minigame input.");
    } else {
      session.advance(entry.ms);
    }
    pump(session);
  }
  return session.state;
}

function turnOf(match: PestaMatchState): number {
  if (match.phase !== "board") return -1;
  if (match.prompt || match.sub === "pre") return match.current ?? -1;
  return -1;
}

function messageOf(match: PestaMatchState, turn: number): string {
  if (match.phase === "results") return "Match selesai.";
  if (match.mg) {
    const name = miniGameDef(match.mg.id)?.name ?? "Minigame";
    return `${name} \u00b7 ${match.mg.phase}`;
  }
  if (turn >= 0) {
    const name = match.players[turn]?.name ?? `P${turn + 1}`;
    if (match.prompt) return `${name} memilih\u2026`;
    return `${name} \u00b7 giliran`;
  }
  return match.phase;
}

function finalize(
  source: ReplaySource,
  hostSeat: number,
  match: PestaMatchState,
  log: PestaOnlineLogEntry[],
  scores: number[],
  rematch: number,
): PestaOnlineState {
  const over = match.phase === "results";
  const turn = turnOf(match);
  return {
    levelNum: source.levelNum,
    seed: source.seed,
    hostSeat,
    seatCount: source.seatCount,
    names: [...source.names],
    match,
    log,
    turn,
    scores,
    rematch,
    over,
    winner: over ? (match.ranking[0] ?? null) : null,
    message: messageOf(match, turn),
  };
}

export function createOnlineState(options: CreatePestaOnlineOptions = {}): PestaOnlineState {
  const { names, seatCount } = normalizeNames(options.names);
  const source: ReplaySource = {
    levelNum: clampLevelNum(options.level ?? 1),
    seed: (options.seed ?? DEFAULT_ONLINE_SEED) >>> 0,
    seatCount,
    names,
  };
  const match = replayMatch(source, []);
  const scores = [0, 1, 2, 3].map((seat) =>
    Math.max(0, Math.floor(options.scores?.[seat] ?? 0)),
  );
  return finalize(
    source,
    clampHostSeat(options.hostSeat),
    match,
    [],
    scores,
    Math.max(0, Math.floor(options.rematch ?? 0)),
  );
}

function clampTick(ms: number | undefined): number {
  const raw = typeof ms === "number" && Number.isFinite(ms) ? ms : 1000;
  const rounded = Math.round(raw / 100) * 100;
  return Math.max(TICK_MIN_MS, Math.min(TICK_MAX_MS, rounded));
}

function miniInput(
  seat: number,
  action: Extract<PestaOnlineAction, { t: "press" | "lane" | "seq" | "guess" }>,
): MiniGameInput {
  if (action.t === "press") return { k: "press", p: seat };
  if (action.t === "lane") return { k: "lane", p: seat, v: action.v };
  if (action.t === "seq") return { k: "seq", p: seat, v: action.v };
  return { k: "guess", p: seat, v: action.v };
}

function toLogEntry(
  state: PestaOnlineState,
  seat: number,
  action: PestaOnlineAction,
): PestaOnlineLogEntry | string {
  const match = state.match;
  if (action.t === "tick") {
    if (seat !== state.hostSeat) return "Hanya host yang mengatur jam.";
    if (!match.mg) return "Tidak ada minigame.";
    return { t: "tick", ms: clampTick(action.ms) };
  }
  if (match.mg) {
    if (match.mg.phase !== "play") return "Minigame belum dimulai.";
    if (!match.mg.players.includes(seat)) return "Kamu tidak ikut minigame ini.";
    if (
      action.t !== "press" &&
      action.t !== "lane" &&
      action.t !== "seq" &&
      action.t !== "guess"
    ) {
      return "Aksi bukan input minigame.";
    }
    return { t: "mg", input: miniInput(seat, action) };
  }
  if (match.phase !== "board") return "Bukan fase papan.";
  if (match.current !== seat) return "Bukan giliranmu.";
  if (match.prompt) {
    const prompt = match.prompt;
    if (prompt.kind === "fork" && action.t === "fork" && prompt.opts.includes(action.v)) {
      return { t: "act", seat, action };
    }
    if (
      (prompt.kind === "shop" || prompt.kind === "shopPass") &&
      action.t === "shop" &&
      (action.v === "buy" || action.v === "skip")
    ) {
      return { t: "act", seat, action };
    }
    if (
      prompt.kind === "swap" &&
      action.t === "itemTarget" &&
      action.v !== seat &&
      action.v >= 0 &&
      action.v < state.seatCount
    ) {
      return { t: "act", seat, action };
    }
    return "Pilihan tidak valid.";
  }
  if (match.sub !== "pre") return "Tunggu giliran berikutnya.";
  if (action.t === "roll" || action.t === "skip") {
    return { t: "act", seat, action };
  }
  if (action.t === "item") {
    const player = match.players[seat];
    if (!match.itemUsed && player && action.v >= 0 && action.v < player.items.length) {
      return { t: "act", seat, action };
    }
  }
  return "Aksi tidak valid.";
}

/** Host-side pure reducer: validate the seat/phase, replay, then publish. */
export function applyPestaOnline(
  state: PestaOnlineState,
  seat: number,
  action: PestaOnlineAction,
): PestaOnlineApplyResult {
  if (!Number.isInteger(seat) || seat < 0 || seat >= state.seatCount) {
    return { state, error: "Kursi tidak valid." };
  }
  if (action.t === "rematch") {
    if (!state.over) return { state, error: "Match masih berjalan." };
    return {
      state: createOnlineState({
        level: state.levelNum,
        names: state.names,
        hostSeat: state.hostSeat,
        seed: state.seed + 1,
        scores: state.scores,
        rematch: state.rematch + 1,
      }),
    };
  }
  if (state.over) return { state, error: "Match sudah selesai." };

  const entry = toLogEntry(state, seat, action);
  if (typeof entry === "string") return { state, error: entry };

  const log = [...state.log];
  const previous = log[log.length - 1];
  // Consecutive host ticks only happen inside a minigame (no wait boundary),
  // so folding them keeps the shared document small without changing replay.
  if (entry.t === "tick" && previous?.t === "tick") {
    log[log.length - 1] = { t: "tick", ms: previous.ms + entry.ms };
  } else {
    log.push(entry);
  }
  let match: PestaMatchState;
  try {
    match = replayMatch(state, log);
  } catch {
    return { state, error: "Aksi tidak valid." };
  }
  const scores = [...state.scores];
  if (match.phase === "results") {
    const winner = match.ranking[0] ?? null;
    if (winner !== null) scores[winner] = (scores[winner] ?? 0) + 1;
  }
  return {
    state: finalize(state, state.hostSeat, match, log, scores, state.rematch),
  };
}

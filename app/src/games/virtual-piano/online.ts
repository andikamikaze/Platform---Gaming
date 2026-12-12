/*
 * Online co-op "shared melody" for virtual-piano: every seat plays into ONE
 * note sequence. The host is authoritative and broadcasts the sequence; this
 * file stays pure and serialisable so the host, guests and tests can replay
 * the same action.
 */
import { MAX_SEATS } from "../../shared/player";
import {
  BASE_MAX,
  BASE_MIN,
  HIGH,
  LOW,
  midiToName,
  noteToMidi,
} from "./logic";

/** The shared melody is capped so one room cannot grow without bound. */
export const ONLINE_MAX_NOTES = 128;

export interface OnlinePianoState {
  /** Shared melody in play order (C4, F#5 ...). */
  notes: string[];
  /** Base octave of the shared keyboard. */
  octave: number;
  /** True while the room is playing the shared melody back. */
  playing: boolean;
  /** Seats currently connected to the room. */
  seats: number[];
  /** Bumped on every accepted change. */
  version: number;
}

export type OnlinePianoAction =
  | { type: "note"; note: string }
  | { type: "clear" }
  | { type: "octave"; octave: number }
  | { type: "playing"; playing: boolean };

export interface OnlinePianoApplyResult {
  state: OnlinePianoState;
  error?: string;
}

/** Deduplicated, ordered seat list; only real seats survive. */
export function normalizeSeats(seats: readonly number[]): number[] {
  const valid = seats.filter(
    (seat) => Number.isInteger(seat) && seat >= 0 && seat < MAX_SEATS,
  );
  return [...new Set(valid)].sort((a, b) => a - b);
}

export function createOnlinePianoState(seats: readonly number[] = [0]): OnlinePianoState {
  return {
    notes: [],
    octave: 4,
    playing: false,
    seats: normalizeSeats(seats),
    version: 0,
  };
}

/**
 * Host-side pure reducer. Rejects disconnected seats, notes outside the
 * C3-C6 keyboard and octaves outside the classic 3-5 range without touching
 * the state.
 */
export function applyOnlinePiano(
  state: OnlinePianoState,
  seat: number,
  action: OnlinePianoAction,
): OnlinePianoApplyResult {
  if (!state.seats.includes(seat)) {
    return { state, error: `Seat ${seat} is not connected to this room.` };
  }

  switch (action.type) {
    case "note": {
      if (typeof action.note !== "string") {
        return { state, error: "A note must be a note name." };
      }
      const midi = noteToMidi(action.note);
      if (midi === null || midi < LOW || midi > HIGH) {
        return {
          state,
          error: `Note must be between ${midiToName(LOW)} and ${midiToName(HIGH)}.`,
        };
      }
      if (state.notes.length >= ONLINE_MAX_NOTES) {
        return { state, error: "The shared melody is full; clear it first." };
      }
      return {
        state: {
          ...state,
          notes: [...state.notes, action.note],
          version: state.version + 1,
        },
      };
    }
    case "clear": {
      if (state.notes.length === 0) {
        return { state, error: "The shared melody is already empty." };
      }
      return {
        state: { ...state, notes: [], playing: false, version: state.version + 1 },
      };
    }
    case "octave": {
      if (
        !Number.isInteger(action.octave) ||
        action.octave < BASE_MIN ||
        action.octave > BASE_MAX
      ) {
        return {
          state,
          error: `Octave must be a whole number between ${BASE_MIN} and ${BASE_MAX}.`,
        };
      }
      if (action.octave === state.octave) return { state };
      return {
        state: { ...state, octave: action.octave, version: state.version + 1 },
      };
    }
    case "playing": {
      if (typeof action.playing !== "boolean") {
        return { state, error: "Playing must be true or false." };
      }
      if (action.playing === state.playing) return { state };
      return {
        state: { ...state, playing: action.playing, version: state.version + 1 },
      };
    }
    default:
      return { state, error: "Unknown action." };
  }
}

/** Keeps the shared seat list in step with the room roster. */
export function syncOnlineSeats(
  state: OnlinePianoState,
  seats: readonly number[],
): OnlinePianoState {
  const next = normalizeSeats(seats);
  if (
    next.length === state.seats.length &&
    next.every((seat, index) => seat === state.seats[index])
  ) {
    return state;
  }
  return { ...state, seats: next, version: state.version + 1 };
}

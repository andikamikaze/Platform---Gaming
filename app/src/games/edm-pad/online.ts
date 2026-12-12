/*
 * Online EDM Pad rules: one shared jam where every seat plays the same 8-pad
 * bank and edits one shared 16-step pattern. The host applies every action and
 * publishes the result; this module stays pure so the transport, the session
 * bridge and the tests share it.
 */
import { PADS, STEPS, type EdmEvent } from "./logic";

/** Seats a shared jam can hold (matches the room layer's MAX_SEATS). */
export const MAX_ONLINE_SEATS = 4;

export interface EdmPadSeatEvent extends EdmEvent {
  seat: number;
}

export interface EdmPadOnlineState {
  /** Shared pad bank: false mutes a pad for every seat. */
  pads: boolean[];
  /** Shared 16-step pattern, one entry per active pad/step cell. */
  pattern: EdmEvent[];
  /** Latest event each seat contributed, indexed by seat. */
  lastEvents: Array<EdmPadSeatEvent | null>;
  playing: boolean;
  /** Seats connected when the host published this state. */
  seats: number[];
  version: number;
}

export type EdmPadOnlineAction =
  | { type: "hit"; pad: number; step: number }
  | { type: "toggle"; pad: number; step: number }
  | { type: "play" }
  | { type: "clear" };

export interface EdmPadApplyResult {
  state: EdmPadOnlineState;
  error?: string;
}

export function createOnlineEdmState(seats: readonly number[] = []): EdmPadOnlineState {
  return {
    pads: Array.from({ length: PADS }, () => true),
    pattern: [],
    lastEvents: Array.from({ length: MAX_ONLINE_SEATS }, (): EdmPadSeatEvent | null => null),
    playing: false,
    seats: [...seats],
    version: 0,
  };
}

function isPad(value: number): boolean {
  return Number.isInteger(value) && value >= 0 && value < PADS;
}

function isStep(value: number): boolean {
  return Number.isInteger(value) && value >= 0 && value < STEPS;
}

function eventIndex(pattern: readonly EdmEvent[], pad: number, step: number): number {
  return pattern.findIndex((event) => event.pad === pad && event.step === step);
}

function validSeat(state: EdmPadOnlineState, seat: number): boolean {
  return Number.isInteger(seat) && seat >= 0 && seat < MAX_ONLINE_SEATS && state.seats.includes(seat);
}

/**
 * Pure shared-jam reducer. Rejected actions return the same state object and
 * an error, so the host never publishes an invalid pattern.
 */
export function applyOnlineEdm(
  state: EdmPadOnlineState,
  seat: number,
  action: EdmPadOnlineAction,
): EdmPadApplyResult {
  if (!validSeat(state, seat)) return { state, error: "Seat tidak valid." };

  if (action.type === "play") {
    return { state: { ...state, playing: !state.playing, version: state.version + 1 } };
  }

  if (action.type === "clear") {
    return { state: { ...state, pattern: [], playing: false, version: state.version + 1 } };
  }

  const { pad, step } = action;
  if (!isPad(pad) || !isStep(step)) return { state, error: "Pad atau step tidak valid." };
  if (!state.pads[pad]) return { state, error: "Pad tidak tersedia." };

  const lastEvents = state.lastEvents.slice();
  lastEvents[seat] = { seat, pad, step };

  if (action.type === "hit") {
    return { state: { ...state, lastEvents, playing: true, version: state.version + 1 } };
  }

  const index = eventIndex(state.pattern, pad, step);
  const pattern =
    index >= 0
      ? state.pattern.filter((_, entry) => entry !== index)
      : [...state.pattern, { step, pad }];
  return {
    state: {
      ...state,
      pattern,
      lastEvents,
      playing: pattern.length > 0 ? state.playing : false,
      version: state.version + 1,
    },
  };
}

import { createStore } from "zustand/vanilla";
import type { RoomContext } from "../rooms/types";

export interface RoomResume {
  code: string;
  gameId: string;
}

interface RoomStoreState {
  active: RoomContext<unknown, unknown> | null;
  setActive(context: RoomContext<unknown, unknown>): void;
  clearActive(): void;
}

/**
 * The live room connection is kept in memory (it owns Firestore listeners and
 * a heartbeat). A small sessionStorage record survives a reload so the player
 * can reconnect with the same code.
 */
export const roomStore = createStore<RoomStoreState>()((set) => ({
  active: null,
  setActive: (context) => set({ active: context }),
  clearActive: () => set({ active: null }),
}));

const RESUME_KEY = "gamespace.v2.room";

export function saveRoomResume(resume: RoomResume): void {
  try {
    globalThis.sessionStorage?.setItem(RESUME_KEY, JSON.stringify(resume));
  } catch {
    /* storage blocked */
  }
}

export function readRoomResume(): RoomResume | null {
  try {
    const raw = JSON.parse(globalThis.sessionStorage?.getItem(RESUME_KEY) ?? "null") as
      | Partial<RoomResume>
      | null;
    if (!raw || typeof raw.code !== "string" || typeof raw.gameId !== "string") return null;
    return { code: raw.code, gameId: raw.gameId };
  } catch {
    return null;
  }
}

export function clearRoomResume(): void {
  try {
    globalThis.sessionStorage?.removeItem(RESUME_KEY);
  } catch {
    /* storage blocked */
  }
}

/** Leaves the active room (host closes it) and clears the resume record. */
export async function leaveActiveRoom(): Promise<void> {
  const active = roomStore.getState().active;
  try {
    await active?.leave();
  } finally {
    roomStore.getState().clearActive();
    clearRoomResume();
  }
}

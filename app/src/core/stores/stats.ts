import { createStore } from "zustand/vanilla";
import { persist } from "zustand/middleware";

export interface GameStats {
  sessions: number;
  best: number;
  wins: number;
  losses: number;
  lastPlayed: number;
}

interface StatsState {
  stats: Record<string, GameStats>;
  roomsCreated: number;
  recordSession(id: string): void;
  recordResult(id: string, result: { bestScore?: number; outcome?: "win" | "loss" | "" }): void;
  recordRoom(): void;
  reset(): void;
}

function emptyStats(): GameStats {
  return { sessions: 0, best: 0, wins: 0, losses: 0, lastPlayed: 0 };
}

export const statsStore = createStore<StatsState>()(
  persist(
    (set) => ({
      stats: {},
      roomsCreated: 0,
      recordSession: (id) =>
        set((state) => {
          const entry = state.stats[id] ?? emptyStats();
          return {
            stats: {
              ...state.stats,
              [id]: { ...entry, sessions: entry.sessions + 1, lastPlayed: Date.now() },
            },
          };
        }),
      recordResult: (id, { bestScore = 0, outcome = "" }) =>
        set((state) => {
          const entry = state.stats[id] ?? emptyStats();
          return {
            stats: {
              ...state.stats,
              [id]: {
                ...entry,
                best: Math.max(entry.best, Math.round(bestScore)),
                wins: entry.wins + (outcome === "win" ? 1 : 0),
                losses: entry.losses + (outcome === "loss" ? 1 : 0),
                lastPlayed: Date.now(),
              },
            },
          };
        }),
      recordRoom: () => set((state) => ({ roomsCreated: state.roomsCreated + 1 })),
      reset: () => set({ stats: {}, roomsCreated: 0 }),
    }),
    { name: "gamespace.v2.stats" },
  ),
);

export function statsFor(id: string): GameStats {
  return statsStore.getState().stats[id] ?? emptyStats();
}

export function totalSessions(): number {
  return Object.values(statsStore.getState().stats).reduce((sum, entry) => sum + entry.sessions, 0);
}

export function uniqueGamesPlayed(): number {
  return Object.values(statsStore.getState().stats).filter((entry) => entry.sessions > 0).length;
}

export function totalWins(): number {
  return Object.values(statsStore.getState().stats).reduce((sum, entry) => sum + entry.wins, 0);
}

export function bestOverall(): number {
  return Object.values(statsStore.getState().stats).reduce((best, entry) => Math.max(best, entry.best), 0);
}

export function totalRooms(): number {
  return statsStore.getState().roomsCreated;
}

export interface ActiveStatRow extends GameStats {
  id: string;
}

/** Played games, most sessions first, for the Progress page. */
export function activeEntries(): ActiveStatRow[] {
  return Object.entries(statsStore.getState().stats)
    .filter(([, entry]) => entry.sessions > 0)
    .map(([id, entry]) => ({ id, ...entry }))
    .sort((a, b) => b.sessions - a.sessions || a.id.localeCompare(b.id));
}

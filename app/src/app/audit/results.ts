import { createStore } from "zustand/vanilla";
import { persist } from "zustand/middleware";
import type { GameAuditResult } from "./types";

interface AuditResultsState {
  results: Record<string, GameAuditResult>;
  setResult(result: GameAuditResult): void;
  clear(): void;
}

/** Last in-browser audit per game, kept across reloads. */
export const auditResultsStore = createStore<AuditResultsState>()(
  persist(
    (set) => ({
      results: {},
      setResult: (result) =>
        set((state) => ({ results: { ...state.results, [result.id]: result } })),
      clear: () => set({ results: {} }),
    }),
    { name: "gamespace.v2.audit-results" },
  ),
);

import { createStore } from "zustand/vanilla";
import { persist } from "zustand/middleware";

export type AuditStatusFilter = "all" | "legacy" | "migrated" | "broken";

interface AuditFilterState {
  query: string;
  category: string;
  status: AuditStatusFilter;
  setQuery(query: string): void;
  setCategory(category: string): void;
  setStatus(status: AuditStatusFilter): void;
  reset(): void;
}

export const auditFilterStore = createStore<AuditFilterState>()(
  persist(
    (set) => ({
      query: "",
      category: "all",
      status: "all",
      setQuery: (query) => set({ query }),
      setCategory: (category) => set({ category }),
      setStatus: (status) => set({ status }),
      reset: () => set({ query: "", category: "all", status: "all" }),
    }),
    { name: "gamespace.v2.audit-filters" },
  ),
);

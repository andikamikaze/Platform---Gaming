import { createStore } from "zustand/vanilla";
import { persist } from "zustand/middleware";

interface ProfileState {
  name: string;
  setName(name: string): void;
}

/** Fresh v2 namespace: legacy `gamespace_*` data is intentionally not read. */
export const profileStore = createStore<ProfileState>()(
  persist(
    (set) => ({
      name: "",
      setName: (name) => set({ name: name.trim().slice(0, 20) }),
    }),
    { name: "gamespace.v2.profile" },
  ),
);

export function playerName(): string {
  return profileStore.getState().name || "Guest";
}

export function playerInitial(): string {
  return (profileStore.getState().name.charAt(0) || "G").toUpperCase();
}

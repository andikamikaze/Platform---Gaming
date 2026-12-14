import { createStore } from "zustand/vanilla";
import { persist } from "zustand/middleware";

interface ProfileState {
  name: string;
  avatar: number;
  setName(name: string): void;
  setAvatar(avatar: number): void;
}

/** Fresh v2 namespace: legacy `gamespace_*` data is intentionally not read. */
export const profileStore = createStore<ProfileState>()(
  persist(
    (set) => ({
      name: "",
      avatar: 0,
      setName: (name) => set({ name: name.trim().slice(0, 20) }),
      setAvatar: (avatar) => set({ avatar }),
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

export function playerAvatar(): number {
  return profileStore.getState().avatar ?? 0;
}

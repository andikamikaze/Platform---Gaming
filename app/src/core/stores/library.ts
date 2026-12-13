import { createStore } from "zustand/vanilla";
import { persist } from "zustand/middleware";

interface LibraryState {
  favorites: string[];
  recent: string[];
  toggleFavorite(id: string): void;
  pushRecent(id: string): void;
  reset(): void;
}

export const libraryStore = createStore<LibraryState>()(
  persist(
    (set) => ({
      favorites: [],
      recent: [],
      toggleFavorite: (id) =>
        set((state) => ({
          favorites: state.favorites.includes(id)
            ? state.favorites.filter((entry) => entry !== id)
            : [...state.favorites, id],
        })),
      pushRecent: (id) =>
        set((state) => ({ recent: [id, ...state.recent.filter((entry) => entry !== id)].slice(0, 6) })),
      reset: () => set({ favorites: [], recent: [] }),
    }),
    { name: "gamespace.v2.library" },
  ),
);

export function favoriteSet(): Set<string> {
  return new Set(libraryStore.getState().favorites);
}

export function isFavorite(id: string): boolean {
  return libraryStore.getState().favorites.includes(id);
}

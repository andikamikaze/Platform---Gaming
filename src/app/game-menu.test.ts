// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import type { GameMeta } from "../engine/types";
import { standardMenuData } from "./game-menu";

function meta(id = "sliding-puzzle"): GameMeta {
  return {
    id,
    name: id === "sliding-puzzle" ? "Sliding Puzzle" : "Space Invaders",
    category: "puzzle",
    catLabel: "Puzzle",
    description: "A short description.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
  };
}

describe("standardMenuData", () => {
  beforeEach(() => localStorage.clear());

  it("builds the primary start action from the game meta", () => {
    const data = standardMenuData({ meta: meta() });
    expect(data.title).toBe("Sliding Puzzle");
    expect(data.eyebrow).toBe("Puzzle");
    expect(data.badges).toEqual(["Solo"]);
    expect(data.actions[0]).toMatchObject({ id: "start", primary: true });
    expect(data.actions.some((action) => action.id === "room")).toBe(false);
    expect(data.actions.some((action) => action.id === "help")).toBe(false);
  });

  it("adds room and help actions only when the host supports them", () => {
    const withHooks = standardMenuData({
      meta: meta("space-invaders"),
      onRoom: () => {},
      onHelp: () => {},
    });
    expect(withHooks.actions.some((action) => action.id === "room")).toBe(true);
    expect(withHooks.actions.some((action) => action.id === "help")).toBe(true);

    const withoutHooks = standardMenuData({ meta: meta("space-invaders") });
    expect(withoutHooks.actions.some((action) => action.id === "room")).toBe(false);
    expect(withoutHooks.actions.some((action) => action.id === "help")).toBe(false);
  });
});

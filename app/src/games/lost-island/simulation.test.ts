import { describe, expect, it } from "vitest";
import { type IslandState, botStep, newGame, reduce } from "./logic";
import { levelConfig } from "./levels";

function simulate(level: number, seed: number): { state: IslandState; actions: number } {
  const state = newGame(seed, { bot: 1, levelNum: level, levelDef: levelConfig(level) });
  let actions = 0;
  while (state.phase === "playing" && actions < 20000) {
    state.bot = state.turn;
    const action = botStep(state);
    reduce(state, action, state.turn);
    actions += 1;
  }
  return { state, actions };
}

describe("bot can finish real islands", () => {
  for (const level of [1, 3, 5, 9]) {
    it(`level ${level}`, () => {
      const { state, actions } = simulate(level, 12345 + level);
      expect(state.phase, `level ${level} after ${actions} actions`).toBe("over");
      expect(state.winner, `level ${level}`).not.toBeNull();
    });
  }
});

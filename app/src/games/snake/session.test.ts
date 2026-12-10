import { describe, expect, it } from "vitest";
import { START_LEN } from "./logic";
import { type SnakeResult, SnakeSession } from "./session";

describe("snake session", () => {
  it("does not emit HUD events from the constructor", () => {
    let hud = 0;
    new SnakeSession({ onHud: () => (hud += 1) });
    expect(hud).toBe(0);
  });

  it("counts down, plays and finishes a solo run", () => {
    const results: SnakeResult[] = [];
    const session = new SnakeSession({ onResult: (result) => results.push(result) });
    session.update(2300);
    expect(session.phase).toBe("playing");
    expect(session.snakes[0]).toHaveLength(START_LEN);
    expect(session.hintPath().length).toBeGreaterThan(1);

    for (let frame = 0; frame < 2000 && session.phase !== "over"; frame += 1) {
      session.update(16);
    }

    expect(session.phase).toBe("over");
    expect(results).toHaveLength(1);
    expect(results[0]?.won).toBe(false);
    expect(session.winner).toBe(-1);
  });

  it("toggles a duel and gives the bot a snake", () => {
    const session = new SnakeSession();
    session.setMode("duel");
    expect(session.twoPlayers).toBe(true);
    expect(session.snakes[1]).toHaveLength(START_LEN);
    expect(session.alive[1]).toBe(true);
  });

  it("tracks cheats and flags the run as cheated", () => {
    const session = new SnakeSession();
    expect(session.toggleCheat("ghost")).toBe(true);
    expect(session.cheated).toBe(true);
    expect(session.cheatState.ghost).toBe(true);
    session.disableCheats();
    expect(session.cheatState.ghost).toBe(false);
  });
});

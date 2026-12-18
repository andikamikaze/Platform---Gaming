// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { mulberry32 } from "./logic";
import { UnoSession, type UnoResult } from "./session";

beforeEach(() => {
  localStorage.clear();
});

describe("uno session", () => {
  it("restarts the same seeded deal", () => {
    const session = new UnoSession({}, mulberry32(1));
    const top = session.state.discard[0];
    const hand = session.hand.map((card) => ({ ...card }));
    session.restart();
    expect(session.state.discard[0]).toEqual(top);
    expect(session.hand).toEqual(hand);
  });

  it("reads progress from the gamespace.v2 namespace only", () => {
    localStorage.setItem("gamespace.v2.uno", JSON.stringify({ schema: 1, unlocked: 5, bestLevel: 3 }));
    const session = new UnoSession({}, mulberry32(1));
    expect(session.unlocked).toBe(5);
    expect(session.levelIndex).toBe(5);
    expect(session.bestLabel).toBe("3");
  });

  it("switches to pass & play and shields the next human hand", () => {
    const session = new UnoSession({}, mulberry32(1));
    session.setTwoPlayer(true);
    expect(session.twoPlayer).toBe(true);
    // Level 1 is a 2-player table, so the opening turn always belongs to a human.
    expect(session.handoffPending).toBe(true);
    expect(session.turnIsHuman).toBe(false);
    session.confirmHandoff();
    expect(session.turnIsHuman).toBe(true);
    expect(session.toggleFreePlay()).toBe(false);
  });

  it("keeps sandbox cheats out of the saved best level", () => {
    const results: UnoResult[] = [];
    const session = new UnoSession({ onRoundEnd: (result) => results.push(result) }, mulberry32(1));
    const handSize = session.hand.length;
    expect(session.addWild()).toBe(true);
    expect(session.hand.length).toBe(handSize + 1);
    expect(session.instantWin()).toBe(true);
    expect(results).toHaveLength(1);
    expect(results[0]?.cheated).toBe(true);
    expect(session.unlocked).toBe(1);
    expect(session.bestLabel).toBe("\u2014");
  });

  it("wipes saved progress and returns to level 1 on new game", () => {
    localStorage.setItem("gamespace.v2.uno", JSON.stringify({ schema: 1, unlocked: 5, bestLevel: 3 }));
    const session = new UnoSession({}, mulberry32(1));
    expect(session.levelIndex).toBe(5);
    expect(session.unlocked).toBe(5);
    expect(session.bestLabel).toBe("3");

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.bestLevel).toBe(0);
    expect(session.bestLabel).toBe("\u2014");
    expect(session.over).toBe(false);

    const stored = JSON.parse(localStorage.getItem("gamespace.v2.uno") ?? "{}") as {
      unlocked?: number;
      bestLevel?: number;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestLevel).toBe(0);
  });
});

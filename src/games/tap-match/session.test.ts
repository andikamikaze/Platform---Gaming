// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { allGroups } from "./logic";
import { TapMatchSession } from "./session";

const KEY = "gamespace.v2.tap-match";

function smallestGroup(session: TapMatchSession): readonly [number, number] {
  const groups = allGroups(session.board);
  const group = groups[groups.length - 1];
  if (!group) throw new Error("expected a tappable group");
  const cell = group[0];
  if (!cell) throw new Error("expected a cell");
  return cell;
}

describe("tap-match session", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("scores the tapped group, spends a move and passes the turn", () => {
    const session = new TapMatchSession();
    session.start(1);
    const [r, c] = smallestGroup(session);
    expect(session.playerTap(r, c)).toBe(true);
    expect(session.scores[0]).toBeGreaterThan(0);
    expect(session.movesLeft[0]).toBe(session.level.moves - 1);
    expect(session.turn).toBe(1);
  });

  it("lets the bot answer and keeps both move budgets separate", () => {
    const session = new TapMatchSession();
    session.start(1);
    const [r, c] = smallestGroup(session);
    session.playerTap(r, c);
    expect(session.botTap()).toBe(true);
    expect(session.scores[1]).toBeGreaterThan(0);
    expect(session.movesLeft[0] + session.movesLeft[1]).toBe(session.level.moves * 2 - 2);
  });

  it("flags cheat wins so progress is not saved", () => {
    const session = new TapMatchSession();
    session.start(1);
    const unlockedBefore = session.unlockedLevel;
    session.winCheat();
    expect(session.phase).toBe("over");
    expect(session.winner).toBe(0);
    expect(session.cheated).toBe(true);
    expect(session.unlockedLevel).toBe(unlockedBefore);
  });

  it("wipes saved progress and starts over at level 1 on new game", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({ schema: 1, unlocked: 6, bestLevel: 6, bestScore: 300 }),
    );
    const session = new TapMatchSession();
    expect(session.levelIndex).toBe(6);
    expect(session.unlockedLevel).toBe(6);
    session.addPoints(50);
    expect(session.scores[0]).toBe(50);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlockedLevel).toBe(1);
    expect(session.bestLevel).toBe(1);
    expect(session.bestScore).toBe(0);
    expect(session.scores).toEqual([0, 0]);
    expect(session.phase).toBe("playing");
    expect(session.cheated).toBe(false);

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      unlocked?: number;
      bestLevel?: number;
      bestScore?: number;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestLevel).toBe(1);
    expect(stored.bestScore).toBe(0);
  });
});

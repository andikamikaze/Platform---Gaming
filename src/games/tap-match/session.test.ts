import { describe, expect, it } from "vitest";
import { allGroups } from "./logic";
import { TapMatchSession } from "./session";

function smallestGroup(session: TapMatchSession): readonly [number, number] {
  const groups = allGroups(session.board);
  const group = groups[groups.length - 1];
  if (!group) throw new Error("expected a tappable group");
  const cell = group[0];
  if (!cell) throw new Error("expected a cell");
  return cell;
}

describe("tap-match session", () => {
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
});

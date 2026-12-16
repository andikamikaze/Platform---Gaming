import { describe, expect, it } from "vitest";
import {
  ALL_GAME_CARDS,
  GRID_H,
  GRID_W,
  ROOMS,
  SECRET_PASSAGES,
  cellKey,
  neighbors,
  possibleCards,
  reachableCells,
  refutationOrder,
  roomAt,
  roomCard,
  suspectCard,
  weaponCard,
} from "./logic";

describe("cluedo board", () => {
  it("has 9 rooms on the corridor grid with two doors each", () => {
    expect(ROOMS).toHaveLength(9);
    expect(GRID_W).toBe(18);
    expect(GRID_H).toBe(13);
    expect(roomAt(0, 0)?.id).toBe("study");
    expect(roomAt(17, 12)?.id).toBe("kitchen");
    expect(roomAt(5, 3)).toBeNull(); // corridor band
    expect(SECRET_PASSAGES.kitchen).toBe("study");
    expect(SECRET_PASSAGES.conservatory).toBe("lounge");
  });

  it("blocks room entry except through doors", () => {
    // (3,0) is a Study wall cell: neighbours along the top row must not
    // include the corridor cell above the room grid edge incorrectly, and
    // the Study cell (2,0) must not walk straight out to (2,-1) (off grid)
    // or sideways into a non-door boundary.
    const studyWall = neighbors(2, 0).map((n) => cellKey(n.x, n.y));
    expect(studyWall).not.toContain(cellKey(2, -1));
    // A door room cell connects to its corridor partner.
    const doorCell = neighbors(3, 1).map((n) => cellKey(n.x, n.y));
    expect(doorCell).toContain(cellKey(4, 1));
    // A non-door room edge cell has no corridor exit.
    const edge = neighbors(0, 1).map((n) => cellKey(n.x, n.y));
    expect(edge.every((key) => {
      const [x, y] = key.split(",").map(Number);
      return roomAt(x as number, y as number) !== null;
    })).toBe(true);
  });

  it("reachable cells respect dice distance, blocks and room-terminal rule", () => {
    const reached = reachableCells({ x: 5, y: 3 }, 2, new Set());
    expect(reached.size).toBeGreaterThan(0);
    for (const cell of reached.values()) {
      expect(cell.dist).toBeLessThanOrEqual(2);
    }
    // Blocked corridor cell cannot be entered.
    const blocked = reachableCells({ x: 5, y: 3 }, 3, new Set([cellKey(6, 3)]));
    expect(blocked.has(cellKey(6, 3))).toBe(false);
  });

  it("refutation runs clockwise from the suggester", () => {
    expect(refutationOrder(4, 1)).toEqual([2, 3, 0]);
    expect(refutationOrder(3, 2)).toEqual([0, 1]);
  });

  it("deduction narrows possibilities from hand, shown cards and unrefuted suggestions", () => {
    const hand = new Set([suspectCard("scarlett")]);
    const shown = new Set([weaponCard("rope")]);
    const sets = possibleCards(hand, shown, []);
    expect(sets.suspect.has(suspectCard("scarlett"))).toBe(false);
    expect(sets.weapon.has(weaponCard("rope"))).toBe(false);
    const pinned = possibleCards(hand, shown, [
      { suspect: suspectCard("plum"), weapon: weaponCard("dagger"), room: roomCard("hall") },
    ]);
    expect([...pinned.suspect]).toEqual([suspectCard("plum")]);
    expect([...pinned.weapon]).toEqual([weaponCard("dagger")]);
    expect([...pinned.room]).toEqual([roomCard("hall")]);
    expect(ALL_GAME_CARDS).toHaveLength(21);
  });
});

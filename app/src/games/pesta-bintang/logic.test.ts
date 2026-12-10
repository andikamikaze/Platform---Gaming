import { describe, expect, it } from "vitest";
import {
  BOARD,
  BOARD_LENGTH,
  FORK,
  JOIN,
  MINIGAMES,
  N_BRANCH,
  N_OUT,
  type MiniGameId,
  buildMinigame,
  createMatchState,
  cpuFork,
  distToStar,
  engineTick,
  evaluateCampaign,
  markerPos,
  miniGameDef,
  miniGameInput,
  minigameResults,
  mulberry32,
  relocateStar,
  standingCmp,
} from "./logic";
import { levelConfig } from "./levels";

function seededMatch(level = 1) {
  return createMatchState(level, levelConfig(level), [true, false, false, false]);
}

describe("party board", () => {
  it("keeps the 50-space loop with a fork and a shortcut", () => {
    expect(BOARD_LENGTH).toBe(50);
    expect(BOARD).toHaveLength(50);
    expect(BOARD[FORK]?.next).toEqual([FORK + 1, N_OUT]);
    expect(BOARD[N_OUT - 1]?.next).toEqual([0]);
    expect(BOARD[BOARD_LENGTH - 1]?.next).toEqual([JOIN]);
    expect(BOARD[N_OUT]?.next).toEqual([N_OUT + 1]);
    expect(BOARD[0]?.type).toBe("start");
  });

  it("keeps every space reachable from the start", () => {
    const seen = new Set<number>([0]);
    const queue = [0];
    while (queue.length) {
      const index = queue.shift();
      if (index === undefined) break;
      for (const next of BOARD[index]?.next ?? []) {
        if (!seen.has(next)) {
          seen.add(next);
          queue.push(next);
        }
      }
    }
    expect(seen.size).toBe(50);
  });

  it("has the legacy space mix (start, blue, red, event, item)", () => {
    const counts = new Map<string, number>();
    for (const space of BOARD) counts.set(space.type, (counts.get(space.type) ?? 0) + 1);
    expect(counts.get("start")).toBe(1);
    expect(counts.get("red")).toBe(10);
    expect(counts.get("event")).toBe(6);
    expect(counts.get("item")).toBe(5);
    expect(counts.get("blue")).toBe(28);
    expect(BOARD.filter((space) => space.next.length > 1)).toHaveLength(1);
  });

  it("measures distance to the star and picks a fork toward it", () => {
    const random = mulberry32(3);
    const star = relocateStar(-1, random);
    expect(star).toBeGreaterThan(0);
    expect(distToStar(0, 5)).toBe(5);
    // A star deep on the branch makes the shortcut the better fork choice.
    expect(cpuFork([FORK + 1, N_OUT], 47, random)).toBe(N_OUT);
    expect(cpuFork([FORK + 1, N_OUT], 2, random)).toBe(FORK + 1);
  });

  it("orders players by stars, coins, minigame wins, earned coins, then seat", () => {
    const players = seededMatch().players;
    players[1]!.stars = 2;
    expect(standingCmp(0, 1, players)).toBeGreaterThan(0);
    players[0]!.stars = 2;
    players[0]!.coins = 99;
    expect(standingCmp(0, 1, players)).toBeLessThan(0);
  });
});

describe("minigame engines", () => {
  it("defines the ten legacy minigames", () => {
    expect(MINIGAMES.map((game) => game.id)).toEqual([
      "coin-catch",
      "button-dash",
      "dodge-spikes",
      "memory-match",
      "tug-rope",
      "paint-zone",
      "relay-run",
      "boss-chase",
      "fortress",
      "bomb-pass",
    ]);
    expect(new Set(MINIGAMES.map((game) => game.engine))).toEqual(
      new Set(["coin", "mash", "spike", "memory", "paint", "lane", "bomb"]),
    );
  });

  it.each(MINIGAMES.map((game) => game.id))("runs %s to completion with CPU players", (id) => {
    const match = createMatchState(1, levelConfig(1), [false, false, false, false]);
    const random = mulberry32(11);
    const mg = buildMinigame(id as MiniGameId, [0, 1, 2, 3], match, random);
    mg.phase = "play";
    let tick = 0;
    while (mg.tick < mg.dur && !mg.early && tick < 1000) {
      mg.tick += 1;
      engineTick(mg, match.players, 0.5, random);
      tick += 1;
    }
    expect(mg.tick).toBeLessThanOrEqual(mg.dur);
    const result = minigameResults(mg, match.levelDef, false);
    expect(result.rows).toHaveLength(4);
    expect(result.rows.every((row) => Number.isFinite(row.coins) && row.coins >= 0)).toBe(true);
    expect(result.headline.length).toBeGreaterThan(0);
  });

  it("keeps ffa rewards equal to the winner/runner-up pot", () => {
    const match = createMatchState(1, levelConfig(1), [false, false, false, false]);
    const random = mulberry32(5);
    const mg = buildMinigame("button-dash", [0, 1, 2, 3], match, random);
    mg.phase = "play";
    mg.scores = [10, 6, 4, 1];
    const result = minigameResults(mg, match.levelDef, false);
    expect(result.rows.find((row) => row.p === 0)?.coins).toBe(10);
    expect(result.rows.find((row) => row.p === 1)?.coins).toBe(5);
    expect(result.rows.find((row) => row.p === 2)?.coins).toBe(0);
  });

  it("splits ties in the ffa pot", () => {
    const match = createMatchState(1, levelConfig(1), [false, false, false, false]);
    const random = mulberry32(5);
    const mg = buildMinigame("button-dash", [0, 1, 2, 3], match, random);
    mg.phase = "play";
    mg.scores = [8, 8, 2, 1];
    const result = minigameResults(mg, match.levelDef, false);
    expect(result.rows.filter((row) => row.place === 1).map((row) => row.coins)).toEqual([7, 7]);
  });

  it("accepts human presses only once per tick and blocks CPU seats", () => {
    const match = createMatchState(1, levelConfig(1), [true, false, false, false]);
    const random = mulberry32(9);
    const mg = buildMinigame("button-dash", [0, 1, 2, 3], match, random);
    mg.phase = "play";
    const before = mg.scores[0] ?? 0;
    expect(miniGameInput(mg, { k: "press", p: 0 }, match.players, random)).toBe(true);
    expect(mg.scores[0]).toBe(before + 1);
    expect(miniGameInput(mg, { k: "press", p: 0 }, match.players, random)).toBe(false);
    mg.tick = 3;
    expect(miniGameInput(mg, { k: "press", p: 1 }, match.players, random)).toBe(false);
  });

  it("moves the coin marker over time", () => {
    const match = createMatchState(1, levelConfig(1), [false, false, false, false]);
    const mg = buildMinigame("coin-catch", [0, 1], match, mulberry32(2));
    const start = markerPos(mg, 0);
    mg.tick = 10;
    expect(markerPos(mg, 0)).toBe((start + 30) % 100);
  });
});

describe("campaign scoring", () => {
  it("passes only when stars, coins and rank targets are met", () => {
    const match = createMatchState(1, levelConfig(1), [true, false, false, false]);
    match.ranking = [1, 0, 2, 3];
    match.players[0]!.stars = 0;
    const failed = evaluateCampaign(match, 0);
    expect(failed.passed).toBe(false);
    match.ranking = [0, 1, 2, 3];
    match.players[0]!.stars = 1;
    const passed = evaluateCampaign(match, 0);
    expect(passed.passed).toBe(true);
    expect(passed.reason).toBe("Target reached!");
  });
});

describe("seeded RNG", () => {
  it("is deterministic and in range", () => {
    const a = mulberry32(123);
    const b = mulberry32(123);
    for (let index = 0; index < 20; index += 1) {
      const value = a();
      expect(value).toBe(b());
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
    expect(miniGameDef("nope")).toBeUndefined();
    expect(N_BRANCH).toBe(6);
  });
});

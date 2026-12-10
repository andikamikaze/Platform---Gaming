import { describe, expect, it } from "vitest";
import {
  LIVES,
  SLOT_MS,
  SIZES,
  type LevelRules,
  balloonPosition,
  createTurn,
  findHint,
  highestActive,
  isBalloonActive,
  lifeMs,
  maxItemLifeMs,
  popBalloon,
  targetPointsAvailable,
  tickTurn,
  turnDurationMs,
} from "./logic";

const RULES: LevelRules = {
  target: "red",
  timerMs: 5000,
  targetScore: 5,
  items: [
    { lane: 0, color: "red", size: "S" }, // 3 points, spawns at 0
    { lane: 1, rocket: true }, // spawns at 1300
    { lane: 2, color: "red", size: "M" }, // 2 points, spawns at 2600
    { lane: 3, color: "blue", size: "L" }, // wrong color, spawns at 3900
  ],
};

function balloonByIndex(turn: ReturnType<typeof createTurn>, index: number) {
  const balloon = turn.balloons[index];
  if (!balloon) throw new Error(`missing balloon ${index}`);
  return balloon;
}

describe("balloon-pop rules", () => {
  it("builds the legacy spawn table with sizes, velocities and staggered spawns", () => {
    const turn = createTurn(RULES, 7);
    expect(turn.balloons).toHaveLength(4);
    const first = balloonByIndex(turn, 0);
    expect(first.size).toBe("S");
    expect(first.vy).toBe(SIZES.S.vy);
    expect(first.spawnAt).toBe(0);
    expect(balloonByIndex(turn, 1).spawnAt).toBe(SLOT_MS);
    expect(balloonByIndex(turn, 1).rocket).toBe(true);
    expect(balloonByIndex(turn, 2).spawnAt).toBe(SLOT_MS * 2);
    expect(turn.lives).toBe(LIVES);
    expect(turn.score).toBe(0);
    expect(turn.status).toBe("playing");
  });

  it("keeps the legacy timer but never ends before the last balloon lives", () => {
    const shortTimer: LevelRules = { ...RULES, timerMs: 1000 };
    const spawnBound = (RULES.items.length - 1) * SLOT_MS + maxItemLifeMs(RULES.items) + 300;
    expect(turnDurationMs(shortTimer)).toBe(Math.max(1000, spawnBound));
    expect(turnDurationMs(shortTimer)).toBeGreaterThan(shortTimer.timerMs);
    expect(turnDurationMs(RULES)).toBe(spawnBound);
  });

  it("moves balloons up the board and off the top", () => {
    const turn = createTurn(RULES, 1);
    const balloon = balloonByIndex(turn, 0);
    expect(balloonPosition(balloon, 0).y).toBe(690);
    expect(balloonPosition(balloon, 1000).y).toBe(690 - balloon.vy);
    expect(balloonPosition(balloon, lifeMs(balloon.vy)).y).toBeCloseTo(-70, 6);
    expect(isBalloonActive(balloon, lifeMs(balloon.vy) + 1)).toBe(false);
  });

  it("awards size points for target balloons and wins at the target score", () => {
    const turn = createTurn(RULES, 1);
    const small = balloonByIndex(turn, 0);
    const outcome = popBalloon(turn, small.id, 100);
    expect(outcome.ok).toBe(true);
    expect(outcome.kind).toBe("pop");
    expect(turn.score).toBe(3);
    expect(turn.status).toBe("playing");

    const medium = balloonByIndex(turn, 2);
    popBalloon(turn, medium.id, 2800);
    expect(turn.score).toBe(5);
    expect(turn.status).toBe("won");
    expect(turn.reason).toContain("clear");
  });

  it("rejects pops before a balloon spawned or after its grace window", () => {
    const turn = createTurn(RULES, 1);
    const medium = balloonByIndex(turn, 2);
    expect(popBalloon(turn, medium.id, 0).ok).toBe(false);
    const small = balloonByIndex(turn, 0);
    expect(popBalloon(turn, small.id, lifeMs(small.vy) + 301).ok).toBe(false);
  });

  it("costs a point for the wrong color and never drops below zero", () => {
    const turn = createTurn(RULES, 1);
    const wrong = balloonByIndex(turn, 3);
    const outcome = popBalloon(turn, wrong.id, SLOT_MS * 3 + 50);
    expect(outcome.kind).toBe("oops");
    expect(outcome.points).toBe(-1);
    expect(turn.score).toBe(0);
  });

  it("explodes rockets unless the shield is on", () => {
    const turn = createTurn(RULES, 1);
    const rocket = balloonByIndex(turn, 1);
    const boom = popBalloon(turn, rocket.id, SLOT_MS + 100);
    expect(boom.kind).toBe("boom");
    expect(turn.lives).toBe(LIVES - 1);

    const shielded = createTurn(RULES, 1);
    shielded.shield = true;
    const safe = popBalloon(shielded, balloonByIndex(shielded, 1).id, SLOT_MS + 100);
    expect(safe.kind).toBe("shield");
    expect(shielded.lives).toBe(LIVES);
  });

  it("loses the level when the turn timer runs out", () => {
    const turn = createTurn(RULES, 1);
    tickTurn(turn, turn.turnMs);
    expect(turn.status).toBe("lost");
    expect(turn.reason).toContain("Time's up");
  });

  it("loses the level when the last life is gone", () => {
    const turn = createTurn({ ...RULES, targetScore: 99 }, 1);
    turn.lives = 1;
    const rocket = balloonByIndex(turn, 1);
    popBalloon(turn, rocket.id, SLOT_MS + 100);
    expect(turn.status).toBe("lost");
    expect(turn.reason).toContain("ran out of lives");
  });

  it("picks the highest balloon per lane and the highest target for hints", () => {
    const turn = createTurn(RULES, 1);
    const highest = highestActive(turn, 3000, 0);
    expect(highest?.id).toBe(balloonByIndex(turn, 0).id);
    const hint = findHint(turn, 3000);
    expect(hint?.id).toBe(balloonByIndex(turn, 0).id);
    expect(highestActive(turn, 3000, 5)).toBeNull();
  });

  it("counts only target-color balloons as available points", () => {
    expect(targetPointsAvailable(RULES)).toBe(5);
    expect(targetPointsAvailable({ ...RULES, target: "blue" })).toBe(1);
  });
});

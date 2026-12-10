import { describe, expect, it } from "vitest";
import {
  ENDLESS_SEED,
  PREDEFINED_LEVELS,
  SHAPES,
  botAccuracy,
  generateEndlessLevel,
  isSolvable,
  memorizeMs,
  mulberry32,
  shuffle,
  speedBonus,
} from "./logic";
import { levelConfig, rememberWhereCampaign } from "./levels";
import { RememberSession } from "./session";

const validLevel = {
  grid: 3,
  objects: [
    { shape: "circle", cell: 0 },
    { shape: "square", cell: 4 },
  ],
  tray: ["square", "circle"],
};

describe("remember-where rules", () => {
  it("times the memorize phase at 2s plus 0.4s per shape", () => {
    expect(memorizeMs(0)).toBe(2000);
    expect(memorizeMs(3)).toBe(3200);
    expect(memorizeMs(6)).toBe(4400);
  });

  it("accepts only unique shapes on unique in-range cells with a tray permutation", () => {
    expect(isSolvable(validLevel)).toBe(true);
    expect(
      isSolvable({ ...validLevel, objects: [{ shape: "circle", cell: 0 }, { shape: "circle", cell: 4 }] }),
    ).toBe(false);
    expect(
      isSolvable({ ...validLevel, objects: [{ shape: "circle", cell: 0 }, { shape: "square", cell: 0 }] }),
    ).toBe(false);
    expect(
      isSolvable({ ...validLevel, objects: [{ shape: "circle", cell: 9 }, { shape: "square", cell: 4 }] }),
    ).toBe(false);
    expect(isSolvable({ ...validLevel, tray: ["circle"] })).toBe(false);
    expect(isSolvable({ ...validLevel, tray: ["circle", "circle"] })).toBe(false);
  });

  it("generates deterministic, solvable endless levels with the legacy tiers", () => {
    for (let index = 101; index <= 110; index += 1) {
      const first = generateEndlessLevel(index, ENDLESS_SEED);
      const second = generateEndlessLevel(index, ENDLESS_SEED);
      expect(JSON.stringify(first), `level ${index}`).toBe(JSON.stringify(second));
      expect(isSolvable(first), `level ${index}`).toBe(true);
      expect(first.grid, `level ${index}`).toBe(5);
    }
    expect(generateEndlessLevel(131, ENDLESS_SEED).grid).toBe(6);
  });

  it("loads all 100 handcrafted levels in order", () => {
    expect(rememberWhereCampaign.levels).toHaveLength(PREDEFINED_LEVELS);
    expect(levelConfig(1).grid).toBe(3);
    expect(levelConfig(100).grid).toBe(5);
    for (let index = 1; index <= PREDEFINED_LEVELS; index += 1) {
      expect(isSolvable(levelConfig(index)), `level ${index}`).toBe(true);
    }
  });

  it("keeps the legacy speed bonus formula", () => {
    expect(speedBonus(4, 0)).toBe(40);
    expect(speedBonus(4, 10)).toBe(20);
    expect(speedBonus(4, 100)).toBe(0);
  });

  it("shuffles deterministically and never drops items", () => {
    const first = shuffle(SHAPES, mulberry32(42));
    const second = shuffle(SHAPES, mulberry32(42));
    expect(first).toEqual(second);
    expect([...first].sort()).toEqual([...SHAPES].sort());
  });

  it("floors the bot accuracy at 55%", () => {
    expect(botAccuracy(1)).toBeCloseTo(0.85);
    expect(botAccuracy(20)).toBeCloseTo(0.55);
    expect(botAccuracy(50)).toBe(0.55);
  });
});

describe("remember-where session", () => {
  it("moves from memorize to pick, then clears and advances", () => {
    let clock = 0;
    const session = new RememberSession({}, () => clock);
    session.startRun("solo");
    expect(session.phase).toBe("memorize");
    clock += session.memMs;
    session.tick();
    expect(session.phase).toBe("pick");
    for (const object of session.round?.objects ?? []) session.place(object.id, object.cell);
    expect(session.phase).toBe("clear");
    expect(session.scores[0]).toBeGreaterThan(0);
    clock += 1200;
    session.tick();
    expect(session.levelIndex).toBe(2);
    expect(session.phase).toBe("memorize");
  });

  it("freezes the memorize deadline while suspended", () => {
    let clock = 0;
    const session = new RememberSession({}, () => clock);
    session.startRun("solo");
    const budget = session.memMs;
    clock += budget / 2;
    session.setSuspended(true);
    clock += 10_000;
    session.tick();
    expect(session.phase).toBe("memorize");
    session.setSuspended(false);
    clock += budget / 2;
    session.tick();
    expect(session.phase).toBe("pick");
  });

  it("ends the run when the three lives are gone", () => {
    let clock = 0;
    const session = new RememberSession({}, () => clock);
    session.startRun("solo");
    clock += session.memMs;
    session.tick();
    const id = session.tray[0];
    const target = session.round?.objects.find((object) => object.id === id);
    const wrongCell = target && target.cell === 0 ? 1 : 0;
    expect(id).toBeDefined();
    if (!id) return;
    for (let attempt = 0; attempt < 3; attempt += 1) session.place(id, wrongCell);
    expect(session.lives).toBe(0);
    expect(session.phase).toBe("over");
    expect(session.result?.cleared).toBe(false);
  });

  it("god mode keeps lives on a wrong placement", () => {
    let clock = 0;
    const session = new RememberSession({}, () => clock);
    session.startRun("solo");
    clock += session.memMs;
    session.tick();
    session.setCheat("god", true);
    const id = session.tray[0];
    if (!id) return;
    const target = session.round?.objects.find((object) => object.id === id);
    session.place(id, target && target.cell === 0 ? 1 : 0);
    expect(session.lives).toBe(3);
  });

  it("hands the turn to the bot and resolves its move", () => {
    let clock = 0;
    const session = new RememberSession({}, () => clock);
    session.startRun("bot");
    clock += session.memMs;
    session.tick();
    if (session.turn === 0) {
      const id = session.tray[0];
      if (!id) return;
      const target = session.round?.objects.find((object) => object.id === id);
      session.place(id, target && target.cell === 0 ? 1 : 0);
    }
    expect(session.turn).toBe(1);
    clock += 2000;
    session.tick();
    // The bot placed (turn back), lost the round's last attempt, or cleared it.
    expect(session.turn === 0 || session.phase === "clear" || session.phase === "over").toBe(true);
  });
});

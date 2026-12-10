import { describe, expect, it } from "vitest";
import {
  CoinMatch,
  type CoinLevel,
  FACES,
  budgetOf,
  hintFor,
  isFace,
  levelProblem,
  makeRng,
  opposite,
  rollFace,
  simulatePerfectLevel,
  targetOf,
} from "./logic";
import { coinFlipCampaign, generateEndlessLevel } from "./levels";

const LEVEL_ONE: CoinLevel = { id: 1, modalAwal: 0, target: 2, batasRonde: 6, seed: 1037, scriptEvent: null };

function level(overrides: Partial<CoinLevel> = {}): CoinLevel {
  return { ...LEVEL_ONE, ...overrides };
}

describe("coin flip primitives", () => {
  it("flips faces and validates them", () => {
    expect(opposite("heads")).toBe("tails");
    expect(opposite("tails")).toBe("heads");
    for (const face of FACES) expect(isFace(face)).toBe(true);
    expect(isFace("edge")).toBe(false);
    expect(isFace(undefined)).toBe(false);
  });

  it("matches the legacy mulberry32 stream", () => {
    const rng = makeRng(1037);
    expect([rng(), rng(), rng(), rng()]).toEqual([
      0.5652164593338966, 0.39907074510119855, 0.3927182664629072, 0.8917049954179674,
    ]);
    const other = makeRng(1037);
    expect(other()).toBe(0.5652164593338966);
    expect(makeRng(0)()).toBe(makeRng(1)());
  });

  it("rolls heads below the half threshold and tails above it", () => {
    expect(rollFace(() => 0)).toBe("heads");
    expect(rollFace(() => 0.4999)).toBe("heads");
    expect(rollFace(() => 0.5)).toBe("tails");
    expect(rollFace(() => 0.9999)).toBe("tails");
    const rng = makeRng(1037);
    expect([rollFace(rng), rollFace(rng), rollFace(rng)]).toEqual(["tails", "heads", "heads"]);
  });

  it("derives target and budget from the legacy level shape", () => {
    expect(targetOf(level())).toBe(2);
    expect(budgetOf(level())).toBe(6);
    expect(budgetOf(level({ modalAwal: 1, target: 6, batasRonde: 9 }))).toBe(10);
    // A zero budget falls back to the legacy default.
    expect(budgetOf(level({ target: 8, batasRonde: 0 }))).toBe(12);
  });

  it("rejects malformed level data", () => {
    expect(levelProblem(level())).toBeNull();
    expect(levelProblem(level({ id: 0 }))).not.toBeNull();
    expect(levelProblem(level({ target: 0 }))).not.toBeNull();
    expect(levelProblem(level({ target: 16 }))).not.toBeNull();
    expect(levelProblem(level({ target: 6, batasRonde: 5 }))).not.toBeNull();
    expect(levelProblem(level({ modalAwal: 2 }))).not.toBeNull();
    expect(levelProblem(level({ seed: 0 }))).not.toBeNull();
    expect(levelProblem({ ...level(), scriptEvent: "jackpot" as CoinLevel["scriptEvent"] })).not.toBeNull();
  });
});

describe("coin match rules", () => {
  it("opens with the legacy seat state", () => {
    const match = new CoinMatch(level());
    expect(match.target).toBe(2);
    expect(match.phase).toBe("call");
    expect(match.turn).toBe(0);
    expect(match.winner).toBeNull();
    for (const seat of match.seats) {
      expect(seat.budget).toBe(6);
      expect(seat.correct).toBe(0);
      expect(seat.used).toBe(0);
      expect(seat.history).toEqual([]);
    }
    // Setup draws the first outcome for each seat from the shared stream.
    expect(match.seats[0].next).toBe("tails");
    expect(match.seats[1].next).toBe("heads");
  });

  it("only accepts a valid call from the seat on turn", () => {
    const match = new CoinMatch(level());
    expect(match.call(1, "heads")).toBe(false);
    expect(match.call(0, "edge" as never)).toBe(false);
    expect(match.call(0, "heads")).toBe(true);
    expect(match.phase).toBe("flipping");
    expect(match.call(0, "heads")).toBe(false);
    expect(match.pending).toEqual({ seat: 0, call: "heads", outcome: "tails" });
  });

  it("scores hits, resets misses and alternates turns", () => {
    const match = new CoinMatch(level());
    match.call(0, match.seats[0].next);
    const hit = match.resolve();
    expect(hit).toMatchObject({ seat: 0, hit: true });
    expect(match.seats[0].correct).toBe(1);
    expect(match.seats[0].streak).toBe(1);
    expect(match.seats[0].used).toBe(1);
    expect(match.turn).toBe(1);
    expect(match.phase).toBe("call");

    match.call(1, opposite(match.seats[1].next));
    const miss = match.resolve();
    expect(miss).toMatchObject({ seat: 1, hit: false });
    expect(match.seats[1].streak).toBe(0);
    expect(match.turn).toBe(0);
  });

  it("declares the winner when a seat reaches the target", () => {
    const match = new CoinMatch(level({ target: 1 }));
    match.call(0, match.seats[0].next);
    match.resolve();
    expect(match.phase).toBe("over");
    expect(match.winner).toBe(0);
    expect(match.won).toBe(true);
  });

  it("falls back to score comparison when both budgets run out", () => {
    const match = new CoinMatch(level({ target: 5 }));
    match.seats[0].budget = 1;
    match.seats[1].budget = 1;
    match.call(0, match.seats[0].next);
    match.resolve();
    match.turn = 1;
    match.call(1, opposite(match.seats[1].next));
    match.resolve();
    expect(match.phase).toBe("over");
    expect(match.winner).toBe(0);

    const draw = new CoinMatch(level({ target: 5 }));
    draw.seats[0].budget = 1;
    draw.seats[1].budget = 1;
    draw.call(0, opposite(draw.seats[0].next));
    draw.resolve();
    draw.call(1, opposite(draw.seats[1].next));
    draw.resolve();
    expect(draw.winner).toBe("draw");
  });

  it("applies the legacy cheats", () => {
    const lucky = new CoinMatch(level());
    lucky.cheat(0, "lucky");
    lucky.call(0, opposite(lucky.seats[0].next));
    expect(lucky.resolve()?.hit).toBe(true);

    const rig = new CoinMatch(level());
    rig.cheat(0, "rig");
    rig.call(0, opposite(rig.seats[0].next));
    expect(rig.resolve()?.hit).toBe(true);
    expect(rig.seats[0].rig).toBe(false);

    const jinx = new CoinMatch(level());
    jinx.cheat(0, "jinx");
    expect(jinx.seats[1].jinx).toBe(true);
    jinx.turn = 1;
    jinx.call(1, jinx.seats[1].next);
    expect(jinx.resolve()?.hit).toBe(false);

    const peek = new CoinMatch(level());
    peek.cheat(0, "peek");
    expect(peek.seats[0].peek).toBe(true);
    peek.call(0, peek.seats[0].next);
    peek.resolve();
    expect(peek.seats[0].peek).toBe(false);

    const flips = new CoinMatch(level());
    flips.cheat(0, "flips");
    expect(flips.seats[0].budget).toBe(10);

    const win = new CoinMatch(level());
    win.cheat(0, "win");
    expect(win.phase).toBe("over");
    expect(win.winner).toBe(0);
    expect(win.seats[0].correct).toBe(win.target);
  });

  it("hints the next outcome only on the human turn", () => {
    const match = new CoinMatch(level());
    expect(hintFor(match)).toBe(match.seats[0].next);
    match.turn = 1;
    expect(hintFor(match)).toBeNull();
  });

  it("keeps bot calls deterministic", () => {
    const a = new CoinMatch(level());
    const b = new CoinMatch(level());
    expect([a.botCall(), a.botCall(), a.botCall()]).toEqual([b.botCall(), b.botCall(), b.botCall()]);
  });
});

describe("solvability", () => {
  it("proves every static level winnable with perfect information", () => {
    for (const entry of coinFlipCampaign.levels) {
      expect(simulatePerfectLevel(entry.data), entry.id).toBe(true);
    }
  });

  it("proves generated levels past 100 winnable", () => {
    for (const index of [101, 102, 150, 500, 9999]) {
      const data = generateEndlessLevel(index);
      expect(levelProblem(data), `level ${index}`).toBeNull();
      expect(simulatePerfectLevel(data), `level ${index}`).toBe(true);
    }
  });
});

import { describe, expect, it } from "vitest";
import {
  BASE_GAP,
  BASE_SHIFT,
  BASE_SPACING,
  BASE_SPEED,
  BIRD_X,
  FLAP_VY,
  HITBOX,
  MAX_FALL,
  PIPE_W,
  SKY_H,
  STEP,
  WORLD_H,
  WORLD_W,
  createMatch,
  createSeededRandom,
  effectiveGap,
  endlessTuning,
  flap,
  medalFor,
  nextMedal,
  step,
  type FlapLevelData,
  type FlapMatch,
  type PipePair,
} from "./logic";

const LEVEL: FlapLevelData = {
  id: 1,
  name: "Test",
  target: 100,
  gap: BASE_GAP,
  speed: BASE_SPEED,
  spacing: BASE_SPACING,
  shift: BASE_SHIFT,
  seed: 1234,
};

function fresh(mode: "campaign" | "endless" = "campaign"): FlapMatch {
  return createMatch({ levelIndex: 1, level: LEVEL, mode, seed: 1234 });
}

function start(st: FlapMatch): void {
  flap(st);
}

function pipeAt(x: number, gapY: number, gap = BASE_GAP): PipePair {
  return { id: 99, x, gapY, gap, scored: false };
}

describe("flappy-bird physics", () => {
  it("keeps a deterministic seeded RNG", () => {
    const first = createSeededRandom(99);
    const second = createSeededRandom(99);
    const other = createSeededRandom(100);
    const values = [first(), first(), first()];
    expect(values).toEqual([second(), second(), second()]);
    expect(values).not.toEqual([other(), other(), other()]);
  });

  it("starts ready and launches on the first flap", () => {
    const st = fresh();
    expect(st.phase).toBe("ready");
    expect(st.bird.vy).toBe(0);
    expect(flap(st)).toBe(true);
    expect(st.phase).toBe("play");
    expect(st.bird.vy).toBe(FLAP_VY);
  });

  it("replaces velocity on flap instead of adding to it", () => {
    const st = fresh();
    start(st);
    for (let i = 0; i < 20; i += 1) step(st, STEP);
    const falling = st.bird.vy;
    expect(falling).toBeGreaterThan(0);
    flap(st);
    expect(st.bird.vy).toBe(FLAP_VY);
  });

  it("caps the fall speed", () => {
    const st = fresh();
    start(st);
    for (let i = 0; i < 120; i += 1) step(st, STEP);
    expect(st.bird.vy).toBeLessThanOrEqual(MAX_FALL);
  });

  it("uses a smaller hitbox than the visual bird", () => {
    expect(HITBOX).toBeLessThan(1);
    expect(HITBOX).toBeGreaterThan(0.5);
  });

  it("ends the run on the ground and the ceiling", () => {
    const ground = fresh();
    start(ground);
    ground.bird.y = SKY_H - 2;
    ground.bird.vy = 300;
    step(ground, STEP);
    expect(ground.phase).toBe("over");
    expect(ground.deathReason).toBe("ground");

    const ceiling = fresh();
    start(ceiling);
    ceiling.bird.y = 2;
    ceiling.bird.vy = -300;
    step(ceiling, STEP);
    expect(ceiling.phase).toBe("over");
    expect(ceiling.deathReason).toBe("ceiling");
  });

  it("ends the run when the bird hits a pipe", () => {
    const st = fresh();
    start(st);
    st.pipes = [pipeAt(BIRD_X - PIPE_W / 2, 80)];
    st.bird.y = 400;
    step(st, STEP);
    expect(st.phase).toBe("over");
    expect(st.deathReason).toBe("pipe");
  });

  it("does not die while invincible", () => {
    const st = fresh();
    start(st);
    st.cheats.god = true;
    st.pipes = [pipeAt(BIRD_X - PIPE_W / 2, 80)];
    st.bird.y = 400;
    step(st, STEP);
    expect(st.phase).toBe("play");
  });
});

describe("flappy-bird pipes and scoring", () => {
  it("spawns pipe pairs inside the safe bounds and shift limit", () => {
    const st = fresh();
    start(st);
    for (let i = 0; i < 3600; i += 1) {
      step(st, STEP);
      if (st.phase === "over") break;
    }
    for (const pipe of st.pipes) {
      expect(pipe.gapY - pipe.gap / 2).toBeGreaterThan(0);
      expect(pipe.gapY + pipe.gap / 2).toBeLessThan(SKY_H);
    }
    // On-screen pairs keep the configured spacing.
    const xs = st.pipes.map((pipe) => pipe.x);
    for (let i = 1; i < xs.length; i += 1) {
      expect((xs[i] ?? 0) - (xs[i - 1] ?? 0)).toBeCloseTo(BASE_SPACING, 0);
    }
  });

  it("scores one point per pipe, exactly once", () => {
    const st = fresh();
    start(st);
    st.bird.y = 280;
    st.bird.vy = 0;
    st.pipes = [pipeAt(BIRD_X - PIPE_W - 1, 280, 400)];
    step(st, STEP);
    expect(st.passed).toBe(1);
    step(st, STEP);
    expect(st.passed).toBe(1);
  });

  it("clears a campaign level when the target is reached", () => {
    const st = createMatch({
      levelIndex: 1,
      level: { ...LEVEL, target: 1 },
      mode: "campaign",
      seed: 1234,
    });
    start(st);
    st.bird.y = 280;
    st.pipes = [pipeAt(BIRD_X - PIPE_W - 1, 280, 400)];
    step(st, STEP);
    expect(st.phase).toBe("clear");
  });

  it("never clears an endless run", () => {
    const st = createMatch({
      levelIndex: 101,
      level: { ...LEVEL, target: 1 },
      mode: "endless",
      seed: 1234,
    });
    start(st);
    st.bird.y = 280;
    st.pipes = [pipeAt(BIRD_X - PIPE_W - 1, 280, 400)];
    step(st, STEP);
    expect(st.phase).toBe("play");
    expect(st.passed).toBe(1);
  });

  it("keeps the whole match deterministic for the same seed and taps", () => {
    const run = (): FlapMatch => {
      const st = fresh();
      start(st);
      for (let i = 0; i < 600; i += 1) {
        if (i % 24 === 0 && st.phase === "play") flap(st);
        step(st, STEP);
        if (st.phase === "over") break;
      }
      return st;
    };
    const first = run();
    const second = run();
    expect({
      bird: first.bird,
      pipes: first.pipes,
      passed: first.passed,
      rng: first.rng,
      phase: first.phase,
    }).toEqual({
      bird: second.bird,
      pipes: second.pipes,
      passed: second.passed,
      rng: second.rng,
      phase: second.phase,
    });
  });
});

describe("flappy-bird difficulty and medals", () => {
  it("follows the PRD endless bands", () => {
    const base = { gap: 150, speed: 160, spacing: 220, shift: 120 };
    expect(endlessTuning(0, base)).toEqual({ speed: 160, gap: 150 });
    expect(endlessTuning(9, base)).toEqual({ speed: 160, gap: 150 });
    expect(endlessTuning(10, base)).toEqual({ speed: 176, gap: 150 });
    expect(endlessTuning(25, base)).toEqual({ speed: 192, gap: 140 });
    expect(endlessTuning(50, base)).toEqual({ speed: 208, gap: 140 });
  });

  it("maps scores to medals and the next threshold", () => {
    expect(medalFor(0)).toBeNull();
    expect(medalFor(9)).toBeNull();
    expect(medalFor(10)).toBe("bronze");
    expect(medalFor(24)).toBe("bronze");
    expect(medalFor(25)).toBe("silver");
    expect(medalFor(49)).toBe("silver");
    expect(medalFor(50)).toBe("gold");
    expect(medalFor(500)).toBe("gold");
    expect(nextMedal(0)).toEqual({ at: 10, medal: "bronze" });
    expect(nextMedal(10)).toEqual({ at: 25, medal: "silver" });
    expect(nextMedal(25)).toEqual({ at: 50, medal: "gold" });
    expect(nextMedal(50)).toBeNull();
  });

  it("widens existing pipes with the wide-gap cheat", () => {
    const pipe = pipeAt(100, 250);
    expect(effectiveGap(pipe, { god: false, slow: false, wide: false })).toBe(BASE_GAP);
    expect(effectiveGap(pipe, { god: false, slow: false, wide: true })).toBe(BASE_GAP + 40);
  });

  it("keeps the world portrait", () => {
    expect(WORLD_W).toBeLessThan(WORLD_H);
    expect(SKY_H).toBeLessThan(WORLD_H);
  });
});

import { describe, expect, it } from "vitest";
import {
  ARENA_W,
  CAMPAIGN_TOTAL,
  ENEMY_MAP,
  type InputState,
  NO_INPUT,
  SHIP_Y,
  applyLevelMods,
  buildInvaderLevel,
  cellX,
  cellY,
  createMatch,
  fleetSpeed,
  genLevel,
  generateEndlessLevel,
  hintLine,
  isLevelSolvable,
  levelFairness,
  levelProblems,
  mulberry32,
  stepMatch,
} from "./logic";
import { levelConfig, spaceInvadersCampaign } from "./levels";

const STEP = 1 / 60;
const FIRE: InputState = { left: false, right: false, fire: true, tx: null };

function playing(mode: "solo" | "bot" | "duel" = "solo", levelIndex = 1) {
  const state = createMatch({ mode, levelIndex, level: levelConfig(levelIndex) });
  state.phase = "play";
  state.msgT = 0;
  return state;
}

describe("space-invaders levels", () => {
  it("builds the legacy formation for level 1", () => {
    const lvl = buildInvaderLevel(levelConfig(1));
    expect(lvl.rows).toBe(3);
    expect(lvl.cols).toBe(6);
    expect(lvl.count).toBe(18);
    expect(lvl.cells.filter(Boolean)).toHaveLength(18);
    expect(lvl.left).toBe((ARENA_W - 6 * 44) / 2);
    expect(lvl.pat).toBe("FULL");
  });

  it("clips handcrafted shapes to the level grid", () => {
    const full = buildInvaderLevel(levelConfig(100));
    expect(full.rows).toBe(6);
    expect(full.cols).toBe(10);
    expect(full.count).toBeGreaterThan(0);

    const clipped = buildInvaderLevel({ ...levelConfig(100), rows: 3, cols: 6 });
    expect(clipped.cells).toHaveLength(18);
    expect(clipped.count).toBeLessThanOrEqual(full.count);
  });

  it("speeds the fleet up as invaders are shot", () => {
    const lvl = buildInvaderLevel(levelConfig(1));
    expect(fleetSpeed(lvl, lvl.count)).toBeCloseTo(lvl.base);
    expect(fleetSpeed(lvl, lvl.count / 2)).toBeGreaterThan(lvl.base);
    expect(fleetSpeed(lvl, 1)).toBeGreaterThan(fleetSpeed(lvl, lvl.count - 1));
  });

  it("clamps mission modifiers into the legacy envelope", () => {
    const tuned = applyLevelMods({
      ...levelConfig(1),
      speed: 999,
      descent: 999,
      bombInt: 999,
      bombV: 999,
      maxBombs: 999,
    });
    expect(tuned.speed).toBe(66);
    expect(tuned.descent).toBe(18);
    expect(tuned.bombInt).toBe(2);
    expect(tuned.bombV).toBe(240);
    expect(tuned.maxBombs).toBe(6);
  });

  it("passes the fairness guard for all 100 static levels", () => {
    expect(spaceInvadersCampaign.levels).toHaveLength(CAMPAIGN_TOTAL);
    for (const level of spaceInvadersCampaign.levels) {
      expect(levelProblems(level.data), level.id).toEqual([]);
      expect(isLevelSolvable(level.data), level.id).toBe(true);
      expect(levelFairness(buildInvaderLevel(level.data)).ratio, level.id).toBeGreaterThanOrEqual(1.35 - 1e-9);
    }
  });

  it("rejects malformed levels", () => {
    const base = levelConfig(1);
    const broken = { ...base, id: 0, name: " ", rows: 99, cols: 1, pat: "NOPE", speed: Number.NaN, mods: ["nope"] };
    expect(levelProblems(broken).length).toBeGreaterThan(0);
    expect(isLevelSolvable({ ...base, rows: 99 })).toBe(false);
  });

  it("generates deterministic endless formations", () => {
    for (let index = 101; index <= 120; index += 1) {
      const first = generateEndlessLevel(index);
      const second = generateEndlessLevel(index);
      expect(first, `level ${index}`).toEqual(second);
      expect(levelProblems(first), `level ${index}`).toEqual([]);
      expect(isLevelSolvable(first), `level ${index}`).toBe(true);
      expect(first.endless).toBe(true);
      expect(first.id).toBe(index);
    }
    expect(genLevel(137, 1234)).toEqual(genLevel(137, 1234));
  });

  it("keeps the seeded rng deterministic", () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });
});

describe("space-invaders match", () => {
  it("starts a solo match in the intro with three lives", () => {
    const state = createMatch({ mode: "solo", levelIndex: 1, level: levelConfig(1) });
    expect(state.phase).toBe("intro");
    expect(state.slots[0].lives).toBe(3);
    expect(state.slots[0].name).toBe("You");
    expect(state.aliveN).toBe(state.lvl.count);
    expect(state.msg).toContain("LEVEL 1");
  });

  it("shoots an invader for 10 points", () => {
    const state = playing();
    const lvl = state.lvl;
    const cx = cellX(lvl, 0, state.ox);
    const cy = cellY(lvl, 0, state.oy);
    const before = state.slots[0].score;
    const alive = state.aliveN;
    state.bullets.push({ x: cx, y: cy + 10, owner: 0 });
    stepMatch(state, STEP, NO_INPUT);
    expect(state.lvl.cells[0]).toBe(0);
    expect(state.aliveN).toBe(alive - 1);
    expect(state.slots[0].score).toBe(before + 10);
  });

  it("a bomb hit costs a life and grants invulnerability", () => {
    const state = playing();
    state.slots[0].invuln = 0;
    state.bombs.push({ x: state.slots[0].x, y: SHIP_Y - 5 });
    stepMatch(state, STEP, NO_INPUT);
    expect(state.slots[0].lives).toBe(2);
    expect(state.slots[0].invuln).toBeGreaterThan(0);
  });

  it("god mode blocks bomb damage", () => {
    const state = playing();
    state.cheats.god = true;
    state.slots[0].invuln = 0;
    state.bombs.push({ x: state.slots[0].x, y: SHIP_Y - 5 });
    stepMatch(state, STEP, NO_INPUT);
    expect(state.slots[0].lives).toBe(3);
  });

  it("breaching resets the formation and costs a life", () => {
    const state = playing();
    state.oy = 500;
    stepMatch(state, STEP, NO_INPUT);
    expect(state.oy).toBe(0);
    expect(state.slots[0].lives).toBe(2);
  });

  it("ends the solo run after three breaches", () => {
    const state = playing();
    for (let i = 0; i < 3; i += 1) {
      state.oy = 500;
      stepMatch(state, STEP, NO_INPUT);
    }
    expect(state.slots[0].lives).toBe(0);
    expect(state.phase).toBe("over");
    expect(state.winner).toBe(-1);
  });

  it("clearing the last invader advances the level", () => {
    const state = playing();
    state.lvl.cells.fill(0);
    state.lvl.cells[0] = 1;
    state.aliveN = 1;
    const cx = cellX(state.lvl, 0, state.ox);
    const cy = cellY(state.lvl, 0, state.oy);
    state.bullets.push({ x: cx, y: cy + 10, owner: 0 });
    stepMatch(state, STEP, NO_INPUT);
    expect(state.cleared).toBe(true);
    expect(state.level).toBe(2);
    expect(state.slots[0].score).toBe(60);
  });

  it("ends a duel turn when the clock runs out", () => {
    const state = playing("duel");
    state.turnT = 0.005;
    stepMatch(state, STEP, NO_INPUT);
    expect(state.phase).toBe("turnend");
    expect(state.turnIdx).toBe(1);
    for (let i = 0; i < 70; i += 1) stepMatch(state, STEP, NO_INPUT);
    expect(state.active).toBe((state.first + 1) % 2);
    expect(state.turnT).toBeGreaterThan(0);
  });

  it("drives the bot seat with the legacy AI", () => {
    const state = playing("bot");
    state.first = 0;
    state.active = 1;
    state.turnIdx = 1;
    for (let i = 0; i < 180; i += 1) stepMatch(state, STEP, NO_INPUT);
    expect(state.shots).toBeGreaterThan(0);
    expect(state.botInput.fire).toBe(true);
  });

  it("is deterministic for the same level, seed and inputs", () => {
    const a = playing();
    const b = playing();
    for (let i = 0; i < 300; i += 1) {
      stepMatch(a, STEP, FIRE);
      stepMatch(b, STEP, FIRE);
    }
    expect(a.rng.state).toBe(b.rng.state);
    expect(a.ox).toBe(b.ox);
    expect(a.oy).toBe(b.oy);
    expect(a.slots[0].score).toBe(b.slots[0].score);
    expect(a.bombs.map((bomb) => bomb.y)).toEqual(b.bombs.map((bomb) => bomb.y));
  });

  it("uses the legacy 11x8 invader sprite", () => {
    expect(ENEMY_MAP).toHaveLength(8);
    for (const row of ENEMY_MAP) expect(row).toHaveLength(11);
  });

  it("offers a hint for every phase", () => {
    const state = playing();
    expect(hintLine(state).length).toBeGreaterThan(0);
    state.phase = "over";
    state.winner = 0;
    expect(hintLine(state).length).toBeGreaterThan(0);
  });
});

import { describe, expect, it } from "vitest";
import {
  FIXED_DT,
  GY,
  HP0,
  MOVE,
  PH,
  READY_T,
  VIEW_H,
  type InputState,
  batPos,
  botInput,
  buildLevel,
  buildLevelFromSpec,
  createRace,
  mulberry32,
  sawX,
  simTick,
  step,
  validateLevel,
} from "./logic";
import { CAVE_LEVEL_SPECS, levelConfig } from "./levels";

const idle = (): InputState => ({ l: false, r: false, jh: false, jp: false });

describe("cave generation", () => {
  it("seeds a deterministic RNG", () => {
    const first = mulberry32(42);
    const second = mulberry32(42);
    const third = mulberry32(43);
    expect([first(), first(), first()]).toEqual([second(), second(), second()]);
    expect(mulberry32(42)()).not.toBe(third());
  });

  it("builds the first handcrafted cave", () => {
    const spec = CAVE_LEVEL_SPECS[0];
    expect(spec).toBeDefined();
    if (!spec) return;
    const lvl = buildLevelFromSpec(spec);
    expect(lvl.name).toBe("Cave Mouth");
    expect(lvl.worldW).toBeGreaterThan(900);
    expect(lvl.ground.length).toBeGreaterThan(0);
    expect(lvl.cps.length).toBeGreaterThan(0);
    expect(lvl.gems.length).toBeGreaterThan(0);
    expect(validateLevel(lvl)).toBe(true);
  });

  it("generates deterministic, reachable endless caves", () => {
    const a = buildLevel(899819);
    const b = buildLevel(899819);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    expect(validateLevel(a)).toBe(true);
    expect(a.worldW).toBeGreaterThan(1000);
  });

  it("rejects a cave whose exit ground is out of jump range", () => {
    const lvl = buildLevel(1234);
    const first = lvl.ground[0];
    const last = lvl.ground[lvl.ground.length - 1];
    if (!first || !last) return;
    const broken = {
      ...lvl,
      ground: [first, { ...last, x: last.x + 5000 }],
      plats: [],
      solids: [first, { ...last, x: last.x + 5000 }],
    };
    expect(validateLevel(broken)).toBe(false);
  });

  it("serves campaign levels by index", () => {
    expect(levelConfig(1).name).toBe("Cave Mouth");
    expect(levelConfig(100).name).toBe("The Summit");
    expect(levelConfig(101).name).toBe("Endless Cave 101");
  });
});

describe("platforming physics", () => {
  it("lands the racer on the ground", () => {
    const lvl = levelConfig(1);
    const racer = createRace(lvl).racers[0];
    racer.y = 100;
    racer.og = false;
    for (let i = 0; i < 300; i += 1) step(racer, idle(), FIXED_DT, lvl.solids, lvl.worldW);
    expect(racer.og).toBe(true);
    expect(racer.y).toBeCloseTo(GY - PH, 1);
  });

  it("jumps when the jump is buffered and rises while held", () => {
    const lvl = levelConfig(1);
    const racer = createRace(lvl).racers[0];
    const startY = racer.y;
    step(racer, { ...idle(), jp: true, jh: true }, FIXED_DT, lvl.solids, lvl.worldW);
    expect(racer.vy).toBeLessThan(0);
    for (let i = 0; i < 30; i += 1) step(racer, { ...idle(), jh: true }, FIXED_DT, lvl.solids, lvl.worldW);
    expect(racer.y).toBeLessThan(startY);
  });

  it("cuts the jump when the button is released", () => {
    const lvl = levelConfig(1);
    const full = createRace(lvl).racers[0];
    const cut = createRace(lvl).racers[0];
    step(full, { ...idle(), jp: true, jh: true }, FIXED_DT, lvl.solids, lvl.worldW);
    step(cut, { ...idle(), jp: true, jh: true }, FIXED_DT, lvl.solids, lvl.worldW);
    for (let i = 0; i < 12; i += 1) {
      step(full, { ...idle(), jh: true }, FIXED_DT, lvl.solids, lvl.worldW);
      step(cut, idle(), FIXED_DT, lvl.solids, lvl.worldW);
    }
    expect(cut.y).toBeGreaterThan(full.y);
  });

  it("moves horizontally with input", () => {
    const lvl = levelConfig(1);
    const racer = createRace(lvl).racers[0];
    const startX = racer.x;
    for (let i = 0; i < 30; i += 1) step(racer, { ...idle(), r: true }, FIXED_DT, lvl.solids, lvl.worldW);
    expect(racer.x).toBeGreaterThan(startX);
    expect(racer.face).toBe(1);
  });

  it("walks the bot forward on level 1", () => {
    const lvl = levelConfig(1);
    const state = createRace(lvl);
    const bot = state.racers[1];
    const startX = bot.x;
    bot.go = true;
    for (let i = 0; i < 240; i += 1) {
      const input = botInput(lvl, bot, state.t, FIXED_DT);
      step(bot, input, FIXED_DT, lvl.solids, lvl.worldW, { move: MOVE * 0.93 });
      state.t += FIXED_DT;
    }
    expect(bot.x).toBeGreaterThan(startX + 10);
  });
});

describe("race simulation", () => {
  it("holds both racers during the countdown, then releases them", () => {
    const lvl = levelConfig(1);
    const state = createRace(lvl);
    const startX = state.racers[0].x;
    const steps = Math.ceil(READY_T / FIXED_DT) - 2;
    for (let i = 0; i < steps; i += 1) simTick(state, lvl, [idle(), idle()], FIXED_DT);
    expect(state.racers[0].go).toBe(false);
    expect(state.racers[0].x).toBe(startX);
    for (let i = 0; i < 10; i += 1) simTick(state, lvl, [idle(), idle()], FIXED_DT);
    expect(state.racers[0].go).toBe(true);
    expect(state.racers[1].go).toBe(true);
  });

  it("finishes when a racer reaches the exit", () => {
    const lvl = levelConfig(1);
    const state = createRace(lvl);
    state.t = READY_T + 1;
    const racer = state.racers[0];
    racer.go = true;
    racer.x = lvl.exit.x + 10;
    racer.y = lvl.exit.y + 10;
    const events = simTick(state, lvl, [idle(), idle()], FIXED_DT);
    expect(events.some((event) => event.kind === "fin")).toBe(true);
    expect(state.phase).toBe("over");
    expect(state.winner).toBe(0);
  });

  it("respawns at the checkpoint after falling", () => {
    const lvl = levelConfig(1);
    const state = createRace(lvl);
    state.t = READY_T + 1;
    const racer = state.racers[0];
    racer.go = true;
    racer.hp = HP0;
    racer.x = 100;
    racer.y = VIEW_H + 100;
    simTick(state, lvl, [idle(), idle()], FIXED_DT);
    expect(racer.hp).toBe(HP0 - 1);
    expect(racer.y).toBeLessThan(VIEW_H);
    expect(racer.inv).toBeGreaterThan(0);
  });

  it("ends the race when the player loses the last heart", () => {
    const lvl = levelConfig(1);
    const state = createRace(lvl);
    state.t = READY_T + 1;
    const racer = state.racers[0];
    racer.go = true;
    racer.hp = 1;
    racer.y = VIEW_H + 100;
    const events = simTick(state, lvl, [idle(), idle()], FIXED_DT);
    expect(events.some((event) => event.kind === "dead")).toBe(true);
    expect(state.phase).toBe("over");
    expect(state.winner).toBe(1);
  });

  it("moves saws and bats deterministically", () => {
    const saw = { cx: 100, amp: 50, y: 0, r: 15, sp: 2, ph: 0 };
    expect(sawX(saw, 0)).toBe(100);
    expect(sawX(saw, 1)).toBeCloseTo(100 + Math.sin(2) * 50, 6);
    const bat = { x0: 0, x1: 100, y: 0, amp: 10, v: 50, ph: 0 };
    expect(batPos(bat, 0)).toEqual([0, 0]);
    expect(batPos(bat, 1)).toEqual([50, Math.sin(2.2) * 10]);
    expect(batPos(bat, 2)).toEqual([100, Math.sin(4.4) * 10]);
  });
});

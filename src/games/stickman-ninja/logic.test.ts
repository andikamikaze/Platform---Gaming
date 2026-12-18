import { describe, expect, it } from "vitest";
import {
  ALARM_MAX,
  GADGET_MAX,
  GROUND_Y,
  GUARD_HP,
  GUARD_KINDS,
  type InputState,
  type LevelLayout,
  assignGuardKinds,
  botProbe,
  buildLevel,
  createMatch,
  emptyInput,
  freshCheats,
  generateLevelDef,
  guardSees,
  mulberry32,
  rating,
  simulate,
  stepGuard,
  takedownEligible,
  terrainReachable,
} from "./logic";
import { LEGACY_LEVELS } from "./levels";

function flatLayout(overrides: Partial<LevelLayout> = {}): LevelLayout {
  return {
    seed: 1,
    W: 2000,
    grounds: [[0, 2000]],
    crates: [],
    plats: [],
    bushes: [],
    hide: [],
    rooms: [],
    ladders: [],
    walls: [],
    lamps: [],
    guards: [],
    coins: [],
    cps: [70],
    scroll: { x: 1600, y: GROUND_Y },
    gate: { x: 1900 },
    hills: [],
    pagodas: [],
    stars: [],
    def: null,
    levelNum: 1,
    ...overrides,
  };
}

function input(partial: Partial<InputState>): InputState {
  return { ...emptyInput(), ...partial };
}

function soloMatch(layout: LevelLayout) {
  const match = createMatch({ layout, levelNum: 1, kind: "solo", seed: 7, first: 0, cheats: freshCheats() });
  match.phase = "run";
  match.count = 0;
  const racer = match.racers[0];
  if (!racer) throw new Error("solo match must have a player racer");
  return { match, racer };
}

describe("stickman-ninja logic", () => {
  it("seeds a deterministic RNG", () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    for (let i = 0; i < 5; i += 1) expect(a()).toBe(b());
  });

  it("builds a traversable level from legacy data", () => {
    const def = LEGACY_LEVELS[0];
    if (!def) throw new Error("legacy level 1 missing");
    const layout = buildLevel(def.seed, def);
    expect(layout.W).toBeGreaterThan(2000);
    expect(layout.grounds[0]?.[0]).toBe(0);
    expect(layout.grounds[layout.grounds.length - 1]?.[1]).toBe(layout.W);
    expect(terrainReachable(layout)).toBe(true);
    expect(layout.guards.length).toBeGreaterThanOrEqual(2);
    expect(layout.scroll.x).toBeLessThan(layout.gate.x);
    expect(layout.coins.length).toBeGreaterThan(0);
  });

  it("rejects impassable terrain", () => {
    expect(terrainReachable({ W: 2000, grounds: [[0, 500]], crates: [] })).toBe(false);
  });

  it("can complete sampled campaign levels with the legacy bot policy", () => {
    for (const index of [0, 9, 49, 99]) {
      const def = LEGACY_LEVELS[index];
      if (!def) throw new Error(`legacy level ${index + 1} missing`);
      const probe = botProbe(buildLevel(def.seed, def));
      expect(probe.won, `level ${def.id}`).toBe(true);
      expect(probe.scroll, `level ${def.id}`).toBe(true);
    }
  });

  it("generates deterministic endless levels", () => {
    const a = generateLevelDef(101);
    const b = generateLevelDef(101);
    expect(a).toEqual(b);
    expect(a.endless).toBe(true);
    expect(a.seed).toBe(b.seed);
    expect(generateLevelDef(1000).guards).toBeGreaterThanOrEqual(6);
  });

  it("runs, jumps and double jumps with the legacy physics", () => {
    const { match, racer } = soloMatch(flatLayout());
    const start = racer.x;
    for (let i = 0; i < 30; i += 1) simulate(match, 1 / 60, input({ r: true }));
    expect(racer.x).toBeGreaterThan(start + 50);

    const beforeY = racer.y;
    simulate(match, 1 / 60, input({ j: true }));
    expect(racer.vy).toBeLessThan(0);
    expect(racer.y).toBeLessThan(beforeY);

    // Release and jump again in the air: the legacy second jump uses 92% of
    // the jump velocity and resets the fall.
    simulate(match, 1 / 60, emptyInput());
    simulate(match, 1 / 60, input({ j: true }));
    expect(racer.jumps).toBe(2);
    expect(racer.vy).toBeLessThan(-400);
  });

  it("stops at crates", () => {
    const layout = flatLayout({ crates: [[300, 320, 50, 60]] });
    const { match, racer } = soloMatch(layout);
    for (let i = 0; i < 120; i += 1) simulate(match, 1 / 60, input({ r: true }));
    expect(racer.x).toBeLessThanOrEqual(300 - 8 + 0.001);
    expect(racer.x).toBeGreaterThan(250);
  });

  it("sees the player only inside the cone with clear line of sight", () => {
    const guard = { id: 0, x: 500, y: GROUND_Y, a: 400, b: 600, dir: -1, spd: 0, faceA: Math.PI, state: "patrol" as const, pauseT: 0, investT: 0, investX: 0, alertT: 0, koT: 0, chaseT: 0, attackT: 0, atkCd: 0, hp: 2, maxHp: 2, staggerT: 0, kind: "ashigaru" as const, listenT: 0, listening: false };
    const { match, racer } = soloMatch(flatLayout({ guards: [{ a: 400, b: 600, x: 500, spd: 0, dir: -1 }] }));
    racer.x = 450;
    expect(guardSees(match, guard, racer)).not.toBeNull();

    racer.hidden = true;
    expect(guardSees(match, guard, racer)).toBeNull();
    racer.hidden = false;

    racer.x = 900; // out of range
    expect(guardSees(match, guard, racer)).toBeNull();

    racer.x = 450;
    match.layout.crates.push([460, 330, 10, 50]); // wall between guard and racer
    expect(guardSees(match, guard, racer)).toBeNull();
  });

  it("fills the detection meter and counts an alarm", () => {
    const layout = flatLayout({ guards: [{ a: 400, b: 600, x: 500, spd: 0, dir: -1 }] });
    const { match, racer } = soloMatch(layout);
    match.cheats.freeze = true; // guards hold still so the test is stable
    racer.x = 450;
    for (let i = 0; i < 240 && racer.alarms === 0; i += 1) simulate(match, 1 / 60, emptyInput());
    expect(racer.alarms).toBe(1);
    expect(racer.meter).toBeGreaterThanOrEqual(0);
  });

  it("takedowns from behind knock the guard out", () => {
    const layout = flatLayout({ guards: [{ a: 400, b: 600, x: 500, spd: 0, dir: 1 }] });
    const { match, racer } = soloMatch(layout);
    match.cheats.freeze = true;
    racer.x = 470;
    simulate(match, 1 / 60, input({ a: true }));
    expect(match.guards[0]?.state).toBe("ko");
    expect(racer.kos).toBe(1);
  });

  it("takes the scroll, then finishes at the gate", () => {
    const { match, racer } = soloMatch(flatLayout());
    racer.x = match.layout.scroll.x;
    racer.y = GROUND_Y;
    simulate(match, 1 / 60, emptyInput());
    expect(racer.scroll).toBe(true);
    expect(match.scrollTaken).toBe(0);

    racer.x = match.layout.gate.x;
    racer.y = GROUND_Y;
    racer.onGround = true;
    simulate(match, 1 / 60, emptyInput());
    expect(match.phase).toBe("end");
    expect(match.winner).toBe(0);
  });

  it("spends smoke and stone gadgets", () => {
    const { match, racer } = soloMatch(flatLayout());
    simulate(match, 1 / 60, input({ s1: true }));
    expect(racer.gad.smoke).toBe(GADGET_MAX.smoke - 1);
    expect(match.smokes).toHaveLength(1);
    simulate(match, 1 / 60, emptyInput());
    simulate(match, 1 / 60, input({ s2: true }));
    expect(racer.gad.stone).toBe(GADGET_MAX.stone - 1);
    expect(match.stones.length).toBeGreaterThan(0);
  });

  it("fails the run on the last alarm", () => {
    const layout = flatLayout({ guards: [{ a: 400, b: 600, x: 500, spd: 0, dir: -1 }] });
    const { match, racer } = soloMatch(layout);
    match.cheats.freeze = true;
    racer.x = 450;
    racer.alarms = ALARM_MAX - 1;
    racer.meter = 100;
    simulate(match, 1 / 60, emptyInput());
    expect(racer.elim).toBe(true);
    expect(match.phase).toBe("end");
    expect(match.winner).toBe(-1);
  });

  it("rates a clean fast run above a slow noisy one", () => {
    const { match, racer } = soloMatch(flatLayout());
    match.t = 20;
    racer.kos = 3;
    racer.coins = 6;
    const fast = rating(match, racer);
    match.t = 110;
    racer.alarms = 2;
    const slow = rating(match, racer);
    expect(fast.score).toBeGreaterThan(slow.score);
    expect(fast.rank).toBe("S");
  });
});

describe("stickman-ninja guard archetypes", () => {
  it("assigns deterministic kinds with the baseline first and at most one oni", () => {
    for (const level of [1, 5, 20, 60, 100]) {
      const first = assignGuardKinds(level, 1234, 6);
      const second = assignGuardKinds(level, 1234, 6);
      expect(first).toEqual(second);
      expect(first[0]).toBe("ashigaru");
      expect(first.filter((kind) => kind === "oni").length).toBeLessThanOrEqual(1);
    }
    expect(assignGuardKinds(1, 1, 8).every((kind) => kind === "ashigaru")).toBe(true);
  });

  it("gives each archetype its own sight and tells", () => {
    expect(GUARD_KINDS.samurai.range).toBeLessThan(GUARD_KINDS.ashigaru.range);
    expect(GUARD_KINDS.scout.halfAngle).toBeLessThan(GUARD_KINDS.ashigaru.halfAngle);
    expect(GUARD_KINDS.oni.halfAngle).toBeGreaterThan(GUARD_KINDS.ashigaru.halfAngle);
    expect(GUARD_KINDS.scout.listen).toBeGreaterThan(0);
    expect(GUARD_KINDS.samurai.gain).toBeGreaterThan(GUARD_KINDS.ashigaru.gain);
  });

  it("only lets an alert oni be taken down after it calms down", () => {
    const layout = flatLayout({ guards: [{ a: 500, b: 700, x: 600, spd: 50, dir: 1 }] });
    const { match, racer } = soloMatch(layout);
    const guard = match.guards[0];
    if (!guard) throw new Error("guard must exist");
    guard.kind = "oni";
    guard.state = "patrol";
    guard.alertT = 3;
    racer.x = guard.x - 20;
    racer.inSmoke = false;
    expect(takedownEligible(match, guard, racer)).toBe(false);
    guard.alertT = 0;
    expect(takedownEligible(match, guard, racer)).toBe(true);
    guard.state = "invest";
    expect(takedownEligible(match, guard, racer)).toBe(true);
  });
});

describe("stickman-ninja hiding and pursuit", () => {
  it("generates hide spots inside walkable ground", () => {
    const def = LEGACY_LEVELS[0];
    if (!def) throw new Error("level missing");
    const layout = buildLevel(def.seed, def);
    expect(layout.hide.length).toBeGreaterThan(0);
    for (const spot of layout.hide) {
      expect(spot.x).toBeGreaterThanOrEqual(0);
      expect(spot.x + spot.w).toBeLessThanOrEqual(layout.W);
      expect(layout.grounds.some((g) => spot.x >= g[0] && spot.x + spot.w <= g[1])).toBe(true);
    }
  });

  it("hides a crouched ninja inside a spot", () => {
    const layout = flatLayout({ hide: [{ x: 430, y: GROUND_Y, w: 80, kind: "shadow" }] });
    const { match, racer } = soloMatch(layout);
    racer.x = 460;
    racer.y = GROUND_Y;
    racer.onGround = true;
    simulate(match, 1 / 60, input({ c: true }));
    expect(racer.crouch).toBe(true);
    expect(racer.hidden).toBe(true);
  });

  it("chases a spotted ninja and lands a strike", () => {
    const layout = flatLayout({ guards: [{ a: 400, b: 700, x: 500, spd: 60, dir: 1 }] });
    const { match, racer } = soloMatch(layout);
    const guard = match.guards[0];
    if (!guard) throw new Error("guard must exist");
    racer.x = 560;
    racer.y = GROUND_Y;
    racer.onGround = true;
    guard.dir = 1;
    guard.state = "chase";
    guard.investX = racer.x;
    guard.chaseT = 2.5;
    for (let i = 0; i < 240; i += 1) stepGuard(match, guard, 1 / 60);
    expect(racer.alarms).toBeGreaterThan(0);
  });
});

describe("stickman-ninja combat", () => {
  it("melees a guard and interrupts its strike wind-up", () => {
    const layout = flatLayout({ guards: [{ a: 500, b: 700, x: 600, spd: 0, dir: -1 }] });
    const { match, racer } = soloMatch(layout);
    const guard = match.guards[0];
    if (!guard) throw new Error("guard must exist");
    racer.x = guard.x - 20;
    racer.y = GROUND_Y;
    racer.onGround = true;
    racer.face = 1;
    racer.actCd = 0;
    racer.prevA = false;
    guard.alertT = 3;
    guard.attackT = 0.3;
    simulate(match, 1 / 60, input({ a: true }));
    for (let i = 0; i < 12; i += 1) simulate(match, 1 / 60, emptyInput());
    expect(guard.hp).toBe(GUARD_HP.ashigaru - 1);
    expect(guard.attackT).toBe(0);
    expect(guard.staggerT).toBeGreaterThan(0);
  });

  it("knocks a guard out when its last hit point falls", () => {
    const layout = flatLayout({ guards: [{ a: 500, b: 700, x: 600, spd: 0, dir: -1 }] });
    const { match, racer } = soloMatch(layout);
    const guard = match.guards[0];
    if (!guard) throw new Error("guard must exist");
    racer.x = guard.x - 20;
    racer.y = GROUND_Y;
    racer.onGround = true;
    racer.face = 1;
    guard.hp = 1;
    racer.actCd = 0;
    racer.prevA = false;
    simulate(match, 1 / 60, input({ a: true }));
    for (let i = 0; i < 12; i += 1) simulate(match, 1 / 60, emptyInput());
    expect(guard.state).toBe("ko");
    expect(racer.kos).toBe(1);
  });

  it("lands a sword hit only during the active window, once per swing", () => {
    const layout = flatLayout({ guards: [{ a: 400, b: 700, x: 530, spd: 0, dir: -1 }] });
    const { match, racer } = soloMatch(layout);
    const guard = match.guards[0];
    if (!guard) throw new Error("guard must exist");
    racer.x = 500;
    racer.y = GROUND_Y;
    racer.face = 1;
    racer.prevA = false;
    racer.actCd = 0;
    guard.x = 530;
    guard.y = GROUND_Y;
    guard.dir = -1;
    simulate(match, 1 / 60, input({ a: true }));
    // Wind-up: nothing lands yet.
    expect(guard.hp).toBe(GUARD_HP.ashigaru);
    for (let i = 0; i < 20; i += 1) simulate(match, 1 / 60, emptyInput());
    expect(guard.hp).toBe(GUARD_HP.ashigaru - 1);
  });

  it("never hits a guard behind the ninja", () => {
    const layout = flatLayout({ guards: [{ a: 300, b: 400, x: 470, spd: 0, dir: 1 }] });
    const { match, racer } = soloMatch(layout);
    const guard = match.guards[0];
    if (!guard) throw new Error("guard must exist");
    racer.x = 500;
    racer.y = GROUND_Y;
    racer.face = 1;
    racer.prevA = false;
    guard.x = 470;
    guard.y = GROUND_Y;
    guard.dir = 1;
    simulate(match, 1 / 60, input({ a: true }));
    for (let i = 0; i < 20; i += 1) simulate(match, 1 / 60, emptyInput());
    expect(guard.hp).toBe(GUARD_HP.ashigaru);
  });

  it("blocks the first cut on an alert oni and lets the combo through", () => {
    const layout = flatLayout({ guards: [{ a: 400, b: 700, x: 530, spd: 0, dir: -1 }] });
    const { match, racer } = soloMatch(layout);
    const guard = match.guards[0];
    if (!guard) throw new Error("guard must exist");
    racer.x = 500;
    racer.y = GROUND_Y;
    racer.face = 1;
    guard.x = 530;
    guard.y = GROUND_Y;
    guard.dir = -1;
    guard.kind = "oni";
    guard.hp = 4;
    guard.maxHp = 4;
    guard.alertT = 3;
    racer.atkPhase = "active";
    racer.atkT = 0;
    racer.combo = 0;
    racer.hitIds.clear();
    simulate(match, 1 / 60, emptyInput());
    expect(guard.hp).toBe(4);
    racer.atkPhase = "active";
    racer.atkT = 0;
    racer.combo = 1;
    racer.hitIds.clear();
    simulate(match, 1 / 60, emptyInput());
    expect(guard.hp).toBe(3);
  });

  it("chains the combo swing from recovery", () => {
    const { match, racer } = soloMatch(flatLayout());
    racer.y = GROUND_Y;
    racer.atkPhase = "recover";
    racer.atkT = 0;
    racer.combo = 0;
    racer.prevA = false;
    racer.actCd = 0;
    simulate(match, 1 / 60, input({ a: true }));
    expect(racer.combo).toBe(1);
    expect(racer.atkPhase).toBe("windup");
  });

  it("fires an arrow that drops an unaware guard", () => {
    const layout = flatLayout({ guards: [{ a: 300, b: 400, x: 320, spd: 0, dir: 1 }] });
    const { match, racer } = soloMatch(layout);
    racer.x = 200;
    racer.y = GROUND_Y;
    racer.face = 1;
    racer.gad.arrow = 2;
    racer.prevB = false;
    simulate(match, 1 / 60, input({ b: true }));
    simulate(match, 1 / 60, emptyInput());
    simulate(match, 1 / 60, input({ b: true }));
    expect(racer.gad.arrow).toBe(1);
    const guard = match.guards[0];
    if (!guard) throw new Error("guard must exist");
    for (let i = 0; i < 40 && guard.state !== "ko"; i += 1) simulate(match, 1 / 60, emptyInput());
    expect(guard.state).toBe("ko");
  });

  it("aims the bow first and fires on the second press", () => {
    const { match, racer } = soloMatch(flatLayout());
    racer.x = 200;
    racer.y = GROUND_Y;
    racer.face = 1;
    racer.gad.arrow = 2;
    racer.prevB = false;
    racer.aiming = false;
    simulate(match, 1 / 60, input({ b: true }));
    expect(racer.aiming).toBe(true);
    expect(racer.gad.arrow).toBe(2);
    expect(match.stones).toHaveLength(0);
    simulate(match, 1 / 60, emptyInput());
    simulate(match, 1 / 60, input({ b: true }));
    expect(racer.aiming).toBe(false);
    expect(racer.gad.arrow).toBe(1);
    expect(match.stones.some((stone) => stone.kind === "arrow")).toBe(true);
  });

  it("shoots toward the aim point and turns to face it", () => {
    const { match, racer } = soloMatch(flatLayout());
    racer.x = 200;
    racer.y = GROUND_Y;
    racer.face = 1;
    racer.aiming = true;
    racer.prevB = false;
    racer.gad.arrow = 2;
    simulate(match, 1 / 60, input({ b: true, aimX: 100, aimY: 200 }));
    const arrow = match.stones.find((stone) => stone.kind === "arrow");
    expect(arrow).toBeDefined();
    expect(arrow?.vx ?? 0).toBeLessThan(0);
    expect(arrow?.vy ?? 0).toBeLessThan(0);
    expect(racer.face).toBe(-1);
  });

  it("puts the bow away with the strike button", () => {
    const { match, racer } = soloMatch(flatLayout());
    racer.aiming = true;
    racer.prevA = false;
    racer.actCd = 0;
    racer.y = GROUND_Y;
    simulate(match, 1 / 60, input({ a: true }));
    expect(racer.aiming).toBe(false);
    expect(match.stones).toHaveLength(0);
  });
});

describe("stickman-ninja rooms and ladders", () => {
  it("builds multi-floor rooms joined by ladder shafts", () => {
    let levelsWithRooms = 0;
    for (const def of LEGACY_LEVELS) {
      const layout = buildLevel(def.seed, def);
      if (layout.rooms.length > 0) levelsWithRooms += 1;
      for (const room of layout.rooms) {
        expect(room.x1).toBeGreaterThan(room.x0);
        expect(room.floors[0]).toBe(GROUND_Y);
        for (let f = 1; f < room.floors.length; f += 1) {
          const top = room.floors[f];
          const bottom = room.floors[f - 1];
          expect(top ?? 0).toBeLessThan(bottom ?? 0);
          expect(
            layout.ladders.some((l) => l.top === top && l.bottom === bottom && l.x > room.x0 && l.x < room.x1),
          ).toBe(true);
        }
      }
    }
    expect(levelsWithRooms, `levels with rooms: ${levelsWithRooms}`).toBeGreaterThan(60);
  });

  it("climbs a ladder with up input", () => {
    const layout = flatLayout({
      plats: [[240, GROUND_Y - 128, 180]],
      ladders: [{ x: 300, top: GROUND_Y - 128, bottom: GROUND_Y }],
    });
    const { match, racer } = soloMatch(layout);
    racer.x = 300;
    racer.y = GROUND_Y;
    racer.onGround = true;
    for (let i = 0; i < 120 && racer.y > GROUND_Y - 128; i += 1) simulate(match, 1 / 60, input({ j: true }));
    expect(racer.y).toBeCloseTo(GROUND_Y - 128, 0);
    expect(racer.climbing).toBe(false);
  });

  it("routes the bot up to an upper-floor scroll", () => {
    const layout = flatLayout({
      plats: [[240, GROUND_Y - 128, 220]],
      ladders: [
        { x: 280, top: GROUND_Y - 128, bottom: GROUND_Y },
        { x: 420, top: GROUND_Y - 128, bottom: GROUND_Y },
      ],
      scroll: { x: 380, y: GROUND_Y - 128 },
      gate: { x: 1600 },
    });
    expect(botProbe(layout).won).toBe(true);
  });

  it("raises the scroll into a room on most levels", () => {
    let elevated = 0;
    for (const def of LEGACY_LEVELS) {
      const layout = buildLevel(def.seed, def);
      if (layout.scroll.y < GROUND_Y) elevated += 1;
    }
    expect(elevated, `levels with an upper-floor scroll: ${elevated}`).toBeGreaterThan(50);
  });
});

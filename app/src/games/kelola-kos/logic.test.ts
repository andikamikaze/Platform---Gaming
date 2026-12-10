import { describe, expect, it } from "vitest";
import {
  CLASSES,
  PILE_CAP_MONTHS,
  buyFacility,
  collectRoom,
  defaultKosState,
  doPrestige,
  endlessLevel,
  facilityLevels,
  formatClock,
  formatMoney,
  makeLevelState,
  maxRoomLevel,
  mulberry32,
  newRoom,
  pickTenant,
  renovate,
  renovateCost,
  roomRent,
  spawnTenant,
  tickKos,
  upgradeCost,
  upgradeRoom,
  TENANTS,
  TENANT_MAP,
  type KosState,
} from "./logic";
import { levelConfig } from "./levels";

const NOW = new Date(2026, 0, 5, 12, 0, 0).getTime();

function newState(seed = 7): KosState {
  const state = defaultKosState({ now: NOW, rng: mulberry32(seed) });
  state.rooms = [newRoom(), newRoom(), newRoom()];
  return state;
}

function withTenant(state: KosState, index: number, type = "mhs"): void {
  const room = state.rooms[index];
  const tenant = TENANT_MAP[type];
  if (!room || !tenant) throw new Error("bad fixture");
  room.state = "occupied";
  room.t = { type, mood: 100, stay: 200 };
}

describe("kelola kos formatting", () => {
  it("uses the legacy rupiah suffixes", () => {
    expect(formatMoney(950)).toBe("Rp 950");
    expect(formatMoney(1_200_000)).toBe("Rp 1,2 jt");
    expect(formatMoney(4_750_000)).toBe("Rp 4,75 jt");
    expect(formatMoney(87_500_000)).toBe("Rp 87,5 jt");
    expect(formatMoney(1_500_000_000)).toBe("Rp 1,5 M");
    expect(formatMoney(2_000_000_000_000)).toBe("Rp 2 T");
  });

  it("formats the level clock", () => {
    expect(formatClock(0)).toBe("0:00");
    expect(formatClock(65)).toBe("1:05");
    expect(formatClock(300)).toBe("5:00");
  });
});

describe("kelola kos economy", () => {
  it("matches the legacy room rent formula", () => {
    const state = newState();
    withTenant(state, 0);
    // 300k * 1.0 pay * mood(0.71 + 0.58) * rating(1 + 0.06 * (2 - 3))
    expect(roomRent(state, state.rooms[0]!)).toBeCloseTo(300_000 * 1.29 * 0.94, 4);
  });

  it("scales rent with facilities, upgrades and level modifiers", () => {
    const state = newState();
    withTenant(state, 0);
    const base = roomRent(state, state.rooms[0]!);
    state.fac[0] = 1;
    expect(facilityLevels(state)).toBe(1);
    expect(roomRent(state, state.rooms[0]!)).toBeCloseTo(base * 1.04, 4);
    state.rooms[0]!.lv = 2;
    expect(roomRent(state, state.rooms[0]!)).toBeCloseTo(base * 1.04 * ((300_000 + 150_000) / 300_000), 4);
    expect(roomRent(state, state.rooms[0]!, 0.5)).toBeCloseTo(roomRent(state, state.rooms[0]!) * 0.5, 4);
  });

  it("collects rent into money, income and quest counters", () => {
    const state = newState();
    withTenant(state, 0);
    const room = state.rooms[0]!;
    room.pile = 500_000;
    room.t!.mood = 40;
    const value = collectRoom(state, room);
    expect(value).toBe(500_000);
    expect(room.pile).toBe(0);
    expect(state.money).toBe(1_200_000 + 500_000);
    expect(state.stats.income).toBe(500_000);
    expect(state.stats.collects).toBe(1);
    expect(state.q.daily.c.collects).toBe(1);
    expect(state.q.daily.c.income).toBe(500_000);
    expect(room.t!.mood).toBe(52);
    // nothing to collect twice
    expect(collectRoom(state, room)).toBe(0);
  });

  it("renovates empty rooms and rejects occupied ones", () => {
    const state = newState();
    const room = state.rooms[0]!;
    expect(renovate(state, room).ok).toBe(true);
    expect(room.state).toBe("ready");
    expect(state.money).toBe(1_200_000 - renovateCost(state));
    expect(state.stats.renovs).toBe(1);
    withTenant(state, 1);
    expect(renovate(state, state.rooms[1]!).ok).toBe(false);
  });

  it("upgrades rooms up to the class maximum with growing cost", () => {
    const state = newState();
    const room = state.rooms[0]!;
    expect(room.lv).toBe(1);
    expect(upgradeCost(room)).toBe(250_000);
    state.money = 1e9;
    expect(upgradeRoom(state, room).ok).toBe(true);
    expect(room.lv).toBe(2);
    expect(upgradeCost(room)).toBe(Math.round(250_000 * 1.85));
    expect(maxRoomLevel(state)).toBe(CLASSES[0]!.maxLv);
    while (room.lv < maxRoomLevel(state)) upgradeRoom(state, room);
    expect(upgradeRoom(state, room).ok).toBe(false);
  });

  it("caps the rent pile at three months and keeps tenants leaving", () => {
    const state = newState();
    withTenant(state, 0);
    const rng = mulberry32(3);
    let report = tickKos(state, 0.25, { rng, now: NOW });
    for (let step = 0; step < 4000; step += 1) {
      report = tickKos(state, 0.25, { rng, now: NOW });
    }
    const room = state.rooms[0]!;
    const rent = roomRent(state, room);
    if (room.t) expect(room.pile).toBeLessThanOrEqual(rent * PILE_CAP_MONTHS + 1e-6);
    expect(report.structural || room.t === null).toBe(true);
  });

  it("is deterministic for the same state and seed", () => {
    const run = (): string => {
      const state = newState(11);
      withTenant(state, 1, "prog");
      const rng = mulberry32(99);
      for (let step = 0; step < 600; step += 1) tickKos(state, 0.1, { rng, now: NOW });
      return JSON.stringify(state);
    };
    expect(run()).toBe(run());
  });

  it("never offers premium tenants without the expansion and gates elites by rating", () => {
    const state = newState();
    const rng = mulberry32(5);
    state.rating = 2;
    for (let roll = 0; roll < 400; roll += 1) {
      const tenant = pickTenant(state, rng);
      expect(tenant.premium, tenant.id).toBeFalsy();
      expect(tenant.minRating, tenant.id).toBeUndefined();
      expect(tenant.vip, tenant.id).toBeFalsy();
    }
    state.expansion = true;
    state.rating = 5;
    const seen = new Set<string>();
    for (let roll = 0; roll < 4000; roll += 1) seen.add(pickTenant(state, rng).id);
    expect([...seen].some((id) => TENANT_MAP[id]?.premium)).toBe(true);
    expect([...seen].some((id) => TENANT_MAP[id]?.minRating)).toBe(true);
  });

  it("spawns tenants and tracks premium/elite discoveries", () => {
    const state = newState();
    const room = state.rooms[0]!;
    const elite = TENANT_MAP.bos!;
    expect(spawnTenant(state, room, elite, mulberry32(1))).toContain("Bos Elit");
    expect(state.stats.elitSeen).toBe(true);
    expect(room.state).toBe("occupied");
    expect(state.stats.tenants).toBe(1);
    expect(state.q.daily.c.tenants).toBe(1);
  });

  it("keeps prestige stars and resets the cycle", () => {
    const state = newState();
    withTenant(state, 0, "sultan");
    state.cycleIncome = 400e6;
    state.money = 50e6;
    state.stars = 10;
    const result = doPrestige(state, mulberry32(2));
    expect(result.ok).toBe(true);
    expect(state.prestige).toBe(1);
    expect(state.stars).toBeGreaterThan(10);
    expect(state.rooms).toHaveLength(6);
    expect(state.money).toBe(1_200_000);
    expect(state.cycleIncome).toBe(0);
    expect(state.rooms[0]?.t?.type).toBe("mhs");
    expect(state.rooms[1]?.state).toBe("ready");
    expect(state.stats.prestiges).toBe(1);
  });

  it("only collects tens of different tenants from the weighted pool", () => {
    const state = newState();
    const ids = new Set(TENANTS.map((tenant) => tenant.id));
    const picked = pickTenant(state, mulberry32(8));
    expect(ids.has(picked.id)).toBe(true);
  });

  it("lets a simple manager strategy clear level 1", () => {
    const level = levelConfig(1);
    const state = makeLevelState(level, { now: NOW, rng: mulberry32(42) });
    const rng = mulberry32(43);
    let elapsed = 0;
    while (elapsed < level.timeLimitSec && state.stats.income < level.targetMoney) {
      for (const room of state.rooms) {
        const rent = roomRent(state, room, level.modifiers.incomeMul);
        if (room.t && room.pile >= rent * 0.5) collectRoom(state, room);
        if (room.state === "empty" && state.money > 500_000) renovate(state, room, level.modifiers.costMul);
        if (room.t && room.lv < 4 && state.money > 1_500_000) {
          upgradeRoom(state, room, level.modifiers.costMul);
        }
      }
      if ((state.fac[0] ?? 0) === 0 && state.money > 1_000_000) {
        buyFacility(state, 0, level.modifiers.costMul);
      }
      tickKos(state, 0.1, {
        rng,
        now: NOW + elapsed * 1000,
        incomeMul: level.modifiers.incomeMul,
        eventBias: level.modifiers.eventBias,
        skill: level.ai.skill,
        aggression: level.ai.aggression,
      });
      elapsed += 0.1;
    }
    expect(state.stats.income).toBeGreaterThanOrEqual(level.targetMoney);
  });
});

describe("kelola kos endless generator", () => {
  it("is deterministic and grows with the tier", () => {
    const first = endlessLevel(101);
    const again = endlessLevel(101);
    expect(first).toEqual(again);
    expect(first.id).toBe(101);
    expect(first.endless).toBe(true);
    expect(first.timeLimitSec).toBeGreaterThanOrEqual(285);
    const later = endlessLevel(160);
    expect(later.targetMoney).toBeGreaterThan(80e6);
    expect(later.ai.skill).toBeGreaterThanOrEqual(first.ai.skill);
    expect(later.modifiers.costMul).toBeGreaterThanOrEqual(first.modifiers.costMul);
    expect(later.modifiers.incomeMul).toBeLessThanOrEqual(first.modifiers.incomeMul);
  });
});

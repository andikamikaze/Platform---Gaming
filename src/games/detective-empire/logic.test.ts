import { describe, expect, it } from "vitest";
import {
  BASE_HIRE_COST,
  CASE_TTL_DAYS,
  MAX_DETECTIVES,
  advanceDay,
  assignSelected,
  campaignCase,
  campaignCaseCount,
  campaignDetective,
  caseMet,
  createAgencyState,
  fmtMoney,
  hashSeed,
  hireCost,
  hireDetective,
  mulberry32,
  referenceAgencyResult,
  selectCase,
  selectDetective,
  upkeepCost,
  visibleCases,
  visibleDetectives,
  type AgencyState,
  type CaseFile,
  type Detective,
  type DetectiveLevelData,
  type LevelModifiers,
} from "./logic";
import { levelConfig } from "./levels";

const MODS: LevelModifiers = { incomeMul: 1, costMul: 1, difficultyBias: 0, caseFlow: 2 };

function testLevel(overrides: Partial<DetectiveLevelData> = {}): DetectiveLevelData {
  return {
    id: 1,
    name: "Test Agency",
    startMoney: 2000,
    targetMoney: 100000,
    dayLimit: 20,
    modifiers: MODS,
    note: "test",
    ...overrides,
  };
}

function agency(overrides: Partial<DetectiveLevelData> = {}): AgencyState {
  return createAgencyState(testLevel(overrides));
}

function detective(overrides: Partial<Detective> = {}): Detective {
  return { id: "d-test", name: "Tester", logic: 5, stealth: 5, charisma: 5, status: "idle", ...overrides };
}

function caseFile(overrides: Partial<CaseFile> = {}): CaseFile {
  return {
    id: "c-test",
    title: "Test Case",
    difficulty: 1,
    reward: 1000,
    reqLogic: 1,
    reqStealth: 1,
    reqCharisma: 1,
    status: "available",
    assignedDetectiveId: null,
    createdDay: 1,
    ...overrides,
  };
}

describe("detective-empire seeds", () => {
  it("keeps the legacy seeded RNG and hash deterministic", () => {
    const first = mulberry32(123);
    const second = mulberry32(123);
    expect([first(), first(), first()]).toEqual([second(), second(), second()]);
    expect(hashSeed(1, 2, 3)).toBe(hashSeed(1, 2, 3));
    expect(hashSeed(1, 2, 3)).not.toBe(hashSeed(3, 2, 1));
  });

  it("generates the same cases, detectives and case flow for the same seed", () => {
    expect(campaignCase(7, 3, 1, MODS)).toEqual(campaignCase(7, 3, 1, MODS));
    expect(campaignCase(7, 3, 1, MODS)).not.toEqual(campaignCase(7, 4, 1, MODS));
    expect(campaignDetective(7, 0)).toEqual(campaignDetective(7, 0));
    expect(campaignDetective(7, 0)).not.toEqual(campaignDetective(7, 1));
    expect(campaignCaseCount(7, 3, MODS)).toBe(campaignCaseCount(7, 3, MODS));
  });

  it("formats money like the legacy HUD", () => {
    expect(fmtMoney(1000)).toBe("$1,000");
    expect(fmtMoney(1234567)).toBe("$1,234,567");
    expect(fmtMoney(12.6)).toBe("$13");
  });
});

describe("detective-empire agency", () => {
  it("creates the legacy campaign state", () => {
    const state = agency();
    expect(state.money).toBe(2000);
    expect(state.day).toBe(1);
    expect(state.dayLimit).toBe(20);
    expect(state.targetMoney).toBe(100000);
    expect(state.reputation).toBe(10);
    expect(state.detectives).toEqual([]);
    expect(state.cases.length).toBeGreaterThanOrEqual(2);
    expect(state.cases.every((entry) => entry.status === "available")).toBe(true);
    expect(state.gameOver).toBe(false);
  });

  it("hires detectives and charges the level hire cost", () => {
    const state = agency();
    const cost = hireCost(state);
    expect(cost).toBe(Math.round(BASE_HIRE_COST * MODS.costMul));
    const before = state.money;
    expect(hireDetective(state)).toBe(true);
    expect(state.money).toBe(before - cost);
    expect(state.detectives).toHaveLength(1);
    expect(state.detectives[0]?.name).toBeTruthy();

    state.money = cost - 1;
    expect(hireDetective(state)).toBe(false);
    expect(state.detectives).toHaveLength(1);
    expect(state.messages[state.messages.length - 1]).toContain("tidak cukup");
  });

  it("assigns a selected idle detective to a selected case", () => {
    const state = agency();
    hireDetective(state);
    const det = state.detectives[0];
    const target = state.cases[0];
    if (!det || !target) throw new Error("setup failed");

    selectDetective(state, det.id);
    selectCase(state, target.id);
    expect(state.selectedDetectiveId).toBe(det.id);
    expect(assignSelected(state)).toBe(true);
    expect(det.status).toBe("working");
    expect(target.status).toBe("assigned");
    expect(target.assignedDetectiveId).toBe(det.id);
    expect(state.selectedDetectiveId).toBeNull();
    expect(state.selectedCaseId).toBeNull();
  });

  it("toggles selection and refuses assignment without it", () => {
    const state = agency();
    expect(assignSelected(state)).toBe(false);
    const id = state.cases[0]?.id;
    if (!id) throw new Error("setup failed");
    selectCase(state, id);
    expect(state.selectedCaseId).toBe(id);
    selectCase(state, id);
    expect(state.selectedCaseId).toBeNull();
  });

  it("resolves a successful case, pays the reward and raises reputation", () => {
    const state = agency({ startMoney: 5000 });
    const det = detective();
    const target = caseFile({
      id: "c-ok",
      reward: 1200,
      reqLogic: 1,
      reqStealth: 1,
      reqCharisma: 1,
      status: "assigned",
      assignedDetectiveId: det.id,
    });
    state.detectives = [det];
    state.cases = [target];
    const before = state.money;
    const upkeep = upkeepCost(state);

    expect(advanceDay(state)).toBe("playing");
    expect(state.money).toBe(before + 1200 - upkeep);
    expect(state.reputation).toBe(11);
    expect(det.status).toBe("idle");
    expect(state.cases.some((entry) => entry.id === "c-ok")).toBe(false);
  });

  it("marks a failed case and lowers reputation", () => {
    const state = agency({ startMoney: 5000 });
    const det = detective({ logic: 1, stealth: 1, charisma: 1 });
    const target = caseFile({
      id: "c-bad",
      reward: 900,
      reqLogic: 5,
      reqStealth: 5,
      reqCharisma: 5,
      status: "assigned",
      assignedDetectiveId: det.id,
    });
    state.detectives = [det];
    state.cases = [target];
    const before = state.money;
    const upkeep = upkeepCost(state);

    advanceDay(state);
    expect(state.money).toBe(before - upkeep);
    expect(state.reputation).toBe(9);
    expect(det.status).toBe("idle");
    expect(state.cases.some((entry) => entry.id === "c-bad")).toBe(false);
  });

  it("counts met requirements", () => {
    const det = detective({ logic: 3, stealth: 5, charisma: 2 });
    const target = caseFile({ reqLogic: 3, reqStealth: 4, reqCharisma: 5 });
    expect(caseMet(det, target)).toBe(2);
  });

  it("scales upkeep with detectives and the cost modifier", () => {
    const state = agency();
    expect(upkeepCost(state)).toBe(100);
    state.detectives = [detective({ id: "a" }), detective({ id: "b" })];
    expect(upkeepCost(state)).toBe(200);
    state.modifiers = { ...state.modifiers, costMul: 1.5 };
    expect(upkeepCost(state)).toBe(300);
  });

  it("ends the level on bankruptcy", () => {
    const state = agency({ startMoney: 10 });
    const outcome = advanceDay(state);
    expect(outcome).toBe("lose");
    expect(state.gameOver).toBe(true);
    expect(state.result).toBe("lose");
    expect(state.messages[0]).toContain("bangkrut");
  });

  it("wins as soon as the target is reached on a day", () => {
    const state = agency({ startMoney: 5000, targetMoney: 4000 });
    const outcome = advanceDay(state);
    expect(outcome).toBe("win");
    expect(state.result).toBe("win");
    expect(state.messages[0]).toContain("selesai");
  });

  it("loses when the day limit is exceeded", () => {
    const state = agency({ startMoney: 5000, dayLimit: 1 });
    const outcome = advanceDay(state);
    expect(outcome).toBe("lose");
    expect(state.result).toBe("lose");
    expect(state.messages[0]).toContain("Batas hari");
  });

  it("expires available cases after the TTL", () => {
    const state = agency();
    state.cases = [caseFile({ id: "c-stale", createdDay: 1 })];
    state.day = 1 + CASE_TTL_DAYS;
    advanceDay(state);
    expect(state.cases.some((entry) => entry.id === "c-stale")).toBe(false);
  });

  it("caps and sorts the visible case list by reward", () => {
    const state = agency();
    state.cases = Array.from({ length: 8 }, (_, index) =>
      caseFile({ id: `c-${index}`, reward: index * 100 }),
    );
    const visible = visibleCases(state);
    expect(visible).toHaveLength(MAX_DETECTIVES);
    expect(visible.map((entry) => entry.reward)).toEqual([700, 600, 500, 400, 300]);

    state.detectives = Array.from({ length: 7 }, (_, index) => detective({ id: `d-${index}` }));
    expect(visibleDetectives(state)).toHaveLength(MAX_DETECTIVES);
  });

  it("ignores days after the level ended", () => {
    const state = agency({ startMoney: 10 });
    advanceDay(state);
    const day = state.day;
    expect(advanceDay(state)).toBe("lose");
    expect(state.day).toBe(day);
  });
});

describe("detective-empire reference bot", () => {
  it("runs deterministically and reaches the first level target", () => {
    const level = levelConfig(1);
    const first = referenceAgencyResult(level);
    expect(first).toEqual(referenceAgencyResult(level));
    expect(first.won).toBe(true);
    expect(first.peak).toBeGreaterThanOrEqual(level.targetMoney);
  });
});

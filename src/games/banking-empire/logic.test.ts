import { describe, expect, it } from "vitest";
import {
  BRANCH_COST,
  MARKETING_COST,
  advanceDay,
  changeInterest,
  checkOutcome,
  createBankState,
  dayRoll,
  formatMoney,
  generateEndlessLevel,
  levelParams,
  marginPerCustomer,
  openBranch,
  referenceBotResult,
  runMarketing,
  simulateDay,
  validateBankingLevel,
  type BankState,
  type BankingLevel,
  type LevelParams,
} from "./logic";
import { levelConfig } from "./levels";
import { BankingEmpireSession, type BankingResult } from "./session";

function testLevel(overrides: Partial<BankingLevel> = {}): BankingLevel {
  return {
    id: 501,
    name: "Test Bank",
    startCapital: 1_000_000,
    targetMoney: 2_000_000,
    dayLimit: 30,
    ai: { skill: 1, aggression: 1 },
    objective: "Reach the target.",
    modifiers: {},
    seed: 123_456_789,
    ...overrides,
  };
}

const NEUTRAL: LevelParams = {
  revenueMul: 1,
  costMul: 1,
  growthMul: 1,
  eventChance: 0,
  eventSeverity: 1,
};

function testState(overrides: Partial<BankState> = {}): BankState {
  return {
    money: 1_000_000,
    branches: 2,
    interestRate: 5,
    reputation: 50,
    customers: 100,
    day: 1,
    lastEvent: "normal",
    message: "",
    ...overrides,
  };
}

describe("banking-empire helpers", () => {
  it("formats rupiah with Indonesian dot grouping", () => {
    expect(formatMoney(0)).toBe("Rp 0");
    expect(formatMoney(1_234_567)).toBe("Rp 1.234.567");
    expect(formatMoney(999)).toBe("Rp 999");
    expect(formatMoney(-500)).toBe("Rp -500");
    expect(formatMoney(12_345.6)).toBe("Rp 12.346");
  });

  it("rolls daily events deterministically from the seed", () => {
    expect(dayRoll(1234, 7)).toBe(dayRoll(1234, 7));
    expect(dayRoll(1234, 7)).not.toBe(dayRoll(1234, 8));
    expect(dayRoll(1234, 7)).not.toBe(dayRoll(1235, 7));
    expect(dayRoll(1234, 7)).toBeGreaterThanOrEqual(0);
    expect(dayRoll(1234, 7)).toBeLessThan(1);
  });

  it("folds rival skill and aggression into the level modifiers", () => {
    const params = levelParams(
      testLevel({
        ai: { skill: 3, aggression: 3 },
        modifiers: { revenueMul: 0.9, costMul: 1.1, growthMul: 0.95 },
      }),
    );
    expect(params.revenueMul).toBeCloseTo(0.9 * (1 - 0.02));
    expect(params.costMul).toBe(1.1);
    expect(params.growthMul).toBeCloseTo(0.95 * (1 - 0.03));
    expect(params.eventChance).toBeCloseTo(0.15 + 0.02);
    expect(params.eventSeverity).toBeCloseTo(1 + 0.1);
  });

  it("trades margin for a higher deposit rate", () => {
    expect(marginPerCustomer(5, NEUTRAL)).toBe(4_000);
    expect(marginPerCustomer(10, NEUTRAL)).toBe(3_000);
    expect(marginPerCustomer(25, NEUTRAL)).toBe(0);
    expect(marginPerCustomer(5, { ...NEUTRAL, revenueMul: 0.5 })).toBe(2_000);
  });
});

describe("banking-empire day engine", () => {
  it("pays revenue, charges operating cost and grows customers", () => {
    const next = simulateDay(testState(), 42, NEUTRAL);
    expect(next.day).toBe(2);
    // 100 customers * (5000 - 5*200) margin = 400.000 revenue; 2 branches * 50.000 cost.
    expect(next.money).toBe(1_300_000);
    // 5% organic growth + 10 customers per branch.
    expect(next.customers).toBe(125);
    expect(next.lastEvent).toBe("normal");
  });

  it("caps customers at branch capacity and skips the event roll when full", () => {
    const next = simulateDay(testState({ customers: 999 }), 42, NEUTRAL);
    expect(next.customers).toBe(2 * 500);
    expect(next.lastEvent).toBe("full");
  });

  it("applies a seeded scandal or bonus event", () => {
    const params: LevelParams = { ...NEUTRAL, eventChance: 0.3 };
    const next = simulateDay(testState({ branches: 20 }), 7, params);
    const roll = dayRoll(7, 2);
    if (roll < 0.15) {
      expect(next.lastEvent).toBe("scandal");
      expect(next.reputation).toBeLessThan(50);
    } else if (roll < 0.3) {
      expect(next.lastEvent).toBe("bonus");
      // 400.000 revenue - 1.000.000 cost + 200.000 bonus.
      expect(next.money).toBe(600_000);
    } else {
      expect(next.lastEvent).toBe("normal");
      expect(next.money).toBe(400_000);
    }
  });

  it("opens branches, changes rates and markets only when allowed", () => {
    const rich = openBranch(testState());
    expect(rich.ok).toBe(true);
    expect(rich.state.branches).toBe(3);
    expect(rich.state.money).toBe(500_000);

    const broke = openBranch(testState({ money: BRANCH_COST - 1 }));
    expect(broke.ok).toBe(false);
    expect(broke.state.branches).toBe(2);
    expect(broke.message).toContain("Not enough");

    expect(changeInterest(testState({ interestRate: 5 }), 1).state.interestRate).toBe(6);
    expect(changeInterest(testState({ interestRate: 5 }), -1).state.interestRate).toBe(4);
    expect(changeInterest(testState({ interestRate: 15 }), 1).ok).toBe(false);
    expect(changeInterest(testState({ interestRate: 1 }), -1).ok).toBe(false);

    const marketed = runMarketing(testState({ reputation: 50 }));
    expect(marketed.ok).toBe(true);
    expect(marketed.state.reputation).toBe(60);
    expect(marketed.state.money).toBe(900_000);
    expect(runMarketing(testState({ money: MARKETING_COST - 1 })).ok).toBe(false);
  });

  it("checks outcomes in the legacy order: target, bankruptcy, deadline", () => {
    const def = testLevel({ targetMoney: 500_000, dayLimit: 5 });
    expect(checkOutcome(testState({ money: 600_000, day: 99 }), def)).toBe("won");
    expect(checkOutcome(testState({ money: 0, day: 2 }), def)).toBe("lost");
    expect(checkOutcome(testState({ money: 100, day: 6 }), def)).toBe("lost");
    expect(checkOutcome(testState({ money: 100, day: 5 }), def)).toBe("playing");
  });

  it("advances days until the deadline is exceeded", () => {
    const def = testLevel({ dayLimit: 3, targetMoney: 1e12 });
    let state = createBankState(def);
    expect(state.day).toBe(1);
    for (let day = 0; day < 3; day += 1) state = advanceDay(state, def).state;
    expect(state.day).toBe(4);
    expect(checkOutcome(state, def)).toBe("lost");
  });
});

describe("banking-empire reference bot", () => {
  it("proves the first level is winnable and deterministic", () => {
    const def = levelConfig(1);
    const first = referenceBotResult(def);
    expect(first).toBe(referenceBotResult(def));
    expect(first).toBeGreaterThanOrEqual(def.targetMoney);
    expect(first).toBeGreaterThan(def.startCapital);
  });

  it("generates deterministic endless levels", () => {
    const first = generateEndlessLevel(101);
    const second = generateEndlessLevel(101);
    expect(first).toEqual(second);
    expect(first.endless).toBe(true);
    expect(first.targetMoney).toBeLessThanOrEqual(referenceBotResult(first));
    expect(generateEndlessLevel(150).targetMoney).toBeGreaterThan(first.targetMoney);
  });

  it("validates level payloads", () => {
    expect(validateBankingLevel(testLevel())).toEqual([]);
    expect(validateBankingLevel(levelConfig(1))).toEqual([]);
    expect(validateBankingLevel(levelConfig(100))).toEqual([]);
  });
});

describe("banking-empire session", () => {
  it("starts at the unlocked level without emitting HUD from the constructor", () => {
    let hudCalls = 0;
    const session = new BankingEmpireSession({
      onHud: () => {
        hudCalls += 1;
      },
    });
    expect(hudCalls).toBe(0);
    expect(session.levelIndex).toBe(1);
    expect(session.state.money).toBe(session.level.startCapital);
    expect(session.state.branches).toBe(1);
    expect(session.over).toBe(false);
  });

  it("applies day actions and reports a cheat win once", () => {
    const results: BankingResult[] = [];
    const session = new BankingEmpireSession({ onResult: (result) => results.push(result) });
    expect(session.openBranch()).toBe(true);
    expect(session.state.branches).toBe(2);
    expect(session.adjustInterest(1)).toBe(true);
    expect(session.state.interestRate).toBe(6);
    expect(session.marketing()).toBe(true);
    expect(session.state.reputation).toBe(60);

    session.cheat("win");
    session.cheat("win");
    expect(session.over).toBe(true);
    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({ won: true, cheated: true, level: 1 });
  });

  it("restarts the same level and advances to the next", () => {
    const session = new BankingEmpireSession();
    session.openBranch();
    session.restart();
    expect(session.state.branches).toBe(1);
    expect(session.state.money).toBe(session.level.startCapital);
    session.next();
    expect(session.levelIndex).toBe(2);
    expect(session.level.id).toBe(2);
  });

  it("ends the run when the day limit is exceeded", () => {
    const results: BankingResult[] = [];
    const session = new BankingEmpireSession({ onResult: (result) => results.push(result) });
    for (let day = 0; day < session.level.dayLimit; day += 1) session.nextDay();
    expect(session.over).toBe(true);
    expect(results).toHaveLength(1);
    if (!results[0]?.won) {
      expect(results[0]?.reason === "deadline" || results[0]?.reason === "bankrupt").toBe(true);
    }
  });
});

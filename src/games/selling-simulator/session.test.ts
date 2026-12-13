// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { dailyServeTarget, dailyTarget, endDay } from "./logic";
import { SellingSession } from "./session";

describe("selling-simulator session", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("carries money, upgrades and stats into the next day", () => {
    const session = new SellingSession();
    session.state.money = 1234567;
    session.state.upgrades.kipas = 1;
    endDay(session.state, true);
    session.next();
    expect(session.state.day).toBe(2);
    expect(session.state.money).toBeGreaterThanOrEqual(1234567);
    expect(session.state.upgrades.kipas).toBe(1);
    expect(session.state.over).toBe(false);
  });

  it("replays the day from its start snapshot", () => {
    const session = new SellingSession();
    const startMoney = session.state.money;
    session.state.money -= 5000;
    session.restart();
    expect(session.state.money).toBe(startMoney);
    expect(session.state.day).toBe(1);
  });

  it("saves unlocked progress after a target day", () => {
    const session = new SellingSession();
    session.state.dayEarned = dailyTarget(session.state);
    session.state.dayServed = dailyServeTarget(session.state);
    session.apply({ type: "closeDay" });
    const next = new SellingSession();
    expect(next.levelIndex).toBe(2);
    expect(next.bestProfit).toBe(dailyTarget(session.state));
  });

  it("ignores legacy sellingSim storage keys", () => {
    localStorage.setItem("sellingSimSave_v2", JSON.stringify({ day: 42 }));
    localStorage.setItem("sellingSimBestProfit_v2", "999999");
    const session = new SellingSession();
    expect(session.levelIndex).toBe(1);
    expect(session.bestProfit).toBe(0);
  });
});

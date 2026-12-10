// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { KelolaKosSession, STORAGE_KEY } from "./session";

describe("kelola-kos session", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("starts at level 1 and persists under the v2 namespace", () => {
    const session = new KelolaKosSession();
    expect(session.levelIndex).toBe(1);
    expect(session.state.rooms).toHaveLength(6);
    expect(session.state.rooms[0]?.t?.type).toBe("mhs");
    session.save();
    expect(localStorage.getItem(STORAGE_KEY)).toBeTruthy();
  });

  it("ignores legacy kelolaKos storage keys", () => {
    localStorage.setItem("kelolaKosCampaignV1", JSON.stringify({ v: 1, unlocked: 42, current: 42 }));
    localStorage.setItem("kelolaKosSave", JSON.stringify({ v: 1, money: 9e9 }));
    const session = new KelolaKosSession();
    expect(session.levelIndex).toBe(1);
    expect(session.state.money).toBe(1_200_000);
    expect(localStorage.getItem("kelolaKosCampaignV1")).not.toBeNull();
  });

  it("unlocks the next level once the target is reached", () => {
    const session = new KelolaKosSession();
    session.state.stats.income = session.level.targetMoney;
    session.tick(0.1);
    expect(session.run.done).toBe(true);
    expect(session.run.won).toBe(true);
    expect(session.unlocked).toBe(2);
    // The finished run stays on screen until the player presses "Lanjut".
    session.next();
    expect(session.levelIndex).toBe(2);
    const reloaded = new KelolaKosSession();
    expect(reloaded.levelIndex).toBe(2);
  });

  it("resumes the saved run of the current level", () => {
    const session = new KelolaKosSession();
    session.state.money = 5_555_555;
    session.save();
    const resumed = new KelolaKosSession();
    expect(resumed.state.money).toBe(5_555_555);
    expect(resumed.levelIndex).toBe(1);
  });

  it("does not unlock progress for cheated runs", () => {
    const session = new KelolaKosSession();
    session.cheat("win");
    expect(session.run.done).toBe(true);
    expect(session.run.cheated).toBe(true);
    const next = new KelolaKosSession();
    expect(next.levelIndex).toBe(1);
  });
});

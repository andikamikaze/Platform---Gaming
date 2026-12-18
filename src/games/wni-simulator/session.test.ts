import { describe, expect, it } from "vitest";
import { WniSession, type StorageLike } from "./session";

class MemoryStorage implements StorageLike {
  readonly map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}

function unlockTo(session: WniSession, target: number): void {
  let guard = 0;
  while (session.life.babUnlocked < target && guard < 300) {
    guard += 1;
    const life = session.life;
    if (life.phase !== "adult") return;
    switch (life.babUnlocked) {
      case 1:
        if (life.housingTier < 1 && life.money >= 150000) session.upgradeHousing();
        else if (life.stats.energy < 20) session.restDay();
        else session.performJob("serabutan");
        break;
      case 2:
        if (life.vehicleCondition < 50 && life.money >= 120000) session.serviceVehicle();
        else if (life.stats.energy < 18) session.restDay();
        else session.performJob("ojol");
        break;
      case 3:
        if (life.servedToday) session.restDay();
        else if (life.supplies < 2) session.buySupplies("culinary");
        else session.cookServe();
        break;
      case 4:
        if (life.servedToday) session.restDay();
        else if (life.stock < 2) session.buySupplies("business");
        else session.serveCustomers();
        break;
      case 5:
        session.farmCycle();
        break;
      default:
        return;
    }
  }
}

function completeBab0(session: WniSession): void {
  let guard = 0;
  while (session.phase === "bab0" && guard < 60) {
    guard += 1;
    const sub = session.subphase;
    for (const action of sub.actions) {
      if (session.phase !== "bab0" || session.subphase.id !== sub.id) break;
      if (action.required) session.performBab0Action(action.id);
    }
    let extra = 0;
    while (session.phase === "bab0" && session.subphase.id === sub.id && extra < 10) {
      extra += 1;
      session.performBab0Action(sub.actions[0]!.id);
    }
  }
}

describe("wni-simulator session", () => {
  it("starts at birth and completes Bab 0 into adulthood at 26", () => {
    const session = new WniSession({}, new MemoryStorage());
    expect(session.phase).toBe("create");
    session.startLife("P");
    expect(session.phase).toBe("bab0");
    expect(session.life.ageYears).toBe(0);
    completeBab0(session);
    expect(session.phase).toBe("adult");
    expect(session.life.ageYears).toBe(26);
    expect(session.life.achievements).toBeGreaterThanOrEqual(6);
    expect(session.life.stats.education).toBeGreaterThan(20);
  });

  it("autosaves milestones and resumes in a new session", () => {
    const storage = new MemoryStorage();
    const first = new WniSession({}, storage);
    first.startLife("L");
    first.performBab0Action("feeding");
    const resumed = new WniSession({}, storage);
    expect(resumed.phase).toBe("bab0");
    expect(resumed.life.gender).toBe("L");
    expect(resumed.life.selectedDays).toBeGreaterThanOrEqual(1);
  });

  it("adult jobs pay, tire, and rest restores energy (Bab 1 gate first)", () => {
    const session = new WniSession({}, new MemoryStorage());
    session.startLife("L");
    completeBab0(session);
    // Bab 2 is locked until the Bab 1 survival gate is met.
    expect(session.performJob("ojol")).toBe(false);
    unlockTo(session, 2);
    expect(session.life.babUnlocked).toBe(2);
    expect(session.life.housingTier).toBeGreaterThanOrEqual(1);
    session.restDay(); // restore energy after the Bab 1 grind
    session.life.stats.energy = 100;
    const energyBefore = session.life.stats.energy;
    const conditionBefore = session.life.vehicleCondition;
    // Multi-step shift: keep clicking the same job until it completes.
    let guard = 0;
    while (!session.life.jobsDone["ojol"] && guard < 10) {
      guard += 1;
      expect(session.performJob("ojol")).toBe(true);
    }
    expect(session.life.jobsDone["ojol"]).toBe(1);
    expect(session.life.jobRun).toBeNull();
    expect(session.life.stats.energy).toBeLessThan(energyBefore + 28); // net of the shift cost
    expect(session.life.vehicleCondition).toBeLessThan(conditionBefore);
    const tiredEnergy = session.life.stats.energy;
    session.restDay();
    expect(session.life.stats.energy).toBeGreaterThan(tiredEnergy);
  });

  it("Bab 3 culinary chain: buy supplies, then serve once per day", () => {
    const session = new WniSession({}, new MemoryStorage());
    session.startLife("P");
    completeBab0(session);
    session.life.babUnlocked = 3;
    session.life.money = 1000000;
    expect(session.cookServe()).toBe(false); // no supplies yet
    expect(session.buySupplies("culinary")).toBe(true);
    expect(session.life.supplies).toBe(5);
    expect(session.cookServe()).toBe(true);
    expect(session.life.salesCount).toBe(2);
    expect(session.cookServe()).toBe(false); // already served today
  });

  it("Bab 4 business chain: restock, then serve customers", () => {
    const session = new WniSession({}, new MemoryStorage());
    session.startLife("P");
    completeBab0(session);
    session.life.babUnlocked = 4;
    session.life.money = 1000000;
    expect(session.serveCustomers()).toBe(false);
    expect(session.buySupplies("business")).toBe(true);
    expect(session.life.stock).toBe(5);
    expect(session.serveCustomers()).toBe(true);
    expect(session.life.stock).toBe(3);
  });

  it("Bab 5 farm cycle goes plant -> tend -> ready -> harvest", () => {
    const session = new WniSession({}, new MemoryStorage());
    session.startLife("L");
    completeBab0(session);
    session.life.babUnlocked = 5;
    session.life.money = 500000;
    expect(session.farmCycle()).toBe(true);
    expect(session.life.farmStage).toBe(1);
    expect(session.farmCycle()).toBe(true);
    expect(session.farmCycle()).toBe(true);
    expect(session.life.farmStage).toBe(3);
    expect(session.farmCycle()).toBe(true);
    expect(session.life.harvests).toBe(1);
    expect(session.life.supplies).toBeGreaterThanOrEqual(6);
  });

  it("Bab 6 licensed jobs need civic documents first", () => {
    const session = new WniSession({}, new MemoryStorage());
    session.startLife("L");
    completeBab0(session);
    session.life.babUnlocked = 6;
    session.life.money = 2000000;
    session.life.stats.energy = 100;
    // SIM + KTP from Bab 0 = 2 documents; need >= 3 for licensed careers.
    expect(session.performJob("dokter")).toBe(false);
    expect(session.adminAction("kk")).toBe(true);
    expect(session.performJob("dokter")).toBe(true);
  });

  it("multi-step shifts: Maling raises wanted per step and Angkot finishes its trayek steps", () => {
    const session = new WniSession({}, new MemoryStorage());
    session.startLife("L");
    completeBab0(session);
    session.life.babUnlocked = 2;
    session.life.money = 1000000;
    session.life.stats.energy = 100;
    const wantedBefore = session.life.wanted;
    expect(session.performJob("maling")).toBe(true);
    expect(session.life.jobRun?.jobId).toBe("maling");
    expect(session.life.wanted).toBeGreaterThan(wantedBefore);
    expect(session.life.jobsDone["maling"]).toBeUndefined();
    let guard = 0;
    while (!session.life.jobsDone["maling"] && guard < 6) {
      guard += 1;
      session.performJob("maling");
    }
    expect(session.life.jobsDone["maling"]).toBe(1);
    expect(session.life.lawRecord).toBeGreaterThan(0);

    const angkot = session.jobById("angkot")!;
    expect(angkot.steps.join(" ")).toContain("Ngetem");
    expect(angkot.steps.join(" ")).toContain("Setor");
    session.life.stats.energy = 100;
    guard = 0;
    while (!session.life.jobsDone["angkot"] && guard < 8) {
      guard += 1;
      expect(session.performJob("angkot")).toBe(true);
    }
    expect(session.life.jobsDone["angkot"]).toBe(1);
  });

  it("a full life ends with a graded Life Report", () => {
    const session = new WniSession({}, new MemoryStorage());
    session.startLife("P");
    completeBab0(session);
    session.performJob("warga-admin");
    let guard = 0;
    while (session.phase === "adult" && guard < 80) {
      guard += 1;
      session.life.stats.health = 100;
      session.life.stats.stress = 0;
      session.advanceYear();
    }
    expect(session.phase).toBe("dead");
    expect(session.life.ageYears).toBeGreaterThanOrEqual(70);
    expect(session.report).not.toBeNull();
    expect(session.report!.score).toBeGreaterThan(0);
    expect(session.bestScore).toBe(session.report!.score);
  });

  it("wipes the saved life and returns to the create screen on new game", () => {
    const storage = new MemoryStorage();
    const session = new WniSession({}, storage);
    session.startLife("L");
    expect(session.phase).toBe("bab0");
    session.performBab0Action("feeding");
    session.life.bestScore = 900;
    session.life.bestGrade = "S";

    session.newGame();
    expect(session.phase).toBe("create");
    expect(session.bestScore).toBe(0);
    expect(session.life.money).toBe(0);
    expect(session.life.journal).toEqual([]);

    const resumed = new WniSession({}, storage);
    expect(resumed.phase).toBe("create");
    expect(resumed.bestScore).toBe(0);
  });
});

import { describe, expect, it } from "vitest";
import { ADULT_JOBS, jobsByBab } from "./adult";
import { BAB0_SUBPHASES } from "./bab0";
import { buildLifeReport, freshStats, gradeForScore, lifespanFor } from "./logic";

describe("wni-simulator logic/content", () => {
  it("has six Bab 0 subphases covering 0 to 25", () => {
    expect(BAB0_SUBPHASES.map((s) => s.id)).toEqual(["bayi", "balita", "anak", "remaja-awal", "remaja-akhir", "dewasa-muda"]);
    for (const sub of BAB0_SUBPHASES) {
      expect(sub.actions.length).toBeGreaterThanOrEqual(6);
      expect(sub.actions.some((a) => a.required)).toBe(true);
    }
  });

  it("registers 46 adult jobs across six chapters (Angkot is a template variant)", () => {
    expect(ADULT_JOBS).toHaveLength(46);
    expect(new Set(ADULT_JOBS.map((j) => j.id)).size).toBe(46);
    expect(jobsByBab(1).length).toBe(6);
    expect(jobsByBab(2).length).toBe(9);
    expect(jobsByBab(3).length).toBe(7);
    expect(jobsByBab(4).length).toBe(11);
    expect(jobsByBab(5).length).toBe(5);
    expect(jobsByBab(6).length).toBe(8);
    expect(ADULT_JOBS.find((j) => j.id === "angkot")?.template).toBe(true);
    for (const job of ADULT_JOBS) expect(job.steps.length).toBeGreaterThanOrEqual(3);
    expect(ADULT_JOBS.find((j) => j.id === "petani")).toBeDefined();
  });

  it("grades map onto the S-E bands", () => {
    expect(gradeForScore(1000)).toBe("S");
    expect(gradeForScore(950)).toBe("S");
    expect(gradeForScore(849)).toBe("B");
    expect(gradeForScore(699)).toBe("C");
    expect(gradeForScore(349)).toBe("E");
    expect(gradeForScore(0)).toBe("E");
  });

  it("lifespan responds to health and gender baseline", () => {
    expect(lifespanFor("P", 80)).toBeGreaterThan(lifespanFor("L", 80));
    expect(lifespanFor("L", 100)).toBeGreaterThan(lifespanFor("L", 20));
  });

  it("life report aggregates categories into a capped 1000 score", () => {
    const stats = freshStats();
    stats.education = 100;
    stats.intelligence = 100;
    stats.creativity = 100;
    stats.discipline = 100;
    stats.health = 100;
    stats.happiness = 100;
    stats.social = 100;
    stats.reputation = 100;
    const report = buildLifeReport({
      stats,
      money: 10_000_000,
      jobsDone: 100,
      distinctJobs: 30,
      relationships: 20,
      achievements: 30,
      journalCount: 120,
      adminDone: 10,
      lawRecord: 0,
    });
    expect(report.score).toBeLessThanOrEqual(1000);
    expect(report.score).toBeGreaterThan(700);
    expect(report.modules).toHaveLength(14);
    expect(report.gradeTitle.length).toBeGreaterThan(0);
  });
});

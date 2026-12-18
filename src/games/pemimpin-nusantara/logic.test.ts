import { describe, expect, it } from "vitest";
import {
  JANJI,
  REG,
  ST,
  TIERS,
  allocVec,
  beamSolve,
  buildLevelFromSpec,
  clamp,
  computeApbn,
  diplomacyOutcome,
  domainEffects,
  stepCrisis,
  visitSites,
  gateMet,
  generateEndlessLevel,
  makeRng,
  promiseShort,
  rebalanceBudget,
  scorePlayer,
  shuffleRng,
  vecText,
  defaultAssets,
  type GameEvent,
  type PlayerState,
} from "./logic";
import { levelConfig, levelSpec } from "./levels";
import { LEGACY_LEVELS } from "./levels-data";

function player(overrides: Partial<PlayerState> = {}): PlayerState {
  return {
    name: "Tester",
    s: [50, 50, 50, 50, 70],
    cheat: false,
    shield: false,
    viral: 0,
    staff: [],
    loyal: 60,
    support: 50,
    sidak: 2,
    alloc: [25, 25, 25, 25],
    janji: null,
    deb: 0,
    assets: defaultAssets(),
    vehicle: null,
    cawapres: null,
    debt: 0,
    ...overrides,
  };
}

describe("pemimpin-nusantara content", () => {
  it("keeps 100 legacy level specs with stable ids", () => {
    expect(LEGACY_LEVELS).toHaveLength(100);
    LEGACY_LEVELS.forEach((spec, position) => expect(spec.id).toBe(position + 1));
    expect(new Set(LEGACY_LEVELS.map((spec) => spec.id)).size).toBe(100);
  });

  it("has the full legacy career and content banks", () => {
    expect(TIERS).toHaveLength(7);
    expect(REG).toHaveLength(3);
    expect(ST).toHaveLength(5);
    expect(JANJI).toHaveLength(10);
    expect(TIERS[0]).toBe("Ketua RT");
    expect(TIERS[6]).toBe("Presiden");
  });

  it("exposes the campaign level spec by number", () => {
    expect(levelSpec(1).start).toEqual([46, 53, 50, 52, 71]);
    expect(levelSpec(100).tier).toBe(6);
    expect(levelSpec(101).id).toBe(101);
  });
});

describe("pemimpin-nusantara level builder", () => {
  it("builds the same level twice", () => {
    const first = buildLevelFromSpec(LEGACY_LEVELS[0]!);
    const second = buildLevelFromSpec(LEGACY_LEVELS[0]!);
    expect(first).toEqual(second);
    const repairedFirst = buildLevelFromSpec(LEGACY_LEVELS[6]!);
    const repairedSecond = buildLevelFromSpec(LEGACY_LEVELS[6]!);
    expect(repairedFirst).toEqual(repairedSecond);
    expect(repairedFirst.paths).toBeGreaterThan(0);
  });

  it("builds a playable first level with a full deck", () => {
    const level = levelConfig(1);
    expect(level.source).toBe("predefined");
    expect(level.tierName).toBe("Ketua RT");
    expect(level.deck).toHaveLength(level.gov);
    expect(level.paths).toBeGreaterThan(0);
    expect(beamSolve(level.deck, level.d, level.start).length).toBeGreaterThan(0);
  });

  it("matches the legacy output for levels the old builder could solve", () => {
    const level = levelConfig(1);
    expect(level.tier).toBe(0);
    expect(level.reg).toBe("Kota Metropolitan");
    expect(level.d).toEqual([3, 2, 4, 2, 1]);
    expect(level.start).toEqual([46, 53, 50, 52, 71]);
    expect(level.missions).toEqual([{ i: 0, v: 51 }, { i: 3, v: 50 }]);
    expect(level.paths).toBe(400);
    expect(level.jn).toEqual([65, 69, 65, 35, 35, 72, 65, 62, 35, 68]);
    expect(level.term).toBe(30);
    expect(level.gov).toBe(24);
    expect(level.deck[0]).toEqual({
      h: "Ormas minta perlindungan proyek kecil.",
      o: [
        { l: "Berikan dengan syarat audit", e: [2, -6, 3, 2, 0] },
        { l: "Berikan tanpa syarat", e: [-5, -7, -7, -5, 0] },
        { l: "Tolak", e: [-4, 3, 4, 6, 0] },
      ],
    });
  });

  it("repairs legacy levels that the old retry loop left unwinnable", () => {
    // Level 7 was one of 35 legacy levels whose drift killed every path.
    const level = levelConfig(7);
    expect(level.paths).toBeGreaterThan(0);
    expect(beamSolve(level.deck, level.d, level.start).length).toBeGreaterThan(0);
  });

  it("generates endless levels deterministically", () => {
    const first = generateEndlessLevel(101);
    const second = generateEndlessLevel(101);
    expect(first).toEqual(second);
    expect(first.source).toBe("generator");
    expect(first.paths).toBeGreaterThan(0);
    expect(first.deck).toHaveLength(first.gov);
    expect(first.title).toContain("Krisis Endless");
  });

  it("matches the legacy endless generator for level 101", () => {
    const level = generateEndlessLevel(101);
    expect(level.tier).toBe(5);
    expect(level.reg).toBe("Wilayah Pesisir");
    expect(level.d).toEqual([3, 3, 2, 2, 1]);
    expect(level.start).toEqual([48, 46, 48, 46, 74]);
    expect(level.missions).toEqual([{ i: 1, v: 35 }, { i: 3, v: 52 }]);
    expect(level.jn).toEqual([65, 78, 41, 35, 43, 53, 65, 44, 35, 53]);
    expect(level.term).toBe(24);
    expect(level.gov).toBe(18);
    expect(level.deck[0]).toEqual({
      h: "Saatnya lobi anggaran ke pusat.",
      o: [
        { l: "Kirim tim lobi", e: [3, 4, 0, 4, 0] },
        { l: "Ambil proyek strategis", e: [1, 12, -3, 8, -12] },
        { l: "Jaga jarak", e: [2, -6, 2, 0, 0] },
      ],
    });
  });

  it("uses a seeded rng, never Math.random", () => {
    const a = makeRng(42);
    const b = makeRng(42);
    const seqA = Array.from({ length: 5 }, () => a());
    const seqB = Array.from({ length: 5 }, () => b());
    expect(seqA).toEqual(seqB);
    expect(seqA.every((v) => v >= 0 && v < 1)).toBe(true);
    expect(makeRng(43)()).not.toBe(seqA[0]);
  });

  it("shuffles deterministically without losing items", () => {
    const items = [1, 2, 3, 4, 5];
    const first = shuffleRng(items, makeRng(7));
    const second = shuffleRng(items, makeRng(7));
    expect(first).toEqual(second);
    expect([...first].sort()).toEqual(items);
  });
});

describe("pemimpin-nusantara rules", () => {
  it("treats a neutral budget as no per-turn effect", () => {
    expect(allocVec([25, 25, 25, 25])).toEqual([0, 0, 0, 0, 0]);
  });

  it("rebalances the budget back to 100%", () => {
    const next = rebalanceBudget([25, 25, 25, 25], 0, 40);
    expect(next[0]).toBe(40);
    expect(next.reduce((a, b) => a + b, 0)).toBe(100);
    expect(next.every((v) => v >= 0)).toBe(true);
    const capped = rebalanceBudget([25, 25, 25, 25], 2, 100);
    expect(capped[2]).toBe(100);
    expect(capped.reduce((a, b) => a + b, 0)).toBe(100);
  });

  it("scores stats, missions, promises and social capital", () => {
    const level = levelConfig(1);
    const promises = [0, 1, 2];
    const p = player({ janji: promises });
    const base = p.s.reduce((a, b) => a + b, 0);
    const missionBonus = 20 * level.missions.filter((m) => (p.s[m.i] ?? 0) >= m.v).length;
    const promiseBonus = promises.reduce((sum, j) => {
      const def = JANJI[j]!;
      return sum + ((p.s[def.i] ?? 0) >= (level.jn[j] ?? 50) ? def.g : -def.b);
    }, 0);
    expect(scorePlayer(p, level)).toBe(base + missionBonus + promiseBonus + Math.round(p.assets.sosial / 2));
  });

  it("describes promises with check marks", () => {
    const level = levelConfig(1);
    const p = player({ janji: [0, 1, 2], s: [100, 100, 100, 100, 100] });
    expect(promiseShort(p, level)).toContain("\u2713");
    expect(promiseShort(p, level)).not.toContain("\u2717");
  });

  it("formats effect vectors", () => {
    expect(vecText([0, 0, 0, 0, 0])).toBe("");
    expect(vecText([2, -1, 0, 0, 0])).toContain("Per +2");
    expect(vecText([2, -1, 0, 0, 0])).toContain("Kas -1");
  });

  it("applies the career gates per tier", () => {
    expect(gateMet(player({ s: [65, 10, 50, 50, 70], assets: { ...defaultAssets(), sosial: 2 } }), 0)).toBe(true);
    expect(gateMet(player({ s: [60, 10, 50, 50, 70], assets: { ...defaultAssets(), sosial: 2 } }), 0)).toBe(false);
    expect(gateMet(player({ s: [50, 50, 50, 50, 61], assets: { ...defaultAssets(), jaringan: ["RT 1"] } }), 1)).toBe(true);
    expect(gateMet(player({ s: [50, 70, 70, 50, 50] }), 5)).toBe(true);
    expect(gateMet(player({ s: [50, 70, 70, 50, 50] }), 6)).toBe(false);
  });

  it("clamps values", () => {
    expect(clamp(120, 0, 100)).toBe(100);
    expect(clamp(-5, 0, 100)).toBe(0);
  });

  it("survives a simple positive deck", () => {
    const deck: GameEvent[] = [
      { h: "Tenang", o: [{ l: "Aman", e: [1, 1, 1, 1, 1] }, { l: "Lebih aman", e: [2, 2, 2, 2, 2] }, { l: "Biasa", e: [0, 0, 0, 0, 0] }] },
    ];
    expect(beamSolve(deck, [1, 1, 1, 1, 1], [50, 50, 50, 50, 50])).toHaveLength(1);
  });
});

describe("pemimpin-nusantara presidential kenegaraan", () => {
  it("computes APBN revenue from ekonomi and subsidy spending", () => {
    expect(computeApbn(55, false)).toEqual({ revenue: 75, spending: 82, deficit: 7 });
    expect(computeApbn(55, true).spending).toBe(100);
    expect(computeApbn(100, false).deficit).toBeLessThan(0);
  });

  it("domain allocation moves ekonomi and indicators in the right direction", () => {
    const balanced = domainEffects([20, 20, 20, 20, 20]);
    expect(balanced.ekonomi).toBe(0);
    const economyHeavy = domainEffects([40, 15, 15, 15, 15]);
    expect(economyHeavy.ekonomi).toBeGreaterThan(0);
    const healthHeavy = domainEffects([15, 15, 40, 15, 15]);
    expect(healthHeavy.indicators[3]).toBeGreaterThan(0);
  });

  it("diplomacy agreement needs decent relations and improves them", () => {
    const ok = diplomacyOutcome("agreement", 60);
    expect(ok.agreement).toBe(true);
    expect(ok.relDelta).toBeGreaterThan(0);
    const cold = diplomacyOutcome("agreement", 20);
    expect(cold.agreement).toBe(false);
    expect(diplomacyOutcome("protest", 50).relDelta).toBeLessThan(0);
  });

  it("crisis steps down faster with relief-domain allocation", () => {
    const crisis = { id: "wabah", name: "Wabah Penyakit", severity: 3, turnsLeft: 3 };
    const helped = stepCrisis({ ...crisis }, [10, 10, 40, 20, 20], 2);
    expect(helped.crisis?.severity).toBe(1);
    const ignored = stepCrisis({ ...crisis }, [20, 20, 20, 20, 20], 2);
    expect(ignored.crisis?.severity).toBe(3);
    expect(ignored.effects[0]).toBeLessThan(0);
  });

  it("visit sites appear only for funded domains plus citizens and crisis", () => {
    const sites = visitSites([20, 20, 20, 20, 20], null);
    expect(sites.some((s) => s.kind === "citizen")).toBe(true);
    expect(sites.some((s) => s.id === "proyek-jalan")).toBe(true);
    expect(sites.some((s) => s.kind === "hidden")).toBe(true);
    const starved = visitSites([0, 0, 0, 100, 0], "wabah");
    expect(starved.some((s) => s.id === "proyek-sekolah")).toBe(false);
    expect(starved.some((s) => s.kind === "crisis")).toBe(true);
  });
});

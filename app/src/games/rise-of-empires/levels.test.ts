import { describe, expect, it } from "vitest";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels";
import {
  ROE_LEVELS,
  generateEndlessLevel,
  levelFor,
  riseOfEmpiresCampaign,
  riseOfEmpiresLevelValidator,
} from "./levels";

const ENDLESS_BRIEFING =
  "Mode endless: skenario terkurasi otomatis (deterministik) dengan musuh yang makin kuat. Hancurkan kota musuh.";

describe("rise-of-empires campaign", () => {
  it("passes the shared campaign validator", async () => {
    const issues = await validateCampaign(riseOfEmpiresCampaign, riseOfEmpiresLevelValidator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  }, 120_000);

  it("keeps all 100 legacy levels first, in their original order", () => {
    expect(ROE_LEVELS).toHaveLength(100);
    expect(ROE_LEVELS[0]?.name).toBe("Perkemahan Pertama");
    expect(ROE_LEVELS[99]?.name).toBe("Kejatuhan Kaisar");
    expect(ROE_LEVELS.map((level) => level.id)).toEqual(
      Array.from({ length: 100 }, (_, index) => index + 1),
    );
    expect(riseOfEmpiresCampaign.levels[0]?.id).toBe("rise-of-empires-001");
    expect(riseOfEmpiresCampaign.levels[99]?.id).toBe("rise-of-empires-100");
  });

  it("matches the legacy endless generator output", () => {
    expect(generateEndlessLevel(101)).toEqual({
      id: 101,
      name: "Frontier Tanpa Akhir #101",
      seed: 15966,
      briefing: ENDLESS_BRIEFING,
      endless: true,
      pRes: { food: 339, wood: 339, stone: 159, gold: 60 },
      eRes: { food: 504, wood: 504, stone: 323, gold: 142 },
      pArmy: { inf: 8, cav: 4, arc: 4, sie: 1 },
      eArmy: { inf: 26, cav: 16, arc: 16, sie: 7 },
      pHP: 100,
      eHP: 151,
      botCap: 202,
      botAggro: 1.61,
      botPassive: false,
      first: "coin",
      eSlots: ["farm", "lumber", "barracks", "quarry", "hospital", "goldmine", "warehouse", "wall"],
      eLv: 2,
    });
    expect(generateEndlessLevel(500)).toEqual({
      id: 500,
      name: "Badai Kekal #500",
      seed: 59034,
      briefing: ENDLESS_BRIEFING,
      endless: true,
      pRes: { food: 260, wood: 260, stone: 120, gold: 60 },
      eRes: { food: 2100, wood: 2100, stone: 1520, gold: 940 },
      pArmy: { inf: 8, cav: 4, arc: 4, sie: 1 },
      eArmy: { inf: 50, cav: 32, arc: 32, sie: 17 },
      pHP: 100,
      eHP: 230,
      botCap: 280,
      botAggro: 2.2,
      botPassive: false,
      first: "coin",
      eSlots: ["farm", "lumber", "barracks", "quarry", "hospital", "goldmine", "warehouse", "wall"],
      eLv: 3,
    });
  });

  it("generates endless levels deterministically from 101", () => {
    const first = riseOfEmpiresCampaign.generate(101);
    const second = riseOfEmpiresCampaign.generate(101);
    expect(first).toEqual(second);
    expect(first.index).toBe(101);
    expect(first.id).toBe("rise-of-empires-endless-101");
    expect(first.data.endless).toBe(true);
    expect(levelFor(101)).toEqual(first.data);
  });

  it("maps static and endless indexes through levelFor", () => {
    expect(levelFor(1)).toBe(ROE_LEVELS[0]);
    expect(levelFor(100)).toBe(ROE_LEVELS[99]);
    expect(levelFor(101)).toEqual(generateEndlessLevel(101));
    expect(levelFor(0)).toBe(ROE_LEVELS[0]);
  });
});

import { describe, expect, it } from "vitest";
import { createPuzzleValidator } from "../../engine/levels/categories/puzzle";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { validateChatLevel } from "./logic";
import { CAMPAIGN_LEVELS, salahSambungCampaign, type SalahSambungLevel } from "./levels";

const validator = createPuzzleValidator<SalahSambungLevel>({
  solve: (level) => validateChatLevel(level.data.chat).length === 0,
});

describe("salah-sambung campaign", () => {
  it("validates 100 handcrafted cases plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(salahSambungCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy case table intact", () => {
    expect(salahSambungCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(salahSambungCampaign.levels[0]?.id).toBe("salah-sambung-001");
    expect(salahSambungCampaign.levels[0]?.data.chat.name).toBe("Salah Sambung");
    expect(salahSambungCampaign.levels[0]?.data.chat.targetEndings).toEqual(["safe"]);
    expect(salahSambungCampaign.levels[99]?.id).toBe("salah-sambung-100");
    expect(salahSambungCampaign.levels[99]?.data.chat.name).toBe("Sepuluh Tahun");
  });

  it("generates deterministic, valid levels past 100", () => {
    for (const index of [101, 102, 105, 150, 500]) {
      const first = salahSambungCampaign.generate(index);
      const second = salahSambungCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`salah-sambung-${index}`);
      expect(first.data.chat.endless).toBe(true);
      expect(validateChatLevel(first.data.chat)).toEqual([]);
    }
  });
});

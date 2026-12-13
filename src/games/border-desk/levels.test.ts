import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { DOC_ORDER, DOC_TYPES, RULE_CATALOG, buildRules, docFields, evaluateCase, type BorderDeskLevel } from "./logic";
import { borderDeskCampaign } from "./levels";

const DATE = /^\d{2}\.\d{2}\.\d{2}$/;

function levelProblems(level: BorderDeskLevel): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const problem = (code: string, message: string): void => {
    problems.push({ severity: "error", code, message });
  };

  if (!DATE.test(level.today)) problem("border/date", `Invalid date "${level.today}".`);
  if (!Array.isArray(level.ruleIds) || level.ruleIds.length === 0) {
    problem("border/rules", "A day needs at least one rule.");
  } else {
    for (const id of level.ruleIds) {
      if (!RULE_CATALOG[id]) problem("border/rule-unknown", `Unknown rule "${id}".`);
    }
  }
  if (!Number.isInteger(level.timeLimit) || level.timeLimit < 10) {
    problem("border/time", `Invalid time limit ${level.timeLimit}.`);
  }
  if (!Number.isInteger(level.pay) || level.pay < 1) problem("border/pay", `Invalid wage ${level.pay}.`);
  if (!Number.isInteger(level.expenses) || level.expenses < 0) {
    problem("border/expenses", `Invalid living cost ${level.expenses}.`);
  }
  if (!Array.isArray(level.cases) || level.cases.length < 1 || level.cases.length > 8) {
    problem("border/cases", `A day needs 1-8 applicants, got ${level.cases?.length ?? 0}.`);
    return problems;
  }

  const rules = buildRules(level.ruleIds);
  level.cases.forEach((entry, index) => {
    const where = `Applicant ${index + 1}`;
    if (!entry.person || !Number.isInteger(entry.person.face) || entry.person.face < 0) {
      problem("border/face", `${where} has no valid face seed.`);
    }
    if (!entry.docs) {
      problem("border/docs", `${where} has no document map.`);
      return;
    }
    for (const kind of DOC_ORDER) {
      const doc = entry.docs[kind];
      if (!doc) continue;
      for (const field of docFields(kind, doc)) {
        if (!field.value) problem("border/field", `${where} ${DOC_TYPES[kind].title}: "${field.label}" is empty.`);
      }
      if (DOC_TYPES[kind].photo && !("face" in doc && doc.face !== undefined)) {
        problem("border/photo", `${where} ${DOC_TYPES[kind].title} has no photo.`);
      }
    }

    const truth = evaluateCase(entry, rules, level.today);
    const declared = entry.issue ?? null;
    if (declared && !truth.bad) {
      problem("border/issue-missed", `${where} declares "${declared.type}" but no rule flags it.`);
    }
    if (!declared && truth.bad) {
      problem("border/issue-undeclared", `${where} breaks rules (${truth.reasons.join(", ")}) without a declared issue.`);
    }
  });

  return problems;
}

const validator: LevelValidator<BorderDeskLevel> = {
  validate: (level) => levelProblems(level.data),
  // Every applicant has a well-defined correct decision (approve when no rule
  // is broken, deny otherwise), so a day with at least one applicant is solvable.
  isSolvable: (level) => level.data.cases.length > 0,
  // The decisions are forced by the rules: exactly one correct decision each.
  countSolutions: (level, limit) => (limit > 0 && level.data.cases.length > 0 ? 1 : 0),
};

describe("border-desk campaign", () => {
  it(
    "validates 100 handcrafted shifts plus a deterministic endless generator",
    async () => {
      const issues = await validateCampaign(borderDeskCampaign, validator);
      expect(hasErrors(issues), formatIssues(issues)).toBe(false);
    },
    120_000,
  );

  it("keeps the legacy level order and content", () => {
    expect(borderDeskCampaign.levels).toHaveLength(100);
    expect(borderDeskCampaign.levels[0]?.data.today).toBe("01.01.84");
    expect(borderDeskCampaign.levels[0]?.data.cases).toHaveLength(3);
    expect(borderDeskCampaign.levels[99]?.data.today).toBe("16.04.84");
  });

  it("generates the same endless day twice", () => {
    const first = borderDeskCampaign.generate(123);
    const second = borderDeskCampaign.generate(123);
    expect(first).toEqual(second);
    expect(first.index).toBe(123);
    expect(first.data.cases).toHaveLength(6);
  });

  it("matches the legacy endless generator output", () => {
    // FNV-1a hashes of Gaming/border-desk.js generateEndlessLevel(day) with
    // the legacy's (missing) purpose/field/employer pools filled in from the
    // handcrafted content. Any change in RNG order breaks these.
    const expected: Record<number, string> = {
      101: "76ffe660",
      102: "5ccaef0d",
      150: "7cd15abb",
      250: "ce0810db",
      400: "f5980c85",
    };
    for (const [day, hash] of Object.entries(expected)) {
      expect(fnv(JSON.stringify(borderDeskCampaign.generate(Number(day)).data)), `day ${day}`).toBe(hash);
    }
  });
});

function fnv(value: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

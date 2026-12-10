import { describe, expect, it } from "vitest";
import {
  RULE_CATALOG,
  buildRules,
  evaluateCase,
  isExpired,
  makeFace,
  parseDMY,
  presentDocs,
  type ApplicantCase,
} from "./logic";
import { LEGACY_LEVELS } from "./levels-data";

const TODAY = "01.01.84";

const VALID: ApplicantCase = {
  person: { face: 42 },
  docs: {
    passport: { name: "Miko Quinn", id: "P-1867", nation: "Arstotzka", dob: "15.04.45", exp: "01.11.84", face: 42 },
    permit: { name: "Miko Quinn", id: "I-1195", purpose: "Kunjungan", duration: "5", exp: "05.12.84" },
    workcard: { name: "Miko Quinn", id: "W-1100", field: "Logistik", employer: "UnionMek", exp: "04.02.84", face: 42 },
  },
};

function check(ruleId: string, applicant: ApplicantCase = VALID): string | null {
  const rule = RULE_CATALOG[ruleId];
  expect(rule).toBeDefined();
  return rule?.check({ person: applicant.person, docs: applicant.docs }, { today: TODAY })?.reason ?? null;
}

describe("border-desk rules", () => {
  it("accepts a complete, consistent applicant", () => {
    expect(evaluateCase(VALID, buildRules(Object.keys(RULE_CATALOG)), TODAY).bad).toBe(false);
  });

  it("requires the documents a rule asks for", () => {
    const noPassport: ApplicantCase = { person: VALID.person, docs: { permit: VALID.docs.permit } };
    expect(check("have_passport", noPassport)).toBe("Paspor tidak ada.");
    expect(check("have_passport")).toBeNull();
    expect(check("have_permit")).toBeNull();
    expect(check("have_workcard")).toBeNull();
    expect(check("have_permit", { person: VALID.person, docs: {} })).toBe("Izin masuk tidak ada.");
    expect(check("have_workcard", { person: VALID.person, docs: {} })).toBe("Kartu kerja tidak ada.");
  });

  it("flags mismatched names", () => {
    const applicant: ApplicantCase = {
      person: VALID.person,
      docs: { ...VALID.docs, permit: { ...VALID.docs.permit!, name: "Yani Kern" } },
    };
    expect(check("name_match", applicant)).toBe("Nama di Izin Masuk tidak cocok.");
  });

  it("flags mismatched photos", () => {
    const applicant: ApplicantCase = {
      person: VALID.person,
      docs: { ...VALID.docs, workcard: { ...VALID.docs.workcard!, face: 7 } },
    };
    expect(check("face_match", applicant)).toBe("Foto di Kartu Kerja tidak cocok dengan pemohon.");
    expect(check("face_match")).toBeNull();
  });

  it("flags expired documents against today's date", () => {
    const applicant: ApplicantCase = {
      person: VALID.person,
      docs: { ...VALID.docs, passport: { ...VALID.docs.passport!, exp: "01.11.83" } },
    };
    expect(isExpired("01.11.83", TODAY)).toBe(true);
    expect(isExpired("01.11.84", TODAY)).toBe(false);
    expect(check("not_expired", applicant)).toBe("Paspor kedaluwarsa.");
  });

  it("flags banned nations", () => {
    const applicant: ApplicantCase = {
      person: VALID.person,
      docs: { ...VALID.docs, passport: { ...VALID.docs.passport!, nation: "Kolechia" } },
    };
    expect(check("nation_allowed", applicant)).toBe("Negara asal tidak diizinkan.");
  });

  it("requires a work card for work permits and limits duration", () => {
    const worker: ApplicantCase = {
      person: VALID.person,
      docs: {
        passport: VALID.docs.passport,
        permit: { ...VALID.docs.permit!, purpose: "Kerja" },
      },
    };
    expect(check("purpose_work", worker)).toBe("Tujuan kerja tetapi kartu kerja tidak ada.");
    const longStay: ApplicantCase = {
      person: VALID.person,
      docs: { ...VALID.docs, permit: { ...VALID.docs.permit!, duration: "30" } },
    };
    expect(check("duration_limit", longStay)).toBe("Durasi izin masuk melebihi 14 hari.");
    expect(check("duration_limit")).toBeNull();
  });

  it("parses legacy DD.MM.YY dates", () => {
    expect(parseDMY("05.12.84")).toBeGreaterThan(parseDMY("01.11.84"));
    expect(parseDMY("nope")).toBe(0);
  });
});

describe("border-desk data", () => {
  it("generates deterministic faces from seeds", () => {
    expect(makeFace(771890)).toEqual(makeFace(771890));
    expect(makeFace(771890).seed).toBe(771890);
    expect(makeFace(1).skin).toBeTruthy();
    expect(makeFace(999999).hairStyle).toBeGreaterThanOrEqual(0);
  });

  it("lists documents in passport, permit, workcard order", () => {
    expect(presentDocs({ workcard: VALID.docs.workcard, passport: VALID.docs.passport })).toEqual([
      "passport",
      "workcard",
    ]);
  });

  it("keeps every legacy case consistent with the rules", () => {
    let cases = 0;
    for (const level of LEGACY_LEVELS) {
      const rules = buildRules(level.ruleIds);
      for (const entry of level.cases) {
        const truth = evaluateCase(entry, rules, level.today);
        expect(truth.bad, `${level.today} applicant ${cases + 1}`).toBe(Boolean(entry.issue));
        cases += 1;
      }
    }
    expect(cases).toBe(470);
  });
});

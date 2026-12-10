/*
 * Border Desk campaign: the 100 handcrafted shifts from the legacy game plus
 * its deterministic endless generator for day 101+. No Phaser, no DOM.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import {
  DOC_TYPES,
  EMPLOYERS,
  FIRST_NAMES,
  LAST_NAMES,
  NATIONS,
  PURPOSES,
  RULE_IDS,
  WORK_FIELDS,
  type ApplicantCase,
  type BorderDeskLevel,
  type CaseDocs,
  type CaseIssue,
  type DocKind,
} from "./logic";
import { LEGACY_LEVELS } from "./levels-data";

export const CAMPAIGN_LEVELS = 100;

export const borderDeskCampaign: LevelCampaign<BorderDeskLevel> = {
  gameId: "border-desk",
  levels: staticLevels("border-desk", LEGACY_LEVELS),
  generate(index) {
    if (!Number.isInteger(index) || index < 101) {
      throw new Error(`Border Desk endless levels start at 101, got ${index}.`);
    }
    return { id: `border-desk-${index}`, index, data: generateEndlessLevel(index) };
  },
};

/** Level data for a day, static for 1-100 and generated from 101. */
export function levelConfig(index: number): BorderDeskLevel {
  return getLevel(borderDeskCampaign, index).data;
}

/* ------------------------------- generator -------------------------------- */

/** Seeded RNG used by the legacy endless generator (LCG). */
export function seededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

const DOC_LABEL: Record<DocKind, string> = {
  passport: DOC_TYPES.passport.title,
  permit: DOC_TYPES.permit.title,
  workcard: DOC_TYPES.workcard.title,
};

const ENDLESS_ISSUES = [
  "ok",
  "bad_name",
  "bad_face",
  "bad_expired",
  "bad_nation",
  "bad_purpose",
  "bad_duration",
  "missing_permit",
  "missing_workcard",
  "missing_passport",
] as const;

/** Legacy endless level for a day: same seed, same data, every run. */
export function generateEndlessLevel(dayNum: number): BorderDeskLevel {
  const rng = seededRng((dayNum * 1103515245 + 12345) >>> 0);
  const ruleIds = RULE_IDS.slice();
  const appCount = 6;
  const timeLimit = Math.max(24, 36 - Math.floor((dayNum - 101) / 20));
  const pay = 10;
  const expenses = Math.min(55, 42 + Math.floor((dayNum - 101) / 10));

  const day = ((dayNum - 1) % 28) + 1;
  const month = (Math.floor((dayNum - 1) / 28) % 12) + 1;
  const year = 84 + Math.floor((dayNum - 1) / 336);
  const today = `${pad2(day)}.${pad2(month)}.${pad2(year)}`;

  const cases: ApplicantCase[] = [];
  for (let i = 0; i < appCount; i += 1) {
    const roll = rng();
    const force =
      roll < 0.45
        ? "ok"
        : (ENDLESS_ISSUES[1 + Math.floor(rng() * (ENDLESS_ISSUES.length - 1))] ?? "ok");
    cases.push(buildGeneratedCase(dayNum, ruleIds, i, force, rng));
  }
  if (cases.every((entry) => !entry.issue)) {
    const last = cases.length - 1;
    cases[last] = buildGeneratedCase(dayNum, ruleIds, last, "bad_name", rng);
  }
  if (cases.every((entry) => entry.issue)) {
    cases[0] = buildGeneratedCase(dayNum, ruleIds, 0, "ok", rng);
  }

  return { today, ruleIds, timeLimit, pay, expenses, cases };
}

/**
 * Port of the legacy buildCaseForGenerator. Every value comes from `rng` and
 * the call order is preserved so generated days stay stable.
 */
function buildGeneratedCase(
  level: number,
  rules: readonly string[],
  index: number,
  forceIssue: string,
  rng: () => number,
): ApplicantCase {
  const pick = <T>(items: readonly T[]): T => {
    const value = items[Math.floor(rng() * items.length)];
    if (value === undefined) throw new Error("Cannot pick from an empty list.");
    return value;
  };
  const randInt = (min: number, max: number): number => min + Math.floor(rng() * (max - min + 1));
  const makeName = (): string => `${pick(FIRST_NAMES)} ${pick(LAST_NAMES)}`;
  const makeId = (prefix: string): string => `${prefix}-${1000 + level * 7 + index * 13 + randInt(0, 899)}`;
  const makeDob = (): string => `${pad2(randInt(1, 28))}.${pad2(randInt(1, 12))}.${pad2(randInt(40, 75))}`;
  const date = (d: number, m: number, y: number): string => `${pad2(d)}.${pad2(m)}.${pad2(y)}`;
  const expOk = (): string => {
    let d = ((level - 1) % 28) + 1;
    let m = (Math.floor((level - 1) / 28) % 12) + 1;
    let y = 84 + Math.floor((level - 1) / 336);
    const ahead = m + randInt(1, 12);
    y += Math.floor((ahead - 1) / 12);
    m = ((ahead - 1) % 12) + 1;
    d = Math.min(28, d + randInt(0, 5));
    return date(d, m, y);
  };
  const expBad = (): string => {
    let d = ((level - 1) % 28) + 1;
    let m = (Math.floor((level - 1) / 28) % 12) + 1;
    let y = 84 + Math.floor((level - 1) / 336);
    m -= randInt(1, 6);
    if (m < 1) {
      m += 12;
      y -= 1;
    }
    d = Math.max(1, Math.min(28, d - randInt(1, 10)));
    return date(d, m, y);
  };
  const face = (): number => randInt(1, 999999);

  const name = makeName();
  const nation = rules.includes("nation_allowed")
    ? pick(NATIONS.filter((entry) => entry !== "Kolechia" && entry !== "Impor"))
    : pick(NATIONS);
  const fid = face();
  const dob = makeDob();
  let purpose =
    rules.includes("purpose_work") && rng() < 0.6
      ? pick(PURPOSES.filter((entry) => entry !== "Kerja"))
      : pick(PURPOSES);
  if (forceIssue === "bad_purpose") purpose = "Kerja";
  const duration = String(randInt(2, 14));
  const field = pick(WORK_FIELDS);
  const employer = pick(EMPLOYERS);
  const passportId = makeId("P");
  const permitId = makeId("I");
  const workId = makeId("W");

  const docs: CaseDocs = {};
  docs.passport = { name, id: passportId, nation, dob, exp: expOk(), face: fid };
  if (
    rules.includes("have_permit") ||
    rules.includes("purpose_work") ||
    rules.includes("duration_limit") ||
    rng() < 0.5
  ) {
    docs.permit = { name, id: permitId, purpose, duration, exp: expOk() };
  }
  if (rules.includes("have_workcard") || purpose === "Kerja" || rng() < 0.3) {
    docs.workcard = { name, id: workId, field, employer, exp: expOk(), face: fid };
  }
  const person = { face: fid };
  let issue: CaseIssue | null = null;

  const possible: string[] = ["ok"];
  if (rules.includes("name_match") && Object.keys(docs).length >= 2) possible.push("bad_name");
  if (rules.includes("face_match") && docs.passport) possible.push("bad_face");
  if (rules.includes("not_expired")) possible.push("bad_expired");
  if (rules.includes("nation_allowed")) possible.push("bad_nation");
  if (rules.includes("purpose_work") && rules.includes("have_workcard")) possible.push("bad_purpose");
  if (rules.includes("duration_limit") && docs.permit) possible.push("bad_duration");
  if (rules.includes("have_permit")) possible.push("missing_permit");
  if (rules.includes("have_workcard")) possible.push("missing_workcard");
  if (rules.includes("have_passport")) possible.push("missing_passport");

  let kind = forceIssue && possible.includes(forceIssue) ? forceIssue : pick(possible);

  if (shouldForceOk(forceIssue, rng)) kind = "ok";

  if (kind === "bad_name") {
    const target: DocKind = docs.permit ? "permit" : docs.workcard ? "workcard" : "passport";
    const wrong = makeName();
    if (target === "passport" && docs.passport) docs.passport.name = wrong;
    else if (target === "permit" && docs.permit) docs.permit.name = wrong;
    else if (target === "workcard" && docs.workcard) docs.workcard.name = wrong;
    issue = { type: "bad_name", doc: target, field: "name", reason: `Nama di ${DOC_LABEL[target]} tidak cocok.` };
  } else if (kind === "bad_face") {
    const target: DocKind = docs.workcard ? "workcard" : "passport";
    let wrongFace = face();
    while (wrongFace === fid) wrongFace = face();
    if (target === "workcard" && docs.workcard) docs.workcard.face = wrongFace;
    else if (target === "passport" && docs.passport) docs.passport.face = wrongFace;
    issue = {
      type: "bad_face",
      doc: target,
      field: "face",
      reason: `Foto di ${DOC_LABEL[target]} tidak cocok dengan pemohon.`,
    };
  } else if (kind === "bad_expired") {
    const target = pick(Object.keys(docs) as DocKind[]);
    const doc = docs[target];
    if (doc) doc.exp = expBad();
    issue = { type: "bad_expired", doc: target, field: "exp", reason: `${DOC_LABEL[target]} kedaluwarsa.` };
  } else if (kind === "bad_nation" && docs.passport) {
    docs.passport.nation = pick(["Kolechia", "Impor"] as const);
    issue = { type: "bad_nation", doc: "passport", field: "nation", reason: "Negara asal tidak diizinkan." };
  } else if (kind === "bad_purpose") {
    if (!docs.permit) docs.permit = { name, id: permitId, purpose: "Kerja", duration, exp: expOk() };
    docs.permit.purpose = "Kerja";
    delete docs.workcard;
    issue = {
      type: "missing_workcard",
      doc: "workcard",
      field: "missing",
      reason: "Tujuan kerja tetapi kartu kerja tidak ada.",
    };
  } else if (kind === "bad_duration") {
    if (!docs.permit) docs.permit = { name, id: permitId, purpose, duration: "30", exp: expOk() };
    docs.permit.duration = pick(["15", "20", "30", "45"] as const);
    issue = {
      type: "bad_duration",
      doc: "permit",
      field: "duration",
      reason: "Durasi izin masuk melebihi 14 hari.",
    };
  } else if (kind === "missing_permit") {
    delete docs.permit;
    issue = { type: "missing_permit", doc: "permit", field: "missing", reason: "Izin masuk tidak ada." };
  } else if (kind === "missing_workcard") {
    delete docs.workcard;
    issue = { type: "missing_workcard", doc: "workcard", field: "missing", reason: "Kartu kerja tidak ada." };
  } else if (kind === "missing_passport") {
    delete docs.passport;
    issue = { type: "missing_passport", doc: "passport", field: "missing", reason: "Paspor tidak ada." };
  }

  if (issue === null) {
    if (rules.includes("have_passport") && !docs.passport) {
      docs.passport = { name, id: passportId, nation, dob, exp: expOk(), face: fid };
    }
    if (rules.includes("have_permit") && !docs.permit) {
      docs.permit = { name, id: permitId, purpose, duration, exp: expOk() };
    }
    if (rules.includes("have_workcard") && !docs.workcard) {
      docs.workcard = { name, id: workId, field, employer, exp: expOk(), face: fid };
    }
    if (rules.includes("purpose_work") && docs.permit && docs.permit.purpose === "Kerja" && !docs.workcard) {
      docs.workcard = { name, id: workId, field, employer, exp: expOk(), face: fid };
    }
    if (rules.includes("nation_allowed") && docs.passport && ["Kolechia", "Impor"].includes(docs.passport.nation)) {
      docs.passport.nation = pick(NATIONS.filter((entry) => entry !== "Kolechia" && entry !== "Impor"));
    }
    if (rules.includes("duration_limit") && docs.permit && parseInt(docs.permit.duration, 10) > 14) {
      docs.permit.duration = "14";
    }
    if (rules.includes("not_expired")) {
      for (const doc of Object.values(docs)) if (doc?.exp) doc.exp = expOk();
    }
    if (rules.includes("name_match")) {
      for (const doc of Object.values(docs)) if (doc?.name) doc.name = name;
    }
    if (rules.includes("face_match")) {
      if (docs.passport) docs.passport.face = fid;
      if (docs.workcard) docs.workcard.face = fid;
      person.face = fid;
    }
  }

  return { person, docs, issue };
}

/** The legacy "if (forceIssue == null && rng() < 0.45) it = ok" branch. */
function shouldForceOk(forceIssue: string | null, rng: () => number): boolean {
  if (forceIssue != null) return false;
  return rng() < 0.45;
}

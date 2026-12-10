/*
 * Border Desk - pure rules, documents and faces, ported from
 * Gaming/border-desk.js. No Phaser, no DOM: the scene, the campaign and the
 * tests all share these definitions.
 */

export const CAMPAIGN_LEVELS = 100;
export const START_MONEY = 50;
export const MISTAKE_FINE = 5;
export const PERFECT_BONUS = 10;

/** Pool used by the endless generator, taken from the legacy content. */
export const NATIONS = [
  "Arstotzka",
  "Kolechia",
  "Obristan",
  "Antegria",
  "Impor",
  "Republia",
  "United Fed",
] as const;
export const FIRST_NAMES = [
  "Ari", "Bela", "Caro", "Dima", "Ena", "Faro", "Gita", "Hadi", "Ira", "Joko", "Kira", "Lina",
  "Miko", "Nora", "Omar", "Putu", "Rani", "Sari", "Tono", "Uma", "Vera", "Wati", "Yani", "Zaki",
] as const;
export const LAST_NAMES = [
  "Adler", "Brun", "Costa", "Dorin", "Erik", "Fenn", "Garo", "Hale", "Ivan", "Jaro", "Kern",
  "Lorn", "Marek", "Nadi", "Orlov", "Pavel", "Quinn", "Radu", "Sato", "Tarn", "Umar", "Voss",
  "Wren", "Yuri",
] as const;
export const PURPOSES = ["Keluarga", "Kerja", "Kunjungan", "Studi", "Transit"] as const;
export const WORK_FIELDS = [
  "Dapur", "Kebersihan", "Konstruksi", "Logistik", "Manufaktur", "Pertanian",
] as const;
export const EMPLOYERS = ["BrevCorp", "CivicLab", "HarborCo", "NordWorks", "UnionMek"] as const;

/* --------------------------------- documents -------------------------------- */

export const DOC_ORDER = ["passport", "permit", "workcard"] as const;
export type DocKind = (typeof DOC_ORDER)[number];

export interface PassportDoc {
  name: string;
  id: string;
  nation: string;
  dob: string;
  exp: string;
  face?: number;
}

export interface PermitDoc {
  name: string;
  id: string;
  purpose: string;
  duration: string;
  exp: string;
}

export interface WorkcardDoc {
  name: string;
  id: string;
  field: string;
  employer: string;
  exp: string;
  face?: number;
}

export interface CaseDocs {
  passport?: PassportDoc;
  permit?: PermitDoc;
  workcard?: WorkcardDoc;
}

export interface Person {
  face: number;
}

export interface CaseIssue {
  type: string;
  doc: string;
  field: string;
  reason: string;
}

/** One applicant: the person plus their documents as plain serialisable data. */
export interface ApplicantCase {
  person: Person;
  docs: CaseDocs;
  /** Legacy authoring note; the truth is always recomputed from the rules. */
  issue?: CaseIssue | null;
}

export interface BorderDeskLevel {
  today: string;
  ruleIds: string[];
  timeLimit: number;
  pay: number;
  expenses: number;
  cases: ApplicantCase[];
}

export interface DocFieldMeta {
  k: string;
  l: string;
}

export interface DocTypeMeta {
  title: string;
  issuer: string;
  photo: boolean;
  fields: readonly DocFieldMeta[];
}

export const DOC_TYPES: Record<DocKind, DocTypeMeta> = {
  passport: {
    title: "Paspor",
    issuer: "Kantor Imigrasi",
    photo: true,
    fields: [
      { k: "name", l: "Nama" },
      { k: "id", l: "No. Paspor" },
      { k: "nation", l: "Negara" },
      { k: "dob", l: "Lahir" },
      { k: "exp", l: "Berlaku" },
    ],
  },
  permit: {
    title: "Izin Masuk",
    issuer: "Gerbang Perbatasan",
    photo: false,
    fields: [
      { k: "name", l: "Nama" },
      { k: "id", l: "No. Izin" },
      { k: "purpose", l: "Tujuan" },
      { k: "duration", l: "Durasi" },
      { k: "exp", l: "Berlaku" },
    ],
  },
  workcard: {
    title: "Kartu Kerja",
    issuer: "Dinas Tenaga Kerja",
    photo: true,
    fields: [
      { k: "name", l: "Nama" },
      { k: "id", l: "No. Kartu" },
      { k: "field", l: "Bidang" },
      { k: "employer", l: "Pemberi Kerja" },
      { k: "exp", l: "Berlaku" },
    ],
  },
};

export function isDocKind(value: string): value is DocKind {
  return (DOC_ORDER as readonly string[]).includes(value);
}

export function docTitle(kind: string): string {
  return isDocKind(kind) ? DOC_TYPES[kind].title : kind;
}

export function presentDocs(docs: CaseDocs): DocKind[] {
  return DOC_ORDER.filter((kind) => docs[kind] !== undefined);
}

export interface DocFieldValue {
  key: string;
  label: string;
  value: string;
}

/** Flattens a document into label/value rows for rendering and validation. */
export function docFields(kind: DocKind, doc: NonNullable<CaseDocs[DocKind]>): DocFieldValue[] {
  const record = doc as unknown as Record<string, string | number | undefined>;
  return DOC_TYPES[kind].fields.map((field) => ({
    key: field.k,
    label: field.l,
    value: String(record[field.k] ?? ""),
  }));
}

/* ----------------------------------- faces ---------------------------------- */

export interface Face {
  skin: string;
  hair: string;
  eye: string;
  hairStyle: number;
  mouth: number;
  nose: number;
  seed: number;
}

const SKIN_TONES = ["#f2c9a0", "#e0b084", "#c98b5c", "#a66a42", "#8d5524"] as const;
const HAIR_TONES = ["#2b1a12", "#5a3825", "#1f2937", "#7c4a2d", "#111827"] as const;
const EYE_TONES = ["#3b82f6", "#166534", "#78350f", "#374151"] as const;

/** mulberry32, identical to the legacy helper. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeFace(seed: number): Face {
  const rng = mulberry32(seed >>> 0);
  const pick = <T>(items: readonly T[]): T => items[Math.floor(rng() * items.length)] ?? items[0]!;
  const skin = pick(SKIN_TONES);
  const hair = pick(HAIR_TONES);
  const eye = pick(EYE_TONES);
  const hairStyle = Math.floor(rng() * 4);
  const mouth = Math.floor(rng() * 3);
  const nose = 8 + Math.floor(rng() * 4);
  return { skin, hair, eye, hairStyle, mouth, nose, seed: seed >>> 0 };
}

/* ----------------------------------- rules ---------------------------------- */

export interface FieldRef {
  doc: string;
  field: string;
}

export function refKey(ref: FieldRef): string {
  return `${ref.doc}:${ref.field}`;
}

export interface RuleViolation {
  reason: string;
  refs: FieldRef[];
}

export interface RuleContext {
  today: string;
}

export interface ApplicantView {
  person: Person;
  docs: CaseDocs;
}

export interface RuleDefinition {
  id: string;
  text: string;
  check(app: ApplicantView, ctx: RuleContext): RuleViolation | null;
}

export function parseDMY(value: string): number {
  const match = String(value ?? "").match(/(\d{2})\.(\d{2})\.(\d{2})/);
  if (!match) return 0;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = 2000 + Number(match[3]);
  return new Date(year, month - 1, day).getTime();
}

export function isExpired(exp: string, today: string): boolean {
  return parseDMY(exp) < parseDMY(today);
}

/**
 * Rule catalogue, ported one-to-one from the legacy RULE_CATALOG. The order is
 * the legacy order and is used by the endless generator.
 */
export const RULE_CATALOG: Record<string, RuleDefinition> = {
  have_passport: {
    id: "have_passport",
    text: "Pemohon harus memiliki paspor.",
    check(app) {
      if (!app.docs.passport) return { reason: "Paspor tidak ada.", refs: [{ doc: "person", field: "face" }] };
      return null;
    },
  },
  have_permit: {
    id: "have_permit",
    text: "Pemohon harus memiliki izin masuk.",
    check(app) {
      if (!app.docs.permit) return { reason: "Izin masuk tidak ada.", refs: [{ doc: "person", field: "face" }] };
      return null;
    },
  },
  have_workcard: {
    id: "have_workcard",
    text: "Pekerja harus memiliki kartu kerja.",
    check(app) {
      if (!app.docs.workcard) return { reason: "Kartu kerja tidak ada.", refs: [{ doc: "person", field: "face" }] };
      return null;
    },
  },
  name_match: {
    id: "name_match",
    text: "Nama di semua dokumen harus sama.",
    check(app) {
      const names = Object.entries(app.docs)
        .filter(([, doc]) => doc && doc.name)
        .map(([kind, doc]) => ({ kind, value: (doc as { name: string }).name }));
      if (names.length < 2) return null;
      const base = names[0]!;
      const bad = names.find((entry) => entry.value !== base.value);
      if (!bad) return null;
      return {
        reason: `Nama di ${docTitle(bad.kind)} tidak cocok.`,
        refs: [
          { doc: base.kind, field: "name" },
          { doc: bad.kind, field: "name" },
        ],
      };
    },
  },
  face_match: {
    id: "face_match",
    text: "Foto di dokumen harus cocok dengan pemohon.",
    check(app) {
      for (const kind of DOC_ORDER) {
        const doc = app.docs[kind];
        if (!doc) continue;
        const face = "face" in doc ? doc.face : undefined;
        if (face === undefined) continue;
        if (face !== app.person.face) {
          return {
            reason: `Foto di ${DOC_TYPES[kind].title} tidak cocok dengan pemohon.`,
            refs: [
              { doc: kind, field: "face" },
              { doc: "person", field: "face" },
            ],
          };
        }
      }
      return null;
    },
  },
  not_expired: {
    id: "not_expired",
    text: "Dokumen tidak boleh kedaluwarsa.",
    check(app, ctx) {
      for (const kind of DOC_ORDER) {
        const doc = app.docs[kind];
        if (doc?.exp && isExpired(doc.exp, ctx.today)) {
          return { reason: `${DOC_TYPES[kind].title} kedaluwarsa.`, refs: [{ doc: kind, field: "exp" }] };
        }
      }
      return null;
    },
  },
  nation_allowed: {
    id: "nation_allowed",
    text: "Warga Kolechia dan Impor ditolak.",
    check(app) {
      const passport = app.docs.passport;
      if (passport && (passport.nation === "Kolechia" || passport.nation === "Impor")) {
        return { reason: "Negara asal tidak diizinkan.", refs: [{ doc: "passport", field: "nation" }] };
      }
      return null;
    },
  },
  purpose_work: {
    id: "purpose_work",
    text: "Jika tujuan Kerja, kartu kerja wajib.",
    check(app) {
      const permit = app.docs.permit;
      if (permit && permit.purpose === "Kerja" && !app.docs.workcard) {
        return { reason: "Tujuan kerja tetapi kartu kerja tidak ada.", refs: [{ doc: "permit", field: "purpose" }] };
      }
      return null;
    },
  },
  duration_limit: {
    id: "duration_limit",
    text: "Durasi izin masuk maksimal 14 hari.",
    check(app) {
      const permit = app.docs.permit;
      if (permit && parseInt(permit.duration, 10) > 14) {
        return { reason: "Durasi izin masuk melebihi 14 hari.", refs: [{ doc: "permit", field: "duration" }] };
      }
      return null;
    },
  },
};

/** Rule order used by the endless generator (legacy `bands[0]`). */
export const RULE_IDS: readonly string[] = [
  "have_passport",
  "have_permit",
  "have_workcard",
  "name_match",
  "not_expired",
  "face_match",
  "nation_allowed",
  "purpose_work",
  "duration_limit",
];

export function buildRules(ruleIds: readonly string[]): RuleDefinition[] {
  const rules: RuleDefinition[] = [];
  for (const id of ruleIds) {
    const rule = RULE_CATALOG[id];
    if (rule) rules.push(rule);
  }
  return rules;
}

export interface Evaluation {
  bad: boolean;
  reasons: string[];
  refs: FieldRef[];
}

/** Runs every rule of the day against one applicant (legacy evaluate()). */
export function evaluateCase(
  applicant: Pick<ApplicantCase, "person" | "docs">,
  rules: readonly RuleDefinition[],
  today: string,
): Evaluation {
  const reasons: string[] = [];
  const refs: FieldRef[] = [];
  const app: ApplicantView = { person: applicant.person, docs: applicant.docs };
  const ctx: RuleContext = { today };
  for (const rule of rules) {
    const result = rule.check(app, ctx);
    if (!result) continue;
    reasons.push(result.reason);
    refs.push(...result.refs);
  }
  return { bad: reasons.length > 0, reasons, refs };
}

export function formatSigned(value: number): string {
  return (value > 0 ? "+" : "") + String(value);
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

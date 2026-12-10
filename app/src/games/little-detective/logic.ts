/*
 * Pure Little Detective rules and shared helpers. No Phaser, no DOM:
 * the case builder, the session reducer, the scene and the tests all use
 * these definitions.
 */

export type DeductionId = "where" | "what" | "when" | "who" | "how" | "why";
export type StageId = DeductionId | "final";

export const STAGE_IDS: readonly DeductionId[] = ["where", "what", "when", "who", "how", "why"];
export const ALL_STAGE_IDS: readonly StageId[] = [...STAGE_IDS, "final"];

export interface StageMeta {
  id: StageId;
  n: string;
  label: string;
  title: string;
  desc: string;
  out: string;
}

/** The seven investigation stages, ported from the legacy STAGES table. */
export const STAGES: readonly StageMeta[] = [
  { id: "where", n: "01", label: "WHERE", title: "Map & Location Deduction", desc: "Read the scene clues and mark the crime location on the floor plan.", out: "Crime Location" },
  { id: "what", n: "02", label: "WHAT", title: "Hidden Object Search", desc: "Sweep the scene for mystery objects and collect physical evidence.", out: "Evidence & Objects" },
  { id: "when", n: "03", label: "WHEN", title: "Timeline Reconstruction", desc: "Order the evening's events using clocks, logs and schedules.", out: "Crime Time & Sequence" },
  { id: "who", n: "04", label: "WHO", title: "Interrogation & Alibis", desc: "Question each suspect, then compare their story with time and place.", out: "Suspect Identity" },
  { id: "how", n: "05", label: "HOW", title: "Elimination Grid", desc: "Cross out methods that cannot fit the trace, the timing and the access.", out: "Method & Weapon" },
  { id: "why", n: "06", label: "WHY", title: "Motive & Evidence Linking", desc: "Connect the trace, the person and the reason into one clear motive.", out: "Motive & Reason" },
  { id: "final", n: "07", label: "FINAL ACCUSATION", title: "Case Resolution", desc: "Review all six answers, attach supporting evidence and name the culprit.", out: "Case Closed" },
];

export function stageMeta(id: StageId): StageMeta {
  return STAGES.find((stage) => stage.id === id) ?? STAGES[0]!;
}

/* --------------------------- seeded randomness --------------------------- */

/** mulberry32: small, fast, deterministic across runs and platforms. */
export function createSeededRandom(seed: number): () => number {
  let value = seed >>> 0;
  return () => {
    value = (value + 0x6d2b79f5) >>> 0;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randomInt(random: () => number, n: number): number {
  return Math.floor(random() * n);
}

export function pickRandom<T>(random: () => number, items: readonly T[]): T | undefined {
  return items[randomInt(random, items.length)];
}

export function shuffleWith<T>(items: readonly T[], random: () => number): T[] {
  const copy = items.slice();
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = randomInt(random, i + 1);
    const a = copy[i];
    const b = copy[j];
    if (a === undefined || b === undefined) continue;
    copy[i] = b;
    copy[j] = a;
  }
  return copy;
}

/* ------------------------------ text helpers ----------------------------- */

export function rxTok(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function hasTok(text: string, token: string): boolean {
  return new RegExp(`\\b${rxTok(token)}\\b`).test(text);
}

export interface SuspectIdentity {
  name: string;
  trait: string;
  mark: string;
}

export function suspectTokens(suspect: SuspectIdentity): string[] {
  return [suspect.name, suspect.trait, suspect.mark];
}

export function referencesSuspect(text: string, suspect: SuspectIdentity): boolean {
  return suspectTokens(suspect).some((token) => hasTok(text, token));
}

export function formatTime(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, "0")}`;
}

/* ------------------------------ stage helpers ---------------------------- */

export interface TimelineLike {
  id: string;
  order: number;
}

/** Chronological event ids. */
export function correctTimelineOrder(events: readonly TimelineLike[]): string[] {
  return events
    .slice()
    .sort((a, b) => a.order - b.order)
    .map((event) => event.id);
}

export function isDeductionId(value: string): value is DeductionId {
  return (STAGE_IDS as readonly string[]).includes(value);
}

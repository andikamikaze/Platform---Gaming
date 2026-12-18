/*
 * WNI Simulator core life rules (pure): stats, aging, life score and
 * the final Life Report. Bab 0 and adult job data live in bab0.ts and
 * adult.ts; playable state lives in session.ts.
 */

export type Gender = "L" | "P";
export type Direction = "up" | "down" | "left" | "right";

export interface LifeStats {
  health: number;
  happiness: number;
  energy: number;
  stress: number;
  intelligence: number;
  education: number;
  social: number;
  creativity: number;
  discipline: number;
  reputation: number;
}

export function freshStats(): LifeStats {
  return {
    health: 80,
    happiness: 70,
    energy: 80,
    stress: 10,
    intelligence: 20,
    education: 0,
    social: 20,
    creativity: 20,
    discipline: 20,
    reputation: 50,
  };
}

export function clampStat(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function applyEffects(stats: LifeStats, effects: Partial<Record<keyof LifeStats, number>>): void {
  (Object.keys(effects) as Array<keyof LifeStats>).forEach((key) => {
    stats[key] = clampStat(stats[key] + (effects[key] ?? 0));
  });
}

export function lifespanFor(gender: Gender, health: number): number {
  const base = gender === "P" ? 78 : 74;
  const adj = Math.round((clampStat(health) - 50) / 5);
  return Math.max(62, Math.min(96, base + adj));
}

export interface ScoreCategories {
  education: number;
  career: number;
  family: number;
  health: number;
  finance: number;
  citizenship: number;
  growth: number;
}

export interface LifeReportInput {
  stats: LifeStats;
  money: number;
  jobsDone: number;
  distinctJobs: number;
  relationships: number;
  achievements: number;
  journalCount: number;
  adminDone: number;
  lawRecord: number; // 0 clean .. 100 heavily burdened
}

export function scoreCategories(input: LifeReportInput): ScoreCategories {
  const s = input.stats;
  const cap = (v: number, max: number) => Math.max(0, Math.min(max, Math.round(v)));
  return {
    education: cap(s.education * 1.5, 150),
    career: cap(input.jobsDone * 2 + input.distinctJobs * 2 + s.reputation, 200),
    family: cap(s.social * 1.2 + input.relationships * 4, 150),
    health: cap(s.health * 1.1 + s.happiness * 0.4 - s.stress * 0.3, 150),
    finance: cap(Math.log10(Math.max(1, input.money + 1)) * 22 + Math.min(40, input.achievements * 2), 150),
    citizenship: cap(100 - input.lawRecord * 0.4 + input.adminDone * 3, 100),
    growth: cap((s.intelligence + s.creativity + s.discipline) / 3 + input.journalCount, 100),
  };
}

export type LifeGrade = "S" | "A" | "B" | "C" | "D" | "E";

export const GRADE_TITLES: Record<LifeGrade, string> = {
  S: "Legendary Life",
  A: "Excellent Life",
  B: "Great Life",
  C: "Good Life",
  D: "Ordinary Life",
  E: "Challenging Life",
};

export function gradeForScore(score: number): LifeGrade {
  if (score >= 950) return "S";
  if (score >= 850) return "A";
  if (score >= 700) return "B";
  if (score >= 550) return "C";
  if (score >= 350) return "D";
  return "E";
}

export interface LifeReport {
  score: number;
  grade: LifeGrade;
  gradeTitle: string;
  categories: ScoreCategories;
  modules: string[];
}

export const REPORT_MODULES = [
  "Identity Profile",
  "Personal Profile",
  "Life Timeline",
  "Education History",
  "Employment History",
  "Family Records",
  "Financial Records",
  "Health Records",
  "Citizenship Records",
  "Achievement Records",
  "Event Journal",
  "Final Score",
  "Legacy Records",
  "Death Records",
] as const;

export function buildLifeReport(input: LifeReportInput): LifeReport {
  const categories = scoreCategories(input);
  const score = Object.values(categories).reduce((a, b) => a + b, 0);
  const grade = gradeForScore(score);
  return { score, grade, gradeTitle: GRADE_TITLES[grade], categories, modules: [...REPORT_MODULES] };
}

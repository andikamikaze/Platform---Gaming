/*
 * Border Desk campaign state: day plan, per-applicant clock, credits, score,
 * cheats and saved progress. Pure TypeScript (no Phaser), so it is testable.
 */
import {
  MISTAKE_FINE,
  PERFECT_BONUS,
  START_MONEY,
  buildRules,
  evaluateCase,
  type BorderDeskLevel,
  type CaseDocs,
  type CaseIssue,
  type Evaluation,
  type RuleDefinition,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.border-desk";
const SCHEMA = 1;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export type BorderDeskPhase = "brief" | "work" | "dayEnd" | "over";

export interface DayApplicant {
  person: { face: number };
  docs: CaseDocs;
  truth: Evaluation;
  issue: CaseIssue | null;
}

export interface DayPlan {
  day: number;
  today: string;
  rules: RuleDefinition[];
  apps: DayApplicant[];
  timeLimit: number;
  pay: number;
  expenses: number;
}

export interface DayReport {
  wage: number;
  penalty: number;
  bonus: number;
  expenses: number;
  net: number;
}

export interface BorderDeskProgress {
  schema: number;
  day: number;
  money: number;
  score: number;
  best: number;
}

export interface DecideOutcome {
  ok: boolean;
  text: string;
  dayEnded: boolean;
  gameOver: boolean;
}

export type Decision = "approve" | "deny" | "timeout";

function defaultStorage(): StorageLike | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function clampDay(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.max(1, Math.floor(value));
}

function freshProgress(): BorderDeskProgress {
  return { schema: SCHEMA, day: 1, money: START_MONEY, score: 0, best: 0 };
}

export function loadProgress(storage: StorageLike | null): BorderDeskProgress {
  try {
    const raw = JSON.parse(storage?.getItem(STORAGE_KEY) ?? "{}") as Partial<BorderDeskProgress>;
    if (raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      day: clampDay(Number(raw.day) || 1),
      money: Number(raw.money) || 0,
      score: Number(raw.score) || 0,
      best: Number(raw.best) || 0,
    };
  } catch {
    return freshProgress();
  }
}

export function saveProgress(storage: StorageLike | null, progress: BorderDeskProgress): void {
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

export class BorderDeskSession {
  day: number;
  money: number;
  score: number;
  best: number;
  phase: BorderDeskPhase = "brief";
  plan: DayPlan;
  idx = 0;
  correct = 0;
  mistakes = 0;
  feedback: { ok: boolean; text: string } | null = null;
  report: DayReport | null = null;
  remainingMs = 0;
  totalMs = 0;
  cheated = false;
  hint = false;
  advice = false;
  freeze = false;
  noPenalty = false;
  paused = false;

  private dayStartMoney: number;
  private dayStartScore: number;
  private practice = false;
  private progress: BorderDeskProgress;
  private readonly storage: StorageLike | null;

  constructor(storage: StorageLike | null = defaultStorage()) {
    this.storage = storage;
    this.progress = loadProgress(storage);
    this.day = this.progress.day;
    this.money = this.progress.money;
    this.score = this.progress.score;
    this.best = this.progress.best;
    this.dayStartMoney = this.money;
    this.dayStartScore = this.score;
    this.plan = this.makePlan(this.day);
  }

  get current(): DayApplicant | null {
    return this.plan.apps[this.idx] ?? null;
  }

  get timeSec(): number {
    return Math.max(0, Math.ceil(this.remainingMs / 1000));
  }

  get levelLabel(): string {
    return this.day > CAMPAIGN_LEVELS ? `Endless ${this.day}` : `${this.day}/${CAMPAIGN_LEVELS}`;
  }

  get campaignComplete(): boolean {
    return this.day === CAMPAIGN_LEVELS;
  }

  get progressData(): BorderDeskProgress {
    return this.progress;
  }

  private makePlan(day: number): DayPlan {
    const level: BorderDeskLevel = levelConfig(day);
    const rules = buildRules(level.ruleIds);
    const apps = level.cases.map((entry) => ({
      person: entry.person,
      docs: entry.docs,
      truth: evaluateCase(entry, rules, level.today),
      issue: entry.issue ?? null,
    }));
    return {
      day,
      today: level.today,
      rules,
      apps,
      timeLimit: level.timeLimit,
      pay: level.pay,
      expenses: level.expenses,
    };
  }

  beginDay(): void {
    this.phase = "work";
    this.idx = 0;
    this.correct = 0;
    this.mistakes = 0;
    this.feedback = null;
    this.report = null;
    this.dayStartMoney = this.money;
    this.dayStartScore = this.score;
    this.startApplicant();
  }

  private startApplicant(): void {
    this.remainingMs = this.plan.timeLimit * 1000;
    this.totalMs = this.remainingMs;
  }

  /** Advances the clock; returns true when the applicant timed out. */
  tick(deltaMs: number): boolean {
    if (this.phase !== "work" || this.paused || this.freeze) return false;
    if (this.remainingMs <= 0) return false;
    this.remainingMs = Math.max(0, this.remainingMs - Math.max(0, deltaMs));
    if (this.remainingMs > 0) return false;
    this.decide("timeout");
    return true;
  }

  decide(decision: Decision): DecideOutcome | null {
    if (this.phase !== "work") return null;
    const app = this.current;
    if (!app) return null;

    const bad = app.truth.bad;
    const ok = decision !== "timeout" && (decision === "deny") === bad;
    let text: string;
    if (ok) {
      this.correct += 1;
      this.score += 10 + Math.floor(Math.max(0, this.remainingMs) / 4000);
      text = bad ? `Benar. Ditolak: ${app.truth.reasons.join(", ")}.` : "Benar. Semua dokumen sah.";
    } else {
      this.mistakes += 1;
      if (!this.noPenalty) this.score -= 15;
      text =
        decision === "timeout"
          ? "Waktu habis."
          : bad
            ? `Salah. Seharusnya ditolak: ${app.truth.reasons.join(", ")}.`
            : "Salah. Dokumen sah, seharusnya disetujui.";
    }
    this.feedback = { ok, text };

    this.idx += 1;
    const dayEnded = this.idx >= this.plan.apps.length;
    if (dayEnded) this.endDay();
    else this.startApplicant();

    return { ok, text, dayEnded, gameOver: this.money < 0 };
  }

  private endDay(): void {
    const wage = this.correct * this.plan.pay;
    const penalty = this.noPenalty ? 0 : this.mistakes * MISTAKE_FINE;
    const bonus = this.mistakes === 0 ? PERFECT_BONUS : 0;
    const net = wage - penalty + bonus - this.plan.expenses;
    this.money += net;
    this.report = { wage, penalty, bonus, expenses: this.plan.expenses, net };
    this.remainingMs = 0;

    if (this.money < 0) {
      this.phase = "over";
      if (!this.practice) {
        this.saveBest();
        this.progress = { ...freshProgress(), best: this.best };
        saveProgress(this.storage, this.progress);
      }
      return;
    }

    this.score += 20 * this.day;
    this.phase = "dayEnd";
    if (!this.practice) {
      this.saveBest();
      this.progress = { schema: SCHEMA, day: this.day + 1, money: this.money, score: this.score, best: this.best };
      saveProgress(this.storage, this.progress);
    }
  }

  private saveBest(): void {
    if (this.cheated) return;
    this.best = Math.max(this.best, this.score);
  }

  nextDay(): void {
    if (this.phase !== "dayEnd") return;
    this.day += 1;
    this.plan = this.makePlan(this.day);
    this.phase = "brief";
    this.idx = 0;
    this.correct = 0;
    this.mistakes = 0;
    this.feedback = null;
    this.report = null;
    this.remainingMs = 0;
    this.totalMs = 0;
    this.dayStartMoney = this.money;
    this.dayStartScore = this.score;
    if (!this.practice) {
      this.progress = { schema: SCHEMA, day: this.day, money: this.money, score: this.score, best: this.best };
      saveProgress(this.storage, this.progress);
    }
  }

  /** Loads an arbitrary day for practice; the run never saves progress or bests. */
  cheatGoTo(index: number): void {
    this.day = clampDay(index);
    this.plan = this.makePlan(this.day);
    this.phase = "brief";
    this.idx = 0;
    this.correct = 0;
    this.mistakes = 0;
    this.feedback = null;
    this.report = null;
    this.remainingMs = 0;
    this.totalMs = 0;
    this.dayStartMoney = this.money;
    this.dayStartScore = this.score;
    this.resetCheats();
    this.practice = true;
  }

  /** Restarts the current shift (or begins a new campaign after a game over). */
  restart(): void {
    if (this.phase === "over") {
      this.newShift();
      return;
    }
    this.money = this.dayStartMoney;
    this.score = this.dayStartScore;
    this.plan = this.makePlan(this.day);
    this.phase = "brief";
    this.idx = 0;
    this.correct = 0;
    this.mistakes = 0;
    this.feedback = null;
    this.report = null;
    this.remainingMs = 0;
    this.totalMs = 0;
    this.resetCheats();
  }

  /** Fresh campaign from day 1, keeping the best score. */
  newShift(): void {
    this.day = 1;
    this.money = START_MONEY;
    this.score = 0;
    this.plan = this.makePlan(1);
    this.phase = "brief";
    this.idx = 0;
    this.correct = 0;
    this.mistakes = 0;
    this.feedback = null;
    this.report = null;
    this.remainingMs = 0;
    this.totalMs = 0;
    this.dayStartMoney = this.money;
    this.dayStartScore = this.score;
    this.resetCheats();
    this.practice = false;
    this.progress = { ...freshProgress(), best: this.best };
    saveProgress(this.storage, this.progress);
  }

  /** Pause menu: wipes saved progress and starts a brand-new campaign. */
  newGame(): void {
    this.best = 0;
    this.newShift();
  }

  private resetCheats(): void {
    this.cheated = false;
    this.hint = false;
    this.advice = false;
    this.freeze = false;
    this.noPenalty = false;
  }

  pause(paused: boolean): void {
    this.paused = paused;
  }

  /* --------------------------------- cheats --------------------------------- */

  addTime(): void {
    this.cheated = true;
    if (this.phase !== "work") return;
    this.remainingMs += 15000;
    this.totalMs = Math.max(this.totalMs, this.remainingMs);
  }

  toggleFreeze(): boolean {
    this.cheated = true;
    this.freeze = !this.freeze;
    return this.freeze;
  }

  toggleHint(): boolean {
    this.cheated = true;
    this.hint = !this.hint;
    return this.hint;
  }

  toggleAdvice(): boolean {
    this.cheated = true;
    this.advice = !this.advice;
    return this.advice;
  }

  toggleNoPenalty(): boolean {
    this.cheated = true;
    this.noPenalty = !this.noPenalty;
    return this.noPenalty;
  }

  addMoney(): void {
    this.cheated = true;
    this.money += 100;
  }

  autoDecide(): DecideOutcome | null {
    this.cheated = true;
    const app = this.current;
    if (!app || this.phase !== "work") return null;
    return this.decide(app.truth.bad ? "deny" : "approve");
  }

  skipDay(): void {
    if (this.phase !== "work") return;
    this.cheated = true;
    const remaining = this.plan.apps.length - this.idx;
    this.correct += remaining;
    this.score += remaining * 10;
    this.idx = this.plan.apps.length;
    this.endDay();
  }
}

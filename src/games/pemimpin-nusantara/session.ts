/*
 * Pemimpin Nusantara session: campaign state machine, staff team, citizen
 * reports, budget, promises, scoring and saved progress. Pure TypeScript (no
 * Phaser, no DOM), so the scene and the tests share it.
 */
import {
  BADGES,
  CRISES,
  INSTR,
  MINISTER_POSITIONS,
  NEIGHBORS,
  JANJI,
  NAMES,
  POS,
  REPORTS,
  STAFF,
  START,
  TIER_CFG,
  TIERS,
  allocVec,
  clamp,
  computeApbn,
  diplomacyOutcome,
  domainEffects,
  failIndex,
  failMessage,
  gateMet,
  makeRng,
  pickRng,
  promiseScore,
  promiseShort,
  scorePlayer,
  shuffleRng,
  stepCrisis,
  teamVec,
  visitSites,
  type ActiveCrisis,
  type BuiltLevel,
  type DiplomacyAction,
  type Instruction,
  type PlayerState,
  type StaffMember,
} from "./logic";
import { levelConfig } from "./levels";

export const STORAGE_KEY = "gamespace.v2.pemimpin-nusantara";
const SCHEMA = 2;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface Career {
  tier: number;
  sosial: number;
  jaringan: string[];
  logistik: number;
  prestasi: string[];
  skandal: string[];
  cycle: number;
  badge: string[];
}

export interface Progress {
  schemaVersion: number;
  unlockedLevel: number;
  currentLevel: number;
  lastResult: { levelNum: number; win: boolean; score: number } | null;
}

export interface SaveData {
  schema: number;
  progress: Progress;
  career: Career;
  rank: number;
  best: number;
}

/** Raw save shape, including flat level fields written by older builds or tools. */
type StoredSave = Partial<SaveData> & {
  level?: unknown;
  unlocked?: unknown;
  currentLevel?: unknown;
  unlockedLevel?: unknown;
};

export type Phase = "staff" | "janji" | "budget" | "play" | "end";
export type SubPhase = "event" | "instr";

export interface RoundReport {
  id: string;
  h: string;
  b: string;
  u: number;
  need: string;
  timer: number;
  viral: boolean;
  p: 0 | 1 | 2 | null;
  staff: number | null;
  eta: number | null;
}

export interface OverState {
  win: boolean;
  why: string;
  sc: number;
  levelNum: number;
  nextLevel: number;
}

export interface PresidentialState {
  allocPres: number[];
  subsidy: boolean;
  diplomacy: Record<string, { rel: number; agreement: boolean }>;
  crisis: ActiveCrisis | null;
  visitedSites: string[];
  hiddenFound: boolean;
}

export interface GameState {
  lv: BuiltLevel;
  phase: Phase;
  sub: SubPhase;
  pres: PresidentialState;
  staffOpts: StaffMember[];
  round: number;
  p: PlayerState;
  reports: RoundReport[];
  instr: Instruction | null;
  log: string[];
  over: OverState | null;
  levelNum: number;
  bd: boolean;
}

export interface ChooseOutcome {
  ok: boolean;
  ended: boolean;
}

function defaultCareer(): Career {
  return {
    tier: 0,
    sosial: 0,
    jaringan: [],
    logistik: 60,
    prestasi: [],
    skandal: [],
    cycle: 0,
    badge: [],
  };
}

function defaultProgress(): Progress {
  return { schemaVersion: SCHEMA, unlockedLevel: 1, currentLevel: 1, lastResult: null };
}

function defaultSave(): SaveData {
  return { schema: SCHEMA, progress: defaultProgress(), career: defaultCareer(), rank: 0, best: 0 };
}

function storedLevel(value: unknown): number {
  return clamp(Number(value) || 1, 1, 9999);
}

export function loadSave(storage: StorageLike | null): SaveData {
  const fresh = defaultSave();
  try {
    const raw = JSON.parse(storage?.getItem(STORAGE_KEY) ?? "null") as StoredSave | null;
    if (!raw || raw.schema !== SCHEMA) return fresh;
    const progress = raw.progress && typeof raw.progress === "object" ? raw.progress : null;
    const career = raw.career && typeof raw.career === "object" ? raw.career : fresh.career;
    // Older builds and the audit level override write the level at the top
    // level. Migrate it into progress so the nested resume point stays the
    // single source of truth.
    const flatLevel = storedLevel(raw.currentLevel ?? raw.level ?? raw.unlockedLevel ?? raw.unlocked);
    const flatUnlocked = storedLevel(raw.unlockedLevel ?? raw.unlocked ?? flatLevel);
    const nestedLevel = Number(progress?.currentLevel);
    const nestedUnlocked = Number(progress?.unlockedLevel);
    return {
      schema: SCHEMA,
      progress: {
        schemaVersion: SCHEMA,
        unlockedLevel: clamp(nestedUnlocked > 0 ? nestedUnlocked : flatUnlocked, 1, 9999),
        currentLevel: clamp(nestedLevel > 0 ? nestedLevel : flatLevel, 1, 9999),
        lastResult:
          progress?.lastResult && typeof progress.lastResult === "object" ? progress.lastResult : null,
      },
      career: { ...defaultCareer(), ...career },
      rank: Math.max(0, Number(raw.rank) || 0),
      best: Math.max(0, Number(raw.best) || 0),
    };
  } catch {
    return fresh;
  }
}

export function saveSave(storage: StorageLike | null, save: SaveData): void {
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify(save));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

function defaultStorage(): StorageLike | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export class PemimpinSession {
  levelNum: number;
  save: SaveData;
  state: GameState;

  private readonly storage: StorageLike | null;
  private rng: () => number;
  private reportSeq = 0;
  private savedBest = false;
  private pausedFlag = false;
  private practice = false;

  constructor(storage: StorageLike | null = defaultStorage(), levelNum?: number) {
    this.storage = storage;
    this.save = loadSave(storage);
    this.levelNum = clamp(levelNum ?? this.save.progress.currentLevel ?? 1, 1, 9999);
    this.rng = makeRng(this.levelNum * 88675123);
    this.state = this.newState();
  }

  /* --------------------------------- setup --------------------------------- */

  get level(): BuiltLevel {
    return this.state.lv;
  }

  /** HUD level chip text, always derived from the active level. */
  get levelLabel(): string {
    return `L${this.levelNum}`;
  }

  get over(): OverState | null {
    return this.state.over;
  }

  get paused(): boolean {
    return this.pausedFlag;
  }

  setPaused(paused: boolean): void {
    this.pausedFlag = paused;
  }

  get score(): number {
    return scorePlayer(this.state.p, this.state.lv);
  }

  get missionMet(): number {
    return this.state.lv.missions.filter((m) => (this.state.p.s[m.i] ?? 0) >= m.v).length;
  }

  get promiseMet(): number {
    return (this.state.p.janji ?? []).filter(
      (j) => (this.state.p.s[JANJI[j]?.i ?? 0] ?? 0) >= (this.state.lv.jn[j] ?? 50),
    ).length;
  }

  get scoreText(): string {
    return String(this.score);
  }

  get career(): Career {
    return this.save.career;
  }

  get rank(): number {
    return this.save.rank;
  }

  get best(): number {
    return this.save.best;
  }

  get progress(): Progress {
    return this.save.progress;
  }

  /** Starts (or restarts) a level. */
  newGame(levelNum = this.levelNum, practice = false): void {
    this.levelNum = clamp(levelNum, 1, 9999);
    this.practice = practice;
    // Starting a level makes it the resume point: without this a jump or a
    // replay left save.progress.currentLevel on the previous level.
    if (!practice) {
      this.save.progress.currentLevel = this.levelNum;
    }
    this.rng = makeRng(this.levelNum * 88675123);
    this.reportSeq = 0;
    this.savedBest = false;
    this.state = this.newState();
    if (!practice) this.persist();
  }

  /** Loads any level for practice; results never change saved progress. */
  cheatJump(levelNum: number): void {
    this.newGame(levelNum, true);
  }

  restart(): void {
    this.newGame(this.levelNum);
  }

  /** Pause menu: wipes the saved career and starts over at level 1. */
  resetCampaign(): void {
    this.save = defaultSave();
    this.persist();
    this.newGame(1);
  }

  /** After a win goes to the next level, otherwise retries the same one. */
  continueAfterEnd(): void {
    if (this.state.over?.win) this.newGame(this.levelNum + 1);
    else this.restart();
  }

  private newState(): GameState {
    const lv = levelConfig(this.levelNum);
    const p = this.makePlayer();
    p.s = [...lv.start];

    const rng = makeRng(this.levelNum * 2654435761 + 0x9e3779b9);
    const names = shuffleRng(NAMES, rng);
    const staffOpts: StaffMember[] = STAFF.flatMap((template, i) =>
      [0, 1].map((k) => {
        const slot = i * 2 + k;
        return {
          ty: template.ty,
          d: template.d,
          info: template.info,
          n: names[slot % names.length] ?? `Staf ${slot + 1}`,
          pos:
            lv.tier >= 6
              ? MINISTER_POSITIONS[slot % MINISTER_POSITIONS.length] ?? MINISTER_POSITIONS[0]
              : POS[slot % POS.length] ?? POS[0],
          kom: 3 + pickRng(rng, 7),
          loy:
            template.ty === "Penjilat" ? 8 + pickRng(rng, 3) : 3 + pickRng(rng, 7),
          int:
            template.ty === "Penjilat"
              ? 1 + pickRng(rng, 3)
              : template.ty === "Populis"
                ? 3 + pickRng(rng, 6)
                : 5 + pickRng(rng, 4),
        };
      }),
    );

    const state: GameState = {
      lv,
      phase: "staff",
      sub: "event",
      pres: {
        allocPres: [20, 20, 20, 20, 20],
        subsidy: false,
        diplomacy: Object.fromEntries(NEIGHBORS.map((n) => [n.id, { rel: 50, agreement: false }])),
        crisis: null,
        visitedSites: [],
        hiddenFound: false,
      },
      staffOpts,
      round: 0,
      p,
      reports: [],
      instr: null,
      log: [],
      over: null,
      levelNum: this.levelNum,
      bd: false,
    };
    this.state = state;
    this.log(`Level ${this.levelNum}: ${lv.title}${lv.source === "generator" ? " (Endless)" : ""}.`);
    if (lv.objective) this.log(`Objektif: ${lv.objective}`);
    if (!(TIER_CFG[lv.tier]?.staff ?? 0)) state.phase = "janji";
    if (state.phase !== "staff") this.startRound();
    return state;
  }

  private makePlayer(): PlayerState {
    const c = this.save.career;
    return {
      name: "Kamu",
      s: [...START],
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
      assets: {
        sosial: c.sosial,
        jaringan: [...c.jaringan],
        logistik: c.logistik,
        prestasi: [...c.prestasi],
        skandal: [...c.skandal],
      },
      vehicle: null,
      cawapres: null,
      debt: 0,
      ekonomi: 55,
    };
  }

  /* --------------------------------- rounds -------------------------------- */

  private startRound(): void {
    const state = this.state;
    state.sub = "event";
    const every = Math.max(4, state.lv.instrEvery || 6);
    state.instr =
      state.round % every === every - 1 ? INSTR[(Math.floor(state.round / every) + (state.lv.eventBias || 0)) % INSTR.length] ?? null : null;
    state.p.sidak = 2;
    this.tickReports();
    this.addReport();
  }

  private endRound(): void {
    const state = this.state;
    const q = state.p;
    const pa = teamVec(q);
    const av = allocVec(q.alloc);
    q.s = q.s.map((v, j) =>
      clamp(v - (state.lv.d[j] ?? 0) + (pa[j] ?? 0) + (av[j] ?? 0) - (j === 0 && q.viral ? 3 : 0), 0, 100),
    );
    if (q.viral) q.viral -= 1;
    q.loyal = clamp(q.loyal + Math.round(((q.alloc[3] ?? 25) - 25) / 8), 0, 100);
    q.s[1] = clamp((q.s[1] ?? 0) + Math.round((q.support - 50) / 25), 0, 100);
    if (q.loyal < 35 && state.round % 3 === 0) {
      q.s[0] = clamp((q.s[0] ?? 0) - 2, 0, 100);
      this.log(`Pelayanan ${q.name} melambat (loyalitas rendah).`);
    }
    if (state.lv.tier >= 6) this.presidentialTurn();
    if (this.checkFail()) return;
    state.round += 1;
    if (state.round >= state.lv.gov) this.evaluateTerm();
    else this.startRound();
  }

  private checkFail(): boolean {
    const f = failIndex(this.state.p);
    if (f >= 0) {
      this.mkOver(false, failMessage(this.state.p, f));
      return true;
    }
    return false;
  }

  private evaluateTerm(): void {
    const state = this.state;
    const p = state.p;
    const L = state.lv;
    const missionsOk = L.missions.every((m) => (p.s[m.i] ?? 0) >= m.v);
    const promisesOk = (p.janji ?? []).filter(
      (j) => (p.s[JANJI[j]?.i ?? 0] ?? 0) >= (L.jn[j] ?? 50),
    ).length;
    const gate = gateMet(p, L.tier);
    const win = missionsOk && promisesOk >= 2 && p.s.every((v) => v > 0);
    const why = win
      ? gate
        ? "Masa jabatan sukses. Syarat naik jabatan terpenuhi."
        : "Masa jabatan sukses, tapi syarat naik jabatan belum terpenuhi."
      : `Masa jabatan berakhir: ${
          !missionsOk ? "misi belum tercapai" : promisesOk < 2 ? "janji kampanye banyak yang gagal" : "indikator tidak stabil"
        }.`;
    this.mkOver(win, why);
  }

  private mkOver(win: boolean, why: string): void {
    const state = this.state;
    const p = state.p;
    const levelNum = state.levelNum;
    const sc = scorePlayer(p, state.lv);
    state.over = { win, why, sc, levelNum, nextLevel: win ? levelNum + 1 : levelNum };
    state.phase = "end";

    if (!this.practice) {
      if (win && !this.savedBest) {
        this.savedBest = true;
        this.save.best = Math.max(this.save.best, sc);
      }

      const career = this.save.career;
      if (win && gateMet(p, state.lv.tier)) career.tier = Math.min(TIERS.length - 1, state.lv.tier + 1);
      if (!win) career.cycle += 1;
      career.sosial = p.assets.sosial;
      career.jaringan = [...p.assets.jaringan];
      career.logistik = p.assets.logistik;
      career.prestasi = [...p.assets.prestasi];
      career.skandal = [...p.assets.skandal];
      for (const badge of BADGES) {
        if (badge.c(p, win, state.lv) && !career.badge.includes(badge.id)) career.badge.push(badge.id);
      }

      const progress = this.save.progress;
      if (win) {
        progress.unlockedLevel = Math.max(progress.unlockedLevel || 1, levelNum + 1);
        progress.currentLevel = levelNum + 1;
        progress.lastResult = { levelNum, win: true, score: sc };
      } else {
        progress.currentLevel = levelNum;
        progress.lastResult = { levelNum, win: false, score: sc };
      }
      this.save.rank = Math.max(0, this.save.rank + (win ? 10 : -3));
      this.persist();
    }
  }

  /* ------------------------------ player actions ---------------------------- */

  private log(text: string): void {
    const state = this.state;
    state.log.push(text);
    state.log = state.log.slice(-7);
  }

  /** Appoints a staff candidate during the staff phase. */
  appointStaff(index: number): void {
    const state = this.state;
    const need = TIER_CFG[state.lv.tier]?.staff ?? 0;
    if (state.phase !== "staff" || state.p.staff.length >= need) return;
    const candidate = state.staffOpts[index];
    if (!candidate || state.p.staff.some((g) => g.n === candidate.n)) return;
    state.p.staff.push(candidate);
    this.log(`Kamu mengangkat ${candidate.n} (${candidate.ty}).`);
    if (state.p.staff.length >= need) {
      state.phase = "janji";
      this.log("Pilih 3 janji kampanye.");
    }
  }

  /** Announces the three campaign promises. */
  announcePromises(indices: readonly number[]): void {
    const state = this.state;
    if (state.phase !== "janji" || state.p.janji != null) return;
    if (indices.length !== 3 || new Set(indices).size !== 3) return;
    if (!indices.every((x) => Number.isInteger(x) && x >= 0 && x < JANJI.length)) return;
    state.p.janji = [...indices];
    this.log(`Kamu berjanji: ${indices.map((x) => JANJI[x]?.l ?? "").join(", ")}.`);
    state.phase = "budget";
    state.bd = false;
  }

  /** Locks the musrenbang budget (4 sectors summing to 100). */
  setBudget(values: readonly number[]): void {
    const state = this.state;
    if (state.phase !== "budget" || state.bd) return;
    if (values.length !== 4) return;
    if (!values.every((x) => Number.isInteger(x) && x >= 0)) return;
    if (values.reduce((a, b) => a + b, 0) !== 100) return;
    state.p.alloc = [...values];
    state.bd = true;
    this.log("Kamu menetapkan anggaran.");
    state.phase = "play";
    this.startRound();
  }

  /** Picks an option on the current event or superior instruction. */
  chooseOption(index: number): ChooseOutcome {
    const state = this.state;
    const p = state.p;
    if (state.phase !== "play" || state.over) return { ok: false, ended: false };
    if (state.sub === "instr") {
      const option = state.instr?.o[index];
      if (!option) return { ok: false, ended: false };
      p.s = p.s.map((v, j) => Math.min(100, v + (p.shield && (option.e[j] ?? 0) < 0 ? 0 : (option.e[j] ?? 0))));
      p.support = clamp(p.support + option.sup, 0, 100);
      p.shield = false;
      this.log(`${p.name}: ${option.l} (Dukungan Pusat ${p.support}).`);
      if (this.checkFail()) return { ok: true, ended: true };
      this.endRound();
    } else {
      const option = state.lv.deck[state.round]?.o[index];
      if (!option) return { ok: false, ended: false };
      const e = option.e.map((v) => (p.shield && v < 0 ? 0 : v));
      p.shield = false;
      e[0] = (e[0] ?? 0) + 2; // inisiatif pemain
      if ((e[0] ?? 0) <= -4) {
        p.viral = 2;
        this.log(`#Viral: kebijakan ${p.name} dihujat netizen.`);
      }
      p.s = p.s.map((v, j) => Math.min(100, v + (e[j] ?? 0)));
      this.log(`${p.name}: ${option.l}`);
      if (this.checkFail()) return { ok: true, ended: true };
      if (state.instr) state.sub = "instr";
      else this.endRound();
    }
    return { ok: true, ended: Boolean(state.over) };
  }

  /** Responds to a citizen report: 0 quick action, 1 delegate, 2 ignore. */
  respond(reportId: string, how: 0 | 1 | 2, staffIndex = 0): void {
    const state = this.state;
    const p = state.p;
    if (state.phase !== "play" || state.over) return;
    const report = state.reports.find((r) => r.id === reportId);
    if (!report || report.p != null) return;
    if (how === 0) {
      if (p.sidak < 1 || (p.s[1] ?? 0) <= 5) return;
      p.sidak -= 1;
      report.p = 0;
      report.viral = false;
      p.s[0] = clamp((p.s[0] ?? 0) + 4, 0, 100);
      p.s[2] = clamp((p.s[2] ?? 0) - 3, 0, 100);
      p.s[1] = clamp((p.s[1] ?? 0) - 2, 0, 100);
      this.log(`${p.name} sidak cepat: ${report.h}.`);
    } else if (how === 1) {
      const member = p.staff[staffIndex];
      if (!member) return;
      report.p = 1;
      report.staff = staffIndex;
      report.eta = 2 + pickRng(this.rng, 3);
      p.s[0] = clamp((p.s[0] ?? 0) - 1, 0, 100);
      this.log(`${p.name} mendisposisikan ${report.h} ke ${member.n}.`);
    } else {
      report.p = 2;
      this.log(`${p.name} mengabaikan ${report.h}.`);
    }
    this.checkFail();
  }

  /** Swaps the post of two staff members. */
  mutateStaff(index: number): void {
    const state = this.state;
    if (state.phase !== "play" || state.p.staff.length < 2) return;
    if (!(index >= 0 && index < state.p.staff.length)) return;
    const j = (index + 1) % state.p.staff.length;
    const a = state.p.staff[index];
    const b = state.p.staff[j];
    if (!a || !b) return;
    const tmp = a.pos;
    a.pos = b.pos;
    b.pos = tmp;
    this.log(`${state.p.name} memutasi ${a.n} dan ${b.n}.`);
  }

  /** Field inspection: resolves the first open report. */
  fieldInspection(): void {
    const report = this.state.reports.find((r) => r.p == null);
    if (!report) return;
    this.respond(report.id, 0);
  }

  /* --------------------------- presidential tier ---------------------------- */

  private presidentialTurn(): void {
    const state = this.state;
    const p = state.p;
    const pres = state.pres;
    const ekonomi = p.ekonomi ?? 55;
    const apbn = computeApbn(ekonomi, pres.subsidy);
    p.s[1] = clamp((p.s[1] ?? 0) + Math.round((apbn.revenue - apbn.spending) / 6), 0, 100);
    p.debt = Math.max(0, p.debt + (apbn.deficit > 0 ? apbn.deficit : Math.round(apbn.deficit / 2)));
    const dom = domainEffects(pres.allocPres);
    p.s = p.s.map((v, j) => clamp(v + (dom.indicators[j] ?? 0), 0, 100));
    p.ekonomi = clamp(ekonomi + dom.ekonomi, 0, 100);
    for (const n of NEIGHBORS) {
      const d = pres.diplomacy[n.id];
      if (d) d.rel = clamp(d.rel + (d.rel < 50 ? 1 : d.rel > 50 ? -1 : 0), 0, 100);
    }
    if (pres.crisis) {
      const template = CRISES.find((c) => c.id === pres.crisis!.id);
      const outcome = stepCrisis(pres.crisis, pres.allocPres, template?.reliefDomain ?? 0);
      p.s = p.s.map((v, j) => clamp(v + (outcome.effects[j] ?? 0), 0, 100));
      p.ekonomi = clamp((p.ekonomi ?? 55) + outcome.ekonomiDelta, 0, 100);
      pres.crisis = outcome.crisis;
      if (outcome.resolved) p.s[0] = clamp((p.s[0] ?? 0) + 4, 0, 100);
      this.log(outcome.text);
    } else if (state.round > 0 && state.round % 7 === 3) {
      const template = CRISES[state.round % CRISES.length] ?? CRISES[0]!;
      pres.crisis = { id: template.id, name: template.name, severity: template.severity, turnsLeft: 3 };
      this.log(`Krisis baru: ${template.name}. Alokasi domain terkait akan membantunya mereda.`);
    }
    this.log(
      `APBN: pendapatan ${apbn.revenue}, belanja ${apbn.spending}, utang ${p.debt}. Ekonomi ${p.ekonomi ?? 55}${pres.subsidy ? " (subsidi aktif)" : ""}.`,
    );
  }

  setPresidentialBudget(values: readonly number[]): boolean {
    const state = this.state;
    if (state.phase !== "play" || state.over || state.lv.tier < 6) return false;
    if (values.length !== 5 || !values.every((x) => Number.isInteger(x) && x >= 0)) return false;
    if (values.reduce((a, b) => a + b, 0) !== 100) return false;
    state.pres.allocPres = [...values];
    this.log("APBN Presiden ditetapkan: " + values.join("/") + ".");
    return true;
  }

  toggleSubsidy(): void {
    const state = this.state;
    if (state.phase !== "play" || state.lv.tier < 6) return;
    state.pres.subsidy = !state.pres.subsidy;
    this.log(state.pres.subsidy ? "Subsidi diaktifkan (+belanja, +kesejahteraan)." : "Subsidi dicabut (belanja turun).");
    if (state.pres.subsidy) state.p.s[3] = clamp((state.p.s[3] ?? 0) + 3, 0, 100);
  }

  diplomacyAction(neighborId: string, action: DiplomacyAction): boolean {
    const state = this.state;
    const p = state.p;
    if (state.phase !== "play" || state.over || state.lv.tier < 6) return false;
    const entry = state.pres.diplomacy[neighborId];
    const neighbor = NEIGHBORS.find((n) => n.id === neighborId);
    if (!entry || !neighbor) return false;
    const outcome = diplomacyOutcome(action, entry.rel);
    entry.rel = clamp(entry.rel + outcome.relDelta, 0, 100);
    if (outcome.agreement !== undefined) entry.agreement = outcome.agreement;
    p.s = p.s.map((v, j) => clamp(v + (outcome.effects[j] ?? 0), 0, 100));
    p.ekonomi = clamp((p.ekonomi ?? 55) + outcome.ekonomiDelta, 0, 100);
    this.log(`${neighbor.name}: ${outcome.text}`);
    this.checkFail();
    return true;
  }

  /** President's field visit to a map site; consumes one sidak action. */
  visitField(siteId: string): boolean {
    const state = this.state;
    const p = state.p;
    if (state.phase !== "play" || state.over || state.lv.tier < 6) return false;
    if (state.pres.visitedSites.includes(siteId)) return false;
    const site = visitSites(state.pres.allocPres, state.pres.crisis?.id ?? null).find((s) => s.id === siteId);
    if (!site) return false;
    if (p.sidak < 1) {
      this.log("Sidak habis untuk giliran ini.");
      return false;
    }
    p.sidak -= 1;
    state.pres.visitedSites.push(siteId);
    if (site.kind === "project") {
      p.s[0] = clamp((p.s[0] ?? 0) + 4, 0, 100);
      p.s[2] = clamp((p.s[2] ?? 0) + 2, 0, 100);
      p.s[3] = clamp((p.s[3] ?? 0) + 3, 0, 100);
      this.log(`Meresmikan ${site.name}. Warga menyambut baik.`);
    } else if (site.kind === "citizen") {
      p.s[0] = clamp((p.s[0] ?? 0) + 3, 0, 100);
      p.s[3] = clamp((p.s[3] ?? 0) + 2, 0, 100);
      this.log(`Mendengar warga di ${site.name}.`);
    } else if (site.kind === "hidden") {
      state.pres.hiddenFound = true;
      p.s[0] = clamp((p.s[0] ?? 0) + 2, 0, 100);
      p.s[2] = clamp((p.s[2] ?? 0) + 1, 0, 100);
      this.addReport();
      this.log("Masalah tersembunyi ditemukan di lapangan (tidak ada di laporan awal).");
    } else {
      p.s[2] = clamp((p.s[2] ?? 0) + 4, 0, 100);
      p.s[0] = clamp((p.s[0] ?? 0) + 3, 0, 100);
      this.log(`Menangani langsung lokasi krisis: ${site.name}.`);
    }
    this.checkFail();
    return true;
  }

  /* -------------------------------- reports -------------------------------- */

  private addReport(): void {
    const state = this.state;
    if (state.reports.length >= 3) state.reports.shift();
    const report = this.pickReport();
    state.reports.push(report);
    this.log(`Laporan warga: ${report.h}`);
  }

  private pickReport(): RoundReport {
    const state = this.state;
    const tier = state.lv.tier;
    const reg = state.lv.regIndex;
    const pool = REPORTS.filter((r) => tier >= r.min && tier <= r.max && (r.reg < 0 || r.reg === reg));
    const template = pool.length
      ? pool[pickRng(this.rng, pool.length)]
      : { h: "Keluhan warga meningkat", b: "Warga mengadu lewat grup RT dan media sosial.", u: 2, min: 0, max: 6, reg: -1 };
    const picked = template ?? { h: "Keluhan warga meningkat", b: "Warga mengadu lewat grup RT dan media sosial.", u: 2, min: 0, max: 6, reg: -1 };
    return {
      id: `r${this.reportSeq++}`,
      h: picked.h,
      b: picked.b,
      u: clamp(picked.u + (this.rng() < 0.25 ? 1 : 0), 1, 3),
      need: POS[pickRng(this.rng, POS.length)] ?? POS[0],
      timer: 3,
      viral: false,
      p: null,
      staff: null,
      eta: null,
    };
  }

  private tickReports(): void {
    const q = this.state.p;
    for (const report of this.state.reports) {
      if (report.p == null && !report.viral) {
        report.timer -= 1;
        if (report.timer <= 0) {
          report.viral = true;
          q.s[0] = clamp((q.s[0] ?? 0) - 6, 0, 100);
          this.log(`#ViralDiMedsos: ${report.h} (−6 Per).`);
        }
      }
      if (report.p === 1 && report.eta != null && report.eta > 0) {
        report.eta -= 1;
        if (report.eta === 0) this.finishDispose(report);
      }
    }
  }

  private finishDispose(report: RoundReport): void {
    const q = this.state.p;
    const member = report.staff == null ? undefined : q.staff[report.staff];
    const good = member && member.pos === report.need && member.kom >= report.u + 2 && member.int >= 5;
    if (good) {
      q.s[0] = clamp((q.s[0] ?? 0) + 3, 0, 100);
      q.s[3] = clamp((q.s[3] ?? 0) + 2, 0, 100);
      q.assets.sosial += 1;
      this.log(`${q.name}: ${report.h} selesai rapi oleh ${member.n}.`);
    } else if (member && (member.ty === "Penjilat" || member.int < 4)) {
      q.s[1] = clamp((q.s[1] ?? 0) - 6, 0, 100);
      q.s[4] = clamp((q.s[4] ?? 0) - 5, 0, 100);
      q.assets.skandal.push(report.h);
      this.log(`Penyelewengan dana! ${member.n} menyalahi disposisi ${q.name}.`);
    } else {
      q.s[0] = clamp((q.s[0] ?? 0) + 1, 0, 100);
      this.log(`${q.name}: ${report.h} selesai, tapi kurang rapi.`);
    }
    q.s = q.s.map((v) => clamp(v, 0, 100));
  }

  /* --------------------------------- cheats -------------------------------- */

  boostCheat(): void {
    this.state.p.s = this.state.p.s.map((v) => Math.min(100, v + 20));
    this.state.p.cheat = true;
    this.log(`${this.state.p.name} memakai cheat.`);
  }

  moneyCheat(): void {
    this.state.p.assets.logistik += 30;
    this.state.p.cheat = true;
    this.log(`${this.state.p.name} memakai cheat.`);
  }

  shieldCheat(): void {
    this.state.p.shield = true;
    this.state.p.cheat = true;
    this.log(`${this.state.p.name} memakai cheat.`);
  }

  /** Deterministic "best option" index used by the hint cheat. */
  hintIndex(): number {
    const state = this.state;
    if (state.phase !== "play") return -1;
    const options = state.sub === "instr" ? state.instr?.o ?? [] : state.lv.deck[state.round]?.o ?? [];
    let best = -1;
    let bestScore = -Infinity;
    options.forEach((option, index) => {
      const next = state.p.s.map((v, i) =>
        Math.min(100, v + (state.p.shield && (option.e[i] ?? 0) < 0 ? 0 : (option.e[i] ?? 0)) + (i === 0 ? 2 : 0)),
      );
      const sc = next.reduce((a, v) => a + v - (v < 30 ? (30 - v) * 3 : 0), 0) - (next.some((v) => v <= 4) ? 500 : 0);
      if (sc > bestScore) {
        bestScore = sc;
        best = index;
      }
    });
    return best;
  }

  /* --------------------------------- helpers -------------------------------- */

  get promiseText(): string {
    return promiseShort(this.state.p, this.state.lv);
  }

  get promisePoints(): number {
    return promiseScore(this.state.p, this.state.lv);
  }

  get teamEffect(): string {
    return teamVec(this.state.p).join(",");
  }

  private persist(): void {
    saveSave(this.storage, this.save);
  }
}

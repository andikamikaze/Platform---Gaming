/*
 * WNI Simulator life session: one persistent life from birth (Bab 0)
 * through adult selected days (Bab 1-6 jobs) to death and Life Report.
 * Autosaves after every selected day/milestone so a run can resume.
 */
import { ADULT_JOBS, type AdultJob } from "./adult";
import { BAB0_SUBPHASES } from "./bab0";
import {
  applyEffects,
  buildLifeReport,
  clampStat,
  freshStats,
  lifespanFor,
  type Gender,
  type LifeReport,
  type LifeStats,
} from "./logic";

const STORAGE_KEY = "gamespace.v2.wni-simulator";
const SCHEMA = 1;
const SUBPHASE_START_AGES = [0, 1, 6, 13, 16, 19] as const;

const TRANSPORT_JOBS = new Set(["ojol", "kurir", "taxi", "travel", "bis", "truk", "angkot", "ambulans", "pemadam"]);
const CULINARY_OWNER_JOBS = new Set(["warteg", "bakso", "angkringan", "warkop"]);
const BUSINESS_OWNER_JOBS = new Set(["resto", "minimarket", "laundry", "warnet", "bengkel", "spbu"]);
const LICENSED_JOBS = new Set(["dokter", "polisi", "hakim", "tni", "pilot", "masinis", "nahkoda"]);
const HOUSING_COSTS = [0, 150000, 400000] as const;
const HOUSING_RENT = [20000, 35000, 60000] as const;

export type LifePhase = "create" | "bab0" | "adult" | "dead";

export interface LifeSave {
  schema: number;
  gender: Gender;
  stats: LifeStats;
  money: number;
  phase: LifePhase;
  subphaseIndex: number;
  selectedDays: number;
  requiredDone: string[];
  ageYears: number;
  adultDays: number;
  babUnlocked: number;
  housingTier: number;
  debt: number;
  wanted: number;
  vehicleCondition: number;
  supplies: number;
  stock: number;
  salesCount: number;
  harvests: number;
  farmStage: number;
  servedToday: boolean;
  civic: { kk: boolean; sim: boolean; bpjs: boolean; pajak: boolean; ktp: boolean };
  jobRun: { jobId: string; step: number } | null;
  jobsDone: Record<string, number>;
  journal: string[];
  achievements: number;
  adminDone: number;
  lawRecord: number;
  lifespan: number;
  bestScore: number;
  bestGrade: string;
  report: LifeReport | null;
  notice: string;
}

export interface WniEvents {
  onHud?: () => void;
  onResult?: (report: LifeReport) => void;
}

function adultDefaults() {
  return {
    babUnlocked: 1,
    housingTier: 0,
    debt: 0,
    wanted: 0,
    vehicleCondition: 100,
    supplies: 0,
    stock: 0,
    salesCount: 0,
    harvests: 0,
    farmStage: 0,
    servedToday: false,
    civic: { kk: false, sim: false, bpjs: false, pajak: false, ktp: false },
    jobRun: null,
  };
}

function freshLife(gender: Gender): LifeSave {
  const stats = freshStats();
  return {
    schema: SCHEMA,
    gender,
    stats,
    money: 0,
    phase: "bab0",
    subphaseIndex: 0,
    selectedDays: 0,
    requiredDone: [],
    ageYears: 0,
    adultDays: 0,
    ...adultDefaults(),
    jobsDone: {},
    journal: ["Lahir di kelurahan fiktif. Akta kelahiran menyusul."],
    achievements: 0,
    adminDone: 0,
    lawRecord: 0,
    lifespan: lifespanFor(gender, stats.health),
    bestScore: 0,
    bestGrade: "",
    report: null,
    notice: "Kamu bayi baru lahir. Pilih kebutuhan pertamamu: 1 Menyusu, 2 Tidur, 3 Popok, 4 Posyandu, 5 Bonding, 6 Akta.",
  };
}

function emptySave(): LifeSave {
  return {
    schema: SCHEMA,
    gender: "P",
    stats: freshStats(),
    money: 0,
    phase: "create",
    subphaseIndex: 0,
    selectedDays: 0,
    requiredDone: [],
    ageYears: 0,
    adultDays: 0,
    ...adultDefaults(),
    jobsDone: {},
    journal: [],
    achievements: 0,
    adminDone: 0,
    lawRecord: 0,
    lifespan: 80,
    bestScore: 0,
    bestGrade: "",
    report: null,
    notice: "Pilih gender untuk memulai kehidupan.",
  };
}

export class WniSession {
  life: LifeSave;

  private readonly events: WniEvents;
  private readonly storage: StorageLike | null;

  constructor(events: WniEvents = {}, storage: StorageLike | null = defaultStorage()) {
    this.events = events;
    this.storage = storage;
    this.life = this.load() ?? emptySave();
  }

  get phase(): LifePhase {
    return this.life.phase;
  }

  get report(): LifeReport | null {
    return this.life.report;
  }

  get bestScore(): number {
    return this.life.bestScore;
  }

  startLife(gender: Gender): void {
    const priorBest = this.life.bestScore;
    const priorGrade = this.life.bestGrade;
    this.life = freshLife(gender);
    this.life.bestScore = priorBest;
    this.life.bestGrade = priorGrade;
    this.persist();
    this.events.onHud?.();
  }

  restartToCreate(): void {
    const best = this.life.bestScore;
    const grade = this.life.bestGrade;
    this.life = emptySave();
    this.life.bestScore = best;
    this.life.bestGrade = grade;
    this.persist();
    this.events.onHud?.();
  }

  /** Pause menu: wipes the saved life and starts over from the create screen. */
  newGame(): void {
    this.life = emptySave();
    this.persist();
    this.events.onHud?.();
  }

  private persist(): void {
    try {
      this.storage?.setItem(STORAGE_KEY, JSON.stringify(this.life));
    } catch {
      /* session-only */
    }
  }

  private load(): LifeSave | null {
    try {
      const raw = JSON.parse(this.storage?.getItem(STORAGE_KEY) ?? "null") as LifeSave | null;
      if (raw && raw.schema === SCHEMA && raw.stats) {
        const base = emptySave();
        return { ...base, ...raw, civic: { ...base.civic, ...(raw.civic ?? {}) } };
      }
    } catch {
      /* fresh */
    }
    return null;
  }

  /* --------------------------------- Bab 0 --------------------------------- */

  get subphase() {
    return BAB0_SUBPHASES[this.life.subphaseIndex] ?? BAB0_SUBPHASES[0]!;
  }

  performBab0Action(actionId: string): boolean {
    const life = this.life;
    if (life.phase !== "bab0") return false;
    const action = this.subphase.actions.find((a) => a.id === actionId);
    if (!action) return false;
    applyEffects(life.stats, action.effects);
    if (action.money) life.money = Math.max(0, life.money + action.money);
    if (action.required && !life.requiredDone.includes(action.id)) life.requiredDone.push(action.id);
    if (action.id === "akta" || action.id === "ktp") life.adminDone += 1;
    if (action.id === "sim") life.civic.sim = true;
    if (action.id === "ktp") life.civic.ktp = true;
    life.selectedDays += 1;
    life.notice = `${action.label} — hari terpilih di ${this.subphase.name}.`;
    this.journalPush(`${this.subphase.ageLabel}: ${action.label}`);

    const requiredAll = this.subphase.actions.filter((a) => a.required).every((a) => life.requiredDone.includes(a.id));
    if (life.selectedDays >= this.subphase.daysNeeded && requiredAll) this.advanceSubphase();
    this.persist();
    this.events.onHud?.();
    return true;
  }

  private advanceSubphase(): void {
    const life = this.life;
    life.achievements += 1;
    if (life.subphaseIndex >= BAB0_SUBPHASES.length - 1) {
      life.phase = "adult";
      life.ageYears = 26;
      life.notice = "Usia 26: kehidupan dewasa dimulai (Bab 1). Pilih pekerjaan/usaha harianmu.";
      this.journalPush("Masuk dewasa awal (26 tahun)");
    } else {
      life.subphaseIndex += 1;
      life.ageYears = SUBPHASE_START_AGES[life.subphaseIndex] ?? life.ageYears;
      life.selectedDays = 0;
      life.requiredDone = [];
      life.notice = `Milestone tercapai. Kini: ${this.subphase.name} (${this.subphase.ageLabel}).`;
      this.journalPush(`Masuk fase ${this.subphase.name}`);
    }
  }

  /* --------------------------------- adult --------------------------------- */

  jobById(id: string): AdultJob | undefined {
    return ADULT_JOBS.find((job) => job.id === id);
  }

  private spendAdultDay(): void {
    const life = this.life;
    const rent = HOUSING_RENT[life.housingTier] ?? HOUSING_RENT[0];
    const living = rent + 20000; // sewa + makan/transport harian
    life.money -= living;
    if (life.money < 0) {
      life.debt += -life.money;
      life.money = 0;
    }
    // Repay debt from any positive balance, then charge daily interest.
    if (life.money > 0 && life.debt > 0) {
      const repay = Math.min(life.money, life.debt);
      life.money -= repay;
      life.debt -= repay;
    }
    if (life.debt > 0) life.debt += Math.round(life.debt * 0.05);
    life.wanted = Math.max(0, life.wanted - 8);
    life.servedToday = false;
    life.adultDays += 1;
  }

  private jobsInBab(bab: number): number {
    return ADULT_JOBS.filter((j) => j.bab === bab).reduce((sum, j) => sum + (this.life.jobsDone[j.id] ?? 0), 0);
  }

  private civicCount(): number {
    const c = this.life.civic;
    return [c.kk, c.sim, c.bpjs, c.pajak, c.ktp].filter(Boolean).length;
  }

  private maybeUnlockNextBab(): void {
    const life = this.life;
    const goals: Record<number, boolean> = {
      1: life.adultDays >= 7 && life.housingTier >= 1 && life.debt === 0,
      2: this.jobsInBab(2) >= 6 && life.vehicleCondition > 20,
      3: life.salesCount >= 8 && life.stats.reputation >= 55,
      4: this.jobsInBab(4) >= 6 && life.money >= 500000,
      5: life.harvests >= 3,
    };
    const goal = goals[life.babUnlocked];
    if (goal && life.babUnlocked < 6) {
      life.babUnlocked += 1;
      life.achievements += 1;
      life.notice = `Bab ${life.babUnlocked} terbuka: ${["", "", "Kerja Bergerak", "Dagang Kuliner Kecil", "Usaha, Ritel & Jasa", "Produsen", "Warga Seutuhnya"][life.babUnlocked]}.`;
      this.journalPush(`Bab ${life.babUnlocked} terbuka`);
    }
  }

  performJob(jobId: string): boolean {
    const life = this.life;
    if (life.phase !== "adult") return false;
    const job = this.jobById(jobId);
    if (!job) return false;
    const fail = (msg: string) => {
      life.notice = msg;
      this.persist();
      this.events.onHud?.();
      return false;
    };
    if (job.bab > life.babUnlocked) return fail(`Bab ${job.bab} belum terbuka. Selesaikan gate Bab ${life.babUnlocked} dulu.`);
    if (LICENSED_JOBS.has(job.id) && this.civicCount() < 3) return fail("Karier berlisensi butuh minimal 3 dokumen (SIM/KTP/KK/BPJS/Pajak). Urus di Bab 6 dulu.");
    if (TRANSPORT_JOBS.has(job.id) && life.vehicleCondition < 25) return fail("Kendaraan rusak berat. Servis dulu di Bab 2.");
    if (CULINARY_OWNER_JOBS.has(job.id) && life.supplies < 1) return fail("Bahan habis. Beli Bahan dulu (panel Bab 3).");
    if (BUSINESS_OWNER_JOBS.has(job.id) && life.stock < 1) return fail("Stok habis. Restok dulu (panel Bab 4).");

    // Multi-step shift: each call advances one labelled step of this job.
    const steps = job.steps;
    const stepCost = Math.max(1, Math.ceil(job.energyCost / steps.length));
    if (life.stats.energy < stepCost) return fail("Terlalu lelah untuk tahap ini. Istirahat dulu (tombol Istirahat).");
    if (!life.jobRun || life.jobRun.jobId !== jobId) life.jobRun = { jobId, step: 0 };
    const stepIndex = life.jobRun.step;
    const isFinal = stepIndex >= steps.length - 1;
    life.stats.energy = clampStat(life.stats.energy - stepCost);
    if (job.id === "maling") life.wanted = Math.min(100, life.wanted + 5);

    if (!isFinal) {
      life.jobRun.step = stepIndex + 1;
      life.money += 0;
      life.notice = `${job.name} — tahap ${stepIndex + 2}/${steps.length}: ${steps[stepIndex + 1]} (selesai: ${steps[stepIndex]}). Klik pekerjaan yang sama untuk lanjut.`;
      this.persist();
      this.events.onHud?.();
      return true;
    }

    const firstTime = !life.jobsDone[jobId];
    const span = Math.max(1, job.payMax - job.payMin);
    let pay = job.payMin + ((life.adultDays * 37 + jobId.length * 13 + job.payMin) % span);
    if (TRANSPORT_JOBS.has(job.id) && life.vehicleCondition < 50) pay = Math.round(pay * 0.7);
    life.money += pay;
    applyEffects(life.stats, { stress: job.stressAdd, health: job.healthAdd, reputation: job.repAdd });
    life.jobsDone[jobId] = (life.jobsDone[jobId] ?? 0) + 1;
    if (firstTime) life.achievements += 1;
    if (CULINARY_OWNER_JOBS.has(job.id)) life.supplies = Math.max(0, life.supplies - 1);
    if (BUSINESS_OWNER_JOBS.has(job.id)) life.stock = Math.max(0, life.stock - 1);
    if (TRANSPORT_JOBS.has(job.id)) life.vehicleCondition = Math.max(0, life.vehicleCondition - Math.round(job.energyCost / 2));
    if (job.id === "maling") life.lawRecord = Math.min(100, life.lawRecord + 8);
    if (job.id === "warga-admin") life.adminDone += 1;
    if ((job.id === "petani" || job.id === "pekebun" || job.id === "peternak" || job.id === "nelayan" || job.id === "penambang") && life.farmStage > 0) {
      life.farmStage = Math.min(3, life.farmStage + 1);
    }
    life.jobRun = null;
    const beforeNotice = `${job.name} selesai (${steps[stepIndex]}): dibayar Rp${pay.toLocaleString("id-ID")}.`;
    this.spendAdultDay();
    life.notice = `${beforeNotice} Biaya hidup hari ini terpotong.`;
    this.maybeUnlockNextBab();
    this.persist();
    this.events.onHud?.();
    return true;
  }

  restDay(): void {
    const life = this.life;
    if (life.phase !== "adult") return;
    life.jobRun = null;
    applyEffects(life.stats, { energy: 28, stress: -8, health: 2, happiness: 3 });
    this.spendAdultDay();
    life.notice = "Istirahat sehari: energi pulih, stres turun, biaya hidup tetap jalan.";
    this.maybeUnlockNextBab();
    this.persist();
    this.events.onHud?.();
  }

  /* ----------------------------- bab utilities ----------------------------- */

  upgradeHousing(): boolean {
    const life = this.life;
    if (life.phase !== "adult" || life.housingTier >= 2) return false;
    const cost = HOUSING_COSTS[life.housingTier + 1] ?? 0;
    if (life.money < cost) {
      life.notice = `Kos layak butuh Rp${cost.toLocaleString("id-ID")}.`;
      this.persist();
      this.events.onHud?.();
      return false;
    }
    life.money -= cost;
    life.housingTier += 1;
    applyEffects(life.stats, { happiness: 4, stress: -3, health: 2 });
    life.notice = life.housingTier === 1 ? "Pindah ke kos layak. Bab 1 gate: bertahan 7 hari dengan hunian ini." : "Pindah ke kontrakan nyaman.";
    this.maybeUnlockNextBab();
    this.persist();
    this.events.onHud?.();
    return true;
  }

  serviceVehicle(): boolean {
    const life = this.life;
    if (life.phase !== "adult" || life.babUnlocked < 2) return false;
    const cost = 120000;
    if (life.money < cost) {
      life.notice = "Uang servis tidak cukup (Rp120.000).";
      this.persist();
      this.events.onHud?.();
      return false;
    }
    life.money -= cost;
    life.vehicleCondition = 100;
    life.notice = "Kendaraan diservis di Bengkel. Kondisi kembali 100.";
    this.persist();
    this.events.onHud?.();
    return true;
  }

  buySupplies(kind: "culinary" | "business"): boolean {
    const life = this.life;
    if (life.phase !== "adult") return false;
    if (kind === "culinary" && life.babUnlocked < 3) return false;
    if (kind === "business" && life.babUnlocked < 4) return false;
    const cost = kind === "culinary" ? 80000 : 120000;
    if (life.money < cost) {
      life.notice = `Uang tidak cukup untuk ${kind === "culinary" ? "bahan" : "restok"} (Rp${cost.toLocaleString("id-ID")}).`;
      this.persist();
      this.events.onHud?.();
      return false;
    }
    life.money -= cost;
    if (kind === "culinary") life.supplies += 5;
    else life.stock += 5;
    applyEffects(life.stats, { energy: -3 });
    life.notice = kind === "culinary" ? "Bahan kuliner dibeli (+5 persediaan)." : "Stok usaha diisi (+5).";
    this.persist();
    this.events.onHud?.();
    return true;
  }

  cookServe(): boolean {
    const life = this.life;
    if (life.phase !== "adult" || life.babUnlocked < 3) return false;
    if (life.servedToday) {
      life.notice = "Sudah melayani hari ini. Besok lagi.";
      this.persist();
      this.events.onHud?.();
      return false;
    }
    if (life.supplies < 2) {
      life.notice = "Bahan kurang. Beli Bahan dulu.";
      this.persist();
      this.events.onHud?.();
      return false;
    }
    life.supplies -= 2;
    life.salesCount += 2;
    life.money += 180000;
    life.servedToday = true;
    applyEffects(life.stats, { energy: -8, stress: 3, reputation: 2 });
    life.notice = "Masak & sajikan: persediaan habis 2 porsi, laku terjual.";
    this.maybeUnlockNextBab();
    this.persist();
    this.events.onHud?.();
    return true;
  }

  serveCustomers(): boolean {
    const life = this.life;
    if (life.phase !== "adult" || life.babUnlocked < 4) return false;
    if (life.servedToday) {
      life.notice = "Sudah melayani hari ini. Besok lagi.";
      this.persist();
      this.events.onHud?.();
      return false;
    }
    if (life.stock < 2) {
      life.notice = "Stok kurang. Restok dulu.";
      this.persist();
      this.events.onHud?.();
      return false;
    }
    life.stock -= 2;
    life.salesCount += 2;
    life.money += 240000;
    life.servedToday = true;
    applyEffects(life.stats, { energy: -7, stress: 3, reputation: 2 });
    life.notice = "Layani pelanggan: stok habis 2, penjualan masuk.";
    this.maybeUnlockNextBab();
    this.persist();
    this.events.onHud?.();
    return true;
  }

  farmCycle(): boolean {
    const life = this.life;
    if (life.phase !== "adult" || life.babUnlocked < 5) return false;
    if (life.farmStage === 0) {
      if (life.money < 100000) {
        life.notice = "Bibit & lahan awal butuh Rp100.000.";
        this.persist();
        this.events.onHud?.();
        return false;
      }
      life.money -= 100000;
      life.farmStage = 1;
      applyEffects(life.stats, { energy: -8 });
      life.notice = "Musim ditanam. Rawat di giliran berikutnya.";
    } else if (life.farmStage === 1) {
      life.farmStage = 2;
      applyEffects(life.stats, { energy: -8, discipline: 2 });
      life.notice = "Tanaman dirawat (air, pupuk, hama).";
    } else if (life.farmStage === 2) {
      life.farmStage = 3;
      applyEffects(life.stats, { energy: -6, discipline: 2 });
      life.notice = "Tanaman hampir siap panen.";
    } else {
      life.harvests += 1;
      life.supplies += 6;
      life.stock += 4;
      life.money += 250000;
      life.farmStage = 0;
      applyEffects(life.stats, { health: 3, happiness: 4, energy: -8 });
      life.achievements += 1;
      life.notice = "Panen! Hasil masuk persediaan kuliner, stok usaha, dan kas.";
      this.journalPush("Panen produsen");
    }
    this.maybeUnlockNextBab();
    this.persist();
    this.events.onHud?.();
    return true;
  }

  adminAction(doc: "kk" | "bpjs" | "pajak" | "sim"): boolean {
    const life = this.life;
    if (life.phase !== "adult" || life.babUnlocked < 6) return false;
    if (life.civic[doc]) return false;
    const cost = 150000;
    if (life.money < cost) {
      life.notice = `Urus ${doc.toUpperCase()} butuh Rp${cost.toLocaleString("id-ID")}.`;
      this.persist();
      this.events.onHud?.();
      return false;
    }
    life.money -= cost;
    life.civic[doc] = true;
    life.adminDone += 1;
    applyEffects(life.stats, { energy: -6, stress: 3, discipline: 2 });
    life.notice = `Dokumen ${doc.toUpperCase()} terbit. Kewargaan +1.`;
    this.maybeUnlockNextBab();
    this.persist();
    this.events.onHud?.();
    return true;
  }

  advanceYear(): void {
    const life = this.life;
    if (life.phase !== "adult") return;
    life.jobRun = null;
    life.ageYears += 1;
    if (life.ageYears >= 60) applyEffects(life.stats, { health: -2 });
    if (life.stats.stress > 70) applyEffects(life.stats, { health: -2 });
    if (life.ageYears % 10 === 0) life.achievements += 1;
    life.notice = `Tahun baru: usia ${life.ageYears}. Kesehatan ${life.stats.health}, stres ${life.stats.stress}.`;
    this.journalPush(`Usia ${life.ageYears}`);
    if (life.ageYears >= life.lifespan) {
      this.die();
      return;
    }
    this.persist();
    this.events.onHud?.();
  }

  private die(): void {
    const life = this.life;
    life.phase = "dead";
    const distinctJobs = Object.keys(life.jobsDone).length;
    const jobsDone = Object.values(life.jobsDone).reduce((a, b) => a + b, 0);
    life.report = buildLifeReport({
      stats: life.stats,
      money: life.money,
      jobsDone,
      distinctJobs,
      relationships: Math.min(20, distinctJobs + life.achievements),
      achievements: life.achievements,
      journalCount: life.journal.length,
      adminDone: life.adminDone,
      lawRecord: life.lawRecord,
    });
    if (life.report.score > life.bestScore) {
      life.bestScore = life.report.score;
      life.bestGrade = life.report.grade;
    }
    life.notice = `Meninggal pada usia ${life.ageYears}. Life Grade ${life.report.grade} (${life.report.gradeTitle}).`;
    this.persist();
    this.events.onResult?.(life.report);
    this.events.onHud?.();
  }

  private journalPush(text: string): void {
    this.life.journal.push(text);
    if (this.life.journal.length > 400) this.life.journal = this.life.journal.slice(-400);
  }
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function defaultStorage(): StorageLike | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

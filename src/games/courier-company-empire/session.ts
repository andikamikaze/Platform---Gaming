/*
 * Courier Company Empire campaign session: level lifecycle, saved progress,
 * best delivery times and match bookkeeping. Rules live in logic.ts,
 * rendering in scene.ts.
 *
 * Progress uses the gamespace.v2 namespace; the legacy
 * "courierCompanyEmpireCampaignV1" key is intentionally ignored, so old
 * progress resets.
 */
import {
  VEHICLE_TYPES,
  VEHICLE_TYPE_IDS,
  beginLevel,
  bump,
  buyVehicle,
  createCourierState,
  dispatchAll,
  formatRp,
  makeVehicle,
  searchCost,
  spawnPackage,
  tickCourier,
  vehicleCost,
  type CourierEndReason,
  type CourierLevel,
  type CourierState,
  type VehicleType,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.courier-company-empire";
const SCHEMA = 1;
const MAX_LEVEL = 9999;

export type CourierCheat = "money" | "time" | "packages" | "truck";

export type CourierAction =
  | { type: "begin" }
  | { type: "spawn" }
  | { type: "dispatch" }
  | { type: "buy"; vehicle: VehicleType }
  | { type: "restart" }
  | { type: "next" };

export interface CourierResult {
  level: number;
  levelName: string;
  endless: boolean;
  win: boolean;
  reason: CourierEndReason;
  money: number;
  target: number;
  elapsedSec: number;
  delivered: number;
  fleet: number;
  bestSeconds: number | null;
  best: boolean;
  cheated: boolean;
  unlocked: number;
}

export interface CourierSessionEvents {
  onHud?: () => void;
  onEnd?: (result: CourierResult) => void;
}

interface Progress {
  schema: number;
  unlocked: number;
  /** Best completion time in seconds, lower is better. */
  bestByLevel: Record<string, number>;
}

function clampLevel(value: number): number {
  return Math.max(1, Math.min(MAX_LEVEL, Math.floor(value) || 1));
}

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, bestByLevel: {} };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}") as Partial<Progress>;
    if (raw.schema !== SCHEMA) return freshProgress();
    const bestByLevel: Record<string, number> = {};
    if (raw.bestByLevel && typeof raw.bestByLevel === "object") {
      for (const [key, value] of Object.entries(raw.bestByLevel)) {
        const seconds = Math.floor(Number(value) || 0);
        if (seconds > 0) bestByLevel[key] = seconds;
      }
    }
    return { schema: SCHEMA, unlocked: clampLevel(Number(raw.unlocked) || 1), bestByLevel };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: Progress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

export class CourierSession {
  levelIndex = 1;
  state: CourierState;
  paused = false;

  private progress: Progress;
  private reported = false;
  private readonly events: CourierSessionEvents;

  constructor(events: CourierSessionEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    // No HUD/result events here: the scene attaches after construction.
    this.levelIndex = clampLevel(this.progress.unlocked);
    this.state = this.build();
  }

  get level(): CourierLevel {
    return levelConfig(this.levelIndex);
  }

  get endless(): boolean {
    return this.levelIndex > CAMPAIGN_LEVELS;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get bestSeconds(): number | null {
    return this.progress.bestByLevel[String(this.levelIndex)] ?? null;
  }

  get levelLabel(): string {
    return this.endless ? `Endless #${this.levelIndex}` : `Level ${this.levelIndex}/${CAMPAIGN_LEVELS}`;
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  start(index: number): void {
    this.levelIndex = clampLevel(index);
    this.reported = false;
    this.state = this.build();
    this.events.onHud?.();
  }

  restart(): void {
    this.start(this.levelIndex);
  }

  next(): void {
    this.start(this.levelIndex + 1);
  }

  /** "Mulai Level" on the ready overlay. */
  begin(): void {
    if (beginLevel(this.state)) this.events.onHud?.();
  }

  /** One legacy 100 ms simulation step. */
  tick(): void {
    if (this.paused || this.reported || this.state.phase !== "play") return;
    tickCourier(this.state);
    if (this.state.result) this.settle();
  }

  apply(action: CourierAction): { ok: boolean; msg: string } {
    if (action.type === "begin") {
      this.begin();
      return { ok: true, msg: "" };
    }
    if (action.type === "restart") {
      this.restart();
      return { ok: true, msg: "Level diulang." };
    }
    if (action.type === "next") {
      if (!this.state.result?.win) return { ok: false, msg: "Selesaikan level ini dulu." };
      this.next();
      return { ok: true, msg: "Level berikutnya." };
    }
    if (this.paused) return { ok: false, msg: "Permainan dijeda." };
    if (this.state.phase !== "play") return { ok: false, msg: "Level belum berjalan." };

    if (action.type === "spawn") {
      if (!spawnPackage(this.state)) return { ok: false, msg: "Kas tidak cukup untuk mencari paket." };
    } else if (action.type === "dispatch") {
      if (dispatchAll(this.state) === 0) return { ok: false, msg: "Tidak ada kendaraan menganggur yang muat." };
    } else if (action.type === "buy") {
      if (!buyVehicle(this.state, action.vehicle)) {
        return { ok: false, msg: `Kas tidak cukup untuk ${VEHICLE_TYPES[action.vehicle].name}.` };
      }
    }
    this.events.onHud?.();
    return { ok: true, msg: "" };
  }

  /** Cheats never save progress: the result is marked as a cheat run. */
  cheat(id: CourierCheat): void {
    if (this.state.phase !== "play") return;
    this.state.cheated = true;
    if (id === "money") this.state.money += 5000;
    else if (id === "time") this.state.timeLeftMs += 30000;
    else if (id === "truck") this.state.vehicles.push(makeVehicle(this.state, "truk"));
    else if (id === "packages") {
      for (let i = 0; i < 3; i += 1) spawnPackage(this.state, true);
    }
    bump(this.state);
    this.events.onHud?.();
  }

  hint(): string {
    const state = this.state;
    if (state.phase === "ready") return "Tekan Mulai Level untuk memulai.";
    if (state.phase === "over") {
      return state.result?.win ? "Level selesai - lanjut ke level berikutnya." : "Waktu habis - ulangi level dengan strategi lain.";
    }
    const idle = state.vehicles.some((vehicle) => vehicle.targetCityId === null);
    if (idle && state.availablePackages.length > 0) {
      const best = state.availablePackages.reduce((max, pkg) => Math.max(max, pkg.reward), 0);
      return `Kirim paket yang menunggu (hadiah hingga ${formatRp(best)}).`;
    }
    const cost = searchCost(state);
    if (state.money >= cost) return `Cari paket baru (${formatRp(cost)}).`;
    const cheapest = Math.min(...VEHICLE_TYPE_IDS.map((type) => vehicleCost(state, type)));
    if (state.money >= cheapest) return "Tambah armada agar lebih banyak paket terkirim sekaligus.";
    return "Tunggu kendaraan kembali dan hadiah paket masuk.";
  }

  private build(): CourierState {
    return createCourierState(levelConfig(this.levelIndex));
  }

  private settle(): void {
    if (this.reported) return;
    const state = this.state;
    const result = state.result;
    if (!result) return;
    this.reported = true;

    const key = String(this.levelIndex);
    const elapsedSec = Math.max(1, Math.ceil(state.elapsedMs / 1000));
    const previous = this.progress.bestByLevel[key] ?? 0;
    let best = false;
    if (!state.cheated) {
      if (result.win) {
        if (!previous || elapsedSec < previous) {
          this.progress.bestByLevel[key] = elapsedSec;
          best = true;
        }
        this.progress.unlocked = Math.max(this.progress.unlocked, Math.min(MAX_LEVEL, this.levelIndex + 1));
      }
      saveProgress(this.progress);
    }

    this.events.onHud?.();
    this.events.onEnd?.({
      level: this.levelIndex,
      levelName: state.levelName,
      endless: this.endless,
      win: result.win,
      reason: result.reason,
      money: Math.round(state.money),
      target: state.target,
      elapsedSec,
      delivered: state.stats.delivered,
      fleet: state.vehicles.length,
      bestSeconds: this.progress.bestByLevel[key] ?? null,
      best,
      cheated: state.cheated,
      unlocked: this.progress.unlocked,
    });
  }
}

export { STORAGE_KEY };

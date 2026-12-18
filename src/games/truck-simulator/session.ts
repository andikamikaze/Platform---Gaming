/*
 * Truck Simulator play session: the career save, the live rig, the clock,
 * weather, driver fatigue, the active delivery and every place interaction.
 *
 * Rules live here and in world/truck/economy/traffic; the Phaser scene only
 * renders this state, forwards input and opens dialogs. Progress is stored
 * under gamespace.v2.truck-simulator (the old arena campaign save is ignored).
 */
import {
  LEGAL_TONS,
  FUEL_PRICE,
  LOAN_INSTALLMENT,
  LOAN_INTEREST,
  OVERWEIGHT_FINE,
  REPAIR_PER_POINT,
  SPEED_FINE,
  START_MONEY,
  START_REPUTATION,
  TOLL_FEE,
  TOW_FEE,
  UPGRADES,
  formatClock,
  formatMoney,
  formatMoneyShort,
  freshOwned,
  generateOffers,
  gripFor,
  offerPay,
  specFor,
  truckById,
  upgradeCost,
  type ActiveJob,
  type JobOffer,
  type OwnedTruck,
  type UpgradeId,
} from "./economy";
import { hashSeed, mulberry32 } from "./rng";
import {
  EMPTY_INPUT,
  canCouple,
  couple,
  createRig,
  dockPoint,
  hitchPoint,
  rigCircles,
  stepRig,
  uncouple,
  type RigInput,
  type RigState,
  type TruckSpec,
} from "./truck";
import {
  createTraffic,
  bumpTraffic,
  spawnTraffic,
  stepTraffic,
  trafficBodies,
  type TrafficState,
} from "./traffic";
import {
  ROAD_LIMIT,
  angleDiff,
  clamp,
  dockScore,
  getWorld,
  nearestPoi,
  poiById,
  pointInDock,
  roadAt,
  routeBetween,
  type Poi,
  type PoiKind,
  type Route,
  type Vec,
  type World,
} from "./world";

const STORAGE_KEY = "gamespace.v2.truck-simulator";
const SCHEMA = 2;
const SAVE_INTERVAL_S = 8;

/* --------------------------------- weather -------------------------------- */

export type WeatherKind = "clear" | "cloudy" | "rain" | "storm" | "fog";

export interface Weather {
  kind: WeatherKind;
  label: string;
  grip: number;
  visibility: number;
}

const WEATHER: Record<WeatherKind, Weather> = {
  clear: { kind: "clear", label: "Cerah", grip: 1, visibility: 1 },
  cloudy: { kind: "cloudy", label: "Mendung", grip: 0.96, visibility: 0.9 },
  rain: { kind: "rain", label: "Hujan", grip: 0.8, visibility: 0.7 },
  storm: { kind: "storm", label: "Badai", grip: 0.68, visibility: 0.55 },
  fog: { kind: "fog", label: "Kabut", grip: 0.92, visibility: 0.45 },
};

/** Deterministic weather: one block every three game hours. */
export function weatherAt(clockMin: number, seed: number): Weather {
  const block = Math.floor(clockMin / 180);
  const rand = mulberry32(hashSeed(seed, block));
  const roll = rand();
  if (roll < 0.55) return WEATHER.clear;
  if (roll < 0.75) return WEATHER.cloudy;
  if (roll < 0.9) return WEATHER.rain;
  if (roll < 0.96) return WEATHER.storm;
  return WEATHER.fog;
}

export function isNight(clockMin: number): boolean {
  const h = ((Math.floor(clockMin) % 1440) + 1440) % 1440 / 60;
  return h < 6 || h >= 18;
}

/* ---------------------------------- save ---------------------------------- */

export interface CareerStats {
  deliveries: number;
  failed: number;
  distanceKm: number;
  earnings: number;
}

export interface TruckProgress {
  schema: number;
  money: number;
  debt: number;
  reputation: number;
  owned: OwnedTruck[];
  activeTruck: number;
  clockMin: number;
  fatigue: number;
  pos: { x: number; y: number; heading: number } | null;
  job: ActiveJob | null;
  lastLoanDay: number;
  stats: CareerStats;
}

export function freshProgress(): TruckProgress {
  return {
    schema: SCHEMA,
    money: START_MONEY,
    debt: 30_000_000,
    reputation: START_REPUTATION,
    owned: [freshOwned("l300")],
    activeTruck: 0,
    clockMin: 6 * 60,
    fatigue: 0,
    pos: null,
    job: null,
    lastLoanDay: 1,
    stats: { deliveries: 0, failed: 0, distanceKm: 0, earnings: 0 },
  };
}

function sanitizeOwned(raw: unknown): OwnedTruck | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Partial<OwnedTruck>;
  const model = truckById(String(o.modelId));
  const upgrades = { engine: 0, brakes: 0, tires: 0, tank: 0, cabin: 0 };
  for (const spec of UPGRADES) {
    const level = Math.floor(Number((o.upgrades as Record<string, number> | undefined)?.[spec.id]) || 0);
    upgrades[spec.id] = clamp(level, 0, spec.maxLevel);
  }
  return {
    modelId: model.id,
    upgrades,
    damage: clamp(Number(o.damage) || 0, 0, 100),
    fuelL: clamp(Number(o.fuelL) || 0, 0, specFor({ modelId: model.id, upgrades, damage: 0, fuelL: 0, cargoDamage: 0 }).tankL),
    cargoDamage: clamp(Number(o.cargoDamage) || 0, 0, 100),
  };
}

function sanitizeJob(raw: unknown): ActiveJob | null {
  if (!raw || typeof raw !== "object") return null;
  const j = raw as Partial<ActiveJob>;
  if (!j.fromId || !j.toId || !j.cargoName) return null;
  if (!poiById(getWorld(), j.fromId) || !poiById(getWorld(), j.toId)) return null;
  return {
    fromId: j.fromId,
    toId: j.toId,
    cargoId: String(j.cargoId ?? "semen"),
    cargoName: j.cargoName,
    cargoMul: Number(j.cargoMul) || 1,
    tons: Math.max(1, Number(j.tons) || 10),
    distanceKm: Math.max(0, Number(j.distanceKm) || 0),
    pay: Math.max(0, Number(j.pay) || 0),
    deadlineAt: Number(j.deadlineAt) || 0,
    loaded: Boolean(j.loaded),
    parkingScore: clamp(Number(j.parkingScore) || 0, 0, 1),
    acceptedDay: Math.max(1, Math.floor(Number(j.acceptedDay) || 1)),
  };
}

export function loadProgress(): TruckProgress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null") as Partial<TruckProgress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    const fresh = freshProgress();
    const owned = Array.isArray(raw.owned)
      ? raw.owned.map(sanitizeOwned).filter((t): t is OwnedTruck => t !== null)
      : [];
    const ownedList = owned.length > 0 ? owned : fresh.owned;
    return {
      schema: SCHEMA,
      money: Math.max(0, Math.round(Number(raw.money) || 0)),
      debt: Math.max(0, Math.round(Number(raw.debt) || 0)),
      reputation: clamp(Math.floor(Number(raw.reputation) || 0), 0, 5),
      owned: ownedList,
      activeTruck: clamp(Math.floor(Number(raw.activeTruck) || 0), 0, ownedList.length - 1),
      clockMin: Math.max(0, Number(raw.clockMin) || fresh.clockMin),
      fatigue: clamp(Number(raw.fatigue) || 0, 0, 100),
      pos:
        raw.pos && Number.isFinite(raw.pos.x) && Number.isFinite(raw.pos.y)
          ? { x: Number(raw.pos.x), y: Number(raw.pos.y), heading: Number(raw.pos.heading) || 0 }
          : null,
      job: sanitizeJob(raw.job),
      lastLoanDay: Math.max(1, Math.floor(Number(raw.lastLoanDay) || 1)),
      stats: {
        deliveries: Math.max(0, Math.floor(Number(raw.stats?.deliveries) || 0)),
        failed: Math.max(0, Math.floor(Number(raw.stats?.failed) || 0)),
        distanceKm: Math.max(0, Math.round(Number(raw.stats?.distanceKm) || 0)),
        earnings: Math.max(0, Math.round(Number(raw.stats?.earnings) || 0)),
      },
    };
  } catch {
    return freshProgress();
  }
}

export function saveProgress(progress: TruckProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* Storage blocked: the career stays in memory for this session. */
  }
}

/* --------------------------------- events --------------------------------- */

export type MessageTone = "info" | "warn" | "good";

export interface DeliveryOutcome {
  won: boolean;
  fromName: string;
  toName: string;
  cargoName: string;
  tons: number;
  distanceKm: number;
  basePay: number;
  parkingBonus: number;
  damagePenalty: number;
  latePenalty: number;
  total: number;
  late: boolean;
  cargoDamage: number;
  reason: string;
}

export interface TruckSessionEvents {
  onHud?: () => void;
  onMessage?: (text: string, tone?: MessageTone) => void;
  onResult?: (outcome: DeliveryOutcome) => void;
}

/* ------------------------------- interaction ------------------------------ */

export type InteractionKind =
  | "load"
  | "unload"
  | "fuel"
  | "rest"
  | "repair"
  | "dealer"
  | "weigh"
  | "depot"
  | "couple"
  | "uncouple";

export interface Prompt {
  kind: InteractionKind;
  text: string;
  poi?: Poi;
}

export type JobStage = "none" | "toPickup" | "loading" | "toDropoff" | "unloading";

/* --------------------------------- session -------------------------------- */

export class TruckSession {
  readonly world: World = getWorld();
  readonly traffic: TrafficState = createTraffic();
  progress: TruckProgress;
  rig: RigState;
  spec: TruckSpec;
  owned: OwnedTruck;
  stage: JobStage = "none";
  job: ActiveJob | null = null;
  loadProgress = 0;
  clockMin: number;
  fatigue: number;
  money: number;
  debt: number;
  reputation: number;
  weather: Weather;
  route: Route | null = null;
  paused = false;

  private events: TruckSessionEvents;
  private offersDay = 0;
  private offersCache: JobOffer[] = [];
  private saveAccum = 0;
  private routeAge = 99;
  private routeTarget: Vec | null = null;
  private tollCooldown = new Map<string, number>();
  private hitCooldown = new Map<number, number>();
  private overspeed = 0;
  private fineCooldown = 0;
  private warnedTired = false;
  private weatherBlock = -1;
  private lastClockMin: number;

  constructor(events: TruckSessionEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.owned = this.progress.owned[this.progress.activeTruck] ?? freshOwned("l300");
    this.spec = specFor(this.owned);
    this.money = this.progress.money;
    this.debt = this.progress.debt;
    this.reputation = this.progress.reputation;
    this.clockMin = this.progress.clockMin;
    this.lastClockMin = this.clockMin;
    this.fatigue = this.progress.fatigue;
    this.weather = weatherAt(this.clockMin, 991);
    const spawn = this.progress.pos ?? this.defaultSpawn();
    this.rig = createRig(
      this.spec,
      spawn.x,
      spawn.y,
      spawn.heading,
      this.owned.fuelL,
      this.spec.kind === "semi",
    );
    this.rig.damage = this.owned.damage;
    this.rig.cargoDamage = this.owned.cargoDamage;
    this.job = this.progress.job;
    this.stage = this.job ? (this.job.loaded ? "toDropoff" : "toPickup") : "none";
    for (let i = 0; i < 22; i += 1) spawnTraffic(this.traffic, this.world, spawn, 200, 1100);
  }

  /* -------------------------------- getters -------------------------------- */

  get day(): number {
    return Math.floor(this.clockMin / 1440) + 1;
  }

  get clockLabel(): string {
    return formatClock(this.clockMin);
  }

  get moneyLabel(): string {
    return formatMoney(this.money);
  }

  get cargoTons(): number {
    return this.job && this.job.loaded ? this.job.tons : 0;
  }

  get speedKmh(): number {
    return Math.abs(this.rig.speed) * 3.6;
  }

  get position(): Vec {
    return { x: this.rig.x, y: this.rig.y };
  }

  get targetPoi(): Poi | null {
    if (!this.job) return null;
    return poiById(this.world, this.stage === "toDropoff" || this.stage === "unloading" ? this.job.toId : this.job.fromId);
  }

  get statusLabel(): string {
    if (!this.job) return "Bebas";
    if (this.stage === "toPickup") return "Menuju gudang";
    if (this.stage === "loading") return "Memuat";
    if (this.stage === "toDropoff") return "Mengantar";
    if (this.stage === "unloading") return "Membongkar";
    return "Bebas";
  }

  /* ------------------------------ offers board ----------------------------- */

  get offers(): JobOffer[] {
    if (this.offersDay !== this.day) {
      this.offersDay = this.day;
      this.offersCache = generateOffers(this.world, this.day, this.reputation, 5);
    }
    return this.offersCache;
  }

  acceptOffer(offer: JobOffer): boolean {
    if (this.job) {
      this.message("Selesaikan kontrak aktif dulu.", "warn");
      return false;
    }
    if (offer.repReq > this.reputation) {
      this.message(`Reputasi belum cukup untuk kontrak ini (butuh ${offer.repReq}).`, "warn");
      return false;
    }
    this.job = {
      fromId: offer.from.id,
      toId: offer.to.id,
      cargoId: offer.cargo.id,
      cargoName: offer.cargo.name,
      cargoMul: offer.cargo.payMul,
      tons: offer.tons,
      distanceKm: offer.distanceKm,
      pay: offer.pay,
      deadlineAt: this.clockMin + offer.deadlineMin,
      loaded: false,
      parkingScore: 0,
      acceptedDay: this.day,
    };
    this.stage = "toPickup";
    this.loadProgress = 0;
    this.routeAge = 99;
    this.message(`Kontrak diterima: ${offer.cargo.name} ${offer.tons} t ${offer.from.name} -> ${offer.to.name}.`, "good");
    this.events.onHud?.();
    this.save();
    return true;
  }

  /* ------------------------------- interaction ----------------------------- */

  private stopped(): boolean {
    return Math.abs(this.rig.speed) < 1.2;
  }

  private dockParked(dock: { x: number; y: number; w: number; h: number; angle: number }): { parked: boolean; score: number } {
    const p = dockPoint(this.rig, this.spec);
    const parked = pointInDock(dock, p);
    return { parked, score: dockScore(dock, p, this.rig.heading) };
  }

  /** What pressing the action key would do right now, if anything. */
  prompt(): Prompt | null {
    const target = this.targetPoi;
    if (this.job && target?.dock) {
      const { parked } = this.dockParked(target.dock);
      if (parked && this.stopped()) {
        if (this.stage === "toPickup") return { kind: "load", text: `Muat ${this.job.cargoName}`, poi: target };
        if (this.stage === "toDropoff") return { kind: "unload", text: `Bongkar ${this.job.cargoName}`, poi: target };
      }
    }

    const depot = this.nearest("depot", 70);
    if (depot && this.stopped()) return { kind: "depot", text: depot.name, poi: depot };
    const fuel = this.nearest("fuel", 55);
    if (fuel && this.stopped()) return { kind: "fuel", text: "Isi bensin", poi: fuel };
    const rest = this.nearest("rest", 75);
    if (rest && this.stopped()) return { kind: "rest", text: "Istirahat", poi: rest };
    const shop = this.nearest("workshop", 55);
    if (shop && this.stopped()) return { kind: "repair", text: "Bengkel", poi: shop };
    const dealer = this.nearest("dealer", 55);
    if (dealer && this.stopped()) return { kind: "dealer", text: "Dealer truk", poi: dealer };
    const weigh = this.nearest("weigh", 70);
    if (weigh && this.stopped()) return { kind: "weigh", text: "Jembatan timbang", poi: weigh };

    if (this.spec.kind === "semi" && !this.rig.trailer.attached && canCouple(this.rig, this.spec)) {
      return { kind: "couple", text: "Sambungkan trailer" };
    }
    if (this.spec.kind === "semi" && this.rig.trailer.attached && depot && this.stopped()) {
      return { kind: "uncouple", text: "Lepas trailer" };
    }
    return null;
  }

  private nearest(kind: PoiKind, max: number): Poi | null {
    return nearestPoi(this.world, this.position, [kind], max);
  }

  /** Runs the action for a prompt. Returns false when it opened nothing. */
  interact(): Prompt | null {
    const prompt = this.prompt();
    if (!prompt) return null;
    if (prompt.kind === "load") this.beginLoading();
    if (prompt.kind === "unload") this.beginUnloading();
    if (prompt.kind === "couple") {
      if (couple(this.rig, this.spec)) this.message("Trailer tersambung.", "good");
    }
    if (prompt.kind === "uncouple") {
      if (uncouple(this.rig, this.spec)) this.message("Trailer dilepas.", "info");
    }
    return prompt;
  }

  /* -------------------------------- loading -------------------------------- */

  beginLoading(): void {
    if (this.stage !== "toPickup") return;
    this.stage = "loading";
    this.loadProgress = 0;
    this.message(`Memuat ${this.job?.cargoName ?? "kargo"}...`, "info");
    this.events.onHud?.();
  }

  beginUnloading(): void {
    if (this.stage !== "toDropoff") return;
    this.stage = "unloading";
    this.loadProgress = 0;
    const target = this.targetPoi;
    if (target?.dock) this.job!.parkingScore = this.dockParked(target.dock).score;
    this.message(`Membongkar ${this.job?.cargoName ?? "kargo"}...`, "info");
    this.events.onHud?.();
  }

  private completeDelivery(): void {
    const job = this.job;
    if (!job) return;
    const from = poiById(this.world, job.fromId);
    const to = poiById(this.world, job.toId);
    const late = this.clockMin > job.deadlineAt;
    const basePay = job.pay;
    const parkingBonus = Math.round(basePay * 0.15 * job.parkingScore);
    const damagePenalty = Math.round(basePay * 0.8 * (this.rig.cargoDamage / 100));
    const latePenalty = late ? Math.round(basePay * 0.35) : 0;
    const wrecked = this.rig.cargoDamage >= 100;
    const total = wrecked ? 0 : Math.max(0, basePay + parkingBonus - damagePenalty - latePenalty);
    this.money += total;
    if (!wrecked) {
      this.reputation = Math.min(5, this.reputation + 1);
      this.progress.stats.deliveries += 1;
      this.progress.stats.earnings += total;
    } else {
      this.reputation = Math.max(0, this.reputation - 1);
      this.progress.stats.failed += 1;
    }
    const cargoDamage = Math.round(this.rig.cargoDamage);
    this.job = null;
    this.stage = "none";
    this.rig.cargoDamage = 0;
    this.route = null;
    this.routeTarget = null;
    this.events.onResult?.({
      won: !wrecked,
      fromName: from?.name ?? "Gudang",
      toName: to?.name ?? "Industri",
      cargoName: job.cargoName,
      tons: job.tons,
      distanceKm: job.distanceKm,
      basePay,
      parkingBonus,
      damagePenalty,
      latePenalty,
      total,
      late,
      cargoDamage,
      reason: wrecked ? "Kargo hancur di jalan." : late ? "Terlambat dari tenggat." : "Pengiriman selesai.",
    });
    this.events.onHud?.();
    this.save();
  }

  /* -------------------------------- services ------------------------------- */

  refuel(liters: number): number {
    const want = Math.min(Math.max(0, liters), this.spec.tankL - this.rig.fuelL);
    const cost = Math.round(want * FUEL_PRICE);
    if (want <= 0) return 0;
    if (cost > this.money) {
      this.message("Uang tidak cukup untuk bensin sebanyak itu.", "warn");
      return 0;
    }
    this.money -= cost;
    this.rig.fuelL += want;
    this.message(`Isi ${Math.round(want)} L - ${formatMoney(cost)}.`, "info");
    this.events.onHud?.();
    this.save();
    return want;
  }

  rest(minutes: number, sleep = false): void {
    const cabin = this.owned.upgrades.cabin;
    const factor = 1 + cabin * 0.15;
    if (sleep) {
      const nextMorning = (Math.floor(this.clockMin / 1440) + 1) * 1440 + 6 * 60;
      this.clockMin = nextMorning;
      this.fatigue = Math.max(0, this.fatigue - 80 * factor);
    } else {
      this.clockMin += minutes;
      this.fatigue = Math.max(0, this.fatigue - 35 * factor);
    }
    this.message("Istirahat selesai. Segar kembali.", "good");
    this.events.onHud?.();
    this.save();
  }

  repairCost(): number {
    return Math.ceil(this.rig.damage) * REPAIR_PER_POINT;
  }

  repair(): boolean {
    const cost = this.repairCost();
    if (this.rig.damage <= 0.5) {
      this.message("Truk tidak perlu diperbaiki.", "info");
      return false;
    }
    if (cost > this.money) {
      this.message("Uang tidak cukup untuk perbaikan.", "warn");
      return false;
    }
    this.money -= cost;
    this.rig.damage = 0;
    this.message(`Truk diperbaiki - ${formatMoney(cost)}.`, "good");
    this.events.onHud?.();
    this.save();
    return true;
  }

  buyUpgrade(id: UpgradeId): boolean {
    const spec = UPGRADES.find((u) => u.id === id);
    if (!spec) return false;
    const level = this.owned.upgrades[id];
    if (level >= spec.maxLevel) return false;
    const cost = upgradeCost(id, level);
    if (cost > this.money) {
      this.message("Uang tidak cukup untuk upgrade.", "warn");
      return false;
    }
    this.money -= cost;
    this.owned.upgrades[id] = level + 1;
    this.spec = specFor(this.owned);
    this.message(`${spec.name} level ${level + 1} terpasang.`, "good");
    this.events.onHud?.();
    this.save();
    return true;
  }

  buyTruck(modelId: string): boolean {
    const model = truckById(modelId);
    if (this.progress.owned.some((t) => t.modelId === model.id)) {
      this.message("Truk ini sudah dimiliki.", "info");
      return false;
    }
    if (model.price > this.money) {
      this.message("Uang tidak cukup untuk truk ini.", "warn");
      return false;
    }
    this.money -= model.price;
    const owned = freshOwned(model.id);
    this.progress.owned.push(owned);
    this.switchTruck(this.progress.owned.length - 1);
    this.message(`${model.name} dibeli!`, "good");
    this.save();
    return true;
  }

  switchTruck(index: number): boolean {
    const owned = this.progress.owned[index];
    if (!owned) return false;
    this.progress.activeTruck = index;
    this.owned = owned;
    this.spec = specFor(owned);
    const pose = { x: this.rig.x, y: this.rig.y, heading: this.rig.heading };
    this.rig = createRig(this.spec, pose.x, pose.y, pose.heading, owned.fuelL, this.spec.kind === "semi");
    this.rig.damage = owned.damage;
    this.rig.cargoDamage = owned.cargoDamage;
    this.events.onHud?.();
    this.save();
    return true;
  }

  payDebt(amount: number): void {
    const pay = Math.min(Math.max(0, amount), this.debt, this.money);
    if (pay <= 0) return;
    this.money -= pay;
    this.debt -= pay;
    this.message(`Utang dibayar ${formatMoney(pay)}.`, "good");
    this.events.onHud?.();
    this.save();
  }

  weigh(): { tons: number; legal: number; over: boolean; fine: number } {
    const tons = this.cargoTons;
    const over = tons > LEGAL_TONS;
    const fine = over ? OVERWEIGHT_FINE : 0;
    if (over) {
      this.money = Math.max(0, this.money - fine);
      this.message(`Kelebihan muatan! Denda ${formatMoney(fine)}.`, "warn");
    } else {
      this.message(`Muatan ${tons || 0} t - aman di bawah ${LEGAL_TONS} t.`, "good");
    }
    this.events.onHud?.();
    this.save();
    return { tons, legal: LEGAL_TONS, over, fine };
  }

  newCareer(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.money = this.progress.money;
    this.debt = this.progress.debt;
    this.reputation = this.progress.reputation;
    this.clockMin = this.progress.clockMin;
    this.lastClockMin = this.clockMin;
    this.fatigue = 0;
    this.owned = this.progress.owned[0]!;
    this.spec = specFor(this.owned);
    const spawn = this.defaultSpawn();
    this.rig = createRig(this.spec, spawn.x, spawn.y, spawn.heading, this.owned.fuelL, false);
    this.job = null;
    this.stage = "none";
    this.route = null;
    this.routeTarget = null;
    this.message("Karir baru dimulai. Cari kontrak di depo.", "good");
    this.events.onHud?.();
  }

  /* --------------------------------- update -------------------------------- */

  /** One frame: physics, traffic, clock, weather, tolls, loading, autosave. */
  advance(dt: number, input: RigInput): void {
    if (this.paused) return;
    const step = Math.max(0, Math.min(dt, 0.1));
    if (step <= 0) return;

    const p = this.position;
    const onRoad = roadAt(this.world, p) !== null;

    /* Tired drivers get a hard brake and a warning. */
    let effective = input;
    if (this.fatigue >= 100) {
      effective = { ...input, throttle: false, brake: true };
      if (!this.warnedTired) {
        this.warnedTired = true;
        this.message("Kamu kelelahan! Berhenti dan istirahat.", "warn");
      }
    } else if (this.fatigue >= 85 && !this.warnedTired) {
      this.warnedTired = true;
      this.message("Mata mulai berat. Cari rest area.", "warn");
    }

    stepRig(this.world, this.spec, this.rig, effective, step, {
      cargoKg: this.cargoTons * 1000,
      grip: gripFor(this.owned, this.weather.grip),
      offroad: !onRoad,
    });

    this.collideTraffic(step);

    /* Clock: one real second is one game minute. */
    this.clockMin += step;
    const driving = Math.abs(this.rig.speed) > 0.5;
    const cabin = 1 - this.owned.upgrades.cabin * 0.15;
    this.fatigue = clamp(this.fatigue + step * (driving ? 0.075 : 0.004) * cabin, 0, 100);

    /* Weather block change. */
    const block = Math.floor(this.clockMin / 180);
    if (block !== this.weatherBlock) {
      this.weatherBlock = block;
      this.weather = weatherAt(this.clockMin, 991);
    }

    /* Loading / unloading progress (three real seconds each). */
    if (this.stage === "loading") {
      if (Math.abs(this.rig.speed) > 1.5) {
        this.stage = "toPickup";
        this.loadProgress = 0;
        this.message("Pemuatan batal: truk bergerak.", "warn");
      } else {
        this.loadProgress += step / 3;
        if (this.loadProgress >= 1) {
          this.loadProgress = 1;
          this.stage = "toDropoff";
          this.clockMin += 20;
          this.job!.loaded = true;
          this.routeAge = 99;
          this.message(`Kargo dimuat. Antar ke ${this.targetPoi?.name ?? "industri"}.`, "good");
          this.events.onHud?.();
          this.save();
        }
      }
    } else if (this.stage === "unloading") {
      if (Math.abs(this.rig.speed) > 1.5) {
        this.stage = "toDropoff";
        this.loadProgress = 0;
        this.message("Pembongkaran batal: truk bergerak.", "warn");
      } else {
        this.loadProgress += step / 3;
        if (this.loadProgress >= 1) {
          this.loadProgress = 1;
          this.clockMin += 20;
          this.completeDelivery();
        }
      }
    }

    /* Toll gates charge on entry; weigh stations check the load. */
    for (const [id, seconds] of this.tollCooldown) {
      const left = seconds - step;
      if (left <= 0) this.tollCooldown.delete(id);
      else this.tollCooldown.set(id, left);
    }
    for (const poi of this.world.pois) {
      if (poi.kind !== "toll" && poi.kind !== "weigh") continue;
      if (this.tollCooldown.has(poi.id)) continue;
      if (Math.hypot(poi.x - this.rig.x, poi.y - this.rig.y) >= 38) continue;
      this.tollCooldown.set(poi.id, 30);
      if (poi.kind === "toll") {
        if (this.money >= TOLL_FEE) {
          this.money -= TOLL_FEE;
          this.message(`Tol ${poi.name}: ${formatMoney(TOLL_FEE)}.`, "info");
        } else {
          this.debt += TOLL_FEE;
          this.message(`Tol ${poi.name}: saldo kurang, masuk utang.`, "warn");
        }
      } else if (this.cargoTons > LEGAL_TONS) {
        this.money = Math.max(0, this.money - OVERWEIGHT_FINE);
        this.message(`Timbang: ${this.cargoTons} t kelebihan muatan! Denda ${formatMoney(OVERWEIGHT_FINE)}.`, "warn");
      } else {
        this.message("Timbang: muatan aman.", "good");
      }
      this.events.onHud?.();
    }

    /* Speeding: sustained overspeed eventually gets a camera fine. */
    const limit = roadAt(this.world, p)?.road.kind;
    const kmh = this.speedKmh;
    const over = limit ? kmh > ROAD_LIMIT[limit] + 15 : false;
    this.overspeed = over ? this.overspeed + step : 0;
    this.fineCooldown = Math.max(0, this.fineCooldown - step);
    if (this.overspeed > 6 && this.fineCooldown <= 0) {
      this.overspeed = 0;
      this.fineCooldown = 90;
      this.money = Math.max(0, this.money - SPEED_FINE);
      this.message(`Kamera kecepatan: denda ${formatMoney(SPEED_FINE)}.`, "warn");
      this.events.onHud?.();
    }

    /* Ambient traffic. */
    stepTraffic(this.traffic, this.world, p, step, this.clockMin * 60);
    while (this.traffic.cars.length < 24) {
      if (!spawnTraffic(this.traffic, this.world, p, 500, 1300)) break;
    }

    /* Day change: loan installment. */
    const day = this.day;
    if (day !== Math.floor(this.lastClockMin / 1440) + 1) {
      this.lastClockMin = this.clockMin;
      if (day - this.progress.lastLoanDay >= 7) {
        this.progress.lastLoanDay = day;
        if (this.money >= LOAN_INSTALLMENT) {
          this.money -= LOAN_INSTALLMENT;
          this.debt = Math.max(0, Math.round(this.debt * (1 + LOAN_INTEREST)) - LOAN_INSTALLMENT);
          this.message("Cicilan utang dibayar.", "info");
        } else {
          this.debt = Math.round(this.debt * (1 + LOAN_INTEREST));
          this.message("Cicilan gagal - utang bertambah.", "warn");
        }
        this.events.onHud?.();
      }
    }
    this.lastClockMin = this.clockMin;

    /* GPS route refresh every two seconds while a job is active. */
    this.routeAge += step;
    const target = this.targetPoi;
    const targetVec = target ? { x: target.x, y: target.y } : null;
    const moved = this.routeTarget && targetVec
      ? Math.hypot(this.routeTarget.x - targetVec.x, this.routeTarget.y - targetVec.y)
      : 1;
    if (targetVec && (this.routeAge > 2 || moved > 0.5 || !this.route)) {
      this.routeAge = 0;
      this.routeTarget = targetVec;
      this.route = routeBetween(this.world, this.position, targetVec);
    } else if (!targetVec) {
      this.route = null;
      this.routeTarget = null;
    }

    this.saveAccum += step;
    if (this.saveAccum >= SAVE_INTERVAL_S) {
      this.saveAccum = 0;
      this.save();
    }
  }

  /* ------------------------------- internals ------------------------------- */

  private defaultSpawn(): { x: number; y: number; heading: number } {
    const depot = poiById(this.world, "depot-baruna");
    if (depot) return { x: depot.x, y: depot.y, heading: 0 };
    return { x: 1900, y: 5100, heading: 0 };
  }

  private collideTraffic(step: number): void {
    const bodies = trafficBodies(this.traffic);
    const circles = rigCircles(this.rig, this.spec).circles;
    for (const [id, seconds] of this.hitCooldown) {
      const left = seconds - step;
      if (left <= 0) this.hitCooldown.delete(id);
      else this.hitCooldown.set(id, left);
    }
    for (const body of bodies) {
      if (this.hitCooldown.has(body.id)) continue;
      for (const c of circles) {
        if (Math.hypot(c.x - body.x, c.y - body.y) < c.r + body.r) {
          this.hitCooldown.set(body.id, 1.5);
          const impact = Math.abs(this.rig.speed);
          this.rig.speed *= 0.15;
          if (impact > 3) {
            this.rig.damage = clamp(this.rig.damage + impact * 0.9, 0, 100);
            this.rig.cargoDamage = clamp(this.rig.cargoDamage + impact * 0.6, 0, 100);
          }
          bumpTraffic(this.traffic, body.id, 8);
          this.message("Tabrakan! Kendaraan lain terlibat.", "warn");
          break;
        }
      }
    }
  }

  save(): void {
    const truck = this.owned;
    truck.damage = this.rig.damage;
    truck.fuelL = this.rig.fuelL;
    truck.cargoDamage = this.rig.cargoDamage;
    this.progress.money = Math.round(this.money);
    this.progress.debt = Math.round(this.debt);
    this.progress.reputation = this.reputation;
    this.progress.clockMin = this.clockMin;
    this.progress.fatigue = this.fatigue;
    this.progress.pos = { x: this.rig.x, y: this.rig.y, heading: this.rig.heading };
    this.progress.job = this.job;
    this.progress.stats.distanceKm = Math.round(this.progress.stats.distanceKm + this.rig.odometer / 1000);
    this.rig.odometer = 0;
    saveProgress(this.progress);
  }

  message(text: string, tone: MessageTone = "info"): void {
    this.events.onMessage?.(text, tone);
  }

  hudTexts(): { money: string; rep: string; cargo: string; clock: string } {
    return {
      money: formatMoneyShort(this.money),
      rep: String(this.reputation),
      cargo: this.job ? `${this.job.loaded ? this.job.tons : 0} t` : "-",
      clock: `${formatClock(this.clockMin)} H${this.day}`,
    };
  }

  /* ------------------------------- coupling -------------------------------- */

  hitch(): Vec {
    return hitchPoint(this.rig, this.spec);
  }

  trailerAngleDiff(): number {
    return angleDiff(this.rig.heading, this.rig.trailer.angle);
  }

  /** Debug / cheat helpers. */
  cheatMoney(amount: number): void {
    this.money += amount;
    this.events.onHud?.();
    this.save();
  }

  cheatFuel(): void {
    this.rig.fuelL = this.spec.tankL;
    this.events.onHud?.();
  }

  cheatTime(hours: number): void {
    this.clockMin += hours * 60;
    this.events.onHud?.();
  }

  cheatTeleport(poiId: string): void {
    const poi = poiById(this.world, poiId);
    if (!poi) return;
    if (poi.dock) {
      const dock = poi.dock;
      /* Nose-in for rigid trucks, tail-in for semis so the tractor stays outside. */
      const heading = this.spec.kind === "semi" ? dock.angle + Math.PI : dock.angle;
      const back =
        this.spec.kind === "semi" ? this.spec.wheelbase / 2 + 0.8 + this.spec.trailerLength + 2.5 : 0;
      this.rig.x = dock.x + Math.cos(heading) * back;
      this.rig.y = dock.y + Math.sin(heading) * back;
      this.rig.heading = heading;
      this.rig.speed = 0;
      this.rig.steer = 0;
      if (this.spec.kind === "semi") {
        this.rig.trailer.attached = true;
        this.rig.trailer.angle = heading;
      }
    } else {
      this.rig.x = poi.x;
      this.rig.y = poi.y + 15;
      this.rig.speed = 0;
    }
    this.routeAge = 99;
    this.events.onHud?.();
  }

  cheatTow(): void {
    this.money = Math.max(0, this.money - TOW_FEE);
    const depot = poiById(this.world, "depot-baruna");
    if (depot) {
      this.rig.x = depot.x;
      this.rig.y = depot.y - 20;
      this.rig.heading = 0;
      this.rig.speed = 0;
    }
    this.message(`Truk diderek ke depo - ${formatMoney(TOW_FEE)}.`, "warn");
    this.events.onHud?.();
    this.save();
  }

  /** A fresh offer's pay, exposed for the board UI. */
  payFor(offer: JobOffer): number {
    return offerPay(offer.distanceKm, offer.tons, offer.cargo.payMul, this.reputation);
  }

  /** Input with no keys held, for tests and initial frames. */
  static readonly IDLE = EMPTY_INPUT;
}

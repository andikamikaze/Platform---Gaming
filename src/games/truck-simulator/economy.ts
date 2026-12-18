/*
 * Truck Simulator economy: truck models, upgrade effects, cargo types, the
 * deterministic job board, pay calculation and money formatting.
 *
 * Pure rules only. The session owns the player's wallet and save file; this
 * module answers "what does this cost" and "what would this job pay".
 */
import { mulberry32 } from "./rng";
import { routeBetween, type Poi, type World } from "./world";

export interface TruckModel {
  id: string;
  name: string;
  blurb: string;
  kind: "rigid" | "semi";
  price: number;
  massKg: number;
  power: number;
  maxSpeed: number;
  brake: number;
  tankL: number;
  wheelbase: number;
  trailerLength: number;
  length: number;
  width: number;
  trailerWidth: number;
}

export const TRUCKS: readonly TruckModel[] = [
  {
    id: "l300",
    name: "L300 Bekas",
    blurb: "Truk rigid murah, kabin sempit, tangki kecil. Titik awal setiap sopir.",
    kind: "rigid",
    price: 0,
    massKg: 3200,
    power: 130,
    maxSpeed: 24,
    brake: 7.5,
    tankL: 90,
    wheelbase: 4.2,
    trailerLength: 0,
    length: 8,
    width: 2.2,
    trailerWidth: 0,
  },
  {
    id: "dyna",
    name: "Dyna Box",
    blurb: "Rigid besar dengan bak lebar: kargo lebih berat, tetap mudah diparkir.",
    kind: "rigid",
    price: 18_000_000,
    massKg: 4600,
    power: 190,
    maxSpeed: 27,
    brake: 8.2,
    tankL: 130,
    wheelbase: 5,
    trailerLength: 0,
    length: 10,
    width: 2.4,
    trailerWidth: 0,
  },
  {
    id: "hauler",
    name: "Hauler 440",
    blurb: "Tractor semi-trailer pertama: coupling, muat di dock, mundur perlahan.",
    kind: "semi",
    price: 45_000_000,
    massKg: 8400,
    power: 440,
    maxSpeed: 30,
    brake: 9,
    tankL: 240,
    wheelbase: 6,
    trailerLength: 13,
    length: 8,
    width: 2.5,
    trailerWidth: 2.6,
  },
  {
    id: "roadking",
    name: "Road King",
    blurb: "Tractor berat untuk kargo ekstra: tanjakan tol terasa ringan.",
    kind: "semi",
    price: 90_000_000,
    massKg: 9600,
    power: 540,
    maxSpeed: 33,
    brake: 9.6,
    tankL: 340,
    wheelbase: 6.4,
    trailerLength: 15,
    length: 9,
    width: 2.6,
    trailerWidth: 2.7,
  },
];

export function truckById(id: string): TruckModel {
  return TRUCKS.find((t) => t.id === id) ?? TRUCKS[0]!;
}

/* -------------------------------- upgrades -------------------------------- */

export type UpgradeId = "engine" | "brakes" | "tires" | "tank" | "cabin";

export interface UpgradeSpec {
  id: UpgradeId;
  name: string;
  desc: string;
  maxLevel: number;
  baseCost: number;
}

export const UPGRADES: readonly UpgradeSpec[] = [
  { id: "engine", name: "Mesin", desc: "Tenaga tanjakan +12% per level.", maxLevel: 4, baseCost: 2_500_000 },
  { id: "brakes", name: "Rem", desc: "Daya rem +10% per level.", maxLevel: 4, baseCost: 1_800_000 },
  { id: "tires", name: "Ban", desc: "Grip +8% saat hujan per level.", maxLevel: 4, baseCost: 1_400_000 },
  { id: "tank", name: "Tangki", desc: "Kapasitas bensin +40 L per level.", maxLevel: 4, baseCost: 1_200_000 },
  { id: "cabin", name: "Kabin", desc: "Lelah sopir +15% lebih lambat per level.", maxLevel: 4, baseCost: 2_000_000 },
];

export type Upgrades = Record<UpgradeId, number>;

export function freshUpgrades(): Upgrades {
  return { engine: 0, brakes: 0, tires: 0, tank: 0, cabin: 0 };
}

export function upgradeCost(id: UpgradeId, level: number): number {
  const spec = UPGRADES.find((u) => u.id === id);
  if (!spec) return 0;
  return Math.round(spec.baseCost * (1 + level * 0.6));
}

export interface OwnedTruck {
  modelId: string;
  upgrades: Upgrades;
  damage: number;
  fuelL: number;
  cargoDamage: number;
}

export function freshOwned(modelId: string): OwnedTruck {
  const model = truckById(modelId);
  return { modelId, upgrades: freshUpgrades(), damage: 0, fuelL: model.tankL, cargoDamage: 0 };
}

/** The effective physics spec for an owned truck (upgrades applied). */
export function specFor(owned: OwnedTruck): TruckModel {
  const base = truckById(owned.modelId);
  const engine = owned.upgrades.engine;
  const brakes = owned.upgrades.brakes;
  const tank = owned.upgrades.tank;
  return {
    ...base,
    power: Math.round(base.power * (1 + engine * 0.12)),
    brake: Math.round(base.brake * (1 + brakes * 0.1) * 10) / 10,
    tankL: base.tankL + tank * 40,
  };
}

/** Grip multiplier for rain; better tires close the gap. */
export function gripFor(owned: OwnedTruck, weatherGrip: number): number {
  if (weatherGrip >= 1) return 1;
  const tires = owned.upgrades.tires;
  return Math.min(1, weatherGrip + tires * 0.02);
}

/* --------------------------------- cargo ---------------------------------- */

export interface CargoType {
  id: string;
  name: string;
  tons: number;
  fragile: boolean;
  payMul: number;
}

export const CARGO_TYPES: readonly CargoType[] = [
  { id: "semen", name: "Semen Sak", tons: 18, fragile: false, payMul: 1 },
  { id: "baja", name: "Gulungan Baja", tons: 22, fragile: false, payMul: 1.15 },
  { id: "beras", name: "Beras Karung", tons: 14, fragile: false, payMul: 0.95 },
  { id: "gula", name: "Gula Kristal", tons: 16, fragile: false, payMul: 1 },
  { id: "kimia", name: "Kimia Industri", tons: 12, fragile: false, payMul: 1.25 },
  { id: "benih", name: "Benih Unggul", tons: 10, fragile: false, payMul: 0.9 },
  { id: "kontainer", name: "Kontainer 20ft", tons: 20, fragile: false, payMul: 1.1 },
  { id: "sayur", name: "Sayur Segar", tons: 8, fragile: true, payMul: 1.2 },
];

/* -------------------------------- job board ------------------------------- */

export interface JobOffer {
  id: string;
  cargo: CargoType;
  tons: number;
  from: Poi;
  to: Poi;
  distanceKm: number;
  /** Road-time estimate in game minutes. */
  roadMinutes: number;
  pay: number;
  /** Game minutes allowed from acceptance to unloading. */
  deadlineMin: number;
  repReq: number;
  overloaded: boolean;
}

/** Legal gross cargo for a delivery in this world. */
export const LEGAL_TONS = 20;

export function offerPay(distanceKm: number, tons: number, cargoMul: number, reputation: number): number {
  const base = 400_000;
  const perTonKm = 9_000;
  const repMul = 1 + reputation * 0.12;
  return Math.round((base + distanceKm * tons * perTonKm) * cargoMul * repMul);
}

/**
 * Deterministic offers for one game day. Warehouses ship to industries; each
 * offer knows its real road distance. The first offer is always a local run so
 * a fresh career has something it can take.
 */
export function generateOffers(world: World, day: number, reputation: number, count = 5): JobOffer[] {
  const warehouses = world.pois.filter((p) => p.kind === "warehouse");
  const industries = world.pois.filter((p) => p.kind === "industry");
  if (warehouses.length === 0 || industries.length === 0) return [];
  const rand = mulberry32(0x7a3f + day * 7919);
  const offers: JobOffer[] = [];
  const seen = new Set<string>();

  const make = (from: Poi, to: Poi): JobOffer | null => {
    const key = `${from.id}>${to.id}`;
    if (seen.has(key)) return null;
    const route = routeBetween(world, { x: from.x, y: from.y }, { x: to.x, y: to.y });
    if (!route || route.length < 400) return null;
    seen.add(key);
    const cargo = CARGO_TYPES[Math.floor(rand() * CARGO_TYPES.length)] ?? CARGO_TYPES[0]!;
    const tons = Math.max(6, cargo.tons + Math.round((rand() - 0.5) * 4));
    const distanceKm = Math.round((route.length / 1000) * 10) / 10;
    /*
     * The clock runs one game minute per real second while driving happens in
     * real time, so route.timeSec (real seconds at the speed limits) is already
     * the trip length in game minutes. Give the driver a generous buffer for
     * stops, fuel and rest.
     */
    const roadMinutes = Math.round(route.timeSec);
    return {
      id: `job-${day}-${offers.length}`,
      cargo,
      tons,
      from,
      to,
      distanceKm,
      roadMinutes,
      pay: offerPay(distanceKm, tons, cargo.payMul, reputation),
      deadlineMin: roadMinutes + 150,
      repReq: distanceKm >= 12 ? Math.min(5, Math.floor(distanceKm / 7)) : 0,
      overloaded: tons > LEGAL_TONS,
    };
  };

  /* Local starter run: same city, low reputation requirement. */
  const city = world.cities[Math.floor(rand() * world.cities.length)];
  if (city) {
    const from = warehouses.filter((p) => p.city === city.id)[0];
    const to = industries.filter((p) => p.city === city.id)[0];
    if (from && to) {
      const first = make(from, to);
      if (first) offers.push(first);
    }
  }

  let guard = 0;
  while (offers.length < count && guard < count * 30) {
    guard += 1;
    const from = warehouses[Math.floor(rand() * warehouses.length)];
    const to = industries[Math.floor(rand() * industries.length)];
    if (!from || !to || from.id === to.id) continue;
    const offer = make(from, to);
    if (offer) offers.push(offer);
  }
  return offers;
}

/* -------------------------------- contracts ------------------------------- */

export interface ActiveJob {
  fromId: string;
  toId: string;
  cargoId: string;
  cargoName: string;
  cargoMul: number;
  tons: number;
  distanceKm: number;
  pay: number;
  /** Absolute game clock minute when the cargo must be unloaded. */
  deadlineAt: number;
  loaded: boolean;
  parkingScore: number;
  acceptedDay: number;
}

/* --------------------------------- money ---------------------------------- */

export function formatMoney(value: number): string {
  const n = Math.round(Math.abs(value));
  const sign = value < 0 ? "-" : "";
  return `${sign}Rp${n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".")}`;
}

/** Compact money for chips and dashboards: Rp12,5 jt / Rp850 rb. */
export function formatMoneyShort(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? "-" : "";
  if (abs >= 1_000_000_000) return `${sign}Rp${(abs / 1_000_000_000).toFixed(1).replace(".", ",")} M`;
  if (abs >= 1_000_000) return `${sign}Rp${(abs / 1_000_000).toFixed(1).replace(".", ",")} jt`;
  if (abs >= 1_000) return `${sign}Rp${Math.round(abs / 1_000)} rb`;
  return `${sign}Rp${Math.round(abs)}`;
}

/** Game clock minutes to "HH:MM". */
export function formatClock(minutes: number): string {
  const m = ((Math.floor(minutes) % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  return `${String(h).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

export function formatDay(minutes: number): string {
  return `Hari ${Math.floor(minutes / 1440) + 1}`;
}

/* -------------------------------- expenses -------------------------------- */

export const FUEL_PRICE = 10_000;
export const REPAIR_PER_POINT = 45_000;
export const TOLL_FEE = 25_000;
export const OVERWEIGHT_FINE = 750_000;
export const SPEED_FINE = 350_000;
export const TOW_FEE = 1_200_000;
export const LOAN_PRINCIPAL = 30_000_000;
export const LOAN_INSTALLMENT = 1_500_000;
export const LOAN_INTEREST = 0.015;
export const START_MONEY = 4_000_000;
export const START_REPUTATION = 0;

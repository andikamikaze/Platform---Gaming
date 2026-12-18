/*
 * Handcrafted content for the Truck Simulator world: three industrial cities,
 * the toll ring that surrounds them, direct arterial links and every facility
 * (warehouses, industries, fuel, rest areas, toll gates, weigh station).
 *
 * Coordinates are metres. world.ts turns this into roads, buildings and docks.
 */
import type { RoadKind, Vec } from "./world";

export interface CitySeed {
  id: string;
  name: string;
  x: number;
  y: number;
  r: number;
  grid: { x0: number; y0: number; x1: number; y1: number; step: number };
}

export interface RoadSeed {
  id: string;
  kind: RoadKind;
  points: Vec[];
}

export interface PoiSeed {
  id: string;
  kind:
    | "warehouse"
    | "industry"
    | "fuel"
    | "rest"
    | "workshop"
    | "dealer"
    | "toll"
    | "weigh"
    | "harbor"
    | "depot";
  name: string;
  city: string | null;
  x: number;
  y: number;
  /** Side of the street the facility sits on. */
  side?: "n" | "s" | "e" | "w";
}

export const CITY_SEEDS: readonly CitySeed[] = [
  {
    id: "baruna",
    name: "Pelabuhan Baruna",
    x: 1900,
    y: 5700,
    r: 1500,
    grid: { x0: 900, y0: 4700, x1: 2900, y1: 6700, step: 400 },
  },
  {
    id: "baja",
    name: "Kota Baja",
    x: 6300,
    y: 3200,
    r: 1700,
    grid: { x0: 5100, y0: 2200, x1: 7500, y1: 4200, step: 400 },
  },
  {
    id: "tani",
    name: "Lembah Tani",
    x: 10100,
    y: 1900,
    r: 1500,
    grid: { x0: 9100, y0: 1100, x1: 11100, y1: 2700, step: 400 },
  },
];

const RING: Vec[] = [
  { x: 700, y: 6700 },
  { x: 1900, y: 6900 },
  { x: 3600, y: 7000 },
  { x: 5200, y: 6900 },
  { x: 6800, y: 6100 },
  { x: 8400, y: 5200 },
  { x: 9800, y: 4300 },
  { x: 10900, y: 3600 },
  { x: 11600, y: 2400 },
  { x: 11300, y: 1300 },
  { x: 9800, y: 700 },
  { x: 8000, y: 800 },
  { x: 6200, y: 700 },
  { x: 4400, y: 900 },
  { x: 3000, y: 1700 },
  { x: 1400, y: 2900 },
  { x: 700, y: 4600 },
  { x: 700, y: 6700 },
];

export const MAIN_ROADS: readonly RoadSeed[] = [
  { id: "ring", kind: "toll", points: RING },
  /* City connectors to the ring. */
  { id: "link-baruna-west", kind: "artery", points: [{ x: 900, y: 4700 }, { x: 700, y: 4600 }] },
  { id: "link-baruna-south", kind: "artery", points: [{ x: 1900, y: 6700 }, { x: 1900, y: 6900 }] },
  { id: "link-baja-north", kind: "artery", points: [{ x: 6300, y: 2200 }, { x: 6250, y: 1450 }, { x: 6200, y: 700 }] },
  { id: "link-tani-north", kind: "artery", points: [{ x: 10100, y: 1100 }, { x: 9800, y: 700 }] },
  { id: "link-tani-east", kind: "artery", points: [{ x: 11100, y: 2300 }, { x: 11300, y: 1300 }] },
  /* Direct intercity arterials (the short way). */
  {
    id: "artery-baruna-baja",
    kind: "artery",
    points: [
      { x: 2900, y: 5500 },
      { x: 3500, y: 5000 },
      { x: 4100, y: 4300 },
      { x: 4600, y: 3600 },
      { x: 5100, y: 3000 },
    ],
  },
  {
    id: "artery-baja-tani",
    kind: "artery",
    points: [
      { x: 7500, y: 2600 },
      { x: 8100, y: 2400 },
      { x: 8600, y: 2100 },
      { x: 9100, y: 1900 },
    ],
  },
];

/**
 * Facility placements. Coordinates sit on (or near) a street; the builder snaps
 * them to the nearest road and puts the yard and loading bay on `side`.
 */
export const POI_SEEDS: readonly PoiSeed[] = [
  /* ------------------------------- Baruna ------------------------------- */
  { id: "depot-baruna", kind: "depot", name: "Depo Baruna", city: "baruna", x: 1300, y: 5100, side: "n" },
  { id: "wh-baruna", kind: "warehouse", name: "Gudang Baruna", city: "baruna", x: 1700, y: 5100, side: "s" },
  { id: "wh-impor", kind: "warehouse", name: "Gudang Impor", city: "baruna", x: 2100, y: 6300, side: "n" },
  { id: "ind-kontainer", kind: "industry", name: "Terminal Kontainer", city: "baruna", x: 1300, y: 6100, side: "e" },
  { id: "ind-kaleng", kind: "industry", name: "Pabrik Pengalengan", city: "baruna", x: 2500, y: 5100, side: "e" },
  { id: "harbor-baruna", kind: "harbor", name: "Dermaga Baruna", city: "baruna", x: 900, y: 6700 },
  { id: "fuel-baruna", kind: "fuel", name: "SPBU Baruna", city: "baruna", x: 1300, y: 5900, side: "w" },
  { id: "fuel-pelabuhan", kind: "fuel", name: "SPBU Pelabuhan", city: "baruna", x: 2500, y: 5900, side: "e" },
  { id: "shop-baruna", kind: "workshop", name: "Bengkel Baruna", city: "baruna", x: 1700, y: 5900, side: "s" },
  { id: "dealer-baruna", kind: "dealer", name: "Dealer Truk Baruna", city: "baruna", x: 2100, y: 4700, side: "n" },

  /* -------------------------------- Baja -------------------------------- */
  { id: "depot-baja", kind: "depot", name: "Depo Baja", city: "baja", x: 6300, y: 3000, side: "e" },
  { id: "wh-baja", kind: "warehouse", name: "Gudang Baja", city: "baja", x: 5500, y: 3000, side: "w" },
  { id: "wh-semen", kind: "warehouse", name: "Gudang Semen", city: "baja", x: 7100, y: 2600, side: "n" },
  { id: "ind-baja", kind: "industry", name: "Pabrik Baja", city: "baja", x: 5900, y: 3800, side: "s" },
  { id: "ind-semen", kind: "industry", name: "Pabrik Semen", city: "baja", x: 6900, y: 3400, side: "e" },
  { id: "ind-kimia", kind: "industry", name: "Pabrik Kimia", city: "baja", x: 5500, y: 2200, side: "n" },
  { id: "fuel-baja", kind: "fuel", name: "SPBU Baja", city: "baja", x: 6300, y: 3400, side: "w" },
  { id: "fuel-industri", kind: "fuel", name: "SPBU Industri", city: "baja", x: 7100, y: 3800, side: "e" },
  { id: "shop-baja", kind: "workshop", name: "Bengkel Baja", city: "baja", x: 6100, y: 2600, side: "n" },
  { id: "dealer-baja", kind: "dealer", name: "Dealer Truk Baja", city: "baja", x: 6700, y: 3000, side: "s" },

  /* -------------------------------- Tani -------------------------------- */
  { id: "depot-tani", kind: "depot", name: "Depo Tani", city: "tani", x: 9900, y: 1900, side: "e" },
  { id: "wh-tani", kind: "warehouse", name: "Gudang Tani", city: "tani", x: 9500, y: 1900, side: "w" },
  { id: "wh-benih", kind: "warehouse", name: "Gudang Benih", city: "tani", x: 10700, y: 2300, side: "e" },
  { id: "ind-gula", kind: "industry", name: "Pabrik Gula", city: "tani", x: 9900, y: 1500, side: "n" },
  { id: "ind-padi", kind: "industry", name: "Penggilingan Padi", city: "tani", x: 10300, y: 2300, side: "s" },
  { id: "ind-pasar", kind: "industry", name: "Pasar Grosir", city: "tani", x: 9500, y: 1300, side: "w" },
  { id: "fuel-tani", kind: "fuel", name: "SPBU Tani", city: "tani", x: 9900, y: 2300, side: "w" },
  { id: "fuel-kebun", kind: "fuel", name: "SPBU Kebun", city: "tani", x: 10700, y: 1500, side: "n" },
  { id: "shop-tani", kind: "workshop", name: "Bengkel Tani", city: "tani", x: 10300, y: 1900, side: "s" },
  { id: "dealer-tani", kind: "dealer", name: "Dealer Truk Tani", city: "tani", x: 10700, y: 1900, side: "n" },

  /* ------------------------------- Highway ------------------------------ */
  { id: "rest-south", kind: "rest", name: "Rest Area Selatan", city: null, x: 5200, y: 6900 },
  { id: "fuel-rest-south", kind: "fuel", name: "SPBU Rest Selatan", city: null, x: 5330, y: 6820 },
  { id: "rest-east", kind: "rest", name: "Rest Area Timur", city: null, x: 11300, y: 1300 },
  { id: "fuel-rest-east", kind: "fuel", name: "SPBU Rest Timur", city: null, x: 11240, y: 1230 },
  { id: "rest-north", kind: "rest", name: "Rest Area Utara", city: null, x: 6200, y: 700 },
  { id: "fuel-rest-north", kind: "fuel", name: "SPBU Rest Utara", city: null, x: 6310, y: 790 },
  { id: "weigh-ring", kind: "weigh", name: "Jembatan Timbang", city: null, x: 8400, y: 5200 },

  /* ------------------------------ Toll gates ---------------------------- */
  { id: "toll-baruna-s", kind: "toll", name: "Gerbang Tol Baruna Selatan", city: null, x: 1900, y: 6820 },
  { id: "toll-baruna-w", kind: "toll", name: "Gerbang Tol Baruna Barat", city: null, x: 800, y: 4650 },
  { id: "toll-baja-n", kind: "toll", name: "Gerbang Tol Baja Utara", city: null, x: 6210, y: 850 },
  { id: "toll-tani-n", kind: "toll", name: "Gerbang Tol Tani Utara", city: null, x: 9860, y: 780 },
  { id: "toll-tani-e", kind: "toll", name: "Gerbang Tol Tani Timur", city: null, x: 11280, y: 1400 },
];

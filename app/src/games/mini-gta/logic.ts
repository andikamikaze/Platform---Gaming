/**
 * Mini GTA - pure rules, city generation and mission simulation.
 *
 * Ported from the legacy `Gaming/mini-gta.js` (MGP registrar build). This file
 * is headless: no Phaser, no DOM, no storage. Everything the scene needs lives
 * on `GtaState` as plain serialisable data, and every random choice goes through
 * the seeded mulberry32 cursor so a run is deterministic for a given seed.
 */

/* ------------------------------------------------------------------ */
/* Map constants                                                      */
/* ------------------------------------------------------------------ */

export const T = 40;
export const MW = 60;
export const MH = 42;
export const WW = MW * T;
export const WH = MH * T;
export const CAMW = 960;
export const CAMH = 640;
export const CAMPAIGN_TOTAL = 100;

/** Road columns / rows (the legacy grid). */
export const RX = [4, 13, 22, 31, 40, 49, 58] as const;
export const RY = [3, 10, 17, 24, 31, 38] as const;
export const ROAD_COLS: ReadonlySet<number> = new Set(RX);
export const ROAD_ROWS: ReadonlySet<number> = new Set(RY);

export interface DistrictStyle {
  readonly name: string;
  readonly g: string;
  readonly bc: string;
  readonly bo: string;
}

export const DISTRICTS: readonly DistrictStyle[] = [
  { name: "Industrial", g: "#4a4a41", bc: "#57534e", bo: "#8a7d70" },
  { name: "Downtown", g: "#46474f", bc: "#3b4a63", bo: "#66779a" },
  { name: "Residential", g: "#43503f", bc: "#6b4f3a", bo: "#9c7a5b" },
];

/* ------------------------------------------------------------------ */
/* Small math helpers                                                 */
/* ------------------------------------------------------------------ */

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

export function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(ax - bx, ay - by);
}

export function districtOf(y: number): number {
  return y < 11 * T ? 0 : y < 25 * T ? 1 : 2;
}

export function copCount(wanted: number): number {
  return COPS_PER[clamp(wanted, 0, 5)] ?? 0;
}

export function fareCalc(distance: number): number {
  return clamp(40 + Math.floor(distance / 25), 40, 220);
}

export function raceReward(place: number): number {
  return [0, 450, 150, 60][place] || 60;
}

export function wantedFromHeat(heat: number): number {
  return heat >= 100 ? 5 : heat >= 75 ? 4 : heat >= 50 ? 3 : heat >= 25 ? 2 : heat >= 10 ? 1 : 0;
}

/* ------------------------------------------------------------------ */
/* Seeded RNG (mulberry32, same sequence as the legacy `rng`)          */
/* ------------------------------------------------------------------ */

export interface RandomSource {
  rs: number;
}

/** One deterministic mulberry32 step; mutates the cursor like the legacy `rand`. */
export function rand(source: RandomSource): number {
  source.rs = (source.rs + 0x6d2b79f5) >>> 0;
  let t = source.rs;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** Standalone seeded RNG (used by the city and by level generation). */
export function mulberry32(seed: number): () => number {
  const source: RandomSource = { rs: seed >>> 0 };
  return () => rand(source);
}

/* ------------------------------------------------------------------ */
/* City                                                               */
/* ------------------------------------------------------------------ */

export interface PoiDef {
  readonly label: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly c: string;
  readonly door: readonly [number, number];
}

export interface Poi extends PoiDef {
  readonly dx: number;
  readonly dy: number;
  readonly cx: number;
  readonly cy: number;
}

export const POI_DEFS = {
  ammo: { label: "AMMO DEPOT", x: 7, y: 12, w: 4, h: 3, c: "#b45309", door: [9, 15.5] },
  bank: { label: "GRAND BANK", x: 33, y: 12, w: 6, h: 4, c: "#0e7490", door: [36, 16.6] },
  wheels: { label: "WHEELS", x: 7, y: 5, w: 4, h: 3, c: "#7c3aed", door: [9, 8.5] },
  ware: { label: "WAREHOUSE", x: 15, y: 5, w: 6, h: 4, c: "#9a3412", door: [18, 9.6] },
  docks: { label: "DOCKS", x: 24, y: 5, w: 6, h: 3, c: "#155e75", door: [27, 8.5] },
  bar: { label: "VINNIE'S BAR", x: 24, y: 19, w: 4, h: 3, c: "#a16207", door: [26, 22.6] },
  pd: { label: "POLICE", x: 34, y: 19, w: 4, h: 3, c: "#1d4ed8", door: [36, 22.6] },
  garage: { label: "GARAGE", x: 52, y: 19, w: 4, h: 3, c: "#4d7c0f", door: [54, 22.6] },
  mart: { label: "24-7 MART", x: 15, y: 26, w: 4, h: 3, c: "#be185d", door: [17, 29.6] },
  safe: { label: "SAFEHOUSE", x: 7, y: 33, w: 4, h: 3, c: "#334155", door: [9, 36.6] },
  depot: { label: "DEPOT", x: 15, y: 33, w: 4, h: 3, c: "#0f766e", door: [17, 36.6] },
} as const satisfies Record<string, PoiDef>;

export type PoiId = keyof typeof POI_DEFS;

export interface CityBuilding {
  x: number;
  y: number;
  w: number;
  h: number;
  c: string;
  bo?: string;
  label?: string;
  park?: boolean;
  poi?: string;
}

export interface City {
  readonly tiles: Uint8Array;
  readonly buildings: CityBuilding[];
  readonly pois: Record<string, Poi>;
}

export function poiOf(city: City, id: string): Poi | null {
  return city.pois[id] ?? null;
}

/** Tile under a grid cell: 0 road, 1 open, 2 solid building, 3 park. */
export function tileAt(city: City, c: number, r: number): number {
  if (c < 0 || r < 0 || c >= MW || r >= MH) return 2;
  return city.tiles[r * MW + c] ?? 2;
}

export function solid(city: City, x: number, y: number): boolean {
  return tileAt(city, Math.floor(x / T), Math.floor(y / T)) === 2;
}

/** Rebuilds the legacy city: road grid, districts, parks, shops and blocks. */
export function genCity(): City {
  const tiles = new Uint8Array(MW * MH);
  for (let r = 0; r < MH; r += 1) {
    for (let c = 0; c < MW; c += 1) {
      tiles[r * MW + c] = ROAD_COLS.has(c) || ROAD_ROWS.has(r) ? 0 : 1;
    }
  }

  const buildings: CityBuilding[] = [];
  const rng = mulberry32(7);
  const BC: readonly (readonly [number, number])[] = [
    [0, 3],
    [5, 12],
    [14, 21],
    [23, 30],
    [32, 39],
    [41, 48],
    [50, 57],
    [59, 59],
  ];
  const BR: readonly (readonly [number, number])[] = [
    [0, 2],
    [4, 9],
    [11, 16],
    [18, 23],
    [25, 30],
    [32, 37],
    [39, 41],
  ];
  const PARK = new Set(["41,4", "5,18", "41,25"]);
  const PB: Record<string, PoiId> = {
    "5,11": "ammo",
    "32,11": "bank",
    "5,4": "wheels",
    "14,4": "ware",
    "23,4": "docks",
    "23,18": "bar",
    "32,18": "pd",
    "50,18": "garage",
    "14,25": "mart",
    "5,32": "safe",
    "14,32": "depot",
  };

  const fill = (bx: number, by: number, bw: number, bh: number): void => {
    for (let r = by; r < by + bh; r += 1) {
      for (let c = bx; c < bx + bw; c += 1) {
        if (c >= 0 && r >= 0 && c < MW && r < MH) tiles[r * MW + c] = 2;
      }
    }
  };

  for (const [c0, c1] of BC) {
    for (const [r0, r1] of BR) {
      const key = `${c0},${r0}`;
      const cw = c1 - c0 - 1;
      const ch = r1 - r0 - 1;
      if (cw < 1 || ch < 1) continue;

      const poiId = PB[key];
      if (poiId) {
        const p = POI_DEFS[poiId];
        buildings.push({
          x: p.x * T,
          y: p.y * T,
          w: p.w * T,
          h: p.h * T,
          c: p.c,
          label: p.label,
          poi: poiId,
        });
        fill(p.x, p.y, p.w, p.h);
        continue;
      }

      const d = DISTRICTS[districtOf((r0 + 1) * T)] ?? DISTRICTS[0];
      if (!d) continue;

      if (PARK.has(key)) {
        buildings.push({
          x: (c0 + 1) * T,
          y: (r0 + 1) * T,
          w: cw * T,
          h: ch * T,
          c: "#2f5d3a",
          park: true,
        });
        for (let r = r0 + 1; r <= r1 - 1; r += 1) {
          for (let c = c0 + 1; c <= c1 - 1; c += 1) tiles[r * MW + c] = 3;
        }
        continue;
      }

      const put = (bx: number, by: number, bw: number, bh: number): void => {
        if (bw < 2 || bh < 1) return;
        buildings.push({ x: bx * T, y: by * T, w: bw * T, h: bh * T, c: d.bc, bo: d.bo });
        fill(bx, by, bw, bh);
      };
      const m = (): number => (rng() < 0.5 ? 1 : 0);

      if (cw >= 6 && ch >= 4) {
        const ac = c0 + 1 + ((cw / 2) | 0);
        const ar = r0 + 1 + ((ch / 2) | 0);
        put(c0 + 1 + m(), r0 + 1 + m(), ac - c0 - 1 - m(), ar - r0 - 1 - m());
        put(ac + 1 + m(), r0 + 1 + m(), c1 - ac - 1 - m(), ar - r0 - 1 - m());
        put(c0 + 1 + m(), ar + 1 + m(), ac - c0 - 1 - m(), r1 - ar - 1 - m());
        put(ac + 1 + m(), ar + 1 + m(), c1 - ac - 1 - m(), r1 - ar - 1 - m());
      } else {
        put(c0 + 1 + m(), r0 + 1, cw - m(), ch);
      }
    }
  }

  const pois: Record<string, Poi> = {};
  for (const key of Object.keys(POI_DEFS) as PoiId[]) {
    const p = POI_DEFS[key];
    pois[key] = {
      ...p,
      dx: p.door[0] * T,
      dy: p.door[1] * T,
      cx: (p.x + p.w / 2) * T,
      cy: (p.y + p.h / 2) * T,
    };
  }

  return { tiles, buildings, pois };
}

/* ------------------------------------------------------------------ */
/* Weapons, vehicles, heat                                            */
/* ------------------------------------------------------------------ */

export interface WeaponSpec {
  readonly id: string;
  readonly label: string;
  readonly dmg: number;
  readonly cd: number;
  readonly rng: number;
  readonly pel: number;
}

export const WEAPONS: readonly WeaponSpec[] = [
  { id: "fist", label: "Fists", dmg: 14, cd: 0.42, rng: 36, pel: 0 },
  { id: "pistol", label: "Pistol", dmg: 11, cd: 0.34, rng: 280, pel: 1 },
  { id: "shotgun", label: "Shotgun", dmg: 9, cd: 0.85, rng: 200, pel: 4 },
  { id: "smg", label: "SMG", dmg: 7, cd: 0.11, rng: 250, pel: 1 },
];

export interface VehicleSpec {
  readonly id: string;
  readonly label: string;
  readonly max: number;
  readonly acc: number;
  readonly turn: number;
  readonly hp: number;
  readonly w: number;
  readonly h: number;
  readonly price: number;
  readonly col: string;
}

export const VEHICLES: readonly VehicleSpec[] = [
  { id: "sedan", label: "Sedan", max: 260, acc: 180, turn: 2.4, hp: 90, w: 40, h: 20, price: 800, col: "#94a3b8" },
  { id: "sports", label: "Sports Car", max: 360, acc: 270, turn: 2.8, hp: 70, w: 40, h: 18, price: 2500, col: "#ef4444" },
  { id: "moto", label: "Motorcycle", max: 310, acc: 250, turn: 3.5, hp: 45, w: 26, h: 12, price: 900, col: "#22d3ee" },
  { id: "van", label: "Van", max: 220, acc: 150, turn: 2.0, hp: 130, w: 44, h: 24, price: 1500, col: "#f59e0b" },
  { id: "truck", label: "Truck", max: 180, acc: 110, turn: 1.6, hp: 220, w: 54, h: 26, price: 1800, col: "#84cc16" },
];

export const HEAT = {
  shot: 4,
  jack: 6,
  jackcar: 15,
  hitciv: 6,
  killciv: 22,
  hitgang: 2,
  killgang: 4,
  hitcop: 12,
  killcop: 35,
  rob: 70,
} as const;

export const COPS_PER: readonly number[] = [0, 1, 2, 4, 6, 8];

export interface Vec {
  x: number;
  y: number;
}

/* ------------------------------------------------------------------ */
/* Mission templates (legacy MISSIONS)                                */
/* ------------------------------------------------------------------ */

export type StepKind = "goto" | "car" | "drive" | "kill" | "evade" | "rob" | "hold";

export interface MissionStep {
  k: StepKind;
  poi?: string;
  r?: number;
  t: string;
  n?: number;
  sec?: number;
}

export interface MissionDef {
  name: string;
  brief: string;
  reward: number;
  time?: number;
  car?: readonly [string, number, number];
  protect?: boolean;
  failBust?: boolean;
  heat?: number;
  ambush?: number;
  steps: MissionStep[];
  levelNum?: number;
}

export const MISSIONS: readonly MissionDef[] = [
  {
    name: "First Contact",
    brief: "Vinnie has work for a newcomer. Meet him at the bar in Downtown.",
    reward: 200,
    steps: [{ k: "goto", poi: "bar", r: 60, t: "Meet Vinnie at the bar" }],
  },
  {
    name: "Vehicle Theft",
    brief: "A client wants a clean sedan. Steal the marked car and drop it at the garage.",
    reward: 350,
    car: ["sedan", 22.5, 34],
    protect: true,
    steps: [
      { k: "car", t: "Steal the marked sedan" },
      { k: "drive", poi: "garage", r: 65, t: "Deliver the sedan to the garage" },
    ],
  },
  {
    name: "Package Delivery",
    brief: "Grab Vinnie's package and make two drops before the clock runs out.",
    reward: 400,
    time: 100,
    steps: [
      { k: "goto", poi: "ware", r: 60, t: "Pick up the package at the warehouse" },
      { k: "goto", poi: "docks", r: 60, t: "Drop one at the docks" },
      { k: "goto", poi: "bank", r: 60, t: "Drop two at the bank" },
    ],
  },
  {
    name: "Street Trouble",
    brief: "A crew is muscling in on Vinnie's turf. Clear the industrial lot.",
    reward: 500,
    steps: [{ k: "kill", n: 4, t: "Take out the crew" }],
  },
  {
    name: "Getaway Driver",
    brief: "Vinnie needs a ride out, fast. Get the van to the docks before the heat lands.",
    reward: 600,
    time: 110,
    car: ["van", 26, 24.5],
    heat: 20,
    protect: true,
    failBust: true,
    steps: [
      { k: "car", t: "Get into Vinnie's van" },
      { k: "drive", poi: "docks", r: 65, t: "Drive the van to the docks" },
    ],
  },
  {
    name: "Bank Robbery",
    brief: "Crack the vault at Grand Bank, then disappear before the city closes in.",
    reward: 1000,
    failBust: true,
    steps: [
      { k: "rob", poi: "bank", r: 80, sec: 5, t: "Crack the vault - stay close" },
      { k: "evade", t: "Lose the cops" },
    ],
  },
  {
    name: "Police Chase",
    brief: "A marked unit made your face. Shake the entire force.",
    reward: 700,
    heat: 60,
    failBust: true,
    steps: [{ k: "evade", t: "Lose the cops" }],
  },
  {
    name: "Gang Territory",
    brief: "Take the warehouse block for Vinnie and hold it.",
    reward: 800,
    steps: [
      { k: "kill", n: 6, t: "Wipe out the gang" },
      { k: "hold", poi: "ware", r: 85, sec: 8, t: "Hold the block" },
    ],
  },
  {
    name: "High Value Target",
    brief: "An armored truck sits at the warehouse. Bring it to the safehouse in one piece.",
    reward: 900,
    car: ["truck", 18, 10.5],
    protect: true,
    failBust: true,
    ambush: 5,
    steps: [
      { k: "car", t: "Steal the armored truck" },
      { k: "drive", poi: "safe", r: 65, t: "Deliver the truck to the safehouse" },
    ],
  },
  {
    name: "Final Job",
    brief: "Hit the warehouse crew, jack their truck and dump it at the docks. Last job.",
    reward: 2000,
    time: 180,
    car: ["truck", 18, 10.5],
    protect: true,
    failBust: true,
    heat: 40,
    steps: [
      { k: "kill", n: 8, t: "Clear the warehouse crew" },
      { k: "car", t: "Steal the crew's truck" },
      { k: "drive", poi: "docks", r: 65, t: "Dump the truck at the docks" },
    ],
  },
];

/* ------------------------------------------------------------------ */
/* Level payload + mission expansion                                  */
/* ------------------------------------------------------------------ */

/**
 * Plain level payload. Levels 1-100 come from the legacy campaign formula
 * (10 mission templates x 10 tiers); 101+ come from the endless generator.
 */
export interface MiniGtaLevelData {
  readonly id: number;
  readonly name: string;
  readonly base: number;
  readonly rewardMul: number;
  readonly timeMul: number;
  readonly heatAdd: number;
  readonly enemyMul: number;
  readonly endless?: boolean;
}

/** Ported legacy `missionForLevel`: expands a template with tier multipliers. */
export function missionForLevel(def: MiniGtaLevelData): MissionDef {
  const src = MISSIONS[def.base] ?? MISSIONS[0];
  if (!src) throw new Error("Mini GTA has no mission templates");
  const mission: MissionDef = {
    ...src,
    name: def.name,
    levelNum: def.id,
    reward: Math.round(src.reward * def.rewardMul),
    steps: src.steps.map((step) => ({ ...step })),
  };
  if (src.time) mission.time = Math.max(30, Math.round(src.time * def.timeMul));
  mission.heat = (src.heat ?? 0) + def.heatAdd;
  if (src.ambush) mission.ambush = Math.max(1, Math.round(src.ambush * def.enemyMul));
  for (const step of mission.steps) {
    if (step.n) step.n = Math.max(1, Math.round(step.n * def.enemyMul));
    if (step.sec) step.sec = Math.round(step.sec * Math.min(2, def.enemyMul));
  }
  return mission;
}

/* ------------------------------------------------------------------ */
/* Runtime entities                                                   */
/* ------------------------------------------------------------------ */

export interface Vehicle {
  id: number;
  x: number;
  y: number;
  ang: number;
  spd: number;
  hp: number;
  spec: VehicleSpec;
  ai: "traffic" | "race" | null;
  owned: boolean;
  mission: boolean;
  axis: "x" | "y";
  dir: number;
  rcp: number;
  done: boolean;
  dead?: boolean;
  stuck?: number;
}

export type NpcKind = "civ" | "gang" | "cop";

export interface Npc {
  kind: NpcKind;
  x: number;
  y: number;
  hp: number;
  tx: number;
  ty: number;
  cd: number;
  flee: number;
  col?: string;
  aggro?: boolean;
  gun?: boolean;
  m?: boolean;
  dead?: boolean;
  blocked?: boolean;
}

export interface Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  dmg: number;
  life: number;
  who: "p" | "e";
  dead?: boolean;
}

export interface Fx {
  x: number;
  y: number;
  t: number;
  dur: number;
  c: string;
  r: number;
}

export interface Pickup {
  x: number;
  y: number;
  v: number;
  on: boolean;
  t: number;
  temp: boolean;
}

export interface MissionState {
  d: MissionDef;
  si: number;
  killed: number;
  prog: number;
  t: number;
  car: Vehicle | null;
  next: boolean;
  startT: number;
}

export type SideState =
  | { kind: "race"; cp: number }
  | { kind: "taxi"; fare: number; phase: number; wait: number; taxi: Vehicle }
  | { kind: "deliv"; drop: number; phase: number; t: number };

export interface CheatFlags {
  god: boolean;
  noHeat: boolean;
  noCops: boolean;
  infiniteAmmo: boolean;
}

export type SfxName = "shot" | "shotgun" | "hit" | "boom" | "cash" | "job" | "siren" | "door";

export type GtaEvent =
  | { type: "sfx"; name: SfxName }
  | { type: "toast"; text: string }
  | { type: "at-bar" }
  | { type: "mission-complete"; level: number; name: string; reward: number; seconds: number }
  | { type: "mission-failed"; reason: string }
  | { type: "dead" }
  | { type: "busted"; fine: number }
  | { type: "campaign-complete" };

export interface GtaState extends RandomSource {
  seed: number;
  city: City;
  time: number;

  money: number;
  hp: number;
  armor: number;
  medkits: number;
  weapons: string[];
  cur: number;
  ammo: Record<string, number>;
  done: number;
  ownedCars: string[];
  kills: number;
  earned: number;

  px: number;
  py: number;
  dirX: number;
  dirY: number;
  heat: number;
  lastCrime: number;
  arrest: number;
  car: Vehicle | null;
  fireCd: number;
  hitCd: number;

  vehs: Vehicle[];
  npcs: Npc[];
  bullets: Bullet[];
  fxs: Fx[];
  pickups: Pickup[];

  mission: MissionState | null;
  side: SideState | null;

  offerCd: number;
  copCd: number;
  civCd: number;
  shotHeatAt: number;
  sideCd: number;

  cheats: CheatFlags;
  down: boolean;
  cheatUsed: boolean;
  hintUntil: number;
  nextVehicleId: number;
  events: GtaEvent[];
}

export interface InputState {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
  fire: boolean;
}

export const EMPTY_INPUT: InputState = {
  up: false,
  down: false,
  left: false,
  right: false,
  fire: false,
};

/* ------------------------------------------------------------------ */
/* Events                                                             */
/* ------------------------------------------------------------------ */

export function emit(st: GtaState, event: GtaEvent): void {
  st.events.push(event);
}

export function sfx(st: GtaState, name: SfxName): void {
  emit(st, { type: "sfx", name });
}

export function toast(st: GtaState, text: string): void {
  emit(st, { type: "toast", text });
}

export function pushFx(st: GtaState, x: number, y: number, c: string, r: number, dur: number): void {
  st.fxs.push({ x, y, t: 0, dur, c, r });
}

/* ------------------------------------------------------------------ */
/* Vehicle helpers                                                    */
/* ------------------------------------------------------------------ */

export function makeVehicle(
  st: GtaState,
  spec: VehicleSpec,
  x: number,
  y: number,
  ang: number,
  options: { ai?: "traffic" | "race" | null; owned?: boolean; mission?: boolean } = {},
): Vehicle {
  const vehicle: Vehicle = {
    id: st.nextVehicleId++,
    x,
    y,
    ang,
    spd: 0,
    hp: spec.hp,
    spec,
    ai: options.ai ?? null,
    owned: options.owned ?? false,
    mission: options.mission ?? false,
    axis: "x",
    dir: 1,
    rcp: 0,
    done: false,
  };
  return vehicle;
}

export function steerSign(x: number, y: number, ang: number, tx: number, ty: number): number {
  let d = Math.atan2(ty - y, tx - x) - ang;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d > 0.12 ? 1 : d < -0.12 ? -1 : 0;
}

export function vehStep(v: Vehicle, throttle: number, steer: number, dt: number): Vehicle {
  const s = v.spec;
  v.spd = clamp(v.spd + throttle * s.acc * dt, -s.max * 0.45, s.max);
  if (!throttle) v.spd *= Math.max(0, 1 - 1.8 * dt);
  v.ang += steer * s.turn * dt * Math.min(1, Math.abs(v.spd) / 110) * (v.spd < 0 ? -1 : 1);
  v.x += Math.cos(v.ang) * v.spd * dt;
  v.y += Math.sin(v.ang) * v.spd * dt;
  return v;
}

/* ------------------------------------------------------------------ */
/* Spawning                                                           */
/* ------------------------------------------------------------------ */

export function walkTile(st: GtaState, x: number, y: number, rMin: number, rMax: number): Vec | null {
  for (let i = 0; i < 40; i += 1) {
    const a = rand(st) * Math.PI * 2;
    const r = rMin + rand(st) * (rMax - rMin);
    const x2 = clamp(x + Math.cos(a) * r, 30, WW - 30);
    const y2 = clamp(y + Math.sin(a) * r, 30, WH - 30);
    const v = tileAt(st.city, Math.floor(x2 / T), Math.floor(y2 / T));
    if (v === 1 || v === 3) return { x: x2, y: y2 };
  }
  return null;
}

export function roadPoint(
  st: GtaState,
  x: number,
  y: number,
  rMin: number,
  rMax: number,
): { x: number; y: number; c: number; r: number } | null {
  for (let i = 0; i < 40; i += 1) {
    const a = rand(st) * Math.PI * 2;
    const r = rMin + rand(st) * (rMax - rMin);
    const x2 = clamp(x + Math.cos(a) * r, T, WW - T);
    const y2 = clamp(y + Math.sin(a) * r, T, WH - T);
    const c = Math.floor(x2 / T);
    const rr = Math.floor(y2 / T);
    if (ROAD_COLS.has(c) || ROAD_ROWS.has(rr)) return { x: x2, y: y2, c, r: rr };
  }
  return null;
}

export function spawnCiv(st: GtaState, nearPlayer: boolean): void {
  const p = walkTile(
    st,
    st.px,
    st.py,
    nearPlayer ? 320 : 60,
    nearPlayer ? 750 : WW * 0.7,
  );
  if (!p) return;
  const colors = ["#e2e8f0", "#fcd34d", "#a5b4fc", "#f9a8d4", "#86efac"];
  st.npcs.push({
    kind: "civ",
    x: p.x,
    y: p.y,
    hp: 30,
    tx: p.x,
    ty: p.y,
    cd: 0,
    flee: 0,
    col: colors[(rand(st) * colors.length) | 0] ?? "#e2e8f0",
  });
}

export function spawnGang(st: GtaState, m: boolean, at?: Vec): void {
  const ware = st.city.pois["ware"];
  const base = at ?? { x: ware?.dx ?? 0, y: ware?.dy ?? 0 };
  const p = walkTile(st, base.x, base.y, 40, 190) ?? base;
  st.npcs.push({
    kind: "gang",
    x: p.x,
    y: p.y,
    hp: 60,
    tx: p.x,
    ty: p.y,
    cd: 1,
    flee: 0,
    aggro: m,
    gun: rand(st) < 0.4,
    m,
  });
}

export function spawnCop(st: GtaState): void {
  const p = roadPoint(st, st.px, st.py, 380, 700);
  if (!p) return;
  st.npcs.push({
    kind: "cop",
    x: p.x,
    y: p.y,
    hp: 80,
    tx: p.x,
    ty: p.y,
    cd: 1.5,
    flee: 0,
  });
}

export function spawnTraffic(st: GtaState): void {
  const p = roadPoint(st, st.px, st.py, 480, 950);
  if (!p) return;
  const axis = ROAD_COLS.has(p.c) && rand(st) < 0.5 ? "x" : ROAD_ROWS.has(p.r) ? "y" : "x";
  const spec = VEHICLES[(rand(st) * 3) | 0] ?? VEHICLES[0];
  if (!spec) return;
  const v = makeVehicle(st, spec, p.x, p.y, 0, { ai: "traffic" });
  if (axis === "x") {
    v.dir = rand(st) < 0.5 ? 1 : -1;
    v.ang = v.dir > 0 ? 0 : Math.PI;
  } else {
    v.axis = "y";
    v.dir = rand(st) < 0.5 ? 1 : -1;
    v.ang = v.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
  }
  v.spd = 120;
  st.vehs.push(v);
}

/* ------------------------------------------------------------------ */
/* World creation                                                     */
/* ------------------------------------------------------------------ */

export const PARKED: readonly (readonly [number, number, number])[] = [
  [4.7, 7, 1],
  [4.7, 20, 0],
  [13.3, 8, 0],
  [13.3, 33, 1],
  [22.7, 13, 0],
  [22.7, 34, 1],
  [31.3, 7, 1],
  [31.3, 27, 0],
  [40.7, 13, 1],
  [40.7, 34, 0],
  [49.3, 12, 1],
  [49.3, 33, 0],
  [10, 17.4, 2],
  [26, 17.4, 2],
  [44, 17.4, 3],
  [55, 17.4, 2],
  [10, 31.4, 3],
  [44, 31.4, 2],
];

export const CASH: readonly (readonly [number, number])[] = [
  [13.5, 7],
  [22.5, 7],
  [40.5, 7],
  [13.5, 21],
  [31.5, 13],
  [49.5, 21],
  [22.5, 28],
  [40.5, 28],
  [13.5, 35],
  [49.5, 35],
];

/**
 * Fresh run. `done` is the number of campaign levels already completed (the
 * progress file stores the next unlocked level as `done + 1`).
 */
export function newGame(seed: number, done = 0, city: City = genCity()): GtaState {
  const st: GtaState = {
    seed: seed >>> 0,
    rs: seed >>> 0,
    city,
    time: 0,
    money: 300,
    hp: 100,
    armor: 0,
    medkits: 1,
    weapons: ["fist", "pistol"],
    cur: 1,
    ammo: { pistol: 48, shotgun: 0, smg: 0 },
    done: Math.max(0, Math.floor(done)),
    ownedCars: [],
    kills: 0,
    earned: 0,
    px: (city.pois["bar"]?.dx ?? 0) + 60,
    py: (city.pois["bar"]?.dy ?? 0) + 30,
    dirX: 1,
    dirY: 0,
    heat: 0,
    lastCrime: -99,
    arrest: 0,
    car: null,
    fireCd: 0,
    hitCd: 0,
    vehs: [],
    npcs: [],
    bullets: [],
    fxs: [],
    pickups: [],
    mission: null,
    side: null,
    offerCd: 0,
    copCd: 0,
    civCd: 0,
    shotHeatAt: 0,
    sideCd: 0,
    cheats: { god: false, noHeat: false, noCops: false, infiniteAmmo: false },
    down: false,
    cheatUsed: false,
    hintUntil: 0,
    nextVehicleId: 1,
    events: [],
  };

  PARKED.forEach((p, i) => {
    const spec = VEHICLES[i % VEHICLES.length] ?? VEHICLES[0];
    if (!spec) return;
    st.vehs.push(
      makeVehicle(st, spec, p[0] * T, p[1] * T, [Math.PI / 2, -Math.PI / 2, 0, Math.PI][p[2]] ?? 0),
    );
  });
  st.pickups = CASH.map((c, i) => ({
    x: c[0] * T,
    y: c[1] * T,
    v: 15 + ((i * 7) % 26),
    on: true,
    t: 0,
    temp: false,
  }));
  for (let i = 0; i < 12; i += 1) spawnCiv(st, false);
  for (let i = 0; i < 5; i += 1) spawnGang(st, false);
  return st;
}

/* ------------------------------------------------------------------ */
/* Player actions                                                     */
/* ------------------------------------------------------------------ */

export function addHeat(st: GtaState, amount: number): void {
  if (st.cheats.noHeat) return;
  const before = wantedFromHeat(st.heat);
  st.heat = Math.min(130, st.heat + amount);
  st.lastCrime = st.time;
  if (wantedFromHeat(st.heat) > before) sfx(st, "siren");
}

export function enterCar(st: GtaState, v: Vehicle): void {
  if (v.ai === "traffic") {
    st.npcs.push({
      kind: "civ",
      x: v.x,
      y: v.y,
      hp: 30,
      tx: v.x,
      ty: v.y,
      cd: 0,
      flee: 3.5,
      col: "#e2e8f0",
    });
    addHeat(st, HEAT.jackcar);
  } else if (!v.owned) {
    addHeat(st, HEAT.jack);
  }
  v.ai = null;
  st.car = v;
  sfx(st, "door");
}

export function exitCar(st: GtaState): void {
  const v = st.car;
  if (!v) return;
  const a = v.ang + Math.PI / 2;
  let ex = v.x + Math.cos(a) * (v.spec.h / 2 + 16);
  let ey = v.y + Math.sin(a) * (v.spec.h / 2 + 16);
  if (solid(st.city, ex, ey)) {
    ex = v.x - Math.cos(a) * (v.spec.h / 2 + 16);
    ey = v.y - Math.sin(a) * (v.spec.h / 2 + 16);
  }
  if (solid(st.city, ex, ey)) {
    ex = v.x - Math.cos(v.ang) * (v.spec.w / 2 + 18);
    ey = v.y - Math.sin(v.ang) * (v.spec.w / 2 + 18);
  }
  st.px = ex;
  st.py = ey;
  st.dirX = Math.cos(v.ang);
  st.dirY = Math.sin(v.ang);
  st.car = null;
  v.spd = 0;
  sfx(st, "door");
}

export function swapWeapon(st: GtaState): void {
  for (let i = 1; i <= WEAPONS.length; i += 1) {
    const n = (st.cur + i) % WEAPONS.length;
    const w = WEAPONS[n];
    if (w && st.weapons.includes(w.id)) {
      st.cur = n;
      break;
    }
  }
  sfx(st, "door");
}

export function useMedkit(st: GtaState): boolean {
  if (st.medkits <= 0) {
    toast(st, "No medkits. Buy some at the 24-7 Mart.");
    return false;
  }
  if (st.hp >= 100) {
    toast(st, "Health is already full.");
    return false;
  }
  st.medkits -= 1;
  st.hp = Math.min(100, st.hp + 60);
  sfx(st, "cash");
  toast(st, "Medkit used.");
  return true;
}

export type ShopId = "ammo" | "wheels" | "mart";

export interface ShopItem {
  readonly id: string;
  readonly label: string;
  readonly price: number;
}

export interface ShopDef {
  readonly title: string;
  readonly items: readonly ShopItem[];
}

export const SHOPS: Record<ShopId, ShopDef> = {
  ammo: {
    title: "Ammo Depot - Weapon Shop",
    items: [
      { id: "shotgun", label: "Shotgun + 16 shells", price: 600 },
      { id: "smg", label: "SMG + 60 rounds", price: 1300 },
      { id: "a_pistol", label: "Pistol ammo x24", price: 60 },
      { id: "a_shotgun", label: "Shotgun shells x16", price: 90 },
      { id: "a_smg", label: "SMG ammo x60", price: 130 },
    ],
  },
  wheels: {
    title: "Wheels - Vehicle Shop",
    items: VEHICLES.map((v) => ({
      id: `v_${v.id}`,
      label: `${v.label}, delivered at the door`,
      price: v.price,
    })),
  },
  mart: {
    title: "24-7 Mart - General Shop",
    items: [
      { id: "medkit", label: "Medkit, heals 60 (key M)", price: 150 },
      { id: "armor", label: "Body armor, absorbs hits", price: 300 },
      { id: "plates", label: "Fake plates, clears heat", price: 400 },
    ],
  },
};

/** Shop whose door is within reach, or null. */
export function nearbyShop(st: GtaState): ShopId | null {
  for (const id of ["ammo", "wheels", "mart"] as const) {
    const p = st.city.pois[id];
    if (p && dist(st.px, st.py, p.dx, p.dy) < 55) return id;
  }
  return null;
}

/** Use key: leave the car, open a shop door, or enter the nearest car. */
export function doUse(st: GtaState): ShopId | null {
  if (st.car) {
    exitCar(st);
    return null;
  }
  const shop = nearbyShop(st);
  if (shop) {
    sfx(st, "door");
    return shop;
  }
  let best: Vehicle | null = null;
  let bestDistance = 62;
  for (const v of st.vehs) {
    const d = dist(st.px, st.py, v.x, v.y);
    if (d < bestDistance) {
      bestDistance = d;
      best = v;
    }
  }
  if (best) enterCar(st, best);
  return null;
}

export interface BuyResult {
  ok: boolean;
  message: string;
}

export function buyItem(st: GtaState, shop: ShopId, id: string): BuyResult {
  const item = SHOPS[shop].items.find((entry) => entry.id === id);
  if (!item) return { ok: false, message: "Unknown item." };
  if (st.money < item.price) return { ok: false, message: "Not enough cash." };
  let message = "Purchased.";
  if (id === "shotgun" || id === "smg") {
    if (st.weapons.includes(id)) return { ok: false, message: "Already owned." };
    st.weapons.push(id);
    st.ammo[id] = (st.ammo[id] ?? 0) + (id === "shotgun" ? 16 : 60);
    message = "Weapon purchased.";
  } else if (id === "a_pistol") st.ammo["pistol"] = (st.ammo["pistol"] ?? 0) + 24;
  else if (id === "a_shotgun") st.ammo["shotgun"] = (st.ammo["shotgun"] ?? 0) + 16;
  else if (id === "a_smg") st.ammo["smg"] = (st.ammo["smg"] ?? 0) + 60;
  else if (id === "medkit") {
    if (st.medkits >= 5) return { ok: false, message: "You can carry five medkits." };
    st.medkits += 1;
  } else if (id === "armor") {
    st.armor = 120;
    message = "Armor equipped.";
  } else if (id === "plates") {
    st.heat = 0;
    message = "Plates swapped. Heat is off.";
  } else if (id.startsWith("v_")) {
    const spec = VEHICLES.find((v) => `v_${v.id}` === id);
    const wheels = st.city.pois["wheels"];
    if (!spec || !wheels) return { ok: false, message: "Vehicle unavailable." };
    st.vehs.push(makeVehicle(st, spec, wheels.dx, wheels.dy + 60, 0, { owned: true }));
    if (!st.ownedCars.includes(spec.id)) st.ownedCars.push(spec.id);
    message = `${spec.label} delivered at the door.`;
  }
  st.money -= item.price;
  sfx(st, "cash");
  return { ok: true, message };
}

/* ------------------------------------------------------------------ */
/* Combat                                                             */
/* ------------------------------------------------------------------ */

export function fire(st: GtaState): void {
  const w = WEAPONS[st.cur];
  if (!w) return;

  if (w.pel === 0) {
    st.fireCd = w.cd;
    let hitAny = false;
    for (const n of st.npcs) {
      const d = dist(st.px, st.py, n.x, n.y);
      if (d < w.rng && d > 0.01) {
        const dot = ((n.x - st.px) / d) * st.dirX + ((n.y - st.py) / d) * st.dirY;
        if (dot > 0.35) {
          hitNpc(st, n, w.dmg, true);
          hitAny = true;
          break;
        }
      }
    }
    if (!hitAny) {
      for (const v of st.vehs) {
        if (v !== st.car && !v.dead && dist(st.px, st.py, v.x, v.y) < w.rng) {
          damageVehicle(st, v, 6);
          break;
        }
      }
    }
    sfx(st, "hit");
    return;
  }

  if (!st.cheats.infiniteAmmo && (st.ammo[w.id] ?? 0) <= 0) {
    toast(st, `Out of ammo for the ${w.label}.`);
    st.fireCd = 0.4;
    return;
  }
  if (!st.cheats.infiniteAmmo) st.ammo[w.id] = (st.ammo[w.id] ?? 0) - 1;
  st.fireCd = w.cd;
  const base = Math.atan2(st.dirY, st.dirX);
  for (let i = 0; i < w.pel; i += 1) {
    const a = base + (i - (w.pel - 1) / 2) * 0.09 + (rand(st) - 0.5) * 0.05;
    st.bullets.push({
      x: st.px + Math.cos(a) * 12,
      y: st.py + Math.sin(a) * 12,
      vx: Math.cos(a) * 640,
      vy: Math.sin(a) * 640,
      dmg: w.dmg,
      life: w.rng / 640,
      who: "p",
    });
  }
  st.fxs.push({ x: st.px + st.dirX * 14, y: st.py + st.dirY * 14, t: 0, dur: 0.06, c: "#fde047", r: 5 });
  sfx(st, w.id === "shotgun" ? "shotgun" : "shot");
  for (const n of st.npcs) {
    if (n.kind === "civ" && dist(st.px, st.py, n.x, n.y) < 300) n.flee = 3;
  }
  if (st.time - st.shotHeatAt > 1.6) {
    st.shotHeatAt = st.time;
    addHeat(st, HEAT.shot);
  }
}

export function hitNpc(st: GtaState, n: Npc, dmg: number, byPlayer: boolean): void {
  n.hp -= dmg;
  if (n.kind === "civ") n.flee = 3.5;
  if (n.kind === "gang") n.aggro = true;
  if (n.hp <= 0) {
    n.dead = true;
    st.fxs.push({ x: n.x, y: n.y, t: 0, dur: 0.4, c: "#94a3b8", r: 14 });
    if (byPlayer) {
      st.kills += 1;
      if (n.kind === "civ") addHeat(st, HEAT.killciv);
      else if (n.kind === "cop") addHeat(st, HEAT.killcop);
      else if (n.kind === "gang") {
        addHeat(st, HEAT.killgang);
        st.pickups.push({
          x: n.x,
          y: n.y,
          v: 15 + ((rand(st) * 26) | 0),
          on: true,
          t: 0,
          temp: true,
        });
      }
    }
    if (st.mission && n.m) st.mission.killed += 1;
  } else if (byPlayer && n.kind === "cop") addHeat(st, HEAT.hitcop);
  else if (byPlayer && n.kind === "civ") addHeat(st, HEAT.hitciv);
}

export function damagePlayer(st: GtaState, dmg: number): void {
  if (st.cheats.god) return;
  let d = dmg;
  if (st.armor > 0) {
    const absorbed = Math.min(st.armor, d * 0.6);
    st.armor -= absorbed;
    d -= absorbed;
  }
  st.hp -= d;
  if (st.hp <= 0 && !st.down) {
    st.hp = 0;
    st.down = true;
    sfx(st, "boom");
    if (st.mission) failMission(st, "You got wasted.");
    else emit(st, { type: "dead" });
  }
}

export function damageVehicle(st: GtaState, v: Vehicle, dmg: number): void {
  v.hp -= dmg;
  if (v.hp > 0 || v.dead) return;
  v.dead = true;
  st.fxs.push({ x: v.x, y: v.y, t: 0, dur: 0.6, c: "#f97316", r: 46 });
  sfx(st, "boom");
  for (const n of st.npcs) {
    if (!n.dead && dist(v.x, v.y, n.x, n.y) < 70) hitNpc(st, n, 45, v === st.car);
  }
  if (v === st.car) {
    st.car = null;
    st.px = v.x + 24;
    st.py = v.y + 24;
    if (solid(st.city, st.px, st.py)) {
      st.px = v.x - 24;
      st.py = v.y - 24;
    }
    damagePlayer(st, 50);
  } else if (!st.car && dist(v.x, v.y, st.px, st.py) < 70) {
    damagePlayer(st, 30);
  }
}

/* ------------------------------------------------------------------ */
/* Simulation                                                         */
/* ------------------------------------------------------------------ */

export function updatePlayer(st: GtaState, dt: number, input: InputState): void {
  st.fireCd -= dt;
  st.hitCd -= dt;
  if (st.car) {
    const v = st.car;
    vehStep(v, input.up ? 1 : input.down ? -1 : 0, (input.right ? 1 : 0) - (input.left ? 1 : 0), dt);
    st.px = v.x;
    st.py = v.y;
    st.dirX = Math.cos(v.ang);
    st.dirY = Math.sin(v.ang);
  } else {
    let vx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    let vy = (input.down ? 1 : 0) - (input.up ? 1 : 0);
    if (vx !== 0 || vy !== 0) {
      const length = Math.hypot(vx, vy);
      vx /= length;
      vy /= length;
      st.dirX = vx;
      st.dirY = vy;
      const nx = st.px + vx * 172 * dt;
      const ny = st.py + vy * 172 * dt;
      if (!solid(st.city, nx + (vx > 0 ? 8 : vx < 0 ? -8 : 0), st.py)) st.px = nx;
      if (!solid(st.city, st.px, ny + (vy > 0 ? 8 : vy < 0 ? -8 : 0))) st.py = ny;
    }
    if (input.fire && st.fireCd <= 0) fire(st);
  }
  st.px = clamp(st.px, 12, WW - 12);
  st.py = clamp(st.py, 12, WH - 12);
}

export function trafficAI(st: GtaState, v: Vehicle, dt: number): void {
  const c = Math.floor(v.x / T);
  const r = Math.floor(v.y / T);
  const ahead = tileAt(
    st.city,
    Math.floor((v.x + Math.cos(v.ang) * 62) / T),
    Math.floor((v.y + Math.sin(v.ang) * 62) / T),
  );
  let throttle = 0.5;
  let mustTurn = ahead !== 0;
  if (ROAD_COLS.has(c) && ROAD_ROWS.has(r) && mustTurn) {
    const opts: [("x" | "y"), number][] = [];
    if (tileAt(st.city, c + 1, r) === 0) opts.push(["x", 1]);
    if (tileAt(st.city, c - 1, r) === 0) opts.push(["x", -1]);
    if (tileAt(st.city, c, r + 1) === 0) opts.push(["y", 1]);
    if (tileAt(st.city, c, r - 1) === 0) opts.push(["y", -1]);
    const pick = opts.length ? opts[(rand(st) * opts.length) | 0] : null;
    if (pick) {
      v.axis = pick[0];
      v.dir = pick[1];
      mustTurn = false;
    }
  }
  if (mustTurn) throttle = -1;
  const want =
    v.axis === "x"
      ? v.dir > 0
        ? 0
        : Math.PI
      : v.dir > 0
        ? Math.PI / 2
        : -Math.PI / 2;
  const st1 = steerSign(v.x, v.y, v.ang, v.x + Math.cos(want) * 40, v.y + Math.sin(want) * 40);
  if (st1) throttle = 0.12;
  const pd = dist(v.x, v.y, st.px, st.py);
  if (pd < 85) {
    const dx = st.px - v.x;
    const dy = st.py - v.y;
    if (dx * Math.cos(v.ang) + dy * Math.sin(v.ang) > 0) throttle = -0.5;
  }
  vehStep(v, throttle, st1, dt);
  if (Math.abs(v.spd) < 8) {
    v.stuck = (v.stuck ?? 0) + dt;
    if (v.stuck > 5) v.dead = true;
  } else {
    v.stuck = 0;
  }
}

export function updateVehicles(st: GtaState, dt: number): void {
  for (const v of st.vehs) {
    if (v.dead) continue;
    if (v !== st.car && v.ai === "traffic") trafficAI(st, v, dt);
    else if (v.ai === "race") {
      const cp = RACE_CPS[Math.min(v.rcp, RACE_CPS.length - 1)];
      if (cp) {
        const tx = cp[0] * T;
        const ty = cp[1] * T;
        vehStep(v, 0.7, steerSign(v.x, v.y, v.ang, tx, ty), dt);
        if (dist(v.x, v.y, tx, ty) < 62) {
          v.rcp += 1;
          if (v.rcp >= RACE_CPS.length) v.done = true;
        }
      }
    }
    if (Math.abs(v.spd) > 8) {
      const fx2 = v.x + Math.cos(v.ang) * (v.spec.w / 2 + 8);
      const fy2 = v.y + Math.sin(v.ang) * (v.spec.w / 2 + 8);
      const bx = v.x - Math.cos(v.ang) * (v.spec.w / 2 + 8);
      const by = v.y - Math.sin(v.ang) * (v.spec.w / 2 + 8);
      if (solid(st.city, fx2, fy2) || solid(st.city, bx, by)) {
        const imp = Math.abs(v.spd);
        v.spd = -v.spd * 0.25;
        if (imp > 120) v.hp -= imp * 0.06;
        st.fxs.push({ x: fx2, y: fy2, t: 0, dur: 0.25, c: "#e2e8f0", r: 10 });
        if (imp > 170) {
          sfx(st, "hit");
          if (v === st.car) damagePlayer(st, imp * 0.03);
        }
      }
    }
    if (v.hp <= 0) damageVehicle(st, v, 0);
  }

  for (let i = 0; i < st.vehs.length; i += 1) {
    for (let j = i + 1; j < st.vehs.length; j += 1) {
      const a = st.vehs[i];
      const b = st.vehs[j];
      if (!a || !b || a.dead || b.dead || (a !== st.car && b !== st.car)) continue;
      const d = dist(a.x, a.y, b.x, b.y);
      if (d < 34 && d > 0.001) {
        const push = (34 - d) / 2;
        const nx2 = (b.x - a.x) / d;
        const ny2 = (b.y - a.y) / d;
        a.x -= nx2 * push;
        a.y -= ny2 * push;
        b.x += nx2 * push;
        b.y += ny2 * push;
        if (Math.abs(a.spd - b.spd) > 150) {
          a.hp -= 6;
          b.hp -= 6;
          sfx(st, "hit");
        }
        a.spd *= 0.55;
        b.spd *= 0.55;
      }
    }
  }

  for (const v of st.vehs) {
    if (v.dead || Math.abs(v.spd) < 95) continue;
    for (const n of st.npcs) {
      if (!n.dead && dist(v.x, v.y, n.x, n.y) < v.spec.h / 2 + 12) {
        hitNpc(st, n, 999, v === st.car);
      }
    }
    if (!st.car && st.hitCd <= 0 && dist(v.x, v.y, st.px, st.py) < v.spec.h / 2 + 12) {
      damagePlayer(st, Math.abs(v.spd) * 0.12);
      st.hitCd = 0.9;
    }
  }
  st.vehs = st.vehs.filter((v) => !v.dead);
}

export function moveNpc(st: GtaState, n: Npc, tx: number, ty: number, spd: number, dt: number): boolean {
  const dx = tx - n.x;
  const dy = ty - n.y;
  const d = Math.hypot(dx, dy);
  if (d < 4) return true;
  const nx = n.x + (dx / d) * spd * dt;
  const ny = n.y + (dy / d) * spd * dt;
  if (!solid(st.city, nx, n.y)) n.x = nx;
  else n.blocked = true;
  if (!solid(st.city, n.x, ny)) n.y = ny;
  else n.blocked = true;
  return false;
}

export function wanderNpc(st: GtaState, n: Npc, spd: number, dt: number): void {
  if (moveNpc(st, n, n.tx, n.ty, spd, dt) || n.blocked || n.cd <= 0) {
    const p = walkTile(st, n.x, n.y, 30, 180);
    if (p) {
      n.tx = p.x;
      n.ty = p.y;
    }
    n.cd = 3 + rand(st) * 4;
  }
}

export function updateNpcs(st: GtaState, dt: number): void {
  const wanted = wantedFromHeat(st.heat);
  for (const n of st.npcs) {
    if (n.dead) continue;
    n.cd -= dt;
    if (n.kind === "civ") {
      if (n.flee > 0) {
        n.flee -= dt;
        moveNpc(st, n, n.x * 2 - st.px, n.y * 2 - st.py, 185, dt);
      } else wanderNpc(st, n, 58, dt);
    } else if (n.kind === "gang") {
      const pd = dist(n.x, n.y, st.px, st.py);
      if (!n.aggro && pd < 250) n.aggro = true;
      if (n.aggro && pd < 480) {
        if (n.gun) {
          if (pd > 170) moveNpc(st, n, st.px, st.py, 128, dt);
          else if (pd < 90) moveNpc(st, n, n.x * 2 - st.px, n.y * 2 - st.py, 100, dt);
          if (n.cd <= 0 && pd < 230) {
            n.cd = 1.2 + rand(st) * 0.5;
            const a = Math.atan2(st.py - n.y, st.px - n.x) + (rand(st) - 0.5) * 0.15;
            st.bullets.push({
              x: n.x + Math.cos(a) * 10,
              y: n.y + Math.sin(a) * 10,
              vx: Math.cos(a) * 560,
              vy: Math.sin(a) * 560,
              dmg: 6,
              life: 0.5,
              who: "e",
            });
            sfx(st, "shot");
          }
        } else if (pd > 26) {
          moveNpc(st, n, st.px, st.py, 132, dt);
        } else if (n.cd <= 0) {
          n.cd = 0.85;
          damagePlayer(st, 9);
          sfx(st, "hit");
        }
      } else if (n.aggro && pd >= 480) n.aggro = false;
      else wanderNpc(st, n, 55, dt);
    } else {
      if (wanted === 0) {
        n.dead = true;
        continue;
      }
      const pd = dist(n.x, n.y, st.px, st.py);
      if (pd > 30) moveNpc(st, n, st.px, st.py, 172 + wanted * 5, dt);
      if (wanted >= 2 && n.cd <= 0 && pd < 260) {
        n.cd = 1.0 + rand(st) * 0.4;
        const a = Math.atan2(st.py - n.y, st.px - n.x) + (rand(st) - 0.5) * 0.12;
        st.bullets.push({
          x: n.x + Math.cos(a) * 10,
          y: n.y + Math.sin(a) * 10,
          vx: Math.cos(a) * 600,
          vy: Math.sin(a) * 600,
          dmg: 8,
          life: 0.48,
          who: "e",
        });
        sfx(st, "shot");
      }
    }
    n.blocked = false;
  }
  st.npcs = st.npcs.filter((n) => !n.dead);
}

export function updateBullets(st: GtaState, dt: number): void {
  for (const b of st.bullets) {
    b.life -= dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    if (b.life <= 0 || solid(st.city, b.x, b.y)) {
      b.dead = true;
      continue;
    }
    if (b.who === "p") {
      for (const n of st.npcs) {
        if (!n.dead && dist(b.x, b.y, n.x, n.y) < (n.kind === "civ" ? 9 : 11)) {
          hitNpc(st, n, b.dmg, true);
          b.dead = true;
          sfx(st, "hit");
          break;
        }
      }
      if (!b.dead) {
        for (const v of st.vehs) {
          if (!v.dead && v !== st.car && dist(b.x, b.y, v.x, v.y) < v.spec.w / 2) {
            damageVehicle(st, v, b.dmg);
            b.dead = true;
            break;
          }
        }
      }
    } else if (!st.car && dist(b.x, b.y, st.px, st.py) < 10) {
      damagePlayer(st, b.dmg);
      b.dead = true;
      sfx(st, "hit");
    }
  }
  st.bullets = st.bullets.filter((b) => !b.dead);
}

export function updatePickups(st: GtaState, dt: number): void {
  for (const p of st.pickups) {
    if (!p.on) {
      p.t -= dt;
      if (p.t <= 0 && !p.temp) p.on = true;
      continue;
    }
    if (dist(st.px, st.py, p.x, p.y) < 30) {
      p.on = false;
      p.t = 25;
      st.money += p.v;
      st.earned += p.v;
      toast(st, `Picked up $${p.v}.`);
    }
  }
  st.pickups = st.pickups.filter((p) => !p.temp || p.on);
}

export function busted(st: GtaState): void {
  st.arrest = 0;
  st.heat = 0;
  if (st.mission && st.mission.d.failBust) {
    failMission(st, "You got busted.");
    return;
  }
  const fine = Math.ceil(st.money * 0.15);
  st.money -= fine;
  st.car = null;
  const pd = st.city.pois["pd"];
  st.px = (pd?.dx ?? 0) + 50;
  st.py = (pd?.dy ?? 0) + 40;
  sfx(st, "siren");
  toast(st, `Busted! The cops took a $${fine} fine.`);
  emit(st, { type: "busted", fine });
}

export function updateWanted(st: GtaState, dt: number): void {
  const wanted = wantedFromHeat(st.heat);
  let cops = 0;
  let near = false;
  let close = false;
  for (const n of st.npcs) {
    if (n.kind !== "cop" || n.dead) continue;
    cops += 1;
    const d = dist(n.x, n.y, st.px, st.py);
    if (d < 460) near = true;
    if (d < 34 && !st.car) close = true;
  }
  st.copCd -= dt;
  if (!st.cheats.noCops && cops < copCount(wanted) && st.copCd <= 0) {
    spawnCop(st);
    st.copCd = 1.1;
  }
  if (!near && st.time - st.lastCrime > 3 && st.heat > 0) {
    st.heat = Math.max(0, st.heat - 10 * dt);
  }
  if (close) {
    st.arrest += dt;
    if (st.arrest >= 1.15) busted(st);
  } else {
    st.arrest = Math.max(0, st.arrest - dt * 1.6);
  }
}

/* ------------------------------------------------------------------ */
/* Missions                                                           */
/* ------------------------------------------------------------------ */

export function startMission(st: GtaState, d: MissionDef): void {
  st.mission = {
    d,
    si: 0,
    killed: 0,
    prog: 0,
    t: d.time ?? 0,
    car: null,
    next: false,
    startT: st.time,
  };
  if (d.car) {
    const spec = VEHICLES.find((v) => v.id === d.car?.[0]) ?? VEHICLES[0];
    if (spec) {
      const v = makeVehicle(st, spec, d.car[1] * T, d.car[2] * T, -Math.PI / 2, { mission: true });
      st.mission.car = v;
      st.vehs.push(v);
      if (d.ambush) {
        for (let i = 0; i < d.ambush; i += 1) spawnGang(st, true, { x: v.x, y: v.y });
      }
    }
  }
  if (d.heat) addHeat(st, d.heat);
  const first = d.steps[0];
  if (first && first.k === "kill") {
    for (let i = 0; i < (first.n ?? 0); i += 1) spawnGang(st, true);
  }
  toast(st, `Job started: ${d.name}.`);
}

export function completeMission(st: GtaState): void {
  const mission = st.mission;
  if (!mission) return;
  const d = mission.d;
  st.money += d.reward;
  st.earned += d.reward;
  st.done += 1;
  if (mission.car) mission.car.mission = false;
  st.mission = null;
  sfx(st, "job");
  const seconds = Math.max(1, Math.round((st.time - mission.startT) * 10) / 10);
  emit(st, {
    type: "mission-complete",
    level: st.done,
    name: d.name,
    reward: d.reward,
    seconds,
  });
  if (st.done === CAMPAIGN_TOTAL) emit(st, { type: "campaign-complete" });
}

export function failMission(st: GtaState, reason: string): void {
  if (!st.mission) return;
  st.mission = null;
  sfx(st, "siren");
  emit(st, { type: "mission-failed", reason });
}

export function stepPoint(st: GtaState, step: MissionStep): Vec | null {
  if (step.poi) {
    const p = st.city.pois[step.poi];
    return p ? { x: p.dx, y: p.dy } : null;
  }
  if (step.k === "car" && st.mission?.car) return { x: st.mission.car.x, y: st.mission.car.y };
  return null;
}

export function tickMission(st: GtaState, dt: number): void {
  st.offerCd -= dt;
  const mission = st.mission;
  if (!mission) {
    const bar = st.city.pois["bar"];
    if (
      !st.down &&
      bar &&
      st.done < 1000000 &&
      st.offerCd <= 0 &&
      dist(st.px, st.py, bar.dx, bar.dy) < 60
    ) {
      st.offerCd = 8;
      emit(st, { type: "at-bar" });
    }
    return;
  }

  const d = mission.d;
  const step = d.steps[mission.si];
  if (!step) return;

  if (d.time) {
    mission.t -= dt;
    if (mission.t <= 0) {
      failMission(st, "Out of time.");
      return;
    }
  }
  if (d.protect && mission.car && mission.car.hp <= 0) {
    failMission(st, "The vehicle was wrecked.");
    return;
  }

  const poiPoint = step.poi ? st.city.pois[step.poi] : null;
  if (step.k === "goto" && poiPoint && dist(st.px, st.py, poiPoint.dx, poiPoint.dy) < (step.r ?? 60)) {
    mission.next = true;
  } else if (step.k === "car" && st.car && st.car === mission.car) {
    mission.next = true;
  } else if (
    step.k === "drive" &&
    st.car &&
    (!mission.car || st.car === mission.car) &&
    poiPoint &&
    dist(st.px, st.py, poiPoint.dx, poiPoint.dy) < (step.r ?? 65)
  ) {
    mission.next = true;
  } else if (step.k === "kill" && mission.killed >= (step.n ?? 0)) {
    mission.next = true;
  } else if (step.k === "evade" && st.heat <= 0) {
    mission.next = true;
  } else if (step.k === "rob" || step.k === "hold") {
    if (poiPoint && dist(st.px, st.py, poiPoint.dx, poiPoint.dy) < (step.r ?? 80)) {
      mission.prog += dt;
      if (mission.prog >= (step.sec ?? 5)) {
        if (step.k === "rob") {
          addHeat(st, HEAT.rob);
          sfx(st, "siren");
          toast(st, "Vault cracked! Run!");
        }
        mission.next = true;
      }
    } else {
      mission.prog = Math.max(0, mission.prog - dt * 2);
    }
  }

  if (mission.next) {
    mission.next = false;
    mission.prog = 0;
    mission.si += 1;
    sfx(st, "door");
    if (mission.si >= d.steps.length) completeMission(st);
  }
}

/* ------------------------------------------------------------------ */
/* Side jobs                                                          */
/* ------------------------------------------------------------------ */

export const RACE_CPS: readonly (readonly [number, number])[] = [
  [4.5, 3.5],
  [13.5, 3.5],
  [22.5, 3.5],
  [22.5, 10.5],
  [13.5, 10.5],
  [4.5, 10.5],
];

export const FARES: readonly (readonly [number, number])[] = [
  [9, 23.5],
  [26, 16.5],
  [45, 23.5],
  [18, 30.5],
  [54, 16.5],
  [9, 37.5],
];

export const DROPS: readonly (readonly [number, number])[] = [
  [26, 16.5],
  [49, 23.5],
  [17, 30.5],
];

export function sidePoints(city: City): { race: Vec; taxi: Vec; deliv: Vec } {
  const depot = city.pois["depot"];
  return {
    race: { x: (RACE_CPS[0]?.[0] ?? 0) * T, y: (RACE_CPS[0]?.[1] ?? 0) * T },
    taxi: { x: 31.5 * T, y: 17.5 * T },
    deliv: { x: depot?.dx ?? 0, y: depot?.dy ?? 0 },
  };
}

export function sidePoint(st: GtaState): { x: number; y: number; label: string } | null {
  const side = st.side;
  if (!side) return null;
  if (side.kind === "race") {
    const cp = RACE_CPS[Math.min(side.cp, RACE_CPS.length - 1)];
    return cp ? { x: cp[0] * T, y: cp[1] * T, label: `CP ${side.cp + 1}/${RACE_CPS.length}` } : null;
  }
  if (side.kind === "taxi") {
    const f = FARES[side.fare * 2 + (side.phase === 1 ? 1 : 0)];
    return f
      ? { x: f[0] * T, y: f[1] * T, label: side.phase === 0 ? "PICK UP" : "DROP OFF" }
      : null;
  }
  if (side.phase === 0) {
    const p = sidePoints(st.city).deliv;
    return { x: p.x, y: p.y, label: "PICK UP" };
  }
  const d = DROPS[side.drop];
  return d ? { x: d[0] * T, y: d[1] * T, label: `DROP ${side.drop + 1}/${DROPS.length}` } : null;
}

export function tickSide(st: GtaState, dt: number): void {
  st.sideCd -= dt;
  const side = st.side;
  if (side) {
    if (side.kind === "race") {
      const cp = RACE_CPS[Math.min(side.cp, RACE_CPS.length - 1)];
      if (cp && st.car && dist(st.px, st.py, cp[0] * T, cp[1] * T) < 60) {
        side.cp += 1;
        sfx(st, "door");
        if (side.cp >= RACE_CPS.length) {
          const pay = raceReward(1);
          st.money += pay;
          st.earned += pay;
          st.vehs = st.vehs.filter((v) => v.ai !== "race");
          st.side = null;
          st.sideCd = 3;
          sfx(st, "cash");
          toast(st, `Race complete! $${pay}`);
        }
      }
    } else if (side.kind === "taxi") {
      const pickFare = FARES[side.fare * 2];
      const dropFare = FARES[side.fare * 2 + 1];
      if (!pickFare || !dropFare) {
        st.side = null;
        return;
      }
      const pick = { x: pickFare[0] * T, y: pickFare[1] * T };
      const drop = { x: dropFare[0] * T, y: dropFare[1] * T };
      if (side.phase === 0) {
        if (st.car === side.taxi && dist(st.px, st.py, pick.x, pick.y) < 48) {
          side.wait += dt;
          if (side.wait > 0.7) {
            side.wait = 0;
            side.phase = 1;
            sfx(st, "door");
            toast(st, "Passenger aboard. Drive to the drop.");
          }
        }
      } else if (st.car === side.taxi && dist(st.px, st.py, drop.x, drop.y) < 48) {
        const pay = fareCalc(dist(pick.x, pick.y, drop.x, drop.y));
        st.money += pay;
        st.earned += pay;
        sfx(st, "cash");
        side.fare += 1;
        side.phase = 0;
        side.wait = 0;
        if (side.fare >= 3) {
          st.money += 100;
          st.earned += 100;
          st.side = null;
          st.sideCd = 3;
          toast(st, "Taxi shift done. $100 bonus.");
        } else {
          toast(st, `Fare paid $${pay}. Next pickup!`);
        }
      }
    } else {
      if (side.phase === 0) {
        const point = sidePoints(st.city).deliv;
        if (dist(st.px, st.py, point.x, point.y) < 55) {
          side.phase = 1;
          sfx(st, "door");
          toast(st, "Package loaded. Three drops, hurry!");
        }
      } else {
        side.t -= dt;
        const dpt = DROPS[side.drop];
        if (!dpt) {
          st.side = null;
          return;
        }
        if (dist(st.px, st.py, dpt[0] * T, dpt[1] * T) < 50) {
          side.drop += 1;
          sfx(st, "door");
          if (side.drop >= DROPS.length) {
            st.money += 400;
            st.earned += 400;
            st.side = null;
            st.sideCd = 3;
            sfx(st, "cash");
            toast(st, "All drops done. $400.");
          } else {
            toast(st, `Drop ${side.drop}/${DROPS.length} done.`);
          }
        } else if (side.t <= 0) {
          st.side = null;
          st.sideCd = 3;
          toast(st, "Delivery failed. Too slow.");
        }
      }
    }
    return;
  }

  if (!st.mission && !st.down && st.sideCd <= 0) {
    const points = sidePoints(st.city);
    if (dist(st.px, st.py, points.race.x, points.race.y) < 55) {
      if (!st.car) {
        st.sideCd = 2.5;
        toast(st, "You need a car for the street race.");
        return;
      }
      st.side = { kind: "race", cp: 0 };
      sfx(st, "job");
      toast(st, `Street race! Hit all ${RACE_CPS.length} checkpoints.`);
    } else if (dist(st.px, st.py, points.taxi.x, points.taxi.y) < 55) {
      const spec = VEHICLES[0];
      if (!spec) return;
      const taxi = makeVehicle(st, { ...spec, col: "#facc15", label: "Taxi" }, points.taxi.x, points.taxi.y + 30, 0, {
        owned: true,
      });
      st.vehs.push(taxi);
      st.side = { kind: "taxi", fare: 0, phase: 0, wait: 0, taxi };
      sfx(st, "job");
      toast(st, "Taxi shift! Get in the marked cab and pick up fares.");
    } else if (dist(st.px, st.py, points.deliv.x, points.deliv.y) < 55) {
      st.side = { kind: "deliv", drop: 0, phase: 0, t: 130 };
      sfx(st, "job");
      toast(st, "Delivery job. Grab the package at the depot.");
    }
  }
}

/* ------------------------------------------------------------------ */
/* World upkeep                                                       */
/* ------------------------------------------------------------------ */

export function respawn(st: GtaState): void {
  st.money -= Math.ceil(st.money * 0.1);
  st.hp = 100;
  st.heat = 0;
  st.arrest = 0;
  st.car = null;
  st.down = false;
  const pd = st.city.pois["pd"];
  st.px = (pd?.dx ?? 0) + 50;
  st.py = (pd?.dy ?? 0) + 40;
}

export function maintain(st: GtaState, dt: number): void {
  st.civCd -= dt;
  let civs = 0;
  let gangs = 0;
  for (const n of st.npcs) {
    if (n.kind === "civ") {
      civs += 1;
      if (dist(n.x, n.y, st.px, st.py) > 950) n.dead = true;
    } else if (n.kind === "gang" && !n.m) {
      gangs += 1;
    }
  }
  if (civs < 12 && st.civCd <= 0) {
    spawnCiv(st, true);
    st.civCd = 0.4;
  }
  if (gangs < 5 && st.civCd <= 0) spawnGang(st, false);
  let traffic = 0;
  for (const v of st.vehs) {
    if (v.ai !== "traffic" || v.dead) continue;
    if (dist(v.x, v.y, st.px, st.py) > 1250) v.dead = true;
    else traffic += 1;
  }
  if (traffic < 7 && st.civCd <= 0) spawnTraffic(st);
}

/** One simulation tick. The scene only calls this while no dialog/pause is open. */
export function stepGame(st: GtaState, dt: number, input: InputState): void {
  if (st.down) return;
  st.time += dt;
  updatePlayer(st, dt, input);
  updateVehicles(st, dt);
  updateNpcs(st, dt);
  updateBullets(st, dt);
  updatePickups(st, dt);
  updateWanted(st, dt);
  tickMission(st, dt);
  tickSide(st, dt);
  maintain(st, dt);
  for (const f of st.fxs) f.t += dt;
  st.fxs = st.fxs.filter((f) => f.t < f.dur);
}

/* ------------------------------------------------------------------ */
/* Cheats                                                             */
/* ------------------------------------------------------------------ */

export type CheatToggle = keyof CheatFlags;
export type CheatAction = "heal" | "cash" | "cool" | "finish";

export const CHEAT_TOGGLES: readonly (readonly [CheatToggle, string])[] = [
  ["god", "Invincible"],
  ["noHeat", "No wanted level"],
  ["noCops", "No cop spawns"],
  ["infiniteAmmo", "Infinite ammo"],
];

export const CHEAT_ACTIONS: readonly (readonly [CheatAction, string])[] = [
  ["heal", "Full health + armor"],
  ["cash", "+1000 cash"],
  ["cool", "Clear heat"],
  ["finish", "Finish current job"],
];

export function toggleCheat(st: GtaState, key: CheatToggle): boolean {
  st.cheats[key] = !st.cheats[key];
  st.cheatUsed = true;
  return st.cheats[key];
}

export function runCheatAction(st: GtaState, action: CheatAction): void {
  st.cheatUsed = true;
  if (action === "heal") {
    st.hp = 100;
    st.armor = 120;
    toast(st, "Health restored.");
  } else if (action === "cash") {
    st.money += 1000;
    st.earned += 1000;
    toast(st, "+$1000 added.");
  } else if (action === "cool") {
    st.heat = 0;
    toast(st, "Heat cleared.");
  } else if (st.mission) {
    completeMission(st);
  } else {
    toast(st, "No active job.");
  }
}

/* ------------------------------------------------------------------ */
/* Hint + HUD snapshot                                                */
/* ------------------------------------------------------------------ */

export function hintText(st: GtaState): string {
  if (st.mission) {
    const step = st.mission.d.steps[st.mission.si];
    if (step) {
      let text = `Level ${st.done + 1}: ${step.t}`;
      if (step.k === "kill") {
        text += ` (${Math.max(0, (step.n ?? 0) - st.mission.killed)} left)`;
      }
      if (step.k === "rob" || step.k === "hold") {
        text += ` (${Math.max(0, Math.ceil((step.sec ?? 0) - st.mission.prog))}s)`;
      }
      return text;
    }
  }
  if (st.side) {
    const point = sidePoint(st);
    return `Side job: ${point?.label ?? st.side.kind}`;
  }
  return `Meet Vinnie at the bar (yellow marker) for level ${st.done + 1}.`;
}

export interface HudSnapshot {
  level: string;
  cash: string;
  hp: string;
  armor: string;
  med: string;
  wanted: string;
  weapon: string;
  time: string;
  objective: string;
  best: string;
}

function stars(wanted: number): string {
  const full = "\u2605";
  const empty = "\u2606";
  const n = clamp(Math.round(wanted), 0, 5);
  return full.repeat(n) + empty.repeat(5 - n);
}

export function hudSnapshot(st: GtaState, bestSeconds: number | null): HudSnapshot {
  const level = st.done + 1;
  const endless = level > CAMPAIGN_TOTAL;
  const weapon = WEAPONS[st.cur] ?? WEAPONS[0];
  let timer = 0;
  if (st.mission && st.mission.d.time) timer = st.mission.t;
  else if (st.side && st.side.kind === "deliv" && st.side.phase === 1) timer = st.side.t;

  let objective = "";
  if (st.mission) {
    const m = st.mission;
    const step = m.d.steps[m.si];
    objective = `Lv ${level} ${m.d.name}: ${step?.t ?? ""}`;
    if (step?.k === "kill") objective += ` (${Math.max(0, (step.n ?? 0) - m.killed)} left)`;
    if (step?.k === "rob" || step?.k === "hold") {
      objective += ` (${Math.max(0, Math.ceil((step.sec ?? 0) - m.prog))}s)`;
    }
  } else if (st.side) {
    const point = sidePoint(st);
    objective = `Side job: ${point?.label ?? st.side.kind}`;
  } else {
    objective = `Meet Vinnie at the bar for level ${level}${endless ? " (Endless)" : `/${CAMPAIGN_TOTAL}`}.`;
  }

  return {
    level: endless ? `E${level - CAMPAIGN_TOTAL}` : `${level}/${CAMPAIGN_TOTAL}`,
    cash: `$${Math.floor(st.money)}`,
    hp: String(Math.max(0, Math.ceil(st.hp))),
    armor: String(Math.max(0, Math.ceil(st.armor))),
    med: String(st.medkits),
    wanted: stars(wantedFromHeat(st.heat)),
    weapon: weapon ? `${weapon.label}${weapon.pel ? ` ${st.ammo[weapon.id] ?? 0}` : ""}` : "-",
    time: timer > 0 ? String(Math.ceil(timer)) : "-",
    objective,
    best: bestSeconds === null ? "\u2013" : `${bestSeconds}s`,
  };
}

/* ------------------------------------------------------------------ */
/* Save / load (legacy doSave/doLoad payload)                          */
/* ------------------------------------------------------------------ */

export interface SavedRun {
  money?: number;
  hp?: number;
  armor?: number;
  medkits?: number;
  weapons?: string[];
  cur?: number;
  ammo?: Record<string, number>;
  done?: number;
  ownedCars?: string[];
  kills?: number;
  earned?: number;
  px?: number;
  py?: number;
}

export function exportRun(st: GtaState): string {
  const data: SavedRun = {
    money: st.money,
    hp: st.hp,
    armor: st.armor,
    medkits: st.medkits,
    weapons: [...st.weapons],
    cur: st.cur,
    ammo: { ...st.ammo },
    done: st.done,
    ownedCars: [...st.ownedCars],
    kills: st.kills,
    earned: st.earned,
    px: st.px,
    py: st.py,
  };
  return JSON.stringify(data);
}

/** Applies a save payload; invalid values fall back to the current state. */
export function importRun(st: GtaState, raw: string): boolean {
  let data: SavedRun;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return false;
    data = parsed as SavedRun;
  } catch {
    return false;
  }
  if (typeof data.money === "number" && Number.isFinite(data.money)) st.money = data.money;
  if (typeof data.hp === "number" && Number.isFinite(data.hp)) st.hp = clamp(data.hp, 1, 100);
  if (typeof data.armor === "number" && Number.isFinite(data.armor)) st.armor = clamp(data.armor, 0, 120);
  if (typeof data.medkits === "number" && Number.isFinite(data.medkits)) {
    st.medkits = clamp(Math.floor(data.medkits), 0, 5);
  }
  if (typeof data.done === "number" && Number.isFinite(data.done)) {
    st.done = clamp(Math.floor(data.done), 0, 99999);
  }
  if (typeof data.kills === "number" && Number.isFinite(data.kills)) st.kills = Math.max(0, Math.floor(data.kills));
  if (typeof data.earned === "number" && Number.isFinite(data.earned)) {
    st.earned = Math.max(0, data.earned);
  }
  if (typeof data.cur === "number") st.cur = clamp(Math.floor(data.cur), 0, WEAPONS.length - 1);
  if (Array.isArray(data.weapons)) {
    st.weapons = data.weapons.filter((w): w is string => WEAPONS.some((x) => x.id === w));
    if (!st.weapons.includes("fist")) st.weapons.unshift("fist");
  }
  if (Array.isArray(data.ownedCars)) {
    st.ownedCars = data.ownedCars.filter((v): v is string => VEHICLES.some((x) => x.id === v));
  }
  if (data.ammo) {
    for (const key of Object.keys(st.ammo)) {
      const value = data.ammo[key];
      if (typeof value === "number" && Number.isFinite(value)) st.ammo[key] = Math.max(0, Math.floor(value));
    }
  }
  if (typeof data.px === "number" && Number.isFinite(data.px)) st.px = clamp(data.px, 12, WW - 12);
  if (typeof data.py === "number" && Number.isFinite(data.py)) st.py = clamp(data.py, 12, WH - 12);
  st.heat = 0;
  st.arrest = 0;
  st.car = null;
  st.mission = null;
  st.side = null;
  for (const v of st.vehs) v.mission = false;
  st.vehs = st.vehs.filter((v) => v.ai !== "race");
  st.down = false;
  return true;
}

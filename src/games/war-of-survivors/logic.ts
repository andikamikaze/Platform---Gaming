/*
 * Pure War of Survivors rules, ported from Gaming/war-of-survivors.js.
 * No Phaser, no DOM: the scene, the session and the level validator all reuse
 * this module. Everything is plain serialisable data and all randomness comes
 * from seeded mulberry32 streams, so a run replays deterministically.
 */

export const CAP = 30;
export const BOARD_COST = 4; // wood per board
export const BOARD_DEF = 12; // defense per board
export const MAX_BOARDS = 3;
export const HUNGER_DAY = 34; // hunger gained each dawn
export const EAT_AT = 35; // auto-eat threshold at dawn
export const EAT_BASE = 45; // hunger removed by one food
export const EAT_CHEF = 60; // Marko gets more from a meal
export const EXH = 80; // exhausted threshold
export const EXH_DRAIN = 8; // hp lost per dawn while exhausted
export const HEAL_AMT = 35;
export const BUNKER_ROOMS = 6; // room slots under the house
export const BUNKER_CAP_BONUS = 10; // extra supply capacity per storage
export const BUNKER_DEF = 8; // defense per generator

export type ZoneId = "ruins" | "market" | "clinic";
export type ActionType =
  | "rest"
  | "scavenge"
  | "guard"
  | "board"
  | "heal"
  | "dig"
  | "build"
  | "scout";
export type FacilityId = "bed" | "generator" | "farm" | "radio" | "storage";
export type BunkerEventKind = "calm" | "cavein" | "storm" | "windfall";
export type ResourceId = "food" | "wood" | "meds";
export type Phase = "play" | "won" | "lost";

export interface SurvivorAction {
  type: ActionType;
  zone: ZoneId | null;
  /** Only for build: the facility to raise. */
  facility?: FacilityId | null;
  /** Only for dig/build: the bunker room slot. */
  room?: number | null;
}

export interface Survivor {
  id: string;
  name: string;
  trait: string;
  traitText: string;
  hp: number;
  hunger: number;
  fatigue: number;
  alive: boolean;
  deathDay: number;
  action: SurvivorAction;
}

export interface Supplies {
  food: number;
  wood: number;
  meds: number;
}

export interface WarTarget {
  survive: boolean;
  minAlive: number;
  score: number;
}

/** One bunker room slot: soil until dug, then an optional facility. */
export interface BunkerRoomState {
  dug: boolean;
  facility: FacilityId | null;
  damaged: boolean;
  cache: boolean;
}

export interface BunkerState {
  rooms: BunkerRoomState[];
  scouted: boolean;
  readyDay: number | null;
}

/** Bunker goals for a level; omitted fields are derived from the level. */
export interface BunkerConfig {
  digTarget: number;
  facilityTarget: number;
  stock: Supplies;
  events?: Record<number, BunkerEventKind>;
}

/** Plain, serialisable level payload (100 static levels + endless generator). */
export interface WarLevelData {
  name: string;
  seed: number;
  days: number;
  start: Supplies;
  raids: Record<number, number>;
  boost: ZoneId;
  target: WarTarget;
  bunker?: BunkerConfig;
  endless?: boolean;
}

export interface WarState {
  v: 3;
  seed: number;
  level: WarLevelData;
  levelNum: number;
  day: number;
  phase: Phase;
  party: Survivor[];
  inv: Supplies;
  security: number;
  bunker: BunkerState;
  seats: string[];
  scores: Record<string, number>;
  cheats: { god: boolean; used: boolean };
  report: string[];
  log: Array<{ d: number; t: string }>;
}

export interface DayResolution {
  next: WarState;
  report: string[];
  gain: number;
}

export interface ChecklistItem {
  done: boolean;
  text: string;
}

export interface LootEntry {
  res: ResourceId;
  min: number;
  max: number;
  w: number;
}

export interface ZoneInfo {
  label: string;
  risk: number;
  hint: string;
  loot: readonly LootEntry[];
}

export const FAT: Record<ActionType, number> = {
  rest: -55,
  scavenge: 35,
  guard: 25,
  board: 20,
  heal: 10,
  dig: 30,
  build: 25,
  scout: 15,
};

export const ACTS: readonly ActionType[] = ["rest", "scavenge", "guard", "board", "heal"];

/** Bunker chores, kept apart from the five house actions in the UI. */
export const BUNKER_ACTS: readonly ActionType[] = ["dig", "build", "scout"];

export const ALL_ACTS: readonly ActionType[] = [...ACTS, ...BUNKER_ACTS];

export const ACT_META: Record<ActionType, { label: string; icon: string; hint: string }> = {
  rest: { label: "Rest", icon: "\u{1F634}", hint: "fatigue -55" },
  scavenge: { label: "Scavenge", icon: "\u{1F392}", hint: "loot, some risk" },
  guard: { label: "Guard", icon: "\u{1F6E1}", hint: "defend tonight" },
  board: { label: "Board Up", icon: "\u{1F528}", hint: "4 wood, +12 def" },
  heal: { label: "Heal", icon: "\u{1F48A}", hint: "1 med, +35 hp" },
  dig: { label: "Dig", icon: "\u{26CF}", hint: "dig or repair a room" },
  build: { label: "Build", icon: "\u{1F3D7}", hint: "raise a facility" },
  scout: { label: "Scout", icon: "\u{1F50D}", hint: "mark caches" },
};

export const FACILITY_ORDER: readonly FacilityId[] = [
  "storage",
  "bed",
  "farm",
  "generator",
  "radio",
];

export const FACILITY_META: Record<FacilityId, { label: string; icon: string; hint: string }> = {
  storage: { label: "Storage", icon: "\u{1F4E6}", hint: "+10 capacity, less raid loss" },
  bed: { label: "Bed", icon: "\u{1F6CF}", hint: "dawn fatigue -8" },
  farm: { label: "Farm", icon: "\u{1F33E}", hint: "+1 food each dawn" },
  generator: { label: "Generator", icon: "\u{26A1}", hint: `+${BUNKER_DEF} defense, storm shield` },
  radio: { label: "Radio", icon: "\u{1F4FB}", hint: "invasion -10, exact forecast" },
};

export const FACILITY_COSTS: Record<FacilityId, Partial<Supplies>> = {
  storage: { wood: 3 },
  bed: { wood: 4, meds: 1 },
  farm: { wood: 5, food: 2 },
  generator: { wood: 6, meds: 1 },
  radio: { wood: 8 },
};

export const ZONES: Record<ZoneId, ZoneInfo> = {
  ruins: {
    label: "Ruins",
    risk: 0.1,
    hint: "wood + a little food",
    loot: [
      { res: "wood", min: 2, max: 4, w: 1 },
      { res: "food", min: 0, max: 1, w: 0.7 },
    ],
  },
  market: {
    label: "Market",
    risk: 0.3,
    hint: "food + some meds",
    loot: [
      { res: "food", min: 2, max: 4, w: 1 },
      { res: "meds", min: 0, max: 1, w: 0.5 },
    ],
  },
  clinic: {
    label: "Clinic",
    risk: 0.5,
    hint: "meds + scraps",
    loot: [
      { res: "meds", min: 1, max: 2, w: 1 },
      { res: "food", min: 0, max: 1, w: 0.7 },
      { res: "wood", min: 0, max: 1, w: 0.4 },
    ],
  },
};

export const ZONE_ORDER: readonly ZoneId[] = ["ruins", "market", "clinic"];

export const AREAS: readonly string[] = [
  "Grey District",
  "Old Town",
  "Riverside",
  "Northgate",
  "Cinder Row",
];

export interface SurvivorMeta {
  id: string;
  name: string;
  trait: string;
  traitText: string;
}

export const SURVIVORS: readonly SurvivorMeta[] = [
  { id: "marko", name: "Marko", trait: "Chef", traitText: "meals restore +15 more hunger" },
  { id: "katia", name: "Katia", trait: "Careful", traitText: "+50% loot, -10% risk" },
  { id: "boris", name: "Boris", trait: "Tough", traitText: "-30% injuries, strong guard" },
];

export const HUMAN_SEAT = "human";

/* ------------------------------ small helpers ------------------------------ */

export function clamp(value: number, low: number, high: number): number {
  return value < low ? low : value > high ? high : value;
}

/** Deterministic mulberry32 generator (same stream as the legacy game). */
export function rng(seed: number): () => number {
  let a = seed >>> 0 || 1;
  return function next(): number {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function h32(s: number, d: number, k: number): number {
  return (Math.imul(s, 2654435761) ^ Math.imul(d, 97) ^ k) >>> 0;
}

export function raidOn(level: WarLevelData, day: number): number {
  return level.raids[day] ?? 0;
}

export function guardPower(p: Survivor): number {
  return (p.trait === "Tough" ? 40 : 26) * (p.fatigue >= EXH ? 0.5 : 1);
}

export function turnToken(st: WarState): string {
  return st.seats[(st.day - 1) % Math.max(1, st.seats.length)] ?? HUMAN_SEAT;
}

export function living(st: WarState): Survivor[] {
  return st.party.filter((p) => p.alive);
}

export function scoreOf(st: WarState): number {
  return st.scores[st.seats[0] ?? HUMAN_SEAT] ?? 0;
}

export function estimateDefense(st: WarState): number {
  let def = st.security * BOARD_DEF;
  for (const p of st.party) if (p.alive && p.action.type === "guard") def += guardPower(p);
  return def + facilityCount(st, "generator") * BUNKER_DEF;
}

function lootSalt(zone: ZoneId, pid: string): number {
  return 10 + ZONE_ORDER.indexOf(zone) * 16 + pid.charCodeAt(0);
}

function lootKeys(loot: Partial<Record<ResourceId, number>>): ResourceId[] {
  return Object.keys(loot) as ResourceId[];
}

export function sanitizeAction(value: Partial<SurvivorAction> | null | undefined): SurvivorAction {
  const type = value && ALL_ACTS.includes(value.type as ActionType) ? (value.type as ActionType) : "rest";
  const rawZone = value?.zone;
  const zone = type === "scavenge" && rawZone && ZONES[rawZone] ? rawZone : type === "scavenge" ? "market" : null;
  const action: SurvivorAction = { type, zone };
  if (type === "build") {
    const facility = value?.facility;
    action.facility = facility && FACILITY_META[facility] ? facility : null;
    action.room = Number.isInteger(value?.room) ? clamp(Number(value?.room), 0, BUNKER_ROOMS - 1) : null;
  } else if (type === "dig") {
    action.room = Number.isInteger(value?.room) ? clamp(Number(value?.room), 0, BUNKER_ROOMS - 1) : null;
  }
  return action;
}

/* ---------------------------------- bunker ---------------------------------- */

/** Bunker goals for a level; explicit level data wins over the derived tier. */
export function bunkerConfigFor(level: WarLevelData, levelNum = 1): BunkerConfig {
  if (level.bunker) return level.bunker;
  const num = Math.max(1, Math.floor(levelNum || 1));
  const tier = Math.floor((num - 1) / 20);
  return {
    digTarget: Math.min(BUNKER_ROOMS, 3 + Math.floor(tier / 2)),
    facilityTarget: Math.min(FACILITY_ORDER.length, 2 + Math.floor(tier / 2)),
    stock: { food: 6 + tier, wood: 8 + tier, meds: 2 + Math.floor(tier / 2) },
  };
}

/** Fresh bunker: six soil slots with two hidden caches. */
export function makeBunker(seed: number): BunkerState {
  const r = rng(h32(seed, 0, 0xb0e));
  const cache = new Set<number>();
  while (cache.size < 2) cache.add(Math.floor(r() * BUNKER_ROOMS));
  return {
    rooms: Array.from({ length: BUNKER_ROOMS }, (_, index) => ({
      dug: false,
      facility: null,
      damaged: false,
      cache: cache.has(index),
    })),
    scouted: false,
    readyDay: null,
  };
}

export function facilityCount(st: WarState, id: FacilityId): number {
  return st.bunker.rooms.filter((room) => room.facility === id && !room.damaged).length;
}

export function hasFacility(st: WarState, id: FacilityId): boolean {
  return facilityCount(st, id) > 0;
}

export function bunkerCap(st: WarState): number {
  return CAP + facilityCount(st, "storage") * BUNKER_CAP_BONUS;
}

export interface BunkerChecks {
  dug: number;
  dugTarget: number;
  facilities: number;
  facilityTarget: number;
  stock: Array<{ res: ResourceId; have: number; need: number }>;
}

export function bunkerChecks(st: WarState): BunkerChecks {
  const config = bunkerConfigFor(st.level, st.levelNum);
  return {
    dug: st.bunker.rooms.filter((room) => room.dug).length,
    dugTarget: config.digTarget,
    facilities: st.bunker.rooms.filter((room) => room.facility && !room.damaged).length,
    facilityTarget: config.facilityTarget,
    stock: (["food", "wood", "meds"] as const).map((res) => ({
      res,
      have: st.inv[res],
      need: config.stock[res],
    })),
  };
}

export function bunkerReadiness(st: WarState): number {
  const checks = bunkerChecks(st);
  const done =
    Math.min(checks.dug, checks.dugTarget) +
    Math.min(checks.facilities, checks.facilityTarget) +
    checks.stock.filter((entry) => entry.have >= entry.need).length;
  const total = checks.dugTarget + checks.facilityTarget + checks.stock.length;
  return Math.round((done / Math.max(1, total)) * 100);
}

export function bunkerEventOn(level: WarLevelData, day: number, levelNum = 1): BunkerEventKind {
  const override = bunkerConfigFor(level, levelNum).events?.[day];
  if (override) return override;
  if (day <= 1) return "calm";
  const roll = rng(h32(level.seed, day, 0x0b0e))();
  if (roll < 0.14) return "cavein";
  if (roll < 0.34) return "storm";
  if (roll < 0.52) return "windfall";
  return "calm";
}

/* -------------------------------- party setup ------------------------------- */

export function makeParty(seed: number): Survivor[] {
  const r = rng(h32(seed, 0, 0xbeef));
  return SURVIVORS.map((s) => ({
    id: s.id,
    name: s.name,
    trait: s.trait,
    traitText: s.traitText,
    hp: 90 + Math.floor(r() * 11),
    hunger: 20 + Math.floor(r() * 16),
    fatigue: 15 + Math.floor(r() * 21),
    alive: true,
    deathDay: 0,
    action: { type: "rest", zone: null },
  }));
}

/* --------------------------------- economy ---------------------------------- */

export function rollLoot(st: WarState, p: Survivor, r: () => number): Partial<Record<ResourceId, number>> {
  const zone = p.action.zone ?? "market";
  const z = ZONES[zone];
  const out: Partial<Record<ResourceId, number>> = {};
  z.loot.forEach((entry, index) => {
    if (r() >= entry.w) return;
    const max = entry.max + (st.level.boost === zone && index === 0 ? 1 : 0);
    out[entry.res] = (out[entry.res] ?? 0) + entry.min + Math.floor(r() * (max - entry.min + 1));
  });
  if (p.trait === "Careful") {
    for (const key of lootKeys(out)) out[key] = Math.ceil((out[key] ?? 0) * 1.5);
  }
  if (p.fatigue >= EXH) {
    for (const key of lootKeys(out)) out[key] = Math.round((out[key] ?? 0) * 0.5);
  }
  return out;
}

export function hurt(p: Survivor, amount: number, day: number, god: boolean): boolean {
  p.hp = clamp(p.hp - amount, god ? 1 : 0, 100);
  if (p.hp <= 0 && !god) {
    p.alive = false;
    p.deathDay = day;
    return true;
  }
  return false;
}

/* ----------------------------- bunker chores -------------------------------- */

function digBunker(st: WarState, p: Survivor, room: number | null): { ok: boolean; msg: string } {
  const slots = st.bunker.rooms;
  const chosen = room !== null && room >= 0 && room < slots.length ? slots[room] : undefined;
  const damaged = chosen?.damaged ? chosen : slots.find((slot) => slot.damaged);
  if (damaged) {
    damaged.damaged = false;
    const label = damaged.facility ? FACILITY_META[damaged.facility].label : "room";
    return { ok: true, msg: `\u{26CF} ${p.name} repaired the ${label}.` };
  }
  const target = chosen && !chosen.dug ? chosen : slots.find((slot) => !slot.dug);
  if (!target) return { ok: false, msg: `\u{26CF} ${p.name} found no more soil and rested.` };
  target.dug = true;
  let bonus = "";
  if (target.cache) {
    target.cache = false;
    const res = (["food", "wood", "meds"] as const)[slots.indexOf(target) % 3] ?? "food";
    st.inv[res] = Math.min(bunkerCap(st), st.inv[res] + 3);
    bonus = ` and a cache (+3 ${res})`;
  }
  return { ok: true, msg: `\u{26CF} ${p.name} dug a new bunker room${bonus}.` };
}

function buildBunker(
  st: WarState,
  p: Survivor,
  facility: FacilityId | null,
  room: number | null,
): { ok: boolean; msg: string } {
  if (!facility || !FACILITY_META[facility]) {
    return { ok: false, msg: `\u{1F610} ${p.name} had nothing to build and rested.` };
  }
  const meta = FACILITY_META[facility];
  if (st.bunker.rooms.some((slot) => slot.facility === facility)) {
    return { ok: false, msg: `\u{1F610} The ${meta.label} is already built - ${p.name} rested.` };
  }
  const target = room !== null && room >= 0 && room < st.bunker.rooms.length ? st.bunker.rooms[room] : undefined;
  if (!target || !target.dug || target.facility || target.damaged) {
    return { ok: false, msg: `\u{1F610} ${p.name} had no empty dug room and rested.` };
  }
  const cost = FACILITY_COSTS[facility];
  for (const key of Object.keys(cost) as ResourceId[]) {
    if (st.inv[key] < (cost[key] ?? 0)) {
      return { ok: false, msg: `\u{1F610} ${p.name} lacked supplies for the ${meta.label} and rested.` };
    }
  }
  for (const key of Object.keys(cost) as ResourceId[]) st.inv[key] -= cost[key] ?? 0;
  target.facility = facility;
  return { ok: true, msg: `${meta.icon} ${p.name} built the ${meta.label}.` };
}

function scoutBunker(st: WarState, p: Survivor): string {
  if (!st.bunker.scouted) {
    st.bunker.scouted = true;
    const caches = st.bunker.rooms.filter((slot) => slot.cache).length;
    return `\u{1F50D} ${p.name} scouted the bunker: ${caches} cache${caches === 1 ? "" : "s"} marked.`;
  }
  const r = rng(h32(st.seed, st.day, 0x5c07))();
  const res = (["food", "wood", "meds"] as const)[Math.floor(r * 3)] ?? "food";
  st.inv[res] = Math.min(bunkerCap(st), st.inv[res] + 1);
  return `\u{1F50D} ${p.name} salvaged 1 ${res} in the tunnels.`;
}

/* ------------------------------- day resolution ----------------------------- */

/**
 * Resolve one full day (actions, night raid, dawn). Pure: clones the state and
 * returns { next, report, gain } exactly like the legacy simulation.
 */
export function resolveDay(st: WarState, opts: { god?: boolean } = {}): DayResolution {
  const god = Boolean(opts.god);
  const next = JSON.parse(JSON.stringify(st)) as WarState;
  const day = next.day;
  const seed = next.seed;
  const cmd = turnToken(next);
  const report: string[] = [];
  let gain = 0;
  const scavenged = new Set<string>();
  const bunkerEvent = bunkerEventOn(next.level, day, next.levelNum);
  const storm = bunkerEvent === "storm" && !hasFacility(next, "generator");
  const cap = bunkerCap(next);

  /* 1) day actions, in party order */
  for (const p of next.party) {
    if (!p.alive) continue;
    const type = p.action.type;
    if (type === "board") {
      if (next.security < MAX_BOARDS && next.inv.wood >= BOARD_COST) {
        next.inv.wood -= BOARD_COST;
        next.security += 1;
        gain += 6;
        report.push(`${ACT_META.board.icon} ${p.name} boarded a window (+${BOARD_DEF} def).`);
      } else {
        p.action = { type: "rest", zone: null };
        report.push(`\u{1F610} ${p.name} could not board up and rested instead.`);
      }
    } else if (type === "heal") {
      if (next.inv.meds >= 1) {
        next.inv.meds -= 1;
        p.hp = clamp(p.hp + HEAL_AMT, 0, 100);
        gain += 7;
        report.push(`${ACT_META.heal.icon} ${p.name} patched up (+${HEAL_AMT} hp).`);
      } else {
        p.action = { type: "rest", zone: null };
        report.push(`\u{1F610} ${p.name} had no meds and rested instead.`);
      }
    } else if (type === "dig") {
      const dig = digBunker(next, p, p.action.room ?? null);
      if (dig.ok) gain += 4;
      else p.action = { type: "rest", zone: null };
      report.push(dig.msg);
    } else if (type === "build") {
      const build = buildBunker(next, p, p.action.facility ?? null, p.action.room ?? null);
      if (build.ok) gain += 8;
      else p.action = { type: "rest", zone: null };
      report.push(build.msg);
    } else if (type === "scout") {
      report.push(scoutBunker(next, p));
      gain += 2;
    } else if (type === "scavenge") {
      const zone = p.action.zone ?? "market";
      const z = ZONES[zone];
      const lootRng = rng(h32(seed, day, lootSalt(zone, p.id)));
      const loot = rollLoot(next, p, lootRng);
      if (storm) for (const key of lootKeys(loot)) loot[key] = Math.max(0, (loot[key] ?? 0) - 1);
      scavenged.add(p.id);
      const risk = Math.max(0, z.risk + (storm ? 0.1 : 0) - (p.trait === "Careful" ? 0.1 : 0));
      if (lootRng() < risk) {
        let injury = 14 + Math.floor(lootRng() * 17);
        if (p.trait === "Tough") injury = Math.round(injury * 0.7);
        for (const key of lootKeys(loot)) loot[key] = Math.round((loot[key] ?? 0) * 0.5);
        const died = hurt(p, injury, day, god);
        report.push(
          `\u{1FA78} ${p.name} was hurt at the ${z.label} (-${injury} hp, half loot).`,
        );
        if (died) {
          report.push(`\u{1F480} ${p.name} did not make it home.`);
          for (const key of lootKeys(loot)) delete loot[key];
        }
      }
      const stored: string[] = [];
      for (const key of lootKeys(loot)) {
        const amount = loot[key] ?? 0;
        if (amount <= 0) continue;
        const before = next.inv[key];
        next.inv[key] = Math.min(cap, before + amount);
        const got = next.inv[key] - before;
        if (got > 0) {
          stored.push(`${got} ${key}`);
          gain += got * 2;
        }
      }
      report.push(
        `${ACT_META.scavenge.icon} ${p.name} \u2192 ${z.label}: ${stored.join(", ") || "empty-handed"}.`,
      );
    }
  }

  /* 2) bunker events, then the raid */
  const eventRng = rng(h32(seed, day, 0xc0e));
  if (bunkerEvent === "cavein") {
    const built = next.bunker.rooms.filter((room) => room.facility && !room.damaged);
    if (built.length) {
      const room = built[Math.floor(eventRng() * built.length)];
      if (room?.facility) {
        room.damaged = true;
        report.push(
          `\u{26A0} Cave-in! The ${FACILITY_META[room.facility].label} is damaged - dig to repair.`,
        );
      }
    } else {
      const alive = next.party.filter((p) => p.alive);
      const victim = alive[Math.floor(eventRng() * alive.length)];
      if (victim) {
        const died = hurt(victim, 8, day, god);
        report.push(
          `\u{26A0} Cave-in! ${victim.name} was hurt (-8 hp).${died ? ` \u{1F480} ${victim.name} did not survive.` : ""}`,
        );
      }
    }
  } else if (bunkerEvent === "windfall") {
    const res = (["food", "wood", "meds"] as const)[Math.floor(eventRng() * 3)] ?? "food";
    next.inv[res] = Math.min(cap, next.inv[res] + 2);
    report.push(`\u{1F4E6} Windfall: +2 ${res} in the bunker.`);
  } else if (bunkerEvent === "storm") {
    report.push(
      storm
        ? "\u{26C8} Storm outside - the generator kept the bunker dry."
        : "\u{26C8} Storm outside - scavenging was risky today.",
    );
  }

  const invasion = day >= next.level.days;
  const readiness = bunkerReadiness(next);
  let raid = raidOn(next.level, day);
  if (raid) {
    if (invasion) {
      if (readiness >= 100) raid = Math.max(0, raid - 10);
      if (hasFacility(next, "radio")) raid = Math.max(0, raid - 10);
    }
    const guards = next.party.filter(
      (p) => p.alive && !scavenged.has(p.id) && p.action.type === "guard",
    );
    const defense =
      next.security * BOARD_DEF +
      facilityCount(next, "generator") * BUNKER_DEF +
      guards.reduce((sum, g) => sum + guardPower(g), 0) +
      (invasion ? Math.floor(readiness / 5) : 0);
    const raidRng = rng(h32(seed, day, 77));
    if (defense >= raid) {
      gain += invasion ? 25 : 15;
      report.push(
        invasion
          ? `\u{1F6E1} The invasion broke on the bunker (${defense} vs ${raid}).`
          : `\u{1F6E1} Raiders hit the house and were repelled (${defense} vs ${raid}).`,
      );
    } else {
      const home = next.party.filter((p) => p.alive && !scavenged.has(p.id));
      const base = home.length ? 25 + Math.floor(raidRng() * 16) : 40 + Math.floor(raidRng() * 16);
      const pct = Math.max(
        0,
        base -
          (hasFacility(next, "storage") ? 10 : 0) +
          (invasion && readiness < 50 ? 10 : 0),
      );
      for (const key of Object.keys(next.inv) as ResourceId[]) {
        next.inv[key] -= Math.round((next.inv[key] * pct) / 100);
      }
      next.security = Math.max(0, next.security - 1);
      let extra = "";
      if (home.length) {
        const victim = home[Math.floor(raidRng() * home.length)];
        if (victim) {
          let injury = 12 + Math.floor(raidRng() * 11);
          if (victim.trait === "Tough") injury = Math.round(injury * 0.7);
          const died = hurt(victim, injury, day, god);
          extra =
            ` ${victim.name} was hurt (-${injury} hp).` +
            (died ? ` \u{1F480} ${victim.name} died defending the house.` : "");
        }
      }
      report.push(
        `\u{1F525} Raiders broke in (${defense} vs ${raid}): -${pct}% supplies, boards torn.${extra}`,
      );
    }
  } else {
    report.push("\u{1F319} A quiet night passed.");
  }

  /* 3) dawn: fatigue, hunger, auto-eat, attrition */
  let alive = next.party.filter((p) => p.alive);
  const bedBonus = facilityCount(next, "bed") * 8;
  for (const p of alive) {
    p.fatigue = clamp(p.fatigue + (FAT[p.action.type] ?? -55) - bedBonus, 0, 100);
    p.hunger = clamp(p.hunger + HUNGER_DAY, 0, 100);
  }
  let ate = 0;
  const eaters = alive.slice().sort((a, b) => b.hunger - a.hunger);
  for (const p of eaters) {
    if (p.hunger >= EAT_AT && next.inv.food > 0) {
      next.inv.food -= 1;
      ate += 1;
      p.hunger = clamp(p.hunger - (p.trait === "Chef" ? EAT_CHEF : EAT_BASE), 0, 100);
    }
  }
  if (ate) report.push(`\u{1F37D} The team ate ${ate} food at dawn.`);
  const farm = facilityCount(next, "farm");
  if (farm) {
    next.inv.food = Math.min(cap, next.inv.food + farm);
    report.push(`\u{1F33E} The farm added ${farm} food.`);
  }
  for (const p of alive) {
    if (p.hunger >= 100) {
      if (hurt(p, 20, day, god)) report.push(`\u{1F480} ${p.name} starved.`);
      else report.push(`\u26A0 ${p.name} is starving (-20 hp).`);
    } else if (p.hunger >= 80) {
      if (hurt(p, 10, day, god)) report.push(`\u{1F480} ${p.name} starved.`);
      else report.push(`\u26A0 ${p.name} is going hungry (-10 hp).`);
    }
    if (p.alive && p.fatigue >= EXH) {
      if (hurt(p, EXH_DRAIN, day, god)) report.push(`\u{1F480} ${p.name} collapsed from exhaustion.`);
      else report.push(`\u26A0 ${p.name} is exhausted (-${EXH_DRAIN} hp).`);
    }
  }
  alive = next.party.filter((p) => p.alive);
  next.day += 1;
  if (!alive.length) next.phase = "lost";
  else if (next.day > next.level.days) next.phase = "won";
  const readyNow = bunkerReadiness(next);
  if (readyNow >= 100 && next.bunker.readyDay === null) {
    next.bunker.readyDay = day;
    gain += 15;
    report.push("\u2705 Bunker ready - every check is covered.");
  }
  if (next.phase === "won" && next.bunker.readyDay !== null) {
    gain += Math.max(0, next.level.days - next.bunker.readyDay) * 2;
  }
  next.scores[cmd] = (next.scores[cmd] ?? 0) + gain;
  next.report = report;
  return { next, report, gain };
}

/* ---------------------------------- planner --------------------------------- */

export type SurvivorPlan = Record<string, SurvivorAction>;

/** Reference policy - also used by the bot and by the solvability check. */
export function planFor(st: WarState, r: () => number): SurvivorPlan {
  const plan: SurvivorPlan = {};
  const alive = st.party.filter((p) => p.alive);
  const raid = raidOn(st.level, st.day);
  const soon = raidOn(st.level, st.day) || raidOn(st.level, st.day + 1) ? 1 : 0;
  let meds = st.inv.meds;
  let wood = st.inv.wood;
  let boards = st.security;
  const guards: Survivor[] = [];
  const wounded = alive.some((p) => p.hp < 60);
  const pickZone = (): ZoneId => {
    if (st.inv.food < alive.length * 2) return "market";
    if (wounded && st.inv.meds < 1) return "clinic";
    if (st.inv.wood < BOARD_COST) return "ruins";
    const value = r();
    return value < 0.5 ? "market" : value < 0.8 ? "ruins" : "clinic";
  };
  alive.forEach((p, index) => {
    let action: SurvivorAction;
    if (p.hp <= 40 && meds > 0) {
      meds -= 1;
      action = { type: "heal", zone: null };
    } else if (p.fatigue >= 72) action = { type: "rest", zone: null };
    else if (soon && boards < MAX_BOARDS && wood >= BOARD_COST + 2 && p.trait !== "Tough") {
      wood -= BOARD_COST;
      boards += 1;
      action = { type: "board", zone: null };
    } else if (raid && !guards.length && (p.trait === "Tough" || alive.length <= 2 || index === alive.length - 1)) {
      guards.push(p);
      action = { type: "guard", zone: null };
    } else if (p.fatigue >= 55) action = { type: "rest", zone: null };
    else action = { type: "scavenge", zone: pickZone() };
    plan[p.id] = action;
  });
  const defense = (): number => boards * BOARD_DEF + guards.reduce((sum, g) => sum + guardPower(g), 0);
  if (raid && defense() < raid) {
    const candidates = alive
      .filter((p) => plan[p.id]?.type === "scavenge" || plan[p.id]?.type === "rest")
      .sort((a, b) => guardPower(b) - guardPower(a));
    const pick = candidates[0];
    if (pick) {
      plan[pick.id] = { type: "guard", zone: null };
      guards.push(pick);
    }
  }
  if (raid && defense() < raid && boards < MAX_BOARDS && st.inv.wood >= BOARD_COST) {
    const pick = alive.find((p) => plan[p.id]?.type === "scavenge");
    if (pick) {
      plan[pick.id] = { type: "board", zone: null };
      boards += 1;
    }
  }
  if (st.inv.food < alive.length * 1.5 && !Object.values(plan).some((a) => a.type === "scavenge")) {
    const candidates = alive
      .filter((p) => plan[p.id]?.type !== "heal")
      .sort((a, b) => a.fatigue - b.fatigue);
    const pick = candidates[0];
    if (pick) plan[pick.id] = { type: "scavenge", zone: "market" };
  }
  // Bunker chores only when the house is quiet and the pantry is healthy, so
  // the reference policy keeps winning the legacy levels.
  if (!raid && st.inv.food >= alive.length * 3) {
    const config = bunkerConfigFor(st.level, st.levelNum);
    const damaged = st.bunker.rooms.some((room) => room.damaged);
    const built = st.bunker.rooms.filter((room) => room.facility).length;
    const dug = st.bunker.rooms.filter((room) => room.dug).length;
    const emptyRoom = st.bunker.rooms.findIndex(
      (room) => room.dug && !room.facility && !room.damaged,
    );
    const missing = FACILITY_ORDER.find(
      (id) => !st.bunker.rooms.some((room) => room.facility === id),
    );
    let chore: SurvivorAction | null = null;
    if (damaged) {
      chore = { type: "dig", zone: null };
    } else if (
      missing &&
      built < config.facilityTarget &&
      emptyRoom >= 0 &&
      st.inv.wood >= (FACILITY_COSTS[missing].wood ?? 0)
    ) {
      chore = { type: "build", zone: null, facility: missing, room: emptyRoom };
    } else if (dug < config.digTarget) {
      chore = { type: "dig", zone: null };
    }
    if (chore) {
      const pick = alive.find((p) => plan[p.id]?.type === "scavenge");
      if (pick) plan[pick.id] = chore;
    }
  }
  return plan;
}

/* -------------------------------- run state --------------------------------- */

export function createRunState(level: WarLevelData, levelNum: number, seats: readonly string[]): WarState {
  const scores: Record<string, number> = {};
  for (const seat of seats) scores[seat] = 0;
  const num = Math.max(1, Math.floor(levelNum || 1));
  return {
    v: 3,
    seed: level.seed,
    level,
    levelNum: num,
    day: 1,
    phase: "play",
    party: makeParty(level.seed),
    inv: { food: level.start.food, wood: level.start.wood, meds: level.start.meds },
    security: 0,
    bunker: makeBunker(level.seed),
    seats: seats.slice(),
    scores,
    cheats: { god: false, used: false },
    report: [],
    log: [],
  };
}

export function applyPlan(st: WarState, plan: SurvivorPlan): WarState {
  for (const p of st.party) {
    const action = plan[p.id];
    if (p.alive && action) p.action = { type: action.type, zone: action.zone ?? null };
  }
  return st;
}

export function simPolicy(level: WarLevelData, attempt: number): WarState {
  let st = createRunState(level, 1, [HUMAN_SEAT]);
  const r = rng(h32(level.seed, attempt, 13));
  while (st.phase === "play") {
    st = applyPlan(st, planFor(st, r));
    st = resolveDay(st).next;
  }
  return st;
}

/** A level is accepted only if the reference policy can beat it. */
export function verifyLevel(level: WarLevelData): boolean {
  for (let attempt = 0; attempt < 6; attempt += 1) {
    if (simPolicy(level, attempt).phase === "won") return true;
  }
  return false;
}

/**
 * Build a playable run. The legacy "safety bump" is kept: if the reference
 * policy cannot beat a level, supplies are nudged on a clone (the static level
 * table itself is never mutated).
 */
export function newGame(level: WarLevelData, levelNum: number, seats: readonly string[]): WarState {
  const clone = JSON.parse(JSON.stringify(level)) as WarLevelData;
  let bumps = 0;
  while (!verifyLevel(clone) && bumps < 4) {
    bumps += 1;
    clone.start.food += 2;
    clone.start.wood += 2;
    clone.start.meds += 1;
    const finale = clone.raids[clone.days];
    if (finale) clone.raids[clone.days] = finale - 3;
  }
  return createRunState(clone, levelNum, seats);
}

/* --------------------------------- checklist -------------------------------- */

/** The legacy "the house keeps score of your plan" checklist. */
export function checklist(st: WarState): ChecklistItem[] {
  const alive = living(st);
  const raid = raidOn(st.level, st.day);
  const def = estimateDefense(st);
  const items: ChecklistItem[] = [];
  if (raid) {
    items.push({
      done: def >= raid,
      text: `Tonight's raid ~${raid} vs your defense ${def}. ${def >= raid ? "You can hold." : "Add a Guard or Board Up!"}`,
    });
  } else {
    items.push({ done: true, text: "Quiet night - a good time to scavenge." });
  }
  const eaters = alive.filter((p) => p.hunger + HUNGER_DAY >= EAT_AT).length;
  items.push({ done: st.inv.food >= eaters, text: `Morning meals: ${st.inv.food} food for ${eaters} eaters.` });
  const tired = alive.filter((p) => p.fatigue >= EXH);
  if (tired.length) {
    items.push({
      done: tired.every((p) => p.action.type === "rest"),
      text: `Exhausted: ${tired.map((p) => p.name).join(", ")} - let them Rest.`,
    });
  }
  const wounded = alive.filter((p) => p.hp <= 40);
  if (wounded.length && st.inv.meds > 0) {
    items.push({
      done: wounded.every((p) => p.action.type === "heal"),
      text: `Wounded: ${wounded.map((p) => p.name).join(", ")} - Heal (1 med).`,
    });
  }
  if (!alive.some((p) => p.action.type === "scavenge") && st.inv.food < 8) {
    items.push({ done: false, text: "Nobody is scavenging - supplies will run low." });
  }
  const readiness = bunkerReadiness(st);
  items.push({
    done: readiness >= 100,
    text: `Bunker ready ${readiness}% - dig, build and stock to raise it.`,
  });
  return items.slice(0, 4);
}

/* ----------------------------------- hint ----------------------------------- */

export interface SurvivorHint {
  pid: string;
  action: SurvivorAction;
  text: string;
}

/** Deterministic per-day hint using the same reference policy as the validator. */
export function hintFor(st: WarState, pid?: string): SurvivorHint | null {
  if (st.phase !== "play") return null;
  const target = st.party.find((p) => p.alive && p.id === pid) ?? st.party.find((p) => p.alive);
  if (!target) return null;
  const plan = planFor(st, rng(h32(st.seed, st.day, 131)));
  const action = plan[target.id] ?? { type: "rest", zone: null };
  let text: string;
  if (action.type === "scavenge") {
    const zone = action.zone ?? "market";
    text = `${target.name}: scavenge ${ZONES[zone].label} (${ZONES[zone].hint}).`;
  } else if (action.type === "board") {
    text = `${target.name}: board up a window (4 wood, +${BOARD_DEF} def).`;
  } else if (action.type === "guard") {
    text = `${target.name}: guard tonight (+${Math.round(guardPower(target))} def).`;
  } else if (action.type === "heal") {
    text = `${target.name}: heal with a med (+${HEAL_AMT} hp).`;
  } else if (action.type === "dig") {
    text = `${target.name}: dig or repair a bunker room.`;
  } else if (action.type === "build") {
    const facility = action.facility ?? "storage";
    text = `${target.name}: build the ${FACILITY_META[facility].label} in the bunker.`;
  } else if (action.type === "scout") {
    text = `${target.name}: scout the bunker for caches.`;
  } else {
    text = `${target.name}: rest (fatigue -55).`;
  }
  return { pid: target.id, action, text };
}

/* ----------------------------- level soundness ------------------------------ */

export interface WarLevelProblem {
  code: string;
  message: string;
}

/** Structural checks shared by the campaign validator and the session. */
export function levelProblems(level: WarLevelData): WarLevelProblem[] {
  const problems: WarLevelProblem[] = [];
  const push = (code: string, message: string): void => {
    problems.push({ code, message });
  };
  if (!level.name.trim()) push("wos/name", "Level name is empty.");
  if (!Number.isInteger(level.seed) || level.seed < 0) {
    push("wos/seed", `Seed ${level.seed} must be a non-negative integer.`);
  }
  if (!Number.isInteger(level.days) || level.days < 1 || level.days > 30) {
    push("wos/days", `Days ${level.days} must be an integer between 1 and 30.`);
  }
  for (const key of ["food", "wood", "meds"] as const) {
    const value = level.start[key];
    if (!Number.isInteger(value) || value < 0 || value > CAP) {
      push("wos/start", `${key} start ${value} must be an integer 0-${CAP}.`);
    }
  }
  const days = Object.keys(level.raids);
  if (!days.length) push("wos/raids", "Level needs at least one scheduled raid.");
  for (const key of days) {
    const day = Number(key);
    const strength = level.raids[day];
    if (!Number.isInteger(day) || day < 1 || day > level.days) {
      push("wos/raid-day", `Raid day ${key} must be within 1-${level.days}.`);
    }
    if (typeof strength !== "number" || !Number.isFinite(strength) || strength <= 0) {
      push("wos/raid-strength", `Raid strength on day ${key} must be a positive number.`);
    }
  }
  if (!ZONES[level.boost]) push("wos/boost", `Unknown boosted zone "${level.boost}".`);
  if (!level.target || typeof level.target.survive !== "boolean") {
    push("wos/target", "Target must declare whether the team has to survive.");
  } else {
    if (!Number.isInteger(level.target.minAlive) || level.target.minAlive < 1 || level.target.minAlive > SURVIVORS.length) {
      push("wos/min-alive", `minAlive ${level.target.minAlive} must be 1-${SURVIVORS.length}.`);
    }
    if (!Number.isFinite(level.target.score) || level.target.score < 0) {
      push("wos/score", `Score target ${level.target.score} must be >= 0.`);
    }
  }
  if (level.bunker) {
    const bunker = level.bunker;
    if (!Number.isInteger(bunker.digTarget) || bunker.digTarget < 1 || bunker.digTarget > BUNKER_ROOMS) {
      push("wos/bunker-dig", `Bunker dig target ${bunker.digTarget} must be 1-${BUNKER_ROOMS}.`);
    }
    if (
      !Number.isInteger(bunker.facilityTarget) ||
      bunker.facilityTarget < 0 ||
      bunker.facilityTarget > FACILITY_ORDER.length
    ) {
      push(
        "wos/bunker-facility",
        `Bunker facility target ${bunker.facilityTarget} must be 0-${FACILITY_ORDER.length}.`,
      );
    }
    for (const key of ["food", "wood", "meds"] as const) {
      const value = bunker.stock[key];
      if (!Number.isFinite(value) || value < 0) {
        push("wos/bunker-stock", `Bunker ${key} target ${value} must be >= 0.`);
      }
    }
    for (const [dayKey, kind] of Object.entries(bunker.events ?? {})) {
      const day = Number(dayKey);
      if (!Number.isInteger(day) || day < 1 || day > level.days) {
        push("wos/bunker-event-day", `Bunker event day ${dayKey} must be within 1-${level.days}.`);
      }
      if (!["calm", "cavein", "storm", "windfall"].includes(kind)) {
        push("wos/bunker-event", `Unknown bunker event "${kind}".`);
      }
    }
  }
  return problems;
}

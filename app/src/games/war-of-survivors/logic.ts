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

export type ZoneId = "ruins" | "market" | "clinic";
export type ActionType = "rest" | "scavenge" | "guard" | "board" | "heal";
export type ResourceId = "food" | "wood" | "meds";
export type Phase = "play" | "won" | "lost";

export interface SurvivorAction {
  type: ActionType;
  zone: ZoneId | null;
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

/** Plain, serialisable level payload (100 static levels + endless generator). */
export interface WarLevelData {
  name: string;
  seed: number;
  days: number;
  start: Supplies;
  raids: Record<number, number>;
  boost: ZoneId;
  target: WarTarget;
  endless?: boolean;
}

export interface WarState {
  v: 2;
  seed: number;
  level: WarLevelData;
  levelNum: number;
  day: number;
  phase: Phase;
  party: Survivor[];
  inv: Supplies;
  security: number;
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
};

export const ACTS: readonly ActionType[] = ["rest", "scavenge", "guard", "board", "heal"];

export const ACT_META: Record<ActionType, { label: string; icon: string; hint: string }> = {
  rest: { label: "Rest", icon: "\u{1F634}", hint: "fatigue -55" },
  scavenge: { label: "Scavenge", icon: "\u{1F392}", hint: "loot, some risk" },
  guard: { label: "Guard", icon: "\u{1F6E1}", hint: "defend tonight" },
  board: { label: "Board Up", icon: "\u{1F528}", hint: "4 wood, +12 def" },
  heal: { label: "Heal", icon: "\u{1F48A}", hint: "1 med, +35 hp" },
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
  return def;
}

function lootSalt(zone: ZoneId, pid: string): number {
  return 10 + ZONE_ORDER.indexOf(zone) * 16 + pid.charCodeAt(0);
}

function lootKeys(loot: Partial<Record<ResourceId, number>>): ResourceId[] {
  return Object.keys(loot) as ResourceId[];
}

export function sanitizeAction(value: Partial<SurvivorAction> | null | undefined): SurvivorAction {
  const type = value && ACTS.includes(value.type as ActionType) ? (value.type as ActionType) : "rest";
  const rawZone = value?.zone;
  const zone = type === "scavenge" && rawZone && ZONES[rawZone] ? rawZone : type === "scavenge" ? "market" : null;
  return { type, zone };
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
    } else if (type === "scavenge") {
      const zone = p.action.zone ?? "market";
      const z = ZONES[zone];
      const lootRng = rng(h32(seed, day, lootSalt(zone, p.id)));
      const loot = rollLoot(next, p, lootRng);
      scavenged.add(p.id);
      const risk = Math.max(0, z.risk - (p.trait === "Careful" ? 0.1 : 0));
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
        next.inv[key] = Math.min(CAP, before + amount);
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

  /* 2) raid tonight */
  const raid = raidOn(next.level, day);
  if (raid) {
    const guards = next.party.filter(
      (p) => p.alive && !scavenged.has(p.id) && p.action.type === "guard",
    );
    const defense = next.security * BOARD_DEF + guards.reduce((sum, g) => sum + guardPower(g), 0);
    const raidRng = rng(h32(seed, day, 77));
    if (defense >= raid) {
      gain += 15;
      report.push(`\u{1F6E1} Raiders hit the house and were repelled (${defense} vs ${raid}).`);
    } else {
      const home = next.party.filter((p) => p.alive && !scavenged.has(p.id));
      const pct = home.length ? 25 + Math.floor(raidRng() * 16) : 40 + Math.floor(raidRng() * 16);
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
  for (const p of alive) {
    p.fatigue = clamp(p.fatigue + (FAT[p.action.type] ?? -55), 0, 100);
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
  return plan;
}

/* -------------------------------- run state --------------------------------- */

export function createRunState(level: WarLevelData, levelNum: number, seats: readonly string[]): WarState {
  const scores: Record<string, number> = {};
  for (const seat of seats) scores[seat] = 0;
  return {
    v: 2,
    seed: level.seed,
    level,
    levelNum: Math.max(1, Math.floor(levelNum || 1)),
    day: 1,
    phase: "play",
    party: makeParty(level.seed),
    inv: { food: level.start.food, wood: level.start.wood, meds: level.start.meds },
    security: 0,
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
  return problems;
}

/**
 * City Take Over - pure rules and real-time simulation.
 *
 * Ported from the legacy `Gaming/city-take-over.js` pure-logic block. No Phaser,
 * no DOM, no storage: every function only touches the serialisable game state.
 */

export const MAP_WIDTH = 800;
export const MAP_HEIGHT = 520;

/** 1..5 stars (internal level 0..4). */
export const MAX_STARS = 5;
export const RADII = [14, 17, 21, 25, 30] as const;
/** Troop production per second for each star level. */
export const RATES = [0.5, 0.75, 1.05, 1.4, 1.9] as const;
/** Cost to upgrade 1->2->3->4->5 stars. */
export const UPCOST = [20, 25, 35, 50] as const;
/** Garrison capacity for each star level. */
export const CAPS = [80, 150, 250, 360, 500] as const;
/** Troop travel speed in map units per second. */
export const SPEED = 55;
export const RECRUIT_N = 12;
export const RECRUIT_CD = 8;
export const COL = ["#38bdf8", "#f87171"] as const;
export const NEUTRAL = "#64748b";
export const SIDE_NAME = ["Azure", "Ruby"] as const;
/** Floating combat text lifetime in seconds. */
export const FX_TTL = 1.3;

export function capOf(stars: number): number {
  return CAPS[Math.max(0, Math.min(stars, MAX_STARS - 1))] ?? 80;
}

export function radiusOf(stars: number): number {
  return RADII[Math.max(0, Math.min(stars, MAX_STARS - 1))] ?? 14;
}

export function upgradeCost(stars: number): number | null {
  if (stars >= MAX_STARS - 1) return null;
  return UPCOST[Math.max(0, stars)] ?? null;
}

export function colorOf(owner: number): string {
  return owner < 0 ? NEUTRAL : (COL[owner] ?? NEUTRAL);
}

export interface CityAiConfig {
  /** Base delay between AI decisions (seconds). */
  readonly d: number;
  /** Random jitter added to the delay. */
  readonly j: number;
  /** Aggression, 0..1. */
  readonly a: number;
  /** Upgrade bias, 0..1. */
  readonly ub: number;
  /** Smartness, 0..1. */
  readonly sm: number;
}

export interface CityObjective {
  readonly type: "conquer_all";
}

/**
 * Plain, serialisable level payload. `hq` is
 * [player stars, player troops, rival stars, rival troops], `center` is
 * [stars, owner, troops] and each pair is [x, y, stars, owner, troops].
 * Every pair is mirrored around the map centre to keep the map fair.
 */
export interface CityLevelData {
  readonly id: number;
  readonly name: string;
  readonly hq: readonly [number, number, number, number];
  readonly center: readonly [number, number, number];
  readonly pairs: readonly (readonly [number, number, number, number, number])[];
  readonly ai: CityAiConfig;
  readonly objective: CityObjective;
}

export interface CityNode {
  x: number;
  y: number;
  /** Star level 0..4. */
  s: number;
  /** -1 neutral, 0 player, 1 rival. */
  owner: number;
  /** Garrison troops. */
  u: number;
  /** Recruit cooldown seconds. */
  rc: number;
}

export interface Troop {
  id: number;
  x: number;
  y: number;
  from: number;
  to: number;
  owner: number;
  n: number;
  dx: number;
  dy: number;
  left: number;
  dist: number;
  done?: boolean;
}

export interface FloatingText {
  x: number;
  y: number;
  txt: string;
  c: string;
  born: number;
}

export interface GameState {
  seed: number;
  /** Seeded RNG cursor (mulberry32). */
  rs: number;
  t: number;
  over: boolean;
  /** 0 player, 1 rival, -2 draw. */
  winner: number;
  /** Side that "moves first" (AI timer + HUD only). */
  first: number;
  b: CityNode[];
  troops: Troop[];
  fx: FloatingText[];
  nextId: number;
  aiT: number;
  aiOn: boolean;
  boost: number;
  levelNum: number;
  levelName: string;
  aiCfg: CityAiConfig;
  objective: CityObjective;
  endless: boolean;
}

/** Deterministic mulberry32 step; mutates the cursor like the legacy `rand`. */
export function rand(source: { rs: number }): number {
  source.rs = (source.rs + 0x6d2b79f5) >>> 0;
  let t = source.rs;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** Standalone seeded RNG used by the endless level generator. */
export function createSeededRandom(seed: number): () => number {
  const source = { rs: seed >>> 0 };
  return () => rand(source);
}

export function pushFx(st: GameState, x: number, y: number, txt: string, c: string): void {
  st.fx.push({ x, y, txt, c, born: st.t });
}

/** Builds the city list for a level blueprint, mirroring the pairs. */
export function buildNodes(level: CityLevelData): CityNode[] {
  const nodes: CityNode[] = [];
  const add = (x: number, y: number, s: number, owner: number, u: number): void => {
    nodes.push({ x, y, s, owner, u, rc: 0 });
  };
  const [playerStars, playerTroops, rivalStars, rivalTroops] = level.hq;
  add(86, MAP_HEIGHT - 86, playerStars, 0, playerTroops);
  add(MAP_WIDTH - 86, 86, rivalStars, 1, rivalTroops);

  const [centerStars, centerOwner, centerTroops] = level.center;
  const cx = MAP_WIDTH / 2 + (((level.id * 37) % 21) - 10);
  const cy = MAP_HEIGHT / 2 + (((level.id * 53) % 21) - 10);
  add(cx, cy, centerStars, centerOwner, centerTroops);

  for (const pair of level.pairs) {
    const [x, y, s, owner, u] = pair;
    add(x, y, s, owner, u);
    add(MAP_WIDTH - x, MAP_HEIGHT - y, s, owner, u);
  }
  return nodes;
}

export function newGame(seed: number, level: CityLevelData): GameState {
  const st: GameState = {
    seed: seed >>> 0,
    rs: seed >>> 0,
    t: 0,
    over: false,
    winner: -1,
    first: 0,
    b: [],
    troops: [],
    fx: [],
    nextId: 1,
    aiT: 0,
    aiOn: true,
    boost: 1,
    levelNum: level.id,
    levelName: level.name,
    aiCfg: { ...level.ai },
    objective: { ...level.objective },
    endless: level.id > 100,
  };
  st.first = rand(st) < 0.5 ? 0 : 1;
  st.aiT =
    st.first === 1
      ? st.aiCfg.d * 0.5 + rand(st) * st.aiCfg.j
      : st.aiCfg.d + rand(st) * st.aiCfg.j;
  st.b = buildNodes(level);
  return st;
}

export function sendTroop(
  st: GameState,
  side: number,
  from: number,
  to: number,
  frac: number,
): boolean {
  if (!Number.isInteger(from) || !Number.isInteger(to)) return false;
  const s = st.b[from];
  const d = st.b[to];
  if (!s || !d || from === to || s.owner !== side || s.u < 2) return false;
  const proportion = Math.min(1, Math.max(0.1, frac || 0.5));
  const n = Math.min(Math.floor(s.u), Math.max(1, Math.floor(s.u * proportion)));
  s.u -= n;
  pushFx(st, s.x, s.y - radiusOf(s.s) - 8, `\u2212${n}`, "#94a3b8");
  const dist = Math.hypot(d.x - s.x, d.y - s.y) || 1;
  st.troops.push({
    id: st.nextId++,
    x: s.x,
    y: s.y,
    from,
    to,
    owner: side,
    n,
    dx: (d.x - s.x) / dist,
    dy: (d.y - s.y) / dist,
    left: dist,
    dist,
  });
  return true;
}

/** Adds one batch of troops to an owned city (double tap / button / G). */
export function recruit(st: GameState, side: number, index: number): boolean {
  const d = st.b[index];
  if (!d || d.owner !== side || d.rc > 0) return false;
  d.u = Math.min(capOf(d.s), d.u + RECRUIT_N);
  d.rc = RECRUIT_CD;
  pushFx(st, d.x, d.y - radiusOf(d.s) - 8, `+${RECRUIT_N}`, "#4ade80");
  return true;
}

/** Spends troops to raise a city's star level, production and capacity. */
export function upgradeCity(st: GameState, side: number, index: number): boolean {
  const d = st.b[index];
  if (!d || d.owner !== side || d.s >= MAX_STARS - 1) return false;
  const cost = UPCOST[d.s];
  if (cost === undefined) return false;
  if (d.u < cost + 4) return false;
  d.u -= cost;
  d.s += 1;
  pushFx(st, d.x, d.y - radiusOf(d.s) - 8, `\u2212${cost}`, "#f87171");
  pushFx(st, d.x, d.y - radiusOf(d.s) - 24, `LV${d.s + 1}`, "#4ade80");
  return true;
}

export type CheatKind = "troops" | "upgrade" | "weaken" | "capture" | "freeze" | "turbo";

export function applyCheat(st: GameState, kind: string, cursor: number): void {
  const mine = st.b.filter((city) => city.owner === 0);
  if (kind === "troops") {
    for (const d of mine) {
      d.u = Math.min(capOf(d.s), d.u + 100);
      pushFx(st, d.x, d.y - radiusOf(d.s) - 8, "+100", "#4ade80");
    }
  } else if (kind === "upgrade") {
    for (const d of mine) {
      d.s = MAX_STARS - 1;
      pushFx(st, d.x, d.y - radiusOf(d.s) - 8, "MAX", "#4ade80");
    }
  } else if (kind === "weaken") {
    for (const d of st.b) {
      if (d.owner !== 1) continue;
      d.u = 1;
      pushFx(st, d.x, d.y - 22, "\u2212", "#f87171");
    }
  } else if (kind === "capture") {
    const d = st.b[cursor];
    if (d && d.owner !== 0) {
      d.owner = 0;
      d.u = 10;
      d.rc = 0;
      pushFx(st, d.x, d.y - 24, "\u2691", COL[0]);
    }
  } else if (kind === "freeze") {
    st.aiOn = !st.aiOn;
  } else if (kind === "turbo") {
    st.boost = st.boost === 1 ? 5 : 1;
  }
}

export function resolveArrival(st: GameState, tr: Troop): void {
  const d = st.b[tr.to];
  if (!d) return;
  if (d.owner === tr.owner) {
    d.u = Math.min(capOf(d.s), d.u + tr.n);
    pushFx(st, d.x, d.y - radiusOf(d.s) - 8, `+${tr.n}`, "#4ade80");
    return;
  }
  d.u -= tr.n;
  if (d.u < 0) {
    d.owner = tr.owner;
    d.u = -d.u;
    d.rc = 0;
    pushFx(st, d.x, d.y - radiusOf(d.s) - 8, "\u2691", colorOf(tr.owner));
  } else {
    pushFx(st, d.x, d.y - radiusOf(d.s) - 8, `\u2212${tr.n}`, "#f87171");
  }
}

export interface AiMove {
  type: "send" | "recruit" | "upgrade";
  from?: number;
  to?: number;
  frac?: number;
  i?: number;
}

/**
 * AI (side 1): attacks while ahead, upgrades while rich, otherwise stacks
 * troops / recruits. Behaviour is parameterised by the level AI config.
 */
export function aiThink(st: GameState): AiMove | null {
  const cfg = st.aiCfg;
  const mine = st.b
    .map((city, i) => ({ city, i }))
    .filter((entry) => entry.city.owner === 1);
  if (mine.length === 0) return null;
  mine.sort((a, b) => b.city.u - a.city.u);
  const src = mine[0];
  if (!src) return null;

  if (
    src.city.s < MAX_STARS - 1 &&
    src.city.u >= (UPCOST[src.city.s] ?? 0) + 30 &&
    rand(st) < 0.25 + cfg.ub * 0.5
  ) {
    return { type: "upgrade", i: src.i };
  }

  const targets = st.b
    .map((city, i) => ({ city, i }))
    .filter((entry) => entry.city.owner !== 1)
    .map((entry) => ({
      entry,
      cost:
        entry.city.u +
        Math.hypot(entry.city.x - src.city.x, entry.city.y - src.city.y) * 0.3 +
        (entry.city.owner === -1 ? -8 : 0),
    }))
    .sort((a, b) => a.cost - b.cost);
  const best = targets[0];

  // Lower threshold means the AI attacks earlier (harder).
  const aggro = 0.85 - cfg.a * 0.25;
  const minSend = 6 + Math.floor((1 - cfg.sm) * 6);
  if (best && src.city.u >= minSend && best.entry.city.u + 6 < src.city.u * aggro) {
    return { type: "send", from: src.i, to: best.entry.i, frac: 0.65 + cfg.a * 0.2 };
  }

  const second = mine[1];
  if (second && second.city.u > 12) {
    return { type: "send", from: second.i, to: src.i, frac: 0.5 };
  }

  if (src.city.rc <= 0 && src.city.u < (cfg.sm > 0.7 ? 40 : 55)) {
    return { type: "recruit", i: src.i };
  }

  if (cfg.sm > 0.6 && best && second && second.city.u > best.entry.city.u + 10) {
    return { type: "send", from: second.i, to: best.entry.i, frac: 0.7 };
  }
  return null;
}

export function hasSide(st: GameState, side: number): boolean {
  return st.b.some((city) => city.owner === side) || st.troops.some((troop) => troop.owner === side);
}

export function checkEnd(st: GameState): void {
  if (st.over) return;
  let winner = -1;
  if (st.b.every((city) => city.owner === 0)) winner = 0;
  else if (st.b.every((city) => city.owner === 1)) winner = 1;
  else if (!hasSide(st, 0) && !hasSide(st, 1)) winner = -2;
  else if (!hasSide(st, 0)) winner = 1;
  else if (!hasSide(st, 1)) winner = 0;
  if (winner !== -1) {
    st.over = true;
    st.winner = winner;
  }
}

export function stepGame(st: GameState, dt: number, withAI: boolean): void {
  if (st.over) return;
  st.t += dt;

  for (const city of st.b) {
    if (city.owner >= 0) {
      const rate = (RATES[city.s] ?? 0.5) * (city.owner === 0 ? st.boost : 1);
      city.u = Math.min(capOf(city.s), city.u + rate * dt);
    }
    if (city.rc > 0) city.rc = Math.max(0, city.rc - dt);
  }

  if (withAI && st.aiOn) {
    st.aiT -= dt;
    if (st.aiT <= 0) {
      st.aiT = st.aiCfg.d + rand(st) * st.aiCfg.j;
      const move = aiThink(st);
      if (move) {
        if (move.type === "send" && move.from !== undefined && move.to !== undefined) {
          sendTroop(st, 1, move.from, move.to, move.frac ?? 0.5);
        } else if (move.type === "recruit" && move.i !== undefined) {
          recruit(st, 1, move.i);
        } else if (move.type === "upgrade" && move.i !== undefined) {
          upgradeCity(st, 1, move.i);
        }
      }
    }
  }

  for (const troop of st.troops) {
    const step = Math.min(SPEED * dt, troop.left);
    troop.x += troop.dx * step;
    troop.y += troop.dy * step;
    troop.left -= step;
    if (troop.left <= 0.01) {
      troop.done = true;
      resolveArrival(st, troop);
    }
  }
  st.troops = st.troops.filter((troop) => !troop.done);
  st.fx = st.fx.filter((fx) => st.t - fx.born < FX_TTL);
  checkEnd(st);
}

export interface SideSummary {
  cities: number;
  troops: number;
}

export function sideSummary(st: GameState, side: number): SideSummary {
  let cities = 0;
  let troops = 0;
  for (const city of st.b) {
    if (city.owner !== side) continue;
    cities += 1;
    troops += city.u;
  }
  for (const troop of st.troops) {
    if (troop.owner === side) troops += troop.n;
  }
  return { cities, troops: Math.floor(troops) };
}

export function ownedCityIndexes(st: GameState, side: number): number[] {
  const result: number[] = [];
  st.b.forEach((city, i) => {
    if (city.owner === side) result.push(i);
  });
  return result;
}

/** Cycles the selection through the cities owned by `side`. */
export function cycleOwned(st: GameState, side: number, current: number, dir: number): number {
  const own = ownedCityIndexes(st, side);
  if (own.length === 0) return -1;
  const position = own.indexOf(current);
  const next = (position + dir + own.length) % own.length;
  return own[next] ?? -1;
}

/** Cycles the target through every other city. */
export function cycleTarget(st: GameState, selected: number, current: number, dir: number): number {
  if (selected < 0) return -1;
  const all = st.b.map((_, i) => i).filter((i) => i !== selected);
  if (all.length === 0) return -1;
  const position = all.indexOf(current);
  const next = (position + dir + all.length) % all.length;
  return all[next] ?? -1;
}

/** Nearest city not owned by `side`, falling back to the nearest city. */
export function nearestTarget(st: GameState, from: number, side: number): number {
  const source = st.b[from];
  if (!source) return -1;
  let best = -1;
  let bestDistance = Infinity;
  let fallback = -1;
  let fallbackDistance = Infinity;
  st.b.forEach((city, i) => {
    if (i === from) return;
    const distance = Math.hypot(city.x - source.x, city.y - source.y);
    if (distance < fallbackDistance) {
      fallbackDistance = distance;
      fallback = i;
    }
    if (city.owner !== side && distance < bestDistance) {
      bestDistance = distance;
      best = i;
    }
  });
  return best >= 0 ? best : fallback;
}

/** Hint: strongest owned city plus the closest city it should attack. */
export function hintMove(st: GameState, side: number): { from: number; to: number } | null {
  const own = ownedCityIndexes(st, side);
  if (own.length === 0) return null;
  let from = own[0] ?? -1;
  for (const i of own) {
    const city = st.b[i];
    const current = st.b[from];
    if (city && current && city.u > current.u) from = i;
  }
  const to = nearestTarget(st, from, side);
  if (from < 0 || to < 0) return null;
  return { from, to };
}

/** City under a map-space point, or -1. */
export function cityAtPoint(st: GameState, x: number, y: number, pad = 18): number {
  let best = -1;
  let bestDistance = Infinity;
  st.b.forEach((city, i) => {
    const distance = Math.hypot(city.x - x, city.y - y);
    if (distance < radiusOf(city.s) + pad && distance < bestDistance) {
      bestDistance = distance;
      best = i;
    }
  });
  return best;
}

export function canRecruit(st: GameState, side: number, index: number): boolean {
  const city = st.b[index];
  if (!city) return false;
  return city.owner === side && city.rc <= 0 && !st.over;
}

export function canUpgrade(st: GameState, side: number, index: number): boolean {
  const city = st.b[index];
  if (!city || city.owner !== side || st.over) return false;
  const cost = upgradeCost(city.s);
  return cost !== null && city.u >= cost + 4;
}

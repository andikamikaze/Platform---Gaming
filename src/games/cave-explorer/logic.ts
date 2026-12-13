/*
 * Pure Cave Explorer rules, platforming physics, level building and race
 * simulation, ported from Gaming/cave-explorer.js. No Phaser, no DOM: shared
 * by the scene, the campaign validator and the unit tests.
 *
 * A level is a side-scrolling cave: ground segments, jump platforms, spikes,
 * saws, patrolling bats, falling stalactites, crumble platforms, gems,
 * checkpoints and an exit. Two racers (player + bot) run it together.
 */

export const VIEW_W = 960;
export const VIEW_H = 540;
export const GRAV = 2300;
export const MOVE = 250;
export const JUMP_V = 720;
export const MAX_FALL = 1200;
export const COYOTE = 0.09;
export const JBUF = 0.12;
export const JUMP_CUT = 200;
export const PW = 26;
export const PH = 34;
export const HP0 = 3;
export const INVULN = 1.2;
export const GEM_SCORE = 25;
export const GY = 470;
export const CR_SHAKE = 0.5;
export const CR_RESPAWN = 2.5;
export const ST_SHAKE = 0.32;
export const ST_LEN = 26;
export const ST_Y0 = 26;
export const READY_T = 3;
export const BOT_SPEED = 0.93;
/** Fixed simulation step used by the session (seconds). */
export const FIXED_DT = 1 / 120;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Ground extends Rect {
  kind?: undefined;
}

export interface Platform extends Rect {
  kind: "p" | "c";
  /** Crumble index, only for kind "c". */
  ci?: number;
}

export type Solid = Ground | Platform;

export interface Spike extends Rect {}
export interface Stalactite {
  x: number;
}
export interface Saw {
  cx: number;
  amp: number;
  y: number;
  r: number;
  sp: number;
  ph: number;
}
export interface Bat {
  x0: number;
  x1: number;
  y: number;
  amp: number;
  v: number;
  ph: number;
}
export interface Gem {
  x: number;
  y: number;
}
export interface Checkpoint {
  x: number;
  y: number;
}
export interface Exit extends Rect {}

export interface CaveObjective {
  type: "reach-exit";
  parTime: number;
  gemTarget: number;
}

/** A fully built, plain-data cave level. */
export interface CaveLevel {
  seed: number;
  worldW: number;
  ground: Ground[];
  plats: Platform[];
  spikes: Spike[];
  stals: Stalactite[];
  saws: Saw[];
  bats: Bat[];
  gems: Gem[];
  cps: Checkpoint[];
  ncr: number;
  exit: Exit;
  solids: Solid[];
  specId?: number;
  name: string;
  objective: CaveObjective;
  parTime: number;
}

export type SegmentOptions = Record<string, number>;
export type SegmentValue = string | number | SegmentOptions | number[];
export type SegmentSpec = [string, ...SegmentValue[]];

/** One handcrafted campaign entry, verbatim from the legacy LEVELS table. */
export interface CaveLevelSpec {
  id: number;
  name: string;
  par: number;
  gems: number;
  segs: SegmentSpec[];
}

export const clamp = (value: number, min: number, max: number): number =>
  value < min ? min : value > max ? max : value;

export function aabb(
  ax: number,
  ay: number,
  aw: number,
  ah: number,
  bx: number,
  by: number,
  bw: number,
  bh: number,
): boolean {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

export const camClamp = (px: number, worldW: number): number =>
  clamp(px - VIEW_W * 0.4, 0, Math.max(0, worldW - VIEW_W));

/** Deterministic mulberry32 RNG, exactly the legacy sequence. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const num = (value: SegmentValue | undefined, fallback = 0): number =>
  typeof value === "number" ? value : fallback;

const opts = (value: SegmentValue | undefined): SegmentOptions =>
  value !== undefined && typeof value === "object" && !Array.isArray(value) ? value : {};

/* ============================ level building ============================ */

/**
 * Expands one campaign spec into a playable cave, exactly like the legacy
 * buildLevelFromSpec. Specs that fail the reachability check fall back to a
 * deterministic generated cave seeded from the level id.
 */
export function buildLevelFromSpec(spec: CaveLevelSpec): CaveLevel {
  const Gd: Ground[] = [];
  const P: Platform[] = [];
  const SP: Spike[] = [];
  const STa: Stalactite[] = [];
  const SWa: Saw[] = [];
  const BTa: Bat[] = [];
  const GMa: Gem[] = [];
  const CP: Checkpoint[] = [];
  let x = 0;
  let segX = 0;
  let lastSpike: Spike | null = null;
  let lastPlatGroup: Platform[] = [];

  const ground = (gx: number, w: number): Ground => {
    const g: Ground = { x: gx, y: GY, w, h: 70 };
    Gd.push(g);
    const lastCp = CP[CP.length - 1];
    if (w >= 180 && (!lastCp || g.x - lastCp.x >= 720)) CP.push({ x: g.x + 26, y: GY - 34 });
    return g;
  };

  for (const cmd of spec.segs) {
    const t = cmd[0];
    if (t === "G") {
      const w = num(cmd[1]);
      segX = x;
      ground(x, w);
      x += w;
    } else if (t === "GP") {
      const gap = num(cmd[1]);
      const w = num(cmd[2]);
      x += gap;
      segX = x;
      ground(x, w);
      x += w;
    } else if (t === "SP") {
      const w = num(cmd[1]);
      const sx = num(cmd[2]);
      const sw = num(cmd[3]);
      segX = x;
      ground(x, w);
      const spk: Spike = { x: x + sx, y: GY - 24, w: sw, h: 24 };
      SP.push(spk);
      lastSpike = spk;
      x += w;
    } else if (t === "ST") {
      const n = num(cmd[1]);
      const o = opts(cmd[2]);
      const gap0 = o.gap ?? 55;
      const rise0 = o.rise ?? 35;
      const pw0 = o.pw ?? 80;
      const land = o.land ?? 220;
      let ex = x;
      let py = GY;
      lastPlatGroup = [];
      for (let i = 0; i < n; i += 1) {
        py = Math.max(320, py - rise0);
        const px = ex + gap0;
        const p: Platform = { x: px, y: py, w: pw0, h: 14, kind: "p" };
        P.push(p);
        lastPlatGroup.push(p);
        ex = px + pw0;
      }
      segX = ex + gap0;
      ground(segX, land);
      x = segX + land;
    } else if (t === "CR") {
      const n = num(cmd[1]);
      const o = opts(cmd[2]);
      const gap0 = o.gap ?? 56;
      const pw0 = o.pw ?? 82;
      const land = o.land ?? 220;
      let py = GY - 20 - (o.pyOff ?? 0);
      let ex = x;
      lastPlatGroup = [];
      for (let i = 0; i < n; i += 1) {
        const px = ex + gap0;
        const py2 = i ? py - 20 : py;
        const p: Platform = { x: px, y: py2, w: pw0, h: 14, kind: "c" };
        P.push(p);
        lastPlatGroup.push(p);
        ex = px + pw0;
        py = py2;
      }
      segX = ex + gap0;
      ground(segX, land);
      x = segX + land;
    } else if (t === "STL") {
      const w = num(cmd[1]);
      segX = x;
      ground(x, w);
      const list = cmd[2];
      if (Array.isArray(list)) {
        for (const sx of list) {
          if (typeof sx === "number") STa.push({ x: x + sx });
        }
      }
      x += w;
    } else if (t === "BT") {
      const w = num(cmd[1]);
      const o = opts(cmd[2]);
      segX = x;
      ground(x, w);
      BTa.push({
        x0: x + (o.x0 ?? 120),
        x1: x + (o.x1 ?? w - 80),
        y: GY + (o.y ?? -46),
        amp: o.amp ?? 20,
        v: Math.min(o.v ?? 80, 80),
        ph: o.ph ?? 0,
      });
      x += w;
    } else if (t === "SW") {
      const w = num(cmd[1]);
      const o = opts(cmd[2]);
      segX = x;
      ground(x, w);
      const amp = Math.min(o.amp ?? 60, w / 2 - 110);
      SWa.push({
        cx: x + (o.cx ?? w / 2),
        amp: Math.max(20, amp),
        y: GY + (o.y ?? -16),
        r: o.r ?? 15,
        sp: Math.min(o.sp ?? 1.8, 90 / Math.max(20, amp)),
        ph: o.ph ?? 0,
      });
      x += w;
    } else if (t === "GEM") {
      const gx = cmd[1];
      const gy = cmd[2] ?? -40;
      const offset = typeof gy === "number" ? gy : -40;
      if (gx === "sp" && lastSpike) {
        GMa.push({ x: lastSpike.x + lastSpike.w / 2 - 10, y: GY + offset });
      } else if (typeof gx === "string" && gx.startsWith("lp")) {
        const idx = Number.parseInt(gx.slice(2), 10) || 0;
        const p = lastPlatGroup[idx] ?? lastPlatGroup[lastPlatGroup.length - 1];
        if (p) GMa.push({ x: p.x + p.w / 2 - 10, y: p.y + offset });
      } else if (typeof gx === "number") {
        GMa.push({ x: segX + gx - 10, y: GY + offset });
      }
    }
  }

  if (Gd.length === 0) ground(0, 600);
  const lastG = Gd[Gd.length - 1] as Ground;
  const minEnd = lastG.x + lastG.w;
  const worldW = Math.max(minEnd + 120, x + 120);
  if (lastG.x + lastG.w < worldW - 60) lastG.w = worldW - 60 - lastG.x;
  const firstG = Gd[0] as Ground;
  if (firstG.x > 0) {
    firstG.w += firstG.x;
    firstG.x = 0;
  }
  const exit: Exit = { x: worldW - 86, y: GY - 70, w: 54, h: 70 };
  if (CP.length === 0) CP.push({ x: 26, y: GY - 34 });
  let ci = 0;
  for (const p of P) {
    if (p.kind === "c") {
      p.ci = ci;
      ci += 1;
    }
  }
  const gems = GMa.filter(
    (g) => g.x > 40 && g.x < worldW - 120 && g.y > 40 && g.y < GY - 20,
  );
  const objective: CaveObjective = {
    type: "reach-exit",
    parTime: spec.par || 60,
    gemTarget: spec.gems || gems.length,
  };
  const lvl: CaveLevel = {
    seed: spec.id || 1,
    worldW,
    ground: Gd,
    plats: P,
    spikes: SP,
    stals: STa,
    saws: SWa,
    bats: BTa,
    gems,
    cps: CP,
    ncr: ci,
    exit,
    solids: [...Gd, ...P],
    specId: spec.id,
    name: spec.name || `Level ${spec.id || 1}`,
    objective,
    parTime: spec.par || 60,
  };
  if (!validateLevel(lvl)) {
    // Keep the handcrafted intent where possible: deterministic fallback.
    const fallback = buildLevel(700000 + (spec.id || 1) * 97);
    fallback.specId = spec.id;
    fallback.name = spec.name;
    fallback.objective = objective;
    fallback.parTime = objective.parTime;
    return fallback;
  }
  return lvl;
}

/* ================================ generator ============================== */

/*
 * Procedural cave generator, deterministic per seed. All gaps and rises stay
 * inside the physics envelope and buildLevel() re-validates reachability with
 * a BFS before a cave is used.
 */
export function genLevel(seed: number): CaveLevel {
  const rnd = mulberry32(seed);
  const target = 2500 + Math.floor(rnd() * 3) * 150;
  const G: Ground[] = [];
  const P: Platform[] = [];
  const SP: Spike[] = [];
  const ST: Stalactite[] = [];
  const SW: Saw[] = [];
  const BT: Bat[] = [];
  const GM: Gem[] = [];
  const CP: Checkpoint[] = [];

  const ground = (gx: number, w: number): Ground => {
    const g: Ground = { x: gx, y: GY, w, h: 70 };
    G.push(g);
    const lastCp = CP[CP.length - 1];
    if (w >= 180 && (!lastCp || g.x - lastCp.x >= 720)) CP.push({ x: g.x + 26, y: GY - 34 });
    return g;
  };

  ground(0, 300);
  let x = 300;
  let risk = false; // risk = ground after a platform descent (landing zone)
  GM.push({ x: 180, y: GY - 40 });
  while (x < target - 420) {
    const r = rnd();
    if (r < 0.18) {
      /* flat gap */
      const gap = 70 + rnd() * 42;
      x += gap;
      GM.push({ x: x - gap / 2 - 10, y: GY - 72 });
      const w = 180 + rnd() * 160;
      ground(x, w);
      x += w;
      risk = false;
    } else if (r < 0.34) {
      /* spikes */
      const w = (risk ? 340 : 300) + rnd() * 80;
      ground(x, w);
      const sx = x + (risk ? 170 : 110) + rnd() * 40;
      const sw = 40 + Math.floor(rnd() * 2) * 20;
      SP.push({ x: sx, y: GY - 24, w: sw, h: 24 });
      GM.push({ x: sx + sw / 2 - 10, y: GY - 96 });
      x += w;
      risk = false;
    } else if (r < 0.52) {
      /* jump platforms above a pit */
      const n = 2 + (rnd() < 0.4 ? 1 : 0);
      let ex = x;
      let py = GY;
      for (let i = 0; i < n; i += 1) {
        const gap = 50 + rnd() * 22;
        const rise = 25 + rnd() * 45;
        py = Math.max(320, py - rise);
        const px = ex + gap;
        const pw = 72 + rnd() * 26;
        P.push({ x: px, y: py, w: pw, h: 14, kind: "p" });
        GM.push({ x: px + pw / 2 - 10, y: py - 46 });
        ex = px + pw;
      }
      const gap = 55 + rnd() * 25;
      const w = 200 + rnd() * 120;
      ground(ex + gap, w);
      x = ex + gap + w;
      risk = true;
    } else if (r < 0.64) {
      /* crumbling bridge */
      let py = GY - 20 - rnd() * 25;
      let ex = x;
      for (let i = 0; i < 2; i += 1) {
        const gap = 52 + rnd() * 16;
        const px = ex + gap;
        const pw = 80 + rnd() * 14;
        const py2 = i ? py - 20 + rnd() * 40 : py;
        P.push({ x: px, y: py2, w: pw, h: 14, kind: "c" });
        GM.push({ x: px + pw / 2 - 10, y: py2 - 46 });
        ex = px + pw;
        py = py2;
      }
      const gap = 55 + rnd() * 20;
      const w = 200 + rnd() * 120;
      ground(ex + gap, w);
      x = ex + gap + w;
      risk = true;
    } else if (r < 0.76) {
      /* stalactite corridor */
      const w = (risk ? 300 : 260) + rnd() * 80;
      ground(x, w);
      const s1 = x + (risk ? 150 : 90);
      ST.push({ x: s1 }, { x: s1 + 80 });
      GM.push({ x: s1 + 30, y: GY - 40 });
      x += w;
      risk = false;
    } else if (r < 0.88) {
      /* patrolling bat */
      const w = 340 + rnd() * 80;
      ground(x, w);
      BT.push({
        x0: x + 150,
        x1: x + w - 60,
        y: GY - 46,
        amp: 20,
        v: Math.min(90 + rnd() * 40, 80),
        ph: rnd() * 10,
      });
      GM.push({ x: x + w / 2 - 10, y: GY - 100 });
      x += w;
      risk = false;
    } else {
      /* swinging saw */
      const w = 340 + rnd() * 60;
      ground(x, w);
      const amp = Math.min(70 + rnd() * 30, w / 2 - 110);
      SW.push({
        cx: x + w / 2 + 40,
        amp,
        y: GY - 16,
        r: 15,
        sp: Math.min(1.6 + rnd() * 0.8, 90 / amp),
        ph: rnd() * 6.28,
      });
      GM.push({ x: x + w / 2 - 10, y: GY - 90 });
      x += w;
      risk = false;
    }
  }
  const w = Math.max(320, target - x + 320);
  ground(x, w);
  const worldW = x + w;
  let gems = GM;
  if (gems.length > 14) gems = gems.filter((_, i) => i % 2 === 0 || i === GM.length - 1);
  let ci = 0;
  for (const p of P) {
    if (p.kind === "c") {
      p.ci = ci;
      ci += 1;
    }
  }
  return {
    seed,
    worldW,
    ground: G,
    plats: P,
    spikes: SP,
    stals: ST,
    saws: SW,
    bats: BT,
    gems,
    cps: CP,
    ncr: ci,
    exit: { x: worldW - 86, y: GY - 70, w: 54, h: 70 },
    solids: [...G, ...P],
    name: `Cave ${seed}`,
    objective: { type: "reach-exit", parTime: 60, gemTarget: Math.min(gems.length, 8) },
    parTime: 60,
  };
}

/**
 * BFS reachability over ground and platforms: proves a chain of jumps goes
 * from the start ground to the exit ground. Same envelope as the legacy game.
 */
export function validateLevel(lvl: CaveLevel): boolean {
  const nodes = lvl.ground
    .map((g) => ({ l: g.x, r: g.x + g.w, y: g.y }))
    .concat(lvl.plats.map((p) => ({ l: p.x, r: p.x + p.w, y: p.y })));
  const goal = lvl.ground.length - 1;
  if (nodes.length === 0) return false;
  const seen = new Set<number>([0]);
  const stack: number[] = [0];
  while (stack.length > 0) {
    const index = stack.pop();
    if (index === undefined) continue;
    const a = nodes[index];
    if (!a) continue;
    for (let j = 0; j < nodes.length; j += 1) {
      if (seen.has(j)) continue;
      const b = nodes[j];
      if (!b) continue;
      if (b.r <= a.l + 4 || b.l < a.l) continue;
      const gap = b.l - a.r;
      const rise = a.y - b.y;
      if (rise > 80) continue;
      const allowed = rise > 0 ? 118 - rise * 0.6 : 118 + Math.min(-rise, 140) * 0.3;
      if (gap <= allowed) {
        seen.add(j);
        stack.push(j);
      }
    }
  }
  return seen.has(goal);
}

/** First validated cave from a seed (10 deterministic attempts). */
export function buildLevel(seed: number): CaveLevel {
  for (let k = 0; k < 10; k += 1) {
    const lvl = genLevel((seed + k) >>> 0);
    if (validateLevel(lvl)) return lvl;
  }
  return genLevel(seed >>> 0);
}

/* ================================ physics ================================ */

export interface Racer {
  x: number;
  y: number;
  vx: number;
  vy: number;
  og: boolean;
  coy: number;
  jb: number;
  hp: number;
  inv: number;
  cp: number;
  fin: boolean;
  dead: boolean;
  face: number;
  gems: boolean[];
  gct: number;
  jh: number;
  go: boolean;
}

export interface InputState {
  l: boolean;
  r: boolean;
  jh: boolean;
  jp: boolean;
}

export interface MoveOptions {
  move?: number;
  grav?: number;
  jv?: number;
  air?: boolean;
  god?: boolean;
  magnet?: boolean;
}

export function makeRacer(x: number, gemCount: number): Racer {
  return {
    x,
    y: GY - PH,
    vx: 0,
    vy: 0,
    og: true,
    coy: 0,
    jb: 0,
    hp: HP0,
    inv: 0,
    cp: 0,
    fin: false,
    dead: false,
    face: 1,
    gems: new Array<boolean>(gemCount).fill(false),
    gct: 0,
    jh: 0,
    go: false,
  };
}

const EMPTY_INPUT: InputState = { l: false, r: false, jh: false, jp: false };

export function idleInput(): InputState {
  return { ...EMPTY_INPUT };
}

/** One physics step, ported 1:1 from the legacy step(). Returns landed solid index or -1. */
export function step(
  r: Racer,
  inp: InputState,
  dt: number,
  solids: readonly Solid[],
  worldW: number,
  o: MoveOptions = {},
): number {
  const move = o.move ?? MOVE;
  const grav = o.grav ?? GRAV;
  const jv = o.jv ?? JUMP_V;
  r.vx = ((inp.r ? 1 : 0) - (inp.l ? 1 : 0)) * move;
  if (inp.jp) r.jb = JBUF;
  else r.jb = Math.max(0, r.jb - dt);
  r.coy = r.og ? COYOTE : Math.max(0, r.coy - dt);
  if (r.jb > 0 && (r.coy > 0 || o.air)) {
    r.vy = -jv;
    r.jb = 0;
    r.coy = 0;
    r.og = false;
  }
  if (!inp.jh && r.vy < -JUMP_CUT) r.vy = -JUMP_CUT;
  r.vy = Math.min(MAX_FALL, r.vy + grav * dt);
  r.x += r.vx * dt;
  r.x = clamp(r.x, 0, worldW - PW);
  for (const p of solids) {
    if (aabb(r.x, r.y, PW, PH, p.x, p.y, p.w, p.h)) {
      r.x = r.vx > 0 ? p.x - PW : p.x + p.w;
      r.vx = 0;
    }
  }
  r.y += r.vy * dt;
  r.og = false;
  let land = -1;
  for (let i = 0; i < solids.length; i += 1) {
    const p = solids[i];
    if (!p) continue;
    if (aabb(r.x, r.y, PW, PH, p.x, p.y, p.w, p.h)) {
      if (r.vy > 0) {
        r.y = p.y - PH;
        r.og = true;
        land = i;
      } else {
        r.y = p.y + p.h;
      }
      r.vy = 0;
    }
  }
  if (r.vx > 1) r.face = 1;
  else if (r.vx < -1) r.face = -1;
  return land;
}

export const sawX = (sw: Saw, t: number): number => sw.cx + Math.sin(t * sw.sp + sw.ph) * sw.amp;

export function batPos(b: Bat, t: number): [number, number] {
  const span = b.x1 - b.x0;
  if (span <= 0) return [b.x0, b.y + Math.sin(t * 2.2 + b.ph) * b.amp];
  const u = ((t * b.v) / span + b.ph) % 2;
  const k = u < 1 ? u : 2 - u;
  return [b.x0 + k * span, b.y + Math.sin(t * 2.2 + b.ph) * b.amp];
}

export function groundTop(lvl: CaveLevel, x: number): number {
  for (const g of lvl.ground) if (x >= g.x && x <= g.x + g.w) return g.y;
  return VIEW_H + 200;
}

/* ================================== bot ================================== */

/** Bot controller, ported from the legacy botInput (jump / wait logic). */
export function botInput(lvl: CaveLevel, r: Racer, t: number, dt: number): InputState {
  const idle = idleInput();
  if (r.dead || r.fin) return idle;
  const inp: InputState = { l: false, r: true, jh: false, jp: false };
  const ahead = r.x + PW;
  const foot = r.y + PH;
  const sol = lvl.solids;
  const solidAt = (x: number, y: number): boolean =>
    sol.some((p) => x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h);
  const onCrumble =
    r.og &&
    lvl.plats.some(
      (p) =>
        p.kind === "c" &&
        r.x + PW / 2 >= p.x &&
        r.x + PW / 2 <= p.x + p.w &&
        Math.abs(p.y - foot) < 3,
    );
  const canJump = r.og || r.coy > 0;
  const gap =
    canJump && !solidAt(ahead + 6, foot + 6) && !solidAt(ahead + 20, foot + 6);
  let nearest = 999;
  for (const p of sol) if (p.x >= ahead - 4 && p.x - ahead < nearest) nearest = p.x - ahead;
  let hazard = lvl.spikes.some(
    (s) => s.x < ahead + 40 && s.x + s.w > r.x && Math.abs(s.y + s.h - foot) < 40,
  );
  let wait = false;
  let retreat = false;
  for (const sw of lvl.saws) {
    const sx = sawX(sw, t);
    const vx = Math.cos(t * sw.sp + sw.ph) * sw.amp * sw.sp;
    const d = sx - ahead;
    if (Math.abs(sw.y - foot) < 60 && d > -30 && d < 110) {
      if (d < 45 && vx > -10) hazard = true;
      else if (d < 85 && vx < -10) retreat = true;
      else if (d < 100 && Math.abs(vx) <= 10) wait = true;
    }
  }
  for (const b of lvl.bats) {
    const [bx, by] = batPos(b, t);
    const d = bx - ahead;
    if (d > -20 && d < 80) {
      if (by > GY - 44 && d < 32) hazard = true;
      else if (by > GY - 54) {
        if (d < 60) retreat = true;
        else wait = true;
      }
    }
  }
  const wall = solidAt(ahead + 6, foot - 10) && !solidAt(ahead + 6, r.y - 6);
  const up = lvl.plats.some(
    (p) => p.x > r.x && p.x < ahead + 70 && p.y > foot - 90 && p.y < foot - 8,
  );
  if (canJump && (gap || hazard || wall || up)) {
    inp.jp = true;
    r.jh = nearest < 65 && !gap ? 0.16 : 0.5;
  } else if ((wait || retreat) && r.og && !onCrumble && !gap) {
    inp.r = false;
    if (retreat) inp.l = true;
  }
  r.jh = Math.max(0, r.jh - dt);
  inp.jh = r.jh > 0;
  return inp;
}

/* =============================== race state ============================== */

export interface CrumbleState {
  s: number; // 0 solid, 1 shaking, 2 gone
  t: number;
}

export interface StalactiteState {
  s: number; // 0 idle, 1 shaking, 2 falling, 3 shattered
  t: number;
  y: number;
  v: number;
}

export type RaceEvent =
  | { kind: "gem"; racer: number; x: number; y: number }
  | { kind: "cp"; racer: number; x: number; y: number }
  | { kind: "hurt"; racer: number }
  | { kind: "dead"; racer: number }
  | { kind: "go"; racer: number }
  | { kind: "fin"; racer: number }
  | { kind: "shatter"; x: number; y: number };

export interface RaceState {
  seed: number;
  mode: "ai";
  phase: "play" | "over";
  t: number;
  rel: [number, number];
  racers: [Racer, Racer];
  cr: CrumbleState[];
  st: StalactiteState[];
  winner: number | null;
  reason: string;
}

/** Starts a fresh race on a built cave. Both racers release after READY_T. */
export function createRace(level: CaveLevel): RaceState {
  return {
    seed: level.seed,
    mode: "ai",
    phase: "play",
    t: 0,
    rel: [READY_T, READY_T],
    racers: [makeRacer(50, level.gems.length), makeRacer(92, level.gems.length)],
    cr: Array.from({ length: level.ncr }, () => ({ s: 0, t: 0 })),
    st: level.stals.map(() => ({ s: 0, t: 0, y: ST_Y0, v: 0 })),
    winner: null,
    reason: "",
  };
}

/**
 * One authoritative simulation tick, ported from the legacy simTick.
 * Returns the visual/audio events produced this tick.
 */
export function simTick(
  S: RaceState,
  lvl: CaveLevel,
  inputs: readonly [InputState | null, InputState | null],
  dt: number,
  opts: readonly [MoveOptions, MoveOptions] = [{}, {}],
): RaceEvent[] {
  const events: RaceEvent[] = [];
  if (S.phase !== "play") return events;
  S.t += dt;

  for (const c of S.cr) {
    if (c.s === 1) {
      c.t += dt;
      if (c.t >= CR_SHAKE) {
        c.s = 2;
        c.t = 0;
      }
    } else if (c.s === 2) {
      c.t += dt;
      if (c.t >= CR_RESPAWN) {
        c.s = 0;
        c.t = 0;
      }
    }
  }

  S.st.forEach((s, k) => {
    const stal = lvl.stals[k];
    const x = stal?.x ?? 0;
    if (s.s === 0) {
      if (
        S.racers.some(
          (r) => !r.dead && !r.fin && Math.abs(r.x + PW / 2 - x) < 42 && r.y > 110,
        )
      ) {
        s.s = 1;
        s.t = 0;
      }
    } else if (s.s === 1) {
      s.t += dt;
      if (s.t >= ST_SHAKE) {
        s.s = 2;
        s.v = 0;
      }
    } else if (s.s === 2) {
      s.v += GRAV * 0.9 * dt;
      s.y += s.v * dt;
      const gy = groundTop(lvl, x);
      if (s.y + ST_LEN >= gy) {
        s.s = 3;
        events.push({ kind: "shatter", x, y: gy });
      }
    }
  });

  const solids: Solid[] = [
    ...lvl.ground,
    ...lvl.plats.filter((p) => p.kind !== "c" || (S.cr[p.ci ?? -1]?.s ?? 0) < 2),
  ];
  for (let i = 0; i < 2; i += 1) {
    const r = S.racers[i];
    if (!r || r.dead || r.fin) continue;
    const release = S.rel[i] ?? READY_T;
    if (!r.go && S.t >= release) {
      r.go = true;
      events.push({ kind: "go", racer: i });
    }
    if (!r.go) continue;
    if (r.inv > 0) r.inv -= dt;
    const o = opts[i] ?? {};
    const land = step(r, inputs[i] ?? idleInput(), dt, solids, lvl.worldW, o);
    if (land >= 0) {
      const p = solids[land];
      if (p && p.kind === "c") {
        const cr = S.cr["ci" in p ? (p.ci ?? -1) : -1];
        if (cr && cr.s === 0) {
          cr.s = 1;
          cr.t = 0;
        }
      }
    }
    const mag = o.magnet ? 90 : 0;
    lvl.gems.forEach((g, gi) => {
      if (!r.gems[gi] && aabb(r.x - mag, r.y - mag, PW + 2 * mag, PH + 2 * mag, g.x, g.y, 20, 20)) {
        r.gems[gi] = true;
        r.gct += 1;
        events.push({ kind: "gem", racer: i, x: g.x, y: g.y });
      }
    });
    lvl.cps.forEach((c, ci) => {
      if (ci > r.cp && Math.abs(r.x - c.x) < 30 && r.y > c.y - 80) {
        r.cp = ci;
        events.push({ kind: "cp", racer: i, x: c.x, y: c.y });
      }
    });
    let hit = lvl.spikes.some((s) => aabb(r.x + 5, r.y + 5, PW - 10, PH - 10, s.x, s.y, s.w, s.h));
    if (!hit) {
      hit = lvl.saws.some((sw) => {
        const sx = sawX(sw, S.t);
        const cy = sw.y;
        const px = clamp(sx, r.x, r.x + PW);
        const py = clamp(cy, r.y, r.y + PH);
        return (sx - px) * (sx - px) + (cy - py) * (cy - py) < (sw.r + 2) * (sw.r + 2);
      });
    }
    if (!hit) {
      hit = lvl.bats.some((b) => {
        const [bx, by] = batPos(b, S.t);
        return aabb(r.x + 4, r.y + 4, PW - 8, PH - 8, bx - 12, by - 7, 24, 14);
      });
    }
    if (!hit) {
      hit = S.st.some((s, k) => {
        const stal = lvl.stals[k];
        return (
          s.s === 2 &&
          stal !== undefined &&
          aabb(r.x + 4, r.y + 4, PW - 8, PH - 8, stal.x - 7, s.y, 14, ST_LEN)
        );
      });
    }
    if (hit && !o.god && r.inv <= 0) {
      r.hp -= 1;
      r.inv = INVULN;
      r.vy = -300;
      events.push({ kind: "hurt", racer: i });
      if (r.hp <= 0) {
        r.dead = true;
        events.push({ kind: "dead", racer: i });
      }
    }
    if (r.y > VIEW_H + 60) {
      r.hp -= 1;
      events.push({ kind: "hurt", racer: i });
      if (r.hp <= 0) {
        r.dead = true;
        events.push({ kind: "dead", racer: i });
      } else {
        const c = lvl.cps[r.cp] ?? lvl.cps[0];
        if (c) {
          r.x = c.x;
          r.y = c.y - 40;
          r.vx = 0;
          r.vy = 0;
          r.inv = INVULN;
          r.og = false;
        }
      }
    }
    const e = lvl.exit;
    if (!r.dead && aabb(r.x, r.y, PW, PH, e.x, e.y, e.w, e.h)) {
      r.fin = true;
      if (S.winner === null) S.winner = i;
      events.push({ kind: "fin", racer: i });
    }
  }
  if (S.winner !== null) {
    S.phase = "over";
    S.reason = "exit";
  } else if (S.racers.every((r) => r.dead)) {
    S.phase = "over";
    S.reason = "draw";
    S.winner = -1;
  } else if (S.mode === "ai" && S.racers[0].dead) {
    S.phase = "over";
    S.reason = "dead";
    S.winner = 1;
  }
  return events;
}

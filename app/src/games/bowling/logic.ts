/*
 * Pure ten-pin bowling rules, deterministic impulse physics, scoring, bot AI
 * and campaign helpers, ported from Gaming/bowling.js. No Phaser, no DOM:
 * the scene renders this state and the tests drive it headlessly.
 *
 * World coordinates: x is lateral (0 = lane centre), z is distance down the
 * lane from the foul line, h is height above the boards.
 */

export const FRAMES = 10;
export const PINS = 10;
export const DT = 1 / 120;
export const MAX_ROLL_T = 5.2;
export const LANE_HALF = 100;
export const AIM_LIMIT = 80;
export const BALL_R = 11;
export const PIN_R = 7;
export const PIN_H = 44;
export const HEAD_Z = 358;
export const PIN_DX = 28;
export const ROW_DZ = 30;
export const ADVANCE_MS = 1000;
export const SWEEP_MS = 460;
export const MAX_SCORE = 300;

export type RandomFn = () => number;
/** 0 = local player, 1 = opponent/bot. */
export type Side = 0 | 1;

export interface Vec2 {
  x: number;
  z: number;
}

export interface SteerEvent {
  step: number;
  v: number;
}

export interface RollParams {
  x0: number;
  hook: number;
  power: number;
  seed: number;
  steerEvents?: readonly SteerEvent[];
  steer?: number;
}

export interface ArenaParams {
  oil: number;
  bite: number;
}

export interface AiParams {
  skill: number;
  errX: number;
  errP: number;
  hook: number;
}

/** One campaign level. Plain, serialisable data only. */
export interface BowlingLevelData {
  name: string;
  target: number;
  ai: AiParams;
  arena: ArenaParams;
  /** True for levels produced by the endless generator. */
  endless?: boolean;
}

export interface SimBody {
  x: number;
  z: number;
  vx: number;
  vz: number;
  r: number;
  m: number;
}

export interface SimBall extends SimBody {
  h: number;
  hook: number;
  active: boolean;
  gutter: boolean;
}

export interface SimPin extends SimBody {
  i: number;
  hx: number;
  hz: number;
  down: boolean;
  active: boolean;
  tilt: number;
  tx: number;
  tz: number;
  wob: number;
  ph: number;
}

export interface FrameMark {
  t: string;
  c: "x" | "sp" | "miss" | "num";
}

export interface FrameScore {
  rolls: number[];
  cum: number | null;
  tenth?: boolean;
}

export interface GameScore {
  frames: FrameScore[];
  total: number;
  complete: boolean;
}

export interface BotRoll {
  x0: number;
  hook: number;
  power: number;
  seed: number;
}

export interface SuggestedRoll {
  x0: number;
  hook: number;
  power: number;
}

export interface GuidePath {
  pts: Vec2[];
  hit: boolean;
  gutter: boolean;
}

export interface PinSpot {
  x: number;
  z: number;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function allPins(): number[] {
  return Array.from({ length: PINS }, (_, index) => index);
}

/* Pin deck: 4 rows of 1-2-3-4 from the head pin back. */
export const PIN_POS: readonly PinSpot[] = (() => {
  const spots: PinSpot[] = [];
  for (let row = 0; row < 4; row += 1) {
    for (let c = 0; c <= row; c += 1) {
      spots.push({ x: -(row * PIN_DX) / 2 + c * PIN_DX, z: HEAD_Z + row * ROW_DZ });
    }
  }
  return spots;
})();

export const PIN_ROW: readonly number[] = [0, 1, 1, 2, 2, 2, 3, 3, 3, 3];

/* Pin silhouette profile (t from base 0 to crown 1, radius in world units). */
export const PIN_PROFILE: readonly (readonly [number, number])[] = [
  [0, 4.3],
  [0.06, 5.2],
  [0.16, 6.5],
  [0.3, 7],
  [0.44, 6.4],
  [0.56, 4.9],
  [0.66, 3.5],
  [0.72, 3.2],
  [0.8, 3.5],
  [0.9, 3.9],
  [0.96, 3.2],
  [1, 1.5],
];

export function pinRadius(t: number): number {
  const first = PIN_PROFILE[0];
  if (!first) return 1.5;
  if (t <= 0) return first[1];
  for (let i = 1; i < PIN_PROFILE.length; i += 1) {
    const next = PIN_PROFILE[i];
    const prev = PIN_PROFILE[i - 1];
    if (!next || !prev) continue;
    if (t <= next[0]) {
      const [t0, r0] = prev;
      const [t1, r1] = next;
      const u = (t - t0) / (t1 - t0);
      return r0 + (r1 - r0) * (u * u * (3 - 2 * u));
    }
  }
  const last = PIN_PROFILE[PIN_PROFILE.length - 1];
  return last ? last[1] : 1.5;
}

/* imul keeps the LCG in true 32-bit space (identical on every client). */
export function lcg(seed: number): RandomFn {
  let state = (seed | 0) & 0x7fffffff;
  return () => {
    state = (Math.imul(state, 1103515245) + 12345) & 0x7fffffff;
    return state / 0x7fffffff;
  };
}

/**
 * Impulse-based circle physics on the lane plane with toppling pins. Fixed
 * timestep, so the result is identical for identical inputs (the room layer
 * would share the seed and steer events).
 */
export class BowlingSim {
  readonly ball: SimBall;
  readonly pins: SimPin[];

  private events: SteerEvent[];
  private eventIndex = 0;
  private steer: number;
  private elapsed = 0;
  private finished = false;
  private impactMax = 0;
  private downs = 0;
  private stepCount = 0;
  private readonly arena: ArenaParams | null;
  private readonly standing: readonly number[];
  private readonly cheat: boolean;

  constructor(
    params: RollParams,
    standing: readonly number[],
    cheat = false,
    arena: ArenaParams | null = null,
  ) {
    this.arena = arena;
    this.cheat = cheat;
    this.standing = standing.slice();
    this.events = (params.steerEvents ?? []).slice();
    this.steer = Number(params.steer) || 0;

    const random = lcg(params.seed);
    this.ball = {
      x: params.x0,
      z: 0,
      h: BALL_R,
      vx: 0,
      vz: 140 + 660 * params.power,
      r: cheat ? 22 : BALL_R,
      m: cheat ? 30 : 12,
      hook: params.hook,
      active: true,
      gutter: false,
    };
    this.pins = standing.map((index) => {
      const spot = PIN_POS[index] ?? { x: 0, z: HEAD_Z };
      return {
        i: index,
        x: spot.x + (random() - 0.5) * 0.8,
        z: spot.z + (random() - 0.5) * 0.8,
        hx: spot.x,
        hz: spot.z,
        vx: 0,
        vz: 0,
        r: PIN_R,
        m: 1,
        down: false,
        active: true,
        tilt: 0,
        tx: 0,
        tz: 0,
        wob: 0,
        ph: random() * 6.283,
      };
    });
  }

  get done(): boolean {
    return this.finished;
  }

  get time(): number {
    return this.elapsed;
  }

  get steps(): number {
    return this.stepCount;
  }

  get impact(): number {
    return this.impactMax;
  }

  get downCount(): number {
    return this.downs;
  }

  setEvents(events: readonly SteerEvent[] | null | undefined): void {
    this.events = (events ?? []).slice();
  }

  knocked(): number[] {
    if (this.cheat) return this.standing.slice();
    return this.pins
      .filter((pin) => pin.down)
      .map((pin) => pin.i)
      .sort((a, b) => a - b);
  }

  private collide(a: SimBody, b: SimBody, restitution: number): number {
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const rr = a.r + b.r;
    const d2 = dx * dx + dz * dz;
    if (d2 >= rr * rr || d2 === 0) return 0;
    const d = Math.sqrt(d2);
    const nx = dx / d;
    const nz = dz / d;
    const ia = 1 / a.m;
    const ib = 1 / b.m;
    const overlap = rr - d;
    a.x -= (nx * overlap * ia) / (ia + ib);
    a.z -= (nz * overlap * ia) / (ia + ib);
    b.x += (nx * overlap * ib) / (ia + ib);
    b.z += (nz * overlap * ib) / (ia + ib);
    const rvn = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
    if (rvn < 0) {
      const j = (-(1 + restitution) * rvn) / (ia + ib);
      a.vx -= j * ia * nx;
      a.vz -= j * ia * nz;
      b.vx += j * ib * nx;
      b.vz += j * ib * nz;
      return -rvn;
    }
    return 0;
  }

  step(): void {
    if (this.finished) return;
    while (this.eventIndex < this.events.length) {
      const event = this.events[this.eventIndex];
      if (!event || event.step > this.stepCount) break;
      this.steer = event.v;
      this.eventIndex += 1;
    }
    this.stepCount += 1;
    this.elapsed += DT;

    const ball = this.ball;
    if (ball.active) {
      if (!ball.gutter) {
        const biteMult = this.arena?.bite ?? 1;
        /* hook builds on the dry back end of the lane */
        const bite = clamp((ball.z - 140) / 200, 0, 1) * biteMult;
        ball.vx += (ball.hook * 330 * bite + this.steer * 420) * DT;
      }
      const speed = Math.hypot(ball.vx, ball.vz);
      const oilMult = this.arena?.oil ?? 1;
      /* oiled heads, dry backend */
      const friction = ball.gutter ? 30 : (ball.z < 280 ? 10 : 24) * oilMult;
      if (speed > 0) {
        const factor = Math.max(0, speed - friction * DT) / speed;
        ball.vx *= factor;
        ball.vz *= factor;
      }
      ball.x += ball.vx * DT;
      ball.z += ball.vz * DT;
      if (!ball.gutter) {
        if (ball.x - ball.r < -LANE_HALF) {
          ball.gutter = true;
          ball.x = -LANE_HALF - 13;
          ball.vx = 0;
        } else if (ball.x + ball.r > LANE_HALF) {
          ball.gutter = true;
          ball.x = LANE_HALF + 13;
          ball.vx = 0;
        }
      }
      if (ball.z > 520 || (speed < 20 && ball.z > 110)) ball.active = false;
    }

    for (const pin of this.pins) {
      if (!pin.active) continue;
      const speed = Math.hypot(pin.vx, pin.vz);
      if (speed > 0) {
        const factor = Math.max(0, speed - 380 * DT) / speed;
        pin.vx *= factor;
        pin.vz *= factor;
      }
      pin.x += pin.vx * DT;
      pin.z += pin.vz * DT;
      if (pin.z < HEAD_Z + 60) {
        /* kickback walls */
        if (pin.x - pin.r < -LANE_HALF - 18) {
          pin.x = -LANE_HALF - 18 + pin.r;
          pin.vx = Math.abs(pin.vx) * 0.6;
        } else if (pin.x + pin.r > LANE_HALF + 18) {
          pin.x = LANE_HALF + 18 - pin.r;
          pin.vx = -Math.abs(pin.vx) * 0.6;
        }
      }
      if (!pin.down) {
        const disp = Math.hypot(pin.x - pin.hx, pin.z - pin.hz);
        if (disp > 12.5 || speed > 80) {
          pin.down = true;
          this.downs += 1;
          const magnitude = speed || 1;
          pin.tx = pin.vx / magnitude;
          pin.tz = (pin.vz || 30) / magnitude;
        } else if (disp > 2 && speed < 70) {
          /* ringing pin: rock, then settle back onto its spot */
          pin.wob = Math.min(1, Math.max(pin.wob, (disp - 2) / 10));
          pin.vx += (pin.hx - pin.x) * 5 * DT;
          pin.vz += (pin.hz - pin.z) * 5 * DT;
        }
      }
      pin.wob = Math.max(0, pin.wob - 1.5 * DT);
      if (pin.down && pin.tilt < 1) pin.tilt = Math.min(1, pin.tilt + DT * (1.8 + speed * 0.012));
      if (pin.x < -LANE_HALF - 30 || pin.x > LANE_HALF + 30 || pin.z > 520 || pin.z < 300) {
        if (!pin.down) this.downs += 1;
        pin.active = false;
        pin.down = true;
      }
    }

    if (ball.active && !ball.gutter) {
      for (const pin of this.pins) {
        if (!pin.active) continue;
        const impulse = this.collide(ball, pin, 0.55);
        if (impulse > this.impactMax) this.impactMax = impulse;
      }
    }
    for (let a = 0; a < this.pins.length; a += 1) {
      const pinA = this.pins[a];
      if (!pinA) continue;
      for (let b = a + 1; b < this.pins.length; b += 1) {
        const pinB = this.pins[b];
        if (!pinB) continue;
        if (pinA.active && pinB.active) this.collide(pinA, pinB, 0.65);
      }
    }

    const moving =
      this.pins.some((pin) => pin.active && (Math.abs(pin.vx) > 6 || Math.abs(pin.vz) > 6)) ||
      (ball.active && !ball.gutter);
    if ((!ball.active || ball.z > 470) && !moving) this.finished = true;
    if (this.elapsed > MAX_ROLL_T) this.finished = true;
  }
}

/**
 * Ghost copy of the real simulation for the aim guide. Cached by the scene
 * because an unchanged aim/standing/arena always produces the same path.
 */
export function predictPath(
  params: RollParams,
  standing: readonly number[],
  arena: ArenaParams | null,
): GuidePath {
  const sim = new BowlingSim({ ...params, seed: 4242, steerEvents: [] }, standing, false, arena);
  const pts: Vec2[] = [{ x: sim.ball.x, z: 0 }];
  let hit = false;
  let gutter = false;
  for (let i = 0; i < 620 && !sim.done; i += 1) {
    sim.step();
    if (i % 4 === 0) pts.push({ x: sim.ball.x, z: sim.ball.z });
    if (sim.impact > 0) {
      hit = true;
      break;
    }
    if (sim.ball.gutter) gutter = true;
    if (!sim.ball.active) break;
  }
  pts.push({ x: sim.ball.x, z: sim.ball.z });
  return { pts, hit, gutter };
}

/* ------------------------------ scoring ------------------------------ */

/** Classic ten-pin scoring; cum stays null until the bonuses are known. */
export function scoreGame(rolls: readonly number[]): GameScore {
  const frames: FrameScore[] = [];
  let total = 0;
  let i = 0;
  for (let f = 0; f < 9; f += 1) {
    const a = rolls[i];
    const b = rolls[i + 1];
    if (a === 10) {
      const b1 = rolls[i + 1];
      const b2 = rolls[i + 2];
      const known = b1 !== undefined && b2 !== undefined;
      if (known) total += 10 + b1 + b2;
      frames.push({ rolls: [10], cum: known ? total : null });
      i += 1;
    } else if (a !== undefined && b !== undefined && a + b === 10) {
      const b2 = rolls[i + 2];
      const known = b2 !== undefined;
      if (known) total += 10 + b2;
      frames.push({ rolls: [a, b], cum: known ? total : null });
      i += 2;
    } else if (a !== undefined && b !== undefined) {
      total += a + b;
      frames.push({ rolls: [a, b], cum: total });
      i += 2;
    } else {
      frames.push({ rolls: a !== undefined ? [a] : [], cum: null });
      i += 2;
    }
  }
  const tenth = rolls.slice(i);
  const first = tenth[0] ?? 0;
  const second = tenth[1] ?? 0;
  const complete = (tenth.length === 2 && first + second < 10) || tenth.length === 3;
  if (complete) total += tenth.reduce((sum, value) => sum + value, 0);
  frames.push({ rolls: tenth, cum: complete ? total : null, tenth: true });
  return { frames, total, complete };
}

export function currentFrameRolls(rolls: readonly number[], frame: number): number[] {
  let i = 0;
  for (let f = 0; f < Math.min(frame, 9); f += 1) {
    i += rolls[i] === 10 ? 1 : 2;
  }
  return rolls.slice(i);
}

export function tenthAllowed(frame: readonly number[]): number {
  const first = frame[0];
  const second = frame[1];
  if (first === 10 || (first !== undefined && second !== undefined && first + second === 10)) return 3;
  return 2;
}

/**
 * Per-roll marks with rack awareness (works for the tenth frame too):
 * X on a full rack, / when the rest of the rack is cleaned up.
 */
export function frameMarks(frame: FrameScore): FrameMark[] {
  const out: FrameMark[] = [];
  let fresh = true;
  let prev = 0;
  for (const roll of frame.rolls) {
    if (fresh && roll === 10) {
      out.push({ t: "X", c: "x" });
      fresh = true;
    } else if (!fresh && prev + roll === 10) {
      out.push({ t: "/", c: "sp" });
      fresh = true;
    } else {
      out.push({ t: roll === 0 ? "\u2013" : String(roll), c: roll === 0 ? "miss" : "num" });
      fresh = false;
    }
    prev = roll;
  }
  return out;
}

/** A split: head pin down, two or more pins left that are not adjacent. */
export function isSplit(remaining: readonly number[]): boolean {
  const first = remaining[0];
  if (first === undefined || remaining.includes(0) || remaining.length < 2) return false;
  const seen = new Set<number>([first]);
  const queue: number[] = [first];
  while (queue.length) {
    const i = queue.pop();
    if (i === undefined) continue;
    const spot = PIN_POS[i];
    if (!spot) continue;
    for (const j of remaining) {
      if (seen.has(j)) continue;
      const other = PIN_POS[j];
      if (!other) continue;
      const dx = spot.x - other.x;
      const dz = spot.z - other.z;
      if (dx * dx + dz * dz <= 34 * 34) {
        seen.add(j);
        queue.push(j);
      }
    }
  }
  return seen.size < remaining.length;
}

/* -------------------------------- bot -------------------------------- */

/**
 * Bot planner ported from the legacy game: aims at the pocket on a full rack,
 * hunts the spare centroid otherwise, and scales its error with (1 - skill).
 */
export function botPlan(
  standing: readonly number[],
  ai: AiParams,
  weak: boolean,
  random: RandomFn = Math.random,
): BotRoll {
  const skill = weak ? Math.min(ai.skill, 0.18) : ai.skill;
  const errX = weak ? Math.max(ai.errX, 50) : ai.errX;
  const errP = weak ? Math.max(ai.errP, 0.25) : ai.errP;
  const hookChance = weak ? 0.05 : ai.hook;
  let x0: number;
  let hook = 0;
  let power: number;
  if (standing.length === PINS) {
    hook = random() < hookChance ? (random() < 0.5 ? -1 : 1) : 0;
    const pocket = 7 - hook * 18;
    const miss = (random() - 0.5) * errX * (1.2 - skill * 0.6);
    x0 = pocket + miss;
    power = clamp(0.72 + (random() - 0.5) * errP * 2 + (skill - 0.5) * 0.08, 0.18, 0.99);
  } else {
    const count = Math.max(1, standing.length);
    const centroid =
      standing.reduce((sum, index) => sum + (PIN_POS[index]?.x ?? 0), 0) / count;
    x0 = centroid * (0.86 + skill * 0.1) + (random() - 0.5) * errX * (1.1 - skill * 0.5);
    power = clamp(0.66 + (random() - 0.5) * errP * 2, 0.2, 0.99);
    hook = random() < hookChance * 0.4 ? (centroid < 0 ? -1 : 1) : 0;
  }
  /* Small chance of intentional imperfection for low skill to keep early levels fair. */
  if (random() > skill && standing.length === PINS) {
    x0 += (random() - 0.5) * 18;
    power = clamp(power - random() * 0.12, 0.18, 0.99);
  }
  return { x0: clamp(x0, -AIM_LIMIT, AIM_LIMIT), hook, power, seed: (random() * 0x7fffffff) | 0 };
}

/**
 * Hint: run a handful of ghost rolls and keep the line that knocks the most
 * pins. Deterministic and cheap enough to run on demand.
 */
export function suggestRoll(
  standing: readonly number[],
  arena: ArenaParams | null,
): SuggestedRoll {
  const candidates: SuggestedRoll[] = [];
  if (standing.length === PINS) {
    for (const hook of [-1, 0, 1]) {
      for (const x0 of [-7, 0, 7, 14]) candidates.push({ x0, hook, power: 0.92 });
    }
  } else {
    const count = Math.max(1, standing.length);
    const centroid =
      standing.reduce((sum, index) => sum + (PIN_POS[index]?.x ?? 0), 0) / count;
    for (const hook of [-1, 0, 1]) {
      for (const offset of [-10, 0, 10]) {
        candidates.push({ x0: clamp(centroid + offset, -AIM_LIMIT, AIM_LIMIT), hook, power: 0.8 });
      }
    }
  }
  let best: SuggestedRoll = candidates[0] ?? { x0: 0, hook: 0, power: 0.85 };
  let bestKnocked = -1;
  for (const candidate of candidates) {
    const sim = new BowlingSim(
      { ...candidate, seed: 4242, steerEvents: [] },
      standing,
      false,
      arena,
    );
    let steps = 0;
    while (!sim.done && steps < 480) {
      sim.step();
      steps += 1;
    }
    const knocked = sim.knocked().length;
    if (knocked > bestKnocked) {
      bestKnocked = knocked;
      best = candidate;
    }
  }
  return best;
}

/* ---------------------------- level helpers ---------------------------- */

/** Structural problems with a level definition (empty array = valid). */
export function levelProblems(level: BowlingLevelData): string[] {
  const problems: string[] = [];
  if (!level.name.trim()) problems.push("Level name is empty.");
  if (!Number.isInteger(level.target) || level.target < 1 || level.target > MAX_SCORE) {
    problems.push(`Target ${level.target} must be an integer between 1 and ${MAX_SCORE}.`);
  }
  const { skill, errX, errP, hook } = level.ai;
  if (!(skill >= 0 && skill <= 1)) problems.push(`AI skill ${skill} is out of range.`);
  if (!(errX >= 0 && errX <= 100)) problems.push(`AI aim error ${errX} is out of range.`);
  if (!(errP >= 0 && errP <= 1)) problems.push(`AI power error ${errP} is out of range.`);
  if (!(hook >= 0 && hook <= 1)) problems.push(`AI hook chance ${hook} is out of range.`);
  const { oil, bite } = level.arena;
  if (!(oil > 0 && oil <= 2)) problems.push(`Arena oil ${oil} is out of range.`);
  if (!(bite > 0 && bite <= 2)) problems.push(`Arena bite ${bite} is out of range.`);
  return problems;
}

/**
 * A ten-pin game can score at most 300; any target at or below that is
 * reachable with clean strikes, and the bot never blocks the player's score.
 */
export function isLevelSolvable(level: BowlingLevelData): boolean {
  return Number.isFinite(level.target) && level.target >= 1 && level.target <= MAX_SCORE;
}

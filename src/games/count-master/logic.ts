/*
 * Pure Count Master rules, ported from Gaming/count-master.js. No Phaser, no
 * DOM: shared by the scene, the campaign and the unit tests.
 *
 * The player steers one crowd down a single lane. Gates apply math to the
 * crowd, traps chew it up, enemy squads fight it, and the boss at the finish
 * only falls when the surviving crowd is bigger than its number.
 */

export const VIEW_W = 480;
export const VIEW_H = 620;
export const PAD = 12;
export const TRACK_W = VIEW_W - PAD * 2;
export const CROWD_Y = 505;
/** Pixels of track per unit of distance. Smaller steps show more ahead. */
export const TRACK_SCALE = 0.32;
export const START_CROWD = 10;
export const MAX_CAP = 250;
export const SPEED = 140;
export const STEER = 250;
export const COUNTDOWN = 3;
export const MIN_GAP = 340;
export const CAMPAIGN_TOTAL = 100;
export const UNIT_SLOTS = 36;

export const WEAPON_TYPES = ["sword", "spear", "bow", "magic"] as const;
export type WeaponType = (typeof WEAPON_TYPES)[number];
export type BossType = "fire" | "ice" | "shadow";
export type EnemyType = "melee" | "ranged" | "armored";
export type ObstacleType = "hammer" | "spinner";
export type AttackAnim = WeaponType | "punch";
export type RunPhase = "count" | "running" | "done";

export interface Weapons {
  sword: number;
  spear: number;
  bow: number;
  magic: number;
}

export interface LevelMods {
  start: number;
  speed: number;
  time: number;
}

export interface CourseGate {
  d: number;
  left: string;
  right: string;
  weapon: WeaponType | null;
}

export interface CourseObstacle {
  d: number;
  x: number;
  type: ObstacleType;
}

export interface CourseEnemy {
  d: number;
  n: number;
  type: EnemyType;
}

/** One expanded run: absolute positions for gates, traps, squads and boss. */
export interface Course {
  gates: CourseGate[];
  obstacles: CourseObstacle[];
  enemies: CourseEnemy[];
  boss: number;
  bossType: BossType;
  len: number;
  start: number;
}

/**
 * One campaign run. Levels 1-100 carry the legacy gate/enemy/obstacle table;
 * generated endless levels carry a ready-made `course` instead.
 */
export interface CountMasterLevel {
  name: string;
  gates: string[];
  enemies: Array<[number, number, string]>;
  obstacles: Array<[number, string]>;
  boss: number;
  bossType: BossType;
  mods: LevelMods;
  target: { type: "boss"; crowd: number };
  endless?: boolean;
  course?: Course;
}

/** Formation offsets for the visible crowd (same 6x6 blob as the legacy game). */
export const OFFS: ReadonlyArray<readonly [number, number]> = Array.from(
  { length: UNIT_SLOTS },
  (_, index) => {
    const row = Math.floor(index / 6);
    const col = index % 6;
    return [(col - 2.5) * 13 + (row % 2 ? 4 : -2), 10 + row * 11] as const;
  },
);

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

/** Legacy mulberry32 seeded RNG. Never Math.random for level data. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(items: T[], random: () => number): T[] {
  for (let i = items.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const swap = items[i];
    const other = items[j];
    if (swap === undefined || other === undefined) continue;
    items[i] = other;
    items[j] = swap;
  }
  return items;
}

const OP_PATTERN = /^[+\-x/]\d+$/;

export function isValidOp(op: string): boolean {
  return OP_PATTERN.test(op);
}

/** Applies one gate operation, clamped to 0..MAX_CAP like the legacy game. */
export function applyOp(n: number, op: string): number {
  const k = parseInt(op.slice(1), 10);
  let v = n;
  if (op[0] === "+") v = n + k;
  else if (op[0] === "-") v = n - k;
  else if (op[0] === "x") v = n * k;
  else v = Math.floor(n / k);
  return Math.max(0, Math.min(MAX_CAP, v));
}

export function isGoodOp(op: string): boolean {
  const head = op[0];
  return head === "+" || head === "x";
}

export function fight(n: number, enemy: number): number {
  return Math.max(0, n - enemy);
}

/** Best possible crowd after picking the better side of every gate and fighting. */
export function bestRun(course: Course): number {
  let n = course.start || START_CROWD;
  for (const gate of course.gates) {
    n = Math.max(applyOp(n, gate.left), applyOp(n, gate.right));
  }
  for (const enemy of course.enemies) {
    n = fight(n, enemy.n);
    if (!n) return 0;
  }
  return n;
}

/** Safety net: a curated run must always be clearable with skilled play. */
export function ensureFairCourse(course: Course): Course {
  const reach = bestRun(course);
  const margin = Math.max(10, Math.round(course.boss * 0.08));
  if (reach < course.boss + margin) course.boss = Math.max(6, reach - margin);
  return course;
}

const WEAPON_SET: ReadonlySet<string> = new Set(WEAPON_TYPES);

export function isWeaponType(value: string): value is WeaponType {
  return WEAPON_SET.has(value);
}

function isObstacleType(value: string): value is ObstacleType {
  return value === "hammer" || value === "spinner";
}

function isEnemyType(value: string): value is EnemyType {
  return value === "melee" || value === "ranged" || value === "armored";
}

/** Expands one campaign row into the course consumed by the runner. */
export function courseFromLevel(def: CountMasterLevel, index: number, repair = true): Course {
  const gates: CourseGate[] = [];
  const obstacles: CourseObstacle[] = [];
  const enemies: CourseEnemy[] = [];
  let d = 300 + (index % 5) * 20;

  def.gates.forEach((spec, i) => {
    const parts = String(spec).split("|");
    const first = parts[0] ?? "0";
    const second = parts[1] || first;
    // The campaign table always lists the better op first. Alternate the sides
    // so the green gate is not permanently on the left: players must read each
    // pair instead of holding one direction for the whole run.
    const swapped = (index + i) % 2 === 1;
    const left = swapped ? second : first;
    const right = swapped ? first : second;
    const weaponRaw = parts[2] ?? "";
    const gap = MIN_GAP + ((index * 37 + i * 53) % 90);
    gates.push({
      d: Math.round(d),
      left,
      right,
      weapon: isWeaponType(weaponRaw) ? weaponRaw : null,
    });
    d += gap;

    const obstacle = def.obstacles.find((entry) => entry[0] === i);
    if (obstacle) {
      obstacles.push({
        d: Math.round(d),
        x: Math.round(60 + ((index * 97 + i * 131) % (TRACK_W - 120))),
        type: isObstacleType(obstacle[1]) ? obstacle[1] : "hammer",
      });
      d += MIN_GAP + ((index * 11 + i * 29) % 70);
    }

    const enemy = def.enemies.find((entry) => entry[0] === i);
    if (enemy) {
      enemies.push({
        d: Math.round(d),
        n: Math.max(3, Math.floor(enemy[1])),
        type: isEnemyType(enemy[2]) ? enemy[2] : "melee",
      });
      d += MIN_GAP + ((index * 17 + i * 41) % 70);
    }
  });

  const course: Course = {
    gates,
    obstacles,
    enemies,
    boss: def.boss,
    bossType: def.bossType || "shadow",
    len: Math.round(d + 380),
    start: def.mods.start,
  };
  return repair ? ensureFairCourse(course) : course;
}

export function courseFor(level: CountMasterLevel, index: number): Course {
  return level.course ?? courseFromLevel(level, index);
}

export function endlessMods(levelNum: number): LevelMods {
  const tier = Math.max(1, levelNum - CAMPAIGN_TOTAL);
  return {
    start: START_CROWD,
    speed: Math.min(1.3, 1 + tier * 0.004),
    time: Math.max(75, 120 - tier),
  };
}

/**
 * Legacy endless generator: a seeded course that gets denser with the tier.
 * Always fair (the boss is measured against the best possible run).
 */
export function makeCourse(random: () => number, tier = 0): Course {
  let last: Course | null = null;

  for (let attempt = 0; attempt < 60; attempt += 1) {
    const forced = attempt >= 40;
    const gateCount = Math.min(12, 8 + Math.floor(tier / 12));
    const goodA = forced ? 1 : 1 + Math.floor(random() * 3);
    const goodB = Math.min(gateCount - 1, forced ? 4 : 4 + Math.floor(random() * 3));
    const gates: Array<{ left: string; right: string; weapon: WeaponType | null }> = [];

    for (let i = 0; i < gateCount; i += 1) {
      const good =
        i === goodA || i === goodB
          ? "x2"
          : `+${Math.round((forced ? 14 : 8 + Math.floor(random() * 7)) + Math.min(10, tier * 0.12))}`;
      const bad =
        random() < Math.min(0.65, 0.35 + tier * 0.004)
          ? "/2"
          : `-${Math.min(16, 5 + Math.floor(random() * 6) + Math.floor(tier * 0.08))}`;
      const flip = random() < 0.5;
      const weapon = WEAPON_TYPES[Math.floor(random() * WEAPON_TYPES.length)] ?? "sword";
      gates.push({
        left: flip ? bad : good,
        right: flip ? good : bad,
        weapon: i === goodA || i === goodB ? weapon : null,
      });
    }

    const slots: number[] = [];
    for (let i = 1; i < gateCount; i += 1) slots.push(i);
    shuffle(slots, random);
    const obsCount = Math.min(5, 2 + Math.floor(tier / 15));
    const foeCount = Math.min(3, 2 + Math.floor(tier / 40));
    const extras: string[] = [];
    for (let i = 0; i < obsCount; i += 1) extras.push("O");
    for (let i = 0; i < foeCount; i += 1) extras.push("E");
    shuffle(extras, random);
    const after: Record<number, string> = {};
    slots.slice(0, extras.length).forEach((slot, k) => {
      const extra = extras[k];
      if (extra) after[slot] = extra;
    });

    const course: Course = {
      gates: [],
      obstacles: [],
      enemies: [],
      boss: 0,
      bossType: "shadow",
      len: 0,
      start: START_CROWD,
    };
    let d = 300 + random() * 100;
    let lastD = d;

    for (let i = 0; i < gateCount; i += 1) {
      const gate = gates[i];
      if (!gate) continue;
      course.gates.push({ d: Math.round(d), left: gate.left, right: gate.right, weapon: gate.weapon });
      lastD = d;
      d += MIN_GAP + random() * 90;

      const extra = after[i + 1];
      if (extra === "O") {
        course.obstacles.push({
          d: Math.round(d),
          x: Math.round(50 + random() * (TRACK_W - 100)),
          type: random() < 0.5 ? "hammer" : "spinner",
        });
        lastD = d;
        d += MIN_GAP + random() * 90;
      } else if (extra === "E") {
        const enemyType =
          (["melee", "ranged", "armored"] as const)[Math.floor(random() * 3)] ?? "melee";
        course.enemies.push({
          d: Math.round(d),
          n: Math.min(22, Math.round((forced ? 6 : 6 + Math.floor(random() * 9)) + Math.min(8, tier * 0.08))),
          type: enemyType,
        });
        lastD = d;
        d += MIN_GAP + random() * 90;
      }
    }

    course.bossType = (["fire", "ice", "shadow"] as const)[Math.floor(random() * 3)] ?? "shadow";
    const reach = bestRun(course);
    const ratio = Math.min(0.92, 0.86 + tier * 0.0004);
    course.boss = clamp(Math.round(reach * ratio), 10, 238);
    course.len = Math.round(lastD + 380);
    last = course;
    if (bestRun(course) > course.boss + Math.max(12, Math.round(course.boss * 0.08))) return course;
  }

  return ensureFairCourse(
    last ?? {
      gates: [],
      obstacles: [],
      enemies: [],
      boss: 6,
      bossType: "shadow",
      len: 700,
      start: START_CROWD,
    },
  );
}

/** Level 101+ as campaign data: the legacy seeded course plus endless mods. */
export function endlessLevel(index: number): CountMasterLevel {
  const n = Math.max(CAMPAIGN_TOTAL + 1, Math.floor(index));
  const tier = n - CAMPAIGN_TOTAL;
  const random = rng(((n * 2654435761) ^ 0x9e3779b9) >>> 0);
  const course = makeCourse(random, tier);
  return {
    name: `Endless Run ${tier}`,
    gates: [],
    enemies: [],
    obstacles: [],
    boss: course.boss,
    bossType: course.bossType,
    mods: endlessMods(n),
    target: { type: "boss", crowd: course.boss + 1 },
    endless: true,
    course,
  };
}

/* ------------------------------- validation ------------------------------- */

export function levelProblems(level: CountMasterLevel): string[] {
  const problems: string[] = [];
  if (!level.name.trim()) problems.push("Level name is empty.");
  if (level.boss < 6 || level.boss > MAX_CAP - 1) {
    problems.push(`Boss ${level.boss} is outside 6..${MAX_CAP - 1}.`);
  }
  if (level.target.type !== "boss" || level.target.crowd !== level.boss + 1) {
    problems.push("Target must be the boss crowd plus one.");
  }
  if (!(level.mods.time > 0)) problems.push("Time limit must be positive.");
  if (!(level.mods.speed > 0)) problems.push("Speed multiplier must be positive.");
  if (!(level.mods.start >= 1)) problems.push("Starting crowd must be at least 1.");

  if (level.course) {
    const course = level.course;
    if (course.gates.length === 0) problems.push("Generated course has no gates.");
    if (course.boss < 6) problems.push(`Generated boss ${course.boss} is too weak.`);
    if (course.len <= 0) problems.push("Generated course length must be positive.");
    if (!(course.start >= 1)) problems.push("Generated course needs a starting crowd.");
    for (const gate of course.gates) {
      if (!isValidOp(gate.left) || !isValidOp(gate.right)) {
        problems.push(`Invalid gate op at distance ${gate.d}.`);
      }
      if (gate.weapon !== null && !isWeaponType(gate.weapon)) {
        problems.push(`Unknown weapon at distance ${gate.d}.`);
      }
    }
    for (const obstacle of course.obstacles) {
      if (obstacle.x < 26 || obstacle.x > TRACK_W - 26) {
        problems.push(`Obstacle at ${obstacle.d} sits outside the track.`);
      }
    }
    for (const enemy of course.enemies) {
      if (!(enemy.n >= 1)) problems.push(`Enemy squad at ${enemy.d} is empty.`);
    }
    return problems;
  }

  if (level.gates.length === 0) problems.push("Level has no gates.");
  level.gates.forEach((spec, i) => {
    const parts = spec.split("|");
    const left = parts[0] ?? "";
    const right = parts[1] || left;
    if (!isValidOp(left)) problems.push(`Gate ${i + 1} left op "${left}" is invalid.`);
    if (!isValidOp(right)) problems.push(`Gate ${i + 1} right op "${right}" is invalid.`);
    const weapon = parts[2];
    if (weapon && !isWeaponType(weapon)) problems.push(`Gate ${i + 1} weapon "${weapon}" is unknown.`);
  });
  for (const [slot, count] of level.enemies) {
    if (!Number.isInteger(slot) || slot < 0 || slot >= level.gates.length) {
      problems.push(`Enemy slot ${slot} is out of range.`);
    }
    if (!(count >= 3)) problems.push(`Enemy squad ${slot} needs at least 3 fighters.`);
  }
  for (const [slot] of level.obstacles) {
    if (!Number.isInteger(slot) || slot < 0 || slot >= level.gates.length) {
      problems.push(`Obstacle slot ${slot} is out of range.`);
    }
  }
  return problems;
}

export function isLevelSolvable(level: CountMasterLevel, index: number): boolean {
  const course = courseFor(level, index);
  return bestRun(course) > course.boss;
}

/* --------------------------------- runner --------------------------------- */

export interface RunnerState {
  n: number;
  x: number;
  dist: number;
  alive: boolean;
  finished: boolean;
  steer: number;
  target: number | null;
  gateIdx: number;
  obstIdx: number;
  enemyIdx: number;
  hitT: number;
  reason: string;
  weapons: Weapons;
  attackAnim: AttackAnim | null;
  attackT: number;
  combo: number;
}

export type RunEvent =
  | { type: "gate"; op: string; good: boolean; n: number; x: number }
  | { type: "weapon"; weapon: WeaponType; gained: number; x: number }
  | { type: "obstacle"; lost: number; x: number; n: number }
  | {
      type: "enemy";
      won: boolean;
      enemyN: number;
      enemyType: EnemyType;
      bonus: number;
      weapon: WeaponType | null;
      n: number;
      x: number;
      y: number;
      inv: boolean;
    }
  | { type: "combo"; combo: number }
  | { type: "victory"; n: number; bossType: BossType }
  | { type: "death"; reason: string; n: number }
  | { type: "cheat"; label: string };

export interface RunState {
  level: number;
  course: Course;
  mods: LevelMods;
  phase: RunPhase;
  t: number;
  paused: boolean;
  inv: boolean;
  slow: boolean;
  cheated: boolean;
  winner: boolean | null;
  shake: number;
  events: RunEvent[];
  runner: RunnerState;
}

export function createRun(level: number, course: Course, mods: LevelMods): RunState {
  return {
    level,
    course,
    mods,
    phase: "count",
    t: 0,
    paused: false,
    inv: false,
    slow: false,
    cheated: false,
    winner: null,
    shake: 0,
    events: [],
    runner: {
      n: mods.start,
      x: TRACK_W / 2,
      dist: 0,
      alive: true,
      finished: false,
      steer: 0,
      target: null,
      gateIdx: 0,
      obstIdx: 0,
      enemyIdx: 0,
      hitT: -9,
      reason: "",
      weapons: { sword: 0, spear: 0, bow: 0, magic: 0 },
      attackAnim: null,
      attackT: 0,
      combo: 0,
    },
  };
}

export function steerRun(run: RunState, value: number): void {
  const runner = run.runner;
  if (!runner.alive || runner.finished) return;
  runner.steer = value === -1 || value === 1 ? value : 0;
}

export function aimRun(run: RunState, x: number | null): void {
  const runner = run.runner;
  if (!runner.alive || runner.finished) return;
  runner.target = x === null ? null : clamp(x, 26, TRACK_W - 26);
}

export function bestWeapon(runner: RunnerState): WeaponType | null {
  const weapons = runner.weapons;
  if (weapons.magic > 0) return "magic";
  if (weapons.spear > 0) return "spear";
  if (weapons.bow > 0) return "bow";
  if (weapons.sword > 0) return "sword";
  return null;
}

export function totalWeapons(runner: RunnerState): number {
  const weapons = runner.weapons;
  return weapons.sword + weapons.spear + weapons.bow + weapons.magic;
}

export function entityY(distance: number, travelled: number): number {
  return CROWD_Y - (distance - travelled) * TRACK_SCALE;
}

function pushEvent(run: RunState, event: RunEvent): void {
  run.events.push(event);
}

function killRunner(run: RunState, reason: string): void {
  run.runner.alive = false;
  run.runner.reason = reason;
  pushEvent(run, { type: "death", reason, n: run.runner.n });
}

/** Port of the legacy resolve(): gates, traps, squads, then the boss. */
function resolveRun(run: RunState): void {
  const course = run.course;
  const runner = run.runner;
  const inv = run.inv;

  while (runner.gateIdx < course.gates.length) {
    const gate = course.gates[runner.gateIdx];
    if (!gate || runner.dist < gate.d) break;
    const op = runner.x < TRACK_W / 2 ? gate.left : gate.right;
    runner.n = applyOp(runner.n, op);

    if (gate.weapon && isGoodOp(op)) {
      const gained = Math.max(1, Math.floor(runner.n / 5));
      runner.weapons[gate.weapon] += gained;
      pushEvent(run, { type: "weapon", weapon: gate.weapon, gained, x: runner.x });
    }

    if (inv && runner.n === 0) runner.n = 1;
    pushEvent(run, { type: "gate", op, good: isGoodOp(op), n: runner.n, x: runner.x });
    if (!isGoodOp(op)) {
      runner.hitT = run.t;
      run.shake = Math.min(14, Math.max(run.shake, 5));
    }
    runner.gateIdx += 1;
    if (runner.n === 0) {
      killRunner(run, `A ${op} gate erased everyone`);
      return;
    }
  }

  while (runner.obstIdx < course.obstacles.length) {
    const obstacle = course.obstacles[runner.obstIdx];
    if (!obstacle || runner.dist < obstacle.d) break;
    if (!inv && Math.abs(runner.x - obstacle.x) < 40) {
      const lost = Math.ceil(runner.n * 0.2);
      runner.n = Math.max(0, runner.n - lost);
      runner.hitT = run.t;
      run.shake = Math.min(14, Math.max(run.shake, 11));
      pushEvent(run, { type: "obstacle", lost, x: obstacle.x, n: runner.n });
      if (runner.n === 0) {
        killRunner(run, "The hammer wiped out the last runners");
        return;
      }
    }
    runner.obstIdx += 1;
  }

  while (runner.enemyIdx < course.enemies.length) {
    const enemy = course.enemies[runner.enemyIdx];
    if (!enemy || runner.dist < enemy.d) break;

    if (inv) {
      pushEvent(run, {
        type: "enemy",
        won: true,
        enemyN: enemy.n,
        enemyType: enemy.type,
        bonus: 0,
        weapon: null,
        n: runner.n,
        x: runner.x,
        y: clamp(entityY(enemy.d, runner.dist), CROWD_Y - 90, CROWD_Y + 20),
        inv: true,
      });
    } else {
      let bonus = 0;
      const weapon = bestWeapon(runner);
      if (weapon === "magic") bonus = Math.floor(runner.n * 0.3);
      else if (weapon === "spear") bonus = Math.floor(runner.n * 0.15);
      else if (weapon === "sword") bonus = Math.floor(runner.n * 0.1);
      else if (weapon === "bow") bonus = Math.floor(enemy.n * 0.2);

      const effectiveN = runner.n + bonus;
      const won = effectiveN > enemy.n;
      runner.n = won ? Math.max(1, effectiveN - enemy.n) : 0;
      runner.hitT = run.t;
      runner.attackAnim = weapon ?? "punch";
      runner.attackT = run.t;
      run.shake = Math.min(14, Math.max(run.shake, won ? 7 : 13));
      pushEvent(run, {
        type: "enemy",
        won,
        enemyN: enemy.n,
        enemyType: enemy.type,
        bonus,
        weapon,
        n: runner.n,
        x: runner.x,
        y: clamp(entityY(enemy.d, runner.dist), CROWD_Y - 90, CROWD_Y + 20),
        inv: false,
      });

      if (won) {
        runner.combo += 1;
        if (runner.combo >= 3) pushEvent(run, { type: "combo", combo: runner.combo });
      }
      if (runner.n === 0) {
        killRunner(run, `An enemy squad of ${enemy.n} overran you`);
        return;
      }
    }
    runner.enemyIdx += 1;
  }

  if (runner.dist >= course.len) {
    runner.dist = course.len;
    if (runner.n > course.boss || inv) {
      runner.finished = true;
      pushEvent(run, { type: "victory", n: runner.n, bossType: course.bossType });
    } else {
      run.shake = Math.min(14, Math.max(run.shake, 14));
      killRunner(run, `The boss (${course.boss}) was too strong`);
    }
  }
}

/** Advances one frame of the runner. Returns the events emitted this frame. */
export function stepRun(run: RunState, dt: number): RunEvent[] {
  run.events = [];
  if (run.paused) return run.events;

  run.t += dt;
  if (run.phase === "count") {
    if (run.t >= COUNTDOWN) run.phase = "running";
    else return run.events;
  }
  if (run.phase !== "running") return run.events;

  const speed = SPEED * (run.mods.speed || 1) * (run.slow ? 0.55 : 1);
  const runner = run.runner;

  if (runner.alive && !runner.finished) {
    let vx = runner.steer;
    const target = runner.target;
    if (!vx && target !== null) {
      const dx = target - runner.x;
      if (Math.abs(dx) > 4) vx = dx > 0 ? 1 : -1;
    }
    runner.x = clamp(runner.x + vx * STEER * dt, 26, TRACK_W - 26);
    runner.dist += speed * dt;
    resolveRun(run);
  }

  run.shake = Math.max(0, run.shake - dt * 32);

  if (!runner.alive || runner.finished || run.t > run.mods.time) {
    if (runner.alive && !runner.finished) {
      runner.alive = false;
      runner.reason = "Time up";
      pushEvent(run, { type: "death", reason: "Time up", n: runner.n });
    }
    run.phase = "done";
    run.winner = runner.finished;
  }
  return run.events;
}

export type CheatId = "plus" | "double" | "inv" | "slow" | "weapon" | "skip";

/** One-shot / toggle cheats from the legacy cheats panel. */
export function applyRunCheat(run: RunState, id: CheatId): boolean {
  if (run.phase === "done") return false;
  const runner = run.runner;
  const canAct = runner.alive && !runner.finished;

  if (id === "plus" && canAct) {
    runner.n = Math.min(MAX_CAP, runner.n + 25);
    pushEvent(run, { type: "cheat", label: "+25" });
  } else if (id === "double" && canAct) {
    runner.n = Math.min(MAX_CAP, runner.n * 2);
    pushEvent(run, { type: "cheat", label: "x2" });
  } else if (id === "inv") {
    run.inv = !run.inv;
    pushEvent(run, { type: "cheat", label: run.inv ? "Invincible ON" : "Invincible OFF" });
  } else if (id === "slow") {
    run.slow = !run.slow;
    pushEvent(run, { type: "cheat", label: run.slow ? "Slow motion ON" : "Slow motion OFF" });
  } else if (id === "weapon" && canAct) {
    for (const weapon of WEAPON_TYPES) runner.weapons[weapon] += 10;
    pushEvent(run, { type: "cheat", label: "All weapons!" });
  } else if (id === "skip" && canAct) {
    const course = run.course;
    const next = Math.max(runner.dist, course.len - 380);
    while (runner.gateIdx < course.gates.length && (course.gates[runner.gateIdx]?.d ?? Infinity) <= next) {
      runner.gateIdx += 1;
    }
    while (runner.obstIdx < course.obstacles.length && (course.obstacles[runner.obstIdx]?.d ?? Infinity) <= next) {
      runner.obstIdx += 1;
    }
    while (runner.enemyIdx < course.enemies.length && (course.enemies[runner.enemyIdx]?.d ?? Infinity) <= next) {
      runner.enemyIdx += 1;
    }
    runner.dist = next;
    pushEvent(run, { type: "cheat", label: "Skip to boss!" });
  } else {
    return false;
  }

  run.cheated = true;
  return true;
}

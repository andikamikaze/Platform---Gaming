/*
 * Pure Lucky Wheel rules, wheel math and endless generator, ported from
 * Gaming/lucky-wheel.js. No Phaser, no DOM: the scene, session, campaign tests
 * and level generator all share this module.
 *
 * Legacy rules kept 1:1: eight wedges with fixed weights, a spin costs coins
 * and one spin, prizes pay coins and can complete a collection, Mystery pays a
 * deterministic 15 coins in scripted campaign spins, and a level is won when
 * its target (balance, prize types, all six, or Jackpot) is met. The balance
 * can shrink but never drops below 0.
 */

export type RandomFn = () => number;

export type WheelIcon = "star" | "candy" | "gem" | "ticket" | "coin" | "jackpot" | "mystery";
export type CollectKey = "star" | "candy" | "gem" | "ticket" | "coin" | "mystery";

export interface WheelSegment {
  readonly icon: WheelIcon;
  readonly label: string;
  readonly short: string;
  readonly weight: number;
  readonly collect: CollectKey | null;
  readonly pay: number;
}

/** The fixed 8-wedge wheel, in clockwise order starting at the top. */
export const SEGMENTS: readonly WheelSegment[] = [
  { icon: "star", label: "Star", short: "Star", weight: 2, collect: "star", pay: 8 },
  { icon: "candy", label: "Candy", short: "Candy", weight: 2, collect: "candy", pay: 8 },
  { icon: "gem", label: "Gem", short: "Gem", weight: 2, collect: "gem", pay: 8 },
  { icon: "ticket", label: "Ticket", short: "Ticket", weight: 2, collect: "ticket", pay: 8 },
  { icon: "coin", label: "Coin x2", short: "x2", weight: 3, collect: "coin", pay: 20 },
  { icon: "coin", label: "Coin x5", short: "x5", weight: 1, collect: "coin", pay: 50 },
  { icon: "jackpot", label: "Jackpot", short: "JACKPOT", weight: 1, collect: null, pay: 100 },
  { icon: "mystery", label: "Mystery", short: "Mystery", weight: 3, collect: "mystery", pay: 0 },
];

export const COLLECT_KEYS: readonly CollectKey[] = ["star", "candy", "gem", "ticket", "coin", "mystery"];

export const COLLECT_LABELS: Readonly<Record<CollectKey, string>> = {
  star: "Star",
  candy: "Candy",
  gem: "Gem",
  ticket: "Ticket",
  coin: "Coin",
  mystery: "Mystery",
};

export const SEGMENT_COUNT = SEGMENTS.length;
export const SEGMENT_DEGREES = 360 / SEGMENT_COUNT;
export const SPIN_MS = 3700;
export const SCRIPTED_MYSTERY_PAY = 15;
export const JACKPOT_INDEX = 6;
export const COIN5_INDEX = 5;

/** Mystery: [delta, weight] - can grow or shrink the balance. */
export const MYSTERY_OUTCOMES: readonly (readonly [number, number])[] = [
  [-20, 2],
  [-10, 3],
  [5, 3],
  [15, 2],
  [30, 1],
];

/* ----------------------------- seeded random ----------------------------- */

/** mulberry32, byte-for-byte the legacy seeded generator. */
export function makeRng(seed: number): RandomFn {
  let t = (seed >>> 0) || 1;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), t | 1);
    r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export function segmentAt(index: number): WheelSegment {
  const segment = SEGMENTS[index];
  if (!segment) throw new Error(`Unknown wheel segment ${index}.`);
  return segment;
}

function pick(list: readonly number[], rng: RandomFn): number {
  const value = list[Math.floor(rng() * list.length)];
  return value ?? 0;
}

/** Weighted wedge pick (legacy spinIndex). */
export function spinIndex(rng: RandomFn): number {
  let total = 0;
  for (const segment of SEGMENTS) total += segment.weight;
  let roll = rng() * total;
  for (let index = 0; index < SEGMENTS.length; index += 1) {
    roll -= segmentAt(index).weight;
    if (roll < 0) return index;
  }
  return SEGMENTS.length - 1;
}

/** Weighted Mystery delta (legacy mysteryDelta). */
export function mysteryDelta(rng: RandomFn): number {
  let total = 0;
  for (const [, weight] of MYSTERY_OUTCOMES) total += weight;
  let roll = rng() * total;
  for (const [delta, weight] of MYSTERY_OUTCOMES) {
    roll -= weight;
    if (roll < 0) return delta;
  }
  return MYSTERY_OUTCOMES[MYSTERY_OUTCOMES.length - 1]?.[0] ?? 0;
}

/* --------------------------------- targets -------------------------------- */

export type WheelTarget =
  | { readonly type: "balance"; readonly value: number }
  | { readonly type: "collect"; readonly count: number }
  | { readonly type: "all" }
  | { readonly type: "jackpot" };

export interface TargetState {
  coins: number;
  collected: readonly CollectKey[];
  hitJackpot: boolean;
}

export function collectionComplete(collected: readonly CollectKey[]): boolean {
  const set = new Set(collected);
  return COLLECT_KEYS.every((key) => set.has(key));
}

export function isTargetMet(target: WheelTarget | null | undefined, state: TargetState): boolean {
  if (!target) return false;
  if (target.type === "balance") return state.coins >= target.value;
  if (target.type === "collect") return state.collected.length >= target.count;
  if (target.type === "all") return collectionComplete(state.collected);
  if (target.type === "jackpot") return state.hitJackpot;
  return false;
}

export function targetText(target: WheelTarget | null | undefined): string {
  if (!target) return "Reach the goal";
  if (target.type === "balance") return `Reach balance >= ${target.value} coins`;
  if (target.type === "collect") return `Collect ${target.count} prize types`;
  if (target.type === "all") return "Collect all 6 prize types";
  if (target.type === "jackpot") return "Hit the Jackpot";
  return "Reach the goal";
}

export function targetShort(target: WheelTarget | null | undefined): string {
  if (!target) return "?";
  if (target.type === "balance") return `>=${target.value}`;
  if (target.type === "collect") return `${target.count} prizes`;
  if (target.type === "all") return "ALL 6";
  if (target.type === "jackpot") return "JACKPOT";
  return "?";
}

/* ------------------------------- level data ------------------------------- */

/** Plain, serialisable campaign payload (levels 1-100 + generator 101+). */
export interface LuckyWheelLevelData {
  readonly name: string;
  /** Starting coins. */
  readonly modal: number;
  /** Coins paid per spin. */
  readonly spinCost: number;
  /** Spin budget for the level. */
  readonly maxSpins: number;
  readonly target: WheelTarget;
  readonly seed: number;
  /** Scripted wedge order; spins past its end use the seeded wheel. */
  readonly script: readonly number[];
}

/** A loaded level: campaign payload plus its 1-based number. */
export interface LuckyWheelLevel extends LuckyWheelLevelData {
  readonly num: number;
  readonly endless: boolean;
}

/* -------------------------------- wheel math ------------------------------ */

/**
 * Absolute wheel angle (degrees, clockwise) that lands `index` under the top
 * pointer. Always spins forward at least three extra turns, like the legacy
 * CSS transition.
 */
export function nextWheelRotation(index: number, currentRotation: number): number {
  const target = (360 - index * SEGMENT_DEGREES) % 360;
  const current = ((currentRotation % 360) + 360) % 360;
  let delta = target - current;
  if (delta <= 0) delta += 360;
  return currentRotation + delta + 360 * 3;
}

/* --------------------------------- engine --------------------------------- */

export type WheelPhase = "idle" | "spinning" | "over";
export type CheatKey = "coins" | "spins" | "grant" | "jackpot" | "coin5";
export type CheatOutcome = "blocked" | "applied" | "ended";

export interface WheelPlayer {
  coins: number;
  spins: number;
  collected: CollectKey[];
  /** Wedge forced for the next spin by a cheat. */
  forced: number | null;
  hitJackpot: boolean;
}

export interface WheelLast {
  idx: number;
  pay: number;
  isNew: boolean;
  label: string;
}

export interface SpinStart {
  idx: number;
  rotation: number;
}

export type SpinResolution =
  | { kind: "continue" }
  | { kind: "win"; reason: string }
  | { kind: "lose"; reason: string };

export function freshPlayer(level: LuckyWheelLevelData): WheelPlayer {
  return { coins: level.modal, spins: level.maxSpins, collected: [], forced: null, hitJackpot: false };
}

/**
 * One level in progress. The seeded wheel is only used past the scripted
 * campaign spins, exactly like the legacy `state` object.
 */
export class LuckyWheelEngine {
  readonly level: LuckyWheelLevel;
  player: WheelPlayer;
  phase: WheelPhase = "idle";
  spinCount = 0;
  pendingIdx: number | null = null;
  last: WheelLast | null = null;
  won = false;
  reason = "";
  wheelRotation = 0;

  private readonly rng: RandomFn;

  constructor(level: LuckyWheelLevel) {
    this.level = level;
    this.player = freshPlayer(level);
    this.rng = makeRng((level.seed || level.num) ^ 0xc0ffee);
  }

  get canSpin(): boolean {
    return (
      this.phase === "idle" &&
      this.player.spins > 0 &&
      this.player.coins >= this.level.spinCost
    );
  }

  /** Pays the spin, picks the wedge and advances the wheel. */
  startSpin(): SpinStart | null {
    if (!this.canSpin) return null;
    const player = this.player;
    player.coins -= this.level.spinCost;
    player.spins -= 1;

    let idx: number;
    if (player.forced !== null) {
      idx = player.forced;
      player.forced = null;
    } else {
      const scripted = this.level.script[this.spinCount];
      idx = scripted !== undefined && scripted >= 0 && scripted < SEGMENT_COUNT ? scripted : spinIndex(this.rng);
    }
    this.spinCount += 1;
    this.wheelRotation = nextWheelRotation(idx, this.wheelRotation);
    this.pendingIdx = idx;
    this.phase = "spinning";
    this.last = null;
    return { idx, rotation: this.wheelRotation };
  }

  /** Applies the landed wedge after the wheel stops. */
  resolveSpin(): SpinResolution | null {
    if (this.phase !== "spinning" || this.pendingIdx === null) return null;
    const idx = this.pendingIdx;
    this.pendingIdx = null;
    const segment = SEGMENTS[idx];
    if (!segment) return null;

    const player = this.player;
    const scripted = this.level.script.length > 0;
    const pay = segment.icon === "mystery" ? (scripted ? SCRIPTED_MYSTERY_PAY : mysteryDelta(this.rng)) : segment.pay;
    const before = player.coins;
    player.coins = Math.max(0, player.coins + pay); // balance can shrink but never below 0
    const actualPay = player.coins - before;

    let isNew = false;
    if (segment.collect && !player.collected.includes(segment.collect)) {
      player.collected.push(segment.collect);
      isNew = true;
    }
    if (segment.icon === "jackpot") player.hitJackpot = true;
    this.last = { idx, pay: actualPay, isNew, label: segment.label };
    this.phase = "idle";

    if (isTargetMet(this.level.target, player)) {
      this.finish(true, `Level ${this.level.num} clear! ${targetText(this.level.target)}.`);
      return { kind: "win", reason: this.reason };
    }
    if (!this.canSpin) {
      this.finish(false, `Out of spins or coins. ${targetText(this.level.target)}.`);
      return { kind: "lose", reason: this.reason };
    }
    return { kind: "continue" };
  }

  /** Legacy cheat menu: coins, spins, missing prize, forced Jackpot / Coin x5. */
  cheat(key: CheatKey): CheatOutcome {
    if (this.phase !== "idle") return "blocked";
    const player = this.player;
    if (key === "coins") player.coins += 100;
    else if (key === "spins") player.spins += 5;
    else if (key === "grant") {
      const missing = COLLECT_KEYS.find((entry) => !player.collected.includes(entry));
      if (missing) {
        player.collected.push(missing);
        this.last = { idx: -1, pay: 0, isNew: true, label: `${COLLECT_LABELS[missing]} (cheat)` };
      }
    } else if (key === "jackpot") player.forced = JACKPOT_INDEX;
    else if (key === "coin5") player.forced = COIN5_INDEX;

    if (isTargetMet(this.level.target, player)) {
      this.finish(true, `Level ${this.level.num} clear! ${targetText(this.level.target)}.`);
      return "ended";
    }
    return "applied";
  }

  /** Contextual advice (the legacy game had no hint; this adds one). */
  hint(): string {
    const player = this.player;
    if (this.phase === "spinning") return "The wheel is spinning - wait for it to stop.";
    if (this.phase === "over") {
      return this.won ? "Level cleared. Continue to the next level." : "No spins left. Retry the level.";
    }
    const scripted = this.level.script[this.spinCount];
    const scriptedSegment = scripted === undefined ? undefined : SEGMENTS[scripted];
    if (scriptedSegment) return `Hint: the next campaign spin is ${scriptedSegment.short} (+${scriptedSegment.pay} coins).`;
    const target = this.level.target;
    if (target.type === "balance") {
      return `Hint: you need ${Math.max(0, target.value - player.coins)} more coins for the target.`;
    }
    if (target.type === "collect" || target.type === "all") {
      const missing = COLLECT_KEYS.filter((key) => !player.collected.includes(key));
      return missing.length
        ? `Hint: still missing ${missing.map((key) => COLLECT_LABELS[key]).join(", ")}.`
        : "Hint: collection complete.";
    }
    return player.hitJackpot ? "Hint: jackpot already hit." : "Hint: keep spinning for the Jackpot wedge.";
  }

  private finish(won: boolean, reason: string): void {
    this.phase = "over";
    this.won = won;
    this.reason = reason;
  }
}

/* ------------------------------- simulation ------------------------------- */

export interface LevelSimulation {
  met: boolean;
  spins: number;
  coins: number;
  collected: CollectKey[];
  hitJackpot: boolean;
}

/**
 * Plays a level's scripted wedges exactly like the engine does. Used by the
 * campaign validator and tests to prove a level can reach its target.
 */
export function simulateLevel(level: LuckyWheelLevelData): LevelSimulation {
  let coins = level.modal;
  const collected: CollectKey[] = [];
  let hitJackpot = false;
  let spins = 0;
  const limit = Math.min(level.maxSpins, level.script.length);
  for (let index = 0; index < limit; index += 1) {
    if (coins < level.spinCost) break;
    coins -= level.spinCost;
    const wedge = level.script[index];
    const segment = wedge === undefined ? undefined : SEGMENTS[wedge];
    if (!segment) break;
    coins = Math.max(0, coins + (segment.icon === "mystery" ? SCRIPTED_MYSTERY_PAY : segment.pay));
    if (segment.collect && !collected.includes(segment.collect)) collected.push(segment.collect);
    if (segment.icon === "jackpot") hitJackpot = true;
    spins += 1;
    if (isTargetMet(level.target, { coins, collected, hitJackpot })) {
      return { met: true, spins, coins, collected, hitJackpot };
    }
  }
  return { met: false, spins, coins, collected, hitJackpot };
}

/* -------------------------------- generator ------------------------------- */

interface FairScriptConfig {
  modal: number;
  spinCost: number;
  maxSpins: number;
  target: WheelTarget;
  seed: number;
}

/** Legacy simCoins helper used by the balance repair. */
export function simulateCoins(modal: number, spinCost: number, script: readonly number[]): number {
  let coins = modal;
  for (const wedge of script) {
    coins -= spinCost;
    coins = Math.max(0, coins + (wedge === 7 ? SCRIPTED_MYSTERY_PAY : segmentAt(wedge).pay));
  }
  return coins;
}

/**
 * Builds a scripted spin order that reaches the target, then repairs it if the
 * simulation still falls short. Ported from the legacy buildFairScript.
 */
export function buildFairScript(cfg: FairScriptConfig): number[] {
  const { modal, spinCost, maxSpins, target, seed } = cfg;
  const rng = makeRng(seed ^ 0xa5a5a5a5);
  const script: number[] = [];
  let coins = modal;
  const collected: CollectKey[] = [];
  const pickCollectIdx = (): number => {
    for (const wedge of [0, 1, 2, 3, 4, 7]) {
      const collect = SEGMENTS[wedge]?.collect;
      if (collect && !collected.includes(collect)) return wedge;
    }
    return 4;
  };

  for (let index = 0; index < maxSpins; index += 1) {
    if (coins < spinCost) {
      script.push(4);
      coins = Math.max(0, coins - spinCost + 20);
      continue;
    }
    let wedge: number;
    const remaining = maxSpins - index;
    const met = isTargetMet(target, { coins, collected, hitJackpot: false });
    if (met) {
      wedge = pick([0, 1, 2, 3, 4, 7, 4, 0, 1, 2, 3, 4], rng);
    } else if (target.type === "jackpot") {
      if (remaining <= 2 || (coins >= spinCost + 10 && rng() < 0.25)) wedge = 6;
      else wedge = coins < spinCost + 20 ? 4 : pick([4, 0, 1, 2, 3, 7, 4], rng);
    } else if (target.type === "all" || target.type === "collect") {
      const need = target.type === "all" ? 6 : target.count;
      const missing = need - collected.length;
      if (missing >= remaining) wedge = pickCollectIdx();
      else if (missing === remaining - 1 && rng() < 0.7) wedge = pickCollectIdx();
      else if (coins < spinCost + 15 && !collected.includes("coin")) wedge = 4;
      else if (rng() < 0.55) wedge = pickCollectIdx();
      else wedge = pick([4, 4, 5, 0, 1, 2, 3, 7], rng);
    } else {
      const deficit = target.value - coins;
      if (deficit <= 40 && coins - spinCost + 50 >= target.value) wedge = 5;
      else if (deficit <= 10 && coins - spinCost + 20 >= target.value) wedge = 4;
      else if (coins < spinCost + 20) wedge = 4;
      else wedge = pick([4, 4, 5, 4, 0, 1, 2, 3, 4, 7], rng);
    }

    coins -= spinCost;
    const segment = segmentAt(wedge);
    coins = Math.max(0, coins + (wedge === 7 ? SCRIPTED_MYSTERY_PAY : segment.pay));
    if (segment.collect && !collected.includes(segment.collect)) collected.push(segment.collect);
    script.push(wedge);
    if (isTargetMet(target, { coins, collected, hitJackpot: wedge === 6 })) {
      while (script.length < maxSpins) {
        const fill = coins < spinCost + 10 ? 4 : pick([0, 1, 2, 3, 4, 7, 4, 0, 1, 2, 3, 4], rng);
        coins -= spinCost;
        const fillSegment = segmentAt(fill);
        coins = Math.max(0, coins + (fill === 7 ? SCRIPTED_MYSTERY_PAY : fillSegment.pay));
        if (fillSegment.collect && !collected.includes(fillSegment.collect)) collected.push(fillSegment.collect);
        script.push(fill);
      }
      break;
    }
  }

  // Ensure solvability; if not, patch (legacy repair).
  let coinsAfter = modal;
  const collectedAfter: CollectKey[] = [];
  let met = false;
  for (const wedge of script) {
    coinsAfter -= spinCost;
    coinsAfter = Math.max(0, coinsAfter + (wedge === 7 ? SCRIPTED_MYSTERY_PAY : segmentAt(wedge).pay));
    const collect = segmentAt(wedge).collect;
    if (collect && !collectedAfter.includes(collect)) collectedAfter.push(collect);
    if (isTargetMet(target, { coins: coinsAfter, collected: collectedAfter, hitJackpot: wedge === 6 })) {
      met = true;
      break;
    }
  }
  if (!met) {
    if (target.type === "jackpot") {
      script[script.length - 1] = 6;
    } else if (target.type === "balance") {
      for (let index = script.length - 1; index >= 0; index -= 1) {
        script[index] = 5;
        coinsAfter = simulateCoins(modal, spinCost, script);
        if (coinsAfter >= target.value) break;
      }
    } else {
      const seen = new Set<CollectKey>();
      for (const wedge of script) {
        const collect = segmentAt(wedge).collect;
        if (collect) seen.add(collect);
      }
      const missing: number[] = [];
      for (const wedge of [0, 1, 2, 3, 4, 7]) {
        const collect = segmentAt(wedge).collect;
        if (collect && !seen.has(collect)) missing.push(wedge);
      }
      for (let index = 0; index < script.length && missing.length > 0; index += 1) {
        const wedge = script[index] ?? 0;
        const collect = segmentAt(wedge).collect;
        if (!collect || seen.has(collect)) {
          const replacement = missing.shift();
          if (replacement !== undefined) script[index] = replacement;
        }
      }
    }
  }
  return script;
}

/** Legacy generateLevel: deterministic endless scenario for level 101+. */
export function generateLevelData(levelNum: number): LuckyWheelLevelData {
  const n = Math.max(1, levelNum - 100); // 1-based endless index
  const seed = 900000 + levelNum * 1013;
  const rng = makeRng(seed);
  const tier = Math.floor(n / 10);
  const spinCosts = [10, 10, 10, 15, 15, 20, 20, 25] as const;
  const spinCost = spinCosts[Math.min(7, Math.floor(tier / 2))] ?? 10;
  const modalBase = 90 + Math.min(120, tier * 6) + Math.floor(rng() * 30);
  const modal = Math.round(modalBase / 5) * 5;
  const roll = rng();
  let target: WheelTarget;
  let maxSpins: number;
  if (roll < 0.45) {
    const gain = 40 + Math.min(140, tier * 6) + Math.floor(rng() * 30);
    target = { type: "balance", value: modal + gain };
    maxSpins = 10 + Math.min(8, Math.floor(tier / 3)) + Math.floor(rng() * 3);
  } else if (roll < 0.75) {
    const count = Math.min(6, 4 + Math.floor(rng() * 2) + (tier > 8 ? 1 : 0));
    if (count >= 6) {
      target = { type: "all" };
      maxSpins = 16 + Math.min(4, Math.floor(tier / 4));
    } else {
      target = { type: "collect", count: Math.max(4, count) };
      maxSpins = 12 + Math.min(5, Math.floor(tier / 3)) + Math.floor(rng() * 2);
    }
  } else {
    target = { type: "jackpot" };
    maxSpins = 10 + Math.min(6, Math.floor(tier / 4)) + Math.floor(rng() * 3);
  }
  // Build a fair scripted sequence so the generated scenario is solvable.
  const script = buildFairScript({ modal, spinCost, maxSpins, target, seed });
  return { name: `Endless ${n}`, modal, spinCost, maxSpins, target, seed, script };
}

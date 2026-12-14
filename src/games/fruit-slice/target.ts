/*
 * Target Run: the arcade mode on top of logic.ts. Climbs to a target score,
 * loses lives only to bombs, and lets the launch director decide the waves.
 * Pure TypeScript (no Phaser) so the session rules are unit-testable.
 */
import {
  BOMB_RADIUS,
  MULTI_CUT_IDLE,
  TARGET_COMBO_BONUS,
  TARGET_COMBO_EVERY,
  TARGET_COMBO_WINDOW,
  TARGET_FRUIT_KINDS,
  advanceItems,
  autoSlice,
  bladeSpeedOk,
  createRun,
  settleSwipe,
  sliceSegment,
  spawnSliceItem,
  type FruitSliceRules,
  type RunState,
  type SliceHit,
  type SliceItem,
  type SwipeSettlement,
  type TargetFruitKind,
} from "./logic";
import { MAX_ACTIVE_ITEMS, planWave, type WaveItemPlan } from "./director";

export const TARGET_SCORES = [1000, 2500, 5000, 10000] as const;
export type TargetScore = (typeof TARGET_SCORES)[number];

export const LIFE_COUNTS = [1, 3, 5] as const;
export type LifeCount = (typeof LIFE_COUNTS)[number];

export const BLADE_COLORS = ["cyan", "lime", "magenta", "amber", "white"] as const;
export type BladeColor = (typeof BLADE_COLORS)[number];

export interface TargetSettings {
  target: TargetScore;
  lives: LifeCount;
  sound: boolean;
  reducedMotion: boolean;
  bladeColor: BladeColor;
}

export const DEFAULT_TARGET_SETTINGS: TargetSettings = {
  target: 5000,
  lives: 3,
  sound: true,
  reducedMotion: false,
  bladeColor: "cyan",
};

export interface PendingSpawn {
  plan: WaveItemPlan;
  delay: number;
}

export interface TargetRun {
  settings: TargetSettings;
  run: RunState;
  /** Counts down the 1s "Ready" beat before the first throw. */
  readyT: number;
  waveT: number;
  pending: PendingSpawn[];
  recentKinds: TargetFruitKind[];
  cheated: boolean;
  waves: number;
  lastSettlement: SwipeSettlement | null;
}

export interface TargetStepEvents {
  spawned: SliceItem[];
  missed: SliceItem[];
  autoHits: SliceHit[];
  settled: SwipeSettlement | null;
}

export interface TargetRunOptions {
  noBomb?: boolean;
  shield?: boolean;
  auto?: boolean;
  wide?: boolean;
  double?: boolean;
}

export interface TargetSliceOptions {
  shield?: boolean;
  wide?: boolean;
  double?: boolean;
}

function targetRules(settings: TargetSettings): FruitSliceRules {
  return {
    target: settings.target,
    interval: 1.5,
    jitter: 0.3,
    burstMin: 1,
    burstMax: 1,
    bombChance: 0,
    bombDelay: 0,
    speed: 1,
    pool: TARGET_FRUIT_KINDS,
    lives: settings.lives,
  };
}

export function createTargetRun(
  settings: TargetSettings = DEFAULT_TARGET_SETTINGS,
  cheated = false,
): TargetRun {
  const run = createRun(targetRules(settings), 0);
  // The director owns spawning; the legacy wave timer stays out of the way.
  run.spawnT = Number.POSITIVE_INFINITY;
  return {
    settings,
    run,
    readyT: 1,
    waveT: 0,
    pending: [],
    recentKinds: [],
    cheated,
    waves: 0,
    lastSettlement: null,
  };
}

function sliceOptions(options: TargetSliceOptions) {
  return {
    wide: options.wide,
    double: options.double,
    shield: options.shield,
    comboWindow: TARGET_COMBO_WINDOW,
    comboEvery: TARGET_COMBO_EVERY,
    comboBonus: TARGET_COMBO_BONUS,
    multiCut: true,
  };
}

/** Cuts along a blade segment, enforcing the 120 px/s minimum speed. */
export function sliceTarget(
  target: TargetRun,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  dt: number,
  options: TargetSliceOptions = {},
): SliceHit[] {
  if (target.run.status !== "playing" || target.readyT > 0) return [];
  if (!bladeSpeedOk(x2 - x1, y2 - y1, dt)) return [];
  return sliceSegment(target.run, x1, y1, x2, y2, sliceOptions(options));
}

/** Ends the held swipe and pays the multi-cut bonus, if any. */
export function settleTargetSwipe(target: TargetRun): SwipeSettlement | null {
  if (target.run.status !== "playing") return null;
  const settlement = settleSwipe(target.run, { multiCut: true });
  target.lastSettlement = settlement;
  return settlement;
}

export function stepTargetRun(
  target: TargetRun,
  dt: number,
  rng: () => number,
  options: TargetRunOptions = {},
): TargetStepEvents {
  const events: TargetStepEvents = {
    spawned: [],
    missed: [],
    autoHits: [],
    settled: null,
  };
  const run = target.run;
  if (run.status !== "playing") return events;

  if (target.readyT > 0) {
    target.readyT -= dt;
    if (target.readyT <= 0) {
      target.readyT = 0;
      target.waveT = 0.25;
    }
    return events;
  }

  run.elapsed += dt;
  run.comboT += dt;
  if (run.comboT > TARGET_COMBO_WINDOW) run.combo = 0;

  if (run.swipeCuts > 0) {
    run.swipeIdle += dt;
    if (run.swipeIdle >= MULTI_CUT_IDLE) {
      const settlement = settleSwipe(run, { multiCut: true });
      target.lastSettlement = settlement;
      events.settled = settlement;
      if (run.status !== "playing") return events;
    }
  }

  for (let index = target.pending.length - 1; index >= 0; index -= 1) {
    const pending = target.pending[index];
    if (!pending) continue;
    pending.delay -= dt;
    if (pending.delay > 0) continue;
    if (run.items.length >= MAX_ACTIVE_ITEMS) {
      pending.delay = 0.2;
      continue;
    }
    // Fairness: a bomb waits until no fruit sits on its column.
    if (
      pending.plan.kind === "bomb" &&
      run.items.some(
        (item) =>
          item.kind !== "bomb" &&
          Math.abs(item.x - pending.plan.x) < item.radius + BOMB_RADIUS + 6,
      )
    ) {
      pending.delay = 0.1;
      continue;
    }
    target.pending.splice(index, 1);
    events.spawned.push(
      spawnSliceItem(run, pending.plan.kind, rng, pending.plan.speed, pending.plan.x),
    );
  }

  target.waveT -= dt;
  if (target.waveT <= 0) {
    if (run.items.length + target.pending.length >= MAX_ACTIVE_ITEMS) {
      target.waveT = 0.3;
    } else {
      const plan = planWave({
        score: run.score,
        rng,
        recentKinds: target.recentKinds,
        activeItems: run.items.length + target.pending.length,
      });
      target.waves += 1;
      target.waveT = plan.interval;
      for (const item of plan.items) target.pending.push({ plan: item, delay: item.delay });
      target.recentKinds = [
        ...target.recentKinds,
        ...plan.items
          .filter((item) => item.kind !== "bomb")
          .map((item) => item.kind as TargetFruitKind),
      ].slice(-6);
    }
  }

  events.missed = advanceItems(run, dt, {
    missCostsLife: false,
    shield: options.shield,
  });

  if (options.auto && run.status === "playing") {
    events.autoHits = autoSlice(run, sliceOptions(options));
  }

  return events;
}

export function targetWon(target: TargetRun): boolean {
  return target.run.status === "cleared";
}

export function targetLost(target: TargetRun): boolean {
  return target.run.status === "failed";
}

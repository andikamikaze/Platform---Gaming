/*
 * Sword Master play session: run lifecycle, saved campaign progress, best
 * level, cheats and hint plumbing. Rules live in logic.ts; the Phaser view
 * renders this session and forwards input.
 *
 * Progress uses the gamespace.v2 namespace; the legacy swordMasterBest /
 * swordMasterCampaign_* keys are intentionally ignored (migration resets
 * progress).
 */
import {
  CAMPAIGN_LEVELS,
  isEndless,
  levelConfig,
  levelLabel,
} from "./levels";
import {
  MAX_LEVEL,
  buy,
  cancelRemove,
  chooseReward,
  endTurn,
  enterLevel,
  eventChoice,
  gainRelic,
  hintFor,
  leaveEvent,
  leaveShop,
  newRun,
  playCard,
  removeCard,
  restHeal,
  smith,
  usePotion,
  winCombat,
  type CombatCheats,
  type RunState,
  type SwordHint,
} from "./logic";
import { mulberry32, type RandomFn } from "./rng";

const STORAGE_KEY = "gamespace.v2.sword-master";
const SCHEMA = 1;
const UNLOCK_CAP = MAX_LEVEL;

export interface SwordCheats extends CombatCheats {
  gold: boolean;
}

export type CheatToggle = keyof SwordCheats;
export type CheatAction = "heal" | "gold" | "relic" | "win";

export const CHEAT_TOGGLES: ReadonlyArray<readonly [CheatToggle, string]> = [
  ["god", "Invincible"],
  ["energy", "Unlimited energy"],
  ["gold", "Unlimited gold"],
];

export const CHEAT_ACTIONS: ReadonlyArray<readonly [CheatAction, string]> = [
  ["heal", "Full heal"],
  ["gold", "+999 gold"],
  ["relic", "+ Relic"],
  ["win", "Win fight"],
];

export interface SwordProgress {
  schema: number;
  unlocked: number;
  bestLevel: number;
}

export interface SwordResult {
  kind: "lost" | "won";
  level: number;
  endless: boolean;
  cheated: boolean;
  campaignComplete: boolean;
  bestLevel: number;
}

export interface SwordSessionEvents {
  onHud?: () => void;
  onResult?: (result: SwordResult) => void;
}

function freshProgress(): SwordProgress {
  return { schema: SCHEMA, unlocked: 1, bestLevel: 0 };
}

function clampLevel(value: number): number {
  return Math.max(1, Math.min(UNLOCK_CAP, Math.floor(value) || 1));
}

function loadProgress(): SwordProgress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null",
    ) as Partial<SwordProgress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      unlocked: clampLevel(Number(raw.unlocked) || 1),
      bestLevel: Math.max(0, Math.min(UNLOCK_CAP, Math.floor(Number(raw.bestLevel) || 0))),
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: SwordProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

/** One Sword Master run: map, combat, rewards, shop, rest and events. */
export class SwordSession {
  run: RunState | null = null;
  asc = 0;
  cheats: SwordCheats = { god: false, energy: false, gold: false };
  cheated = false;

  private progress: SwordProgress;
  private readonly events: SwordSessionEvents;
  private readonly random: RandomFn;
  private rng: RandomFn;
  private reported = false;
  private practice = false;

  constructor(events: SwordSessionEvents = {}, random: RandomFn = Math.random) {
    this.events = events;
    this.random = random;
    this.progress = loadProgress();
    // Silent setup: the scene is not assigned yet, so no HUD/result events.
    this.rng = mulberry32(1);
  }

  /* ------------------------------- read state ------------------------------ */

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get bestLevel(): number {
    return this.progress.bestLevel;
  }

  get bestLabel(): string {
    return this.progress.bestLevel > 0 ? String(this.progress.bestLevel) : "\u2014";
  }

  get endless(): boolean {
    return Boolean(this.run && isEndless(this.run.level));
  }

  get levelChip(): string {
    return this.run ? levelLabel(this.run.level) : "\u2014";
  }

  statusText(): string {
    const run = this.run;
    let text = "Ready";
    if (run) {
      if (run.screen === "map") text = `Level ${run.level}`;
      else if (run.screen === "combat") text = `Combat \u00b7 Turn ${run.combat?.turn ?? 1}`;
      else if (run.screen === "reward") text = "Reward";
      else if (run.screen === "shop") text = "Shop";
      else if (run.screen === "rest") text = "Rest";
      else if (run.screen === "event") text = "Event";
      else if (run.screen === "over") text = "Defeated";
      else if (run.screen === "win") text = "Victory";
    }
    return this.cheated ? `${text} \u00b7 CHEAT` : text;
  }

  hint(): SwordHint {
    if (!this.run) return { text: "Hint: start a new run." };
    return hintFor(this.run);
  }

  canNavigate(index: number): boolean {
    return index >= 1 && index <= this.progress.unlocked;
  }

  /* ------------------------------- lifecycle ------------------------------- */

  setAsc(value: number): void {
    this.asc = Math.max(0, Math.min(5, Math.floor(value) || 0));
  }

  start(asc: number, level: number): void {
    this.asc = Math.max(0, Math.min(5, Math.floor(asc) || 0));
    this.cheats = { god: false, energy: false, gold: false };
    this.cheated = false;
    this.practice = false;
    this.reported = false;
    const seed = Math.floor(this.random() * 0xffffffff) >>> 0;
    this.rng = mulberry32(seed);
    this.run = newRun(seed, this.asc, clampLevel(level));
    this.run.log = `Run started at level ${this.run.level}.`;
    this.events.onHud?.();
  }

  continueRun(): void {
    this.start(this.asc, this.progress.unlocked);
  }

  goTo(index: number): boolean {
    if (!this.canNavigate(index)) return false;
    this.start(this.asc, index);
    return true;
  }

  /** Loads any level for practice; the run never saves progress or bests. */
  cheatJump(index: number): void {
    this.start(this.asc, index);
    this.practice = true;
    this.cheated = true;
    this.events.onHud?.();
  }

  restart(): void {
    this.start(this.run?.asc ?? this.asc, 1);
  }

  /** Pause menu: wipes saved progress and starts a new run at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.start(this.asc, 1);
  }

  continueEndless(): void {
    const run = this.run;
    if (!run || run.screen !== "win") return;
    run.level = CAMPAIGN_LEVELS + 1;
    run.act = levelConfig(run.level).act;
    run.screen = "map";
    run.reward = null;
    run.log = "Endless mode unlocked.";
    this.reported = false;
    this.events.onHud?.();
  }

  /* -------------------------------- gameplay ------------------------------- */

  enterLevel(): void {
    this.act(() => {
      if (this.run && this.run.screen === "map") enterLevel(this.run, this.rng, this.cheats);
    });
  }

  playCard(uid: number): void {
    this.act(() => {
      if (this.run) playCard(this.run, uid);
    });
  }

  usePotion(slot: number): void {
    this.act(() => {
      if (this.run) usePotion(this.run, slot);
    });
  }

  endTurn(): void {
    this.act(() => {
      if (this.run) endTurn(this.run);
    });
  }

  chooseReward(index: number): void {
    this.act(() => {
      if (this.run) chooseReward(this.run, index);
    });
  }

  buy(kind: "card" | "relic" | "pot" | "remove", index: number): void {
    this.act(() => {
      if (this.run) buy(this.run, kind, index, this.cheats.gold);
    });
  }

  leaveShop(): void {
    this.act(() => {
      if (this.run) leaveShop(this.run);
    });
  }

  restHeal(): void {
    this.act(() => {
      if (this.run) restHeal(this.run);
    });
  }

  smith(uid: number): void {
    this.act(() => {
      if (this.run) smith(this.run, uid);
    });
  }

  eventChoice(index: number): void {
    this.act(() => {
      if (this.run) eventChoice(this.run, index, this.rng);
    });
  }

  leaveEvent(): void {
    this.act(() => {
      if (this.run) leaveEvent(this.run);
    });
  }

  removeCard(uid: number): void {
    this.act(() => {
      if (this.run) removeCard(this.run, uid);
    });
  }

  cancelRemove(): void {
    this.act(() => {
      if (this.run) cancelRemove(this.run);
    });
  }

  /* --------------------------------- cheats -------------------------------- */

  cheatOn(key: CheatToggle): boolean {
    return this.cheats[key];
  }

  toggleCheat(key: CheatToggle): boolean {
    this.cheats[key] = !this.cheats[key];
    this.cheated = true;
    this.events.onHud?.();
    return this.cheats[key];
  }

  applyCheatAction(action: CheatAction): void {
    const run = this.run;
    if (!run) return;
    this.cheated = true;
    if (action === "heal") {
      run.hp = run.maxHp;
      if (run.combat) run.combat.p.hp = run.combat.p.maxHp;
    } else if (action === "gold") {
      run.gold += 999;
    } else if (action === "relic") {
      gainRelic(run, this.rng);
    } else if (action === "win" && run.combat) {
      winCombat(run);
    }
    this.after();
  }

  /* ------------------------------- internals ------------------------------- */

  private act(action: () => void): void {
    const run = this.run;
    if (!run) return;
    const before = run.level;
    action();
    if (run.level > before) this.markCleared(before);
    this.after();
  }

  private markCleared(level: number): void {
    if (this.practice) return;
    this.progress.bestLevel = Math.max(this.progress.bestLevel, level);
    this.progress.unlocked = Math.max(this.progress.unlocked, Math.min(UNLOCK_CAP, level + 1));
    saveProgress(this.progress);
  }

  private after(): void {
    const run = this.run;
    if (!run) {
      this.events.onHud?.();
      return;
    }
    if (run.screen === "over" && !this.reported) {
      this.reported = true;
      this.recordLoss(run);
      this.events.onHud?.();
      this.events.onResult?.({
        kind: "lost",
        level: run.level,
        endless: isEndless(run.level),
        cheated: this.cheated,
        campaignComplete: false,
        bestLevel: this.progress.bestLevel,
      });
      return;
    }
    if (run.screen === "win" && !this.reported) {
      this.reported = true;
      if (!this.practice) {
        this.progress.bestLevel = Math.max(this.progress.bestLevel, CAMPAIGN_LEVELS);
        this.progress.unlocked = Math.max(this.progress.unlocked, CAMPAIGN_LEVELS + 1);
        saveProgress(this.progress);
      }
      this.events.onHud?.();
      this.events.onResult?.({
        kind: "won",
        level: CAMPAIGN_LEVELS,
        endless: false,
        cheated: this.cheated,
        campaignComplete: true,
        bestLevel: this.progress.bestLevel,
      });
      return;
    }
    this.events.onHud?.();
  }

  private recordLoss(run: RunState): void {
    if (this.cheated) return;
    const cleared = Math.max(0, run.level - 1);
    this.progress.bestLevel = Math.max(this.progress.bestLevel, cleared);
    this.progress.unlocked = Math.max(
      this.progress.unlocked,
      Math.min(CAMPAIGN_LEVELS, cleared + 1),
    );
    saveProgress(this.progress);
  }
}

/*
 * Cats Wars play session: campaign progress, cheats, the fixed-step battle
 * clock and the player's input intents. Rules, terrain, weapons and bot AI
 * live in logic.ts; the Phaser scene renders this state and forwards input.
 *
 * Progress uses the gamespace.v2 namespace; the legacy catsWarsCampaignV1 /
 * catsWarsWins / catsWarsLevel keys are intentionally ignored (the migration
 * resets progress).
 */
import {
  type BotMemory,
  type CatsWarsLevel,
  type CatsWarsState,
  type GameAction,
  type Keys,
  type RandomFn,
  WEAPONS,
  DT,
  aliveCats,
  ammoOf,
  applyAction,
  createBattleState,
  emptyKeys,
  mulberry32,
  newBotMemory,
  spawnCrate,
  stepGame,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.cats-wars";
const SCHEMA = 1;
export const MAX_LEVEL = CAMPAIGN_LEVELS + 9999;

export type BooleanCheatKey = "inf" | "freeze" | "noWind" | "max" | "big" | "tp" | "nuke";
export type CheatAction = "heal" | "ammo" | "crates" | "skip" | "kill";

export interface CatsWarsProgress {
  schema: number;
  /** Current campaign level. */
  level: number;
  /** Highest level cleared. */
  bestLevel: number;
  wins: number;
  losses: number;
}

export interface CatsWarsResult {
  level: number;
  name: string;
  won: boolean;
  reason: string;
  endless: boolean;
  campaignComplete: boolean;
  bestLevel: number;
  turnsLeft: number;
}

export interface CatsWarsSessionEvents {
  onHud?: () => void;
  onResult?: (result: CatsWarsResult) => void;
}

export interface CatsWarsSessionDeps {
  random?: RandomFn;
}

function clampLevel(value: number): number {
  const n = Math.floor(Number(value) || 1);
  return Math.min(MAX_LEVEL, Math.max(1, n));
}

function freshProgress(): CatsWarsProgress {
  return { schema: SCHEMA, level: 1, bestLevel: 0, wins: 0, losses: 0 };
}

function loadProgress(): CatsWarsProgress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null") as Partial<CatsWarsProgress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      level: clampLevel(Number(raw.level) || 1),
      bestLevel: Math.max(0, Math.min(MAX_LEVEL, Math.floor(Number(raw.bestLevel) || 0))),
      wins: Math.max(0, Math.floor(Number(raw.wins) || 0)),
      losses: Math.max(0, Math.floor(Number(raw.losses) || 0)),
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: CatsWarsProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

export class CatsWarsSession {
  levelIndex: number;
  level: CatsWarsLevel;
  state: CatsWarsState;
  readonly random: RandomFn;
  readonly bot: BotMemory;

  private progress: CatsWarsProgress;
  private readonly events: CatsWarsSessionEvents;
  private accumulator = 0;
  private tallied = false;
  private practice = false;

  constructor(events: CatsWarsSessionEvents = {}, deps: CatsWarsSessionDeps = {}) {
    this.events = events;
    this.random = deps.random ?? (() => Math.random());
    this.progress = loadProgress();
    this.levelIndex = this.progress.level;
    this.level = levelConfig(this.levelIndex);
    this.bot = newBotMemory();
    // createState() emits nothing: the scene's session field is not assigned yet.
    this.state = this.createState();
  }

  /* ------------------------------- getters ------------------------------- */

  get bestLevel(): number {
    return this.progress.bestLevel;
  }

  get wins(): number {
    return this.progress.wins;
  }

  get losses(): number {
    return this.progress.losses;
  }

  get endless(): boolean {
    return this.levelIndex > CAMPAIGN_LEVELS;
  }

  get over(): boolean {
    return this.state.phase === "over";
  }

  get myTurn(): boolean {
    return this.state.phase === "aim" && this.state.turnTeam === 0;
  }

  get botTurn(): boolean {
    return this.state.phase === "aim" && this.state.turnTeam === 1;
  }

  get canAct(): boolean {
    return this.state.phase === "aim" || this.state.phase === "resolve";
  }

  /** Ammo left for the current team and weapon (-1 = infinite). */
  get currentAmmo(): number {
    const ammo = ammoOf(this.state, this.state.turnTeam)[this.state.weapon];
    return ammo ?? 0;
  }

  private createState(): CatsWarsState {
    return createBattleState(this.level, this.random, { mode: "ai", bot: this.bot });
  }

  /* ------------------------------ campaign ------------------------------- */

  /** Loads a level and starts a fresh battle. Emits nothing. */
  load(index: number): void {
    this.levelIndex = clampLevel(index);
    this.level = levelConfig(this.levelIndex);
    this.state = this.createState();
    this.accumulator = 0;
    this.tallied = false;
    this.practice = false;
  }

  /** Loads any level for practice; results never change saved progress. */
  cheatGoTo(index: number): boolean {
    if (!this.goTo(index)) return false;
    this.practice = true;
    return true;
  }

  restart(): void {
    this.load(this.levelIndex);
    this.events.onHud?.();
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.load(1);
    this.events.onHud?.();
  }

  next(): void {
    this.load(this.levelIndex + 1);
    this.events.onHud?.();
  }

  previous(): void {
    this.load(this.levelIndex - 1);
    this.events.onHud?.();
  }

  goTo(index: number): boolean {
    if (!Number.isFinite(index) || index < 1 || index > MAX_LEVEL) return false;
    this.load(Math.floor(index));
    this.events.onHud?.();
    return true;
  }

  /* ------------------------------ simulation ----------------------------- */

  /** Advances the battle clock in fixed 1/60s steps. */
  advance(deltaMs: number): void {
    const ms = Math.max(0, Math.min(250, deltaMs));
    if (ms <= 0) return;
    this.accumulator += ms / 1000;
    while (this.accumulator >= DT) {
      this.accumulator -= DT;
      stepGame(this.state, { dt: DT, random: this.random, bot: this.bot });
      if (this.state.phase === "over") {
        this.accumulator = 0;
        break;
      }
    }
    if (this.state.phase === "over" && !this.tallied) this.finish();
  }

  /* -------------------------------- input -------------------------------- */

  setKeys(keys: Partial<Keys>): void {
    const current = this.state.keys[0] ?? emptyKeys();
    this.apply({
      type: "keys",
      l: keys.l ?? current.l,
      r: keys.r ?? current.r,
      u: keys.u ?? current.u,
      d: keys.d ?? current.d,
    });
  }

  jump(): void {
    this.apply({ type: "jump" });
  }

  startCharge(): void {
    this.apply({ type: "charge" });
  }

  releaseCharge(): void {
    this.apply({ type: "release" });
  }

  /** Drops a charge without firing (opening a dialog, pause, blur). */
  cancelCharge(): void {
    this.state.charging = false;
    this.state.power = 0;
  }

  setWeapon(index: number): void {
    this.apply({ type: "weapon", w: index });
  }

  /** Cycles to the next weapon that still has ammo (legacy Q/E behaviour). */
  cycleWeapon(delta: number): void {
    if (this.state.phase !== "aim") return;
    const ammo = ammoOf(this.state, this.state.turnTeam);
    let weapon = this.state.weapon;
    for (let i = 0; i < WEAPONS.length; i += 1) {
      weapon = (weapon + delta + WEAPONS.length) % WEAPONS.length;
      if ((ammo[weapon] ?? 0) !== 0) break;
    }
    this.setWeapon(weapon);
  }

  setAim(dir: number, angle: number): void {
    this.apply({ type: "aim", dir, a: angle });
  }

  setAirX(x: number): void {
    this.apply({ type: "airx", x });
  }

  /** Debug teleport used by the "Teleport" cheat on the next click. */
  teleportTo(x: number, y: number): void {
    const cat = this.state.cats[this.state.cur];
    if (!cat) return;
    cat.x = Math.max(10, Math.min(950, x));
    cat.y = y;
    cat.vx = 0;
    cat.vy = 0;
    cat.grounded = false;
    this.state.cheats.tp = false;
  }

  private apply(action: GameAction): void {
    applyAction(this.state, action, 0, this.random);
  }

  /* -------------------------------- cheats ------------------------------- */

  toggleCheat(key: BooleanCheatKey): boolean {
    this.state.cheats[key] = !this.state.cheats[key];
    if (key === "noWind" && this.state.cheats.noWind) this.state.wind = 0;
    this.events.onHud?.();
    return this.state.cheats[key];
  }

  /** God mode protects the player team when on. */
  toggleGod(): number {
    this.state.cheats.god = this.state.cheats.god >= 0 ? -1 : 0;
    this.events.onHud?.();
    return this.state.cheats.god;
  }

  cheatAction(action: CheatAction): void {
    const state = this.state;
    const team = state.mode === "ai" ? 0 : state.turnTeam;
    if (action === "heal") {
      for (const cat of state.cats) if (cat.team === team && cat.alive) cat.hp = cat.maxHp || 100;
    } else if (action === "ammo") {
      const ammo = ammoOf(state, team);
      for (let i = 0; i < ammo.length; i += 1) if ((ammo[i] ?? 0) >= 0) ammo[i] = 99;
    } else if (action === "crates") {
      for (let i = 0; i < 3; i += 1) spawnCrate(state, this.random);
    } else if (action === "skip") {
      if (state.phase === "aim") {
        state.charging = false;
        state.phase = "resolve";
        state.settle = 0;
      }
    } else if (action === "kill") {
      for (const cat of state.cats) {
        if (cat.team === team || !cat.alive) continue;
        cat.hp = 0;
        cat.alive = false;
      }
      if (state.phase === "aim") {
        state.phase = "resolve";
        state.settle = 0;
      }
    }
    this.events.onHud?.();
  }

  /* ------------------------------ lifecycle ------------------------------ */

  private finish(): void {
    if (this.tallied) return;
    this.tallied = true;
    const state = this.state;
    const won = state.winner === 0;
    const endless = this.endless;
    const reason =
      state.winner === 0
        ? "All enemy cats are down"
        : state.winner === 1
          ? state.mission && state.mission.turnsLeft <= 0
            ? "Turn target exhausted"
            : "Your team is down"
          : "Draw";

    if (!this.practice) {
      if (won) {
        this.progress.wins += 1;
        this.progress.bestLevel = Math.max(this.progress.bestLevel, this.levelIndex);
        this.progress.level = Math.max(this.progress.level, Math.min(MAX_LEVEL, this.levelIndex + 1));
      } else {
        this.progress.losses += 1;
      }
      saveProgress(this.progress);
    }

    this.events.onHud?.();
    this.events.onResult?.({
      level: this.levelIndex,
      name: this.level.name,
      won,
      reason,
      endless,
      campaignComplete: won && this.levelIndex === CAMPAIGN_LEVELS,
      bestLevel: this.progress.bestLevel,
      turnsLeft: state.mission ? Math.max(0, state.mission.turnsLeft) : 0,
    });
  }
}

/** Seeded RNG factory used by tests and by the scene to keep matches stable. */
export function seededRandom(seed: number): RandomFn {
  return mulberry32(seed >>> 0);
}

/** Number of living cats, handy for HUD text. */
export function aliveCount(state: CatsWarsState, team: number): number {
  return aliveCats(state, team).length;
}

/*
 * Ship Combat play session: solo campaign progress, wave lifecycle, cheats and
 * result reporting. Rules and the simulation live in logic.ts; the Phaser
 * scene renders this state and forwards input. No Phaser, no DOM.
 *
 * Progress uses the gamespace.v2 namespace; the legacy shipCombatCampaignV1
 * and shipCombatBest keys are intentionally ignored (progress reset).
 */
import {
  type CheatId,
  type Cheats,
  type InputState,
  type ShipKey,
  type SoloState,
  NO_INPUT,
  aimClamp,
  beginWave,
  clamp,
  createSoloState,
  doSpecial,
  fullPlayer,
  hurtFoe,
  stepWorld,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig, waveDefinition } from "./levels";

const STORAGE_KEY = "gamespace.v2.ship-combat";
const SCHEMA = 1;
export const STEP = 1 / 60;
export const MAX_LEVEL = 9999;

interface Progress {
  schema: number;
  /** Current campaign level. */
  level: number;
  /** Best solo score. */
  best: number;
  wins: number;
  losses: number;
}

export interface ShipResult {
  cleared: boolean;
  level: number;
  name: string;
  score: number;
  best: number;
  newBest: boolean;
  reason: string;
  campaignComplete: boolean;
  endless: boolean;
  cheated: boolean;
}

export interface ShipSessionEvents {
  onHud?: () => void;
  onResult?: (result: ShipResult) => void;
}

function clampLevel(value: number): number {
  const n = Math.floor(Number(value) || 1);
  return Math.min(MAX_LEVEL, Math.max(1, n));
}

function freshProgress(): Progress {
  return { schema: SCHEMA, level: 1, best: 0, wins: 0, losses: 0 };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null") as Partial<Progress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      level: clampLevel(Number(raw.level) || 1),
      best: Math.max(0, Math.floor(Number(raw.best) || 0)),
      wins: Math.max(0, Math.floor(Number(raw.wins) || 0)),
      losses: Math.max(0, Math.floor(Number(raw.losses) || 0)),
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: Progress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

export class ShipCombatSession {
  ship: ShipKey = "frigate";
  levelIndex: number;
  state: SoloState;

  private progress: Progress;
  private readonly events: ShipSessionEvents;
  private readonly random: () => number;
  private accumulator = 0;
  private reported = false;
  private practice = false;

  constructor(events: ShipSessionEvents = {}, random: () => number = Math.random) {
    this.events = events;
    this.random = random;
    this.progress = loadProgress();
    this.levelIndex = this.progress.level;
    // createSoloState() emits nothing: the scene's session field is not assigned yet.
    this.state = createSoloState("Captain");
    this.state.best = this.progress.best;
  }

  /* ------------------------------- getters ------------------------------- */

  get bestScore(): number {
    return this.progress.best;
  }

  get unlocked(): number {
    return this.progress.level;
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

  get levelName(): string {
    return this.state.levelName || levelConfig(this.levelIndex).name;
  }

  get cheats(): Cheats {
    return this.state.cheats;
  }

  /* ------------------------------ lifecycle ------------------------------ */

  /** Picks a hull in the lobby and keeps the HUD / sea preview in sync. */
  selectShip(key: ShipKey): void {
    this.ship = key;
    if (this.state.phase === "lobby") {
      const name = this.state.players[0]?.name ?? "Captain";
      this.state.players = [fullPlayer(key, name, 40)];
    }
    this.events.onHud?.();
  }

  /** Starts a run: resets cheats/score, loads the level and plays the intro. */
  start(ship: ShipKey, index: number = this.progress.level): void {
    this.ship = ship;
    this.levelIndex = clampLevel(index);
    this.reported = false;
    this.accumulator = 0;
    this.practice = false;
    const name = this.state.players[0]?.name ?? "Captain";
    this.state = createSoloState(name);
    this.state.best = this.progress.best;
    // beginWave() reads the hull from the existing player, so seed the chosen
    // ship before loading the wave instead of leaving the default frigate.
    this.state.players = [fullPlayer(ship, name, 40)];
    beginWave(this.state, this.levelIndex, waveDefinition(this.levelIndex, ship), this.random);
    this.events.onHud?.();
  }

  restart(): void {
    this.start(this.ship, this.levelIndex);
  }

  next(): void {
    this.start(this.ship, this.levelIndex + 1);
  }

  previous(): void {
    this.start(this.ship, this.levelIndex - 1);
  }

  load(index: number): boolean {
    if (!Number.isFinite(index) || index < 1 || index > MAX_LEVEL) return false;
    this.start(this.ship, Math.floor(index));
    this.practice = true;
    return true;
  }

  /** Wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.start(this.ship, 1);
  }

  /** Returns to the ship picker without touching saved progress. */
  toLobby(): void {
    const name = this.state.players[0]?.name ?? "Captain";
    this.state = createSoloState(name);
    this.state.best = this.progress.best;
    this.state.players = [fullPlayer(this.ship, name, 40)];
    this.reported = false;
    this.accumulator = 0;
    this.events.onHud?.();
  }

  /* -------------------------------- input -------------------------------- */

  /** Advances sailing/battle in fixed 1/60 s steps and reports the outcome once. */
  advance(dtReal: number, input: InputState): void {
    if (this.state.phase !== "sailing" && this.state.phase !== "battle") return;
    const dt = clamp(Number.isFinite(dtReal) ? dtReal : 0, 0, 0.1);
    if (dt <= 0) return;
    this.accumulator += dt;
    let steps = 0;
    while (this.accumulator >= STEP && steps < 8) {
      const state = stepWorld(this.state, input, STEP, this.random);
      this.accumulator -= STEP;
      steps += 1;
      if (state.phase === "cleared" || state.phase === "over") break;
    }
    if (steps >= 8) this.accumulator = 0;
    this.settle();
  }

  /** Pointer aim: clamped like the legacy mouse aim. */
  aimAt(angle: number): void {
    const p = this.state.players[0];
    if (!p || this.state.phase !== "battle" || p.dived) return;
    p.aim = aimClamp(angle);
  }

  special(): boolean {
    const used = doSpecial(this.state, 0);
    if (used) this.events.onHud?.();
    return used;
  }

  /* -------------------------------- cheats ------------------------------- */

  toggleCheat(id: CheatId): boolean {
    this.state.cheats[id] = !this.state.cheats[id];
    this.state.cheatUsed = true;
    this.events.onHud?.();
    return this.state.cheats[id];
  }

  cheatAction(op: "heal" | "skip"): void {
    const st = this.state;
    if (op === "heal") {
      const p = st.players[0];
      if (p) p.hp = p.maxHp;
      st.cheatUsed = true;
      this.events.onHud?.();
      return;
    }
    if (st.phase !== "battle") return;
    for (const foe of st.foes) if (!foe.dead) hurtFoe(st, foe, 9999, "depth");
    st.foes = st.foes.filter((foe) => !foe.dead);
    st.cheatUsed = true;
    // One silent step lets the battle settle into the cleared phase.
    stepWorld(st, NO_INPUT, STEP, this.random);
    this.events.onHud?.();
    this.settle();
  }

  /* ------------------------------ internals ------------------------------ */

  private settle(): void {
    if (this.reported) return;
    const st = this.state;
    if (st.phase !== "cleared" && st.phase !== "over") return;
    this.reported = true;
    const cleared = st.phase === "cleared";
    const previousBest = this.progress.best;
    const practice = this.practice;

    if (!practice) {
      if (!st.cheatUsed && st.score > this.progress.best) this.progress.best = st.score;
      if (cleared) {
        this.progress.wins += 1;
        this.progress.level = Math.max(this.progress.level, Math.min(MAX_LEVEL, this.levelIndex + 1));
      } else {
        this.progress.losses += 1;
      }
      saveProgress(this.progress);
    }

    st.best = this.progress.best;
    st.newBest = !practice && !st.cheatUsed && st.score > previousBest;
    this.events.onHud?.();
    this.events.onResult?.({
      cleared,
      level: this.levelIndex,
      name: st.levelName,
      score: st.score,
      best: this.progress.best,
      newBest: st.newBest,
      reason: st.reason,
      campaignComplete: cleared && this.levelIndex === CAMPAIGN_LEVELS,
      endless: this.endless,
      cheated: st.cheatUsed || practice,
    });
  }
}

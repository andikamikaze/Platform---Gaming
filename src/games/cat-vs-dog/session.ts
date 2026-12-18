/*
 * Cat vs Dog play session: campaign progress, duel lifecycle, wind/ability
 * bookkeeping, bot scheduling, flight animation clock and cheats. Rules and
 * physics live in logic.ts; the Phaser scene renders this state and forwards
 * input. No Phaser, no DOM.
 *
 * Progress uses the gamespace.v2 namespace; the legacy catVsDogCampaignV1
 * key is intentionally ignored (the migration resets progress).
 */
import {
  CHAR_OF,
  DEFAULT_AI,
  DT,
  NO_CHEATS,
  type Character,
  type CheatFlags,
  type DuelLevel,
  type DuelState,
  type RandomFn,
  type ShotSim,
  type Side,
  type WallGeom,
  applyAbility,
  autoAimAllowed,
  beginDuel,
  beginShot,
  clamp,
  freshDuelState,
  originOf,
  otherSide,
  pickSide,
  planShot,
  resolveShot,
  simulateShot,
  stepProjectile,
  targetText,
  terminalAt,
  throwVel,
  wallOf,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.cat-vs-dog";
const SCHEMA = 1;
export const MAX_LEVEL = CAMPAIGN_LEVELS + 9999;

export interface CatVsDogProgress {
  schema: number;
  /** Current campaign level. */
  level: number;
  /** Highest level cleared. */
  bestLevel: number;
  wins: number;
  losses: number;
}

export interface DuelResult {
  level: number;
  name: string;
  won: boolean;
  cleared: boolean;
  reason: string;
  hpLeft: number;
  throws: number;
  target: string;
  endless: boolean;
  campaignComplete: boolean;
  bestLevel: number;
  /** True when the level was jumped to from the cheat menu. */
  practice: boolean;
}

export interface CatVsDogEvents {
  onHud?: () => void;
  onResult?: (result: DuelResult) => void;
}

export interface CatVsDogDeps {
  random?: RandomFn;
}

export type CheatKey = keyof CheatFlags;

/** Animated projectile state, stepped with the same fixed DT as logic. */
export interface FlightView {
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
  from: Side;
  done: boolean;
}

export function clampLevel(value: number): number {
  const n = Math.floor(Number(value) || 1);
  return Math.min(MAX_LEVEL, Math.max(1, n));
}

function freshProgress(): CatVsDogProgress {
  return { schema: SCHEMA, level: 1, bestLevel: 0, wins: 0, losses: 0 };
}

function loadProgress(): CatVsDogProgress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null",
    ) as Partial<CatVsDogProgress> | null;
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

function saveProgress(progress: CatVsDogProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

export class CatVsDogSession {
  levelIndex: number;
  level: DuelLevel;
  wall: WallGeom;
  state: DuelState;
  readonly cheats: CheatFlags = { ...NO_CHEATS };
  aim = { angle: 45, power: 20 };
  angleLocked = false;
  powerHold = false;
  campaignResult: "clear" | "fail" | null = null;
  campaignReason = "";
  playerThrows = 0;
  flight: FlightView | null = null;
  readonly random: RandomFn;

  private progress: CatVsDogProgress;
  private readonly events: CatVsDogEvents;
  private powerPhase = 0;
  private botDelay = 0;
  private flightSim: ShotSim | null = null;
  private acc = 0;
  private tallied = false;
  private practice = false;

  constructor(events: CatVsDogEvents = {}, deps: CatVsDogDeps = {}) {
    this.events = events;
    this.random = deps.random ?? (() => Math.random());
    this.progress = loadProgress();
    this.levelIndex = this.progress.level;
    this.level = levelConfig(this.levelIndex);
    this.wall = wallOf(this.level);
    // createDuel() emits nothing: the scene's session field is not assigned yet.
    this.state = this.createDuel();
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

  get playerSide(): Side | null {
    return this.state.sideOf?.[0] ?? null;
  }

  get botSide(): Side | null {
    return this.state.sideOf?.[1] ?? null;
  }

  get myTurn(): boolean {
    const side = this.playerSide;
    return this.state.phase === "aim" && side !== null && this.state.turn === side;
  }

  get botTurn(): boolean {
    const side = this.botSide;
    return this.state.phase === "aim" && side !== null && this.state.turn === side;
  }

  get canAim(): boolean {
    return this.myTurn;
  }

  get hpLeft(): number {
    const side = this.playerSide;
    return side ? this.state.hp[side] : 0;
  }

  private createDuel(): DuelState {
    const char = this.level.loadout.char;
    if (char === "cat" || char === "dog") {
      const side = pickSide(char);
      return beginDuel(this.level, [side, otherSide(side)], this.level.setup.first, this.random);
    }
    return freshDuelState();
  }

  /* ------------------------------ campaign ------------------------------- */

  /** Loads a level and starts a fresh duel. Emits nothing. */
  load(index: number): void {
    this.levelIndex = clampLevel(index);
    this.level = levelConfig(this.levelIndex);
    this.wall = wallOf(this.level);
    this.state = this.createDuel();
    this.aim = { angle: 45, power: 20 };
    this.angleLocked = false;
    this.powerHold = false;
    this.powerPhase = 0;
    this.botDelay = 0;
    this.flight = null;
    this.flightSim = null;
    this.acc = 0;
    this.playerThrows = 0;
    this.campaignResult = null;
    this.campaignReason = "";
    this.tallied = false;
    this.practice = false;
  }

  /** Loads any level for practice; the duel never saves progress or stats. */
  cheatJump(index: number): void {
    this.load(index);
    this.practice = true;
  }

  restart(): void {
    this.load(this.levelIndex);
    this.events.onHud?.();
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    for (const key of Object.keys(this.cheats) as CheatKey[]) this.cheats[key] = false;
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

  /** Character pick for levels whose loadout leaves the choice open. */
  pick(char: Character): void {
    if (this.state.phase !== "pick") return;
    const side = pickSide(char);
    this.state = beginDuel(this.level, [side, otherSide(side)], this.level.setup.first, this.random);
    this.events.onHud?.();
  }

  /* ------------------------------ simulation ----------------------------- */

  /** Advances the power bar, the bot clock or the animated flight. */
  advance(deltaMs: number): void {
    const ms = Math.max(0, Math.min(100, deltaMs));
    if (ms <= 0) return;
    const dt = ms / 1000;

    if (this.state.phase === "fly" && this.flight && this.flightSim) {
      this.advanceFlight(dt);
      return;
    }
    if (this.state.phase !== "aim") return;

    if (this.botTurn) {
      if (this.botDelay <= 0) this.botDelay = this.thinkDelay();
      this.botDelay -= ms;
      if (this.botDelay <= 0) {
        this.botDelay = 0;
        this.botAct();
      }
      return;
    }

    if (!this.powerHold) {
      this.powerPhase += dt / 0.9;
      const phase = this.powerPhase % 2;
      this.aim.power = Math.round(20 + 80 * (phase < 1 ? phase : 2 - phase));
    }
  }

  private advanceFlight(dt: number): void {
    const flight = this.flight;
    if (!flight) return;
    this.acc += dt;
    const wind = this.state.shot?.wind ?? this.state.wind;
    while (this.acc >= DT && !flight.done) {
      this.acc -= DT;
      const next = stepProjectile(flight, DT, wind);
      flight.x = next.x;
      flight.y = next.y;
      flight.vx = next.vx;
      flight.vy = next.vy;
      flight.t += DT;
      if (terminalAt(flight, flight.t, flight.from, this.wall)) flight.done = true;
    }
    if (!flight.done) return;

    const sim = this.flightSim;
    this.flight = null;
    this.flightSim = null;
    this.acc = 0;
    if (!sim) return;
    this.state = resolveShot(this.state, sim, {
      level: this.level,
      cheats: this.cheats,
      rand: this.random,
    });
    this.events.onHud?.();
    if (this.state.phase === "over") this.finish();
    else this.botDelay = 0;
  }

  private thinkDelay(): number {
    const ai = this.level.ai ?? DEFAULT_AI;
    const min = Math.max(250, Number(ai.thinkMin) || 900);
    const max = Math.max(min, Number(ai.thinkMax) || 1500);
    return min + this.random() * (max - min);
  }

  private botAct(): void {
    const side = this.botSide;
    if (!side || !this.botTurn) return;
    const character = CHAR_OF[side];
    const ai = this.level.ai ?? DEFAULT_AI;
    const cap = this.state.maxHp[side];
    const wantsAbility =
      (character === "cat" && this.state.hp[side] <= cap * 0.6) ||
      (character === "dog" && !this.state.charged[side]);
    if (ai.ability !== false && this.state.cd[side] <= 0 && wantsAbility) {
      this.state = applyAbility(this.state, 1, {
        level: this.level,
        cheats: this.cheats,
        rand: this.random,
      });
      this.events.onHud?.();
      this.botDelay = 650;
      return;
    }
    const errA = this.cheats.botMiss ? 14 : Math.max(0, Number(ai.errA) || 0);
    const errP = this.cheats.botMiss ? 30 : Math.max(0, Number(ai.errP) || 0);
    const plan = planShot(side, this.state.wind, errA, errP, this.random, this.wall);
    this.startFlight(side, plan.angle, plan.power);
  }

  /* -------------------------------- input -------------------------------- */

  /** Mouse/touch aiming: angle follows the pointer until the angle is locked. */
  aimAt(x: number, y: number): void {
    const side = this.playerSide;
    if (!side || !this.canAim || this.angleLocked) return;
    const origin = originOf(side);
    const dir = side === "L" ? 1 : -1;
    let dx = (x - origin.x) * dir;
    const dy = origin.y - y;
    if (dx < 4) dx = 4;
    this.aim.angle = clamp(
      Math.round((Math.atan2(Math.max(0, dy), dx) * 180) / Math.PI),
      10,
      85,
    );
  }

  nudgeAngle(delta: number): void {
    if (!this.canAim) return;
    this.angleLocked = false;
    this.powerHold = false;
    this.aim.angle = clamp(this.aim.angle + delta, 10, 85);
  }

  nudgePower(delta: number): void {
    if (!this.canAim) return;
    this.powerHold = true;
    this.aim.power = clamp(this.aim.power + delta, 20, 100);
  }

  /** First tap locks the angle, the second throws with the live power. */
  tapAction(): void {
    if (!this.canAim) return;
    if (!this.angleLocked) {
      this.angleLocked = true;
      return;
    }
    this.throwNow();
  }

  throwNow(): void {
    const side = this.playerSide;
    if (!side || !this.canAim) return;
    this.startFlight(side, this.aim.angle, this.aim.power);
  }

  /** Planner-assisted aim: freezes angle and power on a guaranteed solution. */
  autoAim(): void {
    const side = this.playerSide;
    if (!side || !this.canAim || !autoAimAllowed(this.level)) return;
    const plan = planShot(side, this.state.wind, 0, 0, this.random, this.wall);
    this.aim.angle = plan.angle;
    this.aim.power = plan.power;
    this.angleLocked = true;
    this.powerHold = true;
  }

  useAbility(): void {
    if (!this.canAim) return;
    this.state = applyAbility(this.state, 0, {
      level: this.level,
      cheats: this.cheats,
      rand: this.random,
    });
    this.events.onHud?.();
  }

  private startFlight(side: Side, angle: number, power: number): void {
    const a = clamp(Math.round(angle), 10, 85);
    const p = clamp(Math.round(power), 20, 100);
    if (this.state.sideOf && side === this.state.sideOf[0]) this.playerThrows += 1;
    const sim = simulateShot(side, a, p, this.state.wind, this.wall);
    this.state = beginShot(this.state, side, a, p);
    const origin = originOf(side);
    const velocity = throwVel(a, p, side === "L" ? 1 : -1);
    this.flight = {
      x: origin.x,
      y: origin.y,
      vx: velocity.vx,
      vy: velocity.vy,
      t: 0,
      from: side,
      done: false,
    };
    this.flightSim = sim;
    this.acc = 0;
    this.angleLocked = false;
    this.powerHold = false;
    this.events.onHud?.();
  }

  /* ------------------------------ lifecycle ------------------------------ */

  private finish(): void {
    if (this.tallied) return;
    this.tallied = true;
    const state = this.state;
    const my = state.sideOf?.[0] ?? null;
    const won = my !== null && state.winner === my;
    const target = this.level.target;
    let cleared = won;
    let reason = won ? "Target reached" : "Lost the duel";
    if (won && my) {
      if (target.kind === "hp" && state.hp[my] < target.hp) {
        cleared = false;
        reason = `HP left ${state.hp[my]} < target ${target.hp}`;
      } else if (target.kind === "turns" && this.playerThrows > target.turns) {
        cleared = false;
        reason = `${this.playerThrows} throws > limit ${target.turns}`;
      }
    }
    this.campaignResult = cleared ? "clear" : "fail";
    this.campaignReason = reason;
    if (!this.practice) {
      if (won) this.progress.wins += 1;
      else this.progress.losses += 1;
      if (cleared) {
        this.progress.bestLevel = Math.max(this.progress.bestLevel, this.levelIndex);
        this.progress.level = Math.max(
          this.progress.level,
          Math.min(MAX_LEVEL, this.levelIndex + 1),
        );
      }
      saveProgress(this.progress);
    }
    this.events.onHud?.();
    this.events.onResult?.({
      level: this.levelIndex,
      name: this.level.name,
      won,
      cleared,
      reason,
      hpLeft: my ? state.hp[my] : 0,
      throws: this.playerThrows,
      target: targetText(target),
      endless: this.endless,
      campaignComplete: cleared && this.levelIndex === CAMPAIGN_LEVELS,
      bestLevel: this.progress.bestLevel,
      practice: this.practice,
    });
  }

  /* -------------------------------- cheats ------------------------------- */

  toggleCheat(key: CheatKey): boolean {
    this.cheats[key] = !this.cheats[key];
    this.events.onHud?.();
    return this.cheats[key];
  }
}

/*
 * Soccer play session: campaign progress, match lifecycle, cheats and
 * hint state. Rules/physics/bot AI live in logic.ts; the scene renders this
 * state and forwards input.
 *
 * Progress uses the gamespace.v2 namespace; the legacy miniSoccerProgress_v2
 * key is intentionally ignored (the migration resets progress).
 */
import {
  type CheatFlags,
  type HumanInput,
  type MatchState,
  type SoccerEvent,
  type SoccerLevel,
  clamp,
  createMatch,
  drainEvents,
  mulberry32,
  setMessage,
  simulate,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";
import type { MiniSoccerOnline } from "./online";

const STORAGE_KEY = "gamespace.v2.soccer";
const SCHEMA = 1;
const STEP = 1 / 60;
const MAX_LEVEL = CAMPAIGN_LEVELS + 9999;

export type CheatKey = keyof CheatFlags;

export const CHEAT_LIST: ReadonlyArray<readonly [CheatKey, string]> = [
  ["speed", "Lari cepat"],
  ["power", "Tendangan super"],
  ["magnet", "Magnet bola"],
  ["tame", "Bola jinak"],
  ["freeze", "Bekukan lawan"],
  ["biggoal", "Gawang lebar"],
  ["notime", "Bekukan waktu"],
  ["noclip", "Tembus rintangan"],
];

export interface SoccerProgress {
  schema: number;
  /** Current campaign level (resumes at the next unplayed level after a win). */
  level: number;
  /** Best level reached. */
  bestLevel: number;
  wins: number;
  losses: number;
}

export type SoccerResultPhase = "clear" | "fail" | "end";

export interface SoccerMatchResult {
  level: number;
  target: number;
  won: boolean;
  phase: SoccerResultPhase;
  score: [number, number];
  best: boolean;
  campaignComplete: boolean;
  endless: boolean;
  friendly: boolean;
}

export interface SoccerSessionEvents {
  onMatchEnd?: (result: SoccerMatchResult) => void;
  onHud?: () => void;
}

export interface SoccerSessionDeps {
  random?: () => number;
}

function clampLevel(value: number): number {
  const n = Math.floor(Number(value) || 1);
  return Math.min(MAX_LEVEL, Math.max(1, n));
}

function freshProgress(): SoccerProgress {
  return { schema: SCHEMA, level: 1, bestLevel: 1, wins: 0, losses: 0 };
}

function loadProgress(): SoccerProgress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null",
    ) as Partial<SoccerProgress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      level: clampLevel(Number(raw.level) || 1),
      bestLevel: clampLevel(Number(raw.bestLevel) || 1),
      wins: Math.max(0, Math.floor(Number(raw.wins) || 0)),
      losses: Math.max(0, Math.floor(Number(raw.losses) || 0)),
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: SoccerProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

export class MiniSoccerSession {
  levelIndex: number;
  level: SoccerLevel;
  state: MatchState;
  hintOn = false;
  mode: "level" | "match" = "level";
  online: MiniSoccerOnline | null = null;
  readonly cheats: Record<CheatKey, boolean> = {
    speed: false,
    power: false,
    magnet: false,
    tame: false,
    freeze: false,
    biggoal: false,
    notime: false,
    noclip: false,
  };

  private progress: SoccerProgress;
  private readonly events: SoccerSessionEvents;
  private readonly random: () => number;
  private accumulator = 0;
  private tallied = false;
  private practice = false;
  private pendingEdges = { rel: false, sl: false, pa: false, sw: false };

  constructor(events: SoccerSessionEvents = {}, deps: SoccerSessionDeps = {}) {
    this.events = events;
    this.random = deps.random ?? Math.random;
    this.progress = loadProgress();
    this.levelIndex = this.progress.level;
    this.level = levelConfig(this.levelIndex);
    // Emits nothing: the scene's session field is not assigned yet.
    this.state = this.createState();
  }

  /* ------------------------------- getters ------------------------------- */

  get bestLevel(): number {
    return this.progress.bestLevel;
  }

  get record(): { wins: number; losses: number } {
    return { wins: this.progress.wins, losses: this.progress.losses };
  }

  get endless(): boolean {
    return this.mode === "level" && this.levelIndex > CAMPAIGN_LEVELS;
  }

  get canNavigate(): boolean {
    return this.levelIndex < MAX_LEVEL;
  }

  get onlineMode(): boolean {
    return this.online !== null;
  }

  setOnline(online: MiniSoccerOnline): void {
    this.online = online;
    this.mode = "match";
    this.events.onHud?.();
  }

  /** Online: adopts the authoritative match data from a host snapshot. */
  applyOnlineState(match: Omit<MatchState, "random">): void {
    this.state = { ...match, random: mulberry32(0) };
    this.mode = "match";
    this.events.onHud?.();
  }

  /* ------------------------------ campaign ------------------------------- */

  /** Loads a level and starts a fresh match. Emits nothing. */
  load(index: number): void {
    this.mode = "level";
    this.levelIndex = clampLevel(index);
    this.level = levelConfig(this.levelIndex);
    this.state = this.createState();
    this.accumulator = 0;
    this.tallied = false;
    this.practice = false;
    this.clearEdges();
  }

  restart(): void {
    if (this.mode === "match") {
      this.startFriendly();
      return;
    }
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

  goTo(index: number): boolean {
    if (index < 1 || index > MAX_LEVEL) return false;
    this.load(index);
    this.events.onHud?.();
    return true;
  }

  /** Loads any level for practice; results never change saved progress. */
  cheatGoTo(index: number): boolean {
    if (!this.goTo(index)) return false;
    this.practice = true;
    return true;
  }

  /** Free-play match against the bot, like the legacy "Vs Bot" tab. */
  startFriendly(): void {
    this.mode = "match";
    this.state = createMatch({ type: "match", size: 3, diff: "normal", dur: 90, random: this.random });
    this.accumulator = 0;
    this.tallied = false;
    this.clearEdges();
    this.events.onHud?.();
  }

  resumeCampaign(): void {
    this.load(this.levelIndex);
    this.events.onHud?.();
  }

  private createState(): MatchState {
    return createMatch({ level: this.level, random: this.random });
  }

  private commitWin(): void {
    const next = clampLevel(this.levelIndex + 1);
    this.progress.wins += 1;
    this.progress.level = Math.max(this.progress.level, next);
    this.progress.bestLevel = Math.max(this.progress.bestLevel, next);
    saveProgress(this.progress);
  }

  private commitLoss(): void {
    this.progress.losses += 1;
    saveProgress(this.progress);
  }

  /* -------------------------------- input -------------------------------- */

  /** Advances the fixed-step simulation with the local player's input. */
  advance(dtReal: number, input: HumanInput): void {
    if (this.tallied) return;
    const dt = clamp(dtReal, 0, 0.1);
    if (dt <= 0) return;
    this.pendingEdges.rel = this.pendingEdges.rel || input.rel;
    this.pendingEdges.sl = this.pendingEdges.sl || input.sl;
    this.pendingEdges.pa = this.pendingEdges.pa || input.pa;
    this.pendingEdges.sw = this.pendingEdges.sw || input.sw;
    const merged: HumanInput = {
      ...input,
      rel: this.pendingEdges.rel,
      sl: this.pendingEdges.sl,
      pa: this.pendingEdges.pa,
      sw: this.pendingEdges.sw,
    };
    this.accumulator += dt;
    let steps = 0;
    while (this.accumulator >= STEP && steps < 8) {
      const seat = { team: 0 as const, slot: this.state.ctrl, inp: merged };
      simulate(this.state, STEP, [seat], this.cheats);
      merged.rel = false;
      merged.sl = false;
      merged.pa = false;
      merged.sw = false;
      this.accumulator -= STEP;
      steps += 1;
    }
    if (steps >= 8) this.accumulator = 0;
    if (steps > 0) this.clearEdges();
    this.maybeFinish();
  }

  private clearEdges(): void {
    this.pendingEdges = { rel: false, sl: false, pa: false, sw: false };
  }

  /** Queued render/audio events for the scene. */
  takeEvents(): SoccerEvent[] {
    return drainEvents(this.state);
  }

  toggleHint(): boolean {
    this.hintOn = !this.hintOn;
    this.events.onHud?.();
    return this.hintOn;
  }

  /* -------------------------------- cheats ------------------------------- */

  cheatEnabled(key: CheatKey): boolean {
    return this.cheats[key];
  }

  toggleCheat(key: CheatKey): boolean {
    this.cheats[key] = !this.cheats[key];
    if (key === "biggoal") this.state.mouthHalf = this.cheats.biggoal ? 96 : 52;
    this.events.onHud?.();
    return this.cheats[key];
  }

  resetCheats(): void {
    for (const key of Object.keys(this.cheats) as CheatKey[]) this.cheats[key] = false;
    this.state.mouthHalf = 52;
    this.events.onHud?.();
  }

  cheatGoal(): void {
    const st = this.state;
    if (!["play", "kickoff", "goal"].includes(st.phase)) return;
    st.score[0] += 1;
    setMessage(st, "GOL! (CHEAT)", "blue", 1.2);
    if (st.type === "level" && st.score[0] >= (st.level?.target ?? 0)) st.phase = "clear";
    this.events.onHud?.();
    this.maybeFinish();
  }

  cheatClear(): void {
    if (this.state.type !== "level") return;
    if (!["play", "kickoff", "goal", "toss"].includes(this.state.phase)) return;
    this.state.phase = "clear";
    this.maybeFinish();
  }

  /* ------------------------------ lifecycle ------------------------------ */

  private maybeFinish(): void {
    if (this.tallied) return;
    const st = this.state;
    const phase: SoccerResultPhase | null =
      st.phase === "clear" ? "clear" : st.phase === "fail" ? "fail" : st.phase === "end" ? "end" : null;
    if (!phase) return;
    this.tallied = true;
    const friendly = this.mode === "match";
    const won =
      phase === "clear" ? true : phase === "end" ? st.score[0] > st.score[1] : false;
    const previousBest = this.progress.bestLevel;
    if (!friendly && !this.practice) {
      if (phase === "clear") this.commitWin();
      else if (phase === "fail") this.commitLoss();
    }
    const result: SoccerMatchResult = {
      level: this.levelIndex,
      target: st.level?.target ?? 0,
      won,
      phase,
      score: [st.score[0], st.score[1]],
      best: !friendly && !this.practice && phase === "clear" && this.progress.bestLevel > previousBest,
      campaignComplete:
        !friendly && !this.practice && phase === "clear" && this.levelIndex >= CAMPAIGN_LEVELS,
      endless: this.endless,
      friendly,
    };
    this.events.onHud?.();
    this.events.onMatchEnd?.(result);
  }
}

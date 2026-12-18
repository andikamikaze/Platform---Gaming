/*
 * Pong play session: match flow, scoring, campaign progress, cheats and
 * hint. Rules and physics live in logic.ts; the scene only renders this
 * state and forwards input. No Phaser, no DOM.
 *
 * Progress uses the gamespace.v2 namespace; the legacy pongCampaignV2 key
 * is intentionally ignored (the migration resets progress).
 */
import {
  ABILITIES,
  type PongCheats,
  type PongInput,
  type PongLevel,
  type PongState,
  type Seat,
  WIN_SCORE,
  beginServe,
  clamp,
  clampLevel,
  freshCheats,
  initialState,
  stepGame,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";
import type { PongOnline } from "./online";

const STORAGE_KEY = "gamespace.v2.pong";
const SCHEMA = 1;
const MAX_LEVEL = CAMPAIGN_LEVELS + 9999;

export type CheatKey = keyof PongCheats;

export const CHEAT_LIST: ReadonlyArray<readonly [CheatKey, string]> = [
  ["autopilot", "Auto-play (perfect paddle)"],
  ["slowmo", "Slow motion ball"],
  ["giant", "Giant paddle"],
  ["tiny", "Tiny enemy paddle"],
  ["freeze", "Freeze enemy"],
];

interface PongProgress {
  schema: number;
  level: number;
  best: number;
}

export interface PongResult {
  level: number;
  name: string;
  won: boolean;
  winner: Seat;
  score: [number, number];
  target: number;
  best: boolean;
  campaignComplete: boolean;
  endless: boolean;
  cheated: boolean;
}

export interface PongEvents {
  onHud?: () => void;
  onResult?: (result: PongResult) => void;
  onToast?: (message: string) => void;
}

export interface PongDeps {
  random?: () => number;
}

function freshProgress(): PongProgress {
  return { schema: SCHEMA, level: 1, best: 1 };
}

function loadProgress(): PongProgress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null",
    ) as Partial<PongProgress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      level: clampLevel(Number(raw.level) || 1),
      best: Math.max(1, clampLevel(Number(raw.best) || 1)),
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: PongProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

export class PongSession {
  levelIndex = 1;
  level: PongLevel = levelConfig(1);
  state: PongState;
  cheats: PongCheats = freshCheats();
  hintOn = false;
  online: PongOnline | null = null;

  private progress: PongProgress;
  private readonly events: PongEvents;
  private readonly random: () => number;

  constructor(events: PongEvents = {}, deps: PongDeps = {}) {
    this.events = events;
    this.random = deps.random ?? (() => Math.random());
    this.progress = loadProgress();
    this.levelIndex = this.progress.level;
    this.level = levelConfig(this.levelIndex);
    this.state = this.createState(this.level);
    // load()/createState() emit nothing: the scene's session field is not
    // assigned yet when this constructor runs.
  }

  /* ------------------------------- getters ------------------------------- */

  get best(): number {
    return this.progress.best;
  }

  get endless(): boolean {
    return this.levelIndex > CAMPAIGN_LEVELS;
  }

  get scoreMe(): number {
    return this.state.score[0];
  }

  get scoreOpp(): number {
    return this.state.score[1];
  }

  get target(): number {
    return this.level.target > 0 ? this.level.target : WIN_SCORE;
  }

  get over(): boolean {
    return this.state.phase === "over";
  }

  get cheated(): boolean {
    return this.state.cheated;
  }

  get canNavigate(): boolean {
    return this.levelIndex < MAX_LEVEL;
  }

  get onlineMode(): boolean {
    return this.online !== null;
  }

  get onlineSeat(): Seat {
    return this.online?.seat ?? 0;
  }

  setOnline(online: PongOnline): void {
    this.online = online;
    this.events.onHud?.();
  }

  /** Guest: adopts the host snapshot. */
  applyOnlineState(state: PongState): void {
    this.state = state;
    this.level = state.level;
    this.events.onHud?.();
  }

  /* ------------------------------ campaign ------------------------------- */

  /** Loads a level and starts a fresh match. Emits nothing. */
  load(index: number): void {
    this.levelIndex = clampLevel(index);
    this.level = levelConfig(this.levelIndex);
    this.state = this.createState(this.level);
    this.hintOn = false;
  }

  restart(): void {
    this.load(this.levelIndex);
    this.events.onHud?.();
  }

  next(): void {
    this.load(this.levelIndex + 1);
    this.events.onHud?.();
  }

  previous(): void {
    if (this.levelIndex <= 1) return;
    this.load(this.levelIndex - 1);
    this.events.onHud?.();
  }

  goTo(index: number): boolean {
    if (!Number.isInteger(index) || index < 1 || index > MAX_LEVEL) return false;
    this.load(index);
    this.events.onHud?.();
    return true;
  }

  /** Loads any level for practice; the run never saves progress or bests. */
  cheatJump(index: number): void {
    this.load(index);
    this.state.cheated = true;
  }

  /** Wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    if (this.online) return;
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.cheats = freshCheats();
    this.load(1);
    this.events.onHud?.();
  }

  /* ------------------------------ simulation ----------------------------- */

  /** Advances the match clock. Called once per frame by the scene. */
  advance(dt: number, input: PongInput, foeInput?: PongInput): void {
    const step = clamp(dt, 0, 0.05);
    if (step <= 0 || this.state.phase === "over") return;
    const events = stepGame(this.state, step, input, this.cheats, this.random, foeInput);
    if (events.pickup) {
      const def = ABILITIES[events.pickup.type];
      this.events.onToast?.(
        `${def.icon} ${events.pickup.by === 0 ? "You" : "AI"}: ${def.label}`,
      );
    }
    if (events.shieldSave !== null) {
      this.events.onToast?.(
        `${ABILITIES.shield.icon} ${events.shieldSave === 0 ? "You" : "AI"} shield save!`,
      );
    }
    if (events.scored !== null) this.scorePoint(events.scored);
  }

  private createState(level: PongLevel): PongState {
    const state = initialState(level);
    const server: Seat = this.random() < 0.5 ? 0 : 1;
    beginServe(state, server, this.random);
    state.cheated = this.anyCheat();
    return state;
  }

  private scorePoint(pi: Seat): void {
    const state = this.state;
    state.score[pi] += 1;
    const target = state.level.target > 0 ? state.level.target : WIN_SCORE;
    this.events.onToast?.(`${pi === 0 ? "You" : "AI"} scores!`);

    if (state.score[pi] >= target) {
      state.phase = "over";
      state.winner = pi;
      const won = pi === 0;
      let best = false;
      if (won && !state.cheated) {
        const next = clampLevel(this.levelIndex + 1);
        state.nextLevel = next;
        state.cleared = true;
        if (next > this.progress.best) {
          this.progress.best = next;
          best = true;
        }
        this.progress.level = Math.max(this.progress.level, next);
        saveProgress(this.progress);
      } else {
        state.nextLevel = this.levelIndex;
        state.cleared = false;
      }
      this.events.onHud?.();
      this.events.onResult?.({
        level: this.levelIndex,
        name: this.level.name,
        won,
        winner: pi,
        score: [state.score[0], state.score[1]],
        target,
        best,
        campaignComplete: won && this.levelIndex >= CAMPAIGN_LEVELS,
        endless: this.endless,
        cheated: state.cheated,
      });
      return;
    }
    beginServe(state, pi, this.random);
    this.events.onHud?.();
  }

  /* -------------------------------- cheats ------------------------------- */

  toggleCheat(key: CheatKey): boolean {
    this.cheats[key] = !this.cheats[key];
    this.state.cheated = true;
    this.events.onHud?.();
    return this.cheats[key];
  }

  cheatPoint(): void {
    if (this.state.phase !== "serve" && this.state.phase !== "play") {
      this.events.onToast?.("Start a match first");
      return;
    }
    this.state.cheated = true;
    this.scorePoint(0);
  }

  cheatWin(): void {
    if (this.state.phase !== "serve" && this.state.phase !== "play") {
      this.events.onToast?.("Start a match first");
      return;
    }
    const state = this.state;
    state.cheated = true;
    state.score[0] = this.target;
    state.phase = "over";
    state.winner = 0;
    state.cleared = false;
    state.nextLevel = this.levelIndex;
    this.events.onHud?.();
    this.events.onResult?.({
      level: this.levelIndex,
      name: this.level.name,
      won: true,
      winner: 0,
      score: [state.score[0], state.score[1]],
      target: this.target,
      best: false,
      campaignComplete: false,
      endless: this.endless,
      cheated: true,
    });
  }

  private anyCheat(): boolean {
    return (Object.keys(this.cheats) as CheatKey[]).some((key) => this.cheats[key]);
  }

  /* -------------------------------- hint --------------------------------- */

  toggleHint(): boolean {
    this.hintOn = !this.hintOn;
    this.events.onHud?.();
    return this.hintOn;
  }
}

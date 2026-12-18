/*
 * Domino session: campaign + free play state, bot turns, cheats, 2-player
 * pass-and-play handoff and saved progress. Rules/AI live in logic.ts.
 * Progress uses the gamespace.v2 namespace; legacy domino* keys are ignored.
 */
import {
  type DominoAi,
  type DominoMode,
  type DominoMove,
  type DominoObjective,
  type DominoRound,
  type RandomFn,
  type Seat,
  type Side,
  TARGET,
  bestMove,
  dealRound,
  drawAuto,
  finishOnTarget,
  finishRound,
  objectiveMet,
  otherSeat,
  passTurn,
  pickBotMove,
  placeTile,
  playable,
} from "./logic";
import { type DominoLevel, levelConfig, levelLabel } from "./levels";
import type { DominoOnlineBridge, OnlineDominoAction } from "./online";

const STORAGE_KEY = "gamespace.v2.domino";
const SCHEMA = 1;

export const MODE_NAMES: Record<DominoMode, string> = {
  draw: "Draw",
  block: "Block",
  fives: "All Fives",
};

export interface DominoRecord {
  wins: number;
  losses: number;
  draws: number;
}

export interface DominoResult {
  level: number;
  name: string;
  mode: DominoMode;
  endless: boolean;
  campaign: boolean;
  objective: DominoObjective;
  /** Objective met (campaign) or seat 0 won (free play). */
  met: boolean;
  winner: Seat | null;
  tie: boolean;
  roundPoints: [number, number];
  score: [number, number];
  margin: number;
  /** A new best value was stored for this level. */
  best: boolean;
  cheated: boolean;
  /** All Fives free play reached the 100-point target. */
  matchOver: boolean;
}

export interface DominoEvents {
  onHud?: () => void;
  onRoundEnd?: (result: DominoResult) => void;
}

interface Progress {
  schema: number;
  unlocked: number;
  bestLevel: number;
  best: Record<string, number>;
  record: DominoRecord;
}

export type SessionMode = "campaign" | "free";

export class DominoSession {
  levelIndex = 1;
  level: DominoLevel = levelConfig(1);
  state!: DominoRound;
  mode: SessionMode = "campaign";
  freeMode: DominoMode = "draw";
  twoPlayer = false;
  /** Seat whose hand the scene may show (2P pass-and-play). */
  viewer: Seat = 0;
  /** True while the pass-device shield should cover the next hand. */
  handoffPending = false;
  cheats = { reveal: false, peek: false, hint: false };
  assisted = false;
  lastResult: DominoResult | null = null;
  aiDifficulty: DominoAi = "normal";
  online: DominoOnlineBridge | null = null;

  private onlineEndedRound = 0;
  private progress: Progress;
  private history: DominoRound[] = [];
  private practice = false;
  private readonly events: DominoEvents;
  private readonly random: RandomFn;

  constructor(events: DominoEvents = {}, random: RandomFn = Math.random) {
    this.events = events;
    this.random = random;
    this.progress = loadProgress();
    // Silent setup: the scene is not assigned yet, so no HUD/round events.
    this.startLevel(this.progress.unlocked);
  }

  /* ------------------------------- read state ------------------------------ */

  get mySeat(): Seat {
    if (this.online) return this.online.seat;
    return this.twoPlayer ? this.viewer : 0;
  }

  get onlineMode(): boolean {
    return this.online !== null;
  }

  get onlineSeat(): Seat {
    return this.online?.seat ?? 0;
  }

  setOnline(bridge: DominoOnlineBridge): void {
    this.online = bridge;
    this.twoPlayer = false;
    this.handoffPending = false;
    this.events.onHud?.();
  }

  /** Host deals the first (or next) online round. */
  startOnlineRound(): void {
    if (!this.online?.isHost) return;
    this.mode = "free";
    this.freeMode = "draw";
    this.state = dealRound("draw", {
      random: this.random,
      turn: "random",
      ai: "normal",
      round: this.state.round + 1,
      score: this.state.score,
    });
    this.resetRoundState();
    this.online.publish(this.state);
    this.events.onHud?.();
  }

  /** Host applies a player's intent, then publishes the next table. */
  applyOnlineAction(action: OnlineDominoAction, seat: Seat): void {
    if (!this.online?.isHost) return;
    if (action.type === "rematch") {
      if (this.state.over) this.startOnlineRound();
      return;
    }
    if (this.state.over || this.state.turn !== seat) return;

    if (action.type === "play") {
      const placed = placeTile(this.state, seat, action.tileIdx, action.side);
      if (!placed.state) return;
      this.state = placed.state;
      if (!this.state.hands[seat].length) {
        this.state = finishRound(this.state, seat, "domino");
      } else if (this.state.mode === "fives" && this.state.score[seat] >= TARGET) {
        this.state = finishOnTarget(this.state, seat, placed.gained);
      }
      this.afterOnlineAction();
      return;
    }
    if (action.type === "draw") {
      const result = drawAuto(this.state, seat);
      this.state = result.stuck
        ? { ...passTurn(result.state), last: { by: seat, kind: "drawpass", drew: result.drew } }
        : result.state;
      this.afterOnlineAction();
      return;
    }
    this.state = passTurn(this.state);
    this.afterOnlineAction();
  }

  /** Guest applies the public table (own hand already merged by the controller). */
  applyPublishedRound(round: DominoRound): void {
    this.state = round;
    if (round.over) this.endOnlineRound();
    this.events.onHud?.();
  }

  private afterOnlineAction(): void {
    this.online?.publish(this.state);
    if (this.state.over) this.endOnlineRound();
    this.events.onHud?.();
  }

  private endOnlineRound(): void {
    if (this.onlineEndedRound === this.state.round) return;
    this.onlineEndedRound = this.state.round;
    const seat = this.onlineSeat;
    const winner = this.state.winner;
    const end = this.state.endInfo;
    this.events.onRoundEnd?.({
      level: 0,
      name: `Room ${this.online?.code ?? ""}`,
      mode: this.state.mode,
      endless: false,
      campaign: false,
      objective: { type: "win" },
      met: winner === seat,
      winner,
      tie: winner === null,
      roundPoints: this.state.roundPoints,
      score: this.state.score,
      margin: end ? end.pips[otherSeat(seat)] - end.pips[seat] : 0,
      best: false,
      cheated: false,
      matchOver: this.matchOver,
    });
  }

  get hand(): DominoRound["hands"][number] {
    return this.state.hands[this.mySeat];
  }

  get opponentHand(): DominoRound["hands"][number] {
    return this.state.hands[otherSeat(this.mySeat)];
  }

  get over(): boolean {
    return this.state.over;
  }

  get turnIsHuman(): boolean {
    if (this.online) return !this.state.over && this.state.turn === this.online.seat;
    if (this.state.over || this.handoffPending) return false;
    return this.twoPlayer ? this.state.turn === this.viewer : this.state.turn === 0;
  }

  get needsAi(): boolean {
    if (this.online) return false;
    return !this.twoPlayer && !this.state.over && this.state.turn === 1;
  }

  get canDraw(): boolean {
    return (
      this.turnIsHuman &&
      playable(this.state, this.mySeat).length === 0 &&
      this.state.mode === "draw" &&
      this.state.boneyard.length > 0
    );
  }

  get canPass(): boolean {
    return (
      this.turnIsHuman &&
      playable(this.state, this.mySeat).length === 0 &&
      (this.state.mode !== "draw" || this.state.boneyard.length === 0)
    );
  }

  get canUndo(): boolean {
    return this.history.length > 0;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get record(): DominoRecord {
    return { ...this.progress.record };
  }

  get bestLevel(): number {
    return this.progress.bestLevel;
  }

  /** Best stored value for the current campaign level, if any. */
  get bestValue(): number | null {
    if (this.mode !== "campaign") return null;
    return this.progress.best[String(this.levelIndex)] ?? null;
  }

  get bestLabel(): string {
    if (this.online) return `Room ${this.online.code}`;
    const best = this.bestValue;
    return best === null ? "\u2014" : String(best);
  }

  get levelChip(): string {
    if (this.online) return "Online";
    return this.mode === "campaign" ? levelLabel(this.levelIndex) : "Free";
  }

  get modeName(): string {
    return MODE_NAMES[this.state.mode];
  }

  get matchOver(): boolean {
    return this.state.mode === "fives" && (this.state.score[0] >= TARGET || this.state.score[1] >= TARGET);
  }

  get objectiveLabel(): string {
    if (this.online) return "Win the round";
    if (this.mode !== "campaign") return "Win the round";
    const objective = this.level.objective;
    if (objective.type === "win_margin") return `Win by ${objective.margin}+ pips`;
    if (objective.type === "score_round") return `Score ${objective.points}+ this round`;
    return "Win the round";
  }

  legalMoves(): DominoMove[] {
    return this.turnIsHuman ? playable(this.state, this.mySeat) : [];
  }

  legalTileIndexes(): number[] {
    return [...new Set(this.legalMoves().map((move) => move.tileIdx))];
  }

  legalSides(tileIdx: number): Side[] {
    return this.legalMoves()
      .filter((move) => move.tileIdx === tileIdx)
      .map((move) => move.side);
  }

  hintMove(): DominoMove | null {
    if (!this.turnIsHuman) return null;
    return bestMove(this.state, this.mySeat);
  }

  /* -------------------------------- lifecycle ------------------------------ */

  /** Loads a campaign level silently; the caller refreshes the view. */
  startLevel(index: number): void {
    if (this.online) return;
    this.mode = "campaign";
    this.twoPlayer = false;
    this.viewer = 0;
    this.handoffPending = false;
    this.levelIndex = Math.max(1, Math.floor(index) || 1);
    this.level = levelConfig(this.levelIndex);
    this.aiDifficulty = this.level.ai;
    this.state = dealRound(this.level.mode, {
      seed: this.level.seed,
      turn: this.level.turn,
      ai: this.level.ai,
    });
    this.resetRoundState();
  }

  /** Loads any campaign level for practice; results never change saved progress. */
  cheatJump(index: number): void {
    if (this.online) return;
    this.startLevel(index);
    this.practice = true;
  }

  /** Starts a free-play round (Draw / Block / All Fives) with a random deal. */
  startFreePlay(mode: DominoMode, twoPlayer = this.twoPlayer): void {
    if (this.online) return;
    this.mode = "free";
    this.freeMode = mode;
    this.twoPlayer = twoPlayer;
    this.level = {
      name: `${MODE_NAMES[mode]} Free Play`,
      mode,
      ai: "normal",
      seed: Math.floor(this.random() * 0x7fffffff) || 1,
      turn: this.random() < 0.5 ? 0 : 1,
      objective: { type: "win" },
    };
    this.aiDifficulty = "normal";
    this.state = dealRound(mode, {
      random: this.random,
      turn: this.level.turn,
      ai: "normal",
    });
    this.resetRoundState();
    if (twoPlayer) {
      this.viewer = this.state.turn;
      this.handoffPending = true;
    }
  }

  restart(): void {
    if (this.online) {
      if (this.state.over) this.online.send({ type: "rematch" });
      return;
    }
    if (this.mode === "campaign") this.startLevel(this.levelIndex);
    else this.startFreePlay(this.freeMode);
    this.events.onHud?.();
  }

  /** Wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    if (this.online) return;
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.startLevel(1);
    this.events.onHud?.();
  }

  next(): void {
    if (this.online) return;
    this.startLevel(this.levelIndex + 1);
    this.events.onHud?.();
  }

  /** All Fives free play: deal the next round and keep the running score. */
  nextRound(): void {
    if (this.online) return;
    if (!this.state.over || this.mode !== "free" || this.state.mode !== "fives") return;
    this.state = dealRound("fives", {
      random: this.random,
      turn: "random",
      ai: "normal",
      round: this.state.round + 1,
      score: this.state.score,
    });
    this.resetRoundState();
    if (this.twoPlayer) {
      this.viewer = this.state.turn;
      this.handoffPending = true;
    }
    this.events.onHud?.();
  }

  setTwoPlayer(on: boolean): void {
    if (this.online) return;
    if (on === this.twoPlayer && this.mode === "free") return;
    this.startFreePlay(this.freeMode, on);
    this.events.onHud?.();
  }

  /** 2P: the next player tapped Ready on the pass-device shield. */
  confirmHandoff(): void {
    this.handoffPending = false;
    this.events.onHud?.();
  }

  /* -------------------------------- gameplay ------------------------------- */

  playTile(tileIdx: number, side: Side): boolean {
    if (!this.turnIsHuman) return false;
    if (this.online) {
      this.online.send({ type: "play", tileIdx, side });
      return true;
    }
    const seat = this.mySeat;
    const placed = placeTile(this.state, seat, tileIdx, side);
    if (!placed.state) return false;
    this.history.push(this.state);
    this.state = placed.state;
    this.settleAfterPlace(seat, placed.gained);
    return true;
  }

  drawTile(): boolean {
    if (!this.canDraw) return false;
    if (this.online) {
      this.online.send({ type: "draw" });
      return true;
    }
    const seat = this.mySeat;
    this.history.push(this.state);
    const result = drawAuto(this.state, seat);
    this.state = result.stuck
      ? { ...passTurn(result.state), last: { by: seat, kind: "drawpass", drew: result.drew } }
      : result.state;
    this.afterAction();
    return true;
  }

  passMove(): boolean {
    if (!this.canPass) return false;
    if (this.online) {
      this.online.send({ type: "pass" });
      return true;
    }
    this.history.push(this.state);
    this.state = passTurn(this.state);
    this.afterAction();
    return true;
  }

  /** Plays one bot action. Returns false when it is not the bot's turn. */
  botStep(): boolean {
    if (this.online || this.twoPlayer || this.state.over || this.state.turn !== 1) return false;
    const seat: Seat = 1;
    const moves = playable(this.state, seat);
    if (moves.length) {
      const move = pickBotMove(this.state, seat, this.random);
      if (!move) return false;
      const placed = placeTile(this.state, seat, move.tileIdx, move.side);
      if (!placed.state) return false;
      this.state = placed.state;
      this.settleAfterPlace(seat, placed.gained);
      return true;
    }
    if (this.state.mode === "draw" && this.state.boneyard.length) {
      const result = drawAuto(this.state, seat);
      this.state = result.stuck
        ? { ...passTurn(result.state), last: { by: seat, kind: "drawpass", drew: result.drew } }
        : result.state;
      this.afterAction();
      return true;
    }
    this.state = passTurn(this.state);
    this.afterAction();
    return true;
  }

  private settleAfterPlace(seat: Seat, gained: number): void {
    if (!this.state.hands[seat].length) {
      this.state = finishRound(this.state, seat, "domino");
    } else if (this.state.mode === "fives" && this.state.score[seat] >= TARGET) {
      this.state = finishOnTarget(this.state, seat, gained);
    }
    this.afterAction();
  }

  private afterAction(): void {
    if (this.state.over) {
      this.endRound();
      return;
    }
    if (this.twoPlayer) {
      // A draw can keep the same player on turn: only shield a real change.
      if (this.viewer !== this.state.turn) {
        this.viewer = this.state.turn;
        this.handoffPending = true;
      }
    }
    this.events.onHud?.();
  }

  private resetRoundState(): void {
    this.history = [];
    this.assisted = false;
    this.practice = false;
    this.lastResult = null;
    this.cheats = { reveal: false, peek: false, hint: false };
    if (!this.twoPlayer) this.viewer = 0;
  }

  /* --------------------------------- cheats -------------------------------- */

  toggleReveal(): boolean {
    if (this.online) return false;
    this.cheats.reveal = !this.cheats.reveal;
    if (this.cheats.reveal) this.assisted = true;
    this.events.onHud?.();
    return this.cheats.reveal;
  }

  togglePeek(): boolean {
    if (this.online) return false;
    this.cheats.peek = !this.cheats.peek;
    if (this.cheats.peek) this.assisted = true;
    this.events.onHud?.();
    return this.cheats.peek;
  }

  toggleHint(): boolean {
    if (this.online) return false;
    this.cheats.hint = !this.cheats.hint;
    if (this.cheats.hint) this.assisted = true;
    this.events.onHud?.();
    return this.cheats.hint;
  }

  undo(): boolean {
    if (this.online) return false;
    const previous = this.history.pop();
    if (!previous) return false;
    this.state = previous;
    this.assisted = true;
    this.handoffPending = false;
    this.viewer = this.twoPlayer ? this.state.turn : 0;
    this.events.onHud?.();
    return true;
  }

  skipBot(): boolean {
    if (this.online || this.twoPlayer || this.state.over || this.state.turn !== 1) return false;
    this.history.push(this.state);
    this.state = { ...this.state, turn: 0, passes: 0, last: { by: 1, kind: "skip" } };
    this.assisted = true;
    this.events.onHud?.();
    return true;
  }

  addPoints(): boolean {
    if (this.online || this.twoPlayer || this.state.over || this.state.mode !== "fives") return false;
    this.history.push(this.state);
    const score: [number, number] = [this.state.score[0] + 25, this.state.score[1]];
    let next: DominoRound = { ...this.state, score, last: { by: 0, kind: "cheat" } };
    if (score[0] >= TARGET) next = finishOnTarget(next, 0, 25);
    this.state = next;
    this.assisted = true;
    if (this.state.over) this.endRound();
    else this.events.onHud?.();
    return true;
  }

  winRound(): boolean {
    if (this.online || this.twoPlayer || this.state.over) return false;
    this.history.push(this.state);
    this.state = finishRound({ ...this.state, last: { by: 0, kind: "cheat" } }, 0, "domino");
    this.assisted = true;
    this.endRound();
    return true;
  }

  /* -------------------------------- internals ------------------------------ */

  private endRound(): void {
    const state = this.state;
    const campaign = this.mode === "campaign";
    const seat: Seat = 0;
    const met = campaign ? objectiveMet(state, this.level.objective, seat) : state.winner === 0;
    const tie = state.winner === null;
    const margin =
      state.endInfo === null ? 0 : state.endInfo.pips[otherSeat(seat)] - state.endInfo.pips[seat];
    const key = String(this.levelIndex);

    let best = false;
    if (!this.practice) {
      if (campaign) {
        if (met) {
          this.progress.unlocked = Math.max(this.progress.unlocked, this.levelIndex + 1);
          this.progress.bestLevel = Math.max(this.progress.bestLevel, this.levelIndex);
        }
        if (tie) this.progress.record.draws += 1;
        else if (met) this.progress.record.wins += 1;
        else this.progress.record.losses += 1;
        if (met && !this.assisted) {
          const value = state.mode === "fives" ? state.roundPoints[seat] : Math.max(0, margin);
          const previous = this.progress.best[key];
          if (previous === undefined || value > previous) {
            this.progress.best[key] = value;
            best = true;
          }
        }
      } else if (!this.twoPlayer) {
        if (tie) this.progress.record.draws += 1;
        else if (state.winner === 0) this.progress.record.wins += 1;
        else this.progress.record.losses += 1;
      }
      saveProgress(this.progress);
    }

    const result: DominoResult = {
      level: this.levelIndex,
      name: this.level.name,
      mode: state.mode,
      endless: Boolean(this.level.endless),
      campaign,
      objective: this.level.objective,
      met,
      winner: state.winner,
      tie,
      roundPoints: [state.roundPoints[0], state.roundPoints[1]],
      score: [state.score[0], state.score[1]],
      margin,
      best,
      cheated: this.assisted || this.practice,
      matchOver: this.matchOver,
    };
    this.lastResult = result;
    this.events.onHud?.();
    this.events.onRoundEnd?.(result);
  }
}

/* --------------------------------- progress -------------------------------- */

function freshProgress(): Progress {
  return {
    schema: SCHEMA,
    unlocked: 1,
    bestLevel: 1,
    best: {},
    record: { wins: 0, losses: 0, draws: 0 },
  };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null",
    ) as Partial<Progress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    const best: Record<string, number> = {};
    for (const [key, value] of Object.entries(raw.best ?? {})) {
      const numeric = Number(value);
      if (Number.isFinite(numeric) && numeric > 0) best[key] = Math.floor(numeric);
    }
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.floor(Number(raw.unlocked) || 1)),
      bestLevel: Math.max(1, Math.floor(Number(raw.bestLevel) || 1)),
      best,
      record: {
        wins: Math.max(0, Math.floor(Number(raw.record?.wins) || 0)),
        losses: Math.max(0, Math.floor(Number(raw.record?.losses) || 0)),
        draws: Math.max(0, Math.floor(Number(raw.record?.draws) || 0)),
      },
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

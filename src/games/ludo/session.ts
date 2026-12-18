/*
 * Ludo campaign session: match state, AI turns, cheats, score and saved
 * progress. Rules and AI live in logic.ts; this file is the playable session
 * around them. No Phaser, no DOM.
 *
 * Progress uses the gamespace.v2 namespace; the legacy ludoCampaign_v1,
 * ludoBestLevel_v1 and ludoBest keys are intentionally ignored.
 */
import {
  type LudoLevelData,
  type LudoMatchState,
  type LudoObjective,
  type RandomFn,
  type Seat,
  HOME_POS,
  applyPawnMove,
  applyRoll,
  createMatch,
  hintPawn as bestHintPawn,
  homeCount,
  isSeat,
  objectiveText,
  pickBestPawn,
  refreshMovable,
  rollDie,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";
import type { RoomContext } from "../../core/rooms/types";
import { OnlineTurnRoom } from "../../core/rooms/turn-room";
import {
  type OnlineLudoAction,
  type OnlineLudoState,
  applyOnlineLudo,
  createOnlineLudoState,
} from "./online";

const STORAGE_KEY = "gamespace.v2.ludo";
const SCHEMA = 1;

export interface LudoScore {
  wins: number;
  losses: number;
}

export interface LudoResult {
  level: number;
  name: string;
  won: boolean;
  cleared: boolean;
  cheated: boolean;
  winner: Seat;
  captures: number[];
  rolls: number[];
  objective: LudoObjective;
  tip: string;
  nextUnlocked: boolean;
}

/** A pawn that moved, used by the scene for its slide animation. */
export interface LudoMove {
  seat: Seat;
  pawn: number;
  from: number;
}

interface Progress {
  schema: number;
  unlocked: number;
  lastLevel: number;
  bestLevel: number;
}

export interface LudoEvents {
  onHud?: () => void;
  onResult?: (result: LudoResult) => void;
}

export class LudoSession {
  levelIndex = 1;
  level: LudoLevelData = levelConfig(1);
  state: LudoMatchState = createMatch(this.level.setup, 0);
  score: LudoScore = { wins: 0, losses: 0 };
  forceDice: number | null = null;
  hintPawnIndex: number | null = null;
  lastResult: LudoResult | null = null;
  lastMove: LudoMove | null = null;
  online: OnlineTurnRoom<OnlineLudoState, OnlineLudoAction> | null = null;

  private onlineResultRound = 0;
  private progress: Progress;
  private assisted = false;
  private practice = false;
  private settled = false;
  private readonly events: LudoEvents;
  private readonly random: RandomFn;

  constructor(events: LudoEvents = {}, random: RandomFn = Math.random) {
    this.events = events;
    this.random = random;
    this.progress = loadProgress();
    // setup() emits no events: the scene is not assigned during construction.
    this.setup(Math.min(this.progress.lastLevel, this.progress.unlocked));
  }

  /* ------------------------------- read state ------------------------------ */

  get over(): boolean {
    return this.state.winner !== null;
  }

  get humanTurn(): boolean {
    if (this.online) return !this.over && this.state.turn === this.onlineSeat;
    return !this.over && this.state.turn === 0;
  }

  get needsAi(): boolean {
    if (this.online) return false;
    return !this.over && this.state.turn === 1;
  }

  get onlineMode(): boolean {
    return this.online !== null;
  }

  get onlineSeat(): Seat {
    const seat = this.online?.seat ?? 0;
    return isSeat(seat) ? seat : 0;
  }

  enableOnline(room: RoomContext<OnlineLudoState, OnlineLudoAction>): void {
    this.online = new OnlineTurnRoom(room, {
      createState: createOnlineLudoState,
      apply: (state, seat, action) => applyOnlineLudo(state, seat, action, this.random),
      onChange: (state) => this.applyOnlineView(state),
    });
    this.applyOnlineView(this.online.state);
  }

  startOnline(): void {
    this.online?.start();
  }

  destroyOnline(): void {
    this.online?.destroy();
    this.online = null;
  }

  private applyOnlineView(state: OnlineLudoState): void {
    this.state = state.game;
    this.events.onHud?.();
    if (state.over && this.onlineResultRound !== state.round) {
      this.onlineResultRound = state.round;
      const winner: Seat = state.winner !== null && isSeat(state.winner) ? state.winner : 0;
      this.events.onResult?.({
        level: 0,
        name: `Room ${this.online?.code ?? ""}`,
        won: winner === this.onlineSeat,
        cleared: false,
        cheated: false,
        winner,
        captures: state.game.caps.slice(),
        rolls: state.game.rolls.slice(),
        objective: { type: "win" },
        tip: "",
        nextUnlocked: false,
      });
    }
  }

  get canHumanRoll(): boolean {
    return this.humanTurn && this.state.phase === "roll";
  }

  get canHumanChoose(): boolean {
    return this.humanTurn && this.state.phase === "choose";
  }

  get aiDelay(): number {
    return this.state.phase === "roll" ? 620 : 480;
  }

  get levelLabel(): string {
    if (this.online) return "Online";
    return this.levelIndex > CAMPAIGN_LEVELS
      ? `${this.levelIndex}+`
      : `${this.levelIndex}/${CAMPAIGN_LEVELS}`;
  }

  get bestLevel(): number {
    return this.progress.bestLevel;
  }

  get bestLabel(): string {
    if (this.online) return `Room ${this.online.code}`;
    return this.progress.bestLevel > 0 ? String(this.progress.bestLevel) : "\u2014";
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get modeLabel(): string {
    if (this.online) return "Online";
    return this.levelIndex > CAMPAIGN_LEVELS ? "Endless" : "Campaign";
  }

  get objectiveLabel(): string {
    if (this.online) return "Win the match";
    return objectiveText(this.level.objective);
  }

  get humanHome(): number {
    if (this.online) return homeCount(this.state.pawns[this.onlineSeat]);
    return homeCount(this.state.pawns[0]);
  }

  get aiHome(): number {
    if (this.online) {
      const rival = (this.onlineSeat + 1) % Math.max(2, this.state.activeSeats);
      return homeCount(this.state.pawns[isSeat(rival) ? rival : 0]);
    }
    return homeCount(this.state.pawns[1]);
  }

  /* -------------------------------- lifecycle ------------------------------ */

  restart(): void {
    if (this.online) {
      if (this.over) this.online.send({ type: "rematch" });
      return;
    }
    this.setup(this.levelIndex);
    this.events.onHud?.();
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    if (this.online) return;
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.score = { wins: 0, losses: 0 };
    this.setup(1);
    this.events.onHud?.();
  }

  next(): void {
    if (this.online) return;
    const cleared = this.state.levelCleared;
    this.setup(this.levelIndex + (cleared ? 1 : 0));
    this.events.onHud?.();
  }

  /** Loads any level for practice; the run never saves progress or bests. */
  cheatJump(index: number): void {
    if (this.online) return;
    this.setup(index, true);
    this.events.onHud?.();
  }

  /* -------------------------------- gameplay ------------------------------- */

  rollHuman(): boolean {
    if (!this.canHumanRoll) return false;
    if (this.online) {
      this.online.send({ type: "roll" });
      return true;
    }
    const forced = this.forceDice;
    this.forceDice = null;
    const previous = this.state;
    this.state = applyRoll(this.state, 0, forced ?? rollDie(this.random), this.level.objective);
    this.hintPawnIndex = null;
    this.afterAction(previous);
    return true;
  }

  choosePawn(index: number): boolean {
    if (!this.canHumanChoose || !this.state.movable.includes(index)) return false;
    if (this.online) {
      this.online.send({ type: "pawn", index });
      return true;
    }
    const previous = this.state;
    this.state = applyPawnMove(this.state, 0, index, this.level.objective);
    this.hintPawnIndex = null;
    this.afterAction(previous);
    return true;
  }

  /** One AI action: rolls when it must, otherwise moves its best pawn. */
  aiStep(): boolean {
    if (this.online || !this.needsAi) return false;
    const previous = this.state;
    if (this.state.phase === "roll") {
      this.state = applyRoll(this.state, 1, rollDie(this.random), this.level.objective);
    } else if (this.state.phase === "choose") {
      const pick = pickBestPawn(
        this.state,
        1,
        this.state.movable,
        this.state.dice,
        this.level.ai,
        this.random,
      );
      this.state = applyPawnMove(this.state, 1, pick, this.level.objective);
    }
    this.afterAction(previous);
    return true;
  }

  /** Pops the last pawn move so the scene animates it exactly once. */
  consumeLastMove(): LudoMove | null {
    const move = this.lastMove;
    this.lastMove = null;
    return move;
  }

  showHint(): number | null {
    if (this.online || !this.canHumanChoose) return null;
    const pick = bestHintPawn(this.state, this.level.ai);
    this.hintPawnIndex = pick;
    if (pick !== null) this.assisted = true;
    this.events.onHud?.();
    return pick;
  }

  clearHint(): void {
    this.hintPawnIndex = null;
  }

  /* --------------------------------- cheats -------------------------------- */

  armDice(value: number): void {
    if (this.online || this.over || !Number.isInteger(value) || value < 1 || value > 6) return;
    this.forceDice = value;
    this.assisted = true;
    this.state.msg = `Cheat armed - next roll is ${value}.`;
    this.events.onHud?.();
  }

  toggleShield(): boolean {
    if (this.online) return false;
    if (this.over) return this.state.shield;
    this.state = { ...this.state, shield: !this.state.shield };
    this.state.msg = `Cheat - shield ${this.state.shield ? "on" : "off"}.`;
    this.assisted = true;
    this.events.onHud?.();
    return this.state.shield;
  }

  releaseAll(): void {
    if (this.online || this.over) return;
    this.state.pawns[0] = this.state.pawns[0].map((position) =>
      position === -1 ? 0 : position,
    );
    this.state.msg = "Cheat - all pawns released.";
    this.assisted = true;
    this.afterCheat();
  }

  warpHome(): void {
    if (this.online || this.over) return;
    let bestIndex = -1;
    let bestPosition = -2;
    this.state.pawns[0].forEach((position, index) => {
      if (position < HOME_POS && position > bestPosition) {
        bestPosition = position;
        bestIndex = index;
      }
    });
    if (bestIndex < 0) return;
    this.state.pawns[0][bestIndex] = HOME_POS;
    this.state.msg = "Cheat - a pawn warped home.";
    this.assisted = true;
    if (this.state.pawns[0].every((position) => position === HOME_POS)) {
      this.state.winner = 0;
      this.state.phase = "over";
      this.state.movable = [];
      this.state.msg = "You win!";
    }
    this.afterCheat();
  }

  banishFoes(): void {
    if (this.online || this.over) return;
    this.state.pawns[1] = this.state.pawns[1].map((position) =>
      position >= 0 && position < HOME_POS ? -1 : position,
    );
    this.state.msg = "Cheat - foes sent to the yard.";
    this.assisted = true;
    this.afterCheat();
  }

  winInstantly(): void {
    if (this.online || this.over) return;
    this.state.pawns[0] = [HOME_POS, HOME_POS, HOME_POS, HOME_POS];
    this.state.winner = 0;
    this.state.phase = "over";
    this.state.movable = [];
    this.state.levelCleared = false; // legacy instant win does not unlock the level
    this.state.msg = "You win!";
    this.assisted = true;
    this.afterCheat();
  }

  /* -------------------------------- internals ------------------------------ */

  private setup(index: number, practice = false): void {
    this.levelIndex = Math.max(1, Math.floor(index));
    this.level = levelConfig(this.levelIndex);
    this.state = this.freshMatch();
    this.forceDice = null;
    this.hintPawnIndex = null;
    this.lastMove = null;
    this.assisted = practice;
    this.practice = practice;
    this.settled = false;
    this.lastResult = null;
    if (!practice) {
      this.progress.lastLevel = this.levelIndex;
      saveProgress(this.progress);
    }
  }

  private freshMatch(): LudoMatchState {
    const first: Seat = this.random() < 0.5 ? 0 : 1;
    const message =
      `Level ${this.levelIndex}: ${this.level.name}. ${objectiveText(this.level.objective)}. ` +
      `${first === 0 ? "You start" : "Blue starts"}.`;
    return createMatch(this.level.setup, first, message);
  }

  private afterAction(previous: LudoMatchState): void {
    this.lastMove = findMove(previous, this.state);
    if (this.state.winner !== null && !this.settled) this.finishResult();
    this.events.onHud?.();
  }

  private afterCheat(): void {
    this.state = refreshMovable(this.state);
    if (this.state.winner !== null && !this.settled) this.finishResult();
    this.events.onHud?.();
  }

  private finishResult(): void {
    const winner = this.state.winner;
    if (winner === null || this.settled) return;
    this.settled = true;

    const won = winner === 0;
    const cleared = won && this.state.levelCleared;
    if (won) this.score.wins += 1;
    else this.score.losses += 1;

    const nextUnlocked = cleared && !this.practice && this.levelIndex >= this.progress.unlocked;
    if (cleared && !this.practice) {
      this.progress.unlocked = Math.max(this.progress.unlocked, this.levelIndex + 1);
      this.progress.lastLevel = Math.min(9999, this.levelIndex + 1);
      if (!this.assisted) {
        this.progress.bestLevel = Math.max(this.progress.bestLevel, this.levelIndex);
      }
    }
    if (!this.practice) saveProgress(this.progress);

    const result: LudoResult = {
      level: this.levelIndex,
      name: this.level.name,
      won,
      cleared,
      cheated: this.assisted,
      winner,
      captures: this.state.caps.slice(),
      rolls: this.state.rolls.slice(),
      objective: this.level.objective,
      tip: this.level.tip,
      nextUnlocked,
    };
    this.lastResult = result;
    this.events.onResult?.(result);
  }
}

function findMove(previous: LudoMatchState, next: LudoMatchState): LudoMove | null {
  for (const seat of [0, 1, 2, 3] as const) {
    if (seat >= next.activeSeats) continue;
    for (let pawn = 0; pawn < 4; pawn += 1) {
      const before = previous.pawns[seat][pawn] ?? -1;
      const after = next.pawns[seat][pawn] ?? -1;
      if (after > before) return { seat, pawn, from: before };
    }
  }
  return null;
}

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, lastLevel: 1, bestLevel: 0 };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null",
    ) as Partial<Progress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    const unlocked = Math.max(1, Math.min(9999, Math.floor(Number(raw.unlocked) || 1)));
    return {
      schema: SCHEMA,
      unlocked,
      lastLevel: Math.max(1, Math.min(unlocked, Math.floor(Number(raw.lastLevel) || 1))),
      bestLevel: Math.max(0, Math.min(9999, Math.floor(Number(raw.bestLevel) || 0))),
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

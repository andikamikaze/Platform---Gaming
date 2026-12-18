/*
 * Snakes and Ladders campaign session: positions, turns, dice flow, cheats,
 * best rolls and progress. Rules/board generation live in logic.ts; this file
 * is the playable state around them. No Phaser, no DOM.
 *
 * Progress uses the gamespace.v2 namespace; legacy snlCampaignV2 keys are
 * intentionally ignored.
 */
import {
  CLASSIC_BOARD,
  DICE_FACES,
  LAST_SQUARE,
  START_SQUARE,
  type Board,
  type RandomFn,
  type RollHint,
  type RollOutcome,
  generateBoard,
  hintRoll,
  resolveRoll,
} from "./logic";
import { CAMPAIGN_LEVELS, type SnakesLevel, levelConfig } from "./levels";
import type { RoomContext, SeatIndex } from "../../core/rooms/types";
import { OnlineTurnRoom } from "../../core/rooms/turn-room";
import {
  type OnlineSnakesAction,
  type OnlineSnakesState,
  ONLINE_SEATS,
  applyOnlineSnakes,
  createOnlineSnakesState,
  isSeat,
} from "./online";

const STORAGE_KEY = "gamespace.v2.snakes-and-ladders";
const SCHEMA = 1;

export type Seat = 0 | 1;
export type Phase = "roll" | "anim" | "over";

export interface SnakesResult {
  level: number;
  name: string;
  won: boolean;
  rolls: number;
  targetRolls: number;
  metTarget: boolean;
  /** Fewest rolls for this level was improved. */
  best: boolean;
  cheated: boolean;
  endless: boolean;
  campaignComplete: boolean;
}

export interface SnakesEvents {
  onHud?: () => void;
  onResult?: (result: SnakesResult) => void;
}

export interface Cheats {
  /** Forced face for the next player roll, or null for random. */
  nextRoll: number | null;
  /** Ignore snakes for the player. */
  shield: boolean;
}

export interface LastMove {
  id: number;
  seat: SeatIndex;
  outcome: RollOutcome;
}

interface Progress {
  schema: number;
  unlocked: number;
  lastLevel: number;
  bestByLevel: Record<string, number>;
}

export function seatName(seat: number): string {
  if (seat === 0) return "You";
  if (seat === 1) return "Bot";
  return `P${seat + 1}`;
}

function describeRoll(seat: Seat, outcome: RollOutcome): string {
  let message = `${seatName(seat)} rolled ${outcome.die}.`;
  if (outcome.bounced) message += ` Overshot - bounced back to ${outcome.landing}.`;
  if (outcome.jump) {
    message +=
      outcome.jump.kind === "ladder"
        ? ` Ladder! Up to ${outcome.jump.to}.`
        : ` Snake! Down to ${outcome.jump.to}.`;
  }
  if (outcome.shielded) message += " Snake shield blocked the bite.";
  if (outcome.won) message += " Reached 100!";
  return message;
}

export class SnakesSession {
  levelIndex = 1;
  level: SnakesLevel = levelConfig(1);
  positions: [number, number] = [START_SQUARE, START_SQUARE];
  rolls: [number, number] = [0, 0];
  turn: SeatIndex = 0;
  first: Seat = 0;
  phase: Phase = "roll";
  winner: SeatIndex | null = null;
  die = DICE_FACES;
  /** 1 = Chill, 0.55 = Fast (legacy speed). */
  speed = 1;
  lastMove: LastMove | null = null;
  message = "";
  cheated = false;
  cheats: Cheats = { nextRoll: null, shield: false };
  online: OnlineTurnRoom<OnlineSnakesState, OnlineSnakesAction> | null = null;

  private onlineResultRound = 0;
  private onlinePositions: number[] = [START_SQUARE, START_SQUARE, START_SQUARE, START_SQUARE];
  private onlineRolls: number[] = [0, 0, 0, 0];
  private progress: Progress;
  private moveSeq = 0;
  private tallied = false;
  private readonly events: SnakesEvents;
  private readonly random: RandomFn;

  constructor(events: SnakesEvents = {}, random: RandomFn = Math.random) {
    this.events = events;
    this.random = random;
    this.progress = loadProgress();
    // setup() must not emit HUD/result events: the scene is not assigned yet.
    this.setup(Math.min(this.progress.unlocked, this.progress.lastLevel));
  }

  /* ------------------------------- read state ------------------------------ */

  get board(): Board {
    if (this.online) return CLASSIC_BOARD;
    return { ladders: this.level.ladders, snakes: this.level.snakes };
  }

  get best(): number {
    return this.progress.bestByLevel[String(this.levelIndex)] ?? 0;
  }

  get bestLabel(): string {
    return this.best > 0 ? String(this.best) : "\u2014";
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get over(): boolean {
    return this.phase === "over";
  }

  get speedLabel(): string {
    return this.speed === 1 ? "Chill" : "Fast";
  }

  get aiDelayMs(): number {
    return Math.round(1300 * this.level.aiDelayMul * this.speed);
  }

  get onlineMode(): boolean {
    return this.online !== null;
  }

  get onlineSeat(): SeatIndex {
    const seat = this.online?.seat ?? 0;
    return isSeat(seat) ? seat : 0;
  }

  /** Seats currently taking part in the room (2-4 online, 2 offline). */
  get onlinePlayers(): number {
    if (!this.online) return 2;
    return Math.max(2, Math.min(ONLINE_SEATS, this.online.playerCount));
  }

  positionOf(seat: number): number {
    if (this.online) return this.onlinePositions[seat] ?? START_SQUARE;
    return this.positions[seat === 1 ? 1 : 0];
  }

  get totalRolls(): number {
    if (this.online) return this.onlineRolls.reduce((total, value) => total + value, 0);
    return this.rolls[0] + this.rolls[1];
  }

  get turnIsHuman(): boolean {
    return this.online ? this.turn === this.onlineSeat && !this.over : this.turn === 0;
  }

  enableOnline(room: RoomContext<OnlineSnakesState, OnlineSnakesAction>): void {
    this.online = new OnlineTurnRoom(room, {
      createState: createOnlineSnakesState,
      apply: (state, seat, action) =>
        isSeat(seat)
          ? applyOnlineSnakes(state, seat, action, this.random)
          : { state, error: "Kursi tidak valid." },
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

  private applyOnlineView(state: OnlineSnakesState): void {
    this.onlinePositions = [...state.positions];
    this.onlineRolls = [...state.rolls];
    this.turn = isSeat(state.turn) ? state.turn : 0;
    this.phase = state.phase;
    this.winner = state.winner !== null && isSeat(state.winner) ? state.winner : null;
    this.die = state.die;
    this.lastMove = state.lastMove;
    this.message = state.message;
    this.events.onHud?.();

    if (state.over && this.onlineResultRound !== state.round) {
      this.onlineResultRound = state.round;
      this.events.onResult?.({
        level: 0,
        name: `Room ${this.online?.code ?? ""}`,
        won: state.winner === this.onlineSeat,
        rolls: this.onlineRolls.reduce((total, value) => total + value, 0),
        targetRolls: 0,
        metTarget: false,
        best: false,
        cheated: false,
        endless: false,
        campaignComplete: false,
      });
    }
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
    this.setup(1);
    this.events.onHud?.();
  }

  next(): void {
    if (this.online) return;
    this.setup(this.levelIndex + 1);
    this.events.onHud?.();
  }

  /** Loads any level for practice; the run never saves progress, bests or unlocks. */
  cheatJump(index: number): void {
    if (this.online) return;
    this.setup(index, true);
    this.events.onHud?.();
  }

  canRoll(seat: SeatIndex): boolean {
    return this.phase === "roll" && this.turn === seat && this.winner === null;
  }

  /* -------------------------------- gameplay ------------------------------- */

  /** Rolls for one seat. Returns the resolved move so the scene can animate it. */
  roll(seat: SeatIndex): RollOutcome | null {
    if (!this.canRoll(seat)) return null;
    if (this.online) {
      this.online.send({ type: "roll" });
      return null;
    }
    if (seat !== 0 && seat !== 1) return null;
    let die: number;
    if (seat === 0 && this.cheats.nextRoll !== null) {
      die = this.cheats.nextRoll;
      this.cheats.nextRoll = null;
    } else {
      die = 1 + Math.floor(this.random() * DICE_FACES);
    }

    const from = this.positions[seat];
    const outcome = resolveRoll(this.board, from, die, {
      shield: seat === 0 && this.cheats.shield,
    });

    this.positions[seat] = outcome.final;
    this.rolls[seat] += 1;
    this.die = die;
    this.moveSeq += 1;
    this.lastMove = { id: this.moveSeq, seat, outcome };
    this.message = describeRoll(seat, outcome);
    if (outcome.won) this.winner = seat;
    this.turn = seat === 0 ? 1 : 0;
    this.phase = "anim";
    this.events.onHud?.();
    return outcome;
  }

  /** Called by the scene when the hop/jump animation has played out. */
  completeMove(): boolean {
    if (this.phase !== "anim") return false;
    if (this.online) {
      this.online.send({ type: "done" });
      return true;
    }
    if (this.winner !== null) {
      const winner = this.winner;
      const slot = winner === 1 ? 1 : 0;
      this.phase = "over";
      this.message = `${seatName(winner)} ${winner === 0 ? "win" : "wins"} in ${this.rolls[slot]} rolls!`;
      const result = this.finishRound();
      this.events.onHud?.();
      this.events.onResult?.(result);
      return true;
    }
    this.phase = "roll";
    this.message = this.turn === 0 ? "Your turn - roll the die." : "Bot is thinking...";
    this.events.onHud?.();
    return true;
  }

  aiNeedsRoll(): boolean {
    if (this.online) return false;
    return !this.over && this.phase === "roll" && this.turn === 1;
  }

  aiRoll(): RollOutcome | null {
    if (this.online) return null;
    return this.roll(1);
  }

  hint(): RollHint {
    if (this.online) return hintRoll(this.board, this.positionOf(this.onlineSeat));
    return hintRoll(this.board, this.positions[0], this.cheats.shield);
  }

  toggleSpeed(): number {
    this.speed = this.speed === 1 ? 0.55 : 1;
    this.events.onHud?.();
    return this.speed;
  }

  /* --------------------------------- cheats -------------------------------- */

  /** Cycles forced face 1-6 then back to random. */
  cycleNextRoll(): number | null {
    if (this.online) return null;
    const current = this.cheats.nextRoll;
    const next = current === null ? 1 : current >= DICE_FACES ? null : current + 1;
    this.cheats.nextRoll = next;
    if (next !== null) this.cheated = true;
    this.events.onHud?.();
    return next;
  }

  toggleShield(): boolean {
    if (this.online) return false;
    this.cheats.shield = !this.cheats.shield;
    if (this.cheats.shield) this.cheated = true;
    this.events.onHud?.();
    return this.cheats.shield;
  }

  teleport(square: number): boolean {
    if (this.online) return false;
    if (this.phase !== "roll") return false;
    const target = Math.max(START_SQUARE, Math.min(LAST_SQUARE - 1, Math.trunc(square) || START_SQUARE));
    this.positions[0] = target;
    this.cheated = true;
    this.message = `Teleported to ${target}.`;
    this.events.onHud?.();
    return true;
  }

  skipBotTurn(): boolean {
    if (this.online) return false;
    if (this.phase !== "roll" || this.turn !== 1) return false;
    this.turn = 0;
    this.cheated = true;
    this.message = "Bot turn skipped - roll again.";
    this.events.onHud?.();
    return true;
  }

  instantWin(): boolean {
    if (this.online) return false;
    if (this.phase === "anim" || this.phase === "over") return false;
    this.positions[0] = LAST_SQUARE;
    this.winner = 0;
    this.cheated = true;
    this.phase = "over";
    this.message = "You win! (assisted)";
    const result = this.finishRound();
    this.events.onHud?.();
    this.events.onResult?.(result);
    return true;
  }

  /** Debug cheat: rebuild the board from a seed while keeping the level number. */
  loadSeed(raw: string): boolean {
    if (this.online) return false;
    const text = raw.trim();
    if (!text) return false;
    const radix = /^[0-9a-f]+$/i.test(text) ? 16 : 10;
    const parsed = Number.parseInt(text, radix);
    if (!Number.isFinite(parsed)) return false;
    const seed = parsed >>> 0;
    const board = generateBoard(seed, this.level.style);
    this.level = {
      ...this.level,
      name: `Seed ${seed.toString(16)}`,
      ladders: board.ladders,
      snakes: board.snakes,
      endless: true,
      seed,
    };
    this.positions = [START_SQUARE, START_SQUARE];
    this.rolls = [0, 0];
    this.winner = null;
    this.phase = "roll";
    this.lastMove = null;
    this.moveSeq = 0;
    this.tallied = false;
    this.cheats = { nextRoll: null, shield: false };
    this.cheated = true;
    this.first = this.random() < 0.5 ? 0 : 1;
    this.turn = this.first;
    this.message = `Debug seed loaded (${seed.toString(16)}). ${seatName(this.first)} ${this.first === 0 ? "go" : "goes"} first.`;
    this.events.onHud?.();
    return true;
  }

  /* -------------------------------- internals ------------------------------ */

  private setup(index: number, practice = false): void {
    this.levelIndex = Math.max(1, Math.floor(index));
    this.level = levelConfig(this.levelIndex);
    this.positions = [START_SQUARE, START_SQUARE];
    this.rolls = [0, 0];
    this.winner = null;
    this.phase = "roll";
    this.die = DICE_FACES;
    this.lastMove = null;
    this.moveSeq = 0;
    this.tallied = false;
    this.cheated = practice;
    this.cheats = { nextRoll: null, shield: false };
    this.first = this.random() < 0.5 ? 0 : 1;
    this.turn = this.first;
    this.message = `Level ${this.levelIndex}: ${this.level.name}. ${seatName(this.first)} ${this.first === 0 ? "go" : "goes"} first.`;
    if (practice) return;
    this.progress.lastLevel = this.levelIndex;
    saveProgress(this.progress);
  }

  private finishRound(): SnakesResult {
    const won = this.winner === 0;
    const rolls = this.winner === null ? 0 : this.rolls[this.winner === 1 ? 1 : 0];
    let best = false;
    if (!this.tallied) {
      this.tallied = true;
      if (won && !this.cheated) {
        const key = String(this.levelIndex);
        const previous = this.progress.bestByLevel[key] ?? 0;
        if (previous === 0 || rolls < previous) {
          this.progress.bestByLevel[key] = rolls;
          best = true;
        }
        this.progress.unlocked = Math.max(this.progress.unlocked, this.levelIndex + 1);
        saveProgress(this.progress);
      }
    }
    return {
      level: this.levelIndex,
      name: this.level.name,
      won,
      rolls,
      targetRolls: this.level.targetRolls,
      metTarget: won && rolls <= this.level.targetRolls,
      best,
      cheated: this.cheated,
      endless: Boolean(this.level.endless),
      campaignComplete: won && !this.cheated && this.levelIndex === CAMPAIGN_LEVELS,
    };
  }
}

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, lastLevel: 1, bestByLevel: {} };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null",
    ) as Partial<Progress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    const bestByLevel: Record<string, number> = {};
    for (const [key, value] of Object.entries(raw.bestByLevel ?? {})) {
      const rolls = Math.floor(Number(value) || 0);
      if (rolls > 0) bestByLevel[key] = rolls;
    }
    const unlocked = Math.max(1, Math.floor(Number(raw.unlocked) || 1));
    return {
      schema: SCHEMA,
      unlocked,
      lastLevel: Math.max(1, Math.min(unlocked, Math.floor(Number(raw.lastLevel) || 1))),
      bestByLevel,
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

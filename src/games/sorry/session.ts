/*
 * Sorry campaign session: card flow, turns, AI, cheats, best score and saved
 * progress. Rules live in logic.ts and campaign data in levels.ts; this file is
 * the playable state around them. No Phaser, no DOM.
 *
 * Progress uses the gamespace.v2 namespace; the legacy sorryCampaign_v1,
 * sorryProgress and sorryLevel keys are intentionally ignored.
 */
import {
  type RandomFn,
  type Seat,
  type SorryCard,
  HOME_PROGRESS,
  PAWNS_PER_SEAT,
  SEAT_LABELS,
  SEAT_START,
  UI_SPLIT_MODES,
  bestPawn,
  bestSplit,
  bestSwipe,
  cardName,
  hasLoopPawns,
  isPawnOnBoard,
  isSeat,
  isWin,
  movePath,
  nearestRival,
  nextSeat,
  splitModeKey,
  trackCell,
} from "./logic";
import { type SorryLevelData, levelConfig } from "./levels";
import type { OnlineSorryAction, SorryOnlineBridge } from "./online";

const STORAGE_KEY = "gamespace.v2.sorry";
const SCHEMA = 1;

export type SorryPhase =
  | "draw"
  | "reveal"
  | "choose"
  | "splitpick"
  | "leg"
  | "anim"
  | "discard"
  | "over";

export interface SorryPick {
  kind: "n" | "swipe" | "sorry";
  v?: number;
}

export interface SorryMoveEntry {
  pl: Seat;
  pi: number;
  from: number;
  path: number[];
}

export interface SorryMove {
  id: number;
  list: SorryMoveEntry[];
}

/** Four pawn lists, one per seat; unused seats stay in the pen. */
export type SeatPawns = [number[], number[], number[], number[]];
/** Per-seat counters (cards drawn, kills, swaps, wins). */
export type SeatCounters = [number, number, number, number];

export interface SorryState {
  seq: number;
  level: SorryLevelData;
  pawns: SeatPawns;
  turn: Seat;
  phase: SorryPhase;
  pick: SorryPick | null;
  card: SorryCard | null;
  cardBy: Seat | null;
  legs: [number, number];
  legIdx: number;
  afterAnim: "end" | "leg" | null;
  moves: SorryMove | null;
  moveId: number;
  cards: SeatCounters;
  kills: SeatCounters;
  swaps: SeatCounters;
  /** Wins per seat, kept across rematches. */
  scores: SeatCounters;
  winner: Seat | null;
  forcedCard: SorryCard | null;
  cheated: boolean;
  msg: string;
}

export type SorryHint =
  | { kind: "pawn"; pl: Seat; pi: number }
  | { kind: "split"; mode: "1+3" | "2+2" }
  | null;

export interface PawnTarget {
  pl: Seat;
  pi: number;
  kind: "movable" | "target";
}

export interface SorryResult {
  level: number;
  name: string;
  won: boolean;
  cheated: boolean;
  winner: Seat;
  cards: SeatCounters;
  kills: SeatCounters;
  swaps: SeatCounters;
  best: boolean;
  endless: boolean;
  campaignComplete: boolean;
}

export interface SorryEvents {
  onHud?: () => void;
  onResult?: (result: SorryResult) => void;
}

interface Progress {
  schema: number;
  unlocked: number;
  lastLevel: number;
  bestByLevel: Record<string, number>;
}

export function otherSeat(seat: Seat): Seat {
  return seat === 0 ? 1 : 0;
}

export function seatName(seat: Seat): string {
  return SEAT_LABELS[seat];
}

export class SorrySession {
  levelIndex = 1;
  level = levelConfig(1);
  state!: SorryState;
  hint: SorryHint = null;
  cheated = false;
  online: SorryOnlineBridge | null = null;

  private applyingOnline = false;
  private onlineEnded = false;
  private progress: Progress;
  private settled = false;
  private practice = false;
  private readonly events: SorryEvents;
  private readonly random: RandomFn;

  constructor(events: SorryEvents = {}, random: RandomFn = Math.random) {
    this.events = events;
    this.random = random;
    this.progress = loadProgress();
    // setup() emits no events: the scene is not assigned during construction.
    this.setup(Math.min(this.progress.lastLevel, this.progress.unlocked));
  }

  /* ------------------------------- read state ------------------------------ */

  get over(): boolean {
    return this.state.phase === "over";
  }

  get humanTurn(): boolean {
    if (this.online) return !this.over && this.state.turn === this.online.seat;
    return !this.over && this.state.turn === 0;
  }

  get aiTurn(): boolean {
    if (this.online) return false;
    return !this.over && this.state.turn === 1;
  }

  get onlineMode(): boolean {
    return this.online !== null;
  }

  get onlineSeat(): Seat {
    return this.online?.seat ?? 0;
  }

  /** Seats taking part right now: the room's seats online, seats 0-1 offline. */
  get seats(): Seat[] {
    const seats = this.online?.seats;
    if (!seats || seats.length === 0) return [0, 1];
    const unique = [...new Set(seats)].filter(isSeat).sort((a, b) => a - b);
    return unique.length > 0 ? unique : [0, 1];
  }

  setOnline(bridge: SorryOnlineBridge): void {
    this.online = bridge;
    this.events.onHud?.();
  }

  startOnline(): void {
    if (!this.online?.isHost) return;
    const scores: SeatCounters = this.state
      ? [this.state.scores[0], this.state.scores[1], this.state.scores[2], this.state.scores[3]]
      : [0, 0, 0, 0];
    this.setup(1, scores);
    this.state.msg = `Room ${this.online.code} - ${SEAT_LABELS[this.state.turn]} draws first.`;
    this.onlineEnded = false;
    this.online.publish(this.state);
    this.events.onHud?.();
  }

  applyOnlineAction(action: OnlineSorryAction, seat: Seat): void {
    if (!this.online?.isHost) return;
    if (action.type === "rematch") {
      if (this.over) this.startOnline();
      return;
    }
    if (!this.seats.includes(seat) || this.state.turn !== seat) return;

    this.applyingOnline = true;
    try {
      switch (action.type) {
        case "draw":
          this.draw();
          break;
        case "playCard":
          this.playCard();
          break;
        case "split":
          this.setSplit(action.mode);
          break;
        case "pick":
          this.pick(action.pl, action.pi);
          break;
        case "done":
          this.completeAnim();
          break;
        case "endTurn":
          this.endTurn();
          break;
      }
    } finally {
      this.applyingOnline = false;
    }
    this.online.publish(this.state);
  }

  applyPublishedState(state: SorryState): void {
    this.state = state;
    this.events.onHud?.();
    if (state.winner !== null && !this.onlineEnded) {
      this.onlineEnded = true;
      this.events.onResult?.({
        level: 0,
        name: `Room ${this.online?.code ?? ""}`,
        won: state.winner === this.onlineSeat,
        cheated: false,
        winner: state.winner,
        cards: state.cards,
        kills: state.kills,
        swaps: state.swaps,
        best: false,
        endless: false,
        campaignComplete: false,
      });
    } else if (state.winner === null) {
      this.onlineEnded = false;
    }
  }

  destroyOnline(): void {
    this.online = null;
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

  get endless(): boolean {
    return Boolean(this.level.endless);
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
    this.setup(index, undefined, true);
    this.events.onHud?.();
  }

  /* -------------------------------- gameplay ------------------------------- */

  draw(): boolean {
    const state = this.state;
    if (state.phase !== "draw" || state.winner !== null) return false;
    if (this.online && !this.applyingOnline) {
      this.online.send({ type: "draw" });
      return true;
    }
    const seat = state.turn;
    const deck = state.level.deck;
    let card: SorryCard;
    if (seat === 0 && state.forcedCard) {
      card = state.forcedCard;
      state.forcedCard = null;
    } else {
      card = deck[Math.floor(this.random() * deck.length)] ?? { t: "n", v: 1 };
    }
    state.cards[seat] += 1;
    state.card = { ...card };
    state.cardBy = seat;
    state.phase = "reveal";
    state.pick = null;
    state.moves = null;
    state.msg = `${SEAT_LABELS[seat]} drew ${cardName(card)}.`;
    state.seq += 1;
    return true;
  }

  playCard(): boolean {
    const state = this.state;
    if (state.phase !== "reveal" || !state.card || state.winner !== null) return false;
    if (this.online && !this.applyingOnline) {
      this.online.send({ type: "playCard" });
      return true;
    }
    const seat = state.turn;
    const rivals = this.rivals(seat);
    const card = state.card;
    if (card.t === "n") {
      state.phase = "choose";
      state.pick = { kind: "n", v: card.v };
      state.msg = `${SEAT_LABELS[seat]}: pick a pawn to advance ${card.v}.`;
    } else if (card.t === "swipe") {
      if (!hasLoopPawns(state.pawns[seat]) || !rivals.some((foe) => hasLoopPawns(state.pawns[foe]))) {
        return this.discard("Swipe needs both sides on the track");
      }
      state.phase = "choose";
      state.pick = { kind: "swipe" };
      state.msg = "Swipe - pick your pawn to swap with the nearest foe.";
    } else if (card.t === "sorry") {
      if (!rivals.some((foe) => state.pawns[foe].some(isPawnOnBoard))) {
        return this.discard("Sorry needs a foe pawn on the board");
      }
      state.phase = "choose";
      state.pick = { kind: "sorry" };
      state.msg = "Sorry - pick a foe pawn to send back to its pen.";
    } else {
      state.phase = "splitpick";
      state.msg = "Split 4 - pick 1+3 or 2+2.";
    }
    state.seq += 1;
    return true;
  }

  setSplit(mode: string): boolean {
    const state = this.state;
    if (state.phase !== "splitpick") return false;
    if (mode !== "1+3" && mode !== "3+1" && mode !== "2+2") return false;
    if (this.online && !this.applyingOnline) {
      this.online.send({ type: "split", mode });
      return true;
    }
    state.legs = mode === "1+3" ? [1, 3] : mode === "3+1" ? [3, 1] : [2, 2];
    state.legIdx = 0;
    state.phase = "leg";
    state.msg = `Split - pick the first pawn (advance ${state.legs[0]}).`;
    state.seq += 1;
    return true;
  }

  pick(pl: Seat, pi: number): boolean {
    const state = this.state;
    if (state.winner !== null || pi < 0 || pi >= PAWNS_PER_SEAT) return false;
    if (this.online && !this.applyingOnline) {
      this.online.send({ type: "pick", pl, pi });
      return true;
    }
    const seat = state.turn;
    if (state.phase === "choose" && state.pick) {
      const pick = state.pick;
      if (pick.kind === "sorry") {
        if (pl === seat || !this.seats.includes(pl)) return false;
        const progress = state.pawns[pl][pi] ?? -1;
        if (!isPawnOnBoard(progress)) return false;
        return this.kill(seat, pl, pi);
      }
      if (pl !== seat) return false;
      const progress = state.pawns[seat][pi] ?? -1;
      if (pick.kind === "n") {
        if (progress === HOME_PROGRESS) return false;
        return this.commitMove(seat, pi, movePath(progress, pick.v ?? 1), "end");
      }
      if (pick.kind === "swipe") {
        if (progress < 0 || progress > 39) return false;
        const target = nearestRival(state.pawns, seat, pi);
        if (!target) return false;
        return this.swap(seat, pi, target.seat, target.pi);
      }
    } else if (state.phase === "leg") {
      if (pl !== seat) return false;
      const progress = state.pawns[seat][pi] ?? -1;
      if (progress === HOME_PROGRESS) return false;
      const amount = state.legs[state.legIdx] ?? 2;
      state.legIdx += 1;
      return this.commitMove(seat, pi, movePath(progress, amount), state.legIdx < 2 ? "leg" : "end");
    }
    return false;
  }

  /** Called by the scene once the pawn animation has played out. */
  completeAnim(): boolean {
    const state = this.state;
    if (state.phase !== "anim") return false;
    if (this.online && !this.applyingOnline) {
      this.online.send({ type: "done" });
      return true;
    }
    const mover = state.turn;
    if (isWin(state.pawns[mover])) {
      this.gameOver(mover);
      return true;
    }
    if (state.afterAnim === "leg") {
      state.phase = "leg";
      state.msg = `Split - pick the next pawn (advance ${state.legs[state.legIdx] ?? 0}).`;
      state.seq += 1;
      return true;
    }
    return this.endTurn();
  }

  endTurn(): boolean {
    const state = this.state;
    if (state.winner !== null) return false;
    if (this.online && !this.applyingOnline) {
      this.online.send({ type: "endTurn" });
      return true;
    }
    state.turn = nextSeat(state.turn, this.seats);
    state.phase = "draw";
    state.card = null;
    state.cardBy = null;
    state.pick = null;
    state.moves = null;
    state.afterAnim = null;
    state.legIdx = 0;
    state.msg = `${SEAT_LABELS[state.turn]}'s turn - draw a card.`;
    state.seq += 1;
    return true;
  }

  /* ----------------------------------- AI ---------------------------------- */

  aiStep(): boolean {
    if (this.online) return false;
    const state = this.state;
    if (state.winner !== null || state.turn !== 1) return false;
    switch (state.phase) {
      case "draw":
        return this.draw();
      case "reveal":
        return this.playCard();
      case "choose":
        return this.aiChoose();
      case "splitpick": {
        const mode = bestSplit(state.pawns[1], state.level.ai, this.random);
        return this.setSplit(splitModeKey(mode));
      }
      case "leg": {
        const candidate = bestPawn(state.pawns[1], state.legs[state.legIdx] ?? 2, state.level.ai, this.random);
        return candidate ? this.pick(1, candidate.pi) : this.endTurn();
      }
      default:
        return false;
    }
  }

  private aiChoose(): boolean {
    const state = this.state;
    const pick = state.pick;
    if (!pick) return false;
    if (pick.kind === "n") {
      const candidate = bestPawn(state.pawns[1], pick.v ?? 1, state.level.ai, this.random);
      if (candidate) return this.pick(1, candidate.pi);
      return this.endTurn();
    }
    if (pick.kind === "swipe") {
      const choice = bestSwipe(state.pawns, 1);
      if (choice) return this.swap(1, choice.pi, 0, choice.j);
      return this.discard("Blue: no profitable swap");
    }
    let target = -1;
    let lead = -1;
    for (let index = 0; index < PAWNS_PER_SEAT; index += 1) {
      const progress = state.pawns[0][index] ?? -1;
      if (isPawnOnBoard(progress) && progress > lead) {
        lead = progress;
        target = index;
      }
    }
    if (target >= 0) return this.kill(1, 0, target);
    return this.discard("Blue: no target");
  }

  /* ---------------------------------- hint --------------------------------- */

  showHint(): SorryHint {
    if (this.online) return null;
    this.hint = this.computeHint();
    return this.hint;
  }

  clearHint(): void {
    this.hint = null;
  }

  private computeHint(): SorryHint {
    const state = this.state;
    if (state.winner !== null || state.turn !== 0) return null;
    if (state.phase === "choose" && state.pick) {
      if (state.pick.kind === "n") {
        const candidate = bestPawn(state.pawns[0], state.pick.v ?? 1, state.level.ai, () => 0);
        return candidate ? { kind: "pawn", pl: 0, pi: candidate.pi } : null;
      }
      if (state.pick.kind === "swipe") {
        const choice = bestSwipe(state.pawns, 0);
        return choice ? { kind: "pawn", pl: 0, pi: choice.pi } : null;
      }
      let target = -1;
      let lead = -1;
      for (let index = 0; index < PAWNS_PER_SEAT; index += 1) {
        const progress = state.pawns[1][index] ?? -1;
        if (isPawnOnBoard(progress) && progress > lead) {
          lead = progress;
          target = index;
        }
      }
      return target >= 0 ? { kind: "pawn", pl: 1, pi: target } : null;
    }
    if (state.phase === "splitpick") {
      const mode = bestSplit(state.pawns[0], state.level.ai, () => 0, UI_SPLIT_MODES);
      return { kind: "split", mode: splitModeKey(mode) === "2+2" ? "2+2" : "1+3" };
    }
    if (state.phase === "leg") {
      const candidate = bestPawn(state.pawns[0], state.legs[state.legIdx] ?? 2, state.level.ai, () => 0);
      return candidate ? { kind: "pawn", pl: 0, pi: candidate.pi } : null;
    }
    return null;
  }

  /* --------------------------------- targets -------------------------------- */

  /** Pawns the human may tap right now (own movable pawns or Sorry targets). */
  targets(): PawnTarget[] {
    const state = this.state;
    const out: PawnTarget[] = [];
    const seat = this.onlineSeat;
    if (state.winner !== null || state.turn !== seat) return out;
    if (state.phase === "choose" && state.pick) {
      const pick = state.pick;
      if (pick.kind === "sorry") {
        for (const foe of this.rivals(seat)) {
          for (let index = 0; index < PAWNS_PER_SEAT; index += 1) {
            if (isPawnOnBoard(state.pawns[foe][index] ?? -1)) {
              out.push({ pl: foe, pi: index, kind: "target" });
            }
          }
        }
      } else if (pick.kind === "swipe") {
        for (let index = 0; index < PAWNS_PER_SEAT; index += 1) {
          const progress = state.pawns[seat][index] ?? -1;
          if (progress >= 0 && progress <= 39) out.push({ pl: seat, pi: index, kind: "movable" });
        }
      } else {
        for (let index = 0; index < PAWNS_PER_SEAT; index += 1) {
          if ((state.pawns[seat][index] ?? -1) !== HOME_PROGRESS) {
            out.push({ pl: seat, pi: index, kind: "movable" });
          }
        }
      }
    } else if (state.phase === "leg") {
      for (let index = 0; index < PAWNS_PER_SEAT; index += 1) {
        if ((state.pawns[seat][index] ?? -1) !== HOME_PROGRESS) {
          out.push({ pl: seat, pi: index, kind: "movable" });
        }
      }
    }
    return out;
  }

  /* --------------------------------- cheats -------------------------------- */

  armCard(card: SorryCard): void {
    if (this.online || this.over) return;
    this.state.forcedCard = { ...card };
    this.cheated = true;
    this.state.cheated = true;
    this.state.msg = `Cheat - next card: ${cardName(card)}.`;
    this.state.seq += 1;
  }

  warpHome(index: number): boolean {
    if (this.online || this.over || index < 0 || index >= PAWNS_PER_SEAT) return false;
    const state = this.state;
    const from = state.pawns[0][index] ?? -1;
    state.pawns[0][index] = HOME_PROGRESS;
    state.moves = {
      id: state.moveId + 1,
      list: [{ pl: 0, pi: index, from, path: [HOME_PROGRESS] }],
    };
    state.moveId += 1;
    this.cheated = true;
    state.cheated = true;
    if (isWin(state.pawns[0])) {
      this.gameOver(0);
    } else {
      state.msg = `Cheat - pawn ${index + 1} warped home.`;
      state.seq += 1;
    }
    return true;
  }

  resetFoe(): boolean {
    if (this.online || this.over) return false;
    const state = this.state;
    const before = [state.pawns[1][0] ?? -1, state.pawns[1][1] ?? -1, state.pawns[1][2] ?? -1];
    state.pawns[1] = [-1, -1, -1];
    state.moves = {
      id: state.moveId + 1,
      list: before.map((from, index) => ({ pl: 1 as Seat, pi: index, from, path: [-1] })),
    };
    state.moveId += 1;
    this.cheated = true;
    state.cheated = true;
    if (state.phase === "choose" && state.pick?.kind === "sorry") {
      this.discard("No Blue pawns left");
    } else {
      state.msg = "Cheat - all Blue pawns back to the pen.";
      state.seq += 1;
    }
    return true;
  }

  skipFoe(): boolean {
    if (this.online) return false;
    const state = this.state;
    if (this.over || state.turn !== 1 || state.phase === "anim") return false;
    this.cheated = true;
    state.cheated = true;
    state.msg = "Cheat - Blue turn skipped.";
    return this.endTurn();
  }

  winInstantly(): boolean {
    if (this.online || this.over) return false;
    const state = this.state;
    state.pawns[0] = [HOME_PROGRESS, HOME_PROGRESS, HOME_PROGRESS];
    this.cheated = true;
    state.cheated = true;
    this.gameOver(0);
    return true;
  }

  /* -------------------------------- internals ------------------------------ */

  private rivals(seat: Seat): Seat[] {
    return this.seats.filter((other) => other !== seat);
  }

  private setup(index: number, scores: SeatCounters = [0, 0, 0, 0], practice = false): void {
    this.levelIndex = Math.max(1, Math.floor(index));
    this.level = levelConfig(this.levelIndex);
    this.hint = null;
    this.cheated = practice;
    this.practice = practice;
    this.settled = false;
    const starts: SeatPawns = [
      this.level.starts[0].slice(),
      this.level.starts[1].slice(),
      [-1, -1, -1],
      [-1, -1, -1],
    ];
    const seats = this.seats;
    const first = seats.includes(this.level.first) ? this.level.first : (seats[0] ?? 0);
    this.state = {
      seq: 0,
      level: this.level,
      pawns: starts,
      turn: first,
      phase: "draw",
      pick: null,
      card: null,
      cardBy: null,
      legs: [2, 2],
      legIdx: 0,
      afterAnim: null,
      moves: null,
      moveId: 0,
      cards: [0, 0, 0, 0],
      kills: [0, 0, 0, 0],
      swaps: [0, 0, 0, 0],
      scores,
      winner: null,
      forcedCard: null,
      cheated: false,
      msg: `Level ${this.levelIndex}: ${this.level.name} - ${SEAT_LABELS[first]} goes first.`,
    };
    if (practice) return;
    this.progress.lastLevel = this.levelIndex;
    saveProgress(this.progress);
  }

  private discard(reason: string): boolean {
    const state = this.state;
    state.phase = "discard";
    state.pick = null;
    state.msg = `${reason} - card discarded.`;
    state.seq += 1;
    return true;
  }

  private commitMove(seat: Seat, pi: number, path: number[], after: "end" | "leg"): boolean {
    const state = this.state;
    const from = state.pawns[seat][pi] ?? -1;
    const fin = path[path.length - 1];
    if (fin === undefined) return false;
    state.pawns[seat][pi] = fin;
    state.moveId += 1;
    state.moves = { id: state.moveId, list: [{ pl: seat, pi, from, path }] };
    state.afterAnim = after;
    state.phase = "anim";
    state.pick = null;
    state.msg =
      after === "leg"
        ? `${SEAT_LABELS[seat]} split: advance ${path.length}.`
        : `${SEAT_LABELS[seat]} advances ${path.length}.`;
    state.seq += 1;
    return true;
  }

  private swap(seat: Seat, pi: number, foe: Seat, j: number): boolean {
    const state = this.state;
    const myProgress = state.pawns[seat][pi] ?? -1;
    const foeProgress = state.pawns[foe][j] ?? -1;
    const mine = trackCell(seat, myProgress);
    const theirs = trackCell(foe, foeProgress);
    const a = (theirs - SEAT_START[seat] + 40) % 40;
    const b = (mine - SEAT_START[foe] + 40) % 40;
    state.pawns[seat][pi] = a;
    state.pawns[foe][j] = b;
    state.swaps[seat] += 1;
    state.moveId += 1;
    state.moves = {
      id: state.moveId,
      list: [
        { pl: seat, pi, from: myProgress, path: [a] },
        { pl: foe, pi: j, from: foeProgress, path: [b] },
      ],
    };
    state.afterAnim = "end";
    state.phase = "anim";
    state.pick = null;
    state.msg = `Swipe - ${SEAT_LABELS[seat]} swaps with ${SEAT_LABELS[foe]}.`;
    state.seq += 1;
    return true;
  }

  private kill(seat: Seat, foe: Seat, j: number): boolean {
    const state = this.state;
    const from = state.pawns[foe][j] ?? -1;
    state.pawns[foe][j] = -1;
    state.kills[seat] += 1;
    state.moveId += 1;
    state.moves = { id: state.moveId, list: [{ pl: foe, pi: j, from, path: [-1] }] };
    state.afterAnim = "end";
    state.phase = "anim";
    state.pick = null;
    state.msg = `Sorry - ${SEAT_LABELS[foe]} pawn back to the pen.`;
    state.seq += 1;
    return true;
  }

  private gameOver(winner: Seat): void {
    const state = this.state;
    if (state.winner !== null) return;
    state.phase = "over";
    state.winner = winner;
    state.pick = null;
    state.scores[winner] += 1;
    if (this.online) {
      state.seq += 1;
      return;
    }

    const humanWon = winner === 0;
    let best = false;
    if (humanWon && !this.practice) {
      this.progress.unlocked = Math.max(this.progress.unlocked, this.levelIndex + 1);
      this.progress.lastLevel = Math.min(9999, this.levelIndex + 1);
      if (!this.cheated) {
        const key = String(this.levelIndex);
        const previous = this.progress.bestByLevel[key] ?? 0;
        if (previous === 0 || state.cards[0] < previous) {
          this.progress.bestByLevel[key] = state.cards[0];
          best = true;
        }
      }
      saveProgress(this.progress);
      state.msg = `${SEAT_LABELS[winner]} wins! Level ${this.levelIndex + 1} unlocked.`;
    } else {
      state.msg = `${SEAT_LABELS[winner]} wins!`;
    }
    state.seq += 1;

    if (this.settled) return;
    this.settled = true;
    this.events.onResult?.({
      level: this.levelIndex,
      name: this.level.name,
      won: humanWon,
      cheated: this.cheated,
      winner,
      cards: state.cards,
      kills: state.kills,
      swaps: state.swaps,
      best,
      endless: this.endless,
      campaignComplete: humanWon && !this.cheated && this.levelIndex >= 100,
    });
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
      const cards = Math.floor(Number(value) || 0);
      if (cards > 0) bestByLevel[key] = cards;
    }
    const unlocked = Math.max(1, Math.min(9999, Math.floor(Number(raw.unlocked) || 1)));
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

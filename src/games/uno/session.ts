/*
 * Uno session: campaign level, bot turns, cheats, 2-player pass & play
 * handoff and saved progress. Rules/AI live in logic.ts.
 * Progress uses the gamespace.v2 namespace; legacy uno* keys are ignored.
 */
import {
  type RandomFn,
  type UnoCard,
  type UnoColor,
  type UnoState,
  type UnoWinReason,
  aiPick,
  applyDraw,
  applyPlay,
  botPlay,
  canPlay,
  createRound,
  drawInto,
  topCard,
} from "./logic";
import {
  CAMPAIGN_LEVELS,
  SKILL_LABEL,
  type UnoLevel,
  levelConfig,
  levelLabel,
} from "./levels";
import {
  type UnoOnlineAction,
  type UnoOnlineBridge,
  mergeOwnHand,
} from "./online";

const STORAGE_KEY = "gamespace.v2.uno";
const SCHEMA = 1;

export interface UnoResult {
  level: number;
  name: string;
  endless: boolean;
  campaign: boolean;
  twoPlayer: boolean;
  online: boolean;
  win: boolean;
  winner: number | null;
  winnerName: string | null;
  reason: UnoWinReason | null;
  best: boolean;
  cheated: boolean;
  clearedCampaign: boolean;
}

export interface UnoEvents {
  onHud?: () => void;
  onRoundEnd?: (result: UnoResult) => void;
}

interface Progress {
  schema: number;
  unlocked: number;
  bestLevel: number;
}

export class UnoSession {
  levelIndex = 1;
  level: UnoLevel = levelConfig(1);
  state!: UnoState;
  twoPlayer = false;
  /** Human seat whose hand is shown in pass & play. */
  viewer: 0 | 1 = 0;
  /** True while the pass-device shield should cover the next hand. */
  handoffPending = false;
  cheats = { reveal: false, freePlay: false };
  assisted = false;
  lastResult: UnoResult | null = null;
  online: UnoOnlineBridge | null = null;

  private onlineEnded = false;
  private onlineRound = 0;
  private progress: Progress;
  private readonly events: UnoEvents;
  private readonly random: RandomFn;

  constructor(events: UnoEvents = {}, random: RandomFn = Math.random) {
    this.events = events;
    this.random = random;
    this.progress = loadProgress();
    // Silent setup: the scene is not assigned yet, so no HUD/round events.
    this.startLevel(this.progress.unlocked);
  }

  /* ------------------------------- read state ------------------------------ */

  get mySeat(): number {
    if (this.online) return this.online.seat;
    return this.twoPlayer ? this.viewer : 0;
  }

  get hand(): UnoCard[] {
    return this.state.players[this.mySeat]?.hand ?? [];
  }

  get over(): boolean {
    return this.state.phase === "over";
  }

  get turnIsHuman(): boolean {
    if (this.online) return !this.over && this.state.turn === this.online.seat;
    if (this.over || this.handoffPending) return false;
    return this.isHumanSeat(this.state.turn);
  }

  get needsAi(): boolean {
    if (this.online) return false;
    return !this.over && !this.isHumanSeat(this.state.turn);
  }

  get onlineMode(): boolean {
    return this.online !== null;
  }

  get levelChip(): string {
    return this.online ? "Online" : levelLabel(this.levelIndex);
  }

  get skillLabel(): string {
    if (this.online) return `${this.online.playerCount}P online`;
    if (this.twoPlayer) return "2P pass & play";
    return `${SKILL_LABEL[this.level.skill] ?? "Smart"} bots`;
  }

  get objectiveLabel(): string {
    return this.level.objective;
  }

  get bestLabel(): string {
    if (this.online) return `P${this.online.seat + 1}`;
    return this.progress.bestLevel > 0 ? String(this.progress.bestLevel) : "\u2014";
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get bestLevel(): number {
    return this.progress.bestLevel;
  }

  isHumanSeat(seat: number): boolean {
    if (this.online) return seat === this.online.seat;
    if (this.twoPlayer) return seat === 0 || seat === 1;
    return seat === 0;
  }

  playerName(seat: number): string {
    return this.state.players[seat]?.name ?? `Player ${seat + 1}`;
  }

  legalIndexes(): number[] {
    if (!this.turnIsHuman) return [];
    const me = this.state.players[this.mySeat];
    if (!me) return [];
    const top = topCard(this.state);
    const indexes: number[] = [];
    me.hand.forEach((card, index) => {
      if (this.cheats.freePlay || canPlay(card, top, this.state.currentColor)) indexes.push(index);
    });
    return indexes;
  }

  /** Best card to play, used by the hint action. */
  hintIndex(): number | null {
    if (!this.turnIsHuman) return null;
    const me = this.state.players[this.mySeat];
    if (!me) return null;
    let oppMin = 99;
    for (let seat = 0; seat < this.state.players.length; seat += 1) {
      if (seat === this.mySeat) continue;
      const other = this.state.players[seat];
      if (other) oppMin = Math.min(oppMin, other.hand.length);
    }
    const pick = aiPick(me.hand, topCard(this.state), this.state.currentColor, oppMin, 2);
    return pick >= 0 ? pick : null;
  }

  /* -------------------------------- lifecycle ------------------------------ */

  /** Loads a campaign level silently; the caller refreshes the view. */
  startLevel(index: number): void {
    if (this.online) return;
    this.levelIndex = Math.max(1, Math.floor(index) || 1);
    this.level = levelConfig(this.levelIndex);
    this.assisted = false;
    this.lastResult = null;
    this.cheats = { reveal: false, freePlay: false };
    this.handoffPending = false;
    this.viewer = 0;
    this.state = createRound({
      seed: this.level.seed,
      nPlayers: this.level.players,
      skill: this.level.skill,
      names: this.playerNames(),
      humanSeats: this.twoPlayer ? [0, 1] : [0],
    });
    this.state.lastAction = `${this.level.name} - ${this.playerName(this.state.starter)} goes first`;
    if (this.twoPlayer && this.isHumanSeat(this.state.turn)) {
      this.viewer = this.state.turn === 1 ? 1 : 0;
      this.handoffPending = true;
    }
  }

  restart(): void {
    if (this.online) {
      if (this.over) this.online.send({ type: "rematch" });
      return;
    }
    this.startLevel(this.levelIndex);
    this.events.onHud?.();
  }

  next(): void {
    this.startLevel(this.levelIndex + 1);
    this.events.onHud?.();
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    if (this.online) return;
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.startLevel(1);
    this.events.onHud?.();
  }

  setTwoPlayer(on: boolean): void {
    if (this.online) return;
    if (on === this.twoPlayer) return;
    this.twoPlayer = on;
    this.startLevel(this.levelIndex);
    this.events.onHud?.();
  }

  /** Pass & play: the next player tapped Ready on the shield. */
  confirmHandoff(): void {
    this.handoffPending = false;
    this.events.onHud?.();
  }

  /* --------------------------------- online -------------------------------- */

  setOnline(bridge: UnoOnlineBridge): void {
    this.online = bridge;
    this.twoPlayer = false;
    this.handoffPending = false;
    this.onlineEnded = false;
    this.events.onHud?.();
  }

  /** Host starts (or rematches) an online round. */
  startOnlineRound(): void {
    const bridge = this.online;
    if (!bridge?.isHost) return;
    this.onlineRound += 1;
    const names = bridge.names.length ? bridge.names : ["P1", "P2", "P3", "P4"];
    const nPlayers = Math.max(2, Math.min(4, bridge.playerCount || names.length));
    this.state = createRound({
      seed: Math.floor(this.random() * 2147483647) + this.onlineRound,
      nPlayers,
      skill: 1,
      names: names.slice(0, nPlayers),
      humanSeats: names.slice(0, nPlayers).map((_, seat) => seat),
    });
    this.state.lastAction = `Room ${bridge.code} - ${this.playerName(this.state.starter)} goes first`;
    this.onlineEnded = false;
    bridge.publish(this.state);
    this.events.onHud?.();
  }

  /** Host applies a guest (or its own) action, then republishes. */
  applyOnlineAction(action: UnoOnlineAction, fromSeat: number): void {
    const bridge = this.online;
    if (!bridge?.isHost) return;
    if (action.type === "rematch") {
      if (this.over) this.startOnlineRound();
      return;
    }
    if (this.over || this.state.turn !== fromSeat) return;

    if (action.type === "play") {
      const player = this.state.players[fromSeat];
      const card = player?.hand[action.index];
      if (!card) return;
      if (!canPlay(card, topCard(this.state), this.state.currentColor)) return;
      const next = applyPlay(this.state, fromSeat, action.index, {
        ...(action.color ? { color: action.color } : {}),
        random: this.random,
      });
      if (!next) return;
      this.state = next;
    } else {
      const next = applyDraw(this.state, fromSeat, this.random);
      if (!next) return;
      this.state = next;
    }
    this.afterOnlineAction();
  }

  /** Guest receives the redacted public state plus its private hand. */
  applyPublishedState(publicState: UnoState, ownHand: UnoCard[]): void {
    if (!this.online || this.online.isHost) return;
    this.state = mergeOwnHand(publicState, this.online.seat, ownHand);
    if (this.state.phase === "over") {
      this.endOnlineRound();
    } else {
      this.onlineEnded = false;
      this.events.onHud?.();
    }
  }

  private afterOnlineAction(): void {
    if (this.over) this.endOnlineRound();
    else this.online?.publish(this.state);
    this.events.onHud?.();
  }

  private endOnlineRound(): void {
    const bridge = this.online;
    if (!bridge) return;
    if (bridge.isHost) bridge.publish(this.state);
    if (this.onlineEnded) return;
    this.onlineEnded = true;

    const winner = this.state.winner;
    const result: UnoResult = {
      level: 0,
      name: `Room ${bridge.code}`,
      endless: false,
      campaign: false,
      twoPlayer: false,
      online: true,
      win: winner === this.mySeat,
      winner,
      winnerName: winner === null ? null : this.playerName(winner),
      reason: this.state.winReason,
      best: false,
      cheated: false,
      clearedCampaign: false,
    };
    this.lastResult = result;
    this.events.onHud?.();
    this.events.onRoundEnd?.(result);
  }

  /* -------------------------------- gameplay ------------------------------- */

  playCard(index: number, color?: UnoColor): boolean {
    if (!this.turnIsHuman) return false;
    if (this.online) {
      const card = this.hand[index];
      if (!card) return false;
      if (!canPlay(card, topCard(this.state), this.state.currentColor)) return false;
      this.online.send({ type: "play", index, ...(color ? { color } : {}) });
      return true;
    }
    const next = applyPlay(this.state, this.mySeat, index, {
      color,
      free: this.cheats.freePlay,
      random: this.random,
    });
    if (!next) return false;
    this.state = next;
    this.afterAction();
    return true;
  }

  drawCard(): boolean {
    if (!this.turnIsHuman) return false;
    if (this.online) {
      this.online.send({ type: "draw" });
      return true;
    }
    const next = applyDraw(this.state, this.mySeat, this.random);
    if (!next) return false;
    this.state = next;
    this.afterAction();
    return true;
  }

  /** Advances one bot turn. Returns false when it is not a bot's turn. */
  botStep(): boolean {
    if (this.online) return false;
    if (this.over || this.isHumanSeat(this.state.turn)) return false;
    const next = botPlay(this.state, this.state.turn, this.random);
    if (!next) return false;
    this.state = next;
    this.afterAction();
    return true;
  }

  private playerNames(): string[] {
    if (this.twoPlayer) return ["P1", "P2", "Bot Ada", "Bot Ben"];
    return ["You", "Ada", "Ben", "Cleo"];
  }

  private afterAction(): void {
    if (this.over) {
      this.endRound();
      return;
    }
    if (this.twoPlayer && this.isHumanSeat(this.state.turn) && this.state.turn !== this.viewer) {
      this.viewer = this.state.turn === 1 ? 1 : 0;
      this.handoffPending = true;
    }
    this.events.onHud?.();
  }

  /* --------------------------------- cheats -------------------------------- */

  toggleReveal(): boolean {
    if (this.online || this.twoPlayer) return false;
    this.cheats.reveal = !this.cheats.reveal;
    if (this.cheats.reveal) this.assisted = true;
    this.events.onHud?.();
    return this.cheats.reveal;
  }

  toggleFreePlay(): boolean {
    if (this.online || this.twoPlayer) return false;
    this.cheats.freePlay = !this.cheats.freePlay;
    if (this.cheats.freePlay) this.assisted = true;
    this.events.onHud?.();
    return this.cheats.freePlay;
  }

  addWild(): boolean {
    if (this.online || this.twoPlayer || this.over) return false;
    const me = this.state.players[this.mySeat];
    if (!me) return false;
    me.hand.push({ color: "wild", kind: "wild" });
    me.calledUno = me.hand.length === 1;
    this.assisted = true;
    this.state = { ...this.state, lastAction: "Cheat: a Wild appears in your hand" };
    this.events.onHud?.();
    return true;
  }

  burnThree(): boolean {
    if (this.online || this.twoPlayer || this.over) return false;
    const me = this.state.players[this.mySeat];
    if (!me) return false;
    const burn = Math.min(3, me.hand.length - 1);
    if (burn <= 0) return false;
    me.hand.splice(0, burn);
    me.calledUno = me.hand.length === 1;
    this.assisted = true;
    this.state = { ...this.state, lastAction: `Cheat: burned ${burn} card${burn === 1 ? "" : "s"}` };
    this.events.onHud?.();
    return true;
  }

  taxBots(): boolean {
    if (this.online || this.twoPlayer || this.over) return false;
    for (let seat = 0; seat < this.state.nPlayers; seat += 1) {
      if (seat === this.mySeat) continue;
      this.state = drawInto(this.state, seat, 2, this.random);
    }
    this.assisted = true;
    this.state = { ...this.state, lastAction: "Cheat: every bot draws 2" };
    this.events.onHud?.();
    return true;
  }

  instantWin(): boolean {
    if (this.online || this.twoPlayer || this.over) return false;
    const seat = this.mySeat;
    const players = this.state.players.map((player, index) =>
      index === seat ? { ...player, hand: [], calledUno: false } : player,
    );
    this.assisted = true;
    this.state = {
      ...this.state,
      players,
      phase: "over",
      winner: seat,
      winReason: "cheat",
      lastAction: "Cheat: instant win",
    };
    this.endRound();
    return true;
  }

  /* -------------------------------- internals ------------------------------ */

  private endRound(): void {
    const state = this.state;
    const campaign = !this.twoPlayer;
    const win = state.winner !== null && (this.twoPlayer ? this.isHumanSeat(state.winner) : state.winner === 0);
    const clearedCampaign = campaign && win && this.levelIndex === CAMPAIGN_LEVELS;
    let best = false;

    if (campaign && win && !this.assisted) {
      if (this.levelIndex > this.progress.bestLevel) {
        this.progress.bestLevel = this.levelIndex;
        best = true;
      }
      this.progress.unlocked = Math.max(this.progress.unlocked, this.levelIndex + 1);
      saveProgress(this.progress);
    }

    const winner = state.winner;
    const result: UnoResult = {
      level: this.levelIndex,
      name: this.level.name,
      endless: Boolean(this.level.endless),
      campaign,
      twoPlayer: this.twoPlayer,
      online: false,
      win,
      winner,
      winnerName: winner === null ? null : this.playerName(winner),
      reason: state.winReason,
      best,
      cheated: this.assisted,
      clearedCampaign,
    };
    this.lastResult = result;
    this.events.onHud?.();
    this.events.onRoundEnd?.(result);
  }
}

/* --------------------------------- progress -------------------------------- */

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, bestLevel: 0 };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null",
    ) as Partial<Progress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.floor(Number(raw.unlocked) || 1)),
      bestLevel: Math.max(0, Math.floor(Number(raw.bestLevel) || 0)),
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

/*
 * Clash Tactic session: stage lifecycle (deploy -> battle -> result), shop,
 * board/bench placement, merges, bot deployment, campaign progress and
 * cheats. Rules and the battle simulation live in logic.ts; the Phaser scene
 * only renders this state and forwards input.
 *
 * Progress uses the gamespace.v2 namespace; legacy clashTacticCampaignV1 /
 * clashTacticBest keys are intentionally ignored (progress is reset).
 */
import type { RoomContext } from "../../core/rooms/types";
import { OnlineTurnRoom } from "../../core/rooms/turn-room";
import {
  BENCH_MAX,
  BATTLE_SECONDS,
  COLS,
  DEPLOY_SECONDS,
  ENEMY_ROWS,
  LEVEL_TOTAL,
  MAX_UNIT_LEVEL,
  PLAYER_ROW_START,
  START_HP,
  type ClashTacticLevelData,
  type PlayerState,
  type Unit,
  type UnitId,
  addUnitToBoard,
  allOwnedUnits,
  applyMerges,
  clamp,
  countBoardUnits,
  createPlayer,
  damageForLoss,
  effectiveStats,
  findMerge,
  firstBenchSlot,
  firstBoardSlot,
  hydrateUnit,
  makeShop,
  makeUnit,
  removeOwnedUnit,
  seededRand,
  sellValue,
  simulateBattle,
  stars,
  traitBonuses,
  unitCapForRound,
  unitDef,
} from "./logic";
import { levelConfig } from "./levels";
import {
  ONLINE_MAX_ROUNDS,
  type OnlineClashAction,
  type OnlineClashState,
  applyOnlineClash,
  createOnlineClashState,
  onlineOpponent,
  onlineStandings,
} from "./online";

const STORAGE_KEY = "gamespace.v2.clash-tactic";
const SCHEMA = 1;
const MAX_LEVEL = 9999;

export type Phase = "deploy" | "battle" | "won" | "lost";

export type CheatAction = "elixir" | "spawn" | "maxlevel" | "enemy" | "unlock";

export interface Selected {
  type: "board" | "bench";
  uid: string;
}

export type TapKind = "select" | "deselect" | "move" | "buy" | "sell" | "merge" | "none";

export interface TapOutcome {
  kind: TapKind;
  message?: string;
}

export interface ClashResult {
  win: boolean;
  level: number;
  name: string;
  endless: boolean;
  rounds: number;
  maxRounds: number;
  playerHp: number;
  playerHpMax: number;
  enemyHp: number;
  enemyHpMax: number;
  score: number;
  best: number;
  unlocked: number;
  message: string;
}

export interface ClashTacticEvents {
  onHud?: () => void;
  onResult?: (result: ClashResult) => void;
}

export interface SessionOptions {
  random?: () => number;
}

interface Progress {
  schema: number;
  maxUnlocked: number;
  lastLevel: number;
  cleared: number;
  bestScore: number;
  wins: number;
  losses: number;
}

function freshProgress(): Progress {
  return { schema: SCHEMA, maxUnlocked: 1, lastLevel: 1, cleared: 0, bestScore: 0, wins: 0, losses: 0 };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null",
    ) as Partial<Progress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      maxUnlocked: clamp(Math.floor(Number(raw.maxUnlocked) || 1), 1, MAX_LEVEL),
      lastLevel: clamp(Math.floor(Number(raw.lastLevel) || 1), 1, MAX_LEVEL),
      cleared: Math.max(0, Math.floor(Number(raw.cleared) || 0)),
      bestScore: Math.max(0, Math.floor(Number(raw.bestScore) || 0)),
      wins: Math.max(0, Math.floor(Number(raw.wins) || 0)),
      losses: Math.max(0, Math.floor(Number(raw.losses) || 0)),
    };
  } catch {
    return freshProgress();
  }
}

/** Stable room seed so every host starts from the same deterministic RNG. */
function seedFromCode(code: string): number {
  let hash = 2166136261;
  for (let index = 0; index < code.length; index += 1) {
    hash ^= code.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0 || 1;
}

/** Detached view of a seat so the scene can never mutate the authoritative state. */
function copyPlayer(player: PlayerState, id: string, name: string): PlayerState {
  return {
    ...player,
    id,
    name,
    board: player.board.map((entry) => ({ x: entry.x, y: entry.y, unit: { ...entry.unit } })),
    bench: player.bench.map((entry) => ({ slot: entry.slot, unit: { ...entry.unit } })),
    shop: player.shop.slice(),
  };
}

/**
 * Maps a rival's four deploy rows into the two enemy rows the arena draws,
 * nudging units to the next free cell so the scouting view never overlaps.
 */
function rivalView(player: PlayerState, id: string, name: string): PlayerState {
  const view = copyPlayer(player, id, name);
  const used = new Set<string>();
  view.board = view.board.map((entry) => {
    let x = entry.x;
    let y = Math.max(0, Math.min(ENEMY_ROWS - 1, entry.y - PLAYER_ROW_START));
    let guard = 0;
    while (used.has(`${x},${y}`) && guard < COLS * ENEMY_ROWS) {
      guard += 1;
      x = (x + 1) % COLS;
      if (x === 0) y = (y + 1) % ENEMY_ROWS;
    }
    used.add(`${x},${y}`);
    return { ...entry, x, y };
  });
  return view;
}

export class ClashTacticSession {
  phase: Phase = "deploy";
  round = 1;
  timer = DEPLOY_SECONDS;
  levelIndex = 1;
  level: ClashTacticLevelData = levelConfig(1);
  player: PlayerState = createPlayer("you", "You", true);
  enemy: PlayerState = createPlayer("enemy", "Enemy", false);
  selected: Selected | null = null;
  log: string[] = [];
  lastResult: ClashResult | null = null;
  /** Set in a private room; null keeps the whole offline campaign untouched. */
  online: OnlineTurnRoom<OnlineClashState, OnlineClashAction> | null = null;

  private readonly events: ClashTacticEvents;
  private readonly random: () => number;
  private progress: Progress;
  private practice = false;
  private uidCounter = 0;
  private botsDeployedRound = 0;
  private onlineRoom: RoomContext<OnlineClashState, OnlineClashAction> | null = null;
  private onlineRandom: () => number = seededRand(1);
  private onlineClockMs = 0;
  private onlineStarted = false;

  constructor(events: ClashTacticEvents = {}, options: SessionOptions = {}) {
    this.events = events;
    this.random = options.random ?? (() => Math.random());
    this.progress = loadProgress();
    // loadLevel(..., false) never emits: the scene is not assigned yet.
    this.loadLevel(this.progress.lastLevel, false);
  }

  /* ------------------------------ read state ------------------------------ */

  get cap(): number {
    if (this.online) return unitCapForRound(this.round);
    return this.level.cap;
  }

  get maxRounds(): number {
    return this.online ? ONLINE_MAX_ROUNDS : this.level.maxRounds;
  }

  get playerHpMax(): number {
    return this.online ? START_HP : this.level.playerHp;
  }

  get enemyHpMax(): number {
    return this.online ? START_HP : this.level.enemyHp;
  }

  get onlineMode(): boolean {
    return this.online !== null;
  }

  get onlineSeat(): number {
    return this.online?.seat ?? 0;
  }

  get onlineReady(): boolean {
    const online = this.online;
    if (!online) return false;
    return online.state.seats[online.seat]?.ready ?? false;
  }

  get onlineStandings(): string {
    return this.online ? onlineStandings(this.online.state) : "";
  }

  get elixir(): number {
    return this.player.elixir;
  }

  get playerHp(): number {
    return Math.max(0, this.player.hp);
  }

  get enemyHp(): number {
    return Math.max(0, this.enemy.hp);
  }

  get unlocked(): number {
    return this.progress.maxUnlocked;
  }

  get cleared(): number {
    return this.progress.cleared;
  }

  get bestScore(): number {
    return this.progress.bestScore;
  }

  get isEndless(): boolean {
    return this.levelIndex > LEVEL_TOTAL;
  }

  get label(): string {
    if (this.online) return `Room ${this.online.code}`;
    return this.levelLabel(this.levelIndex);
  }

  get phaseLabel(): string {
    if (this.phase === "deploy") return "Deploy";
    if (this.phase === "battle") return "Battle";
    return this.phase === "won" ? "Clear" : "Lost";
  }

  levelLabel(index: number): string {
    const num = Math.max(1, Math.floor(index));
    return num > LEVEL_TOTAL ? `Endless ${num - LEVEL_TOTAL}` : `Level ${num}`;
  }

  selectedUnit(): Unit | null {
    const selected = this.selected;
    if (!selected) return null;
    if (selected.type === "board") {
      return this.player.board.find((entry) => entry.unit.uid === selected.uid)?.unit ?? null;
    }
    return this.player.bench.find((entry) => entry.unit.uid === selected.uid)?.unit ?? null;
  }

  /* ------------------------------- lifecycle ------------------------------ */

  startLevel(index: number): void {
    if (this.online) return;
    this.loadLevel(index, true);
  }

  /** Loads any stage for practice; results never change saved progress. */
  cheatGoTo(index: number): void {
    if (this.online) return;
    this.loadLevel(index, true, true);
  }

  restart(): void {
    if (this.online) {
      if (this.online.state.over) this.online.send({ type: "rematch" });
      return;
    }
    this.loadLevel(this.levelIndex, true);
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    if (this.online) return;
    this.progress = freshProgress();
    this.saveProgress();
    this.loadLevel(1, true);
  }

  nextLevel(): void {
    if (this.online) return;
    this.loadLevel(this.levelIndex + 1, true);
  }

  prevLevel(): void {
    if (this.online) return;
    this.loadLevel(Math.max(1, this.levelIndex - 1), true);
  }

  /* -------------------------------- online -------------------------------- */

  enableOnline(room: RoomContext<OnlineClashState, OnlineClashAction>): void {
    this.onlineRoom = room;
    this.onlineRandom = seededRand(seedFromCode(room.code));
    this.rebuildOnline();
  }

  startOnline(): void {
    const room = this.onlineRoom;
    if (!room) return;
    if (!this.onlineStarted && room.isHost) {
      // The lobby roster may have grown since enableOnline: rebuild once with
      // the final seats before the host publishes the opening state.
      const roster = room.players().map((player) => player.seat);
      const current = this.online?.state.roster ?? [];
      const same =
        current.length === roster.length && roster.every((seat) => current.includes(seat));
      if (!same) this.rebuildOnline();
    }
    this.onlineStarted = true;
    this.online?.start();
  }

  destroyOnline(): void {
    this.online?.destroy();
    this.online = null;
    this.onlineRoom = null;
    this.onlineStarted = false;
  }

  private rebuildOnline(): void {
    const room = this.onlineRoom;
    if (!room) return;
    const hostSeat = room.players().find((player) => player.role === "host")?.seat ?? 0;
    const roster = room.players().map((player) => player.seat);
    this.online?.destroy();
    this.online = new OnlineTurnRoom<OnlineClashState, OnlineClashAction>(room, {
      createState: (round, scores) =>
        createOnlineClashState(round, scores, this.onlineRandom, hostSeat, roster),
      apply: (state, seat, action) => applyOnlineClash(state, seat, action, this.onlineRandom),
      onChange: (state) => this.applyOnlineView(state),
      autoStart: false,
    });
    this.applyOnlineView(this.online.state);
  }

  /** Mirrors the host-authoritative snapshot into the fields the scene draws. */
  private applyOnlineView(state: OnlineClashState): void {
    const online = this.online;
    if (!online) return;
    const seat = online.seat;
    const mine = state.seats[seat];
    const opponentSeat = onlineOpponent(state, seat);
    const rival = opponentSeat === null ? null : state.seats[opponentSeat];
    if (mine) this.player = copyPlayer(mine.player, "you", online.playerName(seat));
    if (rival && opponentSeat !== null) {
      this.enemy = rivalView(rival.player, `p${opponentSeat}`, online.playerName(opponentSeat));
    } else {
      this.enemy = createPlayer("enemy", "Bye", false);
    }
    this.round = state.round;
    this.timer = state.timer;
    this.phase =
      state.phase === "deploy"
        ? "deploy"
        : state.phase === "battle"
          ? "battle"
          : state.winner === seat
            ? "won"
            : "lost";
    const selected = this.selected;
    if (selected && !allOwnedUnits(this.player).some((unit) => unit.uid === selected.uid)) {
      this.selected = null;
    }
    this.log = [state.message];
    for (const battle of state.lastBattles) {
      const loser = battle.winner === null ? null : battle.winner === battle.a ? battle.b : battle.a;
      this.log.push(
        battle.winner === null || loser === null
          ? `R${battle.round}: P${battle.a + 1} vs P${battle.b + 1} draw.`
          : `R${battle.round}: P${battle.winner + 1} beat P${loser + 1} (-${battle.damage}).`,
      );
    }
    this.log = this.log.slice(0, 30);
    this.events.onHud?.();
  }

  private loadLevel(index: number, emit: boolean, practice = false): void {
    const num = clamp(Math.floor(Number(index) || 1), 1, MAX_LEVEL);
    const level = levelConfig(num);
    this.levelIndex = num;
    this.level = level;
    this.practice = practice;
    this.phase = "deploy";
    this.round = 1;
    this.timer = DEPLOY_SECONDS;
    this.selected = null;
    this.log = [];
    this.lastResult = null;
    this.botsDeployedRound = 0;

    const player = createPlayer("you", "You", true);
    player.hp = level.playerHp;
    player.elixir = level.startElixir;
    player.shop = makeShop(this.random);

    const enemy = createPlayer("enemy", level.name || "Enemy", false);
    enemy.hp = level.enemyHp;
    enemy.elixir = level.startElixir;
    enemy.shop = makeShop(this.random);
    for (const spawn of level.enemyBoard) {
      addUnitToBoard(
        enemy,
        makeUnit(spawn.defId, spawn.level ?? 1, this.nextUid()),
        spawn.x,
        spawn.y,
        "enemy",
      );
    }
    for (const spawn of level.playerStart ?? []) {
      addUnitToBoard(
        player,
        makeUnit(spawn.defId, spawn.level ?? 1, this.nextUid()),
        spawn.x,
        spawn.y,
        "player",
      );
    }

    this.player = player;
    this.enemy = enemy;
    if (!practice) {
      this.progress.lastLevel = num;
      this.saveProgress();
    }
    this.addLog(`${this.label}: ${level.name}`);
    this.addLog(`Objective: defeat the enemy. Enemy HP ${level.enemyHp}, rounds ${level.maxRounds}.`);
    if (level.tip) this.addLog(level.tip);
    if (level.endless) this.addLog("Endless stage: generated scenario.");
    if (emit) this.events.onHud?.();
  }

  /** Advances the phase clock. Returns true when the phase changed. */
  tick(dtSeconds: number): boolean {
    if (this.online) {
      this.tickOnline(dtSeconds * 1000);
      return false;
    }
    if (this.phase !== "deploy" && this.phase !== "battle") return false;
    this.timer = Math.max(0, this.timer - Math.max(0, dtSeconds));
    if (this.phase === "deploy" && this.timer <= 0) {
      this.endDeploy();
      return true;
    }
    if (this.phase === "battle" && this.timer <= 0) {
      this.nextRound();
      return true;
    }
    return false;
  }

  /** Host-only clock: publish at most one coarse tick per second. */
  private tickOnline(ms: number): void {
    const online = this.online;
    if (!online || !online.isHost || online.state.over) return;
    // The lobby clock must not run before the host presses Start.
    if (!this.onlineStarted) return;
    this.onlineClockMs += Math.max(0, ms);
    while (this.onlineClockMs >= 1000 && !online.state.over) {
      this.onlineClockMs -= 1000;
      online.send({ type: "tick", ms: 1000 });
    }
    if (online.state.over) this.onlineClockMs = 0;
  }

  /* -------------------------------- deploy -------------------------------- */

  tapCell(x: number, y: number): TapOutcome {
    if (this.online) return this.onlineTapCell(x, y);
    if (this.phase !== "deploy") return { kind: "none" };
    const entry = this.player.board.find((cell) => cell.x === x && cell.y === y) ?? null;
    if (entry) {
      if (this.selected?.uid === entry.unit.uid) {
        this.selected = null;
        return { kind: "deselect" };
      }
      if (this.selected) return this.placeSelectedAt(x, y);
      this.selected = { type: "board", uid: entry.unit.uid };
      return { kind: "select", message: `${unitDef(entry.unit.defId).name} selected.` };
    }
    if (this.selected && y >= PLAYER_ROW_START) return this.placeSelectedAt(x, y);
    this.selected = null;
    return { kind: "deselect" };
  }

  tapBench(slot: number): TapOutcome {
    if (this.online) return this.onlineTapBench(slot);
    if (this.phase !== "deploy") return { kind: "none" };
    const entry = this.player.bench.find((cell) => cell.slot === slot) ?? null;
    if (entry) {
      if (this.selected?.uid === entry.unit.uid) {
        this.selected = null;
        return { kind: "deselect" };
      }
      if (this.selected) return this.placeSelectedToBench(slot);
      this.selected = { type: "bench", uid: entry.unit.uid };
      return { kind: "select", message: `${unitDef(entry.unit.defId).name} selected.` };
    }
    if (this.selected) return this.placeSelectedToBench(slot);
    this.selected = null;
    return { kind: "deselect" };
  }

  private placeSelectedAt(x: number, y: number): TapOutcome {
    const selected = this.selected;
    if (!selected || y < PLAYER_ROW_START) return { kind: "none" };
    const player = this.player;
    const srcBoardIndex = player.board.findIndex((cell) => cell.unit.uid === selected.uid);
    const srcBenchIndex = player.bench.findIndex((cell) => cell.unit.uid === selected.uid);
    const src = srcBoardIndex >= 0 ? player.board[srcBoardIndex] : srcBenchIndex >= 0 ? player.bench[srcBenchIndex] : null;
    if (!src) return { kind: "none" };
    const dstIndex = player.board.findIndex((cell) => cell.x === x && cell.y === y);
    if (dstIndex >= 0) {
      const dst = player.board[dstIndex];
      if (!dst) return { kind: "none" };
      if (srcBoardIndex >= 0 && "x" in src) {
        const sx = src.x;
        const sy = src.y;
        src.x = dst.x;
        src.y = dst.y;
        dst.x = sx;
        dst.y = sy;
      } else if ("slot" in src) {
        const slot = src.slot;
        player.bench.splice(srcBenchIndex, 1);
        player.board.splice(dstIndex, 1);
        player.board.push({ x, y, unit: src.unit });
        player.bench.push({ slot, unit: dst.unit });
      }
    } else if (srcBoardIndex >= 0 && "x" in src) {
      src.x = x;
      src.y = y;
    } else if ("slot" in src) {
      if (countBoardUnits(player) >= this.cap) {
        this.addLog("Unit cap reached.");
        return { kind: "none", message: "Unit cap reached." };
      }
      player.bench.splice(srcBenchIndex, 1);
      player.board.push({ x, y, unit: src.unit });
    }
    this.selected = { type: "board", uid: src.unit.uid };
    return { kind: "move", message: "Unit placed." };
  }

  private placeSelectedToBench(slot: number): TapOutcome {
    const selected = this.selected;
    if (!selected) return { kind: "none" };
    const player = this.player;
    const srcBoardIndex = player.board.findIndex((cell) => cell.unit.uid === selected.uid);
    const srcBenchIndex = player.bench.findIndex((cell) => cell.unit.uid === selected.uid);
    const src = srcBoardIndex >= 0 ? player.board[srcBoardIndex] : srcBenchIndex >= 0 ? player.bench[srcBenchIndex] : null;
    if (!src) return { kind: "none" };
    const dstIndex = player.bench.findIndex((cell) => cell.slot === slot);
    if (dstIndex >= 0) {
      const dst = player.bench[dstIndex];
      if (!dst) return { kind: "none" };
      if (srcBenchIndex >= 0 && "slot" in src) {
        const srcSlot = src.slot;
        src.slot = dst.slot;
        dst.slot = srcSlot;
      } else if ("x" in src) {
        player.board.splice(srcBoardIndex, 1);
        player.bench.splice(dstIndex, 1);
        player.bench.push({ slot, unit: src.unit });
        player.board.push({ x: src.x, y: src.y, unit: dst.unit });
      }
    } else if (srcBenchIndex >= 0 && "slot" in src) {
      src.slot = slot;
    } else if ("x" in src) {
      player.board.splice(srcBoardIndex, 1);
      player.bench.push({ slot, unit: src.unit });
    }
    this.selected = { type: "bench", uid: src.unit.uid };
    return { kind: "move", message: "Unit moved to bench." };
  }

  /* ---------------------------- online intents ---------------------------- */

  private onlineTapCell(x: number, y: number): TapOutcome {
    if (this.phase !== "deploy" || this.onlineReady) return { kind: "none" };
    const entry = this.player.board.find((cell) => cell.x === x && cell.y === y) ?? null;
    const selected = this.selected;
    if (entry) {
      if (selected?.uid === entry.unit.uid) {
        this.selected = null;
        return { kind: "deselect" };
      }
      if (selected) return this.onlinePlace(selected.uid, x, y);
      this.selected = { type: "board", uid: entry.unit.uid };
      return { kind: "select", message: `${unitDef(entry.unit.defId).name} selected.` };
    }
    if (selected && y >= PLAYER_ROW_START) return this.onlinePlace(selected.uid, x, y);
    this.selected = null;
    return { kind: "deselect" };
  }

  private onlineTapBench(slot: number): TapOutcome {
    if (this.phase !== "deploy" || this.onlineReady) return { kind: "none" };
    const entry = this.player.bench.find((cell) => cell.slot === slot) ?? null;
    const selected = this.selected;
    if (entry) {
      if (selected?.uid === entry.unit.uid) {
        this.selected = null;
        return { kind: "deselect" };
      }
      if (selected) return this.onlineBench(selected.uid, slot);
      this.selected = { type: "bench", uid: entry.unit.uid };
      return { kind: "select", message: `${unitDef(entry.unit.defId).name} selected.` };
    }
    if (selected) return this.onlineBench(selected.uid, slot);
    this.selected = null;
    return { kind: "deselect" };
  }

  private onlinePlace(uid: string, x: number, y: number): TapOutcome {
    this.online?.send({ type: "place", uid, x, y });
    this.selected = { type: "board", uid };
    return { kind: "move", message: "Unit placed." };
  }

  private onlineBench(uid: string, slot: number): TapOutcome {
    this.online?.send({ type: "bench", uid, slot });
    this.selected = { type: "bench", uid };
    return { kind: "move", message: "Unit moved to bench." };
  }

  buyCard(index: number): TapOutcome {
    if (this.online) {
      if (this.phase !== "deploy" || this.onlineReady) return { kind: "none" };
      this.online.send({ type: "buy", index });
      return { kind: "buy", message: "Buying..." };
    }
    if (this.phase !== "deploy") return { kind: "none", message: "Buy in deploy phase." };
    const defId = this.player.shop[index] ?? null;
    if (!defId) return { kind: "none", message: "That card is sold." };
    const def = unitDef(defId);
    if (this.player.elixir < def.cost) return { kind: "none", message: "Not enough elixir." };
    if (countBoardUnits(this.player) >= this.cap && this.player.bench.length >= BENCH_MAX) {
      this.addLog("Board and bench are full.");
      return { kind: "none", message: "Board and bench are full." };
    }
    this.player.elixir -= def.cost;
    this.player.shop[index] = null;
    const unit = makeUnit(defId, 1, this.nextUid());
    const position = countBoardUnits(this.player) < this.cap ? firstBoardSlot(this.player) : null;
    if (position) this.player.board.push({ x: position.x, y: position.y, unit });
    else {
      const slot = firstBenchSlot(this.player);
      if (slot >= 0) this.player.bench.push({ slot, unit });
    }
    this.selected = this.player.board.some((entry) => entry.unit.uid === unit.uid)
      ? { type: "board", uid: unit.uid }
      : { type: "bench", uid: unit.uid };
    const merges = applyMerges(this.player, () => this.nextUid());
    for (const message of merges) this.addLog(message);
    const selected = this.selected;
    if (selected && !allOwnedUnits(this.player).some((owned) => owned.uid === selected.uid)) {
      this.selected = null;
    }
    return {
      kind: merges.length ? "merge" : "buy",
      message: merges.length ? merges[merges.length - 1] : `Bought ${def.name}.`,
    };
  }

  sellSelected(): TapOutcome {
    if (this.online) {
      const mine = this.selectedUnit();
      if (!mine || this.phase !== "deploy" || this.onlineReady) {
        return { kind: "none", message: "Select a unit to sell." };
      }
      this.online.send({ type: "sell", uid: mine.uid });
      this.selected = null;
      return { kind: "sell", message: "Selling..." };
    }
    if (this.phase !== "deploy") return { kind: "none" };
    const unit = this.selectedUnit();
    if (!unit) return { kind: "none", message: "Select a unit to sell." };
    const value = sellValue(unit);
    this.player.elixir += value;
    removeOwnedUnit(this.player, unit.uid);
    this.selected = null;
    const message = `Sold ${unitDef(unit.defId).name} for ${value} elixir.`;
    this.addLog(message);
    return { kind: "sell", message };
  }

  rerollShop(free = false): TapOutcome {
    if (this.online) {
      if (this.phase !== "deploy" || this.onlineReady) return { kind: "none" };
      this.online.send({ type: "reroll" });
      return { kind: "move", message: "Rerolling..." };
    }
    if (this.phase !== "deploy") return { kind: "none" };
    if (!free && this.player.elixir < 1) return { kind: "none", message: "Not enough elixir." };
    if (!free) this.player.elixir -= 1;
    this.player.shop = makeShop(this.random);
    return { kind: "move", message: "Shop rerolled." };
  }

  endDeploy(): void {
    if (this.online) {
      if (this.phase === "deploy" && !this.onlineReady) this.online.send({ type: "ready" });
      return;
    }
    if (this.phase !== "deploy") return;
    if (this.botsDeployedRound !== this.round) {
      this.botDeploy(this.enemy);
      this.botsDeployedRound = this.round;
    }
    this.phase = "battle";
    this.timer = BATTLE_SECONDS;
    this.selected = null;
    this.resolveBattle();
    this.events.onHud?.();
  }

  private botDeploy(bot: PlayerState): void {
    if (!bot || bot.isHuman || !bot.alive) return;
    const cap = this.cap;
    const ai = this.level.ai;
    for (let i = 0; i < 10; i += 1) {
      let bought = false;
      for (let s = 0; s < bot.shop.length; s += 1) {
        const defId = bot.shop[s] ?? null;
        if (!defId) continue;
        const def = unitDef(defId);
        if (bot.elixir < def.cost) continue;
        if (this.random() > ai.buy) continue;
        if (countBoardUnits(bot) >= cap && bot.bench.length >= BENCH_MAX) continue;
        bot.elixir -= def.cost;
        bot.shop[s] = null;
        const unit = makeUnit(defId, 1, this.nextUid());
        const position = countBoardUnits(bot) < cap ? firstBoardSlot(bot) : null;
        if (position) bot.board.push({ x: position.x, y: position.y, unit });
        else {
          const slot = firstBenchSlot(bot);
          if (slot >= 0) bot.bench.push({ slot, unit });
        }
        applyMerges(bot, () => this.nextUid());
        bought = true;
        break;
      }
      if (!bought) {
        if (bot.elixir >= 1 && bot.shop.some(Boolean) && this.random() < ai.reroll) {
          bot.elixir -= 1;
          bot.shop = makeShop(this.random);
        } else break;
      }
    }
    for (let i = bot.bench.length - 1; i >= 0; i -= 1) {
      if (countBoardUnits(bot) >= cap) break;
      const entry = bot.bench[i];
      if (!entry) continue;
      const position = firstBoardSlot(bot);
      if (!position) break;
      bot.bench.splice(i, 1);
      bot.board.push({ x: position.x, y: position.y, unit: entry.unit });
    }
  }

  private applyEnemyWaves(): void {
    let arrived = false;
    for (const wave of this.level.waves) {
      if (wave.round !== this.round) continue;
      for (const spawn of wave.units) {
        addUnitToBoard(
          this.enemy,
          makeUnit(spawn.defId, spawn.level ?? 1, this.nextUid()),
          spawn.x,
          spawn.y,
          "enemy",
          true,
        );
        arrived = true;
      }
    }
    if (arrived) this.addLog("Enemy reinforcements arrived!");
  }

  private resolveBattle(): void {
    const result = simulateBattle(this.player, this.enemy, this.random);
    let damagePlayer = 0;
    let damageEnemy = 0;
    if (result.winner === this.player.id) damageEnemy = damageForLoss(result.survivors, this.round);
    else if (result.winner === this.enemy.id) damagePlayer = damageForLoss(result.survivors, this.round);
    this.player.hp = Math.max(0, this.player.hp - damagePlayer);
    this.enemy.hp = Math.max(0, this.enemy.hp - damageEnemy);
    if (result.winner === this.player.id) {
      this.player.streak += 1;
      this.enemy.streak = 0;
      this.addLog(`Won round ${this.round}. Enemy -${damageEnemy} HP.`);
    } else if (result.winner === this.enemy.id) {
      this.enemy.streak += 1;
      this.player.streak = 0;
      this.addLog(`Lost round ${this.round}. You -${damagePlayer} HP.`);
    } else {
      this.player.streak = 0;
      this.enemy.streak = 0;
      this.addLog(`Round ${this.round} draw.`);
    }
  }

  private nextRound(): void {
    if (this.checkEnd()) return;
    this.round += 1;
    this.phase = "deploy";
    this.timer = DEPLOY_SECONDS;
    this.selected = null;
    this.botsDeployedRound = 0;
    const income = 3 + clamp(this.player.streak, 0, 3);
    this.player.elixir = clamp(this.player.elixir + income, 0, 99);
    this.player.shop = makeShop(this.random);
    this.enemy.elixir = clamp(this.enemy.elixir + 3, 0, 99);
    this.enemy.shop = makeShop(this.random);
    this.applyEnemyWaves();
    this.addLog(`Round ${this.round} deploy. Income +${income}.`);
    this.events.onHud?.();
  }

  private checkEnd(): boolean {
    if (this.enemy.hp <= 0) {
      this.finishStage(true);
      return true;
    }
    if (this.player.hp <= 0) {
      this.finishStage(false);
      return true;
    }
    if (this.round >= this.level.maxRounds) {
      this.finishStage(this.enemy.hp <= 0);
      return true;
    }
    return false;
  }

  private scoreForWin(): number {
    const hpBonus = Math.max(0, this.player.hp) * 5;
    const speed = Math.max(0, this.level.maxRounds - this.round) * 10;
    return this.levelIndex * 100 + hpBonus + speed;
  }

  private finishStage(won: boolean): void {
    if (this.phase === "won" || this.phase === "lost") return;
    this.phase = won ? "won" : "lost";
    const score = won ? this.scoreForWin() : this.levelIndex * 50 + Math.max(0, this.player.hp);
    if (won) {
      if (!this.practice) {
        const nextUnlock = Math.max(this.progress.maxUnlocked, this.levelIndex + 1);
        this.progress.maxUnlocked = nextUnlock;
        this.progress.cleared = Math.max(this.progress.cleared, this.levelIndex);
        this.progress.lastLevel = Math.min(nextUnlock, this.levelIndex + 1);
        this.progress.bestScore = Math.max(this.progress.bestScore, score);
        this.progress.wins += 1;
        this.saveProgress();
      }
      this.addLog(
        this.practice
          ? "Stage cleared (practice - progress was not saved)."
          : `Stage cleared! ${this.levelIndex >= LEVEL_TOTAL ? "Endless continues." : "Next stage unlocked."}`,
      );
    } else {
      if (!this.practice) {
        this.progress.lastLevel = this.levelIndex;
        this.progress.losses += 1;
        this.saveProgress();
      }
      this.addLog("Stage failed. Retry when ready.");
    }

    this.lastResult = {
      win: won,
      level: this.levelIndex,
      name: this.level.name,
      endless: this.isEndless,
      rounds: this.round,
      maxRounds: this.level.maxRounds,
      playerHp: Math.max(0, this.player.hp),
      playerHpMax: this.level.playerHp,
      enemyHp: Math.max(0, this.enemy.hp),
      enemyHpMax: this.level.enemyHp,
      score,
      best: this.progress.maxUnlocked,
      unlocked: this.progress.maxUnlocked,
      message: won ? "Stage cleared." : "Stage failed. Retry when ready.",
    };
    this.events.onResult?.(this.lastResult);
    this.events.onHud?.();
  }

  /* -------------------------------- cheats -------------------------------- */

  applyCheat(action: CheatAction): string {
    if (this.online) return "Cheats are disabled in online rooms.";
    let message = "";
    if (action === "elixir") {
      this.player.elixir += 5;
      message = "Cheat: +5 elixir.";
    } else if (action === "spawn") {
      const pool: readonly UnitId[] = [
        "slinger",
        "brute",
        "archer",
        "knight",
        "mage",
        "wolf",
        "shaman",
        "paladin",
        "behemoth",
        "bombard",
      ];
      const defId = pool[Math.floor(this.random() * pool.length)] ?? "slinger";
      const unit = makeUnit(defId, 1, this.nextUid());
      if (countBoardUnits(this.player) < this.cap) {
        const position = firstBoardSlot(this.player);
        if (position) this.player.board.push({ x: position.x, y: position.y, unit });
      } else {
        const slot = firstBenchSlot(this.player);
        if (slot >= 0) this.player.bench.push({ slot, unit });
        else {
          message = "Cheat: no space.";
          this.addLog(message);
          this.events.onHud?.();
          return message;
        }
      }
      const merges = applyMerges(this.player, () => this.nextUid());
      for (const merge of merges) this.addLog(merge);
      message = `Cheat: spawned ${unitDef(defId).name}.`;
    } else if (action === "maxlevel") {
      const unit = this.selectedUnit();
      if (!unit) {
        message = "Cheat: select a unit first.";
        this.addLog(message);
        this.events.onHud?.();
        return message;
      }
      unit.level = MAX_UNIT_LEVEL;
      hydrateUnit(unit);
      message = `Cheat: ${unitDef(unit.defId).name} set to level ${MAX_UNIT_LEVEL}.`;
    } else if (action === "enemy") {
      this.enemy.hp = Math.max(0, this.enemy.hp - 10);
      message = "Cheat: enemy took 10 damage.";
      if (this.enemy.hp <= 0) {
        this.addLog(message);
        this.finishStage(true);
        return message;
      }
    } else {
      this.progress.maxUnlocked = Math.max(this.progress.maxUnlocked, this.levelIndex + 1);
      this.saveProgress();
      message = `Cheat: unlocked up to ${this.levelLabel(this.progress.maxUnlocked)}.`;
    }
    this.addLog(message);
    this.events.onHud?.();
    return message;
  }

  /* -------------------------------- helpers ------------------------------- */

  hint(): string {
    if (this.online) {
      if (this.onlineReady) return "You are ready. Waiting for the other seats.";
      return "Buy units, place them on your board and press Ready.";
    }
    if (!this.player.board.length) {
      return this.level.tip ?? "Buy a unit and place it on your board.";
    }
    const merge = findMerge(this.player);
    if (merge && merge[0]) {
      return `Merge 3 ${unitDef(merge[0].defId).name} (${stars(merge[0].level)}) to upgrade.`;
    }
    const selected = this.selectedUnit();
    if (selected) {
      const stats = effectiveStats(selected, traitBonuses(this.player));
      return `${stats.name} ${stars(selected.level)} - HP ${stats.hp} DMG ${stats.dmg} RNG ${stats.range} | Sell ${sellValue(selected)}.`;
    }
    if (countBoardUnits(this.player) < this.cap) return "Place more units on your board.";
    return this.level.tip ?? "Press End Deploy when ready.";
  }

  addLog(message: string): void {
    this.log.unshift(message);
    this.log = this.log.slice(0, 30);
  }

  private nextUid(): string {
    this.uidCounter += 1;
    return `u${this.uidCounter}`;
  }

  private saveProgress(): void {
    try {
      globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify({ ...this.progress, schema: SCHEMA }));
    } catch {
      /* storage blocked: progress stays in memory for this session */
    }
  }
}

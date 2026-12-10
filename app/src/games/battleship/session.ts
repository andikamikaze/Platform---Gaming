/*
 * Battleship campaign session: level lifecycle, saved progress, score,
 * cheats, the AI hand-off and the 2-player setup switch. Pure TypeScript -
 * rules live in logic.ts and rendering in scene.ts.
 *
 * Progress uses the gamespace.v2 namespace; legacy battleship* keys are
 * intentionally ignored.
 */
import {
  type BattleshipState,
  type Buyable,
  type Cell,
  COSTS,
  type Side,
  START_MONEY,
  aiPick,
  aiTurn,
  allPlaced,
  autoPlaceFleet,
  checkWin,
  cheatEvent,
  clearFleet,
  createState,
  fire,
  fleetGrid,
  canPlace,
  opponent,
  placeMine,
  placeShip,
  prepareAi,
  startBattle,
  useAircraft,
  useEmp,
  useNuclear,
  useRadar,
  useRepair,
  useStrike,
  useSubmarine,
  useTorpedo,
} from "./logic";
import { CAMPAIGN_LEVELS, type BattleshipLevel, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.battleship";
const SCHEMA = 1;

export type GameMode = "ai" | "local";

interface Progress {
  schema: number;
  unlocked: number;
  current: number;
  bestScore: number;
}

export interface EndResult {
  level: number;
  levelName: string;
  winner: Side;
  won: boolean;
  score: number;
  best: boolean;
  cheated: boolean;
  shots: number;
  hits: number;
  accuracy: number;
  reason: "fleet" | "shotlimit";
  local: boolean;
  endless: boolean;
}

export interface BattleshipEvents {
  onHud?: () => void;
  onEnd?: (result: EndResult) => void;
}

export interface SetupHint {
  row: number;
  col: number;
  horiz: boolean;
}

/** Campaign score for one finished battle. */
export function levelScore(state: BattleshipState): number {
  const defender = state.players[1];
  const hits = defender.ships.reduce((sum, ship) => sum + Math.min(ship.hits, ship.len), 0);
  const sunk = defender.ships.filter((ship) => ship.sunk).length;
  const win = state.winner === 0 ? 200 : 0;
  return hits * 10 + sunk * 50 + win;
}

export function levelLabel(index: number): string {
  return index > CAMPAIGN_LEVELS ? `E${index - CAMPAIGN_LEVELS}` : `${index}/${CAMPAIGN_LEVELS}`;
}

export class BattleshipSession {
  mode: GameMode = "ai";
  levelIndex = 1;
  level: BattleshipLevel;
  state: BattleshipState;
  /** Whose fleet is being deployed in setup (local 2P only). */
  setupSide: Side = 0;
  cheats = { reveal: false, mines: false, freeze: false };
  cheated = false;
  ended = false;

  private progress: Progress;
  private readonly events: BattleshipEvents;
  private readonly random: () => number;

  constructor(events: BattleshipEvents = {}, random: () => number = Math.random) {
    this.events = events;
    this.random = random;
    this.progress = loadProgress();
    this.levelIndex = clampLevel(this.progress.current);
    this.level = levelConfig(this.levelIndex);
    this.state = this.buildState();
  }

  /* ------------------------------- progress ------------------------------- */

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get bestScore(): number {
    return this.progress.bestScore;
  }

  get viewer(): Side {
    if (this.mode === "ai") return 0;
    if (this.state.phase === "setup") return this.setupSide;
    return this.state.turn;
  }

  get localReadyLabel(): string {
    return this.setupSide === 0 ? "P1 ready" : "Start battle";
  }

  /* ------------------------------ lifecycle ------------------------------- */

  loadLevel(index: number): void {
    this.levelIndex = clampLevel(index);
    this.level = levelConfig(this.levelIndex);
    this.reset();
  }

  restart(): void {
    this.reset();
  }

  nextLevel(): void {
    this.loadLevel(this.levelIndex + 1);
  }

  setMode(mode: GameMode): void {
    if (this.mode === mode) return;
    this.mode = mode;
    this.reset();
  }

  private buildState(): BattleshipState {
    const local = this.mode === "local";
    return createState({
      level: this.levelIndex,
      levelName: this.level.name,
      objective: local ? "Sink the enemy fleet" : this.level.objective,
      aiSkill: local ? 2 : this.level.aiSkill,
      shotLimit: local ? 0 : this.level.shotLimit,
      playerMoney: local ? Math.max(START_MONEY, this.level.playerMoney) : this.level.playerMoney,
      aiMoney: local ? Math.max(START_MONEY, this.level.playerMoney) : this.level.aiMoney,
      endless: this.level.endless,
      playerName: local ? "Player 1" : "You",
      aiName: local ? "Player 2" : "AI",
    });
  }

  private reset(): void {
    this.state = this.buildState();
    this.setupSide = 0;
    this.cheated = false;
    this.cheats = { reveal: false, mines: false, freeze: false };
    this.ended = false;
    this.notify();
  }

  private notify(): void {
    this.events.onHud?.();
  }

  private afterAction(): void {
    this.notify();
    if (this.state.phase === "over" && !this.ended) this.finish();
  }

  private finish(): void {
    this.ended = true;
    const state = this.state;
    const winner: Side = state.winner ?? 1;
    const won = winner === 0;
    const score = levelScore(state);
    const previousBest = this.progress.bestScore;
    const best = !this.cheated && score > previousBest;

    if (this.mode === "ai" && !this.cheated) {
      if (won) {
        this.progress.unlocked = Math.max(this.progress.unlocked, this.levelIndex + 1);
        this.progress.current = Math.max(this.progress.current, this.levelIndex + 1);
      }
      this.progress.bestScore = Math.max(previousBest, score);
      saveProgress(this.progress);
    }

    const attacker = state.players[0];
    const shots = Object.keys(attacker.shots).length;
    const hits = Object.values(attacker.shots).filter((mark) => mark !== "miss").length;
    this.events.onEnd?.({
      level: this.levelIndex,
      levelName: this.level.name,
      winner,
      won,
      score,
      best,
      cheated: this.cheated,
      shots,
      hits,
      accuracy: shots > 0 ? Math.round((hits / shots) * 100) : 0,
      reason: state.reason === "shotlimit" ? "shotlimit" : "fleet",
      local: this.mode === "local",
      endless: this.level.endless === true,
    });
  }

  /* -------------------------------- setup --------------------------------- */

  placeShip(shipIndex: number, row: number, col: number, horiz: boolean): boolean {
    if (this.state.phase !== "setup") return false;
    const ok = placeShip(this.state.players[this.setupSide], shipIndex, row, col, horiz);
    if (ok) this.notify();
    return ok;
  }

  autoDeploy(): boolean {
    if (this.state.phase !== "setup") return false;
    const ok = autoPlaceFleet(this.state.players[this.setupSide], this.random);
    this.notify();
    return ok;
  }

  clearDeployment(): void {
    if (this.state.phase !== "setup") return;
    clearFleet(this.state.players[this.setupSide]);
    this.notify();
  }

  /** Suggests a legal placement for the first unplaced ship. */
  placementHint(horiz: boolean): SetupHint | null {
    if (this.state.phase !== "setup") return null;
    const player = this.state.players[this.setupSide];
    const shipIndex = player.ships.findIndex((ship) => !ship.cells);
    const ship = player.ships[shipIndex];
    if (!ship) return null;
    const grid = fleetGrid(player);
    const options: SetupHint[] = [];
    for (let row = 0; row < 10; row += 1) {
      for (let col = 0; col < 10; col += 1) {
        if (canPlace(grid, row, col, ship.len, horiz)) options.push({ row, col, horiz });
      }
    }
    return options[Math.floor(this.random() * options.length)] ?? null;
  }

  layMine(row: number, col: number): boolean {
    const ok = placeMine(this.state, this.viewer, row, col);
    if (ok) this.afterAction();
    return ok;
  }

  /** "Ready" in setup: AI levels start the battle, 2P passes placement over. */
  beginBattle(): boolean {
    if (this.state.phase !== "setup") return false;
    const player = this.state.players[this.setupSide];
    if (!allPlaced(player)) return false;

    if (this.mode === "ai") {
      prepareAi(this.state, this.level.fleet, this.level.aiMines, this.random);
      startBattle(this.state, this.random);
      this.afterAction();
      return true;
    }

    if (this.setupSide === 0) {
      this.setupSide = 1;
      this.notify();
      return true;
    }
    startBattle(this.state, this.random);
    this.afterAction();
    return true;
  }

  /* -------------------------------- battle -------------------------------- */

  fire(row: number, col: number): boolean {
    const ok = fire(this.state, this.viewer, row, col);
    if (ok) this.afterAction();
    return ok;
  }

  aiMove(): boolean {
    if (this.mode !== "ai") return false;
    const ok = aiTurn(this.state, this.random);
    if (ok) this.afterAction();
    return ok;
  }

  private spend(action: (side: Side) => boolean): boolean {
    const ok = action(this.viewer);
    if (ok) this.afterAction();
    return ok;
  }

  radar(row: number, col: number): boolean {
    return this.spend((side) => useRadar(this.state, side, row, col));
  }

  strike(row: number, col: number): boolean {
    return this.spend((side) => useStrike(this.state, side, row, col));
  }

  torpedo(row: number, col: number, horiz: boolean): boolean {
    return this.spend((side) => useTorpedo(this.state, side, row, col, horiz));
  }

  aircraft(row: number, col: number): boolean {
    return this.spend((side) => useAircraft(this.state, side, row, col));
  }

  submarine(): boolean {
    return this.spend((side) => useSubmarine(this.state, side, this.random));
  }

  nuclear(row: number, col: number): boolean {
    return this.spend((side) => useNuclear(this.state, side, row, col));
  }

  emp(): boolean {
    return this.spend((side) => useEmp(this.state, side));
  }

  repair(): boolean {
    return this.spend((side) => useRepair(this.state, side));
  }

  /** Best target the current viewer's own targeting logic can find. */
  hintTarget(): Cell | null {
    if (this.state.phase !== "battle") return null;
    return aiPick(this.state, this.viewer, this.random);
  }

  /* -------------------------------- cheats -------------------------------- */

  addCash(): void {
    this.cheated = true;
    const player = this.state.players[this.viewer];
    player.money += 500;
    cheatEvent(this.state, "+ $500 credits");
    this.notify();
  }

  toggleReveal(): boolean {
    this.cheats.reveal = !this.cheats.reveal;
    if (this.cheats.reveal) this.cheated = true;
    this.notify();
    return this.cheats.reveal;
  }

  toggleMines(): boolean {
    this.cheats.mines = !this.cheats.mines;
    if (this.cheats.mines) this.cheated = true;
    this.notify();
    return this.cheats.mines;
  }

  toggleFreeze(): boolean {
    this.cheats.freeze = !this.cheats.freeze;
    if (this.cheats.freeze) this.cheated = true;
    this.notify();
    return this.cheats.freeze;
  }

  snipe(): boolean {
    const side = this.viewer;
    if (this.state.phase !== "battle" || this.state.turn !== side) return false;
    const player = this.state.players[side];
    const enemy = this.state.players[opponent(side)];
    const options: Cell[] = [];
    for (const ship of enemy.ships) {
      if (!ship.cells || ship.sunk) continue;
      for (const [r, c] of ship.cells) {
        if (!player.shots[`${r},${c}`]) options.push([r, c]);
      }
    }
    const pick = options[Math.floor(this.random() * options.length)];
    if (!pick) return false;
    this.cheated = true;
    return this.fire(pick[0], pick[1]);
  }

  stunEnemy(): boolean {
    const side = this.viewer;
    if (this.state.phase !== "battle") return false;
    const enemy = this.state.players[opponent(side)];
    enemy.stun = true;
    this.cheated = true;
    cheatEvent(this.state, "Enemy will skip its next turn");
    this.notify();
    return true;
  }

  sinkAll(): boolean {
    const side = this.viewer;
    if (this.state.phase !== "battle") return false;
    const player = this.state.players[side];
    const enemy = this.state.players[opponent(side)];
    for (const ship of enemy.ships) {
      if (!ship.cells) continue;
      ship.sunk = true;
      ship.hits = ship.len;
      for (const [r, c] of ship.cells) player.shots[`${r},${c}`] = "sunk";
    }
    this.cheated = true;
    if (!checkWin(this.state, side)) return false;
    this.afterAction();
    return true;
  }

  costOf(item: Buyable): number {
    return COSTS[item];
  }
}

function clampLevel(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.max(1, Math.floor(value));
}

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, current: 1, bestScore: 0 };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null") as Partial<Progress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    const unlocked = clampLevel(Number(raw.unlocked) || 1);
    return {
      schema: SCHEMA,
      unlocked,
      current: Math.min(unlocked, clampLevel(Number(raw.current) || 1)),
      bestScore: Math.max(0, Math.floor(Number(raw.bestScore) || 0)),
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

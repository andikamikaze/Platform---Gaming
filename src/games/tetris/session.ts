/*
 * Tetris play session: boards, pieces, gravity, line clears, campaign
 * progress, best score, cheats and the VS Bot opponent. Rules live in
 * logic.ts; the scene only renders this state and forwards input.
 */
import {
  type ActivePiece,
  BATTLE_TARGET,
  type Bag,
  type Board,
  CLEAR_MS,
  COLS,
  DROP_MS,
  type PieceType,
  ROWS,
  type TetrisLevelDef,
  applyGarbageRows,
  boundsOf,
  botPlan,
  collide,
  createBag,
  drawBag,
  dropY,
  eachCell,
  emptyBoard,
  emptyRow,
  rotateCCW,
  rotateCW,
  scoreFor,
  spawnPiece,
  tickMsFor,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.tetris";
const SCHEMA = 1;
const UNLOCKED_CAP = CAMPAIGN_LEVELS + 9999;
const COUNT_STEP_MS = 800;
const HEADSTART_MS = 1200;
const BOT_STEP_MS = 170;

export type TetrisMode = "solo" | "duel";
export type TetrisPhase = "count" | "playing" | "over";
export type CheatKey = "slow" | "freeze" | "easy" | "guard";
export const CHEAT_KEYS: readonly CheatKey[] = ["slow", "freeze", "easy", "guard"];
export const CHEAT_LABELS: Record<CheatKey, string> = {
  slow: "Slow gravity (x2.5)",
  freeze: "Freeze gravity",
  easy: "Easy pieces",
  guard: "Second chance",
};
export const CHEAT_DESCRIPTIONS: Record<CheatKey, string> = {
  slow: "Gravity runs two and a half times slower.",
  freeze: "The current piece never falls on its own.",
  easy: "Refilled bags only contain I, O, T, L and J pieces.",
  guard: "One top-out per level is forgiven by clearing the bottom eight rows.",
};

export type TetrisAction =
  | { type: "move"; dx: number }
  | { type: "rot"; dir: number }
  | { type: "soft" }
  | { type: "hard" };

export type CheatAction = "clearRow" | "clearAll";

export interface PlayerState {
  board: Board;
  piece: ActivePiece | null;
  queue: PieceType[];
  bag: Bag;
  score: number;
  lines: number;
  linesLevel: number;
  pendingGarbage: number;
  garbAcc: number;
  alive: boolean;
  clearing: number[] | null;
  clearMs: number;
  clearNoScore: boolean;
  dropping: boolean;
  dropMs: number;
  guardUsed: boolean;
  gravAcc: number;
  startDelay: number;
}

export interface TetrisResult {
  mode: TetrisMode;
  level: number;
  won: boolean;
  levelComplete: boolean;
  winner: number | null;
  reason: string;
  score: number;
  lines: number;
  linesLevel: number;
  goal: number;
  target: number;
  scores: [number, number];
  linesPair: [number, number];
  cheated: boolean;
  best: boolean;
  campaignComplete: boolean;
  endless: boolean;
}

export interface TetrisEvents {
  onHud?: () => void;
  onResult?: (result: TetrisResult) => void;
  onToast?: (message: string) => void;
}

export interface TetrisDeps {
  random?: () => number;
}

export interface HintPlan {
  pieceId: number;
  rot: number;
  x: number;
}

interface TetrisProgress {
  schema: number;
  unlocked: number;
  bestLevel: number;
  bestScore: number;
}

function freshProgress(): TetrisProgress {
  return { schema: SCHEMA, unlocked: 1, bestLevel: 0, bestScore: 0 };
}

function loadProgress(): TetrisProgress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}",
    ) as Partial<TetrisProgress>;
    if (raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.min(UNLOCKED_CAP, Math.floor(Number(raw.unlocked) || 1))),
      bestLevel: Math.max(0, Math.floor(Number(raw.bestLevel) || 0)),
      bestScore: Math.max(0, Math.floor(Number(raw.bestScore) || 0)),
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: TetrisProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

/** One Tetris run: solo campaign or a local VS Bot duel. */
export class TetrisSession {
  levelIndex = 1;
  level: TetrisLevelDef = levelConfig(1);
  mode: TetrisMode = "solo";
  phase: TetrisPhase = "playing";
  count = 3;
  goal = 3;
  target = BATTLE_TARGET;
  winner: number | null = null;
  reason = "";
  first = 0;
  players: [PlayerState, PlayerState];
  cheats: Record<CheatKey, boolean> = { slow: false, freeze: false, easy: false, guard: false };
  cheated = false;

  private progress: TetrisProgress;
  private readonly events: TetrisEvents;
  private readonly random: () => number;
  private seq = 1;
  private countMs = 0;
  private botAcc = 0;
  private botPlan: { pieceId: number; rot: number; x: number } | null = null;
  private frozen = false;

  constructor(events: TetrisEvents = {}, deps: TetrisDeps = {}) {
    this.events = events;
    this.random = deps.random ?? (() => Math.random());
    this.progress = loadProgress();
    this.players = [this.freshPlayer(1), this.freshPlayer(1)];
    // No HUD/result events here: the scene's session field is not assigned yet.
    this.load(this.progress.unlocked);
  }

  get bestScore(): number {
    return this.progress.bestScore;
  }

  get bestLevel(): number {
    return this.progress.bestLevel;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get over(): boolean {
    return this.phase === "over";
  }

  get countdown(): number {
    return Math.max(1, this.count);
  }

  get twoBoards(): boolean {
    return this.mode === "duel";
  }

  /* ------------------------------- lifecycle ------------------------------- */

  /** Loads a level and starts a fresh run. Emits nothing; callers sync once. */
  load(index: number): void {
    this.levelIndex = Math.max(1, Math.min(9999, Math.floor(index)));
    this.level = levelConfig(this.levelIndex);
    this.goal = this.level.goal;
    this.winner = null;
    this.reason = "";
    this.countMs = 0;
    this.botAcc = 0;
    this.botPlan = null;
    this.cheated = this.anyCheat();

    if (this.mode === "solo") {
      const player = this.freshPlayer(this.level.seed);
      player.bag = createBag(this.level.seed, this.level.opening ?? "", this.cheats.easy);
      applyGarbageRows(player.board, this.level.garbage);
      this.fillQueue(player);
      this.players = [player, this.freshPlayer(this.level.seed)];
      this.phase = "playing";
      this.spawn(0);
      return;
    }

    const seed = Math.floor(this.random() * 2 ** 31) >>> 0;
    this.first = this.random() < 0.5 ? 0 : 1;
    this.players = [this.freshPlayer(seed), this.freshPlayer(seed)];
    this.players[0].bag = createBag(seed, "", this.cheats.easy);
    this.players[1].bag = createBag(seed, "", false);
    this.players[0].startDelay = this.first === 0 ? 0 : HEADSTART_MS;
    this.players[1].startDelay = this.first === 1 ? 0 : HEADSTART_MS;
    for (const player of this.players) this.fillQueue(player);
    this.spawn(0);
    this.spawn(1);
    this.phase = "count";
    this.count = 3;
  }

  restart(): void {
    this.load(this.levelIndex);
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.mode = "solo";
    this.load(1);
    this.events.onHud?.();
  }

  next(): void {
    this.load(this.levelIndex + 1);
  }

  previous(): void {
    this.load(Math.max(1, this.levelIndex - 1));
  }

  canNavigate(index: number): boolean {
    if (index < 1) return false;
    if (index <= CAMPAIGN_LEVELS) return true;
    return index <= this.progress.unlocked;
  }

  goTo(index: number): boolean {
    if (!this.canNavigate(index)) return false;
    this.load(index);
    return true;
  }

  /** Loads any level for practice; the run never saves progress or bests. */
  cheatGoTo(index: number): void {
    this.load(Math.max(1, Math.floor(index)));
    this.cheated = true;
  }

  setMode(mode: TetrisMode): void {
    if (mode === this.mode) return;
    this.mode = mode;
    this.load(this.levelIndex);
    this.events.onHud?.();
  }

  toggleMode(): TetrisMode {
    this.setMode(this.mode === "duel" ? "solo" : "duel");
    return this.mode;
  }

  /** Freezes the loop while a pause overlay or dialog owns the screen. */
  setFrozen(frozen: boolean): void {
    this.frozen = frozen;
  }

  /* --------------------------------- update -------------------------------- */

  /** Advances countdown, gravity, clears and the bot. Call once per frame. */
  update(deltaMs: number): void {
    if (this.frozen || this.phase === "over" || deltaMs <= 0) return;

    if (this.phase === "count") {
      this.countMs += deltaMs;
      while (this.countMs >= COUNT_STEP_MS && this.phase === "count") {
        this.countMs -= COUNT_STEP_MS;
        this.count -= 1;
        if (this.count <= 0) {
          this.phase = "playing";
          this.events.onHud?.();
          this.events.onToast?.("Go!");
        } else {
          this.events.onHud?.();
        }
      }
      return;
    }

    for (let seat = 0; seat < 2; seat += 1) {
      if (this.phase !== "playing") break;
      this.updateSeat(seat, deltaMs);
    }
  }

  private updateSeat(seat: number, deltaMs: number): void {
    const player = this.players[seat];
    if (!player?.alive) return;
    if (player.startDelay > 0) {
      player.startDelay = Math.max(0, player.startDelay - deltaMs);
      if (player.startDelay > 0) return;
    }
    if (player.clearing) {
      player.clearMs += deltaMs;
      if (player.clearMs >= CLEAR_MS) this.collapse(seat);
      return;
    }
    if (player.dropping) {
      player.dropMs += deltaMs;
      if (player.dropMs >= DROP_MS) {
        player.dropping = false;
        player.dropMs = 0;
        this.lockPiece(seat);
      }
      return;
    }
    if (!player.piece) return;
    if (seat === 1 && this.mode === "duel") this.botStep(deltaMs);
    if (this.phase !== "playing" || !player.piece) return;

    const interval = this.tickMs(seat);
    if (!Number.isFinite(interval)) {
      player.gravAcc = 0;
      return;
    }
    player.gravAcc += deltaMs;
    if (player.gravAcc >= interval) {
      player.gravAcc = 0;
      this.gravity(seat);
    }
  }

  private tickMs(seat: number): number {
    const player = this.players[seat];
    let ms: number;
    if (this.mode === "solo") ms = tickMsFor(this.level, player?.linesLevel ?? 0);
    else {
      const speedLevel = 1 + Math.floor((player?.lines ?? 0) / 6);
      ms = Math.max(110, 680 - (speedLevel - 1) * 70);
    }
    if (seat === 0 && this.cheats.slow) ms = Math.round(ms * 2.5);
    if (seat === 0 && this.cheats.freeze) return Number.POSITIVE_INFINITY;
    return ms;
  }

  private gravity(seat: number): void {
    const player = this.players[seat];
    const piece = player?.piece;
    if (!player || !piece) return;
    if (!collide(player.board, piece.m, piece.x, piece.y + 1)) {
      piece.y += 1;
      this.events.onHud?.();
    } else {
      this.lockPiece(seat);
    }
  }

  /* ------------------------------ rules engine ----------------------------- */

  private freshPlayer(seed: number): PlayerState {
    return {
      board: emptyBoard(),
      piece: null,
      queue: [],
      bag: createBag(seed),
      score: 0,
      lines: 0,
      linesLevel: 0,
      pendingGarbage: 0,
      garbAcc: 0,
      alive: true,
      clearing: null,
      clearMs: 0,
      clearNoScore: false,
      dropping: false,
      dropMs: 0,
      guardUsed: false,
      gravAcc: 0,
      startDelay: 0,
    };
  }

  private fillQueue(player: PlayerState): void {
    while (player.queue.length < 3) player.queue.push(drawBag(player.bag));
  }

  private spawn(seat: number): boolean {
    const player = this.players[seat];
    if (!player) return false;
    this.fillQueue(player);
    const type = player.queue.shift() ?? drawBag(player.bag);
    player.queue.push(drawBag(player.bag));
    const piece = spawnPiece(type, this.seq);
    this.seq += 1;
    if (!collide(player.board, piece.m, piece.x, 0)) piece.y = 0;
    else if (!collide(player.board, piece.m, piece.x, -1)) piece.y = -1;
    else {
      player.piece = null;
      return false;
    }
    player.piece = piece;
    player.gravAcc = 0;
    return true;
  }

  private lockPiece(seat: number): void {
    const player = this.players[seat];
    const piece = player?.piece;
    if (!player || !piece || this.phase !== "playing") return;
    let top = false;
    eachCell(piece.m, piece.x, piece.y, (x, y) => {
      if (y < 0) {
        top = true;
        return;
      }
      const row = player.board[y];
      if (row) row[x] = { t: piece.t };
    });
    player.piece = null;
    if (top) {
      this.handleDeath(seat, "Stack reached the top.");
      return;
    }
    const rows: number[] = [];
    for (let y = 0; y < ROWS; y += 1) if (player.board[y]?.every((cell) => cell)) rows.push(y);
    if (rows.length > 0) {
      player.clearing = rows;
      player.clearMs = 0;
      this.events.onHud?.();
      return;
    }
    this.afterLock(seat);
  }

  private collapse(seat: number): void {
    const player = this.players[seat];
    const rows = player?.clearing;
    if (!player || !rows) return;
    const noScore = player.clearNoScore;
    player.clearNoScore = false;
    player.board = player.board.filter((_row, y) => !rows.includes(y));
    while (player.board.length < ROWS) player.board.unshift(emptyRow());
    player.clearing = null;
    player.clearMs = 0;

    if (!noScore) {
      const cleared = rows.length;
      player.lines += cleared;
      player.linesLevel += cleared;
      player.score += scoreFor(cleared, this.mode === "solo" ? this.levelIndex : 1);
      if (this.mode === "solo") {
        if (player.linesLevel >= this.goal) {
          this.levelComplete();
          return;
        }
        this.applySoloPressure(player, cleared);
      } else {
        if (cleared >= 2) {
          const rival = this.players[1 - seat];
          if (rival) rival.pendingGarbage += cleared - 1;
        }
        if (player.lines >= this.target) {
          this.endBattle(seat, `${seat === 0 ? "You" : "Bot"} reached ${this.target} lines.`);
          return;
        }
      }
    }
    this.events.onHud?.();
    this.afterLock(seat);
  }

  private afterLock(seat: number): void {
    if (this.phase !== "playing") return;
    const player = this.players[seat];
    if (!player) return;
    if (!player.piece) {
      if (this.mode === "duel" && player.pendingGarbage > 0 && !this.applyGarbage(player)) {
        this.handleDeath(seat, "Buried under garbage.");
        return;
      }
      if (!this.spawn(seat)) {
        this.handleDeath(seat, "No room for a new piece.");
        return;
      }
    }
    this.events.onHud?.();
  }

  private applyGarbage(player: PlayerState): boolean {
    const rows = player.pendingGarbage;
    player.pendingGarbage = 0;
    const hole = Math.floor(this.random() * COLS);
    for (let k = 0; k < rows; k += 1) {
      const top = player.board.shift();
      if (top?.some((cell) => cell)) return false;
      const row = emptyRow();
      for (let x = 0; x < COLS; x += 1) if (x !== hole) row[x] = { t: "G" };
      player.board.push(row);
    }
    return true;
  }

  /** Legacy garbage pressure: same well every row so the level stays fair. */
  private applySoloPressure(player: PlayerState, lines: number): void {
    const every = this.level.mods?.garbageEvery;
    if (!every) return;
    player.garbAcc += lines;
    let injected = 0;
    while (player.garbAcc >= every && injected < 3) {
      player.garbAcc -= every;
      if (player.board[0]?.some((cell) => cell)) break;
      player.board.shift();
      const row = emptyRow();
      const hole = (this.level.seed >>> 3) % COLS;
      for (let x = 0; x < COLS; x += 1) if (x !== hole) row[x] = { t: "G" };
      player.board.push(row);
      injected += 1;
    }
  }

  private handleDeath(seat: number, reason: string): void {
    const player = this.players[seat];
    if (!player) return;
    if (this.mode === "solo" && this.cheats.guard && !player.guardUsed) {
      player.guardUsed = true;
      this.cheated = true;
      player.piece = null;
      player.board.splice(ROWS - 8, 8);
      while (player.board.length < ROWS) player.board.unshift(emptyRow());
      if (this.spawn(seat)) {
        this.events.onToast?.("Second chance used!");
        this.events.onHud?.();
        return;
      }
    }
    player.alive = false;
    if (this.mode === "solo") {
      this.winner = null;
      this.reason = reason;
      this.phase = "over";
      this.finish(false, false, false);
    } else {
      this.winner = 1 - seat;
      this.reason = `${seat === 0 ? "You" : "Bot"} topped out. ${reason}`;
      this.phase = "over";
      this.finish(this.winner === 0, false, false);
    }
  }

  private levelComplete(): void {
    this.phase = "over";
    this.winner = 0;
    this.reason = `Level ${this.levelIndex} target cleared.`;
    this.finish(true, true, true);
  }

  private endBattle(winner: number, reason: string): void {
    this.phase = "over";
    this.winner = winner;
    this.reason = reason;
    this.finish(winner === 0, false, false);
  }

  private finish(won: boolean, levelComplete: boolean, advance: boolean): void {
    const player = this.players[0];
    const score = player?.score ?? 0;
    let best = false;
    if (!this.cheated) {
      if (advance) {
        this.progress.unlocked = Math.max(
          this.progress.unlocked,
          Math.min(UNLOCKED_CAP, this.levelIndex + 1),
        );
        this.progress.bestLevel = Math.max(this.progress.bestLevel, this.levelIndex);
      }
      if (score > this.progress.bestScore) {
        this.progress.bestScore = score;
        best = true;
      }
      saveProgress(this.progress);
    }
    this.events.onHud?.();
    this.events.onResult?.({
      mode: this.mode,
      level: this.levelIndex,
      won,
      levelComplete,
      winner: this.winner,
      reason: this.reason,
      score,
      lines: player?.lines ?? 0,
      linesLevel: player?.linesLevel ?? 0,
      goal: this.goal,
      target: this.target,
      scores: [score, this.players[1]?.score ?? 0],
      linesPair: [player?.lines ?? 0, this.players[1]?.lines ?? 0],
      cheated: this.cheated,
      best,
      campaignComplete: levelComplete && this.levelIndex >= CAMPAIGN_LEVELS && !this.cheated,
      endless: this.levelIndex > CAMPAIGN_LEVELS,
    });
  }

  /* --------------------------------- actions -------------------------------- */

  private canAct(player: PlayerState | undefined): player is PlayerState & { piece: ActivePiece } {
    return Boolean(
      this.phase === "playing" &&
        player?.alive &&
        player.piece &&
        !player.dropping &&
        !player.clearing,
    );
  }

  move(seat: number, dx: number): boolean {
    const player = this.players[seat];
    if (!this.canAct(player)) return false;
    const step = dx < 0 ? -1 : 1;
    if (collide(player.board, player.piece.m, player.piece.x + step, player.piece.y)) return false;
    player.piece.x += step;
    return true;
  }

  /** Slides the piece so its bounding box is centred on `column` (legacy click). */
  slideTo(seat: number, column: number): boolean {
    const player = this.players[seat];
    if (!this.canAct(player)) return false;
    const bounds = boundsOf(player.piece.m);
    const want = column - Math.floor((bounds.minX + bounds.maxX) / 2);
    let moved = false;
    while (player.piece.x < want && !collide(player.board, player.piece.m, player.piece.x + 1, player.piece.y)) {
      player.piece.x += 1;
      moved = true;
    }
    while (player.piece.x > want && !collide(player.board, player.piece.m, player.piece.x - 1, player.piece.y)) {
      player.piece.x -= 1;
      moved = true;
    }
    if (moved) this.events.onHud?.();
    return moved;
  }

  rotate(seat: number, dir: number): boolean {
    const player = this.players[seat];
    if (!this.canAct(player)) return false;
    const matrix = dir < 0 ? rotateCCW(player.piece.m) : rotateCW(player.piece.m);
    for (const dy of [0, -1]) {
      for (const dx of [0, -1, 1, -2, 2]) {
        if (!collide(player.board, matrix, player.piece.x + dx, player.piece.y + dy)) {
          player.piece.m = matrix;
          player.piece.x += dx;
          player.piece.y += dy;
          return true;
        }
      }
    }
    return false;
  }

  softDrop(seat: number): void {
    const player = this.players[seat];
    if (!this.canAct(player)) return;
    if (!collide(player.board, player.piece.m, player.piece.x, player.piece.y + 1)) {
      player.piece.y += 1;
      player.score += 1;
      player.gravAcc = 0;
      this.events.onHud?.();
    } else {
      this.lockPiece(seat);
    }
  }

  hardDrop(seat: number): void {
    const player = this.players[seat];
    if (!this.canAct(player)) return;
    const target = dropY(player.board, player.piece.m, player.piece.x, player.piece.y);
    if (target > player.piece.y) {
      player.score += (target - player.piece.y) * 2;
      player.piece.y = target;
      player.dropping = true;
      player.dropMs = 0;
      this.events.onHud?.();
    } else {
      this.lockPiece(seat);
    }
  }

  perform(action: TetrisAction, seat = 0): void {
    if (action.type === "move") this.move(seat, action.dx);
    else if (action.type === "rot") this.rotate(seat, action.dir);
    else if (action.type === "soft") this.softDrop(seat);
    else this.hardDrop(seat);
  }

  /* ---------------------------------- bot ----------------------------------- */

  private botStep(deltaMs: number): void {
    const player = this.players[1];
    if (!player?.piece || !player.alive || player.dropping || player.clearing) return;
    this.botAcc += deltaMs;
    if (this.botAcc < BOT_STEP_MS) return;
    this.botAcc = 0;
    if (this.random() < 0.1) return;
    if (!this.botPlan || this.botPlan.pieceId !== player.piece.id) {
      const plan = botPlan(player.board, player.piece, this.random);
      this.botPlan = { pieceId: player.piece.id, rot: plan.rot, x: plan.x };
    }
    const plan = this.botPlan;
    if (plan.rot > 0) {
      const ok = this.rotate(1, 1);
      plan.rot -= 1;
      if (!ok) this.botPlan = null;
      return;
    }
    if (player.piece.x !== plan.x) {
      const before = player.piece.x;
      this.move(1, Math.sign(plan.x - before));
      if (player.piece && player.piece.x === before) this.hardDrop(1);
      return;
    }
    this.hardDrop(1);
  }

  /* --------------------------------- hints ---------------------------------- */

  hintPlan(): HintPlan | null {
    if (this.phase !== "playing") return null;
    const player = this.players[0];
    const piece = player?.piece;
    if (!player || !piece || player.dropping || player.clearing) return null;
    const plan = botPlan(player.board, piece, () => 0.5);
    return { pieceId: piece.id, rot: plan.rot, x: plan.x };
  }

  /* --------------------------------- cheats --------------------------------- */

  private anyCheat(): boolean {
    return CHEAT_KEYS.some((key) => this.cheats[key]);
  }

  toggleCheat(key: CheatKey): boolean {
    const on = !this.cheats[key];
    this.cheats[key] = on;
    if (on) this.cheated = true;
    const player = this.players[0];
    player.bag.easy = this.cheats.easy;
    if (key === "freeze" || key === "slow") player.gravAcc = 0;
    this.events.onHud?.();
    return on;
  }

  disableCheats(): void {
    for (const key of CHEAT_KEYS) this.cheats[key] = false;
    this.players[0].bag.easy = false;
    this.players[0].gravAcc = 0;
    this.events.onHud?.();
  }

  cheatAction(action: CheatAction): boolean {
    if (this.phase !== "playing") return false;
    const player = this.players[0];
    if (action === "clearRow") {
      if (player.clearing || player.dropping) return false;
      let row = -1;
      for (let y = ROWS - 1; y >= 0; y -= 1) {
        if (player.board[y]?.some((cell) => cell)) {
          row = y;
          break;
        }
      }
      if (row < 0) {
        this.events.onToast?.("The board is already empty.");
        return false;
      }
      this.cheated = true;
      player.clearing = [row];
      player.clearMs = 0;
      player.clearNoScore = true;
      this.events.onHud?.();
      return true;
    }
    if (action === "clearAll") {
      if (player.clearing || player.dropping) return false;
      const rows: number[] = [];
      for (let y = 0; y < ROWS; y += 1) {
        if (player.board[y]?.some((cell) => cell)) rows.push(y);
      }
      if (rows.length === 0) {
        this.events.onToast?.("The board is already empty.");
        return false;
      }
      this.cheated = true;
      player.clearing = rows;
      player.clearMs = 0;
      player.clearNoScore = true;
      this.events.onHud?.();
      return true;
    }
    return false;
  }

  /* ------------------------------- debugging -------------------------------- */

  /** Testing helper: the current 7-bag state stays serialisable. */
  bagState(player = 0): { state: number; pieces: PieceType[] } {
    const bag = this.players[player]?.bag;
    return { state: bag?.rng.state ?? 0, pieces: [...(bag?.pieces ?? [])] };
  }
}

/*
 * Party Superstar campaign session: match flow, CPU turns, minigames, cheats,
 * progress and best score. The legacy game ran the match as an async loop with
 * sleeps and waits; here the same loop is a generator driven by `advance(ms)`
 * so it is deterministic, pausable and fully headless (no Phaser, no DOM).
 *
 * Progress uses the gamespace.v2 namespace; the legacy pestaBintangBest and
 * pestaBintangCampaignV1 keys are intentionally ignored.
 */
import {
  type CampaignResult,
  type ItemId,
  type MiniGameId,
  type MiniGameInput,
  type MiniGameResult,
  type MiniGameState,
  type PestaLevelData,
  type PestaMatchState,
  type RandomFn,
  BOARD,
  CHARACTERS,
  ITEMS,
  MAX_ITEMS,
  MAX_SEATS,
  MINIGAMES,
  aiSkillOf,
  buildMinigame,
  cpuFork,
  createMatchState,
  distToStar,
  engineTick,
  evaluateCampaign,
  frontOf,
  itemDef,
  miniGameDef,
  miniGameInput,
  minigameResults,
  mulberry32,
  randInt,
  relocateStar,
  standingCmp,
  starPriceOf,
} from "./logic";
import { CAMPAIGN_LEVELS, clampLevelNum, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.pesta-bintang";
const SCHEMA = 1;
const WAIT_TIMEOUT_MS = 30_000;

export interface PestaProgress {
  schema: number;
  unlocked: number;
  lastLevel: number;
  wins: number;
  bestStars: number;
  bestWins: number;
}

export interface PestaMatchResult {
  level: number;
  name: string;
  passed: boolean;
  reason: string;
  ranking: number[];
  winner: number;
  shared: boolean;
  stars: number;
  coins: number;
  bestStars: number;
  bestWins: number;
  cheated: boolean;
  campaignWins: number;
}

export interface PestaEvents {
  onResult?: (result: PestaMatchResult) => void;
}

export interface PestaSessionOptions {
  level?: number;
  humanSeats?: readonly boolean[];
  random?: RandomFn;
  events?: PestaEvents;
  persist?: boolean;
  /** Online rooms: force the active player count (2-4) regardless of the level. */
  playerCount?: number;
  /** Online rooms: display name per seat (index = seat). */
  names?: readonly string[];
}

export type WaitKind = "roll" | "item" | "fork" | "shop" | "itemTarget" | "skip";

export type PestaAction =
  | { t: "roll" }
  | { t: "item"; v: number }
  | { t: "fork"; v: number }
  | { t: "shop"; v: "buy" | "skip" }
  | { t: "itemTarget"; v: number }
  | { t: "skip" };

type MatchYield =
  | { type: "sleep"; ms: number }
  | { type: "wait"; kinds: WaitKind[]; player: number; timeout?: number };

type MatchInput = PestaAction | null | undefined;
type MatchGen<T = void> = Generator<MatchYield, T, MatchInput>;

interface Waiting {
  kinds: WaitKind[];
  player: number;
  timeout: number;
  left: number;
}

export function freshProgress(): PestaProgress {
  return { schema: SCHEMA, unlocked: 1, lastLevel: 1, wins: 0, bestStars: 0, bestWins: 0 };
}

function loadProgress(): PestaProgress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null",
    ) as Partial<PestaProgress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    const unlocked = Math.max(1, Math.min(9999, Math.floor(Number(raw.unlocked) || 1)));
    return {
      schema: SCHEMA,
      unlocked,
      lastLevel: Math.max(1, Math.min(9999, Math.floor(Number(raw.lastLevel) || 1))),
      wins: Math.max(0, Math.floor(Number(raw.wins) || 0)),
      bestStars: Math.max(0, Math.floor(Number(raw.bestStars) || 0)),
      bestWins: Math.max(0, Math.floor(Number(raw.bestWins) || 0)),
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: PestaProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

function note(state: PestaMatchState, text: string): void {
  state.log.push(text);
  if (state.log.length > 6) state.log.shift();
}

function gain(state: PestaMatchState, player: number, amount: number): void {
  const target = state.players[player];
  if (!target) return;
  target.coins += amount;
  target.stats.gained += amount;
}

function lose(state: PestaMatchState, player: number, amount: number): void {
  const target = state.players[player];
  if (!target) return;
  target.coins = Math.max(0, target.coins - amount);
}

function boardHint(state: PestaMatchState, player: number): string {
  const p = state.players[player];
  if (!p) return "Roll the dice.";
  const distance = distToStar(p.pos, state.star);
  const price = starPriceOf(state);
  const firstItem = p.items[0] ? itemDef(p.items[0]) : undefined;
  if (firstItem) return `You hold ${firstItem.name} - use it before rolling if it helps.`;
  if (p.coins >= price) {
    return `You can afford a Star (${price} coins). The Star is ${distance < 99 ? `${distance} steps` : "far"} away.`;
  }
  return `Roll the dice (1-10). The Star is ${distance < 99 ? `${distance} steps` : "far"} away - you have ${p.coins}/${price} coins.`;
}

function minigameHint(mg: MiniGameState): string {
  const def = miniGameDef(mg.id);
  if (!def) return "Play your best.";
  switch (def.engine) {
    case "coin":
      return "Press only while the marker is inside the green zone.";
    case "spike":
      return "Jump when the red bar is almost full.";
    case "mash":
      return mg.id === "tug-rope" ? "Mash together - the rope moves with your team." : "Mash as fast as you can.";
    case "memory":
      return "Repeat the fruit order shown above.";
    case "paint":
      return "Paint neutral tiles first, steal enemy tiles after.";
    case "lane":
      return mg.mode === "chase"
        ? "Boss: pick the lane with the most runners. Runners: keep switching lanes."
        : "Attacker: pick an unguarded gate. Guards: spread across gates.";
    case "bomb":
      return "Pass the bomb to stay unpredictable; solo guesses the final holder.";
    default:
      return "Play your best.";
  }
}

function normalizeSeats(raw?: readonly boolean[]): boolean[] {
  return [0, 1, 2, 3].map((seat) => (raw ? Boolean(raw[seat]) : seat === 0));
}

export class PestaSession {
  state: PestaMatchState;
  levelNum: number;
  revision = 0;
  lastResult: PestaMatchResult | null = null;
  assisted = false;

  private practice = false;

  private readonly random: RandomFn;
  private readonly events: PestaEvents;
  private readonly persist: boolean;
  private readonly playerCount: number | null;
  private readonly seatNames: readonly string[];
  private humanSeats: boolean[];
  private progress: PestaProgress;
  private runner: MatchGen | null = null;
  private waitMs = 0;
  private waiting: Waiting | null = null;

  constructor(options: PestaSessionOptions = {}) {
    this.random = options.random ?? Math.random;
    this.events = options.events ?? {};
    this.persist = options.persist ?? true;
    this.playerCount =
      options.playerCount !== undefined
        ? Math.max(2, Math.min(MAX_SEATS, Math.floor(options.playerCount)))
        : null;
    this.seatNames = options.names ?? [];
    this.humanSeats = normalizeSeats(options.humanSeats);
    this.progress = this.persist ? loadProgress() : freshProgress();
    const requested =
      options.level !== undefined
        ? clampLevelNum(options.level)
        : Math.min(this.progress.lastLevel, this.progress.unlocked);
    this.levelNum = clampLevelNum(requested);
    this.state = createMatchState(this.levelNum, levelConfig(this.levelNum), this.humanSeats);
    // No events are emitted here: the scene is not assigned during construction.
  }

  /* ------------------------------- read state ------------------------------ */

  get levelLabel(): string {
    return this.levelNum > CAMPAIGN_LEVELS ? `${this.levelNum} (Endless)` : `${this.levelNum}/${CAMPAIGN_LEVELS}`;
  }

  get level(): PestaLevelData {
    return this.state.levelDef;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get bestLabel(): string {
    return `\u2B50${this.progress.bestStars} \u00b7 ${this.progress.bestWins}W`;
  }

  get campaignWins(): number {
    return this.progress.wins;
  }

  get humans(): readonly boolean[] {
    return this.humanSeats;
  }

  get waitingKinds(): readonly WaitKind[] {
    return this.waiting?.kinds ?? [];
  }

  get waitingPlayer(): number | null {
    return this.waiting?.player ?? null;
  }

  /* -------------------------------- lifecycle ------------------------------ */

  /** Starts the match loop. Called from the scene once the shell exists. */
  begin(): void {
    if (this.runner) return;
    this.startMatch();
  }

  restart(): void {
    this.startMatch();
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    if (this.persist) saveProgress(this.progress);
    this.levelNum = 1;
    this.startMatch();
  }

  replay(): void {
    this.startMatch();
  }

  nextLevel(): void {
    this.setLevel(this.levelNum + 1);
  }

  setLevel(levelNum: number): void {
    this.levelNum = clampLevelNum(levelNum);
    this.startMatch();
  }

  /** Loads any level for practice; the run never saves progress, bests or unlocks. */
  cheatJump(levelNum: number): void {
    this.levelNum = clampLevelNum(levelNum);
    this.startMatch(true);
  }

  stop(): void {
    this.cancelRunner();
  }

  /* --------------------------------- driver -------------------------------- */

  private startMatch(practice = false): void {
    this.cancelRunner();
    const levelDef = levelConfig(this.levelNum);
    this.state = createMatchState(this.levelNum, levelDef, this.humanSeats);
    const s = this.state;
    s.turns = Math.max(5, Math.floor(levelDef.turns) || s.turns);
    s.count = Math.max(
      2,
      Math.min(MAX_SEATS, Math.floor(this.playerCount ?? levelDef.players) || 2),
    );
    for (let seat = 0; seat < s.count; seat += 1) {
      const player = s.players[seat];
      const name = this.seatNames[seat];
      if (player && name) player.name = name;
    }
    const startStar = Number.isInteger(levelDef.board.startStar) ? levelDef.board.startStar : -1;
    s.star =
      startStar >= 0 && startStar < BOARD.length && startStar !== 0
        ? startStar
        : relocateStar(-1, this.random);
    this.assisted = practice;
    this.practice = practice;
    this.lastResult = null;
    if (!practice) {
      this.progress.lastLevel = this.levelNum;
      if (this.persist) saveProgress(this.progress);
    }
    this.runner = this.matchLoop();
    this.waitMs = 0;
    this.waiting = null;
    this.bump();
    this.stepRunner(undefined);
  }

  private cancelRunner(): void {
    this.runner = null;
    this.waiting = null;
    this.waitMs = 0;
  }

  /** Advances the match clock by `dt` milliseconds (paused time is simply not fed in). */
  advance(dt: number): void {
    if (!this.runner) return;
    let left = Math.max(0, dt);
    let guard = 0;
    while (this.runner && guard < 5000) {
      guard += 1;
      const waiting = this.waiting;
      if (waiting) {
        if (waiting.timeout > 0) {
          waiting.left -= left;
          if (waiting.left <= 0) {
            this.waiting = null;
            this.stepRunner(null);
            continue;
          }
        }
        return;
      }
      if (this.waitMs > left) {
        this.waitMs -= left;
        return;
      }
      left -= this.waitMs;
      this.waitMs = 0;
      this.stepRunner(undefined);
    }
  }

  private stepRunner(input: MatchInput): void {
    if (!this.runner) return;
    const result = this.runner.next(input);
    if (result.done) {
      this.runner = null;
      this.waiting = null;
      this.waitMs = 0;
      return;
    }
    const value = result.value;
    if (value.type === "sleep") {
      this.waitMs = Math.max(0, value.ms);
    } else {
      const timeout = value.timeout ?? 0;
      this.waiting = { kinds: [...value.kinds], player: value.player, timeout, left: timeout };
    }
    this.bump();
  }

  private bump(): void {
    this.revision += 1;
  }

  /* ------------------------------ player input ----------------------------- */

  submit(action: PestaAction): boolean {
    if (!this.runner || !this.waiting) return false;
    if (!this.waiting.kinds.includes(action.t)) return false;
    if (!this.validAction(action)) return false;
    this.waiting = null;
    this.stepRunner(action);
    this.advance(0);
    return true;
  }

  private validAction(action: PestaAction): boolean {
    const s = this.state;
    if (action.t === "roll") return s.sub === "pre";
    if (action.t === "item") {
      const p = s.current !== null ? s.players[s.current] : undefined;
      return s.sub === "pre" && !s.itemUsed && Boolean(p && action.v >= 0 && action.v < p.items.length);
    }
    if (action.t === "fork") {
      return s.prompt?.kind === "fork" && s.prompt.opts.includes(action.v);
    }
    if (action.t === "shop") return action.v === "buy" || action.v === "skip";
    if (action.t === "itemTarget") {
      return (
        s.current !== null &&
        action.v !== s.current &&
        action.v >= 0 &&
        action.v < s.count &&
        Boolean(s.players[action.v])
      );
    }
    return action.t === "skip";
  }

  /* ------------------------------ live controls ---------------------------- */

  toggleHuman(seat: number): void {
    if (seat < 0 || seat >= MAX_SEATS) return;
    this.humanSeats[seat] = !this.humanSeats[seat];
    const player = this.state.players[seat];
    if (player && seat < this.state.count) {
      player.human = Boolean(this.humanSeats[seat]);
      player.cpu = !player.human;
      player.name =
        seat === 0
          ? "You"
          : player.human
            ? `P${seat + 1}`
            : (CHARACTERS[player.char]?.name ?? `P${seat + 1}`);
    }
    this.bump();
  }

  cycleCharacter(seat: number): void {
    const player = this.state.players[seat];
    if (!player) return;
    const next = (player.char + 1) % CHARACTERS.length;
    const otherIndex = this.state.players.findIndex((entry, index) => index !== seat && entry.char === next);
    if (otherIndex >= 0) {
      const other = this.state.players[otherIndex];
      if (other) other.char = player.char;
    }
    player.char = next;
    if (seat > 0 && player.cpu) player.name = CHARACTERS[next]?.name ?? player.name;
    this.bump();
  }

  /* --------------------------------- cheats -------------------------------- */

  cheatCoins(): void {
    const player = this.currentOrFirst();
    if (!player || this.state.phase === "results") return;
    gain(this.state, player, 20);
    note(this.state, `\u{1F527} P${player + 1} +20 \u{1FA99} (cheat)`);
    this.assisted = true;
    this.bump();
  }

  cheatStar(): void {
    const player = this.currentOrFirst();
    const target = player !== null ? this.state.players[player] : undefined;
    if (!target || this.state.phase === "results") return;
    target.stars += 1;
    note(this.state, `\u{1F527} ${target.name} +1 \u2B50 (cheat)`);
    this.assisted = true;
    this.bump();
  }

  cheatForceMinigame(): void {
    if (this.state.phase !== "board") return;
    this.state.forceMG = true;
    note(this.state, "\u{1F527} Forced minigame after this round");
    this.assisted = true;
    this.bump();
  }

  cheatSkipTurn(): void {
    const s = this.state;
    if (s.phase === "results" || s.phase === "bonus") return;
    this.assisted = true;
    if (this.waiting && this.waiting.kinds.includes("skip")) {
      this.submit({ t: "skip" });
      return;
    }
    s.skipTurn = true;
    s.skipTarget = s.current;
    note(s, "\u23ED\uFE0F Next turn will be skipped (cheat)");
    this.bump();
  }

  private currentOrFirst(): number | null {
    if (this.state.current !== null) return this.state.current;
    return this.state.count > 0 ? 0 : null;
  }

  /* ---------------------------------- hint --------------------------------- */

  requestHint(): string {
    const s = this.state;
    let text: string;
    if (s.phase === "mg" && s.mg && s.mg.phase === "play") {
      text = minigameHint(s.mg);
      s.mg.flash = `\u{1F4A1} ${text}`;
      s.mg.hintUntil = s.mg.tick + 25;
    } else if (s.phase === "board" && s.sub === "pre" && s.current !== null && !s.players[s.current]?.cpu) {
      text = boardHint(s, s.current);
      s.banner = `\u{1F4A1} ${text}`;
    } else {
      text = "Wait for your turn, then roll the dice.";
      s.banner = `\u{1F4A1} ${text}`;
    }
    this.bump();
    return text;
  }

  /* ---------------------------- minigame inputs ---------------------------- */

  press(seat: number): boolean {
    return this.feedMiniGame({ k: "press", p: seat });
  }

  lane(seat: number, lane: number): boolean {
    return this.feedMiniGame({ k: "lane", p: seat, v: lane });
  }

  sequence(seat: number, value: number): boolean {
    return this.feedMiniGame({ k: "seq", p: seat, v: value });
  }

  guess(seat: number, target: number): boolean {
    return this.feedMiniGame({ k: "guess", p: seat, v: target });
  }

  private feedMiniGame(input: MiniGameInput): boolean {
    const mg = this.state.mg;
    if (!mg) return false;
    const accepted = miniGameInput(mg, input, this.state.players, this.random);
    if (accepted) this.bump();
    return accepted;
  }

  /* ------------------------------- match loop ------------------------------ */

  private *sleep(ms: number): MatchGen {
    yield { type: "sleep", ms };
  }

  private *waitTurn(player: number, kinds: WaitKind[], timeout = WAIT_TIMEOUT_MS): MatchGen<PestaAction | null> {
    const action = yield { type: "wait", kinds, player, timeout };
    return action ?? null;
  }

  private *matchLoop(): MatchGen {
    const s = this.state;
    let rolls: number[] = [];
    let guard = 0;
    do {
      rolls = Array.from({ length: s.count }, () => 1 + randInt(this.random, 10));
      guard += 1;
    } while (new Set(rolls).size !== rolls.length && guard < 60);
    s.orderRolls = [];
    for (let index = 0; index < s.count; index += 1) {
      s.orderRolls[index] = rolls[index] ?? 1;
      this.bump();
      yield* this.sleep(500);
    }
    s.order = Array.from({ length: s.count }, (_, index) => index).sort(
      (a, b) => (rolls[b] ?? 1) - (rolls[a] ?? 1),
    );
    note(s, `\u{1F3B2} Order: ${s.order.map((index) => s.players[index]?.name ?? `P${index + 1}`).join(" \u2192 ")}`);
    this.bump();
    yield* this.sleep(1400);
    yield* this.mainLoop();
  }

  private *mainLoop(): MatchGen {
    const s = this.state;
    s.phase = "board";
    for (let round = 1; round <= s.turns; round += 1) {
      s.round = round;
      s.banner = null;
      const remaining = s.turns - round + 1;
      if (remaining === 5) s.banner = "\u26A0\uFE0F 5 rounds left \u2014 bonus Stars can still flip this!";
      if (remaining === 1) s.banner = "\u{1F3C1} FINAL ROUND!";
      for (let turn = 0; turn < s.order.length; turn += 1) {
        s.turnIdx = turn;
        this.bump();
        yield* this.doTurn(s.order[turn] ?? 0);
      }
      if (s.forceMG) {
        s.forceMG = false;
        const forced = this.pickMinigame();
        if (forced) {
          note(s, `\u26A1 Forced minigame: ${forced.name}`);
          this.bump();
          yield* this.runMinigame(forced.id, Array.from({ length: s.count }, (_, index) => index));
        }
      }
      const chosen = this.pickMinigame();
      if (chosen) {
        yield* this.runMinigame(chosen.id, Array.from({ length: s.count }, (_, index) => index));
      }
    }
    yield* this.bonusPhase();
    yield* this.finish();
  }

  private pickMinigame() {
    const s = this.state;
    const pool = s.levelDef.minigamePool
      .map((id) => miniGameDef(id))
      .filter((def): def is NonNullable<typeof def> => Boolean(def));
    const valid = pool.length ? pool : [...MINIGAMES];
    let chosen = valid[randInt(this.random, valid.length)] ?? MINIGAMES[0];
    let guard = 0;
    while (chosen && chosen.id === s.lastMG && valid.length > 1 && guard < 20) {
      chosen = valid[randInt(this.random, valid.length)] ?? MINIGAMES[0];
      guard += 1;
    }
    s.lastMG = chosen?.id ?? null;
    return chosen;
  }

  private *doTurn(player: number): MatchGen {
    const s = this.state;
    const p = s.players[player];
    if (!p) return;
    s.current = player;
    s.sub = "pre";
    s.dice = null;
    s.prompt = null;
    s.itemUsed = false;
    s.double = false;
    s.stepsLeft = 0;
    this.bump();

    let rolled = false;
    let skipped = false;
    while (!rolled && !skipped) {
      if (s.skipTurn && s.skipTarget === player) {
        s.skipTurn = false;
        skipped = true;
        break;
      }
      if (p.cpu) {
        yield* this.sleep(650);
        this.cpuItem(player);
        rolled = true;
        break;
      }
      const action = yield* this.waitTurn(player, ["roll", "item", "skip"]);
      if (action === null) {
        p.cpu = true;
        note(s, `\u23F1\uFE0F ${p.name} was idle \u2014 CPU takes over`);
        this.bump();
        continue;
      }
      if (action.t === "skip") {
        skipped = true;
        break;
      }
      if (action.t === "roll") {
        rolled = true;
        break;
      }
      if (action.t === "item") {
        yield* this.useItem(player, action.v);
        s.itemUsed = true;
        this.bump();
      }
    }

    if (skipped) {
      s.skipTurn = false;
      s.sub = "done";
      s.prompt = null;
      s.dice = null;
      note(s, `\u23ED\uFE0F ${p.name}'s turn skipped (cheat)`);
      this.bump();
      yield* this.sleep(350);
      return;
    }

    s.sub = "rolling";
    for (let index = 0; index < 7; index += 1) {
      s.dice = s.double
        ? [1 + randInt(this.random, 10), 1 + randInt(this.random, 10)]
        : [1 + randInt(this.random, 10)];
      this.bump();
      yield* this.sleep(80);
    }
    const first = 1 + randInt(this.random, 10);
    const second = s.double ? 1 + randInt(this.random, 10) : 0;
    s.dice = second ? [first, second] : [first];
    note(s, `\u{1F3B2} ${p.name} rolled ${second ? `${first}+${second}=${first + second}` : first}`);
    this.bump();
    yield* this.sleep(650);
    s.sub = "moving";
    yield* this.moveSteps(player, first + second);
    yield* this.resolveLanding(player, 0);
    s.sub = "done";
    s.prompt = null;
    this.bump();
    yield* this.sleep(450);
  }

  private *moveSteps(player: number, steps: number): MatchGen {
    const s = this.state;
    const p = s.players[player];
    if (!p) return;
    let left = steps;
    while (left > 0) {
      const options = BOARD[p.pos]?.next ?? [];
      if (!options.length) return;
      let next = options[0] ?? 0;
      if (options.length > 1) {
        if (!p.cpu) {
          s.prompt = { kind: "fork", opts: [...options] };
          this.bump();
          const action = yield* this.waitTurn(player, ["fork"]);
          if (action === null) {
            p.cpu = true;
            next = cpuFork(options, s.star, this.random);
          } else if (action.t === "fork") {
            next = action.v;
          }
          s.prompt = null;
        } else {
          next = cpuFork(options, s.star, this.random);
        }
      }
      if (next === s.star && p.coins >= starPriceOf(s) && left > 1) {
        let stop = true;
        if (!p.cpu) {
          s.prompt = { kind: "shopPass" };
          this.bump();
          const action = yield* this.waitTurn(player, ["shop"]);
          if (action === null) p.cpu = true;
          else stop = action.t !== "shop" || action.v === "buy";
          s.prompt = null;
        }
        if (stop) {
          p.pos = next;
          s.stepsLeft = 0;
          this.bump();
          yield* this.sleep(260);
          return;
        }
      }
      p.pos = next;
      left -= 1;
      s.stepsLeft = left;
      this.bump();
      yield* this.sleep(260);
    }
  }

  private *resolveLanding(player: number, depth: number): MatchGen {
    const s = this.state;
    const p = s.players[player];
    if (!p) return;
    const space = BOARD[p.pos];
    if (!space) return;
    if (space.type === "blue") {
      gain(s, player, 3);
      note(s, `\u{1F535} ${p.name} +3 \u{1FA99}`);
    } else if (space.type === "red") {
      lose(s, player, 3);
      note(s, `\u{1F534} ${p.name} \u22123 \u{1FA99}`);
    } else if (space.type === "item") {
      if (p.items.length < MAX_ITEMS) {
        const item = [...ITEMS][randInt(this.random, ITEMS.length)];
        if (item) {
          p.items.push(item.id);
          note(s, `\u{1F381} ${p.name} got ${item.name}`);
        }
      } else {
        note(s, `\u{1F381} ${p.name}'s bag is full!`);
      }
    } else if (space.type === "event" && depth === 0) {
      p.stats.events += 1;
      this.bump();
      yield* this.sleep(400);
      yield* this.doEvent(player);
    } else if (space.type === "start") {
      note(s, `\u{1F6A9} ${p.name} on a safe space`);
    }
    this.bump();
    yield* this.sleep(650);
    if (p.pos === s.star) yield* this.starShop(player);
  }

  private *starShop(player: number): MatchGen {
    const s = this.state;
    const p = s.players[player];
    if (!p) return;
    const price = starPriceOf(s);
    if (p.coins < price) {
      note(s, `\u2B50 ${p.name} cannot afford a Star (needs ${price} \u{1FA99})`);
      this.bump();
      return;
    }
    let buy = true;
    if (!p.cpu) {
      s.prompt = { kind: "shop" };
      this.bump();
      const action = yield* this.waitTurn(player, ["shop"]);
      if (action === null) p.cpu = true;
      else buy = action.t !== "shop" || action.v === "buy";
      s.prompt = null;
    }
    if (buy) {
      p.coins -= price;
      p.stars += 1;
      note(s, `\u2B50 ${p.name} bought a Star! Total ${p.stars}\u2B50`);
      s.star = relocateStar(s.star, this.random);
      this.bump();
      yield* this.sleep(900);
    } else {
      note(s, `${p.name} skipped the Star`);
      this.bump();
    }
  }

  private *doEvent(player: number): MatchGen {
    const s = this.state;
    const p = s.players[player];
    if (!p) return;
    const event = randInt(this.random, 5);
    if (event === 0) {
      for (let index = 0; index < s.count; index += 1) gain(s, index, 2);
      s.banner = "\u{1F327}\uFE0F Coin Rain! Everyone +2 \u{1FA99}";
    } else if (event === 1) {
      gain(s, player, 5);
      s.banner = `\u{1F340} Lucky Day! ${p.name} +5 \u{1FA99}`;
    } else if (event === 2) {
      lose(s, player, 5);
      s.banner = `\u{1F99D} Thief! ${p.name} \u22125 \u{1FA99}`;
    } else if (event === 3) {
      p.pos = randInt(this.random, BOARD.length);
      s.banner = `\u{1F300} Teleport! ${p.name} moved to space #${p.pos}`;
      this.bump();
      yield* this.sleep(800);
      yield* this.resolveLanding(player, 1);
    } else {
      s.star = relocateStar(s.star, this.random);
      s.banner = `\u2B50 The Star moved to space #${s.star}!`;
    }
    if (s.banner) note(s, s.banner);
    this.bump();
    yield* this.sleep(900);
  }

  private applyItem(player: number, item: ItemId, target?: number): void {
    const s = this.state;
    const p = s.players[player];
    if (!p) return;
    if (item === "double") {
      s.double = true;
      note(s, `\u{1F3B2} ${p.name} used Double Dice!`);
    } else if (item === "magnet") {
      const front = frontOf(player, s.players, s.count);
      const victim = s.players[front];
      if (victim && front !== player) {
        const stolen = Math.min(5, victim.coins);
        victim.coins -= stolen;
        gain(s, player, stolen);
        note(s, `\u{1F9F2} ${p.name} stole ${stolen} \u{1FA99} from ${victim.name} (player ahead)`);
      }
    } else if (item === "swap" && target !== undefined) {
      const other = s.players[target];
      if (other) {
        const position = p.pos;
        p.pos = other.pos;
        other.pos = position;
        note(s, `\u{1F500} ${p.name} \u21C4 ${other.name} swapped places`);
      }
    }
  }

  private *useItem(player: number, index: number): MatchGen {
    const s = this.state;
    const p = s.players[player];
    const item = p?.items[index];
    if (!p || !item) return;
    p.items.splice(index, 1);
    if (item === "swap") {
      let target: number | null = null;
      s.prompt = { kind: "swap" };
      this.bump();
      const action = yield* this.waitTurn(player, ["itemTarget"]);
      if (action === null) p.cpu = true;
      else if (action.t === "itemTarget") target = action.v;
      s.prompt = null;
      if (target === null) {
        const others = Array.from({ length: s.count }, (_, idx) => idx).filter((idx) => idx !== player);
        target = others[randInt(this.random, others.length)] ?? null;
      }
      if (target !== null) this.applyItem(player, item, target);
    } else {
      this.applyItem(player, item);
    }
    this.bump();
    yield* this.sleep(450);
  }

  private cpuItem(player: number): void {
    const s = this.state;
    const p = s.players[player];
    if (!p) return;
    let index = p.items.indexOf("double");
    if (index >= 0) {
      p.items.splice(index, 1);
      this.applyItem(player, "double");
      this.bump();
      return;
    }
    index = p.items.indexOf("magnet");
    if (index >= 0) {
      const front = frontOf(player, s.players, s.count);
      if (front !== player && (s.players[front]?.coins ?? 0) >= 5) {
        p.items.splice(index, 1);
        this.applyItem(player, "magnet");
        this.bump();
        return;
      }
    }
    index = p.items.indexOf("swap");
    if (index >= 0 && this.random() < 0.35) {
      p.items.splice(index, 1);
      const others = Array.from({ length: s.count }, (_, idx) => idx).filter((idx) => idx !== player);
      const target = others[randInt(this.random, others.length)] ?? player;
      this.applyItem(player, "swap", target);
      this.bump();
    }
  }

  private *runMinigame(id: MiniGameId, parts: readonly number[], sudden = false): MatchGen<MiniGameResult | null> {
    const s = this.state;
    s.mg = buildMinigame(id, parts, s, this.random, sudden);
    s.phase = "mg";
    this.bump();
    for (let count = 5; count > 0; count -= 1) {
      if (s.mg) s.mg.count = count;
      this.bump();
      yield* this.sleep(1000);
    }
    const mg = s.mg;
    if (!mg) return null;
    mg.phase = "play";
    this.bump();
    while (mg.tick < mg.dur && !mg.early) {
      yield* this.sleep(100);
      mg.tick += 1;
      engineTick(mg, s.players, aiSkillOf(s), this.random);
      if (mg.tick % 2 === 0) this.bump();
    }
    mg.phase = "done";
    const result = minigameResults(mg, s.levelDef, sudden);
    mg.results = result.rows;
    mg.headline = result.headline;
    if (!sudden) {
      for (const row of result.rows) {
        if (row.coins > 0) gain(s, row.p, row.coins);
        if (row.win) {
          const p = s.players[row.p];
          if (p) p.stats.mg += 1;
        }
      }
      note(s, `\u{1F3AE} ${result.headline}`);
    }
    this.bump();
    yield* this.sleep(3600);
    s.mg = null;
    s.phase = "board";
    this.bump();
    return result;
  }

  private *bonusPhase(): MatchGen {
    const s = this.state;
    s.phase = "bonus";
    s.bonus = [];
    this.bump();
    yield* this.sleep(800);
    const categories: Array<[string, "mg" | "gained" | "events"]> = [
      ["\u{1F3AE} Minigame Star", "mg"],
      ["\u{1FA99} Coin Star", "gained"],
      ["\u2757 Event Star", "events"],
    ];
    for (const [label, key] of categories) {
      let best = -1;
      let winners: number[] = [];
      for (let index = 0; index < s.count; index += 1) {
        const value = s.players[index]?.stats[key] ?? 0;
        if (value > best) {
          best = value;
          winners = [index];
        } else if (value === best) {
          winners.push(index);
        }
      }
      if (best <= 0) {
        s.bonus.push({ label, winners: [], none: true });
      } else {
        winners.forEach((index) => {
          const p = s.players[index];
          if (p) p.stars += 1;
        });
        s.bonus.push({ label, winners });
      }
      this.bump();
      yield* this.sleep(1400);
    }
  }

  private *finish(): MatchGen {
    const s = this.state;
    const cmp = (a: number, b: number): number => standingCmp(a, b, s.players);
    let ranking = Array.from({ length: s.count }, (_, index) => index).sort(cmp);
    const leader = ranking[0] ?? 0;
    const top = ranking.filter((index) => cmp(index, leader) === 0);
    if (top.length > 1) {
      s.banner = "\u26A1 Sudden Death!";
      this.bump();
      yield* this.sleep(1200);
      const sudden = yield* this.runMinigame("button-dash", top, true);
      if (sudden) {
        const winners = sudden.rows.filter((row) => row.win).map((row) => row.p);
        ranking = [...winners, ...ranking.filter((index) => !winners.includes(index))];
        s.shared = winners.length > 1;
      }
    }
    s.ranking = ranking;
    s.phase = "results";
    s.campaignResult = evaluateCampaign(s, 0);
    const passed = Boolean(s.campaignResult.passed);
    const level = this.levelNum;
    if (!this.practice) {
      if (passed) {
        this.progress.unlocked = Math.max(this.progress.unlocked, Math.min(9999, level + 1));
        this.progress.lastLevel = Math.min(9999, level + 1);
        this.progress.wins += 1;
      } else {
        this.progress.lastLevel = level;
      }
    }
    const winner = s.ranking[0] ?? 0;
    const winnerStars = s.players[winner]?.stars ?? 0;
    if (!this.assisted) {
      this.progress.bestStars = Math.max(this.progress.bestStars, winnerStars);
      if (winner === 0) this.progress.bestWins += 1;
    }
    if (this.persist && !this.practice) saveProgress(this.progress);
    note(s, passed ? `\u2705 Level ${level} cleared!` : `\u274C ${s.campaignResult.reason}`);
    const result: PestaMatchResult = {
      level,
      name: s.levelDef.name,
      passed,
      reason: s.campaignResult.reason,
      ranking: [...s.ranking],
      winner,
      shared: s.shared,
      stars: s.players[0]?.stars ?? 0,
      coins: s.players[0]?.coins ?? 0,
      bestStars: this.progress.bestStars,
      bestWins: this.progress.bestWins,
      cheated: this.assisted,
      campaignWins: this.progress.wins,
    };
    this.lastResult = result;
    this.bump();
    this.events.onResult?.(result);
  }
}

/* ------------------------------- validation -------------------------------- */

export interface PlayoutResult {
  finished: boolean;
  virtualMs: number;
  ranking: number[];
  winner: number | null;
  campaign: CampaignResult | null;
}

/**
 * Deterministic all-CPU playout used by the campaign validator: proves the
 * scenario starts, progresses through minigames and reaches a result inside
 * the time budget.
 */
export function playOutLevel(levelNum: number, seed = 0x1d0d, maxVirtualMs = 3_000_000): PlayoutResult {
  const session = new PestaSession({
    level: levelNum,
    humanSeats: [false, false, false, false],
    random: mulberry32(seed),
    persist: false,
  });
  session.begin();
  let virtualMs = 0;
  const step = 250;
  while (virtualMs < maxVirtualMs && session.state.phase !== "results") {
    session.advance(step);
    virtualMs += step;
  }
  const finished = session.state.phase === "results";
  return {
    finished,
    virtualMs,
    ranking: [...session.state.ranking],
    winner: session.state.ranking[0] ?? null,
    campaign: session.state.campaignResult,
  };
}

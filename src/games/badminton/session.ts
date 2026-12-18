/*
 * Badminton play session: match flow, rally scoring, the bot, cheats, hint
 * and campaign progress. Rules and shuttle physics live in logic.ts; the
 * scene only renders this state and forwards input.
 *
 * Progress uses the gamespace.v2 namespace; the legacy badmintonCampaignV1
 * key is intentionally ignored (the migration resets progress).
 */
import {
  AI_REACH,
  CAP,
  CY0,
  CY1,
  DRAG,
  GRAV,
  HIT_MAX_Z,
  NET_Y,
  P_SPEED,
  REACH,
  SSL,
  SX0,
  SX1,
  SWING_CD_MS,
  TARGET,
  type BadmintonLevel,
  type Seat,
  type ShotChoice,
  type ShotType,
  type Shuttle,
  type Side,
  autoShot,
  clamp,
  clampHalf,
  isShotChoice,
  makeShuttle,
  pointsWon,
  resolveShot,
  stepShuttle,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.badminton";
const SCHEMA = 1;
const MAX_LEVEL = CAMPAIGN_LEVELS + 9999;

export type MatchPhase = "serve" | "rally" | "point" | "over";

export interface PlayerState {
  x: number;
  y: number;
  tx: number;
  ty: number;
  /** Swing animation counter. */
  sw: number;
  swType: ShotType;
  /** Session clock (seconds) of the last swing attempt. */
  lastSwing: number;
  moving: boolean;
}

export type MatchEventKind = "none" | "toss" | "point" | "over";

export interface MatchEvent {
  seq: number;
  kind: MatchEventKind;
  winner?: Seat;
  cause?: string;
  x?: number;
  y?: number;
  in?: boolean;
  server?: Seat;
}

export interface MatchRules {
  target: number;
  cap: number;
  winBy: number;
}

export interface MatchState {
  sides: [Side, Side];
  score: [number, number];
  server: Seat;
  phase: MatchPhase;
  /** Session clock (seconds) at which the phase auto-advances. */
  until: number;
  players: [PlayerState, PlayerState];
  shuttle: Shuttle | null;
  rally: number;
  winner: Seat | null;
  ev: MatchEvent;
  levelId: number;
  rules: MatchRules;
  nextLevel?: number | null;
  cleared?: boolean;
}

export interface BadmintonProgress {
  schema: number;
  /** Current level (resumes at the next unplayed level after a win). */
  level: number;
  /** Best level reached. */
  best: number;
}

export interface BadmintonMatchResult {
  level: number;
  name: string;
  won: boolean;
  score: [number, number];
  target: number;
  winBy: number;
  best: boolean;
  campaignComplete: boolean;
  endless: boolean;
}

export interface BadmintonEvents {
  onHud?: () => void;
  onMatchEnd?: (result: BadmintonMatchResult) => void;
}

export interface BadmintonDeps {
  random?: () => number;
}

export type CheatKey = "auto" | "reach" | "slow" | "freeze";

export const CHEAT_LIST: ReadonlyArray<readonly [CheatKey, string]> = [
  ["auto", "Auto swing"],
  ["reach", "Big reach"],
  ["slow", "Slow shuttle"],
  ["freeze", "Freeze bot"],
];

export interface InputState {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
}

export const NO_INPUT: InputState = { up: false, down: false, left: false, right: false };

function clampLevel(value: number): number {
  const n = Math.floor(Number(value) || 1);
  return Math.min(MAX_LEVEL, Math.max(1, n));
}

function freshProgress(): BadmintonProgress {
  return { schema: SCHEMA, level: 1, best: 1 };
}

function loadProgress(): BadmintonProgress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null",
    ) as Partial<BadmintonProgress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      level: clampLevel(Number(raw.level) || 1),
      best: clampLevel(Number(raw.best) || 1),
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: BadmintonProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

function moveToward(player: PlayerState, speed: number, dt: number): void {
  const dx = player.tx - player.x;
  const dy = player.ty - player.y;
  const distance = Math.hypot(dx, dy);
  if (distance > 1) {
    const step = Math.min(distance, speed * dt);
    player.x += (dx / distance) * step;
    player.y += (dy / distance) * step;
    player.moving = true;
  } else {
    player.moving = false;
  }
}

export class BadmintonSession {
  levelIndex: number;
  level: BadmintonLevel;
  state: MatchState;
  readonly cheats: Record<CheatKey, boolean> = {
    auto: false,
    reach: false,
    slow: false,
    freeze: false,
  };
  hintOn = false;
  shotSel: ShotChoice = "auto";

  private progress: BadmintonProgress;
  private practice = false;
  private readonly events: BadmintonEvents;
  private readonly random: () => number;
  private me = { x: 240, y: 640, tx: 240, ty: 640 };
  private now = 0;
  private acc = 0;
  private aiThink = 0;
  private aiTX = 240;
  private aiTY = 200;
  private inputDir = { ax: 0, ay: 0 };

  constructor(events: BadmintonEvents = {}, deps: BadmintonDeps = {}) {
    this.events = events;
    this.random = deps.random ?? (() => Math.random());
    this.progress = loadProgress();
    this.levelIndex = 1;
    this.level = levelConfig(1);
    this.state = this.createMatch();
    // load() emits nothing: the scene's session field is not assigned yet.
    this.load(this.progress.level);
  }

  /* ------------------------------- getters ------------------------------- */

  get mySide(): Side {
    return this.state.sides[0];
  }

  get flip(): boolean {
    return this.mySide === "T";
  }

  get scoreMe(): number {
    return this.state.score[0];
  }

  get scoreOpp(): number {
    return this.state.score[1];
  }

  get bestLevel(): number {
    return this.progress.best;
  }

  get meTarget(): { x: number; y: number } {
    return { x: this.me.tx, y: this.me.ty };
  }

  get gravity(): number {
    return GRAV * (this.level.shuttle?.gravMul ?? 1);
  }

  get drag(): number {
    return DRAG * (this.level.shuttle?.dragMul ?? 1);
  }

  get endless(): boolean {
    return this.levelIndex > CAMPAIGN_LEVELS;
  }

  get matchPoint(): boolean {
    const [a, b] = this.state.score;
    const rules = this.state.rules;
    const at = (rules.target || TARGET) - 1;
    const lead = rules.winBy ? rules.winBy - 1 : 1;
    return (a >= at || b >= at) && Math.abs(a - b) >= lead && this.state.phase !== "over";
  }

  get suggestedShot(): ShotType {
    const shuttle = this.state.shuttle;
    if (shuttle && shuttle.live) return autoShot(shuttle, 0.3);
    return "clear";
  }

  /* ------------------------------ campaign ------------------------------- */

  /** Loads a level and starts a fresh match. Emits nothing. */
  load(index: number): void {
    this.levelIndex = clampLevel(index);
    this.level = levelConfig(this.levelIndex);
    this.state = this.createMatch();
    this.acc = 0;
    this.aiThink = 0;
    this.practice = false;
    const player = this.state.players[0];
    this.me = { x: player.x, y: player.y, tx: player.x, ty: player.y };
  }

  /** Loads any level for practice; the run never saves progress or bests. */
  cheatLoad(index: number): void {
    this.load(index);
    this.practice = true;
  }

  restart(): void {
    this.load(this.levelIndex);
    this.events.onHud?.();
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.load(1);
    this.events.onHud?.();
  }

  next(): void {
    this.load(this.levelIndex + 1);
    this.events.onHud?.();
  }

  goTo(index: number): boolean {
    if (index < 1) return false;
    this.load(index);
    this.events.onHud?.();
    return true;
  }

  get canNavigate(): boolean {
    return this.levelIndex < MAX_LEVEL;
  }

  rematch(): void {
    this.state = this.createMatch();
    this.acc = 0;
    this.aiThink = 0;
    const player = this.state.players[0];
    this.me = { x: player.x, y: player.y, tx: player.x, ty: player.y };
    this.events.onHud?.();
  }

  /* -------------------------------- input -------------------------------- */

  /** Direct pointer aim: clamps the target into the player's half. */
  moveTo(x: number, y: number): void {
    const target = clampHalf(this.mySide, x, y);
    this.me.tx = target.x;
    this.me.ty = target.y;
  }

  /** Swing (auto / clear / drop / smash). Serves when it is your serve. */
  swing(shot: ShotChoice = "auto"): void {
    const choice: ShotChoice = isShotChoice(shot) ? shot : "auto";
    this.shotSel = choice;
    if (this.state.phase === "over") {
      this.rematch();
      return;
    }
    const { ax, ay } = this.inputDir;
    if (this.state.phase === "serve" && this.state.server === 0) {
      this.doServe(0, ax, ay);
    } else if (this.state.phase === "rally") {
      this.tryHit(0, choice, ax, ay);
    }
  }

  toggleCheat(key: CheatKey): boolean {
    this.cheats[key] = !this.cheats[key];
    this.events.onHud?.();
    return this.cheats[key];
  }

  hint(): boolean {
    this.hintOn = !this.hintOn;
    this.events.onHud?.();
    return this.hintOn;
  }

  cheatPoint(): void {
    if (this.state.phase !== "over") this.scorePoint(0, "cheat");
  }

  cheatWin(): void {
    if (this.state.phase === "over") return;
    this.state.score[0] = Math.min(CAP, Math.max(TARGET, this.state.score[1] + 2));
    this.endMatch(0);
  }

  /* ------------------------------ simulation ----------------------------- */

  /** Advances the match clock, player intent, AI and fixed-step physics. */
  advance(dtReal: number, input: InputState = NO_INPUT): void {
    const dt = clamp(dtReal, 0, 0.1);
    if (dt <= 0) return;
    this.now += dt;
    this.applyIntent(dt, input);
    this.tick(dt);
  }

  private applyIntent(dt: number, input: InputState): void {
    const kx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const ky = (input.down ? 1 : 0) - (input.up ? 1 : 0);
    const norm = Math.max(1, Math.hypot(kx, ky));
    const facing = this.flip ? -1 : 1;
    this.inputDir = { ax: (kx / norm) * facing, ay: (ky / norm) * facing };
    if (!kx && !ky) return;
    this.me.tx += (kx / norm) * P_SPEED * dt * facing;
    this.me.ty += (ky / norm) * P_SPEED * dt * facing;
    const bounded = clampHalf(this.mySide, this.me.tx, this.me.ty);
    this.me.tx = bounded.x;
    this.me.ty = bounded.y;
  }

  private tick(dt: number): void {
    const st = this.state;
    const player = st.players[0];
    player.tx = this.me.tx;
    player.ty = this.me.ty;
    moveToward(player, P_SPEED, dt);
    this.aiTick(dt);

    if (st.phase === "serve") {
      if (this.now > st.until) this.doServe(st.server);
      if (this.cheats.auto && st.server === 0) this.doServe(0);
    } else if (st.phase === "point") {
      if (this.now > st.until) this.placeForServe(st);
    } else if (st.phase === "rally" && st.shuttle) {
      const scale = this.cheats.slow ? 0.55 : 1;
      this.acc += dt * scale;
      const stepSeconds = 1 / 120;
      let steps = 0;
      while (this.acc >= stepSeconds && steps++ < 6 && st.shuttle.live) {
        this.acc -= stepSeconds;
        const ev = stepShuttle(st.shuttle, stepSeconds * 1000, this.gravity, this.drag);
        if (ev) {
          this.scorePoint(ev.winner, ev.type, ev.x, ev.y, ev.type === "land" ? ev.in : false);
          break;
        }
      }
      if (this.cheats.auto && st.phase === "rally") this.tryHit(0, "auto", 0, 0);
    }
  }

  private isHuman(index: Seat): boolean {
    return index === 0;
  }

  private createMatch(): MatchState {
    const start = this.level.start ?? [0, 0];
    const cap = this.level.cap || CAP;
    const myStart = clamp(Math.trunc(Number(start[0]) || 0), 0, cap - 1);
    const opStart = clamp(Math.trunc(Number(start[1]) || 0), 0, cap - 1);
    const server: Seat = this.random() < 0.5 ? 0 : 1;
    const state: MatchState = {
      sides: ["B", "T"],
      score: [myStart, opStart],
      server,
      phase: "serve",
      until: 0,
      players: [
        { x: 240, y: 640, tx: 240, ty: 640, sw: 0, swType: "clear", lastSwing: 0, moving: false },
        { x: 240, y: 200, tx: 240, ty: 200, sw: 0, swType: "clear", lastSwing: 0, moving: false },
      ],
      shuttle: null,
      rally: 0,
      winner: null,
      ev: { seq: 1, kind: "toss", server },
      levelId: this.level.id,
      rules: {
        target: this.level.target || TARGET,
        cap: this.level.cap || CAP,
        winBy: this.level.winBy || 2,
      },
    };
    this.placeForServe(state);
    return state;
  }

  private placeForServe(state: MatchState): void {
    const server = state.server;
    const side = state.sides[server];
    const y = side === "B" ? CY1 - 55 : CY0 + 55;
    const x = 240 + (this.random() * 80 - 40);
    state.players[server].x = x;
    state.players[server].tx = x;
    state.players[server].y = y;
    state.players[server].ty = y;
    state.phase = "serve";
    state.until = this.now + (this.isHuman(server) ? 3.2 : 0.95);
    state.shuttle = null;
  }

  private aimTarget(by: Seat, ax: number, ay: number): { x: number; y: number } | null {
    if (!ax && !ay) return null;
    const dir = this.state.sides[by] === "B" ? -1 : 1;
    const near = NET_Y + dir * SSL;
    const far = dir > 0 ? CY1 : CY0;
    const depth = clamp((1 + ay * dir) / 2, 0, 1);
    return {
      x: clamp(240 + ax * 150, SX0 + 18, SX1 - 18),
      y: near + (far - near) * depth,
    };
  }

  private doServe(index: Seat, ax = 0, ay = 0): void {
    const st = this.state;
    const player = st.players[index];
    const side = st.sides[index];
    const dir = side === "B" ? -1 : 1;
    const topIndex: Seat = st.sides[0] === "T" ? 0 : 1;
    const opp = st.players[(1 - index) as Seat];
    let aimX = opp.x < 240 ? SX1 - 30 : SX0 + 30;
    let aimY: number | null = null;
    const target = this.aimTarget(index, ax, ay);
    if (target) {
      aimX = target.x;
      aimY = target.y;
    }
    const shuttle = makeShuttle(player.x, player.y + dir * 22, 50, 0, 0, 0, index);
    resolveShot(shuttle, "serve", index, aimX, topIndex, aimY, this.gravity, this.drag);
    st.shuttle = shuttle;
    st.phase = "rally";
    st.rally += 1;
    player.sw += 1;
    player.swType = "serve";
  }

  private tryHit(index: Seat, shot: ShotChoice, ax: number, ay: number): void {
    const st = this.state;
    const player = st.players[index];
    const shuttle = st.shuttle;
    if (this.now - player.lastSwing < SWING_CD_MS / 1000) return;
    player.lastSwing = this.now;
    player.sw += 1;
    const ai = this.level.ai;
    const baseReach = index === 1 ? ai.reach || AI_REACH : REACH;
    const reach = index === 0 && this.cheats.reach ? REACH * 1.9 : baseReach;
    const side = st.sides[index];
    const ownSide = shuttle ? (side === "B" ? shuttle.y > NET_Y : shuttle.y < NET_Y) : false;
    if (
      st.phase !== "rally" ||
      !shuttle ||
      !shuttle.live ||
      shuttle.last === index ||
      !ownSide ||
      shuttle.z > HIT_MAX_Z ||
      Math.hypot(shuttle.x - player.x, shuttle.y - player.y) > reach
    ) {
      player.swType = shot === "auto" ? "clear" : shot;
      return;
    }
    const topIndex: Seat = st.sides[0] === "T" ? 0 : 1;
    const opp = st.players[(1 - index) as Seat];
    let aimX = opp.x < 240 ? SX1 - 40 : SX0 + 40;
    let aimY: number | null = null;
    const target = this.aimTarget(index, ax, ay);
    if (target) {
      aimX = target.x;
      aimY = target.y;
    }
    if (index === 1) aimX += (this.random() * 2 - 1) * (ai.aimErr ?? 30);
    const type: ShotType = shot === "auto" ? autoShot(shuttle, index === 1 ? this.random() : 0.3) : shot;
    player.swType = resolveShot(shuttle, type, index, aimX, topIndex, aimY, this.gravity, this.drag);
  }

  private aiTick(dt: number): void {
    const index: Seat = 1;
    const st = this.state;
    const player = st.players[index];
    const shuttle = st.shuttle;
    const ai = this.level.ai;
    if (st.phase === "serve" && st.server === index && this.now > st.until) {
      this.doServe(index);
      return;
    }
    if (this.cheats.freeze) return;
    const speed = ai.speed * (this.cheats.slow ? 0.55 : 1);
    if (st.phase === "rally" && shuttle && shuttle.live) {
      if (this.now > this.aiThink) {
        const topIndex: Seat = st.sides[0] === "T" ? 0 : 1;
        const sim = makeShuttle(shuttle.x, shuttle.y, shuttle.z, shuttle.vx, shuttle.vy, shuttle.vz, shuttle.last);
        sim.serving = shuttle.serving;
        sim.sideTop = topIndex;
        let guard = 0;
        while (sim.live && guard++ < 900) stepShuttle(sim, 16, this.gravity, this.drag);
        const error = ai.aimErr ?? 30;
        const target = clampHalf(
          "T",
          sim.x + (this.random() * 2 - 1) * error,
          Math.min(sim.y, NET_Y - 40),
        );
        this.aiTX = target.x;
        this.aiTY = target.y;
        this.aiThink = this.now + (ai.think ?? 220) / 1000;
      }
      player.tx = this.aiTX;
      player.ty = this.aiTY;
      const reach = ai.reach || AI_REACH;
      if (
        shuttle.last !== index &&
        shuttle.y < NET_Y &&
        shuttle.z <= HIT_MAX_Z &&
        Math.hypot(shuttle.x - player.x, shuttle.y - player.y) <= reach
      ) {
        // Miss chance keeps the early levels forgiving.
        if (this.random() >= (ai.miss ?? 0)) this.doSwing(index, "auto");
      }
    } else {
      player.tx = 240;
      player.ty = 200;
    }
    moveToward(player, speed, dt);
  }

  private doSwing(index: Seat, shot: ShotChoice, ax = 0, ay = 0): void {
    if (this.state.phase === "serve" && this.state.server === index) {
      this.doServe(index, ax, ay);
    } else if (this.state.phase === "rally") {
      this.tryHit(index, shot, ax, ay);
    }
  }

  private scorePoint(
    winner: Seat,
    cause: string,
    x?: number,
    y?: number,
    inCourt = false,
  ): void {
    const st = this.state;
    st.score[winner] += 1;
    st.server = winner;
    st.shuttle = null;
    st.ev = { seq: st.ev.seq + 1, kind: "point", winner, cause, x, y, in: inCourt };
    const rules = st.rules;
    const done = pointsWon(st.score[0], st.score[1], rules.target, rules.cap, rules.winBy);
    if (done !== null) {
      this.endMatch(done);
      return;
    }
    st.phase = "point";
    st.until = this.now + 1.25;
  }

  private endMatch(winner: Seat): void {
    const st = this.state;
    st.winner = winner;
    st.phase = "over";
    const won = winner === 0;
    let best = false;
    if (won) {
      const next = this.levelIndex + 1;
      if (!this.practice) {
        if (next > this.progress.best) {
          this.progress.best = next;
          best = true;
        }
        this.progress.level = Math.max(this.progress.level, next);
        saveProgress(this.progress);
      }
      st.nextLevel = next;
      st.cleared = true;
    } else {
      st.nextLevel = this.levelIndex;
      st.cleared = false;
    }
    st.ev = { seq: st.ev.seq + 1, kind: "over", winner };
    this.events.onMatchEnd?.({
      level: this.levelIndex,
      name: this.level.name,
      won,
      score: [st.score[0], st.score[1]],
      target: st.rules.target,
      winBy: st.rules.winBy,
      best,
      campaignComplete: won && this.levelIndex === CAMPAIGN_LEVELS,
      endless: this.endless,
    });
  }
}

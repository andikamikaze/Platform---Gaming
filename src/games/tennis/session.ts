/*
 * Tennis play session: match flow, tennis scoring, the bot, cheats, hint and
 * campaign progress. Rules, physics and level tuning live in logic.ts; the
 * scene only renders this state and forwards input.
 *
 * Progress uses the gamespace.v2 namespace; the legacy tennisCampaign keys
 * are intentionally ignored (the migration resets progress).
 */
import {
  C,
  CHARGE_TIME,
  CPU_REACH,
  PSPEED,
  REACH,
  SWING_T,
  TOSS_T,
  type Ball,
  type BallKind,
  type HitKind,
  type Seat,
  type ShotMod,
  type TennisLevel,
  clamp,
  hitBall,
  inServiceBox,
  isIn,
  landPos,
  pointLabel,
  scorePoint,
  serveBall,
  sideOf,
  stepBall,
  surfaceById,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";
import type { TennisOnline, TennisOnlinePlayer, TennisOnlineState } from "./online";

const STORAGE_KEY = "gamespace.v2.tennis";
const SCHEMA = 1;
const MAX_LEVEL = CAMPAIGN_LEVELS + 9999;

export type MatchPhase = "serve" | "toss" | "rally" | "point" | "over";

export interface PlayerState {
  x: number;
  y: number;
  charge: number;
  charging: boolean;
  swingT: number;
  swingDir: 1 | -1;
  shot: string;
  input: { x: number; y: number };
}

export interface ServePlan {
  p: number;
  aim: number;
  noiseX: number;
}

export type FxKind = "bounce" | "net" | "smash";

export interface MatchFx {
  id: number;
  kind: FxKind;
  x: number;
  y: number;
}

export interface MatchMsg {
  code: string;
  side: number;
  id: number;
}

export interface MatchToast {
  code: string;
  side: number;
  id: number;
}

export interface MatchState {
  phase: MatchPhase;
  levelNum: number;
  level: TennisLevel;
  pts: [number, number];
  games: [number, number];
  server: Seat;
  serveNum: 1 | 2;
  boxLeft: boolean;
  ball: Ball | null;
  ballKind: BallKind;
  lastHitter: Seat | -1;
  bounces: number;
  serveFlight: boolean;
  players: [PlayerState, PlayerState];
  plan: ServePlan | null;
  tossT: number;
  waitT: number;
  cpuT: number;
  cpuWait: number;
  hits: number;
  bestRally: number;
  aces: [number, number];
  winner: Seat | -1;
  msg: MatchMsg | null;
  toast: MatchToast | null;
  fx: MatchFx | null;
  t: number;
}

export interface TennisProgress {
  schema: number;
  /** Highest unlocked level. */
  level: number;
  /** Best level reached. */
  best: number;
}

export interface TennisMatchResult {
  level: number;
  name: string;
  won: boolean;
  games: [number, number];
  aces: [number, number];
  bestRally: number;
  best: boolean;
  endless: boolean;
}

export interface TennisEvents {
  onHud?: () => void;
  onMatchEnd?: (result: TennisMatchResult) => void;
}

export interface TennisDeps {
  random?: () => number;
}

export type CheatKey = "auto" | "slow" | "reach" | "perfect" | "speed" | "weak";

export const CHEAT_LIST: ReadonlyArray<readonly [CheatKey, string]> = [
  ["auto", "Auto swing"],
  ["slow", "Slow motion"],
  ["reach", "Big reach"],
  ["perfect", "Perfect serve"],
  ["speed", "Fast run"],
  ["weak", "Weak CPU"],
];

export interface Intent {
  dx: number;
  dy: number;
}

export const NO_INTENT: Intent = { dx: 0, dy: 0 };

function clampLevel(value: number): number {
  const n = Math.floor(Number(value) || 1);
  return Math.min(MAX_LEVEL, Math.max(1, n));
}

function freshProgress(): TennisProgress {
  return { schema: SCHEMA, level: 1, best: 1 };
}

function loadProgress(): TennisProgress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null",
    ) as Partial<TennisProgress> | null;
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

function saveProgress(progress: TennisProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

function makePlayer(y: number): PlayerState {
  return {
    x: C.cx,
    y,
    charge: 0,
    charging: false,
    swingT: 0,
    swingDir: 1,
    shot: "",
    input: { x: 0, y: 0 },
  };
}

function toMatchPlayer(player: TennisOnlinePlayer): PlayerState {
  return {
    x: player.x,
    y: player.y,
    charge: 0,
    charging: false,
    swingT: player.swingT,
    swingDir: player.swingDir,
    shot: player.shot,
    input: { x: player.dx, y: player.dy },
  };
}

export class TennisSession {
  levelIndex: number;
  level: TennisLevel;
  state: MatchState;
  readonly cheats: Record<CheatKey, boolean> = {
    auto: false,
    slow: false,
    reach: false,
    perfect: false,
    speed: false,
    weak: false,
  };
  hintOn = false;
  online: TennisOnline | null = null;

  private progress: TennisProgress;
  private variation = 0;
  private seq = 0;
  private practice = false;
  private readonly events: TennisEvents;
  private readonly random: () => number;

  constructor(events: TennisEvents = {}, deps: TennisDeps = {}) {
    this.events = events;
    this.random = deps.random ?? (() => Math.random());
    this.progress = loadProgress();
    this.levelIndex = clampLevel(this.progress.level);
    this.level = levelConfig(this.levelIndex);
    // Emits nothing: the scene assigns its session field after construction.
    this.state = this.createMatch(this.levelIndex, this.level);
  }

  /* ------------------------------- getters ------------------------------- */

  get endless(): boolean {
    return this.levelIndex > CAMPAIGN_LEVELS;
  }

  get bestLevel(): number {
    return this.progress.best;
  }

  get scoreLabels(): [string, string] {
    return pointLabel(this.state.pts);
  }

  get gamesLabel(): string {
    return `${this.state.games[0]}-${this.state.games[1]}`;
  }

  get serverName(): string {
    if (this.onlineMode) return this.state.server === this.onlineSeat ? "You" : "Rival";
    return this.state.server === 0 ? "You" : "CPU";
  }

  get charge(): number {
    return this.state.players[this.onlineSeat].charge;
  }

  get onlineMode(): boolean {
    return this.online !== null;
  }

  /** Seat this client controls: the room seat online, seat 0 offline. */
  get onlineSeat(): Seat {
    return this.online?.seat ?? 0;
  }

  get canNavigate(): boolean {
    return this.levelIndex < MAX_LEVEL;
  }

  /** Deuce / advantage / second-serve chip text. */
  get stateLabel(): string {
    const st = this.state;
    if (st.serveNum === 2) return "2nd serve";
    const a = st.pts[0];
    const b = st.pts[1];
    if (a >= 3 && b >= 3) {
      if (a === b) return "Deuce";
      if (a > b) return "Adv you";
      return this.onlineMode ? "Adv rival" : "Adv CPU";
    }
    return "";
  }

  get phaseText(): string {
    const st = this.state;
    switch (st.phase) {
      case "serve":
        if (this.onlineMode) return st.server === this.onlineSeat ? "Your serve" : "Rival serves";
        return st.server === 0 ? "Your serve" : "CPU serves";
      case "toss":
        return "Serve!";
      case "rally":
        return "Rally";
      case "point":
        return "Point";
      case "over":
        return "Set over";
      default:
        return "Ready";
    }
  }

  /* ------------------------------- online -------------------------------- */

  setOnline(online: TennisOnline): void {
    this.online = online;
    this.events.onHud?.();
  }

  /** Adopts the authoritative realtime snapshot for rendering and HUD. */
  applyOnlineState(state: TennisOnlineState): void {
    const level: TennisLevel = { ...this.level, surf: "hard", target: state.target };
    this.level = level;
    const players: [PlayerState, PlayerState] = [
      toMatchPlayer(state.players[0]),
      toMatchPlayer(state.players[1]),
    ];
    if (state.plan) players[state.server].charge = state.plan.p;
    this.state = {
      phase: state.phase,
      levelNum: 0,
      level,
      pts: [state.pts[0], state.pts[1]],
      games: [state.games[0], state.games[1]],
      server: state.server,
      serveNum: state.serveNum,
      boxLeft: state.boxLeft,
      ball: state.ball ? { ...state.ball } : null,
      ballKind: state.ballKind,
      lastHitter: state.lastHitter,
      bounces: state.bounces,
      serveFlight: state.serveFlight,
      players,
      plan: state.plan ? { ...state.plan } : null,
      tossT: state.tossT,
      waitT: state.waitT,
      cpuT: 0,
      cpuWait: 0,
      hits: state.hits,
      bestRally: 0,
      aces: [0, 0],
      winner: state.winner,
      msg: null,
      toast: null,
      fx: null,
      t: state.t,
    };
    this.events.onHud?.();
  }

  /* ------------------------------ campaign ------------------------------- */
  /** Loads a level and starts a fresh match. Emits nothing. */
  load(index: number): void {
    this.levelIndex = clampLevel(index);
    this.level = levelConfig(this.levelIndex, this.variation);
    this.state = this.createMatch(this.levelIndex, this.level);
    this.practice = false;
  }

  restart(): void {
    this.load(this.levelIndex);
    this.events.onHud?.();
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.variation = 0;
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

  /** Loads any level for practice; the match never changes saved progress. */
  cheatGoTo(index: number): boolean {
    if (!this.goTo(index)) return false;
    this.practice = true;
    return true;
  }

  /** New opponent for endless levels, replay for handcrafted ones. */
  reroll(): void {
    if (this.endless) {
      this.variation += 1;
      this.level = levelConfig(this.levelIndex, this.variation);
      this.state = this.createMatch(this.levelIndex, this.level);
      this.toastMsg("reroll", -1);
    } else {
      this.state = this.createMatch(this.levelIndex, this.level);
      this.toastMsg("retry", -1);
    }
    this.events.onHud?.();
  }

  /* -------------------------------- input -------------------------------- */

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

  /** Press swing / serve button: starts charging on your serve, else swings. */
  pressAction(mod: ShotMod = null): void {
    const st = this.state;
    if (st.phase === "serve" && st.server === 0) {
      st.players[0].charging = true;
      return;
    }
    if (st.phase === "rally") this.trySwing(0, { mod });
  }

  /** Release swing / serve button: launches the toss when charging. */
  releaseAction(aim: number): void {
    const st = this.state;
    const pl = st.players[0];
    if (st.phase === "serve" && st.server === 0 && pl.charging) {
      this.startToss(0, pl.charge, aim, this.serveNoise(pl.charge));
    }
  }

  cheatPoint(): void {
    if (this.state.phase === "over") return;
    this.pointTo(0, "cheat");
  }

  cheatGame(): void {
    if (this.state.phase === "over") return;
    this.awardGame(0);
  }

  cheatSet(): void {
    const st = this.state;
    if (st.phase === "over") return;
    st.winner = 0;
    st.phase = "over";
    this.banner("set", 0);
    this.endMatch(0);
  }

  /* ------------------------------ simulation ----------------------------- */

  /** Advances the match clock, movement intent, AI and ball physics. */
  advance(dtReal: number, intent: Intent = NO_INTENT): void {
    const dt = clamp(dtReal, 0, 0.1);
    if (dt <= 0) return;
    const st = this.state;
    st.players[0].input.x = clamp(intent.dx, -1, 1);
    st.players[0].input.y = clamp(intent.dy, -1, 1);
    this.tick(dt);
  }

  private createMatch(levelNum: number, level: TennisLevel): MatchState {
    const server: Seat = this.random() < 0.5 ? 0 : 1;
    const st: MatchState = {
      phase: "serve",
      levelNum,
      level,
      pts: [0, 0],
      games: [0, 0],
      server,
      serveNum: 1,
      boxLeft: true,
      ball: null,
      ballKind: "serve",
      lastHitter: -1,
      bounces: 0,
      serveFlight: false,
      players: [makePlayer(660), makePlayer(140)],
      plan: null,
      tossT: 0,
      waitT: 0,
      cpuT: 0,
      cpuWait: 0,
      hits: 0,
      bestRally: 0,
      aces: [0, 0],
      winner: -1,
      msg: null,
      toast: null,
      fx: null,
      t: 0,
    };
    this.placeServe(st);
    st.toast = { code: "toss", side: server, id: ++this.seq };
    return st;
  }

  private placeServe(st: MatchState): void {
    const even = (st.pts[0] + st.pts[1]) % 2 === 0;
    st.boxLeft = st.server === 0 ? even : !even;
    st.phase = "serve";
    st.ball = null;
    st.lastHitter = -1;
    st.bounces = 0;
    st.serveFlight = false;
    st.hits = 0;
    st.plan = null;
    const srv = st.server;
    const recv = (1 - srv) as Seat;
    const sp = st.players[srv];
    const rp = st.players[recv];
    sp.x = C.cx + (st.boxLeft ? 26 : -26);
    sp.y = srv === 0 ? C.y1 - 30 : C.y0 + 30;
    rp.x = st.boxLeft ? (C.x0 + C.cx) / 2 : (C.cx + C.x1) / 2;
    rp.y = recv === 0 ? 690 : 120;
    sp.charge = 0;
    sp.charging = false;
    sp.input.x = 0;
    sp.input.y = 0;
    rp.charge = 0;
    rp.charging = false;
    rp.input.x = 0;
    rp.input.y = 0;
    st.cpuT = srv === 1 ? 0.9 + this.random() * 0.5 : 0;
    st.cpuWait = 0;
  }

  private newPoint(): void {
    this.state.serveNum = 1;
    this.placeServe(this.state);
  }

  private banner(code: string, side: number): void {
    this.state.msg = { code, side, id: ++this.seq };
  }

  private toastMsg(code: string, side: number): void {
    this.state.toast = { code, side, id: ++this.seq };
  }

  private emitFx(kind: FxKind, x: number, y: number): void {
    this.state.fx = { kind, x, y, id: ++this.seq };
  }

  private fault(): void {
    const st = this.state;
    if (st.serveNum === 1) {
      st.serveNum = 2;
      this.banner("fault", st.server);
      this.placeServe(st);
    } else {
      this.pointTo((1 - st.server) as Seat, "doublefault");
    }
  }

  private serveNoise(p: number): number {
    return p > 0.85 ? (this.random() - 0.5) * 2 * (p - 0.85) * 260 : 0;
  }

  private startToss(side: Seat, p: number, aim: number, noiseX: number): void {
    const st = this.state;
    if (st.phase !== "serve" || st.server !== side) return;
    let power = p;
    let noise = noiseX;
    if (side === 0 && this.cheats.perfect) {
      power = 0.65;
      noise = 0;
    }
    st.plan = { p: clamp(power, 0, 1), aim: clamp(aim, -1, 1), noiseX: noise };
    st.phase = "toss";
    st.tossT = TOSS_T;
    st.players[side].charging = false;
  }

  private launchServe(): void {
    const st = this.state;
    const plan = st.plan;
    if (!plan) return;
    const srv = st.server;
    const pl = st.players[srv];
    st.ball = serveBall(srv, plan.p, plan.aim, st.boxLeft, plan.noiseX);
    st.phase = "rally";
    st.serveFlight = true;
    st.bounces = 0;
    st.lastHitter = srv;
    st.hits = 1;
    st.ballKind = "serve";
    pl.swingT = SWING_T;
    pl.swingDir = 1;
    pl.shot = "serve";
    pl.charge = 0;
    st.cpuWait = 0;
  }

  private trySwing(side: Seat, opts: { aim?: number; mod?: ShotMod } = {}): void {
    const st = this.state;
    const ball = st.ball;
    if (st.phase !== "rally" || !ball) return;
    if (st.lastHitter === side) return;
    if (st.serveFlight && st.bounces === 0) return;
    const pl = st.players[side];
    const reach = side === 0 && this.cheats.reach ? 84 : side === 0 ? REACH : CPU_REACH;
    const dx = ball.x - pl.x;
    const dy = ball.y - pl.y;
    const onSide = side === 0 ? ball.y > C.netY - 10 : ball.y < C.netY + 10;
    pl.swingT = SWING_T;
    pl.swingDir = dx >= 0 ? 1 : -1;
    if (dx * dx + dy * dy > reach * reach || ball.z > 62 || !onSide) {
      pl.shot = "whiff";
      return;
    }
    const aim = opts.aim ?? clamp(dx / 40, -1, 1);
    const mod = opts.mod ?? null;
    let kind: HitKind = "drive";
    if (ball.z >= 44) kind = "smash";
    else if (mod === "lob") kind = "lob";
    else if (mod === "drop") kind = "drop";
    else if (ball.z < 10) kind = "lob";
    const q = clamp(1.15 - Math.abs(ball.z - 26) / 30, 0.2, 1);
    st.ball = hitBall(ball.x, ball.y, ball.z, side, aim, q, kind);
    st.lastHitter = side;
    st.bounces = 0;
    st.serveFlight = false;
    st.hits += 1;
    st.ballKind = kind;
    pl.shot = kind;
    if (kind === "smash") {
      this.emitFx("smash", ball.x, ball.y);
      this.banner("smash", side);
    } else if (kind === "lob") this.banner("lob", side);
    else if (kind === "drop") this.banner("drop", side);
    if (side === 0) st.cpuWait = this.level.reaction * (this.cheats.weak ? 1.6 : 1);
    if (st.hits > 60) {
      this.banner("let", -1);
      this.newPoint();
    }
  }

  private cpuServePlan(): ServePlan {
    const level = this.level;
    const second = this.state.serveNum === 2;
    const errP = level.serveErr * (this.cheats.weak ? 1.8 : 1);
    let p = second ? 0.5 + this.random() * 0.15 : 0.5 + this.random() * 0.32;
    const aim = (this.random() - 0.5) * (second ? 0.7 : 1.2);
    let noiseX = 0;
    if (!second && this.random() < errP) {
      if (this.random() < 0.5) p = 0.96 + this.random() * 0.04;
      else noiseX = (this.random() < 0.5 ? -1 : 1) * 125;
    }
    return { p, aim, noiseX };
  }

  private cpuTrySwing(): void {
    const st = this.state;
    const ball = st.ball;
    if (st.phase !== "rally" || !ball || st.lastHitter !== 0) return;
    if (st.serveFlight && st.bounces === 0) return;
    const pl = st.players[1];
    const dx = ball.x - pl.x;
    const dy = ball.y - pl.y;
    if (dx * dx + dy * dy > CPU_REACH * CPU_REACH || ball.z > 62 || ball.y > C.netY + 10) return;
    const level = this.level;
    const err = Math.min(0.5, level.error * (this.cheats.weak ? 1.9 : 1));
    let aim: number;
    if (this.random() < err) aim = (1.12 + this.random() * 0.25) * (this.random() < 0.5 ? -1 : 1);
    else aim = (0.35 + this.random() * 0.55) * (st.players[0].x < C.cx ? 1 : -1);
    const q = clamp(0.5 + this.random() * 0.55, 0.25, 1);
    let kind: HitKind = "drive";
    if (ball.z >= 44 && this.random() < level.aggr) kind = "smash";
    else if (ball.z < 12 && this.random() < level.lob) kind = "lob";
    else if (this.random() < level.drop && ball.y > C.netY - 150) kind = "drop";
    st.ball = hitBall(ball.x, ball.y, ball.z, 1, aim, q, kind);
    st.lastHitter = 1;
    st.bounces = 0;
    st.serveFlight = false;
    st.hits += 1;
    st.ballKind = kind;
    pl.swingT = SWING_T;
    pl.swingDir = dx >= 0 ? 1 : -1;
    pl.shot = kind;
    if (kind === "smash") {
      this.emitFx("smash", ball.x, ball.y);
      this.banner("smash", 1);
    } else if (kind === "lob") this.banner("lob", 1);
    else if (kind === "drop") this.banner("drop", 1);
    if (st.hits > 60) {
      this.banner("let", -1);
      this.newPoint();
    }
  }

  private autoSwing(): void {
    const st = this.state;
    const ball = st.ball;
    if (st.phase !== "rally" || !ball || st.lastHitter !== 1) return;
    if (st.serveFlight && st.bounces === 0) return;
    const pl = st.players[0];
    const dx = ball.x - pl.x;
    const dy = ball.y - pl.y;
    const reach = this.cheats.reach ? 84 : REACH;
    if (dx * dx + dy * dy > reach * reach || ball.z > 62 || ball.y < C.netY - 10) return;
    this.trySwing(0, { aim: st.players[1].x < C.cx ? 0.8 : -0.8 });
  }

  private pointTo(w: Seat, code: string): void {
    const st = this.state;
    st.phase = "point";
    st.waitT = 1.15;
    st.serveFlight = false;
    st.bestRally = Math.max(st.bestRally, st.hits);
    if (code === "ace") st.aces[w] += 1;
    const res = scorePoint({ pts: st.pts, games: st.games, server: st.server }, w, this.level.target);
    st.pts = res.g.pts;
    st.games = res.g.games;
    st.server = res.g.server;
    const loserCodes: Record<string, boolean> = { out: true, net: true, own: true, doublefault: true };
    this.banner(code, loserCodes[code] ? (1 - w) : w);
    if (res.setWin >= 0) {
      st.winner = res.setWin as Seat;
      st.phase = "over";
      this.endMatch(res.setWin as Seat);
    } else if (res.ev === "game") {
      this.banner("game", w);
    }
  }

  private awardGame(w: Seat): void {
    const st = this.state;
    const other = (1 - w) as Seat;
    st.games[w] += 1;
    st.pts = [0, 0];
    st.server = other;
    this.banner("game", w);
    const games = st.games;
    const target = this.level.target;
    if ((games[w] >= target && games[w] - games[other] >= 2) || games[w] === target + 1) {
      st.winner = w;
      st.phase = "over";
      this.endMatch(w);
    } else {
      st.phase = "point";
      st.waitT = 0.6;
    }
  }

  private endMatch(w: Seat): void {
    const st = this.state;
    st.winner = w;
    st.phase = "over";
    const won = w === 0;
    let best = false;
    if (won && !this.practice) {
      const next = this.levelIndex + 1;
      if (next > this.progress.best) {
        this.progress.best = next;
        best = true;
      }
      this.progress.level = Math.max(this.progress.level, next);
      saveProgress(this.progress);
    }
    this.events.onMatchEnd?.({
      level: this.levelIndex,
      name: this.level.name,
      won,
      games: [st.games[0], st.games[1]],
      aces: [st.aces[0], st.aces[1]],
      bestRally: st.bestRally,
      best,
      endless: this.endless,
    });
  }

  private handleBounce(bx: number, by: number): void {
    const st = this.state;
    const last = st.lastHitter;
    if (last !== 0 && last !== 1) return;
    const hitter: Seat = last;
    const bs = sideOf(by);
    if (st.serveFlight && st.bounces === 0) {
      const recv = (1 - st.server) as Seat;
      if (bs !== recv || !inServiceBox(bx, by, recv, st.boxLeft)) this.fault();
      else {
        st.serveFlight = false;
        st.bounces = 1;
      }
    } else if (bs === hitter) {
      this.pointTo((1 - hitter) as Seat, "own");
    } else if (st.bounces >= 1) {
      this.pointTo(hitter, st.hits === 1 ? "ace" : "winner");
    } else if (!isIn(bx, by)) {
      this.pointTo((1 - hitter) as Seat, "out");
    } else {
      st.bounces = 1;
    }
  }

  /* ------------------------------ movement ------------------------------- */

  private stepToward(pl: PlayerState, tx: number, ty: number, step: number): void {
    const dx = tx - pl.x;
    const dy = ty - pl.y;
    const d = Math.hypot(dx, dy);
    if (d > 2) {
      const m = Math.min(step, d);
      pl.x += (dx / d) * m;
      pl.y += (dy / d) * m;
    }
  }

  private bounds(pl: PlayerState, side: Seat): void {
    pl.x = clamp(pl.x, C.x0 - 34, C.x1 + 34);
    pl.y =
      side === 0
        ? clamp(pl.y, C.netY + 18, C.y1 + 30)
        : clamp(pl.y, C.y0 - 30, C.netY - 18);
  }

  private moveHuman(dt: number): void {
    const st = this.state;
    if ((st.phase === "serve" || st.phase === "toss") && st.server === 0) return;
    const pl = st.players[0];
    let sp = PSPEED;
    if (this.cheats.speed) sp *= 1.45;
    const dx = pl.input.x;
    const dy = pl.input.y;
    const n = Math.hypot(dx, dy);
    if (n > 0.01) {
      const k = n > 1 ? 1 / n : 1;
      pl.x += dx * k * sp * dt;
      pl.y += dy * k * sp * dt;
    }
    this.bounds(pl, 0);
  }

  private moveCpu(dt: number): void {
    const pl = this.state.players[1];
    const spd = this.level.speed * (this.cheats.weak ? 0.55 : 1);
    if (this.state.phase === "rally" && this.state.ball) {
      if (this.state.lastHitter === 0) {
        if (this.state.cpuWait > 0) return;
        const lp = landPos(this.state.ball);
        this.stepToward(
          pl,
          clamp(lp.x, C.x0 - 30, C.x1 + 30),
          clamp(lp.y - 22, C.y0 - 26, C.netY - 20),
          spd * dt,
        );
      } else {
        this.stepToward(pl, C.cx, 120, spd * 0.75 * dt);
      }
    }
    this.bounds(pl, 1);
  }

  /* -------------------------------- tick --------------------------------- */

  private tick(dt: number): void {
    const st = this.state;
    st.t += dt;
    if (st.phase === "over") {
      for (const pl of st.players) pl.swingT = Math.max(0, pl.swingT - dt);
      return;
    }
    const ts = this.cheats.slow ? 0.45 : 1;
    const bdt = dt * ts;
    for (const pl of st.players) pl.swingT = Math.max(0, pl.swingT - dt);
    this.moveCpu(dt * ts);
    this.moveHuman(dt);

    if (st.phase === "serve") {
      const srv = st.server;
      const pl = st.players[srv];
      if (pl.charging) pl.charge = Math.min(1, pl.charge + dt / CHARGE_TIME);
      if (srv === 1) {
        st.cpuT -= dt;
        if (st.cpuT <= 0) {
          const plan = this.cpuServePlan();
          this.startToss(1, plan.p, plan.aim, plan.noiseX);
        }
      }
    } else if (st.phase === "toss") {
      st.tossT -= dt;
      if (st.tossT <= 0) this.launchServe();
    } else if (st.phase === "rally" && st.ball) {
      if (st.lastHitter === 0) {
        st.cpuWait = Math.max(0, st.cpuWait - bdt);
        this.cpuTrySwing();
      }
      if (this.cheats.auto) this.autoSwing();
      const step = stepBall(st.ball, bdt, surfaceById(this.level.surf));
      st.ball = step.b;
      if (step.netHit) {
        this.emitFx("net", st.ball.x, C.netY);
        if (st.serveFlight && st.bounces === 0) this.fault();
        else this.pointTo((1 - st.lastHitter) as Seat, "net");
        return;
      }
      if (step.bounced) {
        this.emitFx("bounce", step.bx, step.by);
        this.handleBounce(step.bx, step.by);
        if (st.phase !== "rally") return;
      }
      const ball = st.ball;
      if (ball && (ball.x < -90 || ball.x > C.W + 90 || ball.y < -90 || ball.y > C.H + 90)) {
        // A ball that already bounced in and leaves the arena is a winner.
        if (st.bounces >= 1) this.pointTo(st.lastHitter as Seat, st.hits === 1 ? "ace" : "winner");
        else this.pointTo((1 - st.lastHitter) as Seat, "out");
      }
    } else if (st.phase === "point") {
      st.waitT -= dt;
      if (st.waitT <= 0) this.newPoint();
    }
  }
}

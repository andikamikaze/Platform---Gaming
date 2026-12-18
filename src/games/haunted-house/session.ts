/*
 * Haunted House campaign state and simulation, ported from
 * Gaming/haunted-house.js. Pure TypeScript (no Phaser, no DOM) so the rules can
 * be unit tested headlessly. House generation lives in logic.ts.
 */
import {
  BATTERY_DRAIN,
  CATCH_R,
  CHASE_P,
  CLUE_KINDS,
  CLUE_LABELS,
  DORM_S,
  FLOOR_Y,
  GAME_SECONDS,
  GHOST_FLEE,
  GHOST_HUNT,
  GHOST_ROAM,
  INV_S,
  MATCH_S,
  NERVES,
  PLAYER_SPEED,
  STAIR_HALF,
  STAIR_SPEED,
  buildAdj,
  codeOf,
  ghostWaypoints,
  makeLevel,
  roomAt,
  shortestPath,
  type ClueKind,
  type GhostWaypoint,
  type HauntedHouse,
  type HauntedLevelDef,
  type HauntedStair,
} from "./logic";
import { CAMPAIGN_LEVELS, ENDLESS_BASE, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.haunted-house";
const PROGRESS_SCHEMA = 1;

export type HauntedPhase = "playing" | "won" | "lost";
export type GhostMood = "roam" | "hunt" | "flee";
export type CheatKey = "god" | "freeze" | "light" | "power" | "reveal";

export const CHEAT_KEYS: readonly CheatKey[] = ["god", "freeze", "light", "power", "reveal"];
export const CHEAT_LABELS: Record<CheatKey, string> = {
  god: "Invincible",
  freeze: "Freeze ghost",
  light: "Lights on",
  power: "Infinite power",
  reveal: "Reveal code",
};

export interface HauntedInput {
  l: number;
  r: number;
  u: number;
  d: number;
}

export interface StairRide {
  id: string;
  t: number;
}

export interface HauntedPlayer {
  f: number;
  x: number;
  stair: StairRide | null;
  face: number;
  battery: number;
  flash: boolean;
  matches: number;
  matchT: number;
  inv: number;
}

export interface HauntedGhost {
  f: number;
  x: number;
  stair: StairRide | null;
  wps: GhostWaypoint[];
  wi: number;
  repathT: number;
  dormT: number;
  fleeT: number;
  mood: GhostMood;
}

export interface HauntedCheats {
  god: boolean;
  freeze: boolean;
  light: boolean;
  power: boolean;
  reveal: boolean;
}

export type TargetKind = "item" | "switch" | "door" | "hatch" | "exit";

export interface HauntedTarget {
  kind: TargetKind;
  id: string;
  x: number;
  f: number;
  r: number;
  d: number;
}

export interface WinResult {
  level: number;
  timeUsed: number;
  bestTime: number | null;
  newBest: boolean;
  cheated: boolean;
  campaignComplete: boolean;
}

export interface LoseResult {
  level: number;
  reason: string;
  cheated: boolean;
}

export interface HauntedEvents {
  onHud?: () => void;
  onWin?: (result: WinResult) => void;
  onLose?: (result: LoseResult) => void;
  onToast?: (text: string) => void;
}

interface HauntedProgress {
  schema: number;
  maxUnlocked: number;
  bestTimes: Record<string, number>;
  /** Onboarding guide already shown once. */
  helpSeen: boolean;
}

export function formatTime(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, "0")}`;
}

export function levelLabel(index: number): string {
  return index > CAMPAIGN_LEVELS ? `${index}/\u221e` : `${index}/${CAMPAIGN_LEVELS}`;
}

const FLOOR_LABELS = ["attic", "upper floor", "ground floor", "basement"];

export class HauntedSession {
  levelNum = 1;
  levelDef: HauntedLevelDef;
  level: HauntedHouse;
  player: HauntedPlayer;
  ghost: HauntedGhost;
  nerves = NERVES;
  nervesMax = NERVES;
  timeLeft = GAME_SECONDS;
  found: Record<ClueKind, number | null> = { books: null, clock: null, roses: null, calendar: null };
  orderKnown = false;
  hasKey = false;
  cheats: HauntedCheats = { god: false, freeze: false, light: false, power: false, reveal: false };
  cheatsUsed = false;
  phase: HauntedPhase = "playing";
  result = "";
  timeUsed = 0;
  input: HauntedInput = { l: 0, r: 0, u: 0, d: 0 };
  paused = false;
  firstMove: "player" | "ghost" = "player";
  /** Bumped whenever the drawn house changes (doors, lamps, items, hatch). */
  revision = 0;

  private progress: HauntedProgress;
  private practice = false;
  private readonly events: HauntedEvents;
  private readonly random: () => number;

  constructor(events: HauntedEvents = {}, random: () => number = Math.random) {
    this.events = events;
    this.random = random;
    this.progress = loadProgress();
    this.levelDef = levelConfig(1);
    this.level = makeLevel(this.levelDef);
    this.player = {
      f: this.level.spawn.f,
      x: this.level.spawn.x,
      stair: null,
      face: 1,
      battery: 100,
      flash: false,
      matches: 2,
      matchT: 0,
      inv: 0,
    };
    this.ghost = {
      f: this.level.ghostSpawn.f,
      x: this.level.ghostSpawn.x,
      stair: null,
      wps: [],
      wi: 0,
      repathT: 0,
      dormT: 0,
      fleeT: 0,
      mood: "roam",
    };
    /* Silence on construction: the scene is not wired yet (see MIGRATION_BRIEF pitfalls). */
    this.loadRun(this.progress.maxUnlocked || 1, false);
  }

  get bestTime(): number | null {
    const value = this.progress.bestTimes[String(this.levelNum)];
    return typeof value === "number" ? value : null;
  }

  /** Whether the onboarding guide has already been shown once. */
  get helpSeen(): boolean {
    return this.progress.helpSeen;
  }

  markHelpSeen(): void {
    if (this.progress.helpSeen) return;
    this.progress.helpSeen = true;
    saveProgress(this.progress);
  }

  get unlocked(): number {
    return this.progress.maxUnlocked;
  }

  get code(): string {
    return codeOf(this.level.digits);
  }

  /** Starts a level from scratch. `emit` is false during construction. */
  start(levelNum: number, emit = true): void {
    this.loadRun(levelNum, emit);
  }

  restart(): void {
    this.start(this.levelNum);
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.loadRun(1, false);
    this.events.onHud?.();
  }

  next(): void {
    this.start(this.levelNum + 1);
  }

  /** Loads any level for practice; the run never unlocks or records a best time. */
  cheatJump(levelNum: number): void {
    this.start(levelNum);
    this.practice = true;
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  setInput(input: HauntedInput): void {
    this.input = input;
  }

  /* ------------------------------- simulation ------------------------------- */

  tick(dt: number): void {
    if (this.phase !== "playing" || this.paused || dt <= 0) return;
    const step = Math.min(0.05, dt);
    this.timeLeft -= step;
    if (this.timeLeft <= 0) {
      this.timeLeft = 0;
      this.endRun(false, "Midnight struck before you escaped.");
      return;
    }
    this.stepPlayer(this.player, this.input, step);
    this.stepGhost(step);
  }

  toggleFlash(): void {
    if (this.phase !== "playing") return;
    const player = this.player;
    if (!player.flash && player.battery <= 0 && !this.cheats.power) {
      this.toast("The battery is dead. Find a battery pack.");
      return;
    }
    player.flash = !player.flash;
  }

  strikeMatch(): void {
    if (this.phase !== "playing" || this.player.matchT > 0) return;
    if (this.player.matches > 0 || this.cheats.power) {
      if (!this.cheats.power) this.player.matches -= 1;
      this.player.matchT = MATCH_S;
    } else {
      this.toast("No matches left.");
    }
  }

  interact(id?: string | null): void {
    if (this.phase !== "playing") return;
    const list = this.targetsFor(this.player);
    const requested = id ? list.find((target) => target.id === id) : undefined;
    const target = requested ?? list[0] ?? null;
    if (!target) {
      this.toast("Nothing within reach.");
      return;
    }
    if (target.kind !== "exit") this.doInteract(target);
  }

  tryStair(id: string, dir: "up" | "down"): void {
    if (this.phase !== "playing" || this.player.stair) return;
    const stair = this.stairById(id);
    if (!stair) return;
    if (stair.locked) {
      this.toast(this.hasKey ? "Press E at the hatch to unlock it first." : "The basement hatch is locked.");
      return;
    }
    const player = this.player;
    if (dir === "up" && player.f === stair.fBot && Math.abs(player.x - (stair.x - STAIR_HALF)) < 38) {
      player.stair = { id: stair.id, t: 0 };
    } else if (dir === "down" && player.f === stair.fTop && Math.abs(player.x - (stair.x + STAIR_HALF)) < 38) {
      player.stair = { id: stair.id, t: 1 };
    }
  }

  enterCode(value: string): "win" | "wrong" | "far" {
    if (this.phase !== "playing") return "far";
    const player = this.player;
    const near = player.f === this.level.exit.f && !player.stair && Math.abs(player.x - this.level.exit.x) < 70;
    if (!near) {
      this.toast("Stand at the front door in the Foyer first.");
      return "far";
    }
    if (value === this.code) {
      this.endRun(true, "The keypad beeps - the front door swings open.");
      return "win";
    }
    this.toast("Wrong code.");
    return "wrong";
  }

  toggleCheat(key: CheatKey): boolean {
    this.cheatsUsed = true;
    this.cheats[key] = !this.cheats[key];
    this.toast(`Cheat ${CHEAT_LABELS[key]}: ${this.cheats[key] ? "ON" : "OFF"}`);
    return this.cheats[key];
  }

  addTime(): void {
    this.cheatsUsed = true;
    this.timeLeft = Math.min(999, this.timeLeft + 60);
    this.toast("+60 seconds.");
  }

  hint(): string {
    const remaining = CLUE_KINDS.filter((kind) => this.found[kind] === null);
    if (remaining.length > 0) {
      const clue = this.level.items.find((item) => !item.taken && item.kind.startsWith("clue-"));
      const where = clue ? ` Look on the ${FLOOR_LABELS[clue.f] ?? "next floor"}.` : "";
      return `${remaining.length} clue${remaining.length === 1 ? "" : "s"} left (${remaining.join(", ")}).${where}`;
    }
    if (!this.orderKnown) return "Find the torn note - it reveals the order of the clues.";
    if (!this.hasKey) return "The brass key is hidden upstairs, somewhere outside the basement.";
    return "The code is complete - reach the front door in the Foyer and press E to use the keypad.";
  }

  journalLines(): string[] {
    const lines = CLUE_KINDS.map((kind) => {
      const found = this.found[kind];
      const shown =
        found !== null ? `digit ${found}` : this.cheats.reveal ? `${this.level.digits[kind]} (cheat)` : "not found";
      return `${CLUE_LABELS[kind]} clue - ${shown}`;
    });
    lines.push(
      `Order: ${
        this.orderKnown || this.cheats.reveal ? "books, clock, roses, calendar" : "unknown - find the torn note"
      }`,
    );
    lines.push(`Basement key: ${this.hasKey ? "found" : "missing"}`);
    if (this.cheats.reveal) lines.push(`Code: ${this.code}`);
    return lines;
  }

  foundCount(): number {
    return CLUE_KINDS.filter((kind) => this.found[kind] !== null).length;
  }

  ghostStatus(): string {
    if (this.cheats.freeze) return "frozen";
    if (this.ghost.dormT > 0) return `dormant ${Math.ceil(this.ghost.dormT)}s`;
    const near =
      Math.abs(this.ghost.x - this.player.x) < 160 &&
      Math.abs(this.ghostY(this.ghost) - this.playerY(this.player)) < 80;
    if (near) return "CLOSE!";
    return this.ghost.mood === "hunt" ? "hunting" : this.ghost.mood === "flee" ? "fleeing" : "roaming";
  }

  /* ------------------------------- positions -------------------------------- */

  stairById(id: string): HauntedStair | undefined {
    return this.level.stairs.find((stair) => stair.id === id);
  }

  roomAt(f: number, x: number) {
    return roomAt(this.level, f, x);
  }

  playerY(player: HauntedPlayer): number {
    if (!player.stair) return floorY(player.f);
    const stair = this.stairById(player.stair.id);
    if (!stair) return floorY(player.f);
    return floorY(stair.fBot) + (floorY(stair.fTop) - floorY(stair.fBot)) * player.stair.t;
  }

  ghostY(ghost: HauntedGhost): number {
    if (!ghost.stair) return floorY(ghost.f);
    const stair = this.stairById(ghost.stair.id);
    if (!stair) return floorY(ghost.f);
    return floorY(stair.fBot) + (floorY(stair.fTop) - floorY(stair.fBot)) * ghost.stair.t;
  }

  /* ------------------------------- targets ---------------------------------- */

  targetsFor(player: HauntedPlayer): HauntedTarget[] {
    if (player.stair) return [];
    const out: HauntedTarget[] = [];
    const add = (kind: TargetKind, id: string, x: number, f: number, r: number): void => {
      if (f === player.f && Math.abs(x - player.x) <= r) out.push({ kind, id, x, f, r, d: Math.abs(x - player.x) });
    };
    this.level.items.forEach((item) => {
      if (!item.taken) add("item", item.id, item.x, item.f, 54);
    });
    this.level.rooms.forEach((room) => {
      if (room.sw) add("switch", room.id, room.sw.x, room.f, 54);
    });
    this.level.doors.forEach((door) => add("door", door.id, door.x, door.f, 60));
    this.level.stairs.forEach((stair) => {
      if (!stair.locked) return;
      add("hatch", stair.id, stair.x - STAIR_HALF, stair.fBot, 54);
      add("hatch", stair.id, stair.x + STAIR_HALF, stair.fTop, 54);
    });
    add("exit", "exit", this.level.exit.x, this.level.exit.f, 80);
    out.sort((a, b) => a.d - b.d);
    return out;
  }

  nearestTarget(): HauntedTarget | null {
    return this.targetsFor(this.player)[0] ?? null;
  }

  /* ------------------------------- internals -------------------------------- */

  private loadRun(levelNum: number, emit: boolean): void {
    const number = Math.max(1, Math.floor(levelNum) || 1);
    this.levelNum = number;
    this.levelDef = levelConfig(number);
    this.level = makeLevel(this.levelDef);
    this.player = {
      f: this.level.spawn.f,
      x: this.level.spawn.x,
      stair: null,
      face: 1,
      battery: 100,
      flash: false,
      matches: 2,
      matchT: 0,
      inv: 0,
    };
    this.ghost = {
      f: this.level.ghostSpawn.f,
      x: this.level.ghostSpawn.x,
      stair: null,
      wps: [],
      wi: 0,
      repathT: 0,
      dormT: 0,
      fleeT: 0,
      mood: "roam",
    };
    this.nervesMax = Math.max(1, this.levelDef.nerves || NERVES);
    this.nerves = this.nervesMax;
    /* Rooms are ~1.6x wider than the legacy house; give the clock 10% more. */
    this.timeLeft = Math.max(30, Math.round((this.levelDef.time || GAME_SECONDS) * 1.1));
    this.found = { books: null, clock: null, roses: null, calendar: null };
    this.orderKnown = false;
    this.hasKey = false;
    this.cheats = { god: false, freeze: false, light: false, power: false, reveal: false };
    this.cheatsUsed = false;
    this.practice = false;
    this.phase = "playing";
    this.result = "";
    this.timeUsed = 0;
    this.input = { l: 0, r: 0, u: 0, d: 0 };
    this.firstMove = this.random() < 0.5 ? "player" : "ghost";
    this.ghost.dormT = this.firstMove === "player" ? (this.levelDef.ghost.dorm ?? DORM_S) : 0;
    this.revision += 1;
    if (emit) {
      this.toast(
        this.firstMove === "player"
          ? `Level ${number}: you move first - ghost dormant for ${this.ghost.dormT}s.`
          : `Level ${number}: the ghost moves first - it is already awake!`,
      );
    }
  }

  private toast(text: string): void {
    this.events.onToast?.(text);
  }

  private endRun(win: boolean, reason: string): void {
    if (this.phase !== "playing") return;
    this.phase = win ? "won" : "lost";
    this.result = reason;
    const total = Math.max(30, this.levelDef.time || GAME_SECONDS);
    this.timeUsed = Math.max(0, Math.round(total - this.timeLeft));
    let newBest = false;
    if (win && !this.cheatsUsed && !this.practice) {
      const key = String(this.levelNum);
      this.progress.maxUnlocked = Math.max(this.progress.maxUnlocked || 1, this.levelNum + 1);
      const prev = Number(this.progress.bestTimes[key]);
      if (!prev || this.timeUsed < prev) {
        this.progress.bestTimes[key] = this.timeUsed;
        newBest = true;
      }
      saveProgress(this.progress);
    }
    this.events.onHud?.();
    if (win) {
      this.events.onWin?.({
        level: this.levelNum,
        timeUsed: this.timeUsed,
        bestTime: this.bestTime,
        newBest,
        cheated: this.cheatsUsed,
        campaignComplete: this.levelNum === CAMPAIGN_LEVELS,
      });
    } else {
      this.events.onLose?.({ level: this.levelNum, reason, cheated: this.cheatsUsed });
    }
  }

  private stepPlayer(player: HauntedPlayer, input: HauntedInput, dt: number): void {
    if (player.inv > 0) player.inv -= dt;
    if (player.matchT > 0) player.matchT -= dt;
    if (player.flash && !this.cheats.power) {
      player.battery -= BATTERY_DRAIN * dt;
      if (player.battery <= 0) {
        player.battery = 0;
        player.flash = false;
      }
    }
    if (player.stair) {
      const stair = this.stairById(player.stair.id);
      if (!stair) {
        player.stair = null;
        return;
      }
      const dir = (input.u ? 1 : 0) - (input.d ? 1 : 0);
      player.stair.t += dir * STAIR_SPEED * dt;
      if (player.stair.t >= 1) {
        player.f = stair.fTop;
        player.x = stair.x + STAIR_HALF;
        player.stair = null;
      } else if (player.stair.t <= 0) {
        player.f = stair.fBot;
        player.x = stair.x - STAIR_HALF;
        player.stair = null;
      } else {
        player.x = stair.x - STAIR_HALF + 2 * STAIR_HALF * player.stair.t;
      }
      return;
    }
    const dir = (input.r ? 1 : 0) - (input.l ? 1 : 0);
    if (dir) {
      player.face = dir;
      const floor = this.level.floors[player.f];
      if (!floor) return;
      const nx = Math.max(floor.x0 + 12, Math.min(floor.x1 - 12, player.x + dir * PLAYER_SPEED * dt));
      let clamped = nx;
      for (const door of this.level.doors) {
        if (door.f !== player.f || door.open) continue;
        if (dir > 0 && player.x <= door.x - 10 && clamped > door.x - 10) clamped = door.x - 10;
        if (dir < 0 && player.x >= door.x + 10 && clamped < door.x + 10) clamped = door.x + 10;
      }
      player.x = clamped;
    }
    if (input.u || input.d) {
      for (const stair of this.level.stairs) {
        if (input.u && player.f === stair.fBot && Math.abs(player.x - (stair.x - STAIR_HALF)) < 32) {
          if (!stair.locked) player.stair = { id: stair.id, t: 0 };
          break;
        }
        if (input.d && player.f === stair.fTop && Math.abs(player.x - (stair.x + STAIR_HALF)) < 32) {
          if (!stair.locked) player.stair = { id: stair.id, t: 1 };
          break;
        }
      }
    }
  }

  private ghostRoomKey(ghost: HauntedGhost): string {
    if (ghost.stair) {
      const stair = this.stairById(ghost.stair.id);
      if (stair) return ghost.stair.t < 0.5 ? stair.rb : stair.ra;
    }
    return this.roomAt(ghost.f, ghost.x).id;
  }

  private repathGhost(): void {
    const ghost = this.ghost;
    const prey = this.player;
    const unlit = this.level.rooms.filter((room) => !room.lampOn);
    const tuning = this.levelDef.ghost;
    const chaseP = tuning.chaseP ?? CHASE_P;
    let targetKey: string;
    if (ghost.fleeT > 0) {
      let best = -1;
      targetKey = this.ghostRoomKey(ghost);
      for (const room of unlit) {
        const distance = Math.abs((room.x0 + room.x1) / 2 - prey.x) + Math.abs(room.f - prey.f) * 300;
        if (distance > best) {
          best = distance;
          targetKey = room.id;
        }
      }
      ghost.mood = "flee";
    } else if (this.random() < chaseP) {
      const roomKey = this.roomAt(prey.f, prey.x).id;
      const lit = this.level.rooms.find((room) => room.id === roomKey)?.lampOn ?? false;
      const randomUnlit = unlit[Math.floor(this.random() * unlit.length)];
      targetKey = lit ? (randomUnlit?.id ?? roomKey) : roomKey;
      ghost.mood = lit ? "roam" : "hunt";
    } else {
      const randomUnlit = unlit[Math.floor(this.random() * unlit.length)];
      targetKey = randomUnlit?.id ?? this.ghostRoomKey(ghost);
      ghost.mood = "roam";
    }
    const path = shortestPath(buildAdj(this.level, true), this.ghostRoomKey(ghost), targetKey);
    ghost.wps = path && path.length > 1 ? ghostWaypoints(this.level, path) : [];
    ghost.wi = 0;
    const repath = ghost.mood === "hunt" ? tuning.repathHunt : tuning.repathRoam;
    ghost.repathT = (repath[0] ?? 0.5) + this.random() * (repath[1] ?? 0.3);
  }

  private stepGhost(dt: number): void {
    const ghost = this.ghost;
    if (this.cheats.freeze || ghost.dormT > 0) {
      if (ghost.dormT > 0) ghost.dormT -= dt;
      return;
    }
    if (ghost.fleeT > 0) ghost.fleeT -= dt;

    const ghostY = this.ghostY(ghost);
    const ghostRoom = this.level.rooms.find((room) => room.id === this.ghostRoomKey(ghost));
    if (ghostRoom?.lampOn && ghost.fleeT <= 0) {
      ghost.fleeT = 2.5;
      ghost.repathT = 0;
    }

    const player = this.player;
    const dx = ghost.x - player.x;
    const dy = ghostY - this.playerY(player);
    const beam =
      player.flash &&
      (player.battery > 0 || this.cheats.power) &&
      dx * player.face > 0 &&
      Math.abs(dx) < 210 &&
      Math.abs(dy) < 70;
    const match = player.matchT > 0 && Math.abs(dx) < 120 && Math.abs(dy) < 70;
    if ((beam || match) && ghost.fleeT <= 0.4) {
      ghost.fleeT = 2.2;
      ghost.repathT = 0;
    }

    if (!ghost.stair) {
      ghost.repathT -= dt;
      if (ghost.repathT <= 0) this.repathGhost();
    }

    const tuning = this.levelDef.ghost;
    const speed =
      ghost.fleeT > 0
        ? (tuning.flee ?? GHOST_FLEE)
        : ghost.mood === "hunt"
          ? (tuning.hunt ?? GHOST_HUNT)
          : (tuning.roam ?? GHOST_ROAM);
    const waypoint = ghost.wps[ghost.wi];
    if (waypoint) {
      if (waypoint.t === "walk") {
        const walkDx = waypoint.x - ghost.x;
        ghost.x += Math.sign(walkDx) * Math.min(Math.abs(walkDx), speed * dt);
        if (Math.abs(waypoint.x - ghost.x) < 2) {
          ghost.x = waypoint.x;
          ghost.wi += 1;
        }
      } else {
        const stair = this.stairById(waypoint.id);
        if (stair) {
          if (!ghost.stair) ghost.stair = { id: stair.id, t: ghost.f === stair.fBot ? 0 : 1 };
          const dir = waypoint.to === 1 ? 1 : -1;
          ghost.stair.t += dir * 0.8 * dt;
          ghost.x = stair.x - STAIR_HALF + 2 * STAIR_HALF * Math.max(0, Math.min(1, ghost.stair.t));
          if ((dir > 0 && ghost.stair.t >= 1) || (dir < 0 && ghost.stair.t <= 0)) {
            ghost.f = waypoint.to === 1 ? stair.fTop : stair.fBot;
            ghost.x = stair.x + (waypoint.to === 1 ? STAIR_HALF : -STAIR_HALF);
            ghost.stair = null;
            ghost.wi += 1;
          }
        }
      }
    }

    if (this.cheats.god || player.inv > 0) return;
    if (Math.abs(ghost.x - player.x) < CATCH_R && Math.abs(this.ghostY(ghost) - this.playerY(player)) < 40) {
      this.nerves -= 1;
      player.inv = INV_S;
      let best = -1;
      let far = this.level.rooms[0];
      for (const room of this.level.rooms) {
        const distance = Math.abs((room.x0 + room.x1) / 2 - player.x) + Math.abs(room.f - player.f) * 300;
        if (distance > best) {
          best = distance;
          far = room;
        }
      }
      if (far) {
        ghost.f = far.f;
        ghost.x = (far.x0 + far.x1) / 2;
      }
      ghost.stair = null;
      ghost.wps = [];
      ghost.wi = 0;
      ghost.fleeT = 3;
      ghost.repathT = 3;
      if (this.nerves <= 0) this.endRun(false, "The ghost drained your last nerve.");
      else this.toast("The ghost touched you - 1 nerve lost. It flees across the house.");
    }
  }

  private doInteract(target: HauntedTarget): void {
    const level = this.level;
    if (target.kind === "item") {
      const item = level.items.find((entry) => entry.id === target.id);
      if (!item || item.taken) return;
      item.taken = true;
      this.revision += 1;
      if (item.kind.startsWith("clue-")) {
        const kind = item.kind.slice(5) as ClueKind;
        if (kind in this.found) {
          this.found[kind] = level.digits[kind];
          this.toast(`Clue found - ${kind}: ${level.digits[kind]}.`);
        }
      } else if (item.kind === "note") {
        this.orderKnown = true;
        this.toast("Torn note: the order is books, clock, roses, calendar.");
      } else if (item.kind === "key") {
        this.hasKey = true;
        this.toast("A brass key! It should open the basement hatch.");
      } else if (item.kind === "battery") {
        this.player.battery = Math.min(100, this.player.battery + 60);
        this.toast("Battery pack: torch +60%.");
      } else if (item.kind === "matches") {
        this.player.matches = Math.min(6, this.player.matches + 2);
        this.toast("Matchbox: +2 matches.");
      } else if (item.kind === "salts") {
        this.nerves = Math.min(this.nervesMax || NERVES, this.nerves + 1);
        this.toast("Calming salts - 1 nerve restored.");
      }
    } else if (target.kind === "switch") {
      const room = level.rooms.find((entry) => entry.id === target.id);
      if (!room) return;
      room.lampOn = !room.lampOn;
      this.revision += 1;
      this.toast(room.lampOn ? "Lights on - the ghost refuses to enter lit rooms." : "Lights off.");
    } else if (target.kind === "door") {
      const door = level.doors.find((entry) => entry.id === target.id);
      if (!door) return;
      door.open = !door.open;
      this.revision += 1;
      const player = this.player;
      if (!door.open && player.f === door.f && !player.stair && Math.abs(player.x - door.x) < 12) {
        player.x = door.x + (player.x >= door.x ? 12 : -12);
      }
    } else if (target.kind === "hatch") {
      const stair = this.stairById(target.id);
      if (!stair) return;
      if (this.hasKey) {
        stair.locked = false;
        this.revision += 1;
        this.toast("The basement hatch unlocks with a click.");
      } else {
        this.toast("Locked. A brass key must be hidden somewhere upstairs.");
      }
    }
  }
}

function floorY(f: number): number {
  return FLOOR_Y[f] ?? FLOOR_Y[0];
}

function freshProgress(): HauntedProgress {
  return { schema: PROGRESS_SCHEMA, maxUnlocked: 1, bestTimes: {}, helpSeen: false };
}

function loadProgress(): HauntedProgress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null") as
      | Partial<HauntedProgress>
      | null;
    if (raw && raw.schema === PROGRESS_SCHEMA) {
      const bestTimes: Record<string, number> = {};
      if (raw.bestTimes && typeof raw.bestTimes === "object") {
        for (const [key, value] of Object.entries(raw.bestTimes)) {
          const seconds = Number(value);
          if (Number.isFinite(seconds) && seconds >= 0) bestTimes[key] = seconds;
        }
      }
      return {
        schema: PROGRESS_SCHEMA,
        maxUnlocked: Math.max(
          1,
          Math.min(ENDLESS_BASE + 999, Math.floor(Number(raw.maxUnlocked) || 1)),
        ),
        bestTimes,
        helpSeen: raw.helpSeen === true,
      };
    }
  } catch {
    /* corrupted or blocked storage: start fresh */
  }
  return freshProgress();
}

function saveProgress(progress: HauntedProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

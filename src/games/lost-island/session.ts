/*
 * Lost Island play session: campaign level, turn clock, bot pacing, cheats,
 * hint and saved progress. Rules live in logic.ts; the scene only renders this
 * state and forwards input.
 *
 * Progress uses the gamespace.v2 namespace; the legacy lostIslandCampaign_v1
 * key is intentionally ignored (the migration resets progress).
 */
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";
import { varyIslandLayout } from "./layout";
import {
  BARRIER_TOOL,
  RECIPES,
  T,
  type CheatKind,
  type IslandAction,
  type IslandState,
  type Point,
  type ResourceName,
  type ToolName,
  anyBridge,
  botStep,
  k,
  nearestLoot,
  newGame,
  nextSeed,
  reduce,
  riverSpot,
  tileAt,
} from "./logic";

const STORAGE_KEY = "gamespace.v2.lost-island";
const SCHEMA = 1;
const UNLOCKED_CAP = CAMPAIGN_LEVELS + 9999;
const BOT_DELAY = 0.52;
const CLOCK_STEP = 1;

export type CheatToggle = "god" | "time" | "botfreeze";
export type CheatAction = "rich" | "tools" | "heal" | "teleport" | "win" | "newmap";

export const CHEAT_TOGGLES: ReadonlyArray<readonly [CheatToggle, string]> = [
  ["god", "God mode (you)"],
  ["time", "Freeze time"],
  ["botfreeze", "Freeze bot"],
];

export const CHEAT_ACTIONS: ReadonlyArray<readonly [CheatAction, string]> = [
  ["rich", "+5 all resources"],
  ["tools", "+1 all tools"],
  ["heal", "Full heal"],
  ["teleport", "Teleport to helipad"],
  ["win", "Instant win"],
  ["newmap", "New island"],
];

export interface LostIslandProgress {
  schema: number;
  unlocked: number;
  current: number;
  completed: Record<string, boolean>;
  bestTimes: Record<string, number>;
  bestTime: number | null;
}

export interface LostIslandResult {
  level: number;
  name: string;
  won: boolean;
  draw: boolean;
  reason: string;
  timeUsed: number;
  timeLimit: number;
  cheated: boolean;
  best: boolean;
  bestTime: number | null;
  campaignComplete: boolean;
  endless: boolean;
}

export interface LostIslandEvents {
  onHud?: () => void;
  onEnd?: (result: LostIslandResult) => void;
  onToast?: (message: string) => void;
  onLevel?: (index: number) => void;
}

export interface ProgressUpdate {
  progress: LostIslandProgress;
  best: boolean;
}

export function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, "0")}`;
}

export function levelSeed(index: number): number {
  return ((Math.imul(index, 2654435761) ^ 0x9e3779b9) >>> 0) || 1;
}

function freshProgress(): LostIslandProgress {
  return { schema: SCHEMA, unlocked: 1, current: 1, completed: {}, bestTimes: {}, bestTime: null };
}

function loadProgress(): LostIslandProgress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null",
    ) as Partial<LostIslandProgress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    const completed: Record<string, boolean> = {};
    if (raw.completed && typeof raw.completed === "object") {
      for (const [key, value] of Object.entries(raw.completed)) if (value) completed[key] = true;
    }
    const bestTimes: Record<string, number> = {};
    if (raw.bestTimes && typeof raw.bestTimes === "object") {
      for (const [key, value] of Object.entries(raw.bestTimes)) {
        const numeric = Number(value);
        if (Number.isFinite(numeric) && numeric >= 0) bestTimes[key] = Math.floor(numeric);
      }
    }
    const best = Number(raw.bestTime);
    const unlocked = Math.max(1, Math.min(UNLOCKED_CAP, Math.floor(Number(raw.unlocked) || 1)));
    return {
      schema: SCHEMA,
      unlocked,
      current: Math.max(1, Math.min(unlocked, Math.floor(Number(raw.current) || 1))),
      completed,
      bestTimes,
      bestTime: Number.isFinite(best) && best >= 0 ? Math.floor(best) : null,
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: LostIslandProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

/** Pure progress bookkeeping: only a clean win records a time and unlocks. */
export function updateProgress(
  progress: LostIslandProgress,
  round: { level: number; timeUsed: number; won: boolean; cheated: boolean },
): ProgressUpdate {
  if (!round.won || round.cheated) return { progress, best: false };
  const next: LostIslandProgress = {
    ...progress,
    completed: { ...progress.completed },
    bestTimes: { ...progress.bestTimes },
  };
  const key = String(round.level);
  const previous = next.bestTimes[key];
  const best = previous === undefined || round.timeUsed < previous;
  if (best) next.bestTimes[key] = round.timeUsed;
  if (next.bestTime === null || round.timeUsed < next.bestTime) next.bestTime = round.timeUsed;
  next.completed[key] = true;
  next.unlocked = Math.max(next.unlocked, Math.min(round.level + 1, UNLOCKED_CAP));
  next.current = Math.min(next.unlocked, round.level + 1);
  return { progress: next, best };
}

function costText(item: ToolName): string {
  const recipe = RECIPES[item];
  return (Object.keys(recipe) as ResourceName[])
    .map((res) => `${recipe[res] ?? 0} ${res[0]?.toUpperCase()}${res.slice(1)}`)
    .join(", ");
}

/** One Lost Island run: a campaign level raced against the bot. */
export class LostIslandSession {
  levelIndex = 1;
  state: IslandState;
  hintText: string | null = null;
  hintTarget: Point | null = null;
  hintTime = 0;

  private progress: LostIslandProgress;
  private readonly events: LostIslandEvents;
  private botAcc = 0;
  private clockAcc = 0;
  private overHandled = false;
  private lastNoteId = 0;

  // Loaded silently: the scene's session field is not assigned during the
  // constructor, so emitting HUD/dialog events here would crash the play page.
  constructor(events: LostIslandEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.levelIndex = this.progress.current;
    this.state = this.makeState(this.levelIndex, levelSeed(this.levelIndex));
    this.lastNoteId = this.state.note?.id ?? 0;
  }

  /* ------------------------------- getters ------------------------------- */

  get player() {
    return this.state.players[0];
  }

  get rival() {
    return this.state.players[1];
  }

  get over(): boolean {
    return this.state.phase === "over";
  }

  get endless(): boolean {
    return this.levelIndex > CAMPAIGN_LEVELS;
  }

  get bestForLevel(): number | null {
    return this.progress.bestTimes[String(this.levelIndex)] ?? null;
  }

  get bestTime(): number | null {
    return this.progress.bestTime;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get cheated(): boolean {
    return this.state.cheated;
  }

  statusText(): string {
    const st = this.state;
    if (st.phase === "over") {
      if (st.winner === 0) return "You win";
      if (st.winner === null) return "Draw";
      return this.player.alive ? "Bot wins" : "Out of HP";
    }
    if (st.turn === 0) return `Your turn \u00b7 ${this.player.ap} AP`;
    return "Bot turn";
  }

  /* ------------------------------- campaign ------------------------------ */

  private makeState(index: number, seed: number): IslandState {
    // Deterministic per (level, seed): restarts rebuild the same island while
    // the "new island" cheat (which advances the seed) reshapes it.
    return newGame(seed, {
      bot: 1,
      levelNum: index,
      levelDef: varyIslandLayout(levelConfig(index), index, seed),
    });
  }

  /** Loads a level and starts a fresh match. Emits nothing. */
  load(index: number): void {
    this.levelIndex = Math.max(1, Math.floor(index));
    this.state = this.makeState(this.levelIndex, levelSeed(this.levelIndex));
    this.botAcc = 0;
    this.clockAcc = 0;
    this.overHandled = false;
    this.lastNoteId = this.state.note?.id ?? 0;
    this.hintText = null;
    this.hintTarget = null;
    this.hintTime = 0;
  }

  canNavigate(index: number): boolean {
    return index >= 1 && index <= this.progress.unlocked;
  }

  goTo(index: number): boolean {
    if (!this.canNavigate(index)) return false;
    this.load(index);
    this.emitLevel();
    return true;
  }

  restart(): void {
    this.load(this.levelIndex);
    this.emitLevel();
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.load(1);
    this.emitLevel();
  }

  next(): void {
    this.load(this.levelIndex + 1);
    this.emitLevel();
  }

  previous(): void {
    this.load(Math.max(1, this.levelIndex - 1));
    this.emitLevel();
  }

  /** Loads any level for practice; the run never advances the campaign. */
  cheatJump(index: number): void {
    this.load(index);
    this.state.cheated = true;
    this.emitLevel();
  }

  /** Same level, fresh random-ish start (legacy rematch). */
  rematch(): void {
    this.levelIndex = Math.max(1, this.levelIndex);
    this.state = this.makeState(this.levelIndex, nextSeed(this.state.seed));
    this.botAcc = 0;
    this.clockAcc = 0;
    this.overHandled = false;
    this.lastNoteId = this.state.note?.id ?? 0;
    this.hintText = null;
    this.hintTarget = null;
    this.hintTime = 0;
    this.emitLevel();
  }

  private emitLevel(): void {
    this.events.onLevel?.(this.levelIndex);
    this.events.onHud?.();
  }

  /* --------------------------------- play -------------------------------- */

  /** Advances the clock and the bot from real elapsed time (seconds). */
  tick(dt: number): void {
    if (this.state.phase !== "playing" || dt <= 0) return;
    this.hintTime = Math.max(0, this.hintTime - dt);

    if (!this.state.cheats.freezeTime) {
      this.clockAcc += dt;
      while (this.clockAcc >= CLOCK_STEP && this.state.phase === "playing") {
        this.clockAcc -= CLOCK_STEP;
        this.apply({ type: "tick" }, "clock");
      }
    }

    const bot = this.state.bot;
    if (
      bot != null &&
      this.state.turn === bot &&
      this.state.phase === "playing" &&
      !this.state.cheats.botFreeze
    ) {
      this.botAcc += dt;
      while (this.botAcc >= BOT_DELAY && this.state.turn === bot && this.state.phase === "playing") {
        this.botAcc -= BOT_DELAY;
        this.apply(botStep(this.state), bot);
      }
    } else {
      this.botAcc = 0;
    }
  }

  /** Human action; ignored when the match is over or it is not your turn. */
  submit(action: IslandAction): boolean {
    if (this.state.phase !== "playing") return false;
    return this.apply(action, 0);
  }

  move(dx: number, dy: number): boolean {
    return this.submit({ type: "move", dx, dy });
  }

  search(): boolean {
    return this.submit({ type: "search" });
  }

  craft(item: ToolName): boolean {
    return this.submit({ type: "craft", item });
  }

  useHerb(): boolean {
    return this.submit({ type: "use", item: "herb" });
  }

  endTurn(): boolean {
    if (this.state.turn !== 0) return false;
    return this.submit({ type: "end" });
  }

  private apply(action: IslandAction, actor: number | "clock"): boolean {
    const changed = reduce(this.state, action, actor);
    if (changed) this.afterChange();
    return changed;
  }

  private afterChange(): void {
    this.events.onHud?.();
    const note = this.state.note;
    if (note && note.id !== this.lastNoteId) {
      this.lastNoteId = note.id;
      if (note.to == null || note.to === 0) this.events.onToast?.(note.text);
    }
    if (this.state.phase === "over") this.finish();
  }

  private finish(): void {
    if (this.overHandled) return;
    this.overHandled = true;
    const st = this.state;
    const won = st.winner === 0;
    const draw = st.winner === null;
    const timeUsed = Math.max(0, st.timeLimit - st.timeLeft);
    let best = false;
    if (won && !st.cheated) {
      const update = updateProgress(this.progress, {
        level: this.levelIndex,
        timeUsed,
        won,
        cheated: st.cheated,
      });
      this.progress = update.progress;
      best = update.best;
      saveProgress(this.progress);
    }
    const result: LostIslandResult = {
      level: this.levelIndex,
      name: st.levelName,
      won,
      draw,
      reason: st.reason,
      timeUsed,
      timeLimit: st.timeLimit,
      cheated: st.cheated,
      best,
      bestTime: this.bestForLevel,
      campaignComplete: won && !st.cheated && this.levelIndex === CAMPAIGN_LEVELS,
      endless: this.endless,
    };
    this.events.onHud?.();
    this.events.onEnd?.(result);
  }

  /* -------------------------------- cheats ------------------------------- */

  get cheatState(): Readonly<Record<CheatToggle, boolean>> {
    return {
      god: this.player.god,
      time: this.state.cheats.freezeTime,
      botfreeze: this.state.cheats.botFreeze,
    };
  }

  toggleCheat(key: CheatToggle): boolean {
    this.submit({ type: "cheat", cheat: key as CheatKind });
    return this.cheatState[key];
  }

  applyCheatAction(action: CheatAction): void {
    if (action === "newmap") {
      this.rematch();
      return;
    }
    this.submit({ type: "cheat", cheat: action as CheatKind });
  }

  /* --------------------------------- hint -------------------------------- */

  /**
   * Next-step hint: which tool to craft, which resource is missing, or where
   * to go. Highlights the target tile for a few seconds. Returns null when the
   * match is over.
   */
  hint(): string | null {
    if (this.state.phase !== "playing") return null;
    const player = this.player;
    const map = this.state.map;
    const say = (text: string, target?: Point | null): string => {
      this.hintText = text;
      this.hintTarget = target ?? null;
      this.hintTime = 3.5;
      this.events.onHud?.();
      return text;
    };
    const bridgeReady = anyBridge(map.grid) || player.tools.bridge > 0;
    if (!bridgeReady) {
      return say("Craft a Bridge kit (3 Wood) to cross the river.", riverSpot(this.state, player));
    }
    const barrierOpen = tileAt(map.grid, map.barrier.x, map.barrier.y) === T.OPEN;
    const barrierTool = BARRIER_TOOL[map.barrier.type] ?? "rope";
    if (!barrierOpen) {
      if (player.tools[barrierTool] <= 0) {
        if (barrierTool === "key") {
          const caveLoot = map.loot[k(map.cave.x, map.cave.y)];
          return caveLoot?.key
            ? say("Search the cave for the ancient key.", map.cave)
            : say("The gate key is gone - restart the level.", map.barrier);
        }
        const missing = firstMissing(player, barrierTool);
        return say(
          `Craft ${barrierTool === "rope" ? "a Rope" : "a Ladder"} (${costText(barrierTool)}).`,
          missing ? nearestLoot(this.state, player, missing) : map.barrier,
        );
      }
      return say(`Use the ${barrierTool === "rope" ? "rope" : barrierTool === "ladder" ? "ladder" : "key"} on the barrier.`, map.barrier);
    }
    if (player.tools.flare <= 0) {
      const missing = firstMissing(player, "flare");
      return say("Craft a Flare (1 Cloth, 1 Stone, 1 Wood).", missing ? nearestLoot(this.state, player, missing) : map.heli);
    }
    return say("Reach the helipad and press Search to fire the flare.", map.heli);
  }
}

function firstMissing(player: IslandState["players"][number], item: ToolName): ResourceName | null {
  const recipe = RECIPES[item];
  for (const res of Object.keys(recipe) as ResourceName[]) {
    if (player.inv[res] < (recipe[res] ?? 0)) return res;
  }
  return null;
}

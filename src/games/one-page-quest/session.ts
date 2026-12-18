/*
 * One Page Quest run session: campaign position, saved run, best score and
 * the bridge between the pure rules in logic.ts and the Phaser scene.
 *
 * Progress uses the gamespace.v2 namespace; the legacy onePageQuest* keys are
 * intentionally ignored (the migration resets progress).
 */
import {
  type ActiveLevel,
  type AttackOutcome,
  type CheatKey,
  type ComboBonus,
  type FaceStats,
  type HeroId,
  type Hint,
  type RunState,
  type ShopTab,
  CAMPAIGN_LEVELS,
  activeLevel,
  attack as attackRules,
  buyCombo,
  buyEquipment,
  buyFace,
  buyPotion,
  finishRun,
  heroDef,
  hint as hintRules,
  newRun,
  payEquipment,
  rollDice,
  runCheat,
  startFight as startFightRules,
  toggleChosen,
  toggleHeld,
  usePotion as usePotionRules,
} from "./logic";
import { levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.one-page-quest";
const SCHEMA = 3;

export interface SavedRun {
  v: number;
  seed: number;
  levelNum: number;
  heroId: HeroId;
  gold: number;
  faces: (FaceStats | null)[];
  combos: ComboBonus[];
  equipment: string[];
  potions: Record<string, number>;
  chests: string[];
  rerollExtra: number;
  cleared: number;
  lastScore: number;
  phase: "fight" | "end";
  log: string[];
  won: boolean;
}

interface QuestProgress {
  schema: number;
  best: number;
  run: SavedRun | null;
}

export interface RunSummary {
  won: boolean;
  cleared: number;
  gold: number;
  best: number;
  score: number;
  endless: boolean;
  campaignComplete: boolean;
}

export interface QuestEvents {
  onHud?: () => void;
  onRunEnd?: (summary: RunSummary) => void;
}

function emptyProgress(): QuestProgress {
  return { schema: SCHEMA, best: 0, run: null };
}

function loadProgress(): QuestProgress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null",
    ) as Partial<QuestProgress> | null;
    if (!raw || raw.schema !== SCHEMA) return emptyProgress();
    const best = Math.max(0, Math.floor(Number(raw.best) || 0));
    return { schema: SCHEMA, best, run: isSavedRun(raw.run) ? raw.run : null };
  } catch {
    return emptyProgress();
  }
}

function isSavedRun(value: unknown): value is SavedRun {
  if (!value || typeof value !== "object") return false;
  const run = value as Partial<SavedRun>;
  return (
    run.v === SCHEMA &&
    typeof run.heroId === "string" &&
    Number.isFinite(run.levelNum) &&
    Number.isFinite(run.gold) &&
    Array.isArray(run.faces) &&
    Array.isArray(run.combos) &&
    Array.isArray(run.equipment) &&
    Array.isArray(run.chests) &&
    (run.phase === "fight" || run.phase === "end")
  );
}

function writeProgress(progress: QuestProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

/** One One Page Quest run, shared by the Phaser scene and the tests. */
export class QuestSession {
  state: RunState | null = null;

  private progress: QuestProgress;
  private readonly events: QuestEvents;
  private practice = false;

  // No HUD/run-end events in the constructor: the scene's session field is not
  // assigned yet, so emitting here would crash the play page.
  constructor(events: QuestEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    const saved = this.progress.run;
    if (saved) this.beginRun(saved.heroId, { resume: saved });
  }

  /* ------------------------------- getters ------------------------------- */

  get best(): number {
    return this.progress.best;
  }

  get run(): RunState | null {
    return this.state;
  }

  get level(): ActiveLevel | null {
    return this.state ? levelConfig(this.state.levelNum) : null;
  }

  get saved(): boolean {
    return this.progress.run !== null;
  }

  /* ------------------------------- campaign ------------------------------ */

  start(heroId: string): void {
    this.beginRun(heroId);
    this.events.onHud?.();
  }

  restartRun(): void {
    this.progress.run = null;
    writeProgress(this.progress);
    this.state = null;
    this.events.onHud?.();
  }

  /** Pause menu: wipes saved progress and starts a fresh run at level 1. */
  newGame(): void {
    const heroId = this.state?.heroId ?? null;
    this.progress = emptyProgress();
    writeProgress(this.progress);
    this.practice = false;
    if (!heroId) {
      this.state = null;
      this.events.onHud?.();
      return;
    }
    this.start(heroId);
  }

  continueEndless(): void {
    const state = this.state;
    if (!state) return;
    const next = Math.max(101, (state.cleared || CAMPAIGN_LEVELS) + 1);
    this.beginRun(state.heroId, {
      carry: {
        gold: Math.floor(state.gold / 2),
        levelNum: next,
        seed: state.seed,
        faces: state.faces,
        combos: state.combos,
        equipment: state.equipment,
        potions: state.potions,
        chests: state.chests,
        rerollExtra: state.rerollExtra,
        cleared: state.cleared || CAMPAIGN_LEVELS,
      },
    });
    this.events.onHud?.();
  }

  /** Loads any campaign level as a practice run; progress is never saved. */
  cheatJump(index: number): void {
    const level = Math.max(1, Math.floor(index));
    const state = this.state ?? newRun("adventurer", Date.now() >>> 0);
    this.state = state;
    this.practice = true;
    state.levelNum = level;
    startFightRules(state, this.enemyNow(), true);
    this.events.onHud?.();
  }

  /** Starts a fresh run (or resumes/carries one) without emitting HUD events. */
  private beginRun(
    heroId: string,
    options: {
      resume?: SavedRun;
      carry?: {
        gold: number;
        levelNum: number;
        seed: number;
        faces: (FaceStats | null)[];
        combos: ComboBonus[];
        equipment: string[];
        potions: Record<string, number>;
        chests: string[];
        rerollExtra: number;
        cleared: number;
      };
    } = {},
  ): void {
    this.practice = false;
    const { resume, carry } = options;
    const hero = heroDef(heroId);
    const seed = resume
      ? (resume.seed ?? Date.now())
      : carry
        ? carry.seed
        : (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
    const state = newRun(hero.id, seed);

    if (resume) {
      state.gold = resume.gold;
      state.levelNum = resume.levelNum;
      state.faces = resume.faces.map((face) => (face ? { ...face } : null));
      state.combos = resume.combos.map((combo) => ({ ...combo }));
      state.equipment = [...resume.equipment];
      state.potions = { ...resume.potions };
      state.chests = [...resume.chests];
      state.rerollExtra = resume.rerollExtra;
      state.cleared = resume.cleared || 0;
      state.lastScore = resume.lastScore || 0;
      state.log = Array.isArray(resume.log) ? resume.log.slice(0, 20) : [];
      state.won = false;
    } else if (carry) {
      state.gold = (hero.perk.gold ?? 0) + carry.gold;
      state.levelNum = carry.levelNum;
      state.faces = carry.faces.map((face) => (face ? { ...face } : null));
      state.combos = carry.combos.map((combo) => ({ ...combo }));
      state.equipment = [...carry.equipment];
      state.potions = { ...carry.potions };
      state.chests = [...carry.chests];
      state.rerollExtra = (hero.perk.reroll ?? 0) + carry.rerollExtra;
      state.cleared = carry.cleared;
    }

    this.state = state;

    if (resume && resume.phase === "end") {
      finishRun(state, Boolean(resume.won), true);
      this.progress.run = null;
      writeProgress(this.progress);
      return;
    }
    this.startFight(!resume);
  }

  /* -------------------------------- fight -------------------------------- */

  /** Current level with event modifiers (the shield threshold bump) applied. */
  private enemyNow(): ActiveLevel {
    const state = this.state;
    return activeLevel(levelConfig(state ? state.levelNum : 1));
  }

  private startFight(freshLog = false): void {
    const state = this.state;
    if (!state) return;
    startFightRules(state, this.enemyNow(), freshLog);
    this.saveProgress();
  }

  roll(): void {
    const state = this.state;
    if (!state || state.phase !== "fight") return;
    if (!rollDice(state)) return;
    this.saveProgress();
    this.events.onHud?.();
  }

  rollAll(): void {
    const state = this.state;
    if (!state || state.phase !== "fight") return;
    if (!rollDice(state, true)) return;
    this.saveProgress();
    this.events.onHud?.();
  }

  toggleDie(index: number): void {
    const state = this.state;
    if (!state || state.phase !== "fight") return;
    toggleChosen(state, index);
    this.events.onHud?.();
  }

  toggleHold(index: number): void {
    const state = this.state;
    if (!state || state.phase !== "fight") return;
    toggleHeld(state, index);
    this.events.onHud?.();
  }

  attack(): void {
    const state = this.state;
    if (!state || state.phase !== "fight") return;
    const outcome: AttackOutcome | null = attackRules(state, this.enemyNow());
    if (!outcome) {
      this.events.onHud?.();
      return;
    }
    if (!this.practice && state.lastScore > this.progress.best) this.progress.best = state.lastScore;
    if (outcome.defeatedRun) {
      this.handleRunEnd();
    } else {
      this.saveProgress();
    }
    this.events.onHud?.();
  }

  retry(): void {
    const state = this.state;
    if (!state || state.phase !== "fight") return;
    startFightRules(state, this.enemyNow());
    this.saveProgress();
    this.events.onHud?.();
  }

  nextFight(): void {
    const state = this.state;
    if (!state || state.phase !== "shop") return;
    state.levelNum += 1;
    this.startFight(true);
    this.events.onHud?.();
  }

  usePotion(id: string): void {
    const state = this.state;
    if (!state) return;
    if (!usePotionRules(state, id)) return;
    this.saveProgress();
    this.events.onHud?.();
  }

  payEquipment(): void {
    const state = this.state;
    if (!state) return;
    payEquipment(state);
    this.saveProgress();
    this.events.onHud?.();
  }

  /* --------------------------------- shop -------------------------------- */

  setShopTab(tab: ShopTab): void {
    if (!this.state) return;
    this.state.shopTab = tab;
    this.events.onHud?.();
  }

  buyFace(value: number): void {
    this.afterShop((state) => buyFace(state, value));
  }

  buyCombo(index: number): void {
    this.afterShop((state) => buyCombo(state, index));
  }

  buyEquipment(id: string): void {
    this.afterShop((state) => buyEquipment(state, id));
  }

  buyPotion(id: string): void {
    this.afterShop((state) => buyPotion(state, id));
  }

  private afterShop(action: (state: RunState) => boolean): void {
    const state = this.state;
    if (!state || state.phase !== "shop") return;
    action(state);
    this.saveProgress();
    this.events.onHud?.();
  }

  /* -------------------------------- hints -------------------------------- */

  hint(): Hint {
    const state = this.state;
    if (!state) return { chosen: [], message: "Pick a hero to begin." };
    const result = hintRules(state, this.enemyNow());
    if (result.chosen.length > 0) state.chosen = [...result.chosen];
    return result;
  }

  /* -------------------------------- cheats ------------------------------- */

  cheat(key: CheatKey): void {
    const state = this.state;
    if (!state) return;
    runCheat(state, key, this.enemyNow());
    if (!this.practice && state.lastScore > this.progress.best) this.progress.best = state.lastScore;
    this.saveProgress();
    this.events.onHud?.();
  }

  /* ------------------------------- internals ----------------------------- */

  private saveProgress(): void {
    const state = this.state;
    if (!state || this.practice) return;
    if (state.lastScore > this.progress.best) this.progress.best = state.lastScore;
    this.progress.run = state.phase === "end" ? null : this.serialize(state);
    writeProgress(this.progress);
  }

  private serialize(state: RunState): SavedRun {
    return {
      v: SCHEMA,
      seed: state.seed,
      levelNum: state.levelNum,
      heroId: state.heroId,
      gold: state.gold,
      faces: state.faces,
      combos: state.combos,
      equipment: state.equipment,
      potions: state.potions,
      chests: state.chests,
      rerollExtra: state.rerollExtra,
      cleared: state.cleared,
      lastScore: state.lastScore,
      phase: state.phase === "end" ? "end" : "fight",
      log: state.log.slice(0, 20),
      won: Boolean(state.won),
    };
  }

  private handleRunEnd(): void {
    const state = this.state;
    if (!state) return;
    if (!this.practice) {
      this.progress.run = null;
      writeProgress(this.progress);
    }
    this.events.onRunEnd?.({
      won: state.won,
      cleared: state.cleared,
      gold: state.gold,
      best: this.progress.best,
      score: state.lastScore,
      endless: state.levelNum > CAMPAIGN_LEVELS,
      campaignComplete: state.campaignComplete,
    });
  }
}

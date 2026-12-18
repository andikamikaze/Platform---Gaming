/*
 * Clash Village session: campaign state machine, saved progress, GBIS lab
 * actions and battle lifecycle. Rules live in logic.ts, missions in
 * levels.ts and rendering in scene.ts.
 *
 * Progress uses the gamespace.v2 namespace; the legacy cv_campaign_v3 /
 * cv_gbis_v1 / clashVillageBest_v2 keys are intentionally ignored.
 */
import {
  DEFAULT_WEIGHTS,
  DEF,
  GRID,
  KINDS,
  LVLMAX,
  METRICS,
  TROOPS,
  addFx,
  analyze,
  armyCapOf,
  armyTotal,
  battleConfidence,
  battleFromLayout,
  battleStatus,
  buildCost,
  clamp,
  collides,
  countOf,
  deploy,
  deployAll,
  finishBattle,
  generateLayout,
  getDef,
  hallIdForMode,
  hallLevelOf,
  heroOf,
  isHallDef,
  layoutKey,
  makeBattle,
  maxAt,
  modeKeyOf,
  normalizeLayout,
  optimizeLayout,
  resourceCapOf,
  seeded,
  tickBattle,
  upCost,
  weakestRingCell,
  type Analysis,
  type Army,
  type Battle,
  type BattleBuilding,
  type BuildingDef,
  type CheatFlags,
  type LayoutState,
  type MetricKey,
  type OptimizeResult,
  type PlacedBuilding,
  type TrainableTroop,
  type TroopKind,
  type VillageMode,
  type Weights,
  type WeightKey,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig, type MissionDef } from "./levels";

export const STORAGE_KEY = "gamespace.v2.clash-village";
const SCHEMA = 1;
export const ATK_TIME = 90;
export const DEF_TIME = 75;

export type Phase = "build" | "attack" | "defense" | "final" | "gameover";

export interface EnemyWave {
  buildings: BattleBuilding[];
  pool: { gold: number; elixir: number };
  arch: string;
  seed: string;
  missionId: number;
  mode: VillageMode;
  lvl: number;
  dist: string;
}

export interface AiArmy {
  army: Army;
  hero: boolean;
}

export interface AttackResult {
  kind: "attack";
  pct: number;
  stars: number;
  loot: { gold: number; elixir: number };
  missionId: number;
  missionName: string;
  cleared: boolean;
  objective: MissionDef["objective"] | null;
}

export interface DefenseResult {
  kind: "defense";
  survived: boolean;
  pct: number;
  stars: number;
  bonus?: number;
  defWin?: boolean;
}

export type BattleResult = AttackResult | DefenseResult;

export interface VillageState {
  phase: Phase;
  round: number;
  mission: number;
  mode: VillageMode;
  levels: Record<VillageMode, number>;
  district: string;
  gold: number;
  elixir: number;
  army: Army;
  layouts: Record<string, LayoutState>;
  battle: Battle | null;
  enemy: EnemyWave | null;
  aiArmy: AiArmy | null;
  lastResult: BattleResult | null;
}

export interface GbisBattle {
  id: string;
  key: string;
  mode: VillageMode;
  level: number;
  district: string;
  arch: string;
  date: string;
  result: "win" | "loss";
  defenseWin: boolean;
  stars: number;
  dest: number;
  attacker: string;
  note: string;
  source: string;
}

export interface GbisTemplate {
  buildings: PlacedBuilding[];
  savedAt: number;
}

export interface GbisState {
  weights: Record<WeightKey, Weights>;
  battles: GbisBattle[];
  templates: Record<string, GbisTemplate>;
  profile: "war" | "farm";
}

export interface SessionEvents {
  onHud?: () => void;
  onResult?: (result: BattleResult) => void;
  onNote?: (message: string) => void;
}

export interface SessionDeps {
  rng?: () => number;
}

export type PlaceReason = "limit" | "blocked" | "resource";
export type CheatId = "res" | "maxv" | "army" | "hall" | "win";

interface Snapshot {
  layouts: Record<string, LayoutState>;
  gold: number;
  elixir: number;
  army: Army;
}

interface PersistedCampaign {
  level: number;
  round: number;
  best: number;
  mode: VillageMode;
  levels: Record<VillageMode, number>;
  district: string;
  gold: number;
  elixir: number;
  army: Army;
  layouts: Record<string, LayoutState>;
}

interface PersistedState {
  schema: number;
  campaign: PersistedCampaign;
  gbis: GbisState;
}

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

function storage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

const asRecord = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};

const asNumber = (value: unknown, fallback = 0): number => {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
};

const asString = (value: unknown, fallback: string): string =>
  typeof value === "string" && value.length > 0 ? value : fallback;

/** A saved level number, or null when the field is absent/invalid. */
const asLevel = (value: unknown): number | null => {
  const n = Math.round(asNumber(value, NaN));
  return Number.isFinite(n) && n >= 1 ? n : null;
};

const readMode = (value: unknown): VillageMode =>
  value === "bb" || value === "cc" || value === "hv" ? value : "hv";

export function parseLayoutKey(
  key: string,
): { mode: VillageMode; level: number; district: string } | null {
  const short = /^(hv|bb)-(\d+)$/.exec(key);
  if (short) {
    const mode = readMode(short[1]);
    return { mode, level: clamp(Math.round(Number(short[2]) || 1), 1, LVLMAX[mode]), district: "peak" };
  }
  const capital = /^cc-(\d+)-([a-z]+)$/.exec(key);
  if (capital) {
    return { mode: "cc", level: clamp(Math.round(Number(capital[1]) || 1), 1, LVLMAX.cc), district: capital[2] ?? "peak" };
  }
  return null;
}

function freshArmy(): Army {
  return { barb: 0, arch: 0, giant: 0 };
}

function freshGbis(): GbisState {
  return { weights: clone(DEFAULT_WEIGHTS), battles: [], templates: {}, profile: "war" };
}

function freshCampaign(): PersistedCampaign {
  return {
    level: 1,
    round: 1,
    best: 0,
    mode: "hv",
    levels: { hv: 6, bb: 6, cc: 2 },
    district: "peak",
    gold: 1200,
    elixir: 1200,
    army: freshArmy(),
    layouts: {},
  };
}

function sanitizeLayouts(raw: unknown): Record<string, LayoutState> {
  const out: Record<string, LayoutState> = {};
  for (const [key, value] of Object.entries(asRecord(raw))) {
    const parsed = parseLayoutKey(key);
    if (!parsed) continue;
    const buildings = asRecord(value).buildings;
    if (!Array.isArray(buildings)) continue;
    const normalized = normalizeLayout(buildings as Partial<PlacedBuilding>[], parsed.mode, parsed.level, parsed.district);
    out[key] = { buildings: normalized.buildings };
  }
  return out;
}

function sanitizeGbis(raw: unknown): GbisState {
  const record = asRecord(raw);
  const gbis = freshGbis();
  const weights = asRecord(record.weights);
  for (const key of Object.keys(DEFAULT_WEIGHTS) as WeightKey[]) {
    const entry = asRecord(weights[key]);
    for (const metric of METRICS) {
      gbis.weights[key][metric.k] = clamp(
        Math.round(asNumber(entry[metric.k], DEFAULT_WEIGHTS[key][metric.k])),
        0,
        50,
      );
    }
  }
  if (Array.isArray(record.battles)) {
    for (const item of record.battles.slice(0, 200)) {
      const entry = asRecord(item);
      const key = typeof entry.key === "string" ? entry.key : "";
      if (!key) continue;
      gbis.battles.push({
        id: asString(entry.id, `bt${gbis.battles.length}`),
        key,
        mode: readMode(entry.mode),
        level: clamp(Math.round(asNumber(entry.level, 1)), 1, 100000),
        district: asString(entry.district, "peak"),
        arch: asString(entry.arch, "campaign"),
        date: asString(entry.date, ""),
        result: entry.result === "win" ? "win" : "loss",
        defenseWin: entry.defenseWin === true,
        stars: clamp(Math.round(asNumber(entry.stars)), 0, 3),
        dest: clamp(Math.round(asNumber(entry.dest)), 0, 100),
        attacker: asString(entry.attacker, "mixed"),
        note: asString(entry.note, ""),
        source: asString(entry.source, "campaign"),
      });
    }
  }
  for (const [key, value] of Object.entries(asRecord(record.templates))) {
    const parsed = parseLayoutKey(key);
    if (!parsed) continue;
    const entry = asRecord(value);
    if (!Array.isArray(entry.buildings)) continue;
    gbis.templates[key] = {
      buildings: normalizeLayout(
        entry.buildings as Partial<PlacedBuilding>[],
        parsed.mode,
        parsed.level,
        parsed.district,
      ).buildings,
      savedAt: Math.round(asNumber(entry.savedAt)),
    };
  }
  gbis.profile = record.profile === "farm" ? "farm" : "war";
  return gbis;
}

function loadPersisted(): PersistedState {
  const fresh: PersistedState = { schema: SCHEMA, campaign: freshCampaign(), gbis: freshGbis() };
  const store = storage();
  if (!store) return fresh;
  try {
    const raw = store.getItem(STORAGE_KEY);
    if (!raw) return fresh;
    const record = asRecord(JSON.parse(raw));
    if (asNumber(record.schema) !== SCHEMA) return fresh;
    const campaign = asRecord(record.campaign);
    const levels = asRecord(campaign.levels);
    // The nested campaign level is the resume point. Older builds saved it as
    // `mission`, while the audit level override writes flat `level`/`unlocked`
    // fields, so migrate those into the same value before the session starts.
    const level =
      asLevel(campaign.level) ?? asLevel(record.level) ?? asLevel(record.unlocked) ?? asLevel(campaign.mission) ?? 1;
    return {
      schema: SCHEMA,
      campaign: {
        level,
        round: Math.max(1, Math.round(asNumber(campaign.round, 1))),
        best: Math.max(0, Math.round(asNumber(campaign.best))),
        mode: readMode(campaign.mode),
        levels: {
          hv: clamp(Math.round(asNumber(levels.hv, 6)), 1, LVLMAX.hv),
          bb: clamp(Math.round(asNumber(levels.bb, 6)), 1, LVLMAX.bb),
          cc: clamp(Math.round(asNumber(levels.cc, 2)), 1, LVLMAX.cc),
        },
        district: asString(campaign.district, "peak"),
        gold: Math.max(0, Math.round(asNumber(campaign.gold, 1200))),
        elixir: Math.max(0, Math.round(asNumber(campaign.elixir, 1200))),
        army: {
          barb: Math.max(0, Math.round(asNumber(asRecord(campaign.army).barb))),
          arch: Math.max(0, Math.round(asNumber(asRecord(campaign.army).arch))),
          giant: Math.max(0, Math.round(asNumber(asRecord(campaign.army).giant))),
        },
        layouts: sanitizeLayouts(campaign.layouts),
      },
      gbis: sanitizeGbis(record.gbis),
    };
  } catch {
    return fresh;
  }
}

export class ClashVillageSession {
  readonly state: VillageState;
  readonly flags: CheatFlags = { god: false, onehit: false, freeze: false };

  private gbisState: GbisState;
  private best: number;
  private cheated = false;
  private goalNoted = false;
  private idSeq = 1;
  private past: Snapshot[] = [];
  private future: Snapshot[] = [];
  private preview: PlacedBuilding[] | null = null;
  private analysisCache: Analysis | null = null;
  private readonly events: SessionEvents;
  private readonly rng: () => number;

  constructor(events: SessionEvents = {}, deps: SessionDeps = {}) {
    this.events = events;
    this.rng = deps.rng ?? Math.random;
    const loaded = loadPersisted();
    this.best = loaded.campaign.best;
    this.gbisState = loaded.gbis;
    this.state = {
      phase: "build",
      round: loaded.campaign.round,
      mission: loaded.campaign.level,
      mode: loaded.campaign.mode,
      levels: loaded.campaign.levels,
      district: loaded.campaign.district,
      gold: loaded.campaign.gold,
      elixir: loaded.campaign.elixir,
      army: loaded.campaign.army,
      layouts: loaded.campaign.layouts,
      battle: null,
      enemy: null,
      aiArmy: null,
      lastResult: null,
    };
    this.idSeq = Object.values(this.state.layouts).reduce((n, l) => n + l.buildings.length, 0) + 1;
    this.seedStarter();
    // No HUD/result events here: the scene's session field is not assigned yet.
  }

  /* ------------------------------- getters ------------------------------- */

  get mission(): MissionDef {
    return levelConfig(this.state.mission);
  }

  /** Campaign level index: the resume point shared by the HUD and next flow. */
  get levelIndex(): number {
    return this.state.mission;
  }

  /** HUD level chip text, derived from the same index as the campaign. */
  get levelLabel(): string {
    return `${this.state.mission}${this.endless ? "+" : ""}`;
  }

  get endless(): boolean {
    return this.state.mission > CAMPAIGN_LEVELS;
  }

  get bestScore(): number {
    return this.best;
  }

  get gbis(): GbisState {
    return this.gbisState;
  }

  get cheatedRun(): boolean {
    return this.cheated;
  }

  get armyTotal(): number {
    return armyTotal(this.state.army);
  }

  get armyCap(): number {
    return armyCapOf(this.layout.buildings);
  }

  get hallLevels(): { hv: number; bb: number; cc: number } {
    return {
      hv: hallLevelOf(this.state.layouts, "hv"),
      bb: hallLevelOf(this.state.layouts, "bb"),
      cc: hallLevelOf(this.state.layouts, "cc"),
    };
  }

  get thLevel(): number {
    return Math.max(1, this.hallLevels.hv);
  }

  get bhLevel(): number {
    return this.hallLevels.bb;
  }

  get chLevel(): number {
    return this.hallLevels.cc;
  }

  get resourceCap(): number {
    return resourceCapOf(this.hallLevels);
  }

  get currentKey(): string {
    return layoutKey(this.state.mode, this.state.levels[this.state.mode], this.state.district);
  }

  get layout(): LayoutState {
    const key = this.currentKey;
    let entry = this.state.layouts[key];
    if (!entry) {
      entry = { buildings: [] };
      this.state.layouts[key] = entry;
    }
    return entry;
  }

  get level(): number {
    return this.state.levels[this.state.mode];
  }

  get district(): string {
    return this.state.mode === "cc" ? this.state.district : "peak";
  }

  analysis(): Analysis {
    if (!this.analysisCache) {
      this.analysisCache = analyze(
        this.layout.buildings,
        this.state.mode,
        this.level,
        this.district,
        this.weightsFor(),
      );
    }
    return this.analysisCache;
  }

  catalog(): Partial<Record<BuildingDef["cat"], BuildingDef[]>> {
    const out: Partial<Record<BuildingDef["cat"], BuildingDef[]>> = {};
    for (const def of Object.values(DEF[this.state.mode])) {
      if (def.id === "wall") continue;
      if (maxAt(def, this.level, this.district) <= 0) continue;
      (out[def.cat] ??= []).push(def);
    }
    return out;
  }

  maxFor(def: BuildingDef): number {
    return maxAt(def, this.level, this.district);
  }

  countFor(defId: string): number {
    return countOf(this.layout.buildings, defId);
  }

  canPlace(def: BuildingDef, x: number, y: number): { ok: true } | { ok: false; reason: PlaceReason } {
    const { w: W, h: H } = GRID[this.state.mode];
    if (this.countFor(def.id) >= this.maxFor(def)) return { ok: false, reason: "limit" };
    if (collides(this.layout.buildings, x, y, def.w, def.h, W, H, null, this.state.mode)) {
      return { ok: false, reason: "blocked" };
    }
    const cost = buildCost(def);
    if (cost.gold > this.state.gold || cost.elixir > this.state.elixir) return { ok: false, reason: "resource" };
    return { ok: true };
  }

  /* ----------------------------- navigation ------------------------------ */

  setMode(mode: VillageMode): void {
    if (!GRID[mode]) return;
    this.state.mode = mode;
    this.analysisCache = null;
    this.save();
  }

  setLevel(level: number): void {
    this.state.levels[this.state.mode] = clamp(Math.round(level) || 1, 1, LVLMAX[this.state.mode]);
    this.analysisCache = null;
    this.save();
  }

  cycleLevel(delta: number): void {
    this.setLevel(this.level + delta);
  }

  setDistrict(district: string): void {
    if (this.state.mode !== "cc") return;
    this.state.district = district;
    this.analysisCache = null;
    this.save();
  }

  cycleMode(): void {
    const order: VillageMode[] = ["hv", "bb", "cc"];
    const index = order.indexOf(this.state.mode);
    this.setMode(order[(index + 1) % order.length] ?? "hv");
  }

  /* ------------------------------ building ------------------------------- */

  placeBuilding(defId: string, x: number, y: number): { ok: boolean; msg: string } {
    const def = getDef(this.state.mode, defId);
    if (!def) return { ok: false, msg: "Unknown building." };
    const check = this.canPlace(def, x, y);
    if (!check.ok) {
      return {
        ok: false,
        msg: check.reason === "limit" ? "Limit reached" : check.reason === "resource" ? "Not enough resources" : "Blocked",
      };
    }
    this.pushHistory();
    const cost = buildCost(def);
    this.state.gold -= cost.gold;
    this.state.elixir -= cost.elixir;
    this.layout.buildings.push({
      id: this.nextBuildingId(),
      def: def.id,
      x,
      y,
      w: def.w,
      h: def.h,
      rot: 0,
      lvl: 1,
    });
    this.analysisCache = null;
    this.save();
    this.emitHud();
    return { ok: true, msg: `${def.name} placed.` };
  }

  upgradeBuilding(id: string): { ok: boolean; msg: string } {
    const building = this.layout.buildings.find((b) => b.id === id);
    if (!building) return { ok: false, msg: "No building selected." };
    const def = getDef(this.state.mode, building.def);
    if (!def) return { ok: false, msg: "Unknown building." };
    if ((building.lvl || 1) >= 20) return { ok: false, msg: "Max level." };
    const cost = upCost(def, building.lvl || 1);
    if (this.state.gold < cost.gold || this.state.elixir < cost.elixir) {
      return { ok: false, msg: "Not enough resources" };
    }
    this.pushHistory();
    this.state.gold -= cost.gold;
    this.state.elixir -= cost.elixir;
    building.lvl = (building.lvl || 1) + 1;
    this.analysisCache = null;
    this.save();
    this.emitHud();
    return { ok: true, msg: `${def.name} upgraded to Lv ${building.lvl}` };
  }

  deleteBuilding(id: string): { ok: boolean; msg: string } {
    const index = this.layout.buildings.findIndex((b) => b.id === id);
    if (index < 0) return { ok: false, msg: "No building selected." };
    const building = this.layout.buildings[index];
    if (!building) return { ok: false, msg: "No building selected." };
    if (isHallDef(building.def)) return { ok: false, msg: "Hall cannot be deleted" };
    const def = getDef(this.state.mode, building.def);
    this.pushHistory();
    this.layout.buildings.splice(index, 1);
    this.analysisCache = null;
    this.save();
    this.emitHud();
    return { ok: true, msg: `${def?.name ?? "Building"} deleted` };
  }

  moveBuilding(id: string, x: number, y: number): { ok: boolean; msg: string } {
    const building = this.layout.buildings.find((b) => b.id === id);
    if (!building) return { ok: false, msg: "No building selected." };
    const others = this.layout.buildings.filter((b) => b.id !== id);
    const { w: W, h: H } = GRID[this.state.mode];
    if (collides(others, x, y, building.w, building.h, W, H, null, this.state.mode)) {
      return { ok: false, msg: "Cannot move there" };
    }
    this.pushHistory();
    building.x = x;
    building.y = y;
    this.analysisCache = null;
    this.save();
    this.emitHud();
    return { ok: true, msg: "Moved" };
  }

  trainTroop(kind: TrainableTroop): { ok: boolean; msg: string } {
    const spec = TROOPS[kind];
    if (this.armyTotal >= this.armyCap) return { ok: false, msg: "Army cap reached" };
    if (this.state.elixir < spec.cost) return { ok: false, msg: "Not enough elixir" };
    this.pushHistory();
    this.state.elixir -= spec.cost;
    this.state.army[kind] += 1;
    this.save();
    this.emitHud();
    return { ok: true, msg: `${spec.label} trained` };
  }

  /* -------------------------------- history ------------------------------- */

  private snapshot(): Snapshot {
    return clone({
      layouts: this.state.layouts,
      gold: this.state.gold,
      elixir: this.state.elixir,
      army: this.state.army,
    });
  }

  private pushHistory(): void {
    this.past.push(this.snapshot());
    if (this.past.length > 60) this.past.shift();
    this.future.length = 0;
  }

  undo(): boolean {
    if (this.state.phase !== "build" || !this.past.length) return false;
    this.future.push(this.snapshot());
    const snap = this.past.pop();
    if (!snap) return false;
    this.applySnapshot(snap);
    return true;
  }

  redo(): boolean {
    if (this.state.phase !== "build" || !this.future.length) return false;
    this.past.push(this.snapshot());
    const snap = this.future.pop();
    if (!snap) return false;
    this.applySnapshot(snap);
    return true;
  }

  private applySnapshot(snap: Snapshot): void {
    this.state.layouts = snap.layouts;
    this.state.gold = snap.gold;
    this.state.elixir = snap.elixir;
    this.state.army = snap.army;
    this.analysisCache = null;
    this.save();
    this.emitHud();
  }

  /* ------------------------------ campaign ------------------------------- */

  private applyMissionStart(mission: MissionDef): void {
    this.state.gold = Math.max(this.state.gold, mission.startGold);
    this.state.elixir = Math.max(this.state.elixir, mission.startElixir);
  }

  private isMissionCleared(mission: MissionDef, battle: Battle): boolean {
    const objective = mission.objective;
    return battle.stars >= objective.starsMin && battle.pct >= objective.pctMin;
  }

  private seedStarter(): void {
    const ensure = (mode: VillageMode, level: number, district: string, seed: string): void => {
      const key = layoutKey(mode, level, district);
      if (this.state.layouts[key]?.buildings.length) return;
      this.state.layouts[key] = { buildings: generateLayout(mode, level, district, "ring", seed) };
    };
    ensure("hv", 6, "peak", "cv-starter-hv6");
    ensure("bb", 6, "peak", "cv-starter-bb6");
    ensure("cc", 2, "peak", "cv-starter-cc2");
  }

  private nextBuildingId(): string {
    return `p${this.idSeq++}`;
  }

  private get bestKeyScore(): number {
    return this.thLevel * 100 + this.bhLevel * 10 + this.chLevel;
  }

  private updateBest(): void {
    const score = this.bestKeyScore;
    if (!this.cheated && score > this.best) {
      this.best = score;
      this.save();
    }
  }

  goalReached(): boolean {
    return this.thLevel >= LVLMAX.hv && this.bhLevel >= LVLMAX.bb && this.chLevel >= LVLMAX.cc;
  }

  startAttack(): void {
    const mission = this.mission;
    this.state.mode = mission.mode;
    this.state.levels[mission.mode] = clamp(mission.hall, 1, LVLMAX[mission.mode]);
    if (mission.mode === "cc") this.state.district = mission.district || "peak";
    this.applyMissionStart(mission);
    this.state.enemy = this.genEnemy();
    this.state.battle = makeBattle(
      this.state.enemy.buildings,
      { ...this.state.army, hero: 1 },
      false,
      ATK_TIME,
      { kind: "attack", arch: this.state.enemy.arch },
      seeded(`${mission.seed}-atk-${this.state.round}`),
      mission.mode,
    );
    this.state.lastResult = null;
    this.state.phase = "attack";
    this.analysisCache = null;
    this.save();
    this.emitHud();
  }

  startDefense(): void {
    const source = this.defenseSource();
    this.state.aiArmy = this.genAiArmy(source.buildings, source.mode, source.level, source.district);
    this.state.battle = makeBattle(
      battleFromLayout(source.buildings, source.mode, this.rng),
      { ...this.state.aiArmy.army, hero: this.state.aiArmy.hero ? 1 : 0 },
      true,
      DEF_TIME,
      { kind: "defense", key: source.key, mode: source.mode },
      seeded(`def-${source.key}-${this.state.round}`),
      source.mode,
    );
    this.state.lastResult = null;
    this.state.phase = "defense";
    this.save();
    this.emitHud();
  }

  private defenseSource(): {
    key: string;
    mode: VillageMode;
    level: number;
    district: string;
    buildings: PlacedBuilding[];
  } {
    const mode = this.state.mode;
    let bestKey: string | null = null;
    let bestHall = -1;
    let bestCount = -1;
    for (const [key, entry] of Object.entries(this.state.layouts)) {
      const parsed = parseLayoutKey(key);
      if (!parsed || parsed.mode !== mode) continue;
      const hall = entry.buildings.reduce((max, b) => (isHallDef(b.def) ? Math.max(max, b.lvl) : max), 0);
      if (hall > bestHall || (hall === bestHall && entry.buildings.length > bestCount)) {
        bestKey = key;
        bestHall = hall;
        bestCount = entry.buildings.length;
      }
    }
    if (bestKey) {
      const parsed = parseLayoutKey(bestKey);
      if (parsed) {
        return { key: bestKey, ...parsed, buildings: this.state.layouts[bestKey]?.buildings ?? [] };
      }
    }
    const level = this.level;
    const district = this.district;
    return {
      key: layoutKey(mode, level, district),
      mode,
      level,
      district,
      buildings: generateLayout(mode, level, district, "ring", `cv-defense-${mode}-${level}`),
    };
  }

  private genEnemy(): EnemyWave {
    const mission = this.mission;
    const mode = mission.mode;
    const level = clamp(mission.hall, 1, LVLMAX[mode]);
    const district = mode === "cc" ? mission.district : "peak";
    const buildings = generateLayout(mode, level, district, mission.arch, mission.seed);
    const stats = armyStats(this.state.army);
    const battleList = battleFromLayout(buildings, mode, this.rng);
    const totalHp = battleList.reduce((sum, b) => sum + b.hp, 0);
    const targetHp = Math.max(800, stats.dps * ATK_TIME * 0.65);
    const baseScale = clamp(targetHp / Math.max(1, totalHp), 0.45, 1.25);
    const missionScale = clamp(mission.enemyScale || 1, 0.5, 2.5);
    const scale = clamp(baseScale * missionScale, 0.35, 2.2);
    for (const b of battleList) {
      b.hp = Math.max(1, Math.round(b.hp * scale));
      b.maxHp = b.hp;
      b.dps = Math.max(
        1,
        Math.round(b.dps * clamp((0.7 + this.state.round * 0.03) * (0.9 + missionScale * 0.15), 0.6, 2.0)),
      );
    }
    const lootBase = 300 + 250 * level + 120 * this.state.round;
    const loot = Math.round(lootBase * (mission.lootMult || 1));
    return {
      buildings: battleList,
      pool: { gold: loot, elixir: loot },
      arch: mission.arch,
      seed: mission.seed,
      missionId: mission.id,
      mode,
      lvl: level,
      dist: district,
    };
  }

  private genAiArmy(buildings: readonly PlacedBuilding[], mode: VillageMode, level: number, district: string): AiArmy {
    const analysis = analyze(buildings, mode, level, district, this.weightsFor());
    let power = 80 + analysis.rating * 4 + level * 40 + this.state.round * 30;
    let budget = power * 0.55;
    const army = freshArmy();
    const hero = this.thLevel >= 3;
    if (hero) budget -= 320;
    const price: Record<TrainableTroop, number> = { barb: 45, arch: 65, giant: 170 };
    const cap = Math.min(30, 6 + Math.floor(this.state.round * 1.5));
    let total = 0;
    while (budget > 45 && total < cap) {
      const kind = KINDS[(this.rng() * 3) | 0] ?? "barb";
      if (budget >= price[kind]) {
        army[kind] += 1;
        budget -= price[kind];
        total += 1;
      }
    }
    if (army.barb < 2) army.barb = 2;
    return { army, hero };
  }

  private settleAttack(): void {
    const battle = this.state.battle;
    const enemy = this.state.enemy;
    if (!battle || !enemy) return;
    if (!battle.done) finishBattle(battle);
    const fraction = battle.pct / 100;
    const gold = Math.round(enemy.pool.gold * fraction);
    const elixir = Math.round(enemy.pool.elixir * fraction);
    const cap = this.resourceCap;
    this.state.gold = Math.min(cap, this.state.gold + gold);
    this.state.elixir = Math.min(cap, this.state.elixir + elixir);
    this.state.army = { barb: battle.army.barb, arch: battle.army.arch, giant: battle.army.giant };
    const mission = this.mission;
    const result: AttackResult = {
      kind: "attack",
      pct: battle.pct,
      stars: battle.stars,
      loot: { gold, elixir },
      missionId: mission.id,
      missionName: mission.name,
      cleared: this.isMissionCleared(mission, battle),
      objective: mission.objective,
    };
    this.state.lastResult = result;
    this.state.phase = "final";
    this.save();
    this.emitHud();
    this.events.onResult?.(result);
  }

  private settleDefense(): void {
    const battle = this.state.battle;
    if (!battle) return;
    if (!battle.done) finishBattle(battle);
    const survived = !battle.thDown;
    const defWin = survived && battle.stars <= 1;
    const key = typeof battle.meta.key === "string" ? battle.meta.key : this.currentKey;
    const parsedKey = parseLayoutKey(key);
    const mode = parsedKey?.mode ?? readMode(battle.meta.mode ?? this.state.mode);
    const logLevel = parsedKey?.level ?? this.level;
    const logDistrict = parsedKey?.district ?? this.district;
    if (!survived) {
      const result: DefenseResult = { kind: "defense", survived: false, pct: battle.pct, stars: battle.stars };
      this.state.lastResult = result;
      this.state.phase = "gameover";
      this.recordBattle({
        key,
        mode,
        level: logLevel,
        district: logDistrict,
        arch: "defense",
        result: "loss",
        defenseWin: false,
        stars: battle.stars,
        dest: battle.pct,
        attacker: "ai",
        note: `Defense failed round ${this.state.round}`,
      });
      this.save();
      this.emitHud();
      this.events.onResult?.(result);
      return;
    }
    const bonus = 120 + 35 * this.state.round;
    const cap = this.resourceCap;
    this.state.gold = Math.min(cap, this.state.gold + bonus);
    this.state.elixir = Math.min(cap, this.state.elixir + bonus);
    const result: DefenseResult = {
      kind: "defense",
      survived: true,
      pct: battle.pct,
      stars: battle.stars,
      bonus,
      defWin,
    };
    this.state.lastResult = result;
    this.state.phase = "final";
    this.recordBattle({
      key,
      mode,
      level: logLevel,
      district: logDistrict,
      arch: "defense",
      result: defWin ? "win" : "loss",
      defenseWin: defWin,
      stars: battle.stars,
      dest: battle.pct,
      attacker: "ai",
      note: `Defense round ${this.state.round}`,
    });
    this.save();
    this.emitHud();
    this.events.onResult?.(result);
  }

  /** Advances the active battle and settles it once finished. */
  tick(dt: number): void {
    const battle = this.state.battle;
    if (!battle) return;
    if (!battle.done && (this.state.phase === "attack" || this.state.phase === "defense")) {
      tickBattle(battle, dt, this.flags);
    }
    if (battle.done) {
      if (this.state.phase === "attack") this.settleAttack();
      else if (this.state.phase === "defense") this.settleDefense();
    }
  }

  deployTroop(kind: TroopKind, x: number, y: number): boolean {
    if (this.state.phase !== "attack" || !this.state.battle) return false;
    return deploy(this.state.battle, kind, x, y);
  }

  deployAllTroops(): void {
    if (this.state.phase === "attack" && this.state.battle) deployAll(this.state.battle);
  }

  rage(): boolean {
    const battle = this.state.battle;
    if (this.state.phase !== "attack" || !battle || battle.rageUsed) return false;
    const hero = heroOf(battle);
    if (!hero) return false;
    battle.rage = battle.clock + 6;
    battle.rageUsed = true;
    addFx(battle, { type: "rage", x: hero.x, y: hero.y, ttl: 0.8 });
    return true;
  }

  endAttack(): void {
    const battle = this.state.battle;
    if (battle && !battle.done) finishBattle(battle);
    this.settleAttack();
  }

  skipDefense(): void {
    const battle = this.state.battle;
    if (battle && !battle.done) {
      battle.time = 0;
      finishBattle(battle);
    }
    this.settleDefense();
  }

  toBuild(): void {
    const last = this.state.lastResult;
    const cleared = !!last && last.kind === "attack" && last.cleared;
    if (cleared) this.state.mission += 1;
    this.state.battle = null;
    this.state.enemy = null;
    this.state.aiArmy = null;
    this.state.lastResult = null;
    this.updateBest();
    if (this.goalReached() && !this.goalNoted) {
      this.goalNoted = true;
      this.events.onNote?.("Hall goal reached! Campaign continues with endless missions.");
    }
    this.state.round += 1;
    this.state.phase = "build";
    this.applyMissionStart(this.mission);
    this.save();
    this.emitHud();
  }

  primary(): void {
    switch (this.state.phase) {
      case "build":
        this.startAttack();
        break;
      case "attack":
        this.endAttack();
        break;
      case "defense":
        this.skipDefense();
        break;
      case "final":
        this.toBuild();
        break;
      case "gameover":
        this.restartCampaign();
        break;
    }
  }

  /** Retries the current campaign level; the resumed index stays the resume point. */
  restart(): void {
    this.state.phase = "build";
    this.state.battle = null;
    this.state.enemy = null;
    this.state.aiArmy = null;
    this.state.lastResult = null;
    this.past = [];
    this.future = [];
    this.preview = null;
    this.cheated = false;
    this.flags.god = false;
    this.flags.onehit = false;
    this.flags.freeze = false;
    this.goalNoted = false;
    this.analysisCache = null;
    this.applyMissionStart(this.mission);
    this.save();
    this.emitHud();
  }

  /** Pause menu: wipes campaign progress (including the best score) and starts over at mission 1. */
  newGame(): void {
    this.best = 0;
    this.restartCampaign();
  }

  /** Wipes campaign progress and starts over at mission 1. */
  restartCampaign(): void {
    const campaign = freshCampaign();
    this.state.phase = "build";
    this.state.round = campaign.round;
    this.state.mission = campaign.level;
    this.state.mode = campaign.mode;
    this.state.levels = campaign.levels;
    this.state.district = campaign.district;
    this.state.gold = campaign.gold;
    this.state.elixir = campaign.elixir;
    this.state.army = campaign.army;
    this.state.layouts = {};
    this.state.battle = null;
    this.state.enemy = null;
    this.state.aiArmy = null;
    this.state.lastResult = null;
    this.past = [];
    this.future = [];
    this.preview = null;
    this.cheated = false;
    this.flags.god = false;
    this.flags.onehit = false;
    this.flags.freeze = false;
    this.goalNoted = false;
    this.analysisCache = null;
    this.seedStarter();
    this.save();
    this.emitHud();
  }

  /* -------------------------------- cheats ------------------------------- */

  toggleFlag(flag: keyof CheatFlags): boolean {
    this.flags[flag] = !this.flags[flag];
    if (this.flags[flag]) this.cheated = true;
    this.emitHud();
    return this.flags[flag];
  }

  cheat(id: CheatId): void {
    this.cheated = true;
    const cap = this.resourceCap;
    if (id === "res") {
      this.state.gold = cap;
      this.state.elixir = cap;
    } else if (id === "maxv") {
      this.state.gold = cap;
      this.state.elixir = cap;
      this.state.army = { barb: 20, arch: 20, giant: 10 };
    } else if (id === "army") {
      const total = this.armyCap;
      this.state.army = {
        barb: Math.floor(total * 0.5),
        arch: Math.floor(total * 0.35),
        giant: Math.ceil(total * 0.15),
      };
    } else if (id === "hall") {
      const hallId = hallIdForMode(this.state.mode, this.district);
      const hall = this.layout.buildings.find((b) => b.def === hallId);
      if (hall) {
        this.pushHistory();
        hall.lvl = Math.min((hall.lvl || 1) + 1, 20);
        this.analysisCache = null;
      }
    } else if (id === "win") {
      const battle = this.state.battle;
      if (battle && !battle.done) {
        for (const building of battle.buildings) {
          if (building.dead) continue;
          building.hp = 0;
          building.dead = true;
          battle.thDown = battle.thDown || isHallDef(building.def);
        }
        battle.deadW = battle.totalW;
        finishBattle(battle);
      }
    }
    this.save();
    this.emitHud();
  }

  /* --------------------------------- hint -------------------------------- */

  hint(): { text: string; cell?: { x: number; y: number } } {
    const phase = this.state.phase;
    if (phase === "attack" && this.state.battle) {
      const asPlaced = (b: BattleBuilding): PlacedBuilding => ({
        id: String(b.id),
        def: b.def,
        x: b.x,
        y: b.y,
        w: b.w,
        h: b.h,
        rot: 0,
        lvl: b.l,
      });
      const cell = weakestRingCell(this.state.battle.buildings.map(asPlaced), this.state.mode);
      return {
        text: cell ? `Deploy at (${cell.x}, ${cell.y}) - thinnest coverage there.` : "Deploy along the outer ring.",
        cell: cell ?? undefined,
      };
    }
    if (phase === "defense") return { text: "Defense runs automatically - keep your hall alive." };
    if (phase === "gameover") return { text: "Hall destroyed. Restart the campaign." };
    if (phase === "final") return { text: "Next round: your loot is already banked." };
    if (this.armyTotal < this.armyCap) return { text: "Train more troops in the Army tab before attacking." };
    const defenses = this.layout.buildings.filter((b) => getDef(this.state.mode, b.def)?.cat === "def").length;
    if (defenses < 4) return { text: "Add more defenses around your hall." };
    return {
      text: `Attack when ready (A) - mission ${this.state.mission}: ${this.mission.objective.starsMin} star / ${this.mission.objective.pctMin}%.`,
    };
  }

  /* --------------------------------- GBIS -------------------------------- */

  get profile(): "war" | "farm" {
    return this.gbisState.profile;
  }

  setProfile(profile: "war" | "farm"): void {
    this.gbisState.profile = profile;
    this.analysisCache = null;
    this.save();
  }

  weightsFor(): Weights {
    const key = modeKeyOf(this.state.mode, this.gbisState.profile);
    return this.gbisState.weights[key] ?? DEFAULT_WEIGHTS[key];
  }

  setWeight(metric: MetricKey, value: number): void {
    const key = modeKeyOf(this.state.mode, this.gbisState.profile);
    const weights: Weights = { ...(this.gbisState.weights[key] ?? DEFAULT_WEIGHTS[key]) };
    weights[metric] = clamp(Math.round(value), 0, 50);
    this.gbisState.weights[key] = weights;
    this.analysisCache = null;
    this.save();
  }

  resetWeights(): void {
    const key = modeKeyOf(this.state.mode, this.gbisState.profile);
    this.gbisState.weights[key] = { ...DEFAULT_WEIGHTS[key] };
    this.analysisCache = null;
    this.save();
  }

  generateForCurrent(arch: string, seed: string): Analysis {
    const list = generateLayout(this.state.mode, this.level, this.district, arch, seed);
    this.preview = list;
    return analyze(list, this.state.mode, this.level, this.district, this.weightsFor());
  }

  applyPreview(): boolean {
    if (!this.preview || !this.preview.length) return false;
    this.pushHistory();
    this.layout.buildings = this.preview.map((b) => ({ ...b }));
    this.preview = null;
    this.analysisCache = null;
    this.save();
    this.emitHud();
    return true;
  }

  get hasPreview(): boolean {
    return !!this.preview?.length;
  }

  previewAnalysis(): Analysis | null {
    if (!this.preview) return null;
    return analyze(this.preview, this.state.mode, this.level, this.district, this.weightsFor());
  }

  optimize(focus: MetricKey | "overall", steps: number): OptimizeResult {
    const result = optimizeLayout({
      buildings: this.layout.buildings,
      mode: this.state.mode,
      level: this.level,
      district: this.district,
      weights: this.weightsFor(),
      focus,
      seed: `cvopt-${this.currentKey}`,
      steps,
    });
    this.pushHistory();
    this.layout.buildings = result.buildings;
    this.analysisCache = null;
    this.save();
    this.emitHud();
    return result;
  }

  saveTemplate(): void {
    this.gbisState.templates[this.currentKey] = {
      buildings: clone(this.layout.buildings),
      savedAt: Date.now(),
    };
    this.save();
  }

  loadTemplate(): boolean {
    const template = this.gbisState.templates[this.currentKey];
    if (!template?.buildings.length) return false;
    this.pushHistory();
    this.layout.buildings = clone(template.buildings);
    this.analysisCache = null;
    this.save();
    this.emitHud();
    return true;
  }

  confidence(): number {
    return battleConfidence(this.gbisState.battles, this.currentKey);
  }

  confidenceStatus(): "verified" | "predicted" {
    return battleStatus(this.gbisState.battles, this.currentKey);
  }

  battlesForCurrent(): GbisBattle[] {
    return this.gbisState.battles.filter((b) => b.key === this.currentKey);
  }

  private recordBattle(entry: Omit<GbisBattle, "id" | "date" | "source">): void {
    this.gbisState.battles.unshift({
      ...entry,
      id: `bt${Date.now().toString(36)}${this.gbisState.battles.length}`,
      date: new Date().toISOString().slice(0, 10),
      source: "campaign",
    });
    if (this.gbisState.battles.length > 200) this.gbisState.battles.length = 200;
  }

  /* -------------------------------- saving ------------------------------- */

  save(): void {
    const store = storage();
    if (!store) return;
    const payload: PersistedState = {
      schema: SCHEMA,
      campaign: {
        level: this.state.mission,
        round: this.state.round,
        best: this.best,
        mode: this.state.mode,
        levels: this.state.levels,
        district: this.state.district,
        gold: this.state.gold,
        elixir: this.state.elixir,
        army: this.state.army,
        layouts: this.state.layouts,
      },
      gbis: this.gbisState,
    };
    try {
      store.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      /* storage blocked: progress stays in memory */
    }
  }

  private emitHud(): void {
    this.events.onHud?.();
  }
}

function armyStats(army: Army): { hp: number; dps: number } {
  let hp = TROOPS.hero.hp;
  let dps = TROOPS.hero.dps;
  for (const kind of KINDS) {
    hp += (army[kind] ?? 0) * TROOPS[kind].hp;
    dps += (army[kind] ?? 0) * TROOPS[kind].dps;
  }
  return { hp, dps };
}

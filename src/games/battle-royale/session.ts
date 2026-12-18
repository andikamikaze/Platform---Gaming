/*
 * Battle Royale play session: campaign progress, hero profile, match
 * lifecycle and cheats. Rules live in logic.ts; the Phaser scene renders this
 * state and forwards input.
 *
 * Progress uses the gamespace.v2 namespace; the legacy mbrBest / mbrProfile /
 * mbrCampaignV1 keys are intentionally ignored (the migration resets progress).
 */
import {
  type CampaignLevel,
  type CheatKind,
  type HeroId,
  type InputState,
  type MatchState,
  HERO_IDS,
  HEROES,
  POTION_CAP,
  STEP,
  WEAPONS,
  applyCheat,
  castSkill,
  clamp,
  createMatch,
  cdr,
  dmgMult,
  doDodge,
  eliminate,
  expNext,
  missionFor,
  stepMatch,
  usePotion,
} from "./logic";
import { CAMPAIGN_TOTAL, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.battle-royale";
const SCHEMA = 1;
const MAX_CAMPAIGN_LEVEL = CAMPAIGN_TOTAL + 9999;
const FRAG_UNLOCK = 20;

export const PLACE_COINS = (place: number): number =>
  place === 1 ? 200 : place <= 3 ? 120 : place <= 6 ? 70 : 30;

export const PLACE_XP = (place: number): number =>
  place === 1 ? 100 : place <= 3 ? 70 : place <= 6 ? 40 : 20;

export interface MbrProgress {
  schema: number;
  /** Current campaign level (resumes where the player left off). */
  level: number;
  unlocked: number;
  cleared: number;
  best: number;
  coins: number;
  matches: number;
  wins: number;
  hero: HeroId;
  heroXp: Record<HeroId, number>;
  heroUnlocked: Record<HeroId, boolean>;
  frags: number;
}

export interface MissionCheck {
  label: string;
  ok: boolean;
  value: string;
  target: string;
}

export interface MbrResult {
  level: number;
  name: string;
  place: number;
  kills: number;
  damage: number;
  survive: number;
  score: number;
  coins: number;
  xp: number;
  won: boolean;
  pass: boolean;
  checks: MissionCheck[];
  best: boolean;
  cheated: boolean;
  endless: boolean;
  campaignComplete: boolean;
  unlockedNext: boolean;
}

export interface MbrSessionEvents {
  onHud?: () => void;
  onResult?: (result: MbrResult) => void;
}

function freshProgress(): MbrProgress {
  return {
    schema: SCHEMA,
    level: 1,
    unlocked: 1,
    cleared: 0,
    best: 0,
    coins: 0,
    matches: 0,
    wins: 0,
    hero: "max",
    heroXp: { max: 0, ted: 0, tani: 0 },
    heroUnlocked: { max: true, ted: true, tani: false },
    frags: 0,
  };
}

function loadProgress(): MbrProgress {
  const fresh = freshProgress();
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null") as Partial<MbrProgress> | null;
    if (!raw || raw.schema !== SCHEMA) return fresh;
    const hero = HERO_IDS.includes(raw.hero as HeroId) ? (raw.hero as HeroId) : "max";
    const heroUnlocked: Record<HeroId, boolean> = {
      max: true,
      ted: true,
      tani: Boolean(raw.heroUnlocked?.tani),
    };
    return {
      schema: SCHEMA,
      level: clamp(Math.floor(Number(raw.level) || 1), 1, MAX_CAMPAIGN_LEVEL),
      unlocked: clamp(Math.floor(Number(raw.unlocked) || 1), 1, MAX_CAMPAIGN_LEVEL),
      cleared: clamp(Math.floor(Number(raw.cleared) || 0), 0, MAX_CAMPAIGN_LEVEL),
      best: Math.max(0, Math.floor(Number(raw.best) || 0)),
      coins: Math.max(0, Math.floor(Number(raw.coins) || 0)),
      matches: Math.max(0, Math.floor(Number(raw.matches) || 0)),
      wins: Math.max(0, Math.floor(Number(raw.wins) || 0)),
      hero: heroUnlocked[hero] ? hero : "max",
      heroXp: {
        max: Math.max(0, Math.floor(Number(raw.heroXp?.max) || 0)),
        ted: Math.max(0, Math.floor(Number(raw.heroXp?.ted) || 0)),
        tani: Math.max(0, Math.floor(Number(raw.heroXp?.tani) || 0)),
      },
      heroUnlocked,
      frags: Math.max(0, Math.floor(Number(raw.frags) || 0)),
    };
  } catch {
    return fresh;
  }
}

function saveProgress(progress: MbrProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

export class MiniBattleRoyaleSession {
  levelIndex = 1;
  level: CampaignLevel = levelConfig(1);
  match: MatchState | null = null;
  hero: HeroId = "max";
  phase: "playing" | "over" = "playing";
  lastResult: MbrResult | null = null;

  private progress: MbrProgress;
  private readonly events: MbrSessionEvents;
  private accumulator = 0;
  private cheated = false;
  private practice = false;
  private frozen = false;
  private finished = false;
  private lastHudAt = -1;

  constructor(events: MbrSessionEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.hero = this.progress.hero;
    this.begin(this.progress.level);
  }

  /* ------------------------------- getters ------------------------------- */

  get best(): number {
    return this.progress.best;
  }

  get coins(): number {
    return this.progress.coins;
  }

  get frags(): number {
    return this.progress.frags;
  }

  get matches(): number {
    return this.progress.matches;
  }

  get wins(): number {
    return this.progress.wins;
  }

  get cleared(): number {
    return this.progress.cleared;
  }

  get endless(): boolean {
    return this.levelIndex > CAMPAIGN_TOTAL;
  }

  get cheatedRun(): boolean {
    return this.cheated;
  }

  canNavigate(index: number): boolean {
    return index >= 1 && index <= this.progress.unlocked;
  }

  isHeroUnlocked(id: HeroId): boolean {
    return this.progress.heroUnlocked[id];
  }

  heroMastery(id: HeroId): number {
    return Math.floor((this.progress.heroXp[id] || 0) / 150) + 1;
  }

  /* ------------------------------ campaign ------------------------------- */

  private begin(index: number, practice = false): void {
    const capped = practice
      ? clamp(Math.floor(index) || 1, 1, MAX_CAMPAIGN_LEVEL)
      : clamp(Math.floor(index) || 1, 1, this.progress.unlocked);
    this.levelIndex = capped;
    this.level = levelConfig(capped);
    if (!practice) {
      this.progress.level = capped;
      saveProgress(this.progress);
    }
    this.match = createMatch({
      seed: this.level.seed,
      hero: this.hero,
      playerName: "You",
      zoneScale: this.level.zone,
      lootScale: this.level.loot,
      mods: { botSkill: this.level.skill, botDmg: this.level.dmg, botHp: this.level.hp },
      mission: missionFor(this.level),
    });
    this.phase = "playing";
    this.finished = false;
    this.practice = practice;
    this.cheated = practice;
    this.accumulator = 0;
    this.lastHudAt = -1;
    this.lastResult = null;
  }

  restart(): void {
    this.begin(this.levelIndex);
    this.events.onHud?.();
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.hero = this.progress.hero;
    this.begin(1);
    this.events.onHud?.();
  }

  next(): void {
    this.begin(this.canNavigate(this.levelIndex + 1) ? this.levelIndex + 1 : this.levelIndex);
    this.events.onHud?.();
  }

  previous(): void {
    this.begin(this.canNavigate(this.levelIndex - 1) ? this.levelIndex - 1 : this.levelIndex);
    this.events.onHud?.();
  }

  goTo(index: number): void {
    if (!this.canNavigate(index)) return;
    this.begin(index);
    this.events.onHud?.();
  }

  /** Loads any level for practice; the run never saves progress or rewards. */
  cheatLoad(index: number): void {
    this.begin(index, true);
    this.events.onHud?.();
  }

  setHero(id: HeroId): boolean {
    if (!this.progress.heroUnlocked[id]) return false;
    this.hero = id;
    this.progress.hero = id;
    saveProgress(this.progress);
    this.begin(this.levelIndex);
    this.events.onHud?.();
    return true;
  }

  cycleHero(direction = 1): HeroId {
    const unlocked = HERO_IDS.filter((id) => this.progress.heroUnlocked[id]);
    const at = Math.max(0, unlocked.indexOf(this.hero));
    const next = unlocked[(at + direction + unlocked.length) % unlocked.length] ?? "max";
    this.setHero(next);
    return this.hero;
  }

  unlockCost(id: HeroId): number {
    return HEROES[id].cost ?? 0;
  }

  unlockHero(id: HeroId, pay: "coins" | "frags"): boolean {
    if (this.progress.heroUnlocked[id]) return false;
    const cost = this.unlockCost(id);
    if (pay === "coins") {
      if (cost <= 0 || this.progress.coins < cost) return false;
      this.progress.coins -= cost;
    } else {
      if (this.progress.frags < FRAG_UNLOCK) return false;
      this.progress.frags -= FRAG_UNLOCK;
    }
    this.progress.heroUnlocked[id] = true;
    saveProgress(this.progress);
    return true;
  }

  /* -------------------------------- input -------------------------------- */

  setFrozen(frozen: boolean): void {
    this.frozen = frozen;
  }

  update(dtReal: number, input: InputState): void {
    if (this.frozen || this.phase !== "playing" || !this.match) return;
    const dt = clamp(dtReal, 0, 0.1);
    if (dt <= 0) return;
    this.accumulator += dt;
    let steps = 0;
    while (this.accumulator >= STEP && steps < 8) {
      stepMatch(this.match, STEP, input);
      this.accumulator -= STEP;
      steps += 1;
      if (this.shouldFinish()) break;
    }
    if (steps >= 8) this.accumulator = 0;
    if (this.shouldFinish()) {
      this.finish();
      return;
    }
    const tick = Math.floor(this.match.t * 4);
    if (tick !== this.lastHudAt) {
      this.lastHudAt = tick;
      this.events.onHud?.();
    }
  }

  action(kind: "s1" | "s2" | "ult" | "dodge" | "ph" | "pe"): void {
    const S = this.match;
    if (!S || this.phase !== "playing") return;
    const me = S.players[0];
    if (!me) return;
    if (kind === "s1" || kind === "s2" || kind === "ult") castSkill(S, me, kind);
    else if (kind === "dodge") doDodge(S, me);
    else usePotion(S, me, kind);
  }

  emote(): void {
    const me = this.match?.players[0];
    if (!me || !me.alive) return;
    me.emote = (me.emote + 1) % 4;
    me.emoteT = 2.2;
  }

  surrender(): void {
    const S = this.match;
    const me = S?.players[0];
    if (!S || !me || !me.alive) return;
    eliminate(S, me, null, "surrender");
  }

  applyCheat(kind: CheatKind): void {
    const S = this.match;
    const me = S?.players[0];
    if (!S || !me) return;
    applyCheat(S, me, kind);
    this.cheated = true;
    this.events.onHud?.();
  }

  /** Drains the simulation's render-event queue. */
  takeEvents(): MatchState["events"] {
    const S = this.match;
    if (!S) return [];
    const out = S.events;
    S.events = [];
    return out;
  }

  /* ------------------------------ lifecycle ------------------------------ */

  private shouldFinish(): boolean {
    const S = this.match;
    return Boolean(S && S.over && S.t >= S.endT + 1);
  }

  private missionChecks(place: number, kills: number, time: number): MissionCheck[] {
    const target = this.level;
    return [
      { label: "Peringkat", ok: place <= target.place, value: `#${place}`, target: `≤ #${target.place}` },
      { label: "Eliminasi", ok: kills >= target.kills, value: String(kills), target: `≥ ${target.kills}` },
      { label: "Bertahan", ok: time >= target.survive, value: fmtDuration(time), target: `≥ ${fmtDuration(target.survive)}` },
    ];
  }

  private finish(): void {
    const S = this.match;
    if (!S || this.finished) return;
    this.finished = true;
    this.phase = "over";

    const me = S.players[0];
    const row = S.results?.find((entry) => entry.id === 0);
    const place = row?.place ?? me?.place ?? 12;
    const kills = row?.kills ?? me?.kills ?? 0;
    const botKills = row?.kb ?? me?.kb ?? 0;
    const damage = row?.dmg ?? Math.round(me?.dmg ?? 0);
    const survive = row?.time ?? Math.floor(me && me.alive ? S.t : (me?.deathT ?? S.t));
    const collected = row?.coins ?? me?.coins ?? 0;

    const checks = this.missionChecks(place, kills, survive);
    const pass = checks.every((check) => check.ok);
    const won = place === 1;
    const score = kills * 100 + damage + survive;
    const placeCoins = PLACE_COINS(place);
    const killCoins = (kills - botKills) * 20 + botKills * 12;
    const totalCoins = placeCoins + killCoins + collected;
    const xp = PLACE_XP(place) + (kills - botKills) * 10 + botKills * 6;
    const newBest = !this.cheated && !this.practice && score > this.progress.best;

    if (!this.cheated && !this.practice) {
      if (pass) {
        this.progress.cleared = Math.max(this.progress.cleared, this.levelIndex);
        this.progress.unlocked = Math.min(MAX_CAMPAIGN_LEVEL, Math.max(this.progress.unlocked, this.levelIndex + 1));
        this.progress.level = Math.max(this.progress.level, Math.min(this.progress.unlocked, this.levelIndex + 1));
      }
      this.progress.best = Math.max(this.progress.best, score);
      this.progress.coins += totalCoins;
      this.progress.matches += 1;
      if (won) this.progress.wins += 1;
      this.progress.heroXp[this.hero] += xp;
      if (!this.progress.heroUnlocked.tani) {
        const fragGain = place === 1 ? 3 : place <= 3 ? 2 : place <= 6 ? 1 : 0;
        this.progress.frags += fragGain;
      }
      saveProgress(this.progress);
    }

    const result: MbrResult = {
      level: this.levelIndex,
      name: this.level.name,
      place,
      kills,
      damage,
      survive,
      score,
      coins: this.cheated ? 0 : totalCoins,
      xp: this.cheated ? 0 : xp,
      won,
      pass,
      checks,
      best: newBest,
      cheated: this.cheated,
      endless: this.endless,
      campaignComplete: pass && this.levelIndex >= CAMPAIGN_TOTAL,
      unlockedNext: pass && this.canNavigate(this.levelIndex + 1),
    };
    this.lastResult = result;
    this.events.onHud?.();
    this.events.onResult?.(result);
  }
}

function fmtDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, "0")}`;
}

/** Human-readable stats block shared by the info dialog. */
export interface HeroStats {
  hero: string;
  role: string;
  level: number;
  hp: string;
  weapon: string;
  damageBonus: number;
  cooldownReduction: number;
  exp: string;
  potions: string;
}

export function heroStats(match: MatchState | null): HeroStats | null {
  if (!match) return null;
  const me = match.players[0];
  if (!me) return null;
  const hero = HEROES[me.hero];
  const weapon = WEAPONS[me.wpn];
  return {
    hero: hero.name,
    role: hero.role,
    level: me.lv,
    hp: `${Math.ceil(me.hp)}/${me.mhp}`,
    weapon: `${weapon.n} (dmg ${weapon.dmg}, range ${weapon.range})`,
    damageBonus: Math.round((dmgMult(match, me) - 1) * 100),
    cooldownReduction: Math.round(cdr(me) * 100),
    exp: me.lv >= 15 ? "MAX" : `${Math.floor(me.exp)}/${expNext(me.lv)}`,
    potions: `${me.ph + me.pe}/${POTION_CAP}`,
  };
}

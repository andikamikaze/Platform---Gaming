/*
 * Poker campaign data. Levels 1-100 are the handcrafted table scenarios from
 * Gaming/poker.js (the legacy LEVELS table, extracted verbatim). Level 101+
 * is the legacy endless generator, driven by a seeded RNG so it is
 * deterministic for a given index.
 */
import { staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign, LevelEnvelope } from "../../engine/levels/types";
import {
  AI_POOL,
  AI_STYLES,
  createSeededRandom,
  type PokerLevelData,
  type RivalSpec,
} from "./logic";

export const CAMPAIGN_LEVELS = 100;

const r = (name: string, color: string, styleId: string, chips: number): RivalSpec => ({
  name,
  color,
  styleId,
  chips,
});

/** The 100 legacy scenarios, in their original order. */
const LEGACY_TABLES: readonly Omit<PokerLevelData, "objective">[] = [
  { sb: 10, bb: 20, playerChips: 1400, rivals: [r("Amber", "#db2777", "station", 900)] },
  { sb: 10, bb: 20, playerChips: 1400, rivals: [r("Cole", "#059669", "rock", 1000)] },
  { sb: 10, bb: 20, playerChips: 1500, rivals: [r("Daisy", "#d97706", "station", 1100)] },
  { sb: 10, bb: 20, playerChips: 1500, rivals: [r("Rex", "#0891b2", "shark", 1200)] },
  { sb: 15, bb: 30, playerChips: 1800, rivals: [r("Nova", "#7c3aed", "rock", 1500)] },
  { sb: 15, bb: 30, playerChips: 1800, rivals: [r("Amber", "#db2777", "shark", 1600)] },
  { sb: 15, bb: 30, playerChips: 1900, rivals: [r("Cole", "#059669", "station", 1700)] },
  { sb: 20, bb: 40, playerChips: 2200, rivals: [r("Daisy", "#d97706", "shark", 1900)] },
  { sb: 20, bb: 40, playerChips: 2200, rivals: [r("Rex", "#0891b2", "rock", 2000)] },
  { sb: 20, bb: 40, playerChips: 2400, rivals: [r("Nova", "#7c3aed", "maniac", 2100)] },
  { sb: 20, bb: 40, playerChips: 2400, rivals: [r("Amber", "#db2777", "rock", 2200)] },
  { sb: 25, bb: 50, playerChips: 2800, rivals: [r("Cole", "#059669", "shark", 2500)] },
  { sb: 25, bb: 50, playerChips: 2800, rivals: [r("Daisy", "#d97706", "maniac", 2600)] },
  { sb: 25, bb: 50, playerChips: 3000, rivals: [r("Rex", "#0891b2", "station", 2700)] },
  { sb: 30, bb: 60, playerChips: 3300, rivals: [r("Nova", "#7c3aed", "shark", 3000)] },
  { sb: 30, bb: 60, playerChips: 3300, rivals: [r("Amber", "#db2777", "maniac", 3100)] },
  { sb: 30, bb: 60, playerChips: 3400, rivals: [r("Cole", "#059669", "rock", 3200)] },
  { sb: 35, bb: 70, playerChips: 3800, rivals: [r("Daisy", "#d97706", "shark", 3500)] },
  { sb: 35, bb: 70, playerChips: 3900, rivals: [r("Rex", "#0891b2", "maniac", 3600)] },
  { sb: 40, bb: 80, playerChips: 4200, rivals: [r("Nova", "#7c3aed", "rock", 4000)] },
  { sb: 20, bb: 40, playerChips: 2600, rivals: [r("Amber", "#db2777", "station", 1800), r("Cole", "#059669", "rock", 1700)] },
  { sb: 20, bb: 40, playerChips: 2600, rivals: [r("Daisy", "#d97706", "shark", 1900), r("Rex", "#0891b2", "station", 1800)] },
  { sb: 25, bb: 50, playerChips: 3000, rivals: [r("Nova", "#7c3aed", "rock", 2200), r("Amber", "#db2777", "shark", 2100)] },
  { sb: 25, bb: 50, playerChips: 3000, rivals: [r("Cole", "#059669", "maniac", 2300), r("Daisy", "#d97706", "station", 2200)] },
  { sb: 30, bb: 60, playerChips: 3400, rivals: [r("Rex", "#0891b2", "shark", 2600), r("Nova", "#7c3aed", "rock", 2500)] },
  { sb: 30, bb: 60, playerChips: 3400, rivals: [r("Amber", "#db2777", "maniac", 2700), r("Cole", "#059669", "shark", 2600)] },
  { sb: 30, bb: 60, playerChips: 3600, rivals: [r("Daisy", "#d97706", "rock", 2800), r("Rex", "#0891b2", "station", 2700)] },
  { sb: 35, bb: 70, playerChips: 4000, rivals: [r("Nova", "#7c3aed", "shark", 3100), r("Amber", "#db2777", "maniac", 3000)] },
  { sb: 35, bb: 70, playerChips: 4000, rivals: [r("Cole", "#059669", "station", 3200), r("Daisy", "#d97706", "rock", 3100)] },
  { sb: 40, bb: 80, playerChips: 4400, rivals: [r("Rex", "#0891b2", "maniac", 3500), r("Nova", "#7c3aed", "shark", 3400)] },
  { sb: 40, bb: 80, playerChips: 4400, rivals: [r("Amber", "#db2777", "rock", 3600), r("Cole", "#059669", "station", 3500)] },
  { sb: 40, bb: 80, playerChips: 4600, rivals: [r("Daisy", "#d97706", "shark", 3700), r("Rex", "#0891b2", "maniac", 3600)] },
  { sb: 45, bb: 90, playerChips: 5000, rivals: [r("Nova", "#7c3aed", "station", 4000), r("Amber", "#db2777", "rock", 3900)] },
  { sb: 45, bb: 90, playerChips: 5000, rivals: [r("Cole", "#059669", "maniac", 4100), r("Daisy", "#d97706", "shark", 4000)] },
  { sb: 50, bb: 100, playerChips: 5400, rivals: [r("Rex", "#0891b2", "rock", 4400), r("Nova", "#7c3aed", "maniac", 4300)] },
  { sb: 30, bb: 60, playerChips: 3600, rivals: [r("Amber", "#db2777", "shark", 2800), r("Cole", "#059669", "rock", 2700)] },
  { sb: 35, bb: 70, playerChips: 4000, rivals: [r("Daisy", "#d97706", "maniac", 3200), r("Rex", "#0891b2", "station", 3100)] },
  { sb: 40, bb: 80, playerChips: 4400, rivals: [r("Nova", "#7c3aed", "shark", 3600), r("Amber", "#db2777", "rock", 3500)] },
  { sb: 45, bb: 90, playerChips: 4800, rivals: [r("Cole", "#059669", "maniac", 3900), r("Daisy", "#d97706", "shark", 3800)] },
  { sb: 50, bb: 100, playerChips: 5400, rivals: [r("Rex", "#0891b2", "station", 4400), r("Nova", "#7c3aed", "rock", 4300)] },
  { sb: 50, bb: 100, playerChips: 5600, rivals: [r("Amber", "#db2777", "maniac", 4600), r("Cole", "#059669", "shark", 4500)] },
  { sb: 55, bb: 110, playerChips: 6000, rivals: [r("Daisy", "#d97706", "rock", 5000), r("Rex", "#0891b2", "maniac", 4900)] },
  { sb: 55, bb: 110, playerChips: 6200, rivals: [r("Nova", "#7c3aed", "shark", 5200), r("Amber", "#db2777", "station", 5100)] },
  { sb: 60, bb: 120, playerChips: 6600, rivals: [r("Cole", "#059669", "rock", 5600), r("Daisy", "#d97706", "maniac", 5500)] },
  { sb: 60, bb: 120, playerChips: 6800, rivals: [r("Rex", "#0891b2", "shark", 5800), r("Nova", "#7c3aed", "rock", 5700)] },
  { sb: 65, bb: 130, playerChips: 7200, rivals: [r("Amber", "#db2777", "station", 6200), r("Cole", "#059669", "maniac", 6100)] },
  { sb: 65, bb: 130, playerChips: 7400, rivals: [r("Daisy", "#d97706", "shark", 6400), r("Rex", "#0891b2", "rock", 6300)] },
  { sb: 70, bb: 140, playerChips: 7800, rivals: [r("Nova", "#7c3aed", "maniac", 6800), r("Amber", "#db2777", "shark", 6700)] },
  { sb: 70, bb: 140, playerChips: 8000, rivals: [r("Cole", "#059669", "station", 7000), r("Daisy", "#d97706", "rock", 6900)] },
  { sb: 75, bb: 150, playerChips: 8400, rivals: [r("Rex", "#0891b2", "maniac", 7400), r("Nova", "#7c3aed", "shark", 7300)] },
  { sb: 40, bb: 80, playerChips: 5000, rivals: [r("Amber", "#db2777", "rock", 3200), r("Cole", "#059669", "station", 3100), r("Daisy", "#d97706", "shark", 3000)] },
  { sb: 40, bb: 80, playerChips: 5000, rivals: [r("Rex", "#0891b2", "maniac", 3300), r("Nova", "#7c3aed", "rock", 3200), r("Amber", "#db2777", "station", 3100)] },
  { sb: 45, bb: 90, playerChips: 5400, rivals: [r("Cole", "#059669", "shark", 3600), r("Daisy", "#d97706", "maniac", 3500), r("Rex", "#0891b2", "rock", 3400)] },
  { sb: 45, bb: 90, playerChips: 5600, rivals: [r("Nova", "#7c3aed", "station", 3800), r("Amber", "#db2777", "shark", 3700), r("Cole", "#059669", "maniac", 3600)] },
  { sb: 50, bb: 100, playerChips: 6000, rivals: [r("Daisy", "#d97706", "rock", 4200), r("Rex", "#0891b2", "shark", 4100), r("Nova", "#7c3aed", "station", 4000)] },
  { sb: 50, bb: 100, playerChips: 6200, rivals: [r("Amber", "#db2777", "maniac", 4400), r("Cole", "#059669", "rock", 4300), r("Daisy", "#d97706", "shark", 4200)] },
  { sb: 55, bb: 110, playerChips: 6600, rivals: [r("Rex", "#0891b2", "station", 4800), r("Nova", "#7c3aed", "maniac", 4700), r("Amber", "#db2777", "rock", 4600)] },
  { sb: 55, bb: 110, playerChips: 6800, rivals: [r("Cole", "#059669", "shark", 5000), r("Daisy", "#d97706", "station", 4900), r("Rex", "#0891b2", "maniac", 4800)] },
  { sb: 60, bb: 120, playerChips: 7200, rivals: [r("Nova", "#7c3aed", "rock", 5400), r("Amber", "#db2777", "shark", 5300), r("Cole", "#059669", "station", 5200)] },
  { sb: 60, bb: 120, playerChips: 7400, rivals: [r("Daisy", "#d97706", "maniac", 5600), r("Rex", "#0891b2", "rock", 5500), r("Nova", "#7c3aed", "shark", 5400)] },
  { sb: 65, bb: 130, playerChips: 7800, rivals: [r("Amber", "#db2777", "station", 6000), r("Cole", "#059669", "maniac", 5900), r("Daisy", "#d97706", "rock", 5800)] },
  { sb: 65, bb: 130, playerChips: 8000, rivals: [r("Rex", "#0891b2", "shark", 6200), r("Nova", "#7c3aed", "station", 6100), r("Amber", "#db2777", "maniac", 6000)] },
  { sb: 70, bb: 140, playerChips: 8400, rivals: [r("Cole", "#059669", "rock", 6600), r("Daisy", "#d97706", "shark", 6500), r("Rex", "#0891b2", "station", 6400)] },
  { sb: 70, bb: 140, playerChips: 8600, rivals: [r("Nova", "#7c3aed", "maniac", 6800), r("Amber", "#db2777", "rock", 6700), r("Cole", "#059669", "shark", 6600)] },
  { sb: 75, bb: 150, playerChips: 9000, rivals: [r("Daisy", "#d97706", "station", 7200), r("Rex", "#0891b2", "maniac", 7100), r("Nova", "#7c3aed", "rock", 7000)] },
  { sb: 50, bb: 100, playerChips: 6400, rivals: [r("Amber", "#db2777", "shark", 4600), r("Cole", "#059669", "maniac", 4500), r("Daisy", "#d97706", "rock", 4400)] },
  { sb: 55, bb: 110, playerChips: 6800, rivals: [r("Rex", "#0891b2", "station", 5000), r("Nova", "#7c3aed", "shark", 4900), r("Amber", "#db2777", "maniac", 4800)] },
  { sb: 60, bb: 120, playerChips: 7200, rivals: [r("Cole", "#059669", "rock", 5400), r("Daisy", "#d97706", "station", 5300), r("Rex", "#0891b2", "shark", 5200)] },
  { sb: 60, bb: 120, playerChips: 7400, rivals: [r("Nova", "#7c3aed", "maniac", 5600), r("Amber", "#db2777", "rock", 5500), r("Cole", "#059669", "station", 5400)] },
  { sb: 65, bb: 130, playerChips: 7800, rivals: [r("Daisy", "#d97706", "shark", 6000), r("Rex", "#0891b2", "maniac", 5900), r("Nova", "#7c3aed", "rock", 5800)] },
  { sb: 65, bb: 130, playerChips: 8000, rivals: [r("Amber", "#db2777", "station", 6200), r("Cole", "#059669", "shark", 6100), r("Daisy", "#d97706", "maniac", 6000)] },
  { sb: 70, bb: 140, playerChips: 8400, rivals: [r("Rex", "#0891b2", "rock", 6600), r("Nova", "#7c3aed", "station", 6500), r("Amber", "#db2777", "shark", 6400)] },
  { sb: 70, bb: 140, playerChips: 8600, rivals: [r("Cole", "#059669", "maniac", 6800), r("Daisy", "#d97706", "rock", 6700), r("Rex", "#0891b2", "station", 6600)] },
  { sb: 75, bb: 150, playerChips: 9000, rivals: [r("Nova", "#7c3aed", "shark", 7200), r("Amber", "#db2777", "maniac", 7100), r("Cole", "#059669", "rock", 7000)] },
  { sb: 75, bb: 150, playerChips: 9200, rivals: [r("Daisy", "#d97706", "station", 7400), r("Rex", "#0891b2", "shark", 7300), r("Nova", "#7c3aed", "maniac", 7200)] },
  { sb: 80, bb: 160, playerChips: 9600, rivals: [r("Amber", "#db2777", "rock", 7800), r("Cole", "#059669", "station", 7700), r("Daisy", "#d97706", "shark", 7600)] },
  { sb: 80, bb: 160, playerChips: 9800, rivals: [r("Rex", "#0891b2", "maniac", 8000), r("Nova", "#7c3aed", "rock", 7900), r("Amber", "#db2777", "station", 7800)] },
  { sb: 80, bb: 160, playerChips: 10000, rivals: [r("Cole", "#059669", "shark", 8200), r("Daisy", "#d97706", "maniac", 8100), r("Rex", "#0891b2", "rock", 8000)] },
  { sb: 85, bb: 170, playerChips: 10400, rivals: [r("Nova", "#7c3aed", "station", 8600), r("Amber", "#db2777", "shark", 8500), r("Cole", "#059669", "maniac", 8400)] },
  { sb: 85, bb: 170, playerChips: 10600, rivals: [r("Daisy", "#d97706", "rock", 8800), r("Rex", "#0891b2", "station", 8700), r("Nova", "#7c3aed", "shark", 8600)] },
  { sb: 90, bb: 180, playerChips: 11000, rivals: [r("Amber", "#db2777", "maniac", 9200), r("Cole", "#059669", "rock", 9100), r("Daisy", "#d97706", "station", 9000)] },
  { sb: 90, bb: 180, playerChips: 11200, rivals: [r("Rex", "#0891b2", "shark", 9400), r("Nova", "#7c3aed", "maniac", 9300), r("Amber", "#db2777", "rock", 9200)] },
  { sb: 90, bb: 180, playerChips: 11400, rivals: [r("Cole", "#059669", "station", 9600), r("Daisy", "#d97706", "shark", 9500), r("Rex", "#0891b2", "maniac", 9400)] },
  { sb: 95, bb: 190, playerChips: 11800, rivals: [r("Nova", "#7c3aed", "rock", 10000), r("Amber", "#db2777", "station", 9900), r("Cole", "#059669", "shark", 9800)] },
  { sb: 95, bb: 190, playerChips: 12000, rivals: [r("Daisy", "#d97706", "maniac", 10200), r("Rex", "#0891b2", "rock", 10100), r("Nova", "#7c3aed", "station", 10000)] },
  { sb: 100, bb: 200, playerChips: 12400, rivals: [r("Amber", "#db2777", "shark", 10600), r("Cole", "#059669", "maniac", 10500), r("Daisy", "#d97706", "rock", 10400)] },
  { sb: 100, bb: 200, playerChips: 12600, rivals: [r("Rex", "#0891b2", "station", 10800), r("Nova", "#7c3aed", "shark", 10700), r("Amber", "#db2777", "maniac", 10600)] },
  { sb: 100, bb: 200, playerChips: 12800, rivals: [r("Cole", "#059669", "rock", 11000), r("Daisy", "#d97706", "station", 10900), r("Rex", "#0891b2", "shark", 10800)] },
  { sb: 105, bb: 210, playerChips: 13200, rivals: [r("Nova", "#7c3aed", "maniac", 11400), r("Amber", "#db2777", "rock", 11300), r("Cole", "#059669", "station", 11200)] },
  { sb: 105, bb: 210, playerChips: 13400, rivals: [r("Daisy", "#d97706", "shark", 11600), r("Rex", "#0891b2", "maniac", 11500), r("Nova", "#7c3aed", "rock", 11400)] },
  { sb: 110, bb: 220, playerChips: 13800, rivals: [r("Amber", "#db2777", "station", 12000), r("Cole", "#059669", "shark", 11900), r("Daisy", "#d97706", "maniac", 11800)] },
  { sb: 110, bb: 220, playerChips: 14000, rivals: [r("Rex", "#0891b2", "rock", 12200), r("Nova", "#7c3aed", "station", 12100), r("Amber", "#db2777", "shark", 12000)] },
  { sb: 115, bb: 230, playerChips: 14400, rivals: [r("Cole", "#059669", "maniac", 12600), r("Daisy", "#d97706", "rock", 12500), r("Rex", "#0891b2", "station", 12400)] },
  { sb: 115, bb: 230, playerChips: 14600, rivals: [r("Nova", "#7c3aed", "shark", 12800), r("Amber", "#db2777", "maniac", 12700), r("Cole", "#059669", "rock", 12600)] },
  { sb: 120, bb: 240, playerChips: 15000, rivals: [r("Daisy", "#d97706", "station", 13200), r("Rex", "#0891b2", "shark", 13100), r("Nova", "#7c3aed", "maniac", 13000)] },
  { sb: 120, bb: 240, playerChips: 15200, rivals: [r("Amber", "#db2777", "rock", 13600), r("Cole", "#059669", "station", 13500), r("Daisy", "#d97706", "shark", 13400)] },
  { sb: 125, bb: 250, playerChips: 15600, rivals: [r("Rex", "#0891b2", "maniac", 14000), r("Nova", "#7c3aed", "rock", 13900), r("Amber", "#db2777", "station", 13800)] },
  { sb: 125, bb: 250, playerChips: 15800, rivals: [r("Cole", "#059669", "shark", 14200), r("Daisy", "#d97706", "maniac", 14100), r("Rex", "#0891b2", "rock", 14000)] },
  { sb: 130, bb: 260, playerChips: 16200, rivals: [r("Nova", "#7c3aed", "station", 14600), r("Amber", "#db2777", "shark", 14500), r("Cole", "#059669", "maniac", 14400)] },
  { sb: 130, bb: 260, playerChips: 16600, rivals: [r("Daisy", "#d97706", "maniac", 15000), r("Rex", "#0891b2", "shark", 14900), r("Nova", "#7c3aed", "rock", 14800)] },
];

const OBJECTIVE = "Bust all rivals";

export const POKER_LEVELS: readonly PokerLevelData[] = LEGACY_TABLES.map((table) => ({
  ...table,
  objective: OBJECTIVE,
  rivals: table.rivals.map((rival) => ({ ...rival })),
}));

/** Difficulty curve for the audit/level list; rival count and blinds do the real ramp. */
export function difficultyFor(index: number): number {
  const rivals = index >= 51 ? 3 : index >= 20 ? 2 : 1;
  return Math.min(10, Math.max(1, Math.round(index / 10) + rivals - 1));
}

/** Seed per index: stable across runs and sessions. */
export function endlessSeed(index: number): number {
  return (Math.imul(index, 2654435761) ^ 0x9e3779b9) >>> 0;
}

/**
 * Endless 101+ (legacy genEndlessLevel): fair scenarios where your stack is
 * at least 50 BB and never smaller than a rival's. `carry` is your stack from
 * the previous level; the campaign generator always calls it with 0.
 */
export function generateEndlessLevel(index: number, carry = 0): LevelEnvelope<PokerLevelData> {
  const rng = createSeededRandom(endlessSeed(index));
  const tier = Math.max(0, index - CAMPAIGN_LEVELS - 1);
  const bb = Math.min(500, 160 + tier * 10);
  const sb = Math.floor(bb / 2);
  const floor = bb * 50;
  const playerChips = Math.max(floor, Math.ceil(carry / 10) * 10);
  const count = 2 + (tier % 2);
  const pool = AI_POOL.slice();
  const rivals: RivalSpec[] = [];
  for (let i = 0; i < count; i += 1) {
    const meta = pool.splice(Math.floor(rng() * pool.length), 1)[0] ?? AI_POOL[0]!;
    const style = AI_STYLES[Math.floor(rng() * AI_STYLES.length)] ?? AI_STYLES[0]!;
    const chips = Math.min(bb * (34 + Math.floor(rng() * 25)), playerChips);
    rivals.push({ name: meta.name, color: meta.color, styleId: style.id, chips });
  }
  return {
    id: `poker-${index}`,
    index,
    difficulty: difficultyFor(index),
    data: { sb, bb, playerChips, objective: OBJECTIVE, rivals },
  };
}

export const POKER_CAMPAIGN: LevelCampaign<PokerLevelData> = {
  gameId: "poker",
  levels: staticLevels("poker", POKER_LEVELS, { difficulty: difficultyFor }),
  generate: (index) => generateEndlessLevel(index, 0),
};

/** Level for gameplay: static 1-100, seeded endless 101+ (with stack carry). */
export function levelConfig(index: number, carry = 0): LevelEnvelope<PokerLevelData> {
  const safe = Math.max(1, Math.floor(index) || 1);
  if (safe <= CAMPAIGN_LEVELS) {
    const level = POKER_CAMPAIGN.levels[safe - 1];
    if (level) return level;
  }
  return generateEndlessLevel(safe, carry);
}

export function levelLabel(index: number): string {
  return index <= CAMPAIGN_LEVELS ? `${index}/${CAMPAIGN_LEVELS}` : `E${index - CAMPAIGN_LEVELS}`;
}

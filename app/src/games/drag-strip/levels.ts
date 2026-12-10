/*
 * Campaign data for drag-strip. Levels 1-100 are the legacy handcrafted
 * entries from Gaming/drag-strip.js (L(...) table, verbatim); 101+ is the
 * legacy deterministic endless generator (seeded mulberry32, never
 * Math.random()).
 */
import { defineCampaign, getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import {
  type DragLevelData,
  type ObstacleId,
  type TrackId,
  type VehicleId,
  type WeatherId,
  OBSTACLE_IDS,
  TRACK_IDS,
  WEATHER_IDS,
  mulberry32,
} from "./logic";

export const CAMPAIGN_LEVELS = 100;

/** [id, name, track, opponent, targetEt, weather, obstacle] - legacy L(...). */
type LegacyRow = readonly [
  id: number,
  name: string,
  track: TrackId,
  opponent: VehicleId,
  targetEt: number,
  weather: WeatherId,
  obstacle: ObstacleId,
];

/* Ported verbatim from the 100 handcrafted levels in Gaming/drag-strip.js. */
const LEGACY_ROWS: readonly LegacyRow[] = [
  [1, "Pemanasan", "city", "roadster", 10.2, "clear", "none"],
  [2, "Start Bersih", "city", "roadster", 10.1, "clear", "none"],
  [3, "Gas Pertama", "city", "sedan", 10.0, "clear", "none"],
  [4, "Belok Angin", "coastal", "sedan", 9.95, "clear", "cross"],
  [5, "Senja Santai", "city", "sedan", 9.9, "dusk", "none"],
  [6, "Hatch Muda", "city", "hatch", 9.92, "clear", "none"],
  [7, "Jalur Licin", "city", "hatch", 9.95, "rain", "oil"],
  [8, "Pantai Pagi", "coastal", "sedan", 9.88, "clear", "none"],
  [9, "Roadster Balik", "desert", "roadster", 9.85, "hot", "none"],
  [10, "Tes Waktu", "airport", "hatch", 9.85, "clear", "none"],
  [11, "Langkah Naik", "city", "sedan", 9.8, "clear", "none"],
  [12, "Angin Pantai", "coastal", "hatch", 9.82, "clear", "cross"],
  [13, "Senja Kota", "city", "muscle", 9.9, "dusk", "none"],
  [14, "Gurun Panas", "desert", "sedan", 9.78, "hot", "none"],
  [15, "Hujan Ringan", "city", "hatch", 9.85, "rain", "none"],
  [16, "Runway 1", "airport", "sedan", 9.75, "clear", "none"],
  [17, "Malam Neon", "neon", "hatch", 9.8, "night", "none"],
  [18, "Muscle Datang", "city", "muscle", 9.85, "clear", "none"],
  [19, "Bergelombang", "mountain", "sedan", 9.82, "clear", "bump"],
  [20, "Target Ketat", "airport", "hatch", 9.72, "clear", "none"],
  [21, "EV Challenge", "city", "ev", 9.78, "clear", "none"],
  [22, "Pantai Licin", "coastal", "sedan", 9.8, "rain", "oil"],
  [23, "Senja Gurun", "desert", "muscle", 9.82, "dusk", "none"],
  [24, "Lalu Lintas", "city", "hatch", 9.76, "clear", "traffic"],
  [25, "Night Sprint", "neon", "ev", 9.75, "night", "none"],
  [26, "Pegunungan", "mountain", "muscle", 9.8, "fog", "bump"],
  [27, "Runway 2", "airport", "ev", 9.72, "clear", "none"],
  [28, "Badai Ringan", "coastal", "hatch", 9.78, "storm", "cross"],
  [29, "Hot Rod", "desert", "muscle", 9.74, "hot", "none"],
  [30, "Cek Presisi", "city", "sedan", 9.68, "clear", "none"],
  [31, "Turbo Rival", "city", "hatch", 9.66, "clear", "none"],
  [32, "Malam Hujan", "neon", "muscle", 9.75, "rain", "oil"],
  [33, "Angin Kencang", "coastal", "ev", 9.7, "clear", "cross"],
  [34, "Bandara Malam", "airport", "muscle", 9.72, "night", "none"],
  [35, "Gurun Licin", "desert", "hatch", 9.7, "hot", "oil"],
  [36, "Tanjakan Palsu", "mountain", "ev", 9.68, "fog", "bump"],
  [37, "Dragster Intip", "city", "dragster", 9.8, "clear", "none"],
  [38, "Neon Rush", "neon", "hatch", 9.64, "night", "traffic"],
  [39, "Senja Basah", "city", "sedan", 9.68, "dusk", "oil"],
  [40, "Target Pro", "airport", "muscle", 9.66, "clear", "none"],
  [41, "Muscle Night", "neon", "muscle", 9.65, "night", "none"],
  [42, "Coastal Storm", "coastal", "ev", 9.7, "storm", "cross"],
  [43, "Desert Drag", "desert", "dragster", 9.72, "hot", "none"],
  [44, "City Bumps", "city", "hatch", 9.62, "clear", "bump"],
  [45, "Fog Run", "mountain", "sedan", 9.66, "fog", "none"],
  [46, "Runway Turbo", "airport", "hatch", 9.6, "clear", "none"],
  [47, "Rain Master", "city", "ev", 9.66, "rain", "oil"],
  [48, "Neon Muscle", "neon", "muscle", 9.62, "night", "traffic"],
  [49, "Hot Pursuit", "desert", "ev", 9.6, "hot", "cross"],
  [50, "Setengah Jalan", "airport", "dragster", 9.65, "clear", "none"],
  [51, "Dragster Lesson", "city", "dragster", 9.62, "clear", "none"],
  [52, "Storm Coast", "coastal", "muscle", 9.64, "storm", "cross"],
  [53, "Night Oil", "neon", "hatch", 9.6, "rain", "oil"],
  [54, "Mountain Air", "mountain", "ev", 9.58, "fog", "bump"],
  [55, "Desert Heat", "desert", "muscle", 9.58, "hot", "none"],
  [56, "Airport Rush", "airport", "dragster", 9.6, "clear", "none"],
  [57, "City Traffic", "city", "ev", 9.56, "clear", "traffic"],
  [58, "Dusk Drift", "coastal", "muscle", 9.58, "dusk", "cross"],
  [59, "Neon Storm", "neon", "dragster", 9.62, "storm", "none"],
  [60, "Pro Target", "airport", "ev", 9.54, "clear", "none"],
  [61, "Dragster City", "city", "dragster", 9.58, "clear", "none"],
  [62, "Wet Runway", "airport", "muscle", 9.58, "rain", "oil"],
  [63, "Fog Mountain", "mountain", "dragster", 9.6, "fog", "bump"],
  [64, "Hot Neon", "neon", "ev", 9.52, "hot", "none"],
  [65, "Coastal Bump", "coastal", "hatch", 9.54, "clear", "bump"],
  [66, "Desert Storm", "desert", "dragster", 9.58, "storm", "cross"],
  [67, "Night Traffic", "city", "muscle", 9.54, "night", "traffic"],
  [68, "Precision EV", "airport", "ev", 9.5, "clear", "none"],
  [69, "Rain Muscle", "neon", "muscle", 9.56, "rain", "oil"],
  [70, "Elite Target", "airport", "dragster", 9.55, "clear", "none"],
  [71, "Dragster Heat", "desert", "dragster", 9.54, "hot", "none"],
  [72, "Storm Runway", "airport", "ev", 9.52, "storm", "cross"],
  [73, "Mountain Night", "mountain", "muscle", 9.54, "night", "bump"],
  [74, "Neon Precision", "neon", "dragster", 9.54, "night", "none"],
  [75, "City Oil", "city", "ev", 9.5, "rain", "oil"],
  [76, "Coastal Elite", "coastal", "dragster", 9.52, "clear", "cross"],
  [77, "Fog Drag", "mountain", "dragster", 9.55, "fog", "bump"],
  [78, "Hot Hatch", "desert", "hatch", 9.48, "hot", "none"],
  [79, "Traffic Night", "city", "muscle", 9.5, "night", "traffic"],
  [80, "Master Run", "airport", "dragster", 9.5, "clear", "none"],
  [81, "Storm Master", "coastal", "dragster", 9.52, "storm", "cross"],
  [82, "Neon Oil", "neon", "ev", 9.48, "rain", "oil"],
  [83, "Desert Elite", "desert", "dragster", 9.5, "hot", "none"],
  [84, "Mountain Storm", "mountain", "muscle", 9.52, "storm", "bump"],
  [85, "Airport Night", "airport", "dragster", 9.48, "night", "none"],
  [86, "City Crosswind", "city", "ev", 9.46, "clear", "cross"],
  [87, "Bumpy Heat", "desert", "muscle", 9.48, "hot", "bump"],
  [88, "Neon Dragster", "neon", "dragster", 9.48, "night", "traffic"],
  [89, "Rain Elite", "coastal", "ev", 9.48, "rain", "oil"],
  [90, "Penultimate Prep", "airport", "dragster", 9.46, "clear", "none"],
  [91, "Finale 1", "city", "dragster", 9.46, "night", "none"],
  [92, "Finale 2", "desert", "dragster", 9.45, "hot", "cross"],
  [93, "Finale 3", "coastal", "dragster", 9.45, "storm", "cross"],
  [94, "Finale 4", "mountain", "dragster", 9.46, "fog", "bump"],
  [95, "Finale 5", "neon", "dragster", 9.44, "night", "traffic"],
  [96, "Finale 6", "airport", "dragster", 9.44, "clear", "none"],
  [97, "Finale 7", "city", "ev", 9.42, "rain", "oil"],
  [98, "Finale 8", "desert", "dragster", 9.43, "storm", "cross"],
  [99, "Finale 9", "neon", "dragster", 9.42, "night", "traffic"],
  [100, "Grand Finale", "airport", "dragster", 9.4, "clear", "none"],
];

function legacyLevel([id, name, track, opponent, targetEt, weather, obstacle]: LegacyRow): DragLevelData {
  return { id, name, track, opponent: { vehicle: opponent }, targetEt, weather, obstacle };
}

export const LEGACY_LEVELS: readonly DragLevelData[] = LEGACY_ROWS.map(legacyLevel);

const ENDLESS_OPPONENTS: readonly VehicleId[] = ["hatch", "muscle", "ev", "dragster", "sedan"];

/**
 * Legacy generateLevel: same RNG call order and curves, so endless levels
 * match the old drag strip exactly.
 */
export function generateEndless(index: number): DragLevelData {
  const id = Math.max(CAMPAIGN_LEVELS + 1, Math.floor(index));
  const random = mulberry32(id * 1103515245 + 12345);
  const track = TRACK_IDS[(random() * TRACK_IDS.length) | 0] ?? "city";
  const weather = WEATHER_IDS[(random() * WEATHER_IDS.length) | 0] ?? "clear";
  const obstacleRoll = random();
  const obstacle =
    obstacleRoll < 0.35
      ? "none"
      : (OBSTACLE_IDS[1 + ((random() * (OBSTACLE_IDS.length - 1)) | 0)] ?? "cross");
  const opponent = ENDLESS_OPPONENTS[(random() * ENDLESS_OPPONENTS.length) | 0] ?? "sedan";
  const extra = Math.min(80, id - CAMPAIGN_LEVELS);
  const targetEt = Math.max(8.9, 9.45 - extra * 0.004 - random() * 0.08);
  const skill = Math.min(0.98, 0.72 + extra * 0.002 + random() * 0.08);
  return {
    id,
    name: `Endless ${id}`,
    track,
    opponent: { vehicle: opponent, skill },
    targetEt: Math.round(targetEt * 100) / 100,
    weather,
    obstacle,
    endless: true,
  };
}

export const dragStripCampaign: LevelCampaign<DragLevelData> = defineCampaign({
  gameId: "drag-strip",
  levels: staticLevels("drag-strip", LEGACY_LEVELS, {
    difficulty: (index) => Math.min(10, 1 + Math.floor((index - 1) / 10)),
  }),
  generate(index) {
    return {
      id: `drag-strip-${String(index).padStart(3, "0")}`,
      index,
      difficulty: Math.min(10, 1 + Math.floor((index - 1) / 10)),
      data: generateEndless(index),
    };
  },
});

export function levelConfig(index: number): DragLevelData {
  return getLevel(dragStripCampaign, index).data;
}

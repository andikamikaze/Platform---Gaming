/*
 * Campaign data for rally-racer. Levels 1-100 are the legacy handcrafted
 * stage table from Gaming/rally-racer.js (verbatim); 101+ is the legacy
 * deterministic endless-stage generator (seeded by level number, never
 * Math.random()).
 */
import { defineCampaign, getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import {
  CAMPAIGN_LEVELS,
  RALLY_STYLES,
  RALLY_THEMES,
  type RallyLevelData,
  type RallyStyle,
  type RallyTheme,
  type SurfaceMode,
} from "./logic";

export { CAMPAIGN_LEVELS };

/* Ported verbatim from Gaming/rally-racer.js (100 handcrafted stages). */
const LEGACY_STAGE_TABLE: readonly RallyLevelData[] = [
  { id: 1, name: "Debut Aspal", seed: "RR-001", surface: "asphalt", laps: 1, pace: 1.55, rivals: 0, skill: 0.5, damage: false, notes: false },
  { id: 2, name: "Tikungan Pertama", seed: "RR-002", surface: "asphalt", laps: 1, pace: 1.54, rivals: 0, skill: 0.51, damage: false, notes: false },
  { id: 3, name: "Gas Awal", seed: "RR-003", surface: "asphalt", laps: 1, pace: 1.53, rivals: 0, skill: 0.52, damage: false, notes: false },
  { id: 4, name: "Garis Lurus", seed: "RR-004", surface: "asphalt", laps: 1, pace: 1.53, rivals: 0, skill: 0.53, damage: false, notes: false },
  { id: 5, name: "Rem Halus", seed: "RR-005", surface: "asphalt", laps: 1, pace: 1.52, rivals: 0, skill: 0.54, damage: false, notes: false },
  { id: 6, name: "Slalom Ringan", seed: "RR-006", surface: "asphalt", laps: 1, pace: 1.51, rivals: 0, skill: 0.55, damage: false, notes: false },
  { id: 7, name: "Ritme Cepat", seed: "RR-007", surface: "asphalt", laps: 1, pace: 1.51, rivals: 0, skill: 0.56, damage: false, notes: false },
  { id: 8, name: "Titik Apex", seed: "RR-008", surface: "asphalt", laps: 1, pace: 1.5, rivals: 0, skill: 0.57, damage: false, notes: false },
  { id: 9, name: "Sprint Pendek", seed: "RR-009", surface: "asphalt", laps: 1, pace: 1.49, rivals: 1, skill: 0.58, damage: false, notes: false },
  { id: 10, name: "Rookie Cup", seed: "RR-010", surface: "asphalt", laps: 1, pace: 1.48, rivals: 1, skill: 0.59, damage: false, notes: false },
  { id: 11, name: "Kerikil Pertama", seed: "RR-011", surface: "gravel", laps: 1, pace: 1.48, rivals: 1, skill: 0.6, damage: false, notes: false },
  { id: 12, name: "Debu Jalan", seed: "RR-012", surface: "gravel", laps: 1, pace: 1.47, rivals: 1, skill: 0.61, damage: false, notes: false },
  { id: 13, name: "Tikungan Tajam", seed: "RR-013", surface: "asphalt", laps: 1, pace: 1.46, rivals: 1, skill: 0.62, damage: false, notes: false },
  { id: 14, name: "Pengereman Awal", seed: "RR-014", surface: "gravel", laps: 1, pace: 1.46, rivals: 1, skill: 0.63, damage: false, notes: false },
  { id: 15, name: "Ritme Kerikil", seed: "RR-015", surface: "gravel", laps: 1, pace: 1.45, rivals: 1, skill: 0.64, damage: false, notes: false },
  { id: 16, name: "Jalur Sempit", seed: "RR-016", surface: "asphalt", laps: 1, pace: 1.44, rivals: 1, skill: 0.65, damage: false, notes: false },
  { id: 17, name: "Gas Konsisten", seed: "RR-017", surface: "gravel", laps: 1, pace: 1.43, rivals: 1, skill: 0.66, damage: false, notes: false },
  { id: 18, name: "Apex Kerikil", seed: "RR-018", surface: "gravel", laps: 1, pace: 1.43, rivals: 1, skill: 0.67, damage: false, notes: false },
  { id: 19, name: "Sprint Desa", seed: "RR-019", surface: "asphalt", laps: 1, pace: 1.42, rivals: 1, skill: 0.68, damage: false, notes: false },
  { id: 20, name: "Gravel Cup", seed: "RR-020", surface: "gravel", laps: 1, pace: 1.42, rivals: 2, skill: 0.68, damage: false, notes: false },
  { id: 21, name: "Medan Campur", seed: "RR-021", surface: "mixed", laps: 1, pace: 1.41, rivals: 2, skill: 0.69, damage: false, notes: false },
  { id: 22, name: "Aspal ke Tanah", seed: "RR-022", surface: "dirt", laps: 1, pace: 1.4, rivals: 2, skill: 0.7, damage: false, notes: false },
  { id: 23, name: "Peralihan Basah", seed: "RR-023", surface: "gravel", laps: 1, pace: 1.4, rivals: 2, skill: 0.71, damage: false, notes: false },
  { id: 24, name: "Tikungan Buta", seed: "RR-024", surface: "mixed", laps: 1, pace: 1.39, rivals: 2, skill: 0.72, damage: false, notes: false },
  { id: 25, name: "Catatan Pertama", seed: "RR-025", surface: "dirt", laps: 1, pace: 1.38, rivals: 2, skill: 0.72, damage: false, notes: true },
  { id: 26, name: "Ritme Campur", seed: "RR-026", surface: "gravel", laps: 1, pace: 1.38, rivals: 2, skill: 0.73, damage: false, notes: true },
  { id: 27, name: "Jalan Menanjak", seed: "RR-027", surface: "mixed", laps: 1, pace: 1.37, rivals: 2, skill: 0.74, damage: false, notes: true },
  { id: 28, name: "Lintasan Sempit", seed: "RR-028", surface: "dirt", laps: 1, pace: 1.36, rivals: 2, skill: 0.75, damage: false, notes: true },
  { id: 29, name: "Sprint Hutan", seed: "RR-029", surface: "gravel", laps: 1, pace: 1.36, rivals: 2, skill: 0.76, damage: false, notes: true },
  { id: 30, name: "Mixed Cup", seed: "RR-030", surface: "mixed", laps: 1, pace: 1.35, rivals: 2, skill: 0.76, damage: false, notes: true },
  { id: 31, name: "Kontrol Damage", seed: "RR-031", surface: "dirt", laps: 1, pace: 1.34, rivals: 2, skill: 0.77, damage: true, notes: true },
  { id: 32, name: "Kerikil Keras", seed: "RR-032", surface: "gravel", laps: 1, pace: 1.34, rivals: 2, skill: 0.78, damage: true, notes: true },
  { id: 33, name: "Bodi Rapuh", seed: "RR-033", surface: "dirt", laps: 1, pace: 1.33, rivals: 2, skill: 0.79, damage: true, notes: true },
  { id: 34, name: "Rem Darurat", seed: "RR-034", surface: "gravel", laps: 1, pace: 1.32, rivals: 2, skill: 0.8, damage: true, notes: true },
  { id: 35, name: "Jalur Berbahaya", seed: "RR-035", surface: "dirt", laps: 1, pace: 1.32, rivals: 2, skill: 0.8, damage: true, notes: true },
  { id: 36, name: "Reparasi Cepat", seed: "RR-036", surface: "gravel", laps: 1, pace: 1.31, rivals: 2, skill: 0.81, damage: true, notes: true },
  { id: 37, name: "Apex Tanah", seed: "RR-037", surface: "dirt", laps: 1, pace: 1.3, rivals: 2, skill: 0.82, damage: true, notes: true },
  { id: 38, name: "Tekanan Ban", seed: "RR-038", surface: "gravel", laps: 1, pace: 1.3, rivals: 2, skill: 0.83, damage: true, notes: true },
  { id: 39, name: "Sprint Tambang", seed: "RR-039", surface: "dirt", laps: 1, pace: 1.29, rivals: 2, skill: 0.84, damage: true, notes: true },
  { id: 40, name: "Damage Cup", seed: "RR-040", surface: "mixed", laps: 1, pace: 1.28, rivals: 3, skill: 0.84, damage: true, notes: true },
  { id: 41, name: "Rally Veteran", seed: "RR-041", surface: "mixed", laps: 1, pace: 1.27, rivals: 3, skill: 0.85, damage: true, notes: true },
  { id: 42, name: "Salju Tipis", seed: "RR-042", surface: "snow", laps: 1, pace: 1.27, rivals: 3, skill: 0.86, damage: true, notes: true },
  { id: 43, name: "Licin Pertama", seed: "RR-043", surface: "snow", laps: 1, pace: 1.26, rivals: 3, skill: 0.87, damage: true, notes: true },
  { id: 44, name: "Catatan Cepat", seed: "RR-044", surface: "mixed", laps: 1, pace: 1.25, rivals: 3, skill: 0.87, damage: true, notes: true },
  { id: 45, name: "Jalan Beku", seed: "RR-045", surface: "snow", laps: 1, pace: 1.25, rivals: 3, skill: 0.88, damage: true, notes: true },
  { id: 46, name: "Grip Rendah", seed: "RR-046", surface: "gravel", laps: 1, pace: 1.24, rivals: 3, skill: 0.89, damage: true, notes: true },
  { id: 47, name: "Tikungan Salju", seed: "RR-047", surface: "snow", laps: 1, pace: 1.23, rivals: 3, skill: 0.9, damage: true, notes: true },
  { id: 48, name: "Ritme Dingin", seed: "RR-048", surface: "mixed", laps: 1, pace: 1.23, rivals: 3, skill: 0.9, damage: true, notes: true },
  { id: 49, name: "Sprint Pegunungan", seed: "RR-049", surface: "snow", laps: 1, pace: 1.22, rivals: 3, skill: 0.91, damage: true, notes: true },
  { id: 50, name: "Veteran Cup", seed: "RR-050", surface: "mixed", laps: 1, pace: 1.21, rivals: 3, skill: 0.91, damage: true, notes: true },
  { id: 51, name: "Musim Dingin", seed: "RR-051", surface: "snow", laps: 1, pace: 1.2, rivals: 3, skill: 0.92, damage: true, notes: true },
  { id: 52, name: "Salju Tebal", seed: "RR-052", surface: "snow", laps: 1, pace: 1.2, rivals: 3, skill: 0.92, damage: true, notes: true },
  { id: 53, name: "Jalur Putih", seed: "RR-053", surface: "snow", laps: 1, pace: 1.19, rivals: 3, skill: 0.93, damage: true, notes: true },
  { id: 54, name: "Rem Panjang", seed: "RR-054", surface: "mixed", laps: 1, pace: 1.18, rivals: 3, skill: 0.93, damage: true, notes: true },
  { id: 55, name: "Apex Beku", seed: "RR-055", surface: "snow", laps: 1, pace: 1.18, rivals: 3, skill: 0.94, damage: true, notes: true },
  { id: 56, name: "Badai Ringan", seed: "RR-056", surface: "mixed", laps: 1, pace: 1.17, rivals: 3, skill: 0.94, damage: true, notes: true },
  { id: 57, name: "Line Bersih", seed: "RR-057", surface: "snow", laps: 1, pace: 1.16, rivals: 3, skill: 0.95, damage: true, notes: true },
  { id: 58, name: "Tekanan Waktu", seed: "RR-058", surface: "snow", laps: 1, pace: 1.16, rivals: 3, skill: 0.95, damage: true, notes: true },
  { id: 59, name: "Sprint Kutub", seed: "RR-059", surface: "mixed", laps: 1, pace: 1.15, rivals: 3, skill: 0.96, damage: true, notes: true },
  { id: 60, name: "Winter Cup", seed: "RR-060", surface: "snow", laps: 1, pace: 1.14, rivals: 3, skill: 0.96, damage: true, notes: true },
  { id: 61, name: "Malam Pertama", seed: "RR-061", surface: "asphalt", laps: 1, pace: 1.14, rivals: 3, skill: 0.96, damage: true, notes: false },
  { id: 62, name: "Lampu Redup", seed: "RR-062", surface: "asphalt", laps: 1, pace: 1.13, rivals: 4, skill: 0.96, damage: true, notes: false },
  { id: 63, name: "Jalur Gelap", seed: "RR-063", surface: "mixed", laps: 1, pace: 1.12, rivals: 4, skill: 0.97, damage: true, notes: true },
  { id: 64, name: "Apex Malam", seed: "RR-064", surface: "asphalt", laps: 1, pace: 1.12, rivals: 4, skill: 0.97, damage: true, notes: false },
  { id: 65, name: "Ritme Cepat Malam", seed: "RR-065", surface: "mixed", laps: 1, pace: 1.11, rivals: 4, skill: 0.97, damage: true, notes: true },
  { id: 66, name: "Tekanan Bot", seed: "RR-066", surface: "asphalt", laps: 1, pace: 1.1, rivals: 4, skill: 0.97, damage: true, notes: false },
  { id: 67, name: "Grid Padat", seed: "RR-067", surface: "mixed", laps: 1, pace: 1.1, rivals: 4, skill: 0.98, damage: true, notes: true },
  { id: 68, name: "Overtake Pertama", seed: "RR-068", surface: "asphalt", laps: 1, pace: 1.09, rivals: 4, skill: 0.98, damage: true, notes: false },
  { id: 69, name: "Sprint Kota", seed: "RR-069", surface: "mixed", laps: 1, pace: 1.08, rivals: 4, skill: 0.98, damage: true, notes: true },
  { id: 70, name: "Night Cup", seed: "RR-070", surface: "asphalt", laps: 1, pace: 1.08, rivals: 4, skill: 0.98, damage: true, notes: false },
  { id: 71, name: "Elite Grid", seed: "RR-071", surface: "mixed", laps: 1, pace: 1.08, rivals: 4, skill: 0.98, damage: true, notes: true },
  { id: 72, name: "Bot Cepat", seed: "RR-072", surface: "asphalt", laps: 1, pace: 1.07, rivals: 4, skill: 0.98, damage: true, notes: false },
  { id: 73, name: "Traffic Berat", seed: "RR-073", surface: "mixed", laps: 1, pace: 1.07, rivals: 4, skill: 0.98, damage: true, notes: true },
  { id: 74, name: "Apex Presisi", seed: "RR-074", surface: "gravel", laps: 1, pace: 1.06, rivals: 4, skill: 0.99, damage: true, notes: true },
  { id: 75, name: "Rem Terlambat", seed: "RR-075", surface: "mixed", laps: 1, pace: 1.06, rivals: 4, skill: 0.99, damage: true, notes: true },
  { id: 76, name: "Jalur Ketat", seed: "RR-076", surface: "snow", laps: 1, pace: 1.05, rivals: 4, skill: 0.99, damage: true, notes: true },
  { id: 77, name: "Tekanan Penuh", seed: "RR-077", surface: "mixed", laps: 1, pace: 1.05, rivals: 4, skill: 0.99, damage: true, notes: true },
  { id: 78, name: "Overtake Ganda", seed: "RR-078", surface: "dirt", laps: 1, pace: 1.04, rivals: 4, skill: 0.99, damage: true, notes: true },
  { id: 79, name: "Sprint Elite", seed: "RR-079", surface: "mixed", laps: 1, pace: 1.04, rivals: 4, skill: 0.99, damage: true, notes: true },
  { id: 80, name: "Elite Cup", seed: "RR-080", surface: "mixed", laps: 1, pace: 1.04, rivals: 4, skill: 0.99, damage: true, notes: true },
  { id: 81, name: "Juara Klub", seed: "RR-081", surface: "mixed", laps: 1, pace: 1.03, rivals: 4, skill: 0.99, damage: true, notes: true },
  { id: 82, name: "Bot Master", seed: "RR-082", surface: "snow", laps: 1, pace: 1.03, rivals: 5, skill: 0.99, damage: true, notes: true },
  { id: 83, name: "Salju Master", seed: "RR-083", surface: "snow", laps: 1, pace: 1.03, rivals: 5, skill: 0.99, damage: true, notes: true },
  { id: 84, name: "Mixed Master", seed: "RR-084", surface: "mixed", laps: 1, pace: 1.02, rivals: 5, skill: 0.99, damage: true, notes: true },
  { id: 85, name: "Apex Master", seed: "RR-085", surface: "mixed", laps: 1, pace: 1.02, rivals: 5, skill: 0.99, damage: true, notes: true },
  { id: 86, name: "Tanpa Ampun", seed: "RR-086", surface: "gravel", laps: 1, pace: 1.02, rivals: 5, skill: 0.99, damage: true, notes: true },
  { id: 87, name: "Grid Penuh", seed: "RR-087", surface: "mixed", laps: 1, pace: 1.02, rivals: 5, skill: 0.99, damage: true, notes: true },
  { id: 88, name: "Tekanan Final", seed: "RR-088", surface: "snow", laps: 1, pace: 1.01, rivals: 5, skill: 0.99, damage: true, notes: true },
  { id: 89, name: "Sprint Juara", seed: "RR-089", surface: "mixed", laps: 1, pace: 1.01, rivals: 5, skill: 0.99, damage: true, notes: true },
  { id: 90, name: "Champion Cup", seed: "RR-090", surface: "snow", laps: 1, pace: 1.01, rivals: 5, skill: 0.99, damage: true, notes: true },
  { id: 91, name: "Raja Rally", seed: "RR-091", surface: "mixed", laps: 1, pace: 1.01, rivals: 5, skill: 0.99, damage: true, notes: true },
  { id: 92, name: "Jalur Terakhir", seed: "RR-092", surface: "mixed", laps: 1, pace: 1.01, rivals: 5, skill: 0.99, damage: true, notes: true },
  { id: 93, name: "Salju Ekstrem", seed: "RR-093", surface: "snow", laps: 1, pace: 1, rivals: 5, skill: 0.99, damage: true, notes: true },
  { id: 94, name: "Bot Legendaris", seed: "RR-094", surface: "mixed", laps: 1, pace: 1, rivals: 5, skill: 0.99, damage: true, notes: true },
  { id: 95, name: "Presisi Tinggi", seed: "RR-095", surface: "asphalt", laps: 1, pace: 1, rivals: 5, skill: 0.99, damage: true, notes: true },
  { id: 96, name: "Tanpa Kesalahan", seed: "RR-096", surface: "mixed", laps: 1, pace: 1, rivals: 5, skill: 0.99, damage: true, notes: true },
  { id: 97, name: "Gerbang Final", seed: "RR-097", surface: "snow", laps: 1, pace: 1, rivals: 5, skill: 0.99, damage: true, notes: true },
  { id: 98, name: "Bayangan Par", seed: "RR-098", surface: "mixed", laps: 1, pace: 1, rivals: 5, skill: 0.99, damage: true, notes: true },
  { id: 99, name: "Satu Kesempatan", seed: "RR-099", surface: "mixed", laps: 1, pace: 1, rivals: 5, skill: 0.99, damage: true, notes: true },
  { id: 100, name: "Rally King", seed: "RR-100", surface: "mixed", laps: 1, pace: 1, rivals: 5, skill: 0.99, damage: true, notes: true },
];

/**
 * Layout and scenery per stage, derived from the stage surface and index so
 * the verbatim stage table above stays untouched: asphalt stages favour fast
 * circuit/sprint layouts on highways or villages, gravel and dirt stages get
 * winding mountain/forest roads, mixed stages rotate through everything.
 */
const STYLES_BY_SURFACE: Record<SurfaceMode, readonly RallyStyle[]> = {
  mixed: RALLY_STYLES,
  single: RALLY_STYLES,
  asphalt: ["circuit", "sprint"],
  gravel: ["winding", "technical"],
  dirt: ["technical", "winding"],
  mud: ["technical", "winding"],
  snow: ["circuit"],
};

const THEMES_BY_SURFACE: Record<SurfaceMode, readonly RallyTheme[]> = {
  mixed: RALLY_THEMES,
  single: RALLY_THEMES,
  asphalt: ["fields", "highway", "village"],
  gravel: ["forest", "mountain"],
  dirt: ["mountain", "desert", "forest"],
  mud: ["forest"],
  snow: ["fields", "mountain"],
};

export function stageExtras(level: RallyLevelData): { style: RallyStyle; theme: RallyTheme } {
  const styles = STYLES_BY_SURFACE[level.surface] ?? RALLY_STYLES;
  const themes = THEMES_BY_SURFACE[level.surface] ?? RALLY_THEMES;
  const position = Math.max(0, level.id - 1);
  return {
    style: styles[position % styles.length] ?? "circuit",
    theme: themes[position % themes.length] ?? "fields",
  };
}

const LEGACY_LEVELS: readonly RallyLevelData[] = LEGACY_STAGE_TABLE.map((level) => ({
  ...level,
  ...stageExtras(level),
}));

/**
 * Level 101+ · deterministic endless stage generator (seed = level number).
 * Ported from Gaming/rally-racer.js generateEndlessLevel.
 */
export function generateEndlessLevel(levelNum: number): RallyLevelData {
  const n = Math.max(CAMPAIGN_LEVELS + 1, Math.floor(levelNum) || CAMPAIGN_LEVELS + 1);
  const tier = n - CAMPAIGN_LEVELS;
  const surfaces = ["mixed", "asphalt", "gravel", "snow", "dirt", "mud"] as const;
  return {
    id: n,
    name: `Endless Stage ${tier}`,
    seed: `RR-E${n}`,
    surface: surfaces[tier % surfaces.length] ?? "mixed",
    style: RALLY_STYLES[tier % RALLY_STYLES.length] ?? "circuit",
    theme: RALLY_THEMES[(tier * 2 + 1) % RALLY_THEMES.length] ?? "fields",
    laps: 1,
    pace: Math.max(1, 1.05 - tier * 0.0025),
    rivals: Math.min(5, 3 + Math.floor(tier / 4)),
    skill: Math.min(0.99, 0.9 + tier * 0.003),
    damage: tier >= 3,
    notes: tier >= 2,
    endless: true,
  };
}

export const rallyRacerCampaign: LevelCampaign<RallyLevelData> = defineCampaign({
  gameId: "rally-racer",
  levels: staticLevels("rally-racer", LEGACY_LEVELS, {
    difficulty: (index) => Math.min(10, 1 + Math.floor((index - 1) / 10)),
  }),
  generate(index) {
    return {
      id: `rally-racer-${index}`,
      index,
      difficulty: Math.min(10, 1 + Math.floor((index - 1) / 10)),
      data: generateEndlessLevel(index),
    };
  },
});

export function levelConfig(index: number): RallyLevelData {
  return getLevel(rallyRacerCampaign, index).data;
}

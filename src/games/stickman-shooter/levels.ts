/*
 * Campaign data for stickman-shooter. Levels 1-100 are the handcrafted LEVELS
 * table from Gaming/stickman-shooter.js (extracted verbatim); 101+ reuses the
 * legacy deterministic endless generator (seeded by level number, never
 * Math.random()).
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import {
  type ArenaSpec,
  type EnemyTuning,
  type LevelMod,
  type StickmanShooterLevel,
  arenaFromSpec,
  clampLevel,
  generateEndlessLevel,
} from "./logic";

interface LegacyLevelSpec {
  id: number;
  name: string;
  /** Handcrafted arena rows: [x, width, height]. */
  arena: ArenaSpec;
  /** [aim error (rad), fire cooldown (s), speed multiplier, dodge chance, reaction delay (s)] */
  enemy: readonly [number, number, number, number, number];
  wins: number;
  time: number;
  hp?: number;
  mods?: readonly LevelMod[];
}

/* Ported verbatim from Gaming/stickman-shooter.js (const LEVELS). */
const LEGACY_LEVELS: readonly LegacyLevelSpec[] = [
  /* Tier 1 - 1-10: orientation duels, slow bot, roomy arenas. */
  { id: 1, name: "Duel Pembuka", arena: [[620, 64, 44]], enemy: [0.300, 0.500, 0.86, 0.004, 0.90], wins: 1, time: 60 },
  { id: 2, name: "Tembok Pertama", arena: [[560, 56, 44], [1080, 72, 44]], enemy: [0.285, 0.480, 0.87, 0.006, 0.86], wins: 1, time: 60 },
  { id: 3, name: "Kolom Ganda", arena: [[520, 64, 44], [980, 88, 88]], enemy: [0.270, 0.460, 0.88, 0.008, 0.82], wins: 1, time: 60 },
  { id: 4, name: "Lompatan Awal", arena: [[600, 72, 44], [1120, 56, 44]], enemy: [0.255, 0.450, 0.89, 0.010, 0.78], wins: 1, time: 60 },
  { id: 5, name: "Peti Tinggi", arena: [[480, 56, 88], [1040, 64, 44]], enemy: [0.245, 0.440, 0.90, 0.012, 0.74], wins: 1, time: 60 },
  { id: 6, name: "Jarak Aman", arena: [[560, 64, 44], [1240, 80, 44]], enemy: [0.235, 0.430, 0.91, 0.014, 0.70], wins: 1, time: 60 },
  { id: 7, name: "Tiga Tiang", arena: [[520, 72, 44], [940, 56, 88], [1360, 64, 44]], enemy: [0.225, 0.420, 0.92, 0.016, 0.66], wins: 1, time: 60 },
  { id: 8, name: "Menara Kecil", arena: [[600, 56, 88], [1140, 72, 44]], enemy: [0.215, 0.410, 0.93, 0.018, 0.62], wins: 1, time: 60 },
  { id: 9, name: "Arena Segitiga", arena: [[460, 64, 44], [880, 80, 88], [1320, 56, 44]], enemy: [0.205, 0.400, 0.94, 0.020, 0.58], wins: 1, time: 60 },
  { id: 10, name: "Bos Halaman", arena: [[520, 72, 44], [1000, 64, 44], [1420, 80, 88]], enemy: [0.195, 0.390, 0.95, 0.022, 0.54], wins: 1, time: 60, hp: 100, mods: ["botFirst"] },

  /* Tier 2 - 11-20: two to three crates, the bot starts chasing. */
  { id: 11, name: "Rapat Kiri", arena: [[480, 64, 44], [960, 72, 44]], enemy: [0.190, 0.385, 0.955, 0.023, 0.53], wins: 1, time: 59 },
  { id: 12, name: "Rapat Kanan", arena: [[540, 56, 88], [1080, 64, 44]], enemy: [0.185, 0.380, 0.96, 0.024, 0.52], wins: 1, time: 59 },
  { id: 13, name: "Gerbang Tengah", arena: [[440, 72, 44], [900, 56, 88], [1320, 64, 44]], enemy: [0.180, 0.375, 0.965, 0.025, 0.51], wins: 1, time: 59 },
  { id: 14, name: "Dua Menara", arena: [[560, 64, 44], [1040, 80, 44], [1400, 56, 88]], enemy: [0.175, 0.370, 0.97, 0.026, 0.50], wins: 1, time: 58 },
  { id: 15, name: "Celah Sempit", arena: [[500, 80, 88], [980, 64, 44]], enemy: [0.170, 0.365, 0.975, 0.027, 0.49], wins: 1, time: 58 },
  { id: 16, name: "Benteng Kecil", arena: [[460, 56, 44], [860, 72, 88], [1280, 64, 44]], enemy: [0.166, 0.360, 0.98, 0.028, 0.48], wins: 1, time: 58 },
  { id: 17, name: "Silang Peti", arena: [[560, 64, 44], [1000, 56, 44], [1360, 72, 88]], enemy: [0.162, 0.355, 0.985, 0.029, 0.47], wins: 1, time: 58 },
  { id: 18, name: "Zona Aman", arena: [[520, 72, 88], [1040, 64, 44], [1420, 56, 44]], enemy: [0.158, 0.350, 0.99, 0.030, 0.46], wins: 1, time: 57 },
  { id: 19, name: "Tiga Jalur", arena: [[420, 64, 44], [840, 80, 88], [1240, 56, 44]], enemy: [0.154, 0.345, 0.995, 0.031, 0.45], wins: 1, time: 57 },
  { id: 20, name: "Bos Kota", arena: [[540, 56, 88], [960, 72, 44], [1340, 64, 88]], enemy: [0.150, 0.340, 1.00, 0.032, 0.44], wins: 1, time: 57, hp: 100, mods: ["toughCrates"] },

  /* Tier 3 - 21-30: two-round targets, three-crate arenas. */
  { id: 21, name: "Ronde Kedua", arena: [[420, 64, 44], [820, 72, 88], [1220, 56, 44]], enemy: [0.148, 0.335, 1.005, 0.033, 0.43], wins: 2, time: 57 },
  { id: 22, name: "Tekanan", arena: [[480, 56, 88], [900, 64, 44], [1320, 72, 88]], enemy: [0.146, 0.330, 1.01, 0.034, 0.42], wins: 2, time: 57 },
  { id: 23, name: "Lorong", arena: [[400, 72, 44], [800, 56, 88], [1200, 64, 44]], enemy: [0.144, 0.328, 1.012, 0.035, 0.41], wins: 2, time: 56 },
  { id: 24, name: "Pulau Tengah", arena: [[520, 64, 44], [940, 80, 44], [1360, 56, 88]], enemy: [0.142, 0.326, 1.014, 0.036, 0.40], wins: 2, time: 56 },
  { id: 25, name: "Kubu Kiri", arena: [[440, 56, 88], [860, 72, 44], [1280, 64, 88]], enemy: [0.140, 0.324, 1.016, 0.037, 0.39], wins: 2, time: 56 },
  { id: 26, name: "Kubu Kanan", arena: [[500, 80, 44], [920, 56, 88], [1340, 72, 44]], enemy: [0.138, 0.322, 1.018, 0.038, 0.385], wins: 2, time: 55 },
  { id: 27, name: "Dua Tingkat", arena: [[400, 64, 88], [820, 72, 44], [1240, 56, 88]], enemy: [0.136, 0.320, 1.02, 0.039, 0.38], wins: 2, time: 55 },
  { id: 28, name: "Jebakan", arena: [[460, 72, 44], [900, 64, 88], [1320, 80, 44]], enemy: [0.134, 0.318, 1.022, 0.040, 0.375], wins: 2, time: 55 },
  { id: 29, name: "Arena Emas", arena: [[520, 56, 88], [960, 72, 44], [1400, 64, 88]], enemy: [0.132, 0.316, 1.024, 0.041, 0.37], wins: 2, time: 54 },
  { id: 30, name: "Bos Tembok", arena: [[400, 64, 44], [820, 80, 88], [1280, 72, 44]], enemy: [0.130, 0.314, 1.026, 0.042, 0.365], wins: 2, time: 54, hp: 100, mods: ["botFirst"] },

  /* Tier 4 - 31-40: three to four crates, tighter margins. */
  { id: 31, name: "Baja Ringan", arena: [[400, 64, 44], [840, 56, 88], [1260, 72, 44]], enemy: [0.128, 0.312, 1.028, 0.043, 0.36], wins: 2, time: 54 },
  { id: 32, name: "Lompat Ganda", arena: [[460, 72, 88], [920, 64, 44], [1340, 56, 88]], enemy: [0.126, 0.310, 1.03, 0.044, 0.355], wins: 2, time: 54 },
  { id: 33, name: "Sisi Miring", arena: [[400, 56, 44], [800, 72, 88], [1220, 64, 44], [1480, 80, 88]], enemy: [0.124, 0.308, 1.032, 0.045, 0.35], wins: 2, time: 53 },
  { id: 34, name: "Kantong", arena: [[520, 64, 88], [960, 72, 44], [1360, 56, 88]], enemy: [0.122, 0.306, 1.034, 0.046, 0.345], wins: 2, time: 53 },
  { id: 35, name: "Gerbang Baja", arena: [[420, 80, 44], [880, 56, 88], [1300, 64, 44]], enemy: [0.120, 0.304, 1.036, 0.047, 0.34], wins: 2, time: 53, hp: 100, mods: ["toughCrates"] },
  { id: 36, name: "Hujan Peluru", arena: [[480, 56, 88], [900, 72, 44], [1320, 64, 88]], enemy: [0.118, 0.302, 1.038, 0.048, 0.335], wins: 2, time: 52 },
  { id: 37, name: "Pilar Ganda", arena: [[400, 72, 44], [820, 64, 88], [1240, 72, 44], [1500, 56, 44]], enemy: [0.116, 0.300, 1.04, 0.049, 0.33], wins: 2, time: 52 },
  { id: 38, name: "Ruang Sempit", arena: [[440, 64, 88], [860, 72, 44], [1280, 56, 88]], enemy: [0.114, 0.298, 1.042, 0.050, 0.325], wins: 2, time: 52 },
  { id: 39, name: "Tembok Tinggi", arena: [[500, 72, 44], [940, 64, 88], [1340, 80, 44]], enemy: [0.112, 0.296, 1.044, 0.051, 0.32], wins: 2, time: 51 },
  { id: 40, name: "Bos Ronde", arena: [[400, 56, 88], [800, 72, 44], [1200, 64, 88], [1460, 72, 44]], enemy: [0.110, 0.294, 1.046, 0.052, 0.315], wins: 2, time: 51, hp: 100, mods: ["toughCrates"] },

  /* Tier 5 - 41-50: four crates, player HP starts dropping. */
  { id: 41, name: "Benteng Tengah", arena: [[400, 64, 44], [780, 56, 88], [1180, 72, 44], [1500, 64, 88]], enemy: [0.109, 0.292, 1.048, 0.053, 0.31], wins: 2, time: 51 },
  { id: 42, name: "Sayap Kiri", arena: [[440, 72, 88], [860, 64, 44], [1260, 56, 88], [1520, 64, 44]], enemy: [0.108, 0.290, 1.05, 0.054, 0.305], wins: 2, time: 50 },
  { id: 43, name: "Sayap Kanan", arena: [[400, 56, 44], [800, 72, 88], [1200, 64, 44], [1480, 72, 88]], enemy: [0.107, 0.288, 1.052, 0.055, 0.30], wins: 2, time: 50 },
  { id: 44, name: "Dua Pulau", arena: [[460, 64, 88], [900, 72, 44], [1300, 56, 88], [1540, 56, 44]], enemy: [0.106, 0.286, 1.054, 0.056, 0.295], wins: 2, time: 50 },
  { id: 45, name: "Celah Tengah", arena: [[400, 72, 44], [820, 56, 88], [1220, 72, 44], [1500, 64, 88]], enemy: [0.105, 0.284, 1.056, 0.057, 0.29], wins: 2, time: 49 },
  { id: 46, name: "Tekanan Tinggi", arena: [[520, 64, 88], [960, 72, 44], [1360, 56, 88]], enemy: [0.104, 0.282, 1.058, 0.058, 0.285], wins: 2, time: 49, hp: 95 },
  { id: 47, name: "Kubu Baja", arena: [[420, 56, 44], [840, 64, 88], [1240, 72, 44], [1500, 56, 88]], enemy: [0.103, 0.280, 1.06, 0.059, 0.28], wins: 2, time: 49, hp: 95 },
  { id: 48, name: "Arena Sempit", arena: [[480, 72, 88], [920, 56, 44], [1300, 64, 88], [1540, 56, 44]], enemy: [0.102, 0.278, 1.062, 0.060, 0.275], wins: 2, time: 48, hp: 95 },
  { id: 49, name: "Garis Akhir", arena: [[400, 64, 44], [820, 72, 88], [1240, 56, 44], [1480, 72, 88]], enemy: [0.101, 0.276, 1.064, 0.061, 0.27], wins: 2, time: 48, hp: 95 },
  { id: 50, name: "Juara Setengah", arena: [[400, 56, 88], [760, 64, 44], [1160, 72, 88], [1460, 64, 44]], enemy: [0.100, 0.274, 1.066, 0.062, 0.265], wins: 2, time: 48, hp: 95, mods: ["botFirst", "toughCrates"] },

  /* Tier 6 - 51-60: three-round targets begin. */
  { id: 51, name: "Ronde Ketiga", arena: [[400, 64, 44], [800, 56, 88], [1200, 72, 44], [1490, 64, 88]], enemy: [0.099, 0.272, 1.068, 0.063, 0.26], wins: 3, time: 48, hp: 95 },
  { id: 52, name: "Tiga Menara", arena: [[460, 72, 88], [880, 64, 44], [1280, 56, 88], [1520, 72, 44]], enemy: [0.098, 0.270, 1.07, 0.064, 0.255], wins: 3, time: 48, hp: 95 },
  { id: 53, name: "Labirin", arena: [[420, 56, 44], [820, 72, 88], [1220, 64, 44], [1500, 56, 88]], enemy: [0.097, 0.268, 1.072, 0.065, 0.25], wins: 3, time: 47, hp: 95 },
  { id: 54, name: "Kubu Ganda", arena: [[400, 64, 88], [800, 72, 44], [1200, 56, 88], [1470, 64, 44]], enemy: [0.096, 0.266, 1.074, 0.066, 0.245], wins: 3, time: 47, hp: 95 },
  { id: 55, name: "Zona Merah", arena: [[480, 56, 44], [900, 64, 88], [1300, 72, 44], [1540, 56, 88]], enemy: [0.095, 0.264, 1.076, 0.067, 0.24], wins: 3, time: 47, hp: 95, mods: ["botFirst"] },
  { id: 56, name: "Tembok Panjang", arena: [[440, 72, 88], [860, 56, 44], [1240, 64, 88], [1520, 72, 44]], enemy: [0.094, 0.262, 1.078, 0.068, 0.235], wins: 3, time: 46, hp: 95 },
  { id: 57, name: "Pulau Kecil", arena: [[400, 64, 44], [820, 72, 88], [1220, 56, 44], [1500, 64, 88]], enemy: [0.093, 0.260, 1.08, 0.069, 0.23], wins: 3, time: 46, hp: 95 },
  { id: 58, name: "Serangan Balik", arena: [[520, 56, 88], [960, 64, 44], [1340, 72, 88]], enemy: [0.092, 0.258, 1.082, 0.070, 0.225], wins: 3, time: 46, hp: 95 },
  { id: 59, name: "Pilar Emas", arena: [[460, 64, 44], [880, 72, 88], [1280, 56, 44], [1540, 64, 88]], enemy: [0.091, 0.256, 1.084, 0.071, 0.22], wins: 3, time: 45, hp: 95 },
  { id: 60, name: "Bos Liga", arena: [[400, 56, 44], [620, 64, 88], [880, 56, 44], [1120, 72, 88], [1360, 64, 44]], enemy: [0.090, 0.254, 1.086, 0.072, 0.215], wins: 3, time: 45, hp: 95, mods: ["noInitiative"] },

  /* Tier 7 - 61-70: five crates, the bot gets more precise. */
  { id: 61, name: "Baja Hitam", arena: [[420, 64, 88], [680, 56, 44], [940, 72, 88], [1200, 64, 44], [1460, 56, 88]], enemy: [0.089, 0.252, 1.088, 0.073, 0.21], wins: 3, time: 45, hp: 90 },
  { id: 62, name: "Lorong Sempit", arena: [[400, 72, 44], [640, 56, 88], [900, 64, 44], [1140, 72, 88], [1400, 56, 44]], enemy: [0.088, 0.250, 1.09, 0.074, 0.205], wins: 3, time: 44, hp: 90 },
  { id: 63, name: "Dua Gerbang", arena: [[460, 56, 88], [720, 64, 44], [980, 56, 88], [1240, 72, 44], [1500, 64, 88]], enemy: [0.087, 0.248, 1.092, 0.075, 0.20], wins: 3, time: 44, hp: 90 },
  { id: 64, name: "Kubu Silang", arena: [[400, 64, 44], [660, 72, 88], [920, 56, 44], [1180, 64, 88], [1440, 72, 44]], enemy: [0.086, 0.246, 1.094, 0.076, 0.198], wins: 3, time: 44, hp: 90 },
  { id: 65, name: "Tekanan II", arena: [[440, 56, 88], [700, 64, 44], [960, 72, 88], [1220, 56, 44], [1480, 64, 88]], enemy: [0.085, 0.244, 1.096, 0.077, 0.196], wins: 3, time: 43, hp: 90, mods: ["toughCrates"] },
  { id: 66, name: "Menara Kembar", arena: [[400, 72, 88], [680, 56, 44], [940, 64, 88], [1200, 72, 44], [1460, 56, 88]], enemy: [0.084, 0.242, 1.098, 0.078, 0.194], wins: 3, time: 43, hp: 90 },
  { id: 67, name: "Ruang Bebas", arena: [[420, 64, 44], [680, 72, 88], [960, 56, 44], [1220, 64, 88], [1480, 72, 44]], enemy: [0.083, 0.240, 1.10, 0.079, 0.192], wins: 3, time: 43, hp: 90 },
  { id: 68, name: "Jebakan Ganda", arena: [[460, 56, 88], [740, 64, 44], [1000, 72, 88], [1280, 56, 44], [1540, 64, 44]], enemy: [0.082, 0.238, 1.102, 0.080, 0.190], wins: 3, time: 42, hp: 90 },
  { id: 69, name: "Arena Baja", arena: [[400, 64, 44], [660, 72, 88], [940, 56, 44], [1200, 64, 88], [1460, 72, 44]], enemy: [0.081, 0.236, 1.104, 0.081, 0.188], wins: 3, time: 42, hp: 90 },
  { id: 70, name: "Bos Distrik", arena: [[400, 56, 88], [660, 64, 44], [920, 72, 88], [1200, 56, 44], [1460, 64, 88]], enemy: [0.080, 0.234, 1.106, 0.082, 0.186], wins: 3, time: 42, hp: 90, mods: ["botFirst", "toughCrates"] },

  /* Tier 8 - 71-80: six crates appear. */
  { id: 71, name: "Zona Gelap", arena: [[420, 64, 44], [700, 56, 88], [980, 64, 44], [1240, 72, 88], [1500, 56, 44]], enemy: [0.079, 0.232, 1.108, 0.083, 0.184], wins: 3, time: 42, hp: 90 },
  { id: 72, name: "Pilar Rapat", arena: [[440, 56, 44], [700, 64, 88], [980, 56, 44], [1240, 64, 88], [1500, 72, 44]], enemy: [0.078, 0.230, 1.11, 0.084, 0.182], wins: 3, time: 41, hp: 90 },
  { id: 73, name: "Jalur Sempit", arena: [[400, 64, 88], [680, 72, 44], [960, 56, 88], [1220, 64, 44], [1480, 72, 88]], enemy: [0.077, 0.228, 1.112, 0.085, 0.180], wins: 3, time: 41, hp: 90 },
  { id: 74, name: "Benteng Akhir", arena: [[420, 56, 44], [680, 64, 88], [960, 72, 44], [1240, 56, 88], [1500, 64, 44]], enemy: [0.076, 0.226, 1.114, 0.086, 0.178], wins: 3, time: 41, hp: 90 },
  { id: 75, name: "Hujan Baja", arena: [[400, 72, 44], [660, 56, 88], [920, 64, 44], [1180, 72, 88], [1440, 56, 44]], enemy: [0.075, 0.224, 1.116, 0.087, 0.176], wins: 3, time: 41, hp: 90, mods: ["noInitiative"] },
  { id: 76, name: "Kubu Tengah", arena: [[440, 64, 88], [720, 56, 44], [980, 72, 88], [1260, 64, 44], [1520, 56, 88]], enemy: [0.074, 0.222, 1.118, 0.088, 0.174], wins: 3, time: 40, hp: 90 },
  { id: 77, name: "Celah Kecil", arena: [[420, 64, 88], [700, 56, 44], [960, 72, 88], [1240, 64, 44], [1500, 56, 44]], enemy: [0.073, 0.220, 1.12, 0.088, 0.172], wins: 3, time: 40, hp: 90 },
  { id: 78, name: "Tembok Raksasa", arena: [[400, 56, 44], [620, 64, 88], [880, 56, 44], [1120, 72, 88], [1380, 64, 44], [1540, 56, 88]], enemy: [0.072, 0.218, 1.122, 0.089, 0.170], wins: 3, time: 40, hp: 90 },
  { id: 79, name: "Arena Emas II", arena: [[420, 64, 88], [700, 56, 44], [960, 72, 88], [1240, 64, 44], [1500, 56, 44]], enemy: [0.071, 0.216, 1.124, 0.089, 0.168], wins: 3, time: 40, hp: 90 },
  { id: 80, name: "Bos Wilayah", arena: [[400, 56, 44], [620, 64, 88], [880, 56, 44], [1120, 72, 88], [1380, 64, 44], [1540, 56, 88]], enemy: [0.070, 0.214, 1.126, 0.090, 0.166], wins: 3, time: 40, hp: 90, mods: ["toughCrates"] },

  /* Tier 9 - 81-90: dense arenas, player HP 85. */
  { id: 81, name: "Ninety", arena: [[400, 56, 44], [620, 64, 88], [880, 56, 44], [1120, 72, 88], [1380, 64, 44], [1540, 56, 88]], enemy: [0.069, 0.212, 1.128, 0.090, 0.164], wins: 3, time: 40, hp: 85 },
  { id: 82, name: "Baja Merah", arena: [[420, 64, 88], [700, 56, 44], [960, 72, 88], [1240, 64, 44], [1500, 56, 88]], enemy: [0.068, 0.210, 1.13, 0.090, 0.162], wins: 3, time: 40, hp: 85 },
  { id: 83, name: "Lorong Maut", arena: [[400, 56, 88], [620, 64, 44], [860, 56, 88], [1100, 72, 44], [1360, 64, 88], [1540, 56, 44]], enemy: [0.067, 0.208, 1.132, 0.090, 0.160], wins: 3, time: 40, hp: 85 },
  { id: 84, name: "Kubu Tiga", arena: [[420, 64, 44], [680, 56, 88], [920, 64, 44], [1180, 72, 88], [1440, 56, 44], [1560, 40, 88]], enemy: [0.066, 0.206, 1.134, 0.090, 0.158], wins: 3, time: 40, hp: 85 },
  { id: 85, name: "Tekanan III", arena: [[420, 64, 88], [700, 56, 44], [960, 72, 88], [1220, 56, 44], [1400, 64, 88], [1560, 40, 44]], enemy: [0.065, 0.204, 1.136, 0.090, 0.156], wins: 3, time: 40, hp: 85, mods: ["botFirst"] },
  { id: 86, name: "Menara Tiga", arena: [[400, 72, 44], [660, 56, 88], [920, 64, 44], [1180, 72, 88], [1440, 56, 44], [1560, 40, 88]], enemy: [0.064, 0.202, 1.138, 0.090, 0.154], wins: 3, time: 40, hp: 85 },
  { id: 87, name: "Zona Sempit", arena: [[400, 64, 44], [600, 56, 88], [840, 64, 44], [1080, 72, 88], [1340, 56, 44], [1520, 64, 88]], enemy: [0.063, 0.201, 1.14, 0.090, 0.152], wins: 3, time: 40, hp: 85 },
  { id: 88, name: "Jebakan Baja", arena: [[440, 72, 88], [760, 56, 44], [1020, 64, 88], [1280, 72, 44], [1540, 56, 88]], enemy: [0.062, 0.200, 1.142, 0.090, 0.150], wins: 3, time: 40, hp: 85 },
  { id: 89, name: "Arena Final", arena: [[420, 64, 44], [700, 56, 88], [960, 64, 44], [1220, 72, 88], [1480, 56, 44]], enemy: [0.061, 0.199, 1.144, 0.090, 0.148], wins: 3, time: 40, hp: 85 },
  { id: 90, name: "Bos Sembilan", arena: [[400, 56, 88], [620, 64, 44], [880, 56, 88], [1120, 72, 44], [1380, 64, 88], [1540, 56, 44]], enemy: [0.060, 0.198, 1.146, 0.090, 0.146], wins: 3, time: 40, hp: 85, mods: ["noInitiative", "toughCrates"] },

  /* Tier 10 - 91-100: final density, player HP 80 in the last five. */
  { id: 91, name: "Gerbang Akhir", arena: [[400, 56, 44], [620, 64, 88], [880, 56, 44], [1120, 72, 88], [1380, 64, 44], [1540, 56, 88]], enemy: [0.059, 0.197, 1.148, 0.090, 0.144], wins: 3, time: 40, hp: 85 },
  { id: 92, name: "Duel Terakhir", arena: [[420, 64, 88], [700, 56, 44], [960, 72, 88], [1220, 56, 44], [1400, 64, 88], [1560, 40, 44]], enemy: [0.058, 0.196, 1.15, 0.090, 0.142], wins: 3, time: 40, hp: 85 },
  { id: 93, name: "Baja Putih", arena: [[400, 72, 44], [660, 56, 88], [920, 64, 44], [1180, 72, 88], [1440, 56, 44], [1560, 40, 88]], enemy: [0.057, 0.195, 1.152, 0.090, 0.140], wins: 3, time: 40, hp: 85 },
  { id: 94, name: "Kubu Raksasa", arena: [[400, 48, 44], [520, 56, 88], [660, 48, 44], [800, 64, 88], [960, 48, 44], [1120, 64, 88], [1280, 56, 44]], enemy: [0.056, 0.194, 1.154, 0.090, 0.138], wins: 3, time: 40, hp: 85 },
  { id: 95, name: "Tanpa Ampun", arena: [[400, 56, 88], [540, 48, 44], [680, 64, 88], [840, 48, 44], [980, 64, 88], [1140, 48, 44], [1280, 56, 88]], enemy: [0.055, 0.193, 1.156, 0.090, 0.136], wins: 3, time: 40, hp: 85, mods: ["botFirst", "toughCrates"] },
  { id: 96, name: "Pilar Terakhir", arena: [[420, 48, 44], [540, 56, 88], [700, 48, 44], [820, 64, 88], [980, 48, 44], [1100, 64, 88], [1260, 56, 44]], enemy: [0.054, 0.192, 1.158, 0.090, 0.134], wins: 3, time: 40, hp: 80 },
  { id: 97, name: "Zona Finis", arena: [[400, 64, 88], [560, 48, 44], [700, 56, 88], [860, 48, 44], [1000, 64, 88], [1160, 48, 44], [1300, 56, 88]], enemy: [0.053, 0.191, 1.16, 0.090, 0.132], wins: 3, time: 40, hp: 80 },
  { id: 98, name: "Legenda", arena: [[440, 48, 44], [560, 56, 88], [720, 48, 44], [840, 64, 88], [1000, 48, 44], [1120, 64, 88], [1280, 56, 44]], enemy: [0.052, 0.190, 1.162, 0.090, 0.130], wins: 3, time: 40, hp: 80 },
  { id: 99, name: "Juara 99", arena: [[400, 56, 44], [540, 64, 88], [700, 48, 44], [840, 56, 88], [980, 64, 44], [1120, 48, 88], [1260, 56, 44]], enemy: [0.051, 0.189, 1.164, 0.090, 0.128], wins: 3, time: 40, hp: 80 },
  { id: 100, name: "Sang Juara 100", arena: [[400, 48, 88], [520, 56, 44], [660, 48, 88], [780, 64, 44], [920, 48, 88], [1040, 64, 44], [1180, 56, 88]], enemy: [0.050, 0.188, 1.166, 0.090, 0.126], wins: 3, time: 40, hp: 80, mods: ["botFirst", "toughCrates", "noInitiative"] },
];

function toLevel(spec: LegacyLevelSpec): StickmanShooterLevel {
  const enemy: EnemyTuning = {
    err: spec.enemy[0],
    cd: spec.enemy[1],
    spd: spec.enemy[2],
    dodge: spec.enemy[3],
    react: spec.enemy[4],
  };
  return {
    id: spec.id,
    name: spec.name,
    arena: arenaFromSpec(spec.arena, spec.id),
    enemy,
    target: { wins: spec.wins, time: spec.time },
    playerHp: spec.hp ?? 100,
    mods: spec.mods ? [...spec.mods] : [],
  };
}

export const CAMPAIGN_LEVELS = 100;

export const stickmanShooterCampaign: LevelCampaign<StickmanShooterLevel> = {
  gameId: "stickman-shooter",
  levels: staticLevels("stickman-shooter", LEGACY_LEVELS.map(toLevel), {
    difficulty: (index) => Math.min(10, 1 + Math.floor((index - 1) / 10)),
  }),
  generate(index) {
    return {
      id: `stickman-shooter-${index}`,
      index,
      difficulty: 10,
      data: generateEndlessLevel(index),
    };
  },
};

export function levelConfig(index: number): StickmanShooterLevel {
  const n = clampLevel(index);
  const level = getLevel(stickmanShooterCampaign, n).data;
  /* Every 10th campaign duel is a boss: more HP, a sharper bot and a crown. */
  if (n <= CAMPAIGN_LEVELS && n % 10 === 0) {
    return {
      ...level,
      name: `${level.name} \u2014 BOSS`,
      boss: true,
      enemyHp: 180,
      enemy: {
        ...level.enemy,
        cd: Math.max(0.18, level.enemy.cd - 0.04),
        spd: Math.min(1.35, level.enemy.spd + 0.08),
      },
    };
  }
  return level;
}

export function isEndless(index: number): boolean {
  return index > CAMPAIGN_LEVELS;
}

/** Legacy HUD label: "7/100" during the campaign, "104+" past it. */
export function levelLabel(index: number): string {
  return index > CAMPAIGN_LEVELS ? `${index}+` : `${index}/${CAMPAIGN_LEVELS}`;
}

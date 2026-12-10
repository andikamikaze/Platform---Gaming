/*
 * Campaign data for arena-battle. Levels 1-100 are the legacy handcrafted
 * tuning table from Gaming/arena-battle.js (verbatim); 101+ is the legacy
 * deterministic endless generator (seeded by level number, never Math.random()).
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import {
  type ArenaLevel,
  clampLevel,
  generateCampaignLevel,
} from "./logic";

export const CAMPAIGN_LEVELS = 100;

/* Ported verbatim from Gaming/arena-battle.js (100 handcrafted levels). */
const LEGACY_LEVELS: readonly ArenaLevel[] = [
  { id: 1, name: "Pemanasan", arena: 0, ai: 0, roundLen: 75, roundsToWin: 1, ballMult: 1, enemyHp: 0.82, enemySpd: 0.88, enemyDmg: 0.9, barrierHp: 1, scoreToWin: 1, foe: [1, 3] },
  { id: 2, name: "Tekanan Awal", arena: 1, ai: 0, roundLen: 75, roundsToWin: 1, ballMult: 1, enemyHp: 0.82, enemySpd: 0.88, enemyDmg: 0.9, barrierHp: 1, scoreToWin: 1, foe: [0, 2] },
  { id: 3, name: "Sayap Cepat", arena: 2, ai: 0, roundLen: 75, roundsToWin: 1, ballMult: 1, enemyHp: 0.83, enemySpd: 0.88, enemyDmg: 0.91, barrierHp: 1, scoreToWin: 1, foe: [2, 3] },
  { id: 4, name: "Benteng Kiri", arena: 3, ai: 0, roundLen: 75, roundsToWin: 1, ballMult: 1, enemyHp: 0.83, enemySpd: 0.89, enemyDmg: 0.91, barrierHp: 1, scoreToWin: 1, foe: [0, 1] },
  { id: 5, name: "Gawang Sempit", arena: 4, ai: 0, roundLen: 75, roundsToWin: 1, ballMult: 1, enemyHp: 0.84, enemySpd: 0.89, enemyDmg: 0.91, barrierHp: 1, scoreToWin: 1, foe: [1, 2] },
  { id: 6, name: "Serangan Balik", arena: 5, ai: 0, roundLen: 75, roundsToWin: 1, ballMult: 1, enemyHp: 0.84, enemySpd: 0.89, enemyDmg: 0.92, barrierHp: 1, scoreToWin: 1, foe: [0, 3] },
  { id: 7, name: "Ritme Panas", arena: 0, ai: 0, roundLen: 75, roundsToWin: 1, ballMult: 1, enemyHp: 0.85, enemySpd: 0.89, enemyDmg: 0.92, barrierHp: 1, scoreToWin: 1, foe: [1, 3] },
  { id: 8, name: "Lini Tengah", arena: 1, ai: 0, roundLen: 75, roundsToWin: 1, ballMult: 1, enemyHp: 0.85, enemySpd: 0.9, enemyDmg: 0.92, barrierHp: 1, scoreToWin: 1, foe: [0, 2] },
  { id: 9, name: "Tembok Baja", arena: 2, ai: 0, roundLen: 75, roundsToWin: 1, ballMult: 1, enemyHp: 0.86, enemySpd: 0.9, enemyDmg: 0.93, barrierHp: 1, scoreToWin: 1, foe: [2, 3] },
  { id: 10, name: "Ujian Derby", arena: 3, ai: 0, roundLen: 75, roundsToWin: 1, ballMult: 1, enemyHp: 0.86, enemySpd: 0.9, enemyDmg: 0.93, barrierHp: 1, scoreToWin: 1, foe: [0, 1] },
  { id: 11, name: "Hexa Drill", arena: 4, ai: 0, roundLen: 75, roundsToWin: 2, ballMult: 1, enemyHp: 0.87, enemySpd: 0.9, enemyDmg: 0.94, barrierHp: 1, scoreToWin: 1, foe: [1, 2] },
  { id: 12, name: "Lorong Sempit", arena: 5, ai: 0, roundLen: 75, roundsToWin: 2, ballMult: 1, enemyHp: 0.87, enemySpd: 0.9, enemyDmg: 0.94, barrierHp: 1, scoreToWin: 1, foe: [0, 3] },
  { id: 13, name: "Sudut Tajam", arena: 0, ai: 0, roundLen: 75, roundsToWin: 2, ballMult: 1, enemyHp: 0.87, enemySpd: 0.91, enemyDmg: 0.94, barrierHp: 1, scoreToWin: 1, foe: [1, 3] },
  { id: 14, name: "Bola Liar", arena: 1, ai: 0, roundLen: 75, roundsToWin: 2, ballMult: 1, enemyHp: 0.88, enemySpd: 0.91, enemyDmg: 0.95, barrierHp: 1, scoreToWin: 1, foe: [0, 2] },
  { id: 15, name: "Penjaga Gawang", arena: 2, ai: 0, roundLen: 75, roundsToWin: 2, ballMult: 1, enemyHp: 0.88, enemySpd: 0.91, enemyDmg: 0.95, barrierHp: 1, scoreToWin: 1, foe: [2, 3] },
  { id: 16, name: "Tempo Cepat", arena: 3, ai: 0, roundLen: 70, roundsToWin: 2, ballMult: 1, enemyHp: 0.89, enemySpd: 0.91, enemyDmg: 0.95, barrierHp: 1, scoreToWin: 1, foe: [0, 1] },
  { id: 17, name: "Counter Strike", arena: 4, ai: 0, roundLen: 70, roundsToWin: 2, ballMult: 1, enemyHp: 0.89, enemySpd: 0.92, enemyDmg: 0.96, barrierHp: 1, scoreToWin: 1, foe: [1, 2] },
  { id: 18, name: "Pukul Balik", arena: 5, ai: 0, roundLen: 70, roundsToWin: 2, ballMult: 1, enemyHp: 0.9, enemySpd: 0.92, enemyDmg: 0.96, barrierHp: 1, scoreToWin: 1, foe: [0, 3] },
  { id: 19, name: "Midfield War", arena: 0, ai: 0, roundLen: 70, roundsToWin: 2, ballMult: 1, enemyHp: 0.9, enemySpd: 0.92, enemyDmg: 0.96, barrierHp: 1, scoreToWin: 1, foe: [1, 3] },
  { id: 20, name: "Ronde Ganda", arena: 1, ai: 0, roundLen: 70, roundsToWin: 2, ballMult: 1, enemyHp: 0.91, enemySpd: 0.92, enemyDmg: 0.97, barrierHp: 1, scoreToWin: 1, foe: [0, 2] },
  { id: 21, name: "Arena Besar", arena: 2, ai: 1, roundLen: 70, roundsToWin: 2, ballMult: 1, enemyHp: 0.91, enemySpd: 0.92, enemyDmg: 0.97, barrierHp: 1, scoreToWin: 1, foe: [2, 3] },
  { id: 22, name: "Hantaman Keras", arena: 3, ai: 1, roundLen: 70, roundsToWin: 2, ballMult: 1, enemyHp: 0.92, enemySpd: 0.93, enemyDmg: 0.97, barrierHp: 1, scoreToWin: 1, foe: [0, 1] },
  { id: 23, name: "Serbu Cepat", arena: 4, ai: 1, roundLen: 70, roundsToWin: 2, ballMult: 1, enemyHp: 0.92, enemySpd: 0.93, enemyDmg: 0.98, barrierHp: 1, scoreToWin: 1, foe: [1, 2] },
  { id: 24, name: "Tahan Benteng", arena: 5, ai: 1, roundLen: 70, roundsToWin: 2, ballMult: 1, enemyHp: 0.92, enemySpd: 0.93, enemyDmg: 0.98, barrierHp: 1, scoreToWin: 1, foe: [0, 3] },
  { id: 25, name: "Duel Kiri", arena: 0, ai: 1, roundLen: 70, roundsToWin: 2, ballMult: 1, enemyHp: 0.93, enemySpd: 0.93, enemyDmg: 0.98, barrierHp: 1, scoreToWin: 1, foe: [1, 3] },
  { id: 26, name: "Duel Kanan", arena: 1, ai: 1, roundLen: 70, roundsToWin: 2, ballMult: 1, enemyHp: 0.93, enemySpd: 0.94, enemyDmg: 0.99, barrierHp: 1, scoreToWin: 1, foe: [0, 2] },
  { id: 27, name: "Tiga Sentuhan", arena: 2, ai: 1, roundLen: 70, roundsToWin: 2, ballMult: 1, enemyHp: 0.94, enemySpd: 0.94, enemyDmg: 0.99, barrierHp: 1, scoreToWin: 1, foe: [2, 3] },
  { id: 28, name: "Kejar Bola", arena: 3, ai: 1, roundLen: 70, roundsToWin: 2, ballMult: 1, enemyHp: 0.94, enemySpd: 0.94, enemyDmg: 1, barrierHp: 1, scoreToWin: 1, foe: [0, 1] },
  { id: 29, name: "Tekanan Penuh", arena: 4, ai: 1, roundLen: 70, roundsToWin: 2, ballMult: 1, enemyHp: 0.95, enemySpd: 0.94, enemyDmg: 1, barrierHp: 1, scoreToWin: 1, foe: [1, 2] },
  { id: 30, name: "Final Pemula", arena: 5, ai: 1, roundLen: 70, roundsToWin: 2, ballMult: 1, enemyHp: 0.95, enemySpd: 0.94, enemyDmg: 1, barrierHp: 1, scoreToWin: 1, foe: [0, 3] },
  { id: 31, name: "Langkah Pro", arena: 0, ai: 1, roundLen: 70, roundsToWin: 2, ballMult: 1, enemyHp: 0.96, enemySpd: 0.95, enemyDmg: 1.01, barrierHp: 1.01, scoreToWin: 1, foe: [1, 3] },
  { id: 32, name: "Jalur Hex", arena: 1, ai: 1, roundLen: 70, roundsToWin: 2, ballMult: 1, enemyHp: 0.96, enemySpd: 0.95, enemyDmg: 1.01, barrierHp: 1.02, scoreToWin: 1, foe: [0, 2] },
  { id: 33, name: "Tapal Kuda", arena: 2, ai: 1, roundLen: 70, roundsToWin: 2, ballMult: 1, enemyHp: 0.97, enemySpd: 0.95, enemyDmg: 1.01, barrierHp: 1.02, scoreToWin: 1, foe: [2, 3] },
  { id: 34, name: "Kaca Sempit", arena: 3, ai: 1, roundLen: 70, roundsToWin: 2, ballMult: 1, enemyHp: 0.97, enemySpd: 0.95, enemyDmg: 1.02, barrierHp: 1.03, scoreToWin: 1, foe: [0, 1] },
  { id: 35, name: "Sabuk Besi", arena: 4, ai: 1, roundLen: 70, roundsToWin: 2, ballMult: 1, enemyHp: 0.97, enemySpd: 0.96, enemyDmg: 1.02, barrierHp: 1.04, scoreToWin: 1, foe: [1, 2] },
  { id: 36, name: "Bola Panas", arena: 5, ai: 1, roundLen: 70, roundsToWin: 2, ballMult: 1, enemyHp: 0.98, enemySpd: 0.96, enemyDmg: 1.02, barrierHp: 1.05, scoreToWin: 1, foe: [0, 3] },
  { id: 37, name: "Gempuran", arena: 0, ai: 1, roundLen: 70, roundsToWin: 2, ballMult: 1, enemyHp: 0.98, enemySpd: 0.96, enemyDmg: 1.03, barrierHp: 1.06, scoreToWin: 1, foe: [1, 3] },
  { id: 38, name: "Tahan Banting", arena: 1, ai: 1, roundLen: 70, roundsToWin: 2, ballMult: 1, enemyHp: 0.99, enemySpd: 0.96, enemyDmg: 1.03, barrierHp: 1.06, scoreToWin: 1, foe: [0, 2] },
  { id: 39, name: "Serangan Sayap", arena: 2, ai: 1, roundLen: 70, roundsToWin: 2, ballMult: 1, enemyHp: 0.99, enemySpd: 0.96, enemyDmg: 1.03, barrierHp: 1.07, scoreToWin: 1, foe: [2, 3] },
  { id: 40, name: "Ujian Ganda", arena: 3, ai: 1, roundLen: 70, roundsToWin: 2, ballMult: 1, enemyHp: 1, enemySpd: 0.97, enemyDmg: 1.04, barrierHp: 1.08, scoreToWin: 1, foe: [0, 1] },
  { id: 41, name: "Pusat Bara", arena: 4, ai: 1, roundLen: 65, roundsToWin: 2, ballMult: 1, enemyHp: 1, enemySpd: 0.97, enemyDmg: 1.04, barrierHp: 1.09, scoreToWin: 1, foe: [1, 2] },
  { id: 42, name: "Siku Ketat", arena: 5, ai: 1, roundLen: 65, roundsToWin: 2, ballMult: 1, enemyHp: 1.01, enemySpd: 0.97, enemyDmg: 1.04, barrierHp: 1.1, scoreToWin: 1, foe: [0, 3] },
  { id: 43, name: "Laga Cepat", arena: 0, ai: 1, roundLen: 65, roundsToWin: 2, ballMult: 1, enemyHp: 1.01, enemySpd: 0.97, enemyDmg: 1.05, barrierHp: 1.1, scoreToWin: 1, foe: [1, 3] },
  { id: 44, name: "Pertahanan Rapat", arena: 1, ai: 1, roundLen: 65, roundsToWin: 2, ballMult: 1, enemyHp: 1.02, enemySpd: 0.98, enemyDmg: 1.05, barrierHp: 1.11, scoreToWin: 1, foe: [0, 2] },
  { id: 45, name: "Skor Cepat", arena: 2, ai: 1, roundLen: 65, roundsToWin: 2, ballMult: 1, enemyHp: 1.02, enemySpd: 0.98, enemyDmg: 1.06, barrierHp: 1.12, scoreToWin: 1, foe: [2, 3] },
  { id: 46, name: "Benturan", arena: 3, ai: 1, roundLen: 65, roundsToWin: 2, ballMult: 1, enemyHp: 1.02, enemySpd: 0.98, enemyDmg: 1.06, barrierHp: 1.13, scoreToWin: 1, foe: [0, 1] },
  { id: 47, name: "Misi Sulit", arena: 4, ai: 1, roundLen: 65, roundsToWin: 2, ballMult: 1, enemyHp: 1.03, enemySpd: 0.98, enemyDmg: 1.06, barrierHp: 1.14, scoreToWin: 1, foe: [1, 2] },
  { id: 48, name: "Gawang Kecil?", arena: 5, ai: 1, roundLen: 65, roundsToWin: 2, ballMult: 1, enemyHp: 1.03, enemySpd: 0.98, enemyDmg: 1.07, barrierHp: 1.14, scoreToWin: 1, foe: [0, 3] },
  { id: 49, name: "Ritme Brutal", arena: 0, ai: 1, roundLen: 65, roundsToWin: 2, ballMult: 1, enemyHp: 1.04, enemySpd: 0.99, enemyDmg: 1.07, barrierHp: 1.15, scoreToWin: 1, foe: [1, 3] },
  { id: 50, name: "Ujian Veteran", arena: 1, ai: 1, roundLen: 65, roundsToWin: 2, ballMult: 1, enemyHp: 1.04, enemySpd: 0.99, enemyDmg: 1.07, barrierHp: 1.16, scoreToWin: 1, foe: [0, 2] },
  { id: 51, name: "Arena Master", arena: 2, ai: 1, roundLen: 65, roundsToWin: 2, ballMult: 1, enemyHp: 1.05, enemySpd: 0.99, enemyDmg: 1.08, barrierHp: 1.17, scoreToWin: 1, foe: [2, 3] },
  { id: 52, name: "Badai Merah", arena: 3, ai: 1, roundLen: 65, roundsToWin: 2, ballMult: 1.01, enemyHp: 1.05, enemySpd: 0.99, enemyDmg: 1.08, barrierHp: 1.18, scoreToWin: 1, foe: [0, 1] },
  { id: 53, name: "Badai Cyan", arena: 4, ai: 1, roundLen: 65, roundsToWin: 2, ballMult: 1.01, enemyHp: 1.06, enemySpd: 1, enemyDmg: 1.08, barrierHp: 1.18, scoreToWin: 1, foe: [1, 2] },
  { id: 54, name: "Benteng Hex", arena: 5, ai: 1, roundLen: 65, roundsToWin: 2, ballMult: 1.02, enemyHp: 1.06, enemySpd: 1, enemyDmg: 1.09, barrierHp: 1.19, scoreToWin: 1, foe: [0, 3] },
  { id: 55, name: "Palu Baja", arena: 0, ai: 1, roundLen: 65, roundsToWin: 2, ballMult: 1.02, enemyHp: 1.07, enemySpd: 1, enemyDmg: 1.09, barrierHp: 1.2, scoreToWin: 1, foe: [1, 3] },
  { id: 56, name: "Kilat Arena", arena: 1, ai: 1, roundLen: 65, roundsToWin: 2, ballMult: 1.02, enemyHp: 1.07, enemySpd: 1, enemyDmg: 1.09, barrierHp: 1.21, scoreToWin: 1, foe: [0, 2] },
  { id: 57, name: "Penjepit", arena: 2, ai: 1, roundLen: 65, roundsToWin: 2, ballMult: 1.03, enemyHp: 1.07, enemySpd: 1, enemyDmg: 1.1, barrierHp: 1.22, scoreToWin: 1, foe: [2, 3] },
  { id: 58, name: "Lorong Maut", arena: 3, ai: 1, roundLen: 65, roundsToWin: 2, ballMult: 1.03, enemyHp: 1.08, enemySpd: 1.01, enemyDmg: 1.1, barrierHp: 1.22, scoreToWin: 1, foe: [0, 1] },
  { id: 59, name: "Tembok Ganda", arena: 4, ai: 1, roundLen: 65, roundsToWin: 2, ballMult: 1.04, enemyHp: 1.08, enemySpd: 1.01, enemyDmg: 1.11, barrierHp: 1.23, scoreToWin: 1, foe: [1, 2] },
  { id: 60, name: "Target Juara", arena: 5, ai: 1, roundLen: 65, roundsToWin: 2, ballMult: 1.04, enemyHp: 1.09, enemySpd: 1.01, enemyDmg: 1.11, barrierHp: 1.24, scoreToWin: 1, foe: [0, 3] },
  { id: 61, name: "Elite 61", arena: 0, ai: 2, roundLen: 65, roundsToWin: 2, ballMult: 1.04, enemyHp: 1.09, enemySpd: 1.01, enemyDmg: 1.11, barrierHp: 1.25, scoreToWin: 1, foe: [1, 3] },
  { id: 62, name: "Elite 62", arena: 1, ai: 2, roundLen: 65, roundsToWin: 2, ballMult: 1.05, enemyHp: 1.1, enemySpd: 1.02, enemyDmg: 1.12, barrierHp: 1.26, scoreToWin: 1, foe: [0, 2] },
  { id: 63, name: "Elite 63", arena: 2, ai: 2, roundLen: 65, roundsToWin: 2, ballMult: 1.05, enemyHp: 1.1, enemySpd: 1.02, enemyDmg: 1.12, barrierHp: 1.26, scoreToWin: 1, foe: [2, 3] },
  { id: 64, name: "Elite 64", arena: 3, ai: 2, roundLen: 65, roundsToWin: 2, ballMult: 1.06, enemyHp: 1.11, enemySpd: 1.02, enemyDmg: 1.12, barrierHp: 1.27, scoreToWin: 1, foe: [0, 1] },
  { id: 65, name: "Elite 65", arena: 4, ai: 2, roundLen: 65, roundsToWin: 2, ballMult: 1.06, enemyHp: 1.11, enemySpd: 1.02, enemyDmg: 1.13, barrierHp: 1.28, scoreToWin: 1, foe: [1, 2] },
  { id: 66, name: "Elite 66", arena: 5, ai: 2, roundLen: 65, roundsToWin: 2, ballMult: 1.06, enemyHp: 1.12, enemySpd: 1.02, enemyDmg: 1.13, barrierHp: 1.29, scoreToWin: 1, foe: [0, 3] },
  { id: 67, name: "Elite 67", arena: 0, ai: 2, roundLen: 65, roundsToWin: 2, ballMult: 1.07, enemyHp: 1.12, enemySpd: 1.03, enemyDmg: 1.13, barrierHp: 1.3, scoreToWin: 1, foe: [1, 3] },
  { id: 68, name: "Elite 68", arena: 1, ai: 2, roundLen: 65, roundsToWin: 2, ballMult: 1.07, enemyHp: 1.12, enemySpd: 1.03, enemyDmg: 1.14, barrierHp: 1.3, scoreToWin: 1, foe: [0, 2] },
  { id: 69, name: "Elite 69", arena: 2, ai: 2, roundLen: 65, roundsToWin: 2, ballMult: 1.08, enemyHp: 1.13, enemySpd: 1.03, enemyDmg: 1.14, barrierHp: 1.31, scoreToWin: 1, foe: [2, 3] },
  { id: 70, name: "Elite 70", arena: 3, ai: 2, roundLen: 65, roundsToWin: 2, ballMult: 1.08, enemyHp: 1.13, enemySpd: 1.03, enemyDmg: 1.14, barrierHp: 1.32, scoreToWin: 1, foe: [0, 1] },
  { id: 71, name: "Master 71", arena: 4, ai: 2, roundLen: 65, roundsToWin: 2, ballMult: 1.08, enemyHp: 1.14, enemySpd: 1.04, enemyDmg: 1.15, barrierHp: 1.33, scoreToWin: 1, foe: [1, 2] },
  { id: 72, name: "Master 72", arena: 5, ai: 2, roundLen: 65, roundsToWin: 2, ballMult: 1.09, enemyHp: 1.14, enemySpd: 1.04, enemyDmg: 1.15, barrierHp: 1.34, scoreToWin: 1, foe: [0, 3] },
  { id: 73, name: "Master 73", arena: 0, ai: 2, roundLen: 65, roundsToWin: 2, ballMult: 1.09, enemyHp: 1.15, enemySpd: 1.04, enemyDmg: 1.15, barrierHp: 1.34, scoreToWin: 1, foe: [1, 3] },
  { id: 74, name: "Master 74", arena: 1, ai: 2, roundLen: 65, roundsToWin: 2, ballMult: 1.1, enemyHp: 1.15, enemySpd: 1.04, enemyDmg: 1.16, barrierHp: 1.35, scoreToWin: 1, foe: [0, 2] },
  { id: 75, name: "Master 75", arena: 2, ai: 2, roundLen: 65, roundsToWin: 2, ballMult: 1.1, enemyHp: 1.16, enemySpd: 1.04, enemyDmg: 1.16, barrierHp: 1.36, scoreToWin: 1, foe: [2, 3] },
  { id: 76, name: "Master 76", arena: 3, ai: 2, roundLen: 60, roundsToWin: 2, ballMult: 1.1, enemyHp: 1.16, enemySpd: 1.05, enemyDmg: 1.17, barrierHp: 1.37, scoreToWin: 1, foe: [0, 1] },
  { id: 77, name: "Master 77", arena: 4, ai: 2, roundLen: 60, roundsToWin: 2, ballMult: 1.11, enemyHp: 1.17, enemySpd: 1.05, enemyDmg: 1.17, barrierHp: 1.38, scoreToWin: 1, foe: [1, 2] },
  { id: 78, name: "Master 78", arena: 5, ai: 2, roundLen: 60, roundsToWin: 2, ballMult: 1.11, enemyHp: 1.17, enemySpd: 1.05, enemyDmg: 1.17, barrierHp: 1.38, scoreToWin: 1, foe: [0, 3] },
  { id: 79, name: "Master 79", arena: 0, ai: 2, roundLen: 60, roundsToWin: 2, ballMult: 1.12, enemyHp: 1.17, enemySpd: 1.05, enemyDmg: 1.18, barrierHp: 1.39, scoreToWin: 1, foe: [1, 3] },
  { id: 80, name: "Master 80", arena: 1, ai: 2, roundLen: 60, roundsToWin: 2, ballMult: 1.12, enemyHp: 1.18, enemySpd: 1.06, enemyDmg: 1.18, barrierHp: 1.4, scoreToWin: 1, foe: [0, 2] },
  { id: 81, name: "Legends 81", arena: 2, ai: 2, roundLen: 60, roundsToWin: 2, ballMult: 1.12, enemyHp: 1.18, enemySpd: 1.06, enemyDmg: 1.18, barrierHp: 1.41, scoreToWin: 1, foe: [2, 3] },
  { id: 82, name: "Legends 82", arena: 3, ai: 2, roundLen: 60, roundsToWin: 2, ballMult: 1.13, enemyHp: 1.19, enemySpd: 1.06, enemyDmg: 1.19, barrierHp: 1.42, scoreToWin: 1, foe: [0, 1] },
  { id: 83, name: "Legends 83", arena: 4, ai: 2, roundLen: 60, roundsToWin: 2, ballMult: 1.13, enemyHp: 1.19, enemySpd: 1.06, enemyDmg: 1.19, barrierHp: 1.42, scoreToWin: 1, foe: [1, 2] },
  { id: 84, name: "Legends 84", arena: 5, ai: 2, roundLen: 60, roundsToWin: 2, ballMult: 1.14, enemyHp: 1.2, enemySpd: 1.06, enemyDmg: 1.19, barrierHp: 1.43, scoreToWin: 1, foe: [0, 3] },
  { id: 85, name: "Legends 85", arena: 0, ai: 2, roundLen: 60, roundsToWin: 2, ballMult: 1.14, enemyHp: 1.2, enemySpd: 1.07, enemyDmg: 1.2, barrierHp: 1.44, scoreToWin: 1, foe: [1, 3] },
  { id: 86, name: "Legends 86", arena: 1, ai: 2, roundLen: 60, roundsToWin: 2, ballMult: 1.14, enemyHp: 1.21, enemySpd: 1.07, enemyDmg: 1.2, barrierHp: 1.45, scoreToWin: 1, foe: [0, 2] },
  { id: 87, name: "Legends 87", arena: 2, ai: 2, roundLen: 60, roundsToWin: 2, ballMult: 1.15, enemyHp: 1.21, enemySpd: 1.07, enemyDmg: 1.2, barrierHp: 1.46, scoreToWin: 1, foe: [2, 3] },
  { id: 88, name: "Legends 88", arena: 3, ai: 2, roundLen: 60, roundsToWin: 2, ballMult: 1.15, enemyHp: 1.22, enemySpd: 1.07, enemyDmg: 1.21, barrierHp: 1.46, scoreToWin: 1, foe: [0, 1] },
  { id: 89, name: "Legends 89", arena: 4, ai: 2, roundLen: 60, roundsToWin: 2, ballMult: 1.16, enemyHp: 1.22, enemySpd: 1.08, enemyDmg: 1.21, barrierHp: 1.47, scoreToWin: 1, foe: [1, 2] },
  { id: 90, name: "Legends 90", arena: 5, ai: 2, roundLen: 60, roundsToWin: 2, ballMult: 1.16, enemyHp: 1.22, enemySpd: 1.08, enemyDmg: 1.21, barrierHp: 1.48, scoreToWin: 1, foe: [0, 3] },
  { id: 91, name: "Final 91", arena: 0, ai: 2, roundLen: 60, roundsToWin: 2, ballMult: 1.16, enemyHp: 1.23, enemySpd: 1.08, enemyDmg: 1.22, barrierHp: 1.49, scoreToWin: 1, foe: [1, 3] },
  { id: 92, name: "Final 92", arena: 1, ai: 2, roundLen: 60, roundsToWin: 2, ballMult: 1.17, enemyHp: 1.23, enemySpd: 1.08, enemyDmg: 1.22, barrierHp: 1.5, scoreToWin: 1, foe: [0, 2] },
  { id: 93, name: "Final 93", arena: 2, ai: 2, roundLen: 60, roundsToWin: 2, ballMult: 1.17, enemyHp: 1.24, enemySpd: 1.08, enemyDmg: 1.23, barrierHp: 1.5, scoreToWin: 1, foe: [2, 3] },
  { id: 94, name: "Final 94", arena: 3, ai: 2, roundLen: 60, roundsToWin: 2, ballMult: 1.18, enemyHp: 1.24, enemySpd: 1.09, enemyDmg: 1.23, barrierHp: 1.51, scoreToWin: 1, foe: [0, 1] },
  { id: 95, name: "Final 95", arena: 4, ai: 2, roundLen: 60, roundsToWin: 2, ballMult: 1.18, enemyHp: 1.25, enemySpd: 1.09, enemyDmg: 1.23, barrierHp: 1.52, scoreToWin: 1, foe: [1, 2] },
  { id: 96, name: "Final 96", arena: 5, ai: 2, roundLen: 60, roundsToWin: 2, ballMult: 1.18, enemyHp: 1.25, enemySpd: 1.09, enemyDmg: 1.24, barrierHp: 1.53, scoreToWin: 1, foe: [0, 3] },
  { id: 97, name: "Final 97", arena: 0, ai: 2, roundLen: 60, roundsToWin: 2, ballMult: 1.19, enemyHp: 1.26, enemySpd: 1.09, enemyDmg: 1.24, barrierHp: 1.54, scoreToWin: 1, foe: [1, 3] },
  { id: 98, name: "Final 98", arena: 1, ai: 2, roundLen: 60, roundsToWin: 2, ballMult: 1.19, enemyHp: 1.26, enemySpd: 1.1, enemyDmg: 1.24, barrierHp: 1.54, scoreToWin: 1, foe: [0, 2] },
  { id: 99, name: "Final 99", arena: 2, ai: 2, roundLen: 60, roundsToWin: 2, ballMult: 1.2, enemyHp: 1.27, enemySpd: 1.1, enemyDmg: 1.25, barrierHp: 1.55, scoreToWin: 1, foe: [2, 3] },
  { id: 100, name: "Grand Final", arena: 3, ai: 2, roundLen: 60, roundsToWin: 2, ballMult: 1.2, enemyHp: 1.27, enemySpd: 1.1, enemyDmg: 1.25, barrierHp: 1.56, scoreToWin: 1, foe: [0, 1] },
];

function difficultyFor(index: number): number {
  return Math.max(1, Math.min(10, 1 + Math.floor((index - 1) / 10)));
}

export const arenaBattleCampaign: LevelCampaign<ArenaLevel> = {
  gameId: "arena-battle",
  levels: staticLevels("arena-battle", LEGACY_LEVELS, { difficulty: difficultyFor }),
  generate(index) {
    const level = generateCampaignLevel(index);
    return {
      id: `arena-battle-${index}`,
      index,
      difficulty: 10,
      data: level,
    };
  },
};

export function levelConfig(index: number): ArenaLevel {
  return getLevel(arenaBattleCampaign, clampLevel(index)).data;
}

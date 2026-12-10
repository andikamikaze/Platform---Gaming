/*
 * Campaign data for tic-tac-toe. Levels 1-100 are the handcrafted table
 * ported from Gaming/tic-tac-toe.js; 101+ is the legacy deterministic
 * endless generator (seeded LCG, never Math.random()).
 *
 * Level shape: the player is always `mover`, plays the AI of `ai` strength
 * and must find the forced win. The board is 3x3 (core mechanic preserved).
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import {
  type Board,
  type Cell,
  type Player,
  createSeededRandom,
  generatePuzzleFromRng,
} from "./logic";

export type TicTacToeAi = "easy" | "perfect";

export interface TicTacToeLevel {
  name: string;
  /** Nine cells: 0 empty, 1 X, 2 O. */
  board: Board;
  mover: Player;
  ai: TicTacToeAi;
  objective: "win";
}

interface LegacyLevel {
  id: number;
  name: string;
  board: number[];
  mover: number;
  ai: string;
  objective: string;
}

export const CAMPAIGN_LEVELS = 100;

/*
 * Extracted verbatim from the LEVELS table in Gaming/tic-tac-toe.js.
 * Level 2 ("Garis Tengah") shipped with an impossible turn count (O to move
 * with three O marks and only two X marks); two X marks were added on cells
 * 1 and 5 so it is a legal O-to-move position that still keeps O's forced win.
 */
const LEGACY_LEVELS: readonly LegacyLevel[] = [
  { id: 1, name: "Garis Atas", board: [1,1,0,2,2,0,0,0,0], mover: 1, ai: "easy", objective: "win" },
  { id: 2, name: "Garis Tengah", board: [2,1,1,2,2,1,0,1,0], mover: 2, ai: "easy", objective: "win" },
  { id: 3, name: "Diagonal", board: [1,0,2,0,1,0,2,0,0], mover: 1, ai: "easy", objective: "win" },
  { id: 4, name: "Kolom Kiri", board: [1,2,0,1,0,2,0,0,0], mover: 1, ai: "easy", objective: "win" },
  { id: 5, name: "Kolom Tengah", board: [2,1,2,0,1,0,0,0,0], mover: 1, ai: "easy", objective: "win" },
  { id: 6, name: "Tengah Baris", board: [0,2,2,1,0,1,0,0,0], mover: 1, ai: "easy", objective: "win" },
  { id: 7, name: "Diagonal Balik", board: [0,2,0,0,0,0,0,0,1], mover: 1, ai: "easy", objective: "win" },
  { id: 8, name: "Kolom Kanan", board: [0,2,1,0,2,1,0,0,0], mover: 1, ai: "easy", objective: "win" },
  { id: 9, name: "Tangkap Tengah", board: [1,2,1,0,0,0,0,2,0], mover: 1, ai: "easy", objective: "win" },
  { id: 10, name: "Tutup Baris", board: [0,0,2,1,1,0,2,0,0], mover: 1, ai: "easy", objective: "win" },
  { id: 11, name: "Fork Sudut", board: [0,0,2,1,0,0,0,0,0], mover: 1, ai: "easy", objective: "win" },
  { id: 12, name: "Fork Sayap", board: [0,0,2,1,0,0,0,0,0], mover: 1, ai: "easy", objective: "win" },
  { id: 13, name: "Sudut Ganda", board: [0,0,1,0,0,1,2,0,0], mover: 2, ai: "easy", objective: "win" },
  { id: 14, name: "Pancingan", board: [0,2,0,0,1,0,1,0,2], mover: 1, ai: "easy", objective: "win" },
  { id: 15, name: "L Fork", board: [1,0,0,0,1,2,0,0,2], mover: 1, ai: "easy", objective: "win" },
  { id: 16, name: "Jepit Tengah", board: [0,1,0,0,0,0,2,0,0], mover: 1, ai: "easy", objective: "win" },
  { id: 17, name: "Dua Arah", board: [0,0,1,2,1,0,0,0,2], mover: 1, ai: "easy", objective: "win" },
  { id: 18, name: "Tebar Tekanan", board: [1,2,0,0,0,0,0,2,1], mover: 1, ai: "easy", objective: "win" },
  { id: 19, name: "O Menyerang", board: [0,1,0,0,2,0,2,0,1], mover: 1, ai: "easy", objective: "win" },
  { id: 20, name: "Pojok Cerdik", board: [2,0,0,0,2,1,0,1,0], mover: 1, ai: "easy", objective: "win" },
  { id: 21, name: "Uji Sempurna", board: [0,0,0,1,0,0,0,1,2], mover: 2, ai: "perfect", objective: "win" },
  { id: 22, name: "Fork Tenang", board: [0,1,0,1,2,0,0,0,2], mover: 1, ai: "perfect", objective: "win" },
  { id: 23, name: "Sudut Paksa", board: [0,1,0,2,0,0,0,0,0], mover: 1, ai: "perfect", objective: "win" },
  { id: 24, name: "Tengah Emas", board: [0,2,0,0,1,0,1,0,2], mover: 1, ai: "perfect", objective: "win" },
  { id: 25, name: "L Sempurna", board: [1,0,0,0,1,2,0,0,2], mover: 1, ai: "perfect", objective: "win" },
  { id: 26, name: "Penjepit", board: [0,0,0,0,0,1,2,1,0], mover: 2, ai: "perfect", objective: "win" },
  { id: 27, name: "Dua Jalan", board: [0,0,1,2,1,0,0,0,2], mover: 1, ai: "perfect", objective: "win" },
  { id: 28, name: "Tekanan Penuh", board: [1,2,0,0,0,0,0,2,1], mover: 1, ai: "perfect", objective: "win" },
  { id: 29, name: "O Memaksa", board: [0,1,0,0,2,0,2,0,1], mover: 1, ai: "perfect", objective: "win" },
  { id: 30, name: "Pojok Presisi", board: [2,0,0,0,2,1,0,1,0], mover: 1, ai: "perfect", objective: "win" },
  { id: 31, name: "Pembuka Tengah", board: [1,2,2,0,0,1,0,0,0], mover: 1, ai: "perfect", objective: "win" },
  { id: 32, name: "Sudut vs Tengah", board: [2,0,1,2,0,0,0,1,0], mover: 1, ai: "perfect", objective: "win" },
  { id: 33, name: "Sisi vs Tengah", board: [0,0,0,0,1,0,0,2,0], mover: 1, ai: "perfect", objective: "win" },
  { id: 34, name: "Balik Sudut", board: [1,0,2,0,0,0,0,0,0], mover: 1, ai: "perfect", objective: "win" },
  { id: 35, name: "O Membalas", board: [0,0,1,0,0,1,0,2,0], mover: 2, ai: "perfect", objective: "win" },
  { id: 36, name: "Garis Tersembunyi", board: [1,0,2,0,2,0,1,0,0], mover: 1, ai: "perfect", objective: "win" },
  { id: 37, name: "Pancing Tengah", board: [1,0,0,2,0,0,2,1,0], mover: 1, ai: "perfect", objective: "win" },
  { id: 38, name: "Sayap Kiri", board: [0,1,0,2,1,0,0,0,2], mover: 1, ai: "perfect", objective: "win" },
  { id: 39, name: "Sayap Kanan", board: [0,0,2,1,1,0,0,2,0], mover: 1, ai: "perfect", objective: "win" },
  { id: 40, name: "Jebakan Sisi", board: [2,0,0,0,1,0,0,1,2], mover: 1, ai: "perfect", objective: "win" },
  { id: 41, name: "Fork Lanjutan", board: [1,2,0,0,1,0,0,0,2], mover: 1, ai: "perfect", objective: "win" },
  { id: 42, name: "Putar Arah", board: [1,0,0,1,0,0,0,0,2], mover: 2, ai: "perfect", objective: "win" },
  { id: 43, name: "Tangga", board: [0,2,1,0,1,0,2,0,0], mover: 1, ai: "perfect", objective: "win" },
  { id: 44, name: "Silang", board: [0,0,0,1,0,1,0,0,2], mover: 2, ai: "perfect", objective: "win" },
  { id: 45, name: "Kunci Sudut", board: [0,0,1,2,1,0,0,2,0], mover: 1, ai: "perfect", objective: "win" },
  { id: 46, name: "Celah Tengah", board: [1,0,2,2,1,0,0,0,0], mover: 1, ai: "perfect", objective: "win" },
  { id: 47, name: "Tekan Kanan", board: [0,2,0,1,1,2,0,0,0], mover: 1, ai: "perfect", objective: "win" },
  { id: 48, name: "Tekan Kiri", board: [0,2,0,2,1,1,0,0,0], mover: 1, ai: "perfect", objective: "win" },
  { id: 49, name: "Umpan Bawah", board: [0,0,0,1,1,2,0,2,0], mover: 1, ai: "perfect", objective: "win" },
  { id: 50, name: "Separuh Jalan", board: [0,0,0,0,1,2,1,2,0], mover: 1, ai: "perfect", objective: "win" },
  { id: 51, name: "O Mulai", board: [0,0,1,0,0,1,2,0,0], mover: 2, ai: "perfect", objective: "win" },
  { id: 52, name: "O Fork", board: [2,0,1,0,2,0,0,0,1], mover: 1, ai: "perfect", objective: "win" },
  { id: 53, name: "O Diagonal", board: [0,2,0,0,0,1,1,1,2], mover: 2, ai: "perfect", objective: "win" },
  { id: 54, name: "O Sudut", board: [0,0,1,1,2,2,0,0,0], mover: 1, ai: "perfect", objective: "win" },
  { id: 55, name: "O Sayap", board: [0,0,2,1,2,0,0,0,1], mover: 1, ai: "perfect", objective: "win" },
  { id: 56, name: "O Tekanan", board: [1,0,0,2,2,1,0,0,0], mover: 1, ai: "perfect", objective: "win" },
  { id: 57, name: "O Balik", board: [0,0,1,0,2,1,2,0,0], mover: 1, ai: "perfect", objective: "win" },
  { id: 58, name: "O Jepit", board: [1,2,0,0,2,0,0,1,0], mover: 1, ai: "perfect", objective: "win" },
  { id: 59, name: "O Lurus", board: [2,1,1,0,0,0,0,0,0], mover: 2, ai: "perfect", objective: "win" },
  { id: 60, name: "O Puncak", board: [1,0,2,0,2,0,0,1,0], mover: 1, ai: "perfect", objective: "win" },
  { id: 61, name: "Lubang Kecil", board: [1,2,0,0,1,0,2,0,0], mover: 1, ai: "perfect", objective: "win" },
  { id: 62, name: "Titik Buta", board: [0,0,2,1,1,0,0,2,0], mover: 1, ai: "perfect", objective: "win" },
  { id: 63, name: "Gunting", board: [2,0,0,0,1,2,1,0,0], mover: 1, ai: "perfect", objective: "win" },
  { id: 64, name: "Rantai", board: [0,0,0,0,0,0,2,1,1], mover: 2, ai: "perfect", objective: "win" },
  { id: 65, name: "Pojok Dalam", board: [0,2,1,0,1,2,0,0,0], mover: 1, ai: "perfect", objective: "win" },
  { id: 66, name: "Sisi Dalam", board: [0,0,1,1,0,2,0,0,2], mover: 1, ai: "perfect", objective: "win" },
  { id: 67, name: "Putar Balik", board: [0,0,1,2,1,2,0,0,0], mover: 1, ai: "perfect", objective: "win" },
  { id: 68, name: "Buka Jalan", board: [1,0,0,2,1,0,0,2,0], mover: 1, ai: "perfect", objective: "win" },
  { id: 69, name: "Tutup Pintu", board: [0,2,0,0,1,0,1,0,2], mover: 1, ai: "perfect", objective: "win" },
  { id: 70, name: "Mata Panah", board: [0,1,0,2,1,2,0,0,0], mover: 1, ai: "perfect", objective: "win" },
  { id: 71, name: "Empat Sudut", board: [1,0,2,0,0,0,2,0,1], mover: 1, ai: "perfect", objective: "win" },
  { id: 72, name: "Pusat Tekanan", board: [2,0,1,0,1,0,0,0,2], mover: 1, ai: "perfect", objective: "win" },
  { id: 73, name: "Diagonal Ganda", board: [1,2,0,0,0,0,0,2,1], mover: 1, ai: "perfect", objective: "win" },
  { id: 74, name: "Koridor", board: [0,0,1,0,0,1,0,2,0], mover: 2, ai: "perfect", objective: "win" },
  { id: 75, name: "Pisau", board: [2,0,0,1,1,0,0,0,2], mover: 1, ai: "perfect", objective: "win" },
  { id: 76, name: "Cermin", board: [0,0,2,1,1,0,2,0,0], mover: 1, ai: "perfect", objective: "win" },
  { id: 77, name: "Tepi Tajam", board: [0,2,1,0,1,0,0,0,2], mover: 1, ai: "perfect", objective: "win" },
  { id: 78, name: "Siku", board: [2,0,0,1,0,1,0,0,0], mover: 2, ai: "perfect", objective: "win" },
  { id: 79, name: "Tangkap", board: [0,0,0,0,0,0,2,1,1], mover: 2, ai: "perfect", objective: "win" },
  { id: 80, name: "Jalur Emas", board: [0,0,1,2,0,0,0,1,2], mover: 1, ai: "perfect", objective: "win" },
  { id: 81, name: "Akhir Cerdas", board: [1,2,1,2,1,0,0,0,2], mover: 1, ai: "perfect", objective: "win" },
  { id: 82, name: "Satu Nafas", board: [0,0,1,0,0,2,0,1,2], mover: 1, ai: "perfect", objective: "win" },
  { id: 83, name: "Hampir Penuh", board: [1,2,0,0,1,2,2,1,0], mover: 1, ai: "perfect", objective: "win" },
  { id: 84, name: "Pola Langka", board: [2,0,1,1,1,2,0,2,0], mover: 1, ai: "perfect", objective: "win" },
  { id: 85, name: "Ujung Tanduk", board: [0,2,1,2,1,0,0,1,2], mover: 1, ai: "perfect", objective: "win" },
  { id: 86, name: "O Bertahan", board: [0,2,2,0,0,1,1,0,0], mover: 1, ai: "perfect", objective: "win" },
  { id: 87, name: "O Menutup", board: [1,2,0,2,2,1,0,1,0], mover: 1, ai: "perfect", objective: "win" },
  { id: 88, name: "O Presisi", board: [0,0,0,2,0,1,2,1,0], mover: 1, ai: "perfect", objective: "win" },
  { id: 89, name: "Pilih Tepat", board: [0,1,0,2,0,1,2,0,0], mover: 1, ai: "perfect", objective: "win" },
  { id: 90, name: "Langkah Sunyi", board: [1,0,0,0,0,1,0,2,2], mover: 1, ai: "perfect", objective: "win" },
  { id: 91, name: "Master Fork", board: [0,1,0,1,0,0,0,2,2], mover: 1, ai: "perfect", objective: "win" },
  { id: 92, name: "Master Sudut", board: [1,0,0,0,0,1,0,2,2], mover: 1, ai: "perfect", objective: "win" },
  { id: 93, name: "Master Sisi", board: [0,1,0,0,2,0,0,1,0], mover: 2, ai: "perfect", objective: "win" },
  { id: 94, name: "Master O", board: [2,0,0,2,0,1,0,1,0], mover: 1, ai: "perfect", objective: "win" },
  { id: 95, name: "Master Balik", board: [0,0,1,1,0,0,2,2,0], mover: 1, ai: "perfect", objective: "win" },
  { id: 96, name: "Master Tengah", board: [0,2,0,1,1,0,0,0,2], mover: 1, ai: "perfect", objective: "win" },
  { id: 97, name: "Master Tekan", board: [2,0,0,0,1,1,0,2,0], mover: 1, ai: "perfect", objective: "win" },
  { id: 98, name: "Master Jebak", board: [0,0,2,2,1,0,1,0,0], mover: 1, ai: "perfect", objective: "win" },
  { id: 99, name: "Master Akhir", board: [1,2,0,2,1,0,0,0,0], mover: 1, ai: "perfect", objective: "win" },
  { id: 100, name: "Grand Master", board: [0,0,1,0,1,2,2,0,0], mover: 1, ai: "perfect", objective: "win" },
];

function toBoard(cells: readonly number[]): Board {
  return cells.map((value): Cell => (value === 1 || value === 2 ? value : 0));
}

function toLevel(entry: LegacyLevel): TicTacToeLevel {
  return {
    name: entry.name,
    board: toBoard(entry.board),
    mover: entry.mover === 2 ? 2 : 1,
    ai: entry.ai === "easy" ? "easy" : "perfect",
    objective: "win",
  };
}

function difficultyFor(index: number): number {
  return Math.min(10, Math.max(1, 1 + Math.floor((index - 1) / 10)));
}

/**
 * Legacy endless generator, ported 1:1 (LCG seed per level, deeper forced
 * wins as the tier grows, perfect AI).
 */
export function generateEndlessLevel(levelNumber: number): TicTacToeLevel {
  const random = createSeededRandom((levelNumber * 2654435761) >>> 0);
  const minPlies = Math.min(7, 3 + Math.floor((levelNumber - CAMPAIGN_LEVELS) / 25));
  const puzzle = generatePuzzleFromRng(random, minPlies);
  return {
    name: `Endless ${levelNumber - CAMPAIGN_LEVELS}`,
    board: puzzle.board,
    mover: puzzle.mover,
    ai: "perfect",
    objective: "win",
  };
}

export const ticTacToeCampaign: LevelCampaign<TicTacToeLevel> = {
  gameId: "tic-tac-toe",
  levels: staticLevels("tic-tac-toe", LEGACY_LEVELS.map(toLevel), { difficulty: difficultyFor }),
  generate(index) {
    return {
      id: `tic-tac-toe-${index}`,
      index,
      difficulty: 10,
      data: generateEndlessLevel(index),
    };
  },
};

export function levelConfig(index: number): TicTacToeLevel {
  return getLevel(ticTacToeCampaign, index).data;
}

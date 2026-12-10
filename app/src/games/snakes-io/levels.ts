/*
 * Campaign data for snakes-io. Levels 1-100 are the handcrafted arenas from
 * Gaming/snakes-io.js (verbatim LEVELS table); 101+ is the legacy endless
 * generator, seeded by level number so every run of a level is identical.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import type { ModId, SnakesIoLevelDef } from "./logic";

export const CAMPAIGN_LEVELS = 100;
export const CAMPAIGN_MAX = 9999;

interface LegacyLevel {
  id: number;
  name: string;
  seed: number;
  walls: number;
  food: number;
  target: number;
  mod: ModId;
}

/* Ported verbatim from Gaming/snakes-io.js (100 curated arenas). */
const LEGACY_LEVELS: readonly LegacyLevel[] = [
  { id: 1, name: "Halaman Rumput", seed: 8919, walls: 0, food: 26, target: 24, mod: "calm" },
  { id: 2, name: "Dua Tiang", seed: 16838, walls: 0, food: 26, target: 24, mod: "calm" },
  { id: 3, name: "Sudut Aman", seed: 24757, walls: 1, food: 25, target: 25, mod: "calm" },
  { id: 4, name: "Makan Dulu", seed: 32676, walls: 1, food: 25, target: 26, mod: "calm" },
  { id: 5, name: "Belok Halus", seed: 40595, walls: 1, food: 24, target: 26, mod: "calm" },
  { id: 6, name: "Papan Terbuka", seed: 48514, walls: 2, food: 24, target: 27, mod: "calm" },
  { id: 7, name: "Jebakan Pertama", seed: 56433, walls: 2, food: 24, target: 28, mod: "normal" },
  { id: 8, name: "Tiga Lawan", seed: 64352, walls: 2, food: 23, target: 28, mod: "normal" },
  { id: 9, name: "Gerbang Kecil", seed: 72271, walls: 2, food: 23, target: 29, mod: "normal" },
  { id: 10, name: "Bos Taman", seed: 80190, walls: 3, food: 23, target: 32, mod: "normal" },
  { id: 11, name: "Lorong Sempit", seed: 88109, walls: 2, food: 24, target: 30, mod: "normal" },
  { id: 12, name: "Kayu Tumbang", seed: 96028, walls: 3, food: 23, target: 31, mod: "normal" },
  { id: 13, name: "Lingkar Dalam", seed: 103947, walls: 3, food: 23, target: 31, mod: "normal" },
  { id: 14, name: "Empat Sudut", seed: 111866, walls: 3, food: 23, target: 32, mod: "normal" },
  { id: 15, name: "Arus Cepat", seed: 119785, walls: 3, food: 22, target: 33, mod: "normal" },
  { id: 16, name: "Pagar Bambu", seed: 127704, walls: 3, food: 22, target: 33, mod: "normal" },
  { id: 17, name: "Jalan Tikus", seed: 135623, walls: 4, food: 22, target: 34, mod: "normal" },
  { id: 18, name: "Kubangan", seed: 143542, walls: 4, food: 22, target: 35, mod: "normal" },
  { id: 19, name: "Duri Tersembunyi", seed: 151461, walls: 4, food: 21, target: 35, mod: "normal" },
  { id: 20, name: "Bos Kampung", seed: 159380, walls: 4, food: 21, target: 38, mod: "swift" },
  { id: 21, name: "Rimba Rapat", seed: 167299, walls: 3, food: 22, target: 36, mod: "normal" },
  { id: 22, name: "Akar Melintang", seed: 175218, walls: 4, food: 22, target: 37, mod: "normal" },
  { id: 23, name: "Pohon Rebah", seed: 183137, walls: 4, food: 21, target: 37, mod: "normal" },
  { id: 24, name: "Kabut Hijau", seed: 191056, walls: 4, food: 21, target: 38, mod: "swift" },
  { id: 25, name: "Sarang Lebah", seed: 198975, walls: 4, food: 21, target: 39, mod: "swift" },
  { id: 26, name: "Batu Moss", seed: 206894, walls: 4, food: 21, target: 39, mod: "swift" },
  { id: 27, name: "Sungai Kering", seed: 214813, walls: 5, food: 20, target: 40, mod: "swift" },
  { id: 28, name: "Semak Belukar", seed: 222732, walls: 5, food: 20, target: 41, mod: "swift" },
  { id: 29, name: "Persimpangan", seed: 230651, walls: 5, food: 20, target: 41, mod: "swift" },
  { id: 30, name: "Bos Hutan", seed: 238570, walls: 5, food: 20, target: 44, mod: "swift" },
  { id: 31, name: "Labirin Batu", seed: 246489, walls: 4, food: 21, target: 42, mod: "swift" },
  { id: 32, name: "Dinding Ganda", seed: 254408, walls: 5, food: 20, target: 43, mod: "swift" },
  { id: 33, name: "Lorong Sempit II", seed: 262327, walls: 5, food: 20, target: 43, mod: "swift" },
  { id: 34, name: "Jebakan Ganda", seed: 270246, walls: 5, food: 20, target: 44, mod: "swift" },
  { id: 35, name: "Denah Berputar", seed: 278165, walls: 5, food: 20, target: 45, mod: "swift" },
  { id: 36, name: "Ruang Tengah", seed: 286084, walls: 5, food: 19, target: 45, mod: "swift" },
  { id: 37, name: "Pilar Tinggi", seed: 294003, walls: 6, food: 19, target: 46, mod: "swift" },
  { id: 38, name: "Celah Sempit", seed: 301922, walls: 6, food: 19, target: 47, mod: "swift" },
  { id: 39, name: "Ujung Buntu", seed: 309841, walls: 6, food: 19, target: 47, mod: "hunter" },
  { id: 40, name: "Bos Labirin", seed: 317760, walls: 6, food: 19, target: 50, mod: "hunter" },
  { id: 41, name: "Kota Tua", seed: 325679, walls: 5, food: 20, target: 48, mod: "swift" },
  { id: 42, name: "Gang Sempit", seed: 333598, walls: 5, food: 20, target: 49, mod: "swift" },
  { id: 43, name: "Pasar Ramai", seed: 341517, walls: 6, food: 19, target: 49, mod: "swift" },
  { id: 44, name: "Atap Bocor", seed: 349436, walls: 6, food: 19, target: 50, mod: "hunter" },
  { id: 45, name: "Jembatan Kayu", seed: 357355, walls: 6, food: 19, target: 51, mod: "hunter" },
  { id: 46, name: "Menara Air", seed: 365274, walls: 6, food: 19, target: 51, mod: "hunter" },
  { id: 47, name: "Alun-Alun", seed: 373193, walls: 6, food: 18, target: 52, mod: "hunter" },
  { id: 48, name: "Pos Jaga", seed: 381112, walls: 7, food: 18, target: 53, mod: "hunter" },
  { id: 49, name: "Jalan Pintas", seed: 389031, walls: 7, food: 18, target: 53, mod: "hunter" },
  { id: 50, name: "Bos Kota", seed: 396950, walls: 7, food: 18, target: 56, mod: "hunter" },
  { id: 51, name: "Menara Utama", seed: 404869, walls: 6, food: 19, target: 54, mod: "hunter" },
  { id: 52, name: "Tangga Berliku", seed: 412788, walls: 6, food: 19, target: 55, mod: "hunter" },
  { id: 53, name: "Balkon Tinggi", seed: 420707, walls: 6, food: 19, target: 55, mod: "hunter" },
  { id: 54, name: "Angin Atas", seed: 428626, walls: 6, food: 18, target: 56, mod: "hunter" },
  { id: 55, name: "Puncak Pertama", seed: 436545, walls: 7, food: 18, target: 57, mod: "hunter" },
  { id: 56, name: "Menara Kembar", seed: 444464, walls: 7, food: 18, target: 57, mod: "hunter" },
  { id: 57, name: "Lonceng Darurat", seed: 452383, walls: 7, food: 18, target: 58, mod: "hunter" },
  { id: 58, name: "Jurang Bawah", seed: 460302, walls: 7, food: 18, target: 59, mod: "hunter" },
  { id: 59, name: "Sinyal Merah", seed: 468221, walls: 7, food: 17, target: 59, mod: "frenzy" },
  { id: 60, name: "Bos Menara", seed: 476140, walls: 7, food: 17, target: 62, mod: "frenzy" },
  { id: 61, name: "Benteng Dalam", seed: 484059, walls: 6, food: 18, target: 60, mod: "hunter" },
  { id: 62, name: "Parit Kering", seed: 491978, walls: 7, food: 18, target: 61, mod: "hunter" },
  { id: 63, name: "Gerbang Baja", seed: 499897, walls: 7, food: 18, target: 61, mod: "hunter" },
  { id: 64, name: "Menara Pengawas", seed: 507816, walls: 7, food: 17, target: 62, mod: "hunter" },
  { id: 65, name: "Halaman Sempit", seed: 515735, walls: 7, food: 17, target: 63, mod: "frenzy" },
  { id: 66, name: "Bunker Tersembunyi", seed: 523654, walls: 7, food: 17, target: 63, mod: "frenzy" },
  { id: 67, name: "Jalan Rahasia", seed: 531573, walls: 8, food: 17, target: 64, mod: "frenzy" },
  { id: 68, name: "Alarm Berbunyi", seed: 539492, walls: 8, food: 17, target: 65, mod: "frenzy" },
  { id: 69, name: "Pintu Terakhir", seed: 547411, walls: 8, food: 17, target: 65, mod: "frenzy" },
  { id: 70, name: "Bos Benteng", seed: 555330, walls: 8, food: 17, target: 68, mod: "frenzy" },
  { id: 71, name: "Kegelapan", seed: 563249, walls: 7, food: 18, target: 66, mod: "frenzy" },
  { id: 72, name: "Lorong Buta", seed: 571168, walls: 7, food: 17, target: 67, mod: "frenzy" },
  { id: 73, name: "Bayangan Panjang", seed: 579087, walls: 8, food: 17, target: 67, mod: "frenzy" },
  { id: 74, name: "Lampu Mati", seed: 587006, walls: 8, food: 17, target: 68, mod: "frenzy" },
  { id: 75, name: "Suara di Balik", seed: 594925, walls: 8, food: 17, target: 69, mod: "frenzy" },
  { id: 76, name: "Ruang Hampa", seed: 602844, walls: 8, food: 16, target: 69, mod: "frenzy" },
  { id: 77, name: "Jejak Dingin", seed: 610763, walls: 8, food: 16, target: 70, mod: "frenzy" },
  { id: 78, name: "Pintu Terkunci", seed: 618682, walls: 8, food: 16, target: 71, mod: "frenzy" },
  { id: 79, name: "Napas Terakhir", seed: 626601, walls: 8, food: 16, target: 71, mod: "frenzy" },
  { id: 80, name: "Bos Kegelapan", seed: 634520, walls: 8, food: 16, target: 74, mod: "frenzy" },
  { id: 81, name: "Badai", seed: 642439, walls: 8, food: 17, target: 72, mod: "frenzy" },
  { id: 82, name: "Ombak Tinggi", seed: 650358, walls: 8, food: 17, target: 73, mod: "frenzy" },
  { id: 83, name: "Petir Pertama", seed: 658277, walls: 8, food: 16, target: 73, mod: "frenzy" },
  { id: 84, name: "Arus Bawah", seed: 666196, walls: 8, food: 16, target: 74, mod: "frenzy" },
  { id: 85, name: "Karang Tersembunyi", seed: 674115, walls: 9, food: 16, target: 75, mod: "frenzy" },
  { id: 86, name: "Angin Puyuh", seed: 682034, walls: 9, food: 16, target: 75, mod: "frenzy" },
  { id: 87, name: "Pusaran", seed: 689953, walls: 9, food: 16, target: 76, mod: "frenzy" },
  { id: 88, name: "Tepi Jurang", seed: 697872, walls: 9, food: 16, target: 77, mod: "frenzy" },
  { id: 89, name: "Mata Badai", seed: 705791, walls: 9, food: 15, target: 77, mod: "frenzy" },
  { id: 90, name: "Bos Badai", seed: 713710, walls: 9, food: 15, target: 80, mod: "frenzy" },
  { id: 91, name: "Raja Ular", seed: 721629, walls: 8, food: 16, target: 78, mod: "frenzy" },
  { id: 92, name: "Mahkota Perak", seed: 729548, walls: 8, food: 16, target: 79, mod: "frenzy" },
  { id: 93, name: "Tahta Berlian", seed: 737467, walls: 9, food: 16, target: 79, mod: "frenzy" },
  { id: 94, name: "Pengawal Raja", seed: 745386, walls: 9, food: 15, target: 80, mod: "frenzy" },
  { id: 95, name: "Ujian Terakhir", seed: 753305, walls: 9, food: 15, target: 81, mod: "frenzy" },
  { id: 96, name: "Bayangan Raja", seed: 761224, walls: 9, food: 15, target: 81, mod: "frenzy" },
  { id: 97, name: "Sisa-Sisa", seed: 769143, walls: 10, food: 15, target: 82, mod: "frenzy" },
  { id: 98, name: "Gerbang Emas", seed: 777062, walls: 10, food: 15, target: 83, mod: "frenzy" },
  { id: 99, name: "Hampir Puncak", seed: 784981, walls: 10, food: 15, target: 83, mod: "frenzy" },
  { id: 100, name: "Raja Arena", seed: 792900, walls: 10, food: 15, target: 86, mod: "frenzy" },
];

function toLevel(entry: LegacyLevel): SnakesIoLevelDef {
  return {
    name: entry.name,
    seed: entry.seed,
    walls: entry.walls,
    food: entry.food,
    target: entry.target,
    mod: entry.mod,
  };
}

function difficultyFor(index: number): number {
  return Math.max(1, Math.min(10, 1 + Math.floor((index - 1) / 10)));
}

/* Endless 101+: the legacy generator, deterministic per level number. */
export function generateEndlessLevel(levelNum: number): SnakesIoLevelDef {
  const n = Math.max(CAMPAIGN_LEVELS + 1, Math.floor(levelNum));
  const tier = n - CAMPAIGN_LEVELS;
  const mods: readonly ModId[] = ["normal", "swift", "hunter", "frenzy"];
  return {
    name: `Endless Arena ${tier}`,
    seed: (n * 2654435761) >>> 0,
    walls: Math.min(10, 4 + Math.floor(tier / 4)),
    food: Math.max(12, 20 - Math.floor(tier / 6)),
    target: Math.min(120, 84 + tier * 2),
    mod: mods[Math.min(3, Math.floor(tier / 5))] ?? "frenzy",
  };
}

export const snakesIoCampaign: LevelCampaign<SnakesIoLevelDef> = {
  gameId: "snakes-io",
  levels: staticLevels("snakes-io", LEGACY_LEVELS.map(toLevel), { difficulty: difficultyFor }),
  generate(index) {
    return {
      id: `snakes-io-${index}`,
      index,
      difficulty: 10,
      data: generateEndlessLevel(index),
    };
  },
};

export function levelConfig(index: number): SnakesIoLevelDef {
  return getLevel(snakesIoCampaign, index).data;
}

/** Legacy HUD label: "12/100" inside the campaign, "E3" for endless. */
export function levelLabel(index: number): string {
  const n = Math.max(1, Math.floor(index));
  return n > CAMPAIGN_LEVELS ? `E${n - CAMPAIGN_LEVELS}` : `${n}/${CAMPAIGN_LEVELS}`;
}

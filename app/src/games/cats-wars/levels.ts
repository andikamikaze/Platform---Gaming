/*
 * Campaign data for cats-wars. Levels 1-100 are the handcrafted battle
 * scenarios from Gaming/cats-wars.js (terrain seed, cats per team, turn time,
 * difficulty, enemy HP / ammo, turn target and weather); 101+ reuses the
 * legacy deterministic endless generator, seeded by level number only.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import { CAMPAIGN_LEVELS, type CatsWarsLevel, type Difficulty, type Weather, clamp, mulberry32 } from "./logic";

export { CAMPAIGN_LEVELS };

const lvl = (
  name: string,
  seed: number,
  cats: number,
  time: number,
  difficulty: Difficulty,
  enemyHp: number,
  targetTurns: number,
  enemyAmmo: Record<string, number> = {},
  weather: Weather = "clear",
): CatsWarsLevel => ({
  id: 0,
  name,
  seed,
  cats,
  time,
  difficulty,
  enemyHp,
  targetTurns,
  enemyAmmo,
  weather,
});

/* Ported verbatim from Gaming/cats-wars.js LEVELS (100 curated battles). */
const LEGACY_LEVELS: readonly CatsWarsLevel[] = [
  // 1-10 - Lembah Pertama
  lvl("Lembah Pertama", 1101, 1, 60, "easy", 60, 14),
  lvl("Angin Pagi", 1102, 1, 55, "easy", 65, 14),
  lvl("Dua Bukit", 1103, 1, 55, "easy", 70, 15, { grenade: 1 }),
  lvl("Hujan Pertama", 1104, 1, 50, "easy", 75, 15, {}, "rain"),
  lvl("Jembatan Runtuh", 1105, 1, 50, "easy", 80, 16, { dynamite: 1 }),
  lvl("Kucing Kembar", 1106, 2, 50, "easy", 70, 20),
  lvl("Lembah Senja", 1107, 2, 45, "easy", 75, 20, { mortar: 1 }),
  lvl("Salju Tipis", 1108, 2, 45, "easy", 80, 21, {}, "snow"),
  lvl("Ranjau Kucing", 1109, 2, 40, "easy", 85, 21, { mine: 1 }),
  lvl("Bos Lembah", 1110, 2, 40, "easy", 100, 22, { shotgun: 1, dynamite: 1 }, "rain"),

  // 11-20 - Hutan Berkabut
  lvl("Hutan Kabut", 1201, 2, 50, "easy", 85, 22, {}, "rain"),
  lvl("Akar Tua", 1202, 2, 50, "easy", 90, 22, { mortar: 1 }),
  lvl("Sarang Lebah", 1203, 2, 45, "easy", 95, 23, { punch: 1 }),
  lvl("Sungai Deras", 1204, 2, 45, "medium", 95, 23),
  lvl("Kabut Tebal", 1205, 2, 45, "medium", 100, 24, { homing_missile: 1 }, "rain"),
  lvl("Puncak Pohon", 1206, 3, 45, "medium", 95, 28),
  lvl("Badai Daun", 1207, 3, 40, "medium", 100, 28, { shotgun: 1 }, "rain"),
  lvl("Gua Lumut", 1208, 3, 40, "medium", 105, 29, { mine: 1 }),
  lvl("Penjaga Hutan", 1209, 3, 40, "medium", 110, 29, { airstrike: 1 }),
  lvl("Bos Hutan", 1210, 3, 35, "medium", 120, 30, { homing_missile: 1, dynamite: 1 }, "rain"),

  // 21-30 - Gunung Salju
  lvl("Lereng Salju", 1301, 3, 40, "medium", 105, 29, {}, "snow"),
  lvl("Es Rapuh", 1302, 3, 40, "medium", 110, 29, { grenade: 2 }, "snow"),
  lvl("Gua Kristal", 1303, 3, 35, "medium", 110, 30, { mortar: 2 }),
  lvl("Longsor", 1304, 3, 35, "medium", 115, 30, { dynamite: 2 }),
  lvl("Jembatan Es", 1305, 3, 35, "medium", 115, 31, {}, "snow"),
  lvl("Angin Gunung", 1306, 3, 35, "medium", 120, 31, { homing_missile: 2 }, "snow"),
  lvl("Puncak Beku", 1307, 4, 35, "medium", 115, 35, {}, "snow"),
  lvl("Avalanche", 1308, 4, 30, "medium", 120, 35, { airstrike: 1 }, "snow"),
  lvl("Sarang Yeti", 1309, 4, 30, "medium", 125, 36, { shotgun: 2 }),
  lvl("Bos Gunung", 1310, 4, 30, "hard", 135, 36, { mortar: 2, airstrike: 1 }, "snow"),

  // 31-40 - Gurun Panas
  lvl("Pasir Panas", 1401, 3, 35, "medium", 120, 32),
  lvl("Oasis Tipu", 1402, 3, 35, "medium", 125, 32, { grenade: 2 }),
  lvl("Piramida Kecil", 1403, 3, 30, "medium", 125, 33, { dynamite: 2 }),
  lvl("Angin Gurun", 1404, 4, 30, "medium", 130, 37),
  lvl("Kota Hantu", 1405, 4, 30, "hard", 130, 37, { homing_pigeon: 1 }),
  lvl("Sumur Tua", 1406, 4, 30, "hard", 135, 38, { airstrike: 1 }),
  lvl("Karavan Liar", 1407, 4, 30, "hard", 135, 38, { shotgun: 2 }),
  lvl("Badai Pasir", 1408, 4, 25, "hard", 140, 39, { napalm: 1 }),
  lvl("Penjaga Piramida", 1409, 4, 25, "hard", 140, 39, { holy_grenade: 1 }),
  lvl("Bos Gurun", 1410, 4, 25, "hard", 150, 40, { dragon_ball: 1, airstrike: 1 }),

  // 41-50 - Kota Neon
  lvl("Gang Neon", 1501, 3, 30, "hard", 135, 36, {}, "rain"),
  lvl("Atap Kota", 1502, 4, 30, "hard", 140, 40, { mortar: 2 }, "rain"),
  lvl("Pasar Malam", 1503, 4, 30, "hard", 140, 40, { dynamite: 2 }),
  lvl("Menara Jam", 1504, 4, 28, "hard", 145, 41, { homing_missile: 2 }),
  lvl("Hujan Neon", 1505, 4, 28, "hard", 145, 41, {}, "rain"),
  lvl("Bawah Tanah", 1506, 4, 28, "hard", 150, 42, { mine: 2 }),
  lvl("Balap Atap", 1507, 4, 28, "hard", 150, 42, { shotgun: 3 }),
  lvl("Alarm Merah", 1508, 5, 28, "hard", 145, 46, { airstrike: 2 }, "rain"),
  lvl("Bos Mafia", 1509, 5, 25, "hard", 150, 46, { holy_grenade: 1, dragon_ball: 1 }, "rain"),
  lvl("Bos Kota", 1510, 5, 25, "hard", 160, 47, { super_banana: 1, airstrike: 1 }, "rain"),

  // 51-60 - Pelabuhan Badai
  lvl("Dermaga Basah", 1601, 4, 28, "hard", 145, 42, {}, "rain"),
  lvl("Kapal Karam", 1602, 4, 28, "hard", 150, 42, { mortar: 2 }, "rain"),
  lvl("Mercusuar", 1603, 4, 26, "hard", 150, 43, { homing_pigeon: 2 }, "rain"),
  lvl("Badai Laut", 1604, 5, 26, "hard", 155, 48, {}, "rain"),
  lvl("Hiu Galak", 1605, 5, 26, "hard", 155, 48, { dynamite: 3 }, "rain"),
  lvl("Pelabuhan Tua", 1606, 5, 26, "hard", 160, 49, { napalm: 2 }),
  lvl("Ranjau Laut", 1607, 5, 26, "hard", 160, 49, { mine: 3 }, "rain"),
  lvl("Kraken", 1608, 5, 24, "hard", 165, 50, { airstrike: 2 }, "rain"),
  lvl("Bos Admiral", 1609, 5, 24, "hard", 165, 50, { holy_grenade: 1, shotgun: 3 }, "rain"),
  lvl("Bos Pelabuhan", 1610, 5, 24, "hard", 175, 51, { dragon_ball: 2, airstrike: 2 }, "rain"),

  // 61-70 - Ruang Angkasa
  lvl("Orbit Rendah", 1701, 4, 26, "hard", 155, 46),
  lvl("Bulan Retak", 1702, 4, 26, "hard", 160, 46, { homing_missile: 2 }),
  lvl("Stasiun Tua", 1703, 4, 24, "hard", 160, 47, { mortar: 3 }),
  lvl("Hujan Meteor", 1704, 5, 24, "hard", 165, 52, { airstrike: 2 }),
  lvl("Alien Kecil", 1705, 5, 24, "hard", 165, 52, { shotgun: 3 }),
  lvl("Lubang Hitam", 1706, 5, 24, "hard", 170, 53, { mine_rain: 1 }),
  lvl("Nebula Neon", 1707, 5, 24, "hard", 170, 53),
  lvl("Kapal Induk", 1708, 5, 22, "hard", 175, 54, { airstrike: 2, napalm: 2 }),
  lvl("Bos Robot", 1709, 5, 22, "hard", 175, 54, { dragon_ball: 2, holy_grenade: 1 }),
  lvl("Bos Galaksi", 1710, 5, 22, "hard", 185, 55, { concrete_donkey: 1, airstrike: 2 }),

  // 71-80 - Dunia Mimpi
  lvl("Awan Gula", 1801, 5, 24, "hard", 165, 50),
  lvl("Hutan Permen", 1802, 5, 24, "hard", 170, 50, { dynamite: 3 }),
  lvl("Kastil Pasir", 1803, 5, 22, "hard", 170, 51, { mortar: 3 }),
  lvl("Danau Cermin", 1804, 5, 22, "hard", 175, 52, { homing_pigeon: 2 }, "rain"),
  lvl("Kucing Tidur", 1805, 5, 22, "hard", 175, 52, {}, "snow"),
  lvl("Mimpi Buruk", 1806, 5, 22, "hard", 180, 53, { napalm: 2 }, "rain"),
  lvl("Menara Mimpi", 1807, 5, 22, "hard", 180, 53, { airstrike: 2 }),
  lvl("Bayangan Raksasa", 1808, 5, 20, "hard", 185, 54, { holy_grenade: 2 }),
  lvl("Bos Mimpi", 1809, 5, 20, "hard", 185, 54, { dragon_ball: 2, airstrike: 2 }, "snow"),
  lvl("Bos Malam", 1810, 5, 20, "hard", 195, 55, { concrete_donkey: 1, nuke_test: 1 }, "rain"),

  // 81-90 - Dapur Neraka
  lvl("Panci Panas", 1901, 5, 22, "hard", 175, 54),
  lvl("Pisau Tajam", 1902, 5, 22, "hard", 180, 54, { shotgun: 4 }),
  lvl("Oven Raksasa", 1903, 5, 20, "hard", 180, 55, { napalm: 3 }),
  lvl("Hujan Minyak", 1904, 6, 20, "hard", 185, 60, {}, "rain"),
  lvl("Kucing Manja", 1905, 6, 20, "hard", 185, 60, { cluster_grenade: 2 }),
  lvl("Tulang Ikan", 1906, 6, 20, "hard", 190, 61, { mine: 3 }),
  lvl("Api Unggun", 1907, 6, 20, "hard", 190, 61, { airstrike: 3 }, "rain"),
  lvl("Bos Koki", 1908, 6, 18, "hard", 195, 62, { holy_grenade: 2 }),
  lvl("Bos Dapur", 1909, 6, 18, "hard", 200, 62, { dragon_ball: 2, napalm: 2 }),
  lvl("Bos Neraka", 1910, 6, 18, "hard", 210, 63, { concrete_donkey: 1, airstrike: 3 }, "rain"),

  // 91-100 - Menara Akhir
  lvl("Tangga Pertama", 2001, 6, 20, "hard", 190, 58),
  lvl("Lorong Sempit", 2002, 6, 20, "hard", 195, 58, { mortar: 4 }),
  lvl("Cermin Retak", 2003, 6, 18, "hard", 200, 59, { homing_missile: 3 }),
  lvl("Angin Puncak", 2004, 6, 18, "hard", 205, 60, {}, "snow"),
  lvl("Penjaga Menara", 2005, 6, 18, "hard", 210, 60, { airstrike: 3 }),
  lvl("Bayangan Kucing", 2006, 6, 16, "hard", 215, 61, { holy_grenade: 2 }),
  lvl("Hujan Bintang", 2007, 6, 16, "hard", 220, 61, { napalm: 3 }, "rain"),
  lvl("Raja Kucing", 2008, 6, 16, "hard", 230, 62, { dragon_ball: 3, airstrike: 3 }),
  lvl("Gerbang Akhir", 2009, 6, 15, "hard", 240, 64, { concrete_donkey: 2, holy_grenade: 2 }),
  lvl("Kucing Terakhir", 2010, 6, 15, "hard", 260, 66, { nuke_test: 1, armageddon: 1, airstrike: 3, dragon_ball: 3 }, "rain"),
].map((level, index) => ({ ...level, id: index + 1 }));

/**
 * Deterministic endless battle for 101+, ported from the legacy generator:
 * more cats, HP and enemy ammo as the level grows, weather cycling.
 */
export function makeEndlessLevel(levelNum: number): CatsWarsLevel {
  const num = Math.max(101, Math.floor(levelNum));
  const i = num - 101;
  const random = mulberry32((num * 2654435761) >>> 0);
  const cats = clamp(2 + Math.floor(i / 15), 2, 5);
  const tier = Math.floor(i / 10);
  const enemyHp = Math.min(320, 160 + Math.floor(i * 2.2));
  const targetTurns = 40 + cats * 4 + Math.min(24, Math.floor(i / 5));
  const weather: Weather = (["clear", "rain", "snow"] as const)[i % 3] ?? "clear";
  const seed = (((num * 1664525 + 1013904223) >>> 0) % 2000000000) + 1;
  const pool = ["mortar", "shotgun", "dynamite", "airstrike", "dragon_ball", "homing_missile", "holy_grenade", "napalm"];
  const enemyAmmo: Record<string, number> = {};
  const picks = 1 + Math.min(5, Math.floor(i / 8));
  for (let k = 0; k < picks; k += 1) {
    const id = pool[Math.floor(random() * pool.length)] ?? pool[0]!;
    enemyAmmo[id] = (enemyAmmo[id] ?? 0) + 1;
  }
  return {
    id: num,
    name: `Endless ${num}`,
    seed,
    cats,
    time: Math.max(15, 22 - Math.floor(i / 20)),
    difficulty: "hard",
    enemyHp,
    targetTurns,
    enemyAmmo,
    weather,
    endless: true,
    tier,
  };
}

function difficultyFor(index: number): number {
  return Math.max(1, Math.min(10, 1 + Math.floor((index - 1) / 10)));
}

export const catsWarsCampaign: LevelCampaign<CatsWarsLevel> = {
  gameId: "cats-wars",
  levels: staticLevels("cats-wars", LEGACY_LEVELS, { difficulty: difficultyFor }),
  generate(index) {
    const num = Math.max(101, Math.floor(index));
    return {
      id: `cats-wars-${num}`,
      index: num,
      difficulty: 10,
      data: makeEndlessLevel(num),
    };
  },
};

export function levelConfig(index: number): CatsWarsLevel {
  return getLevel(catsWarsCampaign, Math.max(1, Math.floor(index))).data;
}

export function levelLabel(index: number): string {
  return index > CAMPAIGN_LEVELS ? `Endless ${index}` : `Level ${index}/${CAMPAIGN_LEVELS}`;
}

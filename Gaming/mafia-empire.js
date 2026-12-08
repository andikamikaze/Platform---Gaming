/*
 * Mafia Empire
 * Bangun organisasi mafia dari kelompok kecil menjadi kerajaan kriminal.
 *
 * Campaign: 100 level handcrafted (data statis di file ini) lalu generator
 * endless untuk level 101+. Campaign berjalan solo (mode "ai"); mode online
 * room tetap memakai state bersama seperti sebelumnya.
 * Progress campaign: mafiaEmpireCampaignV1 (schema 1).
 */
import { createGameShell } from "../JS/game-ui.js";

export const META = {
  id: "mafia-empire",
  name: "Mafia Empire",
  category: "strategy",
  catLabel: "Strategy",
  desc: "Bangun organisasi mafia dari kelompok kecil menjadi kerajaan kriminal. Kelola uang, preman, dan pengaruh untuk mendominasi kota.",
  bg: ["#1a1a1a", "#4a0404"],
  bestKey: "mafiaEmpireBest",
};

/* ================================================================
 * CAMPAIGN · 100 level handcrafted + endless 101+
 * ================================================================ */
const CAMPAIGN_KEY = "mafiaEmpireCampaignV1";
const CAMPAIGN_SCHEMA = 1;
const CAMPAIGN_TOTAL = 100;
const CAMPAIGN_MAX = CAMPAIGN_TOTAL + 9999;

/* Key progres lama dari versi prototipe/random; dibersihkan saat load. */
const LEGACY_KEYS = [
  "mafiaEmpireCampaign",
  "mafiaEmpireProgress",
  "mafiaEmpireSave",
  "mafiaEmpireLevel",
  "mafiaEmpireUnlocked",
];

/*
 * Shape level:
 * {
 *   id, name, startCapital, targetMoney, timeLimitSec,
 *   ai: { skill, aggression, rivalEtaSec },
 *   objective: "money" | "networth",
 *   modifiers: { extortMul, passiveMul, costMul, territoryMul },
 *   note
 * }
 *
 * Solvability: referenceBotResult() memakai bot konservatif 3 aksi/detik
 * (rekrut preman sampai 70% waktu, lalu hoard). Setiap targetMoney <= 75%
 * hasil bot dan rival belum menang saat target tercapai.
 */
export const LEVELS = [
  { id:   1, name: "Pemerasan Pertama", startCapital: 110, targetMoney: 2350, timeLimitSec: 45, ai: { skill: 0.03, aggression: 0, rivalEtaSec: 46 }, objective: "money", modifiers: { extortMul: 1.04, passiveMul: 1, costMul: 1, territoryMul: 0.13 }, note: "Pelan-pelan: bangun preman dulu, baru habisi target." },
  { id:   2, name: "Dua Preman", startCapital: 109, targetMoney: 2600, timeLimitSec: 47, ai: { skill: 0.04, aggression: 0, rivalEtaSec: 49 }, objective: "money", modifiers: { extortMul: 1, passiveMul: 1, costMul: 1, territoryMul: 0.1 }, note: "Pelan-pelan: bangun preman dulu, baru habisi target." },
  { id:   3, name: "Jalanan Kotor", startCapital: 108, targetMoney: 2650, timeLimitSec: 46, ai: { skill: 0.05, aggression: 0, rivalEtaSec: 48 }, objective: "money", modifiers: { extortMul: 1, passiveMul: 1, costMul: 1.01, territoryMul: 0.1 }, note: "Pelan-pelan: bangun preman dulu, baru habisi target." },
  { id:   4, name: "Pasar Gelap", startCapital: 107, targetMoney: 3050, timeLimitSec: 48, ai: { skill: 0.06, aggression: 0, rivalEtaSec: 50 }, objective: "money", modifiers: { extortMul: 1.04, passiveMul: 1, costMul: 1.01, territoryMul: 0.1 }, note: "Pelan-pelan: bangun preman dulu, baru habisi target." },
  { id:   5, name: "Upah Darah", startCapital: 106, targetMoney: 3100, timeLimitSec: 47, ai: { skill: 0.07, aggression: 0, rivalEtaSec: 49 }, objective: "money", modifiers: { extortMul: 1, passiveMul: 1, costMul: 1.01, territoryMul: 0.1 }, note: "Pelan-pelan: bangun preman dulu, baru habisi target." },
  { id:   6, name: "Senjata Pertama", startCapital: 105, targetMoney: 3250, timeLimitSec: 49, ai: { skill: 0.08, aggression: 0, rivalEtaSec: 50 }, objective: "money", modifiers: { extortMul: 0.99, passiveMul: 1.01, costMul: 1.02, territoryMul: 0.13 }, note: "Pelan-pelan: bangun preman dulu, baru habisi target." },
  { id:   7, name: "Cuci Uang", startCapital: 104, targetMoney: 3500, timeLimitSec: 49, ai: { skill: 0.09, aggression: 0, rivalEtaSec: 51 }, objective: "money", modifiers: { extortMul: 1.03, passiveMul: 1.01, costMul: 1.02, territoryMul: 0.1 }, note: "Pelan-pelan: bangun preman dulu, baru habisi target." },
  { id:   8, name: "Suap Lurah", startCapital: 103, targetMoney: 3650, timeLimitSec: 50, ai: { skill: 0.1, aggression: 0.01, rivalEtaSec: 52 }, objective: "money", modifiers: { extortMul: 0.99, passiveMul: 1.01, costMul: 1.02, territoryMul: 0.1 }, note: "Pelan-pelan: bangun preman dulu, baru habisi target." },
  { id:   9, name: "Wilayah Pertama", startCapital: 102, targetMoney: 3750, timeLimitSec: 50, ai: { skill: 0.1, aggression: 0.01, rivalEtaSec: 52 }, objective: "money", modifiers: { extortMul: 0.99, passiveMul: 1.01, costMul: 1.02, territoryMul: 0.1 }, note: "Pelan-pelan: bangun preman dulu, baru habisi target." },
  { id:  10, name: "Bos Kecil", startCapital: 101, targetMoney: 4200, timeLimitSec: 51, ai: { skill: 0.11, aggression: 0.02, rivalEtaSec: 53 }, objective: "money", modifiers: { extortMul: 1.03, passiveMul: 1.01, costMul: 1.03, territoryMul: 0.1 }, note: "Pelan-pelan: bangun preman dulu, baru habisi target." },
  { id:  11, name: "Tiga Wilayah", startCapital: 103, targetMoney: 4350, timeLimitSec: 51, ai: { skill: 0.12, aggression: 0.03, rivalEtaSec: 54 }, objective: "money", modifiers: { extortMul: 1.03, passiveMul: 1.01, costMul: 1.03, territoryMul: 0.13 }, note: "Rival mulai mengintai. Jangan biarkan bar rival penuh." },
  { id:  12, name: "Polisi Nakal", startCapital: 102, targetMoney: 4700, timeLimitSec: 53, ai: { skill: 0.13, aggression: 0.04, rivalEtaSec: 57 }, objective: "money", modifiers: { extortMul: 0.99, passiveMul: 1.01, costMul: 1.03, territoryMul: 0.1 }, note: "Rival mulai mengintai. Jangan biarkan bar rival penuh." },
  { id:  13, name: "Gudang Pelabuhan", startCapital: 101, targetMoney: 4750, timeLimitSec: 52, ai: { skill: 0.14, aggression: 0.05, rivalEtaSec: 56 }, objective: "money", modifiers: { extortMul: 0.99, passiveMul: 1.01, costMul: 1.04, territoryMul: 0.1 }, note: "Rival mulai mengintai. Jangan biarkan bar rival penuh." },
  { id:  14, name: "Perang Preman", startCapital: 100, targetMoney: 5300, timeLimitSec: 54, ai: { skill: 0.15, aggression: 0.06, rivalEtaSec: 58 }, objective: "money", modifiers: { extortMul: 1.02, passiveMul: 1.01, costMul: 1.04, territoryMul: 0.1 }, note: "Rival mulai mengintai. Jangan biarkan bar rival penuh." },
  { id:  15, name: "Hakim Bayaran", startCapital: 99, targetMoney: 5350, timeLimitSec: 53, ai: { skill: 0.16, aggression: 0.07, rivalEtaSec: 58 }, objective: "money", modifiers: { extortMul: 0.98, passiveMul: 1.01, costMul: 1.04, territoryMul: 0.1 }, note: "Rival mulai mengintai. Jangan biarkan bar rival penuh." },
  { id:  16, name: "Klinik Gelap", startCapital: 98, targetMoney: 5600, timeLimitSec: 55, ai: { skill: 0.17, aggression: 0.08, rivalEtaSec: 60 }, objective: "money", modifiers: { extortMul: 0.98, passiveMul: 1.02, costMul: 1.05, territoryMul: 0.13 }, note: "Rival mulai mengintai. Jangan biarkan bar rival penuh." },
  { id:  17, name: "Ruko Kosong", startCapital: 97, targetMoney: 6000, timeLimitSec: 55, ai: { skill: 0.18, aggression: 0.09, rivalEtaSec: 60 }, objective: "money", modifiers: { extortMul: 1.02, passiveMul: 1.02, costMul: 1.05, territoryMul: 0.1 }, note: "Rival mulai mengintai. Jangan biarkan bar rival penuh." },
  { id:  18, name: "Malam Panjang", startCapital: 96, targetMoney: 6150, timeLimitSec: 56, ai: { skill: 0.19, aggression: 0.1, rivalEtaSec: 62 }, objective: "money", modifiers: { extortMul: 0.98, passiveMul: 1.02, costMul: 1.05, territoryMul: 0.1 }, note: "Rival mulai mengintai. Jangan biarkan bar rival penuh." },
  { id:  19, name: "Rival Pertama", startCapital: 95, targetMoney: 6300, timeLimitSec: 56, ai: { skill: 0.2, aggression: 0.11, rivalEtaSec: 62 }, objective: "money", modifiers: { extortMul: 0.98, passiveMul: 1.02, costMul: 1.05, territoryMul: 0.1 }, note: "Rival mulai mengintai. Jangan biarkan bar rival penuh." },
  { id:  20, name: "Capo Kota", startCapital: 94, targetMoney: 7250, timeLimitSec: 58, ai: { skill: 0.21, aggression: 0.12, rivalEtaSec: 64 }, objective: "money", modifiers: { extortMul: 1.02, passiveMul: 1.02, costMul: 1.06, territoryMul: 0.1 }, note: "Rival mulai mengintai. Jangan biarkan bar rival penuh." },
  { id:  21, name: "Batas Timur", startCapital: 96, targetMoney: 7300, timeLimitSec: 57, ai: { skill: 0.22, aggression: 0.21, rivalEtaSec: 66 }, objective: "money", modifiers: { extortMul: 1.02, passiveMul: 1.02, costMul: 1.06, territoryMul: 0.13 }, note: "Wilayah menambah pendapatan dan memperlambat rival." },
  { id:  22, name: "Batas Barat", startCapital: 95, targetMoney: 7500, timeLimitSec: 59, ai: { skill: 0.23, aggression: 0.22, rivalEtaSec: 68 }, objective: "money", modifiers: { extortMul: 0.97, passiveMul: 1.02, costMul: 1.06, territoryMul: 0.1 }, note: "Wilayah menambah pendapatan dan memperlambat rival." },
  { id:  23, name: "Pajak Jalanan", startCapital: 94, targetMoney: 7550, timeLimitSec: 58, ai: { skill: 0.23, aggression: 0.22, rivalEtaSec: 68 }, objective: "money", modifiers: { extortMul: 0.97, passiveMul: 1.02, costMul: 1.07, territoryMul: 0.1 }, note: "Wilayah menambah pendapatan dan memperlambat rival." },
  { id:  24, name: "Bengkel Senjata", startCapital: 93, targetMoney: 8450, timeLimitSec: 60, ai: { skill: 0.24, aggression: 0.23, rivalEtaSec: 70 }, objective: "money", modifiers: { extortMul: 1.01, passiveMul: 1.02, costMul: 1.07, territoryMul: 0.1 }, note: "Wilayah menambah pendapatan dan memperlambat rival." },
  { id:  25, name: "Bank Kecil", startCapital: 92, targetMoney: 8500, timeLimitSec: 60, ai: { skill: 0.25, aggression: 0.24, rivalEtaSec: 71 }, objective: "money", modifiers: { extortMul: 0.97, passiveMul: 1.02, costMul: 1.07, territoryMul: 0.1 }, note: "Wilayah menambah pendapatan dan memperlambat rival." },
  { id:  26, name: "Saksi Bisu", startCapital: 91, targetMoney: 8700, timeLimitSec: 61, ai: { skill: 0.26, aggression: 0.25, rivalEtaSec: 73 }, objective: "money", modifiers: { extortMul: 0.97, passiveMul: 1.03, costMul: 1.08, territoryMul: 0.13 }, note: "Wilayah menambah pendapatan dan memperlambat rival." },
  { id:  27, name: "Kartu Utang", startCapital: 90, targetMoney: 9250, timeLimitSec: 61, ai: { skill: 0.27, aggression: 0.26, rivalEtaSec: 73 }, objective: "money", modifiers: { extortMul: 1.01, passiveMul: 1.03, costMul: 1.08, territoryMul: 0.1 }, note: "Wilayah menambah pendapatan dan memperlambat rival." },
  { id:  28, name: "Serangan Balik", startCapital: 89, targetMoney: 9400, timeLimitSec: 62, ai: { skill: 0.28, aggression: 0.27, rivalEtaSec: 74 }, objective: "money", modifiers: { extortMul: 0.97, passiveMul: 1.03, costMul: 1.08, territoryMul: 0.1 }, note: "Wilayah menambah pendapatan dan memperlambat rival." },
  { id:  29, name: "Menara Air", startCapital: 88, targetMoney: 9600, timeLimitSec: 62, ai: { skill: 0.29, aggression: 0.28, rivalEtaSec: 75 }, objective: "money", modifiers: { extortMul: 0.97, passiveMul: 1.03, costMul: 1.08, territoryMul: 0.1 }, note: "Wilayah menambah pendapatan dan memperlambat rival." },
  { id:  30, name: "Setengah Kota", startCapital: 87, targetMoney: 10850, timeLimitSec: 64, ai: { skill: 0.3, aggression: 0.29, rivalEtaSec: 78 }, objective: "money", modifiers: { extortMul: 1, passiveMul: 1.03, costMul: 1.09, territoryMul: 0.1 }, note: "Wilayah menambah pendapatan dan memperlambat rival." },
  { id:  31, name: "Dermaga Tua", startCapital: 89, targetMoney: 10900, timeLimitSec: 63, ai: { skill: 0.31, aggression: 0.3, rivalEtaSec: 77 }, objective: "money", modifiers: { extortMul: 1, passiveMul: 1.03, costMul: 1.09, territoryMul: 0.13 }, note: "Pelabuhan ramai: rival makin cepat. Perluas kota untuk menahan mereka." },
  { id:  32, name: "Kontainer Merah", startCapital: 88, targetMoney: 11150, timeLimitSec: 65, ai: { skill: 0.32, aggression: 0.31, rivalEtaSec: 79 }, objective: "money", modifiers: { extortMul: 0.96, passiveMul: 1.03, costMul: 1.09, territoryMul: 0.1 }, note: "Pelabuhan ramai: rival makin cepat. Perluas kota untuk menahan mereka." },
  { id:  33, name: "Bea Cukai", startCapital: 87, targetMoney: 11200, timeLimitSec: 64, ai: { skill: 0.33, aggression: 0.32, rivalEtaSec: 79 }, objective: "money", modifiers: { extortMul: 0.96, passiveMul: 1.03, costMul: 1.1, territoryMul: 0.1 }, note: "Pelabuhan ramai: rival makin cepat. Perluas kota untuk menahan mereka." },
  { id:  34, name: "Kapten Kapal", startCapital: 86, targetMoney: 12450, timeLimitSec: 66, ai: { skill: 0.34, aggression: 0.33, rivalEtaSec: 81 }, objective: "money", modifiers: { extortMul: 1, passiveMul: 1.03, costMul: 1.1, territoryMul: 0.1 }, note: "Pelabuhan ramai: rival makin cepat. Perluas kota untuk menahan mereka." },
  { id:  35, name: "Gudang Tersembunyi", startCapital: 85, targetMoney: 13900, timeLimitSec: 66, ai: { skill: 0.35, aggression: 0.34, rivalEtaSec: 79 }, objective: "networth", modifiers: { extortMul: 0.96, passiveMul: 1.03, costMul: 1.1, territoryMul: 0.1 }, note: "Pelabuhan ramai: rival makin cepat. Perluas kota untuk menahan mereka." },
  { id:  36, name: "Jalur Laut", startCapital: 84, targetMoney: 13950, timeLimitSec: 67, ai: { skill: 0.36, aggression: 0.35, rivalEtaSec: 84 }, objective: "money", modifiers: { extortMul: 0.96, passiveMul: 1.04, costMul: 1.11, territoryMul: 0.13 }, note: "Pelabuhan ramai: rival makin cepat. Perluas kota untuk menahan mereka." },
  { id:  37, name: "Badai Malam", startCapital: 83, targetMoney: 14000, timeLimitSec: 67, ai: { skill: 0.36, aggression: 0.35, rivalEtaSec: 84 }, objective: "money", modifiers: { extortMul: 1, passiveMul: 1.04, costMul: 1.11, territoryMul: 0.1 }, note: "Pelabuhan ramai: rival makin cepat. Perluas kota untuk menahan mereka." },
  { id:  38, name: "Penyelam Gelap", startCapital: 82, targetMoney: 14050, timeLimitSec: 68, ai: { skill: 0.37, aggression: 0.36, rivalEtaSec: 85 }, objective: "money", modifiers: { extortMul: 0.96, passiveMul: 1.04, costMul: 1.11, territoryMul: 0.1 }, note: "Pelabuhan ramai: rival makin cepat. Perluas kota untuk menahan mereka." },
  { id:  39, name: "Kota Pelabuhan", startCapital: 81, targetMoney: 14100, timeLimitSec: 68, ai: { skill: 0.38, aggression: 0.37, rivalEtaSec: 86 }, objective: "money", modifiers: { extortMul: 0.95, passiveMul: 1.04, costMul: 1.12, territoryMul: 0.1 }, note: "Pelabuhan ramai: rival makin cepat. Perluas kota untuk menahan mereka." },
  { id:  40, name: "Raja Dermaga", startCapital: 80, targetMoney: 15500, timeLimitSec: 70, ai: { skill: 0.39, aggression: 0.38, rivalEtaSec: 88 }, objective: "money", modifiers: { extortMul: 0.99, passiveMul: 1.04, costMul: 1.12, territoryMul: 0.1 }, note: "Pelabuhan ramai: rival makin cepat. Perluas kota untuk menahan mereka." },
  { id:  41, name: "Dua Keluarga", startCapital: 82, targetMoney: 17850, timeLimitSec: 69, ai: { skill: 0.4, aggression: 0.39, rivalEtaSec: 86 }, objective: "money", modifiers: { extortMul: 0.99, passiveMul: 1.64, costMul: 1.12, territoryMul: 0.17 }, note: "Dua keluarga berebut kota. Manfaatkan wilayah sebagai tameng." },
  { id:  42, name: "Perjanjian Damai", startCapital: 81, targetMoney: 17900, timeLimitSec: 71, ai: { skill: 0.41, aggression: 0.4, rivalEtaSec: 88 }, objective: "networth", modifiers: { extortMul: 0.95, passiveMul: 1.04, costMul: 1.12, territoryMul: 0.14 }, note: "Dua keluarga berebut kota. Manfaatkan wilayah sebagai tameng." },
  { id:  43, name: "Pengkhianatan", startCapital: 80, targetMoney: 17950, timeLimitSec: 70, ai: { skill: 0.42, aggression: 0.41, rivalEtaSec: 91 }, objective: "money", modifiers: { extortMul: 0.95, passiveMul: 1.04, costMul: 1.13, territoryMul: 0.14 }, note: "Dua keluarga berebut kota. Manfaatkan wilayah sebagai tameng." },
  { id:  44, name: "Bunker Bawah Tanah", startCapital: 79, targetMoney: 18000, timeLimitSec: 72, ai: { skill: 0.43, aggression: 0.42, rivalEtaSec: 93 }, objective: "money", modifiers: { extortMul: 0.99, passiveMul: 1.04, costMul: 1.13, territoryMul: 0.14 }, note: "Dua keluarga berebut kota. Manfaatkan wilayah sebagai tameng." },
  { id:  45, name: "Distrik Merah", startCapital: 78, targetMoney: 19900, timeLimitSec: 72, ai: { skill: 0.44, aggression: 0.43, rivalEtaSec: 92 }, objective: "money", modifiers: { extortMul: 0.95, passiveMul: 1.64, costMul: 1.13, territoryMul: 0.14 }, note: "Dua keluarga berebut kota. Manfaatkan wilayah sebagai tameng." },
  { id:  46, name: "Pasar Tengah", startCapital: 77, targetMoney: 19950, timeLimitSec: 73, ai: { skill: 0.45, aggression: 0.44, rivalEtaSec: 97 }, objective: "money", modifiers: { extortMul: 0.95, passiveMul: 1.05, costMul: 1.14, territoryMul: 0.17 }, note: "Dua keluarga berebut kota. Manfaatkan wilayah sebagai tameng." },
  { id:  47, name: "Menara Kaca", startCapital: 76, targetMoney: 20000, timeLimitSec: 73, ai: { skill: 0.46, aggression: 0.45, rivalEtaSec: 97 }, objective: "money", modifiers: { extortMul: 0.98, passiveMul: 1.05, costMul: 1.14, territoryMul: 0.14 }, note: "Dua keluarga berebut kota. Manfaatkan wilayah sebagai tameng." },
  { id:  48, name: "Jalan Sepi", startCapital: 75, targetMoney: 20050, timeLimitSec: 74, ai: { skill: 0.47, aggression: 0.46, rivalEtaSec: 98 }, objective: "money", modifiers: { extortMul: 0.94, passiveMul: 1.05, costMul: 1.14, territoryMul: 0.14 }, note: "Dua keluarga berebut kota. Manfaatkan wilayah sebagai tameng." },
  { id:  49, name: "Genjatan Senjata", startCapital: 74, targetMoney: 24750, timeLimitSec: 74, ai: { skill: 0.48, aggression: 0.47, rivalEtaSec: 94 }, objective: "networth", modifiers: { extortMul: 0.94, passiveMul: 1.65, costMul: 1.15, territoryMul: 0.14 }, note: "Dua keluarga berebut kota. Manfaatkan wilayah sebagai tameng." },
  { id:  50, name: "Penguasa Setengah Jalan", startCapital: 73, targetMoney: 24800, timeLimitSec: 76, ai: { skill: 0.49, aggression: 0.48, rivalEtaSec: 103 }, objective: "money", modifiers: { extortMul: 0.98, passiveMul: 1.05, costMul: 1.15, territoryMul: 0.14 }, note: "Dua keluarga berebut kota. Manfaatkan wilayah sebagai tameng." },
  { id:  51, name: "Malam Tanpa Bulan", startCapital: 75, targetMoney: 24850, timeLimitSec: 75, ai: { skill: 0.49, aggression: 0.48, rivalEtaSec: 99 }, objective: "money", modifiers: { extortMul: 0.98, passiveMul: 1.65, costMul: 1.15, territoryMul: 0.17 }, note: "Operasi gelap: biaya naik, waktu mepet. Pilih upgrade yang cepat balik modal." },
  { id:  52, name: "Kamera Mati", startCapital: 74, targetMoney: 24900, timeLimitSec: 77, ai: { skill: 0.5, aggression: 0.49, rivalEtaSec: 105 }, objective: "money", modifiers: { extortMul: 0.94, passiveMul: 1.05, costMul: 1.15, territoryMul: 0.14 }, note: "Operasi gelap: biaya naik, waktu mepet. Pilih upgrade yang cepat balik modal." },
  { id:  53, name: "Sandi Rahasia", startCapital: 73, targetMoney: 24950, timeLimitSec: 77, ai: { skill: 0.51, aggression: 0.5, rivalEtaSec: 105 }, objective: "money", modifiers: { extortMul: 0.94, passiveMul: 1.05, costMul: 1.16, territoryMul: 0.14 }, note: "Operasi gelap: biaya naik, waktu mepet. Pilih upgrade yang cepat balik modal." },
  { id:  54, name: "Kurir Kilat", startCapital: 72, targetMoney: 25000, timeLimitSec: 78, ai: { skill: 0.52, aggression: 0.51, rivalEtaSec: 106 }, objective: "money", modifiers: { extortMul: 0.98, passiveMul: 1.05, costMul: 1.16, territoryMul: 0.14 }, note: "Operasi gelap: biaya naik, waktu mepet. Pilih upgrade yang cepat balik modal." },
  { id:  55, name: "Kotak Hitam", startCapital: 71, targetMoney: 26650, timeLimitSec: 78, ai: { skill: 0.53, aggression: 0.52, rivalEtaSec: 104 }, objective: "money", modifiers: { extortMul: 0.93, passiveMul: 1.65, costMul: 1.16, territoryMul: 0.14 }, note: "Operasi gelap: biaya naik, waktu mepet. Pilih upgrade yang cepat balik modal." },
  { id:  56, name: "Lab Uang Palsu", startCapital: 70, targetMoney: 26700, timeLimitSec: 79, ai: { skill: 0.54, aggression: 0.53, rivalEtaSec: 104 }, objective: "networth", modifiers: { extortMul: 0.93, passiveMul: 1.06, costMul: 1.17, territoryMul: 0.17 }, note: "Operasi gelap: biaya naik, waktu mepet. Pilih upgrade yang cepat balik modal." },
  { id:  57, name: "Dokter Terlarang", startCapital: 69, targetMoney: 26750, timeLimitSec: 79, ai: { skill: 0.55, aggression: 0.54, rivalEtaSec: 109 }, objective: "money", modifiers: { extortMul: 0.97, passiveMul: 1.06, costMul: 1.17, territoryMul: 0.14 }, note: "Operasi gelap: biaya naik, waktu mepet. Pilih upgrade yang cepat balik modal." },
  { id:  58, name: "Jalur Tikus", startCapital: 68, targetMoney: 26800, timeLimitSec: 81, ai: { skill: 0.56, aggression: 0.55, rivalEtaSec: 112 }, objective: "money", modifiers: { extortMul: 0.93, passiveMul: 1.06, costMul: 1.17, territoryMul: 0.14 }, note: "Operasi gelap: biaya naik, waktu mepet. Pilih upgrade yang cepat balik modal." },
  { id:  59, name: "Operasi Fajar", startCapital: 67, targetMoney: 29600, timeLimitSec: 80, ai: { skill: 0.57, aggression: 0.56, rivalEtaSec: 108 }, objective: "money", modifiers: { extortMul: 0.93, passiveMul: 1.66, costMul: 1.18, territoryMul: 0.14 }, note: "Operasi gelap: biaya naik, waktu mepet. Pilih upgrade yang cepat balik modal." },
  { id:  60, name: "Bayangan Kota", startCapital: 66, targetMoney: 29650, timeLimitSec: 82, ai: { skill: 0.58, aggression: 0.57, rivalEtaSec: 114 }, objective: "money", modifiers: { extortMul: 0.97, passiveMul: 1.06, costMul: 1.18, territoryMul: 0.14 }, note: "Operasi gelap: biaya naik, waktu mepet. Pilih upgrade yang cepat balik modal." },
  { id:  61, name: "Razia Pertama", startCapital: 68, targetMoney: 32100, timeLimitSec: 81, ai: { skill: 0.59, aggression: 0.58, rivalEtaSec: 111 }, objective: "money", modifiers: { extortMul: 0.97, passiveMul: 1.66, costMul: 1.18, territoryMul: 0.17 }, note: "Polisi anti-mafia menekan. Kejar target sebelum rival menang." },
  { id:  62, name: "Tim Khusus", startCapital: 67, targetMoney: 32150, timeLimitSec: 83, ai: { skill: 0.6, aggression: 0.59, rivalEtaSec: 118 }, objective: "money", modifiers: { extortMul: 0.93, passiveMul: 1.06, costMul: 1.18, territoryMul: 0.14 }, note: "Polisi anti-mafia menekan. Kejar target sebelum rival menang." },
  { id:  63, name: "Saksi Kunci", startCapital: 66, targetMoney: 32200, timeLimitSec: 83, ai: { skill: 0.61, aggression: 0.6, rivalEtaSec: 114 }, objective: "networth", modifiers: { extortMul: 0.92, passiveMul: 1.06, costMul: 1.19, territoryMul: 0.14 }, note: "Polisi anti-mafia menekan. Kejar target sebelum rival menang." },
  { id:  64, name: "Pengadilan", startCapital: 65, targetMoney: 32250, timeLimitSec: 84, ai: { skill: 0.62, aggression: 0.61, rivalEtaSec: 119 }, objective: "money", modifiers: { extortMul: 0.96, passiveMul: 1.06, costMul: 1.19, territoryMul: 0.14 }, note: "Polisi anti-mafia menekan. Kejar target sebelum rival menang." },
  { id:  65, name: "Penjara Bawah Tanah", startCapital: 64, targetMoney: 34850, timeLimitSec: 84, ai: { skill: 0.62, aggression: 0.61, rivalEtaSec: 117 }, objective: "money", modifiers: { extortMul: 0.92, passiveMul: 1.66, costMul: 1.19, territoryMul: 0.14 }, note: "Polisi anti-mafia menekan. Kejar target sebelum rival menang." },
  { id:  66, name: "Buronan", startCapital: 63, targetMoney: 34900, timeLimitSec: 85, ai: { skill: 0.63, aggression: 0.62, rivalEtaSec: 123 }, objective: "money", modifiers: { extortMul: 0.92, passiveMul: 1.07, costMul: 1.2, territoryMul: 0.17 }, note: "Polisi anti-mafia menekan. Kejar target sebelum rival menang." },
  { id:  67, name: "Kota Terkunci", startCapital: 62, targetMoney: 34950, timeLimitSec: 85, ai: { skill: 0.64, aggression: 0.63, rivalEtaSec: 123 }, objective: "money", modifiers: { extortMul: 0.96, passiveMul: 1.07, costMul: 1.2, territoryMul: 0.14 }, note: "Polisi anti-mafia menekan. Kejar target sebelum rival menang." },
  { id:  68, name: "Malam Penangkapan", startCapital: 61, targetMoney: 35000, timeLimitSec: 87, ai: { skill: 0.65, aggression: 0.64, rivalEtaSec: 125 }, objective: "money", modifiers: { extortMul: 0.92, passiveMul: 1.07, costMul: 1.2, territoryMul: 0.14 }, note: "Polisi anti-mafia menekan. Kejar target sebelum rival menang." },
  { id:  69, name: "Jaksa Agung", startCapital: 60, targetMoney: 38350, timeLimitSec: 86, ai: { skill: 0.66, aggression: 0.65, rivalEtaSec: 122 }, objective: "money", modifiers: { extortMul: 0.92, passiveMul: 1.67, costMul: 1.21, territoryMul: 0.14 }, note: "Polisi anti-mafia menekan. Kejar target sebelum rival menang." },
  { id:  70, name: "Lolos dari Hukum", startCapital: 59, targetMoney: 40000, timeLimitSec: 88, ai: { skill: 0.67, aggression: 0.66, rivalEtaSec: 124 }, objective: "networth", modifiers: { extortMul: 0.96, passiveMul: 1.07, costMul: 1.21, territoryMul: 0.14 }, note: "Polisi anti-mafia menekan. Kejar target sebelum rival menang." },
  { id:  71, name: "Tiga Don", startCapital: 61, targetMoney: 41800, timeLimitSec: 87, ai: { skill: 0.68, aggression: 0.67, rivalEtaSec: 125 }, objective: "money", modifiers: { extortMul: 0.96, passiveMul: 1.67, costMul: 1.21, territoryMul: 0.17 }, note: "Perang keluarga: rival kejam. Jangan menunda." },
  { id:  72, name: "Meja Perundingan", startCapital: 60, targetMoney: 41850, timeLimitSec: 89, ai: { skill: 0.69, aggression: 0.68, rivalEtaSec: 133 }, objective: "money", modifiers: { extortMul: 0.91, passiveMul: 1.07, costMul: 1.22, territoryMul: 0.14 }, note: "Perang keluarga: rival kejam. Jangan menunda." },
  { id:  73, name: "Racun di Anggur", startCapital: 59, targetMoney: 41900, timeLimitSec: 89, ai: { skill: 0.7, aggression: 0.69, rivalEtaSec: 134 }, objective: "money", modifiers: { extortMul: 0.91, passiveMul: 1.07, costMul: 1.22, territoryMul: 0.14 }, note: "Perang keluarga: rival kejam. Jangan menunda." },
  { id:  74, name: "Pembunuhan Ganda", startCapital: 58, targetMoney: 41950, timeLimitSec: 90, ai: { skill: 0.71, aggression: 0.7, rivalEtaSec: 133 }, objective: "money", modifiers: { extortMul: 0.95, passiveMul: 1.07, costMul: 1.22, territoryMul: 0.14 }, note: "Perang keluarga: rival kejam. Jangan menunda." },
  { id:  75, name: "Gencatan Senjata Palsu", startCapital: 57, targetMoney: 44650, timeLimitSec: 90, ai: { skill: 0.72, aggression: 0.71, rivalEtaSec: 131 }, objective: "money", modifiers: { extortMul: 0.91, passiveMul: 1.67, costMul: 1.22, territoryMul: 0.14 }, note: "Perang keluarga: rival kejam. Jangan menunda." },
  { id:  76, name: "Keluarga Berdarah", startCapital: 56, targetMoney: 44700, timeLimitSec: 91, ai: { skill: 0.73, aggression: 0.72, rivalEtaSec: 138 }, objective: "money", modifiers: { extortMul: 0.91, passiveMul: 1.08, costMul: 1.23, territoryMul: 0.17 }, note: "Perang keluarga: rival kejam. Jangan menunda." },
  { id:  77, name: "Pesta Malam", startCapital: 55, targetMoney: 45500, timeLimitSec: 91, ai: { skill: 0.74, aggression: 0.73, rivalEtaSec: 133 }, objective: "networth", modifiers: { extortMul: 0.95, passiveMul: 1.08, costMul: 1.23, territoryMul: 0.14 }, note: "Perang keluarga: rival kejam. Jangan menunda." },
  { id:  78, name: "Pengkhianatan Capo", startCapital: 54, targetMoney: 45550, timeLimitSec: 93, ai: { skill: 0.75, aggression: 0.74, rivalEtaSec: 141 }, objective: "money", modifiers: { extortMul: 0.91, passiveMul: 1.08, costMul: 1.23, territoryMul: 0.14 }, note: "Perang keluarga: rival kejam. Jangan menunda." },
  { id:  79, name: "Duel Bawah Hujan", startCapital: 53, targetMoney: 48550, timeLimitSec: 92, ai: { skill: 0.75, aggression: 0.74, rivalEtaSec: 136 }, objective: "money", modifiers: { extortMul: 0.91, passiveMul: 1.68, costMul: 1.24, territoryMul: 0.14 }, note: "Perang keluarga: rival kejam. Jangan menunda." },
  { id:  80, name: "Don Terakhir", startCapital: 52, targetMoney: 48600, timeLimitSec: 94, ai: { skill: 0.76, aggression: 0.75, rivalEtaSec: 143 }, objective: "money", modifiers: { extortMul: 0.94, passiveMul: 1.08, costMul: 1.24, territoryMul: 0.14 }, note: "Perang keluarga: rival kejam. Jangan menunda." },
  { id:  81, name: "Bandara Gelap", startCapital: 54, targetMoney: 56850, timeLimitSec: 93, ai: { skill: 0.77, aggression: 0.76, rivalEtaSec: 136 }, objective: "networth", modifiers: { extortMul: 0.94, passiveMul: 1.68, costMul: 1.24, territoryMul: 0.17 }, note: "Jaringan internasional: target besar, tekanan besar." },
  { id:  82, name: "Rekening Luar Negeri", startCapital: 53, targetMoney: 56900, timeLimitSec: 95, ai: { skill: 0.78, aggression: 0.77, rivalEtaSec: 151 }, objective: "money", modifiers: { extortMul: 0.9, passiveMul: 1.08, costMul: 1.25, territoryMul: 0.14 }, note: "Jaringan internasional: target besar, tekanan besar." },
  { id:  83, name: "Kargo Dingin", startCapital: 52, targetMoney: 56950, timeLimitSec: 95, ai: { skill: 0.79, aggression: 0.78, rivalEtaSec: 152 }, objective: "money", modifiers: { extortMul: 0.9, passiveMul: 1.08, costMul: 1.25, territoryMul: 0.14 }, note: "Jaringan internasional: target besar, tekanan besar." },
  { id:  84, name: "Duta Bayaran", startCapital: 51, targetMoney: 57000, timeLimitSec: 96, ai: { skill: 0.8, aggression: 0.79, rivalEtaSec: 145 }, objective: "networth", modifiers: { extortMul: 0.94, passiveMul: 1.08, costMul: 1.25, territoryMul: 0.14 }, note: "Jaringan internasional: target besar, tekanan besar." },
  { id:  85, name: "Kartu Kredit Palsu", startCapital: 50, targetMoney: 57050, timeLimitSec: 96, ai: { skill: 0.81, aggression: 0.8, rivalEtaSec: 146 }, objective: "money", modifiers: { extortMul: 0.9, passiveMul: 1.68, costMul: 1.25, territoryMul: 0.14 }, note: "Jaringan internasional: target besar, tekanan besar." },
  { id:  86, name: "Kota Bebas", startCapital: 49, targetMoney: 57100, timeLimitSec: 98, ai: { skill: 0.82, aggression: 0.81, rivalEtaSec: 155 }, objective: "money", modifiers: { extortMul: 0.9, passiveMul: 1.09, costMul: 1.26, territoryMul: 0.17 }, note: "Jaringan internasional: target besar, tekanan besar." },
  { id:  87, name: "Jaringan Narkoba", startCapital: 48, targetMoney: 57150, timeLimitSec: 97, ai: { skill: 0.83, aggression: 0.82, rivalEtaSec: 148 }, objective: "networth", modifiers: { extortMul: 0.94, passiveMul: 1.09, costMul: 1.26, territoryMul: 0.14 }, note: "Jaringan internasional: target besar, tekanan besar." },
  { id:  88, name: "Bursa Gelap", startCapital: 47, targetMoney: 57200, timeLimitSec: 99, ai: { skill: 0.84, aggression: 0.83, rivalEtaSec: 157 }, objective: "money", modifiers: { extortMul: 0.89, passiveMul: 1.09, costMul: 1.26, territoryMul: 0.14 }, note: "Jaringan internasional: target besar, tekanan besar." },
  { id:  89, name: "Bank Dunia Bawah", startCapital: 46, targetMoney: 59850, timeLimitSec: 98, ai: { skill: 0.85, aggression: 0.84, rivalEtaSec: 151 }, objective: "money", modifiers: { extortMul: 0.89, passiveMul: 1.69, costMul: 1.27, territoryMul: 0.14 }, note: "Jaringan internasional: target besar, tekanan besar." },
  { id:  90, name: "Raja Ekspor", startCapital: 45, targetMoney: 61150, timeLimitSec: 100, ai: { skill: 0.86, aggression: 0.85, rivalEtaSec: 153 }, objective: "networth", modifiers: { extortMul: 0.93, passiveMul: 1.09, costMul: 1.27, territoryMul: 0.14 }, note: "Jaringan internasional: target besar, tekanan besar." },
  { id:  91, name: "Istana Baja", startCapital: 47, targetMoney: 71900, timeLimitSec: 100, ai: { skill: 0.87, aggression: 0.86, rivalEtaSec: 153 }, objective: "networth", modifiers: { extortMul: 0.93, passiveMul: 1.69, costMul: 1.27, territoryMul: 0.17 }, note: "Ujian akhir kerajaan kriminal. Bertahan, lalu raih tahtanya." },
  { id:  92, name: "Penjaga Malam", startCapital: 46, targetMoney: 71950, timeLimitSec: 101, ai: { skill: 0.88, aggression: 0.87, rivalEtaSec: 163 }, objective: "money", modifiers: { extortMul: 1.02, passiveMul: 1.09, costMul: 1.28, territoryMul: 0.14 }, note: "Ujian akhir kerajaan kriminal. Bertahan, lalu raih tahtanya." },
  { id:  93, name: "Dewan Don", startCapital: 45, targetMoney: 72000, timeLimitSec: 101, ai: { skill: 0.88, aggression: 0.87, rivalEtaSec: 163 }, objective: "networth", modifiers: { extortMul: 0.89, passiveMul: 1.09, costMul: 1.28, territoryMul: 0.14 }, note: "Ujian akhir kerajaan kriminal. Bertahan, lalu raih tahtanya." },
  { id:  94, name: "Perang Terakhir", startCapital: 44, targetMoney: 72050, timeLimitSec: 102, ai: { skill: 0.89, aggression: 0.88, rivalEtaSec: 168 }, objective: "money", modifiers: { extortMul: 0.93, passiveMul: 1.09, costMul: 1.28, territoryMul: 0.14 }, note: "Ujian akhir kerajaan kriminal. Bertahan, lalu raih tahtanya." },
  { id:  95, name: "Kota Membara", startCapital: 43, targetMoney: 72100, timeLimitSec: 102, ai: { skill: 0.9, aggression: 0.89, rivalEtaSec: 162 }, objective: "money", modifiers: { extortMul: 0.89, passiveMul: 1.69, costMul: 1.28, territoryMul: 0.14 }, note: "Ujian akhir kerajaan kriminal. Bertahan, lalu raih tahtanya." },
  { id:  96, name: "Pembersihan Besar", startCapital: 42, targetMoney: 72150, timeLimitSec: 104, ai: { skill: 0.91, aggression: 0.9, rivalEtaSec: 167 }, objective: "networth", modifiers: { extortMul: 0.88, passiveMul: 1.1, costMul: 1.29, territoryMul: 0.17 }, note: "Ujian akhir kerajaan kriminal. Bertahan, lalu raih tahtanya." },
  { id:  97, name: "Tahta Kosong", startCapital: 41, targetMoney: 72200, timeLimitSec: 103, ai: { skill: 0.92, aggression: 0.91, rivalEtaSec: 171 }, objective: "money", modifiers: { extortMul: 0.92, passiveMul: 1.1, costMul: 1.29, territoryMul: 0.14 }, note: "Ujian akhir kerajaan kriminal. Bertahan, lalu raih tahtanya." },
  { id:  98, name: "Mahkota Berdarah", startCapital: 40, targetMoney: 72250, timeLimitSec: 105, ai: { skill: 0.93, aggression: 0.92, rivalEtaSec: 169 }, objective: "networth", modifiers: { extortMul: 0.88, passiveMul: 1.1, costMul: 1.29, territoryMul: 0.14 }, note: "Ujian akhir kerajaan kriminal. Bertahan, lalu raih tahtanya." },
  { id:  99, name: "Hampir Raja", startCapital: 39, targetMoney: 79550, timeLimitSec: 104, ai: { skill: 0.94, aggression: 0.93, rivalEtaSec: 164 }, objective: "networth", modifiers: { extortMul: 0.88, passiveMul: 1.7, costMul: 1.3, territoryMul: 0.14 }, note: "Ujian akhir kerajaan kriminal. Bertahan, lalu raih tahtanya." },
  { id: 100, name: "Kerajaan Kriminal", startCapital: 38, targetMoney: 79600, timeLimitSec: 106, ai: { skill: 0.95, aggression: 0.94, rivalEtaSec: 172 }, objective: "money", modifiers: { extortMul: 1.05, passiveMul: 1.1, costMul: 1.3, territoryMul: 0.14 }, note: "Ujian akhir kerajaan kriminal. Bertahan, lalu raih tahtanya." },
];

const LEVEL_BY_ID = new Map(LEVELS.map((level) => [level.id, level]));

function mulberry32(a) {
  let s = a >>> 0;
  return function () {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t = (t + Math.imul(t ^ (t >>> 7), t | 61)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function round2(value) {
  return Math.round(value * 100) / 100;
}

/** Nilai kekayaan bersih: kas + nilai buku aset. Dipakai objective "networth". */
function netWorth(s) {
  return Math.floor(
    s.money +
    s.thugs * 50 +
    s.influence * 10 +
    s.territories * 500 +
    s.upgrades.weapons * 250 +
    s.upgrades.laundering * 500
  );
}

function metricOf(s, objective) {
  return objective === "networth" ? netWorth(s) : Math.floor(s.money);
}

function rivalEtaOf(level) {
  return Math.max(12, Number(level.ai?.rivalEtaSec) || Number(level.timeLimitSec) || 45);
}

function aiTierName(skill) {
  const s = Number(skill) || 0;
  if (s >= 0.9) return "Legenda";
  if (s >= 0.75) return "Don";
  if (s >= 0.6) return "Underboss";
  if (s >= 0.45) return "Capo";
  if (s >= 0.3) return "Bandar";
  if (s >= 0.15) return "Preman";
  return "Rookie";
}

/*
 * Reference bot untuk validasi target:
 * - 3 aksi/detik (klik manusia yang wajar).
 * - 70% waktu pertama: rekrut preman bila mampu.
 * - 30% terakhir: hoard (pemerasan).
 * - Tidak memakai senjata/cuci uang/ekspansi, jadi hasilnya lower-bound.
 * - Rival berjalan dengan rivalEtaSec + aggression yang sama seperti game.
 */
export function referenceBotResult(level, { actionsPerSec = 3 } = {}) {
  const mods = level.modifiers || {};
  const extortMul = mods.extortMul ?? 1;
  const passiveMul = mods.passiveMul ?? 1;
  const costMul = mods.costMul ?? 1;
  const territoryMul = mods.territoryMul ?? 0.1;
  const s = {
    money: Math.max(0, +level.startCapital || 0),
    thugs: 2,
    influence: 0,
    territories: 0,
    upgrades: { weapons: 0, laundering: 0 },
  };
  const seconds = Math.max(1, +level.timeLimitSec || 1);
  const dt = 1 / Math.max(0.5, +actionsPerSec || 3);
  const hoardAfter = seconds * 0.7;
  const baseEta = rivalEtaOf(level);
  const target = +level.targetMoney || Infinity;
  let t = 0;
  let rival = 0;
  let targetReachedAt = null;
  let rivalAtTarget = null;

  const terrMul = () => 1 + s.territories * territoryMul;
  const extort = () => Math.floor((10 + s.thugs * 5 * (1 + s.upgrades.weapons * 0.5)) * extortMul * terrMul());
  const passive = () => Math.floor(s.thugs * 2 * (1 + s.upgrades.laundering * 0.2) * passiveMul * terrMul());
  const recruitCost = () => 50 * costMul;

  while (t < seconds - 1e-9) {
    t += dt;
    const rivalMul = 1 - Math.min(0.5, s.territories * 0.1);
    rival += (1 / baseEta) * (1 + level.ai.aggression * (t / seconds)) * rivalMul * dt;
    s.money += passive() * dt;
    if (targetReachedAt === null && metricOf(s, level.objective) >= target) {
      targetReachedAt = t;
      rivalAtTarget = rival;
    }
    if (t < hoardAfter && s.money >= recruitCost()) {
      s.money -= recruitCost();
      s.thugs += 1;
    } else {
      s.money += extort();
    }
  }

  return {
    money: Math.floor(s.money),
    networth: netWorth(s),
    rival: Math.min(1, rival),
    rivalAtTarget,
    targetReachedAt,
    won: targetReachedAt !== null && (rivalAtTarget ?? 2) < 1,
    thugs: s.thugs,
  };
}

const ENDLESS_A = [
  "Kota Tenggelam", "Pelabuhan Liar", "Distrik Hitam", "Bursa Bayangan",
  "Istana Kartel", "Jalanan Panas", "Gudang Beku", "Markas Rahasia",
];
const ENDLESS_B = ["Utara", "Selatan", "Timur", "Barat", "Pusat", "Luar", "Bawah", "Merah"];

/** Level 101+ endless: deterministic dari nomor level (mulberry32). */
export function generateEndlessLevel(n) {
  const num = Math.max(CAMPAIGN_TOTAL + 1, Math.floor(+n || (CAMPAIGN_TOTAL + 1)));
  const k = num - CAMPAIGN_TOTAL;
  const rng = mulberry32((num * 2654435761) >>> 0);
  const pick = (arr) => arr[Math.floor(rng() * arr.length)];

  const timeLimitSec = Math.min(160, 96 + (k % 6) * 8);
  const startCapital = Math.max(25, 65 - Math.floor(k / 20) * 5);
  const skill = Math.min(0.99, 0.9 + k * 0.002);
  const aggression = Math.min(0.99, 0.86 + k * 0.002);
  const objective = rng() < 0.3 ? "networth" : "money";
  const modifiers = {
    extortMul: round2(0.86 + rng() * 0.2),
    passiveMul: round2(1 + rng() * 0.7),
    costMul: round2(1.2 + Math.min(0.35, k * 0.003)),
    territoryMul: round2(0.12 + Math.min(0.08, k * 0.0008)),
  };

  const def = {
    id: num,
    name: `${pick(ENDLESS_A)} ${pick(ENDLESS_B)} #${num}`,
    startCapital,
    targetMoney: 0,
    timeLimitSec,
    ai: { skill: round2(skill), aggression: round2(aggression), rivalEtaSec: 0 },
    objective,
    modifiers,
    note: "Skenario endless (seeded): capai target sebelum rival menguasai kota.",
    endless: true,
  };

  const full = referenceBotResult(def);
  const metric = objective === "networth" ? full.networth : full.money;
  def.targetMoney = Math.max(500, Math.floor((metric * 0.58) / 100) * 100);

  for (let attempt = 0; attempt < 8; attempt++) {
    const reach = referenceBotResult(def);
    const tTarget = reach.targetReachedAt ?? timeLimitSec * 0.9;
    def.ai.rivalEtaSec = Math.max(15, Math.round(tTarget * 1.3 * (1 + aggression * 0.5)));
    const check = referenceBotResult(def);
    if (check.won) break;
    def.targetMoney = Math.max(500, Math.floor((def.targetMoney * 0.88) / 100) * 100);
  }
  return def;
}

export function getLevelDef(n) {
  const num = Math.max(1, Math.floor(+n || 1));
  if (num <= CAMPAIGN_TOTAL) return LEVEL_BY_ID.get(num) || LEVELS[0];
  return generateEndlessLevel(num);
}

function freshCampaign() {
  return { schema: CAMPAIGN_SCHEMA, unlocked: 1, cleared: 0, bestByLevel: {} };
}

function loadCampaign() {
  try {
    for (const key of LEGACY_KEYS) {
      try { localStorage.removeItem(key); } catch (err) { /* storage blocked */ }
    }
    const raw = localStorage.getItem(CAMPAIGN_KEY);
    if (!raw) {
      /* Migrasi pertama dari prototipe: buang best score lama (bukan progres campaign). */
      try { localStorage.removeItem(META.bestKey); } catch (err) { /* storage blocked */ }
      return freshCampaign();
    }
    const data = JSON.parse(raw);
    if (!data || data.schema !== CAMPAIGN_SCHEMA) return freshCampaign();
    return {
      schema: CAMPAIGN_SCHEMA,
      unlocked: Math.max(1, Math.min(CAMPAIGN_MAX, Math.floor(Number(data.unlocked)) || 1)),
      cleared: Math.max(0, Math.floor(Number(data.cleared)) || 0),
      bestByLevel: data.bestByLevel && typeof data.bestByLevel === "object" ? data.bestByLevel : {},
    };
  } catch (err) {
    return freshCampaign();
  }
}

function saveCampaign(progress) {
  try {
    localStorage.setItem(CAMPAIGN_KEY, JSON.stringify({
      schema: CAMPAIGN_SCHEMA,
      unlocked: Math.max(1, Math.min(CAMPAIGN_MAX, Math.floor(Number(progress.unlocked)) || 1)),
      cleared: Math.max(0, Math.floor(Number(progress.cleared)) || 0),
      bestByLevel: progress.bestByLevel || {},
    }));
  } catch (err) { /* storage blocked */ }
}

const fmtMoney = (value) => Math.floor(Number(value) || 0).toLocaleString("en-US");

function formatTime(totalSeconds) {
  const sec = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
}

/* ================================================================
 * MOUNT
 * ================================================================ */
export function mount(root, context = {}) {
  const { mode = "ai", room = null, category = META.category, playerName = "Player", onExit = () => {} } = context;
  const online = mode === "room" && Boolean(room);
  const playerIndex = online && !room.isHost ? 1 : 0;
  let roomData = room?.room || null;
  let state = null;
  let tickInterval = null;

  let campaign = online ? null : loadCampaign();
  let campaignLevel = campaign ? Math.max(1, campaign.unlocked || 1) : 1;
  let run = null;
  let clockOffset = 0;
  let pausedAt = null;
  let helpPaused = false;

  function nowMs() {
    return Date.now() - clockOffset;
  }

  function activeMods() {
    return run?.def?.modifiers || { extortMul: 1, passiveMul: 1, costMul: 1, territoryMul: 0 };
  }

  function territoryBonus() {
    if (!run || !state) return 1;
    return 1 + state.territories * (Number(activeMods().territoryMul) || 0);
  }

  function getRecruitCost() { return Math.round(50 * (run ? activeMods().costMul : 1)); }
  function getBribeCost() { return Math.round(100 * (run ? activeMods().costMul : 1)); }
  function getWeaponCost() { return state ? Math.round(500 * (state.upgrades.weapons + 1) * (run ? activeMods().costMul : 1)) : 500; }
  function getLaunderingCost() { return state ? Math.round(1000 * (state.upgrades.laundering + 1) * (run ? activeMods().costMul : 1)) : 1000; }
  function getExpandCost() { return Math.round(500 * (run ? activeMods().costMul : 1)); }

  function getExtortIncome() {
    if (!state) return 10;
    const base = 10 + state.thugs * 5 * (1 + state.upgrades.weapons * 0.5);
    return Math.floor(base * (run ? activeMods().extortMul : 1) * territoryBonus());
  }

  function getPassiveIncome() {
    if (!state) return 0;
    const base = state.thugs * 2 * (1 + state.upgrades.laundering * 0.2);
    return Math.floor(base * (run ? activeMods().passiveMul : 1) * territoryBonus());
  }

  function makeInitialState(money = 100) {
    return {
      money,
      thugs: 2,
      influence: 0,
      day: 1,
      territories: 0,
      upgrades: { weapons: 0, laundering: 0 },
      rank: "Geng Jalanan",
    };
  }

  function updateRank() {
    if (!state) return;
    if (state.territories >= 5) state.rank = "Kerajaan Kriminal";
    else if (state.territories >= 3) state.rank = "Keluarga Mafia";
    else if (state.territories >= 1) state.rank = "Sindikat Lokal";
    else state.rank = "Geng Jalanan";
  }

  const ui = createGameShell(root, {
    prefix: "mafia-empire",
    category,
    hud: online ? {} : {
      chips: [
        { key: "level", label: "LEVEL" },
        { key: "target", label: "TARGET" },
        { key: "time", label: "TIME" },
        { key: "rival", label: "RIVAL", priority: "low" },
      ],
      values: { level: "1/100", target: "$0", time: "0:00", rival: "Rookie · 0%" },
    },
    board: { type: "canvas", width: 960, height: 540 },
    info: [
      { key: "money", label: "Uang" },
      { key: "thugs", label: "Preman" },
      { key: "influence", label: "Pengaruh" },
      { key: "day", label: "Hari" },
      { key: "rank", label: "Pangkat" },
      { key: "metric", label: "Nilai", hidden: true },
    ],
    controls: [
      { label: "Pemerasan", attrs: { "data-action": "extort" } },
      { label: "Rekrut Preman", attrs: { "data-action": "recruit" } },
      { label: "Suap", attrs: { "data-action": "bribe" } },
      { label: "Beli Senjata", attrs: { "data-action": "weapons" } },
      { label: "Cuci Uang", attrs: { "data-action": "laundering" } },
      { label: "Ekspansi Wilayah", attrs: { "data-action": "expand" } },
    ],
    overlays: {
      help: {
        title: "Cara Bermain",
        sections: [
          {
            title: "Campaign",
            items: [
              "Mode campaign berisi 100 level handcrafted, lalu endless dari level 101+.",
              "Setiap level punya target uang/nilai dan batas waktu. Capai target sebelum waktu habis dan sebelum rival menguasai kota.",
              "Beberapa level memakai net worth (kas + nilai aset) sebagai target; lihat chip TARGET/Nilai.",
              "Menang membuka level berikutnya. Progress tersimpan di mafiaEmpireCampaignV1.",
              "Campaign berjalan solo. Mode online room tetap tersedia untuk bermain bersama.",
            ],
          },
          {
            title: "Tujuan",
            items: [
              "Bangun kerajaan kriminal dari nol.",
              "Pangkat naik dengan menguasai wilayah: 1 Sindikat Lokal, 3 Keluarga Mafia, 5 Kerajaan Kriminal.",
            ],
          },
          {
            title: "Sumber Daya",
            items: [
              "Uang: untuk merekrut, menyuap, dan upgrade.",
              "Preman: meningkatkan pendapatan pasif dan pemerasan.",
              "Pengaruh: dibutuhkan untuk ekspansi wilayah.",
            ],
          },
          {
            title: "Aksi",
            items: [
              "Pemerasan: dapatkan uang cepat.",
              "Rekrut: tambah anggota geng.",
              "Suap: +10 pengaruh.",
              "Upgrade: senjata memperkuat pemerasan, cuci uang memperkuat pendapatan pasif.",
              "Ekspansi: -$500 dan -50 pengaruh untuk menambah wilayah.",
            ],
          },
          {
            title: "Rival AI",
            items: [
              "Bar rival naik seiring waktu. Makin tinggi skill/aggression, makin cepat.",
              "Setiap wilayah menambah pendapatan (sesuai modifier level) dan memperlambat rival 10% (maksimal 50%).",
              "Jika bar rival penuh sebelum target tercapai, level gagal.",
            ],
          },
        ],
        primary: "Mengerti, Bos!",
        primaryAction: "help-close",
      },
      pause: {
        title: "Jeda",
        body: "<p>Waktu dan rival berhenti selama jeda.</p>",
        primary: "Lanjut",
        primaryAction: "resume",
      },
      cheats: {
        title: "Cheat",
        closeLabel: "Tutup",
        closeAction: "cheats-close",
        paragraphs: ["Cheat menandai level ini; progres campaign tidak disimpan."],
        cardActions: [
          { key: "cheat", value: "money", label: "+$1.000", hint: "RUN" },
          { key: "cheat", value: "time", label: "+30 detik", hint: "RUN" },
          { key: "cheat", value: "win", label: "Menang instan", hint: "RUN" },
        ],
        note: "Hanya tersedia di mode campaign.",
      },
      over: {
        title: '<span id="over-title">Level Selesai</span>',
        body: '<p id="over-reason"></p><p id="over-score"></p>',
        footHTML: '<div class="gui-foot"><span class="gui-note" id="over-note"></span>' +
          '<button class="gui-btn gui-primary" type="button" data-ui-action="next" id="over-next">Level Berikutnya</button>' +
          '<button class="gui-btn" type="button" data-ui-action="retry">Ulangi</button>' +
          '<button class="gui-btn" type="button" data-ui-action="exit" data-exit>Keluar</button></div>',
      },
    },
  });

  function showOverlay(name) { ui.show(name); }
  function hideOverlay(name) { ui.hide(name); }
  function hideAllOverlays() {
    hideOverlay("help");
    hideOverlay("pause");
    hideOverlay("cheats");
    hideOverlay("over");
  }

  function updateInfo() {
    if (!state) return;
    ui.setChip("money", `$${fmtMoney(state.money)}`);
    ui.setChip("thugs", `${state.thugs} orang`);
    ui.setChip("influence", `${state.influence} poin`);
    ui.setChip("day", `Hari ${Math.floor(state.day)}`);
    ui.setChip("rank", `${state.rank} · ${state.territories} wilayah`);
    ui.setChip("metric", run ? `$${fmtMoney(metricOf(state, run.def.objective))}` : "—", {
      hidden: !run || run.def.objective !== "networth",
    });
  }

  function updateControls() {
    if (!state) return;
    const setBtn = (id, label) => {
      const el = root.querySelector(`[data-action="${id}"]`);
      if (!el) return;
      el.textContent = label;
      const canAfford = checkAfford(id);
      el.style.opacity = canAfford ? "1" : "0.5";
      el.style.cursor = canAfford ? "pointer" : "not-allowed";
    };
    setBtn("extort", `Pemerasan (+$${fmtMoney(getExtortIncome())})`);
    setBtn("recruit", `Rekrut Preman (-$${fmtMoney(getRecruitCost())})`);
    setBtn("bribe", `Suap (-$${fmtMoney(getBribeCost())}, +10 Pengaruh)`);
    setBtn("weapons", `Senjata Lv.${state.upgrades.weapons + 1} (-$${fmtMoney(getWeaponCost())})`);
    setBtn("laundering", `Cuci Uang Lv.${state.upgrades.laundering + 1} (-$${fmtMoney(getLaunderingCost())})`);
    setBtn("expand", `Ekspansi (-$${fmtMoney(getExpandCost())}, -50 Pengaruh)`);
  }

  function drawCanvas() {
    const canvas = root.querySelector("canvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;

    ctx.fillStyle = "#1a1a1a";
    ctx.fillRect(0, 0, w, h);

    const top = 0;
    const cols = 5;
    const rows = 2;
    const cellW = w / (cols + 1);
    const cellH = (h - top) / (rows + 1);

    for (let i = 0; i < cols * rows; i++) {
      const x = (i % cols) * cellW + cellW / 2;
      const y = top + Math.floor(i / cols) * cellH + cellH / 2;
      const isOwned = state ? i < state.territories : false;

      ctx.fillStyle = isOwned ? "#7f1d1d" : "#262626";
      ctx.strokeStyle = isOwned ? "#ef4444" : "#525252";
      ctx.lineWidth = 4;
      ctx.fillRect(x - 50, y - 50, 100, 100);
      ctx.strokeRect(x - 50, y - 50, 100, 100);

      ctx.fillStyle = isOwned ? "#ffffff" : "#a3a3a3";
      ctx.font = "bold 14px monospace";
      ctx.textAlign = "center";
      ctx.fillText(isOwned ? "DIKUASAI" : "NETRAL", x, y + 5);
    }

    ctx.fillStyle = "#fbbf24";
    ctx.beginPath();
    ctx.arc(w / 2, h - 130, 32, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#f59e0b";
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = "#000000";
    ctx.font = "bold 14px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("MARKAS", w / 2, h - 125);

    if (run && state) {
      const def = run.def;
      const barX = 24;
      const barY = h - 58;
      const barW = w - 48;
      const barH = 10;
      const pct = Math.max(0, Math.min(1, run.rival));
      ctx.fillStyle = "#3f3f46";
      ctx.fillRect(barX, barY, barW, barH);
      ctx.fillStyle = pct > 0.7 ? "#ef4444" : pct > 0.4 ? "#f59e0b" : "#22c55e";
      ctx.fillRect(barX, barY, barW * pct, barH);
      ctx.strokeStyle = "#52525b";
      ctx.lineWidth = 1;
      ctx.strokeRect(barX + 0.5, barY + 0.5, barW - 1, barH - 1);

      ctx.font = "bold 11px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.textAlign = "left";
      ctx.fillStyle = "#d4d4d8";
      ctx.fillText(`RIVAL ${aiTierName(def.ai.skill).toUpperCase()}`, barX, barY - 6);
      ctx.textAlign = "right";
      ctx.fillText(`${Math.floor(pct * 100)}%`, barX + barW, barY - 6);

      const metric = metricOf(state, def.objective);
      const remaining = Math.max(0, Math.ceil((run.endsAt - nowMs()) / 1000));
      ctx.font = "11px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.textAlign = "left";
      ctx.fillStyle = "#a1a1aa";
      ctx.fillText(
        `${def.objective === "networth" ? "NET WORTH" : "KAS"} $${fmtMoney(metric)} / $${fmtMoney(def.targetMoney)}`,
        barX,
        h - 34
      );
      ctx.textAlign = "right";
      ctx.fillText(formatTime(remaining), barX + barW, h - 34);

      ctx.fillStyle = "#71717a";
      ctx.textAlign = "left";
      ctx.fillText(def.note || "", barX, h - 12);
    }
  }

  function render() {
    if (!state) return;
    updateInfo();
    updateControls();
    drawCanvas();
  }

  function updateHud() {
    if (run && state) {
      const def = run.def;
      const remaining = Math.max(0, Math.ceil((run.endsAt - nowMs()) / 1000));
      ui.setChip("level", def.id > CAMPAIGN_TOTAL ? `${def.id}+` : `${def.id}/${CAMPAIGN_TOTAL}`);
      ui.setChip("target", `${def.objective === "networth" ? "NW " : ""}$${fmtMoney(def.targetMoney)}`);
      ui.setChip("time", formatTime(remaining));
      ui.setChip("rival", `${aiTierName(def.ai.skill)} · ${Math.floor(Math.min(1, run.rival) * 100)}%`);
    } else if (online) {
      ui.setChip("turn", room?.isHost ? "Host" : "Guest");
      if (state) {
        ui.setChip("gold", `$${fmtMoney(state.money)}`);
        ui.setChip("score", `${state.territories} wilayah`);
        try {
          ui.setChip("best", `$${fmtMoney(parseInt(localStorage.getItem(META.bestKey) || "0", 10))}`);
        } catch (err) { /* storage blocked */ }
      }
    }
    render();
  }

  function checkAfford(actionType) {
    if (!state) return false;
    switch (actionType) {
      case "recruit": return state.money >= getRecruitCost();
      case "bribe": return state.money >= getBribeCost();
      case "weapons": return state.money >= getWeaponCost();
      case "laundering": return state.money >= getLaunderingCost();
      case "expand": return state.money >= getExpandCost() && state.influence >= 50 && state.territories < 10;
      default: return true;
    }
  }

  function publish() {
    updateHud();
    if (online && room.isHost) {
      room.publishState(state).catch(console.warn);
      if (state.territories >= 5 && META.bestKey) {
        try {
          const currentBest = parseInt(localStorage.getItem(META.bestKey) || "0", 10);
          if (state.money > currentBest) localStorage.setItem(META.bestKey, Math.floor(state.money).toString());
        } catch (err) { /* storage blocked */ }
      }
    }
  }

  function applyAction(action, actor) {
    if (!state) return;
    const actionType = action.type || action;

    switch (actionType) {
      case "extort": {
        state.money += getExtortIncome();
        state.day += 0.1;
        break;
      }
      case "recruit": {
        const cost = getRecruitCost();
        if (state.money >= cost) {
          state.money -= cost;
          state.thugs += 1;
          state.day += 0.1;
        }
        break;
      }
      case "bribe": {
        const cost = getBribeCost();
        if (state.money >= cost) {
          state.money -= cost;
          state.influence += 10;
          state.day += 0.1;
        }
        break;
      }
      case "weapons": {
        const cost = getWeaponCost();
        if (state.money >= cost) {
          state.money -= cost;
          state.upgrades.weapons += 1;
          state.day += 0.5;
        }
        break;
      }
      case "laundering": {
        const cost = getLaunderingCost();
        if (state.money >= cost) {
          state.money -= cost;
          state.upgrades.laundering += 1;
          state.day += 0.5;
        }
        break;
      }
      case "expand": {
        const cost = getExpandCost();
        if (state.money >= cost && state.influence >= 50 && state.territories < 10) {
          state.money -= cost;
          state.influence -= 50;
          state.territories += 1;
          state.day += 1;
        }
        break;
      }
      default:
        break;
    }

    updateRank();
    publish();
    if (run && !online) checkCampaignEnd();
  }

  function submitAction(action) {
    if (online && !room.isHost) {
      room.sendAction(action).catch(console.warn);
      return;
    }
    applyAction(action, playerIndex);
  }

  function checkCampaignEnd() {
    if (!run || run.over || !state) return;
    if (nowMs() >= run.endsAt) { finishRun(false, "time"); return; }
    if (run.rival >= 1) { finishRun(false, "rival"); return; }
    if (metricOf(state, run.def.objective) >= run.def.targetMoney) finishRun(true, "target");
  }

  function finishRun(won, reason) {
    if (!run || run.over) return;
    run.over = true;
    run.won = Boolean(won);
    const def = run.def;
    const metric = state ? metricOf(state, def.objective) : 0;
    const targetLabel = `${def.objective === "networth" ? "NW " : ""}$${fmtMoney(def.targetMoney)}`;

    if (won && !run.cheated && campaign) {
      campaign.cleared = Math.max(campaign.cleared || 0, campaignLevel);
      campaign.unlocked = Math.max(campaign.unlocked || 1, Math.min(CAMPAIGN_MAX, campaignLevel + 1));
      campaign.bestByLevel = campaign.bestByLevel || {};
      const key = String(campaignLevel);
      campaign.bestByLevel[key] = Math.max(Number(campaign.bestByLevel[key]) || 0, metric);
      saveCampaign(campaign);
    }

    const title = root.querySelector("#over-title");
    const reasonEl = root.querySelector("#over-reason");
    const scoreEl = root.querySelector("#over-score");
    const noteEl = root.querySelector("#over-note");
    const nextBtn = root.querySelector("#over-next");
    const endless = campaignLevel > CAMPAIGN_TOTAL;

    if (title) {
      title.textContent = won
        ? `Level ${campaignLevel}${endless ? " (Endless)" : ""} Selesai`
        : reason === "rival" ? "Rival Menguasai Kota" : "Waktu Habis";
    }
    if (reasonEl) {
      reasonEl.textContent = won
        ? `Target ${targetLabel} tercapai dengan $${fmtMoney(metric)}.`
        : reason === "rival"
          ? `Bar rival penuh sebelum target ${targetLabel} tercapai.`
          : `Waktu habis. Target ${targetLabel} belum tercapai ($${fmtMoney(metric)}).`;
    }
    if (scoreEl) {
      scoreEl.textContent = `Level ${campaignLevel} · ${def.name} · ${def.objective === "networth" ? "Net worth" : "Kas"} $${fmtMoney(metric)} / $${fmtMoney(def.targetMoney)}`;
    }
    if (noteEl) {
      noteEl.textContent = run.cheated
        ? "Cheat aktif: progres tidak disimpan."
        : won
          ? (campaignLevel === CAMPAIGN_TOTAL ? "Campaign selesai: endless 101+ terbuka." : "Level berikutnya terbuka.")
          : "Coba lagi untuk membuka level ini.";
    }
    if (nextBtn) {
      nextBtn.hidden = !won || run.cheated;
      nextBtn.textContent = campaignLevel === CAMPAIGN_TOTAL
        ? "Mulai Endless 101"
        : endless ? "Next Endless" : "Level Berikutnya";
    }

    if (tickInterval) {
      clearInterval(tickInterval);
      tickInterval = null;
    }
    updateHud();
    showOverlay("over");
  }

  function startLevel(levelNum) {
    const def = getLevelDef(levelNum);
    campaignLevel = def.id;
    if (pausedAt) {
      clockOffset += Date.now() - pausedAt;
      pausedAt = null;
    }
    helpPaused = false;
    const startedAt = nowMs();
    run = {
      def,
      startedAt,
      endsAt: startedAt + def.timeLimitSec * 1000,
      lastTickAt: startedAt,
      rival: 0,
      over: false,
      won: false,
      cheated: false,
    };
    state = makeInitialState(def.startCapital);
    hideAllOverlays();
    updateHud();
    startTick();
  }

  function nextLevel() {
    if (!run || !run.won || run.cheated) return;
    startLevel(campaignLevel + 1);
  }

  function pauseGame() {
    if (!run || run.over || pausedAt) return;
    pausedAt = Date.now();
    showOverlay("pause");
  }

  function resumeGame() {
    if (pausedAt) {
      clockOffset += Date.now() - pausedAt;
      pausedAt = null;
    }
    helpPaused = false;
    hideOverlay("pause");
    hideOverlay("help");
  }

  function openHelp() {
    if (run && !run.over && !pausedAt) {
      pausedAt = Date.now();
      helpPaused = true;
    }
    showOverlay("help");
  }

  function closeHelp() {
    if (helpPaused && pausedAt) {
      clockOffset += Date.now() - pausedAt;
      pausedAt = null;
      helpPaused = false;
    }
    hideOverlay("help");
  }

  function applyCheat(kind) {
    if (online || !run || run.over) return;
    run.cheated = true;
    if (kind === "money") {
      state.money += 1000;
    } else if (kind === "time") {
      run.endsAt += 30000;
    } else if (kind === "win") {
      finishRun(true, "cheat");
      return;
    }
    updateHud();
  }

  function handleClick(event) {
    const target = event.target;
    if (target.closest("[data-exit]")) { onExit(); return; }
    if (target.closest("[data-help]")) { openHelp(); return; }
    if (target.closest("[data-cheats]")) { if (!online) showOverlay("cheats"); return; }
    if (target.closest("[data-pause]")) { if (!online) pauseGame(); return; }
    if (target.closest("[data-restart]")) { if (!online && run) startLevel(campaignLevel); return; }
    if (target.closest('[data-ui-action="help-close"]')) { closeHelp(); return; }
    if (target.closest('[data-ui-action="resume"]')) { resumeGame(); return; }
    if (target.closest('[data-ui-action="cheats-close"]')) { hideOverlay("cheats"); return; }
    if (target.closest('[data-ui-action="next"]')) { nextLevel(); return; }
    if (target.closest('[data-ui-action="retry"]')) { if (!online) startLevel(campaignLevel); return; }
    if (target.closest('[data-ui-action="exit"]')) { onExit(); return; }

    const cheatBtn = target.closest("[data-cheat]");
    if (cheatBtn) { applyCheat(cheatBtn.dataset.cheat); return; }

    const actionBtn = target.closest("[data-action]");
    if (actionBtn) {
      const actionType = actionBtn.dataset.action;
      if (checkAfford(actionType) || actionType === "extort") {
        submitAction({ type: actionType });
      }
    }
  }

  function startTick() {
    if (tickInterval) clearInterval(tickInterval);
    tickInterval = setInterval(() => {
      if (!state || pausedAt) return;
      const now = nowMs();

      if (run && !run.over) {
        const dt = Math.max(0, Math.min(2, (now - run.lastTickAt) / 1000));
        run.lastTickAt = now;
        const def = run.def;
        const elapsed = Math.max(0, (now - run.startedAt) / 1000);
        const x = Math.min(1, elapsed / Math.max(1, def.timeLimitSec));
        const rivalMul = 1 - Math.min(0.5, state.territories * 0.1);
        run.rival += (1 / Math.max(12, def.ai.rivalEtaSec || def.timeLimitSec)) *
          (1 + def.ai.aggression * x) * rivalMul * dt;

        if (now >= run.endsAt) { finishRun(false, "time"); return; }
        if (run.rival >= 1) { finishRun(false, "rival"); return; }
      }

      if (state.thugs > 0) {
        const income = getPassiveIncome();
        if (income > 0) {
          state.money += income;
          state.day += 0.1;
          publish();
        }
      }

      if (run && !run.over) checkCampaignEnd();
      updateHud();
    }, 1000);
  }

  root.addEventListener("click", handleClick);

  if (online) {
    room.onRoom((nextRoom) => { roomData = nextRoom; updateHud(); });
    if (room.isHost) {
      state = makeInitialState(100);
      publish();
      startTick();
      room.onAction((action) => applyAction(action, 1));
    } else {
      room.onState((nextState) => {
        state = nextState;
        updateHud();
      });
    }
    updateHud();
  } else {
    startLevel(campaignLevel);
  }

  return {
    destroy() {
      root.removeEventListener("click", handleClick);
      if (tickInterval) clearInterval(tickInterval);
      tickInterval = null;
    },
  };
}

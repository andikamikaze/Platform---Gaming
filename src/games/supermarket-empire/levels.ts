/*
 * Campaign data for supermarket-empire. Levels 1-100 are the handcrafted
 * LEVELS table from Gaming/supermarket-empire.js (extracted verbatim);
 * 101+ reuses the legacy deterministic endless generator.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import {
  MAX_PREDEFINED_LEVELS,
  clamp,
  estimateMoney,
  mulberry32,
  normalizeLevel,
  type RawLevel,
  type SupermarketLevel,
} from "./logic";

export const CAMPAIGN_LEVELS = MAX_PREDEFINED_LEVELS;

/* Ported verbatim from Gaming/supermarket-empire.js LEVELS. */
const LEGACY_LEVELS: RawLevel[] = [
  { id:  1, name: "Buka Toko", startMoney: 400, targetMoney: 470, dayLimit: 5, rent: 15, shelfSpace: 50, marketingLevel: 1, startRep: 55, modifiers: { incomeMul: 1, costMul: 1, spawnMul: 1, eventBias: 0 }, ai: { skill: 0.6, aggression: 0.3 }, note: "Tutorial: jaga stok, atur harga, dan capai target pertama." },
  { id:  2, name: "Stok Pertama", startMoney: 402, targetMoney: 500, dayLimit: 5, rent: 15, shelfSpace: 50, marketingLevel: 1, startRep: 55, modifiers: { incomeMul: 1, costMul: 1, spawnMul: 1, eventBias: 0.12 }, ai: { skill: 0.61, aggression: 0.31 }, note: "Tutorial: jaga stok, atur harga, dan capai target pertama." },
  { id:  3, name: "Harga Wajar", startMoney: 403, targetMoney: 500, dayLimit: 5, rent: 15, shelfSpace: 50, marketingLevel: 1, startRep: 55, modifiers: { incomeMul: 1, costMul: 1, spawnMul: 1, eventBias: 0.19 }, ai: { skill: 0.61, aggression: 0.31 }, note: "Tutorial: jaga stok, atur harga, dan capai target pertama." },
  { id:  4, name: "Pelanggan Pertama", startMoney: 402, targetMoney: 500, dayLimit: 5, rent: 15, shelfSpace: 50, marketingLevel: 1, startRep: 55, modifiers: { incomeMul: 1, costMul: 1.01, spawnMul: 1, eventBias: 0.19 }, ai: { skill: 0.62, aggression: 0.32 }, note: "Tutorial: jaga stok, atur harga, dan capai target pertama." },
  { id:  5, name: "Rak Penuh", startMoney: 399, targetMoney: 500, dayLimit: 5, rent: 15, shelfSpace: 50, marketingLevel: 1, startRep: 55, modifiers: { incomeMul: 1, costMul: 1.01, spawnMul: 1, eventBias: 0.12 }, ai: { skill: 0.62, aggression: 0.32 }, note: "Tutorial: jaga stok, atur harga, dan capai target pertama." },
  { id:  6, name: "Promo Kecil", startMoney: 394, targetMoney: 500, dayLimit: 6, rent: 15, shelfSpace: 50, marketingLevel: 1, startRep: 55, modifiers: { incomeMul: 1, costMul: 1.01, spawnMul: 1, eventBias: 0 }, ai: { skill: 0.63, aggression: 0.33 }, note: "Tutorial: jaga stok, atur harga, dan capai target pertama." },
  { id:  7, name: "Hari Sepi", startMoney: 390, targetMoney: 460, dayLimit: 6, rent: 15, shelfSpace: 50, marketingLevel: 1, startRep: 55, modifiers: { incomeMul: 1, costMul: 1.01, spawnMul: 1, eventBias: -0.12 }, ai: { skill: 0.63, aggression: 0.33 }, note: "Tutorial: jaga stok, atur harga, dan capai target pertama." },
  { id:  8, name: "Stok Menipis", startMoney: 387, targetMoney: 420, dayLimit: 6, rent: 15, shelfSpace: 50, marketingLevel: 1, startRep: 55, modifiers: { incomeMul: 1, costMul: 1.02, spawnMul: 1, eventBias: -0.19 }, ai: { skill: 0.64, aggression: 0.34 }, note: "Tutorial: jaga stok, atur harga, dan capai target pertama." },
  { id:  9, name: "Kejar Modal", startMoney: 385, targetMoney: 420, dayLimit: 6, rent: 15, shelfSpace: 50, marketingLevel: 1, startRep: 55, modifiers: { incomeMul: 1, costMul: 1.02, spawnMul: 1, eventBias: -0.19 }, ai: { skill: 0.64, aggression: 0.34 }, note: "Tutorial: jaga stok, atur harga, dan capai target pertama." },
  { id: 10, name: "Minggu Pertama", startMoney: 386, targetMoney: 450, dayLimit: 6, rent: 15, shelfSpace: 50, marketingLevel: 1, startRep: 55, modifiers: { incomeMul: 1, costMul: 1.02, spawnMul: 1, eventBias: -0.12 }, ai: { skill: 0.65, aggression: 0.35 }, note: "Tutorial: jaga stok, atur harga, dan capai target pertama." },
  { id: 11, name: "Pasar Pagi", startMoney: 395, targetMoney: 445, dayLimit: 6, rent: 15, shelfSpace: 50, marketingLevel: 1, startRep: 50, modifiers: { incomeMul: 1, costMul: 1.02, spawnMul: 1, eventBias: -0.2 }, ai: { skill: 0.65, aggression: 0.35 }, note: "Permintaan sembako tinggi - jaga rak apel, roti, dan susu." },
  { id: 12, name: "Sayur Segar", startMoney: 398, targetMoney: 500, dayLimit: 6, rent: 15, shelfSpace: 50, marketingLevel: 1, startRep: 50, modifiers: { incomeMul: 1, costMul: 1.02, spawnMul: 1, eventBias: -0.04 }, ai: { skill: 0.66, aggression: 0.36 }, note: "Permintaan sembako tinggi - jaga rak apel, roti, dan susu." },
  { id: 13, name: "Roti Hangat", startMoney: 399, targetMoney: 540, dayLimit: 6, rent: 15, shelfSpace: 50, marketingLevel: 1, startRep: 50, modifiers: { incomeMul: 1, costMul: 1.02, spawnMul: 1, eventBias: 0.08 }, ai: { skill: 0.66, aggression: 0.36 }, note: "Permintaan sembako tinggi - jaga rak apel, roti, dan susu." },
  { id: 14, name: "Susu Pagi", startMoney: 398, targetMoney: 530, dayLimit: 6, rent: 15, shelfSpace: 50, marketingLevel: 1, startRep: 50, modifiers: { incomeMul: 1, costMul: 1.03, spawnMul: 0.99, eventBias: 0.11 }, ai: { skill: 0.67, aggression: 0.37 }, note: "Permintaan sembako tinggi - jaga rak apel, roti, dan susu." },
  { id: 15, name: "Antre Pertama", startMoney: 394, targetMoney: 520, dayLimit: 6, rent: 15, shelfSpace: 50, marketingLevel: 1, startRep: 50, modifiers: { incomeMul: 1, costMul: 1.03, spawnMul: 0.99, eventBias: 0.06 }, ai: { skill: 0.67, aggression: 0.37 }, note: "Permintaan sembako tinggi - jaga rak apel, roti, dan susu." },
  { id: 16, name: "Harga Naik", startMoney: 389, targetMoney: 490, dayLimit: 7, rent: 16, shelfSpace: 50, marketingLevel: 1, startRep: 50, modifiers: { incomeMul: 1, costMul: 1.03, spawnMul: 0.99, eventBias: -0.03 }, ai: { skill: 0.68, aggression: 0.38 }, note: "Permintaan sembako tinggi - jaga rak apel, roti, dan susu." },
  { id: 17, name: "Hujan Pembeli", startMoney: 384, targetMoney: 470, dayLimit: 7, rent: 16, shelfSpace: 50, marketingLevel: 1, startRep: 50, modifiers: { incomeMul: 1, costMul: 1.03, spawnMul: 0.99, eventBias: -0.13 }, ai: { skill: 0.68, aggression: 0.38 }, note: "Permintaan sembako tinggi - jaga rak apel, roti, dan susu." },
  { id: 18, name: "Etalase Baru", startMoney: 381, targetMoney: 470, dayLimit: 7, rent: 16, shelfSpace: 50, marketingLevel: 1, startRep: 50, modifiers: { incomeMul: 1, costMul: 1.04, spawnMul: 0.98, eventBias: -0.18 }, ai: { skill: 0.69, aggression: 0.39 }, note: "Permintaan sembako tinggi - jaga rak apel, roti, dan susu." },
  { id: 19, name: "Pelanggan Setia", startMoney: 380, targetMoney: 470, dayLimit: 7, rent: 16, shelfSpace: 50, marketingLevel: 1, startRep: 50, modifiers: { incomeMul: 1, costMul: 1.04, spawnMul: 0.98, eventBias: -0.14 }, ai: { skill: 0.69, aggression: 0.39 }, note: "Permintaan sembako tinggi - jaga rak apel, roti, dan susu." },
  { id: 20, name: "Ujian Toko", startMoney: 381, targetMoney: 530, dayLimit: 7, rent: 16, shelfSpace: 50, marketingLevel: 1, startRep: 50, modifiers: { incomeMul: 1, costMul: 1.04, spawnMul: 0.98, eventBias: -0.03 }, ai: { skill: 0.7, aggression: 0.4 }, note: "Permintaan sembako tinggi - jaga rak apel, roti, dan susu." },
  { id: 21, name: "Jam Sibuk", startMoney: 390, targetMoney: 580, dayLimit: 7, rent: 16, shelfSpace: 50, marketingLevel: 1, startRep: 50, modifiers: { incomeMul: 1, costMul: 1.04, spawnMul: 0.96, eventBias: 0.2 }, ai: { skill: 0.7, aggression: 0.4 }, note: "Elektronik laris - margin besar, tapi stoknya mahal." },
  { id: 22, name: "Elektronik Laris", startMoney: 393, targetMoney: 650, dayLimit: 7, rent: 16, shelfSpace: 50, marketingLevel: 1, startRep: 50, modifiers: { incomeMul: 1, costMul: 1.04, spawnMul: 0.96, eventBias: 0.37 }, ai: { skill: 0.7, aggression: 0.4 }, note: "Elektronik laris - margin besar, tapi stoknya mahal." },
  { id: 23, name: "Kasir Cepat", startMoney: 395, targetMoney: 670, dayLimit: 7, rent: 16, shelfSpace: 50, marketingLevel: 1, startRep: 50, modifiers: { incomeMul: 1, costMul: 1.04, spawnMul: 0.95, eventBias: 0.48 }, ai: { skill: 0.71, aggression: 0.41 }, note: "Elektronik laris - margin besar, tapi stoknya mahal." },
  { id: 24, name: "Rak Elektronik", startMoney: 394, targetMoney: 660, dayLimit: 7, rent: 16, shelfSpace: 50, marketingLevel: 1, startRep: 50, modifiers: { incomeMul: 1, costMul: 1.05, spawnMul: 0.95, eventBias: 0.5 }, ai: { skill: 0.71, aggression: 0.41 }, note: "Elektronik laris - margin besar, tapi stoknya mahal." },
  { id: 25, name: "Diskon Kilat", startMoney: 390, targetMoney: 650, dayLimit: 7, rent: 16, shelfSpace: 50, marketingLevel: 1, startRep: 50, modifiers: { incomeMul: 1, costMul: 1.05, spawnMul: 0.95, eventBias: 0.44 }, ai: { skill: 0.72, aggression: 0.42 }, note: "Elektronik laris - margin besar, tapi stoknya mahal." },
  { id: 26, name: "Pelanggan Rewel", startMoney: 384, targetMoney: 650, dayLimit: 8, rent: 17, shelfSpace: 50, marketingLevel: 1, startRep: 50, modifiers: { incomeMul: 1, costMul: 1.05, spawnMul: 0.94, eventBias: 0.31 }, ai: { skill: 0.72, aggression: 0.42 }, note: "Elektronik laris - margin besar, tapi stoknya mahal." },
  { id: 27, name: "Stok Cepat Habis", startMoney: 379, targetMoney: 620, dayLimit: 8, rent: 17, shelfSpace: 50, marketingLevel: 1, startRep: 50, modifiers: { incomeMul: 1, costMul: 1.05, spawnMul: 0.94, eventBias: 0.19 }, ai: { skill: 0.73, aggression: 0.43 }, note: "Elektronik laris - margin besar, tapi stoknya mahal." },
  { id: 28, name: "Shift Panjang", startMoney: 375, targetMoney: 610, dayLimit: 8, rent: 17, shelfSpace: 50, marketingLevel: 1, startRep: 50, modifiers: { incomeMul: 1, costMul: 1.06, spawnMul: 0.94, eventBias: 0.12 }, ai: { skill: 0.73, aggression: 0.43 }, note: "Elektronik laris - margin besar, tapi stoknya mahal." },
  { id: 29, name: "Reputasi Emas", startMoney: 374, targetMoney: 620, dayLimit: 8, rent: 17, shelfSpace: 50, marketingLevel: 1, startRep: 50, modifiers: { incomeMul: 1, costMul: 1.06, spawnMul: 0.93, eventBias: 0.14 }, ai: { skill: 0.74, aggression: 0.44 }, note: "Elektronik laris - margin besar, tapi stoknya mahal." },
  { id: 30, name: "Separuh Jalan", startMoney: 376, targetMoney: 640, dayLimit: 8, rent: 17, shelfSpace: 50, marketingLevel: 1, startRep: 50, modifiers: { incomeMul: 1, costMul: 1.06, spawnMul: 0.93, eventBias: 0.25 }, ai: { skill: 0.74, aggression: 0.44 }, note: "Elektronik laris - margin besar, tapi stoknya mahal." },
  { id: 31, name: "Gadget Baru", startMoney: 385, targetMoney: 770, dayLimit: 9, rent: 17, shelfSpace: 50, marketingLevel: 1, startRep: 50, modifiers: { incomeMul: 1.05, costMul: 1.06, spawnMul: 0.92, eventBias: 0.3 }, ai: { skill: 0.74, aggression: 0.44 }, note: "Pelanggan VIP - harga tinggi masih diterima." },
  { id: 32, name: "TV Bekas", startMoney: 389, targetMoney: 850, dayLimit: 9, rent: 17, shelfSpace: 50, marketingLevel: 1, startRep: 50, modifiers: { incomeMul: 1.05, costMul: 1.06, spawnMul: 0.92, eventBias: 0.5 }, ai: { skill: 0.74, aggression: 0.44 }, note: "Pelanggan VIP - harga tinggi masih diterima." },
  { id: 33, name: "Kulkas Laku", startMoney: 391, targetMoney: 940, dayLimit: 9, rent: 17, shelfSpace: 50, marketingLevel: 1, startRep: 50, modifiers: { incomeMul: 1.05, costMul: 1.06, spawnMul: 0.92, eventBias: 0.63 }, ai: { skill: 0.75, aggression: 0.45 }, note: "Pelanggan VIP - harga tinggi masih diterima." },
  { id: 34, name: "Antre Elektronik", startMoney: 390, targetMoney: 940, dayLimit: 9, rent: 17, shelfSpace: 50, marketingLevel: 1, startRep: 50, modifiers: { incomeMul: 1.05, costMul: 1.07, spawnMul: 0.91, eventBias: 0.65 }, ai: { skill: 0.75, aggression: 0.45 }, note: "Pelanggan VIP - harga tinggi masih diterima." },
  { id: 35, name: "Margin Tebal", startMoney: 386, targetMoney: 900, dayLimit: 9, rent: 17, shelfSpace: 50, marketingLevel: 1, startRep: 50, modifiers: { incomeMul: 1.05, costMul: 1.07, spawnMul: 0.91, eventBias: 0.57 }, ai: { skill: 0.75, aggression: 0.45 }, note: "Pelanggan VIP - harga tinggi masih diterima." },
  { id: 36, name: "Hari Besar", startMoney: 379, targetMoney: 890, dayLimit: 10, rent: 18, shelfSpace: 50, marketingLevel: 1, startRep: 50, modifiers: { incomeMul: 1.05, costMul: 1.07, spawnMul: 0.91, eventBias: 0.41 }, ai: { skill: 0.76, aggression: 0.46 }, note: "Pelanggan VIP - harga tinggi masih diterima." },
  { id: 37, name: "Stok Mahal", startMoney: 373, targetMoney: 820, dayLimit: 10, rent: 18, shelfSpace: 50, marketingLevel: 1, startRep: 50, modifiers: { incomeMul: 1.05, costMul: 1.07, spawnMul: 0.91, eventBias: 0.26 }, ai: { skill: 0.76, aggression: 0.46 }, note: "Pelanggan VIP - harga tinggi masih diterima." },
  { id: 38, name: "Pembeli VIP", startMoney: 369, targetMoney: 830, dayLimit: 10, rent: 18, shelfSpace: 50, marketingLevel: 1, startRep: 50, modifiers: { incomeMul: 1.05, costMul: 1.08, spawnMul: 0.9, eventBias: 0.17 }, ai: { skill: 0.76, aggression: 0.46 }, note: "Pelanggan VIP - harga tinggi masih diterima." },
  { id: 39, name: "Etalase Ganda", startMoney: 368, targetMoney: 840, dayLimit: 10, rent: 18, shelfSpace: 50, marketingLevel: 1, startRep: 50, modifiers: { incomeMul: 1.05, costMul: 1.08, spawnMul: 0.9, eventBias: 0.19 }, ai: { skill: 0.77, aggression: 0.47 }, note: "Pelanggan VIP - harga tinggi masih diterima." },
  { id: 40, name: "Ujian Tengah", startMoney: 370, targetMoney: 820, dayLimit: 10, rent: 18, shelfSpace: 50, marketingLevel: 1, startRep: 50, modifiers: { incomeMul: 1.05, costMul: 1.08, spawnMul: 0.9, eventBias: 0.32 }, ai: { skill: 0.77, aggression: 0.47 }, note: "Pelanggan VIP - harga tinggi masih diterima." },
  { id: 41, name: "Pemasok Naik", startMoney: 380, targetMoney: 670, dayLimit: 10, rent: 18, shelfSpace: 50, marketingLevel: 1, startRep: 50, modifiers: { incomeMul: 1, costMul: 1.08, spawnMul: 0.9, eventBias: 0 }, ai: { skill: 0.77, aggression: 0.47 }, note: "Pemasok menaikkan harga - kelola modal dengan hati-hati." },
  { id: 42, name: "Inflasi", startMoney: 385, targetMoney: 790, dayLimit: 10, rent: 18, shelfSpace: 50, marketingLevel: 1, startRep: 50, modifiers: { incomeMul: 1, costMul: 1.08, spawnMul: 0.9, eventBias: 0.21 }, ai: { skill: 0.77, aggression: 0.47 }, note: "Pemasok menaikkan harga - kelola modal dengan hati-hati." },
  { id: 43, name: "Tawar Menawar", startMoney: 387, targetMoney: 820, dayLimit: 10, rent: 18, shelfSpace: 50, marketingLevel: 1, startRep: 50, modifiers: { incomeMul: 1, costMul: 1.08, spawnMul: 0.9, eventBias: 0.35 }, ai: { skill: 0.78, aggression: 0.48 }, note: "Pemasok menaikkan harga - kelola modal dengan hati-hati." },
  { id: 44, name: "Margin Tipis", startMoney: 386, targetMoney: 820, dayLimit: 10, rent: 18, shelfSpace: 50, marketingLevel: 1, startRep: 50, modifiers: { incomeMul: 1, costMul: 1.09, spawnMul: 0.89, eventBias: 0.37 }, ai: { skill: 0.78, aggression: 0.48 }, note: "Pemasok menaikkan harga - kelola modal dengan hati-hati." },
  { id: 45, name: "Pelanggan Pintar", startMoney: 381, targetMoney: 750, dayLimit: 10, rent: 18, shelfSpace: 50, marketingLevel: 1, startRep: 50, modifiers: { incomeMul: 1, costMul: 1.09, spawnMul: 0.89, eventBias: 0.28 }, ai: { skill: 0.78, aggression: 0.48 }, note: "Pemasok menaikkan harga - kelola modal dengan hati-hati." },
  { id: 46, name: "Pasar Malam", startMoney: 374, targetMoney: 790, dayLimit: 11, rent: 19, shelfSpace: 50, marketingLevel: 1, startRep: 50, modifiers: { incomeMul: 1, costMul: 1.09, spawnMul: 0.89, eventBias: 0.11 }, ai: { skill: 0.79, aggression: 0.49 }, note: "Pemasok menaikkan harga - kelola modal dengan hati-hati." },
  { id: 47, name: "Serba Mahal", startMoney: 368, targetMoney: 700, dayLimit: 11, rent: 19, shelfSpace: 50, marketingLevel: 1, startRep: 50, modifiers: { incomeMul: 1, costMul: 1.09, spawnMul: 0.89, eventBias: -0.05 }, ai: { skill: 0.79, aggression: 0.49 }, note: "Pemasok menaikkan harga - kelola modal dengan hati-hati." },
  { id: 48, name: "Stok Terbatas", startMoney: 363, targetMoney: 650, dayLimit: 11, rent: 19, shelfSpace: 50, marketingLevel: 1, startRep: 50, modifiers: { incomeMul: 1, costMul: 1.1, spawnMul: 0.88, eventBias: -0.15 }, ai: { skill: 0.79, aggression: 0.49 }, note: "Pemasok menaikkan harga - kelola modal dengan hati-hati." },
  { id: 49, name: "Putar Modal", startMoney: 362, targetMoney: 650, dayLimit: 11, rent: 19, shelfSpace: 50, marketingLevel: 1, startRep: 50, modifiers: { incomeMul: 1, costMul: 1.1, spawnMul: 0.88, eventBias: -0.13 }, ai: { skill: 0.8, aggression: 0.5 }, note: "Pemasok menaikkan harga - kelola modal dengan hati-hati." },
  { id: 50, name: "Setengah Abad", startMoney: 364, targetMoney: 710, dayLimit: 11, rent: 19, shelfSpace: 50, marketingLevel: 1, startRep: 50, modifiers: { incomeMul: 1, costMul: 1.1, spawnMul: 0.88, eventBias: 0.01 }, ai: { skill: 0.8, aggression: 0.5 }, note: "Pemasok menaikkan harga - kelola modal dengan hati-hati." },
  { id: 51, name: "Toko Seberang", startMoney: 375, targetMoney: 870, dayLimit: 12, rent: 19, shelfSpace: 50, marketingLevel: 2, startRep: 50, modifiers: { incomeMul: 1.02, costMul: 1.1, spawnMul: 0.86, eventBias: 0.2 }, ai: { skill: 0.8, aggression: 0.5 }, note: "Kompetisi ketat - pelanggan lebih pemilih." },
  { id: 52, name: "Perang Harga", startMoney: 380, targetMoney: 1020, dayLimit: 12, rent: 19, shelfSpace: 50, marketingLevel: 2, startRep: 50, modifiers: { incomeMul: 1.02, costMul: 1.1, spawnMul: 0.86, eventBias: 0.43 }, ai: { skill: 0.8, aggression: 0.5 }, note: "Kompetisi ketat - pelanggan lebih pemilih." },
  { id: 53, name: "Promo Besar", startMoney: 382, targetMoney: 1050, dayLimit: 12, rent: 19, shelfSpace: 50, marketingLevel: 2, startRep: 50, modifiers: { incomeMul: 1.02, costMul: 1.1, spawnMul: 0.86, eventBias: 0.58 }, ai: { skill: 0.81, aggression: 0.51 }, note: "Kompetisi ketat - pelanggan lebih pemilih." },
  { id: 54, name: "Pelanggan Bimbang", startMoney: 381, targetMoney: 1070, dayLimit: 12, rent: 19, shelfSpace: 50, marketingLevel: 2, startRep: 50, modifiers: { incomeMul: 1.02, costMul: 1.11, spawnMul: 0.85, eventBias: 0.61 }, ai: { skill: 0.81, aggression: 0.51 }, note: "Kompetisi ketat - pelanggan lebih pemilih." },
  { id: 55, name: "Reputasi Diuji", startMoney: 377, targetMoney: 1020, dayLimit: 12, rent: 19, shelfSpace: 50, marketingLevel: 2, startRep: 50, modifiers: { incomeMul: 1.02, costMul: 1.11, spawnMul: 0.85, eventBias: 0.51 }, ai: { skill: 0.81, aggression: 0.51 }, note: "Kompetisi ketat - pelanggan lebih pemilih." },
  { id: 56, name: "Karyawan Baru", startMoney: 369, targetMoney: 1000, dayLimit: 13, rent: 20, shelfSpace: 50, marketingLevel: 2, startRep: 50, modifiers: { incomeMul: 1.02, costMul: 1.11, spawnMul: 0.85, eventBias: 0.34 }, ai: { skill: 0.82, aggression: 0.52 }, note: "Kompetisi ketat - pelanggan lebih pemilih." },
  { id: 57, name: "Iklan Radio", startMoney: 362, targetMoney: 930, dayLimit: 13, rent: 20, shelfSpace: 50, marketingLevel: 2, startRep: 50, modifiers: { incomeMul: 1.02, costMul: 1.11, spawnMul: 0.85, eventBias: 0.17 }, ai: { skill: 0.82, aggression: 0.52 }, note: "Kompetisi ketat - pelanggan lebih pemilih." },
  { id: 58, name: "Gerai Kedua", startMoney: 358, targetMoney: 850, dayLimit: 13, rent: 20, shelfSpace: 50, marketingLevel: 2, startRep: 50, modifiers: { incomeMul: 1.02, costMul: 1.12, spawnMul: 0.84, eventBias: 0.07 }, ai: { skill: 0.82, aggression: 0.52 }, note: "Kompetisi ketat - pelanggan lebih pemilih." },
  { id: 59, name: "Jam Malam", startMoney: 356, targetMoney: 910, dayLimit: 13, rent: 20, shelfSpace: 50, marketingLevel: 2, startRep: 50, modifiers: { incomeMul: 1.02, costMul: 1.12, spawnMul: 0.84, eventBias: 0.1 }, ai: { skill: 0.83, aggression: 0.53 }, note: "Kompetisi ketat - pelanggan lebih pemilih." },
  { id: 60, name: "Target Korporat", startMoney: 359, targetMoney: 900, dayLimit: 13, rent: 20, shelfSpace: 50, marketingLevel: 2, startRep: 50, modifiers: { incomeMul: 1.02, costMul: 1.12, spawnMul: 0.84, eventBias: 0.25 }, ai: { skill: 0.83, aggression: 0.53 }, note: "Kompetisi ketat - pelanggan lebih pemilih." },
  { id: 61, name: "Pasokan Seret", startMoney: 370, targetMoney: 750, dayLimit: 13, rent: 20, shelfSpace: 50, marketingLevel: 1, startRep: 50, modifiers: { incomeMul: 0.98, costMul: 1.12, spawnMul: 0.82, eventBias: -0.1 }, ai: { skill: 0.83, aggression: 0.53 }, note: "Rantai pasok seret - rak terbatas, stok harus efisien." },
  { id: 62, name: "Gudang Penuh", startMoney: 375, targetMoney: 860, dayLimit: 13, rent: 20, shelfSpace: 49, marketingLevel: 1, startRep: 50, modifiers: { incomeMul: 0.98, costMul: 1.12, spawnMul: 0.82, eventBias: 0.14 }, ai: { skill: 0.83, aggression: 0.53 }, note: "Rantai pasok seret - rak terbatas, stok harus efisien." },
  { id: 63, name: "Rak Sempit", startMoney: 378, targetMoney: 910, dayLimit: 13, rent: 20, shelfSpace: 49, marketingLevel: 1, startRep: 50, modifiers: { incomeMul: 0.98, costMul: 1.13, spawnMul: 0.82, eventBias: 0.31 }, ai: { skill: 0.84, aggression: 0.54 }, note: "Rantai pasok seret - rak terbatas, stok harus efisien." },
  { id: 64, name: "Distributor Baru", startMoney: 377, targetMoney: 1000, dayLimit: 14, rent: 20, shelfSpace: 48, marketingLevel: 1, startRep: 50, modifiers: { incomeMul: 0.98, costMul: 1.13, spawnMul: 0.81, eventBias: 0.34 }, ai: { skill: 0.84, aggression: 0.54 }, note: "Rantai pasok seret - rak terbatas, stok harus efisien." },
  { id: 65, name: "Barang Langka", startMoney: 372, targetMoney: 970, dayLimit: 14, rent: 20, shelfSpace: 48, marketingLevel: 1, startRep: 50, modifiers: { incomeMul: 0.98, costMul: 1.13, spawnMul: 0.81, eventBias: 0.24 }, ai: { skill: 0.84, aggression: 0.55 }, note: "Rantai pasok seret - rak terbatas, stok harus efisien." },
  { id: 66, name: "Kulakan Kilat", startMoney: 364, targetMoney: 820, dayLimit: 14, rent: 21, shelfSpace: 47, marketingLevel: 1, startRep: 50, modifiers: { incomeMul: 0.98, costMul: 1.14, spawnMul: 0.81, eventBias: 0.07 }, ai: { skill: 0.85, aggression: 0.55 }, note: "Rantai pasok seret - rak terbatas, stok harus efisien." },
  { id: 67, name: "Sistem Baru", startMoney: 357, targetMoney: 820, dayLimit: 14, rent: 21, shelfSpace: 47, marketingLevel: 1, startRep: 50, modifiers: { incomeMul: 0.98, costMul: 1.14, spawnMul: 0.81, eventBias: -0.11 }, ai: { skill: 0.85, aggression: 0.56 }, note: "Rantai pasok seret - rak terbatas, stok harus efisien." },
  { id: 68, name: "Audit Stok", startMoney: 352, targetMoney: 810, dayLimit: 15, rent: 21, shelfSpace: 46, marketingLevel: 1, startRep: 50, modifiers: { incomeMul: 0.98, costMul: 1.14, spawnMul: 0.8, eventBias: -0.21 }, ai: { skill: 0.85, aggression: 0.56 }, note: "Rantai pasok seret - rak terbatas, stok harus efisien." },
  { id: 69, name: "Efisiensi", startMoney: 351, targetMoney: 780, dayLimit: 15, rent: 21, shelfSpace: 46, marketingLevel: 1, startRep: 50, modifiers: { incomeMul: 0.98, costMul: 1.15, spawnMul: 0.8, eventBias: -0.18 }, ai: { skill: 0.86, aggression: 0.57 }, note: "Rantai pasok seret - rak terbatas, stok harus efisien." },
  { id: 70, name: "Gerbang Rantai", startMoney: 354, targetMoney: 850, dayLimit: 15, rent: 21, shelfSpace: 45, marketingLevel: 1, startRep: 50, modifiers: { incomeMul: 0.98, costMul: 1.15, spawnMul: 0.8, eventBias: -0.01 }, ai: { skill: 0.86, aggression: 0.57 }, note: "Rantai pasok seret - rak terbatas, stok harus efisien." },
  { id: 71, name: "Krisis Ekonomi", startMoney: 365, targetMoney: 760, dayLimit: 15, rent: 21, shelfSpace: 45, marketingLevel: 1, startRep: 50, modifiers: { incomeMul: 0.92, costMul: 1.15, spawnMul: 0.8, eventBias: 0.1 }, ai: { skill: 0.86, aggression: 0.57 }, note: "Krisis ekonomi - margin tipis dan pelanggan mudah marah." },
  { id: 72, name: "Harga Pangan", startMoney: 371, targetMoney: 880, dayLimit: 15, rent: 21, shelfSpace: 45, marketingLevel: 1, startRep: 50, modifiers: { incomeMul: 0.92, costMul: 1.15, spawnMul: 0.8, eventBias: 0.36 }, ai: { skill: 0.86, aggression: 0.58 }, note: "Krisis ekonomi - margin tipis dan pelanggan mudah marah." },
  { id: 73, name: "Pelanggan Marah", startMoney: 374, targetMoney: 970, dayLimit: 15, rent: 21, shelfSpace: 45, marketingLevel: 1, startRep: 50, modifiers: { incomeMul: 0.92, costMul: 1.16, spawnMul: 0.79, eventBias: 0.53 }, ai: { skill: 0.87, aggression: 0.58 }, note: "Krisis ekonomi - margin tipis dan pelanggan mudah marah." },
  { id: 74, name: "Stok Kosong", startMoney: 373, targetMoney: 1010, dayLimit: 16, rent: 22, shelfSpace: 45, marketingLevel: 1, startRep: 50, modifiers: { incomeMul: 0.92, costMul: 1.16, spawnMul: 0.79, eventBias: 0.56 }, ai: { skill: 0.87, aggression: 0.59 }, note: "Krisis ekonomi - margin tipis dan pelanggan mudah marah." },
  { id: 75, name: "Hari Buruk", startMoney: 367, targetMoney: 980, dayLimit: 16, rent: 22, shelfSpace: 45, marketingLevel: 1, startRep: 50, modifiers: { incomeMul: 0.92, costMul: 1.16, spawnMul: 0.78, eventBias: 0.46 }, ai: { skill: 0.87, aggression: 0.59 }, note: "Krisis ekonomi - margin tipis dan pelanggan mudah marah." },
  { id: 76, name: "Pemulihan", startMoney: 359, targetMoney: 880, dayLimit: 16, rent: 22, shelfSpace: 45, marketingLevel: 1, startRep: 50, modifiers: { incomeMul: 0.92, costMul: 1.17, spawnMul: 0.78, eventBias: 0.27 }, ai: { skill: 0.88, aggression: 0.6 }, note: "Krisis ekonomi - margin tipis dan pelanggan mudah marah." },
  { id: 77, name: "Strategi Baru", startMoney: 352, targetMoney: 770, dayLimit: 16, rent: 22, shelfSpace: 45, marketingLevel: 1, startRep: 50, modifiers: { incomeMul: 0.92, costMul: 1.17, spawnMul: 0.77, eventBias: 0.08 }, ai: { skill: 0.88, aggression: 0.6 }, note: "Krisis ekonomi - margin tipis dan pelanggan mudah marah." },
  { id: 78, name: "Pemasok Nakal", startMoney: 346, targetMoney: 770, dayLimit: 17, rent: 23, shelfSpace: 45, marketingLevel: 1, startRep: 50, modifiers: { incomeMul: 0.92, costMul: 1.17, spawnMul: 0.77, eventBias: -0.03 }, ai: { skill: 0.88, aggression: 0.61 }, note: "Krisis ekonomi - margin tipis dan pelanggan mudah marah." },
  { id: 79, name: "Bertahan", startMoney: 345, targetMoney: 810, dayLimit: 17, rent: 23, shelfSpace: 45, marketingLevel: 1, startRep: 50, modifiers: { incomeMul: 0.92, costMul: 1.18, spawnMul: 0.76, eventBias: 0.01 }, ai: { skill: 0.89, aggression: 0.61 }, note: "Krisis ekonomi - margin tipis dan pelanggan mudah marah." },
  { id: 80, name: "Gerbang Legenda", startMoney: 348, targetMoney: 820, dayLimit: 17, rent: 23, shelfSpace: 45, marketingLevel: 1, startRep: 50, modifiers: { incomeMul: 0.92, costMul: 1.18, spawnMul: 0.76, eventBias: 0.18 }, ai: { skill: 0.89, aggression: 0.62 }, note: "Krisis ekonomi - margin tipis dan pelanggan mudah marah." },
  { id: 81, name: "Cabang Baru", startMoney: 480, targetMoney: 1530, dayLimit: 18, rent: 22, shelfSpace: 70, marketingLevel: 2, startRep: 50, modifiers: { incomeMul: 1.08, costMul: 1.12, spawnMul: 0.82, eventBias: 0.2 }, ai: { skill: 0.89, aggression: 0.62 }, note: "Ekspansi besar - modal lebih besar, target lebih tinggi." },
  { id: 82, name: "Grosir Besar", startMoney: 485, targetMoney: 1700, dayLimit: 18, rent: 22, shelfSpace: 71, marketingLevel: 2, startRep: 50, modifiers: { incomeMul: 1.08, costMul: 1.12, spawnMul: 0.82, eventBias: 0.46 }, ai: { skill: 0.89, aggression: 0.63 }, note: "Ekspansi besar - modal lebih besar, target lebih tinggi." },
  { id: 83, name: "Pasar Modern", startMoney: 487, targetMoney: 1850, dayLimit: 18, rent: 22, shelfSpace: 72, marketingLevel: 2, startRep: 50, modifiers: { incomeMul: 1.08, costMul: 1.13, spawnMul: 0.82, eventBias: 0.62 }, ai: { skill: 0.9, aggression: 0.63 }, note: "Ekspansi besar - modal lebih besar, target lebih tinggi." },
  { id: 84, name: "Kota Sibuk", startMoney: 485, targetMoney: 1980, dayLimit: 19, rent: 23, shelfSpace: 73, marketingLevel: 2, startRep: 50, modifiers: { incomeMul: 1.08, costMul: 1.13, spawnMul: 0.81, eventBias: 0.65 }, ai: { skill: 0.9, aggression: 0.64 }, note: "Ekspansi besar - modal lebih besar, target lebih tinggi." },
  { id: 85, name: "Rantai Emas", startMoney: 478, targetMoney: 1860, dayLimit: 19, rent: 23, shelfSpace: 74, marketingLevel: 2, startRep: 50, modifiers: { incomeMul: 1.08, costMul: 1.14, spawnMul: 0.81, eventBias: 0.52 }, ai: { skill: 0.9, aggression: 0.65 }, note: "Ekspansi besar - modal lebih besar, target lebih tinggi." },
  { id: 86, name: "Malam Panjang", startMoney: 469, targetMoney: 1680, dayLimit: 19, rent: 23, shelfSpace: 76, marketingLevel: 2, startRep: 50, modifiers: { incomeMul: 1.08, costMul: 1.14, spawnMul: 0.81, eventBias: 0.31 }, ai: { skill: 0.91, aggression: 0.65 }, note: "Ekspansi besar - modal lebih besar, target lebih tinggi." },
  { id: 87, name: "Ekspansi Cepat", startMoney: 460, targetMoney: 1520, dayLimit: 19, rent: 23, shelfSpace: 77, marketingLevel: 2, startRep: 50, modifiers: { incomeMul: 1.08, costMul: 1.15, spawnMul: 0.81, eventBias: 0.1 }, ai: { skill: 0.91, aggression: 0.66 }, note: "Ekspansi besar - modal lebih besar, target lebih tinggi." },
  { id: 88, name: "Pelanggan Kota", startMoney: 453, targetMoney: 1370, dayLimit: 20, rent: 24, shelfSpace: 78, marketingLevel: 2, startRep: 50, modifiers: { incomeMul: 1.08, costMul: 1.15, spawnMul: 0.8, eventBias: -0.02 }, ai: { skill: 0.91, aggression: 0.67 }, note: "Ekspansi besar - modal lebih besar, target lebih tinggi." },
  { id: 89, name: "Puncak Bulan", startMoney: 451, targetMoney: 1430, dayLimit: 20, rent: 24, shelfSpace: 79, marketingLevel: 2, startRep: 50, modifiers: { incomeMul: 1.08, costMul: 1.16, spawnMul: 0.8, eventBias: 0 }, ai: { skill: 0.92, aggression: 0.67 }, note: "Ekspansi besar - modal lebih besar, target lebih tinggi." },
  { id: 90, name: "Maraton Akhir", startMoney: 453, targetMoney: 1600, dayLimit: 20, rent: 24, shelfSpace: 80, marketingLevel: 2, startRep: 50, modifiers: { incomeMul: 1.08, costMul: 1.16, spawnMul: 0.8, eventBias: 0.16 }, ai: { skill: 0.92, aggression: 0.68 }, note: "Ekspansi besar - modal lebih besar, target lebih tinggi." },
  { id: 91, name: "Legenda Dimulai", startMoney: 470, targetMoney: 1570, dayLimit: 22, rent: 24, shelfSpace: 80, marketingLevel: 2, startRep: 50, modifiers: { incomeMul: 1, costMul: 1.15, spawnMul: 0.82, eventBias: 0.25 }, ai: { skill: 0.92, aggression: 0.68 }, note: "Legenda supermarket - ujian akhir campaign." },
  { id: 92, name: "Pesta Diskon", startMoney: 472, targetMoney: 1660, dayLimit: 23, rent: 24, shelfSpace: 80, marketingLevel: 2, startRep: 50, modifiers: { incomeMul: 1, costMul: 1.15, spawnMul: 0.82, eventBias: 0.37 }, ai: { skill: 0.93, aggression: 0.69 }, note: "Legenda supermarket - ujian akhir campaign." },
  { id: 93, name: "Serbuan Pembeli", startMoney: 472, targetMoney: 1730, dayLimit: 23, rent: 25, shelfSpace: 80, marketingLevel: 2, startRep: 50, modifiers: { incomeMul: 1, costMul: 1.16, spawnMul: 0.81, eventBias: 0.45 }, ai: { skill: 0.93, aggression: 0.71 }, note: "Legenda supermarket - ujian akhir campaign." },
  { id: 94, name: "Rekor Penjualan", startMoney: 471, targetMoney: 1880, dayLimit: 24, rent: 25, shelfSpace: 80, marketingLevel: 2, startRep: 50, modifiers: { incomeMul: 1, costMul: 1.16, spawnMul: 0.81, eventBias: 0.48 }, ai: { skill: 0.94, aggression: 0.72 }, note: "Legenda supermarket - ujian akhir campaign." },
  { id: 95, name: "Puncak Emas", startMoney: 468, targetMoney: 1870, dayLimit: 25, rent: 26, shelfSpace: 80, marketingLevel: 2, startRep: 50, modifiers: { incomeMul: 1, costMul: 1.16, spawnMul: 0.8, eventBias: 0.45 }, ai: { skill: 0.94, aggression: 0.73 }, note: "Legenda supermarket - ujian akhir campaign." },
  { id: 96, name: "Tanpa Henti", startMoney: 464, targetMoney: 1840, dayLimit: 25, rent: 26, shelfSpace: 80, marketingLevel: 2, startRep: 50, modifiers: { incomeMul: 1, costMul: 1.17, spawnMul: 0.8, eventBias: 0.39 }, ai: { skill: 0.95, aggression: 0.75 }, note: "Legenda supermarket - ujian akhir campaign." },
  { id: 97, name: "Ujian Hati", startMoney: 461, targetMoney: 1770, dayLimit: 26, rent: 27, shelfSpace: 80, marketingLevel: 2, startRep: 50, modifiers: { incomeMul: 1, costMul: 1.17, spawnMul: 0.79, eventBias: 0.33 }, ai: { skill: 0.95, aggression: 0.76 }, note: "Legenda supermarket - ujian akhir campaign." },
  { id: 98, name: "Hampir Puncak", startMoney: 458, targetMoney: 1940, dayLimit: 27, rent: 27, shelfSpace: 80, marketingLevel: 2, startRep: 50, modifiers: { incomeMul: 1, costMul: 1.17, spawnMul: 0.79, eventBias: 0.3 }, ai: { skill: 0.96, aggression: 0.77 }, note: "Legenda supermarket - ujian akhir campaign." },
  { id: 99, name: "Penentuan", startMoney: 457, targetMoney: 1910, dayLimit: 27, rent: 28, shelfSpace: 80, marketingLevel: 2, startRep: 50, modifiers: { incomeMul: 1, costMul: 1.18, spawnMul: 0.78, eventBias: 0.33 }, ai: { skill: 0.96, aggression: 0.79 }, note: "Legenda supermarket - ujian akhir campaign." },
  { id: 100, name: "Festival Supermarket", startMoney: 457, targetMoney: 2060, dayLimit: 28, rent: 28, shelfSpace: 80, marketingLevel: 2, startRep: 50, modifiers: { incomeMul: 1, costMul: 1.18, spawnMul: 0.78, eventBias: 0.41 }, ai: { skill: 0.97, aggression: 0.8 }, note: "Legenda supermarket - ujian akhir campaign." },
];

function difficultyFor(index: number): number {
  return Math.min(10, 1 + Math.floor((index - 1) / 10));
}

function pick<T>(items: readonly T[], rng: () => number, fallback: T): T {
  return items[Math.floor(rng() * items.length)] ?? fallback;
}

/** Endless level 101+, ported from the legacy generateEndlessLevel(). Deterministic per level. */
export function endlessLevel(n: number): SupermarketLevel {
  const number = Math.max(CAMPAIGN_LEVELS + 1, Math.floor(Number(n) || CAMPAIGN_LEVELS + 1));
  const k = number - CAMPAIGN_LEVELS;
  const rng = mulberry32(((number * 2654435761) ^ 0x9e3779b9) >>> 0);
  const dayLimit = Math.min(40, 28 + Math.floor(k / 2));
  const costMul = Math.round(clamp(1.18 + k * 0.001, 1.18, 1.45) * 100) / 100;
  const spawnMul = Math.round(clamp(0.78 - k * 0.0008, 0.6, 0.78) * 100) / 100;
  const eventBias = Math.round(clamp(0.35 + Math.sin(k * 0.7) * 0.2, 0.1, 0.6) * 100) / 100;
  const skill = Math.round(clamp(0.97 + k * 0.0005, 0.97, 1) * 100) / 100;
  const aggression = Math.round(clamp(0.8 + k * 0.001, 0.8, 0.95) * 100) / 100;
  const namesA = ["Endless Rush", "Pasar Liar", "Badai Musim", "Operasi Dadakan", "Puncak Kota", "Hari Ekstrem"];
  const namesB = ["Ramai", "Krisis", "Borongan", "Maraton", "Cuaca", "Pelanggan"];
  const def = normalizeLevel({
    id: number,
    name: `${pick(namesA, rng, "Endless Rush")} ${pick(namesB, rng, "Ramai")} #${number}`,
    endless: true,
    startMoney: 460 + (k % 5) * 10,
    targetMoney: 1,
    dayLimit,
    rent: Math.min(35, 24 + Math.floor(k / 8)),
    shelfSpace: 80,
    marketingLevel: 2,
    startRep: 50,
    modifiers: { incomeMul: 1, costMul, spawnMul, eventBias },
    ai: { skill, aggression },
    note: "Skenario endless hasil generator (seeded). Capai target uang sebelum hari habis.",
  });
  const estimate = estimateMoney(def);
  const floor = LEGACY_LEVELS[LEGACY_LEVELS.length - 1]?.targetMoney ?? 2060;
  const cap = Math.round((estimate * 0.62) / 10) * 10;
  const desired = Math.round((floor * (1 + k * 0.015)) / 10) * 10;
  def.targetMoney = Math.max(floor, Math.min(cap, desired));
  return def;
}

export const supermarketEmpireCampaign: LevelCampaign<SupermarketLevel> = {
  gameId: "supermarket-empire",
  levels: staticLevels(
    "supermarket-empire",
    LEGACY_LEVELS.map((def) => normalizeLevel(def)),
    { difficulty: difficultyFor },
  ),
  generate(index) {
    return {
      id: `supermarket-empire-${index}`,
      index,
      difficulty: 10,
      data: endlessLevel(index),
    };
  },
};

export function levelConfig(index: number): SupermarketLevel {
  return getLevel(supermarketEmpireCampaign, index).data;
}

/*
 * supermarket-empire.js - Simulation / manajemen supermarket.
 * Campaign: 100 level handcrafted (target uang + batas hari), lalu endless 101+.
 * Mode online (room) tetap memakai simulasi lama tanpa progres campaign.
 */

import { createGameShell } from "../JS/game-ui.js";

export const META = {
  id: "supermarket-empire",
  name: "Supermarket Empire",
  category: "simulation",
  catLabel: "Simulation",
  desc: "Kelola supermarket Anda: stok barang, atur harga, dan layani pelanggan untuk memaksimalkan keuntungan dan reputasi!",
  bg: ["#10b981", "#059669"],
  bestKey: "supermarketEmpireBestMoney",
};

/* ============================================================================
 * DATA CAMPAIGN
 * 100 level handcrafted. Shape:
 * { id, name, startMoney, targetMoney, dayLimit, rent, shelfSpace, marketingLevel,
 *   startRep, modifiers:{incomeMul,costMul,spawnMul,eventBias},
 *   ai:{skill,aggression}, note }
 * - eventBias: bias permintaan barang. >0 = pelanggan lebih suka barang mahal
 *   (susu/elektronik), <0 = sembako (apel/roti).
 * - ai.skill: seberapa toleran pelanggan terhadap harga (0..1).
 * - ai.aggression: seberapa besar penurunan reputasi saat stok habis / harga kemahalan.
 * Target uang divalidasi dengan simulateReferenceBot(): target <= 72% dari p10
 * (40 seed acak) sehingga tiap level bisa diselesaikan dengan play yang wajar.
 * ========================================================================== */
export const LEVELS = [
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

/* ============================================================================
 * ENGINE CAMPAIGN (murni, tanpa DOM) - dipakai mount dan harness validasi.
 * ========================================================================== */
const ITEM_IDS = ["apple", "bread", "milk", "electronics"];
const ITEM_LABELS = { apple: "Apel", bread: "Roti", milk: "Susu", electronics: "Elektronik" };
const BASE_COSTS = { apple: 1, bread: 1.5, milk: 2, electronics: 30 };
const BASE_PRICES = { apple: 2, bread: 3, milk: 4, electronics: 50 };
const RESTOCK = {
  apple: { amount: 10, cost: 10 },
  bread: { amount: 10, cost: 15 },
  milk: { amount: 10, cost: 20 },
  electronics: { amount: 1, cost: 30 },
};
const TICKS_PER_DAY = 250;
const MAX_CUSTOMERS = 12;
const MAX_PREDEFINED_LEVELS = 100;
const CAMPAIGN_SCHEMA = 1;
const CAMPAIGN_KEY = "supermarketEmpireCampaignV1";
const LEGACY_PROGRESS_KEYS = ["supermarketEmpireBestMoney", "supermarketEmpireCampaignV0"];

const LEVEL_DEFAULTS = {
  startMoney: 400,
  dayLimit: 8,
  rent: 15,
  shelfSpace: 50,
  marketingLevel: 1,
  startRep: 50,
  startStock: { apple: 10, bread: 10, milk: 10, electronics: 4 },
  modifiers: { incomeMul: 1, costMul: 1, spawnMul: 1, eventBias: 0 },
  ai: { skill: 0.6, aggression: 0.4 },
};

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const num = (v, fallback) => (Number.isFinite(Number(v)) ? Number(v) : fallback);

function mulberry32(a) {
  let s = a >>> 0;
  return function () {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t = (t + Math.imul(t ^ (t >>> 7), t | 61)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function normalizeLevel(def) {
  if (!def) return null;
  const mod = def.modifiers || {};
  const ai = def.ai || {};
  return {
    ...LEVEL_DEFAULTS,
    ...def,
    startStock: { ...LEVEL_DEFAULTS.startStock, ...(def.startStock || def.stock || {}) },
    modifiers: {
      incomeMul: Math.max(0.1, num(mod.incomeMul, 1)),
      costMul: Math.max(0.1, num(mod.costMul, 1)),
      spawnMul: Math.max(0.05, num(mod.spawnMul, 1)),
      eventBias: clamp(num(mod.eventBias, 0), -1, 1),
    },
    ai: {
      skill: clamp(num(ai.skill, 0.6), 0, 1),
      aggression: clamp(num(ai.aggression, 0.4), 0, 1),
    },
  };
}

function restockCostFor(level, item) {
  const mul = level && level.modifiers ? level.modifiers.costMul : 1;
  return Math.max(1, Math.round(RESTOCK[item].cost * mul));
}
function shelfUpgradeCost(level) {
  const mul = level && level.modifiers ? level.modifiers.costMul : 1;
  return Math.round(100 * mul);
}
function marketingUpgradeCost(level) {
  const mul = level && level.modifiers ? level.modifiers.costMul : 1;
  return Math.round(200 * mul);
}
function maxPriceFor(level, item) {
  const skill = level && level.ai ? level.ai.skill : 1;
  const tolerance = 2.1 + 0.4 * skill;
  return Math.max(Math.ceil(BASE_COSTS[item]), Math.floor(BASE_COSTS[item] * tolerance + 1e-9));
}
function saleValueFor(level, state, item) {
  const mul = level && level.modifiers ? level.modifiers.incomeMul : 1;
  return Math.max(0, Math.round(state.prices[item] * mul));
}
function demandWeights(level) {
  const bias = level && level.modifiers ? clamp(level.modifiers.eventBias, -1, 1) : 0;
  return {
    apple: Math.max(0.15, 1 - 0.45 * bias),
    bread: Math.max(0.15, 1 - 0.25 * bias),
    milk: Math.max(0.15, 1 + 0.35 * bias),
    electronics: Math.max(0.15, 1 + 0.65 * bias),
  };
}
function pickDemandItem(level, rng) {
  const weights = demandWeights(level);
  const total = ITEM_IDS.reduce((sum, id) => sum + weights[id], 0);
  let roll = rng() * total;
  for (const id of ITEM_IDS) {
    roll -= weights[id];
    if (roll <= 0) return id;
  }
  return ITEM_IDS[ITEM_IDS.length - 1];
}

function createCampaignState(level) {
  const def = normalizeLevel(level);
  return {
    campaign: true,
    levelId: def.id,
    levelName: def.name,
    levelNote: def.note || "",
    levelEndless: !!def.endless,
    targetMoney: def.targetMoney,
    dayLimit: def.dayLimit,
    money: def.startMoney,
    day: 1,
    time: 0,
    reputation: def.startRep,
    inventory: { ...def.startStock },
    prices: { ...BASE_PRICES },
    shelfSpace: def.shelfSpace,
    marketingLevel: def.marketingLevel,
    served: 0,
    gross: 0,
    result: null,
    customers: [],
  };
}

/* State lama untuk mode online/room (tanpa campaign). */
function createOnlineState() {
  return {
    money: 500,
    day: 1,
    time: 0,
    reputation: 50,
    inventory: { apple: 20, bread: 20, milk: 20, electronics: 5 },
    prices: { apple: 2, bread: 3, milk: 4, electronics: 50 },
    costs: { apple: 1, bread: 1.5, milk: 2, electronics: 30 },
    shelfSpace: 50,
    marketingLevel: 1,
    customersServed: 0,
    customers: [],
    result: null,
    campaign: false,
  };
}

function applyActionToState(state, level, action) {
  if (!state || state.result) return false;
  const { type, item, delta } = action || {};
  if (type === "restock") {
    if (!RESTOCK[item]) return false;
    const amount = RESTOCK[item].amount;
    const price = restockCostFor(level, item);
    const currentTotal = Object.values(state.inventory).reduce((a, b) => a + b, 0);
    if (state.money >= price && currentTotal + amount <= state.shelfSpace) {
      state.money -= price;
      state.inventory[item] += amount;
      return true;
    }
    return false;
  }
  if (type === "change_price") {
    if (!ITEM_IDS.includes(item)) return false;
    const next = state.prices[item] + (delta < 0 ? -1 : 1);
    if (next >= BASE_COSTS[item] && next <= 999) {
      state.prices[item] = next;
      return true;
    }
    return false;
  }
  if (type === "upgrade_shelf") {
    const cost = shelfUpgradeCost(level);
    if (state.money >= cost) {
      state.money -= cost;
      state.shelfSpace += 50;
      return true;
    }
    return false;
  }
  if (type === "upgrade_marketing") {
    const cost = marketingUpgradeCost(level);
    if (state.money >= cost) {
      state.money -= cost;
      state.marketingLevel += 1;
      return true;
    }
    return false;
  }
  return false;
}

function stepSimulation(state, level, rng = Math.random) {
  if (!state || state.result) return state ? state.result : null;
  const def = level || null;
  state.time += 0.4;
  if (state.time >= 100) {
    state.time = 0;
    state.day += 1;
    state.money -= def ? def.rent : 15;
    if (def && state.day > def.dayLimit) {
      state.result = "lost";
      return state.result;
    }
  }

  const marketing = state.marketingLevel || 1;
  const spawnMul = def ? def.modifiers.spawnMul : 1;
  const spawnChance = (Math.max(0, state.reputation) / 100) * marketing * 0.25 * spawnMul;
  if (rng() < spawnChance && state.customers.length < MAX_CUSTOMERS) {
    state.customers.push({
      x: 100 + rng() * 760,
      y: 500,
      targetItem: def ? pickDemandItem(def, rng) : ITEM_IDS[Math.floor(rng() * ITEM_IDS.length)],
      state: "walking",
      timer: 0,
    });
  }

  const aggression = def ? def.ai.aggression : 0.5;
  const repLossBase = 0.6 + aggression * 0.8;
  for (const c of state.customers) {
    if (c.state === "walking") {
      const shelfMap = { apple: 175, bread: 375, milk: 575, electronics: 775 };
      const targetX = shelfMap[c.targetItem];
      const dx = targetX - c.x;
      const dy = 150 - c.y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1;
      if (dist < 5) {
        c.state = "buying";
        c.timer = 15;
      } else {
        c.x += (dx / dist) * 4;
        c.y += (dy / dist) * 4;
      }
    } else if (c.state === "buying") {
      c.timer -= 1;
      if (c.timer <= 0) {
        if (state.inventory[c.targetItem] > 0) {
          if (state.prices[c.targetItem] <= maxPriceFor(def, c.targetItem)) {
            const income = saleValueFor(def, state, c.targetItem);
            state.money += income;
            state.gross += income;
            state.inventory[c.targetItem] -= 1;
            state.reputation = Math.min(100, state.reputation + 1);
            state.served = (state.served || 0) + 1;
            state.customersServed = (state.customersServed || 0) + 1;
            c.state = "happy";
          } else {
            state.reputation = Math.max(0, state.reputation - Math.round(3 * repLossBase));
            c.state = "angry";
          }
        } else {
          state.reputation = Math.max(0, state.reputation - Math.round(2 * repLossBase));
          c.state = "angry";
        }
        c.timer = 40;
      }
    } else if (c.state === "happy" || c.state === "angry") {
      c.timer -= 1;
      if (c.timer <= 0) c.state = "leaving";
    } else if (c.state === "leaving") {
      c.y += 3;
      if (c.y > 580) c.remove = true;
    }
  }
  state.customers = state.customers.filter((c) => !c.remove);

  if (def && state.money >= def.targetMoney) state.result = "won";
  return state.result;
}

/* ---------------- reference bot + estimasi (untuk validasi solvability) ---------------- */
function botRestock(state, def) {
  const weights = demandWeights(def);
  const totalWeight = ITEM_IDS.reduce((sum, id) => sum + weights[id], 0);
  let best = null;
  for (const item of ITEM_IDS) {
    const share = weights[item] / totalWeight;
    const desired = item === "electronics" ? 3 : 9;
    const shortage = desired - state.inventory[item];
    if (shortage <= 0) continue;
    const unitMargin = Math.max(0.5, saleValueFor(def, state, item) - restockCostFor(def, item) / RESTOCK[item].amount);
    const score = shortage * (0.5 + share) * unitMargin;
    if (!best || score > best.score) best = { item, score };
  }
  if (!best) return;
  let total = Object.values(state.inventory).reduce((a, b) => a + b, 0);
  if (total + RESTOCK[best.item].amount > state.shelfSpace) {
    if (state.money >= shelfUpgradeCost(def) + 40) {
      applyActionToState(state, def, { type: "upgrade_shelf" });
      total = Object.values(state.inventory).reduce((a, b) => a + b, 0);
    } else {
      return;
    }
  }
  if (state.money >= restockCostFor(def, best.item) &&
      total + RESTOCK[best.item].amount <= state.shelfSpace) {
    applyActionToState(state, def, { type: "restock", item: best.item });
  }
}

function botAct(state, def, tick) {
  if (tick < ITEM_IDS.length) {
    const item = ITEM_IDS[tick];
    state.prices[item] = maxPriceFor(def, item);
    return;
  }
  botRestock(state, def);
  if (state.money > 150) {
    for (const item of ITEM_IDS) {
      const total = Object.values(state.inventory).reduce((a, b) => a + b, 0);
      const low = item === "electronics" ? 1 : 4;
      if (state.inventory[item] <= low &&
          total + RESTOCK[item].amount <= state.shelfSpace &&
          state.money >= restockCostFor(def, item) + 60) {
        applyActionToState(state, def, { type: "restock", item });
        break;
      }
    }
  }
}

function simulateReferenceBot(level, seed = 1, options = {}) {
  let def = normalizeLevel(level);
  if (options.ignoreTarget) def = { ...def, targetMoney: Infinity };
  const state = createCampaignState(def);
  const rng = mulberry32((seed * 2654435761) >>> 0);
  let maxMoney = state.money;
  const ticks = def.dayLimit * TICKS_PER_DAY;
  for (let t = 0; t < ticks && !state.result; t++) {
    botAct(state, def, t);
    stepSimulation(state, def, rng);
    maxMoney = Math.max(maxMoney, state.money);
  }
  return { maxMoney, money: state.money, served: state.served, day: state.day, result: state.result, state };
}

function estimateMoney(level) {
  const def = normalizeLevel(level);
  const weights = demandWeights(def);
  const totalWeight = ITEM_IDS.reduce((sum, id) => sum + weights[id], 0);
  let avgSale = 0;
  let avgCost = 0;
  for (const item of ITEM_IDS) {
    const share = weights[item] / totalWeight;
    avgSale += share * Math.max(BASE_COSTS[item], maxPriceFor(def, item)) * def.modifiers.incomeMul;
    avgCost += share * (restockCostFor(def, item) / RESTOCK[item].amount);
  }
  const net = Math.max(0.5, avgSale - avgCost);
  const spawn = 0.7 * def.marketingLevel * 0.25 * def.modifiers.spawnMul;
  const cycleTicks = 288;
  const customers = Math.min(MAX_CUSTOMERS, spawn * cycleTicks);
  const ticks = def.dayLimit * TICKS_PER_DAY;
  const profit = (customers / cycleTicks) * ticks * net - def.dayLimit * def.rent;
  return def.startMoney + Math.max(0, profit);
}

function generateEndlessLevel(n) {
  const number = Math.max(MAX_PREDEFINED_LEVELS + 1, Math.floor(Number(n) || (MAX_PREDEFINED_LEVELS + 1)));
  const k = number - MAX_PREDEFINED_LEVELS;
  const rng = mulberry32(((number * 2654435761) ^ 0x9e3779b9) >>> 0);
  const pick = (arr) => arr[Math.floor(rng() * arr.length)];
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
    name: pick(namesA) + " " + pick(namesB) + " #" + number,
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
  const floor = LEVELS[LEVELS.length - 1].targetMoney;
  const cap = Math.round((estimate * 0.62) / 10) * 10;
  const desired = Math.round((floor * (1 + k * 0.015)) / 10) * 10;
  def.targetMoney = Math.max(floor, Math.min(cap, desired));
  return def;
}

function getCampaignLevel(n) {
  const number = Math.max(1, Math.floor(Number(n) || 1));
  if (number <= MAX_PREDEFINED_LEVELS) return normalizeLevel(LEVELS[number - 1]);
  return generateEndlessLevel(number);
}

/* ---------------- progres campaign ---------------- */
function defaultProgress() {
  return { schema: CAMPAIGN_SCHEMA, unlocked: 1, last: 1, bestMoney: 0 };
}
function clearLegacyProgress() {
  try {
    for (const key of LEGACY_PROGRESS_KEYS) localStorage.removeItem(key);
  } catch (_) { /* storage tidak tersedia */ }
}
function loadCampaignProgress() {
  clearLegacyProgress();
  try {
    const raw = localStorage.getItem(CAMPAIGN_KEY);
    if (!raw) return defaultProgress();
    const data = JSON.parse(raw);
    if (!data || data.schema !== CAMPAIGN_SCHEMA) return defaultProgress();
    const unlocked = Math.max(1, Math.min(9999, Math.floor(Number(data.unlocked) || 1)));
    const last = Math.max(1, Math.min(9999, Math.floor(Number(data.last) || unlocked)));
    const bestMoney = Math.max(0, Math.floor(Number(data.bestMoney) || 0));
    return { schema: CAMPAIGN_SCHEMA, unlocked, last, bestMoney };
  } catch (_) {
    return defaultProgress();
  }
}
function saveCampaignProgress(progress) {
  try {
    localStorage.setItem(CAMPAIGN_KEY, JSON.stringify({
      schema: CAMPAIGN_SCHEMA,
      unlocked: Math.max(1, Math.floor(progress.unlocked || 1)),
      last: Math.max(1, Math.floor(progress.last || 1)),
      bestMoney: Math.max(0, Math.floor(progress.bestMoney || 0)),
    }));
  } catch (_) { /* storage tidak tersedia */ }
}

function formatMoney(value) {
  return "$" + Math.round(Number(value) || 0).toLocaleString("en-US");
}

export { generateEndlessLevel, getCampaignLevel, loadCampaignProgress, saveCampaignProgress, simulateReferenceBot };

/* ============================================================================
 * MOUNT / UI
 * ========================================================================== */
export function mount(root, context = {}) {
  const { mode = "ai", room = null, category = META.category, playerName = "Player", onExit = () => {} } = context;
  const online = mode === "room" && Boolean(room);
  const playerIndex = online && !room.isHost ? 1 : 0;
  let roomData = room?.room || null;
  let state = null;
  let tickInterval = null;
  let progress = online ? null : loadCampaignProgress();
  let levelNum = online ? 1 : Math.max(1, progress.last || progress.unlocked || 1);
  let levelDef = online ? null : getCampaignLevel(levelNum);
  let paused = false;
  let helpOpen = false;
  let resultOpen = false;

  const ui = createGameShell(root, {
    prefix: "supermarket-empire",
    category,
    hud: {
      chips: online
        ? [
            { key: "money", label: "UANG" },
            { key: "day", label: "HARI" },
            { key: "best", label: "BEST", priority: "low" },
          ]
        : [
            { key: "level", label: "LEVEL" },
            { key: "money", label: "UANG" },
            { key: "target", label: "TARGET", priority: "low" },
            { key: "best", label: "BEST", priority: "low" },
          ],
      values: online
        ? { money: "$500", day: "1", best: "–" }
        : { level: String(levelNum), money: formatMoney(levelDef.startMoney), target: formatMoney(levelDef.targetMoney), best: formatMoney(progress.bestMoney) },
      hiddenActions: online ? ["cheats", "pause", "restart"] : ["cheats"],
    },
    info: [
      { raw: '<span class="gui-chip">HARI <b data-hud="dayInfo">1</b></span>' },
      { raw: '<span class="gui-chip">REP <b data-hud="rep">50%</b></span>' },
      { raw: '<span class="gui-chip">STOK <b data-hud="stock">0</b></span>' },
      { raw: '<span class="gui-chip" data-hud="levelNote">Level 1</span>' },
    ],
    controls: [
      { label: `Stok Apel (+10, $${restockCostFor(levelDef, "apple")})`, attrs: ' data-action="restock_apple"' },
      { label: `Stok Roti (+10, $${restockCostFor(levelDef, "bread")})`, attrs: ' data-action="restock_bread"' },
      { label: `Stok Susu (+10, $${restockCostFor(levelDef, "milk")})`, attrs: ' data-action="restock_milk"' },
      { label: `Stok Elektronik (+1, $${restockCostFor(levelDef, "electronics")})`, attrs: ' data-action="restock_electronics"' },
      { label: "Harga Apel -$1", attrs: ' data-action="price_apple_down"' },
      { label: "Harga Apel +$1", attrs: ' data-action="price_apple_up"' },
      { label: "Harga Roti -$1", attrs: ' data-action="price_bread_down"' },
      { label: "Harga Roti +$1", attrs: ' data-action="price_bread_up"' },
      { label: "Harga Susu -$1", attrs: ' data-action="price_milk_down"' },
      { label: "Harga Susu +$1", attrs: ' data-action="price_milk_up"' },
      { label: "Harga Elektronik -$5", attrs: ' data-action="price_electronics_down"' },
      { label: "Harga Elektronik +$5", attrs: ' data-action="price_electronics_up"' },
      { label: `Upgrade Rak ($${shelfUpgradeCost(levelDef)})`, attrs: ' data-action="upgrade_shelf"' },
      { label: `Upgrade Marketing ($${marketingUpgradeCost(levelDef)})`, attrs: ' data-action="upgrade_marketing"' },
    ],
    board: { type: "canvas", width: 960, height: 540 },
    overlays: {
      help: {
        title: "Cara Bermain",
        closeLabel: "Tutup",
        closeAction: "help-close",
        sections: [
          {
            title: "Tujuan",
            items: [
              "Mode campaign: 100 level handcrafted, lalu level 101+ endless dari generator.",
              "Setiap level punya TARGET UANG dan batas hari. Capai target sebelum hari habis.",
              "Mode online/room tetap tersedia, tetapi progres campaign hanya disimpan saat main solo.",
            ],
          },
          {
            title: "Kontrol & Strategi",
            items: [
              "Klik tombol stok untuk menambah barang (membutuhkan uang).",
              "Sesuaikan harga: terlalu mahal akan membuat pelanggan marah dan menurunkan reputasi.",
              "Upgrade rak untuk menampung lebih banyak total stok.",
              "Upgrade marketing untuk menarik lebih banyak pelanggan per hari.",
              "Elektronik punya margin terbesar, tetapi stoknya mahal. Jaga stok semua barang agar pelanggan tidak kecewa.",
            ],
          },
          {
            title: "HUD",
            items: [
              "LEVEL: level campaign saat ini (101+ = endless).",
              "UANG / TARGET: uang saat ini dan target yang harus dicapai.",
              "HARI: hari berjalan / batas hari level.",
              "Tombol jeda, restart, bantuan, dan keluar ada di bar atas.",
            ],
          },
        ],
        primary: "Mengerti",
        primaryAction: "help-close",
      },
      result: {
        title: '<span data-result-title>Level selesai</span>',
        body: '<p data-result-text></p><p class="gui-sub" data-result-note></p>',
        footHTML: '<div class="gui-foot"><span class="gui-note" data-result-foot></span><button class="gui-btn" type="button" data-retry>Retry</button><button class="gui-btn gui-primary" type="button" data-next>Next level</button></div>',
      },
      pause: {
        title: "Jeda",
        primary: "Lanjut",
        primaryAction: "resume",
      },
    },
  });

  const value = (key) => ui.value(key);
  const setText = (key, text) => {
    const node = value(key);
    if (node) node.textContent = text;
  };

  function syncControlLabels() {
    if (online) return;
    const setLabel = (action, text) => {
      const btn = root.querySelector(`[data-action="${action}"]`);
      if (!btn) return;
      const label = btn.querySelector(".gui-btn-label");
      if (label) label.textContent = text;
      else btn.textContent = text;
    };
    for (const item of ITEM_IDS) {
      setLabel(`restock_${item}`, `Stok ${ITEM_LABELS[item]} (+${RESTOCK[item].amount}, $${restockCostFor(levelDef, item)})`);
    }
    setLabel("upgrade_shelf", `Upgrade Rak ($${shelfUpgradeCost(levelDef)})`);
    setLabel("upgrade_marketing", `Upgrade Marketing ($${marketingUpgradeCost(levelDef)})`);
  }

  function render() {
    if (!state) return;
    const canvas = root.querySelector("[data-board] canvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const w = canvas.width;
    const h = canvas.height;

    ctx.fillStyle = "#f3f4f6";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#e5e7eb";
    ctx.fillRect(50, 50, w - 100, h - 100);

    const shelves = [
      { x: 100, y: 100, w: 150, h: 100, item: "apple", color: "#ef4444", label: "Apel" },
      { x: 300, y: 100, w: 150, h: 100, item: "bread", color: "#f59e0b", label: "Roti" },
      { x: 500, y: 100, w: 150, h: 100, item: "milk", color: "#3b82f6", label: "Susu" },
      { x: 700, y: 100, w: 150, h: 100, item: "electronics", color: "#8b5cf6", label: "Elektronik" },
    ];
    shelves.forEach((shelf) => {
      ctx.fillStyle = "#d1d5db";
      ctx.fillRect(shelf.x, shelf.y, shelf.w, shelf.h);
      ctx.fillStyle = shelf.color;
      const stock = state.inventory[shelf.item] || 0;
      const stockRatio = Math.min(1, stock / 20);
      ctx.fillRect(shelf.x + 5, shelf.y + 25, (shelf.w - 10) * stockRatio, shelf.h - 30);
      ctx.fillStyle = "#1f2937";
      ctx.font = "bold 16px sans-serif";
      ctx.fillText(shelf.label, shelf.x + 10, shelf.y + 20);
      ctx.font = "14px sans-serif";
      const tooPricey = state.prices[shelf.item] > maxPriceFor(levelDef, shelf.item);
      ctx.fillStyle = tooPricey ? "#dc2626" : "#1f2937";
      ctx.fillText(`Harga: $${state.prices[shelf.item]}${tooPricey ? "!" : ""}`, shelf.x + 10, shelf.y + shelf.h - 10);
      ctx.fillStyle = "#1f2937";
      ctx.fillText(`Stok: ${stock}`, shelf.x + 80, shelf.y + shelf.h - 10);
    });

    (state.customers || []).forEach((c) => {
      if (c.state === "angry") ctx.fillStyle = "#ef4444";
      else if (c.state === "happy") ctx.fillStyle = "#10b981";
      else ctx.fillStyle = "#6b7280";
      ctx.beginPath();
      ctx.arc(c.x, c.y, 8, 0, Math.PI * 2);
      ctx.fill();
      if (c.state === "walking" || c.state === "buying") {
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(c.x + 10, c.y - 15, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#000000";
        ctx.font = "10px sans-serif";
        ctx.fillText("?", c.x + 8, c.y - 12);
      }
    });

    ctx.fillStyle = "#374151";
    ctx.fillRect(50, 20, w - 100, 24);
    ctx.fillStyle = state.time > 80 ? "#f59e0b" : "#10b981";
    ctx.fillRect(50, 20, (w - 100) * (state.time / 100), 24);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 14px sans-serif";
    const dayLimit = levelDef ? levelDef.dayLimit : null;
    const dayText = dayLimit ? `Hari ${Math.min(state.day, dayLimit)}/${dayLimit}` : `Hari ${state.day}`;
    const targetText = levelDef ? ` | Uang $${Math.round(state.money)} / $${levelDef.targetMoney}` : "";
    ctx.fillText(`${dayText}${targetText} | Waktu: ${Math.floor(state.time)}%`, 60, 36);
  }

  function syncHud() {
    if (!state) return;
    ui.setChip("money", formatMoney(state.money));
    ui.setChip("rep", `${Math.round(state.reputation)}%`);
    ui.setChip("stock", String(Object.values(state.inventory).reduce((a, b) => a + b, 0)));
    if (online) {
      ui.setChip("day", String(state.day));
      ui.setChip("best", "–");
      setText("dayInfo", String(state.day));
      setText("levelNote", "Online room");
      return;
    }
    ui.setChip("level", String(levelNum) + (levelNum > MAX_PREDEFINED_LEVELS ? "+" : ""));
    ui.setChip("target", formatMoney(levelDef.targetMoney));
    ui.setChip("best", formatMoney(progress.bestMoney || 0));
    setText("dayInfo", `${Math.min(state.day, levelDef.dayLimit)}/${levelDef.dayLimit}`);
    setText("levelNote", `L${levelNum}${levelDef.endless ? "+" : ""} · ${levelDef.name}`);
  }

  function publish() {
    render();
    if (online && room.isHost) room.publishState(state).catch(console.warn);
  }

  function showResult() {
    if (resultOpen || online || !state) return;
    resultOpen = true;
    const won = state.result === "won";
    const title = root.querySelector("[data-result-title]");
    const text = root.querySelector("[data-result-text]");
    const note = root.querySelector("[data-result-note]");
    const foot = root.querySelector("[data-result-foot]");
    const nextBtn = root.querySelector("[data-next]");
    if (title) title.textContent = won ? `Level ${levelNum} Selesai!` : `Level ${levelNum} Gagal`;
    if (text) {
      text.textContent = won
        ? `Target ${formatMoney(levelDef.targetMoney)} tercapai pada hari ${Math.min(state.day, levelDef.dayLimit)} dari ${levelDef.dayLimit}. Uang akhir ${formatMoney(state.money)}.`
        : `Target ${formatMoney(levelDef.targetMoney)} belum tercapai. Uang akhir ${formatMoney(state.money)} pada hari ${levelDef.dayLimit}.`;
    }
    if (note) {
      note.textContent = won
        ? (levelNum === MAX_PREDEFINED_LEVELS ? "Level 100 selesai! Mode endless 101+ terbuka." : "Progres campaign tersimpan. Lanjut ke level berikutnya.")
        : "Coba lagi level ini. Progres tidak berubah.";
    }
    if (foot) foot.textContent = won ? "Menang adil - progres disimpan" : "Belum menang";
    if (nextBtn) {
      nextBtn.hidden = !won;
      nextBtn.textContent = levelNum >= MAX_PREDEFINED_LEVELS ? "Next endless" : "Next level";
    }
    paused = false;
    helpOpen = false;
    ui.hide("pause");
    ui.hide("help");
    ui.show("result");
  }

  function finishLevel() {
    if (!state || online || state.result === null) return;
    if (state.result === "won") {
      progress.bestMoney = Math.max(progress.bestMoney || 0, Math.floor(state.money));
      progress.unlocked = Math.max(progress.unlocked || 1, levelNum + 1);
      progress.last = Math.max(progress.last || 1, levelNum + 1);
      saveCampaignProgress(progress);
    }
    syncHud();
    showResult();
  }

  function applyAction(action, actor) {
    if (!state || state.result) return;
    const applied = applyActionToState(state, levelDef, action);
    if (applied && levelDef && state.money >= levelDef.targetMoney) state.result = "won";
    publish();
    syncHud();
    if (!online && state.result) finishLevel();
  }

  function submitAction(action) {
    if (!state || state.result) return;
    if (online && !room.isHost) {
      room.sendAction(action).catch(console.warn);
      return;
    }
    applyAction(action, playerIndex);
  }

  function startLevel(nextLevel) {
    levelNum = Math.max(1, Math.floor(Number(nextLevel) || 1));
    levelDef = getCampaignLevel(levelNum);
    state = createCampaignState(levelDef);
    paused = false;
    helpOpen = false;
    resultOpen = false;
    ui.hide("help");
    ui.hide("pause");
    ui.hide("result");
    syncControlLabels();
    render();
    syncHud();
  }

  function startOnline() {
    state = createOnlineState();
    render();
    syncHud();
  }

  function handleClick(event) {
    if (event.target.closest("[data-exit]")) {
      onExit();
      return;
    }

    const shellBtn = event.target.closest("[data-ui-action]");
    if (shellBtn) {
      const action = shellBtn.getAttribute("data-ui-action");
      if (action === "help") {
        helpOpen = true;
        ui.hide("pause");
        ui.hide("result");
        ui.show("help");
        return;
      }
      if (action === "help-close") {
        helpOpen = false;
        ui.hide("help");
        if (paused) ui.show("pause");
        else if (resultOpen) ui.show("result");
        return;
      }
      if (action === "pause") {
        if (online || resultOpen) return;
        paused = true;
        helpOpen = false;
        ui.hide("help");
        ui.show("pause");
        return;
      }
      if (action === "resume") {
        paused = false;
        ui.hide("pause");
        return;
      }
      if (action === "restart") {
        if (online) return;
        startLevel(levelNum);
        return;
      }
      if (action === "exit") {
        onExit();
        return;
      }
    }

    if (event.target.closest("[data-next]")) {
      if (resultOpen && state && state.result === "won") startLevel(levelNum + 1);
      return;
    }
    if (event.target.closest("[data-retry]")) {
      startLevel(levelNum);
      return;
    }

    const btn = event.target.closest("[data-action]");
    if (btn) {
      const actionStr = btn.getAttribute("data-action");
      if (actionStr.startsWith("restock_")) {
        submitAction({ type: "restock", item: actionStr.replace("restock_", "") });
      } else if (actionStr.startsWith("price_")) {
        const parts = actionStr.split("_");
        const item = parts[1];
        let delta = parts[2] === "up" ? 1 : -1;
        if (item === "electronics") delta *= 5;
        submitAction({ type: "change_price", item, delta });
      } else if (actionStr === "upgrade_shelf") {
        submitAction({ type: "upgrade_shelf" });
      } else if (actionStr === "upgrade_marketing") {
        submitAction({ type: "upgrade_marketing" });
      }
    }
  }

  function gameTick() {
    if (!state) return;
    if (!online && (paused || helpOpen || resultOpen || state.result)) return;
    stepSimulation(state, levelDef, Math.random);
    publish();
    syncHud();
    if (!online && state.result) finishLevel();
  }

  root.addEventListener("click", handleClick);

  if (online) {
    room.onRoom((nextRoom) => { roomData = nextRoom; render(); });
    if (room.isHost) {
      startOnline();
      publish();
      room.onAction((action) => applyAction(action, 1));
      tickInterval = setInterval(gameTick, 100);
    } else {
      room.onState((nextState) => {
        state = nextState;
        render();
        syncHud();
      });
    }
  } else {
    startLevel(levelNum);
    tickInterval = setInterval(gameTick, 100);
  }

  return {
    destroy() {
      root.removeEventListener("click", handleClick);
      if (tickInterval) clearInterval(tickInterval);
    },
  };
}

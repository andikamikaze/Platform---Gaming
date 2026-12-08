/*
 * Agriculture Empire
 * Menanam, memanen, dan menjual hasil pertanian.
 *
 * Campaign: 100 level handcrafted (data statis di file ini) lalu generator
 * endless untuk level 101+. Progress disimpan di agricultureEmpireCampaignV1.
 */
import { createGameShell } from "../JS/game-ui.js";

export const META = {
  id: "agriculture-empire",
  name: "Agriculture Empire",
  category: "simulation",
  catLabel: "Simulation",
  desc: "Menanam, memanen, dan menjual hasil pertanian untuk membangun kerajaan pertanianmu!",
  bg: ["#86efac", "#22c55e"],
  bestKey: "agricultureEmpireBest",
};

/* ================================================================
 * DATA TANAMAN (dipakai gameplay + harness solvability)
 * ================================================================ */
const CROPS = {
  wheat: { name: "Gandum", cost: 10, sell: 25, growthTime: 3000, color: "#fde047" },
  corn: { name: "Jagung", cost: 20, sell: 50, growthTime: 5000, color: "#fbbf24" },
  tomato: { name: "Tomat", cost: 50, sell: 120, growthTime: 8000, color: "#ef4444" },
};

/* ================================================================
 * CAMPAIGN · 100 level handcrafted + endless 101+
 * ================================================================ */
const CAMPAIGN_KEY = "agricultureEmpireCampaignV1";
const CAMPAIGN_SCHEMA = 1;
const CAMPAIGN_TOTAL = 100;
const LEGACY_BEST_KEY = "agricultureEmpireBest";

/*
 * Shape level:
 * { id, name, startMoney, targetMoney, timeLimitSec,
 *   modifiers: { incomeMul, costMul, growthMul }, note }
 *
 * Setiap target divalidasi dengan referenceBotResult() (bot 3 aksi/detik di
 * 36 petak): targetMoney <= 75% hasil bot, jadi level pasti bisa diselesaikan.
 */
export const LEVELS = [
  { id:   1, name: "Lahan Pertama", startMoney: 120, targetMoney:   250, timeLimitSec: 45, modifiers: { incomeMul: 1, costMul: 1, growthMul: 1 }, note: "Musim perdana: bangun ritme tanam-panen. Waktu singkat, pilih tanaman cepat." },
  { id:   2, name: "Bibit Gandum", startMoney: 110, targetMoney:   280, timeLimitSec: 45, modifiers: { incomeMul: 1, costMul: 1, growthMul: 1 }, note: "Musim perdana: bangun ritme tanam-panen. Waktu singkat, pilih tanaman cepat." },
  { id:   3, name: "Panen Perdana", startMoney: 110, targetMoney:   320, timeLimitSec: 45, modifiers: { incomeMul: 1, costMul: 1, growthMul: 1 }, note: "Musim perdana: bangun ritme tanam-panen. Waktu singkat, pilih tanaman cepat." },
  { id:   4, name: "Pasar Kecil", startMoney: 100, targetMoney:   350, timeLimitSec: 45, modifiers: { incomeMul: 1.05, costMul: 1, growthMul: 1 }, note: "Musim perdana: bangun ritme tanam-panen. Waktu singkat, pilih tanaman cepat." },
  { id:   5, name: "Jagung Muda", startMoney: 100, targetMoney:   380, timeLimitSec: 45, modifiers: { incomeMul: 1, costMul: 1, growthMul: 1 }, note: "Musim perdana: bangun ritme tanam-panen. Waktu singkat, pilih tanaman cepat." },
  { id:   6, name: "Dua Petak", startMoney: 100, targetMoney:   420, timeLimitSec: 45, modifiers: { incomeMul: 1, costMul: 1, growthMul: 0.95 }, note: "Musim perdana: bangun ritme tanam-panen. Waktu singkat, pilih tanaman cepat." },
  { id:   7, name: "Tomat Pertama", startMoney: 100, targetMoney:   450, timeLimitSec: 45, modifiers: { incomeMul: 1, costMul: 1.05, growthMul: 1 }, note: "Musim perdana: bangun ritme tanam-panen. Waktu singkat, pilih tanaman cepat." },
  { id:   8, name: "Hemat Modal", startMoney:  90, targetMoney:   480, timeLimitSec: 45, modifiers: { incomeMul: 1, costMul: 1, growthMul: 1 }, note: "Musim perdana: bangun ritme tanam-panen. Waktu singkat, pilih tanaman cepat." },
  { id:   9, name: "Ladang Luas", startMoney:  90, targetMoney:   510, timeLimitSec: 45, modifiers: { incomeMul: 1.05, costMul: 1, growthMul: 1 }, note: "Musim perdana: bangun ritme tanam-panen. Waktu singkat, pilih tanaman cepat." },
  { id:  10, name: "Hari Pasar", startMoney:  90, targetMoney:   550, timeLimitSec: 45, modifiers: { incomeMul: 1.1, costMul: 1, growthMul: 1 }, note: "Musim perdana: bangun ritme tanam-panen. Waktu singkat, pilih tanaman cepat." },
  { id:  11, name: "Cuaca Cerah", startMoney:  90, targetMoney:   580, timeLimitSec: 50, modifiers: { incomeMul: 1, costMul: 1, growthMul: 0.9 }, note: "Pasar mulai ramai: jaga keseimbangan modal. Waktu singkat, pilih tanaman cepat." },
  { id:  12, name: "Harga Naik", startMoney:  85, targetMoney:   610, timeLimitSec: 50, modifiers: { incomeMul: 1.15, costMul: 1.05, growthMul: 1 }, note: "Pasar mulai ramai: jaga keseimbangan modal. Waktu singkat, pilih tanaman cepat." },
  { id:  13, name: "Tanah Kering", startMoney:  85, targetMoney:   650, timeLimitSec: 50, modifiers: { incomeMul: 1, costMul: 1, growthMul: 1.1 }, note: "Pasar mulai ramai: jaga keseimbangan modal. Waktu singkat, pilih tanaman cepat." },
  { id:  14, name: "Pasar Ramai", startMoney:  85, targetMoney:   680, timeLimitSec: 50, modifiers: { incomeMul: 1.1, costMul: 1, growthMul: 1 }, note: "Pasar mulai ramai: jaga keseimbangan modal. Waktu singkat, pilih tanaman cepat." },
  { id:  15, name: "Modal Tipis", startMoney:  80, targetMoney:   710, timeLimitSec: 50, modifiers: { incomeMul: 1, costMul: 1.1, growthMul: 1 }, note: "Pasar mulai ramai: jaga keseimbangan modal. Waktu singkat, pilih tanaman cepat." },
  { id:  16, name: "Panen Cepat", startMoney:  80, targetMoney:   750, timeLimitSec: 50, modifiers: { incomeMul: 1, costMul: 1, growthMul: 0.85 }, note: "Pasar mulai ramai: jaga keseimbangan modal. Pertumbuhan cepat, panen beruntun." },
  { id:  17, name: "Tomat Merah", startMoney:  80, targetMoney:   780, timeLimitSec: 50, modifiers: { incomeMul: 1.05, costMul: 1, growthMul: 1 }, note: "Pasar mulai ramai: jaga keseimbangan modal. Waktu singkat, pilih tanaman cepat." },
  { id:  18, name: "Laba Bersih", startMoney:  80, targetMoney:   810, timeLimitSec: 50, modifiers: { incomeMul: 1, costMul: 1.05, growthMul: 1 }, note: "Pasar mulai ramai: jaga keseimbangan modal. Waktu singkat, pilih tanaman cepat." },
  { id:  19, name: "Ladang Miring", startMoney:  75, targetMoney:   840, timeLimitSec: 50, modifiers: { incomeMul: 0.95, costMul: 1, growthMul: 1 }, note: "Pasar mulai ramai: jaga keseimbangan modal. Harga jual rendah, hemat benih." },
  { id:  20, name: "Tengah Musim", startMoney:  75, targetMoney:   880, timeLimitSec: 50, modifiers: { incomeMul: 1, costMul: 1, growthMul: 1 }, note: "Pasar mulai ramai: jaga keseimbangan modal. Waktu singkat, pilih tanaman cepat." },
  { id:  21, name: "Pupuk Mahal", startMoney:  75, targetMoney:   910, timeLimitSec: 55, modifiers: { incomeMul: 1, costMul: 1.15, growthMul: 0.95 }, note: "Cuaca berubah: sesuaikan pilihan tanaman." },
  { id:  22, name: "Panen Beruntun", startMoney:  75, targetMoney:   940, timeLimitSec: 55, modifiers: { incomeMul: 1.1, costMul: 1, growthMul: 1 }, note: "Cuaca berubah: sesuaikan pilihan tanaman." },
  { id:  23, name: "Cuaca Buruk", startMoney:  70, targetMoney:   980, timeLimitSec: 55, modifiers: { incomeMul: 0.95, costMul: 1, growthMul: 1.15 }, note: "Cuaca berubah: sesuaikan pilihan tanaman. Harga jual rendah, hemat benih." },
  { id:  24, name: "Pasar Sepi", startMoney:  70, targetMoney:  1010, timeLimitSec: 55, modifiers: { incomeMul: 0.9, costMul: 1, growthMul: 1 }, note: "Cuaca berubah: sesuaikan pilihan tanaman. Harga jual rendah, hemat benih." },
  { id:  25, name: "Modal Pas", startMoney:  70, targetMoney:  1040, timeLimitSec: 55, modifiers: { incomeMul: 1, costMul: 1.1, growthMul: 1 }, note: "Cuaca berubah: sesuaikan pilihan tanaman." },
  { id:  26, name: "Ladang Sempit", startMoney:  70, targetMoney:  1080, timeLimitSec: 55, modifiers: { incomeMul: 1, costMul: 1, growthMul: 1.1 }, note: "Cuaca berubah: sesuaikan pilihan tanaman." },
  { id:  27, name: "Benih Mahal", startMoney:  65, targetMoney:  1110, timeLimitSec: 55, modifiers: { incomeMul: 1, costMul: 1.2, growthMul: 1 }, note: "Cuaca berubah: sesuaikan pilihan tanaman. Bibit mahal, jaga modal." },
  { id:  28, name: "Hujan Pagi", startMoney:  65, targetMoney:  1140, timeLimitSec: 55, modifiers: { incomeMul: 1, costMul: 1, growthMul: 0.85 }, note: "Cuaca berubah: sesuaikan pilihan tanaman. Pertumbuhan cepat, panen beruntun." },
  { id:  29, name: "Jagung Emas", startMoney:  65, targetMoney:  1170, timeLimitSec: 55, modifiers: { incomeMul: 1.1, costMul: 1, growthMul: 1 }, note: "Cuaca berubah: sesuaikan pilihan tanaman." },
  { id:  30, name: "Target Naik", startMoney:  65, targetMoney:  1210, timeLimitSec: 55, modifiers: { incomeMul: 1, costMul: 1, growthMul: 1 }, note: "Cuaca berubah: sesuaikan pilihan tanaman." },
  { id:  31, name: "Pasar Sore", startMoney:  60, targetMoney:  1240, timeLimitSec: 55, modifiers: { incomeMul: 1.05, costMul: 1.1, growthMul: 1 }, note: "Ladang menuntut efisiensi." },
  { id:  32, name: "Tanah Kurang", startMoney:  60, targetMoney:  1270, timeLimitSec: 55, modifiers: { incomeMul: 1, costMul: 1, growthMul: 1.15 }, note: "Ladang menuntut efisiensi." },
  { id:  33, name: "Panen Kilat", startMoney:  60, targetMoney:  1310, timeLimitSec: 55, modifiers: { incomeMul: 1, costMul: 1, growthMul: 0.8 }, note: "Ladang menuntut efisiensi. Pertumbuhan cepat, panen beruntun." },
  { id:  34, name: "Harga Fluktuatif", startMoney:  60, targetMoney:  1340, timeLimitSec: 55, modifiers: { incomeMul: 1.15, costMul: 1.05, growthMul: 1 }, note: "Ladang menuntut efisiensi." },
  { id:  35, name: "Modal Kecil", startMoney:  60, targetMoney:  1370, timeLimitSec: 55, modifiers: { incomeMul: 1, costMul: 1.15, growthMul: 1 }, note: "Ladang menuntut efisiensi." },
  { id:  36, name: "Kebun Luas", startMoney:  55, targetMoney:  1410, timeLimitSec: 60, modifiers: { incomeMul: 1, costMul: 1, growthMul: 1 }, note: "Ladang menuntut efisiensi." },
  { id:  37, name: "Tomat Premium", startMoney:  55, targetMoney:  1440, timeLimitSec: 60, modifiers: { incomeMul: 1.15, costMul: 1, growthMul: 1 }, note: "Ladang menuntut efisiensi." },
  { id:  38, name: "Waktu Ketat", startMoney:  55, targetMoney:  1470, timeLimitSec: 60, modifiers: { incomeMul: 1, costMul: 1, growthMul: 1 }, note: "Ladang menuntut efisiensi." },
  { id:  39, name: "Pasar Murah", startMoney:  55, targetMoney:  1500, timeLimitSec: 60, modifiers: { incomeMul: 0.95, costMul: 0.95, growthMul: 1 }, note: "Ladang menuntut efisiensi. Bibit murah, manfaatkan." },
  { id:  40, name: "Ujian Petani", startMoney:  55, targetMoney:  1540, timeLimitSec: 60, modifiers: { incomeMul: 1, costMul: 1, growthMul: 1.1 }, note: "Ladang menuntut efisiensi." },
  { id:  41, name: "Ladang Berbatu", startMoney:  50, targetMoney:  1570, timeLimitSec: 60, modifiers: { incomeMul: 0.95, costMul: 1.1, growthMul: 1 }, note: "Setengah jalan: modal makin seret. Harga jual rendah, hemat benih." },
  { id:  42, name: "Musim Kering", startMoney:  50, targetMoney:  1600, timeLimitSec: 60, modifiers: { incomeMul: 1, costMul: 1, growthMul: 1.2 }, note: "Setengah jalan: modal makin seret. Pertumbuhan lambat, tanam lebih awal." },
  { id:  43, name: "Panen Malam", startMoney:  50, targetMoney:  1640, timeLimitSec: 60, modifiers: { incomeMul: 1.1, costMul: 1, growthMul: 1 }, note: "Setengah jalan: modal makin seret." },
  { id:  44, name: "Tengkulak Nakal", startMoney:  50, targetMoney:  1670, timeLimitSec: 60, modifiers: { incomeMul: 1, costMul: 1.2, growthMul: 1 }, note: "Setengah jalan: modal makin seret. Bibit mahal, jaga modal." },
  { id:  45, name: "Hujan Deras", startMoney:  50, targetMoney:  1700, timeLimitSec: 60, modifiers: { incomeMul: 1, costMul: 1, growthMul: 0.85 }, note: "Setengah jalan: modal makin seret. Pertumbuhan cepat, panen beruntun." },
  { id:  46, name: "Modal Seret", startMoney:  45, targetMoney:  1740, timeLimitSec: 60, modifiers: { incomeMul: 1, costMul: 1.15, growthMul: 1 }, note: "Setengah jalan: modal makin seret." },
  { id:  47, name: "Pasar Pagi", startMoney:  45, targetMoney:  1770, timeLimitSec: 60, modifiers: { incomeMul: 1.1, costMul: 1, growthMul: 1 }, note: "Setengah jalan: modal makin seret." },
  { id:  48, name: "Dua Komoditas", startMoney:  45, targetMoney:  1800, timeLimitSec: 60, modifiers: { incomeMul: 1, costMul: 1, growthMul: 1 }, note: "Setengah jalan: modal makin seret." },
  { id:  49, name: "Tanah Keras", startMoney:  45, targetMoney:  1830, timeLimitSec: 60, modifiers: { incomeMul: 1, costMul: 1, growthMul: 1.15 }, note: "Setengah jalan: modal makin seret." },
  { id:  50, name: "Setengah Jalan", startMoney:  45, targetMoney:  1870, timeLimitSec: 60, modifiers: { incomeMul: 1, costMul: 1, growthMul: 1 }, note: "Setengah jalan: modal makin seret." },
  { id:  51, name: "Pupuk Langka", startMoney:  45, targetMoney:  1900, timeLimitSec: 65, modifiers: { incomeMul: 1, costMul: 1.25, growthMul: 1.1 }, note: "Musim berat: setiap benih berhitung. Bibit mahal, jaga modal." },
  { id:  52, name: "Panen Sore", startMoney:  40, targetMoney:  1930, timeLimitSec: 65, modifiers: { incomeMul: 1.1, costMul: 1, growthMul: 1 }, note: "Musim berat: setiap benih berhitung. Modal tipis, mulai dari gandum." },
  { id:  53, name: "Pasar Ramai II", startMoney:  40, targetMoney:  1970, timeLimitSec: 65, modifiers: { incomeMul: 1.15, costMul: 1.05, growthMul: 1 }, note: "Musim berat: setiap benih berhitung. Modal tipis, mulai dari gandum." },
  { id:  54, name: "Ladang Kecil", startMoney:  40, targetMoney:  2000, timeLimitSec: 65, modifiers: { incomeMul: 1, costMul: 1, growthMul: 1.1 }, note: "Musim berat: setiap benih berhitung. Modal tipis, mulai dari gandum." },
  { id:  55, name: "Harga Anjlok", startMoney:  40, targetMoney:  2030, timeLimitSec: 65, modifiers: { incomeMul: 0.9, costMul: 1, growthMul: 1 }, note: "Musim berat: setiap benih berhitung. Harga jual rendah, hemat benih." },
  { id:  56, name: "Benih Terbatas", startMoney:  40, targetMoney:  2070, timeLimitSec: 65, modifiers: { incomeMul: 1, costMul: 1.2, growthMul: 1 }, note: "Musim berat: setiap benih berhitung. Bibit mahal, jaga modal." },
  { id:  57, name: "Musim Panas", startMoney:  40, targetMoney:  2100, timeLimitSec: 65, modifiers: { incomeMul: 1, costMul: 1, growthMul: 1.2 }, note: "Musim berat: setiap benih berhitung. Pertumbuhan lambat, tanam lebih awal." },
  { id:  58, name: "Panen Cepat II", startMoney:  40, targetMoney:  2130, timeLimitSec: 65, modifiers: { incomeMul: 1, costMul: 1, growthMul: 0.85 }, note: "Musim berat: setiap benih berhitung. Pertumbuhan cepat, panen beruntun." },
  { id:  59, name: "Pasar Malam", startMoney:  35, targetMoney:  2160, timeLimitSec: 65, modifiers: { incomeMul: 1.15, costMul: 1, growthMul: 1 }, note: "Musim berat: setiap benih berhitung. Modal tipis, mulai dari gandum." },
  { id:  60, name: "Modal Minim", startMoney:  35, targetMoney:  2200, timeLimitSec: 65, modifiers: { incomeMul: 1, costMul: 1.15, growthMul: 1 }, note: "Musim berat: setiap benih berhitung. Modal tipis, mulai dari gandum." },
  { id:  61, name: "Ladang Terjal", startMoney:  35, targetMoney:  2230, timeLimitSec: 70, modifiers: { incomeMul: 1, costMul: 1.05, growthMul: 1.05 }, note: "Tengkulak menekan harga: bertahanlah. Modal tipis, mulai dari gandum." },
  { id:  62, name: "Tomat Besar", startMoney:  35, targetMoney:  2260, timeLimitSec: 65, modifiers: { incomeMul: 1.1, costMul: 1, growthMul: 1 }, note: "Tengkulak menekan harga: bertahanlah. Modal tipis, mulai dari gandum." },
  { id:  63, name: "Jagung Manis", startMoney:  35, targetMoney:  2300, timeLimitSec: 65, modifiers: { incomeMul: 1.05, costMul: 1, growthMul: 1 }, note: "Tengkulak menekan harga: bertahanlah. Modal tipis, mulai dari gandum." },
  { id:  64, name: "Hujan Lebat", startMoney:  35, targetMoney:  2330, timeLimitSec: 65, modifiers: { incomeMul: 1, costMul: 1, growthMul: 0.8 }, note: "Tengkulak menekan harga: bertahanlah. Pertumbuhan cepat, panen beruntun." },
  { id:  65, name: "Tengkulak Galak", startMoney:  30, targetMoney:  2360, timeLimitSec: 70, modifiers: { incomeMul: 1, costMul: 1.25, growthMul: 1 }, note: "Tengkulak menekan harga: bertahanlah. Bibit mahal, jaga modal." },
  { id:  66, name: "Panen Berat", startMoney:  30, targetMoney:  2400, timeLimitSec: 70, modifiers: { incomeMul: 1, costMul: 1, growthMul: 1 }, note: "Tengkulak menekan harga: bertahanlah. Modal tipis, mulai dari gandum." },
  { id:  67, name: "Pasar Dunia", startMoney:  30, targetMoney:  2430, timeLimitSec: 70, modifiers: { incomeMul: 1.2, costMul: 1.05, growthMul: 1 }, note: "Tengkulak menekan harga: bertahanlah. Harga jual tinggi, panen sebanyak mungkin." },
  { id:  68, name: "Tanah Tandus", startMoney:  30, targetMoney:  2460, timeLimitSec: 70, modifiers: { incomeMul: 1, costMul: 1, growthMul: 1.25 }, note: "Tengkulak menekan harga: bertahanlah. Pertumbuhan lambat, tanam lebih awal." },
  { id:  69, name: "Benih Emas", startMoney:  30, targetMoney:  2490, timeLimitSec: 70, modifiers: { incomeMul: 1.2, costMul: 1.1, growthMul: 1 }, note: "Tengkulak menekan harga: bertahanlah. Harga jual tinggi, panen sebanyak mungkin." },
  { id:  70, name: "Hari Panjang", startMoney:  30, targetMoney:  2530, timeLimitSec: 70, modifiers: { incomeMul: 1, costMul: 1, growthMul: 0.9 }, note: "Tengkulak menekan harga: bertahanlah. Modal tipis, mulai dari gandum." },
  { id:  71, name: "Kekeringan", startMoney:  30, targetMoney:  2560, timeLimitSec: 70, modifiers: { incomeMul: 1, costMul: 1, growthMul: 1.3 }, note: "Lahan tandus: panen tepat waktu. Pertumbuhan lambat, tanam lebih awal." },
  { id:  72, name: "Panen Singkat", startMoney:  30, targetMoney:  2590, timeLimitSec: 70, modifiers: { incomeMul: 1, costMul: 1, growthMul: 0.8 }, note: "Lahan tandus: panen tepat waktu. Pertumbuhan cepat, panen beruntun." },
  { id:  73, name: "Harga Tinggi", startMoney:  30, targetMoney:  2630, timeLimitSec: 70, modifiers: { incomeMul: 1.25, costMul: 1.1, growthMul: 1 }, note: "Lahan tandus: panen tepat waktu. Harga jual tinggi, panen sebanyak mungkin." },
  { id:  74, name: "Modal Tipis II", startMoney:  28, targetMoney:  2660, timeLimitSec: 70, modifiers: { incomeMul: 1, costMul: 1.2, growthMul: 1 }, note: "Lahan tandus: panen tepat waktu. Bibit mahal, jaga modal." },
  { id:  75, name: "Ladang Sempit II", startMoney:  28, targetMoney:  2690, timeLimitSec: 70, modifiers: { incomeMul: 1, costMul: 1, growthMul: 1.15 }, note: "Lahan tandus: panen tepat waktu. Modal tipis, mulai dari gandum." },
  { id:  76, name: "Pasar Sulit", startMoney:  28, targetMoney:  2730, timeLimitSec: 75, modifiers: { incomeMul: 1, costMul: 1.05, growthMul: 1 }, note: "Lahan tandus: panen tepat waktu. Modal tipis, mulai dari gandum." },
  { id:  77, name: "Cuaca Gila", startMoney:  28, targetMoney:  2760, timeLimitSec: 70, modifiers: { incomeMul: 1, costMul: 1, growthMul: 1.2 }, note: "Lahan tandus: panen tepat waktu. Pertumbuhan lambat, tanam lebih awal." },
  { id:  78, name: "Panen Kilat II", startMoney:  28, targetMoney:  2790, timeLimitSec: 70, modifiers: { incomeMul: 1, costMul: 1, growthMul: 0.75 }, note: "Lahan tandus: panen tepat waktu. Pertumbuhan cepat, panen beruntun." },
  { id:  79, name: "Tengkulak Licik", startMoney:  28, targetMoney:  2820, timeLimitSec: 75, modifiers: { incomeMul: 1, costMul: 1.2, growthMul: 1 }, note: "Lahan tandus: panen tepat waktu. Bibit mahal, jaga modal." },
  { id:  80, name: "Ujian Berat", startMoney:  28, targetMoney:  2860, timeLimitSec: 70, modifiers: { incomeMul: 1, costMul: 1, growthMul: 1 }, note: "Lahan tandus: panen tepat waktu. Modal tipis, mulai dari gandum." },
  { id:  81, name: "Musim Kritis", startMoney:  25, targetMoney:  2890, timeLimitSec: 75, modifiers: { incomeMul: 1, costMul: 1, growthMul: 1.25 }, note: "Musim kritis: pertahankan ritme. Pertumbuhan lambat, tanam lebih awal." },
  { id:  82, name: "Pasar Anjlok", startMoney:  25, targetMoney:  2920, timeLimitSec: 75, modifiers: { incomeMul: 0.95, costMul: 1, growthMul: 1 }, note: "Musim kritis: pertahankan ritme. Harga jual rendah, hemat benih." },
  { id:  83, name: "Benih Mahal II", startMoney:  25, targetMoney:  2960, timeLimitSec: 75, modifiers: { incomeMul: 1, costMul: 1.1, growthMul: 1 }, note: "Musim kritis: pertahankan ritme. Modal tipis, mulai dari gandum." },
  { id:  84, name: "Panen Malam II", startMoney:  25, targetMoney:  2990, timeLimitSec: 75, modifiers: { incomeMul: 1.15, costMul: 1, growthMul: 1 }, note: "Musim kritis: pertahankan ritme. Modal tipis, mulai dari gandum." },
  { id:  85, name: "Tanah Kering II", startMoney:  25, targetMoney:  3020, timeLimitSec: 75, modifiers: { incomeMul: 1, costMul: 1, growthMul: 1.1 }, note: "Musim kritis: pertahankan ritme. Modal tipis, mulai dari gandum." },
  { id:  86, name: "Modal Kritis", startMoney:  25, targetMoney:  3060, timeLimitSec: 75, modifiers: { incomeMul: 1, costMul: 1.1, growthMul: 1 }, note: "Musim kritis: pertahankan ritme. Modal tipis, mulai dari gandum." },
  { id:  87, name: "Harga Pas", startMoney:  25, targetMoney:  3090, timeLimitSec: 75, modifiers: { incomeMul: 1.1, costMul: 1, growthMul: 1 }, note: "Musim kritis: pertahankan ritme. Modal tipis, mulai dari gandum." },
  { id:  88, name: "Ladang Keras", startMoney:  25, targetMoney:  3120, timeLimitSec: 75, modifiers: { incomeMul: 1, costMul: 1, growthMul: 1.1 }, note: "Musim kritis: pertahankan ritme. Modal tipis, mulai dari gandum." },
  { id:  89, name: "Pasar Gelap", startMoney:  25, targetMoney:  3150, timeLimitSec: 75, modifiers: { incomeMul: 1.2, costMul: 1.15, growthMul: 1 }, note: "Musim kritis: pertahankan ritme. Harga jual tinggi, panen sebanyak mungkin." },
  { id:  90, name: "Hari Terakhir", startMoney:  25, targetMoney:  3190, timeLimitSec: 75, modifiers: { incomeMul: 1, costMul: 1, growthMul: 1 }, note: "Musim kritis: pertahankan ritme. Modal tipis, mulai dari gandum." },
  { id:  91, name: "Kemarau Panjang", startMoney:  25, targetMoney:  3220, timeLimitSec: 80, modifiers: { incomeMul: 1, costMul: 1, growthMul: 1.1 }, note: "Ujian akhir: kejar target terakhir. Modal tipis, mulai dari gandum." },
  { id:  92, name: "Badai Pasar", startMoney:  25, targetMoney:  3250, timeLimitSec: 80, modifiers: { incomeMul: 1, costMul: 1.1, growthMul: 1 }, note: "Ujian akhir: kejar target terakhir. Modal tipis, mulai dari gandum." },
  { id:  93, name: "Benih Langka", startMoney:  25, targetMoney:  3290, timeLimitSec: 80, modifiers: { incomeMul: 1, costMul: 1.1, growthMul: 1 }, note: "Ujian akhir: kejar target terakhir. Modal tipis, mulai dari gandum." },
  { id:  94, name: "Panen Presisi", startMoney:  25, targetMoney:  3320, timeLimitSec: 80, modifiers: { incomeMul: 1.1, costMul: 1, growthMul: 0.9 }, note: "Ujian akhir: kejar target terakhir. Modal tipis, mulai dari gandum." },
  { id:  95, name: "Tengkulak Akhir", startMoney:  25, targetMoney:  3350, timeLimitSec: 80, modifiers: { incomeMul: 1, costMul: 1.1, growthMul: 1 }, note: "Ujian akhir: kejar target terakhir. Modal tipis, mulai dari gandum." },
  { id:  96, name: "Ladang Terakhir", startMoney:  25, targetMoney:  3390, timeLimitSec: 80, modifiers: { incomeMul: 1, costMul: 1, growthMul: 1.1 }, note: "Ujian akhir: kejar target terakhir. Modal tipis, mulai dari gandum." },
  { id:  97, name: "Pasar Puncak", startMoney:  25, targetMoney:  3420, timeLimitSec: 80, modifiers: { incomeMul: 1.25, costMul: 1.15, growthMul: 1 }, note: "Ujian akhir: kejar target terakhir. Harga jual tinggi, panen sebanyak mungkin." },
  { id:  98, name: "Musim Sulit", startMoney:  25, targetMoney:  3450, timeLimitSec: 80, modifiers: { incomeMul: 1, costMul: 1, growthMul: 1.15 }, note: "Ujian akhir: kejar target terakhir. Modal tipis, mulai dari gandum." },
  { id:  99, name: "Hampir Selesai", startMoney:  25, targetMoney:  3480, timeLimitSec: 80, modifiers: { incomeMul: 1.1, costMul: 1, growthMul: 1.1 }, note: "Ujian akhir: kejar target terakhir. Modal tipis, mulai dari gandum." },
  { id: 100, name: "Panen Raya", startMoney:  25, targetMoney:  3520, timeLimitSec: 85, modifiers: { incomeMul: 1.15, costMul: 1.1, growthMul: 1 }, note: "Ujian akhir: kejar target terakhir. Modal tipis, mulai dari gandum." },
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

/*
 * Reference bot: 3 aksi/detik pada 36 petak. Bot memanen tanaman yang siap,
 * lalu menanam tanaman dengan laba/detik terbaik yang masih sempat matang.
 * Dipakai untuk memvalidasi targetMoney level dan target endless.
 */
export function referenceBotResult(level, { actionPerSec = 3, plots = 36 } = {}) {
  const mods = level.modifiers || { incomeMul: 1, costMul: 1, growthMul: 1 };
  const end = Math.max(1, +level.timeLimitSec || 1);
  const dt = 1 / Math.max(0.1, +actionPerSec || 3);
  const maxPlots = Math.max(1, plots | 0);
  let money = Math.max(0, +level.startMoney || 0);
  const planted = [];
  let t = 0;
  while (t < end) {
    t += dt;
    let readyIndex = -1, readySell = -1;
    for (let i = 0; i < planted.length; i++) {
      if (planted[i].readyAt <= t) {
        const sell = Math.round(CROPS[planted[i].type].sell * mods.incomeMul);
        if (sell > readySell) { readySell = sell; readyIndex = i; }
      }
    }
    if (readyIndex >= 0) {
      money += readySell;
      planted.splice(readyIndex, 1);
      continue;
    }
    if (planted.length >= maxPlots) continue;
    let best = null, bestScore = -1;
    for (const [type, crop] of Object.entries(CROPS)) {
      const cost = Math.round(crop.cost * mods.costMul);
      if (money < cost) continue;
      const sell = Math.round(crop.sell * mods.incomeMul);
      const grow = crop.growthTime * mods.growthMul;
      const score = (sell - cost) / grow;
      if (score > bestScore) { bestScore = score; best = { type, cost, grow }; }
    }
    if (best && t + best.grow / 1000 <= end) {
      money -= best.cost;
      planted.push({ type: best.type, readyAt: t + best.grow / 1000 });
    }
  }
  return money;
}

const ENDLESS_A = ["Ladang Liar", "Pasar Dunia", "Musim Gila", "Panen Kilat", "Tanah Acak", "Cuaca Ekstrem", "Target Nekat", "Kebun Abadi"];
const ENDLESS_B = ["Gandum", "Jagung", "Tomat", "Campur", "Kering", "Hujan", "Pasar", "Fajar"];

export function generateEndlessLevel(n) {
  const num = Math.max(CAMPAIGN_TOTAL + 1, Math.floor(+n || (CAMPAIGN_TOTAL + 1)));
  const k = num - CAMPAIGN_TOTAL;
  const rng = mulberry32((num * 2654435761) >>> 0);
  const pick = (arr) => arr[Math.floor(rng() * arr.length)];
  const timeLimitSec = 55 + (k % 4) * 5;
  const startMoney = Math.max(30, 60 - Math.floor(k / 10));
  const modifiers = {
    incomeMul: Math.round((0.95 + rng() * 0.3) * 100) / 100,
    costMul: Math.round((1 + Math.min(0.2, k * 0.0015)) * 100) / 100,
    growthMul: Math.round((1 + Math.min(0.15, k * 0.001)) * 100) / 100,
  };
  const def = {
    id: num,
    name: `${pick(ENDLESS_A)} ${pick(ENDLESS_B)} #${num}`,
    startMoney,
    targetMoney: 0,
    timeLimitSec,
    modifiers,
    note: "Skenario endless acak (seeded): capai target uang sebelum waktu habis.",
    endless: true,
  };
  const bot = referenceBotResult(def);
  const frac = 0.55 + Math.min(0.12, k * 0.001);
  def.targetMoney = Math.max(100, Math.floor((bot * frac) / 10) * 10);
  return def;
}

export function getLevelDef(n) {
  const num = Math.max(1, Math.floor(+n || 1));
  if (num <= CAMPAIGN_TOTAL) return LEVEL_BY_ID.get(num) || LEVELS[0];
  return generateEndlessLevel(num);
}

function freshCampaign() {
  return { schemaVersion: CAMPAIGN_SCHEMA, unlocked: 1, cleared: 0, bestByLevel: {} };
}

function loadCampaign() {
  try {
    const raw = localStorage.getItem(CAMPAIGN_KEY);
    if (!raw) {
      /* Migrasi: buang best score lama dari mode random prototipe. */
      try { localStorage.removeItem(LEGACY_BEST_KEY); } catch (e) { /* storage blocked */ }
      return freshCampaign();
    }
    const data = JSON.parse(raw);
    if (!data || data.schemaVersion !== CAMPAIGN_SCHEMA) return freshCampaign();
    return {
      schemaVersion: CAMPAIGN_SCHEMA,
      unlocked: Math.max(1, Math.min(CAMPAIGN_TOTAL + 9999, Math.floor(Number(data.unlocked)) || 1)),
      cleared: Math.max(0, Math.floor(Number(data.cleared)) || 0),
      bestByLevel: data.bestByLevel && typeof data.bestByLevel === "object" ? data.bestByLevel : {},
    };
  } catch (e) {
    return freshCampaign();
  }
}

function saveCampaign(progress) {
  try {
    localStorage.setItem(CAMPAIGN_KEY, JSON.stringify({
      schemaVersion: CAMPAIGN_SCHEMA,
      unlocked: Math.max(1, Math.floor(Number(progress.unlocked) || 1)),
      cleared: Math.max(0, Math.floor(Number(progress.cleared) || 0)),
      bestByLevel: progress.bestByLevel || {},
    }));
  } catch (e) { /* storage blocked */ }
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

  const COLS = 6, ROWS = 6, CELL = 80;
  const gridOffsetX = (960 - COLS * CELL) / 2;
  const gridOffsetY = (540 - ROWS * CELL) / 2 + 26;

  let campaign = online ? null : loadCampaign();
  let campaignLevel = campaign ? Math.max(1, campaign.unlocked || 1) : 1;
  let run = null;
  let clockOffset = 0;
  let pausedAt = null;
  let helpPaused = false;

  function nowMs() { return Date.now() - clockOffset; }

  function activeMods() {
    return run?.def?.modifiers || { incomeMul: 1, costMul: 1, growthMul: 1 };
  }

  function growthMsFor(type) {
    return CROPS[type].growthTime * activeMods().growthMul;
  }

  function isCellReady(cell, at) {
    if (!cell || !cell.type) return false;
    if (cell.state === "ready") return true;
    return cell.state === "growing" && at - cell.plantedAt >= growthMsFor(cell.type);
  }

  const ui = createGameShell(root, {
    prefix: "agriculture-empire",
    category,
    hud: {
      chips: [
        { key: "level", label: "LEVEL" },
        { key: "money", label: "UANG" },
        { key: "target", label: "TARGET" },
        { key: "time", label: "WAKTU" },
      ],
      values: { level: "1/100", money: "Rp 0", target: "Rp 0", time: "0s" },
    },
    board: { type: "canvas", width: 960, height: 540 },
    info: [
      { raw: '<span class="gui-chip">ALAT <b id="tool-display" data-hud="tool">Gandum</b></span>' }
    ],
    controls: [
      { label: "🌾 Gandum", attrs: ' id="btn-wheat"' },
      { label: "🌽 Jagung", attrs: ' id="btn-corn"' },
      { label: "🍅 Tomat", attrs: ' id="btn-tomato"' },
      { label: "🧺 Panen", attrs: ' id="btn-harvest"' }
    ],
    overlays: {
      over: {
        title: '<span id="over-title">Level Selesai</span>',
        body: '<p id="over-reason"></p><p id="over-score"></p>',
        footHTML: '<div class="gui-foot"><span class="gui-note" id="over-note"></span>' +
          '<button class="gui-btn gui-primary" type="button" data-ui-action="next" id="over-next">Level Berikutnya</button>' +
          '<button class="gui-btn" type="button" data-ui-action="retry">Ulangi</button>' +
          '<button class="gui-btn" type="button" data-ui-action="exit" data-exit>Keluar</button></div>',
      },
      pause: {
        title: "Jeda",
        body: "<p>Waktu dan pertumbuhan tanaman berhenti selama jeda.</p>",
        primary: "Lanjut",
        primaryAction: "resume",
      },
      cheats: {
        title: "Cheat",
        closeLabel: "Tutup",
        closeAction: "cheats-close",
        body: "<p>Cheat menandai level ini; progres campaign tidak disimpan.</p>",
        cardActions: [
          { key: "cheat", value: "money", label: "+100 uang", hint: "RUN" },
          { key: "cheat", value: "grow", label: "Matangkan tanaman", hint: "RUN" },
          { key: "cheat", value: "time", label: "+30 detik", hint: "RUN" },
          { key: "cheat", value: "win", label: "Menang instan", hint: "RUN" }
        ],
        note: "Hanya tersedia di mode campaign.",
      },
      help: {
        title: "Cara Bermain",
        sections: [
          {
            title: "Campaign",
            items: [
              "Mode campaign berisi 100 level handcrafted, lalu endless dari level 101+.",
              "Setiap level punya target uang dan batas waktu. Capai target sebelum waktu habis untuk membuka level berikutnya.",
              "Kalah atau kehabisan waktu? Ulangi level yang sama. Progress tersimpan di level yang sudah terbuka.",
              "Campaign berjalan solo. Mode online room tetap tersedia untuk bermain bersama."
            ]
          },
          {
            title: "Aturan",
            items: [
              "Pilih bibit (Gandum, Jagung, atau Tomat) dan klik kotak kosong untuk menanam.",
              "Tunggu hingga tanaman tumbuh (lihat indikator batang hijau).",
              "Pilih alat 'Panen' dan klik tanaman yang sudah siap untuk menjualnya dan mendapatkan uang.",
              "Gunakan uang untuk menanam tanaman yang lebih mahal dan menguntungkan!"
            ]
          },
          {
            title: "Tanaman",
            items: [
              "<b>Gandum</b>: modal Rp 10, jual Rp 25, tumbuh 3 detik.",
              "<b>Jagung</b>: modal Rp 20, jual Rp 50, tumbuh 5 detik.",
              "<b>Tomat</b>: modal Rp 50, jual Rp 120, tumbuh 8 detik."
            ]
          },
          {
            title: "Modifier Level",
            items: [
              "Harga jual, harga bibit, dan kecepatan tumbuh bisa berbeda tiap level (lihat catatan level di kepala ladang).",
              "Waktu singkat: prioritaskan tanaman cepat seperti gandum.",
              "Bibit mahal: jaga modal dan jangan biarkan lahan kosong."
            ]
          }
        ],
        primary: "Mengerti",
        primaryAction: "help-close",
      },
    },
  });

  function showOverlay(name) { ui.show(name); }
  function hideOverlay(name) { ui.hide(name); }

  const canvas = root.querySelector("canvas");
  const ctx = canvas ? canvas.getContext("2d") : null;
  let animationFrameId;
  let lastHudAt = 0;

  function updateHud() {
    const player = state?.players?.[playerIndex] || state?.players?.[0];
    const money = player ? player.money : 0;
    const def = run?.def;
    const remaining = run ? Math.max(0, Math.ceil((run.endsAt - nowMs()) / 1000)) : 0;
    ui.setChip("level", online ? "Online" : campaignLevel > CAMPAIGN_TOTAL ? `${campaignLevel}+` : `${campaignLevel}/${CAMPAIGN_TOTAL}`);
    ui.setChip("money", `Rp ${money}`);
    ui.setChip("target", def ? `Rp ${def.targetMoney}` : "Rp 0");
    ui.setChip("time", run ? `${remaining}s` : "—");
    const toolEl = root.querySelector("#tool-display");
    if (toolEl && player) {
      toolEl.textContent = player.selectedTool === "harvest"
        ? "Panen"
        : (CROPS[player.selectedTool]?.name || "Gandum");
    }
  }

  function render() {
    if (!state || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = "#86efac";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    if (run) {
      const def = run.def;
      ctx.fillStyle = "#064e3b";
      ctx.font = "bold 20px system-ui, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(`Level ${def.id}${def.endless ? " · Endless" : ""} · ${def.name}`, 20, 26);
      ctx.textAlign = "right";
      ctx.fillText(`Target Rp ${def.targetMoney}`, canvas.width - 20, 26);
      ctx.textAlign = "left";
      ctx.font = "12px system-ui, sans-serif";
      ctx.fillStyle = "#065f46";
      ctx.fillText(def.note || "", 20, 47);
    }

    const now = nowMs();
    for (let i = 0; i < state.grid.length; i++) {
      const cell = state.grid[i];
      const col = i % COLS;
      const row = Math.floor(i / COLS);
      const x = gridOffsetX + col * CELL;
      const y = gridOffsetY + row * CELL;

      ctx.fillStyle = cell.state === "empty" ? "#78350f" : "#92400e";
      ctx.fillRect(x, y, CELL, CELL);
      ctx.strokeStyle = "#451a03";
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, CELL, CELL);

      if (cell.type && (cell.state === "growing" || cell.state === "ready")) {
        const crop = CROPS[cell.type];
        if (!isCellReady(cell, now)) {
          const progress = Math.min(1, (now - cell.plantedAt) / growthMsFor(cell.type));
          ctx.fillStyle = "#22c55e";
          ctx.fillRect(x + 5, y + CELL - 10, (CELL - 10) * progress, 5);
          ctx.fillStyle = "#86efac";
          ctx.beginPath();
          ctx.arc(x + CELL / 2, y + CELL / 2, 10 * progress, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = crop.color;
          ctx.beginPath();
          ctx.arc(x + CELL / 2, y + CELL / 2, 25, 0, Math.PI * 2);
          ctx.fill();
          const player = state.players[playerIndex] || state.players[0];
          if (player.selectedTool === "harvest") {
            ctx.strokeStyle = "#fff";
            ctx.lineWidth = 3;
            ctx.strokeRect(x + 2, y + 2, CELL - 4, CELL - 4);
          }
        }
      }
    }
  }

  function publish() {
    render();
    if (online && room.isHost) room.publishState(state).catch(console.warn);
  }

  function applyAction(action, actor) {
    const player = state.players[actor];
    if (!player) return;

    if (action.type === "select_tool") {
      player.selectedTool = action.tool;
    } else if (action.type === "interact") {
      const index = action.index;
      const cell = state.grid[index];
      if (!cell) return;

      if (player.selectedTool === "harvest") {
        if (isCellReady(cell, nowMs())) {
          const crop = CROPS[cell.type];
          player.money += Math.round(crop.sell * activeMods().incomeMul);
          state.grid[index] = { type: null, plantedAt: 0, state: "empty" };
        }
      } else {
        const crop = CROPS[player.selectedTool];
        if (!crop) return;
        const cost = Math.round(crop.cost * activeMods().costMul);
        if (cell.state === "empty" && player.money >= cost) {
          player.money -= cost;
          state.grid[index] = {
            type: player.selectedTool,
            plantedAt: nowMs(),
            state: "growing"
          };
        }
      }
    }

    /* Best score legacy hanya untuk mode online/free play. */
    if (online && META.bestKey && player.money > 0) {
      try {
        const currentBest = parseInt(localStorage.getItem(META.bestKey) || "0", 10);
        if (player.money > currentBest) localStorage.setItem(META.bestKey, player.money.toString());
      } catch (e) { /* localStorage tidak tersedia */ }
    }

    publish();

    if (run && !run.over && !online) {
      const solo = state.players[0];
      if (solo.money >= run.def.targetMoney) finishRun(true);
    }
  }

  function submitAction(action) {
    if (online && !room.isHost) {
      room.sendAction(action).catch(console.warn);
      return;
    }
    applyAction(action, playerIndex);
  }

  function finishRun(won, { cheat = false } = {}) {
    if (!run || run.over) return;
    run.over = true;
    run.won = !!won;
    const cheated = cheat || run.cheated;
    const def = run.def;
    const player = state.players[0];
    const money = player ? player.money : 0;

    if (won && !cheated && !online) {
      campaign.cleared = Math.max(campaign.cleared || 0, campaignLevel);
      campaign.unlocked = Math.max(campaign.unlocked || 1, campaignLevel + 1);
      campaign.bestByLevel = campaign.bestByLevel || {};
      const key = String(campaignLevel);
      campaign.bestByLevel[key] = Math.max(Number(campaign.bestByLevel[key]) || 0, money);
      saveCampaign(campaign);
    }

    const title = root.querySelector("#over-title");
    const reason = root.querySelector("#over-reason");
    const score = root.querySelector("#over-score");
    const note = root.querySelector("#over-note");
    const nextBtn = root.querySelector("#over-next");
    const endless = campaignLevel > CAMPAIGN_TOTAL;
    if (title) title.textContent = won ? `Level ${campaignLevel}${endless ? " (Endless)" : ""} Selesai` : "Waktu Habis";
    if (reason) {
      reason.textContent = won
        ? `Target Rp ${def.targetMoney} tercapai dengan Rp ${money}.`
        : `Target Rp ${def.targetMoney} belum tercapai. Uang akhir Rp ${money}.`;
    }
    if (score) score.textContent = `Level ${campaignLevel} · ${def.name} · Sisa waktu ${Math.max(0, Math.ceil((run.endsAt - nowMs()) / 1000))}s`;
    if (note) note.textContent = cheated ? "Cheat aktif: progres tidak disimpan." : won ? "Level berikutnya terbuka." : "Coba lagi untuk membuka level ini.";
    if (nextBtn) {
      nextBtn.hidden = !won || cheated;
      nextBtn.textContent = campaignLevel === CAMPAIGN_TOTAL ? "Mulai Endless 101" : "Level Berikutnya";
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
      over: false,
      won: false,
      cheated: false,
    };
    state = {
      players: [{ money: def.startMoney, selectedTool: "wheat" }],
      grid: Array(COLS * ROWS).fill(null).map(() => ({ type: null, plantedAt: 0, state: "empty" })),
    };
    hideOverlay("over");
    hideOverlay("pause");
    hideOverlay("help");
    hideOverlay("cheats");
    updateHud();
    render();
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
    const player = state.players[0];
    run.cheated = true;
    if (kind === "money") {
      player.money += 100;
    } else if (kind === "grow") {
      for (const cell of state.grid) if (cell.type) cell.plantedAt = 0;
    } else if (kind === "time") {
      run.endsAt += 30000;
    } else if (kind === "win") {
      finishRun(true, { cheat: true });
      return;
    }
    updateHud();
    render();
  }

  function handleClick(event) {
    if (event.target.closest("[data-exit]")) {
      onExit();
      return;
    }
    if (event.target.closest("[data-help]")) { openHelp(); return; }
    if (event.target.closest("[data-cheats]")) { showOverlay("cheats"); return; }
    if (event.target.closest("[data-pause]")) { pauseGame(); return; }
    if (event.target.closest("[data-restart]")) {
      if (!online && run) startLevel(campaignLevel);
      return;
    }
    if (event.target.closest('[data-ui-action="help-close"]')) { closeHelp(); return; }
    if (event.target.closest('[data-ui-action="resume"]')) { resumeGame(); return; }
    if (event.target.closest('[data-ui-action="cheats-close"]')) { hideOverlay("cheats"); return; }
    if (event.target.closest('[data-ui-action="next"]')) { nextLevel(); return; }
    if (event.target.closest('[data-ui-action="retry"]')) { startLevel(campaignLevel); return; }
    if (event.target.closest('[data-ui-action="exit"]')) { onExit(); return; }
    const cheatBtn = event.target.closest("[data-cheat]");
    if (cheatBtn) { applyCheat(cheatBtn.dataset.cheat); return; }

    if (event.target.closest("#btn-wheat")) return submitAction({ type: "select_tool", tool: "wheat" });
    if (event.target.closest("#btn-corn")) return submitAction({ type: "select_tool", tool: "corn" });
    if (event.target.closest("#btn-tomato")) return submitAction({ type: "select_tool", tool: "tomato" });
    if (event.target.closest("#btn-harvest")) return submitAction({ type: "select_tool", tool: "harvest" });

    if (canvas && event.target === canvas) {
      const rect = canvas.getBoundingClientRect();
      const scaleX = canvas.width / rect.width;
      const scaleY = canvas.height / rect.height;
      const x = (event.clientX - rect.left) * scaleX;
      const y = (event.clientY - rect.top) * scaleY;

      if (x >= gridOffsetX && x < gridOffsetX + COLS * CELL &&
          y >= gridOffsetY && y < gridOffsetY + ROWS * CELL) {
        const col = Math.floor((x - gridOffsetX) / CELL);
        const row = Math.floor((y - gridOffsetY) / CELL);
        submitAction({ type: "interact", index: row * COLS + col });
      }
    }
  }

  root.addEventListener("click", handleClick);

  if (online) {
    room.onRoom((nextRoom) => { roomData = nextRoom; render(); });
    if (room.isHost) {
      state = {
        players: [
          { money: 100, selectedTool: "wheat" },
          { money: 100, selectedTool: "wheat" }
        ],
        grid: Array(COLS * ROWS).fill(null).map(() => ({ type: null, plantedAt: 0, state: "empty" }))
      };
      publish();
      room.onAction((action) => applyAction(action, 1));
    } else {
      room.onState((nextState) => { state = nextState; render(); });
    }
    updateHud();
  } else {
    startLevel(campaignLevel);
  }

  function gameLoop() {
    if (run && !run.over && !pausedAt && nowMs() >= run.endsAt) {
      finishRun(false);
    }
    render();
    const at = Date.now();
    if (at - lastHudAt >= 100) {
      lastHudAt = at;
      updateHud();
    }
    animationFrameId = requestAnimationFrame(gameLoop);
  }
  animationFrameId = requestAnimationFrame(gameLoop);

  return {
    destroy() {
      cancelAnimationFrame(animationFrameId);
      root.removeEventListener("click", handleClick);
    }
  };
}

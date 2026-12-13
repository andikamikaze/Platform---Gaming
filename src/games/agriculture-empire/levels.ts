/*
 * Agriculture Empire campaign: levels 1-100 are the handcrafted table from
 * Gaming/agriculture-empire.js; 101+ comes from the deterministic endless
 * generator. Legacy progress (agricultureEmpireCampaignV1) is intentionally
 * ignored: the rewrite stores progress in gamespace.v2.agriculture-empire.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import { generateEndlessLevel, type AgricultureLevel } from "./logic";

export const CAMPAIGN_LEVELS = 100;

/* Ported verbatim from Gaming/agriculture-empire.js LEVELS. */
const LEGACY_LEVELS: AgricultureLevel[] = [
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

function difficultyFor(index: number): number {
  return Math.max(1, Math.min(10, 1 + Math.floor((index - 1) / 10)));
}

export const agricultureCampaign: LevelCampaign<AgricultureLevel> = {
  gameId: "agriculture-empire",
  levels: staticLevels("agriculture-empire", LEGACY_LEVELS, { difficulty: difficultyFor }),
  generate(index) {
    return {
      id: `agriculture-empire-${index}`,
      index,
      difficulty: 10,
      data: generateEndlessLevel(index),
    };
  },
};

export function levelConfig(index: number): AgricultureLevel {
  return getLevel(agricultureCampaign, index).data;
}

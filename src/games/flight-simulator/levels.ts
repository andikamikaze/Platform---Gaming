/*
 * Campaign data for flight-simulator. Levels 1-100 are the handcrafted LEVELS
 * table from Gaming/flight-simulator.js (extracted verbatim); 101+ reuses the
 * legacy deterministic endless generator (seeded by level number, never
 * Math.random()).
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import { CAMPAIGN_TOTAL, type FlightLevelDef, MAX_LEVEL, createRandom, naturalTimeSec } from "./logic";

export const CAMPAIGN_LEVELS = CAMPAIGN_TOTAL;

/* Ported verbatim from Gaming/flight-simulator.js (LEVELS). */
export const LEVELS: readonly FlightLevelDef[] = [
  { id: 1, name: "Lepas Landas", target: { distance: 5000 }, timeLimitSec: 22, traffic: 0.7, speedMul: 0.95, mods: { bird: 0.3, gap: 240, wind: 0, gust: 0 }, note: "Dasar: belajar naik/turun dan menghindari awan." },
  { id: 2, name: "Awan Pertama", target: { distance: 5200 }, timeLimitSec: 23, traffic: 0.72, speedMul: 0.96, mods: { bird: 0.32, gap: 238, wind: 0, gust: 0 }, note: "Dasar: belajar naik/turun dan menghindari awan." },
  { id: 3, name: "Burung Pertama", target: { distance: 5400 }, timeLimitSec: 23, traffic: 0.73, speedMul: 0.96, mods: { bird: 0.38, gap: 236, wind: 0, gust: 0 }, note: "Dasar: belajar naik/turun dan menghindari awan." },
  { id: 4, name: "Celah Lebar", target: { distance: 5700 }, timeLimitSec: 24, traffic: 0.75, speedMul: 0.97, mods: { bird: 0.35, gap: 233, wind: 0, gust: 0 }, note: "Dasar: belajar naik/turun dan menghindari awan." },
  { id: 5, name: "Menanjak", target: { distance: 5900 }, timeLimitSec: 25, traffic: 0.77, speedMul: 0.97, mods: { bird: 0.37, gap: 231, wind: 0, gust: 0 }, note: "Dasar: belajar naik/turun dan menghindari awan." },
  { id: 6, name: "Angin Ringan", target: { distance: 6100 }, timeLimitSec: 25, traffic: 0.78, speedMul: 0.98, mods: { bird: 0.43, gap: 229, wind: 0, gust: 0 }, note: "Dasar: belajar naik/turun dan menghindari awan." },
  { id: 7, name: "Formasi Awan", target: { distance: 6300 }, timeLimitSec: 25, traffic: 0.8, speedMul: 0.98, mods: { bird: 0.4, gap: 227, wind: 0, gust: 0.04 }, note: "Dasar: belajar naik/turun dan menghindari awan." },
  { id: 8, name: "Burung Liar", target: { distance: 6600 }, timeLimitSec: 26, traffic: 0.82, speedMul: 0.99, mods: { bird: 0.42, gap: 224, wind: 0, gust: 0 }, note: "Dasar: belajar naik/turun dan menghindari awan." },
  { id: 9, name: "Kecepatan Naik", target: { distance: 6800 }, timeLimitSec: 27, traffic: 0.83, speedMul: 0.99, mods: { bird: 0.48, gap: 222, wind: 0, gust: 0 }, note: "Dasar: belajar naik/turun dan menghindari awan." },
  { id: 10, name: "Ujian Pertama", target: { distance: 7000 }, timeLimitSec: 27, traffic: 0.93, speedMul: 1, mods: { bird: 0.45, gap: 216, wind: 0, gust: 0 }, note: "Dasar: belajar naik/turun dan menghindari awan. Ujian seri." },
  { id: 11, name: "Pantai Berkabut", target: { distance: 7000 }, timeLimitSec: 26, traffic: 0.85, speedMul: 1, mods: { bird: 0.45, gap: 220, wind: 0.05, gust: 0 }, note: "Angin pesisir mulai mendorong pesawat." },
  { id: 12, name: "Angin Laut", target: { distance: 7200 }, timeLimitSec: 27, traffic: 0.87, speedMul: 1, mods: { bird: 0.51, gap: 218, wind: 0.06, gust: 0 }, note: "Angin pesisir mulai mendorong pesawat." },
  { id: 13, name: "Burung Camar", target: { distance: 7400 }, timeLimitSec: 27, traffic: 0.88, speedMul: 1.01, mods: { bird: 0.47, gap: 217, wind: 0.06, gust: 0.01 }, note: "Angin pesisir mulai mendorong pesawat." },
  { id: 14, name: "Celah Pesisir", target: { distance: 7700 }, timeLimitSec: 27, traffic: 0.9, speedMul: 1.01, mods: { bird: 0.48, gap: 215, wind: 0.07, gust: 0.05 }, note: "Angin pesisir mulai mendorong pesawat." },
  { id: 15, name: "Ombak Udara", target: { distance: 7900 }, timeLimitSec: 28, traffic: 0.92, speedMul: 1.01, mods: { bird: 0.54, gap: 213, wind: 0.07, gust: 0.01 }, note: "Angin pesisir mulai mendorong pesawat." },
  { id: 16, name: "Awan Kumulus", target: { distance: 8100 }, timeLimitSec: 28, traffic: 0.93, speedMul: 1.02, mods: { bird: 0.51, gap: 212, wind: 0.09, gust: 0.02 }, note: "Angin pesisir mulai mendorong pesawat." },
  { id: 17, name: "Terbang Rendah", target: { distance: 8300 }, timeLimitSec: 28, traffic: 0.95, speedMul: 1.02, mods: { bird: 0.52, gap: 210, wind: 0.08, gust: 0.02 }, note: "Angin pesisir mulai mendorong pesawat." },
  { id: 18, name: "Angin Berubah", target: { distance: 8600 }, timeLimitSec: 29, traffic: 0.97, speedMul: 1.02, mods: { bird: 0.58, gap: 208, wind: 0.09, gust: 0.02 }, note: "Angin pesisir mulai mendorong pesawat." },
  { id: 19, name: "Burung Elang", target: { distance: 8800 }, timeLimitSec: 29, traffic: 0.98, speedMul: 1.03, mods: { bird: 0.54, gap: 207, wind: 0.09, gust: 0.03 }, note: "Angin pesisir mulai mendorong pesawat." },
  { id: 20, name: "Bos Pesisir", target: { distance: 9000 }, timeLimitSec: 30, traffic: 1.08, speedMul: 1.03, mods: { bird: 0.55, gap: 201, wind: 0.11, gust: 0.03 }, note: "Angin pesisir mulai mendorong pesawat. Ujian seri." },
  { id: 21, name: "Kawanan Kecil", target: { distance: 9000 }, timeLimitSec: 29, traffic: 1, speedMul: 1.03, mods: { bird: 0.6, gap: 205, wind: -0.06, gust: 0.08 }, note: "Formasi burung rapat: jaga jarak vertikal." },
  { id: 22, name: "Kawanan Rapat", target: { distance: 9200 }, timeLimitSec: 29, traffic: 1.01, speedMul: 1.03, mods: { bird: 0.56, gap: 203, wind: -0.07, gust: 0.04 }, note: "Formasi burung rapat: jaga jarak vertikal." },
  { id: 23, name: "Awan Berlapis", target: { distance: 9400 }, timeLimitSec: 30, traffic: 1.03, speedMul: 1.03, mods: { bird: 0.57, gap: 202, wind: -0.07, gust: 0.04 }, note: "Formasi burung rapat: jaga jarak vertikal." },
  { id: 24, name: "Celah Menyempit", target: { distance: 9700 }, timeLimitSec: 30, traffic: 1.04, speedMul: 1.04, mods: { bird: 0.63, gap: 200, wind: -0.09, gust: 0.05 }, note: "Formasi burung rapat: jaga jarak vertikal." },
  { id: 25, name: "Burung Cepat", target: { distance: 9900 }, timeLimitSec: 30, traffic: 1.05, speedMul: 1.04, mods: { bird: 0.59, gap: 198, wind: -0.09, gust: 0.05 }, note: "Formasi burung rapat: jaga jarak vertikal." },
  { id: 26, name: "Angin Silang", target: { distance: 10100 }, timeLimitSec: 31, traffic: 1.07, speedMul: 1.04, mods: { bird: 0.61, gap: 197, wind: -0.09, gust: 0.05 }, note: "Formasi burung rapat: jaga jarak vertikal." },
  { id: 27, name: "Turbulensi Ringan", target: { distance: 10300 }, timeLimitSec: 31, traffic: 1.08, speedMul: 1.04, mods: { bird: 0.67, gap: 195, wind: -0.1, gust: 0.05 }, note: "Formasi burung rapat: jaga jarak vertikal." },
  { id: 28, name: "Formasi V", target: { distance: 10600 }, timeLimitSec: 31, traffic: 1.09, speedMul: 1.05, mods: { bird: 0.63, gap: 193, wind: -0.12, gust: 0.1 }, note: "Formasi burung rapat: jaga jarak vertikal." },
  { id: 29, name: "Kawanan Besar", target: { distance: 10800 }, timeLimitSec: 32, traffic: 1.11, speedMul: 1.05, mods: { bird: 0.64, gap: 192, wind: -0.11, gust: 0.06 }, note: "Formasi burung rapat: jaga jarak vertikal." },
  { id: 30, name: "Raja Kawanan", target: { distance: 11000 }, timeLimitSec: 32, traffic: 1.2, speedMul: 1.05, mods: { bird: 0.7, gap: 186, wind: -0.12, gust: 0.06 }, note: "Formasi burung rapat: jaga jarak vertikal. Ujian seri." },
  { id: 31, name: "Awan Tebal", target: { distance: 11000 }, timeLimitSec: 31, traffic: 1.12, speedMul: 1.05, mods: { bird: 0.5, gap: 190, wind: 0.1, gust: 0.06 }, note: "Awan tebal dan kecepatan gulir naik." },
  { id: 32, name: "Kabut Ringan", target: { distance: 11200 }, timeLimitSec: 31, traffic: 1.13, speedMul: 1.05, mods: { bird: 0.51, gap: 188, wind: 0.12, gust: 0.06 }, note: "Awan tebal dan kecepatan gulir naik." },
  { id: 33, name: "Hujan Awan", target: { distance: 11400 }, timeLimitSec: 32, traffic: 1.15, speedMul: 1.05, mods: { bird: 0.57, gap: 187, wind: 0.11, gust: 0.06 }, note: "Awan tebal dan kecepatan gulir naik." },
  { id: 34, name: "Dinding Awan", target: { distance: 11700 }, timeLimitSec: 32, traffic: 1.16, speedMul: 1.06, mods: { bird: 0.53, gap: 185, wind: 0.12, gust: 0.07 }, note: "Awan tebal dan kecepatan gulir naik." },
  { id: 35, name: "Celah Sempit", target: { distance: 11900 }, timeLimitSec: 32, traffic: 1.17, speedMul: 1.06, mods: { bird: 0.54, gap: 183, wind: 0.13, gust: 0.11 }, note: "Awan tebal dan kecepatan gulir naik." },
  { id: 36, name: "Angin Badai", target: { distance: 12100 }, timeLimitSec: 32, traffic: 1.19, speedMul: 1.06, mods: { bird: 0.61, gap: 182, wind: 0.14, gust: 0.07 }, note: "Awan tebal dan kecepatan gulir naik." },
  { id: 37, name: "Awan Berkejar", target: { distance: 12300 }, timeLimitSec: 33, traffic: 1.2, speedMul: 1.06, mods: { bird: 0.57, gap: 180, wind: 0.14, gust: 0.07 }, note: "Awan tebal dan kecepatan gulir naik." },
  { id: 38, name: "Turbulensi Sedang", target: { distance: 12600 }, timeLimitSec: 33, traffic: 1.21, speedMul: 1.07, mods: { bird: 0.58, gap: 178, wind: 0.15, gust: 0.08 }, note: "Awan tebal dan kecepatan gulir naik." },
  { id: 39, name: "Langit Kelabu", target: { distance: 12800 }, timeLimitSec: 33, traffic: 1.22, speedMul: 1.07, mods: { bird: 0.64, gap: 180, wind: 0.14, gust: 0.07 }, note: "Awan tebal dan kecepatan gulir naik." },
  { id: 40, name: "Mata Badai", target: { distance: 13000 }, timeLimitSec: 33, traffic: 1.29, speedMul: 1.07, mods: { bird: 0.6, gap: 180, wind: 0.14, gust: 0.07 }, note: "Awan tebal dan kecepatan gulir naik. Ujian seri." },
  { id: 41, name: "Lorong Udara", target: { distance: 13000 }, timeLimitSec: 32, traffic: 1.24, speedMul: 1.07, mods: { bird: 0.6, gap: 175, wind: -0.14, gust: 0.08 }, note: "Lorong sempit: presisi lebih penting dari kecepatan." },
  { id: 42, name: "Celah Tipis", target: { distance: 13200 }, timeLimitSec: 33, traffic: 1.26, speedMul: 1.07, mods: { bird: 0.66, gap: 173, wind: -0.15, gust: 0.12 }, note: "Lorong sempit: presisi lebih penting dari kecepatan." },
  { id: 43, name: "Jarum Langit", target: { distance: 13400 }, timeLimitSec: 33, traffic: 1.23, speedMul: 1.07, mods: { bird: 0.62, gap: 184, wind: -0.12, gust: 0.07 }, note: "Lorong sempit: presisi lebih penting dari kecepatan." },
  { id: 44, name: "Burung di Lorong", target: { distance: 13700 }, timeLimitSec: 33, traffic: 1.27, speedMul: 1.08, mods: { bird: 0.63, gap: 176, wind: -0.15, gust: 0.07 }, note: "Lorong sempit: presisi lebih penting dari kecepatan." },
  { id: 45, name: "Angin Terowongan", target: { distance: 13900 }, timeLimitSec: 33, traffic: 1.27, speedMul: 1.08, mods: { bird: 0.69, gap: 177, wind: -0.14, gust: 0.07 }, note: "Lorong sempit: presisi lebih penting dari kecepatan." },
  { id: 46, name: "Awan Menjepit", target: { distance: 14100 }, timeLimitSec: 34, traffic: 1.29, speedMul: 1.08, mods: { bird: 0.66, gap: 176, wind: -0.14, gust: 0.07 }, note: "Lorong sempit: presisi lebih penting dari kecepatan." },
  { id: 47, name: "Jalur Zigzag", target: { distance: 14300 }, timeLimitSec: 34, traffic: 1.29, speedMul: 1.08, mods: { bird: 0.67, gap: 177, wind: -0.14, gust: 0.07 }, note: "Lorong sempit: presisi lebih penting dari kecepatan." },
  { id: 48, name: "Celah Kritis", target: { distance: 14600 }, timeLimitSec: 34, traffic: 1.35, speedMul: 1.09, mods: { bird: 0.73, gap: 163, wind: -0.21, gust: 0.1 }, note: "Lorong sempit: presisi lebih penting dari kecepatan." },
  { id: 49, name: "Turbulensi Kuat", target: { distance: 14800 }, timeLimitSec: 34, traffic: 1.36, speedMul: 1.09, mods: { bird: 0.69, gap: 162, wind: -0.19, gust: 0.14 }, note: "Lorong sempit: presisi lebih penting dari kecepatan." },
  { id: 50, name: "Penjaga Jurang", target: { distance: 15000 }, timeLimitSec: 34, traffic: 1.46, speedMul: 1.09, mods: { bird: 0.7, gap: 156, wind: -0.2, gust: 0.1 }, note: "Lorong sempit: presisi lebih penting dari kecepatan. Ujian seri." },
  { id: 51, name: "Angin Berganti", target: { distance: 15000 }, timeLimitSec: 33, traffic: 1.38, speedMul: 1.09, mods: { bird: 0.6, gap: 160, wind: 0.2, gust: 0.1 }, note: "Angin silang berganti arah." },
  { id: 52, name: "Dorongan Barat", target: { distance: 15200 }, timeLimitSec: 34, traffic: 1.4, speedMul: 1.09, mods: { bird: 0.56, gap: 159, wind: 0.23, gust: 0.1 }, note: "Angin silang berganti arah." },
  { id: 53, name: "Dorongan Timur", target: { distance: 15300 }, timeLimitSec: 34, traffic: 1.41, speedMul: 1.09, mods: { bird: 0.57, gap: 157, wind: 0.21, gust: 0.1 }, note: "Angin silang berganti arah." },
  { id: 54, name: "Pusaran", target: { distance: 15500 }, timeLimitSec: 34, traffic: 1.43, speedMul: 1.1, mods: { bird: 0.63, gap: 156, wind: 0.22, gust: 0.11 }, note: "Angin silang berganti arah." },
  { id: 55, name: "Awan Berputar", target: { distance: 15700 }, timeLimitSec: 34, traffic: 1.44, speedMul: 1.1, mods: { bird: 0.59, gap: 155, wind: 0.23, gust: 0.11 }, note: "Angin silang berganti arah." },
  { id: 56, name: "Burung Melayang", target: { distance: 15800 }, timeLimitSec: 34, traffic: 1.46, speedMul: 1.1, mods: { bird: 0.61, gap: 153, wind: 0.25, gust: 0.15 }, note: "Angin silang berganti arah." },
  { id: 57, name: "Celah Miring", target: { distance: 16000 }, timeLimitSec: 34, traffic: 1.47, speedMul: 1.1, mods: { bird: 0.67, gap: 152, wind: 0.24, gust: 0.11 }, note: "Angin silang berganti arah." },
  { id: 58, name: "Angin Ganda", target: { distance: 16200 }, timeLimitSec: 34, traffic: 1.49, speedMul: 1.11, mods: { bird: 0.63, gap: 151, wind: 0.25, gust: 0.12 }, note: "Angin silang berganti arah." },
  { id: 59, name: "Turbulensi Bergelombang", target: { distance: 16300 }, timeLimitSec: 34, traffic: 1.5, speedMul: 1.11, mods: { bird: 0.64, gap: 149, wind: 0.25, gust: 0.12 }, note: "Angin silang berganti arah." },
  { id: 60, name: "Penguasa Angin", target: { distance: 16500 }, timeLimitSec: 34, traffic: 1.6, speedMul: 1.11, mods: { bird: 0.7, gap: 144, wind: 0.28, gust: 0.12 }, note: "Angin silang berganti arah. Ujian seri." },
  { id: 61, name: "Senja", target: { distance: 16500 }, timeLimitSec: 33, traffic: 1.52, speedMul: 1.11, mods: { bird: 0.65, gap: 148, wind: -0.22, gust: 0.12 }, note: "Misi malam yang lebih panjang dan melelahkan." },
  { id: 62, name: "Malam Pertama", target: { distance: 16700 }, timeLimitSec: 34, traffic: 1.54, speedMul: 1.11, mods: { bird: 0.66, gap: 147, wind: -0.23, gust: 0.12 }, note: "Misi malam yang lebih panjang dan melelahkan." },
  { id: 63, name: "Bintang Jatuh", target: { distance: 16800 }, timeLimitSec: 34, traffic: 1.55, speedMul: 1.11, mods: { bird: 0.72, gap: 146, wind: -0.23, gust: 0.16 }, note: "Misi malam yang lebih panjang dan melelahkan." },
  { id: 64, name: "Burung Malam", target: { distance: 17000 }, timeLimitSec: 34, traffic: 1.57, speedMul: 1.12, mods: { bird: 0.68, gap: 145, wind: -0.26, gust: 0.13 }, note: "Misi malam yang lebih panjang dan melelahkan." },
  { id: 65, name: "Awan Gelap", target: { distance: 17200 }, timeLimitSec: 34, traffic: 1.58, speedMul: 1.12, mods: { bird: 0.69, gap: 144, wind: -0.25, gust: 0.13 }, note: "Misi malam yang lebih panjang dan melelahkan." },
  { id: 66, name: "Angin Malam", target: { distance: 17300 }, timeLimitSec: 34, traffic: 1.6, speedMul: 1.12, mods: { bird: 0.76, gap: 142, wind: -0.25, gust: 0.13 }, note: "Misi malam yang lebih panjang dan melelahkan." },
  { id: 67, name: "Lorong Gelap", target: { distance: 17500 }, timeLimitSec: 34, traffic: 1.61, speedMul: 1.12, mods: { bird: 0.72, gap: 141, wind: -0.26, gust: 0.13 }, note: "Misi malam yang lebih panjang dan melelahkan." },
  { id: 68, name: "Kabut Malam", target: { distance: 17700 }, timeLimitSec: 34, traffic: 1.63, speedMul: 1.13, mods: { bird: 0.73, gap: 140, wind: -0.29, gust: 0.14 }, note: "Misi malam yang lebih panjang dan melelahkan." },
  { id: 69, name: "Kejar-kejaran", target: { distance: 17800 }, timeLimitSec: 34, traffic: 1.64, speedMul: 1.13, mods: { bird: 0.79, gap: 139, wind: -0.27, gust: 0.14 }, note: "Misi malam yang lebih panjang dan melelahkan." },
  { id: 70, name: "Bulan Merah", target: { distance: 18000 }, timeLimitSec: 34, traffic: 1.74, speedMul: 1.13, mods: { bird: 0.75, gap: 134, wind: -0.28, gust: 0.18 }, note: "Misi malam yang lebih panjang dan melelahkan. Ujian seri." },
  { id: 71, name: "Getaran", target: { distance: 18000 }, timeLimitSec: 33, traffic: 1.66, speedMul: 1.13, mods: { bird: 0.6, gap: 138, wind: 0.26, gust: 0.14 }, note: "Turbulensi: angin dan kepadatan digabung." },
  { id: 72, name: "Gelombang Udara", target: { distance: 18200 }, timeLimitSec: 33, traffic: 1.67, speedMul: 1.13, mods: { bird: 0.66, gap: 140, wind: 0.28, gust: 0.13 }, note: "Turbulensi: angin dan kepadatan digabung." },
  { id: 73, name: "Awan Berpilin", target: { distance: 18300 }, timeLimitSec: 33, traffic: 1.7, speedMul: 1.13, mods: { bird: 0.62, gap: 136, wind: 0.27, gust: 0.14 }, note: "Turbulensi: angin dan kepadatan digabung." },
  { id: 74, name: "Kawanan Silang", target: { distance: 18500 }, timeLimitSec: 33, traffic: 1.71, speedMul: 1.14, mods: { bird: 0.63, gap: 135, wind: 0.28, gust: 0.15 }, note: "Turbulensi: angin dan kepadatan digabung." },
  { id: 75, name: "Celah Bergetar", target: { distance: 18700 }, timeLimitSec: 33, traffic: 1.73, speedMul: 1.14, mods: { bird: 0.69, gap: 134, wind: 0.29, gust: 0.15 }, note: "Turbulensi: angin dan kepadatan digabung." },
  { id: 76, name: "Angin Tak Stabil", target: { distance: 18800 }, timeLimitSec: 34, traffic: 1.74, speedMul: 1.14, mods: { bird: 0.66, gap: 135, wind: 0.3, gust: 0.14 }, note: "Turbulensi: angin dan kepadatan digabung." },
  { id: 77, name: "Turbulensi Ekstrem", target: { distance: 19000 }, timeLimitSec: 34, traffic: 1.77, speedMul: 1.14, mods: { bird: 0.67, gap: 131, wind: 0.3, gust: 0.19 }, note: "Turbulensi: angin dan kepadatan digabung." },
  { id: 78, name: "Lorong Bergoyang", target: { distance: 19200 }, timeLimitSec: 34, traffic: 1.78, speedMul: 1.15, mods: { bird: 0.73, gap: 130, wind: 0.31, gust: 0.16 }, note: "Turbulensi: angin dan kepadatan digabung." },
  { id: 79, name: "Badai Gabungan", target: { distance: 19300 }, timeLimitSec: 34, traffic: 1.8, speedMul: 1.15, mods: { bird: 0.69, gap: 129, wind: 0.31, gust: 0.16 }, note: "Turbulensi: angin dan kepadatan digabung." },
  { id: 80, name: "Pusat Turbulensi", target: { distance: 19500 }, timeLimitSec: 34, traffic: 1.88, speedMul: 1.15, mods: { bird: 0.7, gap: 130, wind: 0.33, gust: 0.14 }, note: "Turbulensi: angin dan kepadatan digabung. Ujian seri." },
  { id: 81, name: "Langit Baja", target: { distance: 19500 }, timeLimitSec: 33, traffic: 1.82, speedMul: 1.15, mods: { bird: 0.75, gap: 128, wind: -0.3, gust: 0.16 }, note: "Langit baja: parameter mendekati batas." },
  { id: 82, name: "Formasi Baja", target: { distance: 19700 }, timeLimitSec: 33, traffic: 1.83, speedMul: 1.15, mods: { bird: 0.71, gap: 130, wind: -0.3, gust: 0.15 }, note: "Langit baja: parameter mendekati batas." },
  { id: 83, name: "Celah Baja", target: { distance: 19800 }, timeLimitSec: 33, traffic: 1.84, speedMul: 1.15, mods: { bird: 0.72, gap: 132, wind: -0.29, gust: 0.14 }, note: "Langit baja: parameter mendekati batas." },
  { id: 84, name: "Angin Baja", target: { distance: 20000 }, timeLimitSec: 33, traffic: 1.86, speedMul: 1.16, mods: { bird: 0.78, gap: 131, wind: -0.33, gust: 0.19 }, note: "Langit baja: parameter mendekati batas." },
  { id: 85, name: "Awan Baja", target: { distance: 20200 }, timeLimitSec: 33, traffic: 1.9, speedMul: 1.16, mods: { bird: 0.74, gap: 124, wind: -0.33, gust: 0.17 }, note: "Langit baja: parameter mendekati batas." },
  { id: 86, name: "Kawanan Baja", target: { distance: 20300 }, timeLimitSec: 33, traffic: 1.92, speedMul: 1.16, mods: { bird: 0.76, gap: 122, wind: -0.33, gust: 0.17 }, note: "Langit baja: parameter mendekati batas." },
  { id: 87, name: "Lorong Baja", target: { distance: 20500 }, timeLimitSec: 33, traffic: 1.93, speedMul: 1.16, mods: { bird: 0.82, gap: 124, wind: -0.33, gust: 0.16 }, note: "Langit baja: parameter mendekati batas." },
  { id: 88, name: "Turbulensi Baja", target: { distance: 20700 }, timeLimitSec: 33, traffic: 1.85, speedMul: 1.17, mods: { bird: 0.78, gap: 153, wind: -0.26, gust: 0.07 }, note: "Langit baja: parameter mendekati batas." },
  { id: 89, name: "Badai Baja", target: { distance: 20800 }, timeLimitSec: 33, traffic: 1.87, speedMul: 1.17, mods: { bird: 0.79, gap: 152, wind: -0.24, gust: 0.07 }, note: "Langit baja: parameter mendekati batas." },
  { id: 90, name: "Penjaga Langit", target: { distance: 21000 }, timeLimitSec: 33, traffic: 1.87, speedMul: 1.17, mods: { bird: 0.85, gap: 168, wind: -0.18, gust: 0.07 }, note: "Langit baja: parameter mendekati batas. Ujian seri." },
  { id: 91, name: "Legenda Dimulai", target: { distance: 21000 }, timeLimitSec: 32, traffic: 1.9, speedMul: 1.17, mods: { bird: 0.65, gap: 148, wind: 0.24, gust: 0.11 }, note: "Legenda langit: ujian akhir campaign." },
  { id: 92, name: "Sayap Emas", target: { distance: 21200 }, timeLimitSec: 32, traffic: 2, speedMul: 1.17, mods: { bird: 0.66, gap: 123, wind: 0.35, gust: 0.16 }, note: "Legenda langit: ujian akhir campaign." },
  { id: 93, name: "Angin Legenda", target: { distance: 21400 }, timeLimitSec: 32, traffic: 2.07, speedMul: 1.18, mods: { bird: 0.72, gap: 116, wind: 0.35, gust: 0.18 }, note: "Legenda langit: ujian akhir campaign." },
  { id: 94, name: "Celah Legenda", target: { distance: 21700 }, timeLimitSec: 32, traffic: 1.86, speedMul: 1.18, mods: { bird: 0.68, gap: 175, wind: 0.16, gust: 0.07 }, note: "Legenda langit: ujian akhir campaign." },
  { id: 95, name: "Kawanan Legenda", target: { distance: 21900 }, timeLimitSec: 33, traffic: 2.09, speedMul: 1.18, mods: { bird: 0.69, gap: 120, wind: 0.35, gust: 0.17 }, note: "Legenda langit: ujian akhir campaign." },
  { id: 96, name: "Badai Legenda", target: { distance: 22100 }, timeLimitSec: 32, traffic: 1.97, speedMul: 1.19, mods: { bird: 0.76, gap: 148, wind: 0.26, gust: 0.07 }, note: "Legenda langit: ujian akhir campaign." },
  { id: 97, name: "Lorong Terakhir", target: { distance: 22300 }, timeLimitSec: 33, traffic: 1.97, speedMul: 1.19, mods: { bird: 0.72, gap: 153, wind: 0.23, gust: 0.07 }, note: "Legenda langit: ujian akhir campaign." },
  { id: 98, name: "Langit Tanpa Batas", target: { distance: 22600 }, timeLimitSec: 33, traffic: 1.95, speedMul: 1.19, mods: { bird: 0.73, gap: 164, wind: 0.2, gust: 0.07 }, note: "Legenda langit: ujian akhir campaign." },
  { id: 99, name: "Hampir Sempurna", target: { distance: 22800 }, timeLimitSec: 33, traffic: 2.27, speedMul: 1.2, mods: { bird: 0.79, gap: 109, wind: 0.39, gust: 0.2 }, note: "Legenda langit: ujian akhir campaign." },
  { id: 100, name: "Raja Langit", target: { distance: 23000 }, timeLimitSec: 33, traffic: 2.28, speedMul: 1.2, mods: { bird: 0.75, gap: 119, wind: 0.35, gust: 0.15 }, note: "Legenda langit: ujian akhir campaign. Ujian seri." },
];

/* ---------------------- endless generator (101+) ------------------------- */

/**
 * Legacy generateEndlessLevel: deterministic per level number. Difficulty
 * rises then stabilises at a fair ceiling (validated with the reference bot).
 */
export function generateEndlessLevel(levelNum: number): FlightLevelDef {
  const n = Math.max(CAMPAIGN_TOTAL + 1, Math.floor(Number(levelNum) || CAMPAIGN_TOTAL + 1));
  const tier = n - CAMPAIGN_TOTAL;
  const rng = createRandom((n * 0x9e3779b1) >>> 0);
  const target = Math.min(18000, 16800 + tier * 100);
  const speedMul = Math.min(1.12, 1.08 + tier * 0.002);
  const traffic = Math.min(1.9, 1.4 + tier * 0.012);
  const gap = Math.max(132, 156 - tier * 0.5);
  const windMax = Math.min(0.25, 0.15 + tier * 0.004);
  const wind = Math.round((rng() * 2 - 1) * windMax * 100) / 100;
  const gust = tier > 4 ? Math.round(Math.min(0.12, 0.04 + tier * 0.002) * 100) / 100 : 0;
  const bird = Math.round((0.45 + rng() * 0.4) * 100) / 100;
  const natural = naturalTimeSec(target, speedMul);
  return {
    id: n,
    name: `Endless ${tier}`,
    endless: true,
    target: { distance: Math.round(target) },
    timeLimitSec: Math.ceil(natural * 1.45),
    traffic: Math.round(traffic * 100) / 100,
    speedMul: Math.round(speedMul * 100) / 100,
    mods: { bird, gap: Math.round(gap), wind, gust },
    note: "Endless sky: parameters rise slowly then stabilise at the ceiling.",
  };
}

/** Legacy getLevelDef: static 1-100, generated 101+, clamped to the campaign range. */
export function getLevelDef(levelNum: number): FlightLevelDef {
  const n = Math.max(1, Math.min(MAX_LEVEL, Math.floor(Number(levelNum) || 1)));
  if (n <= CAMPAIGN_TOTAL) {
    const def = LEVELS[n - 1];
    if (def) return def;
  }
  return generateEndlessLevel(n);
}

export function isEndless(index: number): boolean {
  return index > CAMPAIGN_LEVELS;
}

export function levelLabel(index: number): string {
  return index > CAMPAIGN_LEVELS ? `${index}+` : `${index}/${CAMPAIGN_LEVELS}`;
}

export const flightSimulatorCampaign: LevelCampaign<FlightLevelDef> = {
  gameId: "flight-simulator",
  levels: staticLevels("flight-simulator", LEVELS, {
    difficulty: (index) => Math.min(10, Math.ceil(index / 10)),
  }),
  generate(index) {
    return {
      id: `flight-simulator-${index}`,
      index,
      difficulty: 10,
      data: generateEndlessLevel(index),
    };
  },
};

export function levelConfig(index: number): FlightLevelDef {
  return getLevel(flightSimulatorCampaign, index).data;
}

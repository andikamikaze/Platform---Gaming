/*
 * Campaign data for car-driving-simulator. Levels 1-100 are the handcrafted
 * tuning table ported verbatim from Gaming/car-driving-simulator.js; 101+ is
 * the legacy deterministic endless generator (seeded by level number, never
 * Math.random()).
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import { CAMPAIGN_LEVELS, type CarDrivingLevel, type ModCode, clampLevel, referencePar } from "./logic";

export { CAMPAIGN_LEVELS };

/* Ported verbatim from Gaming/car-driving-simulator.js (100 handcrafted levels). */
const LEGACY_LEVELS: readonly CarDrivingLevel[] = [
  { id: 1, name: "Mulai Menyetir", targetScore: 40, timeLimitSec: 40, traffic: 1.15, speedMul: 0.8, mods: [], note: "Gas pelan: hindari mobil biru dan jaga lajur." },
  { id: 2, name: "Ganti Lajur", targetScore: 50, timeLimitSec: 40, traffic: 1.12, speedMul: 0.82, mods: [], note: "Latih pindah lajur kiri-kanan." },
  { id: 3, name: "Mobil Biru", targetScore: 60, timeLimitSec: 40, traffic: 1.1, speedMul: 0.84, mods: [], note: "Rintangan biru datang dari depan." },
  { id: 4, name: "Sisi Kanan", targetScore: 70, timeLimitSec: 41, traffic: 1.08, speedMul: 0.86, mods: [], note: "Biasakan bermain di sisi kanan jalan." },
  { id: 5, name: "Sisi Kiri", targetScore: 80, timeLimitSec: 41, traffic: 1.06, speedMul: 0.88, mods: [], note: "Sekarang giliran sisi kiri." },
  { id: 6, name: "Celah Kecil", targetScore: 90, timeLimitSec: 42, traffic: 1.04, speedMul: 0.9, mods: [], note: "Cari celah terkecil dengan tenang." },
  { id: 7, name: "Truk Pertama", targetScore: 100, timeLimitSec: 42, traffic: 1.02, speedMul: 0.92, mods: ["trucks"], note: "Truk lebih lebar: beri ruang ekstra." },
  { id: 8, name: "Malam Pertama", targetScore: 110, timeLimitSec: 43, traffic: 1, speedMul: 0.94, mods: ["night"], note: "Lampu jalan menyala, fokus ke rintangan." },
  { id: 9, name: "Jalan Menyempit", targetScore: 120, timeLimitSec: 43, traffic: 0.98, speedMul: 0.96, mods: ["narrow"], note: "Batas jalan lebih sempit - jangan mentok tepi." },
  { id: 10, name: "Gerbang Kota", targetScore: 130, timeLimitSec: 45, traffic: 0.96, speedMul: 0.98, mods: ["trucks"], note: "Gerbang level 10: truk dan arus kota." },
  { id: 11, name: "Arus Pagi", targetScore: 140, timeLimitSec: 45, traffic: 0.96, speedMul: 0.98, mods: [], note: "Arus pagi mulai padat." },
  { id: 12, name: "Klakson", targetScore: 150, timeLimitSec: 45, traffic: 0.94, speedMul: 1, mods: [], note: "Makin banyak mobil, makin cepat." },
  { id: 13, name: "Zebra Cross", targetScore: 160, timeLimitSec: 46, traffic: 0.94, speedMul: 1, mods: [], note: "Seperti menyeberang: lihat dua arah." },
  { id: 14, name: "Bus Kota", targetScore: 170, timeLimitSec: 46, traffic: 0.92, speedMul: 1.02, mods: ["trucks"], note: "Bus dan truk mengambil ruang lebih." },
  { id: 15, name: "Lampu Merah", targetScore: 180, timeLimitSec: 46, traffic: 0.92, speedMul: 1.02, mods: ["rush"], note: "Arus cepat: jangan berhenti di tengah." },
  { id: 16, name: "Jalur Cepat", targetScore: 190, timeLimitSec: 47, traffic: 0.9, speedMul: 1.04, mods: [], note: "Jalur cepat menuntut refleks." },
  { id: 17, name: "Malam Kota", targetScore: 200, timeLimitSec: 47, traffic: 0.9, speedMul: 1.04, mods: ["night"], note: "Kota malam: rintangan tetap biru." },
  { id: 18, name: "Gang Sempit", targetScore: 210, timeLimitSec: 48, traffic: 0.88, speedMul: 1.06, mods: ["narrow"], note: "Gang sempit: presisi lebih penting." },
  { id: 19, name: "Hujan Ringan", targetScore: 220, timeLimitSec: 48, traffic: 0.88, speedMul: 1.06, mods: ["weave"], note: "Angin samping membuat rintangan bergeser." },
  { id: 20, name: "Kota Pertama", targetScore: 240, timeLimitSec: 50, traffic: 0.86, speedMul: 1.08, mods: ["trucks", "rush"], note: "Tamat kota pertama: truk + arus cepat." },
  { id: 21, name: "Masuk Tol", targetScore: 250, timeLimitSec: 50, traffic: 0.86, speedMul: 1.08, mods: [], note: "Masuk tol: kecepatan naik." },
  { id: 22, name: "Lajur Cepat", targetScore: 260, timeLimitSec: 50, traffic: 0.84, speedMul: 1.1, mods: [], note: "Lajur cepat, jangan ragu." },
  { id: 23, name: "Truk Kontainer", targetScore: 270, timeLimitSec: 51, traffic: 0.84, speedMul: 1.1, mods: ["trucks"], note: "Kontainer panjang: lewati dengan sabar." },
  { id: 24, name: "Tol Malam", targetScore: 280, timeLimitSec: 51, traffic: 0.84, speedMul: 1.1, mods: ["night"], note: "Tol malam: garis jalan jadi patokan." },
  { id: 25, name: "Arus Deras", targetScore: 290, timeLimitSec: 51, traffic: 0.82, speedMul: 1.12, mods: ["rush"], note: "Arus deras: ritme spawn makin cepat." },
  { id: 26, name: "Jembatan Panjang", targetScore: 300, timeLimitSec: 52, traffic: 0.82, speedMul: 1.12, mods: [], note: "Jembatan panjang tanpa tepi aman." },
  { id: 27, name: "Sempit Lagi", targetScore: 310, timeLimitSec: 52, traffic: 0.82, speedMul: 1.12, mods: ["narrow"], note: "Batas jalan menyempit di jembatan." },
  { id: 28, name: "Angin Samping", targetScore: 320, timeLimitSec: 52, traffic: 0.82, speedMul: 1.12, mods: ["weave"], note: "Angin samping: rintangan bergeser pelan." },
  { id: 29, name: "Kecepatan Tinggi", targetScore: 330, timeLimitSec: 53, traffic: 0.82, speedMul: 1.14, mods: ["fast"], note: "Akselerasi ekstra setelah tiap rintangan." },
  { id: 30, name: "Tol Pertama", targetScore: 350, timeLimitSec: 54, traffic: 0.8, speedMul: 1.14, mods: ["rush", "fast"], note: "Tamat tol pertama: arus cepat + akselerasi." },
  { id: 31, name: "Lereng Awal", targetScore: 360, timeLimitSec: 54, traffic: 0.82, speedMul: 1.14, mods: [], note: "Mulai menanjak: jaga kendali." },
  { id: 32, name: "Tikungan", targetScore: 370, timeLimitSec: 54, traffic: 0.82, speedMul: 1.14, mods: [], note: "Tikungan buta, jangan panik." },
  { id: 33, name: "Truk Gunung", targetScore: 380, timeLimitSec: 55, traffic: 0.82, speedMul: 1.14, mods: ["trucks"], note: "Truk gunung lebih lebar." },
  { id: 34, name: "Kabut", targetScore: 390, timeLimitSec: 55, traffic: 0.82, speedMul: 1.14, mods: ["night"], note: "Kabut tipis: andalkan HUD dan garis jalan." },
  { id: 35, name: "Jalur Sempit", targetScore: 400, timeLimitSec: 55, traffic: 0.8, speedMul: 1.16, mods: ["narrow"], note: "Jalur pegunungan sempit." },
  { id: 36, name: "Batu Jatuh", targetScore: 410, timeLimitSec: 55, traffic: 0.8, speedMul: 1.16, mods: ["weave"], note: "Rintangan bergeser seperti batu jatuh." },
  { id: 37, name: "Turunan Curam", targetScore: 420, timeLimitSec: 56, traffic: 0.8, speedMul: 1.16, mods: ["fast"], note: "Turunan membuat ritme makin cepat." },
  { id: 38, name: "Arus Gunung", targetScore: 430, timeLimitSec: 56, traffic: 0.8, speedMul: 1.16, mods: ["rush"], note: "Arus pegunungan tidak pernah berhenti." },
  { id: 39, name: "Jembatan Gantung", targetScore: 440, timeLimitSec: 56, traffic: 0.8, speedMul: 1.16, mods: ["narrow", "weave"], note: "Jembatan sempit dan bergoyang." },
  { id: 40, name: "Puncak Pertama", targetScore: 450, timeLimitSec: 57, traffic: 0.78, speedMul: 1.18, mods: ["trucks", "rush"], note: "Puncak pertama: truk + arus cepat." },
  { id: 41, name: "Setengah Jalan", targetScore: 460, timeLimitSec: 57, traffic: 0.8, speedMul: 1.18, mods: [], note: "Setengah perjalanan kampanye." },
  { id: 42, name: "Kota Kecil", targetScore: 470, timeLimitSec: 57, traffic: 0.8, speedMul: 1.18, mods: [], note: "Kota kecil dengan ritme stabil." },
  { id: 43, name: "Pasar Malam", targetScore: 480, timeLimitSec: 58, traffic: 0.8, speedMul: 1.18, mods: ["night"], note: "Pasar malam: ramai dan gelap." },
  { id: 44, name: "Truk Pasar", targetScore: 490, timeLimitSec: 58, traffic: 0.8, speedMul: 1.18, mods: ["trucks"], note: "Truk pasar menghalangi lajur." },
  { id: 45, name: "Jalan Licin", targetScore: 500, timeLimitSec: 58, traffic: 0.78, speedMul: 1.2, mods: ["weave"], note: "Licin: rintangan bergeser." },
  { id: 46, name: "Lampu Kuning", targetScore: 510, timeLimitSec: 58, traffic: 0.78, speedMul: 1.2, mods: ["rush"], note: "Lampu kuning: percepat atau tunggu celah." },
  { id: 47, name: "Gang Pasar", targetScore: 520, timeLimitSec: 59, traffic: 0.78, speedMul: 1.2, mods: ["narrow"], note: "Gang pasar sempit." },
  { id: 48, name: "Kejar Setoran", targetScore: 530, timeLimitSec: 59, traffic: 0.78, speedMul: 1.2, mods: ["fast"], note: "Kejar setoran: akselerasi ekstra." },
  { id: 49, name: "Malam Panjang", targetScore: 540, timeLimitSec: 59, traffic: 0.78, speedMul: 1.2, mods: ["night", "rush"], note: "Malam panjang dengan arus cepat." },
  { id: 50, name: "Setengah Abad", targetScore: 550, timeLimitSec: 60, traffic: 0.76, speedMul: 1.22, mods: ["rush", "fast"], note: "Level 50: setengah abad kampanye." },
  { id: 51, name: "Hujan Deras", targetScore: 560, timeLimitSec: 60, traffic: 0.78, speedMul: 1.22, mods: ["weave"], note: "Hujan deras: rintangan bergeser." },
  { id: 52, name: "Kilat", targetScore: 570, timeLimitSec: 60, traffic: 0.78, speedMul: 1.22, mods: ["fast"], note: "Kilat: ritme makin cepat." },
  { id: 53, name: "Banjir Jalan", targetScore: 580, timeLimitSec: 60, traffic: 0.78, speedMul: 1.22, mods: ["narrow"], note: "Banjir mempersempit jalan." },
  { id: 54, name: "Truk Air", targetScore: 590, timeLimitSec: 61, traffic: 0.78, speedMul: 1.22, mods: ["trucks"], note: "Truk air berbadan lebar." },
  { id: 55, name: "Malam Hujan", targetScore: 600, timeLimitSec: 61, traffic: 0.76, speedMul: 1.24, mods: ["night"], note: "Malam hujan: fokus ke garis jalan." },
  { id: 56, name: "Arus Banjir", targetScore: 610, timeLimitSec: 61, traffic: 0.76, speedMul: 1.24, mods: ["rush"], note: "Arus banjir makin deras." },
  { id: 57, name: "Jalan Berlubang", targetScore: 620, timeLimitSec: 61, traffic: 0.76, speedMul: 1.24, mods: ["weave", "fast"], note: "Lubang dan akselerasi sekaligus." },
  { id: 58, name: "Jembatan Basah", targetScore: 630, timeLimitSec: 62, traffic: 0.76, speedMul: 1.24, mods: ["narrow", "weave"], note: "Jembatan basah: sempit dan bergeser." },
  { id: 59, name: "Badai Kecil", targetScore: 640, timeLimitSec: 62, traffic: 0.76, speedMul: 1.24, mods: ["rush", "trucks"], note: "Badai kecil: truk di arus cepat." },
  { id: 60, name: "Enam Puluh", targetScore: 650, timeLimitSec: 63, traffic: 0.74, speedMul: 1.26, mods: ["rush", "fast"], note: "Level 60: tekanan terus naik." },
  { id: 61, name: "Malam Kelam", targetScore: 660, timeLimitSec: 63, traffic: 0.76, speedMul: 1.26, mods: ["night"], note: "Malam kelam tanpa lampu jalan." },
  { id: 62, name: "Lampu Sorot", targetScore: 670, timeLimitSec: 63, traffic: 0.76, speedMul: 1.26, mods: ["night", "fast"], note: "Sorot lampu, kecepatan naik." },
  { id: 63, name: "Truk Malam", targetScore: 680, timeLimitSec: 63, traffic: 0.76, speedMul: 1.26, mods: ["trucks"], note: "Truk malam lebih sering muncul." },
  { id: 64, name: "Tikungan Buta", targetScore: 690, timeLimitSec: 64, traffic: 0.76, speedMul: 1.26, mods: ["narrow"], note: "Tikungan buta dan sempit." },
  { id: 65, name: "Arus Malam", targetScore: 700, timeLimitSec: 64, traffic: 0.74, speedMul: 1.28, mods: ["rush"], note: "Arus malam tidak tidur." },
  { id: 66, name: "Kabut Tebal", targetScore: 710, timeLimitSec: 64, traffic: 0.74, speedMul: 1.28, mods: ["night", "weave"], note: "Kabut tebal: rintangan bergeser samar." },
  { id: 67, name: "Jalan Sunyi", targetScore: 720, timeLimitSec: 64, traffic: 0.74, speedMul: 1.28, mods: ["weave"], note: "Jalan sunyi tapi angin kencang." },
  { id: 68, name: "Kecepatan Malam", targetScore: 730, timeLimitSec: 65, traffic: 0.74, speedMul: 1.28, mods: ["fast"], note: "Kecepatan malam terus meningkat." },
  { id: 69, name: "Jembatan Malam", targetScore: 740, timeLimitSec: 65, traffic: 0.74, speedMul: 1.28, mods: ["narrow", "night"], note: "Jembatan malam yang sempit." },
  { id: 70, name: "Tujuh Puluh", targetScore: 750, timeLimitSec: 66, traffic: 0.72, speedMul: 1.3, mods: ["rush", "fast"], note: "Level 70: tinggal tiga puluh." },
  { id: 71, name: "Gurun Panas", targetScore: 760, timeLimitSec: 66, traffic: 0.74, speedMul: 1.3, mods: [], note: "Gurun panas: jalan lurus panjang." },
  { id: 72, name: "Debu", targetScore: 770, timeLimitSec: 66, traffic: 0.74, speedMul: 1.3, mods: ["weave"], note: "Debu membuat rintangan bergeser." },
  { id: 73, name: "Truk Gurun", targetScore: 780, timeLimitSec: 66, traffic: 0.74, speedMul: 1.3, mods: ["trucks"], note: "Truk gurun lebih lebar." },
  { id: 74, name: "Mirage", targetScore: 790, timeLimitSec: 67, traffic: 0.74, speedMul: 1.3, mods: ["night"], note: "Mirage: jalan tampak gelap." },
  { id: 75, name: "Jalan Panas", targetScore: 800, timeLimitSec: 67, traffic: 0.72, speedMul: 1.32, mods: ["fast"], note: "Aspal panas, akselerasi cepat." },
  { id: 76, name: "Badai Debu", targetScore: 810, timeLimitSec: 67, traffic: 0.72, speedMul: 1.32, mods: ["weave", "rush"], note: "Badai debu: bergeser dan cepat." },
  { id: 77, name: "Lereng Pasir", targetScore: 820, timeLimitSec: 67, traffic: 0.72, speedMul: 1.32, mods: ["narrow"], note: "Lereng pasir menyempit." },
  { id: 78, name: "Kecepatan Gurun", targetScore: 830, timeLimitSec: 68, traffic: 0.72, speedMul: 1.32, mods: ["rush"], note: "Kecepatan gurun penuh tekanan." },
  { id: 79, name: "Oasis", targetScore: 840, timeLimitSec: 68, traffic: 0.72, speedMul: 1.32, mods: ["trucks", "night"], note: "Oasis: truk di bawah cahaya bulan." },
  { id: 80, name: "Delapan Puluh", targetScore: 850, timeLimitSec: 69, traffic: 0.7, speedMul: 1.34, mods: ["rush", "fast"], note: "Level 80: dua puluh level terakhir." },
  { id: 81, name: "Awan Hitam", targetScore: 860, timeLimitSec: 69, traffic: 0.72, speedMul: 1.34, mods: ["night"], note: "Awan hitam menutup jalan." },
  { id: 82, name: "Hujan Badai", targetScore: 870, timeLimitSec: 69, traffic: 0.72, speedMul: 1.34, mods: ["weave"], note: "Hujan badai: rintangan bergeser." },
  { id: 83, name: "Angin Kencang", targetScore: 880, timeLimitSec: 69, traffic: 0.72, speedMul: 1.34, mods: ["fast"], note: "Angin kencang, ritme cepat." },
  { id: 84, name: "Jalan Sempit", targetScore: 890, timeLimitSec: 70, traffic: 0.72, speedMul: 1.34, mods: ["narrow"], note: "Jalan sangat sempit." },
  { id: 85, name: "Arus Badai", targetScore: 900, timeLimitSec: 70, traffic: 0.7, speedMul: 1.36, mods: ["rush"], note: "Arus badai tanpa henti." },
  { id: 86, name: "Truk Badai", targetScore: 910, timeLimitSec: 70, traffic: 0.7, speedMul: 1.36, mods: ["trucks"], note: "Truk badai berjajar." },
  { id: 87, name: "Malam Badai", targetScore: 920, timeLimitSec: 70, traffic: 0.7, speedMul: 1.36, mods: ["night", "weave"], note: "Malam badai: gelap dan bergeser." },
  { id: 88, name: "Kilat Cepat", targetScore: 930, timeLimitSec: 71, traffic: 0.7, speedMul: 1.36, mods: ["fast", "rush"], note: "Kilat cepat: dua tekanan sekaligus." },
  { id: 89, name: "Gerbang Badai", targetScore: 940, timeLimitSec: 71, traffic: 0.7, speedMul: 1.36, mods: ["narrow", "trucks"], note: "Gerbang badai: sempit dan lebar." },
  { id: 90, name: "Sembilan Puluh", targetScore: 950, timeLimitSec: 72, traffic: 0.68, speedMul: 1.38, mods: ["rush", "fast"], note: "Level 90: sepuluh level terakhir." },
  { id: 91, name: "Legenda Awal", targetScore: 960, timeLimitSec: 72, traffic: 0.7, speedMul: 1.38, mods: ["night"], note: "Legenda dimulai malam ini." },
  { id: 92, name: "Jalan Terakhir", targetScore: 970, timeLimitSec: 72, traffic: 0.7, speedMul: 1.38, mods: ["weave", "trucks"], note: "Jalan terakhir: bergeser dan lebar." },
  { id: 93, name: "Kecepatan Akhir", targetScore: 980, timeLimitSec: 72, traffic: 0.7, speedMul: 1.38, mods: ["fast"], note: "Kecepatan akhir tanpa kompromi." },
  { id: 94, name: "Malam Terakhir", targetScore: 990, timeLimitSec: 73, traffic: 0.7, speedMul: 1.38, mods: ["night", "rush"], note: "Malam terakhir dengan arus cepat." },
  { id: 95, name: "Sempit Terakhir", targetScore: 1000, timeLimitSec: 73, traffic: 0.68, speedMul: 1.4, mods: ["narrow"], note: "Sempit terakhir: presisi penuh." },
  { id: 96, name: "Truk Terakhir", targetScore: 1010, timeLimitSec: 73, traffic: 0.68, speedMul: 1.4, mods: ["trucks", "fast"], note: "Truk terakhir: lebar dan cepat." },
  { id: 97, name: "Arus Terakhir", targetScore: 1020, timeLimitSec: 74, traffic: 0.68, speedMul: 1.4, mods: ["rush", "weave"], note: "Arus terakhir: cepat dan bergeser." },
  { id: 98, name: "Badai Terakhir", targetScore: 1030, timeLimitSec: 74, traffic: 0.68, speedMul: 1.4, mods: ["night", "rush", "trucks"], note: "Badai terakhir: tiga modifier." },
  { id: 99, name: "Sembilan Sembilan", targetScore: 1040, timeLimitSec: 75, traffic: 0.68, speedMul: 1.4, mods: ["rush", "fast", "narrow"], note: "Hampir legenda: tiga modifier." },
  { id: 100, name: "Jalan Legenda", targetScore: 1100, timeLimitSec: 78, traffic: 0.66, speedMul: 1.42, mods: ["rush", "fast", "trucks"], note: "Level 100: menang untuk membuka Endless 101." },
];

interface EndlessTheme {
  mods: ModCode[];
  traffic: number;
  speedMul: number;
}

/* 101+ stays endless: the theme repeats, pressure rises slowly and is capped. */
const ENDLESS_THEMES: readonly EndlessTheme[] = [
  { mods: ["rush"], traffic: 0.7, speedMul: 1.4 },
  { mods: ["trucks", "night"], traffic: 0.72, speedMul: 1.38 },
  { mods: ["weave", "rush"], traffic: 0.69, speedMul: 1.42 },
  { mods: ["narrow", "fast"], traffic: 0.71, speedMul: 1.44 },
  { mods: ["rush", "fast", "trucks"], traffic: 0.68, speedMul: 1.46 },
];

const DEFAULT_THEME: EndlessTheme = { mods: ["rush"], traffic: 0.7, speedMul: 1.4 };

/** Legacy endless level for 101+ (deterministic from the level number). */
export function generateEndlessLevel(levelNum: number): CarDrivingLevel {
  const num = clampLevel(levelNum);
  const k = Math.max(1, num - CAMPAIGN_LEVELS);
  const tier = Math.floor((k - 1) / 10);
  const theme = ENDLESS_THEMES[(k - 1) % ENDLESS_THEMES.length] ?? DEFAULT_THEME;
  const level: CarDrivingLevel = {
    id: num,
    name: `Endless ${k} - Tier ${tier + 1}`,
    targetScore: 0,
    /* Time stays at 66s: endless pressure comes from speed, traffic and mods,
       never from an unfairly shrinking clock. */
    timeLimitSec: 66,
    traffic: Math.max(0.62, theme.traffic - tier * 0.001),
    speedMul: Math.min(1.72, theme.speedMul + tier * 0.004),
    mods: [...theme.mods],
    note: "Endless generator - deterministic from the level number.",
    endless: true,
  };
  /* Never dip below level 100's target: the 100 -> 101 transition feels up. */
  level.targetScore = Math.max(
    LEGACY_LEVELS[CAMPAIGN_LEVELS - 1]?.targetScore ?? 0,
    Math.floor((referencePar(level) * 0.66) / 10) * 10,
  );
  return level;
}

export const carDrivingCampaign: LevelCampaign<CarDrivingLevel> = {
  gameId: "car-driving-simulator",
  levels: staticLevels("car-driving-simulator", LEGACY_LEVELS, {
    difficulty: (index) => Math.min(10, 1 + Math.floor((index - 1) / 10)),
  }),
  generate(index) {
    return {
      id: `car-driving-simulator-${index}`,
      index,
      difficulty: 10,
      data: generateEndlessLevel(index),
    };
  },
};

export function levelConfig(index: number): CarDrivingLevel {
  return getLevel(carDrivingCampaign, clampLevel(index)).data;
}

/** "Lv 12/100" for the campaign, "Endless 3" past level 100. */
export function levelLabel(levelNum: number): string {
  const num = clampLevel(levelNum);
  return num <= CAMPAIGN_LEVELS ? `Lv ${num}/${CAMPAIGN_LEVELS}` : `Endless ${num - CAMPAIGN_LEVELS}`;
}

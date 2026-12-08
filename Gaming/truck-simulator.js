/*
 * Truck Simulator - campaign 100 level handcrafted + endless 101+.
 * Solo vs bot memakai campaign; mode online tetap memakai race klasik.
 * Progress campaign disimpan di truckSimulatorCampaignV1 (schema version 1).
 */

import { createGameShell } from "../JS/game-ui.js";

export const META = {
  id: "truck-simulator",
  name: "Truck Simulator",
  category: "arcade",
  catLabel: "Arcade",
  desc: "Mengendarai truk dan mengirim kargo ke tujuan. Gunakan tombol panah atau WASD untuk mengemudi.",
  bg: ["#1e293b", "#0f172a"],
  bestKey: "truckSimulatorBest",
};

/* =============================================================
   CAMPAIGN DATA - 100 level handcrafted, static di file ini
============================================================= */
const CAMPAIGN_TOTAL = 100;
const CAMPAIGN_KEY = "truckSimulatorCampaignV1";
const CAMPAIGN_SCHEMA = 1;
const LEGACY_PROGRESS_KEYS = ["truckSimulatorBest", "truck-simulator-best", "truckSimulatorProgress", "truckSimulatorLevel"];
const clampLevel = (v) => { const n = Math.floor(Number(v) || 1); return n < 1 ? 1 : n > 9999 ? 9999 : n; };
const CAMPAIGN_START = { x: 80, y: 80, angle: 0 };
const CLASSIC_START = { x: 480, y: 270, angle: -Math.PI / 2 };

/* J(cargoX, cargoY, dropX, dropY) = satu pengiriman. T(x, y, w, h) = traffic statis. */
const J = (cx, cy, dx, dy) => ({ cargo: { x: cx, y: cy }, drop: { x: dx, y: dy } });
const T = (x, y, w = 90, h = 30) => ({ x, y, w, h });
const L = (name, timeLimitSec, jobs, traffic = [], speedMul = 1, note = "", mods = null) => ({
  name,
  target: { deliveries: jobs.length },
  timeLimitSec,
  jobs,
  traffic,
  speedMul,
  mods: mods || { turn: 1 },
  note,
});

const LEVELS = [
  /* Tier 1 - 1-10 - Pengiriman pertama (1 kargo, tanpa traffic) */
  L("Pengiriman Pertama", 21, [J(200, 400, 760, 140)], [], 1, "Rute lurus pertama: ambil kargo lalu antar ke zona tujuan."),
  L("Seberang Kota", 26, [J(760, 400, 200, 140)], [], 1, "Balik arah: tujuan ada di seberang kota."),
  L("Zigzag Halus", 20, [J(160, 270, 800, 270)], [], 1, "Jalan tengah: jaga kecepatan saat menyeberang."),
  L("Naik Turun", 20, [J(480, 440, 480, 100)], [], 1, "Dari bawah ke atas: rem sebelum zona tujuan."),
  L("Diagonal", 19, [J(180, 120, 780, 420)], [], 1, "Diagonal penuh: truk punya inersia, mulai belok lebih awal."),
  L("Pusat ke Tepi", 20, [J(480, 270, 120, 120)], [], 1, "Mulai dari tengah, keluar ke sudut barat laut."),
  L("Tepi ke Pusat", 24, [J(840, 420, 480, 270)], [], 1, "Dari sudut tenggara kembali ke tengah."),
  L("Balik Arah", 27, [J(820, 100, 140, 440)], [], 1, "Lintas penuh diagonal: jangan menabrak batas arena."),
  L("Dua Sudut", 23, [J(120, 420, 840, 120)], [], 1, "Sudut barat daya ke timur laut."),
  L("Lingkar Luar", 20, [J(120, 120, 840, 440)], [], 1, "Rute terpanjang tier pertama."),

  /* Tier 2 - 11-20 - Gudang kecil (1-2 kargo, traffic ringan) */
  L("Gudang Kecil", 20, [J(180, 400, 780, 140)], [T(450, 260, 140, 32)], 1, "Trailer pertama: lewati di sisi atas atau bawah."),
  L("Dua Kiriman", 33, [J(160, 120, 800, 420), J(800, 120, 160, 420)], [], 1, "Dua pengiriman: selesaikan berurutan tanpa reset posisi."),
  L("Jalur Sempit", 20, [J(120, 270, 840, 270)], [T(320, 180, 28, 180), T(600, 180, 28, 180)], 1, "Dua pembatas vertikal: cari celah di tengah."),
  L("Parkiran", 20, [J(200, 440, 760, 100)], [T(400, 180, 120, 30), T(400, 330, 120, 30)], 1, "Parkiran bertingkat: zigzag di antara trailer."),
  L("Belokan Tajam", 30, [J(140, 140, 820, 140), J(820, 400, 140, 400)], [], 1, "Dua jalur horizontal: belok 180 derajat di ujung."),
  L("Kargo Ganda", 29, [J(480, 440, 160, 270), J(160, 270, 800, 270)], [], 1, "Kargo kedua menunggu di titik antar pertama."),
  L("Pit Stop", 19, [J(120, 120, 840, 420)], [T(480, 240, 160, 30)], 1, "Satu trailer panjang menghalangi jalur diagonal."),
  L("Kontainer", 29, [J(180, 120, 780, 420), J(780, 420, 180, 120)], [], 1, "Pergi pulang: rute yang sama dua arah."),
  L("Lintas Tengah", 19, [J(100, 270, 860, 270)], [T(300, 120, 28, 120), T(300, 300, 28, 120), T(600, 120, 28, 120), T(600, 300, 28, 120)], 1, "Empat pembatas: pilih celah atas atau bawah."),
  L("Dermaga", 30, [J(140, 440, 480, 120), J(820, 440, 480, 420)], [], 1, "Dua dermaga: satu ke utara, satu ke selatan."),

  /* Tier 3 - 21-30 - Kota tua (2 kargo, traffic sedang) */
  L("Kota Tua", 28, [J(160, 160, 800, 160), J(800, 380, 160, 380)], [T(480, 220, 120, 30)], 1, "Dua lorong kota dengan satu trailer di tengah."),
  L("Pelabuhan", 30, [J(140, 270, 820, 120), J(820, 120, 140, 420)], [T(400, 40, 30, 160), T(620, 340, 30, 160)], 1, "Kontainer pelabuhan: jaga jarak dari dinding."),
  L("Pasar Pagi", 30, [J(200, 440, 760, 440), J(760, 440, 200, 100)], [T(480, 200, 30, 140), T(480, 380, 30, 120)], 1, "Pasar sempit: dua gerbang vertikal."),
  L("Jembatan", 32, [J(100, 120, 860, 120), J(860, 420, 100, 420)], [T(460, 60, 30, 180), T(460, 300, 30, 180)], 1, "Jembatan sempit di kedua sisi."),
  L("Rel Kereta", 35, [J(480, 460, 120, 100), J(840, 100, 480, 460)], [T(300, 240, 160, 30), T(620, 240, 160, 30)], 1, "Perlintasan: dua trailer horizontal."),
  L("Kontainer Merah", 32, [J(120, 400, 840, 400), J(840, 120, 120, 120)], [T(400, 180, 140, 30), T(400, 330, 140, 30)], 1, "Kontainer merah: rute pulang pergi."),
  L("Simpang Empat", 31, [J(480, 100, 480, 440), J(120, 270, 840, 270)], [T(280, 180, 120, 30), T(560, 330, 120, 30), T(380, 60, 30, 120)], 1, "Simpang empat: dua arah berbeda."),
  L("Tanjakan", 36, [J(100, 440, 860, 100), J(860, 440, 100, 100)], [T(440, 180, 120, 30), T(440, 330, 120, 30)], 1, "Tanjakan diagonal naik turun."),
  L("Gudang Belakang", 28, [J(160, 100, 160, 440), J(800, 100, 800, 440)], [T(340, 200, 120, 30), T(500, 300, 140, 30)], 1, "Dua jalur gudang vertikal."),
  L("Rute Berliku", 29, [J(120, 120, 840, 270), J(840, 270, 120, 420)], [T(300, 60, 30, 160), T(300, 320, 30, 160), T(600, 160, 30, 160)], 1, "Berliku di antara tiga dinding."),

  /* Tier 4 - 31-40 - Depo (2-3 kargo, traffic padat) */
  L("Tiga Titik", 39, [J(120, 120, 840, 120), J(840, 420, 120, 420), J(480, 440, 480, 100)], [T(400, 240, 160, 30)], 1, "Tiga pengiriman: segitiga penuh."),
  L("Lingkaran Kargo", 37, [J(160, 140, 800, 140), J(800, 400, 160, 400), J(480, 440, 480, 100)], [], 1, "Mengelilingi arena sebelum kembali ke tengah."),
  L("Gudang Pusat", 30, [J(120, 270, 480, 100), J(480, 100, 840, 270), J(840, 270, 480, 440)], [T(300, 200, 30, 140), T(660, 200, 30, 140)], 1, "Gudang pusat: tiga titik di sekitar tengah."),
  L("Jalur Ganda", 42, [J(140, 440, 820, 440), J(820, 100, 140, 100), J(140, 270, 820, 270)], [T(420, 180, 120, 30), T(420, 330, 120, 30)], 1, "Tiga jalur horizontal bertumpuk."),
  L("Pembatas", 39, [J(100, 100, 860, 100), J(860, 440, 100, 440), J(480, 440, 480, 100)], [T(320, 220, 30, 100), T(620, 220, 30, 100)], 1, "Dua pembatas tengah: lewati dari samping."),
  L("Truk Antre", 43, [J(160, 270, 800, 270), J(800, 120, 160, 120), J(800, 420, 160, 420)], [T(400, 60, 100, 30), T(400, 250, 100, 30), T(400, 440, 100, 30)], 1, "Antrean trailer: tiga baris horizontal."),
  L("Depo Selatan", 42, [J(120, 420, 840, 420), J(840, 120, 120, 120), J(480, 420, 480, 120)], [T(300, 240, 140, 30), T(540, 240, 140, 30)], 1, "Depo selatan lalu ke utara."),
  L("Kanal", 47, [J(100, 270, 860, 270), J(860, 100, 100, 100), J(860, 440, 100, 440)], [T(300, 160, 30, 100), T(300, 340, 30, 100), T(600, 160, 30, 100), T(600, 340, 30, 100)], 1, "Kanal sempit: empat pilar."),
  L("Gerbang Sempit", 41, [J(120, 120, 840, 420), J(840, 420, 120, 420), J(120, 120, 840, 120)], [T(400, 240, 160, 30), T(400, 60, 30, 120), T(400, 400, 30, 100)], 1, "Gerbang sempit di tiga sisi."),
  L("Kargo Malam", 42, [J(160, 440, 800, 100), J(800, 440, 160, 100), J(480, 270, 480, 440)], [T(300, 180, 120, 30), T(540, 330, 120, 30), T(700, 200, 30, 120)], 1, "Pengiriman malam: tiga rute silang."),

  /* Tier 5 - 41-50 - Tengah kampanye (3 kargo, 4-5 traffic) */
  L("Setengah Jalan", 37, [J(100, 270, 860, 270), J(860, 270, 100, 270), J(480, 440, 480, 100)], [T(280, 160, 30, 100), T(280, 320, 30, 100), T(650, 160, 30, 100), T(650, 320, 30, 100)], 1, "Setengah kampanye: bolak-balik penuh."),
  L("Kota Pelabuhan", 39, [J(120, 120, 840, 120), J(840, 440, 120, 440), J(480, 100, 480, 440)], [T(360, 220, 160, 30), T(560, 220, 30, 120)], 1, "Kota pelabuhan: dua dermaga dan satu jalur tengah."),
  L("Jalur Merah", 37, [J(160, 160, 800, 400), J(800, 160, 160, 400), J(480, 440, 480, 100)], [T(400, 250, 140, 30), T(400, 100, 30, 100), T(400, 350, 30, 100)], 1, "Jalur merah: silang diagonal dua arah."),
  L("Pabrik", 41, [J(100, 420, 860, 420), J(860, 120, 100, 120), J(100, 270, 860, 270)], [T(300, 200, 140, 30), T(500, 300, 140, 30), T(660, 180, 120, 30)], 1, "Pabrik: tiga jalur horizontal dengan trailer."),
  L("Tol Cepat", 35, [J(120, 270, 840, 270), J(840, 270, 120, 270), J(480, 120, 480, 420)], [T(300, 60, 30, 140), T(300, 320, 30, 140), T(620, 60, 30, 140), T(620, 320, 30, 140)], 1, "Tol cepat: empat gerbang vertikal."),
  L("Kargo Berat", 41, [J(160, 440, 800, 440), J(800, 120, 160, 120), J(480, 440, 480, 120)], [T(340, 220, 140, 30), T(520, 220, 140, 30), T(400, 60, 30, 100)], 1, "Kargo berat: rute bawah lalu atas."),
  L("Simpang Tiga", 33, [J(100, 100, 480, 440), J(480, 440, 860, 100), J(860, 100, 100, 440)], [T(300, 240, 140, 30), T(600, 240, 140, 30)], 1, "Simpang tiga: segitiga besar."),
  L("Gudang Utara", 38, [J(120, 440, 120, 100), J(840, 440, 840, 100), J(480, 440, 480, 100)], [T(300, 220, 120, 30), T(540, 220, 120, 30), T(380, 380, 30, 100)], 1, "Tiga jalur vertikal ke utara."),
  L("Rute Pelangi", 39, [J(100, 120, 860, 420), J(860, 420, 100, 420), J(100, 120, 860, 120)], [T(300, 250, 140, 30), T(520, 250, 140, 30), T(400, 60, 30, 100)], 1, "Rute pelangi: tiga warna jalur."),
  L("Tengah Kampanye", 46, [J(100, 270, 860, 270), J(860, 440, 100, 440), J(860, 100, 100, 100)], [T(280, 160, 30, 100), T(280, 320, 30, 100), T(620, 160, 30, 100), T(620, 320, 30, 100), T(480, 240, 120, 30)], 1, "Level 50: tengah kampanye, traffic penuh."),

  /* Tier 6 - 51-60 - Malam (3 kargo, 5 traffic) */
  L("Gudang Tua", 36, [J(120, 120, 840, 120), J(840, 420, 120, 420), J(480, 440, 480, 100)], [T(300, 240, 140, 30), T(520, 240, 140, 30), T(400, 60, 30, 100)], 1, "Gudang tua: tiga pengiriman penuh."),
  L("Pelabuhan Malam", 44, [J(100, 270, 860, 270), J(860, 120, 100, 120), J(860, 420, 100, 420)], [T(300, 180, 30, 100), T(300, 320, 30, 100), T(620, 180, 30, 100), T(620, 320, 30, 100)], 1, "Pelabuhan malam: empat pilar."),
  L("Jalan Sempit", 39, [J(160, 440, 800, 100), J(800, 440, 160, 100), J(480, 270, 480, 440)], [T(320, 200, 30, 140), T(600, 200, 30, 140), T(400, 340, 120, 30)], 1, "Jalan sempit: dua dinding panjang."),
  L("Kargo Cepat", 42, [J(120, 120, 840, 120), J(120, 420, 840, 420), J(480, 100, 480, 440)], [T(400, 240, 160, 30), T(300, 60, 30, 100), T(600, 380, 30, 100)], 1, "Kargo cepat: tiga jalur lurus."),
  L("Depo Timur", 38, [J(100, 270, 860, 270), J(860, 270, 100, 270), J(100, 100, 860, 440)], [T(280, 160, 30, 100), T(280, 320, 30, 100), T(640, 160, 30, 100), T(640, 320, 30, 100)], 1, "Depo timur: bolak-balik lalu diagonal."),
  L("Kota Industri", 40, [J(160, 100, 800, 440), J(160, 440, 800, 100), J(480, 270, 120, 270)], [T(300, 180, 100, 30), T(560, 330, 120, 30), T(680, 180, 30, 120)], 1, "Kota industri: silang penuh."),
  L("Jalur Kontainer", 40, [J(120, 440, 840, 440), J(840, 100, 120, 100), J(480, 440, 480, 100)], [T(300, 220, 140, 30), T(540, 220, 140, 30), T(380, 360, 30, 100)], 1, "Jalur kontainer: tiga jalur utama."),
  L("Rute Malam", 38, [J(100, 100, 860, 420), J(860, 420, 100, 420), J(100, 100, 860, 100)], [T(300, 250, 140, 30), T(520, 250, 140, 30), T(400, 60, 30, 100)], 1, "Rute malam: tiga jalur diagonal."),
  L("Gudang Pusat Kota", 34, [J(480, 440, 120, 120), J(120, 120, 840, 120), J(840, 120, 480, 440)], [T(300, 240, 140, 30), T(520, 240, 140, 30), T(400, 60, 30, 100)], 1, "Gudang pusat kota: segitiga penuh."),
  L("Setengah Abad", 44, [J(100, 270, 860, 270), J(860, 440, 100, 440), J(860, 100, 100, 100)], [T(280, 160, 30, 100), T(280, 320, 30, 100), T(620, 160, 30, 100), T(620, 320, 30, 100), T(480, 240, 120, 30)], 1, "Level 60: setengah abad campaign."),

  /* Tier 7 - 61-70 - Empat sudut (4 kargo, 5-7 traffic) */
  L("Empat Sudut", 36, [J(120, 120, 840, 120), J(840, 120, 840, 420), J(840, 420, 120, 420), J(120, 420, 120, 120)], [T(400, 240, 160, 30), T(400, 60, 30, 100), T(400, 380, 30, 100)], 1, "Empat sudut: satu putaran penuh."),
  L("Perjalanan Panjang", 44, [J(100, 270, 860, 270), J(860, 270, 100, 270), J(100, 270, 860, 270), J(860, 270, 100, 270)], [T(280, 160, 30, 100), T(280, 320, 30, 100), T(650, 160, 30, 100), T(650, 320, 30, 100)], 1, "Perjalanan panjang: empat lintasan."),
  L("Zigzag Besar", 64, [J(120, 440, 840, 100), J(120, 100, 840, 440), J(120, 440, 840, 100), J(120, 100, 840, 440)], [T(400, 240, 160, 30)], 1, "Zigzag besar: silang empat kali."),
  L("Kargo Berantai", 42, [J(160, 120, 800, 120), J(800, 120, 160, 420), J(160, 420, 800, 420), J(800, 420, 160, 120)], [T(320, 240, 120, 30), T(520, 240, 120, 30), T(400, 60, 30, 100)], 1, "Kargo berantai: rute menyambung."),
  L("Pelabuhan Sibuk", 49, [J(100, 100, 860, 100), J(860, 440, 100, 440), J(480, 440, 480, 100), J(100, 270, 860, 270)], [T(300, 200, 30, 140), T(600, 200, 30, 140), T(400, 300, 120, 30)], 1, "Pelabuhan sibuk: empat rute."),
  L("Jalan Berliku", 44, [J(120, 270, 840, 100), J(840, 100, 120, 440), J(120, 440, 840, 440), J(840, 440, 120, 270)], [T(400, 200, 140, 30), T(520, 320, 140, 30)], 1, "Jalan berliku: empat belokan."),
  L("Depo Malam", 49, [J(160, 440, 800, 440), J(800, 100, 160, 100), J(480, 440, 480, 100), J(160, 270, 800, 270)], [T(300, 220, 120, 30), T(540, 220, 120, 30), T(380, 380, 30, 80)], 1, "Depo malam: empat pengiriman."),
  L("Kota Tua Malam", 51, [J(120, 120, 840, 420), J(120, 420, 840, 120), J(480, 120, 480, 420), J(840, 270, 120, 270)], [T(300, 240, 120, 30), T(540, 240, 120, 30), T(400, 60, 30, 100)], 1, "Kota tua malam: silang penuh."),
  L("Kontainer Panjang", 53, [J(100, 270, 860, 270), J(860, 120, 100, 120), J(860, 420, 100, 420), J(100, 270, 860, 270)], [T(280, 160, 30, 100), T(280, 320, 30, 100), T(640, 160, 30, 100), T(640, 320, 30, 100)], 1, "Kontainer panjang: empat jalur."),
  L("Tujuh Puluh", 45, [J(100, 100, 860, 100), J(860, 100, 100, 440), J(100, 440, 860, 440), J(860, 440, 100, 100)], [T(400, 240, 160, 30), T(300, 60, 30, 100), T(600, 380, 30, 100)], 1, "Level 70: empat sudut penuh."),

  /* Tier 8 - 71-80 - Gudang raksasa (4 kargo, 6-8 traffic) */
  L("Gudang Raksasa", 43, [J(120, 120, 840, 120), J(840, 120, 120, 420), J(120, 420, 840, 420), J(840, 420, 120, 120)], [T(400, 240, 160, 30), T(400, 60, 30, 100), T(400, 380, 30, 100), T(600, 240, 30, 100)], 1, "Gudang raksasa: labirin kontainer."),
  L("Lintas Kota", 46, [J(100, 270, 860, 270), J(860, 270, 100, 270), J(100, 100, 860, 440), J(860, 440, 100, 100)], [T(280, 160, 30, 100), T(280, 320, 30, 100), T(650, 160, 30, 100), T(650, 320, 30, 100)], 1, "Lintas kota: dua pola silang."),
  L("Pelabuhan Besar", 63, [J(120, 440, 840, 100), J(120, 100, 840, 440), J(120, 440, 840, 100), J(120, 100, 840, 440)], [T(400, 240, 160, 30), T(300, 60, 30, 100), T(600, 380, 30, 100)], 1, "Pelabuhan besar: empat silang."),
  L("Depo Kontainer", 41, [J(160, 120, 800, 120), J(800, 120, 160, 420), J(160, 420, 800, 420), J(800, 420, 160, 120)], [T(320, 240, 120, 30), T(520, 240, 120, 30), T(400, 60, 30, 100), T(680, 300, 30, 100)], 1, "Depo kontainer: empat rute menyilang."),
  L("Jalur Cepat", 48, [J(100, 100, 860, 100), J(860, 440, 100, 440), J(480, 440, 480, 100), J(100, 270, 860, 270)], [T(300, 200, 30, 140), T(600, 200, 30, 140), T(400, 300, 120, 30), T(540, 60, 30, 100)], 1, "Jalur cepat: empat lintasan."),
  L("Kota Bawah Tanah", 43, [J(120, 270, 840, 100), J(840, 100, 120, 440), J(120, 440, 840, 440), J(840, 440, 120, 270)], [T(400, 200, 140, 30), T(520, 320, 140, 30), T(300, 60, 30, 100)], 1, "Kota bawah tanah: lorong sempit."),
  L("Malam Panjang", 48, [J(160, 440, 800, 440), J(800, 100, 160, 100), J(480, 440, 480, 100), J(160, 270, 800, 270)], [T(300, 220, 120, 30), T(540, 220, 120, 30), T(380, 380, 30, 80), T(680, 60, 30, 100)], 1, "Malam panjang: empat pengiriman."),
  L("Terminal", 50, [J(120, 120, 840, 420), J(120, 420, 840, 120), J(480, 120, 480, 420), J(840, 270, 120, 270)], [T(300, 240, 120, 30), T(540, 240, 120, 30), T(400, 60, 30, 100), T(700, 300, 30, 100)], 1, "Terminal: empat arah keberangkatan."),
  L("Kargo Emas", 51, [J(100, 270, 860, 270), J(860, 120, 100, 120), J(860, 420, 100, 420), J(100, 270, 860, 270)], [T(280, 160, 30, 100), T(280, 320, 30, 100), T(640, 160, 30, 100), T(640, 320, 30, 100), T(480, 240, 120, 30)], 1, "Kargo emas: empat jalur plus pembatas."),
  L("Delapan Puluh", 44, [J(100, 100, 860, 100), J(860, 100, 100, 440), J(100, 440, 860, 440), J(860, 440, 100, 100)], [T(400, 240, 160, 30), T(300, 60, 30, 100), T(600, 380, 30, 100), T(500, 160, 30, 100)], 1, "Level 80: empat sudut dengan empat trailer."),

  /* Tier 9 - 81-90 - Metropolitan (5 kargo, 7-9 traffic) */
  L("Lima Kiriman", 53, [J(100, 100, 860, 100), J(860, 100, 100, 440), J(100, 440, 860, 440), J(860, 440, 100, 100), J(480, 440, 480, 100)], [T(400, 240, 160, 30), T(300, 60, 30, 100), T(600, 380, 30, 100)], 1, "Lima kiriman: ujian pertama tier 9."),
  L("Rute Bintang", 48, [J(480, 440, 120, 120), J(120, 120, 840, 120), J(840, 120, 120, 420), J(120, 420, 840, 420), J(840, 420, 480, 440)], [T(300, 240, 120, 30), T(540, 240, 120, 30), T(400, 60, 30, 100)], 1, "Rute bintang: lima titik."),
  L("Kota Sibuk", 52, [J(100, 270, 860, 270), J(860, 270, 100, 270), J(100, 100, 860, 440), J(860, 440, 100, 100), J(480, 270, 480, 440)], [T(280, 160, 30, 100), T(280, 320, 30, 100), T(650, 160, 30, 100), T(650, 320, 30, 100)], 1, "Kota sibuk: lima rute padat."),
  L("Pelabuhan Raya", 70, [J(120, 440, 840, 100), J(120, 100, 840, 440), J(120, 440, 840, 100), J(120, 100, 840, 440), J(480, 270, 480, 100)], [T(400, 180, 160, 30), T(300, 60, 30, 100), T(600, 380, 30, 100), T(680, 200, 30, 100)], 1, "Pelabuhan raya: lima silang."),
  L("Kontainer Lima", 48, [J(160, 120, 800, 120), J(800, 120, 160, 420), J(160, 420, 800, 420), J(800, 420, 160, 120), J(480, 420, 480, 120)], [T(320, 240, 120, 30), T(520, 240, 120, 30), T(400, 60, 30, 100), T(680, 300, 30, 100)], 1, "Kontainer lima: lima pengiriman."),
  L("Malam Kelam", 57, [J(100, 100, 860, 100), J(860, 440, 100, 440), J(480, 440, 480, 100), J(100, 270, 860, 270), J(860, 100, 100, 440)], [T(300, 200, 30, 140), T(600, 200, 30, 140), T(400, 300, 120, 30), T(540, 60, 30, 100)], 1, "Malam kelam: lima lintasan."),
  L("Labirin Kota", 51, [J(120, 270, 840, 100), J(840, 100, 120, 440), J(120, 440, 840, 440), J(840, 440, 120, 270), J(480, 440, 480, 120)], [T(400, 200, 140, 30), T(520, 320, 140, 30), T(300, 60, 30, 100), T(680, 180, 30, 100)], 1, "Labirin kota: lima belokan."),
  L("Terminal Utama", 56, [J(160, 440, 800, 440), J(800, 100, 160, 100), J(480, 440, 480, 100), J(160, 270, 800, 270), J(800, 440, 160, 440)], [T(300, 220, 120, 30), T(540, 220, 120, 30), T(380, 380, 30, 80), T(680, 60, 30, 100)], 1, "Terminal utama: lima rute."),
  L("Kargo Nusantara", 57, [J(120, 120, 840, 420), J(120, 420, 840, 120), J(480, 120, 480, 420), J(840, 270, 120, 270), J(480, 440, 480, 100)], [T(300, 240, 120, 30), T(540, 240, 120, 30), T(400, 60, 30, 100), T(700, 300, 30, 100)], 1, "Kargo nusantara: lima arah."),
  L("Sembilan Puluh", 59, [J(100, 270, 860, 270), J(860, 120, 100, 120), J(860, 420, 100, 420), J(100, 270, 860, 270), J(480, 440, 480, 100)], [T(280, 160, 30, 100), T(280, 320, 30, 100), T(640, 160, 30, 100), T(640, 320, 30, 100), T(480, 240, 120, 30)], 1, "Level 90: sepuluh level terakhir."),

  /* Tier 10 - 91-100 - Legenda (5-6 kargo, 8-10 traffic) */
  L("Gerbang Terakhir", 51, [J(100, 100, 860, 100), J(860, 100, 100, 440), J(100, 440, 860, 440), J(860, 440, 100, 100), J(480, 440, 480, 100)], [T(400, 240, 160, 30), T(300, 60, 30, 100), T(600, 380, 30, 100), T(500, 160, 30, 100)], 1, "Gerbang terakhir: lima pengiriman."),
  L("Jalan Pulang", 47, [J(480, 440, 120, 120), J(120, 120, 840, 120), J(840, 120, 120, 420), J(120, 420, 840, 420), J(840, 420, 480, 440)], [T(300, 240, 120, 30), T(540, 240, 120, 30), T(400, 60, 30, 100), T(700, 300, 30, 100)], 1, "Jalan pulang: lima titik bintang."),
  L("Kota Metropolitan", 50, [J(100, 270, 860, 270), J(860, 270, 100, 270), J(100, 100, 860, 440), J(860, 440, 100, 100), J(480, 270, 480, 440)], [T(280, 160, 30, 100), T(280, 320, 30, 100), T(650, 160, 30, 100), T(650, 320, 30, 100), T(480, 60, 120, 30)], 1, "Kota metropolitan: lima rute padat."),
  L("Samudra Kargo", 67, [J(120, 440, 840, 100), J(120, 100, 840, 440), J(120, 440, 840, 100), J(120, 100, 840, 440), J(480, 270, 480, 100)], [T(400, 180, 160, 30), T(300, 60, 30, 100), T(600, 380, 30, 100), T(680, 200, 30, 100), T(300, 380, 30, 100)], 1, "Samudra kargo: lima silang lautan."),
  L("Kontainer Raksasa", 47, [J(160, 120, 800, 120), J(800, 120, 160, 420), J(160, 420, 800, 420), J(800, 420, 160, 120), J(480, 420, 480, 120)], [T(320, 240, 120, 30), T(520, 240, 120, 30), T(400, 60, 30, 100), T(680, 300, 30, 100), T(240, 300, 30, 100)], 1, "Kontainer raksasa: lima pengiriman berat."),
  L("Malam Terakhir", 56, [J(100, 100, 860, 100), J(860, 440, 100, 440), J(480, 440, 480, 100), J(100, 270, 860, 270), J(860, 100, 100, 440)], [T(300, 200, 30, 140), T(600, 200, 30, 140), T(400, 300, 120, 30), T(540, 60, 30, 100), T(200, 380, 30, 100)], 1, "Malam terakhir: lima lintasan gelap."),
  L("Labirin Baja", 50, [J(120, 270, 840, 100), J(840, 100, 120, 440), J(120, 440, 840, 440), J(840, 440, 120, 270), J(480, 440, 480, 120)], [T(400, 200, 140, 30), T(520, 320, 140, 30), T(300, 60, 30, 100), T(680, 180, 30, 100), T(200, 200, 30, 100)], 1, "Labirin baja: lima belokan tajam."),
  L("Terminal Akhir", 54, [J(160, 440, 800, 440), J(800, 100, 160, 100), J(480, 440, 480, 100), J(160, 270, 800, 270), J(800, 440, 160, 440)], [T(300, 220, 120, 30), T(540, 220, 120, 30), T(380, 380, 30, 80), T(680, 60, 30, 100), T(240, 60, 30, 100)], 1, "Terminal akhir: lima rute terminal."),
  L("Nusantara Terakhir", 56, [J(120, 120, 840, 420), J(120, 420, 840, 120), J(480, 120, 480, 420), J(840, 270, 120, 270), J(480, 440, 480, 100)], [T(300, 240, 120, 30), T(540, 240, 120, 30), T(400, 60, 30, 100), T(700, 300, 30, 100), T(200, 300, 30, 100)], 1, "Nusantara terakhir: lima arah penuh."),
  L("Legenda Truk", 63, [J(100, 100, 860, 100), J(860, 100, 100, 440), J(100, 440, 860, 440), J(860, 440, 100, 100), J(480, 440, 480, 100), J(100, 270, 860, 270)], [T(400, 240, 160, 30), T(300, 60, 30, 100), T(600, 380, 30, 100), T(500, 160, 30, 100), T(200, 380, 30, 100)], 1, "Level 100: selesaikan untuk membuka endless 101+."),
];
LEVELS.forEach((level, i) => { level.id = i + 1; });

/* Jalur grid untuk audit solvable (dipakai generator endless + unit check). */
const GRID = 20;
const GRID_COLS = Math.ceil(960 / GRID);
const GRID_ROWS = Math.ceil(540 / GRID);

function pathLength(from, to, traffic = [], clearance = 26) {
  const blocked = new Uint8Array(GRID_COLS * GRID_ROWS);
  for (let cy = 0; cy < GRID_ROWS; cy++) {
    for (let cx = 0; cx < GRID_COLS; cx++) {
      const px = cx * GRID + GRID / 2;
      const py = cy * GRID + GRID / 2;
      for (const r of traffic) {
        if (px > r.x - clearance && px < r.x + r.w + clearance && py > r.y - clearance && py < r.y + r.h + clearance) {
          blocked[cy * GRID_COLS + cx] = 1;
          break;
        }
      }
    }
  }
  const nearestFree = (cx, cy) => {
    if (!blocked[cy * GRID_COLS + cx]) return [cx, cy];
    for (let radius = 1; radius <= 5; radius++) {
      for (let oy = -radius; oy <= radius; oy++) {
        for (let ox = -radius; ox <= radius; ox++) {
          const nx = cx + ox, ny = cy + oy;
          if (nx < 0 || ny < 0 || nx >= GRID_COLS || ny >= GRID_ROWS) continue;
          if (!blocked[ny * GRID_COLS + nx]) return [nx, ny];
        }
      }
    }
    return null;
  };
  const start = nearestFree(Math.floor(from.x / GRID), Math.floor(from.y / GRID));
  const goal = nearestFree(Math.floor(to.x / GRID), Math.floor(to.y / GRID));
  if (!start || !goal) return -1;
  const dist = new Float64Array(GRID_COLS * GRID_ROWS).fill(Infinity);
  const heap = [];
  const push = (d, idx) => {
    heap.push([d, idx]);
    let i = heap.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heap[p][0] <= heap[i][0]) break;
      [heap[p], heap[i]] = [heap[i], heap[p]];
      i = p;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1, r = l + 1;
        let m = i;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i], heap[m]];
        i = m;
      }
    }
    return top;
  };
  const startIdx = start[1] * GRID_COLS + start[0];
  const goalIdx = goal[1] * GRID_COLS + goal[0];
  dist[startIdx] = 0;
  push(0, startIdx);
  const DIRS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];
  while (heap.length) {
    const [d, idx] = pop();
    if (d > dist[idx]) continue;
    if (idx === goalIdx) return d * GRID;
    const cx = idx % GRID_COLS, cy = (idx / GRID_COLS) | 0;
    for (const [ox, oy, cost] of DIRS) {
      const nx = cx + ox, ny = cy + oy;
      if (nx < 0 || ny < 0 || nx >= GRID_COLS || ny >= GRID_ROWS) continue;
      const nIdx = ny * GRID_COLS + nx;
      if (blocked[nIdx]) continue;
      const nd = d + cost;
      if (nd < dist[nIdx]) { dist[nIdx] = nd; push(nd, nIdx); }
    }
  }
  return -1;
}

/* Par referensi bot: panjang jalur / kecepatan efektif + overhead tiap waypoint. */
function levelPar(level) {
  let total = 0;
  let at = { x: CAMPAIGN_START.x, y: CAMPAIGN_START.y };
  for (const job of level.jobs) {
    const a = pathLength(at, job.cargo, level.traffic, 24);
    const b = pathLength(job.cargo, job.drop, level.traffic, 24);
    if (a < 0 || b < 0) return Infinity;
    total += a + b;
    at = job.drop;
  }
  const speed = 220 * (level.speedMul || 1);
  const waypoints = level.jobs.length * 2 + 1;
  return total / speed + waypoints * 1.15;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomPoint(rand, from, minD, maxD) {
  for (let i = 0; i < 40; i++) {
    const angle = rand() * Math.PI * 2;
    const dist = minD + rand() * (maxD - minD);
    const x = Math.max(70, Math.min(890, from.x + Math.cos(angle) * dist));
    const y = Math.max(70, Math.min(470, from.y + Math.sin(angle) * dist));
    if (Math.hypot(x - from.x, y - from.y) > minD * 0.8) return { x: Math.round(x), y: Math.round(y) };
  }
  return { x: Math.round(Math.max(70, Math.min(890, from.x + minD))), y: Math.round(from.y) };
}

function rectNearPoint(rect, point, margin) {
  return point.x > rect.x - margin && point.x < rect.x + rect.w + margin
    && point.y > rect.y - margin && point.y < rect.y + rect.h + margin;
}

/* 101+ : generator endless deterministik dari nomor level. */
function genEndlessLevel(num) {
  const n = clampLevel(num);
  const k = n - CAMPAIGN_TOTAL;
  const deliveries = Math.min(8, 2 + Math.floor(k / 15));
  const speedMul = Math.min(1.4, 1 + k * 0.004);
  const turn = Math.min(1.25, 1 + k * 0.002);
  const trafficCount = Math.min(14, 2 + Math.floor(k / 6));
  const slack = Math.max(1.35, 1.9 - k * 0.005);
  const baseSeed = ((n * 2654435761) ^ 0x9e3779b9) >>> 0;

  for (let attempt = 0; attempt < 40; attempt++) {
    const rand = mulberry32((baseSeed + attempt * 0x9e3779b9) >>> 0);
    const jobs = [];
    let prev = { x: CAMPAIGN_START.x, y: CAMPAIGN_START.y };
    for (let i = 0; i < deliveries; i++) {
      const cargo = randomPoint(rand, prev, 180, 420);
      const drop = randomPoint(rand, cargo, 220, 480);
      jobs.push({ cargo, drop });
      prev = drop;
    }
    const traffic = [];
    for (let i = 0; i < trafficCount; i++) {
      const vertical = rand() < 0.4;
      const w = vertical ? 28 : 80 + Math.floor(rand() * 90);
      const h = vertical ? 80 + Math.floor(rand() * 100) : 28;
      const x = 60 + rand() * (900 - w - 60);
      const y = 60 + rand() * (480 - h - 60);
      const rect = { x: Math.round(x), y: Math.round(y), w, h };
      const waypoints = [{ x: CAMPAIGN_START.x, y: CAMPAIGN_START.y }];
      for (const job of jobs) waypoints.push(job.cargo, job.drop);
      if (waypoints.some((p) => rectNearPoint(rect, p, 64))) continue;
      if (traffic.some((r) => rect.x < r.x + r.w + 24 && rect.x + rect.w + 24 > r.x && rect.y < r.y + r.h + 24 && rect.y + rect.h + 24 > r.y)) continue;
      traffic.push(rect);
    }
    let at = { x: CAMPAIGN_START.x, y: CAMPAIGN_START.y };
    let total = 0;
    let ok = true;
    for (const job of jobs) {
      const a = pathLength(at, job.cargo, traffic);
      const b = a >= 0 ? pathLength(job.cargo, job.drop, traffic) : -1;
      if (a < 0 || b < 0) { ok = false; break; }
      total += a + b;
      at = job.drop;
    }
    if (!ok) continue;
    const par = total / (220 * speedMul) + (deliveries * 2 + 1) * 1.15;
    return {
      id: n,
      endless: true,
      name: "Endless " + k + " - Tier " + (Math.floor((k - 1) / 20) + 1),
      target: { deliveries },
      timeLimitSec: Math.ceil(par * slack + 4),
      jobs,
      traffic,
      speedMul,
      mods: { turn },
      note: "Generator endless deterministik - seed " + baseSeed.toString(16),
    };
  }

  /* Fallback deterministik tanpa traffic (selalu reachable). */
  const jobs = [];
  let prev = { x: CAMPAIGN_START.x, y: CAMPAIGN_START.y };
  for (let i = 0; i < deliveries; i++) {
    jobs.push({ cargo: { x: 120 + (i * 80) % 720, y: 120 + (i * 60) % 300 }, drop: { x: 840 - (i * 80) % 720, y: 420 - (i * 60) % 300 } });
    prev = jobs[i].drop;
  }
  const total = jobs.reduce((sum, job) => sum + Math.hypot(job.cargo.x - CAMPAIGN_START.x, job.cargo.y - CAMPAIGN_START.y) + Math.hypot(job.drop.x - job.cargo.x, job.drop.y - job.cargo.y), 0);
  return {
    id: n, endless: true, name: "Endless " + k, target: { deliveries },
    timeLimitSec: Math.ceil((total / 220 + deliveries * 3) * 1.6 + 4),
    jobs, traffic: [], speedMul, mods: { turn }, note: "Generator endless - fallback terbuka",
  };
}

function levelFor(num) {
  const n = clampLevel(num);
  if (n <= CAMPAIGN_TOTAL) return LEVELS[n - 1];
  return genEndlessLevel(n);
}

/* =============================================================
   CAMPAIGN PROGRESS - versioned, legacy cleanup
============================================================= */
function defaultCampaign() {
  return { schemaVersion: CAMPAIGN_SCHEMA, unlocked: 1, bestScore: 0 };
}

function loadCampaign() {
  try {
    const raw = localStorage.getItem(CAMPAIGN_KEY);
    if (!raw) {
      for (const key of LEGACY_PROGRESS_KEYS) localStorage.removeItem(key);
      const fresh = defaultCampaign();
      saveCampaign(fresh);
      return fresh;
    }
    const data = JSON.parse(raw);
    if (!data || data.schemaVersion !== CAMPAIGN_SCHEMA) {
      for (const key of LEGACY_PROGRESS_KEYS) localStorage.removeItem(key);
      return defaultCampaign();
    }
    return {
      schemaVersion: CAMPAIGN_SCHEMA,
      unlocked: clampLevel(data.unlocked),
      bestScore: Math.max(0, Math.floor(Number(data.bestScore) || 0)),
    };
  } catch (_) {
    return defaultCampaign();
  }
}

function saveCampaign(campaign) {
  try {
    localStorage.setItem(CAMPAIGN_KEY, JSON.stringify({
      schemaVersion: CAMPAIGN_SCHEMA,
      unlocked: clampLevel(campaign.unlocked),
      bestScore: Math.max(0, Math.floor(Number(campaign.bestScore) || 0)),
    }));
  } catch (_) { /* storage blocked */ }
}

/* =============================================================
   GAME
============================================================= */
const TRUCK_RADIUS = 18;

export function mount(root, context = {}) {
  const { mode = "ai", room = null, category = META.category, playerName = "Player", onExit = () => {} } = context;
  const online = mode === "room" && Boolean(room);
  const playerIndex = online && !room.isHost ? 1 : 0;
  let roomData = room?.room || null;

  /* Campaign hanya untuk solo vs bot. Online tetap race klasik. */
  const campaign = online ? null : loadCampaign();
  let levelNum = campaign ? clampLevel(campaign.unlocked) : 1;
  let currentLevel = online ? null : levelFor(levelNum);
  let state = null;
  let animationFrameId = null;
  let helpPaused = false;

  const input = { up: false, down: false, left: false, right: false };

  const ui = createGameShell(root, {
    prefix: "truck-simulator",
    category,
    hud: {
      hiddenChips: ["wave", "hp"],
      hiddenActions: online ? ["cheats", "pause"] : ["cheats"],
      values: { level: online ? "Online" : "Lv 1/100", score: 0, best: campaign ? campaign.bestScore : 0 },
    },
    board: { type: "canvas", width: 960, height: 540 },
    info: [
      { raw: '<span class="gui-chip">KARGO <b data-delivered>0</b>/<b data-target>1</b></span>' },
      { raw: '<span class="gui-chip" data-time-chip>WAKTU <b data-time>--:--</b></span>' },
    ],
    controls: [
      { label: "Maju", keys: "W / Panah Atas" },
      { label: "Mundur", keys: "S / Panah Bawah" },
      { label: "Belok", keys: "A / D atau Panah Kiri / Kanan" },
    ],
    overlays: {
      intro: {
        title: "Truck Simulator",
        body: '<p data-intro-title><b>Level 1/100 - Pengiriman Pertama</b></p><p>Antar <b data-intro-target>1</b> kargo ke zona tujuan sebelum waktu habis.</p><p>Batas waktu: <b data-intro-time>20 detik</b></p><p data-intro-note></p>',
        footHTML: '<div class="gui-foot"><div class="gui-actions"><button class="gui-btn gui-primary" type="button" data-act="start">Mulai level</button><button class="gui-btn" type="button" data-act="help">Cara main</button></div></div>',
      },
      end: {
        title: '<span data-end-title>Selesai</span>',
        body: '<p data-end-reason></p><p data-end-stats></p><p data-end-note></p>',
        footHTML: '<div class="gui-foot"><div class="gui-actions"><button class="gui-btn" type="button" data-act="retry">Ulangi level</button><button class="gui-btn gui-primary" type="button" data-act="next" data-next-label>Level berikutnya</button><button class="gui-btn" type="button" data-exit>Keluar</button></div></div>',
      },
      pause: {
        title: "Jeda",
        body: "<p>Permainan dijeda. Tekan P atau tombol lanjut untuk kembali.</p>",
        footHTML: '<div class="gui-foot"><div class="gui-actions"><button class="gui-btn gui-primary" type="button" data-act="resume">Lanjut</button><button class="gui-btn" type="button" data-act="restart">Ulangi level</button><button class="gui-btn" type="button" data-exit>Keluar</button></div></div>',
      },
      help: {
        title: "Cara Bermain",
        sections: [
          {
            title: "Tujuan",
            items: [
              "Kendarai truk ke kargo (kotak coklat) untuk mengambilnya, lalu antar ke zona tujuan (lingkaran hijau).",
              "Campaign: 100 level handcrafted. Selesaikan level untuk membuka level berikutnya; level 101+ memakai generator endless.",
            ],
          },
          {
            title: "Kontrol",
            items: [
              "W / Panah Atas untuk maju, S / Panah Bawah untuk mundur, A / D atau Panah Kiri / Kanan untuk belok.",
              "Truk punya inersia: mulai belok lebih awal dan lepas gas sebelum zona tujuan.",
              "P untuk jeda, R untuk ulangi level, H untuk bantuan.",
            ],
          },
          {
            title: "Traffic dan waktu",
            items: [
              "Trailer dan kontainer statis menghalangi jalan. Cari celah, jangan menabrak.",
              "Setiap level punya batas waktu. Kargo yang belum selesai saat waktu habis berarti level gagal.",
            ],
          },
        ],
        primary: "Mengerti",
        primaryAction: "help-close",
      },
    },
    pad: {},
  });

  const $ = (selector) => root.querySelector(selector);
  const el = {
    delivered: $("[data-delivered]"),
    target: $("[data-target]"),
    time: $("[data-time]"),
    timeChip: $("[data-time-chip]"),
    introTitle: $("[data-intro-title]"),
    introTarget: $("[data-intro-target]"),
    introTime: $("[data-intro-time]"),
    introNote: $("[data-intro-note]"),
    endTitle: $("[data-end-title]"),
    endReason: $("[data-end-reason]"),
    endStats: $("[data-end-stats]"),
    endNote: $("[data-end-note]"),
    nextLabel: $("[data-next-label]"),
  };

  function fmtTime(seconds) {
    const s = Math.max(0, Math.ceil(seconds));
    return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
  }

  function classicState() {
    return {
      levelNum: 0,
      levelName: "Classic Run",
      target: null,
      jobs: [{ cargo: { x: 0, y: 0 }, drop: { x: 0, y: 0 } }],
      jobIndex: 0,
      truck: { x: CLASSIC_START.x, y: CLASSIC_START.y, angle: CLASSIC_START.angle, speed: 0 },
      cargo: { x: 150 + Math.random() * 100, y: 100 + Math.random() * 340, collected: false },
      destination: { x: 710 + Math.random() * 100, y: 100 + Math.random() * 340 },
      traffic: [],
      speedMul: 1,
      turnMul: 1,
      timeLeft: 0,
      timeLimit: 0,
      score: 0,
      delivered: 0,
      phase: "running",
      cleared: false,
      endless: true,
      nextLevel: null,
    };
  }

  function levelState(level, phase) {
    const job = level.jobs[0];
    return {
      levelNum: level.id,
      levelName: level.name,
      target: level.target.deliveries,
      jobs: level.jobs,
      jobIndex: 0,
      truck: { x: CAMPAIGN_START.x, y: CAMPAIGN_START.y, angle: CAMPAIGN_START.angle, speed: 0 },
      cargo: { x: job.cargo.x, y: job.cargo.y, collected: false },
      destination: { x: job.drop.x, y: job.drop.y },
      traffic: level.traffic,
      speedMul: level.speedMul,
      turnMul: level.mods.turn,
      timeLeft: level.timeLimitSec,
      timeLimit: level.timeLimitSec,
      score: 0,
      delivered: 0,
      phase,
      cleared: false,
      endless: !!level.endless,
      nextLevel: null,
    };
  }

  function hudLevelLabel() {
    if (online) return "Online";
    return levelNum > CAMPAIGN_TOTAL ? "Endless " + levelNum : "Lv " + levelNum + "/" + CAMPAIGN_TOTAL;
  }

  function updateUI() {
    if (!state) return;
    ui.setChip("level", hudLevelLabel());
    ui.setChip("score", state.score);
    ui.setChip("best", campaign ? campaign.bestScore : 0);
    if (el.delivered) el.delivered.textContent = state.delivered;
    if (el.target) el.target.textContent = Number.isFinite(state.target) ? state.target : "-";
    if (el.time) el.time.textContent = online ? "--:--" : fmtTime(state.timeLeft);
    if (el.timeChip) el.timeChip.hidden = online;
    if (el.time) el.time.style.color = !online && state.timeLeft <= 10 ? "#f87171" : "";
  }

  function render() {
    const canvas = ui.canvas || root.querySelector("[data-canvas]");
    if (!canvas || typeof canvas.getContext !== "function") return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.fillStyle = "#334155";
    ctx.fillRect(0, 0, 960, 540);

    ctx.strokeStyle = "#475569";
    ctx.lineWidth = 3;
    ctx.setLineDash([30, 20]);
    ctx.beginPath();
    ctx.moveTo(0, 270);
    ctx.lineTo(960, 270);
    ctx.moveTo(480, 0);
    ctx.lineTo(480, 540);
    ctx.stroke();
    ctx.setLineDash([]);

    if (!state) return;
    const { truck, cargo, destination, traffic } = state;

    /* Traffic statis: trailer / kontainer. */
    for (const r of traffic) {
      ctx.fillStyle = "#7c2d12";
      ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.fillStyle = "#9a3412";
      ctx.fillRect(r.x + 3, r.y + 3, Math.max(0, r.w - 6), Math.max(0, r.h - 6));
      ctx.strokeStyle = "#ea580c";
      ctx.lineWidth = 2;
      ctx.strokeRect(r.x + 1, r.y + 1, Math.max(0, r.w - 2), Math.max(0, r.h - 2));
      ctx.fillStyle = "#fdba74";
      if (r.w > r.h) {
        for (let x = r.x + 10; x < r.x + r.w - 6; x += 22) ctx.fillRect(x, r.y + r.h / 2 - 2, 10, 4);
      } else {
        for (let y = r.y + 10; y < r.y + r.h - 6; y += 22) ctx.fillRect(r.x + r.w / 2 - 2, y, 4, 10);
      }
    }

    ctx.fillStyle = "rgba(34, 197, 94, 0.2)";
    ctx.beginPath();
    ctx.arc(destination.x, destination.y, 50, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#22c55e";
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 16px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("TUJUAN", destination.x, destination.y);

    if (!cargo.collected) {
      ctx.fillStyle = "#d97706";
      ctx.fillRect(cargo.x - 20, cargo.y - 20, 40, 40);
      ctx.strokeStyle = "#f59e0b";
      ctx.lineWidth = 3;
      ctx.strokeRect(cargo.x - 20, cargo.y - 20, 40, 40);
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 14px sans-serif";
      ctx.fillText("KARGO", cargo.x, cargo.y);
    }

    ctx.save();
    ctx.translate(truck.x, truck.y);
    ctx.rotate(truck.angle);
    ctx.fillStyle = "#3b82f6";
    ctx.fillRect(-30, -16, 60, 32);
    ctx.fillStyle = "#1d4ed8";
    ctx.fillRect(10, -16, 22, 32);
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(-25, -19, 16, 6);
    ctx.fillRect(-25, 13, 16, 6);
    ctx.fillRect(15, -19, 16, 6);
    ctx.fillRect(15, 13, 16, 6);
    ctx.fillStyle = "#fef08a";
    ctx.fillRect(30, -12, 4, 6);
    ctx.fillRect(30, 6, 4, 6);
    ctx.restore();

    if (cargo.collected) {
      ctx.save();
      ctx.translate(truck.x, truck.y);
      ctx.rotate(truck.angle);
      ctx.fillStyle = "#d97706";
      ctx.strokeStyle = "#f59e0b";
      ctx.lineWidth = 2;
      ctx.fillRect(-20, -10, 20, 20);
      ctx.strokeRect(-20, -10, 20, 20);
      ctx.restore();
    }
  }

  function publish() {
    render();
    updateUI();
    if (online && room.isHost) room.publishState(state).catch(console.warn);
  }

  function applyAction(action, actor) {
    if (action.type === "sync" && action.payload) {
      state = action.payload;
      render();
      updateUI();
    }
  }

  function submitAction(action) {
    if (online && !room.isHost) {
      room.sendAction(action).catch(console.warn);
      return;
    }
    applyAction(action, playerIndex);
  }

  function resolveTraffic(truck, traffic) {
    for (const r of traffic) {
      const nearestX = Math.max(r.x, Math.min(truck.x, r.x + r.w));
      const nearestY = Math.max(r.y, Math.min(truck.y, r.y + r.h));
      let dx = truck.x - nearestX;
      let dy = truck.y - nearestY;
      let dist = Math.hypot(dx, dy);
      if (dist >= TRUCK_RADIUS) continue;
      if (dist < 0.001) {
        const left = truck.x - r.x, right = r.x + r.w - truck.x;
        const top = truck.y - r.y, bottom = r.y + r.h - truck.y;
        const min = Math.min(left, right, top, bottom);
        if (min === left) truck.x = r.x - TRUCK_RADIUS;
        else if (min === right) truck.x = r.x + r.w + TRUCK_RADIUS;
        else if (min === top) truck.y = r.y - TRUCK_RADIUS;
        else truck.y = r.y + r.h + TRUCK_RADIUS;
      } else {
        truck.x = nearestX + (dx / dist) * TRUCK_RADIUS;
        truck.y = nearestY + (dy / dist) * TRUCK_RADIUS;
      }
      truck.speed *= 0.25;
    }
  }

  function updatePhysics(dt) {
    if (!state || state.phase !== "running") return;
    const truck = state.truck;
    const maxSpeed = 350 * (state.speedMul || 1);
    const acceleration = 250 * (state.speedMul || 1);
    const turnSpeed = 2.8 * (state.turnMul || 1);

    if (input.up) truck.speed += acceleration * dt;
    if (input.down) truck.speed -= acceleration * dt;
    /* Drag frame-rate independent (0.99 per 60fps frame). */
    truck.speed *= Math.pow(0.99, dt * 60);
    if (truck.speed > maxSpeed) truck.speed = maxSpeed;
    if (truck.speed < -maxSpeed / 2) truck.speed = -maxSpeed / 2;
    if (Math.abs(truck.speed) < 2 && !input.up && !input.down) truck.speed = 0;

    if (Math.abs(truck.speed) > 15) {
      const dir = truck.speed > 0 ? 1 : -1;
      if (input.left) truck.angle -= turnSpeed * dt * dir;
      if (input.right) truck.angle += turnSpeed * dt * dir;
    }

    truck.x += Math.cos(truck.angle) * truck.speed * dt;
    truck.y += Math.sin(truck.angle) * truck.speed * dt;
    truck.x = Math.max(25, Math.min(935, truck.x));
    truck.y = Math.max(25, Math.min(515, truck.y));
    resolveTraffic(truck, state.traffic);
  }

  function showEnd(won) {
    state.cleared = won;
    ui.show("end");
    if (el.endTitle) el.endTitle.textContent = won ? "Level selesai!" : "Waktu habis";
    if (el.endReason) el.endReason.textContent = won
      ? "Semua kargo berhasil diantar."
      : "Kargo belum selesai sebelum waktu habis.";
    if (el.endStats) el.endStats.textContent = "Kargo: " + state.delivered + "/" + (Number.isFinite(state.target) ? state.target : "-") + " - Skor: " + state.score;
    if (el.endNote) {
      el.endNote.textContent = won
        ? (levelNum >= CAMPAIGN_TOTAL ? "Level 100 selesai! Endless 101+ terbuka." : "Level " + (levelNum + 1) + " terbuka.")
        : "Coba lagi dengan rute yang lebih rapi.";
    }
    if (el.nextLabel) {
      el.nextLabel.textContent = levelNum >= CAMPAIGN_TOTAL ? "Mulai endless" : "Level berikutnya";
      const nextBtn = $('[data-act="next"]');
      if (nextBtn) nextBtn.hidden = !won;
    }
  }

  function winLevel() {
    state.phase = "done";
    state.score += Math.max(0, Math.floor(state.timeLeft)) * 5;
    if (!online) {
      const next = levelNum + 1;
      state.nextLevel = next;
      campaign.unlocked = Math.max(campaign.unlocked, next);
      campaign.bestScore = Math.max(campaign.bestScore, state.score);
      saveCampaign(campaign);
      try { localStorage.setItem(META.bestKey, String(campaign.bestScore)); } catch (_) { /* ignore */ }
    }
    showEnd(true);
  }

  function failLevel() {
    state.phase = "failed";
    showEnd(false);
  }

  function checkCollisions() {
    if (!state || state.phase !== "running") return;
    const { truck, cargo, destination } = state;

    if (!cargo.collected) {
      if (Math.hypot(truck.x - cargo.x, truck.y - cargo.y) < 45) cargo.collected = true;
    }

    if (cargo.collected && Math.hypot(truck.x - destination.x, truck.y - destination.y) < 55) {
      state.delivered += 1;
      state.score += 100;

      if (!online && state.delivered >= state.target) { winLevel(); return; }

      if (online) {
        /* Perilaku klasik online dipertahankan: kargo acak baru + truk ke tengah. */
        state.cargo = { x: 150 + Math.random() * 100, y: 100 + Math.random() * 340, collected: false };
        state.destination = { x: 710 + Math.random() * 100, y: 100 + Math.random() * 340 };
        state.truck.x = CLASSIC_START.x;
        state.truck.y = CLASSIC_START.y;
        state.truck.speed = 0;
        if (room.isHost) submitAction({ type: "sync", payload: state });
      } else {
        state.jobIndex += 1;
        const job = state.jobs[state.jobIndex];
        state.cargo = { x: job.cargo.x, y: job.cargo.y, collected: false };
        state.destination = { x: job.drop.x, y: job.drop.y };
      }
    }
  }

  function startGameLoop() {
    if (animationFrameId) cancelAnimationFrame(animationFrameId);
    let lastTime = performance.now();
    function loop(now) {
      const dt = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;
      if (state && state.phase === "running") {
        updatePhysics(dt);
        if (!online) {
          state.timeLeft -= dt;
          if (state.timeLeft <= 0) { state.timeLeft = 0; failLevel(); }
        }
        checkCollisions();
      }
      publish();
      animationFrameId = requestAnimationFrame(loop);
    }
    animationFrameId = requestAnimationFrame(loop);
  }

  function fillIntro() {
    if (el.introTitle) el.introTitle.textContent = levelNum > CAMPAIGN_TOTAL ? "Endless " + levelNum + " - " + currentLevel.name : "Level " + levelNum + "/" + CAMPAIGN_TOTAL + " - " + currentLevel.name;
    if (el.introTarget) el.introTarget.textContent = currentLevel.target.deliveries;
    if (el.introTime) el.introTime.textContent = currentLevel.timeLimitSec + " detik";
    if (el.introNote) el.introNote.textContent = currentLevel.note || "";
  }

  function goToLevel(num, autoStart) {
    levelNum = clampLevel(num);
    currentLevel = levelFor(levelNum);
    state = levelState(currentLevel, autoStart ? "running" : "intro");
    ui.hide("end");
    if (autoStart) {
      ui.hide("intro");
    } else {
      fillIntro();
      ui.show("intro");
    }
    updateUI();
  }

  function togglePause() {
    if (online || !state) return;
    if (state.phase === "running") {
      state.phase = "paused";
      ui.show("pause");
    } else if (state.phase === "paused") {
      state.phase = "running";
      ui.hide("pause");
    }
  }

  function toggleHelp(open) {
    if (!state) return;
    const show = open !== undefined ? open : $('[data-ov="help"]')?.hidden !== false;
    if (show) {
      if (!online && state.phase === "running") { helpPaused = true; state.phase = "paused"; }
      ui.show("help");
    } else {
      ui.hide("help");
      if (helpPaused && state.phase === "paused") { state.phase = "running"; helpPaused = false; }
    }
  }

  function restartLevel() {
    if (online) return;
    ui.hide("pause");
    ui.hide("help");
    goToLevel(levelNum, true);
  }

  function handleKeyDown(e) {
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " "].includes(e.key)) e.preventDefault();
    if (e.key === "ArrowUp" || e.key === "w" || e.key === "W") input.up = true;
    if (e.key === "ArrowDown" || e.key === "s" || e.key === "S") input.down = true;
    if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") input.left = true;
    if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") input.right = true;
    if (e.key === "p" || e.key === "P" || e.key === "Escape") togglePause();
    if (e.key === "r" || e.key === "R") restartLevel();
    if (e.key === "h" || e.key === "H") toggleHelp();
  }

  function handleKeyUp(e) {
    if (e.key === "ArrowUp" || e.key === "w" || e.key === "W") input.up = false;
    if (e.key === "ArrowDown" || e.key === "s" || e.key === "S") input.down = false;
    if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") input.left = false;
    if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") input.right = false;
  }

  function handleClick(event) {
    const target = event.target;
    if (target.closest("[data-exit]")) { onExit(); return; }
    const act = target.closest("[data-act]")?.dataset.act;
    if (act === "start") { ui.hide("intro"); state.phase = "running"; return; }
    if (act === "retry") { restartLevel(); return; }
    if (act === "next") {
      if (state?.nextLevel) goToLevel(state.nextLevel, true);
      return;
    }
    if (act === "resume") { togglePause(); return; }
    if (act === "restart") { restartLevel(); return; }
    if (act === "help") { toggleHelp(true); return; }
    if (target.closest("[data-help-close]")) { toggleHelp(false); return; }
    if (target.closest("[data-ui-action='help']")) { toggleHelp(true); return; }
    if (target.closest("[data-ui-action='pause']")) { togglePause(); return; }
    if (target.closest("[data-ui-action='restart']")) { restartLevel(); return; }
  }

  const setPad = (dir, on) => {
    if (dir === "u") input.up = on;
    else if (dir === "d") input.down = on;
    else if (dir === "l") input.left = on;
    else if (dir === "r") input.right = on;
  };
  function handlePadDown(event) {
    const button = event.target.closest("[data-pad]");
    if (!button) return;
    event.preventDefault();
    setPad(button.dataset.pad, true);
  }
  function handlePadUp(event) {
    const button = event.target.closest("[data-pad]");
    if (!button) return;
    setPad(button.dataset.pad, false);
  }

  window.addEventListener("keydown", handleKeyDown);
  window.addEventListener("keyup", handleKeyUp);
  root.addEventListener("click", handleClick);
  root.addEventListener("pointerdown", handlePadDown);
  root.addEventListener("pointerup", handlePadUp);
  root.addEventListener("pointercancel", handlePadUp);
  root.addEventListener("pointerleave", handlePadUp);

  if (online) {
    room.onRoom((nextRoom) => { roomData = nextRoom; render(); });
    if (room.isHost) {
      state = classicState();
      publish();
      startGameLoop();
      room.onAction((action) => applyAction(action, 1));
    } else {
      state = classicState();
      room.onState((nextState) => { state = nextState; render(); updateUI(); });
      startGameLoop();
    }
  } else {
    goToLevel(levelNum, false);
    startGameLoop();
  }

  return {
    destroy() {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
      root.removeEventListener("click", handleClick);
      root.removeEventListener("pointerdown", handlePadDown);
      root.removeEventListener("pointerup", handlePadUp);
      root.removeEventListener("pointercancel", handlePadUp);
      root.removeEventListener("pointerleave", handlePadUp);
      if (animationFrameId) cancelAnimationFrame(animationFrameId);
    },
  };
}

/* Diekspos untuk data sanity check (tidak dipakai build manifest). */
export const _test = {
  LEVELS, CAMPAIGN_TOTAL, CAMPAIGN_KEY, CAMPAIGN_SCHEMA,
  levelFor, genEndlessLevel, pathLength, levelPar,
  defaultCampaign, loadCampaign, saveCampaign,
};

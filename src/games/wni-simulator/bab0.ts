/*
 * Bab 0 (0-25) definitions: six growth subphases, each played through
 * selected days. Every action is one selected-day interaction with
 * stat effects; required actions gate completion of the subphase.
 */
import type { LifeStats } from "./logic";

export interface Bab0Action {
  id: string;
  label: string;
  zone: string;
  effects: Partial<Record<keyof LifeStats, number>>;
  money?: number;
  required?: boolean;
}

export interface Bab0Subphase {
  id: string;
  name: string;
  ageLabel: string;
  daysNeeded: number;
  actions: readonly Bab0Action[];
}

export const BAB0_SUBPHASES: readonly Bab0Subphase[] = [
  {
    id: "bayi",
    name: "Kelahiran & Bayi",
    ageLabel: "0–1 tahun",
    daysNeeded: 5,
    actions: [
      { id: "feeding", label: "Menyusu / Susu Formula", zone: "Rumah", effects: { health: 3, happiness: 3 }, required: true },
      { id: "sleeping", label: "Tidur & Istirahat", zone: "Kamar Bayi", effects: { energy: 10, health: 2, stress: -3 }, required: true },
      { id: "hygiene", label: "Mandi & Ganti Popok", zone: "Kamar Bayi", effects: { health: 3, happiness: 1 }, required: true },
      { id: "posyandu", label: "Imunisasi ke Posyandu", zone: "Posyandu", effects: { health: 5, discipline: 1 }, required: true },
      { id: "bonding", label: "Bermain & Bonding", zone: "Rumah", effects: { happiness: 5, social: 2 }, required: true },
      { id: "akta", label: "Urus Akta Kelahiran", zone: "Kelurahan", effects: { discipline: 2 }, required: true },
      { id: "development", label: "Latihan Motorik & Sensorik", zone: "Rumah", effects: { intelligence: 2, creativity: 1 } },
    ],
  },
  {
    id: "balita",
    name: "Balita",
    ageLabel: "1–5 tahun",
    daysNeeded: 6,
    actions: [
      { id: "paud", label: "Bermain & Belajar di PAUD", zone: "PAUD/TK", effects: { education: 3, social: 3, intelligence: 2 }, required: true },
      { id: "letters", label: "Mengenal Huruf, Angka, Warna", zone: "Rumah", effects: { intelligence: 3, education: 2 }, required: true },
      { id: "motor", label: "Berjalan, Berlari, Melompat", zone: "Halaman", effects: { health: 3, energy: -4 }, required: true },
      { id: "language", label: "Belajar Berbicara", zone: "Rumah", effects: { intelligence: 2, social: 2 }, required: true },
      { id: "draw", label: "Menggambar & Bermain Kreatif", zone: "Rumah", effects: { creativity: 4, happiness: 3 }, required: true },
      { id: "friends", label: "Bermain dengan Teman", zone: "Halaman", effects: { social: 4, happiness: 4 }, required: true },
      { id: "independent", label: "Belajar Makan & Berpakaian Sendiri", zone: "Rumah", effects: { discipline: 3, intelligence: 1 } },
    ],
  },
  {
    id: "anak",
    name: "Masa Anak-anak",
    ageLabel: "6–12 tahun",
    daysNeeded: 7,
    actions: [
      { id: "class", label: "Mengikuti Pelajaran di Kelas", zone: "Sekolah Dasar", effects: { intelligence: 3, education: 3 }, required: true },
      { id: "homework", label: "Mengerjakan PR", zone: "Rumah", effects: { education: 3, discipline: 2, stress: 2 }, required: true },
      { id: "exam", label: "Ulangan & Ujian", zone: "Sekolah Dasar", effects: { intelligence: 3, stress: 5 }, required: true },
      { id: "subject", label: "Mini-game Mapel (Mat/B.Indo/IPA/IPS/Inggris)", zone: "Sekolah Dasar", effects: { intelligence: 4, creativity: 1 } },
      { id: "extra", label: "Ekstrakurikuler (Pramuka/Olahraga/Seni)", zone: "Sekolah Dasar", effects: { health: 3, social: 3, creativity: 2 }, required: true },
      { id: "friendship", label: "Berteman & Sosialisasi", zone: "Sekolah Dasar", effects: { social: 4, happiness: 3 }, required: true },
      { id: "allowance", label: "Kelola Uang Saku", zone: "Rumah", effects: { discipline: 3 }, money: 20000, required: true },
      { id: "competition", label: "Ikut Lomba Sekolah", zone: "Sekolah Dasar", effects: { reputation: 3, stress: 3 } },
    ],
  },
  {
    id: "remaja-awal",
    name: "Masa Remaja Awal",
    ageLabel: "13–15 tahun",
    daysNeeded: 7,
    actions: [
      { id: "smp", label: "Belajar di SMP", zone: "SMP", effects: { intelligence: 3, education: 4 }, required: true },
      { id: "exam2", label: "Ujian Sekolah SMP", zone: "SMP", effects: { education: 3, stress: 5, discipline: 2 }, required: true },
      { id: "hobby", label: "Kembangkan Hobi", zone: "Rumah", effects: { creativity: 4, happiness: 4 }, required: true },
      { id: "friends2", label: "Circle Pertemanan", zone: "SMP", effects: { social: 5, reputation: 2 }, required: true },
      { id: "conflict", label: "Selesaikan Konflik (Rekonsiliasi)", zone: "SMP", effects: { social: 3, discipline: 2, stress: -3 }, required: true },
      { id: "osis", label: "OSIS & Organisasi", zone: "SMP", effects: { social: 3, discipline: 3, reputation: 3 } },
      { id: "digital", label: "Buat Konten Digital Fiktif", zone: "Rumah", effects: { creativity: 3, social: 2 } },
      { id: "career-explore", label: "Eksplorasi Profesi", zone: "SMP", effects: { intelligence: 2 } },
    ],
  },
  {
    id: "remaja-akhir",
    name: "Masa Remaja Akhir",
    ageLabel: "16–18 tahun",
    daysNeeded: 7,
    actions: [
      { id: "major", label: "Pilih Jurusan SMA/SMK", zone: "SMA/SMK", effects: { education: 4, discipline: 2 }, required: true },
      { id: "study", label: "Kejar Nilai Akhir", zone: "SMA/SMK", effects: { intelligence: 3, education: 3, stress: 4 }, required: true },
      { id: "internship", label: "Praktik Kerja Lapangan", zone: "Tempat PKL", effects: { discipline: 3, social: 2 }, required: true },
      { id: "sim", label: "Belajar & Urus SIM", zone: "Kelurahan", effects: { discipline: 3 }, required: true },
      { id: "ktp", label: "Urus KTP-el", zone: "Kelurahan", effects: { discipline: 2 }, required: true },
      { id: "parttime", label: "Kerja Paruh Waktu", zone: "Kota", effects: { energy: -6, stress: 3 }, money: 500000, required: true },
      { id: "univprep", label: "Persiapan Masuk Kuliah", zone: "SMA/SMK", effects: { intelligence: 3, education: 3 } },
      { id: "goal-path", label: "Tentukan Jalur: Kuliah / SMK-Kerja / Langsung Kerja / Nonformal / Usaha", zone: "Rumah", effects: { discipline: 2 } },
    ],
  },
  {
    id: "dewasa-muda",
    name: "Dewasa Muda",
    ageLabel: "19–25 tahun",
    daysNeeded: 8,
    actions: [
      { id: "kuliah", label: "Kuliah, Tugas & Skripsi", zone: "Kampus", effects: { intelligence: 4, education: 5, stress: 4 }, required: true },
      { id: "campus", label: "Organisasi Kampus", zone: "Kampus", effects: { social: 4, reputation: 3 } },
      { id: "cv", label: "Membuat CV & Melamar Kerja", zone: "Rumah", effects: { discipline: 3, intelligence: 1 }, required: true },
      { id: "interview", label: "Tes & Wawancara Kerja", zone: "Kantor", effects: { social: 2, stress: 4 }, required: true },
      { id: "work", label: "Bekerja / Bisnis Kecil Pertama", zone: "Kota", effects: { energy: -8, discipline: 2 }, money: 2500000, required: true },
      { id: "kos-transisi", label: "Cari Kos & Hidup Mandiri", zone: "Kos Transisi", effects: { discipline: 3 }, money: -1200000, required: true },
      { id: "budget", label: "Kelola Anggaran Bulanan", zone: "Rumah", effects: { discipline: 4, stress: -2 }, required: true },
      { id: "vehicle", label: "Transportasi Pertama (setelah SIM)", zone: "Kota", effects: { happiness: 4 }, money: -3000000 },
      { id: "networking", label: "Membangun Relasi Profesional", zone: "Kota", effects: { social: 4, reputation: 2 } },
    ],
  },
];

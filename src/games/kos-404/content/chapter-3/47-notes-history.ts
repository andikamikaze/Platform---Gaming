import type { LevelDef } from "../../engine/types";

/*
 * Level 47. A note's version history keeps the sentence the current version
 * deliberately deleted.
 */
export const notesHistory: LevelDef = {
  id: "47",
  number: 47,
  chapter: 3,
  title: "Notes History",
  hook: "Catatan yang diedit berkali-kali, dan versi lama yang tidak dibuang.",
  owner: { name: "Fahmi S.", number: "0812 4400 9988" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel keempat puluh tujuh. Satu catatan, banyak versi.", time: "00:05" },
    { id: "s2", from: "them", text: "Versi terakhir pendek. Versi lama lebih panjang.", time: "00:05" },
    { id: "s3", from: "them", text: "Cari bagian yang sengaja dihapus.", time: "00:06" },
  ],
  homeApps: ["notes"],
  apps: {
    notes: [
      {
        id: "riwayat",
        title: "riwayat",
        date: "03:33",
        body: "Aku sudah pergi.",
        history: [
          "Aku di kamar 404.",
          "Aku di kamar 404. Pintunya terkunci dari dalam.",
          "Aku di kamar 404. Pintunya terkunci dari dalam. Ada orang lain di sini.",
          "Jangan cari aku di kamar 404.",
        ],
      },
      {
        id: "backup",
        title: "backup",
        date: "kemarin",
        body: "Kalau catatan berubah lagi, buka riwayat versinya.\nVersi terakhir selalu yang paling pendek.",
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Baca catatan riwayat", flag: "read:note:riwayat" },
    { id: "o2", text: "Baca catatan backup", flag: "read:note:backup" },
  ],
  evidence: [
    { flag: "read:note:riwayat", label: "Versi lama menyebut kamar 404 dan 'ada orang lain'" },
    { flag: "read:note:backup", label: "Versi terakhir selalu yang paling pendek" },
  ],
  solution: { requires: ["read:note:riwayat", "read:note:backup"] },
  ending: {
    title: "Versi Berikutnya",
    body:
      "Catatan itu menambah satu versi baru tepat saat kamu membacanya: " +
      "'Kamu sudah tahu terlalu banyak. Ini versi terakhir.'",
  },
  hints: [
    "Buka catatan riwayat lalu buka bagian Versi 1 sampai 4.",
    "Catatan backup menjelaskan kenapa isinya memendek.",
  ],
};

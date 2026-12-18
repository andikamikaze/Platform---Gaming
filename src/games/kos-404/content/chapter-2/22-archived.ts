import type { LevelDef } from "../../engine/types";

/*
 * Level 22. An archived conversation holds the instruction nobody wanted to
 * discuss: do not talk about room 404.
 */
export const archived: LevelDef = {
  id: "22",
  number: 22,
  chapter: 2,
  title: "Archived",
  hook: "Satu percakapan disembunyikan. Isinya instruksi tentang satu kamar.",
  owner: { name: "Yuda P.", number: "0857 1199 3302" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel kedua puluh dua. Ada chat yang diarsipkan.", time: "22:40" },
    { id: "s2", from: "them", text: "Pemiliknya tidak mau bilang isinya. Cari sendiri.", time: "22:40" },
    { id: "s3", from: "them", text: "Coba tombol arsip di aplikasi chat.", time: "22:41" },
  ],
  homeApps: ["chat", "notes"],
  apps: {
    notes: [
      {
        id: "kata_kunci",
        title: "kata kunci",
        date: "kemarin",
        body: "Chat itu disembunyikan.\nKata kuncinya: kamar 404.\nJangan dibuka di depan orang lain.",
      },
    ],
    chat: [
      {
        id: "bayu",
        name: "Bayu",
        day: "Hari ini",
        messages: [
          { id: "b1", from: "them", text: "Kamu sudah buka yang kemarin?", time: "21:00" },
          { id: "b2", from: "me", text: "Belum.", time: "21:02" },
        ],
      },
      {
        id: "arsip",
        name: "Arsip lama",
        archived: true,
        day: "Tahun lalu",
        messages: [
          { id: "a1", from: "them", text: "Semua yang tinggal di lantai 4 sudah setuju.", time: "02:03" },
          { id: "a2", from: "them", text: "Jangan pernah bicara kamar 404 di grup.", time: "02:04" },
          { id: "a3", from: "me", text: "Kalau aku bicara?", time: "02:05" },
          { id: "a4", from: "them", text: "Kamu akan jadi penghuni berikutnya.", time: "02:06" },
        ],
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Tampilkan arsip lalu baca chat lama", flag: "read:chat:arsip" },
    { id: "o2", text: "Baca catatan kata kunci", flag: "read:note:kata_kunci" },
  ],
  evidence: [
    { flag: "read:chat:arsip", label: "'Jangan pernah bicara kamar 404 di grup'" },
    { flag: "read:note:kata_kunci", label: "Chat sengaja diarsipkan, kata kunci 'kamar 404'" },
  ],
  solution: { requires: ["read:chat:arsip", "read:note:kata_kunci"] },
  ending: {
    title: "Diarsipkan",
    body:
      "Chat itu hilang dari daftar arsip. Di tempatnya sekarang ada percakapan baru, tanpa nama, " +
      "berisi satu pesan: 'Kamu membukanya di depan orang lain.'",
  },
  hints: [
    "Di daftar chat ada tombol untuk menampilkan arsip.",
    "Catatan pemilik menyebut kata kunci 'kamar 404'.",
  ],
};

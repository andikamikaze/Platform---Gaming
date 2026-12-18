import type { LevelDef } from "../../engine/types";

/*
 * Level 76. Messages dated in the past that answer messages from the
 * future.
 */
export const backdated: LevelDef = {
  id: "76",
  number: 76,
  chapter: 4,
  title: "Backdated",
  hook: "Pesan lama dan pesan baru saling menyahut.",
  owner: { name: "Indah P.", number: "0857 2211 4433" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel ketujuh puluh enam. Ada pesan bertanggal lampau.", time: "01:15" },
    { id: "s2", from: "them", text: "Tapi isinya menjawab pesan terbaru.", time: "01:15" },
    { id: "s3", from: "them", text: "Susun ulang berdasarkan tanggal sebenarnya.", time: "01:16" },
  ],
  homeApps: ["chat", "files"],
  apps: {
    chat: [
      {
        id: "lama",
        name: "404",
        day: "Ditampilkan: 2023",
        messages: [
          { id: "m1", from: "them", text: "Jangan ke kamar 404.", time: "03:33" },
          { id: "m2", from: "me", text: "Aku sudah di sana.", time: "03:34" },
          { id: "m3", from: "them", text: "Kamu belum.", time: "03:35" },
          { id: "m4", from: "me", text: "Kenapa tanggalnya 2023?", time: "03:36" },
        ],
      },
    ],
    files: [
      {
        id: "tanggal",
        name: "tanggal_asli.txt",
        kind: "text",
        size: "1 KB",
        body:
          "Tanggal tampil di chat dimanipulasi. Tanggal asli:\nm1: 2025-12-17 03:33\nm2: 2025-12-17 03:34\nm3: 2025-12-17 03:35\nm4: 2025-12-17 03:36\n\ncatatan: m3 dikirim SEBELUM m2 sampai, tapi ditampilkan setelahnya.",
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Baca chat lama", flag: "read:chat:lama" },
    { id: "o2", text: "Buka file tanggal asli", flag: "open:file:tanggal" },
  ],
  evidence: [
    { flag: "read:chat:lama", label: "Chat ditampilkan bertanggal 2023" },
    { flag: "open:file:tanggal", label: "Tanggal asli 2025, urutan m3 sebelum m2" },
  ],
  solution: { requires: ["read:chat:lama", "open:file:tanggal"] },
  ending: {
    title: "Tanggal Berikutnya",
    body:
      "Chat itu bertambah satu pesan bertanggal 2023: 'Kamu membacanya di 2025. " +
      "Aku menulisnya di 2023.'",
  },
  hints: [
    "Tanggal tampilan bisa dimanipulasi.",
    "m3 dikirim sebelum m2 sampai, meski ditampilkan setelahnya.",
  ],
};

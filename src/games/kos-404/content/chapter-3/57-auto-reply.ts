import type { LevelDef } from "../../engine/types";

/*
 * Level 57. A contact always answers with the same sentence; the settings
 * file holds answers never received.
 */
export const autoReply: LevelDef = {
  id: "57",
  number: 57,
  chapter: 3,
  title: "Auto Reply",
  hook: "Balasan yang selalu identik, dan beberapa yang belum pernah diterima.",
  owner: { name: "Melati S.", number: "0812 6677 0099" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel kelima puluh tujuh. Satu kontak membalas dengan kalimat sama.", time: "00:45" },
    { id: "s2", from: "them", text: "Ada pengaturan balasan otomatis di file.", time: "00:45" },
    { id: "s3", from: "them", text: "Sebagian balasan belum pernah terkirim.", time: "00:46" },
  ],
  homeApps: ["chat", "files"],
  apps: {
    chat: [
      {
        id: "kamar07",
        name: "Kamar 07",
        day: "Malam ini",
        messages: [
          { id: "r1", from: "them", text: "Aku tidak bisa bicara sekarang.", time: "01:00" },
          { id: "r2", from: "me", text: "Kamu di mana?", time: "01:02" },
          { id: "r3", from: "them", text: "Aku tidak bisa bicara sekarang.", time: "01:03" },
          { id: "r4", from: "me", text: "Ini balasan otomatis ya?", time: "01:05" },
          { id: "r5", from: "them", text: "Aku tidak bisa bicara sekarang.", time: "01:06" },
        ],
      },
    ],
    files: [
      {
        id: "auto_reply",
        name: "auto_reply_settings.txt",
        kind: "text",
        size: "1 KB",
        body:
          "BALASAN OTOMATIS: AKTIF\n1. Aku tidak bisa bicara sekarang. (terkirim 3x)\n2. Kamu salah orang. (belum pernah terkirim)\n3. Jangan ke kamar 404. Aku di sana. (belum pernah terkirim)\n\ncatatan: balasan 2 dan 3 dibuat manual.",
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Baca chat Kamar 07", flag: "read:chat:kamar07" },
    { id: "o2", text: "Buka pengaturan auto reply", flag: "open:file:auto_reply" },
  ],
  evidence: [
    { flag: "read:chat:kamar07", label: "Tiga balasan identik: 'Aku tidak bisa bicara sekarang.'" },
    { flag: "open:file:auto_reply", label: "Dua balasan lain dibuat manual, belum pernah terkirim" },
  ],
  solution: { requires: ["read:chat:kamar07", "open:file:auto_reply"] },
  ending: {
    title: "Balasan Berikutnya",
    body:
      "Kontak Kamar 07 membalas lagi, kali ini tidak otomatis: 'Kamu membacanya. " +
      "Sekarang aku bisa bicara.'",
  },
  hints: [
    "Balasan yang sama persis tiga kali bukan percakapan.",
    "File pengaturan membedakan balasan otomatis dan manual.",
  ],
};

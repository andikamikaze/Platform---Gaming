import type { LevelDef } from "../../engine/types";

/*
 * Level 48. Two photos carry the same timestamp but the chat order says
 * otherwise.
 */
export const wrongTimestamp: LevelDef = {
  id: "48",
  number: 48,
  chapter: 3,
  title: "Wrong Timestamp",
  hook: "Dua foto bertanggal sama, tapi urutan kejadiannya tidak cocok.",
  owner: { name: "Galih P.", number: "0812 6612 7700" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel keempat puluh delapan. Dua foto, tanggal sama.", time: "01:25" },
    { id: "s2", from: "them", text: "Tapi chat menunjukkan urutan yang berbeda.", time: "01:25" },
    { id: "s3", from: "them", text: "Susun ulang kejadiannya.", time: "01:26" },
  ],
  homeApps: ["gallery", "chat", "calendar"],
  apps: {
    gallery: [
      {
        id: "foto_a",
        title: "koridor.jpg",
        date: "03:10",
        art: "corridor",
        caption: "Koridor lantai 4. Menurut metadata: 03:10.",
      },
      {
        id: "foto_b",
        title: "pintu.jpg",
        date: "03:10",
        art: "room-mirror",
        caption: "Pintu kamar 404. Menurut metadata: 03:10 juga.",
      },
    ],
    chat: [
      {
        id: "dita",
        name: "Dita",
        day: "Malam itu",
        messages: [
          { id: "d1", from: "them", text: "Aku kirim foto pintu.", time: "03:05" },
          { id: "d2", from: "me", text: "Aku kirim foto koridor.", time: "03:20" },
          { id: "d3", from: "them", text: "Kok tanggal fotonya sama?", time: "03:21" },
        ],
      },
    ],
    calendar: [
      { id: "c1", date: "Hari ini", time: "03:15", title: "pintu 404 dibuka", body: "Tercatat otomatis." },
    ],
  },
  objectives: [
    { id: "o1", text: "Lihat foto koridor", flag: "view:gallery:foto_a" },
    { id: "o2", text: "Baca chat Dita", flag: "read:chat:dita" },
    { id: "o3", text: "Buka kalender", flag: "open:calendar" },
  ],
  evidence: [
    { flag: "view:gallery:foto_a", label: "Foto koridor bertanggal 03:10" },
    { flag: "read:chat:dita", label: "Foto pintu dikirim 03:05, koridor 03:20" },
    { flag: "open:calendar", label: "Pintu 404 dibuka 03:15, di antara keduanya" },
  ],
  solution: { requires: ["view:gallery:foto_a", "read:chat:dita", "open:calendar"] },
  ending: {
    title: "Timestamp",
    body:
      "Metadata kedua foto berubah menjadi 03:33. Lalu foto koridor berganti: " +
      "sekarang menunjukkan pintu 404 yang sudah terbuka.",
  },
  hints: [
    "Metadata foto bisa salah, chat mencatat waktu kirim.",
    "Kalender mencatat kejadian di antara dua foto.",
  ],
};

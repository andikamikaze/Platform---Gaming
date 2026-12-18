import type { LevelDef } from "../../engine/types";

/*
 * Level 20. Closing the chapter: 404 appears in notes, gallery and calendar,
 * and the stranger finally names the room.
 */
export const room404: LevelDef = {
  id: "20",
  number: 20,
  chapter: 1,
  title: "Room 404",
  hook: "Kamar 404 muncul di tiga aplikasi sekaligus.",
  owner: { name: "Kamar 404", number: "0000 0000 4040" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel kedua puluh. Tidak ada nama pemiliknya.", time: "03:30" },
    {
      id: "s2",
      from: "them",
      text: "Nomor 404 muncul di catatan, galeri, dan kalender. Aku takut menyatukannya.",
      time: "03:30",
    },
    { id: "s3", from: "them", text: "Tolong lihat ketiganya.", time: "03:31" },
  ],
  homeApps: ["notes", "gallery", "calendar"],
  apps: {
    notes: [
      {
        id: "n404",
        title: "404",
        date: "03:33",
        body: "Kamar 404.\nJangan ketuk tiga kali.\nPenghuni: 8.",
      },
    ],
    gallery: [
      {
        id: "pintu",
        title: "pintu_404.jpg",
        date: "03:33",
        art: "corridor",
        caption: "Pintu nomor 404 di ujung koridor.",
      },
    ],
    calendar: [
      {
        id: "c1",
        date: "Hari ini",
        time: "03:33",
        title: "pindah ke kamar 404",
        body: "Penghuni ke-8.",
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Baca catatan 404", flag: "read:note:n404" },
    { id: "o2", text: "Lihat foto pintu 404", flag: "view:gallery:pintu" },
    { id: "o3", text: "Buka kalender", flag: "open:calendar" },
  ],
  evidence: [
    { flag: "read:note:n404", label: "Catatan: 'Penghuni: 8'" },
    { flag: "view:gallery:pintu", label: "Foto pintu 404 di ujung koridor" },
    { flag: "open:calendar", label: "Kalender: 'pindah ke kamar 404, penghuni ke-8'" },
  ],
  triggers: [
    {
      whenFlags: ["read:note:n404", "view:gallery:pintu", "open:calendar"],
      do: [
        { type: "message", id: "t404", text: "Akhirnya kamu menemukan kamar itu." },
        { type: "notify", text: "Pesan baru dari kontak tanpa nama." },
      ],
    },
  ],
  replyRounds: [
    {
      id: "l20",
      prompt: "Ketiga aplikasi itu menunjuk ke satu tempat. Apa yang kamu katakan?",
      requires: ["read:note:n404", "view:gallery:pintu", "open:calendar"],
      options: [
        {
          id: "lantai4",
          text: "Kamar 404 ada di lantai 4, di ujung koridor.",
          response: [
            { id: "l20a", from: "them", text: "Lantai 4 hanya punya 7 kamar. Aku sudah menghitung." },
          ],
        },
        {
          id: "penghuni8",
          text: "Kamar itu punya 8 penghuni, bukan 7.",
          response: [{ id: "l20b", from: "them", text: "...Yang kedelapan itu aku, ya?" }],
        },
      ],
    },
  ],
  solution: { requires: ["read:note:n404", "view:gallery:pintu", "open:calendar"] },
  ending: {
    title: "Kamar 404",
    body:
      "Kamu menutup kasus. Di daftar chat, kontak tanpa nama itu mengirim satu pesan: " +
      "'Sekarang kamu penghuni kedelapan.' Babak 1 selesai.",
  },
  chapterEnding:
    "Kamar 404 mencatatmu sebagai penghuni kedelapan. Daftar penghuni belum lengkap, dan lantai 4 masih menyimpan pintu yang tidak digambar.",
  hints: [
    "Buka ketiga aplikasi: Catatan, Galeri, Kalender.",
    "Jumlah penghuni di ketiganya harus cocok.",
  ],
};

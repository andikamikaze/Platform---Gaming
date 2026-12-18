import type { LevelDef } from "../../engine/types";

/*
 * Level 40. Five numbers send the same warning, then a photo of the player's
 * own phone. Closes chapter 2.
 */
export const doNotReply: LevelDef = {
  id: "40",
  number: 40,
  chapter: 2,
  title: "Do Not Reply",
  hook: "Lima nomor, satu pesan identik, lalu foto ponselmu sendiri.",
  owner: { name: "Alvin R.", number: "0812 9090 1010" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel keempat puluh. Lima nomor mengirim pesan yang sama.", time: "03:30" },
    { id: "s2", from: "them", text: "Isinya: jangan membalas pesan selanjutnya.", time: "03:30" },
    { id: "s3", from: "them", text: "Lalu satu nomor mengirim foto ponselmu. Aku tidak mengerti.", time: "03:31" },
  ],
  homeApps: ["chat", "gallery"],
  apps: {
    chat: [
      {
        id: "lima",
        name: "Lima Nomor",
        group: true,
        day: "Malam ini",
        messages: [
          { id: "m1", from: "them", sender: "0812 1000 0001", text: "Jangan membalas pesan selanjutnya.", time: "03:03" },
          { id: "m2", from: "them", sender: "0812 1000 0002", text: "Jangan membalas pesan selanjutnya.", time: "03:03" },
          { id: "m3", from: "them", sender: "0812 1000 0003", text: "Jangan membalas pesan selanjutnya.", time: "03:03" },
          { id: "m4", from: "them", sender: "0812 1000 0004", text: "Jangan membalas pesan selanjutnya.", time: "03:03" },
          { id: "m5", from: "them", sender: "0812 1000 0005", text: "Jangan membalas pesan selanjutnya.", time: "03:03" },
        ],
      },
    ],
    gallery: [
      {
        id: "ponselku",
        title: "ponselmu.jpg",
        date: "03:33",
        art: "selfie",
        caption: "Foto ponselmu, dari sudut yang tidak kamu kenal.",
        hotspots: [
          {
            id: "layar",
            x: 30,
            y: 30,
            w: 40,
            h: 40,
            label: "Layar ponsel",
            caption: "Layar di foto menampilkan chat ini, kalimat per kalimat.",
          },
        ],
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Baca chat lima nomor", flag: "read:chat:lima" },
    { id: "o2", text: "Lihat foto ponselmu", flag: "view:gallery:ponselku" },
    { id: "o3", text: "Periksa layar di foto", flag: "hotspot:layar" },
  ],
  evidence: [
    { flag: "read:chat:lima", label: "Lima nomor mengirim peringatan identik" },
    { flag: "view:gallery:ponselku", label: "Foto ponsel pemain dari sudut asing" },
    { flag: "hotspot:layar", label: "Layar di foto menampilkan chat yang sedang dibaca" },
  ],
  replyRounds: [
    {
      id: "l40",
      prompt: "Mereka bilang jangan membalas. Apa yang kamu lakukan?",
      requires: ["read:chat:lima"],
      options: [
        {
          id: "diam",
          text: "Diam dan simpan semua bukti.",
          response: [{ id: "l40a", from: "them", text: "Bagus. Aku juga berhenti membalas." }],
        },
        {
          id: "balas",
          text: "Balas: siapa kalian?",
          response: [{ id: "l40b", from: "them", text: "Kamu membalas. Sekarang mereka tahu kamu mendengarkan." }],
        },
      ],
    },
  ],
  solution: { requires: ["read:chat:lima", "view:gallery:ponselku", "hotspot:layar"] },
  ending: {
    title: "Jangan Membalas",
    body:
      "Pesan berikutnya masuk ke ponselmu, bukan ponsel temuan: 'Kamu tetap membalas.' " +
      "Di bawahnya, sebuah tautan ke arsip baru: Level 001-040. Babak 2 selesai.",
  },
  chapterEnding:
    "Lima nomor, satu pengirim, dan arsip Level 001-040 yang sudah terbuka. Yang berikutnya bukan lagi tentang orang lain.",
  hints: [
    "Buka foto ponselmu dan ketuk layarnya.",
    "Lima nomor itu mungkin bukan lima orang.",
  ],
};

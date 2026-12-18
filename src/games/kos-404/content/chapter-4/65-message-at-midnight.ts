import type { LevelDef } from "../../engine/types";

/*
 * Level 65. Messages arrive in order; each answer unlocks the next one, and
 * the last message changes the meaning of everything before it.
 */
export const messageAtMidnight: LevelDef = {
  id: "65",
  number: 65,
  chapter: 4,
  title: "Message at Midnight",
  hook: "Pesan berikutnya datang setelah kamu menjawab yang sekarang.",
  owner: { name: "Nanda K.", number: "0812 4433 9900" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel keenam puluh lima. Pesannya berurutan.", time: "23:55" },
    { id: "s2", from: "them", text: "Kalau dibalas, pesan berikutnya masuk.", time: "23:55" },
    { id: "s3", from: "them", text: "Pesan terakhir mengubah semuanya. Aku belum berani.", time: "23:56" },
  ],
  homeApps: ["chat", "notes", "calendar"],
  apps: {
    notes: [
      {
        id: "petunjuk",
        title: "petunjuk",
        date: "23:50",
        body: "Pesan berikutnya datang setelah aku membalas yang sekarang.\nJangan tidur.",
      },
    ],
    calendar: [
      { id: "c1", date: "Hari ini", time: "03:33", title: "pesan terakhir", body: "Jangan dijawab." },
    ],
    chat: [
      {
        id: "404",
        name: "404",
        day: "Malam ini",
        messages: [
          { id: "m1", from: "them", text: "Pesan pertama. Balas sebelum jam 3.", time: "23:59" },
          { id: "m2", from: "them", text: "Pesan kedua. Kamu terlambat.", time: "00:00" },
          { id: "m3", from: "them", text: "Pesan ketiga. Aku di kamar 404.", time: "03:33" },
        ],
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Baca chat 404", flag: "read:chat:404" },
    { id: "o2", text: "Baca catatan petunjuk", flag: "read:note:petunjuk" },
    { id: "o3", text: "Buka kalender", flag: "open:calendar" },
  ],
  evidence: [
    { flag: "read:chat:404", label: "Tiga pesan berurutan dari 404" },
    { flag: "read:note:petunjuk", label: "Pesan berikutnya hanya datang setelah dibalas" },
    { flag: "open:calendar", label: "Kalender: 'pesan terakhir, jangan dijawab'" },
  ],
  replyRounds: [
    {
      id: "l65a",
      prompt: "Pesan pertama menunggu balasan.",
      requires: ["read:chat:404"],
      options: [
        {
          id: "balas",
          text: "Balas: siapa kamu?",
          response: [{ id: "l65a1", from: "them", text: "Kamu membalas. Pesan berikutnya masuk.", }],
        },
        {
          id: "diam",
          text: "Diam.",
          response: [{ id: "l65a2", from: "them", text: "Kamu diam. Aku tunggu.", }],
        },
      ],
    },
    {
      id: "l65b",
      prompt: "Pesan ketiga masuk.",
      requires: ["reply:l65a:balas"],
      options: [
        {
          id: "jawab",
          text: "Jawab pesan ketiga.",
          response: [{ id: "l65b1", from: "them", text: "Semua pesan di atas dikirim olehmu sendiri.", }],
        },
        {
          id: "abaikan",
          text: "Abaikan, seperti kata kalender.",
          response: [{ id: "l65b2", from: "them", text: "Kamu tidak menjawab. Bagus. Itu tetap kamu." }],
        },
      ],
    },
  ],
  solution: { requires: ["read:chat:404", "read:note:petunjuk", "open:calendar"] },
  ending: {
    title: "Tengah Malam",
    body:
      "Pesan keempat masuk. Isinya: 'Semua pesan di atas dikirim olehmu sendiri. Kamu hanya lupa.' " +
      "Jam di layar menunjukkan 03:33.",
  },
  hints: [
    "Baca chat, catatan, dan kalender sebelum membalas.",
    "Kalender memberi peringatan tentang pesan terakhir.",
  ],
};

import type { LevelDef } from "../../engine/types";

/*
 * Level 71. Three people message at once; the order of investigation
 * changes which answers arrive.
 */
export const threeConversations: LevelDef = {
  id: "71",
  number: 71,
  chapter: 4,
  title: "Three Conversations",
  hook: "Tiga orang menulis bersamaan. Prioritaskan sebelum mereka berhenti.",
  owner: { name: "Kurnia S.", number: "0813 2244 8899" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel ketujuh puluh satu. Tiga pesan sekaligus.", time: "23:50" },
    { id: "s2", from: "them", text: "Masing-masing punya tenggat cerita.", time: "23:50" },
    { id: "s3", from: "them", text: "Kalau satu diabaikan, hasilnya bisa berubah.", time: "23:51" },
  ],
  homeApps: ["chat", "notes"],
  apps: {
    notes: [
      {
        id: "prioritas",
        title: "prioritas",
        date: "23:45",
        body: "Tiga orang butuh jawaban.\nPilih satu dulu, yang lain menunggu.\nTapi yang paling mendesak adalah yang menyebut kamar 404.",
      },
    ],
    chat: [
      {
        id: "rani",
        name: "Rani",
        day: "Hari ini",
        messages: [
          { id: "r1", from: "them", text: "Kamu di mana? Aku di depan kos.", time: "23:00" },
          { id: "r2", from: "them", text: "Gerbangnya terkunci.", time: "23:01" },
        ],
      },
      {
        id: "bayu",
        name: "Bayu",
        day: "Hari ini",
        messages: [
          { id: "b1", from: "them", text: "Aku kirim foto kamar 404.", time: "23:02" },
          { id: "b2", from: "them", text: "Balas cepat. Ada orang di dalam.", time: "23:03" },
        ],
      },
      {
        id: "404",
        name: "404",
        day: "Hari ini",
        messages: [
          { id: "x1", from: "them", text: "Pilih salah satu. Aku tunggu.", time: "23:04" },
        ],
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Baca chat Rani", flag: "read:chat:rani" },
    { id: "o2", text: "Baca chat Bayu", flag: "read:chat:bayu" },
    { id: "o3", text: "Baca chat 404", flag: "read:chat:404" },
  ],
  evidence: [
    { flag: "read:chat:rani", label: "Rani terkunci di luar gerbang" },
    { flag: "read:chat:bayu", label: "Bayu: ada orang di kamar 404" },
    { flag: "read:chat:404", label: "404 menunggu pilihan" },
  ],
  replyRounds: [
    {
      id: "l71",
      prompt: "Siapa yang kamu jawab pertama?",
      requires: ["read:chat:rani", "read:chat:bayu", "read:chat:404"],
      options: [
        {
          id: "bayu",
          text: "Bayu, karena menyebut kamar 404.",
          response: [{ id: "l71a", from: "them", text: "Bayu berhenti mengirim pesan. Kamu tidak tahu apa yang terjadi." }],
        },
        {
          id: "rani",
          text: "Rani, karena dia di luar gerbang.",
          response: [{ id: "l71b", from: "them", text: "Rani berhenti membalas. Gerbangnya tetap terkunci." }],
        },
        {
          id: "404",
          text: "404, karena dia menunggu.",
          response: [{ id: "l71c", from: "them", text: "Kamu memilih yang salah. Yang lain sudah berhenti." }],
        },
      ],
    },
  ],
  solution: { requires: ["read:chat:rani", "read:chat:bayu", "read:chat:404"] },
  ending: {
    title: "Dua Lainnya",
    body:
      "Dua percakapan berhenti. Yang tersisa hanya 404: 'Terima kasih sudah memilih. " +
      "Dua temanmu sudah masuk daftar penghuni.'",
  },
  hints: [
    "Catatan prioritas menyebut mana yang paling mendesak.",
    "Baca ketiga thread sebelum memilih.",
  ],
};

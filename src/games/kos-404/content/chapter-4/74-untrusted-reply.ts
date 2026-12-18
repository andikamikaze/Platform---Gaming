import type { LevelDef } from "../../engine/types";

/*
 * Level 74. Three replies, only one honest; the others close the conversation.
 */
export const untrustedReply: LevelDef = {
  id: "74",
  number: 74,
  chapter: 4,
  title: "Untrusted Reply",
  hook: "Tiga pilihan balasan, tidak semuanya jujur.",
  owner: { name: "Ratna S.", number: "0813 7788 1122" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel ketujuh puluh empat. Ada tiga balasan.", time: "01:35" },
    { id: "s2", from: "them", text: "Satu jujur, dua menutup percakapan.", time: "01:35" },
    { id: "s3", from: "them", text: "Aku tidak tahu mana yang mana.", time: "01:36" },
  ],
  homeApps: ["chat", "notes"],
  apps: {
    notes: [
      {
        id: "pilihan",
        title: "pilihan",
        date: "kemarin",
        body: "Tiga jawaban.\nHanya satu yang jujur.\nYang lain membuat pengirim berhenti.",
      },
    ],
    chat: [
      {
        id: "404",
        name: "404",
        day: "Malam ini",
        messages: [
          { id: "m1", from: "them", text: "Aku punya informasi soal kamar 404.", time: "01:20" },
          { id: "m2", from: "them", text: "Tapi hanya kalau kamu jawab dengan benar.", time: "01:21" },
        ],
      },
    ],
  },
  triggers: [
    {
      whenFlag: "reply:l74:jujur",
      do: [{ type: "message", text: "Bagus. Informasinya: kamar 404 ada di lantai 4, di belakang kamar 07.", id: "t74a" }],
    },
    {
      whenFlag: "reply:l74:ragu",
      do: [{ type: "message", text: "Kamu ragu. Aku berhenti.", id: "t74b" }],
    },
    {
      whenFlag: "reply:l74:menyuruh",
      do: [{ type: "message", text: "Kamu menyuruhku. Aku tidak suka diperintah.", id: "t74c" }],
    },
  ],
  replyRounds: [
    {
      id: "l74",
      prompt: "Bagaimana kamu menjawab 404?",
      requires: ["read:chat:404"],
      options: [
        { id: "jujur", text: "Aku tidak tahu siapa kamu. Tolong jelaskan." },
        { id: "ragu", text: "Mungkin kamu benar. Aku tunggu." },
        { id: "menyuruh", text: "Kamu harus kasih informasinya sekarang." },
      ],
    },
  ],
  objectives: [
    { id: "o1", text: "Baca chat 404", flag: "read:chat:404" },
    { id: "o2", text: "Baca catatan pilihan", flag: "read:note:pilihan" },
  ],
  evidence: [
    { flag: "read:chat:404", label: "404 menawarkan informasi dengan syarat" },
    { flag: "read:note:pilihan", label: "Hanya satu balasan yang jujur" },
  ],
  solution: { requires: ["read:chat:404", "read:note:pilihan"] },
  ending: {
    title: "Jawaban Keempat",
    body:
      "404 mengirim pilihan keempat, yang tidak pernah ada di daftar: " +
      "'Kamu sudah menjawab sebelumnya. Kamu lupa.'",
  },
  hints: [
    "Balasan yang jujur mengakui ketidaktahuan.",
    "Dua balasan lain membuat pengirim berhenti.",
  ],
};

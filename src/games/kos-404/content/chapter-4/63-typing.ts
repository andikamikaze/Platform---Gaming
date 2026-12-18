import type { LevelDef } from "../../engine/types";

/*
 * Level 63. A contact that keeps typing and never sends anything.
 */
export const typing: LevelDef = {
  id: "63",
  number: 63,
  chapter: 4,
  title: "Typing...",
  hook: "Indikator mengetik menyala tiga puluh tiga menit, tanpa satu pesan pun.",
  owner: { name: "Farhan A.", number: "0857 3320 1188" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel keenam puluh tiga. Satu kontak terus mengetik.", time: "03:40" },
    { id: "s2", from: "them", text: "Tapi tidak pernah mengirim.", time: "03:40" },
    { id: "s3", from: "them", text: "Kamu harus memutuskan kapan membalas.", time: "03:41" },
  ],
  homeApps: ["chat", "notes"],
  apps: {
    notes: [
      {
        id: "indikator",
        title: "indikator",
        date: "03:36",
        body: "Indikator mengetik menyala 33 menit.\nTidak ada pesan.\nKalau aku balas, dia berhenti. Kalau aku diam, dia terus.",
      },
    ],
    chat: [
      {
        id: "404",
        name: "404",
        typing: true,
        day: "Malam ini",
        messages: [
          { id: "m1", from: "them", text: "...", time: "03:03" },
          { id: "m2", from: "system", text: "Indikator mengetik menyala 33 menit.", time: "03:36" },
        ],
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Baca chat 404", flag: "read:chat:404" },
    { id: "o2", text: "Baca catatan indikator", flag: "read:note:indikator" },
  ],
  evidence: [
    { flag: "read:chat:404", label: "Kontak 404 mengetik tanpa mengirim" },
    { flag: "read:note:indikator", label: "Mengetik 33 menit, berhenti hanya jika dibalas" },
  ],
  replyRounds: [
    {
      id: "l63",
      prompt: "Kapan kamu membalas?",
      requires: ["read:chat:404", "read:note:indikator"],
      options: [
        {
          id: "balas",
          text: "Balas sekarang: siapa ini?",
          response: [{ id: "l63a", from: "them", text: "Akhirnya kamu membalas." }],
        },
        {
          id: "diam",
          text: "Diam dan biarkan dia mengetik.",
          response: [{ id: "l63b", from: "them", text: "Kamu sabar. Aku suka." }],
        },
      ],
    },
  ],
  solution: { requires: ["read:chat:404", "read:note:indikator"] },
  ending: {
    title: "Terkirim",
    body:
      "Indikator mengetik berhenti. Satu pesan masuk: 'Maaf, lama. Aku harus mengetiknya pelan-pelan.' " +
      "Pesan berikutnya: namamu.",
  },
  hints: [
    "Indikator mengetik bukan pesan.",
    "Catatan menjelaskan kapan indikator berhenti.",
  ],
};

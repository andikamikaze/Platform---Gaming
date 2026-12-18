import type { LevelDef } from "../../engine/types";

/*
 * Level 35. A chat export is missing pieces; screenshots and drafts fill the
 * gap.
 */
export const brokenConversation: LevelDef = {
  id: "35",
  number: 35,
  chapter: 2,
  title: "Broken Conversation",
  hook: "Ekspor chat bolong. Susun dari screenshot dan draft balasan.",
  owner: { name: "Putri A.", number: "0856 2200 9988" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel ketiga puluh lima. Ekspor chat-nya rusak.", time: "01:50" },
    { id: "s2", from: "them", text: "Ada screenshot lama dan draft balasan di catatan.", time: "01:50" },
    { id: "s3", from: "them", text: "Susun ulang percakapannya.", time: "01:51" },
  ],
  homeApps: ["files", "notes"],
  apps: {
    files: [
      {
        id: "chat_export",
        name: "chat_export.dat",
        kind: "system",
        size: "3 KB",
        sets: ["restore:chat"],
        fragments: [
          "Aku tidak akan bicara di grup.",
          "Nomor 404 yang mengirim pesan itu.",
          "Kalau aku hilang, buka folder Arsip.",
          "Jangan percaya siapa pun yang mengaku aku.",
        ],
      },
    ],
    notes: [
      {
        id: "screenshot",
        title: "screenshot",
        date: "kemarin",
        body:
          "Screenshot lama, chat terpotong:\n\n\"...jangan percaya nomor 404...\"\n\"...aku akan kirim ekspornya...\"\n\"...kalau rusak, susun sendiri...\"",
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Pulihkan ekspor chat", flag: "restore:chat" },
    { id: "o2", text: "Baca catatan screenshot", flag: "read:note:screenshot" },
  ],
  evidence: [
    { flag: "restore:chat", label: "Chat pulih: 'jangan percaya siapa pun yang mengaku aku'" },
    { flag: "read:note:screenshot", label: "Screenshot: 'jangan percaya nomor 404'" },
  ],
  solution: { requires: ["restore:chat", "read:note:screenshot"] },
  ending: {
    title: "Percakapan Baru",
    body:
      "Ekspor chat yang dipulihkan bertambah satu baris di akhir, dari nomor 404: " +
      "'Kamu menyusunnya dengan benar. Sayang, urutannya bukan milikmu.'",
  },
  hints: [
    "Buka file chat_export.dat dan susun potongannya.",
    "Urutan yang benar mengikuti alur: tidak bicara, nomor 404, folder arsip, jangan percaya.",
  ],
};

import type { LevelDef } from "../../engine/types";

/*
 * Level 61. Two phones hold the same chat with one event missing on one side.
 */
export const parallelPhone: LevelDef = {
  id: "61",
  number: 61,
  chapter: 4,
  title: "Parallel Phone",
  hook: "Dua ponsel, chat yang sama, satu kejadian yang hilang.",
  owner: { name: "Dika S.", number: "0812 5501 2200" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel keenam puluh satu. Ada dua ponsel di satu akun.", time: "01:20" },
    { id: "s2", from: "them", text: "Chat dengan orang yang sama ada di keduanya.", time: "01:20" },
    { id: "s3", from: "them", text: "Isinya beda di satu jam. Bandingkan.", time: "01:21" },
  ],
  homeApps: ["chat", "notes"],
  apps: {
    notes: [
      {
        id: "dua_ponsel",
        title: "dua ponsel",
        date: "kemarin",
        body: "Aku punya dua ponsel.\nChat Dita ada di keduanya.\nIsinya beda di jam 03:15.",
      },
    ],
    chat: [
      {
        id: "ponsel_a",
        name: "Dita (Ponsel A)",
        day: "Malam itu",
        messages: [
          { id: "a1", from: "them", text: "Aku di kamar.", time: "03:10" },
          { id: "a2", from: "me", text: "Aku juga.", time: "03:12" },
          { id: "a3", from: "them", text: "Aku keluar dulu.", time: "03:15" },
          { id: "a4", from: "me", text: "Ke mana?", time: "03:16" },
        ],
      },
      {
        id: "ponsel_b",
        name: "Dita (Ponsel B)",
        day: "Malam itu",
        messages: [
          { id: "b1", from: "them", text: "Aku di kamar.", time: "03:10" },
          { id: "b2", from: "me", text: "Aku juga.", time: "03:12" },
          { id: "b3", from: "them", text: "Aku masih di kamar.", time: "03:15" },
          { id: "b4", from: "them", text: "Ada yang keluar dari kamar. Bukan aku.", time: "03:16" },
        ],
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Baca chat di Ponsel A", flag: "read:chat:ponsel_a" },
    { id: "o2", text: "Baca chat di Ponsel B", flag: "read:chat:ponsel_b" },
    { id: "o3", text: "Baca catatan dua ponsel", flag: "read:note:dua_ponsel" },
  ],
  evidence: [
    { flag: "read:chat:ponsel_a", label: "Ponsel A: 'Aku keluar dulu' 03:15" },
    { flag: "read:chat:ponsel_b", label: "Ponsel B: 'Aku masih di kamar' 03:15" },
    { flag: "read:note:dua_ponsel", label: "Pemilik sadar isinya berbeda" },
  ],
  solution: { requires: ["read:chat:ponsel_a", "read:chat:ponsel_b", "read:note:dua_ponsel"] },
  ending: {
    title: "Ponsel Ketiga",
    body:
      "Chat itu tersinkron ke ponsel ketiga. Di sana, jam 03:15 berisi dua pesan sekaligus: " +
      "'Aku keluar dulu' dan 'Aku masih di kamar.'",
  },
  hints: [
    "Bandingkan pesan pada jam yang sama di kedua thread.",
    "Satu ponsel mencatat kejadian yang tidak ada di ponsel lain.",
  ],
};

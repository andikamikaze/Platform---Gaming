import type { LevelDef } from "../../engine/types";

/*
 * Level 98. Every contact types at once; the first sender must be identified.
 */
export const everyoneTyping: LevelDef = {
  id: "98",
  number: 98,
  chapter: 5,
  title: "Everyone Is Typing",
  hook: "Semua kontak mengetik bersamaan. Siapa yang pertama?",
  owner: { name: "Arsip: Kontak", number: "---" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel kesembilan puluh delapan. Semua kontak mengetik.", time: "03:30" },
    { id: "s2", from: "them", text: "Pesan masuk berlapis dengan potongan berbeda.", time: "03:30" },
    { id: "s3", from: "them", text: "Susun urutannya untuk tahu siapa yang pertama.", time: "03:31" },
  ],
  homeApps: ["chat", "notes"],
  apps: {
    notes: [
      {
        id: "urutan",
        title: "urutan",
        date: "kemarin",
        body: "Mereka mengetik bersamaan.\nYang pertama mengirim pesan misterius: 404.\nUrutan pesan: 404, Rani, Bayu, Sari.",
      },
    ],
    chat: [
      {
        id: "404",
        name: "404",
        typing: true,
        day: "Malam ini",
        messages: [{ id: "x1", from: "them", text: "Aku yang pertama.", time: "03:33" }],
      },
      {
        id: "rani",
        name: "Rani",
        typing: true,
        day: "Malam ini",
        messages: [{ id: "r1", from: "them", text: "Aku yang kedua.", time: "03:34" }],
      },
      {
        id: "bayu",
        name: "Bayu",
        typing: true,
        day: "Malam ini",
        messages: [{ id: "b1", from: "them", text: "Aku yang ketiga.", time: "03:35" }],
      },
      {
        id: "sari",
        name: "Sari",
        typing: true,
        day: "Malam ini",
        messages: [{ id: "s1", from: "them", text: "Aku yang keempat.", time: "03:36" }],
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Baca thread 404", flag: "read:chat:404" },
    { id: "o2", text: "Baca thread Rani", flag: "read:chat:rani" },
    { id: "o3", text: "Baca catatan urutan", flag: "read:note:urutan" },
  ],
  evidence: [
    { flag: "read:chat:404", label: "404 mengaku yang pertama" },
    { flag: "read:chat:rani", label: "Rani mengaku yang kedua" },
    { flag: "read:note:urutan", label: "Urutan: 404, Rani, Bayu, Sari" },
  ],
  solution: { requires: ["read:chat:404", "read:note:urutan"] },
  ending: {
    title: "Semua Mengetik",
    body:
      "Keempat thread menampilkan 'sedang mengetik...'. Lalu serentak berhenti. " +
      "Di layar muncul: 'Kamu yang pertama.'",
  },
  hints: [
    "Semua thread menampilkan indikator mengetik.",
    "Catatan berisi urutan yang benar.",
  ],
};

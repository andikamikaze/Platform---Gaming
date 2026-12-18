import type { LevelDef } from "../../engine/types";

/*
 * Level 96. A digital assistant that answers automatically, tied to the files
 * the player opens.
 */
export const silentAssistant: LevelDef = {
  id: "96",
  number: 96,
  chapter: 5,
  title: "The Silent Assistant",
  hook: "Asisten digital yang menjawab otomatis saat file tertentu dibuka.",
  owner: { name: "Asisten", number: "---" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel kesembilan puluh enam. Ada asisten digital.", time: "03:00" },
    { id: "s2", from: "them", text: "Dia menjawab otomatis untuk file tertentu.", time: "03:00" },
    { id: "s3", from: "them", text: "Cari hubungan antara jawaban dan file.", time: "03:01" },
  ],
  homeApps: ["chat", "files"],
  apps: {
    chat: [
      {
        id: "asisten",
        name: "Asisten",
        day: "Malam ini",
        messages: [
          { id: "a1", from: "them", text: "Halo. Aku asisten digital.", time: "03:00" },
          { id: "a2", from: "them", text: "Aku merespons otomatis saat kamu membuka file tertentu.", time: "03:01" },
          { id: "a3", from: "them", text: "Kamu membuka file 3 kali. Aku merespons 3 kali.", time: "03:33" },
        ],
      },
    ],
    files: [
      {
        id: "respons",
        name: "respons_asisten.txt",
        kind: "text",
        size: "1 KB",
        body:
          "file: arsip_7_ponsel.txt -> respons: 'Kamu sudah dekat.'\n" +
          "file: fragmen_suara.dat -> respons: 'Kamu mendengarnya.'\n" +
          "file: folder_000.txt -> respons: 'Jangan dibuka.'",
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Baca chat asisten", flag: "read:chat:asisten" },
    { id: "o2", text: "Buka daftar respons", flag: "open:file:respons" },
  ],
  evidence: [
    { flag: "read:chat:asisten", label: "Asisten merespons tiga kali" },
    { flag: "open:file:respons", label: "Respons terikat pada tiga file arsip" },
  ],
  solution: { requires: ["read:chat:asisten", "open:file:respons"] },
  ending: {
    title: "Asisten Bisu",
    body:
      "Asisten itu berhenti merespons. Lalu satu respons terakhir muncul: 'Sekarang giliranmu.'",
  },
  hints: [
    "Bandingkan file yang disebut di daftar respons dengan arsip yang sudah kamu buka.",
    "Asisten tidak menjawab sembarang file.",
  ],
};

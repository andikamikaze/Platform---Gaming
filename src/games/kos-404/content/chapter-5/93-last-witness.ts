import type { LevelDef } from "../../engine/types";

/*
 * Level 93. Three testimonies about room 404, none fully honest.
 */
export const lastWitness: LevelDef = {
  id: "93",
  number: 93,
  chapter: 5,
  title: "The Last Witness",
  hook: "Tiga saksi, tiga cerita, tidak ada yang sepenuhnya jujur.",
  owner: { name: "Arsip: Saksi", number: "---" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel kesembilan puluh tiga. Tiga kesaksian tentang kamar 404.", time: "01:40" },
    { id: "s2", from: "them", text: "Tidak ada satu pun yang sepenuhnya jujur.", time: "01:40" },
    { id: "s3", from: "them", text: "Bandingkan dengan arsip sebelumnya.", time: "01:41" },
  ],
  homeApps: ["chat", "notes"],
  apps: {
    chat: [
      {
        id: "saksi1",
        name: "Saksi 1",
        day: "Malam itu",
        messages: [
          { id: "a1", from: "them", text: "Kamar 404 terkunci. Aku tidak pernah masuk.", time: "03:40" },
          { id: "a2", from: "them", text: "Tapi aku melihatmu keluar dari sana.", time: "03:41" },
        ],
      },
      {
        id: "saksi2",
        name: "Saksi 2",
        day: "Malam itu",
        messages: [
          { id: "b1", from: "them", text: "Pintu 404 terbuka sepanjang malam.", time: "03:42" },
          { id: "b2", from: "them", text: "Aku tidak melihat siapa pun.", time: "03:43" },
        ],
      },
      {
        id: "saksi3",
        name: "Saksi 3",
        day: "Malam itu",
        messages: [
          { id: "c1", from: "them", text: "Tidak ada kamar 404.", time: "03:44" },
          { id: "c2", from: "them", text: "Aku sudah tinggal di sini sepuluh tahun.", time: "03:45" },
        ],
      },
    ],
    notes: [
      {
        id: "bandingkan",
        title: "bandingkan",
        date: "kemarin",
        body:
          "Saksi 1: terkunci, tapi melihatku keluar.\nSaksi 2: terbuka, tidak melihat siapa pun.\nSaksi 3: kamar tidak ada.\n\nSemuanya menyebut kamar 404 dengan cara berbeda.",
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Baca kesaksian 1", flag: "read:chat:saksi1" },
    { id: "o2", text: "Baca kesaksian 2", flag: "read:chat:saksi2" },
    { id: "o3", text: "Baca kesaksian 3", flag: "read:chat:saksi3" },
  ],
  evidence: [
    { flag: "read:chat:saksi1", label: "Saksi 1: terkunci, tapi melihatmu keluar" },
    { flag: "read:chat:saksi2", label: "Saksi 2: terbuka, tidak melihat siapa pun" },
    { flag: "read:chat:saksi3", label: "Saksi 3: kamar 404 tidak ada" },
    { flag: "read:note:bandingkan", label: "Ketiganya menyebut kamar 404 dengan cara berbeda" },
  ],
  solution: { requires: ["read:chat:saksi1", "read:chat:saksi2", "read:chat:saksi3"] },
  ending: {
    title: "Saksi Keempat",
    body:
      "Sebuah kesaksian keempat muncul, tanpa nama: 'Aku tidak berbohong. Aku hanya lupa " +
      "bahwa aku pernah menjadi mereka.'",
  },
  hints: [
    "Baca ketiga kesaksian, lalu catatan perbandingan.",
    "Ketiganya melihat kamar 404, tapi menyebut hal berbeda.",
  ],
};

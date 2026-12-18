import type { LevelDef } from "../../engine/types";

/*
 * Level 72. Two witnesses, two recordings, only one testimony matches the
 * evidence.
 */
export const twoTruths: LevelDef = {
  id: "72",
  number: 72,
  chapter: 4,
  title: "Two Truths",
  hook: "Dua saksi untuk peristiwa yang sama. Hanya satu yang cocok.",
  owner: { name: "Della M.", number: "0857 6655 0099" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel ketujuh puluh dua. Dua saksi, satu peristiwa.", time: "02:30" },
    { id: "s2", from: "them", text: "Keduanya punya rekaman. Salah satu bohong.", time: "02:30" },
    { id: "s3", from: "them", text: "Cocokkan pesan, rekaman, dan detail foto.", time: "02:31" },
  ],
  homeApps: ["chat", "voicemail", "notes"],
  apps: {
    chat: [
      {
        id: "saksi_a",
        name: "Saksi A",
        day: "Malam itu",
        messages: [
          { id: "a1", from: "them", text: "Aku melihat pintu 404 terbuka jam 03:03.", time: "03:40" },
          { id: "a2", from: "them", text: "Ada dua orang masuk.", time: "03:41" },
        ],
      },
      {
        id: "saksi_b",
        name: "Saksi B",
        day: "Malam itu",
        messages: [
          { id: "b1", from: "them", text: "Pintu 404 tertutup sepanjang malam.", time: "03:42" },
          { id: "b2", from: "them", text: "Tidak ada yang masuk.", time: "03:43" },
        ],
      },
    ],
    voicemail: [
      {
        id: "va",
        from: "Saksi A",
        duration: "0:12",
        lines: ["Aku di koridor...", "pintunya terbuka...", "dua orang..."],
      },
      {
        id: "vb",
        from: "Saksi B",
        duration: "0:12",
        lines: ["Aku di koridor...", "pintunya tertutup...", "tidak ada orang..."],
      },
    ],
    notes: [
      {
        id: "kesaksian",
        title: "kesaksian",
        date: "kemarin",
        body: "Hanya satu yang cocok dengan semua bukti.\nFoto koridor diambil 03:03.\nDi foto itu pintu 404 TERBUKA.",
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Baca chat Saksi A", flag: "read:chat:saksi_a" },
    { id: "o2", text: "Baca chat Saksi B", flag: "read:chat:saksi_b" },
    { id: "o3", text: "Putar rekaman Saksi A", flag: "hear:voicemail:va" },
    { id: "o4", text: "Putar rekaman Saksi B", flag: "hear:voicemail:vb" },
  ],
  evidence: [
    { flag: "read:chat:saksi_a", label: "Saksi A: pintu terbuka, dua orang masuk" },
    { flag: "read:chat:saksi_b", label: "Saksi B: pintu tertutup sepanjang malam" },
    { flag: "hear:voicemail:va", label: "Rekaman A mendukung kesaksiannya" },
    { flag: "hear:voicemail:vb", label: "Rekaman B mendukung kesaksiannya" },
    { flag: "read:note:kesaksian", label: "Foto 03:03 menunjukkan pintu terbuka" },
  ],
  solution: { requires: ["hear:voicemail:va", "hear:voicemail:vb", "read:note:kesaksian"] },
  ending: {
    title: "Saksi Ketiga",
    body:
      "Sebuah rekaman ketiga muncul, tanpa nama. Suaramu sendiri: 'Aku yang membuka pintu. " +
      "Aku yang bilang pintunya tertutup.'",
  },
  hints: [
    "Bandingkan kedua kesaksian dengan catatan foto.",
    "Putar kedua rekaman untuk melihat mana yang konsisten.",
  ],
};

import type { LevelDef } from "../../engine/types";

/*
 * Level 86. A phone without a SIM card that keeps receiving messages.
 */
export const noSimCard: LevelDef = {
  id: "86",
  number: 86,
  chapter: 5,
  title: "No SIM Card",
  hook: "Tanpa kartu SIM, pesan tetap masuk.",
  owner: { name: "Ponsel Tanpa SIM", number: "---" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel kedelapan puluh enam. Tidak ada kartu SIM.", time: "02:50" },
    { id: "s2", from: "them", text: "Tapi pesannya masuk terus.", time: "02:50" },
    { id: "s3", from: "them", text: "Dari mana datangnya?", time: "02:51" },
  ],
  homeApps: ["chat", "files", "notes"],
  apps: {
    chat: [
      {
        id: "404",
        name: "404",
        day: "Malam ini",
        messages: [
          { id: "m1", from: "them", text: "Ponsel ini tidak punya SIM. Tapi kamu bisa chat.", time: "02:33" },
          { id: "m2", from: "them", text: "Aku mengirim lewat Wi-Fi lokal.", time: "02:34" },
        ],
      },
    ],
    files: [
      {
        id: "jaringan",
        name: "jaringan.txt",
        kind: "system",
        size: "1 KB",
        body: "tidak ada SIM\nWi-Fi: KAMAR404\npesan dikirim lewat Wi-Fi lokal\nIP: 10.4.0.4",
      },
    ],
    notes: [
      {
        id: "sim",
        title: "sim",
        date: "kemarin",
        body: "Aku menemukan ponsel ini tanpa SIM.\nPesan tetap masuk.\nBerarti pengirimnya ada di jaringan yang sama.",
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Baca chat 404", flag: "read:chat:404" },
    { id: "o2", text: "Buka file jaringan", flag: "open:file:jaringan" },
    { id: "o3", text: "Baca catatan sim", flag: "read:note:sim" },
  ],
  evidence: [
    { flag: "read:chat:404", label: "404 mengirim lewat Wi-Fi lokal" },
    { flag: "open:file:jaringan", label: "Wi-Fi KAMAR404, IP 10.4.0.4" },
    { flag: "read:note:sim", label: "Pengirim ada di jaringan yang sama" },
  ],
  solution: { requires: ["read:chat:404", "open:file:jaringan", "read:note:sim"] },
  ending: {
    title: "Kartu Hilang",
    body:
      "Slot SIM ponsel itu kosong, tapi daftar Wi-Fi menampilkan perangkat baru: 'SIM-404'. " +
      "Kekuatan sinyalnya penuh.",
  },
  hints: [
    "Pesan tidak harus lewat operator.",
    "Lihat nama Wi-Fi dan IP di file jaringan.",
  ],
};

import type { LevelDef } from "../../engine/types";

/*
 * Level 83. Ten recordings cut into five fragments; assemble one message.
 */
export const fragmentsOfVoice: LevelDef = {
  id: "83",
  number: 83,
  chapter: 5,
  title: "Fragments of Voice",
  hook: "Sepuluh rekaman, lima potongan, satu pesan.",
  owner: { name: "Arsip: 10 Rekaman", number: "---" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel kedelapan puluh tiga. Sepuluh rekaman dari ponsel berbeda.", time: "01:20" },
    { id: "s2", from: "them", text: "Semuanya potongan kalimat yang sama.", time: "01:20" },
    { id: "s3", from: "them", text: "Susun sampai utuh.", time: "01:21" },
  ],
  homeApps: ["files", "notes"],
  apps: {
    files: [
      {
        id: "fragmen",
        name: "fragmen_suara.dat",
        kind: "audio",
        size: "33 KB",
        sets: ["restore:suara"],
        fragments: [
          "Kamu yang mendengar ini",
          "adalah penghuni kedelapan",
          "kamar 404 menunggumu",
          "jangan matikan lampu",
          "sampai kami datang",
        ],
      },
    ],
    notes: [
      {
        id: "instruksi",
        title: "instruksi",
        date: "kemarin",
        body: "Sepuluh rekaman dipecah jadi lima potongan.\nSusun dari yang paling awal.\nKalau benar, suaranya menyatu.",
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Pulihkan fragmen suara", flag: "restore:suara" },
    { id: "o2", text: "Baca catatan instruksi", flag: "read:note:instruksi" },
  ],
  evidence: [
    { flag: "restore:suara", label: "Pesan utuh: 'Kamu yang mendengar ini adalah penghuni kedelapan...'" },
    { flag: "read:note:instruksi", label: "Lima potongan harus disusun dari awal" },
  ],
  solution: { requires: ["restore:suara", "read:note:instruksi"] },
  ending: {
    title: "Suara Kedelapan",
    body:
      "Semua rekaman bergabung menjadi satu suara. Bukan suara orang lain: suaramu, " +
      "direkam dari dalam kamar 404.",
  },
  hints: [
    "Buka fragmen_suara.dat lalu susun dari kalimat paling awal.",
    "Urutan yang masuk akal: subjek, identitas, tujuan, peringatan, penutup.",
  ],
};

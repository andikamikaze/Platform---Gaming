import type { LevelDef } from "../../engine/types";

/*
 * Level 69. Battery at 1%: pick the file that matters before the phone dies.
 */
export const batteryAtOne: LevelDef = {
  id: "69",
  number: 69,
  chapter: 4,
  title: "Battery at 1%",
  hook: "Baterai tinggal 1%. Hanya satu file yang bisa dibuka.",
  owner: { name: "Vira A.", number: "0812 3377 1200" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel keenam puluh sembilan. Baterainya 1%.", time: "03:32" },
    { id: "s2", from: "them", text: "Pemilik mengirim pesan terakhir sebelum mati.", time: "03:32" },
    { id: "s3", from: "them", text: "Pilih file yang paling penting.", time: "03:33" },
  ],
  homeApps: ["chat", "files", "notes"],
  apps: {
    chat: [
      {
        id: "baterai",
        name: "404",
        day: "Malam ini",
        messages: [
          { id: "b1", from: "them", text: "Baterai 1%. Pilih satu file.", time: "03:32" },
          { id: "b2", from: "them", text: "Yang penting, bukan yang menarik.", time: "03:33" },
        ],
      },
    ],
    files: [
      {
        id: "penting",
        name: "penting.txt",
        kind: "text",
        size: "1 KB",
        body: "Kalau kamu baca ini, aku sudah keluar.\nJangan cari aku di kamar 404.",
      },
      { id: "jebakan", name: "jebakan.txt", kind: "text", size: "1 KB", body: "Kamu memilih yang salah.\nBaterai habis." },
      {
        id: "baterai_log",
        name: "baterai.log",
        kind: "system",
        size: "1 KB",
        body: "03:33 sisa baterai 1%\n03:34 sisa baterai 0% (perkiraan)",
      },
    ],
    notes: [
      {
        id: "prioritas",
        title: "prioritas",
        date: "03:30",
        body: "Buka file bernama penting.txt.\nYang lain jebakan.\nAku menamainya sendiri.",
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Baca chat 404", flag: "read:chat:baterai" },
    { id: "o2", text: "Buka file penting", flag: "open:file:penting" },
    { id: "o3", text: "Baca catatan prioritas", flag: "read:note:prioritas" },
  ],
  evidence: [
    { flag: "read:chat:baterai", label: "'Baterai 1%. Pilih satu file.'" },
    { flag: "open:file:penting", label: "penting.txt: 'Jangan cari aku di kamar 404'" },
    { flag: "read:note:prioritas", label: "File penting dinamai sendiri oleh pemilik" },
  ],
  solution: { requires: ["read:chat:baterai", "open:file:penting"] },
  ending: {
    title: "Baterai Habis",
    body:
      "Layar mati. Saat kamu menyalakannya lagi, baterai penuh 100%, dan satu file baru ada: " +
      "'kamu.txt', berisi namamu.",
  },
  hints: [
    "Catatan prioritas menyebut file yang harus dibuka.",
    "Nama file penting disebut langsung di catatan.",
  ],
};

import type { LevelDef } from "../../engine/types";

/*
 * Level 99. Every archive line points to one sender.
 */
export const originalSender: LevelDef = {
  id: "99",
  number: 99,
  chapter: 5,
  title: "The Original Sender",
  hook: "Semua arsip dihubungkan, dan pengirim aslinya punya nomor yang kamu kenal.",
  owner: { name: "Arsip: Pengirim", number: "---" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel kesembilan puluh sembilan. Semua arsip digabung.", time: "03:30" },
    { id: "s2", from: "them", text: "Susun kronologi dan temukan pengirim aslinya.", time: "03:30" },
    { id: "s3", from: "them", text: "Aku sudah menyelidiki 98 kasus. Ini yang terakhir sebelum final.", time: "03:31" },
  ],
  homeApps: ["notes", "files", "contacts"],
  apps: {
    notes: [
      {
        id: "kronologi",
        title: "kronologi",
        date: "03:33",
        body:
          "Ponsel 1: Rani di kamar 07.\nPonsel 2: draft di depan kamar 404.\nPonsel 3: cermin.\nPonsel 4: 12 panggilan.\nPonsel 5: voicemail 0333.\n...\nSemua pengirim memakai nomor 0812 4040 4040.\nNomor itu menerima pesan pertama dari nomor pemain.",
      },
    ],
    files: [
      {
        id: "pemilik_pertama",
        name: "pemilik_pertama.txt",
        kind: "text",
        size: "404 B",
        body: "Pemilik ponsel pertama: pengunjung ke-1.\nNamanya dihapus dari semua arsip.\nYang tersisa hanya nomornya.",
      },
    ],
    contacts: [
      {
        id: "404",
        name: "404",
        number: "0812 4040 4040",
        note: "Pengirim asli? Ada di semua kronologi.",
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Baca kronologi", flag: "read:note:kronologi" },
    { id: "o2", text: "Buka pemilik pertama", flag: "open:file:pemilik_pertama" },
    { id: "o3", text: "Buka kontak 404", flag: "read:contact:404" },
  ],
  evidence: [
    { flag: "read:note:kronologi", label: "Semua pengirim memakai nomor 0812 4040 4040" },
    { flag: "open:file:pemilik_pertama", label: "Pemilik pertama: pengunjung ke-1, namanya dihapus" },
    { flag: "read:contact:404", label: "404 ada di semua kronologi" },
  ],
  solution: { requires: ["read:note:kronologi", "open:file:pemilik_pertama", "read:contact:404"] },
  ending: {
    title: "Pengirim Asli",
    body:
      "Kronologi berakhir di satu baris: 'Pengirim asli: nomor ini.' " +
      "Nomor yang ditampilkan adalah nomormu.",
  },
  hints: [
    "Cari nomor yang sama di semua kronologi.",
    "Pemilik pertama punya nomor yang sama dengan pengirim.",
  ],
};

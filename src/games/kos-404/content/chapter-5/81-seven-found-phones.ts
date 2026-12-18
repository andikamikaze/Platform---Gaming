import type { LevelDef } from "../../engine/types";

/*
 * Level 81. Seven phone archives; each clue is meaningless alone.
 */
export const sevenFoundPhones: LevelDef = {
  id: "81",
  number: 81,
  chapter: 5,
  title: "Seven Found Phones",
  hook: "Tujuh arsip ponsel, satu petunjuk dari masing-masing.",
  owner: { name: "Arsip: 7 Ponsel", number: "---" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel kedelapan puluh satu. Ini arsip, bukan satu ponsel.", time: "03:30" },
    { id: "s2", from: "them", text: "Tujuh ponsel yang pernah kamu selidiki.", time: "03:30" },
    { id: "s3", from: "them", text: "Setiap ponsel menyimpan satu petunjuk. Gabungkan.", time: "03:31" },
  ],
  homeApps: ["files", "notes", "gallery"],
  apps: {
    files: [
      {
        id: "arsip",
        name: "arsip_7_ponsel.txt",
        kind: "text",
        size: "2 KB",
        body:
          "Ponsel 1 (Dimas)  : Rani tidur di kasur.\nPonsel 2 (Nayla)  : draft di depan kamar 404.\nPonsel 3 (Sena)   : bayangan di cermin.\nPonsel 4 (Gilang) : 12 panggilan dari kamar 07.\nPonsel 5 (Ari)    : voicemail 0333.\nPonsel 6 (Fajar)  : Mama mengirim tiap 03:33.\nPonsel 7 (Intan)  : rekaman 7 detik.",
      },
    ],
    notes: [
      {
        id: "gabungan",
        title: "gabungan",
        date: "kemarin",
        body: "Semua ponsel menyebut satu gedung: Kos Melati 4.\nSatu kamar muncul di semuanya: 404.",
      },
    ],
    gallery: [
      {
        id: "gabungan",
        title: "gabungan.jpg",
        date: "03:33",
        art: "room-mirror",
        caption: "Gabungan foto dari tujuh ponsel.",
        hotspots: [
          {
            id: "pola",
            x: 30,
            y: 20,
            w: 40,
            h: 40,
            label: "Pola",
            caption: "Setiap foto punya bayangan di posisi yang sama.",
          },
        ],
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Buka arsip tujuh ponsel", flag: "open:file:arsip" },
    { id: "o2", text: "Baca catatan gabungan", flag: "read:note:gabungan" },
    { id: "o3", text: "Periksa pola di foto gabungan", flag: "hotspot:pola" },
  ],
  evidence: [
    { flag: "open:file:arsip", label: "Tujuh petunjuk dari tujuh ponsel" },
    { flag: "read:note:gabungan", label: "Semua menunjuk Kos Melati 4, kamar 404" },
    { flag: "hotspot:pola", label: "Bayangan yang sama di setiap foto" },
  ],
  solution: { requires: ["open:file:arsip", "read:note:gabungan", "hotspot:pola"] },
  ending: {
    title: "Ponsel Kedelapan",
    body:
      "Arsip menampilkan ponsel kedelapan, tanpa nama pemilik. Di galerinya hanya ada satu foto: " +
      "kamu, sedang membaca arsip ini.",
  },
  hints: [
    "Setiap ponsel menyebut satu hal; cari yang berulang.",
    "Ketuk bagian tengah foto gabungan.",
  ],
};

import type { LevelDef } from "../../engine/types";

/*
 * Level 89. Many photos share one piece; assembled, they show the inside of
 * room 404.
 */
export const originalImage: LevelDef = {
  id: "89",
  number: 89,
  chapter: 5,
  title: "Original Image",
  hook: "Banyak foto punya potongan yang sama. Gabungkan.",
  owner: { name: "Arsip: Gambar", number: "---" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel kedelapan puluh sembilan. Semua foto punya bagian yang sama.", time: "02:00" },
    { id: "s2", from: "them", text: "Gabungkan potongannya.", time: "02:00" },
    { id: "s3", from: "them", text: "Hasilnya satu gambar utuh.", time: "02:01" },
  ],
  homeApps: ["gallery", "files"],
  apps: {
    files: [
      {
        id: "potongan",
        name: "potongan.dat",
        kind: "image",
        size: "404 KB",
        sets: ["restore:gambar"],
        fragments: [
          "kamar itu punya cermin",
          "di cermin ada pintu",
          "di pintu ada nomor",
          "nomornya 404",
          "di dalam ada kamu",
        ],
      },
    ],
    gallery: [
      {
        id: "gambar_utuh",
        title: "gambar_utuh.jpg",
        date: "03:33",
        art: "room-mirror",
        caption: "Kamar 404, terlihat dari dalam.",
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Gabungkan potongan gambar", flag: "restore:gambar" },
    { id: "o2", text: "Lihat gambar utuh", flag: "view:gallery:gambar_utuh" },
  ],
  evidence: [
    { flag: "restore:gambar", label: "Potongan: cermin, pintu, nomor 404, kamu" },
    { flag: "view:gallery:gambar_utuh", label: "Gambar utuh kamar 404 dari dalam" },
  ],
  solution: { requires: ["restore:gambar", "view:gallery:gambar_utuh"] },
  ending: {
    title: "Gambar Asli",
    body:
      "Gambar itu punya satu lapisan lagi. Saat dibuka, isinya bukan kamar 404: " +
      "melainkan wajahmu sendiri, sedang melihat gambar ini.",
  },
  hints: [
    "Buka potongan.dat dan susun urutan yang membentuk kalimat.",
    "Setelah tersusun, buka gambar_utuh.jpg di galeri.",
  ],
};

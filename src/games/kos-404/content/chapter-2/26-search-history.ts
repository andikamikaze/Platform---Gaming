import type { LevelDef } from "../../engine/types";

/*
 * Level 26. Browser history with far too many searches; three of them form
 * one question.
 */
export const searchHistory: LevelDef = {
  id: "26",
  number: 26,
  chapter: 2,
  title: "Search History",
  hook: "Riwayat pencarian tentang kamar, sewa, dan orang hilang.",
  owner: { name: "Doni S.", number: "0813 9922 7740" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel kedua puluh enam. Browser-nya penuh pencarian.", time: "01:40" },
    { id: "s2", from: "them", text: "Tentang kamar, sewa, orang hilang. Susun berdasarkan waktu.", time: "01:40" },
    { id: "s3", from: "them", text: "Tiga pencarian berurutan membentuk satu pertanyaan.", time: "01:41" },
  ],
  homeApps: ["browser", "notes"],
  apps: {
    browser: [
      { id: "b1", time: "01:02", title: "kos melati 4 semarang", url: "search" },
      { id: "b2", time: "01:05", title: "harga sewa kamar kos 2025" },
      { id: "b3", time: "01:10", title: "kamar 404 kos melati" },
      { id: "b4", time: "01:12", title: "penghuni kamar 404" },
      { id: "b5", time: "01:13", title: "siapa yang terakhir masuk kamar 404" },
      { id: "b6", time: "01:20", title: "cara lapor orang hilang" },
      { id: "b7", time: "01:24", title: "doa supaya tidak diganggu" },
      { id: "b8", time: "01:31", title: "cara menghapus riwayat browser" },
    ],
    notes: [
      {
        id: "tabs",
        title: "tabs",
        date: "01:35",
        body: "Aku hanya searching 8 kali.\nRiwayat mencatat lebih banyak.\nTiga terakhir dibuka saat aku tidur.",
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Baca pencarian 'kamar 404 kos melati'", flag: "read:browser:b3" },
    { id: "o2", text: "Baca pencarian 'siapa yang terakhir masuk kamar 404'", flag: "read:browser:b5" },
    { id: "o3", text: "Baca catatan tabs", flag: "read:note:tabs" },
  ],
  evidence: [
    { flag: "read:browser:b3", label: "Pencarian: kamar 404 kos melati" },
    { flag: "read:browser:b5", label: "Pencarian: siapa yang terakhir masuk kamar 404" },
    { flag: "read:note:tabs", label: "Tiga pencarian dibuka saat pemilik tidur" },
  ],
  replyRounds: [
    {
      id: "l26",
      prompt: "Pertanyaan yang terbentuk dari pencarian itu?",
      requires: ["read:browser:b3", "read:browser:b5"],
      options: [
        {
          id: "siapa",
          text: "Siapa yang terakhir masuk kamar 404?",
          response: [{ id: "l26a", from: "them", text: "Dan jawabannya ada di riwayat berikutnya: 'cara lapor orang hilang'." }],
        },
        {
          id: "sewa",
          text: "Berapa harga sewa kamar 404?",
          response: [{ id: "l26b", from: "them", text: "Bukan. Lihat urutan pencariannya lagi." }],
        },
      ],
    },
  ],
  solution: { requires: ["read:browser:b3", "read:browser:b5", "read:note:tabs"] },
  ending: {
    title: "Pencarian Terakhir",
    body:
      "Riwayat bertambah satu baris, jam 03:33: 'apakah penghuni kamar 404 masih hidup'. " +
      "Kolom pencarian masih berkedip, seperti ada yang baru mengetiknya.",
  },
  hints: [
    "Ketuk tiap baris riwayat untuk membacanya.",
    "Tiga pencarian berurutan: kamar 404, penghuninya, siapa yang terakhir masuk.",
  ],
};

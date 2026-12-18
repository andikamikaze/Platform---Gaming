import type { LevelDef } from "../../engine/types";

/*
 * Level 17. Twenty-seven browser tabs, three of them opened after the owner
 * stopped remembering to open any.
 */
export const openTabs: LevelDef = {
  id: "17",
  number: 17,
  chapter: 1,
  title: "Open Tabs",
  hook: "27 tab terbuka. Pemiliknya hanya ingat membuka 24.",
  owner: { name: "Fikri H.", number: "0812 6650 9081" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel ketujuhbelas. Browser-nya penuh tab.", time: "00:50" },
    { id: "s2", from: "them", text: "Pemiliknya bilang hanya membuka 24. Ada 27.", time: "00:50" },
    { id: "s3", from: "them", text: "Temukan tiga pencarian yang membentuk satu pertanyaan.", time: "00:51" },
  ],
  homeApps: ["files", "notes"],
  apps: {
    files: [
      {
        id: "history",
        name: "browser_history.txt",
        kind: "text",
        size: "6 KB",
        body:
          "02:03  cara keluar dari kos tanpa lewat depan\n" +
          "02:06  kos melati 4 semarang\n" +
          "02:10  kamar 404 kos melati\n" +
          "02:12  harga sewa kamar 404\n" +
          "02:14  siapa penghuni kamar 404\n" +
          "02:15  kamar 404 terakhir\n" +
          "02:18  doa supaya tidak diganggu\n" +
          "02:20  sewa kamar murah semarang\n" +
          "02:24  cara menghapus riwayat browser\n" +
          "02:31  cermin memantulkan orang yang tidak ada\n" +
          "02:33  kenapa jam selalu 03:33\n" +
          "02:40  cara mengunci pintu dari dalam\n" +
          "02:44  nomor telepon kamar 404\n" +
          "02:47  pindah kos tanpa alamat\n" +
          "... dan 13 tab lain",
      },
    ],
    notes: [
      {
        id: "tabs",
        title: "tabs",
        date: "02:50",
        body: "27 tab terbuka.\nAku hanya ingat membuka 24.\nTiga tab terakhir dibuka jam 02:xx, saat aku tidur.",
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Buka riwayat browser", flag: "open:file:history" },
    { id: "o2", text: "Baca catatan tabs", flag: "read:note:tabs" },
  ],
  evidence: [
    { flag: "open:file:history", label: "Tiga pencarian: siapa penghuni kamar 404 terakhir" },
    { flag: "read:note:tabs", label: "Tiga tab dibuka saat pemilik tidur" },
  ],
  solution: { requires: ["open:file:history", "read:note:tabs"] },
  ending: {
    title: "Tab Terakhir",
    body:
      "Tab ke-28 terbuka sendiri. Judulnya: 'Kamu sudah menemukan halamannya.' " +
      "Di kolom pencarian: namamu.",
  },
  hints: [
    "Urutkan riwayat berdasarkan jam. Tiga tab terakhir dibuka setelah pemilik tidur.",
    "Tiga pencarian berurutan: siapa penghuni kamar 404 terakhir.",
  ],
};

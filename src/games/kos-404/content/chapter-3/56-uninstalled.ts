import type { LevelDef } from "../../engine/types";

/*
 * Level 56. An app was uninstalled but its data and permissions remain.
 */
export const uninstalled: LevelDef = {
  id: "56",
  number: 56,
  chapter: 3,
  title: "Uninstalled",
  hook: "Aplikasi sudah dihapus, datanya masih aktif.",
  owner: { name: "Hendra W.", number: "0813 4456 7788" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel kelima puluh enam. Ada folder data aplikasi 404.", time: "02:15" },
    { id: "s2", from: "them", text: "Aplikasinya sudah dihapus, kata pemilik.", time: "02:15" },
    { id: "s3", from: "them", text: "Tapi datanya masih 33 MB.", time: "02:16" },
  ],
  homeApps: ["files", "notes"],
  apps: {
    files: [
      {
        id: "data404",
        name: "data_aplikasi_404.dat",
        kind: "system",
        size: "33 MB",
        body:
          "[data aplikasi]\nnama: 404\nstatus: dihapus\nukuran data tersisa: 33 MB\nterakhir aktif: 03:33\nizin: kamera, mikrofon, lokasi",
      },
    ],
    notes: [
      {
        id: "hapus",
        title: "hapus",
        date: "kemarin",
        body: "Aku menghapus aplikasi 404.\nDatanya masih ada.\nBaterai tetap habis tiap malam.",
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Buka data aplikasi 404", flag: "open:file:data404" },
    { id: "o2", text: "Baca catatan hapus", flag: "read:note:hapus" },
  ],
  evidence: [
    { flag: "open:file:data404", label: "Data 33 MB dengan izin kamera, mikrofon, lokasi" },
    { flag: "read:note:hapus", label: "Aplikasi dihapus, baterai tetap habis" },
  ],
  solution: { requires: ["open:file:data404", "read:note:hapus"] },
  ending: {
    title: "Dipasang Ulang",
    body:
      "Aplikasi 404 muncul lagi di layar utama, tanpa kamu memasangnya. " +
      "Ikonnya: layar hitam dengan tulisan 404.",
  },
  hints: [
    "Ukuran data yang tersisa menunjukkan aplikasi masih bekerja.",
    "Izin kamera, mikrofon, dan lokasi tidak dicabut saat dihapus.",
  ],
};

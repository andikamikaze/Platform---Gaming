import type { LevelDef } from "../../engine/types";

/*
 * Level 55. Dozens of randomly named files; one breaks the size pattern.
 */
export const fileNames: LevelDef = {
  id: "55",
  number: 55,
  chapter: 3,
  title: "File Names",
  hook: "Puluhan file bernama acak, satu ukurannya tidak seharusnya.",
  owner: { name: "Citra D.", number: "0812 9090 8811" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel kelima puluh lima. File-nya banyak dan namanya acak.", time: "01:30" },
    { id: "s2", from: "them", text: "Ada pola di ukurannya.", time: "01:30" },
    { id: "s3", from: "them", text: "Satu file tidak cocok.", time: "01:31" },
  ],
  homeApps: ["files", "notes"],
  apps: {
    files: [
      { id: "a1", name: "a1.dat", kind: "system", size: "100 B", body: "data 1" },
      { id: "a2", name: "b2.dat", kind: "system", size: "100 B", body: "data 2" },
      { id: "a3", name: "c3.dat", kind: "system", size: "100 B", body: "data 3" },
      { id: "a4", name: "d4.dat", kind: "system", size: "100 B", body: "data 4" },
      {
        id: "anomali",
        name: "zz_404.dat",
        kind: "system",
        size: "404 B",
        body: "INI BUKAN DATA.\nINI PESAN.\nKAMAR 404 TIDAK ADA DI DAFTAR, TAPI PINTUNYA ADA.",
      },
    ],
    notes: [
      {
        id: "pola",
        title: "pola",
        date: "kemarin",
        body: "Semua file ekspor 100 byte.\nKalau ada yang 404 byte, itu bukan ekspor.\nItu yang mereka sembunyikan.",
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Buka file yang ukurannya berbeda", flag: "open:file:anomali" },
    { id: "o2", text: "Baca catatan pola", flag: "read:note:pola" },
  ],
  evidence: [
    { flag: "open:file:anomali", label: "zz_404.dat berisi pesan, bukan data ekspor" },
    { flag: "read:note:pola", label: "Semua file ekspor 100 byte, yang 404 byte disembunyikan" },
  ],
  solution: { requires: ["open:file:anomali", "read:note:pola"] },
  ending: {
    title: "Nama Baru",
    body:
      "File itu berganti nama: 'pesan_untuk_kamu.dat'. Ukurannya sekarang 4040 byte.",
  },
  hints: [
    "Bandingkan ukuran semua file.",
    "File 404 byte isinya bukan data biasa.",
  ],
};

import type { LevelDef } from "../../engine/types";

/*
 * Level 37. Recently Deleted holds files whose deletion date has not happened
 * yet.
 */
export const recentlyDeleted: LevelDef = {
  id: "37",
  number: 37,
  chapter: 2,
  title: "Recently Deleted",
  hook: "File terhapus dengan tanggal yang belum terjadi.",
  owner: { name: "Niken A.", number: "0812 3340 7788" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel ketiga puluh tujuh. Folder Recently Deleted.", time: "00:15" },
    { id: "s2", from: "them", text: "Tanggal penghapusannya besok. Bagaimana bisa?", time: "00:15" },
    { id: "s3", from: "them", text: "Pulihkan filenya, lalu cocokkan isinya.", time: "00:16" },
  ],
  homeApps: ["files", "notes"],
  apps: {
    files: [
      {
        id: "f1",
        name: "catatan.txt",
        kind: "text",
        body: "Jangan buka kamar 404.\nJangan jawab nomor 4040.",
        deleted: true,
        size: "1 KB",
      },
      {
        id: "f2",
        name: "rekaman_0333.raw",
        kind: "audio",
        body: "[transkrip] 03:33: dia bilang namaku. Pelan, seperti mengingatkan.",
        deleted: true,
        sets: ["bukti:nama"],
        size: "8 KB",
      },
    ],
    notes: [
      {
        id: "sampah",
        title: "sampah",
        date: "03:33",
        body: "Aku menghapus dua file jam 03:33.\nTanggalnya besok.\nAku tidak tahu kenapa.",
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Pulihkan catatan.txt", flag: "restore:file:f1" },
    { id: "o2", text: "Baca catatan.txt", flag: "open:file:f1" },
    { id: "o3", text: "Pulihkan rekaman lalu baca transkripnya", flag: "open:file:f2" },
  ],
  evidence: [
    { flag: "restore:file:f1", label: "catatan.txt dipulihkan dari Recently Deleted" },
    { flag: "open:file:f1", label: "'Jangan buka kamar 404. Jangan jawab nomor 4040.'" },
    { flag: "open:file:f2", label: "Rekaman 03:33 menyebut nama pemilik" },
    { flag: "read:note:sampah", label: "Dua file dihapus 03:33 dengan tanggal besok" },
  ],
  solution: { requires: ["open:file:f1", "open:file:f2"] },
  ending: {
    title: "Dipulihkan",
    body:
      "Folder Recently Deleted kini kosong. Di folder biasa muncul file baru, bernama namamu, " +
      "berisi satu baris: 'Aku di sini sejak besok.'",
  },
  hints: [
    "File terhapus muncul di bagian Recently Deleted. Ketuk untuk memulihkan.",
    "Baca kedua file setelah dipulihkan.",
  ],
};

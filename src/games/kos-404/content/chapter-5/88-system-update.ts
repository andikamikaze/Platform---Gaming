import type { LevelDef } from "../../engine/types";

/*
 * Level 88. After an update, every app has a new name; the old data is still
 * there under the new labels.
 */
export const systemUpdate: LevelDef = {
  id: "88",
  number: 88,
  chapter: 5,
  title: "System Update",
  hook: "Semua aplikasi berganti nama setelah pembaruan.",
  owner: { name: "Ponsel Setelah Update", number: "---" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel kedelapan puluh delapan. Ada pembaruan misterius.", time: "00:10" },
    { id: "s2", from: "them", text: "Nama aplikasi ikut berubah.", time: "00:10" },
    { id: "s3", from: "them", text: "Temukan data lama di bawah nama baru.", time: "00:11" },
  ],
  homeApps: ["files", "notes", "gallery"],
  labels: { gallery: "Foto", chat: "Pesan Masuk", notes: "Memo", files: "Penyimpanan" },
  apps: {
    files: [
      {
        id: "update",
        name: "system_update.txt",
        kind: "system",
        size: "1 KB",
        body: "Pembaruan 404 terpasang.\nNama aplikasi berubah.\nSemua data lama tetap ada.",
      },
    ],
    notes: [
      {
        id: "nama_lama",
        title: "nama lama",
        date: "kemarin",
        body: "Galeri sekarang 'Foto'.\nChat sekarang 'Pesan Masuk'.\nCatatan sekarang 'Memo'.\nFile sekarang 'Penyimpanan'.",
      },
    ],
    gallery: [
      {
        id: "bukti",
        title: "bukti.jpg",
        date: "03:33",
        art: "selfie",
        caption: "Foto lama, nama baru.",
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Buka file pembaruan", flag: "open:file:update" },
    { id: "o2", text: "Baca catatan nama lama", flag: "read:note:nama_lama" },
  ],
  evidence: [
    { flag: "open:file:update", label: "Pembaruan 404 mengubah nama aplikasi" },
    { flag: "read:note:nama_lama", label: "Daftar nama lama dan nama baru" },
  ],
  solution: { requires: ["open:file:update", "read:note:nama_lama"] },
  ending: {
    title: "Pembaruan Berikutnya",
    body:
      "Pembaruan baru terpasang. Semua aplikasi kembali ke nama lama, kecuali satu ikon baru " +
      "bernama '404'.",
  },
  hints: [
    "Aplikasi yang tampil sekarang bernama lain. Buka 'Berkas' dan 'Memo'.",
    "Catatan berisi daftar nama lama dan baru.",
  ],
};

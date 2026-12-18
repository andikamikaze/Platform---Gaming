import type { LevelDef } from "../../engine/types";

/*
 * Level 39. The owner's social account posts a photo after they disappeared;
 * the scheduled post proves someone else pressed the button.
 */
export const scheduledPost: LevelDef = {
  id: "39",
  number: 39,
  chapter: 2,
  title: "Scheduled Post",
  hook: "Akun mengunggah foto setelah pemiliknya dinyatakan hilang.",
  owner: { name: "Raka P.", number: "0812 8800 4455" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel ketiga puluh sembilan. Akun sosialnya masih aktif.", time: "01:20" },
    { id: "s2", from: "them", text: "Foto diunggah setelah dia hilang.", time: "01:20" },
    { id: "s3", from: "them", text: "Cek draft, jadwal posting, dan pesan admin.", time: "01:21" },
  ],
  homeApps: ["chat", "files", "gallery"],
  apps: {
    chat: [
      {
        id: "admin",
        name: "Admin Akun",
        day: "Hari ini",
        messages: [
          { id: "a1", from: "them", text: "Posting kamu dijadwalkan jam 03:33.", time: "01:00" },
          { id: "a2", from: "me", text: "Aku tidak menjadwalkan apa pun.", time: "01:02" },
          { id: "a3", from: "them", text: "Jadwalnya dibuat dari perangkat lain.", time: "01:03" },
        ],
      },
    ],
    files: [
      {
        id: "jadwal",
        name: "post_schedule.txt",
        kind: "text",
        size: "1 KB",
        body:
          "03:33 unggah foto kamar 404\nakun: @raka\nperangkat: B\ncatatan: jangan hapus, pemilik akan melihatnya.",
      },
    ],
    gallery: [
      {
        id: "upload",
        title: "foto_upload.jpg",
        date: "03:33",
        art: "room-mirror",
        caption: "Foto yang diunggah setelah dia hilang. Kamar 404.",
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Baca chat admin", flag: "read:chat:admin" },
    { id: "o2", text: "Buka file jadwal", flag: "open:file:jadwal" },
    { id: "o3", text: "Lihat foto yang diunggah", flag: "view:gallery:upload" },
  ],
  evidence: [
    { flag: "read:chat:admin", label: "Posting dijadwalkan 03:33 dari perangkat lain" },
    { flag: "open:file:jadwal", label: "Jadwal: unggah foto kamar 404, perangkat B" },
    { flag: "view:gallery:upload", label: "Foto kamar 404 diunggah setelah dia hilang" },
  ],
  solution: { requires: ["read:chat:admin", "open:file:jadwal", "view:gallery:upload"] },
  ending: {
    title: "Tombol Unggah",
    body:
      "Akun itu mengunggah foto kedua: ponsel yang kamu pegang sekarang, di kamar 404. " +
      "Caption-nya: 'Dia yang memegangnya.'",
  },
  hints: [
    "Jadwal dibuat dari perangkat lain, bukan ponsel pemilik.",
    "Foto yang diunggah adalah kamar 404.",
  ],
};

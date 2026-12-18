import type { LevelDef } from "../../engine/types";

/*
 * Level 95. The first notification predates the investigation itself.
 */
export const firstNotification: LevelDef = {
  id: "95",
  number: 95,
  chapter: 5,
  title: "First Notification",
  hook: "Notifikasi pertama diterima sebelum investigasi dimulai.",
  owner: { name: "Arsip: Notifikasi", number: "---" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel kesembilan puluh lima. Riwayat notifikasi lama.", time: "03:00" },
    { id: "s2", from: "them", text: "Cari notifikasi pertama sejak investigasi dimulai.", time: "03:00" },
    { id: "s3", from: "them", text: "Ada yang tidak masuk akal di tanggalnya.", time: "03:01" },
  ],
  homeApps: ["files", "notes"],
  apps: {
    files: [
      {
        id: "notif",
        name: "notifikasi_pertama.txt",
        kind: "system",
        size: "1 KB",
        body:
          "[03:33] 404: Kamu sudah terdaftar sebagai pengunjung.\n" +
          "[03:34] 404: Jangan cari pemilik ponsel.\n" +
          "[23:47] 404: Halo... ini siapa?\n\n" +
          "(notifikasi pertama diterima 3 hari sebelum pesan pembuka)",
      },
    ],
    notes: [
      {
        id: "kapan",
        title: "kapan",
        date: "kemarin",
        body:
          "Notifikasi ini diterima sebelum aku mulai menyelidiki.\nNomor 404 sudah tahu aku ada sebelum level 1.",
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Buka notifikasi pertama", flag: "open:file:notif" },
    { id: "o2", text: "Baca catatan kapan", flag: "read:note:kapan" },
  ],
  evidence: [
    { flag: "open:file:notif", label: "Notifikasi 404 diterima 3 hari sebelum pesan pembuka" },
    { flag: "read:note:kapan", label: "404 tahu pemain ada sebelum level 1" },
  ],
  solution: { requires: ["open:file:notif", "read:note:kapan"] },
  ending: {
    title: "Notifikasi Berikutnya",
    body:
      "Notifikasi baru: '404: Kamu sudah menyelesaikan 95 kasus. Tinggal lima.'",
  },
  hints: [
    "Perhatikan urutan tanggal, bukan hanya jam.",
    "Notifikasi pertama lebih awal dari pesan pembuka.",
  ],
};

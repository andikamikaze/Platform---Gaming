import type { LevelDef } from "../../engine/types";

/*
 * Level 42. Notification history holds messages from a sender that never
 * existed in the chat list.
 */
export const notificationGhost: LevelDef = {
  id: "42",
  number: 42,
  chapter: 3,
  title: "Notification Ghost",
  hook: "Notifikasi dari pengirim yang tidak ada di daftar chat.",
  owner: { name: "Rio A.", number: "0813 2201 5566" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel keempat puluh dua. Riwayat notifikasinya aneh.", time: "02:40" },
    { id: "s2", from: "them", text: "Ada pesan dari 'Kamar 404', tapi chat-nya tidak ada.", time: "02:40" },
    { id: "s3", from: "them", text: "Rekonstruksi isi notifikasinya.", time: "02:41" },
  ],
  homeApps: ["files", "notes"],
  apps: {
    files: [
      {
        id: "notif",
        name: "notification_history.txt",
        kind: "system",
        size: "2 KB",
        body:
          "[03:03] Kamar 404: \"Aku sudah di depan pintumu.\"\n[03:04] Kamar 404: \"Kenapa kamu tidak membuka?\"\n[03:33] Pesan dari nomor tidak dikenal dibaca.\n\n(catatan: tidak ada chat dari Kamar 404 di perangkat ini)",
      },
    ],
    notes: [
      {
        id: "tidak_ada",
        title: "tidak ada",
        date: "kemarin",
        body: "Tidak ada chat dari Kamar 404 di ponsel ini.\nNotifikasinya tetap muncul.\nAku tidak membuka pintu.",
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Buka riwayat notifikasi", flag: "open:file:notif" },
    { id: "o2", text: "Baca catatan tidak ada", flag: "read:note:tidak_ada" },
  ],
  evidence: [
    { flag: "open:file:notif", label: "Notifikasi dari Kamar 404 tanpa chat" },
    { flag: "read:note:tidak_ada", label: "Pemilik tidak membuka pintu" },
  ],
  solution: { requires: ["open:file:notif", "read:note:tidak_ada"] },
  ending: {
    title: "Notifikasi Hantu",
    body:
      "Notifikasi baru: 'Kamar 404: Terima kasih sudah membuka.' " +
      "Kali ini chat-nya benar-benar ada, di ponselmu.",
  },
  hints: [
    "Notifikasi bisa muncul tanpa chat tersimpan.",
    "Isi notifikasi memberitahu apa yang dilakukan pengirim.",
  ],
};

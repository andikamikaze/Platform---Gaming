import type { LevelDef } from "../../engine/types";

/*
 * Level 36. One account, two devices: a message that only exists on one
 * phone, and a login from a device the owner never had.
 */
export const twoDevices: LevelDef = {
  id: "36",
  number: 36,
  chapter: 2,
  title: "Two Devices, One Account",
  hook: "Satu akun, dua ponsel, dan pesan yang hanya ada di satu layar.",
  owner: { name: "Hana S.", number: "0878 9001 2233" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel ketiga puluh enam. Akunnya dipakai dua perangkat.", time: "02:30" },
    { id: "s2", from: "them", text: "Ada pesan yang hanya muncul di salah satu ponsel.", time: "02:30" },
    { id: "s3", from: "them", text: "Cek aktivitas login dan chat-nya.", time: "02:31" },
  ],
  homeApps: ["files", "chat"],
  apps: {
    files: [
      {
        id: "login",
        name: "login_activity.txt",
        kind: "system",
        size: "2 KB",
        body:
          "Perangkat A (ponsel pemilik)  masuk 20:01\nPerangkat B (tidak dikenal) masuk 03:03\nPerangkat B membaca semua chat 03:04\nPerangkat B keluar 03:33\n\nCatatan sistem: Perangkat B tidak pernah dipasangkan oleh pemilik.",
      },
    ],
    chat: [
      {
        id: "akun",
        name: "Akun",
        day: "Malam ini",
        messages: [
          { id: "a1", from: "them", text: "Kamu melihat pesan ini di ponsel yang mana?", time: "03:05" },
          { id: "a2", from: "me", text: "Ponsel A.", time: "03:06" },
          { id: "a3", from: "them", text: "Aku mengirimnya dari ponsel B.", time: "03:07" },
          { id: "a4", from: "them", text: "Kamu tidak seharusnya bisa membacanya.", time: "03:08" },
        ],
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Buka log login", flag: "open:file:login" },
    { id: "o2", text: "Baca chat Akun", flag: "read:chat:akun" },
  ],
  evidence: [
    { flag: "open:file:login", label: "Perangkat B masuk 03:03 tanpa dipasangkan" },
    { flag: "read:chat:akun", label: "Pengirim mengaku mengirim dari ponsel B" },
  ],
  solution: { requires: ["open:file:login", "read:chat:akun"] },
  ending: {
    title: "Perangkat Ketiga",
    body:
      "Log login bertambah: 'Perangkat C (ini) masuk 03:33.' Kamu memegang ponselmu sendiri, dan itu bukan ponsel yang kamu pegang sekarang.",
  },
  hints: [
    "Perangkat B tidak pernah dipasangkan oleh pemilik.",
    "Pesan dari ponsel B seharusnya tidak terlihat di ponsel A.",
  ],
};

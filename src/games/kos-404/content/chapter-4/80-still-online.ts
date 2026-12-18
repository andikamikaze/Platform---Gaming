import type { LevelDef } from "../../engine/types";

/*
 * Level 80. The account was last online weeks ago, yet it starts sending
 * messages again. Closes chapter 4.
 */
export const stillOnline: LevelDef = {
  id: "80",
  number: 80,
  chapter: 4,
  title: "Still Online",
  hook: "Akun yang terakhir online berminggu-minggu lalu kini mengirim pesan.",
  owner: { name: "Ardi S.", number: "0812 6688 3344" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel kedelapan puluh. Akun ini aktif lagi.", time: "03:30" },
    { id: "s2", from: "them", text: "Terakhir online dua minggu lalu, kata log." },
    { id: "s3", from: "them", text: "Tapi ada pesan baru jam 03:33. Dari perangkat lain?", time: "03:31" },
  ],
  homeApps: ["chat", "files"],
  apps: {
    chat: [
      {
        id: "404",
        name: "404",
        day: "Malam ini",
        messages: [
          { id: "m1", from: "them", text: "Aku masih di sini.", time: "03:33" },
          { id: "m2", from: "me", text: "Siapa ini?", time: "03:34" },
          { id: "m3", from: "them", text: "Pemilik akun. Atau yang memakainya.", time: "03:35" },
        ],
      },
    ],
    files: [
      {
        id: "login",
        name: "login.log",
        kind: "system",
        size: "1 KB",
        body:
          "terakhir aktif: 2 minggu lalu\nlogin baru: hari ini 03:33 dari perangkat B\nakun tidak pernah logout\nperangkat B: tidak terdaftar",
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Baca chat 404", flag: "read:chat:404" },
    { id: "o2", text: "Buka log login", flag: "open:file:login" },
  ],
  evidence: [
    { flag: "read:chat:404", label: "'Aku masih di sini. Atau yang memakainya.'" },
    { flag: "open:file:login", label: "Login baru dari perangkat B yang tidak terdaftar" },
  ],
  solution: { requires: ["read:chat:404", "open:file:login"] },
  ending: {
    title: "Masih Online",
    body:
      "Status akun berubah: online. Dari nomor 404, satu pesan masuk ke ponselmu: " +
      "'Kamu sudah menemukan tujuh belas ponsel. Tinggal tiga.' Babak 4 selesai.",
  },
  chapterEnding:
    "Pihak lain sudah melihatmu. Kamu tidak lagi hanya membaca ponsel orang: ponselmu mulai ikut menjawab.",
  hints: [
    "Bandingkan waktu terakhir online dengan jam pesan baru.",
    "Perangkat B tidak pernah didaftarkan pemilik.",
  ],
};

import type { LevelDef } from "../../engine/types";

/*
 * Level 19. "Aku sudah pulang" was sent at 03:20, but the phone went offline
 * at 02:03.
 */
export const lastOnline: LevelDef = {
  id: "19",
  number: 19,
  chapter: 1,
  title: "Last Online",
  hook: "Pesan 'aku sudah pulang' dikirim saat ponsel sudah offline.",
  owner: { name: "Reza P.", number: "0813 4412 8890" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel kesembilanbelas. Ada pesan terakhir yang janggal.", time: "03:40" },
    {
      id: "s2",
      from: "them",
      text: "Pemiliknya menghilang setelah menulis 'Aku sudah pulang'.",
      time: "03:40",
    },
    { id: "s3", from: "them", text: "Tapi status online-nya bertentangan. Tolong periksa.", time: "03:41" },
  ],
  homeApps: ["chat", "files", "notes"],
  apps: {
    chat: [
      {
        id: "gilang",
        name: "Gilang",
        day: "Malam itu",
        messages: [
          { id: "g1", from: "me", text: "Aku sudah pulang.", time: "03:20" },
          { id: "g2", from: "them", text: "Kamu di mana? Aku di depan kos.", time: "03:21" },
          { id: "g3", from: "them", text: "Kenapa gerbangnya terkunci dari dalam?", time: "03:22" },
        ],
      },
    ],
    files: [
      {
        id: "koneksi",
        name: "riwayat_koneksi.log",
        kind: "system",
        size: "2 KB",
        body:
          "terakhir online: 02:03\nwifi terputus: 02:04\nponsel mati: 02:05\npesan 'Aku sudah pulang' terkirim: 03:20 (antrean)",
      },
    ],
    notes: [
      {
        id: "pulang",
        title: "pulang",
        date: "01:58",
        body: "Kalau aku tidak balas, berarti aku tidak pernah sampai.",
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Baca chat Gilang", flag: "read:chat:gilang" },
    { id: "o2", text: "Buka log koneksi", flag: "open:file:koneksi" },
    { id: "o3", text: "Baca catatan 'pulang'", flag: "read:note:pulang" },
  ],
  evidence: [
    { flag: "read:chat:gilang", label: "Pesan 'Aku sudah pulang' jam 03:20" },
    { flag: "open:file:koneksi", label: "Ponsel sudah mati 02:05, pesan terkirim dari antrean" },
    { flag: "read:note:pulang", label: "Catatan: 'berarti aku tidak pernah sampai'" },
  ],
  solution: { requires: ["read:chat:gilang", "open:file:koneksi", "read:note:pulang"] },
  ending: {
    title: "Terakhir Online",
    body:
      "Status akun berubah: online. Dari nomor Reza, satu pesan masuk: " +
      "'Aku di dalam kamar 404. Jangan cari aku.'",
  },
  hints: [
    "Bandingkan jam pesan dengan jam ponsel mati.",
    "Pesan bisa terkirim dari antrean setelah ponsel mati.",
  ],
};

import type { LevelDef } from "../../engine/types";

/*
 * Level 77. Elevator audio: button tones, announcement and conversation
 * disagree about the floor.
 */
export const elevatorVoice: LevelDef = {
  id: "77",
  number: 77,
  chapter: 4,
  title: "Elevator Voice",
  hook: "Rekaman lift: nada tombol, pengumuman, dan percakapan yang tidak cocok.",
  owner: { name: "Miko A.", number: "0812 5566 7788" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel ketujuh puluh tujuh. Rekaman di dalam lift.", time: "02:20" },
    { id: "s2", from: "them", text: "Ada beberapa lapisan bunyi.", time: "02:20" },
    { id: "s3", from: "them", text: "Cocokkan nada tombol dengan tabel di catatan.", time: "02:21" },
  ],
  homeApps: ["voicemail", "notes"],
  apps: {
    voicemail: [
      {
        id: "lift",
        from: "Rekaman Lift",
        duration: "0:33",
        lines: [
          "(ding) dua kali",
          "(pengumuman) lantai tiga...",
          "(percakapan) kita ke lantai berapa?",
          "(suara lain) empat.",
          "(ding) dua kali lagi",
        ],
      },
    ],
    notes: [
      {
        id: "tabel",
        title: "tabel",
        date: "kemarin",
        body:
          "satu ding = lantai 3\ndua ding = lantai 4\ntiga ding = lantai 7 (tidak ada)\n\npengumuman bisa berbohong. nada tombol tidak.",
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Putar rekaman lift", flag: "hear:voicemail:lift" },
    { id: "o2", text: "Baca tabel nada", flag: "read:note:tabel" },
  ],
  evidence: [
    { flag: "hear:voicemail:lift", label: "Dua ding, pengumuman lantai tiga, percakapan bilang empat" },
    { flag: "read:note:tabel", label: "Dua ding berarti lantai 4" },
  ],
  solution: { requires: ["hear:voicemail:lift", "read:note:tabel"] },
  ending: {
    title: "Lantai Tujuan",
    body:
      "Layar lift di ponselmu menampilkan tombol baru: L4. Kamu menekannya, dan pintu di belakangmu berbunyi.",
  },
  hints: [
    "Hitung jumlah ding, lalu cocokkan dengan tabel.",
    "Pengumuman bisa salah, nada tombol tidak.",
  ],
};

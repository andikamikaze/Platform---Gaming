import type { LevelDef } from "../../engine/types";

/*
 * Level 91. An incoming call from the owner's own number.
 */
export const incomingFromYou: LevelDef = {
  id: "91",
  number: 91,
  chapter: 5,
  title: "Incoming From You",
  hook: "Panggilan masuk dari nomor sendiri.",
  owner: { name: "Nomor Sendiri", number: "0812 0000 4040" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel kesembilan puluh satu. Panggilan dari nomor pemilik.", time: "03:10" },
    { id: "s2", from: "them", text: "Dari nomornya sendiri.", time: "03:10" },
    { id: "s3", from: "them", text: "Dengarkan voice mail-nya.", time: "03:11" },
  ],
  homeApps: ["calls", "voicemail"],
  apps: {
    calls: [
      { id: "c1", name: "Nomor Sendiri", number: "0812 0000 4040", kind: "incoming", time: "03:03", duration: "0:33" },
      { id: "c2", name: "Nomor Sendiri", number: "0812 0000 4040", kind: "missed", time: "03:33" },
    ],
    voicemail: [
      {
        id: "diri",
        from: "Diri Sendiri",
        duration: "0:33",
        lines: ["Halo, aku.", "Aku menelepon dari masa depan.", "Jangan masuk kamar 404."],
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Buka riwayat panggilan", flag: "open:calls" },
    { id: "o2", text: "Putar voice mail diri sendiri", flag: "hear:voicemail:diri" },
  ],
  evidence: [
    { flag: "open:calls", label: "Panggilan masuk dari nomor pemilik sendiri" },
    { flag: "hear:voicemail:diri", label: "'Aku menelepon dari masa depan. Jangan masuk kamar 404.'" },
  ],
  solution: { requires: ["open:calls", "hear:voicemail:diri"] },
  ending: {
    title: "Panggilan Masuk",
    body:
      "Panggilan berikutnya dari nomormu sendiri. Kali ini kamu mengangkat, dan suara di seberang: " +
      "'Akhirnya kamu menjawab dirimu sendiri.'",
  },
  hints: [
    "Nomor di riwayat panggilan sama dengan nomor pemilik.",
    "Voice mail berisi peringatan dari 'masa depan'.",
  ],
};

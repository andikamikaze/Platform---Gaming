import type { LevelDef } from "../../engine/types";

/*
 * Level 59. An incoming call without a number, and a voicemail that calls
 * itself by the owner's name.
 */
export const callWithoutContact: LevelDef = {
  id: "59",
  number: 59,
  chapter: 3,
  title: "Call Without Contact",
  hook: "Panggilan tanpa nomor, suara yang memanggil namanya sendiri.",
  owner: { name: "Raras M.", number: "0812 7712 0099" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel kelima puluh sembilan. Panggilan tanpa nomor.", time: "02:45" },
    { id: "s2", from: "them", text: "Ada voice mail yang aneh.", time: "02:45" },
    { id: "s3", from: "them", text: "Dengarkan sampai habis.", time: "02:46" },
  ],
  homeApps: ["calls", "voicemail"],
  apps: {
    calls: [
      { id: "c1", name: "Tanpa Nama", kind: "incoming", time: "03:03", duration: "0:12" },
      { id: "c2", name: "Tanpa Nama", kind: "missed", time: "03:33" },
    ],
    voicemail: [
      {
        id: "tanpa_nama",
        from: "Tanpa Nama",
        duration: "0:12",
        lines: [
          "Halo... Raras?",
          "Aku tidak tahu harus menelepon siapa.",
          "Namaku sama dengan namamu.",
        ],
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Buka riwayat panggilan", flag: "open:calls" },
    { id: "o2", text: "Putar voice mail tanpa nama", flag: "hear:voicemail:tanpa_nama" },
  ],
  evidence: [
    { flag: "open:calls", label: "Panggilan masuk dan tak terjawab tanpa nomor" },
    { flag: "hear:voicemail:tanpa_nama", label: "Suara itu mengaku bernama sama dengan pemilik" },
  ],
  solution: { requires: ["open:calls", "hear:voicemail:tanpa_nama"] },
  ending: {
    title: "Panggilan Berikutnya",
    body:
      "Panggilan masuk lagi, tanpa nomor. Kali ini kamu mengangkatnya. " +
      "Suara di seberang: 'Akhirnya. Ini namaku, dan namamu.'",
  },
  hints: [
    "Panggilan tanpa nomor tetap tercatat di riwayat.",
    "Voice mail menyebut nama pemilik tanpa pernah diberi tahu.",
  ],
};

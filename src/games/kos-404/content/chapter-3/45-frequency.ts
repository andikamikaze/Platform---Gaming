import type { LevelDef } from "../../engine/types";

/*
 * Level 45. Audio pattern matched against a symbol table.
 */
export const frequency: LevelDef = {
  id: "45",
  number: 45,
  chapter: 3,
  title: "Frequency",
  hook: "Rekaman berisi ketukan, dan tabel yang menerjemahkannya.",
  owner: { name: "Tika M.", number: "0812 5567 1122" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel keempat puluh lima. Voice memo berisi bunyi berulang.", time: "02:05" },
    { id: "s2", from: "them", text: "Ada tabel simbol di catatan.", time: "02:05" },
    { id: "s3", from: "them", text: "Cocokkan polanya.", time: "02:06" },
  ],
  homeApps: ["voicemail", "notes"],
  apps: {
    voicemail: [
      {
        id: "vf",
        from: "Kamar 404",
        duration: "0:33",
        lines: [
          "(nada rendah) tiga ketukan",
          "(nada tinggi) tiga ketukan",
          "(nada rendah) tiga ketukan",
          "suara samar: ...belum pergi...",
        ],
      },
    ],
    notes: [
      {
        id: "tabel",
        title: "tabel",
        date: "kemarin",
        body:
          "rendah = 4\ntinggi = 0\n\npola: rendah, tinggi, rendah = 4 0 4\nkalau polanya berulang, bunyinya jadi kalimat.",
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Putar voice memo", flag: "hear:voicemail:vf" },
    { id: "o2", text: "Baca tabel simbol", flag: "read:note:tabel" },
  ],
  evidence: [
    { flag: "hear:voicemail:vf", label: "Pola nada: rendah, tinggi, rendah" },
    { flag: "read:note:tabel", label: "rendah = 4, tinggi = 0, jadi polanya 4 0 4" },
  ],
  solution: { requires: ["hear:voicemail:vf", "read:note:tabel"] },
  ending: {
    title: "Frekuensi",
    body:
      "Kamu mencoba memutar ulang. Rekaman berubah: sekarang hanya ada suaramu sendiri " +
      "berkata 'dia belum pergi'.",
  },
  hints: [
    "Tekan Putar di voicemail, lalu Tampilkan semua.",
    "Tabel memetakan nada rendah dan tinggi ke angka.",
  ],
};

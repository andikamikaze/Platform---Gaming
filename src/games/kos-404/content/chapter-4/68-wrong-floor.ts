import type { LevelDef } from "../../engine/types";

/*
 * Level 68. Location says floor 4 in a three-floor building.
 */
export const wrongFloor: LevelDef = {
  id: "68",
  number: 68,
  chapter: 4,
  title: "Wrong Floor",
  hook: "Lokasi menunjukkan lantai 4. Gedungnya hanya tiga lantai.",
  owner: { name: "Tono W.", number: "0857 9911 2200" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel keenam puluh delapan. Lokasi aneh lagi.", time: "03:10" },
    { id: "s2", from: "them", text: "Lantai 4, kamar 404. Padahal gedungnya tiga lantai.", time: "03:10" },
    { id: "s3", from: "them", text: "Cocokkan denah, foto, dan riwayat lokasi.", time: "03:11" },
  ],
  homeApps: ["location", "notes", "chat"],
  apps: {
    location: [
      { id: "l1", time: "03:33", place: "Lantai 4 - Kamar 404", note: "Gedung ini 3 lantai" },
      { id: "l2", time: "03:34", place: "Lift - tombol 4", note: "Tombol 4 tidak ada di panel" },
    ],
    notes: [
      {
        id: "denah",
        title: "denah",
        date: "kemarin",
        body: "Gedung ini 3 lantai.\nLift tidak punya tombol 4.\nTapi peta menunjukkan kamar 404 di lantai 4.",
      },
    ],
    chat: [
      {
        id: "dita",
        name: "Dita",
        day: "Malam ini",
        messages: [
          { id: "d1", from: "them", text: "Kamu di lantai berapa?", time: "03:20" },
          { id: "d2", from: "me", text: "4.", time: "03:21" },
          { id: "d3", from: "them", text: "Tidak ada lantai 4.", time: "03:22" },
        ],
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Baca lokasi lantai 4", flag: "read:location:l1" },
    { id: "o2", text: "Baca catatan denah", flag: "read:note:denah" },
    { id: "o3", text: "Baca chat Dita", flag: "read:chat:dita" },
  ],
  evidence: [
    { flag: "read:location:l1", label: "Lokasi: Lantai 4 - Kamar 404" },
    { flag: "read:note:denah", label: "Gedung 3 lantai, lift tanpa tombol 4" },
    { flag: "read:chat:dita", label: "Dita: tidak ada lantai 4" },
  ],
  solution: { requires: ["read:location:l1", "read:note:denah", "read:chat:dita"] },
  ending: {
    title: "Lantai Sebenarnya",
    body:
      "Peta bergeser: kamar 404 ternyata berada di lantai 3, di ruang yang tidak pernah digambar. " +
      "Di denah, ruangan itu sekarang bertanda silang.",
  },
  hints: [
    "Bandingkan jumlah lantai gedung dengan lokasi yang tercatat.",
    "Lift tidak punya tombol 4, tapi lokasi mencatat lantai 4.",
  ],
};

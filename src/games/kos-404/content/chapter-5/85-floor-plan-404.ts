import type { LevelDef } from "../../engine/types";

/*
 * Level 85. A floor plan with a room that was never drawn.
 */
export const floorPlan404: LevelDef = {
  id: "85",
  number: 85,
  chapter: 5,
  title: "404 Floor Plan",
  hook: "Denah gedung dengan ruangan yang tidak pernah digambar.",
  owner: { name: "Arsip: Denah", number: "---" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel kedelapan puluh lima. Denah digital bangunan.", time: "00:30" },
    { id: "s2", from: "them", text: "Ada lantai yang tidak pernah terdaftar.", time: "00:30" },
    { id: "s3", from: "them", text: "Cocokkan dengan foto dan chat penghuni.", time: "00:31" },
  ],
  homeApps: ["gallery", "notes"],
  apps: {
    gallery: [
      {
        id: "denah",
        title: "denah.jpg",
        date: "kemarin",
        art: "corridor",
        caption: "Denah gedung Kos Melati 4.",
        hotspots: [
          {
            id: "lantai3",
            x: 20,
            y: 20,
            w: 55,
            h: 50,
            label: "Lantai 3",
            caption: "Lantai 3 punya ruang yang tidak bernomor, di belakang kamar 07.",
          },
          {
            id: "tangga",
            x: 75,
            y: 15,
            w: 20,
            h: 40,
            label: "Tangga",
            caption: "Tangga menuju lantai yang tidak terdaftar.",
          },
        ],
      },
    ],
    notes: [
      {
        id: "denah",
        title: "denah",
        date: "kemarin",
        body: "Gedung 3 lantai.\nAda ruangan yang tidak terdaftar di lantai 3.\nPintunya tidak digambar.",
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Lihat denah", flag: "view:gallery:denah" },
    { id: "o2", text: "Periksa lantai 3", flag: "hotspot:lantai3" },
    { id: "o3", text: "Baca catatan denah", flag: "read:note:denah" },
  ],
  evidence: [
    { flag: "view:gallery:denah", label: "Denah tiga lantai" },
    { flag: "hotspot:lantai3", label: "Ruang tanpa nomor di belakang kamar 07" },
    { flag: "hotspot:tangga", label: "Tangga ke lantai tak terdaftar" },
    { flag: "read:note:denah", label: "Pintu ruangan itu tidak digambar" },
  ],
  solution: { requires: ["hotspot:lantai3", "read:note:denah"] },
  ending: {
    title: "Ruangan Hilang",
    body:
      "Denah memperbarui dirinya. Ruang tanpa nomor itu sekarang diberi label 404, " +
      "dan satu ikon kecil: kamu, di dalamnya.",
  },
  hints: [
    "Ketuk area lantai 3, lalu dekat tangga.",
    "Ruangan itu tidak punya nomor di denah.",
  ],
};

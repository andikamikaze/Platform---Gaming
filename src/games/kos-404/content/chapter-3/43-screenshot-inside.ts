import type { LevelDef } from "../../engine/types";

/*
 * Level 43. A screenshot inside a screenshot inside a screenshot.
 */
export const screenshotInside: LevelDef = {
  id: "43",
  number: 43,
  chapter: 3,
  title: "Screenshot Inside Screenshot",
  hook: "Tiga lapis screenshot, satu pesan yang tidak sengaja tertangkap.",
  owner: { name: "Naya S.", number: "0812 7781 2200" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel keempat puluh tiga. Screenshot-nya berlapis.", time: "00:35" },
    { id: "s2", from: "them", text: "Di dalam screenshot ada screenshot lain.", time: "00:35" },
    { id: "s3", from: "them", text: "Cari pesan yang tidak sengaja tertangkap.", time: "00:36" },
  ],
  homeApps: ["gallery", "notes"],
  apps: {
    gallery: [
      {
        id: "shot1",
        title: "screenshot_1.jpg",
        date: "00:10",
        art: "selfie",
        caption: "Screenshot chat. Ada sesuatu di pojok kanan.",
        hotspots: [
          {
            id: "pojok",
            x: 68,
            y: 10,
            w: 26,
            h: 22,
            label: "Pojok kanan atas",
            caption: "Screenshot lain, lebih kecil, tertangkap di pojok.",
          },
        ],
      },
      {
        id: "shot2",
        title: "screenshot_2.jpg",
        date: "00:12",
        art: "corridor",
        caption: "Isi screenshot kedua: 'jangan dibuka'.",
      },
    ],
    notes: [
      {
        id: "lapisan",
        title: "lapisan",
        date: "kemarin",
        body: "Screenshot di dalam screenshot.\nAda tiga lapis.\nYang paling dalam pesan untukku.",
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Lihat screenshot pertama", flag: "view:gallery:shot1" },
    { id: "o2", text: "Periksa pojok kanan atas", flag: "hotspot:pojok" },
    { id: "o3", text: "Lihat screenshot kedua", flag: "view:gallery:shot2" },
  ],
  evidence: [
    { flag: "view:gallery:shot1", label: "Screenshot pertama" },
    { flag: "hotspot:pojok", label: "Ada screenshot lebih kecil di pojok" },
    { flag: "view:gallery:shot2", label: "Lapisan kedua: 'jangan dibuka'" },
  ],
  solution: { requires: ["hotspot:pojok", "view:gallery:shot2"] },
  ending: {
    title: "Lapisan Keempat",
    body:
      "Kamu mengambil screenshot dari screenshot itu. Saat dibuka, lapisan keempat berisi fotomu sekarang, " +
      "sedang memegang ponsel ini.",
  },
  hints: [
    "Ketuk pojok kanan atas screenshot pertama.",
    "Buka juga screenshot kedua untuk membaca pesannya.",
  ],
};

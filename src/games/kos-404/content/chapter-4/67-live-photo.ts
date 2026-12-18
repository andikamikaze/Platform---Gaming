import type { LevelDef } from "../../engine/types";

/*
 * Level 67. A live photo where one frame shows an object absent from the
 * main image.
 */
export const livePhoto: LevelDef = {
  id: "67",
  number: 67,
  chapter: 4,
  title: "Live Photo",
  hook: "Foto bergerak tiga detik, satu frame berisi tangan yang tidak ada.",
  owner: { name: "Salsa R.", number: "0812 2211 6655" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel keenam puluh tujuh. Ini live photo.", time: "01:20" },
    { id: "s2", from: "them", text: "Berhenti di frame yang tepat. Ada yang tidak muncul di foto utama.", time: "01:21" },
  ],
  homeApps: ["gallery", "notes"],
  apps: {
    gallery: [
      {
        id: "live",
        title: "live_photo.jpg",
        date: "03:33",
        art: "room-mirror",
        caption: "Live photo, 3 detik. Ketuk bagian yang berubah.",
        hotspots: [
          {
            id: "frame1",
            x: 10,
            y: 45,
            w: 25,
            h: 25,
            label: "Frame 1",
            caption: "Frame pertama: ruangan kosong.",
          },
          {
            id: "frame2",
            x: 55,
            y: 18,
            w: 30,
            h: 40,
            label: "Frame 2",
            caption: "Frame kedua: ada tangan di cermin, tidak muncul di foto utama.",
          },
        ],
      },
    ],
    notes: [
      {
        id: "live",
        title: "live",
        date: "kemarin",
        body: "Foto bergerak 3 detik.\nHanya satu frame yang menampilkan orang.\nAku tidak bisa menghentikannya tepat di situ.",
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Lihat live photo", flag: "view:gallery:live" },
    { id: "o2", text: "Ketuk frame dengan tangan", flag: "hotspot:frame2" },
    { id: "o3", text: "Baca catatan live", flag: "read:note:live" },
  ],
  evidence: [
    { flag: "view:gallery:live", label: "Live photo 3 detik" },
    { flag: "hotspot:frame2", label: "Frame 2: tangan di cermin" },
    { flag: "hotspot:frame1", label: "Frame 1: ruangan kosong" },
    { flag: "read:note:live", label: "Pemilik tidak bisa menghentikan di frame itu" },
  ],
  solution: { requires: ["hotspot:frame2", "read:note:live"] },
  ending: {
    title: "Frame Terakhir",
    body:
      "Live photo berputar sendiri. Frame terakhir menampilkan kamu, dari belakang, " +
      "sedang menonton frame ini.",
  },
  hints: [
    "Kedua sisi foto bisa diketuk.",
    "Cari frame yang menampilkan objek berbeda dari foto utama.",
  ],
};

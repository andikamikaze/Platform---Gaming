import type { LevelDef } from "../../engine/types";

/*
 * Level 50. A camera photo the owner never took, from a corner of the room.
 */
export const someoneTookAPicture: LevelDef = {
  id: "50",
  number: 50,
  chapter: 3,
  title: "Someone Took a Picture",
  hook: "Foto dari kamera, diambil dari sudut ruangan yang tidak bisa dijangkau.",
  owner: { name: "Arif N.", number: "0812 4490 1122" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel kelima puluh. Ada foto yang tidak diingat pemiliknya.", time: "23:40" },
    { id: "s2", from: "them", text: "Dari kamera belakang. Sudutnya aneh.", time: "23:40" },
    { id: "s3", from: "them", text: "Periksa sudut ruangan di foto lain.", time: "23:41" },
  ],
  homeApps: ["gallery", "chat"],
  apps: {
    gallery: [
      {
        id: "kamera",
        title: "kamera_terakhir.jpg",
        date: "03:33",
        art: "selfie",
        caption: "Foto dari kamera. Pemilik tidak ingat memotret ini.",
        hotspots: [
          {
            id: "sudut",
            x: 6,
            y: 18,
            w: 32,
            h: 52,
            label: "Sudut ruangan",
            caption: "Kamar kosong. Tidak ada orang. Tapi foto ini diambil dari sudut ruangan.",
          },
        ],
      },
    ],
    chat: [
      {
        id: "dita",
        name: "Dita",
        day: "Hari ini",
        messages: [
          { id: "d1", from: "them", text: "Kamu yang foto tadi?", time: "03:34" },
          { id: "d2", from: "me", text: "Bukan. Aku sedang pegang ponsel.", time: "03:35" },
          { id: "d3", from: "them", text: "Berarti ada yang lain di kamar itu.", time: "03:36" },
        ],
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Lihat foto kamera terakhir", flag: "view:gallery:kamera" },
    { id: "o2", text: "Periksa sudut ruangan", flag: "hotspot:sudut" },
    { id: "o3", text: "Baca chat Dita", flag: "read:chat:dita" },
  ],
  evidence: [
    { flag: "view:gallery:kamera", label: "Foto kamera bertanggal 03:33" },
    { flag: "hotspot:sudut", label: "Foto diambil dari sudut yang tidak mungkin dijangkau pemilik" },
    { flag: "read:chat:dita", label: "Pemilik sedang memegang ponsel saat foto itu dibuat" },
  ],
  solution: { requires: ["hotspot:sudut", "read:chat:dita"] },
  ending: {
    title: "Foto Berikutnya",
    body:
      "Kamera mengambil foto baru: kamu, dari belakang, sedang membaca layar ini. " +
      "Tanggalnya 03:33 besok.",
  },
  hints: [
    "Ketuk sudut kiri foto.",
    "Chat membuktikan pemilik sedang memegang ponsel saat foto dibuat.",
  ],
};

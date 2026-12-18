import type { LevelDef } from "../../engine/types";

/*
 * Level 38. A panorama looks normal until one object appears on only one
 * side, matching a symbol in a note.
 */
export const panorama: LevelDef = {
  id: "38",
  number: 38,
  chapter: 2,
  title: "Panorama",
  hook: "Panorama yang tampak normal, dengan satu objek yang hanya ada di satu sisi.",
  owner: { name: "Ilham S.", number: "0857 6610 3300" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel ketiga puluh delapan. Foto panorama koridor.", time: "23:30" },
    { id: "s2", from: "them", text: "Ada objek yang hanya muncul di satu bagian.", time: "23:30" },
    { id: "s3", from: "them", text: "Cocokkan dengan simbol di catatan.", time: "23:31" },
  ],
  homeApps: ["gallery", "notes"],
  apps: {
    gallery: [
      {
        id: "panorama",
        title: "panorama.jpg",
        date: "23:20",
        art: "corridor",
        caption: "Koridor lantai 4, panorama. Geser dan periksa kedua ujungnya.",
        hotspots: [
          {
            id: "kiri",
            x: 4,
            y: 30,
            w: 18,
            h: 40,
            label: "Sisi kiri",
            caption: "Menara air di kejauhan. Tidak ada yang aneh.",
          },
          {
            id: "kanan",
            x: 72,
            y: 22,
            w: 24,
            h: 48,
            label: "Sisi kanan",
            caption: "Ada pintu dengan simbol 404, sama seperti di catatan.",
          },
        ],
      },
    ],
    notes: [
      {
        id: "simbol",
        title: "simbol",
        date: "kemarin",
        body: "Simbol yang aku gambar di pintu: 404.\nKalau kamu menemukannya di foto, itu kamar yang sama.",
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Lihat panorama", flag: "view:gallery:panorama" },
    { id: "o2", text: "Periksa sisi kanan", flag: "hotspot:kanan" },
    { id: "o3", text: "Baca catatan simbol", flag: "read:note:simbol" },
  ],
  evidence: [
    { flag: "view:gallery:panorama", label: "Panorama koridor lantai 4" },
    { flag: "hotspot:kanan", label: "Pintu bersimbol 404 di sisi kanan" },
    { flag: "hotspot:kiri", label: "Sisi kiri normal: menara air" },
    { flag: "read:note:simbol", label: "Catatan menggambar simbol 404 di pintu" },
  ],
  solution: { requires: ["hotspot:kanan", "read:note:simbol"] },
  ending: {
    title: "Foto Penuh",
    body:
      "Panorama bergeser sendiri ke bagian yang belum pernah ada: kamar 404 dari dalam. " +
      "Di cerminnya, kamu sedang memegang ponsel ini.",
  },
  hints: [
    "Kedua ujung panorama bisa diketuk.",
    "Catatan menyebut simbol 404 di pintu.",
  ],
};

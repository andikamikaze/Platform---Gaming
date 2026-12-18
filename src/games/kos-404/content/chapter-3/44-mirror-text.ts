import type { LevelDef } from "../../engine/types";

/*
 * Level 44. Mirrored note: the player flips the text to read it.
 */
export const mirrorText: LevelDef = {
  id: "44",
  number: 44,
  chapter: 3,
  title: "Mirror Text",
  hook: "Catatan yang ditulis dari dalam cermin.",
  owner: { name: "Bima K.", number: "0857 1102 3344" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel keempat puluh empat. Ada catatan terbalik.", time: "01:55" },
    { id: "s2", from: "them", text: "Coba balik teksnya. Ada tombolnya.", time: "01:55" },
    { id: "s3", from: "them", text: "Lalu cocokkan dengan simbol di galeri.", time: "01:56" },
  ],
  homeApps: ["notes", "gallery"],
  apps: {
    notes: [
      {
        id: "pesan",
        title: "pesan",
        date: "03:33",
        mirror: true,
        body: "Jangan percaya pengirim. Kamar 404 ada di belakangmu.",
      },
    ],
    gallery: [
      {
        id: "simbol",
        title: "simbol.jpg",
        date: "01:40",
        art: "room-mirror",
        caption: "Simbol di dinding kamar.",
        hotspots: [
          {
            id: "simbol",
            x: 30,
            y: 20,
            w: 34,
            h: 30,
            label: "Simbol",
            caption: "Panah menunjuk ke belakang. Sama seperti isi catatan.",
          },
        ],
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Baca catatan pesan", flag: "read:note:pesan" },
    { id: "o2", text: "Periksa simbol di galeri", flag: "hotspot:simbol" },
  ],
  evidence: [
    { flag: "read:note:pesan", label: "'Jangan percaya pengirim. Kamar 404 ada di belakangmu.'" },
    { flag: "hotspot:simbol", label: "Simbol panah menunjuk ke belakang" },
  ],
  solution: { requires: ["read:note:pesan", "hotspot:simbol"] },
  ending: {
    title: "Teks Cermin",
    body:
      "Catatan itu berubah sendiri: 'Kamu membacaku dari kiri ke kanan. " +
      "Aku menulisnya dari dalam cermin.'",
  },
  hints: [
    "Tekan 'Balik teks' untuk membaca catatan.",
    "Buka foto simbol dan ketuk dindingnya.",
  ],
};

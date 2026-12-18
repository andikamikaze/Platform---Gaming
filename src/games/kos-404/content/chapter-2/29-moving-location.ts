import type { LevelDef } from "../../engine/types";

/*
 * Level 29. Location history shows impossible moves: the same phone in two
 * places minutes apart, and one coordinate that keeps changing address.
 */
export const movingLocation: LevelDef = {
  id: "29",
  number: 29,
  chapter: 2,
  title: "Moving Location",
  hook: "Ponsel yang berpindah 12 kilometer dalam satu menit.",
  owner: { name: "Karin W.", number: "0819 2200 6633" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel kedua puluh sembilan. Riwayat lokasinya mustahil.", time: "02:15" },
    { id: "s2", from: "them", text: "Pindah 12 kilometer dalam satu menit. Dua kali.", time: "02:15" },
    { id: "s3", from: "them", text: "Cocokkan dengan chat dan fotonya.", time: "02:16" },
  ],
  homeApps: ["location", "chat", "gallery"],
  apps: {
    location: [
      { id: "l1", time: "03:01", place: "Kos Melati 4", note: "Wi-Fi: KOS-MELATI" },
      { id: "l2", time: "03:03", place: "Kos Melati 4", note: "Akurasi 12 m" },
      { id: "l3", time: "03:04", place: "Stasiun Tawang", note: "12 km dari titik sebelumnya" },
      { id: "l4", time: "03:33", place: "Kos Melati 4", note: "Koordinat sama, alamat berbeda: Jl. Melati 4 No. 404" },
      { id: "l5", time: "03:34", place: "Stasiun Tawang", note: "12 km lagi" },
    ],
    chat: [
      {
        id: "dita",
        name: "Dita",
        day: "Malam ini",
        messages: [
          { id: "d1", from: "them", text: "Kamu di mana?", time: "03:02" },
          { id: "d2", from: "me", text: "Di rumah.", time: "03:03" },
          { id: "d3", from: "them", text: "Aku telepon ke rumahmu. Tidak ada yang angkat.", time: "03:05" },
          { id: "d4", from: "me", text: "Aku di rumah.", time: "03:33" },
        ],
      },
    ],
    gallery: [
      {
        id: "peta",
        title: "peta_rute.jpg",
        date: "03:30",
        art: "corridor",
        caption: "Titik merah berkedip di dua tempat sekaligus.",
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Baca entri lokasi 03:03", flag: "read:location:l2" },
    { id: "o2", text: "Baca entri lokasi 03:33", flag: "read:location:l4" },
    { id: "o3", text: "Baca chat Dita", flag: "read:chat:dita" },
  ],
  evidence: [
    { flag: "read:location:l2", label: "03:03 di Kos Melati 4" },
    { flag: "read:location:l4", label: "03:33 koordinat sama, alamat berbeda: No. 404" },
    { flag: "read:chat:dita", label: "Pemilik bilang di rumah, telepon tidak diangkat" },
    { flag: "read:location:l3", label: "03:04 ponsel sudah 12 km jauhnya" },
  ],
  solution: { requires: ["read:location:l2", "read:location:l4", "read:chat:dita"] },
  ending: {
    title: "Lokasi Anda",
    body:
      "Aplikasi lokasi menampilkan posisi barumu: Kos Melati 4, lantai 4, kamar 404. " +
      "Statusnya: 'Anda di sini sejak 03:33.'",
  },
  hints: [
    "Perhatikan jarak antar entri dan waktunya.",
    "Satu koordinat bisa punya dua alamat di log ini.",
  ],
};

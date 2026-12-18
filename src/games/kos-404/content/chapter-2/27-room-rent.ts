import type { LevelDef } from "../../engine/types";

/*
 * Level 27. Rent keeps being paid for a room the landlord says was never
 * rented out.
 */
export const roomRent: LevelDef = {
  id: "27",
  number: 27,
  chapter: 2,
  title: "Room Rent",
  hook: "Sewa terus dibayar untuk kamar yang katanya tidak pernah disewakan.",
  owner: { name: "Rina D.", number: "0856 1200 8877" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel kedua puluh tujuh. Ada mutasi pembayaran aneh.", time: "20:10" },
    { id: "s2", from: "them", text: "Sewa kamar dibayar tiap bulan, tapi pemilik kos bilang kamarnya tidak disewakan.", time: "20:10" },
    { id: "s3", from: "them", text: "Cocokkan tanggalnya dengan chat.", time: "20:11" },
  ],
  homeApps: ["notes", "chat", "contacts"],
  apps: {
    notes: [
      {
        id: "mutasi",
        title: "mutasi",
        date: "kemarin",
        body:
          "01/06  Rp 900.000  KAMAR 404\n01/07  Rp 900.000  KAMAR 404\n01/08  Rp 900.000  KAMAR 404\n01/09  Rp 900.000  KAMAR 404\n\npengirim: 0812 4040 4040",
      },
    ],
    contacts: [
      {
        id: "pemilik",
        name: "Pemilik Kos",
        number: "0812 1188 4455",
        note: "Ibu yang mengurus kos. Kamar 404 katanya kosong.",
      },
    ],
    chat: [
      {
        id: "pemilik",
        name: "Pemilik Kos",
        contactId: "pemilik",
        day: "Hari ini",
        messages: [
          { id: "p1", from: "me", text: "Bu, kamar 404 masih disewa?", time: "19:02" },
          { id: "p2", from: "them", text: "Tidak. Kamar itu kosong dari dulu.", time: "19:04" },
          { id: "p3", from: "me", text: "Tapi sewa masuk tiap bulan.", time: "19:05" },
          { id: "p4", from: "them", text: "Siapa yang bayar?", time: "19:06" },
          { id: "p5", from: "me", text: "Nomornya 0812 4040 4040.", time: "19:07" },
        ],
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Baca mutasi pembayaran", flag: "read:note:mutasi" },
    { id: "o2", text: "Baca chat pemilik kos", flag: "read:chat:pemilik" },
    { id: "o3", text: "Buka kontak pemilik kos", flag: "read:contact:pemilik" },
  ],
  evidence: [
    { flag: "read:note:mutasi", label: "Sewa kamar 404 dibayar tiap bulan oleh 0812 4040 4040" },
    { flag: "read:chat:pemilik", label: "Pemilik kos: kamar 404 kosong dari dulu" },
    { flag: "read:contact:pemilik", label: "Pemilik kos tidak tahu siapa penyewanya" },
  ],
  solution: { requires: ["read:note:mutasi", "read:chat:pemilik", "read:contact:pemilik"] },
  ending: {
    title: "Kuitansi",
    body:
      "Satu kuitansi baru muncul di catatan: sewa bulan ini, kamar 404, lunas. " +
      "Di kolom catatan tertulis: 'Penghuni ke-8 sudah pindah.'",
  },
  hints: [
    "Nomor pengirim di mutasi sama dengan kontak 404 di level lain.",
    "Pemilik kos mengira kamar itu kosong.",
  ],
};

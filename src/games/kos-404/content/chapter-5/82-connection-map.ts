import type { LevelDef } from "../../engine/types";

/*
 * Level 82. Every case connects to one number that never sent a message
 * directly.
 */
export const connectionMap: LevelDef = {
  id: "82",
  number: 82,
  chapter: 5,
  title: "The Connection Map",
  hook: "Satu nomor menghubungkan semua kasus, tapi tidak pernah mengirim pesan.",
  owner: { name: "Arsip: Peta Koneksi", number: "0000" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel kedelapan puluh dua. Peta semua nomor.", time: "02:30" },
    { id: "s2", from: "them", text: "Cari kontak yang selalu terhubung, tapi tidak pernah mengirim pesan.", time: "02:30" },
    { id: "s3", from: "them", text: "Dia ada di setiap kasus.", time: "02:31" },
  ],
  homeApps: ["contacts", "notes"],
  apps: {
    contacts: [
      { id: "rani", name: "Rani", number: "0813 3390 7742" },
      { id: "bayu", name: "Bayu", number: "0838 1120 4477" },
      { id: "mbak_al", name: "Mbak Al", number: "0812 4040 8888" },
      { id: "admin", name: "Admin", number: "0812 4040 4040" },
      {
        id: "404",
        name: "404",
        number: "0812 4040 4040",
        note: "Ada di semua kasus. Tidak pernah mengirim pesan langsung.",
      },
    ],
    notes: [
      {
        id: "peta",
        title: "peta",
        date: "kemarin",
        body:
          "Semua nama pernah muncul di kasus berbeda.\nYang menghubungkan semuanya: nomor 0812 4040 4040.\nNomor itu tidak pernah mengirim pesan langsung.",
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Baca catatan peta", flag: "read:note:peta" },
    { id: "o2", text: "Buka kontak 404", flag: "read:contact:404" },
  ],
  evidence: [
    { flag: "read:note:peta", label: "Nomor 0812 4040 4040 menghubungkan semua kasus" },
    { flag: "read:contact:404", label: "404 tidak pernah mengirim pesan langsung" },
  ],
  solution: { requires: ["read:note:peta", "read:contact:404"] },
  ending: {
    title: "Peta Lengkap",
    body:
      "Di peta, satu simpul tidak punya garis keluar. Nomornya nomormu sendiri. " +
      "Di bawahnya tertulis: 'Pengunjung ke-8.'",
  },
  hints: [
    "Cari nomor yang sama di banyak kontak.",
    "Nomor itu menghubungkan kasus tanpa pernah mengirim pesan.",
  ],
};

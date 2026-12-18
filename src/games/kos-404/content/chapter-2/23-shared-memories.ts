import type { LevelDef } from "../../engine/types";

/*
 * Level 23. Three shared photos across the years contain the same person,
 * who is not on the residents list.
 */
export const sharedMemories: LevelDef = {
  id: "23",
  number: 23,
  chapter: 2,
  title: "Shared Memories",
  hook: "Tiga foto, tiga tahun, satu orang yang tidak pernah berubah.",
  owner: { name: "Mira S.", number: "0813 6620 4417" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel kedua puluh tiga. Album bersama penghuni.", time: "01:05" },
    { id: "s2", from: "them", text: "Urutkan fotonya berdasarkan tanggal.", time: "01:05" },
    { id: "s3", from: "them", text: "Ada satu orang yang muncul di semuanya, tapi tidak tercatat sebagai penghuni.", time: "01:06" },
  ],
  homeApps: ["gallery", "contacts", "notes"],
  apps: {
    gallery: [
      { id: "foto1", title: "foto_bersama_1.jpg", date: "2021", art: "corridor", caption: "Foto bersama, 2021." },
      { id: "foto2", title: "foto_bersama_2.jpg", date: "2023", art: "room-mirror", caption: "Foto bersama, 2023." },
      { id: "foto3", title: "foto_bersama_3.jpg", date: "2025", art: "selfie", caption: "Foto bersama, 2025." },
    ],
    contacts: [
      {
        id: "al",
        name: "Al",
        number: "0812 4040 8888",
        note: "Muncul di semua foto. Tidak tercatat sebagai penghuni.",
      },
    ],
    notes: [
      {
        id: "urutan",
        title: "urutan",
        date: "kemarin",
        body: "Urutan foto: 2021, 2023, 2025.\nDi setiap foto ada satu orang yang sama.\nWajahnya tidak berubah.",
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Lihat foto 2021", flag: "view:gallery:foto1" },
    { id: "o2", text: "Lihat foto 2023", flag: "view:gallery:foto2" },
    { id: "o3", text: "Buka kontak Al", flag: "read:contact:al" },
  ],
  evidence: [
    { flag: "view:gallery:foto1", label: "Foto 2021" },
    { flag: "view:gallery:foto2", label: "Foto 2023" },
    { flag: "read:contact:al", label: "Al ada di semua foto, bukan penghuni" },
    { flag: "read:note:urutan", label: "Wajah yang sama tidak berubah selama empat tahun" },
  ],
  solution: { requires: ["view:gallery:foto1", "view:gallery:foto2", "read:contact:al"] },
  ending: {
    title: "Kenangan Bersama",
    body:
      "Di album muncul foto keempat, bertanggal besok. Kamu ada di dalamnya, berdiri di antara penghuni lama. " +
      "Wajahmu yang sekarang.",
  },
  hints: [
    "Buka ketiga foto dan perhatikan orang yang posisinya sama.",
    "Kontak Al tidak punya nomor kamar.",
  ],
};

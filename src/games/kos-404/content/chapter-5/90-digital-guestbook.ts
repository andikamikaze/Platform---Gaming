import type { LevelDef } from "../../engine/types";

/*
 * Level 90. A guestbook spanning decades with one name that never ages.
 */
export const digitalGuestbook: LevelDef = {
  id: "90",
  number: 90,
  chapter: 5,
  title: "Digital Guestbook",
  hook: "Buku tamu digital dari banyak tahun, satu nama tanpa usia.",
  owner: { name: "Arsip: Buku Tamu", number: "---" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel kesembilan puluh. Buku tamu digital kos.", time: "01:30" },
    { id: "s2", from: "them", text: "Nama yang sama muncul di tahun berbeda.", time: "01:30" },
    { id: "s3", from: "them", text: "Fotonya tidak berubah.", time: "01:31" },
  ],
  homeApps: ["notes", "contacts", "gallery"],
  apps: {
    notes: [
      {
        id: "tamu",
        title: "tamu",
        date: "kemarin",
        body:
          "1998 - Rani\n2009 - Bayu\n2015 - Sari\n2025 - Rani\n\n(nama sama, foto sama, usia sama)",
      },
    ],
    contacts: [
      { id: "rani", name: "Rani", number: "0813 3390 7742", note: "Terdaftar 1998 dan 2025." },
    ],
    gallery: [
      {
        id: "tamu",
        title: "tamu.jpg",
        date: "2025",
        art: "selfie",
        caption: "Foto tamu 2025.",
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Baca buku tamu", flag: "read:note:tamu" },
    { id: "o2", text: "Buka kontak Rani", flag: "read:contact:rani" },
    { id: "o3", text: "Lihat foto tamu", flag: "view:gallery:tamu" },
  ],
  evidence: [
    { flag: "read:note:tamu", label: "Rani tercatat 1998 dan 2025" },
    { flag: "read:contact:rani", label: "Kontak Rani terdaftar di dua tahun berbeda" },
    { flag: "view:gallery:tamu", label: "Foto tamu 2025" },
  ],
  solution: { requires: ["read:note:tamu", "view:gallery:tamu"] },
  ending: {
    title: "Baris Baru",
    body:
      "Baris baru muncul di buku tamu: '2025 - Kamu'. Fotonya sudah terpasang.",
  },
  hints: [
    "Bandingkan nama yang muncul di tahun-tahun berbeda.",
    "Lihat foto tamu terakhir untuk wajah yang sama.",
  ],
};

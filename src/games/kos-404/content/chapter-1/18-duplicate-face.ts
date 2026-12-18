import type { LevelDef } from "../../engine/types";

/*
 * Level 18. The same face appears in photos two years apart without ageing,
 * and two contacts share one number.
 */
export const duplicateFace: LevelDef = {
  id: "18",
  number: 18,
  chapter: 1,
  title: "Duplicate Face",
  hook: "Wajah yang sama di dua foto, dua tahun berbeda, tanpa bertambah tua.",
  owner: { name: "Alya K.", number: "0881 2200 7788" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel kedelapanbelas. Ada dua foto wajah yang sama.", time: "01:15" },
    { id: "s2", from: "them", text: "Tanggalnya beda dua tahun. Wajahnya tidak berubah.", time: "01:15" },
    { id: "s3", from: "them", text: "Cek kontaknya juga. Ada dua nama untuk satu nomor.", time: "01:16" },
  ],
  homeApps: ["gallery", "contacts", "chat"],
  apps: {
    gallery: [
      {
        id: "foto1",
        title: "selfie_2023.jpg",
        date: "12 Jun 2023",
        art: "selfie",
        caption: "Alya, 2023.",
      },
      {
        id: "foto2",
        title: "kamar_2025.jpg",
        date: "02 Mar 2025",
        art: "room-mirror",
        caption: "Dikatakan kamar Alya, 2025.",
        hotspots: [
          {
            id: "wajah",
            x: 20,
            y: 14,
            w: 36,
            h: 40,
            label: "Wajah di cermin",
            caption: "Wajahnya sama persis dengan selfie 2023, tidak menua dua tahun.",
          },
        ],
      },
    ],
    contacts: [
      { id: "alya", name: "Alya", number: "0812 4040 7777", note: "Teman sekolah." },
      { id: "mbak_al", name: "Mbak Al", number: "0812 4040 7777", note: "Dari kos. Tidak punya kamar." },
    ],
    chat: [
      {
        id: "mbak_al",
        name: "Mbak Al",
        contactId: "mbak_al",
        day: "Hari ini",
        messages: [
          { id: "a1", from: "them", text: "Kamu sudah lihat fotoku di kamar?", time: "01:00" },
          { id: "a2", from: "me", text: "Itu kamu?", time: "01:02" },
          { id: "a3", from: "them", text: "Itu wajah yang aku pakai sekarang.", time: "01:03" },
        ],
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Lihat selfie 2023", flag: "view:gallery:foto1" },
    { id: "o2", text: "Periksa wajah di cermin", flag: "hotspot:wajah" },
    { id: "o3", text: "Buka kontak Mbak Al", flag: "read:contact:mbak_al" },
  ],
  evidence: [
    { flag: "view:gallery:foto1", label: "Selfie Alya, 12 Jun 2023" },
    { flag: "hotspot:wajah", label: "Wajah yang sama di foto 2025, tanpa penuaan" },
    { flag: "read:contact:mbak_al", label: "Alya dan Mbak Al memakai nomor yang sama" },
    { flag: "read:chat:mbak_al", label: "Mbak Al: 'Itu wajah yang aku pakai sekarang.'" },
  ],
  solution: { requires: ["view:gallery:foto1", "hotspot:wajah", "read:contact:mbak_al"] },
  ending: {
    title: "Wajah Ganda",
    body:
      "Kamu membandingkan dua foto itu sekali lagi. Tanggalnya berbeda, wajahnya sama. " +
      "Lalu foto 2023 berubah: sekarang tertanggal 2025, dan wajahnya mulai menua.",
  },
  hints: [
    "Buka foto kamar dan ketuk cerminnya.",
    "Dua kontak dengan nomor identik bukan kebetulan.",
  ],
};

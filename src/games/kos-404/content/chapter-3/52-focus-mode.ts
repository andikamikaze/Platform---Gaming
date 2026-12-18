import type { LevelDef } from "../../engine/types";

/*
 * Level 52. Do Not Disturb hides the hours something else was active.
 */
export const focusMode: LevelDef = {
  id: "52",
  number: 52,
  chapter: 3,
  title: "Focus Mode",
  hook: "Notifikasi dibisukan tiap jam 3. Di jam itu ada yang aktif.",
  owner: { name: "Rendi S.", number: "0813 2245 9988" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel kelima puluh dua. Focus mode aktif tiap jam 3.", time: "02:00" },
    { id: "s2", from: "them", text: "Pemilik tidak pernah memasangnya.", time: "02:00" },
    { id: "s3", from: "them", text: "Cek jadwal dan chat.", time: "02:01" },
  ],
  homeApps: ["calendar", "files", "chat"],
  apps: {
    calendar: [
      {
        id: "c1",
        date: "Setiap hari",
        time: "03:00-04:00",
        title: "istirahat",
        body: "Dibuat otomatis. Tidak bisa dihapus.",
      },
      {
        id: "c2",
        date: "Hari ini",
        time: "03:33",
        title: "kontrol kamar 404",
        body: "Berjalan selama focus mode aktif.",
      },
    ],
    files: [
      {
        id: "focus",
        name: "focus_mode.txt",
        kind: "system",
        size: "1 KB",
        body:
          "Do Not Disturb aktif 03:00-04:00 setiap hari.\nSelama itu semua notifikasi dibisukan.\nPengecualian: aplikasi 404.",
      },
    ],
    chat: [
      {
        id: "dita",
        name: "Dita",
        day: "Hari ini",
        messages: [
          { id: "d1", from: "them", text: "Kamu kenapa tidak pernah balas jam 3?", time: "03:40" },
          { id: "d2", from: "me", text: "Aku tidur. Ponselku dibisukan otomatis.", time: "03:41" },
          { id: "d3", from: "them", text: "Tapi ada yang aktif di ponselmu jam itu.", time: "03:42" },
        ],
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Buka file focus mode", flag: "open:file:focus" },
    { id: "o2", text: "Buka kalender", flag: "open:calendar" },
    { id: "o3", text: "Baca chat Dita", flag: "read:chat:dita" },
  ],
  evidence: [
    { flag: "open:file:focus", label: "DND 03:00-04:00, pengecualian aplikasi 404" },
    { flag: "open:calendar", label: "Kontrol kamar 404 berjalan selama DND" },
    { flag: "read:chat:dita", label: "Pemilik tidur, tapi ada yang aktif" },
  ],
  solution: { requires: ["open:file:focus", "open:calendar", "read:chat:dita"] },
  ending: {
    title: "Mode Fokus",
    body:
      "Focus mode menyala sendiri. Layar menampilkan: '1 jam 33 menit fokus'. " +
      "Di bawahnya: 'Aplikasi 404 mengecualikan dirinya.'",
  },
  hints: [
    "Ada pengecualian untuk satu aplikasi di file focus mode.",
    "Kalender mencatat apa yang berjalan saat DND aktif.",
  ],
};

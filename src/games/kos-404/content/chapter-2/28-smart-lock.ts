import type { LevelDef } from "../../engine/types";

/*
 * Level 28. The smart lock logs an entry while every resident claims to be
 * away.
 */
export const smartLock: LevelDef = {
  id: "28",
  number: 28,
  chapter: 2,
  title: "Smart Lock",
  hook: "Kunci pintu digital terbuka saat semua penghuni mengaku di luar.",
  owner: { name: "Adit P.", number: "0812 8890 4433" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel kedua puluh delapan. Log kunci pintu digital.", time: "03:05" },
    { id: "s2", from: "them", text: "Ada akses di luar jam normal. Bandingkan dengan jadwal penghuni.", time: "03:05" },
    { id: "s3", from: "them", text: "Semua orang bilang mereka di luar saat itu.", time: "03:06" },
  ],
  homeApps: ["files", "calendar", "chat"],
  apps: {
    files: [
      {
        id: "lock",
        name: "lock_activity.log",
        kind: "system",
        size: "2 KB",
        body:
          "01:58  pintu utama   dibuka    PIN 0707\n02:03  kamar 404     dibuka    PIN 0404\n02:33  kamar 404     ditutup\n03:33  pintu utama   dibuka    PIN 0707\n03:34  kamar 404     dibuka    PIN 0404",
      },
    ],
    calendar: [
      { id: "c1", date: "Hari ini", time: "01:00", title: "semua penghuni keluar", body: "Acara kos. Wajib hadir." },
      { id: "c2", date: "Hari ini", time: "04:00", title: "kembali ke kos" },
    ],
    chat: [
      {
        id: "grup",
        name: "Kos Melati 4",
        group: true,
        day: "Malam ini",
        messages: [
          { id: "g1", from: "them", sender: "Rani", text: "Aku sudah di luar sejak jam 1.", time: "01:05" },
          { id: "g2", from: "them", sender: "Bayu", text: "Aku juga. Semua di acara kan?", time: "01:06" },
          { id: "g3", from: "them", sender: "Sari", text: "Iya. Kamar 404 jangan dibahas.", time: "01:07" },
          { id: "g4", from: "system", text: "404 membaca pesan ini", time: "02:03" },
        ],
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Buka log kunci", flag: "open:file:lock" },
    { id: "o2", text: "Buka kalender", flag: "open:calendar" },
    { id: "o3", text: "Baca grup penghuni", flag: "read:chat:grup" },
  ],
  evidence: [
    { flag: "open:file:lock", label: "Kamar 404 dibuka 02:03 dan 03:34, PIN 0404" },
    { flag: "open:calendar", label: "Semua penghuni keluar 01:00 sampai 04:00" },
    { flag: "read:chat:grup", label: "'404 membaca pesan ini' saat semua orang di luar" },
  ],
  solution: { requires: ["open:file:lock", "open:calendar", "read:chat:grup"] },
  ending: {
    title: "PIN",
    body:
      "Kunci pintu utamamu berbunyi. Di layar: 'PIN 0707 diterima.' Kamu belum pernah memasang kunci pintu digital di rumahmu.",
  },
  hints: [
    "Log menunjukkan dua kamar dengan PIN berbeda.",
    "Tidak ada penghuni yang mengaku di dalam kos saat PIN itu dipakai.",
  ],
};

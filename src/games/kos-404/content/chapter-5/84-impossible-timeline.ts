import type { LevelDef } from "../../engine/types";

/*
 * Level 84. A timeline with one date that cannot be true; reordering finds
 * the first event.
 */
export const impossibleTimeline: LevelDef = {
  id: "84",
  number: 84,
  chapter: 5,
  title: "The Impossible Timeline",
  hook: "Timeline besar dengan satu tanggal yang tidak mungkin.",
  owner: { name: "Arsip: Timeline", number: "---" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel kedelapan puluh empat. Timeline semua kasus.", time: "02:40" },
    { id: "s2", from: "them", text: "Ada tanggal yang bertentangan.", time: "02:40" },
    { id: "s3", from: "them", text: "Rekonstruksi urutan sebenarnya untuk menemukan peristiwa pertama.", time: "02:41" },
  ],
  homeApps: ["notes", "files"],
  apps: {
    notes: [
      {
        id: "timeline",
        title: "timeline",
        date: "kemarin",
        body:
          "1998 - foto pertama kamar 404\n2009 - kos dibangun\n2015 - penghuni ke-6 hilang\n2021 - foto bersama\n2023 - chat Rani\n2025 - tujuh ponsel ditemukan\n1998 - foto terakhir kamar 404",
      },
    ],
    files: [
      {
        id: "tanggal",
        name: "tanggal_sebenarnya.txt",
        kind: "text",
        size: "1 KB",
        body:
          "Timeline di catatan punya satu tanggal yang salah.\nFoto terakhir kamar 404 bukan 1998.\nTanggal aslinya: 2025-12-17 03:33.",
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Baca timeline", flag: "read:note:timeline" },
    { id: "o2", text: "Buka tanggal sebenarnya", flag: "open:file:tanggal" },
  ],
  evidence: [
    { flag: "read:note:timeline", label: "Foto terakhir bertanggal 1998, sebelum kos dibangun" },
    { flag: "open:file:tanggal", label: "Tanggal asli foto terakhir: 2025-12-17 03:33" },
  ],
  solution: { requires: ["read:note:timeline", "open:file:tanggal"] },
  ending: {
    title: "Peristiwa Pertama",
    body:
      "Timeline diurutkan ulang. Peristiwa pertama bukan 1998. Peristiwa pertama adalah hari ini, " +
      "saat kamu membuka ponsel ini.",
  },
  hints: [
    "Satu tanggal muncul dua kali dengan isi berbeda.",
    "1998 adalah sebelum kos dibangun.",
  ],
};

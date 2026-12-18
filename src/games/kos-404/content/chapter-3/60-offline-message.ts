import type { LevelDef } from "../../engine/types";

/*
 * Level 60. A message sent while the phone was offline, timestamped later
 * than the device could have been on.
 */
export const offlineMessage: LevelDef = {
  id: "60",
  number: 60,
  chapter: 3,
  title: "Offline Message",
  hook: "Pesan terkirim saat ponsel tercatat offline.",
  owner: { name: "Joko P.", number: "0813 2211 4466" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel keenam puluh. Ada pesan dari jam yang mustahil.", time: "03:30" },
    { id: "s2", from: "them", text: "Ponselnya offline, tapi pesannya terkirim.", time: "03:30" },
    { id: "s3", from: "them", text: "Ini yang terakhir di Babak 3.", time: "03:31" },
  ],
  homeApps: ["chat", "files"],
  apps: {
    chat: [
      {
        id: "dita",
        name: "Dita",
        day: "Malam ini",
        messages: [
          { id: "d1", from: "them", text: "Aku kirim pesan ini dari lantai 4.", time: "03:10" },
          { id: "d2", from: "me", text: "Ponselmu offline?", time: "03:12" },
          { id: "d3", from: "them", text: "Tidak. Sinyalnya penuh.", time: "03:13" },
        ],
      },
    ],
    files: [
      {
        id: "status",
        name: "status_perangkat.log",
        kind: "system",
        size: "1 KB",
        body:
          "03:05-03:20: ponsel OFFLINE (tidak ada sinyal)\n03:10: pesan masuk 'Aku kirim pesan ini dari lantai 4'\n03:21: online",
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Baca chat Dita", flag: "read:chat:dita" },
    { id: "o2", text: "Buka status perangkat", flag: "open:file:status" },
  ],
  evidence: [
    { flag: "read:chat:dita", label: "Pesan 'dari lantai 4' jam 03:10" },
    { flag: "open:file:status", label: "Ponsel offline 03:05-03:20, pesan masuk 03:10" },
  ],
  solution: { requires: ["read:chat:dita", "open:file:status"] },
  ending: {
    title: "Pesan Offline",
    body:
      "Pesan baru masuk dari nomor pemain sendiri, tercatat dikirim 03:33 saat ponselmu offline: " +
      "'Aku di kamar 404. Kamu yang mengirim ini.' Babak 3 selesai.",
  },
  chapterEnding:
    "Ponsel tidak lagi bisa dipercaya. Waktu, nama, dan lokasi sudah terbukti bisa berbohong. Yang tersisa hanya catatanmu sendiri.",
  hints: [
    "Bandingkan jam pesan dengan rentang offline di log.",
    "Pesan bisa masuk lewat antrean, tapi log mencatat kapan perangkat mati.",
  ],
};

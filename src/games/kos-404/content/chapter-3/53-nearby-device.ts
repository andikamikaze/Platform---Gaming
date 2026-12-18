import type { LevelDef } from "../../engine/types";

/*
 * Level 53. A Bluetooth device keeps appearing even when the phone is
 * somewhere else.
 */
export const nearbyDevice: LevelDef = {
  id: "53",
  number: 53,
  chapter: 3,
  title: "Nearby Device",
  hook: "Satu perangkat Bluetooth selalu muncul, di mana pun ponselnya.",
  owner: { name: "Widya P.", number: "0857 8890 3322" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel kelima puluh tiga. Log Bluetooth-nya aneh.", time: "00:55" },
    { id: "s2", from: "them", text: "Ada perangkat yang selalu muncul, bahkan saat ponsel di luar kota.", time: "00:55" },
    { id: "s3", from: "them", text: "Cocokkan namanya dengan catatan pemilik.", time: "00:56" },
  ],
  homeApps: ["files", "notes"],
  apps: {
    files: [
      {
        id: "bluetooth",
        name: "bluetooth_log.txt",
        kind: "system",
        size: "2 KB",
        body:
          "Perangkat terdekat:\nKOS404-Audio      -42 dBm\nTenda_2.4         -60 dBm\n404-Speaker       -21 dBm  (selalu muncul)\n\nDi rumah: 404-Speaker -21 dBm\nDi kantor: 404-Speaker -21 dBm\nDi luar kota: 404-Speaker -21 dBm",
      },
    ],
    notes: [
      {
        id: "perangkat",
        title: "perangkat",
        date: "kemarin",
        body: "Aku tidak punya speaker.\nTapi namanya selalu muncul di Bluetooth.\nSinyalnya selalu penuh.",
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Buka log Bluetooth", flag: "open:file:bluetooth" },
    { id: "o2", text: "Baca catatan perangkat", flag: "read:note:perangkat" },
  ],
  evidence: [
    { flag: "open:file:bluetooth", label: "404-Speaker muncul di semua lokasi dengan sinyal penuh" },
    { flag: "read:note:perangkat", label: "Pemilik tidak punya speaker" },
  ],
  solution: { requires: ["open:file:bluetooth", "read:note:perangkat"] },
  ending: {
    title: "Perangkat Dekat",
    body:
      "Daftar Bluetooth menampilkan perangkat baru: 'Kamu'. Sinyalnya penuh, " +
      "bahkan saat ponsel itu ada di tanganmu.",
  },
  hints: [
    "Perhatikan kekuatan sinyal yang tidak berubah.",
    "Pemilik tidak memiliki perangkat itu.",
  ],
};

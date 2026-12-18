import type { LevelDef } from "../../engine/types";

/*
 * Level 10. The owner lives alone, yet the Wi-Fi scan lists a network that
 * only appears at 03:33.
 */
export const unknownWifi: LevelDef = {
  id: "10",
  number: 10,
  chapter: 1,
  title: "Unknown Wi-Fi",
  hook: "Pemiliknya tinggal sendiri, tapi ada jaringan yang hanya muncul tengah malam.",
  owner: { name: "Bagas S.", number: "0878 1230 4450" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel kesepuluh. Pemiliknya bilang tinggal sendiri.", time: "01:05" },
    {
      id: "s2",
      from: "them",
      text: "Tapi log Wi-Fi-nya menunjukkan beberapa jaringan di lantai yang sama.",
      time: "01:05",
    },
    { id: "s3", from: "them", text: "Cocokkan dengan catatannya.", time: "01:06" },
  ],
  homeApps: ["files", "notes", "chat"],
  apps: {
    files: [
      {
        id: "wifi_scan",
        name: "wifi_scan.log",
        kind: "system",
        size: "3 KB",
        body:
          "[02:50] KOS-MELATI      -62 dBm\n[02:50] KOS-MELATI-2    -71 dBm\n[02:50] WARNET-07       -80 dBm\n[03:33] KAMAR404        -21 dBm  (sinyal penuh)\n[03:34] KOS-MELATI      -62 dBm",
      },
    ],
    notes: [
      {
        id: "sendiri",
        title: "sendiri",
        date: "minggu lalu",
        body: "Aku tinggal sendiri di lantai ini.\nTidak ada kamar lain yang terisi.",
      },
      {
        id: "jaringan",
        title: "jaringan",
        date: "kemarin",
        body: "Jaringan yang pernah kupakai:\nKOS-MELATI\nKOS-MELATI-2\nWARNET-07",
      },
    ],
    chat: [
      {
        id: "sari",
        name: "Sari",
        day: "Malam ini",
        messages: [
          { id: "s1", from: "them", text: "Kamu pakai wifi kos?", time: "01:00" },
          { id: "s2", from: "me", text: "Iya. Kenapa?", time: "01:01" },
          { id: "s3", from: "them", text: "Aku lihat ada jaringan baru namanya KAMAR404 jam 3 pagi.", time: "01:02" },
          { id: "s4", from: "me", text: "Itu bukan punyaku.", time: "01:03" },
        ],
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Buka log Wi-Fi", flag: "open:file:wifi_scan" },
    { id: "o2", text: "Baca catatan 'sendiri'", flag: "read:note:sendiri" },
    { id: "o3", text: "Baca chat Sari", flag: "read:chat:sari" },
  ],
  evidence: [
    { flag: "open:file:wifi_scan", label: "KAMAR404 muncul 03:33 dengan sinyal penuh" },
    { flag: "read:note:sendiri", label: "Pemilik yakin tinggal sendiri di lantainya" },
    { flag: "read:chat:sari", label: "Sari juga melihat jaringan KAMAR404" },
    { flag: "read:note:jaringan", label: "Jaringan yang dikenal pemilik: KOS-MELATI, -2, WARNET-07" },
  ],
  solution: { requires: ["open:file:wifi_scan", "read:note:sendiri", "read:chat:sari"] },
  ending: {
    title: "Jaringan Tak Dikenal",
    body:
      "Di daftar Wi-Fi ponselmu sendiri, jaringan bernama KAMAR404 muncul satu baris. " +
      "Sinyalnya penuh. Kamu belum pernah ke kamar itu.",
  },
  hints: [
    "Satu nama jaringan tidak ada di catatan pemilik ponsel.",
    "Perhatikan jam kemunculannya: 03:33.",
  ],
};

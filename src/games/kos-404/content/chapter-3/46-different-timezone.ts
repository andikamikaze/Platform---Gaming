import type { LevelDef } from "../../engine/types";

/*
 * Level 46. Three apps show three timezones; only one sequence is consistent.
 */
export const differentTimezone: LevelDef = {
  id: "46",
  number: 46,
  chapter: 3,
  title: "Different Timezone",
  hook: "Chat, foto, dan kalender memakai zona waktu berbeda.",
  owner: { name: "Yuni A.", number: "0813 8890 4411" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel keempat puluh enam. Jamnya tidak sinkron.", time: "03:20" },
    { id: "s2", from: "them", text: "Chat di WIB, file di WIT, kalender di UTC.", time: "03:20" },
    { id: "s3", from: "them", text: "Tentukan waktu kejadian sebenarnya.", time: "03:21" },
  ],
  homeApps: ["chat", "files", "calendar"],
  apps: {
    chat: [
      {
        id: "dita",
        name: "Dita",
        day: "Malam ini (WIB)",
        messages: [
          { id: "d1", from: "them", text: "Aku di depan kamar 404.", time: "03:03" },
          { id: "d2", from: "me", text: "Jangan masuk.", time: "03:04" },
          { id: "d3", from: "them", text: "Pintunya sudah terbuka.", time: "03:05" },
        ],
      },
    ],
    files: [
      {
        id: "zona",
        name: "zona_waktu.log",
        kind: "system",
        size: "1 KB",
        body:
          "perangkat A: WIB (UTC+7)\nperangkat B: WIT (UTC+9)\nfoto tertanggal: 03:03 (WIT) = 01:03 WIB\nkalender: 03:03 (UTC) = 10:03 WIB",
      },
    ],
    calendar: [
      {
        id: "c1",
        date: "Hari ini",
        time: "03:03",
        title: "kontrol kamar 404",
        body: "Zona waktu: UTC. Artinya 10:03 WIB.",
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Baca chat Dita", flag: "read:chat:dita" },
    { id: "o2", text: "Buka log zona waktu", flag: "open:file:zona" },
    { id: "o3", text: "Buka kalender", flag: "open:calendar" },
  ],
  evidence: [
    { flag: "read:chat:dita", label: "Chat 03:03 WIB: 'Aku di depan kamar 404'" },
    { flag: "open:file:zona", label: "Foto 03:03 WIT sebenarnya 01:03 WIB" },
    { flag: "open:calendar", label: "Kalender 03:03 UTC sebenarnya 10:03 WIB" },
  ],
  solution: { requires: ["read:chat:dita", "open:file:zona", "open:calendar"] },
  ending: {
    title: "Waktu Setempat",
    body:
      "Zona waktu ponsel berubah sendiri ke UTC+9. Jam di layar tetap 03:33, " +
      "tapi tanggalnya sekarang besok.",
  },
  hints: [
    "WIT lebih cepat dua jam dari WIB. UTC lebih lambat tujuh jam.",
    "Cocokkan jam chat dengan jam kejadian di log.",
  ],
};

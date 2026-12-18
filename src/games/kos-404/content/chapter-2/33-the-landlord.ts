import type { LevelDef } from "../../engine/types";

/*
 * Level 33. The landlord says every room is safe; the residents say
 * otherwise. The player decides who to trust.
 */
export const theLandlord: LevelDef = {
  id: "33",
  number: 33,
  chapter: 2,
  title: "The Landlord",
  hook: "Pemilik kos bilang aman. Penghuni bilang sebaliknya.",
  owner: { name: "Vina K.", number: "0813 5510 2200" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel ketiga puluh tiga. Dua cerita yang bertentangan.", time: "20:30" },
    { id: "s2", from: "them", text: "Pemilik kos bilang semua kamar aman.", time: "20:30" },
    { id: "s3", from: "them", text: "Tapi chat pribadi penghuni lain bilang sebaliknya. Kamu pilih yang mana?", time: "20:31" },
  ],
  homeApps: ["chat", "notes"],
  apps: {
    notes: [
      {
        id: "kamar_aman",
        title: "kamar aman",
        date: "kemarin",
        body: "Pemilik kos: 'Semua kamar aman.'\nDia bilang itu sebelum aku tanya kamar 404.",
      },
    ],
    chat: [
      {
        id: "pemilik",
        name: "Pemilik Kos",
        day: "Hari ini",
        messages: [
          { id: "p1", from: "them", text: "Semua kamar aman. Jangan khawatir.", time: "19:00" },
          { id: "p2", from: "me", text: "Termasuk kamar 404?", time: "19:02" },
          { id: "p3", from: "them", text: "Kamar itu tidak perlu dibahas.", time: "19:03" },
        ],
      },
      {
        id: "penghuni",
        name: "Penghuni Lantai 4",
        day: "Hari ini",
        messages: [
          { id: "r1", from: "them", text: "Ada yang aneh di lantai 4.", time: "19:10" },
          { id: "r2", from: "me", text: "Apa?", time: "19:11" },
          { id: "r3", from: "them", text: "Pintu 404 terbuka sendiri tiap jam 3.", time: "19:12" },
        ],
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Baca chat pemilik kos", flag: "read:chat:pemilik" },
    { id: "o2", text: "Baca chat penghuni lantai 4", flag: "read:chat:penghuni" },
    { id: "o3", text: "Baca catatan kamar aman", flag: "read:note:kamar_aman" },
  ],
  evidence: [
    { flag: "read:chat:pemilik", label: "Pemilik kos menghindari pertanyaan kamar 404" },
    { flag: "read:chat:penghuni", label: "Penghuni: pintu 404 terbuka sendiri tiap jam 3" },
    { flag: "read:note:kamar_aman", label: "Klaim 'aman' dibuat sebelum ditanya" },
  ],
  replyRounds: [
    {
      id: "l33",
      prompt: "Siapa yang kamu percaya?",
      requires: ["read:chat:pemilik", "read:chat:penghuni"],
      options: [
        {
          id: "penghuni",
          text: "Penghuni lantai 4. Ada detail yang bisa dicek.",
          response: [{ id: "l33a", from: "them", text: "Bagus. Pemilik kos berhenti membalas pesanku." }],
        },
        {
          id: "pemilik",
          text: "Pemilik kos. Dia yang punya bangunannya.",
          response: [{ id: "l33b", from: "them", text: "...Dia bilang kamar 404 tidak perlu dibahas. Aku tidak percaya itu." }],
        },
      ],
    },
  ],
  solution: { requires: ["read:chat:pemilik", "read:chat:penghuni", "read:note:kamar_aman"] },
  ending: {
    title: "Kontrak Baru",
    body:
      "Sebuah dokumen muncul di catatan: kontrak sewa kamar 404, atas namamu, sudah ditandatangani. " +
      "Tanggal mulai: hari ini.",
  },
  hints: [
    "Klaim 'semua aman' dibuat sebelum ada pertanyaan.",
    "Penghuni lantai 4 memberi detail yang bisa dicek.",
  ],
};

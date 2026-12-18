import type { LevelDef } from "../../engine/types";

/*
 * Level 87. A group of strangers who each received the same first message.
 */
export const previousStrangers: LevelDef = {
  id: "87",
  number: 87,
  chapter: 5,
  title: "The Previous Strangers",
  hook: "Orang-orang asing yang pernah menerima pesan seperti kamu.",
  owner: { name: "Arsip: Strangers", number: "---" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel kedelapan puluh tujuh. Ada grup orang asing.", time: "01:00" },
    { id: "s2", from: "them", text: "Semuanya pernah menerima pesan pembuka yang sama.", time: "01:00" },
    { id: "s3", from: "them", text: "Cari kesamaan pengalaman mereka.", time: "01:01" },
  ],
  homeApps: ["chat", "notes"],
  apps: {
    chat: [
      {
        id: "grup",
        name: "Orang Asing",
        group: true,
        day: "Tahun ini",
        messages: [
          { id: "g1", from: "them", sender: "Pengirim 1", text: "Aku juga menerima pesan dari nomor itu.", time: "23:47" },
          { id: "g2", from: "them", sender: "Pengirim 2", text: "Jam 23:47. Persis.", time: "23:48" },
          { id: "g3", from: "them", sender: "Pengirim 3", text: "Aku disuruh mencari pemilik ponsel yang tidak ada.", time: "23:49" },
          { id: "g4", from: "them", sender: "Pengirim 1", text: "Kamu yang ke berapa?", time: "23:50" },
        ],
      },
    ],
    notes: [
      {
        id: "kesamaan",
        title: "kesamaan",
        date: "kemarin",
        body:
          "Semua dari kami menerima pesan pertama jam 23:47.\nNomornya sama: +62 813 9920 1188.\nSemua disuruh mencari pemilik ponsel.",
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Baca grup orang asing", flag: "read:chat:grup" },
    { id: "o2", text: "Baca catatan kesamaan", flag: "read:note:kesamaan" },
  ],
  evidence: [
    { flag: "read:chat:grup", label: "Semua menerima pesan dari nomor yang sama" },
    { flag: "read:note:kesamaan", label: "Pesan pertama selalu jam 23:47" },
  ],
  solution: { requires: ["read:chat:grup", "read:note:kesamaan"] },
  ending: {
    title: "Kamu Bukan Yang Pertama",
    body:
      "Grup itu menampilkan anggota baru: kamu. Pesan pertama di grup, dari 404: " +
      "'Yang kedelapan akhirnya bergabung.'",
  },
  hints: [
    "Bandingkan jam pesan pertama di grup dengan catatan.",
    "Nomor pengirim sama untuk semua orang.",
  ],
};

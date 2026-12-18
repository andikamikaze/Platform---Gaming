import type { LevelDef } from "../../engine/types";

/*
 * Level 78. A poll with six votes in a five-member group.
 */
export const missingPoll: LevelDef = {
  id: "78",
  number: 78,
  chapter: 4,
  title: "The Missing Poll",
  hook: "Enam suara di grup berisi lima anggota.",
  owner: { name: "Reni S.", number: "0813 9900 1122" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel ketujuh puluh delapan. Hasil voting aneh.", time: "21:15" },
    { id: "s2", from: "them", text: "Enam suara, padahal anggotanya lima.", time: "21:15" },
    { id: "s3", from: "them", text: "Cari suara tambahan di riwayat grup.", time: "21:16" },
  ],
  homeApps: ["chat", "notes"],
  apps: {
    chat: [
      {
        id: "grup",
        name: "Rapat Penghuni",
        group: true,
        day: "Hari ini",
        messages: [
          { id: "g1", from: "them", sender: "Rani", text: "Voting: setuju kamar 404 disegel?", time: "20:00" },
          { id: "g2", from: "them", sender: "Bayu", text: "Setuju.", time: "20:01" },
          { id: "g3", from: "them", sender: "Sari", text: "Tidak.", time: "20:02" },
          { id: "g4", from: "system", text: "404 bergabung dengan grup", time: "20:03" },
          { id: "g5", from: "them", sender: "404", text: "Setuju.", time: "20:04" },
          { id: "g6", from: "system", text: "404 keluar dari grup", time: "20:05" },
          { id: "g7", from: "them", sender: "Dewi", text: "Kenapa hasilnya enam suara?", time: "20:06" },
        ],
      },
    ],
    notes: [
      {
        id: "poll",
        title: "poll",
        date: "20:10",
        body:
          "Hasil voting: 6 suara.\nAnggota grup: 5.\nSetuju 3, tidak 2, dan 1 suara tanpa nama.",
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Baca grup rapat", flag: "read:chat:grup" },
    { id: "o2", text: "Baca catatan poll", flag: "read:note:poll" },
  ],
  evidence: [
    { flag: "read:chat:grup", label: "404 bergabung, memilih, lalu keluar" },
    { flag: "read:note:poll", label: "6 suara: 3 setuju, 2 tidak, 1 tanpa nama" },
  ],
  solution: { requires: ["read:chat:grup", "read:note:poll"] },
  ending: {
    title: "Suara Ketujuh",
    body:
      "Polling diulang. Hasilnya tujuh suara. Kamu belum memilih, dan daftar anggota sekarang menunjukkan enam orang plus kamu.",
  },
  hints: [
    "Hitung siapa yang memilih di chat.",
    "Satu anggota bergabung dan keluar di antara pesan.",
  ],
};

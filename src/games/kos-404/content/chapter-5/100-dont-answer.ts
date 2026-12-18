import type { LevelDef } from "../../engine/types";

/*
 * Level 100. The last phone. Three choices, four endings: one is hidden
 * behind a file the player may never open.
 */
export const kos404Finale: LevelDef = {
  id: "100",
  number: 100,
  chapter: 5,
  title: "KOS 404: Don't Answer",
  hook: "Ponsel terakhir. Semua aplikasi menampilkan pesan yang sama.",
  owner: { name: "Kamar 404", number: "0000 0000 4040" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel terakhir. Semua aplikasi menampilkan pesan yang sama.", time: "03:33" },
    { id: "s2", from: "them", text: "Chat baru muncul dari nomor pemain sendiri.", time: "03:33" },
    { id: "s3", from: "them", text: "Kamu harus memilih. Aku tidak bisa membantu lagi.", time: "03:34" },
  ],
  homeApps: ["notes", "chat", "files"],
  apps: {
    notes: [
      {
        id: "semua",
        title: "semua aplikasi",
        date: "03:33",
        body: "Terima kasih telah menyelesaikan penyelidikan.",
      },
    ],
    files: [
      {
        id: "rahasia",
        name: "404_not_found.txt",
        kind: "system",
        size: "404 B",
        sets: ["secret:404"],
        body:
          "Kamu menemukan file ini.\nSekarang kamu tahu: tidak ada yang hilang.\nKamu memang dipilih.",
      },
    ],
    chat: [
      {
        id: "404",
        name: "404",
        day: "Malam ini",
        messages: [
          { id: "f1", from: "them", text: "Ponsel terakhir.", time: "03:33" },
          { id: "f2", from: "them", text: "Pilih: balas, hapus arsip, atau kirim bukti.", time: "03:34" },
        ],
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Baca pesan semua aplikasi", flag: "read:note:semua" },
    { id: "o2", text: "Baca chat terakhir", flag: "read:chat:404" },
    { id: "o3", text: "Periksa file rahasia (opsional)", flag: "open:file:rahasia" },
  ],
  evidence: [
    { flag: "read:note:semua", label: "Semua aplikasi: 'Terima kasih telah menyelesaikan penyelidikan.'" },
    { flag: "read:chat:404", label: "Pilihan terakhir: balas, hapus, atau kirim bukti" },
    { flag: "open:file:rahasia", label: "404_not_found.txt: 'Kamu memang dipilih.'" },
  ],
  replyRounds: [
    {
      id: "l100",
      prompt: "Apa keputusanmu?",
      requires: ["read:note:semua", "read:chat:404"],
      options: [
        { id: "balas", text: "Balas pesan itu.", sets: ["ending:balas"] },
        { id: "hapus", text: "Hapus seluruh arsip.", sets: ["ending:hapus"] },
        { id: "kirim", text: "Kirim semua bukti ke pihak lain.", sets: ["ending:kirim"] },
      ],
    },
  ],
  solution: { requires: ["read:note:semua", "read:chat:404"] },
  ending: {
    title: "The Truth Is Out",
    body:
      "Kamu mengirim semua bukti. Beberapa menit kemudian, satu pesan terakhir masuk: " +
      "'Terima kasih. Penyelidikan berikutnya sudah dimulai.'",
  },
  endings: [
    {
      whenFlag: "secret:404",
      ending: {
        title: "404 - Not Found",
        body:
          "Kamu menutup ponsel. Di layar terakhir tidak ada nama, tidak ada nomor. " +
          "Hanya satu baris: 'Selamat, kamu sudah menjadi arsip.' Di daftar level, kasus 101 sudah terbuka.",
      },
    },
    {
      whenFlag: "ending:balas",
      ending: {
        title: "The New Resident",
        body:
          "Kamu membalas. Balasannya: 'Selamat datang, penghuni ke-8.' " +
          "Nama kontakmu berubah menjadi 'Kamar 404'.",
      },
    },
    {
      whenFlag: "ending:hapus",
      ending: {
        title: "No Signal",
        body:
          "Kamu menghapus semua arsip. Layar menjadi gelap. Satu notifikasi tetap masuk: " +
          "'Penghapusan tercatat. Arsip asli ada di tempat lain.'",
      },
    },
    {
      whenFlag: "ending:kirim",
      ending: {
        title: "The Truth Is Out",
        body:
          "Kamu mengirim semua bukti. Beberapa menit kemudian, satu pesan terakhir masuk: " +
          "'Terima kasih. Penyelidikan berikutnya sudah dimulai.'",
      },
    },
  ],
  chapterEnding:
    "Seratus kasus. Satu pengirim. Dan satu nama yang tidak pernah kamu berikan: namamu.",
  hints: [
    "Baca pesan di Catatan dan chat terakhir sebelum memilih.",
    "Ada file di File yang tidak diminta siapa pun.",
  ],
};

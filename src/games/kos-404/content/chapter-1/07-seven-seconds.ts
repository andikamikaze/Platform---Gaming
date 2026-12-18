import type { LevelDef } from "../../engine/types";

/*
 * Level 7. A 7 second voice note that will not play: the duplicate in the file
 * manager carries the hidden line, and its duration names the code.
 */
export const sevenSeconds: LevelDef = {
  id: "07",
  number: 7,
  chapter: 1,
  title: "Seven Seconds",
  hook: "Voice note tujuh detik yang tidak bisa diputar. Ada duplikatnya di File.",
  owner: { name: "Intan D.", number: "0819 4420 1180" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel ketujuh. Ada voice note 7 detik yang tidak mau diputar.", time: "02:50" },
    {
      id: "s2",
      from: "them",
      text: "Katanya ada versi duplikat di file manager. Aku tidak berani dengar sendiri.",
      time: "02:50",
    },
    { id: "s3", from: "them", text: "Kalau sudah bisa dibuka, tolong putar.", time: "02:51" },
  ],
  homeApps: ["voicemail", "files", "notes"],
  apps: {
    voicemail: [
      {
        id: "vm7",
        from: "Nomor Sendiri",
        duration: "0:07",
        code: { value: "0007", hint: "Durasi rekaman. Lihat nama file duplikatnya." },
        lines: ["...jangan...", "...di belakang...", "...dia belum pergi..."],
      },
    ],
    files: [
      {
        id: "vn_duplikat",
        name: "vn_7s_duplikat.raw",
        kind: "audio",
        size: "7 KB",
        body:
          "[duplikat voice note]\n00:01 (statis)\n00:03 ...jangan lihat ke belakang...\n00:06 ...dia belum pergi...",
      },
      {
        id: "catatan_file",
        name: "catatan.txt",
        kind: "text",
        size: "1 KB",
        body: "Rekaman asli 7 detik.\nYang di file manager 9 detik.\nAneh.",
      },
    ],
    notes: [
      {
        id: "durasi",
        title: "durasi",
        date: "01:10",
        body: "Rekaman asli 7 detik.\nDuplikatnya lebih panjang.\nAku tidak ingat pernah merekam ini.",
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Buka file duplikat voice note", flag: "open:file:vn_duplikat" },
    { id: "o2", text: "Buka kunci voicemail", flag: "unlock:voicemail:vm7" },
    { id: "o3", text: "Putar voicemail", flag: "hear:voicemail:vm7" },
  ],
  evidence: [
    { flag: "open:file:vn_duplikat", label: "Duplikat: '...jangan lihat ke belakang... dia belum pergi...'" },
    { flag: "read:note:durasi", label: "Rekaman asli 7 detik, duplikatnya 9 detik" },
    { flag: "hear:voicemail:vm7", label: "Voicemail asli berhenti di tengah kalimat" },
  ],
  replyRounds: [
    {
      id: "l7",
      prompt: "Rekaman itu berisi apa?",
      requires: ["hear:voicemail:vm7"],
      options: [
        {
          id: "jangan",
          text: "Seseorang berbisik: jangan lihat ke belakang.",
          response: [
            { id: "l7a", from: "them", text: "Aku berhenti mendengarnya. Kamu lanjutkan sendiri." },
          ],
        },
        {
          id: "belum",
          text: "Ada suara yang bilang 'dia belum pergi'.",
          response: [{ id: "l7b", from: "them", text: "...Siapa yang belum pergi?" }],
        },
      ],
    },
  ],
  solution: { requires: ["open:file:vn_duplikat", "hear:voicemail:vm7"] },
  ending: {
    title: "Tujuh Detik",
    body:
      "Rekaman berhenti tepat sebelum suaramu sendiri menyebut: 'Hapus aku.' " +
      "File duplikat itu sekarang berdurasi delapan detik.",
  },
  hints: [
    "Kode voicemail adalah durasinya: empat digit.",
    "File duplikat punya transkrip yang bisa dibaca.",
  ],
};

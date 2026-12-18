import type { LevelDef } from "../../engine/types";

/*
 * Level 97. 404 asks the player's name; every identity answer gets a reply
 * from a different sender.
 */
export const whoAreYou: LevelDef = {
  id: "97",
  number: 97,
  chapter: 5,
  title: "Who Are You?",
  hook: "Pengirim baru meminta nama aslimu.",
  owner: { name: "404", number: "0812 4040 4040" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel kesembilan puluh tujuh. Pengirimnya 404.", time: "03:20" },
    { id: "s2", from: "them", text: "Dia minta nama aslimu.", time: "03:20" },
    { id: "s3", from: "them", text: "Database-nya sudah punya profilmu.", time: "03:21" },
  ],
  homeApps: ["chat", "notes"],
  apps: {
    chat: [
      {
        id: "404",
        name: "404",
        day: "Malam ini",
        messages: [
          { id: "m1", from: "them", text: "Siapa namamu?", time: "03:33" },
          { id: "m2", from: "them", text: "Nama asli.", time: "03:34" },
        ],
      },
    ],
    notes: [
      {
        id: "profil",
        title: "profil",
        date: "03:33",
        body:
          "Database KOS 404 sudah punya profilmu:\n- pengunjung ke-8\n- membuka semua pintu\n- tidak pernah pulang",
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Baca chat 404", flag: "read:chat:404" },
    { id: "o2", text: "Baca catatan profil", flag: "read:note:profil" },
  ],
  evidence: [
    { flag: "read:chat:404", label: "404 meminta nama asli" },
    { flag: "read:note:profil", label: "Profil: pengunjung ke-8, tidak pernah pulang" },
  ],
  replyRounds: [
    {
      id: "l97",
      prompt: "Bagaimana kamu menjawab?",
      requires: ["read:chat:404", "read:note:profil"],
      options: [
        {
          id: "nama_palsu",
          text: "Namaku bukan urusanmu.",
          response: [{ id: "l97a", from: "them", text: "Baik. Aku pakai namamu sendiri." }],
        },
        {
          id: "tanya",
          text: "Kamu dulu. Siapa kamu?",
          response: [{ id: "l97b", from: "them", text: "Aku admin. Aku juga kamu." }],
        },
        {
          id: "diam",
          text: "Tidak menjawab.",
          response: [{ id: "l97c", from: "them", text: "Diam juga jawaban." }],
        },
      ],
    },
  ],
  solution: { requires: ["read:chat:404", "read:note:profil"] },
  ending: {
    title: "Profil",
    body:
      "Profil di database diperbarui: 'Nama: (kosong). Status: penghuni ke-8.'",
  },
  hints: [
    "Baca chat dan catatan profil sebelum menjawab.",
    "Database mencatat lebih banyak tentangmu daripada yang kamu ingat.",
  ],
};

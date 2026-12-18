import type { LevelDef } from "../../engine/types";

/*
 * Level 1, tutorial. Teaches: read chats, open contacts and notes, answer the
 * stranger. The contradiction is the point: Rani stopped leaving her room
 * three days ago, yet her number still replies at 03:33.
 */
export const wrongNumber: LevelDef = {
  id: "01",
  number: 1,
  chapter: 1,
  title: "Wrong Number",
  hook: "Nomor salah. Ponsel temu. Satu kontak yang masih membalas.",
  owner: { name: "Dimas P.", number: "0812 4410 7731" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Halo... ini siapa?", time: "23:47" },
    {
      id: "s2",
      from: "them",
      text: "Maaf. Aku menemukan ponsel seseorang di kamar kos. Layarnya masih menyala.",
      time: "23:47",
    },
    {
      id: "s3",
      from: "them",
      text: "Ada yang aneh. Pemiliknya masih mengirim pesan, tapi tidak ada orang di kamar ini.",
      time: "23:48",
    },
    {
      id: "s4",
      from: "them",
      text: "Tolong bantu aku mencari tahu siapa pemiliknya. Aku beri kamu akses isi ponselnya.",
      time: "23:48",
    },
  ],
  homeApps: ["chat", "contacts", "notes"],
  apps: {
    contacts: [
      { id: "rani", name: "Rani", number: "0813 3390 7742", note: "Dari kos. Kamar 07." },
      { id: "mama", name: "Mama", number: "0812 1188 2244", note: "Jangan diangkat malam-malam." },
      {
        id: "kamar07",
        name: "Kamar 07",
        number: "0813 3390 7742",
        note: "Nomornya sama dengan Rani. Kenapa ada dua nama?",
      },
    ],
    chat: [
      {
        id: "rani",
        name: "Rani",
        contactId: "rani",
        day: "Malam ini",
        messages: [
          { id: "r1", from: "them", text: "Dimas, kuncinya aku taruh di meja ya.", time: "20:02" },
          { id: "r2", from: "me", text: "Kamu ke mana?", time: "21:14" },
          { id: "r3", from: "me", text: "Rani?", time: "22:40" },
          { id: "r4", from: "them", text: "Di sini.", time: "03:33" },
          {
            id: "r5",
            from: "me",
            text: "Kok baru balas? Aku dari tadi ngetuk pintu.",
            time: "03:34",
          },
          { id: "r6", from: "them", text: "Aku dari tadi di sini.", time: "03:34" },
        ],
      },
    ],
    notes: [
      {
        id: "kasur",
        title: "catatan",
        date: "03:31",
        body: "Rani tidur di kasur. Jangan bangunkan.\nSudah 3 hari dia tidak keluar kamar.",
      },
      {
        id: "belanja",
        title: "daftar",
        date: "kemarin",
        body: "Roti\nAir galon\nLilin\nLilin\nLilin",
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Baca percakapan Rani", flag: "read:chat:rani" },
    { id: "o2", text: "Periksa catatan pemilik ponsel", flag: "read:note:kasur" },
    { id: "o3", text: "Buka detail kontak Kamar 07", flag: "read:contact:kamar07" },
  ],
  evidence: [
    {
      flag: "read:chat:rani",
      label: "Rani membalas jam 03:33, padahal catatan bilang 3 hari tidak keluar",
    },
    { flag: "read:note:kasur", label: "Catatan pemilik: 'Rani tidur di kasur. Jangan bangunkan.'" },
    { flag: "read:contact:kamar07", label: "Kontak 'Kamar 07' memakai nomor yang sama dengan Rani" },
  ],
  replyRounds: [
    {
      id: "l1",
      prompt: "Apa yang kamu temukan?",
      requires: ["read:chat:rani"],
      options: [
        {
          id: "masih",
          text: "Rani masih membalas. Mungkin dia ada di kamar.",
          response: [
            {
              id: "l1a",
              from: "them",
              text: "Aku baru ngetuk kamar 07. Tidak ada jawaban. Tapi chat-nya langsung dibaca.",
            },
          ],
        },
        {
          id: "tiga",
          text: "Rani berhenti keluar 3 hari lalu, tapi nomornya membalas jam 03:33.",
          response: [
            {
              id: "l1b",
              from: "them",
              text: "Berarti yang membalas bukan Rani...",
            },
          ],
        },
        {
          id: "siapa",
          text: "Ini bukan ponsel Rani. Pemiliknya Dimas.",
          response: [
            {
              id: "l1c",
              from: "them",
              text: "Dimas... nama itu ada di layar kunci. Kamu bisa baca itu dari mana?",
            },
          ],
        },
      ],
    },
  ],
  solution: { requires: ["read:chat:rani", "read:note:kasur", "read:contact:kamar07"] },
  ending: {
    title: "Nomor Salah",
    body:
      "Kamu menutup kasus. Tiga menit kemudian nomor itu mengirim satu pesan terakhir: " +
      "'Makasih. Aku sudah menemukan pemiliknya. Dia ada di kamar 404.' " +
      "Ponsel temuan itu mati sendiri. Di layar terakhir, chat Rani masih terbuka: 'Di sini.'",
  },
  hints: [
    "Bandingkan jam pesan Rani dengan catatan pemilik ponsel.",
    "Kontak Kamar 07 memakai nomor yang sama dengan Rani.",
  ],
};

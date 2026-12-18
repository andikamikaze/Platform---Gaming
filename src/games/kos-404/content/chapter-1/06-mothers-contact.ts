import type { LevelDef } from "../../engine/types";

/*
 * Level 6. A "Mama" contact writes the exact same message at 03:33 every day,
 * but the owner's note says his mother has no phone.
 */
export const mothersContact: LevelDef = {
  id: "06",
  number: 6,
  chapter: 1,
  title: "Mother's Contact",
  hook: "Pesan dari Mama setiap 03:33, padahal Mama tidak punya ponsel.",
  owner: { name: "Fajar N.", number: "0852 3001 7766" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel keenam. Ada pesan dari 'Mama' setiap jam 03:33.", time: "03:10" },
    {
      id: "s2",
      from: "them",
      text: "Pemiliknya bilang ibunya tidak punya ponsel. Tapi pesannya terus datang.",
      time: "03:10",
    },
    { id: "s3", from: "them", text: "Cek chat, catatan, dan fotonya.", time: "03:11" },
  ],
  homeApps: ["chat", "notes", "gallery", "calendar"],
  apps: {
    contacts: [
      { id: "mama", name: "Mama", number: "0812 0000 0333", note: "Mama di rumah. Tidak punya ponsel." },
    ],
    chat: [
      {
        id: "mama",
        name: "Mama",
        contactId: "mama",
        day: "Tiga hari terakhir",
        messages: [
          { id: "m1", from: "them", text: "Selamat pagi, sayang. Mama di rumah.", time: "03:33" },
          { id: "m2", from: "me", text: "Pagi Ma.", time: "06:02" },
          { id: "m3", from: "them", text: "Selamat pagi, sayang. Mama di rumah.", time: "03:33" },
          { id: "m4", from: "me", text: "Ma, kok jam segini?", time: "03:34" },
          { id: "m5", from: "them", text: "Selamat pagi, sayang. Mama di rumah.", time: "03:33" },
        ],
      },
    ],
    notes: [
      {
        id: "mama_hp",
        title: "mama",
        date: "minggu lalu",
        body: "mama tidak punya HP.\nkalau ada yang kirim pesan dari nama mama, itu bukan dia.",
      },
      {
        id: "jam",
        title: "jam",
        date: "kemarin",
        body: "Aku selalu bangun 03:33 tanpa alarm. Seperti ada yang memanggil.",
      },
    ],
    gallery: [
      {
        id: "rumah",
        title: "rumah_mama.jpg",
        date: "siang",
        art: "corridor",
        caption: "Foto rumah Mama. Dikatakan diambil siang hari.",
        hotspots: [
          {
            id: "jendela",
            x: 8,
            y: 30,
            w: 22,
            h: 34,
            label: "Jendela",
            caption: "Di luar jendela gelap gulita, padahal pesan dikirim pagi.",
          },
          {
            id: "jam",
            x: 72,
            y: 8,
            w: 20,
            h: 16,
            label: "Jam dinding",
            caption: "Jam di foto menunjukkan 03:33.",
          },
        ],
      },
    ],
    calendar: [
      {
        id: "c1",
        date: "Hari ini",
        time: "03:33",
        title: "telepon Mama",
        body: "Dibuat otomatis oleh akun mama404.",
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Baca chat Mama", flag: "read:chat:mama" },
    { id: "o2", text: "Baca catatan tentang Mama", flag: "read:note:mama_hp" },
    { id: "o3", text: "Periksa jendela di foto rumah", flag: "hotspot:jendela" },
  ],
  evidence: [
    { flag: "read:chat:mama", label: "Pesan Mama identik setiap hari, tepat 03:33" },
    { flag: "read:note:mama_hp", label: "Pemilik ponsel yakin ibunya tidak punya ponsel" },
    { flag: "hotspot:jendela", label: "Di foto 'siang' itu, jendela gelap" },
    { flag: "open:calendar", label: "Pengingat 03:33 dibuat akun mama404" },
  ],
  replyRounds: [
    {
      id: "l6",
      prompt: "Mama tidak punya ponsel. Lalu siapa yang mengirim pesan itu?",
      requires: ["read:chat:mama", "read:note:mama_hp"],
      options: [
        {
          id: "lain",
          text: "Nomornya dipakai orang lain.",
          response: [
            {
              id: "l6a",
              from: "them",
              text: "...Yang mengirim pesan itu tahu jam bangun pemilik ponsel.",
            },
          ],
        },
        {
          id: "baru",
          text: "Mungkin Mama baru beli ponsel.",
          response: [
            {
              id: "l6b",
              from: "them",
              text: "Kalau begitu kenapa pesannya identik setiap hari? Sampai titiknya?",
            },
          ],
        },
      ],
    },
  ],
  solution: { requires: ["read:chat:mama", "read:note:mama_hp", "hotspot:jendela"] },
  ending: {
    title: "Nomor Mama",
    body:
      "Pesan berikutnya datang 03:33: 'Kenapa kamu berhenti membalas, sayang?' " +
      "Di daftar kontak, nama Mama berubah menjadi namamu sendiri.",
  },
  hints: [
    "Bandingkan jam pesan dengan jam di foto rumah.",
    "Kalau Mama tidak punya ponsel, siapa yang memakai nomornya?",
  ],
};

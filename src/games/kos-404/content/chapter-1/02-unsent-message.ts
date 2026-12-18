import type { LevelDef } from "../../engine/types";

/*
 * Level 2. Teaches: a corrupted file that must be put back together. The
 * fragments are intentionally out of order in the UI (rendered reversed).
 */
export const unsentMessage: LevelDef = {
  id: "02",
  number: 2,
  chapter: 1,
  title: "Unsent Message",
  hook: "Ponsel kedua di loker stasiun. Ada draft yang tidak pernah terkirim.",
  owner: { name: "Nayla S.", number: "0857 2021 4408" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel kedua. Aku menemukannya di loker stasiun.", time: "00:12" },
    {
      id: "s2",
      from: "them",
      text: "Ada draft pesan yang tidak pernah terkirim. Aku tidak berani buka sendiri.",
      time: "00:12",
    },
    { id: "s3", from: "them", text: "Coba periksa. Aku tunggu.", time: "00:13" },
  ],
  homeApps: ["chat", "files", "notes"],
  apps: {
    contacts: [
      { id: "bayu", name: "Bayu", number: "0838 1120 4477", note: "Teman SMA. Terakhir dihubungi 3 hari lalu." },
    ],
    chat: [
      {
        id: "bayu",
        name: "Bayu",
        contactId: "bayu",
        day: "Tiga hari lalu",
        messages: [
          { id: "b1", from: "them", text: "Nay, jangan ke sana. Loker itu bukan milikmu.", time: "21:02" },
          { id: "b2", from: "me", text: "Aku cuma mau ambil barangku.", time: "21:05" },
          { id: "b3", from: "them", text: "Barangmu tidak pernah ada di loker itu.", time: "21:06" },
          {
            id: "b4",
            from: "them",
            text: "Kalau ada orang yang menyuruhmu ke kamar 404, jangan ikuti.",
            time: "21:07",
          },
        ],
      },
    ],
    notes: [
      {
        id: "draft_awal",
        title: "draft_awal",
        date: "03:29",
        body: "Aku sudah di depan kamar 404...\n\n(selebihnya terhapus)",
      },
      {
        id: "loker",
        title: "loker",
        date: "kemarin",
        body: "Loker 17.\nKode 404.\nJangan bilang siapa-siapa.",
      },
    ],
    files: [
      {
        id: "draft_terhapus",
        name: "draft_terhapus.dat",
        kind: "system",
        size: "404 B",
        sets: ["restore:draft"],
        fragments: [
          "Aku sudah di depan kamar 404.",
          "Pintunya tidak terkunci.",
          "Ada orang di dalam.",
          "Dia memakai mukaku.",
          "Kalau aku tidak keluar, hapus pesan ini.",
        ],
      },
      {
        id: "loker_foto",
        name: "loker_17.jpg",
        kind: "image",
        size: "88 KB",
        body: "[Foto loker 17. Pintunya sedikit terbuka. Di dalamnya ada layar yang menyala.]",
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Baca chat Bayu", flag: "read:chat:bayu" },
    { id: "o2", text: "Pulihkan draft yang terhapus", flag: "restore:draft" },
    { id: "o3", text: "Baca catatan draft awal", flag: "read:note:draft_awal" },
  ],
  evidence: [
    { flag: "read:chat:bayu", label: "Bayu: 'Kalau ada orang yang menyuruhmu ke kamar 404, jangan ikuti.'" },
    { flag: "restore:draft", label: "Draft: 'Dia memakai mukaku. Kalau aku tidak keluar, hapus pesan ini.'" },
    { flag: "read:note:draft_awal", label: "Draft asli berhenti di 'Aku sudah di depan kamar 404...'" },
  ],
  replyRounds: [
    {
      id: "l2",
      prompt: "Draft itu sudah pulih. Apa yang kamu lakukan?",
      requires: ["restore:draft"],
      options: [
        {
          id: "kirim",
          text: "Kirim pesannya ke Bayu.",
          response: [
            {
              id: "l2a",
              from: "them",
              text: "Aku kirim. Bayu langsung membaca. Lalu dia mengetik: 'Nayla?'",
            },
          ],
        },
        {
          id: "simpan",
          text: "Simpan dulu. Ada yang aneh dengan loker itu.",
          response: [
            {
              id: "l2b",
              from: "them",
              text: "Setuju. Aku juga tidak mau pesan itu terkirim dari ponsel ini.",
            },
          ],
        },
        {
          id: "hapus",
          text: "Hapus. Jangan sampai ada yang membacanya.",
          response: [
            {
              id: "l2c",
              from: "them",
              text: "Terlambat. Ada notifikasi: pesan itu sudah terkirim dari nomor lain.",
            },
          ],
        },
      ],
    },
  ],
  solution: { requires: ["read:chat:bayu", "restore:draft"] },
  ending: {
    title: "Pesan Terkirim",
    body:
      "Setelah kamu menutup kasus, layar menampilkan satu notifikasi: 'Draft terkirim ke Bayu.' " +
      "Kamu tidak menekan tombol kirim. Balasan Bayu masuk: 'Nayla? Kamu di mana?' " +
      "Lalu pesan berikutnya, dari nomormu sendiri: 'Dia di kamar 404.'",
  },
  hints: [
    "Draft awal di Catatan berhenti tepat setelah 'kamar 404'.",
    "File draft_terhapus.dat berisi potongan pesan. Susun dari awal sampai akhir.",
  ],
};

import type { LevelDef } from "../../engine/types";

/*
 * Level 14. A gallery album named "Normal" is locked; the code is the room
 * number that does not exist.
 */
export const hiddenAlbum: LevelDef = {
  id: "14",
  number: 14,
  chapter: 1,
  title: "Hidden Album",
  hook: "Album bernama 'Normal' yang tidak bisa dibuka.",
  owner: { name: "Nadia R.", number: "0856 2231 9908" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel keempatbelas. Ada album terkunci bernama 'Normal'.", time: "01:30" },
    { id: "s2", from: "them", text: "Petunjuk kodenya tersebar di catatan dan chat.", time: "01:30" },
    { id: "s3", from: "them", text: "Coba buka. Aku tidak mau sendirian melihat isinya.", time: "01:31" },
  ],
  homeApps: ["gallery", "notes", "chat"],
  apps: {
    notes: [
      {
        id: "kode",
        title: "kode",
        date: "kemarin",
        body: "Album 'Normal' kuncinya nomor kamar yang tidak ada.",
      },
      { id: "kamar", title: "kamar", date: "kemarin", body: "404" },
    ],
    gallery: [
      {
        id: "album",
        title: "Album: Normal",
        date: "kemarin",
        art: "room-mirror",
        locked: { code: "404", hint: "Nomor kamar yang tidak ada di daftar kos." },
        caption: "Kamar yang sama dari sudut berbeda.",
      },
    ],
    chat: [
      {
        id: "teman",
        name: "Teman",
        day: "Kemarin",
        messages: [
          { id: "t1", from: "them", text: "Album 'Normal' kamu masih terkunci?", time: "19:02" },
          { id: "t2", from: "me", text: "Iya. Aku tidak tahu kodenya.", time: "19:05" },
          { id: "t3", from: "them", text: "Coba nomor kamar yang tidak ada.", time: "19:06" },
        ],
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Baca catatan kode", flag: "read:note:kode" },
    { id: "o2", text: "Buka album Normal", flag: "unlock:gallery:album" },
    { id: "o3", text: "Lihat foto di dalamnya", flag: "view:gallery:album" },
  ],
  evidence: [
    { flag: "read:note:kode", label: "Kode album adalah nomor kamar yang tidak ada" },
    { flag: "read:note:kamar", label: "Catatan kedua: 404" },
    { flag: "unlock:gallery:album", label: "Album Normal berhasil dibuka" },
    { flag: "view:gallery:album", label: "Isinya kamar yang sama dari banyak sudut" },
  ],
  replyRounds: [
    {
      id: "l14",
      prompt: "Apa yang kamu lihat di album itu?",
      requires: ["view:gallery:album"],
      options: [
        {
          id: "kamar",
          text: "Semuanya foto kamar 404.",
          response: [{ id: "l14a", from: "them", text: "Berarti kamar itu ada. Dan difoto dari dalam." }],
        },
        {
          id: "tangan",
          text: "Ada tangan melambai dari cermin.",
          response: [{ id: "l14b", from: "them", text: "Aku menutup albumnya. Kamu masih melihat tangan itu?" }],
        },
      ],
    },
  ],
  solution: { requires: ["unlock:gallery:album", "view:gallery:album"] },
  ending: {
    title: "Album Tersembunyi",
    body:
      "Di album itu semua foto kamar 404. Di foto terakhir, ada tangan yang melambai dari dalam cermin. " +
      "Kamu belum pernah ke kamar itu.",
  },
  hints: [
    "Nomor kamar yang tidak ada adalah 404.",
    "Buka album lewat Galeri, lalu masukkan kodenya.",
  ],
};

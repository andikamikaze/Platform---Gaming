import type { LevelDef } from "../../engine/types";

/*
 * Level 21. A residents group has eight members but the building only has
 * seven residents.
 */
export const group404: LevelDef = {
  id: "21",
  number: 21,
  chapter: 2,
  title: "Group 404",
  hook: "Grup punya delapan anggota. Penghuninya cuma tujuh.",
  owner: { name: "Sinta A.", number: "0812 3344 5561" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel kedua puluh satu. Grup penghuni kos.", time: "21:02" },
    { id: "s2", from: "them", text: "Ada delapan anggota, tapi daftar kamar cuma tujuh penghuni.", time: "21:02" },
    { id: "s3", from: "them", text: "Temukan yang kedelapan lewat foto profil lama dan pesan yang di-quote.", time: "21:03" },
  ],
  homeApps: ["chat", "contacts", "notes"],
  apps: {
    contacts: [
      { id: "rani", name: "Rani", number: "0813 3390 7742", note: "Kamar 07." },
      { id: "bayu", name: "Bayu", number: "0838 1120 4477", note: "Kamar 03." },
      { id: "sari", name: "Sari", number: "0821 5567 8890", note: "Kamar 05." },
      { id: "wulan", name: "Wulan", number: "0857 8811 0092", note: "Kamar 02." },
      { id: "dewi", name: "Dewi", number: "0813 7700 2214", note: "Kamar 09." },
      { id: "yuda", name: "Yuda", number: "0857 1199 3302", note: "Kamar 11." },
      { id: "nina", name: "Nina", number: "0812 9001 5510", note: "Kamar 12." },
      {
        id: "t404",
        name: "404",
        number: "0812 4040 4040",
        note: "Anggota grup kedelapan. Tidak ada kamarnya di daftar kos.",
      },
    ],
    notes: [
      {
        id: "daftar",
        title: "daftar",
        date: "kemarin",
        body: "Penghuni: 7 orang.\nAnggota grup: 8.\nYang kedelapan tidak punya kamar.",
      },
    ],
    chat: [
      {
        id: "grup",
        name: "Kos Melati 4",
        group: true,
        day: "Malam ini",
        messages: [
          {
            id: "g1",
            from: "them",
            sender: "Rani",
            text: "Ada yang tahu siapa yang pakai foto profil hitam?",
            time: "20:01",
          },
          { id: "g2", from: "them", sender: "Bayu", text: "Jangan dibahas.", time: "20:02" },
          { id: "g3", from: "system", text: "Anggota baru bergabung: 404", time: "20:03" },
          { id: "g4", from: "them", sender: "404", text: "Aku sudah lama di sini.", time: "20:04" },
          { id: "g5", from: "them", sender: "Sari", text: "Kamu bukan penghuni sini.", time: "20:05" },
          { id: "g6", from: "system", text: "404 mengubah nama menjadi Kosong", time: "20:06" },
        ],
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Baca grup penghuni", flag: "read:chat:grup" },
    { id: "o2", text: "Buka kontak 404", flag: "read:contact:t404" },
    { id: "o3", text: "Baca catatan daftar", flag: "read:note:daftar" },
  ],
  evidence: [
    { flag: "read:chat:grup", label: "404 bergabung lalu berganti nama jadi Kosong" },
    { flag: "read:contact:t404", label: "404 punya nomor, tanpa kamar" },
    { flag: "read:note:daftar", label: "7 penghuni, 8 anggota grup" },
  ],
  replyRounds: [
    {
      id: "l21",
      prompt: "Siapa anggota kedelapan itu?",
      requires: ["read:chat:grup", "read:contact:t404"],
      options: [
        {
          id: "kosong",
          text: "Akun bernama 404, sekarang 'Kosong', tanpa kamar.",
          response: [{ id: "l21a", from: "them", text: "Aku cek kamar 404. Pintunya terkunci dari dalam." }],
        },
        {
          id: "salah",
          text: "Salah satu penghuni yang memakai akun kedua.",
          response: [{ id: "l21b", from: "them", text: "Tapi nomornya tidak terdaftar di kos." }],
        },
      ],
    },
  ],
  solution: { requires: ["read:chat:grup", "read:contact:t404", "read:note:daftar"] },
  ending: {
    title: "Anggota Kedelapan",
    body:
      "Foto profil akun itu berubah: layar hitam bertuliskan 404. Lalu sebuah notifikasi masuk di grup: " +
      "'Anggota kesembilan bergabung.' Namanya: namamu.",
  },
  hints: [
    "Bandingkan jumlah anggota grup dengan jumlah penghuni di catatan.",
    "Buka kontak 404, lalu lihat nomornya.",
  ],
};

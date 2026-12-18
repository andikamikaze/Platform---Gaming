import type { LevelDef } from "../../engine/types";

/*
 * Level 66. An exclusive residents group with a mysterious admin; identify
 * members by their writing style and profile.
 */
export const residentsOnly: LevelDef = {
  id: "66",
  number: 66,
  chapter: 4,
  title: "Residents Only",
  hook: "Grup eksklusif penghuni, admin yang tidak dikenal, satu anggota yang salah.",
  owner: { name: "Revi S.", number: "0813 5500 7712" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel keenam puluh enam. Grup penghuni lantai 4.", time: "22:20" },
    { id: "s2", from: "them", text: "Admin misterius dan satu anggota yang tidak dikenal.", time: "22:20" },
    { id: "s3", from: "them", text: "Identifikasi lewat gaya bahasa dan foto profil.", time: "22:21" },
  ],
  homeApps: ["chat", "contacts", "notes"],
  apps: {
    contacts: [
      { id: "admin", name: "Admin", number: "0812 4040 4040", note: "Tidak punya kamar. Mengaku mengurus lantai 4." },
      { id: "rani", name: "Rani", number: "0813 3390 7742", note: "Selalu menulis dengan nama lengkap." },
      { id: "bayu", name: "Bayu", number: "0838 1120 4477", note: "Sering pakai huruf kapital." },
    ],
    notes: [
      {
        id: "gaya",
        title: "gaya",
        date: "kemarin",
        body: "Admin selalu menulis tanpa huruf kapital.\nRani selalu menulis dengan nama lengkap.\nBayu sering pakai huruf kapital.",
      },
    ],
    chat: [
      {
        id: "grup",
        name: "Penghuni Lantai 4",
        group: true,
        day: "Hari ini",
        messages: [
          { id: "g1", from: "them", sender: "Admin", text: "selamat malam. jangan buka kamar 404.", time: "21:00" },
          { id: "g2", from: "them", sender: "Rani", text: "Rani tidak mengerti. Kenapa kamar itu selalu dibahas?", time: "21:01" },
          { id: "g3", from: "them", sender: "Bayu", text: "KARENA KALIAN SEMUA PERNAH MASUK KE SANA.", time: "21:02" },
          { id: "g4", from: "system", text: "Admin mengubah nama menjadi 404", time: "21:03" },
        ],
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Baca grup penghuni", flag: "read:chat:grup" },
    { id: "o2", text: "Baca catatan gaya", flag: "read:note:gaya" },
    { id: "o3", text: "Buka kontak Admin", flag: "read:contact:admin" },
  ],
  evidence: [
    { flag: "read:chat:grup", label: "Admin menulis tanpa huruf kapital, Bayu dengan kapital" },
    { flag: "read:note:gaya", label: "Catatan gaya bahasa tiap anggota" },
    { flag: "read:contact:admin", label: "Admin tidak punya kamar, nomornya 404" },
  ],
  solution: { requires: ["read:chat:grup", "read:note:gaya", "read:contact:admin"] },
  ending: {
    title: "Anggota Baru",
    body:
      "Grup menampilkan anggota baru: kamu. Admin menulis: 'selamat datang, penghuni kesembilan.' ",
  },
  hints: [
    "Cocokkan cara menulis dengan catatan gaya bahasa.",
    "Admin tidak punya kamar di lantai 4.",
  ],
};

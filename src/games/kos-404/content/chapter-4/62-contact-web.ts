import type { LevelDef } from "../../engine/types";

/*
 * Level 62. Three contact lists, one name in all of them with different
 * identities.
 */
export const contactWeb: LevelDef = {
  id: "62",
  number: 62,
  chapter: 4,
  title: "Contact Web",
  hook: "Satu nama di tiga daftar kontak, dengan identitas berbeda.",
  owner: { name: "Ayu P.", number: "0813 6602 8811" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel keenam puluh dua. Tiga daftar kontak dari orang berbeda.", time: "02:10" },
    { id: "s2", from: "them", text: "Satu nama muncul di semuanya.", time: "02:10" },
    { id: "s3", from: "them", text: "Cari tahu kenapa.", time: "02:11" },
  ],
  homeApps: ["contacts", "notes", "chat"],
  apps: {
    contacts: [
      { id: "rani", name: "Rani", number: "0813 3390 7742" },
      { id: "bayu", name: "Bayu", number: "0838 1120 4477" },
      { id: "sari", name: "Sari", number: "0821 5567 8890" },
      { id: "dewi", name: "Dewi", number: "0813 7700 2214" },
      { id: "mbak_al", name: "Mbak Al", number: "0812 4040 8888", note: "Ada di semua daftar kontak." },
      { id: "404", name: "404", number: "0812 4040 8888", note: "Nomornya sama dengan Mbak Al." },
    ],
    notes: [
      {
        id: "peta",
        title: "peta",
        date: "kemarin",
        body:
          "Daftar dari tiga orang:\nRani: Bayu, Mbak Al, Sari\nBayu: Mbak Al, Dewi, Rani\nSari: 404, Mbak Al, Bayu\n\nMbak Al ada di semua daftar.\nNomornya sama dengan 404.",
      },
    ],
    chat: [
      {
        id: "rani",
        name: "Rani",
        day: "Hari ini",
        messages: [
          { id: "r1", from: "them", text: "Kenapa nomor Mbak Al ada di semua daftar?", time: "01:50" },
          { id: "r2", from: "me", text: "Dia bukan penghuni.", time: "01:52" },
          { id: "r3", from: "them", text: "Justru itu. Tidak ada yang mengundangnya.", time: "01:53" },
        ],
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Baca catatan peta", flag: "read:note:peta" },
    { id: "o2", text: "Buka kontak Mbak Al", flag: "read:contact:mbak_al" },
    { id: "o3", text: "Baca chat Rani", flag: "read:chat:rani" },
  ],
  evidence: [
    { flag: "read:note:peta", label: "Mbak Al ada di ketiga daftar" },
    { flag: "read:contact:mbak_al", label: "Nomor Mbak Al sama dengan kontak 404" },
    { flag: "read:chat:rani", label: "Tidak ada yang mengundang Mbak Al" },
  ],
  solution: { requires: ["read:note:peta", "read:contact:mbak_al", "read:chat:rani"] },
  ending: {
    title: "Pusat Jaring",
    body:
      "Kamu membuka daftar kontakmu sendiri. Di paling atas, satu nama baru: 'Mbak Al', " +
      "dengan nomormu sendiri.",
  },
  hints: [
    "Cari nama yang muncul di ketiga daftar.",
    "Bandingkan nomor Mbak Al dengan kontak 404.",
  ],
};

import type { LevelDef } from "../../engine/types";

/*
 * Level 24. Every contact is renamed after an object; the mapping is in a
 * note, and one "object" is not a resident at all.
 */
export const renamedContact: LevelDef = {
  id: "24",
  number: 24,
  chapter: 2,
  title: "Renamed Contact",
  hook: "Semua kontak berubah jadi nama benda. Satu di antaranya penyusup.",
  owner: { name: "Tegar W.", number: "0881 2200 1145" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel kedua puluh empat. Semua kontak diganti nama benda.", time: "00:30" },
    { id: "s2", from: "them", text: "Pemiliknya punya catatan artinya. Cocokkan nomornya.", time: "00:30" },
    { id: "s3", from: "them", text: "Salah satu kontak bukan penghuni.", time: "00:31" },
  ],
  homeApps: ["contacts", "notes", "chat"],
  apps: {
    contacts: [
      { id: "kursi", name: "Kursi", number: "0812 1111 0101" },
      { id: "lampu", name: "Lampu", number: "0812 2222 0202" },
      { id: "pintu", name: "Pintu", number: "0812 3333 0303" },
      { id: "jendela", name: "Jendela", number: "0812 4444 0404" },
    ],
    notes: [
      {
        id: "arti",
        title: "arti",
        date: "kemarin",
        body:
          "kursi = Bayu\nlampu = Sari\npintu = Mbak Al (bukan penghuni)\njendela = Rani\n\nkalau ada yang minta maaf dari nama benda, jangan dibalas.",
      },
    ],
    chat: [
      {
        id: "pintu",
        name: "Pintu",
        contactId: "pintu",
        day: "Malam ini",
        messages: [
          { id: "p1", from: "them", text: "Kamu sudah tahu aku siapa?", time: "00:02" },
          { id: "p2", from: "me", text: "Belum.", time: "00:05" },
          { id: "p3", from: "them", text: "Bagus. Jangan tanya.", time: "00:06" },
        ],
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Baca catatan arti nama", flag: "read:note:arti" },
    { id: "o2", text: "Buka kontak Pintu", flag: "read:contact:pintu" },
    { id: "o3", text: "Baca chat Pintu", flag: "read:chat:pintu" },
  ],
  evidence: [
    { flag: "read:note:arti", label: "Pintu = Mbak Al, bukan penghuni" },
    { flag: "read:contact:pintu", label: "Nomor Pintu aktif dan meminta jangan ditanya", },
    { flag: "read:chat:pintu", label: "'Kamu sudah tahu aku siapa?'" },
  ],
  solution: { requires: ["read:note:arti", "read:contact:pintu", "read:chat:pintu"] },
  ending: {
    title: "Nama Asli",
    body:
      "Semua kontak kembali ke nama aslinya, kecuali satu: 'Pintu' sekarang bernama 'Kamar 404'. " +
      "Nomornya masih aktif.",
  },
  hints: [
    "Catatan arti adalah kunci terjemahan.",
    "Mbak Al bukan penghuni, tapi punya nomor kos.",
  ],
};

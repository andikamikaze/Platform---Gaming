import type { LevelDef } from "../../engine/types";

/*
 * Level 75. A screenshot shows the player's own number saved under the name
 * "Kamu" on the found phone.
 */
export const myOwnNumber: LevelDef = {
  id: "75",
  number: 75,
  chapter: 4,
  title: "My Own Number",
  hook: "Nomormu ada di kontak ponsel itu, dengan nama 'Kamu'.",
  owner: { name: "Yosef A.", number: "0812 3300 5566" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel ketujuh puluh lima. Ada screenshot kontak.", time: "03:05" },
    { id: "s2", from: "them", text: "Nomor di situ nomor yang kamu pakai untuk chat ini.", time: "03:05" },
    { id: "s3", from: "them", text: "Kenapa nomormu ada di ponsel orang lain?", time: "03:06" },
  ],
  homeApps: ["chat", "contacts", "gallery"],
  apps: {
    gallery: [
      {
        id: "kontak",
        title: "kontak.jpg",
        date: "02:50",
        art: "selfie",
        caption: "Screenshot daftar kontak.",
        hotspots: [
          {
            id: "nomor",
            x: 22,
            y: 40,
            w: 56,
            h: 22,
            label: "Baris kontak",
            caption: "Nomor +62 813 9920 1188 tersimpan dengan nama 'Kamu'.",
          },
        ],
      },
    ],
    contacts: [
      {
        id: "kamu",
        name: "Kamu",
        number: "+62 813 9920 1188",
        note: "Nomor yang mengirim pesan ke ponsel ini. Disimpan sejak lama.",
      },
    ],
    chat: [
      {
        id: "404",
        name: "404",
        day: "Malam ini",
        messages: [
          { id: "m1", from: "them", text: "Aku melihat nomormu di kontakku.", time: "02:55" },
          { id: "m2", from: "them", text: "Itu kamu, kan?", time: "02:56" },
        ],
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Lihat screenshot kontak", flag: "view:gallery:kontak" },
    { id: "o2", text: "Buka kontak 'Kamu'", flag: "read:contact:kamu" },
    { id: "o3", text: "Baca chat 404", flag: "read:chat:404" },
  ],
  evidence: [
    { flag: "view:gallery:kontak", label: "Screenshot: nomormu tersimpan sebagai 'Kamu'" },
    { flag: "read:contact:kamu", label: "Kontak disimpan sejak lama" },
    { flag: "read:chat:404", label: "404 mengenali nomormu" },
  ],
  solution: { requires: ["view:gallery:kontak", "read:contact:kamu", "read:chat:404"] },
  ending: {
    title: "Nomor Itu",
    body:
      "Kontak 'Kamu' berubah nama menjadi 'Penghuni 8'. Nomornya tetap nomormu. ",
  },
  hints: [
    "Ketuk baris kontak di screenshot.",
    "Nomor itu sama dengan nomor yang memulai seluruh percakapan.",
  ],
};

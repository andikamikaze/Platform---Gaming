import type { LevelDef } from "../../engine/types";

/*
 * Level 34. App language flips to French; the keyboard history keeps what
 * was typed before the switch.
 */
export const foreignLanguage: LevelDef = {
  id: "34",
  number: 34,
  chapter: 2,
  title: "Foreign Language",
  hook: "Bahasa aplikasi berubah sendiri, dan keyboard menyimpan yang lama.",
  owner: { name: "Leo N.", number: "0812 3377 6644" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel ketiga puluh empat. Bahasanya berubah jadi bahasa asing.", time: "23:10" },
    { id: "s2", from: "them", text: "Ada translation history dan keyboard history.", time: "23:10" },
    { id: "s3", from: "them", text: "Terjemahkan kalimatnya, mungkin ada petunjuk tempat.", time: "23:11" },
  ],
  homeApps: ["notes", "files", "chat"],
  apps: {
    notes: [
      {
        id: "terjemahan",
        title: "terjemahan",
        date: "kemarin",
        body:
          "Il est derrière la porte. = Dia di belakang pintu.\nNe regarde pas. = Jangan lihat.\nChambre 404. = Kamar 404.\n\nAku tidak pernah menulis ini.",
      },
    ],
    files: [
      {
        id: "keyboard",
        name: "keyboard_history.txt",
        kind: "text",
        size: "1 KB",
        body: "kata yang sering diketik:\nderiere\nporte\n404\nne pas regarder\nchambre",
      },
    ],
    chat: [
      {
        id: "teman",
        name: "Teman",
        day: "Hari ini",
        messages: [
          { id: "t1", from: "them", text: "Bahasa keyboard-mu berubah ke Prancis?", time: "22:50" },
          { id: "t2", from: "me", text: "Bukan aku yang mengubahnya.", time: "22:52" },
          { id: "t3", from: "them", text: "Kalimat terakhir yang kamu kirim: 'il est derriere'", time: "22:53" },
        ],
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Baca catatan terjemahan", flag: "read:note:terjemahan" },
    { id: "o2", text: "Buka keyboard history", flag: "open:file:keyboard" },
    { id: "o3", text: "Baca chat teman", flag: "read:chat:teman" },
  ],
  evidence: [
    { flag: "read:note:terjemahan", label: "'Il est derrière la porte' = dia di belakang pintu" },
    { flag: "open:file:keyboard", label: "Kata yang diketik: deriere, porte, 404" },
    { flag: "read:chat:teman", label: "Teman menerima kalimat berbahasa Prancis dari pemilik" },
  ],
  solution: { requires: ["read:note:terjemahan", "open:file:keyboard", "read:chat:teman"] },
  ending: {
    title: "Bahasa Ibu",
    body:
      "Semua menu kembali ke bahasa Indonesia. Kecuali satu notifikasi, yang tetap berbahasa Prancis: " +
      "'Elle est derrière toi.' Artinya: dia ada di belakangmu.",
  },
  hints: [
    "Cocokkan kata di keyboard history dengan kalimat di catatan.",
    "Terjemahan terakhir penting: di belakang pintu.",
  ],
};

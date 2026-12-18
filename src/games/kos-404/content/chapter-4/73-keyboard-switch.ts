import type { LevelDef } from "../../engine/types";

/*
 * Level 73. Keyboard language switches; the history keeps the intended
 * sentence.
 */
export const keyboardSwitch: LevelDef = {
  id: "73",
  number: 73,
  chapter: 4,
  title: "Keyboard Switch",
  hook: "Keyboard berganti bahasa sendiri, dan menyimpan kalimat yang belum dikirim.",
  owner: { name: "Arman K.", number: "0812 8899 0012" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel ketujuh puluh tiga. Keyboard-nya ganti bahasa terus.", time: "00:25" },
    { id: "s2", from: "them", text: "Ada riwayat kata dalam tiga bahasa.", time: "00:25" },
    { id: "s3", from: "them", text: "Cari kalimat yang sebenarnya ingin dikirim.", time: "00:26" },
  ],
  homeApps: ["files", "notes", "chat"],
  apps: {
    files: [
      {
        id: "keyboard",
        name: "keyboard_history.txt",
        kind: "text",
        size: "2 KB",
        body:
          "kata yang diketik:\nhelp\naide\nderriere\nsocorro\npuerta\n404\nno mires\nnyalakan lampu",
      },
    ],
    notes: [
      {
        id: "terjemahan",
        title: "terjemahan",
        date: "kemarin",
        body:
          "help = tolong\naide = bantuan\nderriere = di belakang\nsocorro = tolong (Spanyol)\npuerta = pintu\nno mires = jangan lihat",
      },
    ],
    chat: [
      {
        id: "teman",
        name: "Teman",
        day: "Hari ini",
        messages: [
          { id: "t1", from: "them", text: "Bahasa keyboard-mu berubah lagi?", time: "00:10" },
          { id: "t2", from: "me", text: "Bukan aku yang mengubahnya.", time: "00:12" },
          { id: "t3", from: "them", text: "Kalimat terakhirmu campur tiga bahasa.", time: "00:13" },
        ],
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Buka riwayat keyboard", flag: "open:file:keyboard" },
    { id: "o2", text: "Baca catatan terjemahan", flag: "read:note:terjemahan" },
  ],
  evidence: [
    { flag: "open:file:keyboard", label: "Kata: help, aide, derriere, socorro, puerta, 404, no mires" },
    { flag: "read:note:terjemahan", label: "Terjemahan: tolong, bantuan, di belakang, pintu, jangan lihat" },
  ],
  solution: { requires: ["open:file:keyboard", "read:note:terjemahan"] },
  ending: {
    title: "Bahasa Terakhir",
    body:
      "Keyboard berganti ke bahasa yang tidak dikenal. Satu tombol bersinar: ",
    // The unknown language stays unexplained on purpose.
  },
  hints: [
    "Cocokkan kata asing dengan daftar terjemahan.",
    "Kalimat yang terbentuk: tolong, di belakang, pintu, jangan lihat.",
  ],
};

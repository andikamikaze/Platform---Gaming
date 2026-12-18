import type { LevelDef } from "../../engine/types";

/*
 * Level 51. Keyboard suggestions remember a sentence that was typed but
 * never sent.
 */
export const suggestedWords: LevelDef = {
  id: "51",
  number: 51,
  chapter: 3,
  title: "Suggested Words",
  hook: "Keyboard mengingat kalimat yang tidak pernah dikirim.",
  owner: { name: "Lala K.", number: "0812 3378 2211" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel kelima puluh satu. Keyboard-nya punya saran kata aneh.", time: "01:45" },
    { id: "s2", from: "them", text: "Kata-kata yang sering diketik, tapi tidak ada di chat mana pun.", time: "01:45" },
    { id: "s3", from: "them", text: "Susun jadi kalimat.", time: "01:46" },
  ],
  homeApps: ["files", "notes"],
  apps: {
    files: [
      {
        id: "keyboard_words",
        name: "keyboard_words.txt",
        kind: "text",
        size: "1 KB",
        body:
          "kata yang sering diketik:\nkamar\n404\njangan\nbuka\npintu\naku\ndi\ndalam\n\ncatatan: kata-kata ini tidak pernah terkirim.",
      },
    ],
    notes: [
      {
        id: "kalimat",
        title: "kalimat",
        date: "kemarin",
        body: "Aku pernah menulis kalimat ini tapi tidak pernah mengirimnya:\n'aku di dalam kamar 404, jangan buka pintu'.",
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Buka daftar kata keyboard", flag: "open:file:keyboard_words" },
    { id: "o2", text: "Baca catatan kalimat", flag: "read:note:kalimat" },
  ],
  evidence: [
    { flag: "open:file:keyboard_words", label: "Kata yang sering diketik: kamar, 404, jangan, buka, pintu, aku, di, dalam" },
    { flag: "read:note:kalimat", label: "'aku di dalam kamar 404, jangan buka pintu'" },
  ],
  solution: { requires: ["open:file:keyboard_words", "read:note:kalimat"] },
  ending: {
    title: "Kata Berikutnya",
    body:
      "Saran kata berubah: sekarang hanya ada satu kata, berkedip di atas keyboard: " +
      "'keluar'.",
  },
  hints: [
    "Susun kata menjadi kalimat yang masuk akal.",
    "Catatan pemilik menyimpan kalimat lengkapnya.",
  ],
};

import type { LevelDef } from "../../engine/types";

/*
 * Level 94. A message written for a stranger the writer never met.
 */
export const messageToStranger: LevelDef = {
  id: "94",
  number: 94,
  chapter: 5,
  title: "Message to a Stranger",
  hook: "Pesan yang ditulis untuk orang asing yang belum dikenal.",
  owner: { name: "Arsip: Pesan", number: "---" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel kesembilan puluh empat. Ada pesan untuk orang yang belum dikenal.", time: "02:22" },
    { id: "s2", from: "them", text: "Isinya menggambarkan apa yang kamu lakukan selama ini.", time: "02:22" },
    { id: "s3", from: "them", text: "Aku tidak mengirim pesan ini. Siapa yang menulisnya?", time: "02:23" },
  ],
  homeApps: ["notes"],
  apps: {
    notes: [
      {
        id: "untukmu",
        title: "untukmu",
        date: "03:33",
        body:
          "Kamu membaca semua pesan.\nKamu tidak pernah menutup aplikasi ini.\nKamu masih di sini.\n\nItu yang aku tulis untukmu, orang asing yang belum aku kenal.",
      },
      {
        id: "dari_aku",
        title: "dari aku",
        date: "03:32",
        body: "Aku menulis ini sebelum kamu ada.",
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Baca pesan untukmu", flag: "read:note:untukmu" },
    { id: "o2", text: "Baca pesan dari aku", flag: "read:note:dari_aku" },
  ],
  evidence: [
    { flag: "read:note:untukmu", label: "Pesan menggambarkan pembacanya, bukan penulisnya" },
    { flag: "read:note:dari_aku", label: "'Aku menulis ini sebelum kamu ada.'" },
  ],
  solution: { requires: ["read:note:untukmu", "read:note:dari_aku"] },
  ending: {
    title: "Pesan Balasan",
    body:
      "Pesan balasan terkirim dari ponselmu: 'Aku sudah membacanya.' " +
      "Kamu tidak mengetik itu.",
  },
  hints: [
    "Pesan itu tidak menyebut nama, hanya kebiasaan.",
    "Baca kedua catatan sebelum menyimpulkan.",
  ],
};

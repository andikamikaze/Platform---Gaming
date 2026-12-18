import type { LevelDef } from "../../engine/types";

/*
 * Level 11. A group chat empties itself after one question about room 404,
 * and the eighth member is not on the residents list.
 */
export const lastGroupMessage: LevelDef = {
  id: "11",
  number: 11,
  chapter: 1,
  title: "Last Group Message",
  hook: "Enam anggota, satu pertanyaan, lalu grup itu kosong.",
  owner: { name: "Sari M.", number: "0821 5567 8890" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel kesebelas. Grup penghuni kos.", time: "22:10" },
    {
      id: "s2",
      from: "them",
      text: "Satu per satu anggota keluar grup setelah satu pertanyaan. Aku tidak berani baca namanya.",
      time: "22:10",
    },
    { id: "s3", from: "them", text: "Tolong cari pesan pertamanya.", time: "22:11" },
  ],
  homeApps: ["chat", "contacts", "notes"],
  apps: {
    contacts: [
      { id: "rani", name: "Rani", number: "0813 3390 7742", note: "Penghuni kamar 07." },
      { id: "bayu", name: "Bayu", number: "0838 1120 4477", note: "Penghuni kamar 03." },
      { id: "mbak_al", name: "Mbak Al", number: "0812 4040 0333", note: "Bukan penghuni kos. Tidak ada kamarnya." },
    ],
    notes: [
      {
        id: "anggota",
        title: "anggota",
        date: "kemarin",
        body: "Grup Kos Melati 4 punya 8 anggota.\nDaftar penghuni cuma 7.\nSiapa yang kedelapan?",
      },
    ],
    chat: [
      {
        id: "grup",
        name: "Kos Melati 4",
        group: true,
        day: "Malam itu",
        messages: [
          {
            id: "g1",
            from: "them",
            sender: "Rani",
            text: "Halo semua. Ada yang pernah masuk kamar 404?",
            time: "21:01",
          },
          {
            id: "g2",
            from: "them",
            sender: "Bayu",
            text: "Jangan bahas kamar itu di sini.",
            time: "21:02",
          },
          { id: "g3", from: "system", text: "Rani keluar dari grup", time: "21:03" },
          { id: "g4", from: "system", text: "Bayu keluar dari grup", time: "21:04" },
          { id: "g5", from: "system", text: "Mbak Al keluar dari grup", time: "21:05" },
          {
            id: "g6",
            from: "them",
            sender: "Sari",
            text: "Mbak Al? Dia kan bukan penghuni sini.",
            time: "21:06",
          },
          { id: "g7", from: "system", text: "Sari keluar dari grup", time: "21:07" },
        ],
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Baca grup Kos Melati 4", flag: "read:chat:grup" },
    { id: "o2", text: "Buka kontak Mbak Al", flag: "read:contact:mbak_al" },
    { id: "o3", text: "Baca catatan anggota grup", flag: "read:note:anggota" },
  ],
  evidence: [
    { flag: "read:chat:grup", label: "Rani bertanya soal kamar 404, lalu semua keluar grup" },
    { flag: "read:contact:mbak_al", label: "Mbak Al bukan penghuni, tapi ada di grup" },
    { flag: "read:note:anggota", label: "Grup punya 8 anggota, daftar penghuni 7" },
  ],
  replyRounds: [
    {
      id: "l11",
      prompt: "Apa yang kamu temukan di grup itu?",
      requires: ["read:chat:grup"],
      options: [
        {
          id: "pertanyaan",
          text: "Semua keluar grup setelah Rani bertanya soal kamar 404.",
          response: [
            { id: "l11a", from: "them", text: "Yang keluar duluan bukan Rani. Ada anggota lain yang ikut menghapus namanya." },
          ],
        },
        {
          id: "al",
          text: "Mbak Al keluar padahal bukan penghuni kos.",
          response: [{ id: "l11b", from: "them", text: "Berarti dia anggota kedelapan itu." }],
        },
      ],
    },
  ],
  solution: { requires: ["read:chat:grup", "read:contact:mbak_al"] },
  ending: {
    title: "Anggota Kedelapan",
    body:
      "Di daftar anggota grup, jumlahnya sekarang tujuh. Tapi sistem mencatat delapan anggota aktif. " +
      "Yang kedelapan tidak punya nama, hanya foto profil: layar hitam bertuliskan 404.",
  },
  hints: [
    "Perhatikan siapa saja yang keluar grup, bukan hanya yang mengirim pesan.",
    "Mbak Al tidak ada di daftar penghuni, tapi punya nomor kos.",
  ],
};

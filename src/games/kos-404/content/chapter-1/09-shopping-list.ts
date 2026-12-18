import type { LevelDef } from "../../engine/types";

/*
 * Level 9. A shopping list hides an address in the small letters; the shop
 * chat reveals that the order is for the empty fourth-floor storeroom.
 */
export const shoppingList: LevelDef = {
  id: "09",
  number: 9,
  chapter: 1,
  title: "Shopping List",
  hook: "Daftar belanja biasa, dengan huruf kecil yang tidak biasa.",
  owner: { name: "Wulan P.", number: "0857 8811 0092" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel kesembilan. Catatannya aneh.", time: "00:40" },
    { id: "s2", from: "them", text: "Daftar belanja biasa. Tapi ada angka dan huruf kecil di tiap baris.", time: "00:40" },
    { id: "s3", from: "them", text: "Susun hurufnya. Aku penasaran alamat apa yang tersembunyi.", time: "00:41" },
  ],
  homeApps: ["notes", "chat", "contacts"],
  apps: {
    notes: [
      {
        id: "belanja",
        title: "belanja",
        date: "kemarin",
        body: "roti 1 G\nair galon 2 U\nlilin 3 D\nsabun 4 A\nkopi 5 N\nsusu 6 G",
      },
      {
        id: "gudang",
        title: "gudang",
        date: "kemarin",
        body: "Gudang lantai 4, di belakang kamar 07.\nPintunya tidak dikunci.",
      },
      {
        id: "daftar_lama",
        title: "daftar lama",
        date: "bertahun lalu",
        body: "roti\nair galon\nlilin\nlilin\nlilin\n\n(ditemukan di ponsel pertama)",
      },
    ],
    contacts: [
      { id: "toko", name: "Toko", number: "0812 7788 0011", note: "Toko kelontong. Pesanan diantar ke kos." },
    ],
    chat: [
      {
        id: "toko",
        name: "Toko",
        contactId: "toko",
        day: "Kemarin",
        messages: [
          { id: "t1", from: "them", text: "Pesanan atas nama siapa?", time: "16:02" },
          { id: "t2", from: "me", text: "Penghuni gudang lantai 4.", time: "16:05" },
          { id: "t3", from: "them", text: "Gudang itu sudah kosong setahun.", time: "16:06" },
        ],
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Baca daftar belanja", flag: "read:note:belanja" },
    { id: "o2", text: "Baca catatan gudang", flag: "read:note:gudang" },
    { id: "o3", text: "Baca chat toko", flag: "read:chat:toko" },
  ],
  evidence: [
    { flag: "read:note:belanja", label: "Huruf kecil di daftar belanja: G U D A N G" },
    { flag: "read:note:gudang", label: "Gudang lantai 4 di belakang kamar 07, tidak dikunci" },
    { flag: "read:chat:toko", label: "Toko: gudang itu sudah kosong setahun" },
    { flag: "read:note:daftar_lama", label: "Daftar yang sama persis ada di ponsel pertama" },
  ],
  replyRounds: [
    {
      id: "l9",
      prompt: "Daftar belanja itu menyembunyikan apa?",
      requires: ["read:note:belanja"],
      options: [
        {
          id: "gudang",
          text: "Alamat: GUDANG. Di lantai 4.",
          response: [{ id: "l9a", from: "them", text: "Gudang kosong itu. Aku mulai takut." }],
        },
        {
          id: "belanja",
          text: "Tidak ada. Itu cuma daftar belanja.",
          response: [
            { id: "l9b", from: "them", text: "Hurufnya G-U-D-A-N-G. Kamu tidak melihatnya?" },
          ],
        },
      ],
    },
  ],
  solution: { requires: ["read:note:belanja", "read:note:gudang", "read:chat:toko"] },
  ending: {
    title: "Daftar Belanja",
    body:
      "Di gudang lantai 4, kamu menemukan daftar yang sama di dinding. " +
      "Tapi barisnya lebih panjang: roti, air, lilin, lilin, lilin, dan satu baris terakhir: 'penghuni kamar 404'.",
  },
  hints: [
    "Ambil huruf kecil di setiap baris, lalu urutkan sesuai angkanya.",
    "Hurufnya membentuk satu kata: GUDANG.",
  ],
};

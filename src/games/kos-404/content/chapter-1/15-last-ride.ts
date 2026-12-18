import type { LevelDef } from "../../engine/types";

/*
 * Level 15. Twelve rides to the same address the owner claims never to have
 * visited.
 */
export const lastRide: LevelDef = {
  id: "15",
  number: 15,
  chapter: 1,
  title: "Last Ride",
  hook: "Dua belas perjalanan ke alamat yang katanya belum pernah dikunjungi.",
  owner: { name: "Bimo A.", number: "0817 8890 2210" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel kelimabelas. Riwayat perjalanannya aneh.", time: "02:12" },
    {
      id: "s2",
      from: "them",
      text: "Selalu ke alamat yang sama, tapi pemiliknya bilang belum pernah ke sana.",
      time: "02:12",
    },
    { id: "s3", from: "them", text: "Cocokkan dengan chat dan fotonya.", time: "02:13" },
  ],
  homeApps: ["files", "chat", "gallery"],
  apps: {
    files: [
      {
        id: "perjalanan",
        name: "riwayat_perjalanan.log",
        kind: "system",
        size: "4 KB",
        body:
          "12 perjalanan ke: Jl. Melati 4 No. 404\nJam berangkat: 03:00 setiap hari\nDurasi: 33 menit\nStatus: selesai\n\n(12 dari 12 perjalanan)",
      },
    ],
    chat: [
      {
        id: "dita",
        name: "Dita",
        day: "Hari ini",
        messages: [
          { id: "d1", from: "me", text: "Aku belum pernah ke sana.", time: "01:50" },
          { id: "d2", from: "them", text: "Ke mana?", time: "01:51" },
          { id: "d3", from: "me", text: "Aku lihat riwayat perjalanan. 12 kali ke alamat yang sama.", time: "01:52" },
          { id: "d4", from: "them", text: "Itu alamat kos lama kamu, kan?", time: "01:53" },
        ],
      },
    ],
    gallery: [
      {
        id: "gerbang",
        title: "gerbang.jpg",
        date: "03:33",
        art: "corridor",
        caption: "Gerbang kos. Plat nomornya 404.",
        hotspots: [
          {
            id: "plang",
            x: 40,
            y: 12,
            w: 26,
            h: 16,
            label: "Plang nomor",
            caption: "Tulisan kecil di bawah nomor: 'Penghuni: 8'.",
          },
        ],
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Buka log perjalanan", flag: "open:file:perjalanan" },
    { id: "o2", text: "Baca chat Dita", flag: "read:chat:dita" },
    { id: "o3", text: "Baca plang di foto gerbang", flag: "hotspot:plang" },
  ],
  evidence: [
    { flag: "open:file:perjalanan", label: "12 perjalanan ke Jl. Melati 4 No. 404, semua 03:00" },
    { flag: "read:chat:dita", label: "Pemilik mengaku belum pernah ke sana" },
    { flag: "hotspot:plang", label: "Plang: 'Penghuni: 8'" },
  ],
  solution: { requires: ["open:file:perjalanan", "read:chat:dita", "hotspot:plang"] },
  ending: {
    title: "Perjalanan Terakhir",
    body:
      "Aplikasi perjalanan menampilkan satu perjalanan baru, hari ini, 03:33. " +
      "Tujuannya: alamatmu. Statusnya: selesai.",
  },
  hints: [
    "Perhatikan jam berangkat semua perjalanan: 03:00.",
    "Plang gerbang menyebut jumlah penghuni.",
  ],
};

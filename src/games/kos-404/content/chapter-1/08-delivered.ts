import type { LevelDef } from "../../engine/types";

/*
 * Level 8. A courier photo shows a package delivered to a room number the
 * building does not have.
 */
export const delivered: LevelDef = {
  id: "08",
  number: 8,
  chapter: 1,
  title: "Delivered",
  hook: "Paket sudah diterima, katanya. Di kamar yang tidak ada.",
  owner: { name: "Rizky A.", number: "0812 9003 2211" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel kedelapan. Kurir bilang paketnya sudah diterima.", time: "14:20" },
    {
      id: "s2",
      from: "them",
      text: "Tapi pemiliknya bilang dia tidak memesan apa pun. Lihat fotonya.",
      time: "14:20",
    },
    { id: "s3", from: "them", text: "Ada nomor kamar di label itu.", time: "14:21" },
  ],
  homeApps: ["chat", "gallery", "files", "notes"],
  apps: {
    contacts: [
      { id: "kurir", name: "Kurir", number: "0812 5550 0101", note: "Kurir paket. Mengaku sudah antar ke kamar 08." },
    ],
    chat: [
      {
        id: "kurir",
        name: "Kurir",
        contactId: "kurir",
        day: "Hari ini",
        messages: [
          { id: "k1", from: "them", text: "Paket sudah diterima penghuni kamar 08.", time: "14:02" },
          { id: "k2", from: "me", text: "Saya tidak memesan apa-apa.", time: "14:05" },
          { id: "k3", from: "them", text: "Yang menerima mengaku Rizky.", time: "14:06" },
          { id: "k4", from: "me", text: "Saya dari pagi di kantor.", time: "14:07" },
        ],
      },
    ],
    gallery: [
      {
        id: "paket",
        title: "bukti_pengiriman.jpg",
        date: "14:00",
        art: "corridor",
        caption: "Bukti pengiriman dari kurir.",
        hotspots: [
          {
            id: "label",
            x: 26,
            y: 58,
            w: 46,
            h: 18,
            label: "Label",
            caption: "Label: Kamar 404. Kamar itu tidak ada di daftar kos.",
          },
          {
            id: "kotak",
            x: 20,
            y: 22,
            w: 55,
            h: 42,
            label: "Kardus",
            caption: "Kardusnya berlubang udara. Isinya bergerak.",
          },
        ],
      },
    ],
    files: [
      {
        id: "resi",
        name: "resi.txt",
        kind: "text",
        size: "1 KB",
        body: "Penerima: Rizky A.\nKamar: 08\nIsi: 1 buku panduan kos\nBerat: 800 g",
      },
    ],
    notes: [
      {
        id: "daftar_kamar",
        title: "kamar",
        date: "kemarin",
        body: "Kamar kos: 01 sampai 12, lantai 1 sampai 4.\nTidak ada kamar 404.",
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Baca chat kurir", flag: "read:chat:kurir" },
    { id: "o2", text: "Baca nomor kamar di label foto", flag: "hotspot:label" },
    { id: "o3", text: "Baca catatan daftar kamar", flag: "read:note:daftar_kamar" },
  ],
  evidence: [
    { flag: "read:chat:kurir", label: "Kurir: paket diterima 'Rizky' saat Rizky di kantor" },
    { flag: "hotspot:label", label: "Label paket tertulis Kamar 404" },
    { flag: "read:note:daftar_kamar", label: "Daftar kamar kos hanya 01-12, tanpa 404" },
    { flag: "hotspot:kotak", label: "Isi kardus bergerak dan butuh udara" },
  ],
  replyRounds: [
    {
      id: "l8",
      prompt: "Apa yang kamu katakan ke pengirim?",
      requires: ["hotspot:label", "read:note:daftar_kamar"],
      options: [
        {
          id: "tidak_ada",
          text: "Kamar 404 tidak ada di daftar kos.",
          response: [
            { id: "l8a", from: "them", text: "Berarti kurirnya mengantar ke tempat lain. Atau ke tempat yang tidak terdaftar." },
          ],
        },
        {
          id: "bergerak",
          text: "Isi kardusnya bergerak.",
          response: [{ id: "l8b", from: "them", text: "Aku tidak mau membukanya. Kamu?" }],
        },
      ],
    },
  ],
  solution: { requires: ["read:chat:kurir", "hotspot:label", "read:note:daftar_kamar"] },
  ending: {
    title: "Diterima",
    body:
      "Kurir mengirim satu foto lagi: pintu kamar 404 terbuka dari dalam. " +
      "Di lantainya, kotak yang sama, kosong. Labelnya sekarang bertuliskan namamu.",
  },
  hints: [
    "Bandingkan isi chat kurir dengan jam kerja pemilik ponsel.",
    "Kamar 404 tidak ada di daftar kamar. Tapi labelnya jelas.",
  ],
};

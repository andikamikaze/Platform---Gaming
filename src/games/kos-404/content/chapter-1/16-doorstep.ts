import type { LevelDef } from "../../engine/types";

/*
 * Level 16. The package on the doorstep does not match its shipping label.
 */
export const doorstep: LevelDef = {
  id: "16",
  number: 16,
  chapter: 1,
  title: "Doorstep",
  hook: "Paket di depan pintu, isinya tidak cocok dengan resinya.",
  owner: { name: "Kiki S.", number: "0899 4411 0234" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel keenambelas. Ada paket di depan pintu.", time: "23:05" },
    { id: "s2", from: "them", text: "Resinya bilang buku panduan. Tapi beratnya aneh.", time: "23:05" },
    { id: "s3", from: "them", text: "Lihat fotonya baik-baik.", time: "23:06" },
  ],
  homeApps: ["chat", "gallery", "files"],
  apps: {
    chat: [
      {
        id: "kurir",
        name: "Kurir",
        day: "Hari ini",
        messages: [
          { id: "k1", from: "them", text: "Paket ditaruh di depan pintu ya.", time: "19:02" },
          { id: "k2", from: "me", text: "Isinya apa?", time: "19:05" },
          { id: "k3", from: "them", text: "Buku panduan kos.", time: "19:06" },
          { id: "k4", from: "me", text: "Kok berat?", time: "19:07" },
          { id: "k5", from: "them", text: "Itu yang saya antar.", time: "19:08" },
        ],
      },
    ],
    gallery: [
      {
        id: "paket",
        title: "depan_pintu.jpg",
        date: "19:10",
        art: "corridor",
        caption: "Foto paket di depan pintu.",
        hotspots: [
          {
            id: "isi",
            x: 24,
            y: 28,
            w: 52,
            h: 42,
            label: "Isi kardus",
            caption: "Kardus berlubang. Ada yang bergerak di dalam.",
          },
          {
            id: "label",
            x: 18,
            y: 72,
            w: 64,
            h: 14,
            label: "Label",
            caption: "Label: 1 buku panduan kos.",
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
        body: "Isi: 1 buku panduan kos\nBerat: 2.4 kg\nCatatan kurir: bungkusan bergerak saat diangkat.",
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Baca chat kurir", flag: "read:chat:kurir" },
    { id: "o2", text: "Periksa isi kardus di foto", flag: "hotspot:isi" },
    { id: "o3", text: "Buka file resi", flag: "open:file:resi" },
  ],
  evidence: [
    { flag: "read:chat:kurir", label: "Kurir: 'Itu yang saya antar' saat ditanya beratnya" },
    { flag: "hotspot:isi", label: "Isi kardus bergerak" },
    { flag: "open:file:resi", label: "Resi: 2.4 kg untuk 'buku panduan'" },
  ],
  solution: { requires: ["read:chat:kurir", "hotspot:isi", "open:file:resi"] },
  ending: {
    title: "Di Depan Pintu",
    body:
      "Malam itu kamu mendengar suara dari depan pintu. Kamu tidak membukanya. " +
      "Pagi harinya kardus itu hilang, tapi ada bekas basah menuju kamar 404.",
  },
  hints: [
    "Buku panduan kos tidak seberat 2.4 kg.",
    "Kardus berlubang biasanya untuk sesuatu yang butuh udara.",
  ],
};

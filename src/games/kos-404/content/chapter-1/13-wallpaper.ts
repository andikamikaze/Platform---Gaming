import type { LevelDef } from "../../engine/types";

/*
 * Level 13. The wallpaper changes daily; the same white speck sits in the
 * corner of every version.
 */
export const wallpaper: LevelDef = {
  id: "13",
  number: 13,
  chapter: 1,
  title: "Wallpaper",
  hook: "Wallpaper berganti tiap hari, dengan satu bintik yang tidak pernah pindah.",
  owner: { name: "Yoga P.", number: "0896 3311 5577" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel ketigabelas. Wallpaper-nya berubah sendiri tiap hari.", time: "00:20" },
    {
      id: "s2",
      from: "them",
      text: "Aku kirim dua versi terakhir. Bandingkan sudut kanan atasnya.",
      time: "00:20",
    },
    { id: "s3", from: "them", text: "Ada pola yang tidak boleh hilang.", time: "00:21" },
  ],
  homeApps: ["gallery", "notes"],
  apps: {
    gallery: [
      {
        id: "wp1",
        title: "wallpaper_1.jpg",
        date: "Senin",
        art: "corridor",
        caption: "Wallpaper hari Senin.",
        hotspots: [
          {
            id: "sudut1",
            x: 70,
            y: 6,
            w: 24,
            h: 20,
            label: "Sudut kanan atas",
            caption: "Bintik putih kecil di sudut. Sama seperti foto berikutnya.",
          },
        ],
      },
      {
        id: "wp2",
        title: "wallpaper_2.jpg",
        date: "Selasa",
        art: "room-mirror",
        caption: "Wallpaper hari Selasa.",
        hotspots: [
          {
            id: "sudut2",
            x: 70,
            y: 6,
            w: 24,
            h: 20,
            label: "Sudut kanan atas",
            caption: "Bintik yang sama, posisi yang sama, padahal gambarnya berbeda.",
          },
        ],
      },
    ],
    notes: [
      {
        id: "wallpaper",
        title: "wallpaper",
        date: "kemarin",
        body: "Wallpaper ganti sendiri tiap hari.\nSudut kanan atas selalu ada bintik putih.\nSudah 5 hari.",
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Lihat wallpaper hari Senin", flag: "view:gallery:wp1" },
    { id: "o2", text: "Periksa sudut kanan atas", flag: "hotspot:sudut1" },
    { id: "o3", text: "Baca catatan wallpaper", flag: "read:note:wallpaper" },
  ],
  evidence: [
    { flag: "view:gallery:wp1", label: "Wallpaper 1: koridor" },
    { flag: "hotspot:sudut1", label: "Bintik putih di sudut kanan atas" },
    { flag: "hotspot:sudut2", label: "Bintik yang sama muncul di gambar yang berbeda" },
    { flag: "read:note:wallpaper", label: "Sudah 5 hari bintik itu tidak hilang" },
  ],
  solution: { requires: ["hotspot:sudut1", "read:note:wallpaper"] },
  ending: {
    title: "Wallpaper",
    body:
      "Wallpaper ponselmu berubah. Sekarang menampilkan foto kamar kosong dengan cermin. " +
      "Di sudut kanan atas, ada bintik putih kecil. Kamu menutupnya cepat-cepat.",
  },
  hints: [
    "Buka kedua wallpaper dan ketuk sudut kanan atas.",
    "Catatan pemilik menyebut angka hari: 5.",
  ],
};

import type { LevelDef } from "../../engine/types";

/*
 * Level 31. A lost cat search turns into a photo of a resident in a place
 * nobody should be.
 */
export const lostCat: LevelDef = {
  id: "31",
  number: 31,
  chapter: 2,
  title: "Lost Cat",
  hook: "Mencari kucing hilang, menemukan orang di gudang lantai 4.",
  owner: { name: "Maya L.", number: "0877 3340 1200" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel ketiga puluh satu. Pemiliknya mencari kucing hilang.", time: "19:20" },
    { id: "s2", from: "them", text: "Tapi ada foto penghuni di tempat yang tidak pernah disebut.", time: "19:20" },
    { id: "s3", from: "them", text: "Cek chat tetangga dan lokasi terakhir.", time: "19:21" },
  ],
  homeApps: ["chat", "gallery", "location"],
  apps: {
    chat: [
      {
        id: "tetangga",
        name: "Tetangga",
        day: "Hari ini",
        messages: [
          { id: "t1", from: "them", text: "Kucingmu hilang?", time: "17:02" },
          { id: "t2", from: "me", text: "Iya. Terakhir lihat di depan kamar.", time: "17:05" },
          { id: "t3", from: "them", text: "Aku lihat ada yang masuk gudang lantai 4.", time: "17:06" },
          { id: "t4", from: "me", text: "Gudang itu kosong.", time: "17:07" },
          { id: "t5", from: "them", text: "Memang kosong. Yang masuk bukan kucing.", time: "17:08" },
        ],
      },
    ],
    gallery: [
      {
        id: "kucing",
        title: "kucing.jpg",
        date: "17:10",
        art: "corridor",
        caption: "Foto kucing di koridor, menurut pengirim.",
        hotspots: [
          {
            id: "bayangan",
            x: 58,
            y: 20,
            w: 28,
            h: 52,
            label: "Bayangan",
            caption: "Ada orang di balik pintu, bukan kucing.",
          },
        ],
      },
    ],
    location: [
      { id: "gudang", time: "17:12", place: "Gudang lantai 4", note: "Tercatat dari ponsel pemilik, bukan dari kucing." },
    ],
  },
  objectives: [
    { id: "o1", text: "Baca chat tetangga", flag: "read:chat:tetangga" },
    { id: "o2", text: "Periksa bayangan di foto", flag: "hotspot:bayangan" },
    { id: "o3", text: "Baca lokasi terakhir", flag: "read:location:gudang" },
  ],
  evidence: [
    { flag: "read:chat:tetangga", label: "Tetangga: yang masuk gudang bukan kucing" },
    { flag: "hotspot:bayangan", label: "Foto 'kucing' berisi bayangan orang" },
    { flag: "read:location:gudang", label: "Ponsel pemilik tercatat di gudang lantai 4" },
  ],
  solution: { requires: ["read:chat:tetangga", "hotspot:bayangan", "read:location:gudang"] },
  ending: {
    title: "Kucingnya Kembali",
    body:
      "Kucing itu muncul di depan pintu, membawa sobekan kertas di mulutnya. Di kertas itu tertulis: " +
      "'Kamar 404. Bawa kucingnya.'",
  },
  hints: [
    "Ketuk bagian gelap di sisi kanan foto.",
    "Lokasi terakhir bukan milik kucing, tapi milik ponsel pemiliknya.",
  ],
};

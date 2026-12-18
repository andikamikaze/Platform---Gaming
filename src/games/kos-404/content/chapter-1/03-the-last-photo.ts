import type { LevelDef } from "../../engine/types";

/*
 * Level 3. Teaches: photo inspection with hotspots and metadata. The art is
 * a placeholder pixel scene; the mirror is the readable anomaly.
 */
export const lastPhoto: LevelDef = {
  id: "03",
  number: 3,
  chapter: 1,
  title: "The Last Photo",
  hook: "Ponsel ketiga. Satu foto kamar kosong, dan cermin yang salah.",
  owner: { name: "Sena R.", number: "0899 3301 2214" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel ketiga. Ini yang paling aneh.", time: "01:02" },
    {
      id: "s2",
      from: "them",
      text: "Aku hanya mengirim foto terakhir di galerinya. Lihat cermin di foto itu.",
      time: "01:02",
    },
    { id: "s3", from: "them", text: "Jangan sentuh apa pun selain layar.", time: "01:03" },
  ],
  homeApps: ["gallery", "chat"],
  apps: {
    contacts: [
      { id: "raka", name: "Raka", number: "0878 2201 9931", note: "Teman satu lantai." },
    ],
    chat: [
      {
        id: "raka",
        name: "Raka",
        contactId: "raka",
        day: "Hari ini",
        messages: [
          { id: "r1", from: "them", text: "Sena, fotonya sudah aku lihat. Kamu di depan cermin kan?", time: "03:10" },
          { id: "r2", from: "me", text: "Iya.", time: "03:11" },
          { id: "r3", from: "them", text: "Berarti yang di cermin itu siapa?", time: "03:12" },
          { id: "r4", from: "me", text: "Jangan bercanda.", time: "03:13" },
          { id: "r5", from: "them", text: "Aku tidak bercanda.", time: "03:13" },
        ],
      },
    ],
    gallery: [
      {
        id: "kamar",
        title: "kamar_03.jpg",
        date: "03:28",
        art: "room-mirror",
        caption: "Kamar kosong. Lampu menyala. Kamera menghadap cermin.",
        hotspots: [
          {
            id: "cermin",
            x: 18,
            y: 12,
            w: 40,
            h: 46,
            label: "Cermin",
            caption: "Ada bayangan berdiri di belakang kamera. Kamu tidak memegang kamera.",
          },
          {
            id: "jam",
            x: 82,
            y: 56,
            w: 16,
            h: 14,
            label: "Jam dinding",
            caption: "Jam di dinding menunjukkan 03:33.",
          },
        ],
      },
      {
        id: "koridor",
        title: "koridor.jpg",
        date: "03:12",
        art: "corridor",
        caption: "Koridor lantai 4. Lampu mati di ujung.",
      },
      {
        id: "selfie",
        title: "selfie.jpg",
        date: "03:31",
        art: "selfie",
        caption: "Wajahnya buram. Kamera depan.",
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Lihat foto kamar", flag: "view:gallery:kamar" },
    { id: "o2", text: "Periksa cermin di foto", flag: "hotspot:cermin" },
    { id: "o3", text: "Baca chat Sena dan Raka", flag: "read:chat:raka" },
  ],
  evidence: [
    { flag: "view:gallery:kamar", label: "Foto kamar_03.jpg diambil 03:28" },
    { flag: "hotspot:cermin", label: "Bayangan di cermin berdiri di belakang kamera" },
    { flag: "hotspot:jam", label: "Jam dinding di foto: 03:33" },
    { flag: "read:chat:raka", label: "Raka melihat hal yang sama di cermin" },
  ],
  replyRounds: [
    {
      id: "l3",
      prompt: "Apa yang kamu lihat di cermin?",
      requires: ["hotspot:cermin"],
      options: [
        {
          id: "bayangan",
          text: "Ada bayangan berdiri di belakang kamera.",
          response: [
            {
              id: "l3a",
              from: "them",
              text: "Berarti ada orang di kamar itu saat foto diambil. Sena sendirian.",
            },
          ],
        },
        {
          id: "jam",
          text: "Jam di dinding menunjukkan 03:33.",
          response: [
            {
              id: "l3b",
              from: "them",
              text: "Tiga menit setelah foto. Itu jam yang sama dengan kasus pertama.",
            },
          ],
        },
        {
          id: "normal",
          text: "Tidak ada apa-apa. Fotonya normal.",
          response: [
            { id: "l3c", from: "them", text: "Aku sudah lihat sendiri. Kamu berbohong." },
          ],
        },
      ],
    },
  ],
  solution: { requires: ["view:gallery:kamar", "hotspot:cermin"] },
  ending: {
    title: "Foto Terakhir",
    body:
      "Kamu menutup galeri. Satu foto baru muncul tanpa nama file: foto ponselmu sendiri, " +
      "dari sudut ruanganmu. Tertanggal besok, 03:33. Di pantulan layar, ada bayangan yang berdiri di belakangmu.",
  },
  hints: [
    "Buka foto kamar_03.jpg, lalu ketuk area bercahaya di tengah foto.",
    "Cermin, jam, dan chat Raka saling menguatkan. Kamu hanya butuh dua di antaranya.",
  ],
};

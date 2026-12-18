import type { LevelDef } from "../../engine/types";

/*
 * Level 64. An interactive call: the player chooses how to respond and the
 * caller reacts differently.
 */
export const dontHangUp: LevelDef = {
  id: "64",
  number: 64,
  chapter: 4,
  title: "Don't Hang Up",
  hook: "Penelepon meminta bantuan. Setiap jawaban membuka cabang berbeda.",
  owner: { name: "Laras M.", number: "0812 7788 0033" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel keenam puluh empat. Ada panggilan 12 menit.", time: "02:55" },
    { id: "s2", from: "them", text: "Dan voice mail dari penelepon yang sama.", time: "02:55" },
    { id: "s3", from: "them", text: "Dengarkan, lalu putuskan bagaimana membalas.", time: "02:56" },
  ],
  homeApps: ["calls", "voicemail", "chat"],
  apps: {
    calls: [
      { id: "c1", name: "Tanpa Nama", kind: "incoming", time: "03:03", duration: "12:33" },
    ],
    voicemail: [
      {
        id: "panggilan",
        from: "Tanpa Nama",
        duration: "0:33",
        lines: [
          "Tolong jangan tutup...",
          "Aku di kamar 404...",
          "Pintunya terkunci dari luar...",
          "Ada orang yang memakai namaku...",
        ],
      },
    ],
    chat: [
      {
        id: "penelepon",
        name: "Penelepon",
        day: "Malam ini",
        messages: [
          { id: "p1", from: "them", text: "Kamu masih di sana?", time: "03:10" },
          { id: "p2", from: "me", text: "Iya.", time: "03:11" },
          { id: "p3", from: "them", text: "Jangan tutup.", time: "03:12" },
        ],
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Buka riwayat panggilan", flag: "open:calls" },
    { id: "o2", text: "Putar voice mail panggilan", flag: "hear:voicemail:panggilan" },
    { id: "o3", text: "Baca chat penelepon", flag: "read:chat:penelepon" },
  ],
  evidence: [
    { flag: "open:calls", label: "Panggilan masuk 12 menit 33 detik" },
    { flag: "hear:voicemail:panggilan", label: "Penelepon mengaku terkunci di kamar 404" },
    { flag: "read:chat:penelepon", label: "'Jangan tutup.'" },
  ],
  triggers: [
    {
      whenFlag: "reply:l64:bantu",
      do: [{ type: "message", text: "Makasih. Aku di kamar 404 sekarang. Pintunya terbuka.", id: "t64a" }],
    },
    {
      whenFlag: "reply:l64:tutup",
      do: [{ type: "message", text: "Kamu menutup telepon. Panggilan masuk lagi.", id: "t64b" }],
    },
  ],
  replyRounds: [
    {
      id: "l64",
      prompt: "Penelepon minta bantuan. Apa yang kamu lakukan?",
      requires: ["hear:voicemail:panggilan"],
      options: [
        {
          id: "bantu",
          text: "Bantu dia membuka pintu.",
          response: [{ id: "l64a", from: "them", text: "Pintunya... aku coba." }],
        },
        {
          id: "tutup",
          text: "Tutup telepon. Ini terlalu aneh.",
          response: [{ id: "l64b", from: "them", text: "Jangan..." }],
        },
      ],
    },
  ],
  solution: { requires: ["open:calls", "hear:voicemail:panggilan", "read:chat:penelepon"] },
  ending: {
    title: "Sambungan Terakhir",
    body:
      "Panggilan berakhir. Lalu ponselmu berdering: nomor pemain sendiri. Saat diangkat, " +
      "suara di seberang berkata: 'Terima kasih sudah tidak menutup.'",
  },
  hints: [
    "Voice mail berisi alasan penelepon meminta bantuan.",
    "Pilihan balasanmu mengubah pesan berikutnya.",
  ],
};

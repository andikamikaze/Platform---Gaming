import type { CallEntry, LevelDef } from "../../engine/types";

/*
 * Level 4. Teaches: cross-checking two apps. Twelve missed calls at 03:xx
 * contradict the contact's claim that he is out of town without signal.
 */
const callTimes = [
  "03:03",
  "03:06",
  "03:09",
  "03:12",
  "03:15",
  "03:18",
  "03:21",
  "03:24",
  "03:27",
  "03:30",
  "03:32",
  "03:33",
];

const missedCalls: CallEntry[] = callTimes.map((time, index) => ({
  id: `c${index + 1}`,
  name: "Kamar 07",
  number: "0817 3344 5566",
  kind: "missed",
  time,
  day: "Hari ini",
}));

export const missedCall: LevelDef = {
  id: "04",
  number: 4,
  chapter: 1,
  title: "Missed Call",
  hook: "Ponsel keempat. Dua belas panggilan tak terjawab, semuanya jam 03:xx.",
  owner: { name: "Gilang W.", number: "0813 2244 9012" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    {
      id: "s1",
      from: "them",
      text: "Ponsel keempat. Aku mulai takut ini bukan kebetulan.",
      time: "01:40",
    },
    {
      id: "s2",
      from: "them",
      text: "Ada 12 panggilan tak terjawab dari satu nomor. Semua jam 03:xx.",
      time: "01:40",
    },
    { id: "s3", from: "them", text: "Cek panggilan dan chat-nya.", time: "01:41" },
  ],
  homeApps: ["calls", "chat", "contacts"],
  apps: {
    contacts: [
      {
        id: "kamar07",
        name: "Kamar 07",
        number: "0817 3344 5566",
        note: "Penghuni lantai 4. Katanya tidak pernah keluar malam.",
      },
    ],
    chat: [
      {
        id: "kamar07",
        name: "Kamar 07",
        contactId: "kamar07",
        day: "Hari ini",
        messages: [
          { id: "k1", from: "them", text: "Gilang, aku di luar kota. Jangan cari aku.", time: "02:50" },
          { id: "k2", from: "me", text: "Kamu telepon 12 kali.", time: "03:34" },
          { id: "k3", from: "them", text: "Aku tidak menelepon.", time: "03:35" },
          { id: "k4", from: "me", text: "Nomormu muncul di layar.", time: "03:36" },
          { id: "k5", from: "them", text: "Aku tidak punya sinyal di sini.", time: "03:37" },
          { id: "k6", from: "them", text: "Jangan angkat kalau nomorku masuk lagi.", time: "03:38" },
        ],
      },
    ],
    calls: missedCalls,
  },
  objectives: [
    { id: "o1", text: "Buka riwayat panggilan", flag: "open:calls" },
    { id: "o2", text: "Baca chat Kamar 07", flag: "read:chat:kamar07" },
    { id: "o3", text: "Buka detail kontak Kamar 07", flag: "read:contact:kamar07" },
  ],
  evidence: [
    { flag: "open:calls", label: "12 panggilan tak terjawab dari Kamar 07, 03:03 sampai 03:33" },
    { flag: "read:chat:kamar07", label: "Kamar 07: 'Aku di luar kota. Aku tidak punya sinyal.'" },
    { flag: "read:contact:kamar07", label: "Kontak: penghuni lantai 4 yang tidak pernah keluar malam" },
  ],
  replyRounds: [
    {
      id: "l4",
      prompt: "Apa yang kamu katakan ke pengirim?",
      requires: ["open:calls", "read:chat:kamar07"],
      options: [
        {
          id: "telpon",
          text: "Nomor itu menelepon 12 kali, padahal pemiliknya bilang di luar kota.",
          response: [
            {
              id: "l4a",
              from: "them",
              text: "Berarti ponselnya ada di kos, bukan di luar kota.",
            },
          ],
        },
        {
          id: "sangkal",
          text: "Pemilik nomor itu menyangkal menelepon.",
          response: [
            { id: "l4b", from: "them", text: "Aku akan tanya langsung. Jangan ke mana-mana." },
          ],
        },
      ],
    },
  ],
  solution: { requires: ["open:calls", "read:chat:kamar07", "read:contact:kamar07"] },
  ending: {
    title: "Panggilan Berikutnya",
    body:
      "Saat kamu menutup kasus, panggilan masuk dari nomor pemain sendiri. " +
      "Kamu belum pernah memberi nomormu kepada siapa pun di kos ini. " +
      "Di bawah nomor itu tertulis nama kontak yang belum pernah kamu simpan: 'Kamar 404'.",
  },
  hints: [
    "Semua panggilan berhenti di 03:33, jam yang sama dengan kasus sebelumnya.",
    "Bandingkan isi chat Kamar 07 dengan nomor yang menelepon.",
  ],
};

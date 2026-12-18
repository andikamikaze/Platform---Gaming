import type { LevelDef } from "../../engine/types";

/*
 * Level 25. Three call recordings contradict each other; one speaker is
 * lying about who called whom.
 */
export const callRecording: LevelDef = {
  id: "25",
  number: 25,
  chapter: 2,
  title: "Call Recording",
  hook: "Tiga rekaman panggilan, tiga versi cerita yang berbeda.",
  owner: { name: "Nisa R.", number: "0812 7001 2200" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel kedua puluh lima. Ada tiga rekaman panggilan.", time: "02:20" },
    { id: "s2", from: "them", text: "Ketiganya tentang kejadian yang sama, tapi isinya bertentangan.", time: "02:20" },
    { id: "s3", from: "them", text: "Dengarkan semuanya, lalu cek catatannya.", time: "02:21" },
  ],
  homeApps: ["calls", "voicemail", "notes"],
  apps: {
    calls: [
      { id: "c1", name: "Kamar 07", number: "0817 3344 5566", kind: "incoming", time: "02:03", duration: "0:33" },
      { id: "c2", name: "Kamar 07", number: "0817 3344 5566", kind: "outgoing", time: "02:10", duration: "0:12" },
      { id: "c3", name: "Nomor Tak Dikenal", number: "0812 4040 4040", kind: "missed", time: "02:33" },
    ],
    voicemail: [
      {
        id: "v1",
        from: "Kamar 07",
        duration: "0:33",
        lines: [
          "Halo, ini Rani dari kamar 07.",
          "Aku tidak pernah meneleponmu malam ini.",
          "Kalau ada yang mengaku aku, itu bukan aku.",
        ],
      },
      {
        id: "v2",
        from: "Kamar 07",
        duration: "0:12",
        lines: ["Ini Rani.", "Aku tadi meneleponmu.", "Kenapa kamu tidak angkat?"],
      },
      {
        id: "v3",
        from: "Nomor Tak Dikenal",
        duration: "0:20",
        lines: ["Aku memakai nomor Rani.", "Dia tidak akan marah.", "Dia sudah tidak ada."],
      },
    ],
    notes: [
      {
        id: "kontradiksi",
        title: "kontradiksi",
        date: "02:40",
        body:
          "v1: Rani bilang tidak menelepon.\nv2: Rani bilang dia menelepon.\nv3: orang lain mengaku memakai nomor Rani.\n\nSalah satu dari mereka bukan Rani.",
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Dengarkan rekaman v1", flag: "hear:voicemail:v1" },
    { id: "o2", text: "Dengarkan rekaman v2", flag: "hear:voicemail:v2" },
    { id: "o3", text: "Baca catatan kontradiksi", flag: "read:note:kontradiksi" },
  ],
  evidence: [
    { flag: "hear:voicemail:v1", label: "Rani menyangkal menelepon" },
    { flag: "hear:voicemail:v2", label: "Rani mengaku menelepon" },
    { flag: "hear:voicemail:v3", label: "Seseorang mengaku memakai nomor Rani" },
    { flag: "read:note:kontradiksi", label: "Salah satu dari mereka bukan Rani" },
  ],
  solution: { requires: ["hear:voicemail:v1", "hear:voicemail:v2", "read:note:kontradiksi"] },
  ending: {
    title: "Rekaman Keempat",
    body:
      "Sebuah rekaman baru muncul di daftar, durasi 0:00. Saat dibuka, itu suaramu sendiri: " +
      "'Aku yang menelepon. Aku yang mengaku Rani. Aku yang bilang dia sudah tidak ada.'",
  },
  hints: [
    "v1 dan v2 sama-sama mengaku Rani. Bandingkan isinya.",
    "v3 mengaku memakai nomor Rani.",
  ],
};

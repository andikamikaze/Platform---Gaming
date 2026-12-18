import type { LevelDef } from "../../engine/types";

/*
 * Level 41. Screen time shows hours in an app that has no icon.
 */
export const screenTime: LevelDef = {
  id: "41",
  number: 41,
  chapter: 3,
  title: "Screen Time",
  hook: "Tiga jam tiga puluh tiga menit di aplikasi yang tidak ada di layar.",
  owner: { name: "Sasa P.", number: "0812 3004 7711" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel keempat puluh satu. Laporan screen time-nya aneh.", time: "01:10" },
    { id: "s2", from: "them", text: "Ada aplikasi bernama 404 yang dipakai berjam-jam.", time: "01:10" },
    { id: "s3", from: "them", text: "Pemiliknya bilang tidak pernah melihat aplikasi itu.", time: "01:11" },
  ],
  homeApps: ["files", "notes"],
  apps: {
    files: [
      {
        id: "screen",
        name: "screen_time.txt",
        kind: "system",
        size: "1 KB",
        body:
          "PENGGUNAAN APLIKASI HARI INI\nChat            1j 12m\nGaleri          0j 40m\nKamera          0j 08m\n404             3j 33m  (tidak ada di home screen)",
      },
    ],
    notes: [
      {
        id: "aplikasi",
        title: "aplikasi",
        date: "kemarin",
        body: "Tidak ada aplikasi 404 di ponselku.\nAku sudah cek semua ikon.\nTapi baterainya cepat habis.",
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Buka laporan screen time", flag: "open:file:screen" },
    { id: "o2", text: "Baca catatan aplikasi", flag: "read:note:aplikasi" },
  ],
  evidence: [
    { flag: "open:file:screen", label: "Aplikasi 404 dipakai 3 jam 33 menit" },
    { flag: "read:note:aplikasi", label: "Pemilik tidak pernah melihat aplikasi 404" },
  ],
  replyRounds: [
    {
      id: "l41",
      prompt: "Aplikasi 404 itu apa?",
      requires: ["open:file:screen"],
      options: [
        {
          id: "tersembunyi",
          text: "Aplikasi tersembunyi yang aktif di belakang.",
          response: [{ id: "l41a", from: "them", text: "Dan yang memakainya bukan pemilik ponsel." }],
        },
        {
          id: "salah_baca",
          text: "Mungkin salah baca laporan.",
          response: [{ id: "l41b", from: "them", text: "Baterainya cepat habis. Itu bukan salah baca." }],
        },
      ],
    },
  ],
  solution: { requires: ["open:file:screen", "read:note:aplikasi"] },
  ending: {
    title: "Screen Time",
    body:
      "Laporan besok muncul lebih awal: aplikasi 404 dipakai 3 jam 33 menit. " +
      "Kamu belum membuka ponsel itu.",
  },
  hints: [
    "Bandingkan daftar aplikasi di laporan dengan ikon yang dikenal pemilik.",
    "Baterai cepat habis karena aplikasi tersembunyi.",
  ],
};

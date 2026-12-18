import type { LevelDef } from "../../engine/types";

/*
 * Level 12. A calendar appointment nobody made, backed by an email that
 * warns the owner not to come.
 */
export const tomorrowsAppointment: LevelDef = {
  id: "12",
  number: 12,
  chapter: 1,
  title: "Tomorrow's Appointment",
  hook: "Janji temu besok yang tidak pernah dibuat pemilik ponsel.",
  owner: { name: "Dewi K.", number: "0813 7700 2214" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel keduabelas. Kalendernya mencurigakan.", time: "23:15" },
    {
      id: "s2",
      from: "them",
      text: "Ada janji temu besok jam 03:33 yang tidak pernah dibuat pemiliknya.",
      time: "23:15",
    },
    { id: "s3", from: "them", text: "Periksa email yang tersimpan di file.", time: "23:16" },
  ],
  homeApps: ["calendar", "files", "notes"],
  apps: {
    calendar: [
      {
        id: "c1",
        date: "Besok",
        time: "03:33",
        title: "bertemu Mama di kamar 404",
        body: "Dibuat oleh akun mama404@kos404.local.",
      },
    ],
    files: [
      {
        id: "email",
        name: "email_export.txt",
        kind: "text",
        size: "2 KB",
        body:
          "Dari: mama404@kos404.local\nKe: dewi.k@mail.local\nSubjek: Jangan datang\n\nDewi,\nitu bukan Mama.\nKalau kamu datang jam 03:33, dia akan memakai wajahmu.",
      },
    ],
    notes: [
      {
        id: "janji",
        title: "janji",
        date: "22:40",
        body: "Aku tidak pernah membuat janji ini.\nAku belum pernah ke kamar 404.",
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Buka kalender", flag: "open:calendar" },
    { id: "o2", text: "Baca email yang diekspor", flag: "open:file:email" },
    { id: "o3", text: "Baca catatan 'janji'", flag: "read:note:janji" },
  ],
  evidence: [
    { flag: "open:calendar", label: "Janji 03:33 besok dibuat akun mama404" },
    { flag: "open:file:email", label: "Email: 'itu bukan Mama... dia akan memakai wajahmu'" },
    { flag: "read:note:janji", label: "Pemilik tidak pernah membuat janji itu" },
  ],
  solution: { requires: ["open:calendar", "open:file:email", "read:note:janji"] },
  ending: {
    title: "Janji Besok",
    body:
      "Janji itu terhapus sendiri dari kalender. Lalu dibuat lagi, untuk besok, dengan judul: " +
      "'Kamu yang datang terakhir.'",
  },
  hints: [
    "Nama akun pembuat janji sama dengan pengirim email.",
    "Jam 03:33 muncul lagi.",
  ],
};

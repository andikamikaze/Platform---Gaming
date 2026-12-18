import type { LevelDef } from "../../engine/types";

/*
 * Level 54. Network names, read in connection order, spell an instruction.
 */
export const hiddenNetwork: LevelDef = {
  id: "54",
  number: 54,
  chapter: 3,
  title: "Hidden Network",
  hook: "Nama-nama Wi-Fi membentuk kalimat kalau diurutkan.",
  owner: { name: "Soni A.", number: "0812 2233 4456" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel kelima puluh empat. Nama Wi-Fi-nya aneh.", time: "03:05" },
    { id: "s2", from: "them", text: "Kalau diurutkan berdasarkan waktu koneksi, jadi kalimat.", time: "03:05" },
    { id: "s3", from: "them", text: "Baca catatan pemilik dulu.", time: "03:06" },
  ],
  homeApps: ["files", "notes"],
  apps: {
    files: [
      {
        id: "wifi",
        name: "wifi_tersimpan.txt",
        kind: "system",
        size: "2 KB",
        body:
          "[20:01] WARNET-07\n[21:02] KOS-MELATI\n[03:03] KAMAR\n[03:04] 404\n[03:05] BAWAH\n[03:06] TANGGA",
      },
    ],
    notes: [
      {
        id: "jaringan",
        title: "jaringan",
        date: "kemarin",
        body: "Nama Wi-Fi aneh muncul tengah malam.\nUrutkan sesuai waktu koneksi.\nAku tidak pernah membuat jaringan itu.",
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Buka daftar Wi-Fi tersimpan", flag: "open:file:wifi" },
    { id: "o2", text: "Baca catatan jaringan", flag: "read:note:jaringan" },
  ],
  evidence: [
    { flag: "open:file:wifi", label: "Urutan 03:03-03:06: KAMAR 404 BAWAH TANGGA" },
    { flag: "read:note:jaringan", label: "Pemilik tidak pernah membuat jaringan itu" },
  ],
  solution: { requires: ["open:file:wifi", "read:note:jaringan"] },
  ending: {
    title: "Jaringan Tersembunyi",
    body:
      "Ponselmu terhubung sendiri ke jaringan baru: 'BUKAN_KAMU'. Sinyalnya penuh, " +
      "padahal kamu tidak memasukkan sandi apa pun.",
  },
  hints: [
    "Urutkan nama jaringan berdasarkan jam koneksi.",
    "Empat nama terakhir membentuk satu kalimat.",
  ],
};

import type { LevelDef } from "../../engine/types";

/*
 * Level 32. An invitation arrives from an account that does not match the
 * sender named on it.
 */
export const theInvitation: LevelDef = {
  id: "32",
  number: 32,
  chapter: 2,
  title: "The Invitation",
  hook: "Undangan dengan nama pengirim yang tidak cocok dengan akunnya.",
  owner: { name: "Sekar A.", number: "0812 7788 9900" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel ketiga puluh dua. Ada undangan di email.", time: "22:05" },
    { id: "s2", from: "them", text: "Nama pengirimnya tidak cocok dengan akun yang mengirim.", time: "22:05" },
    { id: "s3", from: "them", text: "Cek kalender dan kontaknya.", time: "22:06" },
  ],
  homeApps: ["email", "calendar", "contacts"],
  apps: {
    email: [
      {
        id: "undangan",
        from: "admin@kos404.local",
        subject: "Undangan malam ini",
        date: "Hari ini 21:30",
        body:
          "Anda diundang ke pertemuan penghuni lantai 4.\nWaktu: 03:33.\nTempat: kamar 404.\nPengirim: Mama.\n\n(Jangan bawa ponsel.)",
      },
    ],
    calendar: [
      {
        id: "c1",
        date: "Hari ini",
        time: "03:33",
        title: "pertemuan penghuni lantai 4",
        body: "Ditambahkan otomatis dari undangan.",
      },
    ],
    contacts: [
      {
        id: "admin",
        name: "Admin Kos",
        number: "0812 4040 4040",
        note: "Bukan Mama. Tidak ada hubungan keluarga.",
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Baca email undangan", flag: "read:email:undangan" },
    { id: "o2", text: "Buka kalender", flag: "open:calendar" },
    { id: "o3", text: "Buka kontak Admin Kos", flag: "read:contact:admin" },
  ],
  evidence: [
    { flag: "read:email:undangan", label: "Undangan menyebut pengirim 'Mama'" },
    { flag: "open:calendar", label: "Acara 03:33 di kamar 404" },
    { flag: "read:contact:admin", label: "Pengirim sebenarnya Admin Kos, bukan Mama" },
  ],
  solution: { requires: ["read:email:undangan", "open:calendar", "read:contact:admin"] },
  ending: {
    title: "Hadir",
    body:
      "Kalender menandai acara itu sebagai 'hadir'. Kamu belum menekan apa pun. " +
      "Lalu undangan kedua masuk: 'Terima kasih sudah datang. Sekarang kamu boleh pulang.'",
  },
  hints: [
    "Nama pengirim di isi email berbeda dengan alamat pengirimnya.",
    "Kontak Admin Kos memakai nomor 404.",
  ],
};

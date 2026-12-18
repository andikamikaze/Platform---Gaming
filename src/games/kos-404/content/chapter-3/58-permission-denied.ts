import type { LevelDef } from "../../engine/types";

/*
 * Level 58. Camera and microphone used at 03:03 by an app the owner never
 * remembers opening.
 */
export const permissionDenied: LevelDef = {
  id: "58",
  number: 58,
  chapter: 3,
  title: "Permission Denied",
  hook: "Kamera dan mikrofon menyala sendiri jam 3.",
  owner: { name: "Tomi A.", number: "0857 1123 8890" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel kelima puluh delapan. Log izin aplikasi.", time: "01:12" },
    { id: "s2", from: "them", text: "Kamera dan mikrofon dipakai jam 3 pagi.", time: "01:12" },
    { id: "s3", from: "them", text: "Cocokkan dengan foto dan rekaman yang dihasilkan.", time: "01:13" },
  ],
  homeApps: ["files", "gallery", "voicemail"],
  apps: {
    files: [
      {
        id: "izin",
        name: "permission_log.txt",
        kind: "system",
        size: "1 KB",
        body:
          "03:03 kamera: aplikasi 404\n03:04 mikrofon: aplikasi 404\n03:33 lokasi: aplikasi 404\n03:34 mikrofon: berhenti",
      },
    ],
    gallery: [
      {
        id: "kamera",
        title: "kamera_0333.jpg",
        date: "03:03",
        art: "corridor",
        caption: "Foto yang dihasilkan kamera saat itu. Koridor lantai 4 dari atas.",
      },
    ],
    voicemail: [
      {
        id: "vm58",
        from: "Kamar 404",
        duration: "0:12",
        lines: ["...aku merekam ini...", "...kamera menyala sendiri...", "...dia melihat ke arahku..."],
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Buka log izin", flag: "open:file:izin" },
    { id: "o2", text: "Lihat foto kamera 03:03", flag: "view:gallery:kamera" },
    { id: "o3", text: "Putar rekaman mikrofon", flag: "hear:voicemail:vm58" },
  ],
  evidence: [
    { flag: "open:file:izin", label: "Aplikasi 404 memakai kamera, mikrofon, dan lokasi" },
    { flag: "view:gallery:kamera", label: "Foto koridor diambil saat ponsel terkunci" },
    { flag: "hear:voicemail:vm58", label: "Rekaman: kamera menyala sendiri" },
  ],
  solution: { requires: ["open:file:izin", "hear:voicemail:vm58"] },
  ending: {
    title: "Izin Diberikan",
    body:
      "Dialog izin muncul di layarmu: 'Aplikasi 404 ingin mengakses kamera.' " +
      "Tombol menolak berwarna abu-abu. Hanya 'Izinkan' yang bisa ditekan.",
  },
  hints: [
    "Log menunjukkan aplikasi yang sama untuk ketiga izin.",
    "Rekaman di voicemail dibuat saat kamera menyala.",
  ],
};

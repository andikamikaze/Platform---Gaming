import type { LevelDef } from "../../engine/types";

/*
 * Level 30. Three CCTV backups disagree about who was in the corridor.
 */
export const cctvBackup: LevelDef = {
  id: "30",
  number: 30,
  chapter: 2,
  title: "CCTV Backup",
  hook: "Tiga rekaman CCTV, satu orang di dua tempat pada waktu yang sama.",
  owner: { name: "Rudi H.", number: "0812 5560 2211" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel ketiga puluh. Tiga backup CCTV.", time: "01:10" },
    { id: "s2", from: "them", text: "Ada orang yang tampak di dua rekaman sekaligus.", time: "01:10" },
    { id: "s3", from: "them", text: "Jam di masing-masing rekaman berbeda.", time: "01:11" },
  ],
  homeApps: ["files", "notes"],
  apps: {
    files: [
      {
        id: "cctv_1",
        name: "cctv_1.txt",
        kind: "text",
        size: "2 KB",
        body: "CCTV koridor, lantai 4\n02:58  orang berjalan ke arah kamar 404\n03:03  pintu 404 terbuka\n03:04  orang keluar, wajah tidak terlihat",
      },
      {
        id: "cctv_2",
        name: "cctv_2.txt",
        kind: "text",
        size: "2 KB",
        body: "CCTV tangga, lantai 1\n03:01  orang turun dari lantai 4\n03:02  keluar gedung\n03:03  pintu masuk terbuka lagi, tidak ada orang",
      },
      {
        id: "cctv_3",
        name: "cctv_3.txt",
        kind: "text",
        size: "2 KB",
        body: "CCTV koridor, lantai 4 (jam terlambat 33 menit)\n02:31  orang berjalan ke arah kamar 404\n02:36  pintu 404 terbuka\n02:37  orang keluar, wajah tidak terlihat",
      },
    ],
    notes: [
      {
        id: "kontradiksi",
        title: "kontradiksi",
        date: "01:20",
        body:
          "cctv_2: orang keluar gedung 03:02\ncctv_1: orang masih di koridor 03:03\ncctv_3: jamnya terlambat 33 menit, jadi 02:36 = 03:09\n\nAda dua orang berbeda?",
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Buka CCTV 1", flag: "open:file:cctv_1" },
    { id: "o2", text: "Buka CCTV 2", flag: "open:file:cctv_2" },
    { id: "o3", text: "Baca catatan kontradiksi", flag: "read:note:kontradiksi" },
  ],
  evidence: [
    { flag: "open:file:cctv_1", label: "Lantai 4: pintu 404 dibuka 03:03" },
    { flag: "open:file:cctv_2", label: "Lantai 1: orang keluar gedung 03:02" },
    { flag: "open:file:cctv_3", label: "CCTV 3 jamnya terlambat 33 menit" },
    { flag: "read:note:kontradiksi", label: "Orang yang sama di dua tempat sekaligus" },
  ],
  solution: { requires: ["open:file:cctv_1", "open:file:cctv_2", "read:note:kontradiksi"] },
  ending: {
    title: "Kamera Keempat",
    body:
      "Ada file CCTV keempat yang belum pernah kamu buka: kamera di dalam kamar 404. " +
      "Rekamannya memperlihatkan kamu sedang menonton rekaman ini.",
  },
  hints: [
    "CCTV 3 jamnya terlambat 33 menit.",
    "Bandingkan jam keluar gedung dengan jam di koridor.",
  ],
};

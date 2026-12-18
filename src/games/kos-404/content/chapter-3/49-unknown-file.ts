import type { LevelDef } from "../../engine/types";

/*
 * Level 49. A nameless system file whose size matches a note.
 */
export const unknownFile: LevelDef = {
  id: "49",
  number: 49,
  chapter: 3,
  title: "Unknown File",
  hook: "File tanpa nama di folder sistem.",
  owner: { name: "Sinta W.", number: "0856 3321 0088" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel keempat puluh sembilan. Ada file tanpa nama.", time: "02:35" },
    { id: "s2", from: "them", text: "Ukurannya 404 byte.", time: "02:35" },
    { id: "s3", from: "them", text: "Cocokkan isinya dengan catatan pemilik.", time: "02:36" },
  ],
  homeApps: ["files", "notes"],
  apps: {
    files: [
      {
        id: "tanpa_nama",
        name: "[tanpa nama]",
        kind: "system",
        size: "404 B",
        body: "SIMBOL:\nA B C\nB C A\nC A B\n\nA = 1\nB = 2\nC = 3",
      },
    ],
    notes: [
      {
        id: "ukuran",
        title: "ukuran",
        date: "kemarin",
        body: "File tanpa nama: 404 byte.\nIsinya simbol. Aku pernah lihat simbol ini di pintu kamar 404.",
      },
      {
        id: "simbol",
        title: "simbol",
        date: "kemarin",
        body: "A = 1\nB = 2\nC = 3\n\nKalau dibaca baris: 123 231 312.\nItu bukan angka. Itu urutan lantai.",
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Buka file tanpa nama", flag: "open:file:tanpa_nama" },
    { id: "o2", text: "Baca catatan ukuran", flag: "read:note:ukuran" },
    { id: "o3", text: "Baca catatan simbol", flag: "read:note:simbol" },
  ],
  evidence: [
    { flag: "open:file:tanpa_nama", label: "Matriks simbol A/B/C dengan ukuran 404 byte" },
    { flag: "read:note:ukuran", label: "Simbol itu ada di pintu kamar 404" },
    { flag: "read:note:simbol", label: "A=1 B=2 C=3, dibaca sebagai urutan lantai" },
  ],
  solution: { requires: ["open:file:tanpa_nama", "read:note:ukuran", "read:note:simbol"] },
  ending: {
    title: "Nama File",
    body:
      "File itu berganti nama sendiri: 'lantai_4_kamar_404.dat'. Ukurannya sekarang 4040 byte.",
  },
  hints: [
    "Ukuran file sama dengan nomor kamar.",
    "Simbol A/B/C punya arti angka di catatan kedua.",
  ],
};

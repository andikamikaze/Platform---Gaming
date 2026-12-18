import type { LevelDef } from "../../engine/types";

/*
 * Level 92. Ninety case folders and one without an owner.
 */
export const levelFolders: LevelDef = {
  id: "92",
  number: 92,
  chapter: 5,
  title: "Level 001-090",
  hook: "Sembilan puluh folder kasus, satu folder tanpa pemilik.",
  owner: { name: "Arsip: Folder", number: "---" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel kesembilan puluh dua. File manager penuh folder.", time: "00:00" },
    { id: "s2", from: "them", text: "Satu folder per kasus sebelumnya.", time: "00:00" },
    { id: "s3", from: "them", text: "Ada satu folder yang tidak punya pemilik.", time: "00:01" },
  ],
  homeApps: ["files"],
  apps: {
    files: [
      {
        id: "folder_list",
        name: "folder_001-090.txt",
        kind: "system",
        size: "9 KB",
        body:
          "Folder 001 - 090: satu folder per kasus.\nFolder 000: tidak ada pemilik.\nIsi folder 000: percakapan yang belum pernah terjadi.",
      },
      {
        id: "folder_000",
        name: "folder_000.txt",
        kind: "system",
        size: "404 B",
        body: "belum terjadi\n03:33\n404\n\n(sisa isi tidak dapat dibuka)",
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Buka daftar folder", flag: "open:file:folder_list" },
    { id: "o2", text: "Buka folder 000", flag: "open:file:folder_000" },
  ],
  evidence: [
    { flag: "open:file:folder_list", label: "90 folder kasus, folder 000 tanpa pemilik" },
    { flag: "open:file:folder_000", label: "Folder 000: percakapan yang belum pernah terjadi" },
  ],
  solution: { requires: ["open:file:folder_list", "open:file:folder_000"] },
  ending: {
    title: "Folder 091",
    body:
      "Folder baru muncul: 091. Isinya kosong, kecuali satu nama file: namamu.txt.",
  },
  hints: [
    "Buka kedua file: daftar folder dan isi folder 000.",
    "Folder tanpa pemilik berisi percakapan yang belum terjadi.",
  ],
};

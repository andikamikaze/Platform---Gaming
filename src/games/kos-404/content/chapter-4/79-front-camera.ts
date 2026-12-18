import type { LevelDef } from "../../engine/types";

/*
 * Level 79. Empty-room selfies; the reflection in the glasses shows the
 * photographer.
 */
export const frontCamera: LevelDef = {
  id: "79",
  number: 79,
  chapter: 4,
  title: "Front Camera",
  hook: "Selfie di ruangan kosong, dengan bayangan di kacamata.",
  owner: { name: "Oka D.", number: "0812 1177 2233" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel ketujuh puluh sembilan. Semua selfie-nya aneh.", time: "00:15" },
    { id: "s2", from: "them", text: "Ruangan kosong, tapi kameranya memotret dari depan." },
    { id: "s3", from: "them", text: "Lihat pantulan di kacamata.", time: "00:16" },
  ],
  homeApps: ["gallery", "notes"],
  apps: {
    gallery: [
      {
        id: "selfie",
        title: "selfie.jpg",
        date: "03:33",
        art: "selfie",
        caption: "Selfie. Ruangan kosong.",
        hotspots: [
          {
            id: "kacamata",
            x: 30,
            y: 34,
            w: 20,
            h: 10,
            label: "Kacamata",
            caption: "Di kacamata, ada bayangan orang memegang kamera.",
          },
        ],
      },
    ],
    notes: [
      {
        id: "selfie",
        title: "selfie",
        date: "kemarin",
        body: "Semua selfie diambil saat ruangan kosong.\nTapi ada pantulan.\nAku tidak memakai kacamata.",
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Lihat selfie", flag: "view:gallery:selfie" },
    { id: "o2", text: "Periksa kacamata", flag: "hotspot:kacamata" },
    { id: "o3", text: "Baca catatan selfie", flag: "read:note:selfie" },
  ],
  evidence: [
    { flag: "view:gallery:selfie", label: "Selfie di ruangan kosong" },
    { flag: "hotspot:kacamata", label: "Bayangan orang memegang kamera di kacamata" },
    { flag: "read:note:selfie", label: "Pemilik tidak memakai kacamata" },
  ],
  solution: { requires: ["hotspot:kacamata", "read:note:selfie"] },
  ending: {
    title: "Kamera Depan",
    body:
      "Kamera depan menyala sendiri. Di layar: kamu, memegang ponsel, memakai kacamata yang tidak kamu punya.",
  },
  hints: [
    "Ketuk area kacamata pada selfie.",
    "Catatan pemilik menyebut dia tidak memakai kacamata.",
  ],
};

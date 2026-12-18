import type { LevelDef } from "../../engine/types";

/*
 * Level 70. Emergency contacts disagree about the owner's family.
 */
export const emergencyContacts: LevelDef = {
  id: "70",
  number: 70,
  chapter: 4,
  title: "Emergency Contacts",
  hook: "Kontak darurat saling menyangkal satu sama lain.",
  owner: { name: "Galang P.", number: "0812 1122 3344" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    { id: "s1", from: "them", text: "Ponsel ketujuh puluh. Kontak daruratnya bertentangan.", time: "01:05" },
    { id: "s2", from: "them", text: "Mama bilang anak tunggal. Saudara bilang ada kakak.", time: "01:05" },
    { id: "s3", from: "them", text: "Cari mana yang paling konsisten.", time: "01:06" },
  ],
  homeApps: ["contacts", "chat", "notes"],
  apps: {
    contacts: [
      { id: "mama", name: "Mama", number: "0812 9988 0011", note: "Kontak darurat 1. Bilang anaknya tunggal." },
      { id: "saudara", name: "Saudara", number: "0812 9988 0022", note: "Kontak darurat 2. Bilang ada kakak." },
      { id: "ayah", name: "Ayah", number: "0812 9988 0033", note: "Kontak darurat 3. Tidak menjawab." },
    ],
    notes: [
      {
        id: "hubungan",
        title: "hubungan",
        date: "kemarin",
        body: "Mama bilang aku anak tunggal.\nSaudara bilang ada kakak.\nAyah tidak pernah menjawab.\nAku tidak punya kakak.",
      },
    ],
    chat: [
      {
        id: "saudara",
        name: "Saudara",
        contactId: "saudara",
        day: "Hari ini",
        messages: [
          { id: "s1", from: "them", text: "Kakakmu menanyakanmu.", time: "00:50" },
          { id: "s2", from: "me", text: "Aku tidak punya kakak.", time: "00:52" },
          { id: "s3", from: "them", text: "Mungkin dia yang memakai namamu.", time: "00:53" },
        ],
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Buka kontak Mama", flag: "read:contact:mama" },
    { id: "o2", text: "Buka kontak Saudara", flag: "read:contact:saudara" },
    { id: "o3", text: "Baca chat Saudara", flag: "read:chat:saudara" },
  ],
  evidence: [
    { flag: "read:contact:mama", label: "Mama: anak tunggal" },
    { flag: "read:contact:saudara", label: "Saudara: ada kakak" },
    { flag: "read:chat:saudara", label: "'Mungkin dia yang memakai namamu.'" },
  ],
  solution: { requires: ["read:contact:mama", "read:contact:saudara", "read:chat:saudara"] },
  ending: {
    title: "Kontak Darurat",
    body:
      "Ponsel menampilkan kontak darurat baru: 'Kamu', dengan nomor pemain sendiri. " +
      "Status: aktif menelepon.",
  },
  hints: [
    "Bandingkan keterangan di tiap kontak darurat.",
    "Chat saudara menjelaskan kemungkinan lainnya.",
  ],
};

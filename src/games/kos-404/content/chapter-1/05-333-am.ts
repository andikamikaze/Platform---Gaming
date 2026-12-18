import type { LevelDef } from "../../engine/types";

/*
 * Level 5. Teaches: a short code derived from context (alarm + calendar)
 * unlocks a voicemail. Closing the slice: the stranger hears his own name.
 */
export const threeThirtyThree: LevelDef = {
  id: "05",
  number: 5,
  chapter: 1,
  title: "3:33 AM",
  hook: "Ponsel kelima. Jam terkunci di 03:33 dan voicemail yang minta kode.",
  owner: { name: "Ari P.", number: "0877 9012 3344" },
  stranger: { name: "Nomor Tak Dikenal", number: "+62 813 9920 1188" },
  intro: [
    {
      id: "s1",
      from: "them",
      text: "Ponsel kelima. Layarnya terkunci di jam 03:33 dan tidak mau berubah.",
      time: "02:31",
    },
    {
      id: "s2",
      from: "them",
      text: "Ada voicemail yang minta kode. Aku tidak tahu kodenya.",
      time: "02:31",
    },
    { id: "s3", from: "them", text: "Tolong.", time: "02:32" },
  ],
  homeApps: ["alarm", "calendar", "voicemail", "chat"],
  apps: {
    contacts: [
      { id: "dita", name: "Dita", number: "0812 7788 1122", note: "Teman kerja Ari." },
    ],
    chat: [
      {
        id: "dita",
        name: "Dita",
        contactId: "dita",
        day: "Hari ini",
        messages: [
          { id: "d1", from: "me", text: "Dita, aku dengar suara orang di kamar mandi.", time: "03:30" },
          { id: "d2", from: "them", text: "Ari, kamu di kamar 404 lagi?", time: "03:31" },
          { id: "d3", from: "me", text: "Aku tidak pernah ke sana.", time: "03:32" },
          {
            id: "d4",
            from: "them",
            text: "Lalu kenapa rekaman voicemailmu dikirim dari nomor kamar 404?",
            time: "03:33",
          },
        ],
      },
    ],
    alarm: [
      { id: "a1", time: "03:33", label: "jangan tidur", enabled: true },
      { id: "a2", time: "06:00", label: "subuh", enabled: false },
    ],
    calendar: [
      {
        id: "cal1",
        date: "Hari ini",
        time: "03:33",
        title: "kontrol kamar 404",
        body: "Kode voicemail sama dengan jam alarm.",
      },
      {
        id: "cal2",
        date: "Besok",
        time: "03:33",
        title: "kontrol kamar 404",
        body: "Jangan kirim rekaman ke luar.",
      },
    ],
    voicemail: [
      {
        id: "vm1",
        from: "Kamar 404",
        duration: "0:33",
        code: { value: "0333", hint: "Jam yang sama setiap malam. Ada di alarm dan kalender." },
        lines: [
          "...ini aku, di kamar 404.",
          "kalau kamu dengar ini, jangan matikan lampu.",
          "dia suka kalau lampunya mati.",
          "eh... kamu masih di sana?",
          "namamu... kamu yang baca pesan ini, kan?",
        ],
      },
    ],
  },
  objectives: [
    { id: "o1", text: "Buka alarm", flag: "open:alarm" },
    { id: "o2", text: "Buka kalender", flag: "open:calendar" },
    { id: "o3", text: "Buka voicemail terkunci", flag: "unlock:voicemail:vm1" },
    { id: "o4", text: "Putar voicemail", flag: "hear:voicemail:vm1" },
  ],
  evidence: [
    { flag: "open:alarm", label: "Alarm 03:33 aktif, berlabel 'jangan tidur'" },
    { flag: "open:calendar", label: "Kalender: 'Kode voicemail sama dengan jam alarm.'" },
    { flag: "unlock:voicemail:vm1", label: "Voicemail Kamar 404 berhasil dibuka" },
    { flag: "hear:voicemail:vm1", label: "Rekaman menyebut nama pendengarnya" },
  ],
  replyRounds: [
    {
      id: "l5",
      prompt: "Suara di rekaman itu...",
      requires: ["hear:voicemail:vm1"],
      options: [
        {
          id: "namaku",
          text: "Menyebut namaku.",
          response: [{ id: "l5a", from: "them", text: "...Bagaimana dia tahu namaku?" }],
        },
        {
          id: "namamu",
          text: "Menyebut namamu.",
          response: [
            {
              id: "l5b",
              from: "them",
              text: "Namaku? Aku tidak pernah mengirim namaku ke ponsel ini.",
            },
          ],
        },
        {
          id: "statis",
          text: "Tidak jelas. Banyak statis.",
          response: [
            {
              id: "l5c",
              from: "them",
              text: "Aku dengar jelas. Mungkin kamu tidak mengenali suaramu sendiri.",
            },
          ],
        },
      ],
    },
  ],
  solution: { requires: ["unlock:voicemail:vm1", "hear:voicemail:vm1"] },
  ending: {
    title: "3:33",
    body:
      "Kamu mengunci ponsel. Jam di layar tetap 03:33. Lalu satu notifikasi masuk: " +
      "'Terima kasih sudah mendengarkan. Sekarang giliranmu.' " +
      "Voicemail baru muncul di daftar. Pengirimnya: nomormu sendiri.",
  },
  hints: [
    "Kode voicemail ada di dua aplikasi sekaligus: alarm dan kalender.",
    "Jam 03:33 berarti kode 0333.",
  ],
};

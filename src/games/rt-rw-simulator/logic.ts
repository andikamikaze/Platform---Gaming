/*
 * RT/RW Simulator prototype rules (pure, no Phaser/DOM): a fictional RW
 * week of citizen messages. Some messages must be resolved in the field
 * (walk the top-down RW map to the highlighted home) before a reply can
 * be sent. Meters follow the PRD: trust, harmony, security, cash.
 */

export interface RwMeters {
  trust: number;
  harmony: number;
  security: number;
  cash: number;
}

export interface RwOption {
  id: string;
  label: string;
  reply: string;
  dTrust: number;
  dHarmony: number;
  dSecurity: number;
  dCash: number;
}

export interface RwMessage {
  id: string;
  from: string;
  text: string;
  fieldRequired: boolean;
  /** Tile the player must visit first when fieldRequired is true. */
  fieldTile?: { x: number; y: number };
  options: readonly RwOption[];
}

export type Direction = "up" | "down" | "left" | "right";

export const MAP_W = 15;
export const MAP_H = 8;

export const START_TILE = { x: 7, y: 4 } as const;

export const MESSAGES: readonly RwMessage[] = [
  {
    id: "dues",
    from: "Bu Sari — Blok B",
    text: "Pak RT, iuran bulan ini saya terlambat ya, suami baru saja ganti kerja. Maaf ya, Pak.",
    fieldRequired: false,
    options: [
      { id: "gentle", label: "Ingatkan baik-baik", reply: "Terima kasih, Bu. Dicatat dulu, minggu depan tidak apa-apa.", dTrust: 8, dHarmony: 6, dSecurity: 0, dCash: 150 },
      { id: "firm", label: "Tegaskan deadline", reply: "Baik, Pak. Saya usahakan minggu ini.", dTrust: -4, dHarmony: -2, dSecurity: 0, dCash: 150 },
      { id: "waive", label: "Beri keringanan", reply: "Alhamdulillah, terima kasih Pak RT.", dTrust: 12, dHarmony: 8, dSecurity: 0, dCash: 0 },
    ],
  },
  {
    id: "parking",
    from: "Pak Dedi — Blok A",
    text: "Parkir mobil tetangga menutup gang sejak kemarin sore. Tolong mediasi, Pak.",
    fieldRequired: true,
    fieldTile: { x: 2, y: 2 },
    options: [
      { id: "mediate", label: "Mediasi di tempat", reply: "Sudah damai, mobilnya dipindah ke halaman sendiri.", dTrust: 10, dHarmony: 12, dSecurity: 4, dCash: 0 },
      { id: "letter", label: "Kirim surat teguran", reply: "Surat diterima. Warganya kecewa tapi gang kembali lancar.", dTrust: -2, dHarmony: -6, dSecurity: 6, dCash: 0 },
      { id: "ignore", label: "Tunda dulu", reply: "Gang masih macet. Warga mulai kesal.", dTrust: -10, dHarmony: -10, dSecurity: -4, dCash: 0 },
    ],
  },
  {
    id: "hoax",
    from: "Grup WA Warga",
    text: "Ada pesan berantai: 'air PAM akan mati total sebulan'. Banyak warga panik.",
    fieldRequired: false,
    options: [
      { id: "clarify", label: "Klarifikasi dari PDAM", reply: "Sudah dikonfirmasi: hanya perbaikan 2 jam hari Minggu.", dTrust: 12, dHarmony: 8, dSecurity: 2, dCash: 0 },
      { id: "joke", label: "Balas dengan humor", reply: "Grup tertawa, tapi sebagian tetap cemas.", dTrust: 2, dHarmony: 4, dSecurity: -2, dCash: 0 },
      { id: "forward", label: "Ikut teruskan pesan", reply: "Kepanikan menyebar. Warga menimbun air.", dTrust: -12, dHarmony: -8, dSecurity: -6, dCash: 0 },
    ],
  },
  {
    id: "streetlight",
    from: "Ibu Mina — Blok C",
    text: "Lampu gang mati tiga malam. Ibu-ibu takut pulang malam, Pak.",
    fieldRequired: true,
    fieldTile: { x: 12, y: 1 },
    options: [
      { id: "repair", label: "Perbaiki malam ini", reply: "Lampu menyala lagi. Gang terasa aman.", dTrust: 10, dHarmony: 4, dSecurity: 14, dCash: -75 },
      { id: "ronda", label: "Aktifkan ronda ekstra", reply: "Ronda jalan. Warga bergantian jaga sampai lampu diperbaiki.", dTrust: 6, dHarmony: 8, dSecurity: 8, dCash: 0 },
      { id: "wait", label: "Tunggu jadwal resmi", reply: "Tiga malam lagi gelap. Ketakutan warga bertambah.", dTrust: -8, dHarmony: -4, dSecurity: -10, dCash: 0 },
    ],
  },
  {
    id: "cat",
    from: "Pak Haji Umar",
    text: "Kucing tetangga buang kotoran di teras saya terus. Tolong nasihati pemiliknya, Pak RT.",
    fieldRequired: false,
    options: [
      { id: "visit", label: "Datangi bermuka manis", reply: "Pemiliknya minta maaf dan kucingnya dikandangkan sore hari.", dTrust: 8, dHarmony: 10, dSecurity: 0, dCash: 0 },
      { id: "announce", label: "Umumkan di grup", reply: "Pemilik tersinggung. Grup jadi panas sebentar.", dTrust: -4, dHarmony: -10, dSecurity: 0, dCash: 0 },
    ],
  },
  {
    id: "event",
    from: "Karang Taruna",
    text: "Usul lomba 17 Agustus minggu depan: balap karung, tarik tambang, dan lomba masak antar-blok.",
    fieldRequired: false,
    options: [
      { id: "approve", label: "Setujui + bantu kas", reply: "Lomba disetujui! Warga antusias gotong royong.", dTrust: 10, dHarmony: 12, dSecurity: 2, dCash: -200 },
      { id: "small", label: "Setujui skala kecil", reply: "Lomba jalan sederhana, tetap meriah.", dTrust: 4, dHarmony: 6, dSecurity: 0, dCash: -50 },
      { id: "decline", label: "Tunda tahun ini", reply: "Karang taruna kecewa. Grup kembali sepi.", dTrust: -8, dHarmony: -6, dSecurity: 0, dCash: 0 },
    ],
  },
  {
    id: "drain",
    from: "Bu RT Blok D",
    text: "Selokan mampet sejak hujan kemarin. Air masuk ke teras tiga rumah, Pak.",
    fieldRequired: true,
    fieldTile: { x: 11, y: 6 },
    options: [
      { id: "gogoro", label: "Kerja bakti hari ini", reply: "Gotong royong membersihkan selokan. Air surut, warga kompak.", dTrust: 10, dHarmony: 12, dSecurity: 6, dCash: -100 },
      { id: "hire", label: "Panggil tukang", reply: "Selokan lancar, tapi kas berkurang.", dTrust: 4, dHarmony: 2, dSecurity: 4, dCash: -250 },
      { id: "wait2", label: "Tunggu kering sendiri", reply: "Bau tak sedap. Warga mengeluh di grup.", dTrust: -10, dHarmony: -8, dSecurity: -4, dCash: 0 },
    ],
  },
  {
    id: "sktm",
    from: "Pak Rudi — Blok E",
    text: "Saya butuh surat pengantar tidak mampu untuk berobat anak. Bisakah dibantu hari ini, Pak?",
    fieldRequired: false,
    options: [
      { id: "help", label: "Terbitkan hari ini", reply: "Surat selesai. Anak Pak Rudi bisa berobat.", dTrust: 14, dHarmony: 10, dSecurity: 0, dCash: 0 },
      { id: "verify", label: "Verifikasi dulu ke rumah", reply: "Data cocok, surat diterbitkan sore hari.", dTrust: 8, dHarmony: 4, dSecurity: 2, dCash: 0 },
      { id: "delay", label: "Minggu depan saja", reply: "Pengobatan tertunda. Keluarga kecewa.", dTrust: -12, dHarmony: -6, dSecurity: 0, dCash: 0 },
    ],
  },
  {
    id: "noise",
    from: "Ibu Lilis — Blok B",
    text: "Musik tetangga keras sampai tengah malam lagi. Anak saya ujian besok.",
    fieldRequired: true,
    fieldTile: { x: 5, y: 1 },
    options: [
      { id: "visit", label: "Kunjungi & mediasi", reply: "Musik dikecilkan. Anak Ibu Lilis bisa belajar tenang.", dTrust: 10, dHarmony: 12, dSecurity: 2, dCash: 0 },
      { id: "announce2", label: "Umumkan aturan di grup", reply: "Musik berhenti, tapi yang ditegur tersinggung.", dTrust: -2, dHarmony: -6, dSecurity: 4, dCash: 0 },
      { id: "ignore2", label: "Biarkan saja", reply: "Semalaman ribut. Ibu Lilis marah di grup.", dTrust: -12, dHarmony: -10, dSecurity: -2, dCash: 0 },
    ],
  },
  {
    id: "dues2",
    from: "Bendahara RW",
    text: "Kas minggu ini tipis. Usul iuran keamanan dinaikkan Rp5.000 per KK?",
    fieldRequired: false,
    options: [
      { id: "raise", label: "Setujui kenaikan", reply: "Kas sehat kembali. Sebagian warga keberatan pelan-pelan.", dTrust: -4, dHarmony: -2, dSecurity: 8, dCash: 300 },
      { id: "voluntary", label: "Sukarela dulu", reply: "Yang mampu menambah. Kas cukup, tidak ada yang merasa ditekan.", dTrust: 8, dHarmony: 6, dSecurity: 3, dCash: 100 },
      { id: "reject", label: "Tolak kenaikan", reply: "Kas tetap tipis. Lampu gang berikutnya tertunda.", dTrust: 2, dHarmony: 0, dSecurity: -6, dCash: 0 },
    ],
  },
  {
    id: "ronda",
    from: "Koordinator Ronda",
    text: "Jadwal ronda minggu ini bolong di malam Kamis. Ada yang mau ganti?",
    fieldRequired: false,
    options: [
      { id: "self", label: "Saya ganti malam ini", reply: "Pak RT turun langsung. Warga terharu dan ikut membantu.", dTrust: 14, dHarmony: 10, dSecurity: 10, dCash: 0 },
      { id: "assign", label: "Tunjuk bergiliran", reply: "Jadwal teratur lagi, walau ada yang mengeluh pelan.", dTrust: 4, dHarmony: 0, dSecurity: 8, dCash: 0 },
      { id: "skip", label: "Lewati minggu ini", reply: "Malam Kamis kosong. Pagi harinya ada motor hilang.", dTrust: -12, dHarmony: -6, dSecurity: -16, dCash: 0 },
    ],
  },
  {
    id: "aid",
    from: "Kelurahan (fiktif)",
    text: "Ada bantuan sembako untuk 10 KK prioritas. Tolong data nama minggu ini, Pak.",
    fieldRequired: true,
    fieldTile: { x: 7, y: 4 },
    options: [
      { id: "data", label: "Data langsung ke balai", reply: "Data terkirim. Warga prioritas terdata dengan benar.", dTrust: 12, dHarmony: 10, dSecurity: 0, dCash: 0 },
      { id: "delegate", label: "Delegasi ke sekretaris", reply: "Data terkirim sore hari oleh sekretaris.", dTrust: 6, dHarmony: 4, dSecurity: 0, dCash: 0 },
    ],
  },
  {
    id: "anniversary",
    from: "Warga Blok A–E",
    text: "Grup ramai usul syukuran jalan sehat bulan depan. Pak RT jadi ketua panitia?",
    fieldRequired: false,
    options: [
      { id: "chair", label: "Saya ketuai panitianya", reply: "Jalan sehat disetujui dan warga mulai daftar.", dTrust: 12, dHarmony: 14, dSecurity: 0, dCash: -150 },
      { id: "support", label: "Dukung, ketua bergiliran", reply: "Panitia terbentuk tanpa beban di satu orang.", dTrust: 8, dHarmony: 10, dSecurity: 0, dCash: -50 },
      { id: "decline2", label: "Belum tahun ini", reply: "Usul ditunda. Grup kembali sepi beberapa hari.", dTrust: -6, dHarmony: -4, dSecurity: 0, dCash: 0 },
    ],
  },
];

export function freshMeters(): RwMeters {
  return { trust: 60, harmony: 60, security: 55, cash: 500 };
}

export function clampMeter(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function applyOption(meters: RwMeters, option: RwOption): RwMeters {
  return {
    trust: clampMeter(meters.trust + option.dTrust),
    harmony: clampMeter(meters.harmony + option.dHarmony),
    security: clampMeter(meters.security + option.dSecurity),
    cash: Math.max(0, meters.cash + option.dCash),
  };
}

export function moveTile(
  pos: { x: number; y: number },
  dir: Direction,
): { x: number; y: number } {
  const next = { ...pos };
  if (dir === "up") next.y -= 1;
  if (dir === "down") next.y += 1;
  if (dir === "left") next.x -= 1;
  if (dir === "right") next.x += 1;
  next.x = Math.max(0, Math.min(MAP_W - 1, next.x));
  next.y = Math.max(0, Math.min(MAP_H - 1, next.y));
  return next;
}

export function lifeScore(meters: RwMeters): number {
  return Math.round((meters.trust + meters.harmony + meters.security) / 3);
}

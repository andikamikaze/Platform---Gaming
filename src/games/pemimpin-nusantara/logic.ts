/*
 * Pemimpin Nusantara - pure rules, content and level builder, ported from
 * Gaming/pemimpin-nusantara.js. No Phaser, no DOM: the scene, the campaign and
 * the tests all share these definitions.
 *
 * The legacy game is a turn-based leadership simulation: five indicators
 * (Kepercayaan, Kas, Stabilitas, Kesejahteraan, Integritas), seven career tiers
 * from Ketua RT to Presiden, three region types, event decks per tier, citizen
 * reports, superior instructions, a staff team, campaign promises and a
 * musrenbang budget.
 */

export const ST = [
  { n: "Kepercayaan", short: "Per" },
  { n: "Kas", short: "Kas" },
  { n: "Stabilitas", short: "Stb" },
  { n: "Kesejahteraan", short: "Ksj" },
  { n: "Integritas", short: "Itg" },
] as const;

export const START = [50, 50, 50, 50, 70] as const;

export const TIERS = [
  "Ketua RT",
  "Ketua RW",
  "Lurah / Kades",
  "Camat",
  "Wali Kota / Bupati",
  "Gubernur",
  "Presiden",
] as const;

export interface TierConfig {
  f: "A" | "B" | "C";
  term: number;
  staff: number;
  naik: string;
  syarat: string;
}

/** Fase A = tokoh masyarakat, B = birokrasi wilayah, C = pemimpin politik. */
export const TIER_CFG: readonly TierConfig[] = [
  { f: "A", term: 36, staff: 0, naik: "Musyawarah Warga RW", syarat: "1 periode · Per ≥ 65 · Kas surplus · dukungan 2 RT" },
  { f: "A", term: 36, staff: 0, naik: "Musyawarah RW", syarat: "1 krisis tertangani · Integritas >60 · jaringan RT" },
  { f: "B", term: 36, staff: 1, naik: "Pilkades / Penunjukan", syarat: "Integritas >60 · jaringan birokrasi" },
  { f: "B", term: 36, staff: 1, naik: "Promosi Kepala Daerah", syarat: "Ksj ≥ 70 · program unggulan · audit bersih" },
  { f: "C", term: 24, staff: 2, naik: "Pilkada", syarat: "Modal politik · koalisi ≥ 20% DPRD atau independen" },
  { f: "C", term: 24, staff: 3, naik: "Pilgub", syarat: "1 periode sukses · Ekonomi & Stb >70 · media provinsi" },
  { f: "C", term: 24, staff: 4, naik: "Pilpres", syarat: "Tokoh nasional · 2 prestasi ikonik · koalisi · Cawapres" },
];

export interface Region {
  name: string;
  drift: readonly number[];
}

export const REG: readonly Region[] = [
  { name: "Kota Metropolitan", drift: [3, 2, 4, 2, 0] },
  { name: "Kabupaten Agraris", drift: [2, 2, 3, 4, 0] },
  { name: "Wilayah Pesisir", drift: [3, 3, 2, 2, 0] },
];

export interface StaffTemplate {
  ty: string;
  d: readonly number[];
  info: string;
}

/** Tipe bawahan: efek pasif per giliran [Per, Kas, Stb, Ksj, Itg]. */
export const STAFF: readonly StaffTemplate[] = [
  { ty: "Teknokrat", d: [-1, 0, 0, 2, 0], info: "Efektif infra, kaku, sering memicu protes" },
  { ty: "Penjilat", d: [0, 0, 2, 0, 0], info: "Loyal 100%, kompetensi rendah, rawan korupsi" },
  { ty: "Populis", d: [2, -1, 0, 0, 0], info: "Jago meredam demo, lemah merencanakan anggaran" },
];

export const POS = ["Sekretaris", "Kepala Dinas", "Keuangan", "Hukum", "Kominfo"] as const;
export const NAMES = ["Budi", "Sari", "Agus", "Dewi", "Rudi", "Wulan", "Joko", "Rina", "Tono", "Yanti"] as const;
export const SECT = ["Infrastruktur", "Bansos", "Keamanan", "Gaji pegawai"] as const;

export interface JanjiDef {
  l: string;
  i: number;
  bold: boolean;
  g: number;
  b: number;
}

export const JANJI: readonly JanjiDef[] = [
  { l: "Sekolah dan kesehatan gratis", i: 3, bold: false, g: 16, b: 10 },
  { l: "Jalan mulus 100%", i: 3, bold: true, g: 26, b: 14 },
  { l: "Pemerintahan bersih", i: 4, bold: false, g: 16, b: 10 },
  { l: "Kas daerah surplus", i: 1, bold: false, g: 16, b: 10 },
  { l: "Daerah aman dan tertib", i: 2, bold: true, g: 26, b: 14 },
  { l: "Rakyat percaya penuh", i: 0, bold: true, g: 26, b: 14 },
  { l: "Bansos tepat sasaran", i: 3, bold: false, g: 16, b: 10 },
  { l: "Layanan publik cepat", i: 0, bold: false, g: 16, b: 10 },
  { l: "Investasi masuk, warga sejahtera", i: 1, bold: true, g: 26, b: 14 },
  { l: "Beban pungli ditekan", i: 4, bold: true, g: 26, b: 14 },
];

const SHADY = /komisi|Hambat|Tutup mata|Percepat izin|Menangkan perusahaan|Setuju cepat|bagian untuk kas|Salurkan lewat ormas|Titip ke lurah|Buang ke lahan|Kerahkan aparat|Ambil proyek strategis/;
const CLEAN = /laporkan|Buka semua|terbuka|Verifikasi|Audit|Digitalisasi|Papan APBDes|Mediasi|Musyawarah|Transparan/;

/* ------------------------------- content bank ------------------------------ */

export interface GameOption {
  l: string;
  e: readonly number[];
}

export interface GameEvent {
  h: string;
  o: readonly GameOption[];
}

const O = (l: string, ...e: number[]): GameOption => ({ l, e });
const E = (h: string, ...o: GameOption[]): GameEvent => ({ h, o });

/** Bank kejadian per jabatan (RT .. Presiden). */
export const TIER_EV: readonly (readonly GameEvent[])[] = [
  [
    E("Got mampet, air masuk rumah warga tiap hujan.",
      O("Kerja bakti massal", 6, -2, 2, 8), O("Sewa jasa sedot got", 2, -12, 0, 10), O("Tunggu kelurahan", -8, 0, -3, -4)),
    E("Tetangga parkir di gang sempit, ambulans tak bisa lewat.",
      O("Tegur & atur zona parkir", 4, 0, 8, 2), O("Portal parkir berbayar", -4, 8, 3, 0), O("Abaikan", -6, 0, -8, 0)),
    E("Iuran sampah banyak yang menunggak.",
      O("Datangi satu per satu", 5, 8, 0, -1), O("Denda keterlambatan", -8, 10, -2, 0), O("Talangi dari kas RT", 8, -12, 0, 3)),
    E("Warga cemburu soal pembagian bansos.",
      O("Musyawarah terbuka", 8, 0, 5, 0), O("Bagi rata semua", 3, -10, 2, 4), O("Serahkan ke data pusat", -6, 2, -4, 0)),
    E("Hajatan blok B pakai sound horeg sampai tengah malam.",
      O("Mediasi jadwal & volume", 5, 0, 6, 1), O("Larang keras hajatan", -6, 0, 4, -2), O("Biarkan saja", -3, 0, -7, 0)),
    E("Ayam tetangga buang kotoran, sampah plastik dibakar tiap sore.",
      O("Kampanye lingkungan bersama", 5, -3, 5, 5), O("Tegur keras pemilik", -2, 0, 3, 0), O("Tunggu instruksi kelurahan", -5, 0, -4, -2)),
  ],
  [
    E("Sengketa batas lahan antar-RT memanas.",
      O("Mediasi dengan peta resmi", 7, -2, 6, 1), O("Libatkan kelurahan", 1, -4, 3, 0), O("Biarkan mereka urus sendiri", -7, 0, -9, 0)),
    E("Ronda sepi peminat, motor mulai hilang.",
      O("Honor kecil petugas ronda", 4, -8, 8, 0), O("Patungan CCTV", 3, -6, 6, 2), O("Wajib ronda bergilir", -5, 0, 5, 0)),
    E("Panitia 17-an minta dana besar.",
      O("Setujui penuh", 8, -12, 2, 3), O("Potong separuh, cari sponsor", 3, -4, 1, 3), O("Tolak", -9, 4, -2, -2)),
    E("Karang taruna dan warga senior berseteru.",
      O("Forum bersama", 6, -2, 7, 1), O("Dukung karang taruna", 3, -3, -5, 2), O("Dukung warga senior", -2, 0, 3, -2)),
    E("Dua RT berebut jatah air bersih saat musim kering.",
      O("Jadwal bergilir transparan", 6, -2, 7, 2), O("Beli tangki air bersama", 4, -10, 4, 3), O("Serahkan ke kelurahan", -5, 0, -5, 0)),
    E("Proposal dana lingkungan RT disagarkan banyak pihak.",
      O("Rapat terbuka & kuorum", 7, -2, 4, 2), O("Tandatangani saja", -3, 6, -4, -3), O("Tunda sampai jelas", -4, 0, 1, 0)),
  ],
  [
    E("Banjir lokal, warga mengungsi.",
      O("Normalisasi saluran", 5, -12, 4, 10), O("Posko & dapur umum", 9, -8, 5, 0), O("Ajukan proposal ke kecamatan", -6, 0, -4, -2)),
    E("PKL memadati trotoar jalan utama.",
      O("Relokasi dengan dialog", 4, -6, 8, 6), O("Tertibkan paksa", -10, 0, 6, -3), O("Biarkan saja", 5, 2, -8, 3)),
    E("Urus KTP lambat, ada pungli di loket.",
      O("Sidak & ganti staf", 8, 0, 4, 0), O("Digitalisasi layanan", 4, -9, 3, 7), O("Tutup mata", -9, 5, -4, 0)),
    E("Warga menuntut transparansi Dana Desa.",
      O("Papan APBDes terbuka", 8, -1, 4, 3), O("Rapat tertutup", -9, 0, -3, 0), O("Alihkan ke balai desa", 1, -6, 0, 8)),
    E("Menara BTS dibangun di permukiman tanpa izin lingkungan.",
      O("Audit izin & dengar pendapat", 5, -3, 7, 2), O("Setuju cepat demi sinyal", -5, 9, -5, 3), O("Bekukan pembangunan", 2, 0, 3, -5)),
    E("Surat domisili warga terkatung-katung di meja staf.",
      O("Percepat dengan sistem antrean", 6, -4, 3, 5), O("Lemburkan staf", 3, -7, 2, 2), O("Tambah persyaratan", -7, 2, -3, 0)),
  ],
  [
    E("Pasar kecamatan macet total tiap pagi.",
      O("Atur jam bongkar muat", 4, -1, 7, 5), O("Bangun lahan parkir", 5, -12, 4, 6), O("Pindahkan pasar", -8, -8, -3, 4)),
    E("Sengketa izin bangunan di permukiman.",
      O("Audit izin & mediasi", 5, -3, 7, 0), O("Percepat izin investor", -5, 10, -4, 4), O("Bekukan semua izin", -4, 0, 3, -6)),
    E("Bantuan bencana datang, rawan salah sasaran.",
      O("Verifikasi data lapangan", 6, -4, 3, 5), O("Salurkan lewat ormas", 7, -2, -3, 2), O("Titip ke lurah", -3, 0, -4, -2)),
    E("Dua desa berebut air irigasi.",
      O("Jadwal giliran air", 5, -1, 8, 5), O("Bangun sumur bor", 4, -10, 5, 8), O("Serahkan ke polisi", -5, 0, -2, -3)),
    E("Bupati minta target serapan dana kecamatan dipercepat.",
      O("Serap dengan proyek nyata", 4, -6, 4, 7), O("Cairkan ke rekening desa", -4, 8, -3, -2), O("Tolak halus", -2, 0, 2, -4)),
    E("Warga desa dan investor bentrok soal lahan garapan.",
      O("Mediasi tiga pihak", 6, -3, 8, 2), O("Menangkan investor", -8, 10, -6, 3), O("Usir investor", 4, -2, -6, -4)),
  ],
  [
    E("Buruh menuntut UMK naik, pengusaha ancam pindah.",
      O("Naik moderat", 3, -4, 4, 6), O("Naik sesuai tuntutan", 8, -6, -3, 6), O("Tahan UMK", -9, 6, -8, -2)),
    E("Jalan rusak parah, warga tanam pohon pisang.",
      O("Aspal ulang prioritas", 7, -14, 3, 12), O("Tambal sulam", 3, -4, 0, 3), O("Salahkan provinsi", -8, 2, -2, -2)),
    E("TPA penuh, truk sampah mogok.",
      O("Bangun TPST modern", 3, -13, 5, 9), O("Kerja sama swasta", 1, -3, 3, 6), O("Buang ke lahan kosong", -9, 5, -6, -5)),
    E("Sopir angkot demo tolak bus kota.",
      O("Rekrut sopir jadi awak bus", 6, -6, 6, 5), O("Tunda proyek bus", 3, 2, 3, -5), O("Jalan terus", -7, -1, -8, 8)),
    E("Irigasi pertanian rusak, petani ancam mogok tanam.",
      O("Perbaiki jaringan irigasi", 5, -12, 3, 12), O("Bantu pompa sementara", 6, -6, 2, 3), O("Tunggu anggaran provinsi", -7, 0, -4, -5)),
    E("Pabrik baru diminta warga karena bau limbah.",
      O("Audit limbah & syarat ketat", 4, -4, 6, 6), O("Setuju cepat", -4, 12, -6, 7), O("Tolak investasi", 3, -2, 3, -6)),
  ],
  [
    E("Banjir kiriman dari kabupaten hulu.",
      O("Normalisasi sungai lintas daerah", 4, -14, 5, 11), O("Moratorium alih fungsi lahan", 3, -5, 4, 4), O("Bantuan darurat saja", 5, -7, 1, -2)),
    E("Petani bentrok dengan perusahaan tambang.",
      O("Mediasi tiga pihak", 5, -3, 8, 2), O("Menangkan perusahaan", -9, 9, -6, 3), O("Cabut sebagian izin", 8, -5, 2, -3)),
    E("Bupati terpencil mengancam pemekaran.",
      O("Dana khusus daerah", 5, -10, 6, 6), O("Dialog langsung", 5, -1, 5, 0), O("Abaikan", -6, 0, -9, 0)),
    E("Saatnya lobi anggaran ke pusat.",
      O("Kirim tim lobi", 2, 5, 0, 3), O("Ambil proyek strategis", -1, 11, -3, 7), O("Jaga jarak", 4, -6, 3, 0)),
    E("Jalan provinsi penghubung antarkabupaten putus.",
      O("Perbaikan bertahap terbuka", 4, -10, 4, 9), O("Pinjam ke kontraktor", 1, 6, -4, 6), O("Serahkan ke kabupaten", -7, 2, -5, -4)),
    E("Kebakaran lahan di satu kabupaten mengepul ke kota.",
      O("Satgas lintas daerah", 5, -9, 6, 7), O("Minta bantuan pusat", 3, 0, 3, 2), O("Salahkan cuaca", -8, 0, -6, -3)),
  ],
  [
    E("Subsidi BBM bikin defisit, ekonom minta dicabut.",
      O("Cabut bertahap", -5, 12, -2, -2), O("Pertahankan subsidi", 8, -14, 4, 2), O("Subsidi tepat sasaran", 2, 3, 1, 4)),
    E("Harga beras dan cabai melonjak jelang hari raya.",
      O("Operasi pasar", 6, -8, 4, 5), O("Impor pangan", 2, -5, 2, 5), O("Serahkan ke pasar", -9, 2, -5, -3)),
    E("Karhutla: asap menyebar ke negara tetangga.",
      O("Satgas & water bombing", 5, -12, 5, 8), O("Diplomasi & minta maaf", 1, -2, 1, 0), O("Salahkan cuaca", -9, 0, -7, -4)),
    E("Mahasiswa se-nasional demo tolak kebijakan.",
      O("Undang dialog", 7, -1, 6, 0), O("Kerahkan aparat", -8, 0, 5, -2), O("Cabut kebijakan", 8, -5, 2, -2)),
    E("TKA masuk proyek strategis di tengah pengangguran sarjana.",
      O("Wajib transfer keahlian", 5, -3, 5, 5), O("Setuju cepat", -6, 9, -6, 4), O("Tolak semua TKA", 6, -2, -5, -3)),
    E("Sekutu koalisi minta jatah menteri lebih banyak.",
      O("Bagi proporsional", 3, -4, 4, 2), O("Tolak, utamakan profesional", -4, 2, 3, 6), O("Setujui semua", -2, -6, -3, -5)),
  ],
];

export const SHARED: readonly GameEvent[] = [
  E("Keluhan warga viral di medsos!",
    O("Sidak & klarifikasi", 7, -4, -1, 2), O("Disposisi ke dinas", -2, 0, 3, 5), O("Diamkan", -8, 0, -2, 0)),
  E("Bawahan menawarkan 'komisi proyek'.",
    O("Tolak & laporkan", 5, -2, 3, 0), O("Ambil komisi", -8, 14, -5, -3), O("Minta bagian untuk kas", -3, 8, -2, 2)),
  E("Audit mendadak datang.",
    O("Buka semua dokumen", 6, -3, 3, 0), O("Rapikan dulu", -2, -6, 0, 1), O("Hambat auditor", -9, 2, -6, 0)),
  E("Demo besar di depan kantor.",
    O("Temui pendemo", 8, -2, 3, 0), O("Bubarkan", -8, 0, 5, -1), O("Janji manis", 3, -1, -4, 0)),
  E("Bencana alam melanda wilayah.",
    O("Tanggap darurat cepat", 7, -10, 6, 3), O("Minta bantuan atasan", 3, 0, 2, 2), O("Tunggu data lengkap", -9, 3, -5, -3)),
  E("Investor menawarkan pabrik baru.",
    O("Setuju + syarat lingkungan", 3, 6, 2, 8), O("Setuju cepat", -3, 10, -5, 9), O("Tolak", 3, -2, 3, -6)),
  E("Warga menagih janji kampanye lama lewat media.",
    O("Tunjukkan realisasi", 7, -3, 2, 3), O("Janji lagi di masa depan", -3, 0, -3, 0), O("Salahkan pemerintah sebelumnya", -7, 1, -4, -2)),
  E("Staf kunci mengundurkan diri mendadak.",
    O("Cari pengganti sementara", 4, -5, 3, 2), O("Tangani sendiri", 2, 0, -4, 3), O("Biarkan kosong", -6, 2, -5, -4)),
  E("Wacana pemekaran daerah menguat di dewan.",
    O("Kajian bersama", 5, -4, 5, 2), O("Dukung demi suara", 2, -6, -3, 4), O("Tolak tegas", -3, 0, 3, -5)),
  E("Harga kebutuhan pokok naik di pasar tradisional.",
    O("Operasi pasar murah", 6, -7, 3, 4), O("Berikan subsidi lokal", 5, -9, 1, 3), O("Tunggu pasar stabil", -6, 1, -4, -2)),
  E("Ormas minta perlindungan proyek kecil.",
    O("Berikan dengan syarat audit", 3, -4, 5, 2), O("Berikan tanpa syarat", -4, -6, -5, -3), O("Tolak", -2, 2, 2, 4)),
  E("Laporan keuangan daerah jadi sorotan publik.",
    O("Publikasikan terbuka", 6, -2, 3, 3), O("Tutup akses sementara", -8, 0, -4, -2), O("Serahkan ke auditor", 4, -3, 2, 2)),
];

/** Aspirasi warga: urgency, tier range and region (-1 = any). */
export interface ReportTemplate {
  h: string;
  b: string;
  u: number;
  min: number;
  max: number;
  reg: number;
}

export const REPORTS: readonly ReportTemplate[] = [
  { h: "Mobil tetangga parkir di gang, ambulans tak lewat", b: "Pak RT, gang depan rumah sudah tidak bisa dilalui. Kalau ada orang sakit, ambulans tidak bisa masuk.", u: 2, min: 0, max: 1, reg: -1 },
  { h: "Sound horeg hajatan sampai tengah malam", b: "Warga blok B pasang tenda 3 hari. Anak-anak tidak bisa tidur, tapi kalau ditegur takut ribut.", u: 2, min: 0, max: 1, reg: -1 },
  { h: "Bansos janda tua ujung gang belum dapat", b: "Rumah yang punya motor dua malah dapat beras, sedangkan janda tua di ujung gang tidak pernah dilapor.", u: 3, min: 0, max: 2, reg: -1 },
  { h: "Kucing dan ayam tetangga buang kotoran", b: "Sampah plastik juga dibakar tiap sore, bau dan asapnya masuk ke rumah.", u: 1, min: 0, max: 1, reg: -1 },
  { h: "Pos kamling jadi tempat nongkrong pemuda luar", b: "Warga takut motor hilang. Ronda malam jadi tidak jalan.", u: 2, min: 0, max: 2, reg: -1 },
  { h: "Batas lahan dua RT belum jelas", b: "Pagar sudah mulai dipasang, kedua belah pihak mengaku punya peta resmi.", u: 3, min: 1, max: 2, reg: -1 },
  { h: "Pungli 'uang rokok' di loket KTP", b: "Surat pengantar dipersulit kalau tidak kasih uang. Warga sudah capek bolak-balik.", u: 3, min: 2, max: 3, reg: -1 },
  { h: "PKL tumpah ke trotoar depan pasar", b: "Tiap pagi macet total. Pedagang bilang tidak ada tempat lain.", u: 2, min: 2, max: 3, reg: -1 },
  { h: "Got mampet, hujan 1 jam air masuk rumah", b: "Tumpukan sampah dan bangunan liar menyumbat saluran.", u: 3, min: 2, max: 3, reg: -1 },
  { h: "Bangunan BTS tanpa izin lingkungan", b: "Warga khawatir radiasi dan nilai tanah turun, tapi pembangunan sudah jalan.", u: 2, min: 2, max: 4, reg: -1 },
  { h: "Jalan berlubang, warga tanam pohon pisang", b: "Video warga memancing lele di genangan ditonton 2 juta kali. Akun pemkot mulai ditandai.", u: 3, min: 4, max: 4, reg: 0 },
  { h: "Ribuan buruh kepung balai kota", b: "Menuntut UMK naik. Pengusaha mengancam memindahkan pabrik kalau upah naik terlalu tinggi.", u: 3, min: 4, max: 4, reg: 0 },
  { h: "Truk sampah mogok, TPA over-kapasitas", b: "Sampah menumpuk di pinggir jalan dan bau busuk sudah masuk ke permukiman.", u: 3, min: 4, max: 4, reg: -1 },
  { h: "Sopir angkot demo tolak bus kota", b: "Mereka khawatir mati rezeki. Penumpang justru makin susah dapat transportasi.", u: 2, min: 4, max: 4, reg: 0 },
  { h: "Irigasi pertanian rusak, petani ancam mogok", b: "Jaringan irigasi sudah lama tidak diperbaiki. Musim tanam berikutnya terancam gagal.", u: 3, min: 4, max: 4, reg: 1 },
  { h: "Jalan kabupaten rusak, truk panen tidak bisa lewat", b: "Hasil panen terhambat dan harga di tingkat petani jatuh.", u: 2, min: 4, max: 4, reg: 1 },
  { h: "Logistik pesisir mahal, harga ikan naik", b: "Cuaca ekstrem membuat kapal tidak bisa keluar. Warga minta bantuan cold storage.", u: 2, min: 4, max: 5, reg: 2 },
  { h: "Abrasi makin mendekati rumah warga", b: "Pantai terus tergerus. Warga minta tanggul, tapi anggaran terbatas.", u: 3, min: 4, max: 5, reg: 2 },
  { h: "Banjir kiriman dari kabupaten hulu", b: "Warga ibu kota provinsi menuntut penanganan alih fungsi lahan hijau di hulu.", u: 3, min: 5, max: 5, reg: -1 },
  { h: "Masyarakat adat bentrok dengan perusahaan tambang", b: "Sungai dicurigai tercemar. Demonstran sudah mendekati kantor gubernur.", u: 3, min: 5, max: 5, reg: -1 },
  { h: "Bupati ancam pemekaran provinsi", b: "Wilayah terpencil merasa pembangunan hanya fokus di ibu kota provinsi.", u: 2, min: 5, max: 5, reg: -1 },
  { h: "Ibu-ibu menjerit harga beras dan minyak goreng", b: "Menjelang hari raya, harga cabai juga ikut melambung.", u: 3, min: 6, max: 6, reg: -1 },
  { h: "Mahasiswa nolak rencana kenaikan BBM", b: "Demonstrasi nasional sudah mulai di beberapa kota. Isu ini viral di media sosial.", u: 3, min: 6, max: 6, reg: -1 },
  { h: "Asap karhutla sampai ke negara tetangga", b: "Pemerintah negara sebelah mengirim protes diplomatik, warga mengeluh sesak.", u: 3, min: 6, max: 6, reg: -1 },
];

export interface InstructionOption {
  l: string;
  e: readonly number[];
  sup: number;
}

export interface Instruction {
  h: string;
  o: readonly InstructionOption[];
}

export const INSTR: readonly Instruction[] = [
  { h: "Instruksi atasan: target serapan anggaran harus dipenuhi.", o: [
    { l: "Serap lewat proyek nyata", e: [2, -6, -1, 5, 0], sup: 8 },
    { l: "Tahan dulu, minta data", e: [-4, 3, 2, -3, 0], sup: -8 },
  ] },
  { h: "Instruksi atasan: amankan proyek strategis pusat.", o: [
    { l: "Dukung penuh", e: [-2, 7, -3, 4, -2], sup: 10 },
    { l: "Syarati dengan audit", e: [4, -3, 3, 2, 4], sup: -7 },
  ] },
  { h: "Instruksi atasan: program nasional wajib jalan di wilayahmu.", o: [
    { l: "Jalankan & sosialisasi", e: [4, -5, 3, 4, 0], sup: 7 },
    { l: "Sesuaikan dengan kebutuhan lokal", e: [2, -2, 1, 2, 2], sup: -5 },
  ] },
  { h: "Instruksi atasan: tekan program yang dianggap boros.", o: [
    { l: "Patuh, pangkas anggaran", e: [-5, 8, 2, -6, 0], sup: 9 },
    { l: "Bela program warga", e: [6, -5, -2, 5, 1], sup: -9 },
  ] },
  { h: "Instruksi atasan: kirim laporan tata ruang bulan ini.", o: [
    { l: "Kirim lengkap & terbuka", e: [3, -2, 2, 3, 3], sup: 6 },
    { l: "Kirim seadanya", e: [-2, 1, 1, -2, -4], sup: -6 },
  ] },
  { h: "Instruksi atasan: jangan sampai ada demo saat kunjungan.", o: [
    { l: "Amankan dengan dialog", e: [6, -3, 4, 1, 2], sup: 5 },
    { l: "Kerahkan aparat", e: [-7, 0, 6, -3, -3], sup: -4 },
  ] },
  { h: "Instruksi atasan: dana transfer daerah sedang dikaji.", o: [
    { l: "Lobi ke pusat", e: [1, -4, 0, 2, -2], sup: 9 },
    { l: "Tekan dengan kritik terbuka", e: [5, -1, -3, 1, 2], sup: -10 },
  ] },
  { h: "Instruksi atasan: target serapan dana desa/kelurahan naik.", o: [
    { l: "Percepat dengan musyawarah", e: [5, -7, 2, 5, 2], sup: 7 },
    { l: "Cairkan tanpa verifikasi", e: [-3, 9, -4, -2, -6], sup: -6 },
  ] },
];

export interface Badge {
  id: string;
  n: string;
  c: (player: PlayerState, win: boolean, level: BuiltLevel) => boolean;
}

export const BADGES: readonly Badge[] = [
  { id: "bersih", n: "Bersih & Berintegritas", c: (p) => p.s[4]! >= 80 },
  { id: "blusukan", n: "Jago Blusukan", c: (p) => p.s[0]! >= 80 },
  { id: "infra", n: "Tukang Aspal", c: (p) => p.s[3]! >= 80 },
  { id: "licik", n: "Penakluk Politik Licik", c: (p, w) => w && p.assets.sosial >= 6 },
  { id: "nasional", n: "Tokoh Nasional", c: (_p, w, lv) => w && lv.tier >= 6 },
];

/* --------------------------------- the player ------------------------------- */

export interface StaffMember {
  ty: string;
  d: readonly number[];
  info: string;
  n: string;
  pos: string;
  kom: number;
  loy: number;
  int: number;
}

export interface PlayerAssets {
  sosial: number;
  jaringan: string[];
  logistik: number;
  prestasi: string[];
  skandal: string[];
}

export interface PlayerState {
  name: string;
  s: number[];
  cheat: boolean;
  shield: boolean;
  viral: number;
  staff: StaffMember[];
  loyal: number;
  support: number;
  sidak: number;
  alloc: number[];
  janji: number[] | null;
  deb: number;
  assets: PlayerAssets;
  vehicle: string | null;
  cawapres: string | null;
  debt: number;
  /** Presidential-tier economy meter (separate field, absent below tier 6). */
  ekonomi?: number;
}

export function defaultAssets(): PlayerAssets {
  return { sosial: 0, jaringan: [], logistik: 60, prestasi: [], skandal: [] };
}

/* ---------------------------------- levels ---------------------------------- */

export interface LevelMission {
  i: number;
  v: number;
}

export interface LegacyLevelSpec {
  id: number;
  tier: number;
  reg: number;
  name: string;
  objective: string;
  start: readonly number[];
  drift: readonly number[];
  missions: readonly LevelMission[];
  term: number;
  gov: number;
  eventBias: number;
  reportBias: number;
  instrEvery: number;
  janjiPick: readonly number[];
}

export interface BuiltLevel {
  id: number;
  tier: number;
  tierName: string;
  title: string;
  objective: string;
  reg: string;
  regIndex: number;
  d: readonly number[];
  deck: readonly GameEvent[];
  term: number;
  gov: number;
  missions: readonly LevelMission[];
  paths: number;
  jn: readonly number[];
  start: readonly number[];
  eventBias: number;
  reportBias: number;
  instrEvery: number;
  source: "predefined" | "generator";
}

export const MAX_PREDEFINED_LEVEL = 100;
const BEAM = 400;

/* ----------------------------------- utils ---------------------------------- */

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/** Deterministic RNG used by the campaign and the generator (mulberry32). */
export function makeRng(seed: number): () => number {
  let t = (seed >>> 0) || 1;
  return () => {
    t += 0x6d2b79f5;
    let x = Math.imul(t ^ (t >>> 15), 1 | t);
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

export function pickRng(rng: () => number, n: number): number {
  return Math.floor(rng() * n);
}

export function shuffleRng<T>(items: readonly T[], rng: () => number): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const a = result[i];
    const b = result[j];
    if (a === undefined || b === undefined) continue;
    result[i] = b;
    result[j] = a;
  }
  return result;
}

/* ------------------------------- level builder ------------------------------ */

/** Builds a deterministic event deck for one tier, appending the hidden integrity delta. */
export function makeDeck(tier: number, count: number, rng: () => number): GameEvent[] {
  const pool = [...(TIER_EV[tier] ?? []), ...SHARED];
  const deck: GameEvent[] = [];
  let last = -1;
  for (let i = 0; i < count; i += 1) {
    let k = Math.floor(rng() * pool.length);
    if (pool.length > 1) while (k === last) k = Math.floor(rng() * pool.length);
    last = k;
    const event = pool[k];
    if (!event) continue;
    deck.push({
      h: event.h,
      o: event.o.map((option) => {
        const e = option.e.map((v) => (v ? v + Math.floor(rng() * 5) - 2 : 0));
        e.push(SHADY.test(option.l) ? -12 : CLEAN.test(option.l) ? 3 : 0);
        return { l: option.l, e };
      }),
    });
  }
  return deck;
}

/**
 * Beam search over a deck. Returns the surviving final stat vectors; an empty
 * array means the deck cannot be survived with this drift and start.
 */
export function beamSolve(deck: readonly GameEvent[], drift: readonly number[], startStats: readonly number[] = START): number[][] {
  let beam: { s: number[]; v: number }[] = [{ s: [...startStats], v: 0 }];
  for (const event of deck) {
    const next = new Map<string, { s: number[]; v: number; sc: number }>();
    for (const state of beam) {
      for (const option of event.o) {
        let s = state.s.map((x, j) => Math.min(100, x + (option.e[j] ?? 0)));
        if (s.some((x) => x <= 0)) continue;
        let v = (option.e[0] ?? 0) <= -6 ? 2 : state.v > 0 ? state.v : 0;
        s = s.map((x, j) => x - (drift[j] ?? 0) - (j === 0 && v ? 3 : 0));
        if (s.some((x) => x <= 0)) continue;
        if (v) v -= 1;
        const key = `${s.map((x) => Math.round(x / 5) * 5).join(",")}:${v}`;
        const sc = s.reduce((a, b) => a + b, 0);
        const old = next.get(key);
        if (!old || sc > old.sc) next.set(key, { s, v, sc });
      }
    }
    if (!next.size) return [];
    beam = [...next.values()].sort((a, b) => b.sc - a.sc).slice(0, BEAM);
  }
  return beam.map((entry) => entry.s);
}

function finishLevel(
  spec: LegacyLevelSpec,
  reg: string,
  d: readonly number[],
  deck: readonly GameEvent[],
  term: number,
  gov: number,
  fin: readonly number[][],
  rng: () => number,
): BuiltLevel {
  // Beam keeps the best paths, so percentiles skew high. Caps keep missions
  // realistic while still guaranteed reachable (fin.length > 0).
  const q = (i: number, p: number, cap: number): number => {
    const v = fin.map((x) => x[i] ?? 0).sort((a, b) => a - b);
    const picked = v.length ? v[Math.floor(v.length * p)] : 40;
    return Math.min(cap, Math.max(35, picked ?? 40));
  };
  const f = fin.length ? fin[Math.floor(fin.length * (0.12 + 0.45 * rng()))] : null;
  const i2 = 1 + Math.floor(rng() * 3);
  const fallbackMissions: LevelMission[] = f
    ? [
        { i: 0, v: Math.min(75, Math.max(35, (f[0] ?? 40) - 12)) },
        { i: i2, v: Math.min(75, Math.max(35, (f[i2] ?? 40) - 12)) },
      ]
    : [
        { i: 0, v: 40 },
        { i: 1, v: 40 },
      ];
  const missions = (spec.missions.length ? spec.missions : fallbackMissions).map((m) => ({
    i: clamp(m.i | 0, 0, 4),
    v: clamp(m.v | 0, 30, 90),
  }));
  if (f) {
    for (const m of missions) {
      const feasible = q(m.i, 0.2, 90);
      if (m.v > feasible) m.v = Math.max(35, feasible);
    }
  }
  return {
    id: spec.id,
    tier: spec.tier,
    tierName: TIERS[spec.tier] ?? TIERS[0],
    title: spec.name || TIERS[spec.tier] || "",
    objective: spec.objective || "",
    reg,
    regIndex: REG.findIndex((entry) => entry.name === reg),
    d,
    deck,
    term,
    gov,
    missions,
    paths: fin.length,
    jn: JANJI.map((j) => q(j.i, j.bold ? 0.85 : 0.5, j.bold ? 78 : 65)),
    start: (spec.start.length ? spec.start : START).map((v, i) => clamp((v | 0) || START[i] || 50, 30, 90)),
    eventBias: spec.eventBias || 0,
    reportBias: spec.reportBias || 0,
    instrEvery: spec.instrEvery || 6,
    source: spec.id > MAX_PREDEFINED_LEVEL ? "generator" : "predefined",
  };
}

/**
 * Port of the legacy buildLevelFromSpec. The legacy retry loop could give up
 * and return an unwinnable deck; when 18 seeded attempts find no surviving
 * path we lower the per-turn drift by 1 and retry, deterministically. Levels
 * that were already playable keep their exact legacy deck.
 */
export function buildLevelFromSpec(spec: LegacyLevelSpec): BuiltLevel {
  const rng = makeRng((spec.id * 2654435761) ^ (spec.tier * 1013904223) ^ (spec.reg * 1664525));
  const ri = spec.reg == null ? Math.floor(rng() * REG.length) : clamp(spec.reg | 0, 0, REG.length - 1);
  const region = REG[ri] ?? REG[0]!;
  const term = clamp(spec.term || TIER_CFG[spec.tier]?.term || 30, 18, 40);
  const gov = clamp(spec.gov || term - 6, 10, term - 2);
  let d = (spec.drift.length ? spec.drift : region.drift).map((x) => Math.max(1, Math.round(x)));

  for (let relax = 0; relax <= 6; relax += 1) {
    let best: number[][] = [];
    let bestDeck: GameEvent[] | null = null;
    for (let tries = 0; tries < 18; tries += 1) {
      const deck = makeDeck(spec.tier, gov, rng);
      const fin = beamSolve(deck, d, spec.start);
      if (fin.length > best.length) {
        best = fin;
        bestDeck = deck;
      }
      if (fin.length >= 6) return finishLevel(spec, region.name, d, deck, term, gov, fin, rng);
    }
    if (best.length > 0) {
      return finishLevel(spec, region.name, d, bestDeck ?? makeDeck(spec.tier, gov, rng), term, gov, best, rng);
    }
    d = d.map((x) => Math.max(1, x - 1));
  }
  // Last resort (never hit by the shipped campaign): keep the level playable.
  return finishLevel(spec, region.name, d, makeDeck(spec.tier, gov, rng), term, gov, [], rng);
}

/** Deterministic endless level spec for 101+. */
export function endlessLevelSpec(levelNum: number): LegacyLevelSpec {
  const rng = makeRng(levelNum * 88675123);
  const tier = Math.floor(rng() * TIERS.length);
  const reg = Math.floor(rng() * REG.length);
  const base = REG[reg]?.drift ?? REG[0]!.drift;
  const diff = Math.min(2.2, (levelNum - MAX_PREDEFINED_LEVEL) * 0.03);
  const drift = base.map((x, i) => Math.max(1, Math.round(x + diff + (i === 4 ? 1 : 0))));
  const term = [30, 30, 30, 30, 24, 24, 24][tier] ?? 30;
  const gov = term - 6;
  const start = START.map((b, i) =>
    clamp(b + Math.floor(rng() * 9) - 4 - (i === 1 ? Math.floor(diff) : 0), 35, 75),
  );
  const missions: LevelMission[] = [
    { i: Math.floor(rng() * 5), v: clamp(52 + Math.floor(diff * 4) + Math.floor(rng() * 8), 45, 82) },
    { i: 1 + Math.floor(rng() * 4), v: clamp(50 + Math.floor(diff * 4) + Math.floor(rng() * 8), 45, 82) },
  ];
  if (missions[1]!.i === missions[0]!.i) missions[1]!.i = (missions[0]!.i + 2) % 5;
  const spec: LegacyLevelSpec = {
    id: levelNum,
    tier,
    reg,
    name: `Krisis Endless #${levelNum - MAX_PREDEFINED_LEVEL}`,
    objective: `Skenario generator endless: stabilkan ${(TIERS[tier] ?? "").toLowerCase()} di tengah krisis bergilir.`,
    start,
    drift,
    missions,
    term,
    gov,
    eventBias: levelNum % 6,
    reportBias: levelNum % 4,
    instrEvery: 6,
    janjiPick: [],
  };
  return spec;
}

/** Deterministic endless level for 101+. */
export function generateEndlessLevel(levelNum: number): BuiltLevel {
  return buildLevelFromSpec(endlessLevelSpec(levelNum));
}

/* --------------------------------- scoring ---------------------------------- */

export function allocVec(alloc: readonly number[]): number[] {
  const a = alloc;
  const r = (x: number): number => Math.round((x - 25) / 10);
  const kas = r(a[1] ?? 25);
  const infra = r(a[0] ?? 25);
  return [
    kas,
    -Math.round((Math.max(0, kas) + Math.max(0, infra)) / 2) || 0,
    r(a[2] ?? 25),
    infra,
    r(a[3] ?? 25),
  ];
}

export function teamVec(player: PlayerState): number[] {
  const m = [0, 0, 0, 0, 0];
  const eff = player.loyal < 35 ? 0.5 : player.loyal > 75 ? 1.25 : 1;
  for (const g of player.staff) {
    const km = g.kom >= 7 ? 1.5 : g.kom <= 3 ? 0.6 : 1;
    const lm = g.loy <= 3 ? 0.6 : g.loy >= 8 ? 1.2 : 1;
    for (let j = 0; j < 4; j += 1) m[j] = (m[j] ?? 0) + (g.d[j] ?? 0) * km * eff * lm;
    m[4] = (m[4] ?? 0) + (g.int <= 3 ? -3 : g.int >= 8 ? 1 : 0);
  }
  return m.map((v) => Math.round(v));
}

export function vecText(v: readonly number[]): string {
  return v
    .map((x, j) => (x ? `${ST[j]?.short ?? ""} ${x > 0 ? "+" : ""}${x}` : ""))
    .filter(Boolean)
    .join(" · ");
}

export function promiseScore(player: PlayerState, level: BuiltLevel): number {
  return (player.janji ?? []).reduce((sum, j) => {
    const def = JANJI[j];
    if (!def) return sum;
    const target = level.jn[j] ?? 50;
    return sum + ((player.s[def.i] ?? 0) >= target ? def.g : -def.b);
  }, 0);
}

export function promiseShort(player: PlayerState, level: BuiltLevel): string {
  return (player.janji ?? [])
    .map((j) => {
      const def = JANJI[j];
      if (!def) return "";
      const target = level.jn[j] ?? 50;
      return `${ST[def.i]?.short ?? ""}≥${target}${(player.s[def.i] ?? 0) >= target ? "\u2713" : "\u2717"}`;
    })
    .join(" ");
}

export function scorePlayer(player: PlayerState, level: BuiltLevel): number {
  return (
    player.s.reduce((a, b) => a + b, 0) +
    (level.tier >= 6 ? Math.round((player.ekonomi ?? 55) / 2) : 0) +
    20 * level.missions.filter((m) => (player.s[m.i] ?? 0) >= m.v).length +
    player.deb +
    promiseScore(player, level) +
    Math.round(player.assets.sosial / 2)
  );
}

export function failIndex(player: PlayerState): number {
  return player.s.findIndex((v) => v <= 0);
}

export function failMessage(player: PlayerState, index: number): string {
  if (index === 4) return `${player.name} terjaring OTT KPK.`;
  return `${player.name} gagal: ${ST[index]?.n ?? "indikator"} habis.`;
}

/** Career gate for moving up a tier (legacy gateMet). */
export function gateMet(player: PlayerState, tier: number): boolean {
  const s = player.s;
  const a = player.assets;
  switch (tier) {
    case 0: return (s[0] ?? 0) >= 65 && (s[1] ?? 0) > 0 && a.sosial >= 2;
    case 1: return (s[4] ?? 0) > 60 && a.jaringan.length >= 1;
    case 2: return (s[4] ?? 0) > 60 && a.jaringan.length >= 2;
    case 3: return (s[3] ?? 0) >= 70 && a.prestasi.length >= 1;
    case 4: return a.logistik >= 10 && player.vehicle != null;
    case 5: return (s[1] ?? 0) >= 70 && (s[2] ?? 0) >= 70;
    case 6: return a.prestasi.length >= 2 && player.vehicle != null && player.cawapres != null;
    default: return true;
  }
}

/* ------------------------- presidential kenegaraan ------------------------ */
/* Active only at tier 6 (Presiden). All states and statesmen fictional. */

export const PRES_DOMAINS = ["Ekonomi", "Pendidikan", "Kesehatan", "Infrastruktur", "Energi"] as const;

export const MINISTER_POSITIONS = [
  "Menteri Ekonomi",
  "Menteri Pendidikan",
  "Menteri Kesehatan",
  "Menteri Infrastruktur",
  "Menteri Energi",
] as const;

export interface ApbnResult {
  revenue: number;
  spending: number;
  deficit: number; // >0 shortfall, <0 surplus
}

export function computeApbn(ekonomi: number, subsidy: boolean): ApbnResult {
  const revenue = 45 + Math.round(clamp(ekonomi, 0, 100) * 0.55);
  const spending = 82 + (subsidy ? 18 : 0);
  return { revenue, spending, deficit: spending - revenue };
}

export function domainEffects(allocPres: readonly number[]): { indicators: number[]; ekonomi: number } {
  const d = (i: number) => (allocPres[i] ?? 20) - 20;
  const indicators = [
    0,
    Math.round(d(0) / 5) + Math.round(d(4) / 8), // Kas
    Math.round(d(3) / 6) + Math.round(d(4) / 12), // Stabilitas
    Math.round(d(1) / 6) + Math.round(d(2) / 5) + Math.round(d(3) / 10), // Kesejahteraan
    0,
  ];
  const ekonomi = Math.round(d(0) / 3) + Math.round(d(1) / 12);
  return { indicators, ekonomi };
}

export const NEIGHBORS = [
  { id: "utara", name: "Kepulauan Utara" },
  { id: "timur", name: "Daratan Timur" },
  { id: "seberang", name: "Negara Seberang" },
] as const;

export type DiplomacyAction = "agreement" | "protest" | "mediate";

export interface DiplomacyOutcome {
  relDelta: number;
  effects: number[];
  ekonomiDelta: number;
  agreement?: boolean;
  text: string;
}

export function diplomacyOutcome(action: DiplomacyAction, rel: number): DiplomacyOutcome {
  if (action === "agreement") {
    return { relDelta: 12, effects: [2, -2, 3, 1, 0], ekonomiDelta: 4, agreement: rel >= 35, text: "Perjanjian dagang ditandatangani." };
  }
  if (action === "protest") {
    return { relDelta: -10, effects: [2, 0, -4, 0, 0], ekonomiDelta: -2, text: "Protes diplomatik dilayangkan. Hubungan menegang." };
  }
  return { relDelta: 6, effects: [3, 0, 5, 2, 0], ekonomiDelta: 1, text: "Mediasi damai membuka kembali dialog." };
}

export interface CrisisTemplate {
  id: string;
  name: string;
  reliefDomain: number; // index into PRES_DOMAINS whose allocation helps
  severity: number;
}

export const CRISES: readonly CrisisTemplate[] = [
  { id: "wabah", name: "Wabah Penyakit", reliefDomain: 2, severity: 3 },
  { id: "banjir-besar", name: "Banjir Besar", reliefDomain: 3, severity: 3 },
  { id: "demo-nasional", name: "Demo Nasional", reliefDomain: 1, severity: 2 },
  { id: "gejolak-harga", name: "Gejolak Harga", reliefDomain: 0, severity: 3 },
  { id: "karhutla", name: "Karhutla Lintas Batas", reliefDomain: 4, severity: 2 },
];

export interface ActiveCrisis {
  id: string;
  name: string;
  severity: number;
  turnsLeft: number;
}

export function stepCrisis(
  crisis: ActiveCrisis,
  allocPres: readonly number[],
  reliefDomain: number,
): { crisis: ActiveCrisis | null; effects: number[]; ekonomiDelta: number; resolved: boolean; text: string } {
  const alloc = allocPres[reliefDomain] ?? 20;
  const relief = alloc >= 35 ? 2 : alloc >= 25 ? 1 : 0;
  const severity = Math.max(0, crisis.severity - relief);
  const turnsLeft = crisis.turnsLeft - 1;
  const effects = [-3 * severity, -severity, -2 * severity, -2 * severity, 0];
  const ekonomiDelta = crisis.id === "gejolak-harga" ? -3 * severity : -severity;
  const resolved = severity <= 0 || turnsLeft <= 0;
  return {
    crisis: resolved ? null : { ...crisis, severity, turnsLeft },
    effects,
    ekonomiDelta,
    resolved,
    text: resolved
      ? severity <= 0
        ? `${crisis.name} teratasi berkat alokasi domain yang tepat.`
        : `${crisis.name} mereda setelah beberapa giliran.`
      : `${crisis.name} masih berlangsung (tingkat ${severity}).`,
  };
}

export type VisitKind = "project" | "citizen" | "hidden" | "crisis";

export interface VisitSite {
  id: string;
  name: string;
  x: number;
  y: number;
  kind: VisitKind;
}

export function visitSites(allocPres: readonly number[], crisisId: string | null): VisitSite[] {
  const sites: VisitSite[] = [
    { id: "ibukota", name: "Ibu Kota — warga", x: 2, y: 2, kind: "citizen" },
    { id: "pasar", name: "Pasar Rakyat", x: 7, y: 3, kind: "citizen" },
    { id: "pelabuhan", name: "Pelabuhan", x: 12, y: 5, kind: "citizen" },
    { id: "desa", name: "Desa Terpencil", x: 4, y: 6, kind: "citizen" },
  ];
  if ((allocPres[3] ?? 0) >= 20) sites.push({ id: "proyek-jalan", name: "Proyek Jalan & Jembatan", x: 9, y: 2, kind: "project" });
  if ((allocPres[4] ?? 0) >= 20) sites.push({ id: "proyek-energi", name: "Pembangkit Listrik", x: 11, y: 4, kind: "project" });
  if ((allocPres[1] ?? 0) >= 20) sites.push({ id: "proyek-sekolah", name: "Sekolah Baru", x: 5, y: 2, kind: "project" });
  if ((allocPres[2] ?? 0) >= 20) sites.push({ id: "proyek-rs", name: "Rumah Sakit Baru", x: 3, y: 5, kind: "project" });
  sites.push(
    crisisId
      ? { id: "lokasi-krisis", name: "Lokasi Krisis", x: 10, y: 4, kind: "crisis" }
      : { id: "masalah-tersembunyi", name: "Masalah Tersembunyi", x: 10, y: 4, kind: "hidden" },
  );
  return sites;
}

/** Rebalances a 100% budget when one sector changes (legacy rebal). */
export function rebalanceBudget(values: readonly number[], index: number, next: number): number[] {
  const others = [0, 1, 2, 3].filter((j) => j !== index);
  const sumOthers = others.reduce((a, j) => a + (values[j] ?? 0), 0);
  const rest = 100 - next;
  const result = [...values];
  result[index] = next;
  for (const j of others) {
    result[j] = sumOthers ? Math.round(((values[j] ?? 0) * rest) / sumOthers) : Math.round(rest / 3);
  }
  const biggest = others.reduce((m, j) => ((result[j] ?? 0) > (result[m] ?? 0) ? j : m), others[0] ?? 0);
  result[biggest] = Math.max(0, (result[biggest] ?? 0) + 100 - result.reduce((a, b) => a + b, 0));
  return result;
}

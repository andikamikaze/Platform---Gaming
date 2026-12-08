/*
 * Pemimpin Nusantara — simulasi kepemimpinan RT → Presiden.
 * Modul ESM: mount(root, context) -> { destroy }.
 * Jalankan `node tools/build-games-manifest.mjs` setelah mengubah file ini.
 */

import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- pemimpin-nusantara (.pn-) ---- */
.pn{--l:color-mix(in srgb,currentColor 16%,transparent);--m:color-mix(in srgb,currentColor 58%,transparent);width:100%;font-size:14px;line-height:1.5}
.pn *{box-sizing:border-box}
.pn [hidden]{display:none!important}
.pn.game-fill > .pn-board{position:relative;display:flex;flex-direction:column;flex:1 1 auto;min-height:min(70dvh,620px);aspect-ratio:auto;width:100%;padding:0;border:1px solid var(--l);border-radius:12px;overflow:hidden}
.pn .pn-content{flex:1 1 auto;min-height:0;overflow:auto;overscroll-behavior:contain;padding:60px 12px 12px}
.pn [data-board] .gui-board-top{z-index:3}
.pn [data-board] .gui-ov{z-index:4}
.pn-row{display:flex;justify-content:space-between;gap:8px;color:var(--m);font-size:12px;margin:8px 0}
.pn-pl{display:grid;grid-template-columns:1fr;gap:8px}
.pn-p{border:1px solid var(--l);border-radius:10px;padding:12px}
.pn-p.me{border-color:currentColor}
.pn-ph{display:flex;justify-content:space-between;gap:8px;margin-bottom:4px}
.pn-ph span{color:var(--m);font-size:11px;white-space:nowrap}
.pn-s{display:grid;grid-template-columns:1fr auto;font-size:11px;color:var(--m);margin-top:8px}
.pn-bar{grid-column:1/3;height:4px;background:var(--l);border-radius:2px;overflow:hidden;margin-top:4px}
.pn-bar i{display:block;height:100%;background:currentColor;transition:width .18s}
.pn-bar i.lo{background:#e5484d}
.pn-tabs{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:12px 0 8px;position:sticky;top:48px;background:Canvas;padding:8px 0;z-index:2}
.pn-tab{all:unset;box-sizing:border-box;text-align:center;cursor:pointer;border:1px solid var(--l);border-radius:8px;padding:12px 4px;min-height:44px;font-size:12px;color:var(--m)}
.pn-tab.on{border-color:currentColor;color:CanvasText;font-weight:600}
.pn-tab b{display:inline-block;min-width:16px;padding:0 4px;margin-left:3px;border-radius:8px;background:#e5484d;color:#fff;font-size:10px}
.pn-ev{margin-top:8px;border:1px solid var(--l);border-radius:12px;padding:16px}
.pn-ev small,.pn-m{color:var(--m)}
.pn-ev h3{margin:8px 0 12px;font-size:16px;line-height:1.35;font-weight:600}
.pn-op{display:grid;gap:8px}
.pn-o{all:unset;box-sizing:border-box;cursor:pointer;border:1px solid var(--l);border-radius:10px;padding:12px;min-height:44px;display:flex;justify-content:space-between;align-items:center;gap:12px}
.pn-o:hover:not(:disabled),.pn-o.on{border-color:currentColor}
.pn-o:disabled{opacity:.55;cursor:default}
.pn-o.hint{box-shadow:inset 3px 0 0 currentColor}
.pn-o:focus-visible,.pn-tab:focus-visible,.pn-btn:focus-visible{outline:2px solid currentColor;outline-offset:2px}
.pn-fx{display:flex;gap:8px;flex-wrap:wrap;font-size:11px;white-space:nowrap}
.pn-fx u{text-decoration:none}.pn-fx .up{color:#2a9d5c}.pn-fx .dn{color:#e5484d}
.pn-log{list-style:none;margin:12px 0 0;padding:0;color:var(--m);font-size:12px;display:grid;gap:4px}
.pn-btn{border:1px solid var(--l);border-radius:8px;padding:10px 12px;min-height:44px;background:none;color:inherit;font:inherit;cursor:pointer;transition:border-color .15s}
.pn-btn:hover{border-color:currentColor}
.pn-btn:disabled{opacity:.5;cursor:default}
.pn-kb{color:var(--m);font-size:11px;margin:12px 0 0}
.pn-sl{display:grid;grid-template-columns:96px 1fr 40px;gap:8px;align-items:center;margin:10px 0 2px;font-size:13px}
.pn-sl input{accent-color:currentColor;width:100%}.pn-sl b{text-align:right;font-weight:500}
.pn-rp{border:1px solid var(--l);border-radius:10px;padding:10px;margin-bottom:8px;font-size:13px}
.pn-rp.viral{border-color:#e5484d;box-shadow:inset 3px 0 0 #e5484d}
.pn-rp .pn-rh{display:flex;justify-content:space-between;gap:6px;font-weight:600}
.pn-rp .pn-rb{margin:5px 0;color:var(--m);font-size:12px;line-height:1.4}
.pn-rp .pn-ra{display:flex;gap:6px;flex-wrap:wrap;margin-top:6px}
.pn-rp .pn-ra .pn-btn{padding:6px 8px;font-size:12px}
.pn-rp select{background:Canvas;color:CanvasText;border:1px solid var(--l);border-radius:8px;padding:5px;font:inherit;font-size:12px;max-width:100%}
.pn-tag{font-size:10px;color:var(--m);border:1px solid var(--l);border-radius:6px;padding:1px 5px}
.pn-tag.hot{color:#e5484d;border-color:#e5484d}
.pn-mem{border:1px solid var(--l);border-radius:10px;padding:9px;margin-bottom:7px;display:grid;grid-template-columns:1fr auto;gap:4px;font-size:12px}
.pn-mem b{font-size:13px}
.pn-stat{display:flex;gap:8px;flex-wrap:wrap;font-size:12px;color:var(--m);margin:6px 0}
@media(max-width:640px){.pn.game-fill > .pn-board{min-height:min(70dvh,620px)}.pn .pn-content{padding-top:52px}.pn .pn-tabs{top:40px}.pn .pn-pl{grid-template-columns:1fr}.pn .pn-sl{grid-template-columns:72px 1fr 36px}}
@media(prefers-reduced-motion:reduce){.pn *{transition-duration:.01ms!important}}
`;


export const META = {
    id: "pemimpin-nusantara",
    name: "Pemimpin Nusantara",
    category: "strategy",
    catLabel: "Strategi",
    desc: "Dari RT sampai Presiden: kelola keluhan warga, kabinet, anggaran, dan janji dalam simulasi singleplayer.",
    art: '<svg viewBox="0 0 48 48" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 40h32M13 40V23M24 40V14M35 40V27M8 23l16-11 16 11"/></svg>',
    bg: ["#64748b", "#1e293b"],
    bestKey: "pemimpinNusantaraBest_v2",
};

/* ---------- Konstanta dasar ---------- */
const ST = [
    ["Kepercayaan", "Per"],
    ["Kas", "Kas"],
    ["Stabilitas", "Stb"],
    ["Kesejahteraan", "Ksj"],
    ["Integritas", "Itg"],
];
const START = [50, 50, 50, 50, 70];
const HELP_KEY = "pemimpinNusantaraHelp";
const SCHEMA_VERSION = 2;
const PROGRESS_KEY = "pemimpinNusantaraProgress_v2";
const CAREER_KEY = "pemimpinNusantaraCareer_v2";
const RANK_KEY = "pemimpinNusantaraRank_v2";
const BEST_KEY = "pemimpinNusantaraBest_v2";
const LEGACY_KEYS = [
    "pemimpinNusantaraBest",
    "pemimpinNusantaraCareer",
    "pemimpinNusantaraRank",
];
const BEAM = 400;
const TAB = ["desk", "aspirasi", "tim"];
const MAX_PREDEFINED_LEVEL = 100;

// Urutan hierarki sesuai tata pemerintahan Indonesia.
const TIERS = [
    "Ketua RT",
    "Ketua RW",
    "Lurah / Kades",
    "Camat",
    "Wali Kota / Bupati",
    "Gubernur",
    "Presiden",
];
// Fase A = tokoh masyarakat, B = birokrasi wilayah, C = pemimpin politik.
const TIER_CFG = [
    { f: "A", term: 36, staff: 0, naik: "Musyawarah Warga RW", syarat: "1 periode · Per ≥65 · Kas surplus · dukungan 2 RT" },
    { f: "A", term: 36, staff: 0, naik: "Musyawarah RW", syarat: "1 krisis tertangani · Integritas >60 · jaringan RT" },
    { f: "B", term: 36, staff: 1, naik: "Pilkades / Penunjukan", syarat: "Integritas >60 · jaringan birokrasi" },
    { f: "B", term: 36, staff: 1, naik: "Promosi Kepala Daerah", syarat: "Ksj ≥70 · program unggulan · audit bersih" },
    { f: "C", term: 24, staff: 2, naik: "Pilkada", syarat: "Modal politik · koalisi ≥20% DPRD atau independen" },
    { f: "C", term: 24, staff: 3, naik: "Pilgub", syarat: "1 periode sukses · Ekonomi & Stb >70 · media provinsi" },
    { f: "C", term: 24, staff: 4, naik: "Pilpres", syarat: "Tokoh nasional · 2 prestasi ikonik · koalisi · Cawapres" },
];

const REG = [
    ["Kota Metropolitan", [3, 2, 4, 2, 0]],
    ["Kabupaten Agraris", [2, 2, 3, 4, 0]],
    ["Wilayah Pesisir", [3, 3, 2, 2, 0]],
];

// Tipe bawahan: efek pasif per giliran [Per, Kas, Stb, Ksj, Itg].
const STAFF = [
    { ty: "Teknokrat", d: [-1, 0, 0, 2, 0], info: "Efektif infra, kaku, sering memicu protes" },
    { ty: "Penjilat", d: [0, 0, 2, 0, 0], info: "Loyal 100%, kompetensi rendah, rawan korupsi" },
    { ty: "Populis", d: [2, -1, 0, 0, 0], info: "Jago meredam demo, lemah merencanakan anggaran" },
];
const POS = ["Sekretaris", "Kepala Dinas", "Keuangan", "Hukum", "Kominfo"];
const NAMES = ["Budi", "Sari", "Agus", "Dewi", "Rudi", "Wulan", "Joko", "Rina", "Tono", "Yanti"];
const SECT = ["Infrastruktur", "Bansos", "Keamanan", "Gaji pegawai"];

const JANJI = [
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

/* Debat pemilu dihapus - mode singleplayer. */

const O = (l, t, k, s, w) => ({ l, e: [t, k, s, w] });
const E = (h, ...o) => ({ h, o });

/* ---------- Bank kejadian per jabatan ---------- */
const TIER_EV = [
    [
        // RT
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
        // RW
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
        // Lurah / Kades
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
        // Camat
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
        // Wali Kota / Bupati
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
        // Gubernur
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
        // Presiden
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

const SHARED = [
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

/* ---------- Aspirasi warga & instruksi atasan ---------- */
const REPORTS = [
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

const INSTR = [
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

/* Mode singleplayer: tanpa bot dan fase pemilu kompetitif. */
const BADGES = [
    { id: "bersih", n: "Bersih & Berintegritas", c: (p) => p.s[4] >= 80 },
    { id: "blusukan", n: "Jago Blusukan", c: (p) => p.s[0] >= 80 },
    { id: "infra", n: "Tukang Aspal", c: (p) => p.s[3] >= 80 },
    { id: "licik", n: "Penakluk Politik Licik", c: (p, w) => w === 0 && p.assets.sosial >= 6 },
    { id: "nasional", n: "Tokoh Nasional", c: (p, w, lv) => w === 0 && lv.tier >= 6 },
];

/* ---------- Campaign levels (handcrafted 1-100, 101+ generator) ---------- */
const LEVELS = [
  {
    "id": 1,
    "tier": 0,
    "reg": 0,
    "name": "Redakan parkir liar dan got mampet",
    "objective": "Redakan parkir liar dan got mampet",
    "start": [
      46,
      53,
      50,
      52,
      71
    ],
    "drift": [
      3,
      2,
      4,
      2,
      1
    ],
    "missions": [
      {
        "i": 0,
        "v": 51
      },
      {
        "i": 3,
        "v": 50
      }
    ],
    "term": 30,
    "gov": 24,
    "eventBias": 0,
    "reportBias": 0,
    "instrEvery": 8,
    "janjiPick": [
      0,
      3,
      6
    ]
  },
  {
    "id": 2,
    "tier": 0,
    "reg": 1,
    "name": "Jaga bansos tepat sasaran",
    "objective": "Jaga bansos tepat sasaran",
    "start": [
      46,
      49,
      50,
      49,
      73
    ],
    "drift": [
      2,
      2,
      3,
      4,
      1
    ],
    "missions": [
      {
        "i": 0,
        "v": 54
      },
      {
        "i": 1,
        "v": 48
      }
    ],
    "term": 30,
    "gov": 24,
    "eventBias": 1,
    "reportBias": 1,
    "instrEvery": 8,
    "janjiPick": [
      1,
      4,
      7
    ]
  },
  {
    "id": 3,
    "tier": 0,
    "reg": 2,
    "name": "Rapikan ronda dan keamanan gang",
    "objective": "Rapikan ronda dan keamanan gang",
    "start": [
      51,
      54,
      49,
      47,
      75
    ],
    "drift": [
      3,
      3,
      2,
      2,
      1
    ],
    "missions": [
      {
        "i": 2,
        "v": 49
      },
      {
        "i": 3,
        "v": 51
      }
    ],
    "term": 30,
    "gov": 24,
    "eventBias": 2,
    "reportBias": 2,
    "instrEvery": 8,
    "janjiPick": [
      2,
      5,
      8
    ]
  },
  {
    "id": 4,
    "tier": 0,
    "reg": 0,
    "name": "Tenangkan konflik hajatan warga",
    "objective": "Tenangkan konflik hajatan warga",
    "start": [
      46,
      50,
      47,
      52,
      68
    ],
    "drift": [
      3,
      2,
      4,
      2,
      1
    ],
    "missions": [
      {
        "i": 4,
        "v": 59
      },
      {
        "i": 0,
        "v": 54
      }
    ],
    "term": 30,
    "gov": 24,
    "eventBias": 3,
    "reportBias": 3,
    "instrEvery": 8,
    "janjiPick": [
      3,
      6,
      9
    ]
  },
  {
    "id": 5,
    "tier": 0,
    "reg": 1,
    "name": "Bangun kas RT tanpa memicu protes",
    "objective": "Bangun kas RT tanpa memicu protes",
    "start": [
      51,
      53,
      52,
      46,
      70
    ],
    "drift": [
      2,
      2,
      3,
      4,
      1
    ],
    "missions": [
      {
        "i": 3,
        "v": 56
      },
      {
        "i": 1,
        "v": 52
      }
    ],
    "term": 30,
    "gov": 24,
    "eventBias": 4,
    "reportBias": 0,
    "instrEvery": 8,
    "janjiPick": [
      4,
      7,
      0
    ]
  },
  {
    "id": 6,
    "tier": 0,
    "reg": 2,
    "name": "Selesaikan komplain sampah lingkungan",
    "objective": "Selesaikan komplain sampah lingkungan",
    "start": [
      51,
      55,
      55,
      47,
      74
    ],
    "drift": [
      3,
      3,
      2,
      2,
      1
    ],
    "missions": [
      {
        "i": 0,
        "v": 47
      },
      {
        "i": 3,
        "v": 54
      }
    ],
    "term": 30,
    "gov": 24,
    "eventBias": 5,
    "reportBias": 1,
    "instrEvery": 8,
    "janjiPick": [
      5,
      8,
      1
    ]
  },
  {
    "id": 7,
    "tier": 0,
    "reg": 0,
    "name": "Stabilkan iuran dan layanan dasar",
    "objective": "Stabilkan iuran dan layanan dasar",
    "start": [
      46,
      50,
      47,
      45,
      67
    ],
    "drift": [
      4,
      3,
      5,
      3,
      1
    ],
    "missions": [
      {
        "i": 0,
        "v": 57
      },
      {
        "i": 1,
        "v": 47
      }
    ],
    "term": 30,
    "gov": 24,
    "eventBias": 0,
    "reportBias": 2,
    "instrEvery": 8,
    "janjiPick": [
      6,
      9,
      2
    ]
  },
  {
    "id": 8,
    "tier": 0,
    "reg": 1,
    "name": "Atasi cemburu sosial antar warga",
    "objective": "Atasi cemburu sosial antar warga",
    "start": [
      45,
      49,
      50,
      55,
      68
    ],
    "drift": [
      3,
      3,
      4,
      5,
      1
    ],
    "missions": [
      {
        "i": 2,
        "v": 58
      },
      {
        "i": 3,
        "v": 51
      }
    ],
    "term": 30,
    "gov": 24,
    "eventBias": 1,
    "reportBias": 3,
    "instrEvery": 8,
    "janjiPick": [
      7,
      0,
      3
    ]
  },
  {
    "id": 9,
    "tier": 0,
    "reg": 2,
    "name": "Tertibkan parkir ambulans",
    "objective": "Tertibkan parkir ambulans",
    "start": [
      48,
      51,
      54,
      45,
      68
    ],
    "drift": [
      4,
      4,
      3,
      3,
      1
    ],
    "missions": [
      {
        "i": 4,
        "v": 65
      },
      {
        "i": 0,
        "v": 56
      }
    ],
    "term": 30,
    "gov": 24,
    "eventBias": 2,
    "reportBias": 0,
    "instrEvery": 8,
    "janjiPick": [
      8,
      1,
      4
    ]
  },
  {
    "id": 10,
    "tier": 0,
    "reg": 0,
    "name": "Perbaiki drainase sebelum hujan",
    "objective": "Perbaiki drainase sebelum hujan",
    "start": [
      48,
      50,
      45,
      54,
      67
    ],
    "drift": [
      4,
      3,
      5,
      3,
      1
    ],
    "missions": [
      {
        "i": 3,
        "v": 56
      },
      {
        "i": 1,
        "v": 54
      }
    ],
    "term": 30,
    "gov": 24,
    "eventBias": 3,
    "reportBias": 1,
    "instrEvery": 8,
    "janjiPick": [
      9,
      2,
      5
    ]
  },
  {
    "id": 11,
    "tier": 0,
    "reg": 1,
    "name": "Jaga kepercayaan lewat musyawarah",
    "objective": "Jaga kepercayaan lewat musyawarah",
    "start": [
      50,
      45,
      54,
      47,
      69
    ],
    "drift": [
      3,
      3,
      4,
      5,
      1
    ],
    "missions": [
      {
        "i": 0,
        "v": 52
      },
      {
        "i": 3,
        "v": 57
      }
    ],
    "term": 30,
    "gov": 24,
    "eventBias": 4,
    "reportBias": 2,
    "instrEvery": 8,
    "janjiPick": [
      0,
      3,
      6
    ]
  },
  {
    "id": 12,
    "tier": 0,
    "reg": 2,
    "name": "Amankan kas dan integritas RT",
    "objective": "Amankan kas dan integritas RT",
    "start": [
      45,
      47,
      52,
      47,
      73
    ],
    "drift": [
      4,
      4,
      3,
      3,
      1
    ],
    "missions": [
      {
        "i": 0,
        "v": 56
      },
      {
        "i": 1,
        "v": 56
      }
    ],
    "term": 30,
    "gov": 24,
    "eventBias": 5,
    "reportBias": 3,
    "instrEvery": 8,
    "janjiPick": [
      1,
      4,
      7
    ]
  },
  {
    "id": 13,
    "tier": 0,
    "reg": 0,
    "name": "Tingkatkan kesejahteraan blok rawan",
    "objective": "Tingkatkan kesejahteraan blok rawan",
    "start": [
      52,
      55,
      49,
      48,
      71
    ],
    "drift": [
      4,
      3,
      5,
      3,
      1
    ],
    "missions": [
      {
        "i": 2,
        "v": 59
      },
      {
        "i": 3,
        "v": 58
      }
    ],
    "term": 30,
    "gov": 24,
    "eventBias": 0,
    "reportBias": 0,
    "instrEvery": 8,
    "janjiPick": [
      2,
      5,
      8
    ]
  },
  {
    "id": 14,
    "tier": 0,
    "reg": 1,
    "name": "Lulus musyawarah warga RW",
    "objective": "Lulus musyawarah warga RW",
    "start": [
      50,
      52,
      54,
      45,
      71
    ],
    "drift": [
      3,
      3,
      4,
      5,
      1
    ],
    "missions": [
      {
        "i": 4,
        "v": 68
      },
      {
        "i": 0,
        "v": 54
      }
    ],
    "term": 30,
    "gov": 24,
    "eventBias": 1,
    "reportBias": 1,
    "instrEvery": 8,
    "janjiPick": [
      3,
      6,
      9
    ]
  },
  {
    "id": 15,
    "tier": 1,
    "reg": 0,
    "name": "Mediasi sengketa batas RT",
    "objective": "Mediasi sengketa batas RT",
    "start": [
      49,
      55,
      48,
      50,
      67
    ],
    "drift": [
      3,
      2,
      4,
      2,
      1
    ],
    "missions": [
      {
        "i": 0,
        "v": 49
      },
      {
        "i": 1,
        "v": 49
      }
    ],
    "term": 30,
    "gov": 24,
    "eventBias": 3,
    "reportBias": 2,
    "instrEvery": 8,
    "janjiPick": [
      0,
      3,
      6
    ]
  },
  {
    "id": 16,
    "tier": 1,
    "reg": 1,
    "name": "Aktifkan ronda dan CCTV warga",
    "objective": "Aktifkan ronda dan CCTV warga",
    "start": [
      54,
      49,
      47,
      46,
      75
    ],
    "drift": [
      2,
      2,
      3,
      4,
      1
    ],
    "missions": [
      {
        "i": 2,
        "v": 54
      },
      {
        "i": 3,
        "v": 53
      }
    ],
    "term": 30,
    "gov": 24,
    "eventBias": 4,
    "reportBias": 3,
    "instrEvery": 8,
    "janjiPick": [
      1,
      4,
      7
    ]
  },
  {
    "id": 17,
    "tier": 1,
    "reg": 2,
    "name": "Kelola dana 17-an secara transparan",
    "objective": "Kelola dana 17-an secara transparan",
    "start": [
      50,
      54,
      45,
      51,
      70
    ],
    "drift": [
      3,
      3,
      2,
      2,
      1
    ],
    "missions": [
      {
        "i": 4,
        "v": 58
      },
      {
        "i": 0,
        "v": 52
      }
    ],
    "term": 30,
    "gov": 24,
    "eventBias": 5,
    "reportBias": 0,
    "instrEvery": 8,
    "janjiPick": [
      2,
      5,
      8
    ]
  },
  {
    "id": 18,
    "tier": 1,
    "reg": 0,
    "name": "Satukan karang taruna dan senior",
    "objective": "Satukan karang taruna dan senior",
    "start": [
      49,
      54,
      50,
      46,
      74
    ],
    "drift": [
      3,
      2,
      4,
      2,
      1
    ],
    "missions": [
      {
        "i": 3,
        "v": 54
      },
      {
        "i": 1,
        "v": 55
      }
    ],
    "term": 30,
    "gov": 24,
    "eventBias": 0,
    "reportBias": 1,
    "instrEvery": 8,
    "janjiPick": [
      3,
      6,
      9
    ]
  },
  {
    "id": 19,
    "tier": 1,
    "reg": 1,
    "name": "Atur pembagian air musim kering",
    "objective": "Atur pembagian air musim kering",
    "start": [
      45,
      54,
      50,
      48,
      74
    ],
    "drift": [
      2,
      2,
      3,
      4,
      1
    ],
    "missions": [
      {
        "i": 0,
        "v": 52
      },
      {
        "i": 3,
        "v": 52
      }
    ],
    "term": 30,
    "gov": 24,
    "eventBias": 1,
    "reportBias": 2,
    "instrEvery": 8,
    "janjiPick": [
      4,
      7,
      0
    ]
  },
  {
    "id": 20,
    "tier": 1,
    "reg": 2,
    "name": "Rapikan proposal dana lingkungan",
    "objective": "Rapikan proposal dana lingkungan",
    "start": [
      45,
      49,
      48,
      54,
      75
    ],
    "drift": [
      4,
      4,
      3,
      3,
      1
    ],
    "missions": [
      {
        "i": 0,
        "v": 55
      },
      {
        "i": 1,
        "v": 51
      }
    ],
    "term": 30,
    "gov": 24,
    "eventBias": 2,
    "reportBias": 3,
    "instrEvery": 8,
    "janjiPick": [
      5,
      8,
      1
    ]
  },
  {
    "id": 21,
    "tier": 1,
    "reg": 0,
    "name": "Koordinasi dua RT rawan konflik",
    "objective": "Koordinasi dua RT rawan konflik",
    "start": [
      55,
      54,
      52,
      51,
      69
    ],
    "drift": [
      4,
      3,
      5,
      3,
      1
    ],
    "missions": [
      {
        "i": 2,
        "v": 57
      },
      {
        "i": 3,
        "v": 56
      }
    ],
    "term": 30,
    "gov": 24,
    "eventBias": 3,
    "reportBias": 0,
    "instrEvery": 8,
    "janjiPick": [
      6,
      9,
      2
    ]
  },
  {
    "id": 22,
    "tier": 1,
    "reg": 1,
    "name": "Jaga stabilitas antar blok",
    "objective": "Jaga stabilitas antar blok",
    "start": [
      52,
      50,
      47,
      49,
      75
    ],
    "drift": [
      3,
      3,
      4,
      5,
      1
    ],
    "missions": [
      {
        "i": 4,
        "v": 63
      },
      {
        "i": 0,
        "v": 59
      }
    ],
    "term": 30,
    "gov": 24,
    "eventBias": 4,
    "reportBias": 1,
    "instrEvery": 8,
    "janjiPick": [
      7,
      0,
      3
    ]
  },
  {
    "id": 23,
    "tier": 1,
    "reg": 2,
    "name": "Bangun jaringan RT yang kompak",
    "objective": "Bangun jaringan RT yang kompak",
    "start": [
      54,
      47,
      51,
      52,
      75
    ],
    "drift": [
      4,
      4,
      3,
      3,
      1
    ],
    "missions": [
      {
        "i": 3,
        "v": 55
      },
      {
        "i": 1,
        "v": 56
      }
    ],
    "term": 30,
    "gov": 24,
    "eventBias": 5,
    "reportBias": 2,
    "instrEvery": 8,
    "janjiPick": [
      8,
      1,
      4
    ]
  },
  {
    "id": 24,
    "tier": 1,
    "reg": 0,
    "name": "Tingkatkan layanan warga RW",
    "objective": "Tingkatkan layanan warga RW",
    "start": [
      47,
      49,
      50,
      47,
      75
    ],
    "drift": [
      4,
      3,
      5,
      3,
      1
    ],
    "missions": [
      {
        "i": 0,
        "v": 56
      },
      {
        "i": 3,
        "v": 54
      }
    ],
    "term": 30,
    "gov": 24,
    "eventBias": 0,
    "reportBias": 3,
    "instrEvery": 8,
    "janjiPick": [
      9,
      2,
      5
    ]
  },
  {
    "id": 25,
    "tier": 1,
    "reg": 1,
    "name": "Kendalikan kas kegiatan warga",
    "objective": "Kendalikan kas kegiatan warga",
    "start": [
      49,
      53,
      53,
      51,
      75
    ],
    "drift": [
      3,
      3,
      4,
      5,
      1
    ],
    "missions": [
      {
        "i": 0,
        "v": 60
      },
      {
        "i": 1,
        "v": 58
      }
    ],
    "term": 30,
    "gov": 24,
    "eventBias": 1,
    "reportBias": 0,
    "instrEvery": 8,
    "janjiPick": [
      0,
      3,
      6
    ]
  },
  {
    "id": 26,
    "tier": 1,
    "reg": 2,
    "name": "Selesaikan krisis ronda malam",
    "objective": "Selesaikan krisis ronda malam",
    "start": [
      50,
      53,
      55,
      55,
      74
    ],
    "drift": [
      4,
      4,
      3,
      3,
      1
    ],
    "missions": [
      {
        "i": 2,
        "v": 57
      },
      {
        "i": 3,
        "v": 57
      }
    ],
    "term": 30,
    "gov": 24,
    "eventBias": 2,
    "reportBias": 1,
    "instrEvery": 8,
    "janjiPick": [
      1,
      4,
      7
    ]
  },
  {
    "id": 27,
    "tier": 1,
    "reg": 0,
    "name": "Perkuat integritas pengurus RW",
    "objective": "Perkuat integritas pengurus RW",
    "start": [
      48,
      46,
      47,
      50,
      69
    ],
    "drift": [
      4,
      3,
      5,
      3,
      1
    ],
    "missions": [
      {
        "i": 4,
        "v": 61
      },
      {
        "i": 0,
        "v": 58
      }
    ],
    "term": 30,
    "gov": 24,
    "eventBias": 3,
    "reportBias": 2,
    "instrEvery": 8,
    "janjiPick": [
      2,
      5,
      8
    ]
  },
  {
    "id": 28,
    "tier": 1,
    "reg": 1,
    "name": "Lulus musyawarah RW",
    "objective": "Lulus musyawarah RW",
    "start": [
      45,
      53,
      46,
      46,
      73
    ],
    "drift": [
      3,
      3,
      4,
      5,
      1
    ],
    "missions": [
      {
        "i": 3,
        "v": 63
      },
      {
        "i": 1,
        "v": 61
      }
    ],
    "term": 30,
    "gov": 24,
    "eventBias": 4,
    "reportBias": 3,
    "instrEvery": 8,
    "janjiPick": [
      3,
      6,
      9
    ]
  },
  {
    "id": 29,
    "tier": 2,
    "reg": 0,
    "name": "Tangani banjir lokal kelurahan",
    "objective": "Tangani banjir lokal kelurahan",
    "start": [
      55,
      52,
      45,
      48,
      67
    ],
    "drift": [
      3,
      2,
      4,
      2,
      1
    ],
    "missions": [
      {
        "i": 2,
        "v": 52
      },
      {
        "i": 3,
        "v": 56
      }
    ],
    "term": 30,
    "gov": 24,
    "eventBias": 0,
    "reportBias": 0,
    "instrEvery": 6,
    "janjiPick": [
      0,
      3,
      6
    ]
  },
  {
    "id": 30,
    "tier": 2,
    "reg": 1,
    "name": "Tertibkan PKL tanpa rusuh",
    "objective": "Tertibkan PKL tanpa rusuh",
    "start": [
      52,
      50,
      55,
      47,
      68
    ],
    "drift": [
      2,
      2,
      3,
      4,
      1
    ],
    "missions": [
      {
        "i": 4,
        "v": 57
      },
      {
        "i": 0,
        "v": 53
      }
    ],
    "term": 30,
    "gov": 24,
    "eventBias": 1,
    "reportBias": 1,
    "instrEvery": 6,
    "janjiPick": [
      1,
      4,
      7
    ]
  },
  {
    "id": 31,
    "tier": 2,
    "reg": 2,
    "name": "Bersihkan pungli layanan KTP",
    "objective": "Bersihkan pungli layanan KTP",
    "start": [
      46,
      54,
      50,
      53,
      70
    ],
    "drift": [
      3,
      3,
      2,
      2,
      1
    ],
    "missions": [
      {
        "i": 3,
        "v": 54
      },
      {
        "i": 1,
        "v": 52
      }
    ],
    "term": 30,
    "gov": 24,
    "eventBias": 2,
    "reportBias": 2,
    "instrEvery": 6,
    "janjiPick": [
      2,
      5,
      8
    ]
  },
  {
    "id": 32,
    "tier": 2,
    "reg": 0,
    "name": "Buka transparansi Dana Desa",
    "objective": "Buka transparansi Dana Desa",
    "start": [
      47,
      52,
      52,
      48,
      75
    ],
    "drift": [
      3,
      2,
      4,
      2,
      1
    ],
    "missions": [
      {
        "i": 0,
        "v": 48
      },
      {
        "i": 3,
        "v": 52
      }
    ],
    "term": 30,
    "gov": 24,
    "eventBias": 3,
    "reportBias": 3,
    "instrEvery": 6,
    "janjiPick": [
      3,
      6,
      9
    ]
  },
  {
    "id": 33,
    "tier": 2,
    "reg": 1,
    "name": "Audit menara BTS bermasalah",
    "objective": "Audit menara BTS bermasalah",
    "start": [
      49,
      48,
      50,
      53,
      69
    ],
    "drift": [
      3,
      3,
      4,
      5,
      1
    ],
    "missions": [
      {
        "i": 0,
        "v": 58
      },
      {
        "i": 1,
        "v": 54
      }
    ],
    "term": 30,
    "gov": 24,
    "eventBias": 4,
    "reportBias": 0,
    "instrEvery": 6,
    "janjiPick": [
      4,
      7,
      0
    ]
  },
  {
    "id": 34,
    "tier": 2,
    "reg": 2,
    "name": "Percepat surat domisili warga",
    "objective": "Percepat surat domisili warga",
    "start": [
      55,
      50,
      52,
      47,
      75
    ],
    "drift": [
      4,
      4,
      3,
      3,
      1
    ],
    "missions": [
      {
        "i": 2,
        "v": 59
      },
      {
        "i": 3,
        "v": 59
      }
    ],
    "term": 30,
    "gov": 24,
    "eventBias": 5,
    "reportBias": 1,
    "instrEvery": 6,
    "janjiPick": [
      5,
      8,
      1
    ]
  },
  {
    "id": 35,
    "tier": 2,
    "reg": 0,
    "name": "Perbaiki saluran dan posko",
    "objective": "Perbaiki saluran dan posko",
    "start": [
      53,
      46,
      51,
      45,
      75
    ],
    "drift": [
      4,
      3,
      5,
      3,
      1
    ],
    "missions": [
      {
        "i": 4,
        "v": 60
      },
      {
        "i": 0,
        "v": 54
      }
    ],
    "term": 30,
    "gov": 24,
    "eventBias": 0,
    "reportBias": 2,
    "instrEvery": 6,
    "janjiPick": [
      6,
      9,
      2
    ]
  },
  {
    "id": 36,
    "tier": 2,
    "reg": 1,
    "name": "Seimbangkan pedagang dan trotoar",
    "objective": "Seimbangkan pedagang dan trotoar",
    "start": [
      49,
      53,
      46,
      51,
      68
    ],
    "drift": [
      3,
      3,
      4,
      5,
      1
    ],
    "missions": [
      {
        "i": 3,
        "v": 64
      },
      {
        "i": 1,
        "v": 55
      }
    ],
    "term": 30,
    "gov": 24,
    "eventBias": 1,
    "reportBias": 3,
    "instrEvery": 6,
    "janjiPick": [
      7,
      0,
      3
    ]
  },
  {
    "id": 37,
    "tier": 2,
    "reg": 2,
    "name": "Bangun layanan publik cepat",
    "objective": "Bangun layanan publik cepat",
    "start": [
      45,
      52,
      51,
      46,
      67
    ],
    "drift": [
      4,
      4,
      3,
      3,
      1
    ],
    "missions": [
      {
        "i": 0,
        "v": 50
      },
      {
        "i": 3,
        "v": 51
      }
    ],
    "term": 30,
    "gov": 24,
    "eventBias": 2,
    "reportBias": 0,
    "instrEvery": 6,
    "janjiPick": [
      8,
      1,
      4
    ]
  },
  {
    "id": 38,
    "tier": 2,
    "reg": 0,
    "name": "Jaga integritas loket layanan",
    "objective": "Jaga integritas loket layanan",
    "start": [
      49,
      49,
      55,
      50,
      75
    ],
    "drift": [
      4,
      3,
      5,
      3,
      1
    ],
    "missions": [
      {
        "i": 0,
        "v": 60
      },
      {
        "i": 1,
        "v": 57
      }
    ],
    "term": 30,
    "gov": 24,
    "eventBias": 3,
    "reportBias": 1,
    "instrEvery": 6,
    "janjiPick": [
      9,
      2,
      5
    ]
  },
  {
    "id": 39,
    "tier": 2,
    "reg": 1,
    "name": "Tingkatkan kesejahteraan warga",
    "objective": "Tingkatkan kesejahteraan warga",
    "start": [
      48,
      49,
      55,
      46,
      72
    ],
    "drift": [
      3,
      3,
      4,
      5,
      1
    ],
    "missions": [
      {
        "i": 2,
        "v": 59
      },
      {
        "i": 3,
        "v": 54
      }
    ],
    "term": 30,
    "gov": 24,
    "eventBias": 4,
    "reportBias": 2,
    "instrEvery": 6,
    "janjiPick": [
      0,
      3,
      6
    ]
  },
  {
    "id": 40,
    "tier": 2,
    "reg": 2,
    "name": "Stabilkan wilayah padat",
    "objective": "Stabilkan wilayah padat",
    "start": [
      48,
      45,
      55,
      49,
      75
    ],
    "drift": [
      4,
      4,
      3,
      3,
      1
    ],
    "missions": [
      {
        "i": 4,
        "v": 67
      },
      {
        "i": 0,
        "v": 59
      }
    ],
    "term": 30,
    "gov": 24,
    "eventBias": 5,
    "reportBias": 3,
    "instrEvery": 6,
    "janjiPick": [
      1,
      4,
      7
    ]
  },
  {
    "id": 41,
    "tier": 2,
    "reg": 0,
    "name": "Kelola keluhan layanan harian",
    "objective": "Kelola keluhan layanan harian",
    "start": [
      45,
      52,
      47,
      45,
      74
    ],
    "drift": [
      4,
      3,
      5,
      3,
      1
    ],
    "missions": [
      {
        "i": 3,
        "v": 60
      },
      {
        "i": 1,
        "v": 59
      }
    ],
    "term": 30,
    "gov": 24,
    "eventBias": 0,
    "reportBias": 0,
    "instrEvery": 6,
    "janjiPick": [
      2,
      5,
      8
    ]
  },
  {
    "id": 42,
    "tier": 2,
    "reg": 1,
    "name": "Siap Pilkades/Penunjukan",
    "objective": "Siap Pilkades/Penunjukan",
    "start": [
      52,
      49,
      49,
      45,
      70
    ],
    "drift": [
      3,
      3,
      4,
      5,
      1
    ],
    "missions": [
      {
        "i": 0,
        "v": 58
      },
      {
        "i": 3,
        "v": 54
      }
    ],
    "term": 30,
    "gov": 24,
    "eventBias": 1,
    "reportBias": 1,
    "instrEvery": 6,
    "janjiPick": [
      3,
      6,
      9
    ]
  },
  {
    "id": 43,
    "tier": 3,
    "reg": 0,
    "name": "Urai macet pasar kecamatan",
    "objective": "Urai macet pasar kecamatan",
    "start": [
      54,
      46,
      48,
      47,
      68
    ],
    "drift": [
      3,
      2,
      4,
      2,
      1
    ],
    "missions": [
      {
        "i": 4,
        "v": 61
      },
      {
        "i": 0,
        "v": 54
      }
    ],
    "term": 30,
    "gov": 24,
    "eventBias": 3,
    "reportBias": 2,
    "instrEvery": 6,
    "janjiPick": [
      0,
      3,
      6
    ]
  },
  {
    "id": 44,
    "tier": 3,
    "reg": 1,
    "name": "Audit sengketa izin bangunan",
    "objective": "Audit sengketa izin bangunan",
    "start": [
      53,
      55,
      45,
      49,
      69
    ],
    "drift": [
      2,
      2,
      3,
      4,
      1
    ],
    "missions": [
      {
        "i": 3,
        "v": 54
      },
      {
        "i": 1,
        "v": 58
      }
    ],
    "term": 30,
    "gov": 24,
    "eventBias": 4,
    "reportBias": 3,
    "instrEvery": 6,
    "janjiPick": [
      1,
      4,
      7
    ]
  },
  {
    "id": 45,
    "tier": 3,
    "reg": 2,
    "name": "Amankan bantuan bencana tepat sasaran",
    "objective": "Amankan bantuan bencana tepat sasaran",
    "start": [
      55,
      47,
      54,
      55,
      75
    ],
    "drift": [
      4,
      4,
      3,
      3,
      1
    ],
    "missions": [
      {
        "i": 0,
        "v": 55
      },
      {
        "i": 3,
        "v": 50
      }
    ],
    "term": 30,
    "gov": 24,
    "eventBias": 5,
    "reportBias": 0,
    "instrEvery": 6,
    "janjiPick": [
      2,
      5,
      8
    ]
  },
  {
    "id": 46,
    "tier": 3,
    "reg": 0,
    "name": "Atur konflik air irigasi desa",
    "objective": "Atur konflik air irigasi desa",
    "start": [
      48,
      48,
      49,
      55,
      75
    ],
    "drift": [
      4,
      3,
      5,
      3,
      1
    ],
    "missions": [
      {
        "i": 0,
        "v": 52
      },
      {
        "i": 1,
        "v": 51
      }
    ],
    "term": 30,
    "gov": 24,
    "eventBias": 0,
    "reportBias": 1,
    "instrEvery": 6,
    "janjiPick": [
      3,
      6,
      9
    ]
  },
  {
    "id": 47,
    "tier": 3,
    "reg": 1,
    "name": "Serap anggaran dengan proyek nyata",
    "objective": "Serap anggaran dengan proyek nyata",
    "start": [
      50,
      55,
      52,
      49,
      73
    ],
    "drift": [
      3,
      3,
      4,
      5,
      1
    ],
    "missions": [
      {
        "i": 2,
        "v": 52
      },
      {
        "i": 3,
        "v": 55
      }
    ],
    "term": 30,
    "gov": 24,
    "eventBias": 1,
    "reportBias": 2,
    "instrEvery": 6,
    "janjiPick": [
      4,
      7,
      0
    ]
  },
  {
    "id": 48,
    "tier": 3,
    "reg": 2,
    "name": "Mediasi warga vs investor lahan",
    "objective": "Mediasi warga vs investor lahan",
    "start": [
      52,
      54,
      50,
      47,
      69
    ],
    "drift": [
      4,
      4,
      3,
      3,
      1
    ],
    "missions": [
      {
        "i": 4,
        "v": 69
      },
      {
        "i": 0,
        "v": 56
      }
    ],
    "term": 30,
    "gov": 24,
    "eventBias": 2,
    "reportBias": 3,
    "instrEvery": 6,
    "janjiPick": [
      5,
      8,
      1
    ]
  },
  {
    "id": 49,
    "tier": 3,
    "reg": 0,
    "name": "Koordinasi lurah/desa rawan",
    "objective": "Koordinasi lurah/desa rawan",
    "start": [
      53,
      53,
      54,
      50,
      71
    ],
    "drift": [
      4,
      3,
      5,
      3,
      1
    ],
    "missions": [
      {
        "i": 3,
        "v": 62
      },
      {
        "i": 1,
        "v": 57
      }
    ],
    "term": 30,
    "gov": 24,
    "eventBias": 3,
    "reportBias": 0,
    "instrEvery": 6,
    "janjiPick": [
      6,
      9,
      2
    ]
  },
  {
    "id": 50,
    "tier": 3,
    "reg": 1,
    "name": "Jaga stabilitas lintas desa",
    "objective": "Jaga stabilitas lintas desa",
    "start": [
      54,
      54,
      50,
      49,
      72
    ],
    "drift": [
      3,
      3,
      4,
      5,
      1
    ],
    "missions": [
      {
        "i": 0,
        "v": 53
      },
      {
        "i": 3,
        "v": 55
      }
    ],
    "term": 30,
    "gov": 24,
    "eventBias": 4,
    "reportBias": 1,
    "instrEvery": 6,
    "janjiPick": [
      7,
      0,
      3
    ]
  },
  {
    "id": 51,
    "tier": 3,
    "reg": 2,
    "name": "Percepat layanan perizinan",
    "objective": "Percepat layanan perizinan",
    "start": [
      52,
      50,
      49,
      47,
      75
    ],
    "drift": [
      4,
      4,
      3,
      3,
      1
    ],
    "missions": [
      {
        "i": 0,
        "v": 60
      },
      {
        "i": 1,
        "v": 54
      }
    ],
    "term": 30,
    "gov": 24,
    "eventBias": 5,
    "reportBias": 2,
    "instrEvery": 6,
    "janjiPick": [
      8,
      1,
      4
    ]
  },
  {
    "id": 52,
    "tier": 3,
    "reg": 0,
    "name": "Kendalikan risiko bencana",
    "objective": "Kendalikan risiko bencana",
    "start": [
      47,
      50,
      45,
      46,
      74
    ],
    "drift": [
      4,
      3,
      5,
      3,
      1
    ],
    "missions": [
      {
        "i": 2,
        "v": 55
      },
      {
        "i": 3,
        "v": 62
      }
    ],
    "term": 30,
    "gov": 24,
    "eventBias": 0,
    "reportBias": 3,
    "instrEvery": 6,
    "janjiPick": [
      9,
      2,
      5
    ]
  },
  {
    "id": 53,
    "tier": 3,
    "reg": 1,
    "name": "Bangun kinerja kecamatan",
    "objective": "Bangun kinerja kecamatan",
    "start": [
      52,
      50,
      52,
      53,
      70
    ],
    "drift": [
      3,
      3,
      4,
      5,
      1
    ],
    "missions": [
      {
        "i": 4,
        "v": 71
      },
      {
        "i": 0,
        "v": 60
      }
    ],
    "term": 30,
    "gov": 24,
    "eventBias": 1,
    "reportBias": 0,
    "instrEvery": 6,
    "janjiPick": [
      0,
      3,
      6
    ]
  },
  {
    "id": 54,
    "tier": 3,
    "reg": 2,
    "name": "Jaga integritas penyaluran bantuan",
    "objective": "Jaga integritas penyaluran bantuan",
    "start": [
      51,
      47,
      53,
      50,
      75
    ],
    "drift": [
      4,
      4,
      3,
      3,
      1
    ],
    "missions": [
      {
        "i": 3,
        "v": 65
      },
      {
        "i": 1,
        "v": 56
      }
    ],
    "term": 30,
    "gov": 24,
    "eventBias": 2,
    "reportBias": 1,
    "instrEvery": 6,
    "janjiPick": [
      1,
      4,
      7
    ]
  },
  {
    "id": 55,
    "tier": 3,
    "reg": 0,
    "name": "Sinkronkan program kab/kota",
    "objective": "Sinkronkan program kab/kota",
    "start": [
      52,
      45,
      47,
      55,
      67
    ],
    "drift": [
      4,
      3,
      5,
      3,
      2
    ],
    "missions": [
      {
        "i": 0,
        "v": 56
      },
      {
        "i": 3,
        "v": 62
      }
    ],
    "term": 30,
    "gov": 24,
    "eventBias": 3,
    "reportBias": 2,
    "instrEvery": 6,
    "janjiPick": [
      2,
      5,
      8
    ]
  },
  {
    "id": 56,
    "tier": 3,
    "reg": 1,
    "name": "Siap promosi kepala daerah",
    "objective": "Siap promosi kepala daerah",
    "start": [
      49,
      46,
      53,
      54,
      75
    ],
    "drift": [
      3,
      3,
      4,
      5,
      2
    ],
    "missions": [
      {
        "i": 0,
        "v": 59
      },
      {
        "i": 1,
        "v": 61
      }
    ],
    "term": 30,
    "gov": 24,
    "eventBias": 4,
    "reportBias": 3,
    "instrEvery": 6,
    "janjiPick": [
      3,
      6,
      9
    ]
  },
  {
    "id": 57,
    "tier": 4,
    "reg": 0,
    "name": "Negosiasi UMK tanpa chaos",
    "objective": "Negosiasi UMK tanpa chaos",
    "start": [
      47,
      52,
      49,
      48,
      73
    ],
    "drift": [
      3,
      2,
      4,
      2,
      1
    ],
    "missions": [
      {
        "i": 3,
        "v": 54
      },
      {
        "i": 1,
        "v": 56
      }
    ],
    "term": 24,
    "gov": 18,
    "eventBias": 0,
    "reportBias": 0,
    "instrEvery": 6,
    "janjiPick": [
      0,
      3,
      6
    ]
  },
  {
    "id": 58,
    "tier": 4,
    "reg": 1,
    "name": "Perbaiki jalan rusak viral",
    "objective": "Perbaiki jalan rusak viral",
    "start": [
      52,
      48,
      52,
      46,
      67
    ],
    "drift": [
      3,
      3,
      4,
      5,
      1
    ],
    "missions": [
      {
        "i": 0,
        "v": 56
      },
      {
        "i": 3,
        "v": 50
      }
    ],
    "term": 24,
    "gov": 18,
    "eventBias": 1,
    "reportBias": 1,
    "instrEvery": 6,
    "janjiPick": [
      1,
      4,
      7
    ]
  },
  {
    "id": 59,
    "tier": 4,
    "reg": 2,
    "name": "Atasi krisis TPA dan sampah",
    "objective": "Atasi krisis TPA dan sampah",
    "start": [
      48,
      45,
      44,
      51,
      65
    ],
    "drift": [
      4,
      4,
      3,
      3,
      1
    ],
    "missions": [
      {
        "i": 0,
        "v": 59
      },
      {
        "i": 1,
        "v": 53
      }
    ],
    "term": 24,
    "gov": 18,
    "eventBias": 2,
    "reportBias": 2,
    "instrEvery": 6,
    "janjiPick": [
      2,
      5,
      8
    ]
  },
  {
    "id": 60,
    "tier": 4,
    "reg": 0,
    "name": "Tangani demo sopir angkot",
    "objective": "Tangani demo sopir angkot",
    "start": [
      52,
      46,
      52,
      43,
      67
    ],
    "drift": [
      4,
      3,
      5,
      3,
      1
    ],
    "missions": [
      {
        "i": 2,
        "v": 56
      },
      {
        "i": 3,
        "v": 55
      }
    ],
    "term": 24,
    "gov": 18,
    "eventBias": 3,
    "reportBias": 3,
    "instrEvery": 6,
    "janjiPick": [
      3,
      6,
      9
    ]
  },
  {
    "id": 61,
    "tier": 4,
    "reg": 1,
    "name": "Perbaiki irigasi pertanian kota/kab",
    "objective": "Perbaiki irigasi pertanian kota/kab",
    "start": [
      46,
      47,
      50,
      43,
      72
    ],
    "drift": [
      3,
      3,
      4,
      5,
      1
    ],
    "missions": [
      {
        "i": 4,
        "v": 69
      },
      {
        "i": 0,
        "v": 59
      }
    ],
    "term": 24,
    "gov": 18,
    "eventBias": 4,
    "reportBias": 0,
    "instrEvery": 6,
    "janjiPick": [
      4,
      7,
      0
    ]
  },
  {
    "id": 62,
    "tier": 4,
    "reg": 2,
    "name": "Audit limbah pabrik baru",
    "objective": "Audit limbah pabrik baru",
    "start": [
      44,
      52,
      50,
      48,
      65
    ],
    "drift": [
      4,
      4,
      3,
      3,
      1
    ],
    "missions": [
      {
        "i": 3,
        "v": 60
      },
      {
        "i": 1,
        "v": 57
      }
    ],
    "term": 24,
    "gov": 18,
    "eventBias": 5,
    "reportBias": 1,
    "instrEvery": 6,
    "janjiPick": [
      5,
      8,
      1
    ]
  },
  {
    "id": 63,
    "tier": 4,
    "reg": 0,
    "name": "Jaga stabilitas buruh-pengusaha",
    "objective": "Jaga stabilitas buruh-pengusaha",
    "start": [
      52,
      47,
      51,
      48,
      66
    ],
    "drift": [
      4,
      3,
      5,
      3,
      1
    ],
    "missions": [
      {
        "i": 0,
        "v": 53
      },
      {
        "i": 3,
        "v": 58
      }
    ],
    "term": 24,
    "gov": 18,
    "eventBias": 0,
    "reportBias": 2,
    "instrEvery": 6,
    "janjiPick": [
      6,
      9,
      2
    ]
  },
  {
    "id": 64,
    "tier": 4,
    "reg": 1,
    "name": "Pulihkan kepercayaan publik",
    "objective": "Pulihkan kepercayaan publik",
    "start": [
      49,
      50,
      44,
      52,
      69
    ],
    "drift": [
      3,
      3,
      4,
      5,
      1
    ],
    "missions": [
      {
        "i": 0,
        "v": 55
      },
      {
        "i": 1,
        "v": 53
      }
    ],
    "term": 24,
    "gov": 18,
    "eventBias": 1,
    "reportBias": 3,
    "instrEvery": 6,
    "janjiPick": [
      7,
      0,
      3
    ]
  },
  {
    "id": 65,
    "tier": 4,
    "reg": 2,
    "name": "Dorong kesejahteraan warga",
    "objective": "Dorong kesejahteraan warga",
    "start": [
      47,
      52,
      48,
      51,
      68
    ],
    "drift": [
      4,
      4,
      3,
      3,
      1
    ],
    "missions": [
      {
        "i": 2,
        "v": 59
      },
      {
        "i": 3,
        "v": 58
      }
    ],
    "term": 24,
    "gov": 18,
    "eventBias": 2,
    "reportBias": 0,
    "instrEvery": 6,
    "janjiPick": [
      8,
      1,
      4
    ]
  },
  {
    "id": 66,
    "tier": 4,
    "reg": 0,
    "name": "Kendalikan kas daerah",
    "objective": "Kendalikan kas daerah",
    "start": [
      52,
      43,
      47,
      45,
      74
    ],
    "drift": [
      4,
      3,
      5,
      3,
      1
    ],
    "missions": [
      {
        "i": 4,
        "v": 71
      },
      {
        "i": 0,
        "v": 57
      }
    ],
    "term": 24,
    "gov": 18,
    "eventBias": 3,
    "reportBias": 1,
    "instrEvery": 6,
    "janjiPick": [
      9,
      2,
      5
    ]
  },
  {
    "id": 67,
    "tier": 4,
    "reg": 1,
    "name": "Bersihkan layanan perizinan",
    "objective": "Bersihkan layanan perizinan",
    "start": [
      48,
      53,
      43,
      43,
      74
    ],
    "drift": [
      3,
      3,
      4,
      5,
      1
    ],
    "missions": [
      {
        "i": 3,
        "v": 58
      },
      {
        "i": 1,
        "v": 56
      }
    ],
    "term": 24,
    "gov": 18,
    "eventBias": 4,
    "reportBias": 2,
    "instrEvery": 6,
    "janjiPick": [
      0,
      3,
      6
    ]
  },
  {
    "id": 68,
    "tier": 4,
    "reg": 2,
    "name": "Tangani krisis harga lokal",
    "objective": "Tangani krisis harga lokal",
    "start": [
      44,
      45,
      43,
      50,
      66
    ],
    "drift": [
      4,
      4,
      3,
      3,
      2
    ],
    "missions": [
      {
        "i": 0,
        "v": 58
      },
      {
        "i": 3,
        "v": 56
      }
    ],
    "term": 24,
    "gov": 18,
    "eventBias": 5,
    "reportBias": 3,
    "instrEvery": 6,
    "janjiPick": [
      1,
      4,
      7
    ]
  },
  {
    "id": 69,
    "tier": 4,
    "reg": 0,
    "name": "Bangun program unggulan daerah",
    "objective": "Bangun program unggulan daerah",
    "start": [
      45,
      48,
      47,
      47,
      67
    ],
    "drift": [
      4,
      3,
      5,
      3,
      2
    ],
    "missions": [
      {
        "i": 0,
        "v": 63
      },
      {
        "i": 1,
        "v": 59
      }
    ],
    "term": 24,
    "gov": 18,
    "eventBias": 0,
    "reportBias": 0,
    "instrEvery": 6,
    "janjiPick": [
      2,
      5,
      8
    ]
  },
  {
    "id": 70,
    "tier": 4,
    "reg": 1,
    "name": "Lulus audit dan siap Pilgub",
    "objective": "Lulus audit dan siap Pilgub",
    "start": [
      46,
      45,
      48,
      48,
      71
    ],
    "drift": [
      4,
      4,
      5,
      6,
      2
    ],
    "missions": [
      {
        "i": 2,
        "v": 63
      },
      {
        "i": 3,
        "v": 61
      }
    ],
    "term": 24,
    "gov": 18,
    "eventBias": 1,
    "reportBias": 1,
    "instrEvery": 6,
    "janjiPick": [
      3,
      6,
      9
    ]
  },
  {
    "id": 71,
    "tier": 5,
    "reg": 0,
    "name": "Koordinasi banjir kiriman lintas daerah",
    "objective": "Koordinasi banjir kiriman lintas daerah",
    "start": [
      43,
      43,
      43,
      44,
      75
    ],
    "drift": [
      4,
      3,
      5,
      3,
      1
    ],
    "missions": [
      {
        "i": 0,
        "v": 51
      },
      {
        "i": 3,
        "v": 58
      }
    ],
    "term": 24,
    "gov": 18,
    "eventBias": 3,
    "reportBias": 2,
    "instrEvery": 6,
    "janjiPick": [
      0,
      3,
      6
    ]
  },
  {
    "id": 72,
    "tier": 5,
    "reg": 1,
    "name": "Mediasi tambang vs masyarakat adat",
    "objective": "Mediasi tambang vs masyarakat adat",
    "start": [
      46,
      46,
      51,
      49,
      65
    ],
    "drift": [
      3,
      3,
      4,
      5,
      1
    ],
    "missions": [
      {
        "i": 0,
        "v": 56
      },
      {
        "i": 1,
        "v": 58
      }
    ],
    "term": 24,
    "gov": 18,
    "eventBias": 4,
    "reportBias": 3,
    "instrEvery": 6,
    "janjiPick": [
      1,
      4,
      7
    ]
  },
  {
    "id": 73,
    "tier": 5,
    "reg": 2,
    "name": "Redam ancaman pemekaran wilayah",
    "objective": "Redam ancaman pemekaran wilayah",
    "start": [
      50,
      44,
      43,
      50,
      73
    ],
    "drift": [
      4,
      4,
      3,
      3,
      1
    ],
    "missions": [
      {
        "i": 2,
        "v": 53
      },
      {
        "i": 3,
        "v": 53
      }
    ],
    "term": 24,
    "gov": 18,
    "eventBias": 5,
    "reportBias": 0,
    "instrEvery": 6,
    "janjiPick": [
      2,
      5,
      8
    ]
  },
  {
    "id": 74,
    "tier": 5,
    "reg": 0,
    "name": "Lobi anggaran ke pusat dengan bersih",
    "objective": "Lobi anggaran ke pusat dengan bersih",
    "start": [
      53,
      43,
      48,
      51,
      65
    ],
    "drift": [
      4,
      3,
      5,
      3,
      1
    ],
    "missions": [
      {
        "i": 4,
        "v": 66
      },
      {
        "i": 0,
        "v": 59
      }
    ],
    "term": 24,
    "gov": 18,
    "eventBias": 0,
    "reportBias": 1,
    "instrEvery": 6,
    "janjiPick": [
      3,
      6,
      9
    ]
  },
  {
    "id": 75,
    "tier": 5,
    "reg": 1,
    "name": "Perbaiki jalan provinsi strategis",
    "objective": "Perbaiki jalan provinsi strategis",
    "start": [
      47,
      47,
      48,
      46,
      73
    ],
    "drift": [
      3,
      3,
      4,
      5,
      1
    ],
    "missions": [
      {
        "i": 3,
        "v": 60
      },
      {
        "i": 1,
        "v": 54
      }
    ],
    "term": 24,
    "gov": 18,
    "eventBias": 1,
    "reportBias": 2,
    "instrEvery": 6,
    "janjiPick": [
      4,
      7,
      0
    ]
  },
  {
    "id": 76,
    "tier": 5,
    "reg": 2,
    "name": "Kendalikan karhutla lintas kabupaten",
    "objective": "Kendalikan karhutla lintas kabupaten",
    "start": [
      48,
      44,
      49,
      45,
      74
    ],
    "drift": [
      4,
      4,
      3,
      3,
      1
    ],
    "missions": [
      {
        "i": 0,
        "v": 59
      },
      {
        "i": 3,
        "v": 52
      }
    ],
    "term": 24,
    "gov": 18,
    "eventBias": 2,
    "reportBias": 3,
    "instrEvery": 6,
    "janjiPick": [
      5,
      8,
      1
    ]
  },
  {
    "id": 77,
    "tier": 5,
    "reg": 0,
    "name": "Sinkronkan program kab/kota",
    "objective": "Sinkronkan program kab/kota",
    "start": [
      46,
      49,
      52,
      49,
      69
    ],
    "drift": [
      4,
      3,
      5,
      3,
      1
    ],
    "missions": [
      {
        "i": 0,
        "v": 61
      },
      {
        "i": 1,
        "v": 53
      }
    ],
    "term": 24,
    "gov": 18,
    "eventBias": 3,
    "reportBias": 0,
    "instrEvery": 6,
    "janjiPick": [
      6,
      9,
      2
    ]
  },
  {
    "id": 78,
    "tier": 5,
    "reg": 1,
    "name": "Jaga stabilitas politik provinsi",
    "objective": "Jaga stabilitas politik provinsi",
    "start": [
      50,
      45,
      53,
      52,
      74
    ],
    "drift": [
      3,
      3,
      4,
      5,
      1
    ],
    "missions": [
      {
        "i": 2,
        "v": 58
      },
      {
        "i": 3,
        "v": 60
      }
    ],
    "term": 24,
    "gov": 18,
    "eventBias": 4,
    "reportBias": 1,
    "instrEvery": 6,
    "janjiPick": [
      7,
      0,
      3
    ]
  },
  {
    "id": 79,
    "tier": 5,
    "reg": 2,
    "name": "Amankan ekonomi daerah",
    "objective": "Amankan ekonomi daerah",
    "start": [
      51,
      45,
      48,
      47,
      65
    ],
    "drift": [
      4,
      4,
      3,
      3,
      1
    ],
    "missions": [
      {
        "i": 4,
        "v": 72
      },
      {
        "i": 0,
        "v": 60
      }
    ],
    "term": 24,
    "gov": 18,
    "eventBias": 5,
    "reportBias": 2,
    "instrEvery": 6,
    "janjiPick": [
      8,
      1,
      4
    ]
  },
  {
    "id": 80,
    "tier": 5,
    "reg": 0,
    "name": "Tangani konflik sumber daya",
    "objective": "Tangani konflik sumber daya",
    "start": [
      52,
      49,
      46,
      43,
      72
    ],
    "drift": [
      4,
      3,
      5,
      3,
      1
    ],
    "missions": [
      {
        "i": 3,
        "v": 64
      },
      {
        "i": 1,
        "v": 62
      }
    ],
    "term": 24,
    "gov": 18,
    "eventBias": 0,
    "reportBias": 3,
    "instrEvery": 6,
    "janjiPick": [
      9,
      2,
      5
    ]
  },
  {
    "id": 81,
    "tier": 5,
    "reg": 1,
    "name": "Bangun prestasi provinsi",
    "objective": "Bangun prestasi provinsi",
    "start": [
      48,
      53,
      45,
      45,
      75
    ],
    "drift": [
      3,
      3,
      4,
      5,
      2
    ],
    "missions": [
      {
        "i": 0,
        "v": 60
      },
      {
        "i": 3,
        "v": 59
      }
    ],
    "term": 24,
    "gov": 18,
    "eventBias": 1,
    "reportBias": 0,
    "instrEvery": 6,
    "janjiPick": [
      0,
      3,
      6
    ]
  },
  {
    "id": 82,
    "tier": 5,
    "reg": 2,
    "name": "Jaga integritas birokrasi",
    "objective": "Jaga integritas birokrasi",
    "start": [
      43,
      43,
      50,
      52,
      67
    ],
    "drift": [
      5,
      5,
      4,
      4,
      2
    ],
    "missions": [
      {
        "i": 0,
        "v": 63
      },
      {
        "i": 1,
        "v": 57
      }
    ],
    "term": 24,
    "gov": 18,
    "eventBias": 2,
    "reportBias": 1,
    "instrEvery": 6,
    "janjiPick": [
      1,
      4,
      7
    ]
  },
  {
    "id": 83,
    "tier": 5,
    "reg": 0,
    "name": "Perkuat dukungan publik",
    "objective": "Perkuat dukungan publik",
    "start": [
      48,
      49,
      43,
      44,
      69
    ],
    "drift": [
      5,
      4,
      6,
      4,
      2
    ],
    "missions": [
      {
        "i": 2,
        "v": 65
      },
      {
        "i": 3,
        "v": 65
      }
    ],
    "term": 24,
    "gov": 18,
    "eventBias": 3,
    "reportBias": 2,
    "instrEvery": 6,
    "janjiPick": [
      2,
      5,
      8
    ]
  },
  {
    "id": 84,
    "tier": 5,
    "reg": 1,
    "name": "Siap maju Pilpres",
    "objective": "Siap maju Pilpres",
    "start": [
      51,
      46,
      44,
      49,
      68
    ],
    "drift": [
      4,
      4,
      5,
      6,
      2
    ],
    "missions": [
      {
        "i": 4,
        "v": 71
      },
      {
        "i": 0,
        "v": 64
      }
    ],
    "term": 24,
    "gov": 18,
    "eventBias": 4,
    "reportBias": 3,
    "instrEvery": 6,
    "janjiPick": [
      3,
      6,
      9
    ]
  },
  {
    "id": 85,
    "tier": 6,
    "reg": 0,
    "name": "Kendalikan subsidi BBM dan defisit",
    "objective": "Kendalikan subsidi BBM dan defisit",
    "start": [
      50,
      49,
      52,
      52,
      66
    ],
    "drift": [
      4,
      3,
      5,
      3,
      1
    ],
    "missions": [
      {
        "i": 0,
        "v": 59
      },
      {
        "i": 1,
        "v": 54
      }
    ],
    "term": 24,
    "gov": 18,
    "eventBias": 0,
    "reportBias": 0,
    "instrEvery": 6,
    "janjiPick": [
      0,
      3,
      6
    ]
  },
  {
    "id": 86,
    "tier": 6,
    "reg": 1,
    "name": "Stabilkan harga pangan nasional",
    "objective": "Stabilkan harga pangan nasional",
    "start": [
      50,
      45,
      46,
      52,
      70
    ],
    "drift": [
      3,
      3,
      4,
      5,
      1
    ],
    "missions": [
      {
        "i": 2,
        "v": 57
      },
      {
        "i": 3,
        "v": 61
      }
    ],
    "term": 24,
    "gov": 18,
    "eventBias": 1,
    "reportBias": 1,
    "instrEvery": 6,
    "janjiPick": [
      1,
      4,
      7
    ]
  },
  {
    "id": 87,
    "tier": 6,
    "reg": 2,
    "name": "Atasi karhutla dan diplomasi",
    "objective": "Atasi karhutla dan diplomasi",
    "start": [
      50,
      43,
      51,
      50,
      68
    ],
    "drift": [
      4,
      4,
      3,
      3,
      1
    ],
    "missions": [
      {
        "i": 4,
        "v": 65
      },
      {
        "i": 0,
        "v": 57
      }
    ],
    "term": 24,
    "gov": 18,
    "eventBias": 2,
    "reportBias": 2,
    "instrEvery": 6,
    "janjiPick": [
      2,
      5,
      8
    ]
  },
  {
    "id": 88,
    "tier": 6,
    "reg": 0,
    "name": "Hadapi demo mahasiswa nasional",
    "objective": "Hadapi demo mahasiswa nasional",
    "start": [
      43,
      45,
      49,
      45,
      75
    ],
    "drift": [
      4,
      3,
      5,
      3,
      1
    ],
    "missions": [
      {
        "i": 3,
        "v": 61
      },
      {
        "i": 1,
        "v": 57
      }
    ],
    "term": 24,
    "gov": 18,
    "eventBias": 3,
    "reportBias": 3,
    "instrEvery": 6,
    "janjiPick": [
      3,
      6,
      9
    ]
  },
  {
    "id": 89,
    "tier": 6,
    "reg": 1,
    "name": "Atur kebijakan TKA dan lapangan kerja",
    "objective": "Atur kebijakan TKA dan lapangan kerja",
    "start": [
      49,
      44,
      44,
      50,
      75
    ],
    "drift": [
      3,
      3,
      4,
      5,
      1
    ],
    "missions": [
      {
        "i": 0,
        "v": 59
      },
      {
        "i": 3,
        "v": 58
      }
    ],
    "term": 24,
    "gov": 18,
    "eventBias": 4,
    "reportBias": 0,
    "instrEvery": 6,
    "janjiPick": [
      4,
      7,
      0
    ]
  },
  {
    "id": 90,
    "tier": 6,
    "reg": 2,
    "name": "Jaga koalisi kabinet tetap solid",
    "objective": "Jaga koalisi kabinet tetap solid",
    "start": [
      49,
      50,
      44,
      44,
      74
    ],
    "drift": [
      4,
      4,
      3,
      3,
      1
    ],
    "missions": [
      {
        "i": 0,
        "v": 60
      },
      {
        "i": 1,
        "v": 58
      }
    ],
    "term": 24,
    "gov": 18,
    "eventBias": 5,
    "reportBias": 1,
    "instrEvery": 6,
    "janjiPick": [
      5,
      8,
      1
    ]
  },
  {
    "id": 91,
    "tier": 6,
    "reg": 0,
    "name": "Amankan ketahanan pangan",
    "objective": "Amankan ketahanan pangan",
    "start": [
      44,
      48,
      48,
      49,
      71
    ],
    "drift": [
      4,
      3,
      5,
      3,
      1
    ],
    "missions": [
      {
        "i": 2,
        "v": 59
      },
      {
        "i": 3,
        "v": 62
      }
    ],
    "term": 24,
    "gov": 18,
    "eventBias": 0,
    "reportBias": 2,
    "instrEvery": 6,
    "janjiPick": [
      6,
      9,
      2
    ]
  },
  {
    "id": 92,
    "tier": 6,
    "reg": 1,
    "name": "Jaga stabilitas keamanan nasional",
    "objective": "Jaga stabilitas keamanan nasional",
    "start": [
      44,
      43,
      53,
      49,
      69
    ],
    "drift": [
      3,
      3,
      4,
      5,
      1
    ],
    "missions": [
      {
        "i": 4,
        "v": 71
      },
      {
        "i": 0,
        "v": 59
      }
    ],
    "term": 24,
    "gov": 18,
    "eventBias": 1,
    "reportBias": 3,
    "instrEvery": 6,
    "janjiPick": [
      7,
      0,
      3
    ]
  },
  {
    "id": 93,
    "tier": 6,
    "reg": 2,
    "name": "Kelola krisis ekonomi global",
    "objective": "Kelola krisis ekonomi global",
    "start": [
      48,
      50,
      49,
      44,
      72
    ],
    "drift": [
      4,
      4,
      3,
      3,
      1
    ],
    "missions": [
      {
        "i": 3,
        "v": 67
      },
      {
        "i": 1,
        "v": 61
      }
    ],
    "term": 24,
    "gov": 18,
    "eventBias": 2,
    "reportBias": 0,
    "instrEvery": 6,
    "janjiPick": [
      8,
      1,
      4
    ]
  },
  {
    "id": 94,
    "tier": 6,
    "reg": 0,
    "name": "Bangun kepercayaan publik nasional",
    "objective": "Bangun kepercayaan publik nasional",
    "start": [
      48,
      46,
      48,
      48,
      73
    ],
    "drift": [
      4,
      3,
      5,
      3,
      2
    ],
    "missions": [
      {
        "i": 0,
        "v": 57
      },
      {
        "i": 3,
        "v": 59
      }
    ],
    "term": 24,
    "gov": 18,
    "eventBias": 3,
    "reportBias": 1,
    "instrEvery": 6,
    "janjiPick": [
      9,
      2,
      5
    ]
  },
  {
    "id": 95,
    "tier": 6,
    "reg": 1,
    "name": "Jaga integritas pemerintahan",
    "objective": "Jaga integritas pemerintahan",
    "start": [
      51,
      43,
      50,
      53,
      71
    ],
    "drift": [
      3,
      3,
      4,
      5,
      2
    ],
    "missions": [
      {
        "i": 0,
        "v": 60
      },
      {
        "i": 1,
        "v": 60
      }
    ],
    "term": 24,
    "gov": 18,
    "eventBias": 4,
    "reportBias": 2,
    "instrEvery": 6,
    "janjiPick": [
      0,
      3,
      6
    ]
  },
  {
    "id": 96,
    "tier": 6,
    "reg": 2,
    "name": "Dorong kesejahteraan nasional",
    "objective": "Dorong kesejahteraan nasional",
    "start": [
      50,
      51,
      44,
      47,
      74
    ],
    "drift": [
      5,
      5,
      4,
      4,
      2
    ],
    "missions": [
      {
        "i": 2,
        "v": 59
      },
      {
        "i": 3,
        "v": 60
      }
    ],
    "term": 24,
    "gov": 18,
    "eventBias": 5,
    "reportBias": 3,
    "instrEvery": 6,
    "janjiPick": [
      1,
      4,
      7
    ]
  },
  {
    "id": 97,
    "tier": 6,
    "reg": 0,
    "name": "Lindungi kas negara",
    "objective": "Lindungi kas negara",
    "start": [
      45,
      47,
      45,
      47,
      74
    ],
    "drift": [
      5,
      4,
      6,
      4,
      2
    ],
    "missions": [
      {
        "i": 4,
        "v": 67
      },
      {
        "i": 0,
        "v": 64
      }
    ],
    "term": 24,
    "gov": 18,
    "eventBias": 0,
    "reportBias": 0,
    "instrEvery": 6,
    "janjiPick": [
      2,
      5,
      8
    ]
  },
  {
    "id": 98,
    "tier": 6,
    "reg": 1,
    "name": "Satukan koalisi politik",
    "objective": "Satukan koalisi politik",
    "start": [
      49,
      52,
      47,
      46,
      67
    ],
    "drift": [
      4,
      4,
      5,
      6,
      2
    ],
    "missions": [
      {
        "i": 3,
        "v": 67
      },
      {
        "i": 1,
        "v": 66
      }
    ],
    "term": 24,
    "gov": 18,
    "eventBias": 1,
    "reportBias": 1,
    "instrEvery": 6,
    "janjiPick": [
      3,
      6,
      9
    ]
  },
  {
    "id": 99,
    "tier": 6,
    "reg": 2,
    "name": "Wariskan prestasi nasional",
    "objective": "Wariskan prestasi nasional",
    "start": [
      50,
      43,
      52,
      45,
      72
    ],
    "drift": [
      5,
      5,
      4,
      4,
      2
    ],
    "missions": [
      {
        "i": 0,
        "v": 58
      },
      {
        "i": 3,
        "v": 60
      }
    ],
    "term": 24,
    "gov": 18,
    "eventBias": 2,
    "reportBias": 2,
    "instrEvery": 6,
    "janjiPick": [
      4,
      7,
      0
    ]
  },
  {
    "id": 100,
    "tier": 6,
    "reg": 0,
    "name": "Akhiri masa jabatan dengan legacy",
    "objective": "Akhiri masa jabatan dengan legacy",
    "start": [
      46,
      50,
      51,
      50,
      66
    ],
    "drift": [
      5,
      4,
      6,
      4,
      2
    ],
    "missions": [
      {
        "i": 0,
        "v": 63
      },
      {
        "i": 1,
        "v": 60
      }
    ],
    "term": 24,
    "gov": 18,
    "eventBias": 3,
    "reportBias": 3,
    "instrEvery": 6,
    "janjiPick": [
      5,
      8,
      1
    ]
  }
];


/* ---------- Util ---------- */
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (n) => Math.floor(Math.random() * n);
const shuffle = (a) => {
    a = [...a];
    for (let i = a.length - 1; i > 0; i--) {
        const j = rnd(i + 1);
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
};
const esc = (s) =>
    String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

const defaultCareer = () => ({
    tier: 0, sosial: 0, jaringan: [], logistik: 60, prestasi: [], skandal: [], cycle: 0, badge: [],
});
function loadCareer() {
    try {
        const c = JSON.parse(localStorage.getItem(CAREER_KEY) || "null");
        if (c && typeof c === "object") return { ...defaultCareer(), ...c };
    } catch { }
    return defaultCareer();
}
function saveCareer(c) {
    try { localStorage.setItem(CAREER_KEY, JSON.stringify(c)); } catch { }
}
function loadRank() {
    try { return +localStorage.getItem(RANK_KEY) || 0; } catch { return 0; }
}
function saveRank(r) {
    try { localStorage.setItem(RANK_KEY, String(r)); } catch { }
}

function defaultProgress() {
    return { schemaVersion: SCHEMA_VERSION, unlockedLevel: 1, currentLevel: 1, lastResult: null };
}
function loadProgress() {
    try {
        const raw = localStorage.getItem(PROGRESS_KEY);
        if (!raw) return defaultProgress();
        const p = JSON.parse(raw);
        if (!p || p.schemaVersion !== SCHEMA_VERSION) return defaultProgress();
        return {
            schemaVersion: SCHEMA_VERSION,
            unlockedLevel: clamp(+p.unlockedLevel || 1, 1, 9999),
            currentLevel: clamp(+p.currentLevel || 1, 1, 9999),
            lastResult: p.lastResult && typeof p.lastResult === "object" ? p.lastResult : null,
        };
    } catch {
        return defaultProgress();
    }
}
function saveProgress(p) {
    try { localStorage.setItem(PROGRESS_KEY, JSON.stringify(p)); } catch { }
}
function clearLegacyProgress() {
    try {
        for (const k of LEGACY_KEYS) localStorage.removeItem(k);
    } catch { }
}

// Deterministic RNG for campaign/generator levels.
function makeRng(seed) {
    let t = (seed >>> 0) || 1;
    return () => {
        t += 0x6d2b79f5;
        let x = Math.imul(t ^ (t >>> 15), 1 | t);
        x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
        return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
}
function pickRng(rng, n) { return Math.floor(rng() * n); }
function shuffleRng(a, rng) {
    a = [...a];
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
}

/* ---------- Generator level (beam search, aman untuk 36 giliran) ---------- */
function makeDeck(tier, n, rng = Math.random) {
    const pool = [...TIER_EV[tier], ...SHARED];
    const deck = [];
    let last = -1;
    for (let i = 0; i < n; i++) {
        let k = Math.floor(rng() * pool.length);
        if (pool.length > 1) while (k === last) k = Math.floor(rng() * pool.length);
        last = k;
        deck.push({
            h: pool[k].h,
            o: pool[k].o.map((o) => {
                const e = o.e.map((v) => (v ? v + Math.floor(rng() * 5) - 2 : 0));
                e.push(SHADY.test(o.l) ? -12 : CLEAN.test(o.l) ? 3 : 0);
                return { l: o.l, e };
            }),
        });
    }
    return deck;
}

// Simpan state terbaik saja (kuantisasi 5 poin) agar kompleksitas tetap linear.
function beamSolve(deck, d, startStats = START) {
    let beam = [{ s: [...startStats], v: 0 }];
    for (const ev of deck) {
        const next = new Map();
        for (const st of beam) {
            for (const o of ev.o) {
                let s = st.s.map((x, j) => Math.min(100, x + o.e[j]));
                if (s.some((x) => x <= 0)) continue;
                let v = o.e[0] <= -6 ? 2 : st.v > 0 ? st.v : 0;
                s = s.map((x, j) => x - d[j] - (j === 0 && v ? 3 : 0));
                if (s.some((x) => x <= 0)) continue;
                if (v) v--;
                const key = s.map((x) => Math.round(x / 5) * 5).join(",") + ":" + v;
                const sc = s.reduce((a, b) => a + b, 0);
                const old = next.get(key);
                if (!old || sc > old.sc) next.set(key, { s, v, sc });
            }
        }
        if (!next.size) return [];
        beam = [...next.values()].sort((a, b) => b.sc - a.sc).slice(0, BEAM);
    }
    return beam.map((b) => b.s);
}

function finishLevel(spec, reg, d, deck, term, gov, fin, rng = Math.random) {
    // Beam menyimpan jalur terbaik, jadi persentilnya bias ke atas. Ambang dibatasi
    // agar misi tetap realistis sekaligus terjamin bisa dicapai (fin.length > 0).
    const q = (i, p, cap) => {
        const v = fin.map((x) => x[i]).sort((a, b) => a - b);
        return Math.min(cap, v.length ? Math.max(35, v[Math.floor(v.length * p)]) : 40);
    };
    const f = fin.length ? fin[Math.floor(fin.length * (0.12 + 0.45 * rng()))] : null;
    const i2 = 1 + Math.floor(rng() * 3);
    const fallbackMissions = f
        ? [{ i: 0, v: Math.min(75, Math.max(35, f[0] - 12)) }, { i: i2, v: Math.min(75, Math.max(35, f[i2] - 12)) }]
        : [{ i: 0, v: 40 }, { i: 1, v: 40 }];
    const missions = (spec.missions && spec.missions.length ? spec.missions : fallbackMissions)
        .map((m) => ({ i: clamp(m.i | 0, 0, 4), v: clamp(m.v | 0, 30, 90) }));
    // If handcrafted missions are too hard for this deck, relax to feasible targets.
    if (f) {
        for (const m of missions) {
            const feasible = q(m.i, 0.2, 90);
            if (m.v > feasible) m.v = Math.max(35, feasible);
        }
    }
    return {
        id: spec.id,
        tier: spec.tier,
        name: TIERS[spec.tier],
        title: spec.name || TIERS[spec.tier],
        objective: spec.objective || "",
        reg, d, deck, term, gov,
        missions,
        paths: fin.length,
        jn: JANJI.map((j) => q(j.i, j.bold ? 0.85 : 0.5, j.bold ? 78 : 65)),
        start: (spec.start || START).map((v, i) => clamp((v | 0) || START[i], 30, 90)),
        eventBias: spec.eventBias || 0,
        reportBias: spec.reportBias || 0,
        instrEvery: spec.instrEvery || 6,
        source: spec.id > MAX_PREDEFINED_LEVEL ? "generator" : "predefined",
    };
}

function buildLevelFromSpec(spec) {
    const rng = makeRng((spec.id * 2654435761) ^ (spec.tier * 1013904223) ^ (spec.reg * 1664525));
    const ri = spec.reg == null ? Math.floor(rng() * REG.length) : clamp(spec.reg | 0, 0, REG.length - 1);
    const [reg] = REG[ri];
    const term = clamp(spec.term || TIER_CFG[spec.tier].term, 18, 40);
    const gov = clamp(spec.gov || (term - 6), 10, term - 2);
    const d = (spec.drift || REG[ri][1]).map((x) => Math.max(1, Math.round(x)));
    let best = [];
    let bestDeck = null;
    for (let tries = 0; tries < 18; tries++) {
        const deck = makeDeck(spec.tier, gov, rng);
        const fin = beamSolve(deck, d, spec.start || START);
        if (fin.length > (best?.length || 0)) { best = fin; bestDeck = deck; }
        if (fin.length >= 6) return finishLevel(spec, reg, d, deck, term, gov, fin, rng);
    }
    return finishLevel(spec, reg, d, bestDeck || makeDeck(spec.tier, gov, rng), term, gov, best, rng);
}

function generateEndlessLevel(levelNum) {
    const rng = makeRng(levelNum * 88675123);
    const tier = Math.floor(rng() * TIERS.length);
    const reg = Math.floor(rng() * REG.length);
    const base = REG[reg][1];
    const diff = Math.min(2.2, (levelNum - MAX_PREDEFINED_LEVEL) * 0.03);
    const drift = base.map((x, i) => Math.max(1, Math.round(x + diff + (i === 4 ? 1 : 0))));
    const term = [30, 30, 30, 30, 24, 24, 24][tier];
    const gov = term - 6;
    const start = START.map((b, i) => clamp(b + Math.floor(rng() * 9) - 4 - (i === 1 ? Math.floor(diff) : 0), 35, 75));
    const missions = [
        { i: Math.floor(rng() * 5), v: clamp(52 + Math.floor(diff * 4) + Math.floor(rng() * 8), 45, 82) },
        { i: 1 + Math.floor(rng() * 4), v: clamp(50 + Math.floor(diff * 4) + Math.floor(rng() * 8), 45, 82) },
    ];
    if (missions[1].i === missions[0].i) missions[1].i = (missions[0].i + 2) % 5;
    const spec = {
        id: levelNum,
        tier, reg,
        name: `Krisis Endless #${levelNum - MAX_PREDEFINED_LEVEL}`,
        objective: `Skenario generator endless: stabilkan ${TIERS[tier].toLowerCase()} di tengah krisis bergilir.`,
        start, drift, missions, term, gov,
        eventBias: levelNum % 6,
        reportBias: levelNum % 4,
        instrEvery: 6,
    };
    return buildLevelFromSpec(spec);
}

function getLevelDef(levelNum) {
    const n = Math.max(1, Math.floor(levelNum || 1));
    if (n <= MAX_PREDEFINED_LEVEL) {
        const spec = LEVELS[n - 1];
        return buildLevelFromSpec({ ...spec, id: n });
    }
    return generateEndlessLevel(n);
}

/* ---------- Game ---------- */
export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"pemimpin-nusantara"), GAME_CSS);
    const { playerName = "Player", onExit = () => { } } = context;
    const me = 0;
    const coarse = typeof matchMedia === "function" && matchMedia("(pointer:coarse)").matches;
    clearLegacyProgress();
    let state = null, sel = 0, lastKey = "", saved = false;
    let career = loadCareer();
    let rank = loadRank();
    let progress = loadProgress();
    const ui = {
        ov: "help", tab: "desk", nums: false, hint: false,
        jn: [], bud: [25, 25, 25, 25],
        setup: { mode: "karier", tier: career.tier, reg: 0, level: progress.currentLevel || 1 },
    };

    /* ---------------- shell (UI kit): HUD + board + overlays ---------------- */
    createGameShell(root, {
      prefix: "pn",
      boardClass: "pn-board",
      category: context.category || META.category,
      hud: {
        keys: { turn: "round" },
        hiddenChips: ["gold", "best"],
        values: { turn: "0/0", score: "0" },
      },
      info: [
        { raw: '<span class="gui-chip">JABATAN <b data-hud="tier">' + esc(TIERS[ui.setup.tier]) + '</b></span>' },
        { raw: '<span class="gui-chip">MISI <b data-hud="mission">0/0</b></span>' },
        { raw: '<span class="gui-chip">SIDAK <b data-hud="sidak">0</b></span>' },
        { raw: '<span class="gui-chip">DAERAH <b data-hud="reg">None</b></span>' },
        { raw: '<span class="gui-chip"><b data-hud="status">Ready</b></span>' },
      ],
      controls: [
        { label: "Setup", icon: "settings", attrs: ' data-setup title="Setup"' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          const content = mk("div", { class: "pn-content", "data-pn-content": "" }, board);
          return { content };
        },
      },
      overlays: {
        help: {
          title: "Cara bermain",
          closeLabel: "Tutup", closeAction: "help-close",
          sections: [
            { title: "Dasar", paragraphs: [
              "Kamu memimpin wilayah dari <b>Ketua RT</b> sampai <b>Presiden</b>. Satu jabatan = 24\u201336 giliran (1 giliran = 1 bulan). Ini mode <b>singleplayer</b>: fokus pada keputusan, layanan warga, dan stabilitas wilayahmu.",
            ], items: [
              "<b>3 tab:</b> Meja Kerja (keputusan), Aspirasi & Medsos (keluhan warga), Jajaran Bawahan (delegasi & mutasi).",
              "Tiap giliran pilih 1 dari 3 kebijakan. Jaga 5 indikator: Kepercayaan, Kas, Stabilitas, Kesejahteraan, Integritas. Salah satu menyentuh 0 = gagal.",
              "<b>Aspirasi:</b> keluhan punya urgensi & timer 3 giliran. Diabaikan \u2192 viral, Kepercayaan turun. Respon cepat atau disposisi ke staf; salah staf \u2192 penyelewengan.",
              "<b>Bawahan:</b> mulai Lurah/Camat kamu mengangkat tim. Atribut: Kompetensi, Loyalitas, Integritas.",
              "<b>Musrenbang:</b> awal & tengah jabatan, bagi 100% anggaran ke Infrastruktur, Bansos, Keamanan, Gaji pegawai.",
              "<b>Sidak:</b> 2 aksi per giliran, Kas \u22122, Per +4, Stb \u22123, padamkan viral.",
              "<b>Instruksi atasan</b> tiap 6 giliran. Menolak menurunkan Dukungan Pusat.",
            ] },
            { title: "Karier", items: [
              "Janji kampanye (3) dipilih di awal dan ditagih di akhir masa jabatan.",
              "Akhir jabatan dievaluasi dari misi, janji, dan kondisi indikator. Memenuhi syarat = naik jabatan; gagal = jeda 1 siklus, tapi aset karier tetap terbawa.",
              "Mode Sandbox: pilih langsung jabatan & wilayah untuk latihan.",
            ] },
            { title: "Kontrol", paragraphs: [
              "Desktop: klik, <span class=\"gui-kbd\">\u2190 \u2192</span> atau <span class=\"gui-kbd\">1\u20133</span> lalu Enter, S sidak, A aspirasi, T tim. H bantuan, C cheat, P jeda, R restart. Mobile: ketuk opsi lalu Pilih.",
            ] },
          ],
          note: "Tekan H untuk membuka lagi",
          primary: "Mulai bermain", primaryAction: "help-close",
        },
        cheat: {
          title: "Cheat",
          closeLabel: "Tutup", closeAction: "close",
          note: "Cheat mencatat nama pemain di log",
          cardActions: [
            { key: "ca", value: "boost", label: "Isi +20 semua indikator" },
            { key: "ca", value: "money", label: "Tambah dana logistik +30" },
            { key: "ca", value: "shield", label: "Perisai: abaikan efek negatif berikutnya" },
            { key: "ca", value: "nums", label: "Tampilkan angka efek: OFF", attrs: ' data-ca-label="nums"' },
            { key: "ca", value: "hint", label: "Sorot opsi terbaik: OFF", attrs: ' data-ca-label="hint"' },
          ],
        },
        pause: { title: "Paused", primary: "Resume", primaryAction: "resume" },
        setup: {
          title: "Setup pertandingan",
          closeLabel: "Tutup", closeAction: "close",
          body: '<div data-setup-body></div>',
          note: "Ulangi pertandingan memakai pengaturan ini",
          primary: "Mulai / ulangi", primaryAction: "start", primaryAttrs: " data-start",
        },
      },
      pad: {
        build(padEl, { mk }) {
          const arrow = (dir, d) => {
            const btn = mk("button", { class: "gui-key", type: "button", "data-pad": dir, "aria-label": dir }, padEl);
            const svg = mk("svg", { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": "2.4", "stroke-linecap": "round", "stroke-linejoin": "round" }, btn);
            mk("path", { d }, svg);
          };
          arrow("prev", "M19 12H5M11 6l-6 6 6 6");
          mk("button", { class: "gui-key", type: "button", "data-pad": "ok", "aria-label": "Pilih", text: "Pilih" }, padEl);
          arrow("next", "M5 12h14M13 6l6 6-6 6");
        },
      },
    });
    root.querySelectorAll("[data-ui-action]").forEach((b) => { b.dataset.act = b.dataset.uiAction; });
    const setToggleLabel = (node, text) => {
        if (!node) return;
        const first = node.firstChild;
        if (first && first.nodeType === 3) first.nodeValue = text;
        else node.textContent = text;
    };

    const $ = (s) => root.querySelector(s);
    const stat = (t) => { const n = $('[data-hud="status"]'); if (n) n.textContent = t; };
    const bestGet = () => { try { return +localStorage.getItem(BEST_KEY) || 0; } catch { return 0; } };

    /* ---------- model ---------- */
    function mkP(name, useCareer = true) {
        const c = useCareer ? career : defaultCareer();
        return {
            name, s: [...START], cheat: false, shield: false, viral: 0,
            staff: [], loyal: 60, support: 50, sidak: 2,
            alloc: [25, 25, 25, 25], janji: null, deb: 0,
            assets: {
                sosial: c.sosial, jaringan: [...c.jaringan], logistik: c.logistik,
                prestasi: [...c.prestasi], skandal: [...c.skandal],
            },
            vehicle: null, cawapres: null, debt: 0,
        };
    }
    const score = (p) =>
        p.s.reduce((a, b) => a + b, 0) +
        20 * state.lv.missions.filter((m) => p.s[m.i] >= m.v).length +
        p.deb + JP(p) + Math.round(p.assets.sosial / 2);
    const JP = (p) =>
        (p.janji || []).reduce(
            (a, j) => a + (p.s[JANJI[j].i] >= state.lv.jn[j] ? JANJI[j].g : -JANJI[j].b), 0,
        );
    const jshort = (p) =>
        (p.janji || []).map((j) => `${ST[JANJI[j].i][1]}≥${state.lv.jn[j]}${p.s[JANJI[j].i] >= state.lv.jn[j] ? "✓" : "✗"}`).join(" ");

    const allocVec = (p) => {
        const r = (x) => Math.round((x - 25) / 10), a = p.alloc;
        return [r(a[1]), -Math.round((Math.max(0, r(a[1])) + Math.max(0, r(a[0]))) / 2), r(a[2]), r(a[0]), r(a[3])];
    };
    const teamVec = (p) => {
        const m = [0, 0, 0, 0, 0];
        const eff = p.loyal < 35 ? 0.5 : p.loyal > 75 ? 1.25 : 1;
        for (const g of p.staff) {
            const km = g.kom >= 7 ? 1.5 : g.kom <= 3 ? 0.6 : 1;
            const lm = g.loy <= 3 ? 0.6 : g.loy >= 8 ? 1.2 : 1;
            for (let j = 0; j < 4; j++) m[j] += g.d[j] * km * eff * lm;
            m[4] += g.int <= 3 ? -3 : g.int >= 8 ? 1 : 0;
        }
        return m.map((v) => Math.round(v));
    };
    const vecTxt = (v) => v.map((x, j) => (x ? `${ST[j][1]} ${x > 0 ? "+" : ""}${x}` : "")).filter(Boolean).join(" · ");
    const failIdx = (p) => p.s.findIndex((v) => v <= 0);
    const failMsg = (p, f) => f === 4 ? `${p.name} terjaring OTT KPK.` : `${p.name} gagal: ${ST[f][0]} habis.`;

    function pickReport(tier, reg) {
        const pool = REPORTS.filter((r) => tier >= r.min && tier <= r.max && (r.reg < 0 || r.reg === reg));
        const r = pool.length ? pool[rnd(pool.length)] : { h: "Keluhan warga meningkat", b: "Warga mengadu lewat grup RT dan media sosial.", u: 2 };
        return {
            id: Math.random().toString(36).slice(2, 8), h: r.h, b: r.b,
            u: clamp(r.u + (Math.random() < 0.25 ? 1 : 0), 1, 3),
            need: POS[rnd(POS.length)], timer: 3, viral: false,
            p: null, staff: null, eta: null,
        };
    }
    function addReport() {
        if (state.reports.length >= 3) state.reports.shift();
        const r = pickReport(state.lv.tier, REG.findIndex((x) => x[0] === state.lv.reg));
        state.reports.push(r);
        state.log.push(`Laporan warga: ${r.h}`);
    }
    function finishDispose(r) {
        const q = state.p[0], g = q.staff[r.staff];
        const good = g && g.pos === r.need && g.kom >= r.u + 2 && g.int >= 5;
        if (good) {
            q.s[0] += 3; q.s[3] += 2; q.assets.sosial += 1;
            state.log.push(`${q.name}: ${r.h} selesai rapi oleh ${g.n}.`);
        } else if (g && (g.ty === "Penjilat" || g.int < 4)) {
            q.s[1] -= 6; q.s[4] -= 5; q.assets.skandal.push(r.h);
            state.log.push(`Penyelewengan dana! ${g.n} menyalahi disposisi ${q.name}.`);
        } else {
            q.s[0] += 1;
            state.log.push(`${q.name}: ${r.h} selesai, tapi kurang rapi.`);
        }
        q.s = q.s.map((v) => clamp(v, 0, 100));
    }
    function tickReports() {
        const q = state.p[0];
        for (const r of state.reports) {
            if (r.p == null && !r.viral) {
                r.timer--;
                if (r.timer <= 0) {
                    r.viral = true;
                    q.s[0] = clamp(q.s[0] - 6, 0, 100);
                    state.log.push(`#ViralDiMedsos: ${r.h} (−6 Per).`);
                }
            }
            if (r.p === 1 && r.eta > 0) {
                r.eta--;
                if (r.eta === 0) finishDispose(r);
            }
        }
    }

    function newState() {
        const campaignLevel = ui.setup.mode === "karier"
            ? clamp(ui.setup.level || progress.currentLevel || 1, 1, 9999)
            : clamp(ui.setup.level || 1, 1, 9999);
        const spec = getLevelDef(campaignLevel);
        // Sandbox can override tier/reg but keeps campaign scenario shape.
        const lv = ui.setup.mode === "sandbox"
            ? buildLevelFromSpec({
                ...spec,
                tier: clamp(ui.setup.tier ?? spec.tier, 0, TIERS.length - 1),
                reg: clamp(ui.setup.reg ?? spec.reg, 0, REG.length - 1),
                name: spec.name,
                objective: spec.objective,
            })
            : spec;
        lv.levelNum = campaignLevel;
        const p = [mkP(playerName, ui.setup.mode === "karier")];
        // Apply curated starting conditions.
        p.s = [...(lv.start || START)];
        const nm = shuffle(NAMES);
        const staffOpts = STAFF.flatMap((g, i) => [0, 1].map((k) => ({
            ty: g.ty, d: g.d, info: g.info,
            n: nm[(i * 2 + k) % nm.length],
            pos: POS[(i * 2 + k) % POS.length],
            kom: 3 + rnd(7),
            loy: g.ty === "Penjilat" ? 8 + rnd(3) : 3 + rnd(7),
            int: g.ty === "Penjilat" ? 1 + rnd(3) : g.ty === "Populis" ? 3 + rnd(6) : 5 + rnd(4),
        })));
        const s = {
            lv, career: ui.setup.mode === "karier", phase: "staff", sub: "event",
            staffOpts, bd: false, round: 0, p,
            reports: [], instr: null, log: [], over: null,
            levelNum: campaignLevel,
        };
        state = s;
        state.log.push(`Level ${campaignLevel}: ${lv.title || lv.name}${lv.source === "generator" ? " (Endless)" : ""}.`);
        if (lv.objective) state.log.push(`Objektif: ${lv.objective}`);
        if (!TIER_CFG[lv.tier].staff) { state.phase = "janji"; }
        if (state.phase !== "staff") startRound();
        return s;
    }

    function checkFail() {
        const f = failIdx(state.p[0]);
        if (f >= 0) { mkOver(false, failMsg(state.p[0], f)); return true; }
        return false;
    }

    function evaluateTerm() {
        const p = state.p[0], L = state.lv;
        const mOk = L.missions.every((m) => p.s[m.i] >= m.v);
        const jOk = (p.janji || []).filter((j) => p.s[JANJI[j].i] >= L.jn[j]).length;
        const gate = gateMet(p, L.tier);
        const win = mOk && jOk >= 2 && p.s.every((v) => v > 0);
        const why = win
            ? (gate ? "Masa jabatan sukses. Syarat naik jabatan terpenuhi." : "Masa jabatan sukses, tapi syarat naik jabatan belum terpenuhi.")
            : `Masa jabatan berakhir: ${!mOk ? "misi belum tercapai" : jOk < 2 ? "janji kampanye banyak yang gagal" : "indikator tidak stabil"}.`;
        mkOver(win, why);
    }

    function startRound() {
        state.sub = "event";
        const every = Math.max(4, state.lv.instrEvery || 6);
        state.instr = (state.round % every === every - 1)
            ? INSTR[(Math.floor(state.round / every) + (state.lv.eventBias || 0)) % INSTR.length]
            : null;
        state.p[0].sidak = 2;
        tickReports();
        addReport();
    }

    function endRound() {
        const q = state.p[0];
        const pa = teamVec(q), av = allocVec(q);
        q.s = q.s.map((v, j) => clamp(v - state.lv.d[j] + pa[j] + av[j] - (j === 0 && q.viral ? 3 : 0), 0, 100));
        if (q.viral) q.viral--;
        q.loyal = clamp(q.loyal + Math.round((q.alloc[3] - 25) / 8), 0, 100);
        q.s[1] = clamp(q.s[1] + Math.round((q.support - 50) / 25), 0, 100);
        if (q.loyal < 35 && state.round % 3 === 0) {
            q.s[0] = clamp(q.s[0] - 2, 0, 100);
            state.log.push(`Pelayanan ${q.name} melambat (loyalitas rendah).`);
        }
        if (checkFail()) return;
        state.round++;
        if (state.round >= state.lv.gov) evaluateTerm();
        else startRound();
    }

    /* ---------- akhir pertandingan & karier ---------- */
    function gateMet(p, tier) {
        const s = p.s, a = p.assets;
        switch (tier) {
            case 0: return s[0] >= 65 && s[1] > 0 && a.sosial >= 2;
            case 1: return s[4] > 60 && a.jaringan.length >= 1;
            case 2: return s[4] > 60 && a.jaringan.length >= 2;
            case 3: return s[3] >= 70 && a.prestasi.length >= 1;
            case 4: return a.logistik >= 10 && p.vehicle != null;
            case 5: return s[1] >= 70 && s[2] >= 70;
            case 6: return a.prestasi.length >= 2 && p.vehicle != null && p.cawapres;
            default: return true;
        }
    }
    function mkOver(win, why) {
        win = Boolean(win);
        state.over = { win, why, sc: score(state.p[0]) };
        state.phase = "end";
        const p = state.p[0];
        const levelNum = state.levelNum || state.lv?.levelNum || 1;
        state.over.levelNum = levelNum;
        state.over.nextLevel = win ? levelNum + 1 : levelNum;
        if (win && !saved) {
            saved = true;
            try { if (state.over.sc > bestGet()) localStorage.setItem(BEST_KEY, String(state.over.sc)); } catch { }
        }
        if (state.career) {
            const ok = win && gateMet(p, state.lv.tier);
            if (ok) career.tier = Math.min(TIERS.length - 1, state.lv.tier + 1);
            if (!win) career.cycle += 1;
            career.sosial = p.assets.sosial;
            career.jaringan = p.assets.jaringan;
            career.logistik = p.assets.logistik;
            career.prestasi = p.assets.prestasi;
            career.skandal = p.assets.skandal;
            for (const b of BADGES) if (b.c(p, win ? 0 : 1, state.lv) && !career.badge.includes(b.id)) career.badge.push(b.id);
            saveCareer(career);
            ui.setup.tier = career.tier;
            // Campaign progress: predefined 1-100 then endless 101+.
            if (win) {
                progress.unlockedLevel = Math.max(progress.unlockedLevel || 1, levelNum + 1);
                progress.currentLevel = levelNum + 1;
                progress.lastResult = { levelNum, win: true, score: state.over.sc };
                saveProgress(progress);
            } else {
                progress.currentLevel = levelNum;
                progress.lastResult = { levelNum, win: false, score: state.over.sc };
                saveProgress(progress);
            }
        }
        rank = Math.max(0, rank + (win ? 10 : -3));
        saveRank(rank);
    }

    /* ---------- aksi ---------- */
    function applyAction(a) {
        if (!state || state.over) return;
        const p = state.p[0], ph = state.phase;
        if (a.type === "cheat") {
            if (a.c === "boost") p.s = p.s.map((v) => Math.min(100, v + 20));
            else if (a.c === "shield") p.shield = true;
            else if (a.c === "money") { p.assets.logistik += 30; }
            else return;
            p.cheat = true;
            state.log.push(`${p.name} memakai cheat.`);
        } else if (a.type === "staff") {
            const need = TIER_CFG[state.lv.tier].staff;
            if (ph !== "staff" || p.staff.length >= need || !(a.i >= 0 && a.i < state.staffOpts.length)) return;
            if (p.staff.some((g) => g.n === state.staffOpts[a.i].n)) return;
            p.staff.push(state.staffOpts[a.i]);
            state.log.push(`${p.name} mengangkat ${p.staff[p.staff.length - 1].n} (${p.staff[p.staff.length - 1].ty}).`);
            if (p.staff.length >= need) { state.phase = "janji"; state.log.push("Pilih 3 janji kampanye."); }
        } else if (a.type === "janji") {
            const j = a.j;
            if (ph !== "janji" || p.janji != null || !Array.isArray(j) || j.length !== 3 ||
                new Set(j).size !== 3 || !j.every((x) => Number.isInteger(x) && x >= 0 && x < JANJI.length)) return;
            p.janji = j;
            state.log.push(`${p.name} berjanji: ${j.map((x) => JANJI[x].l).join(", ")}.`);
            state.phase = "budget"; state.bd = false;
        } else if (a.type === "budget") {
            const b = a.b;
            if (ph !== "budget" || state.bd || !Array.isArray(b) || b.length !== 4 ||
                !b.every((x) => Number.isInteger(x) && x >= 0) || b.reduce((x, y) => x + y, 0) !== 100) return;
            p.alloc = b; state.bd = true;
            state.log.push(`${p.name} menetapkan anggaran.`);
            state.phase = "play"; startRound();
        } else if (a.type === "respond") {
            const r = state.reports.find((x) => x.id === a.id);
            if (ph !== "play" || !r || r.p != null) return;
            if (a.how === 0) {
                if (p.sidak < 1 || p.s[1] <= 5) return;
                p.sidak--;
                r.p = 0; r.viral = false;
                p.s[0] = clamp(p.s[0] + 4, 0, 100);
                p.s[2] = clamp(p.s[2] - 3, 0, 100);
                p.s[1] = clamp(p.s[1] - 2, 0, 100);
                state.log.push(`${p.name} sidak cepat: ${r.h}.`);
            } else if (a.how === 1) {
                if (!p.staff.length || !(a.g >= 0 && a.g < p.staff.length)) return;
                r.p = 1; r.staff = a.g; r.eta = 2 + rnd(3);
                p.s[0] = clamp(p.s[0] - 1, 0, 100);
                state.log.push(`${p.name} mendisposisikan ${r.h} ke ${p.staff[a.g].n}.`);
            } else if (a.how === 2) {
                r.p = 2;
                state.log.push(`${p.name} mengabaikan ${r.h}.`);
            } else return;
            checkFail();
        } else if (a.type === "mutate") {
            if (ph !== "play" || p.staff.length < 2 || !(a.i >= 0 && a.i < p.staff.length)) return;
            const j = (a.i + 1) % p.staff.length;
            const tmp = p.staff[a.i].pos;
            p.staff[a.i].pos = p.staff[j].pos;
            p.staff[j].pos = tmp;
            state.log.push(`${p.name} memutasi ${p.staff[a.i].n} dan ${p.staff[j].n}.`);
        } else if (a.type === "choose") {
            if (ph !== "play" || !(a.i >= 0 && a.i < (state.sub === "instr" ? state.instr.o.length : 3))) return;
            if (state.sub === "instr") {
                const o = state.instr.o[a.i];
                p.s = p.s.map((v, j) => Math.min(100, v + (p.shield && o.e[j] < 0 ? 0 : o.e[j])));
                p.support = clamp(p.support + o.sup, 0, 100);
                p.shield = false;
                state.log.push(`${p.name}: ${o.l} (Dukungan Pusat ${p.support}).`);
                if (checkFail()) return;
                endRound();
            } else {
                const o = state.lv.deck[state.round].o[a.i];
                const e = o.e.map((v) => (p.shield && v < 0 ? 0 : v));
                p.shield = false;
                e[0] += 2; // inisiatif pemain
                if (e[0] <= -4) { p.viral = 2; state.log.push(`#Viral: kebijakan ${p.name} dihujat netizen.`); }
                p.s = p.s.map((v, j) => Math.min(100, v + e[j]));
                state.log.push(`${p.name}: ${o.l}`);
                if (checkFail()) return;
                if (state.instr) { state.sub = "instr"; }
                else endRound();
            }
        } else return;
        state.log = state.log.slice(-7);
        publish();
    }

    function submitAction(a) { applyAction(a); }
    function publish() { render(); }

    const canAct = () => {
        if (!state || state.over || ui.ov) return false;
        const P = state.p[0], ph = state.phase;
        return ph === "staff" ? P.staff.length < TIER_CFG[state.lv.tier].staff
            : ph === "janji" ? P.janji == null
                : ph === "budget" ? !state.bd
                    : ph === "play";
    };
    const confirm = (i) => {
        if (!canAct()) return;
        document.activeElement?.blur?.();
        const ph = state.phase;
        if (ph === "janji") { if (ui.jn.length === 3) submitAction({ type: "janji", j: [...ui.jn] }); return; }
        if (ph === "budget") return submitAction({ type: "budget", b: [...ui.bud] });
        submitAction({ type: ph === "staff" ? "staff" : "choose", i });
    };
    function toggleJn(i) {
        if (!canAct() || state.phase !== "janji") return;
        const k = ui.jn.indexOf(i);
        if (k >= 0) ui.jn.splice(k, 1);
        else { if (ui.jn.length >= 3) ui.jn.shift(); ui.jn.push(i); }
        render();
    }
    function rebal(v, i, n) {
        const o = [0, 1, 2, 3].filter((j) => j !== i);
        const so = o.reduce((a, j) => a + v[j], 0), rest = 100 - n, nv = [...v];
        nv[i] = n;
        o.forEach((j) => { nv[j] = so ? Math.round((v[j] * rest) / so) : Math.round(rest / 3); });
        const jm = o.reduce((m, j) => (nv[j] > nv[m] ? j : m), o[0]);
        nv[jm] = Math.max(0, nv[jm] + 100 - nv.reduce((a, b) => a + b, 0));
        return nv;
    }
    function paintBud() {
        ui.bud.forEach((v, i) => {
            const sl = $(`[data-sl="${i}"]`), t = $(`[data-sv="${i}"]`);
            if (sl) sl.value = v;
            if (t) t.textContent = v + "%";
        });
        const f = $("[data-bf]");
        if (f) f.textContent = "Efek per giliran: " + (vecTxt(allocVec({ alloc: ui.bud })) || "netral");
    }
    function handleInput(e) {
        const lvIn = e.target.closest?.("[data-lv-input]");
        if (lvIn) { ui.setup.level = clamp(+lvIn.value || 1, 1, 9999); return; }
        const sl = e.target.closest?.("[data-sl]");
        if (!sl || !state || state.phase !== "budget" || state.bd) return;
        ui.bud = rebal(ui.bud, +sl.dataset.sl, +sl.value);
        paintBud();
    }
    function newGame(opts = {}) {
        career = loadCareer();
        progress = loadProgress();
        if (ui.setup.mode === "karier") {
            ui.setup.tier = career.tier;
            if (!opts.keepLevel) ui.setup.level = clamp(progress.currentLevel || 1, 1, 9999);
        } else {
            if (!opts.keepLevel) ui.setup.level = clamp(ui.setup.level || 1, 1, 9999);
        }
        if (opts.levelNum) ui.setup.level = clamp(opts.levelNum, 1, 9999);
        state = null; sel = 0; saved = false; ui.jn = []; ui.bud = [25, 25, 25, 25]; ui.tab = "desk";
        newState();
        publish();
    }
    /* ---------- overlay & HUD wiring ---------- */
    function syncHud() {
        const set = (k, v) => {
            const n = $(`[data-hud="${k}"]`);
            if (n && n.textContent !== String(v)) n.textContent = String(v);
        };
        const lvNum = state?.levelNum || ui.setup.level || 1;
        const tierName = state ? state.lv.name : TIERS[clamp(ui.setup.tier || 0, 0, TIERS.length - 1)];
        set("tier", `L${lvNum} · ${tierName}${lvNum > MAX_PREDEFINED_LEVEL ? " · Endless" : ""}`);
        set("round", state ? `${Math.min(state.round + 1, state.lv.term)}/${state.lv.term}` : "—");
        set("score", state ? score(state.p[0]) : 0);
        const P = state?.p[0];
        set("mission", state
            ? `${state.lv.missions.filter((m) => P.s[m.i] >= m.v).length}/${state.lv.missions.length} · ${state.lv.paths} jalur`
            : "0/0");
        set("sidak", P ? P.sidak : 0);
        set("reg", state ? state.lv.reg : "—");
        const label = $("[data-pause] .gui-btn-label");
        if (label) label.textContent = ui.ov === "pause" ? "Resume" : "Pause";
        const pbtn = $("[data-pause]");
        if (pbtn) {
            pbtn.setAttribute("aria-label", ui.ov === "pause" ? "Resume" : "Jeda");
            pbtn.setAttribute("title", ui.ov === "pause" ? "Lanjutkan (P)" : "Jeda (P)");
        }
    }

    // Prioritas: help > cheat > pause > setup. Help menutup overlay lain.
    function setOv(v) {
        if (v === "help") ui.ov = "help";
        else if (v === "cheat") { if (ui.ov !== "help") ui.ov = "cheat"; }
        else if (v === "pause") { if (ui.ov !== "help" && ui.ov !== "cheat") ui.ov = "pause"; }
        else if (v === "setup") { if (!ui.ov) ui.ov = "setup"; }
        else ui.ov = null;
        renderOv();
    }
    function toggleHelp(on) {
        const want = typeof on === "boolean" ? on : ui.ov !== "help";
        if (want) setOv("help");
        else { setOv(null); render(); }
    }
    function toggleCheat(on) {
        const want = typeof on === "boolean" ? on : ui.ov !== "cheat";
        if (want) {
            if (ui.ov === "help") return;
            setOv("cheat");
        } else { setOv(null); render(); }
    }
    function togglePause(on) {
        const want = typeof on === "boolean" ? on : ui.ov !== "pause";
        if (want) {
            if (ui.ov === "help" || ui.ov === "cheat") return;
            setOv("pause");
        } else {
            if (ui.ov !== "pause") return;
            setOv(null); render(); // jadwalkan ulang bot tanpa loncatan waktu
        }
    }
    function closeTop() {
        if (ui.ov === "help") return toggleHelp(false);
        if (ui.ov === "cheat") return toggleCheat(false);
        if (ui.ov === "pause") return togglePause(false);
        if (ui.ov === "setup") { setOv(null); render(); return; }
    }
    function restartGame() {
        setOv(null);
        newGame();
    }

    /* ---------- render ---------- */
    const fx = (e) => e.map((v, j) => v ? `<u class="${v > 0 ? "up" : "dn"}">${ST[j][1]} ${ui.nums ? (v > 0 ? "+" : "") + v : (v > 0 ? "▲" : "▼").repeat(Math.abs(v) >= 8 ? 2 : 1)}</u>` : "").join("");
    const pCard = () => {
        const p = state.p[0];
        const a = p.assets;
        return `<div class="pn-p me"><div class="pn-ph"><b>${esc(p.name)}</b><span>${p.cheat ? "cheat" : TIERS[state.lv.tier]}</span></div>
      <div class="pn-m" style="font-size:11px">${p.staff.length ? p.staff.map((g) => esc(g.n) + "·" + g.ty).join(", ") : "tanpa bawahan"}${p.viral ? " · #viral" : ""}${p.janji ? "<br>Janji: " + jshort(p) : ""}</div>
      <div class="pn-stat"><span>🤝 ${a.sosial}</span><span>🔗 ${a.jaringan.length}</span><span>💰 ${a.logistik}</span><span>⚑ ${a.prestasi.length}</span><span>Dukungan ${p.support}</span></div>
      ${ST.map(([n], j) => `<div class="pn-s"><span>${n}</span><span>${p.s[j]}</span><div class="pn-bar"><i${p.s[j] < 25 ? ' class="lo"' : ""} style="width:${Math.max(0, p.s[j])}%"></i></div></div>`).join("")}</div>`;
    };

    function deskView() {
        const ph = state.phase, P = state.p[0];
        if (ph === "staff") {
            const need = TIER_CFG[state.lv.tier].staff;
            const used = new Set(P.staff.map((g) => g.n));
            return {
                small: P.staff.length >= need ? "Tim sudah lengkap." : `Awal jabatan · pilih ${need - P.staff.length} bawahan lagi`,
                h: "Siapa yang kamu angkat?", dis: P.staff.length >= need,
                items: state.staffOpts.filter((g) => !used.has(g.n)).map((g) => ({
                    l: `${g.n} · ${g.ty} · ${g.pos}`,
                    sub: `Kompetensi ${g.kom} · Loyalitas ${g.loy ?? 60} · Integritas ${g.int} · ${g.info}`,
                    fx: fx(g.d.map((v, j) => (j === 4 ? (g.int <= 3 ? -3 : 0) : v))),
                })),
            };
        }
        if (ph === "janji") {
            return {
                small: P.janji != null ? "Janji sudah diumumkan." : "Kampanye · pilih 3 janji yang ditagih di akhir",
                h: "Janji kampanye", dis: P.janji != null,
                items: JANJI.map((j, i) => ({ l: j.l, sub: `${ST[j.i][0]} ≥ ${state.lv.jn[i]}` })),
            };
        }
        if (ph === "budget") {
            return {
                small: state.bd ? "Anggaran sudah ditetapkan." : "Musrenbang · bagi 100% anggaran antar sektor",
                h: "Alokasi anggaran", dis: state.bd, items: [],
            };
        }
        const ev = state.lv.deck[state.round];
        return {
            small: state.sub === "instr" ? "Instruksi atasan" : `Giliran ${state.round + 1}/${state.lv.term} · Inisiatif +2 Kepercayaan`,
            h: state.sub === "instr" ? state.instr.h : ev.h,
            dis: false,
            items: state.sub === "instr"
                ? state.instr.o.map((o) => ({ l: o.l, sub: `Dukungan Pusat ${o.sup > 0 ? "+" : ""}${o.sup}`, fx: fx(o.e) }))
                : ev.o.map((x) => ({ l: x.l, fx: fx(x.e) })),
        };
    }

    function renderDesk(v) {
        const ph = state.phase;
        if (ph === "staff" || ph === "play") {
            const sd = ph === "play"
                ? `<button class="pn-btn" style="margin-top:10px;width:100%;text-align:left" type="button" data-sidak ${v.dis || state.p[0].sidak < 1 || state.p[0].s[1] <= 5 ? "disabled" : ""}>Sidak lapangan (sisa ${state.p[0].sidak}) · Per +4, Stb −3, Kas −2, padamkan viral</button>` : "";
            const best = ui.hint && ph === "play" ? bestIdx([1, 1, 1, 1, 1], 0) : -1;
            return `<div class="pn-ev"><small>${v.small}</small><h3>${esc(v.h)}</h3><div class="pn-op">
        ${v.items.map((x, i) => `<button class="pn-o${!v.dis && sel === i ? " on" : ""}${best === i ? " hint" : ""}" type="button" data-opt="${i}" ${v.dis ? "disabled" : ""}>
          <span>${esc(x.l)}${x.sub ? `<br><small class="pn-m">${esc(x.sub)}</small>` : ""}</span><span class="pn-fx">${x.fx || ""}</span></button>`).join("")}</div>${sd}</div>`;
        }
        return "";
    }
    function evalOpt(p, o, w, noise, init) {
        const ns = p.s.map((v, i) => Math.min(100, v + (p.shield && o.e[i] < 0 ? 0 : o.e[i]) + (init && i === 0 ? 2 : 0)));
        let sc = ns.reduce((a, v, i) => a + v * (w[i] ?? 1) - (v < 30 ? (30 - v) * 3 : 0), 0);
        if (ns.some((v) => v <= 4)) sc -= 500;
        return sc + Math.random() * noise;
    }
    function bestIdx(w, noise) {
        const ev = state.lv.deck[state.round], p = state.p[0];
        let b = 0, bs = -1e9;
        ev.o.forEach((o, i) => { const s = evalOpt(p, o, w, noise, true); if (s > bs) { bs = s; b = i; } });
        return b;
    }

    function render() {
        const b = ui.content || $("[data-pn-content]") || $("[data-board]");
        if (!b) return;
        if (!state) {
            b.innerHTML = '<p class="pn-m">Memuat permainan…</p>';
            stat("Menunggu"); syncHud(); return;
        }
        const key = state.phase + state.round + ":" + state.sub + ":" + ui.tab;
        if (key !== lastKey) { lastKey = key; sel = 0; if (state.phase === "budget") ui.bud = [...state.p[0].alloc]; }
        const L = state.lv, o = state.over, ph = state.phase, P = state.p[0];
        let mid = "";
        if (o) {
            const best0 = bestGet();
            const naik = state.career && o.win && gateMet(P, L.tier);
            const lvNum = state.levelNum || 1;
            const nextNum = o.win ? lvNum + 1 : lvNum;
            const nextLabel = nextNum > MAX_PREDEFINED_LEVEL ? `Level ${nextNum} (Endless)` : `Level ${nextNum}`;
            mid = `<div class="pn-ev"><h3>${o.win ? "Masa jabatan berhasil" : "Masa jabatan berakhir"}</h3>
        <p class="pn-m">Level ${lvNum}${lvNum > MAX_PREDEFINED_LEVEL ? " (Endless Generator)" : " / 100"} · ${esc(L.title || L.name)}</p>
        <p class="pn-m">${esc(o.why)}${state.career ? (naik ? ` Naik ke ${TIERS[Math.min(TIERS.length - 1, L.tier + 1)]}.` : o.win ? " Syarat naik jabatan belum terpenuhi." : " Jeda 1 siklus, aset karier tetap.") : ""}</p>
        <p>Skor: <b>${o.sc}</b></p>
        <p class="pn-m">Janji: ${jshort(P) || "—"} (${JP(P) >= 0 ? "+" : ""}${JP(P)} poin)</p>
        <p class="pn-m">Modal: Sosial ${P.assets.sosial} · Jaringan ${P.assets.jaringan.length} · Logistik ${P.assets.logistik} · Prestasi ${P.assets.prestasi.length} · Skandal ${P.assets.skandal.length}</p>
        <p class="pn-m">Peringkat: ${rank} · Skor terbaik: ${Math.max(best0, o.sc)}</p>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
          ${o.win ? `<button class="pn-btn" type="button" data-next="${nextNum}">Lanjut ${esc(nextLabel)}</button>` : `<button class="pn-btn" type="button" data-next="${lvNum}">Coba Lagi Level ${lvNum}</button>`}
          <button class="pn-btn" type="button" data-new>Main dari Level Saat Ini</button>
        </div></div>`;
        } else if (ph === "janji") {
            const done = P.janji != null, pick = done ? P.janji : ui.jn;
            mid = `<div class="pn-ev"><small>${done ? "Janji sudah diumumkan." : "Pilih 3 janji kampanye, ditagih di akhir masa jabatan"}</small><h3>Janji kampanye</h3><div class="pn-op">
        ${JANJI.map((j, i) => `<button class="pn-o${pick.includes(i) ? " on" : ""}" type="button" data-jn="${i}" ${done ? "disabled" : ""}><span>${esc(j.l)}<br><small class="pn-m">${ST[j.i][0]} ≥ ${L.jn[i]}</small></span><span class="pn-fx"><u class="up">+${j.g}</u><u class="dn">−${j.b}</u></span></button>`).join("")}</div>
        ${done ? "" : `<button class="pn-btn" style="margin-top:10px;width:100%" type="button" data-janji ${ui.jn.length === 3 ? "" : "disabled"}>Umumkan janji</button>`}</div>`;
        } else if (ph === "budget") {
            const done = state.bd;
            mid = `<div class="pn-ev"><small>${done ? "Anggaran sudah ditetapkan." : "Musrenbang · bagi 100% anggaran antar sektor"}</small><h3>Alokasi anggaran</h3>
        ${SECT.map((n, i) => `<label class="pn-sl"><span>${n}</span><input type="range" min="0" max="100" step="1" value="${ui.bud[i]}" data-sl="${i}" ${done ? "disabled" : ""}><b data-sv="${i}">${ui.bud[i]}%</b></label>`).join("")}
        <p class="pn-m" data-bf></p>
        <p class="pn-m">Loyalitas bawahan saat ini: ${P.loyal}% · efek tim: ${vecTxt(teamVec(P)) || "netral"}</p>
        ${done ? "" : '<button class="pn-btn" style="width:100%" type="button" data-budget>Tetapkan anggaran</button>'}</div>`;
        } else if (ui.tab === "aspirasi") {
            mid = `<div class="pn-ev"><small>Keluhan masuk, urgensi & bola salju viral</small><h3>Aspirasi & Medsos</h3>
        ${state.reports.length ? state.reports.map((r) => {
                const mine = r.p;
                const opts = mine == null ? `<div class="pn-ra">
              <button class="pn-btn" type="button" data-resp="0" data-id="${r.id}" ${P.sidak < 1 || P.s[1] <= 5 ? "disabled" : ""}>Respon Cepat</button>
              ${P.staff.length ? `<select data-assign="${r.id}">${P.staff.map((g, i) => `<option value="${i}">${esc(g.n)} · ${g.pos}</option>`).join("")}</select><button class="pn-btn" type="button" data-resp="1" data-id="${r.id}">Disposisi</button>` : ""}
              <button class="pn-btn" type="button" data-resp="2" data-id="${r.id}">Abaikan</button></div>`
                    : `<p class="pn-m">Status: ${mine === 0 ? "respon cepat" : mine === 1 ? `disposisi (${r.eta > 0 ? r.eta + " giliran lagi" : "selesai"})` : "diabaikan"}.</p>`;
                return `<div class="pn-rp${r.viral ? " viral" : ""}"><div class="pn-rh"><span>${esc(r.h)}</span><span class="pn-tag${r.viral ? " hot" : ""}">${r.viral ? "#VIRAL" : "⌛" + r.timer}</span></div>
            <div class="pn-rb">${esc(r.b)}</div>
            <div class="pn-stat"><span>Urgensi ${"▲".repeat(r.u)}</span><span>Kebutuhan: ${r.need}</span>${mine == null && !r.viral ? `<span>sisa ${r.timer} giliran</span>` : ""}</div>${opts}</div>`;
            }).join("") : '<p class="pn-m">Belum ada laporan warga masuk.</p>'}
        <p class="pn-m">Respon Cepat: Per +4, Stb −3, Kas −2. Disposisi: selesai permanen 2–4 giliran; cocokkan pos & kompetensi staf.</p></div>`;
        } else if (ui.tab === "tim") {
            mid = `<div class="pn-ev"><small>Manajemen bawahan</small><h3>Jajaran Bawahan</h3>
        <div class="pn-stat"><span>Loyalitas: <b>${P.loyal}%</b></span><span>Integritas rata-rata: ${P.staff.length ? Math.round(P.staff.reduce((a, g) => a + g.int, 0) / P.staff.length) : "—"}</span></div>
        ${P.staff.length ? P.staff.map((g, i) => `<div class="pn-mem"><div><b>${esc(g.n)}</b> · ${g.ty}<br><small class="pn-m">${esc(g.pos)} · Kom ${g.kom} · Loy ${g.loy ?? 60} · Itg ${g.int}</small></div><button class="pn-btn" type="button" data-mut="${i}" ${ph !== "play" || P.staff.length < 2 ? "disabled" : ""}>Mutasi</button></div>`).join("") : '<p class="pn-m">Jabatan ini tidak punya bawahan. Kelola lingkungan sendiri.</p>'}
        <p class="pn-m">Loyalitas dipengaruhi porsi Gaji pegawai di musrenbang. Di bawah 35%, pelayanan melambat dan efek tim melemah. Salah disposisi ke Penjilat/Itg rendah memicu penyelewengan.</p></div>`;
        } else {
            const v = deskView();
            mid = renderDesk(v);
        }

        b.innerHTML = `
      <div class="pn-pl">${pCard()}</div>
      <p class="pn-m" style="margin:6px 0 0">Level ${state.levelNum || 1}${(state.levelNum||1) > MAX_PREDEFINED_LEVEL ? " (Endless)" : " / 100"} · ${esc(L.title || L.name)}</p>
      <p class="pn-m" style="margin:2px 0 0">${esc(L.objective || "")}</p>
      <p class="pn-m" style="margin:2px 0 0">Misi (+20): ${L.missions.map((m) => `${ST[m.i][0]} ≥ ${m.v}`).join(" dan ")} · ${L.paths} jalur</p>
      <div class="pn-tabs">${TAB.map((t, i) => `<button class="pn-tab${ui.tab === t ? " on" : ""}" type="button" data-tab="${t}">${["Meja Kerja", "Aspirasi", "Bawahan"][i]}${t === "aspirasi" ? `<b>${state.reports.filter((r) => r.p == null).length}</b>` : ""}</button>`).join("")}</div>
      ${mid}
      <ul class="pn-log">${state.log.slice(-3).map((t) => `<li>${esc(t)}</li>`).join("")}</ul>
      <p class="pn-kb">Keyboard: ← → pilih, Enter konfirmasi, Tab ganti tab, S sidak, H bantuan, C cheat, P jeda, R restart.</p>`;

        stat(o ? "Selesai" : ph === "staff" ? "Pilih tim" : ph === "janji" ? "Kampanye" : ph === "budget" ? "Musrenbang" : ph === "play" ? "Giliranmu" : "Menunggu");
        syncHud();
        if (ph === "budget" && !o) paintBud();
    }

    function renderOv() {
        for (const name of ["help", "cheat", "pause", "setup"]) {
            const node = $(`[data-ov="${name}"]`);
            if (node) node.hidden = ui.ov !== name;
        }
        if (ui.ov === "cheat") {
            const nums = $('[data-ca-label="nums"]'), hint = $('[data-ca-label="hint"]');
            if (nums) {
                setToggleLabel(nums, "Tampilkan angka efek: " + (ui.nums ? "ON" : "OFF"));
                nums.classList.toggle("on", Boolean(ui.nums));
                const em = nums.querySelector("em"); if (em) em.textContent = ui.nums ? "ON" : "OFF";
            }
            if (hint) {
                setToggleLabel(hint, "Sorot opsi terbaik: " + (ui.hint ? "ON" : "OFF"));
                hint.classList.toggle("on", Boolean(ui.hint));
                const em = hint.querySelector("em"); if (em) em.textContent = ui.hint ? "ON" : "OFF";
            }
        }
        if (ui.ov === "setup") {
            const body = $("[data-setup-body]");
            if (body) body.innerHTML = `
        <p class="pn-m">Mode:</p>
        ${[["karier", "Karier (RT \u2192 Presiden)"], ["sandbox", "Sandbox (pilih jabatan & wilayah)"]].map(([k, l]) => `<button class="gui-btn" type="button" data-md="${k}">${ui.setup.mode === k ? "\u25cf " : "\u25cb "}${l}</button>`).join("")}
        <p class="pn-m">Level campaign (1-100 handcrafted, 101+ endless generator):</p>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
          <button class="gui-btn" type="button" data-lv-d="-1">-1</button>
          <input type="number" min="1" max="9999" value="${ui.setup.level || 1}" data-lv-input style="width:90px;border:1px solid var(--l);border-radius:8px;padding:8px;background:Canvas;color:CanvasText">
          <button class="gui-btn" type="button" data-lv-d="1">+1</button>
          <span class="pn-m">Terbuka: L${progress.unlockedLevel || 1}</span>
        </div>
        <p class="pn-m">Jabatan (sandbox override / info):</p>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">${TIERS.map((t, i) => `<button class="gui-btn" type="button" data-tr="${i}" style="font-size:12px">${ui.setup.tier === i ? "\u25cf " : ""}${esc(t)}</button>`).join("")}</div>
        <p class="pn-m">Wilayah:</p>
        ${REG.map((r, i) => `<button class="gui-btn" type="button" data-rg="${i}">${ui.setup.reg === i ? "\u25cf " : ""}${r[0]}</button>`).join("")}
        <p class="pn-m">Peringkat: ${rank} \u00b7 Jabatan tersimpan: ${TIERS[career.tier]} \u00b7 Level tersimpan: ${progress.currentLevel || 1} \u00b7 Siklus tunggu: ${career.cycle}</p>`;
        }
        syncHud();
    }

    /* ---------- input ---------- */
    function handleClick(event) {
        const t = (s) => event.target.closest(s);
        if (t("[data-exit]")) return onExit();
        if (t("[data-help]")) return toggleHelp();
        if (t("[data-help-close]")) return toggleHelp(false);
        if (t("[data-cheats]") || t("[data-cheat]")) return toggleCheat();
        if (t("[data-pause]")) return togglePause();
        if (t("[data-resume]")) return togglePause(false);
        if (t("[data-restart]")) return restartGame();
        if (t("[data-setup]")) return setOv("setup");
        if (t("[data-close]") || event.target.matches(".gui-ov")) return closeTop();
        const ca = t("[data-ca]");
        if (ca) {
            const c = ca.dataset.ca;
            if (["boost", "money", "shield"].includes(c)) submitAction({ type: "cheat", c });
            else { ui[c] = !ui[c]; render(); }
            return renderOv();
        }
        const md = t("[data-md]"), tr = t("[data-tr]"), rg = t("[data-rg]"), lvd = t("[data-lv-d]");
        if (md) { ui.setup.mode = md.dataset.md; if (ui.setup.mode === "karier") { ui.setup.tier = career.tier; ui.setup.level = progress.currentLevel || 1; } renderOv(); return; }
        if (lvd) { ui.setup.level = clamp((+ui.setup.level || 1) + (+lvd.dataset.lvD || 0), 1, 9999); renderOv(); return; }
        if (tr) { ui.setup.tier = +tr.dataset.tr; renderOv(); return; }
        if (rg) { ui.setup.reg = +rg.dataset.reg; renderOv(); return; }
        if (t("[data-start]")) { setOv(null); return newGame(); }
        const tab = t("[data-tab]");
        if (tab) { ui.tab = tab.dataset.tab; sel = 0; return render(); }
        const resp = t("[data-resp]");
        if (resp) {
            const sel2 = root.querySelector(`[data-assign="${resp.dataset.id}"]`);
            const how = +resp.dataset.resp;
            submitAction({ type: "respond", id: resp.dataset.id, how, g: how === 1 ? +(sel2?.value ?? 0) : undefined });
            return;
        }
        const mut = t("[data-mut]");
        if (mut) { submitAction({ type: "mutate", i: +mut.dataset.mut }); return; }
        const jn = t("[data-jn]");
        if (jn) return toggleJn(+jn.dataset.jn);
        if (t("[data-janji]") || t("[data-budget]")) return confirm(0);
        const next = t("[data-next]");
        if (next) { ui.setup.level = +next.dataset.next || 1; if (state?.career) { progress.currentLevel = ui.setup.level; saveProgress(progress); } return newGame({ keepLevel: true, levelNum: ui.setup.level }); }
        if (t("[data-new]")) return newGame();
        if (t("[data-sidak]")) { if (canAct() && state.phase === "play") submitAction({ type: "respond", how: 0, id: state.reports.find((r) => r.p == null)?.id || "" }); return; }
        const op = t("[data-opt]");
        if (op && !op.disabled) {
            const i = +op.dataset.opt;
            if (coarse && sel !== i) { sel = i; return render(); }
            return confirm(i);
        }
        const pad = t("[data-pad]");
        if (pad && canAct()) {
            const a = pad.dataset.pad;
            if (a === "ok") return confirm(sel);
            sel = (sel + (a === "next" ? 1 : 2)) % Math.max(1, deskView().items.length);
            render();
        }
    }

    function handleKey(e) {
        if (e.ctrlKey || e.metaKey || e.altKey || !root.isConnected) return;
        if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
        const k = e.key;
        const code = e.code || "";
        const isHelp = code === "KeyH" || k === "h" || k === "H" || k === "?";
        const isCheat = code === "KeyC" || k === "c" || k === "C";
        const isPause = code === "KeyP" || k === "p" || k === "P";
        // Prioritas: help → cheat → pause → Escape → aksi game.
        if (isHelp) { e.preventDefault(); return toggleHelp(); }
        if (isCheat) { e.preventDefault(); return toggleCheat(); }
        if (isPause) { e.preventDefault(); return togglePause(); }
        if (k === "Escape") { e.preventDefault(); return closeTop(); }
        if (ui.ov) {
            if (k === "Enter") { e.preventDefault(); return closeTop(); }
            return;
        }
        if (code === "KeyR" || k === "r" || k === "R") { e.preventDefault(); return restartGame(); }
        if (k === "Tab") {
            e.preventDefault();
            ui.tab = TAB[(TAB.indexOf(ui.tab) + 1) % TAB.length]; sel = 0; return render();
        }
        if (k === "a" || k === "A") { ui.tab = "aspirasi"; sel = 0; return render(); }
        if (k === "t" || k === "T") { ui.tab = "tim"; sel = 0; return render(); }
        if (!canAct()) return;
        if (state.phase === "janji" && /^[1-9]$|^10$/.test(k)) { e.preventDefault(); return toggleJn(+k - 1); }
        if (k === "s" || k === "S") {
            if (state.phase === "play") {
                e.preventDefault();
                const r = state.reports.find((x) => x.p == null);
                if (r) submitAction({ type: "respond", how: 0, id: r.id });
            }
        } else if (k === "ArrowLeft" || k === "ArrowUp") {
            e.preventDefault(); sel = (sel + 2) % Math.max(1, deskView().items.length); render();
        } else if (k === "ArrowRight" || k === "ArrowDown") {
            e.preventDefault(); sel = (sel + 1) % Math.max(1, deskView().items.length); render();
        } else if (/^[1-9]$/.test(k)) { e.preventDefault(); confirm(+k - 1); }
        else if (k === "Enter" || k === " ") { e.preventDefault(); confirm(sel); }
    }

    root.addEventListener("click", handleClick);
    root.addEventListener("input", handleInput);
    document.addEventListener("keydown", handleKey);

    try {
        if (!localStorage.getItem(HELP_KEY)) { localStorage.setItem(HELP_KEY, "1"); ui.ov = "help"; }
    } catch { }
    renderOv();

    newState();
    render();
    renderOv();

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"pemimpin-nusantara"));
            root.removeEventListener("click", handleClick);
            document.removeEventListener("keydown", handleKey);
            root.removeEventListener("input", handleInput);
            root.replaceChildren();
        },
    };
}

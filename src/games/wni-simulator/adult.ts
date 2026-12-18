/*
 * Adult job/business registry (Bab 1-6): 46 playable zone loops.
 * A shift is one selected day resolved by session.ts against this data:
 * pay range, energy/stress/health costs and reputation effect.
 * Angkot is the Bab 2 template variant (fixed route, many passengers,
 * ngetem, setoran) — see its `template` flag.
 */

export interface AdultJob {
  id: string;
  name: string;
  bab: 1 | 2 | 3 | 4 | 5 | 6;
  zone: string;
  payMin: number;
  payMax: number;
  energyCost: number;
  stressAdd: number;
  healthAdd: number;
  repAdd: number;
  template?: boolean;
  /** Multi-step shift loop: each performJob call advances one step. */
  steps: readonly string[];
}

const STEP_OVERRIDES: Record<string, readonly string[]> = {
  serabutan: ["Cari majikan harian", "Kerja serabutan", "Terima upah"],
  "kos-kelola": ["Cek kamar & fasilitas", "Tagih sewa", "Tangani keluhan penghuni"],
  "warung-pemilik": ["Belanja grosir", "Susun rak & layani eceran", "Catat kas & buku utang"],
  maling: ["Amati target yang lengah", "Ambil barang tanpa kekerasan", "Jual hasil ke penadah (berisiko)"],
  tukang: ["Ukur & diagnosa kerusakan", "Perbaiki / pasang / cat", "Serah terima ke pemilik"],
  satpam: ["Patroli titik jaga", "Catat tamu & pantau CCTV", "Tangani insiden non-kekerasan"],
  ojol: ["Terima order aplikasi", "Jemput penumpang/barang", "Antar sampai tujuan", "Selesai & rating"],
  kurir: ["Sortir paket per rute", "Muat ke kendaraan", "Antar ke alamat patokan", "Minta tanda terima"],
  taxi: ["Standby di pangkalan", "Jemput penumpang", "Antar dengan argometer", "Terima tarif"],
  travel: ["Jemput penumpang titik demi titik", "Jalan trayek terjadwal", "Turunkan di tujuan"],
  bis: ["Manifest & naikkan penumpang", "Jalan rute antarkota", "Istirahat rest area", "Tiba di terminal tujuan"],
  truk: ["Muat kargo di gudang", "Jalan rute jauh (solar & kondisi)", "Istirahat pengemudi", "Bongkar & tanda terima"],
  angkot: ["Ambil angkot & isi bensin", "Ngetem di terminal", "Naik-turunkan penumpang sepanjang trayek", "Setor ke pemilik"],
  ambulans: ["Terima dispatch RS", "Jemput & stabilkan pasien", "Antar prioritas ke RS", "Serah terima"],
  pemadam: ["Dispatch kebakaran", "Posisikan selang & padamkan", "Selamatkan penghuni/harta", "Laporan pasca-kejadian"],
  warteg: ["Belanja bahan di pasar", "Masak menu hari ini", "Saji di etalase", "Tutup kas & kasbon"],
  bakso: ["Buat kuah & bakso", "Keliling bunyikan mangkok", "Layani racikan pelanggan"],
  angkringan: ["Cari titik & gelar tikar", "Bakar sate & seduh wedang", "Layani & dengar obrolan malam"],
  warkop: ["Racik kopi & gorengan", "Layani meja-meja", "Jaga suasana & dengar cerita"],
  koki: ["Terima antrean pesanan", "Masak per stasiun", "Plating & serah ke pelayan"],
  barista: ["Terima pesanan kopi", "Ekstraksi & susu presisi", "Sajikan signature drink"],
  bartender: ["Siapkan bar & stok racikan", "Racik minuman pesanan", "Layani tamu malam"],
  resto: ["Cek stok & menu", "Kelola dapur & lantai", "Layani & tangani ulasan"],
  minimarket: ["Restok rak", "Kasir & antrean", "Tutup kas & evaluasi"],
  laundry: ["Terima & timbang cucian", "Sortir, cuci, keringkan", "Setrika, lipat & antar"],
  warnet: ["Atur billing & PC", "Layani gamer/pelajar", "Jaga jaringan & listrik"],
  bengkel: ["Terima & diagnosa kendaraan", "Servis komponen", "Cuci, test drive & serah terima"],
  spbu: ["Layani kendaraan di pompa", "Pantau tangki & antrean", "Shift & keamanan"],
  barber: ["Terima antrean pelanggan", "Potong/cukur sesuai request", "Sterilkan alat & tagih"],
  sales: ["Kunjungi toko target", "Tawarkan & negosiasi", "Deal & komisi"],
  olshop: ["Urus listing & harga", "Packing order", "Kirim via kurir & tangani ulasan"],
  streamer: ["Setup & mulai live", "Interaksi penonton", "Tutup siaran & gift"],
  vlogger: ["Rekam momen di lapangan", "Edit video", "Unggah & baca tren"],
  petani: ["Olah & tanam", "Rawat (air, pupuk, hama)", "Panen", "Jual hasil"],
  pekebun: ["Rawat kebun tahunan", "Pangkas & pupuk", "Panen & proses awal", "Jual ke koperasi"],
  peternak: ["Beri pakan & bersihkan kandang", "Rawat kesehatan ternak", "Kumpulkan hasil ternak", "Jual hasil"],
  penambang: ["Gali & angkut mineral", "Cek keselamatan kerja", "Jual ke depot"],
  nelayan: ["Siap berangkat & bekal", "Tebar alat tangkap", "Angkat hasil", "Lelang di TPI"],
  dokter: ["Terima pasien & anamnesa", "Diagnosa & tangani", "Catatan medis / rujukan"],
  polisi: ["Patroli / respons laporan", "Tangani situasi non-kekerasan", "Buat berita acara"],
  hakim: ["Pelajari berkas perkara", "Dengar para pihak", "Putuskan perkara"],
  tni: ["Terima perintah dinas", "Laksanakan tugas kemanusiaan", "Lapor kembali"],
  pilot: ["Pre-flight & jadwal bandara", "Terbang rute antarkota", "Mendarat & laporan"],
  masinis: ["Cek rangkaian & jadwal", "Jalan rute rel terjadwal", "Berhenti di stasiun tujuan"],
  nahkoda: ["Cek kapal & muatan pelabuhan", "Berlayar sesuai cuaca/arus", "Sandar & bongkar muatan"],
  "warga-admin": ["Antre ke loket kelurahan", "Lengkapi berkas", "Terima layanan warga"],
};

function stepsFor(id: string, bab: AdultJob["bab"]): readonly string[] {
  const custom = STEP_OVERRIDES[id];
  if (custom) return custom;
  if (bab === 2) return ["Terima order/trayek", "Jemput/muat", "Antar sampai tujuan", "Selesai & dibayar"];
  if (bab === 3) return ["Siapkan bahan", "Masak/racik", "Layani pelanggan", "Tutup & hitung kas"];
  if (bab === 5) return ["Siapkan alat & bekal", "Kerja di lapangan", "Kumpulkan hasil", "Jual hasil"];
  return ["Mulai shift", "Kerjakan tugas utama", "Selesaikan & terima hasil"];
}

const j = (
  id: string,
  name: string,
  bab: AdultJob["bab"],
  zone: string,
  payMin: number,
  payMax: number,
  energyCost: number,
  stressAdd: number,
  repAdd: number,
  healthAdd = 0,
  template = false,
): AdultJob => ({ id, name, bab, zone, payMin, payMax, energyCost, stressAdd, healthAdd, repAdd, template, steps: stepsFor(id, bab) });

export const ADULT_JOBS: readonly AdultJob[] = [
  // Bab 1 — Bertahan & Mandiri
  j("serabutan", "Serabutan Harian", 1, "Kota Padat", 40000, 90000, 16, 4, 1),
  j("kos-kelola", "Kos: Tinggal & Kelola", 1, "Rumah Kos", 30000, 120000, 6, 3, 2),
  j("warung-pemilik", "Warung Kelontong (Pemilik)", 1, "Warung", 50000, 160000, 12, 5, 2),
  j("maling", "Maling (Berisiko)", 1, "Gang Malam", 0, 220000, 10, 10, -8),
  j("tukang", "Tukang Perbaikan", 1, "Lokasi Proyek", 80000, 200000, 18, 4, 2, -2),
  j("satpam", "Satpam Shift", 1, "Pos Satpam", 70000, 130000, 12, 4, 1),
  // Bab 2 — Kerja Bergerak
  j("ojol", "Ojol", 2, "Kota Kerja", 60000, 180000, 16, 6, 2),
  j("kurir", "Kurir Paket", 2, "Gudang Kurir", 55000, 150000, 15, 5, 1),
  j("taxi", "Taxi Pangkalan", 2, "Pangkalan Taksi", 80000, 220000, 14, 5, 2),
  j("travel", "Travel Shuttle", 2, "Terminal Travel", 120000, 300000, 18, 6, 2),
  j("bis", "Supir Bis Antarkota", 2, "Terminal Bis", 150000, 380000, 22, 7, 2),
  j("truk", "Supir Truk Kargo", 2, "Gudang Kargo", 160000, 420000, 24, 8, 2, -2),
  j("angkot", "Angkot Trayek (Setoran)", 2, "Terminal Angkot", 40000, 200000, 15, 7, 2, 0, true),
  j("ambulans", "Ambulans Shift", 2, "Rumah Sakit", 180000, 350000, 20, 10, 4),
  j("pemadam", "Pemadam Kebakaran", 2, "Stasiun Pemadam", 150000, 320000, 22, 9, 4, -2),
  // Bab 3 — Dagang Kuliner Kecil
  j("warteg", "Warteg (Masak & Jual)", 3, "Warteg", 90000, 260000, 18, 7, 3),
  j("bakso", "Bakso Keliling", 3, "Rute Bakso", 70000, 190000, 16, 5, 3),
  j("angkringan", "Angkringan Malam", 3, "Titik Angkringan", 60000, 170000, 14, 4, 3),
  j("warkop", "Warkop (Racik & Dengar)", 3, "Warkop", 65000, 180000, 13, 4, 3),
  j("koki", "Koki Shift", 3, "Dapur", 110000, 280000, 17, 6, 3),
  j("barista", "Barista Shift", 3, "Bar Kopi", 80000, 200000, 12, 4, 2),
  j("bartender", "Bartender Malam", 3, "Bar Minuman", 100000, 260000, 14, 7, 2),
  // Bab 4 — Usaha, Ritel & Jasa
  j("resto", "Resto (Kelola)", 4, "Resto", 200000, 600000, 18, 8, 4),
  j("minimarket", "Minimarket (Kasir & Stok)", 4, "Minimarket", 110000, 260000, 13, 6, 2),
  j("laundry", "Laundry Kiloan", 4, "Outlet Laundry", 80000, 210000, 13, 5, 2),
  j("warnet", "Warnet (Billing & PC)", 4, "Warnet", 90000, 240000, 12, 6, 2),
  j("bengkel", "Bengkel (Servis)", 4, "Bengkel", 120000, 330000, 17, 6, 3),
  j("spbu", "SPBU (Operator & Tangki)", 4, "SPBU", 110000, 270000, 13, 6, 2),
  j("barber", "Barber", 4, "Barbershop", 70000, 200000, 11, 3, 3),
  j("sales", "Sales Lapangan", 4, "Rute Toko", 90000, 250000, 16, 7, 2),
  j("olshop", "Online Shop Seller", 4, "Gudang Online", 60000, 320000, 12, 8, 1),
  j("streamer", "Streamer", 4, "Studio Streaming", 0, 450000, 15, 9, 2),
  j("vlogger", "Vlogger", 4, "Lapangan Konten", 40000, 380000, 16, 7, 2),
  // Bab 5 — Produsen
  j("petani", "Petani", 5, "Sawah", 70000, 230000, 20, 5, 2, 2),
  j("pekebun", "Pekebun", 5, "Kebun Tahunan", 90000, 300000, 19, 5, 2, 2),
  j("peternak", "Peternak", 5, "Kandang Ternak", 100000, 320000, 18, 6, 2, 1),
  j("penambang", "Penambang", 5, "Area Tambang", 140000, 400000, 24, 9, 1, -4),
  j("nelayan", "Nelayan", 5, "Dermaga & Laut", 80000, 280000, 20, 6, 2, 1),
  // Bab 6 — Warga Seutuhnya
  j("dokter", "Dokter Praktik", 6, "RS Kecil", 300000, 700000, 18, 10, 5),
  j("polisi", "Polisi Fiktif", 6, "Pos Polisi", 180000, 350000, 16, 8, 4),
  j("hakim", "Hakim Fiktif", 6, "Pengadilan", 320000, 650000, 12, 8, 5),
  j("tni", "TNI (Dinas & Kemanusiaan)", 6, "Pos TNI", 170000, 330000, 20, 7, 4, 3),
  j("pilot", "Pilot Rute", 6, "Bandara", 500000, 1200000, 16, 8, 5),
  j("masinis", "Masinis", 6, "Stasiun Kereta", 220000, 480000, 16, 7, 4),
  j("nahkoda", "Nahkoda Kapal", 6, "Pelabuhan", 280000, 650000, 20, 8, 4),
  j("warga-admin", "Warga: Admin & Sosial", 6, "Kelurahan", 0, 60000, 6, 2, 5, 0, true),
];

export function jobsByBab(bab: AdultJob["bab"]): AdultJob[] {
  return [...ADULT_JOBS].filter((job) => job.bab === bab);
}

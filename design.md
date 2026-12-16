# Game Platform — Design Document

> **Dokumen:** `design.md`  
> **Status:** Baseline desain v2 — Retro Pixel OS  
> **Jenis produk:** Static browser-game hub  
> **Target perangkat:** Desktop, tablet, dan mobile  
> **Hosting dashboard:** GitHub Pages  
> **Multiplayer:** Firebase Realtime Database (private two-player rooms)

---

## 1. Ringkasan Produk

**Game Platform** adalah portal permainan berbasis browser yang mengumpulkan game-game sederhana dalam satu dashboard. Pengguna dapat menemukan game, membuka halaman detail, lalu langsung bermain tanpa memasang aplikasi.

Dashboard dan aset inti disajikan sebagai situs statis melalui GitHub Pages. Setiap game dimuat sesuai kebutuhan (*on demand*) agar halaman awal tetap ringan. Pertandingan solo berjalan sepenuhnya di browser. Game yang mendukung dua pemain dapat memakai private room melalui Firebase Realtime Database untuk menemukan room berdasarkan kode undangan, mengelola presence pemain, meneruskan aksi, dan menyinkronkan state pertandingan.

Seluruh pengalaman dibungkus dalam metafora **desktop OS 9x**: wallpaper teal, jendela chrome perak dengan title bar navy, taskbar, ikon pixel 16×16, dan tipografi monospace retro. Metafora ini adalah lapisan presentasi; arsitektur, kontrak modul, dan alur multiplayer tetap seperti dijelaskan di dokumen ini.

### 1.1 Prinsip utama

1. **Game first:** akses ke daftar game dan tombol bermain harus menjadi fokus utama.
2. **Retro OS:** antarmuka terasa seperti membuka komputer jadul dengan desktop, jendela, taskbar, dan dialog yang konsisten. Chrome platform tidak boleh bersaing dengan area permainan.
3. **Pixel-perfect:** border, ikon, bayangan, dan ukuran chrome selaras pada grid integer. Tidak ada sudut membulat, gradient halus, atau bayangan blur pada chrome.
4. **Responsive by default:** seluruh alur utama dapat digunakan dengan nyaman memakai mouse, keyboard, maupun sentuhan.
5. **Load on demand:** kode game tidak dimuat sebelum pengguna memilih game tersebut.
6. **Local-first:** mode solo tidak membutuhkan akun, database, atau koneksi backend.
7. **Multiplayer terisolasi:** komunikasi multiplayer hanya aktif pada game dan room yang membutuhkannya.
8. **Modular:** setiap game mengikuti kontrak integrasi yang sama agar dapat ditambahkan tanpa mengubah dashboard secara besar-besaran.
9. **Ikon terpusat:** seluruh ikon UI dan cover art berasal dari `JS/icons.js` (satu sumber path SVG pixel, `viewBox 0 0 16 16`, `fill currentColor`, `shape-rendering crispEdges`, tanpa stroke). Dilarang memakai glyph Unicode sebagai ikon atau menulis SVG inline baru di komponen.
10. **UI game terpusat:** seluruh chrome game (HUD, panel info, tombol kontrol, overlay, touch pad) dibuat oleh satu UI kit (`JS/game-ui.js` + `CSS/game-ui.css`). Modul game hanya mengirim data dan logika gameplay.

### 1.2 Sistem ikon

- `JS/icons.js` menyimpan `paths`, `iconPaths()`, `iconSVG()`, `hydrateIcons()`, dan `setIcon()`.
- Semua ikon adalah **pixel icon** pada grid 16×16: path disusun dari bentuk yang menempel pada koordinat integer, dirender dengan `fill: currentColor`, tanpa stroke, dan `shape-rendering: crispEdges`.
- `JS/game-icons.js` memetakan tiap id game ke nama ikon; generator manifest memakai pemetaan ini untuk seluruh cover art.
- Placeholder HTML: `<span class="icon" data-icon="nama"></span>`; diisi saat boot oleh `hydrateIcons()`.
- Ikon dinamis (tema, favorit, status koneksi) memakai `setIcon()` / `iconSVG()` langsung.
- Setiap id ikon yang dipakai di HTML, manifest, atau UI kit wajib memiliki path pixel. Glyph Unicode tidak dipakai sebagai ikon, dekorasi chrome, maupun pengganti ikon.

---

## 2. Sasaran dan Batasan

### 2.1 Sasaran produk

- Menyediakan katalog game sederhana dalam satu website.
- Membuat pengguna dapat memulai permainan dalam sesedikit mungkin langkah.
- Menampilkan informasi penting setiap game: nama, kategori, deskripsi singkat, jumlah pemain, dan dukungan perangkat.
- Menyediakan pengalaman solo yang berjalan di browser.
- Mendukung private room untuk game dua pemain yang kompatibel.
- Memastikan layout dan kontrol dapat digunakan pada layar kecil maupun besar.
- Menghadirkan chrome OS retro yang konsisten di dashboard, lobby, dan shell game.
- Mempermudah penambahan game baru melalui metadata dan modul mandiri.

### 2.2 Di luar cakupan versi awal

- Akun pengguna permanen, profil publik, dan sistem pertemanan.
- Chat publik, voice chat, atau matchmaking global.
- Leaderboard lintas perangkat yang membutuhkan backend tepercaya.
- Pembelian dalam aplikasi, iklan, atau sistem mata uang virtual.
- Game 3D berat atau game yang membutuhkan server simulasi khusus.
- Jaminan anti-cheat penuh untuk pertandingan yang hanya memakai client dan Firebase.
- Emulator desktop penuh: jendela tidak dapat digeser, di-resize bebas, atau di-minimize seperti OS sungguhan.

### 2.3 Asumsi desain

- Dashboard tidak menyimpan data permainan penting di server.
- Game solo menyimpan pengaturan atau progres lokal melalui browser storage bila diperlukan.
- Firebase hanya digunakan oleh modul multiplayer, bukan sebagai ketergantungan global untuk semua game.
- Identitas tamu menggunakan Firebase Anonymous Authentication atau mekanisme autentikasi setara agar akses database dapat dibatasi per pengguna.
- Game yang membutuhkan sinkronisasi real-time harus mendefinisikan aturan siapa yang berwenang menentukan state, misalnya host-authoritative atau turn-based.
- Efek CRT adalah lapisan presentasi opsional yang tidak boleh mengubah state game atau menghalangi input.

---

## 3. Pengguna dan Skenario Penggunaan

### 3.1 Pengguna utama

- **Casual player:** ingin membuka game sederhana dan langsung bermain.
- **Returning player:** ingin menemukan kembali game yang pernah dimainkan.
- **Two-player user:** ingin bermain dengan satu teman melalui kode room pribadi.
- **Mobile player:** ingin bermain dengan kontrol sentuh tanpa harus memperbesar atau menggeser halaman secara tidak perlu.

### 3.2 Skenario utama

**A. Memulai game solo**

1. Pengguna membuka dashboard dan melihat jendela katalog.
2. Pengguna memilih game dari katalog atau pencarian.
3. Pengguna membuka jendela detail game dan memilih **Play Solo**.
4. Modul game dimuat ke dalam jendela `GAME.EXE`.
5. Pengguna bermain; hasil dan pengaturan lokal ditangani oleh game.
6. Pengguna memilih **Back to Games** untuk kembali ke katalog.

**B. Membuat private room**

1. Pengguna membuka game yang mendukung dua pemain.
2. Pengguna memilih **Create Room**.
3. Aplikasi membuat identitas tamu bila belum tersedia, lalu membuat room di Firebase.
4. Aplikasi menampilkan kode atau tautan undangan di jendela **Network**.
5. Pemain kedua membuka game yang sama dan memasukkan kode undangan.
6. Kedua pemain melihat status koneksi dan kesiapan.
7. Host memulai pertandingan setelah kedua pemain siap.

**C. Bergabung ke private room**

1. Pengguna memilih **Join Room**.
2. Pengguna memasukkan kode undangan.
3. Aplikasi memeriksa room, kapasitas, versi game, dan status room.
4. Pengguna masuk sebagai pemain kedua.
5. UI menampilkan status **Waiting**, **Ready**, atau pesan kesalahan yang relevan.

---

## 4. Arsitektur Informasi

### 4.1 Struktur navigasi

Navigasi utama dibuat sesingkat mungkin. Setiap tujuan dirender sebagai satu jendela atau dialog:

- **Home / Games:** jendela katalog seluruh game.
- **Game Detail:** jendela properti game, informasi pemain, dan pilihan mode.
- **Game Screen:** jendela `GAME.EXE` berisi area permainan, kontrol, status, dan menu jeda.
- **Room Lobby:** jendela **Network** untuk membuat atau bergabung ke private room, status pemain, dan tombol siap.
- **Settings:** jendela **Control Panel** berisi preferensi tampilan, CRT, dan audio sederhana.

Taskbar menjadi navigasi global yang selalu terlihat. Start menu memuat Games, Settings, About, dan Privacy; halaman informasi tambahan tidak perlu memenuhi desktop.

### 4.2 Struktur dashboard

Urutan konten dashboard:

1. **Desktop:** wallpaper teal bermotif dither sebagai latar.
2. **Taskbar:** Start menu, indikator jendela aktif, dan jam/tray.
3. **Jendela katalog:** title bar berisi nama platform, toolbar berisi pencarian dan filter.
4. **Search and filters:** pencarian berdasarkan nama serta filter kategori dan jumlah pemain.
5. **Game catalog:** grid kartu game berbentuk mini-window.
6. **Recently played (opsional):** hanya ditampilkan jika browser memiliki riwayat lokal.
7. **Status bar:** versi aplikasi, jumlah game, dan tautan About/Privacy.

Start menu berisi navigasi sekunder. Jendela katalog tetap menjadi fokus utama dan tidak boleh tertutup oleh taskbar atau dialog dekoratif.

### 4.3 Kategori awal

Kategori berikut merupakan label katalog, bukan batasan teknis:

- Puzzle
- Arcade
- Strategy
- Board & Card
- Reflex
- Word & Trivia

Setiap game dapat memiliki lebih dari satu tag.

---

## 5. Desain Visual dan Design System

### 5.1 Arah visual

Gunakan **retro desktop OS 9x**: pengalaman seperti membuka komputer jadul dengan OS grafis awal. UI adalah desktop tempat pengguna memilih dan memainkan game, bukan elemen yang bersaing dengan isi game.

Karakter visual:

- Wallpaper teal dengan pola dither pixel.
- Jendela chrome perak dengan title bar navy, border bevel, dan sudut siku.
- Tombol dan input dengan bevel outset/inset yang jelas.
- Tipografi monospace retro yang konsisten.
- Ikon pixel 16×16 dengan bentuk tegas dan tanpa anti-aliasing.
- Hard shadow tanpa blur untuk elemen mengambang.
- Warna aksen hanya untuk title bar aktif, aksi utama, dan status penting.
- Tidak ada sudut membulat, gradient halus, bayangan blur, efek kaca, atau animasi easing yang mengalir.

Referensi arah: desktop teal dengan jendela perak 9x, title bar navy, tombol bevel, dan lembar ikon pixel 1-bit. Palet playful di luar chrome platform hanya boleh muncul sebagai aksen di dalam area game, bukan pada chrome dashboard.

### 5.2 Palet warna awal

Palet chrome diturunkan dari **16-color VGA** (`#000000`, `#000080`, `#008080`, `#C0C0C0`, `#808080`, `#FFFFFF`, `#800000`, `#FF0000`, `#808000`, `#FFFF00`, `#008000`, `#00FF00`, `#800080`, `#FF00FF`, `#0000FF`, `#00FFFF`). Token semantik memetakan warna inti tersebut; turunan dibuat sebagai pencampuran diskrit, bukan opacity blur.

| Token | Nilai | Penggunaan |
|---|---|---|
| `--color-desktop` | `#008080` | Wallpaper desktop |
| `--color-window` | `#C0C0C0` | Chrome jendela, taskbar, tombol |
| `--color-surface` | `#FFFFFF` | Isi jendela, field input |
| `--color-surface-muted` | `#DFDFDF` | Area sekunder dan hover |
| `--color-text` | `#000000` | Teks utama |
| `--color-text-muted` | `#404040` | Deskripsi dan metadata |
| `--color-border` | `#808080` | Garis pembatas |
| `--color-bevel-light` | `#FFFFFF` | Sisi terang bevel |
| `--color-bevel-dark` | `#404040` | Sisi gelap bevel |
| `--color-title` | `#000080` | Title bar jendela |
| `--color-title-active` | `#1084D0` | Title bar saat fokus/hover |
| `--color-primary` | `#000080` | Tombol utama dan elemen aktif |
| `--color-primary-hover` | `#0000A0` | Hover/focus tombol utama |
| `--color-on-primary` | `#FFFFFF` | Teks di atas primary |
| `--color-success` | `#006400` | Siap, berhasil, online |
| `--color-warning` | `#806000` | Menunggu atau perhatian |
| `--color-danger` | `#C00000` | Kesalahan dan tindakan destruktif |
| `--color-selection` | `#000080` | Item terpilih |
| `--color-tooltip` | `#FFFFE1` | Latar tooltip |
| `--color-focus` | `#000000` | Focus outline dotted |

Aturan warna:

- Hitam di atas silver dan putih di atas navy adalah pasangan default untuk chrome.
- `--color-text-muted` hanya dipakai di atas silver atau putih dengan kontras yang sudah diverifikasi; abu-abu `#808080` tidak boleh dipakai untuk teks di atas silver.
- Warna status tidak boleh menjadi satu-satunya pembeda informasi. Sertakan teks atau ikon yang sesuai.
- Warna status tidak dipakai sebagai warna teks di atas silver kecuali lolos WCAG 2.2 AA. Default-nya ikon berisi + teks hitam, atau teks status di atas permukaan putih.
- Kontras teks dan kontrol harus memenuhi WCAG 2.2 AA, termasuk saat overlay CRT aktif.

### 5.3 Tema

Tema dasar adalah **Classic** (desktop teal, chrome perak). Tema **Midnight** (desktop gelap, chrome lebih gelap, title bar tetap navy) dapat disediakan setelah versi dasar stabil. Gunakan token semantik yang sama dengan nilai berbeda, bukan menambahkan warna khusus pada setiap komponen. Default awal mengikuti preferensi sistem operasi; pengaturan manual, bila tersedia, disimpan secara lokal.

Efek CRT adalah preferensi terpisah dari tema dan dijelaskan di §5.7.

### 5.4 Tipografi

- `--font-ui: "Departure Mono", "IBM Plex Mono", Consolas, "Courier New", monospace`
- `--font-display: "VT323", "Departure Mono", monospace`
- Body text: 16 px, line-height 1.5.
- Metadata dan deskripsi pendek: 14 px.
- Label, status bar, dan teks title bar: 12–14 px, uppercase untuk label pendek.
- Heading halaman: 32 px pada mobile dan 40–48 px pada desktop memakai `--font-display`.
- Heading seksi: 24 px.
- Tidak ada teks di bawah 12 px. Font pixel hanya dipakai pada ukuran kelipatan grid desainnya (12, 16, 24, 32, 48).
- Jangan memakai font display untuk paragraf panjang; batasi untuk judul, angka besar, dan label singkat.
- Batasi lebar paragraf sekitar 70 karakter agar tidak menjadi baris terlalu panjang.
- Font di-host sendiri sebagai WOFF2 yang di-subset, dengan fallback monospace yang aman.

### 5.5 Spacing, radius, dan elevation

- Gunakan grid spacing berbasis 4 px untuk layout: 4, 8, 12, 16, 24, 32, 48.
- Chrome internal (bevel, border, ikon) memakai grid 2 px agar tetap pixel-perfect.
- Radius panel, kartu, tombol, dan input: **0**.
- Border default: 2 px.
- Bevel standar:
  - Outset: terang di kiri/atas, gelap di kanan/bawah.
  - Inset: gelap di kiri/atas, terang di kanan/bawah.
- Shadow hanya untuk elemen mengambang: `2px 2px 0` dengan warna gelap, tanpa blur.
- Tidak ada gradient halus. Bila perlu kedalaman, gunakan langkah warna diskrit.
- Pastikan area sentuh utama minimal 44 × 44 px, meskipun tinggi visual kontrol 32 px.

### 5.6 Ikon dan ilustrasi

- Gunakan satu keluarga ikon pixel 16×16 dari `JS/icons.js`.
- Ikon harus memiliki label teks atau `aria-label` bila maknanya tidak universal.
- Thumbnail game memakai rasio konsisten 4:3 dengan gaya pixel art dan palet terbatas.
- Gunakan `image-rendering: pixelated` hanya untuk pixel art/thumbnail, bukan untuk teks.
- Gunakan fallback visual sederhana ketika thumbnail tidak tersedia.
- Cover art dan ikon game mengikuti pemetaan `JS/game-icons.js`.

### 5.7 Efek CRT

CRT adalah lapisan dekoratif di atas UI, bukan bagian dari layout.

Mode yang tersedia di Control Panel:

- **Off:** default.
- **Scanlines:** scanline statis halus tanpa flicker.
- **Full:** scanline, aperture mask, vignette, dan flicker amplitudo sangat kecil.

Aturan:

- Default Off dan disimpan secara lokal.
- Full hanya tersedia pada viewport ≥ 900 px; mobile default ke Off.
- Overlay wajib `aria-hidden="true"`, `pointer-events: none`, dan tidak pernah menangkap fokus.
- Lapisan dibuat dengan CSS gradient, maksimal tiga lapisan. Jangan memakai filter atau blur pada area besar yang ikut scroll.
- Flicker memakai animasi pendek dengan amplitudo ≤ 3% dan tidak boleh melebihi tiga perubahan per detik.
- Animasi CRT berhenti saat tab tidak aktif.
- `prefers-reduced-motion` mematikan flicker dan transisi; scanline statis tetap boleh tampil bila dipilih.
- Chromatic aberration hanya boleh diterapkan pada judul/title bar melalui `text-shadow`, bukan pada body text.
- Kontras teks tetap harus lolos AA saat scanlines aktif.

---

## 6. Layout Responsive

Desain dimulai dari mobile, kemudian diperluas untuk tablet dan desktop.

### 6.1 Breakpoint acuan

| Rentang | Perilaku layout |
|---|---|
| `< 640 px` | Mobile: satu jendela penuh, taskbar ringkas, filter dibuka dalam panel/drawer, dialog bermargin 8 px |
| `640–899 px` | Tablet kecil: dua kolom katalog bila ruang cukup, taskbar tetap |
| `900–1199 px` | Tablet besar/laptop: dua atau tiga kolom katalog, CRT Full mulai tersedia |
| `≥ 1200 px` | Desktop: tiga atau empat kolom katalog, konten dibatasi lebar maksimal |

Breakpoint dapat disesuaikan berdasarkan konten aktual, bukan dipakai sebagai aturan kaku.

### 6.2 Dashboard

**Desktop**

- Wallpaper teal memenuhi viewport; jendela utama rata tengah dengan lebar maksimal sekitar 1200 px.
- Taskbar horizontal di bawah, tinggi 44 px.
- Title bar jendela, toolbar pencarian/filter, lalu grid katalog tiga atau empat kolom.
- Jendela ditumpuk vertikal dan tidak saling menutupi. Hanya dialog modal yang boleh berada di atas jendela lain.

**Mobile**

- Jendela memenuhi area di atas taskbar; taskbar ringkas setinggi 48 px ditambah safe area.
- Title bar jendela tetap terlihat dan boleh sticky.
- Search bar penuh satu baris.
- Filter memakai chips yang dapat digeser horizontal atau panel filter.
- Grid satu atau dua kolom sesuai lebar layar dan ukuran kartu.
- Hindari sidebar permanen dan jendela yang harus digeser.

### 6.3 Game screen

- Jendela `GAME.EXE` menjadi fokus utama dan berada di tengah.
- Game canvas atau board mempertahankan rasio yang ditentukan game.
- Panel status dan kontrol ditempatkan di sekitar game, bukan menutupi area interaksi.
- Pada mobile, kontrol dapat dipindahkan ke bawah area game di footer jendela.
- Gunakan `100dvh` sebagai pertimbangan untuk viewport mobile, dengan fallback yang aman.
- Hormati safe area perangkat, terutama pada iPhone dengan area notch/home indicator.
- Jangan memaksa halaman melakukan horizontal scroll.
- Urutan tetap: bar HUD → panel info/kontrol (bila ada) → board → touch pad (bila ada). Panel info dan kontrol berada di luar board agar tidak tertutup canvas saat overlay dibuka.
- Overlay selalu terpusat di dalam board dengan kartu seluas maksimal 600 px.

### 6.4 Orientasi layar

Game harus menentukan apakah dapat dimainkan dalam portrait, landscape, atau keduanya. Jika orientasi tertentu lebih nyaman, tampilkan saran rotasi yang dapat ditutup. Jangan mengunci orientasi melalui UI situs sebagai perilaku default. Overlay CRT tidak boleh ikut terkunci atau menghalangi saran rotasi.

---

## 7. Spesifikasi Halaman dan Komponen

### 7.1 Game Catalog Card

Setiap kartu game adalah **mini-window** yang menampilkan:

- Title bar berisi nama game dan ikon game.
- Thumbnail atau ilustrasi pixel 4:3.
- Deskripsi satu atau dua baris.
- Kategori sebagai label datar.
- Label jumlah pemain, misalnya `1 Player` atau `1–2 Players`.
- Indikator `Solo` dan/atau `Online Room` bila relevan.
- Tombol bevel **View Game** di bagian bawah.

Seluruh kartu dapat diklik, tetapi tombol utama dan keadaan hover/focus tetap harus jelas. Hover memakai outline dotted atau inverse title bar, bukan bayangan blur. Pada layar sentuh, jangan mengandalkan hover. Item terpilih memakai `--color-selection` dengan teks putih.

### 7.2 Game Detail

Jendela **Properties** dengan title bar `{Game} Properties` dan tab:

- **General:** nama, thumbnail, deskripsi singkat, jumlah pemain, mode yang didukung, dan kontrol (keyboard, mouse, touch).
- **How to Play:** cara bermain ringkas.
- **Multiplayer:** tombol **Create Room** dan **Join Room**, hanya jika game memiliki dukungan multiplayer.

Footer jendela berisi tombol **Play Solo** sebagai aksi utama. Tab harus dapat dioperasikan dengan keyboard dan memiliki state terpilih yang jelas.

### 7.3 Game Shell

Game Shell adalah jendela pembungkus umum untuk modul game. Tanggung jawabnya:

- Menyediakan area mount untuk modul di dalam content area jendela.
- Menampilkan judul game pada title bar (`GAME.EXE — {title}`) dan tombol kembali.
- Menampilkan status loading/error di status bar.
- Menyediakan kontrol mute atau pengaturan umum bila disepakati.
- Menangani konfirmasi keluar saat pertandingan berlangsung.
- Membersihkan modul ketika pengguna keluar atau berpindah game.

Game Shell tidak boleh mengambil alih aturan permainan atau memodifikasi state internal game. Tombol close/minimize dekoratif yang tidak berfungsi dilarang tampil.

### 7.4 Room Lobby

Jendela **Network** menampilkan:

- Kode undangan dalam field sunken dan tombol salin.
- Slot pemain 1 dan pemain 2, masing-masing dengan nama, status koneksi, dan status Ready/Not Ready.
- Indikator menunggu pemain kedua.
- Tombol Start untuk host setelah syarat terpenuhi.
- Tombol Leave Room.
- Error state yang dapat dipahami, seperti room tidak ditemukan, penuh, kedaluwarsa, atau versi game tidak cocok, ditampilkan sebagai dialog error.

Jangan tampilkan daftar room publik. Private room hanya dapat ditemukan melalui kode/tautan undangan.

### 7.5 Empty, loading, dan error states

Semua halaman penting harus memiliki state yang dirancang:

- **Loading:** progress bar segmented atau indikator blok sederhana disertai label bila proses memakan waktu.
- **Empty search:** teks bahwa tidak ada game yang cocok dan tombol hapus filter.
- **Game load failed:** dialog Error berisi pesan singkat, tombol Retry, dan tombol kembali.
- **Network disconnected:** indikator offline di taskbar/status bar dan mekanisme reconnect.
- **Room unavailable:** alasan yang spesifik tanpa mengungkap data room kepada pengguna yang tidak berhak.
- **Opponent disconnected:** tampilkan status reconnect dan kebijakan timeout yang jelas.

Error state memakai dialog OS retro dengan ikon warning pixel dan aksi yang jelas. Jangan memakai parodi BSOD sebagai satu-satunya pesan error.

### 7.6 Game UI Kit (shared game chrome)

Seluruh elemen UI di dalam game dibuat oleh satu kit bersama:

- `JS/game-ui.js` — `createGameShell(root, config)` membangun HUD (menu bar), board-top overlay (info + aksi game), board, modal overlay, dan touch pad. Modul game hanya mengirim data; dilarang menulis `root.innerHTML` sendiri. CSS gameplay dipasang via `ensureGameStyle(id, css)` / `removeGameStyle(id)`.
- `CSS/game-ui.css` — satu-satunya stylesheet untuk chrome UI. Warna memakai namespace `--gui-*` yang diturunkan dari token di §5, dengan override tema terpusat. Aturan mobile juga ada di sini, bukan per game.
- `Gaming/*.js` — tiap game menyimpan CSS gameplay ber-prefix di konstanta `GAME_CSS` (board, canvas, karakter, partikel). Tidak boleh berisi aturan HUD/overlay/pad.

HUD terdiri dari chip stat di status bar sesuai preset kategori dan tepat lima tombol ikon pixel: **Help · Cheats · Pause · Restart · Exit**. Tombol aksi khusus game (Undo, Roll, Shoot, Hint, dll) dirender di board-top overlay atau di dalam overlay; fungsinya tetap ada. Stat yang tidak masuk preset tidak ditampilkan sebagai placeholder kosong.

Overlay mengikuti kontrak yang sama di semua game dan dirender sebagai jendela kecil di dalam board:

| Overlay | Struktur wajib |
| --- | --- |
| Help | Kartu 600 px, title bar `HELP.HLP`, judul, `sections` berisi konten game, satu tombol Close, satu tombol primary (`Got it`), tanpa emoji/duplikat tombol |
| Cheats | Kartu 600 px, title bar `CHEATS.CFG`, toggle `OFF/ON` dan aksi `RUN` dalam grid 3 kolom, satu tombol Close, tanpa emoji/duplikat tombol |
| Pause | Kartu 600 px, title bar `PAUSED`, judul `Paused`, isi kosong, satu tombol `Resume` — identik di semua game |

Overlay adalah anak board dan diposisikan absolut di dalamnya; board wajib memiliki `position:relative` agar overlay tidak menutupi HUD. Tombol memakai bevel standar. Ikon memakai `JS/icons.js`; glyph Unicode tidak dipakai sebagai ikon maupun dekorasi chrome.

Dengan kontrak ini, perbedaan antar game hanya boleh berada pada area gameplay dan aturan mainnya.

---

## 8. Katalog dan Metadata Game

Dashboard membaca daftar game dari satu registry statis. Registry tidak perlu mengimpor kode game secara langsung.

Contoh struktur metadata:

```ts
export type GamePlayMode =
  | "solo"
  | "soloBot"
  | "coopBot"
  | "versusLocal"
  | "versusOnline"
  | "team2v2"
  | "party";

export type GameMeta = {
  id: string;
  title: string;
  description: string;
  category: string[];
  thumbnail: string;
  players: {
    min: number;
    max: number;
  };
  modes: GamePlayMode[];
  controls: Array<"keyboard" | "mouse" | "touch">;
  load: () => Promise<GameModule>;
};

export type GameModule = {
  mount: (container: HTMLElement, context: GameContext) => Promise<GameInstance> | GameInstance;
};
```

Contoh registry:

```ts
export const games: GameMeta[] = [
  {
    id: "tic-tac-toe",
    title: "Tic-Tac-Toe",
    description: "A quick strategy game for two players.",
    category: ["Board & Card", "Strategy"],
    thumbnail: "/assets/games/tic-tac-toe.webp",
    players: { min: 1, max: 2 },
    modes: ["soloBot", "versusOnline"],
    controls: ["mouse", "touch"],
    load: () => import("./games/tic-tac-toe/index.js"),
  },
];
```

Catatan:

- `load()` harus memakai dynamic import agar game dimuat hanya ketika dibutuhkan.
- Daftar mode bersifat **terkurasi per game** di `JS/game-modes.js`. Kode AI/bot atau room di dalam modul game tidak otomatis menambah opsi di modal.
- Kategori filter (Solo, Solo VS Bot, Coop VS Bot, 2–4 Player Versus, 2vs2 Team, Party Games) diturunkan dari token mode terkurasi.
- Registry hanya menyimpan metadata ringan dan loader.
- Thumbnail mengikuti gaya pixel art 4:3 dengan palet terbatas.
- Validasi ID game harus dilakukan sebelum memuat modul.
- Jangan mengandalkan teks metadata sebagai sumber otorisasi multiplayer.
- Penambahan game baru tidak boleh mengharuskan dashboard mengetahui detail aturan game.

---

## 9. Kontrak Modul Game `mount()`

Setiap game diekspor sebagai modul ES module (ESM) dan menyediakan fungsi `mount()`. Kontrak ini menjadi batas integrasi antara Game Shell dan game.

### 9.1 Bentuk kontrak yang disarankan

```ts
export type GameContext = {
  mode: "solo" | "ai" | "local" | "room";
  player: {
    id: string;
    displayName: string;
    role: "host" | "guest" | "solo";
  };
  room?: {
    id: string;
    code: string;
  };
  transport?: MultiplayerTransport;
  onExit: () => void;
};

export type GameInstance = {
  destroy: () => void;
  pause?: () => void;
  resume?: () => void;
};

export type MultiplayerTransport = {
  sendAction: (action: unknown) => Promise<void>;
  subscribeActions: (callback: (action: unknown) => void) => () => void;
  publishState?: (state: unknown, revision: number) => Promise<void>;
  subscribeState?: (callback: (state: unknown, revision: number) => void) => () => void;
};

export async function mount(
  container: HTMLElement,
  context: GameContext
): Promise<GameInstance> {
  // Initialize UI, input handlers, and game state inside container.
  return {
    destroy() {
      // Remove listeners, subscriptions, timers, and generated DOM.
    },
  };
}
```

Tipe tersebut merupakan kontrak konseptual. Implementasi final boleh menyesuaikan detail transport, tetapi bentuk lifecycle dan pemisahan tanggung jawab harus dipertahankan.

### 9.2 Tanggung jawab modul game

- Membuat dan mengelola UI hanya di dalam `container` yang diberikan.
- Menjalankan aturan permainan dan state lokal.
- Mengelola input keyboard, mouse, dan touch.
- Menggunakan `transport` hanya jika mode multiplayer aktif.
- Menyediakan fungsi `destroy()` yang membersihkan seluruh listener, subscription, timer, dan resource.
- Tidak menginisialisasi Firebase app secara terpisah jika platform sudah menyediakan transport.
- Tidak mengubah DOM di luar container game.
- Tidak mengasumsikan ukuran layar tertentu.

### 9.3 Lifecycle

1. Dashboard memanggil loader game.
2. Game Shell menampilkan loading state.
3. Game Shell menyediakan container dan context.
4. `mount(container, context)` dijalankan.
5. Modul mengembalikan instance.
6. Saat keluar, Game Shell memanggil `instance.destroy()`.
7. Subscription dan resource room dibersihkan sesuai tanggung jawabnya.

Jika `mount()` gagal, Game Shell menangkap error dan menampilkan UI retry. `destroy()` sebaiknya idempotent agar aman dipanggil lebih dari sekali.

---

## 10. Desain Multiplayer dengan Firebase Realtime Database

### 10.1 Batas penggunaan

Firebase Realtime Database digunakan hanya untuk private two-player rooms:

- Resolusi kode undangan.
- Kehadiran dan koneksi pemain (*presence*).
- Status lobby dan kesiapan pemain.
- Pengiriman aksi pemain.
- Sinkronisasi state pertandingan.

Mode solo tidak membuat koneksi Firebase. Modul game berbicara melalui interface transport; adapter Firebase berada di lapisan platform.

### 10.2 Identitas dan autentikasi

Gunakan Firebase Anonymous Authentication untuk membuat UID tamu sebelum operasi room. UID digunakan sebagai identitas teknis, bukan sebagai akun profil permanen.

Nama tampilan pemain boleh dipilih secara lokal dan harus dibatasi panjang serta karakternya. Jangan memakai nama tampilan sebagai identitas atau dasar otorisasi.

Konfigurasi Firebase yang dikirim ke browser bukan rahasia. Keamanan harus ditegakkan melalui Authentication, Realtime Database Security Rules, validasi input, dan desain data yang membatasi akses.

### 10.3 Struktur data konseptual

Struktur berikut adalah rancangan awal dan dapat disesuaikan saat implementasi:

```text
/roomInvites/{inviteCode}
  roomId: "..."
  gameId: "..."
  expiresAt: 0

/rooms/{roomId}
  meta
    gameId: "..."
    schemaVersion: 1
    status: "waiting | playing | finished | closed"
    hostUid: "..."
    createdAt: 0
    expiresAt: 0

  members
    {uid}
      displayName: "Player"
      role: "host | guest"
      ready: false
      joinedAt: 0

  presence
    {uid}
      connected: true
      lastSeen: 0

  match
    revision: 0
    state: {}
    updatedAt: 0

  actions
    {actionId}
      actorUid: "..."
      sequence: 0
      type: "..."
      payload: {}
      createdAt: 0
```

Jangan menyimpan riwayat aksi tanpa batas. Terapkan retensi terbatas atau hapus aksi lama setelah state snapshot terbaru cukup untuk melanjutkan pertandingan.

### 10.4 Siklus room

Status room:

- `waiting`: host membuat room; menunggu pemain kedua.
- `ready`: dua pemain sudah bergabung dan kondisi mulai terpenuhi.
- `playing`: pertandingan berjalan.
- `finished`: hasil akhir sudah ditetapkan.
- `closed`: room ditutup atau kedaluwarsa.

Transisi status harus divalidasi. Contohnya, room tidak boleh kembali ke `waiting` setelah pertandingan dimulai tanpa mekanisme rematch yang eksplisit.

### 10.5 Presence dan disconnect

- Daftarkan presence untuk UID pemain setelah bergabung.
- Gunakan mekanisme disconnect handling Firebase seperti `onDisconnect()` untuk menandai koneksi terputus.
- Bedakan status **disconnected** dari **left room**.
- Sediakan masa toleransi reconnect sebelum pertandingan dianggap ditinggalkan.
- Jangan mengandalkan satu event disconnect sebagai bukti bahwa pemain tidak akan kembali.
- Saat keluar secara normal, hapus atau perbarui membership/presence secara teratur.

### 10.6 Sinkronisasi aksi dan state

Untuk game sederhana, pilih salah satu model berikut per game:

**A. Turn-based**

- Pemain mengirim aksi yang merepresentasikan langkah, bukan seluruh state.
- Validasi giliran dan aksi dilakukan oleh pemilik otoritas yang ditentukan.
- Gunakan nomor urut/revision agar aksi ganda atau terlambat dapat dideteksi.

**B. Host-authoritative**

- Host memvalidasi aksi dari kedua pemain dan menerbitkan state terbaru.
- Guest mengirim intent/aksi, bukan menimpa keseluruhan state.
- Guest menerapkan state dari host sebagai sumber sinkronisasi utama.

Hindari pola dua client menulis keseluruhan state secara bebas karena dapat menyebabkan race condition dan konflik.

Setiap aksi idealnya mempunyai:

- `actionId` unik untuk deduplikasi.
- `actorUid` untuk identifikasi pengirim.
- `sequence` atau `revision` untuk urutan.
- `type` yang dibatasi oleh game.
- `payload` yang divalidasi ukuran dan bentuknya.

### 10.7 Keamanan room

- Terapkan Security Rules yang membatasi read/write hanya kepada anggota room yang sah.
- Validasi UID pemain, role, status room, dan bentuk field yang boleh ditulis.
- Batasi room maksimal dua pemain.
- Batasi ukuran payload dan jenis aksi yang diterima.
- Jangan menyimpan secret atau private key di source code frontend.
- Jangan membuka seluruh `/rooms` agar dapat dibaca publik.
- Kode undangan harus sulit ditebak dan diperlakukan sebagai bearer token. Hindari kode pendek berurutan.
- Batasi masa berlaku room dan bersihkan room kedaluwarsa melalui mekanisme yang sesuai.
- Uji rules menggunakan Firebase Emulator sebelum deployment.

**Batasan penting:** karena dashboard dan game berjalan di client tanpa server game tepercaya, Firebase Rules tidak dapat menjamin bahwa client host menjalankan aturan permainan dengan jujur. Model host-authoritative cocok untuk game kasual, tetapi bukan perlindungan anti-cheat untuk kompetisi bernilai tinggi. Game yang membutuhkan hasil tepercaya memerlukan backend/server authority.

### 10.8 Failure handling

Rancang penanganan untuk kondisi berikut:

- Kode undangan tidak ditemukan atau sudah kedaluwarsa.
- Room sudah penuh.
- Game ID atau schema version tidak cocok.
- Pemain kedua gagal bergabung.
- Koneksi terputus saat lobby atau pertandingan.
- Reconnect berhasil dengan state terbaru.
- Reconnect gagal setelah timeout.
- Host keluar sebelum atau selama pertandingan.
- Aksi duplikat, terlambat, atau tidak valid.

Pesan kesalahan harus memberi tindakan berikutnya, misalnya Retry, Copy New Invite, atau Return to Games. Tampilkan sebagai dialog error yang ringkas, bukan menimpa seluruh jendela game.

---

## 11. Navigasi dan URL pada GitHub Pages

Karena GitHub Pages menyajikan file statis, routing harus kompatibel dengan refresh langsung dan konfigurasi project subpath.

Rekomendasi:

- Gunakan hash routing (`/#/games`, `/#/games/tic-tac-toe`) untuk menghindari kebutuhan rewrite server; atau
- Gunakan static route dengan fallback `404.html` bila router dan deployment sudah menyiapkannya.

Semua asset dan route harus memperhitungkan `base path` repository GitHub Pages. Hindari URL absolut yang menganggap aplikasi selalu berada di root domain.

URL konseptual:

```text
/#/games
/#/games/{gameId}
/#/play/{gameId}?mode=solo
/#/room/{gameId}/create
/#/room/{gameId}/join
/#/settings
```

Jangan menaruh UID, data state pertandingan, atau informasi sensitif di query string.

---

## 12. Struktur Project yang Disarankan

Struktur berikut dapat dijadikan titik awal. Nama folder bisa menyesuaikan stack frontend yang dipilih.

```text
/
├── public/
│   ├── assets/
│   │   ├── brand/
│   │   ├── fonts/                 # WOFF2 pixel font yang di-subset
│   │   └── games/
│   └── 404.html                 # bila diperlukan oleh strategi routing
├── src/
│   ├── app/
│   │   ├── App.ts
│   │   ├── router.ts
│   │   └── routes/
│   ├── components/
│   │   ├── Header/
│   │   ├── Window/
│   │   ├── Taskbar/
│   │   ├── GameCard/
│   │   ├── SearchBar/
│   │   ├── FilterChips/
│   │   ├── Modal/
│   │   └── StatusMessage/
│   ├── pages/
│   │   ├── GamesPage/
│   │   ├── GameDetailPage/
│   │   ├── GamePage/
│   │   ├── RoomLobbyPage/
│   │   └── SettingsPage/
│   ├── games/
│   │   ├── registry.ts
│   │   └── tic-tac-toe/
│   │       ├── index.ts
│   │       ├── game.ts
│   │       ├── ui.ts
│   │       └── styles.css
│   ├── services/
│   │   ├── firebase/
│   │   │   ├── app.ts
│   │   │   ├── auth.ts
│   │   │   ├── database.ts
│   │   │   └── roomRepository.ts
│   │   └── multiplayer/
│   │       ├── transport.ts
│   │       └── roomManager.ts
│   ├── styles/
│   │   ├── tokens.css
│   │   ├── chrome.css            # primitive jendela, bevel, taskbar
│   │   ├── global.css
│   │   └── utilities.css
│   └── types/
│       ├── game.ts
│       └── room.ts
├── tests/
│   ├── unit/
│   └── e2e/
├── firebase.json                # bila Firebase Emulator/Rules dipakai
├── database.rules.json
├── package.json
└── README.md
```

**Batas modul:** UI dashboard tidak mengimpor Firebase SDK secara langsung. Dashboard berinteraksi dengan `roomManager` atau service interface; hanya adapter multiplayer yang mengetahui detail Firebase.

---

## 13. Interaksi, Motion, dan Feedback

Animasi harus singkat, diskrit, dan membantu pengguna memahami perubahan. Gunakan `steps()` atau perubahan state instan; hindari easing yang mengalir.

- Hover kartu: outline dotted atau perubahan title bar, bukan translate atau shadow blur.
- Button press: bevel berubah dari outset ke inset secara instan.
- Jendela/dialog: appear dengan stepped scale `0.96 → 1` sekitar 160 ms, `steps(3)`.
- Loading: progress bar segmented atau blok yang bertambah.
- Perubahan status room: label dan indikator yang diperbarui tanpa animasi berlebihan.
- Hasil game: feedback visual singkat, tidak menghambat tombol bermain ulang.
- Caret/teks status: kedipan 530 ms dengan `steps(1)` bila perlu.

Durasi transisi maksimal 200 ms. Tidak ada animasi parallax, blur, atau spring.

Hormati `prefers-reduced-motion`: matikan stepped scale, kedipan, dan flicker CRT; informasi tetap harus tersampaikan.

### 13.1 Input

- Tombol harus dapat dioperasikan dengan keyboard.
- Elemen interaktif menampilkan focus outline dotted 1 px yang terlihat, dengan offset yang tidak tertutup bevel.
- Game dengan kontrol keyboard harus menyediakan petunjuk tombol.
- Game touch harus memiliki target sentuh yang cukup besar dan jarak antar kontrol yang aman.
- Jangan menjadikan gesture kompleks sebagai satu-satunya cara melakukan aksi penting.
- Scrollbar dan area yang dapat di-scroll harus tetap dapat diakses keyboard.

---

## 14. Accessibility dan Usability

Target minimal:

- Struktur heading berurutan dan landmark semantik.
- Label yang jelas untuk input pencarian, kode room, dan pengaturan.
- Contrast ratio sesuai WCAG 2.2 AA, termasuk saat CRT aktif.
- Focus order logis dan focus state terlihat.
- Status room dan error penting dapat dibaca screen reader melalui live region.
- Jangan menyampaikan status hanya dengan warna atau hanya dengan bevel.
- Tombol memiliki nama aksesibel, termasuk tombol ikon.
- Title bar jendela modal memakai `role="dialog"` dan `aria-labelledby`; focus trap aktif selama dialog terbuka.
- Taskbar adalah landmark navigasi dengan label yang jelas.
- Perbesar teks hingga 200% tanpa merusak layout.
- Sediakan cara keluar dari game yang dapat dijangkau keyboard dan touch.
- Font pixel tidak dipakai untuk paragraf panjang; ukuran minimum 12 px untuk label dan 16 px untuk body.
- Overlay CRT bersifat dekoratif: `aria-hidden`, tidak fokusable, dan tidak mengubah kontras teks di bawah batas AA.
- Jendela statis tidak boleh mewajibkan drag untuk mengakses konten.

Game individual bertanggung jawab atas aksesibilitas interaksi internalnya. Platform tetap menyediakan shell, label, dan navigasi yang aksesibel.

---

## 15. Performance dan Reliability

- Dashboard harus memuat metadata katalog tanpa mengunduh seluruh bundle game.
- Setiap game dipisah menjadi chunk dynamic import.
- Thumbnail menggunakan ukuran yang sesuai, format modern, dan lazy loading.
- Hindari library besar untuk kebutuhan kecil.
- Bersihkan event listener, timer, subscription, dan canvas resource setelah game ditutup.
- Gunakan batas ukuran untuk payload multiplayer.
- Tampilkan feedback saat proses load atau koneksi memerlukan waktu.
- Pastikan game solo tetap berjalan ketika Firebase tidak tersedia.
- Tangani kondisi Firebase offline dan reconnect tanpa membuat UI freeze.
- Font pixel di-host sendiri, di-subset, dan dimuat dengan `font-display: swap`; hanya font UI utama yang di-preload.
- `image-rendering: pixelated` hanya untuk aset pixel art, bukan teks.
- Overlay CRT memakai CSS gradient sederhana, maksimal tiga lapisan, tanpa filter pada area scroll, dan dijeda saat tab tidak aktif.
- CRT Full dimatikan secara default pada perangkat mobile.

### 15.1 Target kualitas awal

Target ini merupakan sasaran pengembangan, bukan klaim performa yang sudah diukur:

- Dashboard interaktif dengan cepat pada koneksi mobile normal.
- Bundle awal hanya berisi shell, katalog, dan komponen umum.
- Bundle tiap game dimuat secara terpisah.
- Tidak ada error JavaScript yang tidak tertangani saat berpindah halaman atau game.
- Tidak ada listener multiplayer aktif setelah room ditinggalkan.
- Overlay CRT tidak menurunkan frame rate game secara signifikan pada perangkat target.

---

## 16. Privacy dan Data Handling

- Tidak meminta nama asli, email, atau data pribadi untuk bermain solo.
- UID anonim hanya digunakan untuk operasi room.
- Nama tampilan sebaiknya disimpan pada room selama diperlukan dan tidak digunakan untuk tujuan lain.
- Jangan mengirim isi state game ke layanan analytics pihak ketiga secara default.
- Berikan penjelasan singkat bahwa multiplayer membutuhkan koneksi internet.
- Tetapkan kebijakan retensi room dan data pertandingan.
- Jangan menampilkan kode undangan private room di halaman publik atau log yang dapat diakses umum.
- Preferensi CRT dan tema disimpan lokal, bukan di server.

---

## 17. Testing Strategy

### 17.1 Unit test

- Filter dan pencarian katalog.
- Validasi metadata game.
- Lifecycle `mount()` dan `destroy()`.
- Aturan permainan solo.
- Validasi aksi dan perubahan revision.
- Transisi status room.

### 17.2 Integration test

- Dashboard memuat modul game secara lazy.
- Game Shell menampilkan loading, error, dan retry dengan benar.
- Membuat room dan mengundang pemain kedua.
- Bergabung ke room yang valid dan menolak room penuh/kedaluwarsa.
- Presence berubah saat pemain disconnect dan reconnect.
- Aksi terkirim sekali dan state kedua client konsisten.
- Keluar dari room membersihkan subscription.
- Security Rules menolak operasi dari UID yang bukan anggota.

### 17.3 Responsive dan accessibility test

Uji setidaknya pada:

- Mobile kecil sekitar 320–360 px.
- Mobile umum sekitar 390–430 px.
- Tablet sekitar 768 px.
- Laptop sekitar 1366 px.
- Desktop lebar sekitar 1440 px atau lebih.

Periksa keyboard navigation, focus ring, zoom, reduced motion, dan screen reader untuk navigasi utama serta Room Lobby. Uji teks pada zoom 200% dan pastikan taskbar serta title bar tidak memotong konten.

### 17.4 Browser test

Minimal: Chrome/Edge, Firefox, Safari desktop, Chrome Android, dan Safari iOS versi yang masih didukung oleh target project.

### 17.5 Visual regression dan pixel QA

- Snapshot dashboard, detail game, game screen, dan room lobby pada breakpoint acuan.
- Jalankan snapshot dengan CRT Off, Scanlines, dan Full.
- Verifikasi tidak ada radius membulat, bayangan blur, atau border pecahan pada chrome.
- Verifikasi setiap `data-icon` memiliki path pixel 16×16 dan tidak ada glyph Unicode pengganti.
- Verifikasi pasangan warna teks/latar utama lolos kontras AA, termasuk saat scanlines aktif.
- Verifikasi `prefers-reduced-motion` mematikan flicker dan stepped scale.
- Verifikasi fallback font monospace saat font pixel gagal dimuat.

---

## 18. Deployment dan Environment

### 18.1 GitHub Pages

- Build dashboard menjadi static assets.
- Deploy hasil build melalui GitHub Actions atau mekanisme GitHub Pages yang dipilih.
- Atur `base path` agar asset tetap ditemukan pada URL repository, termasuk font pixel dan thumbnail.
- Simpan konfigurasi Firebase sebagai environment/build configuration publik; jangan menaruh service account atau private key pada frontend.
- Verifikasi route, refresh, asset path, dan dynamic import pada URL deployment sebenarnya.

### 18.2 Firebase

- Pisahkan project Firebase development dan production.
- Aktifkan Anonymous Authentication bila memakai UID anonim.
- Terapkan dan version-control Realtime Database Security Rules.
- Gunakan Firebase Emulator untuk menguji rules dan alur room.
- Aktifkan monitoring penggunaan dan batas biaya yang sesuai.
- Siapkan strategi cleanup room yang kedaluwarsa; jangan mengasumsikan static hosting akan menjalankan scheduled cleanup.

---

## 19. Prioritas Implementasi

### Phase 1 — Platform dasar

- Setup static frontend dan deployment GitHub Pages.
- Buat design tokens pixel, chrome primitive (window, bevel, taskbar), header, katalog, pencarian, dan filter.
- Buat registry game dan dynamic loader.
- Buat Game Shell dengan loading, error, exit, dan cleanup.
- Tambahkan satu game solo sebagai referensi integrasi.

### Phase 2 — Game collection

- Tambahkan beberapa game sederhana dengan kontrak `mount()` yang sama.
- Pastikan tiap game mendukung layout mobile.
- Tambahkan recently played dan preferensi lokal bila diperlukan.
- Lengkapi dialog Help/Cheats/Pause dengan chrome OS yang sama.

### Phase 3 — Multiplayer foundation

- Setup Firebase project, Anonymous Authentication, dan Emulator.
- Definisikan room repository dan transport adapter.
- Terapkan invite code, room lifecycle, presence, ready state, dan reconnect.
- Tambahkan satu game turn-based dua pemain sebagai proof of concept.
- Uji Security Rules dan race condition.

### Phase 4 — Quality and polish

- Lengkapi accessibility, responsive QA, error states, dan performance checks.
- Tambahkan toggle CRT (Scanlines/Full) di Control Panel.
- Tambahkan tema Midnight bila dibutuhkan.
- Dokumentasikan cara membuat game baru.

---

## 20. Definition of Done

Sebuah fitur atau game dianggap selesai bila:

- Berfungsi pada desktop dan mobile.
- Memiliki loading, empty, error, dan exit state yang relevan.
- Tidak memuat kode game sebelum game dipilih.
- Mengikuti kontrak `mount()` dan membersihkan resource melalui `destroy()`.
- Tidak merusak navigasi browser maupun route GitHub Pages.
- Dapat digunakan dengan keyboard untuk kontrol platform.
- Tidak memiliki error console yang diketahui pada alur normal.
- Tidak memiliki radius membulat, shadow blur, atau border pecahan pada chrome platform.
- Seluruh ikon berasal dari set pixel 16×16 dan tidak ada glyph Unicode sebagai ikon.
- Kontras teks lolos AA, termasuk saat CRT aktif.
- Motion memakai langkah diskrit dan menghormati `prefers-reduced-motion`.
- Toggle CRT dapat diakses dengan keyboard dan tidak memblokir input game.
- Untuk multiplayer: membatasi akses berdasarkan autentikasi dan membership, menangani disconnect/reconnect, serta lulus pengujian Security Rules.
- Memiliki pengujian untuk aturan atau alur kritis.

---

## 21. Keputusan yang Perlu Ditetapkan Saat Implementasi

Keputusan yang sudah ditetapkan untuk arah desain ini:

- Metafora visual: **retro desktop OS 9x** dengan palet Classic (teal/silver/navy).
- Tipografi: seluruh teks memakai keluarga monospace retro.
- Ikon: pixel icon 16×16 berbasis `fill`, dimigrasikan dari set stroke lama.
- Jendela: panel statis bergaya jendela; tidak dapat digeser atau di-minimize.
- CRT: mode Off/Scanlines/Full dengan toggle; default Off.

Hal-hal berikut sengaja dibiarkan fleksibel sampai stack dan daftar game final dipilih:

1. Framework UI dan build tool (misalnya Vanilla TypeScript, React, atau framework ringan lain).
2. Strategi routing final: hash routing atau static fallback.
3. Daftar game pada rilis pertama.
4. Kapan tema Midnight/dark mode masuk dan apakah mengikuti preferensi sistem.
5. Pasangan font pixel final beserta lisensi dan isi subset.
6. Format kode undangan dan masa berlaku room.
7. Kebijakan saat host disconnect: menunggu reconnect, mengakhiri room, atau menunjuk host baru.
8. Untuk setiap game multiplayer: turn-based atau host-authoritative, format aksi, dan aturan validasi.
9. Apakah perlu PWA/offline caching untuk dashboard dan game solo.
10. Apakah mode Scanlines dinyalakan secara default di desktop.

---

## 22. Ringkasan Arah Desain

Game Platform harus terasa seperti **membuka komputer jadul untuk bermain game**: desktop teal, jendela perak dengan title bar navy, taskbar yang selalu ada, ikon pixel, dan tipografi monospace. Di balik chrome retro itu, platform tetap ringan dan langsung digunakan: dashboard sederhana, game dimuat sesuai kebutuhan, dan setiap game berdiri sebagai modul independen dengan lifecycle yang jelas.

Pengalaman solo tetap lokal dan tidak bergantung pada Firebase. Multiplayer dibatasi pada private room dua pemain dengan autentikasi tamu, presence, action relay, sinkronisasi revision, serta Security Rules yang ketat. Efek CRT bersifat opsional dan tidak boleh mengorbankan keterbacaan, aksesibilitas, atau performa.

Prioritas desain adalah kejelasan, kecepatan, kompatibilitas desktop/mobile, dan kemudahan menambah game baru. Nostalgia visual datang dari konsistensi chrome dan detail pixel, bukan dari mengorbankan kegunaan.

---

## 23. Lampiran — Spesifikasi Implementasi (eks `DESIGN-SYSTEM.md` & `PRODUCT.md`)

> Lampiran ini menggabungkan spesifikasi implementasi yang sebelumnya hidup di `DESIGN-SYSTEM.md` dan `PRODUCT.md` (keduanya sudah dihapus) agar dokumen ini menjadi satu-satunya acuan desain/produk. Ketidakcocokan kecil dengan §5 (mis. daftar ukuran teks) disengaja dipertahankan: versi lampiran ini adalah yang terimplementasi dan teruji.

### 23.1 Token (frontmatter)

```yaml
name: Game Space
description: Retro OS 9x browser-game hub
colors:
  desktop: "#008080"
  desktop-deep: "#006666"
  window: "#C0C0C0"
  window-light: "#DFDFDF"
  surface: "#FFFFFF"
  ink: "#000000"
  ink-muted: "#404040"
  border: "#808080"
  bevel-light: "#FFFFFF"
  bevel-dark: "#404040"
  title: "#000080"
  title-active: "#1084D0"
  primary: "#000080"
  primary-hover: "#0000A0"
  on-primary: "#FFFFFF"
  success: "#006400"
  warning: "#806000"
  danger: "#C00000"
  selection: "#000080"
  tooltip: "#FFFFE1"
typography:
  display: { fontFamily: "VT323, Departure Mono, monospace", fontSize: "40px", fontWeight: 400, lineHeight: 1.05 }
  headline: { fontFamily: "VT323, Departure Mono, monospace", fontSize: "24px", fontWeight: 400, lineHeight: 1.1 }
  body: { fontFamily: "Departure Mono, IBM Plex Mono, Consolas, monospace", fontSize: "16px", fontWeight: 400, lineHeight: 1.5 }
  label: { fontFamily: "Departure Mono, IBM Plex Mono, Consolas, monospace", fontSize: "12px", fontWeight: 700, lineHeight: 1.2 }
rounded: { none: "0px" }
spacing: { xs: "4px", sm: "8px", md: "12px", lg: "16px", xl: "24px", xxl: "32px" }
components:
  button: { backgroundColor: "{colors.window}", textColor: "{colors.ink}", rounded: "{rounded.none}", padding: "2px 12px", height: "32px" }
  button-primary: { backgroundColor: "{colors.primary}", textColor: "{colors.on-primary}", rounded: "{rounded.none}", padding: "2px 12px", height: "32px" }
  button-danger: { backgroundColor: "{colors.danger}", textColor: "{colors.on-primary}", rounded: "{rounded.none}" }
  field: { backgroundColor: "{colors.surface}", textColor: "{colors.ink}", rounded: "{rounded.none}", height: "30px" }
  window: { backgroundColor: "{colors.window}", textColor: "{colors.ink}", rounded: "{rounded.none}" }
  title-bar: { backgroundColor: "{colors.title}", textColor: "{colors.on-primary}", height: "22px" }
```

### 23.2 Aturan bernama & tema

- **The Silver Rule.** Teks di atas silver berwarna hitam atau `#404040`; warna status tidak pernah menjadi teks di atas silver. Success/warning/danger tampil sebagai ikon terisi atau teks di atas putih.
- **The No-Tint Rule.** State lembut memakai langkah palet diskrit (`#D8D8E8`, `#C8E0C8`, `#E8C0C0`), bukan warna ber-alpha.
- **Midnight:** desktop `#0A0A12`, chrome `#A0A0A0`, title bar tetap navy; target kontras identik dengan Classic.

### 23.3 Implementasi teruji

- Font pixel hanya dipakai pada ukuran teruji **12/14/16/24/32/40**; keduanya self-hosted WOFF2 dengan `font-display: swap`, hanya font UI yang di-preload.
- Jendela aplikasi dibatasi 1200px dan terpusat; badannya scroll internal sehingga taskbar dan status bar menetap. Breakpoint: ≥1100px ikon desktop tampil + katalog 4 kolom; 900–1099px ikon sembunyi + 3–4 kolom; 640–899px 2 kolom + taskbar 44px; <640px jendela edge-to-edge + taskbar 48px + safe area, katalog 2 kolom (minimum 1 kolom di layar sangat sempit), filter scroll horizontal.
- Elevation mengambang: `2px 2px 0 #000000` (jendela memakai `3px 3px 0`); tanpa blur/spread/transparansi. Dialog muncul dengan stepped scale 0.96 → 1 (160ms, `steps(3)`); tombol membalik bevel secara instan saat ditekan.
- Progress: bar segmented/blocky di track putih sunken, isi navy, hijau saat earned. Toast: kotak silver raised dengan hard shadow, background bertint per kind.
- CRT terimplementasi: Off secara default; Scanlines adalah pola garis berulang 1px/3px; Full menambah aperture mask + vignette (layar lebar saja) dengan flicker ≤3%.

### 23.4 Boot splash, lock screen, dan avatar

- **Boot splash:** dither teal layar penuh, ilustrasi monitor pixel, wordmark VT323, progress bar 20 segmen dalam panel silver raised. Tombol Skip atau tombol keyboard apa pun mengakhirinya; reduced-motion memperpendeknya menjadi seperempat detik.
- **Lock/login:** jendela OS silver di atas desktop yang diredupkan dengan taskbar inert di belakangnya. Memuat avatar pixel 96px dalam frame sunken, "Welcome Back!", strip pemilih delapan avatar, field nama, tombol Login selebar penuh, dan "Play as Guest". Tanpa password: ini memilih profil lokal, bukan autentikasi.
- **Auto-lock:** aktif secara default setelah lima menit idle; dapat dinonaktifkan di Settings dengan timeout dapat disesuaikan 1–99 menit.
- **Pixel avatar:** wajah multi-warna 16×16 dari palet VGA tetap, dirender sebagai SVG rect-run pada 32px (picker) atau 96px (potret).

### 23.5 Layout kata kunci aplikasi (implementasi)

Desktop adalah grid viewport penuh: kolom ikon 104px, kolom jendela fleksibel, dan baris taskbar melintasi keduanya. Jendela aplikasi: frame silver, title bar navy dengan ikon pixel 16px, **tanpa** tombol minimize/maximize dekoratif yang tidak berfungsi, body putih inset, dan status bar sel sunken (versi, jumlah game, tagline, About/Privacy). Taskbar: strip silver raised dengan tombol Start, task button per jendela terbuka, dan tray (kotak koneksi, jam, avatar). Start menu: panel silver dengan banner navy vertikal, entri tergrup, separator, dan roving focus keyboard; hover/focus terinversi ke navy.

### 23.6 Do / Don't (ringkas)

**Do:** gunakan arah bevel untuk status (raised = bisa diklik, sunken = bisa diedit/terpilih); snap semua border/ikon/spacing ke grid 2px/4px; jadikan katalog game sebagai pusat visual; pasangkan setiap warna status dengan teks atau ikon; uji di 360/768/1366/1440px pada Classic & Midnight dengan CRT mati/nyala; hormati `prefers-reduced-motion`.

**Don't:** jangan radius membulat/gradient/kaca/blur/soft shadow pada chrome; jangan glyph Unicode atau emoji sebagai ikon (pakai set pixel 16×16); jangan window control dekoratif yang tidak berfungsi; jangan teks abu `#808080` di atas silver (pakai `#404040` atau lebih gelap); jangan teks di bawah 12px; jangan affordance hover-only; jangan scroll halaman horizontal di breakpoint mana pun.

### 23.7 Produk (eks `PRODUCT.md`)

- Nama UI saat ini: **Game Space** (`game space PLAYGROUND`). Dokumen desain/mockup memakai nama generik **Game Platform**; judul jendela boleh memakai salah satunya tanpa mengubah kebenaran produk.
- Positioning: portal game local-first dengan shell OS 9x; multiplayer terbatas pada private two-player room, bukan public matchmaking. Tanpa akun permanen, chat publik, matchmaking global, leaderboard, atau pembayaran dalam scope saat ini.
- Prinsip produk: game first, retro OS, pixel-perfect, responsive by default, local-first.

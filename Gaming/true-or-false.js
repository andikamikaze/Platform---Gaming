/* ==== true-or-false.js ==== */
/*
  True or False — trivia "fakta vs mitos" (template META + mount).
  - id META harus sama dengan nama file tanpa .js  -> true-or-false.js
  - Setelah mengubah META, jalankan: node tools/build-games-manifest.mjs
*/

import { iconSVG } from "../JS/icons.js";
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- true-or-false (.tf-) ---- */
.game-app.tf{color:var(--gui-ink);font:14px/1.5 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
.game-panel.tf-board{position:relative;display:flex;flex-direction:column;min-height:0;padding:54px 14px 14px;border:1px solid var(--gui-line);border-radius:12px;background:var(--gui-surface-soft);overflow:hidden}
.game-app.tf.game-fill>.game-panel.tf-board{flex:1 1 auto}
.game-app.tf.game-fill>.game-panel.tf-board:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px)}
.tf-arena{flex:1 1 auto;min-height:0;display:flex;flex-direction:column;gap:10px}
.tf-top{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
.tf-stat{display:inline-flex;align-items:center;gap:8px;min-width:0}
.tf-stat-label{font:700 10px/1 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.08em;text-transform:uppercase;color:var(--gui-muted)}
.tf-stat-value{font:800 14px/1 ui-sans-serif,system-ui,sans-serif;color:var(--gui-ink);font-variant-numeric:tabular-nums}
.tf-hearts{display:inline-flex;gap:4px;font-size:18px;line-height:1}
.tf-hp{color:var(--gui-red,#ef4444);transition:opacity .2s,color .2s}
.tf-hp.off{color:var(--gui-muted);opacity:.35}
.tf-notice{font:600 12px/1.5 ui-sans-serif,system-ui,sans-serif;color:var(--gui-muted);text-align:center}
.tf-timer{height:8px;border-radius:999px;background:color-mix(in srgb,var(--gui-ink) 10%,transparent);overflow:hidden;flex:none}
.tf-fill{height:100%;width:100%;border-radius:999px;background:var(--gui-green,#22c55e);transition:width .15s linear,background .2s,opacity .2s}
.tf-fill.warn{background:var(--gui-amber,#f59e0b)}
.tf-fill.danger{background:var(--gui-red,#ef4444)}
.tf-fill.idle{opacity:.35}
.tf-meta{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.tf-dots{font:700 11px/1 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--gui-accent);letter-spacing:1px}
.tf-secs{margin-left:auto;font:800 12px/1 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--gui-muted);font-variant-numeric:tabular-nums}
.tf-st{flex:1 1 auto;min-height:88px;display:flex;align-items:center;justify-content:center;text-align:center;font-size:clamp(20px,3.6vw,28px);font-weight:700;line-height:1.45;padding:12px 8px;color:var(--gui-ink);text-wrap:balance}
.tf-btns{display:flex;gap:12px;justify-content:center;flex-wrap:wrap;flex:none}
.tf-btn{flex:1 1 0;max-width:240px;min-height:56px;display:inline-flex;align-items:center;justify-content:center;gap:8px;padding:12px 16px;border-radius:12px;border:1px solid var(--gui-line);background:var(--gui-surface);color:var(--gui-ink);font:800 16px/1 ui-sans-serif,system-ui,sans-serif;cursor:pointer;transition:border-color .15s,background .15s,color .15s,transform .08s}
.tf-btn:hover:not(:disabled){border-color:var(--gui-accent)}
.tf-btn:active:not(:disabled){transform:scale(.98)}
.tf-btn.true:hover:not(:disabled){border-color:var(--gui-green,#22c55e);color:var(--gui-green,#22c55e)}
.tf-btn.false:hover:not(:disabled){border-color:var(--gui-red,#ef4444);color:var(--gui-red,#ef4444)}
.tf-btn.good{background:color-mix(in srgb,var(--gui-green,#22c55e) 14%,var(--gui-surface));border-color:var(--gui-green,#22c55e);color:var(--gui-green,#22c55e)}
.tf-btn.bad{background:color-mix(in srgb,var(--gui-red,#ef4444) 14%,var(--gui-surface));border-color:var(--gui-red,#ef4444);color:var(--gui-red,#ef4444)}
.tf-btn.hint{border-style:dashed;border-color:var(--gui-accent);color:var(--gui-accent)}
.tf-btn:disabled{cursor:default;opacity:.72}
.tf-btn.good:disabled,.tf-btn.bad:disabled{opacity:1}
.tf-ansicon{display:inline-flex;align-items:center;justify-content:center}
.tf-ansicon svg{width:20px;height:20px;display:block}
.tf-kbd{border:1px solid var(--gui-line);border-bottom-width:2px;border-radius:5px;padding:1px 6px;font:700 10px/1 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--gui-muted)}
.tf-fb{min-height:22px;text-align:center;font:700 14px/1.5 ui-sans-serif,system-ui,sans-serif;color:var(--gui-muted)}
.tf-fb.good{color:var(--gui-green,#22c55e)}
.tf-fb.bad{color:var(--gui-red,#ef4444)}
.tf-why{border:1px solid var(--gui-line);border-left:3px solid var(--gui-accent);border-radius:10px;background:var(--gui-surface);padding:12px 14px;font:500 13px/1.65 ui-sans-serif,system-ui,sans-serif;color:var(--gui-ink)}
.tf-why b{display:block;margin-bottom:4px;font:700 10px/1 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.1em;text-transform:uppercase;color:var(--gui-accent)}
.tf-next{align-self:center;flex:none;min-height:42px;display:inline-flex;align-items:center;gap:8px;border:1px solid var(--gui-accent);background:transparent;color:var(--gui-accent);font:800 13px/1 ui-sans-serif,system-ui,sans-serif;border-radius:999px;padding:8px 18px;cursor:pointer;transition:background .15s}
.tf-next:hover{background:var(--gui-accent-soft)}
.tf-score-line{font:800 15px/1.4 ui-sans-serif,system-ui,sans-serif;color:var(--gui-ink);margin:4px 0}
.tf-note{font:600 12px/1.5 ui-sans-serif,system-ui,sans-serif;color:var(--gui-amber,#d97706);margin:6px 0 0}
.tf-status .game-status-dot{width:6px;height:6px;border-radius:50%;background:currentColor;display:inline-block;flex:none}
.tf-status{gap:6px}

.game-app.tf .gui-pad.custom-pad{display:none}
.game-app.tf.touch .gui-pad.custom-pad{display:block;padding:8px 0 0}
.tf-touch{display:flex;gap:10px}
.tf-tbtn{flex:1;min-height:56px;display:inline-flex;align-items:center;justify-content:center;gap:8px;border-radius:12px;border:1px solid var(--gui-line);background:var(--gui-surface);color:var(--gui-ink);font:800 16px/1 ui-sans-serif,system-ui,sans-serif;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent;transition:transform .08s,border-color .15s,background .15s,color .15s}
.tf-tbtn:active:not(:disabled){transform:scale(.97)}
.tf-tbtn.true{background:color-mix(in srgb,var(--gui-green,#22c55e) 12%,var(--gui-surface));border-color:color-mix(in srgb,var(--gui-green,#22c55e) 45%,var(--gui-line));color:var(--gui-green,#22c55e)}
.tf-tbtn.false{background:color-mix(in srgb,var(--gui-red,#ef4444) 12%,var(--gui-surface));border-color:color-mix(in srgb,var(--gui-red,#ef4444) 45%,var(--gui-line));color:var(--gui-red,#ef4444)}
.tf-tbtn.good{background:color-mix(in srgb,var(--gui-green,#22c55e) 24%,var(--gui-surface));border-color:var(--gui-green,#22c55e)}
.tf-tbtn.bad{background:color-mix(in srgb,var(--gui-red,#ef4444) 24%,var(--gui-surface));border-color:var(--gui-red,#ef4444)}
.tf-tbtn.hint{border-style:dashed;border-color:var(--gui-accent)}
.tf-tbtn:disabled{opacity:.55;cursor:default}
.tf-tbtn.good:disabled,.tf-tbtn.bad:disabled{opacity:1}
.tf-tbtn svg{width:20px;height:20px;display:block}

@media (max-width:640px){
  .game-panel.tf-board{padding:48px 10px 10px}
  .tf-arena{gap:8px}
  .tf-st{min-height:72px;font-size:clamp(18px,5vw,24px);padding:8px 4px}
  .tf-btns{gap:8px}
  .tf-btn{min-height:50px;font-size:15px}
  .tf-kbd{display:none}
  .tf-top{gap:8px}
}
@media (pointer:coarse){
  .game-app.tf .tf-btns{display:none}
  .game-app.tf .gui-pad.custom-pad{display:block}
}
@media (prefers-reduced-motion:reduce){
  .tf-fill,.tf-btn,.tf-tbtn,.tf-next,.tf-hp{transition:none !important}
}
`;


export const META = {
    id: "true-or-false",
    name: "True or False",
    category: "trivia",
    catLabel: "Trivia",
    desc: "Fakta atau mitos? Jawab 10 soal acak, jaga 3 nyawa, dan taklukkan level yang makin menantang.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="24" cy="24" r="17"/><path d="M16 24l6 6 11-11"/></svg>',
    bg: ["#99f6e4", "#0d9488"],
    bestKey: "trueOrFalseBestLevel",
};

/* ---------- Bank soal ----------
   q = pernyataan, a = kunci (true = fakta), d = kesulitan 1-3,
   c = kategori, t = tag anti-topik-kembar (opsional), w = penjelasan singkat */
const BANK = [
    // Antariksa
    { q: "Matahari adalah sebuah bintang.", a: true, d: 1, c: "Antariksa", w: "Matahari adalah bola plasma raksasa yang menghasilkan energi lewat fusi nuklir — persis definisi sebuah bintang." },
    { q: "Bulan memancarkan cahayanya sendiri.", a: false, d: 1, c: "Antariksa", w: "Bulan hanya memantulkan cahaya Matahari; permukaannya sebenarnya gelap, mirip aspal." },
    { q: "Merkurius adalah planet terdekat dari Matahari.", a: true, d: 1, c: "Antariksa", w: "Urutannya: Merkurius, Venus, Bumi, Mars. Meski paling dekat, Merkurius bukan yang terpanas." },
    { q: "Pluto masih dihitung sebagai planet utama tata surya.", a: false, d: 2, c: "Antariksa", w: "Sejak 2006 IAU mengklasifikasikan Pluto sebagai planet kerdil, bukan planet utama." },
    { q: "Venus adalah planet terpanas di tata surya.", a: true, d: 2, c: "Antariksa", t: "venus", w: "Atmosfer CO2 Venus yang tebal memicu efek rumah kaca ekstrem hingga sekitar 465°C — lebih panas dari Merkurius." },
    { q: "Merkurius adalah planet terpanas karena paling dekat Matahari.", a: false, d: 2, c: "Antariksa", t: "venus", w: "Merkurius nyaris tanpa atmosfer sehingga panasnya mudah lolos; Venus lebih panas berkat efek rumah kaca." },
    { q: "Satu hari di Venus lebih lama daripada satu tahunnya.", a: true, d: 3, c: "Antariksa", t: "venus", w: "Rotasi Venus butuh sekitar 243 hari Bumi, sedangkan satu orbit mengelilingi Matahari hanya sekitar 225 hari." },
    { q: "Matahari akan meledak menjadi supernova.", a: false, d: 3, c: "Antariksa", w: "Massa Matahari terlalu kecil untuk supernova; ia akan menggembung jadi raksasa merah lalu mengerut menjadi katai putih." },
    { q: "Saturnus akan mengapung jika ada bak air sebesar itu.", a: true, d: 3, c: "Antariksa", w: "Massa jenis rata-rata Saturnus sekitar 0,7 g/cm³ — lebih ringan daripada air." },
    { q: "Tahun cahaya adalah satuan waktu.", a: false, d: 1, c: "Antariksa", w: "Tahun cahaya adalah satuan jarak: sejauh yang ditempuh cahaya dalam setahun, sekitar 9,46 triliun km." },
    { q: "Astronot di ISS melayang karena tidak ada gravitasi.", a: false, d: 3, c: "Antariksa", w: "Gravitasi di orbit ISS masih sekitar 90% dari permukaan Bumi; astronot melayang karena terus jatuh bebas bersama stasiunnya." },
    { q: "Bulan selalu memperlihatkan sisi yang sama ke Bumi.", a: true, d: 2, c: "Antariksa", t: "moon", w: "Rotasi Bulan terkunci pasang surut: periode rotasinya sama persis dengan periode orbitnya mengelilingi Bumi." },
    { q: "Sisi jauh Bulan tidak pernah terkena sinar Matahari.", a: false, d: 3, c: "Antariksa", t: "moon", w: "Sisi jauh Bulan tetap mengalami siang dan malam; ia hanya tidak pernah terlihat dari Bumi." },
    { q: "Gerhana Matahari terjadi saat Bumi berada di antara Matahari dan Bulan.", a: false, d: 2, c: "Antariksa", w: "Posisi itu menghasilkan gerhana Bulan. Gerhana Matahari terjadi saat Bulan berada di antara Matahari dan Bumi." },
    { q: "Mars berwarna merah karena karat di permukaannya.", a: true, d: 2, c: "Antariksa", w: "Debu Mars kaya oksida besi — senyawa yang sama dengan karat pada besi di Bumi." },
    { q: "Jejak kaki astronot di Bulan bisa bertahan jutaan tahun.", a: true, d: 2, c: "Antariksa", w: "Bulan tanpa angin dan hujan, jadi jejak hanya terkikis sangat perlahan oleh mikrometeorit." },
    { q: "Ekor komet terbentuk karena esnya menguap dihantam panas Matahari.", a: true, d: 2, c: "Antariksa", w: "Panas Matahari menyublimkan es komet; gas dan debunya tertiup angin surya sehingga ekor selalu menjauhi Matahari." },
    { q: "Bintang di alam semesta lebih banyak daripada butir pasir di seluruh pantai Bumi.", a: true, d: 2, c: "Antariksa", w: "Perkiraan jumlah bintang 10²²–10²⁴, jauh melampaui estimasi butir pasir pantai yang sekitar 10¹⁹." },
    { q: "Langit berwarna biru karena memantulkan warna laut.", a: false, d: 2, c: "Antariksa", w: "Warna biru berasal dari hamburan Rayleigh: atmosfer menghamburkan cahaya biru lebih kuat daripada merah." },
    // Sains & fisika
    { q: "Suara merambat lebih cepat di air daripada di udara.", a: true, d: 2, c: "Sains", t: "sound", w: "Di air kecepatannya sekitar 1.480 m/detik, kira-kira 4 kali lipat kecepatannya di udara (343 m/detik)." },
    { q: "Suara bisa merambat di ruang hampa udara.", a: false, d: 1, c: "Sains", t: "sound", w: "Suara butuh medium seperti udara, air, atau benda padat; ruang hampa tidak punya medium untuk bergetar." },
    { q: "Suara bergerak lebih cepat daripada cahaya.", a: false, d: 1, c: "Sains", t: "sound", w: "Cahaya sekitar 300.000 km/detik, suara hanya 0,34 km/detik di udara — itu sebabnya kilat terlihat dulu sebelum guruh terdengar." },
    { q: "Petir tidak pernah menyambar tempat yang sama dua kali.", a: false, d: 1, c: "Sains", t: "lightning", w: "Menara dan gedung tinggi bisa tersambar puluhan kali setahun; tidak ada aturan 'sekali saja' untuk petir." },
    { q: "Sambaran petir bisa lebih panas daripada permukaan Matahari.", a: true, d: 3, c: "Sains", t: "lightning", w: "Kanal petir bisa mencapai sekitar 30.000 K — kira-kira 5 kali suhu permukaan Matahari (5.500°C)." },
    { q: "Air di puncak gunung mendidih pada suhu lebih rendah daripada di pantai.", a: true, d: 2, c: "Sains", t: "boil", w: "Tekanan udara lebih rendah di ketinggian, sehingga air mendidih di bawah 100°C — masakan pun lebih lama matang." },
    { q: "Air selalu mendidih tepat pada 100°C di mana pun.", a: false, d: 1, c: "Sains", t: "boil", w: "100°C hanya berlaku pada tekanan 1 atmosfer; di dataran tinggi titik didihnya turun." },
    { q: "Air laut membeku pada 0°C seperti air tawar.", a: false, d: 3, c: "Sains", w: "Kandungan garam menurunkan titik beku air laut menjadi sekitar -1,9°C." },
    { q: "Pada titik tripel, air bisa mendidih dan membeku bersamaan.", a: true, d: 3, c: "Sains", w: "Pada suhu 0,01°C dan tekanan 611 Pa, fase es, cair, dan uap air dapat hidup berdampingan sekaligus." },
    { q: "Nol mutlak setara dengan -273,15°C.", a: true, d: 3, c: "Sains", w: "Itu batas suhu terendah teoretis saat gerak termal partikel minimum; tidak ada yang bisa lebih dingin." },
    { q: "Menghirup helium membuat suara jadi lebih berat.", a: false, d: 2, c: "Sains", w: "Helium lebih ringan dari udara sehingga resonansi saluran suara naik — suara jadi melengking tinggi, bukan berat." },
    { q: "Elektron di dalam kabel mengalir secepat cahaya.", a: false, d: 3, c: "Sains", w: "Gerak hanyut elektron hanya beberapa mm/detik; yang merambat hampir secepat cahaya adalah medan listriknya." },
    { q: "Kaca adalah cairan yang mengalir sangat lambat.", a: false, d: 3, c: "Sains", w: "Kaca adalah padatan amorf. Kaca jendela kuno yang tebal sebelah berasal dari teknik pembuatan, bukan aliran." },
    { q: "Berlian terbentuk dari batu bara yang tertekan.", a: false, d: 3, c: "Sains", w: "Sebagian besar berlian terbentuk di mantel Bumi dari karbon purba — jauh lebih tua daripada tumbuhan pembentuk batu bara." },
    { q: "Es mengapung karena massa jenisnya lebih kecil daripada air.", a: true, d: 1, c: "Sains", w: "Saat membeku, molekul air menyusun kristal yang lebih renggang sehingga es sekitar 9% lebih ringan per volume." },
    { q: "Pelangi sebenarnya berbentuk lingkaran penuh.", a: true, d: 3, c: "Sains", w: "Dari pesawat, pelangi bisa terlihat bulat utuh; dari tanah, cakrawala memotong setengahnya menjadi busur." },
    { q: "Musim panas terjadi karena Bumi paling dekat dengan Matahari.", a: false, d: 2, c: "Sains", w: "Musim disebabkan kemiringan sumbu Bumi 23,5°. Belahan utara justru mengalami musim panas saat Bumi paling jauh dari Matahari." },
    { q: "Gravitasi Bulan sekitar seperenam gravitasi Bumi.", a: true, d: 2, c: "Sains", w: "Itu sebabnya astronot bisa melompat tinggi dan langkahnya memantul di permukaan Bulan." },
    { q: "Bumi berbentuk bulat sempurna.", a: false, d: 1, c: "Sains", w: "Rotasi membuat Bumi pepat di kutub dan menggembung di ekuator — bentuknya sferoida pepat, bukan bola sempurna." },
    { q: "Madu yang ditemukan di makam Mesir kuno masih bisa dimakan.", a: true, d: 2, c: "Sains", w: "Kadar airnya sangat rendah dan sifatnya asam, sehingga mikroba sulit hidup; madu murni praktis tidak basi." },
    { q: "Dalam kondisi tertentu, air panas bisa membeku lebih cepat daripada air dingin.", a: true, d: 3, c: "Sains", w: "Fenomena ini disebut efek Mpemba; penguapan, konveksi, dan pendinginan berlebih diduga berperan — masih aktif diteliti." },
    // Hewan
    { q: "Gurita punya tiga jantung.", a: true, d: 2, c: "Hewan", w: "Dua jantung memompa darah ke insang, satu ke seluruh tubuh; jantung utama justru berhenti saat gurita berenang." },
    { q: "Kelelawar itu buta total.", a: false, d: 1, c: "Hewan", t: "bat", w: "Kelelawar bisa melihat; ekolokasi hanyalah 'sonar' tambahan untuk berburu dalam gelap." },
    { q: "Kelelawar adalah satu-satunya mamalia yang benar-benar bisa terbang.", a: true, d: 2, c: "Hewan", t: "bat", w: "Tupai terbang dan kukang hanya meluncur; hanya kelelawar yang mengepakkan sayap untuk terbang aktif." },
    { q: "Penguin hidup liar di Kutub Utara.", a: false, d: 1, c: "Hewan", w: "Semua penguin liar hidup di belahan bumi selatan; di Kutub Utara tidak ada penguin." },
    { q: "Ikan mas hanya punya ingatan tiga detik.", a: false, d: 1, c: "Hewan", w: "Penelitian menunjukkan ikan mas bisa mengingat sesuatu hingga berbulan-bulan, termasuk pola pemberian makan." },
    { q: "Hiu sudah ada sebelum pohon muncul di Bumi.", a: true, d: 3, c: "Hewan", t: "shark", w: "Hiu muncul sekitar 450 juta tahun lalu, sedangkan pohon paling awal sekitar 385 juta tahun lalu." },
    { q: "Hiu tidak bisa terkena kanker.", a: false, d: 3, c: "Hewan", t: "shark", w: "Hiu tetap bisa mengembangkan tumor; mitos ini sempat dipakai untuk menjual suplemen tulang rawan hiu." },
    { q: "Semua jenis hiu akan mati jika berhenti berenang.", a: false, d: 3, c: "Hewan", t: "shark", w: "Hiu perawat dan hiu karang bisa beristirahat di dasar sambil memompa air melewati insangnya." },
    { q: "Punuk unta berisi cadangan air.", a: false, d: 1, c: "Hewan", w: "Punuk unta berisi lemak — cadangan energi, bukan air. Airnya disimpan dalam darah dan jaringan tubuh." },
    { q: "Burung unta mengubur kepalanya di pasir saat ketakutan.", a: false, d: 2, c: "Hewan", w: "Unta hanya menundukkan kepala ke sarang atau merendahkan tubuh; dari jauh tampak seperti 'mengubur' kepala." },
    { q: "Bunglon berubah warna terutama untuk menyamar.", a: false, d: 3, c: "Hewan", w: "Perubahan warna lebih untuk komunikasi suasana hati dan mengatur suhu tubuh; menyamar hanyalah bonus." },
    { q: "Kuda nil adalah perenang yang handal.", a: false, d: 3, c: "Hewan", w: "Tubuhnya terlalu padat untuk mengapung; kuda nil sebenarnya 'berlari' dan memantul di dasar sungai." },
    { q: "Sidik jari koala nyaris tak bisa dibedakan dari sidik jari manusia.", a: true, d: 3, c: "Hewan", w: "Koala berevolusi menghasilkan pola sidik jari yang sangat mirip manusia — contoh evolusi konvergen." },
    { q: "Kupu-kupu mengecap rasa dengan kakinya.", a: true, d: 2, c: "Hewan", w: "Reseptor rasa di kaki kupu-kupu membantunya mengenali tanaman inang yang tepat sebelum bertelur." },
    { q: "Nyamuk jantan mengisap darah manusia.", a: false, d: 2, c: "Hewan", w: "Hanya nyamuk betina yang butuh protein darah untuk telur; yang jantan minum nektar bunga." },
    { q: "Laba-laba adalah serangga.", a: false, d: 1, c: "Hewan", w: "Serangga berkaki enam; laba-laba berkaki delapan dan tergolong arachnida bersama kalajengking dan kutu." },
    { q: "Ubur-ubur tidak punya otak.", a: true, d: 2, c: "Hewan", w: "Ubur-ubur hanya punya jaringan saraf sederhana — tanpa otak, jantung, maupun tulang." },
    { q: "Paus biru adalah hewan terbesar yang pernah hidup di Bumi.", a: true, d: 2, c: "Hewan", w: "Panjangnya bisa 30 m dengan bobot sekitar 180 ton — melebihi dinosaurus mana pun yang diketahui." },
    { q: "Axolotl bisa menumbuhkan kembali kaki, ekor, bahkan sebagian jantungnya.", a: true, d: 2, c: "Hewan", w: "Axolotl adalah juara regenerasi: jaringan tubuhnya bisa tumbuh ulang nyaris tanpa bekas luka." },
    { q: "Tardigrada bisa bertahan hidup di ruang hampa luar angkasa.", a: true, d: 3, c: "Hewan", w: "'Beruang air' ini masuk kondisi kriptobiosis dan lolos eksperimen paparan langsung vakum luar angkasa." },
    { q: "Bintang laut adalah sejenis ikan.", a: false, d: 1, c: "Hewan", w: "Bintang laut adalah echinodermata — kerabat bulu babi dan teripang, bukan ikan." },
    { q: "Gajah adalah satu-satunya hewan yang tidak bisa melompat.", a: false, d: 3, c: "Hewan", w: "Kuda nil dan badak juga tidak bisa melompat, jadi gajah bukan satu-satunya." },
    { q: "Kuda tidak pernah tidur sambil berbaring.", a: false, d: 2, c: "Hewan", w: "Kuda bisa tidur ringan sambil berdiri, tetapi tidur REM yang dalam hanya terjadi saat berbaring." },
    { q: "Burung kolibri bisa terbang mundur.", a: true, d: 2, c: "Hewan", w: "Sendi bahu kolibri memutar sayapnya membentuk pola angka delapan, memungkinkannya mundur dan melayang di tempat." },
    { q: "Lumba-lumba tidur dengan setengah otak tetap sadar.", a: true, d: 3, c: "Hewan", w: "Otaknya bergantian istirahat per belahan agar tetap bisa naik ke permukaan untuk bernapas." },
    // Tubuh & kesehatan
    { q: "Manusia hanya menggunakan 10% otaknya.", a: false, d: 1, c: "Tubuh", w: "Pemindaian otak menunjukkan hampir semua area aktif setiap hari, bahkan saat kita tidur." },
    { q: "Jantung berhenti berdetak saat kita bersin.", a: false, d: 2, c: "Tubuh", w: "Tekanan di dada memang mengubah irama sesaat, tetapi jantung tidak berhenti saat bersin." },
    { q: "Rambut dan kuku terus tumbuh setelah seseorang meninggal.", a: false, d: 2, c: "Tubuh", w: "Itu ilusi: kulit mengering dan mengerut sehingga rambut dan kuku tampak lebih panjang." },
    { q: "Lidah punya zona rasa terpisah: manis di ujung, pahit di belakang.", a: false, d: 2, c: "Tubuh", w: "'Peta lidah' berasal dari salah terjemahan riset lama; semua area lidah bisa merasakan semua rasa." },
    { q: "Membunyikan sendi jari menyebabkan radang sendi.", a: false, d: 2, c: "Tubuh", w: "Bunyi 'kretek' berasal dari gelembung gas di cairan sendi; penelitian jangka panjang tidak menemukan kaitan dengan artritis." },
    { q: "Permen karet yang tertelan bertahan 7 tahun di perut.", a: false, d: 2, c: "Tubuh", w: "Karet memang tak tercerna, tetapi tetap lewat bersama sisa makanan dalam hitungan hari." },
    { q: "Makan banyak wortel membuatmu bisa melihat dalam gelap total.", a: false, d: 2, c: "Tubuh", w: "Vitamin A menjaga kesehatan mata, bukan memberi penglihatan malam super — itu propaganda radar era Perang Dunia II." },
    { q: "Otot bisa berubah menjadi lemak kalau berhenti berolahraga.", a: false, d: 2, c: "Tubuh", w: "Otot dan lemak adalah jaringan berbeda; otot mengecil dan lemak bertambah adalah dua proses terpisah." },
    { q: "Panas tubuh paling banyak hilang lewat kepala.", a: false, d: 3, c: "Tubuh", w: "Kepala hanya sekitar 7–10% luas permukaan tubuh; panas hilang merata dari bagian tubuh yang terbuka." },
    { q: "Bayi lahir dengan lebih banyak tulang daripada orang dewasa.", a: true, d: 2, c: "Tubuh", w: "Bayi punya sekitar 300 tulang yang sebagian menyatu seiring tumbuh; orang dewasa tersisa 206." },
    { q: "Manusia punya lebih dari lima indra.", a: true, d: 2, c: "Tubuh", w: "Selain lima indra klasik, kita punya keseimbangan, propriosepsi (posisi tubuh), suhu, nyeri, dan lainnya." },
    { q: "Antibiotik bisa menyembuhkan flu.", a: false, d: 1, c: "Tubuh", w: "Flu disebabkan virus; antibiotik hanya bekerja pada bakteri dan tidak mempan pada virus." },
    { q: "Vitamin C dosis besar terbukti mencegah flu.", a: false, d: 2, c: "Tubuh", w: "Riset menunjukkan efek pencegahannya nyaris nol pada populasi umum; durasi flu mungkin hanya sedikit lebih pendek." },
    { q: "Golongan darah menentukan kepribadian seseorang.", a: false, d: 2, c: "Tubuh", w: "Kepercayaan populer ini tidak didukung bukti ilmiah kuat dari penelitian psikologi yang ketat." },
    { q: "DNA manusia dan simpanse sekitar 98–99% identik.", a: true, d: 3, c: "Tubuh", w: "Kedekatan genetik ini menjadikan simpanse kerabat terdekat manusia yang masih hidup." },
    { q: "Banteng mengamuk karena warna merah kain matador.", a: false, d: 1, c: "Tubuh", w: "Sapi buta warna terhadap merah; yang memancing serangannya adalah gerakan kain, bukan warnanya." },
    { q: "Ular pawang menari mengikuti musik seruling.", a: false, d: 2, c: "Tubuh", w: "Ular tak mendengar musik seruling dengan baik; ia mengikuti gerakan seruling dan pawang, bukan melodinya." },
    { q: "Vaksin menyebabkan autisme.", a: false, d: 1, c: "Tubuh", w: "Studi besar berulang kali membantahnya; paper pemicu mitos ini telah dicabut karena manipulasi data." },
    // Bumi & geografi
    { q: "Everest adalah gunung tertinggi jika diukur dari dasarnya.", a: false, d: 3, c: "Bumi", w: "Dari dasar laut, Mauna Kea di Hawaii tingginya sekitar 10.200 m — melampaui Everest yang diukur dari muka laut." },
    { q: "Sahara adalah gurun terbesar di dunia.", a: false, d: 3, c: "Bumi", w: "Gurun terbesar adalah Antarktika (gurun dingin); Sahara hanya gurun panas terbesar." },
    { q: "Amazon adalah hutan hujan tropis terbesar di dunia.", a: true, d: 1, c: "Bumi", w: "Amazon membentang sekitar 5,5 juta km² di Amerika Selatan, rumah bagi sekitar 10% spesies yang dikenal." },
    { q: "Danau Baikal di Rusia adalah danau terdalam di dunia.", a: true, d: 3, c: "Bumi", w: "Kedalamannya sekitar 1.642 m dan menyimpan kira-kira 20% air tawar cair permukaan Bumi." },
    { q: "Awan putih kecil di langit hanya berbobot beberapa kilogram.", a: false, d: 2, c: "Bumi", w: "Awan kumulus berukuran sedang bisa mengandung ratusan ton air yang tersebar sebagai droplet super kecil." },
    // Sejarah
    { q: "Tembok Besar Cina terlihat dari Bulan dengan mata telanjang.", a: false, d: 2, c: "Sejarah", w: "Temboknya panjang tetapi sempit; para astronot memastikan tak terlihat dari Bulan, dari orbit rendah pun sulit." },
    { q: "Napoleon jauh lebih pendek daripada rata-rata pria zamannya.", a: false, d: 3, c: "Sejarah", w: "Tingginya sekitar 1,69 m — rata-rata Prancis saat itu. Mitos lahir dari beda satuan inci dan propaganda Inggris." },
    { q: "Viking memakai helm bertanduk saat bertempur.", a: false, d: 2, c: "Sejarah", w: "Tidak ada helm tempur Viking bertanduk yang ditemukan; citra itu populer lewat kostum opera abad ke-19." },
    { q: "Einstein gagal pelajaran matematika di sekolah.", a: false, d: 2, c: "Sejarah", w: "Einstein justru menguasai kalkulus sebelum usia 15 tahun; ia hanya tidak cocok dengan gaya sekolah yang kaku." },
    { q: "Manusia purba pernah hidup sezaman dengan dinosaurus.", a: false, d: 1, c: "Sejarah", w: "Dinosaurus non-unggas punah 66 juta tahun lalu, manusia baru muncul ratusan ribu tahun lalu — terpaut sangat jauh." },
    { q: "Patung Liberty sejak awal berwarna hijau.", a: false, d: 2, c: "Sejarah", w: "Ia terbuat dari tembaga yang awalnya cokelat mengilap; lapisan patina hijau terbentuk setelah puluhan tahun." },
    { q: "Titanic membawa sekoci cukup untuk semua penumpangnya.", a: false, d: 2, c: "Sejarah", w: "Sekocinya hanya cukup untuk sekitar separuh orang di kapal — aturan lama yang tragisnya terbukti fatal." },
    { q: "Cleopatra hidup lebih dekat ke pendaratan Bulan daripada ke pembangunan Piramida Giza.", a: true, d: 3, c: "Sejarah", w: "Piramida Giza berdiri sekitar 2560 SM, Cleopatra sekitar 30 SM, pendaratan Bulan 1969 — jaraknya memang lebih dekat ke 1969." },
    { q: "Piramida Giza dibangun oleh pasukan budak.", a: false, d: 3, c: "Sejarah", w: "Bukti arkeologi menunjukkan para pembangun adalah pekerja terlatih yang digaji dan dimakamkan dengan hormat." },
    { q: "Menara Eiffel bertambah tinggi belasan sentimeter saat musim panas.", a: true, d: 3, c: "Sejarah", w: "Logam memuai saat panas; struktur besinya bisa 'tumbuh' hingga sekitar 15 cm di hari terik." },
    { q: "Kata 'robot' berasal dari bahasa Ceko.", a: true, d: 3, c: "Sejarah", w: "Dari kata 'robota' (kerja paksa), dipopulerkan drama R.U.R. karya Karel Čapek tahun 1920." },
    // Teknologi
    { q: "Microwave memasak makanan dari dalam ke luar.", a: false, d: 3, c: "Teknologi", w: "Gelombang mikro hanya menembus beberapa cm; bagian tengah matang lewat rambatan panas dari lapisan luar." },
    { q: "Wi-Fi adalah singkatan dari Wireless Fidelity.", a: false, d: 3, c: "Teknologi", w: "Wi-Fi hanyalah merek dagang yang dibuat tim pemasaran — tidak merupakan singkatan apa pun." },
    { q: "Mode incognito menyembunyikan aktivitasmu dari penyedia internet.", a: false, d: 2, c: "Teknologi", w: "Incognito hanya tidak menyimpan riwayat lokal; penyedia internet dan situs yang dikunjungi tetap bisa melihatmu." },
    { q: "File yang dihapus langsung lenyap permanen dari penyimpanan.", a: false, d: 2, c: "Teknologi", w: "Biasanya hanya ruangnya ditandai 'kosong'; data masih bisa dipulihkan sampai tertimpa data baru." },
    { q: "RAM menyimpan data secara permanen.", a: false, d: 1, c: "Teknologi", w: "RAM bersifat volatil: isinya hilang begitu listrik dimatikan; penyimpanan permanen ada di SSD/HDD." },
    { q: "Kamera dengan megapiksel lebih besar pasti menghasilkan foto lebih bagus.", a: false, d: 2, c: "Teknologi", w: "Ukuran sensor, lensa, dan pemrosesan gambar jauh lebih menentukan daripada angka megapiksel." },
    { q: "Sinyal ponsel di pom bensin mudah memicu ledakan.", a: false, d: 2, c: "Teknologi", w: "Investigasi tidak menemukan kasus nyata; risiko sebenarnya adalah listrik statis dari tubuh, bukan sinyal." },
    // Indonesia
    { q: "Danau Toba terbentuk dari letusan gunung api purba.", a: true, d: 1, c: "Indonesia", w: "Letusan super Toba sekitar 74.000 tahun lalu meninggalkan kaldera raksasa yang kini menjadi danau." },
    { q: "Komodo adalah kadal terbesar yang masih hidup.", a: true, d: 1, c: "Indonesia", w: "Komodo bisa mencapai 3 m dan 70 kg; ia hanya ditemukan liar di beberapa pulau di Nusa Tenggara." },
    { q: "Borobudur adalah candi Buddha terbesar di dunia.", a: true, d: 2, c: "Indonesia", w: "Monumen abad ke-9 di Jawa Tengah ini tersusun dari sekitar 2 juta balok batu andesit." },
    { q: "Indonesia berada di jalur Cincin Api Pasifik.", a: true, d: 1, c: "Indonesia", w: "Pertemuan lempeng membuat Indonesia punya ratusan gunung api dan gempa yang sering — bagian dari Ring of Fire." },
    { q: "Bahasa Indonesia berakar dari bahasa Melayu.", a: true, d: 1, c: "Indonesia", w: "Bahasa Melayu Riau menjadi dasar bahasa persatuan yang diikrarkan dalam Sumpah Pemuda 1928." },
];

const TOTAL = 10;
const LIVES = 3;
const MAX_LEVEL = 9;
const DIFF_NAME = { 1: "Mudah", 2: "Sedang", 3: "Sulit" };
const DIFF_PLAN = [
    [1, 1, 1, 1, 1, 1, 1, 2, 2, 2], // level 1
    [1, 1, 1, 1, 2, 2, 2, 2, 2, 3], // level 2
    [1, 1, 2, 2, 2, 2, 3, 3, 3, 3], // level 3
    [1, 2, 2, 2, 3, 3, 3, 3, 3, 3], // level 4
    [2, 2, 2, 3, 3, 3, 3, 3, 3, 3], // level 5+
];

function shuffle(src) {
    const a = src.slice();
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
}
function timeFor(level) { return level <= 2 ? 10 : Math.max(6, 11 - level); }

/* Generator level acak: 10 soal unik, tepat 5 fakta + 5 mitos,
   tanpa topik kembar, kesulitan mengikuti level. */
function generateDeck(level) {
    const diffs = shuffle(DIFF_PLAN[Math.min(level, DIFF_PLAN.length) - 1]);
    const wantAns = shuffle(Array.from({ length: TOTAL }, (_, i) => i < TOTAL / 2));
    const used = new Set(), tags = new Set(), deck = [];
    for (let i = 0; i < TOTAL; i++) {
        const want = wantAns[i];
        const pref = diffs[i];
        let pool = BANK.filter((it) => !used.has(it) && it.a === want && it.d === pref && (!it.t || !tags.has(it.t)));
        if (!pool.length) pool = BANK.filter((it) => !used.has(it) && it.a === want && (!it.t || !tags.has(it.t)));
        if (!pool.length) pool = BANK.filter((it) => !used.has(it) && it.a === want);
        if (!pool.length) pool = BANK.filter((it) => !used.has(it));
        const pick = pool[Math.floor(Math.random() * pool.length)];
        used.add(pick);
        if (pick.t) tags.add(pick.t);
        deck.push({ q: pick.q, a: pick.a, d: pick.d, c: pick.c, w: pick.w });
    }
    return { deck, timeLimit: timeFor(level) };
}

export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"true-or-false"), GAME_CSS);
    const { onExit = () => { } } = context;
    let state = null;
    let dead = false;

    let helpOpen = true; // modal How to play tampil dulu saat masuk game
    let cheatsOpen = false, paused = false;
    const cheats = { reveal: false, freeze: false, lives: false, auto: false };
    let cheatUsed = false, frozenLeft = null, engineKey = "";
    let best = 0;
    try { best = Number(localStorage.getItem(META.bestKey)) || 0; } catch (_) { }

    /* Pause-aware scheduling: timer soal tidak melompat saat panel dibuka. */
    const timers = new Map();
    let deferred = [], timerSeq = 0;
    let frozen = false, freezeStart = 0, clockOffset = 0;
    const nowMs = () => Date.now() - clockOffset;
    const blocked = () => helpOpen || cheatsOpen || paused;

    const READY_SUB = "Pisahkan fakta dari mitos! " + TOTAL + " soal acak, " + LIVES +
        " nyawa, waktu makin singkat tiap level. Jawab benar untuk naik level.";

    /* ---------------- shell dari UI kit bersama ---------------- */
    const ui = createGameShell(root, {
      prefix: "tf",
      category: context.category || META.category,
      hud: {
        keys: { round: "q", score: "score", tries: "lives", best: "best" },
        values: { q: "–", score: 0, lives: LIVES, best: best > 0 ? "LV " + best : "—" },
      },
      info: [
        { key: "lv", label: "LV", value: 1 },
        { raw: '<span class="gui-chip tf-status"><i class="game-status-dot"></i><span data-status>Siap</span></span>' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          const arena = mk("div", { class: "tf-arena" }, board);
          const top = mk("div", { class: "tf-top" }, arena);
          const statLives = mk("div", { class: "tf-stat" }, top);
          mk("span", { class: "tf-stat-label", text: "Nyawa" }, statLives);
          mk("span", { class: "tf-hearts", "data-hearts": "" }, statLives);
          const statScore = mk("div", { class: "tf-stat" }, top);
          mk("span", { class: "tf-stat-label", text: "Benar" }, statScore);
          mk("span", { class: "tf-stat-value", "data-correct": "", text: "0/" + TOTAL }, statScore);
          mk("div", { class: "tf-notice", "data-notice": "" }, arena);
          const timer = mk("div", { class: "tf-timer" }, arena);
          mk("div", { class: "tf-fill", "data-timer": "" }, timer);
          const meta = mk("div", { class: "tf-meta" }, arena);
          mk("span", { class: "gui-chip", "data-cat": "", text: "Trivia" }, meta);
          mk("span", { class: "tf-dots", "data-diff": "" }, meta);
          mk("span", { class: "tf-secs", "data-secs": "", text: "—" }, meta);
          mk("div", { class: "tf-st", "data-st": "", "aria-live": "polite", text: "Siap?" }, arena);
          const btns = mk("div", { class: "tf-btns" }, arena);
          for (const [value, label, hotkey] of [[true, "BENAR", "T"], [false, "SALAH", "F"]]) {
            const b = mk("button", {
                type: "button", class: "tf-btn " + (value ? "true" : "false"),
                "data-act": "ans", "data-v": String(value),
              }, btns);
            const iconSlot = mk("span", { class: "tf-ansicon" }, b);
            iconSlot.innerHTML = iconSVG(value ? "check" : "x", { size: 20, strokeWidth: 3 });
            mk("span", { text: label }, b);
            mk("span", { class: "tf-kbd", text: hotkey }, b);
          }
          mk("div", { class: "tf-fb", "data-fb": "", "aria-live": "polite" }, arena);
          const why = mk("div", { class: "tf-why", "data-why": "", hidden: "" }, arena);
          mk("b", { text: "Kenapa begitu?" }, why);
          mk("span", { "data-whytext": "" }, why);
          const next = mk("button", {
              class: "tf-next", type: "button", "data-act": "next", "data-nextbtn": "", hidden: "",
            }, arena);
          mk("span", { text: "Lanjut" }, next);
          mk("span", { class: "tf-kbd", text: "Spasi" }, next);
          return {};
        },
      },
      pad: {
        build(padEl, { mk }) {
          const row = mk("div", { class: "tf-touch" }, padEl);
          for (const [value, label] of [[false, "SALAH"], [true, "BENAR"]]) {
            const b = mk("button", {
                type: "button", class: "tf-tbtn " + (value ? "true" : "false"),
                "data-act": "ans", "data-v": String(value),
              }, row);
            const iconSlot = mk("span", { class: "tf-ansicon" }, b);
            iconSlot.innerHTML = iconSVG(value ? "check" : "x", { size: 20, strokeWidth: 3 });
            mk("span", { text: label }, b);
          }
        },
      },
      overlays: {
        ready: {
          title: "True or False",
          tag: TOTAL + " SOAL",
          body: '<p data-el="readySub">' + READY_SUB + "</p>",
          actions: [
            { label: "Mulai main", attrs: ' data-act="start"' },
            { label: "Cara bermain", attrs: " data-help" },
          ],
        },
        over: {
          title: '<span data-el="overTitle">Selesai</span>',
          body: '<p data-el="overReason"></p><div class="tf-score-line" data-el="overScore"></div>' +
            '<p class="tf-note" data-el="overNote" hidden>Cheat dipakai — level ini tidak dicatat sebagai rekor.</p>',
          actions: [
            { label: "Main lagi", attrs: ' data-act="start" data-startlabel' },
            { label: "Ulangi level ini", attrs: " data-restart" },
          ],
        },
        pause: {
          title: "Paused",
          primary: "Resume", primaryAction: "resume",
        },
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Tujuan", items: [
              "Jawab <b>BENAR</b> (fakta) atau <b>SALAH</b> (mitos) untuk tiap pernyataan.",
              "Selesaikan " + TOTAL + " soal dalam satu level untuk naik ke level berikutnya.",
            ] },
            { title: "Aturan", items: [
              "Kamu punya " + LIVES + " nyawa. Jawaban salah atau kehabisan waktu mengurangi 1 nyawa.",
              "Nyawa habis = permainan berakhir. Jawaban benar menambah skor.",
              "Waktu per soal: 10 detik di level awal, turun sampai 6 detik di level tinggi.",
              "Setiap jawaban dilengkapi penjelasan singkat — menang sambil belajar.",
            ] },
            { title: "Level", items: [
              "Tiap level disusun acak dari " + BANK.length + " soal: dijamin 5 fakta + 5 mitos, tanpa topik kembar.",
              "Level lebih tinggi berarti soal lebih sulit dan waktu lebih singkat.",
            ] },
            { title: "Kontrol", items: [
              'Desktop: klik tombol, atau <span class="gui-kbd">T</span>/<span class="gui-kbd">←</span> = benar, <span class="gui-kbd">F</span>/<span class="gui-kbd">→</span> = salah, <span class="gui-kbd">Spasi</span> = mulai/lanjut.',
              '<span class="gui-kbd">H</span> bantuan &middot; <span class="gui-kbd">C</span> cheat &middot; <span class="gui-kbd">P</span> jeda &middot; <span class="gui-kbd">R</span> ulang &middot; <span class="gui-kbd">Esc</span> tutup panel.',
              "Mobile: gunakan tombol virtual besar di bawah papan; tombol HUD untuk Help/Cheats/Pause/Restart/Exit.",
            ] },
            { title: "Cheat", items: [
              "Cheat tersedia untuk latihan. Saat cheat dipakai, level tidak dicatat sebagai rekor.",
              "Waktu ikut berhenti saat panel mana pun dibuka — aman membaca bantuan di tengah soal.",
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
        cheat: {
          title: "Panel cheat",
          closeLabel: "Close", closeAction: "cheat-close",
          paragraphs: ["Rekor level tidak dicatat selama cheat dipakai."],
          toggles: [
            { key: "cheat", value: "reveal", label: "Bocorkan jawaban" },
            { key: "cheat", value: "freeze", label: "Bekukan waktu" },
            { key: "cheat", value: "lives", label: "Nyawa tak terbatas" },
            { key: "cheat", value: "auto", label: "Auto-jawab benar" },
          ],
          cardActions: [
            { key: "act", value: "skip", label: "Lewati soal ini (tanpa poin)", attrs: " data-skip" },
          ],
        },
      },
    });
    if (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) ui.app.classList.add("touch");

    /* ---------------- refs ---------------- */
    const $ = (s) => root.querySelector(s);
    const $$ = (s) => Array.from(root.querySelectorAll(s));
    const statusEl = $("[data-status]"), stEl = $("[data-st]"), fbEl = $("[data-fb]"),
        whyEl = $("[data-why]"), whyText = $("[data-whytext]"), nextBtn = $("[data-nextbtn]"),
        noticeEl = $("[data-notice]"), timerFill = $("[data-timer]"), secsEl = $("[data-secs]"),
        catEl = $("[data-cat]"), diffEl = $("[data-diff]"),
        hudLv = $('[data-hud="lv"]'), hudQ = $('[data-hud="q"]'),
        hudScore = $('[data-hud="score"]'), hudLives = $('[data-hud="lives"]'), hudBest = $('[data-hud="best"]'),
        heartsEl = $("[data-hearts]"), correctEl = $("[data-correct]"),
        ovReady = $('[data-ov="ready"]'), readySub = $('[data-el="readySub"]'),
        ovOver = $('[data-ov="over"]'), ovTitle = $('[data-el="overTitle"]'), ovReason = $('[data-el="overReason"]'),
        ovScore = $('[data-el="overScore"]'), ovNote = $('[data-el="overNote"]'), startLabel = $("[data-startlabel]"),
        ovPause = $('[data-ov="pause"]'), ovHelp = $('[data-ov="help"]'), ovCheat = $('[data-ov="cheat"]'),
        cheatBtn = $("[data-cheats]"), pauseBtn = $("[data-pause]"), skipBtn = $("[data-skip]");
    const startBtns = $$('[data-act="start"]');
    const ansBtns = $$('[data-act="ans"]').map((b) => ({ b, v: b.dataset.v === "true" }));
    const cheatInputs = $$("[data-cheat]");

    /* ---------------- helpers ---------------- */
    function later(ms, fn) {
        const key = ++timerSeq;
        if (frozen) { deferred.push({ key, fn, wait: Math.max(0, ms), ek: engineKey }); return key; }
        const id = setTimeout(() => {
            timers.delete(key);
            if (!dead && !frozen && !blocked()) fn();
        }, ms);
        timers.set(key, { id, due: nowMs() + ms, fn, ek: engineKey });
        return key;
    }
    function clearTimers() {
        for (const rec of timers.values()) clearTimeout(rec.id);
        timers.clear();
        deferred = [];
    }
    function freezeTimers() {
        if (frozen) return;
        frozen = true;
        freezeStart = Date.now();
        const now = nowMs();
        for (const [key, rec] of timers) {
            clearTimeout(rec.id);
            deferred.push({ key, fn: rec.fn, wait: Math.max(0, rec.due - now), ek: rec.ek });
        }
        timers.clear();
    }
    function thawTimers() {
        if (!frozen) return;
        clockOffset += Date.now() - freezeStart;
        freezeStart = 0;
        frozen = false;
        const queue = deferred;
        deferred = [];
        for (const t of queue) if (t.ek === engineKey) later(t.wait, t.fn);
    }
    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatsOpen = false;
        render();
    }
    function toggleCheats(on) {
        cheatsOpen = typeof on === "boolean" ? on : !cheatsOpen;
        if (cheatsOpen) helpOpen = false;
        render();
    }
    function togglePause(on) {
        if (dead) return;
        paused = typeof on === "boolean" ? on : !paused;
        render();
    }
    function heartHtml(l) {
        let s = "";
        for (let i = 0; i < LIVES; i++) s += '<span class="tf-hp' + (i < l ? "" : " off") + '">&#9829;</span>';
        return s;
    }
    function readyState() {
        return {
            phase: "ready", level: 1, m: 0,
            deck: [], timeLimit: 10, q: 0, correct: 0, lives: LIVES,
            picked: null, lastGood: null, winner: null, reason: "", deadline: 0,
        };
    }

    /* ---------------- state machine ---------------- */
    function startMatch(level) {
        const g = generateDeck(level);
        state = {
            phase: "ask", level, m: (state ? state.m : 0) + 1,
            deck: g.deck, timeLimit: g.timeLimit, q: 0,
            correct: 0, lives: LIVES,
            picked: null, lastGood: null,
            winner: null, reason: "", deadline: nowMs() + g.timeLimit * 1000,
        };
        cheatUsed = false; frozenLeft = null; engineKey = ""; helpOpen = false; cheatsOpen = false;
    }
    function resolve(v) {
        const it = state.deck[state.q];
        const good = v === it.a;
        state.picked = v; state.lastGood = good;
        if (good) state.correct++;
        else if (!cheats.lives) state.lives = Math.max(0, state.lives - 1);
        state.phase = "reveal"; state.deadline = 0;
    }
    function advance() {
        if (state.lives <= 0) { finish("lose", "lives"); return; }
        if (state.q >= TOTAL - 1) { finish("win", "clear"); return; }
        state.q++;
        state.picked = null; state.lastGood = null;
        state.phase = "ask"; state.deadline = nowMs() + state.timeLimit * 1000;
    }
    function finish(winner, reason) {
        state.winner = winner; state.reason = reason; state.phase = "over"; state.deadline = 0;
        if (winner === "win" && !cheatUsed && state.level > best) {
            best = state.level;
            try { localStorage.setItem(META.bestKey, String(best)); } catch (_) { }
        }
    }

    function applyAction(action) {
        if (dead || !state || !action) return;
        const t = action.type;
        if (t === "start") {
            if (state.phase !== "ready" && state.phase !== "over") return;
            const won = state.phase === "over" && state.winner === "win";
            startMatch(won ? Math.min(state.level + 1, MAX_LEVEL) : state.level);
        } else if (t === "restart") {
            startMatch(state.level);
        } else if (t === "answer") {
            if (state.phase !== "ask" || typeof action.value !== "boolean") return;
            resolve(action.value);
        } else if (t === "timeout") {
            if (state.phase !== "ask") return;
            resolve(null);
        } else if (t === "next") {
            if (state.phase !== "reveal") return;
            advance();
        } else if (t === "skip") {
            if (state.phase !== "ask") return;
            cheatUsed = true;
            advance();
        } else return;
        publish();
    }

    function submitAction(action) {
        if (dead || blocked()) return;
        applyAction(action);
    }

    function publish() {
        render();
        syncEngine();
    }

    /* ---------------- mesin lokal: auto-cheat & transisi reveal ---------------- */
    function syncEngine() {
        if (dead || !state) return;
        const key = state.m + ":" + state.phase + ":" + state.q;
        if (key === engineKey) return;
        engineKey = key;
        clearTimers();
        if (state.phase === "ask") {
            frozenLeft = cheats.freeze ? state.timeLimit * 1000 : null;
            if (cheats.auto) {
                later(900, () => {
                    if (state && state.phase === "ask")
                        applyAction({ type: "answer", value: state.deck[state.q].a });
                });
            }
        } else if (state.phase === "reveal") {
            later(5500, () => { if (state && state.phase === "reveal") applyAction({ type: "next" }); });
        }
    }

    function paintTimer(ms, idle) {
        const total = (state ? state.timeLimit : 10) * 1000;
        const pct = Math.max(0, Math.min(100, (ms / total) * 100));
        timerFill.style.width = pct + "%";
        timerFill.classList.toggle("warn", !idle && ms <= total * 0.6 && ms > total * 0.3);
        timerFill.classList.toggle("danger", !idle && ms <= total * 0.3);
        timerFill.classList.toggle("idle", !!idle);
        secsEl.textContent = idle ? "—" : Math.ceil(ms / 1000) + "s";
    }

    function heartbeat() {
        if (dead || !state || blocked()) return;
        if (state.phase === "ask") {
            const now = nowMs();
            if (cheats.freeze) {
                if (frozenLeft == null) frozenLeft = Math.max(0, state.deadline - now);
                state.deadline = now + frozenLeft;
            }
            const left = Math.max(0, state.deadline - now);
            paintTimer(left, false);
            if (left <= 0) applyAction({ type: "timeout" });
        } else {
            paintTimer(state.phase === "reveal" ? 0 : state.timeLimit * 1000, true);
        }
        syncEngine();
    }

    /* ---------------- render ---------------- */
    function render() {
        if (dead) return;
        const freeze = blocked();
        if (freeze && !frozen) freezeTimers();
        else if (!freeze && frozen) thawTimers();

        ovHelp.hidden = !helpOpen;
        ovCheat.hidden = !cheatsOpen;
        ovPause.hidden = !paused || helpOpen || cheatsOpen;
        cheatBtn.classList.toggle("on", Object.values(cheats).some(Boolean));
        cheatBtn.title = "Cheat (C)";
        for (const b of cheatInputs) {
            const on = Boolean(cheats[b.dataset.cheat]);
            b.classList.toggle("on", on);
            b.setAttribute("aria-pressed", String(on));
            const em = b.querySelector("em");
            if (em) em.textContent = on ? "ON" : "OFF";
        }
        if (pauseBtn) {
            const iconName = paused ? "play" : "pause";
            ui.setButton("pause", { label: paused ? "Resume" : "Pause", icon: iconName });
            pauseBtn.setAttribute("title", paused ? "Resume (P)" : "Pause (P)");
        }
        hudBest.textContent = best > 0 ? "LV " + best : "—";

        if (!state) return;
        const ph = state.phase, it = state.deck[state.q] || null;
        hudLv.textContent = String(state.level);
        hudQ.textContent = ph === "ready" ? "–" : String(Math.min(state.q + 1, TOTAL));
        hudScore.textContent = String(state.correct);
        hudLives.textContent = String(state.lives);
        heartsEl.innerHTML = heartHtml(state.lives);
        correctEl.textContent = state.correct + "/" + TOTAL;

        noticeEl.textContent = ph === "ready"
            ? "Jawab " + TOTAL + " soal untuk menyelesaikan level ini."
            : "Level " + state.level + " · Soal " + (state.q + 1) + " dari " + TOTAL;
        catEl.textContent = it ? it.c : "Trivia";
        diffEl.textContent = it ? "●".repeat(it.d) + "○".repeat(3 - it.d) + " " + DIFF_NAME[it.d] : "";
        stEl.textContent =
            ph === "ready" ? "Siap memisahkan fakta dari mitos?" :
                ph === "over" ? "Pertandingan selesai." :
                    "\u201C" + (it ? it.q : "") + "\u201D";

        const canAns = ph === "ask" && !freeze;
        for (const { b, v } of ansBtns) {
            b.disabled = !canAns;
            b.classList.remove("good", "bad", "hint");
            if (ph === "reveal" && it) {
                if (it.a === v) b.classList.add("good");
                else if (state.picked === v) b.classList.add("bad");
            } else if (canAns && cheats.reveal && it && it.a === v) {
                b.classList.add("hint");
            }
        }
        fbEl.className = "tf-fb";
        if (ph === "ask") {
            fbEl.textContent = "Pilih BENAR atau SALAH sebelum waktu habis!";
        } else if (ph === "reveal" && it) {
            const truth = it.a ? "FAKTA (BENAR)" : "MITOS (SALAH)";
            if (state.picked === null) { fbEl.textContent = "Waktu habis! Jawabannya: " + truth + "."; fbEl.classList.add("bad"); }
            else if (state.lastGood) { fbEl.textContent = "Benar! +1 poin."; fbEl.classList.add("good"); }
            else { fbEl.textContent = "Salah. Jawabannya: " + truth + "."; fbEl.classList.add("bad"); }
            whyText.textContent = it.w;
        } else {
            fbEl.textContent = "";
        }
        whyEl.hidden = ph !== "reveal";
        nextBtn.hidden = !(ph === "reveal" && !freeze);
        skipBtn.disabled = !(ph === "ask" && !freeze);

        ovReady.hidden = ph !== "ready" || freeze;
        if (ph === "ready") readySub.textContent = READY_SUB;
        ovOver.hidden = ph !== "over" || freeze;
        if (ph === "over") {
            const win = state.winner === "win";
            ovTitle.textContent = win ? "Level " + state.level + " tuntas!" : "Permainan selesai";
            ovReason.textContent =
                state.reason === "lives" ? "Nyawamu habis sebelum menyelesaikan semua soal." :
                    "Kamu menyelesaikan semua " + TOTAL + " soal di level ini.";
            ovScore.textContent = "Benar " + state.correct + "/" + TOTAL + " · Nyawa tersisa " + state.lives;
            ovNote.hidden = !cheatUsed;
            startLabel.textContent = win
                ? (state.level < MAX_LEVEL ? "Lanjut ke Level " + (state.level + 1) : "Main lagi (level maks)")
                : "Coba lagi";
        }
        statusEl.textContent =
            ph === "ready" ? "Siap bermain" :
                ph === "ask" ? "Jawab sekarang!" :
                    ph === "reveal" ? (state.lastGood ? "Benar!" : "Meleset!") :
                        (state.winner === "win" ? "Level tuntas" : "Game over");
        if (freeze) statusEl.textContent = paused ? "Dijeda" : helpOpen ? "Bantuan" : "Cheat";
        else if (cheats.freeze && ph === "ask") statusEl.textContent += " · waktu beku";
    }

    /* ---------------- events ---------------- */
    function handleClick(event) {
        const t = event.target;
        if (!(t instanceof Element)) return;
        if (t.classList.contains("gui-ov")) {
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) toggleCheats(false);
            else if (paused) togglePause(false);
            return;
        }
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-cheats]")) { toggleCheats(); return; }
        if (t.closest("[data-cheat-close]")) { toggleCheats(false); return; }
        if (t.closest("[data-pause]")) { togglePause(); return; }
        if (t.closest("[data-resume]")) { togglePause(false); return; }
        if (t.closest("[data-restart]")) { submitAction({ type: "restart" }); return; }
        const sw = t.closest("[data-cheat]");
        if (sw) {
            const k = sw.dataset.cheat;
            if (k in cheats) {
                cheats[k] = !cheats[k];
                if (cheats[k]) cheatUsed = true;
                if (k === "freeze") frozenLeft = null;
                if (k === "auto") engineKey = "";
                render();
                if (!blocked()) syncEngine();
            }
            return;
        }
        const btn = t.closest("[data-act]");
        if (!btn) return;
        const a = btn.dataset.act;
        if (a === "start") submitAction({ type: "start" });
        else if (a === "ans") submitAction({ type: "answer", value: btn.dataset.v === "true" });
        else if (a === "next") submitAction({ type: "next" });
        else if (a === "skip") submitAction({ type: "skip" });
    }

    function onKey(e) {
        if (dead || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.key === "Escape") {
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) toggleCheats(false);
            else if (paused) togglePause(false);
            e.preventDefault();
            return;
        }
        const tag = (e.target && e.target.tagName) || "";
        if (/INPUT|TEXTAREA|SELECT/.test(tag)) return;
        const code = e.code || "", k = e.key.toLowerCase();
        if (code === "KeyH" || k === "?") { toggleHelp(); e.preventDefault(); return; }
        if (code === "KeyC" && !helpOpen) { toggleCheats(); e.preventDefault(); return; }
        if (code === "KeyP" && !helpOpen && !cheatsOpen) { togglePause(); e.preventDefault(); return; }
        if (blocked() || !state) return;
        if (k === "t" || e.key === "ArrowLeft") {
            if (state.phase === "ask") { e.preventDefault(); submitAction({ type: "answer", value: true }); }
            return;
        }
        if (k === "f" || e.key === "ArrowRight") {
            if (state.phase === "ask") { e.preventDefault(); submitAction({ type: "answer", value: false }); }
            return;
        }
        if (k === "r") { submitAction({ type: "restart" }); return; }
        if (e.key === " " || e.key === "Enter") {
            if (e.target instanceof Element && e.target.closest("button")) return;
            e.preventDefault();
            if (state.phase === "ready" || state.phase === "over") submitAction({ type: "start" });
            else if (state.phase === "reveal") submitAction({ type: "next" });
        }
    }

    root.addEventListener("click", handleClick);
    document.addEventListener("keydown", onKey);

    state = readyState();
    render();
    const beat = setInterval(heartbeat, 150);

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"true-or-false"));
            dead = true;
            clearInterval(beat);
            for (const rec of timers.values()) clearTimeout(rec.id);
            timers.clear();
            deferred = [];
            root.removeEventListener("click", handleClick);
            document.removeEventListener("keydown", onKey);
            root.replaceChildren();
        },
    };
}

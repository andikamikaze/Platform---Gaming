/* ==== GAME: wordle.js ==== */

import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* =============================================================
   WORDLE Ã¢â‚¬â€ gameplay-only (shell from game-ui.css)
   ============================================================= */
.game-app.wl{--wl-bg:#fafaf9;--wl-panel:#ffffff;--wl-ink:#1c1917;--wl-mut:#78716c;--wl-line:#e7e5e4;--wl-key:#f5f5f4;--wl-ok:#16a34a;--wl-near:#d97706;--wl-no:#a8a29e;--wl-bad:#dc2626}
:root[data-theme="dark"] .game-app.wl{--wl-bg:#1c1917;--wl-panel:#292524;--wl-ink:#fafaf9;--wl-mut:#a8a29e;--wl-line:#44403c;--wl-key:#44403c;--wl-no:#57534e}
@media (prefers-color-scheme: dark){:root:not([data-theme="light"]) .game-app.wl{--wl-bg:#1c1917;--wl-panel:#292524;--wl-ink:#fafaf9;--wl-mut:#a8a29e;--wl-line:#44403c;--wl-key:#44403c;--wl-no:#57534e}}
.game-app.wl .wl-status-dot{width:8px;height:8px;border-radius:50%;background:var(--wl-ok);display:inline-block}
.game-app.wl[data-thinking="1"] .wl-status-dot{animation:wl-pulse 1s ease-in-out infinite}
@keyframes wl-pulse{50%{opacity:.25}}
.game-app.wl .wl-board{position:relative;display:flex;flex-direction:column;width:100%;min-height:0;padding:12px;border:1px solid var(--wl-line);background:var(--wl-bg);border-radius:14px;overflow:hidden}
.game-app.wl .wl-play{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;flex:1 1 auto;min-height:0;overflow:auto;padding:46px 2px 2px;justify-content:flex-start}
.game-app.wl .wl-main{display:grid;gap:12px;justify-items:center;align-items:start;flex:0 0 auto;width:100%;max-width:560px}
.game-app.wl .wl-left{display:flex;flex-direction:column;align-items:center;width:min(100%,360px);min-width:0;gap:8px}
.game-app.wl .wl-grid{display:grid;gap:8px;width:100%}
.game-app.wl .wl-row{display:grid;grid-template-columns:repeat(5,1fr);gap:8px}
.game-app.wl .wl-tile{aspect-ratio:1;display:grid;place-items:center;border:1px solid var(--wl-line);border-radius:8px;background:var(--wl-panel);font-weight:800;font-size:clamp(18px,4.5vw,25px);text-transform:uppercase;transition:background .15s,border-color .15s,color .15s;color:var(--wl-ink)}
.game-app.wl .wl-tile.fill{border-color:var(--wl-mut)}
.game-app.wl .wl-tile.ok{background:var(--wl-ok);border-color:var(--wl-ok);color:#fff}
.game-app.wl .wl-tile.near{background:var(--wl-near);border-color:var(--wl-near);color:#fff}
.game-app.wl .wl-tile.no{background:var(--wl-no);border-color:var(--wl-no);color:#fff}
.game-app.wl .wl-msg{min-height:20px;margin:8px auto 0;font-size:12.5px;font-weight:600;color:var(--wl-near);text-align:center;max-width:360px}
.game-app.wl .wl-side{display:grid;gap:8px}
.game-app.wl .wl-mini,.game-app.wl .wl-hintcard,.game-app.wl .wl-leg{border:1px solid var(--wl-line);background:var(--wl-panel);border-radius:12px;padding:12px}
.game-app.wl .wl-card-t{display:flex;justify-content:space-between;align-items:center;font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--wl-mut);margin:0 0 8px}
.game-app.wl .wl-tag{border:1px solid var(--wl-line);border-radius:999px;padding:2px 8px;font-size:10px}
.game-app.wl .wl-mini-grid{display:grid;gap:4px}
.game-app.wl .wl-mrow{display:flex;gap:4px}
.game-app.wl .wl-mt{width:24px;height:24px;display:grid;place-items:center;border-radius:6px;font-size:12px;font-weight:800;text-transform:uppercase;border:1px solid var(--wl-line);color:var(--wl-ink)}
.game-app.wl .wl-mt.ok{background:var(--wl-ok);border-color:var(--wl-ok);color:#fff}
.game-app.wl .wl-mt.near{background:var(--wl-near);border-color:var(--wl-near);color:#fff}
.game-app.wl .wl-mt.no{background:var(--wl-no);border-color:var(--wl-no);color:#fff}
.game-app.wl .wl-mempty{font-size:12px;color:var(--wl-mut)}
.game-app.wl .wl-hint{margin:0;font-size:13px;line-height:1.5;color:var(--wl-ink)}
.game-app.wl .wl-pattern{display:flex;gap:8px;margin-top:8px}
.game-app.wl .wl-pc{width:26px;height:26px;border:1px dashed var(--wl-mut);border-radius:8px;display:grid;place-items:center;font-weight:800;font-size:13px;text-transform:uppercase;color:var(--wl-mut)}
.game-app.wl .wl-pc.on{border-style:solid;border-color:var(--wl-ok);color:var(--wl-ok)}
.game-app.wl .wl-leg .wl-card-t{margin-bottom:4px}
.game-app.wl .wl-legrow{display:flex;align-items:center;gap:8px;font-size:12px;color:var(--wl-mut);margin:4px 0}
.game-app.wl .wl-dot{width:12px;height:12px;border-radius:4px;display:inline-block}
.game-app.wl .wl-dot.ok{background:var(--wl-ok)}
.game-app.wl .wl-dot.near{background:var(--wl-near)}
.game-app.wl .wl-dot.no{background:var(--wl-no)}
.game-app.wl .wl-kb{display:grid;gap:8px;width:min(100%,520px);flex:0 0 auto}
.game-app.wl .wl-krow{display:flex;justify-content:center;gap:8px}
.game-app.wl .wl-key{flex:1;max-width:46px;height:48px;border:1px solid var(--wl-line);border-radius:8px;background:var(--wl-key);color:var(--wl-ink);font-weight:700;font-size:13px;text-transform:uppercase;cursor:pointer;touch-action:manipulation;user-select:none;transition:background .12s,transform .05s}
.game-app.wl .wl-key:hover:not(:disabled){background:var(--wl-line)}
.game-app.wl .wl-key:active:not(:disabled){transform:scale(.94)}
.game-app.wl .wl-key:disabled{opacity:.5;cursor:default}
.game-app.wl .wl-key.wide{flex:1.7;max-width:74px;font-size:10.5px}
.game-app.wl .wl-key.ok{background:var(--wl-ok);border-color:var(--wl-ok);color:#fff}
.game-app.wl .wl-key.near{background:var(--wl-near);border-color:var(--wl-near);color:#fff}
.game-app.wl .wl-key.no{background:var(--wl-no);border-color:var(--wl-no);color:#fff;opacity:.75}
@media(pointer:coarse){.game-app.wl .wl-key{height:52px;font-size:14px}.game-app.wl .wl-key.wide{font-size:11px}}
.game-app.wl .wl-exrow{display:flex;gap:8px;margin:12px 0 4px}
.game-app.wl .wl-ex{width:34px;height:34px;display:grid;place-items:center;border-radius:8px;font-weight:800;border:1px solid var(--wl-line);text-transform:uppercase;color:var(--wl-ink)}
.game-app.wl .wl-ex.ok{background:var(--wl-ok);border-color:var(--wl-ok);color:#fff}
.game-app.wl .wl-ex.near{background:var(--wl-near);border-color:var(--wl-near);color:#fff}
.game-app.wl .wl-ex.no{background:var(--wl-no);border-color:var(--wl-no);color:#fff}
.game-app.wl .wl-warn{font-size:12px;color:var(--wl-near);margin:8px 0 12px}
.game-app.wl .wl-peek{font-size:22px;font-weight:800;letter-spacing:.35em;text-transform:uppercase;text-align:center;margin:8px 0;color:var(--wl-ok)}
.game-app.wl .wl-res-title.win{color:var(--wl-ok)}
.game-app.wl .wl-res-title.lose{color:var(--wl-bad)}
.game-app.wl .wl-shake{animation:wl-shake .32s ease}
@keyframes wl-shake{25%{transform:translateX(-6px)}75%{transform:translateX(6px)}}
.game-app.wl .wl-pop{animation:wl-pop .16s ease}
@keyframes wl-pop{from{transform:scale(.85)}}
@media (prefers-reduced-motion:reduce){.game-app.wl *{animation:none!important;transition:none!important}}


`;


/* =============================================================
WORDLE RACE - tebak kata 5 huruf, adu cepat vs bot / pemain lain.
Kompatibel template baru: export META + mount(root, context).
Setelah mengubah file ini, jalankan: node tools/build-games-manifest.mjs
============================================================= */

export const META = {
    id: "wordle", // harus sama dengan nama file: wordle.js
    name: "Wordle",
    category: "words",
    catLabel: "Kata",
    desc: "Tebak kata 5 huruf dalam 6 kesempatan. Hijau = tepat, kuning = ada di posisi lain, abu = tidak ada.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="6" width="10" height="10" rx="2.5" fill="#16a34a" stroke="none"/><rect x="19" y="6" width="10" height="10" rx="2.5" fill="#d97706" stroke="none"/><rect x="32" y="6" width="10" height="10" rx="2.5" fill="#a8a29e" stroke="none"/><rect x="6" y="19" width="10" height="10" rx="2.5"/><rect x="19" y="19" width="10" height="10" rx="2.5" fill="#16a34a" stroke="none"/><rect x="32" y="19" width="10" height="10" rx="2.5"/><rect x="6" y="32" width="10" height="10" rx="2.5"/><rect x="19" y="32" width="10" height="10" rx="2.5"/><rect x="32" y="32" width="10" height="10" rx="2.5" fill="#d97706" stroke="none"/></svg>',
    bg: ["#d1fae5", "#6ee7b7"],
    bestKey: "wordleBest",
};

/* ---------- kamus: semua tebakan valid harus ada di sini ---------- */
const WORDS = `about above actor adopt after again agent agree alarm album
alert alike alive allow alone along angel anger angle ankle apple apply arena
argue arise array aside asset audio avoid awake award aware badge baker basic
basin batch beach beard beast begin being belly below bench berry birth black
blade blame blank blast blend bless blind block blood board boost booth bound
brain brake brand brass brave bread break breed brick bride brief bring brisk
broad brown brush build bunch burst cabin cable candy cargo carry catch cause
chain chair chalk charm chart chase cheap check cheek cheer chess chest chief
child chill choir chord civic civil claim clash clean clear clerk click cliff
climb cloak clock close cloth cloud coach coast color comet coral couch count
court cover crack craft crane crash cream creek crest crime crisp cross crowd
crown crush curve cycle daily dairy dance diary dirty drift drive eager eagle
earth eight enjoy equal error event every fancy feast fence field first flame
flash fleet floor fluid focus force forge fresh fruit funny ghost giant glass
globe grace grade grain grand grape grass great green greet group guard guess
guide happy heart heavy honey horse hotel house human humor index inner input
joint juice kneel label large laser later laugh layer learn lemon light limit
local lucky lunch magic major mango maple march match medal metal meter might
minor model money month moral motor mount mouse mouth music night noble north
novel nurse ocean offer often olive onion orbit order otter ounce outer paint
panda party peach pearl piano pizza place plain plant plate plaza point polar
pound power press price pride prime prize proud prove queen quick quiet radar
radio raise ranch range rapid reach ready refer relax reply rider right rival
river roast robot rocky`
    .split(/\s+/)
    .filter((w) => /^[a-z]{5}$/.test(w));


const CAMPAIGN_KEY = "wordleCampaign_v1";
const CAMPAIGN_SCHEMA = 1;
const CAMPAIGN_TOTAL = 100;

const LEVELS = [
  { answer: "apple", clue: "Buah renyah, sering merah atau hijau", tries: 6 },
  { answer: "house", clue: "Tempat orang tinggal", tries: 6 },
  { answer: "happy", clue: "Perasaan senang dan gembira", tries: 6 },
  { answer: "music", clue: "Nada dan lagu yang enak didengar", tries: 6 },
  { answer: "light", clue: "Lawan dari gelap; menerangi ruangan", tries: 6 },
  { answer: "bread", clue: "Makanan dari tepung yang dipanggang", tries: 6 },
  { answer: "green", clue: "Warna rumput dan daun", tries: 6 },
  { answer: "river", clue: "Aliran air besar menuju laut", tries: 6 },
  { answer: "dance", clue: "Gerakan tubuh mengikuti irama", tries: 6 },
  { answer: "laugh", clue: "Suara saat sesuatu terasa lucu", tries: 6 },
  { answer: "chair", clue: "Perabot untuk duduk", tries: 6 },
  { answer: "clock", clue: "Alat penunjuk waktu di dinding", tries: 6 },
  { answer: "cloud", clue: "Gumpalan putih di langit", tries: 6 },
  { answer: "heart", clue: "Organ yang memompa darah", tries: 6 },
  { answer: "money", clue: "Alat tukar untuk membeli barang", tries: 6 },
  { answer: "night", clue: "Waktu setelah matahari terbenam", tries: 6 },
  { answer: "ocean", clue: "Lautan yang sangat luas", tries: 6 },
  { answer: "pizza", clue: "Makanan bundar dengan topping keju", tries: 6 },
  { answer: "queen", clue: "Ratu; pasangan raja", tries: 6 },
  { answer: "beach", clue: "Tepi laut berpasir", tries: 6 },
  { answer: "fruit", clue: "Makanan manis dari tanaman", tries: 6 },
  { answer: "grape", clue: "Buah kecil yang tumbuh bergerombol", tries: 6 },
  { answer: "lemon", clue: "Buah kuning yang rasanya asam", tries: 6 },
  { answer: "mango", clue: "Buah tropis manis berwarna kuning", tries: 6 },
  { answer: "peach", clue: "Buah lembut berkulit berbulu halus", tries: 6 },
  { answer: "honey", clue: "Cairan manis dari lebah", tries: 6 },
  { answer: "horse", clue: "Hewan tunggangan berkaki empat", tries: 6 },
  { answer: "mouse", clue: "Hewan pengerat kecil", tries: 6 },
  { answer: "panda", clue: "Beruang hitam putih pemakan bambu", tries: 6 },
  { answer: "eagle", clue: "Burung pemangsa yang terbang tinggi", tries: 6 },
  { answer: "piano", clue: "Alat musik dengan tuts hitam putih", tries: 6 },
  { answer: "hotel", clue: "Tempat menginap saat bepergian", tries: 6 },
  { answer: "plant", clue: "Makhluk hidup hijau yang tumbuh di tanah", tries: 6 },
  { answer: "plate", clue: "Piring untuk menyajikan makanan", tries: 6 },
  { answer: "crown", clue: "Hiasan kepala seorang raja atau ratu", tries: 6 },
  { answer: "flame", clue: "Nyala api", tries: 6 },
  { answer: "glass", clue: "Bahan bening; juga gelas minum", tries: 6 },
  { answer: "brick", clue: "Batu bata untuk membangun dinding", tries: 6 },
  { answer: "cabin", clue: "Rumah kecil dari kayu", tries: 6 },
  { answer: "bench", clue: "Bangku panjang di taman", tries: 6 },
  { answer: "begin", clue: "Mulai melakukan sesuatu", tries: 6 },
  { answer: "bring", clue: "Membawa sesuatu ke suatu tempat", tries: 6 },
  { answer: "build", clue: "Membangun atau membuat struktur", tries: 6 },
  { answer: "carry", clue: "Membawa dengan tangan atau punggung", tries: 6 },
  { answer: "catch", clue: "Menangkap sesuatu yang bergerak", tries: 6 },
  { answer: "clean", clue: "Bersih; tidak kotor", tries: 6 },
  { answer: "climb", clue: "Naik ke atas dengan tangan dan kaki", tries: 6 },
  { answer: "count", clue: "Menghitung jumlah", tries: 6 },
  { answer: "drive", clue: "Mengemudi kendaraan", tries: 6 },
  { answer: "enjoy", clue: "Menikmati sesuatu dengan senang", tries: 6 },
  { answer: "brave", clue: "Berani menghadapi bahaya", tries: 6 },
  { answer: "diary", clue: "Buku harian untuk menulis cerita pribadi", tries: 6 },
  { answer: "earth", clue: "Planet tempat kita hidup", tries: 6 },
  { answer: "field", clue: "Lahan terbuka luas, sering untuk bertani", tries: 6 },
  { answer: "fresh", clue: "Segar; baru", tries: 6 },
  { answer: "giant", clue: "Sangat besar; raksasa", tries: 6 },
  { answer: "grand", clue: "Megah dan besar", tries: 6 },
  { answer: "guard", clue: "Penjaga; melindungi", tries: 6 },
  { answer: "magic", clue: "Sihir; keajaiban", tries: 6 },
  { answer: "noble", clue: "Mulia; bangsawan", tries: 6 },
  { answer: "angel", clue: "Makhluk surgawi bersayap", tries: 6 },
  { answer: "beast", clue: "Hewan buas; makhluk besar", tries: 6 },
  { answer: "brain", clue: "Organ berpikir di kepala", tries: 6 },
  { answer: "chess", clue: "Permainan papan strategi hitam putih", tries: 6 },
  { answer: "coast", clue: "Garis pantai", tries: 6 },
  { answer: "crane", clue: "Burung berleher panjang; juga alat angkat", tries: 6 },
  { answer: "drift", clue: "Hanyut terbawa arus", tries: 6 },
  { answer: "crash", clue: "Tabrakan keras yang tiba-tiba", tries: 6 },
  { answer: "ghost", clue: "Hantu; roh", tries: 6 },
  { answer: "globe", clue: "Bola dunia", tries: 6 },
  { answer: "orbit", clue: "Jalur melingkar benda langit", tries: 6 },
  { answer: "polar", clue: "Berkaitan dengan kutub", tries: 6 },
  { answer: "pride", clue: "Rasa bangga; kebanggaan", tries: 6 },
  { answer: "radar", clue: "Alat pendeteksi objek dengan gelombang", tries: 6 },
  { answer: "rival", clue: "Lawan; saingan", tries: 6 },
  { answer: "roast", clue: "Memanggang dengan panas", tries: 6 },
  { answer: "metal", clue: "Bahan keras seperti besi atau emas", tries: 6 },
  { answer: "blast", clue: "Ledakan kuat yang tiba-tiba", tries: 6 },
  { answer: "blade", clue: "Bilah tajam pada pisau atau pedang", tries: 6 },
  { answer: "claim", clue: "Klaim; menyatakan sesuatu sebagai milik", tries: 6 },
  { answer: "badge", clue: "Lencana atau tanda pengenal", tries: 6 },
  { answer: "clerk", clue: "Pegawai administrasi atau kasir", tries: 6 },
  { answer: "crisp", clue: "Renyah dan segar", tries: 6 },
  { answer: "cloth", clue: "Kain untuk pakaian atau lap", tries: 6 },
  { answer: "kneel", clue: "Berlutut", tries: 6 },
  { answer: "moral", clue: "Ajaran tentang benar dan salah", tries: 6 },
  { answer: "nurse", clue: "Perawat di rumah sakit", tries: 6 },
  { answer: "plaza", clue: "Alun-alun atau lapangan kota", tries: 6 },
  { answer: "pound", clue: "Satuan berat; juga memukul", tries: 6 },
  { answer: "proud", clue: "Merasa bangga", tries: 6 },
  { answer: "ankle", clue: "Pergelangan kaki", tries: 5 },
  { answer: "choir", clue: "Kelompok penyanyi paduan suara", tries: 5 },
  { answer: "chord", clue: "Gabungan nada dalam musik", tries: 5 },
  { answer: "cliff", clue: "Tebing curam di tepi laut", tries: 5 },
  { answer: "quick", clue: "Cepat; bergerak dengan laju tinggi", tries: 5 },
  { answer: "otter", clue: "Hewan air pemakan ikan yang lucu", tries: 5 },
  { answer: "onion", clue: "Bumbu dapur berlapis-lapis", tries: 5 },
  { answer: "charm", clue: "Daya tarik; pesona", tries: 5 },
  { answer: "eager", clue: "Sangat bersemangat; antusias", tries: 5 },
  { answer: "rocky", clue: "Medan berbatu; penuh batu karang", tries: 5 }
];

function loadCampaign() {
  try {
    const raw = JSON.parse(localStorage.getItem(CAMPAIGN_KEY));
    if (raw && raw.schemaVersion === CAMPAIGN_SCHEMA) {
      return {
        schemaVersion: CAMPAIGN_SCHEMA,
        unlocked: Math.max(1, Math.min(CAMPAIGN_TOTAL + 9999, raw.unlocked | 0)),
        bestLevel: Math.max(0, raw.bestLevel | 0),
      };
    }
  } catch (_) {}
  return { schemaVersion: CAMPAIGN_SCHEMA, unlocked: 1, bestLevel: 0 };
}

function saveCampaign(p) {
  try {
    localStorage.setItem(CAMPAIGN_KEY, JSON.stringify({
      schemaVersion: CAMPAIGN_SCHEMA,
      unlocked: Math.max(1, p.unlocked | 0),
      bestLevel: Math.max(0, p.bestLevel | 0),
    }));
  } catch (_) {}
}

function seededRand(seed) {
  let t = seed >>> 0;
  return function () {
    t += 0x6D2B79F5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function generateEndlessLevel(levelNum, prevAnswer) {
  const rand = seededRand(((levelNum * 0x9E3779B1) ^ 0xA5C34D29) >>> 0);
  const recent = new Set();
  if (prevAnswer) recent.add(prevAnswer);
  // Avoid repeating recent campaign tail and a small window of prior endless levels.
  const tailStart = Math.max(0, CAMPAIGN_TOTAL - 12);
  for (let i = tailStart; i < CAMPAIGN_TOTAL; i++) recent.add(LEVELS[i].answer);
  for (let n = Math.max(CAMPAIGN_TOTAL + 1, levelNum - 8); n < levelNum; n++) {
    const r2 = seededRand(((n * 0x9E3779B1) ^ 0xA5C34D29) >>> 0);
    for (let k = 0; k < 4; k++) recent.add(WORDS[Math.floor(r2() * WORDS.length)]);
  }
  let answer = WORDS[Math.floor(rand() * WORDS.length)];
  for (let attempt = 0; attempt < 200; attempt++) {
    const cand = WORDS[Math.floor(rand() * WORDS.length)];
    if (!recent.has(cand)) { answer = cand; break; }
  }
  const tries = levelNum >= 130 ? 5 : 6;
  return { id: levelNum, answer, clue: "Level endless - tebak kata acak dari kamus", tries, endless: true };
}

function getLevel(levelNum, prevAnswer) {
  if (levelNum <= CAMPAIGN_TOTAL) {
    const d = LEVELS[levelNum - 1];
    return { id: levelNum, answer: d.answer, clue: d.clue, tries: d.tries || BASE_TRIES, endless: false };
  }
  return generateEndlessLevel(levelNum, prevAnswer);
}


const LEN = 5;
const BASE_TRIES = 6;
const MAX_TRIES = 10; // batas atas setelah cheat tambah kesempatan

/* ---------- util murni (mudah diuji) ---------- */
/* Skor tebakan: "ok" hijau, "near" kuning, "no" abu.
   Dua lintasan agar huruf duplikat ditangani benar. */
function scoreGuess(g, answer) {
    const res = new Array(LEN).fill("no");
    const rest = {};
    for (let i = 0; i < LEN; i++) {
        if (g[i] === answer[i]) res[i] = "ok";
        else rest[answer[i]] = (rest[answer[i]] || 0) + 1;
    }
    for (let i = 0; i < LEN; i++) {
        if (res[i] !== "ok" && rest[g[i]] > 0) {
            res[i] = "near";
            rest[g[i]]--;
        }
    }
    return res;
}

/* Pilih kata acak yang berbeda dari ronde sebelumnya (fallback/endless legacy). */
function makeLevel(prevAnswer, rand) {
    const r = rand || Math.random;
    for (let attempt = 0; attempt < 80; attempt++) {
        const answer = WORDS[Math.floor(r() * WORDS.length)];
        if (answer !== prevAnswer) return { answer };
    }
    return { answer: WORDS[Math.floor(r() * WORDS.length)] };
}

function countVowels(w) {
    return (w.match(/[aeiou]/g) || []).length;
}

/* Petunjuk bertahap setelah tebakan salah: 2x = huruf awal + jumlah vokal,
   4x = tambahan huruf akhir. */
function hintText(answer, wrong) {
    const parts = [];
    if (wrong >= 2) {
        parts.push('Diawali huruf "' + answer[0].toUpperCase() + '"');
        parts.push(countVowels(answer) + " huruf vokal");
    }
    if (wrong >= 4) parts.push('Diakhiri huruf "' + answer[LEN - 1].toUpperCase() + '"');
    return parts.join(" - ");
}

/* =============================================================
   MOUNT - singleplayer Wordle.
   ============================================================= */
export function mount(root, context = {}) {
    ensureGameStyle(META.id, GAME_CSS);
    const { onExit = () => { } } = context;
    let state = null;

    /* state lokal */
    let cur = "";
    let lastLevel = -1;
    let resultClosed = -1;
    let peeked = false;
    let deadMarked = false;
    let showHelp = true, showCheats = false, paused = false;

    /* Timer virtual: help/cheat/pause/result membekukan bot + pesan, lalu
       semua due time digeser sepanjang masa jeda agar tidak ada loncatan. */
    let timers = [], timerTick = null, frozenAt = 0;
    const virtualNow = () => frozenAt || Date.now();
    const uiLocked = () => showHelp || showCheats || paused || !resultOv.hidden;
    const frozen = () => uiLocked();

    function ensureTimer() {
        if (timerTick || frozen() || !timers.length) return;
        const next = Math.min.apply(null, timers.map((t) => t.due));
        timerTick = setTimeout(() => {
            timerTick = null;
            if (frozen()) return;
            const now = Date.now();
            const due = timers.filter((t) => t.due <= now);
            timers = timers.filter((t) => t.due > now);
            due.forEach((t) => t.fn());
            ensureTimer();
        }, Math.max(0, next - Date.now()));
    }
    function later(fn, ms) {
        const t = { fn, due: virtualNow() + ms };
        timers.push(t);
        ensureTimer();
        return t;
    }
    function cancelLater(t) {
        if (!t) return;
        timers = timers.filter((x) => x !== t);
        if (!timers.length && timerTick) { clearTimeout(timerTick); timerTick = null; }
    }
    function clearTimers() {
        if (timerTick) { clearTimeout(timerTick); timerTick = null; }
        timers = [];
    }
    function freezeTimers() {
        if (frozenAt) return;
        frozenAt = Date.now();
        if (timerTick) { clearTimeout(timerTick); timerTick = null; }
    }
    function thawTimers() {
        if (!frozenAt) return;
        const shift = Date.now() - frozenAt;
        frozenAt = 0;
        timers.forEach((t) => { t.due += shift; });
        ensureTimer();
    }
    function syncFreeze() { if (frozen()) freezeTimers(); else thawTimers(); }

    let campaign = loadCampaign();
    function persistCampaign() { saveCampaign(campaign); }

    /* "How to play" selalu tampil lebih dulu setiap kali masuk game. */

    /* ---------- shell (UI kit bersama) ---------- */
    const ui = createGameShell(root, {
      prefix: "wl",
      category: context.category || META.category,
      hud: {
        keys: { score: "try" },
        hiddenChips: ["time"],
      },
      info: [
        { raw: '<span class="gui-chip wl-status"><i class="wl-status-dot"></i><b data-hud="status">Siap</b></span>' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          const play = mk("div", { class: "wl-play" }, board);
          const main = mk("div", { class: "wl-main" }, play);
          const left = mk("div", { class: "wl-left" }, main);
          mk("div", { class: "wl-grid", "data-grid": "" }, left);
          mk("div", { class: "wl-msg", "data-msg": "", role: "status", "aria-live": "polite" }, left);
          const hintCard = mk("div", { class: "wl-hintcard", "data-hintcard": "", hidden: "" }, left);
          mk("div", { class: "wl-card-t", text: "Petunjuk" }, hintCard);
          mk("p", { class: "wl-hint", "data-hinttext": "" }, hintCard);
          mk("div", { class: "wl-pattern", "data-hintpattern": "", hidden: "" }, hintCard);
          const kbd = mk("div", { class: "wl-kb", "data-kb": "" }, play);
          for (let i = 0; i < 3; i++) mk("div", { class: "wl-krow", "data-krow": String(i) }, kbd);
          return {};
        },
      },
      overlays: {
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Aturan", items: [
              "Tebak kata bahasa Inggris 5 huruf yang tersembunyi. Kamu punya 6 kesempatan.",
              "Hijau = huruf dan posisi benar. Kuning = huruf ada tapi posisinya salah. Abu = huruf tidak ada di kata.",
              "Setelah 2 tebakan salah, petunjuk tentang kata muncul otomatis (huruf awal dan jumlah vokal; huruf akhir setelah 4 salah).",
              "Tombol Cheat membuka bantuan ekstra. Level yang memakai cheat tidak menyimpan progres campaign.",
            ] },
            { title: "Contoh", paragraphs: [
              '<div class="wl-exrow"><span class="wl-ex ok">C</span><span class="wl-ex no">R</span><span class="wl-ex near">A</span><span class="wl-ex near">N</span><span class="wl-ex no">E</span></div>',
              "Contoh: jawaban CABIN, tebakan CRANE. C hijau (tepat), A dan N kuning (ada tapi pindah posisi), R dan E abu (tidak ada).",
            ] },
            { title: "Kontrol", paragraphs: [
              'Ketik huruf di keyboard fisik atau tap keyboard virtual. <span class="gui-kbd">Enter</span> = kirim, <span class="gui-kbd">Backspace</span> = hapus. Tombol ? atau <span class="gui-kbd">H</span> membuka panduan ini.',
            ] },
          ],
          note: "Tekan H untuk membuka panduan",
          primary: "Got it", primaryAction: "help-close",
        },
        cheats: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "cheats-close",
          paragraphs: [
            '<p class="wl-warn">Memakai cheat membuat level ini tidak menyimpan progres campaign.</p>',
            '<div class="wl-peek" data-peek hidden></div>',
            '<div class="wl-pattern" data-cheatpattern></div>',
          ],
          toggles: [
            { key: "cheat", value: "peek", label: "Intip jawaban" },
            { key: "cheat", value: "dead", label: "Tandai huruf yang tidak ada" },
          ],
          cardActions: [
            { key: "cheat", value: "reveal", label: "Bocorkan 1 huruf pada posisinya" },
            { key: "cheat", value: "fill", label: "Isi jawaban ke baris aktif" },
            { key: "cheat", value: "tries", label: "Tambah 2 kesempatan" },
          ],
        },
        pause: {
          title: "Paused",
          primary: "Resume", primaryAction: "resume",
        },
        result: {
          title: '<span class="wl-res-title" data-res-title>Hasil</span>',
          body: '<p data-res-sub></p>',
          primary: "Level berikutnya", primaryAction: "restart",
          actions: [{ label: "Lihat papan", attrs: ' data-act="close-result"' }],
        },
      },
    });

    /* UI-kit alias: tombol standar & aksi cheat memakai atribut lama. */
    root.querySelectorAll("[data-ui-action]").forEach((b) => {
      const a = b.dataset.uiAction;
      if (a === "cheats") b.dataset.cheatbtn = "";
      else if (a === "pause") b.dataset.pausebtn = "";
      else if (a === "help-close") b.dataset.act = "close-help";
      else if (a === "cheats-close") b.dataset.act = "close-cheats";
      else if (a === "resume") b.dataset.act = "resume";
    });

    const $ = (s, r) => (r || root).querySelector(s);
    const scopeEl = ui.app;
    const statusEl = $('[data-hud="status"]');
    const gridEl = $("[data-grid]");
    const msgEl = $("[data-msg]");
    const hudLevel = $('[data-hud="level"]');
    const hudTry = $('[data-hud="try"]');
    const hintCard = $("[data-hintcard]");
    const hintTextEl = $("[data-hinttext]");
    const hintPattern = $("[data-hintpattern]");
    const cheatPattern = $("[data-cheatpattern]");
    const peekEl = $("[data-peek]");
    const helpOv = $('[data-ov="help"]');
    const cheatOv = $('[data-ov="cheats"]');
    const pauseOv = $('[data-ov="pause"]');
    const resultOv = $('[data-ov="result"]');
    const resTitle = $("[data-res-title]");
    const resSub = $("[data-res-sub]");

    /* ---------- keyboard virtual (mobile + klik mouse) ---------- */
    const KEYS = [
        "qwertyuiop".split(""),
        "asdfghjkl".split(""),
        ["enter"].concat("zxcvbnm".split("")).concat(["back"]),
    ];
    const keyEls = {};
    let tileEls = [];

    function buildKb() {
        KEYS.forEach((row, i) => {
            const rowEl = $('[data-krow="' + i + '"]');
            rowEl.innerHTML = "";
            row.forEach((k) => {
                const b = document.createElement("button");
                b.type = "button";
                b.className = "wl-key" + (k === "enter" || k === "back" ? " wide" : "");
                b.dataset.key = k;
                b.textContent = k === "enter" ? "ENTER" : k === "back" ? "HAPUS" : k.toUpperCase();
                b.setAttribute("aria-label", k === "back" ? "Hapus huruf" : k === "enter" ? "Kirim tebakan" : "Huruf " + k.toUpperCase());
                keyEls[k] = b;
                rowEl.appendChild(b);
            });
        });
    }

    function ensureBoard(n) {
        if (tileEls.length === n) return;
        gridEl.innerHTML = "";
        tileEls = [];
        for (let r = 0; r < n; r++) {
            const row = document.createElement("div");
            row.className = "wl-row";
            const tiles = [];
            for (let c = 0; c < LEN; c++) {
                const t = document.createElement("div");
                t.className = "wl-tile";
                row.appendChild(t);
                tiles.push(t);
            }
            gridEl.appendChild(row);
            tileEls.push(tiles);
        }
    }

    /* ---------- util UI ---------- */
    let msgTimer = null;
    function setMsg(text) {
        msgEl.textContent = text;
        cancelLater(msgTimer);
        msgTimer = text ? later(() => { msgEl.textContent = ""; }, 2600) : null;
    }

    function setStatus(text, thinking) {
        statusEl.textContent = text;
        scopeEl.dataset.thinking = thinking ? "1" : "0";
    }

    /* Overlay saling menekan; semua melewati render() + syncFreeze(). */
    function toggleHelp(on) {
        showHelp = typeof on === "boolean" ? on : !showHelp;
        if (showHelp) { showCheats = false; paused = false; }
        syncFreeze(); render();
    }
    function toggleCheats(on) {
        showCheats = typeof on === "boolean" ? on : !showCheats;
        if (showCheats) { showHelp = false; paused = false; }
        syncFreeze(); render();
    }
    function setPaused(on) {
        paused = typeof on === "boolean" ? on : !paused;
        if (paused) { showHelp = false; showCheats = false; }
        syncFreeze(); render();
    }
    function doRestart() {
        const prev = state;
        resultClosed = -1;
        showCheats = false;
        paused = false;
        cur = "";
        const nextLevel = !prev ? Math.max(1, campaign.unlocked) : (prev.status === "won" ? prev.level + 1 : prev.level);
        state = createRound(nextLevel, prev ? prev.answer : null);
        render();
    }

    function shake() {
        const row = tileEls[state.rows.length];
        if (!row) return;
        row.forEach((t) => {
            t.classList.remove("wl-shake");
            void t.offsetWidth;
            t.classList.add("wl-shake");
        });
    }

    function patternHtml(reveals, answer) {
        let h = "";
        for (let i = 0; i < LEN; i++) {
            const on = reveals.indexOf(i) >= 0;
            h += '<span class="wl-pc' + (on ? " on" : "") + '">' + (on ? answer[i].toUpperCase() : "-") + "</span>";
        }
        return h;
    }

    /* ---------- state & aksi (pola template) ---------- */
    function createRound(level, prevAnswer) {
        const lv = getLevel(level, prevAnswer);
        return {
            level,
            answer: lv.answer,
            clue: lv.clue || "",
            rows: [],
            tries: Math.max(1, Math.min(MAX_TRIES, lv.tries || BASE_TRIES)),
            reveals: [],
            cheated: false,
            status: "playing", // playing | won | lost
            endless: !!lv.endless,
        };
    }

    function render() {
        if (!state) return;
        const playing = state.status === "playing";
        const uiFrozen = uiLocked();
        const myRows = state.rows;
        const myTries = state.tries;

        if (state.level !== lastLevel) {
            lastLevel = state.level;
            cur = "";
            peeked = false;
            deadMarked = false;
            setMsg("Level " + state.level + ": tebak kata 5 huruf." + (state.clue ? " Petunjuk: " + state.clue : ""));
        }

        ensureBoard(myTries);
        for (let r = 0; r < myTries; r++) {
            const done = r < myRows.length;
            const word = done ? myRows[r].word : r === myRows.length ? cur : "";
            for (let c = 0; c < LEN; c++) {
                const t = tileEls[r][c];
                t.textContent = word[c] ? word[c].toUpperCase() : "";
                t.className = "wl-tile" + (word[c] ? " fill" : "") + (done ? " " + myRows[r].score[c] : "");
            }
        }

        const keyState = {};
        myRows.forEach((row) => {
            row.word.split("").forEach((ch, i) => {
                const s = row.score[i];
                const prev = keyState[ch];
                if (s === "ok" || (s === "near" && prev !== "ok") || (s === "no" && !prev)) keyState[ch] = s;
            });
        });
        Object.keys(keyEls).forEach((k) => {
            keyEls[k].disabled = Boolean(uiFrozen || !playing);
            if (k === "enter" || k === "back") return;
            let cls = "wl-key";
            const s = keyState[k];
            if (s) cls += " " + s;
            else if (deadMarked && state.answer.indexOf(k) < 0) cls += " no";
            keyEls[k].className = cls;
        });

        hudLevel.textContent = state.level;
        hudTry.textContent = (playing ? Math.min(myRows.length + 1, myTries) : myRows.length) + "/" + myTries;
        ui.setChip("best", campaign.bestLevel > 0 ? "Lv " + campaign.bestLevel : "-");
        ui.setButton("cheats", {
            active: state.cheated,
            label: state.cheated ? "Cheat aktif" : "Cheat",
        });
        ui.setButton("pause", {
            label: paused ? "Lanjut" : "Jeda",
            icon: paused ? "play" : "pause",
        });

        const wrong = myRows.length;
        const hasReveal = state.reveals.length > 0;
        const levelClue = state.clue || "";
        const progHint = playing && wrong >= 2 ? hintText(state.answer, wrong) : "";
        const showClue = Boolean(levelClue);
        hintCard.hidden = !showClue && !progHint && !hasReveal;
        hintTextEl.hidden = !showClue && !progHint;
        hintTextEl.textContent = [showClue ? "Level " + state.level + ": " + levelClue : "", progHint].filter(Boolean).join(" • ");
        hintPattern.hidden = !hasReveal;
        hintPattern.innerHTML = patternHtml(state.reveals, state.answer);
        cheatPattern.innerHTML = patternHtml(state.reveals, state.answer);
        peekEl.hidden = !peeked;
        peekEl.textContent = peeked ? state.answer.toUpperCase() : "";

        if (!playing) {
            setStatus(state.status === "won" ? "Menang" : "Kalah", false);
            if (state.status === "won" && !state.cheated) {
                const nextUnlock = Math.max(campaign.unlocked, state.level + 1);
                const nextBest = Math.max(campaign.bestLevel, state.level);
                if (nextUnlock !== campaign.unlocked || nextBest !== campaign.bestLevel) {
                    campaign = { ...campaign, unlocked: nextUnlock, bestLevel: nextBest };
                    persistCampaign();
                    ui.setChip("best", "Lv " + campaign.bestLevel);
                }
            }
            if (resultClosed !== state.level) {
                const ans = state.answer.toUpperCase();
                const resPrimary = resultOv.querySelector('[data-act="restart"]');
                if (state.status === "won") {
                    resTitle.textContent = state.level >= CAMPAIGN_TOTAL ? "Level 100 selesai!" : "Level selesai!";
                    resTitle.className = "wl-res-title win";
                    const nextMsg = state.level >= CAMPAIGN_TOTAL ? " Endless mode terbuka dari level 101+." : " Lanjut ke level " + (state.level + 1) + ".";
                    resSub.textContent = "Kata " + ans + " ditemukan dalam " + myRows.length + " tebakan." + (state.cheated ? " Level ini memakai cheat, jadi progres campaign tidak disimpan." : nextMsg);
                    if (resPrimary) resPrimary.textContent = "Level berikutnya";
                } else {
                    resTitle.textContent = "Belum berhasil";
                    resTitle.className = "wl-res-title lose";
                    resSub.textContent = "Kesempatan habis. Jawabannya: " + ans + ". Coba lagi level ini.";
                    if (resPrimary) resPrimary.textContent = "Coba lagi";
                }
            }
        } else {
            setStatus("Giliranmu", false);
        }

        renderOverlays();
    }

    /* Overlay saling menimpa: help > pause > cheats > result. Semua panel
       membekukan bot & timer, dan help selalu menang jika dibuka. */
    function renderOverlays() {
        const resultVisible = Boolean(state && state.status !== "playing" && resultClosed !== state.level);
        resultOv.hidden = !resultVisible || showHelp || showCheats || paused;
        helpOv.hidden = !showHelp;
        pauseOv.hidden = !paused || showHelp || showCheats;
        cheatOv.hidden = !showCheats || showHelp || paused;
        syncFreeze();
    }



    /* ---------- input ---------- */
    function press(k) {
        if (!state || state.status !== "playing" || uiLocked()) return;
        if (k === "enter") {
            if (state.rows.length >= state.tries) { setMsg("Kesempatanmu sudah habis."); return; }
            if (cur.length < LEN) { setMsg("Kurang " + (LEN - cur.length) + " huruf lagi."); shake(); return; }
            if (WORDS.indexOf(cur) < 0) { setMsg("Kata tidak ada di kamus."); shake(); return; }
            const w = cur;
            cur = "";
            setMsg("");
            state.rows.push({ word: w, score: scoreGuess(w, state.answer) });
            if (w === state.answer) state.status = "won";
            else if (state.rows.length >= state.tries) state.status = "lost";
            render();
            return;
        }
        if (k === "back") {
            cur = cur.slice(0, -1);
            render();
            return;
        }
        if (/^[a-z]$/.test(k) && cur.length < LEN) {
            cur += k;
            render();
            const row = tileEls[state.rows.length];
            const t = row && row[cur.length - 1];
            if (t) {
                t.classList.remove("wl-pop");
                void t.offsetWidth;
                t.classList.add("wl-pop");
            }
        }
    }

    function doCheat(kind) {
        if (!state) return;
        const playing = state.status === "playing";
        if (kind === "peek") {
            peeked = !peeked;
            if (peeked && playing) state.cheated = true;
            render();
            return;
        }
        if (!playing) { setMsg("Cheat hanya aktif selama level berjalan."); return; }
        state.cheated = true;
        if (kind === "dead") {
            deadMarked = true;
            render();
            setMsg("Huruf yang tidak ada ditandai di keyboard.");
            return;
        }
        if (kind === "fill") {
            if (state.rows.length >= state.tries) { setMsg("Kesempatan sudah habis."); return; }
            cur = state.answer;
            render();
            setMsg("Jawaban diisi ke baris aktif - tekan ENTER.");
            return;
        }
        if (kind === "reveal") {
            const left = [];
            for (let i = 0; i < LEN; i++) if (state.reveals.indexOf(i) < 0) left.push(i);
            if (left.length) {
                state.reveals.push(left[Math.floor(Math.random() * left.length)]);
            }
            render();
            return;
        }
        if (kind === "tries") {
            state.tries = Math.min(MAX_TRIES, state.tries + 2);
            render();
        }
    }

    /* ---------- event: mouse / touch (delegasi klik) ---------- */
    function handleClick(event) {
        const t = event.target;
        if (!t || !t.closest) return;
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-help]") || t.closest("[data-act='help']")) { toggleHelp(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-cheats]") || t.closest("[data-act='cheats']")) { toggleCheats(); return; }
        if (t.closest("[data-pause]")) { setPaused(); return; }
        if (t.closest("[data-restart]")) { doRestart(); return; }
        const key = t.closest("[data-key]");
        if (key) { press(key.dataset.key); return; }
        const cheat = t.closest("[data-cheat]");
        if (cheat) { doCheat(cheat.dataset.cheat); return; }
        const act = t.closest("[data-act]");
        if (act) {
            const a = act.dataset.act;
            if (a === "close-help") toggleHelp(false);
            else if (a === "close-cheats") toggleCheats(false);
            else if (a === "resume") setPaused(false);
            else if (a === "close-result") { resultClosed = state ? state.level : -1; render(); }
            else if (a === "restart") doRestart();
            return;
        }
        if (t === helpOv) { toggleHelp(false); return; } // klik area luar kartu
        if (t === cheatOv) { toggleCheats(false); return; }
        if (t === pauseOv) { setPaused(false); return; }
    }

    /* ---------- event: keyboard fisik (desktop) ---------- */
    function onKey(e) {
        if (!root.isConnected) return;
        const tgt = e.target;
        if (tgt && tgt.closest && tgt.closest("input, textarea, select, [contenteditable]")) return;
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        if ((e.key === "Enter" || e.key === " ") && tgt && tgt.closest && tgt.closest("button")) return;
        const k = e.key, c = e.code;
        /* Huruf adalah input tebakan; Shift mengubah H/C/P/R jadi pintasan HUD. */
        const typing = Boolean(state && state.status === "playing" && !uiLocked());
        const shortcut = () => e.shiftKey || !typing;

        /* prioritas: help → cheats → pause/Escape → restart → aksi game */
        if (c === "KeyH" && shortcut()) { toggleHelp(); e.preventDefault(); return; }
        if (k === "?") { toggleHelp(); e.preventDefault(); return; }
        if (c === "KeyC" && shortcut()) { toggleCheats(); e.preventDefault(); return; }
        if (c === "KeyP" || k === "Escape") {
            if (showHelp) toggleHelp(false);
            else if (showCheats) toggleCheats(false);
            else if (paused) setPaused(false);
            else if (c === "KeyP") setPaused(true);
            else if (!resultOv.hidden) { resultClosed = state ? state.level : -1; render(); }
            e.preventDefault(); return;
        }
        if (c === "KeyR" && shortcut()) { doRestart(); e.preventDefault(); return; }
        if (uiLocked()) {
            if (k === "Enter") {
                if (showHelp) toggleHelp(false);
                else if (showCheats) toggleCheats(false);
                else if (paused) setPaused(false);
                else if (!resultOv.hidden) doRestart();
                e.preventDefault();
            }
            return;
        }
        if (!state) return;
        if (k === "Enter") { e.preventDefault(); press("enter"); }
        else if (k === "Backspace") { e.preventDefault(); press("back"); }
        else if (/^[a-zA-Z]$/.test(k)) press(k.toLowerCase());
    }

    /* ---------- init ---------- */
    buildKb();
    root.addEventListener("click", handleClick);
    document.addEventListener("keydown", onKey);

    state = createRound(Math.max(1, campaign.unlocked), null);
    render(); // showHelp true -> modal How to play muncul terlebih dahulu

    return {
        destroy() {
            removeGameStyle(META.id);
            root.removeEventListener("click", handleClick);
            document.removeEventListener("keydown", onKey);
            clearTimers();
            msgTimer = null;
            root.replaceChildren();
        },
    };
}
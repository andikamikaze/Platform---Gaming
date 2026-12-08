/*
  ==== GAME: number-learning.js ====
  Number Learning - latihan 12 soal singleplayer (hitung benda, kata angka,
  tulis angka, hitung uang Rupiah, dll).

  Cara pakai:
  1. Simpan file ini sebagai Gaming/number-learning.js (id META = nama file).
  2. Jalankan: node tools/build-games-manifest.mjs
*/

import { iconSVG } from "../JS/icons.js";
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- number-learning (.nlx-) ---- */
.game-app.nlx > .game-panel[data-board]{position:relative;overflow:auto}
.game-app.nlx > .game-panel[data-board]:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px)}
.game-app.nlx > .game-panel[data-board] .gui-board-top{z-index:3}
.game-app.nlx > .game-panel[data-board] .gui-ov{z-index:4}
.nlx .nl-shell{width:100%;max-width:760px;margin:0 auto;padding:56px 12px 12px}
.nlx .nl-qcard{display:flex;flex-direction:column;gap:14px;background:var(--gui-surface,#fff);border:1px solid var(--gui-border,#e5e7eb);border-radius:16px;padding:18px;box-shadow:0 1px 2px rgba(0,0,0,.04)}
.nlx .nl-progress{height:8px;background:var(--gui-border,#e5e7eb);border-radius:999px;overflow:hidden}
.nlx .nl-progress i{display:block;height:100%;width:0;background:linear-gradient(90deg,#8b5cf6,#a78bfa);border-radius:999px;transition:width .25s ease}
.nlx .nl-prompt{font-size:1.15rem;font-weight:700;color:var(--gui-text,#111827);text-align:center;line-height:1.35}
.nlx .nl-display{min-height:120px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:8px 0}
.nlx .nl-dots{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;max-width:420px}
.nlx .nl-dots svg{width:44px;height:44px;flex:0 0 44px}
.nlx .nl-dots.sm svg{width:34px;height:34px;flex:0 0 34px}
.nlx .nl-word{font-size:clamp(1.8rem,4vw,2.6rem);font-weight:800;color:#6d28d9;text-align:center}
.nlx .nl-num{font-size:clamp(2.4rem,6vw,3.6rem);font-weight:800;color:#111827;line-height:1}
.nlx .nl-seq{display:flex;gap:10px;align-items:center;justify-content:center;flex-wrap:wrap}
.nlx .nl-seq b{display:inline-flex;align-items:center;justify-content:center;min-width:56px;height:56px;padding:0 12px;border-radius:14px;background:#f5f3ff;color:#4c1d95;font-size:1.8rem;font-weight:800}
.nlx .nl-seq b.miss{background:#ede9fe;color:#7c3aed;border:2px dashed #a78bfa}
.nlx .nl-cmp{display:grid;grid-template-columns:1fr 1fr;gap:16px;width:100%;max-width:520px}
.nlx .nl-cmp > div{display:flex;flex-direction:column;align-items:center;gap:8px;padding:12px;border:1px solid var(--gui-border,#e5e7eb);border-radius:14px;background:var(--gui-surface-soft,#f9fafb)}
.nlx .nl-cmp label{font-size:.72rem;font-weight:800;letter-spacing:.08em;color:var(--gui-muted,#6b7280)}
.nlx .nl-eq{font-size:clamp(1.8rem,4vw,2.5rem);font-weight:800;color:#111827;text-align:center}
.nlx .nl-eqdots{display:flex;align-items:center;justify-content:center;gap:10px;flex-wrap:wrap}
.nlx .nl-eqdots > span{font-size:1.6rem;font-weight:800;color:var(--gui-muted,#6b7280)}
.nlx .nl-money{display:flex;flex-wrap:wrap;gap:10px;justify-content:center;align-items:center}
.nlx .nl-money svg{width:64px;height:64px}
.nlx .nl-buffer{min-width:120px;min-height:56px;padding:8px 18px;border:2px dashed #a78bfa;border-radius:14px;background:#faf5ff;font-size:2rem;font-weight:800;color:#4c1d95;text-align:center;letter-spacing:.04em}
.nlx .nl-buffer i{display:inline-block;width:2px;height:1.2em;background:#7c3aed;margin-left:2px;vertical-align:-0.15em;animation:nlx-blink 1s steps(1) infinite}
@keyframes nlx-blink{50%{opacity:0}}
.nlx .nl-opts{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}
.nlx .nl-opts.c2{grid-template-columns:repeat(2,minmax(0,1fr))}
.nlx .nl-opts.c3{grid-template-columns:repeat(3,minmax(0,1fr))}
.nlx .nl-opt{appearance:none;border:1px solid var(--gui-border,#d1d5db);background:var(--gui-surface,#fff);color:var(--gui-text,#111827);border-radius:14px;min-height:64px;padding:10px;font-size:1.5rem;font-weight:800;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:6px;transition:transform .08s,border-color .15s,background .15s,box-shadow .15s}
.nlx .nl-opt:hover:not(:disabled){border-color:#a78bfa;background:#faf5ff;transform:translateY(-1px)}
.nlx .nl-opt:active:not(:disabled){transform:translateY(0)}
.nlx .nl-opt:disabled{opacity:.65;cursor:default}
.nlx .nl-opt.txt{font-size:1.05rem}
.nlx .nl-opt.good{background:#ecfdf5;border-color:#34d399;color:#065f46}
.nlx .nl-opt.bad{background:#fef2f2;border-color:#f87171;color:#991b1b}
.nlx .nl-opt.hint{border-style:dashed;border-color:#8b5cf6;box-shadow:inset 0 0 0 2px rgba(139,92,246,.15)}
.nlx .nl-opt .nl-dots{gap:4px;max-width:none}
.nlx .nl-opt .nl-dots svg{width:24px;height:24px;flex:0 0 24px}
.nlx .nl-pad{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;max-width:320px;margin:0 auto;width:100%}
.nlx .nl-key{appearance:none;border:1px solid var(--gui-border,#d1d5db);background:var(--gui-surface,#fff);color:var(--gui-text,#111827);border-radius:14px;min-height:52px;font-size:1.35rem;font-weight:800;cursor:pointer;display:flex;align-items:center;justify-content:center;transition:background .15s,border-color .15s,transform .08s}
.nlx .nl-key:hover:not(:disabled){background:#faf5ff;border-color:#a78bfa}
.nlx .nl-key:active:not(:disabled){transform:translateY(1px)}
.nlx .nl-key:disabled{opacity:.45;cursor:default}
.nlx .nl-key.ok{background:#7c3aed;color:#fff;border-color:#7c3aed;font-size:1rem}
.nlx .nl-key.ok:hover:not(:disabled){background:#6d28d9}
.nlx .nl-key svg{width:22px;height:22px}
.nlx .nl-fb{min-height:48px;padding:12px 14px;border-radius:12px;font-weight:600;text-align:center;font-size:.95rem;line-height:1.4}
.nlx .nl-fb.mut{background:var(--gui-surface-soft,#f9fafb);color:var(--gui-muted,#6b7280)}
.nlx .nl-fb.good{background:#ecfdf5;color:#065f46}
.nlx .nl-fb.bad{background:#fef2f2;color:#991b1b}
.nlx .nl-kbd{display:flex;flex-wrap:wrap;gap:10px 14px;justify-content:center;font-size:.72rem;color:var(--gui-muted,#6b7280)}
.nlx .nl-kbd kbd{display:inline-block;padding:1px 5px;border:1px solid var(--gui-border,#d1d5db);border-bottom-width:2px;border-radius:5px;background:var(--gui-surface,#fff);font:inherit;font-size:.68rem;font-weight:700;color:var(--gui-text,#374151)}
.nlx .nl-stats{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:12px 0}
.nlx .nl-stat{background:var(--gui-surface-soft,#f9fafb);border:1px solid var(--gui-border,#e5e7eb);border-radius:12px;padding:12px;text-align:center}
.nlx .nl-stat b{display:block;font-size:1.5rem;color:var(--gui-text,#111827)}
.nlx .nl-stat span{font-size:.75rem;color:var(--gui-muted,#6b7280)}
.nlx .nl-win{color:#059669}
.nlx .nl-lose{color:#dc2626}
.nlx-status i{display:inline-block;width:8px;height:8px;border-radius:50%;background:#9ca3af;margin-right:6px;vertical-align:middle}
.nlx-status.live i{background:#22c55e;box-shadow:0 0 0 3px rgba(34,197,94,.15)}
.nlx .nl-chart{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px;margin:8px 0}
.nlx .nl-chart-cell,.nlx .nl-cell{display:flex;flex-direction:column;align-items:center;gap:2px;padding:6px;border:1px solid var(--gui-border,#e5e7eb);border-radius:10px;background:var(--gui-surface-soft,#f9fafb)}
.nlx .nl-chart-cell svg,.nlx .nl-cell svg{width:42px;height:50px}
.nlx .nl-chart-cell span,.nlx .nl-cell span{font-size:.65rem;color:var(--gui-muted,#6b7280);text-transform:capitalize}
@media (max-width:640px){
  .nlx .nl-shell{padding:44px 8px 8px}
  .nlx .nl-qcard{padding:14px;gap:12px}
  .nlx .nl-dots svg{width:36px;height:36px;flex-basis:36px}
  .nlx .nl-dots.sm svg{width:28px;height:28px;flex-basis:28px}
  .nlx .nl-opt{min-height:56px;font-size:1.3rem}
  .nlx .nl-opt.txt{font-size:.95rem}
  .nlx .nl-seq b{min-width:48px;height:48px;font-size:1.5rem}
  .nlx .nl-money svg{width:52px;height:52px}
  .nlx .nl-kbd{display:none}
}
@media (max-width:420px){
  .nlx .nl-opts{grid-template-columns:repeat(2,minmax(0,1fr))}
  .nlx .nl-opts.c3{grid-template-columns:repeat(3,minmax(0,1fr))}
  .nlx .nl-cmp{gap:10px}
}
`;


export const META = {
    id: "number-learning",
    name: "Number Learning",
    category: "educational",
    catLabel: "Educational",
    desc: "Latihan 12 soal: hitung benda, baca & tulis angka, sampai menghitung uang Rupiah.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="8" width="40" height="32" rx="6" fill="#8b5cf6"/><text x="18" y="33" font-size="21" font-family="inherit" font-weight="800" text-anchor="middle" fill="#fff" stroke="none">7</text><circle cx="33" cy="18" r="3.4" fill="#fbbf24" stroke="none"/><circle cx="40" cy="18" r="3.4" fill="#fbbf24" stroke="none"/><circle cx="33" cy="25" r="3.4" fill="#fbbf24" stroke="none"/><circle cx="40" cy="25" r="3.4" fill="#fbbf24" stroke="none"/><circle cx="33" cy="32" r="3.4" fill="#fbbf24" stroke="none"/><circle cx="40" cy="32" r="3.4" fill="#fbbf24" stroke="none"/></svg>',
    bg: ["#ddd6fe", "#c4b5fd"],
    bestKey: "numberLearningCampaignV1",
};

/* ================= konstanta & data ================= */

const QUESTIONS = 12;
const LIVES = 3;
const MAX_N = 15;

/* Ganti array ini ke bahasa Inggris jika ingin konten bilingual. */
const NUM_WORDS = [
    "nol", "satu", "dua", "tiga", "empat", "lima", "enam", "tujuh",
    "delapan", "sembilan", "sepuluh", "sebelas", "dua belas", "tiga belas",
    "empat belas", "lima belas", "enam belas", "tujuh belas", "delapan belas",
    "sembilan belas", "dua puluh",
];

const SHAPE_KINDS = ["star", "circle", "triangle", "square", "heart"];
const SHAPE_NAMES = { star: "bintang", circle: "lingkaran", triangle: "segitiga", square: "kotak", heart: "hati" };
const TYPE_LABELS = {
    count: "Hitung Benda", word: "Kata ke Angka", spell: "Angka ke Kata",
    group: "Grup Titik", missing: "Angka Hilang", compare: "Bandingkan",
    add: "Penjumlahan", money: "Hitung Uang", write: "Tulis Angka",
};
const ALL_TYPES = ["count", "word", "spell", "group", "missing", "compare", "add", "money", "write"];
const COIN_TIERS = [[100, 200, 500], [100, 200, 500, 1000], [500, 1000, 2000, 5000]];
const COIN_COLORS = { 100: "#e4e4e7", 200: "#d4d4d8", 500: "#fde68a", 1000: "#fcd34d" };
const BILL_COLORS = { 2000: "#9ca3af", 5000: "#b45309", 10000: "#7c3aed" };
const CHEAT_DEFS = [
    ["reveal", "Bocorkan Jawaban", "Opsi yang benar ditandai garis putus-putus."],
    ["lives", "Nyawa Tak Terbatas", "Jawaban salah tidak mengurangi nyawamu."],
    ["auto", "Auto-Jawab", "Soal dijawab otomatis dengan benar."],
];

/* ================= campaign / progress ================= */

const CAMPAIGN_KEY = "numberLearningCampaignV1";
const LEGACY_PROGRESS_KEYS = ["numberLearningBest", "numberLearningProgress"];
const TOTAL_PREDEFINED = 100;

function clearLegacyProgress() {
    try { LEGACY_PROGRESS_KEYS.forEach((k) => localStorage.removeItem(k)); } catch (e) { /* ignore */ }
}

function defaultProgress() {
    return { version: 1, unlocked: 1, bestLevel: 0, bestScoreByLevel: {} };
}

function loadProgress() {
    try {
        const raw = localStorage.getItem(CAMPAIGN_KEY);
        if (!raw) return defaultProgress();
        const p = JSON.parse(raw);
        if (!p || p.version !== 1 || typeof p.unlocked !== "number") return defaultProgress();
        const unlocked = Math.max(1, Math.min(TOTAL_PREDEFINED + 9999, Math.floor(p.unlocked)));
        const bestLevel = Math.max(0, Math.floor(Number(p.bestLevel) || 0));
        const bestScoreByLevel = (p.bestScoreByLevel && typeof p.bestScoreByLevel === "object") ? p.bestScoreByLevel : {};
        return { version: 1, unlocked, bestLevel, bestScoreByLevel };
    } catch (e) {
        return defaultProgress();
    }
}

function saveProgress(p) {
    try { localStorage.setItem(CAMPAIGN_KEY, JSON.stringify(p)); } catch (e) { /* ignore */ }
}

function markLevelCleared(levelNum, score) {
    const p = loadProgress();
    const prev = Number(p.bestScoreByLevel[String(levelNum)] || 0);
    if (score > prev) p.bestScoreByLevel[String(levelNum)] = score;
    if (levelNum > p.bestLevel) p.bestLevel = levelNum;
    const nextUnlock = levelNum + 1;
    if (nextUnlock > p.unlocked) p.unlocked = nextUnlock;
    saveProgress(p);
    return p;
}

function isPredefinedLevel(levelNum) {
    return levelNum >= 1 && levelNum <= TOTAL_PREDEFINED;
}

function levelLabel(levelNum) {
    return isPredefinedLevel(levelNum) ? "Level " + levelNum : "Endless " + (levelNum - TOTAL_PREDEFINED);
}

/* ================= 100 LEVEL PREDEFINED (handcrafted, static) ================= */
/* Each level: { id, items:[12 question objects] }.
   Item shape matches runtime question used by renderer/validator:
   count/word/spell/group/missing/add/money: {type,prompt,n,options,answerIndex,hint,...}
   compare: {type,prompt,left,right,options,answerIndex,hint}
   write: {type,prompt,n,mode,hint}
   Level 101+ uses deterministic generator (see generateEndlessLevel). */

const LEVELS = [
  { id:1, items: [
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":3,"right":2,"options":["Kiri","Kanan"],"answerIndex":0,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"word","prompt":"Angka berapakah \"dua\"?","n":2,"options":[3,5,2,4],"answerIndex":2,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"count","prompt":"Ada berapa bintang?","n":2,"shape":"star","options":[6,1,3,2],"answerIndex":3,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":2,"options":["dua","satu","lima","tiga"],"answerIndex":0,"hint":"Nama angka 2 adalah \"dua\"."},
    {"type":"count","prompt":"Ada berapa lingkaran?","n":2,"shape":"circle","options":[2,6,5,3],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":2,"options":["empat","satu","dua","lima"],"answerIndex":2,"hint":"Nama angka 2 adalah \"dua\"."},
    {"type":"count","prompt":"Ada berapa lingkaran?","n":3,"shape":"circle","options":[2,1,3,6],"answerIndex":2,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"write","prompt":"Tulis angka untuk kata \"empat\".","n":4,"mode":"word","hint":"Kata \"empat\" artinya angka 4."},
    {"type":"count","prompt":"Ada berapa lingkaran?","n":1,"shape":"circle","options":[1,2,5,3],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":300,"coins":[200,100],"options":[300,800,100,500],"answerIndex":0,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":4,"a":3,"b":1,"options":[6,2,7,4],"answerIndex":3,"hint":"Jumlahkan 3 dan 1."},
    {"type":"word","prompt":"Angka berapakah \"lima\"?","n":5,"options":[6,5,7,2],"answerIndex":1,"hint":"Baca kata angkanya lalu cocokkan simbolnya."}
  ] },
  { id:2, items: [
    {"type":"word","prompt":"Angka berapakah \"tiga\"?","n":3,"options":[3,4,5,2],"answerIndex":0,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":3,"a":2,"b":1,"options":[4,1,3,6],"answerIndex":2,"hint":"Jumlahkan 2 dan 1."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":1,"options":["empat","dua","lima","satu"],"answerIndex":3,"hint":"Nama angka 1 adalah \"satu\"."},
    {"type":"count","prompt":"Ada berapa bintang?","n":3,"shape":"star","options":[4,3,5,2],"answerIndex":1,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"count","prompt":"Ada berapa bintang?","n":1,"shape":"star","options":[2,4,1,5],"answerIndex":2,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"write","prompt":"Tulis angka untuk kata \"satu\".","n":1,"mode":"word","hint":"Kata \"satu\" artinya angka 1."},
    {"type":"word","prompt":"Angka berapakah \"satu\"?","n":1,"options":[2,1,3,4],"answerIndex":1,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"count","prompt":"Ada berapa kotak?","n":1,"shape":"square","options":[3,1,4,2],"answerIndex":1,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":3,"right":4,"options":["Kiri","Kanan"],"answerIndex":1,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":3,"options":["satu","empat","enam","tiga"],"answerIndex":3,"hint":"Nama angka 3 adalah \"tiga\"."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":900,"coins":[200,500,200],"options":[900,800,1400,400],"answerIndex":0,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"count","prompt":"Ada berapa lingkaran?","n":2,"shape":"circle","options":[6,1,2,5],"answerIndex":2,"hint":"Hitung satu per satu dengan pelan."}
  ] },
  { id:3, items: [
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":3,"right":2,"options":["Kiri","Kanan"],"answerIndex":0,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"count","prompt":"Ada berapa kotak?","n":1,"shape":"square","options":[5,1,4,2],"answerIndex":1,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":1,"options":["tiga","lima","dua","satu"],"answerIndex":3,"hint":"Nama angka 1 adalah \"satu\"."},
    {"type":"count","prompt":"Ada berapa kotak?","n":3,"shape":"square","options":[4,6,3,2],"answerIndex":2,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"word","prompt":"Angka berapakah \"dua\"?","n":2,"options":[6,2,5,1],"answerIndex":1,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":300,"coins":[100,200],"options":[400,800,300,500],"answerIndex":2,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"count","prompt":"Ada berapa kotak?","n":3,"shape":"square","options":[5,3,7,4],"answerIndex":1,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":4,"options":["lima","empat","dua","delapan"],"answerIndex":1,"hint":"Nama angka 4 adalah \"empat\"."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":5,"a":3,"b":2,"options":[4,2,5,6],"answerIndex":2,"hint":"Jumlahkan 3 dan 2."},
    {"type":"count","prompt":"Ada berapa segitiga?","n":1,"shape":"triangle","options":[2,4,1,3],"answerIndex":2,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"word","prompt":"Angka berapakah \"lima\"?","n":5,"options":[5,6,1,4],"answerIndex":0,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"write","prompt":"Tulis angka untuk kata \"empat\".","n":4,"mode":"word","hint":"Kata \"empat\" artinya angka 4."}
  ] },
  { id:4, items: [
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":3,"a":2,"b":1,"options":[4,3,7,1],"answerIndex":1,"hint":"Jumlahkan 2 dan 1."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":200,"coins":[100,100],"options":[700,200,400,100],"answerIndex":1,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"count","prompt":"Ada berapa bintang?","n":2,"shape":"star","options":[3,2,1,5],"answerIndex":1,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"count","prompt":"Ada berapa lingkaran?","n":1,"shape":"circle","options":[3,4,1,5],"answerIndex":2,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":3,"options":["lima","empat","enam","tiga"],"answerIndex":3,"hint":"Nama angka 3 adalah \"tiga\"."},
    {"type":"word","prompt":"Angka berapakah \"satu\"?","n":1,"options":[2,4,3,1],"answerIndex":3,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"count","prompt":"Ada berapa segitiga?","n":3,"shape":"triangle","options":[7,5,3,4],"answerIndex":2,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":1,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":1,"right":2,"options":["Kiri","Kanan"],"answerIndex":1,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"word","prompt":"Angka berapakah \"empat\"?","n":4,"options":[6,8,4,2],"answerIndex":2,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":2,"options":["empat","dua","satu","lima"],"answerIndex":1,"hint":"Nama angka 2 adalah \"dua\"."},
    {"type":"count","prompt":"Ada berapa segitiga?","n":1,"shape":"triangle","options":[1,4,3,5],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."}
  ] },
  { id:5, items: [
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":3,"options":["lima","empat","tiga","enam"],"answerIndex":2,"hint":"Nama angka 3 adalah \"tiga\"."},
    {"type":"count","prompt":"Ada berapa hati?","n":1,"shape":"heart","options":[5,1,3,4],"answerIndex":1,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"write","prompt":"Tulis angka untuk kata \"satu\".","n":1,"mode":"word","hint":"Kata \"satu\" artinya angka 1."},
    {"type":"count","prompt":"Ada berapa hati?","n":3,"shape":"heart","options":[5,1,4,3],"answerIndex":3,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"count","prompt":"Ada berapa lingkaran?","n":3,"shape":"circle","options":[6,1,3,2],"answerIndex":2,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"word","prompt":"Angka berapakah \"empat\"?","n":4,"options":[2,3,4,7],"answerIndex":2,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":3,"options":["tujuh","dua","empat","tiga"],"answerIndex":3,"hint":"Nama angka 3 adalah \"tiga\"."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":4,"a":3,"b":1,"options":[1,4,6,7],"answerIndex":1,"hint":"Jumlahkan 3 dan 1."},
    {"type":"count","prompt":"Ada berapa bintang?","n":4,"shape":"star","options":[6,2,4,8],"answerIndex":2,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":5,"right":3,"options":["Kiri","Kanan"],"answerIndex":0,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":600,"coins":[500,100],"options":[400,100,600,500],"answerIndex":2,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"word","prompt":"Angka berapakah \"lima\"?","n":5,"options":[1,7,5,6],"answerIndex":2,"hint":"Baca kata angkanya lalu cocokkan simbolnya."}
  ] },
  { id:6, items: [
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":2,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."},
    {"type":"count","prompt":"Ada berapa kotak?","n":2,"shape":"square","options":[4,2,5,1],"answerIndex":1,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":3,"right":2,"options":["Kiri","Kanan"],"answerIndex":0,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":3,"a":2,"b":1,"options":[2,5,3,6],"answerIndex":2,"hint":"Jumlahkan 2 dan 1."},
    {"type":"count","prompt":"Ada berapa lingkaran?","n":1,"shape":"circle","options":[1,2,4,3],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":3,"options":["lima","empat","dua","tiga"],"answerIndex":3,"hint":"Nama angka 3 adalah \"tiga\"."},
    {"type":"word","prompt":"Angka berapakah \"dua\"?","n":2,"options":[5,2,1,4],"answerIndex":1,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"count","prompt":"Ada berapa lingkaran?","n":3,"shape":"circle","options":[5,2,3,1],"answerIndex":2,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":1,"options":["dua","satu","lima","tiga"],"answerIndex":1,"hint":"Nama angka 1 adalah \"satu\"."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":800,"coins":[500,200,100],"options":[300,600,800,1300],"answerIndex":2,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"count","prompt":"Ada berapa bintang?","n":4,"shape":"star","options":[4,6,8,2],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"word","prompt":"Angka berapakah \"satu\"?","n":1,"options":[2,1,5,3],"answerIndex":1,"hint":"Baca kata angkanya lalu cocokkan simbolnya."}
  ] },
  { id:7, items: [
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":3,"a":1,"b":2,"options":[3,4,7,2],"answerIndex":0,"hint":"Jumlahkan 1 dan 2."},
    {"type":"write","prompt":"Tulis angka untuk kata \"satu\".","n":1,"mode":"word","hint":"Kata \"satu\" artinya angka 1."},
    {"type":"count","prompt":"Ada berapa kotak?","n":1,"shape":"square","options":[5,1,4,2],"answerIndex":1,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"word","prompt":"Angka berapakah \"dua\"?","n":2,"options":[5,1,6,2],"answerIndex":3,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"count","prompt":"Ada berapa hati?","n":4,"shape":"heart","options":[7,2,1,4],"answerIndex":3,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":4,"options":["tiga","tujuh","dua","empat"],"answerIndex":3,"hint":"Nama angka 4 adalah \"empat\"."},
    {"type":"word","prompt":"Angka berapakah \"satu\"?","n":1,"options":[5,3,1,2],"answerIndex":2,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":3,"right":1,"options":["Kiri","Kanan"],"answerIndex":0,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"count","prompt":"Ada berapa kotak?","n":1,"shape":"square","options":[5,4,3,1],"answerIndex":3,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"count","prompt":"Ada berapa bintang?","n":3,"shape":"star","options":[3,1,2,6],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":4,"options":["dua","enam","empat","satu"],"answerIndex":2,"hint":"Nama angka 4 adalah \"empat\"."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":300,"coins":[100,200],"options":[500,100,300,400],"answerIndex":2,"hint":"Jumlahkan nilai setiap koin/uang."}
  ] },
  { id:8, items: [
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":2,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."},
    {"type":"word","prompt":"Angka berapakah \"tiga\"?","n":3,"options":[1,2,3,5],"answerIndex":2,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"count","prompt":"Ada berapa lingkaran?","n":2,"shape":"circle","options":[2,4,5,3],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":2,"options":["dua","empat","lima","tiga"],"answerIndex":0,"hint":"Nama angka 2 adalah \"dua\"."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":2,"right":4,"options":["Kiri","Kanan"],"answerIndex":1,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"count","prompt":"Ada berapa segitiga?","n":2,"shape":"triangle","options":[4,2,5,3],"answerIndex":1,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":600,"coins":[500,100],"options":[400,500,600,700],"answerIndex":2,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"count","prompt":"Ada berapa kotak?","n":2,"shape":"square","options":[5,3,4,2],"answerIndex":3,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":2,"options":["empat","dua","satu","enam"],"answerIndex":1,"hint":"Nama angka 2 adalah \"dua\"."},
    {"type":"word","prompt":"Angka berapakah \"tiga\"?","n":3,"options":[3,6,2,4],"answerIndex":0,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"count","prompt":"Ada berapa hati?","n":5,"shape":"heart","options":[5,3,4,7],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":5,"a":4,"b":1,"options":[5,9,8,1],"answerIndex":0,"hint":"Jumlahkan 4 dan 1."}
  ] },
  { id:9, items: [
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":2,"right":1,"options":["Kiri","Kanan"],"answerIndex":0,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":3,"options":["tujuh","lima","tiga","dua"],"answerIndex":2,"hint":"Nama angka 3 adalah \"tiga\"."},
    {"type":"count","prompt":"Ada berapa hati?","n":3,"shape":"heart","options":[6,3,4,1],"answerIndex":1,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":600,"coins":[100,500],"options":[700,500,600,400],"answerIndex":2,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"write","prompt":"Tulis angka untuk kata \"empat\".","n":4,"mode":"word","hint":"Kata \"empat\" artinya angka 4."},
    {"type":"word","prompt":"Angka berapakah \"empat\"?","n":4,"options":[4,1,2,6],"answerIndex":0,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"count","prompt":"Ada berapa segitiga?","n":1,"shape":"triangle","options":[5,3,1,4],"answerIndex":2,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"word","prompt":"Angka berapakah \"dua\"?","n":2,"options":[1,6,2,5],"answerIndex":2,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":1,"options":["dua","empat","satu","lima"],"answerIndex":2,"hint":"Nama angka 1 adalah \"satu\"."},
    {"type":"count","prompt":"Ada berapa bintang?","n":2,"shape":"star","options":[3,4,6,2],"answerIndex":3,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":5,"a":2,"b":3,"options":[5,6,7,3],"answerIndex":0,"hint":"Jumlahkan 2 dan 3."},
    {"type":"count","prompt":"Ada berapa hati?","n":3,"shape":"heart","options":[2,5,3,4],"answerIndex":2,"hint":"Hitung satu per satu dengan pelan."}
  ] },
  { id:10, items: [
    {"type":"count","prompt":"Ada berapa bintang?","n":1,"shape":"star","options":[2,3,4,1],"answerIndex":3,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"write","prompt":"Tulis angka untuk kata \"satu\".","n":1,"mode":"word","hint":"Kata \"satu\" artinya angka 1."},
    {"type":"count","prompt":"Ada berapa bintang?","n":3,"shape":"star","options":[1,3,4,6],"answerIndex":1,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"word","prompt":"Angka berapakah \"satu\"?","n":1,"options":[1,3,5,2],"answerIndex":0,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":200,"coins":[100,100],"options":[700,300,100,200],"answerIndex":3,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":2,"right":3,"options":["Kiri","Kanan"],"answerIndex":1,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":2,"options":["empat","lima","dua","tiga"],"answerIndex":2,"hint":"Nama angka 2 adalah \"dua\"."},
    {"type":"count","prompt":"Ada berapa bintang?","n":2,"shape":"star","options":[6,1,2,3],"answerIndex":2,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"count","prompt":"Ada berapa lingkaran?","n":4,"shape":"circle","options":[8,4,2,5],"answerIndex":1,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":3,"a":2,"b":1,"options":[3,2,1,5],"answerIndex":0,"hint":"Jumlahkan 2 dan 1."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":3,"options":["satu","tujuh","enam","tiga"],"answerIndex":3,"hint":"Nama angka 3 adalah \"tiga\"."},
    {"type":"word","prompt":"Angka berapakah \"satu\"?","n":1,"options":[5,2,1,3],"answerIndex":2,"hint":"Baca kata angkanya lalu cocokkan simbolnya."}
  ] },
  { id:11, items: [
    {"type":"count","prompt":"Ada berapa hati?","n":1,"shape":"heart","options":[1,4,2,3],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"count","prompt":"Ada berapa bintang?","n":3,"shape":"star","options":[3,2,6,4],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":2,"seq":[1,null,3,4],"options":[3,1,2,4],"answerIndex":2,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"count","prompt":"Ada berapa hati?","n":2,"shape":"heart","options":[4,5,2,1],"answerIndex":2,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":2,"a":1,"b":1,"options":[1,2,3,5],"answerIndex":1,"hint":"Jumlahkan 1 dan 1."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":5,"seq":[2,3,4,null],"options":[5,8,3,9],"answerIndex":0,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":1,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":4,"options":["tujuh","enam","delapan","empat"],"answerIndex":3,"hint":"Nama angka 4 adalah \"empat\"."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":4,"a":3,"b":1,"options":[4,5,6,7],"answerIndex":0,"hint":"Jumlahkan 3 dan 1."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":600,"coins":[500,100],"options":[500,600,700,800],"answerIndex":1,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":4,"right":1,"options":["Kiri","Kanan"],"answerIndex":0,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"word","prompt":"Angka berapakah \"empat\"?","n":4,"options":[2,4,8,1],"answerIndex":1,"hint":"Baca kata angkanya lalu cocokkan simbolnya."}
  ] },
  { id:12, items: [
    {"type":"count","prompt":"Ada berapa bintang?","n":2,"shape":"star","options":[1,2,3,6],"answerIndex":1,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":5,"a":4,"b":1,"options":[7,5,9,1],"answerIndex":1,"hint":"Jumlahkan 4 dan 1."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":500,"coins":[200,100,200],"options":[600,500,400,300],"answerIndex":1,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":3,"a":1,"b":2,"options":[2,4,7,3],"answerIndex":3,"hint":"Jumlahkan 1 dan 2."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":3,"right":4,"options":["Kiri","Kanan"],"answerIndex":1,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":6,"seq":[3,4,5,null],"options":[8,6,4,9],"answerIndex":1,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":1,"options":["tiga","empat","lima","satu"],"answerIndex":3,"hint":"Nama angka 1 adalah \"satu\"."},
    {"type":"word","prompt":"Angka berapakah \"dua\"?","n":2,"options":[2,4,5,3],"answerIndex":0,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":5,"seq":[4,null,6,7],"options":[6,1,5,8],"answerIndex":2,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"count","prompt":"Ada berapa kotak?","n":2,"shape":"square","options":[2,6,5,3],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"count","prompt":"Ada berapa lingkaran?","n":5,"shape":"circle","options":[8,2,3,5],"answerIndex":3,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":1,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."}
  ] },
  { id:13, items: [
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":4,"a":1,"b":3,"options":[3,8,6,4],"answerIndex":3,"hint":"Jumlahkan 1 dan 3."},
    {"type":"count","prompt":"Ada berapa segitiga?","n":1,"shape":"triangle","options":[2,1,3,5],"answerIndex":1,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":5,"options":["tiga","lima","satu","tujuh"],"answerIndex":1,"hint":"Nama angka 5 adalah \"lima\"."},
    {"type":"count","prompt":"Ada berapa kotak?","n":4,"shape":"square","options":[2,4,1,3],"answerIndex":1,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"word","prompt":"Angka berapakah \"empat\"?","n":4,"options":[7,1,4,5],"answerIndex":2,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":2,"seq":[null,3,4,5],"options":[1,2,3,5],"answerIndex":1,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"count","prompt":"Ada berapa lingkaran?","n":2,"shape":"circle","options":[6,1,2,4],"answerIndex":2,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":2,"seq":[1,null,3,4],"options":[2,5,6,4],"answerIndex":0,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":1,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":500,"coins":[200,100,200],"options":[500,1000,600,400],"answerIndex":0,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":2,"right":5,"options":["Kiri","Kanan"],"answerIndex":1,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":4,"a":1,"b":3,"options":[4,7,1,2],"answerIndex":0,"hint":"Jumlahkan 1 dan 3."}
  ] },
  { id:14, items: [
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":3,"right":4,"options":["Kiri","Kanan"],"answerIndex":1,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"write","prompt":"Tulis angka untuk kata \"tiga\".","n":3,"mode":"word","hint":"Kata \"tiga\" artinya angka 3."},
    {"type":"count","prompt":"Ada berapa hati?","n":4,"shape":"heart","options":[7,3,4,2],"answerIndex":2,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":4,"seq":[2,3,null,5],"options":[4,8,6,2],"answerIndex":0,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":4,"a":3,"b":1,"options":[4,2,3,8],"answerIndex":0,"hint":"Jumlahkan 3 dan 1."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":3,"options":["tiga","enam","satu","empat"],"answerIndex":0,"hint":"Nama angka 3 adalah \"tiga\"."},
    {"type":"word","prompt":"Angka berapakah \"empat\"?","n":4,"options":[8,4,1,3],"answerIndex":1,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":700,"coins":[200,500],"options":[700,1200,200,800],"answerIndex":0,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":7,"a":6,"b":1,"options":[4,5,7,6],"answerIndex":2,"hint":"Jumlahkan 6 dan 1."},
    {"type":"count","prompt":"Ada berapa bintang?","n":5,"shape":"star","options":[7,9,5,2],"answerIndex":2,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":3,"seq":[2,null,4,5],"options":[2,6,3,5],"answerIndex":2,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"count","prompt":"Ada berapa bintang?","n":6,"shape":"star","options":[6,10,9,8],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."}
  ] },
  { id:15, items: [
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":5,"options":["tujuh","sembilan","lima","dua"],"answerIndex":2,"hint":"Nama angka 5 adalah \"lima\"."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":5,"a":4,"b":1,"options":[5,6,8,2],"answerIndex":0,"hint":"Jumlahkan 4 dan 1."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":3,"right":5,"options":["Kiri","Kanan"],"answerIndex":1,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"count","prompt":"Ada berapa kotak?","n":5,"shape":"square","options":[2,1,3,5],"answerIndex":3,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":4,"seq":[2,3,null,5],"options":[4,5,6,1],"answerIndex":0,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"word","prompt":"Angka berapakah \"empat\"?","n":4,"options":[7,1,3,4],"answerIndex":3,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"count","prompt":"Ada berapa kotak?","n":5,"shape":"square","options":[8,4,5,2],"answerIndex":2,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":600,"coins":[100,500],"options":[100,1100,600,800],"answerIndex":2,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":4,"seq":[3,null,5,6],"options":[7,5,4,8],"answerIndex":2,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"count","prompt":"Ada berapa kotak?","n":3,"shape":"square","options":[3,6,7,4],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":6,"a":3,"b":3,"options":[7,5,6,8],"answerIndex":2,"hint":"Jumlahkan 3 dan 3."},
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":5,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."}
  ] },
  { id:16, items: [
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":2,"seq":[null,3,4,5],"options":[6,2,1,4],"answerIndex":1,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":2,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."},
    {"type":"count","prompt":"Ada berapa hati?","n":5,"shape":"heart","options":[4,2,5,3],"answerIndex":2,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"word","prompt":"Angka berapakah \"tiga\"?","n":3,"options":[4,2,7,3],"answerIndex":3,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"count","prompt":"Ada berapa lingkaran?","n":6,"shape":"circle","options":[6,5,4,8],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"count","prompt":"Ada berapa kotak?","n":6,"shape":"square","options":[5,2,3,6],"answerIndex":3,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":800,"coins":[100,500,200],"options":[700,1300,600,800],"answerIndex":3,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":6,"a":4,"b":2,"options":[4,6,2,3],"answerIndex":1,"hint":"Jumlahkan 4 dan 2."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":2,"right":5,"options":["Kiri","Kanan"],"answerIndex":1,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":6,"options":["delapan","tujuh","enam","tiga"],"answerIndex":2,"hint":"Nama angka 6 adalah \"enam\"."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":7,"a":6,"b":1,"options":[4,3,10,7],"answerIndex":3,"hint":"Jumlahkan 6 dan 1."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":3,"seq":[1,2,null,4],"options":[4,7,5,3],"answerIndex":3,"hint":"Lihat angka sebelum dan sesudahnya."}
  ] },
  { id:17, items: [
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":5,"a":4,"b":1,"options":[7,1,5,9],"answerIndex":2,"hint":"Jumlahkan 4 dan 1."},
    {"type":"word","prompt":"Angka berapakah \"satu\"?","n":1,"options":[4,2,5,1],"answerIndex":3,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"count","prompt":"Ada berapa hati?","n":5,"shape":"heart","options":[2,9,1,5],"answerIndex":3,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":1,"right":3,"options":["Kiri","Kanan"],"answerIndex":1,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":3,"seq":[null,4,5,6],"options":[3,5,6,4],"answerIndex":0,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"count","prompt":"Ada berapa bintang?","n":1,"shape":"star","options":[3,5,1,2],"answerIndex":2,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":3,"options":["tiga","dua","lima","empat"],"answerIndex":0,"hint":"Nama angka 3 adalah \"tiga\"."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":600,"coins":[500,100],"options":[600,400,700,100],"answerIndex":0,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":4,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":7,"a":6,"b":1,"options":[5,6,7,8],"answerIndex":2,"hint":"Jumlahkan 6 dan 1."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":4,"seq":[null,5,6,7],"options":[2,5,7,4],"answerIndex":3,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"count","prompt":"Ada berapa kotak?","n":7,"shape":"square","options":[7,11,4,6],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."}
  ] },
  { id:18, items: [
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":2,"options":["dua","enam","tiga","lima"],"answerIndex":0,"hint":"Nama angka 2 adalah \"dua\"."},
    {"type":"count","prompt":"Ada berapa lingkaran?","n":4,"shape":"circle","options":[4,6,7,5],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":5,"a":4,"b":1,"options":[7,5,4,1],"answerIndex":1,"hint":"Jumlahkan 4 dan 1."},
    {"type":"count","prompt":"Ada berapa bintang?","n":2,"shape":"star","options":[6,5,2,4],"answerIndex":2,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":5,"seq":[3,4,null,6],"options":[4,5,6,1],"answerIndex":1,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":6,"a":3,"b":3,"options":[10,2,8,6],"answerIndex":3,"hint":"Jumlahkan 3 dan 3."},
    {"type":"write","prompt":"Tulis angka untuk kata \"satu\".","n":1,"mode":"word","hint":"Kata \"satu\" artinya angka 1."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":6,"right":1,"options":["Kiri","Kanan"],"answerIndex":0,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"word","prompt":"Angka berapakah \"tiga\"?","n":3,"options":[7,5,3,2],"answerIndex":2,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"count","prompt":"Ada berapa segitiga?","n":5,"shape":"triangle","options":[3,7,9,5],"answerIndex":3,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":400,"coins":[100,200,100],"options":[400,600,900,300],"answerIndex":0,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":4,"seq":[2,3,null,5],"options":[4,3,7,1],"answerIndex":0,"hint":"Lihat angka sebelum dan sesudahnya."}
  ] },
  { id:19, items: [
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":2,"a":1,"b":1,"options":[6,3,2,4],"answerIndex":2,"hint":"Jumlahkan 1 dan 1."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":4,"seq":[2,3,null,5],"options":[6,7,4,5],"answerIndex":2,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":3,"right":5,"options":["Kiri","Kanan"],"answerIndex":1,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":2,"a":1,"b":1,"options":[6,1,2,4],"answerIndex":2,"hint":"Jumlahkan 1 dan 1."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":4,"seq":[1,2,3,null],"options":[4,8,1,3],"answerIndex":0,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"count","prompt":"Ada berapa segitiga?","n":4,"shape":"triangle","options":[4,2,7,5],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"word","prompt":"Angka berapakah \"tiga\"?","n":3,"options":[7,6,3,4],"answerIndex":2,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"count","prompt":"Ada berapa kotak?","n":3,"shape":"square","options":[1,3,5,6],"answerIndex":1,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"write","prompt":"Tulis angka untuk kata \"tiga\".","n":3,"mode":"word","hint":"Kata \"tiga\" artinya angka 3."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":4,"options":["dua","empat","tiga","enam"],"answerIndex":1,"hint":"Nama angka 4 adalah \"empat\"."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":400,"coins":[100,100,200],"options":[300,400,900,500],"answerIndex":1,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"count","prompt":"Ada berapa bintang?","n":7,"shape":"star","options":[6,7,9,8],"answerIndex":1,"hint":"Hitung satu per satu dengan pelan."}
  ] },
  { id:20, items: [
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":1,"options":["satu","dua","lima","empat"],"answerIndex":0,"hint":"Nama angka 1 adalah \"satu\"."},
    {"type":"count","prompt":"Ada berapa segitiga?","n":1,"shape":"triangle","options":[1,2,4,3],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":5,"a":4,"b":1,"options":[6,5,2,8],"answerIndex":1,"hint":"Jumlahkan 4 dan 1."},
    {"type":"word","prompt":"Angka berapakah \"satu\"?","n":1,"options":[4,3,2,1],"answerIndex":3,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":200,"coins":[100,100],"options":[400,300,200,700],"answerIndex":2,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":2,"seq":[1,null,3,4],"options":[6,2,5,1],"answerIndex":1,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":4,"right":2,"options":["Kiri","Kanan"],"answerIndex":0,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":5,"a":4,"b":1,"options":[7,6,3,5],"answerIndex":3,"hint":"Jumlahkan 4 dan 1."},
    {"type":"count","prompt":"Ada berapa lingkaran?","n":1,"shape":"circle","options":[1,2,4,3],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"write","prompt":"Tulis angka untuk kata \"enam\".","n":6,"mode":"word","hint":"Kata \"enam\" artinya angka 6."},
    {"type":"count","prompt":"Ada berapa bintang?","n":3,"shape":"star","options":[7,5,3,2],"answerIndex":2,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":3,"seq":[2,null,4,5],"options":[3,1,2,5],"answerIndex":0,"hint":"Lihat angka sebelum dan sesudahnya."}
  ] },
  { id:21, items: [
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":2,"seq":[1,null,3,4],"options":[6,5,1,2],"answerIndex":3,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"word","prompt":"Angka berapakah \"empat\"?","n":4,"options":[2,1,6,4],"answerIndex":3,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":3,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":3,"seq":[1,2,null,4],"options":[4,6,3,1],"answerIndex":2,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":6,"a":5,"b":1,"options":[3,5,4,6],"answerIndex":3,"hint":"Jumlahkan 5 dan 1."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":300,"coins":[200,100],"options":[300,200,800,1300],"answerIndex":0,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":2,"right":3,"options":["Kiri","Kanan"],"answerIndex":1,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":6,"a":5,"b":1,"options":[7,2,5,6],"answerIndex":3,"hint":"Jumlahkan 5 dan 1."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":5,"options":["lima","satu","dua","delapan"],"answerIndex":0,"hint":"Nama angka 5 adalah \"lima\"."},
    {"type":"count","prompt":"Ada berapa kotak?","n":5,"shape":"square","options":[5,6,3,1],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"count","prompt":"Ada berapa segitiga?","n":3,"shape":"triangle","options":[2,3,6,1],"answerIndex":1,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"count","prompt":"Ada berapa segitiga?","n":5,"shape":"triangle","options":[5,6,3,2],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."}
  ] },
  { id:22, items: [
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":4,"seq":[1,2,3,null],"options":[7,8,4,5],"answerIndex":2,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"write","prompt":"Tulis angka untuk kata \"empat\".","n":4,"mode":"word","hint":"Kata \"empat\" artinya angka 4."},
    {"type":"count","prompt":"Ada berapa segitiga?","n":2,"shape":"triangle","options":[2,4,1,6],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"count","prompt":"Ada berapa hati?","n":2,"shape":"heart","options":[6,2,1,4],"answerIndex":1,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":1300,"coins":[100,200,500,500],"options":[2300,1300,1500,1800],"answerIndex":1,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":4,"right":2,"options":["Kiri","Kanan"],"answerIndex":0,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":6,"a":4,"b":2,"options":[3,4,6,7],"answerIndex":2,"hint":"Jumlahkan 4 dan 2."},
    {"type":"count","prompt":"Ada berapa kotak?","n":3,"shape":"square","options":[7,6,1,3],"answerIndex":3,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":1,"options":["empat","lima","dua","satu"],"answerIndex":3,"hint":"Nama angka 1 adalah \"satu\"."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":7,"a":5,"b":2,"options":[7,8,10,4],"answerIndex":0,"hint":"Jumlahkan 5 dan 2."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":1,"seq":[null,2,3,4],"options":[5,4,1,3],"answerIndex":2,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"word","prompt":"Angka berapakah \"empat\"?","n":4,"options":[5,7,4,6],"answerIndex":2,"hint":"Baca kata angkanya lalu cocokkan simbolnya."}
  ] },
  { id:23, items: [
    {"type":"write","prompt":"Tulis angka untuk kata \"lima\".","n":5,"mode":"word","hint":"Kata \"lima\" artinya angka 5."},
    {"type":"count","prompt":"Ada berapa segitiga?","n":3,"shape":"triangle","options":[1,6,3,7],"answerIndex":2,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":1,"seq":[null,2,3,4],"options":[5,4,1,3],"answerIndex":2,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":3,"right":1,"options":["Kiri","Kanan"],"answerIndex":0,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":4,"options":["empat","satu","lima","enam"],"answerIndex":0,"hint":"Nama angka 4 adalah \"empat\"."},
    {"type":"count","prompt":"Ada berapa lingkaran?","n":6,"shape":"circle","options":[7,6,9,5],"answerIndex":1,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"count","prompt":"Ada berapa segitiga?","n":3,"shape":"triangle","options":[7,5,3,6],"answerIndex":2,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":6,"a":4,"b":2,"options":[8,7,6,10],"answerIndex":2,"hint":"Jumlahkan 4 dan 2."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":900,"coins":[100,500,100,200],"options":[900,800,700,1100],"answerIndex":0,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":3,"seq":[1,2,null,4],"options":[4,1,2,3],"answerIndex":3,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"word","prompt":"Angka berapakah \"empat\"?","n":4,"options":[2,6,8,4],"answerIndex":3,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":6,"a":1,"b":5,"options":[4,5,6,9],"answerIndex":2,"hint":"Jumlahkan 1 dan 5."}
  ] },
  { id:24, items: [
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":4,"right":1,"options":["Kiri","Kanan"],"answerIndex":0,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"word","prompt":"Angka berapakah \"satu\"?","n":1,"options":[5,1,2,3],"answerIndex":1,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":5,"a":3,"b":2,"options":[7,5,1,9],"answerIndex":1,"hint":"Jumlahkan 3 dan 2."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":5,"seq":[2,3,4,null],"options":[9,5,4,1],"answerIndex":1,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"count","prompt":"Ada berapa kotak?","n":4,"shape":"square","options":[7,5,4,6],"answerIndex":2,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":500,"coins":[200,100,200],"options":[600,700,500,400],"answerIndex":2,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":4,"options":["empat","lima","delapan","enam"],"answerIndex":0,"hint":"Nama angka 4 adalah \"empat\"."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":6,"a":4,"b":2,"options":[6,5,4,9],"answerIndex":0,"hint":"Jumlahkan 4 dan 2."},
    {"type":"count","prompt":"Ada berapa hati?","n":4,"shape":"heart","options":[4,7,6,8],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"write","prompt":"Tulis angka untuk kata \"enam\".","n":6,"mode":"word","hint":"Kata \"enam\" artinya angka 6."},
    {"type":"count","prompt":"Ada berapa lingkaran?","n":3,"shape":"circle","options":[5,1,2,3],"answerIndex":3,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":4,"seq":[1,2,3,null],"options":[8,1,6,4],"answerIndex":3,"hint":"Lihat angka sebelum dan sesudahnya."}
  ] },
  { id:25, items: [
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":2,"options":["dua","empat","lima","tiga"],"answerIndex":0,"hint":"Nama angka 2 adalah \"dua\"."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":4,"seq":[1,2,3,null],"options":[4,1,7,2],"answerIndex":0,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"count","prompt":"Ada berapa bintang?","n":2,"shape":"star","options":[6,2,5,1],"answerIndex":1,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"count","prompt":"Ada berapa hati?","n":3,"shape":"heart","options":[3,6,4,5],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":3,"a":2,"b":1,"options":[5,3,2,7],"answerIndex":1,"hint":"Jumlahkan 2 dan 1."},
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":6,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":1,"right":5,"options":["Kiri","Kanan"],"answerIndex":1,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":5,"a":2,"b":3,"options":[5,8,3,9],"answerIndex":0,"hint":"Jumlahkan 2 dan 3."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":2500,"coins":[1000,1000,500],"options":[2500,2000,3000,2400],"answerIndex":0,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":5,"seq":[2,3,4,null],"options":[4,5,2,9],"answerIndex":1,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"word","prompt":"Angka berapakah \"tiga\"?","n":3,"options":[1,7,2,3],"answerIndex":3,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"count","prompt":"Ada berapa bintang?","n":4,"shape":"star","options":[5,1,3,4],"answerIndex":3,"hint":"Hitung satu per satu dengan pelan."}
  ] },
  { id:26, items: [
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":4,"right":6,"options":["Kiri","Kanan"],"answerIndex":1,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"count","prompt":"Ada berapa hati?","n":6,"shape":"heart","options":[6,2,10,8],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":2,"right":8,"options":["Kiri","Kanan"],"answerIndex":1,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":1300,"coins":[100,100,1000,100],"options":[1200,1300,800,1800],"answerIndex":1,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":7,"seq":[5,6,null,8],"options":[5,9,7,4],"answerIndex":2,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":7,"a":2,"b":5,"options":[9,5,7,10],"answerIndex":2,"hint":"Jumlahkan 2 dan 5."},
    {"type":"word","prompt":"Angka berapakah \"tujuh\"?","n":7,"options":[6,7,8,5],"answerIndex":1,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":8,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":6,"seq":[null,7,8,9],"options":[5,6,9,7],"answerIndex":1,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":9,"a":7,"b":2,"options":[13,8,9,7],"answerIndex":2,"hint":"Jumlahkan 7 dan 2."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":2,"options":["dua","satu","empat","lima"],"answerIndex":0,"hint":"Nama angka 2 adalah \"dua\"."},
    {"type":"count","prompt":"Ada berapa hati?","n":5,"shape":"heart","options":[9,4,8,5],"answerIndex":3,"hint":"Hitung satu per satu dengan pelan."}
  ] },
  { id:27, items: [
    {"type":"write","prompt":"Tulis angka untuk kata \"dua\".","n":2,"mode":"word","hint":"Kata \"dua\" artinya angka 2."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":4,"right":5,"options":["Kiri","Kanan"],"answerIndex":1,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":6,"a":5,"b":1,"options":[9,3,7,6],"answerIndex":3,"hint":"Jumlahkan 5 dan 1."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":2,"seq":[1,null,3,4],"options":[5,3,2,4],"answerIndex":2,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"count","prompt":"Ada berapa hati?","n":4,"shape":"heart","options":[4,6,2,8],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":600,"coins":[500,100],"options":[400,1600,600,500],"answerIndex":2,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":1,"options":["satu","lima","tiga","dua"],"answerIndex":0,"hint":"Nama angka 1 adalah \"satu\"."},
    {"type":"count","prompt":"Ada berapa segitiga?","n":6,"shape":"triangle","options":[6,2,3,4],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"word","prompt":"Angka berapakah \"tiga\"?","n":3,"options":[7,1,3,6],"answerIndex":2,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":5,"seq":[3,4,null,6],"options":[5,9,8,2],"answerIndex":0,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":6,"a":5,"b":1,"options":[5,2,10,6],"answerIndex":3,"hint":"Jumlahkan 5 dan 1."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":8,"right":9,"options":["Kiri","Kanan"],"answerIndex":1,"hint":"Bandingkan jumlah titik kiri dan kanan."}
  ] },
  { id:28, items: [
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":3,"options":["satu","tiga","dua","empat"],"answerIndex":1,"hint":"Nama angka 3 adalah \"tiga\"."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":6,"right":7,"options":["Kiri","Kanan"],"answerIndex":1,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"count","prompt":"Ada berapa segitiga?","n":5,"shape":"triangle","options":[5,8,3,2],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"count","prompt":"Ada berapa segitiga?","n":7,"shape":"triangle","options":[7,4,8,3],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":2,"right":9,"options":["Kiri","Kanan"],"answerIndex":1,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":7,"seq":[6,null,8,9],"options":[4,7,11,5],"answerIndex":1,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":2600,"coins":[1000,100,500,1000],"options":[2600,2500,3600,2100],"answerIndex":0,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":4,"a":1,"b":3,"options":[6,4,3,1],"answerIndex":1,"hint":"Jumlahkan 1 dan 3."},
    {"type":"word","prompt":"Angka berapakah \"dua\"?","n":2,"options":[5,2,1,3],"answerIndex":1,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":6,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":9,"a":6,"b":3,"options":[8,6,9,13],"answerIndex":2,"hint":"Jumlahkan 6 dan 3."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":9,"seq":[7,8,null,10],"options":[7,11,9,10],"answerIndex":2,"hint":"Lihat angka sebelum dan sesudahnya."}
  ] },
  { id:29, items: [
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":300,"coins":[100,200],"options":[100,800,200,300],"answerIndex":3,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":5,"seq":[null,6,7,8],"options":[9,6,5,2],"answerIndex":2,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"count","prompt":"Ada berapa kotak?","n":1,"shape":"square","options":[4,3,2,1],"answerIndex":3,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"word","prompt":"Angka berapakah \"enam\"?","n":6,"options":[3,10,6,7],"answerIndex":2,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"count","prompt":"Ada berapa hati?","n":1,"shape":"heart","options":[1,5,4,3],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":3,"a":2,"b":1,"options":[3,5,2,7],"answerIndex":0,"hint":"Jumlahkan 2 dan 1."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":3,"options":["empat","satu","tiga","lima"],"answerIndex":2,"hint":"Nama angka 3 adalah \"tiga\"."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":7,"a":3,"b":4,"options":[10,6,8,7],"answerIndex":3,"hint":"Jumlahkan 3 dan 4."},
    {"type":"write","prompt":"Tulis angka untuk kata \"empat\".","n":4,"mode":"word","hint":"Kata \"empat\" artinya angka 4."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":1,"right":2,"options":["Kiri","Kanan"],"answerIndex":1,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":7,"seq":[4,5,6,null],"options":[6,5,7,8],"answerIndex":2,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":7,"right":4,"options":["Kiri","Kanan"],"answerIndex":0,"hint":"Bandingkan jumlah titik kiri dan kanan."}
  ] },
  { id:30, items: [
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":1,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":3,"options":["tiga","satu","empat","lima"],"answerIndex":0,"hint":"Nama angka 3 adalah \"tiga\"."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":2,"right":7,"options":["Kiri","Kanan"],"answerIndex":1,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":800,"coins":[200,100,500],"options":[800,1800,700,300],"answerIndex":0,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":7,"seq":[6,null,8,9],"options":[4,8,9,7],"answerIndex":3,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"word","prompt":"Angka berapakah \"dua\"?","n":2,"options":[4,5,2,1],"answerIndex":2,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"count","prompt":"Ada berapa lingkaran?","n":3,"shape":"circle","options":[3,1,2,7],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":6,"right":5,"options":["Kiri","Kanan"],"answerIndex":0,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":9,"a":7,"b":2,"options":[9,12,8,5],"answerIndex":0,"hint":"Jumlahkan 7 dan 2."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":7,"seq":[6,null,8,9],"options":[5,7,6,4],"answerIndex":1,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":9,"a":6,"b":3,"options":[13,6,8,9],"answerIndex":3,"hint":"Jumlahkan 6 dan 3."},
    {"type":"count","prompt":"Ada berapa lingkaran?","n":4,"shape":"circle","options":[4,3,7,8],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."}
  ] },
  { id:31, items: [
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":6,"right":1,"options":["Kiri","Kanan"],"answerIndex":0,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":3,"seq":[1,2,null,4],"options":[1,3,6,7],"answerIndex":1,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"count","prompt":"Ada berapa bintang?","n":5,"shape":"star","options":[5,4,1,8],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"word","prompt":"Angka berapakah \"lima\"?","n":5,"options":[5,6,7,4],"answerIndex":0,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":3,"options":["lima","satu","tiga","tujuh"],"answerIndex":2,"hint":"Nama angka 3 adalah \"tiga\"."},
    {"type":"write","prompt":"Tulis angka untuk kata \"delapan\".","n":8,"mode":"word","hint":"Kata \"delapan\" artinya angka 8."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":6,"seq":[null,7,8,9],"options":[9,6,5,10],"answerIndex":1,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"count","prompt":"Ada berapa lingkaran?","n":4,"shape":"circle","options":[3,6,2,4],"answerIndex":3,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":9,"a":1,"b":8,"options":[9,6,8,13],"answerIndex":0,"hint":"Jumlahkan 1 dan 8."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":9,"right":7,"options":["Kiri","Kanan"],"answerIndex":0,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":1200,"coins":[200,1000],"options":[1000,1200,1400,1300],"answerIndex":1,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":8,"a":5,"b":3,"options":[12,11,6,8],"answerIndex":3,"hint":"Jumlahkan 5 dan 3."}
  ] },
  { id:32, items: [
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":1,"seq":[null,2,3,4],"options":[3,1,5,2],"answerIndex":1,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":8,"options":["tujuh","dua belas","delapan","empat"],"answerIndex":2,"hint":"Nama angka 8 adalah \"delapan\"."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":1,"right":3,"options":["Kiri","Kanan"],"answerIndex":1,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":5,"a":3,"b":2,"options":[5,3,9,4],"answerIndex":0,"hint":"Jumlahkan 3 dan 2."},
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":4,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":8,"a":7,"b":1,"options":[9,7,8,12],"answerIndex":2,"hint":"Jumlahkan 7 dan 1."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":3,"seq":[2,null,4,5],"options":[4,5,3,6],"answerIndex":2,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":3500,"coins":[1000,500,1000,1000],"options":[4500,3500,4000,2500],"answerIndex":1,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"count","prompt":"Ada berapa bintang?","n":6,"shape":"star","options":[4,2,6,8],"answerIndex":2,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"count","prompt":"Ada berapa bintang?","n":6,"shape":"star","options":[4,2,5,6],"answerIndex":3,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":8,"right":6,"options":["Kiri","Kanan"],"answerIndex":0,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"word","prompt":"Angka berapakah \"sepuluh\"?","n":10,"options":[6,8,10,13],"answerIndex":2,"hint":"Baca kata angkanya lalu cocokkan simbolnya."}
  ] },
  { id:33, items: [
    {"type":"word","prompt":"Angka berapakah \"dua\"?","n":2,"options":[3,1,4,2],"answerIndex":3,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":3,"options":["tujuh","satu","tiga","enam"],"answerIndex":2,"hint":"Nama angka 3 adalah \"tiga\"."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":8,"a":7,"b":1,"options":[6,11,9,8],"answerIndex":3,"hint":"Jumlahkan 7 dan 1."},
    {"type":"count","prompt":"Ada berapa lingkaran?","n":1,"shape":"circle","options":[3,5,4,1],"answerIndex":3,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":9,"a":6,"b":3,"options":[9,6,12,8],"answerIndex":0,"hint":"Jumlahkan 6 dan 3."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":3,"right":8,"options":["Kiri","Kanan"],"answerIndex":1,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"count","prompt":"Ada berapa bintang?","n":7,"shape":"star","options":[9,3,8,7],"answerIndex":3,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":5,"seq":[null,6,7,8],"options":[2,5,4,8],"answerIndex":1,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":2200,"coins":[1000,1000,100,100],"options":[3200,1700,2200,2300],"answerIndex":2,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":6,"seq":[5,null,7,8],"options":[8,3,10,6],"answerIndex":3,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":1,"right":7,"options":["Kiri","Kanan"],"answerIndex":1,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":7,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."}
  ] },
  { id:34, items: [
    {"type":"count","prompt":"Ada berapa hati?","n":6,"shape":"heart","options":[6,3,9,10],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":800,"coins":[200,500,100],"options":[1300,900,1800,800],"answerIndex":3,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":5,"options":["lima","sembilan","tiga","enam"],"answerIndex":0,"hint":"Nama angka 5 adalah \"lima\"."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":6,"seq":[3,4,5,null],"options":[6,8,7,3],"answerIndex":0,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":7,"a":6,"b":1,"options":[3,5,7,4],"answerIndex":2,"hint":"Jumlahkan 6 dan 1."},
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":7,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":7,"right":9,"options":["Kiri","Kanan"],"answerIndex":1,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"word","prompt":"Angka berapakah \"satu\"?","n":1,"options":[4,5,2,1],"answerIndex":3,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":10,"seq":[7,8,9,null],"options":[11,12,9,10],"answerIndex":3,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":6,"right":5,"options":["Kiri","Kanan"],"answerIndex":0,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":8,"a":6,"b":2,"options":[7,11,12,8],"answerIndex":3,"hint":"Jumlahkan 6 dan 2."},
    {"type":"count","prompt":"Ada berapa bintang?","n":8,"shape":"star","options":[8,12,6,7],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."}
  ] },
  { id:35, items: [
    {"type":"count","prompt":"Ada berapa segitiga?","n":8,"shape":"triangle","options":[6,7,8,4],"answerIndex":2,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"word","prompt":"Angka berapakah \"tiga\"?","n":3,"options":[3,7,4,5],"answerIndex":0,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"count","prompt":"Ada berapa hati?","n":4,"shape":"heart","options":[2,7,4,8],"answerIndex":2,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":6,"seq":[3,4,5,null],"options":[6,4,7,2],"answerIndex":0,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":3,"options":["lima","empat","tiga","dua"],"answerIndex":2,"hint":"Nama angka 3 adalah \"tiga\"."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":3,"right":1,"options":["Kiri","Kanan"],"answerIndex":0,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":5,"seq":[null,6,7,8],"options":[4,5,7,1],"answerIndex":1,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":1000,"coins":[500,500],"options":[1100,1200,1000,2000],"answerIndex":2,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":8,"a":7,"b":1,"options":[9,8,11,6],"answerIndex":1,"hint":"Jumlahkan 7 dan 1."},
    {"type":"write","prompt":"Tulis angka untuk kata \"enam\".","n":6,"mode":"word","hint":"Kata \"enam\" artinya angka 6."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":7,"a":4,"b":3,"options":[8,3,9,7],"answerIndex":3,"hint":"Jumlahkan 4 dan 3."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":10,"right":9,"options":["Kiri","Kanan"],"answerIndex":0,"hint":"Bandingkan jumlah titik kiri dan kanan."}
  ] },
  { id:36, items: [
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":8,"options":["sepuluh","dua belas","sebelas","delapan"],"answerIndex":3,"hint":"Nama angka 8 adalah \"delapan\"."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":5,"right":2,"options":["Kiri","Kanan"],"answerIndex":0,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":2,"seq":[1,null,3,4],"options":[1,6,2,4],"answerIndex":2,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"count","prompt":"Ada berapa lingkaran?","n":7,"shape":"circle","options":[7,11,3,4],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":1600,"coins":[100,1000,500],"options":[1500,2600,1800,1600],"answerIndex":3,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":3,"seq":[2,null,4,5],"options":[6,4,3,2],"answerIndex":2,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"write","prompt":"Tulis angka untuk kata \"dua\".","n":2,"mode":"word","hint":"Kata \"dua\" artinya angka 2."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":3,"right":2,"options":["Kiri","Kanan"],"answerIndex":0,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":10,"a":6,"b":4,"options":[10,8,12,9],"answerIndex":0,"hint":"Jumlahkan 6 dan 4."},
    {"type":"word","prompt":"Angka berapakah \"delapan\"?","n":8,"options":[7,12,4,8],"answerIndex":3,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":6,"a":3,"b":3,"options":[2,5,6,9],"answerIndex":2,"hint":"Jumlahkan 3 dan 3."},
    {"type":"count","prompt":"Ada berapa segitiga?","n":2,"shape":"triangle","options":[3,2,5,6],"answerIndex":1,"hint":"Hitung satu per satu dengan pelan."}
  ] },
  { id:37, items: [
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":2,"right":6,"options":["Kiri","Kanan"],"answerIndex":1,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":8,"a":1,"b":7,"options":[5,8,4,7],"answerIndex":1,"hint":"Jumlahkan 1 dan 7."},
    {"type":"write","prompt":"Tulis angka untuk kata \"delapan\".","n":8,"mode":"word","hint":"Kata \"delapan\" artinya angka 8."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":3,"seq":[2,null,4,5],"options":[3,6,7,4],"answerIndex":0,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":1700,"coins":[200,500,1000],"options":[1200,1700,700,2700],"answerIndex":1,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"word","prompt":"Angka berapakah \"enam\"?","n":6,"options":[3,10,5,6],"answerIndex":3,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":9,"a":8,"b":1,"options":[9,10,6,11],"answerIndex":0,"hint":"Jumlahkan 8 dan 1."},
    {"type":"count","prompt":"Ada berapa lingkaran?","n":2,"shape":"circle","options":[6,2,5,4],"answerIndex":1,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"count","prompt":"Ada berapa kotak?","n":4,"shape":"square","options":[6,1,4,3],"answerIndex":2,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":5,"right":2,"options":["Kiri","Kanan"],"answerIndex":0,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":3,"seq":[1,2,null,4],"options":[5,1,3,7],"answerIndex":2,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":4,"options":["enam","dua","empat","tujuh"],"answerIndex":2,"hint":"Nama angka 4 adalah \"empat\"."}
  ] },
  { id:38, items: [
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":7,"a":3,"b":4,"options":[4,10,6,7],"answerIndex":3,"hint":"Jumlahkan 3 dan 4."},
    {"type":"count","prompt":"Ada berapa lingkaran?","n":5,"shape":"circle","options":[3,1,5,2],"answerIndex":2,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":2,"right":1,"options":["Kiri","Kanan"],"answerIndex":0,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"word","prompt":"Angka berapakah \"satu\"?","n":1,"options":[4,2,1,5],"answerIndex":2,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":5,"seq":[3,4,null,6],"options":[7,5,4,8],"answerIndex":1,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":3,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":1,"seq":[null,2,3,4],"options":[3,5,1,4],"answerIndex":2,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":4,"a":3,"b":1,"options":[6,4,2,7],"answerIndex":1,"hint":"Jumlahkan 3 dan 1."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":1200,"coins":[500,500,100,100],"options":[1200,1400,200,1000],"answerIndex":0,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":6,"options":["delapan","enam","tujuh","dua"],"answerIndex":1,"hint":"Nama angka 6 adalah \"enam\"."},
    {"type":"count","prompt":"Ada berapa bintang?","n":5,"shape":"star","options":[1,6,2,5],"answerIndex":3,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":5,"right":7,"options":["Kiri","Kanan"],"answerIndex":1,"hint":"Bandingkan jumlah titik kiri dan kanan."}
  ] },
  { id:39, items: [
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":7,"options":["empat","tujuh","tiga","sebelas"],"answerIndex":1,"hint":"Nama angka 7 adalah \"tujuh\"."},
    {"type":"word","prompt":"Angka berapakah \"empat\"?","n":4,"options":[4,5,3,8],"answerIndex":0,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"count","prompt":"Ada berapa bintang?","n":3,"shape":"star","options":[2,5,3,6],"answerIndex":2,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"write","prompt":"Tulis angka untuk kata \"delapan\".","n":8,"mode":"word","hint":"Kata \"delapan\" artinya angka 8."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":3,"right":5,"options":["Kiri","Kanan"],"answerIndex":1,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":9,"a":8,"b":1,"options":[6,12,9,5],"answerIndex":2,"hint":"Jumlahkan 8 dan 1."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":600,"coins":[500,100],"options":[100,600,1600,400],"answerIndex":1,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":9,"a":8,"b":1,"options":[11,9,12,7],"answerIndex":1,"hint":"Jumlahkan 8 dan 1."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":10,"right":3,"options":["Kiri","Kanan"],"answerIndex":0,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":3,"seq":[1,2,null,4],"options":[4,5,7,3],"answerIndex":3,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"count","prompt":"Ada berapa bintang?","n":8,"shape":"star","options":[4,5,8,9],"answerIndex":2,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":10,"seq":[7,8,9,null],"options":[9,7,13,10],"answerIndex":3,"hint":"Lihat angka sebelum dan sesudahnya."}
  ] },
  { id:40, items: [
    {"type":"count","prompt":"Ada berapa hati?","n":4,"shape":"heart","options":[1,5,2,4],"answerIndex":3,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":5,"seq":[4,null,6,7],"options":[7,8,1,5],"answerIndex":3,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":5,"a":2,"b":3,"options":[9,5,7,2],"answerIndex":1,"hint":"Jumlahkan 2 dan 3."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":400,"coins":[100,100,200],"options":[200,300,500,400],"answerIndex":3,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":8,"right":5,"options":["Kiri","Kanan"],"answerIndex":0,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":3,"seq":[2,null,4,5],"options":[1,2,6,3],"answerIndex":3,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":3,"options":["satu","enam","tujuh","tiga"],"answerIndex":3,"hint":"Nama angka 3 adalah \"tiga\"."},
    {"type":"count","prompt":"Ada berapa lingkaran?","n":8,"shape":"circle","options":[7,10,8,12],"answerIndex":2,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"word","prompt":"Angka berapakah \"empat\"?","n":4,"options":[2,4,3,6],"answerIndex":1,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":10,"a":4,"b":6,"options":[13,10,7,14],"answerIndex":1,"hint":"Jumlahkan 4 dan 6."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":10,"right":7,"options":["Kiri","Kanan"],"answerIndex":0,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"write","prompt":"Tulis angka untuk kata \"lima\".","n":5,"mode":"word","hint":"Kata \"lima\" artinya angka 5."}
  ] },
  { id:41, items: [
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":8,"a":3,"b":5,"options":[4,9,8,11],"answerIndex":2,"hint":"Jumlahkan 3 dan 5."},
    {"type":"count","prompt":"Ada berapa bintang?","n":2,"shape":"star","options":[3,6,5,2],"answerIndex":3,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":6,"seq":[5,null,7,8],"options":[3,9,6,5],"answerIndex":2,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":2,"right":7,"options":["Kiri","Kanan"],"answerIndex":1,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":700,"coins":[200,500],"options":[700,200,800,900],"answerIndex":0,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":8,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":7,"a":2,"b":5,"options":[3,4,6,7],"answerIndex":3,"hint":"Jumlahkan 2 dan 5."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":3,"options":["tujuh","tiga","satu","enam"],"answerIndex":1,"hint":"Nama angka 3 adalah \"tiga\"."},
    {"type":"word","prompt":"Angka berapakah \"enam\"?","n":6,"options":[8,7,6,10],"answerIndex":2,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"count","prompt":"Ada berapa lingkaran?","n":7,"shape":"circle","options":[11,10,7,3],"answerIndex":2,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":4,"seq":[1,2,3,null],"options":[3,7,1,4],"answerIndex":3,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":9,"right":2,"options":["Kiri","Kanan"],"answerIndex":0,"hint":"Bandingkan jumlah titik kiri dan kanan."}
  ] },
  { id:42, items: [
    {"type":"count","prompt":"Ada berapa bintang?","n":4,"shape":"star","options":[4,5,1,6],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":600,"coins":[500,100],"options":[600,800,700,400],"answerIndex":0,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":2,"options":["lima","dua","tiga","enam"],"answerIndex":1,"hint":"Nama angka 2 adalah \"dua\"."},
    {"type":"count","prompt":"Ada berapa kotak?","n":4,"shape":"square","options":[4,1,6,8],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":8,"a":6,"b":2,"options":[8,4,5,9],"answerIndex":0,"hint":"Jumlahkan 6 dan 2."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":8,"seq":[5,6,7,null],"options":[6,8,9,4],"answerIndex":1,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":8,"a":7,"b":1,"options":[8,5,10,9],"answerIndex":0,"hint":"Jumlahkan 7 dan 1."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":2,"seq":[1,null,3,4],"options":[1,5,2,4],"answerIndex":2,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":4,"right":3,"options":["Kiri","Kanan"],"answerIndex":0,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"word","prompt":"Angka berapakah \"lima\"?","n":5,"options":[8,5,4,2],"answerIndex":1,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":7,"right":10,"options":["Kiri","Kanan"],"answerIndex":1,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"write","prompt":"Tulis angka untuk kata \"satu\".","n":1,"mode":"word","hint":"Kata \"satu\" artinya angka 1."}
  ] },
  { id:43, items: [
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":6,"a":3,"b":3,"options":[7,6,3,5],"answerIndex":1,"hint":"Jumlahkan 3 dan 3."},
    {"type":"count","prompt":"Ada berapa kotak?","n":5,"shape":"square","options":[5,6,8,4],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":1,"seq":[null,2,3,4],"options":[1,2,5,3],"answerIndex":0,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":5,"right":3,"options":["Kiri","Kanan"],"answerIndex":0,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"word","prompt":"Angka berapakah \"delapan\"?","n":8,"options":[10,8,7,6],"answerIndex":1,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"count","prompt":"Ada berapa segitiga?","n":1,"shape":"triangle","options":[1,5,2,4],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":3,"right":5,"options":["Kiri","Kanan"],"answerIndex":1,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":1200,"coins":[100,100,1000],"options":[700,2200,1200,1100],"answerIndex":2,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":9,"a":7,"b":2,"options":[10,9,7,13],"answerIndex":1,"hint":"Jumlahkan 7 dan 2."},
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":5,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":3,"seq":[1,2,null,4],"options":[1,2,3,7],"answerIndex":2,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":3,"options":["tiga","satu","dua","empat"],"answerIndex":0,"hint":"Nama angka 3 adalah \"tiga\"."}
  ] },
  { id:44, items: [
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":4,"seq":[null,5,6,7],"options":[1,8,7,4],"answerIndex":3,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"word","prompt":"Angka berapakah \"empat\"?","n":4,"options":[8,1,4,2],"answerIndex":2,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":2,"a":1,"b":1,"options":[2,6,5,4],"answerIndex":0,"hint":"Jumlahkan 1 dan 1."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":2200,"coins":[200,1000,1000],"options":[2300,2200,3200,2000],"answerIndex":1,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":9,"a":8,"b":1,"options":[6,12,9,5],"answerIndex":2,"hint":"Jumlahkan 8 dan 1."},
    {"type":"count","prompt":"Ada berapa hati?","n":6,"shape":"heart","options":[9,6,7,4],"answerIndex":1,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":8,"right":9,"options":["Kiri","Kanan"],"answerIndex":1,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":1,"options":["lima","tiga","satu","dua"],"answerIndex":2,"hint":"Nama angka 1 adalah \"satu\"."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":8,"right":3,"options":["Kiri","Kanan"],"answerIndex":0,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"count","prompt":"Ada berapa hati?","n":1,"shape":"heart","options":[3,1,2,5],"answerIndex":1,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":3,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":7,"seq":[6,null,8,9],"options":[3,10,7,8],"answerIndex":2,"hint":"Lihat angka sebelum dan sesudahnya."}
  ] },
  { id:45, items: [
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":5,"a":3,"b":2,"options":[2,5,8,6],"answerIndex":1,"hint":"Jumlahkan 3 dan 2."},
    {"type":"count","prompt":"Ada berapa segitiga?","n":4,"shape":"triangle","options":[3,7,4,8],"answerIndex":2,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":5,"seq":[3,4,null,6],"options":[5,6,9,3],"answerIndex":0,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":8,"a":7,"b":1,"options":[8,7,12,10],"answerIndex":0,"hint":"Jumlahkan 7 dan 1."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":4,"right":8,"options":["Kiri","Kanan"],"answerIndex":1,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"word","prompt":"Angka berapakah \"tiga\"?","n":3,"options":[3,6,4,7],"answerIndex":0,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":9,"right":5,"options":["Kiri","Kanan"],"answerIndex":0,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":8,"options":["delapan","enam","sembilan","empat"],"answerIndex":0,"hint":"Nama angka 8 adalah \"delapan\"."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":5,"seq":[3,4,null,6],"options":[5,8,4,9],"answerIndex":0,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":9,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."},
    {"type":"count","prompt":"Ada berapa kotak?","n":5,"shape":"square","options":[2,7,5,6],"answerIndex":2,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":900,"coins":[100,100,500,200],"options":[1000,900,700,800],"answerIndex":1,"hint":"Jumlahkan nilai setiap koin/uang."}
  ] },
  { id:46, items: [
    {"type":"word","prompt":"Angka berapakah \"empat\"?","n":4,"options":[7,4,6,3],"answerIndex":1,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"write","prompt":"Tulis angka untuk kata \"satu\".","n":1,"mode":"word","hint":"Kata \"satu\" artinya angka 1."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":9,"a":6,"b":3,"options":[6,9,10,8],"answerIndex":1,"hint":"Jumlahkan 6 dan 3."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":5,"seq":[2,3,4,null],"options":[1,8,7,5],"answerIndex":3,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":4,"right":7,"options":["Kiri","Kanan"],"answerIndex":1,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":500,"coins":[200,100,200],"options":[500,600,1500,300],"answerIndex":0,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"count","prompt":"Ada berapa segitiga?","n":5,"shape":"triangle","options":[1,5,9,6],"answerIndex":1,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"count","prompt":"Ada berapa bintang?","n":1,"shape":"star","options":[4,2,3,1],"answerIndex":3,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":7,"a":5,"b":2,"options":[8,7,4,3],"answerIndex":1,"hint":"Jumlahkan 5 dan 2."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":9,"options":["tiga belas","sembilan","dua belas","delapan"],"answerIndex":1,"hint":"Nama angka 9 adalah \"sembilan\"."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":11,"right":9,"options":["Kiri","Kanan"],"answerIndex":0,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":10,"seq":[7,8,9,null],"options":[9,11,10,8],"answerIndex":2,"hint":"Lihat angka sebelum dan sesudahnya."}
  ] },
  { id:47, items: [
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":9,"a":2,"b":7,"options":[6,9,10,7],"answerIndex":1,"hint":"Jumlahkan 2 dan 7."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":1,"right":3,"options":["Kiri","Kanan"],"answerIndex":1,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":8,"a":7,"b":1,"options":[11,8,5,12],"answerIndex":1,"hint":"Jumlahkan 7 dan 1."},
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":7,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":4,"seq":[null,5,6,7],"options":[2,5,8,4],"answerIndex":3,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":8,"options":["sepuluh","delapan","sembilan","enam"],"answerIndex":1,"hint":"Nama angka 8 adalah \"delapan\"."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":9,"seq":[7,8,null,10],"options":[7,9,13,8],"answerIndex":1,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"count","prompt":"Ada berapa kotak?","n":8,"shape":"square","options":[12,10,8,7],"answerIndex":2,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"word","prompt":"Angka berapakah \"empat\"?","n":4,"options":[6,8,4,5],"answerIndex":2,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":7,"right":12,"options":["Kiri","Kanan"],"answerIndex":1,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"count","prompt":"Ada berapa hati?","n":12,"shape":"heart","options":[12,10,16,13],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":1800,"coins":[1000,200,500,100],"options":[1700,1600,1900,1800],"answerIndex":3,"hint":"Jumlahkan nilai setiap koin/uang."}
  ] },
  { id:48, items: [
    {"type":"count","prompt":"Ada berapa segitiga?","n":4,"shape":"triangle","options":[2,8,1,4],"answerIndex":3,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":3,"seq":[1,2,null,4],"options":[3,1,4,5],"answerIndex":0,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":10,"a":8,"b":2,"options":[12,6,11,10],"answerIndex":3,"hint":"Jumlahkan 8 dan 2."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":5,"seq":[null,6,7,8],"options":[2,3,5,6],"answerIndex":2,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":2,"right":3,"options":["Kiri","Kanan"],"answerIndex":1,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":9,"a":4,"b":5,"options":[7,9,11,6],"answerIndex":1,"hint":"Jumlahkan 4 dan 5."},
    {"type":"count","prompt":"Ada berapa bintang?","n":6,"shape":"star","options":[8,9,7,6],"answerIndex":3,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"word","prompt":"Angka berapakah \"tujuh\"?","n":7,"options":[3,4,10,7],"answerIndex":3,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":1,"right":5,"options":["Kiri","Kanan"],"answerIndex":1,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":6,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":4,"options":["enam","tujuh","empat","delapan"],"answerIndex":2,"hint":"Nama angka 4 adalah \"empat\"."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":900,"coins":[500,200,200],"options":[1000,1400,900,1900],"answerIndex":2,"hint":"Jumlahkan nilai setiap koin/uang."}
  ] },
  { id:49, items: [
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":1,"right":10,"options":["Kiri","Kanan"],"answerIndex":1,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":300,"coins":[100,200],"options":[300,100,500,800],"answerIndex":0,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":3,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":6,"seq":[5,null,7,8],"options":[8,4,6,9],"answerIndex":2,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":7,"a":6,"b":1,"options":[4,8,7,10],"answerIndex":2,"hint":"Jumlahkan 6 dan 1."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":9,"options":["tujuh","dua belas","sembilan","sepuluh"],"answerIndex":2,"hint":"Nama angka 9 adalah \"sembilan\"."},
    {"type":"count","prompt":"Ada berapa bintang?","n":8,"shape":"star","options":[10,9,8,6],"answerIndex":2,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"word","prompt":"Angka berapakah \"delapan\"?","n":8,"options":[8,10,5,9],"answerIndex":0,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":9,"seq":[6,7,8,null],"options":[10,8,7,9],"answerIndex":3,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"count","prompt":"Ada berapa lingkaran?","n":2,"shape":"circle","options":[4,1,5,2],"answerIndex":3,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":9,"right":12,"options":["Kiri","Kanan"],"answerIndex":1,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":12,"a":9,"b":3,"options":[12,8,15,13],"answerIndex":0,"hint":"Jumlahkan 9 dan 3."}
  ] },
  { id:50, items: [
    {"type":"word","prompt":"Angka berapakah \"satu\"?","n":1,"options":[1,3,5,2],"answerIndex":0,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":1,"right":3,"options":["Kiri","Kanan"],"answerIndex":1,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":10,"options":["sebelas","tiga belas","enam","sepuluh"],"answerIndex":3,"hint":"Nama angka 10 adalah \"sepuluh\"."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":7,"right":3,"options":["Kiri","Kanan"],"answerIndex":0,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":2,"a":1,"b":1,"options":[5,6,2,1],"answerIndex":2,"hint":"Jumlahkan 1 dan 1."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":2,"seq":[null,3,4,5],"options":[1,2,4,3],"answerIndex":1,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":4,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":9,"seq":[8,null,10,11],"options":[5,9,7,8],"answerIndex":1,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"count","prompt":"Ada berapa kotak?","n":2,"shape":"square","options":[3,6,1,2],"answerIndex":3,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":12,"a":6,"b":6,"options":[11,8,12,15],"answerIndex":2,"hint":"Jumlahkan 6 dan 6."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":800,"coins":[100,200,500],"options":[900,800,1000,1300],"answerIndex":1,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"count","prompt":"Ada berapa hati?","n":10,"shape":"heart","options":[13,8,14,10],"answerIndex":3,"hint":"Hitung satu per satu dengan pelan."}
  ] },
  { id:51, items: [
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":1000,"coins":[500,500],"options":[1100,1200,1000,1500],"answerIndex":2,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"count","prompt":"Ada berapa bintang?","n":10,"shape":"star","options":[6,13,8,10],"answerIndex":3,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":7,"a":6,"b":1,"options":[3,7,6,9],"answerIndex":1,"hint":"Jumlahkan 6 dan 1."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":4,"seq":[2,3,null,5],"options":[4,3,7,6],"answerIndex":0,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"write","prompt":"Tulis angka untuk kata \"satu\".","n":1,"mode":"word","hint":"Kata \"satu\" artinya angka 1."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":4,"right":9,"options":["Kiri","Kanan"],"answerIndex":1,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":7,"seq":[6,null,8,9],"options":[3,6,10,7],"answerIndex":3,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":1,"options":["tiga","satu","empat","dua"],"answerIndex":1,"hint":"Nama angka 1 adalah \"satu\"."},
    {"type":"word","prompt":"Angka berapakah \"enam\"?","n":6,"options":[8,7,6,2],"answerIndex":2,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"count","prompt":"Ada berapa bintang?","n":12,"shape":"star","options":[16,14,10,12],"answerIndex":3,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":1300,"coins":[500,100,200,500],"options":[1100,1200,1300,1400],"answerIndex":2,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":5,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."}
  ] },
  { id:52, items: [
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":2,"options":["satu","dua","lima","enam"],"answerIndex":1,"hint":"Nama angka 2 adalah \"dua\"."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":3,"right":2,"options":["Kiri","Kanan"],"answerIndex":0,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":7,"seq":[5,6,null,8],"options":[9,11,7,4],"answerIndex":2,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":1900,"coins":[200,500,200,1000],"options":[1900,2400,2900,1700],"answerIndex":0,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"count","prompt":"Ada berapa bintang?","n":10,"shape":"star","options":[6,11,10,7],"answerIndex":2,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":700,"coins":[500,200],"options":[1700,700,900,600],"answerIndex":1,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":1,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."},
    {"type":"word","prompt":"Angka berapakah \"empat\"?","n":4,"options":[6,1,2,4],"answerIndex":3,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":10,"a":5,"b":5,"options":[12,10,7,8],"answerIndex":1,"hint":"Jumlahkan 5 dan 5."},
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":1,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":9,"seq":[null,10,11,12],"options":[9,10,5,12],"answerIndex":0,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"count","prompt":"Ada berapa kotak?","n":11,"shape":"square","options":[11,12,15,13],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."}
  ] },
  { id:53, items: [
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":4,"seq":[3,null,5,6],"options":[2,3,5,4],"answerIndex":3,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":300,"coins":[200,100],"options":[200,300,500,400],"answerIndex":1,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":2,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":6,"right":10,"options":["Kiri","Kanan"],"answerIndex":1,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":1400,"coins":[500,500,200,200],"options":[1200,1400,1300,1500],"answerIndex":1,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"count","prompt":"Ada berapa bintang?","n":8,"shape":"star","options":[9,6,8,11],"answerIndex":2,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":5,"a":3,"b":2,"options":[6,8,7,5],"answerIndex":3,"hint":"Jumlahkan 3 dan 2."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":7,"seq":[4,5,6,null],"options":[5,3,8,7],"answerIndex":3,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"word","prompt":"Angka berapakah \"dua belas\"?","n":12,"options":[12,13,15,16],"answerIndex":0,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":6,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":12,"options":["sepuluh","tiga belas","dua belas","delapan"],"answerIndex":2,"hint":"Nama angka 12 adalah \"dua belas\"."},
    {"type":"count","prompt":"Ada berapa kotak?","n":11,"shape":"square","options":[10,11,15,12],"answerIndex":1,"hint":"Hitung satu per satu dengan pelan."}
  ] },
  { id:54, items: [
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":10,"right":7,"options":["Kiri","Kanan"],"answerIndex":0,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":4,"seq":[2,3,null,5],"options":[4,3,2,5],"answerIndex":0,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"write","prompt":"Tulis angka untuk kata \"empat\".","n":4,"mode":"word","hint":"Kata \"empat\" artinya angka 4."},
    {"type":"word","prompt":"Angka berapakah \"tiga\"?","n":3,"options":[6,4,2,3],"answerIndex":3,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":10,"a":6,"b":4,"options":[10,13,6,7],"answerIndex":0,"hint":"Jumlahkan 6 dan 4."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":1200,"coins":[200,500,500],"options":[1200,1700,1300,1400],"answerIndex":0,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":6,"options":["tiga","lima","enam","sembilan"],"answerIndex":2,"hint":"Nama angka 6 adalah \"enam\"."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":9,"seq":[7,8,null,10],"options":[6,7,10,9],"answerIndex":3,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":2200,"coins":[1000,500,500,200],"options":[1200,2200,3200,2000],"answerIndex":1,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"count","prompt":"Ada berapa bintang?","n":11,"shape":"star","options":[11,9,8,12],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"count","prompt":"Ada berapa hati?","n":12,"shape":"heart","options":[12,9,8,15],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":1,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."}
  ] },
  { id:55, items: [
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":7,"right":10,"options":["Kiri","Kanan"],"answerIndex":1,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"word","prompt":"Angka berapakah \"enam\"?","n":6,"options":[2,10,6,3],"answerIndex":2,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":6,"options":["enam","tiga","dua","empat"],"answerIndex":0,"hint":"Nama angka 6 adalah \"enam\"."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":300,"coins":[200,100],"options":[1300,800,500,300],"answerIndex":3,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":9,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":4,"a":1,"b":3,"options":[8,3,4,5],"answerIndex":2,"hint":"Jumlahkan 1 dan 3."},
    {"type":"count","prompt":"Ada berapa hati?","n":6,"shape":"heart","options":[5,7,8,6],"answerIndex":3,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":2,"seq":[null,3,4,5],"options":[6,2,5,4],"answerIndex":1,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"count","prompt":"Ada berapa segitiga?","n":8,"shape":"triangle","options":[8,12,7,9],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"write","prompt":"Tulis angka untuk kata \"sepuluh\".","n":10,"mode":"word","hint":"Kata \"sepuluh\" artinya angka 10."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":2,"seq":[1,null,3,4],"options":[2,6,1,5],"answerIndex":0,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":1700,"coins":[200,500,1000],"options":[1900,1800,1700,700],"answerIndex":2,"hint":"Jumlahkan nilai setiap koin/uang."}
  ] },
  { id:56, items: [
    {"type":"count","prompt":"Ada berapa bintang?","n":1,"shape":"star","options":[4,5,1,2],"answerIndex":2,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":10,"right":3,"options":["Kiri","Kanan"],"answerIndex":0,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":9,"options":["lima","sembilan","sepuluh","enam"],"answerIndex":1,"hint":"Nama angka 9 adalah \"sembilan\"."},
    {"type":"write","prompt":"Tulis angka untuk kata \"lima\".","n":5,"mode":"word","hint":"Kata \"lima\" artinya angka 5."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":1200,"coins":[200,1000],"options":[1100,1300,1200,700],"answerIndex":2,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":4,"seq":[2,3,null,5],"options":[7,1,4,2],"answerIndex":2,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":7,"a":4,"b":3,"options":[9,11,7,4],"answerIndex":2,"hint":"Jumlahkan 4 dan 3."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":5,"seq":[4,null,6,7],"options":[6,7,3,5],"answerIndex":3,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":200,"coins":[100,100],"options":[100,200,400,300],"answerIndex":1,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"word","prompt":"Angka berapakah \"sembilan\"?","n":9,"options":[7,9,10,13],"answerIndex":1,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"count","prompt":"Ada berapa kotak?","n":12,"shape":"square","options":[14,15,12,8],"answerIndex":2,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"write","prompt":"Tulis angka untuk kata \"tujuh\".","n":7,"mode":"word","hint":"Kata \"tujuh\" artinya angka 7."}
  ] },
  { id:57, items: [
    {"type":"write","prompt":"Tulis angka untuk kata \"empat\".","n":4,"mode":"word","hint":"Kata \"empat\" artinya angka 4."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":6,"a":1,"b":5,"options":[8,6,5,4],"answerIndex":1,"hint":"Jumlahkan 1 dan 5."},
    {"type":"count","prompt":"Ada berapa hati?","n":5,"shape":"heart","options":[9,1,5,7],"answerIndex":2,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":2500,"coins":[1000,500,1000],"options":[2300,3000,1500,2500],"answerIndex":3,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":6,"seq":[3,4,5,null],"options":[6,9,5,3],"answerIndex":0,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":1,"options":["tiga","satu","empat","lima"],"answerIndex":1,"hint":"Nama angka 1 adalah \"satu\"."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":5,"right":3,"options":["Kiri","Kanan"],"answerIndex":0,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"write","prompt":"Tulis angka untuk kata \"satu\".","n":1,"mode":"word","hint":"Kata \"satu\" artinya angka 1."},
    {"type":"word","prompt":"Angka berapakah \"tiga\"?","n":3,"options":[4,7,3,5],"answerIndex":2,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":1000,"coins":[500,500],"options":[1000,1500,800,500],"answerIndex":0,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"count","prompt":"Ada berapa segitiga?","n":5,"shape":"triangle","options":[5,4,6,2],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":9,"seq":[6,7,8,null],"options":[10,9,12,13],"answerIndex":1,"hint":"Lihat angka sebelum dan sesudahnya."}
  ] },
  { id:58, items: [
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":8,"options":["tujuh","sepuluh","lima","delapan"],"answerIndex":3,"hint":"Nama angka 8 adalah \"delapan\"."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":1300,"coins":[1000,200,100],"options":[1100,1500,300,1300],"answerIndex":3,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"word","prompt":"Angka berapakah \"tujuh\"?","n":7,"options":[7,10,4,3],"answerIndex":0,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"count","prompt":"Ada berapa lingkaran?","n":7,"shape":"circle","options":[11,7,4,6],"answerIndex":1,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":5,"seq":[4,null,6,7],"options":[7,6,2,5],"answerIndex":3,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":7,"a":2,"b":5,"options":[10,4,11,7],"answerIndex":3,"hint":"Jumlahkan 2 dan 5."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":1500,"coins":[1000,100,200,200],"options":[1600,500,1500,1300],"answerIndex":2,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"count","prompt":"Ada berapa segitiga?","n":5,"shape":"triangle","options":[5,7,2,4],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"write","prompt":"Tulis angka untuk kata \"satu\".","n":1,"mode":"word","hint":"Kata \"satu\" artinya angka 1."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":1,"right":5,"options":["Kiri","Kanan"],"answerIndex":1,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":5,"seq":[4,null,6,7],"options":[7,9,5,6],"answerIndex":2,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"write","prompt":"Tulis angka untuk kata \"tujuh\".","n":7,"mode":"word","hint":"Kata \"tujuh\" artinya angka 7."}
  ] },
  { id:59, items: [
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":8,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":7,"a":2,"b":5,"options":[8,4,10,7],"answerIndex":3,"hint":"Jumlahkan 2 dan 5."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":300,"coins":[100,200],"options":[300,1300,400,200],"answerIndex":0,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":2,"options":["tiga","satu","empat","dua"],"answerIndex":3,"hint":"Nama angka 2 adalah \"dua\"."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":5,"seq":[null,6,7,8],"options":[1,5,9,7],"answerIndex":1,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"count","prompt":"Ada berapa kotak?","n":7,"shape":"square","options":[9,3,8,7],"answerIndex":3,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":8,"right":2,"options":["Kiri","Kanan"],"answerIndex":0,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"word","prompt":"Angka berapakah \"satu\"?","n":1,"options":[1,5,2,4],"answerIndex":0,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"count","prompt":"Ada berapa segitiga?","n":5,"shape":"triangle","options":[6,3,5,9],"answerIndex":2,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":2,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":2,"seq":[null,3,4,5],"options":[6,2,5,3],"answerIndex":1,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":900,"coins":[100,100,200,500],"options":[900,1400,400,700],"answerIndex":0,"hint":"Jumlahkan nilai setiap koin/uang."}
  ] },
  { id:60, items: [
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":9,"seq":[6,7,8,null],"options":[9,13,12,7],"answerIndex":0,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":10,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":1,"right":7,"options":["Kiri","Kanan"],"answerIndex":1,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"count","prompt":"Ada berapa segitiga?","n":8,"shape":"triangle","options":[9,8,5,4],"answerIndex":1,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":3,"seq":[2,null,4,5],"options":[6,3,2,1],"answerIndex":1,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":1400,"coins":[200,100,100,1000],"options":[1500,900,1300,1400],"answerIndex":3,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":9,"a":2,"b":7,"options":[10,9,6,11],"answerIndex":1,"hint":"Jumlahkan 2 dan 7."},
    {"type":"count","prompt":"Ada berapa lingkaran?","n":1,"shape":"circle","options":[4,3,2,1],"answerIndex":3,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"word","prompt":"Angka berapakah \"sepuluh\"?","n":10,"options":[6,10,8,13],"answerIndex":1,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":9,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":3000,"coins":[1000,1000,1000],"options":[2900,2800,4000,3000],"answerIndex":3,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":11,"options":["sebelas","dua belas","tiga belas","empat belas"],"answerIndex":0,"hint":"Nama angka 11 adalah \"sebelas\"."}
  ] },
  { id:61, items: [
    {"type":"count","prompt":"Ada berapa segitiga?","n":1,"shape":"triangle","options":[5,4,1,3],"answerIndex":2,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":8,"a":3,"b":5,"options":[9,11,8,7],"answerIndex":2,"hint":"Jumlahkan 3 dan 5."},
    {"type":"write","prompt":"Tulis angka untuk kata \"delapan\".","n":8,"mode":"word","hint":"Kata \"delapan\" artinya angka 8."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":9,"options":["lima","sembilan","tujuh","sepuluh"],"answerIndex":1,"hint":"Nama angka 9 adalah \"sembilan\"."},
    {"type":"write","prompt":"Tulis angka untuk kata \"delapan\".","n":8,"mode":"word","hint":"Kata \"delapan\" artinya angka 8."},
    {"type":"word","prompt":"Angka berapakah \"satu\"?","n":1,"options":[1,2,5,4],"answerIndex":0,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":7000,"coins":[500,500,1000,5000],"options":[7500,6000,7000,5000],"answerIndex":2,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":5,"seq":[null,6,7,8],"options":[6,9,5,4],"answerIndex":2,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":3,"right":6,"options":["Kiri","Kanan"],"answerIndex":1,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"count","prompt":"Ada berapa segitiga?","n":8,"shape":"triangle","options":[4,5,9,8],"answerIndex":3,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":9,"seq":[8,null,10,11],"options":[10,13,9,7],"answerIndex":2,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":6500,"coins":[500,2000,2000,2000],"options":[1500,6000,7500,6500],"answerIndex":3,"hint":"Jumlahkan nilai setiap koin/uang."}
  ] },
  { id:62, items: [
    {"type":"word","prompt":"Angka berapakah \"tiga\"?","n":3,"options":[2,3,6,7],"answerIndex":1,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":8,"seq":[6,7,null,9],"options":[10,8,5,6],"answerIndex":1,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":6000,"coins":[1000,5000],"options":[8000,6000,4000,6500],"answerIndex":1,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"count","prompt":"Ada berapa bintang?","n":8,"shape":"star","options":[11,6,8,7],"answerIndex":2,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"write","prompt":"Tulis angka untuk kata \"delapan\".","n":8,"mode":"word","hint":"Kata \"delapan\" artinya angka 8."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":5,"options":["tiga","dua","sembilan","lima"],"answerIndex":3,"hint":"Nama angka 5 adalah \"lima\"."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":1,"seq":[null,2,3,4],"options":[4,2,3,1],"answerIndex":3,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"count","prompt":"Ada berapa hati?","n":11,"shape":"heart","options":[15,11,13,8],"answerIndex":1,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"write","prompt":"Tulis angka untuk kata \"tiga\".","n":3,"mode":"word","hint":"Kata \"tiga\" artinya angka 3."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":8,"right":5,"options":["Kiri","Kanan"],"answerIndex":0,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":4,"a":3,"b":1,"options":[4,2,8,5],"answerIndex":0,"hint":"Jumlahkan 3 dan 1."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":7000,"coins":[1000,5000,1000],"options":[5000,7000,8000,12000],"answerIndex":1,"hint":"Jumlahkan nilai setiap koin/uang."}
  ] },
  { id:63, items: [
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":2,"right":6,"options":["Kiri","Kanan"],"answerIndex":1,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":2500,"coins":[2000,500],"options":[2500,3500,4500,500],"answerIndex":0,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"word","prompt":"Angka berapakah \"tujuh\"?","n":7,"options":[8,7,11,4],"answerIndex":1,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":3,"seq":[null,4,5,6],"options":[3,7,5,2],"answerIndex":0,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"count","prompt":"Ada berapa bintang?","n":8,"shape":"star","options":[10,8,11,7],"answerIndex":1,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":1,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":1,"seq":[null,2,3,4],"options":[2,5,1,4],"answerIndex":2,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":11,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":3000,"coins":[2000,500,500],"options":[3000,2500,2000,5000],"answerIndex":0,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":1,"options":["lima","satu","tiga","dua"],"answerIndex":1,"hint":"Nama angka 1 adalah \"satu\"."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":12,"a":10,"b":2,"options":[11,15,12,16],"answerIndex":2,"hint":"Jumlahkan 10 dan 2."},
    {"type":"count","prompt":"Ada berapa kotak?","n":1,"shape":"square","options":[3,2,1,5],"answerIndex":2,"hint":"Hitung satu per satu dengan pelan."}
  ] },
  { id:64, items: [
    {"type":"count","prompt":"Ada berapa segitiga?","n":10,"shape":"triangle","options":[9,8,10,7],"answerIndex":2,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":1500,"coins":[500,1000],"options":[2500,1000,6500,1500],"answerIndex":3,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":5,"seq":[4,null,6,7],"options":[1,4,5,7],"answerIndex":2,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"write","prompt":"Tulis angka untuk kata \"dua\".","n":2,"mode":"word","hint":"Kata \"dua\" artinya angka 2."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":1500,"coins":[1000,500],"options":[2000,2500,1500,500],"answerIndex":2,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":7,"options":["sepuluh","tujuh","tiga","sembilan"],"answerIndex":1,"hint":"Nama angka 7 adalah \"tujuh\"."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":4,"right":9,"options":["Kiri","Kanan"],"answerIndex":1,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"write","prompt":"Tulis angka untuk kata \"delapan\".","n":8,"mode":"word","hint":"Kata \"delapan\" artinya angka 8."},
    {"type":"count","prompt":"Ada berapa bintang?","n":6,"shape":"star","options":[6,10,4,7],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"word","prompt":"Angka berapakah \"enam\"?","n":6,"options":[6,2,7,9],"answerIndex":0,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":2,"seq":[1,null,3,4],"options":[4,1,2,3],"answerIndex":2,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":9,"a":7,"b":2,"options":[11,9,7,6],"answerIndex":1,"hint":"Jumlahkan 7 dan 2."}
  ] },
  { id:65, items: [
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":10,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":6,"a":5,"b":1,"options":[9,6,2,10],"answerIndex":1,"hint":"Jumlahkan 5 dan 1."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":3000,"coins":[2000,1000],"options":[2000,3500,3000,4000],"answerIndex":2,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":4,"seq":[3,null,5,6],"options":[3,4,8,5],"answerIndex":1,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":5,"options":["tujuh","empat","lima","enam"],"answerIndex":2,"hint":"Nama angka 5 adalah \"lima\"."},
    {"type":"count","prompt":"Ada berapa kotak?","n":11,"shape":"square","options":[8,10,11,15],"answerIndex":2,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"word","prompt":"Angka berapakah \"delapan\"?","n":8,"options":[5,8,9,11],"answerIndex":1,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":1,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":5,"seq":[4,null,6,7],"options":[7,5,8,9],"answerIndex":1,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"count","prompt":"Ada berapa bintang?","n":1,"shape":"star","options":[4,1,5,2],"answerIndex":1,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":9,"right":11,"options":["Kiri","Kanan"],"answerIndex":1,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":1500,"coins":[1000,500],"options":[1500,3500,1000,500],"answerIndex":0,"hint":"Jumlahkan nilai setiap koin/uang."}
  ] },
  { id:66, items: [
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":3,"seq":[null,4,5,6],"options":[4,3,6,1],"answerIndex":1,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":8,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":8,"options":["delapan","sebelas","enam","sepuluh"],"answerIndex":0,"hint":"Nama angka 8 adalah \"delapan\"."},
    {"type":"count","prompt":"Ada berapa bintang?","n":9,"shape":"star","options":[8,5,9,6],"answerIndex":2,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"word","prompt":"Angka berapakah \"tujuh\"?","n":7,"options":[7,11,5,10],"answerIndex":0,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":11000,"coins":[5000,5000,1000],"options":[13000,12000,11000,16000],"answerIndex":2,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"count","prompt":"Ada berapa lingkaran?","n":8,"shape":"circle","options":[10,4,6,8],"answerIndex":3,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"write","prompt":"Tulis angka untuk kata \"sembilan\".","n":9,"mode":"word","hint":"Kata \"sembilan\" artinya angka 9."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":1500,"coins":[500,1000],"options":[2500,1000,500,1500],"answerIndex":3,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":8,"right":12,"options":["Kiri","Kanan"],"answerIndex":1,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":10,"seq":[7,8,9,null],"options":[10,13,6,7],"answerIndex":0,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":12,"a":7,"b":5,"options":[12,10,9,14],"answerIndex":0,"hint":"Jumlahkan 7 dan 5."}
  ] },
  { id:67, items: [
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":6,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."},
    {"type":"count","prompt":"Ada berapa kotak?","n":3,"shape":"square","options":[3,6,1,7],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":3,"right":10,"options":["Kiri","Kanan"],"answerIndex":1,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":8,"options":["dua belas","sepuluh","sembilan","delapan"],"answerIndex":3,"hint":"Nama angka 8 adalah \"delapan\"."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":10,"a":1,"b":9,"options":[11,14,9,10],"answerIndex":3,"hint":"Jumlahkan 1 dan 9."},
    {"type":"count","prompt":"Ada berapa hati?","n":6,"shape":"heart","options":[6,3,9,8],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"word","prompt":"Angka berapakah \"lima\"?","n":5,"options":[6,7,4,5],"answerIndex":3,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":2000,"coins":[1000,1000],"options":[7000,3000,2500,2000],"answerIndex":3,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":5,"seq":[4,null,6,7],"options":[8,3,5,2],"answerIndex":2,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":12000,"coins":[2000,5000,5000],"options":[12000,17000,14000,13000],"answerIndex":0,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"write","prompt":"Tulis angka untuk kata \"sepuluh\".","n":10,"mode":"word","hint":"Kata \"sepuluh\" artinya angka 10."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":6,"seq":[5,null,7,8],"options":[4,6,8,7],"answerIndex":1,"hint":"Lihat angka sebelum dan sesudahnya."}
  ] },
  { id:68, items: [
    {"type":"count","prompt":"Ada berapa bintang?","n":10,"shape":"star","options":[10,6,12,7],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":13000,"coins":[2000,1000,5000,5000],"options":[15000,13000,8000,12500],"answerIndex":1,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":3,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":6,"seq":[null,7,8,9],"options":[6,8,10,9],"answerIndex":0,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"word","prompt":"Angka berapakah \"sembilan\"?","n":9,"options":[9,6,7,13],"answerIndex":0,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":10,"a":9,"b":1,"options":[9,10,11,7],"answerIndex":1,"hint":"Jumlahkan 9 dan 1."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":11,"options":["lima belas","tujuh","empat belas","sebelas"],"answerIndex":3,"hint":"Nama angka 11 adalah \"sebelas\"."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":6500,"coins":[5000,1000,500],"options":[5500,8500,7000,6500],"answerIndex":3,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"count","prompt":"Ada berapa bintang?","n":10,"shape":"star","options":[13,10,9,12],"answerIndex":1,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":11,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":7,"right":12,"options":["Kiri","Kanan"],"answerIndex":1,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":10,"seq":[8,9,null,11],"options":[12,8,11,10],"answerIndex":3,"hint":"Lihat angka sebelum dan sesudahnya."}
  ] },
  { id:69, items: [
    {"type":"write","prompt":"Tulis angka untuk kata \"lima\".","n":5,"mode":"word","hint":"Kata \"lima\" artinya angka 5."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":6,"seq":[4,5,null,7],"options":[6,7,2,9],"answerIndex":0,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":9,"a":8,"b":1,"options":[9,12,6,10],"answerIndex":0,"hint":"Jumlahkan 8 dan 1."},
    {"type":"count","prompt":"Ada berapa lingkaran?","n":5,"shape":"circle","options":[9,6,5,8],"answerIndex":2,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":7,"right":6,"options":["Kiri","Kanan"],"answerIndex":0,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"word","prompt":"Angka berapakah \"sembilan\"?","n":9,"options":[9,10,5,13],"answerIndex":0,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":4,"options":["dua","satu","empat","tujuh"],"answerIndex":2,"hint":"Nama angka 4 adalah \"empat\"."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":5,"seq":[null,6,7,8],"options":[5,3,2,4],"answerIndex":0,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":4000,"coins":[2000,2000],"options":[4000,6000,4500,3500],"answerIndex":0,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"count","prompt":"Ada berapa kotak?","n":1,"shape":"square","options":[2,1,5,4],"answerIndex":1,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"write","prompt":"Tulis angka untuk kata \"empat\".","n":4,"mode":"word","hint":"Kata \"empat\" artinya angka 4."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":6000,"coins":[5000,1000],"options":[6000,4000,5500,7000],"answerIndex":0,"hint":"Jumlahkan nilai setiap koin/uang."}
  ] },
  { id:70, items: [
    {"type":"word","prompt":"Angka berapakah \"enam\"?","n":6,"options":[2,8,10,6],"answerIndex":3,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":10,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":10,"a":1,"b":9,"options":[11,10,7,13],"answerIndex":1,"hint":"Jumlahkan 1 dan 9."},
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":5,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":8,"seq":[7,null,9,10],"options":[8,4,12,11],"answerIndex":0,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"count","prompt":"Ada berapa lingkaran?","n":10,"shape":"circle","options":[10,6,8,9],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":3000,"coins":[2000,1000],"options":[5000,4000,3000,2000],"answerIndex":2,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"count","prompt":"Ada berapa hati?","n":6,"shape":"heart","options":[8,2,6,3],"answerIndex":2,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":3,"right":5,"options":["Kiri","Kanan"],"answerIndex":1,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":5,"seq":[4,null,6,7],"options":[4,1,3,5],"answerIndex":3,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":9,"options":["sembilan","tujuh","dua belas","lima"],"answerIndex":0,"hint":"Nama angka 9 adalah \"sembilan\"."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":2500,"coins":[500,2000],"options":[2500,7500,3000,2000],"answerIndex":0,"hint":"Jumlahkan nilai setiap koin/uang."}
  ] },
  { id:71, items: [
    {"type":"count","prompt":"Ada berapa segitiga?","n":1,"shape":"triangle","options":[3,2,4,1],"answerIndex":3,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":12,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":7000,"coins":[1000,5000,500,500],"options":[9000,7000,6000,5000],"answerIndex":1,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":3,"options":["satu","tiga","enam","tujuh"],"answerIndex":1,"hint":"Nama angka 3 adalah \"tiga\"."},
    {"type":"count","prompt":"Ada berapa hati?","n":3,"shape":"heart","options":[2,1,3,7],"answerIndex":2,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":6,"right":2,"options":["Kiri","Kanan"],"answerIndex":0,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"word","prompt":"Angka berapakah \"empat\"?","n":4,"options":[8,4,5,3],"answerIndex":1,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":4,"seq":[3,null,5,6],"options":[1,5,4,8],"answerIndex":2,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":4000,"coins":[2000,2000],"options":[9000,4000,3000,5000],"answerIndex":1,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":5,"seq":[null,6,7,8],"options":[3,5,7,9],"answerIndex":1,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":9,"a":2,"b":7,"options":[11,5,9,13],"answerIndex":2,"hint":"Jumlahkan 2 dan 7."},
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":1,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."}
  ] },
  { id:72, items: [
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":12,"a":11,"b":1,"options":[12,14,8,9],"answerIndex":0,"hint":"Jumlahkan 11 dan 1."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":13,"right":12,"options":["Kiri","Kanan"],"answerIndex":0,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":8,"seq":[5,6,7,null],"options":[9,7,6,8],"answerIndex":3,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":11000,"coins":[2000,5000,2000,2000],"options":[11000,16000,12000,10500],"answerIndex":0,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"word","prompt":"Angka berapakah \"dua\"?","n":2,"options":[6,5,2,3],"answerIndex":2,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"count","prompt":"Ada berapa bintang?","n":14,"shape":"star","options":[13,12,14,16],"answerIndex":2,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"count","prompt":"Ada berapa kotak?","n":10,"shape":"square","options":[10,12,11,13],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"write","prompt":"Tulis angka untuk kata \"empat\".","n":4,"mode":"word","hint":"Kata \"empat\" artinya angka 4."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":9,"options":["enam","sembilan","sebelas","dua belas"],"answerIndex":1,"hint":"Nama angka 9 adalah \"sembilan\"."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":9,"seq":[8,null,10,11],"options":[13,9,11,7],"answerIndex":1,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":7,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":5500,"coins":[5000,500],"options":[10500,5500,500,4500],"answerIndex":1,"hint":"Jumlahkan nilai setiap koin/uang."}
  ] },
  { id:73, items: [
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":3000,"coins":[1000,2000],"options":[8000,4000,3000,2500],"answerIndex":2,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"write","prompt":"Tulis angka untuk kata \"sepuluh\".","n":10,"mode":"word","hint":"Kata \"sepuluh\" artinya angka 10."},
    {"type":"count","prompt":"Ada berapa hati?","n":6,"shape":"heart","options":[10,6,8,2],"answerIndex":1,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":2500,"coins":[1000,500,1000],"options":[2000,2500,500,1500],"answerIndex":1,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":12,"seq":[9,10,11,null],"options":[12,10,9,8],"answerIndex":0,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":8,"right":1,"options":["Kiri","Kanan"],"answerIndex":0,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":11,"seq":[10,null,12,13],"options":[11,14,7,15],"answerIndex":0,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"word","prompt":"Angka berapakah \"dua belas\"?","n":12,"options":[14,15,13,12],"answerIndex":3,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":2,"options":["empat","dua","lima","satu"],"answerIndex":1,"hint":"Nama angka 2 adalah \"dua\"."},
    {"type":"write","prompt":"Tulis angka untuk kata \"dua\".","n":2,"mode":"word","hint":"Kata \"dua\" artinya angka 2."},
    {"type":"count","prompt":"Ada berapa bintang?","n":1,"shape":"star","options":[1,4,2,5],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":6,"a":1,"b":5,"options":[10,6,8,4],"answerIndex":1,"hint":"Jumlahkan 1 dan 5."}
  ] },
  { id:74, items: [
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":3500,"coins":[2000,1000,500],"options":[2500,8500,1500,3500],"answerIndex":3,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"write","prompt":"Tulis angka untuk kata \"satu\".","n":1,"mode":"word","hint":"Kata \"satu\" artinya angka 1."},
    {"type":"count","prompt":"Ada berapa segitiga?","n":2,"shape":"triangle","options":[6,4,3,2],"answerIndex":3,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":13,"a":10,"b":3,"options":[16,17,15,13],"answerIndex":3,"hint":"Jumlahkan 10 dan 3."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":8,"seq":[5,6,7,null],"options":[12,8,11,4],"answerIndex":1,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":7000,"coins":[2000,5000],"options":[2000,7000,9000,6500],"answerIndex":1,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":6,"seq":[null,7,8,9],"options":[6,9,3,2],"answerIndex":0,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":2,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."},
    {"type":"word","prompt":"Angka berapakah \"dua belas\"?","n":12,"options":[8,9,13,12],"answerIndex":3,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":6,"options":["sembilan","enam","sepuluh","delapan"],"answerIndex":1,"hint":"Nama angka 6 adalah \"enam\"."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":2,"right":15,"options":["Kiri","Kanan"],"answerIndex":1,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"count","prompt":"Ada berapa bintang?","n":5,"shape":"star","options":[8,9,1,5],"answerIndex":3,"hint":"Hitung satu per satu dengan pelan."}
  ] },
  { id:75, items: [
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":2000,"coins":[500,1000,500],"options":[2500,4000,2000,3000],"answerIndex":2,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":10,"seq":[9,null,11,12],"options":[10,7,14,11],"answerIndex":0,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":12000,"coins":[5000,1000,5000,1000],"options":[13000,7000,12000,11000],"answerIndex":2,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"count","prompt":"Ada berapa hati?","n":4,"shape":"heart","options":[4,5,1,2],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"count","prompt":"Ada berapa kotak?","n":11,"shape":"square","options":[11,14,12,8],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":7,"right":1,"options":["Kiri","Kanan"],"answerIndex":0,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"word","prompt":"Angka berapakah \"satu\"?","n":1,"options":[2,4,3,1],"answerIndex":3,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":13,"a":11,"b":2,"options":[16,13,14,11],"answerIndex":1,"hint":"Jumlahkan 11 dan 2."},
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":11,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":7,"options":["lima","tujuh","delapan","empat"],"answerIndex":1,"hint":"Nama angka 7 adalah \"tujuh\"."},
    {"type":"write","prompt":"Tulis angka untuk kata \"enam\".","n":6,"mode":"word","hint":"Kata \"enam\" artinya angka 6."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":13,"seq":[10,11,12,null],"options":[13,16,12,9],"answerIndex":0,"hint":"Lihat angka sebelum dan sesudahnya."}
  ] },
  { id:76, items: [
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":11,"a":3,"b":8,"options":[13,7,11,14],"answerIndex":2,"hint":"Jumlahkan 3 dan 8."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":13000,"coins":[2000,5000,5000,1000],"options":[15000,11000,13000,13500],"answerIndex":2,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"count","prompt":"Ada berapa kotak?","n":9,"shape":"square","options":[12,9,5,13],"answerIndex":1,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"write","prompt":"Tulis angka untuk kata \"tiga\".","n":3,"mode":"word","hint":"Kata \"tiga\" artinya angka 3."},
    {"type":"count","prompt":"Ada berapa bintang?","n":10,"shape":"star","options":[9,11,10,14],"answerIndex":2,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":10,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":12,"a":11,"b":1,"options":[15,11,13,12],"answerIndex":3,"hint":"Jumlahkan 11 dan 1."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":12,"right":10,"options":["Kiri","Kanan"],"answerIndex":0,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":17000,"coins":[5000,5000,5000,2000],"options":[22000,17500,12000,17000],"answerIndex":3,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":3,"options":["tiga","satu","tujuh","empat"],"answerIndex":0,"hint":"Nama angka 3 adalah \"tiga\"."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":11,"seq":[10,null,12,13],"options":[10,7,11,9],"answerIndex":2,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"word","prompt":"Angka berapakah \"enam\"?","n":6,"options":[6,8,2,4],"answerIndex":0,"hint":"Baca kata angkanya lalu cocokkan simbolnya."}
  ] },
  { id:77, items: [
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":6000,"coins":[500,5000,500],"options":[5500,6000,7000,11000],"answerIndex":1,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"count","prompt":"Ada berapa hati?","n":12,"shape":"heart","options":[12,14,11,8],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"count","prompt":"Ada berapa kotak?","n":4,"shape":"square","options":[3,4,1,8],"answerIndex":1,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":2,"right":1,"options":["Kiri","Kanan"],"answerIndex":0,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":6,"a":3,"b":3,"options":[9,6,10,8],"answerIndex":1,"hint":"Jumlahkan 3 dan 3."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":8,"seq":[5,6,7,null],"options":[12,8,5,4],"answerIndex":1,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":9,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":8,"a":7,"b":1,"options":[9,8,11,4],"answerIndex":1,"hint":"Jumlahkan 7 dan 1."},
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":7,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."},
    {"type":"word","prompt":"Angka berapakah \"tiga belas\"?","n":13,"options":[14,16,12,13],"answerIndex":3,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":6000,"coins":[500,500,5000],"options":[7000,6000,6500,4000],"answerIndex":1,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":11,"options":["tiga belas","delapan","sepuluh","sebelas"],"answerIndex":3,"hint":"Nama angka 11 adalah \"sebelas\"."}
  ] },
  { id:78, items: [
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":4500,"coins":[500,1000,2000,1000],"options":[5000,4000,4500,9500],"answerIndex":2,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"count","prompt":"Ada berapa segitiga?","n":8,"shape":"triangle","options":[11,6,8,12],"answerIndex":2,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":12,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":3500,"coins":[500,500,500,2000],"options":[3000,3500,8500,5500],"answerIndex":1,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":6,"options":["tujuh","delapan","enam","empat"],"answerIndex":2,"hint":"Nama angka 6 adalah \"enam\"."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":9,"seq":[6,7,8,null],"options":[5,6,10,9],"answerIndex":3,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":12,"a":11,"b":1,"options":[12,9,13,15],"answerIndex":0,"hint":"Jumlahkan 11 dan 1."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":7,"right":1,"options":["Kiri","Kanan"],"answerIndex":0,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"count","prompt":"Ada berapa lingkaran?","n":3,"shape":"circle","options":[4,3,5,1],"answerIndex":1,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"word","prompt":"Angka berapakah \"empat belas\"?","n":14,"options":[14,15,13,18],"answerIndex":0,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"write","prompt":"Tulis angka untuk kata \"lima\".","n":5,"mode":"word","hint":"Kata \"lima\" artinya angka 5."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":13,"a":10,"b":3,"options":[13,17,14,10],"answerIndex":0,"hint":"Jumlahkan 10 dan 3."}
  ] },
  { id:79, items: [
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":8,"a":6,"b":2,"options":[12,6,8,5],"answerIndex":2,"hint":"Jumlahkan 6 dan 2."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":4,"seq":[1,2,3,null],"options":[5,1,4,8],"answerIndex":2,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":6500,"coins":[1000,5000,500],"options":[6500,4500,1500,5500],"answerIndex":0,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"count","prompt":"Ada berapa segitiga?","n":10,"shape":"triangle","options":[7,10,14,12],"answerIndex":1,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":6,"a":3,"b":3,"options":[6,2,7,9],"answerIndex":0,"hint":"Jumlahkan 3 dan 3."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":4,"right":9,"options":["Kiri","Kanan"],"answerIndex":1,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"word","prompt":"Angka berapakah \"empat belas\"?","n":14,"options":[10,14,11,18],"answerIndex":1,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":2,"options":["empat","dua","satu","tiga"],"answerIndex":1,"hint":"Nama angka 2 adalah \"dua\"."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":8000,"coins":[2000,500,500,5000],"options":[7500,8000,6000,9000],"answerIndex":1,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":7,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."},
    {"type":"count","prompt":"Ada berapa bintang?","n":12,"shape":"star","options":[12,11,8,13],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":15,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."}
  ] },
  { id:80, items: [
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":8000,"coins":[2000,1000,5000],"options":[10000,3000,8000,7000],"answerIndex":2,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":6,"right":10,"options":["Kiri","Kanan"],"answerIndex":1,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":7000,"coins":[2000,5000],"options":[9000,5000,7000,8000],"answerIndex":2,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":12,"seq":[10,11,null,13],"options":[10,14,12,9],"answerIndex":2,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":12,"options":["dua belas","sepuluh","sebelas","delapan"],"answerIndex":0,"hint":"Nama angka 12 adalah \"dua belas\"."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":13,"a":8,"b":5,"options":[14,9,13,10],"answerIndex":2,"hint":"Jumlahkan 8 dan 5."},
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":6,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":10,"a":4,"b":6,"options":[8,10,13,14],"answerIndex":1,"hint":"Jumlahkan 4 dan 6."},
    {"type":"count","prompt":"Ada berapa segitiga?","n":13,"shape":"triangle","options":[11,17,9,13],"answerIndex":3,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":15,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."},
    {"type":"count","prompt":"Ada berapa kotak?","n":11,"shape":"square","options":[11,8,14,13],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"word","prompt":"Angka berapakah \"tiga belas\"?","n":13,"options":[17,9,13,12],"answerIndex":2,"hint":"Baca kata angkanya lalu cocokkan simbolnya."}
  ] },
  { id:81, items: [
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":3500,"coins":[500,2000,1000],"options":[3500,4500,1500,3000],"answerIndex":0,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":1,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."},
    {"type":"count","prompt":"Ada berapa segitiga?","n":6,"shape":"triangle","options":[2,10,6,4],"answerIndex":2,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":12,"a":8,"b":4,"options":[8,12,11,13],"answerIndex":1,"hint":"Jumlahkan 8 dan 4."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":12500,"coins":[5000,5000,500,2000],"options":[10500,13500,17500,12500],"answerIndex":3,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"word","prompt":"Angka berapakah \"sebelas\"?","n":11,"options":[10,15,11,8],"answerIndex":2,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":1,"options":["satu","tiga","empat","dua"],"answerIndex":0,"hint":"Nama angka 1 adalah \"satu\"."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":3,"right":7,"options":["Kiri","Kanan"],"answerIndex":1,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"write","prompt":"Tulis angka untuk kata \"dua belas\".","n":12,"mode":"word","hint":"Kata \"dua belas\" artinya angka 12."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":13,"a":3,"b":10,"options":[16,10,13,14],"answerIndex":2,"hint":"Jumlahkan 3 dan 10."},
    {"type":"count","prompt":"Ada berapa hati?","n":3,"shape":"heart","options":[3,2,7,6],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":12,"seq":[null,13,14,15],"options":[16,12,10,15],"answerIndex":1,"hint":"Lihat angka sebelum dan sesudahnya."}
  ] },
  { id:82, items: [
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":8,"options":["delapan","dua belas","enam","tujuh"],"answerIndex":0,"hint":"Nama angka 8 adalah \"delapan\"."},
    {"type":"count","prompt":"Ada berapa bintang?","n":1,"shape":"star","options":[4,2,1,5],"answerIndex":2,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":4000,"coins":[500,1000,2000,500],"options":[3500,4500,6000,4000],"answerIndex":3,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":12,"a":9,"b":3,"options":[9,13,15,12],"answerIndex":3,"hint":"Jumlahkan 9 dan 3."},
    {"type":"write","prompt":"Tulis angka untuk kata \"empat belas\".","n":14,"mode":"word","hint":"Kata \"empat belas\" artinya angka 14."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":5,"right":8,"options":["Kiri","Kanan"],"answerIndex":1,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":8500,"coins":[500,1000,2000,5000],"options":[13500,8500,3500,6500],"answerIndex":1,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"count","prompt":"Ada berapa kotak?","n":11,"shape":"square","options":[11,9,12,15],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":6,"seq":[3,4,5,null],"options":[9,10,6,5],"answerIndex":2,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"write","prompt":"Tulis angka untuk kata \"tiga\".","n":3,"mode":"word","hint":"Kata \"tiga\" artinya angka 3."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":13,"a":7,"b":6,"options":[17,14,13,11],"answerIndex":2,"hint":"Jumlahkan 7 dan 6."},
    {"type":"word","prompt":"Angka berapakah \"tiga\"?","n":3,"options":[3,4,1,5],"answerIndex":0,"hint":"Baca kata angkanya lalu cocokkan simbolnya."}
  ] },
  { id:83, items: [
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":1500,"coins":[500,1000],"options":[500,1500,1000,3500],"answerIndex":1,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":8,"a":4,"b":4,"options":[4,6,8,10],"answerIndex":2,"hint":"Jumlahkan 4 dan 4."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":7000,"coins":[500,5000,500,1000],"options":[5000,7000,6000,8000],"answerIndex":1,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"write","prompt":"Tulis angka untuk kata \"sembilan\".","n":9,"mode":"word","hint":"Kata \"sembilan\" artinya angka 9."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":5,"a":1,"b":4,"options":[6,4,8,5],"answerIndex":3,"hint":"Jumlahkan 1 dan 4."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":1,"right":6,"options":["Kiri","Kanan"],"answerIndex":1,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":10,"options":["sembilan","sepuluh","tiga belas","delapan"],"answerIndex":1,"hint":"Nama angka 10 adalah \"sepuluh\"."},
    {"type":"word","prompt":"Angka berapakah \"tiga\"?","n":3,"options":[5,6,1,3],"answerIndex":3,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":12,"seq":[11,null,13,14],"options":[14,10,15,12],"answerIndex":3,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"count","prompt":"Ada berapa kotak?","n":9,"shape":"square","options":[11,6,10,9],"answerIndex":3,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"count","prompt":"Ada berapa lingkaran?","n":6,"shape":"circle","options":[9,7,2,6],"answerIndex":3,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":8,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."}
  ] },
  { id:84, items: [
    {"type":"write","prompt":"Tulis angka untuk kata \"delapan\".","n":8,"mode":"word","hint":"Kata \"delapan\" artinya angka 8."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":6,"seq":[4,5,null,7],"options":[5,3,4,6],"answerIndex":3,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":10,"a":2,"b":8,"options":[7,14,10,8],"answerIndex":2,"hint":"Jumlahkan 2 dan 8."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":12500,"coins":[500,5000,5000,2000],"options":[12500,11500,17500,14500],"answerIndex":0,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":9,"right":4,"options":["Kiri","Kanan"],"answerIndex":0,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"word","prompt":"Angka berapakah \"dua belas\"?","n":12,"options":[13,16,9,12],"answerIndex":3,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":10,"a":2,"b":8,"options":[13,12,10,11],"answerIndex":2,"hint":"Jumlahkan 2 dan 8."},
    {"type":"count","prompt":"Ada berapa hati?","n":1,"shape":"heart","options":[3,2,5,1],"answerIndex":3,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"count","prompt":"Ada berapa hati?","n":9,"shape":"heart","options":[11,9,8,6],"answerIndex":1,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":8,"options":["sebelas","sembilan","enam","delapan"],"answerIndex":3,"hint":"Nama angka 8 adalah \"delapan\"."},
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":2,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":2500,"coins":[500,2000],"options":[2500,1500,3000,500],"answerIndex":0,"hint":"Jumlahkan nilai setiap koin/uang."}
  ] },
  { id:85, items: [
    {"type":"count","prompt":"Ada berapa bintang?","n":2,"shape":"star","options":[6,2,4,1],"answerIndex":1,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":1,"options":["empat","tiga","dua","satu"],"answerIndex":3,"hint":"Nama angka 1 adalah \"satu\"."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":11,"a":9,"b":2,"options":[13,11,15,9],"answerIndex":1,"hint":"Jumlahkan 9 dan 2."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":5,"right":11,"options":["Kiri","Kanan"],"answerIndex":1,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":14,"a":10,"b":4,"options":[18,15,16,14],"answerIndex":3,"hint":"Jumlahkan 10 dan 4."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":11500,"coins":[5000,5000,500,1000],"options":[11500,12500,13500,16500],"answerIndex":0,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":5,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":6000,"coins":[5000,1000],"options":[11000,5500,6000,6500],"answerIndex":2,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"write","prompt":"Tulis angka untuk kata \"tujuh\".","n":7,"mode":"word","hint":"Kata \"tujuh\" artinya angka 7."},
    {"type":"count","prompt":"Ada berapa lingkaran?","n":6,"shape":"circle","options":[3,6,4,5],"answerIndex":1,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"word","prompt":"Angka berapakah \"empat belas\"?","n":14,"options":[15,14,18,10],"answerIndex":1,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":2,"seq":[1,null,3,4],"options":[2,4,5,3],"answerIndex":0,"hint":"Lihat angka sebelum dan sesudahnya."}
  ] },
  { id:86, items: [
    {"type":"count","prompt":"Ada berapa segitiga?","n":6,"shape":"triangle","options":[5,9,2,6],"answerIndex":3,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":12,"options":["enam belas","delapan","dua belas","sepuluh"],"answerIndex":2,"hint":"Nama angka 12 adalah \"dua belas\"."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":12,"a":8,"b":4,"options":[12,11,9,14],"answerIndex":0,"hint":"Jumlahkan 8 dan 4."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":3500,"coins":[500,1000,2000],"options":[8500,1500,3500,3000],"answerIndex":2,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":11,"right":9,"options":["Kiri","Kanan"],"answerIndex":0,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":4,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."},
    {"type":"word","prompt":"Angka berapakah \"tiga belas\"?","n":13,"options":[9,10,13,14],"answerIndex":2,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"count","prompt":"Ada berapa hati?","n":10,"shape":"heart","options":[9,10,6,13],"answerIndex":1,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"write","prompt":"Tulis angka untuk kata \"satu\".","n":1,"mode":"word","hint":"Kata \"satu\" artinya angka 1."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":12,"seq":[11,null,13,14],"options":[12,16,9,14],"answerIndex":0,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":5500,"coins":[500,5000],"options":[500,5000,6500,5500],"answerIndex":3,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":15,"a":14,"b":1,"options":[17,15,14,11],"answerIndex":1,"hint":"Jumlahkan 14 dan 1."}
  ] },
  { id:87, items: [
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":13,"a":10,"b":3,"options":[17,13,12,14],"answerIndex":1,"hint":"Jumlahkan 10 dan 3."},
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":3,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":8,"right":10,"options":["Kiri","Kanan"],"answerIndex":1,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":2,"options":["dua","empat","lima","tiga"],"answerIndex":0,"hint":"Nama angka 2 adalah \"dua\"."},
    {"type":"write","prompt":"Tulis angka untuk kata \"sebelas\".","n":11,"mode":"word","hint":"Kata \"sebelas\" artinya angka 11."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":6,"seq":[5,null,7,8],"options":[5,10,6,8],"answerIndex":2,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":2500,"coins":[2000,500],"options":[2000,2500,3500,500],"answerIndex":1,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"word","prompt":"Angka berapakah \"sebelas\"?","n":11,"options":[10,15,11,13],"answerIndex":2,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":13,"a":5,"b":8,"options":[15,10,11,13],"answerIndex":3,"hint":"Jumlahkan 5 dan 8."},
    {"type":"count","prompt":"Ada berapa bintang?","n":7,"shape":"star","options":[9,5,3,7],"answerIndex":3,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"count","prompt":"Ada berapa kotak?","n":13,"shape":"square","options":[15,13,11,17],"answerIndex":1,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":1500,"coins":[500,1000],"options":[2000,3500,6500,1500],"answerIndex":3,"hint":"Jumlahkan nilai setiap koin/uang."}
  ] },
  { id:88, items: [
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":12,"seq":[10,11,null,13],"options":[16,10,12,9],"answerIndex":2,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":11,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":4,"a":1,"b":3,"options":[4,8,5,2],"answerIndex":0,"hint":"Jumlahkan 1 dan 3."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":5,"options":["enam","delapan","lima","satu"],"answerIndex":2,"hint":"Nama angka 5 adalah \"lima\"."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":8000,"coins":[1000,2000,5000],"options":[13000,9000,6000,8000],"answerIndex":3,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"word","prompt":"Angka berapakah \"sepuluh\"?","n":10,"options":[13,10,12,9],"answerIndex":1,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"count","prompt":"Ada berapa hati?","n":14,"shape":"heart","options":[14,12,15,11],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"count","prompt":"Ada berapa hati?","n":9,"shape":"heart","options":[9,11,8,10],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"write","prompt":"Tulis angka untuk kata \"dua belas\".","n":12,"mode":"word","hint":"Kata \"dua belas\" artinya angka 12."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":4500,"coins":[2000,1000,500,1000],"options":[6500,2500,4500,9500],"answerIndex":2,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":12,"right":11,"options":["Kiri","Kanan"],"answerIndex":0,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":11,"a":2,"b":9,"options":[12,11,9,14],"answerIndex":1,"hint":"Jumlahkan 2 dan 9."}
  ] },
  { id:89, items: [
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":4,"seq":[null,5,6,7],"options":[5,2,4,7],"answerIndex":2,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"count","prompt":"Ada berapa bintang?","n":7,"shape":"star","options":[4,6,5,7],"answerIndex":3,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":8500,"coins":[500,5000,1000,2000],"options":[8500,9000,9500,6500],"answerIndex":0,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"write","prompt":"Tulis angka untuk kata \"sembilan\".","n":9,"mode":"word","hint":"Kata \"sembilan\" artinya angka 9."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":2,"options":["empat","dua","lima","tiga"],"answerIndex":1,"hint":"Nama angka 2 adalah \"dua\"."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":4,"right":5,"options":["Kiri","Kanan"],"answerIndex":1,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"count","prompt":"Ada berapa segitiga?","n":10,"shape":"triangle","options":[10,14,12,7],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"word","prompt":"Angka berapakah \"empat belas\"?","n":14,"options":[17,14,16,13],"answerIndex":1,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":6,"a":4,"b":2,"options":[4,8,6,7],"answerIndex":2,"hint":"Jumlahkan 4 dan 2."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":6500,"coins":[1000,500,5000],"options":[6500,7000,8500,7500],"answerIndex":0,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":15,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":10,"a":9,"b":1,"options":[13,8,6,10],"answerIndex":3,"hint":"Jumlahkan 9 dan 1."}
  ] },
  { id:90, items: [
    {"type":"count","prompt":"Ada berapa bintang?","n":1,"shape":"star","options":[2,1,4,5],"answerIndex":1,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":6000,"coins":[1000,5000],"options":[1000,7000,6500,6000],"answerIndex":3,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":9,"a":3,"b":6,"options":[7,9,10,8],"answerIndex":1,"hint":"Jumlahkan 3 dan 6."},
    {"type":"word","prompt":"Angka berapakah \"satu\"?","n":1,"options":[4,1,5,2],"answerIndex":1,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":11,"a":4,"b":7,"options":[14,12,11,15],"answerIndex":2,"hint":"Jumlahkan 4 dan 7."},
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":10,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":9,"right":10,"options":["Kiri","Kanan"],"answerIndex":1,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":7000,"coins":[2000,5000],"options":[6500,7000,8000,5000],"answerIndex":1,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"count","prompt":"Ada berapa bintang?","n":11,"shape":"star","options":[11,10,7,9],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":9,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":4,"options":["empat","tiga","satu","lima"],"answerIndex":0,"hint":"Nama angka 4 adalah \"empat\"."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":4,"seq":[2,3,null,5],"options":[7,4,5,8],"answerIndex":1,"hint":"Lihat angka sebelum dan sesudahnya."}
  ] },
  { id:91, items: [
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":11,"a":5,"b":6,"options":[8,9,11,7],"answerIndex":2,"hint":"Jumlahkan 5 dan 6."},
    {"type":"write","prompt":"Tulis angka untuk kata \"sepuluh\".","n":10,"mode":"word","hint":"Kata \"sepuluh\" artinya angka 10."},
    {"type":"count","prompt":"Ada berapa bintang?","n":5,"shape":"star","options":[3,9,5,1],"answerIndex":2,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":8,"seq":[null,9,10,11],"options":[4,8,6,5],"answerIndex":1,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"write","prompt":"Tulis angka untuk kata \"dua\".","n":2,"mode":"word","hint":"Kata \"dua\" artinya angka 2."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":1,"right":12,"options":["Kiri","Kanan"],"answerIndex":1,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":7500,"coins":[500,5000,2000],"options":[6500,8000,8500,7500],"answerIndex":3,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"word","prompt":"Angka berapakah \"delapan\"?","n":8,"options":[12,10,8,9],"answerIndex":2,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":14,"options":["sebelas","empat belas","dua belas","enam belas"],"answerIndex":1,"hint":"Nama angka 14 adalah \"empat belas\"."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":14,"a":2,"b":12,"options":[17,10,11,14],"answerIndex":3,"hint":"Jumlahkan 2 dan 12."},
    {"type":"count","prompt":"Ada berapa segitiga?","n":6,"shape":"triangle","options":[2,3,5,6],"answerIndex":3,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":5500,"coins":[500,5000],"options":[10500,7500,5500,500],"answerIndex":2,"hint":"Jumlahkan nilai setiap koin/uang."}
  ] },
  { id:92, items: [
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":13,"a":12,"b":1,"options":[13,17,15,9],"answerIndex":0,"hint":"Jumlahkan 12 dan 1."},
    {"type":"count","prompt":"Ada berapa kotak?","n":13,"shape":"square","options":[10,16,14,13],"answerIndex":3,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":5,"right":3,"options":["Kiri","Kanan"],"answerIndex":0,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":2,"seq":[1,null,3,4],"options":[1,5,4,2],"answerIndex":3,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"write","prompt":"Tulis angka untuk kata \"enam\".","n":6,"mode":"word","hint":"Kata \"enam\" artinya angka 6."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":3500,"coins":[500,1000,2000],"options":[8500,1500,2500,3500],"answerIndex":3,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"count","prompt":"Ada berapa segitiga?","n":7,"shape":"triangle","options":[5,11,10,7],"answerIndex":3,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":11,"options":["sebelas","tiga belas","tujuh","lima belas"],"answerIndex":0,"hint":"Nama angka 11 adalah \"sebelas\"."},
    {"type":"word","prompt":"Angka berapakah \"tujuh\"?","n":7,"options":[11,5,7,10],"answerIndex":2,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":14,"a":12,"b":2,"options":[14,10,15,12],"answerIndex":0,"hint":"Jumlahkan 12 dan 2."},
    {"type":"write","prompt":"Tulis angka untuk kata \"sebelas\".","n":11,"mode":"word","hint":"Kata \"sebelas\" artinya angka 11."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":2500,"coins":[2000,500],"options":[2000,3000,2500,500],"answerIndex":2,"hint":"Jumlahkan nilai setiap koin/uang."}
  ] },
  { id:93, items: [
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":7000,"coins":[2000,5000],"options":[6000,8000,7000,12000],"answerIndex":2,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":6,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."},
    {"type":"count","prompt":"Ada berapa segitiga?","n":6,"shape":"triangle","options":[7,2,6,3],"answerIndex":2,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":3000,"coins":[500,1000,1000,500],"options":[3500,3000,1000,4000],"answerIndex":1,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":4,"right":7,"options":["Kiri","Kanan"],"answerIndex":1,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"write","prompt":"Tulis angka untuk kata \"satu\".","n":1,"mode":"word","hint":"Kata \"satu\" artinya angka 1."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":8,"a":3,"b":5,"options":[11,6,8,12],"answerIndex":2,"hint":"Jumlahkan 3 dan 5."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":6,"options":["delapan","lima","enam","tiga"],"answerIndex":2,"hint":"Nama angka 6 adalah \"enam\"."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":15,"a":5,"b":10,"options":[15,14,17,18],"answerIndex":0,"hint":"Jumlahkan 5 dan 10."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":4,"seq":[1,2,3,null],"options":[3,4,7,5],"answerIndex":1,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"word","prompt":"Angka berapakah \"dua belas\"?","n":12,"options":[9,12,10,14],"answerIndex":1,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"count","prompt":"Ada berapa hati?","n":12,"shape":"heart","options":[14,10,12,15],"answerIndex":2,"hint":"Hitung satu per satu dengan pelan."}
  ] },
  { id:94, items: [
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":4,"seq":[null,5,6,7],"options":[1,4,3,7],"answerIndex":1,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"write","prompt":"Tulis angka untuk kata \"delapan\".","n":8,"mode":"word","hint":"Kata \"delapan\" artinya angka 8."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":2500,"coins":[500,2000],"options":[1500,2500,7500,3500],"answerIndex":1,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":12,"a":3,"b":9,"options":[15,12,16,13],"answerIndex":1,"hint":"Jumlahkan 3 dan 9."},
    {"type":"count","prompt":"Ada berapa lingkaran?","n":11,"shape":"circle","options":[11,8,12,13],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":12,"right":11,"options":["Kiri","Kanan"],"answerIndex":0,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":3,"options":["lima","tiga","enam","tujuh"],"answerIndex":1,"hint":"Nama angka 3 adalah \"tiga\"."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":14,"a":11,"b":3,"options":[14,10,11,17],"answerIndex":0,"hint":"Jumlahkan 11 dan 3."},
    {"type":"write","prompt":"Tulis angka untuk kata \"delapan\".","n":8,"mode":"word","hint":"Kata \"delapan\" artinya angka 8."},
    {"type":"word","prompt":"Angka berapakah \"delapan\"?","n":8,"options":[8,10,7,12],"answerIndex":0,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"count","prompt":"Ada berapa segitiga?","n":14,"shape":"triangle","options":[12,13,14,18],"answerIndex":2,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":2500,"coins":[1000,500,1000],"options":[7500,2500,4500,2000],"answerIndex":1,"hint":"Jumlahkan nilai setiap koin/uang."}
  ] },
  { id:95, items: [
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":5,"a":4,"b":1,"options":[7,9,4,5],"answerIndex":3,"hint":"Jumlahkan 4 dan 1."},
    {"type":"write","prompt":"Tulis angka untuk kata \"tujuh\".","n":7,"mode":"word","hint":"Kata \"tujuh\" artinya angka 7."},
    {"type":"count","prompt":"Ada berapa bintang?","n":12,"shape":"star","options":[14,11,13,12],"answerIndex":3,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":4,"seq":[3,null,5,6],"options":[6,7,8,4],"answerIndex":3,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":12,"options":["tiga belas","sebelas","dua belas","lima belas"],"answerIndex":2,"hint":"Nama angka 12 adalah \"dua belas\"."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":10,"a":5,"b":5,"options":[9,10,14,13],"answerIndex":1,"hint":"Jumlahkan 5 dan 5."},
    {"type":"count","prompt":"Ada berapa bintang?","n":12,"shape":"star","options":[16,12,15,13],"answerIndex":1,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":3500,"coins":[500,1000,2000],"options":[1500,8500,3500,4000],"answerIndex":2,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":12,"right":11,"options":["Kiri","Kanan"],"answerIndex":0,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":3000,"coins":[500,500,2000],"options":[1000,3000,3500,2000],"answerIndex":1,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"word","prompt":"Angka berapakah \"sepuluh\"?","n":10,"options":[6,12,10,9],"answerIndex":2,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"write","prompt":"Tulis angka untuk kata \"dua belas\".","n":12,"mode":"word","hint":"Kata \"dua belas\" artinya angka 12."}
  ] },
  { id:96, items: [
    {"type":"write","prompt":"Tulis angka untuk kata \"satu\".","n":1,"mode":"word","hint":"Kata \"satu\" artinya angka 1."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":6500,"coins":[1000,5000,500],"options":[6000,6500,8500,11500],"answerIndex":1,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":13,"a":12,"b":1,"options":[15,12,11,13],"answerIndex":3,"hint":"Jumlahkan 12 dan 1."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":11,"options":["dua belas","sembilan","tujuh","sebelas"],"answerIndex":3,"hint":"Nama angka 11 adalah \"sebelas\"."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":7,"seq":[5,6,null,8],"options":[4,10,5,7],"answerIndex":3,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"count","prompt":"Ada berapa kotak?","n":10,"shape":"square","options":[10,8,9,11],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":13,"a":11,"b":2,"options":[13,15,9,14],"answerIndex":0,"hint":"Jumlahkan 11 dan 2."},
    {"type":"count","prompt":"Ada berapa hati?","n":9,"shape":"heart","options":[8,9,13,10],"answerIndex":1,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"write","prompt":"Tulis angka untuk kata \"sebelas\".","n":11,"mode":"word","hint":"Kata \"sebelas\" artinya angka 11."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":10,"right":8,"options":["Kiri","Kanan"],"answerIndex":0,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"word","prompt":"Angka berapakah \"empat belas\"?","n":14,"options":[17,14,13,11],"answerIndex":1,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":6500,"coins":[1000,5000,500],"options":[6500,6000,5500,7500],"answerIndex":0,"hint":"Jumlahkan nilai setiap koin/uang."}
  ] },
  { id:97, items: [
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":3,"options":["lima","tiga","dua","tujuh"],"answerIndex":1,"hint":"Nama angka 3 adalah \"tiga\"."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":8,"a":3,"b":5,"options":[6,7,10,8],"answerIndex":3,"hint":"Jumlahkan 3 dan 5."},
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":13,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":1,"right":2,"options":["Kiri","Kanan"],"answerIndex":1,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"count","prompt":"Ada berapa bintang?","n":14,"shape":"star","options":[13,14,18,10],"answerIndex":1,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":6500,"coins":[500,5000,1000],"options":[6500,5500,6000,7000],"answerIndex":0,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"write","prompt":"Tulis angka untuk kata \"dua belas\".","n":12,"mode":"word","hint":"Kata \"dua belas\" artinya angka 12."},
    {"type":"word","prompt":"Angka berapakah \"enam\"?","n":6,"options":[4,2,6,3],"answerIndex":2,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":11000,"coins":[5000,1000,5000],"options":[11000,16000,6000,9000],"answerIndex":0,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":3,"a":1,"b":2,"options":[7,6,5,3],"answerIndex":3,"hint":"Jumlahkan 1 dan 2."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":2,"seq":[1,null,3,4],"options":[6,5,1,2],"answerIndex":3,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"count","prompt":"Ada berapa hati?","n":7,"shape":"heart","options":[9,3,7,4],"answerIndex":2,"hint":"Hitung satu per satu dengan pelan."}
  ] },
  { id:98, items: [
    {"type":"count","prompt":"Ada berapa lingkaran?","n":7,"shape":"circle","options":[10,7,5,8],"answerIndex":1,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"count","prompt":"Ada berapa kotak?","n":1,"shape":"square","options":[2,4,5,1],"answerIndex":3,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":11,"options":["sebelas","delapan","tujuh","lima belas"],"answerIndex":0,"hint":"Nama angka 11 adalah \"sebelas\"."},
    {"type":"write","prompt":"Tulis angka untuk kata \"dua belas\".","n":12,"mode":"word","hint":"Kata \"dua belas\" artinya angka 12."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":14,"right":3,"options":["Kiri","Kanan"],"answerIndex":0,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":7000,"coins":[1000,5000,1000],"options":[5000,7500,6000,7000],"answerIndex":3,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":13,"a":12,"b":1,"options":[11,13,16,10],"answerIndex":1,"hint":"Jumlahkan 12 dan 1."},
    {"type":"write","prompt":"Tulis angka untuk kata \"sebelas\".","n":11,"mode":"word","hint":"Kata \"sebelas\" artinya angka 11."},
    {"type":"word","prompt":"Angka berapakah \"enam\"?","n":6,"options":[3,6,2,8],"answerIndex":1,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":2500,"coins":[2000,500],"options":[1500,3500,2500,4500],"answerIndex":2,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":4,"seq":[null,5,6,7],"options":[8,1,5,4],"answerIndex":3,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":15,"a":14,"b":1,"options":[17,15,13,18],"answerIndex":1,"hint":"Jumlahkan 14 dan 1."}
  ] },
  { id:99, items: [
    {"type":"count","prompt":"Ada berapa segitiga?","n":12,"shape":"triangle","options":[12,10,9,13],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":2,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":4,"seq":[1,2,3,null],"options":[8,5,4,7],"answerIndex":2,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":13,"a":12,"b":1,"options":[14,17,16,13],"answerIndex":3,"hint":"Jumlahkan 12 dan 1."},
    {"type":"word","prompt":"Angka berapakah \"sembilan\"?","n":9,"options":[9,8,5,13],"answerIndex":0,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":15000,"coins":[5000,5000,5000],"options":[15500,13000,15000,17000],"answerIndex":2,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"count","prompt":"Ada berapa kotak?","n":6,"shape":"square","options":[9,5,2,6],"answerIndex":3,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":13,"right":4,"options":["Kiri","Kanan"],"answerIndex":0,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":4500,"coins":[500,2000,2000],"options":[6500,4000,3500,4500],"answerIndex":3,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":14,"a":12,"b":2,"options":[16,10,14,18],"answerIndex":2,"hint":"Jumlahkan 12 dan 2."},
    {"type":"write","prompt":"Tulis angka untuk kata \"sembilan\".","n":9,"mode":"word","hint":"Kata \"sembilan\" artinya angka 9."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":10,"options":["sebelas","dua belas","sepuluh","tujuh"],"answerIndex":2,"hint":"Nama angka 10 adalah \"sepuluh\"."}
  ] },
  { id:100, items: [
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":11000,"coins":[5000,1000,5000],"options":[11000,10500,16000,12000],"answerIndex":0,"hint":"Jumlahkan nilai setiap koin/uang."},
    {"type":"count","prompt":"Ada berapa hati?","n":6,"shape":"heart","options":[10,6,5,3],"answerIndex":1,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"count","prompt":"Ada berapa lingkaran?","n":3,"shape":"circle","options":[3,4,2,5],"answerIndex":0,"hint":"Hitung satu per satu dengan pelan."},
    {"type":"write","prompt":"Tulis angka untuk kata \"enam\".","n":6,"mode":"word","hint":"Kata \"enam\" artinya angka 6."},
    {"type":"spell","prompt":"Pilih kata yang tepat untuk angka ini.","n":8,"options":["tujuh","delapan","empat","sebelas"],"answerIndex":1,"hint":"Nama angka 8 adalah \"delapan\"."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":4,"a":1,"b":3,"options":[7,4,1,6],"answerIndex":1,"hint":"Jumlahkan 1 dan 3."},
    {"type":"compare","prompt":"Sisi mana yang titiknya lebih banyak?","left":10,"right":8,"options":["Kiri","Kanan"],"answerIndex":0,"hint":"Bandingkan jumlah titik kiri dan kanan."},
    {"type":"word","prompt":"Angka berapakah \"sebelas\"?","n":11,"options":[15,11,12,8],"answerIndex":1,"hint":"Baca kata angkanya lalu cocokkan simbolnya."},
    {"type":"add","prompt":"Berapa hasil penjumlahannya?","n":15,"a":13,"b":2,"options":[13,15,14,12],"answerIndex":1,"hint":"Jumlahkan 13 dan 2."},
    {"type":"write","prompt":"Hitung titiknya, lalu tulis angkanya.","n":1,"mode":"dots","hint":"Hitung jumlah titik lalu ketik angkanya."},
    {"type":"missing","prompt":"Angka berapa yang hilang dari urutan?","n":6,"seq":[4,5,null,7],"options":[6,7,4,3],"answerIndex":0,"hint":"Lihat angka sebelum dan sesudahnya."},
    {"type":"money","prompt":"Hitung uangnya ΓÇö berapa jumlah totalnya?","n":6500,"coins":[5000,1000,500],"options":[5500,7000,6000,6500],"answerIndex":3,"hint":"Jumlahkan nilai setiap koin/uang."}
  ] }
];


/* ================= util murni (deterministik) ================= */

function rng(seed) {
    let a = seed >>> 0;
    return function () {
        a |= 0;
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/* Difficulty ramp: soal 1-4 -> 1-5, 5-8 -> 1-10, 9-12 -> 1-15 */
function rangeFor(qi) {
    if (qi < 4) return 5;
    if (qi < 8) return 10;
    return 15;
}

function pick(rnd, arr) { return arr[Math.floor(rnd() * arr.length)]; }

function shuffle(arr, rnd) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(rnd() * (i + 1));
        const tmp = a[i]; a[i] = a[j]; a[j] = tmp;
    }
    return a;
}

/* 3 pengecoh unik, dekat dengan n, selalu >= 1 dan <= cap+4. Dijamin selesai. */
function distractors(n, rnd, cap) {
    const out = [];
    let guard = 0;
    while (out.length < 3 && guard++ < 120) {
        const d = n + Math.floor(rnd() * 9) - 4;
        if (d >= 1 && d <= cap + 4 && d !== n && out.indexOf(d) < 0) out.push(d);
    }
    let pool = [];
    for (let v = 1; v <= cap + 4; v++) if (v !== n && out.indexOf(v) < 0) pool.push(v);
    while (out.length < 3) {
        const v = pool[Math.floor(rnd() * pool.length)];
        out.push(v);
        pool = pool.filter((x) => x !== v);
    }
    return out;
}

function numOptions(n, rnd, cap) {
    const options = distractors(n, rnd, cap);
    const answerIndex = Math.floor(rnd() * 4);
    options.splice(answerIndex, 0, n);
    return { options, answerIndex };
}

function wordOptions(n, rnd, cap) {
    const ds = distractors(n, rnd, cap);
    const options = ds.map((d) => NUM_WORDS[d]);
    const answerIndex = Math.floor(rnd() * 4);
    options.splice(answerIndex, 0, NUM_WORDS[n]);
    return { options, answerIndex };
}

function moneyOptions(total, rnd, denoms) {
    const out = [];
    let guard = 0;
    while (out.length < 3 && guard++ < 80) {
        const step = pick(rnd, denoms);
        const d = total + (rnd() < 0.5 ? -step : step);
        if (d > 0 && d !== total && out.indexOf(d) < 0) out.push(d);
    }
    let k = 100;
    while (out.length < 3) {
        const d = total + k;
        if (d !== total && out.indexOf(d) < 0) out.push(d);
        k += 100;
    }
    const answerIndex = Math.floor(rnd() * 4);
    out.splice(answerIndex, 0, total);
    return { options: out, answerIndex };
}

function rupiah(n) {
    return "Rp" + String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

/* ================= loader soal campaign + generator 101+ ================= */

function buildQuestion(type, qi, rnd, levelNum) {
    const cap = rangeForLevel(levelNum == null ? 1 : levelNum, qi);
    const n = 1 + Math.floor(rnd() * cap);
    if (type === "count") {
        const shape = pick(rnd, SHAPE_KINDS);
        const o = numOptions(n, rnd, cap);
        return { type, n, cap, shape, options: o.options, answerIndex: o.answerIndex, prompt: "Ada berapa " + SHAPE_NAMES[shape] + "?", hint: "Hitung satu per satu dengan pelan." };
    }
    if (type === "word") {
        const o = numOptions(n, rnd, cap);
        return { type, n, cap, options: o.options, answerIndex: o.answerIndex, prompt: "Angka berapakah \u201c" + NUM_WORDS[n] + "\u201d?", hint: "Baca kata angkanya lalu cocokkan simbolnya." };
    }
    if (type === "spell") {
        const o = wordOptions(n, rnd, cap);
        return { type, n, cap, options: o.options, answerIndex: o.answerIndex, prompt: "Pilih kata yang tepat untuk angka ini.", hint: "Nama angka " + n + " adalah \u201c" + NUM_WORDS[n] + "\u201d." };
    }
    if (type === "group") {
        const ds = distractors(n, rnd, cap).slice(0, 2);
        const groups = shuffle([n, ds[0], ds[1]], rnd);
        return { type, n, cap, options: groups, answerIndex: groups.indexOf(n), prompt: "Kelompok mana yang berisi " + n + " titik?", hint: "Hitung titik di tiap kelompok." };
    }
    if (type === "missing") {
        const start = 1 + Math.floor(rnd() * Math.max(1, cap - 3));
        const seq = [start, start + 1, start + 2, start + 3];
        const hide = Math.floor(rnd() * 4);
        const nn = seq[hide];
        const disp = seq.map((v, i) => (i === hide ? null : v));
        const o = numOptions(nn, rnd, cap);
        return { type, n: nn, cap, seq: disp, options: o.options, answerIndex: o.answerIndex, prompt: "Angka berapa yang hilang dari urutan?", hint: "Lihat angka sebelum dan sesudahnya." };
    }
    if (type === "compare") {
        const left = 1 + Math.floor(rnd() * cap);
        let right = 1 + Math.floor(rnd() * cap);
        let g = 0;
        while (right === left && g++ < 40) right = 1 + Math.floor(rnd() * cap);
        if (right === left) right = (left % cap) + 1;
        return { type, cap, left, right, options: ["Kiri", "Kanan"], answerIndex: left > right ? 0 : 1, prompt: "Sisi mana yang titiknya lebih banyak?", hint: "Bandingkan jumlah titik kiri dan kanan." };
    }
    if (type === "add") {
        const a = 1 + Math.floor(rnd() * (cap - 1));
        const b = 1 + Math.floor(rnd() * (cap - a));
        const nn = a + b;
        const o = numOptions(nn, rnd, cap);
        return { type, n: nn, cap, a, b, options: o.options, answerIndex: o.answerIndex, prompt: "Berapa hasil penjumlahannya?", hint: "Jumlahkan " + a + " dan " + b + "." };
    }
    if (type === "money") {
        const tier = levelNum <= 20 ? 0 : levelNum <= 60 ? 1 : 2;
        const denoms = COIN_TIERS[tier];
        const cnt = 2 + Math.floor(rnd() * (tier === 0 ? 2 : 3));
        const coins = [];
        for (let i = 0; i < cnt; i++) coins.push(pick(rnd, denoms));
        const total = coins.reduce((s, v) => s + v, 0);
        const o = moneyOptions(total, rnd, denoms);
        return { type, n: total, cap, coins, options: o.options, answerIndex: o.answerIndex, prompt: "Hitung uangnya \u2014 berapa jumlah totalnya?", hint: "Jumlahkan nilai setiap koin/uang." };
    }
    /* write */
    const mode = rnd() < 0.5 ? "word" : "dots";
    return {
        type: "write", n, cap, mode,
        prompt: mode === "word" ? "Tulis angka untuk kata \u201c" + NUM_WORDS[n] + "\u201d." : "Hitung titiknya, lalu tulis angkanya.",
        hint: mode === "word" ? "Kata \u201c" + NUM_WORDS[n] + "\u201d artinya angka " + n + "." : "Hitung jumlah titik lalu ketik angkanya.",
    };
}

function rangeForLevel(levelNum, qi) {
    let base;
    const lvl = Math.max(1, levelNum);
    if (lvl <= 10) base = 5;
    else if (lvl <= 25) base = 7;
    else if (lvl <= 45) base = 10;
    else if (lvl <= 70) base = 12;
    else base = 15;
    // endless 101+: keep hard cap but vary within 12-15
    if (lvl > 100) base = 12 + ((lvl - 101) % 4); // 12..15 cycle
    if (qi < 4) return Math.max(3, base - 2);
    if (qi < 8) return Math.max(4, base - 1);
    return Math.min(MAX_N, base);
}

/* Validasi: setiap soal punya tepat satu jawaban benar di antara opsinya. */
function validateQuestion(q) {
    if (!q || !q.type) return false;
    if (q.type === "write") return Number.isInteger(q.n) && q.n >= 1 && q.n <= 99;
    if (q.type === "compare") return q.left !== q.right && Array.isArray(q.options) && q.options.length === 2 && q.answerIndex === (q.left > q.right ? 0 : 1);
    if (!Array.isArray(q.options) || q.options.length < 2) return false;
    if (q.answerIndex < 0 || q.answerIndex >= q.options.length) return false;
    if (new Set(q.options.map(String)).size !== q.options.length) return false;
    if (q.type === "spell") return q.options[q.answerIndex] === NUM_WORDS[q.n];
    if (q.type === "money") return q.options[q.answerIndex] === q.coins.reduce((s, v) => s + v, 0) && q.n === q.options[q.answerIndex];
    if (q.type === "group") return q.options[q.answerIndex] === q.n && q.options.every((v) => v >= 1 && v <= 30);
    return q.options[q.answerIndex] === q.n && q.n >= 1 && q.n <= 30;
}

function normalizeQuestion(q) {
    // Ensure runtime fields exist; LEVELS items already match.
    const out = Object.assign({}, q);
    if (out.type !== "write" && out.type !== "compare" && !Array.isArray(out.options)) out.options = [];
    return out;
}

function cloneQuestions(items) {
    return items.map((q) => normalizeQuestion(JSON.parse(JSON.stringify(q))));
}

/* Endless generator 101+: deterministic per levelNum, same mechanic/rule pool. */
function generateEndlessLevel(levelNum) {
    const seed = ((levelNum * 2654435761) ^ 0xA53C9E5B) >>> 0;
    const rnd = rng(seed);
    let sched;
    const band = ((levelNum - 101) % 4);
    if (band === 0) sched = shuffle(ALL_TYPES.concat(["missing", "add", "compare"]), rnd).slice(0, QUESTIONS);
    else if (band === 1) sched = shuffle(ALL_TYPES.concat(["money", "write", "add"]), rnd).slice(0, QUESTIONS);
    else if (band === 2) sched = shuffle(ALL_TYPES.concat(["spell", "word", "missing"]), rnd).slice(0, QUESTIONS);
    else sched = shuffle(ALL_TYPES.concat(["count", "group", "money", "write"]), rnd).slice(0, QUESTIONS);
    for (let t = 0; t < 40; t++) {
        if (!sched.some((v, i) => i > 0 && v === sched[i - 1])) break;
        sched = shuffle(sched, rnd);
    }
    const uniq = new Set(sched);
    if (uniq.size < 6) {
        for (const tp of ALL_TYPES) {
            if (!uniq.has(tp)) {
                const idx = sched.findIndex((v, i) => sched.indexOf(v) !== i);
                if (idx >= 0) sched[idx] = tp;
                uniq.add(tp);
            }
            if (uniq.size >= 6) break;
        }
    }
    return sched.map((type, i) => {
        const q = buildQuestion(type, i, rnd, levelNum);
        if (validateQuestion(q)) return q;
        const fallback = buildQuestion("count", i, rnd, levelNum);
        return validateQuestion(fallback) ? fallback : buildQuestion("count", i, rng((seed + i + 1) >>> 0), Math.min(100, levelNum));
    });
}

function loadLevelQuestions(levelNum) {
    if (isPredefinedLevel(levelNum)) {
        const def = LEVELS[levelNum - 1];
        if (def && Array.isArray(def.items) && def.items.length === QUESTIONS) {
            const items = cloneQuestions(def.items);
            // Validate predefined items; fallback per-item to deterministic generator if corrupted.
            return items.map((q, i) => {
                if (validateQuestion(q)) return q;
                const rnd = rng(((levelNum * 131 + i) * 2654435761) >>> 0);
                const fb = buildQuestion(q && q.type ? q.type : "count", i, rnd, levelNum);
                return validateQuestion(fb) ? fb : buildQuestion("count", i, rnd, levelNum);
            });
        }
    }
    return generateEndlessLevel(levelNum);
}

function isCorrect(q, value) {
    return q.type === "write" ? value === q.n : value === q.answerIndex;
}
function correctValue(q) { return q.type === "write" ? q.n : q.answerIndex; }
function wrongValue(q) {
    if (q.type === "write") {
        let d = q.n + (Math.random() < 0.5 ? -1 : 1) * (1 + Math.floor(Math.random() * 3));
        if (d < 0 || d === q.n) d = q.n + 2;
        return Math.min(99, d);
    }
    return (q.answerIndex + 1 + Math.floor(Math.random() * (q.options.length - 1))) % q.options.length;
}
function answerText(q) {
    if (q.type === "spell") return NUM_WORDS[q.n];
    if (q.type === "money") return rupiah(q.n);
    if (q.type === "compare") return q.options[q.answerIndex] + " (" + q.left + " vs " + q.right + ")";
    if (q.type === "write") return String(q.n);
    return q.n + " (" + NUM_WORDS[q.n] + ")";
}

/* ================= SVG & HTML helper ================= */

function esc(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function shapeSVG(kind) {
    if (kind === "circle") return '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="#8b5cf6" stroke="#6d28d9" stroke-width="1"/></svg>';
    if (kind === "triangle") return '<svg viewBox="0 0 24 24" aria-hidden="true"><polygon points="12,3 22,21 2,21" fill="#14b8a6" stroke="#0f766e" stroke-width="1"/></svg>';
    if (kind === "square") return '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="3" fill="#0ea5e9" stroke="#0369a1" stroke-width="1"/></svg>';
    if (kind === "heart") return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" fill="#f43f5e"/></svg>';
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><polygon points="12,2 15,9 22,9.5 17,14.5 18.5,22 12,18 5.5,22 7,14.5 2,9.5 9,9" fill="#fbbf24" stroke="#b45309" stroke-width="1"/></svg>';
}

function dots(n, kind, sm) {
    let s = '<div class="nl-dots' + (sm ? " sm" : "") + '">';
    const one = shapeSVG(kind);
    for (let i = 0; i < n; i++) s += one;
    return s + "</div>";
}

function coinSVG(v) {
    const label = String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    if (v >= 2000) {
        const col = BILL_COLORS[v] || "#9ca3af";
        return '<svg viewBox="0 0 52 52" role="img" aria-label="uang ' + rupiah(v) + '"><rect x="3" y="12" width="46" height="28" rx="4" fill="' + col + '"/><rect x="7" y="16" width="38" height="20" rx="3" fill="none" stroke="#ffffff88" stroke-width="1.5"/><text x="26" y="21" text-anchor="middle" font-size="5.5" font-weight="700" fill="#ffffffcc" font-family="inherit">RUPIAH</text><text x="26" y="31" text-anchor="middle" font-size="' + (label.length > 5 ? 8 : 10) + '" font-weight="800" fill="#fff" font-family="inherit">' + label + "</text></svg>";
    }
    const col = COIN_COLORS[v] || "#e4e4e7";
    return '<svg viewBox="0 0 52 52" role="img" aria-label="koin ' + rupiah(v) + '"><circle cx="26" cy="26" r="21" fill="' + col + '" stroke="#00000022" stroke-width="1.5"/><circle cx="26" cy="26" r="16.5" fill="none" stroke="#ffffff99" stroke-width="1.5" stroke-dasharray="2.5 2"/><text x="26" y="19" text-anchor="middle" font-size="5.5" font-weight="700" fill="#52525b" font-family="inherit">RP</text><text x="26" y="31" text-anchor="middle" font-size="' + (v >= 1000 ? 9 : 11) + '" font-weight="800" fill="#3f3f46" font-family="inherit">' + label + "</text></svg>";
}

function heartSVG(full) {
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" fill="' + (full ? "#ef4444" : "#e2e8f0") + '"/></svg>';
}

function traceDigit(d) {
    return '<svg viewBox="0 0 30 36" aria-hidden="true"><text x="15" y="27" text-anchor="middle" font-size="26" font-weight="800" font-family="inherit" fill="none" stroke="#a78bfa" stroke-width="1.3" stroke-dasharray="3 2.4">' + d + "</text></svg>";
}

const BACK_SVG = iconSVG("back");

/* ================= mount ================= */

export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"number-learning"), GAME_CSS);
    const { onExit = () => {} } = context;
    let state = null;
    let destroyed = false;
    let timers = [];
    const ui = {
        help: true,
        cheat: false,
        paused: false,
        buffer: "",
        cheatUsed: false,
        schedKey: null,
        cheats: { reveal: false, lives: false, auto: false },
    };

    /* ---------------- help content ---------------- */
    const helpSections = [
      { title: "Aturan Main", items: [
        "Jawab <b>12 soal</b> satu per satu. Setiap jawaban benar memberi <b>+1 poin</b>.",
        "Jawaban salah mengurangi <b>1 nyawa</b>. Kamu punya <b>3 nyawa</b>.",
        "Permainan selesai saat semua soal terjawab atau nyawa habis.",
        "Campaign: <b>100 level</b> handcrafted. Lulus level (minimal 60% benar) untuk membuka level berikutnya.",
        "Setelah level 100, mode <b>Endless</b> (101+) memakai generator deterministik dari aturan yang sama.",
      ] },
      { title: "Jenis Soal", items: [
        "<b>Hitung Benda</b> — hitung bintang/lingkaran/dll, pilih angkanya.",
        "<b>Kata ke Angka</b> — baca kata seperti “tujuh”, pilih simbolnya.",
        "<b>Angka ke Kata</b> — lihat angka, pilih kata yang tepat.",
        "<b>Grup Titik</b> — pilih kelompok dengan jumlah titik yang diminta.",
        "<b>Angka Hilang</b> — lengkapi urutan, mis. 3, 4, ?, 6.",
        "<b>Bandingkan</b> — pilih sisi dengan titik lebih banyak.",
        "<b>Penjumlahan</b> — jumlahkan dua kelompok benda.",
        "<b>Tulis Angka</b> — ketik sendiri angkanya (latihan menulis!).",
        "<b>Hitung Uang</b> — jumlahkan koin &amp; uang kertas Rupiah.",
      ] },
      { title: "Cara Menulis Angka", paragraphs: [
        "Ingat bentuk tiap angka: mulai dari atas, ikuti garisnya, tulis dari kiri ke kanan. Tiru garis putus-putus di bawah ini, lalu latih lewat soal <b>Tulis Angka</b>.",
      ], items: [
        '<div class="nl-chart">' + [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => '<div class="nl-chart-cell">' + traceDigit(d) + '<span>' + NUM_WORDS[d] + '</span></div>').join("") + '</div>',
        [10, 11, 12, 13, 14, 15].map((n) => "<b>" + n + "</b> " + NUM_WORDS[n]).join(" · "),
      ] },
      { title: "Mengenal Uang Rupiah", paragraphs: [
        "Jumlahkan semua nilai yang terlihat. Contoh: 500 + 200 + 100 = <b>Rp800</b>.",
        [100, 200, 500, 1000, 2000, 5000, 10000].map((v) => coinSVG(v) + " " + rupiah(v)).join(" · "),
      ] },
      { title: "Kontrol", items: [
        '<span class="gui-kbd">1</span>–<span class="gui-kbd">4</span> pilih jawaban · <span class="gui-kbd">0</span>–<span class="gui-kbd">9</span> menulis angka · <span class="gui-kbd">Enter</span> kirim jawaban/mulai · <span class="gui-kbd">Backspace</span> hapus digit.',
        '<span class="gui-kbd">←</span><span class="gui-kbd">→</span> + <span class="gui-kbd">Enter</span> pindah fokus &amp; pilih (mouse juga bisa).',
        '<span class="gui-kbd">H</span> bantuan · <span class="gui-kbd">C</span> cheat · <span class="gui-kbd">R</span> main ulang · <span class="gui-kbd">P</span>/<span class="gui-kbd">Esc</span> jeda/tutup overlay.',
        "Di HP: semua tombol besar &amp; ramah sentuh — cukup ketuk. Keypad virtual muncul otomatis untuk soal menulis.",
      ] },
    ];

    function readyContent() {
        return "<p>Jawab 12 soal angka. Benar <b>+1 poin</b>, salah <b>−1 nyawa</b>. Selesaikan semua soal sebelum nyawa habis!</p>" +
            "<p>Tingkat kesulitan naik otomatis dari 1–5 sampai 1–15.</p>";
    }
    function overContent() {
        const win = state.winner === 1;
        const title = win ? "Hebat!" : "Permainan Selesai";
        const head = $('[data-el="overTitle"]');
        if (head) { head.textContent = title; head.className = win ? "nl-win" : "nl-lose"; }
        return "<p>" + esc(state.reason) + "</p>" +
            '<div class="nl-stats"><div class="nl-stat"><b>' + state.score + "/" + QUESTIONS + "</b><span>Skor</span></div>" +
            '<div class="nl-stat"><b>' + state.lives + "/" + LIVES + "</b><span>Nyawa tersisa</span></div></div>" +
            "<p>" + (ui.cheatUsed ? "Cheat digunakan — rekor tidak dicatat." : "Rekor terbaik: " + best() + "/" + QUESTIONS + ".") + "</p>";
    }

    /* ---------------- shell (UI kit) ---------------- */
    const kit = createGameShell(root, {
      prefix: "nlx",
      category: context.category || META.category,
      hud: {
        keys: { round: "qi" },
        values: { qi: "1/" + QUESTIONS, score: 0, lives: LIVES },
        hiddenChips: ["time"],
      },
      info: [
        { raw: '<span class="gui-chip">LEVEL <b data-hud="level">1</b></span>' },
        { raw: '<span class="gui-chip">TIPE <b data-hud="type">—</b></span>' },
        { raw: '<span class="gui-chip">ANGKA <b data-hud="range">1–5</b></span>' },
        { raw: '<span class="gui-chip">TERBUKA <b data-hud="unlocked">1</b></span>' },
        { raw: '<span class="gui-chip nlx-status" data-statuswrap><i></i><span data-status>Siap</span></span>' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          mk("div", { class: "nl-shell", "data-content": "" }, board);
          return {};
        },
      },
      overlays: {
        ready: {
          title: "Number Learning",
          body: '<div data-el="readyBody"></div>',
          primary: "Mulai Level", primaryAction: "start",
          actions: [{ label: "Cara Bermain", attrs: ' data-act="help"' }],
        },
        over: {
          title: '<span data-el="overTitle"></span>',
          body: '<div data-el="overBody"></div>',
          primary: "Level Berikutnya", primaryAction: "next",
          actions: [
            { label: "Ulangi Level", attrs: ' data-act="restart"' },
            { label: "Cara Bermain", attrs: ' data-act="help"' },
          ],
        },
        cheat: {
          title: "Cheat",
          closeLabel: "Tutup", closeAction: "cheat-close",
          paragraphs: ["Mode latihan. Jika cheat dipakai, rekor terbaik tidak disimpan."],
          toggles: CHEAT_DEFS.map((c) => ({ key: "cheatact", value: c[0], label: c[1] })),
          cardActions: [
            { key: "cheatact", value: "solve", label: "Jawab Benar Sekarang" },
            { key: "cheatact", value: "skip", label: "Lewati Soal" },
          ],
        },
        pause: { title: "Paused", primary: "Resume", primaryAction: "resume" },
        help: {
          title: "Cara Bermain",
          closeLabel: "Tutup", closeAction: "help-close",
          sections: helpSections,
          primary: "Mengerti", primaryAction: "help-close",
        },
      },
    });

    /* UI-kit alias: data-ui-action -> data-act lama + aksi cheat. */
    const actAlias = { "help-close": "close", "cheat-close": "close", cheats: "cheat" };
    root.querySelectorAll("[data-ui-action]").forEach((b) => {
      b.dataset.act = actAlias[b.dataset.uiAction] || b.dataset.uiAction;
    });
    root.querySelectorAll("[data-cheatact]").forEach((b) => {
      const v = b.dataset.cheatact;
      if (v === "solve" || v === "skip") b.dataset.act = v;
      else { b.dataset.act = "toggle"; b.dataset.c = v; }
    });
    const $ = (sel) => root.querySelector(sel);
    const board = $("[data-board]");
    const contentEl = $("[data-content]");
    const statusWrap = $("[data-statuswrap]");
    const pauseBtn = $("[data-pause-btn]");
    const ovReady = $('[data-ov="ready"]'), ovOver = $('[data-ov="over"]');
    const ovCheat = $('[data-ov="cheat"]'), ovHelp = $('[data-ov="help"]'), ovPause = $('[data-ov="pause"]');
    const readyBody = $('[data-el="readyBody"]'), overBody = $('[data-el="overBody"]');

    /* ---------- overlay toggle ---------- */
    function toggleHelp(on) {
        ui.help = typeof on === "boolean" ? on : !ui.help;
        if (ui.help) {
            ui.cheat = false;
            if (ui.paused) { ui.paused = false; thawTimers(); }
        }
        render();
    }
    function toggleCheat(on) {
        ui.cheat = typeof on === "boolean" ? on : !ui.cheat;
        if (ui.cheat) {
            ui.help = false;
            if (ui.paused) { ui.paused = false; thawTimers(); }
        }
        render();
    }
    function togglePause(on) {
        ui.paused = typeof on === "boolean" ? on : !ui.paused;
        if (ui.paused) {
            ui.help = false;
            ui.cheat = false;
            freezeTimers();
        } else {
            thawTimers();
        }
        render();
    }

    /* ---------- timer aman ---------- */
    function armTimer(t) {
        t.due = Date.now() + t.remaining;
        t.id = setTimeout(() => {
            timers = timers.filter((x) => x !== t);
            if (!destroyed && !ui.paused) t.fn();
        }, t.remaining);
    }
    function schedule(fn, ms) {
        const t = { fn, remaining: Math.max(0, ms), due: 0, id: null };
        timers.push(t);
        armTimer(t);
    }
    function clearTimers() { timers.forEach((t) => clearTimeout(t.id)); timers = []; }
    function freezeTimers() {
        const now = Date.now();
        timers.forEach((t) => { clearTimeout(t.id); t.remaining = Math.max(0, t.due - now); t.id = null; });
    }
    function thawTimers() { timers.forEach((t) => { if (t.id == null) armTimer(t); }); }

    /* ---------- state & skor ---------- */
    function best() {
        const p = loadProgress();
        return p.bestLevel || 0;
    }
    function saveBest() {
        if (ui.cheatUsed) return;
        if (!state) return;
        const win = state.score >= Math.ceil(QUESTIONS * 0.6);
        if (win) {
            markLevelCleared(state.levelNum, state.score);
        } else {
            const p = loadProgress();
            const prev = Number(p.bestScoreByLevel[String(state.levelNum)] || 0);
            if (state.score > prev) { p.bestScoreByLevel[String(state.levelNum)] = state.score; saveProgress(p); }
        }
    }
    function cur() { return state.questions[Math.min(state.qi, QUESTIONS - 1)]; }
    function canAnswer() {
        return Boolean(state) && state.phase === "playing" && !state.answered && !ui.paused;
    }
    function statusText() {
        if (!state) return "Menunggu";
        if (state.phase === "ready") return "Siap";
        if (state.phase === "over") return "Selesai";
        return "Jawab soal ini";
    }

    /* ---------- render ---------- */
    function hearts(n) {
        let s = "";
        for (let i = 0; i < LIVES; i++) s += heartSVG(i < n);
        return s;
    }
    function displayHTML(q) {
        if (q.type === "count") return dots(q.n, q.shape, false);
        if (q.type === "word") return '<div class="nl-word">\u201c' + NUM_WORDS[q.n] + '\u201d</div>';
        if (q.type === "spell" || q.type === "group") return '<div class="nl-num">' + q.n + "</div>";
        if (q.type === "missing") {
            return '<div class="nl-seq">' + q.seq.map((v) => v === null ? '<b class="miss">?</b>' : "<b>" + v + "</b>").join("") + "</div>";
        }
        if (q.type === "compare") {
            return '<div class="nl-cmp"><div><label>KIRI</label>' + dots(q.left, "circle", false) + "</div>" +
                "<div><label>KANAN</label>" + dots(q.right, "circle", false) + "</div></div>";
        }
        if (q.type === "add") {
            return '<div class="nl-eq">' + q.a + " + " + q.b + ' = ?</div><div class="nl-eqdots">' +
                dots(q.a, "circle", true) + "<span>+</span>" + dots(q.b, "circle", true) + "</div>";
        }
        if (q.type === "money") return '<div class="nl-money">' + q.coins.map(coinSVG).join("") + "</div>";
        const a = state.answered;
        const shown = a ? String(a.skipped ? q.n : a.value) : ui.buffer;
        const top = q.mode === "word" ? '<div class="nl-word">\u201c' + NUM_WORDS[q.n] + '\u201d</div>' : dots(q.n, "circle", false);
        return top + '<div class="nl-buffer" aria-label="angka yang ditulis">' + esc(shown) + (canAnswer() ? "<i></i>" : "") + "</div>";
    }
    function padHTML() {
        const dis = !canAnswer();
        const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "back", "0", "ok"];
        return '<div class="nl-pad">' + keys.map((k) => {
            if (k === "back") return '<button type="button" class="nl-key" data-act="key" data-k="back" aria-label="Hapus digit"' + (dis || !ui.buffer ? " disabled" : "") + ">" + BACK_SVG + "</button>";
            if (k === "ok") return '<button type="button" class="nl-key ok" data-act="key" data-k="ok"' + (dis || !ui.buffer ? " disabled" : "") + ">Jawab</button>";
            return '<button type="button" class="nl-key" data-act="key" data-k="' + k + '"' + (dis ? " disabled" : "") + ">" + k + "</button>";
        }).join("") + "</div>";
    }
    function optsHTML(q) {
        if (q.type === "write") return padHTML();
        const dis = !canAnswer();
        const a = state.answered;
        const cls = q.type === "group" ? "c3" : (q.type === "spell" || q.type === "money" || q.type === "compare") ? "c2" : "";
        return '<div class="nl-opts ' + cls + '">' + q.options.map((o, i) => {
            let c = "nl-opt";
            let inner;
            if (q.type === "group") inner = dots(o, "circle", true);
            else if (q.type === "money") { c += " txt"; inner = rupiah(o); }
            else if (q.type === "spell" || q.type === "compare") { c += " txt"; inner = esc(o); }
            else inner = o;
            if (a) {
                if (i === q.answerIndex) c += " good";
                else if (a.value === i && !a.correct) c += " bad";
            } else if (ui.cheats.reveal && canAnswer() && i === q.answerIndex) c += " hint";
            return '<button type="button" class="' + c + '" data-act="opt" data-i="' + i + '" data-key="' + (i + 1) + '"' + (dis ? " disabled" : "") + ">" + inner + "</button>";
        }).join("") + "</div>";
    }
    function fbHTML() {
        const a = state.answered;
        if (state.phase === "ready") return '<div class="nl-fb mut">Tekan Mulai untuk bermain.</div>';
        if (state.phase === "over") return '<div class="nl-fb mut">Permainan selesai.</div>';
        if (!a) {
            const t = cur().type === "write" ? "Ketik angkanya, lalu tekan Jawab." : "Pilih jawaban yang benar.";
            return '<div class="nl-fb mut">' + t + "</div>";
        }
        if (a.skipped) return '<div class="nl-fb mut">Soal dilewati (cheat).</div>';
        if (a.correct) return '<div class="nl-fb good" role="status">Benar! ' + esc(answerText(cur())) + "</div>";
        return '<div class="nl-fb bad" role="status">Belum tepat' + (a.protected ? " (nyawa dilindungi cheat)" : "") + ". Jawaban: " + esc(answerText(cur())) + "</div>";
    }

    function render() {
        if (!board || !contentEl) return;
        if (!state) {
            contentEl.innerHTML = '<div class="nl-qcard"><div class="nl-fb mut">Memuat permainan\u2026</div></div>';
        } else {
            const q = cur();
            const kbd = q.type === "write"
                ? "<span><kbd>0\u20139</kbd> tulis</span><span><kbd>Backspace</kbd> hapus</span><span><kbd>Enter</kbd> jawab</span>"
                : "<span><kbd>1\u20134</kbd> pilih</span><span><kbd>\u2190\u2192</kbd> fokus</span>";
            contentEl.innerHTML =
                '<div class="nl-qcard">' +
                '<div class="nl-progress" data-progress><i style="width:0%"></i></div>' +
                '<div class="nl-prompt">' + esc(q.prompt) + "</div>" +
                '<div class="nl-display">' + displayHTML(q) + "</div>" +
                optsHTML(q) + fbHTML() +
                '<div class="nl-kbd">' + kbd + "<span><kbd>H</kbd> bantuan</span><span><kbd>C</kbd> cheat</span><span><kbd>P</kbd> jeda</span><span><kbd>R</kbd> ulang</span></div>" +
                "</div>";
        }
        syncUI();
    }

    function syncUI() {
        const s = state;
        const set = (sel, text) => { const el = $(sel); if (el) el.textContent = text; };
        kit.setChip("score", s ? s.score : 0);
        kit.setChip("lives", s ? s.lives : LIVES);
        const prog = loadProgress();
        set('[data-hud="qi"]', s ? Math.min(s.qi + 1, QUESTIONS) + "/" + QUESTIONS : "1/" + QUESTIONS);
        set('[data-hud="level"]', s ? (isPredefinedLevel(s.levelNum) ? String(s.levelNum) : (s.levelNum - TOTAL_PREDEFINED) + "+") : "1");
        set('[data-hud="type"]', s ? (TYPE_LABELS[cur().type] || "—") : "—");
        set('[data-hud="range"]', s ? "1–" + rangeForLevel(s.levelNum, Math.min(s.qi, QUESTIONS - 1)) : "—");
        set('[data-hud="unlocked"]', String(Math.min(prog.unlocked, TOTAL_PREDEFINED)) + (prog.unlocked > TOTAL_PREDEFINED ? "+" : ""));
        set("[data-status]", statusText());
        if (statusWrap) statusWrap.classList.toggle("live", Boolean(s && s.phase === "playing" && !ui.paused));
        const progress = $("[data-progress] i");
        if (progress) progress.style.width = (s && s.phase === "over" ? 100 : s ? Math.round((s.qi / QUESTIONS) * 100) : 0) + "%";

        const lock = ui.help || ui.paused;
        if (ovReady) {
            ovReady.hidden = lock || ui.cheat || !s || s.phase !== "ready";
            if (!ovReady.hidden && readyBody) readyBody.innerHTML = readyContent();
        }
        if (ovOver) {
            ovOver.hidden = lock || ui.cheat || !s || s.phase !== "over";
            if (!ovOver.hidden && overBody) {
                overBody.innerHTML = overContent();
                const nextBtn = ovOver.querySelector('[data-act="next"], [data-act="restart"]');
                if (nextBtn) {
                    const win = s && s.winner === 1;
                    nextBtn.textContent = win ? "Level Berikutnya" : "Coba Lagi";
                    nextBtn.dataset.act = win ? "next" : "restart";
                    nextBtn.dataset.uiAction = win ? "next" : "restart";
                }
            }
        }
        if (ovCheat) ovCheat.hidden = lock || !ui.cheat;
        if (ovHelp) ovHelp.hidden = !ui.help;
        if (ovPause) ovPause.hidden = !ui.paused;

        if (pauseBtn) {
            const want = ui.paused ? "play" : "pause";
            if (pauseBtn.dataset.iconState !== want) {
                pauseBtn.dataset.iconState = want;
                kit.setButton("pause", { label: ui.paused ? "Resume" : "Pause", icon: want });
            }
            pauseBtn.setAttribute("aria-label", ui.paused ? "Resume" : "Pause");
        }
        const cheatBtn = $('[data-ui-action="cheats"]');
        if (cheatBtn) {
            cheatBtn.classList.toggle("on", ui.cheat);
            cheatBtn.setAttribute("aria-pressed", String(ui.cheat));
        }
        root.querySelectorAll("[data-cheatact]").forEach((b) => {
            const id = b.dataset.cheatact;
            const on = Object.prototype.hasOwnProperty.call(ui.cheats, id) ? ui.cheats[id] : false;
            b.classList.toggle("on", on);
            b.setAttribute("aria-pressed", String(on));
            const em = b.querySelector("em");
            if (em) em.textContent = on ? "ON" : "OFF";
        });
    }

    function publish() {
        render();
        ensureSchedules();
    }

    /* ---------- auto-jawab cheat ---------- */
    function ensureSchedules() {
        if (ui.paused || !state || state.phase !== "playing" || state.answered) return;
        if (!ui.cheats.auto) return;
        const key = state.roundId + ":" + state.qi;
        if (ui.schedKey === key) return;
        ui.schedKey = key;
        ui.cheatUsed = true;
        const rid = state.roundId, qiSnap = state.qi;
        schedule(() => {
            if (state && state.roundId === rid && state.qi === qiSnap && state.phase === "playing" && !state.answered) {
                applyAction({ type: "answer", value: correctValue(cur()) });
            }
        }, 700);
    }
    function scheduleAdvance(ms) {
        const rid = state.roundId, qiSnap = state.qi;
        schedule(() => {
            if (!ui.paused && state && state.roundId === rid && state.qi === qiSnap && state.phase === "playing" && state.answered) advance();
        }, ms);
    }

    /* ---------- alur permainan ---------- */
    function advance() {
        if (state.lives <= 0) {
            finish(0, "Nyawa habis di soal " + (state.qi + 1) + ".");
            return;
        }
        state.qi++;
        if (state.qi >= QUESTIONS) { finishByScore(); return; }
        state.answered = null;
        ui.buffer = "";
        publish();
    }
    function finishByScore() {
        const win = state.score >= Math.ceil(QUESTIONS * 0.6);
        finish(win ? 1 : 0, "Skor akhir " + state.score + "/" + QUESTIONS + ".");
    }
    function finish(winner, reason) {
        state.phase = "over";
        state.winner = winner;
        state.reason = reason;
        saveBest();
        publish();
    }
    function newGame(levelNum) {
        clearTimers();
        ui.buffer = "";
        ui.schedKey = null;
        ui.cheat = false;
        ui.paused = false;
        const prog = loadProgress();
        const lvl = Math.max(1, Math.floor(Number(levelNum) || prog.unlocked || 1));
        const questions = loadLevelQuestions(lvl);
        state = {
            v: 3,
            roundId: Date.now() + Math.floor(Math.random() * 10000),
            levelNum: lvl,
            phase: "ready",
            qi: 0,
            score: 0,
            lives: LIVES,
            answered: null,
            questions,
            winner: null,
            reason: "",
        };
        publish();
    }

    /* ---------- aksi ---------- */
    function applyAction(action) {
        if (!state || !action || typeof action.type !== "string") return;
        if (action.type === "start") {
            if (state.phase === "ready") { state.phase = "playing"; publish(); }
            return;
        }
        if (action.type === "restart") { newGame(state ? state.levelNum : 1); return; }
        if (action.type === "next") {
            const base = state ? state.levelNum : 1;
            const next = (state && state.winner === 1) ? base + 1 : base;
            newGame(next);
            return;
        }
        if (action.type === "skip") {
            if (state.phase === "playing" && !state.answered) {
                state.answered = { value: null, correct: false, skipped: true, protected: false };
                publish();
                scheduleAdvance(800);
            }
            return;
        }
        if (action.type === "answer") {
            if (state.phase !== "playing" || state.answered) return;
            const q = cur();
            const value = Number.parseInt(action.value, 10);
            if (!Number.isInteger(value)) return;
            if (q.type === "write") { if (value < 0 || value > 99) return; }
            else if (value < 0 || value >= q.options.length) return;
            const ok = isCorrect(q, value);
            const prot = ui.cheats.lives && !ok;
            if (ok) state.score++;
            else if (!prot) state.lives--;
            state.answered = { value, correct: ok, skipped: false, protected: prot };
            publish();
            scheduleAdvance(ok ? 1100 : 1700);
        }
    }
    function submitAction(action) { applyAction(action); }

    /* ---------- input: mouse / sentuh ---------- */
    function handleClick(event) {
        if (event.target.closest("[data-help]")) { toggleHelp(); return; }
        if (event.target.closest("[data-exit]")) { clearTimers(); onExit(); return; }
        const el = event.target.closest("[data-act]");
        if (!el || el.disabled) return;
        const act = el.dataset.act;
        if (act === "start" || act === "restart") { submitAction({ type: act }); return; }
        if (act === "help" || act === "help-close") { toggleHelp(); return; }
        if (act === "cheat") { toggleCheat(); return; }
        if (act === "pause") { togglePause(); return; }
        if (act === "resume") { togglePause(false); return; }
        if (act === "close") { ui.help = false; ui.cheat = false; render(); return; }
        if (ui.paused || ui.help) return;
        if (act === "opt") { if (canAnswer()) submitAction({ type: "answer", value: Number(el.dataset.i) }); return; }
        if (act === "key") {
            if (!canAnswer() || cur().type !== "write") return;
            const key = el.dataset.k;
            if (key === "back") ui.buffer = ui.buffer.slice(0, -1);
            else if (key === "ok") {
                if (ui.buffer) { submitAction({ type: "answer", value: Number(ui.buffer) }); ui.buffer = ""; render(); }
                return;
            } else if (ui.buffer.length < 2) ui.buffer += key;
            render();
            return;
        }
        if (act === "toggle") {
            if (!ui.cheat) return;
            const c = el.dataset.c;
            ui.cheats[c] = !ui.cheats[c];
            if (ui.cheats[c]) ui.cheatUsed = true;
            render();
            ensureSchedules();
            return;
        }
        if (act === "skip") {
            if (ui.cheat && canAnswer()) { ui.cheatUsed = true; ui.cheat = false; submitAction({ type: "skip" }); }
            return;
        }
        if (act === "solve") {
            if (ui.cheat && canAnswer()) { ui.cheatUsed = true; ui.cheat = false; submitAction({ type: "answer", value: correctValue(cur()) }); }
        }
    }

    /* ---------- input: keyboard desktop ---------- */
    function onKey(e) {
        if (destroyed || !root.isConnected) return;
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        const t = e.target;
        if (t && t.closest && t.closest("input,textarea,select,[contenteditable=true]")) return;
        const k = e.key;
        if (k === "h" || k === "H") { toggleHelp(); e.preventDefault(); return; }
        if (ui.help) {
            if (k === "Escape" || k === "Enter") { toggleHelp(false); e.preventDefault(); }
            return;
        }
        if (k === "c" || k === "C") { toggleCheat(); e.preventDefault(); return; }
        if (ui.cheat) {
            if (k === "Escape" || k === "Enter") { toggleCheat(false); e.preventDefault(); }
            return;
        }
        if (k === "p" || k === "P") { togglePause(); e.preventDefault(); return; }
        if (ui.paused) {
            if (k === "Escape" || k === "Enter") { togglePause(false); e.preventDefault(); }
            return;
        }
        if (k === "Escape") return;
        if (k === "r" || k === "R") { submitAction({ type: "restart" }); e.preventDefault(); return; }
        if (!state) return;
        if (state.phase === "ready" && k === "Enter") { submitAction({ type: "start" }); e.preventDefault(); return; }
        if (state.phase === "over" && k === "Enter") { submitAction({ type: state.winner === 1 ? "next" : "restart" }); e.preventDefault(); return; }
        if (!canAnswer()) return;
        const q = cur();
        if (q.type === "write") {
            if (/^[0-9]$/.test(k)) {
                if (ui.buffer.length < 2) { ui.buffer += k; render(); }
                e.preventDefault();
            } else if (k === "Backspace") {
                ui.buffer = ui.buffer.slice(0, -1); render(); e.preventDefault();
            } else if (k === "Enter") {
                if (ui.buffer) { submitAction({ type: "answer", value: Number(ui.buffer) }); ui.buffer = ""; render(); }
                e.preventDefault();
            }
            return;
        }
        if (/^[1-4]$/.test(k)) {
            const i = Number(k) - 1;
            if (i < q.options.length) { submitAction({ type: "answer", value: i }); e.preventDefault(); }
            return;
        }
        if (k === "ArrowLeft" || k === "ArrowRight") {
            const btns = Array.from(board.querySelectorAll('[data-act="opt"]')).filter((b) => !b.disabled);
            if (btns.length) {
                const idx = btns.indexOf(document.activeElement);
                const next = k === "ArrowRight" ? (idx + 1) % btns.length : (idx - 1 + btns.length) % btns.length;
                btns[next].focus();
                e.preventDefault();
            }
        }
    }

    root.addEventListener("click", handleClick);
    document.addEventListener("keydown", onKey);
    clearLegacyProgress();
    const _prog = loadProgress();
    newGame(_prog.unlocked || 1);

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"number-learning"));
            destroyed = true;
            clearTimers();
            root.removeEventListener("click", handleClick);
            document.removeEventListener("keydown", onKey);
            root.replaceChildren();
        },
    };
}

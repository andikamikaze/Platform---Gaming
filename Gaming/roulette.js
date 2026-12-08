/* ==== GAME: roulette.js ==== */
/*
  Roulette — European single-zero (37 pocket).
  Format baru: export const META + export function mount(root, context).
  Setelah menaruh file ini di JS/games/, jalankan:
    node tools/build-games-manifest.mjs
*/

import { iconSVG } from "../JS/icons.js";
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
.rlt-app [hidden]{display:none!important}
.rlt-app{--rlt-surface:var(--color-surface);--rlt-soft:var(--color-surface-muted,var(--gui-surface-soft));--rlt-ink:var(--color-text);--rlt-mut:var(--color-text-muted);--rlt-line:var(--color-border);color:var(--rlt-ink);min-width:0}

.rlt-app .rlt-statusdot{width:7px;height:7px;border-radius:50%;background:#94a3b8;flex:none}
.rlt-app .rlt-cheatbadge{border-color:#f59e0b;color:#b45309;background:#fffbeb}
.rlt-app .rlt-wide{max-width:100%}

.rlt-app .rlt-stage{position:relative;display:flex;flex-direction:column;gap:12px;overflow:auto;padding:12px;background:var(--rlt-surface);border:1px solid var(--rlt-line);border-radius:12px;min-width:0;min-height:420px}
/* Keep board-top visible above scrolling content and clear of it in flow. */
.rlt-app .gui-board-top{position:sticky;top:8px;left:auto;right:auto;order:-1;margin:0 0 2px;z-index:3}

.rlt-app .rlt-players{display:flex;gap:12px;flex-wrap:wrap;min-width:0}
.rlt-app .rlt-pcard{position:relative;flex:1 1 180px;min-width:0;border:1px solid var(--rlt-line);border-radius:10px;padding:12px;background:var(--rlt-soft);transition:border-color .16s ease,box-shadow .16s ease}
.rlt-app .rlt-pcard.turn{border-color:#f59e0b;box-shadow:0 0 0 2px #f59e0b33;background:var(--rlt-surface)}
.rlt-app .rlt-pname{display:flex;align-items:center;gap:8px;font-size:13px;font-weight:700;flex-wrap:wrap;min-width:0}
.rlt-app .rlt-dot{width:9px;height:9px;border-radius:50%;flex:0 0 auto}
.rlt-app .rlt-pcard.s0 .rlt-dot{background:#f59e0b}
.rlt-app .rlt-pcard.s1 .rlt-dot{background:#3b82f6}
.rlt-app .rlt-ptag{font-style:normal;font-size:10px;font-weight:800;color:var(--rlt-mut);border:1px solid var(--rlt-line);border-radius:999px;padding:1px 8px}
.rlt-app .rlt-pbank{font-size:24px;font-weight:800;letter-spacing:.01em;margin-top:4px;font-variant-numeric:tabular-nums}
.rlt-app .rlt-psub{font-size:11.5px;color:var(--rlt-mut);margin-top:4px;line-height:1.4}
.rlt-app .rlt-delta{position:absolute;right:12px;top:12px;pointer-events:none}
.rlt-app .rlt-delta span{display:block;font-weight:800;font-size:15px;animation:rltFloat 1.1s ease-out forwards}
.rlt-app .rlt-delta .pos{color:#059669}
.rlt-app .rlt-delta .neg{color:#dc2626}
@keyframes rltFloat{from{opacity:1;transform:translateY(0)}to{opacity:0;transform:translateY(-24px)}}
.rlt-app .rlt-meta{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;font-size:12px;color:var(--rlt-mut);min-width:0}
.rlt-app .rlt-results{display:flex;gap:4px;flex-wrap:wrap}
.rlt-app .rlt-r{font-style:normal;font-size:10.5px;font-weight:800;color:#fff;border-radius:6px;padding:2px 6px}
.rlt-app .rlt-r.red{background:#dc2626}.rlt-app .rlt-r.black{background:#1f2937}.rlt-app .rlt-r.green{background:#059669}
.rlt-app .rlt-layout{display:flex;flex:1 1 auto;min-height:0;flex-wrap:wrap;gap:16px;align-items:center;align-content:center;justify-content:center;min-width:0}
.rlt-app .rlt-left{display:flex;flex-direction:column;align-items:center;gap:12px;flex:0 1 300px;width:100%;max-width:320px;min-width:0}
.rlt-app .rlt-wheel-wrap{position:relative;width:100%;max-width:300px;aspect-ratio:1/1}
.rlt-app .rlt-wheel{width:100%;height:100%;display:block;transition:transform 4.2s cubic-bezier(.17,.84,.26,1)}
.rlt-app .rlt-orbit{position:absolute;inset:0;pointer-events:none;transition:transform 4.2s cubic-bezier(.2,.65,.25,1)}
.rlt-app .rlt-ball{position:absolute;left:50%;top:4%;width:4.6%;aspect-ratio:1/1;margin-left:-2.3%;border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff,#cbd5e1 75%);box-shadow:0 2px 5px rgba(0,0,0,.4)}
.rlt-app .rlt-pointer{position:absolute;top:-6px;left:50%;transform:translateX(-50%);z-index:3}
.rlt-app .rlt-banner{width:100%;max-width:300px;text-align:center;background:var(--rlt-soft);border:1px solid var(--rlt-line);border-radius:10px;padding:12px;box-sizing:border-box}
.rlt-app .rlt-bn{font-size:20px;font-weight:800;letter-spacing:.03em}
.rlt-app .rlt-bn.red{color:#dc2626}.rlt-app .rlt-bn.black{color:var(--rlt-ink)}.rlt-app .rlt-bn.green{color:#059669}
.rlt-app .rlt-bpay{font-size:12.5px;color:var(--rlt-mut);margin-top:4px;line-height:1.4}
.rlt-app .rlt-right{display:flex;flex-direction:column;gap:12px;flex:1 1 300px;width:100%;max-width:480px;min-width:0}
.rlt-app .rlt-chips{display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-width:0}
.rlt-app .rlt-chiplabel{font-size:11px;font-weight:800;letter-spacing:.09em;color:var(--rlt-mut);text-transform:uppercase}
.rlt-app .rlt-chip{width:44px;height:44px;border-radius:50%;background:var(--rlt-surface);border:3px dashed #d1d5db;color:var(--rlt-ink);font-weight:800;font-size:13px;cursor:pointer;padding:0}
.rlt-app .rlt-chip.sel{outline:3px solid #f59e0b;outline-offset:2px}
.rlt-app .rlt-chip:disabled{opacity:.35;cursor:default}
.rlt-app .rlt-chip.c5{border-color:#f87171}.rlt-app .rlt-chip.c10{border-color:#60a5fa}
.rlt-app .rlt-chip.c25{border-color:#34d399}.rlt-app .rlt-chip.c50{border-color:#fbbf24}.rlt-app .rlt-chip.c100{border-color:#a78bfa}
.rlt-app .rlt-outside{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:4px}
.rlt-app .rlt-out{position:relative;background:var(--rlt-surface);border:1px solid var(--rlt-line);border-radius:8px;color:var(--rlt-ink);font-weight:700;font-size:12px;padding:10px 2px;min-height:44px;cursor:pointer}
.rlt-app .rlt-out.red{background:#dc2626;color:#fff;border-color:#dc2626}
.rlt-app .rlt-out.black{background:#1f2937;color:#fff;border-color:#1f2937}
.rlt-app .rlt-grid{display:grid;grid-template-columns:repeat(13,minmax(28px,1fr));gap:4px;overflow-x:auto;overscroll-behavior-inline:contain;padding:8px 4px 4px;min-width:0}
.rlt-app .rlt-num{position:relative;background:#1f2937;border:1px solid transparent;border-radius:6px;color:#fff;font-weight:700;font-size:12.5px;min-height:40px;cursor:pointer;padding:0}
.rlt-app .rlt-num.red{background:#dc2626}
.rlt-app .rlt-num.zero{background:#059669;grid-column:1;grid-row:1/span 3}
.rlt-app .rlt-num.cur{outline:2px solid #3b82f6;outline-offset:1px}
.rlt-app .rlt-out:not(:disabled):hover,.rlt-app .rlt-num:not(:disabled):hover{filter:brightness(1.12)}
.rlt-app .rlt-amt{position:absolute;top:-7px;right:-4px;background:#f59e0b;color:#fff;font-size:10px;font-weight:800;font-style:normal;border-radius:999px;padding:1px 5px;z-index:1}
.rlt-app .rlt-peek{font-size:12.5px;color:var(--rlt-mut)}
.rlt-app .rlt-win{color:#059669}.rlt-app .rlt-lose{color:#dc2626}
.rlt-app button:focus-visible{outline:2px solid #f59e0b;outline-offset:2px}
@media (max-width:720px){
.rlt-app .rlt-stage{padding:10px}
.rlt-app .rlt-layout{gap:12px}
.rlt-app .rlt-players{gap:8px}
.rlt-app .rlt-left,.rlt-app .rlt-right{max-width:100%}
.rlt-app .rlt-outside{grid-template-columns:repeat(3,minmax(0,1fr))}
}
@media (pointer:coarse){.rlt-app .rlt-num{min-height:44px}.rlt-app .rlt-out{min-height:48px}}
@media (prefers-reduced-motion:reduce){.rlt-app .rlt-delta span{animation:none}.rlt-app .rlt-wheel,.rlt-app .rlt-orbit{transition-duration:.01ms!important}.rlt-app .rlt-pcard{transition:none}}
.rlt-app.game-fill > .rlt-stage{flex:1 1 auto;min-height:0;aspect-ratio:auto}
@media (max-width:640px){
.rlt-app.game-fill > .rlt-stage:not(:has(.gui-ov:not([hidden]))){flex:0 0 auto}
.rlt-app.game-fill > .rlt-stage:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px)}
.rlt-app .gui-board-top .gui-chip.rlt-wide{display:none}
}
`;

export const META = {
    id: "roulette", // harus sama dengan nama file (tanpa .js)
    name: "Roulette",
    category: "casino",
    catLabel: "Casino",
    desc: "Duel roulette melawan bot/pemain. Campaign 100 level target bankroll terkurasi, lalu endless dari level 101+.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="24" cy="26" r="17"/><circle cx="24" cy="26" r="5.5"/><path d="M24 9v6"/><path d="M24 37v6"/><path d="M7 26h6"/><path d="M35 26h6"/><path d="M12 14l4.2 4.2"/><path d="M36 14l-4.2 4.2"/><path d="M12 38l4.2-4.2"/><path d="M36 38l-4.2-4.2"/><circle cx="33" cy="11" r="2.6" fill="currentColor" stroke="none"/></svg>',
    bg: ["#fde68a", "#f59e0b"],
    bestKey: "rouletteBestBank",
};

/* ---------------- aturan murni (diekspos untuk test) ---------------- */
const WHEEL_ORDER = [
    0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10,
    5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
];
const REDS = [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36];
const SPIN_MS = 4300;
const OUTSIDE = [
    { id: "red", label: "Merah", cls: "red" },
    { id: "black", label: "Hitam", cls: "black" },
    { id: "even", label: "Genap" },
    { id: "odd", label: "Ganjil" },
    { id: "low", label: "1–18" },
    { id: "high", label: "19–36" },
];

function pocketColor(n) {
    if (n === 0) return "green";
    return REDS.indexOf(n) >= 0 ? "red" : "black";
}

/* Pengembalian untuk taruhan betValue pada betType saat bola jatuh di n.
   Taruhan luar 1:1 (stake x2 kembali), angka tunggal mengembalikan 35x stake
   (dipertahankan sesuai rule kode asli). */
function payout(betType, betValue, n, betNum) {
    if (typeof n !== "number" || n < 0 || n > 36) return 0;
    const c = pocketColor(n);
    if (betType === "red") return c === "red" ? betValue * 2 : 0;
    if (betType === "black") return c === "black" ? betValue * 2 : 0;
    if (betType === "even") return n > 0 && n % 2 === 0 ? betValue * 2 : 0;
    if (betType === "odd") return n % 2 === 1 ? betValue * 2 : 0;
    if (betType === "low") return n >= 1 && n <= 18 ? betValue * 2 : 0;
    if (betType === "high") return n >= 19 && n <= 36 ? betValue * 2 : 0;
    if (betType === "number") {
        const picked = typeof betNum === "number" ? betNum : n;
        return n === picked ? betValue * 35 : 0;
    }
    return 0;
}

/* RNG ber-seed untuk level generator (deterministik per seed). */
function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
        a |= 0; a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/* Level acak yang DIJAMIN bisa diselesaikan:
   - target maksimal 3x modal,
   - budget putaran >= kebutuhan minimum strategi even-money (log2) + cadangan,
   - min bet <= 10% modal. */
function generateLevel(rng, seed) {
    for (let i = 0; i < 50; i++) {
        const start = [150, 200, 250, 300][Math.floor(rng() * 4)];
        const mult = [2, 2.5, 3][Math.floor(rng() * 3)];
        const target = Math.round((start * mult) / 25) * 25;
        const chips = [[5, 10, 25], [5, 10, 25, 50], [5, 10, 25, 50, 100]][Math.floor(rng() * 3)];
        const minBet = chips[0];
        let limit = 8 + Math.floor(rng() * 9); // 8..16 putaran per pemain
        const need = Math.ceil(Math.log2(target / start)) + 4;
        if (limit < need) limit = need;
        if (minBet <= start / 10 && target <= start * 3 && limit >= need) {
            return { seed, start, target, minBet, chips, limit };
        }
    }
    return { seed, start: 200, target: 500, minBet: 5, chips: [5, 10, 25, 50], limit: 12 };
}

function validSpot(spot) {
    if (typeof spot !== "string") return false;
    if (OUTSIDE.some((o) => o.id === spot)) return true;
    if (!/^n\d{1,2}$/.test(spot)) return false;
    const n = +spot.slice(1);
    return n >= 0 && n <= 36;
}

/* Pocket yang paling menguntungkan untuk kumpulan taruhan (untuk cheat rig). */
function bestPocket(betsObj) {
    let score = -1, picks = [];
    for (let n = 0; n <= 36; n++) {
        let s = 0;
        for (const k in betsObj) {
            const b = betsObj[k];
            s += payout(b.type, b.amount, n, b.num);
        }
        if (s > score) { score = s; picks = [n]; }
        else if (s === score) picks.push(n);
    }
    return picks[Math.floor(Math.random() * picks.length)];
}

const randPocket = () => WHEEL_ORDER[Math.floor(Math.random() * WHEEL_ORDER.length)];
const randSeed = () => (Math.random() * 0x7fffffff) | 0;

/* ---------------- campaign: 100 level predefined + endless 101+ ---------------- */
const LEVEL_COUNT = 100;
const SAVE_KEY = "rouletteCampaign_v1";
const LEGACY_KEYS = ["rouletteBestBank"];

const LEVELS = [
  { id: 1, start: 200, target: 300, limit: 14, minBet: 5, chips: [5, 10, 25], seed: 1001 },
  { id: 2, start: 200, target: 325, limit: 14, minBet: 5, chips: [5, 10, 25], seed: 1002 },
  { id: 3, start: 250, target: 375, limit: 14, minBet: 5, chips: [5, 10, 25], seed: 1003 },
  { id: 4, start: 200, target: 350, limit: 13, minBet: 5, chips: [5, 10, 25], seed: 1004 },
  { id: 5, start: 300, target: 450, limit: 14, minBet: 5, chips: [5, 10, 25], seed: 1005 },
  { id: 6, start: 150, target: 250, limit: 12, minBet: 5, chips: [5, 10, 25], seed: 1006 },
  { id: 7, start: 200, target: 400, limit: 14, minBet: 5, chips: [5, 10, 25], seed: 1007 },
  { id: 8, start: 250, target: 400, limit: 13, minBet: 5, chips: [5, 10, 25], seed: 1008 },
  { id: 9, start: 300, target: 500, limit: 14, minBet: 5, chips: [5, 10, 25], seed: 1009 },
  { id: 10, start: 200, target: 400, limit: 12, minBet: 5, chips: [5, 10, 25, 50], seed: 1010 },
  { id: 11, start: 200, target: 400, limit: 12, minBet: 5, chips: [5, 10, 25, 50], seed: 1011 },
  { id: 12, start: 250, target: 500, limit: 13, minBet: 5, chips: [5, 10, 25, 50], seed: 1012 },
  { id: 13, start: 150, target: 300, limit: 12, minBet: 5, chips: [5, 10, 25], seed: 1013 },
  { id: 14, start: 300, target: 600, limit: 14, minBet: 10, chips: [5, 10, 25, 50], seed: 1014 },
  { id: 15, start: 200, target: 450, limit: 13, minBet: 5, chips: [5, 10, 25, 50], seed: 1015 },
  { id: 16, start: 250, target: 500, limit: 12, minBet: 5, chips: [5, 10, 25, 50], seed: 1016 },
  { id: 17, start: 300, target: 600, limit: 12, minBet: 10, chips: [10, 25, 50], seed: 1017 },
  { id: 18, start: 200, target: 400, limit: 11, minBet: 5, chips: [5, 10, 25, 50], seed: 1018 },
  { id: 19, start: 150, target: 300, limit: 11, minBet: 5, chips: [5, 10, 25], seed: 1019 },
  { id: 20, start: 250, target: 500, limit: 11, minBet: 5, chips: [5, 10, 25, 50], seed: 1020 },
  { id: 21, start: 200, target: 450, limit: 12, minBet: 5, chips: [5, 10, 25, 50], seed: 1021 },
  { id: 22, start: 200, target: 500, limit: 13, minBet: 5, chips: [5, 10, 25, 50], seed: 1022 },
  { id: 23, start: 250, target: 550, limit: 12, minBet: 5, chips: [5, 10, 25, 50], seed: 1023 },
  { id: 24, start: 300, target: 700, limit: 13, minBet: 10, chips: [10, 25, 50], seed: 1024 },
  { id: 25, start: 150, target: 350, limit: 12, minBet: 5, chips: [5, 10, 25], seed: 1025 },
  { id: 26, start: 200, target: 500, limit: 12, minBet: 5, chips: [5, 10, 25, 50], seed: 1026 },
  { id: 27, start: 250, target: 625, limit: 13, minBet: 5, chips: [5, 10, 25, 50], seed: 1027 },
  { id: 28, start: 300, target: 750, limit: 14, minBet: 10, chips: [10, 25, 50], seed: 1028 },
  { id: 29, start: 200, target: 450, limit: 11, minBet: 5, chips: [5, 10, 25, 50], seed: 1029 },
  { id: 30, start: 150, target: 375, limit: 12, minBet: 5, chips: [5, 10, 25], seed: 1030 },
  { id: 31, start: 250, target: 500, limit: 10, minBet: 5, chips: [5, 10, 25, 50], seed: 1031 },
  { id: 32, start: 200, target: 500, limit: 11, minBet: 5, chips: [5, 10, 25, 50], seed: 1032 },
  { id: 33, start: 300, target: 650, limit: 12, minBet: 10, chips: [10, 25, 50], seed: 1033 },
  { id: 34, start: 200, target: 450, limit: 10, minBet: 5, chips: [5, 10, 25, 50], seed: 1034 },
  { id: 35, start: 250, target: 600, limit: 12, minBet: 5, chips: [5, 10, 25, 50], seed: 1035 },
  { id: 36, start: 200, target: 500, limit: 10, minBet: 5, chips: [5, 10, 25, 50], seed: 1036 },
  { id: 37, start: 150, target: 375, limit: 11, minBet: 5, chips: [5, 10, 25], seed: 1037 },
  { id: 38, start: 300, target: 750, limit: 12, minBet: 10, chips: [10, 25, 50], seed: 1038 },
  { id: 39, start: 250, target: 625, limit: 11, minBet: 5, chips: [5, 10, 25, 50], seed: 1039 },
  { id: 40, start: 200, target: 500, limit: 9, minBet: 5, chips: [5, 10, 25, 50], seed: 1040 },
  { id: 41, start: 200, target: 500, limit: 10, minBet: 10, chips: [10, 25, 50], seed: 1041 },
  { id: 42, start: 250, target: 625, limit: 10, minBet: 5, chips: [5, 10, 25, 50], seed: 1042 },
  { id: 43, start: 300, target: 750, limit: 11, minBet: 10, chips: [10, 25, 50], seed: 1043 },
  { id: 44, start: 150, target: 375, limit: 10, minBet: 5, chips: [5, 10, 25], seed: 1044 },
  { id: 45, start: 200, target: 500, limit: 9, minBet: 5, chips: [5, 10, 25, 50], seed: 1045 },
  { id: 46, start: 250, target: 625, limit: 10, minBet: 10, chips: [10, 25, 50], seed: 1046 },
  { id: 47, start: 300, target: 750, limit: 10, minBet: 10, chips: [10, 25, 50, 100], seed: 1047 },
  { id: 48, start: 200, target: 500, limit: 9, minBet: 10, chips: [10, 25, 50], seed: 1048 },
  { id: 49, start: 150, target: 375, limit: 9, minBet: 5, chips: [5, 10, 25], seed: 1049 },
  { id: 50, start: 250, target: 625, limit: 9, minBet: 5, chips: [5, 10, 25, 50], seed: 1050 },
  { id: 51, start: 200, target: 550, limit: 10, minBet: 5, chips: [5, 10, 25, 50], seed: 1051 },
  { id: 52, start: 300, target: 750, limit: 9, minBet: 10, chips: [10, 25, 50, 100], seed: 1052 },
  { id: 53, start: 250, target: 650, limit: 10, minBet: 10, chips: [10, 25, 50], seed: 1053 },
  { id: 54, start: 200, target: 500, limit: 8, minBet: 5, chips: [5, 10, 25, 50], seed: 1054 },
  { id: 55, start: 150, target: 400, limit: 10, minBet: 5, chips: [5, 10, 25], seed: 1055 },
  { id: 56, start: 200, target: 550, limit: 9, minBet: 5, chips: [5, 10, 25, 50], seed: 1056 },
  { id: 57, start: 250, target: 700, limit: 10, minBet: 10, chips: [10, 25, 50], seed: 1057 },
  { id: 58, start: 300, target: 800, limit: 10, minBet: 10, chips: [10, 25, 50, 100], seed: 1058 },
  { id: 59, start: 200, target: 600, limit: 11, minBet: 5, chips: [5, 10, 25, 50], seed: 1059 },
  { id: 60, start: 150, target: 450, limit: 11, minBet: 5, chips: [5, 10, 25], seed: 1060 },
  { id: 61, start: 250, target: 625, limit: 8, minBet: 10, chips: [10, 25, 50], seed: 1061 },
  { id: 62, start: 200, target: 500, limit: 8, minBet: 10, chips: [10, 25, 50], seed: 1062 },
  { id: 63, start: 300, target: 750, limit: 9, minBet: 10, chips: [10, 25, 50, 100], seed: 1063 },
  { id: 64, start: 200, target: 550, limit: 9, minBet: 10, chips: [10, 25, 50], seed: 1064 },
  { id: 65, start: 250, target: 750, limit: 11, minBet: 5, chips: [5, 10, 25, 50], seed: 1065 },
  { id: 66, start: 200, target: 600, limit: 10, minBet: 5, chips: [5, 10, 25, 50], seed: 1066 },
  { id: 67, start: 150, target: 450, limit: 10, minBet: 5, chips: [5, 10, 25], seed: 1067 },
  { id: 68, start: 300, target: 900, limit: 12, minBet: 10, chips: [10, 25, 50, 100], seed: 1068 },
  { id: 69, start: 250, target: 750, limit: 10, minBet: 10, chips: [10, 25, 50], seed: 1069 },
  { id: 70, start: 200, target: 600, limit: 9, minBet: 5, chips: [5, 10, 25, 50], seed: 1070 },
  { id: 71, start: 200, target: 600, limit: 9, minBet: 10, chips: [10, 25, 50], seed: 1071 },
  { id: 72, start: 150, target: 450, limit: 9, minBet: 5, chips: [5, 10, 25], seed: 1072 },
  { id: 73, start: 300, target: 900, limit: 11, minBet: 10, chips: [10, 25, 50, 100], seed: 1073 },
  { id: 74, start: 250, target: 750, limit: 9, minBet: 10, chips: [10, 25, 50], seed: 1074 },
  { id: 75, start: 200, target: 600, limit: 8, minBet: 5, chips: [5, 10, 25, 50], seed: 1075 },
  { id: 76, start: 150, target: 450, limit: 8, minBet: 5, chips: [5, 10, 25], seed: 1076 },
  { id: 77, start: 250, target: 700, limit: 9, minBet: 10, chips: [10, 25, 50, 100], seed: 1077 },
  { id: 78, start: 300, target: 850, limit: 10, minBet: 10, chips: [10, 25, 50, 100], seed: 1078 },
  { id: 79, start: 200, target: 550, limit: 8, minBet: 10, chips: [10, 25, 50], seed: 1079 },
  { id: 80, start: 200, target: 600, limit: 8, minBet: 10, chips: [10, 25, 50], seed: 1080 },
  { id: 81, start: 250, target: 750, limit: 8, minBet: 10, chips: [10, 25, 50], seed: 1081 },
  { id: 82, start: 300, target: 900, limit: 10, minBet: 10, chips: [10, 25, 50, 100], seed: 1082 },
  { id: 83, start: 150, target: 450, limit: 8, minBet: 5, chips: [5, 10, 25, 50], seed: 1083 },
  { id: 84, start: 200, target: 600, limit: 8, minBet: 10, chips: [10, 25, 50, 100], seed: 1084 },
  { id: 85, start: 250, target: 750, limit: 8, minBet: 10, chips: [10, 25, 50, 100], seed: 1085 },
  { id: 86, start: 300, target: 900, limit: 9, minBet: 25, chips: [10, 25, 50, 100], seed: 1086 },
  { id: 87, start: 200, target: 600, limit: 7, minBet: 10, chips: [10, 25, 50], seed: 1087 },
  { id: 88, start: 150, target: 450, limit: 7, minBet: 5, chips: [5, 10, 25, 50], seed: 1088 },
  { id: 89, start: 250, target: 750, limit: 7, minBet: 10, chips: [10, 25, 50], seed: 1089 },
  { id: 90, start: 300, target: 900, limit: 8, minBet: 25, chips: [10, 25, 50, 100], seed: 1090 },
  { id: 91, start: 200, target: 600, limit: 7, minBet: 10, chips: [10, 25, 50, 100], seed: 1091 },
  { id: 92, start: 150, target: 450, limit: 7, minBet: 10, chips: [10, 25, 50], seed: 1092 },
  { id: 93, start: 250, target: 750, limit: 7, minBet: 10, chips: [10, 25, 50, 100], seed: 1093 },
  { id: 94, start: 300, target: 900, limit: 7, minBet: 25, chips: [10, 25, 50, 100], seed: 1094 },
  { id: 95, start: 200, target: 600, limit: 7, minBet: 10, chips: [10, 25, 50], seed: 1095 },
  { id: 96, start: 250, target: 750, limit: 7, minBet: 25, chips: [25, 50, 100], seed: 1096 },
  { id: 97, start: 300, target: 900, limit: 7, minBet: 25, chips: [10, 25, 50, 100], seed: 1097 },
  { id: 98, start: 150, target: 450, limit: 7, minBet: 10, chips: [10, 25, 50], seed: 1098 },
  { id: 99, start: 200, target: 600, limit: 7, minBet: 10, chips: [10, 25, 50, 100], seed: 1099 },
  { id: 100, start: 250, target: 750, limit: 7, minBet: 25, chips: [25, 50, 100], seed: 1100 },
];

function loadProgress() {
  try {
    // reset legacy random/best-bank progress so old state does not leak
    for (const k of LEGACY_KEYS) { try { localStorage.removeItem(k); } catch (_) {} }
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return { unlocked: 1 };
    const p = JSON.parse(raw);
    const unlocked = Math.max(1, Math.min(1000000, Math.floor(+p.unlocked || 1)));
    return { unlocked };
  } catch (_) { return { unlocked: 1 }; }
}
function saveProgress(unlocked) {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify({ unlocked: Math.max(1, Math.floor(unlocked)) })); } catch (_) {}
}

function getLevelDef(levelNum) {
  const n = Math.max(1, Math.floor(+levelNum || 1));
  if (n <= LEVEL_COUNT) {
    const L = LEVELS[n - 1];
    return { num: n, seed: L.seed, start: L.start, target: L.target, minBet: L.minBet, chips: L.chips.slice(), limit: L.limit, endless: false };
  }
  // 101+ endless: deterministic fair scenario per level number (generator guarantees solvability)
  const seed = ((Math.imul(n, 2654435761) >>> 0) ^ ((n * 97) >>> 0)) >>> 0;
  const g = generateLevel(mulberry32(seed), seed);
  return { num: n, seed: g.seed, start: g.start, target: g.target, minBet: g.minBet, chips: g.chips.slice(), limit: g.limit, endless: true };
}

export const _test = { WHEEL_ORDER, REDS, pocketColor, payout, generateLevel, mulberry32, SPIN_MS, LEVELS, LEVEL_COUNT, getLevelDef };

/* State awal: posisi pemain (seats) dan giliran pertama diundi acak. */
function freshState(levelNum) {
    const level = getLevelDef(levelNum);
    const rng = mulberry32((level.seed ^ 0x5bf03635) >>> 0);
    const seats = rng() < 0.5 ? [0, 1] : [1, 0]; // seats[actorIndex] = nomor kursi
    const first = rng() < 0.5 ? 0 : 1;           // undian siapa jalan duluan
    return {
        session: level.seed + "-" + level.num + "-" + Date.now(),
        level, seats, first,
        turn: first,
        phase: "bet", // bet | spinning | over
        banks: [level.start, level.start],
        spins: [0, 0],
        bets: [{}, {}],   // per kursi: spot -> {type, num, amount}
        hist: [[], []],   // riwayat penempatan chip per kursi (untuk undo)
        spinSeq: 0, spin: null, last: null,
        results: [],
        winner: null, reason: "",
        rig: null, nextN: randPocket(),
        cheated: false,
    };
}

export function mount(root, context = {}) {
    ensureGameStyle(META.id, GAME_CSS);
    const { mode = "ai", room = null, playerName = "Player", onExit = () => { } } = context;
    const online = mode === "room" && Boolean(room);
    const playerIndex = online && !room.isHost ? 1 : 0;
    const canCheat = !online || room.isHost; // cheat hanya lokal / host
    let roomData = room?.room || null;
    let state = null;
    let progress = loadProgress();
    let campaignLevel = Math.max(1, progress.unlocked || 1);

    /* ---------------- state lokal (non-sync) ---------------- */
    let chip = 5;
    let cursor = { row: 1, col: 6 };
    let wheelRot = 0, ballRot = 0, lastSpinId = 0, lastSession = "";
    let prevBanks = null, shownBanks = [0, 0];
    const bankRaf = [0, 0];
    /* Pausable timers + UI-local flags. */
    const timers = new Set();
    let settleRec = null, botRec = null;
    let timersPaused = false, pauseStart = 0, clockShift = 0;
    const clockNow = () => Date.now() - clockShift;
    let bankTweens = [null, null], spinFrozen = false;
    let lastChipsKey = "", savedSession = "", peekOn = false;
    let helpOpen = false, cheatsOpen = false, paused = false;
    const offs = [];

    /* First-run internal guide (global how-to is disabled for this game). */
    let seenHelp = true;
    try { seenHelp = localStorage.getItem("rouletteHelpSeen") === "1"; } catch (_) { seenHelp = true; }
    if (!seenHelp) {
        helpOpen = true;
        try { localStorage.setItem("rouletteHelpSeen", "1"); } catch (_) { /* storage blocked */ }
    }

    /* ---------------- shell: shared HUD, board and overlays ---------------- */
    const ui = createGameShell(root, {
      prefix: "rlt-app",
      dataKey: "rlt",
      category: context.category || META.category,
      boardClass: "rlt-stage",
      hud: {
        keys: { score: "bank" },
        hiddenChips: ["best", "turn"],
        values: { bank: "0", bet: "0" },
      },
      info: [
        { raw: '<span class="gui-chip"><i class="rlt-statusdot" data-dot></i><span data-status>Ready</span></span>' },
        { raw: '<span class="gui-chip rlt-wide" data-hud="levelinfo">Level —</span>' },
        { raw: '<span class="gui-chip">LV <b data-hud="level">—</b></span>' },
        { raw: '<span class="gui-chip">TGT <b data-hud="target">0</b></span>' },
        { raw: '<span class="gui-chip">PUT <b data-hud="spins">0/0</b></span>' },
        { raw: '<span class="gui-chip rlt-cheatbadge" data-cheatbadge hidden>CHEATS</span>' },
      ],
      controls: [
        { label: "Putar", variant: "gui-primary", attrs: ' data-act="spin" disabled' },
        { label: "Undo", attrs: ' data-act="undo" disabled' },
        { label: "Bersihkan", attrs: ' data-act="clear" disabled' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          const players = mk("div", { class: "rlt-players" }, board);
          for (const i of [0, 1]) {
            const card = mk("div", { class: "rlt-pcard s" + i, "data-pc": String(i) }, players);
            const head = mk("div", { class: "rlt-pname" }, card);
            mk("i", { class: "rlt-dot" }, head);
            mk("b", { "data-pname": "" }, head);
            mk("em", { class: "rlt-ptag", "data-ptag": "" }, head);
            mk("div", { class: "rlt-pbank" }, card).appendChild(mk("span", { "data-bank": "" }));
            const sub = mk("div", { class: "rlt-psub" }, card);
            sub.appendChild(document.createTextNode("Putaran "));
            sub.appendChild(mk("span", { "data-spins": "" }));
            sub.appendChild(document.createTextNode(" · Di meja "));
            sub.appendChild(mk("span", { "data-table": "" }));
            mk("span", { class: "rlt-delta", "data-delta": "" }, card);
          }
          const meta = mk("div", { class: "rlt-meta" }, board);
          mk("span", { "data-flip": "" }, meta);
          mk("span", { class: "rlt-results", "data-results": "" }, meta);
          const layout = mk("div", { class: "rlt-layout" }, board);
          const left = mk("div", { class: "rlt-left" }, layout);
          const wrap = mk("div", { class: "rlt-wheel-wrap" }, left);
          mk("svg", { class: "rlt-wheel", viewBox: "-200 -200 400 400", "data-el": "wheel", "aria-label": "Roda roulette" }, wrap);
          mk("div", { class: "rlt-orbit", "data-el": "orbit" }, wrap).appendChild(mk("div", { class: "rlt-ball" }));
          const pointer = mk("div", { class: "rlt-pointer" }, wrap);
          pointer.insertAdjacentHTML("beforeend", '<svg viewBox="0 0 30 34" width="24" height="28" aria-hidden="true"><path d="M3 3h24L15 31z" fill="#f59e0b" stroke="#92400e" stroke-width="2.5" stroke-linejoin="round"/></svg>');
          const banner = mk("div", { class: "rlt-banner" }, left);
          mk("div", { class: "rlt-bn", "data-el": "bNum", text: "Pasang taruhan" }, banner);
          mk("div", { class: "rlt-bpay", "data-el": "bPay", text: "Pilih chip, klik meja, lalu putar" }, banner);
          const right = mk("div", { class: "rlt-right" }, layout);
          const chips = mk("div", { class: "rlt-chips", "data-el": "chips" }, right);
          mk("span", { class: "rlt-chiplabel", text: "Chip" }, chips);
          mk("div", { class: "rlt-outside", "data-el": "outside" }, right);
          mk("div", { class: "rlt-grid", "data-el": "grid" }, right);
        },
      },
      overlays: {
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Tujuan", paragraphs: [
              "Campaign berisi <b>100 level predefined</b> dengan skenario modal/target/batas putaran/chip terkurasi. Capai <b>target</b> sebelum putaranmu habis. Lawan bangkrut (bankroll &lt; min bet) = kamu menang. Jika kedua pemain kehabisan putaran, bankroll tertinggi menang. Setelah level 100, mode <b>Endless</b> (101+) memakai generator skenario fair.",
            ] },
            { title: "Taruhan & bayaran", items: [
              "Merah / Hitam / Genap / Ganjil / 1–18 / 19–36 → 1:1 (stake ×2 kembali).",
              "Angka tunggal (0–36) → mengembalikan 35× stake.",
              "Angka 0 mengalahkan semua taruhan luar.",
            ] },
            { title: "Giliran", paragraphs: [
              "Undian koin menentukan siapa jalan duluan, dan posisimu (P1/P2) juga diundi acak setiap game. Pemain bergantian memasang chip lalu memutar roda.",
            ] },
            { title: "Kontrol", items: [
              "Mouse: klik chip → klik meja. Klik kanan pada kotak = tarik chip terakhir. Scroll di baris chip = ganti chip.",
              '<span class="gui-kbd">1</span>–<span class="gui-kbd">5</span> pilih chip, <span class="gui-kbd">Q</span>/<span class="gui-kbd">W</span>/<span class="gui-kbd">E</span>/<span class="gui-kbd">O</span>/<span class="gui-kbd">L</span>/<span class="gui-kbd">I</span> taruhan luar, panah + <span class="gui-kbd">Enter</span> untuk angka, <span class="gui-kbd">Spasi</span> putar, <span class="gui-kbd">U</span> undo, <span class="gui-kbd">K</span> bersihkan, <span class="gui-kbd">H</span> bantuan, <span class="gui-kbd">C</span> cheat, <span class="gui-kbd">P</span> jeda, <span class="gui-kbd">R</span> ulang level, <span class="gui-kbd">Esc</span> tutup.',
              "Mobile: D-pad virtual + tombol Pasang muncul otomatis di layar sentuh / sempit.",
            ] },
            { title: "Level yang adil", paragraphs: [
              "Setiap level (termasuk endless 101+) dijamin fair/solvable: target <= 3x modal dan budget putaran >= kebutuhan minimum + cadangan.",
            ] },
          ],
          note: "Tekan H untuk membuka panduan ini lagi. Progress campaign disimpan otomatis.",
          primary: "Mengerti", primaryAction: "help-close",
        },
        cheat: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "cheat-close",
          paragraphs: ["Hanya untuk mode lokal / host. Memakai cheat menandai sesi ini sebagai cheated."],
          cardActions: [
            { key: "cheat", value: "cash", label: "+100 chip" },
            { key: "cheat", value: "near", label: "Bankroll ≈ target" },
            { key: "cheat", value: "rig", label: "Rig putaran berikutnya" },
            { key: "cheat", value: "peek", label: "Intip angka berikutnya" },
            { key: "cheat", value: "turn", label: "Paksa giliranmu" },
            { key: "cheat", value: "win", label: "Menang instan" },
          ],
          footHTML: '<div class="gui-foot"><span class="gui-note">C to close</span><div class="rlt-peek" data-el="peek"></div></div>',
        },
        over: {
          title: '<span data-el="ovTitle">Game over</span>',
          body: '<p><span data-el="ovSub"></span></p>',
          primary: "Coba Lagi", primaryAction: "restart",
        },
        pause: {
          title: "Paused",
          primary: "Resume", primaryAction: "resume",
        },
      },
      pad: {
        dpad: true,
        actions: [{ pad: "bet", label: "Pasang" }],
      },
    });

    /* alias legacy selectors onto kit-generated nodes */
    root.querySelectorAll("[data-ui-action]").forEach((b) => { b.dataset.act = b.dataset.uiAction; });
    /* ---------------- refs ---------------- */
    const $ = (s) => root.querySelector(s);
    /* label update via .gui-btn-label (no button.textContent, no CSS.escape) */
    const setHudButton = (action, { label, icon, active, disabled } = {}) => {
        const b = root.querySelector('[data-ui-action="' + action + '"]');
        if (!b) return;
        if (label !== undefined) {
            const span = b.querySelector(".gui-btn-label");
            if (span) span.textContent = label;
            b.setAttribute("aria-label", label);
        }
        if (icon) {
            const svg = b.querySelector("svg");
            if (svg) svg.outerHTML = iconSVG(icon, { size: 14 });
        }
        if (active !== undefined) b.classList.toggle("on", active);
        if (disabled !== undefined) b.disabled = disabled;
    };

    const $$ = (s) => Array.prototype.slice.call(root.querySelectorAll(s));
    const statusEl = $("[data-status]"), dotEl = $("[data-dot]");
    const hudLevel = $('[data-hud="level"]'), hudBank = $('[data-hud="bank"]');
    const hudTarget = $('[data-hud="target"]'), hudSpins = $('[data-hud="spins"]');
    const hudBet = $('[data-hud="bet"]'), hudLevelInfo = $('[data-hud="levelinfo"]');
    const cheatBadge = $("[data-cheatbadge]");
    const flipEl = $("[data-flip]"), resultsEl = $("[data-results]");
    const wheelSvg = $('[data-el="wheel"]'), orbit = $('[data-el="orbit"]');
    const bNum = $('[data-el="bNum"]'), bPay = $('[data-el="bPay"]');
    const chipsEl = $('[data-el="chips"]'), outsideEl = $('[data-el="outside"]'), gridEl = $('[data-el="grid"]');
    const cardEls = $$("[data-pc]"), nameEls = $$("[data-pname]"), tagEls = $$("[data-ptag]");
    const bankEls = $$("[data-bank]"), spinsEls = $$("[data-spins]"), tableEls = $$("[data-table]"), deltaEls = $$("[data-delta]");
    const spinBtn = $('[data-act="spin"]'), undoBtn = $('[data-act="undo"]'), clearBtn = $('[data-act="clear"]');
    const padBetBtn = $('[data-pad="bet"]'), cheatBtn = $("[data-cheats]"), pauseBtn = $("[data-pause]"), peekEl = $('[data-el="peek"]');
    const ovTitle = $('[data-el="ovTitle"]'), ovSub = $('[data-el="ovSub"]');
    const ovs = {
        help: $('[data-ov="help"]'), cheat: $('[data-ov="cheat"]'),
        over: $('[data-ov="over"]'), pause: $('[data-ov="pause"]'),
    };
    if (!canCheat) cheatBtn.hidden = true;
    if (online) pauseBtn.hidden = true;

    /* ---------------- roda (SVG) ---------------- */
    const STEP = 360 / WHEEL_ORDER.length;
    {
        const P = (r, deg) => {
            const a = (deg * Math.PI) / 180;
            return (r * Math.sin(a)).toFixed(2) + " " + (-r * Math.cos(a)).toFixed(2);
        };
        let s = '<circle r="197" fill="#e5e7eb"/>';
        for (let i = 0; i < WHEEL_ORDER.length; i++) {
            const col = pocketColor(WHEEL_ORDER[i]);
            const fill = col === "green" ? "#059669" : col === "red" ? "#dc2626" : "#1f2937";
            s += '<path d="M0 0 L' + P(186, i * STEP - STEP / 2) + " A186 186 0 0 1 " + P(186, i * STEP + STEP / 2) + ' Z" fill="' + fill + '" stroke="#ffffff" stroke-width="1"/>';
        }
        s += '<circle r="186" fill="none" stroke="#9ca3af" stroke-width="3"/>';
        for (let i = 0; i < WHEEL_ORDER.length; i++) {
            s += '<g transform="rotate(' + (i * STEP).toFixed(3) + ')"><text x="0" y="-152" font-size="16" font-weight="700" text-anchor="middle" font-family="inherit" fill="#fff">' + WHEEL_ORDER[i] + "</text></g>";
        }
        s += '<circle r="100" fill="#f9fafb" stroke="#d1d5db" stroke-width="2"/>';
        for (let k = 0; k < 4; k++) {
            s += '<path d="M-6 -97h12l-3 50h-6z" fill="#e5e7eb" stroke="#9ca3af" stroke-width="1" transform="rotate(' + k * 90 + ')"/>';
        }
        s += '<circle r="40" fill="#fff" stroke="#f59e0b" stroke-width="3"/><circle r="15" fill="#f59e0b"/>';
        wheelSvg.innerHTML = s;
    }

    /* ---------------- meja taruhan ---------------- */
    {
        let oh = "";
        OUTSIDE.forEach((o) => {
            oh += '<button type="button" class="rlt-out ' + (o.cls || "") + '" data-spot="' + o.id + '">' + o.label + '<i class="rlt-amt" hidden></i></button>';
        });
        outsideEl.innerHTML = oh;
        let gh = '<button type="button" class="rlt-num zero" data-spot="n0">0<i class="rlt-amt" hidden></i></button>';
        for (let row = 0; row < 3; row++) {
            for (let col = 1; col <= 12; col++) {
                const n = col * 3 - row;
                gh += '<button type="button" class="rlt-num ' + pocketColor(n) + '" data-spot="n' + n + '">' + n + '<i class="rlt-amt" hidden></i></button>';
            }
        }
        gridEl.innerHTML = gh;
    }
    const spotBtns = {};
    $$("[data-spot]").forEach((b) => { spotBtns[b.dataset.spot] = { btn: b, amt: b.querySelector(".rlt-amt") }; });
    let chipBtns = [];

    /* ---------------- util ---------------- */
    const mySeat = () => state.seats[playerIndex];
    const seatName = (s) => (s === mySeat() ? "Kamu" : online ? "Lawan" : "Bot");
    const tableTotal = (s) => Object.values(state.bets[s]).reduce((t, b) => t + b.amount, 0);
    const cursorSpot = () => (cursor.col === 0 ? "n0" : "n" + (cursor.col * 3 - cursor.row));
    const canPlaySeat = (s) => state.banks[s] >= state.level.minBet && state.spins[s] < state.level.limit;

    /* Semua timer melewati jam yang bisa dijeda. Saat resume, anchor
       Date.now() digeser sebesar durasi jeda sehingga sisa waktu utuh. */
    function armTimer(rec, ms) {
        rec.due = clockNow() + ms;
        rec.id = setTimeout(() => {
            timers.delete(rec); rec.id = 0;
            if (rec.kind === "settle" && settleRec === rec) settleRec = null;
            if (rec.kind === "bot" && botRec === rec) botRec = null;
            rec.fn();
        }, ms);
    }
    function later(ms, fn, kind) {
        const rec = { fn, kind, id: 0, due: 0, left: Math.max(0, ms) };
        timers.add(rec);
        if (!timersPaused) armTimer(rec, rec.left);
        return rec;
    }
    function cancelTimer(rec) {
        if (!rec) return;
        if (rec.id) clearTimeout(rec.id);
        timers.delete(rec);
        rec.id = 0;
    }
    function clearTimers() {
        timers.forEach((rec) => { if (rec.id) clearTimeout(rec.id); });
        timers.clear();
        settleRec = null; botRec = null;
    }
    function pauseTimers() {
        if (timersPaused) return;
        timersPaused = true;
        pauseStart = Date.now();
        timers.forEach((rec) => {
            if (rec.id) { clearTimeout(rec.id); rec.id = 0; rec.left = Math.max(0, rec.due - clockNow()); }
        });
    }
    function resumeTimers() {
        if (!timersPaused) return;
        clockShift += Date.now() - pauseStart;
        timersPaused = false;
        timers.forEach((rec) => armTimer(rec, rec.left));
    }

    /* ---------------- animasi uang ---------------- */
    function spawnDelta(seat, d) {
        const span = document.createElement("span");
        span.className = d > 0 ? "pos" : "neg";
        span.textContent = d > 0 ? "+" + d : "−" + -d;
        deltaEls[seat].appendChild(span);
        span.addEventListener("animationend", () => span.remove(), { once: true });
    }
    function bankFrame(seat, t) {
        const rec = bankTweens[seat];
        if (!rec) return;
        const k = Math.min(1, (t - rec.t0) / rec.dur), e = 1 - Math.pow(1 - k, 3);
        shownBanks[seat] = Math.round(rec.from + (rec.to - rec.from) * e);
        bankEls[seat].textContent = String(shownBanks[seat]);
        if (k < 1) bankRaf[seat] = requestAnimationFrame((tt) => bankFrame(seat, tt));
        else { bankTweens[seat] = null; bankRaf[seat] = 0; }
    }
    function tweenBank(seat, from, to) {
        cancelAnimationFrame(bankRaf[seat]);
        bankTweens[seat] = { from, to, t0: performance.now(), dur: 650, left: 650 };
        bankRaf[seat] = requestAnimationFrame((t) => bankFrame(seat, t));
    }
    function pauseTweens() {
        const p = performance.now();
        bankTweens.forEach((rec, seat) => {
            if (!rec) return;
            cancelAnimationFrame(bankRaf[seat]); bankRaf[seat] = 0;
            rec.left = Math.max(0, rec.dur - (p - rec.t0));
        });
    }
    function resumeTweens() {
        const p = performance.now();
        bankTweens.forEach((rec, seat) => {
            if (!rec) return;
            rec.t0 = p - (rec.dur - (rec.left == null ? rec.dur : rec.left));
            bankRaf[seat] = requestAnimationFrame((t) => bankFrame(seat, t));
        });
    }

    /* ---------------- animasi roda ---------------- */
    function snapWheel() {
        wheelSvg.style.transition = "none"; orbit.style.transition = "none";
        wheelSvg.style.transform = "rotate(" + wheelRot + "deg)";
        orbit.style.transform = "rotate(" + ballRot + "deg)";
        wheelSvg.getBoundingClientRect(); orbit.getBoundingClientRect();
        wheelSvg.style.transition = ""; orbit.style.transition = "";
    }
    function animateSpin(idx) {
        const target = (360 - idx * STEP) % 360;
        const cur = ((wheelRot % 360) + 360) % 360;
        let delta = target - cur;
        if (delta <= 0) delta += 360;
        wheelRot += delta + 360 * 4;
        wheelSvg.style.transform = "rotate(" + wheelRot + "deg)";
        const curB = ((ballRot % 360) + 360) % 360;
        ballRot -= curB + 360 * 4;
        orbit.style.transform = "rotate(" + ballRot + "deg)";
    }
    /* Bekukan transisi CSS roda saat jeda, lanjutkan dari posisi tersebut. */
    function freezeSpin() {
        if (spinFrozen || !state || state.phase !== "spinning") return;
        wheelSvg.style.transition = "none"; orbit.style.transition = "none";
        wheelSvg.style.transform = getComputedStyle(wheelSvg).transform;
        orbit.style.transform = getComputedStyle(orbit).transform;
        spinFrozen = true;
    }
    function thawSpin() {
        if (!spinFrozen) return;
        spinFrozen = false;
        wheelSvg.style.transition = ""; orbit.style.transition = "";
        wheelSvg.style.transform = "rotate(" + wheelRot + "deg)";
        orbit.style.transform = "rotate(" + ballRot + "deg)";
    }

    /* ---------------- UI: overlay & jeda ---------------- */
    const uiBlocked = () => helpOpen || cheatsOpen || paused;
    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatsOpen = false;
        render();
    }
    function toggleCheats(on) {
        cheatsOpen = typeof on === "boolean" ? on : !cheatsOpen;
        if (!canCheat || helpOpen) cheatsOpen = false;
        if (cheatsOpen) helpOpen = false;
        render();
    }
    function setPaused(on) {
        const next = typeof on === "boolean" ? on : !paused;
        if (next && (online || helpOpen || cheatsOpen || !state || state.phase === "over")) return;
        if (next === paused) return;
        paused = next;
        if (paused) { pauseTimers(); pauseTweens(); freezeSpin(); }
        else { resumeTimers(); resumeTweens(); thawSpin(); }
        render();
    }
    function restartGame() {
        if (paused) { resumeTimers(); resumeTweens(); thawSpin(); }
        paused = false; cheatsOpen = false; helpOpen = false;
        submitAction({ t: "restart" });
    }

    /* ---------------- render ---------------- */
    function render() {
        if (!state) { statusEl.textContent = "Menunggu host…"; return; }
        const st = state, L = st.level, me = mySeat();
        const myTurn = st.phase === "bet" && st.turn === me;
        const myBets = st.bets[me];

        /* info pindah ke HUD */
        const levelLabel = L.num > LEVEL_COUNT ? ("Endless " + L.num) : (L.num + "/" + LEVEL_COUNT);
        hudLevelInfo.textContent = "Level " + levelLabel + " | Modal " + L.start + " | Min " + L.minBet + " | " + L.limit + " putaran";
        hudLevel.textContent = String(L.num);
        hudBank.textContent = String(st.banks[me]);
        hudTarget.textContent = String(L.target);
        hudSpins.textContent = st.spins[me] + "/" + L.limit;
        hudBet.textContent = String(tableTotal(me));
        cheatBadge.hidden = !st.cheated;
        flipEl.textContent = "Undian: " + seatName(st.first) + " jalan duluan · Kamu " + (me === 0 ? "P1" : "P2");
        statusEl.textContent = paused ? "Dijeda" :
            st.phase === "over" ? (st.winner === -1 ? "Seri" : st.winner === me ? "Kamu menang!" : "Kamu kalah") :
                st.phase === "spinning" ? "Roda berputar…" :
                    myTurn ? "Giliranmu — pasang taruhan" : online ? "Giliran lawan…" : "Bot sedang berpikir…";
        dotEl.style.background = paused ? "#94a3b8"
            : st.phase === "over" ? (st.winner === me ? "#059669" : st.winner === -1 ? "#94a3b8" : "#dc2626")
                : myTurn ? "#059669" : "#d97706";

        /* chip (rebuild hanya jika level berubah) */
        const key = L.chips.join(",");
        if (key !== lastChipsKey) {
            let ch = '<span class="rlt-chiplabel">Chip</span>';
            L.chips.forEach((v) => { ch += '<button type="button" class="rlt-chip c' + v + '" data-chip="' + v + '">' + v + "</button>"; });
            chipsEl.innerHTML = ch;
            chipBtns = $$("[data-chip]");
            lastChipsKey = key;
        }
        if (L.chips.indexOf(chip) < 0) chip = L.chips[0];
        if (myTurn && st.banks[me] < chip) {
            const afford = L.chips.filter((v) => v <= st.banks[me]);
            if (afford.length) chip = afford[afford.length - 1];
        }
        chipBtns.forEach((b) => {
            b.classList.toggle("sel", +b.dataset.chip === chip);
            b.disabled = !myTurn || st.banks[me] < +b.dataset.chip;
        });

        /* badge taruhan milikku + kursor */
        const cur = cursorSpot();
        Object.keys(spotBtns).forEach((k) => {
            const ui = spotBtns[k], b = myBets[k];
            if (b && b.amount > 0) { ui.amt.textContent = String(b.amount); ui.amt.removeAttribute("hidden"); }
            else ui.amt.setAttribute("hidden", "");
            ui.btn.classList.toggle("cur", k === cur && k[0] === "n");
            ui.btn.disabled = !myTurn;
        });

        /* kartu pemain + animasi uang */
        const sessionSame = st.session === lastSession;
        for (let s = 0; s < 2; s++) {
            nameEls[s].textContent = seatName(s);
            tagEls[s].textContent = s === 0 ? "P1" : "P2";
            cardEls[s].classList.toggle("turn", st.phase === "bet" && st.turn === s);
            spinsEls[s].textContent = st.spins[s] + "/" + L.limit;
            tableEls[s].textContent = String(tableTotal(s));
            if (sessionSame && prevBanks && prevBanks[s] !== st.banks[s]) {
                spawnDelta(s, st.banks[s] - prevBanks[s]);
                tweenBank(s, shownBanks[s], st.banks[s]);
            } else if (!sessionSame || !prevBanks) {
                cancelAnimationFrame(bankRaf[s]);
                shownBanks[s] = st.banks[s];
                bankEls[s].textContent = String(st.banks[s]);
            }
        }
        prevBanks = st.banks.slice();

        /* roda & banner */
        if (!sessionSame) { wheelRot = 0; ballRot = 0; lastSpinId = 0; snapWheel(); }
        lastSession = st.session;
        if (st.spin && st.spin.id !== lastSpinId) { lastSpinId = st.spin.id; animateSpin(st.spin.idx); }
        if (st.phase === "spinning") {
            bNum.textContent = "No more bets"; bNum.className = "rlt-bn";
            bPay.textContent = "Roda berputar…";
        } else if (st.last) {
            const c = pocketColor(st.last.n);
            bNum.textContent = st.last.n + " " + (c === "red" ? "MERAH" : c === "black" ? "HITAM" : "HIJAU");
            bNum.className = "rlt-bn " + c;
            bPay.textContent = st.last.ret > 0
                ? seatName(st.last.seat) + " dibayar " + st.last.ret + " (net " + (st.last.delta >= 0 ? "+" : "") + st.last.delta + ")"
                : seatName(st.last.seat) + ": tidak ada taruhan menang";
        } else {
            bNum.textContent = "Pasang taruhan"; bNum.className = "rlt-bn";
            bPay.textContent = "Pilih chip, klik meja, lalu putar";
        }
        resultsEl.innerHTML = st.results.map((n) => '<i class="rlt-r ' + pocketColor(n) + '">' + n + "</i>").join("");

        /* tombol */
        const stake = tableTotal(me);
        spinBtn.disabled = !myTurn || stake === 0;
        const spinLabel = spinBtn.querySelector(".gui-btn-label");
        if (spinLabel) spinLabel.textContent = stake > 0 ? "Putar · " + stake : "Putar";
        undoBtn.disabled = clearBtn.disabled = !myTurn || stake === 0;
        padBetBtn.disabled = !myTurn || st.banks[me] < chip;

        /* overlay: help > cheats > pause > result */
        peekEl.textContent = peekOn ? "Angka berikutnya: " + st.nextN + " (" + pocketColor(st.nextN) + ")" : "";
        let ov = null;
        if (st.phase === "over") {
            const won = st.winner === me;
            ovTitle.textContent = st.winner === -1 ? "Seri" : won ? "Kamu menang" : "Kamu kalah";
            ovTitle.className = won ? "rlt-win" : "rlt-lose";
            const lvl = st.level || L;
            const nextLabel = won ? (lvl.num >= LEVEL_COUNT ? "Lanjut Endless " + (lvl.num + 1) : "Level " + (lvl.num + 1)) : "Coba Lagi";
            ovSub.textContent = st.reason + " Bankroll akhir: kamu " + st.banks[me] + ", " + seatName(1 - me) + " " + st.banks[1 - me] + "." + (st.cheated ? " (cheat aktif)" : "") + (won && !st.cheated ? " Progres campaign disimpan." : "");
            const ovBtn = ovs.over ? ovs.over.querySelector('[data-act="restart"], [data-act="next"], [data-ui-action="restart"]') : null;
            if (ovBtn) {
                ovBtn.dataset.act = won ? "next" : "restart";
                ovBtn.dataset.uiAction = won ? "next" : "restart";
                const lbl = ovBtn.querySelector(".gui-btn-label");
                if (lbl) lbl.textContent = nextLabel; else ovBtn.textContent = nextLabel;
                ovBtn.setAttribute("aria-label", nextLabel);
            }
            ov = "over";
            if (savedSession !== st.session) {
                savedSession = st.session;
                try {
                    const best = +localStorage.getItem(META.bestKey) || 0;
                    if (st.banks[me] > best) localStorage.setItem(META.bestKey, String(st.banks[me]));
                } catch (_) { }
            }
        }
        if (paused && !online) ov = "pause";
        if (cheatsOpen && canCheat) ov = "cheat";
        if (helpOpen) ov = "help";
        Object.keys(ovs).forEach((k) => { ovs[k].hidden = k !== ov; });

        setHudButton("pause", { label: paused ? "Resume" : "Pause", icon: paused ? "play" : "pause" });
        pauseBtn.title = paused ? "Resume (P)" : "Pause (P)";
        cheatBtn.hidden = !canCheat;

        ensureBot();
    }

    function publish() {
        render();
        if (online && room.isHost) room.publishState(state).catch(console.warn);
    }

    /* ---------------- aksi (host-authoritative) ---------------- */
    function applyAction(a, actor) {
        if (!state || !a || typeof a.t !== "string") return;
        const seat = state.seats[actor];
        const L = state.level;

                if (a.t === "restart") {
            clearTimers();
            peekOn = false;
            const n = Math.max(1, Math.floor(+a.level || state?.level?.num || campaignLevel || 1));
            campaignLevel = n;
            state = freshState(n);
            publish();
            return;
        }
        if (a.t === "next") {
            clearTimers();
            peekOn = false;
            const cur = state?.level?.num || campaignLevel || 1;
            campaignLevel = Math.max(1, cur + 1);
            state = freshState(campaignLevel);
            publish();
            return;
        }
        if (a.t === "settle") {
            if (actor !== 0 || state.phase !== "spinning" || !state.spin) return;
            const s = state.spin.seat, n = state.spin.n, b = state.bets[s];
            let ret = 0, stake = 0;
            Object.values(b).forEach((x) => { ret += payout(x.type, x.amount, n, x.num); stake += x.amount; });
            state.banks[s] += ret;
            state.spins[s]++;
            state.last = { n, seat: s, ret, stake, delta: ret - stake };
            state.results.unshift(n);
            state.results = state.results.slice(0, 12);
            state.bets[s] = {}; state.hist[s] = [];
            state.spin = null; state.phase = "bet";
            const other = 1 - s;
            const end = (w, reason) => { state.winner = w; state.reason = reason; state.phase = "over"; };
            if (state.banks[s] >= L.target) end(s, "P" + (s + 1) + " mencapai target " + L.target + ".");
            else if (state.banks[s] < L.minBet) end(other, "P" + (s + 1) + " bangkrut (bankroll < " + L.minBet + ").");
            else if (!canPlaySeat(s) && !canPlaySeat(other)) {
                const w = state.banks[0] === state.banks[1] ? -1 : state.banks[0] > state.banks[1] ? 0 : 1;
                end(w, "Budget putaran habis — bankroll tertinggi menang.");
            } else state.turn = canPlaySeat(other) ? other : s;
            if (state.phase === "over") {
                const myS = state.seats[playerIndex];
                const won = state.winner === myS;
                if (won && !state.cheated) {
                    const next = Math.max(progress.unlocked || 1, (state.level.num || 1) + 1);
                    progress = { unlocked: next };
                    saveProgress(next);
                }
            }
            publish();
            return;
        }
        if (a.t === "cheat") {
            if (actor !== 0 || !canCheat || state.phase === "over") return;
            const k = a.kind;
            if (k === "cash") state.banks[seat] += 100;
            else if (k === "near") state.banks[seat] = Math.max(state.banks[seat], L.target - 25);
            else if (k === "rig" && state.phase === "bet") state.rig = seat;
            else if (k === "turn" && state.phase === "bet") state.turn = seat;
            else if (k === "win") { state.winner = seat; state.reason = "Cheat: menang instan."; state.phase = "over"; }
            else return;
            state.cheated = true;
            publish();
            return;
        }

        /* aksi taruhan: hanya saat giliran sendiri & fase bet */
        if (state.phase !== "bet" || state.turn !== seat) return;

        if (a.t === "bet") {
            const cv = a.chip;
            if (!validSpot(a.spot) || L.chips.indexOf(cv) < 0 || cv > state.banks[seat]) return;
            const d = a.spot[0] === "n" ? { type: "number", num: +a.spot.slice(1) } : { type: a.spot, num: -1 };
            const b = state.bets[seat];
            if (b[a.spot]) b[a.spot].amount += cv;
            else b[a.spot] = { type: d.type, num: d.num, amount: cv };
            state.banks[seat] -= cv;
            state.hist[seat].push({ spot: a.spot, val: cv });
        } else if (a.t === "undo") {
            const h = state.hist[seat];
            if (!h.length) return;
            const last = h.pop(), b = state.bets[seat][last.spot];
            if (b) { b.amount -= last.val; if (b.amount <= 0) delete state.bets[seat][last.spot]; }
            state.banks[seat] += last.val;
        } else if (a.t === "remove") {
            const h = state.hist[seat];
            for (let i = h.length - 1; i >= 0; i--) {
                if (h[i].spot === a.spot) {
                    const val = h[i].val; h.splice(i, 1);
                    const b = state.bets[seat][a.spot];
                    if (b) { b.amount -= val; if (b.amount <= 0) delete state.bets[seat][a.spot]; }
                    state.banks[seat] += val;
                    break;
                }
            }
        } else if (a.t === "clear") {
            state.banks[seat] += tableTotal(seat);
            state.bets[seat] = {}; state.hist[seat] = [];
        } else if (a.t === "spin") {
            if (!Object.keys(state.bets[seat]).length) return;
            const n = state.rig === seat ? bestPocket(state.bets[seat]) : state.nextN;
            state.spinSeq++;
            state.spin = { id: state.spinSeq, n, idx: WHEEL_ORDER.indexOf(n), seat };
            state.rig = null;
            state.nextN = randPocket();
            state.phase = "spinning";
        } else return;

        publish();
        if (a.t === "spin" && state.phase === "spinning") {
            cancelTimer(settleRec);
            settleRec = later(SPIN_MS, () => applyAction({ t: "settle" }, 0), "settle");
        }
    }

    function submitAction(action) {
        if (online && !room.isHost) { room.sendAction(action).catch(console.warn); return; }
        applyAction(action, playerIndex);
    }

    /* ---------------- bot (mode AI) ---------------- */
    function ensureBot() {
        if (online || uiBlocked() || !state || botRec) return;
        if (state.phase === "bet" && state.turn === state.seats[1]) {
            botRec = later(800 + Math.random() * 600, botStep, "bot");
        }
    }
    function botStep() {
        botRec = null;
        if (!state || state.phase !== "bet" || paused) return;
        const seat = state.seats[1];
        if (state.turn !== seat) return;
        const bank = state.banks[seat], staked = tableTotal(seat);
        const desired = Math.max(state.level.minBet, Math.min(bank + staked, Math.round((bank + staked) * 0.15 / state.level.minBet) * state.level.minBet));
        if (staked >= desired || staked >= bank) { applyAction({ t: "spin" }, 1); return; }
        const remain = Math.min(desired - staked, bank);
        const afford = state.level.chips.filter((v) => v <= remain);
        if (!afford.length) { applyAction({ t: "spin" }, 1); return; }
        const cv = afford[afford.length - 1];
        const spot = Math.random() < 0.65
            ? OUTSIDE[Math.floor(Math.random() * OUTSIDE.length)].id
            : "n" + Math.floor(Math.random() * 37);
        applyAction({ t: "bet", spot, chip: cv }, 1);
    }

    /* ---------------- input: mouse / touch ---------------- */
    function moveCursor(dx, dy) {
        cursor.col = Math.max(0, Math.min(12, cursor.col + dx));
        cursor.row = Math.max(0, Math.min(2, cursor.row + dy));
        render();
    }
    function handleClick(event) {
        const t = event.target;
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-cheats]")) { toggleCheats(); return; }
        if (t.closest("[data-cheat-close]")) { toggleCheats(false); return; }
        if (t.closest("[data-pause]")) { setPaused(); return; }
        if (t.closest("[data-resume]")) { setPaused(false); return; }
        if (t.closest("[data-next]")) { submitAction({ t: "next" }); return; }
        if (t.closest("[data-restart]")) { restartGame(); return; }
        const ch = t.closest("[data-cheat]");
        if (ch && canCheat && cheatsOpen && !helpOpen) {
            if (ch.dataset.cheat === "peek") { peekOn = !peekOn; render(); }
            else submitAction({ t: "cheat", kind: ch.dataset.cheat });
            return;
        }
        if (uiBlocked()) return;
        const pad = t.closest("[data-pad]");
        if (pad) {
            const d = pad.dataset.pad;
            if (d === "up") moveCursor(0, -1);
            else if (d === "down") moveCursor(0, 1);
            else if (d === "left") moveCursor(-1, 0);
            else if (d === "right") moveCursor(1, 0);
            else if (d === "bet" && state) submitAction({ t: "bet", spot: cursorSpot(), chip });
            return;
        }
        const spot = t.closest("[data-spot]");
        if (spot && !spot.disabled) { submitAction({ t: "bet", spot: spot.dataset.spot, chip }); return; }
        const cb = t.closest("[data-chip]");
        if (cb && !cb.disabled) { chip = +cb.dataset.chip; render(); return; }
        const b = t.closest("[data-act]");
        if (!b) return;
        const act = b.dataset.act;
        if (act === "restart") restartGame();
        else if (act === "next") submitAction({ t: "next" });
        else if (act === "spin") submitAction({ t: "spin" });
        else if (act === "undo") submitAction({ t: "undo" });
        else if (act === "clear") submitAction({ t: "clear" });
    }
    function handleContext(event) {
        if (uiBlocked()) return;
        const spot = event.target.closest("[data-spot]");
        if (spot) { event.preventDefault(); submitAction({ t: "remove", spot: spot.dataset.spot }); }
    }
    function handleWheel(event) {
        if (!state || uiBlocked() || !event.target.closest('[data-el="chips"]')) return;
        event.preventDefault();
        const arr = state.level.chips, i = arr.indexOf(chip);
        chip = arr[(i + (event.deltaY > 0 ? 1 : -1) + arr.length) % arr.length];
        render();
    }

    /* ---------------- input: keyboard ---------------- */
    function handleKey(e) {
        if (!root.isConnected || !state) return;
        const tag = (e.target.tagName || "").toLowerCase();
        if (tag === "input" || tag === "textarea") return;
        /* Prioritas: help → cheats → pause → Escape → aksi game. */
        if (e.code === "KeyH" || e.code === "KeyT") { e.preventDefault(); toggleHelp(); return; }
        if ((e.code === "KeyC" || e.code === "KeyX") && canCheat && !helpOpen) { e.preventDefault(); toggleCheats(); return; }
        if (e.code === "KeyP" && !helpOpen && !cheatsOpen) { e.preventDefault(); setPaused(); return; }
        if (e.code === "Escape") {
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) toggleCheats(false);
            else if (paused) setPaused(false);
            e.preventDefault();
            return;
        }
        if (uiBlocked()) return;
        if (e.code === "KeyR") { e.preventDefault(); restartGame(); return; }
        if (state.phase === "over") return;
        const outsideKeys = { KeyQ: "red", KeyW: "black", KeyE: "even", KeyO: "odd", KeyL: "low", KeyI: "high" };
        if (e.code === "Space") { e.preventDefault(); if (!e.repeat) submitAction({ t: "spin" }); return; }
        if (/^Digit[1-5]$/.test(e.code)) {
            const v = state.level.chips[+e.code.slice(5) - 1];
            if (v != null) { chip = v; render(); }
            return;
        }
        if (outsideKeys[e.code]) { submitAction({ t: "bet", spot: outsideKeys[e.code], chip }); return; }
        if (e.code === "KeyK") { submitAction({ t: "clear" }); return; }
        if (e.code === "KeyU" || e.code === "Backspace") { e.preventDefault(); submitAction({ t: "undo" }); return; }
        if (e.code === "ArrowLeft") { e.preventDefault(); moveCursor(-1, 0); return; }
        if (e.code === "ArrowRight") { e.preventDefault(); moveCursor(1, 0); return; }
        if (e.code === "ArrowUp") { e.preventDefault(); moveCursor(0, -1); return; }
        if (e.code === "ArrowDown") { e.preventDefault(); moveCursor(0, 1); return; }
        if (e.code === "Enter") { submitAction({ t: "bet", spot: cursorSpot(), chip }); }
    }

    root.addEventListener("click", handleClick);
    root.addEventListener("contextmenu", handleContext);
    root.addEventListener("wheel", handleWheel, { passive: false });
    document.addEventListener("keydown", handleKey);

    /* ---------------- wiring mode ---------------- */
    if (online) {
        offs.push(room.onRoom((nextRoom) => { roomData = nextRoom; render(); }));
        if (room.isHost) {
            state = freshState(campaignLevel);
            publish();
            offs.push(room.onAction((action) => applyAction(action, 1)));
        } else {
            offs.push(room.onState((nextState) => { state = nextState; render(); }));
        }
    } else {
        state = freshState(campaignLevel);
    }
    render();

    return {
        destroy() {
            removeGameStyle(META.id);
            root.removeEventListener("click", handleClick);
            root.removeEventListener("contextmenu", handleContext);
            root.removeEventListener("wheel", handleWheel);
            document.removeEventListener("keydown", handleKey);
            clearTimers();
            cancelAnimationFrame(bankRaf[0]);
            cancelAnimationFrame(bankRaf[1]);
            bankTweens = [null, null];
            offs.forEach((off) => { if (typeof off === "function") off(); });
            state = null;
        },
    };
}
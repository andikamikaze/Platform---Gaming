/*
  poly-tribes.js — strategi suku bergiliran terinspirasi The Battle of Polytopia.
  - Simpan file ini di games/poly-tribes.js (id META = nama file).
  - Regenerate manifest: node tools/build-games-manifest.mjs
*/

import { iconSVG } from "../JS/icons.js";
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

export const META = {
    id: "poly-tribes",
    name: "Poly Tribes",
    category: "strategy",
    catLabel: "Strategi",
    desc: "Strategi suku bergiliran ala Polytopia: jelajahi peta acak, kumpulkan bintang, riset teknologi, latih pasukan, dan rebut ibu kota lawan.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 39L21 15l14 24"/><path d="M15 39v-9h12v9"/><path d="M5 39h32"/><path d="M40 41l4-28"/><path d="M44 13l-3 3m3-3l3 3"/></svg>',
    bg: ["#22c55e", "#14532d"],
};

const GAME_CSS = `
/* ---- poly-tribes (.pt) ---- */
.game-app.pt{color:var(--gui-ink)}
.game-app.pt > .pt-board[data-board]{position:relative;display:flex;flex-direction:column;flex:1 1 auto;min-height:clamp(320px,58vh,640px);padding:64px 10px 10px;border:1px solid var(--gui-line);border-radius:12px;background:#0c1117;overflow:hidden}
.game-app.pt > .pt-board[data-board]:has(.gui-ov:not([hidden])){min-height:min(72dvh,640px)}
.pt-mapwrap{flex:1 1 auto;min-height:0;overflow:auto;border-radius:10px;touch-action:pan-x pan-y;overscroll-behavior:contain;background:#0c1117}
.pt-mapwrap svg{display:block;max-width:none;height:auto}
.pt-hit{fill:transparent;cursor:pointer}
.pt-hit:hover{fill:rgba(255,255,255,.06)}
.pt-selr{animation:pt-sel 1.2s ease-in-out infinite;transform-origin:center}
@keyframes pt-sel{0%,100%{opacity:.55}50%{opacity:1}}
.pt-zoom{position:absolute;right:16px;bottom:16px;z-index:2;display:flex;flex-direction:column;gap:6px}
.pt-zoom .gui-btn{width:38px;height:38px;min-height:38px;padding:0;border-radius:10px;background:color-mix(in srgb,var(--gui-surface) 92%,transparent);box-shadow:0 1px 3px rgba(0,0,0,.2)}
.pt-zoom .gui-btn svg{width:18px;height:18px}
.pt-dot{width:10px;height:10px;border-radius:50%;display:inline-block;flex:none;box-shadow:inset 0 0 0 1px rgba(255,255,255,.25)}
.pt-toast{position:absolute;left:50%;bottom:14px;z-index:2;transform:translateX(-50%);max-width:min(92%,520px);padding:8px 14px;border:1px solid var(--gui-line);border-radius:999px;background:color-mix(in srgb,var(--gui-surface) 94%,transparent);color:var(--gui-ink);font:600 12px/1.4 ui-sans-serif,system-ui,sans-serif;text-align:center;box-shadow:var(--gui-shadow);pointer-events:none}
/* modal content */
.pt-modal-scroll{display:flex;flex-direction:column;gap:10px;color:var(--gui-ink);font:500 13px/1.55 ui-sans-serif,system-ui,sans-serif}
.pt-modal-scroll h3{margin:0;font:700 18px/1.2 ui-sans-serif,system-ui,sans-serif;color:var(--gui-ink)}
.pt-modal-scroll h4{margin:4px 0 0;font:700 11px/1.2 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.08em;text-transform:uppercase;color:var(--gui-muted)}
.pt-modal-scroll p{margin:0;color:var(--gui-muted)}
.pt-modal-scroll ul{margin:0;padding-left:18px;color:var(--gui-muted)}
.pt-modal-scroll li{margin:2px 0}
.pt-modal-scroll b{color:var(--gui-ink)}
.pt-chips{display:flex;flex-wrap:wrap;gap:8px}
.pt-tribe,.pt-pick,.pt-card,.pt-row{border:1px solid var(--gui-line);background:var(--gui-surface-soft);color:var(--gui-ink);border-radius:10px}
.pt-tribe,.pt-pick,.pt-card{display:flex;flex-direction:column;gap:2px;padding:10px 12px;text-align:left;cursor:pointer;font:inherit}
.pt-tribe b,.pt-pick b,.pt-card b,.pt-row b{font-size:13px;color:var(--gui-ink)}
.pt-tribe small,.pt-card small,.pt-row small,.pt-note{font-size:12px;line-height:1.45;color:var(--gui-muted)}
.pt-tribe:hover,.pt-pick:hover,.pt-card:hover:not(:disabled){border-color:var(--gui-accent)}
.pt-tribe.on,.pt-pick.on{border-color:var(--gui-accent);background:var(--gui-accent-soft);color:var(--gui-accent)}
.pt-tribe.on b,.pt-tribe.on small,.pt-pick.on b{color:inherit}
.pt-pick{flex-direction:row;align-items:center;justify-content:center;min-height:38px;padding:8px 12px;font-weight:700;font-size:12px}
.pt-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:8px}
.pt-row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 12px}
.pt-rl{display:flex;flex-direction:column;gap:2px;min-width:0}
.pt-owned{font:700 12px/1 ui-monospace,monospace;color:var(--gui-green);white-space:nowrap}
.pt-input{width:100%;min-height:42px;padding:9px 12px;border:1px solid var(--gui-line);border-radius:10px;background:var(--gui-surface-soft);color:var(--gui-ink);font:600 13px/1.2 ui-monospace,monospace}
.pt-input:focus{outline:2px solid var(--gui-accent);outline-offset:1px;border-color:var(--gui-accent)}
.pt-modalbtns{display:flex;flex-wrap:wrap;gap:8px;margin-top:4px}
.pt-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:40px;padding:8px 14px;border:1px solid var(--gui-line);border-radius:10px;background:var(--gui-surface);color:var(--gui-ink);font:700 11px/1 ui-monospace,monospace;letter-spacing:.04em;text-transform:uppercase;cursor:pointer}
.pt-btn:hover:not(:disabled){border-color:var(--gui-accent);color:var(--gui-accent)}
.pt-btn.primary{background:var(--gui-accent);border-color:var(--gui-accent);color:var(--gui-on-primary)}
.pt-btn.primary:hover:not(:disabled){color:var(--gui-on-primary);opacity:.92}
.pt-btn.ghost{background:transparent}
.pt-btn.small{min-height:34px;padding:6px 10px;font-size:10px}
.pt-btn:disabled,.pt-card:disabled{opacity:.45;cursor:not-allowed}
.pt-kbd{display:inline-block;padding:1px 5px;border:1px solid var(--gui-line);border-bottom-width:2px;border-radius:5px;background:var(--gui-surface-soft);color:var(--gui-ink);font:600 11px/1.2 ui-monospace,monospace}
@media (max-width:640px){
  .game-app.pt > .pt-board[data-board]{min-height:clamp(300px,56vh,560px);padding:88px 8px 8px}
  .game-app.pt > .pt-board[data-board]:has(.gui-ov:not([hidden])){min-height:min(70dvh,560px)}
  .pt-zoom{right:12px;bottom:12px}
  .pt-zoom .gui-btn{width:36px;height:36px;min-height:36px}
  .pt-cards{grid-template-columns:1fr}
  .pt-row{flex-direction:column;align-items:stretch}
  .pt-owned,.pt-row .pt-btn{align-self:flex-start}
}
`;

/* ================= konstanta aturan main ================= */

const CELL = 40, PAD = 6;
const REVEAL = 2;            // radius kabut yang dibuka
const START_STARS = 5;
const FRUIT_STARS = 2;
const RUINS_STARS = 5;
const WORKSHOP_COST = 4;
const MAX_LEVEL = 3;
const ATK_MULT = 4.5;        // konstanta.damage ala Polytopia

const SIZES = {
    s: { w: 12, h: 9, label: "Kecil", villages: 4 },
    m: { w: 14, h: 11, label: "Sedang", villages: 5 },
    l: { w: 16, h: 12, label: "Besar", villages: 7 },
};

const UNITS = {
    warrior: { label: "Prajurit", hp: 10, atk: 2, def: 2, move: 1, range: 1, cost: 2, tech: null },
    rider: { label: "Berkuda", hp: 10, atk: 2, def: 1, move: 2, range: 1, cost: 3, tech: "riding" },
    archer: { label: "Pemanah", hp: 8, atk: 2, def: 1, move: 1, range: 2, cost: 3, tech: "archery" },
    swordsman: { label: "Pendekar", hp: 15, atk: 3, def: 3, move: 1, range: 1, cost: 5, tech: "smithery" },
};

const TECHS = {
    riding: { label: "Berkuda", cost: 4, desc: "Membuka unit Berkuda — gerak 2 petak." },
    archery: { label: "Panah", cost: 4, desc: "Membuka Pemanah — serang dari jarak 2." },
    smithery: { label: "Tempa", cost: 6, desc: "Membuka Pendekar — unit terkuat." },
    farming: { label: "Bertani", cost: 5, desc: "Membuka Workshop — naikkan level kota." },
};

const TRIBES = {
    imperius: { label: "Imperius", desc: "+3 bintang di awal permainan", start: 3, income: 0, discount: 0 },
    xinxi: { label: "Xin-Xi", desc: "+1 bintang setiap giliran", start: 0, income: 1, discount: 0 },
    bardur: { label: "Bardur", desc: "Semua unit lebih murah 1 bintang", start: 0, income: 0, discount: 1 },
};

const CITY_NAMES = ["Hearth", "Fallow", "Veng", "Brook", "Harrow", "Milfield", "Rukk", "Ost", "Brim", "Keld", "Wynn", "Tarn"];
const DIRS4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const DIRS8 = DIRS4.concat([[1, 1], [1, -1], [-1, 1], [-1, -1]]);
const COL = { 0: "#4f8df0", 1: "#ef6a5e", "-1": "#aeb6c2" };
const ZOOMS = [1, 1.4, 1.9, 2.5];

/* ================= CAMPAIGN 100 LEVELS (handcrafted, static) ================= */
const CAMPAIGN_KEY = "polyTribesCampaign_v1";
const LEGACY_KEYS = ["polyTribesHelpSeen"]; // help-only legacy; campaign uses versioned key

const LEVELS = (() => {
  // 100 handcrafted campaign scenarios. Each row:
  // [name, size, playerTribe, aiTribe, first, objType, objN, turnLimit, bonusStars, aiAggr, aiTrain, aiTechRush]
  // objType: capture_capital | capture_cities(count) | survive_turns(turns) | eliminate_units
  // aiAggr 0=pasif 1=normal 2=agresif; aiTrain 0=pelan 1=normal 2=cepat; aiTechRush 0/1
  const D = [
    ["Pantai Pertama","s","imperius","bardur",0,"capture_capital",0,0,3,0,0,0],
    ["Hutan Pagi","s","imperius","xinxi",0,"capture_capital",0,0,2,0,0,0],
    ["Bukit Tenang","s","xinxi","bardur",0,"capture_capital",0,0,2,0,0,0],
    ["Danau Cermin","s","bardur","imperius",0,"capture_capital",0,0,2,0,0,0],
    ["Lembah Awal","s","imperius","bardur",0,"capture_cities",2,0,2,0,0,0],
    ["Jalur Kabut","s","xinxi","imperius",0,"capture_capital",0,0,1,0,1,0],
    ["Reruntuhan Kecil","s","bardur","xinxi",0,"capture_capital",0,30,2,0,0,0],
    ["Padang Buah","s","imperius","xinxi",0,"capture_cities",2,0,1,0,1,0],
    ["Tebing Merah","s","xinxi","bardur",1,"capture_capital",0,0,2,0,0,0],
    ["Gerbang Desa","s","bardur","imperius",0,"capture_capital",0,25,2,1,0,0],
    ["Dua Sungai","s","imperius","xinxi",0,"capture_capital",0,0,1,1,1,0],
    ["Hutan Pinus","m","xinxi","bardur",0,"capture_capital",0,0,2,0,1,0],
    ["Pesisir Kabut","s","bardur","imperius",1,"capture_cities",2,0,1,1,0,0],
    ["Jembatan Batu","m","imperius","bardur",0,"capture_capital",0,0,1,1,1,0],
    ["Ladang Terbuka","m","xinxi","imperius",0,"capture_cities",3,0,2,1,0,0],
    ["Rawa Kelabu","s","bardur","xinxi",0,"survive_turns",18,0,2,1,1,0],
    ["Benteng Kayu","m","imperius","xinxi",0,"capture_capital",0,28,1,1,1,0],
    ["Teluk Bintang","s","xinxi","bardur",0,"capture_cities",3,0,1,1,1,0],
    ["Gunung Pecah","m","bardur","imperius",1,"capture_capital",0,0,1,1,1,0],
    ["Jejak Rusa","s","imperius","bardur",0,"eliminate_units",0,30,1,1,1,0],
    ["Perbukitan Angin","m","xinxi","xinxi",0,"capture_capital",0,0,1,1,1,0],
    ["Hutan Tua","m","bardur","bardur",0,"capture_capital",0,0,1,1,1,0],
    ["Delta Tiga","m","imperius","imperius",0,"capture_cities",3,0,1,1,1,0],
    ["Padang Rumput","m","xinxi","bardur",1,"capture_capital",0,0,1,1,1,0],
    ["Karang Laut","m","bardur","xinxi",0,"survive_turns",20,0,1,1,2,0],
    ["Lembah Emas","m","imperius","xinxi",0,"capture_cities",4,0,1,1,1,0],
    ["Celah Gunung","m","xinxi","imperius",0,"capture_capital",0,26,1,1,1,1],
    ["Hutan Kabut","m","bardur","bardur",0,"capture_capital",0,0,1,1,2,0],
    ["Danau Besar","m","imperius","bardur",1,"capture_cities",3,0,1,1,1,0],
    ["Jalur Perdagangan","m","xinxi","xinxi",0,"capture_capital",0,24,0,1,2,0],
    ["Benteng Pasir","m","bardur","imperius",0,"eliminate_units",0,28,1,1,1,0],
    ["Puncak Berkabut","m","imperius","xinxi",0,"capture_capital",0,0,0,1,2,1],
    ["Rimba Buah","m","xinxi","bardur",0,"capture_cities",4,0,1,1,1,0],
    ["Muara Sungai","m","bardur","xinxi",1,"capture_capital",0,0,1,2,1,0],
    ["Dataran Tinggi","m","imperius","imperius",0,"survive_turns",22,0,1,1,1,0],
    ["Badai Gurun","m","xinxi","bardur",0,"capture_capital",0,0,0,2,1,0],
    ["Hutan Berduri","m","bardur","imperius",0,"capture_capital",0,22,0,2,1,1],
    ["Tebing Serigala","m","imperius","xinxi",1,"capture_cities",4,0,0,2,1,0],
    ["Lembah Petir","m","xinxi","xinxi",0,"capture_capital",0,0,0,2,2,0],
    ["Rawa Gelap","m","bardur","bardur",0,"eliminate_units",0,26,0,2,1,0],
    ["Garis Depan","m","imperius","bardur",0,"capture_capital",0,20,0,2,2,1],
    ["Bukit Bara","m","xinxi","imperius",0,"capture_cities",4,0,0,2,1,0],
    ["Kota Tua","m","bardur","xinxi",1,"capture_capital",0,0,0,2,2,0],
    ["Padang Es","m","imperius","imperius",0,"survive_turns",24,0,0,2,1,0],
    ["Lereng Merah","m","xinxi","bardur",0,"capture_capital",0,22,0,2,2,1],
    ["Sungai Darah","m","bardur","imperius",0,"capture_cities",5,0,0,2,1,0],
    ["Benteng Batu","m","imperius","xinxi",0,"capture_capital",0,0,0,2,2,0],
    ["Hutan Malam","m","xinxi","bardur",1,"eliminate_units",0,24,0,2,2,0],
    ["Punggung Naga","m","bardur","xinxi",0,"capture_capital",0,20,0,2,2,1],
    ["Gerbang Besi","m","imperius","bardur",0,"capture_cities",5,0,0,2,2,0],
    ["Kerajaan Utara","l","xinxi","imperius",0,"capture_capital",0,0,1,1,2,0],
    ["Samudra Kabut","l","bardur","xinxi",0,"capture_cities",4,0,1,1,1,0],
    ["Dataran Luas","l","imperius","bardur",0,"capture_capital",0,0,1,1,2,1],
    ["Pulau Tiga","l","xinxi","bardur",1,"capture_cities",5,0,1,2,1,0],
    ["Hutan Raksasa","l","bardur","imperius",0,"survive_turns",26,0,1,1,2,0],
    ["Lembah Raja","l","imperius","xinxi",0,"capture_capital",0,28,0,2,2,0],
    ["Peta Perang","l","xinxi","xinxi",0,"capture_cities",5,0,0,2,2,1],
    ["Gurun Batu","l","bardur","bardur",0,"capture_capital",0,0,0,2,2,0],
    ["Teluk Naga","l","imperius","imperius",1,"eliminate_units",0,30,0,2,2,0],
    ["Perbatasan","l","xinxi","bardur",0,"capture_capital",0,24,0,2,2,1],
    ["Kepulauan","l","bardur","xinxi",0,"capture_cities",5,0,0,2,2,0],
    ["Hutan Petir","l","imperius","bardur",0,"capture_capital",0,0,0,2,2,1],
    ["Dunia Lama","l","xinxi","imperius",0,"survive_turns",28,0,0,2,2,0],
    ["Benteng Agung","l","bardur","xinxi",1,"capture_capital",0,22,0,2,2,1],
    ["Lautan Rumput","l","imperius","xinxi",0,"capture_cities",6,0,0,2,2,0],
    ["Pegunungan Es","l","xinxi","bardur",0,"capture_capital",0,0,0,2,2,1],
    ["Rawa Raksasa","l","bardur","imperius",0,"eliminate_units",0,28,0,2,2,0],
    ["Sabuk Hijau","l","imperius","bardur",0,"capture_cities",6,0,0,2,2,0],
    ["Tanduk Naga","l","xinxi","xinxi",1,"capture_capital",0,22,0,2,2,1],
    ["Kota Tujuh","l","bardur","bardur",0,"capture_cities",6,0,0,2,2,0],
    ["Medan Baja","l","imperius","xinxi",0,"capture_capital",0,0,0,2,2,1],
    ["Badai Utara","l","xinxi","imperius",1,"capture_capital",0,22,0,2,2,1],
    ["Rimba Gelap","l","bardur","bardur",0,"capture_cities",6,0,0,2,2,1],
    ["Puncak Dunia","l","imperius","bardur",0,"survive_turns",30,0,0,2,2,0],
    ["Lembah Tulang","l","xinxi","xinxi",0,"capture_capital",0,20,0,2,2,1],
    ["Jurang Api","l","bardur","imperius",0,"eliminate_units",0,26,0,2,2,1],
    ["Benteng Terakhir","l","imperius","xinxi",1,"capture_capital",0,0,0,2,2,1],
    ["Laut Badai","l","xinxi","bardur",0,"capture_cities",6,0,0,2,2,1],
    ["Kerajaan Kabut","l","bardur","xinxi",0,"capture_capital",0,20,0,2,2,1],
    ["Padang Perang","l","imperius","imperius",0,"capture_cities",7,0,0,2,2,1],
    ["Gunung Api","l","xinxi","bardur",0,"capture_capital",0,0,0,2,2,1],
    ["Hutan Abadi","l","bardur","imperius",1,"survive_turns",30,0,0,2,2,0],
    ["Kota Besi","l","imperius","xinxi",0,"capture_capital",0,20,0,2,2,1],
    ["Sungai Beku","l","xinxi","xinxi",0,"capture_cities",7,0,0,2,2,1],
    ["Gerbang Akhir","l","bardur","bardur",0,"capture_capital",0,18,0,2,2,1],
    ["Murka Bardur","l","imperius","bardur",1,"capture_capital",0,0,0,2,2,1],
    ["Badai Xin-Xi","l","bardur","xinxi",0,"capture_capital",0,18,0,2,2,1],
    ["Imperium Bangkit","l","xinxi","imperius",0,"capture_cities",7,0,0,2,2,1],
    ["Dunia Pecah","l","imperius","bardur",0,"eliminate_units",0,24,0,2,2,1],
    ["Tanah Asing","l","bardur","xinxi",1,"capture_capital",0,18,0,2,2,1],
    ["Pusaran Perang","l","xinxi","imperius",0,"survive_turns",32,0,0,2,2,1],
    ["Mahkota Terakhir","l","imperius","xinxi",0,"capture_cities",7,0,0,2,2,1],
    ["Api Abadi","l","bardur","bardur",0,"capture_capital",0,16,0,2,2,1],
    ["Kabut Penutup","l","xinxi","xinxi",1,"capture_capital",0,18,0,2,2,1],
    ["Tujuh Benteng","l","imperius","imperius",0,"capture_cities",7,0,0,2,2,1],
    ["Malam Panjang","l","bardur","xinxi",0,"eliminate_units",0,24,0,2,2,1],
    ["Raja Gunung","l","xinxi","bardur",0,"capture_capital",0,16,0,2,2,1],
    ["Pertempuran Agung","l","imperius","bardur",1,"capture_cities",7,0,0,2,2,1],
    ["Akhir Musim","l","bardur","imperius",0,"capture_capital",0,16,0,2,2,1],
    ["Penakluk Polytopia","l","imperius","xinxi",0,"capture_capital",0,15,0,2,2,1],
  ];
  return D.map((d, i) => {
    const id = i + 1;
    const objType = d[5];
    const objN = d[6];
    const objective = objType === "survive_turns" ? { type: objType, turns: objN }
      : objType === "capture_cities" ? { type: objType, count: objN }
      : { type: objType };
    const seed = "PT" + String(id).padStart(3, "0") + "-" + d[0].replace(/[^A-Za-z0-9]/g, "").slice(0, 10).toUpperCase();
    return {
      id, name: d[0], size: d[1], seed,
      playerTribe: d[2], aiTribe: d[3], first: d[4],
      objective, turnLimit: d[7], bonusStars: d[8],
      ai: { aggr: d[9], train: d[10], techRush: !!d[11] },
    };
  });
})();

function getLevelDef(levelNum) {
  const n = Math.max(1, Math.floor(levelNum));
  if (n <= LEVELS.length) return { ...LEVELS[n - 1], levelNum: n, endless: false };
  return generateEndlessLevel(n);
}

function generateEndlessLevel(levelNum) {
  // 101+ endless: deterministic seeded generator, escalating difficulty/variety
  const n = levelNum;
  const k = n - 100;
  const tribes = ["imperius", "xinxi", "bardur"];
  const sizes = ["m", "l", "l"];
  const size = sizes[k % sizes.length];
  const playerTribe = tribes[(k + Math.floor(k / 3)) % tribes.length];
  const aiTribe = tribes[(k + 1 + Math.floor(k / 2)) % tribes.length];
  const first = k % 3 === 0 ? 1 : 0;
  const pool = ["capture_capital", "capture_cities", "capture_capital", "eliminate_units", "survive_turns"];
  const objType = pool[k % pool.length];
  const objective = objType === "capture_cities" ? { type: objType, count: Math.min(8, 4 + Math.floor(k / 6)) }
    : objType === "survive_turns" ? { type: objType, turns: Math.min(40, 24 + Math.floor(k / 5)) }
    : { type: objType };
  const turnLimit = objType === "capture_capital" ? Math.max(14, 26 - Math.floor(k / 8)) : (objType === "eliminate_units" ? Math.max(18, 30 - Math.floor(k / 10)) : 0);
  const bonusStars = Math.max(0, 2 - Math.floor(k / 10));
  const seed = "PTEND-" + n + "-" + ((n * 2654435761) >>> 0).toString(36).toUpperCase();
  return {
    id: n, levelNum: n, endless: true,
    name: "Endless #" + k,
    size, seed, playerTribe, aiTribe, first,
    objective, turnLimit, bonusStars,
    ai: { aggr: 2, train: 2, techRush: k % 2 === 0 },
  };
}

function objectiveText(obj) {
  if (!obj) return "Rebut ibu kota lawan.";
  if (obj.type === "capture_cities") return "Kuasai " + obj.count + " kota (termasuk yang sudah kamu punya).";
  if (obj.type === "survive_turns") return "Bertahan sampai giliran " + obj.turns + " (ibu kota jangan jatuh).";
  if (obj.type === "eliminate_units") return "Hancurkan semua unit lawan.";
  return "Rebut ibu kota lawan.";
}

function objectiveShort(obj) {
  if (!obj) return "Rebut ibu kota";
  if (obj.type === "capture_cities") return "Kuasai " + obj.count + " kota";
  if (obj.type === "survive_turns") return "Bertahan " + obj.turns + " giliran";
  if (obj.type === "eliminate_units") return "Hancurkan semua unit lawan";
  return "Rebut ibu kota";
}

function loadCampaign() {
  try {
    const raw = localStorage.getItem(CAMPAIGN_KEY);
    if (!raw) return { maxUnlocked: 1, selected: 1 };
    const d = JSON.parse(raw);
    if (!d || d.v !== 1) return { maxUnlocked: 1, selected: 1 };
    const maxUnlocked = Math.max(1, Math.floor(d.maxUnlocked || 1));
    const selected = clamp(Math.floor(d.selected || maxUnlocked), 1, maxUnlocked);
    return { maxUnlocked, selected };
  } catch (_) { return { maxUnlocked: 1, selected: 1 }; }
}

function saveCampaign(prog) {
  try { localStorage.setItem(CAMPAIGN_KEY, JSON.stringify({ v: 1, maxUnlocked: prog.maxUnlocked, selected: prog.selected })); } catch (_) { /* storage blocked */ }
}

const slotName = (i) => (i === 0 ? "Biru" : "Merah");
const dist = (ax, ay, bx, by) => Math.abs(ax - bx) + Math.abs(ay - by);
const isPassable = (ch) => ch !== "m" && ch !== "w";
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* ================= RNG ber-seed (peta deterministik) ================= */

function hashSeed(str) {
    let h = 1779033703 ^ str.length;
    for (let i = 0; i < str.length; i++) {
        h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
        h = (h << 13) | (h >>> 19);
    }
    return () => {
        h = Math.imul(h ^ (h >>> 16), 2246822507);
        h = Math.imul(h ^ (h >>> 13), 3266489909);
        return (h ^= h >>> 16) >>> 0;
    };
}
function mulberry32(a) {
    return () => {
        a |= 0; a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
const makeRng = (seed) => mulberry32(hashSeed(String(seed))());
const randomSeed = () => Math.random().toString(36).slice(2, 8).toUpperCase();

/* ================= generator peta acak yang pasti bisa diselesaikan ================= */

function generateMap(seed, sizeKey) {
    const sz = SIZES[sizeKey] || SIZES.m;
    const w = sz.w, h = sz.h;
    const rnd = makeRng(seed + ":" + sizeKey);
    const ri = (n) => Math.floor(rnd() * Math.max(1, n));
    const g = Array.from({ length: h }, () => Array(w).fill("."));
    const inB = (x, y) => x >= 0 && y >= 0 && x < w && y < h;

    // blob terrain: danau, hutan, gunung
    const blob = (ch, n, size, onlyField) => {
        for (let i = 0; i < n; i++) {
            let x = ri(w), y = ri(h);
            for (let j = 0; j < size; j++) {
                if (inB(x, y) && (!onlyField || g[y][x] === ".")) g[y][x] = ch;
                const d = DIRS4[ri(4)]; x += d[0]; y += d[1];
            }
        }
    };
    blob("w", Math.max(2, Math.round((w * h) / 60)), 7, false);
    blob("f", Math.round((w * h) / 14), 4, true);
    blob("m", Math.round((w * h) / 26), 3, true);

    // ibu kota di sudut berseberangan (diagonal diacak)
    const leftA = rnd() < 0.5;
    const ax = leftA ? 1 + ri(Math.floor(w / 3)) : w - 2 - ri(Math.floor(w / 3));
    const ay = 1 + ri(Math.floor(h / 3));
    const bx = leftA ? w - 2 - ri(Math.floor(w / 3)) : 1 + ri(Math.floor(w / 3));
    const by = h - 2 - ri(Math.floor(h / 3));
    const clear3 = (cx, cy) => {
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++)
            if (inB(cx + dx, cy + dy)) g[cy + dy][cx + dx] = ".";
    };
    clear3(ax, ay); clear3(bx, by);

    const cities = [
        { x: ax, y: ay, owner: 0, cap: true, level: 1 },
        { x: bx, y: by, owner: 1, cap: true, level: 1 },
    ];

    // desa netral (tanpa penjaga — langsung diinjak untuk direbut)
    let tries = 0;
    while (cities.length < 2 + sz.villages && tries++ < 400) {
        const x = ri(w), y = ri(h);
        if (!isPassable(g[y][x])) continue;
        let ok = true;
        for (const c of cities) {
            const d = dist(x, y, c.x, c.y);
            if (d < (c.cap ? 3 : 2)) { ok = false; break; }
        }
        if (!ok) continue;
        g[y][x] = ".";
        cities.push({ x, y, owner: -1, cap: false, level: 1 });
    }

    const cityHere = (x, y) => cities.some((c) => c.x === x && c.y === y);
    const scatter = (ch, n) => {
        let t = 0;
        while (n > 0 && t++ < 400) {
            const x = ri(w), y = ri(h);
            if (g[y][x] === "." && !cityHere(x, y)) { g[y][x] = ch; n--; }
        }
    };
    scatter("F", Math.round((w * h) / 26) + 2);
    scatter("R", Math.max(2, Math.round((w * h) / 50)));

    // jamin konektivitas: BFS dari ibu kota A, bor jalur L bila ada yang terputus
    const reachableFrom = (sx, sy) => {
        const seen = Array.from({ length: h }, () => Array(w).fill(false));
        seen[sy][sx] = true;
        const q = [[sx, sy]];
        while (q.length) {
            const [x, y] = q.shift();
            for (const d of DIRS4) {
                const nx = x + d[0], ny = y + d[1];
                if (!inB(nx, ny) || seen[ny][nx] || !isPassable(g[ny][nx])) continue;
                seen[ny][nx] = true; q.push([nx, ny]);
            }
        }
        return seen;
    };
    const carve = (cx, cy) => {
        let x = cx, y = cy;
        while (x !== ax) { if (!isPassable(g[y][x])) g[y][x] = "."; x += Math.sign(ax - x); }
        while (y !== ay) { if (!isPassable(g[y][x])) g[y][x] = "."; y += Math.sign(ay - y); }
    };
    for (let pass = 0; pass < 3; pass++) {
        const seen = reachableFrom(ax, ay);
        let fixed = true;
        for (const c of cities) if (!seen[c.y][c.x]) { carve(c.x, c.y); fixed = false; }
        if (fixed) break;
    }

    // nama kota (kocok ber-seed)
    const pool = CITY_NAMES.slice();
    for (let i = pool.length - 1; i > 0; i--) {
        const j = ri(i + 1); const t = pool[i]; pool[i] = pool[j]; pool[j] = t;
    }
    cities.forEach((c, i) => { c.id = i + 1; c.name = pool[i % pool.length]; });

    return { w, h, rows: g.map((r) => r.join("")), cities };
}

/* ================= mekanik inti (murni, bekerja pada objek state) ================= */

const zeros = (w, h) => Array.from({ length: h }, () => "0".repeat(w));
const pushLog = (st, msg) => { st.log.unshift(msg); st.log = st.log.slice(0, 8); };
const unitAt = (st, x, y) => st.units.find((u) => u.x === x && u.y === y) || null;
const unitById = (st, id) => st.units.find((u) => u.id === id) || null;
const cityAt = (st, x, y) => st.cities.find((c) => c.x === x && c.y === y) || null;
const isExplored = (st, slot, x, y) => st.explored[slot][y][x] === "1";
const incomeOf = (st, slot) =>
    st.cities.filter((c) => c.owner === slot).reduce((s, c) => s + c.level, 0) + TRIBES[st.tribes[slot]].income;
const unitCostFor = (st, slot, type) => Math.max(1, UNITS[type].cost - TRIBES[st.tribes[slot]].discount);

function setChar(rows, x, y, ch) {
    rows[y] = rows[y].slice(0, x) + ch + rows[y].slice(x + 1);
}
function reveal(st, slot, x, y, r) {
    const rows = st.explored[slot].slice();
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (Math.abs(dx) + Math.abs(dy) > r) continue;
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= st.w || ny >= st.h) continue;
        rows[ny] = rows[ny].slice(0, nx) + "1" + rows[ny].slice(nx + 1);
    }
    st.explored[slot] = rows;
}
function mkUnit(st, owner, type, x, y) {
    return { id: st.nextId++, owner, t: type, x, y, hp: UNITS[type].hp, moved: false, attacked: false };
}
function spawnSpot(st, c) {
    if (!unitAt(st, c.x, c.y)) return { x: c.x, y: c.y };
    for (const d of DIRS8) {
        const nx = c.x + d[0], ny = c.y + d[1];
        if (nx < 0 || ny < 0 || nx >= st.w || ny >= st.h) continue;
        if (isPassable(st.rows[ny][nx]) && !unitAt(st, nx, ny)) return { x: nx, y: ny };
    }
    return null;
}
function reachableTiles(st, u) {
    const mv = UNITS[u.t].move;
    const seen = Array.from({ length: st.h }, () => Array(st.w).fill(false));
    seen[u.y][u.x] = true;
    const q = [[u.x, u.y, 0]];
    const out = [];
    while (q.length) {
        const [x, y, d] = q.shift();
        if (d >= mv) continue;
        for (const dir of DIRS4) {
            const nx = x + dir[0], ny = y + dir[1];
            if (nx < 0 || ny < 0 || nx >= st.w || ny >= st.h || seen[ny][nx]) continue;
            if (!isPassable(st.rows[ny][nx])) continue;
            const occ = unitAt(st, nx, ny);
            if (occ && occ.owner !== u.owner) continue; // boleh lewat kawan, tak boleh lewat lawan
            seen[ny][nx] = true;
            if (!occ) out.push({ x: nx, y: ny });
            q.push([nx, ny, d + 1]);
        }
    }
    return out;
}
function previewDamage(st, a, d) {
    const A = UNITS[a.t], D = UNITS[d.t];
    const af = A.atk * (a.hp / A.hp);
    const df = D.def * (d.hp / D.hp) * (st.rows[d.y][d.x] === "f" ? 1.5 : 1);
    const tot = af + df || 1;
    return {
        hit: Math.max(1, Math.round((af / tot) * A.atk * ATK_MULT)),
        back: Math.round((df / tot) * D.def * ATK_MULT),
    };
}
function removeUnit(st, u) { st.units = st.units.filter((x) => x.id !== u.id); }

function capture(st, c, slot) {
    c.owner = slot;
    pushLog(st, `${slotName(slot)} merebut ${c.name}!`);
    if (c.cap) {
        st.phase = "over";
        st.winner = slot;
        st.reason = `Ibu kota ${slotName(1 - slot)} jatuh pada giliran ${st.turn}.`;
    }
}
function doMove(st, u, x, y) {
    u.x = x; u.y = y; u.moved = true;
    const ch = st.rows[y][x];
    if (ch === "F" || ch === "R") {
        setChar(st.rows, x, y, ".");
        const gain = ch === "F" ? FRUIT_STARS : RUINS_STARS;
        st.stars[u.owner] += gain;
        pushLog(st, `${slotName(u.owner)} mengambil ${ch === "F" ? "buah" : "reruntuhan"} +${gain}bintang.`);
    }
    const c = cityAt(st, x, y);
    if (c && c.owner !== u.owner && !unitAt(st, x, y)) capture(st, c, u.owner);
    reveal(st, u.owner, x, y, REVEAL);
    checkObjective(st);
}
function doAttack(st, a, d) {
    const A = UNITS[a.t], D = UNITS[d.t];
    const { hit, back } = previewDamage(st, a, d);
    a.attacked = true; a.moved = true;
    d.hp -= hit;
    pushLog(st, `${A.label} ${slotName(a.owner)} menyerang ${D.label} (-${hit}).`);
    if (d.hp <= 0) {
        removeUnit(st, d);
        pushLog(st, `${D.label} ${slotName(d.owner)} gugur.`);
    } else if (dist(a.x, a.y, d.x, d.y) <= D.range && back > 0) {
        a.hp -= back;
        pushLog(st, `Balasan! ${A.label} ${slotName(a.owner)} -${back}.`);
        if (a.hp <= 0) { removeUnit(st, a); pushLog(st, `${A.label} ${slotName(a.owner)} gugur.`); }
    }
    checkObjective(st);
}
function beginTurn(st, slot) {
    const inc = incomeOf(st, slot);
    st.stars[slot] += inc;
    for (const u of st.units) if (u.owner === slot) { u.moved = false; u.attacked = false; }
    pushLog(st, `Giliran ${slotName(slot)}: +${inc}bintang dari kota.`);
}
function endTurnFor(st) {
    st.active = 1 - st.active;
    if (st.active === st.first) st.turn++;
    beginTurn(st, st.active);
    checkObjective(st);
}

function newState({ seed, size, mode, tribes, slotOf, first, levelNum = 0, levelName = "", objective = { type: "capture_capital" }, turnLimit = 0, bonusStars = 0, ai = { aggr: 1, train: 1, techRush: false }, endless = false }) {
    const m = generateMap(seed, size);
    const st = {
        v: 2, mode, seed, size,
        levelNum, levelName, objective, turnLimit, bonusStars, ai, endless,
        w: m.w, h: m.h, rows: m.rows, cities: m.cities,
        units: [], nextId: 1,
        stars: [START_STARS + TRIBES[tribes[0]].start + bonusStars, START_STARS + TRIBES[tribes[1]].start],
        techs: [{}, {}],
        explored: [zeros(m.w, m.h), zeros(m.w, m.h)],
        tribes, slotOf, first, active: first,
        turn: 1, phase: "playing", winner: null, reason: "",
        log: [],
    };
    for (const c of st.cities) {
        if (!c.cap) continue;
        st.units.push(mkUnit(st, c.owner, "warrior", c.x, c.y));
        reveal(st, c.owner, c.x, c.y, REVEAL);
    }
    pushLog(st, `Level ${levelNum || "?"}: ${levelName || "Skenario"}.`);
    pushLog(st, `Target: ${objectiveShort(objective)}.`);
    pushLog(st, `Undian koin: ${slotName(first)} jalan lebih dulu.`);
    beginTurn(st, first);
    return st;
}

/* Firebase kadang menghapus array/objek kosong — pulihkan bentuk state. */
function normState(s) {
    if (!s) return null;
    s.units = s.units || [];
    s.cities = s.cities || [];
    s.rows = s.rows || [];
    s.log = s.log || [];
    s.stars = s.stars || [0, 0];
    s.tribes = s.tribes || ["imperius", "bardur"];
    s.slotOf = s.slotOf || [0, 1];
    s.techs = [0, 1].map((i) => (s.techs && s.techs[i]) || {});
    s.explored = [0, 1].map((i) => {
        const arr = (s.explored && s.explored[i]) || null;
        if (!arr) return zeros(s.w, s.h);
        return Array.from({ length: s.h }, (_, y) => String(arr[y] || "0".repeat(s.w)));
    });
    s.objective = s.objective || { type: "capture_capital" };
    s.ai = s.ai || { aggr: 1, train: 1, techRush: false };
    s.levelNum = s.levelNum || 0;
    s.levelName = s.levelName || "";
    s.turnLimit = s.turnLimit || 0;
    s.bonusStars = s.bonusStars || 0;
    s.endless = !!s.endless;
    return s;
}

function myCityCount(st, slot) { return st.cities.filter((c) => c.owner === slot).length; }

function checkObjective(st) {
    if (!st || st.phase !== "playing") return;
    // Campaign objectives are defined for AI mode (player=slot0, bot=slot1).
    // Online mode keeps default capital-capture rules handled by capture().
    if (st.mode === "online") return;
    const me = 0, foe = 1;
    const obj = st.objective || { type: "capture_capital" };
    const myCities = myCityCount(st, me);
    const foeUnits = st.units.filter((u) => u.owner === foe).length;
    const foeCities = myCityCount(st, foe);
    const myUnits = st.units.filter((u) => u.owner === me).length;

    // Win conditions by objective
    if (obj.type === "capture_cities") {
        if (myCities >= (obj.count || 2)) { st.phase = "over"; st.winner = me; st.reason = `Kamu menguasai ${myCities} kota (target ${obj.count}).`; return; }
    } else if (obj.type === "survive_turns") {
        if (st.turn > (obj.turns || 20)) { st.phase = "over"; st.winner = me; st.reason = `Bertahan sampai giliran ${obj.turns}. Target tercapai!`; return; }
    } else if (obj.type === "eliminate_units") {
        if (foeUnits === 0) { st.phase = "over"; st.winner = me; st.reason = foeCities === 0 ? "Semua pasukan dan kota lawan tumbang." : "Semua unit lawan dieliminasi."; return; }
    }

    // Turn limit loss (unless survive_turns which is handled above)
    if (st.turnLimit > 0 && st.turn > st.turnLimit) {
        if (obj.type === "survive_turns") {
            st.phase = "over"; st.winner = me; st.reason = `Bertahan sampai giliran ${obj.turns || st.turnLimit}.`; return;
        }
        st.phase = "over"; st.winner = foe; st.reason = `Batas ${st.turnLimit} giliran terlewati.`; return;
    }

    // Loss: player wiped out
    if (myUnits === 0 && myCities === 0) { st.phase = "over"; st.winner = foe; st.reason = "Semua unit dan kotamu hilang."; return; }
}

/* ================= Bot sederhana (mode AI, slot 1) ================= */

function runBot(st) {
    const me = 1, foe = 0;
    const ai = st.ai || { aggr: 1, train: 1, techRush: false };
    const aggr = clamp(ai.aggr ?? 1, 0, 2);
    const trainPace = clamp(ai.train ?? 1, 0, 2);
    const techRush = !!ai.techRush;
    const reserve = techRush ? 0 : (aggr === 0 ? 3 : 2);
    const trainReserve = trainPace === 0 ? 3 : trainPace === 1 ? 1 : 0;

    // riset satu teknologi per giliran
    const techOrder = techRush ? ["riding", "smithery", "archery", "farming"] : ["riding", "archery", "smithery", "farming"];
    for (const k of techOrder) {
        if (!st.techs[me][k] && st.stars[me] >= TECHS[k].cost + reserve) {
            st.techs[me][k] = true; st.stars[me] -= TECHS[k].cost;
            pushLog(st, `${slotName(me)} meriset ${TECHS[k].label}.`);
            break;
        }
    }
    // latih unit di kota
    const myCities = st.cities.filter((c) => c.owner === me);
    const limit = myCities.length * (trainPace === 0 ? 2 : trainPace === 1 ? 3 : 4) + (aggr >= 1 ? 1 : 0);
    const trainOrder = aggr === 0 ? ["warrior", "archer", "rider", "swordsman"] : ["swordsman", "rider", "archer", "warrior"];
    for (const c of myCities) {
        if (st.units.filter((u) => u.owner === me).length >= limit) break;
        const type = trainOrder.find((t) => (!UNITS[t].tech || st.techs[me][UNITS[t].tech]) && st.stars[me] >= unitCostFor(st, me, t) + trainReserve);
        if (!type) continue;
        const sp = spawnSpot(st, c);
        if (!sp) continue;
        st.stars[me] -= unitCostFor(st, me, type);
        const u = mkUnit(st, me, type, sp.x, sp.y);
        u.moved = u.attacked = true; // siap giliran depan
        pushLog(st, `${slotName(me)} melatih ${UNITS[type].label} di ${c.name}.`);
    }
    // workshop ibu kota
    if (st.techs[me].farming) {
        const cap = myCities.find((c) => c.cap);
        const wsReserve = aggr >= 2 ? 1 : 3;
        if (cap && cap.level < MAX_LEVEL && st.stars[me] >= WORKSHOP_COST + wsReserve) {
            st.stars[me] -= WORKSHOP_COST; cap.level++;
            pushLog(st, `${cap.name} tumbuh ke level ${cap.level}.`);
        }
    }
    // aksi unit
    const pickTarget = (u) => {
        const ts = st.units.filter((f) => f.owner === foe && dist(u.x, u.y, f.x, f.y) <= UNITS[u.t].range);
        ts.sort((a, b) => {
            const ka = previewDamage(st, u, a).hit >= a.hp ? 0 : 1;
            const kb = previewDamage(st, u, b).hit >= b.hp ? 0 : 1;
            return ka - kb || a.hp - b.hp;
        });
        return ts[0] || null;
    };
    for (const u of st.units.filter((x) => x.owner === me)) {
        if (st.phase !== "playing") return;
        if (u.hp <= 0 || u.attacked) continue;
        const t0 = pickTarget(u);
        if (t0) { doAttack(st, u, t0); continue; }
        const foes = st.units.filter((f) => f.owner === foe);
        const myCap = st.cities.find((c) => c.cap && c.owner === me);
        const goals = st.cities.filter((c) => c.owner !== me).map((c) => ({ x: c.x, y: c.y, w: c.cap ? 3 : 2 }))
            .concat(foes.map((f) => ({ x: f.x, y: f.y, w: 1 })));
        // passive AI: also weigh defending own capital
        if (aggr === 0 && myCap) goals.push({ x: myCap.x, y: myCap.y, w: 1.5 });
        if (!goals.length) continue;
        const gd = (x, y) => {
            let best = Infinity;
            for (const g of goals) { const d = dist(x, y, g.x, g.y) - (g.w || 0) * 0.2; if (d < best) best = d; }
            return best;
        };
        let best = null, bestScore = -gd(u.x, u.y) * 2;
        for (const p of reachableTiles(st, u)) {
            let sc = -gd(p.x, p.y) * 2;
            const c = cityAt(st, p.x, p.y);
            if (c && c.owner !== me && !unitAt(st, p.x, p.y)) sc += 100 + (c.cap ? 60 : 0);
            for (const f of foes) {
                if (dist(p.x, p.y, f.x, f.y) <= UNITS[u.t].range) {
                    sc += aggr >= 2 ? 45 : 30;
                    if (previewDamage(st, u, f).hit >= f.hp) sc += 50;
                }
            }
            // passive: avoid overextending far from own cities
            if (aggr === 0 && myCap && dist(p.x, p.y, myCap.x, myCap.y) > 6) sc -= 8;
            if (sc > bestScore + 0.01) { bestScore = sc; best = p; }
        }
        // passive AI sometimes holds position
        if (aggr === 0 && best && bestScore < -gd(u.x, u.y) * 2 + 2 && t0 == null) { /* hold */ }
        else if (best) {
            doMove(st, u, best.x, best.y);
            if (st.phase !== "playing") return;
            if (!u.attacked) { const t2 = pickTarget(u); if (t2) doAttack(st, u, t2); }
        }
    }
}

/* ================= mount ================= */

export function mount(root, context = {}) {
    ensureGameStyle(META.id, GAME_CSS);
    const { mode = "ai", room = null, playerName = "Player", onExit = () => { } } = context;
    const online = mode === "room" && Boolean(room);
    const playerIndex = online && !room.isHost ? 1 : 0; // indeks koneksi: host=0, guest=1
    let roomData = room?.room || null;

    let state = null;
    let sel = null;                 // {kind:'unit',id} | {kind:'city',x,y}
    let cursor = { x: 1, y: 1 };    // kursor keyboard
    let showCursor = false;
    let zoomIdx = 0;
    let modalKind = null, modalData = null, modalLocked = false, lastModalView = null;
    let helpOpen = false, cheatsOpen = false, paused = false;
    let pauseAt = 0, timeShift = 0;   // penanda waktu di-geser saat resume dari jeda
    let overShown = false, lastActive = null, lastKey = "";
    let toastTimer = null, toastDue = 0, toastRemain = 0, pan = null, dragSuppress = false, mounted = true;
    let campaign = loadCampaign();
    let currentLevelNum = campaign.selected || 1;

    let seenHelp = true;
    try { seenHelp = localStorage.getItem("polyTribesHelpSeen") === "1"; } catch (_) { seenHelp = true; }
    if (!seenHelp) {
        helpOpen = true;
        try { localStorage.setItem("polyTribesHelpSeen", "1"); } catch (_) { /* storage blocked */ }
    }

    const $ = (s) => root.querySelector(s);
    const now = () => Date.now() - timeShift;
    const overlayOpen = () => helpOpen || cheatsOpen || paused || !!modalKind;
    const mySlot = () => (online && state ? state.slotOf[playerIndex] : 0);
    const myTurn = () => !!state && state.phase === "playing" && state.active === mySlot();

    /* ---------------- shell (UI kit): HUD + board + overlays ---------------- */
    const ui = createGameShell(root, {
      prefix: "pt",
      dataKey: "pt",
      boardClass: "pt-board",
      category: context.category || META.category,
      hud: {
        hiddenChips: ["gold", "score", "best"],
        values: { turn: "0" },
      },
      info: [
        { raw: '<span class="gui-chip">Bintang <b data-hud="stars">0</b> <i data-hud="income"></i></span>' },
        { raw: '<span class="gui-chip"><i class="pt-dot" data-hud="dot"></i><span data-hud="who">Siap</span></span>' },
        { raw: '<span class="gui-chip" data-el="selbar">Pilih suku dan ukuran peta.</span>' },
        { raw: '<span class="gui-chip" data-el="ticker"></span>' },
      ],
      controls: [
        { label: "Tech", icon: "bookOpen", attrs: ' data-act="tech" title="Teknologi (T)"' },
        { label: "City", icon: "home", attrs: ' data-act="city" title="Kota (K)"' },
        { label: "Next", icon: "refresh", attrs: ' data-act="nextunit" title="Unit berikutnya (N)"' },
        { label: "End", icon: "arrowRight", attrs: ' data-act="end" data-el="endbtn" title="Akhiri giliran (E)"', variant: "primary" },
        { label: "Menu", icon: "menu", attrs: ' data-act="menu" title="Menu (M)"' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          const mapwrap = mk("div", { class: "pt-mapwrap", "data-el": "mapwrap" }, board);
          mk("svg", { "data-el": "svg", role: "img", "aria-label": "Peta Poly Tribes" }, mapwrap);
          const zoom = mk("div", { class: "pt-zoom" }, board);
          const zoomBtn = (act, d, label) => {
            const btn = mk("button", { class: "gui-btn", type: "button", "data-act": act, "aria-label": label, title: label }, zoom);
            const svg = mk("svg", { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": "2.2", "stroke-linecap": "round", "stroke-linejoin": "round" }, btn);
            mk("path", { d }, svg);
          };
          zoomBtn("zoomin", "M12 5v14M5 12h14", "Perbesar");
          zoomBtn("zoomout", "M5 12h14", "Perkecil");
          zoomBtn("nextunit", "M20 11a8 8 0 1 0-2 6M20 5v6h-6", "Unit berikutnya");
          return {};
        },
      },
      overlays: {
        help: {
          title: "Cara Bermain",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Tujuan", paragraphs: [
              "Campaign 100 level handcrafted, lalu endless dari level 101+. Setiap level punya target objektif (rebut ibu kota, kuasai kota, bertahan, atau eliminasi).",
              "Rebut ibu kota lawan (bendera). Kamu kalah jika ibu kotamu direbut atau batas giliran habis (sesuai level).",
            ] },
            { title: "Alur giliran", items: [
              "Awal giliran: bintang otomatis masuk dari kota (level kota = bintang/giliran).",
              "Pilih unit \u2192 ketuk titik putih untuk bergerak, lingkaran merah untuk menyerang.",
              "Unit boleh bergerak lalu menyerang. Menyerang mengakhiri aksi unit.",
              "Tekan Akhiri Giliran bila selesai.",
            ] },
            { title: "Bintang & kota", items: [
              "Injak buah (+" + FRUIT_STARS + " bintang) atau reruntuhan (+" + RUINS_STARS + " bintang) \u2014 otomatis diambil.",
              "Injak desa/kota kosong untuk merebutnya. Desa netral tanpa penjaga.",
              "Buka Kota untuk melatih unit (siap giliran depan) atau membangun Workshop (+1 level, maks " + MAX_LEVEL + ").",
              "Buka Teknologi untuk membuka unit baru & Workshop.",
            ] },
            { title: "Bertempur", items: [
              "Unit luka menyerang lebih lemah. Hutan memberi bonus pertahanan \u00d71.5.",
              "Penyintas membalas jika penyerang dalam jangkauannya \u2014 Pemanah (jarak 2) bisa menyerang tanpa dibalas.",
              "Kabut perang terbuka di sekitar unit & kotamu.",
            ] },
            { title: "Kontrol desktop", items: [
              '<span class="gui-kbd">Klik</span> pilih/aksi \u00b7 <span class="gui-kbd">Klik kanan</span>/<span class="gui-kbd">Esc</span> batal pilih',
              '<span class="gui-kbd">WASD</span>/<span class="gui-kbd">Panah</span> kursor \u00b7 <span class="gui-kbd">Enter</span>/<span class="gui-kbd">Spasi</span> aksi',
              '<span class="gui-kbd">N</span> unit berikutnya \u00b7 <span class="gui-kbd">E</span> akhiri giliran \u00b7 <span class="gui-kbd">T</span> teknologi \u00b7 <span class="gui-kbd">K</span> kota',
              '<span class="gui-kbd">H</span> bantuan \u00b7 <span class="gui-kbd">C</span> cheat \u00b7 <span class="gui-kbd">P</span> jeda \u00b7 <span class="gui-kbd">R</span> ulang',
              '<span class="gui-kbd">+</span>/<span class="gui-kbd">\u2212</span> zoom \u00b7 <span class="gui-kbd">Ctrl+scroll</span> zoom \u00b7 seret peta saat zoom',
            ] },
            { title: "Kontrol mobile", items: [
              "Ketuk unit \u2192 ketuk titik/lingkaran. Tombol di bar atas untuk Teknologi, Kota, Unit, dan Giliran.",
              "Tombol + / \u2212 untuk zoom, ikut putar untuk lompat ke unit berikutnya. Geser peta dengan jari saat zoom.",
            ] },
          ],
          note: "Tekan H untuk membuka panduan ini lagi",
          primary: "Mengerti", primaryAction: "help-close",
        },
        cheat: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "cheatclose",
          note: "Hanya tersedia di mode vs Bot",
          cardActions: [
            { key: "act", value: "cheat", label: "+25 Bintang", attrs: ' data-kind="stars"' },
            { key: "act", value: "cheat", label: "Buka seluruh peta", attrs: ' data-kind="reveal"' },
            { key: "act", value: "cheat", label: "Segarkan unit", attrs: ' data-kind="refresh"' },
            { key: "act", value: "cheat", label: "Kota naik level", attrs: ' data-kind="level"' },
            { key: "act", value: "cheat", label: "Petir ke lawan", attrs: ' data-kind="smite"' },
          ],
        },
        pause: { title: "Paused", primary: "Resume", primaryAction: "resume" },
        setup: { title: "", body: '<div data-modal-body="setup"></div>' },
        tech: { title: "", body: '<div data-modal-body="tech"></div>' },
        city: { title: "", body: '<div data-modal-body="city"></div>' },
        menu: { title: "", body: '<div data-modal-body="menu"></div>' },
        over: { title: "", body: '<div data-modal-body="over"></div>' },
        wait: { title: "Menunggu", body: "<p>Permainan belum dimulai.</p>" },
      },
      onBuild(ui) {
        ui.mk("div", { class: "pt-toast", "data-el": "toast", hidden: "" }, ui.app);
      },
    });
    root.querySelectorAll("[data-ui-action]").forEach((b) => { b.dataset.act = b.dataset.uiAction; });

    const app = $("[data-pt]");
    const svg = $('[data-el="svg"]');
    const wrap = $('[data-el="mapwrap"]');
    const ticker = $('[data-el="ticker"]');
    const selbar = $('[data-el="selbar"]');
    const toastEl = $('[data-el="toast"]');
    const endBtn = $('[data-el="endbtn"]');
    const cheatBtn = $("[data-cheats]");
    const pauseBtn = $("[data-pause]");
    const hud = {
        stars: $('[data-hud="stars"]'), income: $('[data-hud="income"]'),
        turn: $('[data-hud="turn"]'), who: $('[data-hud="who"]'), dot: $('[data-hud="dot"]'),
    };
    cheatBtn.hidden = online;

    /* ---------------- util UI ---------------- */

    function toast(msg) {
        toastEl.textContent = msg;
        toastEl.hidden = false;
        clearTimeout(toastTimer);
        toastRemain = 2400; toastDue = now() + toastRemain;
        if (!paused) toastTimer = setTimeout(() => { toastEl.hidden = true; toastTimer = null; }, toastRemain);
    }
    function armToast(ms) {
        clearTimeout(toastTimer);
        toastRemain = ms; toastDue = now() + ms;
        toastTimer = setTimeout(() => { toastEl.hidden = true; toastTimer = null; }, ms);
    }
    function activeView() {
        if (helpOpen) return "help";
        if (cheatsOpen) return "cheat";
        if (paused) return "pause";
        return modalKind;
    }
    function renderModalHtml(force) {
        const view = activeView();
        const names = ["help", "cheat", "pause", "setup", "tech", "city", "menu", "over", "wait"];
        for (const name of names) {
            const node = $(`[data-ov="${name}"]`);
            if (node) node.hidden = name !== view;
        }
        if (!view) { lastModalView = null; return; }
        if (view === "help" || view === "cheat" || view === "pause" || view === "wait") { lastModalView = view; return; }
        const bodyEl = $(`[data-modal-body="${view}"]`);
        if (bodyEl && (force || view !== lastModalView || ["tech", "city", "menu"].includes(view))) {
            bodyEl.innerHTML = '<div class="pt-modal-scroll">' + buildModal(view) + "</div>";
            lastModalView = view;
        }
    }
    function openModal(kind, data = {}) {
        modalKind = kind; modalData = data; modalLocked = !!data.locked;
        renderModalHtml(true);
    }
    function clearOverlays() {
        helpOpen = false; cheatsOpen = false;
        if (paused) {
            timeShift += Date.now() - pauseAt;
            pauseAt = 0; paused = false;
            if (toastRemain > 0) armToast(toastRemain);
            else toastRemain = 0;
        }
        modalKind = null; modalData = null; modalLocked = false;
    }
    function closeModal(force) {
        if (force) { clearOverlays(); render(); return; }
        if (modalLocked) return;
        if (helpOpen) { helpOpen = false; render(); return; }
        if (cheatsOpen) { cheatsOpen = false; render(); return; }
        if (paused) { togglePause(false); return; }
        modalKind = null; modalData = null; modalLocked = false;
        render();
    }
    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatsOpen = false;
        render();
    }
    function toggleCheats(on) {
        if (online || paused || !state) return;
        cheatsOpen = typeof on === "boolean" ? on : !cheatsOpen;
        if (cheatsOpen) helpOpen = false;
        render();
    }
    /* Jeda: hentikan bot/timer dan geser penanda Date.now() saat resume. */
    function togglePause(on) {
        if (online || !state) return;
        const next = typeof on === "boolean" ? on : !paused;
        if (next === paused) return;
        if (next) {
            pauseAt = Date.now();
            toastRemain = Math.max(0, toastDue - now());
            clearTimeout(toastTimer); toastTimer = null;
            cheatsOpen = false;
            paused = true;
        } else {
            timeShift += Date.now() - pauseAt;
            pauseAt = 0;
            paused = false;
            if (toastRemain > 0) armToast(toastRemain);
            else toastRemain = 0;
        }
        render();
    }
    function forceCloseAll() {
        clearOverlays();
        render();
    }
    function restartGame() {
        forceCloseAll();
        if (online) { if (room.isHost) submitAction({ type: "rematch" }); }
        else { openModal("setup", { locked: true }); }
        render();
    }
    function setZoom(i) {
        zoomIdx = clamp(i, 0, ZOOMS.length - 1);
        svg.style.width = ZOOMS[zoomIdx] * 100 + "%";
    }
    function centerOn(x, y) {
        if (!state) return;
        const vw = state.w * CELL + PAD * 2;
        const scale = svg.getBoundingClientRect().width / vw || 1;
        wrap.scrollTo({
            left: (PAD + x * CELL + CELL / 2) * scale - wrap.clientWidth / 2,
            top: (PAD + y * CELL + CELL / 2) * scale - wrap.clientHeight / 2,
            behavior: "smooth",
        });
    }

    /* ---------------- alur state ---------------- */

    function adoptState() {
        if (!state) return;
        const cap = state.cities.find((c) => c.cap && c.owner === mySlot());
        if (cap) cursor = { x: cap.x, y: cap.y };
        sel = null; overShown = false; lastActive = state.active;
    }
    function publish() {
        render();
        if (online && room.isHost && state) room.publishState(state).catch(console.warn);
    }
    function submitAction(action) {
        if (paused || helpOpen) return;
        if (cheatsOpen && action.type !== "cheat") return;
        if (online && !room.isHost) { room.sendAction(action).catch(console.warn); return; }
        applyAction(action, playerIndex);
    }
    function afterPlayerAction() {
        if (paused || helpOpen || cheatsOpen) return;
        // selesaikan giliran bot secara sinkron (mode AI)
        if (!online && state && state.phase === "playing" && state.active === 1) {
            runBot(state);
            if (state.phase === "playing") endTurnFor(state);
        }
        publish();
    }

    function applyAction(action, actorConn) {
        if (!state || !action) return;
        if (paused || helpOpen) return;
        if (cheatsOpen && action.type !== "cheat") return;
        if (action.type === "rematch") {
            if (online && actorConn !== 0) return; // hanya host
            startOnline(true);
            return;
        }
        if (state.phase !== "playing") return;
        if (action.type === "cheat") {
            if (online) return;
            doCheat(action.kind);
            publish();
            return;
        }
        const slot = online ? state.slotOf[actorConn] : 0;
        if (slot !== state.active) return; // bukan giliranmu

        switch (action.type) {
            case "move": {
                const u = unitById(state, action.unitId);
                if (!u || u.owner !== slot || u.moved || u.attacked) return;
                const ok = reachableTiles(state, u).some((p) => p.x === action.x && p.y === action.y);
                if (!ok) return;
                doMove(state, u, action.x, action.y);
                break;
            }
            case "attack": {
                const a = unitById(state, action.unitId);
                const d = unitById(state, action.targetId);
                if (!a || !d || a.owner !== slot || d.owner === slot || a.attacked) return;
                if (dist(a.x, a.y, d.x, d.y) > UNITS[a.t].range) return;
                if (!isExplored(state, slot, d.x, d.y)) return;
                doAttack(state, a, d);
                break;
            }
            case "train": {
                const c = cityAt(state, action.x, action.y);
                const type = action.unit;
                if (!c || c.owner !== slot || !UNITS[type]) return;
                const gate = UNITS[type].tech;
                if (gate && !state.techs[slot][gate]) return;
                const cost = unitCostFor(state, slot, type);
                if (state.stars[slot] < cost) return;
                const sp = spawnSpot(state, c);
                if (!sp) return;
                state.stars[slot] -= cost;
                const u = mkUnit(state, slot, type, sp.x, sp.y);
                u.moved = u.attacked = true;
                pushLog(state, `${slotName(slot)} melatih ${UNITS[type].label} di ${c.name} (siap giliran depan).`);
                reveal(state, slot, sp.x, sp.y, REVEAL);
                break;
            }
            case "tech": {
                const t = TECHS[action.tech];
                if (!t || state.techs[slot][action.tech] || state.stars[slot] < t.cost) return;
                state.stars[slot] -= t.cost;
                state.techs[slot][action.tech] = true;
                pushLog(state, `${slotName(slot)} meriset ${t.label}.`);
                break;
            }
            case "workshop": {
                const c = cityAt(state, action.x, action.y);
                if (!c || c.owner !== slot || !state.techs[slot].farming) return;
                if (c.level >= MAX_LEVEL || state.stars[slot] < WORKSHOP_COST) return;
                state.stars[slot] -= WORKSHOP_COST;
                c.level++;
                pushLog(state, `${c.name} tumbuh ke level ${c.level}.`);
                break;
            }
            case "end":
                endTurnFor(state);
                break;
            default:
                return;
        }
        afterPlayerAction();
    }

    function doCheat(kind) {
        const me = 0;
        if (kind === "stars") { state.stars[me] += 25; pushLog(state, "Cheat: +25 bintang."); }
        else if (kind === "reveal") { state.explored[me] = Array.from({ length: state.h }, () => "1".repeat(state.w)); pushLog(state, "Cheat: seluruh peta terbuka."); }
        else if (kind === "refresh") { for (const u of state.units) if (u.owner === me) { u.moved = false; u.attacked = false; } pushLog(state, "Cheat: semua unit siap lagi."); }
        else if (kind === "level") { for (const c of state.cities) if (c.owner === me) c.level = Math.min(MAX_LEVEL, c.level + 1); pushLog(state, "Cheat: semua kotamu naik level."); }
        else if (kind === "smite") {
            for (const u of state.units) if (u.owner === 1) u.hp -= 10;
            state.units = state.units.filter((u) => u.hp > 0);
            pushLog(state, "Cheat: petir menyambar semua unit lawan (-10 HP).");
        }
    }

    /* ---------------- mulai permainan ---------------- */

    function startCampaignLevel(levelNum) {
        currentLevelNum = Math.max(1, Math.floor(levelNum));
        const def = getLevelDef(currentLevelNum);
        state = newState({
            seed: def.seed,
            size: def.size,
            mode: "ai",
            tribes: [def.playerTribe, def.aiTribe],
            slotOf: [0, 1],
            first: def.first,
            levelNum: def.levelNum,
            levelName: def.name,
            objective: def.objective,
            turnLimit: def.turnLimit,
            bonusStars: def.bonusStars,
            ai: def.ai,
            endless: !!def.endless,
        });
        adoptState();
        lastKey = state.seed + "|" + state.levelNum;
        campaign.selected = currentLevelNum;
        saveCampaign(campaign);
        closeModal(true);
        if (state.active === 1) { runBot(state); if (state.phase === "playing") endTurnFor(state); }
        publish();
        toast(`Level ${def.levelNum}: ${def.name}`);
    }
    function startOnline(isRematch) {
        const keys = Object.keys(TRIBES);
        const i = Math.floor(Math.random() * keys.length);
        let j = Math.floor(Math.random() * (keys.length - 1));
        if (j >= i) j++;
        const tribes = [keys[i], keys[j]];
        // acak slot: koneksi host/guest dipetakan ke posisi/warna secara acak
        const slotOf = Math.random() < 0.5 ? [0, 1] : [1, 0];
        const first = Math.random() < 0.5 ? 0 : 1;
        state = newState({ seed: randomSeed(), size: "m", mode: "online", tribes, slotOf, first });
        adoptState();
        lastKey = state.seed + "|" + state.first;
        closeModal(true);
        publish();
        toast(`${isRematch ? "Rematch! " : ""}Kamu: ${slotName(mySlot())}. Undian: ${slotName(first)} duluan.`);
    }

    /* ---------------- render peta (SVG minimalis pastel) ---------------- */

    function terrainSvg(ch) {
        const base = '<rect x="-19" y="-19" width="38" height="38" rx="4" fill="#e9efdb" stroke="#00000012"/>';
        if (ch === "f") return '<rect x="-19" y="-19" width="38" height="38" rx="4" fill="#d6e4c0" stroke="#00000012"/>'
            + '<polygon points="-12,10 -4,-8 4,10" fill="#7ba368"/><polygon points="-2,12 7,-2 14,12" fill="#6a9459"/>';
        if (ch === "m") return '<rect x="-19" y="-19" width="38" height="38" rx="4" fill="#e2e5eb" stroke="#00000012"/>'
            + '<polygon points="-14,11 0,-12 14,11" fill="#a7b0bf"/><polygon points="-4,-4 0,-12 4,-4 0,0" fill="#f4f6f9"/>';
        if (ch === "w") return '<rect x="-19" y="-19" width="38" height="38" rx="4" fill="#b9d9ee" stroke="#00000012"/>'
            + '<path d="M-12 -4 q5 -4 10 0 t10 0" fill="none" stroke="#ffffffaa" stroke-width="1.6"/>'
            + '<path d="M-12 8 q5 -4 10 0 t10 0" fill="none" stroke="#ffffffaa" stroke-width="1.6"/>';
        if (ch === "F") return base
            + '<circle cx="-6" cy="-2" r="4" fill="#e26d75"/><circle cx="5" cy="-6" r="4" fill="#e26d75"/><circle cx="3" cy="6" r="4" fill="#e26d75"/>';
        if (ch === "R") return base
            + '<rect x="-13" y="-9" width="6" height="19" rx="1" fill="#cfc19b" stroke="#a99c74"/>'
            + '<rect x="5" y="-4" width="6" height="14" rx="1" fill="#cfc19b" stroke="#a99c74"/>';
        return base;
    }
    function hutSvg(c) {
        const col = COL[c.owner];
        let s = '<polygon points="-11,2 0,-11 11,2" fill="' + col + '" stroke="#22303c" stroke-width="1.6"/>'
            + '<rect x="-8" y="2" width="16" height="10" rx="1.5" fill="#d9b98c" stroke="#22303c" stroke-width="1.6"/>'
            + '<rect x="-2.5" y="6" width="5" height="6" fill="#6b4f33"/>';
        if (c.cap) s += '<line x1="0" y1="-11" x2="0" y2="-18" stroke="#22303c" stroke-width="1.6"/>'
            + '<polygon points="0,-18 8,-15.5 0,-13" fill="' + col + '" stroke="#22303c" stroke-width="1"/>';
        for (let i = 0; i < c.level; i++)
            s += '<circle cx="' + (-8 + i * 5) + '" cy="15.5" r="1.8" fill="#fff" stroke="#22303c" stroke-width="0.7"/>';
        return s;
    }
    function unitSvg(u) {
        const col = COL[u.owner], g = "#fff";
        let s = '<circle r="11" fill="' + col + '" stroke="#101826" stroke-width="2"/>';
        if (u.t === "rider") s += '<path d="M-6 -5 L-1 0 L-6 5 M1 -5 L6 0 L1 5" fill="none" stroke="' + g + '" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>';
        else if (u.t === "archer") s += '<path d="M-4 -7 Q6 0 -4 7" fill="none" stroke="' + g + '" stroke-width="2.2"/>'
            + '<line x1="-4" y1="-7" x2="-4" y2="7" stroke="' + g + '" stroke-width="1.3"/>'
            + '<line x1="-4" y1="0" x2="7" y2="0" stroke="' + g + '" stroke-width="2"/>';
        else if (u.t === "swordsman") s += '<line x1="-5" y1="-5" x2="5" y2="5" stroke="' + g + '" stroke-width="2.2" stroke-linecap="round"/>'
            + '<line x1="5" y1="-5" x2="-5" y2="5" stroke="' + g + '" stroke-width="2.2" stroke-linecap="round"/>';
        else s += '<line x1="0" y1="-7" x2="0" y2="6" stroke="' + g + '" stroke-width="2.2" stroke-linecap="round"/>'
            + '<line x1="-3" y1="-2.5" x2="3" y2="-2.5" stroke="' + g + '" stroke-width="1.6"/>';
        const max = UNITS[u.t].hp;
        if (u.hp < max) {
            const f = Math.max(0, u.hp / max);
            s += '<rect x="-10" y="-17" width="20" height="3.6" rx="1.8" fill="#0b1020" fill-opacity=".7"/>'
                + '<rect x="-10" y="-17" width="' + (20 * f).toFixed(1) + '" height="3.6" rx="1.8" fill="'
                + (f > 0.5 ? "#3ecf8e" : f > 0.25 ? "#f5b84f" : "#ff5d52") + '"/>';
        }
        return s;
    }

    function renderMap() {
        const st = state, me = mySlot();
        const VW = st.w * CELL + PAD * 2, VH = st.h * CELL + PAD * 2;
        svg.setAttribute("viewBox", `0 0 ${VW} ${VH}`);
        svg.style.width = ZOOMS[zoomIdx] * 100 + "%";

        let su = null;
        const moveSet = {}, atkSet = {};
        if (sel && sel.kind === "unit") {
            su = unitById(st, sel.id);
            if (su && su.owner === me && myTurn()) {
                if (!su.moved && !su.attacked) for (const p of reachableTiles(st, su)) moveSet[p.x + "," + p.y] = true;
                if (!su.attacked) for (const f of st.units)
                    if (f.owner !== me && isExplored(st, me, f.x, f.y) && dist(su.x, su.y, f.x, f.y) <= UNITS[su.t].range)
                        atkSet[f.x + "," + f.y] = true;
            }
        }
        let s = `<rect x="0" y="0" width="${VW}" height="${VH}" rx="10" fill="#0c1117"/>`;
        for (let y = 0; y < st.h; y++) for (let x = 0; x < st.w; x++) {
            const cx = PAD + x * CELL + CELL / 2, cy = PAD + y * CELL + CELL / 2;
            let g = `<g transform="translate(${cx},${cy})">`;
            if (!isExplored(st, me, x, y)) {
                g += '<rect x="-19" y="-19" width="38" height="38" rx="4" fill="#141a24" stroke="#ffffff08"/>';
            } else {
                g += terrainSvg(st.rows[y][x]);
                const c = cityAt(st, x, y);
                if (c) g += hutSvg(c);
                const u = unitAt(st, x, y);
                if (u) {
                    const spent = u.owner === me && u.attacked;
                    g += "<g" + (spent ? ' opacity=".55"' : "") + ">" + unitSvg(u);
                    if (su && su.id === u.id) g += '<circle class="pt-selr" r="15" fill="none" stroke="#fff" stroke-width="2.4"/>';
                    g += "</g>";
                }
                if (moveSet[x + "," + y]) g += '<circle r="4.5" fill="#fff" fill-opacity=".95" stroke="#00000040" stroke-width="1.2"/>';
                if (atkSet[x + "," + y]) g += '<circle r="15.5" fill="#ff5d5222" stroke="#ff5d52" stroke-width="2.4"/>';
            }
            if (showCursor && cursor.x === x && cursor.y === y)
                g += '<rect x="-19" y="-19" width="38" height="38" rx="4" fill="none" stroke="#f5b84f" stroke-width="2" stroke-dasharray="4 3"/>';
            g += "</g>";
            s += g;
        }
        for (let y = 0; y < st.h; y++) for (let x = 0; x < st.w; x++)
            s += `<rect class="pt-hit" data-x="${x}" data-y="${y}" x="${PAD + x * CELL}" y="${PAD + y * CELL}" width="${CELL}" height="${CELL}"/>`;
        svg.innerHTML = s;
    }

    /* ---------------- render panel & HUD ---------------- */

    function renderSelbar() {
        if (!state) {
            selbar.textContent = online ? "Menunggu permainan dari host…" : "Pilih suku & ukuran peta.";
            return;
        }
        const me = mySlot();
        if (sel && sel.kind === "unit") {
            const u = unitById(state, sel.id);
            if (u) {
                const U = UNITS[u.t];
                const mine = u.owner === me;
                const status = !mine ? (online ? "Lawan" : "Bot")
                    : u.attacked ? "Sudah bertindak" : u.moved ? "Bisa menyerang" : myTurn() ? "Siap" : "Menunggu giliran";
                selbar.textContent = `${U.label} ${slotName(u.owner)} · HP ${u.hp}/${U.hp} · ATK ${U.atk} DEF ${U.def} · ${status}`;
                return;
            }
        } else if (sel && sel.kind === "city") {
            const c = cityAt(state, sel.x, sel.y);
            if (c) {
                const own = c.owner === me;
                selbar.textContent = `${c.name}${c.cap ? " ★" : ""} · L${c.level} · +${c.level}bintang · ${own ? "Milikmu" : c.owner === -1 ? "Netral" : "Milik lawan"}`;
                return;
            }
        }
        const nc = state.cities.filter((c) => c.owner === me).length;
        const nu = state.units.filter((u) => u.owner === me).length;
        selbar.textContent = `Kamu: ${slotName(me)} (${TRIBES[state.tribes[me]].label}) · Kota ${nc} · Unit ${nu}`;
    }

    function renderHud() {
        app.classList.toggle("paused", paused);
        ui.setButton("pause", { icon: paused ? "play" : "pause" });
        const plabel = pauseBtn.querySelector(".gui-btn-label");
        if (plabel) plabel.textContent = paused ? "Resume" : "Pause";
        pauseBtn.setAttribute("aria-label", paused ? "Resume" : "Pause");
        pauseBtn.disabled = online || !state;
        if (!state) {
            hud.stars.textContent = "0"; hud.income.textContent = ""; hud.turn.textContent = "0";
            hud.who.textContent = online ? "Menunggu…" : "Siap"; hud.dot.style.background = "#556";
            endBtn.disabled = true;
            ticker.textContent = online ? "Menunggu state dari host…" : "Pilih level campaign untuk mulai.";
            return;
        }
        const me = mySlot();
        hud.stars.textContent = String(state.stars[me]);
        hud.income.textContent = `+${incomeOf(state, me)}/gil`;
        hud.turn.textContent = String(state.turn);
        hud.dot.style.background = COL[state.active];
        const lvlPrefix = state.levelNum ? `L${state.levelNum}${state.endless ? "+" : ""} • ` : "";
        hud.who.textContent = state.phase === "over" ? "Selesai"
            : myTurn() ? `${lvlPrefix}Giliranmu` : `${lvlPrefix}${online ? "Giliran lawan…" : "Giliran Bot…"}`;
        const ready = state.units.filter((u) => u.owner === me && !u.attacked).length;
        const endLabel = endBtn.querySelector(".gui-btn-label");
        if (endLabel) endLabel.textContent = myTurn() ? `End (${ready})` : "End";
        endBtn.setAttribute("aria-label", myTurn() ? `Akhiri giliran (${ready} unit siap)` : "Akhiri giliran");
        endBtn.disabled = !myTurn() || overlayOpen();
        const obj = state.objective ? `Target: ${objectiveShort(state.objective)}${state.turnLimit ? ` (${state.turn}/${state.turnLimit})` : ""}` : "";
        ticker.textContent = (obj ? obj + " • " : "") + (state.log[0] || "");
    }

    function render() {
        if (!mounted) return;
        if (state) {
            renderMap();
            // toast saat giliran berpindah ke kita (online)
            if (lastActive !== null && state.phase === "playing" && state.active !== lastActive && state.active === mySlot())
                toast("Giliranmu!");
            lastActive = state.active;
        } else {
            svg.removeAttribute("viewBox");
            svg.innerHTML = "";
        }
        renderHud();
        renderSelbar();
        renderModalHtml(false);
        // modal kemenangan/kekalahan otomatis
        if (state && state.phase === "over" && !overShown) {
            overShown = true;
            if (!online && state.winner === mySlot() && state.levelNum > 0) {
                const next = state.levelNum + 1;
                if (next > (campaign.maxUnlocked || 1)) { campaign.maxUnlocked = next; campaign.selected = next; saveCampaign(campaign); }
                else { campaign.selected = next; saveCampaign(campaign); }
            }
            openModal("over");
        }
        if (state && state.phase === "playing" && modalKind === "over") closeModal(true);
    }

    /* ---------------- isi modal ---------------- */

    function buildModal(view) {
        const kind = view || modalKind;
        const me = state ? mySlot() : 0;
        if (kind === "setup") {
            const maxU = Math.max(1, campaign.maxUnlocked || 1);
            const selLvl = clamp(currentLevelNum || maxU, 1, maxU);
            const def = getLevelDef(selLvl);
            const pageSize = 20;
            const page = clamp(Math.floor((selLvl - 1) / pageSize), 0, Math.floor((Math.max(maxU, 100) - 1) / pageSize));
            const start = page * pageSize + 1;
            const end = Math.min(100, start + pageSize - 1);
            let h = "<h3>Poly Tribes — Campaign</h3>";
            h += `<p>100 level handcrafted, lalu endless dari level 101+. Progress tersimpan (v1). Pilih level lalu mulai.</p>`;
            h += `<div class="pt-row"><div class="pt-rl"><b>Level ${selLvl}${def.endless ? " (Endless)" : ""}: ${def.name}</b>`
                + `<small>${objectiveText(def.objective)}${def.turnLimit ? " • Batas " + def.turnLimit + " giliran" : ""}</small>`
                + `<small>Peta: ${SIZES[def.size]?.label || def.size} • Kamu: ${TRIBES[def.playerTribe].label} • Lawan: ${TRIBES[def.aiTribe].label} • ${def.first === 0 ? "Kamu duluan" : "Lawan duluan"}</small></div></div>`;
            h += `<h4>Pilih level (terbuka: ${maxU}${maxU>100?" + endless":""})</h4>`;
            h += "<div class='pt-chips'>";
            const pages = Math.max(5, Math.ceil(Math.max(maxU, 100) / pageSize));
            for (let p = 0; p < pages; p++) {
                const a = p * pageSize + 1, b = Math.min(100, a + pageSize - 1);
                const label = b >= 100 && p === pages - 1 ? `${a}+` : `${a}-${b}`;
                const active = p === page;
                h += `<button class="pt-pick${active ? " on" : ""}" type="button" data-act="pickpage" data-page="${p}">${label}</button>`;
            }
            h += "</div>";
            h += "<div class='pt-chips' style='margin-top:8px'>";
            for (let n = start; n <= end; n++) {
                const locked = n > maxU;
                const on = n === selLvl;
                h += `<button class="pt-pick${on ? " on" : ""}" type="button" data-act="picklevel" data-level="${n}"${locked ? " disabled" : ""}>${n}</button>`;
            }
            // Endless entry
            if (maxU >= 101) {
                const endN = Math.max(101, maxU);
                h += `<button class="pt-pick${selLvl>=101?" on":""}" type="button" data-act="picklevel" data-level="${selLvl>=101?selLvl:endN}">Endless ${Math.max(101, selLvl>=101?selLvl:101)}</button>`;
            }
            h += "</div>";
            if (maxU >= 101) {
                h += `<p class="pt-note">Endless terbuka! Level saat ini: ${selLvl}. Pilih 101+ untuk lanjut generator.</p>`;
            }
            h += '<div class="pt-modalbtns">'
                + `<button class="pt-btn primary" type="button" data-act="startlevel" data-level="${selLvl}">Mulai Level ${selLvl}</button>`
                + '<button class="pt-btn ghost" type="button" data-act="help">Cara Bermain</button>'
                + '<button class="pt-btn ghost" type="button" data-act="exit">Keluar</button></div>';
            h += '<p class="pt-note">Setiap level punya peta/skenario, suku, dan target objektif terkurasi. Level 101+ dibuat deterministik oleh generator.</p>';
            return h;
        }
        if (kind === "help") {
            return `<h3>Cara Bermain</h3>
<p><b>Tujuan:</b> rebut ibu kota lawan (bendera). Kamu kalah jika ibu kotamu direbut.</p>
<h4>Alur giliran</h4>
<ul>
<li>Awal giliran: bintang bintang otomatis masuk dari kota (level kota = bintang/giliran).</li>
<li>Pilih unit → ketuk <b>titik putih</b> untuk bergerak, <b>lingkaran merah</b> untuk menyerang.</li>
<li>Unit boleh <b>bergerak lalu menyerang</b>. Menyerang mengakhiri aksi unit.</li>
<li>Tekan <b>Akhiri Giliran</b> bila selesai.</li>
</ul>
<h4>Bintang & kota</h4>
<ul>
<li>Injak buah (+${FRUIT_STARS}bintang) atau reruntuhan (+${RUINS_STARS}bintang) — otomatis diambil.</li>
<li>Injak desa/kota kosong untuk merebutnya. Desa netral <b>tanpa penjaga</b>.</li>
<li>Buka <b>Kota</b> untuk melatih unit (siap giliran depan) atau membangun Workshop (+1 level, maks ${MAX_LEVEL}).</li>
<li>Buka <b>Teknologi</b> untuk membuka unit baru & Workshop.</li>
</ul>
<h4>Bertempur</h4>
<ul>
<li>Unit luka menyerang lebih lemah. Hutan memberi bonus pertahanan ×1.5.</li>
<li>Penyintas membalas jika penyerang dalam jangkauannya — Pemanah (jarak 2) bisa menyerang tanpa dibalas.</li>
<li>Kabut perang terbuka di sekitar unit & kotamu.</li>
</ul>
<h4>Kontrol desktop</h4>
<ul>
<li><span class="pt-kbd">Klik</span> pilih/aksi • <span class="pt-kbd">Klik kanan</span>/<span class="pt-kbd">Esc</span> batal pilih</li>
<li><span class="pt-kbd">WASD</span>/<span class="pt-kbd">Panah</span> kursor • <span class="pt-kbd">Enter</span>/<span class="pt-kbd">Spasi</span> aksi</li>
<li><span class="pt-kbd">N</span> unit berikutnya • <span class="pt-kbd">E</span> akhiri giliran • <span class="pt-kbd">T</span> teknologi • <span class="pt-kbd">K</span> kota</li>
<li><span class="pt-kbd">H</span> bantuan • <span class="pt-kbd">C</span> cheat • <span class="pt-kbd">P</span> jeda • <span class="pt-kbd">R</span> ulang</li>
<li><span class="pt-kbd">+</span>/<span class="pt-kbd">−</span> zoom • <span class="pt-kbd">Ctrl+scroll</span> zoom • seret peta saat zoom</li>
</ul>
<h4>Kontrol mobile</h4>
<ul>
<li>Ketuk unit → ketuk titik/lingkaran. Tombol di bar atas untuk Teknologi, Kota, Unit, dan Giliran.</li>
<li>Tombol + / − untuk zoom, ⟳ untuk lompat ke unit berikutnya. Geser peta dengan jari saat zoom.</li>
<li>Ikon di bar atas: bantuan, cheat, jeda, ulang, dan keluar.</li>
</ul>
<p class="pt-note">Terinspirasi The Battle of Polytopia. Mode online: slot warna/posisi diacak otomatis. Tekan H untuk membuka panduan ini lagi.</p>
<div class="pt-modalbtns"><button class="pt-btn primary" type="button" data-help-close>Mengerti</button></div>`;
        }
        if (kind === "pause") {
            return "<h3>Dijeda</h3><p>Peta, bot, dan timer dibekukan. Tekan P atau Esc untuk melanjutkan.</p>"
                + '<div class="pt-modalbtns"><button class="pt-btn primary" type="button" data-act="resume">Lanjutkan</button></div>';
        }
        if (!state) return "<h3>Menunggu…</h3><p>Permainan belum dimulai.</p>";
        if (kind === "tech") {
            let h = `<h3>Teknologi</h3><p>Bintangmu: <b>${state.stars[me]}bintang</b>${myTurn() ? "" : " — riset hanya saat giliranmu"}</p>`;
            for (const k of Object.keys(TECHS)) {
                const t = TECHS[k];
                const owned = !!state.techs[me][k];
                const dis = owned || !myTurn() || state.stars[me] < t.cost;
                h += `<div class="pt-row"><div class="pt-rl"><b>${t.label}</b><small>${t.desc}</small></div>`
                    + (owned ? '<span class="pt-owned">Dimiliki ✓</span>'
                        : `<button class="pt-btn small" type="button" data-act="buytech" data-tech="${k}"${dis ? " disabled" : ""}>Riset ${t.cost}bintang</button>`)
                    + "</div>";
            }
            h += '<div class="pt-modalbtns"><button class="pt-btn" type="button" data-act="closemodal">Tutup</button></div>';
            return h;
        }
        if (kind === "city") {
            const mine = state.cities.filter((c) => c.owner === me);
            if (!mine.length) return '<h3>Kota</h3><p>Kamu belum punya kota.</p><div class="pt-modalbtns"><button class="pt-btn" type="button" data-act="closemodal">Tutup</button></div>';
            let cur = (modalData && cityAt(state, modalData.x, modalData.y)) || null;
            if (!cur || cur.owner !== me) cur = (sel && sel.kind === "city" && cityAt(state, sel.x, sel.y)) || mine[0];
            if (cur.owner !== me) cur = mine[0];
            let h = "<h3>Kota</h3><div class='pt-chips'>";
            for (const c of mine)
                h += `<button class="pt-pick${c.id === cur.id ? " on" : ""}" type="button" data-act="pickcity" data-x="${c.x}" data-y="${c.y}">${c.name}${c.cap ? " ★" : ""} L${c.level}</button>`;
            h += `</div><p><b>${cur.name}</b>${cur.cap ? " (Ibu Kota)" : ""} — level ${cur.level}, +${cur.level}bintang/giliran</p>`;
            const hasFarm = !!state.techs[me].farming;
            const wok = hasFarm && myTurn() && cur.level < MAX_LEVEL && state.stars[me] >= WORKSHOP_COST;
            h += `<div class="pt-row"><div class="pt-rl"><b>Workshop</b><small>+1 level kota (maks ${MAX_LEVEL}).${hasFarm ? "" : " Butuh teknologi Bertani."}${cur.level >= MAX_LEVEL ? " Level maksimal." : ""}</small></div>`
                + `<button class="pt-btn small" type="button" data-act="workshop" data-x="${cur.x}" data-y="${cur.y}"${wok ? "" : " disabled"}>Bangun ${WORKSHOP_COST}bintang</button></div>`;
            h += "<h4>Latih unit (siap giliran depan)</h4><div class='pt-cards'>";
            const spot = spawnSpot(state, cur);
            for (const k of Object.keys(UNITS)) {
                const U = UNITS[k];
                const cost = unitCostFor(state, me, k);
                const techOk = !U.tech || !!state.techs[me][U.tech];
                let why = "";
                if (!techOk) why = "Butuh " + TECHS[U.tech].label;
                else if (!myTurn()) why = "Bukan giliranmu";
                else if (state.stars[me] < cost) why = "Bintang kurang";
                else if (!spot) why = "Tidak ada petak kosong";
                h += `<button class="pt-card" type="button" data-act="train" data-x="${cur.x}" data-y="${cur.y}" data-unit="${k}"${why ? " disabled" : ""}>`
                    + `<b>${U.label} — ${cost}bintang</b><small>HP ${U.hp} • ATK ${U.atk} • DEF ${U.def} • gerak ${U.move} • jarak ${U.range}</small>`
                    + (why ? `<small style="color:#f5b84f">${why}</small>` : "") + "</button>";
            }
            h += '</div><div class="pt-modalbtns"><button class="pt-btn" type="button" data-act="closemodal">Tutup</button></div>';
            return h;
        }
        if (kind === "cheat") {
            const rows = [
                ["stars", "+25 Bintang", "Tambahkan 25bintang ke kas suku."],
                ["reveal", "Buka Seluruh Peta", "Hilangkan kabut perang."],
                ["refresh", "Segarkan Unit", "Semua unitmu bisa bergerak & menyerang lagi."],
                ["level", "Kota Naik Level", "Semua kotamu +1 level (maks " + MAX_LEVEL + ")."],
                ["smite", "Petir ke Lawan", "Semua unit lawan -10 HP."],
            ];
            let h = "<h3>Cheat</h3><p>Hanya tersedia di mode vs Bot. Bintangmu: <b>" + state.stars[me] + "bintang</b></p>";
            for (const [kind, label, desc] of rows)
                h += `<div class="pt-row"><div class="pt-rl"><b>${label}</b><small>${desc}</small></div><button class="pt-btn small" type="button" data-act="cheat" data-kind="${kind}">Pakai</button></div>`;
            h += '<div class="pt-modalbtns"><button class="pt-btn" type="button" data-act="closemodal">Tutup</button></div>';
            return h;
        }
        if (kind === "menu") {
            let h = `<h3>Menu</h3><p>Pemain: <b>${playerName}</b> • Mode: <b>${online ? "Online" : "Campaign vs Bot"}</b>`
                + (state ? ` • Kamu: <b>${slotName(me)}</b> (${TRIBES[state.tribes[me]].label})<br>`
                    + (state.levelNum ? `Level: <b>${state.levelNum}${state.endless ? " (Endless)" : "/100"}</b> — ${state.levelName}<br>Target: <b>${objectiveShort(state.objective)}</b>${state.turnLimit ? ` • Batas ${state.turnLimit} giliran` : ""}<br>` : "")
                    + `Seed: <span class="pt-kbd">${state.seed}</span> • Peta ${SIZES[state.size]?.label || state.size}` : "")
                + (!online ? `<br>Progress campaign: <b>${campaign.maxUnlocked || 1}</b> terbuka` : "")
                + "</p><div class='pt-modalbtns'>"
                + '<button class="pt-btn primary" type="button" data-act="closemodal">Lanjutkan</button>'
                + '<button class="pt-btn" type="button" data-act="help">Bantuan</button></div>'
                + "<div class='pt-modalbtns'>"
                + (online
                    ? (room.isHost ? '<button class="pt-btn" type="button" data-act="rematch">Rematch (acak ulang)</button>' : '<button class="pt-btn" type="button" disabled>Rematch (hanya host)</button>')
                    : '<button class="pt-btn" type="button" data-act="newsetup">Pilih Level</button><button class="pt-btn" type="button" data-act="retrylevel">Ulangi Level</button>')
                + '<button class="pt-btn ghost" type="button" data-act="exit">Keluar Game</button></div>';
            return h;
        }
        if (kind === "over") {
            const win = state.winner === me;
            const title = online ? `${slotName(state.winner)} Menang!${win ? " (Kamu)" : ""}` : win ? "Menang!" : "Kalah…";
            const lvl = state.levelNum || currentLevelNum || 0;
            const def = lvl ? getLevelDef(lvl) : null;
            let h = `<h3>${title}</h3><p>${state.reason}</p>`;
            if (def && !online) {
                h += `<p><b>Level ${lvl}${def.endless ? " (Endless)" : ""}:</b> ${def.name}<br><small>Target: ${objectiveText(def.objective)}</small></p>`;
            }
            h += `<p>Giliran ${state.turn} • Kotamu ${state.cities.filter((c) => c.owner === me).length} • Unitmu ${state.units.filter((u) => u.owner === me).length}</p>`;
            h += "<div class='pt-modalbtns'>";
            if (online) {
                h += room.isHost
                    ? '<button class="pt-btn primary" type="button" data-act="rematch">Main Lagi</button>'
                    : '<button class="pt-btn" type="button" disabled>Menunggu host…</button>';
            } else {
                if (win) h += `<button class="pt-btn primary" type="button" data-act="nextlevel">Level Berikutnya</button>`;
                h += `<button class="pt-btn${win ? "" : " primary"}" type="button" data-act="retrylevel">Ulangi Level</button>`;
                h += '<button class="pt-btn ghost" type="button" data-act="newsetup">Pilih Level</button>';
            }
            h += '<button class="pt-btn ghost" type="button" data-act="exit">Keluar</button></div>';
            if (!online && win && lvl >= 100) h += '<p class="pt-note">Level 100 selesai! Level 101+ adalah mode endless generator (deterministik).</p>';
            return h;
        }
        return "";
    }

    /* ---------------- interaksi peta ---------------- */

    function tileClicked(x, y) {
        if (!state) return;
        const me = mySlot();
        if (!isExplored(state, me, x, y)) { sel = null; render(); return; }
        const u = unitAt(state, x, y);
        const c = cityAt(state, x, y);
        if (sel && sel.kind === "unit") {
            const su = unitById(state, sel.id);
            if (su && su.owner === me) {
                if (u && u.id === su.id) {
                    sel = c && c.owner === me ? { kind: "city", x, y } : null;
                    render(); return;
                }
                if (myTurn()) {
                    if (u && u.owner !== me && !su.attacked && dist(su.x, su.y, x, y) <= UNITS[su.t].range) {
                        submitAction({ type: "attack", unitId: su.id, targetId: u.id });
                        return;
                    }
                    if (!u && !su.moved && !su.attacked && reachableTiles(state, su).some((p) => p.x === x && p.y === y)) {
                        submitAction({ type: "move", unitId: su.id, x, y });
                        return;
                    }
                }
            }
        }
        if (u) { sel = { kind: "unit", id: u.id }; render(); return; }
        if (c) { sel = { kind: "city", x, y }; render(); return; }
        sel = null; render();
    }

    function cycleUnit() {
        if (!state) return;
        const me = mySlot();
        const mine = state.units.filter((u) => u.owner === me);
        if (!mine.length) { toast("Belum ada unit."); return; }
        const ready = mine.filter((u) => !u.attacked);
        const list = ready.length ? ready : mine;
        const idx = sel && sel.kind === "unit" ? list.findIndex((u) => u.id === sel.id) : -1;
        const next = list[(idx + 1) % list.length];
        sel = { kind: "unit", id: next.id };
        showCursor = false;
        centerOn(next.x, next.y);
        render();
    }

    /* ---------------- event: klik (delegasi) ---------------- */

    function handleClick(e) {
        if (!mounted) return;
        const t = e.target;
        if (t.classList && t.classList.contains("gui-ov")) { closeModal(); return; }
        if (t.closest && t.closest("[data-help-close]")) { toggleHelp(false); return; }
        const b = t.closest ? t.closest("[data-act]") : null;
        if (b && !b.disabled) {
            const a = b.dataset.act;
            if (a === "exit") { onExit(); return; }
            if (a === "help") { toggleHelp(); return; }
            if (a === "cheats") { toggleCheats(); return; }
            if (a === "cheatclose") { toggleCheats(false); return; }
            if (a === "pause") { togglePause(); return; }
            if (a === "resume") { togglePause(false); return; }
            if (a === "restart") { restartGame(); return; }
            if (a === "closemodal") { closeModal(); return; }
            if (a === "rematch") { restartGame(); return; }
            // Kontrol game hanya aktif bila tidak ada overlay; isi overlay tetap boleh.
            if (overlayOpen() && !t.closest(".gui-ov")) return;
            if (a === "menu") { openModal("menu"); return; }
            if (a === "zoomin") { setZoom(zoomIdx + 1); return; }
            if (a === "zoomout") { setZoom(zoomIdx - 1); return; }
            if (a === "nextunit") { cycleUnit(); return; }
            if (a === "deselect") { sel = null; render(); return; }
            if (a === "pickpage") {
                const page = Number(b.dataset.page || 0);
                const target = page * 20 + 1;
                currentLevelNum = clamp(target, 1, Math.max(1, campaign.maxUnlocked || 1));
                renderModalHtml(true); return;
            }
            if (a === "picklevel") {
                const n = Number(b.dataset.level || 1);
                if (n <= (campaign.maxUnlocked || 1)) { currentLevelNum = n; campaign.selected = n; saveCampaign(campaign); }
                renderModalHtml(true); return;
            }
            if (a === "startlevel") {
                const n = Number(b.dataset.level || currentLevelNum || 1);
                startCampaignLevel(n); return;
            }
            if (a === "nextlevel") {
                const n = Math.max(1, (state && state.levelNum || currentLevelNum) + 1);
                startCampaignLevel(n); return;
            }
            if (a === "retrylevel") {
                const n = Math.max(1, (state && state.levelNum || currentLevelNum));
                startCampaignLevel(n); return;
            }
            if (a === "newsetup") { openModal("setup", { locked: true }); return; }
            if (!state) return;
            if (a === "tech") { openModal("tech"); return; }
            if (a === "city") {
                const c = sel && sel.kind === "city" ? { x: sel.x, y: sel.y } : null;
                openModal("city", c || {}); return;
            }
            if (a === "pickcity") { modalData = { x: Number(b.dataset.x), y: Number(b.dataset.y) }; renderModalHtml(true); return; }
            if (a === "end") { submitAction({ type: "end" }); return; }
            if (a === "buytech") { submitAction({ type: "tech", tech: b.dataset.tech }); return; }
            if (a === "train") { submitAction({ type: "train", x: Number(b.dataset.x), y: Number(b.dataset.y), unit: b.dataset.unit }); return; }
            if (a === "workshop") { submitAction({ type: "workshop", x: Number(b.dataset.x), y: Number(b.dataset.y) }); return; }
            if (a === "cheat") { submitAction({ type: "cheat", kind: b.dataset.kind }); return; }
        }
        const hit = t.closest ? t.closest(".pt-hit") : null;
        if (hit && !overlayOpen()) {
            if (dragSuppress) { dragSuppress = false; return; }
            tileClicked(Number(hit.dataset.x), Number(hit.dataset.y));
        }
    }

    /* ---------------- event: keyboard (desktop) ---------------- */

    function handleKey(e) {
        if (!mounted) return;
        const tag = e.target && e.target.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
            if (e.key === "Escape") closeModal();
            return;
        }
        const code = e.code || "";
        const hit = (letter) => code === "Key" + letter || (e.key && e.key.toLowerCase() === letter.toLowerCase());
        // prioritas: help → cheats → pause → Escape → restart → aksi game
        if (hit("H") || e.key === "?") { if (!e.repeat) toggleHelp(); e.preventDefault(); return; }
        if (hit("C")) { if (!e.repeat && !helpOpen) toggleCheats(); e.preventDefault(); return; }
        if (hit("P")) { if (!e.repeat && !helpOpen && !cheatsOpen) togglePause(); e.preventDefault(); return; }
        if (e.key === "Escape") {
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) toggleCheats(false);
            else if (paused) togglePause(false);
            else if (modalKind) closeModal();
            else { sel = null; showCursor = false; render(); }
            e.preventDefault(); return;
        }
        if (hit("R")) { if (!e.repeat && !helpOpen && !cheatsOpen) restartGame(); e.preventDefault(); return; }
        if (overlayOpen()) { e.preventDefault(); return; }
        const k = e.key.toLowerCase();
        const moveCursor = (dx, dy) => {
            if (!state) return;
            showCursor = true;
            cursor.x = clamp(cursor.x + dx, 0, state.w - 1);
            cursor.y = clamp(cursor.y + dy, 0, state.h - 1);
            render(); e.preventDefault();
        };
        if (k === "arrowup" || k === "w") return moveCursor(0, -1);
        if (k === "arrowdown" || k === "s") return moveCursor(0, 1);
        if (k === "arrowleft" || k === "a") return moveCursor(-1, 0);
        if (k === "arrowright" || k === "d") return moveCursor(1, 0);
        if (k === "enter" || k === " ") { if (state) { showCursor = true; tileClicked(cursor.x, cursor.y); } e.preventDefault(); return; }
        if (k === "n") { cycleUnit(); e.preventDefault(); return; }
        if (k === "e") { if (myTurn()) submitAction({ type: "end" }); e.preventDefault(); return; }
        if (k === "t") { if (state) openModal("tech"); return; }
        if (k === "k") { if (state) openModal("city", sel && sel.kind === "city" ? { x: sel.x, y: sel.y } : {}); return; }
        if (k === "m") { openModal("menu"); return; }
        if (k === "+" || k === "=") { setZoom(zoomIdx + 1); return; }
        if (k === "-") { setZoom(zoomIdx - 1); return; }
    }

    /* ---------------- event: mouse pan & zoom ---------------- */

    function onPointerDown(e) {
        if (e.pointerType !== "mouse" || e.button !== 0 || zoomIdx === 0) return;
        pan = { x: e.clientX, y: e.clientY, sl: wrap.scrollLeft, st: wrap.scrollTop, moved: false };
    }
    function onPointerMove(e) {
        if (!pan) return;
        const dx = e.clientX - pan.x, dy = e.clientY - pan.y;
        if (Math.abs(dx) + Math.abs(dy) > 6) pan.moved = true;
        if (pan.moved) { wrap.scrollLeft = pan.sl - dx; wrap.scrollTop = pan.st - dy; }
    }
    function onPointerUp() {
        if (!pan) return;
        dragSuppress = pan.moved;
        pan = null;
    }
    function onWheel(e) {
        if (!e.ctrlKey) return;
        e.preventDefault();
        setZoom(zoomIdx + (e.deltaY < 0 ? 1 : -1));
    }
    function onContext(e) {
        e.preventDefault();
        sel = null; showCursor = false; render();
    }

    root.addEventListener("click", handleClick);
    svg.addEventListener("pointerdown", onPointerDown);
    svg.addEventListener("contextmenu", onContext);
    wrap.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("keydown", handleKey);

    /* ---------------- boot ---------------- */

    if (online) {
        room.onRoom((nextRoom) => { roomData = nextRoom; render(); });
        if (room.isHost) {
            startOnline(false); // host membuat state kanonik (slot & giliran pertama diacak)
            room.onAction((action) => applyAction(action, 1));
        } else {
            render();
            room.onState((nextState) => {
                state = normState(nextState);
                if (state) {
                    const key = state.seed + "|" + state.first;
                    if (key !== lastKey) {
                        lastKey = key;
                        adoptState();
                        toast(`Kamu bermain sebagai ${slotName(mySlot())}. Undian: ${slotName(state.first)} duluan.`);
                    }
                }
                render();
            });
        }
    } else {
        render();
        openModal("setup", { locked: true });
    }

    return {
        destroy() {
            mounted = false;
            clearTimeout(toastTimer);
            root.removeEventListener("click", handleClick);
            svg.removeEventListener("pointerdown", onPointerDown);
            svg.removeEventListener("contextmenu", onContext);
            wrap.removeEventListener("wheel", onWheel);
            window.removeEventListener("pointermove", onPointerMove);
            window.removeEventListener("pointerup", onPointerUp);
            window.removeEventListener("keydown", handleKey);
            removeGameStyle(META.id);
            root.replaceChildren();
        },
    };
}
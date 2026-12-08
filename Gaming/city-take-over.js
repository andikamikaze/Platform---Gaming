/* ==== GAME: city-take-over.js ==== */

import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- city-take-over (.ct-) ---- */
.ct-app.game-fill{display:flex;flex-direction:column;gap:10px;width:100%;min-height:0;font-variant-numeric:tabular-nums}
.ct-panel[data-board]{position:relative;display:flex;align-items:center;justify-content:center;flex:0 0 auto;width:min(100%,calc((100dvh - 290px) * 800 / 520));max-width:100%;min-height:300px;margin:0 auto;aspect-ratio:800/520;padding:54px 8px 8px;box-sizing:border-box;overflow:hidden;border:1px solid var(--gui-line);border-radius:12px;background:#0b1220}
.ct-app.game-fill > .ct-panel[data-board]:has(.gui-ov:not([hidden])){min-height:min(70dvh,620px)}
.ct-map{display:block;width:100%;height:100%;touch-action:none;-webkit-user-select:none;user-select:none}
.ct-panel:has(.gui-ov:not([hidden])) .ct-map{position:absolute;inset:0;width:100%;height:100%}
.ct-city{cursor:pointer}
.ct-map.dragging .ct-city{cursor:grabbing}
.ct-hit{fill:#0f172a;fill-opacity:0;pointer-events:all}
.ct-stars,.ct-star{pointer-events:none}
.ct-star{stroke:#0b1220;stroke-width:.7px;paint-order:stroke;stroke-linejoin:round}
.ct-u{fill:#f8fafc;font:700 14px/1 ui-monospace,SFMono-Regular,Menlo,monospace;text-anchor:middle;pointer-events:none}
.ct-tn,.ct-fx{font:700 11px/1 ui-monospace,SFMono-Regular,Menlo,monospace;text-anchor:middle;paint-order:stroke;stroke:#0b1220;stroke-width:3px;stroke-linejoin:round;pointer-events:none}
.ct-path,.ct-aim,.ct-selring{fill:none;pointer-events:none}
.ct-dot{width:8px;height:8px;border-radius:50%;background:var(--gui-muted);flex:none}
.ct-dim{opacity:.7}
.ct-why{margin:0;font:600 11px/1.6 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--gui-muted)}
.ct-app [data-over-title].win{color:var(--gui-green)}
.ct-app [data-over-title].lose{color:var(--gui-red)}
@media (max-width:640px){
  .ct-panel[data-board]{border-radius:10px;padding-top:72px}
  .ct-app.game-fill > .ct-panel[data-board]:not(:has(.gui-ov:not([hidden]))){flex:0 0 auto;aspect-ratio:800/520}
  .ct-app.game-fill > .ct-panel[data-board]:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px)}
  .ct-u{font-size:20px}
  .ct-tn,.ct-fx{font-size:16px}
}
`;


export const META = {
    id: "city-take-over", // harus sama dengan nama file (tanpa .js)
    name: "City Take Over",
    category: "strategy",
    catLabel: "Strategy",
    desc: "Duel 1v1: kembangkan kotamu, upgrade, dan sapu habis lawan dari peta.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="4" width="40" height="40" rx="6" fill="#0b1220"/><circle cx="14" cy="34" r="8" fill="#38bdf8"/><circle cx="34" cy="14" r="8" fill="#f87171"/><path d="M21 28l7-7" stroke="#94a3b8" stroke-dasharray="3 3"/><circle cx="24" cy="25" r="2" fill="#38bdf8" stroke="none"/><circle cx="27" cy="22" r="2" fill="#38bdf8" stroke="none"/></svg>',
    bg: ["#475569", "#1e293b"],
};

/* =========================================================
   PURE LOGIC — semua state serializable (aman untuk Firebase)
   ========================================================= */
const W = 800, H = 520;                        // area gameplay lebih luas (800x520)
const MAX_STARS = 5;                           // 1..5 bintang (level internal 0..4)
const RADII = [14, 17, 21, 25, 30];            // radius per level kota (0..4)
const RATES = [0.5, 0.75, 1.05, 1.4, 1.9];      // produksi pasukan/detik
const UPCOST = [20, 25, 35, 50];               // biaya upgrade 1->2->3->4->5 bintang
const CAPS = [80, 150, 250, 360, 500];         // kapasitas pasukan per kota, maks 500
const capOf = (s) => CAPS[Math.min(s, MAX_STARS - 1)];
const STAR_PATH = "M0 -3.1 L0.8 -1.09 L2.95 -0.96 L1.28 0.42 L1.82 2.51 L0 1.35 L-1.82 2.51 L-1.28 0.42 L-2.95 -0.96 L-0.8 -1.09 Z";
const SPEED = 55;                       // kecepatan pasukan (lebih lambat)
const RECRUIT_N = 12, RECRUIT_CD = 8;   // tambah pasukan ke kota yang sama
const COL = ["#38bdf8", "#f87171"];     // sisi 0 / sisi 1
const NEUTRAL = "#64748b";
const SIDE_NAME = ["Azure", "Ruby"];
const FX_TTL = 1.3;
const SAVE_KEY = "cityTakeOverCampaignV1";

function loadProgress() {
    try {
        const raw = localStorage.getItem(SAVE_KEY);
        if (!raw) return { unlocked: 1 };
        const p = JSON.parse(raw);
        const unlocked = Math.max(1, Math.min(100000, Math.floor(Number(p && p.unlocked) || 1)));
        return { unlocked };
    } catch (_) { return { unlocked: 1 }; }
}
function saveProgress(p) {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify({ unlocked: Math.max(1, Math.floor(p.unlocked || 1)) })); } catch (_) { /* noop */ }
}

const LEVEL_BLUEPRINTS = [
  {id:1,name:"Boot Camp",hq:[2,35,1,10],c:[0,-1,6],pairs:[[195,131,0,-1,8],[348,170,0,-1,7],[144,299,0,-1,6]],ai:{d:4.8,j:2.4,a:0.25,ub:0.2,sm:0.3},o:{type:"conquer_all"}},
  {id:2,name:"First March",hq:[2,35,1,10],c:[0,-1,6],pairs:[[158,144,0,-1,8],[314,113,0,-1,7],[127,337,1,-1,10]],ai:{d:4.77,j:2.39,a:0.26,ub:0.21,sm:0.31},o:{type:"conquer_all"}},
  {id:3,name:"Twin Bridges",hq:[2,35,1,10],c:[0,-1,6],pairs:[[221,102,0,-1,8],[367,171,0,-1,7],[103,260,0,-1,6]],ai:{d:4.74,j:2.38,a:0.26,ub:0.21,sm:0.31},o:{type:"conquer_all"}},
  {id:4,name:"Border Post",hq:[2,35,1,10],c:[0,-1,6],pairs:[[144,175,0,-1,8],[320,124,0,-1,7],[196,313,0,-1,8]],ai:{d:4.72,j:2.36,a:0.27,ub:0.22,sm:0.32},o:{type:"conquer_all"}},
  {id:5,name:"Open Field",hq:[2,35,1,10],c:[0,-1,6],pairs:[[187,123,0,-1,8],[353,202,0,-1,7],[119,311,0,-1,8]],ai:{d:4.69,j:2.35,a:0.27,ub:0.22,sm:0.32},o:{type:"conquer_all"}},
  {id:6,name:"Split Road",hq:[2,35,1,10],c:[0,-1,6],pairs:[[153,196,0,-1,9],[296,105,0,-1,6],[112,344,0,-1,6]],ai:{d:4.66,j:2.34,a:0.28,ub:0.23,sm:0.33},o:{type:"conquer_all"}},
  {id:7,name:"Corner Post",hq:[2,35,1,10],c:[0,-1,6],pairs:[[196,164,0,-1,8],[362,123,0,-1,7],[145,342,1,-1,10]],ai:{d:4.63,j:2.33,a:0.28,ub:0.23,sm:0.34},o:{type:"conquer_all"}},
  {id:8,name:"River Bend",hq:[2,35,1,10],c:[0,-1,6],pairs:[[129,167,0,-1,8],[275,146,0,-1,7],[208,285,0,-1,8]],ai:{d:4.6,j:2.32,a:0.29,ub:0.24,sm:0.34},o:{type:"conquer_all"}},
  {id:9,name:"Two Fronts",hq:[2,35,1,10],c:[0,-1,6],pairs:[[242,125,0,-1,8],[388,204,0,-1,7],[134,253,0,-1,8],[307,362,1,-1,10]],ai:{d:4.57,j:2.3,a:0.29,ub:0.24,sm:0.35},o:{type:"conquer_all"}},
  {id:10,name:"First Siege",hq:[2,35,1,10],c:[0,-1,6],pairs:[[165,118,0,-1,8],[331,177,0,-1,7],[107,286,1,-1,10],[253,245,0,-1,8]],ai:{d:4.55,j:2.29,a:0.3,ub:0.25,sm:0.35},o:{type:"conquer_all"}},
  {id:11,name:"North Ridge",hq:[2,28,2,16],c:[0,-1,6],pairs:[[348,176,0,-1,10],[144,305,0,-1,7],[300,364,0,-1,9],[236,233,1,-1,11]],ai:{d:4.52,j:2.28,a:0.31,ub:0.25,sm:0.36},o:{type:"conquer_all"}},
  {id:12,name:"South Pass",hq:[2,28,2,16],c:[0,-1,6],pairs:[[314,119,0,-1,10],[127,328,1,-1,11],[283,387,0,-1,9],[359,246,0,-1,8]],ai:{d:4.49,j:2.27,a:0.31,ub:0.26,sm:0.37},o:{type:"conquer_all"}},
  {id:13,name:"Crossroads",hq:[2,28,2,16],c:[0,-1,6],pairs:[[367,177,0,-1,10],[103,266,0,-1,7],[266,325,1,-1,11],[182,394,0,-1,9]],ai:{d:4.46,j:2.25,a:0.32,ub:0.26,sm:0.37},o:{type:"conquer_all"}},
  {id:14,name:"Mirror Lake",hq:[2,28,2,16],c:[0,-1,6],pairs:[[320,130,0,-1,10],[196,319,0,-1,9],[372,388,0,-1,7],[265,207,1,-1,11]],ai:{d:4.43,j:2.24,a:0.32,ub:0.27,sm:0.38},o:{type:"conquer_all"}},
  {id:15,name:"Dusty Trail",hq:[2,28,2,16],c:[0,-1,6],pairs:[[353,193,0,-1,10],[119,317,0,-1,9],[295,296,1,-1,11],[228,405,0,-1,7]],ai:{d:4.4,j:2.23,a:0.33,ub:0.27,sm:0.38},o:{type:"conquer_all"}},
  {id:16,name:"Stone Gate",hq:[2,28,2,16],c:[0,-1,6],pairs:[[296,111,0,-1,9],[112,350,0,-1,7],[338,319,1,-1,11],[234,258,0,-1,9]],ai:{d:4.38,j:2.22,a:0.33,ub:0.28,sm:0.39},o:{type:"conquer_all"}},
  {id:17,name:"Iron Hills",hq:[2,28,2,16],c:[0,-1,6],pairs:[[362,114,0,-1,10],[145,333,1,-1,11],[321,397,0,-1,9],[257,306,0,-1,7]],ai:{d:4.35,j:2.21,a:0.34,ub:0.28,sm:0.4},o:{type:"conquer_all"}},
  {id:18,name:"Wide Plains",hq:[2,28,2,16],c:[0,-1,6],pairs:[[275,152,0,-1,10],[208,291,0,-1,9],[374,340,0,-1,7],[170,389,1,-1,11]],ai:{d:4.32,j:2.19,a:0.34,ub:0.29,sm:0.4},o:{type:"conquer_all"}},
  {id:19,name:"Forked Path",hq:[2,28,2,16],c:[0,-1,6],pairs:[[388,195,0,-1,10],[134,244,0,-1,9],[307,353,1,-1,11],[183,187,0,-1,7]],ai:{d:4.29,j:2.18,a:0.35,ub:0.29,sm:0.41},o:{type:"conquer_all"}},
  {id:20,name:"Red Dawn",hq:[2,28,2,16],c:[0,-1,6],pairs:[[331,183,0,-1,10],[107,292,1,-1,11],[253,251,0,-1,9],[346,400,0,-1,7]],ai:{d:4.26,j:2.17,a:0.36,ub:0.3,sm:0.42},o:{type:"conquer_all"}},
  {id:21,name:"Triple Line",hq:[2,28,2,16],c:[1,-1,12],pairs:[[144,296,0,-1,10],[300,355,0,-1,10],[236,224,1,-1,12],[372,413,0,-1,9],[205,137,0,-1,8]],ai:{d:4.23,j:2.16,a:0.36,ub:0.3,sm:0.42},o:{type:"conquer_all"}},
  {id:22,name:"Long March",hq:[2,28,2,16],c:[1,-1,12],pairs:[[127,334,1,-1,14],[283,393,0,-1,10],[359,252,0,-1,9],[425,341,0,-1,8],[168,150,0,-1,8]],ai:{d:4.21,j:2.15,a:0.37,ub:0.31,sm:0.43},o:{type:"conquer_all"}},
  {id:23,name:"Pincer",hq:[2,28,2,16],c:[1,-1,12],pairs:[[103,257,0,-1,10],[266,316,1,-1,12],[182,385,0,-1,10],[398,284,0,-1,9],[214,93,0,-1,8]],ai:{d:4.18,j:2.13,a:0.37,ub:0.31,sm:0.43},o:{type:"conquer_all"}},
  {id:24,name:"High Ground",hq:[2,28,2,16],c:[1,-1,12],pairs:[[196,325,0,-1,12],[372,394,0,-1,8],[265,213,1,-1,12],[431,212,0,-1,9],[137,181,0,-1,8]],ai:{d:4.15,j:2.12,a:0.38,ub:0.32,sm:0.44},o:{type:"conquer_all"}},
  {id:25,name:"Low Valley",hq:[2,28,2,16],c:[1,-1,12],pairs:[[119,308,0,1,12],[295,287,1,-1,12],[228,396,0,-1,8],[404,365,0,-1,9],[180,114,0,-1,8]],ai:{d:4.12,j:2.11,a:0.38,ub:0.32,sm:0.45},o:{type:"conquer_all"}},
  {id:26,name:"Broken Ring",hq:[2,28,2,22],c:[1,-1,12],pairs:[[112,356,0,-1,10],[338,325,1,-1,12],[234,264,0,-1,10],[417,173,0,-1,9],[163,202,0,-1,9]],ai:{d:4.09,j:2.1,a:0.39,ub:0.33,sm:0.45},o:{type:"conquer_all"}},
  {id:27,name:"Twin Peaks",hq:[2,28,2,22],c:[1,-1,12],pairs:[[145,339,1,-1,14],[321,388,0,-1,10],[257,297,0,-1,8],[423,246,0,-1,9],[206,155,0,-1,8]],ai:{d:4.06,j:2.08,a:0.39,ub:0.33,sm:0.46},o:{type:"conquer_all"}},
  {id:28,name:"Dry River",hq:[2,28,2,22],c:[1,-1,12],pairs:[[208,297,0,-1,12],[374,346,0,-1,8],[170,395,1,-1,12],[406,424,0,-1,9],[122,173,0,-1,8]],ai:{d:4.04,j:2.07,a:0.4,ub:0.34,sm:0.46},o:{type:"conquer_all"}},
  {id:29,name:"Amber Fields",hq:[2,28,2,22],c:[1,-1,12],pairs:[[134,250,0,-1,12],[307,359,1,-1,12],[183,178,0,-1,8],[429,317,0,-1,9],[235,116,0,-1,8]],ai:{d:4.01,j:2.06,a:0.41,ub:0.34,sm:0.47},o:{type:"conquer_all"}},
  {id:30,name:"Cold Pass",hq:[2,28,2,22],c:[1,-1,12],pairs:[[107,283,1,1,14],[253,257,0,-1,10],[346,406,0,-1,8],[432,295,0,-1,9],[158,124,0,-1,8]],ai:{d:3.98,j:2.05,a:0.41,ub:0.35,sm:0.48},o:{type:"conquer_all"}},
  {id:31,name:"Front Push",hq:[2,24,2,22],c:[1,-1,12],pairs:[[300,361,0,-1,13],[236,230,1,-1,13],[372,419,0,-1,10],[205,128,0,-1,9],[341,167,0,-1,10]],ai:{d:3.95,j:2.04,a:0.42,ub:0.35,sm:0.48},o:{type:"conquer_all"}},
  {id:32,name:"Flank Route",hq:[2,24,2,22],c:[1,-1,12],pairs:[[283,384,0,-1,13],[359,243,0,-1,10],[425,347,0,-1,9],[168,156,0,-1,9],[324,125,0,-1,10]],ai:{d:3.92,j:2.02,a:0.42,ub:0.36,sm:0.49},o:{type:"conquer_all"}},
  {id:33,name:"The Gap",hq:[2,24,2,22],c:[1,-1,12],pairs:[[266,322,1,-1,15],[182,391,0,-1,11],[398,290,0,-1,10],[214,99,0,-1,9],[377,168,0,-1,10]],ai:{d:3.89,j:2.01,a:0.43,ub:0.36,sm:0.49},o:{type:"conquer_all"}},
  {id:34,name:"Echo Valley",hq:[2,24,2,22],c:[1,-1,12],pairs:[[372,385,0,-1,11],[265,204,1,-1,13],[431,203,0,-1,10],[137,187,0,-1,9],[313,136,0,-1,10]],ai:{d:3.87,j:2,a:0.43,ub:0.37,sm:0.5},o:{type:"conquer_all"}},
  {id:35,name:"Sharp Turn",hq:[2,24,2,22],c:[1,-1,12],pairs:[[295,293,1,1,15],[228,402,0,-1,9],[404,371,0,-1,10],[180,120,0,-1,9],[346,199,0,-1,10]],ai:{d:3.84,j:1.99,a:0.44,ub:0.37,sm:0.51},o:{type:"conquer_all"}},
  {id:36,name:"Twin Mills",hq:[2,24,2,22],c:[1,1,12],pairs:[[338,316,1,-1,15],[234,255,0,-1,11],[417,164,0,-1,10],[163,193,0,-1,10],[289,117,0,-1,9]],ai:{d:3.81,j:1.98,a:0.44,ub:0.38,sm:0.51},o:{type:"conquer_all"}},
  {id:37,name:"Old Forts",hq:[2,24,2,22],c:[1,-1,12],pairs:[[321,394,0,-1,13],[257,303,0,-1,9],[423,252,0,-1,10],[206,161,0,-1,9],[372,120,0,-1,10]],ai:{d:3.78,j:1.96,a:0.45,ub:0.38,sm:0.52},o:{type:"conquer_all"}},
  {id:38,name:"Green Belt",hq:[2,24,2,22],c:[1,-1,12],pairs:[[374,337,0,-1,11],[170,386,1,-1,13],[406,415,0,-1,10],[122,164,0,-1,9],[285,143,0,-1,10]],ai:{d:3.75,j:1.95,a:0.46,ub:0.39,sm:0.52},o:{type:"conquer_all"}},
  {id:39,name:"Stone Ring",hq:[2,24,2,22],c:[1,-1,12],pairs:[[307,365,1,-1,15],[183,184,0,-1,9],[429,323,0,-1,10],[235,122,0,-1,9],[398,201,0,-1,10]],ai:{d:3.73,j:1.94,a:0.46,ub:0.39,sm:0.53},o:{type:"conquer_all"}},
  {id:40,name:"Dusk Line",hq:[2,24,2,22],c:[1,1,12],pairs:[[253,248,0,1,13],[346,397,0,-1,9],[432,286,0,-1,10],[158,115,0,-1,9],[324,174,0,-1,10]],ai:{d:3.7,j:1.93,a:0.47,ub:0.4,sm:0.54},o:{type:"conquer_all"}},
  {id:41,name:"Stronghold",hq:[2,24,2,22],c:[1,-1,12],pairs:[[236,236,2,-1,16],[372,425,0,-1,11],[205,134,1,-1,10],[341,173,0,-1,11],[137,302,1,-1,10]],ai:{d:3.67,j:1.92,a:0.47,ub:0.4,sm:0.54},o:{type:"conquer_all"}},
  {id:42,name:"Iron Ring",hq:[2,24,2,22],c:[1,-1,12],pairs:[[359,249,1,-1,13],[425,338,0,-1,10],[168,147,1,-1,10],[324,116,0,-1,11],[120,325,2,-1,14]],ai:{d:3.64,j:1.9,a:0.48,ub:0.41,sm:0.55},o:{type:"conquer_all"}},
  {id:43,name:"War Path",hq:[2,24,2,22],c:[1,-1,12],pairs:[[182,397,1,-1,14],[398,296,0,-1,11],[214,105,1,-1,10],[377,174,0,-1,11],[113,263,1,-1,10]],ai:{d:3.61,j:1.89,a:0.48,ub:0.41,sm:0.55},o:{type:"conquer_all"}},
  {id:44,name:"Cross Fire",hq:[2,24,2,22],c:[1,1,12],pairs:[[265,210,2,-1,16],[431,209,0,-1,11],[137,178,1,-1,10],[313,127,0,-1,11],[206,316,1,-1,12]],ai:{d:3.58,j:1.88,a:0.49,ub:0.42,sm:0.56},o:{type:"conquer_all"}},
  {id:45,name:"Deadlock",hq:[2,24,2,22],c:[1,-1,12],pairs:[[228,393,1,1,12],[404,377,0,-1,11],[180,126,1,-1,10],[346,205,0,-1,11],[112,314,1,-1,12]],ai:{d:3.56,j:1.87,a:0.49,ub:0.42,sm:0.57},o:{type:"conquer_all"}},
  {id:46,name:"Two Towers",hq:[2,24,2,28],c:[1,-1,12],pairs:[[234,261,1,-1,14],[417,170,0,-1,11],[163,199,1,-1,11],[289,108,0,-1,10],[105,347,1,-1,10],[348,316,1,-1,14]],ai:{d:3.53,j:1.85,a:0.5,ub:0.43,sm:0.57},o:{type:"conquer_all"}},
  {id:47,name:"The Wedge",hq:[2,24,2,28],c:[1,-1,12],pairs:[[257,294,1,-1,12],[423,243,0,-1,11],[206,167,1,-1,10],[372,126,0,-1,11],[138,345,2,-1,14],[314,394,0,-1,12]],ai:{d:3.5,j:1.84,a:0.51,ub:0.43,sm:0.58},o:{type:"conquer_all"}},
  {id:48,name:"Siege Line",hq:[2,24,2,28],c:[1,1,12],pairs:[[170,392,2,-1,16],[406,421,0,-1,11],[122,170,1,-1,10],[285,149,0,-1,11],[201,288,1,-1,12],[367,337,0,-1,10]],ai:{d:3.47,j:1.83,a:0.51,ub:0.44,sm:0.58},o:{type:"conquer_all"}},
  {id:49,name:"Fortress Row",hq:[2,24,2,28],c:[1,-1,12],pairs:[[183,175,1,-1,12],[429,314,0,-1,11],[235,113,1,-1,10],[398,207,0,-1,11],[144,256,1,-1,12],[300,365,1,-1,14]],ai:{d:3.44,j:1.82,a:0.52,ub:0.44,sm:0.59},o:{type:"conquer_all"}},
  {id:50,name:"Red Tide",hq:[2,24,2,28],c:[1,-1,12],pairs:[[346,403,1,1,12],[432,292,0,-1,11],[158,121,1,-1,10],[324,180,0,-1,11],[117,289,2,-1,14],[263,248,0,-1,12]],ai:{d:3.41,j:1.81,a:0.52,ub:0.45,sm:0.6},o:{type:"conquer_all"}},
  {id:51,name:"Storm Front",hq:[2,24,2,28],c:[2,-1,18],pairs:[[372,416,1,-1,14],[205,125,0,-1,11],[341,164,1,-1,12],[137,293,0,-1,11],[293,367,1,-1,13],[246,236,1,-1,15]],ai:{d:3.39,j:1.79,a:0.53,ub:0.45,sm:0.6},o:{type:"conquer_all"}},
  {id:52,name:"Bitter Field",hq:[2,24,2,28],c:[2,1,18],pairs:[[425,344,1,-1,13],[168,153,0,-1,11],[324,122,1,-1,12],[120,331,1,-1,15],[276,390,1,-1,13],[352,249,0,-1,12]],ai:{d:3.36,j:1.78,a:0.53,ub:0.46,sm:0.61},o:{type:"conquer_all"}},
  {id:53,name:"Iron Wall",hq:[2,24,2,28],c:[2,-1,18],pairs:[[398,287,1,-1,14],[214,96,0,-1,11],[377,165,1,-1,12],[113,254,0,-1,11],[259,313,2,-1,15],[175,397,0,-1,13]],ai:{d:3.33,j:1.77,a:0.54,ub:0.46,sm:0.62},o:{type:"conquer_all"}},
  {id:54,name:"Twin Siege",hq:[2,24,2,28],c:[2,-1,18],pairs:[[431,215,1,-1,14],[137,184,0,-1,11],[313,133,1,-1,12],[206,322,0,-1,13],[382,391,1,-1,11],[258,210,1,-1,15]],ai:{d:3.3,j:1.76,a:0.54,ub:0.47,sm:0.62},o:{type:"conquer_all"}},
  {id:55,name:"Grand Cross",hq:[2,24,2,28],c:[2,-1,18],pairs:[[404,368,1,1,14],[180,117,0,-1,11],[346,196,1,-1,12],[112,305,0,-1,13],[305,284,2,-1,15],[221,393,0,-1,11]],ai:{d:3.27,j:1.75,a:0.55,ub:0.47,sm:0.63},o:{type:"conquer_all"}},
  {id:56,name:"No Man Land",hq:[2,24,3,28],c:[2,1,18],pairs:[[417,176,1,-1,14],[163,205,0,-1,12],[289,114,1,-1,11],[105,353,0,-1,11],[348,322,2,-1,15],[244,261,0,-1,13]],ai:{d:3.24,j:1.73,a:0.56,ub:0.48,sm:0.63},o:{type:"conquer_all"}},
  {id:57,name:"Crimson Gate",hq:[2,24,3,28],c:[2,-1,18],pairs:[[423,249,1,-1,14],[206,158,0,-1,11],[372,117,1,-1,12],[138,336,1,-1,15],[314,385,1,-1,13],[267,294,0,-1,11]],ai:{d:3.22,j:1.72,a:0.56,ub:0.48,sm:0.64},o:{type:"conquer_all"}},
  {id:58,name:"Hard Push",hq:[2,24,3,28],c:[2,-1,18],pairs:[[406,427,1,-1,14],[122,176,0,-1,11],[285,155,1,-1,12],[201,294,0,-1,13],[367,343,1,-1,11],[163,392,1,-1,15]],ai:{d:3.19,j:1.71,a:0.57,ub:0.49,sm:0.65},o:{type:"conquer_all"}},
  {id:59,name:"Last Bridge",hq:[2,24,3,28],c:[2,-1,18],pairs:[[429,320,1,-1,14],[235,119,0,-1,11],[398,198,1,-1,12],[144,247,0,-1,13],[300,356,2,-1,15],[176,175,0,-1,11]],ai:{d:3.16,j:1.7,a:0.57,ub:0.49,sm:0.65},o:{type:"conquer_all"}},
  {id:60,name:"Ember War",hq:[2,24,3,28],c:[2,1,18],pairs:[[432,283,1,1,14],[158,127,0,-1,11],[324,186,1,-1,12],[117,295,1,-1,15],[263,254,1,-1,13],[339,403,0,-1,11]],ai:{d:3.13,j:1.68,a:0.58,ub:0.5,sm:0.66},o:{type:"conquer_all"}},
  {id:61,name:"Steel Net",hq:[2,20,3,28],c:[2,-1,18],pairs:[[205,131,1,-1,14],[341,170,0,-1,13],[137,299,1,-1,12],[293,358,0,-1,14],[246,227,2,-1,16],[382,416,0,-1,13]],ai:{d:3.1,j:1.67,a:0.58,ub:0.5,sm:0.66},o:{type:"conquer_all"}},
  {id:62,name:"Ash Valley",hq:[2,20,3,28],c:[2,-1,18],pairs:[[168,144,1,-1,14],[324,113,0,-1,13],[120,337,2,-1,16],[276,396,0,-1,14],[352,255,1,-1,13],[435,344,0,-1,12]],ai:{d:3.07,j:1.66,a:0.59,ub:0.51,sm:0.67},o:{type:"conquer_all"}},
  {id:63,name:"Dark Ridge",hq:[2,20,3,28],c:[2,-1,18],pairs:[[214,102,1,-1,14],[377,171,0,1,13],[113,260,1,-1,12],[259,319,1,-1,16],[175,388,1,-1,14],[408,287,0,-1,13]],ai:{d:3.05,j:1.65,a:0.59,ub:0.51,sm:0.68},o:{type:"conquer_all"}},
  {id:64,name:"Iron Crown",hq:[2,20,3,28],c:[2,1,18],pairs:[[137,175,1,-1,14],[313,124,0,-1,13],[206,313,1,-1,14],[382,397,0,-1,12],[258,216,2,-1,16],[424,215,0,-1,13]],ai:{d:3.02,j:1.64,a:0.6,ub:0.52,sm:0.68},o:{type:"conquer_all"}},
  {id:65,name:"Blood Road",hq:[2,20,3,28],c:[2,-1,18],pairs:[[180,123,1,1,14],[346,202,0,-1,13],[112,311,1,-1,14],[305,290,1,-1,16],[221,399,1,-1,12],[397,368,0,-1,13]],ai:{d:2.99,j:1.62,a:0.61,ub:0.52,sm:0.69},o:{type:"conquer_all"}},
  {id:66,name:"Storm Eye",hq:[2,20,3,28],c:[2,-1,18],pairs:[[163,196,1,-1,15],[289,105,0,-1,12],[105,344,1,-1,12],[348,313,1,-1,16],[244,267,1,-1,14],[410,176,0,-1,13]],ai:{d:2.96,j:1.61,a:0.61,ub:0.53,sm:0.69},o:{type:"conquer_all"}},
  {id:67,name:"Bone Field",hq:[2,20,3,28],c:[2,-1,18],pairs:[[206,164,1,-1,14],[372,123,0,-1,13],[138,342,2,-1,16],[314,391,0,-1,14],[267,300,1,-1,12],[433,249,0,-1,13]],ai:{d:2.93,j:1.6,a:0.62,ub:0.53,sm:0.7},o:{type:"conquer_all"}},
  {id:68,name:"Grim March",hq:[2,20,3,28],c:[2,1,18],pairs:[[122,167,1,-1,14],[285,146,0,-1,13],[201,285,1,-1,14],[367,334,0,-1,12],[163,383,2,-1,16],[416,427,0,-1,13]],ai:{d:2.91,j:1.59,a:0.62,ub:0.54,sm:0.71},o:{type:"conquer_all"}},
  {id:69,name:"War Drums",hq:[2,20,3,28],c:[2,-1,18],pairs:[[235,125,1,-1,14],[398,204,0,-1,13],[144,253,1,-1,14],[300,362,1,-1,16],[176,181,1,-1,12],[422,320,0,-1,13]],ai:{d:2.88,j:1.58,a:0.63,ub:0.54,sm:0.71},o:{type:"conquer_all"}},
  {id:70,name:"Iron Fist",hq:[2,20,3,28],c:[2,-1,18],pairs:[[158,118,1,1,14],[324,177,0,1,13],[117,286,2,-1,16],[263,245,0,-1,14],[339,394,1,-1,12],[425,283,0,-1,13]],ai:{d:2.85,j:1.56,a:0.63,ub:0.55,sm:0.72},o:{type:"conquer_all"}},
  {id:71,name:"Siege Master",hq:[2,20,3,32],c:[2,-1,18],pairs:[[341,176,2,-1,16],[137,305,0,-1,13],[293,364,1,-1,15],[246,233,3,-1,17],[382,422,1,-1,14],[198,131,0,-1,13]],ai:{d:2.82,j:1.55,a:0.64,ub:0.55,sm:0.72},o:{type:"conquer_all"}},
  {id:72,name:"Citadel",hq:[2,20,3,32],c:[2,1,18],pairs:[[324,119,2,-1,16],[120,328,1,-1,17],[276,387,1,-1,15],[352,246,2,-1,14],[435,335,1,-1,13],[161,144,0,-1,13]],ai:{d:2.79,j:1.54,a:0.64,ub:0.56,sm:0.73},o:{type:"conquer_all"}},
  {id:73,name:"The Gauntlet",hq:[2,20,3,32],c:[2,-1,18],pairs:[[377,177,2,-1,16],[113,266,0,-1,13],[259,325,2,-1,17],[175,394,2,-1,15],[408,293,1,-1,14],[224,102,0,-1,13]],ai:{d:2.76,j:1.53,a:0.65,ub:0.56,sm:0.74},o:{type:"conquer_all"}},
  {id:74,name:"Fire Line",hq:[2,20,3,32],c:[2,-1,18],pairs:[[313,130,2,-1,16],[206,319,0,-1,15],[382,388,1,-1,13],[258,207,3,-1,17],[424,206,1,-1,14],[147,175,0,-1,13]],ai:{d:2.74,j:1.52,a:0.66,ub:0.57,sm:0.74},o:{type:"conquer_all"}},
  {id:75,name:"Iron Storm",hq:[2,20,3,32],c:[2,-1,18],pairs:[[346,193,2,1,16],[112,317,0,-1,15],[305,296,2,-1,17],[221,405,2,-1,13],[397,374,1,-1,14],[173,123,0,-1,13]],ai:{d:2.71,j:1.5,a:0.66,ub:0.57,sm:0.75},o:{type:"conquer_all"}},
  {id:76,name:"Final Gate",hq:[2,20,3,32],c:[2,1,18],pairs:[[289,111,2,-1,15],[105,350,0,-1,13],[348,319,2,-1,17],[244,258,2,-1,15],[410,167,1,-1,14],[156,196,0,-1,14]],ai:{d:2.68,j:1.49,a:0.67,ub:0.58,sm:0.75},o:{type:"conquer_all"}},
  {id:77,name:"War Crown",hq:[2,20,3,32],c:[2,-1,18],pairs:[[372,114,2,-1,16],[138,333,1,1,17],[314,397,1,-1,15],[267,306,2,-1,13],[433,255,1,-1,14],[199,164,0,-1,13]],ai:{d:2.65,j:1.48,a:0.67,ub:0.58,sm:0.76},o:{type:"conquer_all"}},
  {id:78,name:"Doomsday",hq:[2,20,3,32],c:[2,-1,18],pairs:[[285,152,2,-1,16],[201,291,0,-1,15],[367,340,1,-1,13],[163,389,3,-1,17],[416,418,1,-1,14],[132,167,0,-1,13]],ai:{d:2.62,j:1.47,a:0.68,ub:0.59,sm:0.77},o:{type:"conquer_all"}},
  {id:79,name:"Titan Fall",hq:[2,20,3,32],c:[2,-1,18],pairs:[[398,195,2,-1,16],[144,244,0,-1,15],[300,353,2,-1,17],[176,187,2,-1,13],[422,326,1,-1,14],[245,125,0,-1,13]],ai:{d:2.59,j:1.45,a:0.68,ub:0.59,sm:0.77},o:{type:"conquer_all"}},
  {id:80,name:"Red Fortress",hq:[2,20,3,32],c:[2,1,18],pairs:[[324,183,2,1,16],[117,292,1,-1,17],[263,251,1,-1,15],[339,400,2,-1,13],[425,289,1,-1,14],[168,118,0,-1,13]],ai:{d:2.57,j:1.44,a:0.69,ub:0.6,sm:0.78},o:{type:"conquer_all"}},
  {id:81,name:"Hell March",hq:[1,20,3,32],c:[2,-1,18],pairs:[[137,296,2,-1,16],[293,355,0,-1,16],[246,224,2,-1,18],[382,413,2,-1,15],[198,137,1,-1,14],[334,176,0,-1,15]],ai:{d:2.54,j:1.43,a:0.69,ub:0.6,sm:0.78},o:{type:"conquer_all"}},
  {id:82,name:"Iron Tide",hq:[1,20,3,32],c:[2,-1,18],pairs:[[120,334,3,-1,20],[276,393,0,-1,16],[352,252,1,-1,15],[435,341,2,-1,14],[161,150,1,-1,14],[317,119,0,-1,15]],ai:{d:2.51,j:1.42,a:0.7,ub:0.61,sm:0.79},o:{type:"conquer_all"}},
  {id:83,name:"Last Stand",hq:[1,20,3,32],c:[2,-1,18],pairs:[[113,257,2,-1,16],[259,316,1,-1,18],[175,385,1,-1,16],[408,284,2,-1,15],[224,93,1,-1,14],[370,177,0,-1,15]],ai:{d:2.48,j:1.41,a:0.71,ub:0.61,sm:0.8},o:{type:"conquer_all"}},
  {id:84,name:"Grand Siege",hq:[1,20,3,32],c:[2,1,18],pairs:[[206,325,2,-1,18],[382,394,0,1,14],[258,213,2,-1,18],[424,212,2,-1,15],[147,181,1,-1,14],[323,130,0,-1,15]],ai:{d:2.45,j:1.39,a:0.71,ub:0.62,sm:0.8},o:{type:"conquer_all"}},
  {id:85,name:"Overlord",hq:[1,20,3,32],c:[2,-1,18],pairs:[[112,308,2,1,18],[305,287,1,-1,18],[221,396,1,-1,14],[397,365,2,-1,15],[173,114,1,-1,14],[356,193,0,-1,15]],ai:{d:2.42,j:1.38,a:0.72,ub:0.62,sm:0.81},o:{type:"conquer_all"}},
  {id:86,name:"Master Map",hq:[1,18,3,32],c:[2,-1,18],pairs:[[105,356,2,-1,16],[348,325,1,-1,18],[244,264,1,-1,16],[410,173,2,-1,15],[156,202,1,-1,15],[282,111,0,-1,14]],ai:{d:2.4,j:1.37,a:0.72,ub:0.63,sm:0.82},o:{type:"conquer_all"}},
  {id:87,name:"Warlord",hq:[1,18,3,32],c:[2,-1,18],pairs:[[138,339,3,-1,20],[314,388,0,-1,16],[267,297,1,-1,14],[433,246,2,-1,15],[199,155,1,-1,14],[365,114,0,-1,15]],ai:{d:2.37,j:1.36,a:0.73,ub:0.63,sm:0.82},o:{type:"conquer_all"}},
  {id:88,name:"Apex War",hq:[1,18,3,32],c:[2,1,18],pairs:[[201,297,2,-1,18],[367,346,0,-1,14],[163,395,2,-1,18],[416,424,2,-1,15],[132,173,1,-1,14],[278,152,0,-1,15]],ai:{d:2.34,j:1.35,a:0.73,ub:0.64,sm:0.83},o:{type:"conquer_all"}},
  {id:89,name:"Endgame",hq:[1,18,3,32],c:[2,-1,18],pairs:[[144,250,2,-1,18],[300,359,1,-1,18],[176,178,1,-1,14],[422,317,2,-1,15],[245,116,1,-1,14],[391,195,0,-1,15]],ai:{d:2.31,j:1.33,a:0.74,ub:0.64,sm:0.83},o:{type:"conquer_all"}},
  {id:90,name:"Total War",hq:[1,18,3,32],c:[2,-1,18],pairs:[[117,283,3,1,20],[263,257,0,-1,16],[339,406,1,-1,14],[425,295,2,-1,15],[168,124,1,-1,14],[334,183,0,-1,15]],ai:{d:2.28,j:1.32,a:0.74,ub:0.65,sm:0.84},o:{type:"conquer_all"}},
  {id:91,name:"Supreme",hq:[1,18,3,36],c:[2,-1,18],pairs:[[293,361,2,-1,19],[246,230,1,1,19],[382,419,1,-1,16],[198,128,2,-1,15],[334,167,1,-1,16],[147,296,0,-1,15]],ai:{d:2.25,j:1.31,a:0.75,ub:0.65,sm:0.85},o:{type:"conquer_all"}},
  {id:92,name:"Dominion",hq:[1,18,3,36],c:[2,1,18],pairs:[[276,384,2,-1,19],[352,243,0,-1,16],[435,347,1,-1,15],[161,156,2,-1,15],[317,125,1,-1,16],[113,334,1,-1,19]],ai:{d:2.23,j:1.3,a:0.76,ub:0.66,sm:0.85},o:{type:"conquer_all"}},
  {id:93,name:"Conquest",hq:[1,18,3,36],c:[2,-1,18],pairs:[[259,322,3,-1,21],[175,391,0,-1,17],[408,290,1,-1,16],[224,99,2,-1,15],[370,168,1,-1,16],[106,257,0,-1,15]],ai:{d:2.2,j:1.28,a:0.76,ub:0.66,sm:0.86},o:{type:"conquer_all"}},
  {id:94,name:"Armageddon",hq:[1,18,3,36],c:[2,-1,18],pairs:[[382,385,2,-1,17],[258,204,1,-1,19],[424,203,1,-1,16],[147,187,2,-1,15],[323,136,1,-1,16],[199,325,0,-1,17]],ai:{d:2.17,j:1.27,a:0.77,ub:0.67,sm:0.86},o:{type:"conquer_all"}},
  {id:95,name:"Final Crown",hq:[1,18,3,36],c:[2,-1,18],pairs:[[305,293,3,1,21],[221,402,0,-1,15],[397,371,1,-1,16],[173,120,2,-1,15],[356,199,1,-1,16],[122,308,0,-1,17]],ai:{d:2.14,j:1.26,a:0.77,ub:0.67,sm:0.87},o:{type:"conquer_all"}},
  {id:96,name:"Legend I",hq:[1,18,3,36],c:[2,1,18],pairs:[[348,316,3,-1,21],[244,255,0,-1,17],[410,164,1,-1,16],[156,193,2,-1,16],[282,117,1,-1,15],[115,356,0,-1,15]],ai:{d:2.11,j:1.25,a:0.78,ub:0.68,sm:0.88},o:{type:"conquer_all"}},
  {id:97,name:"Legend II",hq:[1,18,3,36],c:[2,-1,18],pairs:[[314,394,2,-1,19],[267,303,0,-1,15],[433,252,1,-1,16],[199,161,2,-1,15],[365,120,1,-1,16],[148,339,1,-1,19]],ai:{d:2.08,j:1.24,a:0.78,ub:0.68,sm:0.88},o:{type:"conquer_all"}},
  {id:98,name:"Legend III",hq:[1,18,3,36],c:[2,-1,18],pairs:[[367,337,2,-1,17],[163,386,1,1,19],[416,415,1,-1,16],[132,164,2,-1,15],[278,143,1,-1,16],[194,297,0,-1,17]],ai:{d:2.06,j:1.22,a:0.79,ub:0.69,sm:0.89},o:{type:"conquer_all"}},
  {id:99,name:"Legend IV",hq:[1,18,3,36],c:[2,-1,18],pairs:[[300,365,3,-1,21],[176,184,0,-1,15],[422,323,1,-1,16],[245,122,2,-1,15],[391,201,1,-1,16],[137,250,0,-1,17]],ai:{d:2.03,j:1.21,a:0.79,ub:0.69,sm:0.89},o:{type:"conquer_all"}},
  {id:100,name:"Legend V",hq:[1,18,3,36],c:[2,1,18],pairs:[[263,248,2,1,20],[339,397,0,-1,16],[425,286,1,-1,17],[168,115,2,-1,16],[334,174,1,-1,17],[110,283,1,-1,20]],ai:{d:2,j:1.2,a:0.8,ub:0.7,sm:0.9},o:{type:"conquer_all"}}
];

function buildNodesFromBlueprint(bp) {
    const b = [];
    const add = (x, y, s, owner, u) => b.push({ x, y, s, owner, u, rc: 0 });
    const [pS, pU, eS, eU] = bp.hq;
    add(86, H - 86, pS, 0, pU);
    add(W - 86, 86, eS, 1, eU);
    const [cS, cOwner, cU] = bp.c;
    // deterministic center jitter from id (keeps handcrafted feel, avoids dead-center-only)
    const cx = W / 2 + (((bp.id * 37) % 21) - 10);
    const cy = H / 2 + (((bp.id * 53) % 21) - 10);
    add(cx, cy, cS, cOwner, cU);
    for (const pair of bp.pairs) {
        const [x, y, s, owner, u] = pair;
        add(x, y, s, owner, u);
        add(W - x, H - y, s, owner, u); // symmetric mirror keeps map fair
    }
    return b;
}

function generateEndlessBlueprint(levelNum) {
    // deterministic seeded endless generator for 101+ (same shape as predefined levels)
    const seed = (levelNum * 2654435761) >>> 0;
    let rs = seed;
    function r() {
        rs = (rs + 0x6d2b79f5) >>> 0;
        let t = rs;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    const t = Math.min(1, (levelNum - 101) / 120); // ramps then caps
    const pairCount = 5 + (levelNum % 2); // 5 or 6
    const pairs = [];
    const used = [];
    for (let p = 0; p < pairCount; p++) {
        let best = null, bestScore = -1;
        for (let tries = 0; tries < 220; tries++) {
            const x = 90 + r() * (W - 180);
            const y = 90 + r() * (H - 180);
            const mx = W - x, my = H - y;
            let score = Math.hypot(x - mx, y - my);
            const pts = [[86,H-86],[W-86,86],[W/2,H/2]].concat(used);
            for (const o of pts) {
                score = Math.min(score, Math.hypot(x - o[0], y - o[1]));
                score = Math.min(score, Math.hypot(mx - o[0], my - o[1]));
            }
            if (score > bestScore) { bestScore = score; best = { x, y }; }
            if (score >= 78) break;
        }
        const bx = Math.round(best.x), by = Math.round(best.y);
        used.push([bx,by]);
        const s = r() < 0.35 ? 0 : r() < 0.7 ? 1 : 2;
        const u = 8 + Math.floor(r() * 10) + Math.floor(t * 8);
        let owner = -1;
        if (p === 0 && r() < 0.35 + t * 0.25) owner = 1;
        if (p === 1 && r() < 0.15 + t * 0.2) owner = 1;
        pairs.push([bx, by, Math.min(4, s + (t > 0.7 && p % 3 === 0 ? 1 : 0)), owner, Math.min(40, u)]);
    }
    const pS = t > 0.5 ? 1 : 2;
    const pU = Math.max(16, 22 - Math.floor(t * 6));
    const eS = 3;
    const eU = Math.min(40, 30 + Math.floor(t * 10));
    const cS = t > 0.4 ? 2 : 1;
    const cOwner = r() < 0.35 + t * 0.25 ? 1 : -1;
    const cU = 12 + Math.floor(t * 10);
    const ai = {
        d: +(2.2 - t * 0.8).toFixed(2),
        j: +(1.3 - t * 0.5).toFixed(2),
        a: +(0.65 + t * 0.25).toFixed(2),
        ub: +(0.55 + t * 0.25).toFixed(2),
        sm: +(0.75 + t * 0.2).toFixed(2),
    };
    return { id: levelNum, name: "Endless " + (levelNum - 100), hq: [pS, pU, eS, eU], c: [cS, cOwner, cU], pairs, ai, o: { type: "conquer_all" } };
}

function levelDefFor(levelNum) {
    const n = Math.max(1, Math.floor(Number(levelNum) || 1));
    if (n <= 100) return LEVEL_BLUEPRINTS[n - 1];
    return generateEndlessBlueprint(n);
}

function newGame(seed, online, levelNum) {
    const lvl = Math.max(1, Math.floor(Number(levelNum) || 1));
    const bp = levelDefFor(lvl);
    const st = {
        seed: seed >>> 0, rs: seed >>> 0,
        t: 0, over: false, winner: -1,
        first: 0, sides: { host: 0, guest: 1 },
        b: [], troops: [], fx: [], nextId: 1,
        aiT: 0, aiOn: true, boost: 1,
        levelNum: lvl, levelName: bp.name || ("Level " + lvl),
        aiCfg: { d: bp.ai.d, j: bp.ai.j, a: bp.ai.a, ub: bp.ai.ub, sm: bp.ai.sm },
        objective: bp.o || { type: "conquer_all" },
        endless: lvl > 100,
    };
    st.first = rand(st) < 0.5 ? 0 : 1;
    const hostSide = online ? (rand(st) < 0.5 ? 0 : 1) : 0;
    st.sides = { host: hostSide, guest: 1 - hostSide };
    st.aiT = st.first === 1 ? st.aiCfg.d * 0.5 + rand(st) * st.aiCfg.j : st.aiCfg.d + rand(st) * st.aiCfg.j;
    st.b = buildNodesFromBlueprint(bp);
    return st;
}

function sendTroop(st, side, from, to, frac) {
    if (!Number.isInteger(from) || !Number.isInteger(to)) return false;
    const s = st.b[from], d = st.b[to];
    if (!s || !d || from === to || s.owner !== side || s.u < 2) return false;
    frac = Math.min(1, Math.max(0.1, frac || 0.5));
    const n = Math.min(Math.floor(s.u), Math.max(1, Math.floor(s.u * frac)));
    s.u -= n;
    pushFx(st, s.x, s.y - RADII[s.s] - 8, "\u2212" + n, "#94a3b8");
    const dist = Math.hypot(d.x - s.x, d.y - s.y) || 1;
    st.troops.push({
        id: st.nextId++, x: s.x, y: s.y, from, to, owner: side, n,
        dx: (d.x - s.x) / dist, dy: (d.y - s.y) / dist, left: dist, dist,
    });
    return true;
}

/* mekanik menambah pasukan ke kota yang sama (dobel-klik / tombol / R) */
function recruit(st, side, i) {
    const d = st.b[i];
    if (!d || d.owner !== side || d.rc > 0) return false;
    d.u = Math.min(capOf(d.s), d.u + RECRUIT_N);
    d.rc = RECRUIT_CD;
    pushFx(st, d.x, d.y - RADII[d.s] - 8, "+" + RECRUIT_N, "#4ade80");
    return true;
}

/* mekanik upgrade kota: bayar pasukan, level & produksi naik */
function upgradeCity(st, side, i) {
    const d = st.b[i];
    if (!d || d.owner !== side || d.s >= MAX_STARS - 1) return false;
    const cost = UPCOST[d.s];
    if (d.u < cost + 4) return false;
    d.u -= cost;
    d.s++;
    pushFx(st, d.x, d.y - RADII[d.s] - 8, "\u2212" + cost, "#f87171");
    pushFx(st, d.x, d.y - RADII[d.s] - 24, "LV" + (d.s + 1), "#4ade80");
    return true;
}

function applyCheat(st, kind, cursor) {
    const mine = st.b.filter((x) => x.owner === 0);
    if (kind === "troops") {
        for (const d of mine) {
            d.u = Math.min(capOf(d.s), d.u + 100);
            pushFx(st, d.x, d.y - RADII[d.s] - 8, "+100", "#4ade80");
        }
    } else if (kind === "upgrade") {
        for (const d of mine) {
            d.s = MAX_STARS - 1;
            pushFx(st, d.x, d.y - RADII[d.s] - 8, "MAX", "#4ade80");
        }
    } else if (kind === "weaken") {
        for (const d of st.b) if (d.owner === 1) {
            d.u = 1;
            pushFx(st, d.x, d.y - 22, "\u2212", "#f87171");
        }
    } else if (kind === "capture") {
        const d = st.b[cursor];
        if (d && d.owner !== 0) {
            d.owner = 0; d.u = 10; d.rc = 0;
            pushFx(st, d.x, d.y - 24, "\u2691", COL[0]);
        }
    } else if (kind === "freeze") st.aiOn = !st.aiOn;
    else if (kind === "turbo") st.boost = st.boost === 1 ? 5 : 1;
}

function resolveArrival(st, tr) {
    const d = st.b[tr.to];
    if (d.owner === tr.owner) {
        d.u = Math.min(capOf(d.s), d.u + tr.n);
        pushFx(st, d.x, d.y - RADII[d.s] - 8, "+" + tr.n, "#4ade80");
        return;
    }
    d.u -= tr.n;
    if (d.u < 0) {
        d.owner = tr.owner; d.u = -d.u; d.rc = 0;
        pushFx(st, d.x, d.y - RADII[d.s] - 8, "\u2691", COL[tr.owner]);
    } else {
        pushFx(st, d.x, d.y - RADII[d.s] - 8, "\u2212" + tr.n, "#f87171");
    }
}

/* AI 1v1 (sisi 1): serang saat unggul, upgrade saat kaya,
   OTHERWISE tumpuk pasukan / recruit. Parameterized by level AI config. */
function aiThink(st) {
    const cfg = st.aiCfg || { a: 0.4, ub: 0.35, sm: 0.5 };
    const mine = st.b.map((x, i) => ({ x, i })).filter((o) => o.x.owner === 1);
    if (!mine.length) return null;
    mine.sort((a, b) => b.x.u - a.x.u);
    const src = mine[0];
    // upgrade bias scales with level
    if (src.x.s < MAX_STARS - 1 && src.x.u >= UPCOST[src.x.s] + 30 && rand(st) < (0.25 + cfg.ub * 0.5))
        return { type: "upgrade", i: src.i };
    const targets = st.b.map((x, i) => ({ x, i }))
        .filter((o) => o.x.owner !== 1)
        .map((o) => ({
            o, cost: o.x.u + Math.hypot(o.x.x - src.x.x, o.x.y - src.x.y) * 0.3 +
                (o.x.owner === -1 ? -8 : 0),
        }))
        .sort((a, b) => a.cost - b.cost);
    const best = targets[0];
    // aggression: lower threshold means AI attacks earlier (harder)
    const aggro = 0.85 - (cfg.a || 0.4) * 0.25; // 0.79 easy -> 0.65 hard
    const minSend = 6 + Math.floor((1 - cfg.sm) * 6);
    if (best && src.x.u >= minSend && best.o.x.u + 6 < src.x.u * aggro)
        return { type: "send", from: src.i, to: best.o.i, frac: 0.65 + cfg.a * 0.2 };
    const second = mine[1];
    if (second && second.x.u > 12)
        return { type: "send", from: second.i, to: src.i, frac: 0.5 };
    // smarter AI recruits less idly when it should attack
    if (src.x.rc <= 0 && src.x.u < (cfg.sm > 0.7 ? 40 : 55)) return { type: "recruit", i: src.i };
    // extra: opportunistic attack from second strongest on high sm
    if (cfg.sm > 0.6 && best && second && second.x.u > best.o.x.u + 10)
        return { type: "send", from: second.i, to: best.o.i, frac: 0.7 };
    return null;
}

function checkEnd(st) {
    if (st.over) return;
    const has = (s) =>
        st.b.some((x) => x.owner === s) || st.troops.some((x) => x.owner === s);
    let w = -1;
    if (st.b.every((x) => x.owner === 0)) w = 0;
    else if (st.b.every((x) => x.owner === 1)) w = 1;
    else if (!has(0) && !has(1)) w = -2;
    else if (!has(0)) w = 1;
    else if (!has(1)) w = 0;
    if (w !== -1) { st.over = true; st.winner = w; }
}

function stepGame(st, dt, withAI) {
    if (st.over) return;
    st.t += dt;
    for (const x of st.b) {
        if (x.owner >= 0) {
            const rate = RATES[x.s] * (x.owner === 0 ? st.boost : 1);
            x.u = Math.min(capOf(x.s), x.u + rate * dt);
        }
        if (x.rc > 0) x.rc = Math.max(0, x.rc - dt);
    }
    if (withAI && st.aiOn) {
        st.aiT -= dt;
        if (st.aiT <= 0) {
            const cfg = st.aiCfg || { d: 3.0, j: 2.0 };
            st.aiT = cfg.d + rand(st) * cfg.j;
            const mv = aiThink(st);
            if (mv) {
                if (mv.type === "send") sendTroop(st, 1, mv.from, mv.to, mv.frac);
                else if (mv.type === "recruit") recruit(st, 1, mv.i);
                else if (mv.type === "upgrade") upgradeCity(st, 1, mv.i);
            }
        }
    }
    for (const tr of st.troops) {
        const step = Math.min(SPEED * dt, tr.left);
        tr.x += tr.dx * step; tr.y += tr.dy * step; tr.left -= step;
        if (tr.left <= 0.01) { tr.done = true; resolveArrival(st, tr); }
    }
    st.troops = st.troops.filter((t) => !t.done);
    st.fx = st.fx.filter((f) => st.t - f.born < FX_TTL);
    checkEnd(st);
}

/* =========================================================
   MOUNT
   ========================================================= */
export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"city-take-over"), GAME_CSS);
    const { mode = "ai", room = null, onExit = () => { } } = context;
    const online = mode === "room" && Boolean(room);
    const isHost = !online || room.isHost;
    const slot = online && !room.isHost ? 1 : 0;
    let roomData = room?.room || null;

    let state = null, guestAt = 0;
    let sel = -1, tgt = -1, hover = -1, frac = 0.5;
    let cheatOpen = false, helpOpen = true, paused = false;
    let raf = 0, lastT = 0, pubT = 0, closed = false;
    let frozenAt = 0, timeAnchor = 0;
    let drag = null, dragPoint = null, pressTimer = 0;
    let lastTap = { i: -1, t: 0 };
    const unsubs = [];
    const uid = Math.random().toString(36).slice(2, 8);
    let progress = online ? { unlocked: 1 } : loadProgress();
    let currentLevel = Math.max(1, Math.floor(progress.unlocked || 1));

    /* Panduan selalu tampil lebih dulu setiap kali game dibuka. */
    /* Pause-aware clock: timeAnchor absorbs every frozen span (help / cheats /
       pause) so neither the bot timers nor guest interpolation jump forward
       after the overlay is closed. */
    const isFrozen = () => paused || helpOpen || cheatOpen;
    const nowMs = () => performance.now() - timeAnchor;

    createGameShell(root, {
      prefix: "ct-app",
      dataKey: "ct",
      boardClass: "ct-panel",
      category: context.category || META.category,
      hud: { hiddenChips: ["turn", "gold", "score", "best"] },
      info: [
        { raw: '<span class="gui-chip">LEVEL <b data-hud="level">1</b><span class="ct-dim">/100</span></span>' },
        { raw: '<span class="gui-chip ct-dim" data-hud="levelName">Boot Camp</span>' },
        { raw: '<span class="gui-chip"><i class="ct-dot" data-dot="you"></i>YOU <b data-hud="youC">1</b>c &middot; <b data-hud="youU">25</b>u</span>' },
        { raw: '<span class="gui-chip"><i class="ct-dot" data-dot="foe"></i>RIVAL <b data-hud="foeC">1</b>c &middot; <b data-hud="foeU">25</b>u</span>' },
        { raw: '<span class="gui-chip ct-dim"><b data-hud="time">0s</b></span>' },
        { raw: '<span class="gui-chip" data-hud="init">FIRST &mdash;</span>' },
        { raw: '<span class="gui-chip" data-status>Ready</span>' },
      ],
      controls: [
        { label: "Next City", attrs: ' data-act="cycle" title="Select next city"' },
        { label: "Recruit +12", attrs: ' data-act="recruit" title="Recruit +12 on selected city"' },
        { label: "Upgrade", attrs: ' data-act="upgrade" title="Upgrade selected city"' },
        { label: "Send 50%", attrs: ' data-act="pct" title="Tap to switch between 50% and 100% send"' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          const svg = mk("svg", {
            class: "ct-map", viewBox: `0 0 ${W} ${H}`,
            preserveAspectRatio: "xMidYMid meet", role: "img",
            "aria-label": "City take over map",
          }, board);
          for (const name of ["paths", "cities", "troops", "fx"]) mk("g", { "data-g": name }, svg);
          return { svg };
        },
      },
      overlays: {
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Mouse & touch", items: [
              "Drag from one of your cities to another, then release to march there. Dragging to your own city reinforces it.",
              "Or simply tap / click your city to select it, then tap / click a destination to send troops.",
              "Double-click or double-tap one of your cities to auto-send troops to its nearest rival / neutral city.",
              "Long-press a city (touch) or right-click it (mouse) to upgrade it — up to 5 stars.",
              "Tap empty space to clear the selection. Tap Send 50% above the map to switch to Send 100%.",
            ] },
            { title: "Buttons", items: [
              "Next picks the next city you own; Recruit and Upgrade act on the selected city.",
              "All actions work with mouse or touch only — no keyboard is required.",
            ] },
            { title: "Rules", items: [
              "Every owned city produces troops over time; higher levels produce faster and hold more troops.",
              "A city holds up to 500 troops at 5 stars. Upgrades spend troops; recruitment adds a one-off +12 with a short cooldown.",
              "Arriving troops reinforce your cities or subtract from a rival / neutral garrison; a depleted city changes owner.",
              "The map is point-symmetric and fair. Capture every city to win.",
              "Campaign: 100 handcrafted levels, then endless generated maps from level 101+. Progress saves locally (v1).",
              "Cheats and pause are offline-only; online rooms stay in sync with the host.",
            ] },
          ],
          note: "Campaign mode · shown every time you play · press H to reopen",
          primary: "Got it", primaryAction: "help-close",
        },
        cheat: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "cheat-close",
          note: "Offline games only",
          cardActions: [
            { key: "cheat", value: "troops", label: "+100 troops (all your cities)", attrs: ' data-cheat-do' },
            { key: "cheat", value: "upgrade", label: "Max upgrade (all your cities)", attrs: ' data-cheat-do' },
            { key: "cheat", value: "weaken", label: "Rival garrison down to 1", attrs: ' data-cheat-do' },
            { key: "cheat", value: "capture", label: "Capture city under cursor", attrs: ' data-cheat-do' },
            { key: "cheat", value: "freeze", label: "Freeze bot: off", attrs: ' data-cheat-do data-lbl="freeze"' },
            { key: "cheat", value: "turbo", label: "Turbo growth \u00d75: off", attrs: ' data-cheat-do data-lbl="turbo"' },
          ],
        },
        pause: { title: "Paused", primary: "Resume", primaryAction: "resume" },
        over: {
          title: '<span data-over-title>Victory</span>',
          body: '<p class="ct-why" data-over-sub></p><p class="ct-why" data-over-level></p>',
          footHTML: '<div class="gui-foot"><span class="gui-note" data-over-note>Press R to retry</span><button class="gui-btn" type="button" data-act="retry"><span class="gui-btn-label">Retry level</span></button><button class="gui-btn gui-primary" type="button" data-ui-action="next" data-act="next"><span class="gui-btn-label" data-lbl="next">Next level</span></button></div>',
        },
      },
    });

    const $ = (s) => root.querySelector(s);
    const $$ = (s) => root.querySelectorAll(s);
    const mapEl = $(".ct-map");
    const layers = {
        paths: $('[data-g="paths"]'), cities: $('[data-g="cities"]'),
        troops: $('[data-g="troops"]'), fx: $('[data-g="fx"]'),
    };
    const statusEl = $("[data-status]");
    const hud = {
        youC: $('[data-hud="youC"]'), youU: $('[data-hud="youU"]'),
        foeC: $('[data-hud="foeC"]'), foeU: $('[data-hud="foeU"]'),
        time: $('[data-hud="time"]'), init: $('[data-hud="init"]'),
        dotYou: $('[data-dot="you"]'), dotFoe: $('[data-dot="foe"]'),
        level: $('[data-hud="level"]'), levelName: $('[data-hud="levelName"]'),
    };
    const lbl = {
        recruit: $('[data-act="recruit"] .gui-btn-label'),
        upgrade: $('[data-act="upgrade"] .gui-btn-label'),
        pct: $('[data-act="pct"] .gui-btn-label'),
        freeze: $('[data-lbl="freeze"]'), turbo: $('[data-lbl="turbo"]'),
    };
    /* cheat toggle labels keep their <em> state badge; only the text node changes */
    const setToggleLabel = (node, text) => {
        if (!node) return;
        const first = node.firstChild;
        if (first && first.nodeType === 3) first.nodeValue = text;
        else node.textContent = text;
    };
    const btn = {
        cycle: $('[data-act="cycle"]'),
        recruit: $('[data-act="recruit"]'),
        upgrade: $('[data-act="upgrade"]'),
    };
    const ov = {
        over: $('[data-ov="over"]'),
        pause: $('[data-ov="pause"]'),
        cheat: online ? null : $('[data-ov="cheat"]'),
        help: $('[data-ov="help"]'),
    };
    const overTitle = $("[data-over-title]");
    const overSub = $("[data-over-sub]");
    const overLevel = $("[data-over-level]");
    const overNote = $("[data-over-note]");

    const mySide = () => (state ? state.sides[isHost ? "host" : "guest"] : 0);
    const cursor = () => (tgt >= 0 ? tgt : hover);
    const f1 = (n) => n.toFixed(1);

    /* ---------- render ---------- */
    function render() {
        const now = nowMs();
        if (!state) {
            statusEl.textContent = "Waiting for host\u2026";
            syncUI();
            return;
        }
        const my = mySide(), foe = 1 - my;
        if (sel >= 0 && (!state.b[sel] || state.b[sel].owner !== my)) { sel = -1; tgt = -1; }
        if (tgt === sel) tgt = -1;
        const ex = online && !isHost && !frozenAt
            ? Math.max(0, Math.min(0.25, (now - guestAt) / 1000)) : 0;
        const tNow = state.t + ex;
        const cur = cursor();

        /* garis bantu: jalur semua pasukan + garis bidik sel->kursor */
        let s = "";
        for (const tr of state.troops) {
            const a = state.b[tr.from], b = state.b[tr.to];
            s += '<line class="ct-path" x1="' + f1(a.x) + '" y1="' + f1(a.y) +
                '" x2="' + f1(b.x) + '" y2="' + f1(b.y) + '" stroke="' +
                COL[tr.owner] + '" stroke-opacity=".3" stroke-width="1.5"/>';
        }
        if (sel >= 0 && cur >= 0 && cur !== sel && state.b[sel] && state.b[cur]) {
            const a = state.b[sel], b = state.b[cur];
            s += '<line class="ct-aim" x1="' + f1(a.x) + '" y1="' + f1(a.y) +
                '" x2="' + f1(b.x) + '" y2="' + f1(b.y) +
                '" stroke="#e2e8f0" stroke-opacity=".6" stroke-width="1.5"/>';
        } else if (drag && drag.moved && drag.mine && dragPoint && state.b[sel]) {
            const a = state.b[sel];
            s += '<line class="ct-aim" x1="' + f1(a.x) + '" y1="' + f1(a.y) +
                '" x2="' + f1(dragPoint.x) + '" y2="' + f1(dragPoint.y) +
                '" stroke="#e2e8f0" stroke-opacity=".5" stroke-width="1.5" stroke-dasharray="5 5"/>';
            s += '<circle class="ct-aim" cx="' + f1(dragPoint.x) + '" cy="' + f1(dragPoint.y) +
                '" r="5" fill="none" stroke="#e2e8f0" stroke-opacity=".6" stroke-width="1.5"/>';
        }
        layers.paths.innerHTML = s;

        /* kota */
        s = "";
        state.b.forEach((d, i) => {
            const r = RADII[d.s];
            const c = d.owner < 0 ? NEUTRAL : COL[d.owner];
            const x = f1(d.x), y = f1(d.y);
            s += '<g class="ct-city" data-i="' + i + '">';
            s += '<title>' + (d.owner < 0 ? "Neutral" : d.owner === my ? "Yours" : "Rival") +
                " · " + (d.s + 1) + "/" + MAX_STARS + " stars · " +
                Math.floor(d.u) + "/" + capOf(d.s) + " troops</title>";
            s += '<circle class="ct-hit" cx="' + x + '" cy="' + y + '" r="' + (r + 18) + '"/>';
            s += '<circle cx="' + x + '" cy="' + y + '" r="' + (r + 4) +
                '" fill="none" stroke="' + c + '" stroke-opacity=".45" stroke-width="1.5"/>';
            if (i === sel)
                s += '<circle class="ct-selring" cx="' + x + '" cy="' + y + '" r="' + (r + 8) +
                    '" fill="none" stroke="#f8fafc" stroke-width="1.5"/>';
            else if (sel >= 0 && i === cur)
                s += '<circle cx="' + x + '" cy="' + y + '" r="' + (r + 8) +
                    '" fill="none" stroke="#f8fafc" stroke-opacity=".7" stroke-width="1.2" stroke-dasharray="3 4"/>';
            s += '<circle cx="' + x + '" cy="' + y + '" r="' + r +
                '" fill="#0f172a" stroke="' + c + '" stroke-width="2.5"/>';
            if (d.owner === my && d.rc > 0) {
                const p = ((d.rc / RECRUIT_CD) * 100).toFixed(1);
                s += '<circle cx="' + x + '" cy="' + y + '" r="' + (r + 4) +
                    '" fill="none" stroke="#f8fafc" stroke-opacity=".35" stroke-width="2" pathLength="100" stroke-dasharray="' +
                    p + ' 100" transform="rotate(-90 ' + x + " " + y + ')"/>';
            }
            /* bintang di atas kota: 1..5 sesuai level, sisanya kosong */
            s += '<g class="ct-stars">';
            for (let k = 0; k < MAX_STARS; k++) {
                const sx = f1(d.x + (k - (MAX_STARS - 1) / 2) * 7.6);
                const sy = f1(d.y - r - 11);
                s += '<path class="ct-star" d="' + STAR_PATH + '" transform="translate(' + sx + " " + sy + ')" fill="' +
                    (k <= d.s ? c : "#64748b") + '" fill-opacity="' + (k <= d.s ? "1" : ".4") + '"/>';
            }
            s += "</g>";
            s += '<text class="ct-u" x="' + x + '" y="' + f1(d.y + 4) + '">' +
                Math.floor(d.u) + "</text></g>";
        });
        layers.cities.innerHTML = s;

        /* pasukan: kerumunan lingkaran sejumlah setengah jumlah pasukan */
        s = "";
        for (const tr of state.troops) {
            const adv = online && !isHost ? Math.min(SPEED * ex, tr.left) : 0;
            const px = tr.x + tr.dx * adv, py = tr.y + tr.dy * adv;
            const traveled = tr.dist - tr.left + adv;
            const dots = Math.min(16, Math.max(1, Math.round(tr.n / 2)));
            s += '<g>';
            for (let k = dots - 1; k >= 0; k--) {
                const back = Math.min(k * 7, traveled);
                const wob = Math.sin(tNow * 5 + tr.id * 1.7 + k * 1.35) * 3.2;
                const dx2 = px - tr.dx * back - tr.dy * wob;
                const dy2 = py - tr.dy * back + tr.dx * wob;
                s += '<circle cx="' + f1(dx2) + '" cy="' + f1(dy2) + '" r="' +
                    (k === 0 ? 4.2 : 2.6) + '" fill="' + COL[tr.owner] +
                    '" stroke="#0b1220" stroke-width="1"/>';
            }
            s += '<text class="ct-tn" x="' + f1(px) + '" y="' + f1(py - 10) +
                '" fill="' + COL[tr.owner] + '">' + tr.n + "</text></g>";
        }
        layers.troops.innerHTML = s;

        /* animasi angka +/- melayang */
        s = "";
        if (!state.over) {
            for (const fx of state.fx) {
                const age = tNow - fx.born;
                if (age < 0 || age >= FX_TTL) continue;
                s += '<text class="ct-fx" x="' + f1(fx.x) + '" y="' + f1(fx.y - age * 26) +
                    '" fill="' + fx.c + '" opacity="' + (1 - age / FX_TTL).toFixed(2) +
                    '">' + fx.txt + "</text>";
            }
        }
        layers.fx.innerHTML = s;

        /* HUD & tombol */
        const sum = (side) => {
            let c = 0, u = 0;
            for (const d of state.b) if (d.owner === side) { c++; u += d.u; }
            for (const t of state.troops) if (t.owner === side) u += t.n;
            return { c, u: Math.floor(u) };
        };
        const you = sum(my), rival = sum(foe);
        hud.youC.textContent = you.c; hud.youU.textContent = you.u;
        hud.foeC.textContent = rival.c; hud.foeU.textContent = rival.u;
        hud.time.textContent = Math.floor(state.t) + "s";
        hud.init.textContent = "FIRST " + (state.first === my
            ? "YOU" : (online ? "RIVAL" : "BOT"));
        hud.dotYou.style.background = COL[my];
        hud.dotFoe.style.background = COL[foe];
        if (hud.level) hud.level.textContent = String(state.levelNum || 1);
        if (hud.levelName) hud.levelName.textContent = state.endless ? ("Endless " + ((state.levelNum || 101) - 100)) : (state.levelName || "");

        const d = sel >= 0 ? state.b[sel] : null;
        const canAct = Boolean(d) && d.owner === my && !state.over;
        btn.cycle.disabled = you.c === 0 || state.over;
        btn.recruit.disabled = !canAct || d.rc > 0;
        lbl.recruit.textContent = canAct && d.rc > 0
            ? "Recruit " + Math.ceil(d.rc) + "s" : "Recruit +12";
        btn.upgrade.disabled = !canAct || d.s >= MAX_STARS - 1 || d.u < UPCOST[d.s] + 4;
        lbl.upgrade.textContent = !canAct ? "Upgrade"
            : d.s >= MAX_STARS - 1 ? "Upgrade MAX"
                : "Upgrade \u2212" + UPCOST[d.s] + "u";
        lbl.pct.textContent = frac === 0.5 ? "Send 50%" : "Send 100%";
        if (!online && lbl.freeze) {
            setToggleLabel(lbl.freeze, "Freeze bot: " + (state.aiOn ? "off" : "on"));
            setToggleLabel(lbl.turbo, "Turbo growth \u00d75: " + (state.boost === 1 ? "off" : "on"));
            lbl.freeze.classList.toggle("on", !state.aiOn);
            lbl.turbo.classList.toggle("on", state.boost !== 1);
            const fe = lbl.freeze.querySelector("em"), te = lbl.turbo.querySelector("em");
            if (fe) fe.textContent = state.aiOn ? "OFF" : "ON";
            if (te) te.textContent = state.boost === 1 ? "OFF" : "ON";
        }

        /* status & overlay akhir */
        if (state.over) {
            const won = state.winner === my;
            statusEl.textContent = won ? "Victory" : state.winner === -2 ? "Draw" : "Defeat";
            overTitle.textContent = won ? "Victory" : state.winner === -2 ? "Draw" : "Defeat";
            overTitle.className = won ? "win" : "lose";
            overSub.textContent = you.c + "/" + state.b.length + " cities \u00b7 " +
                you.u + " troops \u00b7 " + Math.floor(state.t) + "s";
            const lvlLabel = state.endless ? ("Endless " + ((state.levelNum || 101) - 100)) : ("Level " + (state.levelNum || 1) + " / 100");
            const name = state.levelName ? (" — " + state.levelName) : "";
            if (overLevel) overLevel.textContent = lvlLabel + name + (won ? " cleared!" : "");
            if (overNote) overNote.textContent = won ? "Press Enter/Space for next level" : "Press R to retry";
            const nextBtn = root.querySelector('[data-act="next"]');
            if (nextBtn) {
                nextBtn.disabled = (online && !isHost) || !won;
                const lblNext = nextBtn.querySelector('[data-lbl="next"]');
                if (lblNext) lblNext.textContent = state.levelNum >= 100 ? "Next endless" : "Next level";
            }
            const retryBtn = root.querySelector('[data-act="retry"]');
            if (retryBtn) retryBtn.disabled = online && !isHost;
        } else {
            statusEl.textContent = state.t < 6
                ? (state.first === my ? "You move first"
                    : online ? "Rival moves first" : "Bot moves first")
                : "You are " + SIDE_NAME[my];
        }
        syncUI();
    }

    /* ---------- overlays & pause ---------- */
    function syncUI() {
        /* Freeze the clock for any blocking overlay, not just Pause. */
        const frozen = isFrozen();
        if (frozen && !frozenAt) {
            frozenAt = performance.now();
            lastT = 0;
        } else if (!frozen && frozenAt) {
            timeAnchor += performance.now() - frozenAt;
            frozenAt = 0;
            lastT = 0;
            guestAt = nowMs(); // no negative interpolation for the guest after a long overlay
        }
        const resultOpen = Boolean(state && state.over);
        ov.over.hidden = !resultOpen || cheatOpen || helpOpen || paused;
        ov.pause.hidden = !paused || cheatOpen || helpOpen;
        if (ov.cheat) ov.cheat.hidden = !cheatOpen || helpOpen;
        ov.help.hidden = !helpOpen;
        const cbtn = root.querySelector("[data-cheats]");
        if (cbtn) cbtn.classList.toggle("on", cheatOpen);
        const pbtn = root.querySelector("[data-pause]");
        if (pbtn) {
            const label = pbtn.querySelector(".gui-btn-label");
            if (label) label.textContent = paused ? "Resume" : "Pause";
            pbtn.setAttribute("aria-label", paused ? "Resume" : "Pause");
            pbtn.disabled = online;
        }
    }

    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatOpen = false;
        render();
    }

    function toggleCheats(on) {
        if (online) return;
        cheatOpen = typeof on === "boolean" ? on : !cheatOpen;
        if (cheatOpen) helpOpen = false;
        render();
    }

    function togglePause(on) {
        if (online) return;
        const next = typeof on === "boolean" ? on : !paused;
        if (next === paused) return;
        paused = next; // syncUI() absorbs the frozen span in timeAnchor
        render();
    }

    /* ---------- alur & sinkronisasi ---------- */
    function publish() {
        render();
        if (online && isHost) room.publishState(state).catch(console.warn);
    }

    function unlockIfWon() {
        if (!state || !state.over || online) return;
        const my = mySide();
        if (state.winner === my) {
            const next = Math.max(1, (state.levelNum || 1) + 1);
            if (next > (progress.unlocked || 1)) {
                progress = { unlocked: next };
                saveProgress(progress);
            }
        }
    }

    function startLevel(levelNum) {
        currentLevel = Math.max(1, Math.floor(Number(levelNum) || 1));
        state = newGame((Math.random() * 1e9) | 0, online, currentLevel);
        sel = tgt = hover = -1;
        cheatOpen = false;
        paused = false;
        lastTap = { i: -1, t: 0 };
        lastT = 0; pubT = 0;
        publish(); // helpOpen is left untouched: the guide stays up on first launch
    }

    function startLocal() {
        // campaign: start at current unlocked/selected level
        startLevel(currentLevel);
    }

    function applyAction(a, actorSlot) {
        if (!state || !a || typeof a !== "object") return;
        const side = state.sides[actorSlot === 0 ? "host" : "guest"];
        if (a.type === "rematch" || a.type === "retry") {
            if (!online || actorSlot === 0 || state.over) startLevel(currentLevel);
            return;
        }
        if (a.type === "next") {
            if (!online || actorSlot === 0 || state.over) {
                const base = state ? (state.levelNum || currentLevel) : currentLevel;
                const won = state && state.over && state.winner === mySide();
                const next = won ? base + 1 : base;
                startLevel(next);
            }
            return;
        }
        if (state.over) return;
        if (a.type === "send")
            sendTroop(state, side, a.from | 0, a.to | 0, +a.frac || 0.5);
        else if (a.type === "recruit") recruit(state, side, a.i | 0);
        else if (a.type === "upgrade") upgradeCity(state, side, a.i | 0);
        else if (a.type === "cheat" && !online && actorSlot === 0)
            applyCheat(state, String(a.kind), cursor());
        publish();
    }

    function submitAction(a) {
        if (online && !isHost) { room.sendAction(a).catch(console.warn); return; }
        applyAction(a, slot);
    }

    /* ---------- frame ---------- */
    function frame(t) {
        raf = requestAnimationFrame(frame);
        if (closed) return;
        if (!lastT) lastT = t;
        const dt = Math.min(0.05, (t - lastT) / 1000);
        lastT = t;
        if (state && !state.over && !isFrozen() && (!online || isHost)) {
            stepGame(state, dt, !online);
            if (state.over) unlockIfWon();
            if (online) {
                pubT += dt;
                if (pubT >= 0.12 || state.over) {
                    pubT = 0;
                    room.publishState(state).catch(console.warn);
                }
            }
        }
        render();
    }

    /* ---------- input: mouse / touch ---------- */
    function interact(i) {
        if (!state || state.over || paused || cheatOpen || helpOpen) return;
        const d = state.b[i];
        if (!d) return;
        if (d.owner === mySide()) {
            if (sel === i) submitAction({ type: "recruit", i }); // kota sama = tambah pasukan
            else { sel = i; tgt = -1; }
        } else if (sel >= 0) {
            submitAction({ type: "send", from: sel, to: i, frac }); // serang / reinforce
            tgt = -1;
        }
    }

    function cycleSel(dir) {
        if (!state || state.over) return;
        const own = state.b.map((x, i) => i).filter((i) => state.b[i].owner === mySide());
        if (!own.length) return;
        const pos = own.indexOf(sel);
        sel = own[(pos + dir + own.length) % own.length];
        tgt = -1;
    }

    function cycleTgt(dir) {
        if (!state || state.over || sel < 0) return;
        const all = state.b.map((x, i) => i).filter((i) => i !== sel);
        const pos = all.indexOf(tgt);
        tgt = all[(pos + dir + all.length) % all.length];
    }

    /* Kota terdekat yang belum kita kuasai; bila semua sudah punya, kota terdekat saja. */
    function nearestTarget(from) {
        if (!state || !state.b[from]) return -1;
        const s = state.b[from], my = mySide();
        let best = -1, bd = Infinity, fallback = -1, fd = Infinity;
        state.b.forEach((d, i) => {
            if (i === from) return;
            const dist = Math.hypot(d.x - s.x, d.y - s.y);
            if (dist < fd) { fd = dist; fallback = i; }
            if (d.owner !== my && dist < bd) { bd = dist; best = i; }
        });
        return best >= 0 ? best : fallback;
    }

    /* Upgrade dari gesture apa pun: kasih tahu kenapa gagal, bukan diam saja. */
    function playerUpgrade(i) {
        const d = state && state.b[i];
        if (!d || d.owner !== mySide() || state.over || isFrozen()) return;
        if (d.s >= MAX_STARS - 1) {
            pushFx(state, d.x, d.y - RADII[d.s] - 8, "MAX", "#f87171");
        } else if (d.u < UPCOST[d.s] + 4) {
            pushFx(state, d.x, d.y - RADII[d.s] - 8,
                "NEED " + Math.ceil(UPCOST[d.s] + 4 - d.u) + "u", "#f87171");
        } else {
            submitAction({ type: "upgrade", i });
            return;
        }
        render();
    }

    function handleClick(e) {
        const t = e.target;
        if (!t || !t.closest) return;
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-cheats]")) { toggleCheats(); return; }
        if (t.closest("[data-cheat-close]")) { cheatOpen = false; render(); return; }
        if (t.closest("[data-pause]")) {
            if (helpOpen) toggleHelp(false);
            else if (cheatOpen) toggleCheats(false);
            else togglePause();
            return;
        }
        if (t.closest("[data-resume]")) { togglePause(false); return; }
        if (t.closest("[data-restart]") || t.closest('[data-act="retry"]') || t.closest('[data-act="rematch"]')) {
            submitAction({ type: "retry" }); return;
        }
        if (t.closest('[data-act="next"]')) {
            submitAction({ type: "next" }); return;
        }
        const cheatBtn = t.closest("[data-cheat-do]");
        if (cheatBtn) { submitAction({ type: "cheat", kind: cheatBtn.dataset.cheat }); return; }

        const b = t.closest("[data-act]");
        if (b) {
            const a = b.dataset.act;
            if (a === "cycle") cycleSel(1);
            else if (a === "recruit" && sel >= 0) submitAction({ type: "recruit", i: sel });
            else if (a === "upgrade" && sel >= 0) playerUpgrade(sel);
            else if (a === "pct") frac = frac === 0.5 ? 1 : 0.5;
            render();
            return;
        }
    }

    /* Peta sepenuhnya dikendalikan pointer (mouse / pen / touch).
       Klik, dobel-klik, drag, dan long-press semuanya lewat pointer events. */
    function mapPoint(e) {
        if (!mapEl.createSVGPoint || !mapEl.getScreenCTM) return null;
        try {
            const p = mapEl.createSVGPoint();
            p.x = e.clientX; p.y = e.clientY;
            return p.matrixTransform(mapEl.getScreenCTM().inverse());
        } catch (_) { return null; }
    }

    function cityAt(e) {
        const el = document.elementFromPoint?.(e.clientX, e.clientY);
        const node = el && el.closest ? el.closest("[data-i]") : null;
        if (node && mapEl.contains(node)) return +node.dataset.i;
        const p = mapPoint(e);
        if (!p || !state) return -1;
        let best = -1, bestDist = Infinity;
        state.b.forEach((d, i) => {
            const dist = Math.hypot(d.x - p.x, d.y - p.y);
            if (dist < RADII[d.s] + 24 && dist < bestDist) { bestDist = dist; best = i; }
        });
        return best;
    }

    function clearPress() {
        if (pressTimer) { clearTimeout(pressTimer); pressTimer = 0; }
        if (drag) {
            try { mapEl.releasePointerCapture?.(drag.id); } catch (_) { /* noop */ }
        }
        drag = null;
        dragPoint = null;
        mapEl.classList.remove("dragging");
    }

    function handlePointerDown(e) {
        if (e.pointerType === "mouse" && e.button !== 0) return;
        if (!state || state.over || isFrozen()) return;
        const i = cityAt(e);
        if (i < 0) {
            sel = -1; tgt = -1; hover = -1;
            lastTap = { i: -1, t: 0 };
            render();
            return;
        }
        hover = i;
        drag = {
            id: e.pointerId, from: i, sx: e.clientX, sy: e.clientY,
            mine: state.b[i].owner === mySide(), moved: false, long: false,
        };
        dragPoint = mapPoint(e);
        try { mapEl.setPointerCapture?.(e.pointerId); } catch (_) { /* noop */ }
        if (drag.mine) {
            /* Long-press upgrades the city (touch-friendly alternative to U). */
            pressTimer = setTimeout(() => {
                if (drag && !drag.moved && !drag.long) {
                    drag.long = true;
                    playerUpgrade(drag.from);
                }
            }, 550);
        }
        e.preventDefault();
    }

    function handlePointerMove(e) {
        hover = cityAt(e);
        if (drag) {
            if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 8) {
                drag.moved = true;
                if (pressTimer) { clearTimeout(pressTimer); pressTimer = 0; }
                mapEl.classList.add("dragging");
            }
            dragPoint = mapPoint(e);
            if (drag.moved && drag.mine) tgt = hover >= 0 && hover !== drag.from ? hover : -1;
        }
        render();
    }

    function handlePointerUp(e) {
        if (!drag) return;
        const press = drag;
        const to = cityAt(e);
        clearPress();
        if (!state || state.over || isFrozen()) { render(); return; }
        if (press.moved) {
            if (press.mine && to >= 0 && to !== press.from) {
                submitAction({ type: "send", from: press.from, to, frac });
            } else if (press.mine) {
                sel = press.from; tgt = -1;
            }
            lastTap = { i: -1, t: 0 };
        } else if (!press.long && to >= 0) {
            const now = performance.now();
            const mine = state.b[to] && state.b[to].owner === mySide();
            const dbl = lastTap.i === to && now - lastTap.t < 340;
            lastTap = dbl ? { i: -1, t: 0 } : { i: to, t: now };
            if (dbl && mine) {
                /* Auto-kirim ke kota terdekat yang belum kita kuasai. */
                const dest = nearestTarget(to);
                sel = to;
                if (dest >= 0 && dest !== to) {
                    submitAction({ type: "send", from: to, to: dest, frac });
                    tgt = -1;
                }
            } else {
                interact(to);
            }
        } else {
            lastTap = { i: -1, t: 0 };
        }
        tgt = -1;
        render();
        e.preventDefault();
    }

    function handlePointerCancel() { clearPress(); render(); }

    function handleLeave() { if (!drag) hover = -1; }

    function handleCtx(e) {
        e.preventDefault();
        const i = cityAt(e);
        if (i >= 0 && state && !state.over && !isFrozen() &&
            state.b[i].owner === mySide()) {
            playerUpgrade(i); // right-click = upgrade
        } else {
            sel = -1; tgt = -1; render();
        }
    }

    /* ---------- input: keyboard (help > cheats > pause > Esc > actions) ---------- */
    function handleKey(e) {
        if (closed || !root.isConnected) return;
        const t = e.target;
        if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" ||
            t.tagName === "SELECT" || t.isContentEditable)) return;
        const c = e.code;
        let used = true;
        if (c === "KeyH") toggleHelp();
        else if (c === "KeyC") { if (!online) toggleCheats(); }
        else if (c === "KeyP" || c === "Escape") {
            if (helpOpen) toggleHelp(false);
            else if (cheatOpen) toggleCheats(false);
            else if (c === "KeyP") togglePause();
            else { if (tgt >= 0) tgt = -1; else sel = -1; render(); }
        }
        else if (c === "Enter" || c === "Space") {
            if (helpOpen) toggleHelp(false);
            else if (cheatOpen) toggleCheats(false);
            else if (paused) togglePause(false);
            else if (state && state.over) {
                const won = state.winner === mySide();
                submitAction({ type: won ? "next" : "retry" });
            }
            else {
                const cur = cursor();
                if (sel >= 0 && cur >= 0 && cur !== sel) {
                    submitAction({ type: "send", from: sel, to: cur, frac });
                    tgt = -1;
                } else if (sel < 0) cycleSel(1);
            }
        }
        else if (helpOpen || cheatOpen || paused) used = false;
        else if (c === "KeyR" || c === "KeyN") { if (!online) submitAction({ type: "retry" }); }
        else if (c === "ArrowLeft" || c === "KeyA") cycleSel(-1);
        else if (c === "ArrowRight" || c === "KeyD") cycleSel(1);
        else if (c === "ArrowUp" || c === "KeyW") cycleTgt(-1);
        else if (c === "ArrowDown" || c === "KeyS") cycleTgt(1);
        else if (c === "KeyG") { if (sel >= 0) submitAction({ type: "recruit", i: sel }); }
        else if (c === "KeyU") { if (sel >= 0) playerUpgrade(sel); }
        else if (c === "KeyF") { frac = frac === 0.5 ? 1 : 0.5; render(); }
        else used = false;
        if (used) e.preventDefault();
    }

    root.addEventListener("click", handleClick);
    mapEl.addEventListener("pointerdown", handlePointerDown);
    mapEl.addEventListener("pointermove", handlePointerMove);
    mapEl.addEventListener("pointerup", handlePointerUp);
    mapEl.addEventListener("pointercancel", handlePointerCancel);
    mapEl.addEventListener("pointerleave", handleLeave);
    mapEl.addEventListener("contextmenu", handleCtx);
    document.addEventListener("keydown", handleKey);

    /* ---------- mode AI / room ---------- */
    if (online) {
        const u1 = room.onRoom((nextRoom) => { roomData = nextRoom; });
        if (typeof u1 === "function") unsubs.push(u1);
        if (isHost) {
            startLocal(); // host权威: simulasi + publish state
            const u2 = room.onAction((a) => applyAction(a, 1));
            if (typeof u2 === "function") unsubs.push(u2);
        } else {
            const u3 = room.onState((ns) => {
                if (closed || !ns) return;
                state = ns;
                guestAt = nowMs();
            });
            if (typeof u3 === "function") unsubs.push(u3);
        }
    } else {
        startLocal();
    }
    raf = requestAnimationFrame(frame);

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"city-take-over"));
            closed = true;
            cancelAnimationFrame(raf);
            clearPress();
            root.removeEventListener("click", handleClick);
            mapEl.removeEventListener("pointerdown", handlePointerDown);
            mapEl.removeEventListener("pointermove", handlePointerMove);
            mapEl.removeEventListener("pointerup", handlePointerUp);
            mapEl.removeEventListener("pointercancel", handlePointerCancel);
            mapEl.removeEventListener("pointerleave", handleLeave);
            mapEl.removeEventListener("contextmenu", handleCtx);
            document.removeEventListener("keydown", handleKey);
            unsubs.forEach((f) => { try { f(); } catch (_) { /* noop */ } });
            root.replaceChildren();
        },
    };
}

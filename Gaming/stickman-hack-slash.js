/* ==== GAME: stickman-hack-slash.js ==== */
/*
  Stickman Hack Slash — realtime 2D side-scroller.
  Balapan pedang melawan BOT (mode ai) atau pemain lain (mode room).
  - Template: export META + mount(root, context).
  - Level dibangkitkan acak dari seed, DIJAMIN bisa diselesaikan
    (jarak lubang & kenaikan platform dibatasi fisika lompat).
  - Multiplayer: host mensimulasikan dunia & publish state ~10Hz,
    guest mengirim input dan render dengan interpolasi.
*/

import { iconSVG } from "../JS/icons.js";
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

export const META = {
    id: "stickman-hack-slash", // harus sama dengan nama file (tanpa .js)
    name: "Stickman Hack Slash",
    category: "action",
    catLabel: "Action",
    desc: "Balapan pedang 2D side-scrolling: tebas musuh, lompati jurang, dan capai bendera sebelum bot atau lawanmu.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="17" cy="15" r="5"/><path d="M17 20v13M17 24l-6 7M17 24l4-9M17 33l-5 9M17 33l5 9"/><path d="M21 15L38 5" stroke="#e2e8f0" stroke-width="4"/><path d="M9 41a17 17 0 0 1 5-24" stroke="#fde047" stroke-width="2.5" stroke-dasharray="4 3"/></svg>',
    bg: ["#7f1d1d", "#1e1b4b"],
    bestKey: "stickmanHsBest",
};

/* CSS gameplay (recovered from git history; board-top overlay z-3, modals z-4 via game-ui). */
const GAME_CSS = `
  .hs-app .hs-statusdot{width:7px;height:7px;border-radius:50%;background:#34d399;display:inline-block;animation:hsPulse 2s infinite;flex:none}
  @keyframes hsPulse{50%{opacity:.35}}
  .hs-app .hs-hpbar{width:90px;height:7px;background:#1e2749;border-radius:99px;overflow:hidden;display:inline-block;vertical-align:middle}
  .hs-app .hs-hpfill{height:100%;width:100%;background:#34d399;border-radius:99px;transition:width .15s,background .3s;display:block}
  .hs-app .hs-progress{position:relative;width:120px;height:10px;background:#10152b;border:1px solid #232b52;border-radius:99px;flex:none;display:inline-block;vertical-align:middle}
  .hs-app .hs-pdot{position:absolute;top:50%;width:10px;height:10px;border-radius:50%;transform:translate(-50%,-50%);transition:left .12s linear;border:2px solid #0b0e1a;z-index:2}
  .hs-app .hs-pflag{position:absolute;right:4px;top:50%;transform:translateY(-50%);font-size:9px;line-height:1}
  .hs-app .hs-cptick{position:absolute;top:-2px;bottom:-2px;width:2px;background:#334155;border-radius:2px}
  .hs-app .hs-panel{position:relative;width:100%;aspect-ratio:16/9;min-height:260px;background:#0b0e1a;border:1px solid #1f2748;border-radius:14px;overflow:hidden}
  .hs-app .hs-canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;cursor:crosshair}
  .hs-app .hs-banner{position:absolute;top:24%;left:0;right:0;text-align:center;font-size:clamp(20px,4vw,34px);font-weight:800;color:#fff;letter-spacing:2px;text-shadow:0 4px 18px #000;pointer-events:none;z-index:2;animation:hsPop .45s ease}
  .hs-app .hs-banner[hidden]{display:none}
  @keyframes hsPop{0%{transform:scale(.6);opacity:0}60%{transform:scale(1.08)}100%{transform:scale(1);opacity:1}}
  .hs-app .hs-vbtn{width:62px;height:62px;border-radius:50%;border:1px solid rgba(148,163,184,.35);background:rgba(15,20,40,.55);color:#e2e8f0;display:flex;align-items:center;justify-content:center;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;touch-action:none;backdrop-filter:blur(2px);cursor:pointer}
  .hs-app .hs-vbtn svg{width:26px;height:26px;pointer-events:none}
  .hs-app .hs-vbtn:active{transform:scale(.92);background:rgba(125,211,252,.25)}
  .hs-app .hs-vbtn.jmp{border-color:rgba(125,211,252,.55);color:#7dd3fc}
  .hs-app .hs-vbtn.atk{border-color:rgba(253,224,71,.55);color:#fde047}
  @media (max-width:640px){
    .hs-app .hs-progress{width:84px}
    .hs-app .hs-hpbar{width:60px}
  }
  @media (max-width:390px){.hs-app .hs-vbtn{width:56px;height:56px}}
  @media (prefers-reduced-motion:reduce){.hs-app *{animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important}}
`;

/* ============================================================
   BAGIAN MURNI (tanpa DOM) — konstanta fisika & generator level.
   Angka di bawah sudah divalidasi lewat simulasi ribuan level.
   ============================================================ */
const G = 2200;            // gravitasi px/dtk^2
const JUMP = 820;          // kecepatan lompat (apex ±152px)
const SPD = 260;           // kecepatan lari pemain
const WORLD_H = 560;       // tinggi dunia logis
const KILL_Y = 640;        // jatuh di bawah ini = kena denda jurang
const PLAYER_HP = 100;
const SWING = { dmg: 12, cd: 0.32, t: 0.18, range: 80 };
const SPEC = {
    grunt: { hp: 30, spd: 70, dmg: 10, color: "#f87171", scale: 1 },
    brute: { hp: 70, spd: 46, dmg: 18, color: "#a78bfa", scale: 1.28 },
};
const SLOT_COLOR = ["#7dd3fc", "#fda4af"]; // P1 biru, P2 merah

/* ---------- campaign (100 handcrafted + endless 101+) ---------- */
const CAMPAIGN_SCHEMA = 1;
const CAMPAIGN_KEY = "stickmanHackSlashCampaignV1";
const LEGACY_PROGRESS_KEYS = ["stickmanHsBest", "stickmanHsHelpSeen"];

// Shape: { id, name, seed, target, maxFoes, bruteChance, hpMul, hearts, gapMax, riseMax, botSpd }
// target = panjang rute (px), gapMax/riseMax = kesulitan platform, bruteChance 0..1.
const LEVELS = [
  { id:1, name:"First Slash", seed:11021, target:1700, maxFoes:4, bruteChance:0.10, hpMul:0.80, hearts:3, gapMax:70, riseMax:70, botSpd:0.82 },
  { id:2, name:"Wooden Gate", seed:12031, target:1800, maxFoes:4, bruteChance:0.10, hpMul:0.82, hearts:3, gapMax:75, riseMax:72, botSpd:0.83 },
  { id:3, name:"Low Ridge", seed:13041, target:1850, maxFoes:5, bruteChance:0.12, hpMul:0.84, hearts:3, gapMax:78, riseMax:74, botSpd:0.84 },
  { id:4, name:"Bridge Run", seed:14051, target:1900, maxFoes:5, bruteChance:0.12, hpMul:0.86, hearts:3, gapMax:80, riseMax:76, botSpd:0.84 },
  { id:5, name:"Red Scout", seed:15061, target:1950, maxFoes:5, bruteChance:0.14, hpMul:0.88, hearts:3, gapMax:82, riseMax:78, botSpd:0.85 },
  { id:6, name:"Twin Steps", seed:16071, target:2000, maxFoes:6, bruteChance:0.14, hpMul:0.90, hearts:3, gapMax:84, riseMax:80, botSpd:0.85 },
  { id:7, name:"Gap Practice", seed:17081, target:2050, maxFoes:6, bruteChance:0.16, hpMul:0.92, hearts:3, gapMax:86, riseMax:82, botSpd:0.86 },
  { id:8, name:"Hill Guard", seed:18091, target:2100, maxFoes:6, bruteChance:0.16, hpMul:0.94, hearts:3, gapMax:88, riseMax:84, botSpd:0.86 },
  { id:9, name:"Pit Stop", seed:19101, target:2150, maxFoes:6, bruteChance:0.18, hpMul:0.96, hearts:3, gapMax:90, riseMax:86, botSpd:0.87 },
  { id:10, name:"Checkpoint Rush", seed:20111, target:2200, maxFoes:7, bruteChance:0.18, hpMul:0.98, hearts:3, gapMax:92, riseMax:88, botSpd:0.87 },
  { id:11, name:"Broken Road", seed:21121, target:2250, maxFoes:7, bruteChance:0.20, hpMul:1.00, hearts:3, gapMax:94, riseMax:90, botSpd:0.88 },
  { id:12, name:"Cliff Path", seed:22131, target:2300, maxFoes:7, bruteChance:0.20, hpMul:1.02, hearts:3, gapMax:96, riseMax:92, botSpd:0.88 },
  { id:13, name:"Brute Watch", seed:23141, target:2350, maxFoes:7, bruteChance:0.22, hpMul:1.04, hearts:3, gapMax:98, riseMax:94, botSpd:0.89 },
  { id:14, name:"Long Sprint", seed:24151, target:2400, maxFoes:8, bruteChance:0.22, hpMul:1.06, hearts:3, gapMax:100, riseMax:95, botSpd:0.89 },
  { id:15, name:"Blade Alley", seed:25161, target:2450, maxFoes:8, bruteChance:0.24, hpMul:1.08, hearts:3, gapMax:100, riseMax:96, botSpd:0.90 },
  { id:16, name:"Dust Valley", seed:26171, target:2500, maxFoes:8, bruteChance:0.24, hpMul:1.10, hearts:3, gapMax:102, riseMax:96, botSpd:0.90 },
  { id:17, name:"Stone Steps", seed:27181, target:2550, maxFoes:8, bruteChance:0.26, hpMul:1.12, hearts:3, gapMax:104, riseMax:97, botSpd:0.90 },
  { id:18, name:"Raider Camp", seed:28191, target:2600, maxFoes:9, bruteChance:0.26, hpMul:1.14, hearts:3, gapMax:104, riseMax:98, botSpd:0.91 },
  { id:19, name:"Night March", seed:29201, target:2650, maxFoes:9, bruteChance:0.28, hpMul:1.16, hearts:3, gapMax:106, riseMax:98, botSpd:0.91 },
  { id:20, name:"Banner Hill", seed:30211, target:2700, maxFoes:9, bruteChance:0.28, hpMul:1.18, hearts:3, gapMax:106, riseMax:100, botSpd:0.92 },
  { id:21, name:"Scarlet Pass", seed:31221, target:2750, maxFoes:9, bruteChance:0.30, hpMul:1.20, hearts:2, gapMax:108, riseMax:100, botSpd:0.92 },
  { id:22, name:"Crimson Fork", seed:32231, target:2800, maxFoes:10, bruteChance:0.30, hpMul:1.22, hearts:2, gapMax:108, riseMax:100, botSpd:0.93 },
  { id:23, name:"Boulder Gap", seed:33241, target:2850, maxFoes:10, bruteChance:0.31, hpMul:1.24, hearts:2, gapMax:110, riseMax:100, botSpd:0.93 },
  { id:24, name:"Fang Ridge", seed:34251, target:2900, maxFoes:10, bruteChance:0.31, hpMul:1.26, hearts:2, gapMax:110, riseMax:102, botSpd:0.93 },
  { id:25, name:"Iron Patrol", seed:35261, target:2950, maxFoes:10, bruteChance:0.32, hpMul:1.28, hearts:2, gapMax:112, riseMax:102, botSpd:0.94 },
  { id:26, name:"Ash Plains", seed:36271, target:3000, maxFoes:10, bruteChance:0.32, hpMul:1.30, hearts:2, gapMax:112, riseMax:102, botSpd:0.94 },
  { id:27, name:"Skull Bridge", seed:37281, target:3050, maxFoes:11, bruteChance:0.33, hpMul:1.32, hearts:2, gapMax:114, riseMax:104, botSpd:0.94 },
  { id:28, name:"Double Trouble", seed:38291, target:3100, maxFoes:11, bruteChance:0.33, hpMul:1.34, hearts:2, gapMax:114, riseMax:104, botSpd:0.95 },
  { id:29, name:"Spear Wind", seed:39301, target:3150, maxFoes:11, bruteChance:0.34, hpMul:1.36, hearts:2, gapMax:116, riseMax:104, botSpd:0.95 },
  { id:30, name:"War Drums", seed:40311, target:3200, maxFoes:11, bruteChance:0.34, hpMul:1.38, hearts:2, gapMax:116, riseMax:104, botSpd:0.95 },
  { id:31, name:"Rift Run", seed:41321, target:3250, maxFoes:11, bruteChance:0.35, hpMul:1.40, hearts:2, gapMax:118, riseMax:105, botSpd:0.96 },
  { id:32, name:"Grunt Gauntlet", seed:42331, target:3300, maxFoes:12, bruteChance:0.35, hpMul:1.42, hearts:2, gapMax:118, riseMax:105, botSpd:0.96 },
  { id:33, name:"Brute Parade", seed:43341, target:3350, maxFoes:12, bruteChance:0.36, hpMul:1.44, hearts:2, gapMax:120, riseMax:106, botSpd:0.96 },
  { id:34, name:"Misty Cliff", seed:44351, target:3400, maxFoes:12, bruteChance:0.36, hpMul:1.46, hearts:2, gapMax:120, riseMax:106, botSpd:0.97 },
  { id:35, name:"Shatter Pass", seed:45361, target:3450, maxFoes:12, bruteChance:0.37, hpMul:1.48, hearts:2, gapMax:120, riseMax:106, botSpd:0.97 },
  { id:36, name:"Blood Trail", seed:46371, target:3500, maxFoes:12, bruteChance:0.37, hpMul:1.50, hearts:2, gapMax:122, riseMax:107, botSpd:0.97 },
  { id:37, name:"Storm Step", seed:47381, target:3550, maxFoes:12, bruteChance:0.38, hpMul:1.52, hearts:2, gapMax:122, riseMax:107, botSpd:0.98 },
  { id:38, name:"Razor Edge", seed:48391, target:3600, maxFoes:13, bruteChance:0.38, hpMul:1.54, hearts:2, gapMax:124, riseMax:108, botSpd:0.98 },
  { id:39, name:"Siege Road", seed:49401, target:3650, maxFoes:13, bruteChance:0.39, hpMul:1.56, hearts:2, gapMax:124, riseMax:108, botSpd:0.98 },
  { id:40, name:"Midway Fort", seed:50411, target:3700, maxFoes:13, bruteChance:0.39, hpMul:1.58, hearts:2, gapMax:124, riseMax:108, botSpd:0.99 },
  { id:41, name:"Dark Trench", seed:51421, target:3720, maxFoes:13, bruteChance:0.40, hpMul:1.62, hearts:2, gapMax:126, riseMax:108, botSpd:0.99 },
  { id:42, name:"Bone Yard", seed:52431, target:3740, maxFoes:13, bruteChance:0.40, hpMul:1.66, hearts:2, gapMax:126, riseMax:109, botSpd:0.99 },
  { id:43, name:"Viper Nest", seed:53441, target:3760, maxFoes:13, bruteChance:0.41, hpMul:1.70, hearts:2, gapMax:128, riseMax:109, botSpd:1.00 },
  { id:44, name:"Iron Gorge", seed:54451, target:3780, maxFoes:13, bruteChance:0.41, hpMul:1.74, hearts:2, gapMax:128, riseMax:109, botSpd:1.00 },
  { id:45, name:"Blazing Mile", seed:55461, target:3800, maxFoes:14, bruteChance:0.42, hpMul:1.78, hearts:2, gapMax:128, riseMax:110, botSpd:1.00 },
  { id:46, name:"Thunder Step", seed:56471, target:3820, maxFoes:14, bruteChance:0.42, hpMul:1.82, hearts:2, gapMax:130, riseMax:110, botSpd:1.01 },
  { id:47, name:"Warlord Path", seed:57481, target:3840, maxFoes:14, bruteChance:0.43, hpMul:1.86, hearts:2, gapMax:130, riseMax:110, botSpd:1.01 },
  { id:48, name:"Fallen Gate", seed:58491, target:3860, maxFoes:14, bruteChance:0.43, hpMul:1.90, hearts:2, gapMax:130, riseMax:110, botSpd:1.01 },
  { id:49, name:"Savage Run", seed:59501, target:3880, maxFoes:14, bruteChance:0.44, hpMul:1.94, hearts:2, gapMax:132, riseMax:110, botSpd:1.02 },
  { id:50, name:"Arena of Ash", seed:60511, target:3900, maxFoes:14, bruteChance:0.44, hpMul:1.98, hearts:2, gapMax:132, riseMax:110, botSpd:1.02 },
  { id:51, name:"Crimson Siege", seed:61521, target:3920, maxFoes:14, bruteChance:0.44, hpMul:2.02, hearts:2, gapMax:132, riseMax:110, botSpd:1.02 },
  { id:52, name:"Grave Sprint", seed:62531, target:3940, maxFoes:14, bruteChance:0.45, hpMul:2.06, hearts:2, gapMax:132, riseMax:112, botSpd:1.03 },
  { id:53, name:"Hollow Pass", seed:63541, target:3960, maxFoes:14, bruteChance:0.45, hpMul:2.10, hearts:2, gapMax:134, riseMax:112, botSpd:1.03 },
  { id:54, name:"Brute Valley", seed:64551, target:3980, maxFoes:14, bruteChance:0.45, hpMul:2.14, hearts:2, gapMax:134, riseMax:112, botSpd:1.03 },
  { id:55, name:"Doom Bridge", seed:65561, target:4000, maxFoes:14, bruteChance:0.46, hpMul:2.18, hearts:2, gapMax:134, riseMax:112, botSpd:1.04 },
  { id:56, name:"Night Raid", seed:66571, target:4020, maxFoes:14, bruteChance:0.46, hpMul:2.22, hearts:2, gapMax:134, riseMax:112, botSpd:1.04 },
  { id:57, name:"Flame Road", seed:67581, target:4040, maxFoes:14, bruteChance:0.46, hpMul:2.26, hearts:2, gapMax:136, riseMax:112, botSpd:1.04 },
  { id:58, name:"Spike Fields", seed:68591, target:4060, maxFoes:14, bruteChance:0.47, hpMul:2.30, hearts:2, gapMax:136, riseMax:112, botSpd:1.05 },
  { id:59, name:"Chain Gorge", seed:69601, target:4080, maxFoes:14, bruteChance:0.47, hpMul:2.34, hearts:2, gapMax:136, riseMax:114, botSpd:1.05 },
  { id:60, name:"Warden Line", seed:70611, target:4100, maxFoes:14, bruteChance:0.47, hpMul:2.38, hearts:1, gapMax:136, riseMax:114, botSpd:1.05 },
  { id:61, name:"Hellstride", seed:71621, target:4100, maxFoes:14, bruteChance:0.48, hpMul:2.42, hearts:1, gapMax:136, riseMax:114, botSpd:1.06 },
  { id:62, name:"Skull March", seed:72631, target:4110, maxFoes:14, bruteChance:0.48, hpMul:2.46, hearts:1, gapMax:138, riseMax:114, botSpd:1.06 },
  { id:63, name:"Iron Storm", seed:73641, target:4120, maxFoes:14, bruteChance:0.48, hpMul:2.50, hearts:1, gapMax:138, riseMax:114, botSpd:1.06 },
  { id:64, name:"Ruin Dash", seed:74651, target:4130, maxFoes:14, bruteChance:0.49, hpMul:2.54, hearts:1, gapMax:138, riseMax:114, botSpd:1.07 },
  { id:65, name:"Blood Rampart", seed:75661, target:4140, maxFoes:14, bruteChance:0.49, hpMul:2.58, hearts:1, gapMax:138, riseMax:116, botSpd:1.07 },
  { id:66, name:"Ashen War", seed:76671, target:4150, maxFoes:14, bruteChance:0.49, hpMul:2.62, hearts:1, gapMax:138, riseMax:116, botSpd:1.07 },
  { id:67, name:"Void Step", seed:77681, target:4160, maxFoes:14, bruteChance:0.50, hpMul:2.66, hearts:1, gapMax:140, riseMax:116, botSpd:1.08 },
  { id:68, name:"Dread Mile", seed:78691, target:4170, maxFoes:14, bruteChance:0.50, hpMul:2.70, hearts:1, gapMax:140, riseMax:116, botSpd:1.08 },
  { id:69, name:"Titan Gate", seed:79701, target:4180, maxFoes:14, bruteChance:0.50, hpMul:2.74, hearts:1, gapMax:140, riseMax:116, botSpd:1.08 },
  { id:70, name:"No Mercy", seed:80711, target:4190, maxFoes:14, bruteChance:0.50, hpMul:2.78, hearts:1, gapMax:140, riseMax:116, botSpd:1.09 },
  { id:71, name:"Black Banner", seed:81721, target:4200, maxFoes:14, bruteChance:0.51, hpMul:2.82, hearts:1, gapMax:140, riseMax:116, botSpd:1.09 },
  { id:72, name:"Fury Lane", seed:82731, target:4200, maxFoes:14, bruteChance:0.51, hpMul:2.86, hearts:1, gapMax:140, riseMax:118, botSpd:1.09 },
  { id:73, name:"Grim Crossing", seed:83741, target:4200, maxFoes:14, bruteChance:0.51, hpMul:2.90, hearts:1, gapMax:140, riseMax:118, botSpd:1.10 },
  { id:74, name:"Bone Storm", seed:84751, target:4200, maxFoes:14, bruteChance:0.52, hpMul:2.94, hearts:1, gapMax:140, riseMax:118, botSpd:1.10 },
  { id:75, name:"Scar Frontier", seed:85761, target:4200, maxFoes:14, bruteChance:0.52, hpMul:2.98, hearts:1, gapMax:140, riseMax:118, botSpd:1.10 },
  { id:76, name:"Rage Plateau", seed:86771, target:4200, maxFoes:14, bruteChance:0.52, hpMul:3.02, hearts:1, gapMax:140, riseMax:118, botSpd:1.11 },
  { id:77, name:"Wreck Route", seed:87781, target:4200, maxFoes:14, bruteChance:0.53, hpMul:3.06, hearts:1, gapMax:140, riseMax:118, botSpd:1.11 },
  { id:78, name:"Death Sprint", seed:88791, target:4200, maxFoes:14, bruteChance:0.53, hpMul:3.10, hearts:1, gapMax:140, riseMax:118, botSpd:1.11 },
  { id:79, name:"Chaos Ridge", seed:89801, target:4200, maxFoes:14, bruteChance:0.53, hpMul:3.14, hearts:1, gapMax:140, riseMax:118, botSpd:1.12 },
  { id:80, name:"Last Charge", seed:90811, target:4200, maxFoes:14, bruteChance:0.54, hpMul:3.18, hearts:1, gapMax:140, riseMax:120, botSpd:1.12 },
  { id:81, name:"Nightmare Mile", seed:91821, target:4200, maxFoes:14, bruteChance:0.54, hpMul:3.24, hearts:1, gapMax:140, riseMax:120, botSpd:1.12 },
  { id:82, name:"Brute Dominion", seed:92831, target:4200, maxFoes:14, bruteChance:0.55, hpMul:3.30, hearts:1, gapMax:140, riseMax:120, botSpd:1.13 },
  { id:83, name:"Shattered Sky", seed:93841, target:4200, maxFoes:14, bruteChance:0.55, hpMul:3.36, hearts:1, gapMax:140, riseMax:120, botSpd:1.13 },
  { id:84, name:"Red Horizon", seed:94851, target:4200, maxFoes:14, bruteChance:0.56, hpMul:3.42, hearts:1, gapMax:140, riseMax:120, botSpd:1.13 },
  { id:85, name:"Iron Tyrant", seed:95861, target:4200, maxFoes:14, bruteChance:0.56, hpMul:3.48, hearts:1, gapMax:140, riseMax:120, botSpd:1.14 },
  { id:86, name:"Grave Horizon", seed:96871, target:4200, maxFoes:14, bruteChance:0.57, hpMul:3.54, hearts:1, gapMax:140, riseMax:120, botSpd:1.14 },
  { id:87, name:"Vengeance Run", seed:97881, target:4200, maxFoes:14, bruteChance:0.57, hpMul:3.60, hearts:1, gapMax:140, riseMax:120, botSpd:1.14 },
  { id:88, name:"Doom March", seed:98891, target:4200, maxFoes:14, bruteChance:0.58, hpMul:3.66, hearts:1, gapMax:140, riseMax:120, botSpd:1.15 },
  { id:89, name:"Abyss Road", seed:99901, target:4200, maxFoes:14, bruteChance:0.58, hpMul:3.72, hearts:1, gapMax:140, riseMax:120, botSpd:1.15 },
  { id:90, name:"Hell Banner", seed:100911, target:4200, maxFoes:14, bruteChance:0.59, hpMul:3.78, hearts:1, gapMax:140, riseMax:120, botSpd:1.15 },
  { id:91, name:"Crimson Abyss", seed:101921, target:4200, maxFoes:14, bruteChance:0.60, hpMul:3.86, hearts:1, gapMax:140, riseMax:120, botSpd:1.16 },
  { id:92, name:"Bone Emperor", seed:102931, target:4200, maxFoes:14, bruteChance:0.60, hpMul:3.94, hearts:1, gapMax:140, riseMax:120, botSpd:1.16 },
  { id:93, name:"Ruin King", seed:103941, target:4200, maxFoes:14, bruteChance:0.61, hpMul:4.02, hearts:1, gapMax:140, riseMax:120, botSpd:1.16 },
  { id:94, name:"Scar Warlord", seed:104951, target:4200, maxFoes:14, bruteChance:0.62, hpMul:4.10, hearts:1, gapMax:140, riseMax:120, botSpd:1.17 },
  { id:95, name:"Ash Tyrant", seed:105961, target:4200, maxFoes:14, bruteChance:0.63, hpMul:4.18, hearts:1, gapMax:140, riseMax:120, botSpd:1.17 },
  { id:96, name:"Final Gauntlet", seed:106971, target:4200, maxFoes:14, bruteChance:0.64, hpMul:4.26, hearts:1, gapMax:140, riseMax:120, botSpd:1.17 },
  { id:97, name:"Blood Crown", seed:107981, target:4200, maxFoes:14, bruteChance:0.65, hpMul:4.34, hearts:1, gapMax:140, riseMax:120, botSpd:1.18 },
  { id:98, name:"Doom Sovereign", seed:108991, target:4200, maxFoes:14, bruteChance:0.66, hpMul:4.42, hearts:1, gapMax:140, riseMax:120, botSpd:1.18 },
  { id:99, name:"Last Bastion", seed:110001, target:4200, maxFoes:14, bruteChance:0.68, hpMul:4.52, hearts:1, gapMax:140, riseMax:120, botSpd:1.19 },
  { id:100, name:"Grand Champion", seed:111011, target:4200, maxFoes:14, bruteChance:0.70, hpMul:4.64, hearts:1, gapMax:140, riseMax:120, botSpd:1.20 }
];

function loadCampaign() {
    try {
        const raw = localStorage.getItem(CAMPAIGN_KEY);
        if (!raw) return { schema: CAMPAIGN_SCHEMA, unlocked: 1, best: {}, bestScore: 0 };
        const p = JSON.parse(raw);
        if (!p || p.schema !== CAMPAIGN_SCHEMA) return { schema: CAMPAIGN_SCHEMA, unlocked: 1, best: {}, bestScore: 0 };
        return {
            schema: CAMPAIGN_SCHEMA,
            unlocked: Math.max(1, Math.min(9999, p.unlocked | 0)),
            best: (p.best && typeof p.best === "object") ? p.best : {},
            bestScore: Math.max(0, Number(p.bestScore) || 0),
        };
    } catch (e) { return { schema: CAMPAIGN_SCHEMA, unlocked: 1, best: {}, bestScore: 0 }; }
}
function saveCampaign(prog) {
    try {
        localStorage.setItem(CAMPAIGN_KEY, JSON.stringify({
            schema: CAMPAIGN_SCHEMA,
            unlocked: prog.unlocked | 0,
            best: prog.best || {},
            bestScore: Math.max(0, Number(prog.bestScore) || 0),
        }));
    } catch (e) { /* ignore */ }
}
function clearLegacyProgress() {
    try { for (const k of LEGACY_PROGRESS_KEYS) localStorage.removeItem(k); } catch (e) { /* ignore */ }
}
function campaignBestScore(prog) { return Math.max(0, Number(prog && prog.bestScore) || 0); }
function markCampaignWin(n, score) {
    const prog = loadCampaign();
    const k = String(n);
    const prev = Number(prog.best[k]) || 0;
    if (score > prev) prog.best[k] = score;
    if (score > (Number(prog.bestScore) || 0)) prog.bestScore = score;
    if (n >= prog.unlocked) prog.unlocked = Math.min(9999, n + 1);
    saveCampaign(prog);
    return prog;
}
function generateCampaignLevel(n) {
    // Deterministic endless generator for 101+. Stable per level number.
    const i = n - 100;
    const seed = ((n * 1103515245 + 12345) >>> 0);
    const target = 4200;
    const maxFoes = 14;
    const bruteChance = Math.min(0.85, 0.60 + i * 0.003);
    const hpMul = Math.min(8, +(4.4 + i * 0.06).toFixed(2));
    const hearts = i % 5 === 0 ? 2 : 1;
    const gapMax = 140;
    const riseMax = 120;
    const botSpd = Math.min(1.35, +(1.15 + i * 0.002).toFixed(2));
    return { id: n, name: "Endless Siege " + i, seed, target, maxFoes, bruteChance, hpMul, hearts, gapMax, riseMax, botSpd, endless: true };
}
function getLevelDef(n) {
    const num = Math.max(1, n | 0);
    if (num <= LEVELS.length) return LEVELS[num - 1];
    return generateCampaignLevel(num);
}

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;

function comboMul(c) {
    if (typeof c !== "number" || !isFinite(c) || c < 1) return 1;
    return 1 + Math.min(c, 10) * 0.06;
}

/* RNG deterministik (seed sama => level sama di host & guest). */
function mulberry32(a) {
    return function () {
        a |= 0; a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/* Cek analitik: semua platform berurutan terjangkau oleh lompatan. */
function canReachPath(plats) {
    const apex = (JUMP * JUMP) / (2 * G);
    for (let i = 0; i < plats.length - 1; i++) {
        const a = plats[i], b = plats[i + 1];
        const gap = b.x - (a.x + a.w);
        const rise = a.y - b.y;
        if (gap <= 0) { if (rise > apex - 4) return false; continue; }
        const t = gap / SPD;
        if (JUMP * t - 0.5 * G * t * t < rise - 2) return false;
    }
    return true;
}

/* Generator level: deterministik dari def (handcrafted 1-100 / endless 101+). */
function genLevel(def) {
    const levelNum = Math.max(1, def.id | 0);
    const target = clamp(def.target || 2200, 1200, 4200);
    const maxFoes = clamp(def.maxFoes || 6, 2, 14);
    const bruteChance = clamp(def.bruteChance || 0.2, 0, 0.85);
    const heartCount = clamp(def.hearts || 2, 1, 5);
    const gapMax = clamp(def.gapMax || 100, 60, 140);
    const riseMax = clamp(def.riseMax || 100, 60, 120);
    for (let attempt = 0; attempt < 6; attempt++) {
        const rnd = mulberry32(((def.seed | 0) + attempt * 7919) ^ (levelNum * 0x9e3779b9));
        const plats = [{ x: 0, y: 470, w: 360 }];
        let x = 360, y = 470;
        while (x < target) {
            const gap = rnd() < 0.42 ? 0 : 40 + rnd() * gapMax;      // 0..(40+gapMax)
            let rise = (rnd() * 2 - 1) * riseMax;                     // -riseMax..riseMax
            if (gap > 90) rise = Math.min(rise, 30);                 // lubang lebar => tanjakan kecil
            if (gap === 0) rise = Math.min(rise, 95);                // tangga dinding <= apex
            const ny = clamp(y - rise, 280, 470);
            const w = 150 + rnd() * 220;
            plats.push({ x: x + gap, y: ny, w });
            x = x + gap + w; y = ny;
        }
        const last = plats[plats.length - 1];
        last.w = Math.max(last.w, 260);
        if (!canReachPath(plats)) continue; // defensif; seharusnya selalu lolos

        const w = last.x + last.w + 40;
        const flagX = last.x + last.w - 60;
        const cpPi = Math.max(1, Math.floor(plats.length / 2));
        const cpX = plats[cpPi].x + plats[cpPi].w / 2;

        // Musuh: hanya di platform yang bisa dipijak, jauh dari spawn.
        const foes = [];
        for (let i = 1; i < plats.length && foes.length < maxFoes; i++) {
            const p = plats[i];
            if (p.x < 420) continue;
            if (rnd() < 0.5 + Math.min(levelNum * 0.003, 0.25)) {
                const type = rnd() < bruteChance ? "brute" : "grunt";
                foes.push({ type, pi: i, x: p.x + 30 + rnd() * (p.w - 60) });
            }
        }
        if (foes.length < 2 && plats.length > 4) {
            foes.push({ type: "grunt", pi: 2, x: plats[2].x + plats[2].w / 2 });
            foes.push({ type: "grunt", pi: 4, x: plats[4].x + plats[4].w / 2 });
        }
        // Hati (penyembuh) di platform tengah.
        const hearts = [];
        for (let k = 0; k < heartCount; k++) {
            const i = 1 + Math.floor(rnd() * (plats.length - 2));
            hearts.push({ pi: i, x: plats[i].x + 24 + rnd() * (plats[i].w - 48) });
        }
        return { w, plats, foes, hearts, cpX, cpY: plats[cpPi].y, cpPi, flagX, flagY: last.y, lastPi: plats.length - 1, def };
    }
    // Fallback super aman: satu tanah datar.
    const w = 2600;
    return {
        w, plats: [{ x: 0, y: 470, w: w - 40 }],
        foes: [{ type: "grunt", pi: 0, x: 900 }, { type: "grunt", pi: 0, x: 1600 }],
        hearts: [{ pi: 0, x: 1200 }],
        cpX: 1300, cpY: 470, cpPi: 0, flagX: w - 120, flagY: 470, lastPi: 0, def,
    };
}

function genStars(seed) {
    const rnd = mulberry32(seed ^ 0x51ab);
    const stars = [];
    for (let i = 0; i < 70; i++)
        stars.push({ x: rnd() * 3000, y: rnd() * 260, r: 0.6 + rnd() * 1.4, p: rnd() * 6 });
    return stars;
}

/* Diekspor untuk keperluan unit test (opsional, tidak dipakai platform). */
export const __test = {
    clamp, lerp, comboMul, mulberry32, genLevel, canReachPath, G, JUMP, SPD,
    LEVELS, getLevelDef, generateCampaignLevel,
    genLevelCompat(seed, level) { return genLevel(getLevelDef((level | 0) + 1)); },
};

/* ============================================================
   MOUNT — seluruh UI, simulasi, input, jaringan, dan render.
   ============================================================ */
export function mount(root, context = {}) {
    const { mode = "ai", room = null, playerName = "Player", onExit = () => { } } = context;
    const online = mode === "room" && Boolean(room);
    const isHost = !online || Boolean(room.isHost);
    let roomData = room?.room || null;
    let destroyed = false;

    /* ---------- UI kit shell ---------- */
    const ui = createGameShell(root, {
      prefix: "hs",
      boardClass: "hs-panel",
      category: context.category || META.category,
      hud: { hiddenChips: ["level", "hp", "lives"] },
      info: [
        { raw: '<span class="gui-chip">HP <span class="hs-hpbar"><span class="hs-hpfill" data-hud="hpfill"></span></span> <b data-hud="hp">100</b></span>' },
        { raw: '<span class="gui-chip">LV <b data-hud="lv">1</b></span>' },
        { raw: '<span class="gui-chip">KILL <b data-hud="kills">0</b></span>' },
        { raw: '<span class="gui-chip" data-hud="bestchip">BEST <b data-hud="best">0</b></span>' },
        { raw: '<span class="gui-chip" data-hud="statuschip"><i class="hs-statusdot"></i><b data-hud="status">Siap</b></span>' },
        { raw: '<span class="gui-chip" data-hud="progresschip" title="Progress balapan"><span class="hs-progress"><span class="hs-cptick" data-el="cptick"></span><span class="hs-pdot" data-el="dot0" style="background:#7dd3fc;left:0%"></span><span class="hs-pdot" data-el="dot1" style="background:#fda4af;left:0%"></span><span class="hs-pflag">FINISH</span></span></span>' },
      ],
      controls: [
        { label: "Pad", icon: "gamepad2", attrs: ' data-act="touch"' },
        { label: "Sound", icon: "volume", attrs: ' data-act="sound"' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          const cv = mk("canvas", { class: "hs-canvas", "data-canvas": "", width: 960, height: 540 }, board);
          mk("div", { class: "hs-banner", "data-el": "banner", hidden: "" }, board);
          return { cv };
        },
      },
      overlays: {
        menu: {
          title: '<span>Siap bertarung?</span><span class="gui-tag" data-el="modetag">Vs BOT</span>',
          body: '<p class="sub">Balapan ke bendera melawan <b data-el="opname">BOT</b>. Tebas musuh, lompati jurang, dan capai bendera lebih dulu!</p>',
          footHTML: '<div class="gui-foot"><span class="gui-note">H panduan · C cheat · P jeda · R ulang</span><div class="gui-actions"><button class="gui-btn gui-primary" type="button" data-act="start">Mulai</button></div></div>',
        },
        end: {
          title: '<span data-el="endtitle">Selesai</span><span class="gui-tag" data-el="endlv">LV 1</span>',
          body: '<p class="sub" data-el="endmsg"></p>',
          footHTML: '<div class="gui-foot" data-el="endbtns"><div class="gui-actions"><button class="gui-btn gui-primary" type="button" data-act="next">Level berikutnya</button><button class="gui-btn ghost" type="button" data-act="retry">Ulangi level</button></div></div><p class="sub" data-el="endwait" hidden>Menunggu host melanjutkan…</p>',
        },
        pause: {
          title: "Paused",
          primary: "Resume", primaryAction: "resume",
        },
        cheat: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "cheatclose",
          toggles: [["god", "God Mode"], ["onehit", "One-Hit Kill"], ["speed", "Lari 1.5×"], ["fly", "Terbang"], ["freeze", "Bekukan musuh"], ["slow", "Slow-mo"]].map(([value, label]) => ({ key: "cheat", value, label })),
          cardActions: [
            { key: "cheatact", value: "heal", label: "Full HP" },
            { key: "cheatact", value: "kill", label: "Kill All" },
            { key: "cheatact", value: "skip", label: "Skip", attrs: ' data-el="skipbtn"' },
          ],
        },
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "helpclose",
          sections: [
            { title: "Desktop", items: [
              '<span class="gui-kbd">A</span>/<span class="gui-kbd">D</span> atau <span class="gui-kbd">←</span>/<span class="gui-kbd">→</span> gerak',
              '<span class="gui-kbd">W</span>/<span class="gui-kbd">Space</span> lompat · <span class="gui-kbd">J</span> / klik mouse serang',
              "Tahan serang untuk ayunan beruntun (combo)",
              '<span class="gui-kbd">H</span> bantuan · <span class="gui-kbd">C</span> cheat · <span class="gui-kbd">P</span> jeda · <span class="gui-kbd">R</span> ulang',
            ] },
            { title: "Mobile", items: [
              "Tombol di kiri bawah untuk gerak, lompat dan serang.",
              "Tap layar juga = serang.",
            ] },
            { title: "Rules", items: [
              "<b>Tahan serang</b> untuk ayunan beruntun — hit beruntun menaikkan combo & damage.",
              "Hati memulihkan 25 HP. Tiang hijau = <b>checkpoint</b> (tempat respawn).",
              "Jatuh ke jurang: −25 HP dan kembali ke checkpoint. HP habis: respawn 1,2 detik.",
              "<b>Undian koin</b> menentukan siapa jalan duluan — yang kalah undian diam 1,1 detik!",
              "Multiplayer: posisi P1 (biru) / P2 (merah) diacak otomatis oleh host.",
              "Level dibangkitkan acak dan <b>dijamin bisa diselesaikan</b>. Makin tinggi level, makin panjang & ramai.",
            ] },
          ],
          note: "Tekan H untuk membuka lagi",
          primary: "Got it", primaryAction: "helpclose",
        },
      },
      pad: {
        build(padEl, { mk }) {
          for (const [key, label, cls, path] of [
            ["l", "Kiri", "", "M14 6l-6 6 6 6"],
            ["r", "Kanan", "", "M10 6l6 6-6 6"],
            ["j", "Lompat", "jmp", "M6 14l6-6 6 6 M6 19h12"],
            ["a", "Serang", "atk", "M4 20L18 6M18 6h-5M18 6v5M7 17l-3 3"],
          ]) {
            const b = mk("button", { class: "hs-vbtn" + (cls ? " " + cls : ""), type: "button", "data-vk": key, "aria-label": label }, padEl);
            b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="' + path + '"/></svg>';
          }
        },
      },
    });
    ensureGameStyle(META.id, GAME_CSS);

    const qs = (s, r) => (r || root).querySelector(s);
    const appEl = ui.app;
    const panel = qs("[data-board]");
    const canvas = qs(".hs-canvas");
    const ctx = canvas.getContext("2d");
    const banner = qs('[data-el="banner"]');
    const ovMenu = qs('[data-ov="menu"]');
    const ovEnd = qs('[data-ov="end"]');
    const ovPause = qs('[data-ov="pause"]');
    const ovCheats = qs('[data-ov="cheat"]');
    const ovHelp = qs('[data-ov="help"]');
    const hud = {
        hp: qs('[data-hud="hp"]'), hpfill: qs('[data-hud="hpfill"]'),
        lv: qs('[data-hud="lv"]'), score: qs('[data-hud="score"]'),
        combo: qs('[data-hud="combo"]'), kills: qs('[data-hud="kills"]'),
        best: qs('[data-hud="best"]'), status: qs('[data-hud="status"]'),
        dot0: qs('[data-el="dot0"]'), dot1: qs('[data-el="dot1"]'),
        cptick: qs('[data-el="cptick"]'),
    };
    const cheatsAllowed = !online || isHost;
    if (!cheatsAllowed) {
        qs("[data-cheats]").hidden = true;
        qs("[data-pause]").disabled = true;
        qs("[data-restart]").disabled = true;
    }
    if (online) qs('[data-el="opname"]').textContent = "pemain lain";
    qs('[data-el="modetag"]').textContent = online ? "Online" : "Vs BOT";
    if (online && !isHost) qs('[data-el="skipbtn"]').hidden = true;
    /* UI-kit alias: tombol standar memakai data-act seperti game lama. */
    root.querySelectorAll("[data-ui-action]").forEach((b) => { b.dataset.act = b.dataset.uiAction; });

    /* ---------- state lokal ---------- */
    const ac = new AbortController();
    const sig = { signal: ac.signal };
    let state = null;            // state kanonik (host / mode ai)
    let levelData = null;        // geometri level (dari seed, tidak ikut dipublish)
    let ldSeed = null, ldLevel = null;
    let stars = [];
    let inputs = [{ l: false, r: false, j: false, a: false }, { l: false, r: false, j: false, a: false }];
    const kb = { l: false, r: false, j: false, a: false };
    const vc = { l: false, r: false, j: false, a: false };
    const ms = { a: false };
    const cheats = { god: false, onehit: false, speed: false, fly: false, freeze: false, slow: false };
    let helpOpen = false, cheatsOpen = false, pausedByHelp = false;
    let evId = 0, lastEvI = 0, eid = 1, hid = 1;
    let snaps = [];              // guest: buffer snapshot untuk interpolasi
    let particles = [], floaters = [];
    let shakeT = 0, shakeMag = 0;
    let cam = 0, dpr = 1, scale = 1, viewW = 960;
    let raf = null, lastT = 0, lastPub = 0, prevPhase = "";
    let inTimer = null, lastSent = 0, pendingInp = null;
    let soundOn = true, AC = null;
    let pauseAnchor = 0, visualT = 0, bannerUntil = 0;
    const REDUCED = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    clearLegacyProgress();
    let campaign = loadCampaign();
    let best = 0;
    try { best = campaignBestScore(campaign); } catch (e) { best = 0; }
    let seenHelp = true;
    try { seenHelp = localStorage.getItem("stickmanHsHelpSeenV2") === "1"; } catch (e) { seenHelp = true; }
    if (!seenHelp) {
        helpOpen = true;
        try { localStorage.setItem("stickmanHsHelpSeenV2", "1"); } catch (e) { /* storage blocked */ }
    }

    function getMySlot() {
        if (!online) return 0;
        const a = (state && state.assign) || (snaps.length ? snaps[snaps.length - 1].s.assign : null);
        return a ? a[isHost ? 0 : 1] : (isHost ? 0 : 1);
    }
    function curState() { return isHost ? state : (snaps.length ? snaps[snaps.length - 1].s : null); }

    /* ---------- audio (synth mungil, aman autoplay-policy) ---------- */
    function sfx(f, d = 0.08, type = "square", v = 0.035, slide = 0) {
        if (!soundOn || destroyed) return;
        try {
            AC = AC || new (window.AudioContext || window.webkitAudioContext)();
            if (AC.state === "suspended") AC.resume();
            const t = AC.currentTime;
            const o = AC.createOscillator(), g = AC.createGain();
            o.type = type; o.frequency.setValueAtTime(f, t);
            if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + slide), t + d);
            g.gain.setValueAtTime(v, t);
            g.gain.exponentialRampToValueAtTime(0.0001, t + d);
            o.connect(g); g.connect(AC.destination);
            o.start(t); o.stop(t + d + 0.02);
        } catch (e) { }
    }
    function sfxWin() { sfx(523, 0.12, "triangle", 0.05); setTimeout(() => sfx(659, 0.12, "triangle", 0.05), 110); setTimeout(() => sfx(784, 0.2, "triangle", 0.05), 220); }

    /* ---------- efek visual (client-side, dari event terserialisasi) ---------- */
    function shake(m) { if (REDUCED) return; shakeT = 0.3; shakeMag = Math.max(shakeMag, m); }
    function puff(x, y, c, n, spd, grav) {
        for (let i = 0; i < n; i++) {
            const a = Math.random() * Math.PI * 2, s = spd * (0.3 + Math.random() * 0.7);
            particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - spd * 0.3, t: 0, life: 0.4 + Math.random() * 0.3, c, r: 1.5 + Math.random() * 2.5, grav: grav || 0, kind: "dot" });
        }
    }
    function ring(x, y, c) { particles.push({ x, y, vx: 0, vy: 0, t: 0, life: 0.45, c, r: 6, grav: 0, kind: "ring" }); }
    function floater(x, y, txt, c) { floaters.push({ x, y, txt, c, t: 0 }); }
    function spawnFx(ev) {
        const mine = ev.slot === getMySlot();
        switch (ev.k) {
            case "jump": puff(ev.x, ev.y, "#64748b", 5, 60, 300); sfx(300, 0.09, "square", 0.025, 160); break;
            case "land": puff(ev.x, ev.y, "#64748b", 6, 70, 300); sfx(140, 0.05, "square", 0.02); break;
            case "hit": puff(ev.x, ev.y, "#fde047", 7, 130, 400); floater(ev.x, ev.y - 10, "-" + ev.n, "#fde047"); shake(3); sfx(200, 0.06, "sawtooth", 0.03, -80); break;
            case "die": puff(ev.x, ev.y, ev.c || "#f87171", 12, 160, 500); ring(ev.x, ev.y, ev.c || "#f87171"); shake(4); sfx(520, 0.12, "triangle", 0.04, 200); break;
            case "hurt": puff(ev.x, ev.y, "#ef4444", 8, 120, 400); shake(mine ? 7 : 2); if (mine) sfx(110, 0.12, "square", 0.04); break;
            case "dead": puff(ev.x, ev.y, "#94a3b8", 16, 180, 500); ring(ev.x, ev.y, "#94a3b8"); shake(mine ? 9 : 3); break;
            case "heal": floater(ev.x, ev.y - 20, "+25", "#34d399"); puff(ev.x, ev.y - 20, "#34d399", 8, 80, -60); sfx(660, 0.1, "triangle", 0.035, 120); break;
            case "cp": ring(ev.x, ev.y - 20, "#34d399"); if (mine) { showBanner("CHECKPOINT ✓", 900); sfx(587, 0.12, "triangle", 0.04); } break;
            case "spawn": ring(ev.x, ev.y - 20, "#7dd3fc"); break;
            case "win": {
                for (let i = 0; i < 36; i++) {
                    const cols = ["#fde047", "#7dd3fc", "#f472b6", "#34d399", "#fda4af"];
                    particles.push({ x: ev.x, y: ev.y, vx: (Math.random() - 0.5) * 320, vy: -120 - Math.random() * 260, t: 0, life: 0.9 + Math.random() * 0.5, c: cols[i % 5], r: 2 + Math.random() * 3, grav: 700, kind: "confetti" });
                }
                sfxWin(); break;
            }
        }
    }
    function consumeEvents(s) {
        if (!s || !s.ev) return;
        for (const ev of s.ev) if (ev.i > lastEvI) { lastEvI = ev.i; spawnFx(ev); }
    }
    function pushEv(k, x, y, extra) {
        state.ev.push(Object.assign({ i: ++evId, k, x: Math.round(x), y: Math.round(y) }, extra || {}));
        if (state.ev.length > 40) state.ev.splice(0, state.ev.length - 40);
    }

    /* ---------- banner ---------- */
    function showBanner(txt, ms2 = 1200) {
        banner.textContent = txt; banner.hidden = false;
        banner.style.animation = "none"; void banner.offsetWidth; banner.style.animation = "";
        bannerUntil = visualT + ms2 / 1000;
    }

    /* ---------- level & state ---------- */
    function ensureLevel(levelNum) {
        const def = getLevelDef(levelNum);
        const key = def.id;
        if (key === ldLevel && levelData) return;
        ldSeed = def.seed; ldLevel = key;
        levelData = genLevel(def);
        stars = genStars(def.seed);
        hud.cptick.style.left = clamp((levelData.cpX / levelData.flagX) * 100, 0, 100) + "%";
    }
    function makeRacer(slot, def) {
        return {
            slot, x: 64 + slot * 44, y: 470, vx: 0, vy: 0, face: 1, hp: PLAYER_HP,
            run: 0, onGround: true, pi: 0, atkCd: 0, atkT: 0, combo: 0, comboT: 0,
            stun: 0, invuln: 0, hurtT: 0, landT: 0, airCd: 0, jPrev: false, blocked: false,
            dead: false, deadT: 0, cpSet: false, cp: null, kills: 0,
            bot: !online && slot === 1,
            botSpd: !online && slot === 1 ? (def && def.botSpd ? def.botSpd : 0.9) : 0.9,
        };
    }
    function buildRound(keepSeed) {
        const def = getLevelDef(state.levelNum || 1);
        state.levelNum = def.id;
        state.level = Math.max(0, def.id - 1); // alias compat (0-based)
        state.levelName = def.name || ("Level " + def.id);
        state.endless = !!def.endless;
        // Level 1-100 deterministik dari data; 101+ juga deterministik per levelNum.
        state.seed = def.seed | 0;
        state.first = Math.random() < 0.5 ? 0 : 1; // 🎲 undian siapa jalan duluan
        ensureLevel(state.levelNum);
        state.players = [makeRacer(0, def), makeRacer(1, def)];
        state.enemies = levelData.foes.map((f) => {
            const s = SPEC[f.type], pl = levelData.plats[f.pi];
            const hp = Math.max(1, Math.round(s.hp * (def.hpMul || 1)));
            return { id: eid++, type: f.type, pi: f.pi, x: f.x, y: pl.y, hp, maxHp: hp, spd: s.spd, dmg: s.dmg, face: -1, dir: Math.random() < 0.5 ? -1 : 1, run: 0, atkCd: 0.6, atkT: 0, hurtT: 0, kb: 0 };
        });
        state.hearts = levelData.hearts.map((h) => ({ id: hid++, x: h.x, y: levelData.plats[h.pi].y, taken: false }));
        state.winner = -1; state.phase = "count"; state.countT = 1.6;
        particles = []; floaters = []; cam = 0;
    }
    function freshState() {
        const startLevel = Math.max(1, (campaign && campaign.unlocked) || 1);
        const def = getLevelDef(startLevel);
        state = {
            v: 2, seed: def.seed | 0, level: Math.max(0, def.id - 1), levelNum: def.id, levelName: def.name, score: 0,
            phase: "menu", countT: 0, winner: -1, first: 0, endless: !!def.endless,
            // 🎲 posisi P1/P2 diacak (host yang mengundi, lalu dipublish)
            assign: online ? (Math.random() < 0.5 ? [0, 1] : [1, 0]) : [0, 1],
            players: [], enemies: [], hearts: [], ev: [],
        };
        buildRound(true);
        state.phase = "menu";
        return state;
    }

    /* ---------- simulasi (hanya host / mode ai) ---------- */
    function respawn(p) {
        p.dead = false; p.hp = PLAYER_HP; p.vy = 0; p.stun = 0; p.invuln = 1.5;
        p.x = p.cp ? p.cp.x : 64 + p.slot * 44;
        p.y = p.cp ? p.cp.y : 470;
        p.pi = p.cp ? levelData.cpPi : 0;
        pushEv("spawn", p.x, p.y, { slot: p.slot });
    }
    function damageRacer(p, d) {
        if (p.dead || p.invuln > 0) return;
        if (p.slot === getMySlot() && cheats.god && cheatsAllowed) return;
        p.hp -= d; p.hurtT = 0.15; p.invuln = 0.6;
        pushEv("hurt", p.x, p.y - 40, { slot: p.slot });
        if (p.hp <= 0) { p.hp = 0; p.dead = true; p.deadT = 1.2; pushEv("dead", p.x, p.y - 20, { slot: p.slot }); }
    }
    function doSwing(p) {
        p.atkCd = SWING.cd; p.atkT = SWING.t;
        const mine = p.slot === getMySlot();
        let hit = false;
        for (const e of state.enemies) {
            if (e.hp <= 0) continue;
            const dx = (e.x - p.x) * p.face;
            if (dx > -8 && dx < SWING.range && Math.abs(e.y - p.y) < 62) {
                const dmg = mine && cheats.onehit && cheatsAllowed ? 9999 : Math.round(SWING.dmg * comboMul(p.combo));
                e.hp -= dmg; e.hurtT = 0.12; e.kb = p.face * 170; hit = true;
                pushEv("hit", e.x, e.y - 30, { n: dmg });
                if (e.hp <= 0) {
                    p.kills++; state.score += 10;
                    pushEv("die", e.x, e.y - 20, { c: SPEC[e.type].color });
                    if (Math.random() < 0.3) state.hearts.push({ id: hid++, x: e.x, y: e.y, taken: false });
                }
            }
        }
        if (hit) { p.combo = Math.min(12, p.combo + 1); p.comboT = 1.5; }
    }
    function winRound(slot) {
        if (state.phase !== "play") return;
        state.winner = slot; state.phase = "end";
        state.score += 100 + Math.ceil(state.players[slot].hp);
        pushEv("win", levelData.flagX, levelData.flagY - 50, { slot });
        if (slot === getMySlot() || (!online && slot === 0)) {
            campaign = markCampaignWin(state.levelNum || 1, state.score);
            best = Math.max(best, campaignBestScore(campaign));
        }
        publish();
    }
    function stepRacer(p, inp, dt) {
        p.hurtT = Math.max(0, p.hurtT - dt); p.landT = Math.max(0, p.landT - dt);
        p.invuln = Math.max(0, p.invuln - dt); p.stun = Math.max(0, p.stun - dt);
        p.atkCd = Math.max(0, p.atkCd - dt); p.atkT = Math.max(0, p.atkT - dt);
        p.airCd = Math.max(0, p.airCd - dt);
        p.comboT -= dt; if (p.comboT <= 0) p.combo = 0;
        if (p.dead) { p.deadT -= dt; if (p.deadT <= 0) respawn(p); return; }

        const mine = p.slot === getMySlot();
        const spd = SPD * (p.bot ? p.botSpd : 1) * (mine && cheats.speed && cheatsAllowed ? 1.5 : 1);
        const dir = p.stun > 0 ? 0 : (inp.r ? 1 : 0) - (inp.l ? 1 : 0);
        p.vx = dir * spd;
        if (dir !== 0) p.face = dir;
        if (p.onGround && Math.abs(p.vx) > 10) p.run += Math.abs(p.vx) * dt * 0.055;

        const fly = mine && cheats.fly && cheatsAllowed;
        const wantJ = inp.j && p.stun <= 0 && (p.onGround ? !p.jPrev : (fly && p.airCd <= 0));
        if (wantJ) { p.vy = -JUMP; p.onGround = false; p.airCd = 0.2; pushEv("jump", p.x, p.y, { slot: p.slot }); }
        p.jPrev = !!inp.j;
        if (inp.a && p.atkCd <= 0 && p.stun <= 0) doSwing(p);

        const prevX = p.x, prevY = p.y;
        p.x = clamp(p.x + p.vx * dt, 10, levelData.w - 10);
        p.blocked = false;
        // Dinding samping platform (tangga naik / sisi jurang).
        for (const pl of levelData.plats) {
            if (p.y > pl.y + 4 && p.y < pl.y + 72) {
                if (prevX + 8 <= pl.x && p.x + 8 > pl.x) { p.x = pl.x - 8; p.blocked = true; }
                if (prevX - 8 >= pl.x + pl.w && p.x - 8 < pl.x + pl.w) { p.x = pl.x + pl.w + 8; p.blocked = true; }
            }
        }
        p.vy = Math.min(1500, p.vy + G * dt);
        p.y += p.vy * dt;
        const wasGround = p.onGround;
        p.onGround = false;
        if (p.vy >= 0) {
            let bestPl = null, bestI = -1;
            for (let i = 0; i < levelData.plats.length; i++) {
                const pl = levelData.plats[i];
                if (p.x >= pl.x - 6 && p.x <= pl.x + pl.w + 6 && prevY <= pl.y + 1 && p.y >= pl.y) {
                    if (!bestPl || pl.y < bestPl.y) { bestPl = pl; bestI = i; }
                }
            }
            if (bestPl) {
                if (!wasGround) { p.landT = 0.12; pushEv("land", p.x, bestPl.y, { slot: p.slot }); }
                p.y = bestPl.y; p.vy = 0; p.onGround = true; p.pi = bestI;
            }
        }
        // Jurang.
        if (p.y > KILL_Y) {
            damageRacer(p, 25);
            if (!p.dead) {
                p.x = p.cp ? p.cp.x : 64 + p.slot * 44;
                p.y = p.cp ? p.cp.y : 470;
                p.vy = 0; p.invuln = 1; p.pi = p.cp ? levelData.cpPi : 0;
                pushEv("spawn", p.x, p.y, { slot: p.slot });
            }
        }
        // Checkpoint.
        if (!p.cpSet && Math.abs(p.x - levelData.cpX) < 22 && Math.abs(p.y - levelData.cpY) < 40) {
            p.cpSet = true; p.cp = { x: levelData.cpX, y: levelData.cpY };
            pushEv("cp", levelData.cpX, levelData.cpY, { slot: p.slot });
        }
        // Hati.
        for (const h of state.hearts) {
            if (!h.taken && Math.abs(p.x - h.x) < 26 && Math.abs(p.y - h.y) < 54) {
                h.taken = true; p.hp = Math.min(PLAYER_HP, p.hp + 25);
                pushEv("heal", h.x, h.y, { slot: p.slot });
            }
        }
        // Finish!
        if (p.onGround && p.pi === levelData.lastPi && p.x >= levelData.flagX - 6) winRound(p.slot);
    }
    function stepEnemy(e, dt) {
        e.atkCd = Math.max(0, e.atkCd - dt); e.atkT = Math.max(0, e.atkT - dt);
        e.hurtT = Math.max(0, e.hurtT - dt);
        e.x += e.kb * dt; e.kb -= e.kb * Math.min(1, 8 * dt);
        if (cheats.freeze && cheatsAllowed) return;
        const pl = levelData.plats[e.pi];
        const lo = pl.x + 12, hi = pl.x + pl.w - 12;
        let tgt = null, bd = 1e9;
        for (const p of state.players) {
            if (p.dead) continue;
            const d = Math.hypot(p.x - e.x, p.y - e.y);
            if (d < bd) { bd = d; tgt = p; }
        }
        if (tgt && bd < 240 && Math.abs(tgt.y - e.y) < 80) {
            const dir = Math.sign(tgt.x - e.x) || 1;
            e.face = dir; e.x += dir * e.spd * dt; e.run += e.spd * dt * 0.05;
            if (Math.abs(tgt.x - e.x) < 26 && Math.abs(tgt.y - e.y) < 46 && e.atkCd <= 0) {
                e.atkCd = 0.9; e.atkT = 0.2; damageRacer(tgt, e.dmg);
            }
        } else {
            e.x += e.dir * e.spd * 0.5 * dt; e.run += e.spd * 0.5 * dt * 0.05;
            if (e.x < lo) { e.x = lo; e.dir = 1; }
            if (e.x > hi) { e.x = hi; e.dir = -1; }
            e.face = e.dir;
        }
        e.x = clamp(e.x, lo, hi);
    }
    /* Bot: lompat hanya bila perlu + rem di udara agar tidak melewati platform.
       Logika ini sudah lolos uji simulasi pada ribuan level acak. */
    function botInput(p) {
        const inp = { l: false, r: true, j: false, a: false };
        if (p.dead || p.stun > 0) return { l: false, r: false, j: false, a: false };
        const L = levelData, n = L.plats.length;
        if (p.onGround && p.pi < n - 1) {
            const pl = L.plats[p.pi], nx = L.plats[p.pi + 1];
            const gap = nx.x - (pl.x + pl.w), rise = pl.y - nx.y;
            const walk = p.botSpd * SPD * Math.sqrt((2 * Math.max(0, -rise)) / G);
            if ((rise > 4 || gap > walk - 8) && p.x > pl.x + pl.w - 14) inp.j = true;
            if (p.blocked) inp.j = true;
        }
        if (!p.onGround && p.pi < n - 1 && p.x >= L.plats[p.pi + 1].x + 10) inp.r = false;
        for (const e of state.enemies) {
            if (e.hp <= 0) continue;
            const dx = (e.x - p.x) * p.face;
            if (dx > -6 && dx < 85 && Math.abs(e.y - p.y) < 60) { inp.a = true; break; }
        }
        return inp;
    }
    function simStep(dt) {
        const slow = cheats.freeze || cheats.slow ? (cheats.slow && cheatsAllowed ? 0.45 : 1) : 1;
        for (let i = 0; i < 2; i++) {
            const p = state.players[i];
            const inp = p.bot ? botInput(p) : inputs[i];
            stepRacer(p, inp, p.bot ? dt * slow : dt);
        }
        for (const e of state.enemies) if (e.hp > 0) stepEnemy(e, dt * slow);
        state.enemies = state.enemies.filter((e) => e.hp > 0);
    }

    /* ---------- aksi & jaringan ---------- */
    function publish() {
        if (online && isHost && state) room.publishState(state).catch(console.warn);
    }
    function startRun(resetToUnlocked) {
        if (resetToUnlocked) {
            campaign = loadCampaign();
            state.levelNum = Math.max(1, (campaign && campaign.unlocked) || 1);
        }
        if (!state.levelNum) state.levelNum = 1;
        state.score = 0;
        buildRound(true);
        publish();
    }
    function applyAction(a, actor) {
        if (destroyed || !state || !a || typeof a !== "object") return;
        if (actor !== 0 && actor !== 1) return; // validasi aktor
        switch (a.t) {
            case "in":
                if (a.in) inputs[actor] = { l: !!a.in.l, r: !!a.in.r, j: !!a.in.j, a: !!a.in.a };
                break;
            case "start": startRun(true); break;
            case "next":
                if (state.phase === "end") { state.levelNum = Math.max(1, (state.levelNum || 1) + 1); buildRound(true); publish(); }
                break;
            case "retry":
                if (state.phase === "end") { buildRound(true); publish(); }
                break;
            case "pause":
                if (state.phase === "play") state.phase = "paused";
                else if (state.phase === "paused") state.phase = "play";
                publish();
                break;
        }
    }
    function submitAction(a) {
        if (online && !isHost) { room.sendAction(a).catch(console.warn); return; }
        applyAction(a, getMySlot());
    }
    function applyLocalInput() {
        const inp = { l: kb.l || vc.l, r: kb.r || vc.r, j: kb.j || vc.j, a: kb.a || vc.a || ms.a };
        if (online && !isHost) {
            pendingInp = inp;
            const now = performance.now();
            if (now - lastSent >= 60) sendNow();
            else if (!inTimer) inTimer = setTimeout(sendNow, 60 - (now - lastSent));
        } else {
            inputs[getMySlot()] = inp;
        }
    }
    function sendNow() {
        if (inTimer) { clearTimeout(inTimer); inTimer = null; }
        if (!pendingInp || destroyed) return;
        lastSent = performance.now();
        room.sendAction({ t: "in", in: pendingInp }).catch(console.warn);
        pendingInp = null;
    }
    function onSnap(s) {
        if (destroyed || !s || !s.players) return;
        const ln = Math.max(1, (s.levelNum | 0) || ((s.level | 0) + 1) || 1);
        ensureLevel(ln);
        snaps.push({ t: performance.now(), s });
        if (snaps.length > 8) snaps.shift();
    }
    /* Guest: interpolasi antar snapshot (render ±130ms di belakang). */
    function guestVis() {
        if (!snaps.length) return null;
        const rt = performance.now() - 130;
        let a = snaps[0], b = snaps[snaps.length - 1];
        for (let i = 0; i < snaps.length - 1; i++) {
            if (snaps[i].t <= rt && snaps[i + 1].t >= rt) { a = snaps[i]; b = snaps[i + 1]; break; }
        }
        if (rt >= b.t) {
            const dt = Math.min(0.12, (rt - b.t) / 1000);
            return Object.assign({}, b.s, {
                players: b.s.players.map((p) => Object.assign({}, p, { x: p.x + p.vx * dt, y: p.y + p.vy * dt })),
            });
        }
        const al = b.t > a.t ? clamp((rt - a.t) / (b.t - a.t), 0, 1) : 1;
        return Object.assign({}, b.s, {
            players: b.s.players.map((bp) => {
                const ap = a.s.players.find((q) => q.slot === bp.slot) || bp;
                return Object.assign({}, bp, { x: lerp(ap.x, bp.x, al), y: lerp(ap.y, bp.y, al), run: lerp(ap.run, bp.run, al) });
            }),
            enemies: b.s.enemies.map((be) => {
                const ae = a.s.enemies.find((q) => q.id === be.id) || be;
                return Object.assign({}, be, { x: lerp(ae.x, be.x, al), y: lerp(ae.y, be.y, al) });
            }),
        });
    }

    /* ---------- input: keyboard, mouse, tombol virtual ---------- */
    const KEYMAP = {
        ArrowLeft: "l", KeyA: "l", ArrowRight: "r", KeyD: "r",
        ArrowUp: "j", KeyW: "j", Space: "j", KeyJ: "a", KeyX: "a", KeyF: "a",
    };
    window.addEventListener("keydown", (e) => {
        if (destroyed) return;
        const t = e.target;
        if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
        const k = KEYMAP[e.code];
        if (k) {
            e.preventDefault();
            if (!helpOpen && !cheatsOpen && !kb[k]) { kb[k] = true; applyLocalInput(); }
            return;
        }
        // Prioritas: help → cheats → pause/Escape → aksi game.
        if (e.code === "KeyH") { e.preventDefault(); toggleHelp(); return; }
        if (e.code === "KeyC") { e.preventDefault(); if (cheatsAllowed && !helpOpen) toggleCheats(); return; }
        if (e.code === "KeyR") { e.preventDefault(); if (!helpOpen && !cheatsOpen) restartRun(); return; }
        if (e.code === "KeyP" || e.code === "Escape") {
            e.preventDefault();
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) toggleCheats(false);
            else submitAction({ t: "pause" });
            return;
        }
        if (e.code === "Enter") {
            const s = curState();
            if (!s) return;
            e.preventDefault();
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) toggleCheats(false);
            else if (s.phase === "menu") submitAction({ t: "start" });
            else if (s.phase === "end") submitAction({ t: s.winner === getMySlot() ? "next" : "retry" });
        }
    }, sig);
    window.addEventListener("keyup", (e) => {
        const k = KEYMAP[e.code];
        if (k) { kb[k] = false; applyLocalInput(); }
    }, sig);
    // Mouse: klik/tahan di arena = serang.
    canvas.addEventListener("pointerdown", (e) => { e.preventDefault(); ms.a = true; applyLocalInput(); }, sig);
    window.addEventListener("pointerup", () => { if (ms.a) { ms.a = false; applyLocalInput(); } }, sig);
    canvas.addEventListener("contextmenu", (e) => e.preventDefault(), sig);
    // Tombol virtual (multi-touch aman lewat pointer capture).
    root.querySelectorAll("[data-vk]").forEach((b) => {
        const k = b.dataset.vk;
        b.addEventListener("pointerdown", (e) => {
            e.preventDefault(); e.stopPropagation();
            try { b.setPointerCapture(e.pointerId); } catch (err) { }
            vc[k] = true; applyLocalInput();
        }, sig);
        const off = (e) => { e.preventDefault(); vc[k] = false; applyLocalInput(); };
        b.addEventListener("pointerup", off, sig);
        b.addEventListener("pointercancel", off, sig);
    });
    if (window.matchMedia("(pointer: coarse)").matches) appEl.classList.add("touch");

    /* ---------- bantuan, cheat, klik UI ---------- */
    function refreshOverlays() {
        const s = curState();
        if (!s) return;
        ovMenu.hidden = s.phase !== "menu" || cheatsOpen || helpOpen;
        ovEnd.hidden = s.phase !== "end" || cheatsOpen || helpOpen;
        ovPause.hidden = s.phase !== "paused" || cheatsOpen || helpOpen;
        ovCheats.hidden = !cheatsOpen || helpOpen;
        ovHelp.hidden = !helpOpen;
    }
    function releaseInputs() {
        kb.l = kb.r = kb.j = kb.a = false;
        vc.l = vc.r = vc.j = vc.a = false;
        ms.a = false;
        applyLocalInput();
    }
    function setPaused(on) {
        const s = curState();
        if (!s || !isHost) return false;
        if (on && s.phase === "play") { submitAction({ t: "pause" }); return true; }
        if (!on && s.phase === "paused") { submitAction({ t: "pause" }); return true; }
        return false;
    }
    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) {
            cheatsOpen = false;
            pausedByHelp = setPaused(true);
        } else if (pausedByHelp) {
            setPaused(false);
            pausedByHelp = false;
        }
        refreshOverlays();
    }
    function toggleCheats(on) {
        if (!cheatsAllowed) return;
        if (helpOpen) toggleHelp(false);
        cheatsOpen = typeof on === "boolean" ? on : !cheatsOpen;
        refreshOverlays();
    }
    function restartRun() {
        if (online && !isHost) return;
        if (helpOpen) toggleHelp(false);
        if (cheatsOpen) toggleCheats(false);
        if (!state) return;
        startRun();
        showBanner("ULANG", 800);
    }
    function cheatAct(kind) {
        if (!cheatsAllowed || !isHost || !state) return;
        const me = state.players[getMySlot()];
        if (kind === "heal" && me) { me.hp = PLAYER_HP; pushEv("heal", me.x, me.y, { slot: me.slot }); }
        if (kind === "kill") {
            for (const e of state.enemies) if (e.hp > 0) { e.hp = 0; me.kills++; state.score += 10; pushEv("die", e.x, e.y - 20, { c: SPEC[e.type].color }); }
            state.enemies = [];
        }
        if (kind === "skip" && !online && state.phase === "play") winRound(0);
        publish();
    }
    root.addEventListener("click", (e) => {
        const t = e.target;
        if (!t || !t.closest) return;
        if (t.closest("[data-help]")) { sfx(440, 0.05); toggleHelp(); return; }
        if (t.closest("[data-cheats]")) { sfx(440, 0.05); toggleCheats(); return; }
        if (t.closest("[data-pause]")) { sfx(440, 0.05); submitAction({ t: "pause" }); return; }
        if (t.closest("[data-restart]")) { sfx(440, 0.05); restartRun(); return; }
        if (t.closest("[data-exit]")) { onExit(); return; }
        const ct = t.closest("[data-cheat]");
        if (ct && cheatsAllowed) {
            const on = !cheats[ct.dataset.cheat];
            cheats[ct.dataset.cheat] = on;
            ct.classList.toggle("on", on);
            const em = ct.querySelector("em");
            if (em) em.textContent = on ? "ON" : "OFF";
            return;
        }
        const ca = t.closest("[data-cheatact]");
        if (ca) { cheatAct(ca.dataset.cheatact); sfx(440, 0.05); return; }
        const b = t.closest("[data-act]");
        if (!b) return;
        sfx(440, 0.05, "square", 0.02);
        switch (b.dataset.act) {
            case "start": submitAction({ t: "start" }); break;
            case "next": submitAction({ t: "next" }); break;
            case "retry": submitAction({ t: "retry" }); break;
            case "resume": submitAction({ t: "pause" }); break;
            case "helpclose": toggleHelp(false); break;
            case "cheatclose": toggleCheats(false); break;
            case "touch": appEl.classList.toggle("touch"); break;
            case "sound": {
                soundOn = !soundOn;
                const ico = qs('[data-act="sound"] svg');
                if (ico) ico.outerHTML = iconSVG(soundOn ? "volume" : "volumeX", { size: 14 });
                b.setAttribute("aria-label", soundOn ? "Mute" : "Unmute");
                break;
            }
        }
    }, sig);
    root.addEventListener("change", (e) => {
        const c = e.target.closest("[data-cheat]");
        if (c && cheatsAllowed) cheats[c.dataset.cheat] = c.checked;
    }, sig);

    /* ---------- ukuran kanvas ---------- */
    function resize() {
        const r = panel.getBoundingClientRect();
        dpr = Math.min(2, window.devicePixelRatio || 1);
        canvas.width = Math.max(1, Math.round(r.width * dpr));
        canvas.height = Math.max(1, Math.round(r.height * dpr));
        scale = r.height / WORLD_H;
        viewW = r.width / scale;
    }
    const ro = new ResizeObserver(resize);
    ro.observe(panel);
    resize();

    /* ---------- render ---------- */
    function rr(x, y, w, h, r) {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.arcTo(x + w, y, x + w, y + h, r);
        ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r);
        ctx.arcTo(x, y, x + w, y, r);
        ctx.closePath();
    }
    function drawHills(par, base, amp, color, s1, s2, t) {
        ctx.beginPath();
        ctx.moveTo(0, WORLD_H);
        for (let x = 0; x <= viewW + 24; x += 24) {
            const wx = x + cam * par;
            ctx.lineTo(x, base - (Math.sin(wx * 0.004 + s1) * amp + Math.sin(wx * 0.011 + s2) * amp * 0.5));
        }
        ctx.lineTo(viewW, WORLD_H);
        ctx.closePath();
        ctx.fillStyle = color;
        ctx.fill();
    }
    function drawStick(p, col, t, isEnemy) {
        const sc = isEnemy ? SPEC[p.type].scale : 1;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.scale(sc, sc);
        if (!isEnemy && p.landT > 0) { const k = p.landT / 0.12; ctx.scale(1 + 0.08 * k, 1 - 0.08 * k); }
        if (!isEnemy && p.dead) { ctx.globalAlpha = Math.max(0, p.deadT / 1.2); ctx.rotate(p.face * 1.4); }
        else if (!isEnemy && p.invuln > 0) ctx.globalAlpha = 0.6 + 0.3 * Math.sin(t * 26);
        if (isEnemy && p.atkT > 0) ctx.rotate(p.face * 0.14);
        const flash = p.hurtT > 0 && Math.floor(t * 30) % 2 === 0;
        const c = flash ? "#ffffff" : col;
        const moving = isEnemy ? true : Math.abs(p.vx) > 10 && p.onGround;
        const grounded = isEnemy ? true : p.onGround;
        const bob = grounded && !moving ? Math.sin(t * 2.6 + (p.slot || 0) * 2) * 1.3 : 0;
        ctx.translate(0, bob);
        ctx.lineCap = "round"; ctx.lineJoin = "round";
        ctx.strokeStyle = c; ctx.lineWidth = isEnemy ? 3 : 3.4;
        const hip = isEnemy ? -20 : -24, sh = isEnemy ? -32 : -38, head = isEnemy ? -40 : -47, hr = isEnemy ? 5.6 : 6.6;
        let a1, a2;
        if (!grounded) { a1 = 0.6; a2 = -0.45; }
        else if (moving) { a1 = Math.sin(p.run) * 0.75; a2 = Math.sin(p.run + Math.PI) * 0.75; }
        else { a1 = 0.14; a2 = -0.14; }
        const fy = grounded ? 0 : -7;
        const lift1 = moving && grounded ? Math.max(0, Math.cos(p.run)) * 4 : 0;
        const lift2 = moving && grounded ? Math.max(0, Math.cos(p.run + Math.PI)) * 4 : 0;
        ctx.beginPath();
        ctx.moveTo(0, hip); ctx.lineTo(Math.sin(a1) * 13 * p.face, fy - lift1);
        ctx.moveTo(0, hip); ctx.lineTo(Math.sin(a2) * 13 * p.face, fy - lift2);
        ctx.moveTo(0, hip); ctx.lineTo(0, sh);
        ctx.stroke();
        ctx.beginPath(); ctx.arc(0, head, hr, 0, Math.PI * 2);
        ctx.fillStyle = "#0b0e1a"; ctx.fill(); ctx.stroke();
        if (isEnemy) {
            // tangan menacing ke depan
            ctx.beginPath();
            ctx.moveTo(0, sh + 3); ctx.lineTo(p.face * 10, sh + 7 + Math.sin(p.run) * 2);
            ctx.moveTo(0, sh + 3); ctx.lineTo(p.face * 9, sh + 11 - Math.sin(p.run) * 2);
            ctx.stroke();
            if (p.type === "brute") { // tanduk
                ctx.beginPath();
                ctx.moveTo(-4, head - hr); ctx.lineTo(-7, head - hr - 6);
                ctx.moveTo(4, head - hr); ctx.lineTo(7, head - hr - 6);
                ctx.stroke();
            }
        } else {
            // lengan belakang
            ctx.beginPath(); ctx.moveTo(0, sh); ctx.lineTo(-p.face * 9, sh + 9 + (moving ? Math.sin(p.run) * 3 : 0)); ctx.stroke();
            // lengan pedang + pedang + jejak ayun
            const prog = p.atkT > 0 ? 1 - p.atkT / SWING.t : -1;
            const th = prog >= 0 ? -1.35 + prog * 2.35 : -0.45;
            const ang = p.face === 1 ? th : Math.PI - th;
            const hx = Math.cos(ang) * 13, hy = sh + Math.sin(ang) * 13;
            ctx.beginPath(); ctx.moveTo(0, sh); ctx.lineTo(hx, hy); ctx.stroke();
            ctx.strokeStyle = "#e2e8f0"; ctx.lineWidth = 4;
            ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx + Math.cos(ang) * 24, hy + Math.sin(ang) * 24); ctx.stroke();
            if (prog >= 0) {
                const a0 = p.face === 1 ? -1.35 : Math.PI + 1.35;
                ctx.beginPath(); ctx.moveTo(0, sh);
                ctx.arc(0, sh, 38, Math.min(a0, ang), Math.max(a0, ang));
                ctx.closePath();
                ctx.fillStyle = "rgba(253,224,71," + (0.32 * (1 - prog)).toFixed(3) + ")";
                ctx.fill();
            }
            if (p.stun > 0) { // bintang pusing
                ctx.fillStyle = "#fde047";
                for (let k = 0; k < 3; k++) {
                    const a = t * 5 + k * 2.09;
                    ctx.beginPath(); ctx.arc(Math.cos(a) * 11, head - 11 + Math.sin(a) * 4, 2, 0, Math.PI * 2); ctx.fill();
                }
            }
        }
        ctx.restore();
        // bar HP & nama (koordinat dunia, tanpa transform)
        if (isEnemy) {
            const bw = 26, bx = p.x - bw / 2, by = p.y - 52 * sc;
            ctx.fillStyle = "#1e2749"; rr(bx, by, bw, 3.5, 2); ctx.fill();
            ctx.fillStyle = col; rr(bx, by, bw * clamp(p.hp / p.maxHp, 0, 1), 3.5, 2); ctx.fill();
        } else if (!p.dead) {
            const tag = online ? (p.slot === getMySlot() ? "KAMU" : "LAWAN") : (p.slot === 0 ? "KAMU" : "BOT");
            ctx.font = "700 10px system-ui,sans-serif"; ctx.textAlign = "center";
            ctx.fillStyle = col; ctx.fillText(tag, p.x, p.y - 68);
            const bw = 30, bx = p.x - bw / 2, by = p.y - 64;
            ctx.fillStyle = "#1e2749"; rr(bx, by, bw, 3.5, 2); ctx.fill();
            ctx.fillStyle = col; rr(bx, by, bw * clamp(p.hp / PLAYER_HP, 0, 1), 3.5, 2); ctx.fill();
        }
    }
    function draw(vis, t, dt) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
        // langit
        const sky = ctx.createLinearGradient(0, 0, 0, WORLD_H);
        sky.addColorStop(0, "#0b0e1a"); sky.addColorStop(1, "#151b38");
        ctx.fillStyle = sky; ctx.fillRect(0, 0, viewW, WORLD_H);
        if (!levelData || !vis) {
            ctx.fillStyle = "#64748b"; ctx.font = "600 15px system-ui,sans-serif"; ctx.textAlign = "center";
            ctx.fillText(online && !isHost ? "Menunggu host…" : "Memuat…", viewW / 2, WORLD_H / 2);
            return;
        }
        // bintang & bulan
        for (const s of stars) {
            const sx = (((s.x - cam * 0.12) % (viewW + 60)) + viewW + 60) % (viewW + 60) - 30;
            ctx.globalAlpha = 0.35 + 0.35 * Math.sin(t * 1.5 + s.p);
            ctx.fillStyle = "#cbd5e1";
            ctx.beginPath(); ctx.arc(sx, s.y, s.r, 0, Math.PI * 2); ctx.fill();
        }
        ctx.globalAlpha = 0.9; ctx.fillStyle = "#e2e8f0";
        ctx.beginPath(); ctx.arc(viewW * 0.78 - cam * 0.03, 86, 22, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 1;
        drawHills(0.25, 430, 60, "#131a36", 1.3, 4.1, t);
        drawHills(0.5, 480, 46, "#182148", 2.7, 0.6, t);

        // kamera
        const me = vis.players[getMySlot()] || vis.players[0];
        const target = clamp(me.x - viewW * 0.38, 0, Math.max(0, levelData.w - viewW));
        cam += (target - cam) * Math.min(1, dt * 7);
        shakeT = Math.max(0, shakeT - dt);
        const shx = shakeT > 0 ? (Math.random() - 0.5) * 2 * shakeMag * (shakeT / 0.3) : 0;
        const shy = shakeT > 0 ? (Math.random() - 0.5) * 2 * shakeMag * (shakeT / 0.3) : 0;
        if (shakeT <= 0) shakeMag = 0;
        ctx.save();
        ctx.translate(-cam + shx, shy);

        const plats = levelData.plats;
        // duri jurang
        ctx.fillStyle = "#4c1024";
        for (let i = 0; i < plats.length - 1; i++) {
            const g0 = plats[i].x + plats[i].w, g1 = plats[i + 1].x;
            if (g1 - g0 < 12 || g1 < cam - 40 || g0 > cam + viewW + 40) continue;
            for (let x = g0 + 4; x < g1 - 4; x += 14) {
                ctx.beginPath(); ctx.moveTo(x, 616); ctx.lineTo(x + 7, 598); ctx.lineTo(x + 14, 616); ctx.closePath(); ctx.fill();
            }
        }
        // platform
        for (const pl of plats) {
            if (pl.x + pl.w < cam - 40 || pl.x > cam + viewW + 40) continue;
            ctx.fillStyle = "#1d2547"; rr(pl.x, pl.y, pl.w, 16, 5); ctx.fill();
            ctx.strokeStyle = "#5562b8"; ctx.lineWidth = 2.5; ctx.lineCap = "round";
            ctx.beginPath(); ctx.moveTo(pl.x + 4, pl.y + 1.5); ctx.lineTo(pl.x + pl.w - 4, pl.y + 1.5); ctx.stroke();
        }
        // checkpoint
        {
            const cx = levelData.cpX, cy = levelData.cpY;
            const act = me.cpSet;
            ctx.strokeStyle = act ? "#34d399" : "#64748b"; ctx.lineWidth = 3;
            ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx, cy - 44); ctx.stroke();
            ctx.fillStyle = act ? "#34d399" : "#64748b";
            ctx.beginPath(); ctx.arc(cx, cy - 48, 4.5 + (act ? Math.sin(t * 4) * 1.2 : 0), 0, Math.PI * 2); ctx.fill();
        }
        // bendera finish (berkibar)
        {
            const fx = levelData.flagX, fy = levelData.flagY;
            ctx.strokeStyle = "#94a3b8"; ctx.lineWidth = 3.5;
            ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx, fy - 92); ctx.stroke();
            const wv = Math.sin(t * 5) * 3;
            ctx.fillStyle = "#fde047";
            ctx.beginPath(); ctx.moveTo(fx, fy - 92); ctx.lineTo(fx + 36 + wv, fy - 82); ctx.lineTo(fx, fy - 72); ctx.closePath(); ctx.fill();
            ctx.globalAlpha = 0.25 + 0.15 * Math.sin(t * 3);
            ctx.fillStyle = "#fde047";
            ctx.beginPath(); ctx.arc(fx, fy - 4, 14, 0, Math.PI * 2); ctx.fill();
            ctx.globalAlpha = 1;
        }
        // hati
        for (const h of vis.hearts) {
            if (h.taken) continue;
            const hy = h.y - 26 + Math.sin(t * 3 + h.id) * 4;
            ctx.fillStyle = "#f472b6";
            ctx.beginPath();
            ctx.moveTo(h.x, hy + 7);
            ctx.bezierCurveTo(h.x - 10, hy - 2, h.x - 5, hy - 9, h.x, hy - 3);
            ctx.bezierCurveTo(h.x + 5, hy - 9, h.x + 10, hy - 2, h.x, hy + 7);
            ctx.fill();
        }
        // musuh & pembalap
        for (const e of vis.enemies) {
            if (e.x < cam - 60 || e.x > cam + viewW + 60) continue;
            drawStick(e, SPEC[e.type].color, t, true);
        }
        for (const p of vis.players) drawStick(p, SLOT_COLOR[p.slot], t, false);
        // partikel
        for (const p of particles) {
            const k = 1 - p.t / p.life;
            ctx.globalAlpha = Math.max(0, k);
            if (p.kind === "ring") {
                ctx.strokeStyle = p.c; ctx.lineWidth = 2.5;
                ctx.beginPath(); ctx.arc(p.x, p.y, p.r + (1 - k) * 30, 0, Math.PI * 2); ctx.stroke();
            } else if (p.kind === "confetti") {
                ctx.fillStyle = p.c; ctx.fillRect(p.x - p.r / 2, p.y - p.r / 2, p.r, p.r * 1.6);
            } else {
                ctx.fillStyle = p.c;
                ctx.beginPath(); ctx.arc(p.x, p.y, p.r * k + 0.4, 0, Math.PI * 2); ctx.fill();
            }
        }
        ctx.globalAlpha = 1;
        // angka damage melayang
        ctx.font = "800 13px system-ui,sans-serif"; ctx.textAlign = "center";
        for (const f of floaters) {
            ctx.globalAlpha = Math.max(0, 1 - f.t / 0.8);
            ctx.fillStyle = f.c;
            ctx.fillText(f.txt, f.x, f.y - f.t * 34);
        }
        ctx.globalAlpha = 1;
        ctx.restore();
    }

    /* ---------- HUD & overlay ---------- */
    const hudCache = {};
    function setText(el, key, val) {
        if (hudCache[key] !== val) { hudCache[key] = val; el.textContent = val; }
    }
    function syncUI(vis, t) {
        const s = curState();
        if (!s || !vis) return;
        const me = vis.players[getMySlot()] || vis.players[0];
        const hp = Math.max(0, Math.ceil(me.hp));
        const ln = Math.max(1, (s.levelNum | 0) || ((s.level | 0) + 1) || 1);
        const lname = s.levelName || (getLevelDef(ln).name);
        const isEndless = !!s.endless || ln > 100;
        setText(hud.hp, "hp", String(hp));
        hud.hpfill.style.width = clamp(hp, 0, 100) + "%";
        hud.hpfill.style.background = hp > 55 ? "#34d399" : hp > 25 ? "#fbbf24" : "#f87171";
        setText(hud.lv, "lv", String(ln) + (isEndless ? "+" : ""));
        setText(hud.score, "score", String(s.score));
        setText(hud.kills, "kills", String(me.kills));
        setText(hud.best, "best", String(best));
        setText(hud.combo, "combo", "x" + comboMul(me.combo).toFixed(2).replace(/0+$/, "").replace(/\.$/, ""));
        if (levelData) {
            hud.dot0.style.left = clamp((vis.players[0].x / levelData.flagX) * 100, 0, 100) + "%";
            hud.dot1.style.left = clamp((vis.players[1].x / levelData.flagX) * 100, 0, 100) + "%";
        }
        const statusTxt = { menu: "Siap", count: "Bersiap…", play: online ? "Online • Main" : "Main", paused: "Jeda", end: "Selesai" }[s.phase] || "Siap";
        setText(hud.status, "status", statusTxt);

        // transisi fase => banner & overlay
        if (s.phase !== prevPhase) {
            if (s.phase === "count") {
                showBanner("LEVEL " + ln + " • " + lname + (online ? " • Kamu P" + (getMySlot() + 1) : ""), 1500);
            }
            if (s.phase === "play" && prevPhase === "count") {
                const mineFirst = s.first === getMySlot();
                showBanner(mineFirst ? "GO! KAMU DULUAN" : (online ? "GO! P" + (s.first + 1) + " DULUAN" : "GO! BOT DULUAN"), 1300);
            }
            if (s.phase === "end") {
                const win = s.winner === getMySlot();
                const title = qs('[data-el="endtitle"]');
                title.textContent = win ? "Menang!" : online ? "P" + (s.winner + 1) + " sampai duluan" : "Bot sampai duluan!";
                title.className = win ? "win" : "lose";
                qs('[data-el="endlv"]').textContent = "LV " + ln + (isEndless ? " ENDLESS" : "/100");
                if (s.score > best) { best = s.score; campaign = loadCampaign(); if (s.score > (Number(campaign.bestScore) || 0)) { campaign.bestScore = s.score; saveCampaign(campaign); } }
                const nextLn = ln + 1;
                const nextName = getLevelDef(nextLn).name;
                qs('[data-el="endmsg"]').textContent =
                    (win ? playerName + " mencapai bendera lebih dulu. " : "Lawanmu lebih cepat kali ini. ") +
                    "Stage: " + lname + ". Skor " + s.score + " • Kill " + me.kills + " • Best " + best + "." +
                    (win ? (" Berikutnya: LV " + nextLn + " — " + nextName + ".") : "");
                const canDrive = !online || isHost;
                qs('[data-el="endbtns"]').hidden = !canDrive;
                qs('[data-el="endwait"]').hidden = canDrive;
                const nextBtn = qs('[data-act="next"]');
                if (nextBtn) {
                    nextBtn.hidden = online ? false : !win;
                    nextBtn.textContent = (!isEndless && ln === 100 && win) ? "Masuk Endless (101+)" : "Level berikutnya";
                }
                qs('[data-act="retry"]').hidden = online ? false : !win;
                showBanner("FINISH!", 1200);
            }
            prevPhase = s.phase;
        }
        refreshOverlays();
        const pbtn = qs("[data-pause]");
        if (pbtn) {
            const label = pbtn.querySelector(".gui-btn-label");
            if (label) label.textContent = s.phase === "paused" ? "Resume" : "Pause";
            pbtn.setAttribute("aria-label", s.phase === "paused" ? "Resume" : "Pause");
        }
        const cbtn = qs("[data-cheats]");
        if (cbtn) {
            const active = Object.keys(cheats).filter((k) => cheats[k]).length;
            cbtn.classList.toggle("on", active > 0);
            const label = cbtn.querySelector(".gui-btn-label");
            if (label) label.textContent = cheatsOpen ? "Close" : (active ? "Cheats " + active : "Cheats");
        }
    }

    /* ---------- loop utama ---------- */
    let wasFrozen = false;
    function frame(now) {
        if (destroyed) return;
        raf = requestAnimationFrame(frame);
        if (!lastT) lastT = now;
        const dt = Math.min(0.033, (now - lastT) / 1000);
        lastT = now;
        const cur = isHost ? state : (snaps.length ? snaps[snaps.length - 1].s : null);
        const frozen = helpOpen || cheatsOpen || Boolean(cur && cur.phase === "paused");

        // Jeda/memodal: hentikan sim & efek, lalu geser penanda waktu saat lanjut.
        if (!wasFrozen && frozen) {
            pauseAnchor = performance.now();
            releaseInputs();
        } else if (wasFrozen && !frozen) {
            const shift = performance.now() - pauseAnchor;
            for (const sn of snaps) sn.t += shift;
            lastSent += shift;
            lastPub += shift;
        }
        wasFrozen = frozen;
        if (!frozen) visualT += dt;
        if (!banner.hidden && visualT >= bannerUntil) banner.hidden = true;

        if (isHost && state && !frozen) {
            if (state.phase === "count") {
                state.countT -= dt;
                if (state.countT <= 0) {
                    state.phase = "play";
                    state.players[1 - state.first].stun = 1.1; // 🎲 yang kalah undian diam dulu
                    publish();
                }
            } else if (state.phase === "play") {
                simStep(dt);
            }
            consumeEvents(state);
            if (online && now - lastPub > 100) { lastPub = now; publish(); }
        }
        const vis = isHost ? state : guestVis();
        if (!isHost && snaps.length) consumeEvents(snaps[snaps.length - 1].s);

        if (!frozen) {
            // update efek
            for (const p of particles) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.grav * dt; }
            particles = particles.filter((p) => p.t < p.life);
            if (particles.length > 240) particles.splice(0, particles.length - 240);
            for (const f of floaters) f.t += dt;
            floaters = floaters.filter((f) => f.t < 0.8);
        }

        draw(vis, visualT, frozen ? 0 : dt);
        if (vis) syncUI(vis, visualT);
    }

    /* ---------- inisialisasi mode ---------- */
    if (online) {
        room.onRoom((r) => { if (!destroyed) roomData = (r && r.room) || r || roomData; });
        if (isHost) {
            freshState();
            publish();
            room.onAction((a) => applyAction(a, state.assign[1])); // aktor = slot guest hasil undian
        } else {
            room.onState((s) => onSnap(s));
        }
    } else {
        freshState(); // mode ai: pemain vs bot, tanpa database
    }
    raf = requestAnimationFrame(frame);

    /* ---------- cleanup ---------- */
    return {
        destroy() {
            destroyed = true;
            ac.abort();
            ro.disconnect();
            if (raf) cancelAnimationFrame(raf);
            clearTimeout(inTimer);
            if (AC) { try { AC.close(); } catch (e) { } }
            removeGameStyle(META.id);
        },
    };
}
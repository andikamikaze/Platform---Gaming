/* ==== GAME: stickman-fighter.js ==== */
/* =============================================================
STICKMAN FIGHTER — duel 2D side-scrolling realtime.
- Template baru: export META + export mount(root, context).
- Mode AI (vs bot) & mode room (online, host-authoritative).
- Arena acak tiap ronde (dijamin bisa diselesaikan), kamera
  side-scroll, giliran pertama & posisi pemain diacak.
- Kontrol sederhana: gerak, lompat, 1 tombol serang (combo
  otomatis), tangkis, jurus. Keyboard + mouse + tombol virtual.
- Overlay tutorial & overlay cheat (khusus mode AI).
============================================================= */
import { iconSVG } from "../JS/icons.js";
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

export const META = {
    id: "stickman-fighter", // harus sama dengan nama file (tanpa .js)
    name: "Stickman Fighter",
    category: "action",
    catLabel: "Action",
    desc: "Duel stickman 2D side-scroll: gerak, lompat, tahan SERANG untuk combo, tangkis, dan lepas jurus. Menang 2 ronde untuk juara.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="13" r="5"/><path d="M12 18v13M12 22l-6 5M12 22l3-8M12 31l-4 10M12 31l6 9"/><path d="M15 25l14-7" stroke="#f87171" stroke-width="3.4"/><path d="M33 10v6M30 13h6" stroke="#fde047" stroke-width="3"/></svg>',
    bg: ["#831843", "#312e81"],
    bestKey: "stickmanFighterWins",
};

/* ================= logika murni (tanpa DOM) ================= */
const VW = 960, VH = 420, GROUND = 352, GRAV = 1500, JUMPV = 560, BASE_SPD = 185;
const ROUND_TIME = 60, WINS_NEEDED = 2;

const HEROES = [
    { key: "blaze", name: "Blaze", color: "#fb923c", sp: "Fireball", spDesc: "Bola api jarak jauh (16 dmg)", spDmg: 16, spCd: 6 },
    { key: "frost", name: "Frost", color: "#38bdf8", sp: "Frost Burst", spDesc: "Es pembeku 1,1 detik (10 dmg)", spDmg: 10, spCd: 7 },
    { key: "volt", name: "Volt", color: "#facc15", sp: "Dash Strike", spDesc: "Terjang menembus lawan (15 dmg)", spDmg: 15, spCd: 5 },
];
const MOVES = {
    punch: { dmg: 8, reach: 60, wind: 0.06, act: 0.12, rec: 0.12, gap: 0.08, kb: 14, lunge: 80 },
    kick: { dmg: 13, reach: 76, wind: 0.10, act: 0.14, rec: 0.18, gap: 0.14, kb: 30, lunge: 120 },
};
const COMBO = ["punch", "punch", "kick"]; // tahan SERANG -> combo otomatis
const DIFFS = [
    { name: "Santai", react: 0.55, aggr: 0.55, block: 0.22, sp: 0.30, spd: 0.85, mul: 0.8 },
    { name: "Normal", react: 0.34, aggr: 0.75, block: 0.38, sp: 0.45, spd: 1.00, mul: 1.0 },
    { name: "Sengit", react: 0.20, aggr: 0.90, block: 0.55, sp: 0.60, spd: 1.12, mul: 1.2 },
];

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function mulberry(seed) {
    let a = seed >>> 0;
    return function () {
        a |= 0; a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
/* RNG deterministik yang state-nya ikut tersimpan di S (serializable). */
function rnd(S) {
    S.rngS = (S.rngS + 0x6D2B79F5) | 0;
    let t = Math.imul(S.rngS ^ (S.rngS >>> 15), 1 | S.rngS);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/* ---- random level generator (dijamin bisa diselesaikan) ----
   Tinggi lompat maks = JUMPV^2 / (2*GRAV) ~= 104px.
   Semua pijakan dibuat 52..87px (selalu terjangkau dari tanah),
   satu arah (bisa ditembus dari bawah), dan jalur tanah selalu
   terbuka -> duel selalu bisa diselesaikan apa pun seed-nya.   */
function genArena(seed) {
    const r = mulberry(seed);
    const worldW = 1500 + Math.floor(r() * 700); // arena lebih luas dari layar
    const plats = [];
    const want = 3 + Math.floor(r() * 3);
    let guard = 0;
    while (plats.length < want && guard++ < 90) {
        const w = 90 + Math.floor(r() * 70);
        const x = 140 + Math.floor(r() * (worldW - 280 - w));
        const h = 52 + Math.floor(r() * 36); // <= 87 < 104 (tinggi lompat)
        const y = GROUND - h;
        if (x < 340 || x + w > worldW - 340) continue; // zona spawn bersih
        if (plats.some(p => x < p.x + p.w + 34 && x + w > p.x - 34 && Math.abs(p.y - y) < 46)) continue;
        plats.push({ x, y, w });
    }
    return { worldW, plats };
}

/* ---- 100 predefined campaign levels (handcrafted) + endless generator 101+ ---- */
const LEVELS = [
  {id:1,name:"L1 Rookie Brawler",arena:{worldW:1480,plats:[{x:500,y:282,w:130},{x:837,y:275,w:117},{x:986,y:289,w:134}]},enemy:{hero:"blaze",name:"Rookie Brawler",diff:0,hp:82,spd:0.83,mul:0.77},rules:{wins:1,time:70},seed:2654435761},
  {id:2,name:"L2 Street Puncher",arena:{worldW:1520,plats:[{x:513,y:263,w:101},{x:769,y:296,w:148},{x:1025,y:270,w:125}]},enemy:{hero:"frost",name:"Street Puncher",diff:0,hp:84,spd:0.84,mul:0.79},rules:{wins:1,time:70},seed:1013904226},
  {id:3,name:"L3 Alley Guard",arena:{worldW:1870,plats:[{x:446,y:294,w:122},{x:682,y:268,w:119},{x:918,y:301,w:156},{x:1174,y:271,w:102},{x:1381,y:292,w:129}]},enemy:{hero:"volt",name:"Alley Guard",diff:0,hp:86,spd:0.85,mul:0.81},rules:{wins:1,time:70},seed:3668339987},
  {id:4,name:"L4 Rooftop Scout",arena:{worldW:1540,plats:[{x:439,y:288,w:143},{x:715,y:269,w:110},{x:991,y:283,w:147}]},enemy:{hero:"blaze",name:"Rooftop Scout",diff:0,hp:88,spd:0.86,mul:0.83},rules:{wins:1,time:70},seed:2027808452},
  {id:5,name:"L5 Dock Scrapper",arena:{worldW:1750,plats:[{x:451,y:281,w:124},{x:667,y:304,w:151},{x:923,y:268,w:118},{x:1200,y:286,w:134}]},enemy:{hero:"frost",name:"Dock Scrapper",diff:0,hp:90,spd:0.87,mul:0.85},rules:{wins:1,time:70},seed:387276917},
  {id:6,name:"L6 Rusty Fist",arena:{worldW:1800,plats:[{x:464,y:298,w:135},{x:740,y:270,w:122},{x:996,y:295,w:149},{x:1272,y:265,w:105}]},enemy:{hero:"volt",name:"Rusty Fist",diff:0,hp:92,spd:0.88,mul:0.87},rules:{wins:2,time:70},seed:3041712678},
  {id:7,name:"L7 Pipe Swinger",arena:{worldW:1560,plats:[{x:517,y:266,w:116},{x:753,y:295,w:153},{x:1029,y:273,w:140}]},enemy:{hero:"blaze",name:"Pipe Swinger",diff:0,hp:94,spd:0.89,mul:0.89},rules:{wins:2,time:70},seed:1401181143},
  {id:8,name:"L8 Neon Thug",arena:{worldW:1680,plats:[{x:449,y:273,w:117},{x:685,y:300,w:154},{x:981,y:268,w:100},{x:1193,y:284,w:127}]},enemy:{hero:"frost",name:"Neon Thug",diff:0,hp:96,spd:0.9,mul:0.91},rules:{wins:2,time:70},seed:4055616904},
  {id:9,name:"L9 Garage Bruiser",arena:{worldW:2020,plats:[{x:422,y:292,w:138},{x:678,y:266,w:125},{x:934,y:301,w:141},{x:1190,y:273,w:118},{x:1446,y:296,w:145}]},enemy:{hero:"volt",name:"Garage Bruiser",diff:0,hp:98,spd:0.91,mul:0.93},rules:{wins:2,time:70},seed:2415085369},
  {id:10,name:"L10 Bridge Watcher",arena:{worldW:1630,plats:[{x:455,y:292,w:139},{x:711,y:273,w:126},{x:967,y:293,w:132},{x:1161,y:282,w:109}]},enemy:{hero:"blaze",name:"Bridge Watcher",diff:0,hp:100,spd:0.92,mul:0.95},rules:{wins:2,time:70},seed:774553834},
  {id:11,name:"L11 Frost Cadet",arena:{worldW:1900,plats:[{x:407,y:283,w:140},{x:643,y:266,w:117},{x:920,y:296,w:133},{x:1156,y:266,w:120},{x:1403,y:291,w:137}]},enemy:{hero:"volt",name:"Frost Cadet",diff:0,hp:97,spd:0.908,mul:0.915},rules:{wins:2,time:65},seed:3428989595},
  {id:12,name:"L12 Ember Grunt",arena:{worldW:1520,plats:[{x:560,y:298,w:161},{x:856,y:274,w:128}]},enemy:{hero:"blaze",name:"Ember Grunt",diff:0,hp:99,spd:0.916,mul:0.93},rules:{wins:2,time:65},seed:1788458060},
  {id:13,name:"L13 Volt Rookie",arena:{worldW:1780,plats:[{x:433,y:274,w:132},{x:669,y:299,w:149},{x:925,y:263,w:105},{x:1161,y:288,w:142}]},enemy:{hero:"frost",name:"Volt Rookie",diff:0,hp:101,spd:0.924,mul:0.945},rules:{wins:2,time:65},seed:147926525},
  {id:14,name:"L14 Sandbagger",arena:{worldW:1640,plats:[{x:465,y:267,w:123},{x:721,y:298,w:160},{x:1038,y:276,w:116}]},enemy:{hero:"volt",name:"Sandbagger",diff:0,hp:103,spd:0.932,mul:0.96},rules:{wins:2,time:65},seed:2802362286},
  {id:15,name:"L15 Quarry Knuckle",arena:{worldW:1720,plats:[{x:448,y:290,w:144},{x:714,y:262,w:100},{x:970,y:293,w:127},{x:1206,y:277,w:124}]},enemy:{hero:"blaze",name:"Quarry Knuckle",diff:0,hp:105,spd:0.94,mul:0.975},rules:{wins:2,time:65},seed:1161830751},
  {id:16,name:"L16 Canal Striker",arena:{worldW:1830,plats:[{x:451,y:288,w:135},{x:687,y:271,w:111},{x:923,y:295,w:148},{x:1179,y:274,w:115},{x:1349,y:286,w:121}]},enemy:{hero:"frost",name:"Canal Striker",diff:0,hp:107,spd:0.948,mul:0.99},rules:{wins:2,time:65},seed:3816266512},
  {id:17,name:"L17 Market Brawler",arena:{worldW:1560,plats:[{x:403,y:291,w:156},{x:720,y:272,w:102},{x:996,y:286,w:139}]},enemy:{hero:"volt",name:"Market Brawler",diff:0,hp:109,spd:0.956,mul:1.005},rules:{wins:2,time:65},seed:2175734977},
  {id:18,name:"L18 Railyard Thug",arena:{worldW:1770,plats:[{x:456,y:284,w:137},{x:672,y:298,w:143},{x:928,y:271,w:110},{x:1164,y:289,w:147}]},enemy:{hero:"blaze",name:"Railyard Thug",diff:0,hp:111,spd:0.964,mul:1.02},rules:{wins:2,time:65},seed:535203442},
  {id:19,name:"L19 Smokestack Bruiser",arena:{worldW:1480,plats:[{x:549,y:274,w:138},{x:865,y:293,w:144}]},enemy:{hero:"frost",name:"Smokestack Bruiser",diff:1,hp:113,spd:0.972,mul:1.035},rules:{wins:2,time:65},seed:3189639203},
  {id:20,name:"L20 Warehouse Enforcer",arena:{worldW:1620,plats:[{x:461,y:279,w:139},{x:778,y:304,w:155},{x:1074,y:272,w:122}]},enemy:{hero:"volt",name:"Warehouse Enforcer",diff:1,hp:115,spd:0.98,mul:1.05},rules:{wins:2,time:65},seed:1549107668},
  {id:21,name:"L21 Crimson Fang",arena:{worldW:1700,plats:[{x:454,y:276,w:130},{x:690,y:294,w:146},{x:986,y:271,w:113},{x:1200,y:287,w:140}]},enemy:{hero:"frost",name:"Crimson Fang",diff:1,hp:117,spd:0.988,mul:1.065},rules:{wins:2,time:65},seed:4203543429},
  {id:22,name:"L22 Blue Hook",arena:{worldW:1980,plats:[{x:427,y:286,w:130},{x:683,y:269,w:117},{x:939,y:295,w:154},{x:1195,y:276,w:110},{x:1451,y:290,w:137}]},enemy:{hero:"volt",name:"Blue Hook",diff:1,hp:119,spd:0.996,mul:1.08},rules:{wins:2,time:65},seed:2563011894},
  {id:23,name:"L23 Yellow Spark",arena:{worldW:1650,plats:[{x:460,y:295,w:131},{x:716,y:276,w:118},{x:972,y:296,w:145},{x:1188,y:276,w:101}]},enemy:{hero:"blaze",name:"Yellow Spark",diff:1,hp:121,spd:1.004,mul:1.095},rules:{wins:2,time:65},seed:922480359},
  {id:24,name:"L24 Iron Chin",arena:{worldW:1740,plats:[{x:492,y:288,w:132},{x:748,y:264,w:119},{x:1004,y:297,w:146},{x:1260,y:277,w:112}]},enemy:{hero:"frost",name:"Iron Chin",diff:1,hp:123,spd:1.012,mul:1.11},rules:{wins:2,time:65},seed:3576916120},
  {id:25,name:"L25 Quick Jab",arena:{worldW:1480,plats:[{x:525,y:282,w:133},{x:821,y:275,w:120},{x:983,y:289,w:137}]},enemy:{hero:"volt",name:"Quick Jab",diff:1,hp:125,spd:1.02,mul:1.125},rules:{wins:2,time:65},seed:1936384585},
  {id:26,name:"L26 Stone Guard",arena:{worldW:1800,plats:[{x:438,y:277,w:124},{x:674,y:302,w:141},{x:930,y:266,w:118},{x:1166,y:282,w:134}]},enemy:{hero:"blaze",name:"Stone Guard",diff:1,hp:116,spd:0.986,mul:1.01},rules:{wins:2,time:60},seed:295853050},
  {id:27,name:"L27 Night Prowler",arena:{worldW:1660,plats:[{x:470,y:270,w:115},{x:726,y:292,w:152},{x:1002,y:279,w:129},{x:1175,y:297,w:125}]},enemy:{hero:"frost",name:"Night Prowler",diff:1,hp:117,spd:0.992,mul:1.02},rules:{wins:2,time:60},seed:2950288811},
  {id:28,name:"L28 Ridge Fighter",arena:{worldW:1680,plats:[{x:453,y:284,w:136},{x:719,y:265,w:113},{x:975,y:287,w:140},{x:1204,y:280,w:116}]},enemy:{hero:"volt",name:"Ridge Fighter",diff:1,hp:118,spd:0.998,mul:1.03},rules:{wins:2,time:60},seed:1309757276},
  {id:29,name:"L29 Storm Fist",arena:{worldW:1540,plats:[{x:496,y:299,w:147},{x:832,y:276,w:134},{x:1070,y:294,w:110}]},enemy:{hero:"blaze",name:"Storm Fist",diff:1,hp:119,spd:1.004,mul:1.04},rules:{wins:2,time:60},seed:3964193037},
  {id:30,name:"L30 Copper Knuckle",arena:{worldW:1800,plats:[{x:448,y:298,w:138},{x:724,y:270,w:125},{x:980,y:295,w:131},{x:1297,y:265,w:108}]},enemy:{hero:"frost",name:"Copper Knuckle",diff:1,hp:120,spd:1.01,mul:1.05},rules:{wins:2,time:60},seed:2323661502},
  {id:31,name:"L31 Ash Striker",arena:{worldW:1730,plats:[{x:461,y:278,w:129},{x:677,y:301,w:156},{x:933,y:265,w:102},{x:1169,y:292,w:139}]},enemy:{hero:"blaze",name:"Ash Striker",diff:1,hp:121,spd:1.016,mul:1.06},rules:{wins:2,time:60},seed:683129967},
  {id:32,name:"L32 Glacier Grunt",arena:{worldW:1500,plats:[{x:554,y:277,w:130},{x:870,y:296,w:157}]},enemy:{hero:"frost",name:"Glacier Grunt",diff:1,hp:122,spd:1.022,mul:1.07},rules:{wins:2,time:60},seed:3337565728},
  {id:33,name:"L33 Thunder Cadet",arena:{worldW:1640,plats:[{x:466,y:282,w:131},{x:742,y:298,w:168},{x:1079,y:275,w:114}]},enemy:{hero:"volt",name:"Thunder Cadet",diff:1,hp:123,spd:1.028,mul:1.08},rules:{wins:2,time:60},seed:1697034193},
  {id:34,name:"L34 Steel Toe",arena:{worldW:1580,plats:[{x:499,y:288,w:162},{x:835,y:269,w:129},{x:1091,y:285,w:125}]},enemy:{hero:"blaze",name:"Steel Toe",diff:1,hp:124,spd:1.034,mul:1.09},rules:{wins:2,time:60},seed:56502658},
  {id:35,name:"L35 Broken Bottle",arena:{worldW:1900,plats:[{x:432,y:283,w:143},{x:668,y:266,w:120},{x:904,y:296,w:136},{x:1140,y:266,w:123},{x:1396,y:291,w:140}]},enemy:{hero:"frost",name:"Broken Bottle",diff:1,hp:125,spd:1.04,mul:1.1},rules:{wins:2,time:60},seed:2710938419},
  {id:36,name:"L36 Chain Link",arena:{worldW:1670,plats:[{x:424,y:298,w:144},{x:680,y:270,w:110},{x:977,y:299,w:137},{x:1193,y:279,w:114}]},enemy:{hero:"volt",name:"Chain Link",diff:1,hp:126,spd:1.046,mul:1.11},rules:{wins:2,time:60},seed:1070406884},
  {id:37,name:"L37 Concrete Jaw",arena:{worldW:1700,plats:[{x:497,y:282,w:145},{x:753,y:267,w:111},{x:1009,y:291,w:138},{x:1215,y:280,w:125}]},enemy:{hero:"blaze",name:"Concrete Jaw",diff:1,hp:127,spd:1.052,mul:1.12},rules:{wins:2,time:60},seed:3724842645},
  {id:38,name:"L38 Diesel Punk",arena:{worldW:1500,plats:[{x:530,y:285,w:146},{x:826,y:278,w:112},{x:1011,y:292,w:129}]},enemy:{hero:"frost",name:"Diesel Punk",diff:1,hp:128,spd:1.058,mul:1.13},rules:{wins:2,time:60},seed:2084311110},
  {id:39,name:"L39 Razor Edge",arena:{worldW:1540,plats:[{x:502,y:266,w:117},{x:799,y:290,w:143},{x:1055,y:273,w:120}]},enemy:{hero:"volt",name:"Razor Edge",diff:1,hp:129,spd:1.064,mul:1.14},rules:{wins:2,time:60},seed:443779575},
  {id:40,name:"L40 Scrap King",arena:{worldW:1830,plats:[{x:435,y:288,w:138},{x:671,y:271,w:114},{x:907,y:295,w:151},{x:1163,y:274,w:118},{x:1346,y:286,w:124}]},enemy:{hero:"blaze",name:"Scrap King",diff:1,hp:130,spd:1.07,mul:1.15},rules:{wins:2,time:60},seed:3098215336},
  {id:41,name:"L41 Arena Rat",arena:{worldW:1700,plats:[{x:458,y:287,w:149},{x:724,y:268,w:105},{x:980,y:290,w:132},{x:1211,y:274,w:129}]},enemy:{hero:"volt",name:"Arena Rat",diff:1,hp:131,spd:1.076,mul:1.16},rules:{wins:2,time:60},seed:1457683801},
  {id:42,name:"L42 Pit Wolf",arena:{worldW:1560,plats:[{x:460,y:302,w:160},{x:837,y:270,w:126},{x:1077,y:297,w:123}]},enemy:{hero:"blaze",name:"Pit Wolf",diff:1,hp:132,spd:1.082,mul:1.17},rules:{wins:2,time:60},seed:4112119562},
  {id:43,name:"L43 Cage Viper",arena:{worldW:1760,plats:[{x:453,y:292,w:130},{x:729,y:273,w:117},{x:985,y:289,w:144},{x:1261,y:268,w:100}]},enemy:{hero:"frost",name:"Cage Viper",diff:1,hp:133,spd:1.088,mul:1.18},rules:{wins:2,time:60},seed:2471588027},
  {id:44,name:"L44 Ring Hawk",arena:{worldW:1580,plats:[{x:506,y:269,w:111},{x:742,y:298,w:148},{x:1018,y:276,w:135}]},enemy:{hero:"volt",name:"Ring Hawk",diff:1,hp:134,spd:1.094,mul:1.19},rules:{wins:2,time:60},seed:831056492},
  {id:45,name:"L45 Dockside Demon",arena:{worldW:1700,plats:[{x:479,y:276,w:112},{x:715,y:294,w:149},{x:1011,y:271,w:116},{x:1218,y:287,w:122}]},enemy:{hero:"blaze",name:"Dockside Demon",diff:1,hp:135,spd:1.1,mul:1.2},rules:{wins:2,time:60},seed:3485492253},
  {id:46,name:"L46 Metro Mauler",arena:{worldW:1600,plats:[{x:471,y:276,w:123},{x:747,y:301,w:160},{x:1043,y:269,w:127}]},enemy:{hero:"frost",name:"Metro Mauler",diff:1,hp:136,spd:1.106,mul:1.21},rules:{wins:2,time:60},seed:1844960718},
  {id:47,name:"L47 Tunnel Brute",arena:{worldW:1600,plats:[{x:504,y:291,w:154},{x:840,y:272,w:121},{x:1096,y:288,w:138}]},enemy:{hero:"volt",name:"Tunnel Brute",diff:1,hp:137,spd:1.112,mul:1.22},rules:{wins:2,time:60},seed:204429183},
  {id:48,name:"L48 Signal Breaker",arena:{worldW:1920,plats:[{x:437,y:286,w:135},{x:673,y:260,w:112},{x:909,y:299,w:149},{x:1145,y:269,w:115},{x:1401,y:294,w:132}]},enemy:{hero:"blaze",name:"Signal Breaker",diff:1,hp:138,spd:1.118,mul:1.23},rules:{wins:2,time:60},seed:2858864944},
  {id:49,name:"L49 Fuse Boxer",arena:{worldW:1480,plats:[{x:549,y:292,w:156},{x:845,y:277,w:123}]},enemy:{hero:"frost",name:"Fuse Boxer",diff:1,hp:139,spd:1.124,mul:1.24},rules:{wins:2,time:60},seed:1218333409},
  {id:50,name:"L50 Live Wire",arena:{worldW:1800,plats:[{x:422,y:277,w:127},{x:658,y:302,w:144},{x:914,y:266,w:100},{x:1150,y:282,w:137}]},enemy:{hero:"volt",name:"Live Wire",diff:1,hp:140,spd:1.13,mul:1.25},rules:{wins:2,time:60},seed:3872769170},
  {id:51,name:"L51 Blizzard Fist",arena:{worldW:1520,plats:[{x:535,y:288,w:138},{x:831,y:272,w:125},{x:1039,y:295,w:121}]},enemy:{hero:"frost",name:"Blizzard Fist",diff:1,hp:141,spd:1.065,mul:1.11},rules:{wins:2,time:55},seed:2232237635},
  {id:52,name:"L52 Magma Knuckle",arena:{worldW:1500,plats:[{x:507,y:260,w:109},{x:763,y:293,w:156},{x:1028,y:267,w:112}]},enemy:{hero:"volt",name:"Magma Knuckle",diff:1,hp:142,spd:1.07,mul:1.12},rules:{wins:2,time:55},seed:591706100},
  {id:53,name:"L53 Static Bruiser",arena:{worldW:1850,plats:[{x:440,y:291,w:130},{x:676,y:274,w:127},{x:912,y:298,w:143},{x:1168,y:268,w:110},{x:1353,y:289,w:137}]},enemy:{hero:"blaze",name:"Static Bruiser",diff:1,hp:143,spd:1.075,mul:1.13},rules:{wins:2,time:55},seed:3246141861},
  {id:54,name:"L54 Granite Guard",arena:{worldW:1580,plats:[{x:433,y:294,w:151},{x:709,y:266,w:118},{x:985,y:289,w:134}]},enemy:{hero:"frost",name:"Granite Guard",diff:1,hp:144,spd:1.08,mul:1.14},rules:{wins:2,time:55},seed:1605610326},
  {id:55,name:"L55 Sable Striker",arena:{worldW:1730,plats:[{x:445,y:278,w:132},{x:661,y:301,w:159},{x:958,y:265,w:105},{x:1194,y:292,w:142}]},enemy:{hero:"volt",name:"Sable Striker",diff:1,hp:145,spd:1.085,mul:1.15},rules:{wins:2,time:55},seed:4260046087},
  {id:56,name:"L56 Hollow Punch",arena:{worldW:1780,plats:[{x:458,y:295,w:143},{x:734,y:276,w:130},{x:990,y:292,w:136},{x:1266,y:262,w:113}]},enemy:{hero:"blaze",name:"Hollow Punch",diff:1,hp:146,spd:1.09,mul:1.16},rules:{wins:2,time:55},seed:2619514552},
  {id:57,name:"L57 Iron Vow",arena:{worldW:1600,plats:[{x:511,y:272,w:124},{x:747,y:292,w:140},{x:1023,y:279,w:127}]},enemy:{hero:"frost",name:"Iron Vow",diff:1,hp:147,spd:1.095,mul:1.17},rules:{wins:2,time:55},seed:978983017},
  {id:58,name:"L58 Wild Circuit",arena:{worldW:1660,plats:[{x:443,y:270,w:125},{x:720,y:297,w:141},{x:1016,y:265,w:108},{x:1165,y:290,w:135}]},enemy:{hero:"volt",name:"Wild Circuit",diff:1,hp:148,spd:1.1,mul:1.18},rules:{wins:2,time:55},seed:3633418778},
  {id:59,name:"L59 Frostbite",arena:{worldW:2000,plats:[{x:416,y:289,w:146},{x:672,y:272,w:112},{x:928,y:298,w:149},{x:1184,y:270,w:126},{x:1440,y:293,w:132}]},enemy:{hero:"blaze",name:"Frostbite",diff:1,hp:149,spd:1.105,mul:1.19},rules:{wins:2,time:55},seed:1992887243},
  {id:60,name:"L60 Backdraft",arena:{worldW:1670,plats:[{x:449,y:298,w:147},{x:705,y:270,w:113},{x:961,y:299,w:140},{x:1177,y:279,w:117}]},enemy:{hero:"frost",name:"Backdraft",diff:1,hp:150,spd:1.11,mul:1.2},rules:{wins:2,time:55},seed:352355708},
  {id:61,name:"L61 Overcharge",arena:{worldW:1880,plats:[{x:401,y:280,w:148},{x:678,y:263,w:104},{x:914,y:293,w:141},{x:1150,y:272,w:128},{x:1396,y:288,w:124}]},enemy:{hero:"blaze",name:"Overcharge",diff:2,hp:151,spd:1.115,mul:1.21},rules:{wins:2,time:55},seed:3006791469},
  {id:62,name:"L62 Black Ice",arena:{worldW:1500,plats:[{x:554,y:295,w:169},{x:850,y:280,w:115}]},enemy:{hero:"frost",name:"Black Ice",diff:2,hp:152,spd:1.12,mul:1.22},rules:{wins:2,time:55},seed:1366259934},
  {id:63,name:"L63 Redline",arena:{worldW:1820,plats:[{x:427,y:280,w:140},{x:663,y:296,w:136},{x:919,y:269,w:113},{x:1155,y:285,w:150},{x:1344,y:278,w:116}]},enemy:{hero:"volt",name:"Redline",diff:2,hp:153,spd:1.125,mul:1.23},rules:{wins:2,time:55},seed:4020695695},
  {id:64,name:"L64 High Voltage",arena:{worldW:1620,plats:[{x:500,y:264,w:110},{x:756,y:295,w:147},{x:1032,y:273,w:124}]},enemy:{hero:"blaze",name:"High Voltage",diff:2,hp:154,spd:1.13,mul:1.24},rules:{wins:2,time:55},seed:2380164160},
  {id:65,name:"L65 Cold Snap",arena:{worldW:1700,plats:[{x:442,y:287,w:131},{x:708,y:268,w:108},{x:964,y:290,w:135},{x:1200,y:274,w:111}]},enemy:{hero:"frost",name:"Cold Snap",diff:2,hp:155,spd:1.135,mul:1.25},rules:{wins:2,time:55},seed:739632625},
  {id:66,name:"L66 Flashpoint",arena:{worldW:1870,plats:[{x:445,y:294,w:122},{x:681,y:268,w:119},{x:917,y:301,w:156},{x:1173,y:271,w:102},{x:1381,y:292,w:129}]},enemy:{hero:"volt",name:"Flashpoint",diff:2,hp:156,spd:1.14,mul:1.26},rules:{wins:2,time:55},seed:3394068386},
  {id:67,name:"L67 Avalanche",arena:{worldW:1540,plats:[{x:438,y:288,w:143},{x:714,y:269,w:110},{x:990,y:283,w:147}]},enemy:{hero:"blaze",name:"Avalanche",diff:2,hp:157,spd:1.145,mul:1.27},rules:{wins:2,time:55},seed:1753536851},
  {id:68,name:"L68 Shockwave",arena:{worldW:1750,plats:[{x:450,y:281,w:124},{x:666,y:304,w:151},{x:922,y:268,w:118},{x:1199,y:286,w:134}]},enemy:{hero:"frost",name:"Shockwave",diff:2,hp:158,spd:1.15,mul:1.28},rules:{wins:2,time:55},seed:113005316},
  {id:69,name:"L69 Inferno",arena:{worldW:1520,plats:[{x:543,y:280,w:125},{x:859,y:290,w:152}]},enemy:{hero:"volt",name:"Inferno",diff:2,hp:159,spd:1.155,mul:1.29},rules:{wins:2,time:55},seed:2767441077},
  {id:70,name:"L70 Permafrost",arena:{worldW:1600,plats:[{x:496,y:276,w:126},{x:772,y:301,w:163},{x:1068,y:269,w:130}]},enemy:{hero:"blaze",name:"Permafrost",diff:2,hp:160,spd:1.16,mul:1.3},rules:{wins:2,time:55},seed:1126909542},
  {id:71,name:"L71 Surge",arena:{worldW:1680,plats:[{x:448,y:273,w:117},{x:684,y:300,w:154},{x:980,y:268,w:100},{x:1193,y:284,w:127}]},enemy:{hero:"volt",name:"Surge",diff:2,hp:161,spd:1.165,mul:1.31},rules:{wins:2,time:55},seed:3781345303},
  {id:72,name:"L72 Emberlord",arena:{worldW:2020,plats:[{x:421,y:292,w:138},{x:677,y:266,w:125},{x:933,y:301,w:141},{x:1189,y:273,w:118},{x:1445,y:296,w:145}]},enemy:{hero:"blaze",name:"Emberlord",diff:2,hp:162,spd:1.17,mul:1.32},rules:{wins:2,time:55},seed:2140813768},
  {id:73,name:"L73 Ice Warden",arena:{worldW:1630,plats:[{x:454,y:292,w:139},{x:710,y:273,w:126},{x:966,y:293,w:132},{x:1161,y:282,w:109}]},enemy:{hero:"frost",name:"Ice Warden",diff:2,hp:163,spd:1.175,mul:1.33},rules:{wins:2,time:55},seed:500282233},
  {id:74,name:"L74 Volt Baron",arena:{worldW:1720,plats:[{x:486,y:285,w:140},{x:742,y:270,w:127},{x:1039,y:294,w:133},{x:1240,y:274,w:120}]},enemy:{hero:"volt",name:"Volt Baron",diff:2,hp:164,spd:1.18,mul:1.34},rules:{wins:2,time:55},seed:3154717994},
  {id:75,name:"L75 War Chief",arena:{worldW:1520,plats:[{x:519,y:288,w:141},{x:815,y:272,w:128},{x:1036,y:295,w:124}]},enemy:{hero:"blaze",name:"War Chief",diff:2,hp:165,spd:1.185,mul:1.35},rules:{wins:2,time:55},seed:1514186459},
  {id:76,name:"L76 Bone Crusher",arena:{worldW:1780,plats:[{x:432,y:274,w:132},{x:668,y:299,w:149},{x:924,y:263,w:105},{x:1160,y:288,w:142}]},enemy:{hero:"frost",name:"Bone Crusher",diff:2,hp:166,spd:1.144,mul:1.262},rules:{wins:2,time:50},seed:4168622220},
  {id:77,name:"L77 Skull Breaker",arena:{worldW:1640,plats:[{x:464,y:267,w:123},{x:720,y:298,w:160},{x:1037,y:276,w:116}]},enemy:{hero:"volt",name:"Skull Breaker",diff:2,hp:167,spd:1.148,mul:1.274},rules:{wins:2,time:50},seed:2528090685},
  {id:78,name:"L78 Grim Fist",arena:{worldW:1720,plats:[{x:447,y:290,w:144},{x:713,y:262,w:100},{x:969,y:293,w:127},{x:1205,y:277,w:124}]},enemy:{hero:"blaze",name:"Grim Fist",diff:2,hp:168,spd:1.152,mul:1.286},rules:{wins:2,time:50},seed:887559150},
  {id:79,name:"L79 Doom Striker",arena:{worldW:1520,plats:[{x:490,y:296,w:155},{x:826,y:273,w:121},{x:1042,y:291,w:118}]},enemy:{hero:"frost",name:"Doom Striker",diff:2,hp:169,spd:1.156,mul:1.298},rules:{wins:2,time:50},seed:3541994911},
  {id:80,name:"L80 Nightmare",arena:{worldW:1780,plats:[{x:442,y:295,w:146},{x:759,y:276,w:112},{x:1015,y:292,w:139},{x:1291,y:262,w:116}]},enemy:{hero:"volt",name:"Nightmare",diff:2,hp:170,spd:1.16,mul:1.31},rules:{wins:2,time:50},seed:1901463376},
  {id:81,name:"L81 Riot Captain",arena:{worldW:1770,plats:[{x:455,y:284,w:137},{x:671,y:298,w:143},{x:927,y:271,w:110},{x:1163,y:289,w:147}]},enemy:{hero:"frost",name:"Riot Captain",diff:2,hp:171,spd:1.164,mul:1.322},rules:{wins:2,time:50},seed:260931841},
  {id:82,name:"L82 Warden Prime",arena:{worldW:1480,plats:[{x:548,y:274,w:138},{x:864,y:293,w:144}]},enemy:{hero:"volt",name:"Warden Prime",diff:2,hp:172,spd:1.168,mul:1.334},rules:{wins:2,time:50},seed:2915367602},
  {id:83,name:"L83 Blade Storm",arena:{worldW:1620,plats:[{x:460,y:279,w:139},{x:777,y:304,w:155},{x:1073,y:272,w:122}]},enemy:{hero:"blaze",name:"Blade Storm",diff:2,hp:173,spd:1.172,mul:1.346},rules:{wins:2,time:50},seed:1274836067},
  {id:84,name:"L84 Thunder Lord",arena:{worldW:1620,plats:[{x:493,y:294,w:170},{x:829,y:266,w:116},{x:1085,y:291,w:133}]},enemy:{hero:"frost",name:"Thunder Lord",diff:2,hp:174,spd:1.176,mul:1.358},rules:{wins:2,time:50},seed:3929271828},
  {id:85,name:"L85 Frost Tyrant",arena:{worldW:1880,plats:[{x:426,y:280,w:130},{x:662,y:263,w:107},{x:898,y:293,w:144},{x:1134,y:272,w:110},{x:1390,y:288,w:127}]},enemy:{hero:"volt",name:"Frost Tyrant",diff:2,hp:175,spd:1.18,mul:1.37},rules:{wins:2,time:50},seed:2288740293},
  {id:86,name:"L86 Blaze Tyrant",arena:{worldW:1650,plats:[{x:459,y:295,w:131},{x:715,y:276,w:118},{x:971,y:296,w:145},{x:1187,y:276,w:101}]},enemy:{hero:"blaze",name:"Blaze Tyrant",diff:2,hp:176,spd:1.184,mul:1.382},rules:{wins:2,time:50},seed:648208758},
  {id:87,name:"L87 Iron Warlord",arena:{worldW:1740,plats:[{x:491,y:288,w:132},{x:747,y:264,w:119},{x:1003,y:297,w:146},{x:1268,y:277,w:112}]},enemy:{hero:"frost",name:"Iron Warlord",diff:2,hp:177,spd:1.188,mul:1.394},rules:{wins:2,time:50},seed:3302644519},
  {id:88,name:"L88 Arena Champion",arena:{worldW:1480,plats:[{x:524,y:282,w:133},{x:820,y:275,w:120},{x:983,y:289,w:137}]},enemy:{hero:"volt",name:"Arena Champion",diff:2,hp:178,spd:1.192,mul:1.406},rules:{wins:2,time:50},seed:1662112984},
  {id:89,name:"L89 Shadow Duelist",arena:{worldW:1520,plats:[{x:537,y:263,w:104},{x:793,y:296,w:151},{x:1032,y:270,w:128}]},enemy:{hero:"blaze",name:"Shadow Duelist",diff:2,hp:179,spd:1.196,mul:1.418},rules:{wins:2,time:50},seed:21581449},
  {id:90,name:"L90 Crimson Emperor",arena:{worldW:1870,plats:[{x:429,y:294,w:125},{x:665,y:268,w:122},{x:901,y:301,w:159},{x:1198,y:271,w:105},{x:1378,y:292,w:132}]},enemy:{hero:"frost",name:"Crimson Emperor",diff:2,hp:180,spd:1.2,mul:1.43},rules:{wins:2,time:50},seed:2676017210},
  {id:91,name:"L91 Void Striker",arena:{worldW:1680,plats:[{x:452,y:284,w:136},{x:718,y:265,w:113},{x:974,y:287,w:140},{x:1204,y:280,w:116}]},enemy:{hero:"blaze",name:"Void Striker",diff:2,hp:181,spd:1.204,mul:1.442},rules:{wins:2,time:50},seed:1035485675},
  {id:92,name:"L92 Storm Emperor",arena:{worldW:1540,plats:[{x:495,y:299,w:147},{x:831,y:276,w:134},{x:1070,y:294,w:110}]},enemy:{hero:"frost",name:"Storm Emperor",diff:2,hp:182,spd:1.208,mul:1.454},rules:{wins:2,time:50},seed:3689921436},
  {id:93,name:"L93 Glacier King",arena:{worldW:1800,plats:[{x:447,y:298,w:138},{x:723,y:270,w:125},{x:1020,y:295,w:131},{x:1296,y:265,w:108}]},enemy:{hero:"volt",name:"Glacier King",diff:2,hp:183,spd:1.212,mul:1.466},rules:{wins:2,time:50},seed:2049389901},
  {id:94,name:"L94 Infernal King",arena:{worldW:1560,plats:[{x:500,y:266,w:119},{x:736,y:295,w:156},{x:1012,y:273,w:122}]},enemy:{hero:"blaze",name:"Infernal King",diff:2,hp:184,spd:1.216,mul:1.478},rules:{wins:2,time:50},seed:408858366},
  {id:95,name:"L95 Titan",arena:{worldW:1680,plats:[{x:473,y:273,w:120},{x:709,y:300,w:157},{x:1005,y:268,w:103},{x:1190,y:284,w:130}]},enemy:{hero:"frost",name:"Titan",diff:2,hp:185,spd:1.22,mul:1.49},rules:{wins:2,time:50},seed:3063294127},
  {id:96,name:"L96 Apex Predator",arena:{worldW:1640,plats:[{x:465,y:282,w:131},{x:741,y:298,w:168},{x:1078,y:275,w:114}]},enemy:{hero:"volt",name:"Apex Predator",diff:2,hp:186,spd:1.224,mul:1.502},rules:{wins:2,time:50},seed:1422762592},
  {id:97,name:"L97 War Machine",arena:{worldW:1580,plats:[{x:498,y:288,w:162},{x:834,y:269,w:129},{x:1090,y:285,w:125}]},enemy:{hero:"blaze",name:"War Machine",diff:2,hp:187,spd:1.228,mul:1.514},rules:{wins:2,time:50},seed:4077198353},
  {id:98,name:"L98 Death Punch",arena:{worldW:1900,plats:[{x:431,y:283,w:143},{x:667,y:266,w:120},{x:903,y:296,w:136},{x:1139,y:266,w:123},{x:1395,y:291,w:140}]},enemy:{hero:"frost",name:"Death Punch",diff:2,hp:188,spd:1.232,mul:1.526},rules:{wins:2,time:50},seed:2436666818},
  {id:99,name:"L99 Final Guard",arena:{worldW:1520,plats:[{x:543,y:298,w:164},{x:880,y:274,w:110}]},enemy:{hero:"volt",name:"Final Guard",diff:2,hp:189,spd:1.236,mul:1.538},rules:{wins:2,time:50},seed:796135283},
  {id:100,name:"L100 Grand Champion",arena:{worldW:1780,plats:[{x:416,y:274,w:135},{x:652,y:299,w:131},{x:908,y:263,w:108},{x:1144,y:288,w:145}]},enemy:{hero:"blaze",name:"Grand Champion",diff:2,hp:220,spd:1.28,mul:1.7},rules:{wins:2,time:55},seed:3450571044}
];
const LEVEL_TOTAL = LEVELS.length;

const CAMPAIGN_KEY = "stickmanFighterCampaign_v1";
const CAMPAIGN_VERSION = 1;
const LEGACY_PROGRESS_KEYS = ["stickmanFighterWins"];

function clearLegacyProgress() {
    for (const k of LEGACY_PROGRESS_KEYS) {
        try { localStorage.removeItem(k); } catch (e) { /* ignore */ }
    }
}
function loadCampaign() {
    try {
        const raw = JSON.parse(localStorage.getItem(CAMPAIGN_KEY) || "null");
        if (raw && raw.version === CAMPAIGN_VERSION) {
            const unlocked = Math.max(1, (raw.unlocked | 0) || 1);
            const last = Math.max(1, (raw.last | 0) || 1);
            const clears = (raw.clears && typeof raw.clears === "object") ? raw.clears : {};
            return { version: CAMPAIGN_VERSION, unlocked, last, clears };
        }
    } catch (e) { /* ignore */ }
    clearLegacyProgress();
    return { version: CAMPAIGN_VERSION, unlocked: 1, last: 1, clears: {} };
}
function saveCampaign(c) {
    try { localStorage.setItem(CAMPAIGN_KEY, JSON.stringify(c)); } catch (e) { /* ignore */ }
}
function campaignTotalClears(c) {
    let n = 0;
    const cl = c && c.clears ? c.clears : {};
    for (const k in cl) if (cl[k]) n++;
    return n;
}

function clampLevelNum(n) {
    n = n | 0;
    return n < 1 ? 1 : n;
}
function getLevelDef(n) {
    n = clampLevelNum(n);
    if (n <= LEVEL_TOTAL) return LEVELS[n - 1];
    return generateLevel(n);
}
function generateLevel(n) {
    // Deterministic endless generator for 101+ (seeded by level number).
    const i = n - 101; // 0-based endless index
    const seed = ((n * 2654435761) ^ 0xA5F1523D) >>> 0;
    const r = mulberry(seed);
    const pick = (arr) => arr[Math.floor(r() * arr.length)];
    const hero = ["blaze", "frost", "volt"][(n + Math.floor(n / 7)) % 3];
    const diff = i < 30 ? 2 : 2;
    const hp = Math.min(320, 200 + Math.floor(i * 2.2) + Math.floor(r() * 18));
    const spd = Math.min(1.45, 1.2 + i * 0.003 + r() * 0.04);
    const mul = Math.min(2.2, 1.55 + i * 0.008 + r() * 0.08);
    const time = Math.max(40, 55 - Math.floor(i / 20));
    const wins = 2;
    // Arena: curated template + deterministic jitter.
    const base = AREN[i % AREN.length];
    const worldW = base.worldW + Math.floor(r() * 120) - 40;
    const plats = [];
    for (let pi = 0; pi < base.plats.length; pi++) {
        const p = base.plats[pi];
        let pw = clamp(p.w + Math.floor(r() * 30) - 15, 90, 180);
        let px = clamp(p.x + Math.floor(r() * 70) - 35, 360, Math.max(360, worldW - 360 - pw));
        let py = clamp(p.y + Math.floor(r() * 26) - 13, 252, 304);
        if (px < 340 || px + pw > worldW - 340) continue;
        if (plats.some(q => !(px + pw + 30 < q.x || q.x + q.w + 30 < px) && Math.abs(py - q.y) < 40)) {
            py = clamp(py + 44, 252, 304);
            if (plats.some(q => !(px + pw + 30 < q.x || q.x + q.w + 30 < px) && Math.abs(py - q.y) < 40)) continue;
        }
        plats.push({ x: px | 0, y: py | 0, w: pw | 0 });
    }
    if (plats.length < 2) {
        const a = genArena(seed);
        return { id: n, name: "L" + n + " Endless " + (i + 1), arena: { worldW: a.worldW, plats: a.plats }, enemy: { hero, name: "Endless Rival " + (i + 1), diff, hp, spd: +spd.toFixed(3), mul: +mul.toFixed(3) }, rules: { wins, time }, seed, endless: true };
    }
    const namesA = ["Rogue", "Wraith", "Titan", "Viper", "Ronin", "Fang", "Golem", "Phantom", "Reaper", "Nomad"];
    const namesB = ["Blaze", "Frost", "Volt", "Storm", "Iron", "Shadow", "Crimson", "Azure", "Dust", "Neon"];
    const ename = pick(namesA) + " " + pick(namesB) + " " + (i + 1);
    return { id: n, name: "L" + n + " " + ename, arena: { worldW: worldW | 0, plats }, enemy: { hero, name: ename, diff, hp, spd: +spd.toFixed(3), mul: +mul.toFixed(3) }, rules: { wins, time }, seed, endless: true };
}
// Arena templates used by generator (same curated base set as levels).
const AREN = [
    {worldW:1500,plats:[{x:520,y:286,w:140},{x:820,y:274,w:120},{x:1080,y:292,w:130}]},
    {worldW:1560,plats:[{x:420,y:292,w:150},{x:700,y:268,w:110},{x:980,y:286,w:140}]},
    {worldW:1620,plats:[{x:480,y:280,w:130},{x:760,y:300,w:160},{x:1060,y:272,w:120}]},
    {worldW:1500,plats:[{x:560,y:296,w:160},{x:860,y:276,w:120}]},
    {worldW:1700,plats:[{x:450,y:288,w:140},{x:720,y:264,w:110},{x:980,y:290,w:130},{x:1220,y:278,w:120}]},
    {worldW:1580,plats:[{x:500,y:270,w:120},{x:740,y:294,w:150},{x:1020,y:276,w:130}]},
    {worldW:1650,plats:[{x:440,y:296,w:140},{x:700,y:272,w:120},{x:960,y:296,w:140},{x:1180,y:280,w:110}]},
    {worldW:1520,plats:[{x:520,y:264,w:110},{x:780,y:292,w:150},{x:1040,y:270,w:120}]},
    {worldW:1750,plats:[{x:460,y:282,w:130},{x:680,y:300,w:150},{x:940,y:268,w:110},{x:1180,y:290,w:140}]},
    {worldW:1600,plats:[{x:500,y:292,w:160},{x:840,y:268,w:120},{x:1100,y:288,w:130}]},
    {worldW:1800,plats:[{x:420,y:278,w:130},{x:660,y:298,w:140},{x:920,y:266,w:110},{x:1160,y:286,w:140},{x:1400,y:274,w:120}]},
    {worldW:1540,plats:[{x:480,y:300,w:150},{x:820,y:272,w:130},{x:1080,y:294,w:120}]},
    {worldW:1680,plats:[{x:460,y:274,w:120},{x:700,y:296,w:150},{x:1000,y:268,w:110},{x:1240,y:288,w:130}]},
    {worldW:1720,plats:[{x:500,y:286,w:140},{x:760,y:266,w:120},{x:1020,y:294,w:140},{x:1280,y:278,w:120}]},
    {worldW:1850,plats:[{x:440,y:292,w:130},{x:680,y:270,w:120},{x:920,y:298,w:150},{x:1180,y:272,w:110},{x:1420,y:288,w:130}]},
    {worldW:1500,plats:[{x:540,y:278,w:130},{x:860,y:292,w:150}]},
    {worldW:1900,plats:[{x:420,y:284,w:140},{x:660,y:262,w:110},{x:900,y:296,w:140},{x:1140,y:270,w:120},{x:1400,y:290,w:130}]},
    {worldW:1640,plats:[{x:480,y:268,w:120},{x:740,y:294,w:150},{x:1020,y:276,w:120},{x:1260,y:298,w:130}]},
    {worldW:1780,plats:[{x:460,y:296,w:140},{x:740,y:272,w:120},{x:1000,y:292,w:140},{x:1280,y:266,w:110}]},
    {worldW:2000,plats:[{x:420,y:290,w:140},{x:680,y:268,w:120},{x:940,y:298,w:150},{x:1200,y:274,w:120},{x:1460,y:292,w:140}]},
];


function makeFighter(heroIdx, x, face, name, spd, mul, hp) {
    const h = HEROES[heroIdx];
    const maxHp = Math.max(40, hp | 0) || 100;
    return {
        hero: heroIdx, name, color: h.color, x, y: GROUND, vy: 0, face,
        hp: maxHp, maxHp, spd: BASE_SPD * spd, mul,
        blk: false, atk: null, combo: -1, comboT: 0, cd: 0,
        sp: 0, spMax: h.spCd, spPose: 0, frz: 0, dash: 0, dashHit: false,
        lock: 0, flash: 0, walk: 0, onG: true, ko: false,
    };
}
function levelArena(levelDef) {
    if (levelDef && levelDef.arena && Array.isArray(levelDef.arena.plats) && levelDef.arena.plats.length) {
        return { worldW: levelDef.arena.worldW | 0 || 1600, plats: levelDef.arena.plats.map(p => ({ x: p.x | 0, y: p.y | 0, w: p.w | 0 })) };
    }
    return genArena((levelDef && levelDef.seed) || 1);
}
function makeState(o) {
    const seed = (o.seed >>> 0) || 1;
    const campaignLevel = clampLevelNum(o.levelNum || 1);
    const levelDef = o.vsBot ? getLevelDef(campaignLevel) : null;
    const a = levelDef ? levelArena(levelDef) : genArena(seed);
    const S = {
        phase: "menu", t: 0, phaseT: 0, round: 1, wins: [0, 0], timer: ROUND_TIME,
        seed, rngS: seed, worldW: a.worldW, plats: a.plats,
        heroes: o.heroes.slice(), names: o.names.slice(),
        diff: clamp(o.diff | 0, 0, 2), hostSlot: o.hostSlot | 0, vsBot: !!o.vsBot,
        first: 0, matchWinner: -1, f: [], pr: [], ev: [], pIn: [{}, {}],
        banner: "", sub: "", bot: { t: 0, act: "approach", hold: 0 },
        // campaign (vs bot)
        campaign: !!o.vsBot,
        levelNum: campaignLevel,
        levelDef: levelDef,
        winsNeeded: levelDef ? (levelDef.rules && levelDef.rules.wins) || WINS_NEEDED : WINS_NEEDED,
        roundTime: levelDef ? (levelDef.rules && levelDef.rules.time) || ROUND_TIME : ROUND_TIME,
    };
    const p1 = makeFighter(S.heroes[0], 240, 1, S.names[0], 1, 1, 100);
    let p2;
    if (levelDef) {
        const en = levelDef.enemy || {};
        S.heroes[1] = clamp((en.hero != null ? HEROES.indexOf(en.hero) : en.heroIdx) | 0, 0, 2);
        if (en.hero && HEROES.indexOf(en.hero) >= 0) S.heroes[1] = HEROES.indexOf(en.hero);
        S.names[1] = en.name || S.names[1] || "CPU";
        S.diff = clamp((en.diff != null ? en.diff : S.diff) | 0, 0, 2);
        S.timer = S.roundTime;
        p2 = makeFighter(S.heroes[1], S.worldW - 240, -1, S.names[1], en.spd || 1, en.mul || 1, en.hp || 100);
    } else {
        p2 = makeFighter(S.heroes[1], S.worldW - 240, -1, S.names[1], 1, 1, 100);
    }
    S.f = [p1, p2];
    return S;
}
function resetToMenu(S) {
    S.phase = "menu"; S.banner = ""; S.sub = "";
    S.wins = [0, 0]; S.round = 1; S.matchWinner = -1; S.timer = ROUND_TIME;
    S.pr = []; S.ev = []; S.pIn = [{}, {}];
    S.f[0] = makeFighter(S.heroes[0], 240, 1, S.names[0], 1, 1);
    S.f[1] = makeFighter(S.heroes[1], S.worldW - 240, -1, S.names[1], 1, 1);
}
function startMatch(S) { S.wins = [0, 0]; S.round = 1; S.matchWinner = -1; startRound(S); }
function startRound(S) {
    S.seed = (S.seed + 0x9E3779B9) >>> 0; // arena baru tiap ronde
    const a = genArena((S.seed ^ (S.round * 7919)) >>> 0);
    S.worldW = a.worldW; S.plats = a.plats;
    const d = DIFFS[clamp(S.diff, 0, 2)];
    S.f[0] = makeFighter(S.heroes[0], 240, 1, S.names[0], 1, 1);
    S.f[1] = makeFighter(S.heroes[1], S.worldW - 240, -1, S.names[1], S.vsBot ? d.spd : 1, S.vsBot ? d.mul : 1);
    S.pr = []; S.ev = []; S.pIn = [{}, {}]; S.timer = ROUND_TIME;
    S.first = rnd(S) < 0.5 ? 0 : 1; // koin: siapa menyerang duluan
    S.f[1 - S.first].lock = 0.8;
    S.bot = { t: 0, act: "approach", hold: 0 };
    S.phase = "intro"; S.phaseT = 1.6;
    S.banner = "RONDE " + S.round;
    S.sub = S.names[S.first] + " dapat serangan pertama!";
}
function floorAt(S, f) {
    let fy = GROUND;
    for (const p of S.plats)
        if (f.x >= p.x - 6 && f.x <= p.x + p.w + 6 && p.y >= f.y - 1 && p.y < fy) fy = p.y;
    return fy;
}
function physics(S, f, dt) {
    if (f.onG) {
        const fy = floorAt(S, f);
        if (f.y < fy - 0.5) { f.onG = false; f.vy = 0; } else f.y = fy;
    }
    if (!f.onG) {
        const px = f.y;
        f.vy += GRAV * dt; f.y += f.vy * dt;
        if (f.vy > 0) {
            for (const p of S.plats) {
                if (px <= p.y + 0.01 && f.y >= p.y && f.x >= p.x - 6 && f.x <= p.x + p.w + 6) {
                    f.y = p.y; f.vy = 0; f.onG = true; S.ev.push({ k: "land", x: f.x, y: f.y }); break;
                }
            }
            if (!f.onG && f.y >= GROUND) { f.y = GROUND; f.vy = 0; f.onG = true; S.ev.push({ k: "land", x: f.x, y: f.y }); }
        }
    }
}
function hit(S, attI, base, kb, mods) {
    const att = S.f[attI], def = S.f[1 - attI];
    const defGod = mods && mods.god && (1 - attI) === 0;
    const oh = mods && mods.onehit && attI === 0;
    let dmg = Math.max(1, Math.round(base * att.mul * (def.blk ? 0.2 : 1) * (oh ? 99 : 1)));
    if (defGod) dmg = 0;
    def.hp = Math.max(0, def.hp - dmg);
    def.flash = 0.18;
    def.x = clamp(def.x + att.face * kb * (def.blk ? 0.4 : 1), 24, S.worldW - 24);
    S.ev.push({ k: def.blk ? "block" : "hit", x: def.x, y: def.y - 52, d: dmg, c: att.color });
    if (def.hp <= 0) ko(S, attI);
}
function ko(S, winner) {
    if (S.phase !== "fight") return;
    const loser = S.f[1 - winner];
    S.wins[winner]++;
    S.matchWinner = S.wins[winner] >= WINS_NEEDED ? winner : -1;
    loser.ko = true; loser.blk = false; loser.atk = null; loser.frz = 0; loser.dash = 0;
    loser.vy = -300; loser.onG = false;
    S.pr = []; S.pIn = [{}, {}];
    S.phase = "ko"; S.phaseT = 1.25;
    S.banner = "K.O.!";
    S.sub = S.names[winner] + " memenangkan ronde " + S.round;
    S.ev.push({ k: "ko", x: loser.x, y: loser.y - 40 });
}
function fighterStep(S, i, input, dt, mods) {
    const f = S.f[i], op = S.f[1 - i];
    f.flash = Math.max(0, f.flash - dt);
    f.spPose = Math.max(0, f.spPose - dt);
    f.cd = Math.max(0, f.cd - dt);
    f.sp = Math.max(0, f.sp - dt);
    f.lock = Math.max(0, f.lock - dt);
    f.comboT = Math.max(0, f.comboT - dt);
    if (f.comboT <= 0) f.combo = -1;
    if (mods && mods.nocd && i === 0) f.sp = 0;
    if (f.frz > 0) { f.frz -= dt; f.blk = false; f.atk = null; physics(S, f, dt); S.pIn[i] = { ...input }; return; }
    if (f.dash > 0) {
        f.dash -= dt;
        f.x = clamp(f.x + f.face * 900 * dt, 24, S.worldW - 24);
        S.ev.push({ k: "trail", x: f.x, y: f.y - 30, c: f.color });
        if (!f.dashHit && Math.abs(f.x - op.x) < 40 && Math.abs(f.y - op.y) < 74) {
            f.dashHit = true; hit(S, i, HEROES[f.hero].spDmg, 26, mods);
        }
        physics(S, f, dt); S.pIn[i] = { ...input }; return;
    }
    const prev = S.pIn[i] || {};
    const jPress = input.j && !prev.j, sPress = input.s && !prev.s;
    S.pIn[i] = { l: !!input.l, r: !!input.r, j: !!input.j, a: !!input.a, b: !!input.b, s: !!input.s };
    physics(S, f, dt);
    f.blk = !!input.b && f.onG && !f.atk;
    let mv = (input.r ? 1 : 0) - (input.l ? 1 : 0);
    if (f.blk) mv = 0;
    const spd = f.spd * (mods && mods.speed && i === 0 ? 1.55 : 1) * (f.onG ? 1 : 0.82);
    if (mv !== 0) { f.x = clamp(f.x + mv * spd * dt, 24, S.worldW - 24); f.walk += dt; if (!f.atk) f.face = mv; }
    else if (!f.atk) f.face = op.x >= f.x ? 1 : -1;
    if (jPress && f.onG && !f.atk) { f.vy = -JUMPV; f.onG = false; S.ev.push({ k: "dust", x: f.x, y: f.y }); }
    if (input.a && f.cd <= 0 && !f.atk && !f.blk && f.lock <= 0) {
        f.combo = (f.combo + 1) % COMBO.length;
        const kind = COMBO[f.combo], m = MOVES[kind];
        f.atk = { kind, t: 0, hit: false, step: f.combo };
        f.cd = m.wind + m.act + m.rec + m.gap;
        f.comboT = 1.0;
        f.face = op.x >= f.x ? 1 : -1;
    }
    if (sPress && f.sp <= 0 && !f.atk && f.lock <= 0) {
        const h = HEROES[f.hero];
        f.sp = f.spMax; f.spPose = 0.35; f.face = op.x >= f.x ? 1 : -1;
        if (h.key === "volt") { f.dash = 0.24; f.dashHit = false; }
        else S.pr.push({ o: i, x: f.x + f.face * 26, y: f.y - 46, vx: f.face * (h.key === "blaze" ? 360 : 260), kind: h.key, dmg: h.spDmg });
        S.ev.push({ k: "sp", x: f.x, y: f.y - 46, c: f.color });
    }
    if (f.atk) {
        const m = MOVES[f.atk.kind];
        f.atk.t += dt;
        if (f.atk.t < m.wind + m.act) f.x = clamp(f.x + f.face * m.lunge * dt, 24, S.worldW - 24);
        if (!f.atk.hit && f.atk.t >= m.wind && f.atk.t <= m.wind + m.act) {
            const dx = op.x - f.x;
            if (dx * f.face > -12 && Math.abs(dx) <= m.reach && Math.abs(op.y - f.y) < 74) {
                f.atk.hit = true; hit(S, i, m.dmg, m.kb, mods);
            }
        }
        if (f.atk.t >= m.wind + m.act + m.rec) f.atk = null;
    }
}
function stepSim(S, ins, dt, mods) {
    S.t += dt; S.ev = [];
    if (S.phase === "intro") {
        S.phaseT -= dt;
        if (S.phaseT <= 0) { S.phase = "fight"; S.banner = ""; S.sub = ""; }
        return;
    }
    if (S.phase === "ko") {
        S.phaseT -= dt;
        for (const f of S.f) physics(S, f, dt * 0.4); // slow-motion K.O.
        if (S.phaseT <= 0) {
            if (S.matchWinner >= 0) { S.phase = "matchend"; S.banner = ""; S.sub = ""; }
            else { S.phase = "roundend"; S.phaseT = 2.0; S.banner = S.sub; S.sub = "Ronde berikutnya..."; }
        }
        return;
    }
    if (S.phase === "roundend") {
        S.phaseT -= dt;
        if (S.phaseT <= 0) { S.round++; startRound(S); }
        return;
    }
    if (S.phase !== "fight") return;
    S.timer -= dt;
    fighterStep(S, 0, ins[0] || {}, dt, mods);
    if (S.phase === "fight") fighterStep(S, 1, ins[1] || {}, dt, mods);
    for (const p of S.pr) {
        p.x += p.vx * dt;
        const t = S.f[1 - p.o];
        if (!p.dead && t.hp > 0 && Math.abs(p.x - t.x) < 26 && Math.abs(p.y - (t.y - 46)) < 46) {
            p.dead = true;
            const god = mods && mods.god && (1 - p.o) === 0;
            hit(S, p.o, p.dmg, 18, mods);
            if (p.kind === "frost" && t.hp > 0 && S.phase === "fight" && !god) {
                t.frz = 1.1; S.ev.push({ k: "freeze", x: t.x, y: t.y - 40 });
            }
        }
        if (p.x < -40 || p.x > S.worldW + 40) p.dead = true;
    }
    S.pr = S.pr.filter(p => !p.dead);
    if (S.timer <= 0 && S.phase === "fight") {
        const r0 = S.f[0].hp / S.f[0].maxHp, r1 = S.f[1].hp / S.f[1].maxHp;
        ko(S, r0 === r1 ? (rnd(S) < 0.5 ? 0 : 1) : (r0 > r1 ? 0 : 1));
    }
}
/* Bot sederhana: mendekat, tahan serang, tangkis/jump reaktif, jurus. */
function botInput(S, dt) {
    const inp = { l: false, r: false, j: false, a: false, b: false, s: false };
    const f = S.f[1], op = S.f[0], d = DIFFS[clamp(S.diff, 0, 2)], B = S.bot;
    if (S.phase !== "fight" || f.hp <= 0 || f.frz > 0) return inp;
    B.t -= dt; B.hold -= dt;
    const dist = Math.abs(f.x - op.x), dir = op.x > f.x ? 1 : -1;
    const threat = S.pr.some(p => p.o === 0 && Math.sign(p.vx) === Math.sign(f.x - p.x) && Math.abs(p.x - f.x) < 170);
    if (B.t <= 0) {
        B.t = d.react * (0.7 + rnd(S) * 0.7);
        const r = rnd(S);
        if (threat && r < 0.6) { B.act = r < 0.35 ? "jump" : "block"; B.hold = 0.35; }
        else if (op.atk && dist < 95 && r < d.block) { B.act = "block"; B.hold = 0.3 + rnd(S) * 0.3; }
        else if (f.sp <= 0 && dist < 340 && r < d.sp) { B.act = "special"; }
        else if (dist > 72) { B.act = r < 0.08 ? "jump" : "approach"; }
        else { B.act = r < d.aggr ? "attack" : "approach"; B.hold = 0.3 + rnd(S) * 0.35; }
    }
    if (B.act === "approach") { if (dist > 62) { inp.l = dir < 0; inp.r = dir > 0; } }
    else if (B.act === "attack") {
        inp.a = B.hold > 0;
        if (dist > 54) { inp.l = dir < 0; inp.r = dir > 0; }
        if (B.hold <= 0) B.act = "approach";
    }
    else if (B.act === "block") { inp.b = B.hold > 0; if (B.hold <= 0) B.act = "approach"; }
    else if (B.act === "jump") { inp.j = true; inp.l = dir < 0; inp.r = dir > 0; B.act = "approach"; }
    else if (B.act === "special") { inp.s = true; B.act = "approach"; }
    return inp;
}
const EMPTY_IN = { l: false, r: false, j: false, a: false, b: false, s: false };
function sanitizeIn(k) {
    const o = {};
    for (const key of ["l", "r", "j", "a", "b", "s"]) o[key] = !!(k && k[key]);
    return o;
}

const GAME_CSS = `
/* ---- stickman-fighter (.sf) ---- */
.sf{--sf-red:#fb7185;--sf-cyan:#38bdf8;--sf-gold:#fde047;--sf-ok:#34d399}
.sf [data-board], .sf .sf-board{
  position:relative;overflow:hidden;
  background:linear-gradient(180deg,#0b1026 0%,#171d3a 100%);
  border-radius:12px;
}
.sf.game-fill > [data-board]:not(:has(.gui-ov:not([hidden]))){
  flex:1 1 auto;min-height:0;
}
.sf.game-fill > [data-board]:has(.gui-ov:not([hidden])){
  flex:0 0 auto;min-height:min(70dvh,560px);
}

/* Board-top overlay (z-3) and modals (z-4) */
.sf .gui-board-top{z-index:3}
.sf .gui-ov{z-index:4}

/* SVG arena */
.sf .sf-svg{display:block;width:100%;height:100%;min-height:240px;aspect-ratio:16/7}

/* Flash & banner - above canvas, below modals/board-top */
.sf .sf-flash{
  position:absolute;inset:0;z-index:2;pointer-events:none;
  background:radial-gradient(circle at 50% 40%, rgba(255,255,255,.55), rgba(255,255,255,0) 70%);
  opacity:0;transition:opacity .08s linear;
}
.sf .sf-banner{
  position:absolute;left:50%;top:50%;transform:translate(-50%,-50%) scale(.96);
  z-index:2;pointer-events:none;text-align:center;
  padding:12px 20px;border-radius:14px;
  background:color-mix(in srgb, var(--gui-surface, #171b23) 82%, transparent);
  border:1px solid var(--gui-line, #2b3340);
  color:var(--gui-ink, #e8ecf3);backdrop-filter:blur(4px);
  box-shadow:0 8px 24px rgba(0,0,0,.28);
}
.sf .sf-banner b{display:block;font:800 clamp(20px,3.2vw,34px)/1 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.04em}
.sf .sf-banner span{display:block;margin-top:6px;font:700 11px/1.3 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:var(--gui-muted,#9aa4b5)}
.sf .sf-banner.sf-pop{animation:sf-pop .28s ease-out}
@keyframes sf-pop{from{transform:translate(-50%,-50%) scale(.88);opacity:.2}to{transform:translate(-50%,-50%) scale(.96);opacity:1}}

/* HUD info chips */
.sf .gui-board-top .gui-info{align-items:stretch;gap:6px}
.sf .sf-side,.sf .sf-mid{
  display:flex;flex-direction:column;gap:4px;
  padding:6px 8px;border:1px solid var(--gui-line);
  border-radius:10px;background:color-mix(in srgb, var(--gui-surface) 92%, transparent);
  box-shadow:0 1px 2px rgba(0,0,0,.04);min-width:0;
}
.sf .sf-side{flex:1 1 180px;max-width:280px}
.sf .sf-mid{flex:0 0 auto;align-items:center;justify-content:center;min-width:110px}
.sf .sf-right .sf-name{justify-content:flex-end}
.sf .sf-right .sf-name b{text-align:right}
.sf .sf-name{display:flex;align-items:center;gap:6px;min-width:0;font:700 11px/1 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:var(--gui-ink)}
.sf .sf-name b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
.sf .sf-tag{
  flex:none;padding:2px 5px;border-radius:999px;
  font:800 8px/1 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.06em;
  color:#052e1a;background:var(--sf-ok);
}
.sf .sf-bar{
  position:relative;height:10px;border-radius:999px;overflow:hidden;
  background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.08);
}
.sf .sf-ghost,.sf .sf-fill{position:absolute;left:0;top:0;bottom:0;display:block;border-radius:999px}
.sf .sf-ghost{background:rgba(255,255,255,.18);transition:width .35s ease}
.sf .sf-fill{background:linear-gradient(90deg,#22c55e,#4ade80);transition:width .12s linear}
.sf .sf-right .sf-fill{left:auto;right:0;background:linear-gradient(90deg,#f87171,#fb7185)}
.sf .sf-right .sf-ghost{left:auto;right:0}
.sf .sf-sp{
  display:block;height:5px;border-radius:999px;overflow:hidden;
  background:rgba(255,255,255,.08);
}
.sf .sf-sp i{display:block;height:100%;width:0;background:linear-gradient(90deg,#38bdf8,#818cf8);transition:width .12s linear}
.sf .sf-sp.sf-ready i{background:linear-gradient(90deg,#fde047,#fb923c);box-shadow:0 0 8px rgba(253,224,71,.45)}
.sf .sf-timer{font:800 22px/1 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--gui-ink);font-variant-numeric:tabular-nums}
.sf .sf-pips{display:flex;align-items:center;gap:4px;font:700 9px/1 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--gui-muted);letter-spacing:.04em}
.sf .sf-pips i{width:10px;height:10px;border-radius:50%;border:1px solid var(--gui-line);background:var(--gui-surface-soft);display:inline-block}
.sf .sf-pips i.sf-w0{background:#fb7185;border-color:#fb7185}
.sf .sf-pips i.sf-w1{background:#38bdf8;border-color:#38bdf8}
.sf .sf-pips b{margin:0 2px;white-space:nowrap}
.sf .sf-status{gap:6px}
.sf .sf-status .game-status-dot{width:8px;height:8px;border-radius:50%;background:var(--gui-green);box-shadow:0 0 0 3px var(--gui-accent-soft);display:inline-block;flex:none}

/* Menu: hero & difficulty */
.sf .sf-heroes{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:10px 0}
.sf .sf-hero{
  display:flex;flex-direction:column;gap:4px;align-items:flex-start;text-align:left;
  padding:10px;border:1px solid var(--gui-line);border-radius:12px;
  background:var(--gui-surface);color:var(--gui-ink);cursor:pointer;min-height:44px;
}
.sf .sf-hero b{font:800 13px/1.1 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:var(--hc,var(--gui-accent))}
.sf .sf-hero span{font:600 10px/1.35 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:var(--gui-muted)}
.sf .sf-hero:hover{border-color:var(--hc,var(--gui-accent))}
.sf .sf-hero.sf-sel{border-color:var(--hc,var(--gui-accent));background:color-mix(in srgb, var(--hc,var(--gui-accent)) 12%, var(--gui-surface));box-shadow:inset 0 0 0 1px var(--hc,var(--gui-accent))}
.sf .sf-diff{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 10px}
.sf .sf-diff button{
  flex:1 1 0;min-height:40px;padding:8px 10px;border:1px solid var(--gui-line);border-radius:10px;
  background:var(--gui-surface);color:var(--gui-ink);font:700 11px/1 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;cursor:pointer;
}
.sf .sf-diff button:hover{border-color:var(--gui-accent);color:var(--gui-accent)}
.sf .sf-diff button.sf-sel{border-color:var(--gui-accent);color:var(--gui-accent);background:var(--gui-accent-soft)}

/* Cheat badge on HUD button */
.sf .sf-badge{
  position:absolute;top:-2px;right:-2px;width:10px;height:10px;border-radius:50%;
  background:var(--gui-amber);box-shadow:0 0 0 2px var(--gui-surface);
}
.sf [data-cheats]{position:relative}

/* Touch pad */
.sf .gui-pad.custom-pad{display:none;justify-content:space-between;align-items:center;gap:12px;padding:10px 4px 0}
.sf.touch .gui-pad.custom-pad{display:flex}
.sf .gui-pad.custom-pad > div{display:flex;gap:8px;align-items:center}
.sf .sf-vb{
  min-width:56px;min-height:52px;padding:10px 12px;border:1px solid var(--gui-line);border-radius:12px;
  background:var(--gui-surface);color:var(--gui-ink);
  font:800 11px/1 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;
  letter-spacing:.03em;cursor:pointer;touch-action:none;user-select:none;
}
.sf .sf-vb svg{display:block;width:20px;height:20px}
.sf .sf-vb:active,.sf .sf-vb.on{border-color:var(--gui-accent);color:var(--gui-accent);background:var(--gui-accent-soft)}
.sf .sf-vb-a{color:#fda4af;border-color:rgba(251,113,133,.45)}
.sf .sf-vb-b{color:#93c5fd;border-color:rgba(96,165,250,.45)}
.sf .sf-vb-s{color:#fde68a;border-color:rgba(250,204,21,.45)}

@media (max-width:640px){
  .sf .sf-svg{min-height:220px;aspect-ratio:16/9}
  .sf .gui-board-top .gui-info{gap:4px}
  .sf .sf-side{flex:1 1 120px;padding:5px 6px}
  .sf .sf-mid{min-width:88px;padding:5px 6px}
  .sf .sf-timer{font-size:18px}
  .sf .sf-name{font-size:10px}
  .sf .sf-tag{display:none}
  .sf .sf-pips b{font-size:8px}
  .sf .sf-heroes{grid-template-columns:1fr}
  .sf .sf-banner{padding:10px 14px}
}
@media (prefers-reduced-motion:reduce){
  .sf .sf-flash,.sf .sf-ghost,.sf .sf-fill,.sf .sf-sp i,.sf .sf-banner{transition:none !important;animation:none !important}
}
`;

/* ============================ mount ============================ */
export function mount(root, context = {}) {
    ensureGameStyle(META.id, GAME_CSS);
    const { mode = "ai", room = null, playerName = "Player", onExit = () => { } } = context;
    const online = mode === "room" && Boolean(room);
    const isHost = !online || Boolean(room.isHost);
    const vsBot = !online;
    let roomData = room?.room || null;
    const unsubs = [];

    /* ---------- UI kit shell ---------- */
    const ui = createGameShell(root, {
      prefix: "sf",
      category: context.category || META.category,
      hud: { hiddenChips: ["level", "score", "hp", "lives", "combo"] },
      info: [
        { raw: '<span class="sf-side"><span class="sf-name"><b data-n0>-</b><span class="sf-tag" data-tag0 hidden>KAMU</span></span><span class="sf-bar"><i class="sf-ghost" data-g0 style="width:100%"></i><i class="sf-fill" data-h0 style="width:100%"></i></span><span class="sf-sp" data-spwrap0><i data-s0 style="width:100%"></i></span></span>' },
        { raw: '<span class="sf-mid"><span class="sf-timer" data-timer>60</span><span class="sf-pips"><i data-p0></i><i data-p1></i><b data-roundlab>RONDE 1</b><i data-q0></i><i data-q1></i></span></span>' },
        { raw: '<span class="sf-side sf-right"><span class="sf-name"><span class="sf-tag" data-tag1 hidden>KAMU</span><b data-n1>-</b></span><span class="sf-bar"><i class="sf-ghost" data-g1 style="width:100%"></i><i class="sf-fill" data-h1 style="width:100%"></i></span><span class="sf-sp" data-spwrap1><i data-s1 style="width:100%"></i></span></span>' },
        { raw: '<span class="gui-chip sf-status"><i class="game-status-dot"></i><span data-status>Siap</span></span>' },
      ],
      controls: [
        { label: "Pad", icon: "gamepad2", attrs: ' data-act="pad"' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          const svg = mk("svg", { class: "sf-svg", viewBox: "0 0 960 420", preserveAspectRatio: "xMidYMid meet", role: "img", "aria-label": "Arena duel stickman" }, board);
          const defs = mk("defs", {}, svg);
          const grad = mk("linearGradient", { id: "sfSky", x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
          mk("stop", { offset: 0, "stop-color": "#0b1026" }, grad);
          mk("stop", { offset: 1, "stop-color": "#171d3a" }, grad);
          for (const name of ["sky", "far", "mid", "world", "fx"]) mk("g", { "data-g": name }, svg);
          mk("div", { class: "sf-flash", "data-flash": "" }, board);
          const banner = mk("div", { class: "sf-banner", "data-banner": "", hidden: "" }, board);
          mk("b", { "data-btext": "" }, banner);
          mk("span", { "data-bsub": "" }, banner);
          return { svg };
        },
      },
      overlays: {
        menu: {
          title: "Pilih jagoanmu",
          body: '<p class="sub">Cukup gerak + <b>tahan SERANG</b> (combo otomatis) + jurus. Arena baru tiap ronde, posisi & giliran pertama diacak.</p>' +
            '<div class="sf-heroes">' + HEROES.map((h, i) => `<button type="button" class="sf-hero" data-hero="${i}" style="--hc:${h.color}"><b>${h.name}</b><span>${h.sp} — ${h.spDesc}</span></button>`).join("") + '</div>' +
            '<div class="sf-diff" data-diffwrap>' + DIFFS.map((d, i) => `<button type="button" data-diff="${i}">${d.name}</button>`).join("") + '</div>',
          footHTML: '<div class="gui-foot"><div class="gui-actions"><button class="gui-btn gui-primary" type="button" data-act="start">Mulai duel</button></div><p class="sub" data-menunote></p><p class="sub">Tekan <span class="gui-kbd">H</span> untuk panduan · Total menang: <b data-wins>0</b></p></div>',
        },
        end: {
          title: '<span data-mtitle>Selesai</span>',
          body: '<p class="sub" data-mmsg></p>',
          footHTML: '<div class="gui-foot"><div class="gui-actions"><button class="gui-btn gui-primary" type="button" data-act="rematch">Main lagi</button><button class="gui-btn ghost" type="button" data-act="menu" data-hostonly>Ganti jagoan</button></div></div>',
        },
        wait: {
          title: "Menunggu host…",
          paragraphs: ["Menunggu sinkronisasi pertandingan dari host."],
        },
        help: {
          title: "Cara bermain",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Desktop", items: [
              "A/D or ←/→ move · W/↑/Space jump · J / left click (hold) attack · K / right click (hold) block · L / E special",
            ] },
            { title: "Mobile", items: [
              "◀ ▶ move · LOMPAT jump · SERANG (hold) attack · TAHAN block · JURUS special. Multi-touch works.",
            ] },
            { title: "Rules", items: [
              "Win 2 rounds to take the match. Timer 60 seconds; when it runs out the higher HP wins.",
              "A coin toss decides who attacks first (the opponent is locked for 0.8s).",
              "Online player positions (left/right) are assigned randomly by the host. Cheats are only available vs bot.",
            ] },
            { title: "Tips", items: [
              "Hold SERANG up close for a punch-punch-kick combo.",
              "Blocking reduces damage by 80%. Fireball can be jumped; Frost freezes; Volt dashes.",
              "Platforms are one-way: pass through from below, land on top.",
            ] },
          ],
          note: "Tekan H untuk membuka panduan",
          primary: "Mengerti", primaryAction: "help-close",
        },
        pause: {
          title: "Paused",
          primary: "Resume", primaryAction: "resume",
        },
        cheats: {
          title: "Cheats",
          closeLabel: "Tutup", closeAction: "cheats-close",
          toggles: [["god", "Darah kebal"], ["onehit", "Sekali pukul K.O."], ["nocd", "Jurus tanpa cooldown"], ["speed", "Lari super cepat"], ["botoff", "Bot diam"]].map(([value, label]) => ({ key: "cheat", value, label })),
          cardActions: [
            { key: "act", value: "heal", label: "Pulihkan HP penuh" },
            { key: "act", value: "winround", label: "Langsung menang ronde" },
          ],
          noteAttrs: ' data-cheatnote',
          note: "Cheat hanya memengaruhi kamu, bukan bot.",
        },
      },
      pad: {
        build(padEl, { mk }) {
          const left = mk("div", {}, padEl);
          for (const [key, label, icon] of [["l", "Kiri", "arrowLeft"], ["r", "Kanan", "arrowRight"]]) {
            const b = mk("button", { class: "sf-vb", type: "button", "data-k": key, "aria-label": label }, left);
            b.innerHTML = iconSVG(icon, { size: 18 });
          }
          const right = mk("div", {}, padEl);
          for (const [key, label, cls] of [["j", "Lompat", ""], ["a", "Serang", "sf-vb-a"], ["b", "Tahan", "sf-vb-b"], ["s", "Jurus", "sf-vb-s"]]) {
            mk("button", { class: "sf-vb" + (cls ? " " + cls : ""), type: "button", "data-k": key, text: label }, right);
          }
        },
      },
    });
    if (window.matchMedia && window.matchMedia("(pointer:coarse)").matches) ui.app.classList.add("touch");
    /* badge kecil di tombol Cheats (widget khusus game) */
    const cheatBadge = document.createElement("i");
    cheatBadge.className = "sf-badge";
    cheatBadge.dataset.cheatbadge = "";
    cheatBadge.hidden = true;
    root.querySelector("[data-cheats]")?.appendChild(cheatBadge);

    /* ---------- refs ---------- */
    const $ = (s) => root.querySelector(s);
    const app = ui.app;
    const board = $("[data-board]");
    const gSky = $('[data-g="sky"]'), gFar = $('[data-g="far"]'), gMid = $('[data-g="mid"]'),
        gWorld = $('[data-g="world"]'), gFx = $('[data-g="fx"]');
    const el = {
        status: $("[data-status]"), banner: $("[data-banner]"), btext: $("[data-btext]"), bsub: $("[data-bsub]"),
        flash: $("[data-flash]"), timer: $("[data-timer]"), roundlab: $("[data-roundlab]"),
        n: [$("[data-n0]"), $("[data-n1]")], tag: [$("[data-tag0]"), $("[data-tag1]")],
        h: [$("[data-h0]"), $("[data-h1]")], g: [$("[data-g0]"), $("[data-g1]")],
        s: [$("[data-s0]"), $("[data-s1]")], spw: [$("[data-spwrap0]"), $("[data-spwrap1]")],
        p: [$("[data-p0]"), $("[data-p1]")], q: [$("[data-q0]"), $("[data-q1]")],
        ovMenu: $('[data-ov="menu"]'), ovEnd: $('[data-ov="end"]'), ovWait: $('[data-ov="wait"]'),
        ovHelp: $('[data-ov="help"]'), ovPause: $('[data-ov="pause"]'), ovCheats: $('[data-ov="cheats"]'),
        mtitle: $("[data-mtitle]"), mmsg: $("[data-mmsg]"),
        start: $('[data-act="start"]'), diffwrap: $("[data-diffwrap]"), menunote: $("[data-menunote]"),
        wins: $("[data-wins]"), cheatbadge: $("[data-cheatbadge]"), cheatnote: $("[data-cheatnote]"),
        hostonly: $("[data-hostonly]"),
    };

    /* ---------- state klien ---------- */
    let S = null;          // state kanonik (host / mode AI)
    let snap = null;       // snapshot terakhir (tamu online)
    let disp = null;       // state tampilan tamu (di-interpolasi)
    let remoteIn = { ...EMPTY_IN };
    const src = { key: { ...EMPTY_IN }, pad: { ...EMPTY_IN }, mouse: { ...EMPTY_IN } };
    let cam = { x: 0, shake: 0 }, parts = [], flashT = 0;
    let scenery = null, sceneryKey = "";
    let raf = null, lastT = 0, pubT = 0, lastPhase = "";
    let lastBanner = "", lastGuestInKey = "", matchCounted = false;
    let helpOpen = false, cheatOpen = false, pausePaused = false, padOn = false;
    try {
        if (localStorage.getItem("stickmanFighterHelpSeen") !== "1") {
            helpOpen = true;
            localStorage.setItem("stickmanFighterHelpSeen", "1");
        }
    } catch (e) { /* localStorage bisa diblokir */ }
    const cheats = { god: false, onehit: false, nocd: false, speed: false, botoff: false };
    let selHero = 0, selDiff = 1;
    let totalWins = 0;
    try { totalWins = Number(localStorage.getItem(META.bestKey)) || 0; } catch (e) { }

    function mySlot() {
        if (vsBot) return 0;
        if (isHost) return S ? S.hostSlot : 0;
        return snap ? 1 - snap.hostSlot : 1;
    }
    function getLocal() {
        const o = { ...EMPTY_IN };
        for (const s of [src.key, src.pad, src.mouse]) for (const k in o) o[k] = o[k] || !!s[k];
        return o;
    }
    function getDisplay() { return isHost ? S : disp; }
    function paused() { return vsBot && (helpOpen || cheatOpen || pausePaused); }

    /* ---------- init state / jaringan ---------- */
    const randSeed = () => (Math.random() * 1e9) >>> 0;
    const otherHero = (h) => (h + 1 + Math.floor(Math.random() * 2)) % 3;
    if (online) {
        const u0 = room.onRoom && room.onRoom((r) => { roomData = r; });
        if (typeof u0 === "function") unsubs.push(u0);
        if (isHost) {
            // posisi host (kiri/kanan) diacak; nama & jagoan mengikuti slot
            const hs = Math.random() < 0.5 ? 0 : 1;
            const names = ["", ""]; const heroes = [0, 0];
            names[hs] = String(playerName || "Host").slice(0, 16);
            names[1 - hs] = "Tamu";
            heroes[hs] = selHero; heroes[1 - hs] = otherHero(selHero);
            S = makeState({ seed: randSeed(), heroes, names, diff: selDiff, hostSlot: hs, vsBot: false });
            const u1 = room.onAction && room.onAction((a) => applyAction(a, 1));
            if (typeof u1 === "function") unsubs.push(u1);
            publish();
        } else {
            const u2 = room.onState && room.onState((s) => {
                if (!s || !s.f) return;
                if (snap && s.t !== snap.t) consumeEv(s.ev || []);
                snap = s;
            });
            if (typeof u2 === "function") unsubs.push(u2);
            room.sendAction({ t: "name", n: String(playerName || "Tamu").slice(0, 16) }).catch(console.warn);
            room.sendAction({ t: "hero", h: selHero }).catch(console.warn);
        }
    } else {
        S = makeState({
            seed: randSeed(), heroes: [selHero, otherHero(selHero)],
            names: [String(playerName || "Kamu").slice(0, 16), "CPU"],
            diff: selDiff, hostSlot: 0, vsBot: true,
        });
    }

    /* ---------- alur data ala template ---------- */
    function render() { renderFrame(0); }
    function publish() {
        // Hanya host yang menulis state kanonik (throttle ~8 Hz saat bertarung).
        if (online && isHost && S) {
            lastPhase = S.phase;
            room.publishState(JSON.parse(JSON.stringify(S))).catch(console.warn);
        }
    }
    function applyAction(action, actor) {
        if (!S || !isHost || !action || typeof action !== "object") return;
        if (online && actor !== 1 && actor !== 0) return;
        const slot = actor === 1 ? 1 - S.hostSlot : S.hostSlot;
        switch (action.t) {
            case "input":
                if (online && actor === 1) remoteIn = sanitizeIn(action.k);
                break;
            case "hero":
                if (S.phase === "menu") {
                    S.heroes[slot] = clamp(action.h | 0, 0, 2);
                    S.f[slot] = makeFighter(S.heroes[slot], S.f[slot].x, S.f[slot].face, S.names[slot], 1, 1);
                    publish();
                }
                break;
            case "name":
                if (online && actor === 1) {
                    S.names[slot] = String(action.n || "Tamu").slice(0, 16);
                    if (S.f[slot]) S.f[slot].name = S.names[slot];
                    publish();
                }
                break;
            case "diff":
                if (actor === 0 && vsBot) { S.diff = clamp(action.d | 0, 0, 2); publish(); }
                break;
            case "start":
                if (actor === 0 && S.phase === "menu") { startMatch(S); publish(); }
                break;
            case "rematch":
                if (S.phase === "matchend") { startMatch(S); publish(); }
                break;
            case "menu":
                if (actor === 0) { resetToMenu(S); publish(); }
                break;
        }
    }
    function submitAction(action) {
        if (online && !isHost) { room.sendAction(action).catch(console.warn); return; }
        applyAction(action, 0);
    }

    /* ---------- event visual (partikel, getaran, kilat) ---------- */
    function consumeEv(evs) {
        for (const e of evs) {
            if (e.k === "hit") {
                spark(e.x, e.y, e.c || "#fde047");
                floatTxt(e.x, e.y - 8, "-" + e.d, "#fca5a5");
                cam.shake = Math.min(10, cam.shake + 4);
            } else if (e.k === "block") {
                spark(e.x, e.y, "#60a5fa");
                floatTxt(e.x, e.y - 8, "TANGKIS", "#93c5fd");
                cam.shake = Math.min(6, cam.shake + 2);
            } else if (e.k === "land" || e.k === "dust") dust(e.x, e.y);
            else if (e.k === "trail") parts.push({ k: "ring", x: e.x, y: e.y, t: 0, life: 0.3, c: e.c, vx: 0, vy: 0 });
            else if (e.k === "freeze") { shards(e.x, e.y); floatTxt(e.x, e.y - 16, "BEKU!", "#7dd3fc"); }
            else if (e.k === "sp") parts.push({ k: "ring", x: e.x, y: e.y, t: 0, life: 0.35, c: e.c, vx: 0, vy: 0 });
            else if (e.k === "ko") { cam.shake = 16; flashT = 0.4; spark(e.x, e.y, "#ffffff"); floatTxt(e.x, e.y - 20, "K.O.!", "#fde047"); }
        }
    }
    function spark(x, y, c) { parts.push({ k: "spark", x, y, t: 0, life: 0.32, c, vx: 0, vy: 0 }); }
    function dust(x, y) {
        for (let i = 0; i < 4; i++)
            parts.push({ k: "dust", x: x + (Math.random() * 16 - 8), y: y - 2, t: 0, life: 0.4, c: "#8b95a7", vx: Math.random() * 40 - 20, vy: -20 - Math.random() * 25 });
    }
    function shards(x, y) {
        for (let i = 0; i < 6; i++)
            parts.push({ k: "shard", x, y, t: 0, life: 0.5, c: "#7dd3fc", vx: Math.random() * 160 - 80, vy: -60 - Math.random() * 90 });
    }
    function floatTxt(x, y, txt, c) { parts.push({ k: "txt", x, y, t: 0, life: 0.75, c, txt, vx: 0, vy: -46 }); }

    /* ---------- interpolasi state tamu ---------- */
    function updateDisp(dt) {
        if (!snap) return;
        if (!disp || disp.phase !== snap.phase || disp.round !== snap.round || disp.worldW !== snap.worldW) {
            disp = JSON.parse(JSON.stringify(snap));
            cam.x = clamp((disp.f[0].x + disp.f[1].x) / 2 - VW / 2, 0, Math.max(0, disp.worldW - VW));
            return;
        }
        const a = 1 - Math.exp(-dt * 14);
        for (const k in snap) if (k !== "f" && k !== "pr") disp[k] = snap[k];
        for (let i = 0; i < 2; i++) {
            const s = snap.f[i], d = disp.f[i];
            const dx = s.x - d.x, dy = s.y - d.y;
            for (const k in s) if (k !== "x" && k !== "y") d[k] = s[k];
            if (Math.abs(dx) > 250 || Math.abs(dy) > 250) { d.x = s.x; d.y = s.y; }
            else { d.x += dx * a; d.y += dy * a; }
            if (d.atk) d.atk.t = Math.min(d.atk.t + dt, 0.5);
            if (disp.pIn[i] && (disp.pIn[i].l || disp.pIn[i].r)) d.walk += dt;
        }
        disp.pr = snap.pr.map((p, i) => {
            const o = disp.pr[i];
            return o ? { ...p, x: o.x + (p.x - o.x) * a } : { ...p };
        });
    }

    /* ---------- frame utama ---------- */
    function frame(t) {
        raf = requestAnimationFrame(frame);
        if (!lastT) lastT = t;
        const dt = Math.min(0.05, (t - lastT) / 1000);
        lastT = t;
        if (isHost && S) {
            if (!paused()) {
                const meIn = getLocal();
                if (vsBot) {
                    const bi = cheats.botoff ? { ...EMPTY_IN } : botInput(S, dt);
                    stepSim(S, [meIn, bi], dt, cheats);
                } else {
                    const ins = [{ ...EMPTY_IN }, { ...EMPTY_IN }];
                    ins[S.hostSlot] = meIn;
                    ins[1 - S.hostSlot] = remoteIn;
                    stepSim(S, ins, dt, null);
                }
                consumeEv(S.ev);
                if (online) {
                    pubT += dt;
                    if (pubT >= 0.12 || S.phase !== lastPhase) { pubT = 0; publish(); }
                }
            }
        } else if (snap) {
            updateDisp(dt);
        }
        if (online && !isHost) {
            const li = getLocal(), k = JSON.stringify(li);
            if (k !== lastGuestInKey) { lastGuestInKey = k; room.sendAction({ t: "input", k: li }).catch(console.warn); }
        }
        renderFrame(paused() ? 0 : dt);
    }

    /* ---------- overlay / pause helpers ---------- */
    function releaseInputs() {
        for (const k in src.key) src.key[k] = false;
        for (const k in src.pad) src.pad[k] = false;
        for (const k in src.mouse) src.mouse[k] = false;
    }
    function shiftTimeAnchor() {
        // rAF memakai time origin yang sama dengan performance.now(): geser penanda
        // saat resume supaya dt tidak meloncat setelah jeda panjang.
        lastT = (typeof performance !== "undefined" && performance.now) ? performance.now() : 0;
    }
    function toggleHelp(on) {
        const was = helpOpen;
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) { cheatOpen = false; releaseInputs(); }
        else if (was) shiftTimeAnchor();
        render();
    }
    function toggleCheats(on) {
        if (helpOpen) return;
        const was = cheatOpen;
        cheatOpen = typeof on === "boolean" ? on : !cheatOpen;
        if (cheatOpen) releaseInputs();
        else if (was) shiftTimeAnchor();
        render();
    }
    function togglePause(on) {
        if (!vsBot) return;
        const can = !!S && S.phase !== "menu" && S.phase !== "matchend";
        if (!pausePaused && on === true && !can) return;
        const was = pausePaused;
        pausePaused = typeof on === "boolean" ? on : !pausePaused;
        if (pausePaused) releaseInputs(); else if (was) shiftTimeAnchor();
        render();
    }
    function restartGame() {
        if (!vsBot || !S) return;
        helpOpen = false; cheatOpen = false; pausePaused = false;
        releaseInputs(); shiftTimeAnchor();
        startMatch(S);
        render();
    }

    /* ---------- input: keyboard ---------- */
    const KEYMAP = {
        ArrowLeft: "l", KeyA: "l", ArrowRight: "r", KeyD: "r",
        ArrowUp: "j", KeyW: "j", Space: "j",
        KeyJ: "a", KeyZ: "a",
        KeyK: "b", KeyX: "b", ShiftLeft: "b", ShiftRight: "b",
        KeyL: "s", KeyE: "s",
    };
    function onKeyDown(e) {
        const c = e.code;
        if (c === "KeyH") { toggleHelp(); e.preventDefault(); return; }
        if (c === "KeyC") { toggleCheats(); e.preventDefault(); return; }
        if (c === "KeyP" || c === "Escape") {
            if (helpOpen) toggleHelp(false);
            else if (cheatOpen) toggleCheats(false);
            else togglePause(!pausePaused);
            e.preventDefault(); return;
        }
        if (c === "KeyR") { restartGame(); e.preventDefault(); return; }
        if (helpOpen || cheatOpen || pausePaused) return;
        const k = KEYMAP[c];
        if (!k) return;
        e.preventDefault();
        src.key[k] = true;
    }
    function onKeyUp(e) { const k = KEYMAP[e.code]; if (k) src.key[k] = false; }
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("keyup", onKeyUp);

    /* ---------- input: mouse di arena ---------- */
    function onBoardDown(e) {
        if (helpOpen || cheatOpen || pausePaused) return;
        if (e.target.closest(".gui-ov,button")) return;
        if (e.button === 2) src.mouse.b = true; else src.mouse.a = true;
    }
    function onWinUp(e) { if (e.button === 2) src.mouse.b = false; else src.mouse.a = false; }
    function onCtx(e) { e.preventDefault(); }
    board.addEventListener("pointerdown", onBoardDown);
    board.addEventListener("contextmenu", onCtx);
    window.addEventListener("pointerup", onWinUp);

    /* ---------- input: tombol virtual (multi-sentuh) ---------- */
    for (const b of root.querySelectorAll("[data-k]")) {
        const k = b.dataset.k;
        b.addEventListener("pointerdown", (e) => {
            e.preventDefault();
            try { b.setPointerCapture(e.pointerId); } catch (err) { }
            if (helpOpen || cheatOpen || pausePaused) { src.pad[k] = false; return; }
            src.pad[k] = true;
        });
        const off = (e) => { e.preventDefault(); src.pad[k] = false; };
        b.addEventListener("pointerup", off);
        b.addEventListener("pointercancel", off);
        b.addEventListener("contextmenu", onCtx);
    }

    /* ---------- klik UI ---------- */
    function handleClick(event) {
        const t = event.target.closest("[data-act],[data-hero],[data-diff],[data-exit],[data-help],[data-help-close],[data-cheats],[data-cheats-close],[data-pause],[data-resume],[data-restart],[data-cheat]");
        if (!t) return;
        if (t.hasAttribute("data-exit")) { onExit(); return; }
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-cheats]")) { toggleCheats(); return; }
        if (t.closest("[data-cheats-close]")) { toggleCheats(false); return; }
        if (t.closest("[data-pause]")) { togglePause(); return; }
        if (t.closest("[data-resume]")) { togglePause(false); return; }
        if (t.closest("[data-restart]")) { restartGame(); return; }
        if (t.dataset.cheat !== undefined) {
            if (online) return;
            const on = !cheats[t.dataset.cheat];
            cheats[t.dataset.cheat] = on;
            t.classList.toggle("on", on);
            const em = t.querySelector("em");
            if (em) em.textContent = on ? "ON" : "OFF";
            return;
        }
        if (t.dataset.hero !== undefined) {
            selHero = clamp(Number(t.dataset.hero) | 0, 0, 2);
            submitAction({ t: "hero", h: selHero });
            return;
        }
        if (t.dataset.diff !== undefined) {
            selDiff = clamp(Number(t.dataset.diff) | 0, 0, 2);
            submitAction({ t: "diff", d: selDiff });
            return;
        }
        const a = t.dataset.act;
        if (a === "start") submitAction({ t: "start" });
        else if (a === "rematch") submitAction({ t: "rematch" });
        else if (a === "menu") submitAction({ t: "menu" });
        else if (a === "pad") { padOn = !padOn; app.classList.toggle("sf-pad-on", padOn); ui.app.classList.toggle("touch", padOn); }
        else if (a === "heal") { if (vsBot && S && S.phase === "fight") S.f[0].hp = S.f[0].maxHp; }
        else if (a === "winround") { if (vsBot && S && S.phase === "fight") ko(S, 0); }
    }
    function handleChange(e) {
        const c = e.target.closest("[data-cheat]");
        if (!c || online) return;
        cheats[c.dataset.cheat] = !!c.checked;
    }
    root.addEventListener("click", handleClick);
    root.addEventListener("change", handleChange);

    /* ---------- rendering ---------- */
    gSky.innerHTML = '<rect x="0" y="0" width="960" height="420" fill="url(#sfSky)"/>' +
        '<circle cx="792" cy="72" r="40" fill="#e2e8f0" opacity="0.07"/>' +
        '<circle cx="792" cy="72" r="24" fill="#e2e8f0" opacity="0.85"/>';

    function buildScenery(D) {
        const key = D.seed + ":" + D.worldW;
        if (sceneryKey === key) return;
        sceneryKey = key;
        const r = mulberry((D.seed ^ 0x5f3759df) >>> 0);
        const wFar = Math.ceil(D.worldW * 0.2) + VW + 240;
        const wMid = Math.ceil(D.worldW * 0.5) + VW + 240;
        let far = "";
        for (let i = 0; i < 46; i++)
            far += '<circle cx="' + (r() * wFar).toFixed(0) + '" cy="' + (8 + r() * 180).toFixed(0) + '" r="' + (0.8 + r() * 1.4).toFixed(1) + '" fill="#cbd5e1" opacity="' + (0.2 + r() * 0.5).toFixed(2) + '"/>';
        let mp = "M0 " + GROUND;
        for (let x = 0; x <= wFar; x += 90) mp += " L" + x + " " + (GROUND - 50 - r() * 110).toFixed(0);
        mp += " L" + wFar + " " + GROUND + " Z";
        far += '<path d="' + mp + '" fill="#141b36"/>';
        let hp = "M0 " + GROUND;
        for (let x = 0; x <= wMid; x += 70) hp += " L" + x + " " + (GROUND - 16 - r() * 64).toFixed(0);
        hp += " L" + wMid + " " + GROUND + " Z";
        let mid = '<path d="' + hp + '" fill="#1a2240"/>';
        for (let x = 60; x < wMid; x += 150)
            if (r() < 0.6) {
                const th = (26 + r() * 30).toFixed(0);
                mid += '<path d="M' + x + " " + GROUND + "l10 -" + th + "l10 " + th + 'z" fill="#212b50"/>';
            }
        let gr = "";
        for (let x = 40; x < D.worldW; x += 90)
            gr += '<rect x="' + x + '" y="' + (GROUND + 16) + '" width="26" height="3" rx="1.5" fill="#1b2340"/>';
        scenery = { far, mid, ground: gr };
    }
    function updateCam(D, dt) {
        const target = clamp((D.f[0].x + D.f[1].x) / 2 - VW / 2, 0, Math.max(0, D.worldW - VW));
        if (Math.abs(cam.x - target) > 420) cam.x = target;
        else cam.x += (target - cam.x) * (1 - Math.exp(-dt * 6));
        cam.shake *= Math.exp(-dt * 7);
        if (cam.shake < 0.05) cam.shake = 0;
    }
    function updateParts(dt) {
        for (const p of parts) {
            p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt;
            if (p.k === "shard") p.vy += 600 * dt;
        }
        parts = parts.filter(p => p.t < p.life);
        if (parts.length > 220) parts.splice(0, parts.length - 220);
    }
    function partsSvg() {
        let s = "";
        for (const p of parts) {
            const pr = p.t / p.life, al = Math.max(0, 1 - pr);
            if (p.k === "spark") {
                const r2 = 6 + 18 * pr;
                s += '<g stroke="' + p.c + '" stroke-width="2.5" opacity="' + al.toFixed(2) + '">';
                s += '<path d="M' + (p.x - r2).toFixed(1) + " " + p.y.toFixed(1) + "h" + (r2 * 2).toFixed(1) + "M" + p.x.toFixed(1) + " " + (p.y - r2).toFixed(1) + "v" + (r2 * 2).toFixed(1) + '"/>';
                s += '<path d="M' + (p.x - r2 * 0.7).toFixed(1) + " " + (p.y - r2 * 0.7).toFixed(1) + "l" + (r2 * 1.4).toFixed(1) + " " + (r2 * 1.4).toFixed(1) + "M" + (p.x + r2 * 0.7).toFixed(1) + " " + (p.y - r2 * 0.7).toFixed(1) + "l" + (-r2 * 1.4).toFixed(1) + " " + (r2 * 1.4).toFixed(1) + '"/>';
                s += "</g>";
            } else if (p.k === "ring") {
                s += '<circle cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="' + (4 + 14 * pr).toFixed(1) + '" fill="none" stroke="' + p.c + '" stroke-width="2" opacity="' + (0.7 * al).toFixed(2) + '"/>';
            } else if (p.k === "dust") {
                s += '<circle cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="2.5" fill="' + p.c + '" opacity="' + (0.5 * al).toFixed(2) + '"/>';
            } else if (p.k === "shard") {
                s += '<line x1="' + p.x.toFixed(1) + '" y1="' + p.y.toFixed(1) + '" x2="' + (p.x + p.vx * 0.03).toFixed(1) + '" y2="' + (p.y + p.vy * 0.03).toFixed(1) + '" stroke="' + p.c + '" stroke-width="2" opacity="' + al.toFixed(2) + '"/>';
            } else if (p.k === "txt") {
                s += '<text x="' + p.x.toFixed(1) + '" y="' + p.y.toFixed(1) + '" text-anchor="middle" font-size="13" font-weight="800" fill="' + p.c + '" opacity="' + al.toFixed(2) + '">' + p.txt + "</text>";
            }
        }
        return s;
    }
    function fighterSvg(f, i, D) {
        const x = f.x, y = f.y, d = f.face;
        const col = f.flash > 0 ? "#ffffff" : f.frz > 0 ? "#7dd3fc" : f.color;
        const fy = floorAt(D, f), hgt = Math.max(0, fy - y);
        let s = '<ellipse cx="' + x.toFixed(1) + '" cy="' + (fy + 7).toFixed(1) + '" rx="' + Math.max(6, 14 - hgt * 0.05).toFixed(1) + '" ry="4" fill="#00000066"/>';
        if (f.ko) {
            s += '<g stroke="' + col + '" stroke-width="3" fill="none" stroke-linecap="round" opacity="0.9">';
            s += '<circle cx="' + (x - d * 24).toFixed(1) + '" cy="' + (y - 9).toFixed(1) + '" r="8" fill="#0a0d16"/>';
            s += '<path d="M' + (x - d * 16).toFixed(1) + " " + (y - 8).toFixed(1) + "H" + (x + d * 10).toFixed(1) +
                "M" + (x + d * 10).toFixed(1) + " " + (y - 8).toFixed(1) + "l" + d * 12 + " -5M" + (x + d * 10).toFixed(1) + " " + (y - 8).toFixed(1) + "l" + d * 10 + " 4M" +
                (x - d * 6).toFixed(1) + " " + (y - 8).toFixed(1) + "l" + -d * 8 + " -8M" + (x - d * 2).toFixed(1) + " " + (y - 8).toFixed(1) + "l" + -d * 4 + ' 6"/>';
            s += "</g>";
            const a = D.t * 4;
            s += '<circle cx="' + (x - d * 24 + Math.cos(a) * 12).toFixed(1) + '" cy="' + (y - 26 + Math.sin(a) * 4).toFixed(1) + '" r="2" fill="#fde047"/>';
            return s;
        }
        const pin = D.pIn[i] || {};
        const moving = (pin.l || pin.r) && !f.blk && f.onG;
        const bob = f.onG && !moving && !f.atk ? Math.sin(D.t * 3 + i * 2) * 1.3 : 0;
        const hy = y - 62 + bob, sy = y - 54 + bob, ay = y - 46 + bob, hip = y - 28 + bob;
        const X = x.toFixed(1);
        s += '<g stroke="' + col + '" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round">';
        s += '<circle cx="' + X + '" cy="' + hy.toFixed(1) + '" r="8" fill="#0a0d16"/>';
        s += '<circle cx="' + (x + d * 3.5).toFixed(1) + '" cy="' + (hy - 1).toFixed(1) + '" r="1.6" fill="' + col + '" stroke="none"/>';
        s += '<path d="M' + X + " " + sy.toFixed(1) + "V" + hip.toFixed(1) + '"/>';
        let legs;
        if (!f.onG) {
            legs = "M" + X + " " + hip.toFixed(1) + "l-8 12l7 4M" + X + " " + hip.toFixed(1) + "l9 11l-6 5";
        } else if (f.atk && f.atk.kind === "kick") {
            const m = MOVES.kick, p = clamp((f.atk.t - m.wind) / m.act, 0, 1), ext = Math.sin(p * Math.PI);
            legs = "M" + X + " " + hip.toFixed(1) + "l" + -d * 5 + " 28M" + X + " " + hip.toFixed(1) + "l" + (d * (10 + 24 * ext)).toFixed(1) + " " + (-2 - 6 * ext).toFixed(1);
        } else {
            const sw = moving ? Math.sin(f.walk * 12) * 7 : 0;
            legs = "M" + X + " " + hip.toFixed(1) + "l" + (-7 + sw).toFixed(1) + " 28M" + X + " " + hip.toFixed(1) + "l" + (7 - sw).toFixed(1) + " 28";
        }
        s += '<path d="' + legs + '"/>';
        if (f.blk) {
            s += '<path d="M' + X + " " + ay.toFixed(1) + "l" + d * 10 + " -8M" + X + " " + ay.toFixed(1) + "l" + d * 14 + " 3l" + d * 2 + ' -12"/>';
            s += '<path d="M' + (x + d * 19).toFixed(1) + " " + (ay - 16).toFixed(1) + "q" + d * 9 + ' 14 0 28" stroke="#60a5fa" opacity="0.85"/>';
        } else if (f.atk && f.atk.kind === "punch") {
            const m = MOVES.punch, p = clamp((f.atk.t - m.wind) / m.act, 0, 1), ext = Math.sin(p * Math.PI);
            s += '<path d="M' + X + " " + ay.toFixed(1) + "l" + -d * 8 + " 10M" + X + " " + ay.toFixed(1) + "l" + (d * (8 + 22 * ext)).toFixed(1) + ' -2"/>';
        } else if (f.dash > 0) {
            s += '<path d="M' + X + " " + ay.toFixed(1) + "l" + -d * 14 + " 6M" + X + " " + ay.toFixed(1) + "l" + -d * 12 + ' 10"/>';
        } else if (f.spPose > 0) {
            s += '<path d="M' + X + " " + ay.toFixed(1) + "l" + d * 20 + " -6M" + X + " " + ay.toFixed(1) + "l" + d * 18 + ' 5"/>';
        } else {
            const swA = moving ? Math.sin(f.walk * 12) * 4 : 0;
            s += '<path d="M' + X + " " + ay.toFixed(1) + "l" + (-d * 9 + swA).toFixed(1) + " 12M" + X + " " + ay.toFixed(1) + "l" + (d * 9 - swA).toFixed(1) + ' 12"/>';
        }
        s += "</g>";
        if (f.frz > 0)
            s += '<rect x="' + (x - 14).toFixed(1) + '" y="' + (y - 74).toFixed(1) + '" width="28" height="76" rx="6" fill="#7dd3fc" opacity="0.22" stroke="#bae6fd" stroke-width="1"/>';
        if (f.lock > 0 && D.phase === "fight")
            s += '<text x="' + (x - 6).toFixed(1) + '" y="' + (hy - 14).toFixed(1) + '" font-size="12">&#128164;</text>';
        if (i === mySlot() && (D.phase === "fight" || D.phase === "intro")) {
            s += '<path d="M' + X + " " + (hy - 18).toFixed(1) + 'l-5 -8h10z" fill="#34d399"/>';
            s += '<text x="' + X + '" y="' + (hy - 30).toFixed(1) + '" text-anchor="middle" font-size="9" font-weight="700" fill="#34d399">KAMU</text>';
        }
        return s;
    }
    function projectilesSvg(D) {
        let s = "";
        for (const p of D.pr) {
            const X = p.x.toFixed(1), Y = p.y.toFixed(1), sg = Math.sign(p.vx) || 1;
            if (p.kind === "blaze") {
                s += '<circle cx="' + (p.x - sg * 12).toFixed(1) + '" cy="' + Y + '" r="5" fill="#fb923c" opacity="0.5"/>';
                s += '<circle cx="' + X + '" cy="' + Y + '" r="8" fill="#fdba74"/><circle cx="' + X + '" cy="' + Y + '" r="4" fill="#fff7ed"/>';
            } else {
                s += '<circle cx="' + X + '" cy="' + Y + '" r="9" fill="#bae6fd" opacity="0.5"/><circle cx="' + X + '" cy="' + Y + '" r="5" fill="#7dd3fc"/>';
                s += '<path d="M' + (p.x - 8).toFixed(1) + " " + Y + "h16M" + X + " " + (p.y - 8).toFixed(1) + 'v16" stroke="#e0f2fe" stroke-width="1.5"/>';
            }
        }
        return s;
    }
    function offscreenSvg(D) {
        const op = D.f[1 - mySlot()];
        if (!op || op.ko) return "";
        const sx = op.x - cam.x, y = clamp(op.y - 70, 56, 300);
        const al = (0.55 + 0.35 * Math.sin(D.t * 6)).toFixed(2);
        if (sx < -8) return '<path d="M16 ' + y.toFixed(1) + 'l12 -8v16z" fill="' + op.color + '" opacity="' + al + '"/>';
        if (sx > VW + 8) return '<path d="M' + (VW - 16) + " " + y.toFixed(1) + 'l-12 -8v16z" fill="' + op.color + '" opacity="' + al + '"/>';
        return "";
    }
    function drawSvg(D) {
        const shx = (Math.random() * 2 - 1) * cam.shake, shy = (Math.random() * 2 - 1) * cam.shake * 0.6;
        gFar.innerHTML = '<g transform="translate(' + (-cam.x * 0.18).toFixed(1) + ',0)">' + scenery.far + "</g>";
        gMid.innerHTML = '<g transform="translate(' + (-cam.x * 0.45).toFixed(1) + ',0)">' + scenery.mid + "</g>";
        let w = '<g transform="translate(' + (-cam.x + shx).toFixed(1) + "," + shy.toFixed(1) + ')">';
        w += '<rect x="0" y="' + GROUND + '" width="' + D.worldW + '" height="' + (VH - GROUND) + '" fill="#10162b"/>';
        w += '<line x1="0" y1="' + GROUND + '" x2="' + D.worldW + '" y2="' + GROUND + '" stroke="#31406e" stroke-width="2"/>';
        w += scenery.ground;
        w += '<rect x="10" y="' + (GROUND - 90) + '" width="4" height="90" rx="2" fill="#31406e"/>';
        w += '<rect x="' + (D.worldW - 14) + '" y="' + (GROUND - 90) + '" width="4" height="90" rx="2" fill="#31406e"/>';
        for (const p of D.plats) {
            w += '<rect x="' + p.x + '" y="' + p.y + '" width="' + p.w + '" height="10" rx="5" fill="#232c44"/>';
            w += '<rect x="' + p.x + '" y="' + p.y + '" width="' + p.w + '" height="3" rx="1.5" fill="#3d4c78"/>';
        }
        const me = mySlot();
        w += fighterSvg(D.f[1 - me], 1 - me, D);
        w += fighterSvg(D.f[me], me, D);
        w += projectilesSvg(D);
        w += partsSvg();
        w += "</g>";
        gWorld.innerHTML = w;
        gFx.innerHTML = offscreenSvg(D);
    }

    /* ---------- HUD / overlay / banner ---------- */
    const heroBtns = Array.from(root.querySelectorAll("[data-hero]"));
    const diffBtns = Array.from(root.querySelectorAll("[data-diff]"));
    const cheatBoxes = Array.from(root.querySelectorAll("[data-cheat]"));
    const healBtn = root.querySelector('[data-act="heal"]');
    const winBtn = root.querySelector('[data-act="winround"]');

    function updateHud(D) {
        if (!D) { el.status.textContent = online && !isHost ? "Menunggu host…" : "Siap"; return; }
        const me = mySlot();
        for (let i = 0; i < 2; i++) {
            const f = D.f[i];
            el.n[i].textContent = f.name;
            el.n[i].style.color = f.color;
            el.tag[i].hidden = i !== me;
            const pct = Math.max(0, (100 * f.hp) / f.maxHp).toFixed(1) + "%";
            el.h[i].style.width = pct;
            el.g[i].style.width = pct;
            el.s[i].style.width = (f.spMax > 0 ? 100 * (1 - f.sp / f.spMax) : 100).toFixed(1) + "%";
            el.spw[i].classList.toggle("sf-ready", f.sp <= 0);
        }
        el.timer.textContent = Math.max(0, Math.ceil(D.timer));
        el.roundlab.textContent = "RONDE " + D.round;
        el.p[0].className = D.wins[0] > 0 ? "sf-w0" : "";
        el.p[1].className = D.wins[0] > 1 ? "sf-w0" : "";
        el.q[0].className = D.wins[1] > 0 ? "sf-w1" : "";
        el.q[1].className = D.wins[1] > 1 ? "sf-w1" : "";
        const st = {
            menu: "Pilih jagoan", intro: "Bersiap…",
            fight: vsBot ? "vs Bot • " + DIFFS[clamp(S ? S.diff : 1, 0, 2)].name : "Online • Live",
            ko: "K.O.!", roundend: "Jeda ronde", matchend: "Selesai",
        };
        el.status.textContent = st[D.phase] || "Siap";
        const pbtn = root.querySelector("[data-pause]");
        if (pbtn) {
            const label = pbtn.querySelector(".gui-btn-label");
            if (label) label.textContent = pausePaused ? "Resume" : "Pause";
            pbtn.setAttribute("aria-label", pausePaused ? "Resume" : "Pause");
            pbtn.title = pausePaused ? "Resume (P)" : "Pause (P)";
            pbtn.disabled = !vsBot;
        }
        const rbtn = root.querySelector("[data-restart]");
        if (rbtn) rbtn.disabled = !vsBot;
    }
    function updateOverlays(D) {
        const menu = !!D && D.phase === "menu";
        const blocked = cheatOpen || helpOpen;
        el.ovMenu.hidden = !menu || blocked || pausePaused;
        el.ovWait.hidden = !(online && !isHost && !snap) || blocked;
        el.ovEnd.hidden = !D || D.phase !== "matchend" || blocked || pausePaused;
        el.ovHelp.hidden = !helpOpen;
        el.ovPause.hidden = !pausePaused || !vsBot || blocked;
        el.ovCheats.hidden = !cheatOpen || helpOpen;
        if (menu) {
            el.start.hidden = online && !isHost;
            el.diffwrap.hidden = online;
            el.menunote.textContent = online
                ? (isHost ? "Posisi kiri/kanan diacak saat mulai. Tamu memilih jagoannya sendiri." : "Pilih jagoanmu — host yang memulai duel. Posimu diacak otomatis.")
                : "Tip: tahan SERANG untuk combo otomatis.";
            const cur = isHost && S ? S.heroes[mySlot()] : selHero;
            for (const b of heroBtns) b.classList.toggle("sf-sel", Number(b.dataset.hero) === cur);
            for (const b of diffBtns) b.classList.toggle("sf-sel", Number(b.dataset.diff) === (S ? S.diff : selDiff));
        }
        if (D && D.phase === "matchend") {
            const win = D.matchWinner === mySlot();
            el.mtitle.textContent = win ? "Juara!" : "Kalah…";
            el.mtitle.style.color = win ? "#34d399" : "#f87171";
            el.mmsg.textContent = D.names[D.matchWinner] + " menang " + D.wins[D.matchWinner] + "-" + D.wins[1 - D.matchWinner] + ". Arena & giliran pertama akan diacak ulang.";
            el.hostonly.hidden = online && !isHost;
        }
        el.cheatbadge.hidden = !(cheats.god || cheats.onehit || cheats.nocd || cheats.speed || cheats.botoff);
        el.cheatnote.textContent = online ? "Nonaktif saat online (fair play)." : "Cheat hanya memengaruhi kamu, bukan bot.";
        for (const c of cheatBoxes) c.disabled = online;
        healBtn.disabled = online;
        winBtn.disabled = online;
        el.wins.textContent = totalWins;
    }
    function updateBanner(D) {
        const b = D ? D.banner : "";
        el.banner.hidden = !b;
        if (b && b !== lastBanner) {
            el.btext.textContent = b;
            el.bsub.textContent = (D && D.sub) || "";
            el.banner.classList.remove("sf-pop");
            void el.banner.offsetWidth;
            el.banner.classList.add("sf-pop");
        } else if (b) {
            el.bsub.textContent = (D && D.sub) || "";
        }
        lastBanner = b;
    }
    function renderFrame(dt) {
        const D = getDisplay();
        if (pausePaused && (!D || D.phase === "menu" || D.phase === "matchend")) pausePaused = false;
        updateHud(D);
        updateOverlays(D);
        updateBanner(D);
        flashT = Math.max(0, flashT - dt);
        el.flash.style.opacity = flashT.toFixed(2);
        if (!D) return;
        buildScenery(D);
        updateCam(D, dt);
        updateParts(dt);
        drawSvg(D);
        if (D.phase === "matchend") {
            if (!matchCounted && D.matchWinner === mySlot()) {
                matchCounted = true;
                totalWins++;
                try { localStorage.setItem(META.bestKey, String(totalWins)); } catch (e) { }
            }
        } else matchCounted = false;
    }

    /* ---------- start & destroy ---------- */
    renderFrame(0);
    raf = requestAnimationFrame(frame);

    return {
        destroy() {
            if (raf) { cancelAnimationFrame(raf); raf = null; }
            document.removeEventListener("keydown", onKeyDown);
            document.removeEventListener("keyup", onKeyUp);
            window.removeEventListener("pointerup", onWinUp);
            board.removeEventListener("pointerdown", onBoardDown);
            board.removeEventListener("contextmenu", onCtx);
            root.removeEventListener("click", handleClick);
            root.removeEventListener("change", handleChange);
            for (const u of unsubs) { try { u(); } catch (e) { } }
            removeGameStyle(META.id);
        },
    };
}
/* ==== GAME: stickman-ninja.js ==== */
import { iconSVG } from "../JS/icons.js";
import { createGameShell } from "../JS/game-ui.js";
/*
  Stickman Ninja — realtime 2D side-scrolling stealth race.
  Template: export META + mount(root, context). Regenerate manifest:
  node tools/build-games-manifest.mjs
*/

export const META = {
    id: "stickman-ninja", // harus sama dengan nama file tanpa .js
    name: "Stickman Ninja",
    category: "action",
    catLabel: "Action",
    desc: "Menyelinap side-scroll: ambil gulungan, hindari penjaga, capai gerbang. Solo, vs bot, atau balapan online.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="17" cy="13" r="5"/><path d="M12 12l-6 2 6 3"/><path d="M17 18v14"/><path d="M17 22l-8 6M17 22l8 7"/><path d="M17 32l-5 10M17 32l5 10"/><path d="M25 31L39 17" stroke="#f87171"/></svg>',
    bg: ["#3730a3", "#1e1b4b"],
    bestKey: "stickmanNinjaBest",
};

export function mount(root, context = {}) {
    const { mode = "ai", room = null, playerName = "Player", onExit = () => { } } = context;
    const online = mode === "room" && Boolean(room);
    const isHost = !online || Boolean(room.isHost);

    /* ================= konstanta ================= */
    const VW = 960, VH = 440, GY = 380;
    const GRAV = 1500, JUMP = 560, DJUMP = 520, SPD = 232, PRW = 8;
    const GAD_MAX = { smoke: 2, stone: 3 };
    const ALARM_MAX = 3, HEADSTART = 0.9, COUNT_T = 3.4;
    const SEAT_COL = ["#22d3ee", "#fb7185"];
    const SEAT_NAME = ["Ninja Biru", "Ninja Merah"];
    const BEST_KEY = "stickmanNinjaBest_v2";
    const CAMPAIGN_KEY = "stickmanNinjaCampaign_v1";
    const MAX_PREDEF = 100;

    /* 100 handcrafted predefined stealth-stage levels (static, in-file).
       Shape: { id, seed, w, guards, gSpd:[min,max], lamps, bush, gap, crate, coin, target:{time,alarms,coins} }
       Objective: ambil gulungan lalu capai gerbang. Target = par waktu/alarm/koin.
       Level 101+ uses deterministic generator from level number. */
    const LEVELS = [
      { id:1, seed:2654435761, w:2240, guards:2, gSpd:[36,57], lamps:590, bush:0.9, gap:0.08, crate:0.3, coin:1.1, target:{time:120, alarms:3, coins:3} },
      { id:2, seed:1013904226, w:2298, guards:2, gSpd:[38,62], lamps:577, bush:0.9, gap:0.08, crate:0.3, coin:1.1, target:{time:119, alarms:3, coins:3} },
      { id:3, seed:3668339987, w:2356, guards:2, gSpd:[35,62], lamps:565, bush:0.89, gap:0.08, crate:0.31, coin:1.09, target:{time:119, alarms:3, coins:3} },
      { id:4, seed:2027808452, w:2415, guards:2, gSpd:[37,55], lamps:552, bush:0.89, gap:0.09, crate:0.36, coin:1.09, target:{time:118, alarms:3, coins:3} },
      { id:5, seed:387276917, w:2273, guards:2, gSpd:[39,60], lamps:539, bush:0.88, gap:0.09, crate:0.31, coin:1.09, target:{time:118, alarms:3, coins:1} },
      { id:6, seed:3041712678, w:2331, guards:3, gSpd:[36,60], lamps:527, bush:0.88, gap:0.12, crate:0.32, coin:1.08, target:{time:117, alarms:3, coins:3} },
      { id:7, seed:1401181143, w:2389, guards:3, gSpd:[38,65], lamps:584, bush:0.87, gap:0.09, crate:0.32, coin:1.08, target:{time:117, alarms:3, coins:3} },
      { id:8, seed:4055616904, w:2447, guards:3, gSpd:[40,58], lamps:572, bush:0.87, gap:0.1, crate:0.37, coin:1.08, target:{time:116, alarms:3, coins:4} },
      { id:9, seed:2415085369, w:2505, guards:3, gSpd:[36,57], lamps:559, bush:0.86, gap:0.1, crate:0.32, coin:1.07, target:{time:116, alarms:3, coins:4} },
      { id:10, seed:774553834, w:2364, guards:3, gSpd:[39,63], lamps:546, bush:0.94, gap:0.1, crate:0.33, coin:1.07, target:{time:115, alarms:3, coins:2} },
      { id:11, seed:3428989595, w:2422, guards:3, gSpd:[41,68], lamps:534, bush:0.85, gap:0.1, crate:0.33, coin:1.06, target:{time:114, alarms:3, coins:4} },
      { id:12, seed:1788458060, w:2480, guards:3, gSpd:[37,55], lamps:521, bush:0.85, gap:0.13, crate:0.38, coin:1.06, target:{time:114, alarms:3, coins:4} },
      { id:13, seed:147926525, w:2538, guards:3, gSpd:[40,61], lamps:508, bush:0.85, gap:0.11, crate:0.34, coin:1.06, target:{time:113, alarms:3, coins:4} },
      { id:14, seed:2802362286, w:2596, guards:3, gSpd:[42,66], lamps:566, bush:0.84, gap:0.11, crate:0.34, coin:1.05, target:{time:113, alarms:3, coins:4} },
      { id:15, seed:1161830751, w:2455, guards:3, gSpd:[38,65], lamps:553, bush:0.84, gap:0.11, crate:0.34, coin:1.05, target:{time:112, alarms:3, coins:2} },
      { id:16, seed:3816266512, w:2513, guards:4, gSpd:[41,59], lamps:541, bush:0.83, gap:0.11, crate:0.4, coin:1.05, target:{time:112, alarms:3, coins:4} },
      { id:17, seed:2175734977, w:2571, guards:4, gSpd:[43,64], lamps:528, bush:0.83, gap:0.12, crate:0.35, coin:1.04, target:{time:111, alarms:3, coins:4} },
      { id:18, seed:535203442, w:2629, guards:4, gSpd:[39,63], lamps:515, bush:0.82, gap:0.15, crate:0.35, coin:1.04, target:{time:111, alarms:3, coins:4} },
      { id:19, seed:3189639203, w:2687, guards:4, gSpd:[41,68], lamps:503, bush:0.82, gap:0.12, crate:0.35, coin:1.04, target:{time:110, alarms:3, coins:4} },
      { id:20, seed:1549107668, w:2545, guards:4, gSpd:[44,62], lamps:490, bush:0.89, gap:0.12, crate:0.41, coin:1.03, target:{time:109, alarms:3, coins:3} },
      { id:21, seed:4203543429, w:2604, guards:4, gSpd:[40,61], lamps:547, bush:0.81, gap:0.12, crate:0.36, coin:1.03, target:{time:109, alarms:2, coins:5} },
      { id:22, seed:2563011894, w:2662, guards:4, gSpd:[42,66], lamps:535, bush:0.8, gap:0.13, crate:0.36, coin:1.03, target:{time:108, alarms:2, coins:5} },
      { id:23, seed:922480359, w:2720, guards:4, gSpd:[45,72], lamps:522, bush:0.8, gap:0.13, crate:0.37, coin:1.02, target:{time:108, alarms:2, coins:5} },
      { id:24, seed:3576916120, w:2778, guards:4, gSpd:[41,59], lamps:510, bush:0.8, gap:0.16, crate:0.42, coin:1.02, target:{time:107, alarms:2, coins:5} },
      { id:25, seed:1936384585, w:2636, guards:4, gSpd:[43,64], lamps:497, bush:0.79, gap:0.13, crate:0.37, coin:1.02, target:{time:107, alarms:2, coins:3} },
      { id:26, seed:295853050, w:2695, guards:4, gSpd:[46,70], lamps:484, bush:0.79, gap:0.14, crate:0.38, coin:1.01, target:{time:106, alarms:2, coins:5} },
      { id:27, seed:2950288811, w:2753, guards:4, gSpd:[42,69], lamps:472, bush:0.78, gap:0.14, crate:0.38, coin:1.01, target:{time:106, alarms:2, coins:5} },
      { id:28, seed:1309757276, w:2811, guards:4, gSpd:[44,62], lamps:529, bush:0.78, gap:0.14, crate:0.43, coin:1, target:{time:105, alarms:2, coins:5} },
      { id:29, seed:3964193037, w:2869, guards:4, gSpd:[46,67], lamps:516, bush:0.77, gap:0.14, crate:0.38, coin:1, target:{time:104, alarms:2, coins:5} },
      { id:30, seed:2323661502, w:2727, guards:4, gSpd:[43,67], lamps:504, bush:0.85, gap:0.17, crate:0.39, coin:1, target:{time:104, alarms:2, coins:3} },
      { id:31, seed:683129967, w:2785, guards:5, gSpd:[45,72], lamps:491, bush:0.76, gap:0.15, crate:0.39, coin:0.99, target:{time:103, alarms:2, coins:5} },
      { id:32, seed:3337565728, w:2844, guards:5, gSpd:[47,65], lamps:479, bush:0.76, gap:0.15, crate:0.44, coin:0.99, target:{time:103, alarms:2, coins:6} },
      { id:33, seed:1697034193, w:2902, guards:5, gSpd:[44,65], lamps:466, bush:0.75, gap:0.15, crate:0.4, coin:0.99, target:{time:102, alarms:2, coins:6} },
      { id:34, seed:56502658, w:2960, guards:5, gSpd:[46,70], lamps:453, bush:0.75, gap:0.15, crate:0.4, coin:0.98, target:{time:102, alarms:2, coins:6} },
      { id:35, seed:2710938419, w:2818, guards:5, gSpd:[48,75], lamps:511, bush:0.75, gap:0.16, crate:0.4, coin:0.98, target:{time:101, alarms:2, coins:4} },
      { id:36, seed:1070406884, w:2876, guards:5, gSpd:[45,63], lamps:498, bush:0.74, gap:0.19, crate:0.46, coin:0.98, target:{time:101, alarms:2, coins:6} },
      { id:37, seed:3724842645, w:2935, guards:5, gSpd:[47,68], lamps:485, bush:0.74, gap:0.16, crate:0.41, coin:0.97, target:{time:100, alarms:2, coins:6} },
      { id:38, seed:2084311110, w:2993, guards:5, gSpd:[49,73], lamps:473, bush:0.73, gap:0.16, crate:0.41, coin:0.97, target:{time:99, alarms:2, coins:6} },
      { id:39, seed:443779575, w:3051, guards:5, gSpd:[46,73], lamps:460, bush:0.73, gap:0.16, crate:0.42, coin:0.97, target:{time:99, alarms:2, coins:6} },
      { id:40, seed:3098215336, w:2909, guards:5, gSpd:[48,66], lamps:448, bush:0.8, gap:0.17, crate:0.47, coin:0.96, target:{time:98, alarms:2, coins:4} },
      { id:41, seed:1457683801, w:2967, guards:5, gSpd:[50,71], lamps:435, bush:0.72, gap:0.17, crate:0.42, coin:0.96, target:{time:98, alarms:2, coins:6} },
      { id:42, seed:4112119562, w:3025, guards:5, gSpd:[46,70], lamps:492, bush:0.71, gap:0.2, crate:0.42, coin:0.96, target:{time:97, alarms:2, coins:6} },
      { id:43, seed:2471588027, w:3084, guards:5, gSpd:[49,76], lamps:480, bush:0.71, gap:0.17, crate:0.43, coin:0.95, target:{time:97, alarms:2, coins:6} },
      { id:44, seed:831056492, w:3142, guards:5, gSpd:[51,69], lamps:467, bush:0.7, gap:0.18, crate:0.48, coin:0.95, target:{time:96, alarms:2, coins:6} },
      { id:45, seed:3485492253, w:3000, guards:5, gSpd:[47,68], lamps:454, bush:0.7, gap:0.18, crate:0.43, coin:0.94, target:{time:96, alarms:2, coins:5} },
      { id:46, seed:1844960718, w:3058, guards:5, gSpd:[50,74], lamps:442, bush:0.7, gap:0.18, crate:0.44, coin:0.94, target:{time:95, alarms:2, coins:7} },
      { id:47, seed:204429183, w:3116, guards:5, gSpd:[52,79], lamps:429, bush:0.69, gap:0.18, crate:0.44, coin:0.94, target:{time:94, alarms:2, coins:7} },
      { id:48, seed:2858864944, w:3175, guards:5, gSpd:[48,66], lamps:417, bush:0.69, gap:0.21, crate:0.49, coin:0.93, target:{time:94, alarms:2, coins:7} },
      { id:49, seed:1218333409, w:3233, guards:5, gSpd:[51,72], lamps:474, bush:0.68, gap:0.19, crate:0.45, coin:0.93, target:{time:93, alarms:2, coins:7} },
      { id:50, seed:3872769170, w:3091, guards:5, gSpd:[53,77], lamps:461, bush:0.76, gap:0.19, crate:0.45, coin:0.93, target:{time:93, alarms:2, coins:5} },
      { id:51, seed:2232237635, w:3149, guards:5, gSpd:[49,76], lamps:449, bush:0.67, gap:0.19, crate:0.45, coin:0.92, target:{time:92, alarms:2, coins:7} },
      { id:52, seed:591706100, w:3207, guards:5, gSpd:[51,69], lamps:436, bush:0.67, gap:0.19, crate:0.5, coin:0.92, target:{time:92, alarms:2, coins:7} },
      { id:53, seed:3246141861, w:3265, guards:5, gSpd:[54,75], lamps:423, bush:0.66, gap:0.2, crate:0.46, coin:0.92, target:{time:91, alarms:2, coins:7} },
      { id:54, seed:1605610326, w:3324, guards:5, gSpd:[50,74], lamps:411, bush:0.66, gap:0.23, crate:0.46, coin:0.91, target:{time:91, alarms:2, coins:7} },
      { id:55, seed:4260046087, w:3182, guards:5, gSpd:[52,79], lamps:398, bush:0.65, gap:0.2, crate:0.46, coin:0.91, target:{time:90, alarms:2, coins:5} },
      { id:56, seed:2619514552, w:3240, guards:6, gSpd:[55,73], lamps:456, bush:0.65, gap:0.2, crate:0.52, coin:0.91, target:{time:99, alarms:2, coins:7} },
      { id:57, seed:978983017, w:3298, guards:6, gSpd:[51,72], lamps:443, bush:0.65, gap:0.2, crate:0.47, coin:0.9, target:{time:99, alarms:2, coins:8} },
      { id:58, seed:3633418778, w:3356, guards:6, gSpd:[53,77], lamps:430, bush:0.64, gap:0.21, crate:0.47, coin:0.9, target:{time:98, alarms:2, coins:8} },
      { id:59, seed:1992887243, w:3415, guards:6, gSpd:[56,83], lamps:418, bush:0.64, gap:0.21, crate:0.48, coin:0.89, target:{time:98, alarms:2, coins:8} },
      { id:60, seed:352355708, w:3273, guards:6, gSpd:[52,70], lamps:405, bush:0.71, gap:0.24, crate:0.53, coin:0.89, target:{time:97, alarms:2, coins:6} },
      { id:61, seed:3006791469, w:3331, guards:6, gSpd:[54,75], lamps:392, bush:0.63, gap:0.21, crate:0.48, coin:0.89, target:{time:97, alarms:2, coins:8} },
      { id:62, seed:1366259934, w:3389, guards:6, gSpd:[56,80], lamps:380, bush:0.62, gap:0.22, crate:0.48, coin:0.88, target:{time:96, alarms:2, coins:8} },
      { id:63, seed:4020695695, w:3447, guards:6, gSpd:[53,80], lamps:437, bush:0.62, gap:0.22, crate:0.49, coin:0.88, target:{time:96, alarms:2, coins:8} },
      { id:64, seed:2380164160, w:3505, guards:6, gSpd:[55,73], lamps:425, bush:0.61, gap:0.22, crate:0.54, coin:0.88, target:{time:95, alarms:2, coins:8} },
      { id:65, seed:739632625, w:3364, guards:6, gSpd:[57,78], lamps:412, bush:0.61, gap:0.22, crate:0.49, coin:0.87, target:{time:94, alarms:2, coins:6} },
      { id:66, seed:3394068386, w:3422, guards:6, gSpd:[54,78], lamps:399, bush:0.6, gap:0.25, crate:0.5, coin:0.87, target:{time:94, alarms:2, coins:8} },
      { id:67, seed:1753536851, w:3480, guards:6, gSpd:[56,83], lamps:387, bush:0.6, gap:0.23, crate:0.5, coin:0.87, target:{time:93, alarms:2, coins:8} },
      { id:68, seed:113005316, w:3538, guards:6, gSpd:[58,76], lamps:374, bush:0.6, gap:0.23, crate:0.55, coin:0.86, target:{time:93, alarms:2, coins:8} },
      { id:69, seed:2767441077, w:3596, guards:6, gSpd:[55,76], lamps:361, bush:0.59, gap:0.23, crate:0.51, coin:0.86, target:{time:92, alarms:2, coins:8} },
      { id:70, seed:1126909542, w:3455, guards:6, gSpd:[57,81], lamps:419, bush:0.67, gap:0.23, crate:0.51, coin:0.86, target:{time:92, alarms:2, coins:7} },
      { id:71, seed:3781345303, w:3513, guards:6, gSpd:[59,86], lamps:406, bush:0.58, gap:0.24, crate:0.51, coin:0.85, target:{time:91, alarms:2, coins:9} },
      { id:72, seed:2140813768, w:3571, guards:6, gSpd:[56,74], lamps:394, bush:0.58, gap:0.27, crate:0.57, coin:0.85, target:{time:91, alarms:2, coins:9} },
      { id:73, seed:500282233, w:3629, guards:6, gSpd:[58,79], lamps:381, bush:0.57, gap:0.24, crate:0.52, coin:0.85, target:{time:90, alarms:2, coins:9} },
      { id:74, seed:3154717994, w:3687, guards:6, gSpd:[60,84], lamps:368, bush:0.57, gap:0.24, crate:0.52, coin:0.84, target:{time:89, alarms:2, coins:9} },
      { id:75, seed:1514186459, w:3545, guards:6, gSpd:[56,83], lamps:356, bush:0.56, gap:0.24, crate:0.52, coin:0.84, target:{time:89, alarms:2, coins:7} },
      { id:76, seed:4168622220, w:3604, guards:6, gSpd:[59,77], lamps:343, bush:0.56, gap:0.25, crate:0.58, coin:0.83, target:{time:88, alarms:2, coins:9} },
      { id:77, seed:2528090685, w:3662, guards:6, gSpd:[61,82], lamps:400, bush:0.55, gap:0.25, crate:0.53, coin:0.83, target:{time:88, alarms:2, coins:9} },
      { id:78, seed:887559150, w:3720, guards:6, gSpd:[57,81], lamps:388, bush:0.55, gap:0.28, crate:0.53, coin:0.83, target:{time:87, alarms:2, coins:9} },
      { id:79, seed:3541994911, w:3778, guards:6, gSpd:[60,87], lamps:375, bush:0.55, gap:0.25, crate:0.54, coin:0.82, target:{time:87, alarms:2, coins:9} },
      { id:80, seed:1901463376, w:3636, guards:6, gSpd:[62,80], lamps:363, bush:0.62, gap:0.26, crate:0.59, coin:0.82, target:{time:86, alarms:2, coins:7} },
      { id:81, seed:260931841, w:3695, guards:7, gSpd:[58,79], lamps:350, bush:0.54, gap:0.26, crate:0.54, coin:0.82, target:{time:86, alarms:2, coins:9} },
      { id:82, seed:2915367602, w:3753, guards:7, gSpd:[61,85], lamps:337, bush:0.53, gap:0.26, crate:0.55, coin:0.81, target:{time:85, alarms:2, coins:10} },
      { id:83, seed:1274836067, w:3811, guards:7, gSpd:[63,90], lamps:325, bush:0.53, gap:0.26, crate:0.55, coin:0.81, target:{time:84, alarms:2, coins:10} },
      { id:84, seed:3929271828, w:3869, guards:7, gSpd:[59,77], lamps:382, bush:0.52, gap:0.29, crate:0.6, coin:0.81, target:{time:84, alarms:2, coins:10} },
      { id:85, seed:2288740293, w:3727, guards:7, gSpd:[61,82], lamps:369, bush:0.52, gap:0.27, crate:0.55, coin:0.8, target:{time:83, alarms:2, coins:8} },
      { id:86, seed:648208758, w:3785, guards:7, gSpd:[64,88], lamps:357, bush:0.51, gap:0.27, crate:0.56, coin:0.8, target:{time:83, alarms:2, coins:10} },
      { id:87, seed:3302644519, w:3844, guards:7, gSpd:[60,87], lamps:344, bush:0.51, gap:0.27, crate:0.56, coin:0.8, target:{time:82, alarms:2, coins:10} },
      { id:88, seed:1662112984, w:3902, guards:7, gSpd:[62,80], lamps:332, bush:0.5, gap:0.27, crate:0.61, coin:0.79, target:{time:82, alarms:2, coins:10} },
      { id:89, seed:21581449, w:3960, guards:7, gSpd:[65,86], lamps:319, bush:0.5, gap:0.28, crate:0.57, coin:0.79, target:{time:81, alarms:2, coins:10} },
      { id:90, seed:2676017210, w:3818, guards:7, gSpd:[61,85], lamps:306, bush:0.58, gap:0.31, crate:0.57, coin:0.79, target:{time:81, alarms:2, coins:8} },
      { id:91, seed:1035485675, w:3876, guards:7, gSpd:[63,90], lamps:364, bush:0.49, gap:0.28, crate:0.57, coin:0.78, target:{time:80, alarms:2, coins:10} },
      { id:92, seed:3689921436, w:3935, guards:7, gSpd:[66,84], lamps:351, bush:0.49, gap:0.28, crate:0.63, coin:0.78, target:{time:79, alarms:2, coins:10} },
      { id:93, seed:2049389901, w:3993, guards:7, gSpd:[62,83], lamps:338, bush:0.48, gap:0.28, crate:0.58, coin:0.77, target:{time:79, alarms:2, coins:10} },
      { id:94, seed:408858366, w:4051, guards:7, gSpd:[64,88], lamps:326, bush:0.48, gap:0.29, crate:0.58, coin:0.77, target:{time:78, alarms:2, coins:11} },
      { id:95, seed:3063294127, w:3909, guards:8, gSpd:[66,93], lamps:313, bush:0.47, gap:0.29, crate:0.58, coin:0.77, target:{time:78, alarms:2, coins:9} },
      { id:96, seed:1422762592, w:3967, guards:8, gSpd:[63,81], lamps:301, bush:0.47, gap:0.32, crate:0.64, coin:0.76, target:{time:77, alarms:2, coins:11} },
      { id:97, seed:4077198353, w:4025, guards:8, gSpd:[65,86], lamps:288, bush:0.46, gap:0.29, crate:0.59, coin:0.76, target:{time:77, alarms:2, coins:11} },
      { id:98, seed:2436666818, w:4084, guards:8, gSpd:[67,91], lamps:345, bush:0.46, gap:0.3, crate:0.59, coin:0.76, target:{time:76, alarms:2, coins:11} },
      { id:99, seed:796135283, w:4142, guards:8, gSpd:[64,91], lamps:333, bush:0.45, gap:0.3, crate:0.6, coin:0.75, target:{time:76, alarms:2, coins:11} },
      { id:100, seed:3450571044, w:4000, guards:8, gSpd:[66,84], lamps:320, bush:0.53, gap:0.3, crate:0.65, coin:0.75, target:{time:75, alarms:2, coins:9} },
    ];

    function getLevelDef(levelNum) {
        const n = Math.max(1, Math.floor(levelNum));
        if (n <= MAX_PREDEF) return LEVELS[n - 1];
        // 101+ endless: deterministic generator from level number
        const i = n;
        const t = Math.min(1, (i - 101) / 120); // ramps then caps
        const seed = ((i * 2654435761) ^ 0xA5A5A5A5) >>> 0;
        const w = Math.round(3400 + (i % 9) * 90 + Math.min(900, (i - 100) * 6));
        const guards = clamp(6 + Math.floor((i - 101) / 18), 6, 9);
        const spdMin = Math.round(52 + Math.min(28, (i - 101) * 0.35) + (i % 4) * 2);
        const spdMax = Math.round(spdMin + 20 + (i % 3) * 4);
        const lamps = Math.max(220, Math.round(420 - Math.min(160, (i - 101) * 1.5) - (i % 5) * 12));
        const bush = clamp(0.62 - Math.min(0.25, (i - 101) * 0.002) + ((i % 7 === 0) ? 0.08 : 0), 0.2, 0.75);
        const gap = clamp(0.18 + Math.min(0.14, (i - 101) * 0.0012) + ((i % 6 === 0) ? 0.03 : 0), 0.1, 0.35);
        const crate = clamp(0.42 + Math.min(0.2, (i - 101) * 0.0015) + ((i % 4 === 0) ? 0.04 : 0), 0.3, 0.7);
        const coin = clamp(0.9 - Math.min(0.25, (i - 101) * 0.002), 0.45, 1.0);
        const time = Math.max(55, Math.round(95 - Math.min(25, (i - 101) * 0.2)));
        const coins = Math.max(6, Math.round(8 + Math.min(8, (i - 101) * 0.08)));
        return { id:i, seed, w, guards, gSpd:[spdMin, spdMax], lamps, bush, gap, crate, coin, target:{time, alarms:2, coins}, endless:true };
    }

    const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
    const lerp = (a, b, t) => a + (b - a) * t;
    const dist = (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1);
    const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
    const sgn = (v) => (v > 0 ? 1 : v < 0 ? -1 : 0);

    function mulberry32(seed) {
        let s = seed >>> 0;
        return function () {
            s = (s + 0x6d2b79f5) >>> 0;
            let t = s;
            t = Math.imul(t ^ (t >>> 15), t | 1);
            t = (t + Math.imul(t ^ (t >>> 7), t | 61)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }
    const randomSeed = () => (Math.random() * 0xffffffff) >>> 0;

    /* segmen vs AABB (Liang-Barsky), kembalikan t masuk atau null */
    function rayRectT(x1, y1, x2, y2, r) {
        const dx = x2 - x1, dy = y2 - y1;
        let t0 = 0, t1 = 1;
        const p = [-dx, dx, -dy, dy];
        const q = [x1 - r[0], r[0] + r[2] - x1, y1 - r[1], r[1] + r[3] - y1];
        for (let i = 0; i < 4; i++) {
            if (p[i] === 0) { if (q[i] < 0) return null; }
            else {
                const t = q[i] / p[i];
                if (p[i] < 0) { if (t > t1) return null; if (t > t0) t0 = t; }
                else { if (t < t0) return null; if (t < t1) t1 = t; }
            }
        }
        return t0;
    }
    function rayCircleT(x1, y1, x2, y2, cx, cy, cr) {
        const dx = x2 - x1, dy = y2 - y1;
        const fx = x1 - cx, fy = y1 - cy;
        const a = dx * dx + dy * dy; if (a <= 0) return null;
        const b = 2 * (fx * dx + fy * dy), c = fx * fx + fy * fy - cr * cr;
        let disc = b * b - 4 * a * c; if (disc < 0) return null;
        disc = Math.sqrt(disc);
        const t = (-b - disc) / (2 * a);
        if (t >= 0 && t <= 1) return t;
        const t2 = (-b + disc) / (2 * a);
        return t2 >= 0 && t2 <= 1 ? 0 : null;
    }

    /* ================= generator level (deterministik + tervalidasi) ================= */
    function genCore(seed, def) {
        const r = mulberry32(seed);
        const W = Math.floor(def?.w || (2800 + r() * 1400));
        const gapChance = clamp(def?.gap ?? 0.22, 0.05, 0.35);
        const crateChance = clamp(def?.crate ?? 0.40, 0.2, 0.75);
        const grounds = [[0, 520]]; const crates = []; let x = 520;
        while (x < W - 560) {
            const feat = r();
            if (feat < gapChance) {
                x += 90 + r() * 60;                       // jurang <= 150 (lompat ganda aman)
                const seg = 280 + r() * 260;
                grounds.push([x, Math.min(x + seg, W - 380)]); x += seg;
            } else {
                const seg = 320 + r() * 260;
                const g0 = x, g1 = Math.min(x + seg, W - 380);
                grounds.push([g0, g1]); x = g1;
                if (feat < gapChance + crateChance && g1 - g0 > 240) {
                    const n = 1 + Math.floor(r() * 2);
                    for (let i = 0; i < n; i++) {
                        const cx = g0 + 90 + r() * (g1 - g0 - 200);
                        const h = 40 + r() * 56;              // peti <= 96 (lompat tunggal = 104)
                        let w = h > 56 ? 30 + r() * 16 : 50 + r() * 40;
                        if (h > 56) w = Math.min(w, 46);
                        crates.push([cx, GY - h, w, h]);
                    }
                }
            }
        }
        grounds.push([W - 380, W]);
        const merged = [grounds[0].slice()];
        for (let i = 1; i < grounds.length; i++) {
            const g = grounds[i], last = merged[merged.length - 1];
            if (g[0] <= last[1] + 1) last[1] = Math.max(last[1], g[1]);
            else merged.push(g.slice());
        }
        return { W, grounds: merged, crates };
    }
    const groundAt = (L, x) => L.grounds.some((g) => x >= g[0] && x <= g[1]);

    /* walker greedy: lari ke kanan, lompat rintangan/jurang, lompat ganda di jurang */
    function validateLevel(L) {
        let x = 70, y = GY, vy = 0, on = true, jumps = 0, t = 0, stuck = 0, lastx = x;
        const target = L.W - 300;
        while (t < 90) {
            const dt = 1 / 60; t += dt;
            const crateAhead = L.crates.some((c) => c[0] - 14 < x + 34 && x < c[0] + c[2] && c[1] < GY - 18);
            const gapAhead = !groundAt(L, x + 34);
            if (on && (crateAhead || gapAhead)) { vy = -JUMP; on = false; jumps = 1; }
            else if (!on && jumps === 1 && vy > 60 && !groundAt(L, x + 10)) { vy = -DJUMP; jumps = 2; }
            x += SPD * dt;
            for (const c of L.crates)
                if (c[0] - PRW < x && x < c[0] + c[2] + PRW && y > c[1] + 6) x = Math.min(x, c[0] - PRW);
            vy = Math.min(vy + GRAV * dt, 900);
            const prev = y; y += vy * dt; on = false;
            if (groundAt(L, x) && vy >= 0 && y >= GY && prev <= GY + 1) { y = GY; vy = 0; on = true; jumps = 0; }
            for (const c of L.crates)
                if (c[0] - PRW < x && x < c[0] + c[2] + PRW && vy >= 0 && prev <= c[1] + 1 && y >= c[1]) { y = c[1]; vy = 0; on = true; jumps = 0; }
            if (y > VH + 80) return false;
            if (x >= target) return true;
            if (Math.abs(x - lastx) < 0.5) stuck += dt; else { stuck = 0; lastx = x; }
            if (stuck > 2.5) return false;
        }
        return false;
    }

    function buildLevel(seed, def) {
        let core = null, used = seed >>> 0;
        for (let i = 0; i < 8; i++) {
            const c = genCore((used + i) >>> 0, def);
            if (validateLevel(c)) { core = c; used = (used + i) >>> 0; break; }
        }
        if (!core) { core = genCore(used, def); core.grounds = [[0, core.W]]; core.crates = []; } // fallback: pasti rata
        const L = { seed: used, W: core.W, grounds: core.grounds, crates: core.crates, plats: [], bushes: [], lamps: [], guards: [], coins: [], cps: [], scroll: { x: core.W - 360, y: GY }, gate: { x: core.W - 110 }, hills: [], pagodas: [], stars: [], def: def || null, levelNum: def?.id || 0 };
        const r = mulberry32(used ^ 0x9e3779b9);
        const bushChance = clamp(def?.bush ?? 0.7, 0.15, 0.95);
        const lampEvery = Math.max(220, def?.lamps || 480);
        const coinMul = clamp(def?.coin ?? 1, 0.4, 1.4);

        for (const g of L.grounds) {
            const len = g[1] - g[0];
            if (len > 300 && r() < 0.55) L.plats.push([g[0] + 60 + r() * (len - 220), GY - 118 - r() * 24, 90 + r() * 60]);
            if (len > 220 && r() < bushChance) L.bushes.push({ x: g[0] + 50 + r() * (len - 160), w: 70 + r() * 40 });
        }
        for (let lx = 320; lx < L.W - 320; lx += lampEvery * (0.8 + r() * 0.4))
            if (groundAt(L, lx)) L.lamps.push({ x: lx, r: 90 + r() * 30 });

        L.cps.push(70);
        for (let k = 1; k * 900 < L.W - 500; k++) {
            let cx = 70 + k * 900;
            const seg = L.grounds.find((g) => cx >= g[0] + 40 && cx <= g[1] - 40) || L.grounds.find((g) => g[0] > cx);
            if (seg) { cx = clamp(cx, seg[0] + 40, seg[1] - 40); L.cps.push(cx); }
        }
        const eligible = L.grounds.filter((g) => g[0] > 420 && g[1] < L.W - 420 && g[1] - g[0] > 180);
        const want = clamp(def?.guards ?? Math.round(L.W / 560), 2, 9);
        const spdMin = def?.gSpd?.[0] ?? 42;
        const spdMax = def?.gSpd?.[1] ?? 68;
        for (const g of eligible) {
            if (L.guards.length >= want) break;
            let a = g[0] + 40, b = g[1] - 40;
            const cuts = L.crates.filter((c) => c[0] > a - 30 && c[0] < b + 30).map((c) => [c[0] - 26, c[0] + c[2] + 26]).sort((p, q) => p[0] - q[0]);
            let best = [a, b], cur = a;
            for (const c of cuts) { if (c[0] - cur > best[1] - best[0]) best = [cur, c[0]]; cur = Math.max(cur, c[1]); }
            if (b - cur > best[1] - best[0]) best = [cur, b];
            a = best[0]; b = best[1];
            for (const cp of L.cps) if (cp > a - 130 && cp < b + 130) { if (cp - a < b - cp) a = Math.max(a, cp + 130); else b = Math.min(b, cp - 130); }
            if (b - a < 120) continue;
            L.guards.push({ a, b, x: a + r() * (b - a), spd: spdMin + r() * Math.max(1, spdMax - spdMin), dir: r() < 0.5 ? -1 : 1 });
        }
        let cid = 0;
        for (const c of L.crates) if (r() < (0.35 + 0.35 * coinMul)) for (let i = 0; i < 3; i++) L.coins.push({ id: cid++, x: c[0] + c[2] / 2 + (i - 1) * 26, y: c[1] - 34 - (i === 1 ? 14 : 0) });
        for (let i = 0; i < L.grounds.length - 1; i++) {
            const g0 = L.grounds[i][1], g1 = L.grounds[i + 1][0];
            if (g1 > g0) for (let k = 0; k < 3; k++) if (r() < coinMul) L.coins.push({ id: cid++, x: g0 + (g1 - g0) * (k + 1) / 4, y: GY - 120 - (k === 1 ? 16 : 0) });
        }
        for (const p of L.plats) for (let k = 0; k < 3; k++) if (r() < coinMul) L.coins.push({ id: cid++, x: p[0] + p[2] * (k + 1) / 4, y: p[1] - 22 });
        for (let i = 0; i < 40; i++) { const hx = i * 170; L.hills.push([hx, 50 + r() * 90]); }
        for (let px = 200; px < L.W * 0.45 + VW; px += 420 + r() * 260) L.pagodas.push([px, 40 + r() * 40]);
        for (let i = 0; i < 70; i++) L.stars.push([r() * VW, r() * 200, r() * 6.28]);
        return L;
    }

    /* ================= UI kit shell ================= */
    const ui = createGameShell(root, {
      prefix: "sn",
      category: context.category || META.category,
      hud: { hiddenChips: ["score", "hp", "lives", "combo"] },
      info: [
        { raw: '<span class="gui-chip" data-h-mode>Solo</span>' },
        { raw: '<span class="gui-chip">LEVEL <b data-h-level>1</b><span data-h-level-tag></span></span>' },
        { raw: '<span class="gui-chip">TIME <b data-h-time>0.0</b>s</span>' },
        { raw: '<span class="gui-chip" data-h-scroll>SCROLL —</span>' },
        { raw: '<span class="gui-chip">ALARM <b data-h-alarm>0</b>/3</span>' },
        { raw: '<span class="gui-chip">SMOKE <b data-h-smk>2</b> · STONE <b data-h-stn>3</b></span>' },
        { raw: '<span class="gui-chip acc" data-h-best>Best —</span>' },
        { raw: '<span class="gui-chip bad" data-h-cheat hidden>CHEAT</span>' },
      ],
      controls: [
        { label: "Sound", icon: "volume", attrs: ' data-act="sound"' },
        { label: "Touch", icon: "gamepad2", attrs: ' data-act="touch"' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          const cv = mk("canvas", { class: "sn-cv", "data-cv": "", width: VW, height: VH }, board);
          const meter = mk("div", { class: "sn-meter", "data-meter": "" }, board);
          mk("i", {}, meter);
          mk("div", { class: "sn-toasts", "data-toasts": "" }, board);
          const count = mk("div", { class: "sn-count", "data-count": "", hidden: "" }, board);
          mk("b", { text: "3" }, count);
          return { cv };
        },
      },
      overlays: {
        menu: {
          title: "Stickman Ninja",
          headExtra: '<span class="gui-tag">Stealth campaign</span>',
          body: '<p class="sub">Run and sneak to the right, take the scroll, then reach the gate. 100 stage stealth terkurasi, lalu endless dari level 101+.</p>' +
            '<div class="gui-actions" data-menu-modes><button class="gui-btn gui-primary" type="button" data-act="solo">Solo</button><button class="gui-btn" type="button" data-act="bot">Race vs Bot</button><button class="gui-btn gui-primary" type="button" data-act="online" hidden>Start race</button></div>' +
            '<p class="sub" data-menu-wait hidden>Waiting for the host to start the race…</p>' +
            '<div class="gui-actions"><button class="gui-btn ghost" type="button" data-act="prev-level" data-prev-btn>◀</button><span class="gui-chip" data-menu-level>Level 1</span><button class="gui-btn ghost" type="button" data-act="next-level" data-next-btn>▶</button><span class="gui-chip acc" data-menu-best>Best —</span></div>',
          footHTML: '<div class="gui-foot"><span class="gui-note">Press H for help</span><div class="gui-actions"><button class="gui-btn" type="button" data-act="help">How to play</button></div></div>',
        },
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Goal", items: ["Take the scroll, then enter the gate (both automatic). In race mode, touch the scroll carrier to steal it."] },
            { title: "Desktop controls", items: [
              '<span class="gui-kbd">A</span><span class="gui-kbd">D</span> / <span class="gui-kbd">←</span><span class="gui-kbd">→</span> move · <span class="gui-kbd">Space</span>/<span class="gui-kbd">W</span> / left click jump (twice!)',
              '<span class="gui-kbd">S</span>/<span class="gui-kbd">↓</span> crouch — hide in bushes and darkness',
              '<span class="gui-kbd">E</span> / right-click takedown (prompt appears when available)',
              '<span class="gui-kbd">1</span> smoke bomb · <span class="gui-kbd">2</span> distract with a stone',
              '<span class="gui-kbd">H</span> help · <span class="gui-kbd">C</span> cheats · <span class="gui-kbd">P</span> pause · <span class="gui-kbd">R</span> restart · <span class="gui-kbd">M</span> sound',
            ] },
            { title: "Mobile controls", items: ["On-screen buttons below the board; tap the game area to jump."] },
            { title: "Rules", items: [
              "Detection meter filling up means capture — restart from checkpoint. Three captures fail the run.",
              "Takedown works from behind, or while the guard is distracted.",
              "Lamps mean light and faster detection. Crouching in darkness makes you nearly invisible.",
              "Who moves first and the ninja positions are randomized every match.",
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
        cheat: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "cheat-close",
          toggles: [["god", "Free takedowns"], ["speed", "Super speed"], ["jump", "Super jump"], ["freeze", "Freeze guards"], ["gad", "Unlimited gadgets"]].map(([value, label]) => ({ key: "cheat", value, label })),
          cardActions: [
            { key: "act", value: "tp-scroll", label: "To scroll" },
            { key: "act", value: "tp-gate", label: "To gate" },
            { key: "act", value: "win", label: "Win" },
          ],
          note: "Best score is not saved while cheats are active.",
        },
        pause: {
          title: "Paused",
          primary: "Resume", primaryAction: "resume",
        },
        end: {
          title: '<span data-end-title>Misi Selesai</span><span class="gui-tag">Hasil</span>',
          body: '<div class="sn-big" data-end-rank>S</div><div class="sn-stats" data-end-stats></div>',
          footHTML: '<div class="gui-foot"><div class="gui-actions" data-end-btns><button class="gui-btn gui-primary" type="button" data-act="next-level-play">Next Level</button><button class="gui-btn" type="button" data-act="again">Retry Level</button><button class="gui-btn ghost" type="button" data-act="menu">Menu</button></div><p class="sub" data-end-wait hidden>Waiting for the host to start a new level…</p></div>',
        },
      },
      pad: {
        build(padEl, { mk }) {
          padEl.dataset.touch = "";
          const left = mk("div", { class: "sn-tg" }, padEl);
          const right = mk("div", { class: "sn-tg" }, padEl);
          for (const [key, label, icon] of [["l", "Left", "arrowLeft"], ["r", "Right", "arrowRight"]]) {
            const b = mk("button", { class: "sn-tbtn", type: "button", "data-tc": key, "aria-label": label }, left);
            b.innerHTML = iconSVG(icon, { size: 22 });
          }
          for (const [key, label, cls, textIcon] of [
            ["s1", "Smoke", "sm", "SMK"], ["s2", "Stone", "sm", "STN"], ["c", "Crouch", "", "arrowDown"], ["a", "Action", "act", "ACT"], ["j", "Jump", "big", "arrowUp"],
          ]) {
            const b = mk("button", { class: "sn-tbtn" + (cls ? " " + cls : ""), type: "button", "data-tc": key, "aria-label": label }, right);
            if (textIcon === "arrowDown" || textIcon === "arrowUp") b.innerHTML = iconSVG(textIcon, { size: 22 });
            else b.textContent = textIcon;
          }
        },
      },
    });

    const SN_STYLES = `
.sn{--bg:#0b0f1a;--panel:#0f1526;--line:#223052;--text:#e2e8f0;--dim:#7c8db5;--acc:#22d3ee;--warn:#fbbf24;--bad:#f87171;--ok:#34d399}
.sn-board{position:relative;width:100%;aspect-ratio:960/440;padding:0;border:0;border-radius:14px;overflow:hidden;background:var(--bg)}
.sn-cv{display:block;width:100%;height:100%;touch-action:none;cursor:crosshair}
.sn-meter{position:absolute;top:52px;left:50%;transform:translateX(-50%);width:min(240px,40%);height:6px;border-radius:3px;background:#1e293b;border:1px solid var(--line);overflow:hidden;pointer-events:none;z-index:2}
.sn-meter i{display:block;height:100%;width:0;background:var(--warn);transition:width .12s linear}
.sn-meter.hot i{background:var(--bad);animation:snPulse .5s infinite alternate}
@keyframes snPulse{to{opacity:.55}}
.sn-toasts{position:absolute;top:64px;left:50%;transform:translateX(-50%);display:flex;flex-direction:column;gap:6px;align-items:center;pointer-events:none;z-index:2}
.sn-toast{background:rgba(15,21,38,.92);border:1px solid var(--line);border-left:3px solid var(--acc);padding:6px 12px;border-radius:8px;font-size:12px;font-weight:600;color:var(--text);animation:snIn .25s ease-out}
@keyframes snIn{from{opacity:0;transform:translateY(-8px)}}
.sn-count{position:absolute;inset:0;display:grid;place-items:center;pointer-events:none;z-index:2}
.sn-count b{font-size:88px;font-weight:900;color:var(--acc);text-shadow:0 0 30px rgba(34,211,238,.5);animation:snPop .9s ease-out infinite}
@keyframes snPop{0%{transform:scale(1.35);opacity:.2}30%{transform:scale(1);opacity:1}}
.sn-big{font-size:56px;font-weight:900;line-height:1;text-align:center}
.sn-stats{display:grid;grid-template-columns:1fr 1fr;gap:6px 14px;font-size:13px;color:var(--dim)}
.sn-stats b{color:var(--text);float:right;font-variant-numeric:tabular-nums}
.sn-rank-S{color:#fde047}.sn-rank-A{color:#34d399}.sn-rank-B{color:#22d3ee}.sn-rank-C{color:#7c8db5}
.sn-tg{display:flex;gap:10px;align-items:flex-end}
.sn-tbtn{pointer-events:auto;width:58px;height:58px;border-radius:50%;border:1.5px solid var(--line);background:rgba(15,21,38,.72);color:var(--text);font-weight:800;font-size:13px;display:grid;place-items:center;user-select:none;-webkit-user-select:none;touch-action:none}
.sn-tbtn:active,.sn-tbtn.held{border-color:var(--acc);background:rgba(34,211,238,.2);transform:scale(.94)}
.sn-tbtn.big{width:72px;height:72px;font-size:15px;border-color:#155e6b}
.sn-tbtn.act{border-color:#7f1d1d;color:#fecaca}
.sn-tbtn.sm{width:46px;height:46px;font-size:11px;color:#c4b5fd}
@media (prefers-reduced-motion:reduce){.sn *{animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important}}
@media (max-width:640px){
.sn.game-fill > .sn-board:not(:has(.gui-ov:not([hidden]))){aspect-ratio:960/440;flex:0 0 auto}
.sn.game-fill > .sn-board:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px);aspect-ratio:auto}
.sn-meter{top:44px;width:min(200px,46%)}
.sn-toasts{top:58px}
.sn-count b{font-size:64px}
.sn-tbtn{width:50px;height:50px}
.sn-tbtn.big{width:62px;height:62px}
.sn-tbtn.sm{width:40px;height:40px}
}
`;
    const styleEl = document.createElement("style");
    styleEl.dataset.snStyle = "";
    styleEl.textContent = SN_STYLES;
    root.appendChild(styleEl);

    const $ = (s) => root.querySelector(s);
    const el = {
        app: $("[data-sn]"), cv: $("[data-cv]"), board: $("[data-board]"), meter: $("[data-meter]"), meterFill: $("[data-meter] i"),
        toasts: $("[data-toasts]"), count: $("[data-count]"), countNum: $("[data-count] b"), touch: $("[data-touch]"),
        ovMenu: $('[data-ov="menu"]'), ovHelp: $('[data-ov="help"]'), ovCheat: $('[data-ov="cheat"]'), ovPause: $('[data-ov="pause"]'), ovEnd: $('[data-ov="end"]'),
        menuModes: $("[data-menu-modes]"), menuWait: $("[data-menu-wait]"), menuLevel: $("[data-menu-level]"), menuBest: $("[data-menu-best]"),
        btnOnline: $('[data-act="online"]'), btnSolo: $('[data-act="solo"]'), btnBot: $('[data-act="bot"]'), btnPrev: $("[data-prev-btn]"), btnNext: $("[data-next-btn]"),
        endTitle: $("[data-end-title]"), endRank: $("[data-end-rank]"), endStats: $("[data-end-stats]"), endBtns: $("[data-end-btns]"), endWait: $("[data-end-wait]"),
        hMode: $("[data-h-mode]"), hLevel: $("[data-h-level]"), hLevelTag: $("[data-h-level-tag]"), hTime: $("[data-h-time]"), hScroll: $("[data-h-scroll]"), hAlarm: $("[data-h-alarm]"),
        hSmk: $("[data-h-smk]"), hStn: $("[data-h-stn]"), hBest: $("[data-h-best]"), hCheat: $("[data-h-cheat]"),
        cheatBtn: $("[data-cheat-btn]"), pauseBtn: $("[data-pause-btn]"), restartBtn: $("[data-restart-btn]"), soundBtn: $('[data-act="sound"]'),
    };
    /* UI-kit alias: tombol standar memakai atribut lama. */
    root.querySelectorAll("[data-ui-action]").forEach((b) => { b.dataset.act = b.dataset.uiAction; });
    const legacyAlias = { cheats: "cheat-btn", pause: "pause-btn", restart: "restart-btn" };
    root.querySelectorAll("[data-ui-action]").forEach((b) => {
        const alias = legacyAlias[b.dataset.uiAction];
        if (alias) b.setAttribute("data-" + alias, "");
    });
    const ctx = el.cv.getContext("2d");
    const DPR = Math.min(window.devicePixelRatio || 1, 2);
    el.cv.width = VW * DPR; el.cv.height = VH * DPR;

    /* ================= state ================= */
    let L = null, S = null, destroyed = false;
    let curLevelNum = 1;
    let curSeed = randomSeed(), gameKind = "solo";
    let mySeat = 0, oppName = online ? "Pemain 2" : "BOT";
    let roomData = room?.room || null;
    const keys = { l: false, r: false, j: false, c: false, a: false, s1: false, s2: false };
    let inputs = [{ ...keys }, {}];
    const cheats = { god: false, speed: false, jump: false, freeze: false, gad: false };
    let camX = 0, shake = 0, hitstop = 0, menuT = 0, parts = [], leafT = 0;
    let raf = 0, lastT = 0, hudT = 0, netT = 0, hbT = 0, lastGuestInput = 0, autopilot = false;
    let helpOpen = false, cheatsOpen = false, nowShift = 0, pauseStart = 0;
    const nowMs = () => performance.now() - nowShift;
    let best = 0; try { best = parseInt(localStorage.getItem(BEST_KEY) || "0", 10) || 0; } catch (e) { }
    let campaign = { unlocked: 1 };
    try {
        const raw = JSON.parse(localStorage.getItem(CAMPAIGN_KEY) || "null");
        if (raw && typeof raw === "object" && Number.isFinite(raw.unlocked)) campaign.unlocked = clamp(Math.floor(raw.unlocked), 1, 9999);
    } catch (e) { campaign = { unlocked: 1 }; }
    function saveCampaign() { try { localStorage.setItem(CAMPAIGN_KEY, JSON.stringify(campaign)); } catch (e) { } }
    curLevelNum = clamp(campaign.unlocked, 1, 9999);
    let muted = false; try { muted = localStorage.getItem("snMuted") === "1"; } catch (e) { }
    let seenHelp = true;
    try { seenHelp = localStorage.getItem("sn-help-seen") === "1"; } catch (e) { seenHelp = true; }
    if (!seenHelp) {
        helpOpen = true;
        try { localStorage.setItem("sn-help-seen", "1"); } catch (e) { /* storage blocked */ }
    }
    const coarse = window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
    let touchForce = coarse;
    const reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const cheatActive = () => !online && Object.values(cheats).some(Boolean);
    const myRacer = () => (S && S.racers ? S.racers[mySeat] : null);

    /* ================= audio (synth kecil) ================= */
    let AC = null;
    function ac() { if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { } } if (AC && AC.state === "suspended") AC.resume().catch(() => { }); return AC; }
    function beep(f, dur, type = "sine", vol = 0.08, slide = 0) {
        if (muted) return; const a = ac(); if (!a) return;
        try {
            const o = a.createOscillator(), g = a.createGain(), t = a.currentTime;
            o.type = type; o.frequency.setValueAtTime(f, t);
            if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + slide), t + dur);
            g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
            o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + 0.02);
        } catch (e) { }
    }
    const snd = {
        jump: () => beep(340, 0.12, "square", 0.05, 180), dj: () => beep(430, 0.12, "square", 0.05, 220),
        coin: () => beep(880, 0.1, "triangle", 0.06, 220), ko: () => beep(140, 0.16, "sawtooth", 0.09, -60),
        alarm: () => { beep(660, 0.2, "square", 0.07, -300); setTimeout(() => beep(520, 0.25, "square", 0.06, -220), 140); },
        scroll: () => { beep(660, 0.1, "triangle", 0.07); setTimeout(() => beep(990, 0.14, "triangle", 0.07), 90); },
        win: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => beep(f, 0.18, "triangle", 0.07), i * 110)),
        lose: () => [392, 330, 262].forEach((f, i) => setTimeout(() => beep(f, 0.22, "sawtooth", 0.06), i * 150)),
        click: () => beep(520, 0.05, "sine", 0.04), stone: () => beep(240, 0.08, "sine", 0.05, -80),
        smoke: () => beep(180, 0.25, "sine", 0.05, -60), cp: () => beep(760, 0.09, "sine", 0.05),
    };

    /* ================= partikel & toast ================= */
    function puff(x, y, n, col, spd = 60, kind = "dust") {
        if (reduceMotion) n = Math.min(n, 3);
        for (let i = 0; i < n; i++) {
            const a = Math.random() * Math.PI * 2, v = spd * (0.4 + Math.random());
            parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30, t: 0, life: 0.4 + Math.random() * 0.4, col, size: 2 + Math.random() * 3, kind });
        }
    }
    function confetti(x, y) {
        const cols = ["#22d3ee", "#fbbf24", "#34d399", "#fb7185", "#a78bfa"];
        for (let i = 0; i < (reduceMotion ? 12 : 60); i++)
            parts.push({ x, y, vx: (Math.random() - 0.5) * 320, vy: -120 - Math.random() * 260, t: 0, life: 1 + Math.random(), col: cols[i % 5], size: 3 + Math.random() * 3, kind: "conf" });
    }
    function toast(msg, ms = 2600) {
        const d = document.createElement("div");
        d.className = "sn-toast"; d.textContent = msg;
        el.toasts.appendChild(d);
        while (el.toasts.children.length > 3) el.toasts.firstChild.remove();
        setTimeout(() => { d.style.opacity = "0"; d.style.transition = "opacity .3s"; setTimeout(() => d.remove(), 320); }, ms);
    }
    function netToast(msg) { if (S) S.ev.push(msg); if (isHost) toast(msg); }

    /* ================= pembuatan pertandingan ================= */
    function makeRacer(seat, x, name, bot) {
        return {
            seat, name, col: SEAT_COL[seat], x, y: GY, vx: 0, vy: 0, face: 1, crouch: false, onGround: true,
            jumps: 0, coyote: 0, jbuf: 0, prevJ: false, prevA: false, prevS1: false, prevS2: false,
            meter: 0, alarms: 0, kos: 0, coins: 0, scroll: false, gad: { ...GAD_MAX }, cpX: 70,
            stun: 0, respawn: false, stealCd: 0, actCd: 0, hidden: false, inSmoke: false, elim: false, finished: false,
            tk: -1, run: 0, flip: 0, scarf: [], spdMul: 1, bot: !!bot, botT: 0, plan: { dir: 0, crouch: false, jump: 0, act: 0, s1: 0, s2: 0 }, smokeCd: 0,
            tx: x, ty: GY,
        };
    }
    function makeGuards() {
        return L.guards.map((g, i) => ({ id: i, x: g.x, a: g.a, b: g.b, dir: g.dir, spd: g.spd, faceA: g.dir > 0 ? 0 : Math.PI, state: "patrol", pauseT: 0, investT: 0, investX: 0, alertT: 0, koT: 0, tx: g.x }));
    }
    function buildLevelFor(levelNum) {
        const def = getLevelDef(levelNum);
        return buildLevel(def.seed, def);
    }
    function freshState(kind, levelNum) {
        gameKind = kind;
        curLevelNum = Math.max(1, Math.floor(levelNum || curLevelNum || 1));
        L = buildLevelFor(curLevelNum); curSeed = L.seed;
        const roles = online ? (Math.random() < 0.5 ? { host: 0, guest: 1 } : { host: 1, guest: 0 }) : { host: 0, guest: 1 };
        mySeat = online ? (isHost ? roles.host : roles.guest) : 0;
        const first = Math.random() < 0.5 ? 0 : 1; // acak: siapa jalan duluan
        const two = kind !== "solo";
        const r0 = makeRacer(0, first === 0 ? 110 : 70, SEAT_NAME[0], false);
        const r1 = two ? makeRacer(1, first === 1 ? 110 : 70, SEAT_NAME[1], kind === "bot") : null;
        if (online) { r0.bot = false; r1.bot = false; }
        return {
            phase: "count", kind, seed: L.seed, levelNum: curLevelNum, t: 0, count: COUNT_T, first, roles, rel: [first === 0 ? 0 : HEADSTART, first === 1 ? 0 : HEADSTART],
            racers: two ? [r0, r1] : [r0, null], guards: makeGuards(), smokes: [], stones: [], coinsTaken: {},
            scrollTaken: -1, winner: null, cheated: false, ev: [],
        };
    }
    function menuState() {
        L = buildLevelFor(curLevelNum); curSeed = L.seed;
        return { phase: "menu", kind: gameKind, seed: L.seed, levelNum: curLevelNum, t: 0, count: 0, first: 0, roles: { host: 0, guest: 1 }, rel: [0, 0], racers: [makeRacer(0, 70, "", false), null], guards: makeGuards(), smokes: [], stones: [], coinsTaken: {}, scrollTaken: -1, winner: null, cheated: false, ev: [] };
    }
    function startMatch(kind, levelNum) {
        Object.keys(cheats).forEach((k) => (cheats[k] = false));
        root.querySelectorAll("[data-cheat]").forEach((c) => {
            c.classList.remove("on");
            const em = c.querySelector("em");
            if (em) em.textContent = "OFF";
        });
        S = freshState(kind, levelNum == null ? curLevelNum : levelNum);
        inputs = [{ ...keys }, {}];
        autopilot = false; lastGuestInput = nowMs();
        parts = []; camX = 0; shake = 0; hitstop = 0;
        hideAllOv(); el.count.hidden = false;
        const lvlMsg = `Level ${S.levelNum}${S.levelNum > MAX_PREDEF ? " (Endless)" : ""}`;
        if (online) {
            toast(`${lvlMsg} — Kamu: ${SEAT_NAME[mySeat]} (${mySeat === 0 ? "P1" : "P2"})`);
            netToast(`${SEAT_NAME[S.first]} jalan duluan!`);
        } else if (kind === "bot") toast(`${lvlMsg} — ${S.first === 0 ? "Kamu" : "Bot"} jalan duluan!`);
        else toast(`${lvlMsg} — Ambil gulungan, capai gerbang!`);
        publish(true);
    }

    /* ================= fisika & simulasi ================= */
    function groundTopAt(x) {
        let top = VH + 400;
        for (const g of L.grounds) if (x >= g[0] && x <= g[1]) top = Math.min(top, GY);
        for (const c of L.crates) if (x >= c[0] && x <= c[0] + c[2]) top = Math.min(top, c[1]);
        return top;
    }
    function lightAt(x, y) { for (const l of L.lamps) if (dist(x, y, l.x + 12, GY - 70) < l.r) return true; return false; }
    function losBlocked(x1, y1, x2, y2) {
        for (const c of L.crates) if (rayRectT(x1, y1, x2, y2, c) !== null) return true;
        for (const p of L.plats) if (rayRectT(x1, y1, x2, y2, [p[0], p[1], p[2], 6]) !== null) return true;
        return false;
    }
    function smokeBlocked(x1, y1, x2, y2) { for (const s of S.smokes) if (rayCircleT(x1, y1, x2, y2, s.x, s.y, s.r) !== null) return true; return false; }

    function physRacer(r, inp, dt, fx) {
        const ch = r.seat === mySeat && !online ? cheats : { god: false, speed: false, jump: false };
        if (r.stun > 0) {
            r.stun -= dt; inp = { l: false, r: false, j: false, c: false, a: false, s1: false, s2: false };
            if (r.stun <= 0 && r.respawn) { r.respawn = false; r.x = r.cpX; r.y = GY; r.vy = 0; r.meter = 0; puff(r.x, r.y - 20, 10, "#94a3b8"); }
        }
        const h = r.crouch ? 28 : 44;
        const spd = SPD * (ch.speed ? 1.6 : 1) * (r.crouch ? 0.55 : 1) * r.spdMul;
        const dir = (inp.r ? 1 : 0) - (inp.l ? 1 : 0);
        r.vx = dir * spd; if (dir) r.face = dir;
        r.crouch = Boolean(inp.c) && r.onGround;
        if (inp.j && !r.prevJ) r.jbuf = 0.12;
        r.prevJ = Boolean(inp.j);
        r.jbuf = Math.max(0, r.jbuf - dt); r.coyote = Math.max(0, r.coyote - dt);
        const jv = JUMP * (ch.jump ? 1.32 : 1);
        if (r.jbuf > 0 && r.stun <= 0) {
            if (r.onGround || r.coyote > 0) { r.vy = -jv; r.onGround = false; r.coyote = 0; r.jbuf = 0; r.jumps = 1; if (fx) { puff(r.x, r.y, 5, "#334155", 40); snd.jump(); } }
            else if (r.jumps < 2) { r.vy = -jv * 0.92; r.jumps = 2; r.jbuf = 0; r.flip = 0.35; if (fx) { puff(r.x, r.y - 10, 6, "#67e8f9", 50); snd.dj(); } }
        }
        const px0 = r.x;
        r.x = clamp(r.x + r.vx * dt, 12, L.W - 12);
        for (const c of L.crates)
            if (r.x + PRW > c[0] && r.x - PRW < c[0] + c[2] && r.y > c[1] + 4 && r.y - h < c[1] + c[3])
                r.x = px0 <= c[0] ? c[0] - PRW : c[0] + c[2] + PRW;
        r.vy = Math.min(r.vy + GRAV * dt, 900);
        const py0 = r.y; r.y += r.vy * dt;
        const wasOn = r.onGround; r.onGround = false;
        if (r.vy >= 0) {
            let top = VH + 400;
            for (const g of L.grounds) if (r.x >= g[0] && r.x <= g[1]) top = Math.min(top, GY);
            for (const c of L.crates) if (r.x + PRW > c[0] && r.x - PRW < c[0] + c[2] && py0 <= c[1] + 1) top = Math.min(top, c[1]);
            for (const p of L.plats) if (r.x + PRW > p[0] && r.x - PRW < p[0] + p[2] && py0 <= p[1] + 1) top = Math.min(top, p[1]);
            if (r.y >= top && py0 <= top + 1) {
                if (fx && !wasOn && r.vy > 420) puff(r.x, top, 6, "#334155", 50);
                r.y = top; r.vy = 0; r.onGround = true; r.jumps = 0; r.coyote = 0.1;
            }
        }
        if (wasOn && !r.onGround && r.vy >= 0) r.coyote = 0.1;
        r.run += Math.abs(r.vx) * dt * 0.055; r.flip = Math.max(0, r.flip - dt);
        if (fx) {
            r.scarf.push({ x: r.x - r.face * 5, y: r.y - h + 9 });
            if (r.scarf.length > 10) r.scarf.shift();
            if (r.onGround && Math.abs(r.vx) > 60 && Math.random() < dt * 8) puff(r.x - r.face * 8, r.y, 1, "#1e293b", 25);
        }
        if (r.y > VH + 60 && !r.elim) { // terpeleset ke jurang
            r.stun = 0.6; r.respawn = true; r.meter = Math.max(0, r.meter - 30);
            if (r.seat === mySeat) { toast("Terpeleset! Kembali ke checkpoint."); shake = Math.max(shake, 4); }
        }
    }

    function stepGuard(g, dt) {
        if (g.state === "ko") { g.koT += dt; return; }
        if (cheatActive() && cheats.freeze) return;
        g.alertT = Math.max(0, g.alertT - dt);
        const spd = g.spd * (g.alertT > 0 ? 1.45 : 1);
        if (g.state === "invest") {
            const dx = g.investX - g.x;
            if (Math.abs(dx) > 10) { g.dir = sgn(dx); g.x += g.dir * spd * 1.2 * dt; }
            else { g.investT -= dt; g.dir = Math.sin(g.investT * 5) > 0 ? 1 : -1; if (g.investT <= 0) g.state = "patrol"; }
        } else if (g.state === "pause") {
            g.pauseT -= dt; g.dir = Math.sin(g.pauseT * 4) > 0 ? g.dir : -g.dir;
            if (g.pauseT <= 0) { g.dir = -g.dir; g.state = "patrol"; }
        } else {
            if (g.x < g.a) g.dir = 1; else if (g.x > g.b) g.dir = -1;
            g.x += g.dir * spd * dt;
            if (g.x <= g.a || g.x >= g.b) { g.x = clamp(g.x, g.a, g.b); g.state = "pause"; g.pauseT = 0.8 + Math.random() * 0.8; }
        }
        const want = g.dir > 0 ? 0 : Math.PI;
        g.faceA += clamp(angDiff(want, g.faceA), -4 * dt, 4 * dt);
    }

    function guardSees(g, r) {
        if (r.hidden || r.elim || r.finished || r.stun > 0.5) return null;
        const range = 150 * (g.alertT > 0 ? 1.25 : 1) * (r.crouch ? 0.8 : 1);
        const tx = r.x, ty = r.y - (r.crouch ? 12 : 26);
        const d = dist(g.x, GY - 40, tx, ty);
        if (d > range) return null;
        if (Math.abs(angDiff(Math.atan2(ty - (GY - 40), tx - g.x), g.dir > 0 ? 0 : Math.PI)) > 0.5) return null;
        if (losBlocked(g.x, GY - 40, tx, ty) || smokeBlocked(g.x, GY - 40, tx, ty)) return null;
        return { lit: lightAt(tx, ty), close: d < 70 };
    }
    function tkEligible(g, r) {
        const behind = (r.x - g.x) * g.dir < 0;
        return behind || g.state === "invest" || r.inSmoke || (r.seat === mySeat && !online && cheats.god);
    }

    function caught(r) {
        r.alarms++; r.stun = 1.0; r.respawn = true; r.meter = 100;
        shake = Math.max(shake, 8); snd.alarm();
        for (const g of S.guards) if (g.state !== "ko") g.alertT = 5;
        puff(r.x, r.y - 20, 14, "#f87171", 90);
        netToast(`${r.seat === mySeat ? "Kamu" : r.name} tertangkap! (${r.alarms}/${ALARM_MAX})`);
        if (r.alarms >= ALARM_MAX) {
            r.elim = true;
            if (S.kind === "solo") endMatch(-1);
            else endMatch(1 - r.seat);
        }
    }
    function rating(r) {
        const s = Math.max(0, Math.round(600 - S.t * 2 - r.alarms * 90 + r.kos * 15 + r.coins * 5));
        return { score: s, rank: s >= 450 ? "S" : s >= 300 ? "A" : s >= 150 ? "B" : "C" };
    }
    function endMatch(winner) {
        if (S.phase === "end") return;
        S.winner = winner; S.phase = "end";
        const me = myRacer();
        if (winner === mySeat) { snd.win(); const gate = L.gate; confetti(gate.x, GY - 80); }
        else snd.lose();
        if (S.kind === "solo" && winner === 0 && me && !S.cheated) {
            const { score } = rating(me);
            if (score > best) { best = score; try { localStorage.setItem(BEST_KEY, String(best)); } catch (e) { } }
        }
        showEnd(); publish(true);
    }

    function simRacer(r, inp, dt) {
        if (!r || r.elim || r.finished) return;
        if (S.rel[r.seat] > 0) { S.rel[r.seat] -= dt; inp = {}; }
        physRacer(r, inp, dt, true);
        r.actCd = Math.max(0, r.actCd - dt); r.stealCd = Math.max(0, r.stealCd - dt); r.smokeCd = Math.max(0, r.smokeCd - dt);
        const god = r.seat === mySeat && !online && cheats.god;
        const inf = r.seat === mySeat && !online && cheats.gad;
        r.inSmoke = S.smokes.some((s) => dist(r.x, r.y - 20, s.x, s.y) < s.r);
        const inBush = r.crouch && r.onGround && L.bushes.some((b) => r.x > b.x && r.x < b.x + b.w);
        r.hidden = god || r.inSmoke || inBush;

        /* takedown */
        r.tk = -1; let near = null;
        for (const g of S.guards) {
            if (g.state === "ko") continue;
            const d = dist(r.x, r.y - 20, g.x, GY - 20);
            if (d <= 46) { near = g; if (tkEligible(g, r)) { r.tk = g.id; break; } }
        }
        if (inp.a && !r.prevA && r.actCd <= 0 && r.stun <= 0) {
            r.actCd = 0.3;
            if (r.tk >= 0) {
                const g = S.guards.find((q) => q.id === r.tk);
                if (g) { g.state = "ko"; g.koT = 0; r.kos++; hitstop = 0.09; puff(g.x, GY - 20, 12, "#f87171", 80, "poof"); snd.ko(); if (r.seat === mySeat) toast("Takedown senyap! +15"); }
            } else if (near) { near.dir = sgn(r.x - near.x) || 1; near.state = "pause"; near.pauseT = 0.5; r.meter = clamp(r.meter + 22, 0, 100); puff(near.x, GY - 46, 4, "#fbbf24", 40); }
        }
        r.prevA = Boolean(inp.a);
        /* gadget */
        if (inp.s1 && !r.prevS1 && (r.gad.smoke > 0 || inf) && r.stun <= 0) {
            if (!inf) r.gad.smoke--;
            S.smokes.push({ x: r.x, y: r.y - 20, r: 64, t: 5 }); puff(r.x, r.y - 20, 10, "#cbd5e1", 70); snd.smoke();
        }
        r.prevS1 = Boolean(inp.s1);
        if (inp.s2 && !r.prevS2 && (r.gad.stone > 0 || inf) && r.stun <= 0) {
            if (!inf) r.gad.stone--;
            S.stones.push({ x: r.x + r.face * 10, y: r.y - 30, vx: r.face * 300, vy: -240 }); snd.stone();
        }
        r.prevS2 = Boolean(inp.s2);
        /* deteksi */
        let rate = -30;
        if (!r.hidden) {
            for (const g of S.guards) {
                if (g.state === "ko") continue;
                const v = guardSees(g, r); if (!v) continue;
                let rt = v.lit ? (r.crouch ? 38 : 70) : r.crouch ? 18 : 34;
                if (v.close) rt += 14;
                rate = Math.max(rate, rt);
            }
        } else rate = -45;
        r.meter = clamp(r.meter + rate * dt, 0, 100);
        if (r.meter >= 100 && r.stun <= 0) caught(r);
        /* checkpoint */
        for (const cp of L.cps) if (r.x > cp && cp > r.cpX) { r.cpX = cp; if (r.seat === mySeat) { snd.cp(); toast("Checkpoint ✔", 1400); } }
        /* koin */
        for (const c of L.coins) if (S.coinsTaken[c.id] === undefined && dist(r.x, r.y - 22, c.x, c.y) < 20) { S.coinsTaken[c.id] = r.seat; r.coins++; puff(c.x, c.y, 5, "#fde68a", 50, "spark"); if (r.seat === mySeat) snd.coin(); }
        /* gulungan & rebutan */
        const other = S.racers[1 - r.seat];
        if (S.scrollTaken < 0 && dist(r.x, r.y - 20, L.scroll.x, L.scroll.y - 14) < 28) {
            S.scrollTaken = r.seat; r.scroll = true; snd.scroll();
            puff(L.scroll.x, L.scroll.y - 14, 12, "#fbbf24", 70, "spark");
            netToast(`${r.seat === mySeat ? "Kamu" : r.name} mengambil gulungan!`);
        }
        if (other && !other.elim && other.scroll && !r.scroll && r.stealCd <= 0 && dist(r.x, r.y, other.x, other.y) < 32 && r.stun <= 0) {
            other.scroll = false; r.scroll = true; S.scrollTaken = r.seat; r.stealCd = 1.2; other.stun = Math.max(other.stun, 0.3);
            snd.scroll(); puff(r.x, r.y - 24, 10, "#fbbf24", 80, "spark");
            netToast(`${r.seat === mySeat ? "Kamu" : r.name} merebut gulungan!`);
        }
        /* gerbang */
        if (r.scroll && r.onGround && Math.abs(r.x - L.gate.x) < 34) { r.finished = true; endMatch(r.seat); }
    }

    /* ================= BOT AI ================= */
    function botThink(r, dt) {
        const p = r.plan;
        r.botT -= dt;
        if (r.botT <= 0) {
            r.botT = 0.14 + Math.random() * 0.16;
            const other = S.racers[1 - r.seat];
            const targetX = r.scroll ? L.gate.x : S.scrollTaken === 1 - r.seat && other ? other.x : L.scroll.x;
            let dir = Math.abs(targetX - r.x) < 18 ? 0 : sgn(targetX - r.x);
            let crouch = false;
            if (Math.random() < 0.04) dir = 0;
            /* ancaman penjaga */
            for (const g of S.guards) {
                if (g.state === "ko") continue;
                const d = Math.abs(g.x - r.x);
                const facingMe = sgn(r.x - g.x) === g.dir;
                if (d < 46 && tkEligible(g, r)) { p.act = 2; }
                else if (d < 175 && facingMe && !r.hidden && !losBlocked(g.x, GY - 40, r.x, r.y - 26)) {
                    if (d < 95 && r.gad.smoke > 0 && r.smokeCd <= 0) { p.s1 = 2; r.smokeCd = 4; }
                    else { dir = 0; crouch = true; }
                }
            }
            if (r.meter > 70 && !r.hidden) { crouch = true; }
            /* rintangan & jurang */
            const ahead = r.x + (dir || r.face) * 36;
            const crateAhead = L.crates.some((c) => c[0] - 14 < ahead && r.x < c[0] + c[2] && c[1] < GY - 18);
            const gapAhead = dir !== 0 && !groundAt(L, ahead);
            if (r.onGround && (crateAhead || gapAhead) && dir !== 0) p.jump = 2;
            /* rubber-band halus */
            const prog = (q) => q.x + (q.scroll ? 1200 : 0);
            r.spdMul = clamp(1 + (prog(other || r) - prog(r)) / 4000, 0.92, 1.12);
            p.dir = dir; p.crouch = crouch;
        }
        if (!r.onGround && r.jumps === 1 && r.vy > 60 && !groundAt(L, r.x + r.face * 10)) p.jump = 2;
        const inp = { l: p.dir < 0, r: p.dir > 0, c: p.crouch, j: p.jump > 0, a: p.act > 0, s1: p.s1 > 0, s2: p.s2 > 0 };
        p.jump = Math.max(0, p.jump - 1); p.act = Math.max(0, p.act - 1); p.s1 = Math.max(0, p.s1 - 1); p.s2 = Math.max(0, p.s2 - 1);
        return inp;
    }

    function simulate(dt) {
        S.t += dt;
        for (const s of S.smokes) s.t -= dt;
        S.smokes = S.smokes.filter((s) => s.t > 0);
        for (const st of S.stones) {
            st.vy += GRAV * dt; st.x += st.vx * dt; st.y += st.vy * dt;
            const top = groundTopAt(st.x);
            if (st.y >= top) {
                st.dead = true; puff(st.x, top, 6, "#e2e8f0", 50);
                for (const g of S.guards) if (g.state !== "ko" && Math.abs(g.x - st.x) < 130) { g.state = "invest"; g.investT = 3.2; g.investX = st.x; }
            }
        }
        S.stones = S.stones.filter((s) => !s.dead && s.y < VH + 80);
        for (const g of S.guards) stepGuard(g, dt);
        S.guards = S.guards.filter((g) => g.state !== "ko" || g.koT < 0.7);

        inputs[mySeat] = keys;
        if (S.kind === "bot" && S.racers[1]) inputs[1] = botThink(S.racers[1], dt);
        if (online && S.racers[1 - mySeat]) {
            const gs = S.roles.guest;
            if (isHost) {
                if (!autopilot && nowMs() - lastGuestInput > 6000) { autopilot = true; netToast("Pemain 2 dialihkan ke autopilot."); }
                if (autopilot) inputs[gs] = botThink(S.racers[gs], dt);
            }
        }
        for (const r of S.racers) if (r) simRacer(r, inputs[r.seat] || {}, dt);
    }

    /* ================= jaringan (host-authoritative) ================= */
    function makeSnap() {
        return {
            id: "stickman-ninja", v: 1, seed: S.seed, phase: S.phase, kind: S.kind, t: S.t, count: S.count,
            first: S.first, roles: S.roles, rel: S.rel, winner: S.winner, scrollTaken: S.scrollTaken,
            coinsTaken: Object.keys(S.coinsTaken).map(Number), ev: S.ev.splice(0),
            racers: S.racers.map((r) => r && ({
                seat: r.seat, x: r.x, y: r.y, vx: r.vx, vy: r.vy, face: r.face, crouch: r.crouch, onGround: r.onGround,
                meter: r.meter, alarms: r.alarms, kos: r.kos, coins: r.coins, scroll: r.scroll, gs: r.gad.smoke, gz: r.gad.stone,
                stun: r.stun, elim: r.elim, finished: r.finished, hidden: r.hidden, cpX: r.cpX, tk: r.tk,
            })),
            guards: S.guards.map((g) => ({ id: g.id, x: g.x, a: g.a, b: g.b, dir: g.dir, spd: g.spd, state: g.state, alertT: g.alertT, investT: g.investT, koT: g.koT })),
            smokes: S.smokes.map((s) => ({ x: s.x, y: s.y, r: s.r, t: s.t })),
        };
    }
    function publish(force) {
        if (!online || !isHost || !S) return;
        const now = nowMs();
        if (!force && now - netT < 100) return;
        netT = now;
        try { room.publishState(makeSnap()).catch(console.warn); } catch (e) { console.warn(e); }
    }
    function applyAction(action, actor) {
        if (!online || !isHost || !S || !action) return;
        if (action.type === "input" && action.k) {
            const seat = S.roles.guest;
            inputs[seat] = action.k; lastGuestInput = nowMs();
            if (autopilot) { autopilot = false; netToast("Pemain 2 kembali mengambil alih."); }
        }
    }
    function submitAction(action) {
        if (online && !isHost) { try { room.sendAction(action).catch(console.warn); } catch (e) { console.warn(e); } return; }
        applyAction(action, 0);
    }
    const sendInput = () => { if (online && !isHost) submitAction({ type: "input", k: { ...keys } }); };

    function applySnap(s) {
        if (!s || s.id !== "stickman-ninja") return;
        if (!S || S.seed !== s.seed || S.phase === "menu") {
            const keepMenu = s.phase === "menu";
            L = buildLevel(s.seed); curSeed = L.seed;
            S = freshState("online", s.seed);
            S.phase = keepMenu ? "menu" : s.phase;
            if (keepMenu) { hideAllOv(); showMenu(); return; }
            hideAllOv();
            toast(`Kamu: ${SEAT_NAME[mySeat]} — posisi diacak!`);
        }
        const prevPhase = S.phase;
        S.phase = s.phase; S.t = s.t; S.count = s.count; S.first = s.first; S.roles = s.roles; S.rel = s.rel;
        S.winner = s.winner; S.scrollTaken = s.scrollTaken;
        mySeat = S.roles.guest;
        for (const id of s.coinsTaken) if (S.coinsTaken[id] === undefined) S.coinsTaken[id] = 0;
        for (const m of s.ev || []) toast(m);
        /* racer: milik sendiri diprediksi lokal, lainnya di-lerp */
        s.racers.forEach((sr, i) => {
            if (!sr) { S.racers[i] = null; return; }
            let r = S.racers[i];
            if (!r) r = S.racers[i] = makeRacer(sr.seat, sr.x, SEAT_NAME[sr.seat], false);
            const mine = sr.seat === mySeat;
            if (mine) {
                const err = dist(r.x, r.y, sr.x, sr.y);
                if (err > 70 || sr.stun > 0 || sr.elim) { r.x = sr.x; r.y = sr.y; r.vy = sr.vy; }
                else { r.x = lerp(r.x, sr.x, 0.25); r.y = lerp(r.y, sr.y, 0.25); }
            } else { r.tx = sr.x; r.ty = sr.y; }
            Object.assign(r, { vx: sr.vx, face: sr.face, crouch: sr.crouch, onGround: sr.onGround, meter: sr.meter, alarms: sr.alarms, kos: sr.kos, coins: sr.coins, scroll: sr.scroll, stun: mine ? r.stun : sr.stun, elim: sr.elim, finished: sr.finished, hidden: sr.hidden, cpX: sr.cpX, tk: sr.tk });
            r.gad.smoke = sr.gs; r.gad.stone = sr.gz;
        });
        /* guard: cocokkan id, lerp posisi */
        const byId = new Map(S.guards.map((g) => [g.id, g]));
        S.guards = s.guards.map((sg) => {
            const g = byId.get(sg.id) || { id: sg.id, x: sg.x, faceA: sg.dir > 0 ? 0 : Math.PI, pauseT: 0, investX: 0 };
            Object.assign(g, { a: sg.a, b: sg.b, dir: sg.dir, spd: sg.spd, state: sg.state, alertT: sg.alertT, investT: sg.investT, koT: sg.koT, tx: sg.x });
            return g;
        });
        S.smokes = s.smokes;
        if (s.phase === "count") { el.count.hidden = false; hideAllOv(); el.count.hidden = false; }
        if (s.phase === "run" && prevPhase === "count") { el.count.hidden = true; toast(`${SEAT_NAME[S.first]} jalan duluan!`); }
        if (s.phase === "end" && prevPhase !== "end") { showEnd(); if (s.winner === mySeat) { snd.win(); confetti(L.gate.x, GY - 80); } else snd.lose(); }
        if (s.phase === "menu") showMenu();
    }
    function guestFrame(dt) {
        if (!S) return;
        const me = myRacer();
        if (S.phase === "run" && me && !me.elim && !me.finished) {
            physRacer(me, keys, dt, true); // prediksi lokal biar responsif
            me.run += Math.abs(me.vx) * dt * 0.055;
        }
        const k = 1 - Math.exp(-12 * dt);
        for (const r of S.racers) if (r && r.seat !== mySeat) { r.x = lerp(r.x, r.tx ?? r.x, k); r.y = lerp(r.y, r.ty ?? r.y, k); r.run += Math.abs(r.vx) * dt * 0.055; }
        for (const g of S.guards) { g.x = lerp(g.x, g.tx ?? g.x, k); const want = g.dir > 0 ? 0 : Math.PI; g.faceA += clamp(angDiff(want, g.faceA), -4 * dt, 4 * dt); }
        if (S.phase === "count") S.count = Math.max(0, S.count - dt);
        if (S.phase === "run") S.t += dt;
    }

    /* ================= rendering ================= */
    function drawNinja(x, y, face, col, r, isGuard) {
        const h = r.crouch ? 28 : 44;
        const air = !r.onGround, ph = r.run;
        const swing = air ? 0.5 : Math.sin(ph * 6) * (Math.abs(r.vx) > 20 ? 0.9 : 0.12);
        const hipY = y - (r.crouch ? 10 : 16), neckY = y - h + 10, headY = y - h + 5;
        ctx.save();
        if (r.flip > 0) { ctx.translate(x, y - h / 2); ctx.rotate((1 - r.flip / 0.35) * Math.PI * 2 * face); ctx.translate(-x, -(y - h / 2)); }
        ctx.strokeStyle = col; ctx.lineWidth = 2.6; ctx.lineCap = "round";
        ctx.beginPath(); ctx.moveTo(x, neckY); ctx.lineTo(x, hipY); ctx.stroke();
        ctx.beginPath(); // kaki
        if (air) { ctx.moveTo(x, hipY); ctx.lineTo(x + face * 7, y - 8); ctx.moveTo(x, hipY); ctx.lineTo(x - face * 4, y - 6); }
        else { ctx.moveTo(x, hipY); ctx.lineTo(x + Math.sin(swing) * 9, y); ctx.moveTo(x, hipY); ctx.lineTo(x - Math.sin(swing) * 9, y); }
        ctx.stroke();
        ctx.beginPath(); // lengan
        ctx.moveTo(x, neckY + 4); ctx.lineTo(x - Math.sin(swing) * 8 * face, neckY + 12);
        ctx.moveTo(x, neckY + 4); ctx.lineTo(x + Math.sin(swing) * 8 * face, neckY + 12); ctx.stroke();
        ctx.beginPath(); ctx.fillStyle = "#0b0f1f"; ctx.arc(x + face * 2, headY, 5.5, 0, 7); ctx.fill(); ctx.stroke();
        if (isGuard) { ctx.beginPath(); ctx.fillStyle = col; ctx.moveTo(x + face * 2 - 8, headY - 3); ctx.lineTo(x + face * 2 + 8, headY - 3); ctx.lineTo(x + face * 2, headY - 11); ctx.closePath(); ctx.fill(); }
        else { // syal berkibar
            ctx.strokeStyle = "#f87171"; ctx.lineWidth = 2.4; ctx.beginPath();
            const sc = r.scarf; ctx.moveTo(x, neckY);
            for (let i = sc.length - 1; i >= 0; i--) ctx.lineTo(sc[i].x, sc[i].y + Math.sin(ph * 4 + i) * 1.5);
            ctx.stroke();
            ctx.fillStyle = col; ctx.fillRect(x + face * 2 - 4, headY - 2, 8, 2.4); // ikat kepala
        }
        ctx.restore();
    }
    function drawCone(g) {
        const range = 150 * (g.alertT > 0 ? 1.25 : 1);
        const ox = g.x, oy = GY - 40, base = g.dir > 0 ? 0 : Math.PI;
        const col = g.alertT > 0 ? "#fb923c" : "#fbbf24";
        ctx.beginPath(); ctx.moveTo(ox, oy);
        for (let i = 0; i <= 12; i++) {
            const a = base - 0.5 + (i / 12);
            const ex = ox + Math.cos(a) * range, ey = oy + Math.sin(a) * range;
            let t = 1;
            for (const c of L.crates) { const tt = rayRectT(ox, oy, ex, ey, c); if (tt !== null) t = Math.min(t, tt); }
            for (const p of L.plats) { const tt = rayRectT(ox, oy, ex, ey, [p[0], p[1], p[2], 6]); if (tt !== null) t = Math.min(t, tt); }
            for (const s of S.smokes) { const tt = rayCircleT(ox, oy, ex, ey, s.x, s.y, s.r); if (tt !== null) t = Math.min(t, tt); }
            ctx.lineTo(ox + (ex - ox) * t, oy + (ey - oy) * t);
        }
        ctx.closePath();
        ctx.fillStyle = col; ctx.globalAlpha = 0.1; ctx.fill();
        ctx.globalAlpha = 0.3; ctx.strokeStyle = col; ctx.lineWidth = 1; ctx.stroke();
        ctx.globalAlpha = 1;
    }
    function rr(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }

    function draw() {
        ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
        const me = myRacer();
        /* kamera */
        let target = 0;
        if (S.phase === "menu") target = (Math.sin(menuT * 0.08) + 1) * 0.5 * Math.min(600, L.W - VW);
        else if (me) target = clamp(me.x - VW * 0.42 + me.face * 50, 0, L.W - VW);
        camX = lerp(camX, target, 0.08);
        shake = Math.max(0, shake - 0.35);
        const sx = shake ? (Math.random() - 0.5) * shake : 0, sy = shake ? (Math.random() - 0.5) * shake : 0;
        const T = nowMs() / 1000;

        /* langit */
        const sky = ctx.createLinearGradient(0, 0, 0, VH);
        sky.addColorStop(0, "#0b0f1a"); sky.addColorStop(1, "#0e1424");
        ctx.fillStyle = sky; ctx.fillRect(0, 0, VW, VH);
        ctx.fillStyle = "#e2e8f0";
        for (const s of L.stars) { ctx.globalAlpha = 0.3 + 0.3 * Math.sin(T * 1.5 + s[2]); ctx.fillRect(s[0], s[1], 1.6, 1.6); }
        ctx.globalAlpha = 0.9; ctx.beginPath(); ctx.arc(VW - 130 - camX * 0.03, 78, 26, 0, 7); ctx.fill();
        ctx.globalAlpha = 1;
        /* parallax bukit & pagoda */
        ctx.fillStyle = "#0e1526"; ctx.beginPath(); ctx.moveTo(0, VH);
        for (const hpt of L.hills) ctx.lineTo(hpt[0] - camX * 0.15, GY - 60 - hpt[1]);
        ctx.lineTo(VW + 200, VH); ctx.closePath(); ctx.fill();
        ctx.fillStyle = "#101a33";
        for (const p of L.pagodas) {
            const px = p[0] - camX * 0.4; if (px < -80 || px > VW + 80) continue;
            const bh = p[1];
            for (let tier = 0; tier < 3; tier++) {
                const tw = 56 - tier * 14, ty = GY - 30 - tier * (bh / 3);
                ctx.beginPath(); ctx.moveTo(px - tw / 2 - 8, ty); ctx.lineTo(px + tw / 2 + 8, ty); ctx.lineTo(px + tw / 2 - 4, ty - bh / 3 + 6); ctx.lineTo(px - tw / 2 + 4, ty - bh / 3 + 6); ctx.closePath(); ctx.fill();
            }
        }
        ctx.save(); ctx.translate(-camX + sx, sy);

        /* cahaya lampu */
        for (const l of L.lamps) {
            const flick = 1 + Math.sin(T * 7 + l.x) * 0.03;
            const gr = ctx.createRadialGradient(l.x + 12, GY - 70, 4, l.x + 12, GY - 70, l.r * flick);
            gr.addColorStop(0, "rgba(253,230,138,.28)"); gr.addColorStop(1, "rgba(253,230,138,0)");
            ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(l.x + 12, GY - 70, l.r * flick, 0, 7); ctx.fill();
        }
        /* tanah */
        for (const g of L.grounds) {
            ctx.fillStyle = "#131a2e"; ctx.fillRect(g[0], GY, g[1] - g[0], VH - GY + 40);
            ctx.strokeStyle = "#2b3a63"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(g[0], GY); ctx.lineTo(g[1], GY); ctx.stroke();
            ctx.fillStyle = "#0a0e1c"; ctx.fillRect(g[0] - 3, GY, 3, VH - GY); ctx.fillRect(g[1], GY, 3, VH - GY);
        }
        /* peti & platform */
        for (const c of L.crates) {
            ctx.fillStyle = "#1a2340"; ctx.fillRect(c[0], c[1], c[2], c[3]);
            ctx.strokeStyle = "#31406e"; ctx.lineWidth = 1.5; ctx.strokeRect(c[0], c[1], c[2], c[3]);
            ctx.globalAlpha = 0.5; ctx.beginPath(); ctx.moveTo(c[0], c[1]); ctx.lineTo(c[0] + c[2], c[1] + c[3]); ctx.moveTo(c[0] + c[2], c[1]); ctx.lineTo(c[0], c[1] + c[3]); ctx.stroke(); ctx.globalAlpha = 1;
        }
        for (const p of L.plats) { ctx.fillStyle = "#223055"; rr(p[0], p[1], p[2], 6, 3); ctx.fill(); ctx.strokeStyle = "#3a4c85"; ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(p[0] + p[2], p[1]); ctx.stroke(); }
        /* checkpoint */
        for (const cp of L.cps) {
            const on = me && cp <= me.cpX;
            ctx.strokeStyle = on ? "#22d3ee" : "#475569"; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.moveTo(cp, GY); ctx.lineTo(cp, GY - 26); ctx.stroke();
            ctx.fillStyle = on ? "#22d3ee" : "#475569";
            ctx.beginPath(); ctx.moveTo(cp, GY - 26); ctx.lineTo(cp + 12 + Math.sin(T * 3 + cp) * 2, GY - 21); ctx.lineTo(cp, GY - 16); ctx.closePath(); ctx.fill();
        }
        /* gerbang torii */
        const ready = S.scrollTaken >= 0, gc = ready ? "#34d399" : "#475569", gx = L.gate.x;
        if (ready) { const bg = ctx.createLinearGradient(gx, GY - 160, gx, GY); bg.addColorStop(0, "rgba(52,211,153,0)"); bg.addColorStop(1, "rgba(52,211,153,.14)"); ctx.fillStyle = bg; ctx.fillRect(gx - 26, GY - 160, 52, 160); }
        ctx.strokeStyle = gc; ctx.lineWidth = 5; ctx.lineCap = "round";
        ctx.beginPath(); ctx.moveTo(gx - 22, GY); ctx.lineTo(gx - 22, GY - 66); ctx.moveTo(gx + 22, GY); ctx.lineTo(gx + 22, GY - 66); ctx.stroke();
        ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(gx - 34, GY - 66); ctx.lineTo(gx + 34, GY - 66); ctx.stroke();
        ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(gx - 28, GY - 54); ctx.lineTo(gx + 28, GY - 54); ctx.stroke();
        /* gulungan */
        if (S.scrollTaken < 0) {
            const px = L.scroll.x, py = L.scroll.y;
            ctx.fillStyle = "#1a2340"; ctx.fillRect(px - 14, py - 8, 28, 8);
            const pulse = 12 + Math.sin(T * 3) * 3;
            ctx.strokeStyle = "#fbbf24"; ctx.globalAlpha = 0.5; ctx.beginPath(); ctx.arc(px, py - 16, pulse, 0, 7); ctx.stroke(); ctx.globalAlpha = 1;
            ctx.fillStyle = "#fbbf24"; rr(px - 9, py - 21, 18, 10, 3); ctx.fill();
            ctx.fillStyle = "#fde68a"; ctx.beginPath(); ctx.arc(px - 9, py - 16, 5, 0, 7); ctx.arc(px + 9, py - 16, 5, 0, 7); ctx.fill();
        }
        /* koin */
        for (const c of L.coins) {
            if (S.coinsTaken[c.id] !== undefined) continue;
            const sc = Math.abs(Math.sin(T * 3 + c.id));
            ctx.fillStyle = "#fde68a"; ctx.strokeStyle = "#f59e0b"; ctx.lineWidth = 1.5;
            ctx.beginPath(); ctx.ellipse(c.x, c.y + Math.sin(T * 2 + c.id) * 2, 5 * Math.max(0.25, sc), 5, 0, 0, 7); ctx.fill(); ctx.stroke();
        }
        /* batu */
        ctx.fillStyle = "#cbd5e1";
        for (const st of S.stones) { ctx.beginPath(); ctx.arc(st.x, st.y, 3, 0, 7); ctx.fill(); }
        /* kerucut pandang & penjaga */
        for (const g of S.guards) if (g.state !== "ko") drawCone(g);
        for (const g of S.guards) {
            const col = g.alertT > 0 ? "#fb923c" : "#f87171";
            ctx.save();
            if (g.state === "ko") { ctx.globalAlpha = Math.max(0, 1 - g.koT / 0.7); ctx.translate(g.x, GY); ctx.rotate(Math.PI / 2); ctx.translate(-g.x, -GY); }
            drawNinja(g.x, GY, g.dir, col, { crouch: false, onGround: true, vx: g.state === "pause" ? 0 : g.spd, run: g.x * 0.05, flip: 0, scarf: [] }, true);
            ctx.restore();
            if (g.state === "invest") { ctx.fillStyle = "#fbbf24"; ctx.font = "bold 14px system-ui"; ctx.fillText("?", g.x - 4, GY - 56 + Math.sin(T * 6) * 2); }
            if (g.alertT > 0) { ctx.fillStyle = "#f87171"; ctx.font = "bold 16px system-ui"; ctx.fillText("!", g.x - 3, GY - 58 + Math.sin(T * 10) * 3); }
        }
        /* ninja pemain */
        if (S.phase !== "menu") for (const r of S.racers) {
            if (!r || r.elim) continue;
            ctx.save();
            if (r.hidden) ctx.globalAlpha = 0.5;
            if (r.finished) ctx.globalAlpha = 0.4;
            drawNinja(r.x, r.y, r.face, r.col, r, false);
            ctx.restore();
            /* label & meter */
            ctx.font = "600 10px system-ui"; ctx.textAlign = "center";
            ctx.fillStyle = r.seat === mySeat ? r.col : "#7c8db5";
            ctx.fillText(r.seat === mySeat ? (playerName || "KAMU").slice(0, 10).toUpperCase() : r.name.toUpperCase(), r.x, r.y - (r.crouch ? 36 : 52));
            if (r.meter > 1) { ctx.fillStyle = "#1e293b"; ctx.fillRect(r.x - 14, r.y - (r.crouch ? 32 : 48), 28, 3); ctx.fillStyle = r.meter > 60 ? "#f87171" : "#fbbf24"; ctx.fillRect(r.x - 14, r.y - (r.crouch ? 32 : 48), 28 * r.meter / 100, 3); }
            if (r.scroll) { ctx.fillStyle = "#fbbf24"; rr(r.x - 6, r.y - (r.crouch ? 46 : 62), 12, 7, 2); ctx.fill(); }
            if (r.hidden) { ctx.fillStyle = "#34d399"; ctx.font = "600 9px system-ui"; ctx.fillText("SEMBUNYI", r.x, r.y + 12); }
            if (S.rel[r.seat] > 0 && S.phase === "run") { ctx.fillStyle = "#7c8db5"; ctx.font = "700 10px system-ui"; ctx.fillText("TUNGGU…", r.x, r.y - 66); }
            if (r.stun > 0) for (let i = 0; i < 3; i++) { const a = T * 6 + i * 2.1; ctx.fillStyle = "#fde047"; ctx.beginPath(); ctx.arc(r.x + Math.cos(a) * 12, r.y - 50 + Math.sin(a) * 4, 2, 0, 7); ctx.fill(); }
            ctx.textAlign = "left";
        }
        /* prompt takedown */
        if (me && me.tk >= 0 && S.phase === "run") {
            const g = S.guards.find((q) => q.id === me.tk);
            if (g) {
                const by = GY - 74 + Math.sin(T * 6) * 3;
                ctx.fillStyle = "#0f1526"; ctx.strokeStyle = "#22d3ee"; ctx.lineWidth = 1.5;
                rr(g.x - 16, by - 12, 32, 18, 5); ctx.fill(); ctx.stroke();
                ctx.fillStyle = "#22d3ee"; ctx.font = "800 11px system-ui"; ctx.textAlign = "center";
                ctx.fillText(touchForce ? "ACT" : "E", g.x, by + 1); ctx.textAlign = "left";
            }
        }
        /* semak (depan ninja) */
        for (const b of L.bushes) {
            const sway = Math.sin(T * 1.3 + b.x) * 2;
            ctx.fillStyle = "rgba(18,53,36,.88)";
            ctx.beginPath();
            ctx.arc(b.x + b.w * 0.25 + sway, GY - 12, 16, 0, 7);
            ctx.arc(b.x + b.w * 0.5 + sway, GY - 18, 20, 0, 7);
            ctx.arc(b.x + b.w * 0.75 + sway, GY - 12, 16, 0, 7);
            ctx.fill();
        }
        /* asap */
        for (const s of S.smokes) {
            const fade = Math.min(1, s.t / 1);
            ctx.fillStyle = "#94a3b8"; ctx.globalAlpha = 0.35 * fade;
            ctx.beginPath(); ctx.arc(s.x + Math.sin(T * 2) * 3, s.y, s.r, 0, 7); ctx.fill();
            ctx.fillStyle = "#cbd5e1"; ctx.globalAlpha = 0.25 * fade;
            ctx.beginPath(); ctx.arc(s.x - 8, s.y - 8, s.r * 0.65, 0, 7); ctx.fill();
            ctx.globalAlpha = 1;
        }
        /* partikel */
        for (const p of parts) {
            const a = Math.max(0, 1 - p.t / p.life);
            ctx.globalAlpha = a; ctx.fillStyle = p.col;
            if (p.kind === "conf") { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.t * 8); ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6); ctx.restore(); }
            else if (p.kind === "spark") { ctx.fillRect(p.x - 1, p.y - p.size, 2, p.size * 2); ctx.fillRect(p.x - p.size, p.y - 1, p.size * 2, 2); }
            else { ctx.beginPath(); ctx.arc(p.x, p.y, p.size * a, 0, 7); ctx.fill(); }
        }
        ctx.globalAlpha = 1;
        ctx.restore();
        /* vignette */
        const vg = ctx.createRadialGradient(VW / 2, VH / 2, VH * 0.5, VW / 2, VH / 2, VW * 0.72);
        vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(0,0,0,.38)");
        ctx.fillStyle = vg; ctx.fillRect(0, 0, VW, VH);
    }

    /* ================= HUD & overlay ================= */
    function hud() {
        if (!S) return;
        const me = myRacer();
        const lvl = S.levelNum || curLevelNum;
        const def = getLevelDef(lvl);
        el.hMode.textContent = online ? "Online" : S.kind === "bot" ? "vs Bot" : "Solo";
        if (el.hLevel) el.hLevel.textContent = String(lvl);
        if (el.hLevelTag) el.hLevelTag.textContent = lvl > MAX_PREDEF ? " ∞" : "";
        el.hTime.textContent = S.t.toFixed(1);
        const targetTxt = def?.target ? ` · Target ${def.target.time}s / ≤${def.target.alarms} alarm` : "";
        el.hScroll.textContent = (S.scrollTaken < 0 ? "SCROLL belum diambil" : S.scrollTaken === mySeat ? "SCROLL dibawamu!" : "SCROLL dibawa lawan") + (S.phase === "menu" ? targetTxt : "");
        el.hAlarm.textContent = me ? me.alarms : 0;
        el.hSmk.textContent = me ? (cheatActive() && cheats.gad ? "∞" : me.gad.smoke) : GAD_MAX.smoke;
        el.hStn.textContent = me ? (cheatActive() && cheats.gad ? "∞" : me.gad.stone) : GAD_MAX.stone;
        el.hBest.textContent = "Best " + (best || "—");
        el.hCheat.hidden = !cheatActive();
        const m = me ? me.meter : 0;
        el.meterFill.style.width = m + "%";
        el.meter.classList.toggle("hot", m > 60);
        if (el.menuLevel) el.menuLevel.textContent = `Level ${curLevelNum}${curLevelNum > MAX_PREDEF ? " (Endless)" : ""}`;
        el.menuBest.textContent = "Best " + (best || "—");
        if (S.phase === "count") { el.count.hidden = false; el.countNum.textContent = S.count > 0.4 ? Math.ceil(S.count - 0.4) : "GO!"; }
        else el.count.hidden = true;
    }
    function hideAllOv() { helpOpen = false; cheatsOpen = false; syncUI(); }
    function syncUI() {
        hud();
        const ph = S ? S.phase : "menu";
        el.ovMenu.hidden = ph !== "menu" || cheatsOpen || helpOpen;
        el.ovEnd.hidden = ph !== "end" || cheatsOpen || helpOpen;
        el.ovPause.hidden = ph !== "pause" || cheatsOpen || helpOpen;
        el.ovCheat.hidden = !cheatsOpen || helpOpen;
        el.ovHelp.hidden = !helpOpen;
        if (el.pauseBtn) {
            const label = el.pauseBtn.querySelector(".gui-btn-label");
            if (label) label.textContent = ph === "pause" ? "Resume" : "Pause";
            el.pauseBtn.setAttribute("aria-label", ph === "pause" ? "Resume" : "Pause");
            el.pauseBtn.disabled = online;
        }
        if (el.cheatBtn) {
            el.cheatBtn.hidden = online;
            el.cheatBtn.classList.toggle("on", cheatActive());
        }
        if (el.restartBtn) el.restartBtn.disabled = online && !isHost;
    }
    function showMenu() {
        const guest = online && !isHost;
        el.btnSolo.hidden = online; el.btnBot.hidden = online;
        el.btnOnline.hidden = !online || !isHost;
        el.menuWait.hidden = !guest;
        el.btnShuffle.hidden = guest;
        syncUI();
    }
    function showEnd() {
        const me = myRacer(), win = S.winner === mySeat;
        const winnerName = S.winner < 0 ? null : S.winner === mySeat ? "Kamu" : (S.racers[S.winner] ? S.racers[S.winner].name : "Lawan");
        el.endTitle.textContent = S.winner < 0 ? "Misi Gagal" : win ? "Misi Selesai!" : `${winnerName} Menang`;
        const rt = me ? rating(me) : { score: 0, rank: "C" };
        el.endRank.textContent = S.winner < 0 ? "✕" : rt.rank;
        el.endRank.className = "sn-big sn-rank-" + rt.rank;
        el.endStats.innerHTML = me ? `
      <span>Waktu <b>${S.t.toFixed(1)}s</b></span><span>Skor <b>${rt.score}</b></span>
      <span>Takedown <b>${me.kos}</b></span><span>Koin <b>${me.coins}</b></span>
      <span>Tertangkap <b>${me.alarms}/${ALARM_MAX}</b></span><span>Best <b>${best || "—"}</b></span>
      ${cheatActive() || S.cheated ? '<span style="grid-column:1/-1;color:#c4b5fd">Cheat aktif — skor tidak disimpan</span>' : ""}` : "";
        const guest = online && !isHost;
        el.endBtns.hidden = guest; el.endWait.hidden = !guest;
        syncUI();
    }

    /* ================= input ================= */
    const KEYMAP = { ArrowLeft: "l", KeyA: "l", ArrowRight: "r", KeyD: "r", ArrowUp: "j", KeyW: "j", Space: "j", ArrowDown: "c", KeyS: "c", KeyE: "a", KeyJ: "a", Digit1: "s1", Numpad1: "s1", Digit2: "s2", Numpad2: "s2" };
    function onKeyDown(e) {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        const c = e.code;
        /* prioritas: help → cheats → pause → Escape → aksi game */
        if (c === "KeyH") { e.preventDefault(); toggleHelp(); return; }
        if (c === "KeyC") { e.preventDefault(); if (!online && !helpOpen) { cheatsOpen = !cheatsOpen; syncUI(); } return; }
        if (c === "KeyP") { e.preventDefault(); pauseAction(); return; }
        if (c === "Escape") { e.preventDefault(); escapeAction(); return; }
        if (c === "KeyM") { e.preventDefault(); toggleSound(); return; }
        if (c === "KeyR" && (!online || isHost)) { e.preventDefault(); if (S.phase !== "menu") startMatch(S.kind, curSeed); return; }
        if (c === "Enter") { e.preventDefault(); enterAction(); return; }
        const k = KEYMAP[c];
        if (k) { e.preventDefault(); if (!helpOpen && !cheatsOpen && !keys[k]) { keys[k] = true; sendInput(); } }
    }
    function onKeyUp(e) { const k = KEYMAP[e.code]; if (k) { keys[k] = false; sendInput(); } }
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("keyup", onKeyUp);

    /* mouse: klik kiri lompat, klik kanan takedown */
    el.cv.addEventListener("pointerdown", (e) => {
        e.preventDefault(); ac();
        if (e.button === 2) { keys.a = true; sendInput(); }
        else { keys.j = true; sendInput(); }
    });
    const cvUp = (e) => { if (e.button === 2) keys.a = false; else keys.j = false; sendInput(); };
    el.cv.addEventListener("pointerup", cvUp);
    el.cv.addEventListener("pointerleave", () => { keys.j = false; keys.a = false; sendInput(); });
    el.board.addEventListener("contextmenu", (e) => e.preventDefault());

    /* tombol virtual multi-touch */
    const heldPointers = new Map();
    el.touch.addEventListener("pointerdown", (e) => {
        const b = e.target.closest("[data-tc]"); if (!b) return;
        e.preventDefault(); e.stopPropagation(); ac();
        try { b.setPointerCapture(e.pointerId); } catch (err) { }
        heldPointers.set(e.pointerId, b.dataset.tc);
        keys[b.dataset.tc] = true; b.classList.add("held"); sendInput();
    });
    const touchEnd = (e) => {
        const k = heldPointers.get(e.pointerId); if (!k) return;
        heldPointers.delete(e.pointerId);
        if (![...heldPointers.values()].includes(k)) {
            keys[k] = false;
            const b = el.touch.querySelector(`[data-tc="${k}"]`); if (b) b.classList.remove("held");
            sendInput();
        }
    };
    el.touch.addEventListener("pointerup", touchEnd);
    el.touch.addEventListener("pointercancel", touchEnd);
    function refreshTouch() {
        el.app.classList.toggle("touch", touchForce);
    }
    refreshTouch();

    /* klik UI */
    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatsOpen = false;
        if (S) S.pausedByHelp = helpOpen && S.phase === "run";
        syncUI();
    }
    function togglePause() {
        if (online || !S) return;
        if (S.phase === "run") { S.phase = "pause"; pauseStart = nowMs(); }
        else if (S.phase === "pause") { S.phase = "run"; nowShift += nowMs() - pauseStart; }
        syncUI();
    }
    function pauseAction() {
        if (helpOpen) { toggleHelp(false); return; }
        if (cheatsOpen) { cheatsOpen = false; syncUI(); return; }
        togglePause();
    }
    function escapeAction() {
        if (helpOpen) { toggleHelp(false); return; }
        if (cheatsOpen) { cheatsOpen = false; syncUI(); return; }
        if (S && S.phase === "pause") togglePause();
    }
    function enterAction() {
        if (helpOpen) { toggleHelp(false); return; }
        if (cheatsOpen) { cheatsOpen = false; syncUI(); return; }
        if (S && S.phase === "menu" && (!online || isHost)) startMatch(online ? "online" : "solo", curSeed);
    }
    function renderSound() {
        const ico = el.soundBtn.querySelector("svg");
        if (ico) ico.outerHTML = iconSVG(muted ? "volumeX" : "volume", { size: 14 });
        const lbl = el.soundBtn.querySelector(".gui-btn-label");
        if (lbl) lbl.textContent = "Sound";
        el.soundBtn.classList.toggle("on", !muted);
        el.soundBtn.setAttribute("aria-label", muted ? "Unmute" : "Mute");
    }
    function toggleSound() { muted = !muted; renderSound(); try { localStorage.setItem("snMuted", muted ? "1" : "0"); } catch (e) { } }
    renderSound();

    function handleClick(e) {
        const t = e.target;
        if (!t || !t.closest) return;
        const anyBtn = t.closest("button"); if (anyBtn) { ac(); snd.click(); }
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-cheats]") || t.closest('[data-act="cheat"]')) { if (!helpOpen && !online) { cheatsOpen = !cheatsOpen; syncUI(); } return; }
        if (t.closest("[data-cheat-close]")) { cheatsOpen = false; syncUI(); return; }
        if (t.closest("[data-pause]") || t.closest("[data-resume]") || t.closest('[data-act="pause"]') || t.closest('[data-act="resume"]')) { pauseAction(); return; }
        if (t.closest("[data-restart]")) { if ((!online || isHost) && S.phase !== "menu") startMatch(S.kind, curSeed); return; }
        const ct = t.closest("[data-cheat]");
        if (ct) {
            if (online) return;
            const on = !cheats[ct.dataset.cheat];
            cheats[ct.dataset.cheat] = on;
            if (on && S) S.cheated = true;
            ct.classList.toggle("on", on);
            const em = ct.querySelector("em");
            if (em) em.textContent = on ? "ON" : "OFF";
            syncUI();
            return;
        }
        const b = t.closest("[data-act]"); if (!b) return;
        const a = b.dataset.act;
        if (a === "help") toggleHelp();
        else if (a === "help-close") toggleHelp(false);
        else if (a === "sound") toggleSound();
        else if (a === "touch") { touchForce = !touchForce; refreshTouch(); b.classList.toggle("on", touchForce); }
        else if (a === "cheat-close") { cheatsOpen = false; syncUI(); }
        else if (a === "solo" && !online) startMatch("solo", curSeed);
        else if (a === "bot" && !online) startMatch("bot", curSeed);
        else if (a === "online" && online && isHost) startMatch("online", curSeed);
        else if (a === "shuffle" && (!online || isHost)) { hideAllOv(); curSeed = randomSeed(); S = menuState(); showMenu(); publish(true); }
        else if (a === "retry" && (!online || isHost) && S.phase !== "menu") startMatch(S.kind, curSeed);
        else if (a === "again" && (!online || isHost)) startMatch(S.kind, curSeed);
        else if (a === "new" && (!online || isHost)) startMatch(S.kind, randomSeed());
        else if (a === "menu") { hideAllOv(); S = menuState(); showMenu(); publish(true); }
        else if (a === "tp-scroll" && cheatActive()) { const r = myRacer(); if (r) { r.x = L.scroll.x - 20; r.y = GY; r.vy = 0; S.cheated = true; } }
        else if (a === "tp-gate" && cheatActive()) { const r = myRacer(); if (r) { r.x = L.gate.x - 40; r.y = GY; r.vy = 0; S.cheated = true; } }
        else if (a === "win" && cheatActive()) { const r = myRacer(); if (r && S.phase === "run") { S.cheated = true; r.scroll = true; S.scrollTaken = r.seat; r.finished = true; endMatch(r.seat); } }
    }
    root.addEventListener("click", handleClick);
    root.addEventListener("change", (e) => {
        const c = e.target.closest("[data-cheat]"); if (!c || online) return;
        cheats[c.dataset.cheat] = c.checked;
        if (c.checked && S) S.cheated = true;
        syncUI();
    });

    /* ================= loop utama ================= */
    function frame(t) {
        if (destroyed) return;
        raf = requestAnimationFrame(frame);
        if (!lastT) lastT = t;
        let dt = Math.min(0.05, (t - lastT) / 1000);
        lastT = t;
        if (!S || !L) return;
        menuT += dt;
        /* partikel & daun ambient (kosmetik, semua mode) */
        leafT -= dt;
        if (leafT <= 0 && !reduceMotion) { leafT = 0.8 + Math.random(); parts.push({ x: camX + Math.random() * VW, y: -10, vx: -20 - Math.random() * 30, vy: 40 + Math.random() * 30, t: 0, life: 6, col: Math.random() < 0.5 ? "#155e6b" : "#7f1d1d", size: 2.5, kind: "leaf" }); }
        for (const p of parts) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.kind === "conf" || p.kind === "dust" || p.kind === "poof") p.vy += 500 * dt; if (p.kind === "leaf") p.x += Math.sin(p.t * 3) * 20 * dt; }
        parts = parts.filter((p) => p.t < p.life && p.y < VH + 60);

        if (hitstop > 0) hitstop -= dt;
        else if (S.phase === "count") {
            if (!helpOpen) {
                S.count -= dt;
                if (S.count <= 0) { S.phase = "run"; el.count.hidden = true; publish(true); }
            }
        } else if (S.phase === "run") {
            if (online && !isHost) guestFrame(dt);
            else if (!helpOpen) simulate(dt);
        } else if (S.phase === "menu") {
            for (const g of S.guards) stepGuard(g, dt); // attract mode
        } else if (S.phase === "pause" || S.phase === "end") {
            if (online && !isHost) guestFrame(0.0001);
        }
        /* heartbeat input guest (keepalive autopilot) */
        hbT += dt;
        if (online && !isHost && hbT > 1) { hbT = 0; if (S.phase === "run") sendInput(); }
        draw();
        hudT += dt;
        if (hudT > 0.1) { hudT = 0; hud(); }
        if (online && isHost && (S.phase === "run" || S.phase === "count")) publish(false);
    }

    /* ================= inisialisasi ================= */
    S = menuState();
    showMenu();
    hud();
    const unsubs = [];
    if (online) {
        try {
            const u1 = room.onRoom((nextRoom) => {
                roomData = nextRoom;
                try {
                    const ps = roomData?.players;
                    const arr = Array.isArray(ps) ? ps : ps && typeof ps === "object" ? Object.values(ps) : [];
                    const o = arr.find((p) => p && p.name && p.name !== playerName);
                    if (o) oppName = String(o.name).slice(0, 12);
                } catch (err) { }
            });
            if (typeof u1 === "function") unsubs.push(u1);
            if (isHost) {
                const u2 = room.onAction((action) => applyAction(action, 1));
                if (typeof u2 === "function") unsubs.push(u2);
                publish(true);
            } else {
                const u3 = room.onState((nextState) => applySnap(nextState));
                if (typeof u3 === "function") unsubs.push(u3);
            }
        } catch (e) { console.warn(e); }
    }
    raf = requestAnimationFrame(frame);

    return {
        destroy() {
            destroyed = true;
            cancelAnimationFrame(raf);
            document.removeEventListener("keydown", onKeyDown);
            document.removeEventListener("keyup", onKeyUp);
            root.removeEventListener("click", handleClick);
            for (const u of unsubs) { try { u(); } catch (e) { } }
            if (AC) { try { AC.close(); } catch (e) { } AC = null; }
            heldPointers.clear(); parts = [];
            styleEl.remove();
            root.replaceChildren();
        },
    };
}
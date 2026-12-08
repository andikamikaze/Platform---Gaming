/* ==== JS/games/cat-crash.js ==== */
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

/*
 * CAT CRASH — Angry-Birds-inspired, 2D side-scrolling, SINGLEPLAYER.
 * Template: export META + mount(root, context).
 * Setelah edit: node tools/build-games-manifest.mjs
 */

export const META = {
    id: "cat-crash",
    name: "Cat Crash",
    category: "arcade",
    catLabel: "Arcade",
    desc: "Sling cats, topple the kennels, and knock out every dog across 100 handcrafted campaign stages, then endless 101+.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 42h40" stroke="#d6d3d1" stroke-width="3"/><path d="M10 42V26m0 4l-6-6m6 6l6-6" stroke="#78716c" stroke-width="3.5"/><circle cx="26" cy="18" r="9" fill="#f59e0b" stroke="#b45309" stroke-width="2"/><path d="M20 12l-1.5-6 5 3M32 12l1.5-6-5 3" fill="#f59e0b" stroke="#b45309" stroke-width="2"/><circle cx="23" cy="17" r="1.6" fill="#292524" stroke="none"/><circle cx="29" cy="17" r="1.6" fill="#292524" stroke="none"/><rect x="34" y="30" width="10" height="12" rx="2" fill="#e8cfa7" stroke="#caa06b" stroke-width="2"/><circle cx="39" cy="26" r="5" fill="#d6d3d1" stroke="#78716c" stroke-width="2"/><path d="M35 23l-2-3m10 3l2-3" stroke="#78716c" stroke-width="2"/></svg>',
    bg: ["#fde68a", "#f59e0b"],
    bestKey: "catCrashBest",
};

const GAME_CSS = `
.cc-app{--cc-ink:#1f2937;--cc-muted:#64748b;--cc-line:rgba(148,163,184,.45);--cc-surface:rgba(255,255,255,.94);color:var(--cc-ink);font:600 11px/1.4 ui-monospace,SFMono-Regular,Menlo,monospace}
.cc-app.game-fill > .game-panel[data-board]{position:relative;display:flex;flex-direction:column;flex:1 1 auto;min-height:0;aspect-ratio:auto;width:100%;padding:52px 0 0;box-sizing:border-box;border:0;border-radius:12px;overflow:hidden;background:#f8fafc;user-select:none;-webkit-user-select:none}
.cc-app.game-fill > .game-panel[data-board]:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px);aspect-ratio:auto}
.cc-app .cc-svg{display:block;flex:1 1 0;width:100%;min-height:0;height:auto;touch-action:none}
.cc-app .cc-chip{display:inline-flex;align-items:center;gap:6px;padding:5px 9px;border:1px solid var(--cc-line);border-radius:999px;background:var(--cc-surface);color:var(--cc-muted);font:700 10px/1 ui-monospace,monospace;white-space:nowrap}
.cc-app .cc-chip b{color:var(--cc-ink);font-variant-numeric:tabular-nums}
.cc-app .cc-ammo{display:inline-flex;align-items:center;gap:6px}
.cc-app .cc-ammo button{display:inline-flex;align-items:center;justify-content:center;gap:5px;min-width:44px;padding:4px 7px;border:1px solid var(--cc-line);border-radius:9px;background:var(--cc-surface);color:var(--cc-ink);font:700 10px/1 ui-monospace,monospace;cursor:pointer}
.cc-app .cc-ammo button:hover:not(:disabled){border-color:#4f46e5;color:#4f46e5}
.cc-app .cc-ammo button.sel{border-color:#4f46e5;background:#eef2ff;color:#4f46e5;box-shadow:0 0 0 2px rgba(79,70,229,.18)}
.cc-app .cc-ammo button:disabled{opacity:.45;cursor:not-allowed}
.cc-app .cc-ammo button .n{min-width:1ch;text-align:center;font-variant-numeric:tabular-nums}
.cc-app .cc-val{display:inline-flex;align-items:center;padding:5px 9px;border:1px solid var(--cc-line);border-radius:999px;background:var(--cc-surface);color:var(--cc-ink);font:700 10px/1 ui-monospace,monospace;font-variant-numeric:tabular-nums}
.cc-app .cc-banner{position:absolute;left:50%;top:60px;z-index:2;max-width:calc(100% - 28px);transform:translateX(-50%);pointer-events:none}
.cc-app .cc-card{padding:10px 16px;border:1px solid var(--cc-line);border-radius:12px;background:var(--cc-surface);color:var(--cc-ink);text-align:center;box-shadow:0 8px 28px rgba(15,23,42,.16)}
.cc-app .cc-card h3{margin:0;font-size:12px;font-weight:800}
.cc-app .cc-card p{margin:4px 0 0;color:var(--cc-muted);font-size:10px}
.cc-app .cc-pop{fill:#b45309;font:800 15px/1 ui-monospace,monospace;paint-order:stroke;stroke:#fff;stroke-width:3px}
.cc-app .cc-ring{opacity:.9}
.cc-app .cc-debris{opacity:.85}
.cc-app .cc-streak{opacity:.8}
@media (max-width:640px){
  .cc-app.game-fill > .game-panel[data-board]{padding-top:46px}
  .cc-app .gui-info{gap:4px}
  .cc-app .gui-info .cc-chip,.cc-app .gui-info .cc-val{padding:4px 6px;font-size:9px}
  .cc-app .cc-ammo{gap:4px}
  .cc-app .cc-ammo button{min-width:36px;padding:3px 5px}
  .cc-app .cc-banner{top:52px}
  .cc-app .cc-card{padding:8px 12px}
}
`;

export function mount(root, context = {}) {
    const { onExit = () => { } } = context;

    /* ---------- konstanta dunia (side-scrolling) ---------- */
    const VIEW_W = 960, VIEW_H = 540, WORLD_W = 1760;
    const GROUND = 470, GRAV = 980, CAP = 1250;
    const ANCHOR = { x: 150, y: 352 };
    const CAM_MAX = WORLD_W - VIEW_W;
    const CAT_KEYS = ["tabby", "zip", "chunk", "boom"];
    const CATS = {
        tabby: { r: 13, mul: 1.0, damp: 0.60, rest: 0.35, fill: "#f59e0b", line: "#b45309" },
        zip: { r: 11, mul: 0.85, damp: 0.55, rest: 0.40, fill: "#475569", line: "#1e293b" },
        chunk: { r: 17, mul: 2.2, damp: 0.82, rest: 0.15, fill: "#a8a29e", line: "#57534e" },
        boom: { r: 15, mul: 0.9, damp: 0.50, rest: 0.35, fill: "#fafaf9", line: "#64748b" },
    };
    const DOG_KINDS = {
        small: { r: 14, hp: 2, score: 500, fill: "#d6d3d1", line: "#78716c" },
        bulldog: { r: 16, hp: 4, score: 800, fill: "#a8a29e", line: "#57534e" },
        boss: { r: 18, hp: 6, score: 1500, fill: "#fbbf24", line: "#b45309", gold: true },
    };
    const MATS = {
        wood: { hp: 3, score: 50, fill: "#e8cfa7", line: "#caa06b" },
        glass: { hp: 1, score: 30, fill: "#dbeafe", line: "#93c5fd" },
        stone: { hp: 6, score: 80, fill: "#e2e8f0", line: "#94a3b8" },
    };

    /* ---------- level handcrafted (tanpa RNG geometri, dijamin solvable) ---------- */
    const B = (mat, x, y, w, h) => ({ x, y, w, h, mat, hp: MATS[mat].hp, max: MATS[mat].hp });
    const D = (kind, x, y) => ({ x, y, kind, r: DOG_KINDS[kind].r, hp: DOG_KINDS[kind].hp, max: DOG_KINDS[kind].hp });

    /* ---------- kampanye: 100 stage handcrafted + endless 101+ ---------- */
    const CAMPAIGN_LEVELS = 100;
    /* Loadout ammo per tier: [tabby, zip, chunk, boom]. */
    const AMMO_T1 = [1, 1, 1, 1], AMMO_T2 = [2, 1, 1, 1], AMMO_T3 = [2, 1, 1, 2],
        AMMO_T4 = [2, 2, 1, 2], AMMO_T5 = [3, 2, 1, 2], AMMO_T6 = [3, 2, 2, 3], AMMO_T7 = [4, 3, 2, 4];

    /* Shorthand arena: kolom dari tanah, kolom di atas baseY, balok, kennel, dog. */
    const P = (mat, x, h, w = 16) => B(mat, x, GROUND - h, w, h);
    const C = (mat, x, baseY, h, w = 16) => B(mat, x, baseY - h, w, h);
    const R = (mat, x, y, w, t = 16) => B(mat, x, y, w, t);
    const K9 = (mat, x, h = 80, w = 110) => [P(mat, x, h), P(mat, x + w - 16, h), R(mat, x - 8, GROUND - h - 16, w + 16)];
    const DG = (kind, x, baseY = GROUND) => D(kind, x, baseY - DOG_KINDS[kind].r);

    const LEVELS = [
        // 1-10 · Warm-up Yard
        {
            name: "First Paw", ammo: AMMO_T1,
            blocks: [...K9("wood", 760, 64, 100)],
            dogs: [DG("small", 810)]
        },
        {
            name: "Twin Tents", ammo: AMMO_T1,
            blocks: [...K9("wood", 720, 64, 96), ...K9("wood", 1100, 64, 96)],
            dogs: [DG("small", 768), DG("small", 1148)]
        },
        {
            name: "Roof Cat", ammo: AMMO_T1,
            blocks: [...K9("wood", 780, 80, 110)],
            dogs: [DG("small", 835), DG("small", 835, 374)]
        },
        {
            name: "Glass House", ammo: AMMO_T1,
            blocks: [...K9("glass", 820, 64, 110)],
            dogs: [DG("bulldog", 875)]
        },
        {
            name: "High Perch", ammo: AMMO_T1,
            blocks: [P("wood", 900, 150), R("wood", 860, 304, 130)],
            dogs: [DG("small", 925, 304), DG("small", 1020)]
        },
        {
            name: "Double Decker", ammo: AMMO_T1,
            blocks: [...K9("wood", 780, 64, 110), C("wood", 780, 390, 64), C("wood", 874, 390, 64), R("wood", 772, 310, 126)],
            dogs: [DG("small", 835), DG("small", 835, 390)]
        },
        {
            name: "Wide Yard", ammo: AMMO_T1,
            blocks: [...K9("wood", 760, 80, 180)],
            dogs: [DG("small", 810), DG("small", 890)]
        },
        {
            name: "Twin Towers", ammo: AMMO_T1,
            blocks: [...K9("wood", 720, 112, 90), ...K9("wood", 1120, 112, 90)],
            dogs: [DG("small", 765, 342), DG("bulldog", 1165, 342)]
        },
        {
            name: "Stone Gate", ammo: AMMO_T1,
            blocks: [P("stone", 820, 80), R("wood", 812, 374, 156)],
            dogs: [DG("small", 930)]
        },
        {
            name: "Mini Fort", ammo: AMMO_T1,
            blocks: [...K9("wood", 740, 80, 110), ...K9("glass", 1120, 64, 100)],
            dogs: [DG("small", 795), DG("bulldog", 1170)]
        },
        // 11-20 · Glass Gardens & bulldog intro
        {
            name: "Glass Tower", ammo: AMMO_T1,
            blocks: [...K9("glass", 760, 96, 100), C("glass", 760, 358, 64), C("glass", 844, 358, 64), R("glass", 752, 278, 116)],
            dogs: [DG("bulldog", 810), DG("small", 810, 358)]
        },
        {
            name: "Cat Walk", ammo: AMMO_T1,
            blocks: [P("wood", 800, 112), R("wood", 760, 342, 140), P("wood", 1040, 64), R("wood", 1000, 390, 140)],
            dogs: [DG("small", 860, 342), DG("bulldog", 1100, 390)]
        },
        {
            name: "Far Corner", ammo: AMMO_T1,
            blocks: [...K9("wood", 1380, 80, 110)],
            dogs: [DG("bulldog", 1435), DG("small", 1435, 374)]
        },
        {
            name: "Split Yard", ammo: AMMO_T1,
            blocks: [...K9("glass", 700, 80, 100), ...K9("wood", 1300, 80, 100)],
            dogs: [DG("small", 750), DG("bulldog", 1350)]
        },
        {
            name: "Bulldog Bunker", ammo: AMMO_T1,
            blocks: [P("glass", 820, 64), P("stone", 920, 64), R("stone", 812, 390, 126)],
            dogs: [DG("bulldog", 870)]
        },
        {
            name: "Stair Steps", ammo: AMMO_T1,
            blocks: [P("wood", 780, 64), R("wood", 770, 390, 120), C("wood", 840, 390, 64), R("wood", 830, 310, 120), C("wood", 900, 310, 64), R("wood", 890, 230, 120)],
            dogs: [DG("small", 810, 390), DG("bulldog", 950, 230)]
        },
        {
            name: "Hanging Roof", ammo: AMMO_T1,
            blocks: [P("wood", 840, 128), R("wood", 800, 326, 180)],
            dogs: [DG("bulldog", 920), DG("small", 920, 326)]
        },
        {
            name: "Twin Glass", ammo: AMMO_T1,
            blocks: [...K9("glass", 720, 80, 90), ...K9("glass", 1120, 80, 90)],
            dogs: [DG("bulldog", 765), DG("bulldog", 1165)]
        },
        {
            name: "The Chimney", ammo: AMMO_T1,
            blocks: [P("wood", 900, 160), P("wood", 948, 160), R("wood", 892, 294, 72)],
            dogs: [DG("small", 920, 294), DG("small", 1040)]
        },
        {
            name: "Gate Crasher", ammo: AMMO_T1,
            blocks: [P("stone", 780, 96, 24), ...K9("wood", 880, 64, 100)],
            dogs: [DG("bulldog", 850), DG("small", 930)]
        },
        // 21-30 · Brick Row
        {
            name: "Stone Posts", ammo: AMMO_T2,
            blocks: [...K9("stone", 780, 80, 110)],
            dogs: [DG("small", 835), DG("bulldog", 835, 374)]
        },
        {
            name: "Behind the Wall", ammo: AMMO_T2,
            blocks: [P("stone", 760, 96, 28), ...K9("wood", 880, 64, 100)],
            dogs: [DG("bulldog", 820), DG("small", 930)]
        },
        {
            name: "Two Bunkers", ammo: AMMO_T2,
            blocks: [...K9("stone", 720, 64, 100), ...K9("stone", 1140, 64, 100)],
            dogs: [DG("bulldog", 770), DG("bulldog", 1190)]
        },
        {
            name: "Cross Beam", ammo: AMMO_T2,
            blocks: [P("wood", 800, 112), P("wood", 1000, 112), R("stone", 790, 342, 230)],
            dogs: [DG("small", 860, 342), DG("small", 940, 342), DG("bulldog", 900)]
        },
        {
            name: "Dog Pile", ammo: AMMO_T2,
            blocks: [P("wood", 820, 80), P("wood", 940, 80), R("wood", 812, 374, 146), C("wood", 840, 374, 64), R("wood", 812, 294, 146)],
            dogs: [DG("bulldog", 876), DG("small", 876, 374), DG("small", 876, 294)]
        },
        {
            name: "The Porch", ammo: AMMO_T2,
            blocks: [P("wood", 800, 64), P("wood", 1040, 64), R("wood", 792, 390, 256)],
            dogs: [DG("small", 850), DG("bulldog", 1000)]
        },
        {
            name: "Split Levels", ammo: AMMO_T2,
            blocks: [...K9("wood", 700, 80, 100), P("stone", 1150, 128), R("wood", 1110, 326, 180)],
            dogs: [DG("small", 750), DG("bulldog", 1200, 326)]
        },
        {
            name: "Stone Cage", ammo: AMMO_T2,
            blocks: [P("stone", 800, 96), P("stone", 920, 96), R("glass", 792, 358, 146)],
            dogs: [DG("bulldog", 860)]
        },
        {
            name: "Tower & Tunnel", ammo: AMMO_T2,
            blocks: [...K9("stone", 760, 112, 100), P("wood", 1000, 64), R("wood", 992, 390, 140)],
            dogs: [DG("bulldog", 810), DG("small", 1060)]
        },
        {
            name: "Bulldog Duo", ammo: AMMO_T2,
            blocks: [...K9("wood", 760, 80, 110), ...K9("stone", 1120, 80, 110)],
            dogs: [DG("bulldog", 815), DG("bulldog", 1175, 374)]
        },
        // 31-40 · Twin Yards
        {
            name: "Twin Yards", ammo: AMMO_T2,
            blocks: [...K9("wood", 700, 80, 110), ...K9("wood", 1150, 80, 110)],
            dogs: [DG("small", 755), DG("bulldog", 1205), DG("small", 1205, 374)]
        },
        {
            name: "Over and Under", ammo: AMMO_T2,
            blocks: [P("wood", 780, 128), R("wood", 770, 326, 160), ...K9("stone", 1050, 64, 100)],
            dogs: [DG("small", 850, 326), DG("small", 850), DG("bulldog", 1100)]
        },
        {
            name: "The Long Yard", ammo: AMMO_T2,
            blocks: [...K9("glass", 680, 64, 90), ...K9("glass", 1000, 80, 100), ...K9("wood", 1320, 96, 110)],
            dogs: [DG("bulldog", 725), DG("small", 1050), DG("small", 1375), DG("bulldog", 1375, 358)]
        },
        {
            name: "Double Gate", ammo: AMMO_T2,
            blocks: [P("stone", 760, 96), P("stone", 1040, 96), R("wood", 752, 358, 304)],
            dogs: [DG("small", 820), DG("small", 960), DG("bulldog", 900)]
        },
        {
            name: "Bridge Outpost", ammo: AMMO_T2,
            blocks: [P("wood", 800, 112), P("wood", 1100, 112), R("wood", 790, 342, 320)],
            dogs: [DG("small", 880, 342), DG("bulldog", 1020, 342), DG("small", 950)]
        },
        {
            name: "High and Low", ammo: AMMO_T2,
            blocks: [...K9("stone", 720, 128, 100), ...K9("wood", 1150, 48, 100)],
            dogs: [DG("bulldog", 770), DG("small", 770, 326), DG("small", 1200)]
        },
        {
            name: "Stone Twins", ammo: AMMO_T2,
            blocks: [...K9("stone", 700, 96, 100), ...K9("stone", 1150, 96, 100)],
            dogs: [DG("bulldog", 750), DG("bulldog", 1200), DG("small", 1200, 358)]
        },
        {
            name: "The Alley", ammo: AMMO_T2,
            blocks: [P("stone", 820, 80), P("stone", 980, 80), R("wood", 812, 374, 186), ...K9("wood", 1100, 64, 100)],
            dogs: [DG("small", 900), DG("bulldog", 1150), DG("small", 1150, 390)]
        },
        {
            name: "Stacked Bunker", ammo: AMMO_T2,
            blocks: [...K9("stone", 760, 64, 110), C("stone", 760, 390, 64), C("stone", 854, 390, 64), R("wood", 752, 310, 126), P("glass", 1100, 96)],
            dogs: [DG("bulldog", 815), DG("small", 815, 390), DG("small", 1150)]
        },
        {
            name: "Three Posts", ammo: AMMO_T2,
            blocks: [P("wood", 760, 64), R("wood", 752, 390, 120), P("wood", 900, 96), R("wood", 892, 358, 160), P("wood", 1040, 128), R("wood", 1032, 326, 120)],
            dogs: [DG("small", 810), DG("bulldog", 950), DG("small", 1080)]
        },
        // 41-50 · Bulldog Barracks
        {
            name: "Bulldog Barracks", ammo: AMMO_T3,
            blocks: [...K9("wood", 720, 80, 120), ...K9("stone", 1120, 80, 120)],
            dogs: [DG("bulldog", 780), DG("small", 780, 374), DG("bulldog", 1180), DG("small", 1180, 374)]
        },
        {
            name: "Triple Kennel", ammo: AMMO_T3,
            blocks: [...K9("glass", 680, 64, 90), ...K9("wood", 950, 80, 100), ...K9("stone", 1250, 96, 110)],
            dogs: [DG("bulldog", 725), DG("bulldog", 1000), DG("small", 1000, 374), DG("small", 1305)]
        },
        {
            name: "The Big Yard", ammo: AMMO_T3,
            blocks: [...K9("wood", 720, 96, 140), ...K9("stone", 1200, 64, 120)],
            dogs: [DG("small", 770), DG("bulldog", 820), DG("bulldog", 1260), DG("small", 1260, 390)]
        },
        {
            name: "Roof Runners", ammo: AMMO_T3,
            blocks: [P("wood", 760, 112), P("wood", 980, 112), R("wood", 750, 342, 246)],
            dogs: [DG("small", 820, 342), DG("bulldog", 900, 342), DG("small", 940, 342), DG("bulldog", 860)]
        },
        {
            name: "The Big Kennel", ammo: [3, 1, 1, 3],
            blocks: [P("stone", 950, 80, 20), P("stone", 1150, 80, 20), P("stone", 1350, 80, 20), P("stone", 1580, 80, 20),
                R("wood", 942, 374, 236), R("wood", 1342, 374, 266),
                C("wood", 1000, 374, 64), C("wood", 1120, 374, 64), R("wood", 992, 294, 152),
                C("glass", 1400, 374, 64), C("glass", 1520, 374, 64), R("wood", 1392, 294, 150)],
            dogs: [DG("boss", 1260), DG("small", 1200), DG("small", 1050), DG("bulldog", 1470), DG("small", 1068, 294), DG("bulldog", 1466, 294)]
        },
        {
            name: "Stone Balcony", ammo: AMMO_T3,
            blocks: [...K9("stone", 760, 64, 110), C("stone", 820, 390, 80), R("wood", 760, 310, 180), ...K9("wood", 1200, 80, 100)],
            dogs: [DG("bulldog", 815), DG("small", 850, 310), DG("bulldog", 1250), DG("small", 1250, 374)]
        },
        {
            name: "Stone Fort", ammo: AMMO_T3,
            blocks: [P("stone", 740, 96), P("stone", 940, 96), R("stone", 732, 358, 224), ...K9("wood", 1150, 64, 100)],
            dogs: [DG("bulldog", 820), DG("small", 840, 358), DG("bulldog", 1200), DG("small", 1200, 390)]
        },
        {
            name: "Balcony", ammo: AMMO_T3,
            blocks: [P("wood", 800, 128), R("wood", 790, 326, 180), P("wood", 1100, 64), R("wood", 1092, 390, 140)],
            dogs: [DG("small", 850, 326), DG("bulldog", 850), DG("bulldog", 1150, 390), DG("small", 1150)]
        },
        {
            name: "The Gauntlet", ammo: AMMO_T3,
            blocks: [...K9("glass", 680, 64, 90), ...K9("wood", 950, 80, 100), ...K9("stone", 1240, 96, 110)],
            dogs: [DG("bulldog", 725), DG("small", 725, 390), DG("bulldog", 1000), DG("bulldog", 1295)]
        },
        {
            name: "Boss Yard", ammo: AMMO_T3,
            blocks: [...K9("stone", 800, 80, 130), ...K9("wood", 1200, 64, 110)],
            dogs: [DG("boss", 865), DG("small", 865, 374), DG("bulldog", 1255), DG("small", 1255, 390)]
        },
        // 51-60 · Stone Forts
        {
            name: "Fortress Gate", ammo: AMMO_T4,
            blocks: [P("stone", 760, 112, 24), P("stone", 980, 112, 24), R("stone", 752, 342, 252)],
            dogs: [DG("bulldog", 820), DG("small", 920), DG("small", 870, 342)]
        },
        {
            name: "Triple Tower", ammo: AMMO_T4,
            blocks: [...K9("wood", 700, 96, 90), ...K9("stone", 950, 96, 100), ...K9("glass", 1200, 96, 100)],
            dogs: [DG("bulldog", 745), DG("bulldog", 1000), DG("small", 1000, 358), DG("bulldog", 1250)]
        },
        {
            name: "The Keep", ammo: AMMO_T4,
            blocks: [P("stone", 780, 96), P("stone", 900, 96), R("stone", 772, 358, 146), C("stone", 820, 358, 64), R("wood", 772, 278, 146)],
            dogs: [DG("bulldog", 865), DG("small", 865, 358), DG("small", 865, 278)]
        },
        {
            name: "Split Fort", ammo: AMMO_T4,
            blocks: [...K9("stone", 700, 80, 110), ...K9("stone", 1150, 80, 110)],
            dogs: [DG("bulldog", 755), DG("small", 755, 374), DG("bulldog", 1205), DG("small", 1205, 374)]
        },
        {
            name: "Bulldog Row", ammo: AMMO_T4,
            blocks: [...K9("wood", 680, 64, 90), ...K9("wood", 880, 64, 90), ...K9("stone", 1080, 64, 90), ...K9("wood", 1280, 64, 90)],
            dogs: [DG("bulldog", 725), DG("bulldog", 925), DG("bulldog", 1125), DG("bulldog", 1325)]
        },
        {
            name: "Glass Fort", ammo: AMMO_T4,
            blocks: [...K9("glass", 720, 96, 100), ...K9("glass", 1000, 96, 100), ...K9("glass", 1280, 96, 100)],
            dogs: [DG("bulldog", 770), DG("bulldog", 1050), DG("small", 1050, 358), DG("bulldog", 1330)]
        },
        {
            name: "The Rampart", ammo: AMMO_T4,
            blocks: [P("stone", 760, 64), P("stone", 860, 64), P("stone", 960, 64), R("wood", 752, 390, 224), ...K9("wood", 1150, 80, 100)],
            dogs: [DG("small", 800), DG("bulldog", 900), DG("small", 900, 390), DG("bulldog", 1200)]
        },
        {
            name: "Twin Courtyard", ammo: AMMO_T4,
            blocks: [...K9("wood", 700, 80, 100), ...K9("stone", 900, 80, 100), ...K9("wood", 1200, 80, 100)],
            dogs: [DG("bulldog", 750), DG("bulldog", 950), DG("bulldog", 1250), DG("small", 1250, 374)]
        },
        {
            name: "Siege Yard", ammo: AMMO_T4,
            blocks: [P("stone", 740, 96), R("stone", 732, 358, 160), ...K9("wood", 960, 80, 100), ...K9("stone", 1240, 96, 110)],
            dogs: [DG("small", 800), DG("bulldog", 1010), DG("small", 1010, 374), DG("bulldog", 1295)]
        },
        {
            name: "Boss Bunker", ammo: AMMO_T4,
            blocks: [P("stone", 780, 96), P("stone", 940, 96), R("stone", 772, 358, 186), ...K9("wood", 1180, 80, 110)],
            dogs: [DG("boss", 860), DG("small", 860, 358), DG("bulldog", 1235), DG("small", 1235, 374)]
        },
        // 61-70 · Sky Kennels
        {
            name: "Sky Kennel", ammo: AMMO_T4,
            blocks: [...K9("wood", 720, 160, 100), ...K9("glass", 1000, 96, 100)],
            dogs: [DG("bulldog", 770), DG("small", 770, 294), DG("bulldog", 1050), DG("small", 1050, 358)]
        },
        {
            name: "Tower Stack", ammo: AMMO_T4,
            blocks: [...K9("wood", 760, 64, 110), C("wood", 760, 390, 64), C("wood", 854, 390, 64), R("wood", 752, 310, 126), ...K9("stone", 1100, 64, 110)],
            dogs: [DG("bulldog", 815), DG("small", 815, 390), DG("bulldog", 1155), DG("small", 1155, 390)]
        },
        {
            name: "High Wire", ammo: AMMO_T4,
            blocks: [P("wood", 800, 160), P("wood", 1100, 160), R("wood", 790, 294, 320)],
            dogs: [DG("small", 860, 294), DG("bulldog", 960, 294), DG("small", 1040, 294), DG("bulldog", 900)]
        },
        {
            name: "Cloud Fort", ammo: AMMO_T4,
            blocks: [...K9("stone", 700, 128, 110), ...K9("wood", 1000, 96, 100)],
            dogs: [DG("bulldog", 755), DG("small", 755, 326), DG("bulldog", 1050), DG("small", 1050, 358)]
        },
        {
            name: "Twin Spires", ammo: AMMO_T4,
            blocks: [...K9("wood", 700, 112, 90), ...K9("wood", 1200, 112, 90)],
            dogs: [DG("bulldog", 745), DG("small", 745, 342), DG("bulldog", 1245), DG("small", 1245, 342)]
        },
        {
            name: "The Aviary", ammo: AMMO_T4,
            blocks: [...K9("glass", 720, 128, 100), ...K9("glass", 980, 128, 100), ...K9("glass", 1240, 128, 100)],
            dogs: [DG("small", 770, 326), DG("bulldog", 1030, 326), DG("small", 1290, 326), DG("bulldog", 900)]
        },
        {
            name: "Skylight", ammo: AMMO_T4,
            blocks: [P("wood", 820, 128), R("glass", 810, 326, 180), ...K9("stone", 1120, 80, 110)],
            dogs: [DG("bulldog", 880), DG("small", 880, 326), DG("bulldog", 1175), DG("small", 1175, 374)]
        },
        {
            name: "Long Fall", ammo: AMMO_T4,
            blocks: [...K9("stone", 760, 160, 110), ...K9("wood", 1120, 80, 100)],
            dogs: [DG("bulldog", 815), DG("small", 815, 294), DG("bulldog", 1170), DG("small", 1170, 374)]
        },
        {
            name: "Tower Maze", ammo: AMMO_T4,
            blocks: [...K9("wood", 680, 96, 90), ...K9("stone", 860, 128, 100), ...K9("wood", 1080, 64, 90), ...K9("stone", 1280, 96, 100)],
            dogs: [DG("bulldog", 725), DG("bulldog", 910), DG("small", 910, 326), DG("bulldog", 1125), DG("bulldog", 1330)]
        },
        {
            name: "Boss Tower", ammo: AMMO_T4,
            blocks: [...K9("stone", 760, 128, 120), ...K9("wood", 1150, 96, 110)],
            dogs: [DG("boss", 820), DG("small", 820, 326), DG("bulldog", 1205), DG("small", 1205, 358)]
        },
        // 71-80 · Gauntlet
        {
            name: "Gauntlet I", ammo: AMMO_T5,
            blocks: [...K9("wood", 680, 64, 90), ...K9("stone", 880, 80, 100), ...K9("wood", 1100, 96, 100), ...K9("stone", 1320, 64, 90)],
            dogs: [DG("bulldog", 725), DG("bulldog", 930), DG("small", 930, 374), DG("bulldog", 1150), DG("bulldog", 1365)]
        },
        {
            name: "Gauntlet II", ammo: AMMO_T5,
            blocks: [...K9("glass", 680, 96, 90), ...K9("wood", 900, 96, 100), ...K9("stone", 1140, 96, 100), ...K9("glass", 1380, 96, 90)],
            dogs: [DG("bulldog", 725), DG("bulldog", 950), DG("bulldog", 1190), DG("small", 1190, 358), DG("bulldog", 1425)]
        },
        {
            name: "Three Yards", ammo: AMMO_T5,
            blocks: [...K9("wood", 700, 80, 110), ...K9("stone", 980, 80, 110), ...K9("wood", 1260, 80, 110)],
            dogs: [DG("bulldog", 755), DG("small", 755, 374), DG("bulldog", 1035), DG("small", 1035, 374), DG("bulldog", 1315)]
        },
        {
            name: "Stone Gauntlet", ammo: AMMO_T5,
            blocks: [P("stone", 720, 96), R("stone", 712, 358, 180), ...K9("stone", 940, 80, 100), ...K9("stone", 1180, 96, 110), ...K9("stone", 1420, 64, 90)],
            dogs: [DG("bulldog", 800), DG("bulldog", 990), DG("bulldog", 1235), DG("small", 1235, 358), DG("bulldog", 1465)]
        },
        {
            name: "Crossfire", ammo: AMMO_T5,
            blocks: [P("wood", 760, 128), R("wood", 750, 326, 160), P("stone", 1080, 128), R("wood", 1070, 326, 160), ...K9("wood", 900, 64, 100)],
            dogs: [DG("small", 820, 326), DG("bulldog", 950), DG("small", 1130, 326), DG("bulldog", 950, 390), DG("small", 1040)]
        },
        {
            name: "The Long March", ammo: AMMO_T5,
            blocks: [...K9("wood", 660, 64, 90), ...K9("stone", 860, 80, 100), ...K9("wood", 1080, 96, 100), ...K9("stone", 1300, 80, 100), ...K9("wood", 1500, 64, 90)],
            dogs: [DG("bulldog", 705), DG("bulldog", 910), DG("bulldog", 1130), DG("small", 1130, 358), DG("bulldog", 1350)]
        },
        {
            name: "Kennel Row", ammo: AMMO_T5,
            blocks: [...K9("wood", 700, 64, 90), ...K9("wood", 850, 64, 90), ...K9("stone", 1000, 64, 90), ...K9("wood", 1150, 64, 90), ...K9("stone", 1300, 64, 90)],
            dogs: [DG("bulldog", 745), DG("small", 895), DG("bulldog", 1045), DG("small", 1195), DG("bulldog", 1345)]
        },
        {
            name: "Boss Row", ammo: [3, 2, 1, 3],
            blocks: [...K9("stone", 720, 80, 110), ...K9("wood", 960, 80, 100), ...K9("stone", 1200, 80, 110), ...K9("wood", 1440, 80, 100)],
            dogs: [DG("boss", 775), DG("bulldog", 1010), DG("boss", 1255), DG("bulldog", 1490), DG("small", 1490, 374)]
        },
        {
            name: "Fortress Row", ammo: AMMO_T5,
            blocks: [...K9("stone", 700, 96, 100), ...K9("stone", 900, 96, 100), ...K9("stone", 1100, 96, 100), ...K9("stone", 1300, 96, 100)],
            dogs: [DG("bulldog", 750), DG("bulldog", 950), DG("bulldog", 1150), DG("small", 1150, 358), DG("bulldog", 1350)]
        },
        {
            name: "Warden's Yard", ammo: AMMO_T5,
            blocks: [P("stone", 760, 112), P("stone", 980, 112), R("stone", 752, 342, 252), ...K9("wood", 1180, 96, 110), ...K9("stone", 1440, 64, 90)],
            dogs: [DG("bulldog", 820), DG("small", 920), DG("small", 870, 342), DG("bulldog", 1235), DG("boss", 1485)]
        },
        // 81-90 · Boss Yards
        {
            name: "Boss Gate", ammo: AMMO_T6,
            blocks: [P("stone", 800, 96), P("stone", 960, 96), R("stone", 792, 358, 186), ...K9("wood", 1200, 80, 110)],
            dogs: [DG("boss", 880), DG("small", 880, 358), DG("bulldog", 1255), DG("small", 1255, 374)]
        },
        {
            name: "Twin Bosses", ammo: AMMO_T6,
            blocks: [...K9("stone", 720, 80, 110), ...K9("stone", 1100, 80, 110), ...K9("wood", 1420, 64, 100)],
            dogs: [DG("boss", 775), DG("boss", 1155), DG("bulldog", 1470), DG("small", 1470, 390)]
        },
        {
            name: "Boss Spire", ammo: AMMO_T6,
            blocks: [...K9("stone", 760, 128, 120), ...K9("wood", 1120, 96, 100), ...K9("stone", 1400, 64, 90)],
            dogs: [DG("boss", 820), DG("small", 820, 326), DG("bulldog", 1170), DG("small", 1170, 358), DG("bulldog", 1445)]
        },
        {
            name: "Boss Fort", ammo: AMMO_T6,
            blocks: [P("stone", 740, 96), P("stone", 940, 96), R("stone", 732, 358, 224), ...K9("wood", 1150, 80, 110), ...K9("stone", 1450, 64, 90)],
            dogs: [DG("boss", 840), DG("small", 840, 358), DG("bulldog", 1205), DG("small", 1205, 374), DG("boss", 1495)]
        },
        {
            name: "Bulldog Boss", ammo: AMMO_T6,
            blocks: [...K9("wood", 700, 80, 100), ...K9("stone", 950, 80, 110), ...K9("wood", 1220, 80, 100), ...K9("wood", 1450, 64, 90)],
            dogs: [DG("bulldog", 750), DG("boss", 1005), DG("bulldog", 1270), DG("small", 1270, 374), DG("bulldog", 1495)]
        },
        {
            name: "The Citadel", ammo: AMMO_T6,
            blocks: [P("stone", 760, 112), P("stone", 980, 112), R("stone", 752, 342, 252), C("stone", 840, 342, 64), R("wood", 752, 262, 252), ...K9("wood", 1250, 96, 110)],
            dogs: [DG("bulldog", 870), DG("small", 870, 342), DG("small", 870, 262), DG("boss", 1305), DG("small", 1305, 358)]
        },
        {
            name: "Boss Alley", ammo: AMMO_T6,
            blocks: [P("stone", 740, 80), P("stone", 900, 80), R("wood", 732, 374, 186), ...K9("stone", 1120, 80, 110), ...K9("wood", 1400, 64, 100)],
            dogs: [DG("boss", 820), DG("bulldog", 1175), DG("boss", 1450), DG("small", 1450, 390), DG("small", 900, 374)]
        },
        {
            name: "Double Boss", ammo: AMMO_T6,
            blocks: [...K9("stone", 720, 96, 110), ...K9("wood", 1000, 80, 100), ...K9("stone", 1280, 96, 110)],
            dogs: [DG("boss", 775), DG("bulldog", 1050), DG("boss", 1335), DG("small", 1335, 358), DG("bulldog", 1500)]
        },
        {
            name: "Last Bunker", ammo: AMMO_T6,
            blocks: [P("stone", 760, 128), P("stone", 1000, 128), R("stone", 752, 326, 264), ...K9("wood", 1250, 80, 110)],
            dogs: [DG("boss", 880), DG("small", 880, 326), DG("bulldog", 1305), DG("small", 1305, 374), DG("boss", 1500)]
        },
        {
            name: "Warden's Keep", ammo: AMMO_T6,
            blocks: [...K9("stone", 700, 96, 100), ...K9("stone", 900, 96, 100), ...K9("stone", 1100, 96, 100), ...K9("wood", 1300, 96, 100)],
            dogs: [DG("boss", 750), DG("bulldog", 950), DG("boss", 1150), DG("bulldog", 1350), DG("small", 1350, 358)]
        },
        // 91-100 · Final Kennel
        {
            name: "The Wall", ammo: AMMO_T7,
            blocks: [P("stone", 760, 112, 28), P("stone", 880, 112, 28), P("stone", 1000, 112, 28), R("wood", 752, 342, 276), ...K9("wood", 1250, 80, 110), ...K9("stone", 1500, 64, 90)],
            dogs: [DG("bulldog", 820), DG("small", 940), DG("small", 880, 342), DG("bulldog", 1305), DG("boss", 1545)]
        },
        {
            name: "Broken Fort", ammo: AMMO_T7,
            blocks: [...K9("stone", 700, 96, 100), P("glass", 850, 96), ...K9("wood", 1000, 80, 100), ...K9("stone", 1250, 96, 110)],
            dogs: [DG("boss", 755), DG("bulldog", 900), DG("bulldog", 1050), DG("small", 1050, 374), DG("boss", 1305)]
        },
        {
            name: "Boss Compound", ammo: AMMO_T7,
            blocks: [...K9("stone", 680, 80, 100), ...K9("wood", 900, 80, 100), ...K9("stone", 1120, 80, 100), ...K9("wood", 1340, 80, 100)],
            dogs: [DG("boss", 735), DG("bulldog", 955), DG("boss", 1175), DG("bulldog", 1395), DG("small", 1395, 374)]
        },
        {
            name: "Steel Kennel", ammo: AMMO_T7,
            blocks: [P("stone", 760, 96), P("stone", 920, 96), R("stone", 752, 358, 186), ...K9("stone", 1150, 96, 110), ...K9("wood", 1420, 64, 100)],
            dogs: [DG("boss", 840), DG("small", 840, 358), DG("boss", 1205), DG("small", 1205, 358), DG("bulldog", 1470)]
        },
        {
            name: "The Deep Yard", ammo: AMMO_T7,
            blocks: [...K9("stone", 700, 112, 110), ...K9("stone", 950, 112, 110), ...K9("stone", 1200, 112, 110), ...K9("wood", 1450, 64, 90)],
            dogs: [DG("boss", 755), DG("boss", 1005), DG("boss", 1255), DG("small", 1255, 342), DG("bulldog", 1495)]
        },
        {
            name: "Triple Boss", ammo: AMMO_T7,
            blocks: [...K9("stone", 720, 96, 110), ...K9("wood", 980, 96, 100), ...K9("stone", 1240, 96, 110)],
            dogs: [DG("boss", 775), DG("boss", 1030), DG("boss", 1295), DG("small", 1295, 358), DG("bulldog", 1500)]
        },
        {
            name: "Endgame", ammo: AMMO_T7,
            blocks: [P("stone", 760, 128), P("stone", 960, 128), R("stone", 752, 326, 224), ...K9("wood", 1180, 96, 110), ...K9("stone", 1440, 96, 110)],
            dogs: [DG("boss", 860), DG("boss", 860, 326), DG("boss", 1235), DG("boss", 1495), DG("small", 1495, 358)]
        },
        {
            name: "Grand Kennel", ammo: AMMO_T7,
            blocks: [...K9("stone", 700, 80, 100), ...K9("wood", 880, 80, 100), ...K9("stone", 1060, 80, 100), ...K9("wood", 1240, 80, 100), ...K9("stone", 1420, 80, 100)],
            dogs: [DG("boss", 750), DG("bulldog", 930), DG("boss", 1110), DG("bulldog", 1290), DG("boss", 1470)]
        },
        {
            name: "Apocalypse", ammo: AMMO_T7,
            blocks: [...K9("stone", 680, 96, 100), ...K9("stone", 860, 96, 100), ...K9("stone", 1040, 96, 100), ...K9("stone", 1220, 96, 100), ...K9("stone", 1400, 96, 100)],
            dogs: [DG("boss", 730), DG("boss", 910), DG("boss", 1090), DG("boss", 1270), DG("boss", 1450)]
        },
        {
            name: "Final Crash", ammo: AMMO_T7,
            blocks: [...K9("stone", 720, 112, 120), ...K9("stone", 980, 112, 120), ...K9("stone", 1240, 112, 120), ...K9("wood", 1500, 80, 100)],
            dogs: [DG("boss", 780), DG("boss", 900), DG("boss", 1040), DG("boss", 1160), DG("boss", 1300), DG("bulldog", 1550)]
        }
    ];

    /* ---------- util ---------- */
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const ammoOf = (L) => {
        const a = Array.isArray(L.ammo) ? L.ammo : [1, 1, 1, 1];
        return { tabby: a[0] | 0, zip: a[1] | 0, chunk: a[2] | 0, boom: a[3] | 0 };
    };

    /* ---------- progres kampanye (versioned; progres lama di-reset) ---------- */
    const CAMPAIGN_KEY = "catCrashCampaignV1";
    const CAMPAIGN_VERSION = 1;
    function loadCampaign() {
        try {
            const raw = localStorage.getItem(CAMPAIGN_KEY);
            if (!raw) {
                /* Best skor 3-arena lama sengaja dihapus, bukan dimigrasi. */
                localStorage.removeItem(META.bestKey);
                return { version: CAMPAIGN_VERSION, unlocked: 1, best: 0 };
            }
            const d = JSON.parse(raw);
            if (!d || d.version !== CAMPAIGN_VERSION) return { version: CAMPAIGN_VERSION, unlocked: 1, best: 0 };
            return {
                version: CAMPAIGN_VERSION,
                unlocked: clamp(d.unlocked | 0 || 1, 1, 9999),
                best: Math.max(0, Number(d.best) || 0),
            };
        } catch { return { version: CAMPAIGN_VERSION, unlocked: 1, best: 0 }; }
    }
    function saveCampaign(c) {
        try {
            localStorage.setItem(CAMPAIGN_KEY, JSON.stringify({
                version: CAMPAIGN_VERSION,
                unlocked: clamp(c.unlocked | 0 || 1, 1, 9999),
                best: Math.max(0, Number(c.best) || 0),
            }));
        } catch { /* storage unavailable */ }
    }
    let campaign = loadCampaign();

    /* ---------- endless 101+: generator arena deterministik ---------- */
    function rng32(seed) {
        let a = seed >>> 0;
        return function () {
            a |= 0; a = (a + 0x6d2b79f5) | 0;
            let t = Math.imul(a ^ (a >>> 15), 1 | a);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }
    const DOG_MIX = ["small", "bulldog", "small", "bulldog", "boss", "small"];
    function embedsDog(b, d) {
        const nx = clamp(d.x, b.x, b.x + b.w), ny = clamp(d.y, b.y, b.y + b.h);
        return Math.hypot(d.x - nx, d.y - ny) < d.r - 0.5;
    }
    function levelFair(L) {
        if (!L.dogs.length) return false;
        const shots = L.ammo.reduce((a, b) => a + b, 0);
        const hp = L.dogs.reduce((sum, d) => sum + DOG_KINDS[d.kind].hp, 0);
        if (shots < Math.ceil(hp / 3) + 1) return false;
        const exposed = L.dogs.some((d) => !L.blocks.some((b) =>
            d.x >= b.x - 4 && d.x <= b.x + b.w + 4 && b.y + b.h < d.y && d.y - (b.y + b.h) < 140));
        if (!exposed) return false;
        for (const d of L.dogs) {
            if (d.x < 560 || d.x > WORLD_W - 60) return false;
            if (d.y < 120 || d.y > GROUND - d.r + 1) return false;
            if (L.blocks.some((b) => embedsDog(b, d))) return false;
        }
        return true;
    }
    function generateEndlessLevel(n) {
        const k = Math.max(1, n - CAMPAIGN_LEVELS);
        for (let attempt = 0; attempt < 30; attempt++) {
            const rnd = rng32((n * 2654435761 + attempt * 97) >>> 0);
            const blocks = [], dogs = [];
            const structures = 1 + Math.min(3, Math.floor(k / 20) + Math.floor(rnd() * 2));
            const dogCount = Math.min(7, 2 + Math.floor(k / 10) + Math.floor(rnd() * 2));
            const gap = 860 / structures;
            for (let s = 0; s < structures; s++) {
                const x = Math.round(620 + gap * s + 20 + rnd() * Math.max(16, gap - 150));
                const h = 64 + Math.floor(rnd() * 4) * 16 + Math.min(48, Math.floor(k / 4) * 4);
                const w = 92 + Math.floor(rnd() * 3) * 18;
                const mat = k < 16 ? (rnd() < 0.5 ? "wood" : "glass") : (rnd() < 0.55 ? "wood" : "stone");
                blocks.push(...K9(mat, x, h, w));
                const kindCap = Math.min(DOG_MIX.length, 2 + Math.floor(k / 10));
                dogs.push(DG(DOG_MIX[Math.floor(rnd() * kindCap)], x + w / 2));
                if (dogs.length < dogCount && rnd() < 0.4)
                    dogs.push(DG(DOG_MIX[Math.floor(rnd() * kindCap)], x + w / 2, GROUND - h - 16));
            }
            while (dogs.length < dogCount) {
                const x = Math.round(680 + rnd() * 880);
                dogs.push(DG(rnd() < Math.max(0.25, 0.8 - k * 0.01) ? "small" : "bulldog", x));
            }
            const hp = dogs.reduce((sum, d) => sum + DOG_KINDS[d.kind].hp, 0);
            const shots = Math.max(5, Math.ceil(hp / 3) + 1 + Math.floor(k / 25));
            const ammo = [Math.ceil(shots * 0.4), Math.ceil(shots * 0.25), Math.max(1, Math.floor(shots * 0.1)), Math.max(1, Math.ceil(shots * 0.25))];
            const L = { name: "Yard " + k, blocks, dogs, ammo, endless: true };
            if (levelFair(L)) return L;
        }
        /* Fallback aman bila seed tidak lolos validasi. */
        return {
            name: "Yard " + k, endless: true, ammo: [2, 2, 1, 2],
            blocks: [...K9("wood", 760, 80, 140), ...K9("stone", 1120, 64, 120)],
            dogs: [DG("small", 830), DG("bulldog", 1180), DG("small", 1300)],
        };
    }
    function getLevelDef(levelNum) {
        const n = Math.max(1, Math.floor(Number(levelNum) || 1));
        if (n <= CAMPAIGN_LEVELS) return { ...LEVELS[n - 1], levelNum: n, endless: false };
        return { ...generateEndlessLevel(n), levelNum: n };
    }

    let destroyed = false, gen = 0;
    const timers = new Map(), intervals = new Set();
    let cheatsOpen = false, helpOpen = true, paused = false;
    let frozen = false, freezeAt = 0, shiftMs = 0;
    const gameNow = () => (frozen ? freezeAt : Date.now()) - shiftMs;
    const later = (fn, ms) => {
        const e = { fn, due: gameNow() + ms, remain: ms, id: 0 };
        e.id = setTimeout(() => { timers.delete(e); if (!destroyed && !frozen) fn(); }, ms);
        timers.set(e, e);
        return e.id;
    };
    const every = (fn, ms) => { const id = setInterval(fn, ms); intervals.add(id); return id; };

    /* Pause / help membekukan clock game; saat resume semua anchor digeser. */
    function setFrozen(on) {
        on = Boolean(on);
        if (frozen === on) return;
        if (on) {
            frozen = true; freezeAt = Date.now();
            for (const e of timers.keys()) { clearTimeout(e.id); e.remain = Math.max(0, e.due - gameNow()); }
            stopHold(); drag = null; tap = null;
        } else {
            shiftMs += Date.now() - freezeAt;
            frozen = false; freezeAt = 0;
            for (const e of timers.keys()) {
                e.due = gameNow() + e.remain;
                e.id = setTimeout(() => { timers.delete(e); if (!destroyed && !frozen) e.fn(); }, e.remain);
            }
            lastT = 0;
        }
    }
    const refreshFreeze = () => setFrozen(paused || helpOpen);

    /* ---------- shell UI (UI kit) ---------- */
    ensureGameStyle(META.id, GAME_CSS);

    const ui = createGameShell(root, {
      prefix: "cc-app",
      dataKey: "cc",
      boardClass: "cc-panel cc-board",
      category: context.category || META.category,
      hud: { hiddenChips: ["score", "best", "wave", "hp"] },
      info: [
        { raw: `<span class="cc-chip">SCORE <b data-hud="score">0</b></span>` },
        { raw: `<span class="cc-chip"><span data-status aria-live="polite">Ready</span></span>` },
        { raw: `<span class="cc-ammo" data-ammo></span>` },
        { raw: `<b class="cc-val" data-val="angle">45°</b>` },
        { raw: `<b class="cc-val" data-val="power">62%</b>` },
      ],
      controls: [
        { icon: "arrowLeft", attrs: ' data-hold="panL" aria-label="Pan camera left" title="Pan camera left"' },
        { icon: "arrowRight", attrs: ' data-hold="panR" aria-label="Pan camera right" title="Pan camera right"' },
        { icon: "home", attrs: ' data-act="home" aria-label="Back to slingshot" title="Back to slingshot"' },
        { icon: "minus", attrs: ' data-hold="angD" aria-label="Lower angle" title="Lower angle"' },
        { icon: "plus", attrs: ' data-hold="angU" aria-label="Raise angle" title="Raise angle"' },
        { icon: "minus", attrs: ' data-hold="powD" aria-label="Less power" title="Less power"' },
        { icon: "plus", attrs: ' data-hold="powU" aria-label="More power" title="More power"' },
        { label: "Ability", variant: "gui-primary", attrs: ' data-act="ability" hidden' },
        { label: "Fire", variant: "gui-primary", attrs: ' data-act="fire"' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          board.insertAdjacentHTML("beforeend", `
            <svg class="cc-svg" data-svg viewBox="0 0 ${VIEW_W} ${VIEW_H}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Cat Crash arena">
              <rect x="0" y="0" width="${WORLD_W}" height="${VIEW_H}" fill="#f8fafc"/>
              <g data-far></g>
              <g data-near></g>
              <g>
                <rect x="0" y="${GROUND}" width="${WORLD_W}" height="${VIEW_H - GROUND}" fill="#eceae7"/>
                <path d="M0 ${GROUND}H${WORLD_W}" stroke="#d6d3d1" stroke-width="2"/>
                <g data-sling></g>
                <g data-blocks></g>
                <g data-dogs></g>
                <g data-aim></g>
                <g data-cat></g>
                <g data-fx></g>
                <g data-marker></g>
              </g>
            </svg>`);
          const banner = mk("div", { class: "cc-banner", "data-banner": "", hidden: "" }, board);
          banner.insertAdjacentHTML("beforeend", '<div class="cc-card"><div class="cc-head"><h3 data-banner-title></h3></div><p data-banner-sub></p></div>');
          return {};
        },
      },
      overlays: {
        over: {
          title: '<span data-over-title></span>',
          body: '<p data-over-sub></p>',
          footHTML: '<div class="gui-foot"><span class="gui-note">Best <b data-over-best>0</b></span><div class="gui-actions"><button class="gui-btn gui-primary" type="button" data-act="rematch">Play again</button><button class="gui-btn" type="button" data-exit>Exit</button></div></div>',
        },
        cheat: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "close-cheats",
          toggles: [
            { key: "cheat", value: "ammo", label: "Infinite ammo" },
            { key: "cheat", value: "onehit", label: "One-hit KO" },
            { key: "cheat", value: "power", label: "Max power +35%" },
            { key: "cheat", value: "slow", label: "Slow motion" },
            { key: "cheat", value: "arc", label: "Long trajectory" },
          ],
          cardActions: [
            { key: "act", value: "cheat-ammo", label: "+Ammo" },
            { key: "act", value: "cheat-clear", label: "Clear" },
            { key: "act", value: "cheat-skip", label: "Skip" },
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
            { title: "Desktop", items: [
              '<span class="gui-kbd">Drag</span> the cat from the slingshot, release to launch',
              '<span class="gui-kbd">A D</span> / wheel — pan camera · <span class="gui-kbd">Home</span> — recenter',
              '<span class="gui-kbd">↑ ↓ ← →</span> or <span class="gui-kbd">W S</span> — angle / power',
              '<span class="gui-kbd">1-4</span> — pick cat · <span class="gui-kbd">Space</span> — fire / ability',
              '<span class="gui-kbd">H</span> help · <span class="gui-kbd">C</span> cheats · <span class="gui-kbd">P</span> pause · <span class="gui-kbd">R</span> restart',
            ] },
            { title: "Mobile", items: [
              "Drag on the arena to aim and launch, tap the flying cat for its ability",
              "Drag near the slingshot to set angle/power; pick a cat in the info panel",
            ] },
            { title: "Rules", items: [
              "Clear 100 stages, then endless 101+. Knock out every dog before your cats run out.",
              "Heavy cats smash stone; the white cat explodes on impact.",
              "Tap a flying zip or boom cat to trigger its ability.",
              "Clear a level for a +1000 bonus plus +250 per spare cat.",
              "Singleplayer — no bot and no turns. Press C for cheats.",
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
      },
    });

    const $ = (s, r) => (r || root).querySelector(s);
    /* UI-kit alias: standar tombol memakai data-act seperti game lama. */
    root.querySelectorAll("[data-ui-action]").forEach((b) => { b.dataset.act = b.dataset.uiAction; });
    const board = $("[data-board]"), svg = $("[data-svg]");
    const farG = $("[data-far]"), nearG = $("[data-near]"), slingG = $("[data-sling]");
    const blocksG = $("[data-blocks]"), dogsG = $("[data-dogs]"), aimG = $("[data-aim]");
    const catG = $("[data-cat]"), fxG = $("[data-fx]"), markerG = $("[data-marker]");
    const banner = $("[data-banner]"), bannerT = $("[data-banner-title]"), bannerS = $("[data-banner-sub]");
    const over = $('[data-ov="over"]'), overT = $("[data-over-title]"), overS = $("[data-over-sub]"), overBest = $("[data-over-best]");
    const cheatOv = $('[data-ov="cheat"]'), pauseOv = $('[data-ov="pause"]'), helpOv = $('[data-ov="help"]');
    const pauseBtn = $("[data-pause]");
    const ammoWrap = $("[data-ammo]"), fireBtn = $('[data-act="fire"]'), abilityBtn = $('[data-act="ability"]');
    const statusEl = $("[data-status]");
    const hud = {
        level: $('[data-hud="level"]'), score: $('[data-hud="score"]'),
    };
    const valAngle = $('[data-val="angle"]'), valPower = $('[data-val="power"]');

    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatsOpen = false;
        refreshFreeze();
        syncOverlays();
    }
    function setPause(on) {
        paused = typeof on === "boolean" ? on : !paused;
        refreshFreeze();
        syncOverlays();
    }
    function syncOverlays() {
        const result = Boolean(state && state.phase === "over");
        over.hidden = !result || cheatsOpen || helpOpen || paused;
        cheatOv.hidden = !cheatsOpen || helpOpen;
        pauseOv.hidden = !paused || cheatsOpen || helpOpen;
        helpOv.hidden = !helpOpen;
        const label = pauseBtn.querySelector(".gui-btn-label");
        if (label) label.textContent = paused ? "Resume" : "Pause";
        pauseBtn.setAttribute("aria-label", paused ? "Resume" : "Pause");
        pauseBtn.setAttribute("title", paused ? "Resume (P)" : "Pause (P)");
    }

    /* ---------- state & lokal ---------- */
    let state = null;
    let camX = 0, camTarget = 0;
    let localAim = { angle: 45, power: 0.62 };
    let localSel = "tabby";
    let drag = null, tap = null, holdId = null;
    let raf = null, lastT = 0;
    let flightT = 0, fuse = -1;
    const cheats = { ammo: false, onehit: false, power: false, slow: false, arc: false };

    const freeAmmo = () => cheats.ammo;
    const hasAmmo = () => freeAmmo() || CAT_KEYS.some((k) => state.ammo[k] > 0);
    const firstAvail = () => CAT_KEYS.find((k) => state.ammo[k] > 0) || "tabby";

    /* ---------- fisika ---------- */
    const damageOf = (speed, type) =>
        cheats.onehit ? 99 : Math.max(1, Math.round(Math.max(1, Math.floor(speed / 80)) * CATS[type].mul));
    const reflect = (vx, vy, nx, ny, rest) => {
        const dot = vx * nx + vy * ny;
        return { vx: vx - (1 + rest) * dot * nx, vy: vy - (1 + rest) * dot * ny };
    };
    function resolveRect(c, b) {
        const nx = clamp(c.x, b.x, b.x + b.w), ny = clamp(c.y, b.y, b.y + b.h);
        const dx = c.x - nx, dy = c.y - ny, d = Math.hypot(dx, dy);
        if (d > c.r) return null;
        if (d > 1e-6) { const p = c.r - d + 0.5, ux = dx / d, uy = dy / d; c.x += ux * p; c.y += uy * p; return { x: ux, y: uy }; }
        const l = c.x - b.x, r = b.x + b.w - c.x, t = c.y - b.y, bo = b.y + b.h - c.y, m = Math.min(l, r, t, bo);
        if (m === l) { c.x = b.x - c.r - 0.5; return { x: -1, y: 0 }; }
        if (m === r) { c.x = b.x + b.w + c.r + 0.5; return { x: 1, y: 0 }; }
        if (m === t) { c.y = b.y - c.r - 0.5; return { x: 0, y: -1 }; }
        c.y = b.y + b.h + c.r + 0.5; return { x: 0, y: 1 };
    }

    /* ---------- FX (pure SVG) ---------- */
    const svgNode = (html, life) => {
        const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
        g.innerHTML = html; fxG.appendChild(g);
        later(() => { if (g.parentNode) g.parentNode.removeChild(g); }, life);
    };
    const debris = (x, y, w, h, color) => {
        let s = "";
        for (let i = 0; i < 4; i++)
            s += `<rect class="cc-debris" x="${(x + Math.random() * w).toFixed(1)}" y="${(y + Math.random() * h).toFixed(1)}" width="7" height="7" rx="1.5" fill="${color}"/>`;
        svgNode(s, 650);
    };
    const pop = (x, y, txt) => svgNode(`<text class="cc-pop" x="${x}" y="${y}" text-anchor="middle">+${txt}</text>`, 850);
    const ring = (x, y) => svgNode(`<circle class="cc-ring" cx="${x}" cy="${y}" r="46" fill="none" stroke="#f59e0b" stroke-width="5"/>`, 500);
    const streak = (x, y, ang) => svgNode(`<path class="cc-streak" d="M${x} ${y}l${-Math.cos(ang) * 42} ${Math.sin(ang) * 42}" stroke="#94a3b8" stroke-width="4" stroke-linecap="round"/>`, 450);

    /* ---------- damage & skor ---------- */
    function damageBlock(b, dmg) {
        b.hp -= dmg; b.cool = 0.12;
        if (b.hp <= 0 && !b.dead) {
            b.dead = true; state.score += MATS[b.mat].score;
            debris(b.x, b.y, b.w, b.h, MATS[b.mat].fill); pop(b.x + b.w / 2, b.y, MATS[b.mat].score);
            renderBlocks(); renderHud();
        }
    }
    function damageDog(d, dmg) {
        d.hp -= dmg; d.cool = 0.12;
        if (d.hp <= 0 && !d.dead) {
            d.dead = true; state.score += DOG_KINDS[d.kind].score;
            debris(d.x - d.r, d.y - d.r, d.r * 2, d.r * 2, DOG_KINDS[d.kind].fill); pop(d.x, d.y - d.r, DOG_KINDS[d.kind].score);
            renderDogs(); renderHud();
        }
    }
    function explode(x, y) {
        ring(x, y);
        for (const b of state.blocks) {
            if (b.dead) continue;
            const d = Math.hypot(b.x + b.w / 2 - x, b.y + b.h / 2 - y);
            if (d < 140) damageBlock(b, Math.max(2, Math.ceil(7 * (1 - d / 140))));
        }
        for (const d of state.dogs) {
            if (d.dead) continue;
            const dist = Math.hypot(d.x - x, d.y - y);
            if (dist < 130) damageDog(d, Math.max(2, Math.ceil(6 * (1 - dist / 140))));
        }
    }
    function triggerAbility() {
        const c = state.cat;
        if (!c || c.used) return;
        if (c.type === "zip") {
            c.used = true;
            const sp = Math.hypot(c.vx, c.vy) || 1, k = Math.min(1500 / sp, 1.55);
            streak(c.x, c.y, Math.atan2(c.vy, c.vx));
            c.vx *= k; c.vy *= k;
        } else if (c.type === "boom") {
            c.used = true;
            const { x, y } = c;
            state.cat = null; explode(x, y); endFlight();
        }
    }

    /* ---------- alur kampanye (singleplayer) ---------- */
    function newMatch(startLevelNum) {
        gen++;
        state = {
            v: 2, phase: "aim", level: 1, score: 0,
            blocks: [], dogs: [], cat: null,
            aim: { angle: 45, power: 0.62, cat: "tabby" },
            msg: "", winner: null,
        };
        startLevel(startLevelNum || campaign.unlocked);
    }

    function startLevel(levelNum) {
        gen++;
        const n = clamp(Math.floor(Number(levelNum) || 1), 1, 9999);
        const L = getLevelDef(n);
        state.level = n;
        state.levelName = L.name;
        state.endless = !!L.endless;
        state.blocks = L.blocks.map((b) => ({ ...b, dead: false, cool: 0 }));
        state.dogs = L.dogs.map((d) => ({ ...d, dead: false, cool: 0 }));
        state.ammo = ammoOf(L);
        state.phase = "aim"; state.cat = null; state.msg = "";
        fuse = -1; flightT = 0;
        localAim = { angle: 45, power: 0.62 }; localSel = firstAvail();
        camTarget = 0;
        renderAll();
        showBanner(`Level ${n}${n > CAMPAIGN_LEVELS ? " · Endless" : "/" + CAMPAIGN_LEVELS} — ${L.name}`,
            n > CAMPAIGN_LEVELS ? "The yard keeps going…" : "Knock out every dog!", 1500);
    }

    function showBanner(title, subTxt, ms) {
        bannerT.textContent = title; bannerS.textContent = subTxt; banner.hidden = false;
        const g = gen; later(() => { if (g === gen) banner.hidden = true; }, ms);
    }

    function doLaunch(angle, power, type) {
        const cap = CAP * (cheats.power ? 1.35 : 1);
        const th = (angle * Math.PI) / 180, v = power * cap;
        const dir = { x: Math.cos(th), y: -Math.sin(th) }, pull = power * 46;
        state.cat = {
            x: ANCHOR.x - dir.x * pull, y: ANCHOR.y - dir.y * pull,
            vx: dir.x * v, vy: dir.y * v, type, r: CATS[type].r, used: false
        };
        state.aim = { angle, power, cat: type };
        state.phase = "flight"; flightT = 0; fuse = -1;
        banner.hidden = true;
        renderAll();
    }

    function endFlight() {
        if (state.phase !== "flight") return;
        state.phase = "resolve";
        renderAll();
        const g = gen; later(() => { if (g === gen) resolveTurn(); }, 550);
    }

    function resolveTurn() {
        state.cat = null;
        const cleared = state.dogs.every((d) => d.dead);
        if (cleared || !hasAmmo()) { finishLevel(cleared); return; }
        state.phase = "aim";
        localAim = { angle: 45, power: 0.62 };
        localSel = firstAvail();
        camTarget = 0;
        renderAll();
    }

    function finishLevel(cleared) {
        gen++;
        const clearedLevel = state.level;
        state.phase = "levelend"; state.cat = null;
        let subTxt;
        if (cleared) {
            state.score += 1000;
            state.score += 250 * CAT_KEYS.reduce((n, k) => n + state.ammo[k], 0);
            subTxt = `Clear bonus +1000 · spare ammo +250 each`;
            if (clearedLevel + 1 > campaign.unlocked) { campaign.unlocked = clearedLevel + 1; saveCampaign(campaign); }
            if (state.score > campaign.best) {
                campaign.best = state.score; saveCampaign(campaign);
                try { localStorage.setItem(META.bestKey, String(campaign.best)); } catch { }
            }
        } else subTxt = `${state.dogs.filter((d) => !d.dead).length} dog(s) survived`;
        state.msg = subTxt;
        if (!cleared) { gameOver(false); return; }
        renderAll();
        showBanner(clearedLevel === CAMPAIGN_LEVELS ? "Campaign complete!" : `Level ${clearedLevel} cleared`,
            clearedLevel === CAMPAIGN_LEVELS ? "Endless 101+ unlocked." : subTxt, 1800);
        const g = gen;
        later(() => { if (g === gen) startLevel(clearedLevel + 1); }, 1900);
    }

    function gameOver(finished) {
        gen++;
        state.phase = "over"; state.cat = null; banner.hidden = true;
        overT.textContent = finished ? "All dogs knocked out!" : "Out of ammo";
        overS.textContent = `Level ${state.level}${state.level > CAMPAIGN_LEVELS ? " (Endless)" : ""} · Final score ${state.score}`;
        if (state.score > campaign.best) { campaign.best = state.score; saveCampaign(campaign); }
        overBest.textContent = campaign.best;
        try { localStorage.setItem(META.bestKey, String(campaign.best)); } catch { }
        renderAll();
    }

    /* ---------- aksi ---------- */
    function applyAction(a) {
        if (!state || !a) return;
        if (a.t === "restart") { newMatch(); return; }
        if (a.t === "launch") {
            if (state.phase !== "aim") return;
            const free = freeAmmo();
            if (state.ammo[a.cat] <= 0 && !free) return;
            const angle = clamp(Number(a.angle) || 45, 2, 88);
            const power = clamp(Number(a.power) || 0.5, 0.12, 1);
            if (!free) state.ammo[a.cat]--;
            doLaunch(angle, power, a.cat);
        } else if (a.t === "ability") {
            if (state.phase !== "flight" || !state.cat || state.cat.used) return;
            triggerAbility();
        }
    }
    const submitAction = (a) => applyAction(a);

    /* ---------- simulasi ---------- */
    function sim(dt) {
        if (!state.cat) return;
        dt *= cheats.slow ? 0.45 : 1;
        flightT += dt;
        const SUB = 4, h = dt / SUB;
        for (let k = 0; k < SUB; k++) {
            const c = state.cat;
            if (!c) return;
            c.x += c.vx * h; c.y += c.vy * h; c.vy += GRAV * h;
            const T = CATS[c.type];
            for (const b of state.blocks) {
                if (b.dead) continue;
                b.cool = Math.max(0, b.cool - h);
                const n = resolveRect(c, b);
                if (!n) continue;
                const speed = Math.hypot(c.vx, c.vy);
                if (b.cool <= 0) damageBlock(b, damageOf(speed, c.type));
                if (c.vx * n.x + c.vy * n.y < 0) {
                    const v2 = reflect(c.vx, c.vy, n.x, n.y, T.rest);
                    c.vx = v2.vx * T.damp; c.vy = v2.vy * T.damp;
                }
                if (c.type === "boom" && fuse < 0) fuse = 0.3;
                break;
            }
            for (const d of state.dogs) {
                if (d.dead) continue;
                d.cool = Math.max(0, d.cool - h);
                const dx = c.x - d.x, dy = c.y - d.y, dist = Math.hypot(dx, dy), rr = c.r + d.r;
                if (dist >= rr) continue;
                const ux = dist > 1e-6 ? dx / dist : 0, uy = dist > 1e-6 ? dy / dist : -1;
                c.x = d.x + ux * (rr + 0.5); c.y = d.y + uy * (rr + 0.5);
                const speed = Math.hypot(c.vx, c.vy);
                if (d.cool <= 0) damageDog(d, damageOf(speed, c.type));
                if (c.vx * ux + c.vy * uy < 0) {
                    const v2 = reflect(c.vx, c.vy, ux, uy, 0.45);
                    c.vx = v2.vx * 0.65; c.vy = v2.vy * 0.65;
                }
                if (c.type === "boom" && fuse < 0) fuse = 0.3;
                break;
            }
            if (c.y >= GROUND - c.r) {
                c.y = GROUND - c.r;
                if (c.vy > 0) { c.vy = -c.vy * 0.3; c.vx *= 0.72; }
                if (c.type === "boom" && fuse < 0 && Math.abs(c.vy) > 60) fuse = 0.3;
            }
            if (c.type === "boom" && fuse >= 0) {
                fuse -= h;
                if (fuse <= 0) { const { x, y } = c; state.cat = null; explode(x, y); endFlight(); return; }
            }
        }
        const c = state.cat;
        if (!c) return;
        const sp = Math.hypot(c.vx, c.vy);
        if ((sp < 60 && c.y >= GROUND - c.r - 1) || flightT > 9 || c.x < -40 || c.x > WORLD_W + 40) endFlight();
    }

    /* ---------- render ---------- */
    function renderStatic() {
        slingG.innerHTML =
            `<path d="M${ANCHOR.x} ${GROUND}V${ANCHOR.y + 12}M${ANCHOR.x - 12} ${ANCHOR.y}L${ANCHOR.x} ${ANCHOR.y + 12}L${ANCHOR.x + 12} ${ANCHOR.y}" stroke="#78716c" stroke-width="7" stroke-linecap="round" fill="none"/>`;
        let far = `<circle cx="820" cy="86" r="30" fill="#fde68a"/>`;
        for (const [cx, cy, w] of [[240, 120, 90], [620, 90, 120], [1120, 130, 100], [1520, 95, 130]])
            far += `<ellipse cx="${cx}" cy="${cy}" rx="${w}" ry="18" fill="#ffffff" stroke="#eef2f7" stroke-width="2"/>`;
        far += `<path d="M0 ${GROUND}Q300 300 620 ${GROUND}T1300 ${GROUND}T1760 ${GROUND}V${GROUND}H0Z" fill="#f1f5f9"/>`;
        farG.innerHTML = far;
        nearG.innerHTML = `<path d="M0 ${GROUND}Q420 350 860 ${GROUND}T1760 ${GROUND}V${GROUND}H0Z" fill="#e9edf2"/>`;
    }
    function renderBlocks() {
        if (!state) { blocksG.innerHTML = ""; return; }
        blocksG.innerHTML = state.blocks.map((b) => {
            if (b.dead) return "";
            const M = MATS[b.mat], hurt = b.hp < b.max;
            return `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="2" fill="${M.fill}" stroke="${M.line}" stroke-width="1.6" opacity="${b.mat === "glass" ? 0.8 : 1}"/>` +
                (hurt ? `<path d="M${b.x + 3} ${b.y + b.h - 3}L${b.x + b.w - 3} ${b.y + 3}" stroke="${M.line}" stroke-width="1.2" opacity=".7"/>` : "");
        }).join("");
    }
    function dogSVG(d) {
        const K = DOG_KINDS[d.kind];
        let s = `<g transform="translate(${d.x} ${d.y})">`;
        s += `<path d="M${-d.r * 0.7} ${-d.r * 0.55}q-5 -7 -9 -2M${d.r * 0.7} ${-d.r * 0.55}q5 -7 9 -2" fill="none" stroke="${K.line}" stroke-width="3" stroke-linecap="round"/>`;
        s += `<circle r="${d.r}" fill="${K.fill}" stroke="${K.line}" stroke-width="2"/>`;
        if (K.gold) s += `<path d="M-8 ${-d.r - 1}l3 -6 5 4 5 -4 3 6z" fill="#f59e0b" stroke="#b45309" stroke-width="1.4" stroke-linejoin="round"/>`;
        s += `<circle cx="${-d.r * 0.32}" cy="-2" r="1.8" fill="#292524"/><circle cx="${d.r * 0.32}" cy="-2" r="1.8" fill="#292524"/>`;
        s += `<ellipse cx="0" cy="${d.r * 0.35}" rx="4.5" ry="3.2" fill="${K.line}"/>`;
        if (d.hp < d.max) s += `<rect x="${-d.r}" y="${-d.r - 8}" width="${d.r * 2}" height="3" rx="1.5" fill="#e7e5e4"/><rect x="${-d.r}" y="${-d.r - 8}" width="${(d.r * 2 * d.hp) / d.max}" height="3" rx="1.5" fill="#ef4444"/>`;
        return s + "</g>";
    }
    function renderDogs() {
        dogsG.innerHTML = state ? state.dogs.filter((d) => !d.dead).map(dogSVG).join("") : "";
    }
    function catSVG(x, y, angle, type) {
        const T = CATS[type], r = T.r;
        let s = `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(angle || 0).toFixed(1)})">`;
        s += `<path d="M${-r * 0.7} 2q-9 4-6 10" fill="none" stroke="${T.line}" stroke-width="3" stroke-linecap="round"/>`;
        s += `<circle r="${r}" fill="${T.fill}" stroke="${T.line}" stroke-width="2"/>`;
        s += `<path d="M${-r * 0.7} ${-r * 0.4}l-2 -7 6 3zM${r * 0.7} ${-r * 0.4}l2 -7 -6 3z" fill="${T.fill}" stroke="${T.line}" stroke-width="2" stroke-linejoin="round"/>`;
        s += `<circle cx="-4" cy="-1" r="1.8" fill="#0b1020"/><circle cx="4" cy="-1" r="1.8" fill="#0b1020"/>`;
        s += `<path d="M-3 4q3 2.5 6 0" fill="none" stroke="#0b1020" stroke-width="1.6" stroke-linecap="round"/>`;
        if (type === "boom") s += `<path d="M0 ${-r}q2 -5 5 -6" fill="none" stroke="#64748b" stroke-width="2"/><circle cx="5" cy="${-r - 6}" r="2" fill="#f59e0b"/>`;
        if (type === "chunk") s += `<path d="M-6 6q6 4 12 0" fill="none" stroke="${T.line}" stroke-width="1.6"/>`;
        return s + "</g>";
    }
    const aimActive = () => state && state.phase === "aim";
    const pullPos = (a) => {
        const th = (a.angle * Math.PI) / 180, p = a.power * 46;
        return { x: ANCHOR.x - Math.cos(th) * p, y: ANCHOR.y + Math.sin(th) * p };
    };
    function renderAim() {
        if (!aimActive()) { aimG.innerHTML = ""; return; }
        const pp = pullPos(localAim);
        const cap = CAP * (cheats.power ? 1.35 : 1);
        const th = (localAim.angle * Math.PI) / 180, v = localAim.power * cap;
        let s = `<path d="M${ANCHOR.x - 12} ${ANCHOR.y}L${pp.x.toFixed(1)} ${pp.y.toFixed(1)}L${ANCHOR.x + 12} ${ANCHOR.y}" stroke="#ef4444" stroke-width="3" fill="none" stroke-linecap="round"/>`;
        let p = { x: pp.x, y: pp.y, vx: Math.cos(th) * v, vy: -Math.sin(th) * v };
        const n = cheats.arc ? 70 : 26;
        for (let i = 0; i < n; i++) {
            p = { x: p.x + p.vx * 0.05, y: p.y + p.vy * 0.05, vx: p.vx, vy: p.vy + GRAV * 0.05 };
            if (p.y > GROUND - 4) break;
            s += `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${Math.max(1.4, 3 - i * 0.06).toFixed(1)}" fill="#a8a29e" opacity=".65"/>`;
        }
        aimG.innerHTML = s;
    }
    function renderCat() {
        if (!state) { catG.innerHTML = ""; return; }
        if ((state.phase === "flight" || state.phase === "resolve") && state.cat) {
            const c = state.cat;
            catG.innerHTML = catSVG(c.x, c.y, (Math.atan2(c.vy, c.vx) * 180) / Math.PI + 90, c.type);
        } else if (aimActive()) {
            const pp = pullPos(localAim);
            catG.innerHTML = catSVG(pp.x, pp.y, 0, localSel);
        } else catG.innerHTML = "";
    }
    function renderMarker() {
        const c = state && state.cat;
        markerG.innerHTML = c && c.y < 6 && state.phase === "flight"
            ? `<path d="M${clamp(c.x, camX + 16, camX + VIEW_W - 16)} 8l-7 12h14z" fill="#78716c"/>` : "";
    }
    function renderHud() {
        if (!state) { statusEl.textContent = "Loading…"; return; }
        hud.level.textContent = state.level > CAMPAIGN_LEVELS ? `${state.level}+` : `${state.level}/${CAMPAIGN_LEVELS}`;
        hud.score.textContent = state.score;
        statusEl.textContent =
            state.phase === "aim" ? "Your turn"
                : state.phase === "flight" ? "In flight"
                    : state.phase === "levelend" ? state.msg || "Level over"
                        : state.phase === "over" ? overT.textContent : "…";
    }
    function renderAmmo() {
        if (!state) { ammoWrap.innerHTML = ""; return; }
        ammoWrap.innerHTML = CAT_KEYS.map((k) => {
            const T = CATS[k], n = state.ammo[k];
            const sel = k === localSel ? " sel" : "";
            const dis = state.phase !== "aim" || (n <= 0 && !freeAmmo()) ? " disabled" : "";
            return `<button type="button" class="${sel}" data-cat="${k}"${dis} aria-label="${k}">
        <svg width="20" height="20" viewBox="-12 -14 24 26"><circle r="9" fill="${T.fill}" stroke="${T.line}" stroke-width="1.6"/><path d="M-6 -4l-1.5 -5 4 2M6 -4l1.5 -5 -4 2" fill="${T.fill}" stroke="${T.line}" stroke-width="1.4"/></svg>
        <span class="n">${freeAmmo() ? "∞" : n}</span></button>`;
        }).join("");
    }
    function renderControls() {
        const valA = Math.round(localAim.angle), valP = Math.round(localAim.power * 100);
        valAngle.textContent = `${valA}°`;
        valPower.textContent = `${valP}%`;
        fireBtn.disabled = !(state && state.phase === "aim" &&
            (state.ammo[localSel] > 0 || freeAmmo()));
        const c = state && state.cat;
        abilityBtn.hidden = !(state && state.phase === "flight" && c && !c.used &&
            (c.type === "zip" || c.type === "boom"));
    }
    function renderAll() { renderBlocks(); renderDogs(); renderHud(); renderAmmo(); renderControls(); syncOverlays(); }

    /* ---------- kamera & loop ---------- */
    function applyCamera(dt) {
        const c = state && state.cat;
        if (state && state.phase === "flight" && c) camTarget = clamp(c.x - VIEW_W * 0.4, 0, CAM_MAX);
        camX += (camTarget - camX) * Math.min(1, dt * 6);
        if (Math.abs(camX - camTarget) < 0.5) camX = camTarget;
        svg.setAttribute("viewBox", `${camX.toFixed(1)} 0 ${VIEW_W} ${VIEW_H}`);
        farG.setAttribute("transform", `translate(${(camX * 0.75).toFixed(1)} 0)`);
        nearG.setAttribute("transform", `translate(${(camX * 0.45).toFixed(1)} 0)`);
    }
    function frame(t) {
        raf = requestAnimationFrame(frame);
        if (frozen) { lastT = 0; return; }
        if (!lastT) { lastT = t; return; }
        const dt = Math.min(0.033, (t - lastT) / 1000);
        lastT = t;
        if (!state) return;
        if (state.phase === "flight") sim(dt);
        applyCamera(dt);
        renderCat(); renderAim(); renderMarker();
    }

    /* ---------- input: mouse / touch ---------- */
    const toBoard = (e) => {
        const r = svg.getBoundingClientRect();
        const scale = Math.min(r.width / VIEW_W, r.height / VIEW_H) || 1;
        const ox = r.left + (r.width - VIEW_W * scale) / 2;
        const oy = r.top + (r.height - VIEW_H * scale) / 2;
        return { x: camX + (e.clientX - ox) / scale, y: (e.clientY - oy) / scale };
    };
    const onDown = (e) => {
        if (!state || frozen) return;
        e.preventDefault();
        const p = toBoard(e);
        if (state.phase === "flight" && state.cat) tap = { x: p.x, y: p.y, moved: false };
        else if (state.phase === "aim" && Math.hypot(p.x - ANCHOR.x, p.y - ANCHOR.y) < 130)
            drag = { mode: "aim", sx: p.x, sy: p.y, cx: p.x, cy: p.y };
        else drag = { mode: "pan", sx: e.clientX, camStart: camTarget };
        svg.setPointerCapture && svg.setPointerCapture(e.pointerId);
    };
    const onMove = (e) => {
        const p = toBoard(e);
        if (tap && Math.hypot(p.x - tap.x, p.y - tap.y) > 8) tap.moved = true;
        if (!drag) return;
        if (drag.mode === "aim") {
            drag.cx = p.x; drag.cy = p.y;
            const dx = p.x - drag.sx, dy = p.y - drag.sy, d = Math.hypot(dx, dy);
            if (d > 6) {
                localAim = { angle: clamp((Math.atan2(dy, -dx) * 180) / Math.PI, 2, 88), power: clamp(d / 220, 0, 1) };
                renderControls();
            }
        } else {
            const r = svg.getBoundingClientRect();
            const scale = Math.min(r.width / VIEW_W, r.height / VIEW_H) || 1;
            camTarget = clamp(drag.camStart - (e.clientX - drag.sx) / scale, 0, CAM_MAX);
            camX = camTarget;
        }
    };
    const onUp = () => {
        if (tap) { if (!tap.moved) submitAction({ t: "ability" }); tap = null; }
        if (drag && drag.mode === "aim" && Math.hypot(drag.cx - drag.sx, drag.cy - drag.sy) >= 14 && localAim.power >= 0.12)
            submitAction({ t: "launch", angle: localAim.angle, power: localAim.power, cat: localSel });
        drag = null;
    };
    const onWheel = (e) => { if (frozen) return; e.preventDefault(); camTarget = clamp(camTarget + (e.deltaY + e.deltaX) * 0.5, 0, CAM_MAX); };
    svg.addEventListener("pointerdown", onDown);
    svg.addEventListener("pointermove", onMove);
    svg.addEventListener("pointerup", onUp);
    svg.addEventListener("pointercancel", onUp);
    svg.addEventListener("wheel", onWheel, { passive: false });

    /* ---------- input: keyboard (desktop) ---------- */
    const onKey = (e) => {
        if (destroyed || !state || !root.isConnected) return;
        if (e.target && e.target.closest && e.target.closest("input,textarea,select,[contenteditable]")) return;
        const k = e.key;
        /* prioritas: help → cheats → pause/Escape → aksi game */
        if (k === "h" || k === "H") { toggleHelp(); e.preventDefault(); return; }
        if (k === "c" || k === "C") {
            if (!helpOpen) { cheatsOpen = !cheatsOpen; syncOverlays(); }
            e.preventDefault(); return;
        }
        if (k === "p" || k === "P" || k === "Escape") {
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) { cheatsOpen = false; syncOverlays(); }
            else setPause();
            e.preventDefault(); return;
        }
        if (k === "r" || k === "R") {
            if (!frozen && !cheatsOpen) submitAction({ t: "restart" });
            e.preventDefault(); return;
        }
        if (helpOpen || cheatsOpen || paused) return;
        const mine = state.phase === "aim";
        const aimStep = (da, dp) => { if (!mine) return; localAim = { angle: clamp(localAim.angle + da, 2, 88), power: clamp(localAim.power + dp, 0.12, 1) }; renderControls(); e.preventDefault(); };
        if (k === "ArrowUp" || k === "w" || k === "W") aimStep(2, 0);
        else if (k === "ArrowDown" || k === "s" || k === "S") aimStep(-2, 0);
        else if (k === "ArrowRight") aimStep(0, 0.04);
        else if (k === "ArrowLeft") aimStep(0, -0.04);
        else if (k === "a" || k === "A") { camTarget = clamp(camTarget - 60, 0, CAM_MAX); e.preventDefault(); }
        else if (k === "d" || k === "D") { camTarget = clamp(camTarget + 60, 0, CAM_MAX); e.preventDefault(); }
        else if (k === " ") {
            e.preventDefault();
            if (state.phase === "flight" && state.cat) submitAction({ t: "ability" });
            else if (mine && !fireBtn.disabled) submitAction({ t: "launch", angle: localAim.angle, power: localAim.power, cat: localSel });
        }
        else if (k >= "1" && k <= "4") { const c = CAT_KEYS[Number(k) - 1]; if (mine && (state.ammo[c] > 0 || freeAmmo())) { localSel = c; renderAmmo(); renderControls(); } }
        else if (k === "Home") camTarget = 0;
    };
    window.addEventListener("keydown", onKey);

    /* ---------- input: virtual buttons (mobile & mouse) ---------- */
    const holdStep = (k) => {
        if (!state || frozen) return;
        const mine = state.phase === "aim";
        if (k === "panL") camTarget = clamp(camTarget - 40, 0, CAM_MAX);
        else if (k === "panR") camTarget = clamp(camTarget + 40, 0, CAM_MAX);
        else if (!mine) return;
        else if (k === "angU") localAim.angle = clamp(localAim.angle + 2, 2, 88);
        else if (k === "angD") localAim.angle = clamp(localAim.angle - 2, 2, 88);
        else if (k === "powU") localAim.power = clamp(localAim.power + 0.04, 0.12, 1);
        else if (k === "powD") localAim.power = clamp(localAim.power - 0.04, 0.12, 1);
        renderControls();
    };
    const stopHold = () => { if (holdId != null) { clearInterval(holdId); intervals.delete(holdId); holdId = null; } };
    const onHoldDown = (e) => {
        const b = e.target.closest("[data-hold]");
        if (!b || frozen) return;
        e.preventDefault();
        stopHold(); holdStep(b.dataset.hold);
        holdId = every(() => holdStep(b.dataset.hold), 70);
    };
    root.addEventListener("pointerdown", onHoldDown);
    window.addEventListener("pointerup", stopHold);

    /* ---------- klik & cheat ---------- */
    function handleClick(e) {
        if (e.target.closest("[data-exit]")) { onExit(); return; }
        if (e.target.closest("[data-help]")) { toggleHelp(); return; }
        if (e.target.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (e.target.closest("[data-close-cheats]")) { cheatsOpen = false; syncOverlays(); return; }
        if (e.target.closest("[data-pause]")) { setPause(); return; }
        if (e.target.closest("[data-resume]")) { setPause(false); return; }
        if (e.target.closest("[data-restart]") || e.target.closest('[data-act="rematch"]')) { submitAction({ t: "restart" }); return; }
        if (e.target.closest("[data-cheats]")) {
            if (helpOpen) toggleHelp(false);
            cheatsOpen = !cheatsOpen;
            syncOverlays();
            return;
        }
        const cheatToggle = e.target.closest('[data-ov="cheat"] [data-cheat]');
        if (cheatToggle) {
            const k = cheatToggle.dataset.cheat;
            if (k in cheats) {
                cheats[k] = !cheats[k];
                cheatToggle.classList.toggle("on", cheats[k]);
                const em = cheatToggle.querySelector("em");
                if (em) em.textContent = cheats[k] ? "ON" : "OFF";
            }
            return;
        }
        if (helpOpen || frozen || !state) return;
        const catBtn = e.target.closest("[data-cat]");
        if (catBtn) { localSel = catBtn.dataset.cat; renderAmmo(); renderControls(); return; }
        const b = e.target.closest("[data-act]");
        if (!b) return;
        const a = b.dataset.act;
        if (a === "fire") { if (!cheatsOpen && !fireBtn.disabled) submitAction({ t: "launch", angle: localAim.angle, power: localAim.power, cat: localSel }); }
        else if (a === "ability") { if (!cheatsOpen) submitAction({ t: "ability" }); }
        else if (a === "home") { if (!cheatsOpen) camTarget = 0; }
        else if (a === "cheat-ammo") { CAT_KEYS.forEach((k) => state.ammo[k]++); renderAmmo(); renderControls(); }
        else if (a === "cheat-clear" && state.phase === "aim") {
            state.dogs.forEach((d) => { if (!d.dead) damageDog(d, 99); });
            finishLevel(true);
        }
        else if (a === "cheat-skip" && state.phase === "aim") finishLevel(false);
    }
    const onChange = (e) => {
        const c = e.target.closest("[data-cheat]");
        if (c) cheats[c.dataset.cheat] = c.checked;
    };
    root.addEventListener("click", handleClick);
    root.addEventListener("change", onChange);

    /* ---------- init ---------- */
    renderStatic();
    renderAll();
    refreshFreeze();
    syncOverlays();
    newMatch();
    raf = requestAnimationFrame(frame);

    return {
        destroy() {
            destroyed = true; gen++;
            if (raf) cancelAnimationFrame(raf);
            timers.forEach((e) => clearTimeout(e.id)); timers.clear();
            intervals.forEach(clearInterval); intervals.clear();
            window.removeEventListener("keydown", onKey);
            window.removeEventListener("pointerup", stopHold);
            root.removeEventListener("pointerdown", onHoldDown);
            root.removeEventListener("click", handleClick);
            root.removeEventListener("change", onChange);
            removeGameStyle(META.id);
            root.replaceChildren();
        },
    };
}

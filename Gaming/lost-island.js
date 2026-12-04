/* ==== GAME: lost-island.js ==== */
import { iconSVG } from "../JS/icons.js";
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- lost-island (.li-) ---- */
.game-app[data-li]{
  --li-ok:var(--gui-green);--li-bad:var(--gui-red);--li-soft:var(--gui-surface-soft);
  --li-t-water:#dde8f1;--li-t-beach:#f2e8d5;--li-t-grass:#eef2e6;--li-t-forest:#e3ecda;
  --li-t-rock:#e2e5e9;--li-t-river:#d3e4ee;--li-t-swamp:#e8e6cf;--li-t-pass:#efe0d3;
  --li-t-heli:#f1f5f9;--li-t-bridge:#ead9bd;--li-t-open:#ecefe4;--li-t-gate:#e9e2f0;
  --li-t-climb:#e0e9ef;--li-t-scree:#e9ebe4;--li-t-crate:#f0e7db;--li-t-vine:#e0ecd9;
  --li-g-forest-leaf:#bcd3a8;--li-g-forest-trunk:#a98f6f;--li-g-vine:#8fae72;
  --li-g-scree-a:#b6bdb2;--li-g-scree-b:#c2c9be;--li-g-swamp:#b3ac74;
  --li-g-rock-fill:#d3d8de;--li-g-rock-stroke:#b6bec8;--li-g-river:#9fc3d8;--li-g-water:#c9d8e6;
  --li-g-pass:#c99b76;--li-g-gate:#a58fc0;--li-g-climb:#8fa9bd;
  --li-g-heli:#94a3b8;--li-g-heli-text:#64748b;--li-g-bridge:#d2b078;--li-g-open:#b9c2ad;--li-g-crate:#b09a76;
}
:root[data-theme="dark"] .game-app[data-li]{
  --li-t-water:#2a455c;--li-t-beach:#4a4230;--li-t-grass:#334030;--li-t-forest:#2f422f;
  --li-t-rock:#3d444d;--li-t-river:#2d4f68;--li-t-swamp:#444228;--li-t-pass:#463a30;
  --li-t-heli:#394452;--li-t-bridge:#4a402c;--li-t-open:#384238;--li-t-gate:#3e354c;
  --li-t-climb:#334250;--li-t-scree:#3a4038;--li-t-crate:#453a30;--li-t-vine:#304230;
  --li-g-forest-leaf:#82ad70;--li-g-forest-trunk:#9a7e60;--li-g-vine:#8ab06e;
  --li-g-scree-a:#929c8e;--li-g-scree-b:#9ea899;--li-g-swamp:#9c9658;
  --li-g-rock-fill:#59626d;--li-g-rock-stroke:#808c98;--li-g-river:#82b8d4;--li-g-water:#74a4c2;
  --li-g-pass:#d09868;--li-g-gate:#b89ad4;--li-g-climb:#96b8d0;
  --li-g-heli:#9eb4c8;--li-g-heli-text:#c0cede;--li-g-bridge:#caa460;--li-g-open:#98a888;--li-g-crate:#c4a880;
}
:root[data-theme="dark"] .game-app[data-li] .li-svg [data-tile] > rect:first-child{stroke:rgba(255,255,255,.07);stroke-width:1}
.game-app[data-li] > .game-panel.li-board{position:relative;display:flex;flex-direction:column;padding:140px 0 0;overflow:hidden;box-sizing:border-box}
.game-app[data-li] > .game-panel.li-board > .gui-board-top{z-index:3}
.game-app[data-li] > .game-panel.li-board > .gui-ov{z-index:4}
.game-app[data-li].game-fill > .game-panel.li-board:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px)}
.li-svg{display:block;width:100%;flex:1 1 0;min-height:0;height:auto;touch-action:manipulation}
.li-svg [data-tile]{cursor:pointer}
.li-toast{position:absolute;top:146px;left:50%;transform:translateX(-50%);background:color-mix(in srgb,var(--gui-ink) 92%,transparent);color:var(--gui-surface);font-size:12px;font-weight:600;padding:8px 14px;border-radius:999px;pointer-events:none;z-index:4;max-width:92%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.li-bar{display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding:8px 10px;border-top:1px solid var(--gui-line);background:var(--gui-surface);flex:none}
.li-slot{position:relative;width:40px;height:40px;border:1px solid var(--gui-line);border-radius:9px;background:var(--gui-surface);color:var(--gui-muted);display:inline-flex;align-items:center;justify-content:center;cursor:pointer}
.li-slot b{position:absolute;right:3px;bottom:2px;font-size:10px;color:var(--gui-ink);font-variant-numeric:tabular-nums}
.li-slot.use{border-color:color-mix(in srgb,var(--li-ok) 45%,var(--gui-line));color:var(--li-ok)}
.li-barsp{flex:1 1 8px}
.li-status{display:inline-flex;align-items:center;gap:6px}
.li-dot{width:8px;height:8px;border-radius:50%;background:var(--gui-muted);display:inline-block;flex:none}
.li-dot.on{background:var(--li-ok);animation:li-pulse 1.6s infinite}
.li-dot.busy{background:var(--gui-amber)}
@keyframes li-pulse{0%,100%{opacity:1}50%{opacity:.35}}
.li-players{flex:1 1 100%;display:flex;gap:8px;flex-wrap:wrap;min-width:0}
.li-pcard{flex:1 1 210px;min-width:0;display:flex;align-items:center;gap:8px;flex-wrap:wrap;border:1px solid var(--gui-line);border-radius:10px;padding:7px 10px;background:var(--gui-surface);font-size:12px;color:var(--gui-ink)}
.li-pcard.on{border-color:color-mix(in srgb,var(--gui-accent) 35%,var(--gui-line));background:var(--gui-surface-soft)}
.li-pcard.dead{opacity:.5}
.li-pdot{width:10px;height:10px;border-radius:50%;flex:none}
.li-pname{font-weight:700;white-space:nowrap}
.li-hearts{display:flex;gap:3px}
.li-heart{width:7px;height:7px;border-radius:50%;border:1.5px solid color-mix(in srgb,var(--li-bad) 45%,var(--gui-line));display:inline-block}
.li-heart.on{background:var(--li-bad);border-color:var(--li-bad)}
.li-ap{display:flex;gap:3px;margin-left:2px}
.li-pip{width:6px;height:6px;border-radius:2px;background:var(--gui-line);display:inline-block}
.li-pip.on{background:var(--gui-ink)}
.li-tools{display:flex;gap:6px;margin-left:auto;color:var(--gui-muted);flex-wrap:wrap}
.li-tool{display:inline-flex;align-items:center;gap:2px;opacity:.45}
.li-tool.have{color:var(--gui-ink);opacity:1}
.li-tool b{font-size:10px;font-variant-numeric:tabular-nums}
.li-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:8px 0;border-top:1px solid var(--gui-line);font-size:12.5px;color:var(--gui-ink)}
.li-row:first-child{border-top:0}
.li-rowico{color:var(--gui-muted);display:inline-flex;flex:none}
.li-rowname{font-weight:600}
.li-costs{display:flex;gap:6px;flex-wrap:wrap;margin-left:auto}
.li-cost{font-size:11px;color:var(--li-bad);font-weight:600}
.li-cost.ok{color:var(--li-ok)}
.li-count{margin-left:auto;color:var(--gui-muted);font-weight:600;font-variant-numeric:tabular-nums}
.li-overtitle{margin:0;font-size:18px;font-weight:800;color:var(--gui-ink)}
.li-overtitle.win{color:var(--li-ok)}
.li-overtitle.lose{color:var(--li-bad)}
.li-overtitle.draw{color:var(--gui-muted)}
.li-oversub{margin:0;font-size:13px;line-height:1.5;color:var(--gui-muted)}
@media (max-width:640px){
.game-app[data-li] > .game-panel.li-board{padding-top:124px}
.game-app[data-li] .li-toast{top:130px}
.game-app[data-li] .li-players{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px}
.game-app[data-li] .li-pcard{padding:5px 7px;font-size:10px;gap:5px}
.game-app[data-li] .li-tools{display:none}
.game-app[data-li] .li-costs{margin-left:0}
}
@media (prefers-reduced-motion:reduce){
.game-app[data-li] .li-dot.on{animation:none}
}
`;


/*
  - Template-compliant game module (export META + export mount).
  - id MUST equal the filename without .js  ->  "lost-island"
  - After editing META run: node tools/build-games-manifest.mjs
  - Lost Island: turn-based escape race. Gather resources, craft tools,
    cross the river / barrier, and fire a signal flare at the helipad
    before your rival (bot or online player) does.
*/

export const META = {
    id: "lost-island",
    name: "Lost Island",
    category: "adventure",
    catLabel: "Adventure",
    desc: "Race a rival survivor: gather, craft, cross the island and fire the rescue flare.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M24 42V25"/><path d="M24 26q-9-8-17-3M24 26q9-8 17-3M24 26q-9 3-12 11M24 26q9 3 12 11"/><path d="M4 42q4-3 8 0t8 0 8 0 8 0 8 0"/></svg>',
    bg: ["#dbeafe", "#bbf7d0"],
};

/* ================================================================== */
/* Pure core (deterministic, serializable state, no DOM)              */
/* ================================================================== */
const IW = 15, IH = 11, TS = 38, VW = IW * TS, VH = IH * TS;
const MAX_HP = 5, AP_TURN = 3, GAME_SECONDS = 300;
const T = {
    WATER: 0, BEACH: 1, GRASS: 2, FOREST: 3, ROCK: 4, RIVER: 5, SWAMP: 6,
    PASS: 7, HELI: 8, BRIDGE: 9, OPEN: 10, GATE: 11, CLIMB: 12, SCREE: 13,
    CRATE: 14, VINE: 15,
};
const DIR4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const BARRIER_TOOL = { [T.PASS]: "rope", [T.GATE]: "key", [T.CLIMB]: "ladder" };
const RECIPES = {
    bridge: { wood: 3 },
    rope: { vine: 3 },
    ladder: { wood: 2, vine: 2 },
    flare: { cloth: 1, stone: 1, wood: 1 },
};
const RES = ["wood", "vine", "stone", "cloth", "herb"];
const TOOLS = ["bridge", "rope", "ladder", "key", "flare"];
const LABEL = {
    wood: "Wood", vine: "Vine", stone: "Stone", cloth: "Cloth", herb: "Herb",
    bridge: "Bridge kit", rope: "Rope", ladder: "Ladder", key: "Key", flare: "Flare",
};
/* 100 handcrafted campaign levels (adventure: curated room/map/quest). 101+ uses generator. */
const LEVELS = [{"id":1,"name":"Driftwood Shore 1","time":330,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,1,3,1,5,3,1,1,4,1,1,13,1,0],[0,1,2,2,2,5,6,2,3,4,2,2,13,1,0],[0,1,3,2,3,5,2,2,3,4,2,6,2,1,0],[0,1,2,2,3,5,2,3,14,4,2,2,2,1,0],[0,1,2,3,15,5,2,2,2,7,2,2,2,1,0],[0,1,2,15,2,5,2,2,2,4,2,2,2,1,0],[0,1,3,15,2,5,2,2,2,4,2,2,2,1,0],[0,1,15,2,3,5,2,2,2,4,2,2,8,1,0],[0,1,1,1,15,5,1,1,1,4,1,1,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,2],[2,6]],"wreck":[1,3],"cave":[7,7],"heli":[12,8],"barrier":{"x":9,"y":5,"type":7},"loot":{"3,1":{"wood":2},"2,3":{"wood":2},"4,3":{"wood":2},"4,4":{"wood":2},"3,5":{"wood":2},"2,7":{"wood":2},"4,8":{"wood":2},"6,1":{"wood":1,"vine":1},"8,2":{"wood":1,"vine":1},"8,3":{"wood":1,"vine":1},"7,4":{"wood":1,"vine":1},"4,5":{"vine":2},"3,6":{"vine":2},"3,7":{"vine":2},"2,8":{"vine":2},"4,9":{"vine":2},"12,1":{"stone":1},"12,2":{"stone":1},"6,2":{"herb":1},"11,3":{"herb":1},"8,4":{"cloth":1},"1,3":{"cloth":3,"vine":1},"7,7":{"stone":2,"herb":1}},"objective":"Gather, craft, and fire the flare at the helipad."},{"id":2,"name":"Vine Thicket 1","time":328,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,3,15,1,3,5,1,1,4,1,1,13,1,0],[0,1,3,2,3,15,5,2,3,4,2,13,8,1,0],[0,1,2,2,3,6,5,3,3,4,2,6,2,1,0],[0,1,2,3,15,2,5,3,2,4,6,2,2,1,0],[0,1,3,15,14,2,5,2,2,4,2,2,2,1,0],[0,1,15,2,2,2,5,2,2,4,2,2,2,1,0],[0,1,2,2,2,2,5,2,2,4,2,2,2,1,0],[0,1,2,2,2,2,5,2,2,11,2,2,2,1,0],[0,1,1,1,1,1,5,1,1,4,1,1,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,3],[2,7]],"wreck":[1,5],"cave":[8,5],"heli":[12,2],"barrier":{"x":9,"y":8,"type":11},"loot":{"2,1":{"wood":2},"5,1":{"wood":2},"2,2":{"wood":2},"4,2":{"wood":2},"4,3":{"wood":2},"3,4":{"wood":2},"2,5":{"wood":2},"8,2":{"wood":1,"vine":1},"7,3":{"wood":1,"vine":1},"8,3":{"wood":1,"vine":1},"7,4":{"wood":1,"vine":1},"3,1":{"vine":2},"5,2":{"vine":2},"4,4":{"vine":2},"3,5":{"vine":2},"2,6":{"vine":2},"12,1":{"stone":1},"11,2":{"stone":1},"5,3":{"herb":1},"11,3":{"herb":1},"10,4":{"herb":1},"4,5":{"cloth":1},"1,5":{"cloth":3,"vine":1},"8,5":{"stone":2,"herb":1,"key":1}},"objective":"Gather, craft, and fire the flare at the helipad."},{"id":3,"name":"Stone Crossing 1","time":326,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,3,1,1,3,1,5,3,4,1,1,13,1,0],[0,1,15,2,3,15,2,5,3,4,2,13,2,1,0],[0,1,2,3,15,2,3,5,2,4,6,6,2,1,0],[0,1,2,3,14,3,15,5,2,12,6,2,6,1,0],[0,1,15,2,2,2,2,5,2,4,2,2,2,1,0],[0,1,2,2,2,2,2,5,3,4,2,2,2,1,0],[0,1,2,2,2,2,2,5,3,4,2,2,2,1,0],[0,1,2,2,2,2,2,5,2,4,2,2,8,1,0],[0,1,1,1,1,1,1,5,1,4,1,1,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,4],[2,8]],"wreck":[1,7],"cave":[8,3],"heli":[12,8],"barrier":{"x":9,"y":4,"type":12},"loot":{"2,1":{"wood":2},"5,1":{"wood":2},"4,2":{"wood":2},"3,3":{"wood":2},"6,3":{"wood":2},"3,4":{"wood":2},"5,4":{"wood":2},"8,1":{"wood":1,"vine":1},"8,2":{"wood":1,"vine":1},"8,6":{"wood":1,"vine":1},"8,7":{"wood":1,"vine":1},"2,2":{"vine":2},"5,2":{"vine":2},"4,3":{"vine":2},"6,4":{"vine":2},"2,5":{"vine":2},"12,1":{"stone":1},"11,2":{"stone":1},"10,3":{"herb":1},"11,3":{"herb":1},"10,4":{"herb":1},"12,4":{"herb":1},"4,4":{"cloth":1},"1,7":{"cloth":3,"vine":1},"8,3":{"stone":2,"herb":1}},"objective":"Gather, craft, and fire the flare at the helipad."},{"id":4,"name":"Misty Pass 1","time":324,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,3,1,3,3,1,3,5,4,1,13,1,1,0],[0,1,2,3,15,2,3,15,5,4,13,6,8,1,0],[0,1,3,15,6,2,15,14,5,4,2,2,2,1,0],[0,1,15,14,2,2,2,2,5,4,2,2,2,1,0],[0,1,2,2,2,2,2,2,5,4,2,2,2,1,0],[0,1,2,2,2,2,2,2,5,4,2,2,2,1,0],[0,1,2,2,2,2,2,2,5,7,2,2,2,1,0],[0,1,2,2,2,2,2,2,2,4,2,2,2,1,0],[0,1,1,1,1,1,1,1,5,4,1,1,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,2],[2,6]],"wreck":[1,9],"cave":[8,8],"heli":[12,2],"barrier":{"x":9,"y":7,"type":7},"loot":{"2,1":{"wood":2},"4,1":{"wood":2},"5,1":{"wood":2},"7,1":{"wood":2},"3,2":{"wood":2},"6,2":{"wood":2},"2,3":{"wood":2},"4,2":{"vine":2},"7,2":{"vine":2},"3,3":{"vine":2},"6,3":{"vine":2},"2,4":{"vine":2},"11,1":{"stone":1},"10,2":{"stone":1},"11,2":{"herb":1},"4,3":{"herb":1},"7,3":{"cloth":1},"3,4":{"herb":1,"vine":1},"1,9":{"cloth":3,"vine":1},"8,8":{"stone":2,"herb":1}},"objective":"Gather, craft, and fire the flare at the helipad."},{"id":5,"name":"Ancient Gate 1","time":322,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,1,1,3,5,1,1,3,1,4,13,1,1,0],[0,1,2,2,3,5,2,3,2,2,4,2,2,1,0],[0,1,2,3,2,5,3,6,2,3,11,2,2,1,0],[0,1,3,15,2,5,13,2,2,6,4,2,6,1,0],[0,1,15,2,3,5,14,2,2,2,4,2,2,1,0],[0,1,2,2,3,5,2,2,2,2,4,2,2,1,0],[0,1,2,3,15,5,2,2,2,2,4,2,2,1,0],[0,1,2,15,2,5,2,2,2,2,4,8,2,1,0],[0,1,15,1,1,5,1,1,1,1,4,1,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,3],[2,7]],"wreck":[1,2],"cave":[8,6],"heli":[11,8],"barrier":{"x":10,"y":3,"type":11},"loot":{"4,1":{"wood":2},"4,2":{"wood":2},"3,3":{"wood":2},"2,4":{"wood":2},"4,5":{"wood":2},"4,6":{"wood":2},"3,7":{"wood":2},"8,1":{"wood":1,"vine":1},"7,2":{"wood":1,"vine":1},"6,3":{"wood":1,"vine":1},"9,3":{"wood":1,"vine":1},"3,4":{"vine":2},"2,5":{"vine":2},"4,7":{"vine":2},"3,8":{"vine":2},"2,9":{"vine":2},"11,1":{"stone":1},"6,4":{"stone":1},"7,3":{"herb":1},"9,4":{"herb":1},"12,4":{"herb":1},"6,5":{"cloth":1},"1,2":{"cloth":3,"vine":1},"8,6":{"stone":2,"herb":1,"key":1}},"objective":"Gather, craft, and fire the flare at the helipad."},{"id":6,"name":"Cliff Trail 1","time":320,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,1,1,3,1,5,3,1,1,4,13,1,1,0],[0,1,2,3,15,2,5,3,2,3,4,2,8,1,0],[0,1,3,15,2,3,5,2,2,3,4,2,13,1,0],[0,1,2,6,2,3,5,2,6,6,4,6,2,1,0],[0,1,15,2,3,15,5,2,14,2,4,2,2,1,0],[0,1,2,3,15,2,5,2,2,2,12,2,2,1,0],[0,1,2,2,2,2,5,2,2,2,4,2,2,1,0],[0,1,2,2,2,2,5,2,2,2,4,2,2,1,0],[0,1,1,1,1,1,5,1,1,1,4,1,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,4],[2,8]],"wreck":[1,4],"cave":[7,4],"heli":[12,2],"barrier":{"x":10,"y":6,"type":12},"loot":{"4,1":{"wood":2},"3,2":{"wood":2},"2,3":{"wood":2},"5,3":{"wood":2},"5,4":{"wood":2},"4,5":{"wood":2},"3,6":{"wood":2},"7,1":{"wood":1,"vine":1},"7,2":{"wood":1,"vine":1},"9,2":{"wood":1,"vine":1},"9,3":{"wood":1,"vine":1},"4,2":{"vine":2},"3,3":{"vine":2},"2,5":{"vine":2},"5,5":{"vine":2},"4,6":{"vine":2},"11,1":{"stone":1},"12,3":{"stone":1},"3,4":{"herb":1},"8,4":{"herb":1},"9,4":{"herb":1},"11,4":{"herb":1},"8,5":{"cloth":1},"1,4":{"cloth":3,"vine":1},"7,4":{"stone":2,"herb":1}},"objective":"Gather, craft, and fire the flare at the helipad."},{"id":7,"name":"Swamp Edge 1","time":318,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,1,3,3,1,3,5,1,1,4,1,1,1,0],[0,1,2,3,2,3,15,5,2,2,7,2,2,1,0],[0,1,3,13,3,15,13,5,2,3,4,2,6,1,0],[0,1,15,2,15,6,2,5,3,14,4,2,2,1,0],[0,1,2,2,15,2,2,5,3,2,4,2,2,1,0],[0,1,2,2,2,2,2,5,2,2,4,2,2,1,0],[0,1,2,2,2,2,2,5,2,3,4,2,2,1,0],[0,1,2,2,2,2,2,5,2,2,4,2,8,1,0],[0,1,1,1,1,1,1,5,1,1,4,1,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,2],[2,6]],"wreck":[1,6],"cave":[9,2],"heli":[12,8],"barrier":{"x":10,"y":2,"type":7},"loot":{"3,1":{"wood":2},"4,1":{"wood":2},"6,1":{"wood":2},"3,2":{"wood":2},"5,2":{"wood":2},"2,3":{"wood":2},"4,3":{"wood":2},"9,3":{"wood":1,"vine":1},"8,4":{"wood":1,"vine":1},"8,5":{"wood":1,"vine":1},"9,7":{"wood":1,"vine":1},"6,2":{"vine":2},"5,3":{"vine":2},"2,4":{"vine":2},"4,4":{"vine":2},"4,5":{"vine":2},"3,3":{"stone":1},"6,3":{"stone":1},"12,3":{"herb":1},"5,4":{"herb":1},"9,4":{"cloth":1},"1,6":{"cloth":3,"vine":1},"9,2":{"stone":2,"herb":1}},"objective":"Gather, craft, and fire the flare at the helipad."},{"id":8,"name":"Crate Cove 1","time":316,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,1,3,1,1,3,15,5,3,4,1,1,1,0],[0,1,3,15,2,3,15,2,5,3,4,2,8,1,0],[0,1,2,2,3,15,2,3,5,13,4,13,6,1,0],[0,1,14,3,15,6,2,6,5,2,4,2,2,1,0],[0,1,2,2,14,2,2,2,5,2,11,2,2,1,0],[0,1,2,2,2,2,2,2,5,3,4,2,2,1,0],[0,1,2,2,2,2,2,2,5,2,4,2,2,1,0],[0,1,2,2,2,2,2,2,5,3,4,2,2,1,0],[0,1,1,1,1,1,1,1,5,1,4,1,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,3],[2,7]],"wreck":[1,8],"cave":[9,7],"heli":[12,2],"barrier":{"x":10,"y":5,"type":11},"loot":{"3,1":{"wood":2},"6,1":{"wood":2},"2,2":{"wood":2},"5,2":{"wood":2},"4,3":{"wood":2},"7,3":{"wood":2},"3,4":{"wood":2},"9,1":{"wood":1,"vine":1},"9,2":{"wood":1,"vine":1},"9,8":{"wood":1,"vine":1},"9,6":{"wood":1,"vine":1},"7,1":{"vine":2},"3,2":{"vine":2},"6,2":{"vine":2},"5,3":{"vine":2},"4,4":{"vine":2},"9,3":{"stone":1},"11,3":{"stone":1},"12,3":{"herb":1},"5,4":{"herb":1},"7,4":{"herb":1},"2,4":{"cloth":1},"4,5":{"herb":1,"vine":1},"1,8":{"cloth":3,"vine":1},"9,7":{"stone":2,"herb":1,"key":1}},"objective":"Gather, craft, and fire the flare at the helipad."},{"id":9,"name":"River Run 1","time":314,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,1,3,1,5,3,1,1,3,1,4,13,1,0],[0,1,3,2,2,5,6,2,3,13,2,4,6,1,0],[0,1,15,2,3,5,2,3,6,2,2,4,2,1,0],[0,1,2,2,3,5,2,6,14,2,2,4,2,1,0],[0,1,2,3,15,5,2,2,2,2,2,4,2,1,0],[0,1,3,15,2,5,2,2,2,2,2,4,2,1,0],[0,1,15,2,3,5,2,2,2,2,2,4,2,1,0],[0,1,2,2,15,5,2,2,2,2,2,12,8,1,0],[0,1,1,1,1,5,1,1,1,1,1,4,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,4],[2,8]],"wreck":[1,1],"cave":[6,5],"heli":[12,8],"barrier":{"x":11,"y":8,"type":12},"loot":{"3,1":{"wood":2},"2,2":{"wood":2},"4,3":{"wood":2},"4,4":{"wood":2},"3,5":{"wood":2},"2,6":{"wood":2},"4,7":{"wood":2},"6,1":{"wood":1,"vine":1},"9,1":{"wood":1,"vine":1},"8,2":{"wood":1,"vine":1},"7,3":{"wood":1,"vine":1},"2,3":{"vine":2},"4,5":{"vine":2},"3,6":{"vine":2},"2,7":{"vine":2},"4,8":{"vine":2},"12,1":{"stone":1},"9,2":{"stone":1},"6,2":{"herb":1},"12,2":{"herb":1},"8,3":{"herb":1},"7,4":{"herb":1},"8,4":{"cloth":1},"1,1":{"cloth":3,"vine":1},"6,5":{"stone":2,"herb":1}},"objective":"Gather, craft, and fire the flare at the helipad."},{"id":10,"name":"Helipad Rush 1","time":312,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,3,1,1,3,5,1,1,3,1,4,13,1,0],[0,1,2,2,3,15,5,2,3,2,2,8,6,1,0],[0,1,2,2,3,14,5,3,2,2,3,4,2,1,0],[0,1,2,3,15,2,5,13,2,2,6,7,2,1,0],[0,1,3,15,2,3,5,2,2,2,2,4,2,1,0],[0,1,2,2,2,15,5,2,2,2,2,4,2,1,0],[0,1,15,2,2,2,5,2,2,2,2,4,2,1,0],[0,1,2,2,2,2,5,2,2,2,2,4,2,1,0],[0,1,1,1,1,1,5,1,1,1,1,4,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,2],[2,6]],"wreck":[1,3],"cave":[8,3],"heli":[11,2],"barrier":{"x":11,"y":4,"type":7},"loot":{"2,1":{"wood":2},"5,1":{"wood":2},"4,2":{"wood":2},"4,3":{"wood":2},"3,4":{"wood":2},"2,5":{"wood":2},"5,5":{"wood":2},"9,1":{"wood":1,"vine":1},"8,2":{"wood":1,"vine":1},"7,3":{"wood":1,"vine":1},"10,3":{"wood":1,"vine":1},"5,2":{"vine":2},"4,4":{"vine":2},"3,5":{"vine":2},"5,6":{"vine":2},"2,7":{"vine":2},"12,1":{"stone":1},"7,4":{"stone":1},"12,2":{"herb":1},"10,4":{"herb":1},"5,3":{"cloth":1},"1,3":{"cloth":3,"vine":1},"8,3":{"stone":2,"herb":1}},"objective":"Gather, craft, and fire the flare at the helipad."},{"id":11,"name":"Driftwood Shore 2","time":318,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,3,1,1,3,1,5,3,13,1,4,13,1,0],[0,1,15,2,3,15,2,5,3,2,3,4,2,1,0],[0,1,2,3,15,2,3,5,2,2,3,4,2,1,0],[0,1,3,15,6,3,15,5,2,2,6,4,2,1,0],[0,1,6,14,2,6,2,5,2,2,2,4,2,1,0],[0,1,2,2,2,2,2,5,2,2,2,4,2,1,0],[0,1,2,2,2,2,2,5,2,2,2,11,2,1,0],[0,1,2,2,2,2,2,5,2,2,2,4,8,1,0],[0,1,1,1,1,1,1,5,1,1,1,4,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,3],[2,7]],"wreck":[1,5],"cave":[10,8],"heli":[12,8],"barrier":{"x":11,"y":7,"type":11},"loot":{"2,1":{"wood":2},"5,1":{"wood":2},"4,2":{"wood":2},"3,3":{"wood":2},"6,3":{"wood":2},"2,4":{"wood":2},"5,4":{"wood":2},"8,1":{"wood":1,"vine":1},"8,2":{"wood":1,"vine":1},"10,2":{"wood":1,"vine":1},"10,3":{"wood":1,"vine":1},"2,2":{"vine":2},"5,2":{"vine":2},"4,3":{"vine":2},"3,4":{"vine":2},"6,4":{"vine":2},"9,1":{"stone":1},"12,1":{"stone":1},"4,4":{"herb":1},"10,4":{"herb":1},"2,5":{"herb":1},"5,5":{"herb":1},"3,5":{"cloth":1},"1,5":{"cloth":3,"vine":1},"10,8":{"stone":2,"herb":1,"key":1}},"objective":"Gather, craft, and fire the flare at the helipad."},{"id":12,"name":"Vine Thicket 2","time":316,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,3,1,3,15,1,3,5,1,1,4,1,1,0],[0,1,2,3,15,2,3,15,5,2,3,4,8,1,0],[0,1,3,15,13,3,15,13,5,2,3,12,2,1,0],[0,1,2,6,2,2,6,2,5,3,14,4,6,1,0],[0,1,6,2,2,6,14,2,5,2,2,4,2,1,0],[0,1,2,2,2,2,2,2,5,2,2,4,2,1,0],[0,1,2,2,2,2,2,2,5,2,3,4,2,1,0],[0,1,2,2,2,2,2,2,5,2,2,4,2,1,0],[0,1,1,1,1,1,1,1,5,1,1,4,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,4],[2,8]],"wreck":[1,7],"cave":[9,6],"heli":[12,2],"barrier":{"x":11,"y":3,"type":12},"loot":{"2,1":{"wood":2},"4,1":{"wood":2},"7,1":{"wood":2},"3,2":{"wood":2},"6,2":{"wood":2},"2,3":{"wood":2},"5,3":{"wood":2},"10,2":{"wood":1,"vine":1},"10,3":{"wood":1,"vine":1},"9,4":{"wood":1,"vine":1},"10,7":{"wood":1,"vine":1},"5,1":{"vine":2},"4,2":{"vine":2},"7,2":{"vine":2},"3,3":{"vine":2},"6,3":{"vine":2},"4,3":{"stone":1},"7,3":{"stone":1},"3,4":{"herb":1},"6,4":{"herb":1},"12,4":{"herb":1},"2,5":{"herb":1},"5,5":{"herb":1},"10,4":{"cloth":1},"6,5":{"herb":1,"vine":1},"1,7":{"cloth":3,"vine":1},"9,6":{"stone":2,"herb":1}},"objective":"Gather, craft, and fire the flare at the helipad."},{"id":13,"name":"Stone Crossing 2","time":314,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,1,1,3,5,1,3,13,4,13,6,1,1,0],[0,1,2,3,15,5,2,3,2,4,6,2,2,1,0],[0,1,2,3,2,5,3,14,2,4,2,2,6,1,0],[0,1,3,15,2,5,2,2,3,4,2,2,2,1,0],[0,1,15,2,3,5,2,2,2,4,2,2,2,1,0],[0,1,2,2,3,5,2,2,2,7,2,2,2,1,0],[0,1,2,3,15,5,2,2,2,4,2,2,2,1,0],[0,1,2,15,2,5,2,2,2,4,2,2,8,1,0],[0,1,1,1,1,5,1,1,1,4,1,1,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,2],[2,6]],"wreck":[1,9],"cave":[7,4],"heli":[12,8],"barrier":{"x":9,"y":6,"type":7},"loot":{"4,1":{"wood":2},"3,2":{"wood":2},"3,3":{"wood":2},"2,4":{"wood":2},"4,5":{"wood":2},"4,6":{"wood":2},"3,7":{"wood":2},"7,1":{"wood":1,"vine":1},"7,2":{"wood":1,"vine":1},"6,3":{"wood":1,"vine":1},"8,4":{"wood":1,"vine":1},"4,2":{"vine":2},"3,4":{"vine":2},"2,5":{"vine":2},"4,7":{"vine":2},"3,8":{"vine":2},"8,1":{"stone":1},"10,1":{"stone":1},"11,1":{"herb":1},"10,2":{"herb":1},"12,3":{"herb":1},"7,3":{"cloth":1},"1,9":{"cloth":3,"vine":1},"7,4":{"stone":2,"herb":1}},"objective":"Gather, craft, and fire the flare at the helipad."},{"id":14,"name":"Misty Pass 2","time":312,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,1,1,3,1,5,3,1,4,13,1,1,1,0],[0,1,2,3,2,2,5,6,2,11,13,2,8,1,0],[0,1,2,15,2,3,5,2,2,4,2,2,6,1,0],[0,1,3,2,3,15,5,2,3,4,2,6,2,1,0],[0,1,14,2,3,15,5,6,3,4,2,2,2,1,0],[0,1,2,3,15,2,5,3,2,4,2,2,2,1,0],[0,1,2,15,2,2,5,2,2,4,2,2,2,1,0],[0,1,2,2,2,2,5,2,2,4,2,2,2,1,0],[0,1,1,1,1,1,5,1,1,4,1,1,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,3],[2,7]],"wreck":[1,2],"cave":[8,2],"heli":[12,2],"barrier":{"x":9,"y":2,"type":11},"loot":{"4,1":{"wood":2},"3,2":{"wood":2},"5,3":{"wood":2},"2,4":{"wood":2},"4,4":{"wood":2},"4,5":{"wood":2},"3,6":{"wood":2},"7,1":{"wood":1,"vine":1},"8,4":{"wood":1,"vine":1},"8,5":{"wood":1,"vine":1},"7,6":{"wood":1,"vine":1},"3,3":{"vine":2},"5,4":{"vine":2},"5,5":{"vine":2},"4,6":{"vine":2},"3,7":{"vine":2},"10,1":{"stone":1},"10,2":{"stone":1},"7,2":{"herb":1},"12,3":{"herb":1},"11,4":{"herb":1},"7,5":{"herb":1},"2,5":{"cloth":1},"1,2":{"cloth":3,"vine":1},"8,2":{"stone":2,"herb":1,"key":1}},"objective":"Gather, craft, and fire the flare at the helipad."},{"id":15,"name":"Ancient Gate 2","time":310,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,1,3,15,1,3,5,1,4,13,1,1,1,0],[0,1,3,15,2,3,15,5,3,4,6,2,13,1,0],[0,1,3,14,3,15,6,5,6,4,2,6,2,1,0],[0,1,2,2,3,2,2,5,3,4,6,2,2,1,0],[0,1,2,15,2,2,2,5,3,12,2,2,2,1,0],[0,1,2,2,2,2,2,5,2,4,2,2,2,1,0],[0,1,2,2,2,2,2,5,2,4,2,2,2,1,0],[0,1,2,2,2,2,2,5,2,4,2,8,2,1,0],[0,1,1,1,1,1,1,5,3,4,1,1,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,4],[2,8]],"wreck":[1,4],"cave":[8,7],"heli":[11,8],"barrier":{"x":9,"y":5,"type":12},"loot":{"3,1":{"wood":2},"6,1":{"wood":2},"2,2":{"wood":2},"5,2":{"wood":2},"2,3":{"wood":2},"4,3":{"wood":2},"4,4":{"wood":2},"8,4":{"wood":1,"vine":1},"8,5":{"wood":1,"vine":1},"8,9":{"wood":1,"vine":1},"8,2":{"wood":1,"vine":1},"4,1":{"vine":2},"3,2":{"vine":2},"6,2":{"vine":2},"5,3":{"vine":2},"3,5":{"vine":2},"10,1":{"stone":1},"12,2":{"stone":1},"10,2":{"herb":1},"6,3":{"herb":1},"8,3":{"herb":1},"11,3":{"herb":1},"10,4":{"herb":1},"3,3":{"cloth":1},"1,4":{"cloth":3,"vine":1},"8,7":{"stone":2,"herb":1}},"objective":"Gather, craft, and fire the flare at the helipad."},{"id":16,"name":"Cliff Trail 2","time":308,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,1,3,1,1,3,1,5,4,13,1,13,1,0],[0,1,2,15,2,3,15,2,5,4,2,2,8,1,0],[0,1,15,2,3,15,2,3,5,4,2,6,6,1,0],[0,1,14,3,15,14,3,6,5,4,2,2,2,1,0],[0,1,2,2,2,2,2,2,2,4,2,2,2,1,0],[0,1,2,2,2,2,2,2,5,4,2,2,2,1,0],[0,1,2,2,2,2,2,2,5,4,2,2,2,1,0],[0,1,2,2,2,2,2,2,5,7,2,2,2,1,0],[0,1,1,1,1,1,1,1,5,4,1,1,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,2],[2,6]],"wreck":[1,6],"cave":[8,5],"heli":[12,2],"barrier":{"x":9,"y":8,"type":7},"loot":{"3,1":{"wood":2},"6,1":{"wood":2},"5,2":{"wood":2},"4,3":{"wood":2},"7,3":{"wood":2},"3,4":{"wood":2},"6,4":{"wood":2},"3,2":{"vine":2},"6,2":{"vine":2},"2,3":{"vine":2},"5,3":{"vine":2},"4,4":{"vine":2},"10,1":{"stone":1},"12,1":{"stone":1},"11,3":{"herb":1},"12,3":{"herb":1},"7,4":{"herb":1},"2,4":{"cloth":1},"5,4":{"herb":1,"vine":1},"1,6":{"cloth":3,"vine":1},"8,5":{"stone":2,"herb":1}},"objective":"Gather, craft, and fire the flare at the helipad."},{"id":17,"name":"Swamp Edge 2","time":306,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,3,3,1,5,3,1,1,3,4,1,13,1,0],[0,1,3,2,3,5,2,2,3,6,4,13,6,1,0],[0,1,2,2,3,5,2,3,2,2,4,6,2,1,0],[0,1,2,3,15,5,2,6,14,2,11,2,2,1,0],[0,1,3,15,2,5,2,2,2,2,4,2,2,1,0],[0,1,2,15,2,5,2,2,2,2,4,2,2,1,0],[0,1,2,2,2,5,2,2,2,2,4,2,2,1,0],[0,1,2,2,15,5,2,2,2,2,4,2,8,1,0],[0,1,1,1,15,5,1,1,1,1,4,1,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,3],[2,7]],"wreck":[1,8],"cave":[8,3],"heli":[12,8],"barrier":{"x":10,"y":4,"type":11},"loot":{"2,1":{"wood":2},"3,1":{"wood":2},"2,2":{"wood":2},"4,2":{"wood":2},"4,3":{"wood":2},"3,4":{"wood":2},"2,5":{"wood":2},"6,1":{"wood":1,"vine":1},"9,1":{"wood":1,"vine":1},"8,2":{"wood":1,"vine":1},"7,3":{"wood":1,"vine":1},"4,4":{"vine":2},"3,5":{"vine":2},"3,6":{"vine":2},"4,8":{"vine":2},"4,9":{"vine":2},"12,1":{"stone":1},"11,2":{"stone":1},"9,2":{"herb":1},"12,2":{"herb":1},"11,3":{"herb":1},"7,4":{"herb":1},"8,4":{"cloth":1},"1,8":{"cloth":3,"vine":1},"8,3":{"stone":2,"herb":1,"key":1}},"objective":"Gather, craft, and fire the flare at the helipad."},{"id":18,"name":"Crate Cove 2","time":304,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,3,1,1,3,5,1,1,3,4,1,13,1,0],[0,1,15,2,3,15,5,2,3,2,4,13,8,1,0],[0,1,2,2,3,2,5,3,6,2,4,6,2,1,0],[0,1,2,3,14,2,5,6,2,3,4,2,2,1,0],[0,1,3,15,2,3,5,2,2,6,4,2,6,1,0],[0,1,15,2,2,15,5,2,2,2,4,2,2,1,0],[0,1,2,2,2,2,5,2,2,2,12,2,2,1,0],[0,1,2,2,2,2,5,2,2,2,4,2,2,1,0],[0,1,1,1,1,1,5,1,1,1,4,1,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,4],[2,8]],"wreck":[1,1],"cave":[7,8],"heli":[12,2],"barrier":{"x":10,"y":7,"type":12},"loot":{"2,1":{"wood":2},"5,1":{"wood":2},"4,2":{"wood":2},"4,3":{"wood":2},"3,4":{"wood":2},"2,5":{"wood":2},"5,5":{"wood":2},"9,1":{"wood":1,"vine":1},"8,2":{"wood":1,"vine":1},"7,3":{"wood":1,"vine":1},"9,4":{"wood":1,"vine":1},"2,2":{"vine":2},"5,2":{"vine":2},"3,5":{"vine":2},"2,6":{"vine":2},"5,6":{"vine":2},"12,1":{"stone":1},"11,2":{"stone":1},"8,3":{"herb":1},"11,3":{"herb":1},"7,4":{"herb":1},"9,5":{"herb":1},"12,5":{"herb":1},"4,4":{"cloth":1},"1,1":{"cloth":3,"vine":1},"7,8":{"stone":2,"herb":1}},"objective":"Gather, craft, and fire the flare at the helipad."},{"id":19,"name":"River Run 2","time":302,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,3,1,1,3,1,5,3,1,4,13,6,1,0],[0,1,2,2,3,15,2,5,3,2,4,13,2,1,0],[0,1,2,3,15,2,3,5,2,2,7,2,2,1,0],[0,1,3,15,14,3,15,5,2,3,4,2,2,1,0],[0,1,15,6,2,6,2,5,3,2,4,2,2,1,0],[0,1,2,2,2,2,2,5,2,2,4,2,2,1,0],[0,1,2,2,2,2,2,5,2,2,4,2,2,1,0],[0,1,2,2,2,2,2,5,2,2,4,2,8,1,0],[0,1,1,1,1,1,1,5,1,1,4,1,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,2],[2,6]],"wreck":[1,3],"cave":[9,6],"heli":[12,8],"barrier":{"x":10,"y":3,"type":7},"loot":{"2,1":{"wood":2},"5,1":{"wood":2},"4,2":{"wood":2},"3,3":{"wood":2},"6,3":{"wood":2},"2,4":{"wood":2},"5,4":{"wood":2},"8,1":{"wood":1,"vine":1},"8,2":{"wood":1,"vine":1},"9,4":{"wood":1,"vine":1},"8,5":{"wood":1,"vine":1},"5,2":{"vine":2},"4,3":{"vine":2},"3,4":{"vine":2},"6,4":{"vine":2},"2,5":{"vine":2},"11,1":{"stone":1},"11,2":{"stone":1},"12,1":{"herb":1},"3,5":{"herb":1},"5,5":{"herb":1},"4,4":{"cloth":1},"1,3":{"cloth":3,"vine":1},"9,6":{"stone":2,"herb":1}},"objective":"Gather, craft, and fire the flare at the helipad."},{"id":20,"name":"Helipad Rush 2","time":300,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,3,1,3,15,1,3,5,3,4,13,1,1,0],[0,1,2,3,15,2,3,15,5,2,4,8,2,1,0],[0,1,2,3,6,3,15,13,5,3,4,2,2,1,0],[0,1,15,6,2,2,6,2,5,2,4,2,6,1,0],[0,1,14,2,2,14,2,2,5,3,4,2,2,1,0],[0,1,2,2,2,2,2,2,5,2,11,2,2,1,0],[0,1,2,2,2,2,2,2,5,2,4,2,2,1,0],[0,1,2,2,2,2,2,2,5,2,4,2,2,1,0],[0,1,1,1,1,1,1,1,5,3,4,1,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,3],[2,7]],"wreck":[1,5],"cave":[9,4],"heli":[11,2],"barrier":{"x":10,"y":6,"type":11},"loot":{"2,1":{"wood":2},"4,1":{"wood":2},"7,1":{"wood":2},"3,2":{"wood":2},"6,2":{"wood":2},"3,3":{"wood":2},"5,3":{"wood":2},"9,5":{"wood":1,"vine":1},"9,3":{"wood":1,"vine":1},"9,9":{"wood":1,"vine":1},"9,1":{"wood":1,"vine":1},"5,1":{"vine":2},"4,2":{"vine":2},"7,2":{"vine":2},"6,3":{"vine":2},"2,4":{"vine":2},"11,1":{"stone":1},"7,3":{"stone":1},"4,3":{"herb":1},"3,4":{"herb":1},"6,4":{"herb":1},"12,4":{"herb":1},"2,5":{"cloth":1},"5,5":{"herb":1,"vine":1},"1,5":{"cloth":3,"vine":1},"9,4":{"stone":2,"herb":1,"key":1}},"objective":"Gather, craft, and fire the flare at the helipad."},{"id":21,"name":"Driftwood Shore 3","time":306,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,1,1,3,5,1,3,13,1,3,4,1,1,0],[0,1,2,3,15,5,2,3,2,3,13,12,2,1,0],[0,1,3,3,2,5,6,2,2,6,14,4,6,1,0],[0,1,2,2,2,5,2,2,6,2,2,4,2,1,0],[0,1,15,2,3,5,2,6,2,2,6,4,2,1,0],[0,1,2,3,15,5,2,2,2,2,2,4,2,1,0],[0,1,2,15,2,5,2,2,2,2,2,4,2,1,0],[0,1,2,15,2,5,2,2,2,2,2,4,8,1,0],[0,1,1,1,1,5,1,1,1,1,1,4,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,4],[2,8]],"wreck":[1,7],"cave":[6,2],"heli":[12,8],"barrier":{"x":11,"y":2,"type":12},"loot":{"4,1":{"wood":2},"3,2":{"wood":2},"2,3":{"wood":2},"3,3":{"wood":2},"4,5":{"wood":2},"3,6":{"wood":2},"7,1":{"wood":1,"vine":1},"10,1":{"wood":1,"vine":1},"7,2":{"wood":1,"vine":1},"9,2":{"wood":1,"vine":1},"4,2":{"vine":2},"2,5":{"vine":2},"4,6":{"vine":2},"3,7":{"vine":2},"3,8":{"vine":2},"8,1":{"stone":1},"10,2":{"stone":1},"6,3":{"herb":1},"9,3":{"herb":1},"12,3":{"herb":1},"8,4":{"herb":1},"7,5":{"herb":1},"10,5":{"herb":1},"10,3":{"cloth":1},"1,7":{"cloth":3,"vine":1},"6,2":{"stone":2,"herb":1}},"objective":"Gather, craft, and fire the flare at the helipad."},{"id":22,"name":"Vine Thicket 3","time":304,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,1,1,3,1,5,3,1,1,3,4,1,1,0],[0,1,2,3,2,2,5,13,2,3,13,4,8,1,0],[0,1,3,15,2,3,5,2,3,6,2,4,6,1,0],[0,1,15,2,3,15,5,2,6,14,2,4,2,1,0],[0,1,2,2,3,2,5,6,2,2,2,7,2,1,0],[0,1,2,15,2,2,5,2,2,2,2,4,2,1,0],[0,1,2,15,2,2,5,2,2,2,2,4,2,1,0],[0,1,2,2,2,2,5,2,2,2,2,4,2,1,0],[0,1,1,1,1,1,5,1,1,1,1,4,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,2],[2,6]],"wreck":[1,9],"cave":[8,7],"heli":[12,2],"barrier":{"x":11,"y":5,"type":7},"loot":{"4,1":{"wood":2},"3,2":{"wood":2},"2,3":{"wood":2},"5,3":{"wood":2},"4,4":{"wood":2},"4,5":{"wood":2},"7,1":{"wood":1,"vine":1},"10,1":{"wood":1,"vine":1},"9,2":{"wood":1,"vine":1},"8,3":{"wood":1,"vine":1},"3,3":{"vine":2},"2,4":{"vine":2},"5,4":{"vine":2},"3,6":{"vine":2},"3,7":{"vine":2},"7,2":{"stone":1},"10,2":{"stone":1},"9,3":{"herb":1},"12,3":{"herb":1},"8,4":{"herb":1},"7,5":{"herb":1},"9,4":{"cloth":1},"1,9":{"cloth":3,"vine":1},"8,7":{"stone":2,"herb":1}},"objective":"Gather, craft, and fire the flare at the helipad."},{"id":23,"name":"Stone Crossing 3","time":302,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,1,3,1,1,3,5,1,1,3,4,1,1,0],[0,1,3,15,2,3,15,5,2,3,2,4,13,1,0],[0,1,2,2,3,15,6,5,3,13,2,4,6,1,0],[0,1,14,2,3,6,2,5,3,2,2,4,2,1,0],[0,1,2,2,15,2,2,5,2,2,2,4,2,1,0],[0,1,2,15,2,2,6,5,2,6,2,4,2,1,0],[0,1,2,2,2,2,2,5,2,2,2,4,2,1,0],[0,1,2,2,2,2,2,5,2,2,2,11,8,1,0],[0,1,1,1,1,1,1,5,1,1,1,4,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,3],[2,7]],"wreck":[1,2],"cave":[10,5],"heli":[12,8],"barrier":{"x":11,"y":8,"type":11},"loot":{"3,1":{"wood":2},"6,1":{"wood":2},"2,2":{"wood":2},"5,2":{"wood":2},"4,3":{"wood":2},"4,4":{"wood":2},"10,1":{"wood":1,"vine":1},"9,2":{"wood":1,"vine":1},"8,3":{"wood":1,"vine":1},"8,4":{"wood":1,"vine":1},"3,2":{"vine":2},"6,2":{"vine":2},"5,3":{"vine":2},"4,5":{"vine":2},"3,6":{"vine":2},"12,2":{"stone":1},"9,3":{"stone":1},"6,3":{"herb":1},"12,3":{"herb":1},"5,4":{"herb":1},"6,6":{"herb":1},"9,6":{"herb":1},"2,4":{"cloth":1},"1,2":{"cloth":3,"vine":1},"10,5":{"stone":2,"herb":1,"key":1}},"objective":"Gather, craft, and fire the flare at the helipad."},{"id":24,"name":"Misty Pass 3","time":300,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,1,3,1,1,3,1,5,3,13,4,13,1,0],[0,1,3,15,2,3,15,2,5,3,2,4,8,1,0],[0,1,15,2,3,15,2,3,5,2,2,4,6,1,0],[0,1,2,15,6,14,2,6,5,2,3,12,2,1,0],[0,1,2,6,14,2,6,2,5,6,3,4,2,1,0],[0,1,2,2,2,2,2,2,5,2,2,4,2,1,0],[0,1,2,2,2,2,2,2,5,2,2,4,2,1,0],[0,1,2,2,2,2,2,2,5,2,2,4,2,1,0],[0,1,1,1,1,1,1,1,5,1,1,4,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,4],[2,8]],"wreck":[1,4],"cave":[9,3],"heli":[12,2],"barrier":{"x":11,"y":4,"type":12},"loot":{"3,1":{"wood":2},"6,1":{"wood":2},"2,2":{"wood":2},"5,2":{"wood":2},"4,3":{"wood":2},"7,3":{"wood":2},"9,1":{"wood":1,"vine":1},"9,2":{"wood":1,"vine":1},"10,4":{"wood":1,"vine":1},"10,5":{"wood":1,"vine":1},"3,2":{"vine":2},"6,2":{"vine":2},"2,3":{"vine":2},"5,3":{"vine":2},"3,4":{"vine":2},"10,1":{"stone":1},"12,1":{"stone":1},"12,3":{"herb":1},"4,4":{"herb":1},"7,4":{"herb":1},"3,5":{"herb":1},"6,5":{"herb":1},"9,5":{"herb":1},"5,4":{"cloth":1},"4,5":{"herb":1,"vine":1},"1,4":{"cloth":3,"vine":1},"9,3":{"stone":2,"herb":1}},"objective":"Gather, craft, and fire the flare at the helipad."},{"id":25,"name":"Ancient Gate 3","time":298,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,3,15,1,5,3,1,1,4,1,1,13,1,0],[0,1,2,2,2,5,2,2,3,4,2,13,6,1,0],[0,1,14,2,3,5,2,3,6,4,6,6,2,1,0],[0,1,2,3,3,5,3,2,2,4,2,2,2,1,0],[0,1,3,3,2,5,2,2,2,4,2,2,2,1,0],[0,1,2,15,2,5,2,2,2,4,2,2,2,1,0],[0,1,15,2,2,5,2,2,2,7,2,2,2,1,0],[0,1,2,2,15,5,2,2,2,4,2,8,2,1,0],[0,1,1,1,15,5,1,1,1,4,1,1,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,2],[2,6]],"wreck":[1,6],"cave":[7,8],"heli":[11,8],"barrier":{"x":9,"y":7,"type":7},"loot":{"2,1":{"wood":2},"4,3":{"wood":2},"3,4":{"wood":2},"4,4":{"wood":2},"2,5":{"wood":2},"3,5":{"wood":2},"6,1":{"wood":1,"vine":1},"8,2":{"wood":1,"vine":1},"7,3":{"wood":1,"vine":1},"6,4":{"wood":1,"vine":1},"3,1":{"vine":2},"3,6":{"vine":2},"2,7":{"vine":2},"4,8":{"vine":2},"4,9":{"vine":2},"12,1":{"stone":1},"11,2":{"stone":1},"12,2":{"herb":1},"8,3":{"herb":1},"10,3":{"herb":1},"11,3":{"herb":1},"2,3":{"cloth":1},"1,6":{"cloth":3,"vine":1},"7,8":{"stone":2,"herb":1}},"objective":"Gather, craft, and fire the flare at the helipad."},{"id":26,"name":"Cliff Trail 3","time":296,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,3,1,1,3,5,1,3,4,1,1,13,1,0],[0,1,15,2,3,15,5,2,3,4,2,13,8,1,0],[0,1,2,3,15,2,5,3,6,11,6,2,2,1,0],[0,1,2,3,14,2,5,6,2,4,6,2,6,1,0],[0,1,3,15,2,15,5,2,2,4,2,2,2,1,0],[0,1,2,2,2,2,5,2,2,4,2,2,2,1,0],[0,1,2,2,2,2,5,2,3,4,2,2,2,1,0],[0,1,2,2,2,2,5,2,2,4,2,2,2,1,0],[0,1,1,1,1,1,5,1,1,4,1,1,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,3],[2,7]],"wreck":[1,8],"cave":[8,6],"heli":[12,2],"barrier":{"x":9,"y":3,"type":11},"loot":{"2,1":{"wood":2},"5,1":{"wood":2},"4,2":{"wood":2},"3,3":{"wood":2},"3,4":{"wood":2},"2,5":{"wood":2},"8,1":{"wood":1,"vine":1},"8,2":{"wood":1,"vine":1},"7,3":{"wood":1,"vine":1},"8,7":{"wood":1,"vine":1},"2,2":{"vine":2},"5,2":{"vine":2},"4,3":{"vine":2},"3,5":{"vine":2},"5,5":{"vine":2},"12,1":{"stone":1},"11,2":{"stone":1},"8,3":{"herb":1},"10,3":{"herb":1},"7,4":{"herb":1},"10,4":{"herb":1},"12,4":{"herb":1},"4,4":{"cloth":1},"1,8":{"cloth":3,"vine":1},"8,6":{"stone":2,"herb":1,"key":1}},"objective":"Gather, craft, and fire the flare at the helipad."},{"id":27,"name":"Swamp Edge 3","time":294,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,3,1,1,3,1,5,3,4,1,13,1,1,0],[0,1,2,2,3,2,2,5,6,4,13,6,2,1,0],[0,1,2,3,15,2,3,5,2,4,6,2,2,1,0],[0,1,2,15,2,3,15,5,2,4,2,2,6,1,0],[0,1,15,14,2,15,2,5,3,4,2,6,2,1,0],[0,1,2,2,6,2,2,5,3,12,2,2,2,1,0],[0,1,2,2,2,2,2,5,3,4,2,2,2,1,0],[0,1,2,2,2,2,2,5,2,4,2,2,8,1,0],[0,1,1,1,1,1,1,5,1,4,1,1,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,4],[2,8]],"wreck":[1,1],"cave":[8,4],"heli":[12,8],"barrier":{"x":9,"y":6,"type":12},"loot":{"2,1":{"wood":2},"5,1":{"wood":2},"4,2":{"wood":2},"3,3":{"wood":2},"6,3":{"wood":2},"5,4":{"wood":2},"8,1":{"wood":1,"vine":1},"8,6":{"wood":1,"vine":1},"8,7":{"wood":1,"vine":1},"8,5":{"wood":1,"vine":1},"4,3":{"vine":2},"3,4":{"vine":2},"6,4":{"vine":2},"2,5":{"vine":2},"5,5":{"vine":2},"11,1":{"stone":1},"10,2":{"stone":1},"8,2":{"herb":1},"11,2":{"herb":1},"10,3":{"herb":1},"12,4":{"herb":1},"11,5":{"herb":1},"4,6":{"herb":1},"3,5":{"cloth":1},"1,1":{"cloth":3,"vine":1},"8,4":{"stone":2,"herb":1}},"objective":"Gather, craft, and fire the flare at the helipad."},{"id":28,"name":"Crate Cove 3","time":292,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,1,1,3,15,1,3,5,4,1,13,1,1,0],[0,1,2,3,15,2,3,15,2,7,13,6,8,1,0],[0,1,3,15,14,3,15,6,5,4,6,2,6,1,0],[0,1,14,2,2,2,2,2,5,4,2,2,2,1,0],[0,1,2,2,2,2,2,2,5,4,2,2,2,1,0],[0,1,2,2,2,2,2,2,5,4,2,2,2,1,0],[0,1,2,2,2,2,2,2,5,4,2,2,2,1,0],[0,1,2,2,2,2,2,2,5,4,2,2,2,1,0],[0,1,1,1,1,1,1,1,5,4,1,1,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,2],[2,6]],"wreck":[1,3],"cave":[8,2],"heli":[12,2],"barrier":{"x":9,"y":2,"type":7},"loot":{"4,1":{"wood":2},"7,1":{"wood":2},"3,2":{"wood":2},"6,2":{"wood":2},"2,3":{"wood":2},"5,3":{"wood":2},"5,1":{"vine":2},"4,2":{"vine":2},"7,2":{"vine":2},"3,3":{"vine":2},"6,3":{"vine":2},"11,1":{"stone":1},"10,2":{"stone":1},"11,2":{"herb":1},"7,3":{"herb":1},"10,3":{"herb":1},"12,3":{"herb":1},"4,3":{"cloth":1},"2,4":{"herb":1,"vine":1},"1,3":{"cloth":3,"vine":1},"8,2":{"stone":2,"herb":1}},"objective":"Gather, craft, and fire the flare at the helipad."},{"id":29,"name":"River Run 3","time":290,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,1,1,3,5,1,3,1,1,4,13,1,1,0],[0,1,2,3,15,5,3,13,2,3,4,2,2,1,0],[0,1,2,3,2,5,3,2,2,6,4,2,6,1,0],[0,1,3,14,2,5,2,2,6,2,4,6,2,1,0],[0,1,15,2,3,5,2,6,2,2,11,2,2,1,0],[0,1,2,3,15,5,2,2,2,2,4,2,2,1,0],[0,1,2,15,2,5,2,2,2,2,4,2,2,1,0],[0,1,15,2,2,5,2,2,2,2,4,2,8,1,0],[0,1,1,1,1,5,1,1,1,1,4,1,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,3],[2,7]],"wreck":[1,5],"cave":[8,7],"heli":[12,8],"barrier":{"x":10,"y":5,"type":11},"loot":{"4,1":{"wood":2},"3,2":{"wood":2},"3,3":{"wood":2},"2,4":{"wood":2},"4,5":{"wood":2},"3,6":{"wood":2},"7,1":{"wood":1,"vine":1},"6,2":{"wood":1,"vine":1},"9,2":{"wood":1,"vine":1},"6,3":{"wood":1,"vine":1},"4,2":{"vine":2},"2,5":{"vine":2},"4,6":{"vine":2},"3,7":{"vine":2},"2,8":{"vine":2},"11,1":{"stone":1},"7,2":{"stone":1},"9,3":{"herb":1},"12,3":{"herb":1},"8,4":{"herb":1},"11,4":{"herb":1},"7,5":{"herb":1},"3,4":{"cloth":1},"1,5":{"cloth":3,"vine":1},"8,7":{"stone":2,"herb":1,"key":1}},"objective":"Gather, craft, and fire the flare at the helipad."},{"id":30,"name":"Helipad Rush 3","time":288,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,1,3,3,1,5,3,1,1,4,1,1,1,0],[0,1,3,3,2,3,5,2,2,3,4,8,2,1,0],[0,1,3,15,2,15,5,2,3,13,4,2,13,1,0],[0,1,2,2,2,15,5,2,3,6,4,6,2,1,0],[0,1,14,2,15,2,5,2,6,2,4,6,2,1,0],[0,1,2,15,2,2,5,6,2,6,4,2,2,1,0],[0,1,2,2,2,2,5,2,2,2,4,2,2,1,0],[0,1,2,2,2,2,5,2,2,2,12,2,2,1,0],[0,1,1,1,1,1,5,1,1,1,4,1,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,4],[2,8]],"wreck":[1,7],"cave":[7,5],"heli":[11,2],"barrier":{"x":10,"y":8,"type":12},"loot":{"3,1":{"wood":2},"4,1":{"wood":2},"2,2":{"wood":2},"3,2":{"wood":2},"5,2":{"wood":2},"2,3":{"wood":2},"7,1":{"wood":1,"vine":1},"9,2":{"wood":1,"vine":1},"8,3":{"wood":1,"vine":1},"8,4":{"wood":1,"vine":1},"3,3":{"vine":2},"5,3":{"vine":2},"5,4":{"vine":2},"4,5":{"vine":2},"3,6":{"vine":2},"9,3":{"stone":1},"12,3":{"stone":1},"9,4":{"herb":1},"11,4":{"herb":1},"8,5":{"herb":1},"11,5":{"herb":1},"7,6":{"herb":1},"9,6":{"herb":1},"2,5":{"cloth":1},"1,7":{"cloth":3,"vine":1},"7,5":{"stone":2,"herb":1}},"objective":"Gather, craft, and fire the flare at the helipad."},{"id":31,"name":"Driftwood Shore 4","time":294,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,1,3,1,1,3,5,1,1,4,1,1,1,0],[0,1,2,15,2,3,15,5,2,3,4,2,13,1,0],[0,1,3,2,3,15,2,5,3,2,4,13,6,1,0],[0,1,14,2,3,6,2,5,3,2,7,13,2,1,0],[0,1,2,15,6,2,2,5,2,2,4,2,2,1,0],[0,1,2,6,2,2,6,5,2,2,4,2,2,1,0],[0,1,2,2,2,2,2,5,2,2,4,2,2,1,0],[0,1,2,2,2,2,2,5,2,2,4,2,8,1,0],[0,1,1,1,1,1,1,5,1,1,4,1,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,2],[2,6]],"wreck":[1,9],"cave":[9,3],"heli":[12,8],"barrier":{"x":10,"y":4,"type":7},"loot":{"3,1":{"wood":2},"6,1":{"wood":2},"5,2":{"wood":2},"2,3":{"wood":2},"4,3":{"wood":2},"4,4":{"wood":2},"9,2":{"wood":1,"vine":1},"8,3":{"wood":1,"vine":1},"8,4":{"wood":1,"vine":1},"3,2":{"vine":2},"6,2":{"vine":2},"5,3":{"vine":2},"3,5":{"vine":2},"12,2":{"stone":1},"11,3":{"stone":1},"11,4":{"stone":1},"12,3":{"herb":1},"5,4":{"herb":1},"4,5":{"herb":1},"3,6":{"herb":1},"6,6":{"herb":1},"2,4":{"cloth":1},"1,9":{"cloth":3,"vine":1},"9,3":{"stone":2,"herb":1}},"objective":"Cross tougher terrain and signal rescue before nightfall."},{"id":32,"name":"Vine Thicket 4","time":292,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,1,3,1,1,3,1,5,3,4,1,13,1,0],[0,1,3,2,2,3,15,2,5,3,4,2,8,1,0],[0,1,2,2,3,15,2,3,5,2,4,13,6,1,0],[0,1,2,2,15,14,2,15,5,2,4,13,2,1,0],[0,1,2,6,6,2,6,14,5,6,4,2,6,1,0],[0,1,2,2,2,2,2,2,5,3,4,2,2,1,0],[0,1,2,2,2,2,2,2,5,2,11,2,2,1,0],[0,1,2,2,2,2,2,2,5,2,4,2,2,1,0],[0,1,1,1,1,1,1,1,5,1,4,1,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,3],[2,7]],"wreck":[1,2],"cave":[9,8],"heli":[12,2],"barrier":{"x":10,"y":7,"type":11},"loot":{"3,1":{"wood":2},"6,1":{"wood":2},"2,2":{"wood":2},"5,2":{"wood":2},"4,3":{"wood":2},"7,3":{"wood":2},"9,1":{"wood":1,"vine":1},"9,2":{"wood":1,"vine":1},"9,6":{"wood":1,"vine":1},"6,2":{"vine":2},"5,3":{"vine":2},"4,4":{"vine":2},"7,4":{"vine":2},"12,1":{"stone":1},"11,3":{"stone":1},"11,4":{"stone":1},"12,3":{"herb":1},"3,5":{"herb":1},"4,5":{"herb":1},"6,5":{"herb":1},"9,5":{"herb":1},"12,5":{"herb":1},"5,4":{"cloth":1},"7,5":{"herb":1,"vine":1},"1,2":{"cloth":3,"vine":1},"9,8":{"stone":2,"herb":1,"key":1}},"objective":"Cross tougher terrain and signal rescue before nightfall."},{"id":33,"name":"Stone Crossing 4","time":290,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,3,15,1,5,3,1,3,3,1,4,13,1,0],[0,1,3,2,3,5,2,2,13,2,2,4,6,1,0],[0,1,2,2,3,5,2,13,6,2,6,12,2,1,0],[0,1,2,3,15,5,6,14,2,6,2,4,6,1,0],[0,1,3,15,2,5,2,2,6,2,2,4,2,1,0],[0,1,15,2,2,5,2,2,2,2,2,4,2,1,0],[0,1,2,2,2,5,2,2,2,2,2,4,2,1,0],[0,1,2,2,2,5,2,2,2,2,2,4,8,1,0],[0,1,1,1,1,5,1,1,1,1,1,4,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,4],[2,8]],"wreck":[1,4],"cave":[6,6],"heli":[12,8],"barrier":{"x":11,"y":3,"type":12},"loot":{"2,1":{"wood":2},"2,2":{"wood":2},"4,2":{"wood":2},"4,3":{"wood":2},"3,4":{"wood":2},"2,5":{"wood":2},"6,1":{"wood":1,"vine":1},"8,1":{"wood":1,"vine":1},"9,1":{"wood":1,"vine":1},"3,1":{"vine":2},"4,4":{"vine":2},"3,5":{"vine":2},"2,6":{"vine":2},"12,1":{"stone":1},"8,2":{"stone":1},"7,3":{"stone":1},"12,2":{"herb":1},"8,3":{"herb":1},"10,3":{"herb":1},"6,4":{"herb":1},"9,4":{"herb":1},"12,4":{"herb":1},"8,5":{"herb":1},"7,4":{"cloth":1},"1,4":{"cloth":3,"vine":1},"6,6":{"stone":2,"herb":1}},"objective":"Cross tougher terrain and signal rescue before nightfall."},{"id":34,"name":"Misty Pass 4","time":288,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,3,1,1,3,5,1,3,13,1,4,13,1,0],[0,1,2,2,3,15,5,3,3,2,13,4,8,1,0],[0,1,2,3,15,2,5,6,2,2,6,4,2,1,0],[0,1,3,3,14,2,5,2,2,6,2,4,6,1,0],[0,1,15,2,2,15,5,2,6,2,2,4,2,1,0],[0,1,2,2,2,2,5,2,2,2,2,7,2,1,0],[0,1,2,2,2,2,5,2,2,2,2,4,2,1,0],[0,1,2,2,2,2,5,2,2,2,2,4,2,1,0],[0,1,1,1,1,1,5,1,1,1,1,4,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,2],[2,6]],"wreck":[1,6],"cave":[8,4],"heli":[12,2],"barrier":{"x":11,"y":6,"type":7},"loot":{"2,1":{"wood":2},"5,1":{"wood":2},"4,2":{"wood":2},"3,3":{"wood":2},"2,4":{"wood":2},"3,4":{"wood":2},"8,1":{"wood":1,"vine":1},"7,2":{"wood":1,"vine":1},"8,2":{"wood":1,"vine":1},"5,2":{"vine":2},"4,3":{"vine":2},"2,5":{"vine":2},"5,5":{"vine":2},"9,1":{"stone":1},"12,1":{"stone":1},"10,2":{"stone":1},"7,3":{"herb":1},"10,3":{"herb":1},"9,4":{"herb":1},"12,4":{"herb":1},"8,5":{"herb":1},"4,4":{"cloth":1},"1,6":{"cloth":3,"vine":1},"8,4":{"stone":2,"herb":1}},"objective":"Cross tougher terrain and signal rescue before nightfall."},{"id":35,"name":"Ancient Gate 4","time":286,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,3,1,3,15,1,5,3,1,1,4,1,1,0],[0,1,2,2,3,2,2,5,13,2,2,11,2,1,0],[0,1,2,3,15,2,3,5,2,2,3,4,2,1,0],[0,1,3,15,2,2,15,5,2,3,6,4,13,1,0],[0,1,13,14,2,6,2,5,6,2,2,4,6,1,0],[0,1,2,2,6,2,2,5,2,2,6,4,2,1,0],[0,1,2,2,2,2,2,5,2,2,2,4,2,1,0],[0,1,2,2,2,2,2,5,2,2,2,8,2,1,0],[0,1,1,1,1,1,1,5,1,1,1,4,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,3],[2,7]],"wreck":[1,8],"cave":[10,2],"heli":[11,8],"barrier":{"x":11,"y":2,"type":11},"loot":{"2,1":{"wood":2},"4,1":{"wood":2},"4,2":{"wood":2},"3,3":{"wood":2},"6,3":{"wood":2},"2,4":{"wood":2},"8,1":{"wood":1,"vine":1},"10,3":{"wood":1,"vine":1},"9,4":{"wood":1,"vine":1},"5,1":{"vine":2},"4,3":{"vine":2},"3,4":{"vine":2},"6,4":{"vine":2},"8,2":{"stone":1},"12,4":{"stone":1},"2,5":{"stone":1},"10,4":{"herb":1},"5,5":{"herb":1},"8,5":{"herb":1},"12,5":{"herb":1},"4,6":{"herb":1},"10,6":{"herb":1},"3,5":{"cloth":1},"1,8":{"cloth":3,"vine":1},"10,2":{"stone":2,"herb":1,"key":1}},"objective":"Cross tougher terrain and signal rescue before nightfall."},{"id":36,"name":"Cliff Trail 4","time":284,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,1,1,3,1,1,3,5,1,1,4,1,1,0],[0,1,2,3,15,2,3,15,5,2,3,4,8,1,0],[0,1,3,15,2,3,15,13,5,3,13,4,13,1,0],[0,1,2,6,2,2,6,2,5,3,2,4,6,1,0],[0,1,6,2,6,14,2,6,5,14,6,12,2,1,0],[0,1,2,2,2,2,2,2,5,2,2,4,2,1,0],[0,1,2,2,2,2,2,2,5,2,2,4,2,1,0],[0,1,2,2,2,2,2,2,5,2,2,4,2,1,0],[0,1,1,1,1,1,1,1,5,1,1,4,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,4],[2,8]],"wreck":[1,1],"cave":[9,7],"heli":[12,2],"barrier":{"x":11,"y":5,"type":12},"loot":{"4,1":{"wood":2},"7,1":{"wood":2},"3,2":{"wood":2},"6,2":{"wood":2},"2,3":{"wood":2},"5,3":{"wood":2},"10,2":{"wood":1,"vine":1},"9,3":{"wood":1,"vine":1},"9,4":{"wood":1,"vine":1},"4,2":{"vine":2},"7,2":{"vine":2},"3,3":{"vine":2},"6,3":{"vine":2},"7,3":{"stone":1},"10,3":{"stone":1},"12,3":{"stone":1},"3,4":{"herb":1},"6,4":{"herb":1},"12,4":{"herb":1},"2,5":{"herb":1},"4,5":{"herb":1},"7,5":{"herb":1},"10,5":{"herb":1},"5,5":{"cloth":1},"9,5":{"herb":1,"vine":1},"1,1":{"cloth":3,"vine":1},"9,7":{"stone":2,"herb":1}},"objective":"Cross tougher terrain and signal rescue before nightfall."},{"id":37,"name":"Swamp Edge 4","time":282,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,1,1,3,5,1,3,1,4,13,6,1,1,0],[0,1,2,3,15,5,3,13,2,4,13,2,2,1,0],[0,1,3,15,2,5,3,2,2,4,2,2,6,1,0],[0,1,3,2,3,5,14,2,6,4,2,6,2,1,0],[0,1,2,2,3,5,2,2,2,4,6,2,2,1,0],[0,1,2,2,15,5,2,2,2,4,2,2,2,1,0],[0,1,2,15,2,5,2,2,2,4,2,2,2,1,0],[0,1,2,2,2,5,2,2,2,7,2,2,8,1,0],[0,1,1,1,1,5,1,1,1,4,1,1,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,2],[2,6]],"wreck":[1,3],"cave":[7,5],"heli":[12,8],"barrier":{"x":9,"y":8,"type":7},"loot":{"4,1":{"wood":2},"3,2":{"wood":2},"2,3":{"wood":2},"2,4":{"wood":2},"4,4":{"wood":2},"4,5":{"wood":2},"7,1":{"wood":1,"vine":1},"6,2":{"wood":1,"vine":1},"6,3":{"wood":1,"vine":1},"4,2":{"vine":2},"3,3":{"vine":2},"4,6":{"vine":2},"3,7":{"vine":2},"10,1":{"stone":1},"7,2":{"stone":1},"10,2":{"stone":1},"11,1":{"herb":1},"12,3":{"herb":1},"8,4":{"herb":1},"11,4":{"herb":1},"10,5":{"herb":1},"6,4":{"cloth":1},"1,3":{"cloth":3,"vine":1},"7,5":{"stone":2,"herb":1}},"objective":"Cross tougher terrain and signal rescue before nightfall."},{"id":38,"name":"Crate Cove 4","time":280,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,1,3,15,1,5,3,1,4,13,1,1,1,0],[0,1,2,3,2,2,5,2,2,4,6,2,8,1,0],[0,1,2,14,2,3,5,2,2,4,2,2,13,1,0],[0,1,15,2,3,15,5,2,3,11,2,13,2,1,0],[0,1,2,3,3,2,5,3,6,4,6,2,2,1,0],[0,1,2,15,2,2,5,6,2,4,6,2,6,1,0],[0,1,2,2,2,2,5,2,2,4,2,2,2,1,0],[0,1,2,2,2,2,5,2,2,4,2,2,2,1,0],[0,1,1,1,1,1,5,1,1,4,1,1,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,3],[2,7]],"wreck":[1,5],"cave":[8,3],"heli":[12,2],"barrier":{"x":9,"y":4,"type":11},"loot":{"3,1":{"wood":2},"3,2":{"wood":2},"5,3":{"wood":2},"4,4":{"wood":2},"3,5":{"wood":2},"4,5":{"wood":2},"7,1":{"wood":1,"vine":1},"8,4":{"wood":1,"vine":1},"7,5":{"wood":1,"vine":1},"4,1":{"vine":2},"2,4":{"vine":2},"5,4":{"vine":2},"3,6":{"vine":2},"10,1":{"stone":1},"12,3":{"stone":1},"11,4":{"stone":1},"10,2":{"herb":1},"8,5":{"herb":1},"10,5":{"herb":1},"7,6":{"herb":1},"10,6":{"herb":1},"12,6":{"herb":1},"3,3":{"cloth":1},"1,5":{"cloth":3,"vine":1},"8,3":{"stone":2,"herb":1,"key":1}},"objective":"Cross tougher terrain and signal rescue before nightfall."},{"id":39,"name":"River Run 4","time":278,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,1,3,1,1,3,5,1,4,13,1,13,1,0],[0,1,3,15,2,3,15,5,13,4,2,2,6,1,0],[0,1,15,2,3,15,2,5,3,4,2,6,2,1,0],[0,1,2,3,6,14,2,5,3,4,6,2,2,1,0],[0,1,2,6,2,2,6,5,2,4,2,2,6,1,0],[0,1,2,2,2,2,2,5,2,4,2,2,2,1,0],[0,1,2,2,2,2,2,5,2,12,2,2,2,1,0],[0,1,2,2,2,2,2,5,2,4,2,2,8,1,0],[0,1,1,1,1,1,1,5,3,4,1,1,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,4],[2,8]],"wreck":[1,7],"cave":[8,8],"heli":[12,8],"barrier":{"x":9,"y":7,"type":12},"loot":{"3,1":{"wood":2},"6,1":{"wood":2},"2,2":{"wood":2},"5,2":{"wood":2},"4,3":{"wood":2},"3,4":{"wood":2},"8,3":{"wood":1,"vine":1},"8,4":{"wood":1,"vine":1},"8,9":{"wood":1,"vine":1},"3,2":{"vine":2},"6,2":{"vine":2},"2,3":{"vine":2},"5,3":{"vine":2},"10,1":{"stone":1},"12,1":{"stone":1},"8,2":{"stone":1},"12,2":{"herb":1},"11,3":{"herb":1},"4,4":{"herb":1},"10,4":{"herb":1},"3,5":{"herb":1},"6,5":{"herb":1},"12,5":{"herb":1},"5,4":{"cloth":1},"1,7":{"cloth":3,"vine":1},"8,8":{"stone":2,"herb":1}},"objective":"Cross tougher terrain and signal rescue before nightfall."},{"id":40,"name":"Helipad Rush 4","time":276,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,1,3,1,1,3,1,5,4,1,1,13,1,0],[0,1,2,2,2,3,2,2,5,4,2,8,13,1,0],[0,1,15,2,3,15,2,3,5,7,2,13,2,1,0],[0,1,2,3,15,2,2,15,5,4,2,6,2,1,0],[0,1,2,6,14,2,6,14,5,4,6,2,6,1,0],[0,1,2,2,2,2,2,2,2,4,2,2,2,1,0],[0,1,2,2,2,2,2,2,5,4,2,2,2,1,0],[0,1,2,2,2,2,2,2,5,4,2,2,2,1,0],[0,1,1,1,1,1,1,1,5,4,1,1,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,2],[2,6]],"wreck":[1,9],"cave":[8,6],"heli":[11,2],"barrier":{"x":9,"y":3,"type":7},"loot":{"3,1":{"wood":2},"6,1":{"wood":2},"5,2":{"wood":2},"4,3":{"wood":2},"7,3":{"wood":2},"3,4":{"wood":2},"2,3":{"vine":2},"5,3":{"vine":2},"4,4":{"vine":2},"7,4":{"vine":2},"12,1":{"stone":1},"12,2":{"stone":1},"11,3":{"stone":1},"11,4":{"herb":1},"3,5":{"herb":1},"6,5":{"herb":1},"10,5":{"herb":1},"12,5":{"herb":1},"4,5":{"cloth":1},"7,5":{"herb":1,"vine":1},"1,9":{"cloth":3,"vine":1},"8,6":{"stone":2,"herb":1}},"objective":"Cross tougher terrain and signal rescue before nightfall."},{"id":41,"name":"Driftwood Shore 5","time":282,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,3,1,1,5,3,1,3,13,4,1,13,1,0],[0,1,3,2,3,5,2,2,3,2,4,13,6,1,0],[0,1,2,2,3,5,2,6,14,2,4,6,2,1,0],[0,1,2,3,15,5,6,2,2,6,4,2,6,1,0],[0,1,6,15,2,5,2,2,2,2,4,2,2,1,0],[0,1,15,2,2,5,2,2,2,2,11,2,2,1,0],[0,1,2,2,2,5,2,2,2,2,4,2,2,1,0],[0,1,2,2,15,5,2,2,2,2,4,2,8,1,0],[0,1,1,1,1,5,1,1,1,1,4,1,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,3],[2,7]],"wreck":[1,2],"cave":[8,4],"heli":[12,8],"barrier":{"x":10,"y":6,"type":11},"loot":{"2,1":{"wood":2},"2,2":{"wood":2},"4,2":{"wood":2},"4,3":{"wood":2},"3,4":{"wood":2},"6,1":{"wood":1,"vine":1},"8,1":{"wood":1,"vine":1},"8,2":{"wood":1,"vine":1},"4,4":{"vine":2},"3,5":{"vine":2},"2,6":{"vine":2},"4,8":{"vine":2},"9,1":{"stone":1},"12,1":{"stone":1},"11,2":{"stone":1},"12,2":{"herb":1},"7,3":{"herb":1},"11,3":{"herb":1},"6,4":{"herb":1},"9,4":{"herb":1},"12,4":{"herb":1},"2,5":{"herb":1},"8,3":{"cloth":1},"1,2":{"cloth":3,"vine":1},"8,4":{"stone":2,"herb":1,"key":1}},"objective":"Cross tougher terrain and signal rescue before nightfall."},{"id":42,"name":"Vine Thicket 5","time":280,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,3,1,1,3,5,1,3,1,4,13,6,1,0],[0,1,2,2,3,15,5,2,3,2,12,13,8,1,0],[0,1,2,3,15,2,5,3,2,2,4,2,2,1,0],[0,1,2,3,14,2,5,6,2,13,4,2,6,1,0],[0,1,15,2,2,15,5,2,6,6,4,6,2,1,0],[0,1,2,2,6,2,5,6,2,2,4,2,2,1,0],[0,1,2,2,2,2,5,2,2,2,4,2,2,1,0],[0,1,2,2,2,2,5,2,2,2,4,2,2,1,0],[0,1,1,1,1,1,5,1,1,1,4,1,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,4],[2,8]],"wreck":[1,4],"cave":[7,2],"heli":[12,2],"barrier":{"x":10,"y":2,"type":12},"loot":{"2,1":{"wood":2},"5,1":{"wood":2},"4,2":{"wood":2},"3,3":{"wood":2},"3,4":{"wood":2},"8,1":{"wood":1,"vine":1},"8,2":{"wood":1,"vine":1},"7,3":{"wood":1,"vine":1},"5,2":{"vine":2},"4,3":{"vine":2},"2,5":{"vine":2},"5,5":{"vine":2},"11,1":{"stone":1},"11,2":{"stone":1},"9,4":{"stone":1},"12,1":{"herb":1},"7,4":{"herb":1},"12,4":{"herb":1},"8,5":{"herb":1},"9,5":{"herb":1},"11,5":{"herb":1},"4,6":{"herb":1},"7,6":{"herb":1},"4,4":{"cloth":1},"1,4":{"cloth":3,"vine":1},"7,2":{"stone":2,"herb":1}},"objective":"Cross tougher terrain and signal rescue before nightfall."},{"id":43,"name":"Stone Crossing 5","time":278,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,3,1,3,15,1,5,3,1,4,13,1,1,0],[0,1,2,3,3,2,3,5,2,2,4,6,2,1,0],[0,1,2,15,14,2,15,5,2,2,4,2,2,1,0],[0,1,15,13,2,2,13,5,2,3,4,2,6,1,0],[0,1,6,2,2,6,2,5,3,2,7,6,2,1,0],[0,1,2,2,6,2,2,5,2,2,4,2,2,1,0],[0,1,2,2,2,2,2,5,2,2,4,2,2,1,0],[0,1,2,2,2,2,2,5,2,2,4,2,8,1,0],[0,1,1,1,1,1,1,5,1,1,4,1,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,2],[2,6]],"wreck":[1,6],"cave":[9,7],"heli":[12,8],"barrier":{"x":10,"y":5,"type":7},"loot":{"2,1":{"wood":2},"4,1":{"wood":2},"3,2":{"wood":2},"4,2":{"wood":2},"6,2":{"wood":2},"8,1":{"wood":1,"vine":1},"9,4":{"wood":1,"vine":1},"8,5":{"wood":1,"vine":1},"5,1":{"vine":2},"3,3":{"vine":2},"6,3":{"vine":2},"2,4":{"vine":2},"11,1":{"stone":1},"3,4":{"stone":1},"6,4":{"stone":1},"11,2":{"herb":1},"12,4":{"herb":1},"2,5":{"herb":1},"5,5":{"herb":1},"11,5":{"herb":1},"4,6":{"herb":1},"4,3":{"cloth":1},"1,6":{"cloth":3,"vine":1},"9,7":{"stone":2,"herb":1}},"objective":"Cross tougher terrain and signal rescue before nightfall."},{"id":44,"name":"Misty Pass 5","time":276,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,1,1,3,1,1,3,5,1,4,13,1,1,0],[0,1,2,3,15,2,3,15,5,2,4,2,8,1,0],[0,1,2,15,2,3,15,2,5,3,4,2,13,1,0],[0,1,13,6,2,6,14,2,5,3,4,2,6,1,0],[0,1,14,2,6,2,2,6,5,2,4,6,2,1,0],[0,1,2,6,2,2,2,2,5,2,4,2,2,1,0],[0,1,2,2,2,2,2,2,5,2,4,2,2,1,0],[0,1,2,2,2,2,2,2,5,3,11,2,2,1,0],[0,1,1,1,1,1,1,1,5,1,4,1,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,3],[2,7]],"wreck":[1,8],"cave":[9,5],"heli":[12,2],"barrier":{"x":10,"y":8,"type":11},"loot":{"4,1":{"wood":2},"7,1":{"wood":2},"3,2":{"wood":2},"6,2":{"wood":2},"5,3":{"wood":2},"9,3":{"wood":1,"vine":1},"9,4":{"wood":1,"vine":1},"9,8":{"wood":1,"vine":1},"4,2":{"vine":2},"7,2":{"vine":2},"3,3":{"vine":2},"6,3":{"vine":2},"11,1":{"stone":1},"12,3":{"stone":1},"2,4":{"stone":1},"3,4":{"herb":1},"5,4":{"herb":1},"12,4":{"herb":1},"4,5":{"herb":1},"7,5":{"herb":1},"11,5":{"herb":1},"3,6":{"herb":1},"6,4":{"cloth":1},"2,5":{"herb":1,"vine":1},"1,8":{"cloth":3,"vine":1},"9,5":{"stone":2,"herb":1,"key":1}},"objective":"Cross tougher terrain and signal rescue before nightfall."},{"id":45,"name":"Ancient Gate 5","time":274,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,1,1,3,5,1,3,1,1,3,4,1,1,0],[0,1,2,3,2,5,3,13,2,13,6,4,13,1,0],[0,1,3,15,2,5,2,2,2,6,2,4,6,1,0],[0,1,2,2,2,5,14,2,6,2,2,12,2,1,0],[0,1,15,2,3,5,2,6,2,2,6,4,2,1,0],[0,1,2,3,15,5,6,2,2,6,2,4,2,1,0],[0,1,2,15,2,5,2,2,2,2,2,4,2,1,0],[0,1,2,2,2,5,2,2,2,2,2,8,2,1,0],[0,1,1,1,1,5,1,1,1,1,1,4,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,4],[2,8]],"wreck":[1,1],"cave":[6,3],"heli":[11,8],"barrier":{"x":11,"y":4,"type":12},"loot":{"4,1":{"wood":2},"3,2":{"wood":2},"2,3":{"wood":2},"4,5":{"wood":2},"3,6":{"wood":2},"7,1":{"wood":1,"vine":1},"10,1":{"wood":1,"vine":1},"6,2":{"wood":1,"vine":1},"3,3":{"vine":2},"2,5":{"vine":2},"4,6":{"vine":2},"3,7":{"vine":2},"7,2":{"stone":1},"9,2":{"stone":1},"12,2":{"stone":1},"10,2":{"herb":1},"9,3":{"herb":1},"12,3":{"herb":1},"8,4":{"herb":1},"7,5":{"herb":1},"10,5":{"herb":1},"6,6":{"herb":1},"9,6":{"herb":1},"6,4":{"cloth":1},"1,1":{"cloth":3,"vine":1},"6,3":{"stone":2,"herb":1}},"objective":"Cross tougher terrain and signal rescue before nightfall."},{"id":46,"name":"Cliff Trail 5","time":272,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,1,3,15,1,5,3,1,3,3,4,1,1,0],[0,1,2,3,2,3,5,2,2,13,2,4,8,1,0],[0,1,3,2,3,15,5,2,13,6,2,4,13,1,0],[0,1,6,2,15,6,5,6,14,2,6,4,2,1,0],[0,1,2,6,15,2,5,2,2,2,2,4,2,1,0],[0,1,2,2,2,2,5,2,2,2,2,4,2,1,0],[0,1,2,2,2,2,5,2,2,2,2,7,2,1,0],[0,1,2,2,2,2,5,2,2,2,2,4,2,1,0],[0,1,1,1,1,1,5,1,1,1,1,4,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,2],[2,6]],"wreck":[1,3],"cave":[8,8],"heli":[12,2],"barrier":{"x":11,"y":7,"type":7},"loot":{"3,1":{"wood":2},"3,2":{"wood":2},"5,2":{"wood":2},"2,3":{"wood":2},"4,3":{"wood":2},"7,1":{"wood":1,"vine":1},"9,1":{"wood":1,"vine":1},"10,1":{"wood":1,"vine":1},"4,1":{"vine":2},"5,3":{"vine":2},"4,4":{"vine":2},"4,5":{"vine":2},"9,2":{"stone":1},"8,3":{"stone":1},"12,3":{"stone":1},"9,3":{"herb":1},"2,4":{"herb":1},"5,4":{"herb":1},"7,4":{"herb":1},"10,4":{"herb":1},"3,5":{"herb":1},"8,4":{"cloth":1},"1,3":{"cloth":3,"vine":1},"8,8":{"stone":2,"herb":1}},"objective":"Cross tougher terrain and signal rescue before nightfall."},{"id":47,"name":"Swamp Edge 5","time":270,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,1,3,1,1,3,5,1,3,13,4,13,1,0],[0,1,3,15,2,3,15,5,3,3,2,4,13,1,0],[0,1,2,2,3,15,2,5,6,2,2,11,2,1,0],[0,1,2,2,15,14,2,5,6,2,6,4,2,1,0],[0,1,2,6,2,2,6,5,2,6,2,4,6,1,0],[0,1,2,2,2,2,2,5,2,2,2,4,2,1,0],[0,1,2,2,2,2,2,5,2,2,2,4,2,1,0],[0,1,2,2,2,2,2,5,2,2,2,4,8,1,0],[0,1,1,1,1,1,1,5,1,1,1,4,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,3],[2,7]],"wreck":[1,5],"cave":[10,6],"heli":[12,8],"barrier":{"x":11,"y":3,"type":11},"loot":{"3,1":{"wood":2},"6,1":{"wood":2},"2,2":{"wood":2},"5,2":{"wood":2},"4,3":{"wood":2},"9,1":{"wood":1,"vine":1},"8,2":{"wood":1,"vine":1},"9,2":{"wood":1,"vine":1},"3,2":{"vine":2},"6,2":{"vine":2},"5,3":{"vine":2},"4,4":{"vine":2},"10,1":{"stone":1},"12,1":{"stone":1},"12,2":{"stone":1},"8,3":{"herb":1},"8,4":{"herb":1},"10,4":{"herb":1},"3,5":{"herb":1},"6,5":{"herb":1},"9,5":{"herb":1},"12,5":{"herb":1},"5,4":{"cloth":1},"1,5":{"cloth":3,"vine":1},"10,6":{"stone":2,"herb":1,"key":1}},"objective":"Cross tougher terrain and signal rescue before nightfall."},{"id":48,"name":"Crate Cove 5","time":268,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,3,15,1,3,15,1,5,3,1,4,13,1,0],[0,1,3,2,3,15,2,3,5,6,2,4,8,1,0],[0,1,14,2,15,13,2,13,5,2,2,4,2,1,0],[0,1,2,2,6,2,2,6,5,2,3,4,2,1,0],[0,1,2,6,2,2,6,14,5,3,2,4,6,1,0],[0,1,6,2,2,6,2,2,5,2,2,12,2,1,0],[0,1,2,2,2,2,2,2,5,2,2,4,2,1,0],[0,1,2,2,2,2,2,2,5,2,2,4,2,1,0],[0,1,1,1,1,1,1,1,5,1,1,4,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,4],[2,8]],"wreck":[1,7],"cave":[9,4],"heli":[12,2],"barrier":{"x":11,"y":6,"type":12},"loot":{"2,1":{"wood":2},"5,1":{"wood":2},"2,2":{"wood":2},"4,2":{"wood":2},"7,2":{"wood":2},"9,1":{"wood":1,"vine":1},"10,4":{"wood":1,"vine":1},"9,5":{"wood":1,"vine":1},"3,1":{"vine":2},"6,1":{"vine":2},"5,2":{"vine":2},"4,3":{"vine":2},"12,1":{"stone":1},"5,3":{"stone":1},"7,3":{"stone":1},"9,2":{"herb":1},"4,4":{"herb":1},"7,4":{"herb":1},"3,5":{"herb":1},"6,5":{"herb":1},"12,5":{"herb":1},"2,6":{"herb":1},"5,6":{"herb":1},"2,3":{"cloth":1},"7,5":{"herb":1,"vine":1},"1,7":{"cloth":3,"vine":1},"9,4":{"stone":2,"herb":1}},"objective":"Cross tougher terrain and signal rescue before nightfall."},{"id":49,"name":"River Run 5","time":266,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,3,1,1,5,1,1,3,4,1,1,13,1,0],[0,1,2,2,3,5,2,2,3,7,2,13,2,1,0],[0,1,2,2,3,5,2,3,6,4,13,6,2,1,0],[0,1,2,3,15,5,6,14,2,4,6,2,6,1,0],[0,1,3,15,2,5,2,2,6,4,2,2,2,1,0],[0,1,2,2,2,5,2,2,2,4,2,2,2,1,0],[0,1,15,2,15,5,2,2,2,4,2,2,2,1,0],[0,1,2,2,2,5,2,2,2,4,2,2,8,1,0],[0,1,1,1,1,5,1,1,1,4,1,1,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,2],[2,6]],"wreck":[1,9],"cave":[7,2],"heli":[12,8],"barrier":{"x":9,"y":2,"type":7},"loot":{"2,1":{"wood":2},"4,2":{"wood":2},"4,3":{"wood":2},"3,4":{"wood":2},"2,5":{"wood":2},"8,1":{"wood":1,"vine":1},"8,2":{"wood":1,"vine":1},"7,3":{"wood":1,"vine":1},"4,4":{"vine":2},"3,5":{"vine":2},"2,7":{"vine":2},"4,7":{"vine":2},"12,1":{"stone":1},"11,2":{"stone":1},"10,3":{"stone":1},"8,3":{"herb":1},"11,3":{"herb":1},"6,4":{"herb":1},"10,4":{"herb":1},"12,4":{"herb":1},"8,5":{"herb":1},"7,4":{"cloth":1},"1,9":{"cloth":3,"vine":1},"7,2":{"stone":2,"herb":1}},"objective":"Cross tougher terrain and signal rescue before nightfall."},{"id":50,"name":"Helipad Rush 5","time":264,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,3,1,1,3,5,1,3,4,1,13,6,1,0],[0,1,2,2,3,15,5,3,13,4,13,8,2,1,0],[0,1,2,3,15,2,5,3,2,4,6,2,2,1,0],[0,1,3,15,2,2,5,14,2,4,2,2,6,1,0],[0,1,15,2,2,6,5,2,6,11,2,6,2,1,0],[0,1,2,2,6,2,5,2,2,4,2,2,2,1,0],[0,1,2,2,2,2,5,2,2,4,2,2,2,1,0],[0,1,2,2,2,2,5,2,2,4,2,2,2,1,0],[0,1,1,1,1,1,5,1,1,4,1,1,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,3],[2,7]],"wreck":[1,2],"cave":[8,7],"heli":[11,2],"barrier":{"x":9,"y":5,"type":11},"loot":{"2,1":{"wood":2},"5,1":{"wood":2},"4,2":{"wood":2},"3,3":{"wood":2},"2,4":{"wood":2},"8,1":{"wood":1,"vine":1},"7,2":{"wood":1,"vine":1},"7,3":{"wood":1,"vine":1},"5,2":{"vine":2},"4,3":{"vine":2},"3,4":{"vine":2},"2,5":{"vine":2},"11,1":{"stone":1},"8,2":{"stone":1},"10,2":{"stone":1},"12,1":{"herb":1},"10,3":{"herb":1},"12,4":{"herb":1},"5,5":{"herb":1},"8,5":{"herb":1},"11,5":{"herb":1},"4,6":{"herb":1},"7,4":{"cloth":1},"1,2":{"cloth":3,"vine":1},"8,7":{"stone":2,"herb":1,"key":1}},"objective":"Cross tougher terrain and signal rescue before nightfall."},{"id":51,"name":"Driftwood Shore 6","time":270,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,1,1,3,15,1,5,3,4,1,13,1,1,0],[0,1,2,2,3,2,2,5,3,4,13,6,2,1,0],[0,1,2,3,14,2,3,5,2,4,13,2,2,1,0],[0,1,2,15,2,3,15,5,2,4,2,2,6,1,0],[0,1,15,2,2,6,2,5,2,4,2,6,2,1,0],[0,1,2,2,6,2,2,5,3,4,6,2,2,1,0],[0,1,2,6,2,2,6,5,2,4,2,2,6,1,0],[0,1,2,2,2,2,2,5,2,12,2,2,8,1,0],[0,1,1,1,1,1,1,5,1,4,1,1,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,4],[2,8]],"wreck":[1,4],"cave":[8,5],"heli":[12,8],"barrier":{"x":9,"y":8,"type":12},"loot":{"4,1":{"wood":2},"4,2":{"wood":2},"3,3":{"wood":2},"6,3":{"wood":2},"5,4":{"wood":2},"8,1":{"wood":1,"vine":1},"8,6":{"wood":1,"vine":1},"8,2":{"wood":1,"vine":1},"5,1":{"vine":2},"3,4":{"vine":2},"6,4":{"vine":2},"2,5":{"vine":2},"11,1":{"stone":1},"10,2":{"stone":1},"10,3":{"stone":1},"11,2":{"herb":1},"12,4":{"herb":1},"5,5":{"herb":1},"11,5":{"herb":1},"4,6":{"herb":1},"10,6":{"herb":1},"3,7":{"herb":1},"6,7":{"herb":1},"12,7":{"herb":1},"4,3":{"cloth":1},"1,4":{"cloth":3,"vine":1},"8,5":{"stone":2,"herb":1}},"objective":"Cross tougher terrain and signal rescue before nightfall."},{"id":52,"name":"Vine Thicket 6","time":268,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,1,1,3,1,1,3,5,4,13,6,1,1,0],[0,1,2,3,15,2,3,15,5,4,13,2,8,1,0],[0,1,3,15,2,15,13,2,2,4,2,2,6,1,0],[0,1,6,14,2,6,14,2,5,7,2,6,2,1,0],[0,1,2,2,6,2,2,6,5,4,2,2,2,1,0],[0,1,2,2,2,2,2,2,5,4,2,2,2,1,0],[0,1,2,2,2,2,2,2,5,4,2,2,2,1,0],[0,1,2,2,2,2,2,2,5,4,2,2,2,1,0],[0,1,1,1,1,1,1,1,5,4,1,1,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,2],[2,6]],"wreck":[1,6],"cave":[8,3],"heli":[12,2],"barrier":{"x":9,"y":4,"type":7},"loot":{"4,1":{"wood":2},"7,1":{"wood":2},"3,2":{"wood":2},"6,2":{"wood":2},"2,3":{"wood":2},"4,2":{"vine":2},"7,2":{"vine":2},"3,3":{"vine":2},"5,3":{"vine":2},"10,1":{"stone":1},"10,2":{"stone":1},"6,3":{"stone":1},"11,1":{"herb":1},"12,3":{"herb":1},"2,4":{"herb":1},"5,4":{"herb":1},"11,4":{"herb":1},"4,5":{"herb":1},"7,5":{"herb":1},"3,4":{"cloth":1},"6,4":{"herb":1,"vine":1},"1,6":{"cloth":3,"vine":1},"8,3":{"stone":2,"herb":1}},"objective":"Cross tougher terrain and signal rescue before nightfall."},{"id":53,"name":"Stone Crossing 6","time":266,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,1,1,3,5,1,3,1,1,4,1,1,1,0],[0,1,2,3,2,5,3,2,2,3,4,2,2,1,0],[0,1,2,15,2,5,13,2,2,13,4,2,13,1,0],[0,1,3,2,3,5,2,2,6,14,4,6,2,1,0],[0,1,2,2,3,5,2,6,2,2,4,6,2,1,0],[0,1,2,6,15,5,6,2,2,6,4,2,6,1,0],[0,1,2,15,2,5,2,2,2,2,11,2,2,1,0],[0,1,15,2,2,5,2,2,2,2,4,2,8,1,0],[0,1,1,1,1,5,1,1,1,1,4,1,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,3],[2,7]],"wreck":[1,8],"cave":[8,8],"heli":[12,8],"barrier":{"x":10,"y":7,"type":11},"loot":{"4,1":{"wood":2},"3,2":{"wood":2},"2,4":{"wood":2},"4,4":{"wood":2},"4,5":{"wood":2},"7,1":{"wood":1,"vine":1},"6,2":{"wood":1,"vine":1},"9,2":{"wood":1,"vine":1},"3,3":{"vine":2},"4,6":{"vine":2},"3,7":{"vine":2},"2,8":{"vine":2},"6,3":{"stone":1},"9,3":{"stone":1},"12,3":{"stone":1},"8,4":{"herb":1},"11,4":{"herb":1},"7,5":{"herb":1},"11,5":{"herb":1},"3,6":{"herb":1},"6,6":{"herb":1},"9,6":{"herb":1},"12,6":{"herb":1},"9,4":{"cloth":1},"1,8":{"cloth":3,"vine":1},"8,8":{"stone":2,"herb":1,"key":1}},"objective":"Cross tougher terrain and signal rescue before nightfall."},{"id":54,"name":"Misty Pass 6","time":264,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,1,3,1,1,5,3,1,3,4,1,1,1,0],[0,1,3,15,2,3,5,2,2,3,4,2,8,1,0],[0,1,3,2,3,15,5,2,13,13,12,13,6,1,0],[0,1,2,2,15,6,5,6,6,2,4,6,2,1,0],[0,1,2,15,14,2,5,6,2,6,4,2,6,1,0],[0,1,6,2,2,2,5,2,2,2,4,2,2,1,0],[0,1,2,2,2,2,5,2,2,2,4,2,2,1,0],[0,1,2,2,2,2,5,2,2,2,4,2,2,1,0],[0,1,1,1,1,1,5,1,1,1,4,1,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,4],[2,8]],"wreck":[1,1],"cave":[7,6],"heli":[12,2],"barrier":{"x":10,"y":3,"type":12},"loot":{"3,1":{"wood":2},"2,2":{"wood":2},"5,2":{"wood":2},"2,3":{"wood":2},"4,3":{"wood":2},"7,1":{"wood":1,"vine":1},"9,1":{"wood":1,"vine":1},"9,2":{"wood":1,"vine":1},"3,2":{"vine":2},"5,3":{"vine":2},"4,4":{"vine":2},"3,5":{"vine":2},"8,3":{"stone":1},"9,3":{"stone":1},"11,3":{"stone":1},"12,3":{"herb":1},"5,4":{"herb":1},"7,4":{"herb":1},"8,4":{"herb":1},"11,4":{"herb":1},"7,5":{"herb":1},"9,5":{"herb":1},"12,5":{"herb":1},"2,6":{"herb":1},"4,5":{"cloth":1},"1,1":{"cloth":3,"vine":1},"7,6":{"stone":2,"herb":1}},"objective":"Cross tougher terrain and signal rescue before nightfall."},{"id":55,"name":"Ancient Gate 6","time":262,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,1,3,1,1,3,5,1,3,4,1,13,1,0],[0,1,2,2,2,3,15,5,3,13,4,13,6,1,0],[0,1,15,2,3,15,2,5,3,2,4,6,2,1,0],[0,1,2,3,15,14,2,5,2,2,4,6,2,1,0],[0,1,2,6,2,2,6,5,2,6,4,2,6,1,0],[0,1,2,2,2,2,2,5,2,2,7,2,2,1,0],[0,1,2,2,2,2,2,5,2,2,4,2,2,1,0],[0,1,2,2,2,2,2,5,2,2,4,8,2,1,0],[0,1,1,1,1,1,1,5,1,1,4,1,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,2],[2,6]],"wreck":[1,3],"cave":[9,4],"heli":[11,8],"barrier":{"x":10,"y":6,"type":7},"loot":{"3,1":{"wood":2},"6,1":{"wood":2},"5,2":{"wood":2},"4,3":{"wood":2},"3,4":{"wood":2},"9,1":{"wood":1,"vine":1},"8,2":{"wood":1,"vine":1},"8,3":{"wood":1,"vine":1},"6,2":{"vine":2},"2,3":{"vine":2},"5,3":{"vine":2},"4,4":{"vine":2},"12,1":{"stone":1},"9,2":{"stone":1},"11,2":{"stone":1},"12,2":{"herb":1},"11,3":{"herb":1},"11,4":{"herb":1},"3,5":{"herb":1},"6,5":{"herb":1},"9,5":{"herb":1},"12,5":{"herb":1},"5,4":{"cloth":1},"1,3":{"cloth":3,"vine":1},"9,4":{"stone":2,"herb":1}},"objective":"Cross tougher terrain and signal rescue before nightfall."},{"id":56,"name":"Cliff Trail 6","time":260,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,3,15,1,3,15,1,5,3,4,1,13,1,0],[0,1,3,2,3,15,2,3,5,2,11,13,8,1,0],[0,1,2,2,15,6,2,13,5,2,4,6,2,1,0],[0,1,2,6,14,2,6,14,5,6,4,2,6,1,0],[0,1,6,2,2,6,2,2,5,3,4,2,2,1,0],[0,1,2,2,2,2,2,2,5,3,4,2,2,1,0],[0,1,2,2,2,2,2,2,5,2,4,2,2,1,0],[0,1,2,2,2,2,2,2,5,2,4,2,2,1,0],[0,1,1,1,1,1,1,1,5,1,4,1,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,3],[2,7]],"wreck":[1,5],"cave":[9,2],"heli":[12,2],"barrier":{"x":10,"y":2,"type":11},"loot":{"2,1":{"wood":2},"5,1":{"wood":2},"2,2":{"wood":2},"4,2":{"wood":2},"7,2":{"wood":2},"9,1":{"wood":1,"vine":1},"9,6":{"wood":1,"vine":1},"9,5":{"wood":1,"vine":1},"3,1":{"vine":2},"6,1":{"vine":2},"5,2":{"vine":2},"4,3":{"vine":2},"12,1":{"stone":1},"11,2":{"stone":1},"7,3":{"stone":1},"5,3":{"herb":1},"11,3":{"herb":1},"3,4":{"herb":1},"6,4":{"herb":1},"9,4":{"herb":1},"12,4":{"herb":1},"2,5":{"herb":1},"5,5":{"herb":1},"4,4":{"cloth":1},"7,4":{"herb":1,"vine":1},"1,5":{"cloth":3,"vine":1},"9,2":{"stone":2,"herb":1,"key":1}},"objective":"Cross tougher terrain and signal rescue before nightfall."},{"id":57,"name":"Swamp Edge 6","time":258,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,3,1,1,5,1,1,3,13,1,4,13,1,0],[0,1,15,2,3,5,2,13,3,2,2,4,2,1,0],[0,1,2,2,3,5,2,3,2,2,6,4,2,1,0],[0,1,2,3,14,5,6,2,2,6,2,4,6,1,0],[0,1,3,15,2,5,2,2,6,2,2,12,6,1,0],[0,1,15,2,6,5,2,6,2,2,6,4,2,1,0],[0,1,2,2,15,5,2,2,2,2,2,4,2,1,0],[0,1,2,2,2,5,2,2,2,2,2,4,8,1,0],[0,1,1,1,1,5,1,1,1,1,1,4,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,4],[2,8]],"wreck":[1,7],"cave":[6,7],"heli":[12,8],"barrier":{"x":11,"y":5,"type":12},"loot":{"2,1":{"wood":2},"4,2":{"wood":2},"4,3":{"wood":2},"3,4":{"wood":2},"2,5":{"wood":2},"8,1":{"wood":1,"vine":1},"8,2":{"wood":1,"vine":1},"7,3":{"wood":1,"vine":1},"2,2":{"vine":2},"3,5":{"vine":2},"2,6":{"vine":2},"4,7":{"vine":2},"9,1":{"stone":1},"12,1":{"stone":1},"7,2":{"stone":1},"10,3":{"herb":1},"6,4":{"herb":1},"9,4":{"herb":1},"12,4":{"herb":1},"8,5":{"herb":1},"12,5":{"herb":1},"4,6":{"herb":1},"7,6":{"herb":1},"10,6":{"herb":1},"4,4":{"cloth":1},"1,7":{"cloth":3,"vine":1},"6,7":{"stone":2,"herb":1}},"objective":"Cross tougher terrain and signal rescue before nightfall."},{"id":58,"name":"Crate Cove 6","time":256,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,3,1,3,15,5,1,3,1,1,4,1,1,0],[0,1,2,2,3,2,5,3,13,2,3,4,8,1,0],[0,1,2,3,15,2,5,13,2,2,13,4,2,1,0],[0,1,3,15,2,2,5,6,2,6,14,4,6,1,0],[0,1,15,2,2,6,5,2,2,2,2,4,6,1,0],[0,1,2,2,6,2,5,6,2,2,2,4,2,1,0],[0,1,2,2,2,2,5,2,2,2,2,4,2,1,0],[0,1,2,2,2,2,5,2,2,2,2,7,2,1,0],[0,1,1,1,1,1,5,1,1,1,1,4,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,2],[2,6]],"wreck":[1,9],"cave":[8,5],"heli":[12,2],"barrier":{"x":11,"y":8,"type":7},"loot":{"2,1":{"wood":2},"4,1":{"wood":2},"4,2":{"wood":2},"3,3":{"wood":2},"2,4":{"wood":2},"8,1":{"wood":1,"vine":1},"7,2":{"wood":1,"vine":1},"10,2":{"wood":1,"vine":1},"5,1":{"vine":2},"4,3":{"vine":2},"3,4":{"vine":2},"2,5":{"vine":2},"8,2":{"stone":1},"7,3":{"stone":1},"10,3":{"stone":1},"7,4":{"herb":1},"9,4":{"herb":1},"12,4":{"herb":1},"5,5":{"herb":1},"12,5":{"herb":1},"4,6":{"herb":1},"7,6":{"herb":1},"10,4":{"cloth":1},"1,9":{"cloth":3,"vine":1},"8,5":{"stone":2,"herb":1}},"objective":"Cross tougher terrain and signal rescue before nightfall."},{"id":59,"name":"River Run 6","time":254,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,1,1,3,15,1,5,3,1,3,4,1,1,0],[0,1,2,3,3,2,3,5,2,2,3,4,2,1,0],[0,1,2,3,2,2,15,5,2,2,2,4,2,1,0],[0,1,15,13,2,15,13,5,2,13,2,11,6,1,0],[0,1,6,2,2,6,14,5,6,2,2,4,2,1,0],[0,1,2,2,6,2,2,5,2,2,6,4,2,1,0],[0,1,2,6,2,2,6,5,2,2,2,4,2,1,0],[0,1,2,2,2,2,2,5,2,2,2,4,8,1,0],[0,1,1,1,1,1,1,5,1,1,1,4,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,3],[2,7]],"wreck":[1,2],"cave":[10,3],"heli":[12,8],"barrier":{"x":11,"y":4,"type":11},"loot":{"4,1":{"wood":2},"3,2":{"wood":2},"4,2":{"wood":2},"6,2":{"wood":2},"3,3":{"wood":2},"8,1":{"wood":1,"vine":1},"10,1":{"wood":1,"vine":1},"10,2":{"wood":1,"vine":1},"5,1":{"vine":2},"6,3":{"vine":2},"2,4":{"vine":2},"5,4":{"vine":2},"3,4":{"stone":1},"6,4":{"stone":1},"9,4":{"stone":1},"12,4":{"herb":1},"2,5":{"herb":1},"5,5":{"herb":1},"8,5":{"herb":1},"4,6":{"herb":1},"10,6":{"herb":1},"3,7":{"herb":1},"6,7":{"herb":1},"6,5":{"cloth":1},"1,2":{"cloth":3,"vine":1},"10,3":{"stone":2,"herb":1,"key":1}},"objective":"Cross tougher terrain and signal rescue before nightfall."},{"id":60,"name":"Helipad Rush 6","time":252,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,1,1,3,1,1,3,5,1,3,4,1,1,0],[0,1,2,3,15,2,3,15,5,3,3,8,2,1,0],[0,1,3,15,2,15,13,2,5,13,2,4,13,1,0],[0,1,2,2,2,6,14,2,5,6,2,4,6,1,0],[0,1,14,2,6,2,2,6,5,2,6,4,2,1,0],[0,1,2,6,2,2,6,2,5,6,2,4,2,1,0],[0,1,2,2,2,2,2,2,5,2,2,12,2,1,0],[0,1,2,2,2,2,2,2,5,2,2,4,2,1,0],[0,1,1,1,1,1,1,1,5,1,1,4,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,4],[2,8]],"wreck":[1,4],"cave":[9,8],"heli":[11,2],"barrier":{"x":11,"y":7,"type":12},"loot":{"4,1":{"wood":2},"7,1":{"wood":2},"3,2":{"wood":2},"6,2":{"wood":2},"2,3":{"wood":2},"10,1":{"wood":1,"vine":1},"9,2":{"wood":1,"vine":1},"10,2":{"wood":1,"vine":1},"4,2":{"vine":2},"7,2":{"vine":2},"3,3":{"vine":2},"5,3":{"vine":2},"6,3":{"stone":1},"9,3":{"stone":1},"12,3":{"stone":1},"5,4":{"herb":1},"9,4":{"herb":1},"12,4":{"herb":1},"4,5":{"herb":1},"7,5":{"herb":1},"10,5":{"herb":1},"3,6":{"herb":1},"6,6":{"herb":1},"9,6":{"herb":1},"6,4":{"cloth":1},"2,5":{"herb":1,"vine":1},"1,4":{"cloth":3,"vine":1},"9,8":{"stone":2,"herb":1}},"objective":"Cross tougher terrain and signal rescue before nightfall."},{"id":61,"name":"Driftwood Shore 7","time":258,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,1,3,15,5,1,3,1,4,13,1,1,1,0],[0,1,2,3,3,5,3,2,2,4,6,2,13,1,0],[0,1,3,14,3,5,6,2,13,7,2,13,6,1,0],[0,1,15,2,3,5,2,2,6,4,2,6,2,1,0],[0,1,3,6,15,5,6,2,2,4,6,2,2,1,0],[0,1,2,2,2,5,2,2,2,4,2,2,2,1,0],[0,1,3,2,2,5,2,2,2,4,2,2,2,1,0],[0,1,3,2,2,5,2,2,2,4,2,2,8,1,0],[0,1,1,1,1,5,1,1,1,4,1,1,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,2],[2,6]],"wreck":[1,6],"cave":[7,6],"heli":[12,8],"barrier":{"x":9,"y":3,"type":7},"loot":{"3,1":{"wood":2},"3,2":{"wood":2},"2,3":{"wood":2},"4,4":{"wood":2},"7,1":{"wood":1,"vine":1},"6,2":{"wood":1,"vine":1},"4,2":{"wood":2},"4,3":{"wood":2},"2,5":{"wood":2},"2,7":{"wood":2},"2,8":{"wood":2},"4,1":{"vine":2},"2,4":{"vine":2},"4,5":{"vine":2},"10,1":{"stone":1},"12,2":{"stone":1},"8,3":{"stone":1},"11,3":{"stone":1},"10,2":{"herb":1},"6,3":{"herb":1},"12,3":{"herb":1},"8,4":{"herb":1},"11,4":{"herb":1},"3,5":{"herb":1},"6,5":{"herb":1},"10,5":{"herb":1},"3,3":{"cloth":1},"1,6":{"cloth":3,"vine":1},"7,6":{"stone":2,"herb":1}},"objective":"Cross tougher terrain and signal rescue before nightfall."},{"id":62,"name":"Vine Thicket 7","time":256,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,1,3,1,1,5,1,1,4,13,1,13,1,0],[0,1,3,15,3,3,5,2,13,4,2,13,8,1,0],[0,1,2,3,3,15,5,2,3,4,2,2,6,1,0],[0,1,14,2,15,6,5,6,2,4,6,2,2,1,0],[0,1,3,6,2,2,5,3,2,4,6,2,6,1,0],[0,1,6,2,2,6,5,2,2,11,2,2,2,1,0],[0,1,2,2,2,2,5,2,2,4,2,2,2,1,0],[0,1,3,2,2,2,5,2,2,4,2,2,2,1,0],[0,1,1,1,1,1,5,1,1,4,1,1,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,3],[2,7]],"wreck":[1,8],"cave":[8,4],"heli":[12,2],"barrier":{"x":9,"y":6,"type":11},"loot":{"3,1":{"wood":2},"2,2":{"wood":2},"5,2":{"wood":2},"4,3":{"wood":2},"8,3":{"wood":1,"vine":1},"7,5":{"wood":1,"vine":1},"4,2":{"wood":2},"3,3":{"wood":2},"2,5":{"wood":2},"2,8":{"wood":2},"3,2":{"vine":2},"5,3":{"vine":2},"4,4":{"vine":2},"10,1":{"stone":1},"12,1":{"stone":1},"8,2":{"stone":1},"11,2":{"stone":1},"12,3":{"herb":1},"5,4":{"herb":1},"7,4":{"herb":1},"10,4":{"herb":1},"3,5":{"herb":1},"10,5":{"herb":1},"12,5":{"herb":1},"2,6":{"herb":1},"5,6":{"herb":1},"2,4":{"cloth":1},"1,8":{"cloth":3,"vine":1},"8,4":{"stone":2,"herb":1,"key":1}},"objective":"Cross tougher terrain and signal rescue before nightfall."},{"id":63,"name":"Stone Crossing 7","time":254,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,1,3,1,1,3,5,1,4,1,1,13,1,0],[0,1,3,3,3,3,15,5,2,12,2,13,13,1,0],[0,1,15,2,15,6,2,5,3,4,13,6,2,1,0],[0,1,2,2,6,2,2,5,14,4,6,2,2,1,0],[0,1,3,6,2,2,6,5,2,4,2,2,6,1,0],[0,1,6,2,6,6,2,5,2,4,2,2,2,1,0],[0,1,3,2,2,2,2,5,2,4,2,2,2,1,0],[0,1,2,2,2,2,2,5,3,4,2,2,8,1,0],[0,1,1,1,1,1,1,5,1,4,1,1,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,4],[2,8]],"wreck":[1,1],"cave":[8,2],"heli":[12,8],"barrier":{"x":9,"y":2,"type":12},"loot":{"3,1":{"wood":2},"6,1":{"wood":2},"2,2":{"wood":2},"5,2":{"wood":2},"8,3":{"wood":1,"vine":1},"8,8":{"wood":1,"vine":1},"3,2":{"wood":2},"4,2":{"wood":2},"2,5":{"wood":2},"2,7":{"wood":2},"6,2":{"vine":2},"2,3":{"vine":2},"4,3":{"vine":2},"12,1":{"stone":1},"11,2":{"stone":1},"12,2":{"stone":1},"10,3":{"stone":1},"5,3":{"herb":1},"11,3":{"herb":1},"4,4":{"herb":1},"10,4":{"herb":1},"3,5":{"herb":1},"6,5":{"herb":1},"12,5":{"herb":1},"2,6":{"herb":1},"4,6":{"herb":1},"5,6":{"herb":1},"8,4":{"cloth":1},"1,1":{"cloth":3,"vine":1},"8,2":{"stone":2,"herb":1}},"objective":"Cross tougher terrain and signal rescue before nightfall."},{"id":64,"name":"Misty Pass 7","time":252,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,3,1,1,3,15,1,5,4,1,1,13,1,0],[0,1,2,3,3,15,3,3,5,4,2,13,8,1,0],[0,1,3,2,15,6,2,13,5,4,13,6,2,1,0],[0,1,3,6,14,2,6,14,5,4,6,2,6,1,0],[0,1,6,2,2,6,2,2,5,7,2,2,2,1,0],[0,1,2,2,2,2,2,2,5,4,2,2,2,1,0],[0,1,3,2,2,2,2,2,2,4,2,2,2,1,0],[0,1,3,2,2,2,2,2,5,4,2,2,2,1,0],[0,1,1,1,1,1,1,1,5,4,1,1,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,2],[2,6]],"wreck":[1,3],"cave":[8,7],"heli":[12,2],"barrier":{"x":9,"y":5,"type":7},"loot":{"2,1":{"wood":2},"5,1":{"wood":2},"4,2":{"wood":2},"7,2":{"wood":2},"3,2":{"wood":2},"6,2":{"wood":2},"2,3":{"wood":2},"2,4":{"wood":2},"2,7":{"wood":2},"2,8":{"wood":2},"6,1":{"vine":2},"5,2":{"vine":2},"4,3":{"vine":2},"12,1":{"stone":1},"11,2":{"stone":1},"7,3":{"stone":1},"10,3":{"stone":1},"5,3":{"herb":1},"11,3":{"herb":1},"3,4":{"herb":1},"6,4":{"herb":1},"10,4":{"herb":1},"12,4":{"herb":1},"2,5":{"herb":1},"5,5":{"herb":1},"4,4":{"cloth":1},"7,4":{"herb":1,"vine":1},"1,3":{"cloth":3,"vine":1},"8,7":{"stone":2,"herb":1}},"objective":"Cross tougher terrain and signal rescue before nightfall."},{"id":65,"name":"Ancient Gate 7","time":250,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,3,1,1,5,1,1,3,1,4,13,6,1,0],[0,1,3,3,3,5,2,3,13,2,4,13,2,1,0],[0,1,2,3,15,5,13,6,2,2,4,2,2,1,0],[0,1,3,3,14,5,6,2,2,6,4,2,6,1,0],[0,1,6,15,2,5,2,2,2,2,4,6,2,1,0],[0,1,15,2,6,5,2,6,2,2,4,2,2,1,0],[0,1,2,2,2,5,2,2,2,2,4,2,2,1,0],[0,1,3,2,2,5,2,2,2,2,11,8,2,1,0],[0,1,1,1,1,5,1,1,1,1,4,1,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,3],[2,7]],"wreck":[1,5],"cave":[8,5],"heli":[11,8],"barrier":{"x":10,"y":8,"type":11},"loot":{"2,1":{"wood":2},"4,2":{"wood":2},"3,3":{"wood":2},"3,4":{"wood":2},"8,1":{"wood":1,"vine":1},"7,2":{"wood":1,"vine":1},"2,2":{"wood":2},"3,2":{"wood":2},"2,4":{"wood":2},"2,8":{"wood":2},"4,3":{"vine":2},"3,5":{"vine":2},"2,6":{"vine":2},"11,1":{"stone":1},"8,2":{"stone":1},"11,2":{"stone":1},"6,3":{"stone":1},"12,1":{"herb":1},"7,3":{"herb":1},"6,4":{"herb":1},"9,4":{"herb":1},"12,4":{"herb":1},"2,5":{"herb":1},"11,5":{"herb":1},"4,6":{"herb":1},"7,6":{"herb":1},"4,4":{"cloth":1},"1,5":{"cloth":3,"vine":1},"8,5":{"stone":2,"herb":1,"key":1}},"objective":"Cross tougher terrain and signal rescue before nightfall."},{"id":66,"name":"Cliff Trail 7","time":248,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,3,1,3,15,5,1,3,1,4,13,1,1,0],[0,1,3,3,3,2,5,3,2,2,4,6,8,1,0],[0,1,3,3,14,2,5,2,2,2,4,2,2,1,0],[0,1,2,15,2,2,5,2,2,13,12,2,13,1,0],[0,1,15,2,2,13,5,2,2,6,4,2,6,1,0],[0,1,3,2,6,2,5,6,2,2,4,6,2,1,0],[0,1,3,6,2,2,5,2,2,6,4,2,6,1,0],[0,1,2,2,2,6,5,2,2,2,4,2,2,1,0],[0,1,1,1,1,1,5,1,1,1,4,1,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,4],[2,8]],"wreck":[1,7],"cave":[7,3],"heli":[12,2],"barrier":{"x":10,"y":4,"type":12},"loot":{"2,1":{"wood":2},"4,1":{"wood":2},"4,2":{"wood":2},"3,3":{"wood":2},"8,1":{"wood":1,"vine":1},"7,2":{"wood":1,"vine":1},"2,2":{"wood":2},"3,2":{"wood":2},"2,3":{"wood":2},"2,6":{"wood":2},"2,7":{"wood":2},"5,1":{"vine":2},"3,4":{"vine":2},"2,5":{"vine":2},"11,1":{"stone":1},"9,4":{"stone":1},"12,4":{"stone":1},"5,5":{"stone":1},"11,2":{"herb":1},"9,5":{"herb":1},"12,5":{"herb":1},"4,6":{"herb":1},"7,6":{"herb":1},"11,6":{"herb":1},"3,7":{"herb":1},"9,7":{"herb":1},"12,7":{"herb":1},"5,8":{"herb":1},"4,3":{"cloth":1},"1,7":{"cloth":3,"vine":1},"7,3":{"stone":2,"herb":1}},"objective":"Cross tougher terrain and signal rescue before nightfall."},{"id":67,"name":"Swamp Edge 7","time":246,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,1,1,3,1,1,5,3,1,4,13,1,1,0],[0,1,2,3,15,3,3,5,2,2,4,2,2,1,0],[0,1,3,15,3,2,15,5,2,3,4,2,13,1,0],[0,1,13,6,2,13,6,5,6,6,4,6,2,1,0],[0,1,14,2,6,2,2,5,2,2,4,6,2,1,0],[0,1,2,6,2,2,2,5,2,2,4,2,2,1,0],[0,1,3,2,2,2,2,5,2,2,7,2,2,1,0],[0,1,3,2,2,2,2,5,2,2,4,2,8,1,0],[0,1,1,1,1,1,1,5,1,1,4,1,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,2],[2,6]],"wreck":[1,9],"cave":[9,8],"heli":[12,8],"barrier":{"x":10,"y":7,"type":7},"loot":{"4,1":{"wood":2},"3,2":{"wood":2},"6,2":{"wood":2},"2,3":{"wood":2},"8,1":{"wood":1,"vine":1},"9,3":{"wood":1,"vine":1},"5,2":{"wood":2},"4,3":{"wood":2},"2,7":{"wood":2},"2,8":{"wood":2},"4,2":{"vine":2},"3,3":{"vine":2},"6,3":{"vine":2},"11,1":{"stone":1},"12,3":{"stone":1},"2,4":{"stone":1},"5,4":{"stone":1},"3,4":{"herb":1},"6,4":{"herb":1},"8,4":{"herb":1},"9,4":{"herb":1},"11,4":{"herb":1},"4,5":{"herb":1},"11,5":{"herb":1},"3,6":{"herb":1},"2,5":{"cloth":1},"1,9":{"cloth":3,"vine":1},"9,8":{"stone":2,"herb":1}},"objective":"Cross tougher terrain and signal rescue before nightfall."},{"id":68,"name":"Crate Cove 7","time":244,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,1,1,3,1,1,3,5,1,4,1,1,1,0],[0,1,3,3,3,2,3,15,5,2,4,2,8,1,0],[0,1,2,15,2,15,13,2,5,3,11,2,13,1,0],[0,1,13,2,2,13,6,2,5,3,4,6,6,1,0],[0,1,14,2,6,14,2,6,5,2,4,2,2,1,0],[0,1,3,6,2,2,6,2,5,2,4,2,6,1,0],[0,1,2,2,2,6,2,2,5,2,4,2,2,1,0],[0,1,3,2,2,2,2,2,5,2,4,2,2,1,0],[0,1,1,1,1,1,1,1,5,1,4,1,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,3],[2,7]],"wreck":[1,2],"cave":[9,6],"heli":[12,2],"barrier":{"x":10,"y":3,"type":11},"loot":{"4,1":{"wood":2},"7,1":{"wood":2},"3,2":{"wood":2},"6,2":{"wood":2},"9,3":{"wood":1,"vine":1},"9,4":{"wood":1,"vine":1},"2,2":{"wood":2},"4,2":{"wood":2},"2,6":{"wood":2},"2,8":{"wood":2},"7,2":{"vine":2},"3,3":{"vine":2},"5,3":{"vine":2},"6,3":{"stone":1},"12,3":{"stone":1},"2,4":{"stone":1},"5,4":{"stone":1},"6,4":{"herb":1},"11,4":{"herb":1},"12,4":{"herb":1},"4,5":{"herb":1},"7,5":{"herb":1},"3,6":{"herb":1},"6,6":{"herb":1},"12,6":{"herb":1},"5,7":{"herb":1},"2,5":{"cloth":1},"5,5":{"herb":1,"vine":1},"1,2":{"cloth":3,"vine":1},"9,6":{"stone":2,"herb":1,"key":1}},"objective":"Cross tougher terrain and signal rescue before nightfall."},{"id":69,"name":"River Run 7","time":242,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,1,3,15,5,3,3,1,1,13,4,1,1,0],[0,1,3,3,3,5,13,2,2,13,2,4,13,1,0],[0,1,3,3,2,5,6,2,6,14,2,4,6,1,0],[0,1,2,2,6,5,2,6,2,2,6,4,2,1,0],[0,1,3,6,15,5,6,2,2,6,2,4,6,1,0],[0,1,3,15,2,5,2,2,2,2,2,12,2,1,0],[0,1,3,2,2,5,2,2,2,2,2,4,2,1,0],[0,1,2,2,2,5,2,2,2,2,2,4,8,1,0],[0,1,1,1,1,5,1,1,1,1,1,4,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,4],[2,8]],"wreck":[1,4],"cave":[6,4],"heli":[12,8],"barrier":{"x":11,"y":6,"type":12},"loot":{"3,1":{"wood":2},"2,2":{"wood":2},"3,2":{"wood":2},"2,3":{"wood":2},"6,1":{"wood":1,"vine":1},"7,1":{"wood":1,"vine":1},"4,2":{"wood":2},"3,3":{"wood":2},"2,5":{"wood":2},"2,6":{"wood":2},"2,7":{"wood":2},"4,1":{"vine":2},"4,5":{"vine":2},"3,6":{"vine":2},"10,1":{"stone":1},"6,2":{"stone":1},"9,2":{"stone":1},"12,2":{"stone":1},"6,3":{"herb":1},"8,3":{"herb":1},"12,3":{"herb":1},"4,4":{"herb":1},"7,4":{"herb":1},"10,4":{"herb":1},"3,5":{"herb":1},"6,5":{"herb":1},"9,5":{"herb":1},"12,5":{"herb":1},"9,3":{"cloth":1},"1,4":{"cloth":3,"vine":1},"6,4":{"stone":2,"herb":1}},"objective":"Cross tougher terrain and signal rescue before nightfall."},{"id":70,"name":"Helipad Rush 7","time":240,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,1,3,1,1,5,1,1,3,13,4,13,1,0],[0,1,2,15,3,3,5,2,2,3,2,7,8,1,0],[0,1,3,3,3,15,5,2,13,2,2,4,6,1,0],[0,1,3,2,15,14,5,6,2,2,6,4,2,1,0],[0,1,3,6,2,2,5,2,2,6,2,4,6,1,0],[0,1,2,2,2,6,5,2,6,2,2,4,2,1,0],[0,1,3,2,2,2,5,2,2,2,2,4,2,1,0],[0,1,3,2,2,2,5,2,2,2,2,4,2,1,0],[0,1,1,1,1,1,5,1,1,1,1,4,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,2],[2,6]],"wreck":[1,6],"cave":[8,2],"heli":[12,2],"barrier":{"x":11,"y":2,"type":7},"loot":{"3,1":{"wood":2},"5,2":{"wood":2},"2,3":{"wood":2},"4,3":{"wood":2},"9,1":{"wood":1,"vine":1},"9,2":{"wood":1,"vine":1},"4,2":{"wood":2},"3,3":{"wood":2},"2,4":{"wood":2},"2,5":{"wood":2},"2,7":{"wood":2},"2,8":{"wood":2},"3,2":{"vine":2},"5,3":{"vine":2},"4,4":{"vine":2},"10,1":{"stone":1},"12,1":{"stone":1},"12,2":{"stone":1},"8,3":{"stone":1},"12,3":{"herb":1},"7,4":{"herb":1},"10,4":{"herb":1},"3,5":{"herb":1},"9,5":{"herb":1},"12,5":{"herb":1},"5,6":{"herb":1},"8,6":{"herb":1},"5,4":{"cloth":1},"1,6":{"cloth":3,"vine":1},"8,2":{"stone":2,"herb":1}},"objective":"Cross tougher terrain and signal rescue before nightfall."},{"id":71,"name":"Driftwood Shore 8","time":246,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,3,15,1,3,15,5,1,3,1,4,13,1,0],[0,1,3,3,3,15,3,5,3,6,2,4,13,1,0],[0,1,2,2,13,6,2,5,6,2,13,4,2,1,0],[0,1,3,6,14,2,6,5,2,6,2,4,6,1,0],[0,1,6,2,2,6,2,5,6,2,2,11,2,1,0],[0,1,3,2,2,2,2,5,2,2,2,4,2,1,0],[0,1,2,2,2,2,2,5,2,2,2,4,2,1,0],[0,1,3,2,2,2,2,5,2,2,2,4,8,1,0],[0,1,1,1,1,1,1,5,1,1,1,4,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,3],[2,7]],"wreck":[1,8],"cave":[10,7],"heli":[12,8],"barrier":{"x":11,"y":5,"type":11},"loot":{"2,1":{"wood":2},"5,1":{"wood":2},"2,2":{"wood":2},"4,2":{"wood":2},"9,1":{"wood":1,"vine":1},"8,2":{"wood":1,"vine":1},"3,2":{"wood":2},"6,2":{"wood":2},"2,4":{"wood":2},"2,6":{"wood":2},"2,8":{"wood":2},"3,1":{"vine":2},"6,1":{"vine":2},"5,2":{"vine":2},"12,1":{"stone":1},"12,2":{"stone":1},"4,3":{"stone":1},"10,3":{"stone":1},"9,2":{"herb":1},"5,3":{"herb":1},"8,3":{"herb":1},"3,4":{"herb":1},"6,4":{"herb":1},"9,4":{"herb":1},"12,4":{"herb":1},"2,5":{"herb":1},"5,5":{"herb":1},"8,5":{"herb":1},"4,4":{"cloth":1},"1,8":{"cloth":3,"vine":1},"10,7":{"stone":2,"herb":1,"key":1}},"objective":"Survive dense hazards and escape the island."},{"id":72,"name":"Vine Thicket 8","time":244,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,3,1,1,3,15,1,5,3,1,4,13,1,0],[0,1,15,3,3,15,3,3,5,2,2,4,8,1,0],[0,1,3,2,13,2,2,13,5,2,3,4,2,1,0],[0,1,2,13,6,2,2,6,5,2,6,4,2,1,0],[0,1,6,14,2,6,14,2,5,2,2,4,6,1,0],[0,1,3,2,6,2,2,6,5,2,6,4,2,1,0],[0,1,3,6,2,2,2,2,5,2,2,4,2,1,0],[0,1,2,2,2,2,2,2,5,2,2,12,2,1,0],[0,1,1,1,1,1,1,1,5,1,1,4,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,4],[2,8]],"wreck":[1,1],"cave":[9,5],"heli":[12,2],"barrier":{"x":11,"y":8,"type":12},"loot":{"2,1":{"wood":2},"5,1":{"wood":2},"4,2":{"wood":2},"7,2":{"wood":2},"9,1":{"wood":1,"vine":1},"10,3":{"wood":1,"vine":1},"3,2":{"wood":2},"6,2":{"wood":2},"2,3":{"wood":2},"2,6":{"wood":2},"2,7":{"wood":2},"6,1":{"vine":2},"2,2":{"vine":2},"5,2":{"vine":2},"12,1":{"stone":1},"4,3":{"stone":1},"7,3":{"stone":1},"3,4":{"stone":1},"4,4":{"herb":1},"7,4":{"herb":1},"10,4":{"herb":1},"2,5":{"herb":1},"5,5":{"herb":1},"12,5":{"herb":1},"4,6":{"herb":1},"7,6":{"herb":1},"10,6":{"herb":1},"3,7":{"herb":1},"3,5":{"cloth":1},"6,5":{"herb":1,"vine":1},"1,1":{"cloth":3,"vine":1},"9,5":{"stone":2,"herb":1}},"objective":"Survive dense hazards and escape the island."},{"id":73,"name":"Stone Crossing 8","time":242,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,3,1,1,5,1,1,3,4,1,13,6,1,0],[0,1,2,3,3,5,2,3,13,4,13,6,2,1,0],[0,1,3,3,15,5,13,2,2,4,6,2,2,1,0],[0,1,3,15,2,5,6,14,2,7,2,2,6,1,0],[0,1,15,2,2,5,2,2,6,4,2,6,2,1,0],[0,1,2,2,6,5,2,6,2,4,2,2,2,1,0],[0,1,3,2,2,5,2,2,2,4,2,2,2,1,0],[0,1,3,2,2,5,2,2,2,4,2,2,8,1,0],[0,1,1,1,1,5,1,1,1,4,1,1,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,2],[2,6]],"wreck":[1,3],"cave":[7,3],"heli":[12,8],"barrier":{"x":9,"y":4,"type":7},"loot":{"2,1":{"wood":2},"4,2":{"wood":2},"3,3":{"wood":2},"2,4":{"wood":2},"8,1":{"wood":1,"vine":1},"7,2":{"wood":1,"vine":1},"3,2":{"wood":2},"2,3":{"wood":2},"2,7":{"wood":2},"2,8":{"wood":2},"4,3":{"vine":2},"3,4":{"vine":2},"2,5":{"vine":2},"11,1":{"stone":1},"8,2":{"stone":1},"10,2":{"stone":1},"6,3":{"stone":1},"12,1":{"herb":1},"11,2":{"herb":1},"10,3":{"herb":1},"6,4":{"herb":1},"12,4":{"herb":1},"8,5":{"herb":1},"11,5":{"herb":1},"4,6":{"herb":1},"7,6":{"herb":1},"7,4":{"cloth":1},"1,3":{"cloth":3,"vine":1},"7,3":{"stone":2,"herb":1}},"objective":"Survive dense hazards and escape the island."},{"id":74,"name":"Misty Pass 8","time":240,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,1,1,3,15,5,1,3,4,1,13,1,1,0],[0,1,3,3,3,2,5,3,2,4,13,6,8,1,0],[0,1,2,3,14,2,5,6,2,4,13,2,13,1,0],[0,1,3,15,2,2,5,2,2,4,2,2,6,1,0],[0,1,15,2,2,6,5,2,6,4,2,6,2,1,0],[0,1,3,2,6,2,5,6,2,4,6,2,2,1,0],[0,1,2,6,2,2,5,2,2,11,2,2,2,1,0],[0,1,3,2,2,2,5,2,2,4,2,2,2,1,0],[0,1,1,1,1,1,5,1,1,4,1,1,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,3],[2,7]],"wreck":[1,5],"cave":[8,8],"heli":[12,2],"barrier":{"x":9,"y":7,"type":11},"loot":{"4,1":{"wood":2},"4,2":{"wood":2},"3,3":{"wood":2},"2,4":{"wood":2},"8,1":{"wood":1,"vine":1},"7,2":{"wood":1,"vine":1},"2,2":{"wood":2},"3,2":{"wood":2},"2,6":{"wood":2},"2,8":{"wood":2},"5,1":{"vine":2},"3,4":{"vine":2},"2,5":{"vine":2},"11,1":{"stone":1},"10,2":{"stone":1},"10,3":{"stone":1},"12,3":{"stone":1},"11,2":{"herb":1},"7,3":{"herb":1},"12,4":{"herb":1},"5,5":{"herb":1},"8,5":{"herb":1},"11,5":{"herb":1},"4,6":{"herb":1},"7,6":{"herb":1},"10,6":{"herb":1},"3,7":{"herb":1},"4,3":{"cloth":1},"1,5":{"cloth":3,"vine":1},"8,8":{"stone":2,"herb":1,"key":1}},"objective":"Survive dense hazards and escape the island."},{"id":75,"name":"Ancient Gate 8","time":238,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,1,1,3,1,1,5,1,4,13,6,1,1,0],[0,1,3,3,15,3,3,5,2,4,13,2,2,1,0],[0,1,3,15,2,2,15,5,2,12,2,2,13,1,0],[0,1,2,14,2,13,6,5,3,4,2,2,6,1,0],[0,1,3,2,6,2,2,5,3,4,2,6,2,1,0],[0,1,3,6,2,2,6,5,2,4,6,2,6,1,0],[0,1,6,2,2,2,2,5,2,4,2,2,2,1,0],[0,1,2,2,2,2,2,5,2,4,2,8,2,1,0],[0,1,1,1,1,1,1,5,1,4,1,1,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,4],[2,8]],"wreck":[1,7],"cave":[8,6],"heli":[11,8],"barrier":{"x":9,"y":3,"type":12},"loot":{"4,1":{"wood":2},"3,2":{"wood":2},"6,2":{"wood":2},"2,3":{"wood":2},"8,5":{"wood":1,"vine":1},"8,4":{"wood":1,"vine":1},"2,2":{"wood":2},"5,2":{"wood":2},"2,5":{"wood":2},"2,6":{"wood":2},"4,2":{"vine":2},"3,3":{"vine":2},"6,3":{"vine":2},"10,1":{"stone":1},"10,2":{"stone":1},"12,3":{"stone":1},"5,4":{"stone":1},"11,1":{"herb":1},"6,4":{"herb":1},"12,4":{"herb":1},"4,5":{"herb":1},"11,5":{"herb":1},"3,6":{"herb":1},"6,6":{"herb":1},"10,6":{"herb":1},"12,6":{"herb":1},"2,7":{"herb":1},"3,4":{"cloth":1},"1,7":{"cloth":3,"vine":1},"8,6":{"stone":2,"herb":1}},"objective":"Survive dense hazards and escape the island."},{"id":76,"name":"Cliff Trail 8","time":236,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,1,1,3,1,1,3,5,4,13,1,1,1,0],[0,1,2,3,3,3,3,15,5,4,13,2,8,1,0],[0,1,15,6,2,15,13,2,5,4,2,13,6,1,0],[0,1,6,2,6,6,2,6,2,4,6,2,2,1,0],[0,1,14,6,14,2,6,2,5,4,2,2,2,1,0],[0,1,2,2,2,2,2,2,5,7,2,2,2,1,0],[0,1,3,2,2,2,2,2,5,4,2,2,2,1,0],[0,1,3,2,2,2,2,2,5,4,2,2,2,1,0],[0,1,1,1,1,1,1,1,5,4,1,1,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,2],[2,6]],"wreck":[1,9],"cave":[8,4],"heli":[12,2],"barrier":{"x":9,"y":6,"type":7},"loot":{"4,1":{"wood":2},"7,1":{"wood":2},"3,2":{"wood":2},"6,2":{"wood":2},"4,2":{"wood":2},"5,2":{"wood":2},"2,7":{"wood":2},"2,8":{"wood":2},"7,2":{"vine":2},"2,3":{"vine":2},"5,3":{"vine":2},"10,1":{"stone":1},"10,2":{"stone":1},"6,3":{"stone":1},"11,3":{"stone":1},"3,3":{"herb":1},"12,3":{"herb":1},"2,4":{"herb":1},"4,4":{"herb":1},"5,4":{"herb":1},"7,4":{"herb":1},"10,4":{"herb":1},"3,5":{"herb":1},"6,5":{"herb":1},"2,5":{"cloth":1},"4,5":{"herb":1,"vine":1},"1,9":{"cloth":3,"vine":1},"8,4":{"stone":2,"herb":1}},"objective":"Survive dense hazards and escape the island."},{"id":77,"name":"Swamp Edge 8","time":234,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,1,3,1,5,3,13,1,3,4,1,1,1,0],[0,1,3,15,3,5,13,2,2,13,11,2,13,1,0],[0,1,2,3,2,5,6,2,6,14,4,6,2,1,0],[0,1,15,2,3,5,2,6,2,2,4,6,2,1,0],[0,1,3,3,15,5,6,2,2,6,4,2,6,1,0],[0,1,6,2,2,5,2,2,6,2,4,2,2,1,0],[0,1,2,2,2,5,2,2,2,2,4,2,2,1,0],[0,1,3,2,2,5,2,2,2,2,4,2,8,1,0],[0,1,1,1,1,5,1,1,1,1,4,1,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,3],[2,7]],"wreck":[1,2],"cave":[8,2],"heli":[12,8],"barrier":{"x":10,"y":2,"type":11},"loot":{"3,1":{"wood":2},"2,2":{"wood":2},"4,4":{"wood":2},"3,5":{"wood":2},"6,1":{"wood":1,"vine":1},"9,1":{"wood":1,"vine":1},"4,2":{"wood":2},"3,3":{"wood":2},"2,5":{"wood":2},"2,8":{"wood":2},"3,2":{"vine":2},"2,4":{"vine":2},"4,5":{"vine":2},"7,1":{"stone":1},"6,2":{"stone":1},"9,2":{"stone":1},"12,2":{"stone":1},"6,3":{"herb":1},"8,3":{"herb":1},"11,3":{"herb":1},"7,4":{"herb":1},"11,4":{"herb":1},"6,5":{"herb":1},"9,5":{"herb":1},"12,5":{"herb":1},"2,6":{"herb":1},"8,6":{"herb":1},"9,3":{"cloth":1},"1,2":{"cloth":3,"vine":1},"8,2":{"stone":2,"herb":1,"key":1}},"objective":"Survive dense hazards and escape the island."},{"id":78,"name":"Crate Cove 8","time":232,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,1,3,1,1,5,1,1,3,4,1,13,1,0],[0,1,3,3,3,3,5,2,3,13,4,13,8,1,0],[0,1,15,2,3,15,5,13,6,2,4,6,2,1,0],[0,1,2,2,15,14,5,6,2,2,4,2,2,1,0],[0,1,3,6,2,2,5,2,2,6,12,2,6,1,0],[0,1,6,2,2,6,5,2,6,2,4,6,2,1,0],[0,1,3,2,2,2,5,2,2,2,4,2,2,1,0],[0,1,2,2,2,2,5,2,2,2,4,2,2,1,0],[0,1,1,1,1,1,5,1,1,1,4,1,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,4],[2,8]],"wreck":[1,4],"cave":[7,7],"heli":[12,2],"barrier":{"x":10,"y":5,"type":12},"loot":{"3,1":{"wood":2},"2,2":{"wood":2},"5,2":{"wood":2},"4,3":{"wood":2},"9,1":{"wood":1,"vine":1},"8,2":{"wood":1,"vine":1},"3,2":{"wood":2},"4,2":{"wood":2},"2,5":{"wood":2},"2,7":{"wood":2},"2,3":{"vine":2},"5,3":{"vine":2},"4,4":{"vine":2},"12,1":{"stone":1},"9,2":{"stone":1},"11,2":{"stone":1},"7,3":{"stone":1},"8,3":{"herb":1},"11,3":{"herb":1},"7,4":{"herb":1},"3,5":{"herb":1},"9,5":{"herb":1},"12,5":{"herb":1},"2,6":{"herb":1},"5,6":{"herb":1},"8,6":{"herb":1},"11,6":{"herb":1},"5,4":{"cloth":1},"1,4":{"cloth":3,"vine":1},"7,7":{"stone":2,"herb":1}},"objective":"Survive dense hazards and escape the island."},{"id":79,"name":"River Run 8","time":230,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,3,15,1,3,15,5,1,3,4,1,13,1,0],[0,1,2,3,3,3,2,5,3,2,4,13,6,1,0],[0,1,3,2,3,14,2,5,6,2,4,13,2,1,0],[0,1,3,15,6,2,13,5,2,2,4,2,2,1,0],[0,1,3,6,2,2,6,5,2,2,4,2,6,1,0],[0,1,2,2,2,6,2,5,6,2,4,6,2,1,0],[0,1,3,2,2,2,2,5,2,2,4,2,2,1,0],[0,1,3,2,2,2,2,5,2,2,7,2,8,1,0],[0,1,1,1,1,1,1,5,1,1,4,1,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,2],[2,6]],"wreck":[1,6],"cave":[9,5],"heli":[12,8],"barrier":{"x":10,"y":8,"type":7},"loot":{"2,1":{"wood":2},"5,1":{"wood":2},"5,2":{"wood":2},"4,3":{"wood":2},"9,1":{"wood":1,"vine":1},"8,2":{"wood":1,"vine":1},"3,2":{"wood":2},"4,2":{"wood":2},"2,3":{"wood":2},"2,4":{"wood":2},"2,5":{"wood":2},"2,7":{"wood":2},"2,8":{"wood":2},"3,1":{"vine":2},"6,1":{"vine":2},"3,4":{"vine":2},"12,1":{"stone":1},"11,2":{"stone":1},"11,3":{"stone":1},"6,4":{"stone":1},"12,2":{"herb":1},"8,3":{"herb":1},"4,4":{"herb":1},"3,5":{"herb":1},"6,5":{"herb":1},"12,5":{"herb":1},"5,6":{"herb":1},"8,6":{"herb":1},"11,6":{"herb":1},"5,3":{"cloth":1},"1,6":{"cloth":3,"vine":1},"9,5":{"stone":2,"herb":1}},"objective":"Survive dense hazards and escape the island."},{"id":80,"name":"Helipad Rush 8","time":228,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,3,1,1,3,1,1,5,3,4,1,13,1,0],[0,1,15,3,3,15,3,3,5,2,4,8,2,1,0],[0,1,2,2,15,2,2,13,5,2,4,6,2,1,0],[0,1,3,13,6,2,13,6,5,6,11,2,6,1,0],[0,1,6,14,2,6,14,2,5,3,4,6,2,1,0],[0,1,3,2,6,2,2,6,5,2,4,2,2,1,0],[0,1,2,2,2,2,2,2,5,2,4,2,2,1,0],[0,1,3,2,2,2,2,2,5,2,4,2,2,1,0],[0,1,1,1,1,1,1,1,5,1,4,1,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,3],[2,7]],"wreck":[1,8],"cave":[9,3],"heli":[11,2],"barrier":{"x":10,"y":4,"type":11},"loot":{"2,1":{"wood":2},"5,1":{"wood":2},"4,2":{"wood":2},"7,2":{"wood":2},"9,1":{"wood":1,"vine":1},"9,5":{"wood":1,"vine":1},"3,2":{"wood":2},"6,2":{"wood":2},"2,4":{"wood":2},"2,6":{"wood":2},"2,8":{"wood":2},"2,2":{"vine":2},"5,2":{"vine":2},"4,3":{"vine":2},"12,1":{"stone":1},"7,3":{"stone":1},"3,4":{"stone":1},"6,4":{"stone":1},"11,3":{"herb":1},"4,4":{"herb":1},"7,4":{"herb":1},"9,4":{"herb":1},"12,4":{"herb":1},"2,5":{"herb":1},"5,5":{"herb":1},"11,5":{"herb":1},"4,6":{"herb":1},"7,6":{"herb":1},"3,5":{"cloth":1},"6,5":{"herb":1,"vine":1},"1,8":{"cloth":3,"vine":1},"9,3":{"stone":2,"herb":1,"key":1}},"objective":"Survive dense hazards and escape the island."},{"id":81,"name":"Driftwood Shore 9","time":234,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,3,1,3,5,1,1,3,1,1,4,1,1,0],[0,1,3,3,3,5,2,3,13,2,13,4,2,1,0],[0,1,3,13,15,5,13,6,2,2,6,4,2,1,0],[0,1,2,15,2,5,6,14,2,6,2,4,6,1,0],[0,1,15,2,2,5,2,2,6,2,2,4,2,1,0],[0,1,3,2,6,5,2,6,2,2,6,4,2,1,0],[0,1,3,6,2,5,2,2,2,2,2,12,2,1,0],[0,1,2,2,2,5,2,2,2,2,2,4,8,1,0],[0,1,1,1,1,5,1,1,1,1,1,4,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,4],[2,8]],"wreck":[1,1],"cave":[6,8],"heli":[12,8],"barrier":{"x":11,"y":7,"type":12},"loot":{"2,1":{"wood":2},"4,1":{"wood":2},"4,2":{"wood":2},"8,1":{"wood":1,"vine":1},"7,2":{"wood":1,"vine":1},"2,2":{"wood":2},"3,2":{"wood":2},"2,3":{"wood":2},"2,6":{"wood":2},"2,7":{"wood":2},"4,3":{"vine":2},"3,4":{"vine":2},"2,5":{"vine":2},"8,2":{"stone":1},"10,2":{"stone":1},"3,3":{"stone":1},"6,3":{"stone":1},"7,3":{"herb":1},"10,3":{"herb":1},"6,4":{"herb":1},"9,4":{"herb":1},"12,4":{"herb":1},"8,5":{"herb":1},"4,6":{"herb":1},"7,6":{"herb":1},"10,6":{"herb":1},"3,7":{"herb":1},"7,4":{"cloth":1},"1,1":{"cloth":3,"vine":1},"6,8":{"stone":2,"herb":1}},"objective":"Survive dense hazards and escape the island."},{"id":82,"name":"Vine Thicket 9","time":232,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,1,1,3,15,5,3,3,1,1,4,1,1,0],[0,1,2,3,3,3,5,13,2,2,13,4,8,1,0],[0,1,3,15,3,2,5,6,2,13,6,7,13,1,0],[0,1,15,14,2,6,5,2,6,2,2,4,6,1,0],[0,1,3,2,6,2,5,6,2,2,6,4,2,1,0],[0,1,2,6,2,2,5,2,2,6,2,4,2,1,0],[0,1,3,2,2,2,5,2,2,2,2,4,2,1,0],[0,1,3,2,2,2,5,2,2,2,2,4,2,1,0],[0,1,1,1,1,1,5,1,1,1,1,4,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,2],[2,6]],"wreck":[1,3],"cave":[8,6],"heli":[12,2],"barrier":{"x":11,"y":3,"type":7},"loot":{"4,1":{"wood":2},"3,2":{"wood":2},"4,2":{"wood":2},"7,1":{"wood":1,"vine":1},"8,1":{"wood":1,"vine":1},"5,2":{"wood":2},"2,3":{"wood":2},"4,3":{"wood":2},"2,5":{"wood":2},"2,7":{"wood":2},"2,8":{"wood":2},"5,1":{"vine":2},"3,3":{"vine":2},"2,4":{"vine":2},"7,2":{"stone":1},"10,2":{"stone":1},"9,3":{"stone":1},"12,3":{"stone":1},"7,3":{"herb":1},"10,3":{"herb":1},"5,4":{"herb":1},"8,4":{"herb":1},"12,4":{"herb":1},"4,5":{"herb":1},"7,5":{"herb":1},"10,5":{"herb":1},"3,6":{"herb":1},"9,6":{"herb":1},"3,4":{"cloth":1},"1,3":{"cloth":3,"vine":1},"8,6":{"stone":2,"herb":1}},"objective":"Survive dense hazards and escape the island."},{"id":83,"name":"Stone Crossing 9","time":230,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,1,1,3,1,1,5,1,1,3,4,1,1,0],[0,1,3,3,15,3,3,5,2,2,3,4,2,1,0],[0,1,2,15,3,2,15,5,2,13,2,4,13,1,0],[0,1,13,2,2,13,6,5,6,14,2,4,6,1,0],[0,1,3,2,6,2,2,5,2,2,6,4,2,1,0],[0,1,3,6,2,2,6,5,2,6,2,11,6,1,0],[0,1,2,2,2,6,2,5,2,2,2,4,2,1,0],[0,1,3,2,2,2,2,5,2,2,2,4,8,1,0],[0,1,1,1,1,1,1,5,1,1,1,4,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,3],[2,7]],"wreck":[1,5],"cave":[10,4],"heli":[12,8],"barrier":{"x":11,"y":6,"type":11},"loot":{"4,1":{"wood":2},"3,2":{"wood":2},"6,2":{"wood":2},"10,1":{"wood":1,"vine":1},"10,2":{"wood":1,"vine":1},"2,2":{"wood":2},"5,2":{"wood":2},"4,3":{"wood":2},"2,5":{"wood":2},"2,6":{"wood":2},"2,8":{"wood":2},"4,2":{"vine":2},"3,3":{"vine":2},"6,3":{"vine":2},"9,3":{"stone":1},"12,3":{"stone":1},"2,4":{"stone":1},"5,4":{"stone":1},"6,4":{"herb":1},"8,4":{"herb":1},"12,4":{"herb":1},"4,5":{"herb":1},"10,5":{"herb":1},"3,6":{"herb":1},"6,6":{"herb":1},"9,6":{"herb":1},"12,6":{"herb":1},"5,7":{"herb":1},"9,4":{"cloth":1},"1,5":{"cloth":3,"vine":1},"10,4":{"stone":2,"herb":1,"key":1}},"objective":"Survive dense hazards and escape the island."},{"id":84,"name":"Misty Pass 9","time":228,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,1,3,15,1,3,15,5,1,3,4,1,1,0],[0,1,3,15,3,3,13,3,5,2,6,12,8,1,0],[0,1,13,14,2,13,6,2,5,3,2,4,13,1,0],[0,1,2,2,2,6,2,2,5,2,2,4,2,1,0],[0,1,3,2,6,14,2,6,5,2,6,4,2,1,0],[0,1,3,6,2,2,6,2,5,6,2,4,6,1,0],[0,1,3,2,2,2,2,2,5,2,2,4,2,1,0],[0,1,2,2,2,2,2,2,5,2,2,4,2,1,0],[0,1,1,1,1,1,1,1,5,1,1,4,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,4],[2,8]],"wreck":[1,7],"cave":[9,2],"heli":[12,2],"barrier":{"x":11,"y":2,"type":12},"loot":{"3,1":{"wood":2},"6,1":{"wood":2},"2,2":{"wood":2},"10,1":{"wood":1,"vine":1},"9,3":{"wood":1,"vine":1},"4,2":{"wood":2},"5,2":{"wood":2},"7,2":{"wood":2},"2,5":{"wood":2},"2,6":{"wood":2},"2,7":{"wood":2},"4,1":{"vine":2},"7,1":{"vine":2},"3,2":{"vine":2},"6,2":{"stone":1},"2,3":{"stone":1},"5,3":{"stone":1},"12,3":{"stone":1},"10,2":{"herb":1},"6,3":{"herb":1},"5,4":{"herb":1},"4,5":{"herb":1},"7,5":{"herb":1},"10,5":{"herb":1},"3,6":{"herb":1},"6,6":{"herb":1},"9,6":{"herb":1},"12,6":{"herb":1},"3,3":{"cloth":1},"5,5":{"herb":1,"vine":1},"1,7":{"cloth":3,"vine":1},"9,2":{"stone":2,"herb":1}},"objective":"Survive dense hazards and escape the island."},{"id":85,"name":"Ancient Gate 9","time":226,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,1,3,1,5,3,13,1,4,13,1,13,1,0],[0,1,2,3,3,5,3,2,13,4,2,2,6,1,0],[0,1,3,3,3,5,2,2,6,4,2,6,2,1,0],[0,1,15,2,15,5,2,6,14,4,6,2,2,1,0],[0,1,3,6,15,5,6,2,2,7,2,2,6,1,0],[0,1,2,2,2,5,2,2,6,4,2,6,2,1,0],[0,1,3,2,2,5,2,2,2,4,2,2,2,1,0],[0,1,3,2,2,5,2,2,2,4,2,8,2,1,0],[0,1,1,1,1,5,1,1,1,4,1,1,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,2],[2,6]],"wreck":[1,9],"cave":[7,7],"heli":[11,8],"barrier":{"x":9,"y":5,"type":7},"loot":{"3,1":{"wood":2},"3,2":{"wood":2},"2,3":{"wood":2},"6,1":{"wood":1,"vine":1},"6,2":{"wood":1,"vine":1},"4,2":{"wood":2},"3,3":{"wood":2},"4,3":{"wood":2},"2,5":{"wood":2},"2,7":{"wood":2},"2,8":{"wood":2},"2,4":{"vine":2},"4,4":{"vine":2},"4,5":{"vine":2},"7,1":{"stone":1},"10,1":{"stone":1},"12,1":{"stone":1},"8,2":{"stone":1},"12,2":{"herb":1},"8,3":{"herb":1},"11,3":{"herb":1},"7,4":{"herb":1},"10,4":{"herb":1},"3,5":{"herb":1},"6,5":{"herb":1},"12,5":{"herb":1},"8,6":{"herb":1},"11,6":{"herb":1},"8,4":{"cloth":1},"1,9":{"cloth":3,"vine":1},"7,7":{"stone":2,"herb":1}},"objective":"Survive dense hazards and escape the island."},{"id":86,"name":"Cliff Trail 9","time":224,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,1,3,1,1,5,1,1,4,1,1,13,1,0],[0,1,3,3,3,3,5,2,3,4,2,13,8,1,0],[0,1,2,3,13,15,5,13,3,4,2,6,2,1,0],[0,1,3,2,15,2,5,6,14,4,6,2,2,1,0],[0,1,3,15,2,2,5,2,2,4,6,2,6,1,0],[0,1,6,2,2,6,5,2,6,4,2,6,2,1,0],[0,1,2,2,6,2,5,2,2,4,2,2,2,1,0],[0,1,3,2,2,2,5,2,2,11,2,2,2,1,0],[0,1,1,1,1,1,5,1,1,4,1,1,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,3],[2,7]],"wreck":[1,2],"cave":[8,5],"heli":[12,2],"barrier":{"x":9,"y":8,"type":11},"loot":{"3,1":{"wood":2},"2,2":{"wood":2},"5,2":{"wood":2},"8,2":{"wood":1,"vine":1},"8,3":{"wood":1,"vine":1},"3,2":{"wood":2},"4,2":{"wood":2},"3,3":{"wood":2},"2,4":{"wood":2},"2,5":{"wood":2},"2,8":{"wood":2},"5,3":{"vine":2},"4,4":{"vine":2},"3,5":{"vine":2},"12,1":{"stone":1},"11,2":{"stone":1},"4,3":{"stone":1},"7,3":{"stone":1},"11,3":{"herb":1},"7,4":{"herb":1},"10,4":{"herb":1},"10,5":{"herb":1},"12,5":{"herb":1},"2,6":{"herb":1},"5,6":{"herb":1},"8,6":{"herb":1},"11,6":{"herb":1},"4,7":{"herb":1},"8,4":{"cloth":1},"1,2":{"cloth":3,"vine":1},"8,5":{"stone":2,"herb":1,"key":1}},"objective":"Survive dense hazards and escape the island."},{"id":87,"name":"Swamp Edge 9","time":222,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,3,1,1,3,15,5,1,4,1,1,13,1,0],[0,1,15,3,3,15,3,5,3,4,2,13,6,1,0],[0,1,3,2,13,14,2,5,2,4,13,6,2,1,0],[0,1,2,6,2,2,6,5,2,12,6,2,6,1,0],[0,1,6,2,2,6,2,5,6,4,2,6,2,1,0],[0,1,3,2,2,2,2,5,2,4,2,2,2,1,0],[0,1,3,2,2,2,2,5,3,4,2,2,2,1,0],[0,1,2,2,2,2,2,5,2,4,2,2,8,1,0],[0,1,1,1,1,1,1,5,1,4,1,1,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,4],[2,8]],"wreck":[1,4],"cave":[8,3],"heli":[12,8],"barrier":{"x":9,"y":4,"type":12},"loot":{"2,1":{"wood":2},"5,1":{"wood":2},"4,2":{"wood":2},"8,2":{"wood":1,"vine":1},"8,7":{"wood":1,"vine":1},"3,2":{"wood":2},"6,2":{"wood":2},"2,3":{"wood":2},"2,6":{"wood":2},"2,7":{"wood":2},"6,1":{"vine":2},"2,2":{"vine":2},"5,2":{"vine":2},"12,1":{"stone":1},"11,2":{"stone":1},"4,3":{"stone":1},"10,3":{"stone":1},"12,2":{"herb":1},"11,3":{"herb":1},"3,4":{"herb":1},"6,4":{"herb":1},"10,4":{"herb":1},"12,4":{"herb":1},"2,5":{"herb":1},"5,5":{"herb":1},"8,5":{"herb":1},"11,5":{"herb":1},"5,3":{"cloth":1},"1,4":{"cloth":3,"vine":1},"8,3":{"stone":2,"herb":1}},"objective":"Survive dense hazards and escape the island."},{"id":88,"name":"Crate Cove 9","time":220,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,3,1,1,3,1,1,5,4,1,13,6,1,0],[0,1,2,3,3,15,3,15,5,4,2,13,8,1,0],[0,1,3,15,13,2,13,6,5,4,6,2,2,1,0],[0,1,3,6,14,2,6,14,5,4,2,2,6,1,0],[0,1,6,2,6,2,2,6,5,4,6,2,2,1,0],[0,1,2,2,2,2,2,2,5,4,2,2,2,1,0],[0,1,3,2,2,2,2,2,5,7,2,2,2,1,0],[0,1,3,2,2,2,2,2,2,4,2,2,2,1,0],[0,1,1,1,1,1,1,1,5,4,1,1,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,2],[2,6]],"wreck":[1,6],"cave":[8,8],"heli":[12,2],"barrier":{"x":9,"y":7,"type":7},"loot":{"2,1":{"wood":2},"5,1":{"wood":2},"4,2":{"wood":2},"3,2":{"wood":2},"6,2":{"wood":2},"2,3":{"wood":2},"2,4":{"wood":2},"2,7":{"wood":2},"2,8":{"wood":2},"5,2":{"vine":2},"7,2":{"vine":2},"3,3":{"vine":2},"11,1":{"stone":1},"11,2":{"stone":1},"4,3":{"stone":1},"6,3":{"stone":1},"12,1":{"herb":1},"7,3":{"herb":1},"10,3":{"herb":1},"3,4":{"herb":1},"6,4":{"herb":1},"12,4":{"herb":1},"2,5":{"herb":1},"4,5":{"herb":1},"7,5":{"herb":1},"10,5":{"herb":1},"4,4":{"cloth":1},"7,4":{"herb":1,"vine":1},"1,6":{"cloth":3,"vine":1},"8,8":{"stone":2,"herb":1}},"objective":"Survive dense hazards and escape the island."},{"id":89,"name":"River Run 9","time":218,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,3,1,3,5,1,1,3,1,4,13,1,1,0],[0,1,3,3,3,5,2,3,6,2,4,13,2,1,0],[0,1,2,15,15,5,13,6,2,13,11,2,2,1,0],[0,1,15,6,3,5,6,2,6,6,4,6,2,1,0],[0,1,14,2,6,5,2,6,2,2,4,2,2,1,0],[0,1,3,6,2,5,2,2,2,2,4,2,2,1,0],[0,1,2,2,2,5,2,2,2,2,4,2,2,1,0],[0,1,3,2,2,5,2,2,2,2,4,2,8,1,0],[0,1,1,1,1,5,1,1,1,1,4,1,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,3],[2,7]],"wreck":[1,8],"cave":[8,6],"heli":[12,8],"barrier":{"x":10,"y":3,"type":11},"loot":{"2,1":{"wood":2},"4,1":{"wood":2},"4,2":{"wood":2},"8,1":{"wood":1,"vine":1},"7,2":{"wood":1,"vine":1},"2,2":{"wood":2},"3,2":{"wood":2},"4,4":{"wood":2},"2,6":{"wood":2},"2,8":{"wood":2},"3,3":{"vine":2},"4,3":{"vine":2},"2,4":{"vine":2},"11,1":{"stone":1},"11,2":{"stone":1},"6,3":{"stone":1},"9,3":{"stone":1},"8,2":{"herb":1},"7,3":{"herb":1},"3,4":{"herb":1},"6,4":{"herb":1},"8,4":{"herb":1},"9,4":{"herb":1},"11,4":{"herb":1},"4,5":{"herb":1},"7,5":{"herb":1},"3,6":{"herb":1},"2,5":{"cloth":1},"1,8":{"cloth":3,"vine":1},"8,6":{"stone":2,"herb":1,"key":1}},"objective":"Survive dense hazards and escape the island."},{"id":90,"name":"Helipad Rush 9","time":216,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,1,1,3,1,5,3,13,1,4,13,1,1,0],[0,1,3,3,15,3,5,3,2,2,4,8,2,1,0],[0,1,3,3,2,2,5,6,2,13,4,2,13,1,0],[0,1,2,15,2,15,5,2,2,6,4,2,6,1,0],[0,1,6,2,6,14,5,6,2,2,4,6,2,1,0],[0,1,3,6,2,2,5,2,2,6,12,2,6,1,0],[0,1,3,2,2,2,5,2,2,2,4,2,2,1,0],[0,1,2,2,2,2,5,2,2,2,4,2,2,1,0],[0,1,1,1,1,1,5,1,1,1,4,1,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,4],[2,8]],"wreck":[1,1],"cave":[7,4],"heli":[11,2],"barrier":{"x":10,"y":6,"type":12},"loot":{"4,1":{"wood":2},"3,2":{"wood":2},"3,3":{"wood":2},"7,1":{"wood":1,"vine":1},"7,2":{"wood":1,"vine":1},"2,2":{"wood":2},"5,2":{"wood":2},"2,3":{"wood":2},"2,6":{"wood":2},"2,7":{"wood":2},"4,2":{"vine":2},"3,4":{"vine":2},"5,4":{"vine":2},"8,1":{"stone":1},"11,1":{"stone":1},"9,3":{"stone":1},"12,3":{"stone":1},"7,3":{"herb":1},"9,4":{"herb":1},"12,4":{"herb":1},"2,5":{"herb":1},"4,5":{"herb":1},"7,5":{"herb":1},"11,5":{"herb":1},"3,6":{"herb":1},"9,6":{"herb":1},"12,6":{"herb":1},"5,5":{"cloth":1},"1,1":{"cloth":3,"vine":1},"7,4":{"stone":2,"herb":1}},"objective":"Survive dense hazards and escape the island."},{"id":91,"name":"Driftwood Shore 10","time":222,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,1,1,3,1,1,5,1,1,4,1,1,1,0],[0,1,2,3,3,3,3,5,2,2,7,2,2,1,0],[0,1,3,15,2,2,15,5,2,3,4,2,13,1,0],[0,1,13,2,2,13,6,5,3,6,4,13,6,1,0],[0,1,14,2,13,2,2,5,6,2,4,6,2,1,0],[0,1,2,6,2,2,6,5,2,6,4,2,6,1,0],[0,1,6,2,2,2,2,5,2,2,4,2,2,1,0],[0,1,3,2,2,2,2,5,2,2,4,2,8,1,0],[0,1,1,1,1,1,1,5,1,1,4,1,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,2],[2,6]],"wreck":[1,3],"cave":[9,2],"heli":[12,8],"barrier":{"x":10,"y":2,"type":7},"loot":{"4,1":{"wood":2},"3,2":{"wood":2},"6,2":{"wood":2},"9,3":{"wood":1,"vine":1},"8,4":{"wood":1,"vine":1},"4,2":{"wood":2},"5,2":{"wood":2},"2,3":{"wood":2},"2,8":{"wood":2},"3,3":{"vine":2},"6,3":{"vine":2},"12,3":{"stone":1},"2,4":{"stone":1},"5,4":{"stone":1},"11,4":{"stone":1},"4,5":{"stone":1},"6,4":{"herb":1},"9,4":{"herb":1},"12,4":{"herb":1},"8,5":{"herb":1},"11,5":{"herb":1},"3,6":{"herb":1},"6,6":{"herb":1},"9,6":{"herb":1},"12,6":{"herb":1},"2,7":{"herb":1},"2,5":{"cloth":1},"1,3":{"cloth":3,"vine":1},"9,2":{"stone":2,"herb":1}},"objective":"Survive dense hazards and escape the island."},{"id":92,"name":"Vine Thicket 10","time":220,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,1,3,15,1,3,15,5,1,4,1,1,1,0],[0,1,3,13,3,3,13,3,5,3,4,2,8,1,0],[0,1,2,2,2,13,6,2,5,3,4,13,6,1,0],[0,1,14,2,13,6,2,6,5,2,4,6,2,1,0],[0,1,3,6,14,2,6,2,5,6,11,2,6,1,0],[0,1,6,2,2,2,2,2,5,2,4,2,2,1,0],[0,1,2,2,2,2,2,2,5,2,4,2,2,1,0],[0,1,3,2,2,2,2,2,5,2,4,2,2,1,0],[0,1,1,1,1,1,1,1,5,1,4,1,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,3],[2,7]],"wreck":[1,5],"cave":[9,7],"heli":[12,2],"barrier":{"x":10,"y":5,"type":11},"loot":{"3,1":{"wood":2},"6,1":{"wood":2},"2,2":{"wood":2},"9,2":{"wood":1,"vine":1},"9,3":{"wood":1,"vine":1},"4,2":{"wood":2},"5,2":{"wood":2},"7,2":{"wood":2},"2,5":{"wood":2},"2,8":{"wood":2},"4,1":{"vine":2},"7,1":{"vine":2},"3,2":{"stone":1},"6,2":{"stone":1},"5,3":{"stone":1},"11,3":{"stone":1},"4,4":{"stone":1},"6,3":{"herb":1},"12,3":{"herb":1},"5,4":{"herb":1},"7,4":{"herb":1},"11,4":{"herb":1},"3,5":{"herb":1},"6,5":{"herb":1},"9,5":{"herb":1},"12,5":{"herb":1},"2,6":{"herb":1},"2,4":{"cloth":1},"4,5":{"herb":1,"vine":1},"1,5":{"cloth":3,"vine":1},"9,7":{"stone":2,"herb":1,"key":1}},"objective":"Survive dense hazards and escape the island."},{"id":93,"name":"Stone Crossing 10","time":218,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,1,3,1,5,3,1,1,3,13,4,13,1,0],[0,1,3,15,3,5,6,2,13,6,2,4,13,1,0],[0,1,3,3,13,5,2,2,6,14,2,4,2,1,0],[0,1,2,3,15,5,2,6,2,2,6,4,2,1,0],[0,1,3,6,2,5,2,2,2,6,2,4,6,1,0],[0,1,6,2,2,5,2,2,6,2,2,4,2,1,0],[0,1,3,2,2,5,2,2,2,2,2,4,2,1,0],[0,1,2,2,2,5,2,2,2,2,2,12,8,1,0],[0,1,1,1,1,5,1,1,1,1,1,4,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,4],[2,8]],"wreck":[1,7],"cave":[6,5],"heli":[12,8],"barrier":{"x":11,"y":8,"type":12},"loot":{"3,1":{"wood":2},"2,2":{"wood":2},"2,3":{"wood":2},"6,1":{"wood":1,"vine":1},"9,1":{"wood":1,"vine":1},"4,2":{"wood":2},"3,3":{"wood":2},"3,4":{"wood":2},"2,5":{"wood":2},"2,7":{"wood":2},"3,2":{"vine":2},"4,4":{"vine":2},"10,1":{"stone":1},"12,1":{"stone":1},"8,2":{"stone":1},"12,2":{"stone":1},"4,3":{"stone":1},"6,2":{"herb":1},"9,2":{"herb":1},"8,3":{"herb":1},"7,4":{"herb":1},"10,4":{"herb":1},"3,5":{"herb":1},"9,5":{"herb":1},"12,5":{"herb":1},"2,6":{"herb":1},"8,6":{"herb":1},"9,3":{"cloth":1},"1,7":{"cloth":3,"vine":1},"6,5":{"stone":2,"herb":1}},"objective":"Survive dense hazards and escape the island."},{"id":94,"name":"Misty Pass 10","time":216,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,3,3,1,3,5,1,1,3,1,4,13,1,0],[0,1,2,3,3,15,5,2,3,6,2,4,8,1,0],[0,1,14,3,15,13,5,13,2,2,13,4,2,1,0],[0,1,3,13,6,2,5,6,2,2,6,7,2,1,0],[0,1,3,6,2,2,5,2,2,6,2,4,6,1,0],[0,1,2,2,2,6,5,2,6,2,2,4,2,1,0],[0,1,3,2,6,2,5,2,2,2,2,4,2,1,0],[0,1,3,2,2,2,5,2,2,2,2,4,2,1,0],[0,1,1,1,1,1,5,1,1,1,1,4,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,2],[2,6]],"wreck":[1,9],"cave":[8,3],"heli":[12,2],"barrier":{"x":11,"y":4,"type":7},"loot":{"2,1":{"wood":2},"3,1":{"wood":2},"5,1":{"wood":2},"9,1":{"wood":1,"vine":1},"8,2":{"wood":1,"vine":1},"3,2":{"wood":2},"4,2":{"wood":2},"3,3":{"wood":2},"2,4":{"wood":2},"2,5":{"wood":2},"2,7":{"wood":2},"2,8":{"wood":2},"5,2":{"vine":2},"4,3":{"vine":2},"12,1":{"stone":1},"5,3":{"stone":1},"7,3":{"stone":1},"10,3":{"stone":1},"3,4":{"stone":1},"9,2":{"herb":1},"4,4":{"herb":1},"7,4":{"herb":1},"10,4":{"herb":1},"3,5":{"herb":1},"9,5":{"herb":1},"12,5":{"herb":1},"5,6":{"herb":1},"8,6":{"herb":1},"4,7":{"herb":1},"2,3":{"cloth":1},"1,9":{"cloth":3,"vine":1},"8,3":{"stone":2,"herb":1}},"objective":"Survive dense hazards and escape the island."},{"id":95,"name":"Ancient Gate 10","time":214,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,3,1,1,3,15,5,3,3,1,4,13,1,0],[0,1,15,3,3,13,3,5,13,2,13,4,2,1,0],[0,1,2,13,6,3,2,5,14,2,6,4,2,1,0],[0,1,3,6,2,2,6,5,2,6,2,4,6,1,0],[0,1,6,2,2,6,2,5,6,2,2,4,2,1,0],[0,1,3,2,6,2,2,5,2,2,2,4,2,1,0],[0,1,2,2,2,2,2,5,2,2,2,11,2,1,0],[0,1,3,2,2,2,2,5,2,2,2,8,2,1,0],[0,1,1,1,1,1,1,5,1,1,1,4,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,3],[2,7]],"wreck":[1,2],"cave":[10,8],"heli":[11,8],"barrier":{"x":11,"y":7,"type":11},"loot":{"2,1":{"wood":2},"5,1":{"wood":2},"4,2":{"wood":2},"8,1":{"wood":1,"vine":1},"9,1":{"wood":1,"vine":1},"3,2":{"wood":2},"6,2":{"wood":2},"5,3":{"wood":2},"2,4":{"wood":2},"2,6":{"wood":2},"2,8":{"wood":2},"6,1":{"vine":2},"2,2":{"vine":2},"12,1":{"stone":1},"5,2":{"stone":1},"8,2":{"stone":1},"10,2":{"stone":1},"3,3":{"stone":1},"4,3":{"herb":1},"10,3":{"herb":1},"3,4":{"herb":1},"6,4":{"herb":1},"9,4":{"herb":1},"12,4":{"herb":1},"2,5":{"herb":1},"5,5":{"herb":1},"8,5":{"herb":1},"4,6":{"herb":1},"8,3":{"cloth":1},"1,2":{"cloth":3,"vine":1},"10,8":{"stone":2,"herb":1,"key":1}},"objective":"Survive dense hazards and escape the island."},{"id":96,"name":"Cliff Trail 10","time":212,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,3,1,1,3,1,1,5,1,1,4,13,1,0],[0,1,3,3,3,15,3,15,5,2,2,4,8,1,0],[0,1,3,2,13,2,2,13,5,2,3,12,2,1,0],[0,1,2,13,2,2,13,6,5,3,6,4,6,1,0],[0,1,6,14,2,6,14,2,5,2,2,4,2,1,0],[0,1,3,2,6,2,2,6,5,2,6,4,2,1,0],[0,1,3,6,2,2,6,2,5,2,2,4,2,1,0],[0,1,2,2,2,2,2,2,5,2,2,4,2,1,0],[0,1,1,1,1,1,1,1,5,1,1,4,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,4],[2,8]],"wreck":[1,4],"cave":[9,6],"heli":[12,2],"barrier":{"x":11,"y":3,"type":12},"loot":{"2,1":{"wood":2},"5,1":{"wood":2},"4,2":{"wood":2},"10,3":{"wood":1,"vine":1},"9,4":{"wood":1,"vine":1},"2,2":{"wood":2},"3,2":{"wood":2},"6,2":{"wood":2},"2,3":{"wood":2},"2,6":{"wood":2},"2,7":{"wood":2},"5,2":{"vine":2},"7,2":{"vine":2},"12,1":{"stone":1},"4,3":{"stone":1},"7,3":{"stone":1},"3,4":{"stone":1},"6,4":{"stone":1},"7,4":{"herb":1},"10,4":{"herb":1},"12,4":{"herb":1},"2,5":{"herb":1},"5,5":{"herb":1},"4,6":{"herb":1},"7,6":{"herb":1},"10,6":{"herb":1},"3,7":{"herb":1},"6,7":{"herb":1},"3,5":{"cloth":1},"6,5":{"herb":1,"vine":1},"1,4":{"cloth":3,"vine":1},"9,6":{"stone":2,"herb":1}},"objective":"Survive dense hazards and escape the island."},{"id":97,"name":"Swamp Edge 10","time":210,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,1,1,3,5,1,1,3,4,1,13,1,1,0],[0,1,2,3,3,5,2,3,2,4,13,6,2,1,0],[0,1,3,3,15,5,13,6,2,4,6,2,13,1,0],[0,1,13,15,3,5,6,2,6,4,2,6,2,1,0],[0,1,14,2,6,5,2,6,2,4,6,2,2,1,0],[0,1,2,6,2,5,2,2,2,7,2,2,2,1,0],[0,1,3,2,2,5,2,2,2,4,2,2,2,1,0],[0,1,3,2,2,5,2,2,2,4,2,2,8,1,0],[0,1,1,1,1,5,1,1,1,4,1,1,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,2],[2,6]],"wreck":[1,6],"cave":[7,4],"heli":[12,8],"barrier":{"x":9,"y":6,"type":7},"loot":{"4,1":{"wood":2},"4,2":{"wood":2},"3,3":{"wood":2},"8,1":{"wood":1,"vine":1},"7,2":{"wood":1,"vine":1},"3,2":{"wood":2},"2,3":{"wood":2},"4,4":{"wood":2},"2,7":{"wood":2},"2,8":{"wood":2},"4,3":{"vine":2},"3,4":{"vine":2},"11,1":{"stone":1},"10,2":{"stone":1},"6,3":{"stone":1},"12,3":{"stone":1},"2,4":{"stone":1},"11,2":{"herb":1},"7,3":{"herb":1},"10,3":{"herb":1},"6,4":{"herb":1},"8,4":{"herb":1},"11,4":{"herb":1},"4,5":{"herb":1},"7,5":{"herb":1},"10,5":{"herb":1},"3,6":{"herb":1},"2,5":{"cloth":1},"1,6":{"cloth":3,"vine":1},"7,4":{"stone":2,"herb":1}},"objective":"Survive dense hazards and escape the island."},{"id":98,"name":"Crate Cove 10","time":208,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,1,1,3,1,5,3,13,4,13,6,1,1,0],[0,1,3,3,15,3,5,3,2,11,13,2,8,1,0],[0,1,2,3,3,13,5,2,13,4,2,2,6,1,0],[0,1,15,14,2,6,5,2,6,4,2,6,2,1,0],[0,1,3,2,6,2,5,6,2,4,6,2,2,1,0],[0,1,3,6,2,2,5,2,2,4,2,2,6,1,0],[0,1,2,2,2,2,5,2,2,4,2,2,2,1,0],[0,1,3,2,2,2,5,2,2,4,2,2,2,1,0],[0,1,1,1,1,1,5,1,1,4,1,1,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,3],[2,7]],"wreck":[1,8],"cave":[8,2],"heli":[12,2],"barrier":{"x":9,"y":2,"type":11},"loot":{"4,1":{"wood":2},"3,2":{"wood":2},"3,3":{"wood":2},"7,1":{"wood":1,"vine":1},"7,2":{"wood":1,"vine":1},"2,2":{"wood":2},"5,2":{"wood":2},"4,3":{"wood":2},"2,5":{"wood":2},"2,6":{"wood":2},"2,8":{"wood":2},"4,2":{"vine":2},"2,4":{"vine":2},"8,1":{"stone":1},"10,1":{"stone":1},"10,2":{"stone":1},"5,3":{"stone":1},"8,3":{"stone":1},"11,1":{"herb":1},"12,3":{"herb":1},"5,4":{"herb":1},"8,4":{"herb":1},"11,4":{"herb":1},"4,5":{"herb":1},"7,5":{"herb":1},"10,5":{"herb":1},"3,6":{"herb":1},"12,6":{"herb":1},"3,4":{"cloth":1},"1,8":{"cloth":3,"vine":1},"8,2":{"stone":2,"herb":1,"key":1}},"objective":"Survive dense hazards and escape the island."},{"id":99,"name":"River Run 10","time":206,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,1,1,3,1,1,5,1,4,13,1,1,1,0],[0,1,3,3,3,3,3,5,2,4,13,2,13,1,0],[0,1,15,15,2,13,6,5,13,4,2,2,6,1,0],[0,1,2,2,2,6,2,5,3,4,2,6,2,1,0],[0,1,14,2,6,2,2,5,3,12,6,2,2,1,0],[0,1,3,6,2,2,6,5,2,4,2,2,6,1,0],[0,1,6,2,2,2,2,5,2,4,2,2,2,1,0],[0,1,2,2,2,2,2,5,2,4,2,2,8,1,0],[0,1,1,1,1,1,1,5,1,4,1,1,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,4],[2,8]],"wreck":[1,1],"cave":[8,7],"heli":[12,8],"barrier":{"x":9,"y":5,"type":12},"loot":{"4,1":{"wood":2},"3,2":{"wood":2},"6,2":{"wood":2},"8,4":{"wood":1,"vine":1},"8,5":{"wood":1,"vine":1},"2,2":{"wood":2},"4,2":{"wood":2},"5,2":{"wood":2},"2,6":{"wood":2},"2,3":{"vine":2},"3,3":{"vine":2},"10,1":{"stone":1},"10,2":{"stone":1},"12,2":{"stone":1},"5,3":{"stone":1},"8,3":{"stone":1},"6,3":{"herb":1},"12,3":{"herb":1},"5,4":{"herb":1},"11,4":{"herb":1},"4,5":{"herb":1},"10,5":{"herb":1},"3,6":{"herb":1},"6,6":{"herb":1},"12,6":{"herb":1},"2,7":{"herb":1},"2,5":{"cloth":1},"1,1":{"cloth":3,"vine":1},"8,7":{"stone":2,"herb":1}},"objective":"Survive dense hazards and escape the island."},{"id":100,"name":"Helipad Rush 10","time":204,"grid":[[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,1,1,3,1,1,3,15,5,4,13,1,1,1,0],[0,1,2,15,3,3,13,3,5,4,2,8,13,1,0],[0,1,13,3,13,6,14,2,5,4,2,2,6,1,0],[0,1,14,2,6,2,2,6,5,4,6,2,2,1,0],[0,1,3,6,2,2,6,2,2,4,2,2,6,1,0],[0,1,2,2,2,6,2,2,5,4,2,6,2,1,0],[0,1,3,2,2,2,2,2,5,4,2,2,2,1,0],[0,1,3,2,2,2,2,2,5,7,2,2,2,1,0],[0,1,1,1,1,1,1,1,5,4,1,1,1,1,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],"spawns":[[2,2],[2,6]],"wreck":[1,3],"cave":[8,5],"heli":[11,2],"barrier":{"x":9,"y":8,"type":7},"loot":{"3,1":{"wood":2},"6,1":{"wood":2},"5,2":{"wood":2},"4,2":{"wood":2},"7,2":{"wood":2},"3,3":{"wood":2},"2,5":{"wood":2},"2,7":{"wood":2},"2,8":{"wood":2},"7,1":{"vine":2},"3,2":{"vine":2},"10,1":{"stone":1},"6,2":{"stone":1},"12,2":{"stone":1},"2,3":{"stone":1},"4,3":{"stone":1},"5,3":{"herb":1},"12,3":{"herb":1},"4,4":{"herb":1},"7,4":{"herb":1},"10,4":{"herb":1},"3,5":{"herb":1},"6,5":{"herb":1},"12,5":{"herb":1},"5,6":{"herb":1},"11,6":{"herb":1},"6,3":{"cloth":1},"2,4":{"herb":1,"vine":1},"1,3":{"cloth":3,"vine":1},"8,5":{"stone":2,"herb":1}},"objective":"Survive dense hazards and escape the island."}];

const CAMPAIGN_KEY = "lostIslandCampaign_v1";
const CAMPAIGN_SCHEMA = 1;
function loadCampaign() {
  try {
    const raw = localStorage.getItem(CAMPAIGN_KEY);
    if (!raw) return { schema: CAMPAIGN_SCHEMA, unlocked: 1, current: 1, completed: {} };
    const data = JSON.parse(raw);
    if (!data || data.schema !== CAMPAIGN_SCHEMA) return { schema: CAMPAIGN_SCHEMA, unlocked: 1, current: 1, completed: {} };
    const unlocked = Math.max(1, Math.min(100000, data.unlocked | 0 || 1));
    const current = Math.max(1, Math.min(unlocked, data.current | 0 || 1));
    return { schema: CAMPAIGN_SCHEMA, unlocked, current, completed: data.completed && typeof data.completed === "object" ? data.completed : {} };
  } catch (_) {
    return { schema: CAMPAIGN_SCHEMA, unlocked: 1, current: 1, completed: {} };
  }
}
function saveCampaign(data) {
  try { localStorage.setItem(CAMPAIGN_KEY, JSON.stringify(data)); } catch (_) {}
}
function getLevelDef(levelNum) {
  const n = Math.max(1, levelNum | 0);
  if (n <= LEVELS.length) return LEVELS[n - 1];
  return null;
}
function cloneGrid(grid) { return grid.map((row) => row.slice()); }
function cloneLoot(loot) {
  const out = {};
  for (const k in loot) { const v = loot[k]; out[k] = v && typeof v === "object" ? { ...v } : v; }
  return out;
}
function mapFromLevelDef(def) {
  return {
    grid: cloneGrid(def.grid),
    spawns: def.spawns.map((s) => ({ x: s[0], y: s[1] })),
    wreck: { x: def.wreck[0], y: def.wreck[1] },
    cave: { x: def.cave[0], y: def.cave[1] },
    heli: { x: def.heli[0], y: def.heli[1] },
    barrier: { x: def.barrier.x, y: def.barrier.y, type: def.barrier.type },
    loot: cloneLoot(def.loot),
    looted: {},
  };
}
function genEndlessMap(levelNum) {
  // 101+ endless: deterministic generator based on level number, keeps solvable validation.
  const seed = (Math.imul(levelNum | 0, 1103515245) + 12345) >>> 0;
  return genMap(mulberry32(seed));
}

const k = (x, y) => x + "," + y;
const inB = (x, y) => x >= 0 && y >= 0 && x < IW && y < IH;

function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
        a |= 0; a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
function nextSeed(seed) { return (Math.imul(seed, 1664525) + 1013904223) >>> 0; }

function walkable(t, tools) {
    if (t === T.BRIDGE || t === T.OPEN) return true;
    if (t === T.RIVER) return !!(tools && tools.bridge > 0);
    if (t === T.PASS || t === T.GATE || t === T.CLIMB)
        return !!(tools && tools[BARRIER_TOOL[t]] > 0);
    return !(t === T.WATER || t === T.ROCK);
}
function reach(grid, sx, sy, tools) {
    const seen = Array.from({ length: IH }, () => Array(IW).fill(false));
    if (!inB(sx, sy) || !walkable(grid[sy][sx], tools)) return seen;
    seen[sy][sx] = true;
    const q = [[sx, sy]];
    for (let i = 0; i < q.length; i++) {
        const [x, y] = q[i];
        for (const [dx, dy] of DIR4) {
            const nx = x + dx, ny = y + dy;
            if (inB(nx, ny) && !seen[ny][nx] && walkable(grid[ny][nx], tools)) {
                seen[ny][nx] = true; q.push([nx, ny]);
            }
        }
    }
    return seen;
}
function findPath(grid, sx, sy, tx, ty, tools, avoidSwamp) {
    if (!inB(tx, ty) || !walkable(grid[ty][tx], tools)) return null;
    const attempt = (blockSwamp) => {
        if (blockSwamp && grid[ty][tx] === T.SWAMP) blockSwamp = false;
        const prev = Array.from({ length: IH }, () => Array(IW).fill(null));
        const seen = Array.from({ length: IH }, () => Array(IW).fill(false));
        seen[sy][sx] = true;
        const q = [[sx, sy]];
        for (let i = 0; i < q.length; i++) {
            const [x, y] = q[i];
            for (const [dx, dy] of DIR4) {
                const nx = x + dx, ny = y + dy;
                if (!inB(nx, ny) || seen[ny][nx] || !walkable(grid[ny][nx], tools)) continue;
                if (blockSwamp && grid[ny][nx] === T.SWAMP) continue;
                seen[ny][nx] = true; prev[ny][nx] = [x, y];
                if (nx === tx && ny === ty) {
                    const path = [];
                    let cur = [tx, ty];
                    while (cur[0] !== sx || cur[1] !== sy) { path.push(cur); cur = prev[cur[1]][cur[0]]; }
                    return path.reverse();
                }
                q.push([nx, ny]);
            }
        }
        return null;
    };
    if (!avoidSwamp) return attempt(false);
    return attempt(true) || attempt(false);
}
function distField(grid, sx, sy, tools, blockSwamp) {
    const dist = Array.from({ length: IH }, () => Array(IW).fill(-1));
    if (!inB(sx, sy)) return dist;
    dist[sy][sx] = 0;
    const q = [[sx, sy]];
    for (let i = 0; i < q.length; i++) {
        const [x, y] = q[i];
        for (const [dx, dy] of DIR4) {
            const nx = x + dx, ny = y + dy;
            if (!inB(nx, ny) || dist[ny][nx] >= 0 || !walkable(grid[ny][nx], tools)) continue;
            if (blockSwamp && grid[ny][nx] === T.SWAMP) continue;
            dist[ny][nx] = dist[y][x] + 1;
            q.push([nx, ny]);
        }
    }
    return dist;
}

/* ---------------- map generation (validated + fallback) ---------------- */
function genMap(rng) {
    for (let a = 0; a < 120; a++) {
        const m = tryMap(rng);
        if (m && validateMap(m)) return m;
    }
    return fallbackMap();
}
function tryMap(rng) {
    const R = (n) => Math.floor(rng() * n);
    const grid = Array.from({ length: IH }, () => Array(IW).fill(T.WATER));
    for (let y = 1; y < IH - 1; y++)
        for (let x = 1; x < IW - 1; x++)
            grid[y][x] = (y === 1 || y === IH - 2 || x === 1 || x === IW - 2) ? T.BEACH : T.GRASS;
    const rx0 = 5 + R(4);
    const mx = Math.min(IW - 4, rx0 + 3 + R(2));
    const bType = [T.PASS, T.GATE, T.CLIMB][R(3)];
    const bY = 2 + R(IH - 5);
    let rx = rx0, minRx = rx0, maxRx = rx0;
    for (let y = 1; y < IH - 1; y++) {
        if (y > 1 && rng() < 0.45) {
            const nx = rx + (rng() < 0.5 ? -1 : 1);
            if (nx >= 4 && nx <= mx - 3) rx = nx;
        }
        grid[y][rx] = T.RIVER;
        if (rx < minRx) minRx = rx;
        if (rx > maxRx) maxRx = rx;
    }
    let barrier = null;
    for (let y = 1; y < IH - 1; y++) {
        grid[y][mx] = y === bY ? bType : T.ROCK;
        if (y === bY) barrier = { x: mx, y: bY, type: bType };
    }
    const heli = { x: IW - 3, y: rng() < 0.5 ? 2 : IH - 3 };
    if ([T.RIVER, T.ROCK, T.PASS, T.GATE, T.CLIMB].includes(grid[heli.y][heli.x])) return null;
    grid[heli.y][heli.x] = T.HELI;
    const spawns = [{ x: 2, y: 2 + R(3) }, { x: 2, y: 6 + R(3) }];
    spawns.forEach((s) => { grid[s.y][s.x] = T.GRASS; });
    const wreck = { x: 1, y: 1 + R(IH - 2) };
    grid[wreck.y][wreck.x] = T.BEACH;
    const eastX0 = maxRx + 1;
    let cave = null;
    for (let t = 0; t < 120 && !cave; t++) {
        const x = eastX0 + R(Math.max(1, mx - eastX0)), y = 1 + R(IH - 2);
        if (x > 1 && x < IW - 2 && y > 0 && y < IH - 1 && x < mx &&
            (grid[y][x] === T.GRASS || grid[y][x] === T.BEACH)) cave = { x, y };
    }
    if (!cave) return null;
    const loot = {}, looted = {};
    const keySpots = new Set([
        k(spawns[0].x, spawns[0].y), k(spawns[1].x, spawns[1].y),
        k(wreck.x, wreck.y), k(cave.x, cave.y), k(heli.x, heli.y),
    ]);
    const nearSpawn = (x, y, d) => spawns.some((s) => Math.abs(x - s.x) + Math.abs(y - s.y) < d);
    const place = (tile, count, x0, x1, minD, lootFn) => {
        let n = 0, tries = 0;
        while (n < count && tries < 400) {
            tries++;
            const x = x0 + R(Math.max(1, x1 - x0 + 1)), y = 1 + R(IH - 2);
            if (x < 2 || x > IW - 3 || y < 1 || y > IH - 2) continue;
            if (grid[y][x] !== T.GRASS && grid[y][x] !== T.BEACH) continue;
            if (keySpots.has(k(x, y))) continue;
            if (nearSpawn(x, y, minD)) continue;
            grid[y][x] = tile;
            if (lootFn) loot[k(x, y)] = lootFn();
            keySpots.add(k(x, y));
            n++;
        }
        return n;
    };
    const westX1 = Math.max(2, minRx - 1);
    if (place(T.FOREST, 7, 2, westX1, 1, () => ({ wood: 2 })) < 7) return null;
    if (place(T.VINE, 4, 2, westX1, 1, () => ({ vine: 2 })) < 4) return null;
    if (place(T.SCREE, 2, 2, westX1, 1, () => ({ stone: 1 })) < 2) return null;
    if (place(T.FOREST, 3, eastX0, mx - 1, 1, () => ({ wood: 1, vine: 1 })) < 3) return null;
    if (place(T.SCREE, 2, eastX0, mx - 1, 1, () => ({ stone: 1 })) < 2) return null;
    if (place(T.SWAMP, 5, 2, IW - 3, 2, () => ({ herb: 1 })) < 5) return null;
    if (place(T.CRATE, 1, 2, westX1, 1, () => ({ cloth: 1 })) < 1) return null;
    if (place(T.CRATE, 1, eastX0, mx - 1, 1, () => (rng() < 0.5 ? { herb: 1, vine: 1 } : { wood: 2, stone: 1 })) < 1) return null;
    loot[k(wreck.x, wreck.y)] = { cloth: 3, vine: 1 };
    loot[k(cave.x, cave.y)] = bType === T.GATE ? { stone: 2, herb: 1, key: 1 } : { stone: 2, herb: 1 };
    return { grid, spawns, wreck, cave, heli, barrier, loot, looted };
}
function validateMap(m) {
    const { grid, spawns, wreck, cave, heli, barrier, loot } = m;
    if (!barrier || grid[barrier.y][barrier.x] !== barrier.type) return false;
    const sumLoot = (seen, res) => {
        let s = 0;
        for (const key in loot) {
            const [x, y] = key.split(",").map(Number);
            if (seen[y] && seen[y][x] && loot[key][res]) s += loot[key][res];
        }
        return s;
    };
    const noSwamp = grid.map((r) => r.map((t) => (t === T.SWAMP ? T.ROCK : t)));
    for (const s of spawns) {
        const r0 = reach(grid, s.x, s.y, null);
        if (!r0[wreck.y][wreck.x]) return false;
        if (!reach(noSwamp, s.x, s.y, null)[wreck.y][wreck.x]) return false;
        let woodT = 0;
        for (const key in loot) {
            const [x, y] = key.split(",").map(Number);
            if (loot[key].wood && r0[y][x]) woodT++;
        }
        if (woodT < 4) return false;
        if (sumLoot(r0, "vine") < 6) return false;
        if (sumLoot(r0, "cloth") < 2) return false;
        const cands = [];
        for (let y = 1; y < IH - 1; y++)
            for (let x = 1; x < IW - 1; x++)
                if (grid[y][x] === T.RIVER && (r0[y][x - 1] || r0[y][x + 1] || r0[y - 1][x] || r0[y + 1][x]))
                    cands.push({ x, y });
        if (!cands.length) return false;
        for (const c of cands) {
            grid[c.y][c.x] = T.BRIDGE;
            const r1 = reach(grid, s.x, s.y, { bridge: 0, rope: 1, ladder: 1, key: 1 });
            grid[c.y][c.x] = T.RIVER;
            if (!r1[cave.y][cave.x]) return false;
            if (!r1[barrier.y][barrier.x]) return false;
            if (!r1[heli.y][heli.x]) return false;
            if (sumLoot(r1, "stone") < 2) return false;
        }
    }
    return true;
}
function fallbackMap() {
    const grid = Array.from({ length: IH }, (_, y) =>
        Array.from({ length: IW }, (_, x) =>
            (x === 0 || y === 0 || x === IW - 1 || y === IH - 1) ? T.WATER
                : (x === 1 || y === 1 || x === IW - 2 || y === IH - 2) ? T.BEACH : T.GRASS));
    for (let y = 1; y < IH - 1; y++) grid[y][5] = T.RIVER;
    for (let y = 1; y < IH - 1; y++) grid[y][9] = y === 5 ? T.PASS : T.ROCK;
    const heli = { x: 12, y: 2 }; grid[2][12] = T.HELI;
    const spawns = [{ x: 2, y: 3 }, { x: 2, y: 7 }];
    const wreck = { x: 1, y: 5 }, cave = { x: 7, y: 5 };
    const barrier = { x: 9, y: 5, type: T.PASS };
    const loot = {}, looted = {};
    const put = (x, y, t, l) => { grid[y][x] = t; if (l) loot[k(x, y)] = l; };
    [[3, 2], [4, 3], [3, 4], [3, 6], [4, 7], [3, 8], [4, 5]].forEach(([x, y]) => put(x, y, T.FOREST, { wood: 2 }));
    [[2, 2], [2, 8], [3, 5], [4, 4]].forEach(([x, y]) => put(x, y, T.VINE, { vine: 2 }));
    [[2, 4], [2, 6]].forEach(([x, y]) => put(x, y, T.SCREE, { stone: 1 }));
    [[6, 2], [7, 7], [6, 8]].forEach(([x, y]) => put(x, y, T.FOREST, { wood: 1, vine: 1 }));
    [[7, 3], [6, 6]].forEach(([x, y]) => put(x, y, T.SCREE, { stone: 1 }));
    [[4, 6], [6, 4], [7, 8], [11, 6], [12, 7]].forEach(([x, y]) => put(x, y, T.SWAMP, { herb: 1 }));
    put(3, 3, T.CRATE, { cloth: 1 });
    put(11, 3, T.CRATE, { herb: 1, vine: 1 });
    loot[k(1, 5)] = { cloth: 3, vine: 1 };
    loot[k(7, 5)] = { stone: 2, herb: 1 };
    return { grid, spawns, wreck, cave, heli, barrier, loot, looted };
}

/* ---------------- game state ---------------- */
function newGame(seed, opts = {}) {
    const s = seed >>> 0;
    const rng = mulberry32(s);
    const levelNum = opts.levelNum == null ? null : Math.max(1, opts.levelNum | 0);
    const def = levelNum != null ? getLevelDef(levelNum) : null;
    const map = def ? mapFromLevelDef(def) : (levelNum != null && levelNum > LEVELS.length ? genEndlessMap(levelNum) : genMap(rng));
    const timeLimit = def && Number.isFinite(def.time) ? def.time : GAME_SECONDS;
    const seatSwap = rng() < 0.5;
    const first = rng() < 0.5 ? 0 : 1;
    const players = [0, 1].map((i) => ({
        x: map.spawns[i].x, y: map.spawns[i].y,
        hp: MAX_HP, ap: i === first ? AP_TURN : 0,
        inv: { wood: 0, vine: 0, stone: 0, cloth: 0, herb: 0 },
        tools: { bridge: 0, rope: 0, ladder: 0, key: 0, flare: 0 },
        alive: true, escaped: false, god: false,
    }));
    return {
        id: s, seed: s, bot: opts.bot == null ? null : opts.bot,
        levelNum: levelNum != null ? levelNum : null,
        levelName: def ? def.name : (levelNum != null ? "Endless Island " + levelNum : "Random Island"),
        objective: def ? def.objective : "Fire the flare at the helipad.",
        map, players, turn: first, turnCount: 0, timeLeft: timeLimit, timeLimit,
        phase: "playing", winner: null, reason: "", seatSwap,
        cheats: { freezeTime: false, botFreeze: false }, cheated: false, note: null,
    };
}
function note(st, text, to) { st.note = { text, to: to == null ? null : to, id: st.note ? st.note.id + 1 : 1 }; }
function fail(st, actor, text) { note(st, text, actor); return true; }
function turnOk(st, actor) {
    return st.phase === "playing" && st.turn === actor &&
        st.players[actor] && st.players[actor].alive && !st.players[actor].escaped;
}
function passTurn(st) { st.turn = 1 - st.turn; st.turnCount++; st.players[st.turn].ap = AP_TURN; }
function spend(st, actor) {
    const p = st.players[actor];
    p.ap--;
    if (p.ap <= 0 && st.phase === "playing") passTurn(st);
}
function finish(st, winner, reason) { st.phase = "over"; st.winner = winner; st.reason = reason; }
function anyBridge(grid) {
    for (let y = 0; y < IH; y++) for (let x = 0; x < IW; x++) if (grid[y][x] === T.BRIDGE) return true;
    return false;
}
function progress(st, i) {
    const p = st.players[i];
    if (p.escaped) return 1e6;
    if (!p.alive) return -1e6;
    const m = st.map;
    const stage = (anyBridge(m.grid) ? 1 : 0) +
        (m.grid[m.barrier.y][m.barrier.x] === T.OPEN ? 1 : 0) +
        (p.tools.flare > 0 ? 1 : 0);
    return stage * 100 - (Math.abs(p.x - m.heli.x) + Math.abs(p.y - m.heli.y)) + p.hp;
}
function canCraft(p, item) {
    const rec = RECIPES[item];
    if (!rec) return false;
    for (const r in rec) if (p.inv[r] < rec[r]) return false;
    return true;
}

/* ---------------- authoritative reducer (host / local) ---------------- */
function reduce(st, action, actor) {
    if (!st || !action) return false;
    const type = action.type;
    if (type === "tick") {
        if (actor !== "clock" || st.phase !== "playing" || st.cheats.freezeTime) return false;
        st.timeLeft = Math.max(0, st.timeLeft - 1);
        if (st.timeLeft <= 0) {
            const s0 = progress(st, 0), s1 = progress(st, 1);
            finish(st, s0 === s1 ? null : s0 > s1 ? 0 : 1, "Night falls — the rescue window closed.");
        }
        return true;
    }
    if (type === "rematch") {
        const fresh = newGame(nextSeed(st.seed), { bot: st.bot, levelNum: st.levelNum });
        for (const key of Object.keys(st)) delete st[key];
        Object.assign(st, fresh);
        return true;
    }
    if (type === "nextLevel") {
        if (st.levelNum == null) return false;
        const next = (st.levelNum | 0) + 1;
        const fresh = newGame(nextSeed(st.seed + next), { bot: st.bot, levelNum: next });
        for (const key of Object.keys(st)) delete st[key];
        Object.assign(st, fresh);
        return true;
    }
    if (actor !== 0 && actor !== 1) return false;
    const p = st.players[actor];
    if (!p) return false;

    if (type === "cheat") {
        if (st.phase !== "playing") return false;
        const c = action.cheat;
        st.cheated = true;
        if (c === "god") { p.god = !p.god; note(st, "God mode " + (p.god ? "on" : "off") + ".", actor); }
        else if (c === "time") { st.cheats.freezeTime = !st.cheats.freezeTime; note(st, "Time " + (st.cheats.freezeTime ? "frozen" : "flowing") + ".", actor); }
        else if (c === "botfreeze") { st.cheats.botFreeze = !st.cheats.botFreeze; note(st, "Bot " + (st.cheats.botFreeze ? "frozen" : "active") + ".", actor); }
        else if (c === "rich") { RES.forEach((r) => { p.inv[r] += 5; }); note(st, "+5 of every resource.", actor); }
        else if (c === "tools") { TOOLS.forEach((t) => { p.tools[t] += 1; }); note(st, "+1 of every tool.", actor); }
        else if (c === "heal") { p.hp = MAX_HP; note(st, "Fully healed.", actor); }
        else if (c === "teleport") { p.x = st.map.heli.x; p.y = st.map.heli.y; note(st, "Teleported to the helipad.", actor); }
        else if (c === "win") { p.escaped = true; finish(st, actor, "Cheat: instant rescue."); }
        else return false;
        return true;
    }

    if (!turnOk(st, actor)) return false;

    if (type === "move") {
        const dx = action.dx | 0, dy = action.dy | 0;
        if (Math.abs(dx) + Math.abs(dy) !== 1) return false;
        const nx = p.x + dx, ny = p.y + dy;
        if (!inB(nx, ny)) return false;
        let t = st.map.grid[ny][nx];
        if (t === T.RIVER) {
            if (p.tools.bridge > 0) {
                p.tools.bridge--; st.map.grid[ny][nx] = T.BRIDGE; t = T.BRIDGE;
                note(st, "Bridge laid across the river.");
            } else return fail(st, actor, "Deep river — a bridge kit is needed.");
        } else if (BARRIER_TOOL[t]) {
            const tool = BARRIER_TOOL[t];
            if (p.tools[tool] > 0) {
                p.tools[tool]--; st.map.grid[ny][nx] = T.OPEN; t = T.OPEN;
                note(st, tool === "key" ? "The ancient gate swings open."
                    : tool === "rope" ? "Rope fixed — the pass is open."
                        : "Ladder set — the cliff is climbable.");
            } else return fail(st, actor, t === T.PASS ? "A rock chimney — rope is needed."
                : t === T.GATE ? "An ancient gate — its key lies in the cave."
                    : "A sheer cliff — a ladder would help.");
        } else if (!walkable(t, null)) {
            return fail(st, actor, t === T.WATER ? "The sea is too rough to swim." : "Sheer rock — no way through.");
        }
        p.x = nx; p.y = ny;
        if (t === T.SWAMP && !p.god) {
            p.hp--;
            if (p.hp <= 0) { p.hp = 0; p.alive = false; finish(st, 1 - actor, "The swamp claimed a survivor."); return true; }
            note(st, "The swamp saps you. -1 HP", actor);
        }
        spend(st, actor);
        return true;
    }

    if (type === "search") {
        const key = k(p.x, p.y);
        if (p.x === st.map.heli.x && p.y === st.map.heli.y) {
            if (p.tools.flare > 0) {
                p.tools.flare--; p.escaped = true;
                finish(st, actor, "Signal flare fired — the chopper is inbound.");
                return true;
            }
            return fail(st, actor, "The helipad is silent — a signal flare is needed.");
        }
        const loot = st.map.loot[key];
        if (loot) {
            const parts = [];
            for (const r in loot) {
                if (r === "key") p.tools.key += loot[r]; else p.inv[r] += loot[r];
                parts.push("+" + loot[r] + " " + LABEL[r]);
            }
            delete st.map.loot[key];
            st.map.looted[key] = 1;
            note(st, parts.join("  ·  "), actor);
            spend(st, actor);
            return true;
        }
        return fail(st, actor, "Nothing to find here.");
    }

    if (type === "craft") {
        const item = action.item, rec = RECIPES[item];
        if (!rec) return false;
        if (!canCraft(p, item)) return fail(st, actor, "Not enough materials for " + LABEL[item] + ".");
        for (const r in rec) p.inv[r] -= rec[r];
        p.tools[item]++;
        note(st, "Crafted: " + LABEL[item] + ".", actor);
        return true;
    }
    if (type === "use") {
        if (action.item !== "herb") return false;
        if (p.inv.herb <= 0) return fail(st, actor, "No herbs left.");
        if (p.hp >= MAX_HP) return fail(st, actor, "Already at full health.");
        p.inv.herb--; p.hp++;
        note(st, "Herb used. +1 HP", actor);
        return true;
    }
    if (type === "end") { passTurn(st); return true; }
    return false;
}

/* ---------------- bot brain (one action per call) ---------------- */
function nearestLoot(st, p, res) {
    const scan = (dist) => {
        let best = null, bestLen = 1e9;
        for (const key in st.map.loot) {
            const l = st.map.loot[key];
            if (!l[res]) continue;
            const [x, y] = key.split(",").map(Number);
            const d = dist[y][x];
            if (d >= 0 && d < bestLen) { bestLen = d; best = { x, y }; }
        }
        return best;
    };
    return scan(distField(st.map.grid, p.x, p.y, p.tools, true)) ||
        scan(distField(st.map.grid, p.x, p.y, p.tools, false));
}
function riverSpot(st, p) {
    const dist = distField(st.map.grid, p.x, p.y, null, true);
    let best = null, bl = 1e9;
    for (let y = 1; y < IH - 1; y++)
        for (let x = 1; x < IW - 1; x++)
            if (st.map.grid[y][x] === T.RIVER) {
                for (const [dx, dy] of DIR4) {
                    const ax = x + dx, ay = y + dy;
                    if (inB(ax, ay) && dist[ay][ax] >= 0 && dist[ay][ax] < bl) {
                        bl = dist[ay][ax]; best = { x, y };
                    }
                }
            }
    return best;
}
function lootUseful(l, goals, p) {
    if (l.herb && p.hp < MAX_HP) return true;
    for (const g of goals) {
        if (g.tool === "key") { if (l.key) return true; continue; }
        const rec = RECIPES[g.tool];
        for (const r in rec) if (p.inv[r] < rec[r] && l[r]) return true;
    }
    return false;
}
function botStep(st) {
    const b = st.bot;
    if (b == null || st.phase !== "playing" || st.turn !== b) return { type: "end" };
    const p = st.players[b], m = st.map, grid = m.grid;
    if (!p.alive || p.escaped) return { type: "end" };
    if (p.inv.herb > 0 && p.hp <= 2) return { type: "use", item: "herb" };
    const bridgeBuilt = anyBridge(grid);
    const barrierOpen = grid[m.barrier.y][m.barrier.x] === T.OPEN;
    const bTool = BARRIER_TOOL[m.barrier.type];
    const goals = [];
    if (!bridgeBuilt && p.tools.bridge <= 0) goals.push({ tool: "bridge" });
    if (!barrierOpen && p.tools[bTool] <= 0) goals.push({ tool: bTool });
    if (p.tools.flare <= 0) goals.push({ tool: "flare" });
    for (const g of goals)
        if (g.tool !== "key" && canCraft(p, g.tool)) return { type: "craft", item: g.tool };
    if (p.x === m.heli.x && p.y === m.heli.y && p.tools.flare > 0) return { type: "search" };
    const here = m.loot[k(p.x, p.y)];
    if (here && lootUseful(here, goals, p)) return { type: "search" };
    const plan = [];
    if (!bridgeBuilt) plan.push(p.tools.bridge > 0 ? { act: "river" } : { gather: "bridge" });
    if (!barrierOpen) plan.push(p.tools[bTool] > 0 ? { act: "barrier" } : { gather: bTool });
    plan.push(p.tools.flare > 0 ? { act: "heli" } : { gather: "flare" });
    let target = null;
    for (const step of plan) {
        if (step.act === "river") { target = riverSpot(st, p); if (target) break; continue; }
        if (step.act === "barrier") { target = { x: m.barrier.x, y: m.barrier.y }; break; }
        if (step.act === "heli") { target = { x: m.heli.x, y: m.heli.y }; break; }
        if (step.gather === "key") {
            const cl = m.loot[k(m.cave.x, m.cave.y)];
            if (cl && cl.key) { target = { x: m.cave.x, y: m.cave.y }; break; }
            return { type: "end" };
        }
        const rec = RECIPES[step.gather];
        for (const r in rec)
            if (p.inv[r] < rec[r]) { target = nearestLoot(st, p, r); if (target) break; }
        if (target) break;
    }
    if (!target) return { type: "end" };
    if (p.x === target.x && p.y === target.y) return { type: "search" };
    const path = findPath(grid, p.x, p.y, target.x, target.y, p.tools, true);
    if (!path || !path.length) return { type: "end" };
    return { type: "move", dx: path[0][0] - p.x, dy: path[0][1] - p.y };
}

/* ================================================================== */
/* Mount: rendering, input, timers, room sync                          */
/* ================================================================== */
const ICONS = {
    wood: '<rect x="3" y="12" width="14" height="8" rx="4"/><path d="M17 12a4 4 0 0 1 0 8"/><path d="M7 16h6"/>',
    vine: '<path d="M7 21c0-9 10-9 10-18"/><path d="M7 13c4 0 6 2 6 6"/>',
    stone: '<path d="M8 19l-4-6 4-7 8-1 4 7-3 7z"/>',
    cloth: '<path d="M6 4h12v16l-3-2.5-3 2.5-3-2.5L6 20z"/>',
    herb: '<path d="M12 21C7 16 7 8 12 3c5 5 5 13 0 18z"/><path d="M12 9v8"/>',
    bridge: '<path d="M3 9h18M3 15h18M7 9v6M12 9v6M17 9v6"/>',
    rope: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.5"/>',
    ladder: '<path d="M8 3v18M16 3v18M8 8h8M8 13h8M8 18h8"/>',
    key: '<circle cx="8" cy="12" r="4"/><path d="M12 12h9M17 12v4M21 12v3"/>',
    flare: '<path d="M12 3l3 7-3 11-3-11z"/><path d="M5 8l4 2M19 8l-4 2"/>',
};
function ico(name, s = 14) {
    return '<svg viewBox="0 0 24 24" width="' + s + '" height="' + s + '" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICONS[name] + "</svg>";
}
const COL = {
    [T.WATER]: "var(--li-t-water)", [T.BEACH]: "var(--li-t-beach)", [T.GRASS]: "var(--li-t-grass)", [T.FOREST]: "var(--li-t-forest)",
    [T.ROCK]: "var(--li-t-rock)", [T.RIVER]: "var(--li-t-river)", [T.SWAMP]: "var(--li-t-swamp)", [T.PASS]: "var(--li-t-pass)",
    [T.HELI]: "var(--li-t-heli)", [T.BRIDGE]: "var(--li-t-bridge)", [T.OPEN]: "var(--li-t-open)", [T.GATE]: "var(--li-t-gate)",
    [T.CLIMB]: "var(--li-t-climb)", [T.SCREE]: "var(--li-t-scree)", [T.CRATE]: "var(--li-t-crate)", [T.VINE]: "var(--li-t-vine)",
};
function glyph(t, px, py, x, y) {
    const cx = px + TS / 2, cy = py + TS / 2;
    switch (t) {
        case T.FOREST: return '<circle cx="' + cx + '" cy="' + (cy - 3) + '" r="6.5" fill="var(--li-g-forest-leaf)"/><rect x="' + (cx - 1.5) + '" y="' + (cy + 2) + '" width="3" height="6" rx="1.5" fill="var(--li-g-forest-trunk)"/>';
        case T.VINE: return '<path d="M' + (cx - 6) + ' ' + (cy + 7) + ' q0 -9 6 -9 q6 0 6 -6" fill="none" stroke="var(--li-g-vine)" stroke-width="2" stroke-linecap="round"/>';
        case T.SCREE: return '<circle cx="' + (cx - 5) + '" cy="' + (cy + 3) + '" r="2.4" fill="var(--li-g-scree-a)"/><circle cx="' + (cx + 4) + '" cy="' + (cy + 5) + '" r="1.8" fill="var(--li-g-scree-a)"/><circle cx="' + (cx + 1) + '" cy="' + (cy - 4) + '" r="2" fill="var(--li-g-scree-b)"/>';
        case T.SWAMP: return '<path d="M' + (cx - 8) + ' ' + (cy - 1) + ' q4 -3 8 0 q4 3 8 0 M' + (cx - 8) + ' ' + (cy + 5) + ' q4 -3 8 0 q4 3 8 0" fill="none" stroke="var(--li-g-swamp)" stroke-width="1.8" stroke-linecap="round"/>';
        case T.ROCK: return '<path d="M' + (cx - 8) + ' ' + (cy + 7) + ' l5 -9 l4 4 l4 -7 l5 12 z" fill="var(--li-g-rock-fill)" stroke="var(--li-g-rock-stroke)" stroke-width="1.2"/>';
        case T.RIVER: return '<path d="M' + (cx - 9) + ' ' + cy + ' q4.5 -4 9 0 q4.5 4 9 0" fill="none" stroke="var(--li-g-river)" stroke-width="1.8" stroke-linecap="round"/>';
        case T.WATER: return (x + y) % 3 === 0 ? '<path d="M' + (cx - 8) + ' ' + cy + ' q4 -3.5 8 0 q4 3.5 8 0" fill="none" stroke="var(--li-g-water)" stroke-width="1.5" stroke-linecap="round"/>' : "";
        case T.PASS: return '<path d="M' + (cx - 7) + ' ' + (cy + 8) + ' l6 -8 l-4 -4 l7 -9" fill="none" stroke="var(--li-g-pass)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>';
        case T.GATE: return '<path d="M' + (cx - 7) + ' ' + (cy + 8) + ' v-8 a7 7 0 0 1 14 0 v8" fill="none" stroke="var(--li-g-gate)" stroke-width="2.2" stroke-linecap="round"/>';
        case T.CLIMB: return '<path d="M' + (cx - 5) + ' ' + (cy - 8) + ' v16 M' + (cx + 5) + ' ' + (cy - 8) + ' v16 M' + (cx - 5) + ' ' + (cy - 3) + ' h10 M' + (cx - 5) + ' ' + (cy + 3) + ' h10" fill="none" stroke="var(--li-g-climb)" stroke-width="2" stroke-linecap="round"/>';
        case T.HELI: return '<circle cx="' + cx + '" cy="' + cy + '" r="11" fill="none" stroke="var(--li-g-heli)" stroke-width="1.6"/><text x="' + cx + '" y="' + (cy + 4.5) + '" text-anchor="middle" font-size="12" font-weight="700" fill="var(--li-g-heli-text)" font-family="inherit">H</text>';
        case T.BRIDGE: return [0, 1, 2].map((i) => '<rect x="' + (px + 6) + '" y="' + (py + 8 + i * 8) + '" width="' + (TS - 12) + '" height="4.5" rx="2" fill="var(--li-g-bridge)"/>').join("");
        case T.OPEN: return '<path d="M' + (cx - 8) + ' ' + cy + ' h16" stroke="var(--li-g-open)" stroke-width="2.4" stroke-dasharray="3 3" stroke-linecap="round"/>';
        case T.CRATE: return '<rect x="' + (cx - 6.5) + '" y="' + (cy - 6.5) + '" width="13" height="13" rx="2" fill="none" stroke="var(--li-g-crate)" stroke-width="1.8"/><path d="M' + (cx - 6.5) + ' ' + cy + ' h13 M' + cx + ' ' + (cy - 6.5) + ' v13" stroke="var(--li-g-crate)" stroke-width="1.2"/>';
        default: return "";
    }
}

export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"lost-island"), GAME_CSS);
    const { mode = "ai", room = null, playerName = "Player", onExit = () => { } } = context;
    const online = mode === "room" && Boolean(room);
    const playerIndex = online && !room.isHost ? 1 : 0;
    let roomData = room?.room || null;
    let state = null;
    let destroyed = false;
    let clockTimer = 0, botTimer = 0, walkTimer = 0, toastTimer = 0;
    let walkTarget = null, walkStuck = 0, lastWalkFrom = "";
    let lastNoteId = 0, lastGameId = null;
    const ui = { craft: false, bag: false, cheat: false, pause: false, help: false };
    let pauseAt = 0, pauseShift = 0, lastTickAt = 0;

    // Show How to play first when entering the game.
    ui.help = true;

    const SEAT = ["#3b82f6", "#f59e0b"];
    const oppName = () => (online ? "Rival" : "Bot");
    const mySeat = () => (online && state && state.seatSwap ? 1 - playerIndex : playerIndex);
    const myTurn = () => !!state && state.phase === "playing" && state.turn === mySeat() &&
        state.players[mySeat()].alive && !state.players[mySeat()].escaped;
    const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

    const shell = createGameShell(root, {
      prefix: "li",
      boardClass: "li-board",
      category: context.category || META.category,
      hud: {
        hiddenChips: ["score", "hp", "items"],
        keys: { time: "timer", level: "level" },
      },
      info: [
        { raw: '<span class="gui-chip li-status"><i class="li-dot" data-dot></i><b data-status>Ready</b></span>' },
        { raw: '<span class="gui-chip" data-hud="level">LEVEL <b data-level>1</b></span>' },
        { raw: '<span class="gui-chip" data-hud="turn">TURN <b data-turn>0</b></span>' },
        { raw: '<div class="li-players" data-players></div>' },
      ],
      controls: [
        { label: "Search", icon: "flare", attrs: ' data-act="search"' },
        { label: "End turn", icon: "next", attrs: ' data-act="end"' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          const svg = mk("svg", {
            class: "li-svg", "data-svg": "", viewBox: "0 0 570 418",
            preserveAspectRatio: "xMidYMid meet", role: "img", "aria-label": "Island map",
          }, board);
          mk("div", { class: "li-toast", "data-toast": "", hidden: "" }, board);
          mk("div", { class: "li-bar", "data-bar": "" }, board);
          return { svg };
        },
      },
      overlays: {
        craft: {
          title: "Craft",
          closeLabel: "Close", closeAction: "close",
          body: '<div data-craftlist></div>',
        },
        bag: {
          title: "Backpack",
          closeLabel: "Close", closeAction: "close",
          body: '<div data-baglist></div>',
        },
        cheat: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "cheat-close",
          toggles: [{ key: "cheat", value: "god", label: "God mode (you)", attrs: ' data-role="toggle"' }, { key: "cheat", value: "time", label: "Freeze time", attrs: ' data-role="toggle"' }, { key: "cheat", value: "botfreeze", label: "Freeze bot", attrs: ' data-role="toggle"' }],
          cardActions: [{ key: "cheat", value: "rich", label: "+5 all resources", attrs: ' data-role="action"' }, { key: "cheat", value: "tools", label: "+1 all tools", attrs: ' data-role="action"' }, { key: "cheat", value: "heal", label: "Full heal", attrs: ' data-role="action"' }, { key: "cheat", value: "teleport", label: "Teleport to helipad", attrs: ' data-role="action"' }, { key: "cheat", value: "win", label: "Instant win", attrs: ' data-role="action"' }, { key: "cheat", value: "newmap", label: "New island", attrs: ' data-role="action"' }],
        },
        pause: { title: "Paused", primary: "Resume", primaryAction: "resume" },
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Goal", items: [
              "Gather resources, craft a bridge and the right barrier tool, cross to the helipad and fire a flare before your rival.",
              "You have 300 seconds and 3 action points per turn. Swamps cost 1 HP each step.",
            ] },
            { title: "Desktop", items: [
              '<span class="gui-kbd">W A S D</span> / arrows - move one tile (a click on a far tile auto-walks there)',
              '<span class="gui-kbd">Space</span> or click your survivor - search / use / fire the flare',
              '<span class="gui-kbd">E</span> end turn · <span class="gui-kbd">Q</span> use herb · <span class="gui-kbd">K</span> craft · <span class="gui-kbd">B</span> bag',
              '<span class="gui-kbd">H</span> help · <span class="gui-kbd">C</span> cheats · <span class="gui-kbd">P</span> pause · <span class="gui-kbd">R</span> restart',
            ] },
            { title: "Mobile", items: [
              "Tap a tile to walk, tap your survivor or press Search to interact.",
              "Use the D-pad below the map, plus the Search / End turn buttons.",
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
        over: {
          title: '<span data-overtitle></span>',
          body: '<p data-oversub></p>',
          primary: "Play again", primaryAction: "rematch",
          primaryAttrs: ' data-act="rematch"',
        },
      },
      pad: { dpad: true },
    });

    const $ = (s) => root.querySelector(s);
    const svgEl = $("[data-svg]"), playersEl = $("[data-players]"), barEl = $("[data-bar]"),
        timerEl = $("[data-hud='timer']"), statusEl = $("[data-status]"), dotEl = $("[data-dot]"),
        turnEl = $("[data-turn]"), levelEl = $("[data-level]"), toastEl = $("[data-toast]"),
        craftList = $("[data-craftlist]"), bagList = $("[data-baglist]"),
        pauseBtn = $("[data-pause]"),
        ovCraft = $('[data-ov="craft"]'), ovBag = $('[data-ov="bag"]'),
        ovCheat = $('[data-ov="cheat"]'), ovPause = $('[data-ov="pause"]'),
        ovHelp = $('[data-ov="help"]'), ovOver = $('[data-ov="over"]'),
        overTitle = $("[data-overtitle]"), overSub = $("[data-oversub]");

    function toast(text) {
        toastEl.textContent = text;
        toastEl.removeAttribute("hidden");
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => toastEl.setAttribute("hidden", ""), 2400);
    }

    function wreckMark(w) {
        const px = w.x * TS, py = w.y * TS;
        return '<path d="M' + (px + 6) + ' ' + (py + 22) + ' h26 l-5 8 h-16 z" fill="#d9c8a8" stroke="#a08b66" stroke-width="1.4"/>' +
            '<path d="M' + (px + 19) + ' ' + (py + 22) + ' v-11 l8 11" fill="#f8fafc" stroke="#a08b66" stroke-width="1.2"/>';
    }
    function caveMark(c) {
        const px = c.x * TS, py = c.y * TS;
        return '<path d="M' + (px + 8) + ' ' + (py + 27) + ' a11 9 0 0 1 22 0 z" fill="#94a3b8" opacity="0.85"/>' +
            '<path d="M' + (px + 13) + ' ' + (py + 27) + ' a6 5.5 0 0 1 12 0 z" fill="#475569"/>';
    }
    function boardSVG() {
        const m = state.map, g = m.grid;
        let s = "";
        for (let y = 0; y < IH; y++)
            for (let x = 0; x < IW; x++) {
                const t = g[y][x], px = x * TS, py = y * TS;
                s += '<g data-tile="' + x + "," + y + '"><rect x="' + (px + 1) + '" y="' + (py + 1) +
                    '" width="' + (TS - 2) + '" height="' + (TS - 2) + '" rx="5" fill="' + COL[t] + '"/>' + glyph(t, px, py, x, y);
                if (m.loot[k(x, y)]) s += '<circle cx="' + (px + TS - 7) + '" cy="' + (py + TS - 7) + '" r="2.2" fill="#94a3b8"/>';
                s += "</g>";
            }
        s += '<g pointer-events="none">' + wreckMark(m.wreck) + caveMark(m.cave) + "</g>";
        s += '<g pointer-events="none">';
        const same = state.players[0].x === state.players[1].x && state.players[0].y === state.players[1].y;
        for (let i = 0; i < 2; i++) {
            const p = state.players[i];
            const cx = p.x * TS + TS / 2 + (same ? (i ? 6 : -6) : 0), cy = p.y * TS + TS / 2;
            const op = p.alive ? 1 : 0.3;
            if (state.phase === "playing" && state.turn === i)
                s += '<circle cx="' + cx + '" cy="' + cy + '" r="13" fill="none" stroke="' + SEAT[i] + '" stroke-opacity="0.35" stroke-width="2"/>';
            s += '<circle cx="' + cx + '" cy="' + cy + '" r="8.5" fill="' + SEAT[i] + '" stroke="#fff" stroke-width="2.5" opacity="' + op + '"/>';
        }
        s += "</g>";
        return s;
    }

    function cardHTML(seat, mine) {
        const p = state.players[seat];
        const active = state.phase === "playing" && state.turn === seat;
        const label = (mine ? "You" : oppName()) + (online ? " · P" + (seat + 1) : "");
        let hearts = "";
        for (let i = 0; i < MAX_HP; i++) hearts += '<i class="li-heart' + (i < p.hp ? " on" : "") + '"></i>';
        let ap = "";
        if (active) for (let i = 0; i < AP_TURN; i++) ap += '<i class="li-pip' + (i < p.ap ? " on" : "") + '"></i>';
        const tools = TOOLS.map((t) =>
            '<span class="li-tool' + (p.tools[t] > 0 ? " have" : "") + '" title="' + LABEL[t] + '">' +
            ico(t, 12) + (p.tools[t] > 0 ? "<b>" + p.tools[t] + "</b>" : "") + "</span>").join("");
        return '<div class="li-pcard' + (active ? " on" : "") + (p.alive ? "" : " dead") + '"' +
            (mine ? ' title="' + esc(playerName) + '"' : "") + '><span class="li-pdot" style="background:' + SEAT[seat] +
            '"></span><span class="li-pname">' + esc(label) + '</span><span class="li-hearts">' + hearts +
            '</span><span class="li-ap">' + ap + '</span><span class="li-tools">' + tools + "</span></div>";
    }
    function barHTML() {
        const p = state.players[mySeat()];
        const slots = RES.map((r) =>
            '<button type="button" class="li-slot' + (r === "herb" && p.inv.herb > 0 && myTurn() ? " use" : "") +
            '" data-res="' + r + '" title="' + LABEL[r] + (r === "herb" ? " — use to heal" : "") + '">' +
            ico(r, 15) + "<b>" + p.inv[r] + "</b></button>").join("");
        return slots + '<span class="li-barsp"></span>' +
            '<button type="button" class="gui-btn gui-btn-small" data-act="craft-open">' + ico("bridge", 13) + " Craft</button>" +
            '<button type="button" class="gui-btn gui-btn-small" data-act="bag-open">' + ico("cloth", 13) + " Bag</button>";
    }
    const blockingModal = () => ui.help || ui.pause || ui.cheat;
    const gameNow = () => Date.now() - pauseShift;

    function syncHudButtons() {
        if (!pauseBtn) return;
        const label = pauseBtn.querySelector(".gui-btn-label");
        if (label) label.textContent = ui.pause ? "Resume" : "Pause";
        pauseBtn.setAttribute("aria-label", ui.pause ? "Resume" : "Pause");
        const icon = pauseBtn.querySelector("svg");
        if (icon) icon.outerHTML = iconSVG(ui.pause ? "play" : "pause", { size: 14 });
        pauseBtn.title = ui.pause ? "Resume (P)" : "Pause (P)";
    }

    function toggleHelp(on) {
        ui.help = typeof on === "boolean" ? on : !ui.help;
        if (ui.help) { ui.cheat = false; ui.pause = false; stopTimers(); }
        else if (!ui.pause) startTimers();
        syncHudButtons();
        render();
    }

    function togglePause(on) {
        if (!state || state.phase !== "playing") return;
        const next = typeof on === "boolean" ? on : !ui.pause;
        if (next === ui.pause) return;
        ui.pause = next;
        ui.craft = ui.bag = ui.cheat = false;
        ui.help = false;
        if (ui.pause) { pauseAt = gameNow(); stopTimers(); }
        else { pauseShift += Math.max(0, gameNow() - pauseAt); startTimers(); }
        syncHudButtons();
        render();
    }

    function stopTimers() {
        clearInterval(clockTimer); clockTimer = 0;
        clearTimeout(botTimer); botTimer = 0;
        clearTimeout(walkTimer); walkTimer = 0;
    }

    function startTimers() {
        if (destroyed || !state || ui.pause || ui.help || state.phase !== "playing") return;
        if (!clockTimer) {
            lastTickAt = gameNow();
            clockTimer = setInterval(() => {
                if (destroyed || !state || state.phase !== "playing" || ui.pause || ui.help) return;
                if (online && !room.isHost) return;
                const now = gameNow();
                if (now - lastTickAt < 900) return;
                lastTickAt = now;
                reduce(state, { type: "tick" }, "clock");
                publish();
            }, 1000);
        }
        queueBot();
    }

    function renderOverlays() {
        const p = state.players[mySeat()];
        const playing = state.phase === "playing";
        craftList.innerHTML = Object.keys(RECIPES).map((item) => {
            const rec = RECIPES[item];
            const costs = Object.keys(rec).map((r) =>
                '<span class="li-cost' + (p.inv[r] >= rec[r] ? " ok" : "") + '">' + LABEL[r] + " " + p.inv[r] + "/" + rec[r] + "</span>").join("");
            const ok = myTurn() && canCraft(p, item);
            return '<div class="li-row"><span class="li-rowico">' + ico(item, 16) + '</span><span class="li-rowname">' +
                LABEL[item] + '</span><span class="li-costs">' + costs + '</span><button type="button" class="gui-btn gui-btn-small gui-primary" data-craft="' +
                item + '"' + (ok ? "" : " disabled") + ">Craft</button></div>";
        }).join("");
        bagList.innerHTML = RES.concat(TOOLS).map((it) => {
            const cnt = RES.includes(it) ? p.inv[it] : p.tools[it];
            const use = it === "herb" && cnt > 0 && myTurn() && p.hp < MAX_HP;
            return '<div class="li-row"><span class="li-rowico">' + ico(it, 16) + '</span><span class="li-rowname">' +
                LABEL[it] + '</span><span class="li-count">&times;' + cnt + "</span>" +
                (it === "herb" ? '<button type="button" class="gui-btn gui-btn-small" data-act="use-herb"' + (use ? "" : " disabled") + ">Use</button>" : "") +
                "</div>";
        }).join("");
        root.querySelectorAll("[data-cheat]").forEach((b) => {
            const id = b.dataset.cheat;
            let on = false;
            if (id === "god") on = Boolean(p.god);
            else if (id === "time") on = Boolean(state.cheats.freezeTime);
            else if (id === "botfreeze") {
                on = Boolean(state.cheats.botFreeze);
                b.hidden = state.bot == null;
            }
            b.disabled = !playing;
            b.classList.toggle("on", on);
            if (b.dataset.role === "toggle") {
                b.setAttribute("aria-pressed", String(on));
                const em = b.querySelector("em");
                if (em) em.textContent = on ? "ON" : "OFF";
            }
        });
        const show = (el, on) => on ? el.removeAttribute("hidden") : el.setAttribute("hidden", "");
        show(ovCraft, ui.craft && !blockingModal());
        show(ovBag, ui.bag && !blockingModal());
        show(ovCheat, ui.cheat && !ui.help && !ui.pause);
        show(ovPause, ui.pause && !ui.help && !ui.cheat);
        show(ovHelp, ui.help);
    }

    function render() {
        if (destroyed) return;
        if (!state) {
            svgEl.innerHTML = '<text x="285" y="209" text-anchor="middle" font-size="14" fill="#64748b">Waiting for host…</text>';
            statusEl.textContent = "Waiting";
            return;
        }
        if (state.id !== lastGameId) {
            lastGameId = state.id;
            lastNoteId = state.note ? state.note.id : 0;
            walkTarget = null;
            savedWinId = null;
            ui.craft = ui.bag = ui.cheat = ui.pause = false;
            syncHudButtons();
            if (campaign && state.levelNum != null) { campaign.current = state.levelNum; saveCampaign(campaign); }
            const seatTxt = online ? "You are P" + (mySeat() + 1) + " - " : "";
            const lvlTxt = state.levelNum != null ? "Level " + state.levelNum + ": " + (state.levelName || "Island") + " - " : "";
            toast(seatTxt + lvlTxt + (state.turn === mySeat() ? "You move first" : oppName() + " moves first"));
        }
        const tl = Math.max(0, Math.ceil(state.timeLeft));
        timerEl.textContent = String(Math.floor(tl / 60)).padStart(2, "0") + ":" + String(tl % 60).padStart(2, "0");
        if (levelEl) levelEl.textContent = state.levelNum != null ? String(state.levelNum) : "-";
        turnEl.textContent = String(state.turnCount);
        if (state.phase === "over") { statusEl.textContent = "Game over"; dotEl.className = "li-dot"; }
        else if (ui.pause) { statusEl.textContent = "Paused"; dotEl.className = "li-dot busy"; }
        else if (myTurn()) { statusEl.textContent = "Your turn · " + state.players[mySeat()].ap + " AP"; dotEl.className = "li-dot on"; }
        else { statusEl.textContent = oppName() + (online ? "'s turn" : " is thinking"); dotEl.className = "li-dot busy"; }
        playersEl.innerHTML = [mySeat(), 1 - mySeat()].map((seat, i) => cardHTML(seat, i === 0)).join("");
        svgEl.innerHTML = boardSVG();
        barEl.innerHTML = barHTML();
        renderOverlays();
        if (state.phase === "over") {
            const w = state.winner;
            const won = w === mySeat();
            overTitle.textContent = w == null ? "Draw" : won ? "You win" : oppName() + " wins";
            overTitle.className = "li-overtitle " + (w == null ? "draw" : won ? "win" : "lose");
            const lvl = state.levelNum != null ? "Level " + state.levelNum + (state.levelName ? " - " + state.levelName : "") + ". " : "";
            overSub.textContent = lvl + state.reason + (state.cheated ? " - cheats used" : "");
            if (won && campaign && state.levelNum != null && savedWinId !== state.id) {
                const n = state.levelNum | 0;
                campaign.completed[n] = true;
                if (n >= campaign.unlocked) campaign.unlocked = Math.min(100000, n + 1);
                campaign.current = Math.min(campaign.unlocked, n + 1);
                saveCampaign(campaign);
                savedWinId = state.id;
            }
            const overBtn = ovOver.querySelector('[data-act="rematch"], [data-act="nextLevel"]');
            if (overBtn) {
                if (won && state.levelNum != null) {
                    overBtn.dataset.act = "nextLevel";
                    overBtn.textContent = state.levelNum >= 100 ? "Next Endless" : "Next Level";
                } else {
                    overBtn.dataset.act = "rematch";
                    overBtn.textContent = "Play again";
                }
            }
            ovOver.hidden = blockingModal();
            walkTarget = null;
        } else ovOver.setAttribute("hidden", "");
        if (state.note && state.note.id !== lastNoteId) {
            lastNoteId = state.note.id;
            if (state.note.to == null || state.note.to === mySeat()) toast(state.note.text);
        }
        clearTimeout(walkTimer);
        if (walkTarget && !ui.pause && !ui.help && myTurn() && state.players[mySeat()].ap > 0)
            walkTimer = setTimeout(stepWalk, 200);
        else if (walkTarget && (!myTurn() || state.phase !== "playing")) walkTarget = null;
        startTimers();
    }

    function publish() {
        render();
        if (online && room.isHost) room.publishState(state).catch(console.warn);
    }
    function applyAction(action, actor) {
        if (!state || destroyed) return;
        const changed = reduce(state, action, actor);
        if (changed) publish();
    }
    function submitAction(action) {
        if (online && !room.isHost) { room.sendAction(action).catch(console.warn); return; }
        applyAction(action, mySeat());
    }

    function stepWalk() {
        if (!walkTarget || !myTurn()) { walkTarget = null; return; }
        const p = state.players[mySeat()];
        if (p.ap <= 0) { walkTarget = null; return; }
        if (p.x === walkTarget.x && p.y === walkTarget.y) { walkTarget = null; return; }
        const path = findPath(state.map.grid, p.x, p.y, walkTarget.x, walkTarget.y, p.tools, true);
        if (!path || !path.length) { toast("No clear path."); walkTarget = null; return; }
        const from = k(p.x, p.y);
        if (from === lastWalkFrom) { walkStuck++; if (walkStuck >= 2) { walkTarget = null; toast("Path blocked."); return; } }
        else { walkStuck = 0; lastWalkFrom = from; }
        submitAction({ type: "move", dx: path[0][0] - p.x, dy: path[0][1] - p.y });
    }

    function queueBot() {
        clearTimeout(botTimer);
        if (destroyed || online || !state || state.bot == null || state.phase !== "playing" || state.turn !== state.bot) return;
        botTimer = setTimeout(() => {
            if (destroyed || !state || state.phase !== "playing" || state.turn !== state.bot) return;
            let act = state.cheats.botFreeze ? { type: "end" } : botStep(state);
            if (act.type === "move") {
                const p = state.players[state.bot];
                const nx = p.x + act.dx, ny = p.y + act.dy;
                if (!inB(nx, ny) || !walkable(state.map.grid[ny][nx], p.tools)) act = { type: "end" };
            }
            applyAction(act, state.bot);
        }, 520);
    }

    const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
    const KEYS = {
        ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right",
        w: "up", s: "down", a: "left", d: "right", W: "up", S: "down", A: "left", D: "right",
    };
    function doSearch() {
        if (!myTurn()) { toast("Not your turn"); return; }
        walkTarget = null;
        submitAction({ type: "search" });
    }
    function handleClick(event) {
        const t = event.target;
        if (!t || !t.closest) return;
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-close]")) { ui.craft = ui.bag = ui.cheat = false; render(); return; }
        if (t.closest("[data-cheat-close]")) { ui.cheat = false; render(); return; }
        if (t.closest("[data-cheats]")) {
            if (ui.help || ui.pause) return;
            ui.cheat = !ui.cheat; ui.craft = ui.bag = false;
            render(); return;
        }
        if (t.closest("[data-pause]")) { togglePause(); return; }
        if (t.closest("[data-restart]")) {
            if (state && state.phase !== "playing" && !blockingModal()) submitAction({ type: "rematch" });
            else if (state && state.phase === "playing") { togglePause(false); toggleHelp(false); submitAction({ type: "rematch" }); }
            return;
        }
        const actB = t.closest("[data-act]");
        if (actB) {
            const a = actB.dataset.act;
            if (a === "rematch") { submitAction({ type: "rematch" }); return; }
            if (a === "nextLevel") { submitAction({ type: "nextLevel" }); return; }
            if (a === "resume") { togglePause(false); return; }
            if (a === "craft-open" || a === "bag-open" || a === "cheat-open") {
                if (blockingModal()) return;
                ui.craft = a === "craft-open" && !ui.craft;
                ui.bag = a === "bag-open" && !ui.bag;
                ui.cheat = a === "cheat-open" && !ui.cheat;
                render(); return;
            }
            if (a === "close") { ui.craft = ui.bag = ui.cheat = false; render(); return; }
            if (blockingModal()) return;
            if (a === "search") { doSearch(); return; }
            if (a === "end") { if (myTurn()) { walkTarget = null; submitAction({ type: "end" }); } else toast("Not your turn"); return; }
            if (a === "use-herb") { if (myTurn()) submitAction({ type: "use", item: "herb" }); return; }
            return;
        }
        const cheatBtnEl = t.closest("[data-cheat]");
        if (cheatBtnEl) {
            const c = cheatBtnEl.dataset.cheat;
            if (c === "newmap") submitAction({ type: "rematch" });
            else submitAction({ type: "cheat", cheat: c });
            return;
        }
        if (blockingModal()) return;
        const craftB = t.closest("[data-craft]");
        if (craftB) { submitAction({ type: "craft", item: craftB.dataset.craft }); return; }
        const resB = t.closest("[data-res]");
        if (resB) {
            const r = resB.dataset.res;
            if (r === "herb") { if (myTurn()) submitAction({ type: "use", item: "herb" }); else toast("Not your turn"); }
            else { ui.bag = true; ui.craft = ui.cheat = false; render(); }
            return;
        }
        const tile = t.closest("[data-tile]");
        if (tile) {
            if (!state || state.phase !== "playing") return;
            if (!myTurn()) { toast("Not your turn"); return; }
            const [x, y] = tile.dataset.tile.split(",").map(Number);
            const p = state.players[mySeat()];
            if (x === p.x && y === p.y) { doSearch(); return; }
            if (Math.abs(x - p.x) + Math.abs(y - p.y) === 1) {
                walkTarget = null;
                submitAction({ type: "move", dx: x - p.x, dy: y - p.y });
                return;
            }
            walkTarget = { x, y }; walkStuck = 0; lastWalkFrom = "";
            render();
            return;
        }
    }
    function onKey(e) {
        if (destroyed || !state) return;
        const tag = (e.target && e.target.tagName) || "";
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
        const key = e.key;
        /* priority: help -> cheats -> pause / escape -> game actions */
        if (key === "h" || key === "H") { e.preventDefault(); toggleHelp(); return; }
        if (ui.help) {
            if (key === "Escape" || key === "Enter" || key === " " || key === "Spacebar") { e.preventDefault(); toggleHelp(false); }
            return;
        }
        if (key === "c" || key === "C") {
            e.preventDefault();
            if (!ui.pause) { ui.cheat = !ui.cheat; ui.craft = ui.bag = false; render(); }
            return;
        }
        if (ui.cheat) { if (key === "Escape") { e.preventDefault(); ui.cheat = false; render(); } return; }
        if (key === "p" || key === "P") { e.preventDefault(); togglePause(); return; }
        if (key === "Escape") {
            e.preventDefault();
            if (ui.craft || ui.bag) { ui.craft = ui.bag = false; render(); }
            else togglePause();
            return;
        }
        if (key === "r" || key === "R") {
            e.preventDefault();
            togglePause(false); toggleHelp(false);
            submitAction({ type: "rematch" });
            return;
        }
        if (ui.pause) return;
        if (state.phase === "over") {
            if (key === "Enter") { e.preventDefault(); const won = state.winner === mySeat(); submitAction({ type: won && state.levelNum != null ? "nextLevel" : "rematch" }); }
            return;
        }
        if (ui.craft || ui.bag) {
            if (key === "Escape") { ui.craft = ui.bag = false; render(); }
            return;
        }
        if (state.phase !== "playing") return;
        if (key === " " || key === "Spacebar" || key === "Enter") { e.preventDefault(); doSearch(); return; }
        if (key === "e" || key === "E") { e.preventDefault(); if (myTurn()) { walkTarget = null; submitAction({ type: "end" }); } return; }
        if (key === "q" || key === "Q") { e.preventDefault(); if (myTurn()) submitAction({ type: "use", item: "herb" }); return; }
        if (key === "k" || key === "K") { e.preventDefault(); if (!blockingModal()) { ui.craft = !ui.craft; ui.bag = false; render(); } return; }
        if (key === "b" || key === "B") { e.preventDefault(); if (!blockingModal()) { ui.bag = !ui.bag; ui.craft = false; render(); } return; }
        const dir = KEYS[key];
        if (!dir) return;
        e.preventDefault();
        if (!myTurn()) return;
        walkTarget = null;
        submitAction({ type: "move", dx: DIRS[dir][0], dy: DIRS[dir][1] });
    }
    function onCtx(e) {
        if (e.target.closest && e.target.closest("[data-board]")) {
            if (blockingModal()) return;
            e.preventDefault();
            if (state && state.phase === "playing") doSearch();
        }
    }
    function onPad(e) {
        const b = e.target.closest ? e.target.closest("[data-dir]") : null;
        if (!b || blockingModal()) return;
        e.preventDefault();
        if (!myTurn()) { toast("Not your turn"); return; }
        walkTarget = null;
        const d = DIRS[b.dataset.dir];
        submitAction({ type: "move", dx: d[0], dy: d[1] });
    }

    root.querySelectorAll("[data-close]").forEach((b) => { b.dataset.act = "close"; });
    root.querySelectorAll("[data-pad]").forEach((b) => {
        const dirs = { u: "up", l: "left", r: "right", d: "down" };
        if (dirs[b.dataset.pad]) b.dataset.dir = dirs[b.dataset.pad];
    });
    const padWrap = root.querySelector(".gui-pad");
    if (padWrap) padWrap.hidden = !(window.matchMedia("(pointer: coarse)").matches || "ontouchstart" in window);
    root.addEventListener("click", handleClick);
    root.addEventListener("contextmenu", onCtx);
    root.addEventListener("pointerdown", onPad);
    document.addEventListener("keydown", onKey);

    syncHudButtons();

    function startCampaignLevel(levelNum) {
        const n = Math.max(1, levelNum | 0);
        if (campaign) { campaign.current = n; saveCampaign(campaign); }
        state = newGame((Math.random() * 0x7fffffff) | 0, { bot: 1, levelNum: n });
        savedWinId = null;
        render();
    }

    if (online) {
        room.onRoom((nextRoom) => { if (destroyed) return; roomData = nextRoom; render(); });
        if (room.isHost) {
            state = newGame((Math.random() * 0x7fffffff) | 0, { bot: null });
            publish();
            room.onAction((action) => { if (!destroyed && state) applyAction(action, state.seatSwap ? 0 : 1); });
        } else {
            room.onState((nextState) => { if (destroyed || !nextState) return; state = nextState; render(); });
        }
    } else {
        startCampaignLevel(campaign ? campaign.current : 1);
    }

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"lost-island"));
            destroyed = true;
            stopTimers();
            clearTimeout(toastTimer);
            root.removeEventListener("click", handleClick);
            root.removeEventListener("contextmenu", onCtx);
            root.removeEventListener("pointerdown", onPad);
            document.removeEventListener("keydown", onKey);
        },
    };
}

/* Exposed for automated tests / tooling (safe to remove in production). */
export const _TEST = {
    T, IW, IH, MAX_HP, AP_TURN, GAME_SECONDS, RECIPES, RES, TOOLS,
    LEVELS, CAMPAIGN_KEY, loadCampaign, saveCampaign, getLevelDef, mapFromLevelDef, genEndlessMap,
    mulberry32, walkable, reach, findPath, distField, genMap, validateMap, fallbackMap,
    newGame, reduce, botStep, progress, canCraft,
};
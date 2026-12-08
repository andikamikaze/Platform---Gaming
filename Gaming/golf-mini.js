/* ==== GAME: golf-mini.js ==== */

/* =============================================================== */
/* Golf Mini - sports game (shared UI kit module)                    */
/* Top-down mini golf over six hand-built holes. Rotate the aim     */
/* arrow, charge the power bar, putt, and watch the ball roll.      */
/* Water costs a penalty stroke, sand slows the roll, each hole     */
/* caps at 8 strokes.                                               */
/* =============================================================== */
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- golf-mini (.gm-) ---- */
.game-app.gm{color:var(--gui-ink);font-family:ui-monospace,SFMono-Regular,Menlo,monospace}
.game-app.gm > .game-panel[data-board]{
  position:relative;flex:0 0 auto;width:min(100%,calc((100dvh - 230px) * 560 / 340));
  min-width:0;min-height:320px;aspect-ratio:560/340;margin-inline:auto;
  padding:52px 8px 8px;box-sizing:border-box;
  border:1px solid var(--gui-line);border-radius:12px;overflow:hidden;background:#0b1020;
  user-select:none;-webkit-user-select:none;touch-action:none
}
.game-app.gm > .game-panel[data-board]:has(.gui-ov:not([hidden])){
  width:100%;margin-inline:0;min-height:min(70dvh,620px);aspect-ratio:auto;padding:8px
}
.gm .gui-board-top{z-index:3}
.gm .gui-ov{z-index:4}
.gm .gm-svg{display:block;width:100%;height:100%;min-height:0;touch-action:none;cursor:crosshair}
.gm .gm-board:has(.gui-ov:not([hidden])) .gm-svg{position:absolute;inset:0}
.gm .gm-fair{fill:#14532d;stroke:#052e16;stroke-width:4;stroke-linejoin:round}
.gm .gm-wall{stroke:#e2e8f0;stroke-width:5;stroke-linecap:round}
.gm .gm-water{fill:#2563eb;opacity:.9}
.gm .gm-wave{stroke:#dbeafe;stroke-width:1.6;opacity:.4;stroke-linecap:round}
.gm .gm-sand{fill:#d6b25e;opacity:.95}
.gm .gm-cup{fill:#0b1020;stroke:#f8fafc;stroke-width:1.5}
.gm .gm-pole{stroke:#f8fafc;stroke-width:2;stroke-linecap:round}
.gm .gm-flag{fill:#ef4444;stroke:none}
.gm .gm-tee{fill:#f8fafc;opacity:.5}
.gm .gm-ball{fill:#f8fafc;stroke:#0f172a;stroke-width:1.2}
.gm .gm-aim{stroke:#fde047;stroke-width:2.5;stroke-linecap:round}
.gm .gm-aimhead{fill:#fde047;stroke:none}
.gm .gm-power{fill:#1f2a55;stroke:#8792c8;stroke-width:1.5}
.gm .gm-powerfill{fill:#a3e635}
.gm .gm-txt{font-family:inherit;text-anchor:middle}
.gm .gm-hint{text-anchor:start;letter-spacing:.06em}
.gm .gm-status span[data-hud]{max-width:210px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gm .gm-win{color:var(--gui-green)}
.gm .gm-lose{color:var(--gui-red)}
.gm .gm-sub{margin:0;color:var(--gui-muted);font:600 11px/1.7 ui-monospace,SFMono-Regular,Menlo,monospace}
@media (max-width:640px){
  .game-app.gm > .game-panel[data-board]{padding-top:62px}
  .game-app.gm > .game-panel[data-board]:has(.gui-ov:not([hidden])){padding:8px}
}
`;


export const META = {
    id: "golf-mini",
    name: "Golf Mini",
    category: "sports",
    catLabel: "Sports",
    desc: "Six holes of mini golf: aim, charge, avoid water and sand.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5v38"/><path d="M15 8l19 6.5L15 21"/><path d="M7 43h34"/><circle cx="35" cy="36" r="6.5"/></svg>',
    bg: ["#a7f3d0", "#22c55e"],
};

/* ---------- pure rules + physics (exposed via _test) ---------- */
const VW = 560,
    VH = 400,
    R = 7,
    CUP_R_DEFAULT = 11,
    CAPTURE_SPEED = 115;
const WALL_E = 0.85,
    FRICTION_BASE = 26,
    FRICTION_K = 0.8;
const SAND_MULT_DEFAULT = 3.4,
    STOP_SPEED = 8;
const MIN_SHOT = 60,
    MAX_SHOT = 440;
const STROKE_CAP = 8;
const PROGRESS_KEY = "golfMiniCampaign_v2";

const LEVELS = [
  {"id":1,"name":"Open Lane 1-1","par":2,"targetStrokes":5,"ai":{"name":"Rookie Bot","level":1,"target":3},"arena":{"frictionMult":1,"sandMult":3.4,"windX":0,"windY":0,"cupR":11},"hole":{"name":"Open Lane","par":2,"poly":[[60,120],[500,120],[500,290],[60,290]],"walls":[[60,120,500,120],[500,120,500,290],[500,290,60,290],[60,290,60,120],[280,120,280,178],[280,232,280,290]],"water":[],"sand":[],"tee":{"x":97,"y":199},"cup":{"x":463,"y":211}}},
  {"id":2,"name":"Dogleg Bank 1-2","par":3,"targetStrokes":5,"ai":{"name":"Caddy Chip","level":1,"target":3},"arena":{"frictionMult":1,"sandMult":3.4,"windX":0,"windY":0,"cupR":11},"hole":{"name":"Dogleg Bank","par":3,"poly":[[40,240],[40,360],[300,360],[420,240],[520,240],[520,60],[300,60],[300,240]],"walls":[[40,240,40,360],[40,360,300,360],[300,360,420,240],[420,240,520,240],[520,240,520,60],[520,60,300,60],[300,60,300,240],[40,240,300,240]],"water":[],"sand":[],"tee":{"x":85,"y":294},"cup":{"x":470,"y":146}}},
  {"id":3,"name":"Twin Ponds 1-3","par":3,"targetStrokes":5,"ai":{"name":"Green Joe","level":1,"target":3},"arena":{"frictionMult":1,"sandMult":3.4,"windX":0,"windY":0,"cupR":11},"hole":{"name":"Twin Ponds","par":3,"poly":[[40,60],[520,60],[520,340],[40,340]],"walls":[[40,60,520,60],[520,60,520,340],[520,340,40,340],[40,340,40,60]],"water":[[240,100,90,140],[240,284,90,56]],"sand":[],"tee":{"x":103,"y":256},"cup":{"x":457,"y":268}}},
  {"id":4,"name":"Serpentine 1-4","par":4,"targetStrokes":6,"ai":{"name":"Putter Pam","level":1,"target":5},"arena":{"frictionMult":1,"sandMult":3.4,"windX":0,"windY":0,"cupR":11},"hole":{"name":"Serpentine","par":4,"poly":[[40,60],[520,60],[520,370],[40,370]],"walls":[[40,60,520,60],[520,60,520,370],[520,370,40,370],[40,370,40,60],[40,280,440,280],[120,160,520,160]],"water":[],"sand":[],"tee":{"x":67,"y":325},"cup":{"x":103,"y":110}}},
  {"id":5,"name":"Bunker Alley 1-5","par":2,"targetStrokes":4,"ai":{"name":"Iron Ivy","level":1,"target":2},"arena":{"frictionMult":1,"sandMult":3.4,"windX":0,"windY":0,"cupR":11},"hole":{"name":"Bunker Alley","par":2,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60]],"water":[[360,70,160,100]],"sand":[[185,75,55,55],[150,150,120,55]],"tee":{"x":85,"y":120},"cup":{"x":290,"y":108}}},
  {"id":6,"name":"Pinch Point 1-6","par":2,"targetStrokes":4,"ai":{"name":"Bunker Ben","level":2,"target":2},"arena":{"frictionMult":1,"sandMult":3.4,"windX":0,"windY":0,"cupR":11},"hole":{"name":"Pinch Point","par":2,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60],[240,60,340,160],[240,360,340,260]],"water":[],"sand":[],"tee":{"x":103,"y":210},"cup":{"x":462,"y":210}}},
  {"id":7,"name":"Sand Trap 1-7","par":2,"targetStrokes":4,"ai":{"name":"Eagle Eve","level":2,"target":3},"arena":{"frictionMult":1,"sandMult":3.4,"windX":0,"windY":0,"cupR":11},"hole":{"name":"Sand Trap","par":2,"poly":[[40,80],[520,80],[520,340],[40,340]],"walls":[[40,80,520,80],[520,80,520,340],[520,340,40,340],[40,340,40,80]],"water":[],"sand":[[200,100,160,80],[200,240,160,80]],"tee":{"x":82,"y":216},"cup":{"x":478,"y":204}}},
  {"id":8,"name":"Island Hop 1-8","par":3,"targetStrokes":5,"ai":{"name":"Wind Walt","level":2,"target":3},"arena":{"frictionMult":1,"sandMult":3.4,"windX":0,"windY":0,"cupR":11},"hole":{"name":"Island Hop","par":3,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60]],"water":[[170,60,60,120],[330,240,60,120]],"sand":[[250,170,60,60]],"tee":{"x":90,"y":306},"cup":{"x":470,"y":114}}},
  {"id":9,"name":"Long Corridor 1-9","par":2,"targetStrokes":4,"ai":{"name":"Pro Paige","level":2,"target":2},"arena":{"frictionMult":1,"sandMult":3.4,"windX":0,"windY":0,"cupR":11},"hole":{"name":"Long Corridor","par":2,"poly":[[40,160],[520,160],[520,260],[40,260]],"walls":[[40,160,520,160],[520,160,520,260],[520,260,40,260],[40,260,40,160],[200,160,200,200],[360,220,360,260]],"water":[],"sand":[[260,170,40,30]],"tee":{"x":88,"y":216},"cup":{"x":472,"y":204}}},
  {"id":10,"name":"The Fork 1-10","par":3,"targetStrokes":5,"ai":{"name":"Ace Aria","level":2,"target":4},"arena":{"frictionMult":1,"sandMult":3.4,"windX":0,"windY":0,"cupR":11},"hole":{"name":"The Fork","par":3,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60],[180,140,380,140],[180,140,180,280],[380,140,380,280]],"water":[[200,160,160,100]],"sand":[],"tee":{"x":82,"y":222},"cup":{"x":478,"y":198}}},
  {"id":11,"name":"Open Lane 2-1","par":2,"targetStrokes":5,"ai":{"name":"Master Max","level":2,"target":3},"arena":{"frictionMult":1.03,"sandMult":3.52,"windX":0,"windY":0,"cupR":11},"hole":{"name":"Open Lane","par":2,"poly":[[60,120],[500,120],[500,290],[60,290]],"walls":[[60,120,500,120],[500,120,500,290],[500,290,60,290],[60,290,60,120],[280,120,280,178],[280,232,280,290]],"water":[],"sand":[],"tee":{"x":97,"y":199},"cup":{"x":463,"y":211}}},
  {"id":12,"name":"Dogleg Bank 2-2","par":3,"targetStrokes":5,"ai":{"name":"Rookie Bot","level":2,"target":3},"arena":{"frictionMult":1.03,"sandMult":3.52,"windX":0,"windY":0,"cupR":11},"hole":{"name":"Dogleg Bank","par":3,"poly":[[40,240],[40,360],[300,360],[420,240],[520,240],[520,60],[300,60],[300,240]],"walls":[[40,240,40,360],[40,360,300,360],[300,360,420,240],[420,240,520,240],[520,240,520,60],[520,60,300,60],[300,60,300,240],[40,240,300,240]],"water":[],"sand":[],"tee":{"x":85,"y":294},"cup":{"x":470,"y":146}}},
  {"id":13,"name":"Twin Ponds 2-3","par":3,"targetStrokes":5,"ai":{"name":"Caddy Chip","level":2,"target":3},"arena":{"frictionMult":1.03,"sandMult":3.52,"windX":0,"windY":0,"cupR":11},"hole":{"name":"Twin Ponds","par":3,"poly":[[40,60],[520,60],[520,340],[40,340]],"walls":[[40,60,520,60],[520,60,520,340],[520,340,40,340],[40,340,40,60]],"water":[[240,100,90,140],[240,284,90,56]],"sand":[],"tee":{"x":103,"y":256},"cup":{"x":457,"y":268}}},
  {"id":14,"name":"Serpentine 2-4","par":4,"targetStrokes":6,"ai":{"name":"Green Joe","level":2,"target":5},"arena":{"frictionMult":1.03,"sandMult":3.52,"windX":0,"windY":0,"cupR":11},"hole":{"name":"Serpentine","par":4,"poly":[[40,60],[520,60],[520,370],[40,370]],"walls":[[40,60,520,60],[520,60,520,370],[520,370,40,370],[40,370,40,60],[40,280,440,280],[120,160,520,160]],"water":[],"sand":[],"tee":{"x":67,"y":325},"cup":{"x":103,"y":110}}},
  {"id":15,"name":"Bunker Alley 2-5","par":2,"targetStrokes":4,"ai":{"name":"Putter Pam","level":2,"target":2},"arena":{"frictionMult":1.03,"sandMult":3.52,"windX":0,"windY":0,"cupR":11},"hole":{"name":"Bunker Alley","par":2,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60]],"water":[[360,70,160,100]],"sand":[[185,75,55,55],[150,150,120,55]],"tee":{"x":85,"y":120},"cup":{"x":290,"y":108}}},
  {"id":16,"name":"Pinch Point 2-6","par":2,"targetStrokes":4,"ai":{"name":"Iron Ivy","level":3,"target":2},"arena":{"frictionMult":1.03,"sandMult":3.52,"windX":0,"windY":0,"cupR":11},"hole":{"name":"Pinch Point","par":2,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60],[240,60,340,160],[240,360,340,260]],"water":[],"sand":[],"tee":{"x":103,"y":210},"cup":{"x":462,"y":210}}},
  {"id":17,"name":"Sand Trap 2-7","par":2,"targetStrokes":4,"ai":{"name":"Bunker Ben","level":3,"target":3},"arena":{"frictionMult":1.03,"sandMult":3.52,"windX":0,"windY":0,"cupR":11},"hole":{"name":"Sand Trap","par":2,"poly":[[40,80],[520,80],[520,340],[40,340]],"walls":[[40,80,520,80],[520,80,520,340],[520,340,40,340],[40,340,40,80]],"water":[],"sand":[[200,100,160,80],[200,240,160,80]],"tee":{"x":82,"y":216},"cup":{"x":478,"y":204}}},
  {"id":18,"name":"Island Hop 2-8","par":3,"targetStrokes":5,"ai":{"name":"Eagle Eve","level":3,"target":3},"arena":{"frictionMult":1.03,"sandMult":3.52,"windX":0,"windY":0,"cupR":11},"hole":{"name":"Island Hop","par":3,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60]],"water":[[170,60,60,120],[330,240,60,120]],"sand":[[250,170,60,60]],"tee":{"x":90,"y":306},"cup":{"x":470,"y":114}}},
  {"id":19,"name":"Long Corridor 2-9","par":2,"targetStrokes":4,"ai":{"name":"Wind Walt","level":3,"target":2},"arena":{"frictionMult":1.03,"sandMult":3.52,"windX":0,"windY":0,"cupR":11},"hole":{"name":"Long Corridor","par":2,"poly":[[40,160],[520,160],[520,260],[40,260]],"walls":[[40,160,520,160],[520,160,520,260],[520,260,40,260],[40,260,40,160],[200,160,200,200],[360,220,360,260]],"water":[],"sand":[[260,170,40,30]],"tee":{"x":88,"y":216},"cup":{"x":472,"y":204}}},
  {"id":20,"name":"The Fork 2-10","par":3,"targetStrokes":5,"ai":{"name":"Pro Paige","level":3,"target":4},"arena":{"frictionMult":1.03,"sandMult":3.52,"windX":0,"windY":0,"cupR":11},"hole":{"name":"The Fork","par":3,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60],[180,140,380,140],[180,140,180,280],[380,140,380,280]],"water":[[200,160,160,100]],"sand":[],"tee":{"x":82,"y":222},"cup":{"x":478,"y":198}}},
  {"id":21,"name":"Open Lane 3-1","par":2,"targetStrokes":5,"ai":{"name":"Legend Leo","level":3,"target":3},"arena":{"frictionMult":1.06,"sandMult":3.64,"windX":0,"windY":0,"cupR":11},"hole":{"name":"Open Lane","par":2,"poly":[[60,120],[500,120],[500,290],[60,290]],"walls":[[60,120,500,120],[500,120,500,290],[500,290,60,290],[60,290,60,120],[280,120,280,178],[280,232,280,290]],"water":[],"sand":[[244,184,50,40]],"tee":{"x":97,"y":199},"cup":{"x":463,"y":211}}},
  {"id":22,"name":"Dogleg Bank 3-2","par":3,"targetStrokes":5,"ai":{"name":"Master Max","level":3,"target":3},"arena":{"frictionMult":1.06,"sandMult":3.64,"windX":0,"windY":0,"cupR":11},"hole":{"name":"Dogleg Bank","par":3,"poly":[[40,240],[40,360],[300,360],[420,240],[520,240],[520,60],[300,60],[300,240]],"walls":[[40,240,40,360],[40,360,300,360],[300,360,420,240],[420,240,520,240],[520,240,520,60],[520,60,300,60],[300,60,300,240],[40,240,300,240]],"water":[],"sand":[],"tee":{"x":85,"y":294},"cup":{"x":470,"y":146}}},
  {"id":23,"name":"Twin Ponds 3-3","par":3,"targetStrokes":5,"ai":{"name":"Rookie Bot","level":3,"target":3},"arena":{"frictionMult":1.06,"sandMult":3.64,"windX":0,"windY":0,"cupR":11},"hole":{"name":"Twin Ponds","par":3,"poly":[[40,60],[520,60],[520,340],[40,340]],"walls":[[40,60,520,60],[520,60,520,340],[520,340,40,340],[40,340,40,60]],"water":[[240,100,90,140],[240,284,90,56]],"sand":[[276,184,50,40]],"tee":{"x":103,"y":256},"cup":{"x":457,"y":268}}},
  {"id":24,"name":"Serpentine 3-4","par":4,"targetStrokes":6,"ai":{"name":"Caddy Chip","level":3,"target":5},"arena":{"frictionMult":1.06,"sandMult":3.64,"windX":0,"windY":0,"cupR":11},"hole":{"name":"Serpentine","par":4,"poly":[[40,60],[520,60],[520,370],[40,370]],"walls":[[40,60,520,60],[520,60,520,370],[520,370,40,370],[40,370,40,60],[40,280,440,280],[120,160,520,160]],"water":[],"sand":[],"tee":{"x":67,"y":325},"cup":{"x":103,"y":110}}},
  {"id":25,"name":"Bunker Alley 3-5","par":2,"targetStrokes":4,"ai":{"name":"Green Joe","level":3,"target":2},"arena":{"frictionMult":1.06,"sandMult":3.64,"windX":0,"windY":0,"cupR":11},"hole":{"name":"Bunker Alley","par":2,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60]],"water":[[360,70,160,100]],"sand":[[185,75,55,55],[150,150,120,55]],"tee":{"x":85,"y":120},"cup":{"x":290,"y":108}}},
  {"id":26,"name":"Pinch Point 3-6","par":2,"targetStrokes":4,"ai":{"name":"Putter Pam","level":4,"target":2},"arena":{"frictionMult":1.06,"sandMult":3.64,"windX":0,"windY":0,"cupR":11},"hole":{"name":"Pinch Point","par":2,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60],[240,60,340,160],[240,360,340,260]],"water":[],"sand":[],"tee":{"x":103,"y":210},"cup":{"x":462,"y":210}}},
  {"id":27,"name":"Sand Trap 3-7","par":2,"targetStrokes":4,"ai":{"name":"Iron Ivy","level":4,"target":3},"arena":{"frictionMult":1.06,"sandMult":3.64,"windX":0,"windY":0,"cupR":11},"hole":{"name":"Sand Trap","par":2,"poly":[[40,80],[520,80],[520,340],[40,340]],"walls":[[40,80,520,80],[520,80,520,340],[520,340,40,340],[40,340,40,80]],"water":[],"sand":[[200,100,160,80],[200,240,160,80]],"tee":{"x":82,"y":216},"cup":{"x":478,"y":204}}},
  {"id":28,"name":"Island Hop 3-8","par":3,"targetStrokes":5,"ai":{"name":"Bunker Ben","level":4,"target":3},"arena":{"frictionMult":1.06,"sandMult":3.64,"windX":0,"windY":0,"cupR":11},"hole":{"name":"Island Hop","par":3,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60]],"water":[[170,60,60,120],[330,240,60,120]],"sand":[[250,170,60,60]],"tee":{"x":90,"y":306},"cup":{"x":470,"y":114}}},
  {"id":29,"name":"Long Corridor 3-9","par":2,"targetStrokes":4,"ai":{"name":"Eagle Eve","level":4,"target":2},"arena":{"frictionMult":1.06,"sandMult":3.64,"windX":0,"windY":0,"cupR":11},"hole":{"name":"Long Corridor","par":2,"poly":[[40,160],[520,160],[520,260],[40,260]],"walls":[[40,160,520,160],[520,160,520,260],[520,260,40,260],[40,260,40,160],[200,160,200,200],[360,220,360,260]],"water":[],"sand":[[260,170,40,30]],"tee":{"x":88,"y":216},"cup":{"x":472,"y":204}}},
  {"id":30,"name":"The Fork 3-10","par":3,"targetStrokes":5,"ai":{"name":"Wind Walt","level":4,"target":4},"arena":{"frictionMult":1.06,"sandMult":3.64,"windX":0,"windY":0,"cupR":11},"hole":{"name":"The Fork","par":3,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60],[180,140,380,140],[180,140,180,280],[380,140,380,280]],"water":[[200,160,160,100]],"sand":[],"tee":{"x":82,"y":222},"cup":{"x":478,"y":198}}},
  {"id":31,"name":"Open Lane 4-1","par":2,"targetStrokes":5,"ai":{"name":"Ace Aria","level":4,"target":3},"arena":{"frictionMult":1.09,"sandMult":3.76,"windX":-8,"windY":0,"cupR":11},"hole":{"name":"Open Lane","par":2,"poly":[[60,120],[500,120],[500,290],[60,290]],"walls":[[60,120,500,120],[500,120,500,290],[500,290,60,290],[60,290,60,120],[280,120,280,178],[280,232,280,290]],"water":[],"sand":[[244,184,50,40]],"tee":{"x":97,"y":199},"cup":{"x":463,"y":211}}},
  {"id":32,"name":"Dogleg Bank 4-2","par":3,"targetStrokes":5,"ai":{"name":"Legend Leo","level":4,"target":3},"arena":{"frictionMult":1.09,"sandMult":3.76,"windX":-4,"windY":0,"cupR":11},"hole":{"name":"Dogleg Bank","par":3,"poly":[[40,240],[40,360],[300,360],[420,240],[520,240],[520,60],[300,60],[300,240]],"walls":[[40,240,40,360],[40,360,300,360],[300,360,420,240],[420,240,520,240],[520,240,520,60],[520,60,300,60],[300,60,300,240],[40,240,300,240]],"water":[],"sand":[],"tee":{"x":85,"y":294},"cup":{"x":470,"y":146}}},
  {"id":33,"name":"Twin Ponds 4-3","par":3,"targetStrokes":5,"ai":{"name":"Master Max","level":4,"target":3},"arena":{"frictionMult":1.09,"sandMult":3.76,"windX":0,"windY":0,"cupR":11},"hole":{"name":"Twin Ponds","par":3,"poly":[[40,60],[520,60],[520,340],[40,340]],"walls":[[40,60,520,60],[520,60,520,340],[520,340,40,340],[40,340,40,60]],"water":[[240,100,90,140],[240,284,90,56]],"sand":[[276,184,50,40]],"tee":{"x":103,"y":256},"cup":{"x":457,"y":268}}},
  {"id":34,"name":"Serpentine 4-4","par":4,"targetStrokes":6,"ai":{"name":"Rookie Bot","level":4,"target":5},"arena":{"frictionMult":1.09,"sandMult":3.76,"windX":4,"windY":0,"cupR":11},"hole":{"name":"Serpentine","par":4,"poly":[[40,60],[520,60],[520,370],[40,370]],"walls":[[40,60,520,60],[520,60,520,370],[520,370,40,370],[40,370,40,60],[40,280,440,280],[120,160,520,160]],"water":[],"sand":[],"tee":{"x":67,"y":325},"cup":{"x":103,"y":110}}},
  {"id":35,"name":"Bunker Alley 4-5","par":2,"targetStrokes":4,"ai":{"name":"Caddy Chip","level":4,"target":2},"arena":{"frictionMult":1.09,"sandMult":3.76,"windX":8,"windY":0,"cupR":11},"hole":{"name":"Bunker Alley","par":2,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60]],"water":[[360,70,160,100]],"sand":[[185,75,55,55],[150,150,120,55]],"tee":{"x":85,"y":120},"cup":{"x":290,"y":108}}},
  {"id":36,"name":"Pinch Point 4-6","par":2,"targetStrokes":4,"ai":{"name":"Green Joe","level":5,"target":2},"arena":{"frictionMult":1.09,"sandMult":3.76,"windX":-8,"windY":0,"cupR":11},"hole":{"name":"Pinch Point","par":2,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60],[240,60,340,160],[240,360,340,260]],"water":[],"sand":[],"tee":{"x":103,"y":210},"cup":{"x":462,"y":210}}},
  {"id":37,"name":"Sand Trap 4-7","par":2,"targetStrokes":4,"ai":{"name":"Putter Pam","level":5,"target":3},"arena":{"frictionMult":1.09,"sandMult":3.76,"windX":-4,"windY":0,"cupR":11},"hole":{"name":"Sand Trap","par":2,"poly":[[40,80],[520,80],[520,340],[40,340]],"walls":[[40,80,520,80],[520,80,520,340],[520,340,40,340],[40,340,40,80]],"water":[],"sand":[[200,100,160,80],[200,240,160,80]],"tee":{"x":82,"y":216},"cup":{"x":478,"y":204}}},
  {"id":38,"name":"Island Hop 4-8","par":3,"targetStrokes":5,"ai":{"name":"Iron Ivy","level":5,"target":3},"arena":{"frictionMult":1.09,"sandMult":3.76,"windX":0,"windY":0,"cupR":11},"hole":{"name":"Island Hop","par":3,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60]],"water":[[170,60,60,120],[330,240,60,120]],"sand":[[250,170,60,60]],"tee":{"x":90,"y":306},"cup":{"x":470,"y":114}}},
  {"id":39,"name":"Long Corridor 4-9","par":2,"targetStrokes":4,"ai":{"name":"Bunker Ben","level":5,"target":2},"arena":{"frictionMult":1.09,"sandMult":3.76,"windX":4,"windY":0,"cupR":11},"hole":{"name":"Long Corridor","par":2,"poly":[[40,160],[520,160],[520,260],[40,260]],"walls":[[40,160,520,160],[520,160,520,260],[520,260,40,260],[40,260,40,160],[200,160,200,200],[360,220,360,260]],"water":[],"sand":[[260,170,40,30]],"tee":{"x":88,"y":216},"cup":{"x":472,"y":204}}},
  {"id":40,"name":"The Fork 4-10","par":3,"targetStrokes":5,"ai":{"name":"Eagle Eve","level":5,"target":4},"arena":{"frictionMult":1.09,"sandMult":3.76,"windX":8,"windY":0,"cupR":11},"hole":{"name":"The Fork","par":3,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60],[180,140,380,140],[180,140,180,280],[380,140,380,280]],"water":[[200,160,160,100]],"sand":[],"tee":{"x":82,"y":222},"cup":{"x":478,"y":198}}},
  {"id":41,"name":"Open Lane 5-1","par":2,"targetStrokes":5,"ai":{"name":"Pro Paige","level":5,"target":3},"arena":{"frictionMult":1.12,"sandMult":3.88,"windX":-8,"windY":0,"cupR":10.5},"hole":{"name":"Open Lane","par":2,"poly":[[60,120],[500,120],[500,290],[60,290]],"walls":[[60,120,500,120],[500,120,500,290],[500,290,60,290],[60,290,60,120],[280,120,280,178],[280,232,280,290]],"water":[[252,260,50,50]],"sand":[[244,184,50,40]],"tee":{"x":97,"y":199},"cup":{"x":463,"y":211}}},
  {"id":42,"name":"Dogleg Bank 5-2","par":3,"targetStrokes":5,"ai":{"name":"Ace Aria","level":5,"target":3},"arena":{"frictionMult":1.12,"sandMult":3.88,"windX":-4,"windY":0,"cupR":10.5},"hole":{"name":"Dogleg Bank","par":3,"poly":[[40,240],[40,360],[300,360],[420,240],[520,240],[520,60],[300,60],[300,240]],"walls":[[40,240,40,360],[40,360,300,360],[300,360,420,240],[420,240,520,240],[520,240,520,60],[520,60,300,60],[300,60,300,240],[40,240,300,240]],"water":[],"sand":[],"tee":{"x":85,"y":294},"cup":{"x":470,"y":146}}},
  {"id":43,"name":"Twin Ponds 5-3","par":3,"targetStrokes":5,"ai":{"name":"Legend Leo","level":5,"target":3},"arena":{"frictionMult":1.12,"sandMult":3.88,"windX":0,"windY":0,"cupR":10.5},"hole":{"name":"Twin Ponds","par":3,"poly":[[40,60],[520,60],[520,340],[40,340]],"walls":[[40,60,520,60],[520,60,520,340],[520,340,40,340],[40,340,40,60]],"water":[[240,100,90,140],[240,284,90,56]],"sand":[[276,184,50,40]],"tee":{"x":103,"y":256},"cup":{"x":457,"y":268}}},
  {"id":44,"name":"Serpentine 5-4","par":4,"targetStrokes":6,"ai":{"name":"Master Max","level":5,"target":5},"arena":{"frictionMult":1.12,"sandMult":3.88,"windX":4,"windY":0,"cupR":10.5},"hole":{"name":"Serpentine","par":4,"poly":[[40,60],[520,60],[520,370],[40,370]],"walls":[[40,60,520,60],[520,60,520,370],[520,370,40,370],[40,370,40,60],[40,280,440,280],[120,160,520,160]],"water":[[252,260,50,50]],"sand":[],"tee":{"x":67,"y":325},"cup":{"x":103,"y":110}}},
  {"id":45,"name":"Bunker Alley 5-5","par":2,"targetStrokes":4,"ai":{"name":"Rookie Bot","level":5,"target":2},"arena":{"frictionMult":1.12,"sandMult":3.88,"windX":8,"windY":0,"cupR":10.5},"hole":{"name":"Bunker Alley","par":2,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60]],"water":[[360,70,160,100]],"sand":[[185,75,55,55],[150,150,120,55]],"tee":{"x":85,"y":120},"cup":{"x":290,"y":108}}},
  {"id":46,"name":"Pinch Point 5-6","par":2,"targetStrokes":4,"ai":{"name":"Caddy Chip","level":6,"target":2},"arena":{"frictionMult":1.12,"sandMult":3.88,"windX":-8,"windY":0,"cupR":10.5},"hole":{"name":"Pinch Point","par":2,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60],[240,60,340,160],[240,360,340,260]],"water":[],"sand":[],"tee":{"x":103,"y":210},"cup":{"x":462,"y":210}}},
  {"id":47,"name":"Sand Trap 5-7","par":2,"targetStrokes":4,"ai":{"name":"Green Joe","level":6,"target":3},"arena":{"frictionMult":1.12,"sandMult":3.88,"windX":-4,"windY":0,"cupR":10.5},"hole":{"name":"Sand Trap","par":2,"poly":[[40,80],[520,80],[520,340],[40,340]],"walls":[[40,80,520,80],[520,80,520,340],[520,340,40,340],[40,340,40,80]],"water":[[252,260,50,50]],"sand":[[200,100,160,80],[200,240,160,80]],"tee":{"x":82,"y":216},"cup":{"x":478,"y":204}}},
  {"id":48,"name":"Island Hop 5-8","par":3,"targetStrokes":5,"ai":{"name":"Putter Pam","level":6,"target":3},"arena":{"frictionMult":1.12,"sandMult":3.88,"windX":0,"windY":0,"cupR":10.5},"hole":{"name":"Island Hop","par":3,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60]],"water":[[170,60,60,120],[330,240,60,120]],"sand":[[250,170,60,60]],"tee":{"x":90,"y":306},"cup":{"x":470,"y":114}}},
  {"id":49,"name":"Long Corridor 5-9","par":2,"targetStrokes":4,"ai":{"name":"Iron Ivy","level":6,"target":2},"arena":{"frictionMult":1.12,"sandMult":3.88,"windX":4,"windY":0,"cupR":10.5},"hole":{"name":"Long Corridor","par":2,"poly":[[40,160],[520,160],[520,260],[40,260]],"walls":[[40,160,520,160],[520,160,520,260],[520,260,40,260],[40,260,40,160],[200,160,200,200],[360,220,360,260]],"water":[],"sand":[[260,170,40,30]],"tee":{"x":88,"y":216},"cup":{"x":472,"y":204}}},
  {"id":50,"name":"The Fork 5-10","par":3,"targetStrokes":5,"ai":{"name":"Bunker Ben","level":6,"target":4},"arena":{"frictionMult":1.12,"sandMult":3.88,"windX":8,"windY":0,"cupR":10.5},"hole":{"name":"The Fork","par":3,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60],[180,140,380,140],[180,140,180,280],[380,140,380,280]],"water":[[200,160,160,100]],"sand":[],"tee":{"x":82,"y":222},"cup":{"x":478,"y":198}}},
  {"id":51,"name":"Open Lane 6-1","par":3,"targetStrokes":6,"ai":{"name":"Wind Walt","level":6,"target":4},"arena":{"frictionMult":1.15,"sandMult":4,"windX":-8,"windY":0,"cupR":10.5},"hole":{"name":"Open Lane","par":2,"poly":[[60,120],[500,120],[500,290],[60,290]],"walls":[[60,120,500,120],[500,120,500,290],[500,290,60,290],[60,290,60,120],[280,120,280,178],[280,232,280,290]],"water":[[252,260,50,50]],"sand":[[244,184,50,40]],"tee":{"x":97,"y":199},"cup":{"x":463,"y":211}}},
  {"id":52,"name":"Dogleg Bank 6-2","par":4,"targetStrokes":6,"ai":{"name":"Pro Paige","level":6,"target":4},"arena":{"frictionMult":1.15,"sandMult":4,"windX":-4,"windY":0,"cupR":10.5},"hole":{"name":"Dogleg Bank","par":3,"poly":[[40,240],[40,360],[300,360],[420,240],[520,240],[520,60],[300,60],[300,240]],"walls":[[40,240,40,360],[40,360,300,360],[300,360,420,240],[420,240,520,240],[520,240,520,60],[520,60,300,60],[300,60,300,240],[40,240,300,240]],"water":[],"sand":[],"tee":{"x":85,"y":294},"cup":{"x":470,"y":146}}},
  {"id":53,"name":"Twin Ponds 6-3","par":4,"targetStrokes":6,"ai":{"name":"Ace Aria","level":6,"target":4},"arena":{"frictionMult":1.15,"sandMult":4,"windX":0,"windY":0,"cupR":10.5},"hole":{"name":"Twin Ponds","par":3,"poly":[[40,60],[520,60],[520,340],[40,340]],"walls":[[40,60,520,60],[520,60,520,340],[520,340,40,340],[40,340,40,60]],"water":[[240,100,90,140],[240,284,90,56]],"sand":[[276,184,50,40]],"tee":{"x":103,"y":256},"cup":{"x":457,"y":268}}},
  {"id":54,"name":"Serpentine 6-4","par":5,"targetStrokes":7,"ai":{"name":"Legend Leo","level":6,"target":6},"arena":{"frictionMult":1.15,"sandMult":4,"windX":4,"windY":0,"cupR":10.5},"hole":{"name":"Serpentine","par":4,"poly":[[40,60],[520,60],[520,370],[40,370]],"walls":[[40,60,520,60],[520,60,520,370],[520,370,40,370],[40,370,40,60],[40,280,440,280],[120,160,520,160]],"water":[[252,260,50,50]],"sand":[],"tee":{"x":67,"y":325},"cup":{"x":103,"y":110}}},
  {"id":55,"name":"Bunker Alley 6-5","par":3,"targetStrokes":5,"ai":{"name":"Master Max","level":6,"target":3},"arena":{"frictionMult":1.15,"sandMult":4,"windX":8,"windY":0,"cupR":10.5},"hole":{"name":"Bunker Alley","par":2,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60]],"water":[[360,70,160,100]],"sand":[[185,75,55,55],[150,150,120,55]],"tee":{"x":85,"y":120},"cup":{"x":290,"y":108}}},
  {"id":56,"name":"Pinch Point 6-6","par":3,"targetStrokes":5,"ai":{"name":"Rookie Bot","level":7,"target":3},"arena":{"frictionMult":1.15,"sandMult":4,"windX":-8,"windY":0,"cupR":10.5},"hole":{"name":"Pinch Point","par":2,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60],[240,60,340,160],[240,360,340,260]],"water":[],"sand":[],"tee":{"x":103,"y":210},"cup":{"x":462,"y":210}}},
  {"id":57,"name":"Sand Trap 6-7","par":3,"targetStrokes":5,"ai":{"name":"Caddy Chip","level":7,"target":4},"arena":{"frictionMult":1.15,"sandMult":4,"windX":-4,"windY":0,"cupR":10.5},"hole":{"name":"Sand Trap","par":2,"poly":[[40,80],[520,80],[520,340],[40,340]],"walls":[[40,80,520,80],[520,80,520,340],[520,340,40,340],[40,340,40,80]],"water":[[252,260,50,50]],"sand":[[200,100,160,80],[200,240,160,80]],"tee":{"x":82,"y":216},"cup":{"x":478,"y":204}}},
  {"id":58,"name":"Island Hop 6-8","par":4,"targetStrokes":6,"ai":{"name":"Green Joe","level":7,"target":4},"arena":{"frictionMult":1.15,"sandMult":4,"windX":0,"windY":0,"cupR":10.5},"hole":{"name":"Island Hop","par":3,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60]],"water":[[170,60,60,120],[330,240,60,120]],"sand":[[250,170,60,60]],"tee":{"x":90,"y":306},"cup":{"x":470,"y":114}}},
  {"id":59,"name":"Long Corridor 6-9","par":3,"targetStrokes":5,"ai":{"name":"Putter Pam","level":7,"target":3},"arena":{"frictionMult":1.15,"sandMult":4,"windX":4,"windY":0,"cupR":10.5},"hole":{"name":"Long Corridor","par":2,"poly":[[40,160],[520,160],[520,260],[40,260]],"walls":[[40,160,520,160],[520,160,520,260],[520,260,40,260],[40,260,40,160],[200,160,200,200],[360,220,360,260]],"water":[],"sand":[[260,170,40,30]],"tee":{"x":88,"y":216},"cup":{"x":472,"y":204}}},
  {"id":60,"name":"The Fork 6-10","par":4,"targetStrokes":6,"ai":{"name":"Iron Ivy","level":7,"target":5},"arena":{"frictionMult":1.15,"sandMult":4,"windX":8,"windY":0,"cupR":10.5},"hole":{"name":"The Fork","par":3,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60],[180,140,380,140],[180,140,180,280],[380,140,380,280]],"water":[[200,160,160,100]],"sand":[],"tee":{"x":82,"y":222},"cup":{"x":478,"y":198}}},
  {"id":61,"name":"Open Lane 7-1","par":3,"targetStrokes":6,"ai":{"name":"Eagle Eve","level":7,"target":4},"arena":{"frictionMult":1.18,"sandMult":4.12,"windX":-8,"windY":-3,"cupR":10.5},"hole":{"name":"Open Lane","par":2,"poly":[[60,120],[500,120],[500,290],[60,290]],"walls":[[60,120,500,120],[500,120,500,290],[500,290,60,290],[60,290,60,120],[280,120,280,178],[280,232,280,290]],"water":[[252,260,50,50]],"sand":[[244,184,50,40]],"tee":{"x":97,"y":199},"cup":{"x":463,"y":211}}},
  {"id":62,"name":"Dogleg Bank 7-2","par":4,"targetStrokes":6,"ai":{"name":"Wind Walt","level":7,"target":4},"arena":{"frictionMult":1.18,"sandMult":4.12,"windX":-4,"windY":0,"cupR":10.5},"hole":{"name":"Dogleg Bank","par":3,"poly":[[40,240],[40,360],[300,360],[420,240],[520,240],[520,60],[300,60],[300,240]],"walls":[[40,240,40,360],[40,360,300,360],[300,360,420,240],[420,240,520,240],[520,240,520,60],[520,60,300,60],[300,60,300,240],[40,240,300,240],[150,200,150,260]],"water":[],"sand":[],"tee":{"x":85,"y":294},"cup":{"x":470,"y":146}}},
  {"id":63,"name":"Twin Ponds 7-3","par":4,"targetStrokes":6,"ai":{"name":"Pro Paige","level":7,"target":4},"arena":{"frictionMult":1.18,"sandMult":4.12,"windX":0,"windY":3,"cupR":10.5},"hole":{"name":"Twin Ponds","par":3,"poly":[[40,60],[520,60],[520,340],[40,340]],"walls":[[40,60,520,60],[520,60,520,340],[520,340,40,340],[40,340,40,60]],"water":[[240,100,90,140],[240,284,90,56]],"sand":[[276,184,50,40]],"tee":{"x":103,"y":256},"cup":{"x":457,"y":268}}},
  {"id":64,"name":"Serpentine 7-4","par":5,"targetStrokes":7,"ai":{"name":"Ace Aria","level":7,"target":6},"arena":{"frictionMult":1.18,"sandMult":4.12,"windX":4,"windY":-3,"cupR":10.5},"hole":{"name":"Serpentine","par":4,"poly":[[40,60],[520,60],[520,370],[40,370]],"walls":[[40,60,520,60],[520,60,520,370],[520,370,40,370],[40,370,40,60],[40,280,440,280],[120,160,520,160],[170,200,170,260]],"water":[[252,260,50,50]],"sand":[],"tee":{"x":67,"y":325},"cup":{"x":103,"y":110}}},
  {"id":65,"name":"Bunker Alley 7-5","par":3,"targetStrokes":5,"ai":{"name":"Legend Leo","level":7,"target":3},"arena":{"frictionMult":1.18,"sandMult":4.12,"windX":8,"windY":0,"cupR":10.5},"hole":{"name":"Bunker Alley","par":2,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60]],"water":[[360,70,160,100]],"sand":[[185,75,55,55],[150,150,120,55]],"tee":{"x":85,"y":120},"cup":{"x":290,"y":108}}},
  {"id":66,"name":"Pinch Point 7-6","par":3,"targetStrokes":5,"ai":{"name":"Master Max","level":8,"target":3},"arena":{"frictionMult":1.18,"sandMult":4.12,"windX":-8,"windY":3,"cupR":10.5},"hole":{"name":"Pinch Point","par":2,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60],[240,60,340,160],[240,360,340,260],[190,200,190,260]],"water":[],"sand":[],"tee":{"x":103,"y":210},"cup":{"x":462,"y":210}}},
  {"id":67,"name":"Sand Trap 7-7","par":3,"targetStrokes":5,"ai":{"name":"Rookie Bot","level":8,"target":4},"arena":{"frictionMult":1.18,"sandMult":4.12,"windX":-4,"windY":-3,"cupR":10.5},"hole":{"name":"Sand Trap","par":2,"poly":[[40,80],[520,80],[520,340],[40,340]],"walls":[[40,80,520,80],[520,80,520,340],[520,340,40,340],[40,340,40,80]],"water":[[252,260,50,50]],"sand":[[200,100,160,80],[200,240,160,80]],"tee":{"x":82,"y":216},"cup":{"x":478,"y":204}}},
  {"id":68,"name":"Island Hop 7-8","par":4,"targetStrokes":6,"ai":{"name":"Caddy Chip","level":8,"target":4},"arena":{"frictionMult":1.18,"sandMult":4.12,"windX":0,"windY":0,"cupR":10.5},"hole":{"name":"Island Hop","par":3,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60],[210,200,210,260]],"water":[[170,60,60,120],[330,240,60,120]],"sand":[[250,170,60,60]],"tee":{"x":90,"y":306},"cup":{"x":470,"y":114}}},
  {"id":69,"name":"Long Corridor 7-9","par":3,"targetStrokes":5,"ai":{"name":"Green Joe","level":8,"target":3},"arena":{"frictionMult":1.18,"sandMult":4.12,"windX":4,"windY":3,"cupR":10.5},"hole":{"name":"Long Corridor","par":2,"poly":[[40,160],[520,160],[520,260],[40,260]],"walls":[[40,160,520,160],[520,160,520,260],[520,260,40,260],[40,260,40,160],[200,160,200,200],[360,220,360,260]],"water":[],"sand":[[260,170,40,30]],"tee":{"x":88,"y":216},"cup":{"x":472,"y":204}}},
  {"id":70,"name":"The Fork 7-10","par":4,"targetStrokes":6,"ai":{"name":"Putter Pam","level":8,"target":5},"arena":{"frictionMult":1.18,"sandMult":4.12,"windX":8,"windY":-3,"cupR":10.5},"hole":{"name":"The Fork","par":3,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60],[180,140,380,140],[180,140,180,280],[380,140,380,280],[230,200,230,260]],"water":[[200,160,160,100]],"sand":[],"tee":{"x":82,"y":222},"cup":{"x":478,"y":198}}},
  {"id":71,"name":"Open Lane 8-1","par":3,"targetStrokes":6,"ai":{"name":"Bunker Ben","level":8,"target":4},"arena":{"frictionMult":1.21,"sandMult":4.24,"windX":-8,"windY":-3,"cupR":10},"hole":{"name":"Open Lane","par":2,"poly":[[60,120],[500,120],[500,290],[60,290]],"walls":[[60,120,500,120],[500,120,500,290],[500,290,60,290],[60,290,60,120],[280,120,280,178],[280,232,280,290]],"water":[[252,260,50,50]],"sand":[[244,184,50,40]],"tee":{"x":97,"y":199},"cup":{"x":463,"y":211}}},
  {"id":72,"name":"Dogleg Bank 8-2","par":4,"targetStrokes":6,"ai":{"name":"Eagle Eve","level":8,"target":4},"arena":{"frictionMult":1.21,"sandMult":4.24,"windX":-4,"windY":0,"cupR":10},"hole":{"name":"Dogleg Bank","par":3,"poly":[[40,240],[40,360],[300,360],[420,240],[520,240],[520,60],[300,60],[300,240]],"walls":[[40,240,40,360],[40,360,300,360],[300,360,420,240],[420,240,520,240],[520,240,520,60],[520,60,300,60],[300,60,300,240],[40,240,300,240],[150,200,150,260]],"water":[],"sand":[],"tee":{"x":85,"y":294},"cup":{"x":470,"y":146}}},
  {"id":73,"name":"Twin Ponds 8-3","par":4,"targetStrokes":6,"ai":{"name":"Wind Walt","level":8,"target":4},"arena":{"frictionMult":1.21,"sandMult":4.24,"windX":0,"windY":3,"cupR":10},"hole":{"name":"Twin Ponds","par":3,"poly":[[40,60],[520,60],[520,340],[40,340]],"walls":[[40,60,520,60],[520,60,520,340],[520,340,40,340],[40,340,40,60]],"water":[[240,100,90,140],[240,284,90,56]],"sand":[[276,184,50,40]],"tee":{"x":103,"y":256},"cup":{"x":457,"y":268}}},
  {"id":74,"name":"Serpentine 8-4","par":5,"targetStrokes":7,"ai":{"name":"Pro Paige","level":8,"target":6},"arena":{"frictionMult":1.21,"sandMult":4.24,"windX":4,"windY":-3,"cupR":10},"hole":{"name":"Serpentine","par":4,"poly":[[40,60],[520,60],[520,370],[40,370]],"walls":[[40,60,520,60],[520,60,520,370],[520,370,40,370],[40,370,40,60],[40,280,440,280],[120,160,520,160],[170,200,170,260]],"water":[[252,260,50,50]],"sand":[],"tee":{"x":67,"y":325},"cup":{"x":103,"y":110}}},
  {"id":75,"name":"Bunker Alley 8-5","par":3,"targetStrokes":5,"ai":{"name":"Ace Aria","level":8,"target":3},"arena":{"frictionMult":1.21,"sandMult":4.24,"windX":8,"windY":0,"cupR":10},"hole":{"name":"Bunker Alley","par":2,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60]],"water":[[360,70,160,100]],"sand":[[185,75,55,55],[150,150,120,55]],"tee":{"x":85,"y":120},"cup":{"x":290,"y":108}}},
  {"id":76,"name":"Pinch Point 8-6","par":3,"targetStrokes":5,"ai":{"name":"Legend Leo","level":9,"target":3},"arena":{"frictionMult":1.21,"sandMult":4.24,"windX":-8,"windY":3,"cupR":10},"hole":{"name":"Pinch Point","par":2,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60],[240,60,340,160],[240,360,340,260],[190,200,190,260]],"water":[],"sand":[],"tee":{"x":103,"y":210},"cup":{"x":462,"y":210}}},
  {"id":77,"name":"Sand Trap 8-7","par":3,"targetStrokes":5,"ai":{"name":"Master Max","level":9,"target":4},"arena":{"frictionMult":1.21,"sandMult":4.24,"windX":-4,"windY":-3,"cupR":10},"hole":{"name":"Sand Trap","par":2,"poly":[[40,80],[520,80],[520,340],[40,340]],"walls":[[40,80,520,80],[520,80,520,340],[520,340,40,340],[40,340,40,80]],"water":[[252,260,50,50]],"sand":[[200,100,160,80],[200,240,160,80]],"tee":{"x":82,"y":216},"cup":{"x":478,"y":204}}},
  {"id":78,"name":"Island Hop 8-8","par":4,"targetStrokes":6,"ai":{"name":"Rookie Bot","level":9,"target":4},"arena":{"frictionMult":1.21,"sandMult":4.24,"windX":0,"windY":0,"cupR":10},"hole":{"name":"Island Hop","par":3,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60],[210,200,210,260]],"water":[[170,60,60,120],[330,240,60,120]],"sand":[[250,170,60,60]],"tee":{"x":90,"y":306},"cup":{"x":470,"y":114}}},
  {"id":79,"name":"Long Corridor 8-9","par":3,"targetStrokes":5,"ai":{"name":"Caddy Chip","level":9,"target":3},"arena":{"frictionMult":1.21,"sandMult":4.24,"windX":4,"windY":3,"cupR":10},"hole":{"name":"Long Corridor","par":2,"poly":[[40,160],[520,160],[520,260],[40,260]],"walls":[[40,160,520,160],[520,160,520,260],[520,260,40,260],[40,260,40,160],[200,160,200,200],[360,220,360,260]],"water":[],"sand":[[260,170,40,30]],"tee":{"x":88,"y":216},"cup":{"x":472,"y":204}}},
  {"id":80,"name":"The Fork 8-10","par":4,"targetStrokes":6,"ai":{"name":"Green Joe","level":9,"target":5},"arena":{"frictionMult":1.21,"sandMult":4.24,"windX":8,"windY":-3,"cupR":10},"hole":{"name":"The Fork","par":3,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60],[180,140,380,140],[180,140,180,280],[380,140,380,280],[230,200,230,260]],"water":[[200,160,160,100]],"sand":[],"tee":{"x":82,"y":222},"cup":{"x":478,"y":198}}},
  {"id":81,"name":"Open Lane 9-1","par":4,"targetStrokes":7,"ai":{"name":"Iron Ivy","level":9,"target":5},"arena":{"frictionMult":1.24,"sandMult":4.36,"windX":-8,"windY":-3,"cupR":10},"hole":{"name":"Open Lane","par":2,"poly":[[60,120],[500,120],[500,290],[60,290]],"walls":[[60,120,500,120],[500,120,500,290],[500,290,60,290],[60,290,60,120],[280,120,280,178],[280,232,280,290]],"water":[[252,260,50,50]],"sand":[[244,184,50,40]],"tee":{"x":97,"y":199},"cup":{"x":463,"y":211}}},
  {"id":82,"name":"Dogleg Bank 9-2","par":5,"targetStrokes":7,"ai":{"name":"Bunker Ben","level":9,"target":5},"arena":{"frictionMult":1.24,"sandMult":4.36,"windX":-4,"windY":0,"cupR":10},"hole":{"name":"Dogleg Bank","par":3,"poly":[[40,240],[40,360],[300,360],[420,240],[520,240],[520,60],[300,60],[300,240]],"walls":[[40,240,40,360],[40,360,300,360],[300,360,420,240],[420,240,520,240],[520,240,520,60],[520,60,300,60],[300,60,300,240],[40,240,300,240],[150,200,150,260]],"water":[],"sand":[[128,100,40,35]],"tee":{"x":85,"y":294},"cup":{"x":470,"y":146}}},
  {"id":83,"name":"Twin Ponds 9-3","par":5,"targetStrokes":7,"ai":{"name":"Eagle Eve","level":9,"target":5},"arena":{"frictionMult":1.24,"sandMult":4.36,"windX":0,"windY":3,"cupR":10},"hole":{"name":"Twin Ponds","par":3,"poly":[[40,60],[520,60],[520,340],[40,340]],"walls":[[40,60,520,60],[520,60,520,340],[520,340,40,340],[40,340,40,60]],"water":[[240,100,90,140],[240,284,90,56]],"sand":[[276,184,50,40]],"tee":{"x":103,"y":256},"cup":{"x":457,"y":268}}},
  {"id":84,"name":"Serpentine 9-4","par":6,"targetStrokes":8,"ai":{"name":"Wind Walt","level":9,"target":7},"arena":{"frictionMult":1.24,"sandMult":4.36,"windX":4,"windY":-3,"cupR":10},"hole":{"name":"Serpentine","par":4,"poly":[[40,60],[520,60],[520,370],[40,370]],"walls":[[40,60,520,60],[520,60,520,370],[520,370,40,370],[40,370,40,60],[40,280,440,280],[120,160,520,160],[170,200,170,260]],"water":[[252,260,50,50]],"sand":[],"tee":{"x":67,"y":325},"cup":{"x":103,"y":110}}},
  {"id":85,"name":"Bunker Alley 9-5","par":4,"targetStrokes":6,"ai":{"name":"Pro Paige","level":9,"target":4},"arena":{"frictionMult":1.24,"sandMult":4.36,"windX":8,"windY":0,"cupR":10},"hole":{"name":"Bunker Alley","par":2,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60]],"water":[[360,70,160,100]],"sand":[[185,75,55,55],[150,150,120,55],[152,100,40,35]],"tee":{"x":85,"y":120},"cup":{"x":290,"y":108}}},
  {"id":86,"name":"Pinch Point 9-6","par":4,"targetStrokes":6,"ai":{"name":"Ace Aria","level":10,"target":4},"arena":{"frictionMult":1.24,"sandMult":4.36,"windX":-8,"windY":3,"cupR":10},"hole":{"name":"Pinch Point","par":2,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60],[240,60,340,160],[240,360,340,260],[190,200,190,260]],"water":[],"sand":[],"tee":{"x":103,"y":210},"cup":{"x":462,"y":210}}},
  {"id":87,"name":"Sand Trap 9-7","par":4,"targetStrokes":6,"ai":{"name":"Legend Leo","level":10,"target":5},"arena":{"frictionMult":1.24,"sandMult":4.36,"windX":-4,"windY":-3,"cupR":10},"hole":{"name":"Sand Trap","par":2,"poly":[[40,80],[520,80],[520,340],[40,340]],"walls":[[40,80,520,80],[520,80,520,340],[520,340,40,340],[40,340,40,80]],"water":[[252,260,50,50]],"sand":[[200,100,160,80],[200,240,160,80]],"tee":{"x":82,"y":216},"cup":{"x":478,"y":204}}},
  {"id":88,"name":"Island Hop 9-8","par":5,"targetStrokes":7,"ai":{"name":"Master Max","level":10,"target":5},"arena":{"frictionMult":1.24,"sandMult":4.36,"windX":0,"windY":0,"cupR":10},"hole":{"name":"Island Hop","par":3,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60],[210,200,210,260]],"water":[[170,60,60,120],[330,240,60,120]],"sand":[[250,170,60,60],[176,100,40,35]],"tee":{"x":90,"y":306},"cup":{"x":470,"y":114}}},
  {"id":89,"name":"Long Corridor 9-9","par":4,"targetStrokes":6,"ai":{"name":"Rookie Bot","level":10,"target":4},"arena":{"frictionMult":1.24,"sandMult":4.36,"windX":4,"windY":3,"cupR":10},"hole":{"name":"Long Corridor","par":2,"poly":[[40,160],[520,160],[520,260],[40,260]],"walls":[[40,160,520,160],[520,160,520,260],[520,260,40,260],[40,260,40,160],[200,160,200,200],[360,220,360,260]],"water":[],"sand":[[260,170,40,30]],"tee":{"x":88,"y":216},"cup":{"x":472,"y":204}}},
  {"id":90,"name":"The Fork 9-10","par":5,"targetStrokes":7,"ai":{"name":"Caddy Chip","level":10,"target":6},"arena":{"frictionMult":1.24,"sandMult":4.36,"windX":8,"windY":-3,"cupR":10},"hole":{"name":"The Fork","par":3,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60],[180,140,380,140],[180,140,180,280],[380,140,380,280],[230,200,230,260]],"water":[[200,160,160,100]],"sand":[],"tee":{"x":82,"y":222},"cup":{"x":478,"y":198}}},
  {"id":91,"name":"Open Lane 10-1","par":4,"targetStrokes":7,"ai":{"name":"Putter Pam","level":10,"target":5},"arena":{"frictionMult":1.27,"sandMult":4.48,"windX":-8,"windY":-3,"cupR":10},"hole":{"name":"Open Lane","par":2,"poly":[[60,120],[500,120],[500,290],[60,290]],"walls":[[60,120,500,120],[500,120,500,290],[500,290,60,290],[60,290,60,120],[280,120,280,178],[280,232,280,290]],"water":[[252,260,50,50]],"sand":[[244,184,50,40]],"tee":{"x":97,"y":199},"cup":{"x":463,"y":211}}},
  {"id":92,"name":"Dogleg Bank 10-2","par":5,"targetStrokes":7,"ai":{"name":"Iron Ivy","level":10,"target":5},"arena":{"frictionMult":1.27,"sandMult":4.48,"windX":-4,"windY":0,"cupR":10},"hole":{"name":"Dogleg Bank","par":3,"poly":[[40,240],[40,360],[300,360],[420,240],[520,240],[520,60],[300,60],[300,240]],"walls":[[40,240,40,360],[40,360,300,360],[300,360,420,240],[420,240,520,240],[520,240,520,60],[520,60,300,60],[300,60,300,240],[40,240,300,240],[150,200,150,260]],"water":[],"sand":[[128,100,40,35]],"tee":{"x":85,"y":294},"cup":{"x":470,"y":146}}},
  {"id":93,"name":"Twin Ponds 10-3","par":5,"targetStrokes":7,"ai":{"name":"Bunker Ben","level":10,"target":5},"arena":{"frictionMult":1.27,"sandMult":4.48,"windX":0,"windY":3,"cupR":10},"hole":{"name":"Twin Ponds","par":3,"poly":[[40,60],[520,60],[520,340],[40,340]],"walls":[[40,60,520,60],[520,60,520,340],[520,340,40,340],[40,340,40,60]],"water":[[240,100,90,140],[240,284,90,56]],"sand":[[276,184,50,40]],"tee":{"x":103,"y":256},"cup":{"x":457,"y":268}}},
  {"id":94,"name":"Serpentine 10-4","par":6,"targetStrokes":8,"ai":{"name":"Eagle Eve","level":10,"target":7},"arena":{"frictionMult":1.27,"sandMult":4.48,"windX":4,"windY":-3,"cupR":10},"hole":{"name":"Serpentine","par":4,"poly":[[40,60],[520,60],[520,370],[40,370]],"walls":[[40,60,520,60],[520,60,520,370],[520,370,40,370],[40,370,40,60],[40,280,440,280],[120,160,520,160],[170,200,170,260]],"water":[[252,260,50,50]],"sand":[],"tee":{"x":67,"y":325},"cup":{"x":103,"y":110}}},
  {"id":95,"name":"Bunker Alley 10-5","par":4,"targetStrokes":6,"ai":{"name":"Wind Walt","level":10,"target":4},"arena":{"frictionMult":1.27,"sandMult":4.48,"windX":8,"windY":0,"cupR":10},"hole":{"name":"Bunker Alley","par":2,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60]],"water":[[360,70,160,100]],"sand":[[185,75,55,55],[150,150,120,55],[152,100,40,35]],"tee":{"x":85,"y":120},"cup":{"x":290,"y":108}}},
  {"id":96,"name":"Pinch Point 10-6","par":4,"targetStrokes":6,"ai":{"name":"Pro Paige","level":10,"target":4},"arena":{"frictionMult":1.27,"sandMult":4.48,"windX":-8,"windY":3,"cupR":10},"hole":{"name":"Pinch Point","par":2,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60],[240,60,340,160],[240,360,340,260],[190,200,190,260]],"water":[],"sand":[],"tee":{"x":103,"y":210},"cup":{"x":462,"y":210}}},
  {"id":97,"name":"Sand Trap 10-7","par":4,"targetStrokes":6,"ai":{"name":"Ace Aria","level":10,"target":5},"arena":{"frictionMult":1.27,"sandMult":4.48,"windX":-4,"windY":-3,"cupR":10},"hole":{"name":"Sand Trap","par":2,"poly":[[40,80],[520,80],[520,340],[40,340]],"walls":[[40,80,520,80],[520,80,520,340],[520,340,40,340],[40,340,40,80]],"water":[[252,260,50,50]],"sand":[[200,100,160,80],[200,240,160,80]],"tee":{"x":82,"y":216},"cup":{"x":478,"y":204}}},
  {"id":98,"name":"Island Hop 10-8","par":5,"targetStrokes":7,"ai":{"name":"Legend Leo","level":10,"target":5},"arena":{"frictionMult":1.27,"sandMult":4.48,"windX":0,"windY":0,"cupR":10},"hole":{"name":"Island Hop","par":3,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60],[210,200,210,260]],"water":[[170,60,60,120],[330,240,60,120]],"sand":[[250,170,60,60],[176,100,40,35]],"tee":{"x":90,"y":306},"cup":{"x":470,"y":114}}},
  {"id":99,"name":"Long Corridor 10-9","par":4,"targetStrokes":6,"ai":{"name":"Master Max","level":10,"target":4},"arena":{"frictionMult":1.27,"sandMult":4.48,"windX":4,"windY":3,"cupR":10},"hole":{"name":"Long Corridor","par":2,"poly":[[40,160],[520,160],[520,260],[40,260]],"walls":[[40,160,520,160],[520,160,520,260],[520,260,40,260],[40,260,40,160],[200,160,200,200],[360,220,360,260]],"water":[],"sand":[[260,170,40,30]],"tee":{"x":88,"y":216},"cup":{"x":472,"y":204}}},
  {"id":100,"name":"The Fork 10-10","par":5,"targetStrokes":7,"ai":{"name":"Rookie Bot","level":10,"target":6},"arena":{"frictionMult":1.27,"sandMult":4.48,"windX":8,"windY":-3,"cupR":10},"hole":{"name":"The Fork","par":3,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60],[180,140,380,140],[180,140,180,280],[380,140,380,280],[230,200,230,260]],"water":[[200,160,160,100]],"sand":[],"tee":{"x":82,"y":222},"cup":{"x":478,"y":198}}}
];

/* Base hole geometries for the endless generator (101+). */
const GEN_BASES = [
  {name:'Open Lane', par:2, poly:[[60,120],[500,120],[500,290],[60,290]], walls:[[60,120,500,120],[500,120,500,290],[500,290,60,290],[60,290,60,120],[280,120,280,178],[280,232,280,290]], water:[], sand:[], tee:{x:105,y:205}, cup:{x:455,y:205}},
  {name:'Dogleg Bank', par:3, poly:[[40,240],[40,360],[300,360],[420,240],[520,240],[520,60],[300,60],[300,240]], walls:[[40,240,40,360],[40,360,300,360],[300,360,420,240],[420,240,520,240],[520,240,520,60],[520,60,300,60],[300,60,300,240],[40,240,300,240]], water:[], sand:[], tee:{x:85,y:300}, cup:{x:470,y:140}},
  {name:'Twin Ponds', par:3, poly:[[40,60],[520,60],[520,340],[40,340]], walls:[[40,60,520,60],[520,60,520,340],[520,340,40,340],[40,340,40,60]], water:[[240,100,90,140],[240,284,90,56]], sand:[], tee:{x:95,y:262}, cup:{x:465,y:262}},
  {name:'Serpentine', par:4, poly:[[40,60],[520,60],[520,370],[40,370]], walls:[[40,60,520,60],[520,60,520,370],[520,370,40,370],[40,370,40,60],[40,280,440,280],[120,160,520,160]], water:[], sand:[], tee:{x:75,y:325}, cup:{x:95,y:110}},
  {name:'Bunker Alley', par:2, poly:[[40,60],[520,60],[520,360],[40,360]], walls:[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60]], water:[[360,70,160,100]], sand:[[185,75,55,55],[150,150,120,55]], tee:{x:85,y:120}, cup:{x:290,y:108}},
  {name:'Pinch Point', par:2, poly:[[40,60],[520,60],[520,360],[40,360]], walls:[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60],[240,60,340,160],[240,360,340,260]], water:[], sand:[], tee:{x:95,y:210}, cup:{x:470,y:210}},
  {name:'Sand Trap', par:2, poly:[[40,80],[520,80],[520,340],[40,340]], walls:[[40,80,520,80],[520,80,520,340],[520,340,40,340],[40,340,40,80]], water:[], sand:[[200,100,160,80],[200,240,160,80]], tee:{x:90,y:210}, cup:{x:470,y:210}},
  {name:'Island Hop', par:3, poly:[[40,60],[520,60],[520,360],[40,360]], walls:[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60]], water:[[170,60,60,120],[330,240,60,120]], sand:[[250,170,60,60]], tee:{x:90,y:300}, cup:{x:470,y:120}},
  {name:'Long Corridor', par:2, poly:[[40,160],[520,160],[520,260],[40,260]], walls:[[40,160,520,160],[520,160,520,260],[520,260,40,260],[40,260,40,160],[200,160,200,200],[360,220,360,260]], water:[], sand:[[260,170,40,30]], tee:{x:80,y:210}, cup:{x:480,y:210}},
  {name:'The Fork', par:3, poly:[[40,60],[520,60],[520,360],[40,360]], walls:[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60],[180,140,380,140],[180,140,180,280],[380,140,380,280]], water:[[200,160,160,100]], sand:[], tee:{x:90,y:210}, cup:{x:470,y:210}}
];
const AI_NAMES = ['Rookie Bot','Caddy Chip','Green Joe','Putter Pam','Iron Ivy','Bunker Ben','Eagle Eve','Wind Walt','Pro Paige','Ace Aria','Legend Leo','Master Max'];

function clone(v) { return JSON.parse(JSON.stringify(v)); }
function seededRand(n) {
    let x = (n | 0) ^ 0x6d2b79f5;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
}
function pickSeeded(arr, n) { return arr[Math.floor(seededRand(n) * arr.length) % arr.length]; }

function makeLevelDef(raw) {
    const hole = clone(raw.hole);
    const arena = Object.assign({ frictionMult: 1, sandMult: SAND_MULT_DEFAULT, windX: 0, windY: 0, cupR: CUP_R_DEFAULT }, raw.arena || {});
    return {
        id: raw.id,
        name: raw.name,
        par: raw.par,
        targetStrokes: raw.targetStrokes,
        ai: Object.assign({ name: "Rival", level: 1, target: raw.par }, raw.ai || {}),
        arena,
        hole,
    };
}

function generateLevel(levelNum) {
    const n = Math.max(101, levelNum | 0);
    const base = clone(GEN_BASES[(n - 101) % GEN_BASES.length]);
    const tier = Math.floor((n - 101) / 10);
    const v = (n - 101) % 10;
    const dx = ((v % 3) - 1) * (6 + (n % 5));
    const dy = (Math.floor(v / 3) - 1) * (4 + (n % 3));
    base.tee = { x: Math.max(60, Math.min(500, base.tee.x + dx)), y: Math.max(80, Math.min(340, base.tee.y + dy)) };
    base.cup = { x: Math.max(60, Math.min(500, base.cup.x - dx)), y: Math.max(80, Math.min(340, base.cup.y - dy)) };
    if (tier >= 1 && base.sand.length === 0 && v % 2 === 0) base.sand.push([250 + dx, 185 + dy, 55, 40]);
    if (tier >= 2 && base.water.length === 0 && v % 3 === 0) base.water.push([255 + dx, 255, 55, 50]);
    if (v % 2 === 1) base.walls.push([150 + ((n * 7) % 180), 200, 150 + ((n * 7) % 180), 260]);
    if (tier >= 3 && v % 4 === 1) base.sand.push([120 + (n % 60), 100, 40, 35]);
    const par = base.par + Math.min(3, Math.floor(tier / 2)) + (v >= 7 ? 1 : 0);
    const targetStrokes = par + 2 + (v % 4 === 0 ? 1 : 0);
    const aiTarget = Math.max(1, par + (v % 3 === 0 ? 1 : 0));
    const cupR = Math.max(9, 11 - Math.min(2, tier * 0.2));
    const frictionMult = Math.min(1.45, 1 + (Math.min(tier, 10) * 0.03));
    const sandMult = Math.min(5.2, SAND_MULT_DEFAULT + Math.min(tier, 10) * 0.12);
    const windCap = Math.min(10, 4 + tier);
    const windX = ((v % 5) - 2) * Math.min(windCap, 2 + tier);
    const windY = tier >= 2 ? ((v % 3) - 1) * Math.min(4, 1 + Math.floor(tier / 2)) : 0;
    const ai = { name: pickSeeded(AI_NAMES, n), level: Math.min(10, 1 + Math.min(tier, 8) + (v > 4 ? 1 : 0)), target: aiTarget };
    return makeLevelDef({
        id: n,
        name: base.name + " Endless " + n,
        par,
        targetStrokes,
        ai,
        arena: { frictionMult: +frictionMult.toFixed(2), sandMult: +sandMult.toFixed(2), windX, windY, cupR: +cupR.toFixed(2) },
        hole: base,
    });
}

function getLevelDef(levelNum) {
    const n = Math.max(1, levelNum | 0);
    if (n <= LEVELS.length) return makeLevelDef(LEVELS[n - 1]);
    return generateLevel(n);
}

/* Legacy 6-hole course kept for _test compatibility (original holes). */
const HOLES = [
    { name: "Open Lane", par: 2, poly: [[60,120],[500,120],[500,290],[60,290]], walls: [[60,120,500,120],[500,120,500,290],[500,290,60,290],[60,290,60,120],[280,120,280,178],[280,232,280,290]], water: [], sand: [], tee: {x:105,y:205}, cup: {x:455,y:205} },
    { name: "Dogleg Bank", par: 3, poly: [[40,240],[40,360],[300,360],[420,240],[520,240],[520,60],[300,60],[300,240]], walls: [[40,240,40,360],[40,360,300,360],[300,360,420,240],[420,240,520,240],[520,240,520,60],[520,60,300,60],[300,60,300,240],[40,240,300,240]], water: [], sand: [], tee: {x:85,y:300}, cup: {x:470,y:140} },
    { name: "Twin Ponds", par: 3, poly: [[40,60],[520,60],[520,340],[40,340]], walls: [[40,60,520,60],[520,60,520,340],[520,340,40,340],[40,340,40,60]], water: [[240,100,90,140],[240,284,90,56]], sand: [], tee: {x:95,y:262}, cup: {x:465,y:262} },
    { name: "Serpentine", par: 4, poly: [[40,60],[520,60],[520,370],[40,370]], walls: [[40,60,520,60],[520,60,520,370],[520,370,40,370],[40,370,40,60],[40,280,440,280],[120,160,520,160]], water: [], sand: [], tee: {x:75,y:325}, cup: {x:95,y:110} },
    { name: "Bunker Alley", par: 2, poly: [[40,60],[520,60],[520,360],[40,360]], walls: [[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60]], water: [[360,70,160,100]], sand: [[185,75,55,55],[150,150,120,55]], tee: {x:85,y:120}, cup: {x:290,y:108} },
    { name: "Pinch Point", par: 2, poly: [[40,60],[520,60],[520,360],[40,360]], walls: [[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60],[240,60,340,160],[240,360,340,260]], water: [], sand: [], tee: {x:95,y:210}, cup: {x:470,y:210} },
];
const PAR_TOTAL = HOLES.reduce((s, h) => s + h.par, 0);

function clamp01(v) {
    return v < 0 ? 0 : v > 1 ? 1 : v;
}
function shotSpeed(power) {
    return MIN_SHOT + (MAX_SHOT - MIN_SHOT) * clamp01(power);
}

function closestOnSeg(px, py, ax, ay, bx, by) {
    const abx = bx - ax,
        aby = by - ay;
    const len = abx * abx + aby * aby;
    let t = len > 0 ? ((px - ax) * abx + (py - ay) * aby) / len : 0;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    return { x: ax + abx * t, y: ay + aby * t };
}

/* shared physics step: friction, wind, wall reflections (any angle),
  water detection, cup capture. Mutates st, returns an event:
  "" | "water" | "cup". st = {x,y,vx,vy,walls,waters,sands,cup,arena} */
function stepBall(st, dtMs) {
    const dt = Math.max(0, Math.min(100, dtMs)) / 1000;
    const n = Math.max(1, Math.ceil(dt * 120));
    const h = dt / n;
    const arena = st.arena || {};
    const frictionMult = typeof arena.frictionMult === "number" ? arena.frictionMult : 1;
    const sandMult = typeof arena.sandMult === "number" ? arena.sandMult : SAND_MULT_DEFAULT;
    const windX = typeof arena.windX === "number" ? arena.windX : 0;
    const windY = typeof arena.windY === "number" ? arena.windY : 0;
    const cupR = typeof arena.cupR === "number" ? arena.cupR : CUP_R_DEFAULT;
    for (let i = 0; i < n; i++) {
        if (st.holed) return "cup";
        // wind applies as gentle acceleration
        st.vx += windX * h;
        st.vy += windY * h;
        st.x += st.vx * h;
        st.y += st.vy * h;
        /* walls: reflect off the closest point of each segment */
        const walls = st.walls || [];
        for (let k = 0; k < walls.length; k++) {
            const w = walls[k];
            const q = closestOnSeg(st.x, st.y, w[0], w[1], w[2], w[3]);
            let dx = st.x - q.x,
                dy = st.y - q.y;
            let d = Math.hypot(dx, dy);
            if (d < R) {
                if (d < 0.0001) {
                    dx = 1;
                    dy = 0;
                    d = 1;
                }
                const nx = dx / d,
                    ny = dy / d;
                st.x = q.x + nx * R;
                st.y = q.y + ny * R;
                const vn = st.vx * nx + st.vy * ny;
                if (vn < 0) {
                    st.vx -= (1 + WALL_E) * vn * nx;
                    st.vy -= (1 + WALL_E) * vn * ny;
                }
            }
        }
        /* water: penalty is applied by the caller (ball reset) */
        const waters = st.waters || [];
        for (let k = 0; k < waters.length; k++) {
            const r = waters[k];
            if (
                st.x > r[0] &&
                st.x < r[0] + r[2] &&
                st.y > r[1] &&
                st.y < r[1] + r[3]
            ) {
                st.vx = 0;
                st.vy = 0;
                return "water";
            }
        }
        /* cup capture: close enough and not too fast */
        const cd = Math.hypot(st.x - st.cup.x, st.y - st.cup.y);
        const sp = Math.hypot(st.vx, st.vy);
        if (cd < cupR && sp < CAPTURE_SPEED) {
            st.vx = 0;
            st.vy = 0;
            st.holed = true;
            st.x = st.cup.x;
            st.y = st.cup.y;
            return "cup";
        }
        /* rolling friction (stronger in sand) */
        const sands = st.sands || [];
        let inSand = false;
        for (let k = 0; k < sands.length; k++) {
            const s = sands[k];
            if (
                st.x > s[0] &&
                st.x < s[0] + s[2] &&
                st.y > s[1] &&
                st.y < s[1] + s[3]
            ) {
                inSand = true;
                break;
            }
        }
        const dec =
            (FRICTION_BASE * frictionMult + FRICTION_K * sp) * (inSand ? sandMult : 1) * h;
        const ns = Math.max(0, sp - dec);
        if (ns < STOP_SPEED) {
            st.vx = 0;
            st.vy = 0;
        } else if (sp > 0) {
            const f = ns / sp;
            st.vx *= f;
            st.vy *= f;
        }
    }
    return "";
}

/* play a hole with scripted shots (fixed 16ms steps, deterministic).
  shots: [{angle, power}, ...] with angle in degrees (0 = right,
  90 = down). Returns {strokes, holed, capped, splashes, x, y}. */
function simulateHole(holeIdx, shots) {
    const h = HOLES[holeIdx];
    const st = {
        x: h.tee.x,
        y: h.tee.y,
        vx: 0,
        vy: 0,
        holed: false,
        walls: h.walls,
        waters: h.water,
        sands: h.sand,
        cup: h.cup,
        arena: {},
    };
    let strokes = 0,
        splashes = 0,
        capped = false;
    for (let i = 0; i < shots.length; i++) {
        if (st.holed) break;
        strokes++;
        const s = shots[i];
        const v = shotSpeed(s.power);
        const a = (s.angle * Math.PI) / 180;
        const sx = st.x,
            sy = st.y;
        st.vx = Math.cos(a) * v;
        st.vy = Math.sin(a) * v;
        let guard = 0;
        while (guard++ < 2500) {
            const ev = stepBall(st, 16);
            if (ev === "cup") break;
            if (ev === "water") {
                strokes++;
                splashes++;
                st.x = sx;
                st.y = sy;
                st.vx = 0;
                st.vy = 0;
                break;
            }
            if (st.vx === 0 && st.vy === 0) break;
        }
        if (!st.holed && strokes >= STROKE_CAP) {
            capped = true;
            break;
        }
    }
    return {
        strokes: strokes,
        holed: !!st.holed,
        capped: capped,
        splashes: splashes,
        x: st.x,
        y: st.y,
    };
}

/* scripted completions, one list per hole, found by power search
  over the same stepBall physics; each proves the hole can be
  finished (total 10 strokes, well under the win limit of 20) */
const SOLUTIONS = [
    [{ angle: 0, power: 0.85 }],
    [
        { angle: 0, power: 0.78 },
        { angle: 322, power: 0.29 },
    ],
    [{ angle: 0, power: 0.9 }],
    [
        { angle: 0, power: 0.86 },
        { angle: 270, power: 0.1 },
        { angle: 180, power: 0.78 },
        { angle: 264.3, power: 0.3 },
    ],
    [{ angle: 356.6, power: 0.85 }],
    [{ angle: 0, power: 0.9 }],
];

export const _test = {
    HOLES,
    PAR_TOTAL,
    STROKE_CAP,
    R,
    CUP_R: CUP_R_DEFAULT,
    CAPTURE_SPEED,
    MIN_SHOT,
    MAX_SHOT,
    shotSpeed,
    stepBall,
    simulateHole,
    SOLUTIONS,
    LEVELS,
    getLevelDef,
    generateLevel,
};

/* ---------------- module ---------------- */
export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"golf-mini"), GAME_CSS);
    const { category = META.category, onExit = () => {} } = context;
    const fx = (n) => (Math.round(n * 10) / 10).toFixed(1);
    const VIEW = { x: 0, y: 40, w: VW, h: 340 };
    let destroyed = false;

    /* ---------- shell (UI kit): HUD, info, overlays ---------- */
    const ui = createGameShell(root, {
        prefix: "gm",
        category,
        hud: {
            values: { round: "1/100", score: "0", best: "—", time: "Aim" },
        },
        info: [
            {
                raw: '<span class="gui-chip gm-status"><i class="gui-dot on"></i><span data-hud="status">Ready</span></span>',
            },
            { raw: '<span class="gui-chip">PAR <b data-hud="par">2</b></span>' },
            { raw: '<span class="gui-chip">TARGET <b data-hud="target">4</b></span>' },
            { raw: '<span class="gui-chip">STROKES <b data-hud="strokes">0</b></span>' },
            { raw: '<span class="gui-chip">RIVAL <b data-hud="rival">-</b></span>' },
            { raw: '<span class="gui-chip">WIND <b data-hud="wind">0,0</b></span>' },
        ],
        board: {
            type: "builder",
            build(board, { mk }) {
                /* tight viewBox: the course fills the board instead of
                   floating in a tall empty canvas */
                const svg = mk("svg", {
                    viewBox: `${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}`,
                    preserveAspectRatio: "xMidYMid meet",
                    class: "gm-svg",
                    "aria-label": "Mini golf course",
                }, board);
                const courseG = mk("g", { "data-el": "course" }, svg);
                const aimG = mk("g", { "data-el": "aimG", visibility: "hidden" }, svg);
                const aimLine = mk("line", {
                    class: "gm-aim", "data-el": "aimLine", x1: 10, y1: 0, x2: 50, y2: 0,
                }, aimG);
                const aimHead = mk("polygon", {
                    class: "gm-aimhead", "data-el": "aimHead", points: "50,-6 64,0 50,6",
                }, aimG);
                const ballEl = mk("circle", { class: "gm-ball", "data-el": "ball", r: R }, svg);
                const meter = mk("g", { class: "gm-meter" }, svg);
                mk("text", { class: "gm-txt", x: 14, y: 112, "font-size": 11, fill: "#9ca3af", text: "Pwr" }, meter);
                mk("rect", { class: "gm-power", x: 6, y: 120, width: 16, height: 200, rx: 4 }, meter);
                const powerFill = mk("rect", {
                    class: "gm-powerfill", "data-el": "powerFill", x: 8.5, y: 318, width: 11, height: 0,
                }, meter);
                const powerTxt = mk("text", {
                    class: "gm-txt", "data-el": "powerTxt", x: 14, y: 338, "font-size": 11,
                    fill: "#9ca3af", text: "0",
                }, meter);
                mk("text", {
                    class: "gm-txt gm-hint", x: 14, y: 364, "font-size": 9,
                    fill: "#6b7280", text: "HOLD & RELEASE",
                }, meter);
                return { svg, courseG, aimG, aimLine, aimHead, ballEl, powerFill, powerTxt };
            },
        },
        overlays: {
            help: {
                title: "How to play",
                closeLabel: "Close", closeAction: "help-close",
                sections: [
                    {
                        title: "Desktop", items: [
                            "Move the mouse over the course to point the aim arrow.",
                            "Hold the left mouse button to charge the power bar, release to putt. Keep moving the mouse while holding to fine-tune the aim.",
                            '<span class="gui-kbd">H</span> help · <span class="gui-kbd">C</span> cheats · <span class="gui-kbd">P</span> pause.',
                        ],
                    },
                    {
                        title: "Mobile", items: [
                            "Touch and drag on the course to aim, keep holding to charge, then release to putt.",
                        ],
                    },
                    {
                        title: "Campaign", items: [
                            "100 handcrafted levels (drills/matches). Each level has a par, target strokes, rival AI score, and arena conditions (wind/sand/cup).",
                            "Hole the ball within the target strokes to clear the level. Water adds a penalty stroke; sand slows the ball.",
                            `Each level is capped at ${STROKE_CAP} strokes.`,
                            "Level 101+ is endless with generated challenges and conditions.",
                        ],
                    },
                ],
                note: "Press H to reopen this guide",
                primary: "Got it", primaryAction: "help-close",
            },
            cheats: {
                title: "Cheats",
                closeLabel: "Close", closeAction: "cheat-close",
                toggles: [
                    { key: "cheat", value: "noCap", label: "Ignore stroke cap" },
                    { key: "cheat", value: "noPenalty", label: "No water penalty" },
                    { key: "cheat", value: "maxPower", label: "Always full power" },
                ],
                cardActions: [
                    { key: "cheatact", value: "skip", label: "Skip to next level" },
                    { key: "cheatact", value: "sink", label: "Sink current ball" },
                    { key: "cheatact", value: "reset", label: "Reset strokes" },
                ],
            },
            pause: { title: "Paused", primary: "Resume", primaryAction: "resume" },
            over: {
                title: '<span data-ov="title">Level complete</span>',
                body: '<p class="gm-sub" data-ov="reason"></p>',
                primary: "Next level", primaryAction: "next",
            },
        },
    });

    /* ---------- refs ---------- */
    const $ = (s) => root.querySelector(s);
    const svg = ui.svg;
    const board = ui.board;
    const courseG = ui.courseG;
    const aimG = ui.aimG;
    const aimLine = ui.aimLine;
    const aimHead = ui.aimHead;
    const ballEl = ui.ballEl;
    const powerFill = ui.powerFill;
    const powerTxt = ui.powerTxt;
    const hudStatus = $('[data-hud="status"]');
    const ovTitle = $('[data-ov="title"]');
    const ovReason = $('[data-ov="reason"]');
    const overPrimary = root.querySelector('[data-ui-action="next"]');

    /* ---------- progress (versioned, resets old progress) ---------- */
    function loadProgress() {
        try {
            const raw = JSON.parse(localStorage.getItem(PROGRESS_KEY) || "null");
            if (raw && raw.version === 2 && Number.isFinite(raw.unlocked)) {
                return {
                    version: 2,
                    unlocked: Math.max(1, Math.floor(raw.unlocked)),
                    best: raw.best && typeof raw.best === "object" ? raw.best : {},
                };
            }
        } catch (_) { /* ignore */ }
        return { version: 2, unlocked: 1, best: {} };
    }
    function saveProgress() {
        try { localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress)); } catch (_) { /* storage blocked */ }
    }
    let progress = loadProgress();
    // ensure old key does not drive UI; we intentionally ignore golfMiniBest

    /* ---------- state ---------- */
    let started = false,
        over = false;
    let paused = false,
        cheatsOpen = false,
        helpOpen = true; /* How to play is always the first thing on entry */
    const cheats = { noCap: false, noPenalty: false, maxPower: false };
    let mode = "aim"; /* aim | roll | between | done */
    let levelNum = Math.max(1, progress.unlocked || 1);
    let levelDef = getLevelDef(levelNum);
    let strokes = 0;
    let aimAngle = 0,
        charging = false,
        phase = 0,
        power = 0;
    let st = null,
        shotStart = { x: 0, y: 0 };
    let betweenT = 0;
    let rafId = 0,
        lastT = 0,
        acc = 0;

    /* ---------- rendering ---------- */
    function currentBest() {
        const b = progress.best && progress.best[String(levelNum)];
        return Number.isFinite(b) && b > 0 ? b : null;
    }
    function syncOverlays() {
        ui.overlay("help").hidden = !helpOpen;
        ui.overlay("cheats").hidden = !cheatsOpen || helpOpen;
        ui.overlay("pause").hidden = !paused || cheatsOpen || helpOpen;
        ui.overlay("over").hidden = !over || cheatsOpen || helpOpen || paused;
    }
    function hud() {
        const totalLabel = levelNum > 100 ? "∞" : "100";
        ui.setChip("round", `${levelNum}/${totalLabel}`);
        ui.setChip("score", String(strokes));
        const b = currentBest();
        ui.setChip("best", b == null ? "—" : String(b));
        ui.setChip("time", over ? "Done" : mode === "roll" ? "Roll" : mode === "between" ? "Next" : "Aim");
        ui.setChip("par", String(levelDef.par));
        ui.setChip("target", String(levelDef.targetStrokes));
        ui.setChip("strokes", String(strokes));
        ui.setChip("aim", `${Math.round(aimAngle)}°`);
        ui.setChip("rival", `${levelDef.ai.name} (${levelDef.ai.target})`);
        const w = levelDef.arena || {};
        ui.setChip("wind", `${w.windX || 0},${w.windY || 0}`);
        ui.setButton("pause", {
            label: paused ? "Resume" : "Pause",
            icon: paused ? "play" : "pause",
            disabled: !started || over,
        });
        ui.setButton("cheats", { active: Object.keys(cheats).some((k) => cheats[k]) });
        syncOverlays();
    }
    function banner(msg) {
        hudStatus.textContent = msg;
        hudStatus.setAttribute("title", msg);
    }
    function caption() {
        ui.setChip("aim", `${Math.round(aimAngle)}°`);
    }
    function renderCourse() {
        const h = levelDef.hole;
        const mk = ui.mk;
        const nodes = [
            mk("polygon", { class: "gm-fair", points: h.poly.map((p) => p.join(",")).join(" ") }),
        ];
        for (const r of h.sand) {
            nodes.push(mk("rect", { class: "gm-sand", x: r[0], y: r[1], width: r[2], height: r[3] }));
        }
        for (const r of h.water) {
            nodes.push(mk("rect", { class: "gm-water", x: r[0], y: r[1], width: r[2], height: r[3] }));
            nodes.push(mk("line", {
                class: "gm-wave", x1: r[0] + 8, y1: r[1] + r[3] * 0.4,
                x2: r[0] + r[2] - 8, y2: r[1] + r[3] * 0.4,
            }));
        }
        for (const wseg of h.walls) {
            nodes.push(mk("line", { class: "gm-wall", x1: wseg[0], y1: wseg[1], x2: wseg[2], y2: wseg[3] }));
        }
        nodes.push(mk("circle", { class: "gm-tee", cx: h.tee.x, cy: h.tee.y, r: 3 }));
        const cupR = (levelDef.arena && levelDef.arena.cupR) || CUP_R_DEFAULT;
        nodes.push(mk("circle", { class: "gm-cup", cx: h.cup.x, cy: h.cup.y, r: cupR }));
        nodes.push(mk("line", {
            class: "gm-pole", x1: h.cup.x, y1: h.cup.y - 4,
            x2: h.cup.x, y2: h.cup.y - 30,
        }));
        nodes.push(mk("polygon", {
            class: "gm-flag",
            points: `${h.cup.x},${h.cup.y - 30} ${h.cup.x + 16},${h.cup.y - 24} ${h.cup.x},${h.cup.y - 18}`,
        }));
        // level label
        nodes.push(mk("text", {
            class: "gm-txt", x: 280, y: 78, "font-size": 12, fill: "#d1fae5", text: `L${levelNum}: ${levelDef.name}`,
        }));
        courseG.replaceChildren(...nodes);
    }
    function renderBall() {
        ballEl.setAttribute("cx", fx(st.x));
        ballEl.setAttribute("cy", fx(st.y));
    }
    function renderAim() {
        if (mode !== "aim" || !st || st.holed || paused || cheatsOpen || helpOpen) {
            aimG.setAttribute("visibility", "hidden");
            return;
        }
        aimG.setAttribute("visibility", "visible");
        aimG.setAttribute(
            "transform",
            `translate(${fx(st.x)},${fx(st.y)}) rotate(${fx(aimAngle)})`,
        );
        const len = 26 + 40 * (charging ? power : 0);
        aimLine.setAttribute("x2", String(10 + len));
        aimHead.setAttribute("points", `${10 + len},-6 ${22 + len},0 ${10 + len},6`);
    }
    function renderPower() {
        const p = charging ? power : 0;
        powerFill.setAttribute("y", String(318 - 194 * p));
        powerFill.setAttribute("height", String(194 * p));
        powerFill.setAttribute("fill", p < 0.5 ? "#a3e635" : p < 0.8 ? "#fbbf24" : "#f87171");
        powerTxt.textContent = String(Math.round(p * 100));
    }
    /* ---------- flow ---------- */
    function setAim(a) {
        aimAngle = (a + 720) % 360;
        caption();
        renderAim();
    }
    function startCharge() {
        if (charging || mode !== "aim" || !started || over || !st || st.holed || frozen()) return;
        charging = true;
        phase = 0;
        power = 0;
    }
    function releaseCharge() {
        if (!charging) return;
        charging = false;
        if (mode === "aim" && started && !over && !paused) putt();
    }
    function putt() {
        if (mode !== "aim" || !st || st.holed) return;
        strokes++;
        shotStart = { x: st.x, y: st.y };
        const v = shotSpeed(cheats.maxPower ? 1 : power);
        const a = (aimAngle * Math.PI) / 180;
        st.vx = Math.cos(a) * v;
        st.vy = Math.sin(a) * v;
        power = 0;
        phase = 0;
        renderPower();
        mode = "roll";
        acc = 0;
        banner("Rolling...");
        renderAim();
        hud();
    }
    function onWater() {
        if (!cheats.noPenalty) strokes++;
        banner(
            cheats.noPenalty
                ? "Splash! No penalty (cheat) - ball back at the last spot."
                : "Splash! One stroke penalty - ball back at the last spot.",
        );
        st.x = shotStart.x;
        st.y = shotStart.y;
        st.vx = 0;
        st.vy = 0;
        renderBall();
        if (!cheats.noCap && strokes >= STROKE_CAP && !st.holed) return capOut();
        mode = "aim";
        hud();
        renderAim();
    }
    function onCup() {
        renderBall();
        const cleared = strokes <= levelDef.targetStrokes;
        const beatAi = strokes <= (levelDef.ai && levelDef.ai.target != null ? levelDef.ai.target : levelDef.par);
        if (cleared) {
            const prev = currentBest();
            if (prev == null || strokes < prev) {
                progress.best[String(levelNum)] = strokes;
            }
            if (levelNum >= progress.unlocked) {
                progress.unlocked = Math.max(progress.unlocked, levelNum + 1);
            }
            saveProgress();
            banner(`In the cup! Level ${levelNum} cleared in ${strokes} stroke${strokes === 1 ? "" : "s"} (par ${levelDef.par}).`);
            showLevelResult(true, beatAi);
        } else {
            // holed but over target: treat as failed challenge
            banner(`Holed in ${strokes}, but target was ${levelDef.targetStrokes}. Try again.`);
            showLevelResult(false, beatAi);
        }
    }
    function onStopped() {
        if (!cheats.noCap && strokes >= STROKE_CAP) return capOut();
        mode = "aim";
        banner(`Stroke ${strokes} done. Line up the next one.`);
        renderAim();
        hud();
    }
    function capOut() {
        banner(`Stroke cap of ${STROKE_CAP} reached on level ${levelNum} - challenge failed.`);
        showLevelResult(false, false);
    }
    function showLevelResult(cleared, beatAi) {
        over = true;
        mode = "done";
        stopLoop();
        const ai = levelDef.ai || {};
        const rivalLine = `Rival ${ai.name || "AI"} (Lv ${ai.level || 1}) target: ${ai.target ?? levelDef.par}.`;
        const wind = levelDef.arena || {};
        const cond = `Wind ${wind.windX || 0},${wind.windY || 0} · Cup R ${wind.cupR || CUP_R_DEFAULT} · Friction x${wind.frictionMult || 1}.`;
        let reason = `Level ${levelNum} "${levelDef.name}" — ${strokes} stroke${strokes === 1 ? "" : "s"} (par ${levelDef.par}, target ${levelDef.targetStrokes}).<br>${rivalLine}<br>${cond}`;
        if (cleared) {
            reason += beatAi ? "<br>You beat the rival target!" : "<br>Cleared, but rival target was tougher.";
            if (levelNum === 100) reason += "<br>Milestone: Level 100 cleared! Level 101+ is endless.";
        } else {
            reason += "<br>Level not cleared. Retry to advance.";
        }
        ovTitle.textContent = cleared ? "Level cleared!" : "Level failed";
        ovTitle.className = cleared ? "gm-win mgp-win" : "gm-lose mgp-lose";
        ovReason.innerHTML = reason;
        overPrimary.textContent = cleared ? "Next level" : "Retry";
        overPrimary.dataset.uiAction = cleared ? "next" : "retry";
        hud();
    }
    function loadLevel(n) {
        levelNum = Math.max(1, n | 0);
        levelDef = getLevelDef(levelNum);
        strokes = 0;
        const h = levelDef.hole;
        st = {
            x: h.tee.x,
            y: h.tee.y,
            vx: 0,
            vy: 0,
            holed: false,
            walls: h.walls,
            waters: h.water,
            sands: h.sand,
            cup: h.cup,
            arena: levelDef.arena || {},
        };
        aimAngle = ((Math.atan2(h.cup.y - h.tee.y, h.cup.x - h.tee.x) * 180) / Math.PI + 360) % 360;
        charging = false;
        power = 0;
        phase = 0;
        mode = "aim";
        over = false;
        renderCourse();
        renderBall();
        renderAim();
        renderPower();
        caption();
        hud();
        const ai = levelDef.ai || {};
        banner(`Level ${levelNum}: ${levelDef.name}. Par ${levelDef.par}, target ${levelDef.targetStrokes}. Rival ${ai.name || "AI"} aims for ${ai.target ?? levelDef.par}.`);
    }
    function nextLevel() {
        const next = Math.max(1, levelNum + 1);
        loadLevel(next);
        ensureLoop();
    }
    function retryLevel() {
        loadLevel(levelNum);
        ensureLoop();
    }
    function startGame() {
        stopLoop();
        over = false;
        paused = false;
        cheatsOpen = false;
        helpOpen = false;
        started = true;
        // resume from unlocked level (campaign). Old progress was reset by versioned key.
        progress = loadProgress();
        loadLevel(Math.max(1, progress.unlocked || 1));
        hud();
        ensureLoop();
    }

    /* ---------- overlay toggles ---------- */
    function frozen() { return helpOpen || cheatsOpen || paused; }
    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) {
            cheatsOpen = false;
            charging = false;
            power = 0;
            phase = 0;
            renderPower();
        }
        hud();
        renderAim();
    }
    function closeHelp() {
        const wasHelp = helpOpen;
        toggleHelp(false);
        if (wasHelp && !started) startGame();
    }
    function toggleCheats(on) {
        cheatsOpen = typeof on === "boolean" ? on : !cheatsOpen;
        if (cheatsOpen) {
            helpOpen = false;
            charging = false;
            power = 0;
            phase = 0;
            renderPower();
        }
        hud();
        renderAim();
    }
    function togglePause(on) {
        if (!started || over) return;
        paused = typeof on === "boolean" ? on : !paused;
        if (paused) {
            charging = false;
            power = 0;
            phase = 0;
            renderPower();
            renderAim();
            stopLoop();
        } else {
            ensureLoop();
        }
        hud();
    }
    function restart() {
        startGame();
    }
    function cheatAction(key) {
        if (!started || over) return;
        if (key === "skip") {
            // mark cleared and advance
            if (levelNum >= progress.unlocked) progress.unlocked = Math.max(progress.unlocked, levelNum + 1);
            const prev = currentBest();
            if (prev == null || strokes < prev) progress.best[String(levelNum)] = strokes || 1;
            saveProgress();
            paused = false;
            helpOpen = false;
            cheatsOpen = false;
            nextLevel();
            ensureLoop();
        } else if (key === "sink") {
            if (st && !st.holed) {
                st.holed = true;
                onCup();
            }
            paused = false;
            ensureLoop();
        } else if (key === "reset") {
            strokes = 0;
            hud();
        }
        renderAim();
    }
    /* ---------- main loop ---------- */
    function loop(t) {
        if (destroyed) return;
        if (!lastT) lastT = t;
        const dt = Math.min(0.05, (t - lastT) / 1000);
        lastT = t;
        if (frozen()) {
            rafId = requestAnimationFrame(loop);
            return;
        }
        if (mode === "aim") {
            if (charging) {
                phase += dt / 0.85; /* 0 to 1 and back in 0.85s */
                const pp = phase % 2;
                power = pp < 1 ? pp : 2 - pp;
                renderPower();
            }
            renderAim();
        } else if (mode === "roll") {
            acc += dt;
            while (acc >= 0.016) {
                acc -= 0.016;
                const ev = stepBall(st, 16);
                if (ev === "water") {
                    onWater();
                    break;
                }
                if (ev === "cup") {
                    onCup();
                    break;
                }
                if (st.vx === 0 && st.vy === 0) {
                    onStopped();
                    break;
                }
            }
            renderBall();
        } else if (mode === "between") {
            betweenT -= dt;
            if (betweenT <= 0) nextLevel();
        }
        if (mode === "done") {
            rafId = 0;
            return;
        }
        rafId = requestAnimationFrame(loop);
    }
    function stopLoop() {
        if (rafId) {
            cancelAnimationFrame(rafId);
            rafId = 0;
        }
        lastT = 0;
        acc = 0;
    }
    function ensureLoop() {
        if (!rafId && !frozen()) rafId = requestAnimationFrame(loop);
    }

    /* ---------- events: pointer only (mouse + touch), no gameplay keys ---------- */
    const onKey = (e) => {
        if (destroyed || e.ctrlKey || e.metaKey || e.altKey) return;
        const c = e.code;
        if (c === "KeyH") { toggleHelp(); e.preventDefault(); return; }
        if (c === "KeyC") { if (!helpOpen && !paused) toggleCheats(); e.preventDefault(); return; }
        if (c === "KeyP" || c === "Escape") {
            if (helpOpen) closeHelp();
            else if (cheatsOpen) toggleCheats(false);
            else togglePause();
            e.preventDefault();
        }
    };

    function canAim() {
        return !destroyed && started && !over && mode === "aim" && !frozen();
    }
    function coursePoint(e) {
        if (typeof svg.createSVGPoint === "function" && typeof svg.getScreenCTM === "function") {
            const pt = svg.createSVGPoint();
            pt.x = e.clientX;
            pt.y = e.clientY;
            const ctm = svg.getScreenCTM();
            if (ctm) return pt.matrixTransform(ctm.inverse());
        }
        const r = board.getBoundingClientRect();
        return {
            x: VIEW.x + ((e.clientX - r.left) / Math.max(1, r.width)) * VIEW.w,
            y: VIEW.y + ((e.clientY - r.top) / Math.max(1, r.height)) * VIEW.h,
        };
    }
    function aimAtPoint(p) {
        if (!st) return;
        const dx = p.x - st.x,
            dy = p.y - st.y;
        if (Math.hypot(dx, dy) < 5) return; /* ignore jitter around the ball */
        setAim((Math.atan2(dy, dx) * 180) / Math.PI);
    }
    let pointerId = null;
    const onBoardDown = (e) => {
        if (e.button !== undefined && e.button !== 0) return;
        if (!canAim()) return;
        e.preventDefault();
        pointerId = e.pointerId;
        try { board.setPointerCapture?.(e.pointerId); } catch (_) { /* capture unsupported */ }
        aimAtPoint(coursePoint(e));
        startCharge();
    };
    const onBoardMove = (e) => {
        if (!canAim() || (pointerId !== null && e.pointerId !== pointerId)) return;
        aimAtPoint(coursePoint(e));
    };
    const onPointerUp = (e) => {
        if (pointerId === null || (e && e.pointerId !== undefined && e.pointerId !== pointerId)) return;
        const id = e && e.pointerId;
        pointerId = null;
        try { if (id !== undefined) board.releasePointerCapture?.(id); } catch (_) { /* already released */ }
        releaseCharge();
    };

    const onDown = (e) => {
        const btn = e.target.closest ? e.target.closest("button") : null;
        if (btn) e.preventDefault(); /* keep focus off buttons */
    };
    const onClick = (e) => {
        if (destroyed) return;
        const t = e.target;
        if (!t || !t.closest) return;
        const action = t.closest("[data-ui-action]");
        if (action) {
            const a = action.dataset.uiAction;
            if (a === "help") return toggleHelp();
            if (a === "help-close") return closeHelp();
            if (a === "cheats") return toggleCheats();
            if (a === "cheat-close") return toggleCheats(false);
            if (a === "pause") return togglePause();
            if (a === "resume") return togglePause(false);
            if (a === "restart") return restart();
            if (a === "start") return startGame();
            if (a === "next") { if (over) { over = false; nextLevel(); hud(); } return; }
            if (a === "retry") { if (over) { over = false; retryLevel(); hud(); } return; }
            if (a === "exit") return onExit();
            return;
        }
        const sw = t.closest("[data-cheat]");
        if (sw) {
            const k = sw.dataset.cheat;
            if (Object.prototype.hasOwnProperty.call(cheats, k)) {
                cheats[k] = !cheats[k];
                sw.classList.toggle("on", cheats[k]);
                const em = sw.querySelector("em");
                if (em) em.textContent = cheats[k] ? "ON" : "OFF";
                hud();
            }
            return;
        }
        const ca = t.closest("[data-cheatact]");
        if (ca) { cheatAction(ca.dataset.cheatact); return; }
    };
    board.addEventListener("pointerdown", onBoardDown);
    board.addEventListener("pointermove", onBoardMove);
    board.addEventListener("pointerup", onPointerUp);
    board.addEventListener("pointercancel", onPointerUp);
    board.addEventListener("lostpointercapture", onPointerUp);
    document.addEventListener("pointerup", onPointerUp);
    document.addEventListener("pointercancel", onPointerUp);
    root.addEventListener("pointerdown", onDown);
    root.addEventListener("click", onClick);
    document.addEventListener("keydown", onKey);

    /* ---------- boot: help first, then the course ---------- */
    loadLevel(levelNum);
    renderPower();
    hud();

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"golf-mini"));
            destroyed = true;
            charging = false;
            pointerId = null;
            stopLoop();
            board.removeEventListener("pointerdown", onBoardDown);
            board.removeEventListener("pointermove", onBoardMove);
            board.removeEventListener("pointerup", onPointerUp);
            board.removeEventListener("pointercancel", onPointerUp);
            board.removeEventListener("lostpointercapture", onPointerUp);
            document.removeEventListener("pointerup", onPointerUp);
            document.removeEventListener("pointercancel", onPointerUp);
            root.removeEventListener("pointerdown", onDown);
            root.removeEventListener("click", onClick);
            document.removeEventListener("keydown", onKey);
        },
    };
}


/* ==== GAME: screw-out.js ==== */
/*
  Screw Out - template v2 (export const META + export function mount).
  1. Simpan file ini sebagai games/screw-out.js (id META = nama file).
  2. Jalankan: node tools/build-games-manifest.mjs
*/

import { iconSVG } from "../JS/icons.js";
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- screw-out (.so-) ---- */
.so .gui-board-top{z-index:3}
.so .gui-ov{z-index:4}
.so-dot{width:7px;height:7px;border-radius:50%;flex:none}
.so-chip[data-hud-chip="status"] .so-dot{background:#6366f1}
.so-chip.turn{border-color:currentColor;background:#fff}
.so-bar{width:52px;height:4px;border-radius:2px;background:#eef2f7;overflow:hidden;flex:none}
.so-bar i{display:block;height:100%;background:#6366f1;transition:width .4s linear}
.so-bar.warn i{background:#ef4444}
.so-cheat-tag{font-size:10px;color:#b45309;background:#fef3c7;border-radius:999px;padding:3px 8px;border:1px solid #fde68a}
.so-notice{flex:none;min-height:17px;text-align:center;font-size:12px;color:#64748b}
.so-panel{filter:drop-shadow(0 2px 2px rgba(15,23,42,.16));transition:opacity .4s}
.so-panel.gone{opacity:0;pointer-events:none}
.so-screw:hover .so-head{filter:brightness(1.12)}
.so-ghost{cursor:pointer;opacity:.7}
.so-xray .so-ghost{opacity:1}
.so-selring{animation:so-spin 7s linear infinite;transform-box:fill-box;transform-origin:center;pointer-events:none}
.so-pad button{height:44px;min-width:44px;border:1px solid #e2e8f0;background:#fff;border-radius:12px;color:#334155;display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0 10px}
.so-pad button:active{background:#f1f5f9}
.so-pad .so-pad-pick{flex:1;max-width:170px;background:#0f172a;color:#fff;border-color:#0f172a;gap:7px;font-size:13px;font-weight:600}
.so-pad .so-pad-pick:disabled{background:#94a3b8;border-color:#94a3b8}
.so-pad svg{width:18px;height:18px}
.so.game-fill>.so-board{flex:1 1 auto;min-height:0;aspect-ratio:auto;position:relative;display:flex;flex-direction:column;min-width:0;padding:64px 8px 8px;border:1px solid #eef2f7;border-radius:12px;background:#f8fafc;background-image:radial-gradient(#e2e8f0 1px,transparent 1px);background-size:16px 16px;overflow:hidden}
.so.game-fill>.so-board:has(.gui-ov:not([hidden])){min-height:min(72dvh,560px)}
.so-play{flex:1 1 auto;min-height:0;display:flex;flex-direction:column;position:relative}
.so-svg{display:block;width:100%;flex:1 1 auto;min-height:0;touch-action:manipulation;cursor:pointer}
.so-screw{cursor:pointer}
.so-screw.out{opacity:0;transform:rotate(540deg) scale(.15);transform-box:fill-box;transform-origin:center;transition:transform .45s ease-in,opacity .4s ease-in;pointer-events:none}
.so-screw.loose .so-cross{transform:rotate(45deg);transform-box:fill-box;transform-origin:center}
@keyframes so-hint{0%,100%{filter:none}50%{filter:brightness(1.5) drop-shadow(0 0 5px #f59e0b)}}
.so-xray .so-ghost .so-gdot{transform:scale(1.7);transform-box:fill-box;transform-origin:center}
@keyframes so-spin{to{transform:rotate(360deg)}}
.so-tray{flex:none;display:flex;gap:10px;justify-content:center;padding:8px 0 2px;position:relative}
.so-slot{width:76px;min-height:40px;border:1.5px dashed #cbd5e1;border-radius:10px;display:flex;align-items:center;justify-content:center;gap:5px;padding:4px;background:#fff}
.so-slot.full{border-style:solid;border-color:#94a3b8}
.so-slot i{width:14px;height:14px;border-radius:50%;border:1.5px solid rgba(15,23,42,.35)}
.so-slot.pop{animation:so-pop .4s ease}
@keyframes so-pop{50%{transform:scale(1.12)}}
@keyframes so-shake{30%{transform:translateX(-5px)}70%{transform:translateX(5px)}}
.so-score-line{font-size:14px;color:#0f172a;font-weight:600}
.so-row{display:flex;gap:8px;flex-wrap:wrap}
.so-keys{font-size:12px;color:#475569;line-height:1.8}
@media (max-width:640px){.so.game-fill>.so-board{padding-top:72px}}
`;


export const META = {
    id: "screw-out",
    name: "Screw Out",
    category: "puzzle",
    catLabel: "Puzzle",
    desc: "Unscrew stacked panels into a 3-color tray before time runs out. Solo, vs bot, or online duel.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="10" width="36" height="26" rx="4" fill="#6366f1"/><circle cx="17" cy="20" r="5.5" fill="#ef4444"/><path d="M14.5 20h5M17 17.5v5" stroke="#7f1d1d" stroke-width="1.8"/><circle cx="31" cy="20" r="5.5" fill="#f59e0b"/><path d="M28.5 20h5M31 17.5v5" stroke="#92400e" stroke-width="1.8"/><circle cx="17" cy="30" r="5.5" fill="#3b82f6"/><path d="M14.5 30h5M17 27.5v5" stroke="#1e3a8a" stroke-width="1.8"/><circle cx="31" cy="30" r="5.5" fill="#10b981"/><path d="M28.5 30h5M31 27.5v5" stroke="#065f46" stroke-width="1.8"/><path d="M40 40l6 6" stroke="#fbbf24" stroke-width="4"/></svg>',
    bg: ["#e0e7ff", "#c7d2fe"],
};

/* =============================================================
   PURE LOGIC (no DOM) - deterministic, serializable, testable.
   ============================================================= */
const SCREW_HEX = { r: "#ef4444", a: "#f59e0b", b: "#3b82f6", g: "#10b981", v: "#a78bfa" };
const SCREW_NAME = { r: "red", a: "amber", b: "blue", g: "green", v: "violet" };
const PANEL_HEX = ["#818cf8", "#f472b6", "#34d399", "#fbbf24", "#22d3ee", "#a78bfa", "#fb7185", "#4ade80"];
const SEAT_HEX = ["#6366f1", "#ec4899"];
const TRAY = 3;        /* tray capacity: 3 distinct colors */
const CLEAR_N = 3;     /* 3 same-color screws clear a slot */
const CAMPAIGN_LEVELS = 100;
const W = 400, H = 300;

/* ---------- campaign progress (versioned; resets old/pre-campaign progress) ---------- */
const STORAGE_KEY = "screwOutCampaign_v1";
const PROGRESS_SCHEMA = 1;
function freshProgress() {
    return { schema: PROGRESS_SCHEMA, unlocked: 1, bestLevel: 0 };
}
function loadProgress() {
    try {
        const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
        if (raw.schema !== PROGRESS_SCHEMA) return freshProgress();
        return {
            schema: PROGRESS_SCHEMA,
            unlocked: Math.max(1, Math.min(CAMPAIGN_LEVELS + 9999, Math.floor(Number(raw.unlocked) || 1))),
            bestLevel: Math.max(0, Math.floor(Number(raw.bestLevel) || 0)),
        };
    } catch {
        return freshProgress();
    }
}
function saveProgress(p) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...p, schema: PROGRESS_SCHEMA })); } catch { }
}

const clone = (o) => JSON.parse(JSON.stringify(o));
const randSeed = () => (Math.random() * 0xffffffff) >>> 0;
const randInt = (n) => Math.floor(Math.random() * n);

function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t = (t ^ ((t + Math.imul(t ^ (t >>> 7), t | 61)) >>> 0)) >>> 0;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
const ri = (rnd, a, b) => { a = Math.round(a); b = Math.round(b); if (b < a) b = a; return a + Math.floor(rnd() * (b - a + 1)); };
const pick = (rnd, arr) => arr[ri(rnd, 0, arr.length - 1)];
function shuffle(rnd, arr) {
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i--) { const j = ri(rnd, 0, i); const t = out[i]; out[i] = out[j]; out[j] = t; }
    return out;
}

/* ---------- shapes ---------- */
function shapePoints(p) {
    const { x, y, w, h } = p, cx = x + w / 2, cy = y + h / 2;
    if (p.shape === "hex") return [[x + .25 * w, y], [x + .75 * w, y], [x + w, cy], [x + .75 * w, y + h], [x + .25 * w, y + h], [x, cy]];
    if (p.shape === "diamond") return [[cx, y], [x + w, cy], [cx, y + h], [x, cy]];
    if (p.shape === "octa") {
        const t = Math.min(w, h) * .24;
        return [[x + t, y], [x + w - t, y], [x + w, y + t], [x + w, y + h - t], [x + w - t, y + h], [x + t, y + h], [x, y + h - t], [x, y + t]];
    }
    return null;
}
function inside(p, x, y) {
    if (p.shape === "ellipse") {
        const rx = p.w / 2, ry = p.h / 2, dx = (x - (p.x + rx)) / rx, dy = (y - (p.y + ry)) / ry;
        return dx * dx + dy * dy <= 1;
    }
    const pts = shapePoints(p);
    if (!pts) return x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h;
    let ok = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const xi = pts[i][0], yi = pts[i][1], xj = pts[j][0], yj = pts[j][1];
        if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) ok = !ok;
    }
    return ok;
}

/* ---------- board rules ---------- */
function isAccessible(st, pi, si) {
    const p = st.panels[pi];
    if (!p || !p.alive || !p.screws[si] || p.screws[si].out) return false;
    const s = p.screws[si];
    for (const q of st.panels) if (q.alive && q.z > p.z && inside(q, s.x, s.y)) return false;
    return true;
}
function accessibleScrews(st) {
    const out = [];
    st.panels.forEach((p, pi) => p.screws.forEach((s, si) => { if (isAccessible(st, pi, si)) out.push({ pi, si, screw: s }); }));
    return out;
}
const isLevelClear = (st) => st.panels.every((p) => !p.alive);
function isStuck(st) {
    if (isLevelClear(st)) return false;
    if (st.slots.length < TRAY) return false;
    const acc = accessibleScrews(st);
    if (!acc.length) return true;
    return acc.every((a) => !st.slots.some((sl) => sl.c === a.screw.c));
}

/* Screw removal + slot management. Tight screws need two picks:
   first pick loosens, second pick extracts into the tray. */
function applyPick(prev, pi, si) {
    const s = clone(prev);
    const fail = (reason) => ({ ok: false, reason, state: prev, loosened: false, cleared: false, removedPanel: false, levelClear: isLevelClear(prev), stuck: isStuck(prev) });
    const p = s.panels[pi];
    if (!p || !p.alive || !p.screws[si] || p.screws[si].out) return fail("gone");
    if (!isAccessible(s, pi, si)) return fail("buried");
    const sc = p.screws[si];
    let slot = s.slots.find((sl) => sl.c === sc.c);
    if (!slot && s.slots.length >= TRAY) return fail("full");
    if (sc.tight && !sc.loose) {
        sc.loose = true;
        return { ok: true, state: s, loosened: true, cleared: false, removedPanel: false, levelClear: false, stuck: isStuck(s) };
    }
    sc.out = true;
    let cleared = false;
    if (slot) {
        slot.n++;
        if (slot.n >= CLEAR_N) { s.slots = s.slots.filter((sl) => sl !== slot); cleared = true; }
    } else s.slots.push({ c: sc.c, n: 1 });
    const removedPanel = p.screws.every((x) => x.out);
    if (removedPanel) p.alive = false;
    return { ok: true, state: s, loosened: false, cleared, removedPanel, levelClear: isLevelClear(s), stuck: isStuck(s) };
}

/* 100 handcrafted campaign levels (static). Level 101+ uses endless generator. */
const LEVELS = [{"id":1,"panels":[{"shape":"rect","x":138,"y":80,"w":174,"h":91,"z":3,"color":"#818cf8","screws":[{"x":183,"y":140,"c":"v"},{"x":200,"y":102,"c":"v"},{"x":259,"y":134,"c":"v"},{"x":284,"y":151,"c":"r"},{"x":173,"y":107,"c":"r"}]},{"shape":"rect","x":170,"y":69,"w":140,"h":111,"z":2,"color":"#fb7185","screws":[{"x":287,"y":86,"c":"r"},{"x":237,"y":159,"c":"a"},{"x":253,"y":105,"c":"v"},{"x":193,"y":167,"c":"a"}]},{"shape":"rect","x":198,"y":191,"w":183,"h":72,"z":1,"color":"#4ade80","screws":[{"x":256,"y":238,"c":"v"},{"x":362,"y":216,"c":"a"},{"x":303,"y":223,"c":"v"}]}],"time":75},{"id":2,"panels":[{"shape":"octa","x":10,"y":12,"w":193,"h":138,"z":3,"color":"#fbbf24","screws":[{"x":76,"y":55,"c":"v"},{"x":167,"y":123,"c":"v"},{"x":73,"y":131,"c":"v"},{"x":187,"y":41,"c":"g"},{"x":76,"y":82,"c":"g"}]},{"shape":"octa","x":122,"y":91,"w":135,"h":96,"z":2,"color":"#fb7185","screws":[{"x":229,"y":127,"c":"g"},{"x":203,"y":141,"c":"g"},{"x":145,"y":140,"c":"v"},{"x":200,"y":172,"c":"v"}]},{"shape":"rect","x":276,"y":175,"w":113,"h":110,"z":1,"color":"#4ade80","screws":[{"x":356,"y":205,"c":"v"},{"x":361,"y":251,"c":"g"},{"x":322,"y":269,"c":"g"}]}],"time":75},{"id":3,"panels":[{"shape":"ellipse","x":82,"y":111,"w":126,"h":99,"z":3,"color":"#4ade80","screws":[{"x":185,"y":135,"c":"v"},{"x":141,"y":131,"c":"b"},{"x":166,"y":191,"c":"v"}]},{"shape":"rect","x":52,"y":121,"w":190,"h":74,"z":2,"color":"#f472b6","screws":[{"x":123,"y":169,"c":"b"},{"x":85,"y":143,"c":"v"},{"x":200,"y":179,"c":"b"},{"x":227,"y":178,"c":"b"}]},{"shape":"octa","x":96,"y":106,"w":145,"h":96,"z":1,"color":"#a78bfa","screws":[{"x":213,"y":129,"c":"b"},{"x":159,"y":164,"c":"b"}]}],"time":75},{"id":4,"panels":[{"shape":"octa","x":20,"y":73,"w":185,"h":109,"z":4,"color":"#4ade80","screws":[{"x":104,"y":150,"c":"a"},{"x":101,"y":115,"c":"a"},{"x":171,"y":116,"c":"a"},{"x":178,"y":88,"c":"g"},{"x":68,"y":114,"c":"g"}]},{"shape":"ellipse","x":247,"y":33,"w":133,"h":86,"z":3,"color":"#a78bfa","screws":[{"x":290,"y":94,"c":"g"},{"x":359,"y":79,"c":"g"},{"x":317,"y":83,"c":"g"}]},{"shape":"rect","x":14,"y":59,"w":193,"h":98,"z":2,"color":"#fb7185","screws":[{"x":70,"y":143,"c":"g"},{"x":130,"y":75,"c":"a"},{"x":85,"y":75,"c":"a"}]},{"shape":"ellipse","x":212,"y":40,"w":178,"h":86,"z":1,"color":"#818cf8","screws":[{"x":243,"y":65,"c":"a"},{"x":341,"y":103,"c":"g"},{"x":280,"y":58,"c":"g"},{"x":234,"y":99,"c":"g"}]}],"time":75},{"id":5,"panels":[{"shape":"ellipse","x":10,"y":181,"w":156,"h":109,"z":4,"color":"#f472b6","screws":[{"x":93,"y":194,"c":"b"},{"x":98,"y":264,"c":"b"},{"x":144,"y":220,"c":"b"}]},{"shape":"rect","x":72,"y":105,"w":189,"h":127,"z":3,"color":"#fb7185","screws":[{"x":147,"y":179,"c":"r"},{"x":133,"y":118,"c":"r"},{"x":211,"y":123,"c":"r"},{"x":101,"y":148,"c":"r"}]},{"shape":"ellipse","x":180,"y":70,"w":138,"h":111,"z":2,"color":"#818cf8","screws":[{"x":231,"y":92,"c":"r"},{"x":245,"y":134,"c":"r"},{"x":208,"y":155,"c":"b"}]},{"shape":"rect","x":196,"y":11,"w":186,"h":93,"z":1,"color":"#f472b6","screws":[{"x":342,"y":78,"c":"b"},{"x":300,"y":28,"c":"b"}]}],"time":75},{"id":6,"panels":[{"shape":"rect","x":195,"y":119,"w":156,"h":73,"z":4,"color":"#a78bfa","screws":[{"x":282,"y":132,"c":"r"},{"x":300,"y":160,"c":"r"},{"x":313,"y":135,"c":"r"},{"x":255,"y":166,"c":"v"}]},{"shape":"rect","x":118,"y":168,"w":152,"h":87,"z":3,"color":"#f472b6","screws":[{"x":184,"y":220,"c":"v"},{"x":147,"y":221,"c":"v"}]},{"shape":"rect","x":66,"y":98,"w":123,"h":100,"z":2,"color":"#fb7185","screws":[{"x":150,"y":152,"c":"g"},{"x":108,"y":111,"c":"g"},{"x":158,"y":123,"c":"g"},{"x":100,"y":177,"c":"g"}]},{"shape":"ellipse","x":124,"y":26,"w":148,"h":121,"z":1,"color":"#818cf8","screws":[{"x":150,"y":92,"c":"g"},{"x":162,"y":61,"c":"g"}]}],"time":75},{"id":7,"panels":[{"shape":"octa","x":10,"y":10,"w":193,"h":116,"z":4,"color":"#22d3ee","screws":[{"x":161,"y":64,"c":"v"},{"x":124,"y":56,"c":"v"},{"x":186,"y":75,"c":"b"}]},{"shape":"rect","x":72,"y":86,"w":184,"h":85,"z":3,"color":"#f472b6","screws":[{"x":147,"y":128,"c":"b"},{"x":237,"y":126,"c":"b"},{"x":187,"y":130,"c":"v"}]},{"shape":"ellipse","x":151,"y":139,"w":193,"h":92,"z":2,"color":"#818cf8","screws":[{"x":278,"y":156,"c":"r"},{"x":247,"y":178,"c":"b"},{"x":218,"y":169,"c":"b"},{"x":212,"y":214,"c":"r"}]},{"shape":"octa","x":243,"y":199,"w":147,"h":83,"z":1,"color":"#22d3ee","screws":[{"x":319,"y":266,"c":"b"},{"x":278,"y":254,"c":"r"}]}],"time":75},{"id":8,"panels":[{"shape":"rect","x":10,"y":15,"w":127,"h":101,"z":4,"color":"#f472b6","screws":[{"x":108,"y":38,"c":"v"},{"x":98,"y":101,"c":"g"},{"x":28,"y":29,"c":"v"}]},{"shape":"rect","x":76,"y":62,"w":142,"h":93,"z":3,"color":"#34d399","screws":[{"x":154,"y":83,"c":"g"},{"x":173,"y":114,"c":"g"},{"x":185,"y":82,"c":"v"},{"x":124,"y":91,"c":"g"}]},{"shape":"rect","x":154,"y":127,"w":174,"h":108,"z":2,"color":"#22d3ee","screws":[{"x":214,"y":167,"c":"g"},{"x":211,"y":196,"c":"g"}]},{"shape":"ellipse","x":263,"y":195,"w":127,"h":95,"z":1,"color":"#818cf8","screws":[{"x":303,"y":237,"c":"v"},{"x":332,"y":249,"c":"v"},{"x":300,"y":269,"c":"v"}]}],"time":75},{"id":9,"panels":[{"shape":"rect","x":138,"y":81,"w":149,"h":87,"z":4,"color":"#a78bfa","screws":[{"x":267,"y":94,"c":"a"},{"x":203,"y":144,"c":"v"}]},{"shape":"rect","x":109,"y":135,"w":160,"h":83,"z":3,"color":"#34d399","screws":[{"x":234,"y":188,"c":"a"},{"x":155,"y":193,"c":"a"},{"x":184,"y":167,"c":"v"},{"x":125,"y":166,"c":"v"}]},{"shape":"ellipse","x":191,"y":140,"w":113,"h":100,"z":2,"color":"#818cf8","screws":[{"x":289,"y":176,"c":"a"},{"x":218,"y":216,"c":"a"},{"x":256,"y":157,"c":"a"},{"x":262,"y":192,"c":"g"}]},{"shape":"octa","x":157,"y":86,"w":117,"h":133,"z":1,"color":"#fb7185","screws":[{"x":183,"y":198,"c":"g"},{"x":180,"y":110,"c":"g"}]}],"time":75},{"id":10,"panels":[{"shape":"rect","x":72,"y":198,"w":138,"h":71,"z":4,"color":"#818cf8","screws":[{"x":124,"y":255,"c":"b"},{"x":186,"y":237,"c":"g"},{"x":119,"y":220,"c":"b"},{"x":147,"y":218,"c":"g"},{"x":87,"y":247,"c":"b"}]},{"shape":"ellipse","x":225,"y":46,"w":165,"h":131,"z":3,"color":"#f472b6","screws":[{"x":364,"y":107,"c":"g"},{"x":311,"y":65,"c":"g"},{"x":328,"y":108,"c":"a"}]},{"shape":"rect","x":25,"y":137,"w":195,"h":139,"z":2,"color":"#818cf8","screws":[{"x":170,"y":190,"c":"g"},{"x":38,"y":183,"c":"g"}]},{"shape":"rect","x":217,"y":144,"w":145,"h":119,"z":1,"color":"#f472b6","screws":[{"x":243,"y":218,"c":"a"},{"x":342,"y":173,"c":"a"}]}],"time":85},{"id":11,"panels":[{"shape":"ellipse","x":16,"y":164,"w":122,"h":126,"z":4,"color":"#4ade80","screws":[{"x":50,"y":228,"c":"b"},{"x":88,"y":197,"c":"v"}]},{"shape":"rect","x":93,"y":132,"w":162,"h":81,"z":3,"color":"#fbbf24","screws":[{"x":133,"y":162,"c":"v"},{"x":210,"y":157,"c":"b","tight":true},{"x":150,"y":187,"c":"v"},{"x":229,"y":199,"c":"b"}]},{"shape":"diamond","x":145,"y":64,"w":176,"h":92,"z":2,"color":"#fb7185","screws":[{"x":191,"y":117,"c":"v"},{"x":223,"y":92,"c":"v"}]},{"shape":"diamond","x":261,"y":16,"w":122,"h":137,"z":1,"color":"#34d399","screws":[{"x":322,"y":33,"c":"v"},{"x":343,"y":69,"c":"v"},{"x":312,"y":112,"c":"v"},{"x":274,"y":83,"c":"v"}]}],"time":80},{"id":12,"panels":[{"shape":"diamond","x":191,"y":108,"w":146,"h":71,"z":4,"color":"#f472b6","screws":[{"x":273,"y":129,"c":"a"},{"x":256,"y":159,"c":"a"},{"x":237,"y":136,"c":"a"},{"x":297,"y":146,"c":"a"}]},{"shape":"octa","x":126,"y":149,"w":138,"h":124,"z":3,"color":"#fb7185","screws":[{"x":166,"y":214,"c":"a"},{"x":237,"y":237,"c":"a"}]},{"shape":"octa","x":46,"y":114,"w":192,"h":84,"z":2,"color":"#4ade80","screws":[{"x":211,"y":175,"c":"v"},{"x":153,"y":128,"c":"v"}]},{"shape":"hex","x":97,"y":21,"w":194,"h":122,"z":1,"color":"#818cf8","screws":[{"x":125,"y":81,"c":"g","tight":true},{"x":184,"y":76,"c":"g"},{"x":214,"y":102,"c":"v"},{"x":234,"y":36,"c":"g"}]}],"time":80},{"id":13,"panels":[{"shape":"ellipse","x":37,"y":128,"w":158,"h":75,"z":4,"color":"#34d399","screws":[{"x":75,"y":152,"c":"g"},{"x":102,"y":146,"c":"g"}]},{"shape":"octa","x":24,"y":179,"w":144,"h":70,"z":3,"color":"#fb7185","screws":[{"x":146,"y":201,"c":"g","tight":true},{"x":40,"y":222,"c":"g","tight":true},{"x":87,"y":194,"c":"g"},{"x":108,"y":222,"c":"g"}]},{"shape":"hex","x":145,"y":188,"w":165,"h":91,"z":2,"color":"#34d399","screws":[{"x":279,"y":227,"c":"a"},{"x":239,"y":226,"c":"a"},{"x":254,"y":261,"c":"a"},{"x":226,"y":251,"c":"a"},{"x":185,"y":255,"c":"a"}]},{"shape":"octa","x":87,"y":127,"w":137,"h":138,"z":1,"color":"#a78bfa","screws":[{"x":178,"y":207,"c":"a"},{"x":140,"y":167,"c":"b"},{"x":209,"y":182,"c":"b"},{"x":158,"y":242,"c":"b"}]}],"time":80},{"id":14,"panels":[{"shape":"hex","x":167,"y":114,"w":142,"h":75,"z":4,"color":"#4ade80","screws":[{"x":241,"y":144,"c":"r"},{"x":243,"y":171,"c":"g"},{"x":279,"y":168,"c":"r"},{"x":201,"y":135,"c":"r"},{"x":207,"y":167,"c":"g"}]},{"shape":"hex","x":71,"y":106,"w":158,"h":73,"z":3,"color":"#818cf8","screws":[{"x":107,"y":151,"c":"g"},{"x":139,"y":128,"c":"g"},{"x":178,"y":163,"c":"a"}]},{"shape":"rect","x":108,"y":134,"w":200,"h":97,"z":2,"color":"#34d399","screws":[{"x":194,"y":192,"c":"g"},{"x":258,"y":194,"c":"a"},{"x":231,"y":208,"c":"a"}]},{"shape":"rect","x":139,"y":95,"w":159,"h":130,"z":1,"color":"#fbbf24","screws":[{"x":276,"y":126,"c":"g"},{"x":219,"y":111,"c":"a"},{"x":284,"y":202,"c":"a","tight":true},{"x":163,"y":207,"c":"a"}]}],"time":80},{"id":15,"panels":[{"shape":"octa","x":153,"y":89,"w":199,"h":101,"z":4,"color":"#a78bfa","screws":[{"x":239,"y":173,"c":"v"},{"x":259,"y":104,"c":"b","tight":true},{"x":328,"y":149,"c":"v"}]},{"shape":"diamond","x":140,"y":129,"w":134,"h":88,"z":3,"color":"#fbbf24","screws":[{"x":193,"y":189,"c":"b"},{"x":192,"y":155,"c":"b"},{"x":221,"y":194,"c":"v"},{"x":171,"y":172,"c":"v"},{"x":222,"y":152,"c":"g"}]},{"shape":"diamond","x":139,"y":74,"w":124,"h":85,"z":2,"color":"#4ade80","screws":[{"x":182,"y":128,"c":"v"},{"x":227,"y":125,"c":"g"},{"x":214,"y":97,"c":"g"},{"x":187,"y":100,"c":"v"}]},{"shape":"hex","x":84,"y":97,"w":136,"h":78,"z":1,"color":"#818cf8","screws":[{"x":154,"y":123,"c":"b"},{"x":124,"y":140,"c":"b"},{"x":149,"y":152,"c":"b"}]}],"time":80},{"id":16,"panels":[{"shape":"ellipse","x":28,"y":119,"w":191,"h":124,"z":4,"color":"#f472b6","screws":[{"x":155,"y":194,"c":"b","tight":true},{"x":116,"y":154,"c":"r"}]},{"shape":"ellipse","x":217,"y":143,"w":173,"h":75,"z":3,"color":"#fbbf24","screws":[{"x":328,"y":161,"c":"r"},{"x":301,"y":202,"c":"b"},{"x":363,"y":171,"c":"b"},{"x":260,"y":173,"c":"r"}]},{"shape":"rect","x":32,"y":209,"w":156,"h":74,"z":2,"color":"#a78bfa","screws":[{"x":108,"y":233,"c":"b"},{"x":45,"y":245,"c":"b","tight":true},{"x":76,"y":243,"c":"b"},{"x":147,"y":238,"c":"b"}]},{"shape":"octa","x":225,"y":153,"w":134,"h":90,"z":1,"color":"#f472b6","screws":[{"x":242,"y":225,"c":"b"},{"x":266,"y":200,"c":"b"}]}],"time":80},{"id":17,"panels":[{"shape":"octa","x":10,"y":147,"w":200,"h":136,"z":4,"color":"#a78bfa","screws":[{"x":79,"y":237,"c":"b"},{"x":87,"y":204,"c":"r"},{"x":154,"y":266,"c":"r"}]},{"shape":"diamond","x":74,"y":142,"w":200,"h":93,"z":3,"color":"#fb7185","screws":[{"x":195,"y":174,"c":"b"},{"x":170,"y":216,"c":"b","tight":true}]},{"shape":"rect","x":170,"y":88,"w":143,"h":72,"z":2,"color":"#f472b6","screws":[{"x":255,"y":130,"c":"r"},{"x":267,"y":101,"c":"g"},{"x":220,"y":115,"c":"g"},{"x":298,"y":132,"c":"v","tight":true}]},{"shape":"diamond","x":260,"y":14,"w":126,"h":84,"z":1,"color":"#fbbf24","screws":[{"x":353,"y":58,"c":"v"},{"x":325,"y":57,"c":"g"},{"x":288,"y":63,"c":"v"}]}],"time":80},{"id":18,"panels":[{"shape":"rect","x":166,"y":118,"w":200,"h":75,"z":4,"color":"#fbbf24","screws":[{"x":316,"y":137,"c":"v"},{"x":301,"y":168,"c":"v"},{"x":201,"y":143,"c":"b"}]},{"shape":"octa","x":124,"y":172,"w":137,"h":77,"z":3,"color":"#818cf8","screws":[{"x":247,"y":225,"c":"v"},{"x":160,"y":210,"c":"b"},{"x":241,"y":189,"c":"b"},{"x":184,"y":185,"c":"r"}]},{"shape":"rect","x":57,"y":113,"w":141,"h":70,"z":2,"color":"#f472b6","screws":[{"x":128,"y":139,"c":"r"},{"x":167,"y":161,"c":"r"}]},{"shape":"rect","x":103,"y":21,"w":193,"h":115,"z":1,"color":"#22d3ee","screws":[{"x":240,"y":60,"c":"r"},{"x":172,"y":87,"c":"r"},{"x":138,"y":54,"c":"r"}]}],"time":80},{"id":19,"panels":[{"shape":"rect","x":210,"y":103,"w":157,"h":102,"z":5,"color":"#a78bfa","screws":[{"x":282,"y":157,"c":"g"},{"x":306,"y":171,"c":"b"},{"x":243,"y":139,"c":"b"},{"x":240,"y":175,"c":"g"}]},{"shape":"rect","x":174,"y":162,"w":92,"h":119,"z":4,"color":"#fb7185","screws":[{"x":211,"y":190,"c":"g","tight":true},{"x":192,"y":210,"c":"b"},{"x":239,"y":261,"c":"b"}]},{"shape":"rect","x":162,"y":150,"w":140,"h":116,"z":3,"color":"#a78bfa","screws":[{"x":285,"y":228,"c":"g"},{"x":195,"y":242,"c":"g"},{"x":247,"y":228,"c":"b"}]},{"shape":"diamond","x":217,"y":32,"w":104,"h":83,"z":2,"color":"#fb7185","screws":[{"x":281,"y":91,"c":"g"},{"x":264,"y":67,"c":"b"}]},{"shape":"octa","x":64,"y":15,"w":128,"h":82,"z":1,"color":"#4ade80","screws":[{"x":138,"y":33,"c":"v"},{"x":140,"y":77,"c":"v"},{"x":85,"y":78,"c":"v"}]}],"time":80},{"id":20,"panels":[{"shape":"rect","x":10,"y":10,"w":156,"h":60,"z":5,"color":"#fbbf24","screws":[{"x":35,"y":50,"c":"v"},{"x":87,"y":50,"c":"v"},{"x":144,"y":28,"c":"b"},{"x":54,"y":26,"c":"b"}]},{"shape":"ellipse","x":78,"y":56,"w":101,"h":109,"z":4,"color":"#f472b6","screws":[{"x":116,"y":89,"c":"v"},{"x":151,"y":146,"c":"b"}]},{"shape":"octa","x":151,"y":98,"w":93,"h":102,"z":3,"color":"#fbbf24","screws":[{"x":188,"y":117,"c":"b"},{"x":227,"y":174,"c":"g"},{"x":227,"y":141,"c":"b"},{"x":173,"y":185,"c":"g"}]},{"shape":"octa","x":178,"y":166,"w":130,"h":88,"z":2,"color":"#fb7185","screws":[{"x":287,"y":190,"c":"g"},{"x":202,"y":239,"c":"b"},{"x":234,"y":220,"c":"v"},{"x":199,"y":212,"c":"g","tight":true}]},{"shape":"octa","x":224,"y":220,"w":163,"h":65,"z":1,"color":"#818cf8","screws":[{"x":329,"y":264,"c":"g"},{"x":239,"y":257,"c":"g"},{"x":354,"y":250,"c":"v"},{"x":298,"y":241,"c":"v","tight":true}]}],"time":90},{"id":21,"panels":[{"shape":"rect","x":17,"y":37,"w":124,"h":97,"z":5,"color":"#4ade80","screws":[{"x":89,"y":57,"c":"r"},{"x":127,"y":60,"c":"r"},{"x":115,"y":93,"c":"r"},{"x":32,"y":94,"c":"r"}]},{"shape":"diamond","x":210,"y":117,"w":158,"h":72,"z":4,"color":"#818cf8","screws":[{"x":311,"y":161,"c":"r"},{"x":257,"y":153,"c":"r"}]},{"shape":"octa","x":106,"y":64,"w":98,"h":72,"z":3,"color":"#22d3ee","screws":[{"x":175,"y":78,"c":"r"},{"x":191,"y":110,"c":"r"},{"x":144,"y":122,"c":"r"},{"x":143,"y":91,"c":"b"}]},{"shape":"rect","x":219,"y":192,"w":156,"h":77,"z":2,"color":"#34d399","screws":[{"x":327,"y":226,"c":"b"},{"x":240,"y":227,"c":"b"}]},{"shape":"diamond","x":19,"y":81,"w":164,"h":90,"z":1,"color":"#fbbf24","screws":[{"x":115,"y":139,"c":"b"},{"x":91,"y":112,"c":"b"},{"x":56,"y":128,"c":"b"}]}],"time":80},{"id":22,"panels":[{"shape":"hex","x":37,"y":63,"w":142,"h":93,"z":5,"color":"#f472b6","screws":[{"x":69,"y":104,"c":"r"},{"x":140,"y":79,"c":"r"},{"x":96,"y":136,"c":"r"},{"x":147,"y":137,"c":"v"}]},{"shape":"hex","x":234,"y":200,"w":143,"h":85,"z":4,"color":"#22d3ee","screws":[{"x":263,"y":247,"c":"v"},{"x":330,"y":255,"c":"v"}]},{"shape":"ellipse","x":41,"y":56,"w":139,"h":111,"z":3,"color":"#fbbf24","screws":[{"x":117,"y":154,"c":"r"},{"x":127,"y":108,"c":"r"},{"x":80,"y":77,"c":"r"},{"x":113,"y":82,"c":"r"}]},{"shape":"rect","x":234,"y":27,"w":156,"h":91,"z":2,"color":"#22d3ee","screws":[{"x":358,"y":53,"c":"r"},{"x":308,"y":102,"c":"r"}]},{"shape":"rect","x":37,"y":67,"w":162,"h":92,"z":1,"color":"#f472b6","screws":[{"x":162,"y":110,"c":"v"},{"x":52,"y":143,"c":"v"},{"x":183,"y":92,"c":"v"}]}],"time":80},{"id":23,"panels":[{"shape":"octa","x":11,"y":161,"w":101,"h":117,"z":5,"color":"#f472b6","screws":[{"x":63,"y":197,"c":"g","tight":true},{"x":39,"y":245,"c":"g"},{"x":91,"y":237,"c":"g"},{"x":24,"y":213,"c":"a"},{"x":36,"y":174,"c":"a"},{"x":82,"y":263,"c":"a"}]},{"shape":"diamond","x":81,"y":129,"w":136,"h":109,"z":4,"color":"#818cf8","screws":[{"x":147,"y":170,"c":"b"},{"x":130,"y":196,"c":"g"},{"x":170,"y":192,"c":"b","tight":true}]},{"shape":"hex","x":137,"y":94,"w":111,"h":116,"z":3,"color":"#f472b6","screws":[{"x":166,"y":147,"c":"b"},{"x":194,"y":108,"c":"g"},{"x":194,"y":145,"c":"g"}]},{"shape":"ellipse","x":198,"y":66,"w":138,"h":73,"z":2,"color":"#fbbf24","screws":[{"x":310,"y":90,"c":"b"},{"x":220,"y":99,"c":"b"},{"x":270,"y":111,"c":"g"}]},{"shape":"rect","x":278,"y":14,"w":112,"h":94,"z":1,"color":"#a78bfa","screws":[{"x":297,"y":62,"c":"g"},{"x":353,"y":32,"c":"b"},{"x":365,"y":63,"c":"g"}]}],"time":80},{"id":24,"panels":[{"shape":"diamond","x":201,"y":86,"w":140,"h":117,"z":5,"color":"#fb7185","screws":[{"x":246,"y":147,"c":"b"},{"x":262,"y":120,"c":"b"}]},{"shape":"octa","x":131,"y":150,"w":166,"h":116,"z":4,"color":"#4ade80","screws":[{"x":174,"y":206,"c":"b"},{"x":259,"y":189,"c":"b"},{"x":246,"y":239,"c":"b"},{"x":230,"y":201,"c":"b"}]},{"shape":"ellipse","x":84,"y":148,"w":114,"h":97,"z":3,"color":"#fb7185","screws":[{"x":105,"y":190,"c":"v"},{"x":172,"y":177,"c":"v"},{"x":148,"y":220,"c":"v"}]},{"shape":"rect","x":106,"y":73,"w":92,"h":81,"z":2,"color":"#34d399","screws":[{"x":132,"y":131,"c":"v"},{"x":184,"y":136,"c":"v"},{"x":179,"y":89,"c":"v"},{"x":146,"y":89,"c":"b"}]},{"shape":"rect","x":177,"y":26,"w":100,"h":120,"z":1,"color":"#fb7185","screws":[{"x":216,"y":98,"c":"b"},{"x":204,"y":49,"c":"b"}]}],"time":80},{"id":25,"panels":[{"shape":"octa","x":122,"y":85,"w":145,"h":96,"z":5,"color":"#22d3ee","screws":[{"x":248,"y":128,"c":"v"},{"x":208,"y":137,"c":"a"},{"x":170,"y":154,"c":"v"},{"x":233,"y":155,"c":"a"}]},{"shape":"hex","x":74,"y":91,"w":129,"h":92,"z":4,"color":"#34d399","screws":[{"x":115,"y":129,"c":"a"},{"x":111,"y":158,"c":"v"},{"x":178,"y":119,"c":"v"},{"x":151,"y":116,"c":"v"},{"x":87,"y":139,"c":"r"}]},{"shape":"hex","x":118,"y":155,"w":109,"h":63,"z":3,"color":"#4ade80","screws":[{"x":170,"y":192,"c":"r"},{"x":198,"y":175,"c":"v","tight":true}]},{"shape":"diamond","x":67,"y":99,"w":162,"h":107,"z":2,"color":"#fbbf24","screws":[{"x":140,"y":148,"c":"r"},{"x":142,"y":179,"c":"v"}]},{"shape":"diamond","x":203,"y":98,"w":161,"h":69,"z":1,"color":"#818cf8","screws":[{"x":278,"y":149,"c":"v"},{"x":279,"y":118,"c":"v"}]}],"time":80},{"id":26,"panels":[{"shape":"diamond","x":25,"y":16,"w":139,"h":65,"z":5,"color":"#f472b6","screws":[{"x":104,"y":34,"c":"b"},{"x":121,"y":57,"c":"b"},{"x":81,"y":52,"c":"b"},{"x":50,"y":48,"c":"v"}]},{"shape":"rect","x":61,"y":73,"w":152,"h":66,"z":4,"color":"#34d399","screws":[{"x":138,"y":107,"c":"v"},{"x":95,"y":90,"c":"v"},{"x":184,"y":124,"c":"g"},{"x":176,"y":94,"c":"a"},{"x":87,"y":124,"c":"a"}]},{"shape":"rect","x":169,"y":109,"w":90,"h":110,"z":3,"color":"#fbbf24","screws":[{"x":199,"y":195,"c":"g","tight":true},{"x":216,"y":133,"c":"g"},{"x":234,"y":180,"c":"a"}]},{"shape":"rect","x":209,"y":153,"w":122,"h":101,"z":2,"color":"#34d399","screws":[{"x":288,"y":212,"c":"a"},{"x":274,"y":180,"c":"v"},{"x":318,"y":210,"c":"v"}]},{"shape":"hex","x":270,"y":227,"w":102,"h":61,"z":1,"color":"#4ade80","screws":[{"x":315,"y":260,"c":"a","tight":true},{"x":349,"y":266,"c":"a"},{"x":287,"y":251,"c":"v"}]}],"time":85},{"id":27,"panels":[{"shape":"octa","x":134,"y":123,"w":115,"h":117,"z":5,"color":"#22d3ee","screws":[{"x":182,"y":199,"c":"g"},{"x":197,"y":145,"c":"b"},{"x":213,"y":179,"c":"g"},{"x":167,"y":222,"c":"b"}]},{"shape":"ellipse","x":197,"y":133,"w":105,"h":87,"z":4,"color":"#fb7185","screws":[{"x":256,"y":170,"c":"g","tight":true},{"x":230,"y":151,"c":"b"},{"x":238,"y":196,"c":"b"},{"x":271,"y":202,"c":"b"},{"x":288,"y":174,"c":"b"}]},{"shape":"hex","x":68,"y":139,"w":163,"h":97,"z":3,"color":"#818cf8","screws":[{"x":110,"y":192,"c":"b"},{"x":141,"y":169,"c":"b"},{"x":149,"y":200,"c":"b"},{"x":168,"y":160,"c":"g"},{"x":121,"y":220,"c":"v"}]},{"shape":"ellipse","x":102,"y":116,"w":99,"h":108,"z":2,"color":"#fb7185","screws":[{"x":144,"y":129,"c":"g"},{"x":118,"y":148,"c":"g"}]},{"shape":"hex","x":173,"y":112,"w":154,"h":111,"z":1,"color":"#f472b6","screws":[{"x":268,"y":129,"c":"v"},{"x":296,"y":142,"c":"v"}]}],"time":85},{"id":28,"panels":[{"shape":"rect","x":20,"y":168,"w":92,"h":111,"z":5,"color":"#22d3ee","screws":[{"x":37,"y":210,"c":"r","tight":true},{"x":96,"y":204,"c":"r"},{"x":65,"y":237,"c":"r"},{"x":37,"y":238,"c":"a"}]},{"shape":"octa","x":88,"y":139,"w":101,"h":93,"z":4,"color":"#34d399","screws":[{"x":130,"y":183,"c":"a"},{"x":164,"y":168,"c":"a","tight":true},{"x":172,"y":195,"c":"g"}]},{"shape":"rect","x":125,"y":126,"w":140,"h":69,"z":3,"color":"#fbbf24","screws":[{"x":232,"y":146,"c":"g"},{"x":174,"y":140,"c":"g"},{"x":204,"y":165,"c":"b"},{"x":144,"y":145,"c":"b"},{"x":229,"y":181,"c":"b"}]},{"shape":"ellipse","x":160,"y":52,"w":166,"h":84,"z":2,"color":"#fb7185","screws":[{"x":274,"y":94,"c":"r"},{"x":188,"y":96,"c":"r"},{"x":309,"y":80,"c":"r"},{"x":220,"y":102,"c":"r"},{"x":225,"y":67,"c":"r"}]},{"shape":"octa","x":220,"y":10,"w":157,"h":103,"z":1,"color":"#4ade80","screws":[{"x":258,"y":58,"c":"r"},{"x":264,"y":31,"c":"a","tight":true},{"x":345,"y":91,"c":"a"},{"x":288,"y":52,"c":"a"}]}],"time":85},{"id":29,"panels":[{"shape":"ellipse","x":24,"y":168,"w":153,"h":117,"z":5,"color":"#f472b6","screws":[{"x":84,"y":240,"c":"b"},{"x":59,"y":199,"c":"b"},{"x":97,"y":205,"c":"a"},{"x":38,"y":221,"c":"a"},{"x":48,"y":247,"c":"b","tight":true}]},{"shape":"octa","x":73,"y":176,"w":162,"h":60,"z":4,"color":"#a78bfa","screws":[{"x":145,"y":223,"c":"a"},{"x":187,"y":189,"c":"r","tight":true},{"x":214,"y":190,"c":"r"},{"x":187,"y":218,"c":"r"}]},{"shape":"rect","x":119,"y":85,"w":165,"h":113,"z":3,"color":"#fbbf24","screws":[{"x":140,"y":146,"c":"r"},{"x":197,"y":113,"c":"r"},{"x":256,"y":176,"c":"r","tight":true},{"x":185,"y":142,"c":"a","tight":true},{"x":137,"y":180,"c":"a"}]},{"shape":"diamond","x":218,"y":50,"w":112,"h":116,"z":2,"color":"#22d3ee","screws":[{"x":274,"y":111,"c":"g"},{"x":246,"y":110,"c":"g"},{"x":266,"y":141,"c":"a"}]},{"shape":"octa","x":256,"y":10,"w":134,"h":73,"z":1,"color":"#fbbf24","screws":[{"x":300,"y":44,"c":"g"},{"x":364,"y":61,"c":"r"},{"x":329,"y":55,"c":"r"},{"x":336,"y":24,"c":"r"}]}],"time":85},{"id":30,"panels":[{"shape":"rect","x":190,"y":102,"w":136,"h":112,"z":5,"color":"#22d3ee","screws":[{"x":250,"y":126,"c":"g"},{"x":217,"y":171,"c":"b"},{"x":304,"y":194,"c":"g"},{"x":281,"y":162,"c":"g"}]},{"shape":"ellipse","x":172,"y":169,"w":99,"h":94,"z":4,"color":"#34d399","screws":[{"x":195,"y":194,"c":"b"},{"x":232,"y":207,"c":"b"},{"x":219,"y":241,"c":"g","tight":true}]},{"shape":"rect","x":107,"y":151,"w":93,"h":64,"z":3,"color":"#fbbf24","screws":[{"x":160,"y":193,"c":"g","tight":true},{"x":153,"y":164,"c":"g"},{"x":134,"y":202,"c":"g"},{"x":185,"y":164,"c":"g"}]},{"shape":"octa","x":99,"y":80,"w":93,"h":63,"z":2,"color":"#34d399","screws":[{"x":164,"y":120,"c":"g"},{"x":135,"y":117,"c":"g"},{"x":119,"y":94,"c":"r","tight":true},{"x":173,"y":94,"c":"r"}]},{"shape":"octa","x":136,"y":48,"w":155,"h":94,"z":1,"color":"#4ade80","screws":[{"x":255,"y":63,"c":"g"},{"x":196,"y":69,"c":"g"},{"x":276,"y":104,"c":"r"}]}],"time":95},{"id":31,"panels":[{"shape":"rect","x":77,"y":49,"w":153,"h":118,"z":5,"color":"#fbbf24","screws":[{"x":189,"y":114,"c":"b"},{"x":158,"y":64,"c":"b"},{"x":136,"y":150,"c":"b"}]},{"shape":"hex","x":127,"y":24,"w":146,"h":68,"z":4,"color":"#a78bfa","screws":[{"x":212,"y":55,"c":"b"},{"x":253,"y":64,"c":"b"},{"x":184,"y":40,"c":"b"},{"x":188,"y":79,"c":"a"}]},{"shape":"octa","x":243,"y":50,"w":131,"h":109,"z":3,"color":"#fb7185","screws":[{"x":353,"y":75,"c":"r","tight":true},{"x":300,"y":146,"c":"a"},{"x":331,"y":91,"c":"r"},{"x":282,"y":66,"c":"r"}]},{"shape":"octa","x":123,"y":103,"w":119,"h":70,"z":2,"color":"#a78bfa","screws":[{"x":220,"y":148,"c":"a"},{"x":166,"y":133,"c":"r"},{"x":218,"y":118,"c":"r"},{"x":185,"y":160,"c":"r"}]},{"shape":"rect","x":32,"y":88,"w":119,"h":98,"z":1,"color":"#f472b6","screws":[{"x":96,"y":131,"c":"r"},{"x":45,"y":144,"c":"r"},{"x":69,"y":163,"c":"r"},{"x":119,"y":103,"c":"v"},{"x":113,"y":171,"c":"v"},{"x":54,"y":108,"c":"v"}]}],"time":85},{"id":32,"panels":[{"shape":"octa","x":10,"y":23,"w":157,"h":90,"z":5,"color":"#fbbf24","screws":[{"x":46,"y":47,"c":"a"},{"x":85,"y":62,"c":"a"},{"x":103,"y":85,"c":"a"}]},{"shape":"octa","x":64,"y":48,"w":136,"h":91,"z":4,"color":"#818cf8","screws":[{"x":141,"y":87,"c":"b"},{"x":89,"y":116,"c":"b"},{"x":185,"y":121,"c":"b"}]},{"shape":"ellipse","x":128,"y":87,"w":147,"h":106,"z":3,"color":"#34d399","screws":[{"x":254,"y":126,"c":"a"},{"x":214,"y":146,"c":"a"},{"x":250,"y":159,"c":"a"}]},{"shape":"hex","x":181,"y":175,"w":130,"h":61,"z":2,"color":"#4ade80","screws":[{"x":199,"y":203,"c":"a"},{"x":255,"y":218,"c":"a"},{"x":254,"y":191,"c":"a"},{"x":293,"y":208,"c":"a"},{"x":228,"y":205,"c":"a"}]},{"shape":"diamond","x":271,"y":160,"w":119,"h":118,"z":1,"color":"#f472b6","screws":[{"x":333,"y":211,"c":"a"},{"x":361,"y":213,"c":"a"},{"x":312,"y":234,"c":"a","tight":true},{"x":356,"y":240,"c":"a"}]}],"time":85},{"id":33,"panels":[{"shape":"diamond","x":120,"y":139,"w":154,"h":69,"z":5,"color":"#fb7185","screws":[{"x":211,"y":187,"c":"r","tight":true},{"x":178,"y":162,"c":"v"},{"x":211,"y":160,"c":"v"},{"x":238,"y":170,"c":"r","tight":true}]},{"shape":"hex","x":180,"y":71,"w":144,"h":83,"z":4,"color":"#a78bfa","screws":[{"x":227,"y":94,"c":"v"},{"x":268,"y":136,"c":"r","tight":true},{"x":289,"y":106,"c":"b"},{"x":244,"y":120,"c":"b"}]},{"shape":"hex","x":111,"y":127,"w":95,"h":62,"z":3,"color":"#fbbf24","screws":[{"x":133,"y":157,"c":"a"},{"x":159,"y":142,"c":"b"}]},{"shape":"diamond","x":128,"y":141,"w":100,"h":99,"z":2,"color":"#34d399","screws":[{"x":186,"y":218,"c":"a"},{"x":153,"y":178,"c":"a"},{"x":156,"y":206,"c":"a","tight":true},{"x":183,"y":190,"c":"v"}]},{"shape":"rect","x":83,"y":76,"w":165,"h":102,"z":1,"color":"#fbbf24","screws":[{"x":129,"y":115,"c":"v"},{"x":102,"y":148,"c":"v"},{"x":177,"y":119,"c":"a","tight":true},{"x":100,"y":110,"c":"a"}]}],"time":85},{"id":34,"panels":[{"shape":"rect","x":52,"y":46,"w":150,"h":72,"z":5,"color":"#a78bfa","screws":[{"x":86,"y":66,"c":"b"},{"x":187,"y":66,"c":"b"},{"x":116,"y":87,"c":"b"},{"x":150,"y":98,"c":"b"}]},{"shape":"hex","x":214,"y":102,"w":116,"h":67,"z":4,"color":"#fb7185","screws":[{"x":296,"y":140,"c":"b"},{"x":253,"y":123,"c":"b"},{"x":246,"y":151,"c":"a","tight":true}]},{"shape":"diamond","x":74,"y":30,"w":103,"h":119,"z":3,"color":"#22d3ee","screws":[{"x":118,"y":117,"c":"a"},{"x":141,"y":71,"c":"a"},{"x":120,"y":52,"c":"g"}]},{"shape":"ellipse","x":265,"y":47,"w":105,"h":89,"z":2,"color":"#fbbf24","screws":[{"x":279,"y":91,"c":"g"},{"x":323,"y":122,"c":"g"},{"x":351,"y":91,"c":"g","tight":true},{"x":302,"y":62,"c":"b"}]},{"shape":"diamond","x":116,"y":140,"w":108,"h":69,"z":1,"color":"#a78bfa","screws":[{"x":165,"y":165,"c":"g"},{"x":139,"y":173,"c":"g"},{"x":170,"y":192,"c":"b"},{"x":195,"y":172,"c":"b"}]}],"time":85},{"id":35,"panels":[{"shape":"rect","x":187,"y":101,"w":152,"h":97,"z":5,"color":"#4ade80","screws":[{"x":296,"y":169,"c":"a"},{"x":322,"y":141,"c":"a"},{"x":269,"y":156,"c":"g"},{"x":214,"y":181,"c":"g","tight":true},{"x":252,"y":128,"c":"g"}]},{"shape":"ellipse","x":147,"y":167,"w":148,"h":83,"z":4,"color":"#818cf8","screws":[{"x":183,"y":215,"c":"a"},{"x":214,"y":226,"c":"a"},{"x":258,"y":233,"c":"a","tight":true}]},{"shape":"octa","x":76,"y":141,"w":136,"h":83,"z":3,"color":"#fbbf24","screws":[{"x":195,"y":161,"c":"a","tight":true},{"x":130,"y":198,"c":"b"},{"x":101,"y":196,"c":"b"}]},{"shape":"octa","x":74,"y":74,"w":142,"h":69,"z":2,"color":"#fb7185","screws":[{"x":98,"y":106,"c":"b"},{"x":157,"y":128,"c":"r"},{"x":151,"y":98,"c":"b","tight":true},{"x":184,"y":119,"c":"b"}]},{"shape":"diamond","x":173,"y":31,"w":93,"h":115,"z":1,"color":"#34d399","screws":[{"x":218,"y":68,"c":"r","tight":true},{"x":222,"y":107,"c":"r"},{"x":196,"y":84,"c":"b"}]}],"time":85},{"id":36,"panels":[{"shape":"rect","x":185,"y":100,"w":154,"h":94,"z":5,"color":"#818cf8","screws":[{"x":282,"y":152,"c":"r"},{"x":217,"y":178,"c":"r"},{"x":312,"y":167,"c":"g"}]},{"shape":"rect","x":152,"y":172,"w":124,"h":77,"z":4,"color":"#34d399","screws":[{"x":189,"y":187,"c":"g"},{"x":252,"y":189,"c":"g"},{"x":203,"y":218,"c":"r"}]},{"shape":"octa","x":93,"y":147,"w":92,"h":89,"z":3,"color":"#fbbf24","screws":[{"x":167,"y":215,"c":"r"},{"x":116,"y":222,"c":"g"},{"x":162,"y":188,"c":"r"}]},{"shape":"hex","x":88,"y":82,"w":134,"h":66,"z":2,"color":"#fb7185","screws":[{"x":177,"y":120,"c":"r"},{"x":127,"y":99,"c":"g"},{"x":204,"y":120,"c":"g","tight":true},{"x":106,"y":116,"c":"b"},{"x":136,"y":133,"c":"b"}]},{"shape":"ellipse","x":148,"y":29,"w":146,"h":100,"z":1,"color":"#818cf8","screws":[{"x":187,"y":87,"c":"b"},{"x":231,"y":72,"c":"b"},{"x":178,"y":59,"c":"b"},{"x":259,"y":66,"c":"b"}]}],"time":85},{"id":37,"panels":[{"shape":"hex","x":32,"y":180,"w":118,"h":83,"z":5,"color":"#22d3ee","screws":[{"x":104,"y":205,"c":"g"},{"x":62,"y":234,"c":"g"},{"x":102,"y":233,"c":"g"},{"x":79,"y":194,"c":"g"},{"x":132,"y":216,"c":"g"}]},{"shape":"octa","x":66,"y":26,"w":129,"h":110,"z":4,"color":"#4ade80","screws":[{"x":95,"y":106,"c":"g"},{"x":127,"y":81,"c":"a"},{"x":163,"y":55,"c":"v"},{"x":98,"y":65,"c":"v","tight":true}]},{"shape":"octa","x":74,"y":75,"w":125,"h":93,"z":3,"color":"#fb7185","screws":[{"x":120,"y":128,"c":"a"},{"x":165,"y":151,"c":"v","tight":true},{"x":87,"y":134,"c":"a"}]},{"shape":"diamond","x":146,"y":35,"w":147,"h":114,"z":2,"color":"#4ade80","screws":[{"x":221,"y":111,"c":"v"},{"x":210,"y":61,"c":"v"},{"x":238,"y":89,"c":"v"},{"x":183,"y":91,"c":"b"}]},{"shape":"rect","x":79,"y":39,"w":114,"h":63,"z":1,"color":"#818cf8","screws":[{"x":156,"y":89,"c":"b","tight":true},{"x":135,"y":55,"c":"b"}]}],"time":85},{"id":38,"panels":[{"shape":"octa","x":10,"y":10,"w":96,"h":97,"z":5,"color":"#818cf8","screws":[{"x":46,"y":44,"c":"a"},{"x":90,"y":77,"c":"a"},{"x":93,"y":34,"c":"b"},{"x":53,"y":77,"c":"a","tight":true}]},{"shape":"octa","x":81,"y":58,"w":162,"h":74,"z":4,"color":"#fbbf24","screws":[{"x":145,"y":76,"c":"b","tight":true},{"x":169,"y":101,"c":"b"},{"x":124,"y":118,"c":"a"},{"x":197,"y":117,"c":"b"}]},{"shape":"rect","x":154,"y":90,"w":113,"h":118,"z":3,"color":"#4ade80","screws":[{"x":171,"y":178,"c":"a"},{"x":226,"y":106,"c":"a"},{"x":238,"y":136,"c":"b"},{"x":222,"y":169,"c":"b"},{"x":209,"y":143,"c":"g"},{"x":194,"y":195,"c":"v"}]},{"shape":"diamond","x":191,"y":160,"w":125,"h":70,"z":2,"color":"#f472b6","screws":[{"x":273,"y":191,"c":"v"},{"x":226,"y":196,"c":"v"},{"x":247,"y":213,"c":"g","tight":true},{"x":250,"y":175,"c":"g"}]},{"shape":"rect","x":257,"y":193,"w":133,"h":97,"z":1,"color":"#a78bfa","screws":[{"x":332,"y":220,"c":"a","tight":true},{"x":361,"y":261,"c":"a"},{"x":313,"y":247,"c":"g"},{"x":282,"y":275,"c":"g"},{"x":276,"y":230,"c":"g"},{"x":360,"y":228,"c":"a"}]}],"time":85},{"id":39,"panels":[{"shape":"diamond","x":125,"y":130,"w":96,"h":81,"z":5,"color":"#fb7185","screws":[{"x":172,"y":181,"c":"b"},{"x":207,"y":170,"c":"v"},{"x":177,"y":149,"c":"v","tight":true}]},{"shape":"rect","x":128,"y":128,"w":166,"h":114,"z":4,"color":"#4ade80","screws":[{"x":262,"y":189,"c":"b"},{"x":182,"y":222,"c":"b"},{"x":215,"y":227,"c":"v"}]},{"shape":"ellipse","x":166,"y":91,"w":130,"h":108,"z":3,"color":"#22d3ee","screws":[{"x":271,"y":120,"c":"a"},{"x":230,"y":109,"c":"a"},{"x":204,"y":142,"c":"a"}]},{"shape":"ellipse","x":164,"y":134,"w":151,"h":74,"z":2,"color":"#fbbf24","screws":[{"x":235,"y":191,"c":"r"},{"x":270,"y":151,"c":"r"},{"x":231,"y":156,"c":"r"},{"x":298,"y":179,"c":"r"}]},{"shape":"rect","x":181,"y":77,"w":100,"h":117,"z":1,"color":"#22d3ee","screws":[{"x":194,"y":92,"c":"r"},{"x":256,"y":94,"c":"r"}]}],"time":85},{"id":40,"panels":[{"shape":"hex","x":50,"y":118,"w":132,"h":99,"z":5,"color":"#a78bfa","screws":[{"x":106,"y":163,"c":"a"},{"x":161,"y":172,"c":"v"},{"x":124,"y":140,"c":"v"},{"x":88,"y":141,"c":"v"}]},{"shape":"hex","x":207,"y":122,"w":134,"h":66,"z":4,"color":"#fb7185","screws":[{"x":293,"y":140,"c":"a","tight":true},{"x":263,"y":157,"c":"a","tight":true},{"x":223,"y":151,"c":"r"}]},{"shape":"octa","x":50,"y":29,"w":122,"h":71,"z":3,"color":"#f472b6","screws":[{"x":119,"y":72,"c":"b"},{"x":158,"y":44,"c":"r"},{"x":85,"y":80,"c":"b"},{"x":74,"y":45,"c":"r"}]},{"shape":"ellipse","x":234,"y":193,"w":111,"h":82,"z":2,"color":"#818cf8","screws":[{"x":274,"y":249,"c":"b"},{"x":305,"y":253,"c":"r"},{"x":285,"y":211,"c":"r"},{"x":251,"y":223,"c":"r"}]},{"shape":"hex","x":17,"y":92,"w":110,"h":105,"z":1,"color":"#f472b6","screws":[{"x":47,"y":153,"c":"r"},{"x":70,"y":119,"c":"r"},{"x":53,"y":180,"c":"r"},{"x":81,"y":179,"c":"a"},{"x":96,"y":111,"c":"a"},{"x":40,"y":124,"c":"a"}]}],"time":95},{"id":41,"panels":[{"shape":"ellipse","x":24,"y":201,"w":115,"h":77,"z":5,"color":"#fbbf24","screws":[{"x":101,"y":228,"c":"r"},{"x":78,"y":265,"c":"r"},{"x":115,"y":257,"c":"r"},{"x":69,"y":218,"c":"g"},{"x":47,"y":254,"c":"g","tight":true}]},{"shape":"rect","x":66,"y":132,"w":143,"h":112,"z":4,"color":"#22d3ee","screws":[{"x":145,"y":222,"c":"g"},{"x":192,"y":162,"c":"g"},{"x":132,"y":148,"c":"g"},{"x":181,"y":222,"c":"g"},{"x":139,"y":180,"c":"a"}]},{"shape":"rect","x":140,"y":96,"w":138,"h":103,"z":3,"color":"#34d399","screws":[{"x":192,"y":123,"c":"a"},{"x":220,"y":158,"c":"a"},{"x":164,"y":115,"c":"r"},{"x":249,"y":148,"c":"a"},{"x":261,"y":186,"c":"a"}]},{"shape":"octa","x":216,"y":71,"w":96,"h":66,"z":2,"color":"#22d3ee","screws":[{"x":239,"y":117,"c":"r"},{"x":277,"y":117,"c":"r"},{"x":263,"y":89,"c":"a","tight":true},{"x":298,"y":87,"c":"r"},{"x":236,"y":85,"c":"a"}]},{"shape":"octa","x":240,"y":22,"w":147,"h":88,"z":1,"color":"#fbbf24","screws":[{"x":357,"y":48,"c":"a"},{"x":333,"y":84,"c":"a"},{"x":277,"y":37,"c":"r"},{"x":307,"y":53,"c":"r","tight":true}]}],"time":90},{"id":42,"panels":[{"shape":"rect","x":98,"y":84,"w":143,"h":105,"z":5,"color":"#fb7185","screws":[{"x":223,"y":99,"c":"r"},{"x":145,"y":133,"c":"b"},{"x":116,"y":167,"c":"r"},{"x":111,"y":137,"c":"r"}]},{"shape":"octa","x":236,"y":109,"w":108,"h":67,"z":4,"color":"#4ade80","screws":[{"x":282,"y":133,"c":"b"},{"x":256,"y":141,"c":"b"},{"x":303,"y":151,"c":"a"},{"x":327,"y":131,"c":"a","tight":true}]},{"shape":"ellipse","x":62,"y":74,"w":151,"h":108,"z":3,"color":"#fb7185","screws":[{"x":93,"y":111,"c":"g","tight":true},{"x":196,"y":118,"c":"g","tight":true},{"x":158,"y":165,"c":"a","tight":true},{"x":181,"y":144,"c":"g"}]},{"shape":"hex","x":245,"y":193,"w":109,"h":72,"z":2,"color":"#34d399","screws":[{"x":287,"y":216,"c":"r"},{"x":330,"y":232,"c":"b","tight":true},{"x":282,"y":247,"c":"b"}]},{"shape":"hex","x":186,"y":183,"w":166,"h":73,"z":1,"color":"#fbbf24","screws":[{"x":254,"y":202,"c":"r"},{"x":315,"y":200,"c":"r"},{"x":206,"y":214,"c":"b"}]}],"time":90},{"id":43,"panels":[{"shape":"diamond","x":282,"y":25,"w":94,"h":119,"z":5,"color":"#f472b6","screws":[{"x":337,"y":89,"c":"a"},{"x":315,"y":107,"c":"v","tight":true},{"x":329,"y":59,"c":"a","tight":true},{"x":303,"y":75,"c":"a"}]},{"shape":"octa","x":137,"y":170,"w":156,"h":61,"z":4,"color":"#34d399","screws":[{"x":222,"y":203,"c":"v","tight":true},{"x":249,"y":201,"c":"v"},{"x":158,"y":218,"c":"r","tight":true},{"x":151,"y":184,"c":"r"}]},{"shape":"hex","x":145,"y":176,"w":102,"h":63,"z":3,"color":"#f472b6","screws":[{"x":191,"y":224,"c":"r"},{"x":177,"y":196,"c":"a"}]},{"shape":"octa","x":139,"y":86,"w":160,"h":91,"z":2,"color":"#34d399","screws":[{"x":190,"y":125,"c":"a","tight":true},{"x":259,"y":147,"c":"a"},{"x":206,"y":148,"c":"v"}]},{"shape":"diamond","x":208,"y":190,"w":164,"h":89,"z":1,"color":"#fb7185","screws":[{"x":273,"y":239,"c":"v"},{"x":318,"y":219,"c":"a"},{"x":331,"y":244,"c":"a"},{"x":285,"y":207,"c":"a"},{"x":296,"y":259,"c":"v"}]}],"time":90},{"id":44,"panels":[{"shape":"hex","x":10,"y":18,"w":147,"h":70,"z":5,"color":"#fbbf24","screws":[{"x":50,"y":38,"c":"a"},{"x":78,"y":57,"c":"a","tight":true},{"x":120,"y":39,"c":"a"},{"x":46,"y":74,"c":"a"}]},{"shape":"rect","x":68,"y":63,"w":95,"h":101,"z":4,"color":"#818cf8","screws":[{"x":110,"y":120,"c":"a","tight":true},{"x":81,"y":151,"c":"a","tight":true},{"x":85,"y":109,"c":"v"}]},{"shape":"diamond","x":156,"y":106,"w":94,"h":61,"z":3,"color":"#22d3ee","screws":[{"x":216,"y":141,"c":"v"},{"x":181,"y":137,"c":"a"}]},{"shape":"octa","x":192,"y":141,"w":138,"h":115,"z":2,"color":"#a78bfa","screws":[{"x":232,"y":228,"c":"a"},{"x":295,"y":234,"c":"a"},{"x":229,"y":183,"c":"v"}]},{"shape":"rect","x":218,"y":195,"w":169,"h":93,"z":1,"color":"#fb7185","screws":[{"x":237,"y":260,"c":"v"},{"x":310,"y":271,"c":"r"},{"x":277,"y":271,"c":"r"},{"x":268,"y":238,"c":"v","tight":true},{"x":349,"y":208,"c":"r"},{"x":356,"y":257,"c":"v"}]}],"time":90},{"id":45,"panels":[{"shape":"octa","x":130,"y":127,"w":160,"h":82,"z":5,"color":"#fb7185","screws":[{"x":166,"y":148,"c":"g"},{"x":171,"y":184,"c":"g"},{"x":236,"y":143,"c":"g","tight":true},{"x":224,"y":184,"c":"g"},{"x":143,"y":175,"c":"g"}]},{"shape":"ellipse","x":101,"y":57,"w":150,"h":106,"z":4,"color":"#4ade80","screws":[{"x":140,"y":131,"c":"g"},{"x":229,"y":93,"c":"a"},{"x":198,"y":100,"c":"a"},{"x":129,"y":99,"c":"a","tight":true}]},{"shape":"octa","x":154,"y":127,"w":100,"h":84,"z":3,"color":"#fbbf24","screws":[{"x":202,"y":168,"c":"r"},{"x":196,"y":198,"c":"r"},{"x":204,"y":140,"c":"r"}]},{"shape":"rect","x":140,"y":100,"w":167,"h":115,"z":2,"color":"#4ade80","screws":[{"x":260,"y":177,"c":"a"},{"x":284,"y":151,"c":"a"},{"x":286,"y":198,"c":"a"},{"x":275,"y":119,"c":"a"}]},{"shape":"rect","x":159,"y":83,"w":143,"h":83,"z":1,"color":"#818cf8","screws":[{"x":248,"y":114,"c":"a"},{"x":172,"y":109,"c":"a","tight":true}]}],"time":90},{"id":46,"panels":[{"shape":"diamond","x":45,"y":49,"w":135,"h":96,"z":5,"color":"#818cf8","screws":[{"x":111,"y":96,"c":"r"},{"x":140,"y":82,"c":"r"},{"x":77,"y":86,"c":"r"}]},{"shape":"octa","x":228,"y":66,"w":91,"h":99,"z":4,"color":"#34d399","screws":[{"x":264,"y":98,"c":"b"},{"x":279,"y":140,"c":"b"},{"x":302,"y":105,"c":"b"},{"x":248,"y":152,"c":"b"}]},{"shape":"hex","x":15,"y":57,"w":129,"h":62,"z":3,"color":"#4ade80","screws":[{"x":48,"y":89,"c":"r"},{"x":100,"y":70,"c":"r"}]},{"shape":"octa","x":197,"y":24,"w":111,"h":92,"z":2,"color":"#fbbf24","screws":[{"x":251,"y":53,"c":"b","tight":true},{"x":217,"y":46,"c":"r"},{"x":282,"y":58,"c":"b"},{"x":235,"y":103,"c":"a"},{"x":222,"y":76,"c":"a"}]},{"shape":"diamond","x":37,"y":128,"w":162,"h":94,"z":1,"color":"#22d3ee","screws":[{"x":138,"y":172,"c":"b"},{"x":110,"y":176,"c":"b"},{"x":85,"y":187,"c":"a"},{"x":167,"y":169,"c":"b"}]}],"time":90},{"id":47,"panels":[{"shape":"diamond","x":23,"y":181,"w":163,"h":109,"z":5,"color":"#fbbf24","screws":[{"x":123,"y":218,"c":"v"},{"x":105,"y":261,"c":"v"},{"x":64,"y":237,"c":"r"},{"x":158,"y":241,"c":"r"}]},{"shape":"diamond","x":71,"y":169,"w":129,"h":66,"z":4,"color":"#22d3ee","screws":[{"x":152,"y":212,"c":"v","tight":true},{"x":98,"y":204,"c":"r"},{"x":120,"y":188,"c":"g","tight":true}]},{"shape":"octa","x":159,"y":98,"w":90,"h":104,"z":3,"color":"#f472b6","screws":[{"x":218,"y":117,"c":"a"},{"x":189,"y":113,"c":"a"},{"x":236,"y":146,"c":"a"},{"x":203,"y":155,"c":"g"}]},{"shape":"octa","x":203,"y":52,"w":134,"h":80,"z":2,"color":"#fb7185","screws":[{"x":233,"y":73,"c":"g","tight":true},{"x":271,"y":93,"c":"a"},{"x":300,"y":94,"c":"a"},{"x":252,"y":117,"c":"a"}]},{"shape":"ellipse","x":272,"y":10,"w":118,"h":87,"z":1,"color":"#818cf8","screws":[{"x":359,"y":44,"c":"b"},{"x":324,"y":32,"c":"b","tight":true},{"x":341,"y":72,"c":"b"}]}],"time":90},{"id":48,"panels":[{"shape":"ellipse","x":181,"y":109,"w":154,"h":75,"z":5,"color":"#a78bfa","screws":[{"x":308,"y":150,"c":"a"},{"x":273,"y":157,"c":"r"},{"x":257,"y":128,"c":"a"},{"x":226,"y":125,"c":"r"}]},{"shape":"octa","x":143,"y":168,"w":169,"h":75,"z":4,"color":"#f472b6","screws":[{"x":179,"y":210,"c":"a"},{"x":293,"y":213,"c":"r"},{"x":228,"y":183,"c":"r"},{"x":235,"y":223,"c":"r"}]},{"shape":"ellipse","x":76,"y":147,"w":125,"h":94,"z":3,"color":"#fb7185","screws":[{"x":141,"y":218,"c":"a"},{"x":183,"y":180,"c":"a"},{"x":112,"y":169,"c":"a"},{"x":140,"y":173,"c":"r"},{"x":117,"y":200,"c":"g"}]},{"shape":"hex","x":103,"y":64,"w":96,"h":105,"z":2,"color":"#f472b6","screws":[{"x":129,"y":91,"c":"g"},{"x":185,"y":112,"c":"g"},{"x":131,"y":143,"c":"b"},{"x":159,"y":92,"c":"b"},{"x":156,"y":120,"c":"b","tight":true}]},{"shape":"diamond","x":153,"y":44,"w":138,"h":86,"z":1,"color":"#22d3ee","screws":[{"x":227,"y":92,"c":"b","tight":true},{"x":217,"y":65,"c":"b"},{"x":257,"y":91,"c":"b"}]}],"time":90},{"id":49,"panels":[{"shape":"hex","x":21,"y":10,"w":126,"h":97,"z":5,"color":"#818cf8","screws":[{"x":73,"y":92,"c":"b","tight":true},{"x":47,"y":61,"c":"v"},{"x":114,"y":64,"c":"v","tight":true},{"x":61,"y":29,"c":"b","tight":true},{"x":110,"y":92,"c":"b"}]},{"shape":"hex","x":72,"y":55,"w":101,"h":91,"z":4,"color":"#fb7185","screws":[{"x":136,"y":131,"c":"v"},{"x":139,"y":86,"c":"v"},{"x":107,"y":132,"c":"v"},{"x":155,"y":108,"c":"g"}]},{"shape":"octa","x":152,"y":114,"w":132,"h":92,"z":3,"color":"#4ade80","screws":[{"x":210,"y":178,"c":"v"},{"x":246,"y":143,"c":"g"},{"x":177,"y":140,"c":"g"}]},{"shape":"rect","x":192,"y":139,"w":143,"h":104,"z":2,"color":"#818cf8","screws":[{"x":292,"y":181,"c":"b"},{"x":293,"y":230,"c":"g","tight":true},{"x":250,"y":177,"c":"b"}]},{"shape":"diamond","x":286,"y":216,"w":97,"h":74,"z":1,"color":"#a78bfa","screws":[{"x":333,"y":259,"c":"g"},{"x":334,"y":231,"c":"g"},{"x":358,"y":247,"c":"b"}]}],"time":90},{"id":50,"panels":[{"shape":"diamond","x":10,"y":21,"w":128,"h":111,"z":5,"color":"#fbbf24","screws":[{"x":96,"y":95,"c":"g"},{"x":74,"y":74,"c":"a","tight":true},{"x":120,"y":74,"c":"g"},{"x":71,"y":112,"c":"a"},{"x":68,"y":38,"c":"a","tight":true}]},{"shape":"hex","x":55,"y":51,"w":142,"h":83,"z":4,"color":"#22d3ee","screws":[{"x":137,"y":121,"c":"g"},{"x":177,"y":100,"c":"r","tight":true},{"x":150,"y":86,"c":"r"}]},{"shape":"octa","x":146,"y":105,"w":118,"h":106,"z":3,"color":"#fb7185","screws":[{"x":229,"y":144,"c":"r"},{"x":234,"y":194,"c":"b"},{"x":199,"y":176,"c":"b"}]},{"shape":"rect","x":207,"y":151,"w":137,"h":81,"z":2,"color":"#f472b6","screws":[{"x":314,"y":206,"c":"b"},{"x":319,"y":169,"c":"a"},{"x":263,"y":168,"c":"g"},{"x":254,"y":219,"c":"g"},{"x":268,"y":195,"c":"a"}]},{"shape":"hex","x":241,"y":218,"w":144,"h":69,"z":1,"color":"#fbbf24","screws":[{"x":342,"y":274,"c":"a"},{"x":264,"y":261,"c":"g"},{"x":306,"y":266,"c":"r"},{"x":363,"y":246,"c":"r","tight":true},{"x":287,"y":244,"c":"r"}]}],"time":100},{"id":51,"panels":[{"shape":"hex","x":176,"y":82,"w":101,"h":81,"z":6,"color":"#4ade80","screws":[{"x":202,"y":130,"c":"a"},{"x":224,"y":148,"c":"a"},{"x":260,"y":123,"c":"r"}]},{"shape":"octa","x":147,"y":115,"w":120,"h":101,"z":5,"color":"#818cf8","screws":[{"x":203,"y":186,"c":"a"},{"x":250,"y":175,"c":"r","tight":true},{"x":161,"y":143,"c":"r"}]},{"shape":"rect","x":165,"y":100,"w":162,"h":97,"z":4,"color":"#4ade80","screws":[{"x":277,"y":164,"c":"v"},{"x":292,"y":114,"c":"v"},{"x":313,"y":162,"c":"r"}]},{"shape":"hex","x":76,"y":120,"w":167,"h":80,"z":3,"color":"#22d3ee","screws":[{"x":130,"y":142,"c":"r"},{"x":145,"y":165,"c":"v","tight":true},{"x":99,"y":159,"c":"r"},{"x":184,"y":158,"c":"r"},{"x":175,"y":184,"c":"a"}]},{"shape":"octa","x":134,"y":103,"w":142,"h":102,"z":2,"color":"#fb7185","screws":[{"x":226,"y":117,"c":"r"},{"x":175,"y":116,"c":"a","tight":true}]},{"shape":"hex","x":82,"y":94,"w":169,"h":101,"z":1,"color":"#fbbf24","screws":[{"x":136,"y":108,"c":"a"},{"x":120,"y":176,"c":"r","tight":true}]}],"time":90},{"id":52,"panels":[{"shape":"octa","x":32,"y":23,"w":170,"h":78,"z":6,"color":"#22d3ee","screws":[{"x":110,"y":70,"c":"b"},{"x":52,"y":42,"c":"b"},{"x":151,"y":51,"c":"b","tight":true},{"x":147,"y":79,"c":"a"}]},{"shape":"diamond","x":197,"y":55,"w":147,"h":115,"z":5,"color":"#a78bfa","screws":[{"x":324,"y":116,"c":"a"},{"x":266,"y":134,"c":"a"},{"x":247,"y":112,"c":"a"},{"x":290,"y":91,"c":"a"},{"x":215,"y":115,"c":"a"},{"x":253,"y":81,"c":"a"}]},{"shape":"rect","x":77,"y":147,"w":93,"h":92,"z":4,"color":"#f472b6","screws":[{"x":142,"y":180,"c":"a"},{"x":118,"y":226,"c":"a"},{"x":115,"y":195,"c":"b"}]},{"shape":"hex","x":223,"y":185,"w":159,"h":67,"z":3,"color":"#fbbf24","screws":[{"x":326,"y":207,"c":"b"},{"x":280,"y":227,"c":"r"},{"x":340,"y":239,"c":"r"},{"x":252,"y":227,"c":"b"}]},{"shape":"ellipse","x":15,"y":135,"w":106,"h":115,"z":2,"color":"#22d3ee","screws":[{"x":89,"y":218,"c":"r","tight":true},{"x":55,"y":154,"c":"r"},{"x":80,"y":166,"c":"r"}]},{"shape":"ellipse","x":205,"y":88,"w":132,"h":110,"z":1,"color":"#fb7185","screws":[{"x":234,"y":139,"c":"r"},{"x":283,"y":155,"c":"r"},{"x":315,"y":167,"c":"r"},{"x":222,"y":164,"c":"r"}]}],"time":90},{"id":53,"panels":[{"shape":"octa","x":12,"y":224,"w":136,"h":66,"z":6,"color":"#818cf8","screws":[{"x":135,"y":267,"c":"g"},{"x":109,"y":247,"c":"a"},{"x":64,"y":269,"c":"a"}]},{"shape":"octa","x":57,"y":171,"w":105,"h":86,"z":5,"color":"#fbbf24","screws":[{"x":82,"y":235,"c":"g"},{"x":135,"y":191,"c":"g"},{"x":76,"y":193,"c":"a"},{"x":145,"y":241,"c":"v"},{"x":104,"y":218,"c":"b"}]},{"shape":"hex","x":107,"y":123,"w":121,"h":105,"z":4,"color":"#a78bfa","screws":[{"x":183,"y":143,"c":"v"},{"x":194,"y":207,"c":"b"},{"x":144,"y":154,"c":"b"}]},{"shape":"rect","x":146,"y":76,"w":159,"h":105,"z":3,"color":"#34d399","screws":[{"x":288,"y":150,"c":"v","tight":true},{"x":162,"y":103,"c":"r","tight":true},{"x":220,"y":149,"c":"r","tight":true},{"x":211,"y":117,"c":"r"}]},{"shape":"hex","x":190,"y":52,"w":145,"h":100,"z":2,"color":"#fbbf24","screws":[{"x":243,"y":108,"c":"r"},{"x":230,"y":76,"c":"r"},{"x":270,"y":123,"c":"r"},{"x":293,"y":85,"c":"b"}]},{"shape":"hex","x":292,"y":17,"w":98,"h":104,"z":1,"color":"#a78bfa","screws":[{"x":357,"y":51,"c":"b"},{"x":369,"y":89,"c":"g"},{"x":334,"y":103,"c":"g"},{"x":329,"y":65,"c":"g"},{"x":324,"y":38,"c":"b"}]}],"time":90},{"id":54,"panels":[{"shape":"rect","x":203,"y":100,"w":139,"h":109,"z":6,"color":"#818cf8","screws":[{"x":232,"y":165,"c":"b"},{"x":300,"y":194,"c":"b"},{"x":236,"y":133,"c":"b"},{"x":305,"y":146,"c":"g"}]},{"shape":"diamond","x":155,"y":167,"w":149,"h":79,"z":5,"color":"#22d3ee","screws":[{"x":259,"y":211,"c":"g"},{"x":196,"y":206,"c":"g"},{"x":221,"y":229,"c":"b"}]},{"shape":"octa","x":108,"y":176,"w":106,"h":73,"z":4,"color":"#a78bfa","screws":[{"x":127,"y":232,"c":"b"},{"x":163,"y":208,"c":"b","tight":true},{"x":182,"y":230,"c":"b"},{"x":135,"y":203,"c":"b"}]},{"shape":"rect","x":83,"y":101,"w":90,"h":89,"z":3,"color":"#fb7185","screws":[{"x":139,"y":146,"c":"b"},{"x":98,"y":137,"c":"b"},{"x":159,"y":175,"c":"b"},{"x":104,"y":164,"c":"b"}]},{"shape":"diamond","x":106,"y":53,"w":117,"h":80,"z":2,"color":"#a78bfa","screws":[{"x":158,"y":104,"c":"v","tight":true},{"x":192,"y":96,"c":"v"},{"x":129,"y":97,"c":"v"}]},{"shape":"octa","x":187,"y":62,"w":92,"h":66,"z":1,"color":"#fb7185","screws":[{"x":223,"y":92,"c":"g"},{"x":260,"y":86,"c":"g"},{"x":259,"y":115,"c":"g"}]}],"time":90},{"id":55,"panels":[{"shape":"diamond","x":181,"y":148,"w":109,"h":83,"z":6,"color":"#a78bfa","screws":[{"x":266,"y":195,"c":"v"},{"x":244,"y":211,"c":"v"},{"x":235,"y":161,"c":"v"},{"x":222,"y":194,"c":"g"}]},{"shape":"rect","x":208,"y":125,"w":164,"h":68,"z":5,"color":"#34d399","screws":[{"x":330,"y":176,"c":"g"},{"x":277,"y":152,"c":"g"},{"x":294,"y":177,"c":"g"},{"x":339,"y":138,"c":"r"},{"x":313,"y":151,"c":"r"}]},{"shape":"ellipse","x":78,"y":89,"w":155,"h":62,"z":4,"color":"#fbbf24","screws":[{"x":118,"y":135,"c":"r"},{"x":144,"y":125,"c":"g"},{"x":191,"y":115,"c":"g"},{"x":96,"y":118,"c":"g","tight":true},{"x":174,"y":136,"c":"g"},{"x":165,"y":102,"c":"g"}]},{"shape":"ellipse","x":179,"y":19,"w":113,"h":102,"z":3,"color":"#4ade80","screws":[{"x":220,"y":86,"c":"g","tight":true},{"x":257,"y":69,"c":"g"},{"x":243,"y":104,"c":"g","tight":true},{"x":233,"y":43,"c":"g"},{"x":195,"y":63,"c":"g"}]},{"shape":"octa","x":208,"y":148,"w":128,"h":105,"z":2,"color":"#818cf8","screws":[{"x":237,"y":239,"c":"g"},{"x":270,"y":225,"c":"b"},{"x":311,"y":234,"c":"b"},{"x":319,"y":205,"c":"b"}]},{"shape":"octa","x":151,"y":42,"w":129,"h":104,"z":1,"color":"#4ade80","screws":[{"x":224,"y":126,"c":"r"},{"x":165,"y":72,"c":"r"},{"x":256,"y":130,"c":"r"}]}],"time":90},{"id":56,"panels":[{"shape":"octa","x":170,"y":60,"w":92,"h":114,"z":6,"color":"#818cf8","screws":[{"x":228,"y":127,"c":"v"},{"x":237,"y":81,"c":"v"},{"x":193,"y":93,"c":"v"}]},{"shape":"hex","x":81,"y":117,"w":128,"h":119,"z":5,"color":"#34d399","screws":[{"x":173,"y":139,"c":"v"},{"x":102,"y":168,"c":"v","tight":true},{"x":145,"y":133,"c":"v"},{"x":174,"y":208,"c":"r","tight":true}]},{"shape":"ellipse","x":144,"y":88,"w":136,"h":70,"z":4,"color":"#a78bfa","screws":[{"x":257,"y":118,"c":"b","tight":true},{"x":201,"y":120,"c":"r"}]},{"shape":"octa","x":91,"y":77,"w":144,"h":117,"z":3,"color":"#fb7185","screws":[{"x":202,"y":164,"c":"b"},{"x":136,"y":164,"c":"b"},{"x":151,"y":95,"c":"r"},{"x":114,"y":143,"c":"b"},{"x":118,"y":108,"c":"v"}]},{"shape":"hex","x":111,"y":72,"w":170,"h":110,"z":2,"color":"#22d3ee","screws":[{"x":236,"y":159,"c":"v"},{"x":164,"y":165,"c":"v"}]},{"shape":"ellipse","x":116,"y":118,"w":165,"h":85,"z":1,"color":"#a78bfa","screws":[{"x":226,"y":189,"c":"b"},{"x":267,"y":152,"c":"b"}]}],"time":90},{"id":57,"panels":[{"shape":"diamond","x":157,"y":68,"w":136,"h":118,"z":6,"color":"#a78bfa","screws":[{"x":249,"y":107,"c":"a"},{"x":260,"y":138,"c":"b"},{"x":200,"y":132,"c":"b"},{"x":224,"y":165,"c":"b"},{"x":229,"y":130,"c":"a"}]},{"shape":"ellipse","x":91,"y":78,"w":160,"h":117,"z":5,"color":"#fbbf24","screws":[{"x":176,"y":117,"c":"a"},{"x":183,"y":156,"c":"a"},{"x":151,"y":94,"c":"r"}]},{"shape":"octa","x":86,"y":112,"w":154,"h":63,"z":4,"color":"#4ade80","screws":[{"x":120,"y":130,"c":"r"},{"x":137,"y":160,"c":"r","tight":true},{"x":109,"y":159,"c":"a"}]},{"shape":"ellipse","x":143,"y":123,"w":126,"h":111,"z":3,"color":"#fbbf24","screws":[{"x":215,"y":191,"c":"a"},{"x":241,"y":201,"c":"r"},{"x":166,"y":210,"c":"r","tight":true}]},{"shape":"ellipse","x":176,"y":86,"w":120,"h":92,"z":2,"color":"#a78bfa","screws":[{"x":282,"y":122,"c":"r"},{"x":211,"y":104,"c":"v"}]},{"shape":"octa","x":170,"y":69,"w":97,"h":96,"z":1,"color":"#818cf8","screws":[{"x":185,"y":91,"c":"v"},{"x":238,"y":82,"c":"v"}]}],"time":90},{"id":58,"panels":[{"shape":"ellipse","x":29,"y":59,"w":166,"h":89,"z":6,"color":"#34d399","screws":[{"x":111,"y":75,"c":"g"},{"x":81,"y":109,"c":"v"},{"x":131,"y":108,"c":"v","tight":true},{"x":45,"y":96,"c":"g"}]},{"shape":"octa","x":262,"y":125,"w":100,"h":89,"z":5,"color":"#4ade80","screws":[{"x":316,"y":155,"c":"v"},{"x":275,"y":165,"c":"g","tight":true},{"x":331,"y":182,"c":"a"},{"x":292,"y":141,"c":"a"}]},{"shape":"hex","x":66,"y":119,"w":123,"h":116,"z":4,"color":"#818cf8","screws":[{"x":145,"y":141,"c":"a"},{"x":114,"y":141,"c":"v","tight":true},{"x":117,"y":197,"c":"v"},{"x":151,"y":209,"c":"v","tight":true},{"x":130,"y":170,"c":"g","tight":true}]},{"shape":"octa","x":273,"y":143,"w":98,"h":73,"z":3,"color":"#34d399","screws":[{"x":358,"y":162,"c":"a"},{"x":296,"y":186,"c":"a"},{"x":358,"y":191,"c":"g"}]},{"shape":"hex","x":106,"y":167,"w":94,"h":108,"z":2,"color":"#818cf8","screws":[{"x":125,"y":238,"c":"a"},{"x":165,"y":249,"c":"g"},{"x":182,"y":226,"c":"g"}]},{"shape":"diamond","x":224,"y":35,"w":166,"h":99,"z":1,"color":"#4ade80","screws":[{"x":290,"y":100,"c":"g","tight":true},{"x":328,"y":59,"c":"g"},{"x":274,"y":71,"c":"g"},{"x":365,"y":81,"c":"g","tight":true},{"x":248,"y":85,"c":"g"}]}],"time":90},{"id":59,"panels":[{"shape":"octa","x":16,"y":214,"w":154,"h":65,"z":6,"color":"#4ade80","screws":[{"x":125,"y":237,"c":"r","tight":true},{"x":66,"y":229,"c":"g"},{"x":151,"y":227,"c":"g"},{"x":73,"y":258,"c":"r"},{"x":36,"y":227,"c":"r"}]},{"shape":"hex","x":49,"y":146,"w":154,"h":108,"z":5,"color":"#f472b6","screws":[{"x":92,"y":161,"c":"g"},{"x":152,"y":199,"c":"v"},{"x":84,"y":201,"c":"b"},{"x":147,"y":166,"c":"v"},{"x":124,"y":183,"c":"b"}]},{"shape":"hex","x":103,"y":118,"w":135,"h":106,"z":4,"color":"#fbbf24","screws":[{"x":207,"y":182,"c":"v","tight":true},{"x":198,"y":149,"c":"b"},{"x":185,"y":201,"c":"a"},{"x":170,"y":144,"c":"a"},{"x":136,"y":141,"c":"a"},{"x":175,"y":174,"c":"a"}]},{"shape":"hex","x":193,"y":69,"w":91,"h":116,"z":3,"color":"#34d399","screws":[{"x":223,"y":121,"c":"a","tight":true},{"x":247,"y":92,"c":"a","tight":true},{"x":241,"y":162,"c":"b"}]},{"shape":"ellipse","x":183,"y":55,"w":167,"h":107,"z":2,"color":"#22d3ee","screws":[{"x":266,"y":71,"c":"b"},{"x":286,"y":125,"c":"v"},{"x":251,"y":128,"c":"b"}]},{"shape":"ellipse","x":219,"y":15,"w":168,"h":114,"z":1,"color":"#fb7185","screws":[{"x":359,"y":101,"c":"v"},{"x":313,"y":68,"c":"v"},{"x":339,"y":57,"c":"r","tight":true},{"x":247,"y":43,"c":"r"},{"x":309,"y":99,"c":"r"}]}],"time":90},{"id":60,"panels":[{"shape":"rect","x":200,"y":112,"w":126,"h":68,"z":6,"color":"#4ade80","screws":[{"x":235,"y":131,"c":"r"},{"x":298,"y":134,"c":"r","tight":true},{"x":218,"y":164,"c":"r"},{"x":265,"y":161,"c":"r"},{"x":294,"y":162,"c":"r"}]},{"shape":"rect","x":148,"y":172,"w":165,"h":87,"z":5,"color":"#34d399","screws":[{"x":240,"y":217,"c":"r"},{"x":226,"y":246,"c":"r"},{"x":268,"y":209,"c":"a","tight":true},{"x":162,"y":242,"c":"r"},{"x":163,"y":195,"c":"a"}]},{"shape":"ellipse","x":89,"y":164,"w":141,"h":74,"z":4,"color":"#fbbf24","screws":[{"x":131,"y":202,"c":"r"},{"x":193,"y":212,"c":"a"},{"x":193,"y":182,"c":"v"}]},{"shape":"rect","x":57,"y":119,"w":147,"h":60,"z":3,"color":"#818cf8","screws":[{"x":139,"y":133,"c":"v","tight":true},{"x":171,"y":142,"c":"v"},{"x":94,"y":160,"c":"r"},{"x":71,"y":143,"c":"r"}]},{"shape":"ellipse","x":84,"y":47,"w":160,"h":108,"z":2,"color":"#22d3ee","screws":[{"x":158,"y":104,"c":"r"},{"x":119,"y":86,"c":"b"},{"x":197,"y":85,"c":"b"}]},{"shape":"rect","x":176,"y":45,"w":127,"h":87,"z":1,"color":"#34d399","screws":[{"x":287,"y":74,"c":"v"},{"x":241,"y":91,"c":"v","tight":true},{"x":281,"y":102,"c":"v"},{"x":205,"y":113,"c":"b"}]}],"time":100},{"id":61,"panels":[{"shape":"rect","x":29,"y":151,"w":159,"h":93,"z":6,"color":"#34d399","screws":[{"x":170,"y":171,"c":"r"},{"x":111,"y":193,"c":"b"},{"x":75,"y":202,"c":"b"},{"x":43,"y":177,"c":"r"},{"x":143,"y":197,"c":"b"},{"x":121,"y":228,"c":"r"}]},{"shape":"rect","x":211,"y":41,"w":144,"h":94,"z":5,"color":"#fbbf24","screws":[{"x":333,"y":90,"c":"v"},{"x":282,"y":60,"c":"a","tight":true},{"x":306,"y":110,"c":"v","tight":true},{"x":308,"y":69,"c":"a"}]},{"shape":"octa","x":152,"y":94,"w":144,"h":65,"z":4,"color":"#34d399","screws":[{"x":217,"y":127,"c":"v","tight":true},{"x":186,"y":142,"c":"a","tight":true},{"x":264,"y":109,"c":"a"},{"x":244,"y":140,"c":"v"},{"x":178,"y":115,"c":"a"}]},{"shape":"hex","x":36,"y":127,"w":148,"h":61,"z":3,"color":"#fb7185","screws":[{"x":85,"y":155,"c":"v"},{"x":129,"y":167,"c":"a"},{"x":113,"y":140,"c":"v"},{"x":143,"y":143,"c":"g"}]},{"shape":"rect","x":217,"y":71,"w":164,"h":97,"z":2,"color":"#f472b6","screws":[{"x":242,"y":90,"c":"g"},{"x":281,"y":135,"c":"g"},{"x":326,"y":148,"c":"g"},{"x":368,"y":149,"c":"g"},{"x":357,"y":117,"c":"g"}]},{"shape":"hex","x":91,"y":43,"w":100,"h":61,"z":1,"color":"#34d399","screws":[{"x":128,"y":56,"c":"a"},{"x":128,"y":91,"c":"a"},{"x":159,"y":64,"c":"a","tight":true}]}],"time":95},{"id":62,"panels":[{"shape":"rect","x":10,"y":10,"w":142,"h":115,"z":6,"color":"#34d399","screws":[{"x":90,"y":75,"c":"r"},{"x":28,"y":55,"c":"r"},{"x":137,"y":66,"c":"g"}]},{"shape":"rect","x":63,"y":48,"w":160,"h":80,"z":5,"color":"#22d3ee","screws":[{"x":80,"y":110,"c":"g"},{"x":168,"y":68,"c":"r"},{"x":113,"y":90,"c":"g"}]},{"shape":"ellipse","x":124,"y":83,"w":110,"h":98,"z":4,"color":"#f472b6","screws":[{"x":161,"y":138,"c":"g"},{"x":191,"y":127,"c":"b","tight":true},{"x":163,"y":101,"c":"g"},{"x":208,"y":160,"c":"b"},{"x":172,"y":165,"c":"g"}]},{"shape":"ellipse","x":137,"y":99,"w":156,"h":107,"z":3,"color":"#a78bfa","screws":[{"x":225,"y":138,"c":"b"},{"x":262,"y":149,"c":"a","tight":true},{"x":238,"y":164,"c":"g"},{"x":218,"y":188,"c":"a"},{"x":269,"y":180,"c":"g","tight":true}]},{"shape":"octa","x":232,"y":152,"w":104,"h":109,"z":2,"color":"#818cf8","screws":[{"x":285,"y":230,"c":"a","tight":true},{"x":264,"y":212,"c":"g"},{"x":315,"y":206,"c":"g"},{"x":256,"y":241,"c":"g","tight":true},{"x":317,"y":171,"c":"g"}]},{"shape":"hex","x":264,"y":167,"w":126,"h":118,"z":1,"color":"#f472b6","screws":[{"x":341,"y":191,"c":"v"},{"x":370,"y":231,"c":"v"},{"x":300,"y":262,"c":"v"}]}],"time":95},{"id":63,"panels":[{"shape":"rect","x":39,"y":46,"w":148,"h":105,"z":6,"color":"#818cf8","screws":[{"x":62,"y":101,"c":"v"},{"x":106,"y":117,"c":"v"},{"x":109,"y":79,"c":"v"},{"x":161,"y":120,"c":"g"}]},{"shape":"octa","x":291,"y":87,"w":99,"h":111,"z":5,"color":"#fb7185","screws":[{"x":326,"y":137,"c":"g"},{"x":363,"y":106,"c":"g"},{"x":370,"y":156,"c":"a"},{"x":308,"y":106,"c":"a"},{"x":317,"y":176,"c":"a"}]},{"shape":"diamond","x":30,"y":29,"w":139,"h":107,"z":4,"color":"#22d3ee","screws":[{"x":132,"y":99,"c":"a"},{"x":76,"y":59,"c":"a"},{"x":141,"y":72,"c":"a"},{"x":113,"y":51,"c":"v"}]},{"shape":"ellipse","x":201,"y":155,"w":104,"h":112,"z":3,"color":"#34d399","screws":[{"x":232,"y":231,"c":"a"},{"x":236,"y":187,"c":"v"},{"x":283,"y":233,"c":"v"},{"x":255,"y":212,"c":"a","tight":true}]},{"shape":"rect","x":52,"y":206,"w":167,"h":74,"z":2,"color":"#a78bfa","screws":[{"x":179,"y":247,"c":"a"},{"x":120,"y":223,"c":"b"},{"x":107,"y":266,"c":"b"}]},{"shape":"octa","x":258,"y":122,"w":93,"h":97,"z":1,"color":"#fb7185","screws":[{"x":287,"y":200,"c":"b"},{"x":276,"y":150,"c":"r"},{"x":271,"y":178,"c":"r"},{"x":314,"y":204,"c":"r"}]}],"time":95},{"id":64,"panels":[{"shape":"octa","x":113,"y":111,"w":92,"h":109,"z":6,"color":"#fb7185","screws":[{"x":147,"y":151,"c":"a"},{"x":162,"y":206,"c":"a"},{"x":180,"y":178,"c":"a"},{"x":190,"y":150,"c":"g"},{"x":137,"y":190,"c":"g"}]},{"shape":"octa","x":194,"y":78,"w":167,"h":120,"z":5,"color":"#fbbf24","screws":[{"x":329,"y":132,"c":"g"},{"x":244,"y":168,"c":"g"},{"x":215,"y":137,"c":"a"},{"x":271,"y":112,"c":"a"}]},{"shape":"hex","x":55,"y":173,"w":162,"h":60,"z":4,"color":"#a78bfa","screws":[{"x":82,"y":204,"c":"g"},{"x":199,"y":202,"c":"a"},{"x":125,"y":219,"c":"g"},{"x":108,"y":196,"c":"a","tight":true}]},{"shape":"hex","x":266,"y":37,"w":124,"h":109,"z":3,"color":"#fb7185","screws":[{"x":326,"y":81,"c":"a"},{"x":354,"y":53,"c":"a"},{"x":374,"y":89,"c":"v","tight":true},{"x":362,"y":116,"c":"v"},{"x":287,"y":74,"c":"v"}]},{"shape":"ellipse","x":75,"y":72,"w":113,"h":62,"z":2,"color":"#818cf8","screws":[{"x":115,"y":108,"c":"r"},{"x":144,"y":121,"c":"r"},{"x":157,"y":87,"c":"b"},{"x":88,"y":103,"c":"b"},{"x":173,"y":109,"c":"r","tight":true}]},{"shape":"rect","x":231,"y":25,"w":153,"h":90,"z":1,"color":"#f472b6","screws":[{"x":250,"y":75,"c":"b"},{"x":261,"y":41,"c":"r"},{"x":302,"y":40,"c":"r"},{"x":329,"y":42,"c":"r"}]}],"time":95},{"id":65,"panels":[{"shape":"ellipse","x":10,"y":206,"w":127,"h":84,"z":6,"color":"#a78bfa","screws":[{"x":91,"y":276,"c":"a"},{"x":33,"y":259,"c":"g"},{"x":106,"y":240,"c":"a"},{"x":77,"y":242,"c":"g"},{"x":61,"y":275,"c":"g","tight":true},{"x":42,"y":233,"c":"a"}]},{"shape":"hex","x":62,"y":155,"w":166,"h":97,"z":5,"color":"#818cf8","screws":[{"x":111,"y":181,"c":"v"},{"x":164,"y":216,"c":"g"},{"x":191,"y":208,"c":"v"},{"x":151,"y":187,"c":"g"},{"x":85,"y":204,"c":"v"},{"x":128,"y":220,"c":"g"}]},{"shape":"octa","x":117,"y":144,"w":124,"h":60,"z":4,"color":"#fb7185","screws":[{"x":157,"y":158,"c":"r"},{"x":183,"y":179,"c":"b","tight":true},{"x":211,"y":175,"c":"r"}]},{"shape":"octa","x":187,"y":102,"w":100,"h":64,"z":3,"color":"#4ade80","screws":[{"x":203,"y":122,"c":"b"},{"x":272,"y":132,"c":"r"},{"x":227,"y":142,"c":"b"},{"x":245,"y":121,"c":"a","tight":true}]},{"shape":"rect","x":233,"y":44,"w":100,"h":97,"z":2,"color":"#818cf8","screws":[{"x":266,"y":75,"c":"b"},{"x":281,"y":106,"c":"b","tight":true},{"x":320,"y":115,"c":"a"},{"x":319,"y":88,"c":"a"},{"x":293,"y":77,"c":"b"}]},{"shape":"rect","x":207,"y":10,"w":170,"h":102,"z":1,"color":"#a78bfa","screws":[{"x":358,"y":97,"c":"r"},{"x":349,"y":27,"c":"r"},{"x":269,"y":38,"c":"r"}]}],"time":95},{"id":66,"panels":[{"shape":"ellipse","x":209,"y":95,"w":99,"h":100,"z":6,"color":"#818cf8","screws":[{"x":249,"y":148,"c":"r","tight":true},{"x":267,"y":119,"c":"r"},{"x":228,"y":170,"c":"a"},{"x":284,"y":147,"c":"a","tight":true}]},{"shape":"hex","x":152,"y":166,"w":170,"h":76,"z":5,"color":"#34d399","screws":[{"x":260,"y":212,"c":"r","tight":true},{"x":207,"y":213,"c":"a"},{"x":282,"y":190,"c":"r"}]},{"shape":"octa","x":85,"y":144,"w":156,"h":117,"z":4,"color":"#fbbf24","screws":[{"x":131,"y":226,"c":"v"},{"x":175,"y":227,"c":"r"},{"x":113,"y":158,"c":"v","tight":true},{"x":163,"y":185,"c":"r"}]},{"shape":"ellipse","x":74,"y":101,"w":111,"h":114,"z":3,"color":"#818cf8","screws":[{"x":171,"y":141,"c":"v"},{"x":137,"y":119,"c":"r"},{"x":96,"y":179,"c":"g","tight":true},{"x":135,"y":184,"c":"g"},{"x":108,"y":125,"c":"r"}]},{"shape":"hex","x":96,"y":53,"w":132,"h":93,"z":2,"color":"#f472b6","screws":[{"x":131,"y":71,"c":"g","tight":true},{"x":198,"y":87,"c":"r","tight":true},{"x":163,"y":92,"c":"r"},{"x":195,"y":124,"c":"a","tight":true}]},{"shape":"diamond","x":172,"y":32,"w":113,"h":119,"z":1,"color":"#fb7185","screws":[{"x":237,"y":79,"c":"a"},{"x":218,"y":56,"c":"a"},{"x":240,"y":116,"c":"r"},{"x":263,"y":89,"c":"r"}]}],"time":95},{"id":67,"panels":[{"shape":"rect","x":164,"y":49,"w":152,"h":65,"z":6,"color":"#818cf8","screws":[{"x":297,"y":84,"c":"b"},{"x":183,"y":71,"c":"b"},{"x":213,"y":74,"c":"b"},{"x":246,"y":98,"c":"b","tight":true}]},{"shape":"octa","x":44,"y":73,"w":153,"h":72,"z":5,"color":"#fbbf24","screws":[{"x":169,"y":131,"c":"b"},{"x":64,"y":108,"c":"b"},{"x":103,"y":124,"c":"v"},{"x":156,"y":105,"c":"g","tight":true},{"x":137,"y":125,"c":"g","tight":true}]},{"shape":"rect","x":20,"y":20,"w":167,"h":120,"z":4,"color":"#818cf8","screws":[{"x":123,"y":76,"c":"g","tight":true},{"x":58,"y":49,"c":"v"},{"x":36,"y":66,"c":"v"},{"x":135,"y":36,"c":"a","tight":true}]},{"shape":"ellipse","x":178,"y":20,"w":137,"h":60,"z":3,"color":"#a78bfa","screws":[{"x":242,"y":44,"c":"a"},{"x":299,"y":45,"c":"a"},{"x":210,"y":38,"c":"a"}]},{"shape":"octa","x":48,"y":96,"w":164,"h":117,"z":2,"color":"#fbbf24","screws":[{"x":95,"y":183,"c":"a"},{"x":124,"y":193,"c":"a"},{"x":171,"y":190,"c":"b"}]},{"shape":"hex","x":50,"y":49,"w":100,"h":90,"z":1,"color":"#22d3ee","screws":[{"x":93,"y":84,"c":"b","tight":true},{"x":120,"y":103,"c":"b"}]}],"time":95},{"id":68,"panels":[{"shape":"ellipse","x":16,"y":26,"w":113,"h":106,"z":6,"color":"#4ade80","screws":[{"x":40,"y":92,"c":"v","tight":true},{"x":62,"y":113,"c":"v","tight":true},{"x":86,"y":46,"c":"g","tight":true}]},{"shape":"rect","x":79,"y":59,"w":127,"h":95,"z":5,"color":"#818cf8","screws":[{"x":191,"y":123,"c":"g"},{"x":159,"y":112,"c":"g"},{"x":101,"y":102,"c":"v"},{"x":112,"y":139,"c":"b"},{"x":162,"y":77,"c":"b"}]},{"shape":"ellipse","x":127,"y":105,"w":109,"h":64,"z":4,"color":"#4ade80","screws":[{"x":172,"y":155,"c":"b"},{"x":221,"y":133,"c":"b"},{"x":200,"y":155,"c":"b","tight":true}]},{"shape":"rect","x":146,"y":145,"w":137,"h":65,"z":3,"color":"#f472b6","screws":[{"x":162,"y":192,"c":"b"},{"x":226,"y":182,"c":"v"},{"x":194,"y":189,"c":"v"}]},{"shape":"diamond","x":189,"y":142,"w":150,"h":109,"z":2,"color":"#818cf8","screws":[{"x":251,"y":229,"c":"v"},{"x":266,"y":190,"c":"v","tight":true},{"x":250,"y":166,"c":"v"},{"x":282,"y":217,"c":"v"},{"x":313,"y":201,"c":"g"}]},{"shape":"octa","x":286,"y":217,"w":104,"h":73,"z":1,"color":"#fbbf24","screws":[{"x":348,"y":242,"c":"g"},{"x":373,"y":274,"c":"g"},{"x":300,"y":240,"c":"v"},{"x":300,"y":267,"c":"v"},{"x":331,"y":276,"c":"v"}]}],"time":95},{"id":69,"panels":[{"shape":"hex","x":167,"y":84,"w":127,"h":64,"z":6,"color":"#34d399","screws":[{"x":239,"y":118,"c":"b","tight":true},{"x":183,"y":116,"c":"b"},{"x":210,"y":113,"c":"b","tight":true},{"x":280,"y":116,"c":"r"}]},{"shape":"rect","x":93,"y":70,"w":145,"h":92,"z":5,"color":"#fbbf24","screws":[{"x":165,"y":145,"c":"r"},{"x":137,"y":118,"c":"r"},{"x":157,"y":93,"c":"g"},{"x":204,"y":142,"c":"g"}]},{"shape":"rect","x":108,"y":149,"w":126,"h":75,"z":4,"color":"#a78bfa","screws":[{"x":201,"y":186,"c":"g"},{"x":164,"y":206,"c":"b"},{"x":146,"y":167,"c":"b","tight":true},{"x":125,"y":185,"c":"b"}]},{"shape":"diamond","x":175,"y":71,"w":118,"h":109,"z":3,"color":"#22d3ee","screws":[{"x":231,"y":91,"c":"b"},{"x":234,"y":147,"c":"g","tight":true}]},{"shape":"rect","x":111,"y":111,"w":109,"h":116,"z":2,"color":"#818cf8","screws":[{"x":201,"y":214,"c":"b"},{"x":171,"y":178,"c":"g"}]},{"shape":"hex","x":166,"y":105,"w":165,"h":78,"z":1,"color":"#4ade80","screws":[{"x":299,"y":151,"c":"b"},{"x":271,"y":151,"c":"g","tight":true}]}],"time":95},{"id":70,"panels":[{"shape":"octa","x":22,"y":195,"w":114,"h":82,"z":6,"color":"#fbbf24","screws":[{"x":73,"y":213,"c":"g","tight":true},{"x":98,"y":262,"c":"g","tight":true},{"x":118,"y":210,"c":"v"}]},{"shape":"rect","x":62,"y":194,"w":153,"h":60,"z":5,"color":"#34d399","screws":[{"x":154,"y":210,"c":"g"},{"x":196,"y":219,"c":"v","tight":true},{"x":149,"y":237,"c":"v"},{"x":96,"y":228,"c":"v"}]},{"shape":"diamond","x":106,"y":145,"w":148,"h":61,"z":4,"color":"#a78bfa","screws":[{"x":187,"y":161,"c":"v","tight":true},{"x":219,"y":178,"c":"a","tight":true},{"x":157,"y":183,"c":"v"}]},{"shape":"octa","x":152,"y":86,"w":126,"h":82,"z":3,"color":"#34d399","screws":[{"x":174,"y":123,"c":"a"},{"x":237,"y":103,"c":"a"},{"x":204,"y":126,"c":"b"},{"x":243,"y":138,"c":"g"}]},{"shape":"octa","x":214,"y":55,"w":135,"h":67,"z":2,"color":"#22d3ee","screws":[{"x":279,"y":96,"c":"g"},{"x":309,"y":108,"c":"g"},{"x":260,"y":69,"c":"b"}]},{"shape":"rect","x":275,"y":14,"w":115,"h":87,"z":1,"color":"#818cf8","screws":[{"x":299,"y":66,"c":"b","tight":true},{"x":359,"y":64,"c":"v"},{"x":335,"y":44,"c":"v"},{"x":292,"y":39,"c":"v"}]}],"time":105},{"id":71,"panels":[{"shape":"octa","x":10,"y":185,"w":141,"h":105,"z":6,"color":"#818cf8","screws":[{"x":132,"y":228,"c":"v","tight":true},{"x":92,"y":240,"c":"v"},{"x":64,"y":268,"c":"b"},{"x":34,"y":234,"c":"b"},{"x":78,"y":216,"c":"b"},{"x":43,"y":202,"c":"v"}]},{"shape":"octa","x":62,"y":157,"w":107,"h":94,"z":5,"color":"#fbbf24","screws":[{"x":124,"y":201,"c":"a"},{"x":151,"y":186,"c":"a"},{"x":82,"y":178,"c":"b"},{"x":126,"y":171,"c":"b"}]},{"shape":"diamond","x":90,"y":136,"w":170,"h":72,"z":4,"color":"#22d3ee","screws":[{"x":181,"y":154,"c":"b"},{"x":233,"y":172,"c":"a","tight":true},{"x":191,"y":182,"c":"v"},{"x":153,"y":158,"c":"r"}]},{"shape":"hex","x":159,"y":74,"w":132,"h":107,"z":3,"color":"#fbbf24","screws":[{"x":249,"y":94,"c":"v"},{"x":218,"y":147,"c":"r"},{"x":193,"y":102,"c":"r"},{"x":259,"y":132,"c":"v"}]},{"shape":"hex","x":196,"y":45,"w":140,"h":107,"z":2,"color":"#818cf8","screws":[{"x":312,"y":109,"c":"r"},{"x":227,"y":120,"c":"r"},{"x":229,"y":71,"c":"b","tight":true}]},{"shape":"octa","x":288,"y":12,"w":94,"h":108,"z":1,"color":"#f472b6","screws":[{"x":357,"y":78,"c":"r"},{"x":315,"y":46,"c":"b","tight":true},{"x":344,"y":29,"c":"b"},{"x":346,"y":106,"c":"b"},{"x":367,"y":45,"c":"b","tight":true},{"x":303,"y":82,"c":"b"}]}],"time":95},{"id":72,"panels":[{"shape":"ellipse","x":225,"y":100,"w":99,"h":105,"z":6,"color":"#22d3ee","screws":[{"x":246,"y":133,"c":"v"},{"x":282,"y":154,"c":"v"},{"x":293,"y":121,"c":"v"},{"x":266,"y":182,"c":"a"},{"x":311,"y":145,"c":"a"}]},{"shape":"hex","x":194,"y":160,"w":92,"h":95,"z":5,"color":"#34d399","screws":[{"x":228,"y":233,"c":"a"},{"x":215,"y":195,"c":"v","tight":true},{"x":254,"y":221,"c":"v"},{"x":232,"y":173,"c":"v"}]},{"shape":"rect","x":98,"y":162,"w":134,"h":86,"z":4,"color":"#f472b6","screws":[{"x":182,"y":208,"c":"g"},{"x":134,"y":234,"c":"g"},{"x":170,"y":179,"c":"g"},{"x":124,"y":196,"c":"g"},{"x":143,"y":176,"c":"v"}]},{"shape":"rect","x":46,"y":92,"w":170,"h":116,"z":3,"color":"#a78bfa","screws":[{"x":186,"y":118,"c":"v"},{"x":118,"y":159,"c":"g","tight":true},{"x":145,"y":122,"c":"g"},{"x":61,"y":158,"c":"v"},{"x":99,"y":139,"c":"v"},{"x":160,"y":150,"c":"v"}]},{"shape":"hex","x":102,"y":61,"w":142,"h":69,"z":2,"color":"#f472b6","screws":[{"x":178,"y":85,"c":"v"},{"x":131,"y":89,"c":"v"},{"x":219,"y":99,"c":"v"}]},{"shape":"rect","x":153,"y":39,"w":160,"h":101,"z":1,"color":"#34d399","screws":[{"x":234,"y":62,"c":"v"},{"x":264,"y":99,"c":"a"},{"x":182,"y":54,"c":"a"},{"x":283,"y":78,"c":"a"}]}],"time":95},{"id":73,"panels":[{"shape":"ellipse","x":195,"y":28,"w":167,"h":87,"z":6,"color":"#34d399","screws":[{"x":327,"y":64,"c":"b"},{"x":246,"y":45,"c":"b"},{"x":349,"y":80,"c":"b"},{"x":262,"y":101,"c":"b"},{"x":289,"y":71,"c":"b"}]},{"shape":"diamond","x":177,"y":18,"w":90,"h":98,"z":5,"color":"#fbbf24","screws":[{"x":214,"y":78,"c":"b"},{"x":207,"y":47,"c":"b"},{"x":243,"y":77,"c":"v"}]},{"shape":"rect","x":86,"y":74,"w":114,"h":62,"z":4,"color":"#22d3ee","screws":[{"x":168,"y":113,"c":"b"},{"x":116,"y":118,"c":"v"},{"x":139,"y":98,"c":"v"},{"x":102,"y":90,"c":"b"}]},{"shape":"ellipse","x":132,"y":76,"w":166,"h":108,"z":3,"color":"#fbbf24","screws":[{"x":205,"y":138,"c":"r"},{"x":261,"y":145,"c":"a"},{"x":188,"y":166,"c":"a"},{"x":166,"y":141,"c":"r"}]},{"shape":"ellipse","x":281,"y":50,"w":102,"h":99,"z":2,"color":"#fb7185","screws":[{"x":360,"y":111,"c":"a"},{"x":303,"y":106,"c":"r","tight":true},{"x":332,"y":128,"c":"g"},{"x":330,"y":100,"c":"r","tight":true}]},{"shape":"rect","x":31,"y":114,"w":92,"h":99,"z":1,"color":"#818cf8","screws":[{"x":63,"y":158,"c":"r"},{"x":78,"y":127,"c":"r","tight":true},{"x":94,"y":200,"c":"g"},{"x":101,"y":152,"c":"g"}]}],"time":95},{"id":74,"panels":[{"shape":"rect","x":13,"y":25,"w":149,"h":63,"z":6,"color":"#fbbf24","screws":[{"x":111,"y":48,"c":"a"},{"x":36,"y":53,"c":"a"},{"x":146,"y":53,"c":"a"},{"x":127,"y":74,"c":"a"}]},{"shape":"hex","x":80,"y":46,"w":132,"h":92,"z":5,"color":"#22d3ee","screws":[{"x":174,"y":125,"c":"a"},{"x":132,"y":105,"c":"a"},{"x":179,"y":69,"c":"g"},{"x":105,"y":98,"c":"g"},{"x":165,"y":97,"c":"g"}]},{"shape":"rect","x":105,"y":81,"w":143,"h":108,"z":4,"color":"#34d399","screws":[{"x":218,"y":121,"c":"g"},{"x":224,"y":166,"c":"g"},{"x":184,"y":152,"c":"g"},{"x":120,"y":171,"c":"b"}]},{"shape":"rect","x":140,"y":98,"w":134,"h":109,"z":3,"color":"#f472b6","screws":[{"x":176,"y":185,"c":"b"},{"x":249,"y":154,"c":"b"},{"x":206,"y":188,"c":"g"},{"x":261,"y":182,"c":"g"},{"x":154,"y":168,"c":"g"}]},{"shape":"diamond","x":237,"y":164,"w":98,"h":98,"z":2,"color":"#fbbf24","screws":[{"x":275,"y":221,"c":"a"},{"x":302,"y":232,"c":"a"},{"x":300,"y":194,"c":"g"}]},{"shape":"octa","x":244,"y":200,"w":142,"h":90,"z":1,"color":"#34d399","screws":[{"x":361,"y":215,"c":"g"},{"x":282,"y":272,"c":"a","tight":true},{"x":343,"y":260,"c":"g"}]}],"time":95},{"id":75,"panels":[{"shape":"rect","x":127,"y":139,"w":142,"h":83,"z":6,"color":"#22d3ee","screws":[{"x":164,"y":192,"c":"r"},{"x":255,"y":152,"c":"r","tight":true},{"x":192,"y":163,"c":"r","tight":true}]},{"shape":"rect","x":95,"y":72,"w":104,"h":76,"z":5,"color":"#fbbf24","screws":[{"x":163,"y":85,"c":"b"},{"x":142,"y":128,"c":"b"},{"x":108,"y":118,"c":"b"},{"x":110,"y":90,"c":"g"}]},{"shape":"octa","x":192,"y":119,"w":92,"h":72,"z":4,"color":"#818cf8","screws":[{"x":210,"y":142,"c":"g"},{"x":235,"y":173,"c":"g"}]},{"shape":"hex","x":80,"y":127,"w":147,"h":115,"z":3,"color":"#34d399","screws":[{"x":133,"y":211,"c":"b"},{"x":117,"y":176,"c":"b"},{"x":102,"y":199,"c":"b"}]},{"shape":"hex","x":165,"y":61,"w":93,"h":116,"z":2,"color":"#a78bfa","screws":[{"x":234,"y":99,"c":"a","tight":true},{"x":205,"y":89,"c":"a"},{"x":194,"y":118,"c":"a"},{"x":240,"y":128,"c":"r","tight":true}]},{"shape":"rect","x":165,"y":138,"w":107,"h":88,"z":1,"color":"#fbbf24","screws":[{"x":193,"y":209,"c":"r"},{"x":244,"y":201,"c":"r"}]}],"time":95},{"id":76,"panels":[{"shape":"ellipse","x":56,"y":126,"w":145,"h":109,"z":6,"color":"#818cf8","screws":[{"x":97,"y":156,"c":"g"},{"x":152,"y":194,"c":"g"},{"x":182,"y":188,"c":"a"},{"x":120,"y":174,"c":"a"},{"x":128,"y":218,"c":"g"}]},{"shape":"ellipse","x":227,"y":143,"w":163,"h":68,"z":5,"color":"#f472b6","screws":[{"x":328,"y":192,"c":"a"},{"x":376,"y":178,"c":"g"},{"x":268,"y":160,"c":"g"}]},{"shape":"ellipse","x":59,"y":148,"w":153,"h":117,"z":4,"color":"#818cf8","screws":[{"x":156,"y":227,"c":"g"},{"x":77,"y":197,"c":"a"},{"x":150,"y":165,"c":"a"},{"x":118,"y":250,"c":"a"},{"x":195,"y":214,"c":"r"}]},{"shape":"diamond","x":278,"y":93,"w":112,"h":104,"z":3,"color":"#f472b6","screws":[{"x":352,"y":124,"c":"b"},{"x":347,"y":162,"c":"b"},{"x":309,"y":153,"c":"b","tight":true},{"x":311,"y":126,"c":"r"}]},{"shape":"ellipse","x":41,"y":60,"w":118,"h":110,"z":2,"color":"#818cf8","screws":[{"x":64,"y":114,"c":"r"},{"x":114,"y":115,"c":"g","tight":true},{"x":93,"y":86,"c":"v"},{"x":61,"y":144,"c":"v","tight":true}]},{"shape":"rect","x":195,"y":23,"w":101,"h":72,"z":1,"color":"#fbbf24","screws":[{"x":279,"y":65,"c":"g"},{"x":226,"y":43,"c":"v"},{"x":213,"y":70,"c":"g"}]}],"time":95},{"id":77,"panels":[{"shape":"hex","x":185,"y":99,"w":170,"h":119,"z":6,"color":"#4ade80","screws":[{"x":208,"y":145,"c":"r"},{"x":241,"y":165,"c":"r"},{"x":302,"y":127,"c":"r","tight":true}]},{"shape":"octa","x":166,"y":170,"w":137,"h":88,"z":5,"color":"#22d3ee","screws":[{"x":184,"y":191,"c":"b","tight":true},{"x":268,"y":199,"c":"b"},{"x":288,"y":222,"c":"b","tight":true},{"x":194,"y":239,"c":"a"},{"x":242,"y":227,"c":"a"}]},{"shape":"rect","x":107,"y":151,"w":130,"h":102,"z":4,"color":"#a78bfa","screws":[{"x":140,"y":218,"c":"a"},{"x":205,"y":212,"c":"a"},{"x":123,"y":168,"c":"a"}]},{"shape":"octa","x":50,"y":97,"w":159,"h":93,"z":3,"color":"#22d3ee","screws":[{"x":181,"y":122,"c":"a","tight":true},{"x":77,"y":132,"c":"b","tight":true},{"x":166,"y":158,"c":"b"}]},{"shape":"ellipse","x":102,"y":40,"w":139,"h":102,"z":2,"color":"#818cf8","screws":[{"x":144,"y":87,"c":"b"},{"x":154,"y":124,"c":"v"},{"x":217,"y":113,"c":"v"},{"x":115,"y":85,"c":"v"},{"x":168,"y":60,"c":"a"}]},{"shape":"hex","x":152,"y":38,"w":166,"h":106,"z":1,"color":"#f472b6","screws":[{"x":238,"y":69,"c":"a"},{"x":278,"y":69,"c":"a"},{"x":193,"y":87,"c":"v"},{"x":255,"y":106,"c":"v"},{"x":195,"y":55,"c":"v"}]}],"time":95},{"id":78,"panels":[{"shape":"diamond","x":215,"y":102,"w":117,"h":113,"z":6,"color":"#818cf8","screws":[{"x":280,"y":155,"c":"g"},{"x":249,"y":140,"c":"b"},{"x":258,"y":182,"c":"b","tight":true}]},{"shape":"rect","x":163,"y":148,"w":140,"h":113,"z":5,"color":"#22d3ee","screws":[{"x":204,"y":165,"c":"g"},{"x":251,"y":213,"c":"b"},{"x":193,"y":211,"c":"g"},{"x":216,"y":192,"c":"b"},{"x":216,"y":234,"c":"b"}]},{"shape":"ellipse","x":104,"y":151,"w":118,"h":113,"z":4,"color":"#818cf8","screws":[{"x":160,"y":170,"c":"b"},{"x":152,"y":212,"c":"b","tight":true},{"x":174,"y":246,"c":"b"},{"x":122,"y":217,"c":"b","tight":true}]},{"shape":"hex","x":89,"y":89,"w":94,"h":111,"z":3,"color":"#34d399","screws":[{"x":132,"y":135,"c":"g"},{"x":166,"y":140,"c":"g"},{"x":144,"y":102,"c":"b"}]},{"shape":"rect","x":103,"y":62,"w":130,"h":71,"z":2,"color":"#22d3ee","screws":[{"x":190,"y":88,"c":"g"},{"x":218,"y":90,"c":"b"},{"x":120,"y":85,"c":"b"}]},{"shape":"diamond","x":178,"y":46,"w":101,"h":107,"z":1,"color":"#f472b6","screws":[{"x":245,"y":89,"c":"g"},{"x":228,"y":63,"c":"g"},{"x":209,"y":118,"c":"g"}]}],"time":95},{"id":79,"panels":[{"shape":"octa","x":268,"y":66,"w":115,"h":66,"z":6,"color":"#a78bfa","screws":[{"x":286,"y":94,"c":"a"},{"x":359,"y":88,"c":"a"},{"x":330,"y":104,"c":"a","tight":true}]},{"shape":"ellipse","x":84,"y":68,"w":156,"h":85,"z":5,"color":"#4ade80","screws":[{"x":116,"y":102,"c":"a","tight":true},{"x":171,"y":129,"c":"a"},{"x":218,"y":129,"c":"a"},{"x":204,"y":102,"c":"r"}]},{"shape":"rect","x":225,"y":217,"w":126,"h":61,"z":4,"color":"#22d3ee","screws":[{"x":300,"y":250,"c":"r"},{"x":265,"y":254,"c":"b"},{"x":334,"y":254,"c":"b"},{"x":239,"y":246,"c":"b"}]},{"shape":"diamond","x":186,"y":191,"w":120,"h":66,"z":3,"color":"#fb7185","screws":[{"x":268,"y":215,"c":"r"},{"x":222,"y":217,"c":"r","tight":true}]},{"shape":"ellipse","x":104,"y":59,"w":104,"h":105,"z":2,"color":"#fbbf24","screws":[{"x":144,"y":132,"c":"g"},{"x":143,"y":75,"c":"r"},{"x":172,"y":96,"c":"g","tight":true},{"x":144,"y":103,"c":"r","tight":true}]},{"shape":"diamond","x":249,"y":73,"w":126,"h":107,"z":1,"color":"#22d3ee","screws":[{"x":326,"y":139,"c":"g"},{"x":312,"y":166,"c":"r"},{"x":296,"y":129,"c":"r"},{"x":353,"y":128,"c":"r"}]}],"time":95},{"id":80,"panels":[{"shape":"ellipse","x":10,"y":10,"w":105,"h":76,"z":6,"color":"#a78bfa","screws":[{"x":66,"y":25,"c":"v"},{"x":81,"y":68,"c":"a"},{"x":46,"y":58,"c":"v"},{"x":34,"y":29,"c":"v"},{"x":97,"y":33,"c":"a"}]},{"shape":"ellipse","x":75,"y":38,"w":120,"h":97,"z":5,"color":"#fbbf24","screws":[{"x":151,"y":52,"c":"a"},{"x":119,"y":89,"c":"b"},{"x":173,"y":104,"c":"g","tight":true},{"x":115,"y":119,"c":"b"}]},{"shape":"rect","x":119,"y":86,"w":118,"h":99,"z":4,"color":"#818cf8","screws":[{"x":206,"y":159,"c":"b"},{"x":165,"y":148,"c":"g"},{"x":136,"y":170,"c":"g"},{"x":142,"y":119,"c":"v","tight":true},{"x":207,"y":127,"c":"v"}]},{"shape":"hex","x":175,"y":137,"w":93,"h":80,"z":3,"color":"#f472b6","screws":[{"x":233,"y":151,"c":"v"},{"x":241,"y":194,"c":"b"},{"x":210,"y":203,"c":"b"}]},{"shape":"ellipse","x":188,"y":185,"w":162,"h":74,"z":2,"color":"#34d399","screws":[{"x":288,"y":209,"c":"b"},{"x":264,"y":235,"c":"b"},{"x":320,"y":205,"c":"a"}]},{"shape":"diamond","x":244,"y":166,"w":146,"h":118,"z":1,"color":"#818cf8","screws":[{"x":291,"y":236,"c":"b"},{"x":355,"y":222,"c":"b"},{"x":310,"y":267,"c":"a"},{"x":331,"y":248,"c":"a"}]}],"time":105},{"id":81,"panels":[{"shape":"octa","x":168,"y":125,"w":114,"h":64,"z":6,"color":"#4ade80","screws":[{"x":217,"y":145,"c":"b","tight":true},{"x":202,"y":169,"c":"b"},{"x":250,"y":145,"c":"b"}]},{"shape":"octa","x":193,"y":118,"w":91,"h":120,"z":5,"color":"#a78bfa","screws":[{"x":231,"y":213,"c":"b"},{"x":266,"y":174,"c":"b"},{"x":257,"y":221,"c":"b"},{"x":236,"y":177,"c":"r"}]},{"shape":"diamond","x":163,"y":75,"w":100,"h":96,"z":4,"color":"#34d399","screws":[{"x":240,"y":119,"c":"g"},{"x":203,"y":99,"c":"r"},{"x":189,"y":127,"c":"g","tight":true}]},{"shape":"rect","x":174,"y":98,"w":145,"h":60,"z":3,"color":"#22d3ee","screws":[{"x":300,"y":112,"c":"r"},{"x":271,"y":122,"c":"g"},{"x":293,"y":141,"c":"r"}]},{"shape":"rect","x":112,"y":60,"w":167,"h":103,"z":2,"color":"#4ade80","screws":[{"x":127,"y":112,"c":"r"},{"x":151,"y":97,"c":"r"},{"x":254,"y":83,"c":"r"},{"x":147,"y":146,"c":"r"},{"x":173,"y":80,"c":"r","tight":true}]},{"shape":"octa","x":85,"y":115,"w":162,"h":69,"z":1,"color":"#fb7185","screws":[{"x":107,"y":157,"c":"g"},{"x":178,"y":154,"c":"g"},{"x":132,"y":171,"c":"g"}]}],"time":100},{"id":82,"panels":[{"shape":"diamond","x":23,"y":109,"w":158,"h":101,"z":6,"color":"#fb7185","screws":[{"x":107,"y":126,"c":"g"},{"x":91,"y":172,"c":"a"},{"x":138,"y":149,"c":"a"},{"x":56,"y":165,"c":"a"},{"x":125,"y":183,"c":"g"}]},{"shape":"rect","x":248,"y":32,"w":142,"h":116,"z":5,"color":"#34d399","screws":[{"x":343,"y":111,"c":"g"},{"x":348,"y":78,"c":"v"},{"x":265,"y":111,"c":"v"},{"x":308,"y":79,"c":"v"},{"x":279,"y":75,"c":"v","tight":true}]},{"shape":"hex","x":76,"y":167,"w":148,"h":106,"z":4,"color":"#22d3ee","screws":[{"x":94,"y":217,"c":"v"},{"x":190,"y":199,"c":"v"},{"x":186,"y":236,"c":"r","tight":true},{"x":133,"y":229,"c":"g"},{"x":162,"y":195,"c":"r","tight":true},{"x":157,"y":248,"c":"g","tight":true}]},{"shape":"octa","x":196,"y":56,"w":135,"h":112,"z":3,"color":"#f472b6","screws":[{"x":232,"y":137,"c":"r"},{"x":242,"y":90,"c":"g"},{"x":310,"y":130,"c":"b"},{"x":213,"y":83,"c":"b"},{"x":298,"y":155,"c":"b"},{"x":271,"y":150,"c":"v"}]},{"shape":"diamond","x":35,"y":96,"w":164,"h":86,"z":2,"color":"#4ade80","screws":[{"x":136,"y":118,"c":"v"},{"x":167,"y":141,"c":"v"},{"x":70,"y":135,"c":"b"}]},{"shape":"ellipse","x":205,"y":21,"w":91,"h":81,"z":1,"color":"#f472b6","screws":[{"x":240,"y":49,"c":"b"},{"x":265,"y":37,"c":"b","tight":true}]}],"time":100},{"id":83,"panels":[{"shape":"octa","x":15,"y":192,"w":108,"h":98,"z":6,"color":"#a78bfa","screws":[{"x":70,"y":223,"c":"r"},{"x":35,"y":275,"c":"r"},{"x":33,"y":212,"c":"g","tight":true},{"x":66,"y":264,"c":"g"}]},{"shape":"rect","x":63,"y":158,"w":111,"h":102,"z":5,"color":"#22d3ee","screws":[{"x":102,"y":218,"c":"g","tight":true},{"x":145,"y":223,"c":"r","tight":true},{"x":148,"y":176,"c":"v"}]},{"shape":"ellipse","x":102,"y":133,"w":142,"h":81,"z":4,"color":"#fbbf24","screws":[{"x":173,"y":161,"c":"a"},{"x":229,"y":179,"c":"v"},{"x":118,"y":187,"c":"v"},{"x":137,"y":150,"c":"a","tight":true},{"x":190,"y":196,"c":"a","tight":true},{"x":203,"y":163,"c":"r"}]},{"shape":"octa","x":163,"y":86,"w":127,"h":101,"z":3,"color":"#22d3ee","screws":[{"x":228,"y":152,"c":"r"},{"x":273,"y":140,"c":"r"},{"x":252,"y":100,"c":"b"},{"x":187,"y":120,"c":"b","tight":true}]},{"shape":"rect","x":238,"y":51,"w":94,"h":64,"z":2,"color":"#fbbf24","screws":[{"x":281,"y":100,"c":"b"},{"x":306,"y":76,"c":"g"},{"x":270,"y":69,"c":"g"},{"x":318,"y":101,"c":"r"}]},{"shape":"diamond","x":233,"y":10,"w":157,"h":84,"z":1,"color":"#22d3ee","screws":[{"x":321,"y":37,"c":"g"},{"x":343,"y":53,"c":"r","tight":true},{"x":292,"y":43,"c":"r"}]}],"time":100},{"id":84,"panels":[{"shape":"hex","x":60,"y":66,"w":125,"h":62,"z":6,"color":"#fb7185","screws":[{"x":101,"y":107,"c":"g"},{"x":119,"y":80,"c":"g"},{"x":146,"y":97,"c":"g","tight":true},{"x":74,"y":96,"c":"g","tight":true}]},{"shape":"diamond","x":284,"y":58,"w":92,"h":94,"z":5,"color":"#818cf8","screws":[{"x":338,"y":106,"c":"g"},{"x":307,"y":111,"c":"g"},{"x":324,"y":133,"c":"a"},{"x":326,"y":74,"c":"a","tight":true}]},{"shape":"hex","x":17,"y":121,"w":151,"h":109,"z":4,"color":"#f472b6","screws":[{"x":97,"y":191,"c":"a"},{"x":89,"y":146,"c":"b","tight":true},{"x":59,"y":168,"c":"b"}]},{"shape":"rect","x":170,"y":213,"w":155,"h":70,"z":3,"color":"#4ade80","screws":[{"x":236,"y":248,"c":"b"},{"x":269,"y":252,"c":"v"},{"x":212,"y":229,"c":"v"},{"x":304,"y":259,"c":"r"}]},{"shape":"rect","x":152,"y":100,"w":145,"h":87,"z":2,"color":"#f472b6","screws":[{"x":235,"y":121,"c":"r"},{"x":269,"y":152,"c":"r"},{"x":211,"y":169,"c":"v","tight":true},{"x":263,"y":124,"c":"v","tight":true}]},{"shape":"diamond","x":37,"y":135,"w":147,"h":80,"z":1,"color":"#a78bfa","screws":[{"x":137,"y":162,"c":"v"},{"x":132,"y":190,"c":"v","tight":true}]}],"time":100},{"id":85,"panels":[{"shape":"octa","x":220,"y":26,"w":95,"h":100,"z":6,"color":"#f472b6","screws":[{"x":300,"y":68,"c":"b","tight":true},{"x":251,"y":50,"c":"b"},{"x":278,"y":39,"c":"b","tight":true},{"x":283,"y":102,"c":"g"}]},{"shape":"octa","x":71,"y":110,"w":121,"h":117,"z":5,"color":"#34d399","screws":[{"x":136,"y":155,"c":"g"},{"x":122,"y":212,"c":"g"},{"x":112,"y":123,"c":"b"},{"x":101,"y":155,"c":"b"}]},{"shape":"hex","x":64,"y":137,"w":170,"h":76,"z":4,"color":"#22d3ee","screws":[{"x":194,"y":153,"c":"b"},{"x":175,"y":192,"c":"g"},{"x":111,"y":186,"c":"g","tight":true}]},{"shape":"rect","x":26,"y":129,"w":101,"h":70,"z":3,"color":"#f472b6","screws":[{"x":64,"y":167,"c":"g"},{"x":53,"y":142,"c":"v","tight":true},{"x":41,"y":182,"c":"b"}]},{"shape":"octa","x":65,"y":174,"w":111,"h":91,"z":2,"color":"#4ade80","screws":[{"x":95,"y":209,"c":"b"},{"x":146,"y":233,"c":"b","tight":true},{"x":105,"y":251,"c":"v"},{"x":79,"y":239,"c":"v"},{"x":149,"y":203,"c":"a"}]},{"shape":"diamond","x":158,"y":158,"w":143,"h":64,"z":1,"color":"#818cf8","screws":[{"x":250,"y":199,"c":"a"},{"x":219,"y":188,"c":"a"}]}],"time":100},{"id":86,"panels":[{"shape":"diamond","x":10,"y":16,"w":119,"h":104,"z":6,"color":"#4ade80","screws":[{"x":103,"y":75,"c":"r"},{"x":92,"y":50,"c":"g"},{"x":69,"y":73,"c":"r","tight":true},{"x":29,"y":69,"c":"g"},{"x":69,"y":34,"c":"r"}]},{"shape":"ellipse","x":45,"y":56,"w":165,"h":87,"z":5,"color":"#818cf8","screws":[{"x":180,"y":96,"c":"g"},{"x":134,"y":80,"c":"a"},{"x":145,"y":129,"c":"a","tight":true},{"x":118,"y":118,"c":"a"},{"x":79,"y":111,"c":"a"}]},{"shape":"ellipse","x":107,"y":95,"w":129,"h":72,"z":4,"color":"#a78bfa","screws":[{"x":185,"y":139,"c":"a"},{"x":207,"y":123,"c":"a"},{"x":158,"y":153,"c":"b"}]},{"shape":"octa","x":153,"y":134,"w":133,"h":85,"z":3,"color":"#fb7185","screws":[{"x":230,"y":192,"c":"b"},{"x":260,"y":172,"c":"r","tight":true},{"x":228,"y":157,"c":"r"},{"x":180,"y":196,"c":"r"}]},{"shape":"hex","x":216,"y":196,"w":127,"h":60,"z":2,"color":"#4ade80","screws":[{"x":253,"y":236,"c":"b"},{"x":310,"y":234,"c":"b"},{"x":282,"y":217,"c":"b"}]},{"shape":"hex","x":268,"y":218,"w":114,"h":63,"z":1,"color":"#34d399","screws":[{"x":350,"y":266,"c":"b","tight":true},{"x":356,"y":238,"c":"b"},{"x":295,"y":258,"c":"b"},{"x":322,"y":260,"c":"b","tight":true}]}],"time":100},{"id":87,"panels":[{"shape":"diamond","x":161,"y":132,"w":131,"h":91,"z":6,"color":"#4ade80","screws":[{"x":227,"y":167,"c":"r"},{"x":199,"y":168,"c":"r"},{"x":257,"y":165,"c":"a","tight":true}]},{"shape":"rect","x":178,"y":90,"w":154,"h":65,"z":5,"color":"#34d399","screws":[{"x":210,"y":118,"c":"r"},{"x":285,"y":135,"c":"a"},{"x":241,"y":114,"c":"a"},{"x":300,"y":111,"c":"a"},{"x":231,"y":140,"c":"v"},{"x":319,"y":142,"c":"v"}]},{"shape":"ellipse","x":86,"y":137,"w":140,"h":101,"z":4,"color":"#a78bfa","screws":[{"x":107,"y":184,"c":"a"},{"x":164,"y":200,"c":"a","tight":true},{"x":142,"y":221,"c":"v"},{"x":168,"y":168,"c":"g"}]},{"shape":"hex","x":149,"y":76,"w":147,"h":69,"z":3,"color":"#fb7185","screws":[{"x":218,"y":91,"c":"r"},{"x":268,"y":99,"c":"g"},{"x":174,"y":122,"c":"r"},{"x":180,"y":93,"c":"r"}]},{"shape":"ellipse","x":111,"y":131,"w":116,"h":67,"z":2,"color":"#34d399","screws":[{"x":138,"y":148,"c":"g"},{"x":137,"y":177,"c":"r"}]},{"shape":"ellipse","x":130,"y":138,"w":108,"h":90,"z":1,"color":"#f472b6","screws":[{"x":218,"y":204,"c":"r","tight":true},{"x":190,"y":215,"c":"r"}]}],"time":100},{"id":88,"panels":[{"shape":"ellipse","x":48,"y":196,"w":165,"h":90,"z":6,"color":"#818cf8","screws":[{"x":111,"y":242,"c":"b"},{"x":137,"y":259,"c":"b"},{"x":181,"y":248,"c":"b"},{"x":94,"y":220,"c":"r","tight":true},{"x":74,"y":251,"c":"r"},{"x":100,"y":268,"c":"r"}]},{"shape":"octa","x":240,"y":179,"w":138,"h":69,"z":5,"color":"#fbbf24","screws":[{"x":297,"y":194,"c":"r"},{"x":330,"y":196,"c":"r"},{"x":333,"y":232,"c":"b"},{"x":269,"y":223,"c":"b","tight":true},{"x":359,"y":205,"c":"b"}]},{"shape":"ellipse","x":30,"y":167,"w":143,"h":91,"z":4,"color":"#34d399","screws":[{"x":51,"y":232,"c":"r"},{"x":74,"y":185,"c":"b"},{"x":148,"y":223,"c":"a","tight":true},{"x":125,"y":199,"c":"b"},{"x":154,"y":194,"c":"a"}]},{"shape":"rect","x":227,"y":133,"w":146,"h":109,"z":3,"color":"#fbbf24","screws":[{"x":257,"y":187,"c":"a"},{"x":325,"y":160,"c":"b","tight":true},{"x":251,"y":148,"c":"b"},{"x":354,"y":165,"c":"b"},{"x":303,"y":223,"c":"b"}]},{"shape":"rect","x":34,"y":155,"w":118,"h":111,"z":2,"color":"#a78bfa","screws":[{"x":132,"y":172,"c":"r"},{"x":103,"y":175,"c":"r"},{"x":47,"y":185,"c":"r","tight":true}]},{"shape":"hex","x":209,"y":53,"w":147,"h":109,"z":1,"color":"#fb7185","screws":[{"x":271,"y":126,"c":"b"},{"x":322,"y":121,"c":"b","tight":true},{"x":255,"y":94,"c":"a","tight":true},{"x":308,"y":76,"c":"b","tight":true},{"x":295,"y":109,"c":"a"},{"x":296,"y":137,"c":"a"}]}],"time":100},{"id":89,"panels":[{"shape":"rect","x":14,"y":213,"w":169,"h":65,"z":6,"color":"#34d399","screws":[{"x":82,"y":248,"c":"v"},{"x":55,"y":248,"c":"v","tight":true},{"x":108,"y":226,"c":"v"},{"x":146,"y":255,"c":"r"},{"x":111,"y":254,"c":"r"}]},{"shape":"rect","x":71,"y":172,"w":127,"h":80,"z":5,"color":"#818cf8","screws":[{"x":88,"y":188,"c":"r"},{"x":181,"y":233,"c":"r"},{"x":119,"y":196,"c":"r"},{"x":170,"y":187,"c":"r","tight":true},{"x":152,"y":217,"c":"r"}]},{"shape":"ellipse","x":96,"y":145,"w":141,"h":65,"z":4,"color":"#fb7185","screws":[{"x":194,"y":167,"c":"r"},{"x":223,"y":178,"c":"r"},{"x":143,"y":158,"c":"r"}]},{"shape":"rect","x":177,"y":83,"w":91,"h":102,"z":3,"color":"#818cf8","screws":[{"x":199,"y":120,"c":"r","tight":true},{"x":239,"y":137,"c":"r","tight":true},{"x":223,"y":101,"c":"r"},{"x":254,"y":168,"c":"r"}]},{"shape":"ellipse","x":175,"y":39,"w":159,"h":95,"z":2,"color":"#34d399","screws":[{"x":310,"y":109,"c":"r"},{"x":259,"y":88,"c":"b"},{"x":300,"y":76,"c":"b","tight":true},{"x":224,"y":57,"c":"b","tight":true},{"x":190,"y":86,"c":"g"}]},{"shape":"hex","x":224,"y":13,"w":166,"h":67,"z":1,"color":"#fbbf24","screws":[{"x":285,"y":38,"c":"g"},{"x":356,"y":57,"c":"g"},{"x":322,"y":36,"c":"b"},{"x":255,"y":54,"c":"b"},{"x":348,"y":27,"c":"b"}]}],"time":100},{"id":90,"panels":[{"shape":"octa","x":209,"y":111,"w":123,"h":82,"z":6,"color":"#22d3ee","screws":[{"x":277,"y":145,"c":"r"},{"x":230,"y":150,"c":"r"},{"x":262,"y":175,"c":"r"},{"x":315,"y":129,"c":"v"},{"x":292,"y":178,"c":"v"},{"x":316,"y":159,"c":"v","tight":true}]},{"shape":"ellipse","x":178,"y":157,"w":98,"h":98,"z":5,"color":"#a78bfa","screws":[{"x":212,"y":208,"c":"a"},{"x":249,"y":226,"c":"a"},{"x":217,"y":237,"c":"a","tight":true},{"x":212,"y":175,"c":"r","tight":true},{"x":240,"y":195,"c":"r"}]},{"shape":"diamond","x":105,"y":168,"w":131,"h":72,"z":4,"color":"#818cf8","screws":[{"x":178,"y":200,"c":"r"},{"x":148,"y":212,"c":"a","tight":true}]},{"shape":"diamond","x":79,"y":98,"w":101,"h":118,"z":3,"color":"#f472b6","screws":[{"x":119,"y":132,"c":"a"},{"x":141,"y":170,"c":"r"},{"x":119,"y":188,"c":"a"},{"x":154,"y":142,"c":"r"},{"x":107,"y":161,"c":"r","tight":true}]},{"shape":"octa","x":81,"y":55,"w":157,"h":75,"z":2,"color":"#a78bfa","screws":[{"x":128,"y":81,"c":"g","tight":true},{"x":219,"y":108,"c":"g"},{"x":157,"y":113,"c":"g","tight":true},{"x":168,"y":73,"c":"r"},{"x":97,"y":86,"c":"r"},{"x":198,"y":69,"c":"r"}]},{"shape":"octa","x":179,"y":42,"w":108,"h":92,"z":1,"color":"#fb7185","screws":[{"x":248,"y":70,"c":"b","tight":true},{"x":254,"y":106,"c":"b"},{"x":192,"y":112,"c":"b"}]}],"time":110},{"id":91,"panels":[{"shape":"diamond","x":21,"y":17,"w":118,"h":115,"z":6,"color":"#34d399","screws":[{"x":117,"y":72,"c":"v"},{"x":44,"y":67,"c":"v"},{"x":77,"y":88,"c":"v"},{"x":84,"y":51,"c":"r"},{"x":83,"y":115,"c":"r"}]},{"shape":"octa","x":50,"y":56,"w":159,"h":70,"z":5,"color":"#f472b6","screws":[{"x":150,"y":82,"c":"r"},{"x":188,"y":104,"c":"r","tight":true},{"x":113,"y":99,"c":"r"},{"x":158,"y":113,"c":"r"},{"x":185,"y":73,"c":"b"}]},{"shape":"octa","x":100,"y":97,"w":135,"h":88,"z":4,"color":"#4ade80","screws":[{"x":119,"y":130,"c":"b","tight":true},{"x":197,"y":158,"c":"b"},{"x":212,"y":118,"c":"b","tight":true}]},{"shape":"octa","x":154,"y":97,"w":153,"h":120,"z":3,"color":"#f472b6","screws":[{"x":258,"y":145,"c":"b"},{"x":251,"y":176,"c":"b","tight":true},{"x":291,"y":138,"c":"b"},{"x":218,"y":179,"c":"b","tight":true},{"x":263,"y":115,"c":"b"},{"x":168,"y":177,"c":"b"}]},{"shape":"ellipse","x":210,"y":147,"w":117,"h":104,"z":2,"color":"#34d399","screws":[{"x":248,"y":220,"c":"g"},{"x":313,"y":187,"c":"b","tight":true},{"x":279,"y":183,"c":"b","tight":true},{"x":288,"y":224,"c":"g"},{"x":224,"y":206,"c":"g"}]},{"shape":"octa","x":250,"y":176,"w":128,"h":114,"z":1,"color":"#fbbf24","screws":[{"x":325,"y":277,"c":"b"},{"x":344,"y":231,"c":"b"},{"x":268,"y":269,"c":"b","tight":true},{"x":354,"y":196,"c":"v"},{"x":295,"y":255,"c":"v"},{"x":361,"y":268,"c":"v","tight":true}]}],"time":100},{"id":92,"panels":[{"shape":"rect","x":27,"y":10,"w":115,"h":94,"z":6,"color":"#a78bfa","screws":[{"x":45,"y":34,"c":"g"},{"x":97,"y":76,"c":"v"},{"x":82,"y":29,"c":"v"},{"x":65,"y":60,"c":"g"}]},{"shape":"diamond","x":62,"y":43,"w":146,"h":70,"z":5,"color":"#22d3ee","screws":[{"x":165,"y":86,"c":"v"},{"x":128,"y":64,"c":"g"},{"x":138,"y":96,"c":"b"}]},{"shape":"octa","x":114,"y":91,"w":108,"h":85,"z":4,"color":"#818cf8","screws":[{"x":194,"y":105,"c":"b"},{"x":202,"y":153,"c":"a"},{"x":145,"y":130,"c":"a","tight":true},{"x":164,"y":157,"c":"b"}]},{"shape":"diamond","x":189,"y":121,"w":99,"h":115,"z":3,"color":"#34d399","screws":[{"x":248,"y":176,"c":"a"},{"x":235,"y":210,"c":"b"},{"x":239,"y":143,"c":"b"},{"x":216,"y":180,"c":"a"}]},{"shape":"ellipse","x":245,"y":136,"w":104,"h":109,"z":2,"color":"#4ade80","screws":[{"x":289,"y":225,"c":"b"},{"x":335,"y":206,"c":"a","tight":true},{"x":284,"y":150,"c":"a","tight":true},{"x":302,"y":193,"c":"a","tight":true},{"x":336,"y":179,"c":"a"}]},{"shape":"rect","x":252,"y":166,"w":136,"h":111,"z":1,"color":"#818cf8","screws":[{"x":284,"y":256,"c":"a"},{"x":371,"y":242,"c":"r","tight":true},{"x":366,"y":215,"c":"r"},{"x":337,"y":251,"c":"r"}]}],"time":100},{"id":93,"panels":[{"shape":"ellipse","x":153,"y":84,"w":125,"h":106,"z":6,"color":"#fbbf24","screws":[{"x":213,"y":155,"c":"b"},{"x":243,"y":154,"c":"r"},{"x":225,"y":111,"c":"b"},{"x":184,"y":127,"c":"b","tight":true},{"x":190,"y":171,"c":"r"}]},{"shape":"octa","x":145,"y":60,"w":168,"h":101,"z":5,"color":"#22d3ee","screws":[{"x":178,"y":99,"c":"r","tight":true},{"x":280,"y":148,"c":"a"},{"x":277,"y":80,"c":"a"},{"x":296,"y":110,"c":"a"}]},{"shape":"ellipse","x":108,"y":88,"w":159,"h":91,"z":4,"color":"#fb7185","screws":[{"x":153,"y":133,"c":"a"},{"x":136,"y":157,"c":"a"},{"x":125,"y":123,"c":"a"},{"x":254,"y":129,"c":"a","tight":true},{"x":165,"y":159,"c":"a"}]},{"shape":"hex","x":88,"y":128,"w":124,"h":80,"z":3,"color":"#fbbf24","screws":[{"x":109,"y":156,"c":"a"},{"x":159,"y":189,"c":"r"},{"x":112,"y":184,"c":"r"}]},{"shape":"diamond","x":195,"y":66,"w":94,"h":93,"z":2,"color":"#818cf8","screws":[{"x":244,"y":79,"c":"r","tight":true},{"x":269,"y":106,"c":"a"}]},{"shape":"octa","x":105,"y":61,"w":107,"h":103,"z":1,"color":"#4ade80","screws":[{"x":136,"y":76,"c":"a","tight":true},{"x":147,"y":102,"c":"a"}]}],"time":100},{"id":94,"panels":[{"shape":"diamond","x":85,"y":45,"w":136,"h":112,"z":6,"color":"#fb7185","screws":[{"x":197,"y":105,"c":"v"},{"x":124,"y":114,"c":"b"},{"x":136,"y":76,"c":"b"},{"x":152,"y":138,"c":"v"},{"x":161,"y":96,"c":"v"}]},{"shape":"hex","x":220,"y":128,"w":102,"h":95,"z":5,"color":"#22d3ee","screws":[{"x":252,"y":171,"c":"b"},{"x":304,"y":183,"c":"v"},{"x":249,"y":209,"c":"g"},{"x":278,"y":161,"c":"v"},{"x":252,"y":142,"c":"v"},{"x":277,"y":197,"c":"g"}]},{"shape":"hex","x":33,"y":138,"w":152,"h":66,"z":4,"color":"#4ade80","screws":[{"x":134,"y":170,"c":"g"},{"x":88,"y":186,"c":"v"},{"x":91,"y":153,"c":"v"},{"x":57,"y":165,"c":"v"}]},{"shape":"octa","x":246,"y":172,"w":130,"h":112,"z":3,"color":"#a78bfa","screws":[{"x":308,"y":254,"c":"a"},{"x":358,"y":206,"c":"a"},{"x":346,"y":235,"c":"a"},{"x":269,"y":240,"c":"g"},{"x":274,"y":271,"c":"g"},{"x":299,"y":221,"c":"g"}]},{"shape":"diamond","x":22,"y":64,"w":130,"h":76,"z":2,"color":"#34d399","screws":[{"x":106,"y":90,"c":"g"},{"x":83,"y":116,"c":"g","tight":true},{"x":68,"y":89,"c":"g","tight":true},{"x":41,"y":102,"c":"g"}]},{"shape":"hex","x":241,"y":45,"w":149,"h":99,"z":1,"color":"#fb7185","screws":[{"x":263,"y":81,"c":"v"},{"x":314,"y":131,"c":"g","tight":true},{"x":350,"y":107,"c":"v"},{"x":350,"y":72,"c":"g"},{"x":294,"y":60,"c":"v"}]}],"time":100},{"id":95,"panels":[{"shape":"rect","x":10,"y":203,"w":95,"h":79,"z":6,"color":"#fbbf24","screws":[{"x":23,"y":235,"c":"g"},{"x":90,"y":252,"c":"v"},{"x":52,"y":238,"c":"v"},{"x":66,"y":266,"c":"g"},{"x":37,"y":261,"c":"g"},{"x":89,"y":222,"c":"v","tight":true}]},{"shape":"octa","x":61,"y":182,"w":162,"h":70,"z":5,"color":"#22d3ee","screws":[{"x":178,"y":223,"c":"a"},{"x":188,"y":195,"c":"a"},{"x":201,"y":238,"c":"a"},{"x":155,"y":205,"c":"g"}]},{"shape":"octa","x":116,"y":111,"w":103,"h":105,"z":4,"color":"#a78bfa","screws":[{"x":180,"y":147,"c":"g"},{"x":129,"y":154,"c":"g","tight":true},{"x":151,"y":135,"c":"a"},{"x":158,"y":175,"c":"v"}]},{"shape":"rect","x":149,"y":76,"w":147,"h":103,"z":3,"color":"#fb7185","screws":[{"x":213,"y":135,"c":"a","tight":true},{"x":273,"y":110,"c":"v"},{"x":270,"y":140,"c":"a","tight":true},{"x":241,"y":158,"c":"v","tight":true},{"x":176,"y":107,"c":"a"}]},{"shape":"rect","x":226,"y":47,"w":114,"h":67,"z":2,"color":"#f472b6","screws":[{"x":256,"y":70,"c":"a"},{"x":320,"y":60,"c":"a"},{"x":310,"y":98,"c":"a"},{"x":284,"y":67,"c":"a"}]},{"shape":"hex","x":290,"y":20,"w":100,"h":105,"z":1,"color":"#a78bfa","screws":[{"x":353,"y":72,"c":"a"},{"x":355,"y":40,"c":"b"},{"x":366,"y":97,"c":"b","tight":true},{"x":335,"y":111,"c":"b"}]}],"time":100},{"id":96,"panels":[{"shape":"diamond","x":188,"y":94,"w":161,"h":118,"z":6,"color":"#a78bfa","screws":[{"x":303,"y":175,"c":"g"},{"x":271,"y":121,"c":"a"},{"x":279,"y":152,"c":"g"}]},{"shape":"ellipse","x":174,"y":151,"w":130,"h":97,"z":5,"color":"#22d3ee","screws":[{"x":271,"y":194,"c":"a"},{"x":196,"y":201,"c":"g"},{"x":223,"y":229,"c":"a"},{"x":215,"y":168,"c":"r"},{"x":269,"y":223,"c":"r","tight":true},{"x":238,"y":205,"c":"g","tight":true}]},{"shape":"ellipse","x":117,"y":169,"w":102,"h":84,"z":4,"color":"#a78bfa","screws":[{"x":168,"y":206,"c":"r"},{"x":141,"y":208,"c":"g"},{"x":162,"y":236,"c":"g"},{"x":192,"y":229,"c":"g"}]},{"shape":"diamond","x":85,"y":118,"w":110,"h":64,"z":3,"color":"#4ade80","screws":[{"x":138,"y":164,"c":"a"},{"x":119,"y":142,"c":"a"},{"x":169,"y":152,"c":"a"}]},{"shape":"diamond","x":106,"y":69,"w":127,"h":62,"z":2,"color":"#a78bfa","screws":[{"x":160,"y":114,"c":"g"},{"x":182,"y":92,"c":"g"},{"x":140,"y":95,"c":"r"}]},{"shape":"diamond","x":153,"y":33,"w":159,"h":114,"z":1,"color":"#34d399","screws":[{"x":228,"y":88,"c":"r"},{"x":213,"y":61,"c":"r"},{"x":258,"y":93,"c":"g"},{"x":242,"y":119,"c":"g","tight":true},{"x":242,"y":53,"c":"g"}]}],"time":100},{"id":97,"panels":[{"shape":"rect","x":161,"y":120,"w":133,"h":115,"z":6,"color":"#fbbf24","screws":[{"x":192,"y":216,"c":"a"},{"x":272,"y":167,"c":"a","tight":true},{"x":247,"y":149,"c":"b"},{"x":205,"y":177,"c":"b","tight":true},{"x":184,"y":153,"c":"a"}]},{"shape":"hex","x":69,"y":89,"w":153,"h":84,"z":5,"color":"#a78bfa","screws":[{"x":101,"y":121,"c":"b"},{"x":134,"y":149,"c":"g"},{"x":152,"y":105,"c":"a"}]},{"shape":"diamond","x":241,"y":71,"w":110,"h":83,"z":4,"color":"#fb7185","screws":[{"x":285,"y":102,"c":"a"},{"x":321,"y":121,"c":"a"},{"x":297,"y":135,"c":"g"}]},{"shape":"ellipse","x":21,"y":102,"w":125,"h":103,"z":3,"color":"#4ade80","screws":[{"x":94,"y":152,"c":"g"},{"x":66,"y":130,"c":"a"},{"x":67,"y":187,"c":"a","tight":true},{"x":65,"y":157,"c":"a"},{"x":116,"y":173,"c":"r"},{"x":37,"y":164,"c":"r"}]},{"shape":"diamond","x":214,"y":117,"w":110,"h":116,"z":2,"color":"#a78bfa","screws":[{"x":271,"y":205,"c":"r"},{"x":237,"y":175,"c":"a"},{"x":294,"y":190,"c":"a","tight":true},{"x":300,"y":163,"c":"a"}]},{"shape":"hex","x":199,"y":23,"w":99,"h":114,"z":1,"color":"#fb7185","screws":[{"x":253,"y":108,"c":"b"},{"x":268,"y":51,"c":"b"},{"x":235,"y":77,"c":"b"},{"x":232,"y":37,"c":"r"},{"x":225,"y":113,"c":"r"},{"x":265,"y":83,"c":"r"}]}],"time":100},{"id":98,"panels":[{"shape":"octa","x":78,"y":123,"w":156,"h":89,"z":6,"color":"#34d399","screws":[{"x":211,"y":176,"c":"a","tight":true},{"x":152,"y":176,"c":"a"},{"x":123,"y":181,"c":"a"}]},{"shape":"diamond","x":112,"y":139,"w":154,"h":64,"z":5,"color":"#4ade80","screws":[{"x":179,"y":158,"c":"a"},{"x":180,"y":186,"c":"a","tight":true}]},{"shape":"diamond","x":176,"y":124,"w":126,"h":116,"z":4,"color":"#fbbf24","screws":[{"x":278,"y":177,"c":"a"},{"x":238,"y":162,"c":"v"},{"x":239,"y":197,"c":"v"}]},{"shape":"octa","x":141,"y":126,"w":98,"h":62,"z":3,"color":"#34d399","screws":[{"x":210,"y":149,"c":"v"},{"x":154,"y":139,"c":"v"}]},{"shape":"hex","x":135,"y":101,"w":136,"h":63,"z":2,"color":"#a78bfa","screws":[{"x":235,"y":127,"c":"v"},{"x":195,"y":119,"c":"v"}]},{"shape":"rect","x":113,"y":135,"w":93,"h":95,"z":1,"color":"#34d399","screws":[{"x":139,"y":217,"c":"a"},{"x":169,"y":211,"c":"a"},{"x":127,"y":150,"c":"a"}]}],"time":100},{"id":99,"panels":[{"shape":"diamond","x":130,"y":95,"w":139,"h":92,"z":6,"color":"#34d399","screws":[{"x":186,"y":166,"c":"r"},{"x":194,"y":127,"c":"r"},{"x":233,"y":145,"c":"r"},{"x":167,"y":132,"c":"a"}]},{"shape":"rect","x":95,"y":108,"w":123,"h":84,"z":5,"color":"#fb7185","screws":[{"x":121,"y":149,"c":"a"},{"x":129,"y":178,"c":"a"},{"x":110,"y":124,"c":"b"}]},{"shape":"hex","x":200,"y":138,"w":99,"h":104,"z":4,"color":"#818cf8","screws":[{"x":268,"y":178,"c":"b"},{"x":250,"y":216,"c":"b"},{"x":221,"y":178,"c":"g"},{"x":221,"y":207,"c":"g"}]},{"shape":"diamond","x":97,"y":125,"w":141,"h":116,"z":3,"color":"#22d3ee","screws":[{"x":178,"y":220,"c":"g"},{"x":152,"y":157,"c":"b"},{"x":149,"y":209,"c":"g"}]},{"shape":"ellipse","x":127,"y":69,"w":154,"h":105,"z":2,"color":"#f472b6","screws":[{"x":183,"y":92,"c":"g"},{"x":224,"y":98,"c":"b"},{"x":260,"y":110,"c":"b"},{"x":142,"y":115,"c":"g"},{"x":263,"y":138,"c":"g"}]},{"shape":"ellipse","x":102,"y":69,"w":108,"h":119,"z":1,"color":"#fb7185","screws":[{"x":153,"y":85,"c":"g"},{"x":126,"y":92,"c":"g"}]}],"time":100},{"id":100,"panels":[{"shape":"rect","x":88,"y":72,"w":140,"h":110,"z":6,"color":"#818cf8","screws":[{"x":129,"y":95,"c":"g"},{"x":162,"y":159,"c":"g","tight":true},{"x":204,"y":111,"c":"g","tight":true},{"x":213,"y":159,"c":"b","tight":true}]},{"shape":"octa","x":136,"y":52,"w":165,"h":119,"z":5,"color":"#34d399","screws":[{"x":268,"y":73,"c":"b"},{"x":276,"y":108,"c":"b","tight":true},{"x":239,"y":142,"c":"r"},{"x":249,"y":96,"c":"r"},{"x":188,"y":78,"c":"r","tight":true},{"x":237,"y":67,"c":"r"}]},{"shape":"hex","x":152,"y":73,"w":136,"h":112,"z":4,"color":"#818cf8","screws":[{"x":179,"y":138,"c":"r","tight":true},{"x":242,"y":172,"c":"r","tight":true},{"x":267,"y":142,"c":"v"}]},{"shape":"rect","x":116,"y":122,"w":92,"h":80,"z":3,"color":"#a78bfa","screws":[{"x":136,"y":178,"c":"v","tight":true},{"x":130,"y":150,"c":"g"},{"x":183,"y":186,"c":"g"}]},{"shape":"rect","x":101,"y":105,"w":118,"h":80,"z":2,"color":"#818cf8","screws":[{"x":148,"y":125,"c":"v"},{"x":118,"y":121,"c":"g","tight":true}]},{"shape":"hex","x":147,"y":132,"w":170,"h":87,"z":1,"color":"#fb7185","screws":[{"x":273,"y":181,"c":"v"},{"x":240,"y":206,"c":"v"},{"x":208,"y":206,"c":"v"}]}],"time":120}];

/* ---------- solvable random level generator ----------
   Panels are placed in REMOVAL order with descending z, so a panel's
   screws can only ever be covered by panels removed EARLIER. Colors
   are assigned in triples along that canonical solution (with safe
   swaps inside disjoint triple-pairs), so the tray never holds more
   than 2 colors while following the solution => always solvable.
   Every candidate is still verified by a full simulated solve. */
function placeScrew(rnd, p, all) {
    for (let k = 0; k < 80; k++) {
        const sx = ri(rnd, p.x + 13, p.x + p.w - 13), sy = ri(rnd, p.y + 13, p.y + p.h - 13);
        if (!inside(p, sx, sy) || !inside(p, sx - 11, sy) || !inside(p, sx + 11, sy) || !inside(p, sx, sy - 11) || !inside(p, sx, sy + 11)) continue;
        if (all.some((q) => (sx - q.x) * (sx - q.x) + (sy - q.y) * (sy - q.y) < 27 * 27)) continue;
        const s = { x: sx, y: sy, c: "r", out: false, tight: false, loose: false };
        p.screws.push(s); all.push(s);
        return true;
    }
    return false;
}
function buildCandidate(rnd, level, versus) {
    const n = Math.min(6, 3 + level + (versus ? 1 : 0));
    const colorsN = level === 0 ? 3 : level === 1 ? 4 : 5;
    const palette = shuffle(rnd, ["r", "a", "b", "g", "v"]).slice(0, colorsN);
    const pattern = pick(rnd, ["scatter", "cascade", "center", "columns"]);
    const shapes = level === 0 ? ["rect", "rect", "ellipse", "octa"] : ["rect", "ellipse", "hex", "diamond", "octa"];
    const panels = [], all = [];
    for (let k = 0; k < n; k++) {
        const big = n <= 4;
        const w = ri(rnd, big ? 110 : 90, big ? 200 : 170);
        const h = ri(rnd, big ? 70 : 60, big ? 140 : 120);
        let x, y;
        if (pattern === "cascade") {
            const f = k / (n - 1);
            x = 14 + f * (W - 28 - w) + ri(rnd, -18, 18); y = 14 + f * (H - 28 - h) + ri(rnd, -14, 14);
        } else if (pattern === "center") {
            x = (W - w) / 2 + ri(rnd, -55, 55); y = (H - h) / 2 + ri(rnd, -40, 40);
        } else if (pattern === "columns") {
            x = 14 + (k % 2) * (W / 2 - 20) + ri(rnd, 0, Math.max(0, W / 2 - w + 10)); y = ri(rnd, 14, H - 14 - h);
        } else { x = ri(rnd, 14, W - 14 - w); y = ri(rnd, 14, H - 14 - h); }
        x = Math.round(Math.max(10, Math.min(W - 10 - w, x)));
        y = Math.round(Math.max(10, Math.min(H - 10 - h, y)));
        let color = pick(rnd, PANEL_HEX);
        if (panels.length && color === panels[panels.length - 1].color) color = PANEL_HEX[(PANEL_HEX.indexOf(color) + 1) % PANEL_HEX.length];
        const p = { shape: pick(rnd, shapes), x, y, w, h, z: n - k, color, alive: true, screws: [] };
        const target = ri(rnd, 2, level < 2 ? 4 : 5);
        for (let t = 0; t < target; t++) placeScrew(rnd, p, all);
        if (p.screws.length < 2) return null;
        panels.push(p);
    }
    let total = all.length, guard = 0;
    while (total % 3 && guard < 60) {
        const p = pick(rnd, panels);
        if (p.screws.length < 6 && placeScrew(rnd, p, all)) total++;
        guard++;
    }
    if (total % 3) return null;
    if (level >= 1) for (const s of all) s.tight = rnd() < (level === 1 ? 0.14 : 0.2);
    const seq = [];
    panels.forEach((p, pi) => p.screws.forEach((_, si) => seq.push([pi, si])));
    const triples = total / 3, cols = [];
    for (let t = 0; t < triples; t++) { const c = pick(rnd, palette); cols.push(c, c, c); }
    for (let pair = 0; pair < triples - 1; pair += 2) {
        for (let k = 0; k < 2; k++) {
            if (rnd() < (k === 0 ? 0.6 : 0.3)) {
                const i = ri(rnd, pair * 3, pair * 3 + 2), j = ri(rnd, pair * 3 + 3, pair * 3 + 5);
                const t = cols[i]; cols[i] = cols[j]; cols[j] = t;
            }
        }
    }
    seq.forEach(([pi, si], i) => { panels[pi].screws[si].c = cols[i]; });
    const probe = { panels };
    let buried = 0;
    panels.forEach((p, pi) => p.screws.forEach((_, si) => { if (!isAccessible(probe, pi, si)) buried++; }));
    const time = Math.round((60 + 30 * level) * (versus ? 1.5 : 1));
    return { panels, solution: seq, time, buried };
}
function validateSolution(lv) {
    let st = { panels: clone(lv.panels), slots: [] };
    for (const [pi, si] of lv.solution) {
        for (let k = 0; k < 2; k++) {
            const res = applyPick(st, pi, si);
            if (!res.ok) return false;
            st = res.state;
            if (st.panels[pi].screws[si].out) break;
        }
        if (isStuck(st)) return false;
    }
    return isLevelClear(st) && st.slots.length === 0;
}
function fallbackLevel(level, versus) {
    const defs = [["#818cf8", 30, 25, 200, 110, 3, "r"], ["#34d399", 170, 35, 200, 115, 2, "a"], ["#fbbf24", 80, 160, 250, 115, 1, "b"]];
    const panels = [], seq = [];
    defs.forEach(([color, x, y, w, h, z, c], pi) => {
        const p = { shape: "rect", x, y, w, h, z, color, alive: true, screws: [] };
        for (let k = 0; k < 3; k++) {
            p.screws.push({ x: x + 30 + k * 60, y: y + 30 + k * 25, c, out: false, tight: false, loose: false });
            seq.push([pi, k]);
        }
        panels.push(p);
    });
    return { panels, solution: seq, time: Math.round((60 + 30 * level) * (versus ? 1.5 : 1)), buried: 0 };
}
function genEndlessLevel(seed, levelNum, versus) {
    /* Level 101+ endless: solvable random, difficulty scales gently and caps. */
    const tier = Math.max(0, levelNum - CAMPAIGN_LEVELS - 1);
    const diff = Math.min(2 + tier / 30, 5); // 2..5
    for (let attempt = 0; attempt < 24; attempt++) {
        const rnd = mulberry32((seed + attempt * 7919 + levelNum * 1013) >>> 0);
        const lv = buildCandidateEndless(rnd, diff, versus, levelNum);
        if (lv && validateSolution(lv) && (lv.buried > 0 || attempt >= 12)) return lv;
    }
    return fallbackLevel(Math.min(2, Math.floor(diff)), versus);
}

function buildCandidateEndless(rnd, diff, versus, levelNum) {
    const n = Math.min(6, 5 + (diff >= 3 ? 1 : 0));
    const colorsN = diff < 3.5 ? 4 : 5;
    const pattern = pick(rnd, ["scatter", "cascade", "center", "columns", "diagonal", "ring"]);
    const shapes = ["rect", "ellipse", "hex", "diamond", "octa"];
    const panels = [], all = [];
    for (let k = 0; k < n; k++) {
        const w = ri(rnd, 90, 175);
        const h = ri(rnd, 60, 125);
        let x, y;
        if (pattern === "cascade") { const f = k / (n - 1); x = 14 + f * (W - 28 - w) + ri(rnd, -18, 18); y = 14 + f * (H - 28 - h) + ri(rnd, -14, 14); }
        else if (pattern === "center") { x = (W - w) / 2 + ri(rnd, -55, 55); y = (H - h) / 2 + ri(rnd, -40, 40); }
        else if (pattern === "columns") { x = 14 + (k % 2) * (W / 2 - 20) + ri(rnd, 0, Math.max(0, W / 2 - w + 10)); y = ri(rnd, 14, H - 14 - h); }
        else if (pattern === "diagonal") { const f = k / (n - 1); x = 14 + f * (W - 28 - w) + ri(rnd, -10, 10); y = H - 14 - h - f * (H - 28 - h) + ri(rnd, -10, 10); }
        else if (pattern === "ring") { const ang = (k / n) * Math.PI * 2; const rad = Math.min(W, H) * 0.22; x = (W - w) / 2 + Math.cos(ang) * rad + ri(rnd, -8, 8); y = (H - h) / 2 + Math.sin(ang) * rad + ri(rnd, -8, 8); }
        else { x = ri(rnd, 14, W - 14 - w); y = ri(rnd, 14, H - 14 - h); }
        x = Math.round(Math.max(10, Math.min(W - 10 - w, x)));
        y = Math.round(Math.max(10, Math.min(H - 10 - h, y)));
        let color = pick(rnd, PANEL_HEX);
        if (panels.length && color === panels[panels.length - 1].color) color = PANEL_HEX[(PANEL_HEX.indexOf(color) + 1) % PANEL_HEX.length];
        const p = { shape: pick(rnd, shapes), x, y, w, h, z: n - k, color, alive: true, screws: [] };
        const target = ri(rnd, 3, diff >= 4 ? 6 : 5);
        for (let t = 0; t < target; t++) placeScrew(rnd, p, all);
        if (p.screws.length < 2) return null;
        panels.push(p);
    }
    let total = all.length, guard = 0;
    while (total % 3 && guard < 60) { const p = pick(rnd, panels); if (p.screws.length < 6 && placeScrew(rnd, p, all)) total++; guard++; }
    if (total % 3) return null;
    const tightRate = Math.min(0.18 + diff * 0.03, 0.32);
    for (const s of all) s.tight = rnd() < tightRate;
    const seq = [];
    panels.forEach((p, pi) => p.screws.forEach((_, si) => seq.push([pi, si])));
    const palette = shuffle(rnd, ["r", "a", "b", "g", "v"]).slice(0, colorsN);
    const triples = total / 3, cols = [];
    for (let t = 0; t < triples; t++) { const c = pick(rnd, palette); cols.push(c, c, c); }
    for (let pair = 0; pair < triples - 1; pair += 2) {
        for (let k = 0; k < 2; k++) {
            if (rnd() < (k === 0 ? 0.6 : 0.3)) {
                const i = ri(rnd, pair * 3, pair * 3 + 2), j = ri(rnd, pair * 3 + 3, pair * 3 + 5);
                const t = cols[i]; cols[i] = cols[j]; cols[j] = t;
            }
        }
    }
    seq.forEach(([pi, si], i) => { panels[pi].screws[si].c = cols[i]; });
    const probe = { panels };
    let buried = 0;
    panels.forEach((p, pi) => p.screws.forEach((_, si) => { if (!isAccessible(probe, pi, si)) buried++; }));
    const base = 95 + Math.min(25, Math.floor((levelNum - 101) * 0.5));
    const time = Math.round(base * (versus ? 1.5 : 1));
    return { panels, solution: seq, time, buried };
}

function getLevelConfig(levelNum, versus, seed) {
    const n = Math.max(1, levelNum | 0);
    if (n <= CAMPAIGN_LEVELS) {
        const preset = LEVELS[n - 1];
        const panels = clone(preset.panels).map((p) => ({
            ...p,
            alive: true,
            screws: p.screws.map((sc) => ({ ...sc, out: false, loose: false, tight: !!sc.tight })),
        }));
        return {
            panels,
            time: Math.round((preset.time || 90) * (versus ? 1.5 : 1)),
            predefined: true,
        };
    }
    const lv = genEndlessLevel(((seed >>> 0) + n * 7919) >>> 0, n, versus);
    return { panels: lv.panels, time: lv.time, solution: lv.solution, predefined: false };
}

/* ---------- match state + reducer ---------- */
function loadLevel(s, levelNum) {
    const n = Math.max(1, levelNum | 0);
    const lv = getLevelConfig(n, s.versus, s.seed);
    s.level = n - 1; // 0-indexed internally
    s.panels = lv.panels;
    s.slots = [];
    s.solution = lv.solution || [];
    s.timeLeft = lv.time;
    s.timeTotal = lv.time;
    s.hintsLeft = 3;
    s.hint = null;
    s.predefined = !!lv.predefined;
    s.clearedLevelNum = 0;
}
function initialGame(opts) {
    const online = !!opts.online;
    return {
        v: 2, rev: 0, seed: opts.seed >>> 0, online,
        phase: "ready", versus: online, level: 0,
        seatOfHost: online ? (opts.seat || 0) & 1 : 0,
        turn: 0, scores: [0, 0],
        names: online ? ["Player 1", "Player 2"] : ["You", "Bot"],
        panels: [], slots: [], solution: [],
        timeLeft: 60, timeTotal: 60, frozen: false, cheated: false, autoPlay: false,
        hintsLeft: 3, hint: null, reject: null,
        predefined: true, clearedLevelNum: 0,
        winner: null, endReason: "", msg: "Pick a mode to begin.", msgSeq: 0,
    };
}
function bestMove(s) {
    const acc = accessibleScrews(s);
    const legal = acc.filter((a) => s.slots.some((sl) => sl.c === a.screw.c) || s.slots.length < TRAY);
    if (!legal.length) return null;
    let best = null, bs = -1e9;
    for (const a of legal) {
        const slot = s.slots.find((sl) => sl.c === a.screw.c);
        let sc = Math.random() * 6;
        if (slot) sc += slot.n === 2 ? 100 : 40;
        else {
            sc += 8 + acc.filter((x) => x.screw.c === a.screw.c).length * 3 - s.slots.length * 6;
        }
        const p = s.panels[a.pi];
        const left = p.screws.filter((x) => !x.out).length;
        if (left === 1 && !(a.screw.tight && !a.screw.loose)) sc += 26;
        if (a.screw.tight && !a.screw.loose) sc -= 7;
        for (const q of s.panels) {
            if (!q.alive || q.z >= p.z) continue;
            for (const qs of q.screws) if (!qs.out && inside(p, qs.x, qs.y)) sc += 4;
        }
        if (sc > bs) { bs = sc; best = a; }
    }
    return best ? { pi: best.pi, si: best.si } : null;
}
const cleanName = (x) => String(x || "").split("<").join("").split(">").join("").trim().slice(0, 16);

function reduce(prev, action, actor) {
    if (!prev || !action) return prev;
    let s = clone(prev);
    const bump = () => { s.rev = (prev.rev || 0) + 1; return s; };
    const say = (t) => { s.msg = t; s.msgSeq = (s.msgSeq || 0) + 1; };
    const privileged = actor === -1 || actor === s.seatOfHost;
    const nameOf = (seat) => s.names[seat] || "Player " + (seat + 1);
    const endMatch = (reasonKey) => {
        s.phase = "over"; s.endReason = reasonKey;
        if (s.versus) s.winner = s.scores[0] > s.scores[1] ? 0 : s.scores[1] > s.scores[0] ? 1 : -1;
        else s.winner = reasonKey === "clear" ? 0 : null;
    };
    const afterBoardChange = (seat) => {
        if (isLevelClear(s)) {
            if (seat >= 0) s.scores[seat] += 20;
            const clearedNum = s.level + 1; // 1-indexed
            s.phase = "between";
            if (clearedNum >= CAMPAIGN_LEVELS) {
                say("Level " + clearedNum + " clear! Endless mode from level " + (CAMPAIGN_LEVELS + 1) + "+.");
            } else {
                say("Level " + clearedNum + " clear - next stack incoming...");
            }
            s.clearedLevelNum = clearedNum;
            return true;
        }
        if (isStuck(s)) { endMatch("stuck"); return true; }
        return false;
    };

    switch (action.type) {
        case "start": {
            if (!privileged || (s.phase !== "ready" && s.phase !== "over")) return prev;
            s.versus = s.online ? true : !!action.versus;
            s.seed = (action.seed !== undefined ? action.seed : prev.seed) >>> 0;
            s.turn = s.versus ? (action.first || 0) & 1 : 0;
            s.scores = [0, 0]; s.cheated = false; s.autoPlay = false; s.frozen = false;
            s.winner = null; s.endReason = ""; s.reject = null; s.clearedLevelNum = 0;
            if (s.online && action.name) s.names[s.seatOfHost] = cleanName(action.name) || "Player " + (s.seatOfHost + 1);
            const startLevel = Math.max(1, (action.levelNum | 0) || 1);
            loadLevel(s, startLevel);
            s.phase = "playing";
            const ln = s.level + 1;
            say(s.versus ? nameOf(s.turn) + " won the coin toss and starts level " + ln + "." : "Level " + ln + " - unscrew every panel.");
            return bump();
        }
        case "pick": {
            if (s.phase !== "playing" || actor < 0) return prev;
            if (s.online && typeof action.name === "string" && actor !== s.seatOfHost) {
                const nm = cleanName(action.name); if (nm) s.names[actor] = nm;
            }
            if (s.versus && actor !== s.turn) { say("Wait - it is " + nameOf(s.turn) + "'s turn."); return bump(); }
            const pi = action.pi | 0, si = action.si | 0;
            const res = applyPick(s, pi, si);
            if (!res.ok) {
                s.reject = { pi, si, reason: res.reason, seq: ((prev.reject && prev.reject.seq) || 0) + 1 };
                if (res.reason === "buried") say("That screw is hidden under a panel above it.");
                else if (res.reason === "full") say("Tray is full - only " + s.slots.map((sl) => SCREW_NAME[sl.c] || sl.c).join(", ") + " screws fit now.");
                return bump();
            }
            s = res.state;
            const seat = s.versus ? actor : 0;
            s.scores[seat] += res.loosened ? 2 : 10;
            if (res.cleared) s.scores[seat] += 15;
            if (res.removedPanel) s.scores[seat] += 25;
            if (afterBoardChange(seat)) return bump();
            if (s.versus) s.turn = 1 - s.turn;
            const parts = [];
            if (res.loosened) parts.push("Tight screw loosened - one more turn.");
            if (res.cleared) parts.push("Three of a kind - slot cleared!");
            if (res.removedPanel) parts.push("Panel popped loose!");
            if (!parts.length) parts.push(s.versus ? nameOf(s.turn) + "'s turn." : "Keep unscrewing.");
            say(parts.join(" "));
            return bump();
        }
        case "tick": {
            if (!privileged || s.phase !== "playing" || s.frozen) return prev;
            s.timeLeft--;
            if (s.timeLeft <= 0) { s.timeLeft = 0; endMatch("time"); }
            return bump();
        }
        case "next": {
            if (!privileged || s.phase !== "between") return prev;
            const nextNum = s.level + 2; // s.level is 0-indexed, next is +1 => 1-indexed +2
            loadLevel(s, nextNum);
            s.turn = s.versus ? (action.first || 0) & 1 : 0;
            s.phase = "playing";
            const ln = s.level + 1;
            const endlessTag = ln > CAMPAIGN_LEVELS ? " (Endless)" : "";
            say(s.versus ? "Level " + ln + endlessTag + " - " + nameOf(s.turn) + " starts this stack." : "Level " + ln + endlessTag + " - unscrew every panel.");
            return bump();
        }
        case "pause": {
            if (!privileged || s.online || s.phase !== "playing") return prev;
            s.phase = "paused"; return bump();
        }
        case "resume": {
            if (!privileged || s.online || s.phase !== "paused") return prev;
            s.phase = "playing"; return bump();
        }
        case "restart": {
            if (!privileged) return prev;
            const next = initialGame({ seed: action.seed !== undefined ? action.seed : prev.seed, online: s.online, seat: action.seat !== undefined ? action.seat : prev.seatOfHost });
            next.rev = (prev.rev || 0) + 1;
            return next;
        }
        case "hint": {
            if (s.online || s.phase !== "playing") return prev;
            if (s.versus && actor !== s.turn) return prev;
            if (s.hintsLeft <= 0) { say("No hints left this level."); return bump(); }
            const mv = bestMove(s);
            if (!mv) { say("No legal move to hint."); return bump(); }
            s.hintsLeft--;
            s.hint = { pi: mv.pi, si: mv.si, seq: ((prev.hint && prev.hint.seq) || 0) + 1 };
            say("Hint: the glowing screw is a good turn.");
            return bump();
        }
    }

    /* ---- cheats (offline only) ---- */
    if (s.online || !privileged) return prev;
    if (action.type.indexOf("cheat") !== 0) return prev;
    if (s.phase !== "playing" && s.phase !== "paused") return prev;
    s.cheated = true;
    switch (action.type) {
        case "cheatTime": s.timeLeft = Math.min(999, s.timeLeft + 30); say("Cheat: +30 seconds."); break;
        case "cheatFreeze": s.frozen = !s.frozen; say(s.frozen ? "Cheat: timer frozen." : "Cheat: timer resumed."); break;
        case "cheatTray": s.slots = []; say("Cheat: tray emptied."); break;
        case "cheatPop": {
            let top = null;
            for (const p of s.panels) if (p.alive && (!top || p.z > top.z)) top = p;
            if (!top) return prev;
            top.screws.forEach((sc) => { sc.out = true; sc.loose = true; });
            top.alive = false;
            say("Cheat: top panel popped.");
            afterBoardChange(-1);
            break;
        }
        case "cheatSolve": {
            let target = null;
            for (const [pi, si] of s.solution) if (!s.panels[pi].screws[si].out) { target = s.panels[pi].screws[si]; break; }
            if (!target) return prev;
            target.loose = true; target.out = true;
            const slot = s.slots.find((sl) => sl.c === target.c);
            if (slot) { slot.n++; if (slot.n >= CLEAR_N) s.slots = s.slots.filter((sl) => sl !== slot); }
            else if (s.slots.length < TRAY) s.slots.push({ c: target.c, n: 1 });
            const p = s.panels.find((pp) => pp.screws.indexOf(target) >= 0);
            if (p && p.screws.every((x) => x.out)) p.alive = false;
            say("Cheat: one screw auto-solved.");
            afterBoardChange(-1);
            break;
        }
        case "cheatSkip": {
            s.panels.forEach((p) => { p.alive = false; p.screws.forEach((sc) => { sc.out = true; sc.loose = true; }); });
            say("Cheat: level skipped.");
            afterBoardChange(-1);
            break;
        }
        case "cheatAuto": s.autoPlay = !s.autoPlay; say(s.autoPlay ? "Cheat: auto-play ON." : "Cheat: auto-play OFF."); break;
        case "cheatXray": say("Cheat: x-ray toggled."); break;
        default: return prev;
    }
    return bump();
}

/* =============================================================
   MOUNT - UI, physics FX, input, networking.
   ============================================================= */
export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"screw-out"), GAME_CSS);
    const { mode = "ai", room = null, playerName = "Player", onExit = () => { } } = context;
    const online = mode === "room" && Boolean(room);
    const authority = !online || room.isHost;
    let roomData = (room && room.room) || null;
    let state = null;
    let destroyed = false;
    let tickTimer = null;
    let showHelp = false, showCheat = false, lastVersus = false;
    let progress = loadProgress();

    /* ---------- first-run internal help ---------- */
    const HELP_KEY = "screwOutHelpSeen";
    let seenHelp = true;
    try { seenHelp = localStorage.getItem(HELP_KEY) === "1"; } catch (_) { seenHelp = true; }
    showHelp = !seenHelp;
    if (!seenHelp) {
        try { localStorage.setItem(HELP_KEY, "1"); } catch (_) { /* storage blocked */ }
    }

    const mySeat = () => (online ? (room.isHost ? (state ? state.seatOfHost : 0) : 1 - (state ? state.seatOfHost : 0)) : 0);
    const isTouch = (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) || "ontouchstart" in window;
    const reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const icon = (name) => iconSVG(name, { size: 14 });

    /* ---------- shell (UI kit bersama) ---------- */
    const ui = createGameShell(root, {
      prefix: "so",
      boardClass: "so-board",
      category: context.category || META.category,
      hud: {
        values: { level: 1, time: 60, best: "—", moves: "—" },
      },
      info: [
        { raw: '<span class="gui-chip"><span class="so-bar" data-bar><i data-fill style="width:100%"></i></span></span>' },
        { raw: '<span class="gui-chip so-chip" data-score0 hidden><i class="so-dot"></i><span data-name0>You</span>&nbsp;<b data-pts0>0</b></span>' },
        { raw: '<span class="gui-chip so-chip" data-score1 hidden><i class="so-dot"></i><span data-name1>Bot</span>&nbsp;<b data-pts1>0</b></span>' },
        { raw: '<span class="gui-chip so-chip" data-hud-chip="status"><i class="so-dot"></i><span data-status>Ready</span></span>' },
        { raw: '<span class="gui-chip so-chip" data-hud-chip="hints">HINT <b data-hud="hints">3</b></span>' },
        { raw: '<span class="gui-chip so-cheat-tag" data-cheattag hidden>cheated</span>' },
        { raw: '<span class="gui-chip so-notice" data-msg aria-live="polite">Pick a mode to begin.</span>' },
      ],
      controls: [
        { label: "Hint", icon: "lightbulb", attrs: ' data-act="hint" data-hint' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          const play = mk("div", { class: "so-play" }, board);
          mk("svg", {
            class: "so-svg", "data-boardsvg": "", viewBox: `0 0 ${W} ${H}`,
            preserveAspectRatio: "xMidYMid meet", role: "img", "aria-label": "Screw Out board",
          }, play);
          mk("div", { class: "so-tray", "data-tray": "" }, play);
          return {};
        },
      },
      overlays: {
        ready: {
          title: "Screw Out",
          body: '<div class="so-stats"><p>Turn screws that are not covered by a higher panel. The tray holds three colors - the third screw of a color clears its slot. Free every panel before time runs out. If the tray fills with colors you cannot feed, you are stuck.</p><p data-seatinfo hidden></p></div>',
          footHTML: '<div class="gui-foot"><span class="gui-note">Press H for the guide</span><div class="so-row" data-readybtns></div></div>',
        },
        over: {
          title: '<span data-over-title>Game over</span>',
          body: '<div class="so-stats"><div class="so-score-line" data-over-score hidden></div><p data-over-reason></p></div>',
          footHTML: '<div class="gui-foot"><span class="gui-note">Press R to play again</span><div class="so-row" data-overbtns></div></div>',
        },
        pause: {
          title: "Paused",
          primary: "Resume", primaryAction: "resume",
        },
        cheat: {
          title: "Cheat workshop",
          closeLabel: "Close", closeAction: "cheat-close",
          paragraphs: ['<p class="so-note">Offline only. Using any cheat tags this run as cheated; cheats are disabled in online duels.</p>'],
          toggles: [
            { key: "cheat", value: "cheatFreeze", label: "Freeze timer", hint: "off", attrs: " data-cfreeze" },
            { key: "cheat", value: "cheatAuto", label: "Auto-play (bot drives you)", hint: "off", attrs: " data-cauto" },
            { key: "cheat", value: "xray", label: "X-ray buried screws", hint: "off", attrs: " data-cxray" },
          ],
          cardActions: [
            { key: "cheat", value: "cheatTime", label: "+30 seconds" },
            { key: "cheat", value: "cheatTray", label: "Empty the tray" },
            { key: "cheat", value: "cheatSolve", label: "Auto-solve one screw" },
            { key: "cheat", value: "cheatPop", label: "Pop the top panel" },
            { key: "cheat", value: "cheatSkip", label: "Skip this level" },
          ],
        },
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Desktop", items: [
              "Click a screw to unscrew it. Only screws <b>not covered</b> by a higher panel can turn - faint dots mark the buried ones.",
              '<span class="gui-kbd">Wheel</span> or <span class="gui-kbd">←</span><span class="gui-kbd">→</span> select, <span class="gui-kbd">Enter</span>/<span class="gui-kbd">Space</span> unscrew, <span class="gui-kbd">1</span>-<span class="gui-kbd">9</span> quick pick.',
            ] },
            { title: "Mobile", items: [
              "Tap screws directly, or use the pad below the board: arrows to select, <b>Unscrew</b> to turn, bulb for a hint.",
              "Use the HUD buttons for Help, Cheats, Pause, Restart, Hint and Exit.",
            ] },
            { title: "Rules", items: [
              "Every screw lands in the tray. The tray holds <b>3 colors</b>; the <b>3rd screw</b> of a color clears its slot.",
              "Remove all screws of a panel and it pops loose. Screws with a <b>dashed ring</b> are tight: one turn loosens, a second extracts.",
              `Tray full and only fresh colors reachable? You are <b>stuck</b>. Clear 100 handcrafted campaign levels, then continue in endless 101+. The timer empties = game over.`,
              "Vs bot / online: a coin toss decides who starts; players alternate turns and share the tray. Points: screw +10, loosen +2, trio +15, panel +25, level +20.",
            ] },
            { title: "Shortcuts", paragraphs: [
              '<span class="gui-kbd">H</span> help · <span class="gui-kbd">C</span> cheats · <span class="gui-kbd">P</span> pause · <span class="gui-kbd">R</span> restart · <span class="gui-kbd">N</span> hint · <span class="gui-kbd">Esc</span> close',
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
      },
      pad: {
        build(padEl, { mk }) {
          const prev = mk("button", { type: "button", "data-act": "pad-prev", "aria-label": "Previous screw", title: "Previous screw" }, padEl);
          prev.innerHTML = icon("arrowLeft");
          const pick = mk("button", { type: "button", class: "so-pad-pick", "data-act": "pad-pick", "data-padpick": "", "aria-label": "Unscrew selected screw" }, padEl);
          pick.innerHTML = icon("wrench") + "<span>Unscrew</span>";
          const next = mk("button", { type: "button", "data-act": "pad-next", "aria-label": "Next screw", title: "Next screw" }, padEl);
          next.innerHTML = icon("arrowRight");
          const hint = mk("button", { type: "button", "data-act": "hint", "data-padhint": "", "aria-label": "Hint", title: "Hint (N)" }, padEl);
          hint.innerHTML = icon("lightbulb");
        },
      },
    });
    if (isTouch) ui.app.classList.add("touch");

    const $ = (sel) => root.querySelector(sel);
    const appEl = ui.app;
    const svgEl = $("[data-boardsvg]");
    const trayEl = $("[data-tray]");
    const noticeEl = $("[data-msg]");
    const barEl = $("[data-bar]");
    const fillEl = $("[data-fill]");
    const statusEl = $("[data-status]");
    const ov = {
        ready: $('[data-ov="ready"]'), over: $('[data-ov="over"]'), pause: $('[data-ov="pause"]'),
        cheat: $('[data-ov="cheat"]'), help: $('[data-ov="help"]'),
    };
    const readyBtns = $("[data-readybtns]");
    const overBtns = $("[data-overbtns]");
    const seatInfo = $("[data-seatinfo]");
    const hud = { level: $('[data-hud="level"]'), time: $('[data-hud="time"]'), hints: $('[data-hud="hints"]') };
    const scoreEls = [
        { chip: $("[data-score0]"), dot: $("[data-score0] .so-dot"), name: $("[data-name0]"), pts: $("[data-pts0]") },
        { chip: $("[data-score1]"), dot: $("[data-score1] .so-dot"), name: $("[data-name1]"), pts: $("[data-pts1]") },
    ];
    const clipId = "so-clip-" + Math.random().toString(36).slice(2, 8);

    const view = { key: "", prev: null, panelEls: new Map(), screwEls: new Map(), sel: null, hintSeq: 0, rejectSeq: 0, xray: false };

    /* ---------- pause-aware timer anchors ---------- */
    let scheduleSeq = 0;
    const scheduled = new Map();
    let deferred = [];
    let timeFrozen = false;
    let pauseStart = 0, pauseOffset = 0;
    const perfNow = () => (pauseStart ? pauseStart : performance.now()) - pauseOffset;
    const hasLater = (key) => scheduled.has(key) || deferred.some((t) => t.key === key);

    function cancelLater(key) {
        const rec = scheduled.get(key);
        if (rec) { clearTimeout(rec.id); scheduled.delete(key); }
        deferred = deferred.filter((t) => t.key !== key);
    }
    function later(fn, ms, key) {
        if (key !== undefined) cancelLater(key);
        const idKey = key === undefined ? ++scheduleSeq : key;
        if (timeFrozen) { deferred.push({ key: idKey, fn, wait: Math.max(0, ms) }); return idKey; }
        const id = setTimeout(() => {
            scheduled.delete(idKey);
            if (!destroyed && !timeFrozen) fn();
        }, ms);
        scheduled.set(idKey, { id, due: Date.now() + ms, fn });
        return idKey;
    }
    function freezeTimers() {
        if (timeFrozen) return;
        timeFrozen = true;
        pauseStart = performance.now();
        const now = Date.now();
        for (const [key, rec] of scheduled) {
            clearTimeout(rec.id);
            deferred.push({ key, fn: rec.fn, wait: Math.max(0, rec.due - now) });
        }
        scheduled.clear();
    }
    function thawTimers() {
        if (!timeFrozen) return;
        if (pauseStart) pauseOffset += performance.now() - pauseStart;
        pauseStart = 0;
        timeFrozen = false;
        const queue = deferred;
        deferred = [];
        for (const t of queue) later(t.fn, t.wait, t.key);
    }
    function syncFreeze() {
        const freeze = showHelp || showCheat || (!!state && state.phase === "paused");
        if (freeze) freezeTimers(); else thawTimers();
    }

    /* ---------- board building ---------- */
    function shapeMarkup(p, cx, cy) {
        const attrs = ' fill="' + p.color + '" fill-opacity=".92" stroke="#ffffff66" stroke-width="1.5"';
        if (p.shape === "ellipse") return '<ellipse cx="' + (p.x + p.w / 2 - cx) + '" cy="' + (p.y + p.h / 2 - cy) + '" rx="' + p.w / 2 + '" ry="' + p.h / 2 + '"' + attrs + "/>";
        const pts = shapePoints(p);
        if (pts) return '<polygon points="' + pts.map((q) => (q[0] - cx).toFixed(1) + "," + (q[1] - cy).toFixed(1)).join(" ") + '"' + attrs + "/>";
        return '<rect x="' + (p.x - cx) + '" y="' + (p.y - cy) + '" width="' + p.w + '" height="' + p.h + '" rx="10"' + attrs + "/>";
    }
    function screwMarkup(sc, pi, si) {
        const hex = SCREW_HEX[sc.c] || "#e5e7eb";
        return (
            '<g class="so-screw" data-screw data-pi="' + pi + '" data-si="' + si + '">' +
            '<circle cx="' + sc.x + '" cy="' + sc.y + '" r="15" fill="transparent"/>' +
            (sc.tight ? '<circle cx="' + sc.x + '" cy="' + sc.y + '" r="12" fill="none" stroke="#0f172a88" stroke-width="1.2" stroke-dasharray="2.5 2.5"/>' : "") +
            '<circle class="so-head" cx="' + sc.x + '" cy="' + sc.y + '" r="9" fill="' + hex + '" stroke="#0f172a55" stroke-width="1.5"/>' +
            '<path class="so-cross" d="M' + (sc.x - 5) + " " + sc.y + "h10M" + sc.x + " " + (sc.y - 5) + 'v10" stroke="#0f172a" stroke-width="2.2" stroke-linecap="round"/>' +
            "</g>"
        );
    }
    function buildBoard() {
        fx.bodies.forEach((b) => b.el.remove()); fx.bodies.length = 0;
        fx.flies.forEach((f) => f.el.remove()); fx.flies.length = 0;
        view.panelEls.clear(); view.screwEls.clear(); view.sel = null;
        let inner = '<defs><clipPath id="' + clipId + '"><rect x="0" y="0" width="' + W + '" height="' + H + '" rx="12"/></clipPath></defs>';
        inner += '<g data-panels></g><g data-ghosts></g><g data-sel></g><g data-fxin clip-path="url(#' + clipId + ')"></g><g data-fxout></g>';
        svgEl.innerHTML = inner;
        const gP = svgEl.querySelector("[data-panels]");
        const order = state.panels.map((_, i) => i).sort((a, b) => state.panels[a].z - state.panels[b].z);
        let html = "";
        for (const pi of order) {
            const p = state.panels[pi];
            html += '<g class="so-panel" data-panel="' + pi + '">' + shapeMarkup(p, 0, 0);
            p.screws.forEach((sc, si) => { html += screwMarkup(sc, pi, si); });
            html += "</g>";
        }
        gP.innerHTML = html;
        svgEl.querySelectorAll("[data-panel]").forEach((el) => view.panelEls.set(parseInt(el.dataset.panel, 10), el));
        svgEl.querySelectorAll(".so-screw").forEach((el) => view.screwEls.set(el.dataset.pi + ":" + el.dataset.si, el));
        svgEl.querySelector("[data-sel]").innerHTML = '<circle class="so-selring" data-selring r="14" fill="none" stroke="#0f172a" stroke-width="1.5" stroke-dasharray="4 4" opacity="0"/>';
    }

    /* ---------- physics FX (view-only) ---------- */
    const fx = { bodies: [], flies: [], raf: 0, last: 0 };
    function fxKick() { if (!fx.raf) { fx.last = perfNow(); fx.raf = requestAnimationFrame(fxStep); } }
    function fxStep(ts) {
        if (destroyed) { fx.raf = 0; return; }
        const now = perfNow();
        const dt = Math.min(0.033, (now - fx.last) / 1000 || 0.016);
        fx.last = now;
        const gIn = svgEl.querySelector("[data-fxin]");
        for (let i = fx.bodies.length - 1; i >= 0; i--) {
            const b = fx.bodies[i];
            b.life += dt; b.vy += 1150 * dt;
            b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.va * dt;
            const hh = b.hh * Math.abs(Math.cos(b.a)) + b.hw * Math.abs(Math.sin(b.a));
            if (b.y + hh > H - 10) { b.y = H - 10 - hh; b.vy *= -0.36; b.vx *= 0.78; b.va *= 0.7; }
            const hw = b.hw * Math.abs(Math.cos(b.a)) + b.hh * Math.abs(Math.sin(b.a));
            if (b.x - hw < 6) { b.x = 6 + hw; b.vx = Math.abs(b.vx) * 0.6; }
            if (b.x + hw > W - 6) { b.x = W - 6 - hw; b.vx = -Math.abs(b.vx) * 0.6; }
            const op = b.life < 1.25 ? 0.92 : Math.max(0, 0.92 * (1 - (b.life - 1.25) / 0.5));
            b.el.setAttribute("transform", "translate(" + b.x.toFixed(1) + " " + b.y.toFixed(1) + ") rotate(" + ((b.a * 180) / Math.PI).toFixed(1) + ")");
            b.el.setAttribute("opacity", op.toFixed(2));
            if (b.life > 1.75) { b.el.remove(); fx.bodies.splice(i, 1); }
        }
        for (let i = fx.flies.length - 1; i >= 0; i--) {
            const f = fx.flies[i];
            f.t += dt / 0.5;
            const t = Math.min(1, f.t), e = t * t * (3 - 2 * t);
            const x = (1 - e) * (1 - e) * f.x0 + 2 * (1 - e) * e * f.x1 + e * e * f.x2;
            const y = (1 - e) * (1 - e) * f.y0 + 2 * (1 - e) * e * f.y1 + e * e * f.y2;
            f.el.setAttribute("cx", x.toFixed(1)); f.el.setAttribute("cy", y.toFixed(1));
            if (t >= 1) {
                f.el.remove(); fx.flies.splice(i, 1);
                const slot = trayEl.querySelector('[data-slot="' + f.slotIdx + '"]');
                if (slot) { slot.classList.remove("pop"); void slot.offsetWidth; slot.classList.add("pop"); }
            }
        }
        if ((fx.bodies.length || fx.flies.length) && gIn) fx.raf = requestAnimationFrame(fxStep);
        else fx.raf = 0;
    }
    function spawnDebris(p) {
        if (reduceMotion) return;
        const gIn = svgEl.querySelector("[data-fxin]");
        if (!gIn) return;
        const cx = p.x + p.w / 2, cy = p.y + p.h / 2;
        const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
        g.innerHTML = shapeMarkup(p, cx, cy);
        g.setAttribute("transform", "translate(" + cx + " " + cy + ")");
        gIn.appendChild(g);
        fx.bodies.push({ el: g, x: cx, y: cy, hw: p.w / 2, hh: p.h / 2, vx: (Math.random() - 0.5) * 260, vy: -(140 + Math.random() * 180), a: 0, va: (Math.random() - 0.5) * 6, life: 0 });
        fxKick();
    }
    function clientToSvg(cx, cy) {
        const m = svgEl.getScreenCTM();
        if (!m) return { x: W / 2, y: H + 26 };
        const pt = svgEl.createSVGPoint(); pt.x = cx; pt.y = cy;
        const q = pt.matrixTransform(m.inverse());
        return { x: q.x, y: q.y };
    }
    function spawnFly(sc, prevSlots, curSlots) {
        const gOut = svgEl.querySelector("[data-fxout]");
        if (!gOut) return;
        let idx = curSlots.findIndex((sl) => sl.c === sc.c);
        if (idx < 0) idx = prevSlots.findIndex((sl) => sl.c === sc.c);
        if (idx < 0) idx = 0;
        let target = { x: W / 2, y: H + 26 };
        const slotEl = trayEl.querySelector('[data-slot="' + idx + '"]');
        if (slotEl) { const r = slotEl.getBoundingClientRect(); target = clientToSvg(r.left + r.width / 2, r.top + r.height / 2); }
        if (reduceMotion) return;
        const el = document.createElementNS("http://www.w3.org/2000/svg", "circle");
        el.setAttribute("r", "7"); el.setAttribute("fill", SCREW_HEX[sc.c] || "#fff"); el.setAttribute("stroke", "#0f172a55"); el.setAttribute("stroke-width", "1.5");
        el.setAttribute("cx", sc.x); el.setAttribute("cy", sc.y);
        gOut.appendChild(el);
        fx.flies.push({ el, t: 0, x0: sc.x, y0: sc.y, x1: (sc.x + target.x) / 2, y1: Math.min(sc.y, target.y) - 60, x2: target.x, y2: target.y, slotIdx: idx });
        fxKick();
    }
    function burstSlot(idx, color) {
        if (reduceMotion || !trayEl.children[idx] || !trayEl.children[idx].animate) return;
        const slot = trayEl.children[idx];
        const cx = slot.offsetLeft + slot.offsetWidth / 2, cy = slot.offsetTop + slot.offsetHeight / 2;
        for (let k = 0; k < 8; k++) {
            const sp = document.createElement("span");
            sp.className = "so-part";
            sp.style.background = SCREW_HEX[color] || "#94a3b8";
            sp.style.left = cx + "px"; sp.style.top = cy + "px";
            trayEl.appendChild(sp);
            const dx = (Math.random() - 0.5) * 90, up = 20 + Math.random() * 26;
            const anim = sp.animate(
                [{ transform: "translate(0,0)", opacity: 1 }, { transform: "translate(" + dx * 0.6 + "px,-" + up + "px)", opacity: 1, offset: 0.45 }, { transform: "translate(" + dx + "px,46px)", opacity: 0 }],
                { duration: 550 + Math.random() * 250, easing: "cubic-bezier(.2,.7,.3,1)" }
            );
            anim.onfinish = () => sp.remove();
        }
    }
    function shake(el) {
        if (!el) return;
        el.classList.remove("so-shake"); void el.getBoundingClientRect(); el.classList.add("so-shake");
        el.addEventListener("animationend", () => el.classList.remove("so-shake"), { once: true });
    }

    /* ---------- rendering ---------- */
    function orderedAccessible() {
        if (!state) return [];
        return accessibleScrews(state).sort((a, b) => {
            const pa = state.panels[a.pi], pb = state.panels[b.pi];
            return pb.z - pa.z || a.screw.y - b.screw.y || a.screw.x - b.screw.x;
        });
    }
    function updateSelection() {
        const ring = svgEl.querySelector("[data-selring]");
        if (!ring) return;
        const acc = orderedAccessible();
        if (view.sel && !acc.some((a) => a.pi === view.sel.pi && a.si === view.sel.si)) view.sel = null;
        if (!view.sel && acc.length) view.sel = { pi: acc[0].pi, si: acc[0].si };
        if (view.sel && state && state.phase === "playing") {
            const sc = state.panels[view.sel.pi].screws[view.sel.si];
            ring.setAttribute("cx", sc.x); ring.setAttribute("cy", sc.y); ring.setAttribute("opacity", "0.55");
        } else ring.setAttribute("opacity", "0");
    }
    function cycleSelection(d) {
        const acc = orderedAccessible();
        if (!acc.length) return;
        let i = acc.findIndex((a) => view.sel && a.pi === view.sel.pi && a.si === view.sel.si);
        i = (i + d + acc.length) % acc.length;
        view.sel = { pi: acc[i].pi, si: acc[i].si };
        updateSelection();
    }
    function rebuildGhosts() {
        const g = svgEl.querySelector("[data-ghosts]");
        if (!g || !state) return;
        let html = "";
        state.panels.forEach((p, pi) => {
            if (!p.alive) return;
            p.screws.forEach((sc, si) => {
                if (sc.out || isAccessible(state, pi, si)) return;
                const hex = SCREW_HEX[sc.c] || "#e5e7eb";
                html += '<g class="so-ghost" data-screw data-pi="' + pi + '" data-si="' + si + '"><circle class="so-gdot" cx="' + sc.x + '" cy="' + sc.y + '" r="4.5" fill="' + hex + '" fill-opacity=".6"/><circle cx="' + sc.x + '" cy="' + sc.y + '" r="8" fill="none" stroke="' + hex + '" stroke-opacity=".35"/></g>';
            });
        });
        g.innerHTML = html;
    }
    function syncBoard(prev) {
        state.panels.forEach((p, pi) => {
            const pe = view.panelEls.get(pi);
            const was = prev && prev.panels[pi];
            if (!p.alive && pe && !pe.classList.contains("gone")) {
                pe.classList.add("gone");
                if (was && was.alive) spawnDebris(p);
            }
            p.screws.forEach((sc, si) => {
                const el = view.screwEls.get(pi + ":" + si);
                if (!el) return;
                const wsc = was && was.screws[si];
                el.classList.toggle("loose", !!sc.loose && !sc.out);
                if (sc.out && !el.classList.contains("out")) {
                    el.classList.add("out");
                    if (wsc && !wsc.out) spawnFly(sc, prev.slots, state.slots);
                }
            });
        });
        rebuildGhosts();
        updateSelection();
        if (state.hint && state.hint.seq !== view.hintSeq) {
            view.hintSeq = state.hint.seq;
            const el = view.screwEls.get(state.hint.pi + ":" + state.hint.si);
            if (el) {
                el.classList.remove("hinted"); void el.getBoundingClientRect(); el.classList.add("hinted");
                el.addEventListener("animationend", () => el.classList.remove("hinted"), { once: true });
            }
        }
        if (state.reject && state.reject.seq !== view.rejectSeq) {
            view.rejectSeq = state.reject.seq;
            const el = view.screwEls.get(state.reject.pi + ":" + state.reject.si);
            shake(el);
            if (state.reject.reason === "full") shake(trayEl);
        }
    }
    function renderTray(prev) {
        let html = "";
        for (let i = 0; i < TRAY; i++) {
            const sl = state.slots[i];
            html += '<div class="so-slot' + (sl && sl.n >= 2 ? " full" : "") + '" data-slot="' + i + '" title="' + (sl ? SCREW_NAME[sl.c] || "" : "empty") + '">';
            if (sl) for (let k = 0; k < sl.n; k++) html += '<i style="background:' + (SCREW_HEX[sl.c] || "#fff") + '"></i>';
            html += "</div>";
        }
        trayEl.innerHTML = html;
        if (prev && prev.slots) {
            prev.slots.forEach((sl, i) => {
                if (!state.slots.some((x) => x.c === sl.c)) burstSlot(i, sl.c);
                else {
                    const now = state.slots.find((x) => x.c === sl.c);
                    if (now && now.n > sl.n) {
                        const idx = state.slots.indexOf(now);
                        const el = trayEl.querySelector('[data-slot="' + idx + '"]');
                        if (el) el.classList.add("pop");
                    }
                }
            });
        }
    }
    function displayName(seat) {
        if (!state) return "Player " + (seat + 1);
        if (seat === mySeat() && !state.online) return state.names[seat];
        if (seat === mySeat() && online) return state.names[seat] || cleanName(playerName) || "You";
        return state.names[seat] || "Player " + (seat + 1);
    }
    function syncHud() {
        const ln = state.level + 1;
        hud.level.textContent = String(ln);
        hud.time.textContent = Math.max(0, Math.ceil(state.timeLeft));
        hud.hints.textContent = state.hintsLeft;
        const total = Math.max(1, state.timeTotal || 60);
        fillEl.style.width = Math.max(0, Math.min(100, (state.timeLeft / total) * 100)) + "%";
        barEl.classList.toggle("warn", state.timeLeft < total * 0.25);
        ui.setChip("best", progress.bestLevel ? String(progress.bestLevel) : "—");
        $("[data-cheattag]").hidden = !state.cheated;
        if (state.versus) {
            for (let seat = 0; seat < 2; seat++) {
                const e = scoreEls[seat];
                e.chip.hidden = false;
                e.dot.style.background = SEAT_HEX[seat];
                e.name.textContent = displayName(seat);
                e.pts.textContent = state.scores[seat];
                const active = state.phase === "playing" && state.turn === seat;
                e.chip.classList.toggle("turn", active);
                e.chip.style.color = active ? SEAT_HEX[seat] : "";
            }
        } else {
            scoreEls[0].chip.hidden = false;
            scoreEls[0].dot.style.background = SEAT_HEX[0];
            scoreEls[0].name.textContent = "Score";
            scoreEls[0].pts.textContent = state.scores[0];
            scoreEls[0].chip.classList.remove("turn");
            scoreEls[0].chip.style.color = "";
            scoreEls[1].chip.hidden = true;
        }
        let status = "Ready";
        if (state.phase === "playing") status = state.versus ? (state.turn === mySeat() ? "Your turn" : displayName(state.turn) + " is thinking...") : "Unscrew!";
        else if (state.phase === "paused") status = "Paused";
        else if (state.phase === "between") status = "Level clear!";
        else if (state.phase === "over") status = "Match over";
        else if (state.phase === "ready") status = online ? (room.isHost ? "Lobby - press Start" : "Waiting for host") : "Pick a mode";
        statusEl.textContent = status;
        noticeEl.textContent = state.msg || "";
        ui.setChip("score", state.scores[mySeat()]);
        /* HUD controls */
        const pbtn = $("[data-pause]");
        pbtn.hidden = online;
        const pausedNow = state.phase === "paused";
        ui.setButton("pause", {
            label: pausedNow ? "Resume" : "Pause",
            icon: pausedNow ? "play" : "pause",
            disabled: state.phase !== "playing" && state.phase !== "paused",
        });
        pbtn.title = pausedNow ? "Resume (P)" : "Pause (P)";
        $("[data-cheats]").hidden = online;
        $("[data-restart]").hidden = online && !room.isHost;
        const hintBtn = $("[data-hint]");
        hintBtn.hidden = online;
        hintBtn.disabled = state.phase !== "playing" || (state.versus && state.turn !== mySeat()) || state.hintsLeft <= 0;
        $("[data-padhint]").hidden = online;
        /* cheat overlay states */
        const setCheatToggle = (name, on) => {
            const b = ov.cheat.querySelector(`[data-cheat="${name}"]`);
            if (!b) return;
            b.classList.toggle("on", on);
            const em = b.querySelector("em");
            if (em) em.textContent = on ? "on" : "off";
        };
        setCheatToggle("cheatFreeze", state.frozen);
        setCheatToggle("cheatAuto", state.autoPlay);
        setCheatToggle("xray", view.xray);
        ov.cheat.querySelectorAll("[data-cheat]").forEach((b) => {
            const t = b.dataset.cheat;
            const toggle = t === "cheatFreeze" || t === "cheatAuto" || t === "xray";
            b.disabled = !toggle && state.phase !== "playing" && state.phase !== "paused";
        });
    }
    function btn(label, act, ghost) {
        return '<button class="so-btn' + (ghost ? " ghost" : "") + '" type="button" data-act="' + act + '">' + label + "</button>";
    }
    function syncOverlays() {
        const suppress = showHelp || showCheat;
        ov.ready.hidden = state.phase !== "ready" || suppress;
        ov.over.hidden = state.phase !== "over" || suppress;
        ov.pause.hidden = state.phase !== "paused" || suppress;
        ov.cheat.hidden = !showCheat || online || showHelp;
        ov.help.hidden = !showHelp;
        if (state.phase === "ready") {
            if (online) {
                seatInfo.hidden = false;
                seatInfo.textContent = "Seats are shuffled: you are Player " + (mySeat() + 1) + ". A coin toss will decide who starts.";
                readyBtns.innerHTML = room.isHost ? btn("Start match", "start-online") + btn("How to play", "help", true) : "<p>Waiting for the host to start...</p>";
            } else {
                seatInfo.hidden = false;
                const unlocked = Math.max(1, progress.unlocked | 0);
                const best = Math.max(0, progress.bestLevel | 0);
                const modeTag = unlocked > CAMPAIGN_LEVELS ? "Endless unlocked" : "Campaign";
                seatInfo.textContent = modeTag + ": unlocked level " + Math.min(unlocked, CAMPAIGN_LEVELS + 9999) + (best ? " · Best cleared " + best : "") + ".";
                const cont = unlocked > 1 ? btn("Continue L" + unlocked, "start-solo") + btn("Continue vs bot", "start-bot", true) + btn("From L1", "start-solo-l1", true) : btn("Solo", "start-solo") + btn("Vs bot", "start-bot", true);
                readyBtns.innerHTML = cont + btn("How to play", "help", true);
            }
        }
        if (state.phase === "over") {
            const title = $("[data-over-title]"), reason = $("[data-over-reason]"), scoreLine = $("[data-over-score]");
            let t = "", cls = "";
            if (state.versus) {
                if (state.winner === -1) { t = "It is a draw"; cls = ""; }
                else if (state.winner === mySeat()) { t = "You win!"; cls = "win"; }
                else { t = displayName(state.winner) + " wins"; cls = "lose"; }
                scoreLine.hidden = false;
                scoreLine.textContent = displayName(0) + " " + state.scores[0] + " - " + state.scores[1] + " " + displayName(1);
            } else {
                scoreLine.hidden = false;
                scoreLine.textContent = "Score: " + state.scores[0] + (state.cheated ? " (cheated run)" : "");
                if (state.winner === 0) { t = "All panels dismantled!"; cls = "win"; }
                else { t = state.endReason === "stuck" ? "Stuck!" : "Time is up"; cls = "lose"; }
            }
            title.textContent = t;
            title.className = cls;
            const alive = state.panels.filter((p) => p.alive).length;
            const ln = state.level + 1;
            const endless = ln > CAMPAIGN_LEVELS;
            if (state.endReason === "clear") reason.textContent = "All panels dismantled! Campaign progress saved.";
            else if (state.endReason === "stuck") reason.textContent = "The tray holds " + state.slots.map((sl) => SCREW_NAME[sl.c] || sl.c).join(", ") + " and only fresh colors are reachable on level " + ln + (endless ? " (Endless)" : "") + "." + (state.versus ? " Scores decide the duel." : "");
            else reason.textContent = "The clock ran out on level " + ln + (endless ? " (Endless)" : "") + " with " + alive + " panel(s) still screwed down." + (state.versus ? " Scores decide the duel." : "");
            if (online) overBtns.innerHTML = room.isHost ? btn("Play again", "start-online") + btn("Back to lobby", "restart", true) : "<p>Waiting for the host to restart...</p>";
            else overBtns.innerHTML = btn("Retry L" + ln, "retry-level") + btn("Continue", "again") + btn("Change mode", "restart", true);
        }
    }
    function render() {
        if (destroyed) return;
        if (!state) {
            statusEl.textContent = "Connecting...";
            noticeEl.textContent = "Connecting...";
            ov.ready.hidden = showHelp || showCheat;
            ov.over.hidden = true;
            ov.pause.hidden = true;
            ov.cheat.hidden = !showCheat || online;
            ov.help.hidden = !showHelp;
            seatInfo.hidden = true;
            readyBtns.innerHTML = "<p>Waiting for the room state...</p>";
            syncFreeze();
            return;
        }
        const key = state.seed + ":" + state.level + ":" + (state.panels.length ? state.panels[0].z : 0);
        const rebuilt = key !== view.key;
        if (rebuilt) { buildBoard(); view.key = key; view.prev = null; }
        const prev = view.prev;
        syncBoard(prev);
        renderTray(prev);
        syncHud();
        syncOverlays();
        svgEl.classList.toggle("so-xray", view.xray);
        view.prev = clone(state);
        syncFreeze();
    }

    /* ---------- authority drivers (pause-aware) ---------- */
    function driveLocal() {
        if (!authority || !state || destroyed) return;
        if (state.phase === "between" && !hasLater("next")) {
            later(() => {
                if (!destroyed && state && state.phase === "between") applyAction({ type: "next", first: randInt(2) }, -1);
            }, 1400, "next");
        }
        const botTurn = !online && state.versus && state.phase === "playing" && state.turn === 1;
        const autoTurn = state.autoPlay && state.phase === "playing" && (!state.versus || state.turn === 0);
        if ((botTurn || autoTurn) && !hasLater("bot")) {
            later(() => {
                if (destroyed || !state || state.phase !== "playing") return;
                const mv = bestMove(state);
                if (mv) applyAction({ type: "pick", pi: mv.pi, si: mv.si }, state.versus ? state.turn : 0);
            }, botTurn ? 700 + Math.random() * 700 : 380, "bot");
        }
    }
    function publish() {
        render();
        if (online && room.isHost) room.publishState(state).catch(console.warn);
        driveLocal();
    }
    function persistProgress() {
        if (!state || state.online) return;
        const cleared = state.clearedLevelNum | 0;
        if (cleared > 0) {
            const nextUnlock = Math.min(CAMPAIGN_LEVELS + 9999, cleared + 1);
            if (nextUnlock > progress.unlocked || cleared > progress.bestLevel) {
                progress = { ...progress, unlocked: Math.max(progress.unlocked, nextUnlock), bestLevel: Math.max(progress.bestLevel, cleared) };
                saveProgress(progress);
            }
        }
    }
    function applyAction(action, actor) {
        if (!authority || !state || !action || typeof action.type !== "string") return;
        if (online && actor !== -1 && actor !== state.seatOfHost && action.type !== "pick") return;
        const next = reduce(state, action, actor);
        if (next === state) return;
        state = next;
        persistProgress();
        publish();
    }
    function submitAction(action) {
        if (online && !room.isHost) { room.sendAction(action).catch(console.warn); return; }
        applyAction(action, online ? state.seatOfHost : 0);
    }

    /* ---------- input ---------- */
    function tryPick(pi, si) {
        if (!state || state.phase !== "playing") return;
        view.sel = { pi, si };
        updateSelection();
        const action = { type: "pick", pi, si };
        if (online) action.name = cleanName(playerName);
        submitAction(action);
    }
    function pickSelected() {
        if (!view.sel) { const acc = orderedAccessible(); if (acc.length) view.sel = { pi: acc[0].pi, si: acc[0].si }; }
        if (view.sel) tryPick(view.sel.pi, view.sel.si);
    }
    function startLocal(versus, levelNum) {
        lastVersus = versus;
        const ln = Math.max(1, (levelNum | 0) || progress.unlocked || 1);
        submitAction({ type: "start", versus, seed: randSeed(), first: randInt(2), levelNum: ln });
    }
    function toggleHelp(on) {
        showHelp = typeof on === "boolean" ? on : !showHelp;
        if (showHelp) showCheat = false;
        render();
        appEl.focus?.({ preventScroll: true });
    }
    function toggleCheat(on) {
        if (online) return;
        showCheat = typeof on === "boolean" ? on : !showCheat;
        if (showCheat) showHelp = false;
        render();
        appEl.focus?.({ preventScroll: true });
    }
    function restart() {
        showHelp = showCheat = false;
        if (!online || room.isHost) submitAction({ type: "restart", seed: randSeed(), seat: randInt(2) });
    }
    function togglePause() {
        if (online || !state) return;
        submitAction({ type: state.phase === "paused" ? "resume" : "pause" });
    }
    function handleClick(event) {
        const t = event.target;
        if (!t || !t.closest) return;
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-cheats]")) { toggleCheat(); return; }
        if (t.closest("[data-cheat-close]")) { toggleCheat(false); return; }
        if (t.closest("[data-pause]")) { togglePause(); return; }
        if (t.closest("[data-resume]")) { togglePause(); return; }
        if (t.closest("[data-restart]")) { restart(); return; }
        if (t.closest("[data-hint]")) { if (state && !online) submitAction({ type: "hint" }); return; }
        const cheatBtnEl = t.closest("[data-cheat]");
        if (cheatBtnEl && !cheatBtnEl.disabled) {
            const k = cheatBtnEl.dataset.cheat;
            if (k === "xray") { view.xray = !view.xray; submitAction({ type: "cheatXray" }); render(); return; }
            if (!online) submitAction({ type: k });
            return;
        }
        const screwEl = t.closest("[data-screw]");
        if (screwEl && svgEl.contains(screwEl)) {
            tryPick(parseInt(screwEl.dataset.pi, 10), parseInt(screwEl.dataset.si, 10));
            return;
        }
        if (showHelp || showCheat || !state) return;
        const b = t.closest("[data-act]");
        if (!b) return;
        const act = b.dataset.act;
        if (act === "help") { toggleHelp(); return; }
        if (act === "close-help") { toggleHelp(false); return; }
        if (act === "cheat") { toggleCheat(); return; }
        if (act === "close-cheat") { toggleCheat(false); return; }
        if (act === "xray") { view.xray = !view.xray; submitAction({ type: "cheatXray" }); render(); return; }
        switch (act) {
            case "start-solo": startLocal(false); break;
            case "start-bot": startLocal(true); break;
            case "start-solo-l1": startLocal(false, 1); break;
            case "start-online": submitAction({ type: "start", seed: randSeed(), first: randInt(2), name: cleanName(playerName), levelNum: 1 }); break;
            case "again": startLocal(lastVersus); break;
            case "retry-level": startLocal(lastVersus, (state ? state.level + 1 : 1)); break;
            case "restart": restart(); break;
            case "pause": togglePause(); break;
            case "resume": togglePause(); break;
            case "hint": if (!online) submitAction({ type: "hint" }); break;
            case "pad-prev": cycleSelection(-1); break;
            case "pad-next": cycleSelection(1); break;
            case "pad-pick": pickSelected(); break;
            default:
                if (act.indexOf("cheat") === 0 && !online) submitAction({ type: act });
        }
    }
    function onKey(e) {
        if (destroyed || !state) return;
        if (e.metaKey || e.ctrlKey || e.altKey) return;
        const tag = e.target && e.target.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA") return;
        const c = e.code || "";
        const k = e.key;
        /* priority: help -> cheats -> pause / Escape -> game actions */
        if (c === "KeyH" || k === "F1" || k === "?") { toggleHelp(); e.preventDefault(); return; }
        if (c === "KeyC") { toggleCheat(); e.preventDefault(); return; }
        if (c === "KeyP" || k === "Escape") {
            if (showHelp) toggleHelp(false);
            else if (showCheat) toggleCheat(false);
            else togglePause();
            e.preventDefault();
            return;
        }
        if (c === "KeyR") { restart(); e.preventDefault(); return; }
        if (showHelp || showCheat) return;
        if (c === "KeyN") { if (!online) { submitAction({ type: "hint" }); e.preventDefault(); } return; }
        if (state.phase === "ready" && k === "Enter") {
            if (!online) startLocal(lastVersus);
            else if (room.isHost) submitAction({ type: "start", seed: randSeed(), first: randInt(2), name: cleanName(playerName) });
            e.preventDefault(); return;
        }
        if (state.phase === "over" && k === "Enter" && (!online || room.isHost)) {
            if (online) submitAction({ type: "start", seed: randSeed(), first: randInt(2), name: cleanName(playerName) });
            else startLocal(lastVersus);
            e.preventDefault(); return;
        }
        if (state.phase !== "playing") return;
        if (k === "ArrowLeft" || k === "ArrowUp") { cycleSelection(-1); e.preventDefault(); return; }
        if (k === "ArrowRight" || k === "ArrowDown") { cycleSelection(1); e.preventDefault(); return; }
        if (k === "Enter" || k === " ") { pickSelected(); e.preventDefault(); return; }
        if (k >= "1" && k <= "9") {
            const acc = orderedAccessible();
            const i = parseInt(k, 10) - 1;
            if (acc[i]) { tryPick(acc[i].pi, acc[i].si); e.preventDefault(); }
        }
    }
    function onWheel(e) {
        if (!state || state.phase !== "playing" || showHelp || showCheat) return;
        e.preventDefault();
        cycleSelection(e.deltaY > 0 ? 1 : -1);
    }

    root.addEventListener("click", handleClick);
    document.addEventListener("keydown", onKey);
    svgEl.addEventListener("wheel", onWheel, { passive: false });

    /* ---------- init / networking ---------- */
    if (online) {
        room.onRoom((nextRoom) => { if (destroyed) return; roomData = nextRoom; render(); });
        if (room.isHost) {
            state = initialGame({ seed: randSeed(), online: true, seat: randInt(2) });
            publish();
            room.onAction((action) => { if (destroyed || !action || !state) return; applyAction(action, 1 - state.seatOfHost); });
        } else {
            room.onState((nextState) => { if (destroyed) return; state = nextState; render(); });
        }
    } else {
        state = initialGame({ seed: randSeed(), online: false });
        render();
    }
    if (authority) {
        tickTimer = setInterval(() => {
            if (!destroyed && state && state.phase === "playing" && !showHelp && !showCheat && !timeFrozen) applyAction({ type: "tick" }, -1);
        }, 1000);
    }

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"screw-out"));
            destroyed = true;
            root.removeEventListener("click", handleClick);
            document.removeEventListener("keydown", onKey);
            svgEl.removeEventListener("wheel", onWheel);
            if (tickTimer) clearInterval(tickTimer);
            for (const rec of scheduled.values()) clearTimeout(rec.id);
            scheduled.clear(); deferred = [];
            if (fx.raf) cancelAnimationFrame(fx.raf);
            fx.bodies.length = 0; fx.flies.length = 0;
            root.replaceChildren();
        },
    };
}

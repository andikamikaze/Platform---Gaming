/* ==== GAME: chess.js ==== */
/*
- Template: export META + mount(root, context).
- Setelah mengubah file ini jalankan: node tools/build-games-manifest.mjs
*/
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- chess (.cx-) ---- */
.game-app[data-cx].game-fill{display:flex;flex-direction:column;gap:10px;width:100%;height:100%;min-height:0;color:var(--gui-ink);font:14px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
.game-app[data-cx].game-fill>.cx-panel[data-board]{position:relative;display:flex;align-items:center;justify-content:center;flex:1 1 auto;min-width:0;min-height:0;width:100%;aspect-ratio:auto;padding:58px 10px 10px;border:1px solid var(--gui-line);border-radius:12px;overflow:hidden;background:var(--gui-surface)}
.game-app[data-cx].game-fill>.cx-panel[data-board]>.gui-board-top{z-index:3}
.game-app[data-cx].game-fill>.cx-panel[data-board]>.gui-ov{z-index:4}
.game-app[data-cx].game-fill>.cx-panel[data-board]:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px)}
.cx *{box-sizing:border-box}
.cx-main{display:flex;align-items:center;justify-content:center;gap:16px;width:100%;height:100%;min-width:0;min-height:0;flex-wrap:wrap;padding:8px 12px}
.cx-eval{position:relative;width:8px;align-self:stretch;max-height:520px;border-radius:99px;background:var(--gui-surface-soft);overflow:hidden;flex:none}
.cx-eval i{position:absolute;left:0;right:0;bottom:0;height:50%;background:var(--gui-ink);opacity:.85;transition:height .2s}
.cx-bwrap{position:relative;flex:0 1 auto;width:min(520px,100%,calc(100dvh - 210px));min-width:0;max-height:100%}
.cx-bwrap svg[data-svg]{display:block;width:100%;height:auto;aspect-ratio:1;border-radius:10px;border:1px solid var(--gui-line);touch-action:manipulation;user-select:none;-webkit-user-select:none}
.cx [data-i]{cursor:pointer}
.cx g[data-i]:hover{opacity:.86}
.cx .cx-sq-l{fill:#eef0f3}
.cx .cx-sq-d{fill:#9faab8}
.cx .cx-co{fill:#6b7280;font-size:12px;font-family:inherit;text-anchor:middle}
.cx .cx-last{fill:#5b5bd6;opacity:.18}
.cx .cx-chk{fill:#e5484d;opacity:.35}
.cx .cx-sel{fill:#5b5bd6;opacity:.3}
.cx .cx-dot-mk{fill:#5b5bd6;opacity:.4}
.cx .cx-ring{fill:none;stroke:#5b5bd6;stroke-width:4;opacity:.75}
.cx .cx-cursor{fill:none;stroke:var(--gui-ink);stroke-width:2;stroke-dasharray:5 4}
.cx .cx-hint{fill:none;stroke:#0e9f9f;stroke-width:3.5}
.cx .cx-dot{display:inline-block;width:9px;height:9px;border-radius:50%;flex:none;background:var(--gui-muted)}
.cx .cx-dot.w{background:#fbfbf9;border:1px solid #39404d}
.cx .cx-dot.b{background:#39404d}
.cx .cx-chip-last{display:inline-flex;align-items:center;gap:6px;max-width:230px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cx .cx-chip-last i{width:8px;height:8px;border-radius:50%;flex:none;font-style:normal}
.cx .cx-side{display:flex;flex-direction:column;gap:8px;flex:0 0 196px;width:196px;min-width:0;max-height:100%}
.cx .cx-tray{display:flex;flex-wrap:wrap;align-items:center;gap:2px;min-height:20px;font-size:11px;color:var(--gui-muted)}
.cx .cx-tray .cx-adv{margin-left:4px;font-weight:600;color:var(--gui-ink)}
.cx .cx-dotc{width:9px;height:9px;border-radius:50%;flex:none;margin-right:4px;border:1px solid var(--gui-ink)}
.cx .cx-moves{flex:1 1 auto;min-height:90px;max-height:min(352px,42vh);overflow-y:auto;background:var(--gui-surface-soft);border:1px solid var(--gui-line);border-radius:10px;padding:6px 9px}
.cx .cx-mr{display:grid;grid-template-columns:24px 1fr 1fr;gap:4px;font-size:12.5px;color:var(--gui-ink);padding:3px 0}
.cx .cx-mr>span:first-child{color:var(--gui-muted)}
.cx .cx-mv{white-space:nowrap}
.cx .cx-badge{font-style:normal;font-weight:700;font-size:10.5px;margin-left:3px}
.cx .cx-empty{color:var(--gui-muted);font-size:12px;padding:2px 0}
.cx .gui-card{width:min(680px,100%)}
@media (max-width:820px){
  .cx-main{flex-wrap:wrap;padding:8px}
  .cx-side{flex:1 1 100%;width:100%;max-height:none}
  .cx-moves{max-height:170px;min-height:90px}
  .cx-bwrap{width:min(520px,100%)}
  .cx-eval{display:none}
}
@media (max-width:640px){
  .game-app[data-cx].game-fill>.cx-panel[data-board]{padding:74px 6px 8px}
  .game-app[data-cx].game-fill>.cx-panel[data-board]:not(:has(.gui-ov:not([hidden]))){flex:0 0 auto}
  .game-app[data-cx].game-fill>.cx-panel[data-board]:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px)}
  .cx .gui-info .cx-chip-last{display:none}
  .cx .cx-moves{max-height:150px;min-height:80px}
}
`;


export const META = {
    id: "chess",
    name: "Chess",
    category: "board",
    catLabel: "Board",
    desc: "Classic chess with cat-bot opponents at five Elo levels, local two-player mode and move analysis.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 38.5c0-7 2-11 7-15-1-1-2-2-2-4l-4 2c-1-2 0-4 2-6l6-6 1-4 3 3c7 1 11 7 11 14v16z"/><path d="M11 42.5h26"/></svg>',
    bg: ["#eef2f7", "#c9d4e0"],
};

/* ================= pure engine (shared, no DOM) ================= */
const W = "w", B = "b", FILES = "abcdefgh";
const VAL = { p: 100, n: 305, b: 330, r: 500, q: 920, k: 20000 };
const KN = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
const KD = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
const DIAG = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const ORTH = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const MATE = 100000, INF = 1e9;
const sqName = (i) => FILES[i & 7] + (8 - (i >> 3));
const opp = (c) => (c === W ? B : W);

function initState() {
    const b = new Array(64).fill(null);
    const back = ["r", "n", "b", "q", "k", "b", "n", "r"];
    for (let c = 0; c < 8; c++) {
        b[c] = "b" + back[c];
        b[8 + c] = "bp";
        b[48 + c] = "wp";
        b[56 + c] = "w" + back[c];
    }
    return {
        b, turn: W,
        cast: { K: true, Q: true, k: true, q: true },
        ep: -1, capW: [], capB: [], last: null,
        moves: [], over: null, eval: 0, half: 0, keys: [], seats: [W, B],
    };
}

function kingSq(b, color) {
    const k = color + "k";
    for (let i = 0; i < 64; i++) if (b[i] === k) return i;
    return -1;
}

function isAttacked(b, sq, by) {
    const r = sq >> 3, c = sq & 7;
    const pr = by === W ? r + 1 : r - 1;
    if (pr >= 0 && pr < 8) {
        const P = by + "p";
        if (c > 0 && b[pr * 8 + c - 1] === P) return true;
        if (c < 7 && b[pr * 8 + c + 1] === P) return true;
    }
    for (let k = 0; k < 8; k++) {
        const rr = r + KN[k][0], cc = c + KN[k][1];
        if (rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && b[rr * 8 + cc] === by + "n") return true;
    }
    for (let k = 0; k < 8; k++) {
        const rr = r + KD[k][0], cc = c + KD[k][1];
        if (rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && b[rr * 8 + cc] === by + "k") return true;
    }
    const slide = (dirs, t1, t2) => {
        for (const d of dirs) {
            let rr = r + d[0], cc = c + d[1];
            while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) {
                const p = b[rr * 8 + cc];
                if (p) {
                    if (p[0] === by && (p[1] === t1 || p[1] === t2)) return true;
                    break;
                }
                rr += d[0]; cc += d[1];
            }
        }
        return false;
    };
    return slide(DIAG, "b", "q") || slide(ORTH, "r", "q");
}

function pseudoMoves(b, cast, ep, color) {
    const ms = [];
    for (let i = 0; i < 64; i++) {
        const p = b[i];
        if (!p || p[0] !== color) continue;
        const r = i >> 3, c = i & 7, t = p[1];
        if (t === "p") {
            const d = color === W ? -1 : 1, r1 = r + d;
            if (r1 >= 0 && r1 < 8) {
                const promo = r1 === 0 || r1 === 7 ? "pp" : "";
                if (!b[r1 * 8 + c]) {
                    ms.push({ f: i, t: r1 * 8 + c, flag: promo });
                    const r2 = r + 2 * d;
                    if (r === (color === W ? 6 : 1) && !b[r2 * 8 + c])
                        ms.push({ f: i, t: r2 * 8 + c, flag: "dp" });
                }
                for (const dc of [-1, 1]) {
                    const cc = c + dc;
                    if (cc < 0 || cc > 7) continue;
                    const j = r1 * 8 + cc, q = b[j];
                    if (q && q[0] !== color) ms.push({ f: i, t: j, flag: promo });
                    else if (!q && j === ep) ms.push({ f: i, t: j, flag: "ep" });
                }
            }
        } else if (t === "n" || t === "k") {
            const dirs = t === "n" ? KN : KD;
            for (const d of dirs) {
                const rr = r + d[0], cc = c + d[1];
                if (rr < 0 || rr > 7 || cc < 0 || cc > 7) continue;
                const q = b[rr * 8 + cc];
                if (!q || q[0] !== color) ms.push({ f: i, t: rr * 8 + cc, flag: "" });
            }
            if (t === "k" && i === (color === W ? 60 : 4)) {
                const e = opp(color), R = color + "r";
                const ks = color === W ? cast.K : cast.k;
                const qs = color === W ? cast.Q : cast.q;
                const hR = color === W ? 63 : 7, aR = color === W ? 56 : 0;
                if (ks && b[hR] === R && !b[i + 1] && !b[i + 2] &&
                    !isAttacked(b, i, e) && !isAttacked(b, i + 1, e) && !isAttacked(b, i + 2, e))
                    ms.push({ f: i, t: i + 2, flag: "ck" });
                if (qs && b[aR] === R && !b[i - 1] && !b[i - 2] && !b[i - 3] &&
                    !isAttacked(b, i, e) && !isAttacked(b, i - 1, e) && !isAttacked(b, i - 2, e))
                    ms.push({ f: i, t: i - 2, flag: "cq" });
            }
        } else {
            const dirs = t === "b" ? DIAG : t === "r" ? ORTH : DIAG.concat(ORTH);
            for (const d of dirs) {
                let rr = r + d[0], cc = c + d[1];
                while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) {
                    const q = b[rr * 8 + cc];
                    if (!q) ms.push({ f: i, t: rr * 8 + cc, flag: "" });
                    else {
                        if (q[0] !== color) ms.push({ f: i, t: rr * 8 + cc, flag: "" });
                        break;
                    }
                    rr += d[0]; cc += d[1];
                }
            }
        }
    }
    return ms;
}

function applyM(st, m) {
    const b = st.b, p = b[m.f], color = p[0];
    let cap = b[m.t];
    b[m.t] = p;
    b[m.f] = null;
    if (m.flag === "pp") b[m.t] = color + "q";
    else if (m.flag === "ep") {
        const cs = m.t + (color === W ? 8 : -8);
        cap = b[cs]; b[cs] = null;
    } else if (m.flag === "ck") { b[m.t - 1] = b[m.t + 1]; b[m.t + 1] = null; }
    else if (m.flag === "cq") { b[m.t + 1] = b[m.t - 2]; b[m.t - 2] = null; }
    const C = st.cast;
    if (p[1] === "k") {
        if (color === W) { C.K = false; C.Q = false; }
        else { C.k = false; C.q = false; }
    }
    if (m.f === 63 || m.t === 63) C.K = false;
    if (m.f === 56 || m.t === 56) C.Q = false;
    if (m.f === 7 || m.t === 7) C.k = false;
    if (m.f === 0 || m.t === 0) C.q = false;
    st.ep = m.flag === "dp" ? (m.f + m.t) / 2 : -1;
    return cap;
}

function legalMoves(b, cast, ep, color) {
    const out = [];
    for (const m of pseudoMoves(b, cast, ep, color)) {
        const s2 = { b: b.slice(), cast: { K: cast.K, Q: cast.Q, k: cast.k, q: cast.q }, ep };
        applyM(s2, m);
        if (!isAttacked(s2.b, kingSq(s2.b, color), opp(color))) out.push(m);
    }
    return out;
}

const inChk = (b, color) => isAttacked(b, kingSq(b, color), opp(color));
const cloneLite = (st) => ({ b: st.b.slice(), cast: { K: st.cast.K, Q: st.cast.Q, k: st.cast.k, q: st.cast.q }, ep: st.ep });
const cloneState = (s) => JSON.parse(JSON.stringify(s));

/* ---------- evaluation ---------- */
function evalW(b) {
    let s = 0, mat = 0, wb = 0, bb = 0;
    for (let i = 0; i < 64; i++) {
        const p = b[i];
        if (p && p[1] !== "k") mat += VAL[p[1]];
    }
    const end = mat < 2600;
    for (let i = 0; i < 64; i++) {
        const p = b[i];
        if (!p) continue;
        const r = i >> 3, c = i & 7, t = p[1], w = p[0] === W;
        const ctr = (3.5 - Math.abs(c - 3.5)) + (3.5 - Math.abs(r - 3.5));
        let v = VAL[t];
        if (t === "p") {
            v += (w ? 6 - r : r - 1) * 6 + (c > 1 && c < 6 ? 4 : 0);
            if (w ? r < 3 : r > 4) v += 12;
        } else if (t === "n") v += ctr * 4 - ((c === 0 || c === 7 || r === 0 || r === 7) ? 8 : 0);
        else if (t === "b") { v += ctr * 2; if (w) wb++; else bb++; }
        else if (t === "r") v += (c === 3 || c === 4 ? 4 : 0) + ((w ? r === 1 : r === 6) ? 14 : 0);
        else if (t === "q") v += ctr;
        else if (t === "k") {
            if (end) v += ctr * 4;
            else v += ((w ? r === 7 : r === 0) ? 10 : 0) - ctr * 3 +
                ((w ? r === 7 : r === 0) && (c === 2 || c === 6) ? 12 : 0);
        }
        s += w ? v : -v;
    }
    if (wb >= 2) s += 28;
    if (bb >= 2) s -= 28;
    return s;
}

/* ---------- search ---------- */
function moveScore(b, m) {
    let s = 0;
    const v = b[m.t];
    if (v) s += 10 * VAL[v[1]] - VAL[b[m.f][1]];
    if (m.flag === "ep") s += 900;
    if (m.flag === "pp") s += 800;
    return s;
}
const orderMoves = (b, ms) => ms.sort((x, y) => moveScore(b, y) - moveScore(b, x));

function qsearch(st, a, beta, ply, color, qd) {
    const chk = inChk(st.b, color);
    const stand = (color === W ? 1 : -1) * evalW(st.b);
    if (!chk) {
        if (stand >= beta) return beta;
        if (stand > a) a = stand;
    }
    if (qd >= 4) return chk ? stand : a;
    let ms = legalMoves(st.b, st.cast, st.ep, color);
    if (!ms.length) return chk ? -MATE + ply : 0;
    if (!chk) {
        ms = ms.filter((m) => st.b[m.t] || m.flag === "ep" || m.flag === "pp");
        if (!ms.length) return a;
    }
    orderMoves(st.b, ms);
    for (const m of ms) {
        const ch = cloneLite(st);
        applyM(ch, m);
        const v = -qsearch(ch, -beta, -a, ply + 1, opp(color), qd + 1);
        if (v >= beta) return beta;
        if (v > a) a = v;
    }
    return a;
}

function negamax(st, depth, a, beta, ply, color, useQ) {
    if (depth <= 0)
        return useQ ? qsearch(st, a, beta, ply, color, 0) : (color === W ? 1 : -1) * evalW(st.b);
    const ms = legalMoves(st.b, st.cast, st.ep, color);
    if (!ms.length) return inChk(st.b, color) ? -MATE + ply : 0;
    orderMoves(st.b, ms);
    for (const m of ms) {
        const ch = cloneLite(st);
        applyM(ch, m);
        const v = -negamax(ch, depth - 1, -beta, -a, ply + 1, opp(color), useQ);
        if (v >= beta) return beta;
        if (v > a) a = v;
    }
    return a;
}

/* Exact-ish score for every root move (full window), sorted best first. */
function analyzeScores(st, depth, ms, useQ) {
    const out = [];
    for (const m of ms) {
        const ch = cloneLite(st);
        applyM(ch, m);
        const v = -negamax(ch, depth - 1, -INF, INF, 1, opp(st.turn), useQ);
        out.push({ m, v });
    }
    out.sort((x, y) => y.v - x.v);
    return out;
}

/* ---------- cat-bot opponents ----------
 * Elo labels follow Chess.com's cat bots: the four real strengths plus the
 * "1 Elo" Mittens joke (actually full strength). Instead of picking a random
 * move, the bot scores every legal move like Stockfish's Skill Level: it only
 * considers candidates within an Elo-scaled loss ceiling, then gives weaker
 * moves a weakness-scaled push so mistakes look human, not random. */
const CAT_BOTS = [
    { elo: 800, name: "Scaredy Cat", depth: 1, q: false, maxLoss: 380, weakness: 116, noise: 90 },
    { elo: 1000, name: "Angry Cat", depth: 2, q: true, maxLoss: 230, weakness: 110, noise: 50 },
    { elo: 1200, name: "Mr. Grumpers", depth: 2, q: true, maxLoss: 140, weakness: 102, noise: 22 },
    { elo: 1400, name: "Catspurrov", depth: 3, q: true, maxLoss: 85, weakness: 92, noise: 8 },
    { elo: 1, name: "Mittens (?)", depth: 4, q: true, maxLoss: 0, weakness: 0, noise: 0 },
];

function catPick(st, cfg) {
    const scored = analyzeScores(st, cfg.depth, legalMoves(st.b, st.cast, st.ep, st.turn), cfg.q);
    if (!scored.length) return null;
    const best = scored[0].v;
    const pool = scored.filter((s) => best - s.v <= cfg.maxLoss);
    const cands = pool.slice(0, 4);
    const delta = Math.min(best - cands[cands.length - 1].v, VAL.p);
    let pick = scored[0].m, top = -INF;
    for (const s of cands) {
        const push = cfg.weakness
            ? (cfg.weakness * (best - s.v) + delta * ((Math.random() * cfg.weakness) | 0)) / 128
            : 0;
        const value = s.v + push + (Math.random() * 2 - 1) * cfg.noise;
        if (value >= top) { top = value; pick = s.m; }
    }
    return pick;
}

/* ---------- opening book ---------- */
const sqIdx = (n) => (8 - parseInt(n[1], 10)) * 8 + FILES.indexOf(n[0]);
const mvKey = (s) => sqIdx(s.slice(0, 2)) * 64 + sqIdx(s.slice(2, 4));
const BOOK_N = [
    "e2e4 e7e5 g1f3 b8c6 f1b5",
    "e2e4 e7e5 g1f3 b8c6 f1c4 f8c5",
    "e2e4 e7e5 g1f3 b8c6 d2d4",
    "e2e4 e7e5 g1f3 g8f6",
    "e2e4 e7e5 f2f4",
    "e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4",
    "e2e4 c7c5 b1c3",
    "e2e4 e7e6 d2d4 d7d5",
    "e2e4 c7c6 d2d4 d7d5",
    "e2e4 d7d5 e4d5",
    "d2d4 d7d5 c2c4 e7e6 b1c3 g8f6",
    "d2d4 d7d5 c2c4 c7c6",
    "d2d4 d7d5 c2c4 d5c4",
    "d2d4 g8f6 c2c4 e7e6 g1f3 d7d5",
    "d2d4 g8f6 c2c4 g7g6 b1c3 f8g7 e2e4 d7d6",
    "d2d4 f7f5",
    "g1f3 d7d5 g2g3",
    "g1f3 g8f6 c2c4",
    "c2c4 e7e5 b1c3",
    "c2c4 g8f6 b1c3",
].map((l) => l.split(" ").map(mvKey));

function isBook(moves, m) {
    const seq = moves.map((x) => x.f * 64 + x.t).concat(m.f * 64 + m.t);
    if (seq.length > 12) return false;
    return BOOK_N.some((l) => l.length >= seq.length && seq.every((v, i) => l[i] === v));
}

/* ---------- move classification ---------- */
function cheapAttacker(b, sq, by) {
    const r = sq >> 3, c = sq & 7;
    let min = Infinity;
    const pr = by === W ? r + 1 : r - 1;
    if (pr >= 0 && pr < 8) {
        const P = by + "p";
        if ((c > 0 && b[pr * 8 + c - 1] === P) || (c < 7 && b[pr * 8 + c + 1] === P)) min = 100;
    }
    for (const d of KN) {
        const rr = r + d[0], cc = c + d[1];
        if (rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && b[rr * 8 + cc] === by + "n") min = Math.min(min, VAL.n);
    }
    for (const d of KD) {
        const rr = r + d[0], cc = c + d[1];
        if (rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && b[rr * 8 + cc] === by + "k") min = Math.min(min, VAL.k);
    }
    const slide = (dirs, t1, t2) => {
        for (const d of dirs) {
            let rr = r + d[0], cc = c + d[1];
            while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) {
                const p = b[rr * 8 + cc];
                if (p) {
                    if (p[0] === by && (p[1] === t1 || p[1] === t2)) min = Math.min(min, VAL[p[1]]);
                    break;
                }
                rr += d[0]; cc += d[1];
            }
        }
    };
    slide(DIAG, "b", "q");
    slide(ORTH, "r", "q");
    return min;
}

function isSac(st, m) {
    const p = st.b[m.f];
    if (!p || VAL[p[1]] < 300 || m.flag === "ck" || m.flag === "cq") return false;
    const ch = cloneLite(st);
    const cap = applyM(ch, m);
    if (cap && VAL[cap[1]] >= VAL[p[1]]) return false;
    if (!isAttacked(ch.b, m.t, opp(p[0]))) return false;
    const defended = isAttacked(ch.b, m.t, p[0]);
    return !defended || cheapAttacker(ch.b, m.t, opp(p[0])) < VAL[p[1]];
}

function classifyMove(st, m, legal, scores) {
    const mover = st.turn;
    const hit = scores.find((s) => s.m.f === m.f && s.m.t === m.t);
    const played = hit ? hit.v : scores[0].v;
    const best = scores[0].v;
    const second = scores.length > 1 ? scores[1].v : -INF;
    const cpl = Math.max(0, best - played);
    const ev = mover === W ? played : -played;
    let cls;
    if (isBook(st.moves, m)) cls = "book";
    else if (cpl <= 25 && played >= -40 && isSac(st, m)) cls = "brilliant";
    else if (cpl <= 15 && (legal.length === 1 ||
        (second <= best - 160 && scores.filter((s) => s.v >= best - 30).length === 1))) cls = "great";
    else if (cpl <= 8) cls = "best";
    else if ((best >= 280 && cpl >= 200 && played >= -60) ||
        (best > MATE - 200 && played < MATE - 200 && played > -(MATE - 200))) cls = "miss";
    else if (cpl >= 300) cls = "blunder";
    else if (cpl >= 130) cls = "mistake";
    else if (cpl >= 55) cls = "inaccuracy";
    else if (cpl <= 25) cls = "excellent";
    else cls = "good";
    return { cls, ev };
}

/* ---------- SAN ---------- */
function sanDis(m, p, legal, b) {
    if (p[1] === "p" || p[1] === "k") return "";
    const riv = legal.filter((x) => x.t === m.t && x.f !== m.f && b[x.f] === p);
    if (!riv.length) return "";
    if (!riv.some((x) => (x.f & 7) === (m.f & 7))) return FILES[m.f & 7];
    if (!riv.some((x) => (x.f >> 3) === (m.f >> 3))) return String(8 - (m.f >> 3));
    return sqName(m.f);
}

function notate(m, p, cap, chk, mate, dis) {
    let n;
    if (m.flag === "ck") n = "O-O";
    else if (m.flag === "cq") n = "O-O-O";
    else if (p[1] === "p") {
        n = cap ? FILES[m.f & 7] + "x" + sqName(m.t) : sqName(m.t);
        if (m.flag === "pp") n += "=Q";
    } else n = p[1].toUpperCase() + dis + (cap ? "x" : "") + sqName(m.t);
    return n + (mate ? "#" : chk ? "+" : "");
}

/* ---------- draw helpers ---------- */
function insufficient(b) {
    const minor = [];
    for (let i = 0; i < 64; i++) {
        const p = b[i];
        if (!p || p[1] === "k") continue;
        if (p[1] === "b" || p[1] === "n") minor.push({ t: p[1], sq: ((i >> 3) + (i & 7)) & 1 });
        else return false;
    }
    if (minor.length <= 1) return true;
    return minor.every((x) => x.t === "b") && minor.every((x) => x.sq === minor[0].sq);
}

const posKey = (st) =>
    st.b.map((x) => x || ".").join("") + "|" + st.turn + "|" +
    (st.cast.K ? "K" : "") + (st.cast.Q ? "Q" : "") + (st.cast.k ? "k" : "") + (st.cast.q ? "q" : "") +
    "|" + st.ep;

/* ================= FEN / campaign helpers ================= */
function parseFEN(fen) {
    const parts = String(fen || "").trim().split(/\s+/);
    const rows = (parts[0] || "").split("/");
    const b = new Array(64).fill(null);
    for (let r = 0; r < 8; r++) {
        const row = rows[r] || "";
        let c = 0;
        for (let k = 0; k < row.length && c < 8; k++) {
            const ch = row[k];
            if (ch >= "1" && ch <= "8") { c += parseInt(ch, 10); continue; }
            const color = ch === ch.toUpperCase() ? W : B;
            const type = ch.toLowerCase();
            if ("pnbrqk".indexOf(type) >= 0) b[r * 8 + c] = color + type;
            c++;
        }
    }
    const turn = parts[1] === "b" ? B : W;
    const castStr = parts[2] || "-";
    const cast = { K: castStr.indexOf("K") >= 0, Q: castStr.indexOf("Q") >= 0, k: castStr.indexOf("k") >= 0, q: castStr.indexOf("q") >= 0 };
    let ep = -1;
    if (parts[3] && parts[3] !== "-") {
        const f = FILES.indexOf(parts[3][0]);
        const rank = parseInt(parts[3][1], 10);
        if (f >= 0 && rank >= 1 && rank <= 8) ep = (8 - rank) * 8 + f;
    }
    const half = parseInt(parts[4], 10) || 0;
    return { b, turn, cast, ep, half };
}

function stateFromLevel(level) {
    const base = parseFEN(level.fen);
    return {
        b: base.b,
        turn: base.turn,
        cast: base.cast,
        ep: base.ep,
        capW: [],
        capB: [],
        last: null,
        moves: [],
        over: null,
        eval: 0,
        half: base.half,
        keys: [],
        seats: [level.player || W, (level.player || W) === W ? B : W],
        levelId: level.id,
        moveCount: 0,
    };
}

function materialEval(b) {
    let s = 0;
    for (let i = 0; i < 64; i++) {
        const p = b[i];
        if (!p || p[1] === "k") continue;
        s += p[0] === W ? VAL[p[1]] : -VAL[p[1]];
    }
    return s;
}

function objectiveText(obj) {
    if (!obj) return "Win the game";
    if (obj.type === "mate") return obj.in ? "Mate in " + obj.in : "Deliver checkmate";
    if (obj.type === "advantage") return "Reach +" + ((obj.evalCp || 300) / 100).toFixed(1) + " advantage";
    return "Win the game";
}

function objectiveMet(state, level) {
    const obj = (level && level.objective) || { type: "win" };
    const player = level ? (level.player || W) : W;
    if (!state.over) {
        if (obj.type === "advantage") {
            const ev = materialEval(state.b);
            const playerAdv = player === W ? ev : -ev;
            return playerAdv >= (obj.evalCp || 300);
        }
        return false;
    }
    if (state.over.kind !== "mate") return false;
    if (state.over.win !== player) return false;
    if (obj.type === "mate" && obj.in) {
        // count player moves made in this level
        const plies = state.moves.length;
        const playerMoves = Math.ceil(plies / 2);
        return playerMoves <= obj.in;
    }
    return true; // mate/win
}

function objectiveFailed(state, level) {
    const obj = (level && level.objective) || { type: "win" };
    const player = level ? (level.player || W) : W;
    if (!state.over) return false;
    if (state.over.kind === "mate") {
        if (state.over.win !== player) return true;
        if (obj.type === "mate" && obj.in) {
            const playerMoves = Math.ceil(state.moves.length / 2);
            if (playerMoves > obj.in) return true; // mated but too slow
        }
        return false;
    }
    // draw = fail for campaign objective
    return true;
}

const CAMPAIGN_KEY = "chess_campaign_v2";

function loadCampaign() {
    try {
        const raw = localStorage.getItem(CAMPAIGN_KEY);
        if (!raw) return { version: 2, unlocked: 1 };
        const data = JSON.parse(raw);
        if (!data || data.version !== 2 || typeof data.unlocked !== "number") return { version: 2, unlocked: 1 };
        return { version: 2, unlocked: Math.max(1, Math.min(1000, Math.floor(data.unlocked))) };
    } catch {
        return { version: 2, unlocked: 1 };
    }
}

function saveCampaign(prog) {
    try { localStorage.setItem(CAMPAIGN_KEY, JSON.stringify({ version: 2, unlocked: Math.max(1, Math.floor(prog.unlocked || 1)) })); } catch {}
}

function resetLegacyProgress() {
    // No prior chess campaign keys existed; clear any plausible old keys defensively.
    try {
        ["chessLevel", "chess_level", "chessCampaign", "chess_campaign_v1", "chessProgress"].forEach((k) => localStorage.removeItem(k));
    } catch {}
}

function seededRand(seed) {
    let t = (seed >>> 0) || 1;
    return function () {
        t += 0x6D2B79F5;
        let r = Math.imul(t ^ (t >>> 15), 1 | t);
        r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
        return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
}

function pick(arr, rnd) { return arr[Math.floor(rnd() * arr.length)]; }

function generateLevel(n) {
    // Deterministic endless generator for 101+. Produces a curated-feeling tactical setup.
    const rnd = seededRand(n * 2654435761);
    const tier = Math.min(4, Math.floor((n - 101) / 25)); // 0..4
    const ai = Math.min(4, 2 + Math.floor((n - 101) / 30));
    const player = rnd() < 0.85 ? W : B;
    const templates = [
        // back-rank / mate pressure setups
        () => {
            const def = pick(["6k1/5ppp/8/8/8/8/5PPP/4R1K1", "6k1/5ppp/8/8/2B5/8/5PPP/4R1K1", "5rk1/5ppp/8/8/8/2Q5/5PPP/6K1", "6k1/5p1p/6p1/8/8/8/5PPP/3R2K1"], rnd);
            return { fen: def, objective: { type: "mate", in: 1 }, ai: Math.max(0, ai - 2) };
        },
        // mate in 2 style (labeled as win/mate with in 2)
        () => {
            const def = pick([
                "r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4",
                "2r3k1/5ppp/8/8/8/8/5PPP/3Q2K1 w - - 0 1",
                "r1b2rk1/pppp1ppp/2n2n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQK2R w KQ - 4 5",
                "6k1/5ppp/8/8/8/5Q2/5PPP/6K1 w - - 0 1"
            ], rnd);
            return { fen: def, objective: { type: "mate", in: 2 }, ai: Math.max(1, ai - 1) };
        },
        // advantage / win
        () => {
            const def = pick([
                "r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3",
                "rnbqkb1r/pppppppp/5n2/8/3PP3/8/PPP2PPP/RNBQKBNR b KQkq - 0 2",
                "r2q1rk1/ppp2ppp/2np1n2/2b1p1B1/2B1P1b1/2NP1N2/PPP2PPP/R2Q1RK1 w - - 0 8",
                "4k3/ppp2ppp/8/8/8/8/PPP2PPP/4R1K1 w - - 0 1"
            ], rnd);
            return { fen: def, objective: { type: "advantage", evalCp: 250 + tier * 50 }, ai: Math.max(1, ai) };
        },
        // full-game win
        () => {
            const def = pick([
                "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
                "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1",
                "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2",
                "r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3"
            ], rnd);
            return { fen: def, objective: { type: "win" }, ai: Math.min(4, ai + (tier > 2 ? 1 : 0)) };
        }
    ];
    const pickTier = n % 5 === 0 ? 3 : (n % 3 === 0 ? 2 : (n % 2 === 0 ? 1 : 0));
    const tpl = templates[pickTier]();
    return {
        id: n,
        name: "Endless " + n,
        fen: tpl.fen,
        objective: tpl.objective,
        ai: tpl.ai,
        player: player,
    };
}

﻿const LEVELS = [
  // 1-10: Mate in 1 (tutorial)
  { id: 1, name: "Back Rank", fen: "6k1/5ppp/8/8/8/8/8/4R2K w - - 0 1", objective: { type: "mate", in: 1 }, ai: 0, player: "w" },
  { id: 2, name: "Rook Lift", fen: "3R2k1/5ppp/8/8/8/8/5PPP/6K1 w - - 0 1", objective: { type: "mate", in: 1 }, ai: 0, player: "w" },
  { id: 3, name: "Queen Finish", fen: "6k1/5ppp/8/8/8/8/5PPP/3Q2K1 w - - 0 1", objective: { type: "mate", in: 1 }, ai: 0, player: "w" },
  { id: 4, name: "Smothered", fen: "6rk/6pp/7N/8/8/8/8/7K w - - 0 1", objective: { type: "mate", in: 1 }, ai: 0, player: "w" },
  { id: 5, name: "Scholar Threat", fen: "r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4", objective: { type: "mate", in: 1 }, ai: 0, player: "w" },
  { id: 6, name: "Corner Net", fen: "1k6/ppp5/8/8/8/8/6PP/R6K w - - 0 1", objective: { type: "mate", in: 1 }, ai: 0, player: "w" },
  { id: 7, name: "Bishop Queen", fen: "6k1/5ppp/8/8/8/2B5/5PPP/3Q2K1 w - - 0 1", objective: { type: "mate", in: 1 }, ai: 0, player: "w" },
  { id: 8, name: "Two Rooks", fen: "6k1/8/8/8/8/8/4R3/4R1K1 w - - 0 1", objective: { type: "mate", in: 1 }, ai: 0, player: "w" },
  { id: 9, name: "Ladder Setup", fen: "k7/8/1K6/8/8/8/8/6R1 w - - 0 1", objective: { type: "mate", in: 1 }, ai: 0, player: "w" },
  { id: 10, name: "Knight Fork Mate", fen: "r3k2r/ppp2ppp/8/3N4/8/8/PPP2PPP/R3K2R w KQkq - 0 1", objective: { type: "advantage", evalCp: 200 }, ai: 0, player: "w" },

  // 11-20: Mate in 1 / easy tactics
  { id: 11, name: "Back Rank Pin", fen: "6k1/5ppp/8/8/8/5N2/5PPP/4R1K1 w - - 0 1", objective: { type: "mate", in: 1 }, ai: 0, player: "w" },
  { id: 12, name: "Queen Swoop", fen: "5rk1/5ppp/8/8/8/8/5PPP/3Q2K1 w - - 0 1", objective: { type: "mate", in: 1 }, ai: 0, player: "w" },
  { id: 13, name: "Rook File", fen: "6k1/5p1p/6p1/8/8/8/5PPP/R5K1 w - - 0 1", objective: { type: "mate", in: 1 }, ai: 0, player: "w" },
  { id: 14, name: "Dark Square", fen: "6k1/6pp/8/8/8/2B5/6PP/3R2K1 w - - 0 1", objective: { type: "mate", in: 1 }, ai: 0, player: "w" },
  { id: 15, name: "Pawn Shield", fen: "2k5/2p5/2K5/8/8/8/8/5R2 w - - 0 1", objective: { type: "mate", in: 1 }, ai: 0, player: "w" },
  { id: 16, name: "Simple Mate", fen: "7k/5Qpp/8/8/8/8/6PP/6K1 w - - 0 1", objective: { type: "mate", in: 1 }, ai: 0, player: "w" },
  { id: 17, name: "Edge Trap", fen: "k7/1p6/1K6/8/8/8/8/R7 w - - 0 1", objective: { type: "mate", in: 1 }, ai: 0, player: "w" },
  { id: 18, name: "Quiet Rook", fen: "6k1/5ppp/8/8/8/8/4RPPP/6K1 w - - 0 1", objective: { type: "mate", in: 1 }, ai: 0, player: "w" },
  { id: 19, name: "Queen Corner", fen: "7k/7p/6p1/8/8/8/6PP/3Q2K1 w - - 0 1", objective: { type: "mate", in: 1 }, ai: 0, player: "w" },
  { id: 20, name: "Double Threat", fen: "6k1/5ppp/8/8/8/6Q1/5PPP/6K1 w - - 0 1", objective: { type: "mate", in: 1 }, ai: 0, player: "w" },

  // 21-35: Win / mate in 2
  { id: 21, name: "Two Move Tactic", fen: "2r3k1/5ppp/8/8/8/8/5PPP/3Q2K1 w - - 0 1", objective: { type: "mate", in: 2 }, ai: 1, player: "w" },
  { id: 22, name: "Queen and Bishop", fen: "r1b2rk1/pppp1ppp/2n2n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQK2R w KQ - 4 5", objective: { type: "win" }, ai: 1, player: "w" },
  { id: 23, name: "Open File", fen: "6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1", objective: { type: "mate", in: 2 }, ai: 1, player: "w" },
  { id: 24, name: "Greek Gift Setup", fen: "r1bq1rk1/pppn1ppp/3bpn2/3p4/3P4/2NBPN2/PP3PPP/R1BQ1RK1 w - - 0 1", objective: { type: "win" }, ai: 1, player: "w" },
  { id: 25, name: "King Hunt", fen: "3r2k1/5ppp/8/8/8/8/5PPP/3QR1K1 w - - 0 1", objective: { type: "win" }, ai: 1, player: "w" },
  { id: 26, name: "Mate Net", fen: "6k1/6pp/8/6N1/8/8/6PP/5R1K w - - 0 1", objective: { type: "mate", in: 2 }, ai: 1, player: "w" },
  { id: 27, name: "Rook Swing", fen: "6k1/pp3ppp/8/8/8/8/PP3PPP/4R1K1 w - - 0 1", objective: { type: "win" }, ai: 1, player: "w" },
  { id: 28, name: "Fork Chance", fen: "r3k2r/ppp2ppp/2n5/3N4/3P4/8/PPP2PPP/R3K2R w KQkq - 0 1", objective: { type: "advantage", evalCp: 250 }, ai: 1, player: "w" },
  { id: 29, name: "Central Break", fen: "r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 2 3", objective: { type: "win" }, ai: 1, player: "w" },
  { id: 30, name: "Double Rook", fen: "r5k1/5ppp/8/8/8/8/5PPP/R3R1K1 w - - 0 1", objective: { type: "win" }, ai: 1, player: "w" },
  { id: 31, name: "Queen Trap", fen: "r4rk1/ppp2ppp/2n5/3qp3/8/2P2N2/PP3PPP/R1BQR1K1 w - - 0 1", objective: { type: "advantage", evalCp: 200 }, ai: 1, player: "w" },
  { id: 32, name: "Minor Piece Push", fen: "r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4", objective: { type: "win" }, ai: 1, player: "w" },
  { id: 33, name: "Endgame Edge", fen: "8/6k1/8/8/8/6P1/5PK1/4R3 w - - 0 1", objective: { type: "win" }, ai: 1, player: "w" },
  { id: 34, name: "Passed Pawn", fen: "6k1/5ppp/8/8/3P4/8/5PPP/4R1K1 w - - 0 1", objective: { type: "win" }, ai: 1, player: "w" },
  { id: 35, name: "Clean Finish", fen: "2r3k1/5ppp/8/8/8/5Q2/5PPP/6K1 w - - 0 1", objective: { type: "mate", in: 2 }, ai: 1, player: "w" },
  // 36-50: Tactical wins (medium)
  { id: 36, name: "Open King", fen: "r1bq1rk1/ppp2ppp/2n2n2/3pp3/1bPP4/2N1PN2/PP3PPP/R1BQKB1R w KQ - 0 6", objective: { type: "win" }, ai: 2, player: "w" },
  { id: 37, name: "Pin and Win", fen: "r2qkb1r/ppp2ppp/2n2n2/3ppb2/3P4/2N1PN2/PPP2PPP/R1BQKB1R w KQkq - 0 5", objective: { type: "advantage", evalCp: 200 }, ai: 2, player: "w" },
  { id: 38, name: "Isolated Pawn", fen: "r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQK2R w KQkq - 4 5", objective: { type: "win" }, ai: 2, player: "w" },
  { id: 39, name: "Rook Activity", fen: "2rq1rk1/pp2bppp/2npbn2/4p3/4P3/1NN1BP2/PPP1B1PP/R2Q1RK1 w - - 0 10", objective: { type: "win" }, ai: 2, player: "w" },
  { id: 40, name: "Kingside Pressure", fen: "r1bq1rk1/ppp2ppp/2np1n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQ1RK1 w - - 0 7", objective: { type: "win" }, ai: 2, player: "w" },
  { id: 41, name: "Space Advantage", fen: "rnbqkb1r/pp3ppp/3ppn2/2p5/3PP3/2N2N2/PPP2PPP/R1BQKB1R w KQkq - 0 5", objective: { type: "advantage", evalCp: 250 }, ai: 2, player: "w" },
  { id: 42, name: "Queenless Middlegame", fen: "r1b2rk1/ppp1bppp/2n2n2/3pp3/4P3/2NP1N2/PPP1BPPP/R1B2RK1 w - - 0 8", objective: { type: "win" }, ai: 2, player: "w" },
  { id: 43, name: "Bad Bishop", fen: "r2q1rk1/ppp1bppp/2n1bn2/3pp3/4P3/1PNP1N2/PBP1BPPP/R2Q1RK1 w - - 0 9", objective: { type: "win" }, ai: 2, player: "w" },
  { id: 44, name: "Knight Outpost", fen: "r1bq1rk1/pp2bppp/2n2n2/2ppp3/3P4/2NBPN2/PP3PPP/R1BQ1RK1 w - - 0 8", objective: { type: "advantage", evalCp: 250 }, ai: 2, player: "w" },
  { id: 45, name: "File Control", fen: "2r2rk1/pp2bppp/2nqbn2/3pp3/3P4/2N1PN2/PPQ1BPPP/2RR2K1 w - - 0 12", objective: { type: "win" }, ai: 2, player: "w" },
  { id: 46, name: "Minority Attack", fen: "r1bq1rk1/pp3ppp/2n1pn2/2bp4/3P4/2NBPN2/PP3PPP/R1BQ1RK1 w - - 0 8", objective: { type: "win" }, ai: 2, player: "w" },
  { id: 47, name: "Rook Endgame", fen: "8/5pk1/6p1/8/8/6P1/5PKP/3R4 w - - 0 1", objective: { type: "win" }, ai: 2, player: "w" },
  { id: 48, name: "Opposite Bishops", fen: "2b2rk1/pp3ppp/2n1p3/3p4/3P4/2P1BN2/PP3PPP/4RBK1 w - - 0 14", objective: { type: "advantage", evalCp: 200 }, ai: 2, player: "w" },
  { id: 49, name: "Central Majority", fen: "r4rk1/pp2bppp/2n1pn2/2pp4/3P4/2P1PN2/PP1NBPPP/R2R2K1 w - - 0 11", objective: { type: "win" }, ai: 2, player: "w" },
  { id: 50, name: "Milestone Push", fen: "r1bq1rk1/ppp2ppp/2n2n2/3pp3/2PP4/2N1PN2/PP3PPP/R1BQKB1R w KQ - 0 6", objective: { type: "win" }, ai: 2, player: "w" },

  // 51-70: Harder campaign wins
  { id: 51, name: "Sicilian Start", fen: "rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2", objective: { type: "win" }, ai: 2, player: "w" },
  { id: 52, name: "French Defense", fen: "rnbqkbnr/pppp1ppp/4p3/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2", objective: { type: "win" }, ai: 2, player: "w" },
  { id: 53, name: "Caro-Kann", fen: "rnbqkbnr/pp1ppppp/2p5/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2", objective: { type: "win" }, ai: 2, player: "w" },
  { id: 54, name: "Italian Game", fen: "r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3", objective: { type: "win" }, ai: 2, player: "w" },
  { id: 55, name: "Scandinavian", fen: "rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2", objective: { type: "win" }, ai: 2, player: "w" },
  { id: 56, name: "Queen's Gambit", fen: "rnbqkbnr/ppp1pppp/8/3p4/2PP4/8/PP2PPPP/RNBQKBNR b KQkq - 0 2", objective: { type: "win" }, ai: 2, player: "w" },
  { id: 57, name: "London Setup", fen: "rnbqkb1r/ppp1pppp/5n2/3p4/3P1B2/5N2/PPP1PPPP/RN1QKB1R b KQkq - 3 3", objective: { type: "win" }, ai: 3, player: "w" },
  { id: 58, name: "King's Indian", fen: "rnbqkb1r/pppppp1p/5np1/8/2PP4/8/PP2PPPP/RNBQKBNR w KQkq - 0 3", objective: { type: "win" }, ai: 3, player: "w" },
  { id: 59, name: "Slav Structure", fen: "rnbqkbnr/pp2pppp/2p5/3p4/2PP4/8/PP2PPPP/RNBQKBNR w KQkq - 0 3", objective: { type: "win" }, ai: 3, player: "w" },
  { id: 60, name: "English Opening", fen: "rnbqkbnr/pppp1ppp/8/4p3/2P5/8/PP1PPPPP/RNBQKBNR w KQkq - 0 2", objective: { type: "win" }, ai: 3, player: "w" },
  { id: 61, name: "Nimzo Tension", fen: "rnbqk2r/pppp1ppp/4pn2/8/1bPP4/2N5/PP2PPPP/R1BQKBNR w KQkq - 2 4", objective: { type: "advantage", evalCp: 200 }, ai: 3, player: "w" },
  { id: 62, name: "Ruy Lopez", fen: "r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3", objective: { type: "win" }, ai: 3, player: "w" },
  { id: 63, name: "Pirc Defense", fen: "rnbqkb1r/ppp1pppp/3p1n2/8/3PP3/8/PPP2PPP/RNBQKBNR w KQkq - 0 3", objective: { type: "win" }, ai: 3, player: "w" },
  { id: 64, name: "Alekhine", fen: "rnbqkb1r/pppppppp/5n2/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 1 2", objective: { type: "win" }, ai: 3, player: "w" },
  { id: 65, name: "Dutch Defense", fen: "rnbqkbnr/ppppp1pp/8/5p2/3P4/8/PPP1PPPP/RNBQKBNR w KQkq - 0 2", objective: { type: "win" }, ai: 3, player: "w" },
  { id: 66, name: "Benoni", fen: "rnbqkb1r/pp1p1ppp/4pn2/2pP4/2P5/8/PP2PPPP/RNBQKBNR w KQkq - 0 4", objective: { type: "win" }, ai: 3, player: "w" },
  { id: 67, name: "Grunfeld", fen: "rnbqkb1r/ppp1pp1p/5np1/3p4/2PP4/2N5/PP2PPPP/R1BQKBNR w KQkq - 0 4", objective: { type: "win" }, ai: 3, player: "w" },
  { id: 68, name: "Open Sicilian", fen: "rnbqkbnr/pp2pppp/3p4/2p5/3PP3/5N2/PPP2PPP/RNBQKB1R b KQkq - 0 3", objective: { type: "win" }, ai: 3, player: "w" },
  { id: 69, name: "Vienna", fen: "rnbqkbnr/pppp1ppp/8/4p3/4P3/2N5/PPPP1PPP/R1BQKBNR b KQkq - 1 2", objective: { type: "win" }, ai: 3, player: "w" },
  { id: 70, name: "Catalan", fen: "rnbqkb1r/pppp1ppp/4pn2/8/2PP4/6P1/PP2PP1P/RNBQKBNR b KQkq - 0 3", objective: { type: "win" }, ai: 3, player: "w" },
  // 71-90: Hard wins (strong AI)
  { id: 71, name: "Rook Lift Attack", fen: "r4rk1/ppp2ppp/2nq1n2/3pp3/4P3/2PP1N2/PP1N1PPP/R2QR1K1 w - - 0 10", objective: { type: "win" }, ai: 3, player: "w" },
  { id: 72, name: "Queenside Castle", fen: "r3kb1r/pppqpppp/2n2n2/3p4/3P1Bb1/2N1PN2/PPPQ1PPP/R3KB1R w KQkq - 4 6", objective: { type: "win" }, ai: 3, player: "w" },
  { id: 73, name: "Pawn Storm", fen: "r1bq1rk1/pp2ppbp/2np1np1/8/3NP3/2N1BP2/PPPQ2PP/R3KB1R w KQ - 0 9", objective: { type: "win" }, ai: 3, player: "w" },
  { id: 74, name: "Maroczy Bind", fen: "r1bqkb1r/pp2pppp/2np1n2/8/2P1P3/2N2N2/PP3PPP/R1BQKB1R b KQkq - 0 6", objective: { type: "win" }, ai: 3, player: "w" },
  { id: 75, name: "IQP Battle", fen: "r1bq1rk1/pp2bppp/2n2n2/3p4/3P4/2N1BN2/PP2BPPP/R2Q1RK1 w - - 0 10", objective: { type: "advantage", evalCp: 200 }, ai: 3, player: "w" },
  { id: 76, name: "Hedgehog", fen: "r1bq1rk1/1p2bppp/p1nppn2/8/3NP3/2N1B3/PPPQ1PPP/2KR1B1R w - - 0 10", objective: { type: "win" }, ai: 3, player: "w" },
  { id: 77, name: "Tactical Center", fen: "r2q1rk1/pp2bppp/2n1bn2/2ppp3/4P3/2PP1NP1/PP1N1PBP/R1BQ1RK1 w - - 0 9", objective: { type: "win" }, ai: 3, player: "w" },
  { id: 78, name: "Dragon Shell", fen: "r1bq1rk1/pp2ppbp/2np1np1/8/3NP3/2N1B3/PPPQ1PPP/2KR1B1R w - - 0 9", objective: { type: "win" }, ai: 4, player: "w" },
  { id: 79, name: "Najdorf", fen: "rnbqkb1r/1p2pppp/p2p1n2/8/3NP3/2N5/PPP2PPP/R1BQKB1R w KQkq - 0 6", objective: { type: "win" }, ai: 4, player: "w" },
  { id: 80, name: "Classical Mainline", fen: "r1bq1rk1/ppp1bppp/2n2n2/3pp3/3P4/2N1PN2/PP2BPPP/R1BQ1RK1 w - - 0 8", objective: { type: "win" }, ai: 4, player: "w" },
  { id: 81, name: "Endgame Squeeze", fen: "8/pp3pk1/2p3p1/3p4/3P4/2P2PP1/PP4K1/8 w - - 0 1", objective: { type: "win" }, ai: 3, player: "w" },
  { id: 82, name: "Rook and Pawns", fen: "8/5pkp/6p1/8/8/5PP1/5K1P/3R4 w - - 0 1", objective: { type: "win" }, ai: 3, player: "w" },
  { id: 83, name: "Minor Piece Endgame", fen: "8/pp3pkp/2n3p1/8/8/2N2PP1/PP4KP/8 w - - 0 1", objective: { type: "win" }, ai: 3, player: "w" },
  { id: 84, name: "Bishop vs Knight", fen: "8/pp3pkp/2b3p1/8/8/5NP1/PP3PKP/8 w - - 0 1", objective: { type: "advantage", evalCp: 200 }, ai: 3, player: "w" },
  { id: 85, name: "Queen Endgame", fen: "6k1/5ppp/8/8/8/8/5PPP/3Q2K1 w - - 0 1", objective: { type: "win" }, ai: 3, player: "w" },
  { id: 86, name: "Defensive Hold", fen: "r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 4 4", objective: { type: "win" }, ai: 4, player: "w" },
  { id: 87, name: "Counterplay", fen: "rnbq1rk1/ppp1bppp/4pn2/3p4/2PP4/2N1PN2/PP3PPP/R1BQKB1R w KQ - 0 6", objective: { type: "win" }, ai: 4, player: "w" },
  { id: 88, name: "Open c-File", fen: "2rq1rk1/pp2ppbp/2np1np1/8/3NP3/2N1BP2/PPPQ2PP/2KR3R w - - 0 10", objective: { type: "win" }, ai: 4, player: "w" },
  { id: 89, name: "Breakthrough", fen: "r2q1rk1/1pp1bppp/p1npbn2/4p3/4P3/1NN1BP2/PPPQB1PP/2KR3R w - - 0 10", objective: { type: "win" }, ai: 4, player: "w" },
  { id: 90, name: "Final Prep", fen: "r1bq1rk1/pp2ppbp/2np1np1/8/2PNP3/2N1B3/PP2BPPP/R2Q1RK1 w - - 0 9", objective: { type: "win" }, ai: 4, player: "w" },

  // 91-100: Milestone hard levels
  { id: 91, name: "Master Tactic", fen: "r2q1rk1/ppp2ppp/2n1bn2/2bpp3/4P3/2PP1N2/PP1NBPPP/R1BQ1RK1 w - - 0 8", objective: { type: "advantage", evalCp: 250 }, ai: 4, player: "w" },
  { id: 92, name: "Deep Defense", fen: "r1bq1rk1/ppp2ppp/2np1n2/2b1p3/2B1P3/2PP1N2/PP3PPP/RNBQ1RK1 w - - 0 7", objective: { type: "win" }, ai: 4, player: "w" },
  { id: 93, name: "Sharp Sicilian", fen: "r1bqkb1r/pp2pppp/2np1n2/8/3NP3/2N5/PPP2PPP/R1BQKB1R w KQkq - 2 6", objective: { type: "win" }, ai: 4, player: "w" },
  { id: 94, name: "Endgame Test", fen: "6k1/5ppp/8/8/8/5N2/5PPP/4R1K1 w - - 0 1", objective: { type: "win" }, ai: 2, player: "w" },
  { id: 95, name: "Material Race", fen: "r3k2r/ppp2ppp/2n5/3qp3/3P4/2P2N2/PP3PPP/R2QR1K1 w kq - 0 10", objective: { type: "advantage", evalCp: 300 }, ai: 4, player: "w" },
  { id: 96, name: "Pressure Cooker", fen: "2rq1rk1/pp2bppp/2n1pn2/3p4/3P4/2N1PN2/PPQ1BPPP/2RR2K1 w - - 0 12", objective: { type: "win" }, ai: 4, player: "w" },
  { id: 97, name: "Grand Finale Setup", fen: "r1bq1rk1/pp2bppp/2nppn2/8/3NP3/2N1B3/PPPQ1PPP/2KR1B1R w - - 0 9", objective: { type: "win" }, ai: 4, player: "w" },
  { id: 98, name: "Last Stand", fen: "r2q1rk1/pp2ppbp/2np1np1/8/2PNP3/2N1BP2/PP1Q2PP/R3KB1R w KQ - 0 10", objective: { type: "win" }, ai: 4, player: "w" },
  { id: 99, name: "Mittens Gate", fen: "r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQK2R w KQkq - 4 5", objective: { type: "win" }, ai: 4, player: "w" },
  { id: 100, name: "Cat Champion", fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", objective: { type: "win" }, ai: 4, player: "w" }
];


function getLevel(n) {
    if (n <= 100) return LEVELS[n - 1];
    return generateLevel(n);
}

/* ================= mount ================= */
export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"chess"), GAME_CSS);
    const { onExit = () => { } } = context;
    let state = null;

    const ANALYZE_DEPTH = 2;
    const CLS = {
        brilliant: { sym: "!!", c: "#0e9f9f", label: "Brilliant" },
        great: { sym: "!", c: "#3b82f6", label: "Great" },
        best: { sym: "\u2605", c: "#22c55e", label: "Best" },
        excellent: { sym: "\u2713", c: "#65a30d", label: "Excellent" },
        good: { sym: "\u2713", c: "#9aa3af", label: "Good" },
        book: { sym: "\u25a3", c: "#a78bfa", label: "Book" },
        inaccuracy: { sym: "?!", c: "#d4a017", label: "Inaccuracy" },
        mistake: { sym: "?", c: "#f97316", label: "Mistake" },
        miss: { sym: "\u2715", c: "#fb7185", label: "Miss" },
        blunder: { sym: "??", c: "#ef4444", label: "Blunder" },
    };

    let oppMode = "ai", eloIdx = 2;
    let U = [], LM = [], sel = -1, cursor = 52, kbd = false, flip = false;
    let hint = null, armed = null, cheatsOpen = false, aiFrozen = false;
    let aiTimer = 0, aiThinking = false, destroyed = false, seatKey = "";
    /* Show the guide every time the game is opened. */
    let helpOpen = true, paused = false;
    /* Pause-aware bot timer: keep the Date.now() due anchor and replay the
       remaining delay on resume so the bot never jumps ahead after a pause. */
    let pauseStart = 0, aiDue = 0, aiFn = null;

    // Campaign (100 handcrafted levels + endless 101+). Progress is versioned.
    let campaign = { version: 2, unlocked: 1 };
    let levelNum = 1;
    let currentLevel = null;
    let levelCleared = false;

    /* ---------- shell (UI kit) ---------- */
    const ui = createGameShell(root, {
      prefix: "cx",
      boardClass: "cx-panel",
      category: context.category || META.category,
      hud: { hiddenChips: ["turn", "round", "score", "best"] },
      info: [
        { raw: '<span class="gui-chip">Level <b data-level>1</b><span data-level-max>/100</span></span>' },
        { raw: '<span class="gui-chip"><i class="cx-dot w" data-turn-dot></i><b data-status>Ready</b></span>' },
        { raw: '<span class="gui-chip">Goal <b data-goal>Win</b></span>' },
        { raw: '<span class="gui-chip">Eval <b data-evalnum>0.0</b></span>' },
        { raw: '<span class="gui-chip cx-chip-last" data-last></span>' },
        { raw: '<span class="gui-chip cx-eloselect"><select data-elo title="Bot strength"></select></span>' },
      ],
      controls: [
        { label: "vs Bot", attrs: ' data-act="mode" title="Opponent type"' },
        { label: "Next", attrs: ' data-act="next" title="Next level (N)"' },
        { label: "Flip", attrs: ' data-act="flip" title="Flip board (F)"' },
        { label: "Undo", icon: "rotateCcw", attrs: ' data-act="undo" title="Undo (U)"' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          const main = mk("div", { class: "cx-main" }, board);
          const evalBar = mk("div", { class: "cx-eval", title: "Engine evaluation" }, main);
          mk("i", { "data-eval": "" }, evalBar);
          const wrap = mk("div", { class: "cx-bwrap" }, main);
          const svgEl = mk("svg", { "data-svg": "", viewBox: "0 0 528 528", role: "img", "aria-label": "Chess board" }, wrap);
          for (const ref of ["sq", "mk", "pc", "co"]) mk("g", { "data-g": ref, ...(ref === "mk" || ref === "co" ? { "pointer-events": "none" } : {}) }, svgEl);
          const side = mk("aside", { class: "cx-side" }, main);
          mk("div", { class: "cx-tray", "data-trayw": "" }, side);
          mk("div", { class: "cx-moves", "data-moves": "" }, side);
          mk("div", { class: "cx-tray", "data-trayb": "" }, side);
          return { svg: svgEl };
        },
      },
      overlays: {
        over: {
          title: '<span data-el="ovTtl"></span>',
          body: '<p data-el="ovWhy"></p>',
          note: "Press R to restart",
          primary: "Play again", primaryAction: "restart",
          actions: [{ label: "Exit", attrs: ' data-exit' }],
        },
        pause: { title: "Paused", primary: "Resume", primaryAction: "resume" },
        cheat: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "cheat-close",
          note: "Local games only",
          toggles: [{ key: "cheat", value: "freeze", label: "Freeze bot" }],
          cardActions: [
            { key: "cheat", value: "hint", label: "Best move hint" },
            { key: "cheat", value: "undo", label: "Undo move" },
            { key: "cheat", value: "skip", label: "Skip opponent turn" },
            { key: "cheat", value: "remove", label: "Remove enemy piece" },
            { key: "cheat", value: "promote", label: "Promote a pawn" },
          ],
        },
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Desktop", items: [
              "Play a cat bot or two players on one device. Click a piece, then a highlighted square to move it.",
              '<span class="gui-kbd">← ↑ → ↓</span> move the cursor, <span class="gui-kbd">Enter</span> select / place.',
              '<span class="gui-kbd">H</span> help · <span class="gui-kbd">C</span> cheats · <span class="gui-kbd">P</span> pause · <span class="gui-kbd">R</span> restart',
              '<span class="gui-kbd">U</span> undo · <span class="gui-kbd">F</span> flip board · <span class="gui-kbd">Esc</span> close',
            ] },
            { title: "Mobile", items: [
              "Tap a piece then a highlighted destination; tap again to deselect.",
              "Use the HUD buttons for Help, Cheats, Pause, Restart and Exit.",
            ] },
            { title: "Campaign", items: [
              "Campaign mode has 100 handcrafted levels (puzzles/positions) with clear objectives: mate, win, or reach an advantage.",
              "Each level sets the board position and bot strength. Clear the objective to unlock the next level.",
              "After level 100, endless generated levels continue (101+).",
              "Progress is saved in this browser (versioned campaign save).",
            ] },
            { title: "Rules", items: [
              "Pieces move by chess rules and cannot leave your king in check.",
              "Checkmate wins the game. Stalemate, insufficient material, the 50-move rule and threefold repetition are draws.",
              "Pawns promote to a queen on the back rank; castling and en passant are supported.",
              "Bots: Scaredy Cat (800), Angry Cat (1000), Mr. Grumpers (1200), Catspurrov (1400) and the mysterious Mittens.",
              "Every move is analysed and rated; its badge appears in the move list.",
              "Cheats: hint, undo, skip a turn, remove a piece, promote or freeze the bot.",
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
      },
    });

    const $ = (s) => root.querySelector(s);
    const gSq = $('[data-g="sq"]'), gMk = $('[data-g="mk"]'), gPc = $('[data-g="pc"]'), gCo = $('[data-g="co"]');
    const elStatus = $("[data-status]"), elTurnDot = $("[data-turn-dot]");
    const elEvalNum = $("[data-evalnum]"), elEval = $("[data-eval]");
    const elMoves = $("[data-moves]"), elTrayW = $("[data-trayw]"), elTrayB = $("[data-trayb]"), elLast = $("[data-last]");
    const elLevel = $("[data-level]"), elLevelMax = $("[data-level-max]"), elGoal = $("[data-goal]");
    const ov = {
        over: $('[data-ov="over"]'), pause: $('[data-ov="pause"]'),
        cheat: $('[data-ov="cheat"]'), help: $('[data-ov="help"]'),
    };
    const elOvTtl = $('[data-el="ovTtl"]'), elOvWhy = $('[data-el="ovWhy"]');
    const elOvPrimary = ov.over ? ov.over.querySelector('[data-act="restart"], [data-act="next-level"]') : null;
    const elFreeze = $('[data-cheat="freeze"]');
    const btnMode = $('[data-act="mode"]'), btnUndo = $('[data-act="undo"]'), btnCheat = $("[data-cheats]");
    const btnNext = $('[data-act="next"]');
    const selElo = $("[data-elo]"), svg = $("[data-svg]");

    selElo.innerHTML = CAT_BOTS.map((bot, i) =>
        '<option value="' + i + '">' + bot.elo + " · " + bot.name + "</option>").join("");
    selElo.value = String(eloIdx);
    root.tabIndex = 0;

    /* ---------- geometry / pieces ---------- */
    const M = 24, SQ = 60;
    const dxy = (i) => { const d = flip ? 63 - i : i; return [M + (d & 7) * SQ, M + (d >> 3) * SQ]; };
    const ctr = (i) => { const [x, y] = dxy(i); return [x + SQ / 2, y + SQ / 2]; };

    function buildStatic() {
        let sqs = "", cos = "";
        for (let dr = 0; dr < 8; dr++) {
            for (let dc = 0; dc < 8; dc++) {
                const i = flip ? 63 - (dr * 8 + dc) : dr * 8 + dc;
                const dark = (((i >> 3) + (i & 7)) & 1) === 1;
                sqs += '<rect x="' + (M + dc * SQ) + '" y="' + (M + dr * SQ) + '" width="' + SQ + '" height="' + SQ +
                    '" class="' + (dark ? "cx-sq-d" : "cx-sq-l") + '" data-i="' + i + '"/>';
            }
            const ri = flip ? 63 - dr * 8 : dr * 8;
            cos += '<text x="' + (M - 11) + '" y="' + (M + dr * SQ + SQ / 2 + 4) + '" class="cx-co">' + (8 - (ri >> 3)) + "</text>";
        }
        for (let dc = 0; dc < 8; dc++) {
            const fi = flip ? 63 - dc : dc;
            cos += '<text x="' + (M + dc * SQ + SQ / 2) + '" y="' + (M + 8 * SQ + 17) + '" class="cx-co">' + FILES[fi & 7] + "</text>";
        }
        gSq.innerHTML = sqs;
        gCo.innerHTML = cos;
    }

    function shapeParts(t, fill, strk, det) {
        const base = '<rect x="11" y="38.6" width="26" height="4.2" rx="1.6"/>';
        let s = '<g fill="' + fill + '" stroke="' + strk + '" stroke-width="1.6" stroke-linejoin="round">';
        if (t === "p")
            s += '<circle cx="24" cy="13.5" r="6"/><path d="M20 20.5h8l3.2 12H16.8z"/><path d="M14.5 32.5h19l2 6h-23z"/>';
        else if (t === "r")
            s += '<path d="M13 10h5v4h4v-4h4v4h4v-4h5v8l-3 3v12l3 3v2.5H13v-2.5l3-3V21l-3-3z"/>';
        else if (t === "n")
            s += '<path d="M13 38.5c0-7 2-11 7-15-1-1-2-2-2-4l-4 2c-1-2 0-4 2-6l6-6 1-4 3 3c7 1 11 7 11 14v16z"/>' +
                '<circle cx="19.6" cy="14.6" r="1.4" fill="' + det + '" stroke="none"/>';
        else if (t === "b")
            s += '<circle cx="24" cy="7.5" r="2.4"/><path d="M24 11.5c5.2 4 8.2 8.2 8.2 13 0 4.6-3.4 7.6-8.2 7.6s-8.2-3-8.2-7.6c0-4.8 3-9 8.2-13z"/>' +
                '<path d="M24 15.5l4.2 6" fill="none" stroke="' + det + '" stroke-width="2" stroke-linecap="round"/>' +
                '<path d="M16.5 32.5h15l1.8 6H14.7z"/>';
        else if (t === "q")
            s += '<path d="M10 17l5 13h18l5-13-7.5 6.5L24 12l-6.5 11.5z"/>' +
                '<circle cx="10" cy="14.4" r="2.3"/><circle cx="24" cy="9.4" r="2.3"/><circle cx="38" cy="14.4" r="2.3"/>' +
                '<path d="M15 30h18l2.2 8.5H12.8z"/>';
        else if (t === "k")
            s += '<path d="M22.4 4.5h3.2v4h4v3.2h-4v4h-3.2v-4h-4V8.5h4z"/>' +
                '<path d="M24 15.5c8 0 13 4.8 13 10.6 0 5.6-5 8.9-13 8.9s-13-3.3-13-8.9c0-5.8 5-10.6 13-10.6z"/>' +
                '<path d="M15 33.5h18l2.4 5H12.6z"/>';
        return s + base + "</g>";
    }

    function pieceSVG(p, i) {
        const white = p[0] === W;
        const fill = white ? "#fbfbf9" : "#39404d";
        const strk = white ? "#39404d" : "#e7e9ee";
        const [x, y] = dxy(i);
        return '<g data-i="' + i + '" transform="translate(' + (x + 4) + "," + (y + 2) + ') scale(1.0833)">' +
            shapeParts(p[1], fill, strk, strk) + "</g>";
    }

    function mini(p) {
        const white = p[0] === W;
        return '<svg viewBox="0 0 48 48" width="16" height="16" aria-hidden="true">' +
            shapeParts(p[1], white ? "#fbfbf9" : "#39404d", white ? "#39404d" : "#e7e9ee", white ? "#39404d" : "#e7e9ee") + "</svg>";
    }

    /* ---------- small helpers ---------- */
    const colorName = (c) => (c === W ? "White" : "Black");
    const refreshLM = () => { LM = state ? legalMoves(state.b, state.cast, state.ep, state.turn) : []; };
    const snapshot = () => { U.push(cloneState(state)); };
    const canPlayNow = () =>
        Boolean(state) && !state.over && !paused && !aiThinking &&
        (oppMode !== "ai" || state.turn === state.seats[0]);

    const campaignMode = () => oppMode === "ai";

    function overTexts() {
        const o = state.over;
        if (!o) return ["", ""];
        if (o.kind === "campaign") {
            return [o.win ? "Level cleared" : "Level failed", o.why || ""];
        }
        if (o.kind !== "mate") {
            const why = { stale: "Stalemate", material: "Insufficient material", fifty: "50-move rule", repeat: "Threefold repetition" }[o.kind] || "Draw";
            if (campaignMode()) return ["Level failed", why + " - objective not met"];
            return ["Draw", why];
        }
        if (campaignMode()) {
            const player = currentLevel ? (currentLevel.player || W) : state.seats[0];
            const win = o.win === player;
            return [win ? "Level cleared" : "Level failed", win ? "Checkmate - objective complete" : "Checkmate - try again"];
        }
        const ttl = oppMode === "ai"
            ? (o.win === state.seats[0] ? "You win" : CAT_BOTS[eloIdx].name + " wins")
            : colorName(o.win) + " wins";
        return [ttl, "Checkmate"];
    }

    function statusText() {
        if (!state) return "Ready";
        if (paused) return "Paused";
        if (state.over) { const [t, w] = overTexts(); return t + " - " + w; }
        if (armed) return armed === "remove" ? "Cheat: pick an enemy piece" : "Cheat: pick your pawn";
        if (aiThinking) return CAT_BOTS[eloIdx].name + " thinking...";
        const t = colorName(state.turn);
        return inChk(state.b, state.turn) ? t + " in check" : t + " to move";
    }

    function syncOrientation() {
        if (!state) return;
        const sk = state.seats.join("");
        if (sk !== seatKey) {
            seatKey = sk;
            flip = (oppMode === "ai" ? state.seats[0] : W) === B;
            buildStatic();
        }
    }

    /* ---------- render ---------- */
    const rectMk = (i, cls) => {
        const [x, y] = dxy(i);
        return '<rect x="' + x + '" y="' + y + '" width="' + SQ + '" height="' + SQ + '" class="' + cls + '"/>';
    };
    const dotMk = (i) => { const [x, y] = ctr(i); return '<circle cx="' + x + '" cy="' + y + '" r="9" class="cx-dot-mk"/>'; };
    const ringMk = (i) => { const [x, y] = ctr(i); return '<circle cx="' + x + '" cy="' + y + '" r="26" class="cx-ring"/>'; };

    function trayHTML(list, dotFill, adv) {
        let h = '<span class="cx-dotc" style="background:' + dotFill + '"></span>';
        h += list.length
            ? list.slice().sort((a, b) => VAL[b[1]] - VAL[a[1]]).map(mini).join("")
            : '<span>captured: none</span>';
        if (adv > 0) h += '<span class="cx-adv">+' + adv + "</span>";
        return h;
    }

    function mvCell(x) {
        if (!x) return "<span></span>";
        const c = CLS[x.cls];
        return '<span class="cx-mv">' + x.san +
            (c ? '<i class="cx-badge" style="color:' + c.c + '" title="' + c.label + '">' + c.sym + "</i>" : "") + "</span>";
    }

    function render() {
        if (destroyed) return;
        elStatus.textContent = statusText();
        elTurnDot.className = "cx-dot " + (state && state.turn === B ? "b" : "w");
        elLast.hidden = true;
        const modeLabel = btnMode.querySelector(".gui-btn-label");
        if (modeLabel) modeLabel.textContent = oppMode === "ai" ? "Campaign" : "2 Players";
        if (elLevel) elLevel.textContent = String(levelNum);
        if (elLevelMax) elLevelMax.textContent = levelNum > 100 ? "/∞" : "/100";
        if (elGoal) elGoal.textContent = campaignMode() && currentLevel ? objectiveText(currentLevel.objective) : "Free play";
        selElo.hidden = true; // campaign sets AI per level; free play has no bot
        selElo.value = String(eloIdx);
        elFreeze.hidden = oppMode !== "ai";
        elFreeze.classList.toggle("on", aiFrozen);
        const freezeEm = elFreeze.querySelector("em");
        if (freezeEm) freezeEm.textContent = aiFrozen ? "ON" : "OFF";
        btnUndo.disabled = !U.length || paused;
        if (btnNext) {
            const canNext = campaignMode() && levelCleared;
            btnNext.disabled = !canNext;
            btnNext.style.opacity = canNext ? "" : "0.55";
        }

        if (!state) {
            gMk.innerHTML = ""; gPc.innerHTML = "";
            elMoves.innerHTML = '<div class="cx-empty">No moves yet</div>';
            syncUI();
            return;
        }

        let mk = "";
        if (state.last) mk += rectMk(state.last.f, "cx-last") + rectMk(state.last.t, "cx-last");
        if (inChk(state.b, state.turn)) mk += rectMk(kingSq(state.b, state.turn), "cx-chk");
        if (sel >= 0) mk += rectMk(sel, "cx-sel");
        for (const m of LM)
            if (m.f === sel) mk += state.b[m.t] || m.flag === "ep" ? ringMk(m.t) : dotMk(m.t);
        if (hint) mk += rectMk(hint.f, "cx-hint") + rectMk(hint.t, "cx-hint");
        if (kbd) mk += rectMk(cursor, "cx-cursor");
        gMk.innerHTML = mk;

        let pc = "";
        for (let i = 0; i < 64; i++) if (state.b[i]) pc += pieceSVG(state.b[i], i);
        gPc.innerHTML = pc;

        const ev = state.eval || 0;
        const clamped = Math.max(-1500, Math.min(1500, ev));
        let pct = 50 + 50 * (2 / (1 + Math.exp(-clamped / 350)) - 1);
        if (state.over && state.over.kind === "mate") pct = state.over.win === W ? 100 : 0;
        pct = Math.max(2, Math.min(98, pct));
        elEval.style.height = pct + "%";
        elEval.style.bottom = flip ? "auto" : "0";
        elEval.style.top = flip ? "0" : "auto";
        elEvalNum.textContent = Math.abs(ev) > MATE - 500
            ? (ev > 0 ? "+M" : "-M")
            : (ev >= 0 ? "+" : "") + (ev / 100).toFixed(1);

        const sumV = (l) => l.reduce((a, p) => a + VAL[p[1]], 0);
        const diff = Math.round((sumV(state.capW) - sumV(state.capB)) / 100);
        elTrayW.innerHTML = trayHTML(state.capW, "#fbfbf9", Math.max(0, diff));
        elTrayB.innerHTML = trayHTML(state.capB, "#39404d", Math.max(0, -diff));

        let h = "";
        for (let i = 0; i < state.moves.length; i += 2)
            h += '<div class="cx-mr"><span>' + (i / 2 + 1) + ".</span>" +
                mvCell(state.moves[i]) + mvCell(state.moves[i + 1]) + "</div>";
        elMoves.innerHTML = h || '<div class="cx-empty">No moves yet</div>';
        elMoves.scrollTop = elMoves.scrollHeight;

        const lastMv = state.moves[state.moves.length - 1];
        if (lastMv && CLS[lastMv.cls]) {
            const c = CLS[lastMv.cls];
            elLast.hidden = false;
            elLast.innerHTML = '<i style="background:' + c.c + '"></i><span>' +
                Math.ceil(state.moves.length / 2) + (state.moves.length % 2 ? ". " : "... ") +
                lastMv.san + ' &middot; <b style="color:' + c.c + '">' + c.label + "</b></span>";
        } else elLast.innerHTML = "";

        if (state.over) {
            const [t, w] = overTexts();
            elOvTtl.textContent = t;
            elOvWhy.textContent = w;
            if (elOvPrimary) {
                const cleared = campaignMode() && levelCleared;
                elOvPrimary.dataset.act = cleared ? "next-level" : "restart";
                const lbl = elOvPrimary.querySelector(".gui-btn-label") || elOvPrimary;
                if (elOvPrimary.querySelector(".gui-btn-label")) elOvPrimary.querySelector(".gui-btn-label").textContent = cleared ? "Next level" : "Play again";
                else elOvPrimary.textContent = cleared ? "Next level" : "Play again";
            }
        }
        syncUI();
    }

    /* Overlays suppress each other: help > cheats > pause > result. HUD
       labels are updated on the label span so the icon is never destroyed. */
    function syncUI() {
        const resultOpen = Boolean(state && state.over);
        ov.help.hidden = !helpOpen;
        ov.cheat.hidden = !cheatsOpen || helpOpen;
        ov.pause.hidden = !paused || cheatsOpen || helpOpen;
        ov.over.hidden = !resultOpen || cheatsOpen || helpOpen || paused;
        elFreeze.hidden = oppMode !== "ai";
        btnCheat.classList.toggle("on", cheatsOpen);
        ui.setButton("pause", { label: paused ? "Resume" : "Pause" });
    }

    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatsOpen = false;
        render();
        if (!helpOpen) maybeAI();
    }

    function togglePause(on) {
        const next = typeof on === "boolean" ? on : !paused;
        if (next === paused) return;
        if (next) { helpOpen = false; cheatsOpen = false; }
        paused = next;
        if (paused) pauseTimers(); else resumeTimers();
        render();
    }

    function publish() {
        render();
    }

    /* ---------- game flow ---------- */
    function recomputeOver() {
        state.over = null;
        if (!LM.length)
            state.over = inChk(state.b, state.turn)
                ? { kind: "mate", win: opp(state.turn) }
                : { kind: "stale", win: null };
        else if (insufficient(state.b)) state.over = { kind: "material", win: null };
        else if (state.half >= 100) state.over = { kind: "fifty", win: null };
        else {
            const k = state.keys[state.keys.length - 1];
            let n = 0;
            for (const q of state.keys) if (q === k) n++;
            if (n >= 3) state.over = { kind: "repeat", win: null };
        }
    }

    function markLevelCleared() {
        if (!campaignMode() || levelCleared) return;
        levelCleared = true;
        const next = Math.max(campaign.unlocked || 1, levelNum + 1);
        campaign.unlocked = Math.min(1000000, next);
        saveCampaign(campaign);
    }

    function evaluateObjective() {
        if (!state || !campaignMode() || !currentLevel) return;
        const player = currentLevel.player || W;
        // Advantage objective can complete mid-game.
        if (!state.over && currentLevel.objective && currentLevel.objective.type === "advantage") {
            const ev = materialEval(state.b);
            const playerAdv = player === W ? ev : -ev;
            if (playerAdv >= (currentLevel.objective.evalCp || 300)) {
                state.over = { kind: "campaign", win: true, why: "Advantage target reached" };
                markLevelCleared();
                return;
            }
        }
        if (!state.over) return;
        // If game ended, decide clear/fail for campaign.
        if (state.over.kind === "mate") {
            if (state.over.win === player) {
                // mate-in-N: accept mate (terima sementara) but note in text
                const obj = currentLevel.objective || { type: "win" };
                if (obj.type === "mate" && obj.in) {
                    const playerMoves = Math.ceil(state.moves.length / 2);
                    if (playerMoves <= obj.in) {
                        state.over = { kind: "campaign", win: true, why: "Mate in " + playerMoves + " (target " + obj.in + ")" };
                    } else {
                        state.over = { kind: "campaign", win: true, why: "Checkmate in " + playerMoves + " (target was " + obj.in + ")" };
                    }
                } else {
                    state.over = { kind: "campaign", win: true, why: "Checkmate - objective complete" };
                }
                markLevelCleared();
            } else {
                state.over = { kind: "campaign", win: false, why: "You were checkmated" };
            }
            return;
        }
        // Draws/fifty/repeat/material/stalemate => fail campaign objective
        const why = { stale: "Stalemate", material: "Insufficient material", fifty: "50-move rule", repeat: "Threefold repetition" }[state.over.kind] || "Draw";
        state.over = { kind: "campaign", win: false, why: why + " - objective not met" };
    }

    function doMove(m) {
        if (!state || state.over) return;
        const mover = state.turn, p = state.b[m.f];
        const legal = LM;
        const scores = analyzeScores(state, ANALYZE_DEPTH, legal, true);
        const { cls, ev } = classifyMove(state, m, legal, scores);
        const dis = sanDis(m, p, legal, state.b);
        snapshot();
        const cap = applyM(state, m);
        if (cap) (mover === W ? state.capW : state.capB).push(cap);
        state.last = { f: m.f, t: m.t };
        state.half = cap || p[1] === "p" ? 0 : state.half + 1;
        state.turn = opp(mover);
        refreshLM();
        const chk = inChk(state.b, state.turn);
        const mate = !LM.length && chk;
        state.moves.push({ f: m.f, t: m.t, san: notate(m, p, cap, chk, mate, dis), cls });
        state.eval = ev;
        state.keys.push(posKey(state));
        recomputeOver();
        evaluateObjective();
        sel = -1; hint = null; armed = null;
        publish();
        maybeAI();
    }

    /* ---------- pause-aware bot timer ---------- */
    function clearAITimer() {
        if (aiTimer) clearTimeout(aiTimer);
        aiTimer = 0; aiFn = null; aiDue = 0;
    }
    function runAITimer() {
        aiTimer = 0;
        const fn = aiFn; aiFn = null; aiDue = 0;
        if (!paused && !destroyed && fn) fn();
    }
    function armAITimer(fn, ms) {
        clearAITimer();
        aiFn = fn;
        aiDue = Date.now() + ms;
        if (paused) return;
        aiTimer = setTimeout(runAITimer, ms);
    }
    function pauseTimers() {
        pauseStart = Date.now();
        if (aiTimer) { clearTimeout(aiTimer); aiTimer = 0; }
    }
    function resumeTimers() {
        if (pauseStart) {
            if (aiDue) aiDue += Date.now() - pauseStart;
            pauseStart = 0;
        }
        if (aiFn && !aiTimer && !destroyed)
            aiTimer = setTimeout(runAITimer, Math.max(0, aiDue - Date.now()));
    }

    function maybeAI() {
        if (destroyed || paused || helpOpen || oppMode !== "ai" || !state || state.over || aiFrozen) return;
        if (state.turn === state.seats[1]) scheduleAI();
    }

    function scheduleAI() {
        aiThinking = true;
        render();
        armAITimer(() => {
            if (destroyed || !state || state.over || oppMode !== "ai" ||
                helpOpen || aiFrozen || state.turn !== state.seats[1]) {
                aiThinking = false;
                render();
                return;
            }
            const m = catPick(state, CAT_BOTS[eloIdx]);
            aiThinking = false;
            if (m) doMove(m);
            else render();
        }, 420);
    }

    function loadCampaignLevel(n) {
        levelNum = Math.max(1, Math.floor(n || 1));
        currentLevel = getLevel(levelNum);
        levelCleared = false;
        eloIdx = Math.max(0, Math.min(CAT_BOTS.length - 1, currentLevel.ai ?? 2));
        state = stateFromLevel(currentLevel);
        state.keys = [posKey(state)];
        U = []; sel = -1; hint = null; armed = null; kbd = false;
        seatKey = "";
        syncOrientation();
        refreshLM();
        // if the loaded position is already over (shouldn't happen), compute.
        recomputeOver();
        evaluateObjective();
        publish();
        maybeAI();
    }

    function newGame() {
        paused = false; pauseStart = 0;
        clearAITimer();
        aiThinking = false;
        if (campaignMode()) {
            loadCampaignLevel(levelNum);
            return;
        }
        currentLevel = null;
        levelCleared = false;
        state = initState();
        state.seats = [W, B];
        state.keys = [posKey(state)];
        U = []; sel = -1; hint = null; armed = null; kbd = false;
        seatKey = "";
        syncOrientation();
        refreshLM();
        publish();
        maybeAI();
    }

    function undo() {
        if (!U.length || !state) return;
        clearAITimer();
        aiThinking = false;
        let s = U.pop();
        /* Snapshots are taken for every move. Against the bot, step back over
           its replies so the player always gets their own last move undone,
           no matter which colour they are playing. */
        if (oppMode === "ai") while (s.turn !== state.seats[0] && U.length) s = U.pop();
        state = s;
        sel = -1; hint = null; armed = null;
        levelCleared = false;
        refreshLM();
        evaluateObjective();
        publish();
        maybeAI();
    }

    function applyAction(action) {
        if (!action || typeof action !== "object") return;
        if (action.type === "new") { newGame(); return; }
        if (action.type !== "move" || !state || state.over) return;
        if (oppMode === "ai" && state.turn !== state.seats[0]) return;
        const f = action.f | 0, t = action.t | 0;
        const m = LM.find((x) => x.f === f && x.t === t);
        if (m) doMove(m);
    }

    function submitAction(action) {
        applyAction(action);
    }

    /* ---------- cheats (local only) ---------- */
    function cheatHint() {
        if (!state || state.over || !LM.length) return;
        const sc = analyzeScores(state, 3, LM, true);
        hint = { f: sc[0].m.f, t: sc[0].m.t };
        render();
    }

    function cheatSkip() {
        if (!state || state.over) return;
        snapshot();
        clearAITimer();
        aiThinking = false;
        state.turn = opp(state.turn);
        state.ep = -1;
        state.keys.push(posKey(state));
        refreshLM();
        recomputeOver();
        evaluateObjective();
        publish();
        maybeAI();
    }

    function targetCheat(i) {
        const p = state.b[i];
        if (armed === "remove" && p && p[0] !== state.turn && p[1] !== "k") {
            snapshot();
            state.b[i] = null;
        } else if (armed === "promote" && p && p[0] === state.turn && p[1] === "p") {
            snapshot();
            state.b[i] = p[0] + "q";
        } else return false;
        state.keys.push(posKey(state));
        armed = null;
        refreshLM();
        recomputeOver();
        evaluateObjective();
        publish();
        return true;
    }

    function handleCheat(kind) {
        if (!state) return;
        if (kind === "close") { cheatsOpen = false; render(); return; }
        if (kind === "hint") { cheatsOpen = false; cheatHint(); return; }
        if (kind === "undo") { cheatsOpen = false; undo(); return; }
        if (kind === "skip") { cheatsOpen = false; cheatSkip(); return; }
        if (kind === "remove" || kind === "promote") {
            if (state.over) return;
            armed = kind;
            cheatsOpen = false;
            render();
            return;
        }
        if (kind === "freeze") {
            if (oppMode !== "ai") return;
            aiFrozen = !aiFrozen;
            if (aiFrozen) {
                clearAITimer();
                aiThinking = false;
            } else maybeAI();
            render();
        }
    }

    /* ---------- input ---------- */
    function onSq(i) {
        if (!state || state.over) return;
        if (armed) {
            if (!targetCheat(i)) { armed = null; render(); }
            return;
        }
        if (!canPlayNow()) return;
        if (sel >= 0) {
            const m = LM.find((x) => x.f === sel && x.t === i);
            if (m) { submitAction({ type: "move", f: m.f, t: m.t }); return; }
        }
        const p = state.b[i];
        sel = p && p[0] === state.turn ? (sel === i ? -1 : i) : -1;
        render();
    }

    function handleClick(event) {
        const t = event.target;
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-help]")) { toggleHelp(); root.focus({ preventScroll: true }); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); root.focus({ preventScroll: true }); return; }
        if (t.closest("[data-cheats]")) {
            cheatsOpen = !cheatsOpen;
            if (cheatsOpen) helpOpen = false;
            render();
            root.focus({ preventScroll: true }); return;
        }
        if (t.closest("[data-cheat-close]")) { cheatsOpen = false; render(); root.focus({ preventScroll: true }); return; }
        const ch = t.closest("[data-cheat]");
        if (ch) { handleCheat(ch.dataset.cheat); return; }
        if (t.closest("[data-pause]")) { togglePause(); root.focus({ preventScroll: true }); return; }
        if (t.closest("[data-resume]")) { togglePause(false); root.focus({ preventScroll: true }); return; }
        if (t.closest("[data-restart]")) { submitAction({ type: "new" }); root.focus({ preventScroll: true }); return; }
        const btn = t.closest("[data-act]");
        if (btn) {
            const a = btn.dataset.act;
            if (a === "new" || a === "restart") submitAction({ type: "new" });
            else if (a === "next" || a === "next-level") {
                if (campaignMode()) {
                    const next = Math.max(1, levelNum + 1);
                    // allow next if cleared or if already unlocked
                    if (levelCleared || next <= (campaign.unlocked || 1)) { levelNum = next; newGame(); }
                }
            }
            else if (a === "undo") undo();
            else if (a === "flip") { flip = !flip; buildStatic(); render(); }
            else if (a === "mode") {
                oppMode = oppMode === "ai" ? "2p" : "ai";
                aiFrozen = false;
                if (oppMode === "ai") {
                    // return to campaign; keep levelNum
                } else {
                    // free play
                }
                newGame();
            }
            root.focus({ preventScroll: true });
            return;
        }
        if (helpOpen || cheatsOpen || paused) return;
        const sq = t.closest("[data-i]");
        if (sq) {
            kbd = false;
            onSq(parseInt(sq.dataset.i, 10));
            root.focus({ preventScroll: true });
        }
    }

    function handleChange(event) {
        if (event.target === selElo) {
            eloIdx = Math.max(0, Math.min(CAT_BOTS.length - 1, parseInt(selElo.value, 10) || 0));
            render();
        }
    }

    function handleKey(event) {
        if (destroyed) return;
        const tag = event.target.tagName;
        if (tag === "SELECT" || tag === "INPUT" || tag === "TEXTAREA") return;
        const k = event.key, code = event.code || "";
        if ((k === "Enter" || k === " ") && tag === "BUTTON") return;
        const hit = (letter) => code === "Key" + letter || k === letter.toLowerCase() || k === letter.toUpperCase();
        /* priority: help -> cheats -> pause -> escape -> restart -> game actions */
        if (hit("H") || k === "?") {
            if (!event.repeat) toggleHelp();
        } else if (hit("C")) {
            if (!event.repeat && !helpOpen) {
                cheatsOpen = !cheatsOpen;
                if (cheatsOpen) helpOpen = false;
                render();
            }
        } else if (hit("P")) {
            if (!event.repeat && !helpOpen && !cheatsOpen) togglePause();
        } else if (k === "Escape") {
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) { cheatsOpen = false; render(); }
            else if (paused) togglePause(false);
            else if (armed) { armed = null; render(); }
            else if (sel >= 0) { sel = -1; render(); }
        } else if (hit("R")) {
            if (!event.repeat && !helpOpen && !cheatsOpen) submitAction({ type: "new" });
        } else if (helpOpen || cheatsOpen || paused) {
            /* overlay open: swallow remaining game keys */
        } else if (k === "ArrowUp" || k === "ArrowDown" || k === "ArrowLeft" || k === "ArrowRight") {
            let d = flip ? 63 - cursor : cursor;
            let r = d >> 3, c = d & 7;
            if (k === "ArrowUp") r = Math.max(0, r - 1);
            else if (k === "ArrowDown") r = Math.min(7, r + 1);
            else if (k === "ArrowLeft") c = Math.max(0, c - 1);
            else c = Math.min(7, c + 1);
            d = r * 8 + c;
            cursor = flip ? 63 - d : d;
            kbd = true;
            render();
        } else if (k === "Enter" || k === " ") {
            kbd = true;
            onSq(cursor);
        } else if (hit("U")) {
            undo();
        } else if (hit("N")) {
            if (campaignMode() && (levelCleared || levelNum < (campaign.unlocked || 1))) {
                levelNum = Math.max(1, levelNum + 1);
                newGame();
            } else {
                submitAction({ type: "new" });
            }
        } else if (hit("F")) {
            flip = !flip; buildStatic(); render();
        } else return;
        event.preventDefault();
    }

    function handleCtx(event) {
        event.preventDefault();
        sel = -1;
        armed = null;
        render();
    }

    root.addEventListener("click", handleClick);
    root.addEventListener("change", handleChange);
    root.addEventListener("keydown", handleKey);
    svg.addEventListener("contextmenu", handleCtx);

    /* ---------- boot ---------- */
    resetLegacyProgress();
    campaign = loadCampaign();
    levelNum = Math.max(1, Math.min(campaign.unlocked || 1, 101));
    if (levelNum > 100) levelNum = 101; // resume endless at 101 if past 100
    // If player hasn't cleared 100, resume at unlocked level.
    if ((campaign.unlocked || 1) <= 100) levelNum = Math.max(1, campaign.unlocked || 1);
    buildStatic();
    newGame();
    root.focus({ preventScroll: true });

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"chess"));
            destroyed = true;
            clearAITimer();
            root.removeEventListener("click", handleClick);
            root.removeEventListener("change", handleChange);
            root.removeEventListener("keydown", handleKey);
            svg.removeEventListener("contextmenu", handleCtx);
            root.replaceChildren();
        },
    };
}

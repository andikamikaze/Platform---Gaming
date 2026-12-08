/* ==== GAME: checkers.js ==== */

/*
 * American checkers — template-compliant module.
 * META is read by tools/build-games-manifest.mjs (id must match filename).
 * After editing: node tools/build-games-manifest.mjs
 */

import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- checkers (.ck-) ---- */
.game-app[data-ck].game-fill{display:flex;flex-direction:column;gap:10px;width:100%;max-width:620px;margin:0 auto;min-height:0}
.game-app[data-ck] > .ck-panel[data-board]{position:relative;display:flex;align-items:center;justify-content:center;flex:1 1 auto;min-width:0;min-height:0;width:100%;padding:8px;border:1px solid var(--gui-line);border-radius:14px;background:var(--gui-surface-soft);overflow:hidden}
.game-app[data-ck] > .ck-panel[data-board]:has(.gui-board-top){padding-top:60px}
.game-app[data-ck] > .ck-panel[data-board]:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px)}
.ck .ck-board{display:flex;align-items:center;justify-content:center;width:100%;height:100%;min-width:0;min-height:0}
.ck .ck-board > svg{display:block;width:auto;height:100%;max-width:100%;max-height:100%;aspect-ratio:1/1;touch-action:manipulation;user-select:none;-webkit-user-select:none}
.ck .sq-l{fill:#f2dfbd}
.ck .sq-d{fill:#78936f}
.ck .coord{fill:var(--gui-muted);font:600 13px/1 ui-monospace,SFMono-Regular,Menlo,monospace;text-anchor:middle;pointer-events:none}
.ck .ck-piece{cursor:default}
.ck .ck-piece.can{cursor:pointer}
.ck .ck-disc{filter:drop-shadow(0 2px 2px rgba(0,0,0,.35));transition:filter .12s}
.ck .ck-piece.can:hover .ck-disc{filter:drop-shadow(0 2px 4px rgba(0,0,0,.5)) brightness(1.12)}
.ck .hl-dot{fill:var(--gui-accent);opacity:.8;pointer-events:none}
.ck .hl-cur{fill:none;stroke:var(--gui-accent);stroke-width:2.5;pointer-events:none}
.ck .hl-last{fill:none;stroke:var(--gui-amber);stroke-width:2.5;opacity:.8;pointer-events:none}
.ck .hl-sel{fill:none;stroke:var(--gui-accent);stroke-width:3;pointer-events:none}
.ck .hl-forced{fill:none;stroke:var(--gui-amber);stroke-width:3;pointer-events:none}
.ck .hl-cap{fill:none;stroke:var(--gui-red);stroke-width:3;pointer-events:none}
.ck .hl-x{fill:none;stroke:var(--gui-red);stroke-width:3;stroke-dasharray:5 4;pointer-events:none}
.ck .ck-dot{display:inline-block;flex:none;width:8px;height:8px;border-radius:50%;background:var(--gui-muted)}
.ck .ck-dot.r{background:#e05555}
.ck .ck-dot.b{background:#2f333c;box-shadow:inset 0 0 0 1px rgba(255,255,255,.25)}
.ck .ck-sep{color:var(--gui-muted)}
.ck .ck-eloselect select{max-width:138px;padding:3px 6px;border:1px solid var(--gui-line);border-radius:7px;background:var(--gui-surface);color:var(--gui-ink);font:inherit}
.ck .ck-win{color:var(--gui-green)}
.ck .ck-lose{color:var(--gui-red)}
@media (max-width:640px){
  .game-app[data-ck].game-fill{gap:8px;max-width:100%}
  .game-app[data-ck] > .ck-panel[data-board]{padding:4px;border-radius:10px}
  .game-app[data-ck] > .ck-panel[data-board]:has(.gui-board-top){padding-top:72px}
  .game-app[data-ck] > .ck-panel[data-board]:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px)}
  .ck .coord{font-size:11px}
}
`;


export const META = {
    id: "checkers",
    name: "Checkers",
    category: "board",
    catLabel: "Board",
    desc: "American checkers: forced jumps, multi-jumps, kings. Elo bots or online rooms.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="24" cy="28" r="12"/><circle cx="24" cy="28" r="6.5"/><path d="M16 13l2-7 4 4.5 2-7.5 2 7.5 4-4.5 2 7z"/></svg>',
    bg: ["#fee2e2", "#fecaca"],
};

export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"checkers"), GAME_CSS);
    const { mode = "ai", room = null, playerName = "Player", onExit = () => { } } = context;
    const online = mode === "room" && Boolean(room);
    const playerIndex = online && !room.isHost ? 1 : 0;
    let roomData = room?.room || null;
    let state = null;

    /* ================= engine (pure) ================= */
    const RD = "r", BK = "b", FILES = "abcdefgh";
    const DIRS4 = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
    const DIRS_R = [[-1, -1], [-1, 1]];
    const DIRS_B = [[1, -1], [1, 1]];
    const colOf = (p) => p.toLowerCase();
    const isK = (p) => p === "R" || p === "B";
    const opp = (c) => (c === RD ? BK : RD);
    const dirsFor = (p) => (isK(p) ? DIRS4 : p === "r" ? DIRS_R : DIRS_B);
    const colorName = (c) => (c === RD ? "Red" : "Black");
    const ABORT = {};

    function initState(colors, turn) {
        const b = new Array(64).fill(null);
        for (let r = 0; r < 8; r++)
            for (let c = 0; c < 8; c++) {
                if ((r + c) % 2 !== 1) continue;
                if (r < 3) b[r * 8 + c] = "b";
                else if (r > 4) b[r * 8 + c] = "r";
            }
        return { b, turn, chain: -1, last: null, capR: 0, capB: 0, colors, quiet: 0, result: null };
    }

    function jumpsFor(b, i) {
        const p = b[i];
        if (!p) return [];
        const r = i >> 3, c = i & 7, out = [];
        for (const d of dirsFor(p)) {
            const mr = r + d[0], mc = c + d[1];
            const lr = r + 2 * d[0], lc = c + 2 * d[1];
            if (lr < 0 || lr > 7 || lc < 0 || lc > 7) continue;
            const mid = b[mr * 8 + mc];
            if (mid && colOf(mid) !== colOf(p) && !b[lr * 8 + lc])
                out.push({ f: i, t: lr * 8 + lc, mid: mr * 8 + mc });
        }
        return out;
    }

    function stepsFor(b, i) {
        const p = b[i];
        if (!p) return [];
        const r = i >> 3, c = i & 7, out = [];
        for (const d of dirsFor(p)) {
            const rr = r + d[0], cc = c + d[1];
            if (rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && !b[rr * 8 + cc])
                out.push({ f: i, t: rr * 8 + cc });
        }
        return out;
    }

    /* Single-step legal moves for the side to move (chain-aware, forced jumps). */
    function movesFor(st) {
        if (st.chain >= 0) {
            const js = jumpsFor(st.b, st.chain);
            return { type: "jump", list: js, forced: js.length ? [st.chain] : [] };
        }
        const jumps = [], steps = [], forced = [];
        for (let i = 0; i < 64; i++) {
            const p = st.b[i];
            if (!p || colOf(p) !== st.turn) continue;
            const j = jumpsFor(st.b, i);
            if (j.length) { jumps.push(...j); forced.push(i); }
            else steps.push(...stepsFor(st.b, i));
        }
        return jumps.length
            ? { type: "jump", list: jumps, forced }
            : { type: "step", list: steps, forced: [] };
    }

    function applyJumpB(b, j) {
        const p = b[j.f];
        b[j.f] = null;
        b[j.mid] = null;
        const r = j.t >> 3;
        const crowned = !isK(p) && (p === "r" ? r === 0 : r === 7);
        b[j.t] = crowned ? p.toUpperCase() : p;
        return crowned;
    }

    function applyStepB(b, m) {
        const p = b[m.f];
        b[m.f] = null;
        const r = m.t >> 3;
        const crowned = !isK(p) && (p === "r" ? r === 0 : r === 7);
        b[m.t] = crowned ? p.toUpperCase() : p;
        return crowned;
    }

    /* Full-turn sequences (whole jump chains) — used by the search. */
    function turnMoves(b, color) {
        const out = [];
        let anyJump = false;
        const expand = (bb, i, path) => {
            const js = jumpsFor(bb, i);
            if (!js.length) { if (path.length) out.push({ steps: path }); return; }
            for (const j of js) {
                const b2 = bb.slice();
                const crowned = applyJumpB(b2, j);
                const p2 = path.concat([j]);
                if (crowned) out.push({ steps: p2 });
                else expand(b2, j.t, p2);
            }
        };
        for (let i = 0; i < 64; i++) {
            const p = b[i];
            if (!p || colOf(p) !== color) continue;
            if (jumpsFor(b, i).length) { anyJump = true; expand(b, i, []); }
        }
        if (anyJump) return { type: "jump", list: out };
        const ss = [];
        for (let i = 0; i < 64; i++) {
            const p = b[i];
            if (!p || colOf(p) !== color) continue;
            for (const m of stepsFor(b, i)) ss.push({ steps: [m] });
        }
        return { type: "step", list: ss };
    }

    function applyFull(b, mv) {
        for (const s of mv.steps) {
            if (s.mid !== undefined) b[s.mid] = null;
            applyStepB(b, s);
        }
    }

    function evalBoard(b, color) {
        let s = 0;
        for (let i = 0; i < 64; i++) {
            const p = b[i];
            if (!p) continue;
            const c = colOf(p), r = i >> 3, cc = i & 7;
            let v;
            if (isK(p)) v = 170 + (3.5 - Math.abs(cc - 3.5)) * 2;
            else {
                v = 100 + (c === RD ? 7 - r : r) * 4 + (3.5 - Math.abs(cc - 3.5)) * 3;
                if ((c === RD && r === 7) || (c === BK && r === 0)) v += 6;
                if (cc === 0 || cc === 7) v += 2;
            }
            s += c === color ? v : -v;
        }
        return s;
    }

    function orderMoves(b, mv) {
        const score = (m) => {
            const last = m.steps[m.steps.length - 1];
            const p = b[m.steps[0].f];
            const r = last.t >> 3;
            const crown = !isK(p) && (p === "r" ? r === 0 : r === 7);
            return m.steps.length * 10 + (crown ? 6 : 0);
        };
        mv.list.sort((a, z) => score(z) - score(a));
    }

    function negamax(b, color, depth, alpha, beta, ctx) {
        ctx.n++;
        if ((ctx.n & 255) === 0 && (ctx.now ? ctx.now() : performance.now()) > ctx.deadline) throw ABORT;
        const mv = turnMoves(b, color);
        if (!mv.list.length) return -(100000 + depth);
        if (depth <= 0) return evalBoard(b, color);
        orderMoves(b, mv);
        let best = -Infinity;
        for (const m of mv.list) {
            const b2 = b.slice();
            applyFull(b2, m);
            const s = -negamax(b2, opp(color), depth - 1, -beta, -alpha, ctx);
            if (s > best) best = s;
            if (best > alpha) alpha = best;
            if (alpha >= beta) break;
        }
        return best;
    }

    /* Elo presets: search depth + evaluation noise + random-blunder rate + time budget. */
    const ELOS = {
        800: { depth: 1, noise: 150, rand: 0.35, ms: 60 },
        1200: { depth: 2, noise: 70, rand: 0.12, ms: 120 },
        1600: { depth: 4, noise: 25, rand: 0.02, ms: 300 },
        2000: { depth: 6, noise: 8, rand: 0, ms: 600 },
        2400: { depth: 9, noise: 0, rand: 0, ms: 1000 },
    };

    function chooseBotMove(b, color, cfg, now = performance.now) {
        const mv = turnMoves(b, color);
        if (!mv.list.length) return null;
        if (mv.list.length === 1) return mv.list[0];
        if (cfg.rand && Math.random() < cfg.rand)
            return mv.list[(Math.random() * mv.list.length) | 0];
        orderMoves(b, mv);
        const ctx = { n: 0, deadline: now() + cfg.ms, now };
        let pick = mv.list[0];
        for (let d = 1; d <= cfg.depth; d++) {
            try {
                let best = -Infinity, cur = null;
                for (const m of mv.list) {
                    const b2 = b.slice();
                    applyFull(b2, m);
                    let s = -negamax(b2, opp(color), d - 1, -1e9, 1e9, ctx);
                    s += (Math.random() * 2 - 1) * cfg.noise;
                    if (s > best) { best = s; cur = m; }
                }
                if (cur) {
                    pick = cur;
                    mv.list = [pick].concat(mv.list.filter((m) => m !== pick));
                }
            } catch (e) {
                if (e === ABORT) break;
                throw e;
            }
        }
        return pick;
    }


    /* ================= campaign (100 handcrafted + endless 101+) ================= */
    const CAMPAIGN_KEY = "checkersCampaign_v1";
    const LEGACY_KEYS = ["checkersBest","checkersProgress","checkersCampaign"];
    const MAX_PREDEFINED = 100;

const LEVELS = [
  {"id":1,"name":"First Jump","board":"............................b........r..........................","turn":"r","objective":{"type":"win"},"ai":{"depth":1,"noise":180,"rand":0.45,"ms":40}},
  {"id":2,"name":"Two Steps","board":"..........................b........b........r...................","turn":"r","objective":{"type":"win"},"ai":{"depth":1,"noise":170,"rand":0.4,"ms":40}},
  {"id":3,"name":"Pick a Jump","board":".....................................b.b......r.................","turn":"r","objective":{"type":"win"},"ai":{"depth":1,"noise":160,"rand":0.35,"ms":50}},
  {"id":4,"name":"Corner Trap","board":".................................b........r........b............","turn":"r","objective":{"type":"win"},"ai":{"depth":1,"noise":160,"rand":0.35,"ms":50}},
  {"id":5,"name":"Crown Me","board":"..........b......r..............................................","turn":"r","objective":{"type":"win"},"ai":{"depth":1,"noise":150,"rand":0.3,"ms":50}},
  {"id":6,"name":"Double Jump","board":"............................b...............b........r..........","turn":"r","objective":{"type":"win"},"ai":{"depth":1,"noise":150,"rand":0.3,"ms":50}},
  {"id":7,"name":"No Way Out","board":".................r...............b......r.......................","turn":"r","objective":{"type":"win"},"ai":{"depth":1,"noise":150,"rand":0.25,"ms":60}},
  {"id":8,"name":"Clean Up","board":".....................b........r......b........r.................","turn":"r","objective":{"type":"capture","count":2},"ai":{"depth":1,"noise":140,"rand":0.25,"ms":60}},
  {"id":9,"name":"Outnumbered","board":"..........................b...............r......r..............","turn":"r","objective":{"type":"win"},"ai":{"depth":1,"noise":140,"rand":0.25,"ms":60}},
  {"id":10,"name":"King Race","board":".b........................................................r.....","turn":"r","objective":{"type":"win"},"ai":{"depth":1,"noise":130,"rand":0.2,"ms":60}},
  {"id":11,"name":"Side Step","board":"...................b........b...............r......r............","turn":"r","objective":{"type":"win"},"ai":{"depth":1,"noise":130,"rand":0.22,"ms":70}},
  {"id":12,"name":"The Fork","board":".....................b........b...............r......r..........","turn":"r","objective":{"type":"win"},"ai":{"depth":1,"noise":125,"rand":0.2,"ms":70}},
  {"id":13,"name":"Back Row","board":"..........b...............b......................r........r.....","turn":"r","objective":{"type":"win"},"ai":{"depth":1,"noise":120,"rand":0.2,"ms":80}},
  {"id":14,"name":"Lure","board":"..............b......b...............r......r...................","turn":"r","objective":{"type":"win"},"ai":{"depth":2,"noise":120,"rand":0.18,"ms":80}},
  {"id":15,"name":"Bridge","board":".....b........b........b...............r......r......r..........","turn":"r","objective":{"type":"win"},"ai":{"depth":2,"noise":110,"rand":0.16,"ms":90}},
  {"id":16,"name":"Edge Pressure","board":".................b...............b...............r......r.......","turn":"r","objective":{"type":"win"},"ai":{"depth":2,"noise":110,"rand":0.16,"ms":90}},
  {"id":17,"name":"Double Threat","board":"............b......b...............b........r...............r...","turn":"r","objective":{"type":"capture","count":2},"ai":{"depth":2,"noise":100,"rand":0.14,"ms":100}},
  {"id":18,"name":"Safe Crown","board":"...b......b...............r......................r..............","turn":"r","objective":{"type":"win"},"ai":{"depth":2,"noise":100,"rand":0.14,"ms":100}},
  {"id":19,"name":"Center Hold","board":"............b......b.b.............r........r.r.................","turn":"r","objective":{"type":"win"},"ai":{"depth":2,"noise":95,"rand":0.12,"ms":100}},
  {"id":20,"name":"Trade Up","board":"..........b...............b.b...............r......r.r..........","turn":"r","objective":{"type":"win"},"ai":{"depth":2,"noise":90,"rand":0.12,"ms":110}},
  {"id":21,"name":"Sneak Attack","board":".......b......b....b...............r......r...............r.....","turn":"r","objective":{"type":"win"},"ai":{"depth":2,"noise":90,"rand":0.12,"ms":110}},
  {"id":22,"name":"Pinch","board":".....b........b......b...............r......r...............r...","turn":"r","objective":{"type":"win"},"ai":{"depth":2,"noise":85,"rand":0.1,"ms":120}},
  {"id":23,"name":"Open Lane","board":"...b...............b........b......r......r......r..............","turn":"r","objective":{"type":"win"},"ai":{"depth":2,"noise":85,"rand":0.1,"ms":120}},
  {"id":24,"name":"King Hunt","board":"..........b......B...............r.................r......r.....","turn":"r","objective":{"type":"win"},"ai":{"depth":2,"noise":80,"rand":0.1,"ms":120}},
  {"id":25,"name":"Breakthrough","board":".....b......b........b........b...............r......r........r.","turn":"r","objective":{"type":"win"},"ai":{"depth":2,"noise":80,"rand":0.1,"ms":120}},
  {"id":26,"name":"Even Fight","board":".b.....b......b........b...............r......r......r....r.....","turn":"r","objective":{"type":"win"},"ai":{"depth":2,"noise":75,"rand":0.08,"ms":140}},
  {"id":27,"name":"Crossroads","board":"...b......b........b........b......r........r......r......r.....","turn":"r","objective":{"type":"win"},"ai":{"depth":3,"noise":70,"rand":0.08,"ms":150}},
  {"id":28,"name":"Red Wall","board":".....b......b....b........b...............r......r......r...r...","turn":"r","objective":{"type":"win"},"ai":{"depth":3,"noise":70,"rand":0.08,"ms":150}},
  {"id":29,"name":"Tempo","board":".b.....b......b......b...............r........r........r......r.","turn":"r","objective":{"type":"win"},"ai":{"depth":3,"noise":65,"rand":0.07,"ms":160}},
  {"id":30,"name":"Mid Board","board":"...b........b........b........b....r........r....r...r..........","turn":"r","objective":{"type":"win"},"ai":{"depth":3,"noise":65,"rand":0.07,"ms":160}},
  {"id":31,"name":"Swing","board":".b........b........b........b....r........r........r......r.....","turn":"r","objective":{"type":"win"},"ai":{"depth":3,"noise":60,"rand":0.06,"ms":170}},
  {"id":32,"name":"Trap Door","board":".....b..b.....b........b...............r....r........r......r...","turn":"r","objective":{"type":"capture","count":3},"ai":{"depth":3,"noise":60,"rand":0.06,"ms":170}},
  {"id":33,"name":"Split","board":"...b......b......b........b........r......r......r........r.....","turn":"r","objective":{"type":"win"},"ai":{"depth":3,"noise":55,"rand":0.06,"ms":180}},
  {"id":34,"name":"The Net","board":".b...b.b....b........b......r........r........r........r......r.","turn":"r","objective":{"type":"win"},"ai":{"depth":3,"noise":55,"rand":0.05,"ms":180}},
  {"id":35,"name":"King Maker","board":".....b....b...b....b......r.................r....r...r..........","turn":"r","objective":{"type":"win"},"ai":{"depth":3,"noise":50,"rand":0.05,"ms":190}},
  {"id":36,"name":"Pressure Point","board":"...b...b....b.b......b........r........r......r....r......r.....","turn":"r","objective":{"type":"win"},"ai":{"depth":3,"noise":50,"rand":0.05,"ms":200}},
  {"id":37,"name":"Long March","board":".b......b.b......b.b........r......r........r........r......r...","turn":"r","objective":{"type":"win"},"ai":{"depth":3,"noise":48,"rand":0.04,"ms":200}},
  {"id":38,"name":"Ambush","board":"...b.b......b.b..b........r......r........r......r........r.....","turn":"r","objective":{"type":"win"},"ai":{"depth":4,"noise":45,"rand":0.04,"ms":220}},
  {"id":39,"name":"Narrow Path","board":".b.....b..b......b...b........r........r.........r.....r......r.","turn":"r","objective":{"type":"win"},"ai":{"depth":4,"noise":45,"rand":0.04,"ms":220}},
  {"id":40,"name":"Standoff","board":".....b..b.....b....b...b....r........r......r......r....r.......","turn":"r","objective":{"type":"win"},"ai":{"depth":4,"noise":40,"rand":0.04,"ms":240}},
  {"id":41,"name":"King's Duel","board":"...b......b........B......r........r........R...................","turn":"r","objective":{"type":"win"},"ai":{"depth":4,"noise":40,"rand":0.03,"ms":250}},
  {"id":42,"name":"Counter Strike","board":".....B......b........b........b..r........r......r........r.....","turn":"r","objective":{"type":"win"},"ai":{"depth":4,"noise":38,"rand":0.03,"ms":260}},
  {"id":43,"name":"Two Kings","board":"..........B........b........b........r........r......R..........","turn":"r","objective":{"type":"win"},"ai":{"depth":4,"noise":35,"rand":0.03,"ms":260}},
  {"id":44,"name":"Chain Reaction","board":".b......b........b........b........r........r......r........r...","turn":"r","objective":{"type":"win"},"ai":{"depth":4,"noise":35,"rand":0.03,"ms":280}},
  {"id":45,"name":"Deep End","board":"...b......b......b........b........r......r........r......r.....","turn":"r","objective":{"type":"win"},"ai":{"depth":4,"noise":32,"rand":0.03,"ms":280}},
  {"id":46,"name":"Forked","board":"...b...b..b...b......b......r..........r......r......r........r.","turn":"r","objective":{"type":"capture","count":3},"ai":{"depth":4,"noise":32,"rand":0.02,"ms":300}},
  {"id":47,"name":"Royal Chase","board":".....B...........b........b.............R........r........r.....","turn":"r","objective":{"type":"win"},"ai":{"depth":4,"noise":30,"rand":0.02,"ms":300}},
  {"id":48,"name":"Tight Corner","board":".b........b......b......b........r........r......r......r.......","turn":"r","objective":{"type":"win"},"ai":{"depth":4,"noise":30,"rand":0.02,"ms":320}},
  {"id":49,"name":"Material Edge","board":".......b......b......b........r......r......r........r......r...","turn":"r","objective":{"type":"win"},"ai":{"depth":4,"noise":28,"rand":0.02,"ms":320}},
  {"id":50,"name":"Halfway War","board":".b.....b..b...b........b.........r.....r......r......r....r.....","turn":"r","objective":{"type":"win"},"ai":{"depth":4,"noise":28,"rand":0.02,"ms":340}},
  {"id":51,"name":"Mirror","board":"...b.b......b......b......b.r......r........r......r......r.....","turn":"r","objective":{"type":"win"},"ai":{"depth":5,"noise":26,"rand":0.02,"ms":350}},
  {"id":52,"name":"Red Tide","board":".b.....bb.....b......b........r......r........r........r....r...","turn":"r","objective":{"type":"win"},"ai":{"depth":5,"noise":26,"rand":0.02,"ms":350}},
  {"id":53,"name":"Sacrifice","board":"...b.b....b.b....b......r........r........r......r............r.","turn":"r","objective":{"type":"win"},"ai":{"depth":5,"noise":24,"rand":0.02,"ms":360}},
  {"id":54,"name":"King's Row","board":".b.....B......b......b.............R....r........r......r.......","turn":"r","objective":{"type":"win"},"ai":{"depth":5,"noise":24,"rand":0.01,"ms":360}},
  {"id":55,"name":"Zigzag","board":"...b......b.b....b.....b......r......r......r......r......r.....","turn":"r","objective":{"type":"win"},"ai":{"depth":5,"noise":22,"rand":0.01,"ms":380}},
  {"id":56,"name":"Locked Center","board":".b......b.b...b........b......r......r......r......r......r.....","turn":"r","objective":{"type":"win"},"ai":{"depth":5,"noise":22,"rand":0.01,"ms":380}},
  {"id":57,"name":"Outflank","board":".....b.b....b.b......b........r........r......r........r......r.","turn":"r","objective":{"type":"win"},"ai":{"depth":5,"noise":20,"rand":0.01,"ms":400}},
  {"id":58,"name":"Last Stand","board":".....b.b....b.b....b........r........r........r......r......r...","turn":"r","objective":{"type":"win"},"ai":{"depth":5,"noise":20,"rand":0.01,"ms":400}},
  {"id":59,"name":"Crossfire","board":".b.....b..b...b......b......r..........r......r......r......r...","turn":"r","objective":{"type":"capture","count":4},"ai":{"depth":5,"noise":18,"rand":0.01,"ms":420}},
  {"id":60,"name":"Iron Wall","board":"...b.b..b...b......b......r........r......r......r......r.......","turn":"r","objective":{"type":"win"},"ai":{"depth":5,"noise":18,"rand":0.01,"ms":420}},
  {"id":61,"name":"Endgame Study","board":".....b........b......B........r......r......R...................","turn":"r","objective":{"type":"win"},"ai":{"depth":5,"noise":16,"rand":0.01,"ms":450}},
  {"id":62,"name":"King Hunt II","board":"...b......b......B........r........r...............R......r.....","turn":"r","objective":{"type":"win"},"ai":{"depth":6,"noise":16,"rand":0.01,"ms":450}},
  {"id":63,"name":"Break the Line","board":".b.....bb.....b........b......r......r......r......r......r.....","turn":"r","objective":{"type":"win"},"ai":{"depth":6,"noise":14,"rand":0.01,"ms":480}},
  {"id":64,"name":"Danger Zone","board":".b.....b..b...b........b.........r.....r......r........r......r.","turn":"r","objective":{"type":"win"},"ai":{"depth":6,"noise":14,"rand":0,"ms":500}},
  {"id":65,"name":"No Mistakes","board":"...b.b......b....b...b......r........r......r........r......r...","turn":"r","objective":{"type":"win"},"ai":{"depth":6,"noise":12,"rand":0,"ms":500}},
  {"id":66,"name":"Royal Trap","board":"...B......b.b....b......r........r........r......R..............","turn":"r","objective":{"type":"win"},"ai":{"depth":6,"noise":12,"rand":0,"ms":520}},
  {"id":67,"name":"Narrow Win","board":".b......b.b...b....b......r........r........r......r......r.....","turn":"r","objective":{"type":"win"},"ai":{"depth":6,"noise":10,"rand":0,"ms":520}},
  {"id":68,"name":"Calculated","board":"...b.b....b.b......b......r........r......r......r........r.....","turn":"r","objective":{"type":"win"},"ai":{"depth":6,"noise":10,"rand":0,"ms":550}},
  {"id":69,"name":"The Squeeze","board":".....b.b......b......b........r........r......r........r......r.","turn":"r","objective":{"type":"win"},"ai":{"depth":6,"noise":10,"rand":0,"ms":550}},
  {"id":70,"name":"Veteran","board":"...b.b......b.b....b........r........r......r........r......r...","turn":"r","objective":{"type":"win"},"ai":{"depth":6,"noise":9,"rand":0,"ms":580}},
  {"id":71,"name":"King & Pawns","board":"...b.b....b.B....b......r........r........r......r......R.......","turn":"r","objective":{"type":"win"},"ai":{"depth":6,"noise":9,"rand":0,"ms":600}},
  {"id":72,"name":"Tight Rope","board":".b.....bb.....b......b........r......r......r........r......r...","turn":"r","objective":{"type":"win"},"ai":{"depth":6,"noise":8,"rand":0,"ms":600}},
  {"id":73,"name":"Counterplay","board":"...b.b....b.b......b........r......r......r........r......r.....","turn":"r","objective":{"type":"win"},"ai":{"depth":6,"noise":8,"rand":0,"ms":620}},
  {"id":74,"name":"Hard Choice","board":"...b.b....b.b....b........r........r......r........r......r.....","turn":"r","objective":{"type":"capture","count":4},"ai":{"depth":6,"noise":8,"rand":0,"ms":620}},
  {"id":75,"name":"Master Class","board":".b.....b..b...b........b......r........r.........r.....r......r.","turn":"r","objective":{"type":"win"},"ai":{"depth":7,"noise":7,"rand":0,"ms":650}},
  {"id":76,"name":"Crown Duel","board":"...b......B.b......b......r........r........R........r..........","turn":"r","objective":{"type":"win"},"ai":{"depth":7,"noise":7,"rand":0,"ms":650}},
  {"id":77,"name":"Grind","board":".....b.b....b.b......b........r......r........r......r......r...","turn":"r","objective":{"type":"win"},"ai":{"depth":7,"noise":6,"rand":0,"ms":700}},
  {"id":78,"name":"Pinpoint","board":".b.b....b.b......b........r......r......r........r......r.......","turn":"r","objective":{"type":"win"},"ai":{"depth":7,"noise":6,"rand":0,"ms":700}},
  {"id":79,"name":"Endurance","board":".b.....bb.....b........b......r........r......r........r......r.","turn":"r","objective":{"type":"win"},"ai":{"depth":7,"noise":5,"rand":0,"ms":750}},
  {"id":80,"name":"Elite","board":"...b.b......b.b....b........r......r........r......r......r.....","turn":"r","objective":{"type":"win"},"ai":{"depth":7,"noise":5,"rand":0,"ms":750}},
  {"id":81,"name":"Grandmaster I","board":".b.....b..b...b......b........r......r........r......r......r...","turn":"r","objective":{"type":"win"},"ai":{"depth":7,"noise":4,"rand":0,"ms":800}},
  {"id":82,"name":"Grandmaster II","board":".b......b...b.b........b......r......r......r......r......r.....","turn":"r","objective":{"type":"win"},"ai":{"depth":7,"noise":4,"rand":0,"ms":800}},
  {"id":83,"name":"Deep Think","board":"...b......b.b....b.....b.........r.....r......r........r......r.","turn":"r","objective":{"type":"win"},"ai":{"depth":8,"noise":4,"rand":0,"ms":850}},
  {"id":84,"name":"Cold Steel","board":".....b.b....b.b....b........r........r........r......r......r...","turn":"r","objective":{"type":"win"},"ai":{"depth":8,"noise":3,"rand":0,"ms":850}},
  {"id":85,"name":"Two Crowns","board":"...B.b......B......b........r......r........R......R............","turn":"r","objective":{"type":"win"},"ai":{"depth":8,"noise":3,"rand":0,"ms":900}},
  {"id":86,"name":"The Gauntlet","board":"...b....b.b...b..b........r......r........r......r......r.......","turn":"r","objective":{"type":"win"},"ai":{"depth":8,"noise":3,"rand":0,"ms":900}},
  {"id":87,"name":"Precision","board":".....b.b..b...b......b........r........r......r........r......r.","turn":"r","objective":{"type":"win"},"ai":{"depth":8,"noise":2,"rand":0,"ms":920}},
  {"id":88,"name":"No Mercy","board":".b.....b....b.b......b........r......r......r......r......r.....","turn":"r","objective":{"type":"win"},"ai":{"depth":8,"noise":2,"rand":0,"ms":950}},
  {"id":89,"name":"Mind Game","board":"...b.b....b......b.b......r........r........r........r......r...","turn":"r","objective":{"type":"win"},"ai":{"depth":8,"noise":2,"rand":0,"ms":950}},
  {"id":90,"name":"Final Exam","board":"...b...b..b.b......b......r........r......r......r........r.....","turn":"r","objective":{"type":"win"},"ai":{"depth":8,"noise":2,"rand":0,"ms":980}},
  {"id":91,"name":"Iron Crown","board":".b........B......b........b......r......R........r........r.....","turn":"r","objective":{"type":"win"},"ai":{"depth":8,"noise":1,"rand":0,"ms":1000}},
  {"id":92,"name":"The Wall","board":"...b.b......b.b......b......r..........r......r........r......r.","turn":"r","objective":{"type":"win"},"ai":{"depth":9,"noise":1,"rand":0,"ms":1000}},
  {"id":93,"name":"Checkmate Style","board":".....b.b......b......b........r......r......r........r......r...","turn":"r","objective":{"type":"win"},"ai":{"depth":9,"noise":1,"rand":0,"ms":1000}},
  {"id":94,"name":"Last Push","board":".b.b....b.b......b......r..........r......r......r......r.......","turn":"r","objective":{"type":"win"},"ai":{"depth":9,"noise":1,"rand":0,"ms":1000}},
  {"id":95,"name":"Brink","board":".b......b...b.b........b......r........r......r........r......r.","turn":"r","objective":{"type":"win"},"ai":{"depth":9,"noise":0,"rand":0,"ms":1000}},
  {"id":96,"name":"Master Duel","board":"...b.b........B......b......r........r......R........r..........","turn":"r","objective":{"type":"win"},"ai":{"depth":9,"noise":0,"rand":0,"ms":1000}},
  {"id":97,"name":"Endgame Pro","board":"...b.b....b.b......b......r......r........r........r......r.....","turn":"r","objective":{"type":"win"},"ai":{"depth":9,"noise":0,"rand":0,"ms":1100}},
  {"id":98,"name":"The Summit","board":".b.....b......b..b.....b......r........r......r......r......r...","turn":"r","objective":{"type":"win"},"ai":{"depth":9,"noise":0,"rand":0,"ms":1100}},
  {"id":99,"name":"Near Perfect","board":"...b.b......b.b....b........r......r........r......r......r.....","turn":"r","objective":{"type":"win"},"ai":{"depth":9,"noise":0,"rand":0,"ms":1100}},
  {"id":100,"name":"Grand Finale","board":"...b.B....b.b........b......r........r........r........r......R.","turn":"r","objective":{"type":"win"},"ai":{"depth":9,"noise":0,"rand":0,"ms":1200}}
];


    function makeRng(seed){ let t=(seed>>>0)||1; return function(){ t+=0x6d2b79f5; let r=Math.imul(t^(t>>>15),t|1); r^=r+Math.imul(r^(r>>>7),r|61); return ((r^(r>>>14))>>>0)/4294967296; }; }
    function clamp(v,a,b){ return Math.max(a,Math.min(b,v)); }
    function loadProgress(){
      try{
        for(const k of LEGACY_KEYS){ try{ localStorage.removeItem(k); }catch(_){} }
        const raw = localStorage.getItem(CAMPAIGN_KEY);
        if(!raw) return {version:1,unlocked:1,completed:{}};
        const p = JSON.parse(raw);
        if(!p || p.version!==1) return {version:1,unlocked:1,completed:{}};
        return { version:1, unlocked: clamp((p.unlocked|0)||1,1,9999), completed: (p.completed&&typeof p.completed==="object")?p.completed:{} };
      }catch(_){ return {version:1,unlocked:1,completed:{}}; }
    }
    function saveProgress(prog){ try{ localStorage.setItem(CAMPAIGN_KEY, JSON.stringify(prog)); }catch(_){} }
    function markCompleted(levelNum){
      const prog = loadProgress();
      prog.completed[String(levelNum)] = true;
      if(levelNum >= prog.unlocked && levelNum < 9999) prog.unlocked = Math.max(prog.unlocked, levelNum+1);
      saveProgress(prog);
      return prog;
    }
    function boardFromString(str){
      const b = new Array(64).fill(null);
      const s = String(str||"");
      for(let i=0;i<64 && i<s.length;i++){
        const ch = s[i];
        if(ch==="r"||ch==="b"||ch==="R"||ch==="B") b[i]=ch;
      }
      return b;
    }
    function makeEndlessLevel(levelNum){
      const n = levelNum - MAX_PREDEFINED; // 1-based endless index
      const rng = makeRng((levelNum * 2654435761) >>> 0);
      const t = Math.min(1, n / 120);
      const depth = n < 20 ? 6 : n < 60 ? 7 : n < 120 ? 8 : 9;
      const noise = Math.max(0, Math.round(18 - t*18 + (rng()*6)));
      const rand = n < 10 ? 0.01 : 0;
      const ms = Math.min(1200, 500 + Math.floor(t*600) + Math.floor(rng()*80));
      const b = new Array(64).fill(null);
      for(let r=0;r<8;r++) for(let c=0;c<8;c++){
        if((r+c)%2!==1) continue;
        if(r<3) b[r*8+c]="b";
        else if(r>4) b[r*8+c]="r";
      }
      const removeCount = Math.min(10, 2 + Math.floor(n/10));
      const dark = [];
      for(let i=0;i<64;i++) if(b[i]) dark.push(i);
      for(let i=dark.length-1;i>0;i--){ const j=Math.floor(rng()*(i+1)); [dark[i],dark[j]]=[dark[j],dark[i]]; }
      let removedR=0, removedB=0;
      for(const idx of dark){
        if(removedR+removedB>=removeCount) break;
        const p=b[idx]; if(!p) continue;
        const row=idx>>3;
        if((p==="r" && row===7) || (p==="b" && row===0)) { if(rng()<0.3){} else continue; }
        if(p==="r" && removedR>removedB+1) continue;
        if(p==="b" && removedB>removedR+1) continue;
        b[idx]=null; if(p==="r") removedR++; else removedB++;
      }
      if(n>15 && rng()<0.35){
        const reds = []; const blacks=[];
        for(let i=0;i<64;i++){ if(b[i]==="r") reds.push(i); if(b[i]==="b") blacks.push(i); }
        if(reds.length) { const i=reds[Math.floor(rng()*reds.length)]; b[i]="R"; }
        if(n>40 && rng()<0.25 && blacks.length){ const i=blacks[Math.floor(rng()*blacks.length)]; b[i]="B"; }
      }
      const hasR=b.some(p=>p&&colOf(p)===RD), hasB=b.some(p=>p&&colOf(p)===BK);
      let ok = hasR && hasB;
      if(ok){ const st={b:b.slice(),turn:RD,chain:-1}; ok = movesFor(st).list.length>0; }
      const boardStr = ok ? b.map(x=>x||".").join("") : null;
      return {
        id: levelNum,
        name: "Endless " + n,
        board: boardStr || "................................bbbbbbbbbbbb........rrrrrrrrrrrr................................",
        turn: "r",
        objective: { type: "win" },
        ai: { depth, noise, rand, ms },
        endless: true
      };
    }
    function getLevelDef(levelNum){
      const n = clamp(Math.floor(Number(levelNum)||1),1,9999);
      if(n <= MAX_PREDEFINED) return LEVELS[n-1];
      return makeEndlessLevel(n);
    }
    function objectiveText(obj){
      if(!obj) return "Win the game";
      if(obj.type==="capture") return "Capture " + (obj.count||1) + "+ pieces and win";
      if(obj.type==="moves") return "Win within " + (obj.limit||0) + " moves";
      return "Win the game";
    }
    /* ================= local (non-synced) UI state ================= */
    let submode = "campaign";           /* offline: "campaign" | "ai" | "2p" */
    let elo = 1200;
    let curLevelNum = 1;
    let curLevelDef = null;
    let playerMovesThisLevel = 0;
    let sel = -1, cursor = 40, kb = false;
    let U = [];                         /* undo snapshots, offline only */
    let cheatsOpen = false, helpOpen = true, paused = false; /* "How to play" muncul lebih dulu setiap kali masuk game */
    const cheats = { remove: false, free: false, extra: false };
    let botQueue = [];
    let alive = true;
    const offs = [];

    /* Pause-aware timers: keep Date.now() due anchors and replay only the
       remaining delay on resume so the bot / auto-hop never jump ahead. */
    const timers = new Map();
    let deferredTimers = [];
    let pauseStart = 0, pauseOffset = 0;
    const perfNow = () => performance.now() - pauseOffset;

    function setT(key, fn, ms) {
        clearT(key);
        if (paused) { deferredTimers.push({ key, fn, wait: Math.max(0, ms) }); return; }
        const id = setTimeout(() => {
            timers.delete(key);
            if (alive && !paused) fn();
        }, ms);
        timers.set(key, { id, due: Date.now() + ms, fn });
    }
    function clearT(key) {
        const rec = timers.get(key);
        if (rec) { clearTimeout(rec.id); timers.delete(key); }
        deferredTimers = deferredTimers.filter((t) => t.key !== key);
    }
    function pauseTimers() {
        const now = Date.now();
        for (const [key, rec] of timers) {
            clearTimeout(rec.id);
            deferredTimers.push({ key, fn: rec.fn, wait: Math.max(0, rec.due - now) });
        }
        timers.clear();
    }
    function resumeTimers() {
        const queue = deferredTimers;
        deferredTimers = [];
        for (const t of queue) setT(t.key, t.fn, t.wait);
    }

    /* ================= markup (minimalist, no tutorial text) ================= */
    const M = 24, SQ = 60, BD = 480;
    const px = (i) => M + (i & 7) * SQ;
    const py = (i) => M + (i >> 3) * SQ;
    const cx = (i) => px(i) + SQ / 2;
    const cy = (i) => py(i) + SQ / 2;

    /* ---------- shell (UI kit) ---------- */
    const ui = createGameShell(root, {
      prefix: "ck",
      boardClass: "ck-panel",
      category: context.category || META.category,
      hud: { hiddenChips: ["turn", "round", "score", "best"] },
      info: [
        { raw: '<span class="gui-chip"><i class="ck-dot r" data-turn-dot></i><b data-turn>Red</b></span>' },
        { raw: '<span class="gui-chip" title="Captured pieces"><i class="ck-dot r"></i><b data-capr>0</b><span class="ck-sep">·</span><i class="ck-dot b"></i><b data-capb>0</b></span>' },
        { raw: '<span class="gui-chip" data-status>Ready</span>' },
        { raw: '<span class="gui-chip" data-level-chip>Level <b data-level>1</b><span class="ck-sep">·</span><span data-level-name></span></span>' },
        { raw: '<span class="gui-chip" data-obj-chip title="Objective"><span data-obj>Win the game</span></span>' },
        { raw: '<span class="gui-chip" data-you hidden>You: Red</span>' },
        { raw: '<span class="gui-chip ck-eloselect"><select data-elo title="Bot strength"><option value="800">800 · Beginner</option><option value="1200" selected>1200 · Casual</option><option value="1600">1600 · Club</option><option value="2000">2000 · Expert</option><option value="2400">2400 · Master</option></select></span>' },
      ],
      controls: [
        { label: "Campaign", attrs: ' data-act="mode"' },
        { label: "Prev", attrs: ' data-act="prev-level"' },
        { label: "Next", attrs: ' data-act="next-level"' },
        { label: "Undo", icon: "rotateCcw", attrs: ' data-act="undo" disabled' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          const wrap = mk("div", { class: "ck-board" }, board);
          const svg = mk("svg", { viewBox: "0 0 528 528", preserveAspectRatio: "xMidYMid meet", role: "img", "aria-label": "Checkers board" }, wrap);
          const gSq = mk("g", {}, svg);
          for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++)
            mk("rect", { x: M + c * SQ, y: M + r * SQ, width: SQ, height: SQ, class: (r + c) % 2 ? "sq-d" : "sq-l", "data-i": r * 8 + c }, gSq);
          mk("g", { "data-g": "mk", "pointer-events": "none" }, svg);
          mk("g", { "data-g": "pc" }, svg);
          const gCoords = mk("g", { "pointer-events": "none" }, svg);
          for (let r = 0; r < 8; r++)
            mk("text", { x: M - 11, y: M + r * SQ + SQ / 2 + 4, class: "coord", text: String(8 - r) }, gCoords);
          for (let c = 0; c < 8; c++)
            mk("text", { x: M + c * SQ + SQ / 2, y: M + BD + 17, class: "coord", text: FILES[c] }, gCoords);
          return { svg };
        },
      },
      overlays: {
        over: {
          title: '<span data-el="ovTtl">Game over</span>',
          body: '<p data-el="ovWhy"></p>',
          note: "Press R to restart",
          primary: "Play again", primaryAction: "restart",
        },
        pause: { title: "Paused", primary: "Resume", primaryAction: "resume" },
        cheat: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "cheat-close",
          note: "Offline games only",
          toggles: [
            { key: "cheat", value: "remove", label: "Remove enemy piece" },
            { key: "cheat", value: "free", label: "Free movement" },
            { key: "cheat", value: "extra", label: "Extra turn" },
          ],
          cardActions: [
            { key: "act", value: "crown", label: "Crown my army" },
            { key: "act", value: "win", label: "Win instantly" },
          ],
        },
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Desktop", items: [
              "Click a piece, then a highlighted square to move it.",
              '<span class="gui-kbd">← ↑ → ↓</span> move the cursor, <span class="gui-kbd">Enter</span> select / place.',
              '<span class="gui-kbd">H</span> help · <span class="gui-kbd">C</span> cheats · <span class="gui-kbd">P</span> pause · <span class="gui-kbd">R</span> restart · <span class="gui-kbd">U</span> undo',
            ] },
            { title: "Mobile", items: [
              "Tap a piece then a highlighted destination; multi-jumps continue automatically.",
              "Use the HUD buttons for Help, Cheats, Pause, Restart and Exit.",
            ] },
            { title: "Rules", items: [
              "Red moves down, Black moves up; men move diagonally forward.",
              "Jumps are mandatory: hop an adjacent enemy into the empty square beyond it.",
              "Reach the far row to crown a King, which moves both directions.",
              "Win by capturing every enemy piece or leaving the opponent with no legal move.",
              "Cheats (offline only): remove a piece, free movement, extra turn, crown or instant win.",
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
      },
    });

    const $ = (s) => root.querySelector(s);
    const gMk = $('[data-g="mk"]'), gPc = $('[data-g="pc"]');
    const elStatus = $("[data-status]"), elTurn = $("[data-turn]"), elTurnDot = $("[data-turn-dot]");
    const elCapR = $("[data-capr]"), elCapB = $("[data-capb]"), elYou = $("[data-you]");
    const elLevel = $("[data-level]"), elLevelName = $("[data-level-name]"), elObj = $("[data-obj]");
    const elLevelChip = $("[data-level-chip]"), elObjChip = $("[data-obj-chip]");
    const btnMode = $('[data-act="mode"]'), btnUndo = $("[data-act='undo']");
    const btnPrev = $("[data-act='prev-level']"), btnNext = $("[data-act='next-level']");
    const selElo = $("[data-elo]");
    const ov = {
        over: $('[data-ov="over"]'),
        pause: $('[data-ov="pause"]'),
        cheat: $('[data-ov="cheat"]'),
        help: $('[data-ov="help"]'),
    };
    const ovTtl = $('[data-el="ovTtl"]'), ovWhy = $('[data-el="ovWhy"]');
    const cheatPanel = ov.cheat;
    const pauseBtn = $("[data-pause]");

    /* ================= helpers ================= */
    const myColor = () => (state ? state.colors[playerIndex] : RD);
    const isHumanColor = (c) =>
        online ? c === myColor() : submode === "2p" || c === RD;
    const humanTurn = () =>
        Boolean(state) && !state.result && !paused && !helpOpen && isHumanColor(state.turn);
    const canBot = () =>
        alive && !paused && !helpOpen && Boolean(state) && !state.result && !online &&
        (submode === "ai" || submode === "campaign") && state.turn === BK;

    function freeMoves(st) {
        const list = [];
        for (let i = 0; i < 64; i++) {
            const p = st.b[i];
            if (!p || colOf(p) !== st.turn) continue;
            for (let t = 0; t < 64; t++) {
                if (((t >> 3) + (t & 7)) % 2 !== 1 || st.b[t]) continue;
                if (t !== i) list.push({ f: i, t });
            }
        }
        return { type: "free", list, forced: [] };
    }

    /* Human-facing legal moves (cheat "free movement" applies offline only). */
    function legalNow() {
        if (!state) return { type: "step", list: [], forced: [] };
        if (!online && cheats.free && humanTurn() && state.chain < 0)
            return freeMoves(state);
        return movesFor(state);
    }

    function clearTimers() {
        for (const rec of timers.values()) clearTimeout(rec.id);
        timers.clear();
        deferredTimers = [];
    }

    function pushSnap() {
        U.push({
            b: state.b.slice(), turn: state.turn, chain: state.chain,
            capR: state.capR, capB: state.capB, last: state.last,
            quiet: state.quiet, colors: state.colors.slice(),
        });
        if (U.length > 240) U.shift();
    }

    /* ================= svg builders ================= */
    function pieceSVG(p, i, can) {
        const red = colOf(p) === RD;
        const fill = red ? "#e05555" : "#2f333c";
        const strk = red ? "#b03e3e" : "#171a20";
        const ring = red ? "#f6c6c2" : "#9aa3b5";
        let g =
            '<g data-i="' + i + '" class="ck-piece' + (can ? " can" : "") +
            '" transform="translate(' + cx(i) + "," + cy(i) + ')">' +
            '<circle class="ck-disc" r="18" fill="' + fill +
            '" stroke="' + strk + '" stroke-width="2"/>';
        g += isK(p)
            ? '<path d="M-8 5 L-8 -2 L-4 1.5 L0 -6 L4 1.5 L8 -2 L8 5 Z" fill="#f2c14e" stroke="#8a5a12" stroke-width="1.2" stroke-linejoin="round"/>'
            : '<circle r="11" fill="none" stroke="' + ring + '" stroke-width="1.5" opacity=".55"/>';
        return g + "</g>";
    }
    const rectMk = (i, cls) =>
        '<rect x="' + px(i) + '" y="' + py(i) + '" width="' + SQ +
        '" height="' + SQ + '" class="' + cls + '"/>';
    const dotMk = (i) =>
        '<circle cx="' + cx(i) + '" cy="' + cy(i) + '" r="8" class="hl-dot"/>';
    const ringC = (i, cls) =>
        '<circle cx="' + cx(i) + '" cy="' + cy(i) + '" r="25" class="' + cls + '"/>';
    const curMk = (i) =>
        '<rect x="' + (px(i) + 3) + '" y="' + (py(i) + 3) + '" width="' + (SQ - 6) +
        '" height="' + (SQ - 6) + '" rx="6" class="hl-cur"/>';

    /* ================= render ================= */
    function resultTitle() {
        const w = state.result.winner;
        if (w === null) return "Draw";
        if (online) return w === myColor() ? "You win" : "You lose";
        if (submode === "ai" || submode === "campaign") return w === RD ? (submode === "campaign" ? "Level cleared" : "You win") : "Bot wins";
        return colorName(w) + " wins";
    }
    function resultWhy() {
        const r = state.result.reason;
        const base = r === "captured" ? "All pieces captured."
            : r === "blocked" ? "No legal moves left."
            : r === "objective" ? "Objective complete."
                : "80 moves without a capture.";
        if (submode === "campaign" && curLevelDef) {
            const n = curLevelNum;
            const next = (state.result && state.result.winner === RD) ? (" Next: Level " + (n + 1) + ".") : "";
            return "Level " + n + (curLevelDef.name ? " — " + curLevelDef.name : "") + ". " + base + next;
        }
        return base;
    }
    function statusText() {
        if (!state) return "Waiting for host…";
        if (state.result) return resultTitle();
        if (!online && submode === "ai" && state.turn === BK) return "Bot thinking…";
        if (state.chain >= 0) return "Chain jump";
        if (movesFor(state).type === "jump") return "Forced jump";
        if (online) return state.turn === myColor() ? "Your move" : "Opponent's move";
        return colorName(state.turn) + " to move";
    }

    function render() {
        if (!state) {
            elStatus.textContent = "Waiting for host…";
            gMk.innerHTML = ""; gPc.innerHTML = "";
            btnUndo.disabled = true;
            syncUI();
            return;
        }
        const mv = movesFor(state);
        const hv = legalNow();
        const my = humanTurn();
        const removeMode = !online && cheats.remove && my;

        let mk = "";
        if (state.last)
            mk += rectMk(state.last.f, "hl-last") + rectMk(state.last.t, "hl-last");
        for (const i of mv.forced) if (i !== sel) mk += ringC(i, "hl-forced");
        if (sel >= 0) mk += rectMk(sel, "hl-sel");
        if (my && sel >= 0)
            for (const m of hv.list)
                if (m.f === sel)
                    mk += m.mid !== undefined ? ringC(m.t, "hl-cap") : dotMk(m.t);
        if (removeMode)
            for (let i = 0; i < 64; i++) {
                const p = state.b[i];
                if (p && colOf(p) !== state.turn) mk += ringC(i, "hl-x");
            }
        if (kb) mk += curMk(cursor);
        gMk.innerHTML = mk;

        let pc = "";
        for (let i = 0; i < 64; i++) {
            const p = state.b[i];
            if (!p) continue;
            let can = false;
            if (removeMode && colOf(p) !== state.turn) can = true;
            else if (my && colOf(p) === state.turn) {
                if (state.chain >= 0) can = i === state.chain;
                else can = !mv.forced.length || mv.forced.includes(i);
            }
            pc += pieceSVG(p, i, can);
        }
        gPc.innerHTML = pc;

        elTurn.textContent = colorName(state.turn);
        elTurnDot.className = "ck-dot " + (state.turn === RD ? "r" : "b");
        elCapR.textContent = String(state.capR);
        elCapB.textContent = String(state.capB);
        elStatus.textContent = statusText();

        elYou.hidden = !online;
        if (online) elYou.textContent = "You: " + colorName(myColor());
        btnMode.hidden = online;
        const modeLabel = btnMode.querySelector(".gui-btn-label");
        if (modeLabel) modeLabel.textContent = submode === "campaign" ? "Campaign" : (submode === "ai" ? "vs Bot" : "2 Players");
        selElo.hidden = online || submode !== "ai";
        selElo.value = String(elo);
        if (elLevelChip) elLevelChip.hidden = online || submode !== "campaign";
        if (elObjChip) elObjChip.hidden = online || submode !== "campaign";
        if (submode === "campaign" && curLevelDef) {
            if (elLevel) elLevel.textContent = String(curLevelNum);
            if (elLevelName) elLevelName.textContent = (curLevelDef.name || "") + (curLevelNum > MAX_PREDEFINED ? " (Endless)" : " / 100");
            if (elObj) elObj.textContent = objectiveText(curLevelDef.objective);
        }
        if (btnPrev) btnPrev.hidden = online || submode !== "campaign";
        if (btnNext) btnNext.hidden = online || submode !== "campaign";
        btnUndo.hidden = online;
        btnUndo.disabled = !U.length || paused;
        for (const box of cheatPanel.querySelectorAll("[data-cheat]")) {
            const on = Boolean(cheats[box.dataset.cheat]);
            box.classList.toggle("on", on);
            const em = box.querySelector("em");
            if (em) em.textContent = on ? "ON" : "OFF";
        }

        if (state.result) {
            ovTtl.textContent = resultTitle();
            const w = state.result.winner;
            const good = w !== null && (online ? w === myColor() : (submode !== "ai" && submode !== "campaign") || w === RD);
            ovTtl.className = w === null ? "" : good ? "ck-win" : "ck-lose";
            ovWhy.textContent = resultWhy();
            const ovPrimary = ov.over.querySelector('[data-restart]');
            if (ovPrimary) {
                const label = ovPrimary.querySelector('.gui-btn-label') || ovPrimary;
                const isCampaignWin = !online && submode === "campaign" && w === RD;
                label.textContent = isCampaignWin ? "Next Level" : "Play again";
                ovPrimary.dataset.campaignNext = isCampaignWin ? "1" : "";
            }
        }
        syncUI();
    }

    /* Overlays suppress each other: help > cheats > pause > result. HUD
       labels are updated on the label span so the icon is never destroyed. */
    function syncUI() {
        const resultOpen = Boolean(state && state.result);
        ov.over.hidden = !resultOpen || cheatsOpen || helpOpen || paused;
        ov.pause.hidden = !paused || cheatsOpen || helpOpen;
        ov.cheat.hidden = !cheatsOpen || helpOpen;
        ov.help.hidden = !helpOpen;
        const cbtn = root.querySelector("[data-cheats]");
        if (cbtn) cbtn.classList.toggle("on", cheatsOpen || Object.values(cheats).some(Boolean));
        ui.setButton("pause", { label: paused ? "Resume" : "Pause" });
    }

    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatsOpen = false;
        else if (canBot()) scheduleBot(); /* panduan menahan giliran bot / auto-hop */
        else if (state && state.chain >= 0 && isHumanColor(state.turn)) armAutoHop();
        render();
    }

    function togglePause(on) {
        if (online) return;
        const next = typeof on === "boolean" ? on : !paused;
        if (next === paused) return;
        paused = next;
        if (paused) { pauseStart = performance.now(); pauseTimers(); }
        else {
            if (pauseStart) pauseOffset += performance.now() - pauseStart;
            pauseStart = 0;
            resumeTimers();
        }
        render();
    }

    function publish() {
        render();
        if (online && room.isHost && state)
            room.publishState(state).catch(console.warn);
    }

    /* ================= game flow ================= */
    function finishTurn(mover) {
        state.chain = -1;
        sel = -1;
        let next = opp(mover);
        if (!online && cheats.extra && isHumanColor(mover)) next = mover;
        state.turn = next;
        const mv = movesFor(state);
        if (!mv.list.length) {
            const any = state.b.some((p) => p && colOf(p) === next);
            state.result = { winner: opp(next), reason: any ? "blocked" : "captured" };
        } else if (state.quiet >= 80) {
            state.result = { winner: null, reason: "draw" };
        }
        if (state.result && !online && submode === "campaign" && state.result.winner === RD) {
            markCompleted(curLevelNum);
        }
        if (canBot()) scheduleBot();
    }

    function checkCampaignObjective() {
        if (!state || state.result || online || submode !== "campaign" || !curLevelDef) return;
        const obj = curLevelDef.objective || { type: "win" };
        if (obj.type === "capture" && (state.capR || 0) >= (obj.count || 1)) {
            state.result = { winner: RD, reason: "objective" };
        } else if (obj.type === "moves" && playerMovesThisLevel > (obj.limit || 9999)) {
            // exceeded move limit - only fail if not already won
            // (win is handled by normal result)
        }
    }

    function performMove(f, t, color) {
        if (!state || state.result || color !== state.turn) return false;
        const bot = !online && (submode === "ai" || submode === "campaign") && color === BK;
        const list = bot ? movesFor(state).list : legalNow().list;
        const m = list.find((x) => x.f === f && x.t === t);
        if (!m) return false;
        clearT("hop");
        if (!online && state.chain < 0) pushSnap();

        if (m.mid !== undefined) {
            const crowned = applyJumpB(state.b, m);
            if (color === RD) state.capR++; else state.capB++;
            state.last = { f: m.f, t: m.t };
            state.quiet = 0;
            if (!bot && isHumanColor(color) && state.chain < 0) playerMovesThisLevel++;
            if (crowned || !jumpsFor(state.b, m.t).length) {
                checkCampaignObjective();
                if (!state.result) finishTurn(color);
            } else {
                state.chain = m.t;
                if (!bot && isHumanColor(color)) sel = m.t;
                checkCampaignObjective();
            }
        } else {
            const crowned = applyStepB(state.b, m);
            state.last = { f: m.f, t: m.t };
            state.quiet = crowned ? 0 : state.quiet + 1;
            if (!bot && isHumanColor(color)) playerMovesThisLevel++;
            checkCampaignObjective();
            if (!state.result) finishTurn(color);
        }
        if (state && state.result && !online && submode === "campaign" && state.result.winner === RD) {
            markCompleted(curLevelNum);
        }
        publish();
        if (state && !state.result && state.chain >= 0 && !bot && isHumanColor(color))
            armAutoHop();
        return true;
    }

    function armAutoHop() {
        clearT("hop");
        if (!state || state.result || helpOpen || state.chain < 0 || !isHumanColor(state.turn)) return;
        const ms = movesFor(state).list;
        if (ms.length !== 1) return;
        const m = ms[0];
        setT("hop", () => {
            if (alive && state && !state.result && !helpOpen && state.chain === m.f && isHumanColor(state.turn))
                submitAction({ k: "move", f: m.f, t: m.t });
        }, 430);
    }

    /* ---------- bot (offline only) ---------- */
    function scheduleBot() {
        if (!canBot()) return;
        clearT("ai");
        render();
        setT("ai", runBot, 380);
    }
    function currentBotCfg() {
        if (submode === "campaign" && curLevelDef && curLevelDef.ai) return curLevelDef.ai;
        return ELOS[elo] || ELOS[1200];
    }
    function runBot() {
        if (!canBot()) return;
        const mv = chooseBotMove(state.b, BK, currentBotCfg(), perfNow);
        botQueue = mv ? mv.steps.slice() : [];
        botStep();
    }
    function botStep() {
        if (!alive || !state || state.result) { botQueue = []; return; }
        const s = botQueue.shift();
        if (!s) return;
        performMove(s.f, s.t, BK);
        if (state.chain >= 0 && botQueue.length) {
            setT("step", botStep, 340);
        } else botQueue = [];
    }

    /* ---------- controls ---------- */
    function doRestart(levelNum) {
        if (paused) togglePause(false);
        clearTimers();
        botQueue = [];
        U = [];
        sel = -1;
        playerMovesThisLevel = 0;
        if (online) {
            const colors = (Math.random() < 0.5 ? [RD, BK] : [BK, RD]);
            state = initState(colors, RD);
            curLevelDef = null;
            publish();
            return;
        }
        if (submode === "campaign") {
            const prog = loadProgress();
            if (typeof levelNum === "number") curLevelNum = clamp(Math.floor(levelNum), 1, 9999);
            else curLevelNum = clamp(curLevelNum || prog.unlocked || 1, 1, 9999);
            curLevelDef = getLevelDef(curLevelNum);
            const b = boardFromString(curLevelDef.board);
            state = {
                b,
                turn: (curLevelDef.turn === "b") ? BK : RD,
                chain: -1,
                last: null,
                capR: 0,
                capB: 0,
                colors: [RD, BK],
                quiet: 0,
                result: null,
            };
            // If level starts on black's turn, let bot play (rare, but support shape).
            publish();
            if (canBot()) scheduleBot();
            return;
        }
        /* Random seat colors online; random first turn vs bot offline. */
        const colors = [RD, BK];
        const turn = submode === "ai" ? (Math.random() < 0.5 ? RD : BK) : RD;
        curLevelDef = null;
        state = initState(colors, turn);
        publish();
        if (canBot()) scheduleBot();
    }

    function undo() {
        if (online || !U.length) return;
        clearTimers();
        botQueue = [];
        let s = U.pop();
        if (submode === "ai") while (s.turn !== RD && U.length) s = U.pop();
        state = {
            b: s.b.slice(), turn: s.turn, chain: s.chain,
            capR: s.capR, capB: s.capB, last: s.last,
            quiet: s.quiet, colors: s.colors.slice(), result: null,
        };
        sel = -1;
        publish();
        if (canBot()) scheduleBot();
    }

    /* ---------- cheats (offline only) ---------- */
    function cheatGuard() {
        return !online && state && !state.result && humanTurn();
    }
    function cheatRemove(i) {
        if (!cheatGuard()) return;
        const p = state.b[i];
        if (!p || colOf(p) === state.turn) return;
        pushSnap();
        state.b[i] = null;
        if (colOf(p) === RD) state.capB++; else state.capR++;
        if (!state.b.some((q) => q && colOf(q) === opp(state.turn)))
            state.result = { winner: state.turn, reason: "captured" };
        publish();
    }
    function cheatCrown() {
        if (!cheatGuard()) return;
        pushSnap();
        for (let i = 0; i < 64; i++) {
            const p = state.b[i];
            if (p && colOf(p) === state.turn && !isK(p)) state.b[i] = p.toUpperCase();
        }
        publish();
    }
    function cheatWin() {
        if (!cheatGuard()) return;
        pushSnap();
        const enemy = opp(state.turn);
        for (let i = 0; i < 64; i++) {
            const p = state.b[i];
            if (p && colOf(p) === enemy) {
                state.b[i] = null;
                if (enemy === RD) state.capB++; else state.capR++;
            }
        }
        state.result = { winner: state.turn, reason: "captured" };
        publish();
    }

    /* ================= actions (host-authoritative) ================= */
    function applyAction(action, actor) {
        if (!action || typeof action !== "object") return;
        if (action.k === "restart") { doRestart(action.levelNum); return; }
        if (!state) return;
        if (action.k === "move") {
            const c = state.colors[actor];
            if (!c || state.result || c !== state.turn) return;
            performMove(action.f | 0, action.t | 0, c);
        } else if (action.k === "undo" && !online) {
            undo();
        }
    }

    function submitAction(action) {
        if (online && !room.isHost) {
            room.sendAction(action).catch(console.warn);
            return;
        }
        applyAction(action, playerIndex);
    }

    /* ================= input: mouse / touch / keyboard ================= */
    function onSq(i) {
        if (!state || state.result || !humanTurn()) return;
        if (!online && cheats.remove) {
            const p = state.b[i];
            if (p && colOf(p) !== state.turn) { cheatRemove(i); return; }
        }
        if (sel >= 0) {
            const mv = legalNow().list.find((m) => m.f === sel && m.t === i);
            if (mv) { submitAction({ k: "move", f: sel, t: i }); return; }
        }
        if (state.chain >= 0) {
            if (i === state.chain) { sel = i; render(); }
            return;
        }
        const p = state.b[i];
        if (p && colOf(p) === state.turn) {
            const mv = legalNow();
            if (mv.forced.length && !mv.forced.includes(i)) return;
            sel = sel === i ? -1 : i;
            render();
        } else if (sel >= 0) {
            sel = -1;
            render();
        }
    }

    function handleClick(event) {
        const t = event.target;
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-help]")) { toggleHelp(); root.focus({ preventScroll: true }); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); root.focus({ preventScroll: true }); return; }
        if (t.closest("[data-cheats]")) {
            if (!online) { cheatsOpen = !cheatsOpen; if (cheatsOpen) helpOpen = false; render(); }
            root.focus({ preventScroll: true }); return;
        }
        if (t.closest("[data-cheat-close]")) { cheatsOpen = false; render(); root.focus({ preventScroll: true }); return; }
        const cheatToggle = t.closest("[data-cheat]");
        if (cheatToggle && !online) {
            const k = cheatToggle.dataset.cheat;
            if (k in cheats) {
                cheats[k] = !cheats[k];
                if (k === "remove") sel = -1;
                render();
            }
            return;
        }
        if (t.closest("[data-pause]")) { togglePause(); root.focus({ preventScroll: true }); return; }
        if (t.closest("[data-resume]")) { togglePause(false); root.focus({ preventScroll: true }); return; }
        if (t.closest("[data-restart]")) {
            const btn = t.closest("[data-restart]");
            if (!online && submode === "campaign" && btn && btn.dataset.campaignNext === "1" && state && state.result && state.result.winner === RD) {
                doRestart(curLevelNum + 1);
            } else {
                submitAction({ k: "restart", levelNum: (!online && submode === "campaign") ? curLevelNum : undefined });
            }
            root.focus({ preventScroll: true }); return;
        }
        const act = t.closest("[data-act]");
        if (act) {
            const a = act.dataset.act;
            if (a === "undo" && !online) undo();
            else if (a === "mode" && !online) {
                submode = submode === "campaign" ? "ai" : (submode === "ai" ? "2p" : "campaign");
                if (submode === "campaign") {
                    const prog = loadProgress();
                    curLevelNum = clamp(prog.unlocked || 1, 1, 9999);
                }
                doRestart(submode === "campaign" ? curLevelNum : undefined);
            }
            else if (a === "prev-level" && !online && submode === "campaign") {
                doRestart(Math.max(1, curLevelNum - 1));
            }
            else if (a === "next-level" && !online && submode === "campaign") {
                const prog = loadProgress();
                const max = clamp((prog.unlocked || 1), 1, 9999);
                doRestart(Math.min(9999, Math.min(curLevelNum + 1, Math.max(max, curLevelNum + 1))));
            }
            else if (a === "crown") cheatCrown();
            else if (a === "win") cheatWin();
            root.focus({ preventScroll: true });
            return;
        }
        if (helpOpen || cheatsOpen || paused) return;
        const sq = t.closest("[data-i]");
        if (sq) {
            onSq(parseInt(sq.dataset.i, 10));
            root.focus({ preventScroll: true });
        }
    }

    function handleChange(event) {
        const t = event.target;
        if (t === selElo) {
            elo = parseInt(selElo.value, 10) || 1200;
            return;
        }
        if (t.dataset && t.dataset.cheat && !online) {
            cheats[t.dataset.cheat] = t.checked;
            if (t.dataset.cheat === "remove") sel = -1;
            render();
        }
    }

    function handleKey(e) {
        if (!alive) return;
        const k = e.key;
        const code = e.code || "";
        const tag = (e.target && e.target.tagName) || "";
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
        /* priority: help -> cheats -> pause -> escape -> restart -> game actions */
        if (code === "KeyH" || k === "?") {
            if (!e.repeat) toggleHelp();
            e.preventDefault(); return;
        }
        if (code === "KeyC") {
            if (!e.repeat && !online && !helpOpen) { cheatsOpen = !cheatsOpen; render(); }
            e.preventDefault(); return;
        }
        if (code === "KeyP") {
            if (!e.repeat && !helpOpen && !cheatsOpen) togglePause();
            e.preventDefault(); return;
        }
        if (k === "Escape") {
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) { cheatsOpen = false; render(); }
            else if (paused) togglePause(false);
            else if (sel >= 0) { sel = -1; render(); }
            e.preventDefault(); return;
        }
        if (code === "KeyR") {
            if (!e.repeat && !helpOpen && !cheatsOpen) submitAction({ k: "restart" });
            e.preventDefault(); return;
        }
        if (tag === "BUTTON") return; /* keep native Enter/Space on HUD buttons */
        if (helpOpen || cheatsOpen || paused) { e.preventDefault(); return; }
        if (k === "ArrowUp" || k === "ArrowDown" || k === "ArrowLeft" || k === "ArrowRight") {
            e.preventDefault();
            kb = true;
            let r = cursor >> 3, c = cursor & 7;
            if (k === "ArrowUp") r = Math.max(0, r - 1);
            else if (k === "ArrowDown") r = Math.min(7, r + 1);
            else if (k === "ArrowLeft") c = Math.max(0, c - 1);
            else c = Math.min(7, c + 1);
            cursor = r * 8 + c;
            render();
        } else if (k === "Enter" || k === " ") {
            e.preventDefault();
            kb = true;
            onSq(cursor);
        } else if (code === "KeyU") {
            if (!online) undo();
        } else if (code === "KeyN") {
            submitAction({ k: "restart" });
        }
    }

    root.tabIndex = 0;
    root.addEventListener("click", handleClick);
    root.addEventListener("change", handleChange);
    root.addEventListener("keydown", handleKey);

    /* ================= boot ================= */
    const reg = (u) => { if (typeof u === "function") offs.push(u); };

    if (online) {
        reg(room.onRoom((nextRoom) => { roomData = nextRoom; render(); }));
        if (room.isHost) {
            doRestart(); /* random seat assignment, host publishes */
            reg(room.onAction((action) => applyAction(action, 1)));
        } else {
            render();
            reg(room.onState((nextState) => {
                state = nextState;
                clearT("hop");
                if (!state) { render(); return; }
                if (sel >= 0) {
                    const p = state.b[sel];
                    if (!p || colOf(p) !== state.turn) sel = -1;
                }
                if (state.chain >= 0 && humanTurn()) sel = state.chain;
                render();
                armAutoHop();
            }));
        }
    } else {
        const prog = loadProgress();
        curLevelNum = clamp(prog.unlocked || 1, 1, 9999);
        doRestart(curLevelNum); /* campaign starts at unlocked level */
    }
    root.focus({ preventScroll: true });

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"checkers"));
            alive = false;
            clearTimers();
            botQueue = [];
            root.removeEventListener("click", handleClick);
            root.removeEventListener("change", handleChange);
            root.removeEventListener("keydown", handleKey);
            for (const off of offs) { try { off(); } catch (_) { } }
            root.replaceChildren();
        },
    };
}

/* ==== battleship.js â€” ES module (mount/destroy template) ==== */
import { createGameShell } from "../JS/game-ui.js";

export const META = {
  id: "battleship",
  name: "Battleship",
  category: "board",
  catLabel: "Board",
  desc: "Place your fleet, hunt the AI, sink all five ships first.",
  art: `<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 29h32l-5 8H13z"/><path d="M20 29v-6h8v6"/><path d="M24 23v-6"/><path d="M6 42c3-2.5 6-2.5 9 0s6 2.5 9 0 6-2.5 9 0 6 2.5 9 0"/></svg>`,
  bg: ["#bae6fd", "#38bdf8"],
};

export function mount(root, context = {}) {
    const { mode = "ai", room = null, playerName = "Player", onExit = () => { } } = context;
    const online = mode === "room" && Boolean(room);
    let roomData = (room && room.room) || null;
    let state = null;

    /* ---------- constants ---------- */
    const N = 10, CS = 32, VB = N * CS;
    const FLEET = [["Carrier", 5], ["Battleship", 4], ["Cruiser", 3], ["Submarine", 3], ["Destroyer", 2]];
    const ORTH = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const COST = { mine: 20, radar: 30, strike: 50, repair: 35 };
    const START_MONEY = 60, HIT_PAY = 12, SINK_PAY = 25, INCOME = 5;
    const AI_SIDE = 1;
    const NS = "http://www.w3.org/2000/svg";

    /* ---------- local UI (not synced) ---------- */
    let sel = 0, orient = "H";
    let cursor = { r: 4, c: 4 }, cursorOn = false;
    let hover = { you: null, foe: null };
    let aim = null;            // "mine" | "radar" | "strike"
    let cheatOpen = false;
    let helpOpen = false;
    let paused = false;
    const cheats = { reveal: false, mines: false, freeze: false };
    let seenEv = 0, destroyed = false, aiTimer = null;
    const timers = new Set();
    const timerRec = new Map();
    let deferredTimers = [];
    const subs = [];

    let seenHelp = true;
    try { seenHelp = localStorage.getItem("battleship-help-seen") === "1"; } catch (_) { seenHelp = true; }
    if (!seenHelp) {
        helpOpen = true;
        try { localStorage.setItem("battleship-help-seen", "1"); } catch (_) { /* storage blocked */ }
    }

    const $ = (s) => root.querySelector(s);
    const rand = (n) => (Math.random() * n) | 0;
    const key = (r, c) => r + "," + c;
    const inb = (r, c) => r >= 0 && r < N && c >= 0 && c < N;
    /* Random side assignment in multiplayer: host flips a coin, guest gets the other side. */
    const mySide = () => !online ? 0 : room.isHost ? (state ? state.hostSide : 0) : (state ? 1 - state.hostSide : 1);
    const me = () => state.players[mySide()];
    const foe = () => state.players[1 - mySide()];

    function mk(t, at, parent) {
        const n = document.createElementNS(NS, t);
        for (const k in at) n.setAttribute(k, at[k]);
        if (parent) parent.appendChild(n);
        return n;
    }
    function later(ms, fn) {
        if (paused) { deferredTimers.push({ old: null, wait: ms, fn }); return null; }
        const id = setTimeout(() => { timers.delete(id); timerRec.delete(id); fn(); }, ms);
        timers.add(id);
        timerRec.set(id, { due: Date.now() + ms, fn });
        return id;
    }
    function clearTimers() {
        for (const id of timers) clearTimeout(id);
        timers.clear(); timerRec.clear(); deferredTimers = [];
    }
    /* Pause freezes every scheduled callback by keeping its Date.now() anchor;
     * resume replays the remaining delay so nothing jumps ahead. */
    function pauseTimers() {
        const now = Date.now();
        for (const [id, rec] of timerRec) {
            clearTimeout(id);
            deferredTimers.push({ old: id, wait: Math.max(0, rec.due - now), fn: rec.fn });
        }
        timers.clear(); timerRec.clear();
    }
    function resumeTimers() {
        const queue = deferredTimers; deferredTimers = [];
        const remap = new Map();
        for (const t of queue) remap.set(t.old, later(t.wait, t.fn));
        if (aiTimer != null) aiTimer = remap.has(aiTimer) ? remap.get(aiTimer) : null;
    }
    function watch(u) { if (typeof u === "function") subs.push(u); }

    /* ---------- grid helpers (no-touch rule: 1 cell gap between ships) ---------- */
    function gridOf(p) {
        const g = Array.from({ length: N }, () => Array(N).fill(-1));
        p.ships.forEach((s, i) => { if (s.cells) s.cells.forEach((rc) => { g[rc[0]][rc[1]] = i; }); });
        return g;
    }
    function cellsOf(r, c, len, h) {
        const out = [];
        for (let i = 0; i < len; i++) {
            const rr = h ? r : r + i, cc = h ? c + i : c;
            if (!inb(rr, cc)) return null;
            out.push([rr, cc]);
        }
        return out;
    }
    function canPlace(grid, r, c, len, h) {
        const cs = cellsOf(r, c, len, h);
        if (!cs) return false;
        for (const rc of cs)
            for (let dr = -1; dr <= 1; dr++)
                for (let dc = -1; dc <= 1; dc++) {
                    const r2 = rc[0] + dr, c2 = rc[1] + dc;
                    if (inb(r2, c2) && grid[r2][c2] >= 0) return false;
                }
        return true;
    }
    const allPlaced = (p) => p.ships.every((s) => s.cells);
    const allSunk = (p) => p.ships.every((s) => s.sunk);
    function box(cells) {
        let r0 = N, c0 = N, r1 = -1, c1 = -1;
        cells.forEach((rc) => {
            r0 = Math.min(r0, rc[0]); c0 = Math.min(c0, rc[1]);
            r1 = Math.max(r1, rc[0]); c1 = Math.max(c1, rc[1]);
        });
        return { r0, c0, r1, c1 };
    }
    function plusCells(r, c) {
        return [[r, c]].concat(ORTH.map((d) => [r + d[0], c + d[1]])).filter((rc) => inb(rc[0], rc[1]));
    }
    function area3(r, c) {
        const out = [];
        for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++)
            if (inb(r + dr, c + dc)) out.push([r + dr, c + dc]);
        return out;
    }
    function autoFleet(p) {
        const grid = gridOf(p);
        for (const s of p.ships) {
            if (s.cells) continue;
            let done = false;
            for (let t = 0; t < 400 && !done; t++) {
                const h = Math.random() < 0.5, r = rand(N), c = rand(N);
                if (canPlace(grid, r, c, s.len, h)) {
                    s.cells = cellsOf(r, c, s.len, h); s.horiz = h;
                    s.cells.forEach((rc) => { grid[rc[0]][rc[1]] = 1; });
                    done = true;
                }
            }
            if (!done) {
                outer:
                for (let r = 0; r < N; r++)
                    for (let c = 0; c < N; c++)
                        for (const h of [true, false])
                            if (canPlace(grid, r, c, s.len, h)) {
                                s.cells = cellsOf(r, c, s.len, h); s.horiz = h;
                                s.cells.forEach((rc) => { grid[rc[0]][rc[1]] = 1; });
                                done = true; break outer;
                            }
            }
            if (!done) { toast("No room left â€” clear and retry", "bad"); return; }
        }
    }
    function mineOk(side, r, c) {
        const p = state.players[side], d = state.players[1 - side];
        if (!inb(r, c) || p.money < COST.mine) return false;
        if (gridOf(p)[r][c] >= 0) return false;
        if (p.mines.some((m) => m[0] === r && m[1] === c)) return false;
        if (d.shots[key(r, c)]) return false;
        return true;
    }
    function mineSpot(side) {
        const free = [];
        for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (mineOk(side, r, c)) free.push([r, c]);
        return free.length ? free[rand(free.length)] : null;
    }

    /* ---------- state ---------- */
    function newPlayer(name) {
        return {
            name, money: START_MONEY, ready: false, stun: false,
            ships: FLEET.map((f) => ({ name: f[0], len: f[1], cells: null, horiz: true, hits: 0, sunk: false })),
            mines: [], shots: {}, scans: {}
        };
    }
    function newState() {
        const hostSide = online ? rand(2) : 0;
        const p = [newPlayer("Player 1"), newPlayer("Player 2")];
        if (online) p[hostSide].name = (playerName || "Player").slice(0, 20);
        else { p[0].name = (playerName || "You").slice(0, 20); p[1].name = "AI"; }
        return { phase: "setup", hostSide, turn: 0, winner: null, ev: { id: 0 }, players: p };
    }
    function setEv(type, board, cells, extra) {
        const id = ((state.ev && state.ev.id) || 0) + 1;
        state.ev = Object.assign({ id, type, board: board == null ? null : board, cells: cells || null }, extra || {});
    }

    /* ---------- combat core ---------- */
    function resolveShot(a, r, c) {
        const p = state.players[a], d = state.players[1 - a], k = key(r, c);
        const grid = gridOf(d);
        const mi = d.mines.findIndex((m) => m[0] === r && m[1] === c);
        if (mi >= 0 && grid[r][c] < 0) {
            d.mines.splice(mi, 1); p.shots[k] = "miss"; p.stun = true;
            return { res: "mine" };
        }
        const idx = grid[r][c];
        if (idx < 0) { p.shots[k] = "miss"; return { res: "miss" }; }
        const s = d.ships[idx];
        s.hits++; p.shots[k] = "hit"; p.money += HIT_PAY;
        if (s.hits >= s.len) {
            s.sunk = true; p.money += SINK_PAY;
            s.cells.forEach((rc) => { p.shots[key(rc[0], rc[1])] = "sunk"; });
            return { res: "sunk", ship: s };
        }
        return { res: "hit", ship: s };
    }
    function checkWin(a) {
        if (!allSunk(state.players[1 - a])) return false;
        state.phase = "over"; state.winner = a;
        setEv("over", null, null, { winner: a });
        return true;
    }
    function passTurn(from) {
        let nxt = 1 - from;
        if (state.players[nxt].stun) {
            state.players[nxt].stun = false;
            if (state.ev) state.ev.stunned = state.players[nxt].name;
            nxt = from;
        }
        state.turn = nxt;
        state.players[nxt].money += INCOME;
    }
    function doFire(a, r, c) {
        const out = resolveShot(a, r, c);
        if (out.res === "sunk")
            setEv("sunk", 1 - a, out.ship.cells.map((rc) => ({ r: rc[0], c: rc[1], res: "sunk" })), { actor: a, ship: out.ship.name });
        else
            setEv(out.res, 1 - a, [{ r, c, res: out.res }], { actor: a });
        if (checkWin(a)) return out.res;
        if (out.res === "miss" || out.res === "mine") passTurn(a);   // hit/sunk => same player keeps the turn
        return out.res;
    }
    function doStrike(a, r, c) {
        if (!inb(r, c)) return false;
        const p = state.players[a];
        const cells = plusCells(r, c).filter((rc) => !p.shots[key(rc[0], rc[1])]);
        if (!cells.length) return false;
        p.money -= COST.strike;
        let any = false; const fx = [];
        cells.forEach((rc) => {
            const o = resolveShot(a, rc[0], rc[1]);
            if (o.res === "hit" || o.res === "sunk") any = true;
            fx.push({ r: rc[0], c: rc[1], res: o.res });
        });
        const n = fx.filter((f) => f.res === "hit" || f.res === "sunk").length;
        setEv("strike", 1 - a, fx, { actor: a, n });
        if (checkWin(a)) return true;
        if (!any) passTurn(a);
        return true;
    }
    function doRadar(a, r, c) {
        if (!inb(r, c)) return false;
        const p = state.players[a], d = state.players[1 - a], grid = gridOf(d);
        p.money -= COST.radar;
        area3(r, c).forEach((rc) => {
            p.scans[key(rc[0], rc[1])] = grid[rc[0]][rc[1]] >= 0 ? 1
                : (d.mines.some((m) => m[0] === rc[0] && m[1] === rc[1]) ? 2 : 0);
        });
        setEv("radar", 1 - a, [{ r, c, res: "scan" }], { actor: a });
        passTurn(a);
        return true;
    }
    function doRepair(a) {
        const p = state.players[a], d = state.players[1 - a];
        const dmg = p.ships.filter((s) => s.cells && !s.sunk && s.hits > 0);
        if (!dmg.length || p.money < COST.repair) return false;
        const s = dmg.reduce((x, y) => (y.hits > x.hits ? y : x));
        p.money -= COST.repair; s.hits--;
        for (const rc of s.cells) {
            const k = key(rc[0], rc[1]);
            if (d.shots[k] === "hit") { delete d.shots[k]; break; }
        }
        setEv("repair", null, null, { actor: a, ship: s.name });
        return true;
    }
    function doMine(a, r, c) {
        const p = state.players[a];
        p.money -= COST.mine; p.mines.push([r, c]);
        setEv("mineplace", null, null, { actor: a });
    }
    function startBattle() {
        state.phase = "battle";
        state.turn = rand(2);   // random first turn
        setEv("start", null, null, { name: state.players[state.turn].name });
    }

    /* ---------- actions (host-authoritative) ---------- */
    function applyAction(action, actor) {
        if (!state || !action || typeof action !== "object") return;
        if (actor !== 0 && actor !== 1) return;
        const p = state.players[actor];
        switch (action.type) {
            case "hello":
                if (typeof action.name === "string" && action.name.trim()) p.name = action.name.trim().slice(0, 20);
                else return;
                break;
            case "place": {
                if (state.phase !== "setup" || p.ready) return;
                const s = p.ships[action.ship | 0];
                if (!s || s.cells) return;
                const r = action.r | 0, c = action.c | 0, h = !!action.horiz;
                if (!canPlace(gridOf(p), r, c, s.len, h)) return;
                s.cells = cellsOf(r, c, s.len, h); s.horiz = h;
                break;
            }
            case "auto":
                if (state.phase !== "setup" || p.ready) return;
                autoFleet(p);
                break;
            case "clear":
                if (state.phase !== "setup" || p.ready) return;
                p.ships.forEach((s) => { s.cells = null; s.hits = 0; s.sunk = false; s.horiz = true; });
                break;
            case "ready":
                if (state.phase !== "setup" || p.ready || !allPlaced(p)) return;
                p.ready = true;
                if (!online && actor === 0) {
                    const a = state.players[AI_SIDE];
                    autoFleet(a);
                    for (let i = 0; i < 2; i++) { const sp = mineSpot(AI_SIDE); if (sp) doMine(AI_SIDE, sp[0], sp[1]); }
                    a.ready = true;
                }
                if (state.players[0].ready && state.players[1].ready) startBattle();
                else setEv("ready", null, null, { name: p.name });
                break;
            case "mine": {
                const r = action.r | 0, c = action.c | 0;
                const phaseOk = state.phase === "setup" ? !p.ready : (state.phase === "battle" && state.turn === actor);
                if (!phaseOk || !mineOk(actor, r, c)) return;
                doMine(actor, r, c);
                break;
            }
            case "radar":
                if (state.phase !== "battle" || state.turn !== actor || p.money < COST.radar) return;
                if (!doRadar(actor, action.r | 0, action.c | 0)) return;
                break;
            case "strike":
                if (state.phase !== "battle" || state.turn !== actor || p.money < COST.strike) return;
                if (!doStrike(actor, action.r | 0, action.c | 0)) return;
                break;
            case "repair":
                if (state.phase !== "battle" || state.turn !== actor) return;
                if (!doRepair(actor)) return;
                break;
            case "fire": {
                if (state.phase !== "battle" || state.turn !== actor) return;
                const r = action.r | 0, c = action.c | 0;
                if (!inb(r, c) || p.shots[key(r, c)]) return;
                doFire(actor, r, c);
                break;
            }
            default:
                return;
        }
        publish();
    }

    function publish() {
        render();
        if (online && room.isHost) room.publishState(state).catch(console.warn);
        if (!online) maybeAI();
    }
    function submitAction(action) {
        if (online && !room.isHost) { room.sendAction(action).catch(console.warn); return; }
        applyAction(action, mySide());
    }

    /* ---------- AI ---------- */
    function aiPick(a) {
        const p = state.players[a];
        const tried = (r, c) => Boolean(p.shots[key(r, c)]);
        const scanHits = [];
        Object.keys(p.scans).forEach((k) => {
            if (p.scans[k] === 1 && !p.shots[k]) { const pt = k.split(","); scanHits.push([+pt[0], +pt[1]]); }
        });
        if (scanHits.length) return scanHits[rand(scanHits.length)];
        const pend = [];
        Object.keys(p.shots).forEach((k) => {
            if (p.shots[k] === "hit") { const pt = k.split(","); pend.push([+pt[0], +pt[1]]); }
        });
        if (pend.length) {
            for (let i = 0; i < pend.length; i++)
                for (let j = i + 1; j < pend.length; j++) {
                    const r1 = pend[i][0], c1 = pend[i][1], r2 = pend[j][0], c2 = pend[j][1];
                    let cand = [];
                    if (r1 === r2) { const lo = Math.min(c1, c2), hi = Math.max(c1, c2); cand = [[r1, lo - 1], [r1, hi + 1]]; }
                    else if (c1 === c2) { const lo = Math.min(r1, r2), hi = Math.max(r1, r2); cand = [[lo - 1, c1], [hi + 1, c1]]; }
                    const ok = cand.filter((rc) => inb(rc[0], rc[1]) && !tried(rc[0], rc[1]));
                    if (ok.length) return ok[rand(ok.length)];
                }
            const opts = [];
            pend.forEach((rc) => ORTH.forEach((d) => {
                const r2 = rc[0] + d[0], c2 = rc[1] + d[1];
                if (inb(r2, c2) && !tried(r2, c2)) opts.push([r2, c2]);
            }));
            if (opts.length) return opts[rand(opts.length)];
        }
        let free = [];
        for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
            const v = p.scans[key(r, c)];
            if (!tried(r, c) && v !== 0 && v !== 2) free.push([r, c]);
        }
        if (!free.length)
            for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (!tried(r, c)) free.push([r, c]);
        if (!free.length) return null;
        const par = free.filter((rc) => (rc[0] + rc[1]) % 2 === 0);
        const pool = par.length ? par : free;
        return pool[rand(pool.length)];
    }
    function strikeCenter(a) {
        const p = state.players[a], pend = [], sh = [];
        Object.keys(p.shots).forEach((k) => {
            if (p.shots[k] === "hit") { const pt = k.split(","); pend.push([+pt[0], +pt[1]]); }
        });
        if (pend.length) return pend[rand(pend.length)];
        Object.keys(p.scans).forEach((k) => {
            if (p.scans[k] === 1 && !p.shots[k]) { const pt = k.split(","); sh.push([+pt[0], +pt[1]]); }
        });
        return sh.length ? sh[rand(sh.length)] : null;
    }
    function aiTurn() {
        if (online || !state || destroyed || paused) return;
        if (state.phase !== "battle" || state.turn !== AI_SIDE || state.winner != null || cheats.freeze) return;
        const p = state.players[AI_SIDE];
        const dmg = p.ships.some((s) => s.cells && !s.sunk && s.hits > 0);
        if (dmg && p.money >= COST.repair && Math.random() < 0.45) doRepair(AI_SIDE);
        if (p.money >= COST.mine && p.mines.length < 4 && Math.random() < 0.15) {
            const sp = mineSpot(AI_SIDE); if (sp) doMine(AI_SIDE, sp[0], sp[1]);
        }
        const ctr = strikeCenter(AI_SIDE);
        if (ctr && p.money >= COST.strike && Math.random() < 0.5 && doStrike(AI_SIDE, ctr[0], ctr[1])) { publish(); return; }
        if (p.money >= COST.radar && Math.random() < 0.2) { doRadar(AI_SIDE, rand(N), rand(N)); publish(); return; }
        const pick = aiPick(AI_SIDE);
        if (pick) doFire(AI_SIDE, pick[0], pick[1]); else passTurn(AI_SIDE);
        publish();
    }
    function maybeAI() {
        if (online || !state || destroyed || paused) return;
        if (aiTimer) { clearTimeout(aiTimer); timers.delete(aiTimer); aiTimer = null; }
        if (state.phase === "battle" && state.turn === AI_SIDE && state.winner == null && !cheats.freeze)
            aiTimer = later(950, () => { aiTimer = null; aiTurn(); });
    }

    /* ---------- markup ---------- */
    /* ---------- shell (UI kit) ---------- */
    const ui = createGameShell(root, {
      prefix: "bsr",
      boardClass: "bs-stage",
      category: context.category || META.category,
      hud: { hiddenChips: ["turn", "round", "score", "best"] },
      info: [
        { raw: '<span class="gui-chip bs-chip status" data-status data-tone="idle">Ready</span>' },
        { raw: '<span class="gui-chip bs-chip" data-side hidden>You: P1</span>' },
        { raw: '<span class="gui-chip bs-chip">Credits<b data-hud="money">$60</b></span>' },
        { raw: '<span class="gui-chip bs-chip">Shots<b data-hud="shots">0</b></span>' },
        { raw: '<span class="gui-chip bs-chip">Hits<b data-hud="hits">0</b></span>' },
        { raw: '<span class="gui-chip bs-chip">Enemy<b data-hud="sunk">0/5</b></span>' },
        { raw: '<span class="gui-chip bs-chip warn" data-stun hidden>Enemy disabled</span>' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          const setup = mk("div", { class: "bs-bar", "data-setupbar": "" }, board);
          mk("div", { class: "bs-ships", "data-ships": "" }, setup);
          const row = mk("div", { class: "bs-row" }, setup);
          for (const [act, label] of [["rotate", "Rotate Â· T"], ["auto", "Auto"], ["clear", "Clear"], ["ready", "Start battle"]]) {
            const attrs = { class: act === "ready" ? "bs-b pri" : "bs-b", type: "button", "data-act": act };
            if (act === "rotate") attrs["data-rotate"] = "";
            if (act === "ready") { attrs["data-ready"] = ""; attrs.disabled = ""; }
            const b = mk("button", attrs, row);
            mk("span", { class: "gui-btn-label", text: label }, b);
          }
          const shop = mk("div", { class: "bs-bar bs-shop", "data-shopbar": "" }, board);
          for (const [buy, label, price] of [["mine", "Mine", "$20"], ["radar", "Radar", "$30"], ["strike", "Airstrike", "$50"], ["repair", "Repair", "$35"]]) {
            const b = mk("button", { class: "bs-b", type: "button", "data-buy": buy }, shop);
            b.append(document.createTextNode(label));
            mk("em", { text: price }, b);
          }
          const boards = mk("div", { class: "bs-boards" }, board);
          for (const [side, label] of [["you", "Your fleet"], ["foe", "Enemy waters"]]) {
            const col = mk("div", { class: "bs-col" }, boards);
            mk("div", { class: "bs-head", text: label }, col);
            const wrap = mk("div", { class: "bs-board", "data-board-side": side }, col);
            mk("svg", { viewBox: "0 0 320 320", role: "img", "aria-label": label }, wrap);
            mk("div", { class: "bs-fleet", "data-fleet": side }, col);
          }
          mk("div", { class: "bs-toasts", "data-toasts": "" }, board);
          return {};
        },
      },
      overlays: {
        cheat: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "close",
          cardActions: [
            { key: "cheat", value: "cash", label: "+ $500" },
            { key: "cheat", value: "reveal", label: "Reveal fleet" },
            { key: "cheat", value: "mines", label: "Reveal mines" },
            { key: "cheat", value: "freeze", label: "Freeze AI" },
            { key: "cheat", value: "snipe", label: "Guaranteed hit" },
            { key: "cheat", value: "stun", label: "Disable enemy" },
            { key: "cheat", value: "win", label: "Sink all Â· win", variant: "danger" },
          ],
        },
        pause: { title: "Paused", primary: "Resume", primaryAction: "resume" },
        over: {
          title: '<span data-el="overTitle">Victory</span>',
          body: '<p data-el="overStats"></p>',
          note: "Fleet report",
          primary: "Play again", primaryAction: "again",
        },
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Desktop", items: [
              "Select a ship, then click your grid to deploy it. Ships need a 1-cell gap.",
              '<span class="gui-kbd">T</span> rotate Â· <span class="gui-kbd">1â€“5</span> select ship Â· <span class="gui-kbd">Auto</span> deploys the fleet.',
              "Arrow keys / <span class=\"gui-kbd\">WASD</span> move the cursor Â· <span class=\"gui-kbd\">Enter</span> or click to fire.",
              "Right-click cancels targeting or rotates the selected ship.",
              '<span class="gui-kbd">H</span> help Â· <span class="gui-kbd">C</span> cheats Â· <span class="gui-kbd">P</span> pause Â· <span class="gui-kbd">R</span> restart.',
            ] },
            { title: "Mobile", items: [
              "Tap a ship, then tap your grid to deploy. Tap enemy waters to fire.",
              "Fleet and shop buttons sit directly above the two grids.",
            ] },
            { title: "Rules", items: [
              "Hits earn credits; sinking a ship pays a bonus and reveals it.",
              "A miss passes the turn; a hit lets you fire again.",
              "Mines skip the enemy's next turn, radar scans 3Ã—3 and airstrike hits a plus.",
              "Sink all five enemy ships before your own fleet is destroyed.",
              "Cheats, pause and restart are unavailable in multiplayer rooms.",
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
      },
    });

    /* ---------- board scaffolding ---------- */
    const boards = {};
    root.querySelectorAll(".bs-board").forEach((wrap) => {
        const side = wrap.dataset.boardSide;
        const svg = wrap.querySelector("svg");
        const cells = mk("g", {}, svg);
        for (let r = 0; r < N; r++)
            for (let c = 0; c < N; c++)
                mk("rect", { x: c * CS + 0.5, y: r * CS + 0.5, width: CS - 1, height: CS - 1, class: "bs-cell" }, cells);
        boards[side] = {
            wrap, svg,
            buffer: mk("g", {}, svg), ships: mk("g", {}, svg), icons: mk("g", {}, svg),
            marks: mk("g", {}, svg), ghost: mk("g", {}, svg), fx: mk("g", {}, svg)
        };
    });

    /* ---------- drawing ---------- */
    function shipArt(parent, s, style) {
        const b = box(s.cells);
        const L = s.len * CS - 10, W = CS * 0.6;
        const cx = (b.c0 + b.c1 + 1) * CS / 2, cy = (b.r0 + b.r1 + 1) * CS / 2;
        const tr = s.horiz
            ? "translate(" + (cx - L / 2) + "," + (cy - W / 2) + ")"
            : "translate(" + cx + "," + cy + ") rotate(90) translate(" + (-L / 2) + "," + (-W / 2) + ")";
        const g = mk("g", { transform: tr, class: "bs-shipart" + (style === "sunk" ? " sunk" : style === "ghost" ? " ghost" : "") }, parent);
        const hull = "M5 " + (W / 2) + " C5 " + (W * 0.14) + " 11 2 19 2 L " + (L - 20) + " 2 C " + (L - 9) + " 2 " + (L - 3) + " " + (W * 0.32) + " " + (L - 1) + " " + (W / 2) +
            " C " + (L - 3) + " " + (W * 0.68) + " " + (L - 9) + " " + (W - 2) + " " + (L - 20) + " " + (W - 2) + " L 19 " + (W - 2) + " C 11 " + (W - 2) + " 5 " + (W * 0.86) + " 5 " + (W / 2) + " Z";
        mk("path", { d: hull, class: "hull" }, g);
        mk("rect", { x: 13, y: W * 0.24, width: Math.max(6, L - 34), height: W * 0.52, rx: 3.5, class: "deck" }, g);
        mk("rect", { x: L * 0.4, y: W * 0.14, width: Math.max(10, L * 0.16), height: W * 0.72, rx: 2.5, class: "bridge" }, g);
        mk("circle", { cx: L * 0.22, cy: W / 2, r: W * 0.17, class: "turret" }, g);
        mk("line", { x1: L * 0.22, y1: W / 2, x2: L * 0.22 + W * 0.34, y2: W / 2, class: "barrel" }, g);
        if (s.len > 2) {
            mk("circle", { cx: L * 0.72, cy: W / 2, r: W * 0.15, class: "turret" }, g);
            mk("line", { x1: L * 0.72, y1: W / 2, x2: L * 0.72 + W * 0.3, y2: W / 2, class: "barrel" }, g);
        }
        mk("circle", { cx: L * 0.48, cy: W * 0.5, r: 1.6, class: "mast" }, g);
        return g;
    }
    function bufferRect(parent, cells, cls) {
        const b = box(cells);
        const x0 = Math.max(0, b.c0 - 1), y0 = Math.max(0, b.r0 - 1);
        const x1 = Math.min(N - 1, b.c1 + 1), y1 = Math.min(N - 1, b.r1 + 1);
        mk("rect", { x: x0 * CS + 1.5, y: y0 * CS + 1.5, width: (x1 - x0 + 1) * CS - 3, height: (y1 - y0 + 1) * CS - 3, rx: 7, class: cls || "bs-buffer" }, parent);
    }
    function flame(parent, r, c) {
        const g = mk("g", { transform: "translate(" + (c * CS + CS / 2) + "," + (r * CS + CS / 2) + ")" }, parent);
        mk("path", { d: "M0 -11 C4 -6 8.5 -3.5 8.5 3 A8.5 8.5 0 0 1 -8.5 3 C-8.5 -3.5 -4 -6 0 -11 Z", fill: "#fb923c" }, g);
        mk("path", { d: "M0 -3 C2.4 -0.5 3.6 1.4 3.2 3.6 A3.6 3.6 0 0 1 -3.2 3.6 C-3.6 1.4 -2.4 -0.5 0 -3 Z", fill: "#fde047" }, g);
    }
    function mineIcon(parent, r, c) {
        const g = mk("g", { transform: "translate(" + (c * CS + CS / 2) + "," + (r * CS + CS / 2) + ")" }, parent);
        for (let i = 0; i < 8; i++) {
            const a = i * Math.PI / 4;
            mk("line", { x1: Math.cos(a) * 4.5, y1: Math.sin(a) * 4.5, x2: Math.cos(a) * 8, y2: Math.sin(a) * 8, class: "bs-spike" }, g);
        }
        mk("circle", { r: 4.6, class: "bs-mine" }, g);
    }
    function scanMark(parent, r, c, v) {
        const x = c * CS + CS / 2, y = r * CS + CS / 2;
        if (v === 1) mk("path", { d: "M" + x + " " + (y - 5) + " L" + (x + 5) + " " + y + " L" + x + " " + (y + 5) + " L" + (x - 5) + " " + y + " Z", class: "bs-scan1" }, parent);
        else if (v === 2) {
            mk("line", { x1: x - 4, y1: y - 4, x2: x + 4, y2: y + 4, class: "bs-scan2" }, parent);
            mk("line", { x1: x - 4, y1: y + 4, x2: x + 4, y2: y - 4, class: "bs-scan2" }, parent);
        } else mk("circle", { cx: x, cy: y, r: 1.6, class: "bs-scan0" }, parent);
    }
    function drawMarks(parent, shots) {
        Object.keys(shots).forEach((k) => {
            const pt = k.split(","), r = +pt[0], c = +pt[1];
            if (shots[k] === "miss") mk("circle", { cx: c * CS + CS / 2, cy: r * CS + CS / 2, r: 3.2, class: "bs-missdot" }, parent);
            else flame(parent, r, c);
        });
    }
    function renderBoard(screen) {
        const B = boards[screen];
        const owner = screen === "you" ? mySide() : 1 - mySide();
        const p = state.players[owner], enemy = state.players[1 - owner];
        B.buffer.innerHTML = ""; B.ships.innerHTML = ""; B.icons.innerHTML = ""; B.marks.innerHTML = "";
        if (screen === "you") {
            p.ships.forEach((s) => {
                if (!s.cells) return;
                bufferRect(B.buffer, s.cells);
                shipArt(B.ships, s, s.sunk ? "sunk" : "own");
            });
            p.mines.forEach((m) => mineIcon(B.icons, m[0], m[1]));
            drawMarks(B.marks, enemy.shots);
        } else {
            p.ships.forEach((s) => {
                if (!s.cells) return;
                if (s.sunk) shipArt(B.ships, s, "sunk");
                else if (!online && cheats.reveal) shipArt(B.ships, s, "ghost");
            });
            if (!online && cheats.mines) p.mines.forEach((m) => mineIcon(B.icons, m[0], m[1]));
            Object.keys(enemy.scans).forEach((k) => {
                const pt = k.split(",");
                scanMark(B.icons, +pt[0], +pt[1], enemy.scans[k]);
            });
            drawMarks(B.marks, enemy.shots);
        }
    }
    const activeScreen = () => state.phase === "setup" ? "you" : aim === "mine" ? "you" : "foe";
    function renderGhost() {
        boards.you.ghost.innerHTML = ""; boards.foe.ghost.innerHTML = "";
        if (!state) return;
        const p = me(), phase = state.phase;
        if (cursorOn && phase !== "over")
            mk("rect", { x: cursor.c * CS + 1.5, y: cursor.r * CS + 1.5, width: CS - 3, height: CS - 3, rx: 4, class: "bs-cursor" }, boards[activeScreen()].ghost);
        if (phase === "setup") {
            const cell = hover.you || (cursorOn ? cursor : null);
            const s = p.ships[sel];
            if (cell && s && !s.cells && !p.ready) {
                const h = orient === "H", ok = canPlace(gridOf(p), cell.r, cell.c, s.len, h);
                for (let i = 0; i < s.len; i++) {
                    const rr = h ? cell.r : cell.r + i, cc = h ? cell.c + i : cell.c;
                    if (!inb(rr, cc)) continue;
                    mk("rect", { x: cc * CS + 3, y: rr * CS + 3, width: CS - 6, height: CS - 6, rx: 5, class: ok ? "bs-g-ok" : "bs-g-bad" }, boards.you.ghost);
                }
                const cs = cellsOf(cell.r, cell.c, s.len, h);
                if (cs) bufferRect(boards.you.ghost, cs, ok ? "bs-gb-ok" : "bs-gb-bad");
            }
        } else if (aim === "mine") {
            const cell = hover.you || (cursorOn ? cursor : null);
            if (cell) mk("rect", { x: cell.c * CS + 3, y: cell.r * CS + 3, width: CS - 6, height: CS - 6, rx: 5, class: mineOk(mySide(), cell.r, cell.c) ? "bs-g-ok" : "bs-g-bad" }, boards.you.ghost);
        } else if (aim === "radar" || aim === "strike") {
            const cell = hover.foe || (cursorOn ? cursor : null);
            if (cell) {
                const list = aim === "radar" ? area3(cell.r, cell.c) : plusCells(cell.r, cell.c);
                list.forEach((rc) => mk("rect", { x: rc[1] * CS + 3, y: rc[0] * CS + 3, width: CS - 6, height: CS - 6, rx: 5, class: "bs-g-aim" }, boards.foe.ghost));
            }
        }
    }
    function renderFleets() {
        [["you", me()], ["foe", foe()]].forEach((pair) => {
            const boxEl = root.querySelector('[data-fleet="' + pair[0] + '"]');
            boxEl.innerHTML = "";
            pair[1].ships.forEach((s) => {
                const row = document.createElement("div");
                row.className = "bs-frow" + (s.sunk ? " sunk" : "");
                const nm = document.createElement("span");
                nm.textContent = s.name;
                const pips = document.createElement("span");
                pips.className = "bs-pips";
                for (let i = 0; i < s.len; i++) {
                    const dot = document.createElement("i");
                    if (i < s.hits) dot.className = "on";
                    pips.appendChild(dot);
                }
                row.appendChild(nm); row.appendChild(pips);
                boxEl.appendChild(row);
            });
        });
    }
    function renderHud() {
        const p = me(), d = foe();
        const shots = Object.keys(p.shots).length;
        const hits = Object.keys(p.shots).filter((k) => p.shots[k] !== "miss").length;
        $('[data-hud="money"]').textContent = "$" + p.money;
        $('[data-hud="shots"]').textContent = shots;
        $('[data-hud="hits"]').textContent = hits;
        $('[data-hud="sunk"]').textContent = d.ships.filter((s) => s.sunk).length + "/5";
        const sideChip = $("[data-side]");
        sideChip.hidden = !online;
        sideChip.textContent = "You: P" + (mySide() + 1);
        $("[data-stun]").hidden = !d.stun;
        let text, tone;
        if (state.phase === "setup") { text = p.ready ? "Waiting for opponent" : "Deploy your fleet"; tone = "idle"; }
        else if (state.phase === "over") { text = state.winner === mySide() ? "Victory" : "Defeat"; tone = state.winner === mySide() ? "you" : "foe"; }
        else if (aim) { text = { mine: "Place mine on your waters", radar: "Pick radar center (3Ã—3)", strike: "Pick airstrike center (+)" }[aim]; tone = "you"; }
        else if (state.turn === mySide()) { text = "Your turn â€” fire"; tone = "you"; }
        else { text = state.players[state.turn].name + " is aimingâ€¦"; tone = "foe"; }
        const statusChip = $("[data-status]");
        statusChip.textContent = text;
        statusChip.dataset.tone = tone;
        boards.foe.wrap.classList.toggle("aim", state.phase === "battle" && state.turn === mySide() && !aim);
        boards.you.wrap.classList.toggle("aim", (state.phase === "setup" && !p.ready) || aim === "mine");
    }
    function renderSetup() {
        const bar = $("[data-setupbar]");
        bar.hidden = state.phase !== "setup";
        if (bar.hidden) return;
        const p = me(), boxEl = $("[data-ships]");
        boxEl.innerHTML = "";
        p.ships.forEach((s, i) => {
            const b = document.createElement("button");
            b.type = "button";
            b.className = "bs-ship" + (i === sel && !s.cells ? " sel" : "") + (s.cells ? " done" : "");
            b.dataset.ship = i;
            b.disabled = Boolean(s.cells) || p.ready;
            b.textContent = s.name + " Â· " + s.len;
            boxEl.appendChild(b);
        });
        const rotateLabel = $("[data-rotate] .gui-btn-label");
        if (rotateLabel) rotateLabel.textContent = "Rotate · " + orient + " (T)";
        ["rotate", "auto", "clear"].forEach((a) => {
            const b = root.querySelector('[data-act="' + a + '"]');
            if (b) b.disabled = p.ready;
        });
        const rd = $("[data-ready]");
        rd.disabled = !allPlaced(p) || p.ready;
        rd.textContent = p.ready ? "Waitingâ€¦" : online ? "Ready" : "Start battle";
    }
    function renderShop() {
        const bar = $("[data-shopbar]");
        bar.hidden = state.phase === "over";
        if (bar.hidden) return;
        const p = me();
        const myTurn = state.phase === "battle" && state.turn === mySide();
        const canMine = ((state.phase === "setup" && !p.ready) || myTurn) && p.money >= COST.mine;
        const dmg = p.ships.some((s) => s.cells && !s.sunk && s.hits > 0);
        bar.querySelectorAll("[data-buy]").forEach((b) => {
            const it = b.dataset.buy;
            const ok = it === "mine" ? canMine
                : it === "repair" ? (myTurn && p.money >= COST.repair && dmg)
                    : (myTurn && p.money >= COST[it]);
            b.disabled = !ok;
            b.classList.toggle("on", aim === it);
        });
    }
    function renderCheats() {
        $("[data-cheats]").hidden = online;
        $("[data-restart]").hidden = online;
        $("[data-pause]").hidden = online;
        const panel = $('[data-ov="cheat"]');
        panel.querySelector('[data-cheat="reveal"]').classList.toggle("on", cheats.reveal);
        panel.querySelector('[data-cheat="mines"]').classList.toggle("on", cheats.mines);
        panel.querySelector('[data-cheat="freeze"]').classList.toggle("on", cheats.freeze);
    }
    function syncOverlays() {
        const over = Boolean(state && state.phase === "over");
        $('[data-ov="help"]').hidden = !helpOpen;
        $('[data-ov="cheat"]').hidden = online || !cheatOpen || helpOpen;
        $('[data-ov="pause"]').hidden = online || !paused || helpOpen || cheatOpen;
        $('[data-ov="over"]').hidden = !over || helpOpen || cheatOpen || paused;
        ui.setButton("pause", { label: paused ? "Resume" : "Pause" });
        $("[data-pause]").setAttribute("title", paused ? "Resume (P)" : "Pause (P)");
        const cbtn = $("[data-cheats]");
        if (cbtn) cbtn.classList.toggle("on", cheatOpen || Object.keys(cheats).some((k) => cheats[k]));
    }
    function renderOver() {
        if (!state || state.phase !== "over") return;
        const win = state.winner === mySide();
        const t = $('[data-el="overTitle"]');
        t.textContent = win ? "Victory" : "Defeat";
        t.className = win ? "win" : "lose";
        const p = me();
        const shots = Object.keys(p.shots).length;
        const hits = Object.keys(p.shots).filter((k) => p.shots[k] !== "miss").length;
        $('[data-el="overStats"]').textContent = "Shots " + shots + " · Hits " + hits + " · Accuracy " +
            (shots ? Math.round(hits / shots * 100) : 0) + "% Â· Credits $" + p.money;
        $("[data-again]").hidden = online;
    }
    function evText(ev) {
        const mine = ev.actor === mySide();
        const an = ev.actor != null ? state.players[ev.actor].name : "";
        let text = "", kind = "info";
        switch (ev.type) {
            case "hit": text = mine ? "Hit â€” fire again!" : an + " hit your fleet"; kind = mine ? "good" : "bad"; break;
            case "miss": text = mine ? "Miss" : an + " missed"; break;
            case "mine": text = mine ? "You triggered a mine â€” next turn lost" : an + " triggered your mine!"; kind = mine ? "bad" : "good"; break;
            case "sunk": text = (mine ? "You sank the enemy " : an + " sank your ") + ev.ship + "!"; kind = mine ? "good" : "bad"; break;
            case "strike": text = (mine ? "Airstrike â€” " : an + " airstrike â€” ") + ev.n + " hit" + (ev.n === 1 ? "" : "s"); kind = (ev.n > 0) === mine ? "good" : "bad"; break;
            case "radar": text = mine ? "Radar sweep complete" : an + " used radar"; break;
            case "repair": text = (mine ? "You repaired your " : an + " repaired its ") + ev.ship; kind = mine ? "good" : "bad"; break;
            case "mineplace": text = mine ? "Mine deployed" : an + " deployed a mine"; break;
            case "ready": text = ev.name + " is ready"; break;
            case "start": text = ev.name + " fires first"; break;
            case "over": text = ev.winner === mySide() ? "Victory â€” enemy fleet destroyed" : "Defeat â€” your fleet was destroyed"; kind = ev.winner === mySide() ? "good" : "bad"; break;
            case "cheat": text = ev.text || ""; kind = ev.kind || "good"; break;
        }
        if (ev.stunned) text += " Â· " + ev.stunned + " is disabled";
        return { text, kind };
    }
    function render() {
        if (!state) { $("[data-status]").textContent = "Connectingâ€¦"; syncOverlays(); return; }
        const p = me();
        if (state.phase === "setup" && p.ships[sel] && p.ships[sel].cells) {
            const n = p.ships.findIndex((s) => !s.cells);
            if (n >= 0) sel = n;
        }
        if (state.phase === "over" && aim) aim = null;
        renderHud(); renderSetup(); renderShop();
        renderBoard("you"); renderBoard("foe");
        renderFleets(); renderGhost(); renderOver(); renderCheats(); syncOverlays();
        const ev = state.ev;
        if (ev && ev.id !== seenEv) {
            seenEv = ev.id;
            const t = evText(ev);
            if (t.text) toast(t.text, t.kind);
            spawnFx(ev);
        }
    }

    /* ---------- toasts & fx ---------- */
    function toast(msg, kind) {
        const boxEl = $("[data-toasts]");
        const t = document.createElement("div");
        t.className = "bs-toast" + (kind && kind !== "info" ? " " + kind : "");
        t.textContent = msg;
        boxEl.appendChild(t);
        while (boxEl.children.length > 3) boxEl.firstChild.remove();
        later(2600, () => t.remove());
    }
    const FLAME_D = "M0 -11 C4 -6 8.5 -3.5 8.5 3 A8.5 8.5 0 0 1 -8.5 3 C-8.5 -3.5 -4 -6 0 -11 Z";
    function fxAt(screen, cell) {
        const g = mk("g", { transform: "translate(" + (cell.c * CS + CS / 2) + "," + (cell.r * CS + CS / 2) + ")", class: "bs-fx fx-" + cell.res }, boards[screen].fx);
        if (cell.res === "miss") {
            mk("circle", { r: 10, class: "ring r1" }, g);
            mk("circle", { r: 10, class: "ring r2" }, g);
            mk("circle", { r: 2.5, class: "splash" }, g);
        } else if (cell.res === "hit" || cell.res === "sunk") {
            mk("circle", { r: 12, class: "flash" }, g);
            mk("circle", { r: 10, class: "ring r1" }, g);
            mk("path", { d: FLAME_D, class: "boom" }, g);
            mk("circle", { r: 3, cx: -4, cy: -6, class: "smoke s1" }, g);
            mk("circle", { r: 2.4, cx: 5, cy: -8, class: "smoke s2" }, g);
            if (cell.res === "sunk") mk("circle", { r: 13, class: "ring sink" }, g);
        } else if (cell.res === "scan" || cell.res === "repair") {
            mk("circle", { r: 14, class: "ring" }, g);
        } else if (cell.res === "mine") {
            mk("circle", { r: 12, class: "flash" }, g);
            mk("circle", { r: 11, class: "ring r1" }, g);
        }
        later(1700, () => g.remove());
    }
    function spawnFx(ev) {
        if (ev.type === "repair") {
            if (ev.actor === mySide()) {
                const s = me().ships.find((x) => x.name === ev.ship);
                if (s && s.cells) fxAt("you", { r: s.cells[0][0], c: s.cells[0][1], res: "repair" });
            }
            return;
        }
        if (ev.type === "mineplace") {
            if (ev.actor === mySide() && me().mines.length) {
                const m = me().mines[me().mines.length - 1];
                fxAt("you", { r: m[0], c: m[1], res: "mine" });
            }
            return;
        }
        if (!ev.cells || ev.board == null) return;
        const screen = ev.board === mySide() ? "you" : "foe";
        ev.cells.forEach((cell, i) => later(i * 140, () => { if (!destroyed) fxAt(screen, cell); }));
    }

    /* ---------- cheats (offline only) ---------- */
    function runCheat(kind) {
        if (online || !state) return;
        const p = state.players[0], d = state.players[1];
        if (kind === "cash") { p.money += 500; setEv("cheat", null, null, { text: "+ $500 credits", kind: "good" }); }
        else if (kind === "reveal") cheats.reveal = !cheats.reveal;
        else if (kind === "mines") cheats.mines = !cheats.mines;
        else if (kind === "freeze") { cheats.freeze = !cheats.freeze; if (!cheats.freeze) maybeAI(); }
        else if (kind === "stun") {
            if (state.phase !== "battle") { toast("Start a battle first", "bad"); return; }
            d.stun = true; setEv("cheat", null, null, { text: "Enemy will skip its next turn", kind: "good" });
        } else if (kind === "snipe") {
            if (state.phase !== "battle" || state.turn !== 0) { toast("Only on your battle turn", "bad"); return; }
            const opts = [];
            d.ships.forEach((s) => {
                if (s.cells && !s.sunk) s.cells.forEach((rc) => { if (!p.shots[key(rc[0], rc[1])]) opts.push(rc); });
            });
            if (!opts.length) return;
            const rc = opts[rand(opts.length)];
            doFire(0, rc[0], rc[1]);
        } else if (kind === "win") {
            if (state.phase !== "battle") { toast("Start a battle first", "bad"); return; }
            d.ships.forEach((s) => {
                if (!s.cells) return;
                s.sunk = true; s.hits = s.len;
                s.cells.forEach((rc) => { p.shots[key(rc[0], rc[1])] = "sunk"; });
            });
            checkWin(0);
        }
        publish();
    }

    /* ---------- input ---------- */
    function cellFromEvent(bw, e) {
        const svg = bw.querySelector("svg"), rect = svg.getBoundingClientRect();
        if (!rect.width || !rect.height) return null;
        /* SVG keeps its 1:1 viewBox ratio (meet), so map through the letterboxed viewport. */
        const scale = Math.min(rect.width, rect.height) / VB;
        const ox = (rect.width - VB * scale) / 2, oy = (rect.height - VB * scale) / 2;
        const x = (e.clientX - rect.left - ox) / scale;
        const y = (e.clientY - rect.top - oy) / scale;
        const c = Math.floor(x / CS), r = Math.floor(y / CS);
        return inb(r, c) ? { r, c } : null;
    }
    function activateCell(screen, r, c) {
        if (!state || helpOpen || cheatOpen || paused) return;
        const side = mySide(), p = state.players[side];
        if (screen === "you") {
            if (state.phase === "setup" && !p.ready) {
                const s = p.ships[sel];
                if (!s || s.cells) return;
                if (!canPlace(gridOf(p), r, c, s.len, orient === "H")) { toast("Cannot place there â€” keep a 1-cell gap", "bad"); return; }
                submitAction({ type: "place", ship: sel, r, c, horiz: orient === "H" });
                return;
            }
            if (aim === "mine") {
                if (!mineOk(side, r, c)) { toast("Invalid mine spot", "bad"); return; }
                aim = null;
                submitAction({ type: "mine", r, c });
                render();
                return;
            }
            return;
        }
        if (state.phase !== "battle" || state.turn !== side || state.winner != null) return;
        if (aim === "radar") { aim = null; submitAction({ type: "radar", r, c }); render(); return; }
        if (aim === "strike") { aim = null; submitAction({ type: "strike", r, c }); render(); return; }
        if (p.shots[key(r, c)]) { toast("Already fired there"); return; }
        submitAction({ type: "fire", r, c });
    }
    function buy(item) {
        if (!state || helpOpen || cheatOpen || paused) return;
        const p = me();
        if (p.money < COST[item]) { toast("Not enough credits", "bad"); return; }
        if (item === "repair") { submitAction({ type: "repair" }); return; }
        if (item !== "mine" && (state.phase !== "battle" || state.turn !== mySide())) { toast("Only on your battle turn", "bad"); return; }
        aim = aim === item ? null : item;
        render();
    }
    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatOpen = false;
        aim = null;
        render();
    }
    function setPaused(on) {
        if (online || !state) return;
        on = typeof on === "boolean" ? on : !paused;
        if (paused === on) return;
        paused = on;
        if (paused) { aim = null; pauseTimers(); }
        else resumeTimers();
        render();
    }
    function handleAct(act) {
        if (act === "restart") { restart(); return; }
        if (act === "cheats") { if (!online) { cheatOpen = !cheatOpen; renderCheats(); syncOverlays(); } return; }
        if (!state || helpOpen || cheatOpen || paused) return;
        if (act === "rotate") { if (state.phase === "setup") { orient = orient === "H" ? "V" : "H"; renderSetup(); renderGhost(); } return; }
        if (act === "auto") { if (state.phase === "setup") submitAction({ type: "auto" }); return; }
        if (act === "clear") { if (state.phase === "setup") submitAction({ type: "clear" }); return; }
        if (act === "ready") { if (state.phase === "setup" && allPlaced(me())) submitAction({ type: "ready" }); return; }
    }
    function handleClick(event) {
        const el = event.target;
        if (!el || !el.closest) return;
        if (el.closest("[data-help]")) { toggleHelp(); return; }
        if (el.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (el.closest("[data-exit]")) { onExit(); return; }
        if (el.closest("[data-cheats]")) { if (!online) { cheatOpen = !cheatOpen; render(); } return; }
        if (el.closest("[data-close]")) { cheatOpen = false; render(); return; }
        if (el.closest("[data-pause]")) { setPaused(); return; }
        if (el.closest("[data-resume]")) { setPaused(false); return; }
        if (el.closest("[data-restart]") || el.closest("[data-again]")) { restart(); return; }
        if (helpOpen || cheatOpen || paused) return;
        const btn = el.closest("button");
        if (btn) {
            if (btn.dataset.act) { handleAct(btn.dataset.act); return; }
            if (btn.dataset.ship != null) {
                const i = +btn.dataset.ship, p = state && state.players[mySide()];
                if (p && p.ships[i] && !p.ships[i].cells) { sel = i; renderSetup(); renderGhost(); }
                return;
            }
            if (btn.dataset.buy) { buy(btn.dataset.buy); return; }
            if (btn.dataset.cheat) { runCheat(btn.dataset.cheat); return; }
            return;
        }
        const bw = el.closest(".bs-board");
        if (bw && state) {
            const cell = cellFromEvent(bw, event);
            if (cell) activateCell(bw.dataset.boardSide, cell.r, cell.c);
        }
    }
    function handleCtx(e) {
        const bw = e.target.closest ? e.target.closest(".bs-board") : null;
        if (!bw) return;
        e.preventDefault();                      // right mouse button = rotate / cancel targeting
        if (!state || helpOpen || cheatOpen || paused) return;
        if (aim) { aim = null; render(); return; }
        if (state.phase === "setup" && bw.dataset.boardSide === "you") {
            orient = orient === "H" ? "V" : "H";
            renderSetup(); renderGhost();
        }
    }
    function handleMove(e) {
        if (!state || helpOpen || cheatOpen || paused) return;
        const bw = e.target.closest ? e.target.closest(".bs-board") : null;
        hover.you = null; hover.foe = null;
        if (bw) {
            const cell = cellFromEvent(bw, e);
            if (cell) { hover[bw.dataset.boardSide] = cell; cursor = { r: cell.r, c: cell.c }; }
        }
        renderGhost();
    }
    function handleKey(e) {
        if (destroyed || !root.isConnected || !state) return;
        const t = e.target;
        if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA")) return;
        const k = e.key, c = e.code || "";
        const hit = (code, letter) => c === code || k === letter || k === letter.toUpperCase();
        /* HUD shortcut priority: help â†’ cheats â†’ pause â†’ Escape â†’ game actions. */
        if (hit("KeyH", "h")) { toggleHelp(); e.preventDefault(); return; }
        if (hit("KeyC", "c")) { if (!online && !helpOpen) { cheatOpen = !cheatOpen; aim = null; render(); } e.preventDefault(); return; }
        if (hit("KeyP", "p")) { if (!helpOpen) setPaused(); e.preventDefault(); return; }
        if (hit("KeyR", "r")) { if (!helpOpen && !cheatOpen) restart(); e.preventDefault(); return; }
        if (helpOpen || cheatOpen || paused) {
            if (k === "Escape") {
                if (helpOpen) toggleHelp(false);
                else if (cheatOpen) { cheatOpen = false; render(); }
                else setPaused(false);
                e.preventDefault();
            }
            return;
        }
        const move = (dr, dc) => {
            cursor.r = Math.min(N - 1, Math.max(0, cursor.r + dr));
            cursor.c = Math.min(N - 1, Math.max(0, cursor.c + dc));
            cursorOn = true; hover.you = null; hover.foe = null;
            renderGhost(); e.preventDefault();
        };
        if (k === "ArrowUp" || k === "w" || k === "W") return move(-1, 0);
        if (k === "ArrowDown" || k === "s" || k === "S") return move(1, 0);
        if (k === "ArrowLeft" || k === "a" || k === "A") return move(0, -1);
        if (k === "ArrowRight" || k === "d" || k === "D") return move(0, 1);
        if (k === "t" || k === "T") {
            if (state.phase === "setup") { orient = orient === "H" ? "V" : "H"; renderSetup(); renderGhost(); e.preventDefault(); }
            return;
        }
        if (k === "Enter" || k === " ") { cursorOn = true; activateCell(activeScreen(), cursor.r, cursor.c); renderGhost(); e.preventDefault(); return; }
        if (k >= "1" && k <= "5") {
            const i = +k - 1, p = me();
            if (state.phase === "setup" && p.ships[i] && !p.ships[i].cells) { sel = i; renderSetup(); renderGhost(); }
            return;
        }
        if (k === "Escape") { if (aim) { aim = null; render(); } return; }
    }
    function restart() {
        if (online) return;
        clearTimers();
        if (aiTimer) { clearTimeout(aiTimer); aiTimer = null; }
        paused = false; cheatOpen = false; helpOpen = false;
        aim = null; sel = 0; orient = "H"; seenEv = 0; cursorOn = false;
        boards.you.fx.innerHTML = ""; boards.foe.fx.innerHTML = "";
        $("[data-toasts]").innerHTML = "";
        state = newState();
        render();
    }

    /* ---------- wiring ---------- */
    root.addEventListener("click", handleClick);
    root.addEventListener("contextmenu", handleCtx);
    root.addEventListener("pointermove", handleMove);
    document.addEventListener("keydown", handleKey);

    if (online) {
        watch(room.onRoom((nextRoom) => { roomData = nextRoom; render(); }));
        if (room.isHost) {
            state = newState();
            publish();
            watch(room.onAction((action) => applyAction(action, 1 - state.hostSide))); // guest side is randomized
        } else {
            watch(room.onState((nextState) => { state = nextState; render(); }));
            submitAction({ type: "hello", name: playerName });
        }
    } else {
        state = newState();
        render();
    }

    return {
        destroy() {
            destroyed = true;
            root.removeEventListener("click", handleClick);
            root.removeEventListener("contextmenu", handleCtx);
            root.removeEventListener("pointermove", handleMove);
            document.removeEventListener("keydown", handleKey);
            clearTimers();
            if (aiTimer) { clearTimeout(aiTimer); aiTimer = null; }
            subs.forEach((u) => { try { u(); } catch (err) { /* ignore */ } });
            root.replaceChildren();
        }
    };
}

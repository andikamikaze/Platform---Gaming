/* ==== GAME: ludo.js ==== */
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- ludo (.ludo-app / data-ludo) ---- */
.game-app[data-ludo].game-fill > .ludo-board[data-board]{
  position:relative;display:flex;align-items:center;justify-content:center;
  flex:1 1 auto;min-height:320px;min-width:0;aspect-ratio:auto;
  padding:84px clamp(8px,1.5vw,14px) clamp(8px,1.5vw,14px);
  border:1px solid var(--gui-line);border-radius:12px;
  background:var(--gui-surface-soft);overflow:hidden;
}
.game-app[data-ludo].game-fill > .ludo-board[data-board]:has(.gui-ov:not([hidden])){
  flex:0 0 auto;min-height:min(70dvh,620px);
}
.game-app[data-ludo] [data-board] .gui-board-top{z-index:3}
.game-app[data-ludo] [data-board] .gui-ov{z-index:4}
.game-app[data-ludo] .ludo-map{
  display:block;width:100%;height:auto;max-width:min(100%,72dvh,620px);max-height:100%;
  aspect-ratio:1/1;touch-action:manipulation;user-select:none;-webkit-user-select:none;
}
.game-app[data-ludo] .gui-info{align-items:center;gap:8px}
.game-app[data-ludo] .ludo-chip{display:inline-flex;align-items:center;gap:6px}
.game-app[data-ludo] .ludo-status-dot{width:8px;height:8px;border-radius:50%;background:var(--gui-muted);flex:none}
.game-app[data-ludo] .ludo-die-wrap{gap:8px;padding:4px 8px 4px 4px}
.game-app[data-ludo] .ludo-die-btn{
  display:inline-grid;place-items:center;width:38px;height:38px;padding:0;
  border:1px solid var(--gui-line);border-radius:10px;background:var(--gui-surface);
  cursor:pointer;transition:border-color .15s,transform .12s,background .15s;
}
.game-app[data-ludo] .ludo-die-btn:hover:not(:disabled){border-color:var(--gui-accent);background:var(--gui-accent-soft)}
.game-app[data-ludo] .ludo-die-btn:disabled{opacity:.55;cursor:not-allowed}
.game-app[data-ludo] .ludo-die-btn.armed{border-color:var(--gui-accent);box-shadow:0 0 0 2px var(--gui-accent-soft)}
.game-app[data-ludo] .ludo-die-btn.pop{animation:ludo-pop .18s ease-out}
@keyframes ludo-pop{0%{transform:scale(.92)}60%{transform:scale(1.04)}100%{transform:scale(1)}}
.game-app[data-ludo] .ludo-die{display:block;width:28px;height:28px}
.game-app[data-ludo] .ludo-force{font:700 10px/1 ui-monospace,monospace;color:var(--gui-accent);white-space:nowrap}
.game-app[data-ludo] .ludo-players{display:inline-flex;align-items:center;gap:8px;flex-wrap:wrap}
.game-app[data-ludo] .ludo-pchip{
  display:inline-flex;align-items:center;gap:6px;padding:4px 10px;
  border:1px solid var(--gui-line);border-radius:999px;background:var(--gui-surface);
  color:var(--gui-muted);font:600 10px/1 ui-monospace,monospace;white-space:nowrap;
}
.game-app[data-ludo] .ludo-pchip.active{border-color:color-mix(in srgb,var(--pc) 55%,var(--gui-line));color:var(--gui-ink);background:color-mix(in srgb,var(--pc) 10%,var(--gui-surface))}
.game-app[data-ludo] .ludo-dot{width:8px;height:8px;border-radius:50%;background:var(--pc);flex:none}
.game-app[data-ludo] .ludo-pname{color:var(--gui-ink);font-weight:700}
.game-app[data-ludo] .ludo-pstat b{color:var(--gui-ink);font-variant-numeric:tabular-nums}
.game-app[data-ludo] .ludo-msg{flex:1 1 160px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--gui-muted)}
.game-app[data-ludo] .ludo-pawn{cursor:default}
.game-app[data-ludo] .ludo-pawn .ring{opacity:0;transition:opacity .12s}
.game-app[data-ludo] .ludo-pawn.movable{cursor:pointer}
.game-app[data-ludo] .ludo-pawn.movable .ring{opacity:1;animation:ludo-ring 1s ease-in-out infinite}
@keyframes ludo-ring{50%{opacity:.35}}
.game-app[data-ludo] .ludo-ov-sub{margin:0;font:600 12px/1.6 ui-monospace,monospace;color:var(--gui-muted)}
@media (max-width:640px){
  .game-app[data-ludo] .gui-info{gap:6px}
  .game-app[data-ludo] .ludo-die-btn{width:34px;height:34px}
  .game-app[data-ludo] .ludo-die{width:24px;height:24px}
  .game-app[data-ludo] .ludo-pchip{padding:3px 8px;font-size:9px}
  .game-app[data-ludo] .ludo-msg{flex-basis:100%;white-space:normal}
}
@media (prefers-reduced-motion:reduce){
  .game-app[data-ludo] .ludo-die-btn.pop,.game-app[data-ludo] .ludo-pawn.movable .ring{animation:none}
}
`;

/*
  Ludo — papan klasik, tampilan minimalis gelap.
  Mode AI  : Red (kamu) vs Blue AI, giliran pertama diundi.
  Mode room: host otoritatif, kursi Red/Blue diundi acak oleh host.
  Semua state serializable (aman untuk Firebase), animasi murni CSS.
*/

export const META = {
    id: "ludo", // harus sama dengan nama file (tanpa .js)
    name: "Ludo",
    category: "board",
    catLabel: "Board",
    desc: "Race 4 pawns home, capture foes, exact roll to finish. vs AI or a friend.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="17" y="5" width="14" height="38" rx="3"/><rect x="5" y="17" width="38" height="14" rx="3"/><circle cx="11" cy="11" r="2.4" fill="currentColor" stroke="none"/><circle cx="37" cy="11" r="2.4" fill="currentColor" stroke="none"/><circle cx="11" cy="37" r="2.4" fill="currentColor" stroke="none"/><circle cx="37" cy="37" r="2.4" fill="currentColor" stroke="none"/><circle cx="24" cy="24" r="3.4" fill="currentColor" stroke="none"/></svg>',
    bg: ["#fee2e2", "#fecaca"],
};

export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"ludo"), GAME_CSS);
    const { mode = "ai", room = null, playerName = "Player", onExit = () => { } } = context;
    const online = mode === "room" && Boolean(room);
    const fallbackIndex = online && !room.isHost ? 1 : 0;
    let roomData = room?.room || null;
    let state = null;

    /* ---------------- geometri papan ---------------- */
    const CELL = 40;
    const SVGNS = "http://www.w3.org/2000/svg";
    const TRACK = [
        [1, 6], [2, 6], [3, 6], [4, 6], [5, 6],
        [6, 5], [6, 4], [6, 3], [6, 2], [6, 1], [6, 0],
        [7, 0], [8, 0],
        [8, 1], [8, 2], [8, 3], [8, 4], [8, 5],
        [9, 6], [10, 6], [11, 6], [12, 6], [13, 6], [14, 6],
        [14, 7], [14, 8],
        [13, 8], [12, 8], [11, 8], [10, 8], [9, 8],
        [8, 9], [8, 10], [8, 11], [8, 12], [8, 13], [8, 14],
        [7, 14], [6, 14],
        [6, 13], [6, 12], [6, 11], [6, 10], [6, 9],
        [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
        [0, 7], [0, 6],
    ];
    const SAFE = new Set([0, 8, 13, 21, 26, 34, 39, 47]);
    const STAR =
        "M0,-7.2L1.8,-2.5L6.9,-2.2L2.9,0.9L4.2,5.8L0,3.1L-4.2,5.8L-2.9,0.9L-6.9,-2.2L-1.8,-2.5Z";

    /* Palet gelap: papan tidak lagi terlalu cerah */
    const PL = [
        {
            label: "Red", color: "#ef4444",
            yard: "#2a1418", stretch: "#4c1d24", start: "#7f1d1d", tri: "#dc2626",
            startIdx: 0,
            slots: [[70, 70], [170, 70], [70, 170], [170, 170]],
            stretchCells: [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]],
            home: [[259, 300], [276, 287], [276, 313], [292, 300]],
        },
        {
            label: "Blue", color: "#3b82f6",
            yard: "#111a30", stretch: "#1c2f55", start: "#1e40af", tri: "#2563eb",
            startIdx: 26,
            slots: [[430, 430], [530, 430], [430, 530], [530, 530]],
            stretchCells: [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]],
            home: [[341, 300], [324, 287], [324, 313], [308, 300]],
        },
    ];
    const DECOR = [
        {
            color: "#22c55e", yard: "#0f2016", stretch: "#16351f", start: "#166534", tri: "#16a34a",
            yardXY: [360, 0], startIdx: 13,
            stretchCells: [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]],
        },
        {
            color: "#eab308", yard: "#221c0c", stretch: "#3a2f10", start: "#713f12", tri: "#ca8a04",
            yardXY: [0, 360], startIdx: 39,
            stretchCells: [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]],
        },
    ];
    const PIPS = {
        1: [[32, 32]],
        2: [[21, 21], [43, 43]],
        3: [[21, 21], [32, 32], [43, 43]],
        4: [[21, 21], [43, 21], [21, 43], [43, 43]],
        5: [[21, 21], [43, 21], [32, 32], [21, 43], [43, 43]],
        6: [[21, 18], [43, 18], [21, 32], [43, 32], [21, 46], [43, 46]],
    };

    /* ---------------- shell (UI kit) ---------------- */
    const ui = createGameShell(root, {
      prefix: "ludo-app",
      dataKey: "ludo",
      boardClass: "ludo-board",
      category: context.category || META.category,
      hud: { hiddenChips: ["turn", "round", "score", "best"] },
      info: [
        { raw: '<span class="gui-chip ludo-chip"><i class="ludo-status-dot" data-dot></i><span data-status>Ready</span></span>' },
        { raw: '<span class="gui-chip ludo-chip ludo-die-wrap"><button class="ludo-die-btn" type="button" data-act="roll" aria-label="Roll die" title="Roll die (Space)" disabled><svg class="ludo-die" viewBox="0 0 64 64" aria-hidden="true"></svg></button><span class="ludo-force" data-force hidden></span></span>' },
        { raw: '<span class="ludo-players"><span class="ludo-pchip" data-chip="0" style="--pc:#ef4444"><span class="ludo-dot"></span><span class="ludo-pname" data-name="0">You</span><span class="ludo-pstat"><b data-home="0">0</b>/4 · <b data-cap="0">0</b> caps</span></span><span class="ludo-pchip" data-chip="1" style="--pc:#3b82f6"><span class="ludo-dot"></span><span class="ludo-pname" data-name="1">Blue AI</span><span class="ludo-pstat"><b data-home="1">0</b>/4 · <b data-cap="1">0</b> caps</span></span></span>' },
        { raw: '<span class="gui-chip ludo-chip ludo-msg" data-msg></span>' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          mk("svg", { class: "ludo-map", viewBox: "0 0 600 600", "font-family": "inherit", role: "img", "aria-label": "Ludo board" }, board);
          return {};
        },
      },
      overlays: {
        win: {
          title: '<span data-el="winTitle"></span>',
          body: '<p class="ludo-ov-sub" data-el="winSub"></p>',
          note: "Race complete",
          primary: "Play again", primaryAction: "restart",
        },
        pause: { title: "Paused", primary: "Resume", primaryAction: "resume" },
        cheat: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "cheat-close",
          toggles: [{ key: "cheat", value: "shield", label: "Shield" }],
          cardActions: [
            ...[1, 2, 3, 4, 5, 6].map((v) => ({ key: "cheat", value: "dice", label: String(v), attrs: ' data-value="' + v + '"' })),
            { key: "cheat", value: "release", label: "Release all pawns" },
            { key: "cheat", value: "warp", label: "Warp a pawn home" },
            { key: "cheat", value: "banish", label: "Send foes to yard" },
            { key: "cheat", value: "win", label: "Win instantly" },
          ],
          note: "Offline only · you are Red",
        },
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Desktop", items: [
              '<span class="gui-kbd">Space</span> — roll the die',
              '<span class="gui-kbd">1</span>–<span class="gui-kbd">4</span> — pick a pawn to move',
              '<span class="gui-kbd">H</span> help · <span class="gui-kbd">C</span> cheats · <span class="gui-kbd">P</span> pause · <span class="gui-kbd">R</span> restart',
            ] },
            { title: "Mobile", items: [
              "Tap the die in the HUD to roll",
              "Tap a glowing pawn on the board to move it",
              "Use the HUD icon buttons for help, cheats, pause and restart",
            ] },
            { title: "Rules", items: [
              "Race all four pawns around the track and into your home triangle.",
              "Roll a 6 to leave the yard; reach home with an exact roll.",
              "Land on a foe to send it back to its yard — star cells are safe.",
              "A 6 or a capture grants another roll; three 6s in a row forfeits the turn.",
              "First player to bring all four pawns home wins.",
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
      },
    });

    /* UI-kit alias: data-ui-action is reused by the legacy data-act router. */
    root.querySelectorAll("[data-ui-action]").forEach((b) => {
        if (!b.hasAttribute("data-act")) b.dataset.act = b.dataset.uiAction;
    });

    /* ---------------- refs ---------------- */
    const board = root.querySelector("[data-board]");
    const svg = board.querySelector(".ludo-map");
    const dieSvg = root.querySelector(".ludo-die");
    const dieBtn = root.querySelector('[data-act="roll"]');
    const statusEl = root.querySelector("[data-status]");
    const statusDot = root.querySelector("[data-dot]");
    const msgEl = root.querySelector("[data-msg]");
    const forceEl = root.querySelector("[data-force]");
    const ovWin = root.querySelector('[data-ov="win"]');
    const winTitle = root.querySelector('[data-el="winTitle"]');
    const winSub = root.querySelector('[data-el="winSub"]');
    const ovPause = root.querySelector('[data-ov="pause"]');
    const ovCheat = root.querySelector('[data-ov="cheat"]');
    const ovHelp = root.querySelector('[data-ov="help"]');
    const shieldBtn = root.querySelector('[data-cheat="shield"]');
    const cheatToggleBtn = root.querySelector("[data-cheats]");
    const pauseBtn = root.querySelector("[data-pause]");
    const chips = [0, 1].map((pl) => ({
        el: root.querySelector(`[data-chip="${pl}"]`),
        name: root.querySelector(`[data-name="${pl}"]`),
        home: root.querySelector(`[data-home="${pl}"]`),
        cap: root.querySelector(`[data-cap="${pl}"]`),
    }));
    const diceBtns = Array.from(root.querySelectorAll('[data-cheat="dice"]'));
    const cheatBtns = Array.from(root.querySelectorAll("[data-cheat]"));

    let aiTimer = null;
    let cheatOpen = false;
    let helpOpen = true;
    let paused = false;
    let lastRollTotal = 0;
    try { localStorage.setItem("ludoHelpSeen", "1"); } catch (_) { /* storage blocked */ }
    const subs = [];
    const addSub = (u) => { if (typeof u === "function") subs.push(u); };

    /* ---------------- kursi pemain (undi acak saat online) ---------------- */
    function myIndex() {
        if (!online) return 0;
        if (state && Array.isArray(state.seats)) return room.isHost ? state.seats[0] : state.seats[1];
        return fallbackIndex;
    }
    function seatName(pl) {
        if (pl === myIndex()) return online ? (playerName || "You") : "You";
        return PL[pl].label + (online ? "" : " AI");
    }

    /* ---------------- state (serializable, aman Firebase) ---------------- */
    function normalize(s) {
        if (!s) return null;
        s.movable = Array.isArray(s.movable) ? s.movable : [];
        s.winner = s.winner === 0 || s.winner === 1 ? s.winner : null;
        s.forceDice = Number.isInteger(s.forceDice) && s.forceDice >= 1 && s.forceDice <= 6 ? s.forceDice : null;
        s.shield = Boolean(s.shield);
        s.msg = typeof s.msg === "string" ? s.msg : "";
        s.seats = Array.isArray(s.seats) ? s.seats : [0, 1];
        return s;
    }
    function freshState() {
        // Undi kursi Red/Blue (online) + undi siapa jalan duluan (semua mode).
        const seats = online ? (Math.random() < 0.5 ? [0, 1] : [1, 0]) : [0, 1];
        const first = Math.random() < 0.5 ? 0 : 1;
        return normalize({
            pawns: [[-1, -1, -1, -1], [-1, -1, -1, -1]],
            turn: first,
            phase: "roll", // roll | choose | over
            dice: 6,
            sixes: 0,
            rolls: [0, 0],
            caps: [0, 0],
            movable: [],
            winner: null,
            forceDice: null,
            shield: false,
            seats,
            msg: "Coin toss — " + PL[first].label + " starts.",
        });
    }

    /* ---------------- papan statis ---------------- */
    function boardMarkup() {
        let s = '<rect x="1" y="1" width="598" height="598" rx="16" fill="#0d1526" stroke="#243354" stroke-width="1.5"/>';
        const yard = (x, y, p) => {
            s += `<rect x="${x + 8}" y="${y + 8}" width="224" height="224" rx="16" fill="${p.yard}"/>`;
            s += `<rect x="${x + 36}" y="${y + 36}" width="168" height="168" rx="12" fill="#0e1830" stroke="${p.stretch}" stroke-width="1.5"/>`;
        };
        yard(0, 0, PL[0]);
        yard(360, 0, DECOR[0]);
        yard(0, 360, DECOR[1]);
        yard(360, 360, PL[1]);
        const cell = (c, r, fill) => {
            s += `<rect x="${c * CELL}" y="${r * CELL}" width="${CELL}" height="${CELL}" fill="${fill}" stroke="#243354" stroke-width="1"/>`;
        };
        for (let i = 0; i < 52; i++) {
            const [c, r] = TRACK[i];
            const fill =
                i === PL[0].startIdx ? PL[0].start :
                    i === PL[1].startIdx ? PL[1].start :
                        i === DECOR[0].startIdx ? DECOR[0].start :
                            i === DECOR[1].startIdx ? DECOR[1].start : "#131d33";
            cell(c, r, fill);
        }
        PL.forEach((p) => p.stretchCells.forEach(([c, r]) => cell(c, r, p.stretch)));
        DECOR.forEach((p) => p.stretchCells.forEach(([c, r]) => cell(c, r, p.stretch)));
        SAFE.forEach((i) => {
            const [c, r] = TRACK[i];
            const cx = c * CELL + 20, cy = r * CELL + 20;
            const col =
                i === PL[0].startIdx ? PL[0].color :
                    i === PL[1].startIdx ? PL[1].color :
                        i === DECOR[0].startIdx ? DECOR[0].color :
                            i === DECOR[1].startIdx ? DECOR[1].color : "#5b6b85";
            s += `<path d="${STAR}" transform="translate(${cx},${cy})" fill="#0d1526" stroke="${col}" stroke-width="1.4"/>`;
        });
        const tri = (color, pts) => {
            s += `<polygon points="${pts.map((p) => p.join(",")).join(" ")}" fill="${color}" stroke="#0b1220" stroke-width="2" opacity="0.92"/>`;
        };
        tri(PL[0].tri, [[240, 240], [240, 360], [300, 300]]);
        tri(DECOR[0].tri, [[240, 240], [360, 240], [300, 300]]);
        tri(PL[1].tri, [[360, 240], [360, 360], [300, 300]]);
        tri(DECOR[1].tri, [[240, 360], [360, 360], [300, 300]]);
        PL.forEach((p) => p.slots.forEach(([x, y]) => {
            s += `<circle cx="${x}" cy="${y}" r="17" fill="#0b1220" stroke="${p.start}" stroke-width="2"/>`;
        }));
        return s;
    }

    /* ---------------- pion ---------------- */
    const pawnEls = [];
    function buildPawns() {
        for (let pl = 0; pl < 2; pl++) {
            for (let i = 0; i < 4; i++) {
                const g = document.createElementNS(SVGNS, "g");
                g.setAttribute("class", "ludo-pawn");
                g.dataset.p = pl;
                g.dataset.i = i;
                const col = PL[pl].color;
                g.innerHTML =
                    `<circle class="ring" r="15.5" fill="none" stroke="${col}" stroke-width="3"/>` +
                    `<circle class="body" r="11.5" fill="${col}" stroke="#f1f5f9" stroke-width="2"/>` +
                    `<circle class="inner" r="3.6" fill="#ffffff" opacity="0.95"/>` +
                    `<text class="num" y="3.8" text-anchor="middle" font-size="10.5" font-weight="700" fill="#ffffff">${i + 1}</text>` +
                    `<circle class="hit" r="19" fill="#ffffff" opacity="0" pointer-events="all"/>`;
                g.style.transform = `translate(${PL[pl].slots[i][0]}px,${PL[pl].slots[i][1]}px)`;
                svg.appendChild(g);
                pawnEls.push(g);
            }
        }
    }
    function pawnPos(pl, i) {
        const pos = state.pawns[pl][i];
        if (pos === -1) return PL[pl].slots[i];
        if (pos === 56) return PL[pl].home[i];
        if (pos <= 50) {
            const [c, r] = TRACK[(PL[pl].startIdx + pos) % 52];
            return [c * CELL + 20, r * CELL + 20];
        }
        const [c, r] = PL[pl].stretchCells[pos - 51];
        return [c * CELL + 20, r * CELL + 20];
    }
    function locKey(pl, i) {
        const pos = state.pawns[pl][i];
        if (pos === -1 || pos === 56) return "u" + pl + "-" + i;
        if (pos <= 50) return "t" + ((PL[pl].startIdx + pos) % 52);
        return "s" + pl + "-" + pos;
    }
    function offsets(n) {
        if (n <= 1) return [[0, 0]];
        const R = n === 2 ? 7 : n <= 4 ? 8 : 10;
        const out = [];
        for (let k = 0; k < n; k++) {
            const a = -Math.PI / 2 + (k * 2 * Math.PI) / n;
            out.push([Math.cos(a) * R, Math.sin(a) * R]);
        }
        return out;
    }

    /* ---------------- dadu ---------------- */
    function showDie(v) {
        dieSvg.innerHTML =
            '<rect x="2" y="2" width="60" height="60" rx="14" fill="#e2e8f0"/>' +
            PIPS[v].map((p) => `<circle cx="${p[0]}" cy="${p[1]}" r="5" fill="#0f172a"/>`).join("");
    }

    /* ---------------- render ---------------- */
    function render() {
        if (!state) {
            statusEl.textContent = online ? "Waiting for host…" : "Ready";
            statusDot.style.background = "#64748b";
            msgEl.textContent = "";
            msgEl.title = "";
            syncUI();
            return;
        }
        const mine = myIndex();
        const over = state.winner !== null;

        statusEl.textContent = over
            ? (state.winner === mine ? "You win" : PL[state.winner].label + " wins")
            : (state.turn === mine ? "Your turn" : PL[state.turn].label + "'s turn");
        statusDot.style.background = PL[over ? state.winner : state.turn].color;

        for (let pl = 0; pl < 2; pl++) {
            chips[pl].el.classList.toggle("active", !over && state.turn === pl);
            chips[pl].name.textContent = seatName(pl);
            chips[pl].home.textContent = state.pawns[pl].filter((p) => p === 56).length;
            chips[pl].cap.textContent = state.caps[pl];
        }

        showDie(state.dice);
        forceEl.hidden = !state.forceDice;
        if (state.forceDice) forceEl.textContent = "next · " + state.forceDice;

        const total = state.rolls[0] + state.rolls[1];
        if (total !== lastRollTotal) {
            lastRollTotal = total;
            dieBtn.classList.remove("pop");
            void dieBtn.offsetWidth;
            dieBtn.classList.add("pop");
        }

        const groups = {};
        for (let pl = 0; pl < 2; pl++) {
            for (let i = 0; i < 4; i++) {
                const k = locKey(pl, i);
                (groups[k] || (groups[k] = [])).push(pl * 4 + i);
            }
        }
        Object.keys(groups).forEach((k) => {
            const list = groups[k];
            const off = offsets(list.length);
            list.forEach((id, idx) => {
                const pl = Math.floor(id / 4), i = id % 4;
                const p = pawnPos(pl, i);
                pawnEls[id].style.transform = `translate(${p[0] + off[idx][0]}px,${p[1] + off[idx][1]}px)`;
            });
        });
        const canPick = !over && state.phase === "choose" && state.turn === mine && !uiBlocked();
        pawnEls.forEach((g, id) => {
            const pl = Math.floor(id / 4), i = id % 4;
            g.classList.toggle("movable", canPick && pl === mine && state.movable.includes(i));
        });

        msgEl.textContent = state.msg;
        msgEl.title = state.msg;

        if (over) {
            const mineWin = state.winner === mine;
            winTitle.textContent = mineWin ? "You win" : PL[state.winner].label + " wins";
            winTitle.style.color = mineWin ? "#4ade80" : "#f87171";
            winSub.textContent =
                "Captures — Red " + state.caps[0] + " · Blue " + state.caps[1] +
                ". Rolls — Red " + state.rolls[0] + " · Blue " + state.rolls[1] + ".";
        }
        syncUI();
    }

    /* Overlay saling menekan: help > cheats > pause > hasil. */
    function uiBlocked() { return helpOpen || cheatOpen || paused; }
    function syncUI() {
        const over = Boolean(state && state.winner !== null);
        ovHelp.hidden = !helpOpen;
        ovCheat.hidden = !cheatOpen || helpOpen;
        ovPause.hidden = !paused || cheatOpen || helpOpen;
        ovWin.hidden = !over || uiBlocked();

        const canRoll = Boolean(state && !over && state.phase === "roll" &&
            state.turn === myIndex() && !uiBlocked());
        dieBtn.disabled = !canRoll;
        dieBtn.classList.toggle("armed", canRoll);

        if (cheatToggleBtn) cheatToggleBtn.classList.toggle("on", cheatOpen);
        ui.setButton("pause", { label: paused ? "Resume" : "Pause", disabled: online });
        pauseBtn.title = (paused ? "Resume" : "Pause") + " (P)";
        if (cheatOpen && state) {
            shieldBtn.classList.toggle("on", Boolean(state.shield));
            const shieldEm = shieldBtn.querySelector("em");
            if (shieldEm) shieldEm.textContent = state.shield ? "ON" : "OFF";
            diceBtns.forEach((b) => b.classList.toggle("sel", +b.dataset.value === state.forceDice));
            cheatBtns.forEach((b) => { b.disabled = over; });
        }
    }

    function publish() {
        render();
        if (online && room.isHost) room.publishState(state).catch(console.warn);
        if (!online) scheduleAI();
    }

    /* ---------------- aturan ---------------- */
    function movablePawns(pl, v) {
        const out = [];
        for (let i = 0; i < 4; i++) {
            const p = state.pawns[pl][i];
            if (p === -1 ? v === 6 : p + v <= 56) out.push(i);
        }
        return out;
    }
    function passTurn() {
        state.sixes = 0;
        state.turn = 1 - state.turn;
        state.phase = "roll";
        state.movable = [];
    }
    function execMove(pl, pi) {
        const v = state.dice;
        const pos = state.pawns[pl][pi];
        if (pos === -1 && v !== 6) return;
        if (pos !== -1 && pos + v > 56) return;
        const name = PL[pl].label;
        state.movable = [];
        state.pawns[pl][pi] = pos === -1 ? 0 : pos + v;
        const np = state.pawns[pl][pi];
        let captured = false;
        let extra = "";
        if (np <= 50) {
            const cell = (PL[pl].startIdx + np) % 52;
            const op = 1 - pl;
            const shielded = !online && op === 0 && state.shield;
            if (!SAFE.has(cell) && !shielded) {
                for (let j = 0; j < 4; j++) {
                    const o = state.pawns[op][j];
                    if (o >= 0 && o <= 50 && (PL[op].startIdx + o) % 52 === cell) {
                        state.pawns[op][j] = -1;
                        captured = true;
                        state.caps[pl]++;
                    }
                }
            }
        }
        if (captured) extra += name + " captured a pawn. ";
        if (np === 56) extra += name + " pawn reached home. ";
        else if (np === 51) extra += name + " entered the home stretch. ";

        if (state.pawns[pl].every((p) => p === 56)) {
            state.winner = pl;
            state.phase = "over";
            state.movable = [];
            state.msg = name + " wins!";
            return;
        }
        if (v === 6 || captured) {
            state.phase = "roll";
            state.msg = (extra + name + " rolls again.").trim();
        } else {
            state.msg = extra.trim() || name + " moved.";
            passTurn();
        }
    }

    /* ---------------- AI (hanya mode offline) ---------------- */
    function pickAI(mov, v) {
        let best = mov[0], bs = -Infinity;
        const active = state.pawns[1].filter((p) => p >= 0 && p < 56).length;
        for (const pi of mov) {
            const pos = state.pawns[1][pi];
            let sc;
            if (pos === -1) {
                sc = 55 + (active <= 1 ? 20 : 0);
            } else {
                const t = pos + v;
                sc = 14 + t * 0.45;
                if (t === 56) sc += 95;
                if (t >= 51 && pos < 51) sc += 26;
                if (t <= 50) {
                    const cell = (26 + t) % 52;
                    const safe = SAFE.has(cell);
                    if (safe) sc += 12;
                    for (let j = 0; j < 4; j++) {
                        const o = state.pawns[0][j];
                        if (o < 0 || o > 50) continue;
                        const oc = (PL[0].startIdx + o) % 52;
                        if (oc === cell && !safe && !state.shield) sc += 110;
                        if (!safe) {
                            const d = (cell - oc + 52) % 52;
                            if (d >= 1 && d <= 6) sc -= 7;
                        }
                    }
                }
            }
            sc += Math.random() * 5;
            if (sc > bs) { bs = sc; best = pi; }
        }
        return best;
    }
    function scheduleAI() {
        if (aiTimer) { clearTimeout(aiTimer); aiTimer = null; }
        // Pause/help/cheats membekukan bot; saat resume timer dijadwalkan ulang
        // sehingga penanda waktu tidak pernah "loncat" melampaui jeda.
        if (paused || helpOpen || cheatOpen) return;
        if (online || !state || state.winner !== null || state.turn !== 1) return;
        if (state.phase === "roll") {
            aiTimer = setTimeout(() => { aiTimer = null; applyAction({ type: "roll" }, 1); }, 750);
        } else if (state.phase === "choose") {
            aiTimer = setTimeout(() => {
                aiTimer = null;
                const mov = state.movable || [];
                if (!mov.length) return;
                applyAction({ type: "move", pawn: pickAI(mov, state.dice) }, 1);
            }, 620);
        }
    }

    /* ---------------- cheat (offline saja) ---------------- */
    function applyCheat(action) {
        if (!state || state.winner !== null) return;
        const c = action.cheat;
        if (c === "dice") {
            const v = Number(action.value);
            if (Number.isInteger(v) && v >= 1 && v <= 6) {
                state.forceDice = v;
                state.msg = "Cheat armed — next roll is " + v + ".";
            }
        } else if (c === "shield") {
            state.shield = !state.shield;
            state.msg = "Cheat — shield " + (state.shield ? "on." : "off.");
        } else if (c === "release") {
            state.pawns[0] = state.pawns[0].map((p) => (p === -1 ? 0 : p));
            state.msg = "Cheat — all pawns released.";
        } else if (c === "warp") {
            let bi = -1, bp = -2;
            state.pawns[0].forEach((p, i) => { if (p < 56 && p > bp) { bp = p; bi = i; } });
            if (bi >= 0) { state.pawns[0][bi] = 56; state.msg = "Cheat — a pawn warped home."; }
            if (state.pawns[0].every((p) => p === 56)) {
                state.winner = 0; state.phase = "over"; state.movable = [];
                state.msg = "You win!";
                return;
            }
        } else if (c === "banish") {
            state.pawns[1] = state.pawns[1].map((p) => (p >= 0 && p < 56 ? -1 : p));
            state.msg = "Cheat — foes sent to the yard.";
        } else if (c === "win") {
            state.pawns[0] = [56, 56, 56, 56];
            state.winner = 0; state.phase = "over"; state.movable = [];
            state.msg = "You win!";
            return;
        } else {
            return;
        }
        if (state.phase === "choose") {
            const m = movablePawns(state.turn, state.dice);
            state.movable = m;
            if (!m.length) passTurn();
        }
    }
    function setCheatOpen(v) {
        cheatOpen = Boolean(v) && !online && !helpOpen;
        if (cheatOpen && aiTimer) { clearTimeout(aiTimer); aiTimer = null; }
        render();
        if (!cheatOpen) scheduleAI();
    }
    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) {
            cheatOpen = false;
            if (aiTimer) { clearTimeout(aiTimer); aiTimer = null; }
        }
        render();
        if (!helpOpen && !cheatOpen && !paused) scheduleAI();
    }
    function setPaused(v) {
        paused = Boolean(v) && !online && !helpOpen && !cheatOpen;
        if (paused && aiTimer) { clearTimeout(aiTimer); aiTimer = null; }
        syncUI();
        if (!paused) scheduleAI();
    }

    /* ---------------- aksi (host otoritatif) ---------------- */
    function applyAction(action, actor) {
        if (!state || !action || typeof action.type !== "string") return;
        if (actor !== 0 && actor !== 1) return;
        switch (action.type) {
            case "restart": {
                state = freshState();
                publish();
                break;
            }
            case "roll": {
                if (state.winner !== null || state.phase !== "roll" || state.turn !== actor) return;
                let v;
                if (!online && actor === 0 && state.forceDice) {
                    v = state.forceDice;
                    state.forceDice = null;
                } else {
                    v = 1 + Math.floor(Math.random() * 6);
                }
                state.rolls[actor]++;
                state.dice = v;
                state.sixes = v === 6 ? state.sixes + 1 : 0;
                const name = PL[actor].label;
                if (state.sixes >= 3) {
                    state.msg = name + " rolled a third 6 — turn forfeited.";
                    passTurn();
                    publish();
                    break;
                }
                const mov = movablePawns(actor, v);
                if (!mov.length) {
                    state.msg = name + " rolled " + v + " — no possible move.";
                    passTurn();
                    publish();
                    break;
                }
                if (mov.length === 1) {
                    state.msg = name + " rolled " + v + ".";
                    execMove(actor, mov[0]);
                    publish();
                    break;
                }
                state.phase = "choose";
                state.movable = mov;
                state.msg = name + " rolled " + v + " — pick a pawn.";
                publish();
                break;
            }
            case "move": {
                if (state.winner !== null || state.phase !== "choose" || state.turn !== actor) return;
                const pi = action.pawn;
                if (!Number.isInteger(pi) || !state.movable.includes(pi)) return;
                execMove(actor, pi);
                publish();
                break;
            }
            case "cheat": {
                if (online || actor !== 0) return;
                applyCheat(action);
                publish();
                break;
            }
        }
    }

    function submitAction(action) {
        if (online && !room.isHost) {
            room.sendAction(action).catch(console.warn);
            return;
        }
        applyAction(action, myIndex());
    }

    /* ---------------- input: mouse + sentuh langsung + keyboard ---------------- */
    function restartGame() {
        paused = false;
        cheatOpen = false;
        helpOpen = false;
        submitAction({ type: "restart" });
    }
    function tryRoll() {
        if (uiBlocked()) return;
        if (state && state.winner === null && state.phase === "roll" && state.turn === myIndex()) {
            submitAction({ type: "roll" });
        }
    }
    function tryMove(i) {
        if (uiBlocked()) return;
        if (state && state.winner === null && state.phase === "choose" &&
            state.turn === myIndex() && state.movable.includes(i)) {
            submitAction({ type: "move", pawn: i });
        }
    }
    function handleClick(event) {
        const t = event.target;
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-cheats]")) { setCheatOpen(!cheatOpen); return; }
        if (t.closest("[data-pause]")) { setPaused(!paused); return; }
        const act = t.closest("[data-act]");
        if (act) {
            const a = act.dataset.act;
            if (a === "roll") { if (!act.disabled) submitAction({ type: "roll" }); }
            else if (a === "resume") setPaused(false);
            else if (a === "restart") restartGame();
            else if (a === "cheat-close") setCheatOpen(false);
            return;
        }
        const ch = t.closest("[data-cheat]");
        if (ch) {
            submitAction({
                type: "cheat",
                cheat: ch.dataset.cheat,
                value: ch.dataset.value ? +ch.dataset.value : undefined,
            });
            return;
        }
        const pawn = t.closest(".ludo-pawn");
        if (pawn) {
            if (uiBlocked()) return;
            if (!state || state.winner !== null || state.phase !== "choose" || state.turn !== myIndex()) return;
            const pl = +pawn.dataset.p, pi = +pawn.dataset.i;
            if (pl !== myIndex() || !state.movable.includes(pi)) return;
            submitAction({ type: "move", pawn: pi });
        }
    }
    function onKey(e) {
        if (e.repeat) return;
        const k = e.key, code = e.code;
        // Prioritas: help â†’ cheats â†’ pause â†’ Escape â†’ aksi game.
        if (code === "KeyH") { toggleHelp(); e.preventDefault(); return; }
        if (code === "KeyC") { if (!helpOpen) setCheatOpen(!cheatOpen); e.preventDefault(); return; }
        if (code === "KeyP" || code === "Escape") {
            if (helpOpen) toggleHelp(false);
            else if (cheatOpen) setCheatOpen(false);
            else if (code === "KeyP") setPaused(!paused);
            else if (paused) setPaused(false);
            e.preventDefault();
            return;
        }
        if (helpOpen || cheatOpen) {
            if (cheatOpen && !online && k >= "1" && k <= "6") {
                submitAction({ type: "cheat", cheat: "dice", value: +k });
            }
            return;
        }
        if (code === "KeyR") { restartGame(); e.preventDefault(); return; }
        if (paused) return;
        if (code === "Space") { e.preventDefault(); tryRoll(); return; }
        if (k >= "1" && k <= "4") { tryMove(+k - 1); return; }
    }

    /* ---------------- init ---------------- */
    svg.innerHTML = boardMarkup();
    buildPawns();
    showDie(6);
    cheatToggleBtn.hidden = online;
    root.addEventListener("click", handleClick);
    document.addEventListener("keydown", onKey);

    if (online) {
        if (typeof room.onRoom === "function") {
            addSub(room.onRoom((nextRoom) => { roomData = nextRoom; render(); }));
        }
        if (room.isHost) {
            state = freshState();
            publish();
            if (typeof room.onAction === "function") {
                // Aksi guest selalu diterapkan sebagai kursi guest hasil undian.
                addSub(room.onAction((action) =>
                    applyAction(action, state && Array.isArray(state.seats) ? state.seats[1] : 1)));
            }
        } else {
            render();
            if (typeof room.onState === "function") {
                addSub(room.onState((nextState) => { state = normalize(nextState); render(); }));
            }
        }
    } else {
        state = freshState();
        publish();
    }

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"ludo"));
            if (aiTimer) { clearTimeout(aiTimer); aiTimer = null; }
            root.removeEventListener("click", handleClick);
            document.removeEventListener("keydown", onKey);
            subs.forEach((u) => { try { u(); } catch (_) { } });
            subs.length = 0;
            root.replaceChildren();
        },
    };
}

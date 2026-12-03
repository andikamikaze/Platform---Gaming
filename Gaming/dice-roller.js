/* ==== GAME: dice-roller.js ==== */
/*
 * Dice Roller — duel dadu bergiliran (You vs Bot / Player 1 vs Player 2).
 * Setelah mengubah file ini, jalankan: node tools/build-games-manifest.mjs
 */

import { iconSVG } from "../JS/icons.js";
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- dice-roller (.dd-) ---- */
.dd-app{color:var(--gui-ink);font:600 12px/1.4 ui-monospace,SFMono-Regular,Menlo,monospace;-webkit-user-select:none;user-select:none}
.dd-app.game-fill>.dd-panel[data-board]{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;flex:1 1 auto;min-height:320px;width:100%;padding:56px 12px 16px;overflow:hidden;border:1px solid var(--gui-line);border-radius:12px;background:var(--gui-surface-soft)}
.dd-app.game-fill>.dd-panel[data-board]>.gui-board-top{z-index:3}
.dd-app.game-fill>.dd-panel[data-board] .gui-ov{z-index:4}
.dd-app.game-fill>.dd-panel[data-board]:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px)}
.dd-app .dd-score{display:grid;grid-template-columns:1fr 1fr;gap:12px;width:100%;max-width:520px;flex:none}
.dd-app .dd-seat{display:flex;flex-direction:column;gap:8px;min-width:0;padding:12px 14px;border:1px solid var(--gui-line);border-radius:12px;background:var(--gui-surface);transition:border-color .16s,background .16s}
.dd-app .dd-seat.on{border-color:var(--gui-accent);background:var(--gui-accent-soft)}
.dd-app .dd-seat-top{display:flex;align-items:baseline;justify-content:space-between;gap:8px;min-width:0}
.dd-app .dd-seat-name{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--gui-muted);font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase}
.dd-app .dd-seat.on .dd-seat-name{color:var(--gui-accent)}
.dd-app .dd-seat-left{flex:none;color:var(--gui-muted);font-size:11px;font-variant-numeric:tabular-nums;white-space:nowrap}
.dd-app .dd-seat-score{color:var(--gui-ink);font-size:28px;font-weight:800;line-height:1;font-variant-numeric:tabular-nums}
.dd-app .dd-seat-score small{color:var(--gui-muted);font-size:12px;font-weight:600}
.dd-app .dd-bar{height:4px;border-radius:99px;background:var(--gui-line);overflow:hidden}
.dd-app .dd-bar i{display:block;height:100%;width:0;border-radius:99px;background:var(--gui-accent);transition:width .2s}
.dd-app .dd-rolled{min-height:14px;color:var(--gui-muted);font-size:11px;letter-spacing:.06em;text-align:center;text-transform:uppercase}
.dd-app .dd-dice{display:flex;flex-wrap:wrap;justify-content:center;gap:12px;min-height:52px;max-width:100%}
.dd-app .dd-die{width:52px;height:52px;flex:none}
.dd-app .dd-die svg{display:block;width:100%;height:100%}
.dd-app .dd-die-bg{fill:var(--gui-surface);stroke:var(--gui-line);stroke-width:2}
.dd-app .dd-pip{fill:var(--gui-ink)}
.dd-app .dd-die.rolling{animation:ddTumble .22s linear infinite}
@keyframes ddTumble{0%{transform:rotate(0) translateY(0)}25%{transform:rotate(-10deg) translateY(-6px)}50%{transform:rotate(7deg) translateY(-3px)}75%{transform:rotate(-5deg) translateY(-7px)}100%{transform:rotate(0) translateY(0)}}
.dd-app .dd-result{display:flex;flex-wrap:wrap;align-items:baseline;justify-content:center;gap:12px;min-height:32px}
.dd-app .dd-total{color:var(--gui-accent);font-size:28px;font-weight:800;line-height:1;font-variant-numeric:tabular-nums}
.dd-app .dd-bonus{padding:4px 10px;border:1px solid color-mix(in srgb,var(--gui-amber) 35%,transparent);border-radius:999px;color:var(--gui-amber);font-size:11.5px;font-weight:700}
.dd-app .dd-num{min-width:30px;min-height:30px;padding:4px 8px;border-radius:8px;font-variant-numeric:tabular-nums}
.dd-app .dd-num.on{border-color:var(--gui-accent);background:var(--gui-accent-soft);color:var(--gui-accent)}
.dd-app [data-ov="roll"] .gui-body p{margin:0 0 12px;color:var(--gui-muted);font:600 11px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace}
.dd-app .dd-picks{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:8px}
.dd-app .dd-picks .dd-num{width:100%;min-height:44px;padding:0;font-size:14px}
.dd-app [data-ovtitle].win{color:var(--gui-green)}
.dd-app [data-ovtitle].lose{color:var(--gui-red)}
@media (max-width:640px){
.dd-app.game-fill>.dd-panel[data-board]{gap:10px;padding:48px 8px 12px;min-height:260px}
.dd-app.game-fill>.dd-panel[data-board]:has(.gui-ov:not([hidden])){min-height:min(70dvh,620px)}
.dd-app .dd-score{gap:8px}
.dd-app .dd-seat{padding:8px}
.dd-app .dd-seat-score{font-size:24px}
.dd-app .dd-dice{gap:8px}
.dd-app .dd-die{width:44px;height:44px}
}
@media (prefers-reduced-motion:reduce){.dd-app .dd-die.rolling{animation:none}.dd-app .dd-seat,.dd-app .dd-bar i,.dd-app .dd-num{transition:none}}
`;


export const META = {
    id: "dice-roller", // harus sama dengan nama file (tanpa .js)
    name: "Dice Roller",
    category: "casino",
    catLabel: "Casino",
    desc: "Dice duel vs bot or online — chase combos, first to a random 150–350 target wins.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 6C2 13 2 27 8 34"/><path d="M40 6c6 7 6 21 0 28"/><rect x="14" y="11" width="24" height="26" rx="6"/><circle cx="21" cy="18" r="2.2" fill="currentColor" stroke="none"/><circle cx="27" cy="24" r="2.2" fill="currentColor" stroke="none"/><circle cx="33" cy="30" r="2.2" fill="currentColor" stroke="none"/></svg>',
    bg: ["#c7d2fe", "#6366f1"],
};

export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"dice-roller"), GAME_CSS);
    const { mode = "ai", room = null, playerName = "Player", onExit = () => { } } = context;
    const online = mode === "room" && Boolean(room);
    const isHost = online ? Boolean(room.isHost) : true;
    let roomData = room?.room || null;

    /* ---------------- pure rules ---------------- */
    const TARGETS = [150, 175, 200, 225, 250, 275, 300, 325, 350];
    const randomTarget = () => TARGETS[(Math.random() * TARGETS.length) | 0];
    let target = randomTarget(); /* nilai awal untuk markup shell; state memakai state.target */
    const MAX_ROLLS = 15;

    const PIP = {
        0: [],
        1: [[30, 30]],
        2: [[20, 20], [40, 40]],
        3: [[20, 20], [30, 30], [40, 40]],
        4: [[20, 20], [40, 20], [20, 40], [40, 40]],
        5: [[20, 20], [40, 20], [30, 30], [20, 40], [40, 40]],
        6: [[20, 20], [40, 20], [20, 30], [40, 30], [20, 40], [40, 40]],
    };

    function rollDice(n) {
        const a = [];
        for (let i = 0; i < n; i++) a.push(1 + ((Math.random() * 6) | 0));
        return a;
    }

    /* sum pips + satu bonus kombo: N of a kind = 50 x N, straight 1..N = 40, three pairs = 30 */
    function scoreRoll(dice) {
        const n = dice.length;
        const c = [0, 0, 0, 0, 0, 0, 0];
        let sum = 0;
        for (let i = 0; i < n; i++) {
            const v = dice[i];
            if (v >= 1 && v <= 6) { c[v] += 1; sum += v; }
        }
        let bonus = 0, bonusName = "";
        if (n >= 2) {
            if (c[dice[0]] === n) {
                bonus = 50 * n; bonusName = n + " of a kind";
            } else {
                let straight = n <= 6;
                for (let f = 1; f <= n; f++) if (c[f] !== 1) straight = false;
                if (straight) {
                    bonus = 40; bonusName = "straight 1-" + n;
                } else {
                    let pairs = 0;
                    for (let f = 1; f <= 6; f++) pairs += (c[f] / 2) | 0;
                    if (pairs >= 3) { bonus = 30; bonusName = "three pairs"; }
                }
            }
        }
        return { sum, bonus, total: sum + bonus, bonusName };
    }

    /* ---------------- local UI state ---------------- */
    let cheatOpen = false;
    let helpOpen = true; /* panduan internal otomatis setiap kali masuk game */
    let rollOpen = false; /* panel dadu otomatis muncul pada giliran pemain */
    let paused = false;
    let destroyed = false;

    /* pilihan jumlah dadu dipakai oleh panel roll di dalam overlay */
    const diceChoices = [1, 2, 3, 4, 5, 6].map((n) =>
      '<button class="gui-btn dd-num" type="button" data-n="' + n + '"' +
      ` aria-label="${n} ${n === 1 ? "die" : "dice"}">${n}</button>`
    ).join("");

    /* ---------------- shell: shared HUD, board and overlays ---------------- */
    const ui = createGameShell(root, {
      prefix: "dd-app",
      dataKey: "dd",
      category: context.category || META.category,
      boardClass: "dd-panel",
      hud: {
        keys: { score: "you", turn: "first" },
        hiddenChips: ["bet", "best"],
        values: { you: "0/" + target, first: "" },
      },
      info: [
        { raw: '<span class="gui-chip" data-status>Ready</span>' },
        { raw: '<span class="gui-chip"><span data-hud="rival-label">BOT</span> <b data-hud="rival">0/' + target + '</b></span>' },
        { raw: '<span class="gui-chip">LEFT <b data-hud="left">' + MAX_ROLLS + '</b></span>' },
        { raw: '<span class="gui-chip" data-hud="mode">vs Bot</span>' },
        { raw: '<span class="gui-chip" data-hud="flags" hidden></span>' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          const score = mk("div", { class: "dd-score" }, board);
          for (const i of [0, 1]) {
            const seat = mk("div", { class: "dd-seat", "data-seat": String(i) }, score);
            const top = mk("div", { class: "dd-seat-top" }, seat);
            mk("span", { class: "dd-seat-name", "data-name": "" }, top);
            mk("span", { class: "dd-seat-left", "data-left": "" }, top);
            const big = mk("div", { class: "dd-seat-score" }, seat);
            mk("span", { "data-score": "" }, big);
            mk("small", { class: "dd-goal", "data-goal": "" }, big);
            const bar = mk("div", { class: "dd-bar" }, seat);
            mk("i", { "data-bar": "" }, bar);
          }
          mk("div", { class: "dd-rolled", "data-rolled": "" }, board);
          mk("div", { class: "dd-dice", "data-dice": "" }, board);
          const result = mk("div", { class: "dd-result", "data-result": "", hidden: "" }, board);
          mk("span", { class: "dd-total", "data-total": "" }, result);
          mk("span", { class: "dd-bonus", "data-bonus": "", hidden: "" }, result);
        },
      },
      overlays: {
        roll: {
          title: "Roll your dice",
          body: '<p>Choose how many dice to roll.</p>' +
            '<div class="dd-picks" data-picks role="group" aria-label="Choose dice count">' +
            diceChoices + '</div>',
          note: "1–6 pick dice · Space / Enter roll",
          primary: "Roll", primaryAction: "roll",
        },
        over: {
          title: '<span data-ovtitle></span>',
          body: '<p><span data-ovsub></span></p>',
          note: "R to restart",
          primary: "Play again", primaryAction: "restart",
        },
        pause: {
          title: "Paused",
          primary: "Resume", primaryAction: "resume",
        },
        cheat: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "cheats-close",
          note: "C to close",
          cardActions: [
            { key: "cheat", value: "points", label: "+25 points" },
            { key: "cheat", value: "rolls", label: "+3 rolls" },
            { key: "cheat", value: "lucky", label: "Lucky roll" },
            { key: "cheat", value: "skip", label: "Skip bot" },
          ],
        },
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Desktop", items: [
              '<span class="gui-kbd">1</span>–<span class="gui-kbd">6</span> choose how many dice to roll.',
              '<span class="gui-kbd">Space</span> / <span class="gui-kbd">Enter</span> roll · <span class="gui-kbd">R</span> restart.',
              '<span class="gui-kbd">H</span> help · <span class="gui-kbd">C</span> cheats · <span class="gui-kbd">P</span> / <span class="gui-kbd">Esc</span> pause.',
            ] },
            { title: "Mobile", items: [
              "The roll panel opens on your turn. Tap a number, then tap Roll.",
            ] },
            { title: "Rules", items: [
              "First to the randomized target (150–350) wins; each player gets 15 rolls.",
              "Bonuses: N of a kind = 50 × N, straight 1–N = 40, three pairs = 30.",
              "A coin flip decides who starts; turns alternate.",
              "Cheats are available in solo mode only.",
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
      },
    });

    /* alias legacy conventions onto kit-generated buttons */
    root.querySelectorAll("[data-ui-action]").forEach((b) => { b.dataset.act = b.dataset.uiAction; });
    /* ---------------- refs ---------------- */
    const $ = (s) => root.querySelector(s);
    /* label update via .gui-btn-label (no button.textContent, no CSS.escape) */
    const setHudButton = (action, { label, icon, active, disabled } = {}) => {
        const b = root.querySelector('[data-ui-action="' + action + '"]');
        if (!b) return;
        if (label !== undefined) {
            const span = b.querySelector(".gui-btn-label");
            if (span) span.textContent = label;
            b.setAttribute("aria-label", label);
        }
        if (icon) {
            const svg = b.querySelector("svg");
            if (svg) svg.outerHTML = iconSVG(icon, { size: 14 });
        }
        if (active !== undefined) b.classList.toggle("on", active);
        if (disabled !== undefined) b.disabled = disabled;
    };

    const statusEl = $("[data-status]");
    const diceBox = $("[data-dice]");
    const rolledEl = $("[data-rolled]");
    const resultBox = $("[data-result]");
    const totalEl = $("[data-total]");
    const bonusEl = $("[data-bonus]");
    const rollBtn = $('[data-ov="roll"] [data-act="roll"]');
    const rollOv = $('[data-ov="roll"]');
    const overOv = $('[data-ov="over"]');
    const cheatOv = $('[data-ov="cheat"]');
    const pauseOv = $('[data-ov="pause"]');
    const helpOv = $('[data-ov="help"]');
    const ovTitle = $("[data-ovtitle]");
    const ovSub = $("[data-ovsub]");
    const pauseBtn = $("[data-pause]");
    const cheatBtns = [...root.querySelectorAll("[data-cheat]")];
    const hud = {
        you: $('[data-hud="you"]'),
        rival: $('[data-hud="rival"]'),
        rivalLabel: $('[data-hud="rival-label"]'),
        left: $('[data-hud="left"]'),
        first: $('[data-hud="first"]'),
        mode: $('[data-hud="mode"]'),
        flags: $('[data-hud="flags"]'),
    };
    const seatEls = [...root.querySelectorAll(".dd-seat")].map((el) => ({
        el,
        name: el.querySelector("[data-name]"),
        score: el.querySelector("[data-score]"),
        goal: el.querySelector("[data-goal]"),
        left: el.querySelector("[data-left]"),
        bar: el.querySelector("[data-bar]"),
    }));

    const dieEls = [];
    for (let i = 0; i < 6; i++) {
        const d = document.createElement("div");
        d.className = "dd-die";
        d.innerHTML =
            '<svg viewBox="0 0 60 60" aria-hidden="true"><rect class="dd-die-bg" x="3" y="3" width="54" height="54" rx="13"></rect><g class="dd-pips"></g></svg>';
        diceBox.appendChild(d);
        dieEls.push(d);
    }
    function setFace(el, v) {
        el.querySelector(".dd-pips").innerHTML = (PIP[v] || [])
            .map((p) => '<circle class="dd-pip" cx="' + p[0] + '" cy="' + p[1] + '" r="5"></circle>')
            .join("");
    }
    function showFaces(arr) {
        dieEls.forEach((el, i) => {
            el.style.display = i < arr.length ? "" : "none";
            el.classList.remove("rolling");
            setFace(el, arr[i] || 0);
        });
    }

    const chipEls = [...root.querySelectorAll("[data-n]")];

    /* ---------------- state ---------------- */
    let state = null;
    let shownLastId = 0, animId = 0, booted = false, rolling = false, gen = 0;
    let botTimer = null;
    const youName = (playerName && String(playerName).trim()) || "You";

    /* timer sadar-pause: semua deadline memakai anchor Date.now() yang digeser
       saat resume sehingga bot/animasi tidak loncat setelah freeze. */
    const timers = new Set();
    let freezeAt = 0;
    function later(fn, ms) {
        const rec = { fn, due: (freezeAt || Date.now()) + ms, id: 0 };
        rec.arm = () => {
            rec.id = setTimeout(() => {
                rec.id = 0;
                if (freezeAt) return;
                timers.delete(rec);
                if (!destroyed) fn();
            }, Math.max(0, rec.due - Date.now()));
        };
        timers.add(rec);
        if (!freezeAt) rec.arm();
        return rec;
    }
    function cancelLater(rec) {
        if (!rec) return;
        if (rec.id) clearTimeout(rec.id);
        rec.id = 0;
        timers.delete(rec);
    }
    function clearTimers() {
        timers.forEach((rec) => {
            if (rec.id) clearTimeout(rec.id);
            rec.id = 0;
        });
        timers.clear();
    }
    function cancelBot() {
        if (botTimer) { cancelLater(botTimer); botTimer = null; }
    }
    function frozen() { return paused || helpOpen || cheatOpen || destroyed; }
    function freezeTimers() {
        if (freezeAt) return;
        freezeAt = Date.now();
        timers.forEach((rec) => { if (rec.id) { clearTimeout(rec.id); rec.id = 0; } });
    }
    function thawTimers() {
        if (!freezeAt) return;
        const shift = Date.now() - freezeAt;
        freezeAt = 0;
        timers.forEach((rec) => { rec.due += shift; rec.arm(); });
    }
    function syncFreeze() {
        if (frozen()) freezeTimers();
        else thawTimers();
    }

    /* Giliran pertama dan target skor diacak tiap game; posisi host acak per sesi. */
    function freshState(hostSeat) {
        const first = Math.random() < 0.5 ? 0 : 1;
        return {
            hostSeat, first, turn: first,
            phase: "play", winner: null, target: randomTarget(),
            scores: [0, 0], left: [MAX_ROLLS, MAX_ROLLS], counts: [5, 5],
            last: null, rollId: 0,
            lucky: false, skipBot: false, // cheat flags (mode AI saja)
        };
    }

    function localSeat() {
        if (!online) return 0;
        if (!state) return null;
        return isHost ? state.hostSeat : 1 - state.hostSeat;
    }
    function seatName(s) {
        return online ? "Player " + (s + 1) : (s === 0 ? youName : "Bot");
    }
    function canAct() {
        const me = localSeat();
        return !!state && state.phase === "play" && !rolling && !frozen() &&
            me != null && state.turn === me && state.left[me] > 0;
    }

    /* ---------------- rules engine (host / lokal saja yang menghitung) ---------------- */
    function checkEnd(actor) {
        if (state.scores[actor] >= state.target) {
            state.phase = "over"; state.winner = actor; return true;
        }
        if (state.left[0] <= 0 && state.left[1] <= 0) {
            state.phase = "over";
            state.winner = state.scores[0] === state.scores[1] ? "draw"
                : (state.scores[0] > state.scores[1] ? 0 : 1);
            return true;
        }
        return false;
    }
    function advance(actor) {
        const other = 1 - actor;
        if (!online && state.skipBot && other === 1) {
            state.skipBot = false;
            if (state.left[actor] > 0) { state.turn = actor; return; }
        }
        state.turn = state.left[other] > 0 ? other : actor;
    }

    function applyAction(action, actor) {
        if (!state || !action || (actor !== 0 && actor !== 1)) return;
        const t = action.type;
        if (t === "restart") {
            state = freshState(state.hostSeat);
            target = state.target;
            publish();
            return;
        }
        if (state.phase !== "play") return;
        if (t === "count") {
            const n = Math.floor(+action.n);
            if (state.turn !== actor || !(n >= 1 && n <= 6) || state.counts[actor] === n) return;
            state.counts[actor] = n;
            publish();
            return;
        }
        if (t === "roll") {
            if (state.turn !== actor || state.left[actor] <= 0) return;
            let dice = rollDice(state.counts[actor]);
            if (!online && actor === 0 && state.lucky) {
                const f = 1 + ((Math.random() * 6) | 0);
                dice = dice.map(() => f);
                state.lucky = false;
            }
            const res = scoreRoll(dice);
            state.scores[actor] += res.total;
            state.left[actor] -= 1;
            state.rollId += 1;
            state.last = {
                id: state.rollId, seat: actor, dice,
                sum: res.sum, bonus: res.bonus, total: res.total, bonusName: res.bonusName,
            };
            if (!checkEnd(actor)) advance(actor);
            publish();
            return;
        }
        if (t === "cheat" && !online && actor === 0) {
            const k = action.kind;
            if (k === "points") { state.scores[0] += 25; checkEnd(0); }
            else if (k === "rolls") { state.left[0] += 3; }
            else if (k === "lucky") { state.lucky = true; }
            else if (k === "skip") { state.skipBot = true; }
            else return;
            publish();
        }
    }

    function publish() {
        syncView();
        if (online && isHost) room.publishState(state).catch(console.warn);
    }
    function submitAction(action) {
        if (online && !isHost) { room.sendAction(action).catch(console.warn); return; }
        const me = localSeat();
        if (me == null) return;
        applyAction(action, me);
    }
    function tryRoll() { if (canAct()) submitAction({ type: "roll" }); }
    function tryCount(n) { if (canAct() && n >= 1 && n <= 6) submitAction({ type: "count", n }); }

    /* ---------------- bot (mode AI) ---------------- */
    function scheduleBot() {
        cancelBot();
        if (frozen() || online || !state || state.phase !== "play" || state.turn !== 1 || rolling) return;
        const g = gen;
        botTimer = later(() => {
            botTimer = null;
            if (g !== gen || !state || state.phase !== "play" || state.turn !== 1 || rolling) return;
            const n = Math.random() < 0.6 ? 6 : 5;
            if (state.counts[1] !== n) applyAction({ type: "count", n }, 1);
            applyAction({ type: "roll" }, 1);
        }, 850 + Math.random() * 650);
    }

    /* ---------------- render ---------------- */
    function winnerText() {
        if (state.winner === "draw") return "Draw";
        return state.winner === localSeat() ? "You win!" : seatName(state.winner) + " wins";
    }
    function render() {
        const st = state;
        const me = localSeat();
        const goal = st ? st.target : target;

        hud.you.textContent = (st ? st.scores[0] : 0) + "/" + goal;
        hud.rival.textContent = (st ? st.scores[1] : 0) + "/" + goal;
        hud.rivalLabel.textContent = online ? "P" + (me === 0 ? 2 : 1) : "BOT";
        hud.left.textContent = st && me != null ? String(st.left[me]) : "";
        hud.first.textContent = st && me != null
            ? (st.first === me ? "YOU" : seatName(st.first)) : "";
        hud.mode.textContent = online
            ? "Online · you are " + (me != null ? seatName(me) : "…") : "vs Bot";
        const flags = st && !online
            ? (st.lucky ? "LUCKY" : "") + (st.lucky && st.skipBot ? " · " : "") + (st.skipBot ? "BOT SKIP" : "")
            : "";
        hud.flags.textContent = flags;
        hud.flags.hidden = !flags;

        for (let s = 0; s < 2; s++) {
            const r = seatEls[s];
            r.name.textContent = seatName(s) + (online && s === me ? " · you" : "");
            r.score.textContent = st ? String(st.scores[s]) : "0";
            r.goal.textContent = " / " + goal;
            r.left.textContent = st ? st.left[s] + " left" : "–";
            r.bar.style.width = st ? Math.min(100, (st.scores[s] / goal) * 100) + "%" : "0%";
            r.el.classList.toggle("on", !!st && st.phase === "play" && st.turn === s);
        }

        if (!rolling) {
            const arr = st && st.last ? st.last.dice
                : new Array(st && me != null ? st.counts[me] : 5).fill(0);
            showFaces(arr);
        }
        if (st && st.last && !rolling) {
            rolledEl.textContent = seatName(st.last.seat) + " rolled";
            resultBox.hidden = false;
            totalEl.textContent = "+" + st.last.total;
            bonusEl.hidden = st.last.bonus <= 0;
            if (st.last.bonus > 0) bonusEl.textContent = "+" + st.last.bonus + " " + st.last.bonusName;
        } else {
            rolledEl.textContent = rolling && st && st.last ? seatName(st.last.seat) + " rolling…" : "";
            resultBox.hidden = true;
        }

        const myCount = st && me != null ? st.counts[me] : 5;
        const ok = canAct();
        /* panel dadu mengikuti giliran: muncul otomatis saat pemain bisa roll,
           langsung tertutup setelah roll / saat overlay lain aktif. */
        const showRoll = ok && !helpOpen && !cheatOpen && !paused;
        if (showRoll && !rollOpen) rollOpen = true;
        else if (!showRoll && rollOpen) rollOpen = false;
        rollOv.hidden = !rollOpen || helpOpen || cheatOpen || paused;
        chipEls.forEach((c) => {
            const n = +c.dataset.n;
            c.classList.toggle("on", n === myCount);
            c.disabled = !ok;
        });
        rollBtn.disabled = !ok;

        statusEl.textContent = paused ? "Paused" : !st ? "Connecting…"
            : st.phase === "over" ? winnerText()
                : rolling ? seatName(st.last.seat) + " rolling…"
                    : st.turn === me ? "Your turn" : seatName(st.turn) + "'s turn";

        const showOver = !!st && st.phase === "over" && !rolling;
        overOv.hidden = !showOver || helpOpen || cheatOpen || paused;
        if (showOver) {
            ovTitle.textContent = winnerText();
            ovTitle.className = st.winner === "draw" ? "" : (st.winner === me ? "win" : "lose");
            ovSub.textContent = seatName(0) + " " + st.scores[0] + " — " + st.scores[1] + " " + seatName(1);
        }
        pauseOv.hidden = !paused || helpOpen || cheatOpen;
        cheatOv.hidden = online || !cheatOpen || helpOpen;
        helpOv.hidden = !helpOpen;
        cheatBtns.forEach((b) => { b.disabled = !st || st.phase !== "play" || frozen(); });

        const cbtn = root.querySelector("[data-cheats]");
        const active = st && !online
            ? (st.lucky ? 1 : 0) + (st.skipBot ? 1 : 0) : 0;
        setHudButton("cheats", { label: active > 0 ? "Cheats " + active : "Cheats", active: active > 0, disabled: online });
        setHudButton("pause", { label: paused ? "Resume" : "Pause", icon: paused ? "play" : "pause", disabled: online });
        if (pauseBtn) pauseBtn.setAttribute("title", paused ? "Resume (P)" : "Pause (P)");
        if (!frozen()) scheduleBot();
    }

    /* ---------------- animasi (kosmetik, tidak mengubah state) ---------------- */
    function animateLast(done) {
        const my = ++gen;
        rolling = true;
        render();
        const finals = state.last.dice;
        dieEls.forEach((el, i) => {
            el.style.display = i < finals.length ? "" : "none";
            el.classList.remove("rolling");
        });
        const els = dieEls.slice(0, finals.length);
        els.forEach((el, j) => {
            el.classList.add("rolling");
            const t0 = j * 60;
            for (let s = 1; s <= 4; s++) {
                later(() => { if (gen === my) setFace(el, 1 + ((Math.random() * 6) | 0)); }, t0 + s * 80);
            }
            later(() => {
                if (gen !== my) return;
                el.classList.remove("rolling");
                setFace(el, finals[j]);
            }, t0 + 400);
        });
        later(() => { if (gen === my) done(); }, finals.length * 60 + 430);
    }

    function syncView() {
        cancelBot();
        if (!state) { render(); return; }
        if (!state.last) { // game baru / restart
            gen += 1;
            clearTimers();
            botTimer = null;
            rolling = false;
            animId = 0;
            shownLastId = 0;
            render();
            booted = true;
            scheduleBot();
            return;
        }
        if (state.last.id !== shownLastId && state.last.id !== animId) {
            if (!booted) { // join di tengah game: langsung tampilkan, tanpa animasi
                shownLastId = state.last.id;
                render();
                scheduleBot();
            } else {
                const id = state.last.id;
                animId = id;
                animateLast(() => {
                    animId = 0;
                    shownLastId = id;
                    rolling = false;
                    render();
                    scheduleBot();
                });
            }
        } else {
            render();
            if (!rolling) scheduleBot();
        }
        booted = true;
    }

    /* ---------------- UI toggles ---------------- */
    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatOpen = false;
        syncFreeze();
        render();
    }
    function toggleCheats(on) {
        if (online) return;
        cheatOpen = typeof on === "boolean" ? on : !cheatOpen;
        if (cheatOpen) helpOpen = false;
        syncFreeze();
        render();
    }
    function togglePause(on) {
        if (online) return;
        paused = typeof on === "boolean" ? on : !paused;
        syncFreeze();
        render();
    }
    function restartGame() {
        paused = false;
        helpOpen = false;
        cheatOpen = false;
        syncFreeze();
        submitAction({ type: "restart" });
    }

    /* ---------------- input: mouse / tap ---------------- */
    function handleClick(event) {
        if (destroyed) return;
        const t = event.target;
        if (!t || !t.closest) return;
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-act='help-close']")) { toggleHelp(false); return; }
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-cheats]")) { toggleCheats(); return; }
        if (t.closest("[data-act='cheats-close']")) { toggleCheats(false); return; }
        if (t.closest("[data-pause]")) { togglePause(); return; }
        if (t === cheatOv) { toggleCheats(false); return; }
        if (t === helpOv) { toggleHelp(false); return; }
        const chip = t.closest(".dd-num");
        if (chip && !chip.disabled) { tryCount(+chip.dataset.n); return; }
        const cheat = t.closest("[data-cheat]");
        if (cheat && !cheat.disabled && !frozen()) { submitAction({ type: "cheat", kind: cheat.dataset.cheat }); return; }
        const b = t.closest("[data-act]");
        if (!b || b.disabled) return;
        const act = b.dataset.act;
        if (act === "roll") tryRoll();
        else if (act === "restart") restartGame();
        else if (act === "resume") togglePause(false);
    }
    root.addEventListener("click", handleClick);

    /* ---------------- input: keyboard (desktop) ---------------- */
    function onKey(e) {
        if (!root.isConnected || destroyed) return;
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        const t = e.target;
        if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
        const code = e.code || "";
        const k = (e.key || "").toLowerCase();
        if (e.repeat) return;

        /* prioritas UI: help → cheats → pause/Escape → restart → aksi game */
        if (code === "KeyH" || k === "h") { toggleHelp(); e.preventDefault(); return; }
        if (code === "KeyC" || k === "c") { if (!helpOpen) toggleCheats(); e.preventDefault(); return; }
        if (code === "KeyP" || code === "Escape" || k === "p" || k === "escape") {
            if (helpOpen) toggleHelp(false);
            else if (cheatOpen) toggleCheats(false);
            else if (!online) togglePause();
            e.preventDefault(); return;
        }
        if (code === "KeyR" || k === "r") { if (state) restartGame(); e.preventDefault(); return; }
        if (helpOpen || cheatOpen || paused || !state) return;
        if (code === "Space" || code === "Enter") {
            if (t && t.closest && t.closest("button")) return; // tombol ter-focus menangani sendiri
            e.preventDefault();
            tryRoll();
        } else if (/^(Digit|Numpad)[1-6]$/.test(code)) {
            tryCount(+code.slice(-1));
        }
    }
    document.addEventListener("keydown", onKey);

    /* ---------------- wiring mode ---------------- */
    const offs = [];
    syncFreeze();
    if (online) {
        offs.push(room.onRoom((nextRoom) => { roomData = nextRoom; render(); }));
        if (isHost) {
            // Posisi host diacak: bisa jadi Player 1 atau Player 2.
            state = freshState(Math.random() < 0.5 ? 0 : 1);
            target = state.target;
            publish();
            offs.push(room.onAction((action) => applyAction(action, 1 - state.hostSeat)));
        } else {
            offs.push(room.onState((nextState) => {
                state = nextState;
                if (nextState?.target) target = nextState.target;
                syncView();
            }));
        }
    } else {
        state = freshState(0);
        target = state.target;
        syncView();
    }

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"dice-roller"));
            destroyed = true;
            gen += 1;
            cancelBot();
            clearTimers();
            document.removeEventListener("keydown", onKey);
            root.removeEventListener("click", handleClick);
            offs.forEach((off) => { if (typeof off === "function") off(); });
            state = null;
        },
    };
}

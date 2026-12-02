/* ==== GAME: lucky-wheel.js ==== */
/* Lucky Wheel — singleplayer casino spin, template META + mount().
   - Fixed 8-wedge wheel (no level generator).
   - Singleplayer: spin the wheel, manage coins, collect prizes.
   - Economy: start balance 100, each spin costs 10. Payouts add coins,
     Mystery can subtract. Collect all 6 prize types or hit Jackpot to win.
   - Controls: mouse click / tap on wheel or SPIN hub (no virtual pad),
     keyboard Space/Enter = spin, H = help, C = cheats, P/Esc = pause,
     R = restart.
   - Layout: HUD bar + fill-height board, overlays are internal modals. */

import { iconSVG } from "../JS/icons.js";
import { createGameShell } from "../JS/game-ui.js";

const SEGMENTS = [
    { icon: "star", label: "Star", short: "Star", weight: 2, collect: "star", pay: 8 },
    { icon: "candy", label: "Candy", short: "Candy", weight: 2, collect: "candy", pay: 8 },
    { icon: "gem", label: "Gem", short: "Gem", weight: 2, collect: "gem", pay: 8 },
    { icon: "ticket", label: "Ticket", short: "Ticket", weight: 2, collect: "ticket", pay: 8 },
    { icon: "coin", label: "Coin x2", short: "x2", weight: 3, collect: "coin", pay: 20 },
    { icon: "coin", label: "Coin x5", short: "x5", weight: 1, collect: "coin", pay: 50 },
    { icon: "jackpot", label: "Jackpot", short: "JACKPOT", weight: 1, collect: null, pay: 100 },
    { icon: "mystery", label: "Mystery", short: "Mystery", weight: 3, collect: "mystery", pay: 0 },
];
const COLLECT_KEYS = ["star", "candy", "gem", "ticket", "coin", "mystery"];
const COLLECT_LABELS = { star: "Star", candy: "Candy", gem: "Gem", ticket: "Ticket", coin: "Coin", mystery: "Mystery" };
const TOTAL_SPINS = 12;
const START_BALANCE = 100;
const SPIN_COST = 10;
const SPIN_MS = 3700;
/* Mystery: [delta, weight] — can grow or shrink the balance */
const MYSTERY_OUTCOMES = [[-20, 2], [-10, 3], [5, 3], [15, 2], [30, 1]];

function spinIndex(rng = Math.random) {
    let total = 0;
    for (const s of SEGMENTS) total += s.weight;
    let r = rng() * total;
    for (let i = 0; i < SEGMENTS.length; i++) {
        r -= SEGMENTS[i].weight;
        if (r < 0) return i;
    }
    return SEGMENTS.length - 1;
}

function mysteryDelta(rng = Math.random) {
    let total = 0;
    for (const [, w] of MYSTERY_OUTCOMES) total += w;
    let r = rng() * total;
    for (const [d, w] of MYSTERY_OUTCOMES) {
        r -= w;
        if (r < 0) return d;
    }
    return MYSTERY_OUTCOMES[MYSTERY_OUTCOMES.length - 1][0];
}

function collectionComplete(list) {
    const set = new Set(list);
    return COLLECT_KEYS.every((k) => set.has(k));
}

export const META = {
    id: "lucky-wheel", // harus sama dengan nama file (tanpa .js)
    name: "Lucky Wheel",
    category: "casino",
    catLabel: "Casino",
    desc: "Spin the prize wheel, collect all 6 prizes or hit the Jackpot. Every spin costs coins.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="24" cy="27" r="15"/><path d="M24 12v30"/><path d="M9 27h30"/><path d="M13.4 16.4l21.2 21.2"/><path d="M34.6 16.4L13.4 37.6"/><circle cx="24" cy="27" r="3" fill="currentColor" stroke="none"/><path d="M18.5 2h11L24 9.5z" fill="currentColor" stroke="none"/></svg>',
    bg: ["#fde68a", "#fbbf24"],
    bestKey: "luckyWheelBest",
};

export function mount(root, context = {}) {
    const { onExit = () => {} } = context;
    let state = null;

    /* ---------------- local UI state ---------------- */
    let cheatOpen = false;
    let helpOpen = true; // show How to play on game entry
    let paused = false;
    let destroyed = false;
    let spinTimer = null;
    let shownRot = 0;
    let frozenTransform = null;
    const timers = new Set();

    /* timer sadar-pause: semua deadline memakai anchor Date.now() yang
       digeser saat resume sehingga spin tidak loncat setelah freeze. */
    let freezeAt = 0;
    function schedule(ms, fn) {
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
    function cancelTimer(rec) {
        if (!rec) return;
        if (rec.id) clearTimeout(rec.id);
        rec.id = 0;
        timers.delete(rec);
    }
    function freezeTimers() {
        if (freezeAt) return;
        freezeAt = Date.now();
        for (const rec of timers) { if (rec.id) clearTimeout(rec.id); rec.id = 0; }
    }
    function thawTimers() {
        if (!freezeAt) return;
        const shift = Date.now() - freezeAt;
        freezeAt = 0;
        for (const rec of timers) { rec.due += shift; rec.arm(); }
    }
    function freezeWheel() {
        if (frozenTransform != null) return;
        const m = getComputedStyle(wheelSvg).transform;
        frozenTransform = m && m !== "none" ? m : "rotate(" + shownRot + "deg)";
        wheelSvg.style.transition = "none";
        wheelSvg.style.transform = frozenTransform;
        void wheelSvg.getBoundingClientRect();
    }
    function thawWheel() {
        if (frozenTransform == null) return;
        frozenTransform = null;
        wheelSvg.style.transition = "";
        wheelSvg.style.transform = "rotate(" + shownRot + "deg)";
    }
    function syncFreeze() {
        const frozen = paused || helpOpen || cheatOpen;
        if (frozen) { freezeTimers(); freezeWheel(); }
        else { thawTimers(); thawWheel(); }
    }

    /* ---------------- shell: shared HUD, board and overlays ---------------- */
    createGameShell(root, {
        prefix: "lw-app",
        dataKey: "lw",
        category: context.category || META.category,
        boardClass: "lw-board",
        hud: {
            keys: { score: "coins", best: "best" },
            hiddenChips: ["bet", "turn"],
            values: { coins: String(START_BALANCE), best: "0" },
        },
        info: [
            { raw: '<span class="gui-chip" data-status>Ready</span>' },
            { raw: '<span class="gui-chip">SPINS <b data-hud="spins">' + TOTAL_SPINS + '</b></span>' },
            { raw: '<span class="gui-chip">PRIZES <b data-hud="prizes">0/6</b></span>' },
        ],
        controls: [
            { label: "Spin", attrs: ' data-act="spin" data-spin-btn title="Space / Enter"' },
        ],
        board: {
            type: "builder",
            build(board, { mk }) {
                const layout = mk("div", { class: "lw-layout" }, board);
                const wrap = mk("div", { class: "lw-wheel-wrap" }, layout);
                mk("svg", { class: "lw-wheel off", "data-el": "wheel", "data-act": "spin", viewBox: "-200 -200 400 400", role: "button", "aria-label": "Spin the wheel" }, wrap);
                const pointer = mk("div", { class: "lw-pointer" }, wrap);
                pointer.insertAdjacentHTML("beforeend", '<svg viewBox="0 0 30 34" width="24" height="28" aria-hidden="true"><path d="M3 3h24L15 31z" fill="#e3b341" stroke="#0b1020" stroke-width="2.5" stroke-linejoin="round"/></svg>');
                const hub = mk("div", { class: "lw-hub" }, wrap);
                const spin = mk("button", { class: "lw-spin", type: "button", "data-act": "spin", disabled: "" }, hub);
                mk("b", { text: "SPIN" }, spin);
                mk("small", { text: "−" + SPIN_COST }, spin);
                const side = mk("div", { class: "lw-side" }, layout);
                mk("div", { "data-el": "player" }, side);
                mk("div", { class: "lw-banner", "data-el": "banner", "aria-live": "polite" }, side);
            },
        },
        overlays: {
            over: {
                title: '<span data-el="overTitle"></span>',
                body: '<p><span data-el="overSub"></span></p><p class="gui-note"><span data-el="overStats"></span></p>',
                note: "R to restart",
                primary: "Play again", primaryAction: "restart",
                actions: [{ label: "Exit game", attrs: " data-exit" }],
            },
            pause: {
                title: "Paused",
                primary: "Resume", primaryAction: "resume",
            },
            cheats: {
                title: "Cheats",
                closeLabel: "Close", closeAction: "cheats-close",
                note: "C to close",
                cardActions: [
                    { key: "cheat", value: "coins", label: "+100 coins" },
                    { key: "cheat", value: "spins", label: "+5 spins" },
                    { key: "cheat", value: "grant", label: "Grant missing prize" },
                    { key: "cheat", value: "jackpot", label: "Next spin: Jackpot" },
                    { key: "cheat", value: "coin5", label: "Next spin: Coin x5" },
                ],
            },
            help: {
                title: "How to play",
                closeLabel: "Close", closeAction: "help-close",
                sections: [
                    { title: "Desktop", items: [
                        "Click the wheel or the SPIN hub to spin.",
                        '<span class="gui-kbd">Space</span> / <span class="gui-kbd">Enter</span> spin · <span class="gui-kbd">R</span> restart.',
                        '<span class="gui-kbd">H</span> help · <span class="gui-kbd">C</span> cheats · <span class="gui-kbd">P</span> / <span class="gui-kbd">Esc</span> pause.',
                    ] },
                    { title: "Mobile", items: [
                        "Tap SPIN in the controls or the wheel hub to spin.",
                    ] },
                    { title: "Rules", items: [
                        "Every spin costs " + SPIN_COST + " coins. Prizes pay coins; Mystery can take them away.",
                        "Collect all 6 prize types or land the Jackpot to win.",
                        "If you run out of spins or coins, the game ends.",
                        "Your best balance is saved on this device.",
                    ] },
                ],
                note: "Press H to reopen this guide",
                primary: "Got it", primaryAction: "help-close",
            },
        },
    });

    /* alias legacy selectors onto kit-generated nodes */
    root.querySelectorAll("[data-ui-action]").forEach((b) => { b.dataset.act = b.dataset.uiAction; });
    root.querySelectorAll("[data-ov]").forEach((el) => { el.dataset.el = el.dataset.ov; });
    const bestChipEl = root.querySelector('[data-gui-hud] [data-hud="best"]');
    if (bestChipEl && bestChipEl.parentElement) bestChipEl.parentElement.dataset.bestChip = "";
    root.querySelectorAll('[data-ov="cheats"] .gui-toggle').forEach((b) => {
        if (b.firstChild && b.firstChild.nodeType === 3) {
            const label = document.createElement("span");
            label.className = "gui-btn-label";
            label.textContent = b.firstChild.textContent;
            b.firstChild.replaceWith(label);
        }
    });

    /* ---------------- refs ---------------- */
    const $ = (s) => root.querySelector(s);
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

    const wheelSvg = $('[data-el="wheel"]');
    const playerEl = $('[data-el="player"]');
    const bannerEl = $('[data-el="banner"]');
    const statusEl = $("[data-status]");
    const spinBtn = $(".lw-spin");
    const hudSpinBtn = $("[data-spin-btn]");
    const pauseBtn = $("[data-pause]");
    const overEl = $('[data-el="over"]');
    const overTitle = $('[data-el="overTitle"]');
    const overSub = $('[data-el="overSub"]');
    const overStats = $('[data-el="overStats"]');
    const pauseEl = $('[data-el="pause"]');
    const cheatsEl = $('[data-el="cheats"]');
    const helpEl = $('[data-el="help"]');
    const bestChip = $("[data-best-chip]");
    const cheatBtns = Array.prototype.slice.call(root.querySelectorAll("[data-cheat]"));
    const hud = {
        coins: $('[data-hud="coins"]'),
        spins: $('[data-hud="spins"]'),
        prizes: $('[data-hud="prizes"]'),
        best: $('[data-hud="best"]'),
    };

    /* ---------------- icons ---------------- */
    const ICONS = {
        star: '<polygon points="0,-12 2.8,-3.9 11.4,-3.7 4.6,1.5 7.1,9.7 0,4.8 -7.1,9.7 -4.6,1.5 -11.4,-3.7 -2.8,-3.9" fill="#fffbeb" stroke="#b45309" stroke-width="1.4" stroke-linejoin="round"/>',
        candy: '<path d="M-4 0l-9-5.5v11z" fill="#fff1f2" stroke="#be123c" stroke-width="1.4" stroke-linejoin="round"/><path d="M4 0l9-5.5v11z" fill="#fff1f2" stroke="#be123c" stroke-width="1.4" stroke-linejoin="round"/><circle r="7.5" fill="#fff1f2" stroke="#be123c" stroke-width="1.4"/><path d="M-4.5-2.6q4.5 5.2 9 0" fill="none" stroke="#be123c" stroke-width="1.4" stroke-linecap="round"/><path d="M-4.5 2q4.5-5.2 9 0" fill="none" stroke="#be123c" stroke-width="1.2" stroke-linecap="round"/>',
        gem: '<polygon points="0,-11 9,-4 5.5,10 -5.5,10 -9,-4" fill="#cffafe" stroke="#0e7490" stroke-width="1.4" stroke-linejoin="round"/><path d="M-9-4h18M0-11l-5.5 21M0-11l5.5 21" fill="none" stroke="#0e7490" stroke-width="1" opacity=".7"/>',
        ticket: '<rect x="-12" y="-7" width="24" height="14" rx="2.5" fill="#eef2ff" stroke="#4338ca" stroke-width="1.4"/><line x1="-4" y1="-7" x2="-4" y2="7" stroke="#4338ca" stroke-width="1.4" stroke-dasharray="2.4 2.2"/>',
        coin: '<circle r="11" fill="#fcd34d" stroke="#92400e" stroke-width="1.6"/><circle r="7.6" fill="none" stroke="#92400e" stroke-width="1.2" opacity=".8"/><text y="4" font-size="11" font-weight="800" text-anchor="middle" font-family="inherit" fill="#92400e">$</text>',
        jackpot: '<path d="M-11 7L-12.5-5-6-1 0-9 6-1 12.5-5 11 7z" fill="#fffbeb" stroke="#b45309" stroke-width="1.4" stroke-linejoin="round"/><circle cx="-12.5" cy="-6.5" r="1.6" fill="#fbbf24"/><circle cx="0" cy="-10.5" r="1.6" fill="#fbbf24"/><circle cx="12.5" cy="-6.5" r="1.6" fill="#fbbf24"/>',
        mystery: '<circle r="11" fill="#312e81" stroke="#a5b4fc" stroke-width="1.5"/><text y="4.5" font-size="14" font-weight="800" text-anchor="middle" font-family="inherit" fill="#e0e7ff">?</text>',
    };
    const icon = (key, size) =>
        '<svg viewBox="-14 -14 28 28" width="' + size + '" height="' + size + '" aria-hidden="true">' + ICONS[key] + "</svg>";

    /* ---------------- static wheel art (fixed layout, muted flat wedges) ---------------- */
    {
        const P = (r, deg) => {
            const a = (deg * Math.PI) / 180;
            return (r * Math.sin(a)).toFixed(2) + " " + (-r * Math.cos(a)).toFixed(2);
        };
        const R = 185;
        let s = '<circle r="193" fill="#0e1420"/>';
        for (let i = 0; i < 8; i++) {
            const fill = SEGMENTS[i].icon === "jackpot" ? "#3d2f12" : i % 2 ? "#1c2434" : "#242e42";
            s += '<path d="M0 0 L' + P(R, i * 45 - 22.5) + " A" + R + " " + R + " 0 0 1 " + P(R, i * 45 + 22.5) +
                ' Z" fill="' + fill + '" stroke="#0e1420" stroke-width="2"/>';
        }
        s += '<circle r="' + R + '" fill="none" stroke="#e3b341" stroke-width="3" opacity=".9"/>';
        for (let i = 0; i < 8; i++) {
            const seg = SEGMENTS[i];
            s += '<g transform="rotate(' + i * 45 + ')">' +
                '<g transform="translate(0,-141) scale(1.55)">' + ICONS[seg.icon] + "</g>" +
                '<text x="0" y="-100" font-size="13" font-weight="800" text-anchor="middle" font-family="inherit" fill="#dfe5f1" stroke="#0e1420" stroke-width="2.5" paint-order="stroke">' + seg.short + "</text></g>";
        }
        s += '<circle r="86" fill="#0e1420" stroke="#2a3550" stroke-width="2"/>';
        wheelSvg.innerHTML = s;
    }

    let best = 0;
    try { best = Number(localStorage.getItem(META.bestKey)) || 0; } catch (_) { /* ignore */ }
    let savedGame = null;

    /* ---------------- state ---------------- */
    function newPlayer() {
        return { coins: START_BALANCE, spins: TOTAL_SPINS, collected: [], forced: null };
    }
    function freshState() {
        return {
            gameId: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
            phase: "idle",            // idle | spinning | over
            wheelRot: 0,
            spinId: 0,
            pendingIdx: null,         // segment index while the wheel turns
            last: null,               // { idx, pay, isNew, label }
            won: false,
            reason: "",
            player: newPlayer(),
        };
    }
    function canSpin(p) { return p.spins > 0 && p.coins >= SPIN_COST; }

    /* ---------------- rules engine ---------------- */
    function startSpin() {
        const p = state.player;
        p.coins -= SPIN_COST;
        p.spins -= 1;
        const idx = p.forced != null ? p.forced : spinIndex();
        p.forced = null;
        const target = (360 - idx * 45) % 360;
        const cur = ((state.wheelRot % 360) + 360) % 360;
        let delta = target - cur;
        if (delta <= 0) delta += 360;
        state.wheelRot += delta + 360 * 3;
        state.spinId += 1;
        state.pendingIdx = idx;
        state.phase = "spinning";
        state.last = null;
        publish();
        cancelTimer(spinTimer);
        spinTimer = schedule(SPIN_MS, finalizeSpin);
    }

    function finalizeSpin() {
        if (!state || state.phase !== "spinning" || state.pendingIdx == null) return;
        const idx = state.pendingIdx;
        state.pendingIdx = null;
        const p = state.player;
        const seg = SEGMENTS[idx];
        let pay = seg.icon === "mystery" ? mysteryDelta() : seg.pay;
        const before = p.coins;
        p.coins = Math.max(0, p.coins + pay); // balance can shrink but never below 0
        pay = p.coins - before;
        let isNew = false;
        if (seg.collect && !p.collected.includes(seg.collect)) {
            p.collected.push(seg.collect);
            isNew = true;
        }
        state.last = { idx, pay, isNew, label: seg.label };
        state.phase = "idle";
        if (seg.icon === "jackpot") return endGame(true, "Jackpot — instant grand prize.");
        if (collectionComplete(p.collected)) return endGame(true, "Collection complete — all 6 prizes collected.");
        if (!canSpin(p)) return endGame(false, "Out of spins or coins. Collect prizes and manage your balance to win.");
        publish();
    }

    function endGame(won, reason) {
        state.phase = "over";
        state.won = won;
        state.reason = reason;
        publish();
    }

    function applyCheat(id) {
        const p = state.player;
        if (id === "coins") p.coins += 100;
        else if (id === "spins") p.spins += 5;
        else if (id === "grant") {
            const miss = COLLECT_KEYS.find((k) => !p.collected.includes(k));
            if (miss) {
                p.collected.push(miss);
                state.last = { idx: -1, pay: 0, isNew: true, label: COLLECT_LABELS[miss] + " (cheat)" };
            }
        } else if (id === "jackpot") p.forced = 6;
        else if (id === "coin5") p.forced = 5;
    }

    function applyAction(action) {
        if (!state || !action || typeof action !== "object") return;
        if (action.type === "spin") {
            if (state.phase !== "idle" || !canSpin(state.player)) return;
            startSpin();
        } else if (action.type === "restart") {
            cancelTimer(spinTimer);
            state = freshState();
            publish();
        } else if (action.type === "cheat") {
            if (state.phase !== "idle") return; // no cheats mid-spin / after game over
            applyCheat(action.cheat);
            if (collectionComplete(state.player.collected)) {
                endGame(true, "Collection complete — all 6 prizes collected.");
            } else {
                publish();
            }
        }
    }

    function publish() { render(); }

    /* ---------------- render ---------------- */
    function snapWheel(rot) {
        wheelSvg.style.transition = "none";
        wheelSvg.style.transform = "rotate(" + rot + "deg)";
        void wheelSvg.getBoundingClientRect();
        wheelSvg.style.transition = "";
    }

    function syncPauseButton() {
        setHudButton("pause", { label: paused ? "Resume" : "Pause", icon: paused ? "play" : "pause" });
        pauseBtn.setAttribute("title", paused ? "Resume (P)" : "Pause (P)");
    }

    function playerPanelHTML(p) {
        const stuck = state.phase !== "over" && !canSpin(p);
        const cells = COLLECT_KEYS.map((k) =>
            '<span class="lw-cell' + (p.collected.includes(k) ? " got" : "") + '">' + icon(k, 18) + "</span>"
        ).join("");
        const next = p.forced != null ? '<span class="lw-next">next: ' + SEGMENTS[p.forced].short + "</span>" : "";
        return '<div class="lw-player active">' +
            '<div class="lw-p-head"><span class="lw-pos">YOU</span><span>Your run</span>' +
            (stuck ? '<span class="lw-tag">stuck</span>' : "") + '<span class="lw-dot"></span></div>' +
            '<div class="lw-nums"><span>Coins <b>' + p.coins + "</b></span><span>Spins <b>" + p.spins + "</b></span>" + next + "</div>" +
            '<div class="lw-coll">' + cells + "</div></div>";
    }

    function render() {
        if (destroyed) return;
        const frozen = paused || helpOpen || cheatOpen;
        if (!state) {
            statusEl.textContent = "Ready";
            hud.coins.textContent = String(START_BALANCE);
            hud.spins.textContent = String(TOTAL_SPINS);
            hud.prizes.textContent = "0/6";
            bestChip.hidden = best <= 0;
            hud.best.textContent = String(best);
            spinBtn.disabled = true;
            hudSpinBtn.disabled = true;
            wheelSvg.classList.add("off");
            overEl.hidden = true;
            pauseEl.hidden = !paused || helpOpen || cheatOpen;
            cheatsEl.hidden = !cheatOpen || helpOpen;
            helpEl.hidden = !helpOpen;
            syncPauseButton();
            return;
        }
        const p = state.player;

        hud.coins.textContent = String(p.coins);
        hud.spins.textContent = String(p.spins);
        hud.prizes.textContent = p.collected.length + "/6";
        bestChip.hidden = best <= 0;
        hud.best.textContent = String(best);

        if (state.phase === "over") {
            statusEl.textContent = state.won ? "You win" : "Game over";
        } else if (state.phase === "spinning") {
            statusEl.textContent = "Spinning…";
        } else {
            statusEl.textContent = canSpin(p) ? "Ready to spin" : "No spins left";
        }

        playerEl.innerHTML = playerPanelHTML(p);

        if (state.phase === "spinning") {
            bannerEl.textContent = "Spinning…";
        } else if (state.last) {
            const L = state.last;
            const sign = L.pay > 0 ? "+" + L.pay : L.pay < 0 ? "−" + -L.pay : "±0";
            bannerEl.textContent = L.label + " " + sign + (L.isNew ? " · NEW prize!" : "");
        } else {
            bannerEl.textContent = "Spin the wheel to collect prizes. Every spin costs " + SPIN_COST + " coins.";
        }

        if (state.wheelRot !== shownRot) {
            if (!frozen) {
                if (state.wheelRot < shownRot) snapWheel(state.wheelRot);
                else wheelSvg.style.transform = "rotate(" + state.wheelRot + "deg)";
            }
            shownRot = state.wheelRot;
        }

        const canSpinNow = state.phase === "idle" && canSpin(p) && !frozen;
        spinBtn.disabled = !canSpinNow;
        hudSpinBtn.disabled = !canSpinNow;
        wheelSvg.classList.toggle("off", !canSpinNow);
        cheatBtns.forEach((b) => {
            const k = b.dataset.cheat;
            b.disabled = state.phase !== "idle";
            if (k === "jackpot" || k === "coin5") {
                const on = p.forced === (k === "jackpot" ? 6 : 5);
                b.classList.toggle("on", on);
                const em = b.querySelector("em");
                if (em) em.textContent = on ? "ON" : "OFF";
                const label = b.querySelector(".gui-btn-label");
                if (label) label.textContent = on ? "Armed" : (k === "jackpot" ? "Next spin: Jackpot" : "Next spin: Coin x5");
            }
        });
        syncPauseButton();

        if (state.phase === "over") {
            overTitle.textContent = state.won ? "You win!" : "Game over";
            overSub.textContent = state.reason;
            overStats.textContent = "Balance " + p.coins + " · Prizes " + p.collected.length + "/6 · Spins used " + Math.max(0, TOTAL_SPINS - p.spins);
            if (savedGame !== state.gameId) {
                savedGame = state.gameId;
                if (p.coins > best) {
                    best = p.coins;
                    try { localStorage.setItem(META.bestKey, String(best)); } catch (_) { /* ignore */ }
                }
            }
        }

        overEl.hidden = state.phase !== "over" || helpOpen || cheatOpen || paused;
        pauseEl.hidden = !paused || helpOpen || cheatOpen;
        cheatsEl.hidden = !cheatOpen || helpOpen;
        helpEl.hidden = !helpOpen;
    }

    /* ---------------- input ---------------- */
    function trySpin() {
        if (!state || paused || helpOpen || cheatOpen || state.phase !== "idle") return;
        if (!canSpin(state.player)) return;
        applyAction({ type: "spin" });
    }
    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatOpen = false;
        syncFreeze();
        render();
    }
    function toggleCheats(on) {
        cheatOpen = typeof on === "boolean" ? on : !cheatOpen;
        if (cheatOpen) helpOpen = false;
        syncFreeze();
        render();
    }
    function togglePause(on) {
        paused = typeof on === "boolean" ? on : !paused;
        syncFreeze();
        render();
    }
    function restartGame() {
        paused = false;
        helpOpen = false;
        cheatOpen = false;
        syncFreeze();
        applyAction({ type: "restart" });
    }

    function handleClick(event) {
        if (destroyed) return;
        const t = event.target;
        if (!t || !t.closest) return;
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-cheats]")) { toggleCheats(); return; }
        if (t.closest("[data-pause]")) { togglePause(); return; }
        const btn = t.closest("[data-act]");
        if (btn) {
            const a = btn.dataset.act;
            if (a === "spin") trySpin();
            else if (a === "restart") restartGame();
            else if (a === "pause" || a === "resume") togglePause(false);
            else if (a === "cheats") toggleCheats();
            else if (a === "cheats-close") toggleCheats(false);
            else if (a === "help-close") toggleHelp(false);
            return;
        }
        const ch = t.closest("[data-cheat]");
        if (ch) applyAction({ type: "cheat", cheat: ch.dataset.cheat });
    }

    function handleKey(event) {
        if (destroyed || !root.isConnected) return;
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        const t = event.target;
        if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
        if (event.repeat) return;
        const code = event.code || "";
        const k = (event.key || "").toLowerCase();

        if (code === "KeyH" || k === "h") { toggleHelp(); event.preventDefault(); return; }
        if (code === "KeyC" || k === "c") { if (!helpOpen) toggleCheats(); event.preventDefault(); return; }
        if (code === "KeyP" || code === "Escape" || k === "p" || k === "escape") {
            if (helpOpen) toggleHelp(false);
            else if (cheatOpen) toggleCheats(false);
            else togglePause();
            event.preventDefault(); return;
        }
        if (code === "KeyR" || k === "r") { if (state) restartGame(); event.preventDefault(); return; }
        if (helpOpen || cheatOpen || !state) return;
        if (paused) {
            if (code === "Space" || code === "Enter") { togglePause(false); event.preventDefault(); }
            return;
        }
        if (t && t.closest && t.closest("button")) return;
        if (code === "Space" || code === "Enter") { event.preventDefault(); trySpin(); }
    }

    root.addEventListener("click", handleClick);
    document.addEventListener("keydown", handleKey);
    syncFreeze();

    state = freshState();
    publish();
    render();

    return {
        destroy() {
            destroyed = true;
            timers.forEach((rec) => { if (rec.id) clearTimeout(rec.id); });
            timers.clear();
            root.removeEventListener("click", handleClick);
            document.removeEventListener("keydown", handleKey);
        },
    };
}
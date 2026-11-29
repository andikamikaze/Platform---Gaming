/* ==== GAME: cooking-simulator.js ==== */
import { iconSVG } from "../JS/icons.js";
import { createGameShell } from "../JS/game-ui.js";

/* Cooking Simulator - minimalist race-cooking game.
   Fill the customer order (any order), stop one timing bar, dish is served
   automatically. First to the level target wins the level. 5 random levels.
   AI mode: race vs Bot (random coin toss decides who cooks first).
   Room mode: race vs a friend (random seat assignment P1/P2 + coin toss). */

/*
- Metadata wajib: dibaca oleh tools/build-games-manifest.mjs.
- id harus sama dengan nama file tanpa .js.
*/
export const META = {
    id: "cooking-simulator",
    name: "Cooking Simulator",
    category: "simulation",
    catLabel: "Simulation",
    desc: "Race to cook: fill the order, nail one timing tap, reach the target first.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 20h24a10 10 0 0 1-10 10h-4A10 10 0 0 1 7 20z"/><path d="M31 25h11"/><path d="M16 14c0-2 2-3 2-5"/><path d="M25 14c0-2 2-3 2-5"/></svg>',
    bg: ["#ffedd5", "#ea580c"],
    bestKey: "cookingSimBestLevel",
};

export function mount(root, context = {}) {
    const { mode = "ai", room = null, playerName = "Player", onExit = () => { } } = context;
    const online = mode === "room" && Boolean(room);
    let roomData = room?.room || null;
    let state = null;

    /* ---------------- data ---------------- */
    const MAX_LEVEL = 5;
    const TRAY_MAX = 6;

    const INGREDIENTS = {
        tomato: "Tomato",
        cheese: "Cheese",
        lettuce: "Lettuce",
        bun: "Bun",
        patty: "Patty",
        fish: "Fish",
        rice: "Rice",
        egg: "Egg",
    };
    const ING_IDS = Object.keys(INGREDIENTS);

    const RECIPES = [
        { id: "omelet", name: "Cheese Omelet", ingredients: ["egg", "cheese", "tomato"], tier: 1 },
        { id: "salad", name: "Garden Salad", ingredients: ["lettuce", "tomato", "cheese"], tier: 1 },
        { id: "sushi", name: "Sushi Plate", ingredients: ["rice", "fish", "egg"], tier: 1 },
        { id: "rice-bowl", name: "Rice Bowl", ingredients: ["rice", "egg", "patty"], tier: 1 },
        { id: "burger", name: "Classic Burger", ingredients: ["bun", "patty", "cheese", "tomato"], tier: 2 },
        { id: "fish-burger", name: "Fish Burger", ingredients: ["bun", "fish", "lettuce", "tomato"], tier: 2 },
    ];

    const ICONS = {
        tomato: '<svg viewBox="0 0 24 24"><circle cx="12" cy="14" r="8" fill="#ef4444"/><path d="M12 6c0-2 2-3 4-3M12 6c0-2-2-3-4-3M12 6V4" fill="none" stroke="#22c55e" stroke-width="2" stroke-linecap="round"/></svg>',
        cheese: '<svg viewBox="0 0 24 24"><path d="M2 18v-5L20 6l2 5v7z" fill="#fbbf24"/><circle cx="8" cy="15" r="1.5" fill="#d97706"/><circle cx="14" cy="15" r="1.2" fill="#d97706"/><circle cx="18" cy="12" r="1" fill="#d97706"/></svg>',
        lettuce: '<svg viewBox="0 0 24 24"><path d="M5 15c-3-7 4-13 10-11 6 2 7 9 3 13-3 3-10 3-13-2z" fill="#4ade80"/><path d="M9 16c1-3 5-6 8-6" fill="none" stroke="#15803d" stroke-width="2" stroke-linecap="round"/></svg>',
        bun: '<svg viewBox="0 0 24 24"><path d="M4 13a8 8 0 0 1 16 0z" fill="#fbbf24"/><rect x="4" y="15" width="16" height="4" rx="2" fill="#f59e0b"/><circle cx="9" cy="9" r="0.9" fill="#fff7ed"/><circle cx="13" cy="8" r="0.9" fill="#fff7ed"/><circle cx="16" cy="10" r="0.9" fill="#fff7ed"/></svg>',
        patty: '<svg viewBox="0 0 24 24"><rect x="3" y="9" width="18" height="7" rx="3.5" fill="#92400e"/><path d="M7 11h10" stroke="#78350f" stroke-width="2" stroke-linecap="round"/></svg>',
        fish: '<svg viewBox="0 0 24 24"><path d="M3 12c3-4 8-6 12-3l5-3-1 6 1 6-5-3c-4 3-9 1-12-3z" fill="#60a5fa"/><circle cx="8" cy="11" r="1.1" fill="#0f172a"/></svg>',
        rice: '<svg viewBox="0 0 24 24"><path d="M5 12h14c0 4-3 7-7 7s-7-3-7-7z" fill="#cbd5e1"/><path d="M6 12c0-4 3-7 6-7s6 3 6 7z" fill="#f8fafc"/></svg>',
        egg: '<svg viewBox="0 0 24 24"><path d="M12 4c4 0 8 3 8 7 0 4-3 9-8 9s-8-5-8-9c0-4 4-7 8-7z" fill="#f8fafc"/><circle cx="12" cy="12" r="3.4" fill="#fbbf24"/></svg>',
    };

    /* local (per-client) cheat flags + UI overlays */
    const cheat = { perfect: false, slowBot: false };
    let cheatOpen = false;
    let helpOpen = false;
    let userPaused = false; /* explicit pause via button / P / Escape */
    let paused = false;     /* derived: userPaused || cheatOpen || helpOpen */
    let pauseWallAt = 0;

    /* first-run internal guide (one flag per browser) */
    let seenHelp = true;
    try { seenHelp = localStorage.getItem("cookingSimulatorHelpSeen") === "1"; } catch (_) { seenHelp = true; }
    if (!seenHelp) {
        helpOpen = true;
        try { localStorage.setItem("cookingSimulatorHelpSeen", "1"); } catch (_) { /* storage blocked */ }
    }

    /* ---------------- pure helpers ---------------- */
    const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
    const randInt = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
    const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

    function poolFor(level) {
        return RECIPES.filter((r) => (level >= 3 ? true : r.tier === 1));
    }
    function makeOrder(level) {
        const pool = poolFor(level);
        const r = pool[randInt(0, pool.length - 1)];
        return { id: r.id, name: r.name, ingredients: r.ingredients.slice() };
    }
    /* random level generator - always beatable: target ~3-6 dishes, speed ramps gently */
    function genLevel(level) {
        return {
            level,
            target: 200 + level * 60 + randInt(-2, 2) * 10,
            speed: +(1.0 + 0.18 * level).toFixed(2),
        };
    }
    /* one simple score: ingredient match (any order) 50% + one timing tap 50% */
    function dishQuality(order, tray, pos) {
        const counts = {};
        order.ingredients.forEach((i) => { counts[i] = (counts[i] || 0) + 1; });
        let matched = 0;
        let extra = 0;
        tray.forEach((i) => {
            if (counts[i] > 0) { counts[i]--; matched++; } else { extra++; }
        });
        const ing = clamp(Math.round((matched / order.ingredients.length) * 100 - extra * 15), 0, 100);
        const timing = clamp(Math.round(100 - Math.abs(pos - 0.5) * 200), 0, 100);
        return { quality: Math.round(ing * 0.5 + timing * 0.5), ing, timing };
    }

    /* ---------------- layout: HUD bar + fill board + overlay modals ---------------- */
    createGameShell(root, {
      prefix: "cs",
      boardClass: "cs-panel",
      category: context.category || META.category,
      hud: { hiddenChips: ["day", "score", "best"], values: { target: "—" } },
      info: [
        { raw: '<span class="gui-chip">LV <b data-hud="level">1/' + MAX_LEVEL + '</b></span>' },
        { raw: '<span class="gui-chip cs-turn" data-hud="turn">—</span>' },
        { raw: '<span class="gui-chip">P1 <b data-hud="p1">0</b></span>' },
        { raw: '<span class="gui-chip">P2 <b data-hud="p2">0</b></span>' },
        { raw: '<span class="gui-chip" data-hud="status">Ready</span>' },
      ],
      board: {
        type: "builder",
        build(board) {
          board.insertAdjacentHTML("beforeend", `
    <div class="cs-score" data-score></div>
    <div class="cs-grid">
      <div class="cs-col">
        <div class="cs-card">
          <div class="cs-label">Customer order <span data-order-for></span></div>
          <div data-order></div>
        </div>
        <div class="cs-card">
          <div class="cs-label">Recipe book</div>
          <div class="cs-recipes" data-recipes></div>
        </div>
      </div>
      <div class="cs-col">
        <div class="cs-card">
          <div class="cs-label">Kitchen</div>
          <div class="cs-tray" data-tray></div>
          <div class="cs-barwrap" data-barwrap hidden>
            <div class="cs-bar" data-bar>
              <div class="cs-zone"></div>
              <div class="cs-marker" data-marker></div>
              <div class="cs-shimmer" data-shimmer hidden></div>
            </div>
          </div>
          <div class="cs-actions">
            <button class="cs-btn" type="button" data-act="undo">Undo <kbd>Bksp</kbd></button>
            <button class="cs-btn cs-primary" type="button" data-act="main"><span data-main-label>Cook</span> <kbd>Space</kbd></button>
            <button class="cs-btn" type="button" data-act="clear">Clear <kbd>X</kbd></button>
          </div>
          <div class="cs-note" data-note></div>
        </div>
        <div class="cs-card">
          <div class="cs-label">Pantry</div>
          <div class="cs-pantry" data-pantry></div>
        </div>
      </div>
    </div>`);
          return {};
        },
      },
      overlays: {
        result: {
          title: '<span data-ov-title></span>',
          body: '<p data-ov-sub></p>',
          note: "Press R to play again",
          primary: "Play again", primaryAction: "restart",
        },
        pause: { title: "Paused", primary: "Resume", primaryAction: "resume" },
        cheat: {
          title: "Cheats", closeLabel: "Close", closeAction: "closeCheats",
          toggles: [
            { key: "cheat", value: "perfect", label: "Perfect timing (always 100)" },
            { key: "cheat", value: "slowBot", label: "Slow & sloppy bot", attrs: ' data-slowbot-row' },
          ],
          cardActions: [
            { key: "act", value: "fill", label: "Auto-fill tray" },
            { key: "act", value: "points", label: "+100 points" },
          ],
          note: "Local cheats only",
        },
        help: {
          title: "How to play", closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Desktop", items: [
              '<span class="gui-kbd">1</span>–<span class="gui-kbd">8</span> — add an ingredient to the tray',
              '<span class="gui-kbd">Backspace</span> — undo · <span class="gui-kbd">X</span> — clear tray',
              '<span class="gui-kbd">Space</span> / click the bar — cook, then stop the marker',
              '<span class="gui-kbd">H</span> help · <span class="gui-kbd">C</span> cheats · <span class="gui-kbd">P</span> pause · <span class="gui-kbd">R</span> restart',
            ] },
            { title: "Mobile", items: [
              "Tap pantry tiles to fill the tray, then tap Cook.",
              "Tap the timing bar (or Stop) when the marker crosses the green zone.",
            ] },
            { title: "Rules", items: [
              "Fill the customer order in any order; matching ingredients + timing decide quality.",
              "First to the level target wins the level. Five random levels.",
              "Solo: race the bot. Room: a coin toss decides who cooks first.",
              "Best level reached is saved on the game-over screen.",
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
      },
    });

    root.querySelectorAll("[data-ui-action]").forEach((b) => { b.dataset.act = b.dataset.uiAction; });

    /* ---------------- refs ---------------- */
    const q = (s) => root.querySelector(s);
    const hudLevel = q('[data-hud="level"]');
    const hudTarget = q('[data-hud="target"]');
    const hudTurn = q('[data-hud="turn"]');
    const hudP1 = q('[data-hud="p1"]');
    const hudP2 = q('[data-hud="p2"]');
    const hudStatus = q('[data-hud="status"]');
    const pauseBtn = q("[data-pause]");
    const cheatsBtn = q("[data-cheats]");
    const scoreEl = q("[data-score]");
    const orderForEl = q("[data-order-for]");
    const orderEl = q("[data-order]");
    const recipesEl = q("[data-recipes]");
    const trayEl = q("[data-tray]");
    const barWrap = q("[data-barwrap]");
    const markerEl = q("[data-marker]");
    const shimmerEl = q("[data-shimmer]");
    const mainBtn = q('[data-act="main"]');
    const mainLabel = q("[data-main-label]");
    const undoBtn = q('[data-act="undo"]');
    const clearBtn = q('[data-act="clear"]');
    const noteEl = q("[data-note]");
    const pantryEl = q("[data-pantry]");
    const ovResult = q('[data-ov="result"]');
    const ovPause = q('[data-ov="pause"]');
    const ovCheat = q('[data-ov="cheat"]');
    const ovHelp = q('[data-ov="help"]');
    const ovTitle = q("[data-ov-title]");
    const ovSub = q("[data-ov-sub]");
    const fillBtn = q('[data-act="fill"]');
    /* The kit renders cheats as toggle cards; keep a small alias so the
       original cheat-state code keeps working with buttons instead of boxes. */
    const setCheat = (key, value) => {
        if (!(key in cheat)) return;
        cheat[key] = Boolean(value);
        if (key === "slowBot" && !online && state && !state.over && state.turn === 1 && state.phase === "prep") {
            clearBotTimers();
            maybeBot();
        }
        render();
    };
    const syncCheatToggles = () => {
        for (const node of [perfectBox, slowBox]) {
            if (!node) continue;
            const on = !!cheat[node.dataset.cheat];
            node.classList.toggle("on", on);
            const em = node.querySelector("em");
            if (em) em.textContent = on ? "ON" : "OFF";
        }
    };
    const pointsBtn = q('[data-act="points"]');
    const slowRow = q("[data-slowbot-row]");
    const perfectBox = q('[data-cheat="perfect"]');
    const slowBox = q('[data-cheat="slowBot"]');

    pantryEl.innerHTML = ING_IDS.map(
        (id, i) =>
            '<button class="cs-ing" type="button" data-ing="' + id + '"><kbd>' + (i + 1) + "</kbd>" + ICONS[id] + "<span>" + INGREDIENTS[id] + "</span></button>"
    ).join("");
    const pantryBtns = Array.from(pantryEl.querySelectorAll("[data-ing]"));
    if (slowRow && online) slowRow.hidden = true;

    /* ---------------- timers (pause-aware) ---------------- */
    const clock = () => (typeof performance !== "undefined" && performance.now ? performance.now() : Date.now());
    let pendId = 0;
    let pendSpec = null; /* { fn, remaining, started } */
    let botTimers = [];
    let botSpecs = [];
    let rafId = 0;
    let markerT = 0;
    let markerDir = 1;
    let lastTs = 0;
    let cookKey = "";

    function later(fn, ms) {
        clearPending();
        const spec = { fn, remaining: ms, started: clock() };
        pendSpec = spec;
        pendId = setTimeout(() => {
            pendId = 0;
            if (pendSpec === spec) pendSpec = null;
            fn();
        }, ms);
    }
    function clearPending() {
        if (pendId) clearTimeout(pendId);
        pendId = 0;
        pendSpec = null;
    }
    function botLater(fn, ms) {
        const spec = { fn, remaining: ms, started: clock() };
        botSpecs.push(spec);
        const id = setTimeout(() => {
            const si = botSpecs.indexOf(spec);
            if (si >= 0) botSpecs.splice(si, 1);
            const ti = botTimers.indexOf(id);
            if (ti >= 0) botTimers.splice(ti, 1);
            fn();
        }, ms);
        botTimers.push(id);
    }
    function clearBotTimers() {
        botTimers.forEach((t) => clearTimeout(t));
        botTimers = [];
        botSpecs = [];
    }
    function pauseTimers() {
        if (pendSpec && pendId) {
            pendSpec.remaining = Math.max(0, pendSpec.remaining - (clock() - pendSpec.started));
            clearTimeout(pendId);
            pendId = 0;
        }
        botTimers.forEach((t) => clearTimeout(t));
        botTimers = [];
        botSpecs.forEach((spec) => {
            spec.remaining = Math.max(0, spec.remaining - (clock() - spec.started));
            spec.started = 0;
        });
    }
    function resumeTimers() {
        if (pendSpec && !pendId) {
            pendSpec.started = clock();
            const spec = pendSpec;
            pendId = setTimeout(() => {
                pendId = 0;
                if (pendSpec === spec) pendSpec = null;
                spec.fn();
            }, spec.remaining);
        }
        botSpecs.forEach((spec) => {
            spec.started = clock();
            const id = setTimeout(() => {
                const si = botSpecs.indexOf(spec);
                if (si >= 0) botSpecs.splice(si, 1);
                const ti = botTimers.indexOf(id);
                if (ti >= 0) botTimers.splice(ti, 1);
                spec.fn();
            }, spec.remaining);
            botTimers.push(id);
        });
    }
    function syncPause() {
        const want = Boolean(userPaused || cheatOpen || helpOpen);
        if (want === paused) return;
        if (want) {
            pauseWallAt = Date.now();
            pauseTimers();
            if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
        } else {
            /* shift wall-clock anchors so timers never jump after a pause */
            const held = Date.now() - pauseWallAt;
            if (state && state.cookAt) {
                const oldKey = String(state.cookAt);
                state.cookAt += held;
                if (cookKey === oldKey) cookKey = String(state.cookAt);
            }
            lastTs = 0;
            resumeTimers();
        }
        paused = want;
        if (!want && !botTimers.length && !botSpecs.length) maybeBot();
    }

    /* ---------------- identity (random seats in multiplayer) ---------------- */
    function myIndex() {
        if (!online) return 0;
        if (state && Array.isArray(state.seats)) {
            const i = state.seats.indexOf(room.isHost ? "host" : "guest");
            if (i >= 0) return i;
        }
        return room.isHost ? 0 : 1;
    }
    function labelFor(i) {
        if (!online) return i === 0 ? playerName || "You" : "Bot";
        return i === myIndex() ? playerName || "You" : "Opponent";
    }

    /* ---------------- game setup ---------------- */
    function newGame() {
        clearBotTimers();
        clearPending();
        /* random seat assignment: either player can be P1 or P2 */
        const seats = online
            ? (Math.random() < 0.5 ? ["host", "guest"] : ["guest", "host"])
            : ["you", "bot"];
        /* random coin toss: either side can cook first */
        const first = Math.random() < 0.5 ? 0 : 1;
        const lv = genLevel(1);
        state = {
            seats,
            level: lv.level,
            target: lv.target,
            speed: lv.speed,
            turn: first,
            phase: "prep", /* prep | cook | between | levelup | over */
            over: false,
            winner: null,
            cookAt: 0,
            players: [
                { points: 0, tray: [], order: makeOrder(1) },
                { points: 0, tray: [], order: makeOrder(1) },
            ],
            last: { kind: "toss", player: first },
        };
        publish();
        maybeBot();
    }

    function nextLevel() {
        if (!state || state.over) return;
        const lv = genLevel(state.level + 1);
        state.level = lv.level;
        state.target = lv.target;
        state.speed = lv.speed;
        state.turn = Math.random() < 0.5 ? 0 : 1; /* fresh coin toss each level */
        state.players.forEach((p) => {
            p.points = 0;
            p.tray = [];
            p.order = makeOrder(state.level);
        });
        state.phase = "prep";
        state.last = { kind: "toss", player: state.turn };
        publish();
        maybeBot();
    }

    function advance() {
        if (!state || state.over) return;
        clearBotTimers();
        const t = state.turn;
        if (state.players[t].points >= state.target) {
            if (state.level >= MAX_LEVEL) {
                state.over = true;
                state.winner = t;
                state.phase = "over";
                state.last = { kind: "win", player: t };
                publish();
                return;
            }
            state.phase = "levelup";
            state.last = { kind: "level", player: t };
            publish();
            later(nextLevel, 1400);
            return;
        }
        state.turn = 1 - t;
        const np = state.players[state.turn];
        np.tray = [];
        np.order = makeOrder(state.level);
        state.phase = "prep";
        publish();
        maybeBot();
    }

    /* ---------------- bot (AI mode, host-side only) ---------------- */
    function maybeBot() {
        if (online || !state || state.over || paused || helpOpen || cheatOpen) return;
        if (state.turn !== 1 || state.phase !== "prep") return;
        clearBotTimers();
        const slow = cheat.slowBot ? 2.3 : 1;
        const order = state.players[1].order;
        const errP = Math.max(0.04, 0.14 - state.level * 0.015) * (cheat.slowBot ? 2 : 1);
        let delay = randInt(600, 1000) * slow;
        order.ingredients.forEach((id) => {
            botLater(() => {
                const pick = Math.random() < errP ? ING_IDS[randInt(0, ING_IDS.length - 1)] : id;
                applyAction({ type: "pick", id: pick }, 1);
            }, delay);
            delay += randInt(320, 620) * slow;
        });
        botLater(() => applyAction({ type: "cook" }, 1), delay + 300 * slow);
        const skill = (cheat.slowBot ? 42 : 66) + state.level * 4;
        const timing = clamp(Math.round(skill + (Math.random() * 2 - 1) * 26), 15, 100);
        const pos = 0.5 + (Math.random() < 0.5 ? -1 : 1) * (100 - timing) / 200;
        botLater(() => applyAction({ type: "stop", pos }, 1), delay + 300 * slow + randInt(650, 1400) * slow);
    }

    /* ---------------- canonical state (host / local only) ---------------- */
    function applyAction(a, actor) {
        if (!state || !a || typeof a !== "object") return;
        if (actor !== 0 && actor !== 1) return;
        if (a.type === "restart") {
            if (state.over) newGame();
            return;
        }
        if (state.over) return;
        if (paused) return; /* help / cheats / pause freeze all gameplay */
        const p = state.players[actor];
        const mine = actor === state.turn;

        if (a.type === "cheatPoints") {
            if (!mine || (state.phase !== "prep" && state.phase !== "cook")) return;
            p.points += 100;
            state.last = { kind: "cheat", player: actor };
            if (p.points >= state.target) {
                state.phase = "between";
                publish();
                later(advance, 600);
            } else {
                publish();
            }
            return;
        }
        if (a.type === "fill") {
            if (state.phase === "prep" && mine) {
                p.tray = p.order.ingredients.slice();
                publish();
            }
            return;
        }
        if (a.type === "pick") {
            if (state.phase === "prep" && mine && INGREDIENTS[a.id] && p.tray.length < TRAY_MAX) {
                p.tray.push(a.id);
                publish();
            }
            return;
        }
        if (a.type === "undo") {
            if (state.phase === "prep" && mine && p.tray.length) {
                p.tray.pop();
                publish();
            }
            return;
        }
        if (a.type === "clear") {
            if (state.phase === "prep" && mine && p.tray.length) {
                p.tray = [];
                publish();
            }
            return;
        }
        if (a.type === "cook") {
            if (state.phase === "prep" && mine && p.tray.length) {
                state.phase = "cook";
                state.cookAt = Date.now();
                publish();
            }
            return;
        }
        if (a.type === "stop") {
            if (state.phase !== "cook" || !mine) return;
            const pos = clamp(Number(a.pos) || 0, 0, 1);
            const res = dishQuality(p.order, p.tray, pos);
            p.points += res.quality;
            p.tray = [];
            state.last = { kind: "result", player: actor, quality: res.quality, ing: res.ing, timing: res.timing };
            state.phase = "between";
            publish();
            later(advance, 950);
        }
    }

    function publish() {
        render();
        if (online && room.isHost) room.publishState(state).catch(console.warn);
    }

    function submitAction(action) {
        if (online && !room.isHost) {
            room.sendAction(action).catch(console.warn);
            return;
        }
        applyAction(action, myIndex());
    }

    /* ---------------- timing marker (only your own cook animates) ---------------- */
    function syncMarker() {
        const want = Boolean(state && !state.over && state.phase === "cook" && state.turn === myIndex());
        const key = want ? String(state.cookAt) : "";
        if (want && key !== cookKey) {
            cookKey = key;
            markerT = 0;
            markerDir = 1;
            lastTs = 0;
            if (markerEl) markerEl.style.left = "0%";
        }
        if (want && !paused && !rafId) rafId = requestAnimationFrame(markerLoop);
        if ((!want || paused) && rafId) {
            cancelAnimationFrame(rafId);
            rafId = 0;
            if (!want) cookKey = "";
        }
    }
    function markerLoop(ts) {
        rafId = 0;
        if (!(state && !state.over && state.phase === "cook" && state.turn === myIndex())) return;
        if (paused) return;
        if (!lastTs) lastTs = ts;
        const dt = Math.min(0.05, (ts - lastTs) / 1000);
        lastTs = ts;
        markerT += markerDir * state.speed * dt;
        if (markerT >= 1) { markerT = 1; markerDir = -1; }
        else if (markerT <= 0) { markerT = 0; markerDir = 1; }
        if (markerEl) markerEl.style.left = (markerT * 100).toFixed(2) + "%";
        rafId = requestAnimationFrame(markerLoop);
    }

    /* ---------------- render ---------------- */
    function statusText() {
        if (!state) return online ? "Waiting for host..." : "Ready";
        if (state.over) return state.winner === myIndex() ? "You win!" : "Game over";
        if (state.phase === "levelup") return "Level up";
        if (state.phase === "between") return "Serving...";
        if (state.turn === myIndex()) return state.phase === "cook" ? "Stop the marker!" : "Your turn";
        return labelFor(state.turn) + (state.phase === "cook" ? " is cooking..." : " is prepping...");
    }
    function noteText() {
        if (!state) return "";
        const L = state.last || {};
        const name = (i) => (i === myIndex() ? "You" : labelFor(i));
        if (state.over) return "";
        if (state.phase === "levelup") return name(L.player) + " won level " + state.level + ". Next level incoming...";
        if (L.kind === "result") return name(L.player) + ": +" + L.quality + " pts (ingredients " + L.ing + " / timing " + L.timing + ").";
        if (L.kind === "cheat") return name(L.player) + " added +100 (cheat).";
        if (L.kind === "toss") {
            const verb = L.player === myIndex() ? "cook" : "cooks";
            return "You are P" + (myIndex() + 1) + ". " + name(L.player) + " " + verb + " first.";
        }
        return "";
    }
    function saveBest() {
        try {
            const prev = Number(localStorage.getItem(META.bestKey)) || 0;
            if (state.level > prev) localStorage.setItem(META.bestKey, String(state.level));
        } catch (_) { /* storage unavailable */ }
    }

    function syncHudButtons() {
        const active = Object.keys(cheat).filter((k) => cheat[k]).length;
        if (cheatsBtn) {
            const label = cheatsBtn.querySelector(".gui-btn-label");
            if (label) label.textContent = cheatOpen ? "Close" : (active ? "Cheats " + active : "Cheats");
            cheatsBtn.setAttribute("aria-label", cheatOpen ? "Close cheats" : "Cheats");
            cheatsBtn.classList.toggle("on", cheatOpen || active > 0);
        }
        if (pauseBtn) {
            const label = pauseBtn.querySelector(".gui-btn-label");
            if (label) label.textContent = userPaused ? "Resume" : "Pause";
            pauseBtn.setAttribute("aria-label", userPaused ? "Resume" : "Pause");
            pauseBtn.setAttribute("title", userPaused ? "Resume (P)" : "Pause (P)");
        }
    }

    function render() {
        syncPause();
        hudStatus.textContent = statusText();
        if (!state) {
            hudLevel.textContent = "1/" + MAX_LEVEL;
            hudTarget.textContent = "—";
            hudTurn.textContent = "—";
            hudP1.textContent = "0";
            hudP2.textContent = "0";
            mainBtn.disabled = true;
            undoBtn.disabled = true;
            clearBtn.disabled = true;
            pantryBtns.forEach((b) => { b.disabled = true; });
            ovResult.hidden = true;
            ovPause.hidden = !userPaused || cheatOpen || helpOpen;
            ovCheat.hidden = !cheatOpen || helpOpen;
            ovHelp.hidden = !helpOpen;
            syncHudButtons();
            syncCheatToggles();
            return;
        }
        const me = myIndex();
        const t = state.turn;
        const mine = t === me && !state.over;
        const active = state.players[t];
        const prepMine = mine && state.phase === "prep";
        const cookMine = mine && state.phase === "cook";
        const canPlay = !paused;

        hudLevel.textContent = state.level + "/" + MAX_LEVEL;
        hudTarget.textContent = String(state.target);
        hudTurn.textContent = state.over ? "Finished" : mine ? "Your turn" : "P" + (t + 1);
        hudP1.textContent = String(state.players[0].points);
        hudP2.textContent = String(state.players[1].points);

        scoreEl.innerHTML = state.players.map((p, i) => {
            const pct = clamp(Math.round((p.points / state.target) * 100), 0, 100);
            return (
                '<div class="cs-player' + (i === t && !state.over ? " on" : "") + '">' +
                '<div class="cs-player-top"><span class="cs-pname">P' + (i + 1) + " " + esc(labelFor(i)) +
                (i === me ? ' <em class="cs-you">YOU</em>' : "") + "</span><b>" + p.points + "</b></div>" +
                '<div class="cs-prog"><i style="width:' + pct + '%"></i></div></div>'
            );
        }).join("");

        orderForEl.textContent = "- P" + (t + 1);
        orderEl.innerHTML =
            '<div class="cs-order-name">' + esc(active.order.name) + '</div><div class="cs-order-ings">' +
            active.order.ingredients.map((id) => '<span class="cs-ing-chip">' + ICONS[id] + INGREDIENTS[id] + "</span>").join("") +
            "</div>";

        recipesEl.innerHTML = poolFor(state.level).map((r) =>
            '<div class="cs-recipe' + (r.id === active.order.id ? " now" : "") + '"><span>' + esc(r.name) +
            '</span><span class="cs-recipe-ings">' + r.ingredients.map((id) => ICONS[id]).join("") + "</span></div>"
        ).join("");

        let trayHtml = "";
        for (let k = 0; k < TRAY_MAX; k++) {
            const id = active.tray[k];
            trayHtml += '<div class="cs-slot' + (id ? " filled" : "") + '">' + (id ? ICONS[id] : "") + "</div>";
        }
        trayEl.innerHTML = trayHtml;

        barWrap.hidden = state.phase !== "cook";
        markerEl.hidden = !cookMine;
        shimmerEl.hidden = cookMine;

        mainLabel.textContent = state.phase === "cook" ? "Stop!" : "Cook";
        mainBtn.disabled = !canPlay || !(prepMine ? active.tray.length > 0 : cookMine);
        mainBtn.classList.toggle("cs-pulse", cookMine && canPlay);
        undoBtn.disabled = !canPlay || !(prepMine && active.tray.length > 0);
        clearBtn.disabled = !canPlay || !(prepMine && active.tray.length > 0);
        pantryBtns.forEach((b) => { b.disabled = !canPlay || !prepMine || active.tray.length >= TRAY_MAX; });

        fillBtn.disabled = !canPlay || !prepMine;
        pointsBtn.disabled = !canPlay || !(mine && (state.phase === "prep" || state.phase === "cook"));

        noteEl.textContent = noteText();

        const resultVisible = state.over || state.phase === "levelup";
        if (state.over) {
            saveBest();
            ovTitle.textContent = state.winner === me ? "You win!" : labelFor(state.winner) + " wins";
            ovSub.textContent = "Level " + state.level + " - " + state.players[0].points + " : " + state.players[1].points;
        } else if (state.phase === "levelup") {
            ovTitle.textContent = "Level " + state.level + " complete";
            ovSub.textContent = "New random level incoming...";
        }
        ovResult.hidden = !resultVisible || helpOpen || cheatOpen || userPaused;
        ovPause.hidden = !userPaused || helpOpen || cheatOpen;
        ovCheat.hidden = !cheatOpen || helpOpen;
        ovHelp.hidden = !helpOpen;
        syncHudButtons();
        syncCheatToggles();

        syncMarker();
    }

    /* ---------------- input ---------------- */
    function tryMain() {
        if (!state || state.over || state.turn !== myIndex()) return;
        if (state.phase === "prep" && state.players[state.turn].tray.length) {
            submitAction({ type: "cook" });
        } else if (state.phase === "cook") {
            submitAction({ type: "stop", pos: cheat.perfect ? 0.5 : markerT });
        }
    }
    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatOpen = false;
        render();
    }
    function toggleCheats(on) {
        cheatOpen = typeof on === "boolean" ? on : !cheatOpen;
        if (cheatOpen) helpOpen = false;
        render();
        if (cheatOpen) syncCheatToggles();
    }
    function togglePause(on) {
        userPaused = typeof on === "boolean" ? on : !userPaused;
        if (userPaused) { helpOpen = false; cheatOpen = false; }
        render();
    }
    function restartGame() {
        if (online && !room.isHost) return; /* guests follow host state */
        helpOpen = false;
        cheatOpen = false;
        userPaused = false;
        newGame();
        render();
    }

    function handleClick(event) {
        const el = event.target;
        if (!el || !el.closest) return;
        if (el.closest("[data-help]")) { toggleHelp(); return; }
        if (el.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (el.closest("[data-exit]")) { onExit(); return; }
        if (el.closest("[data-cheats]")) { toggleCheats(); return; }
        if (el.closest('[data-act="closeCheats"]')) { toggleCheats(false); return; }
        if (el.closest("[data-pause]")) { togglePause(); return; }
        if (el.closest("[data-resume]")) { togglePause(false); return; }
        if (el.closest("[data-restart]")) { restartGame(); return; }
        const ing = el.closest("[data-ing]");
        if (ing) { submitAction({ type: "pick", id: ing.dataset.ing }); return; }
        if (el.closest("[data-bar]")) { tryMain(); return; }
        const cheatToggle = el.closest("[data-cheat]");
        if (cheatToggle) { setCheat(cheatToggle.dataset.cheat, !cheat[cheatToggle.dataset.cheat]); return; }
        const btn = el.closest("[data-act]");
        if (!btn || btn.disabled) return;
        const act = btn.dataset.act;
        if (act === "main") tryMain();
        else if (act === "undo") submitAction({ type: "undo" });
        else if (act === "clear") submitAction({ type: "clear" });
        else if (act === "restart") restartGame();
        else if (act === "fill") submitAction({ type: "fill" });
        else if (act === "points") submitAction({ type: "cheatPoints" });
    }

    function handleChange(event) {
        const box = event.target;
        if (!box || !box.dataset || !box.dataset.cheat) return;
        const key = box.dataset.cheat;
        if (key === "perfect") cheat.perfect = Boolean(box.checked);
        if (key === "slowBot") {
            cheat.slowBot = Boolean(box.checked);
            if (!online && state && !state.over && state.turn === 1 && state.phase === "prep") {
                clearBotTimers();
                maybeBot();
            }
        }
    }

    function handleKey(event) {
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        const tag = event.target && event.target.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
        const code = event.code;
        /* priority: help -> cheats -> pause/escape -> game actions */
        if (code === "KeyH") { toggleHelp(); event.preventDefault(); return; }
        if (code === "KeyC") {
            if (helpOpen) toggleHelp(false);
            else toggleCheats();
            event.preventDefault(); return;
        }
        if (code === "KeyP" || code === "Escape") {
            if (helpOpen) toggleHelp(false);
            else if (cheatOpen) toggleCheats(false);
            else togglePause();
            event.preventDefault(); return;
        }
        if (code === "KeyR") {
            if (!helpOpen && !cheatOpen) restartGame();
            event.preventDefault(); return;
        }
        if (paused) return;
        if (code === "Space" || code === "Enter") {
            event.preventDefault();
            if (event.repeat) return;
            if (state && state.over) { restartGame(); return; }
            tryMain();
            return;
        }
        if (code === "Backspace") { event.preventDefault(); submitAction({ type: "undo" }); return; }
        if (code === "KeyX") { submitAction({ type: "clear" }); return; }
        const n = Number(event.key);
        if (n >= 1 && n <= ING_IDS.length) submitAction({ type: "pick", id: ING_IDS[n - 1] });
    }

    root.addEventListener("click", handleClick);
    root.addEventListener("change", handleChange);
    document.addEventListener("keydown", handleKey);

    /* ---------------- wiring: room mode vs AI mode ---------------- */
    const unsubs = [];
    if (online) {
        unsubs.push(room.onRoom((nextRoom) => { roomData = nextRoom; render(); }));
        if (room.isHost) {
            newGame();
            unsubs.push(room.onAction((action) => {
                const guestIdx = state && Array.isArray(state.seats) ? Math.max(0, state.seats.indexOf("guest")) : 1;
                applyAction(action, guestIdx);
            }));
        } else {
            unsubs.push(room.onState((nextState) => { state = nextState; render(); }));
        }
    } else {
        newGame();
    }
    render();

    return {
        destroy() {
            root.removeEventListener("click", handleClick);
            root.removeEventListener("change", handleChange);
            document.removeEventListener("keydown", handleKey);
            clearBotTimers();
            clearPending();
            if (rafId) cancelAnimationFrame(rafId);
            rafId = 0;
            unsubs.forEach((u) => { if (typeof u === "function") u(); });
            root.replaceChildren();
        },
    };
}
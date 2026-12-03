/* ==== GAME: geography-quiz.js ==== */

/* =============================================================== */
/* Geography Quiz - educational game (MGP module)                   */
/* Ten questions about countries: capitals, continents and flags    */
/* (simple SVG flags). Score 8 or more of 10 to pass the quiz.      */
/* Layout: single HUD bar + fill-height board + internal help.      */
/* =============================================================== */
import { iconSVG } from "../JS/icons.js";
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

/* ---------- fact bank (well-known facts) ---------- */
/* [country, capital, continent] */
const COUNTRIES = [
    ["Japan", "Tokyo", "Asia"],
    ["Egypt", "Cairo", "Africa"],
    ["Brazil", "Brasilia", "South America"],
    ["Canada", "Ottawa", "North America"],
    ["Australia", "Canberra", "Oceania"],
    ["France", "Paris", "Europe"],
    ["Kenya", "Nairobi", "Africa"],
    ["India", "New Delhi", "Asia"],
    ["Italy", "Rome", "Europe"],
    ["Mexico", "Mexico City", "North America"],
    ["Peru", "Lima", "South America"],
    ["Norway", "Oslo", "Europe"],
    ["China", "Beijing", "Asia"],
    ["Morocco", "Rabat", "Africa"],
];
/* simple SVG flags: [country, draw fn] - stripes/crosses/circle only */
function flagSVG(kind) {
    const W = 'width="150" height="100" viewBox="0 0 60 40" focusable="false"';
    switch (kind) {
        case "Japan":
            return (
                "<svg " +
                W +
                ' aria-hidden="true"><rect width="60" height="40" fill="#fff" stroke="#00000022"/><circle cx="30" cy="20" r="9" fill="#bc002d"/></svg>'
            );
        case "France":
            return (
                "<svg " +
                W +
                ' aria-hidden="true"><rect width="20" height="40" fill="#0055a4"/><rect x="20" width="20" height="40" fill="#fff"/><rect x="40" width="20" height="40" fill="#ef4135"/></svg>'
            );
        case "Italy":
            return (
                "<svg " +
                W +
                ' aria-hidden="true"><rect width="20" height="40" fill="#008c45"/><rect x="20" width="20" height="40" fill="#fff"/><rect x="40" width="20" height="40" fill="#cd212a"/></svg>'
            );
        case "Germany":
            return (
                "<svg " +
                W +
                ' aria-hidden="true"><rect width="60" height="13.3" fill="#000"/><rect y="13.3" width="60" height="13.3" fill="#dd0000"/><rect y="26.6" width="60" height="13.4" fill="#ffce00"/></svg>'
            );
        case "Indonesia":
            return (
                "<svg " +
                W +
                ' aria-hidden="true"><rect width="60" height="20" fill="#ce1126"/><rect y="20" width="60" height="20" fill="#fff"/></svg>'
            );
        case "Nigeria":
            return (
                "<svg " +
                W +
                ' aria-hidden="true"><rect width="20" height="40" fill="#008751"/><rect x="20" width="20" height="40" fill="#fff"/><rect x="40" width="20" height="40" fill="#008751"/></svg>'
            );
        case "Sweden":
            return (
                "<svg " +
                W +
                ' aria-hidden="true"><rect width="60" height="40" fill="#006aa7"/><rect x="16" width="8" height="40" fill="#fecc00"/><rect y="16" width="60" height="8" fill="#fecc00"/></svg>'
            );
        case "Poland":
            return (
                "<svg " +
                W +
                ' aria-hidden="true"><rect width="60" height="20" fill="#fff"/><rect y="20" width="60" height="20" fill="#dc143c"/><rect width="60" height="40" fill="none" stroke="#00000022"/></svg>'
            );
        default:
            return "";
    }
}

const TOTAL = 10,
    PASS = 8,
    TIME_LIMIT = 15;

function shuffleFn(a) {
    const arr = a.slice();
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
}
function pickDistractors(pool, correct) {
    return shuffleFn(pool.filter((x) => x !== correct)).slice(0, 3);
}
/* build a mixed quiz of capital / continent / flag questions */
function makeQuiz() {
    const qs = [];
    const pool = shuffleFn(COUNTRIES);
    const kinds = ["capital", "continent", "flag"];
    for (let i = 0; i < TOTAL; i++) {
        const c = pool[i % pool.length];
        const kind = kinds[i % kinds.length];
        if (kind === "capital") {
            const opts = shuffleFn(
                [c[1]].concat(
                    pickDistractors(
                        COUNTRIES.map((x) => x[1]),
                        c[1],
                    ),
                ),
            );
            qs.push({
                kind: kind,
                prompt: "What is the capital of " + c[0] + "?",
                art: "",
                options: opts,
                answer: c[1],
            });
        } else if (kind === "continent") {
            const conts = [
                "Asia",
                "Africa",
                "Europe",
                "North America",
                "South America",
                "Oceania",
            ];
            const opts = shuffleFn(
                [c[2]].concat(pickDistractors(conts, c[2])),
            );
            qs.push({
                kind: kind,
                prompt: "Which continent is " + c[0] + " in?",
                art: "",
                options: opts,
                answer: c[2],
            });
        } else {
            const flagPool = [
                "Japan",
                "France",
                "Italy",
                "Germany",
                "Indonesia",
                "Nigeria",
                "Sweden",
                "Poland",
            ];
            const fc = shuffleFn(flagPool)[0];
            const opts = shuffleFn(
                [fc].concat(pickDistractors(flagPool, fc)),
            );
            qs.push({
                kind: kind,
                prompt: "Which country does this flag belong to?",
                art: flagSVG(fc),
                options: opts,
                answer: fc,
            });
        }
    }
    return shuffleFn(qs);
}

export const TEST = { TOTAL, PASS, TIME_LIMIT, makeQuiz, flagSVG };

export const META = {
    id: "geography-quiz",
    name: "Geography Quiz",
    category: "educational",
    catLabel: "Educational",
    desc: "Capitals, continents and flags - score 8 of 10 to pass.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="24" cy="24" r="17"/><path d="M10 18h28M10 30h28M24 7c-5 5-5 10-5 17s0 12 5 17c5-5 5-10 5-17s0-12-5-17z"/></svg>',
    bg: ["#bae6fd", "#0ea5e9"],
};

/* Gameplay CSS (board-top overlay z-3, modals z-4). Scoped to .gq and
   uses --gui-* tokens for light/dark consistency. */
const GAME_CSS = `
.gq{min-width:0;color:var(--gui-ink)}
.gq [hidden]{display:none!important}
.gq.game-fill > .gq-board[data-board]{position:relative;display:flex;align-items:center;justify-content:center;flex:1 1 auto;min-width:0;min-height:0;width:100%;padding:calc(48px + clamp(8px,1.5vh,14px)) clamp(10px,2vh,18px) clamp(10px,2vh,18px);border:1px solid var(--gui-line);border-radius:12px;background:var(--gui-surface-soft);overflow:hidden}
.gq.game-fill > .gq-board[data-board]:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px)}
.gq .gui-board-top{z-index:3}
.gq [data-board] > .gui-ov{z-index:4}
.gq .gq-wrap{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:clamp(8px,1.6vh,14px);width:100%;max-width:560px;min-width:0;max-height:100%;overflow:auto;scrollbar-width:none}
.gq .gq-wrap::-webkit-scrollbar{display:none}
.gq .gq-prompt{flex:none;display:flex;align-items:center;justify-content:center;min-height:48px;padding:0 8px;font-size:clamp(16px,2.6vh,21px);font-weight:800;line-height:1.35;color:var(--gui-ink);text-align:center;overflow-wrap:anywhere}
.gq .gq-flag{flex:none;max-width:100%;border:1px solid var(--gui-line);border-radius:10px;overflow:hidden;line-height:0}
.gq .gq-flag svg{display:block;width:100%;height:auto;max-width:180px}
.gq .gq-opts{flex:none;display:grid;grid-template-columns:repeat(2,minmax(0,190px));gap:8px;justify-content:center;width:100%}
.gq .gq-opt{min-width:0;min-height:56px;padding:12px 10px;border:1px solid var(--gui-line);border-radius:10px;background:var(--gui-surface);color:var(--gui-ink);font:700 clamp(14px,2vh,16.5px)/1.3 ui-monospace,SFMono-Regular,Menlo,monospace;cursor:pointer;touch-action:manipulation;overflow-wrap:anywhere;-webkit-tap-highlight-color:transparent;transition:border-color .16s,background .16s,transform .16s}
.gq .gq-opt:not(:disabled):hover{border-color:var(--gui-accent);background:var(--gui-surface-soft);transform:translateY(-1px)}
.gq .gq-opt.good{border-color:var(--gui-green);background:color-mix(in srgb,var(--gui-green) 18%,var(--gui-surface))}
.gq .gq-opt.bad{border-color:var(--gui-red);background:color-mix(in srgb,var(--gui-red) 14%,var(--gui-surface));color:var(--gui-red)}
.gq .gq-opt:disabled{cursor:default;opacity:.9;transform:none}
.gq .gq-feedback{flex:none;min-height:24px;text-align:center;font:800 clamp(12px,1.8vh,14.5px)/1.4 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--gui-muted)}
.gq .gq-feedback.good{color:var(--gui-green)}
.gq .gq-feedback.bad{color:var(--gui-red)}
.gq .gq-timebar{display:inline-block;width:54px;height:4px;border-radius:2px;background:var(--gui-line);overflow:hidden;vertical-align:middle}
.gq .gq-timebar i{display:block;height:100%;width:100%;background:var(--gui-green);transition:width .2s linear,background .2s}
.gq .gq-timebar i.warn{background:var(--gui-amber)}
.gq .gq-timebar i.danger{background:var(--gui-red)}
.gq .gq-status{gap:7px}
.gq .gui-head .gq-win{color:var(--gui-green)}
.gq .gui-head .gq-lose{color:var(--gui-red)}
@media (pointer:coarse){.gq button:not(:disabled){min-height:44px}}
@media (max-width:640px){
  .gq.game-fill > .gq-board[data-board]:not(:has(.gui-ov:not([hidden]))){flex:0 0 auto;min-height:0;aspect-ratio:4/3}
  .gq .gq-wrap{gap:8px}
  .gq .gq-opt{min-height:52px;padding:10px 8px}
}
@media (prefers-reduced-motion:reduce){.gq *{animation:none!important;transition-duration:.01ms!important}}
`;

export function mount(root, context = {}) {
    const { onExit = () => {} } = context;

    /* ---------------- shell (UI kit) ---------------- */
    const ui = createGameShell(root, {
      prefix: "gq",
      category: context.category || META.category,
      hud: { keys: { round: "q" }, values: { q: 1, score: 0 }, hiddenChips: ["lives", "time"] },
      info: [
        { raw: '<span class="gui-chip gq-status"><i class="game-status-dot"></i><span data-hud="status">Ready</span></span>' },
        { raw: '<span class="gui-chip">PASS <b data-hud="pass">' + PASS + '</b></span>' },
        { raw: '<span class="gui-chip">TIME <span class="gq-timebar"><i data-hud="time"></i></span><b data-hud="secs">' + TIME_LIMIT + '</b></span>' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          const wrap = mk("div", { class: "gq-wrap" }, board);
          mk("div", { class: "gq-prompt", "data-el": "prompt", text: "Ready?" }, wrap);
          mk("div", { class: "gq-flag", "data-el": "flag", hidden: "" }, wrap);
          mk("div", { class: "gq-opts", "data-el": "opts" }, wrap);
          mk("div", { class: "gq-feedback", "data-el": "fb" }, wrap);
          return {};
        },
      },
      overlays: {
        ready: {
          title: "Geography Quiz",
          paragraphs: [
            "Ten questions about world geography - capitals, continents and flags. You have " + TIME_LIMIT + " seconds per question and no lives to lose, but you need " + PASS + " correct answers to pass. Skipping counts as wrong!",
          ],
          stats: [
            { label: "Questions", value: TOTAL },
            { label: "Pass mark", value: PASS },
            { label: "Per question", value: TIME_LIMIT + "s" },
          ],
          note: "Enter / Space to start",
          primary: "Start quiz", primaryAction: "launch",
        },
        over: {
          title: '<span data-el="ovTitle">Quiz over</span>',
          body: '<div class="gui-stats"><div class="gui-stat-box"><u>Score</u><b data-out="score">0</b></div>' +
            '<div class="gui-stat-box"><u>Pass mark</u><b>' + PASS + '</b></div>' +
            '<div class="gui-stat-box"><u>Questions</u><b>' + TOTAL + '</b></div></div>' +
            '<p data-el="ovReason"></p>',
          note: "R to restart",
          primary: "Play again", primaryAction: "retry",
        },
        pause: { title: "Paused", primary: "Resume", primaryAction: "resume" },
        cheats: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "cheats-close",
          cardActions: [
            { key: "cheat", value: "reveal", label: "Reveal answer" },
            { key: "cheat", value: "time", label: "Reset timer" },
            { key: "cheat", value: "correct", label: "+1 correct" },
            { key: "cheat", value: "skip", label: "Skip question" },
            { key: "cheat", value: "pass", label: "Instant pass" },
          ],
          note: "Press C to toggle this panel",
        },
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Desktop", items: [
              'Click an answer or press <span class="gui-kbd">1</span>–<span class="gui-kbd">4</span>.',
              '<span class="gui-kbd">Enter</span> / <span class="gui-kbd">Space</span> start or restart.',
              '<span class="gui-kbd">H</span> help · <span class="gui-kbd">C</span> cheats · <span class="gui-kbd">P</span>/<span class="gui-kbd">Esc</span> pause · <span class="gui-kbd">R</span> restart.',
            ] },
            { title: "Mobile", items: [
              "Tap an answer button; flags are simplified outlines.",
              "Use the HUD icons for help, cheats, pause, restart and exit.",
            ] },
            { title: "Rules", items: [
              TOTAL + " mixed questions: capitals, continents and flags.",
              TIME_LIMIT + " seconds per question; running out counts as wrong.",
              "Score " + PASS + " or more out of " + TOTAL + " to pass the quiz.",
              "The correct answer is shown after every response.",
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
      },
    });
    ensureGameStyle(META.id, GAME_CSS);

    /* ---------------- refs ---------------- */
    const $ = (sel) => root.querySelector(sel);
    const app = $("[data-gq]");
    const promptEl = $('[data-el="prompt"]'),
        flagEl = $('[data-el="flag"]'),
        optsEl = $('[data-el="opts"]'),
        fbEl = $('[data-el="fb"]');
    const hud = {
        q: $('[data-hud="q"]'),
        score: $('[data-hud="score"]'),
        pass: $('[data-hud="pass"]'),
        secs: $('[data-hud="secs"]'),
        time: $('[data-hud="time"]'),
        status: $('[data-hud="status"]'),
    };
    const ov = {
        ready: $('[data-ov="ready"]'),
        over: $('[data-ov="over"]'),
        pause: $('[data-ov="pause"]'),
        cheat: $('[data-ov="cheats"]'),
        help: $('[data-ov="help"]'),
    };
    const out = {
        title: $('[data-el="ovTitle"]'),
        reason: $('[data-el="ovReason"]'),
        score: $('[data-out="score"]'),
    };
    const pauseBtn = $("[data-pause]");
    const pauseLabel = pauseBtn.querySelector(".gui-btn-label");
    const cheatsBtn = $("[data-cheats]");

    /* ---------------- state ---------------- */
    let destroyed = false;
    let started = false,
        over = false,
        paused = false;
    let quiz = [],
        idx = 0,
        correct = 0,
        tLeft = TIME_LIMIT,
        lock = false;
    /* "How to play" selalu tampil lebih dulu setiap kali masuk game. */
    let helpOpen = true,
        cheatsOpen = false;

    /* ---------------- pause-aware timers ---------------- */
    /* Wall-clock anchors shift on resume: the countdown and the short
       feedback delay never jump forward after help / cheats / pause. */
    const timers = new Set();
    let freezeAt = 0;
    function schedule(ms, fn) {
        const rec = { fn, due: (freezeAt || Date.now()) + ms, id: 0 };
        rec.arm = () => {
            if (rec.id) clearTimeout(rec.id);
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
    function clearTimers() {
        for (const rec of timers) {
            if (rec.id) clearTimeout(rec.id);
            rec.id = 0;
        }
        timers.clear();
    }
    function setFrozen(on) {
        if (on) {
            if (freezeAt) return;
            freezeAt = Date.now();
            for (const rec of timers) {
                if (rec.id) clearTimeout(rec.id);
                rec.id = 0;
            }
        } else {
            if (!freezeAt) return;
            const delta = Date.now() - freezeAt;
            for (const rec of timers) rec.due += delta;
            freezeAt = 0;
            for (const rec of timers) rec.arm();
        }
    }
    function refreshFreeze() {
        setFrozen(paused || helpOpen || cheatsOpen);
    }

    function setTimer() {
        hud.time.style.width = Math.max(0, (tLeft / TIME_LIMIT) * 100) + "%";
        hud.time.className =
            "gq-timebar-fill" +
            (tLeft <= 3 ? " danger" : tLeft <= 7 ? " warn" : "");
        hud.secs.textContent = String(Math.max(0, tLeft));
    }
    function updateHud() {
        hud.q.textContent = String(Math.min(idx + 1, TOTAL));
        hud.score.textContent = String(correct);
        hud.pass.textContent = String(PASS);
        setTimer();
    }
    function syncUI() {
        hud.status.textContent = over
            ? (correct >= PASS ? "Passed" : "Failed")
            : paused ? "Paused" : !started ? "Ready" : "Playing";
        ov.ready.hidden = started || over || cheatsOpen || helpOpen;
        ov.over.hidden = !over || cheatsOpen || helpOpen;
        ov.pause.hidden = !paused || cheatsOpen || helpOpen;
        ov.cheat.hidden = !cheatsOpen || helpOpen;
        ov.help.hidden = !helpOpen;
        const activeCheats = cheatsOpen ? 1 : 0;
        cheatsBtn.classList.toggle("on", activeCheats > 0);
        if (pauseLabel) pauseLabel.textContent = paused ? "Resume" : "Pause";
        ui.setButton("pause", { label: paused ? "Resume" : "Pause", icon: paused ? "play" : "pause" });
        pauseBtn.setAttribute("aria-label", paused ? "Resume" : "Pause");
    }

    function tick() {
        if (destroyed || !started || over || paused || helpOpen || cheatsOpen) return;
        tLeft--;
        setTimer();
        if (tLeft <= 0) answer(-1);
        else schedule(1000, tick);
    }
    function showQuestion() {
        if (over || destroyed) return;
        lock = false;
        const q = quiz[idx];
        promptEl.textContent = q.prompt;
        if (q.art) {
            flagEl.innerHTML = q.art;
            flagEl.removeAttribute("hidden");
        } else flagEl.setAttribute("hidden", "");
        fbEl.textContent = "";
        fbEl.className = "gq-feedback";
        let html = "";
        q.options.forEach((o, i) => {
            html +=
                '<button class="gq-opt" data-i="' +
                i +
                '">' +
                o +
                "</button>";
        });
        optsEl.innerHTML = html;
        tLeft = TIME_LIMIT;
        updateHud();
        clearTimers();
        if (!freezeAt) schedule(1000, tick);
        syncUI();
    }

    function answer(i) {
        if (lock || over || !started || paused || helpOpen || cheatsOpen || destroyed) return;
        lock = true;
        clearTimers();
        const q = quiz[idx];
        const btns = Array.from(optsEl.children);
        btns.forEach((b) => (b.disabled = true));
        const chosen = i >= 0 ? q.options[i] : null;
        const good = chosen === q.answer;
        if (i >= 0) btns[i].classList.add(good ? "good" : "bad");
        const ci = q.options.indexOf(q.answer);
        if (!good && ci >= 0) btns[ci].classList.add("good");
        if (good) {
            correct++;
            fbEl.textContent = "Correct!";
            fbEl.className = "gq-feedback good";
        } else {
            fbEl.textContent =
                (chosen ? "Wrong - " : "Out of time - ") +
                "answer: " +
                q.answer;
            fbEl.className = "gq-feedback bad";
        }
        updateHud();
        const last = idx >= TOTAL - 1;
        schedule(950, () => {
            if (over || destroyed || !started) return;
            if (last) finish();
            else {
                idx++;
                updateHud();
                showQuestion();
            }
        });
        refreshFreeze();
        syncUI();
    }

    function finish() {
        over = true;
        paused = false;
        clearTimers();
        freezeAt = 0;
        out.score.textContent = String(correct);
        if (correct >= PASS) {
            out.title.textContent = "Geo master!";
            out.title.className = "gq-win";
            out.reason.textContent =
                "You scored " +
                correct +
                " of " +
                TOTAL +
                ". Your atlas is well worn - great job!";
        } else {
            out.title.textContent = "Not passed";
            out.title.className = "gq-lose";
            out.reason.textContent =
                "You scored " +
                correct +
                " of " +
                TOTAL +
                " - the pass mark is " +
                PASS +
                ". A quick look at the map and you will get it.";
        }
        syncUI();
    }

    function startGame() {
        if (destroyed) return;
        helpOpen = false;
        cheatsOpen = false;
        paused = false;
        freezeAt = 0;
        clearTimers();
        quiz = makeQuiz();
        idx = 0;
        correct = 0;
        tLeft = TIME_LIMIT;
        over = false;
        started = true;
        lock = false;
        promptEl.textContent = "Loading question…";
        optsEl.innerHTML = "";
        flagEl.setAttribute("hidden", "");
        fbEl.textContent = "";
        updateHud();
        showQuestion();
    }

    /* ---------------- overlays ---------------- */
    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatsOpen = false;
        refreshFreeze();
        syncUI();
    }
    function toggleCheats(on) {
        cheatsOpen = typeof on === "boolean" ? on : !cheatsOpen;
        if (cheatsOpen) helpOpen = false;
        refreshFreeze();
        syncUI();
    }
    function togglePause(on) {
        if (!started || over) return;
        paused = typeof on === "boolean" ? on : !paused;
        refreshFreeze();
        syncUI();
    }
    function runCheat(key) {
        if (key === "correct") {
            correct = Math.min(TOTAL, correct + 1);
            updateHud();
            syncUI();
            return;
        }
        if (key === "time") {
            tLeft = TIME_LIMIT;
            setTimer();
            syncUI();
            return;
        }
        if (key === "pass") {
            if (!started || over) return;
            correct = Math.max(correct, PASS);
            cheatsOpen = false;
            refreshFreeze();
            finish();
            return;
        }
        if (!started || over) return;
        if (key === "reveal") {
            const q = quiz[idx];
            const ci = q.options.indexOf(q.answer);
            const btns = optsEl.children;
            if (btns[ci]) btns[ci].classList.add("good");
            fbEl.textContent = "Answer: " + q.answer;
            fbEl.className = "gq-feedback good";
            syncUI();
        } else if (key === "skip") {
            answer(-1);
        }
    }

    /* ---------------- events ---------------- */
    app.addEventListener("click", (e) => {
        if (destroyed) return;
        const t = e.target.closest ? e.target : null;
        if (!t) return;
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-cheats]")) { toggleCheats(); return; }
        if (t.closest("[data-cheats-close]")) { toggleCheats(false); return; }
        if (t.closest("[data-pause]")) { togglePause(); return; }
        if (t.closest("[data-resume]")) { togglePause(false); return; }
        if (t.closest("[data-restart]")) { startGame(); return; }
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-launch]") || t.closest("[data-retry]")) { startGame(); return; }
        const cheat = t.closest("[data-cheat]");
        if (cheat) { runCheat(cheat.dataset.cheat); return; }
        const opt = t.closest(".gq-opt");
        if (opt) answer(Number(opt.dataset.i));
    });
    const onKey = (e) => {
        if (destroyed) return;
        const k = e.code || "";
        const key = String(e.key || "").toLowerCase();
        /* priority: help -> cheats -> pause / escape -> game actions */
        if (k === "KeyH" || key === "h") {
            e.preventDefault();
            toggleHelp();
            return;
        }
        if (k === "KeyC" || key === "c") {
            e.preventDefault();
            if (!helpOpen) toggleCheats();
            return;
        }
        if (k === "KeyP" || key === "p") {
            e.preventDefault();
            if (!helpOpen && !cheatsOpen) togglePause();
            return;
        }
        if (e.key === "Escape") {
            e.preventDefault();
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) toggleCheats(false);
            else togglePause();
            return;
        }
        if (k === "KeyR" || key === "r") {
            if (!helpOpen && !cheatsOpen) {
                e.preventDefault();
                startGame();
            }
            return;
        }
        const isButton = e.target && e.target.tagName === "BUTTON";
        if (e.key === "Enter" || e.key === " ") {
            if (isButton) return;
            e.preventDefault();
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) toggleCheats(false);
            else if (paused) togglePause(false);
            else if (!started || over) startGame();
            return;
        }
        if (!helpOpen && !cheatsOpen && !paused && e.key >= "1" && e.key <= "4") {
            e.preventDefault();
            answer(Number(e.key) - 1);
        }
    };
    document.addEventListener("keydown", onKey);

    /* ---------------- initial paint ---------------- */
    updateHud();
    syncUI();

    function destroy() {
        destroyed = true;
        clearTimers();
        freezeAt = 0;
        document.removeEventListener("keydown", onKey);
        removeGameStyle(META.id);
        root.replaceChildren();
    }
    return { destroy };
}

/* ==== GAME: math-challenge.js ==== */

/* =============================================================== */
/* Math Challenge - educational game                                 */
/* Timed arithmetic quiz: questions scale with level, 4 answer       */
/* options, 3 lives. Answer 10 questions correctly to win.           */
/* Layout: HUD bar + fill-height board + internal help/cheat/pause.  */
/* =============================================================== */

import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- math-challenge (.mch-) ---- */
.game-app[data-mch].game-fill > .game-panel.mch-board[data-board]{
  position:relative;display:flex;flex:1 1 auto;min-height:0;width:100%;
  padding:56px clamp(12px,2vw,20px) clamp(12px,2vw,20px);overflow:hidden;
  border:1px solid var(--gui-line);border-radius:12px;background:var(--gui-surface-soft);
}
.game-app[data-mch].game-fill > .game-panel.mch-board[data-board]:has(.gui-ov:not([hidden])){
  flex:0 0 auto;min-height:min(70dvh,620px);
}
.game-app[data-mch] [data-board] .gui-board-top{z-index:3}
.game-app[data-mch] [data-board] .gui-ov{z-index:4}
.game-app[data-mch] .mch-wrap{
  display:flex;flex-direction:column;align-items:center;justify-content:center;
  gap:clamp(12px,2vh,20px);flex:1 1 auto;min-height:0;width:min(100%,720px);margin:0 auto;
}
.game-app[data-mch] .mch-timer{
  flex:none;width:100%;height:10px;border:1px solid var(--gui-line);border-radius:999px;
  background:var(--gui-surface);overflow:hidden;
}
.game-app[data-mch] .mch-timer-fill{
  width:100%;height:100%;border-radius:inherit;background:var(--gui-accent);
  transition:width .15s linear, background-color .2s ease;
}
.game-app[data-mch] .mch-timer-fill.warn{background:var(--gui-amber,#d97706)}
.game-app[data-mch] .mch-timer-fill.danger{background:var(--gui-red,#dc2626)}
.game-app[data-mch] .mch-question{
  flex:none;width:100%;padding:clamp(16px,3vw,28px);text-align:center;
  border:1px solid var(--gui-line);border-radius:14px;background:var(--gui-surface);
  color:var(--gui-ink);font:800 clamp(28px,5vw,48px)/1.2 ui-monospace,SFMono-Regular,Menlo,monospace;
  letter-spacing:.02em;font-variant-numeric:tabular-nums;
}
.game-app[data-mch] .mch-feedback{
  flex:none;min-height:24px;text-align:center;color:var(--gui-muted);
  font:700 14px/1.4 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;
}
.game-app[data-mch] .mch-feedback.good{color:var(--gui-green,#16a34a)}
.game-app[data-mch] .mch-feedback.bad{color:var(--gui-red,#dc2626)}
.game-app[data-mch] .mch-opts{
  display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;width:100%;
}
.game-app[data-mch] .mch-opt{
  min-height:56px;padding:14px 16px;border:1px solid var(--gui-line);border-radius:12px;
  background:var(--gui-surface);color:var(--gui-ink);
  font:700 clamp(18px,3vw,28px)/1.2 ui-monospace,SFMono-Regular,Menlo,monospace;
  font-variant-numeric:tabular-nums;cursor:pointer;touch-action:manipulation;
  transition:border-color .15s,background-color .15s,color .15s,transform .15s;
}
.game-app[data-mch] .mch-opt:hover:not(:disabled){
  border-color:var(--gui-accent);background:var(--gui-accent-soft);color:var(--gui-accent);transform:translateY(-1px);
}
.game-app[data-mch] .mch-opt:focus-visible{outline:2px solid var(--gui-accent);outline-offset:2px}
.game-app[data-mch] .mch-opt:disabled{cursor:default;opacity:.92}
.game-app[data-mch] .mch-opt.good{
  border-color:var(--gui-green,#16a34a);background:color-mix(in srgb,var(--gui-green,#16a34a) 14%,var(--gui-surface));
  color:var(--gui-green,#16a34a);
}
.game-app[data-mch] .mch-opt.bad{
  border-color:var(--gui-red,#dc2626);background:color-mix(in srgb,var(--gui-red,#dc2626) 12%,var(--gui-surface));
  color:var(--gui-red,#dc2626);
}
.game-app[data-mch] .mch-win{color:var(--gui-green,#16a34a)}
.game-app[data-mch] .mch-lose{color:var(--gui-red,#dc2626)}
@media (max-width:640px){
  .game-app[data-mch].game-fill > .game-panel.mch-board[data-board]{padding:52px 10px 10px}
  .game-app[data-mch] .mch-wrap{gap:10px}
  .game-app[data-mch] .mch-question{padding:14px 12px;border-radius:12px}
  .game-app[data-mch] .mch-opts{gap:8px}
  .game-app[data-mch] .mch-opt{min-height:52px;padding:12px 10px;border-radius:10px}
}
@media (prefers-reduced-motion:reduce){
  .game-app[data-mch] .mch-timer-fill,.game-app[data-mch] .mch-opt{transition:none}
}
`;


export const META = {
    id: "math-challenge",
    name: "Math Challenge",
    category: "educational",
    catLabel: "Educational",
    desc: "Beat the clock: solve 10 arithmetic questions with 3 lives.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="8" width="36" height="30" rx="5"/><path d="M8 18h32"/><path d="M17 27h6M17 31h10"/><path d="M31 26v8M27 30h8"/></svg>',
    bg: ["#fde68a", "#f59e0b"],
};

/* ---------- pure rules (exposed via _test) ---------- */
const TARGET = 10,
    LIVES = 3,
    TIME_LIMIT = 10;

function rnd(a, b) {
    return a + Math.floor(Math.random() * (b - a + 1));
}

/* question generator - difficulty grows with index (0-based) */
function makeQuestion(i) {
    const lvl = Math.min(4, Math.floor(i / 3)); /* 0..4 */
    let a, b, op, ans, text;
    if (lvl === 0) {
        op = "+";
        a = rnd(2, 9);
        b = rnd(2, 9);
        ans = a + b;
    } else if (lvl === 1) {
        op = "-";
        a = rnd(6, 15);
        b = rnd(2, 5);
        ans = a - b;
    } else if (lvl === 2) {
        op = "x";
        a = rnd(2, 9);
        b = rnd(2, 6);
        ans = a * b;
    } else if (lvl === 3) {
        op = "+";
        a = rnd(12, 40);
        b = rnd(12, 40);
        ans = a + b;
    } else {
        b = rnd(2, 9);
        ans = rnd(2, 9);
        a = b * ans;
        op = "/";
    }
    text = a + " " + op + " " + b + " = ?";
    /* options: correct + 3 near misses */
    const opts = new Set([ans]);
    while (opts.size < 4) {
        let d;
        const r = Math.random();
        if (r < 0.5)
            d =
                ans +
                (Math.random() < 0.5 ? -1 : 1) *
                rnd(1, Math.max(2, Math.floor(ans * 0.2)));
        else if (r < 0.8) d = Math.max(0, ans + rnd(-3, 3));
        else d = rnd(Math.max(0, ans - 10), ans + 10);
        if (d !== ans && d >= 0) opts.add(d);
    }
    return {
        text: text,
        answer: ans,
        options: Array.from(opts).sort((x, y) => x - y),
    };
}

export const _test = { TARGET, LIVES, TIME_LIMIT, makeQuestion };

export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"math-challenge"), GAME_CSS);
    const { onExit = () => {} } = context;
    const $ = (s) => root.querySelector(s);

    /* "How to play" selalu tampil lebih dulu saat game dibuka. */
    let helpOpen = true;

    /* ---------------- shell (UI kit) ---------------- */
    const ui = createGameShell(root, {
      prefix: "mch",
      category: context.category || META.category,
      hud: { keys: { round: "level" }, values: { level: 1, score: 0, lives: LIVES, time: TIME_LIMIT } },
      info: [
        { raw: '<span class="gui-chip">STATUS <b data-hud="status">Ready</b></span>' },
        { raw: '<span class="gui-chip">SOLVED <b data-hud="solved">0</b>/' + TARGET + '</span>' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          const wrap = mk("div", { class: "mch-wrap" }, board);
          const timer = mk("div", { class: "mch-timer" }, wrap);
          mk("div", { class: "mch-timer-fill", "data-el": "timer" }, timer);
          mk("div", { class: "mch-question", "data-el": "q", text: "Ready?" }, wrap);
          mk("div", { class: "mch-feedback", "data-el": "fb" }, wrap);
          mk("div", { class: "mch-opts", "data-el": "opts" }, wrap);
          return {};
        },
      },
      overlays: {
        start: {
          title: "Math Challenge",
          paragraphs: [
            "Ten arithmetic questions, ten seconds each. Questions get harder as you go. Three wrong answers (or three timeouts) and the challenge is over - solve all " + TARGET + " to win.",
          ],
          primary: "Start game", primaryAction: "start",
        },
        over: {
          title: '<span data-el="ovTitle">Game over</span>',
          body: '<p data-el="ovReason"></p>',
          primary: "Play again", primaryAction: "start",
        },
        pause: { title: "Paused", primary: "Resume", primaryAction: "resume" },
        cheat: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "cheat-close",
          cardActions: [
            { key: "cheatact", value: "reveal", label: "Reveal answer" },
            { key: "cheatact", value: "time", label: "+10 seconds on this question" },
            { key: "cheatact", value: "solve", label: "Auto-answer this question" },
          ],
          note: "Practice helpers. Using them marks the run as assisted.",
        },
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Desktop", items: [
              'Click an answer or press <span class="gui-kbd">1</span>-<span class="gui-kbd">4</span> to answer.',
              '<span class="gui-kbd">H</span> help · <span class="gui-kbd">C</span> cheats · <span class="gui-kbd">P</span> pause · <span class="gui-kbd">R</span> restart.',
              '<span class="gui-kbd">Space</span> / <span class="gui-kbd">Enter</span> starts a new game; <span class="gui-kbd">Esc</span> closes a panel.',
            ] },
            { title: "Mobile", items: [
              "Tap one of the four answer tiles before the timer runs out.",
              "Use the icon buttons in the HUD for help, cheats, pause, restart and exit.",
            ] },
            { title: "Rules", items: [
              "Solve " + TARGET + " questions in a row to win; each question gives you " + TIME_LIMIT + " seconds.",
              "A wrong answer (or timeout) costs one life. You start with " + LIVES + " lives.",
              "Questions get harder every three solved: addition, subtraction, multiplication, bigger sums and division.",
              "Faster correct answers earn a bigger speed bonus.",
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
      },
    });

    /* UI-kit alias: tombol standar & aksi cheat memakai data-act lama. */
    root.querySelectorAll("[data-ui-action]").forEach((b) => { b.dataset.act = b.dataset.uiAction; });
    root.querySelectorAll("[data-cheatact]").forEach((b) => { b.dataset.cheatAct = b.dataset.cheatact; });

    /* ---------------- refs ---------------- */
    const qEl = $('[data-el="q"]'),
        fbEl = $('[data-el="fb"]'),
        optsEl = $('[data-el="opts"]'),
        timerEl = $('[data-el="timer"]');
    const hud = {
        status: $('[data-hud="status"]'),
        level: $('[data-hud="level"]'),
        solved: $('[data-hud="solved"]'),
        score: $('[data-hud="score"]'),
        lives: $('[data-hud="lives"]'),
        time: $('[data-hud="time"]'),
    };
    const ov = {
        start: $('[data-ov="start"]'),
        over: $('[data-ov="over"]'),
        pause: $('[data-ov="pause"]'),
        cheat: $('[data-ov="cheat"]'),
        help: $('[data-ov="help"]'),
    };
    const ovTitle = $('[data-el="ovTitle"]'),
        ovReason = $('[data-el="ovReason"]');
    const pauseBtn = $('[data-pause]');

    /* ---------------- state ---------------- */
    let destroyed = false,
        started = false,
        over = false;
    let idx = 0,
        solved = 0,
        lives = LIVES,
        score = 0;
    let q = null,
        lock = false,
        tLeft = TIME_LIMIT;
    let paused = false,
        cheatsOpen = false;
    let deadline = 0,          /* performance.now() timestamp for the question timer */
        nextAt = 0,            /* performance.now() timestamp for the pending step   */
        pendingAction = null,
        tickId = null;
    let frozen = false,
        frozenAt = 0;

    const blocked = () => paused || helpOpen || cheatsOpen;

    function stopTick() {
        if (tickId) {
            clearInterval(tickId);
            tickId = null;
        }
    }
    function startTick() {
        stopTick();
        if (!destroyed && started && !over && !blocked())
            tickId = setInterval(tick, 100);
    }
    function schedule(fn, ms) {
        pendingAction = fn;
        nextAt = performance.now() + ms;
        startTick();
    }
    function applyFreeze() {
        if (blocked() && !frozen) {
            frozen = true;
            frozenAt = performance.now();
            stopTick();
        } else if (!blocked() && frozen) {
            const shift = performance.now() - frozenAt;
            if (deadline) deadline += shift;
            if (nextAt) nextAt += shift;
            frozen = false;
            startTick();
        }
    }

    function updateHud() {
        hud.solved.textContent = String(solved);
        hud.lives.textContent = String(lives);
        hud.score.textContent = String(score);
        hud.level.textContent = String(Math.min(5, Math.floor(idx / 3) + 1));
    }
    function setTimer() {
        const pct = Math.max(0, (tLeft / TIME_LIMIT) * 100);
        timerEl.style.width = pct + "%";
        timerEl.className =
            "mch-timer-fill" +
            (tLeft <= 3 ? " danger" : tLeft <= 6 ? " warn" : "");
        hud.time.textContent = String(tLeft);
    }
    function syncUI() {
        applyFreeze();
        ov.start.hidden = started || blocked();
        ov.over.hidden = !over || blocked();
        ov.pause.hidden = !paused || helpOpen || cheatsOpen;
        ov.cheat.hidden = !cheatsOpen || helpOpen;
        ov.help.hidden = !helpOpen;
        hud.status.textContent = helpOpen ? "Help"
            : cheatsOpen ? "Cheats"
                : paused ? "Paused"
                    : over ? (solved >= TARGET ? "Won" : "Lost")
                        : started ? "Playing" : "Ready";
        const label = paused ? "Resume" : "Pause";
        ui.setButton("pause", { label, icon: paused ? "play" : "pause" });
        pauseBtn.setAttribute("aria-label", label);
        pauseBtn.setAttribute("title", label + " (P)");
        root.querySelectorAll("[data-cheatact]").forEach((b) => { b.disabled = !started || over; });
    }

    /* ---------------- flow ---------------- */
    function tick() {
        if (destroyed || !started || over || blocked()) return;
        const now = performance.now();
        if (pendingAction) {
            if (now >= nextAt) {
                const fn = pendingAction;
                pendingAction = null;
                fn();
            }
            return;
        }
        if (lock) return;
        tLeft = Math.max(0, Math.ceil((deadline - now) / 1000));
        setTimer();
        if (now >= deadline) answer(-1);
    }

    function nextQuestion() {
        if (over || destroyed) return;
        lock = false;
        pendingAction = null;
        q = makeQuestion(idx);
        qEl.textContent = q.text;
        fbEl.textContent = "";
        fbEl.className = "mch-feedback";
        optsEl.innerHTML = "";
        q.options.forEach((o, i) => {
            const b = document.createElement("button");
            b.type = "button";
            b.className = "mch-opt";
            b.dataset.i = String(i);
            b.dataset.v = String(o);
            b.textContent = String(o);
            optsEl.appendChild(b);
        });
        tLeft = TIME_LIMIT;
        setTimer();
        updateHud();
        deadline = performance.now() + TIME_LIMIT * 1000;
        startTick();
        syncUI();
    }

    function answer(i) {
        if (lock || over || !started || blocked() || destroyed) return;
        lock = true;
        stopTick();
        pendingAction = null;
        const btns = Array.from(optsEl.children);
        const correctIdx = q.options.indexOf(q.answer);
        btns.forEach((b) => (b.disabled = true));
        if (i >= 0)
            btns[i].classList.add(
                q.options[i] === q.answer ? "good" : "bad",
            );
        if (correctIdx >= 0 && q.options[i] !== q.answer)
            btns[correctIdx].classList.add("good");

        if (i >= 0 && q.options[i] === q.answer) {
            solved++;
            score += 10 + Math.max(0, tLeft); /* speed bonus */
            fbEl.textContent = "Correct! +" + (10 + Math.max(0, tLeft));
            fbEl.className = "mch-feedback good";
            updateHud();
            if (solved >= TARGET) {
                win();
                return;
            }
            idx++;
            schedule(() => {
                if (started && !over) nextQuestion();
            }, 700);
        } else {
            lives--;
            updateHud();
            fbEl.textContent =
                (i < 0 ? "Time's up! " : "Wrong! ") + "Answer: " + q.answer;
            fbEl.className = "mch-feedback bad";
            if (lives <= 0) {
                schedule(lose, 900);
                return;
            }
            schedule(() => {
                if (started && !over) nextQuestion();
            }, 1100);
        }
        syncUI();
    }

    function finish(title, reason, winFlag) {
        over = true;
        lock = true;
        stopTick();
        pendingAction = null;
        ovTitle.textContent = title;
        ovTitle.className = winFlag ? "mch-win" : "mch-lose";
        ovReason.textContent = reason;
        syncUI();
    }
    function win() {
        finish(
            "Challenge complete!",
            "You solved all " + TARGET + " questions with " + lives +
            (lives === 1 ? " life" : " lives") + " to spare. Final score: " + score + ".",
            true,
        );
    }
    function lose() {
        finish(
            "Out of lives",
            "You solved " + solved + " of " + TARGET + " questions. Score: " + score +
            ". Sharpen those pencils and try again!",
            false,
        );
    }

    function startGame() {
        if (destroyed) return;
        stopTick();
        pendingAction = null;
        lock = false;
        idx = 0;
        solved = 0;
        lives = LIVES;
        score = 0;
        over = false;
        started = true;
        helpOpen = false;
        cheatsOpen = false;
        paused = false;
        frozen = false;
        deadline = 0;
        nextAt = 0;
        updateHud();
        nextQuestion();
    }

    function toggleHelp(on) {
        if (destroyed) return;
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatsOpen = false;
        syncUI();
    }
    function toggleCheats(on) {
        if (destroyed) return;
        cheatsOpen = typeof on === "boolean" ? on : !cheatsOpen;
        if (cheatsOpen) helpOpen = false;
        syncUI();
    }
    function togglePause(on) {
        if (destroyed) return;
        paused = typeof on === "boolean" ? on : !paused;
        if (paused) cheatsOpen = false;
        syncUI();
    }
    function doCheat(kind) {
        /* panel cheat sengaja terbuka saat tombol ini ditekan */
        if (!started || over || !q || paused || helpOpen || destroyed) return;
        if (kind === "reveal") {
            const i = q.options.indexOf(q.answer);
            const b = optsEl.children[i];
            if (b) b.classList.add("good");
            fbEl.textContent = "Answer: " + q.answer;
            fbEl.className = "mch-feedback good";
        } else if (kind === "time") {
            tLeft = TIME_LIMIT;
            deadline = performance.now() + TIME_LIMIT * 1000;
            setTimer();
        } else if (kind === "solve") {
            cheatsOpen = false;
            syncUI();
            answer(q.options.indexOf(q.answer));
            return;
        }
        cheatsOpen = false;
        syncUI();
    }

    /* ---------------- events ---------------- */
    function handleClick(e) {
        if (destroyed) return;
        const t = e.target;
        if (!t || !t.closest) return;
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-cheat-close]")) { toggleCheats(false); return; }
        if (t.closest("[data-cheats]")) {
            if (paused) togglePause(false);
            toggleCheats();
            return;
        }
        if (t.closest("[data-pause]")) {
            if (helpOpen) toggleHelp(false);
            togglePause();
            return;
        }
        if (t.closest("[data-resume]")) { togglePause(false); return; }
        if (t.closest("[data-restart]")) { startGame(); return; }
        if (t.closest("[data-exit]")) {
            try { onExit(); } catch (_) { /* shell handles cleanup */ }
            return;
        }
        const cheatBtn = t.closest("[data-cheatact]");
        if (cheatBtn) { doCheat(cheatBtn.dataset.cheatact); return; }
        if (t.closest("[data-act='start']")) { startGame(); return; }
        const opt = t.closest(".mch-opt");
        if (opt && !blocked()) answer(Number(opt.dataset.i));
    }

    /* Prioritas keyboard: help -> cheats -> pause/Escape -> aksi game. */
    function handleKey(e) {
        if (destroyed || !root.isConnected) return;
        if (e.metaKey || e.ctrlKey || e.altKey) return;
        const tag = e.target && e.target.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
        const code = e.code, k = e.key;
        if (code === "KeyH") { toggleHelp(); e.preventDefault(); return; }
        if (code === "KeyC") {
            if (!helpOpen) {
                if (paused) togglePause(false);
                toggleCheats();
            }
            e.preventDefault(); return;
        }
        if (code === "KeyP" || code === "Escape" || k === "Escape") {
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) toggleCheats(false);
            else togglePause();
            e.preventDefault(); return;
        }
        if (code === "KeyR") { startGame(); e.preventDefault(); return; }
        if (blocked()) { e.preventDefault(); return; }
        if (k >= "1" && k <= "4") { answer(Number(k) - 1); e.preventDefault(); return; }
        if (k === " " || code === "Space" || k === "Enter") {
            if (!started || over) { startGame(); e.preventDefault(); }
        }
    }

    root.addEventListener("click", handleClick);
    document.addEventListener("keydown", handleKey);

    updateHud();
    setTimer();
    syncUI();

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"math-challenge"));
            destroyed = true;
            stopTick();
            root.removeEventListener("click", handleClick);
            document.removeEventListener("keydown", handleKey);
            root.replaceChildren();
        },
    };
}

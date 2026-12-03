/* ==== GAME: count-the-cube.js ==== */
/* Count the Cube — solo cube counting. Random stack, rotate to inspect it,
   wireframe verification between rounds. */

import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- count-the-cube (.cc-) ---- */
.cc.game-fill>.cc-board{position:relative;flex:1 1 auto;min-height:min(52dvh,420px);aspect-ratio:auto;padding:0;border:0;border-radius:12px;overflow:hidden;background:var(--gui-surface-soft)}
.cc.game-fill>.cc-board:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px)}
.cc [data-board] .gui-board-top{z-index:3}
.cc [data-board] .gui-ov{z-index:4}
.cc-scene{position:absolute;inset:0;display:grid;place-items:center;padding:56px 16px 72px;overflow:hidden;touch-action:none;cursor:grab;user-select:none;-webkit-user-select:none}
.cc-scene:active{cursor:grabbing}
.cc-scene svg{display:block;width:100%;height:100%;max-width:100%;max-height:100%}
.cc .cc-status-chip{display:inline-flex;align-items:center;gap:6px}
.cc-status-dot{width:7px;height:7px;border-radius:50%;background:var(--gui-green);flex:none}
.cc-reveal{position:absolute;top:56px;right:14px;z-index:2;padding:5px 9px;border:1px solid var(--gui-accent);border-radius:999px;background:var(--gui-accent-soft);color:var(--gui-ink);font:700 10px/1 ui-monospace,monospace;letter-spacing:.04em;pointer-events:none}
.cc-answer{position:absolute;left:50%;bottom:18px;transform:translateX(-50%);z-index:2}
.cc-input{width:112px;padding:8px 12px;border:1px solid var(--gui-line);border-radius:10px;background:var(--gui-surface);color:var(--gui-ink);font:700 18px/1.2 ui-monospace,monospace;text-align:center;letter-spacing:.1em}
.cc-input::placeholder{color:var(--gui-muted)}
.cc-input:disabled{opacity:.5}
.cc-feedback{position:absolute;left:50%;bottom:72px;transform:translateX(-50%);z-index:2;max-width:calc(100% - 28px);padding:6px 10px;border:1px solid var(--gui-line);border-radius:9px;background:var(--gui-surface);color:var(--gui-ink);font:600 11px/1.4 ui-monospace,monospace;text-align:center}
.cc-feedback:empty{display:none}
.cc-feedback.good{border-color:var(--gui-green);color:var(--gui-green)}
.cc-feedback.bad{border-color:var(--gui-red);color:var(--gui-red)}
.cc.touch .cc-pad{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin-top:10px}
.cc .cc-key{min-height:44px;border:1px solid var(--gui-line);border-radius:10px;background:var(--gui-surface);color:var(--gui-ink);font:700 13px/1 ui-monospace,monospace;cursor:pointer;touch-action:manipulation}
.cc .cc-key:disabled{opacity:.45;cursor:not-allowed}
.cc .cc-key[data-k="OK"]{background:var(--gui-accent);border-color:var(--gui-accent);color:var(--gui-on-primary)}
@media (max-width:640px){
  .cc-scene{padding-top:52px}
  .cc-reveal{top:52px;right:10px}
}
`;


export const META = {
    id: "count-the-cube", // harus sama dengan nama file (tanpa .js)
    name: "Count the Cube",
    category: "educational",
    catLabel: "Educational",
    desc: "Count every cube in the 3D stack - rotate to check your math.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M24 6l14 8-14 8-14-8z"/><path d="M10 14v16l14 8V22z" fill="#ffffff22"/><path d="M38 14v16l-14 8V22z"/><path d="M17 19l5 3v6m9-9l-5 3"/></svg>',
    bg: ["#c7d2fe", "#6366f1"],
};

export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"count-the-cube"), GAME_CSS);
    const { onExit = () => { } } = context;
    let state = null;

    /* ---------------- constants & pure helpers ---------------- */
    const ROUNDS = 5,
        LIVES = 3;
    const HW = 22,
        Q = 11,
        SH = 24; /* iso geometry */

    const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
    const total = (h) => h.reduce((a, b) => a + b, 0);

    function roundCfg(i) {
        if (i < 2) return { n: 3, maxH: 3 };
        if (i < 4) return { n: 4, maxH: 4 };
        return { n: 4, maxH: 5 };
    }
    function rotateHeights(h, n) {
        const out = new Array(n * n).fill(0);
        for (let x = 0; x < n; x++)
            for (let y = 0; y < n; y++) out[y * n + (n - 1 - x)] = h[x * n + y];
        return out;
    }
    function rotated(h, n, t) {
        let out = h;
        const k = ((t % 4) + 4) % 4;
        for (let i = 0; i < k; i++) out = rotateHeights(out, n);
        return out;
    }
    /* at least one column partially occluded from the default view */
    function hasHidden(h, n) {
        for (let x = 0; x < n; x++)
            for (let y = 0; y < n; y++) {
                const v = h[x * n + y];
                if (!v) continue;
                const f1 = x + 1 < n ? h[(x + 1) * n + y] : 0;
                const f2 = y + 1 < n ? h[x * n + y + 1] : 0;
                if (f1 >= v || f2 >= v) return true;
            }
        return false;
    }
    /* constrained random generator: always solvable & verifiable */
    function makeHeights(n, maxH) {
        for (let t = 0; t < 80; t++) {
            const h = [];
            for (let i = 0; i < n * n; i++) h.push(rnd(0, maxH));
            const tot = total(h);
            const filled = h.filter((v) => v > 0).length;
            const tall = h.filter((v) => v >= 2).length;
            if (
                tot >= n * n &&
                tot <= 99 &&
                filled >= Math.ceil(n * n * 0.55) &&
                tall >= 2 &&
                hasHidden(h, n)
            )
                return h;
        }
        const h = new Array(n * n).fill(2); /* deterministic fallback */
        const c = Math.floor(n / 2);
        h[c * n + c] = maxH;
        return h;
    }

    /* ---------------- SVG renderers ---------------- */
    const pts = (a) => a.map((p) => p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" ");

    function bounds() {
        let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
        return {
            note(x, y) {
                if (x < minX) minX = x;
                if (x > maxX) maxX = x;
                if (y < minY) minY = y;
                if (y > maxY) maxY = y;
            },
            vb(pad) {
                return (
                    minX - pad + " " + (minY - pad) + " " +
                    (maxX - minX + pad * 2) + " " + (maxY - minY + pad * 2)
                );
            },
        };
    }
    function svgOpen(vb) {
        return (
            '<svg viewBox="' + vb +
            '" width="100%" height="100%" preserveAspectRatio="xMidYMid meet" aria-hidden="true">'
        );
    }
    function faces(bx, tcy) {
        return {
            top: [[bx, tcy - Q], [bx + HW, tcy], [bx, tcy + Q], [bx - HW, tcy]],
            left: [[bx - HW, tcy], [bx, tcy + Q], [bx, tcy + Q + SH], [bx - HW, tcy + SH]],
            right: [[bx, tcy + Q], [bx + HW, tcy], [bx + HW, tcy + SH], [bx, tcy + Q + SH]],
        };
    }
    function sortedCells(n) {
        const cells = [];
        for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) cells.push([x, y]);
        cells.sort((a, b) => a[0] + a[1] - (b[0] + b[1]));
        return cells;
    }

    function renderStack(h, n) {
        const B = bounds();
        const polys = [];
        sortedCells(n).forEach(([x, y]) => {
            const hgt = h[x * n + y];
            const bx = x * HW - y * HW,
                by = x * Q + y * Q;
            for (let k = 0; k < hgt; k++) {
                const f = faces(bx, by - (k + 1) * SH);
                [f.top, f.left, f.right].forEach((fc) => fc.forEach(([px, py]) => B.note(px, py)));
                polys.push({ p: f.left, fill: "#a5b4fc" });
                polys.push({ p: f.right, fill: "#6366f1" });
                polys.push({ p: f.top, fill: "#e0e7ff" });
            }
        });
        const body = polys
            .map(
                (o) =>
                    '<polygon points="' + pts(o.p) + '" fill="' + o.fill +
                    '" stroke="#1e1b4b" stroke-width="0.8" stroke-linejoin="round"/>',
            )
            .join("");
        return svgOpen(B.vb(8)) + body + "</svg>";
    }

    /* wireframe verification view: every cube visible + per-column counts */
    function renderWireframe(h, n) {
        const B = bounds();
        const parts = [];
        for (let x = 0; x < n; x++)
            for (let y = 0; y < n; y++) {
                const bx = x * HW - y * HW,
                    by = x * Q + y * Q;
                const cell = [[bx, by - Q], [bx + HW, by], [bx, by + Q], [bx - HW, by]];
                cell.forEach(([px, py]) => B.note(px, py));
                parts.push(
                    '<polygon points="' + pts(cell) +
                    '" fill="none" stroke="#cbd5e1" stroke-width="0.8" stroke-dasharray="3 3"/>',
                );
            }
        sortedCells(n).forEach(([x, y]) => {
            const hgt = h[x * n + y];
            const bx = x * HW - y * HW,
                by = x * Q + y * Q;
            for (let k = 0; k < hgt; k++) {
                const f = faces(bx, by - (k + 1) * SH);
                [f.top, f.left, f.right].forEach((fc) => fc.forEach(([px, py]) => B.note(px, py)));
                parts.push('<polygon points="' + pts(f.left) + '" fill="none" stroke="#64748b" stroke-width="0.9"/>');
                parts.push('<polygon points="' + pts(f.right) + '" fill="none" stroke="#64748b" stroke-width="0.9"/>');
                parts.push('<polygon points="' + pts(f.top) + '" fill="rgba(79,70,229,0.07)" stroke="#64748b" stroke-width="0.9"/>');
            }
            if (hgt > 0) {
                const ly = by - hgt * SH - Q - 5;
                B.note(bx - 10, ly - 10);
                B.note(bx + 10, ly + 4);
                parts.push(
                    '<text x="' + bx + '" y="' + ly +
                    '" text-anchor="middle" font-size="10" font-weight="700" fill="#0f172a" stroke="#ffffff" stroke-width="3" paint-order="stroke">' +
                    hgt + "</text>",
                );
            }
        });
        return svgOpen(B.vb(10)) + parts.join("") + "</svg>";
    }

    /* ---------------- shell (UI kit) ---------------- */
    const ui = createGameShell(root, {
      prefix: "cc",
      boardClass: "cc-board",
      category: context.category || META.category,
      hud: { values: { round: 1, score: 0, lives: LIVES }, hiddenChips: ["time"] },
      info: [
        { raw: '<span class="gui-chip cc-status-chip"><span class="cc-status-dot"></span><span data-status aria-live="polite">Count the cubes</span></span>' },
      ],
      controls: [
        { label: "Rotate", icon: "rotateCw", attrs: ' data-act="rotate"' },
        { label: "Check", attrs: ' data-act="submit"' },
        { label: "Next round", attrs: ' data-act="next"', hidden: true },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          const scene = mk("div", { class: "cc-scene", "data-scene": "" }, board);
          mk("span", { class: "cc-reveal", "data-reveal": "", hidden: "" }, board);
          const answer = mk("div", { class: "cc-answer" }, board);
          mk("input", { class: "cc-input", "data-input": "", inputmode: "numeric", pattern: "[0-9]*", maxlength: 3, autocomplete: "off", placeholder: "0", "aria-label": "Your answer", disabled: "" }, answer);
          mk("div", { class: "cc-feedback", "data-fb": "", "aria-live": "polite" }, board);
          return { scene };
        },
      },
      overlays: {
        over: {
          title: '<span data-el="overTitle">Game over</span>',
          body: '<p data-el="overReason"></p>',
          primary: "Play again", primaryAction: "restart",
        },
        pause: { title: "Paused", primary: "Resume", primaryAction: "resume" },
        cheat: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "close-cheats",
          toggles: [
            { key: "cheat", value: "reveal", label: "Show total" },
            { key: "cheat", value: "xray", label: "X-ray wireframe" },
          ],
          cardActions: [{ key: "cheatact", value: "autofill", label: "Auto-fill answer" }],
        },
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Desktop", items: [
              'Type the number of cubes, then press <span class="gui-kbd">Enter</span> or click Check.',
              '<span class="gui-kbd">Q</span>/<span class="gui-kbd">E</span> or <span class="gui-kbd">←</span>/<span class="gui-kbd">→</span> rotate the stack; drag or scroll the scene too.',
              '<span class="gui-kbd">Backspace</span> deletes a digit; <span class="gui-kbd">Enter</span> submits or advances.',
              '<span class="gui-kbd">H</span> help · <span class="gui-kbd">C</span> cheats · <span class="gui-kbd">P</span>/<span class="gui-kbd">Esc</span> pause · <span class="gui-kbd">R</span> restart.',
            ] },
            { title: "Mobile", items: ["Tap the number pad, then Check. Rotate with the Rotate button or drag the stack."] },
            { title: "Rules", items: [
              "Count every cube in the stack, including hidden ones.",
              "A correct answer scores a point; a wrong one costs a life.",
              "After each answer the wireframe view reveals the exact column counts.",
              "Finish " + ROUNDS + " rounds before you run out of " + LIVES + " lives.",
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
      },
      pad: {
        build(padEl, { mk }) {
          padEl.classList.add("cc-pad");
          ["1", "2", "3", "4", "5", "6", "7", "8", "9", "C", "0", "OK"]
            .forEach((k) => mk("button", { type: "button", class: "cc-key", "data-k": k, disabled: "", text: k }, padEl));
        },
      },
    });
    try {
        if (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) ui.app.classList.add("touch");
    } catch (_) { /* matchMedia unavailable */ }

    /* UI-kit alias: tombol standar & aksi cheat memakai data-act/data-* lama. */
    root.querySelectorAll("[data-ui-action]").forEach((b) => { b.dataset.act = b.dataset.uiAction; });
    root.querySelectorAll("[data-cheatact]").forEach((b) => { b.dataset.act = b.dataset.cheatact; });
    const roundAlias = root.querySelector('[data-hud="round"]');
    if (roundAlias) roundAlias.dataset.round = "";

    /* ---------------- refs ---------------- */
    const $ = (s) => root.querySelector(s);
    const board = $("[data-board]");
    const statusEl = $("[data-status]"),
        sceneEl = $("[data-scene]"),
        revealEl = $("[data-reveal]"),
        inputEl = $("[data-input]"),
        submitBtn = $('[data-act="submit"]'),
        nextBtn = $('[data-act="next"]'),
        padEl = $(".cc-pad"),
        fbEl = $("[data-fb]"),
        pauseBtn = $('[data-ui-action="pause"]'),
        overTitleEl = $('[data-el="overTitle"]'),
        overReasonEl = $('[data-el="overReason"]');
    const ov = {
        over: $('[data-ov="over"]'),
        pause: $('[data-ov="pause"]'),
        cheat: $('[data-ov="cheat"]'),
        help: $('[data-ov="help"]'),
    };
    /* ---------------- local state ---------------- */
    let viewRot = 0,
        puzzleKey = "",
        cheatsOpen = false,
        helpOpen = true, /* "How to play" muncul lebih dulu setiap kali masuk game */
        paused = false,
        frozen = false,
        wheelAt = 0;
    const cheats = { reveal: false, xray: false };

    function canPlay() {
        return !frozen && Boolean(state) && state.phase === "play";
    }

    function freshState() {
        const cfg = roundCfg(0);
        const h = makeHeights(cfg.n, cfg.maxH);
        return {
            phase: "play",
            round: 1,
            score: 0,
            lives: LIVES,
            n: cfg.n,
            heights: h,
            answer: total(h),
            last: null,
            endReason: null,
        };
    }

    /* ---------------- freeze / overlays ---------------- */
    function syncFreeze() {
        frozen = paused || helpOpen || cheatsOpen;
    }
    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatsOpen = false;
        syncFreeze();
        render();
    }
    function toggleCheats(on) {
        cheatsOpen = typeof on === "boolean" ? on : !cheatsOpen;
        if (cheatsOpen) { helpOpen = false; paused = false; }
        syncFreeze();
        render();
    }
    function togglePause(on) {
        paused = typeof on === "boolean" ? on : !paused;
        if (paused) { cheatsOpen = false; helpOpen = false; }
        syncFreeze();
        render();
    }
    function syncOverlays() {
        ov.over.hidden = !state || state.phase !== "over" || cheatsOpen || helpOpen || paused;
        ov.pause.hidden = !paused || cheatsOpen || helpOpen;
        ov.cheat.hidden = !cheatsOpen || helpOpen || paused;
        ov.help.hidden = !helpOpen;
        ui.setButton("pause", { label: paused ? "Resume" : "Pause", icon: paused ? "play" : "pause" });
        pauseBtn.setAttribute("aria-label", paused ? "Resume" : "Pause");
        pauseBtn.title = paused ? "Resume (P)" : "Pause (P)";
        root.querySelectorAll("[data-cheat]").forEach((b) => {
            const on = Boolean(cheats[b.dataset.cheat]);
            b.classList.toggle("on", on);
            b.setAttribute("aria-pressed", String(on));
            const em = b.querySelector("em");
            if (em) em.textContent = on ? "ON" : "OFF";
        });
    }

    /* ---------------- render ---------------- */
    function render() {
        if (!state) {
            statusEl.textContent = "Loading…";
            syncOverlays();
            return;
        }
        const key = state.round + "|" + state.heights.join(",");
        if (key !== puzzleKey) {
            puzzleKey = key;
            viewRot = 0;
            inputEl.value = "";
        }
        ui.setChip("round", state.round);
        ui.setChip("score", state.score);
        ui.setChip("lives", state.lives);

        const h = rotated(state.heights, state.n, viewRot);
        const wire = state.phase === "verify" || (cheats.xray && state.phase === "play");
        sceneEl.innerHTML = wire ? renderWireframe(h, state.n) : renderStack(h, state.n);

        revealEl.hidden = !(cheats.reveal && state.phase === "play");
        revealEl.textContent = "Total " + state.answer;

        const mine = canPlay();
        inputEl.disabled = !mine;
        submitBtn.disabled = !mine;
        padEl.hidden = state.phase !== "play";
        padEl.querySelectorAll(".cc-key").forEach((b) => (b.disabled = !mine));
        nextBtn.hidden = state.phase !== "verify";
        if (state.phase === "verify") {
            const ending = state.lives <= 0 || state.round >= ROUNDS;
            nextBtn.textContent = ending ? "See results" : "Next round";
        }
        if (state.phase === "verify" && state.last) {
            const { value, correct } = state.last;
            fbEl.textContent = correct
                ? "Correct — " + value + " cubes. Total " + state.answer + "."
                : "You said " + value + " — off by " + Math.abs(value - state.answer) +
                ". Total " + state.answer + ".";
            fbEl.className = "cc-feedback " + (correct ? "good" : "bad");
        } else {
            fbEl.textContent = "";
            fbEl.className = "cc-feedback";
        }
        if (state.phase === "over") statusEl.textContent = "Game over";
        else if (state.phase === "verify") statusEl.textContent = "Verify the count";
        else statusEl.textContent = "Count the cubes";

        if (state.phase === "over") {
            overTitleEl.textContent = state.endReason === "lives" ? "Game over" : "Well done!";
            overReasonEl.textContent =
                state.score + " / " + ROUNDS + " rounds correct" +
                (state.endReason === "lives" ? " · out of lives" : " · all rounds complete");
        }
        syncOverlays();
    }

    function publish() {
        render();
    }

    /* ---------------- singleplayer actions ---------------- */
    function applyAction(action) {
        if (!state || !action || typeof action !== "object") return;
        if (action.type === "answer") {
            if (state.phase !== "play") return;
            const v = Number(action.value);
            if (!Number.isInteger(v) || v < 0 || v > 999) return;
            const correct = v === state.answer;
            if (correct) state.score++;
            else state.lives = Math.max(0, state.lives - 1);
            state.last = { value: v, correct };
            state.phase = "verify"; /* wireframe gate: never auto-advance */
        } else if (action.type === "next") {
            if (state.phase !== "verify") return;
            if (state.lives <= 0) {
                state.endReason = "lives";
                state.phase = "over";
            } else if (state.round >= ROUNDS) {
                state.endReason = "rounds";
                state.phase = "over";
            } else {
                state.round++;
                const cfg = roundCfg(state.round - 1);
                state.n = cfg.n;
                state.heights = makeHeights(cfg.n, cfg.maxH);
                state.answer = total(state.heights);
                state.last = null;
                state.phase = "play";
            }
        } else if (action.type === "restart") {
            state = freshState(); /* re-rolls the stack */
        } else return;
        publish();
    }

    /* ---------------- local controls ---------------- */
    function rotate(dir) {
        if (frozen || !state || state.phase === "over") return;
        viewRot = (viewRot + dir + 4) % 4;
        render(); /* view-only: never published, answer unchanged */
    }
    function check() {
        if (!canPlay() || inputEl.value === "") return;
        applyAction({ type: "answer", value: parseInt(inputEl.value, 10) });
    }
    function advanceOrCheck() {
        if (frozen || !state) return;
        if (state.phase === "verify") applyAction({ type: "next" });
        else if (state.phase === "over") applyAction({ type: "restart" });
        else check();
    }
    function restartGame() {
        cheatsOpen = false;
        helpOpen = false;
        paused = false;
        syncFreeze();
        applyAction({ type: "restart" });
    }
    function pressKey(k) {
        if (!canPlay()) return;
        if (k >= "0" && k <= "9") {
            if (inputEl.value.length < 3) inputEl.value += k;
        } else if (k === "C") inputEl.value = "";
        else if (k === "OK") check();
    }
    /* ---------------- events ---------------- */
    function handleClick(event) {
        const t = event.target;
        if (!t || !t.closest) return;
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-cheats]")) { toggleCheats(); return; }
        if (t.closest("[data-pause]")) { togglePause(); return; }
        if (t.closest("[data-resume]")) { togglePause(false); return; }
        if (t.closest("[data-restart]")) { restartGame(); return; }
        const sw = t.closest("[data-cheat]");
        if (sw) {
            const k = sw.dataset.cheat;
            cheats[k] = !cheats[k];
            sw.setAttribute("aria-pressed", String(cheats[k]));
            sw.classList.toggle("on", cheats[k]);
            const em = sw.querySelector("em");
            if (em) em.textContent = cheats[k] ? "ON" : "OFF";
            render();
            return;
        }
        const btn = t.closest("[data-act]");
        if (!btn) return;
        const a = btn.dataset.act;
        if (a === "close-cheats") { toggleCheats(false); return; }
        if (a === "restart") { restartGame(); return; }
        if (a === "autofill") {
            if (state && state.phase === "play") {
                inputEl.value = String(state.answer);
                inputEl.focus();
            }
            return;
        }
        if (frozen) return;
        if (a === "rotate") rotate(1);
        else if (a === "submit") check();
        else if (a === "next") applyAction({ type: "next" });
    }
    function onPad(e) {
        if (frozen) return;
        const k = e.target.closest(".cc-key");
        if (!k || k.disabled) return;
        e.preventDefault();
        pressKey(k.dataset.k);
    }
    function onInput() {
        inputEl.value = inputEl.value.replace(/[^0-9]/g, "").slice(0, 3);
    }
    function onKey(e) {
        if (!root.isConnected) return;
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        const code = e.code;
        const tag = e.target && e.target.tagName;
        const typing = tag === "INPUT" || tag === "TEXTAREA";

        if (code === "KeyH") { toggleHelp(); e.preventDefault(); return; }
        if (code === "KeyC") { if (!helpOpen && !paused) toggleCheats(); e.preventDefault(); return; }
        if (code === "KeyP" || e.key === "Escape") {
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) toggleCheats(false);
            else togglePause();
            e.preventDefault();
            return;
        }
        if (code === "KeyR" && !typing) { restartGame(); e.preventDefault(); return; }
        if (typing) {
            if (e.key === "Enter") { e.preventDefault(); advanceOrCheck(); }
            return;
        }
        if (frozen) { e.preventDefault(); return; }
        if (code === "ArrowRight" || code === "KeyE") { e.preventDefault(); rotate(1); return; }
        if (code === "ArrowLeft" || code === "KeyQ") { e.preventDefault(); rotate(-1); return; }
        if (e.key >= "0" && e.key <= "9") pressKey(e.key);
        else if (e.key === "Backspace") {
            e.preventDefault();
            if (canPlay()) inputEl.value = inputEl.value.slice(0, -1);
        } else if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            advanceOrCheck();
        }
    }
    /* mouse: drag + wheel rotation on the scene */
    let dragX = null,
        dragAcc = 0;
    function onSceneDown(e) {
        dragX = e.clientX;
        dragAcc = 0;
        if (sceneEl.setPointerCapture) sceneEl.setPointerCapture(e.pointerId);
    }
    function onSceneMove(e) {
        if (dragX === null) return;
        dragAcc += e.clientX - dragX;
        dragX = e.clientX;
        while (dragAcc >= 60) { dragAcc -= 60; rotate(1); }
        while (dragAcc <= -60) { dragAcc += 60; rotate(-1); }
    }
    function onSceneUp() { dragX = null; }
    function onWheel(e) {
        e.preventDefault();
        const now = Date.now();
        if (now - wheelAt < 160) return;
        wheelAt = now;
        rotate(e.deltaY > 0 ? 1 : -1);
    }

    root.addEventListener("click", handleClick);
    padEl.addEventListener("pointerdown", onPad);
    inputEl.addEventListener("input", onInput);
    document.addEventListener("keydown", onKey);
    sceneEl.addEventListener("pointerdown", onSceneDown);
    sceneEl.addEventListener("pointermove", onSceneMove);
    sceneEl.addEventListener("pointerup", onSceneUp);
    sceneEl.addEventListener("pointercancel", onSceneUp);
    sceneEl.addEventListener("wheel", onWheel, { passive: false });

    /* ---------------- boot ---------------- */
    syncFreeze();
    state = freshState();
    publish();

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"count-the-cube"));
            root.removeEventListener("click", handleClick);
            padEl.removeEventListener("pointerdown", onPad);
            inputEl.removeEventListener("input", onInput);
            document.removeEventListener("keydown", onKey);
            sceneEl.removeEventListener("pointerdown", onSceneDown);
            sceneEl.removeEventListener("pointermove", onSceneMove);
            sceneEl.removeEventListener("pointerup", onSceneUp);
            sceneEl.removeEventListener("pointercancel", onSceneUp);
            sceneEl.removeEventListener("wheel", onWheel);
            root.replaceChildren();
        },
    };
}

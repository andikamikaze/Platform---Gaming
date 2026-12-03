/* ==== GAME: beat-maker.js ==== */
/* Beat Maker - 16-step drum sequencer (solo) + memory duel (online).
   Modes: "solo" (tap pads, loop the bar) and "room" (online duel, host-authoritative).
   Register its metadata + module path in GAMES inside app.js. */

import { iconSVG } from "../JS/icons.js";
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- beat-maker (.bm-) ---- */
.bm{--bm-label:88px;--bm-gap:4px;--bm-panel:#121930;--bm-cell:#1b2440;--bm-ink:#e8edff;--bm-mut:#93a1c4}
.bm *{box-sizing:border-box}
.bm.game-fill{display:flex;flex-direction:column;flex:1 1 auto;gap:10px;width:100%;min-height:0}
.bm.game-fill>.bm-board[data-board]{position:relative;display:flex;flex-direction:column;flex:1 1 auto;min-height:0;aspect-ratio:auto;padding:calc(56px + 12px) 12px 12px;border:1px solid var(--gui-line);border-radius:12px;background:var(--bm-panel);overflow:hidden}
.bm.game-fill>.bm-board[data-board]>.gui-board-top{z-index:3}
.bm.game-fill>.bm-board[data-board]>.gui-ov{z-index:4}
.bm.game-fill>.bm-board[data-board]:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px)}
.bm-grid{display:grid;grid-template-columns:var(--bm-label) repeat(16,minmax(0,1fr));grid-auto-rows:minmax(30px,1fr);gap:var(--bm-gap);width:100%;height:auto;flex:1 1 auto;min-height:0;user-select:none;-webkit-user-select:none;touch-action:manipulation}
.bm-num,.bm-label{display:flex;align-items:center;gap:6px;min-width:0;font:700 10px/1 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--bm-mut)}
.bm-num{justify-content:center;font-variant-numeric:tabular-nums}
.bm-num:nth-child(5n+2){color:var(--bm-ink)}
.bm-label i{flex:none;width:9px;height:9px;border-radius:50%;background:var(--h);box-shadow:0 0 8px color-mix(in srgb,var(--h) 55%,transparent)}
.bm-cell{position:relative;min-width:0;min-height:0;padding:0;border:1px solid color-mix(in srgb,var(--h) 28%,transparent);border-radius:6px;background:color-mix(in srgb,var(--h) 11%,var(--bm-cell));color:var(--bm-ink);cursor:pointer;transition:background .12s,border-color .12s,transform .12s}
.bm-cell:hover:not(:disabled){background:color-mix(in srgb,var(--h) 28%,var(--bm-cell));border-color:var(--h);transform:translateY(-1px)}
.bm-cell:active{transform:translateY(0)}
.bm-grid.locked .bm-cell{cursor:default}
.bm-grid.locked .bm-cell:hover{background:color-mix(in srgb,var(--h) 11%,var(--bm-cell));border-color:color-mix(in srgb,var(--h) 28%,transparent);transform:none}
.bm-cell.used{border-color:var(--h);background:color-mix(in srgb,var(--h) 25%,var(--bm-cell))}
.bm-cell.on{background:var(--h);border-color:color-mix(in srgb,var(--h) 70%,#fff);box-shadow:0 0 12px color-mix(in srgb,var(--h) 65%,transparent),inset 0 0 0 1px #ffffff66}
.bm-cell.on::before{content:"";position:absolute;inset:4px;border-radius:3px;background:linear-gradient(180deg,#ffffff55,transparent)}
.bm-cell.playcol{box-shadow:inset 0 0 0 2px #ffffff99}
.bm-cell.on.playcol{filter:brightness(1.3)}
.bm-track{display:grid;grid-template-columns:var(--bm-label) repeat(16,minmax(0,1fr));gap:var(--bm-gap);margin-top:8px;flex:none;align-items:center}
.bm-track-label{font:800 9px/1 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.12em;color:var(--bm-mut)}
.bm-beat{display:block;height:8px;border-radius:4px;background:#2b3654;border:1px solid #ffffff12;transition:background .08s,box-shadow .08s}
.bm-beat:nth-child(5n+2){background:#3c476a}
.bm-beat.on{background:var(--gui-accent);border-color:var(--gui-accent);box-shadow:0 0 10px var(--gui-accent)}
.bm-cell.hint{outline:2px solid var(--gui-amber);outline-offset:-2px}
.bm-cell.cursor{outline:2px solid var(--gui-ink);outline-offset:-2px}
.bm-cell.flash{animation:bm-flash .2s ease-out}
.bm-cell.pop{animation:bm-pop .26s ease-out}
.bm-cell.bad{animation:bm-bad .26s ease-out}
@keyframes bm-flash{0%,100%{filter:brightness(1)}45%{filter:brightness(2.4);box-shadow:0 0 12px var(--h)}}
@keyframes bm-pop{0%{transform:scale(.72)}60%{transform:scale(1.16)}100%{transform:scale(1)}}
@keyframes bm-bad{0%,100%{background:color-mix(in srgb,var(--h) 11%,var(--bm-cell))}40%{background:var(--gui-red)}}
@media (max-width:640px){
  .bm{--bm-label:58px;--bm-gap:3px}
  .bm.game-fill>.bm-board[data-board]{padding:calc(56px + 8px) 8px 8px}
  .bm-label{font-size:9px;gap:4px}
  .bm-label i{width:7px;height:7px}
  .bm-num{font-size:8px}
}
`;


export const META = {
  id: "beat-maker",
  name: "Beat Maker",
  category: "music",
  catLabel: "Music",
  desc: "Build and loop beats on a 16-step drum grid, or duel a friend online.",
  art: `<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="24" cy="24" r="19"/><circle cx="24" cy="24" r="4" fill="currentColor" stroke="none"/><path d="M24 5v6M24 37v6M5 24h6M37 24h6M10.6 10.6l4.2 4.2M33.2 33.2l4.2 4.2M37.4 10.6l-4.2 4.2M14.8 33.2l-4.2 4.2"/></svg>`,
  bg: ["#c7d2fe", "#6366f1"],
};

export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"beat-maker"), GAME_CSS);
    const { mode = "solo", room = null, playerName = "Player", onExit = () => { } } = context;
    const online = mode === "room" && Boolean(room);
    const playerIndex = online && !room.isHost ? 1 : 0; // connection index (host = 0)
    let roomData = room?.room || null;
    let state = null;

    /* ---------------- rules ---------------- */
    const ROWS = 8, STEPS = 16, START_LIVES = 3, MAX_LIVES = 5, MAX_CHAIN = 64;
    const DEFAULT_BPM = 120;
    const TRACKS = [
        { name: "Kick", hue: "#e2635c" },
        { name: "Snare", hue: "#e89a5b" },
        { name: "Clap", hue: "#d9c26a" },
        { name: "Hat", hue: "#8fbf7f" },
        { name: "OpenHat", hue: "#63b8a6" },
        { name: "Tom", hue: "#6fa8dc" },
        { name: "Rim", hue: "#9d8fd8" },
        { name: "Cowbell", hue: "#d18fc4" },
    ];
    const rnd = (n) => Math.floor(Math.random() * n);
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const cellKey = (r, s) => r * STEPS + s;

    /* Random seat shuffle + random first move (online duel only). */
    function initState(prev = null) {
        return {
            v: 1,
            hostSeat: rnd(2),
            turn: rnd(2),
            phase: "add",            // replay | add | over
            seq: [],                 // chain of { r, s } built by the players
            progress: 0,
            lives: [START_LIVES, START_LIVES],
            winner: null,
            previewToken: prev ? prev.previewToken + 1 : 1,
            pickN: prev ? prev.pickN : 0,
            lastPick: null,
        };
    }
    /* Solo sequencer: taps toggle pads; playback loops a 16-step bar. */
    function initSoloState() {
        return {
            v: 1,
            turn: 0,
            phase: "edit",
            seq: [],                 // active pads { r, s }
            progress: 0,
            lives: [START_LIVES, 0],
            winner: null,
            previewToken: 0,
            pickN: 0,
            lastPick: null,
        };
    }
    const mySeat = () => {
        if (!online || !state) return 0;
        return playerIndex === 0 ? state.hostSeat : 1 - state.hostSeat;
    };
    function seatLabel(seat) {
        if (!online) return seat === 0 ? (playerName || "You") : "Target";
        const conn = state && seat === state.hostSeat ? 0 : 1;
        const p = roomData?.players?.[conn];
        return p?.name || p?.playerName || "Player " + (seat + 1);
    }

    /* ---------------- tiny synth: 8 instruments ---------------- */
    let AC = null, noiseBuf = null, muted = false;
    function actx() {
        if (!AC) {
            try { AC = new (window.AudioContext || window.webkitAudioContext)(); }
            catch (e) { AC = null; }
        }
        if (AC && AC.state === "suspended") AC.resume().catch(() => { });
        return AC;
    }
    function tone(freq, dur, type, vol, slideTo) {
        const c = actx();
        if (!c || muted || timersFrozen) return;
        try {
            const t = c.currentTime, o = c.createOscillator(), g = c.createGain();
            o.type = type || "sine";
            o.frequency.setValueAtTime(freq, t);
            if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur * 0.85);
            g.gain.setValueAtTime(0.0001, t);
            g.gain.exponentialRampToValueAtTime(vol || 0.25, t + 0.008);
            g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
            o.connect(g); g.connect(c.destination);
            o.start(t); o.stop(t + dur + 0.05);
        } catch (e) { }
    }
    function hiss(dur, vol, type, freq, q) {
        const c = actx();
        if (!c || muted || timersFrozen) return;
        try {
            if (!noiseBuf) {
                noiseBuf = c.createBuffer(1, Math.floor(c.sampleRate * 0.3), c.sampleRate);
                const d = noiseBuf.getChannelData(0);
                for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
            }
            const t = c.currentTime;
            const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
            src.buffer = noiseBuf;
            f.type = type || "highpass"; f.frequency.value = freq || 6000; f.Q.value = q || 1;
            g.gain.setValueAtTime(0.0001, t);
            g.gain.exponentialRampToValueAtTime(vol || 0.2, t + 0.006);
            g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
            src.connect(f); f.connect(g); g.connect(c.destination);
            src.start(t); src.stop(t + dur + 0.02);
        } catch (e) { }
    }

    /* ---------------- timers (pausable) ---------------- */
    const timers = new Map(); // logical id -> { id, fn, ms, due, tid }
    let nextTimerId = 1;
    let autoId = 0;
    let timersFrozen = false;
    function arm(rec) {
        rec.due = Date.now() + rec.ms;
        rec.tid = setTimeout(() => {
            timers.delete(rec.id);
            if (!timersFrozen) rec.fn();
        }, rec.ms);
    }
    function later(fn, ms) {
        const id = nextTimerId++;
        const rec = { id, fn, ms: Math.max(0, ms), due: Infinity, tid: 0 };
        timers.set(id, rec);
        if (!timersFrozen) arm(rec);
        return id;
    }
    function clearTimers() {
        for (const rec of timers.values()) clearTimeout(rec.tid);
        timers.clear();
        autoId = 0;
    }
    function freezeTimers() {
        if (timersFrozen) return;
        timersFrozen = true;
        for (const rec of timers.values()) {
            clearTimeout(rec.tid);
            if (rec.due !== Infinity) rec.ms = Math.max(0, rec.due - Date.now());
        }
    }
    function thawTimers() {
        if (!timersFrozen) return;
        timersFrozen = false;
        for (const rec of timers.values()) arm(rec);
    }
    function scheduleAuto(fn, ms) {
        if (autoId) return;
        autoId = later(() => { autoId = 0; fn(); }, ms);
    }
    function syncFreeze() {
        if (paused || helpOpen || cheatsOpen) { freezeTimers(); stopSeq(); }
        else thawTimers();
    }

    const SOUNDS = [
        () => tone(160, 0.16, "sine", 0.55, 42),                                  // kick
        () => { hiss(0.12, 0.3, "bandpass", 1800, 0.9); tone(190, 0.08, "triangle", 0.22); }, // snare
        () => { hiss(0.05, 0.26, "bandpass", 1200, 1.2); later(() => hiss(0.07, 0.2, "bandpass", 1400, 1.2), 30); }, // clap
        () => hiss(0.045, 0.2, "highpass", 7500),                                 // closed hat
        () => hiss(0.28, 0.16, "highpass", 6000),                                 // open hat
        () => tone(210, 0.2, "sine", 0.4, 75),                                    // tom
        () => { tone(820, 0.03, "square", 0.16); hiss(0.02, 0.08, "highpass", 4000); }, // rim
        () => { tone(540, 0.14, "square", 0.11); tone(810, 0.14, "square", 0.09); },     // cowbell
    ];
    const badBuzz = () => tone(120, 0.2, "sawtooth", 0.18, 65);

    /* ---------------- local (non-synced) UI state ---------------- */
    const cheats = { hint: false, auto: false, mark: false, slow: false };
    let previewing = false, lastToken = -1, lastPickN = 0;
    let bpm = DEFAULT_BPM, playing = false, playStep = 0, seqTimer = null;
    let cursor = { r: 0, s: 0 }, kbMode = false;
    let cheatsOpen = false, helpOpen = true, paused = false; // "How to play" is shown first every time the game opens

    /* ---------------- shell (UI kit) ---------------- */
    createGameShell(root, {
      prefix: "bm",
      category: context.category || META.category,
      hud: {
        hiddenChips: ["score", "best"],
      },
      info: [
        { key: "seat", label: "YOU", value: "P1" },
        { key: "turn", label: "TURN", value: "Ready" },
        { raw: '<span class="gui-chip" data-chip="p0">P1 <b data-plives="0"></b></span>' },
        { raw: '<span class="gui-chip" data-chip="p1">RIVAL <b data-plives="1"></b></span>' },
        { raw: '<span class="gui-chip" data-chip="bmscore">TEMPO <b data-hud="bmscore">120</b></span>' },
        { key: "chain", label: "CHAIN", value: "0/" + MAX_CHAIN },
        { raw: '<span class="gui-chip bm-note" data-chip="note"><span data-hud="note">Add one hit</span></span>' },
      ],
      controls: [
        { label: "Play", icon: "play", attrs: ' data-listen aria-label="Play" title="Play / Stop (L)"' },
        { label: "Clear", icon: "trash", attrs: ' data-clear aria-label="Clear pattern" title="Clear pattern"' },
        { label: "Slower", icon: "minus", attrs: ' data-bpm="-10" aria-label="Tempo down" title="Tempo down"' },
        { label: "Faster", icon: "plus", attrs: ' data-bpm="10" aria-label="Tempo up" title="Tempo up"' },
        { label: "Mute", icon: "volume1", attrs: ' data-ui-action="mute" data-mute aria-pressed="false" aria-label="Mute" title="Mute (M)"' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          const grid = mk("div", { class: "bm-grid", "data-grid": "" }, board);
          mk("span", { class: "bm-corner", "aria-hidden": "true" }, grid);
          for (let s = 0; s < STEPS; s++) mk("span", { class: "bm-num", text: String(s + 1) }, grid);
          for (let r = 0; r < ROWS; r++) {
            const label = mk("span", { class: "bm-label" }, grid);
            mk("i", { style: "--h:" + TRACKS[r].hue }, label);
            label.appendChild(document.createTextNode(TRACKS[r].name));
            for (let s = 0; s < STEPS; s++) {
              mk("button", {
                type: "button", class: "bm-cell", "data-r": r, "data-s": s,
                style: "--h:" + TRACKS[r].hue,
                "aria-label": TRACKS[r].name + " step " + (s + 1),
              }, grid);
            }
          }
          const track = mk("div", { class: "bm-track", "data-track": "" }, board);
          mk("span", { class: "bm-track-label", text: "PLAY" }, track);
          for (let s = 0; s < STEPS; s++) mk("i", { class: "bm-beat", "data-beat": s }, track);
          return {};
        },
      },
      overlays: {
        over: {
          title: '<span data-overtitle></span>',
          body: '<p data-oversub></p>',
          primary: "Play again", primaryAction: "restart",
        },
        pause: {
          title: "Paused",
          primary: "Resume", primaryAction: "resume",
        },
        cheat: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "cheat-close",
          toggles: [
            { key: "cheat", value: "hint", label: "Hint: next hit" },
            { key: "cheat", value: "auto", label: "Auto-repeat my turn" },
            { key: "cheat", value: "mark", label: "Mark used cells" },
            { key: "cheat", value: "slow", label: "Slow preview" },
          ],
          cardActions: [
            { key: "life", value: "1", label: "+1 life" },
          ],
        },
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Desktop", items: [
              "Click a pad to switch it on or off; lit pads play their sound.",
              '<span class="gui-kbd">1</span>-<span class="gui-kbd">8</span> pick a track; arrows move; <span class="gui-kbd">Space</span> or <span class="gui-kbd">Enter</span> toggles a pad.',
              '<span class="gui-kbd">L</span> play / stop · <span class="gui-kbd">M</span> mute · <span class="gui-kbd">R</span> clear',
              '<span class="gui-kbd">H</span> help · <span class="gui-kbd">C</span> cheats (online) · <span class="gui-kbd">P</span>/<span class="gui-kbd">Esc</span> pause',
            ] },
            { title: "Mobile", items: [
              "Tap pads to build a beat, then tap Play. The track under the grid follows the current step.",
            ] },
            { title: "Solo rules", items: [
              "Build a beat by lighting pads across the 16 steps and 8 tracks.",
              "Press Play to loop the bar; the playhead below the grid shows the current step.",
              "Every lit pad fires its sound when the playhead reaches that column.",
              "Adjust tempo with the +/− buttons. No lives, no score — just make music.",
            ] },
            { title: "Online rules", items: [
              "Players alternate adding one hit to the shared beat.",
              "On your replay turn, repeat the whole chain in order.",
              "A wrong hit costs one life; running out loses the duel.",
              "Chain limit " + MAX_CHAIN + " ends the duel; most lives wins.",
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
      },
    });

    /* ---------------- refs ---------------- */
    const q = (s) => root.querySelector(s);
    const gridEl = q("[data-grid]");
    const hud = {
        mode: q('[data-hud="mode"]'),
        seat: q('[data-hud="seat"]'),
        turn: q('[data-hud="turn"]'),
        chain: q('[data-hud="chain"]'),
        step: q('[data-hud="step"]'),
        note: q('[data-hud="note"]'),
        bpm: q('[data-hud="bmscore"]'),
        tempoChip: q('[data-chip="bmscore"]'),
        lives: [q('[data-plives="0"]'), q('[data-plives="1"]')],
        chips: [q('[data-chip="p0"]'), q('[data-chip="p1"]')],
    };
    const listenBtn = q("[data-listen]");
    const clearBtn = q("[data-clear]");
    const muteBtn = q("[data-mute]");
    const cheatsBtn = q("[data-cheats]");
    const pauseBtn = q("[data-pause]");
    const restartBtn = q("[data-restart]");
    const lifeBtn = q("[data-life]");
    const ov = {
        over: q('[data-ov="over"]'),
        pause: q('[data-ov="pause"]'),
        cheat: q('[data-ov="cheat"]'),
        help: q('[data-ov="help"]'),
    };
    const overTitle = q("[data-overtitle]");
    const overSub = q("[data-oversub]");
    const cellEls = Array.from(root.querySelectorAll(".bm-cell"));
    const beatEls = Array.from(root.querySelectorAll(".bm-beat"));

    /* ---------------- rendering ---------------- */
    function swapIcon(btn, name) {
      const svg = btn?.querySelector("svg");
      if (!svg) return;
      const holder = document.createElement("span");
      holder.innerHTML = iconSVG(name, { size: 14 });
      const next = holder.firstElementChild;
      if (next) svg.replaceWith(next);
    }
    function flashCell(r, s, cls, ms) {
        const el = cellEls[cellKey(r, s)];
        if (!el) return;
        el.classList.add(cls);
        later(() => el.classList.remove(cls), ms);
    }

    let pauseIconState = "pause", muteIconState = "volume1";
    function syncPauseBtn() {
        if (!pauseBtn) return;
        const label = pauseBtn.querySelector(".gui-btn-label");
        if (label) label.textContent = paused ? "Resume" : "Pause";
        pauseBtn.setAttribute("aria-label", paused ? "Resume" : "Pause");
        const icon = paused ? "play" : "pause";
        if (icon !== pauseIconState) {
            pauseIconState = icon;
            swapIcon(pauseBtn, icon);
        }
    }

    function syncCheatBtn() {
        const active = Object.values(cheats).filter(Boolean).length;
        if (cheatsBtn) {
            cheatsBtn.classList.toggle("on", active > 0);
            cheatsBtn.setAttribute("aria-pressed", String(cheatsOpen));
            const label = cheatsBtn.querySelector(".gui-btn-label");
            if (label) label.textContent = active ? "Cheats " + active : "Cheats";
        }
    }

    function syncOverlays() {
        const over = !!state && state.phase === "over";
        ov.over.hidden = !over || cheatsOpen || helpOpen || paused;
        ov.pause.hidden = !paused || cheatsOpen || helpOpen;
        ov.cheat.hidden = !cheatsOpen || helpOpen;
        ov.help.hidden = !helpOpen;
        if (restartBtn) restartBtn.disabled = !over;
    }

    function updateTurnUI() {
        if (!state) return;
        const me = mySeat();
        const mine = state.turn === me;
        const over = state.phase === "over";

        const solo = !online;
        hud.mode.textContent = solo ? "Solo" : "Online";
        hud.seat.textContent = "P" + (me + 1);
        hud.turn.textContent = solo
            ? (over ? "Finished" : paused ? "Paused" : playing ? "Playing" : "Ready")
            : over ? "Finished" : paused ? "Paused" : previewing ? "Listen"
                : mine ? (state.phase === "add" ? "Your turn" : "Repeat") : "Rival";
        hud.note.textContent = solo
            ? (playing ? "Step " + (playStep + 1) + "/" + STEPS + " \u00b7 " + state.seq.length + " hits"
                : state.seq.length ? "Tap pads to edit \u00b7 Play to loop" : "Tap pads to build a beat")
            : over ? "" : previewing ? "\u2026"
                : mine ? (state.phase === "add" ? "Add one hit" : "Repeat " + state.progress + "/" + state.seq.length)
                    : seatLabel(state.turn) + " is playing";
        if (hud.tempoChip) hud.tempoChip.hidden = !solo;
        hud.chain.textContent = state.seq.length + "/" + MAX_CHAIN;
        const chainChip = hud.chain.closest?.(".gui-chip");
        const chainLabel = chainChip?.querySelector(".gui-chip-label");
        if (chainLabel) chainLabel.textContent = solo ? "HITS" : "CHAIN";
        hud.step.textContent = solo ? (playing ? (playStep + 1) + "/" + STEPS : "--/--")
            : state.progress + "/" + state.seq.length;
        for (let seat = 0; seat < 2; seat++) {
            hud.chips[seat].hidden = solo;
            if (solo) continue;
            const total = Math.max(START_LIVES, state.lives[seat]);
            let hearts = "";
            for (let i = 0; i < total; i++) hearts += i < state.lives[seat] ? "\u2665" : "\u2661";
            hud.lives[seat].textContent = hearts;
            hud.chips[seat].title = seatLabel(seat);
            hud.chips[seat].classList.toggle("active", !over && state.turn === seat);
        }

        gridEl.classList.toggle("locked", over || previewing || !mine || paused || helpOpen || cheatsOpen);
        const active = new Set(state.seq.map((c) => cellKey(c.r, c.s)));
        const used = cheats.mark && !solo ? active : new Set();
        const hint = !solo && cheats.hint && mine && state.phase === "replay" && !previewing ? state.seq[state.progress] : null;
        cellEls.forEach((el) => {
            const r = Number(el.dataset.r), s = Number(el.dataset.s), k = cellKey(r, s);
            const on = solo && active.has(k);
            el.classList.toggle("on", on);
            el.setAttribute("aria-pressed", String(on));
            el.classList.toggle("used", used.has(k));
            el.classList.toggle("hint", !!hint && hint.r === r && hint.s === s);
            el.classList.toggle("cursor", kbMode && cursor.r === r && cursor.s === s);
        });

        listenBtn.disabled = solo
            ? (paused || helpOpen || cheatsOpen)
            : (!state.seq.length || previewing || over || paused || helpOpen || cheatsOpen);
        if (clearBtn) clearBtn.hidden = !solo;
        if (cheatsBtn) cheatsBtn.hidden = solo;
        for (const b of root.querySelectorAll("[data-bpm]")) b.hidden = !solo;
        lifeBtn.disabled = !solo || state.lives[0] >= MAX_LIVES;
        for (const k of Object.keys(cheats)) {
            const sw = q('[data-cheat="' + k + '"]');
            if (sw) {
                sw.setAttribute("aria-checked", String(cheats[k]));
                sw.classList.toggle("on", cheats[k]);
                const em = sw.querySelector("em");
                if (em) em.textContent = cheats[k] ? "ON" : "OFF";
            }
        }
        syncPauseBtn();
        syncCheatBtn();
        syncTransport();

        if (over && !solo) {
            overTitle.textContent = state.winner === me ? "You win" : "You lose";
            overSub.textContent = state.seq.length >= MAX_CHAIN
                ? "Chain limit \u00b7 most lives wins"
                : seatLabel(1 - state.winner) + " ran out of lives \u00b7 chain " + state.seq.length;
        }
    }

    function pickSideEffects() {
        const lp = state.lastPick;
        if (lp && lp.n !== lastPickN) {
            lastPickN = lp.n;
            if (timersFrozen) return;
            flashCell(lp.r, lp.s, lp.ok ? "pop" : "bad", 260);
            if (lp.ok) SOUNDS[lp.r](); else badBuzz();
        }
    }

    function render() {
        syncFreeze();
        if (!state) {
            hud.turn.textContent = online && !room.isHost ? "Waiting" : "Ready";
            hud.note.textContent = online && !room.isHost ? "Waiting for host" : online ? "Add one hit" : "Tap pads to build a beat";
            syncPauseBtn();
            syncOverlays();
            return;
        }
        updateTurnUI();
        if (!online) { syncOverlays(); return; }
        pickSideEffects();
        refresh();
        syncOverlays();
    }

    /* ---------------- preview playback (local, both clients) ---------------- */
    function playSeq(done) {
        const gap = cheats.slow ? 540 : 300;
        const seq = state.seq;
        seq.forEach((c, i) => later(() => { flashCell(c.r, c.s, "flash", 200); SOUNDS[c.r](); }, 120 + i * gap));
        later(done, 120 + seq.length * gap + 160);
    }

    /* ---------------- solo step sequencer (Groovepad-style loop) ---------------- */
    function stepMs() { return 60000 / bpm / 4; }
    function updatePlayhead() {
        const s = playing ? playStep : -1;
        cellEls.forEach((el) => el.classList.toggle("playcol", Number(el.dataset.s) === s));
        beatEls.forEach((el, i) => el.classList.toggle("on", i === s));
    }
    function syncTransport() {
        if (!listenBtn) return;
        const label = listenBtn.querySelector(".gui-btn-label");
        if (label) label.textContent = playing ? "Stop" : "Play";
        listenBtn.setAttribute("aria-label", playing ? "Stop" : "Play");
        const icon = playing ? "square" : "play";
        if (listenBtn.dataset.iconState !== icon) {
            listenBtn.dataset.iconState = icon;
            swapIcon(listenBtn, icon);
        }
        if (hud.bpm) hud.bpm.textContent = String(bpm);
    }
    function playTick() {
        if (!state || !playing) return;
        const s = playStep;
        updatePlayhead();
        for (const c of state.seq) {
            if (c.s !== s) continue;
            SOUNDS[c.r]();
            flashCell(c.r, s, "flash", Math.min(180, stepMs()));
        }
        playStep = (s + 1) % STEPS;
    }
    function startSeq() {
        if (playing || !state || helpOpen || cheatsOpen || paused) return;
        actx();
        playing = true;
        playStep = 0;
        seqTimer = setInterval(playTick, stepMs());
        playTick();
        syncTransport();
        updateTurnUI();
    }
    function stopSeq() {
        if (seqTimer) { clearInterval(seqTimer); seqTimer = null; }
        playing = false;
        playStep = 0;
        updatePlayhead();
        syncTransport();
        updateTurnUI();
    }
    function setBpm(delta) {
        bpm = clamp(bpm + delta, 60, 200);
        syncTransport();
        if (playing) { clearInterval(seqTimer); seqTimer = setInterval(playTick, stepMs()); }
        updateTurnUI();
    }
    function clearPattern() {
        if (!state || online) return;
        stopSeq();
        state.seq = [];
        render();
    }
    function togglePad(r, s) {
        if (!state || online || helpOpen || cheatsOpen || paused || state.phase === "over") return;
        const k = cellKey(r, s), i = state.seq.findIndex((c) => cellKey(c.r, c.s) === k);
        if (i >= 0) state.seq.splice(i, 1);
        else { state.seq.push({ r, s }); SOUNDS[r](); flashCell(r, s, "pop", 260); }
        render();
    }

    function refresh() {
        if (!state) return;
        if (state.phase === "over") { clearTimers(); previewing = false; return; }
        if (state.previewToken !== lastToken) {
            lastToken = state.previewToken;
            clearTimers();
            if (state.phase === "replay" && state.seq.length) {
                previewing = true;
                updateTurnUI();
                playSeq(() => { previewing = false; afterPreview(); });
            } else {
                previewing = false;
                afterPreview();
            }
        } else if (!previewing) {
            afterPreview();
        }
    }

    function afterPreview() {
        updateTurnUI();
        if (!state || state.phase === "over" || previewing || timersFrozen) return;
        if (state.turn === mySeat() && state.phase === "replay" && cheats.auto) {
            scheduleAuto(() => {
                const c = state.seq[state.progress];
                if (c) submitAction({ type: "pick", r: c.r, s: c.s });
            }, 240);
        }
    }

    /* ---------------- state sync ---------------- */
    function publish() {
        render();
        // Only the host writes canonical state to Firebase.
        if (online && room.isHost) room.publishState(state).catch(console.warn);
    }

    function applyAction(action, actor) {
        if (!state || !action) return;
        if (action.type === "restart") {
            if (state.phase !== "over") return;
            state = online ? initState(state) : initSoloState(state);
            publish();
            return;
        }
        if (action.type === "life") { // local cheat, solo only
            if (online || actor !== 0) return;
            if (state.lives[0] < MAX_LIVES) { state.lives[0]++; publish(); }
            return;
        }
        if (action.type !== "pick") return;
        const r = action.r, s = action.s;
        if (state.phase === "over" || actor !== state.turn) return;
        if (!Number.isInteger(r) || !Number.isInteger(s) || r < 0 || r >= ROWS || s < 0 || s >= STEPS) return;
        const mark = (ok) => { state.pickN++; state.lastPick = { r, s, ok, n: state.pickN }; };

        if (state.phase === "replay") {
            const want = state.seq[state.progress];
            if (want && want.r === r && want.s === s) {
                mark(true);
                state.progress++;
                if (state.progress >= state.seq.length) { state.phase = "add"; state.progress = 0; }
            } else {
                mark(false);
                state.lives[actor]--;
                if (state.lives[actor] <= 0) {
                    state.lives[actor] = 0;
                    state.phase = "over";
                    state.winner = 1 - actor;
                } else {
                    state.progress = 0;
                    state.previewToken++;
                }
            }
        } else if (state.phase === "add") {
            mark(true);
            state.seq.push({ r, s });
            if (state.seq.length >= MAX_CHAIN) {
                state.phase = "over";
                const l0 = state.lives[0], l1 = state.lives[1];
                state.winner = l0 === l1 ? rnd(2) : l0 > l1 ? 0 : 1;
            } else {
                state.turn = 1 - state.turn;
                state.phase = "replay";
                state.progress = 0;
                state.previewToken++;
            }
        }
        publish();
    }

    function submitAction(action) {
        if (online && !room.isHost) {
            room.sendAction(action).catch(console.warn);
            return;
        }
        applyAction(action, mySeat());
    }

    /* ---------------- input: mouse / touch / keyboard ---------------- */
    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatsOpen = false;
        render();
    }
    function togglePause(on) {
        paused = typeof on === "boolean" ? on : !paused;
        if (paused) cheatsOpen = false;
        render();
    }
    function restartGame() {
        paused = false;
        cheatsOpen = false;
        render();
        if (!online) { clearPattern(); return; }
        submitAction({ type: "restart" });
    }
    function tryPick(r, s) {
        if (!state || previewing || state.phase === "over" || state.turn !== mySeat()) return;
        if (paused || helpOpen || cheatsOpen || timersFrozen) return;
        if (!online) { togglePad(r, s); return; }
        submitAction({ type: "pick", r, s });
    }

    function listen() {
        if (!online) { playing ? stopSeq() : startSeq(); return; }
        if (!state || !state.seq.length || previewing || state.phase === "over") return;
        if (paused || helpOpen || cheatsOpen || timersFrozen) return;
        clearTimers();
        previewing = true;
        updateTurnUI();
        playSeq(() => { previewing = false; afterPreview(); });
    }

    function syncMuteBtn() {
        if (!muteBtn) return;
        const label = muteBtn.querySelector(".gui-btn-label");
        if (label) label.textContent = muted ? "Unmute" : "Mute";
        muteBtn.setAttribute("aria-label", muted ? "Unmute" : "Mute");
        muteBtn.setAttribute("aria-pressed", String(muted));
        const icon = muted ? "volumeX" : "volume1";
        if (icon !== muteIconState) {
            muteIconState = icon;
            swapIcon(muteBtn, icon);
        }
    }

    function handleClick(event) {
        const t = event.target;
        if (!t || !t.closest) return;
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-cheats]")) { if (!helpOpen && online) { cheatsOpen = !cheatsOpen; render(); } return; }
        if (t.closest("[data-cheat-close]")) { cheatsOpen = false; render(); return; }
        if (t.closest("[data-pause]")) { togglePause(); return; }
        if (t.closest("[data-resume]")) { togglePause(false); return; }
        if (t.closest("[data-restart]")) { restartGame(); return; }
        if (t.closest("[data-clear]")) { clearPattern(); return; }
        const bpmBtn = t.closest("[data-bpm]");
        if (bpmBtn) { setBpm(Number(bpmBtn.dataset.bpm) || 0); return; }
        if (t.closest("[data-listen]")) { listen(); return; }
        if (t.closest("[data-mute]")) { muted = !muted; syncMuteBtn(); return; }
        const sw = t.closest("[data-cheat]");
        if (sw) {
            const k = sw.dataset.cheat;
            cheats[k] = !cheats[k];
            render();
            return;
        }
        if (t.closest("[data-life]")) { submitAction({ type: "life" }); return; }
        if (helpOpen || cheatsOpen || paused || timersFrozen) return;
        actx();
        const cell = t.closest(".bm-cell");
        if (cell) {
            kbMode = false;
            tryPick(Number(cell.dataset.r), Number(cell.dataset.s));
        }
    }

    function handlePointer() {
        actx();
        if (kbMode) { kbMode = false; updateTurnUI(); }
    }

    function handleKey(e) {
        if (!root.isConnected) return;
        const tag = (e.target.tagName || "").toLowerCase();
        if (tag === "input" || tag === "textarea" || tag === "select") return;
        const ae = document.activeElement;
        if (ae && ae !== document.body && !root.contains(ae)) return;
        const code = e.code || "";
        /* priority: help -> cheats -> pause/escape -> restart -> game actions */
        if (code === "KeyH") { toggleHelp(); e.preventDefault(); return; }
        if (code === "KeyC") { if (!helpOpen && online) { cheatsOpen = !cheatsOpen; render(); } e.preventDefault(); return; }
        if (code === "KeyP" || e.key === "Escape") {
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) { cheatsOpen = false; render(); }
            else togglePause();
            e.preventDefault(); return;
        }
        if (code === "KeyR") {
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) { cheatsOpen = false; render(); }
            else restartGame();
            e.preventDefault(); return;
        }
        if (helpOpen || cheatsOpen || paused || timersFrozen) return;
        const k = e.key;
        if (k === "m" || k === "M") { muted = !muted; syncMuteBtn(); e.preventDefault(); return; }
        if (k === "l" || k === "L") { listen(); e.preventDefault(); return; }
        if (k >= "1" && k <= "8") {
            cursor.r = Number(k) - 1; kbMode = true; updateTurnUI(); e.preventDefault(); return;
        }
        const moves = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
        if (moves[k]) {
            cursor.r = clamp(cursor.r + moves[k][0], 0, ROWS - 1);
            cursor.s = clamp(cursor.s + moves[k][1], 0, STEPS - 1);
            kbMode = true; updateTurnUI(); e.preventDefault(); return;
        }
        if (k === " " || k === "Enter") {
            if (ae && ae.tagName === "BUTTON") return; // let native button activation work
            kbMode = true;
            actx();
            tryPick(cursor.r, cursor.s);
            updateTurnUI();
            e.preventDefault();
        }
    }

    root.addEventListener("click", handleClick);
    root.addEventListener("pointerdown", handlePointer);
    document.addEventListener("keydown", handleKey);

    /* ---------------- room wiring / local init ---------------- */
    const unsubs = [];
    const sub = (ret) => { if (typeof ret === "function") unsubs.push(ret); };

    if (online) {
        sub(room.onRoom((nextRoom) => { roomData = nextRoom; render(); }));
        if (room.isHost) {
            state = initState();
            publish();
            // Guest connection maps to whichever seat the shuffle gave them.
            sub(room.onAction((action) => applyAction(action, 1 - state.hostSeat)));
        } else {
            sub(room.onState((nextState) => { state = nextState; render(); }));
        }
    } else {
        state = initSoloState();
        render();
    }

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"beat-maker"));
            clearTimers();
            if (seqTimer) { clearInterval(seqTimer); seqTimer = null; }
            playing = false;
            root.removeEventListener("click", handleClick);
            root.removeEventListener("pointerdown", handlePointer);
            document.removeEventListener("keydown", handleKey);
            for (const u of unsubs) { try { u(); } catch (e) { } }
            try { if (AC) AC.close(); } catch (e) { }
            AC = null;
            root.replaceChildren();
        },
    };
}

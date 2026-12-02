/* ==== GAME: wordle.js ==== */

import { createGameShell } from "../JS/game-ui.js";

/* =============================================================
WORDLE RACE - tebak kata 5 huruf, adu cepat vs bot / pemain lain.
Kompatibel template baru: export META + mount(root, context).
Setelah mengubah file ini, jalankan: node tools/build-games-manifest.mjs
============================================================= */

export const META = {
    id: "wordle", // harus sama dengan nama file: wordle.js
    name: "Wordle",
    category: "words",
    catLabel: "Kata",
    desc: "Tebak kata 5 huruf dalam 6 kesempatan. Hijau = tepat, kuning = ada di posisi lain, abu = tidak ada.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="6" width="10" height="10" rx="2.5" fill="#16a34a" stroke="none"/><rect x="19" y="6" width="10" height="10" rx="2.5" fill="#d97706" stroke="none"/><rect x="32" y="6" width="10" height="10" rx="2.5" fill="#a8a29e" stroke="none"/><rect x="6" y="19" width="10" height="10" rx="2.5"/><rect x="19" y="19" width="10" height="10" rx="2.5" fill="#16a34a" stroke="none"/><rect x="32" y="19" width="10" height="10" rx="2.5"/><rect x="6" y="32" width="10" height="10" rx="2.5"/><rect x="19" y="32" width="10" height="10" rx="2.5"/><rect x="32" y="32" width="10" height="10" rx="2.5" fill="#d97706" stroke="none"/></svg>',
    bg: ["#d1fae5", "#6ee7b7"],
    bestKey: "wordleBest",
};

/* ---------- kamus: semua tebakan valid harus ada di sini ---------- */
const WORDS = `about above actor adopt after again agent agree alarm album
alert alike alive allow alone along angel anger angle ankle apple apply arena
argue arise array aside asset audio avoid awake award aware badge baker basic
basin batch beach beard beast begin being belly below bench berry birth black
blade blame blank blast blend bless blind block blood board boost booth bound
brain brake brand brass brave bread break breed brick bride brief bring brisk
broad brown brush build bunch burst cabin cable candy cargo carry catch cause
chain chair chalk charm chart chase cheap check cheek cheer chess chest chief
child chill choir chord civic civil claim clash clean clear clerk click cliff
climb cloak clock close cloth cloud coach coast color comet coral couch count
court cover crack craft crane crash cream creek crest crime crisp cross crowd
crown crush curve cycle daily dairy dance diary dirty drift drive eager eagle
earth eight enjoy equal error event every fancy feast fence field first flame
flash fleet floor fluid focus force forge fresh fruit funny ghost giant glass
globe grace grade grain grand grape grass great green greet group guard guess
guide happy heart heavy honey horse hotel house human humor index inner input
joint juice kneel label large laser later laugh layer learn lemon light limit
local lucky lunch magic major mango maple march match medal metal meter might
minor model money month moral motor mount mouse mouth music night noble north
novel nurse ocean offer often olive onion orbit order otter ounce outer paint
panda party peach pearl piano pizza place plain plant plate plaza point polar
pound power press price pride prime prize proud prove queen quick quiet radar
radio raise ranch range rapid reach ready refer relax reply rider right rival
river roast robot rocky`
    .split(/\s+/)
    .filter((w) => /^[a-z]{5}$/.test(w));

const LEN = 5;
const BASE_TRIES = 6;
const MAX_TRIES = 10; // batas atas setelah cheat tambah kesempatan

/* ---------- util murni (mudah diuji) ---------- */
/* Skor tebakan: "ok" hijau, "near" kuning, "no" abu.
   Dua lintasan agar huruf duplikat ditangani benar. */
function scoreGuess(g, answer) {
    const res = new Array(LEN).fill("no");
    const rest = {};
    for (let i = 0; i < LEN; i++) {
        if (g[i] === answer[i]) res[i] = "ok";
        else rest[answer[i]] = (rest[answer[i]] || 0) + 1;
    }
    for (let i = 0; i < LEN; i++) {
        if (res[i] !== "ok" && rest[g[i]] > 0) {
            res[i] = "near";
            rest[g[i]]--;
        }
    }
    return res;
}

/* Pilih kata acak yang berbeda dari ronde sebelumnya. */
function makeLevel(prevAnswer, rand) {
    const r = rand || Math.random;
    for (let attempt = 0; attempt < 80; attempt++) {
        const answer = WORDS[Math.floor(r() * WORDS.length)];
        if (answer !== prevAnswer) return { answer };
    }
    return { answer: WORDS[Math.floor(r() * WORDS.length)] };
}

function countVowels(w) {
    return (w.match(/[aeiou]/g) || []).length;
}

/* Petunjuk bertahap setelah tebakan salah: 2x = huruf awal + jumlah vokal,
   4x = tambahan huruf akhir. */
function hintText(answer, wrong) {
    const parts = [];
    if (wrong >= 2) {
        parts.push('Diawali huruf "' + answer[0].toUpperCase() + '"');
        parts.push(countVowels(answer) + " huruf vokal");
    }
    if (wrong >= 4) parts.push('Diakhiri huruf "' + answer[LEN - 1].toUpperCase() + '"');
    return parts.join(" - ");
}

/* =============================================================
   MOUNT - singleplayer Wordle.
   ============================================================= */
export function mount(root, context = {}) {
    const { onExit = () => { } } = context;
    let state = null;

    /* state lokal */
    let cur = "";
    let lastLevel = -1;
    let resultClosed = -1;
    let bestSaved = -1;
    let peeked = false;
    let deadMarked = false;
    let showHelp = true, showCheats = false, paused = false;

    /* Timer virtual: help/cheat/pause/result membekukan bot + pesan, lalu
       semua due time digeser sepanjang masa jeda agar tidak ada loncatan. */
    let timers = [], timerTick = null, frozenAt = 0;
    const virtualNow = () => frozenAt || Date.now();
    const uiLocked = () => showHelp || showCheats || paused || !resultOv.hidden;
    const frozen = () => uiLocked();

    function ensureTimer() {
        if (timerTick || frozen() || !timers.length) return;
        const next = Math.min.apply(null, timers.map((t) => t.due));
        timerTick = setTimeout(() => {
            timerTick = null;
            if (frozen()) return;
            const now = Date.now();
            const due = timers.filter((t) => t.due <= now);
            timers = timers.filter((t) => t.due > now);
            due.forEach((t) => t.fn());
            ensureTimer();
        }, Math.max(0, next - Date.now()));
    }
    function later(fn, ms) {
        const t = { fn, due: virtualNow() + ms };
        timers.push(t);
        ensureTimer();
        return t;
    }
    function cancelLater(t) {
        if (!t) return;
        timers = timers.filter((x) => x !== t);
        if (!timers.length && timerTick) { clearTimeout(timerTick); timerTick = null; }
    }
    function clearTimers() {
        if (timerTick) { clearTimeout(timerTick); timerTick = null; }
        timers = [];
    }
    function freezeTimers() {
        if (frozenAt) return;
        frozenAt = Date.now();
        if (timerTick) { clearTimeout(timerTick); timerTick = null; }
    }
    function thawTimers() {
        if (!frozenAt) return;
        const shift = Date.now() - frozenAt;
        frozenAt = 0;
        timers.forEach((t) => { t.due += shift; });
        ensureTimer();
    }
    function syncFreeze() { if (frozen()) freezeTimers(); else thawTimers(); }

    function readBest() {
        try {
            const v = parseInt(localStorage.getItem(META.bestKey), 10);
            return Number.isFinite(v) && v > 0 ? v : null;
        } catch (err) {
            return null;
        }
    }
    function saveBest(v) {
        try {
            localStorage.setItem(META.bestKey, String(v));
        } catch (err) {
            /* abaikan: storage mungkin diblokir */
        }
    }
    let best = readBest();

    /* "How to play" selalu tampil lebih dulu setiap kali masuk game. */

    /* ---------- shell (UI kit bersama) ---------- */
    const ui = createGameShell(root, {
      prefix: "wl",
      category: context.category || META.category,
      hud: {
        keys: { score: "try" },
        hiddenChips: ["time"],
      },
      info: [
        { raw: '<span class="gui-chip wl-status"><i class="wl-status-dot"></i><b data-hud="status">Siap</b></span>' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          const play = mk("div", { class: "wl-play" }, board);
          const main = mk("div", { class: "wl-main" }, play);
          const left = mk("div", { class: "wl-left" }, main);
          mk("div", { class: "wl-grid", "data-grid": "" }, left);
          mk("div", { class: "wl-msg", "data-msg": "", role: "status", "aria-live": "polite" }, left);
          const hintCard = mk("div", { class: "wl-hintcard", "data-hintcard": "", hidden: "" }, left);
          mk("div", { class: "wl-card-t", text: "Petunjuk" }, hintCard);
          mk("p", { class: "wl-hint", "data-hinttext": "" }, hintCard);
          mk("div", { class: "wl-pattern", "data-hintpattern": "", hidden: "" }, hintCard);
          const kbd = mk("div", { class: "wl-kb", "data-kb": "" }, play);
          for (let i = 0; i < 3; i++) mk("div", { class: "wl-krow", "data-krow": String(i) }, kbd);
          return {};
        },
      },
      overlays: {
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Aturan", items: [
              "Tebak kata bahasa Inggris 5 huruf yang tersembunyi. Kamu punya 6 kesempatan.",
              "Hijau = huruf dan posisi benar. Kuning = huruf ada tapi posisinya salah. Abu = huruf tidak ada di kata.",
              "Setelah 2 tebakan salah, petunjuk tentang kata muncul otomatis (huruf awal dan jumlah vokal; huruf akhir setelah 4 salah).",
              "Tombol Cheat membuka bantuan ekstra. Ronde yang memakai cheat tidak dicatat sebagai rekor.",
            ] },
            { title: "Contoh", paragraphs: [
              '<div class="wl-exrow"><span class="wl-ex ok">C</span><span class="wl-ex no">R</span><span class="wl-ex near">A</span><span class="wl-ex near">N</span><span class="wl-ex no">E</span></div>',
              "Contoh: jawaban CABIN, tebakan CRANE. C hijau (tepat), A dan N kuning (ada tapi pindah posisi), R dan E abu (tidak ada).",
            ] },
            { title: "Kontrol", paragraphs: [
              'Ketik huruf di keyboard fisik atau tap keyboard virtual. <span class="gui-kbd">Enter</span> = kirim, <span class="gui-kbd">Backspace</span> = hapus. Tombol ? atau <span class="gui-kbd">H</span> membuka panduan ini.',
            ] },
          ],
          note: "Tekan H untuk membuka panduan",
          primary: "Got it", primaryAction: "help-close",
        },
        cheats: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "cheats-close",
          paragraphs: [
            '<p class="wl-warn">Memakai cheat membuat ronde ini tidak dihitung untuk skor terbaik.</p>',
            '<div class="wl-peek" data-peek hidden></div>',
            '<div class="wl-pattern" data-cheatpattern></div>',
          ],
          toggles: [
            { key: "cheat", value: "peek", label: "Intip jawaban" },
            { key: "cheat", value: "dead", label: "Tandai huruf yang tidak ada" },
          ],
          cardActions: [
            { key: "cheat", value: "reveal", label: "Bocorkan 1 huruf pada posisinya" },
            { key: "cheat", value: "fill", label: "Isi jawaban ke baris aktif" },
            { key: "cheat", value: "tries", label: "Tambah 2 kesempatan" },
          ],
        },
        pause: {
          title: "Paused",
          primary: "Resume", primaryAction: "resume",
        },
        result: {
          title: '<span class="wl-res-title" data-res-title>Hasil</span>',
          body: '<p data-res-sub></p>',
          primary: "Ronde berikutnya", primaryAction: "restart",
          actions: [{ label: "Lihat papan", attrs: ' data-act="close-result"' }],
        },
      },
    });

    /* UI-kit alias: tombol standar & aksi cheat memakai atribut lama. */
    root.querySelectorAll("[data-ui-action]").forEach((b) => {
      const a = b.dataset.uiAction;
      if (a === "cheats") b.dataset.cheatbtn = "";
      else if (a === "pause") b.dataset.pausebtn = "";
      else if (a === "help-close") b.dataset.act = "close-help";
      else if (a === "cheats-close") b.dataset.act = "close-cheats";
      else if (a === "resume") b.dataset.act = "resume";
    });

    const $ = (s, r) => (r || root).querySelector(s);
    const scopeEl = ui.app;
    const statusEl = $('[data-hud="status"]');
    const gridEl = $("[data-grid]");
    const msgEl = $("[data-msg]");
    const hudLevel = $('[data-hud="level"]');
    const hudTry = $('[data-hud="try"]');
    const hintCard = $("[data-hintcard]");
    const hintTextEl = $("[data-hinttext]");
    const hintPattern = $("[data-hintpattern]");
    const cheatPattern = $("[data-cheatpattern]");
    const peekEl = $("[data-peek]");
    const helpOv = $('[data-ov="help"]');
    const cheatOv = $('[data-ov="cheats"]');
    const pauseOv = $('[data-ov="pause"]');
    const resultOv = $('[data-ov="result"]');
    const resTitle = $("[data-res-title]");
    const resSub = $("[data-res-sub]");

    /* ---------- keyboard virtual (mobile + klik mouse) ---------- */
    const KEYS = [
        "qwertyuiop".split(""),
        "asdfghjkl".split(""),
        ["enter"].concat("zxcvbnm".split("")).concat(["back"]),
    ];
    const keyEls = {};
    let tileEls = [];

    function buildKb() {
        KEYS.forEach((row, i) => {
            const rowEl = $('[data-krow="' + i + '"]');
            rowEl.innerHTML = "";
            row.forEach((k) => {
                const b = document.createElement("button");
                b.type = "button";
                b.className = "wl-key" + (k === "enter" || k === "back" ? " wide" : "");
                b.dataset.key = k;
                b.textContent = k === "enter" ? "ENTER" : k === "back" ? "HAPUS" : k.toUpperCase();
                b.setAttribute("aria-label", k === "back" ? "Hapus huruf" : k === "enter" ? "Kirim tebakan" : "Huruf " + k.toUpperCase());
                keyEls[k] = b;
                rowEl.appendChild(b);
            });
        });
    }

    function ensureBoard(n) {
        if (tileEls.length === n) return;
        gridEl.innerHTML = "";
        tileEls = [];
        for (let r = 0; r < n; r++) {
            const row = document.createElement("div");
            row.className = "wl-row";
            const tiles = [];
            for (let c = 0; c < LEN; c++) {
                const t = document.createElement("div");
                t.className = "wl-tile";
                row.appendChild(t);
                tiles.push(t);
            }
            gridEl.appendChild(row);
            tileEls.push(tiles);
        }
    }

    /* ---------- util UI ---------- */
    let msgTimer = null;
    function setMsg(text) {
        msgEl.textContent = text;
        cancelLater(msgTimer);
        msgTimer = text ? later(() => { msgEl.textContent = ""; }, 2600) : null;
    }

    function setStatus(text, thinking) {
        statusEl.textContent = text;
        scopeEl.dataset.thinking = thinking ? "1" : "0";
    }

    /* Overlay saling menekan; semua melewati render() + syncFreeze(). */
    function toggleHelp(on) {
        showHelp = typeof on === "boolean" ? on : !showHelp;
        if (showHelp) { showCheats = false; paused = false; }
        syncFreeze(); render();
    }
    function toggleCheats(on) {
        showCheats = typeof on === "boolean" ? on : !showCheats;
        if (showCheats) { showHelp = false; paused = false; }
        syncFreeze(); render();
    }
    function setPaused(on) {
        paused = typeof on === "boolean" ? on : !paused;
        if (paused) { showHelp = false; showCheats = false; }
        syncFreeze(); render();
    }
    function doRestart() {
        resultClosed = -1;
        showCheats = false;
        paused = false;
        cur = "";
        state = createRound(state ? state.level + 1 : 1, state ? state.answer : null);
        render();
    }

    function shake() {
        const row = tileEls[state.rows.length];
        if (!row) return;
        row.forEach((t) => {
            t.classList.remove("wl-shake");
            void t.offsetWidth;
            t.classList.add("wl-shake");
        });
    }

    function patternHtml(reveals, answer) {
        let h = "";
        for (let i = 0; i < LEN; i++) {
            const on = reveals.indexOf(i) >= 0;
            h += '<span class="wl-pc' + (on ? " on" : "") + '">' + (on ? answer[i].toUpperCase() : "-") + "</span>";
        }
        return h;
    }

    /* ---------- state & aksi (pola template) ---------- */
    function createRound(level, prevAnswer) {
        const lv = makeLevel(prevAnswer);
        return {
            level,
            answer: lv.answer,
            rows: [],
            tries: BASE_TRIES,
            reveals: [],
            cheated: false,
            status: "playing", // playing | won | lost
        };
    }

    function render() {
        if (!state) return;
        const playing = state.status === "playing";
        const uiFrozen = uiLocked();
        const myRows = state.rows;
        const myTries = state.tries;

        if (state.level !== lastLevel) {
            lastLevel = state.level;
            cur = "";
            peeked = false;
            deadMarked = false;
            setMsg("Ronde " + state.level + ": tebak kata 5 huruf.");
        }

        ensureBoard(myTries);
        for (let r = 0; r < myTries; r++) {
            const done = r < myRows.length;
            const word = done ? myRows[r].word : r === myRows.length ? cur : "";
            for (let c = 0; c < LEN; c++) {
                const t = tileEls[r][c];
                t.textContent = word[c] ? word[c].toUpperCase() : "";
                t.className = "wl-tile" + (word[c] ? " fill" : "") + (done ? " " + myRows[r].score[c] : "");
            }
        }

        const keyState = {};
        myRows.forEach((row) => {
            row.word.split("").forEach((ch, i) => {
                const s = row.score[i];
                const prev = keyState[ch];
                if (s === "ok" || (s === "near" && prev !== "ok") || (s === "no" && !prev)) keyState[ch] = s;
            });
        });
        Object.keys(keyEls).forEach((k) => {
            keyEls[k].disabled = Boolean(uiFrozen || !playing);
            if (k === "enter" || k === "back") return;
            let cls = "wl-key";
            const s = keyState[k];
            if (s) cls += " " + s;
            else if (deadMarked && state.answer.indexOf(k) < 0) cls += " no";
            keyEls[k].className = cls;
        });

        hudLevel.textContent = state.level;
        hudTry.textContent = (playing ? Math.min(myRows.length + 1, myTries) : myRows.length) + "/" + myTries;
        ui.setChip("best", best ? best + " tebakan" : "-");
        ui.setButton("cheats", {
            active: state.cheated,
            label: state.cheated ? "Cheat aktif" : "Cheat",
        });
        ui.setButton("pause", {
            label: paused ? "Lanjut" : "Jeda",
            icon: paused ? "play" : "pause",
        });

        const wrong = myRows.length;
        const showHint = playing && wrong >= 2;
        const hasReveal = state.reveals.length > 0;
        hintCard.hidden = !showHint && !hasReveal;
        hintTextEl.hidden = !showHint;
        hintTextEl.textContent = showHint ? hintText(state.answer, wrong) : "";
        hintPattern.hidden = !hasReveal;
        hintPattern.innerHTML = patternHtml(state.reveals, state.answer);
        cheatPattern.innerHTML = patternHtml(state.reveals, state.answer);
        peekEl.hidden = !peeked;
        peekEl.textContent = peeked ? state.answer.toUpperCase() : "";

        if (!playing) {
            setStatus(state.status === "won" ? "Menang" : "Kalah", false);
            if (state.status === "won" && !state.cheated && bestSaved !== state.level) {
                bestSaved = state.level;
                const used = myRows.length;
                if (!best || used < best) {
                    best = used;
                    saveBest(best);
                    ui.setChip("best", best + " tebakan");
                }
            }
            if (resultClosed !== state.level) {
                const ans = state.answer.toUpperCase();
                if (state.status === "won") {
                    resTitle.textContent = "Kamu menang!";
                    resTitle.className = "wl-res-title win";
                    resSub.textContent = "Kata " + ans + " ditemukan dalam " + myRows.length + " tebakan." + (state.cheated ? " Ronde ini memakai cheat, jadi tidak dicatat sebagai rekor." : "");
                } else {
                    resTitle.textContent = "Belum berhasil";
                    resTitle.className = "wl-res-title lose";
                    resSub.textContent = "Kesempatan habis. Jawabannya: " + ans + ". Coba lagi di ronde berikutnya.";
                }
            }
        } else {
            setStatus("Giliranmu", false);
        }

        renderOverlays();
    }

    /* Overlay saling menimpa: help > pause > cheats > result. Semua panel
       membekukan bot & timer, dan help selalu menang jika dibuka. */
    function renderOverlays() {
        const resultVisible = Boolean(state && state.status !== "playing" && resultClosed !== state.level);
        resultOv.hidden = !resultVisible || showHelp || showCheats || paused;
        helpOv.hidden = !showHelp;
        pauseOv.hidden = !paused || showHelp || showCheats;
        cheatOv.hidden = !showCheats || showHelp || paused;
        syncFreeze();
    }



    /* ---------- input ---------- */
    function press(k) {
        if (!state || state.status !== "playing" || uiLocked()) return;
        if (k === "enter") {
            if (state.rows.length >= state.tries) { setMsg("Kesempatanmu sudah habis."); return; }
            if (cur.length < LEN) { setMsg("Kurang " + (LEN - cur.length) + " huruf lagi."); shake(); return; }
            if (WORDS.indexOf(cur) < 0) { setMsg("Kata tidak ada di kamus."); shake(); return; }
            const w = cur;
            cur = "";
            setMsg("");
            state.rows.push({ word: w, score: scoreGuess(w, state.answer) });
            if (w === state.answer) state.status = "won";
            else if (state.rows.length >= state.tries) state.status = "lost";
            render();
            return;
        }
        if (k === "back") {
            cur = cur.slice(0, -1);
            render();
            return;
        }
        if (/^[a-z]$/.test(k) && cur.length < LEN) {
            cur += k;
            render();
            const row = tileEls[state.rows.length];
            const t = row && row[cur.length - 1];
            if (t) {
                t.classList.remove("wl-pop");
                void t.offsetWidth;
                t.classList.add("wl-pop");
            }
        }
    }

    function doCheat(kind) {
        if (!state) return;
        const playing = state.status === "playing";
        if (kind === "peek") {
            peeked = !peeked;
            if (peeked && playing) state.cheated = true;
            render();
            return;
        }
        if (!playing) { setMsg("Cheat hanya aktif selama ronde berjalan."); return; }
        state.cheated = true;
        if (kind === "dead") {
            deadMarked = true;
            render();
            setMsg("Huruf yang tidak ada ditandai di keyboard.");
            return;
        }
        if (kind === "fill") {
            if (state.rows.length >= state.tries) { setMsg("Kesempatan sudah habis."); return; }
            cur = state.answer;
            render();
            setMsg("Jawaban diisi ke baris aktif - tekan ENTER.");
            return;
        }
        if (kind === "reveal") {
            const left = [];
            for (let i = 0; i < LEN; i++) if (state.reveals.indexOf(i) < 0) left.push(i);
            if (left.length) {
                state.reveals.push(left[Math.floor(Math.random() * left.length)]);
            }
            render();
            return;
        }
        if (kind === "tries") {
            state.tries = Math.min(MAX_TRIES, state.tries + 2);
            render();
        }
    }

    /* ---------- event: mouse / touch (delegasi klik) ---------- */
    function handleClick(event) {
        const t = event.target;
        if (!t || !t.closest) return;
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-help]") || t.closest("[data-act='help']")) { toggleHelp(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-cheats]") || t.closest("[data-act='cheats']")) { toggleCheats(); return; }
        if (t.closest("[data-pause]")) { setPaused(); return; }
        if (t.closest("[data-restart]")) { doRestart(); return; }
        const key = t.closest("[data-key]");
        if (key) { press(key.dataset.key); return; }
        const cheat = t.closest("[data-cheat]");
        if (cheat) { doCheat(cheat.dataset.cheat); return; }
        const act = t.closest("[data-act]");
        if (act) {
            const a = act.dataset.act;
            if (a === "close-help") toggleHelp(false);
            else if (a === "close-cheats") toggleCheats(false);
            else if (a === "resume") setPaused(false);
            else if (a === "close-result") { resultClosed = state ? state.level : -1; render(); }
            else if (a === "restart") doRestart();
            return;
        }
        if (t === helpOv) { toggleHelp(false); return; } // klik area luar kartu
        if (t === cheatOv) { toggleCheats(false); return; }
        if (t === pauseOv) { setPaused(false); return; }
    }

    /* ---------- event: keyboard fisik (desktop) ---------- */
    function onKey(e) {
        if (!root.isConnected) return;
        const tgt = e.target;
        if (tgt && tgt.closest && tgt.closest("input, textarea, select, [contenteditable]")) return;
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        if ((e.key === "Enter" || e.key === " ") && tgt && tgt.closest && tgt.closest("button")) return;
        const k = e.key, c = e.code;
        /* Huruf adalah input tebakan; Shift mengubah H/C/P/R jadi pintasan HUD. */
        const typing = Boolean(state && state.status === "playing" && !uiLocked());
        const shortcut = () => e.shiftKey || !typing;

        /* prioritas: help → cheats → pause/Escape → restart → aksi game */
        if (c === "KeyH" && shortcut()) { toggleHelp(); e.preventDefault(); return; }
        if (k === "?") { toggleHelp(); e.preventDefault(); return; }
        if (c === "KeyC" && shortcut()) { toggleCheats(); e.preventDefault(); return; }
        if (c === "KeyP" || k === "Escape") {
            if (showHelp) toggleHelp(false);
            else if (showCheats) toggleCheats(false);
            else if (paused) setPaused(false);
            else if (c === "KeyP") setPaused(true);
            else if (!resultOv.hidden) { resultClosed = state ? state.level : -1; render(); }
            e.preventDefault(); return;
        }
        if (c === "KeyR" && shortcut()) { doRestart(); e.preventDefault(); return; }
        if (uiLocked()) {
            if (k === "Enter") {
                if (showHelp) toggleHelp(false);
                else if (showCheats) toggleCheats(false);
                else if (paused) setPaused(false);
                else if (!resultOv.hidden) doRestart();
                e.preventDefault();
            }
            return;
        }
        if (!state) return;
        if (k === "Enter") { e.preventDefault(); press("enter"); }
        else if (k === "Backspace") { e.preventDefault(); press("back"); }
        else if (/^[a-zA-Z]$/.test(k)) press(k.toLowerCase());
    }

    /* ---------- init ---------- */
    buildKb();
    root.addEventListener("click", handleClick);
    document.addEventListener("keydown", onKey);

    state = createRound(1, null);
    render(); // showHelp true -> modal How to play muncul terlebih dahulu

    return {
        destroy() {
            root.removeEventListener("click", handleClick);
            document.removeEventListener("keydown", onKey);
            clearTimers();
            msgTimer = null;
            root.replaceChildren();
        },
    };
}
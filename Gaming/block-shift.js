/*
  Block Shift — puzzle geser blok (vs Bot / multiplayer room).
  - Simpan sebagai JS/games/block-shift.js (id harus sama dengan nama file).
  - Jalankan: node tools/build-games-manifest.mjs
*/

import { iconSVG } from "../JS/icons.js";
import { createGameShell } from "../JS/game-ui.js";

export const META = {
  id: "block-shift",
  name: "Block Shift",
  category: "puzzle",
  catLabel: "Puzzle",
  desc: "Geser blok ke ruang kosong sampai polanya sama dengan target, lebih cepat dari lawan.",
  art: '<svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg"><rect x="6" y="6" width="16" height="16" rx="4" fill="#fff"/><rect x="26" y="6" width="16" height="16" rx="4" fill="#fff" fill-opacity=".55"/><rect x="6" y="26" width="16" height="16" rx="4" fill="#fff" fill-opacity=".55"/><rect x="26" y="26" width="16" height="16" rx="4" stroke="#fff" stroke-width="2" stroke-dasharray="3 3"/></svg>',
  bg: ["#5eead4", "#0d9488"],
  bestKey: "blockShiftBest",
};

/* ---------- Data & helper murni ---------- */

// '.' = kosong, '#' = dinding, A-E = warna blok
const COLORS = {
  A: { c: "#e07a4f", g: "●" },
  B: { c: "#3f95a1", g: "▲" },
  C: { c: "#d9b448", g: "■" },
  D: { c: "#8f7fc7", g: "◆" },
  E: { c: "#5fa873", g: "★" },
};
const KEYS = "ABCDE";
const LEVELS = {
  easy: { label: "Mudah", n: 3, walls: 0, colors: 3, scr: 14, slip: 0.35 },
  normal: { label: "Sedang", n: 4, walls: 1, colors: 4, scr: 30, slip: 0.2 },
  hard: { label: "Sulit", n: 5, walls: 3, colors: 5, scr: 50, slip: 0.08 },
};

const isBlock = (ch) => Object.prototype.hasOwnProperty.call(COLORS, ch);
const rand = (n) => Math.floor(Math.random() * n);
const pick = (a) => a[rand(a.length)];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) { const j = rand(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
function nbrs(i, n) {
  const r = (i / n) | 0, c = i % n, o = [];
  if (r > 0) o.push(i - n);
  if (r < n - 1) o.push(i + n);
  if (c > 0) o.push(i - 1);
  if (c < n - 1) o.push(i + 1);
  return o;
}
function legal(b, n) {
  const m = [];
  for (let i = 0; i < b.length; i++) if (isBlock(b[i])) for (const j of nbrs(i, n)) if (b[j] === ".") m.push([i, j]);
  return m;
}
function swap(b, i, j) { const a = b.split(""); [a[i], a[j]] = [a[j], a[i]]; return a.join(""); }
function wrongCount(b, t) {
  let k = 0;
  for (let i = 0; i < b.length; i++) if (isBlock(b[i]) && b[i] !== t[i]) k++;
  return k;
}

/* Level acak yang pasti bisa diselesaikan: mulai dari pola target,
   lalu acak dengan langkah legal (semua langkah bisa dibalik). */
function generate(cfg) {
  const n = cfg.n, N = n * n;
  let res = null;
  for (let tries = 0; tries < 200; tries++) {
    const idx = shuffle([...Array(N).keys()]);
    const cells = Array(N).fill(".");
    for (let k = 0; k < cfg.walls; k++) cells[idx[k]] = "#";
    idx.slice(cfg.walls + 2).forEach((c, k) => { cells[c] = KEYS[k % cfg.colors]; }); // 2 ruang kosong
    const target = cells.join("");
    let b = target, last = null;
    const st = [];
    for (let s = 0; s < cfg.scr; s++) {
      const mv = legal(b, n).filter((m) => !(last && m[0] === last[1] && m[1] === last[0]));
      if (!mv.length) break;
      const m = pick(mv);
      b = swap(b, m[0], m[1]);
      last = m;
      const top = st[st.length - 1];
      if (top && top[0] === m[1] && top[1] === m[0]) st.pop(); else st.push(m);
    }
    // path = langkah penyelesaian (kebalikan dari acakan)
    res = { target, start: b, path: st.reverse().map(([a, c]) => [c, a]) };
    if (wrongCount(b, target) >= Math.max(3, n)) break;
  }
  return res;
}

// Jaga jalur solusi tetap valid: langkah sesuai jalur -> dihapus, selain itu -> tambahkan langkah pembatal.
function trackPath(path, from, to) {
  const p = path[0];
  if (p && p[0] === from && p[1] === to) path.shift(); else path.unshift([to, from]);
}

/* ---------- Game ---------- */

export function mount(root, context = {}) {
  const { mode = "ai", room = null, playerName = "Player", onExit = () => { } , category = META.category} = context;
  const online = mode === "room" && Boolean(room);
  const playerIndex = online && !room.isHost ? 1 : 0;
  let roomData = room?.room || null;
  let state = null;
  let destroyed = false;

  const ui = { diff: "normal", sel: 0, round: 0, cheatOn: false, cheated: false, saved: 0 };
  const cheats = { hint: false, wrong: false, ghost: false, freeze: false };
  let myPath = [], botPath = [], history = [], botTimer = null;

  /* UI-only modal flags + clock (no engine state touched) */
  let helpOpen = false, cheatsOpen = false, paused = false;
  let clockAt = Date.now(), freezeAt = 0, tickTimer = null;
  const isFrozen = () => paused || helpOpen || cheatsOpen;
  const fmt = (ms) => {
    const s = Math.max(0, Math.floor(ms / 1000));
    return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
  };

  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* abaikan */ } },
  };
  const best = store.get(META.bestKey, {});
  const kitUI = createGameShell(root, {
    prefix: "bs",
    boardClass: "bs-board",
    category: context.category || META.category,
    hud: { keys: { level: "level", score: "you", best: "best", time: "time" }, },
    info: [
    { raw: "<span class=\"bs-chip gui-chip\"><i class=\"bs-dot foe\"></i><span data-hud=\"foe-name\">Bot</span> <b data-hud=\"foe\">0/0</b></span>" },
    { raw: "<span class=\"bs-chip gui-chip\">WRONG <b data-hud=\"wrong\">0</b></span>" },
    { raw: "<span class=\"bs-chip gui-chip\">MOVABLE <b data-hud=\"movable\">0</b></span>" },
    { raw: "<span class=\"bs-chip bs-chip-note gui-chip\" data-hud=\"note\"></span>" }
    ],
    controls: [
    { label: "${Object.entries(LEVELS).map(([k, v]) => `<option value=\"${k}\"${k ===", attrs: "data-diff=\"\" data-host-only=\"\"" }
    ],
    board: {
      type: "builder",
      build(board, { mk }) {
        board.insertAdjacentHTML("beforeend", "<div class=\"bs-stage\" data-stage=\"\"></div>");
      },
    },
    overlays: {
      help: {
        title: "How to play",
        closeLabel: "Close", closeAction: "help-close",
        sections: [
      { title: "Controls", items: ["<span class=\"gui-kbd\">Klik</span> blok untuk menggesernya; klik kotak tujuan bila ada beberapa pilihan.","<span class=\"gui-kbd\">Panah</span> / <span class=\"gui-kbd\">WASD</span> menggeser blok terpilih atau memindahkan pilihan.","<span class=\"gui-kbd\">H</span> help · <span class=\"gui-kbd\">C</span> cheats · <span class=\"gui-kbd\">P</span> pause · <span class=\"gui-kbd\">R</span> restart","Di mobile, pakai tombol panah virtual di bawah papan."], paragraphs: [] },
      { title: "Hindari buntu", items: ["Jangan biarkan ruang kosong terkurung dinding atau sudut.","Blok berbingkai putih masih bisa digeser; bila tersisa 1, langkahmu hampir habis."], paragraphs: [] },
      { title: "Rules", items: ["Susun blok persis seperti <b>Target pola</b> lebih dulu dari lawan.","Satu langkah = geser satu blok ke kotak kosong bersebelahan. Dinding tidak bisa digeser.","Ada batas langkah; jika habis, pemenangnya yang blok salahnya paling sedikit.","Lawan Bot: siapa duluan diundi. Multiplayer: posisi P1/P2 diundi, P1 jalan lebih dulu."], paragraphs: [] }
        ],
        note: "Press H to reopen this guide",
        primary: "Got it", primaryAction: "help-close",
      },
      cheat: {
        title: "Cheats",
        closeLabel: "Close", closeAction: "cheat-close",
        body: "<div ><button class=\"gui-btn\" type=\"button\" data-cheats-close=\"\" aria-label=\"Close\">${iconSVG(\"x\", { size: 14 })}</button></div> <div data-cheat-grid=\"\"></div> <div ><span >Hanya mode vs Bot · rekor tidak dicatat setelah memakai cheat</span><button class=\"gui-btn\" type=\"button\" data-cheats-close=\"\">Done</button></div>",
      },
      pause: {
        title: "Paused",
        primary: "Resume", primaryAction: "resume",
      },
    over: {
      title: "<span data-out=\"title\">—</span>",
      body: "<div ></div> <div class=\"bs-stats\"> <div class=\"bs-stat\"><u>Langkah</u><b data-out=\"moves\">0/0</b></div> <div class=\"bs-stat\"><u>Salah</u><b data-out=\"wrong\">0</b></div> <div class=\"bs-stat\"><u>Terbaik</u><b data-out=\"best\">—</b></div> <div class=\"bs-stat\"><u>Waktu</u><b data-out=\"time\">0:00</b></div> </div> <div > <span data-out=\"wait\" hidden=\"\">Menunggu host…</span> <button class=\"gui-btn\" type=\"button\" data-new=\"\" data-host-only=\"\">Level baru</button> </div>",
    }
    },
  pad: {
    build(padEl, { mk }) {
      padEl.setAttribute("data-pad", ""); padEl.setAttribute("aria-label", "Kontrol virtual");
      padEl.insertAdjacentHTML("beforeend", "<button class=\"bs-btn bs-key\" type=\"button\" data-dir=\"-1,0\" style=\"grid-column:2\" aria-label=\"Atas\">▲</button>\n        <button class=\"bs-btn bs-key\" type=\"button\" data-dir=\"0,-1\" style=\"grid-column:1;grid-row:2\" aria-label=\"Kiri\">◀</button>\n        <button class=\"bs-btn bs-key\" type=\"button\" data-dir=\"1,0\" style=\"grid-column:2;grid-row:2\" aria-label=\"Bawah\">▼</button>\n        <button class=\"bs-btn bs-key\" type=\"button\" data-dir=\"0,1\" style=\"grid-column:3;grid-row:2\" aria-label=\"Kanan\">▶</button>");
    },
  },
  });

  if (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) kitUI.app.classList.add("touch");
  root.querySelectorAll("[data-ui-action]").forEach((b) => {
    const a = b.dataset.uiAction;
    b.dataset.act = a;
    if (a === "pause") { b.dataset.pauseBtn = ""; b.dataset.pauseBtn2 = ""; }
    if (a === "restart") { b.dataset.restartBtn = ""; b.dataset.restartHud = ""; }
    if (a === "cheats") b.dataset.cheatOpen = "";
  });
  (() => {
    const pb = root.querySelector('[data-ui-action="pause"]');
    if (pb && !root.querySelector('[data-pause-icon]')) {
      const w = document.createElement("span"); w.setAttribute("data-pause-icon", "");
      const svgEl = pb.querySelector("svg"); if (svgEl) w.appendChild(svgEl);
      pb.prepend(w);
    }
  })();
  root.querySelectorAll(".gui-hud .gui-btn-label").forEach((s) => s.classList.add("bs-btn-label"));


  root.querySelectorAll("[data-host-only]").forEach((el) => { el.hidden = online && !room.isHost; });
  root.querySelectorAll("[data-ai-only]").forEach((el) => { el.hidden = online; });

  const $ = (s) => root.querySelector(s);
  const stage = $("[data-stage]");
  const cheatsGrid = $("[data-cheat-grid]");
  const hud = {
    level: $('[data-hud="level"]'), you: $('[data-hud="you"]'), foe: $('[data-hud="foe"]'),
    foeName: $('[data-hud="foe-name"]'), wrong: $('[data-hud="wrong"]'),
    movable: $('[data-hud="movable"]'), best: $('[data-hud="best"]'), time: $('[data-hud="time"]'),
    note: $('[data-hud="note"]'),
  };
  const out = {
    title: $('[data-out="title"]'), moves: $('[data-out="moves"]'), wrong: $('[data-out="wrong"]'),
    best: $('[data-out="best"]'), time: $('[data-out="time"]'), wait: $('[data-out="wait"]'),
  };
  const ov = { over: $('[data-ov="over"]'), pause: $('[data-ov="pause"]'), cheat: $('[data-ov="cheat"]'), help: $('[data-ov="help"]') };
  const cheatsBtn = $("[data-cheats]");
  const pauseBtn = $("[data-pause]");
  if (online) { cheatsBtn.hidden = true; pauseBtn.hidden = true; }

  /* ----- state ----- */

  const mySeat = () => (!online || room.isHost ? state.hostSeat : 1 - state.hostSeat);
  const canAct = () => Boolean(state) && state.winner < 0 && state.turn === mySeat();

  function newState(diff) {
    const cfg = LEVELS[diff] || LEVELS.normal;
    const g = generate(cfg);
    myPath = g.path.map((m) => m.slice());
    botPath = g.path.map((m) => m.slice());
    history = [];
    Object.keys(cheats).forEach((k) => { cheats[k] = false; });
    ui.cheated = false;
    const limit = cfg.scr * 2 + 10;
    const hostSeat = online ? rand(2) : 0;       // multiplayer: posisi P1/P2 diundi
    const turn = online ? 0 : rand(2);           // vs Bot: siapa jalan duluan diundi
    const note = online ? "" : turn === 0 ? "Undian: kamu jalan lebih dulu." : "Undian: Bot jalan lebih dulu.";
    return {
      diff, n: cfg.n, target: g.target, boards: [g.start, g.start], moves: [0, 0],
      limits: [limit, limit], turn, winner: -1, hostSeat, round: (state?.round || 0) + 1, last: [-1, -1], note,
    };
  }

  const can = (s) => state.moves[s] < state.limits[s] && legal(state.boards[s], state.n).length > 0;

  function advance(just) {
    const other = 1 - just;
    if (!can(just) && !can(other)) {
      const a = wrongCount(state.boards[0], state.target), c = wrongCount(state.boards[1], state.target);
      state.winner = a === c ? 2 : a < c ? 0 : 1;
      state.note = "Batas langkah habis. Pemenang ditentukan dari jumlah blok yang paling benar.";
      return;
    }
    let next = can(other) ? other : just;
    if (!online && cheats.freeze && next === 1 && can(0)) {
      next = 0;
      state.note = "Bot dibekukan. Giliranmu lagi.";
    } else if (next === just) {
      state.note = `P${other + 1} tidak bisa melangkah. Giliran dilewati.`;
    }
    state.turn = next;
  }

  function applyAction(action, actor) {
    if (!state || !action) return;
    if (action.type === "new") {
      if (online && actor !== 0) return;
      clearTimeout(botTimer);
      botTimer = null;
      clockAt = freezeAt || Date.now();
      state = newState(LEVELS[action.diff] ? action.diff : state.diff);
      publish();
      scheduleBot();
      return;
    }
    if (action.type !== "move" || state.winner >= 0) return;
    const seat = actor === 0 ? state.hostSeat : 1 - state.hostSeat;
    if (seat !== state.turn) return;
    const { from, to } = action, b = state.boards[seat], n = state.n;
    if (!Number.isInteger(from) || !Number.isInteger(to) || !isBlock(b[from]) || b[to] !== "." || !nbrs(from, n).includes(to)) return;
    if (!online) {
      if (seat === 0) history.push({ b, p: myPath.map((m) => m.slice()) });
      trackPath(seat === 0 ? myPath : botPath, from, to);
    }
    const nb = swap(b, from, to);
    state.boards[seat] = nb;
    state.moves[seat]++;
    state.last[seat] = to;
    state.note = "";
    if (nb === state.target) state.winner = seat; else advance(seat);
    publish();
    scheduleBot();
  }

  function publish() {
    render();
    // Hanya host yang menulis state kanonik ke Firebase.
    if (online && room.isHost) room.publishState(state).catch(console.warn);
  }

  function submitAction(action) {
    if (online && !room.isHost) {
      room.sendAction(action).catch(console.warn);
      return;
    }
    applyAction(action, playerIndex);
  }

  /* ----- bot (mode vs Bot) ----- */

  function scheduleBot() {
    if (online || !state || state.winner >= 0 || state.turn !== 1 || isFrozen()) return;
    clearTimeout(botTimer);
    botTimer = setTimeout(botMove, 650 + Math.random() * 500);
  }

  function botMove() {
    if (isFrozen() || !state || state.winner >= 0 || state.turn !== 1) return;
    const b = state.boards[1], mv = legal(b, state.n);
    if (!mv.length) return;
    const p = botPath[0];
    const ok = p && isBlock(b[p[0]]) && b[p[1]] === ".";
    const m = !ok || Math.random() < LEVELS[state.diff].slip ? pick(mv) : p; // sesekali salah langkah
    applyAction({ type: "move", from: m[0], to: m[1] }, 1);
  }

  /* ----- kontrol pemain ----- */

  function step(dr, dc) {
    if (!state || isFrozen()) return;
    const n = state.n, r = ((ui.sel / n) | 0) + dr, c = (ui.sel % n) + dc;
    if (r < 0 || c < 0 || r >= n || c >= n) return;
    const t = r * n + c, b = state.boards[mySeat()];
    if (isBlock(b[ui.sel]) && b[t] === "." && canAct()) {
      const from = ui.sel;
      ui.sel = t;
      submitAction({ type: "move", from, to: t });
      return;
    }
    ui.sel = t;
    render();
  }

  function pickCell(i) {
    if (!state || isFrozen()) return;
    const n = state.n, b = state.boards[mySeat()], ch = b[i];
    if (isBlock(ch)) {
      ui.sel = i;
      const em = nbrs(i, n).filter((j) => b[j] === ".");
      if (em.length === 1 && canAct()) {
        ui.sel = em[0];
        submitAction({ type: "move", from: i, to: em[0] });
        return;
      }
    } else if (ch === "." && isBlock(b[ui.sel]) && nbrs(ui.sel, n).includes(i) && canAct()) {
      const from = ui.sel;
      ui.sel = i;
      submitAction({ type: "move", from, to: i });
      return;
    } else {
      ui.sel = i;
    }
    render();
  }

  /* ----- cheat (hanya mode vs Bot) ----- */

  function hintMove() {
    if (online || !state || state.winner >= 0) return null;
    const m = myPath[0], b = state.boards[0];
    return m && isBlock(b[m[0]]) && b[m[1]] === "." ? m : null;
  }

  function cheat(name) {
    if (online || !state) return;
    ui.cheated = true;
    if (name === "hint") cheats.hint = !cheats.hint;
    else if (name === "wrong") cheats.wrong = !cheats.wrong;
    else if (name === "ghost") cheats.ghost = !cheats.ghost;
    else if (name === "freeze") cheats.freeze = !cheats.freeze;
    else if (name === "auto") {
      const h = hintMove();
      if (h && canAct()) { ui.sel = h[1]; submitAction({ type: "move", from: h[0], to: h[1] }); return; }
    } else if (name === "undo") undoMove();
    else if (name === "limit") state.limits[0] += 15;
    else if (name === "solve" && state.winner < 0) { state.boards[0] = state.target; state.winner = 0; }
    render();
  }

  function undoMove() {
    if (online || !state || state.winner >= 0 || state.turn !== 0 || !history.length) return;
    const h = history.pop();
    state.boards[0] = h.b;
    myPath = h.p;
    state.moves[0]--;
    state.last[0] = -1;
  }

  /* ----- render ----- */

  function miniHTML(b, n) {
    return `<div class="bs-mini-grid" style="--n:${n}">${[...b].map((ch) =>
      isBlock(ch) ? `<i class="b" style="background:${COLORS[ch].c}"></i>` : ch === "#" ? '<i class="w"></i>' : "<i></i>").join("")}</div>`;
  }

  function renderCheats() {
    const on = (v) => (v ? "ON" : "OFF");
    cheatsGrid.innerHTML = `
      <button class="bs-btn" type="button" data-cheat="hint"><span>Petunjuk langkah</span><b>${on(cheats.hint)}</b></button>
      <button class="bs-btn" type="button" data-cheat="auto"><span>Jalankan langkah terbaik</span><b>1×</b></button>
      <button class="bs-btn" type="button" data-cheat="undo"><span>Urungkan langkah (Z)</span><b>${history.length}</b></button>
      <button class="bs-btn" type="button" data-cheat="wrong"><span>Tandai blok salah</span><b>${on(cheats.wrong)}</b></button>
      <button class="bs-btn" type="button" data-cheat="ghost"><span>Tampilkan target di papan</span><b>${on(cheats.ghost)}</b></button>
      <button class="bs-btn" type="button" data-cheat="freeze"><span>Bekukan Bot</span><b>${on(cheats.freeze)}</b></button>
      <button class="bs-btn" type="button" data-cheat="limit"><span>Tambah batas langkah</span><b>+15</b></button>
      <button class="bs-btn" type="button" data-cheat="solve"><span>Selesaikan sekarang</span><b>✓</b></button>`;
  }

  function syncOverlays() {
    const over = Boolean(state && state.winner >= 0);
    ov.over.hidden = !over || helpOpen || cheatsOpen || paused;
    ov.pause.hidden = !paused || helpOpen || cheatsOpen || over || online;
    ov.cheat.hidden = !cheatsOpen || helpOpen || paused || online;
    ov.help.hidden = !helpOpen;
    const active = Object.keys(cheats).filter((k) => cheats[k]).length;
    if (cheatsBtn) {
      cheatsBtn.classList.toggle("on", cheatsOpen || active > 0);
      const label = cheatsBtn.querySelector(".bs-btn-label");
      if (label) label.textContent = active > 0 ? `Cheats ${active}` : "Cheats";
    }
    if (pauseBtn) {
      const label = pauseBtn.querySelector(".bs-btn-label");
      if (label) label.textContent = paused ? "Resume" : "Pause";
      pauseBtn.setAttribute("aria-label", paused ? "Resume" : "Pause");
      pauseBtn.title = paused ? "Resume (P)" : "Pause (P)";
      pauseBtn.disabled = online;
    }
  }

  function render() {
    if (destroyed) return;
    if (!state) {
      hud.level.textContent = "—";
      hud.note.textContent = "Menunggu host…";
      stage.innerHTML = '<p class="bs-wait">Menunggu host menyiapkan level…</p>';
      syncOverlays();
      return;
    }
    const me = mySeat(), opp = 1 - me, n = state.n, b = state.boards[me], t = state.target;
    const over = state.winner >= 0, oppName = online ? "Lawan" : "Bot";
    if (ui.round !== state.round) {
      ui.round = state.round;
      clockAt = freezeAt || Date.now();
      const f = legal(b, n)[0];
      ui.sel = f ? f[0] : 0;
    }
    if (state.winner === me && ui.saved !== state.round) {
      ui.saved = state.round;
      if (!ui.cheated && (!best[state.diff] || state.moves[me] < best[state.diff])) {
        best[state.diff] = state.moves[me];
        store.set(META.bestKey, best);
      }
    }

    let status = over
      ? state.winner === 2 ? "Seri" : state.winner === me ? "Kamu menang!" : `${oppName} menang`
      : state.turn === me ? "Giliranmu" : online ? "Giliran lawan" : "Bot berpikir…";
    hud.level.textContent = String(state.round);
    hud.you.textContent = `${state.moves[me]}/${state.limits[me]}`;
    hud.foe.textContent = `${state.moves[opp]}/${state.limits[opp]}`;
    hud.foeName.textContent = oppName;
    hud.wrong.textContent = String(wrongCount(b, t));
    hud.best.textContent = best[state.diff] ? String(best[state.diff]) : "—";
    hud.time.textContent = fmt((freezeAt || Date.now()) - clockAt);

    let note = state.note || "";
    if (online && !note && state.moves[0] + state.moves[1] === 0) note = `Undian posisi: kamu P${me + 1}. P1 jalan lebih dulu.`;
    if (over) note = (state.winner === 2 ? "Seri." : state.winner === me ? "Pola selesai, kamu menang." : `${oppName} lebih dulu menyelesaikan pola.`) + (state.note ? ` ${state.note}` : "");
    hud.note.textContent = note;
    hud.note.title = note;

    const movable = new Set(legal(b, n).map((m) => m[0]));
    const selTargets = new Set(isBlock(b[ui.sel]) ? nbrs(ui.sel, n).filter((j) => b[j] === ".") : []);
    const hint = cheats.hint ? hintMove() : null;
    const risk = movable.size <= 1 && !over ? " · hati-hati, hampir buntu!" : "";
    hud.movable.textContent = `${movable.size}${risk ? " !" : ""}`;

    const cells = [...b].map((ch, i) => {
      if (ch === "#") return '<div class="bs-cell bs-wall" aria-label="Dinding"></div>';
      const cls = ["bs-cell"];
      if (i === ui.sel) cls.push("is-sel");
      if (state.last[me] === i) cls.push("is-last");
      let style = "";
      if (cheats.ghost && isBlock(t[i])) { cls.push("has-ghost"); style += `--g:${COLORS[t[i]].c};`; }
      if (ch === ".") {
        cls.push("bs-empty");
        if (selTargets.has(i)) cls.push("is-target");
        if (hint && hint[1] === i) cls.push("is-hint-to");
        return `<button class="${cls.join(" ")}" type="button" data-cell="${i}" style="${style}" aria-label="Kotak kosong"></button>`;
      }
      cls.push("bs-block");
      if (movable.has(i)) cls.push("is-movable");
      if (cheats.wrong && ch !== t[i]) cls.push("is-wrong");
      if (hint && hint[0] === i) cls.push("is-hint-from");
      return `<button class="${cls.join(" ")}" type="button" data-cell="${i}" style="--c:${COLORS[ch].c};${style}" aria-label="Blok ${ch}">${COLORS[ch].g}</button>`;
    }).join("");

    stage.innerHTML = `
      <div class="bs-main">
        <div class="bs-grid" style="--n:${n}">${cells}</div>
      </div>
      <div class="bs-side">
        <div class="bs-mini"><small>Target pola</small>${miniHTML(t, n)}</div>
        <div class="bs-mini"><small>${esc(oppName)} · ${state.moves[opp]}/${state.limits[opp]} langkah</small>${miniHTML(state.boards[opp], n)}</div>
      </div>`;

    if (over) {
      out.title.textContent = state.winner === 2 ? "Seri" : state.winner === me ? "Kamu menang!" : `${oppName} menang`;
      out.moves.textContent = `${state.moves[me]}/${state.limits[me]}`;
      out.wrong.textContent = String(wrongCount(b, t));
      out.best.textContent = best[state.diff] ? String(best[state.diff]) : "—";
      out.time.textContent = hud.time.textContent;
      out.wait.hidden = !(online && !room.isHost);
    }
    renderCheats();
    syncOverlays();
  }

  /* ----- pause-aware freezing: hentikan bot + geser anchor waktu UI ----- */

  function syncFreeze() {
    const next = isFrozen();
    if (next === Boolean(freezeAt)) return;
    if (next) {
      freezeAt = Date.now();
      clearTimeout(botTimer);
      botTimer = null;
    } else {
      const shift = Date.now() - freezeAt;
      freezeAt = 0;
      clockAt += shift;
      scheduleBot();
    }
  }

  function toggleHelp(on) {
    helpOpen = typeof on === "boolean" ? on : !helpOpen;
    if (helpOpen) { cheatsOpen = false; paused = false; }
    syncFreeze(); render();
  }
  function toggleCheats(on) {
    if (online) return;
    cheatsOpen = typeof on === "boolean" ? on : !cheatsOpen;
    if (cheatsOpen) { helpOpen = false; paused = false; ui.cheatOn = true; }
    syncFreeze(); render();
  }
  function togglePause(on) {
    if (online) return;
    paused = typeof on === "boolean" ? on : !paused;
    if (paused) { helpOpen = false; cheatsOpen = false; }
    syncFreeze(); render();
  }
  function restart() {
    if (paused) togglePause(false);
    else if (cheatsOpen) toggleCheats(false);
    else if (helpOpen) toggleHelp(false);
    submitAction({ type: "new", diff: ui.diff });
  }

  /* ----- event ----- */

  function handleClick(event) {
    if (destroyed) return;
    const t = event.target;
    if (!t || !t.closest) return;
    if (t.closest("[data-exit]")) { onExit(); return; }
    if (t.closest("[data-help]")) { toggleHelp(); return; }
    if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
    if (t.closest("[data-cheats]")) { toggleCheats(); return; }
    if (t.closest("[data-cheats-close]")) { toggleCheats(false); return; }
    if (t.closest("[data-pause]")) { togglePause(); return; }
    if (t.closest("[data-resume]")) { togglePause(false); return; }
    if (t.closest("[data-restart]") || t.closest("[data-new]")) { restart(); return; }
    const ch = t.closest("[data-cheat]");
    if (ch) { cheat(ch.dataset.cheat); return; }
    const d = t.closest("[data-dir]");
    if (d) { const [r, c] = d.dataset.dir.split(",").map(Number); step(r, c); return; }
    const cell = t.closest("[data-cell]");
    if (cell) pickCell(Number(cell.dataset.cell));
  }

  function handleChange(event) {
    if (event.target.matches("[data-diff]")) ui.diff = event.target.value;
  }

  const DIRS = {
    ArrowUp: [-1, 0], w: [-1, 0], W: [-1, 0],
    ArrowDown: [1, 0], s: [1, 0], S: [1, 0],
    ArrowLeft: [0, -1], a: [0, -1], A: [0, -1],
    ArrowRight: [0, 1], d: [0, 1], D: [0, 1],
  };

  /* Prioritas keyboard: help → cheats → pause → Escape → aksi game */
  function handleKey(event) {
    if (destroyed || !root.isConnected) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const t = event.target;
    if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
    const code = event.code, k = (event.key || "").toLowerCase();

    // 1. help
    if (code === "KeyH") { toggleHelp(); event.preventDefault(); return; }
    if (helpOpen) {
      if (code === "Escape" || code === "Enter" || code === "KeyP") { toggleHelp(false); event.preventDefault(); }
      return;
    }
    // 2. cheats
    if (code === "KeyC") { if (!online) toggleCheats(); event.preventDefault(); return; }
    if (cheatsOpen) {
      if (k === "z" && !online) { cheat("undo"); event.preventDefault(); return; }
      if (code === "Escape" || code === "Enter" || code === "KeyP") { toggleCheats(false); event.preventDefault(); }
      return;
    }
    // 3. pause
    if (code === "KeyP") { if (!online) togglePause(); event.preventDefault(); return; }
    if (code === "Escape") { if (paused) togglePause(false); event.preventDefault(); return; }
    // 4. aksi game
    if (code === "KeyR" && (!online || room.isHost)) { restart(); event.preventDefault(); return; }
    if (isFrozen()) return;
    if (state && state.winner >= 0) {
      if (code === "Enter" || k === "n") { restart(); event.preventDefault(); }
      return;
    }
    if (DIRS[event.key]) { event.preventDefault(); step(...DIRS[event.key]); }
  }

  root.addEventListener("click", handleClick);
  root.addEventListener("change", handleChange);
  document.addEventListener("keydown", handleKey);

  tickTimer = setInterval(() => {
    if (destroyed || !state || isFrozen()) return;
    hud.time.textContent = fmt((freezeAt || Date.now()) - clockAt);
  }, 500);

  if (!store.get("blockShiftHelpSeen", false)) {
    store.set("blockShiftHelpSeen", true);
    helpOpen = true;
  }

  if (online) {
    room.onRoom((nextRoom) => { roomData = nextRoom; render(); });
    if (room.isHost) {
      state = newState(ui.diff);
      publish();
      room.onAction((action) => applyAction(action, 1));
    } else {
      render();
      room.onState((nextState) => { state = nextState; render(); });
    }
  } else {
    state = newState(ui.diff);
    render();
    scheduleBot();
  }

  return {
    destroy() {
      destroyed = true;
      clearTimeout(botTimer);
      clearInterval(tickTimer);
      root.removeEventListener("click", handleClick);
      root.removeEventListener("change", handleChange);
      document.removeEventListener("keydown", handleKey);
    },
  };
}

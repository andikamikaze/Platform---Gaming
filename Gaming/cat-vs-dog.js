/*
 * cat-vs-dog.js — Duel lempar kucing vs anjing, side-view arena dengan tembok tengah.
 * Template: export META + export mount(root, context).
 * Setelah menyalin/mengubah file ini, jalankan: node tools/build-games-manifest.mjs
 */

import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- cat-vs-dog (.cvd-) ---- */
.cvd{width:100%;height:100%;min-height:0;font-variant-numeric:tabular-nums}
.cvd .game-panel[data-board]{position:relative;width:100%;overflow:hidden;border:1px solid var(--gui-line);border-radius:10px;background:#f8fafc;box-sizing:border-box;padding-top:60px;min-height:320px}
.cvd [data-board] .gui-board-top{z-index:3}
.cvd [data-board] .gui-ov{z-index:4}
.cvd.game-fill > .cvd-board{flex:1 1 auto;min-height:320px;aspect-ratio:auto}
.cvd.game-fill > .cvd-board:not(:has(.gui-ov:not([hidden]))){flex:0 0 auto;aspect-ratio:900/420}
.cvd.game-fill > .cvd-board:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px);aspect-ratio:auto}
.cvd .cvd-svg{display:block;width:100%;height:100%;touch-action:none;user-select:none;-webkit-user-select:none}
.cvd .cvd-board:has(.gui-ov:not([hidden])) .cvd-svg{position:absolute;inset:0;top:60px;height:calc(100% - 60px)}
.cvd .gui-info{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.cvd .gui-info .cvd-chip{display:inline-flex;align-items:center;gap:6px;padding:4px 8px;border:1px solid var(--gui-line);border-radius:999px;background:var(--gui-surface);color:var(--gui-muted);font:600 10px/1 ui-monospace,SFMono-Regular,Menlo,monospace;white-space:nowrap}
.cvd .cvd-chip b{color:var(--gui-ink)}
.cvd .cvd-status-dot{width:7px;height:7px;border-radius:50%;background:var(--gui-muted);flex:none}
.cvd .cvd-name{display:inline-flex;align-items:center;gap:5px;min-width:0;max-width:150px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cvd .cvd-dot{width:7px;height:7px;border-radius:50%;background:var(--gui-muted);flex:none}
.cvd .cvd-dot.on{background:#22c55e;box-shadow:0 0 0 2px rgba(34,197,94,.2)}
.cvd .cvd-hpbar{width:48px;height:5px;border-radius:3px;background:var(--gui-line);overflow:hidden;flex:none}
.cvd .cvd-hpbar i{display:block;height:100%;background:#6366f1;transition:width .12s linear}
.cvd .cvd-hpbar.lo i{background:#f87171}
.cvd .cvd-hpnum{font-variant-numeric:tabular-nums;color:var(--gui-ink)}
.cvd .cvd-windrow{display:inline-flex;align-items:center;gap:4px}
.cvd .cvd-windrow svg{display:block}
.cvd .cvd-wval{color:var(--gui-ink)}
.cvd .cvd-picks{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.cvd .cvd-pick{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;min-height:92px;padding:10px;border:1px solid var(--gui-line);border-radius:12px;background:var(--gui-surface);color:var(--gui-ink);font-size:12px;font-weight:700;cursor:pointer}
.cvd .cvd-pick:hover{border-color:var(--gui-accent);color:var(--gui-accent)}
.cvd .cvd-pick svg{display:block}
.cvd .cvd-charge{fill:#f59e0b;font:800 14px/1 ui-monospace,monospace;text-anchor:middle}
.cvd .cvd-pop{fill:var(--gui-ink);font:800 16px/1 ui-monospace,monospace;paint-order:stroke;stroke:var(--gui-surface);stroke-width:3px;pointer-events:none;text-anchor:middle}
.cvd .cvd-shake{animation:cvd-shake .42s ease-in-out}
@keyframes cvd-shake{0%,100%{transform:translateX(0)}25%{transform:translateX(-4px)}75%{transform:translateX(4px)}}
@media (max-width:640px){
  .cvd .game-panel[data-board]{padding-top:76px}
  .cvd .cvd-board:has(.gui-ov:not([hidden])) .cvd-svg{top:76px;height:calc(100% - 76px)}
  .cvd .gui-info .cvd-chip{padding:3px 6px;font-size:9px}
  .cvd .cvd-hpbar{width:32px}
  .cvd .cvd-name{max-width:96px}
}
`;


export const META = {
    id: "cat-vs-dog", // harus sama dengan nama file (tanpa .js)
    name: "Cat vs Dog",
    category: "arcade",
    catLabel: "Arcade",
    desc: "Duel lempar kucing vs anjing: angin, tembok tengah, dan ability.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" aria-hidden="true"><circle cx="15" cy="27" r="10" fill="#fbbf24"/><path d="M9 20l-1-6 5 3zM21 20l1-6-5 3" fill="#fbbf24" stroke="#d97706" stroke-width="1.5"/><circle cx="12" cy="26" r="1.5" fill="#0f172a"/><circle cx="18" cy="26" r="1.5" fill="#0f172a"/><circle cx="33" cy="27" r="10" fill="#cbd5e1"/><path d="M26 22q-4-2-5 3M40 22q4-2 5 3" stroke="#64748b" stroke-width="2.5" stroke-linecap="round"/><circle cx="30" cy="26" r="1.5" fill="#0f172a"/><circle cx="36" cy="26" r="1.5" fill="#0f172a"/><rect x="22" y="14" width="4" height="20" rx="1" fill="#94a3b8"/></svg>',
    bg: ["#e0e7ff", "#c7d2fe"],
};

export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"cat-vs-dog"), GAME_CSS);
    const { mode = "ai", room = null, playerName = "Player", onExit = () => { } } = context;
    const online = mode === "room" && Boolean(room);
    const playerIndex = online && !room.isHost ? 1 : 0;
    let roomData = room?.room || null;

    /* ================= konstanta arena (statis — tanpa generator level) ================= */
    const WORLD_W = 1200, VIEW_W = 900, H = 420;   // dunia lebih lebar dari viewport -> kamera side-scroll
    const GROUND = 368;
    const WALL_X = 600, WALL_W = 16, WALL_H = 118;
    const WALL_TOP = GROUND - WALL_H;
    const CHAR_X = { L: 200, R: 1000 };
    const BODY_Y = GROUND - 22;
    const BALL_R = 6, HIT_R = 22;
    const GRAV = 360, VEL = 6, WIND_ACC = 6, WIND_MAX = 10;
    const DT = 1 / 120;
    const HP_MAX = 100;
    const CAM_MAX = WORLD_W - VIEW_W;
    const CHAR_OF = { L: "cat", R: "dog" };
    const NAME_OF = { L: "Kucing", R: "Anjing" };
    const ABILITY = {
        cat: { label: "+22 HP", cd: 4 },      // Nine Lives: heal, cooldown 4 giliran
        dog: { label: "Pukulan ×2", cd: 3 },  // Power Bark: damage lemparan berikutnya ×2
    };

    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const other = (s) => (s === "L" ? "R" : "L");
    const dirOf = (s) => (s === "L" ? 1 : -1);

    /* ================= fisika murni (dipakai animasi, bot, auto-aim, host) ================= */
    function throwVel(angle, power, dir) {
        const a = (angle * Math.PI) / 180;
        return { vx: Math.cos(a) * power * VEL * dir, vy: -Math.sin(a) * power * VEL };
    }
    function stepP(p, dt, wind) {
        return {
            x: p.x + p.vx * dt,
            y: p.y + p.vy * dt,
            vx: p.vx + wind * WIND_ACC * dt,
            vy: p.vy + GRAV * dt,
        };
    }
    function originOf(side) {
        const d = dirOf(side);
        return { x: CHAR_X[side] + 20 * d, y: BODY_Y - 10 };
    }
    function terminalAt(p, t, from) {
        if (p.x > WALL_X - WALL_W / 2 - BALL_R && p.x < WALL_X + WALL_W / 2 + BALL_R && p.y > WALL_TOP - BALL_R)
            return { outcome: "wall" };
        for (const s of ["L", "R"]) {
            if (s === from && t < 0.25) continue; // jangan kena diri sendiri saat baru lepas
            const dx = p.x - CHAR_X[s], dy = p.y - BODY_Y;
            if (dx * dx + dy * dy < HIT_R * HIT_R) return { outcome: "hit", hitSide: s };
        }
        if (p.y >= GROUND - 4) return { outcome: "ground" };
        if (p.x < -60 || p.x > WORLD_W + 60) return { outcome: "out" };
        return null;
    }
    function simulateShot(from, angle, power, wind) {
        const o = originOf(from), v = throwVel(angle, power, dirOf(from));
        let p = { x: o.x, y: o.y, vx: v.vx, vy: v.vy }, t = 0;
        for (let i = 0; i < 1500; i++) {
            p = stepP(p, DT, wind); t += DT;
            const r = terminalAt(p, t, from);
            if (r) return { ...r, t, x: p.x, y: p.y, speed: Math.hypot(p.vx, p.vy) };
        }
        return { outcome: "out", t, x: p.x, y: p.y, speed: Math.hypot(p.vx, p.vy) };
    }
    /* Planner: binary-search power untuk beberapa kandidat sudut.
       errA/errP = wobble supaya bot tetap bisa dikalahkan; 0 = auto-aim presisi. */
    function planShot(from, wind, errA, errP) {
        const target = CHAR_X[other(from)], d = dirOf(from);
        const base = 44 + Math.floor(Math.random() * 14);
        const candidates = [base, 45, 52, 38, 58, 33, 62, 42];
        let bestA = base, bestP = 60;
        for (const angle of candidates) {
            let lo = 20, hi = 100, best = 60, found = false;
            for (let i = 0; i < 28; i++) {
                const mid = (lo + hi) / 2;
                const r = simulateShot(from, angle, mid, wind);
                if (r.outcome === "hit" && r.hitSide === other(from)) { best = mid; found = true; break; }
                if (d === 1 ? r.x < target : r.x > target) lo = mid; else hi = mid;
                best = mid;
            }
            bestA = angle; bestP = best;
            const chk = simulateShot(from, angle, best, wind);
            if (found || (chk.outcome === "hit" && chk.hitSide === other(from))) break;
        }
        return {
            angle: clamp(Math.round(bestA + (Math.random() * 2 - 1) * errA), 10, 85),
            power: clamp(Math.round(bestP + (Math.random() * 2 - 1) * errP), 20, 100),
        };
    }
    function newWind() {
        if (cheats.noWind && (!online || room.isHost)) return 0;
        if (Math.random() < 0.15) return 0; // sesekali tenang
        const speed = Math.round(Math.random() * WIND_MAX * 10) / 10;
        return (Math.random() < 0.5 ? -1 : 1) * speed;
    }

    /* ================= cheats (lokal per perangkat) ================= */
    const cheats = { god: false, ohko: false, noWind: false, fullAim: false, ready: false, botMiss: false };

    /* ================= state & runtime ================= */
    let state = null;
    let aim = { angle: 45, power: 20 };   // sudut bidik + kekuatan dari power bar
    let angleLocked = false;    // klik pertama mengunci sudut, klik kedua melempar
    let powerHold = false;      // auto-aim membekukan power pada nilai solusi
    let powerPhase = 0, lastAimT = 0;
    let flight = null;          // animasi bola lokal (host & guest menghitung deterministik)
    let fxSeen = 0;
    let cam = CAM_MAX / 2;
    let raf = null, lastT = 0, acc = 0;
    let botTimer = null, resolveTimer = null;
    let drag = null;
    let destroyed = false;
    /* Panduan internal tampil setiap kali masuk game (seperti basketball-shot). */
    let helpOpen = true, cheatsOpen = false, paused = false;
    const timers = new Set();
    const timerRec = new Map();
    let deferredTimers = [];
    const unsubs = [];

    /* Timer dengan penanda Date.now(): pause membekukan sisa delay, resume
       menjadwalkan ulang sehingga tidak ada aksi yang "loncat". */
    function later(fn, ms, key) {
        if (paused) { deferredTimers.push({ wait: ms, fn, key }); return null; }
        const id = setTimeout(() => {
            timers.delete(id); timerRec.delete(id);
            if (!destroyed) fn();
        }, ms);
        timers.add(id);
        timerRec.set(id, { due: Date.now() + ms, fn, key });
        return id;
    }
    function clearTimers() {
        for (const id of timers) clearTimeout(id);
        timers.clear(); timerRec.clear(); deferredTimers = [];
        botTimer = null; resolveTimer = null;
    }
    function pauseTimers() {
        const now = Date.now();
        for (const [id, rec] of timerRec) {
            clearTimeout(id);
            deferredTimers.push({ wait: Math.max(0, rec.due - now), fn: rec.fn, key: rec.key });
        }
        timers.clear(); timerRec.clear();
        botTimer = null; resolveTimer = null;
    }
    function resumeTimers() {
        const queue = deferredTimers;
        deferredTimers = [];
        for (const t of queue) {
            const id = later(t.fn, t.wait, t.key);
            if (t.key === "bot") botTimer = id;
            else if (t.key === "resolve") resolveTimer = id;
        }
    }

    const uid = Math.random().toString(36).slice(2, 7);

    /* ================= shell (UI kit) ================= */
    const ui = createGameShell(root, {
      prefix: "cvd",
      category: context.category || META.category,
      hud: {
        hiddenChips: ["wave", "hp"],
        values: { level: "1", score: "0", best: "—" },
      },
      info: [
        { raw: '<span class="cvd-chip status"><i class="cvd-status-dot" data-status-dot></i><b data-status>Menyiapkan…</b></span>' },
        { raw: '<span class="cvd-chip cvd-side"><span class="cvd-name"><i class="cvd-dot" data-dot="L"></i><span data-name="L">Kucing</span></span><span class="cvd-hpbar"><i data-hp="L" style="width:100%"></i></span><b class="cvd-hpnum" data-hpnum="L">100</b></span>' },
        { raw: '<span class="cvd-chip">ANGIN <span class="cvd-windrow" data-wind></span></span>' },
        { raw: '<span class="cvd-chip cvd-side"><b class="cvd-hpnum" data-hpnum="R">100</b><span class="cvd-hpbar"><i data-hp="R" style="width:100%"></i></span><span class="cvd-name"><span data-name="R">Anjing</span><i class="cvd-dot" data-dot="R"></i></span></span>' },
        { raw: '<span class="cvd-chip" data-hud="angle">ANGLE <b data-ang>45°</b></span>' },
        { raw: '<span class="cvd-chip" data-hud="power">POWER <b data-pow>70</b></span>' },
      ],
      controls: [
        { icon: "target", label: "Ability", attrs: ' data-ability aria-label="Ability" title="Ability (A)"' },
        { label: "Auto-aim", attrs: ' data-act="autoaim"' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          board.insertAdjacentHTML("beforeend", `
            <svg class="cvd-svg" data-svg viewBox="150 0 900 420" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Arena Cat vs Dog">
              <defs>
                <linearGradient id="cvd-sky-${uid}" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stop-color="#f8fafc"/><stop offset="1" stop-color="#eef2f7"/>
                </linearGradient>
              </defs>
              <rect width="1200" height="420" fill="url(#cvd-sky-${uid})"/>
              <g data-g="par">
                <circle cx="140" cy="70" r="22" fill="#fef3c7" stroke="#fde68a" stroke-width="2"/>
                <ellipse cx="340" cy="88" rx="34" ry="11" fill="#fff" opacity=".9"/>
                <ellipse cx="760" cy="60" rx="28" ry="9" fill="#fff" opacity=".85"/>
                <ellipse cx="1020" cy="120" rx="30" ry="10" fill="#fff" opacity=".9"/>
              </g>
              <rect y="368" width="1200" height="52" fill="#e2e8f0"/>
              <line x1="0" y1="368" x2="1200" y2="368" stroke="#cbd5e1" stroke-width="2"/>
              <g data-g="wall">
                <rect x="592" y="250" width="16" height="118" fill="#cbd5e1" stroke="#94a3b8" stroke-width="1"/>
                <line x1="592" y1="280" x2="608" y2="280" stroke="#94a3b8" stroke-width=".75" opacity=".6"/>
                <line x1="592" y1="310" x2="608" y2="310" stroke="#94a3b8" stroke-width=".75" opacity=".6"/>
                <line x1="592" y1="340" x2="608" y2="340" stroke="#94a3b8" stroke-width=".75" opacity=".6"/>
                <rect x="588" y="246" width="24" height="6" rx="2" fill="#94a3b8"/>
              </g>
              <g data-g="chars"></g><g data-g="aim"></g><g data-g="proj"></g><g data-g="fx"></g>
              <g data-g="power" visibility="hidden">
                <rect x="-47" y="-7" width="94" height="14" rx="7" fill="#0f172a" opacity=".82"/>
                <rect data-power-fill x="-45" y="-5" width="0" height="10" rx="5" fill="#34d399"/>
                <rect data-power-mark x="-1.5" y="-10" width="3" height="20" rx="1.5" fill="#fff" visibility="hidden"/>
              </g>
            </svg>`);
          return {};
        },
      },
      overlays: {
        pick: {
          title: "Pilih karakter",
          tag: "Cat vs Dog",
          body: '<div class="cvd-picks"><button class="cvd-pick" type="button" data-pick="cat"><svg viewBox="0 0 48 48" width="42" height="42" aria-hidden="true"><circle cx="24" cy="27" r="13" fill="#fbbf24"/><path d="M16 19l-2-9 8 4M32 19l2-9-8 4" fill="#fbbf24" stroke="#d97706" stroke-width="1.5"/><circle cx="19" cy="26" r="2" fill="#0f172a"/><circle cx="29" cy="26" r="2" fill="#0f172a"/><path d="M20 33q4 4 8 0" fill="none" stroke="#0f172a" stroke-width="1.8"/></svg>Kucing</button><button class="cvd-pick" type="button" data-pick="dog"><svg viewBox="0 0 48 48" width="42" height="42" aria-hidden="true"><circle cx="24" cy="27" r="13" fill="#cbd5e1"/><path d="M15 22q-5-3-6 4M33 22q5-3 6 4" fill="none" stroke="#64748b" stroke-width="2.5"/><circle cx="19" cy="26" r="2" fill="#0f172a"/><circle cx="29" cy="26" r="2" fill="#0f172a"/><ellipse cx="24" cy="33" rx="4" ry="3" fill="#0f172a"/></svg>Anjing</button></div>',
        },
        wait: {
          title: "Menunggu host…",
          paragraphs: ["Lawan akan mengirim state pertandingan."],
        },
        over: {
          title: '<span data-over-title></span>',
          tag: "Hasil",
          body: '<p data-over-sub></p>',
          footHTML: '<div class="gui-foot"><span class="gui-note">Satu pertandingan lagi?</span><div class="gui-actions"><button class="gui-btn" type="button" data-act="rematch">Rematch</button><button class="gui-btn" type="button" data-act="repick" data-repick>Ganti karakter</button></div></div>',
        },
        cheats: {
          title: "Cheats",
          closeLabel: "Tutup", closeAction: "close",
          toggles: [
            { key: "cheat", value: "god", label: "HP abadi" },
            { key: "cheat", value: "ohko", label: "One-hit KO" },
            { key: "cheat", value: "noWind", label: "Angin selalu 0" },
            { key: "cheat", value: "fullAim", label: "Lintasan penuh" },
            { key: "cheat", value: "ready", label: "Ability selalu siap" },
            { key: "cheat", value: "botMiss", label: "Bot sering meleset", attrs: ' data-botmiss-row' },
          ],
          cardActions: [{ key: "act", value: "autoaim", label: "Auto-aim" }],
          note: "Mode online: cheat HP/damage hanya berlaku di sisi host.", noteAttrs: ' data-cheat-note',
        },
        pause: {
          title: "Paused",
          primary: "Resume", primaryAction: "resume",
        },
        help: {
          title: "How to play",
          closeLabel: "Tutup", closeAction: "help-close",
          sections: [
            { title: "Kontrol", items: [
              "Arah tembakan mengikuti mouse: arahkan kursor di arena untuk membidik.",
              "Klik pertama mengunci sudut; klik kedua melempar pada posisi power bar saat itu.",
              "Sentuh: seret untuk membidik, angkat jari untuk mengunci, ketuk lagi untuk melempar.",
              '<span class="gui-kbd">←</span>/<span class="gui-kbd">→</span> atau <span class="gui-kbd">↑</span>/<span class="gui-kbd">↓</span> sudut (Shift = 5) · <span class="gui-kbd">Space</span> kunci lalu lempar · <span class="gui-kbd">A</span> ability.',
              '<span class="gui-kbd">H</span> help · <span class="gui-kbd">C</span> cheats · <span class="gui-kbd">P</span> pause · <span class="gui-kbd">R</span> restart.',
            ] },
            { title: "Aturan", items: [
              "Pilih kucing atau anjing; giliran pertama diacak.",
              "Lempar ke lawan sambil memperhitungkan angin dan tembok tengah.",
              "Kucing: Nine Lives memulihkan 22 HP. Anjing: Power Bark menggandakan damage.",
              "Ability memiliki cooldown beberapa giliran; cheats tersedia di mode solo.",
            ] },
          ],
          note: "Tekan H untuk membuka lagi",
          primary: "Mengerti", primaryAction: "help-close",
        },
      },
    });

    const $ = (s) => root.querySelector(s);
    /* UI-kit alias: standar tombol memakai data-act seperti game lama. */
    root.querySelectorAll("[data-ui-action]").forEach((b) => { b.dataset.act = b.dataset.uiAction; });
    const svg = $("[data-svg]");
    const charsG = $('[data-g="chars"]');
    const aimG = $('[data-g="aim"]');
    const projG = $('[data-g="proj"]');
    const fxG = $('[data-g="fx"]');
    const powerG = $('[data-g="power"]');
    const powerFillEl = $("[data-power-fill]");
    const powerMarkEl = $("[data-power-mark]");
    const parG = $('[data-g="par"]');
    const windEl = $("[data-wind]");
    const statusEl = $("[data-status]");
    const statusDot = $("[data-status-dot]");
    const angEl = $("[data-ang]");
    const powEl = $("[data-pow]");
    const abilityBtn = $("[data-ability]");
    const abilityLabel = $("[data-ability] .gui-btn-label");
    const pauseBtn = $("[data-pause]");
    const cheatsBtn = $("[data-cheats]");
    const ovPick = $('[data-ov="pick"]');
    const ovWait = $('[data-ov="wait"]');
    const ovOver = $('[data-ov="over"]');
    const ovCheats = $('[data-ov="cheats"]');
    const ovPause = $('[data-ov="pause"]');
    const ovHelp = $('[data-ov="help"]');
    const overTitle = $("[data-over-title]");
    const overSub = $("[data-over-sub]");
    const repickBtn = $("[data-repick]");
    const botMissRow = $("[data-botmiss-row]");
    const cheatNote = $("[data-cheat-note]");

    const mySide = () => (state && state.sideOf ? state.sideOf[playerIndex] : null);
    const canAim = () => !!state && state.phase === "aim" && mySide() === state.turn;

    /* ================= render ================= */
    function catBody() {
        return '<path d="M-12 5q-9 7-4 12" fill="none" stroke="#f59e0b" stroke-width="3" stroke-linecap="round"/>' +
            '<circle r="15" fill="#fbbf24" stroke="#d97706" stroke-width="1.5"/>' +
            '<path d="M-10-7l-2-9 8 4zM10-7l2-9-8 4z" fill="#fbbf24" stroke="#d97706" stroke-width="1.5" stroke-linejoin="round"/>' +
            '<circle cx="-5" cy="-2" r="2" fill="#0f172a"/><circle cx="5" cy="-2" r="2" fill="#0f172a"/>' +
            '<path d="M-4 5q4 3 8 0" fill="none" stroke="#0f172a" stroke-width="1.8" stroke-linecap="round"/>';
    }
    function dogBody() {
        return '<path d="M-14 10q-3 6 2 8" fill="none" stroke="#94a3b8" stroke-width="4" stroke-linecap="round"/>' +
            '<circle r="15" fill="#cbd5e1" stroke="#64748b" stroke-width="1.5"/>' +
            '<path d="M-10-8q-7-2-7 7M10-8q7-2 7 7" fill="none" stroke="#64748b" stroke-width="4" stroke-linecap="round"/>' +
            '<circle cx="-5" cy="-2" r="2" fill="#0f172a"/><circle cx="5" cy="-2" r="2" fill="#0f172a"/>' +
            '<ellipse cx="0" cy="6" rx="4.5" ry="3.2" fill="#0f172a"/>';
    }
    function renderChars() {
        let s = "";
        for (const side of ["L", "R"]) {
            const x = CHAR_X[side], flip = side === "R" ? " scale(-1,1)" : "";
            const body = CHAR_OF[side] === "cat" ? catBody() : dogBody();
            s += '<g transform="translate(' + x + "," + BODY_Y + ")" + flip + '"><g data-char="' + side + '">' + body + "</g></g>";
            if (state && state.phase === "aim" && state.turn === side)
                s += '<circle cx="' + x + '" cy="' + (BODY_Y - 32) + '" r="3.5" fill="#6366f1"/>';
            if (state && state.charged[side])
                s += '<text x="' + x + '" y="' + (BODY_Y - 44) + '" class="cvd-charge">×2</text>';
        }
        charsG.innerHTML = s;
    }
    function renderWind() {
        const w = state ? state.wind : 0;
        if (!w) { windEl.innerHTML = '<b class="cvd-wval">0</b>'; return; }
        const d = w > 0 ? 1 : -1, len = 10 + Math.abs(w) * 2.2;
        const x1 = (23 - d * len / 2).toFixed(1), x2 = (23 + d * len / 2).toFixed(1);
        const tip = 23 + d * len / 2, ax = (tip - d * 5).toFixed(1);
        windEl.innerHTML =
            '<svg width="46" height="12" viewBox="0 0 46 12" aria-hidden="true">' +
            '<path d="M' + x1 + " 6H" + x2 + '" stroke="#0ea5e9" stroke-width="2" stroke-linecap="round"/>' +
            '<path d="M' + ax + " 2l" + d * 5 + " 4 " + -d * 5 + ' 4" fill="none" stroke="#0ea5e9" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
            '<b class="cvd-wval">' + Math.abs(w).toFixed(1) + "</b>";
    }
    function renderRead() {
        angEl.textContent = aim.angle + "°" + (angleLocked ? " ✓" : "");
        powEl.textContent = aim.power;
    }
    function renderPower() {
        const show = canAim() && !helpOpen && !cheatsOpen && !paused;
        powerG.setAttribute("visibility", show ? "visible" : "hidden");
        if (!show) return;
        powerG.setAttribute("transform", "translate(" + CHAR_X[mySide()] + "," + (BODY_Y - 116) + ")");
        const frac = (aim.power - 20) / 80;
        powerFillEl.setAttribute("width", (90 * frac).toFixed(1));
        powerFillEl.setAttribute("fill", frac < 0.45 ? "#34d399" : frac < 0.75 ? "#fbbf24" : "#f87171");
        powerMarkEl.setAttribute("visibility", powerHold ? "visible" : "hidden");
        if (powerHold) powerMarkEl.setAttribute("x", (-45 + 90 * frac - 1.5).toFixed(1));
    }
    function renderAim() {
        if (!canAim()) { aimG.innerHTML = ""; return; }
        const my = mySide(), o = originOf(my), v = throwVel(aim.angle, aim.power, dirOf(my));
        let p = { x: o.x, y: o.y, vx: v.vx, vy: v.vy }, s = "", t = 0;
        const dot = (pt, r, op) => '<circle cx="' + pt.x.toFixed(1) + '" cy="' + pt.y.toFixed(1) + '" r="' + r.toFixed(1) + '" fill="#6366f1" opacity="' + op.toFixed(2) + '"/>';
        if (cheats.fullAim) {
            for (let i = 0; i < 1500; i++) {
                p = stepP(p, DT, state.wind); t += DT;
                if (i % 8 === 0) s += dot(p, 2.4, 0.6);
                const r = terminalAt(p, t, my);
                if (r) {
                    s += '<circle cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="7" fill="none" stroke="#6366f1" stroke-width="2"/>' +
                        '<circle cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="2" fill="#6366f1"/>';
                    break;
                }
            }
        } else {
            for (let i = 0; i < 16; i++) { p = stepP(p, 0.055, state.wind); s += dot(p, 3 - i * 0.12, 0.85 - i * 0.04); }
        }
        aimG.innerHTML = s;
    }
    function renderHud() {
        const my = mySide();
        for (const side of ["L", "R"]) {
            const hp = state ? state.hp[side] : HP_MAX;
            const bar = root.querySelector('[data-hp="' + side + '"]');
            bar.style.width = Math.max(0, (hp / HP_MAX) * 100) + "%";
            bar.parentElement.classList.toggle("lo", hp <= 30);
            root.querySelector('[data-hpnum="' + side + '"]').textContent = hp;
            root.querySelector('[data-dot="' + side + '"]').classList.toggle("on", !!state && state.phase === "aim" && state.turn === side);
            let suffix = "";
            if (state && state.sideOf) {
                if (side === my) suffix = online ? " · " + playerName : " · kamu";
                else suffix = online ? " · lawan" : " · bot";
            }
            root.querySelector('[data-name="' + side + '"]').textContent = NAME_OF[side] + suffix;
        }
        if (!my || !state || state.phase === "pick") {
            abilityBtn.disabled = true;
            abilityLabel.textContent = "Ability";
        } else {
            const ch = CHAR_OF[my], ab = ABILITY[ch], cd = state.cd[my];
            const ready = cd <= 0 || cheats.ready;
            const usable = canAim() && ready && !(ch === "dog" && state.charged[my]) && !helpOpen && !cheatsOpen && !paused;
            abilityBtn.disabled = !usable;
            abilityLabel.textContent = ab.label + (cd > 0 && !cheats.ready ? " (" + cd + ")" : "");
        }
        abilityBtn.setAttribute("aria-label", abilityLabel.textContent);
        if (cheatsBtn) {
            const active = Object.keys(cheats).filter((k) => cheats[k]).length;
            cheatsBtn.classList.toggle("on", active > 0);
            const label = cheatsBtn.querySelector(".gui-btn-label");
            if (label) label.textContent = active > 0 ? "Cheats " + active : "Cheats";
            cheatsBtn.hidden = online;
        }
        if (pauseBtn) {
            const label = pauseBtn.querySelector(".gui-btn-label");
            const text = paused ? "Resume" : "Pause";
            if (label) label.textContent = text;
            pauseBtn.setAttribute("aria-label", text);
            pauseBtn.setAttribute("title", text + " (P)");
            pauseBtn.hidden = online;
        }
        const restartBtn = root.querySelector("[data-restart]");
        if (restartBtn) restartBtn.hidden = online;
    }
    function renderStatus() {
        let text = "Menyiapkan…", tone = "#94a3b8";
        if (!state) { text = "Menunggu host…"; }
        else if (state.phase === "pick") { text = "Pilih karakter"; }
        else if (state.phase === "fly") { text = "Bola melambung…"; tone = "#6366f1"; }
        else if (state.phase === "over") { text = NAME_OF[state.winner] + " menang"; tone = "#6366f1"; }
        else if (state.phase === "aim") {
            if (state.turn === mySide()) { text = "Giliranmu"; tone = "#22c55e"; }
            else { text = online ? "Giliran lawan" : "Bot membidik…"; tone = "#f59e0b"; }
        }
        statusEl.textContent = text;
        statusDot.style.background = tone;
    }
    function renderOverlays() {
        ovPick.hidden = !(state && state.phase === "pick" && !online) || helpOpen || cheatsOpen || paused;
        ovWait.hidden = !(online && !state) || helpOpen || cheatsOpen;
        ovOver.hidden = !(state && state.phase === "over") || helpOpen || cheatsOpen || paused;
        ovCheats.hidden = !cheatsOpen || helpOpen;
        ovPause.hidden = !paused || helpOpen || cheatsOpen || online;
        ovHelp.hidden = !helpOpen;
        if (state && state.phase === "over") {
            overTitle.textContent = NAME_OF[state.winner] + " menang";
            overSub.textContent = "Sisa HP: " + state.hp[state.winner];
            repickBtn.hidden = online;
        }
        botMissRow.hidden = online;
        cheatNote.hidden = !online;
    }
    function render() {
        if (destroyed) return;
        renderHud(); renderChars(); renderWind(); renderStatus(); renderOverlays(); renderRead();
        syncFlight(); maybeFx(); renderAim(); renderPower(); scheduleBot();
    }

    /* ================= efek ================= */
    function popText(x, y, text) {
        const el = document.createElementNS("http://www.w3.org/2000/svg", "text");
        el.setAttribute("x", x); el.setAttribute("y", y);
        el.setAttribute("class", "cvd-pop");
        el.textContent = text;
        fxG.appendChild(el);
        later(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 950);
    }
    function shake(side) {
        const g = charsG.querySelector('[data-char="' + side + '"]');
        if (!g) return;
        g.classList.add("cvd-shake");
        later(() => g.classList.remove("cvd-shake"), 450);
    }
    function maybeFx() {
        const ev = state && state.lastEvent;
        if (!ev || ev.id === fxSeen) return;
        fxSeen = ev.id;
        if (ev.type === "hit") { popText(CHAR_X[ev.side], BODY_Y - 36, ev.dmg > 0 ? "-" + ev.dmg : "0"); shake(ev.side); }
        else if (ev.type === "heal") popText(CHAR_X[ev.side], BODY_Y - 36, "+" + ev.amount);
        else if (ev.type === "charge") popText(CHAR_X[ev.side], BODY_Y - 36, "×2");
        else if (ev.type === "wall") popText(WALL_X, WALL_TOP - 10, "blok");
    }

    /* ================= animasi lokal (deterministik, host & guest sama) ================= */
    function syncFlight() {
        if (state && state.phase === "fly" && state.shot) {
            if (!flight || flight.id !== state.shot.id) {
                const sh = state.shot, o = originOf(sh.from), v = throwVel(sh.angle, sh.power, dirOf(sh.from));
                flight = { id: sh.id, x: o.x, y: o.y, vx: v.vx, vy: v.vy, wind: sh.wind, from: sh.from, t: 0, done: false };
                acc = 0;
            }
        } else { flight = null; projG.innerHTML = ""; }
    }
    function frame(t) {
        raf = requestAnimationFrame(frame);
        /* Overlay/pause membekukan animasi; lastT dikosongkan supaya penanda
           performance.now() bergeser saat resume (tidak ada loncatan dt). */
        if (paused || helpOpen || cheatsOpen) { lastT = 0; return; }
        if (!lastT) { lastT = t; return; }
        const dt = Math.min(0.05, (t - lastT) / 1000);
        lastT = t;
        /* Power bar bergerak nonstop seperti basketball-shot; sudut dari mouse
           dikunci dulu, lalu tembakan dilepas pada power bar saat itu. */
        if (canAim() && !helpOpen && !cheatsOpen && !paused) {
            if (!powerHold) {
                powerPhase += dt / 0.9;
                const pp = powerPhase % 2;
                aim.power = Math.round(20 + 80 * (pp < 1 ? pp : 2 - pp));
            }
            renderRead(); renderPower();
            if (t - lastAimT > 70) { renderAim(); lastAimT = t; }
        }
        if (flight && !flight.done) {
            acc += dt;
            while (acc >= DT && !flight.done) {
                acc -= DT;
                const next = stepP(flight, DT, flight.wind);
                flight.x = next.x; flight.y = next.y; flight.vx = next.vx; flight.vy = next.vy;
                flight.t += DT;
                if (terminalAt(flight, flight.t, flight.from)) flight.done = true;
            }
            const spin = (Math.atan2(flight.vy, flight.vx) * 180) / Math.PI;
            projG.innerHTML =
                '<g transform="translate(' + flight.x.toFixed(1) + "," + flight.y.toFixed(1) + ") rotate(" + spin.toFixed(0) + ')">' +
                '<circle r="6" fill="#fff" stroke="#64748b" stroke-width="1.5"/>' +
                '<path d="M-4-2q4 4 8 0" fill="none" stroke="#94a3b8" stroke-width="1.2"/></g>';
        }
        /* kamera side-scroll: ikuti bola saat terbang, kembali ke tengah saat membidik */
        const target = flight ? clamp(flight.x - VIEW_W / 2, 0, CAM_MAX) : CAM_MAX / 2;
        cam += (target - cam) * 0.08;
        svg.setAttribute("viewBox", cam.toFixed(1) + " 0 " + VIEW_W + " " + H);
        parG.setAttribute("transform", "translate(" + (cam * 0.35).toFixed(1) + ",0)");
    }

    /* ================= mesin giliran (host-authoritative) ================= */
    function freshPick() {
        return {
            seq: (state ? state.seq : 0) + 1, shotN: 0, evN: 0,
            phase: "pick", sideOf: null,
            hp: { L: HP_MAX, R: HP_MAX }, cd: { L: 0, R: 0 }, charged: { L: false, R: false },
            turn: "L", wind: 0, shot: null, lastEvent: null, winner: null,
        };
    }
    function resetBattle(randomizeSides) {
        clearTimers();
        const keep = !randomizeSides && state && state.sideOf;
        // posisi pemain diacak saat mulai / rematch online; giliran pertama selalu acak
        const sideOf = keep ? state.sideOf.slice() : (Math.random() < 0.5 ? ["L", "R"] : ["R", "L"]);
        state = { ...freshPick(), phase: "aim", sideOf, turn: Math.random() < 0.5 ? "L" : "R", wind: newWind() };
        flight = null; fxSeen = 0; aim = { angle: 45, power: 20 };
        angleLocked = false; powerHold = false; powerPhase = 0; lastAimT = 0;
        publish();
    }
    function publish() {
        state.seq++;
        render();
        if (online && room.isHost) room.publishState(state).catch(console.warn);
    }
    function startFlight(side, angle, power) {
        const sim = simulateShot(side, angle, power, state.wind);
        state.shot = { id: ++state.shotN, from: side, angle, power, wind: state.wind };
        state.phase = "fly";
        publish();
        resolveTimer = later(() => { resolveTimer = null; resolveFlight(sim); }, sim.t * 1000 + 150, "resolve");
    }
    function resolveFlight(sim) {
        if (!state || state.phase !== "fly" || !state.shot) return;
        const sh = state.shot;
        state.shot = null;
        const wasCharged = state.charged[sh.from];
        state.charged[sh.from] = false;
        let ended = false;
        if (sim.outcome === "hit") {
            const target = sim.hitSide;
            let dmg = Math.min(32, 12 + Math.floor(sim.speed / 40));
            if (wasCharged) dmg *= 2;
            if (cheats.ohko && sh.from === mySide()) dmg = 999;
            if (cheats.god && target === mySide()) dmg = 0;
            state.hp[target] = Math.max(0, state.hp[target] - dmg);
            state.lastEvent = { id: ++state.evN, type: "hit", side: target, dmg };
            if (state.hp[target] <= 0) { state.phase = "over"; state.winner = other(target); ended = true; }
        } else {
            state.lastEvent = { id: ++state.evN, type: sim.outcome, x: Math.round(sim.x), y: Math.round(sim.y) };
        }
        if (!ended) {
            state.turn = other(sh.from);
            state.cd[state.turn] = Math.max(0, state.cd[state.turn] - 1);
            state.wind = newWind();
            state.phase = "aim";
        }
        publish();
    }
    function applyAction(action, actor) {
        if (!state || destroyed || !action) return;
        if (action.type === "pick" && !online && actor === 0) {
            const side = action.char === "dog" ? "R" : "L";
            state = freshPick();
            state.sideOf = [side, other(side)];
            resetBattle(false);
            return;
        }
        if (action.type === "rematch") { if (state.phase === "over") resetBattle(online); return; }
        if (action.type === "repick" && !online) { state = freshPick(); publish(); return; }
        const side = state.sideOf ? state.sideOf[actor] : null;
        if (!side) return;
        if (action.type === "ability") {
            if (state.phase !== "aim" || state.turn !== side) return;
            const ch = CHAR_OF[side], ab = ABILITY[ch];
            const ready = state.cd[side] <= 0 || (cheats.ready && side === mySide());
            if (!ready) return;
            if (ch === "cat") {
                if (state.hp[side] >= HP_MAX) return;
                const amt = Math.min(22, HP_MAX - state.hp[side]);
                state.hp[side] += amt;
                state.lastEvent = { id: ++state.evN, type: "heal", side, amount: amt };
            } else {
                if (state.charged[side]) return;
                state.charged[side] = true;
                state.lastEvent = { id: ++state.evN, type: "charge", side };
            }
            state.cd[side] = ab.cd;
            publish();
            return;
        }
        if (action.type === "throw") {
            if (state.phase !== "aim" || state.turn !== side) return;
            startFlight(side, clamp(Math.round(action.angle), 10, 85), clamp(Math.round(action.power), 20, 100));
        }
    }
    function submitAction(action) {
        if (online && !room.isHost) { room.sendAction(action).catch(console.warn); return; }
        applyAction(action, playerIndex);
    }

    /* ================= bot (mode AI saja) ================= */
    function scheduleBot() {
        if (online || helpOpen || cheatsOpen || paused || !state || state.phase !== "aim" || !state.sideOf) return;
        if (state.turn !== state.sideOf[1] || botTimer) return;
        botTimer = later(() => { botTimer = null; botMove(); }, 900 + Math.random() * 600, "bot");
    }
    function botMove() {
        if (helpOpen || cheatsOpen || paused || !state || state.phase !== "aim" || state.turn !== state.sideOf[1]) return;
        const side = state.sideOf[1], ch = CHAR_OF[side];
        if (state.cd[side] <= 0 && ((ch === "cat" && state.hp[side] <= 60) || (ch === "dog" && !state.charged[side]))) {
            applyAction({ type: "ability" }, 1);
            botTimer = later(() => { botTimer = null; botMove(); }, 650, "bot");
            return;
        }
        const plan = planShot(side, state.wind, 2, cheats.botMiss ? 30 : 5);
        applyAction({ type: "throw", angle: plan.angle, power: plan.power }, 1);
    }

    /* ================= overlay & kontrol HUD ================= */
    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatsOpen = false;
        drag = null;
        render();
    }
    function setPaused(on) {
        if (online || !state || destroyed) return;
        on = typeof on === "boolean" ? on : !paused;
        if (paused === on) return;
        paused = on;
        if (paused) { drag = null; pauseTimers(); }
        else resumeTimers();
        render();
    }
    function restart() {
        if (online) return;
        clearTimers();
        paused = false; cheatsOpen = false; helpOpen = false;
        drag = null; flight = null; fxSeen = 0; acc = 0; lastT = 0;
        cam = CAM_MAX / 2; aim = { angle: 45, power: 20 };
        angleLocked = false; powerHold = false; powerPhase = 0; lastAimT = 0;
        projG.innerHTML = "";
        state = freshPick();
        render();
    }

    /* ================= input: mouse mengikuti arah, klik dua tahap ================= */
    function unlockAngle() { angleLocked = false; powerHold = false; }
    /* Sama seperti basketball-shot: klik/tap pertama mengunci sudut, klik kedua
       melempar memakai power bar yang bergerak terus. */
    function tapAction() {
        if (!canAim() || helpOpen || cheatsOpen || paused) return;
        if (!angleLocked) {
            angleLocked = true;
            renderRead(); renderAim();
            return;
        }
        const shot = { type: "throw", angle: aim.angle, power: aim.power };
        angleLocked = false;
        powerHold = false;
        submitAction(shot);
    }
    /* Auto-aim mencari sudut + power yang kena, lalu membekukan power bar
       pada nilai tersebut sampai tembakan dilepas. */
    function applyAutoAim() {
        if (!canAim()) return;
        const p = planShot(mySide(), state.wind, 0, 0);
        aim.angle = p.angle;
        aim.power = p.power;
        angleLocked = true;
        powerHold = true;
        renderRead(); renderAim(); renderPower();
    }

    function handleClick(event) {
        const t = event.target;
        if (!t || !t.closest) return;
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-cheats]")) { if (!online) { cheatsOpen = !cheatsOpen; render(); } return; }
        if (t.closest("[data-close]")) { cheatsOpen = false; render(); return; }
        if (t.closest("[data-pause]")) { setPaused(); return; }
        if (t.closest("[data-resume]")) { setPaused(false); return; }
        if (t.closest("[data-restart]")) { restart(); return; }
        const cheatToggle = t.closest("[data-cheat]");
        if (cheatToggle) {
            const k = cheatToggle.dataset.cheat;
            if (k in cheats) {
                cheats[k] = !cheats[k];
                cheatToggle.classList.toggle("on", cheats[k]);
                const em = cheatToggle.querySelector("em");
                if (em) em.textContent = cheats[k] ? "ON" : "OFF";
                render();
            }
            return;
        }
        if (t.closest('[data-act="autoaim"]')) { applyAutoAim(); return; }
        if (helpOpen || cheatsOpen || paused) return;
        const pick = t.closest("[data-pick]");
        if (pick) { submitAction({ type: "pick", char: pick.dataset.pick }); return; }
        const act = t.closest("[data-act]");
        if (act) {
            const a = act.dataset.act;
            if (a === "rematch") submitAction({ type: "rematch" });
            else if (a === "repick") submitAction({ type: "repick" });
            else if (a === "autoaim") applyAutoAim();
            return;
        }
        if (t.closest("[data-ability]") && canAim()) submitAction({ type: "ability" });
    }
    function handleChange(event) {
        const c = event.target.closest("[data-cheat]");
        if (!c) return;
        cheats[c.dataset.cheat] = c.checked;
        render();
    }
    function svgPoint(e) {
        if (!svg.getScreenCTM) return null;
        const ctm = svg.getScreenCTM();
        if (!ctm) return null;
        const pt = svg.createSVGPoint();
        pt.x = e.clientX; pt.y = e.clientY;
        return pt.matrixTransform(ctm.inverse());
    }
    function aimFromEvent(e) {
        const my = mySide();
        if (!my || angleLocked) return;   // sudut terkunci tidak lagi mengikuti mouse
        const pt = svgPoint(e);
        if (!pt) return;
        const o = originOf(my), d = dirOf(my);
        let dx = (pt.x - o.x) * d, dy = o.y - pt.y;
        if (dx < 4) dx = 4;
        if (dy < 0) dy = 0;
        aim.angle = clamp(Math.round((Math.atan2(dy, dx) * 180) / Math.PI), 10, 85);
        renderRead(); renderAim();
    }
    function onPointerDown(e) {
        if (destroyed || helpOpen || cheatsOpen || paused || !canAim()) return;
        if (e.pointerType === "touch") {
            drag = { id: e.pointerId };
            try { svg.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
            aimFromEvent(e);
            e.preventDefault();
        } else if (e.button === 0) {
            e.preventDefault();
            aimFromEvent(e);
            tapAction();   // klik pertama kunci sudut, klik kedua melempar
        }
    }
    function onPointerMove(e) {
        if (destroyed || helpOpen || cheatsOpen || paused || !canAim() || angleLocked) return;
        if (e.pointerType === "touch") { if (drag && drag.id === e.pointerId) aimFromEvent(e); }
        else aimFromEvent(e);   // mouse: arah mengikuti kursor tanpa harus menekan
    }
    function onDocUp(e) {
        if (!drag || e.pointerId !== drag.id) return;
        drag = null;
        if (destroyed || helpOpen || cheatsOpen || paused || !canAim()) return;
        aimFromEvent(e);
        tapAction();
    }
    function onDocCancel(e) {
        if (drag && e.pointerId === drag.id) drag = null;
    }
    function onWheel(e) {
        if (helpOpen || cheatsOpen || paused || !canAim()) return;
        e.preventDefault();
        unlockAngle();
        aim.angle = clamp(aim.angle + (e.deltaY < 0 ? 1 : -1), 10, 85);
        renderRead(); renderAim();
    }
    /* keyboard: prioritas H help → C cheats → P pause → Escape → aksi game.
       Panah/W/S = sudut (Shift = 5), Space/Enter = kunci lalu lempar, A = ability. */
    function onKey(e) {
        if (destroyed) return;
        const t = e.target;
        if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA")) return;
        const c = e.code;
        if (c === "KeyH") { toggleHelp(); e.preventDefault(); return; }
        if (c === "KeyC") { if (!online && !helpOpen) { cheatsOpen = !cheatsOpen; render(); } e.preventDefault(); return; }
        if (c === "KeyP") { if (!helpOpen) setPaused(); e.preventDefault(); return; }
        if (c === "KeyR") { if (!helpOpen && !cheatsOpen) restart(); e.preventDefault(); return; }
        if (c === "Escape") {
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) { cheatsOpen = false; render(); }
            else if (paused) setPaused(false);
            else drag = null;
            e.preventDefault();
            return;
        }
        if (helpOpen || cheatsOpen || paused) return;
        if (c === "Enter" && state && state.phase === "over") { submitAction({ type: "rematch" }); e.preventDefault(); return; }
        if (!canAim()) return;
        const step = e.shiftKey ? 5 : 1;
        switch (c) {
            case "ArrowLeft": e.preventDefault(); unlockAngle(); aim.angle = clamp(aim.angle - step, 10, 85); break;
            case "ArrowRight": e.preventDefault(); unlockAngle(); aim.angle = clamp(aim.angle + step, 10, 85); break;
            case "ArrowUp": case "KeyW": e.preventDefault(); unlockAngle(); aim.angle = clamp(aim.angle + step, 10, 85); break;
            case "ArrowDown": case "KeyS": e.preventDefault(); unlockAngle(); aim.angle = clamp(aim.angle - step, 10, 85); break;
            case "Space": case "Enter": e.preventDefault(); tapAction(); return;
            case "KeyA": e.preventDefault(); submitAction({ type: "ability" }); return;
            default: return;
        }
        renderRead(); renderAim();
    }

    root.addEventListener("click", handleClick);
    root.addEventListener("change", handleChange);
    svg.addEventListener("pointerdown", onPointerDown);
    svg.addEventListener("pointermove", onPointerMove);
    document.addEventListener("pointerup", onDocUp);
    document.addEventListener("pointercancel", onDocCancel);
    svg.addEventListener("wheel", onWheel, { passive: false });
    document.addEventListener("keydown", onKey);

    /* ================= inisialisasi mode ================= */
    if (online) {
        const u1 = room.onRoom((nextRoom) => { roomData = nextRoom; });
        if (typeof u1 === "function") unsubs.push(u1);
        if (room.isHost) {
            resetBattle(true); // posisi & giliran pertama diacak
            const u2 = room.onAction((action) => applyAction(action, 1));
            if (typeof u2 === "function") unsubs.push(u2);
        } else {
            render(); // tampilkan "Menunggu host…" sampai state pertama tiba
            const u3 = room.onState((nextState) => { state = nextState; render(); });
            if (typeof u3 === "function") unsubs.push(u3);
        }
    } else {
        state = freshPick();
        render();
    }
    raf = requestAnimationFrame(frame);

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"cat-vs-dog"));
            destroyed = true;
            if (raf) cancelAnimationFrame(raf);
            clearTimers();
            document.removeEventListener("keydown", onKey);
            root.removeEventListener("click", handleClick);
            root.removeEventListener("change", handleChange);
            svg.removeEventListener("pointerdown", onPointerDown);
            svg.removeEventListener("pointermove", onPointerMove);
            document.removeEventListener("pointerup", onDocUp);
            document.removeEventListener("pointercancel", onDocCancel);
            svg.removeEventListener("wheel", onWheel);
            unsubs.forEach((fn) => { try { fn(); } catch (_) { } });
            root.replaceChildren();
        },
    };
}
/* ==== GAME: coin-flip.js ==== */
/* =============================================================== */
/* Coin Flip - casino game (module template)                        */
/* Race to 8 correct calls within 12 flips, vs bot or online rival. */
/* =============================================================== */

import { iconSVG } from "../JS/icons.js";
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- coin-flip (.cf-) â€” gaya papan yang hilang saat migrasi ke UI kit ---- */
.cf-app{--cf-gold:#fde68a;--cf-coin:#eab308;--cf-good:#3ecf8e;--cf-bad:#ff6b6b;color:var(--gui-ink);min-width:0;user-select:none;-webkit-user-select:none}
.cf-app.game-fill > .cf-panel[data-board]{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:clamp(10px,1.6vw,16px);flex:1 1 auto;min-height:320px;width:100%;padding:56px 12px 16px;border:1px solid var(--gui-line);border-radius:12px;background:var(--gui-surface-soft);overflow:hidden}
.cf-app.game-fill > .cf-panel[data-board] > .gui-board-top{z-index:3}
.cf-app.game-fill > .cf-panel[data-board] .gui-ov{z-index:4}
.cf-app.game-fill > .cf-panel[data-board]:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px)}
.cf-app .cf-score{display:grid;grid-template-columns:repeat(2,minmax(0,220px));gap:12px;width:100%;max-width:460px}
.cf-app .cf-seat{display:flex;flex-direction:column;gap:8px;min-width:0;padding:12px;border:1px solid var(--gui-line);border-radius:10px;background:var(--gui-surface);transition:border-color .16s,background .16s}
.cf-app .cf-seat.active{border-color:var(--cf-coin);background:color-mix(in srgb,var(--cf-coin) 10%,var(--gui-surface))}
.cf-app .cf-seat-top{display:flex;align-items:center;gap:6px;flex-wrap:wrap;min-width:0;color:var(--gui-muted);font:700 11px/1 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.14em;text-transform:uppercase}
.cf-app .cf-seat.active .cf-seat-top{color:var(--cf-gold)}
.cf-app .cf-tag{padding:1px 5px;border:1px solid var(--gui-line);border-radius:6px;font-size:10px;letter-spacing:0}
.cf-app .cf-turn{width:6px;height:6px;flex:none;margin-left:auto;border-radius:50%;background:var(--cf-coin);opacity:0;transition:opacity .16s}
.cf-app .cf-seat.active .cf-turn{opacity:1}
.cf-app .cf-big{font-size:28px;font-weight:800;line-height:1;font-variant-numeric:tabular-nums}
.cf-app .cf-big span{color:var(--gui-muted);font-size:13px;font-weight:600}
.cf-app .cf-mini{color:var(--gui-muted);font-size:11px}
.cf-app .cf-rec{color:var(--gui-muted);font-size:10px;opacity:.8}
.cf-app .cf-dots{display:flex;flex-wrap:wrap;gap:4px;margin-top:2px}
.cf-app .cf-dot{width:8px;height:8px;border:1px solid var(--gui-line);border-radius:50%;background:var(--gui-surface-soft)}
.cf-app .cf-dot.hit{background:var(--cf-good);border-color:transparent}
.cf-app .cf-dot.miss{background:var(--cf-bad);border-color:transparent}
.cf-app .cf-scene{position:relative;flex:none;width:144px;height:144px;perspective:900px}
.cf-app .cf-coin3d{position:absolute;inset:0;transform-style:preserve-3d;will-change:transform;cursor:pointer}
.cf-app .cf-side{position:absolute;inset:0;backface-visibility:hidden;-webkit-backface-visibility:hidden}
.cf-app .cf-side svg{display:block;width:100%;height:100%;filter:drop-shadow(0 10px 14px rgba(0,0,0,.35))}
.cf-app .cf-back{transform:rotateX(180deg)}
.cf-app .cf-shadow{position:absolute;left:50%;bottom:-8px;width:104px;height:12px;margin-left:-52px;border-radius:50%;background:rgba(0,0,0,.5);filter:blur(5px)}
.cf-app .cf-face{min-height:16px;color:var(--gui-muted);font:700 11px/1 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.3em}
.cf-app .cf-peek{padding:3px 8px;border:1px dashed var(--cf-coin);border-radius:8px;color:var(--cf-gold);font:700 10px/1 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.18em}
.cf-app .cf-banner{min-height:20px;color:var(--gui-muted);font:600 13px/1.4 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;text-align:center}
.cf-app .cf-banner.good{color:var(--cf-good)}
.cf-app .cf-banner.bad{color:var(--cf-bad)}
.cf-app [data-ov="call"] .gui-card{width:min(440px,100%)}
.cf-app .cf-pick-hint{margin:0 0 14px;color:var(--gui-muted);font:600 12px/1.5 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;text-align:center}
.cf-app .cf-pick-hint.bad{color:var(--cf-bad)}
.cf-app .cf-pick{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.cf-app .cf-pick .cf-call{flex-direction:column;gap:8px;min-height:112px;padding:14px 10px;font-size:12px}
.cf-app .cf-pick .cf-call svg{flex:none;width:44px;height:44px;filter:drop-shadow(0 3px 4px rgba(0,0,0,.25))}
.cf-app .cf-pick .cf-call.sel{border-color:var(--cf-coin);color:var(--cf-gold);background:color-mix(in srgb,var(--cf-coin) 14%,transparent);box-shadow:inset 0 0 0 1px var(--cf-coin)}
.cf-app [data-ov="call"] .gui-foot{justify-content:center}
.cf-app [data-ov="call"] .gui-primary{background:var(--cf-coin);border-color:var(--cf-coin);color:#3b2500}
.cf-app [data-ov="call"] .gui-primary:hover{color:#3b2500;opacity:.92}
.cf-app [data-gui-hud] [data-cheats] .cf-cheat-dot{display:inline-block;width:6px;height:6px;border-radius:50%;background:var(--cf-coin);vertical-align:middle}
.cf-app [data-over-title].good{color:var(--cf-good)}
.cf-app [data-over-title].bad{color:var(--cf-bad)}
@media (max-width:640px){
  .cf-app.game-fill > .cf-panel[data-board]:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px);aspect-ratio:auto}
  .cf-app .cf-panel{padding:48px 8px 12px;gap:10px}
  .cf-app .cf-score{max-width:100%;gap:8px}
  .cf-app .cf-seat{padding:8px;gap:6px}
  .cf-app .cf-big{font-size:22px}
  .cf-app .cf-scene{width:128px;height:128px}
  .cf-app [data-ov="call"] .gui-card{height:auto;max-height:100%;margin:auto}
  .cf-app .cf-pick .cf-call{min-height:100px;padding:10px 6px}
  .cf-app .cf-pick .cf-call svg{width:38px;height:38px}
}
`;


export const META = {
    id: "coin-flip", // harus sama dengan nama file (tanpa .js)
    name: "Coin Flip",
    category: "casino",
    catLabel: "Casino",
    desc: "Call heads or tails and race to 8 correct calls in 12 flips.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="24" cy="24" r="19"/><circle cx="24" cy="24" r="14"/><path d="M24 17l1.8 4.6 4.9.2-3.8 3.1 1.2 4.8-4.1-2.7-4.1 2.7 1.2-4.8-3.8-3.1 4.9-.2z"/></svg>',
    bg: ["#fde68a", "#eab308"],
    bestKey: "coinFlipBestStreak",
};

/* ---------- aturan murni ---------- */
const TARGET = 8;
const MAX_FLIPS = 12;
const FLIP_MS = 1250;
const RESOLVE_DELAY = FLIP_MS + 220;
const rollFace = () => (Math.random() < 0.5 ? "heads" : "tails");
const opposite = (f) => (f === "heads" ? "tails" : "heads");
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"coin-flip"), GAME_CSS);
    const { mode = "ai", room = null, playerName = "Player", onExit = () => { } } = context;
    const online = mode === "room" && Boolean(room);
    const playerIndex = online && !room.isHost ? 1 : 0; // 0 = host, 1 = guest
    let roomData = room?.room || null;
    let state = null;

    /* ---------- state UI lokal (tidak disinkronkan) ---------- */
    let myCall = null;
    let awaiting = false; // guest: menunggu echo state dari host
    let cheatOpen = false;
    let helpOpen = false;
    let paused = false;
    let destroyed = false;
    let animSeq = 0; // seq flip yang sudah dianimasikan (anti double-spin)
    let lastRound = 0;
    let baseRot = 0; // 0 = heads, 180 = tails
    let currentAnim = null;
    let shadowAnim = null;
    let resolveTimer = 0;
    let botTimer = 0;
    const offs = [];
    const reduced =
        typeof matchMedia === "function" &&
        matchMedia("(prefers-reduced-motion: reduce)").matches;
    let record = 0;
    try { record = parseInt(localStorage.getItem(META.bestKey) || "0", 10) || 0; } catch (e) { }

    /* panduan internal sekali per game (global how-to tidak dipakai) */
    let seenHelp = false;
    try { seenHelp = localStorage.getItem("coinFlipHelpSeen") === "1"; } catch (e) { seenHelp = false; }
    if (!seenHelp) {
        helpOpen = true;
        try { localStorage.setItem("coinFlipHelpSeen", "1"); } catch (e) { /* storage blocked */ }
    }

    /* timer sadar-pause: semua deadline memakai anchor Date.now() yang
       digeser saat resume sehingga bot/resolve tidak loncat setelah freeze. */
    const timers = new Set();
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
    function syncFreeze() {
        const frozen = paused || helpOpen || cheatOpen;
        if (frozen) {
            freezeTimers();
            if (currentAnim && currentAnim.playState === "running") {
                try { currentAnim.pause(); if (shadowAnim) shadowAnim.pause(); } catch (e) { }
            }
        } else {
            thawTimers();
            if (currentAnim && currentAnim.playState === "paused") {
                try { currentAnim.play(); if (shadowAnim) shadowAnim.play(); } catch (e) { }
            }
        }
    }

    /* ---------- svg ---------- */
    const uid = Math.random().toString(36).slice(2, 7);
    const STAR =
        '<path d="M80 54l6.5 17.1 18.2.9-14.2 11.4 4.8 17.7-15.3-10.1-15.3 10.1 4.8-17.7-14.2-11.4 18.2-.9z" fill="#92400e"/>';
    const MOON =
        '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" transform="translate(14 14) scale(5.5)" fill="#92400e"/>';
    function coinFaceSvg(face, gid) {
        return (
            '<svg viewBox="0 0 160 160" aria-hidden="true">' +
            '<defs><linearGradient id="' + gid + '" x1="0" y1="0" x2="0" y2="1">' +
            '<stop offset="0" stop-color="#fde68a"/><stop offset=".55" stop-color="#fbbf24"/>' +
            '<stop offset="1" stop-color="#d97706"/></linearGradient></defs>' +
            '<circle cx="80" cy="80" r="74" fill="url(#' + gid + ')" stroke="#92400e" stroke-width="4"/>' +
            '<circle cx="80" cy="80" r="62" fill="none" stroke="#92400e" stroke-width="5" stroke-dasharray="3.5 7" opacity=".55"/>' +
            '<circle cx="80" cy="80" r="52" fill="none" stroke="#92400e" stroke-width="3" opacity=".4"/>' +
            (face === "tails" ? MOON : STAR) +
            "</svg>"
        );
    }
    function callIconSvg(face) {
        if (face === "heads") {
            return (
                '<svg viewBox="0 0 48 48" aria-hidden="true">' +
                '<circle cx="24" cy="24" r="20" fill="#f59e0b" stroke="#92400e" stroke-width="2.5"/>' +
                '<path d="M24 16l2 5.3 5.6.3-4.4 3.6 1.5 5.4-4.7-3.1-4.7 3.1 1.5-5.4-4.4-3.6 5.6-.3z" fill="#92400e"/></svg>'
            );
        }
        return (
            '<svg viewBox="0 0 48 48" aria-hidden="true">' +
            '<circle cx="24" cy="24" r="20" fill="#cbd5e1" stroke="#475569" stroke-width="2.5"/>' +
            '<path d="M42 25.6A18 18 0 1 1 22.4 6 14 14 0 0 0 42 25.6z" fill="#475569"/></svg>'
        );
    }

    /* ---------- shell: shared HUD + board + overlays ---------- */
    const ui = createGameShell(root, {
      prefix: "cf-app",
      dataKey: "cf",
      category: context.category || META.category,
      boardClass: "cf-panel",
      hud: {
        keys: { score: "you", best: "record", turn: "first" },
        hiddenChips: ["bet"],
        values: { you: "0/" + TARGET, record: "0", first: "" },
      },
      info: [
        { raw: '<span class="gui-chip" data-status>Ready</span>' },
        { raw: '<span class="gui-chip">RIVAL <b data-hud="rival">0/' + TARGET + '</b></span>' },
        { raw: '<span class="gui-chip">LEFT <b data-hud="left">' + MAX_FLIPS + '</b></span>' },
        { raw: '<span class="gui-chip" data-hud="streak" hidden>STREAK 0</span>' },
        { raw: '<span class="gui-chip" data-chip>vs Bot</span>' },
      ],
      // Pilihan heads/tails dipindahkan ke modal `call`, bukan baris kontrol.
      controls: [],
      board: {
        type: "builder",
        build(board, { mk }) {
          const score = mk("div", { class: "cf-score" }, board);
          for (const i of [0, 1]) {
            const seat = mk("div", { class: "cf-seat", "data-seat": String(i) }, score);
            const top = mk("div", { class: "cf-seat-top" }, seat);
            mk("span", { "data-name": "" }, top);
            mk("span", { class: "cf-tag", "data-tag": "", hidden: "" }, top);
            mk("span", { class: "cf-turn" }, top);
            const big = mk("div", { class: "cf-big" }, seat);
            mk("b", { "data-score": "" }, big);
            mk("span", { text: "/" + TARGET }, big);
            mk("div", { class: "cf-mini", "data-mini": "" }, seat);
            mk("div", { class: "cf-dots", "data-dots": "" }, seat);
            mk("div", { class: "cf-rec", "data-rec": "", hidden: "" }, seat);
          }
          const scene = mk("div", { class: "cf-scene" }, board);
          mk("div", { class: "cf-shadow", "data-el": "shadow" }, scene);
          const coin = mk("div", { class: "cf-coin3d", "data-el": "coin", "data-act": "flip", role: "button", "aria-label": "Flip the coin" }, scene);
          mk("div", { class: "cf-side cf-front" }, coin).insertAdjacentHTML("beforeend", coinFaceSvg("heads", "cfGoldH" + uid));
          mk("div", { class: "cf-side cf-back" }, coin).insertAdjacentHTML("beforeend", coinFaceSvg("tails", "cfGoldT" + uid));
          mk("div", { class: "cf-face", "data-el": "face", text: "HEADS" }, board);
          mk("div", { class: "cf-peek", "data-el": "peek", hidden: "" }, board);
          mk("div", { class: "cf-banner", "data-el": "banner", "aria-live": "polite" }, board);
          return { coin };
        },
      },
      overlays: {
        call: {
          title: "Call it",
          body:
            '<p class="cf-pick-hint" data-call-hint>Pick heads or tails, then flip.</p>' +
            '<div class="cf-pick" role="group" aria-label="Choose heads or tails">' +
            '<button class="gui-btn cf-pick-btn" type="button" data-call="heads" aria-label="Call heads (1)"><span class="gui-btn-label">Heads</span></button>' +
            '<button class="gui-btn cf-pick-btn" type="button" data-call="tails" aria-label="Call tails (2)"><span class="gui-btn-label">Tails</span></button>' +
            "</div>",
          note: "1 / 2 to choose · Space to flip",
          primary: "Flip", primaryAction: "flip", primaryAttrs: ' data-flip-primary',
        },
        over: {
          title: '<span data-over-title></span>',
          body: '<p><span data-over-sub></span></p>',
          note: "R to restart",
          primary: "Restart", primaryAction: "restart", primaryAttrs: ' data-restart-label',
          actions: [{ label: "Exit game", attrs: ' data-exit' }],
        },
        pause: {
          title: "Paused",
          primary: "Resume", primaryAction: "resume",
        },
        cheats: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "cheats-close",
          note: "C to close",
          toggles: [
            { key: "cheat", value: "peek", label: "Peek next flip" },
            { key: "cheat", value: "rig", label: "Rig next flip" },
            { key: "cheat", value: "lucky", label: "Lucky coin" },
            { key: "cheat", value: "jinx", label: "Jinx the bot", attrs: ' data-jinx-row' },
            { key: "cheat", value: "flips", label: "+4 flips" },
            { key: "cheat", value: "win", label: "Instant win" },
          ],
        },
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Desktop", items: [
              'The <b>Call it</b> modal opens on your turn · <span class="gui-kbd">1</span> heads · <span class="gui-kbd">2</span> tails.',
              '<span class="gui-kbd">Space</span> / <span class="gui-kbd">Enter</span> flip · <span class="gui-kbd">R</span> restart.',
              '<span class="gui-kbd">H</span> help · <span class="gui-kbd">C</span> cheats · <span class="gui-kbd">P</span> / <span class="gui-kbd">Esc</span> pause.',
            ] },
            { title: "Mobile", items: [
              "Tap Heads or Tails in the Call it modal, then tap Flip.",
            ] },
            { title: "Rules", items: [
              "Race to 8 correct calls within 12 flips each; a toss decides who starts.",
              "Turns alternate; a correct call scores, a miss does not.",
              "First to 8 wins; if both run out, the higher score wins (draw possible).",
              "Your best streak is saved on this device.",
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
      },
    });

    /* alias legacy conventions onto kit-generated controls */
    root.querySelectorAll("[data-ui-action]").forEach((b) => { b.dataset.act = b.dataset.uiAction; });
    root.querySelectorAll("[data-ov]").forEach((el) => { el.dataset.el = el.dataset.ov; });
    root.querySelectorAll("[data-restart]").forEach((b) => { b.dataset.restartLabel = ""; });
    root.querySelectorAll("[data-call]").forEach((b) => {
      b.classList.add("cf-call");
      const label = b.querySelector(".gui-btn-label");
      if (label) label.insertAdjacentHTML("beforebegin", callIconSvg(b.dataset.call));
    });
    root.querySelectorAll("[data-ov='cheats'] .gui-toggle").forEach((b) => {
      if (b.firstChild && b.firstChild.nodeType === 3) {
        const label = document.createElement("span");
        label.className = "gui-btn-label";
        label.textContent = b.firstChild.textContent;
        b.firstChild.replaceWith(label);
      }
    });
    const cheatDot = document.createElement("span");
    cheatDot.className = "cf-cheat-dot";
    cheatDot.dataset.cheatDot = "";
    cheatDot.hidden = true;
    $hudCheats().appendChild(cheatDot);
    function $hudCheats() { return root.querySelector("[data-gui-hud] [data-cheats]"); }
    /* ---------- refs ---------- */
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
            // iconSVG mengembalikan markup: outerHTML mengurai sebagai elemen,
            // replaceWith(string) akan menyisipkan teks SVG mentah.
            if (svg) svg.outerHTML = iconSVG(icon, { size: 14 });
        }
        if (active !== undefined) b.classList.toggle("on", active);
        if (disabled !== undefined) b.disabled = disabled;
    };

    const statusEl = $("[data-status]");
    const chipEl = $("[data-chip]");
    const coinEl = $('[data-el="coin"]');
    const shadowEl = $('[data-el="shadow"]');
    const faceEl = $('[data-el="face"]');
    const peekEl = $('[data-el="peek"]');
    const bannerEl = $('[data-el="banner"]');
    const callEl = $('[data-el="call"]');
    const callHint = $("[data-call-hint]");
    const overEl = $('[data-el="over"]');
    const overTitle = $("[data-over-title]");
    const overSub = $("[data-over-sub]");
    const pauseEl = $('[data-el="pause"]');
    const cheatsEl = $('[data-el="cheats"]');
    const helpEl = $('[data-el="help"]');
    const pauseBtn = $("[data-pause]");
    const jinxRow = $("[data-jinx-row]");
    const hud = {
        you: $('[data-hud="you"]'),
        rival: $('[data-hud="rival"]'),
        left: $('[data-hud="left"]'),
        first: $('[data-hud="first"]'),
        streak: $('[data-hud="streak"]'),
        record: $('[data-hud="record"]'),
    };
    const flipBtn = $("[data-flip-primary]");
    const callBtns = Array.prototype.slice.call(root.querySelectorAll(".cf-call"));
    const cheatBtns = Array.prototype.slice.call(root.querySelectorAll("[data-cheat]"));
    const restartBtns = Array.prototype.slice.call(root.querySelectorAll("[data-restart-label]"));
    const seatRefs = Array.prototype.slice.call(root.querySelectorAll(".cf-seat")).map((el) => ({
        el,
        name: el.querySelector("[data-name]"),
        tag: el.querySelector("[data-tag]"),
        score: el.querySelector("[data-score]"),
        mini: el.querySelector("[data-mini]"),
        dots: el.querySelector("[data-dots]"),
        rec: el.querySelector("[data-rec]"),
    }));

    /* ---------- state & aturan (host-authoritative) ---------- */
    function mkSeat() {
        return {
            correct: 0, used: 0, streak: 0, best: 0, budget: MAX_FLIPS,
            history: [], next: rollFace(),
            rig: false, lucky: false, jinx: false, peek: false,
        };
    }
    function freshState() {
        // posisi duduk acak saat online: host bisa jadi P1 atau P2
        const hostSeat = online ? (Math.random() < 0.5 ? 0 : 1) : 0;
        return {
            roundId: Date.now(),
            seq: 0,
            phase: "call", // call | flipping | over
            first: Math.random() < 0.5 ? 0 : 1, // lempar koin: siapa jalan duluan
            turn: 0,
            winner: null, // 0 | 1 | "draw"
            seatMap: [hostSeat, 1 - hostSeat], // [seat host, seat guest]
            target: TARGET,
            seats: [mkSeat(), mkSeat()],
            pending: null,
            lastResult: null,
        };
    }
    function mySeat() { return state ? state.seatMap[playerIndex] : 0; }
    function seatLabel(s) {
        if (s === mySeat()) return online ? String(playerName || "You").slice(0, 12) : "You";
        return online ? "Rival" : "Bot";
    }
    function computeOutcome(S, call) {
        if (S.lucky || S.rig) return call;
        if (S.jinx) return opposite(call);
        return S.next;
    }
    function canAct() {
        return Boolean(state) && !destroyed && !paused && !helpOpen && !cheatOpen &&
            state.phase === "call" && state.winner === null &&
            state.turn === mySeat() && !awaiting;
    }

    function applyAction(action, actor) {
        if (!state || !action || typeof action !== "object") return;
        if (action.type === "restart") { resetGame(); return; }
        if (state.phase === "over" || state.winner !== null) return;
        const seat = state.seatMap[actor];
        const S = state.seats[seat];

        if (action.type === "flip") {
            if (state.phase !== "call" || state.turn !== seat) return;
            const call = action.call;
            if (call !== "heads" && call !== "tails") return;
            if (S.used >= S.budget) return;
            state.pending = { seat, call, outcome: computeOutcome(S, call) };
            state.seq++;
            state.phase = "flipping";
            publish();
            const token = state.seq;
            cancelTimer(resolveTimer);
            resolveTimer = schedule(RESOLVE_DELAY, () => {
                if (state && state.phase === "flipping" && state.seq === token) resolvePending();
            });
            return;
        }

        if (action.type === "cheat") {
            if (state.phase === "flipping") return;
            switch (action.key) {
                case "peek": S.peek = true; break;
                case "rig": S.rig = true; break;
                case "lucky": S.lucky = !S.lucky; break;
                case "jinx":
                    if (online) return;
                    state.seats[1].jinx = !state.seats[1].jinx;
                    break;
                case "flips": S.budget += 4; break;
                case "win":
                    S.correct = state.target;
                    state.winner = seat;
                    state.phase = "over";
                    break;
                default: return;
            }
            publish();
        }
    }

    function resolvePending() {
        const p = state.pending;
        if (!p) return;
        const S = state.seats[p.seat];
        const hit = p.call === p.outcome;
        S.used++;
        S.history.push(hit);
        if (hit) {
            S.correct++;
            S.streak++;
            if (S.streak > S.best) S.best = S.streak;
        } else {
            S.streak = 0;
        }
        S.rig = false;
        S.peek = false;
        S.next = rollFace();
        state.lastResult = { seat: p.seat, call: p.call, outcome: p.outcome, hit };
        state.pending = null;

        if (S.correct >= state.target) {
            state.winner = p.seat;
            state.phase = "over";
        } else {
            const aOut = state.seats[0].used >= state.seats[0].budget;
            const bOut = state.seats[1].used >= state.seats[1].budget;
            if (aOut && bOut) {
                const c0 = state.seats[0].correct, c1 = state.seats[1].correct;
                state.winner = c0 > c1 ? 0 : c1 > c0 ? 1 : "draw";
                state.phase = "over";
            } else {
                const otherSeat = 1 - p.seat;
                const otherOut = state.seats[otherSeat].used >= state.seats[otherSeat].budget;
                state.turn = otherOut ? p.seat : otherSeat;
                state.phase = "call";
            }
        }
        publish();
    }

    function resetGame() {
        cancelTimer(resolveTimer);
        cancelTimer(botTimer);
        if (currentAnim) { currentAnim.cancel(); currentAnim = null; }
        state = freshState();
        state.turn = state.first;
        myCall = null;
        awaiting = false;
        animSeq = 0;
        lastRound = state.roundId;
        setCoinBase("heads");
        publish();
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
        applyAction(action, playerIndex);
    }

    /* ---------- bot (mode ai) ---------- */
    function maybeScheduleBot() {
        cancelTimer(botTimer);
        if (online || !state || state.phase !== "call" || state.winner !== null) return;
        if (state.turn !== state.seatMap[1]) return;
        const round = state.roundId, seq = state.seq;
        botTimer = schedule(750 + Math.random() * 650, () => {
            if (!state || state.roundId !== round || state.seq !== seq) return;
            if (state.phase !== "call" || state.turn !== state.seatMap[1]) return;
            applyAction({ type: "flip", call: rollFace() }, 1);
        });
    }

    /* ---------- animasi koin (satu putaran mulus, tanpa double-spin) ---------- */
    function setCoinBase(f) {
        baseRot = f === "tails" ? 180 : 0;
        coinEl.style.transform = "rotateX(" + baseRot + "deg)";
        faceEl.textContent = f.toUpperCase();
    }
    function startFlipAnim(outcome) {
        animSeq = state.seq;
        const targetBase = outcome === "tails" ? 180 : 0;
        const delta = ((targetBase - baseRot) % 360 + 360) % 360;
        const total = reduced ? (delta || 360) : 1080 + delta;
        const dur = reduced ? 240 : FLIP_MS;
        const ease = "cubic-bezier(.32,.05,.22,1)";
        if (currentAnim) { currentAnim.cancel(); currentAnim = null; }
        faceEl.textContent = "\u2026";
        const anim = coinEl.animate(
            [
                { transform: "rotateX(" + baseRot + "deg) translateY(0) scale(1)" },
                { transform: "rotateX(" + (baseRot + total / 2) + "deg) translateY(-54px) scale(1.05)", offset: 0.5 },
                { transform: "rotateX(" + (baseRot + total) + "deg) translateY(0) scale(1)" },
            ],
            { duration: dur, easing: ease, fill: "forwards" },
        );
        shadowAnim = shadowEl.animate(
            [
                { transform: "scaleX(1)", opacity: 0.5 },
                { transform: "scaleX(.55)", opacity: 0.22, offset: 0.5 },
                { transform: "scaleX(1)", opacity: 0.5 },
            ],
            { duration: dur, easing: ease },
        );
        currentAnim = anim;
        anim.onfinish = () => {
            baseRot = targetBase;
            coinEl.style.transform = "rotateX(" + baseRot + "deg)";
            faceEl.textContent = outcome.toUpperCase();
            if (currentAnim === anim) currentAnim = null;
            shadowAnim = null;
            anim.cancel(); // lepas fill:forwards, posisi sudah dipatok via style
            if (state && state.phase !== "flipping") {
                setCoinBase(state.lastResult ? state.lastResult.outcome : "heads");
            }
        };
        anim.oncancel = () => { if (currentAnim === anim) { currentAnim = null; shadowAnim = null; } };
    }

    function syncPauseButton() {
        setHudButton("pause", { label: paused ? "Resume" : "Pause", icon: paused ? "play" : "pause" });
        pauseBtn.setAttribute("title", paused ? "Resume (P)" : "Pause (P)");
    }

    /* ---------- render ---------- */
    function render() {
        if (destroyed) return;
        if (!state) {
            statusEl.textContent = "Waiting for host\u2026";
            chipEl.textContent = "\u2026";
            hud.you.textContent = "0/" + TARGET;
            hud.rival.textContent = "0/" + TARGET;
            hud.left.textContent = String(MAX_FLIPS);
            hud.first.textContent = "";
            hud.streak.textContent = "STREAK 0";
            hud.record.textContent = String(record);
            callBtns.forEach((b) => { b.disabled = true; });
            flipBtn.disabled = true;
            callEl.hidden = true;
            overEl.hidden = true;
            cheatsEl.hidden = !cheatOpen || helpOpen;
            pauseEl.hidden = !paused || helpOpen || cheatOpen;
            helpEl.hidden = !helpOpen;
            syncPauseButton();
            return;
        }
        if (state.roundId !== lastRound) {
            lastRound = state.roundId;
            animSeq = 0;
            myCall = null;
            awaiting = false;
            cheatOpen = false;
            if (currentAnim) { currentAnim.cancel(); currentAnim = null; }
            setCoinBase("heads");
        }

        const mine = mySeat();
        const myS = state.seats[mine];
        if (myS.best > record) {
            record = myS.best;
            try { localStorage.setItem(META.bestKey, String(record)); } catch (e) { }
        }

        chipEl.textContent = online ? "You are P" + (mine + 1) : "vs Bot";
        hud.you.textContent = myS.correct + "/" + state.target;
        hud.rival.textContent = state.seats[1 - mine].correct + "/" + state.target;
        hud.left.textContent = String(Math.max(0, myS.budget - myS.used));
        hud.first.textContent = seatLabel(state.first).toUpperCase();
        hud.streak.textContent = "STREAK " + myS.streak;
        hud.record.textContent = String(record);
        restartBtns.forEach((b) => {
            const label = b.querySelector(".gui-btn-label");
            if (label) label.textContent = online ? "Rematch" : "Restart";
            b.setAttribute("aria-label", online ? "Rematch" : "Restart");
            b.setAttribute("title", online ? "Rematch (R)" : "Restart (R)");
        });
        syncPauseButton();

        for (let s = 0; s < 2; s++) {
            const R = seatRefs[s], S = state.seats[s];
            R.name.textContent = seatLabel(s);
            R.tag.hidden = !online;
            R.tag.textContent = "P" + (s + 1);
            R.score.textContent = String(S.correct);
            R.mini.textContent = Math.max(0, S.budget - S.used) + " left \u00b7 streak " + S.streak;
            R.el.classList.toggle("active", state.phase !== "over" && state.turn === s);
            let dots = "";
            for (let i = 0; i < S.budget; i++) {
                const h = S.history[i];
                dots += '<span class="cf-dot' + (h === true ? " hit" : h === false ? " miss" : "") + '"></span>';
            }
            R.dots.innerHTML = dots;
            R.rec.hidden = s !== mine;
            if (s === mine) R.rec.textContent = "best " + S.best + " \u00b7 record " + record;
        }

        // status & banner
        if (state.phase === "over") {
            statusEl.textContent =
                state.winner === "draw" ? "Draw game" :
                    state.winner === mine ? "You win!" : seatLabel(state.winner) + " wins";
        } else if (state.phase === "flipping") {
            statusEl.textContent = "Coin in the air\u2026";
        } else {
            statusEl.textContent =
                state.turn === mine ? "Your turn \u2014 call it" :
                    online ? "Rival is calling\u2026" : "Bot is thinking\u2026";
        }
        const totalUsed = state.seats[0].used + state.seats[1].used;
        if (state.phase === "call" && state.turn === mine && myCall) {
            bannerEl.textContent = "You call " + myCall.toUpperCase();
            bannerEl.className = "cf-banner";
        } else if (state.lastResult) {
            const L = state.lastResult;
            bannerEl.textContent = cap(L.outcome) + " \u2014 " + seatLabel(L.seat) + (L.hit ? " called it" : " missed");
            bannerEl.className = "cf-banner " + (L.hit ? "good" : "bad");
        } else if (totalUsed === 0) {
            bannerEl.textContent = seatLabel(state.first) + " won the toss and goes first";
            bannerEl.className = "cf-banner";
        }

        // peek hanya untuk sisi sendiri
        const showPeek = myS.peek && state.phase !== "over";
        peekEl.hidden = !showPeek;
        if (showPeek) peekEl.textContent = "NEXT: " + myS.next.toUpperCase();

        // modal pilihan heads/tails: tampil hanya saat giliran player dan belum flip
        const ok = canAct();
        callEl.hidden = !ok;
        if (callHint) {
            callHint.textContent = myCall ? "You called " + myCall.toUpperCase() + " — hit Flip." : "Pick heads or tails, then flip.";
            callHint.classList.remove("bad");
        }
        callBtns.forEach((b) => {
            b.disabled = !ok;
            b.classList.toggle("sel", b.dataset.call === myCall);
            b.setAttribute("aria-pressed", b.dataset.call === myCall ? "true" : "false");
        });
        flipBtn.disabled = !ok || !myCall;

        // overlay hasil
        if (state.phase === "over") {
            const win = state.winner === mine;
            overTitle.textContent =
                state.winner === "draw" ? "Draw" : win ? "You win!" : seatLabel(state.winner) + " wins";
            overTitle.className = state.winner === "draw" ? "" : win ? "good" : "bad";
            overSub.textContent =
                seatLabel(mine) + " " + myS.correct + " \u2014 " +
                state.seats[1 - mine].correct + " " + seatLabel(1 - mine) +
                " \u00b7 " + totalUsed + " flips";
            overEl.hidden = helpOpen || cheatOpen || paused;
        } else {
            overEl.hidden = true;
        }

        // overlays: help > cheats > pause; all freeze the game
        pauseEl.hidden = !paused || helpOpen || cheatOpen;
        helpEl.hidden = !helpOpen;
        cheatsEl.hidden = !cheatOpen || helpOpen;
        jinxRow.hidden = online;
        const cheatOk = state.phase === "call";
        const setCheatState = (b, on) => {
            b.classList.toggle("on", on);
            const em = b.querySelector("em");
            if (em) em.textContent = on ? "ON" : "OFF";
            b.setAttribute("aria-pressed", on ? "true" : "false");
        };
        cheatBtns.forEach((b) => {
            const k = b.dataset.cheat;
            b.disabled = !cheatOk;
            if (k === "lucky") setCheatState(b, myS.lucky);
            else if (k === "jinx") setCheatState(b, state.seats[1].jinx);
            else if (k === "rig") setCheatState(b, myS.rig);
            else if (k === "peek") setCheatState(b, myS.peek);
        });
        cheatDot.hidden = !(myS.rig || myS.lucky || myS.peek || (!online && state.seats[1].jinx));

        // animasi: hanya sekali per seq flip
        if (state.phase === "flipping" && state.pending && state.seq !== animSeq) {
            startFlipAnim(state.pending.outcome);
        }
        if (state.phase !== "flipping" && !currentAnim) {
            setCoinBase(state.lastResult ? state.lastResult.outcome : "heads");
        }

        maybeScheduleBot();
    }

    /* ---------- input ---------- */
    function selectCall(c) {
        if (!canAct()) return;
        myCall = c;
        render();
        // Pindahkan fokus ke Flip agar Space/Enter langsung menekan tombol itu.
        if (document.activeElement && document.activeElement.classList.contains("cf-call")) {
            flipBtn.focus();
        }
    }
    function tryFlip() {
        if (!canAct()) return;
        if (!myCall) {
            if (callHint) {
                callHint.textContent = "Pick heads or tails first.";
                callHint.classList.add("bad");
            }
            return;
        }
        if (online && !room.isHost) { awaiting = true; render(); }
        submitAction({ type: "flip", call: myCall });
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
        submitAction({ type: "restart" });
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
            if (a === "flip") { tryFlip(); return; }
            if (a === "restart") { restartGame(); return; }
            if (a === "pause" || a === "resume") { togglePause(false); return; }
            if (a === "cheats") { toggleCheats(); return; }
            if (a === "cheats-close") { toggleCheats(false); return; }
            if (a === "help-close") { toggleHelp(false); return; }
        }
        const cb = t.closest("[data-call]");
        if (cb) { selectCall(cb.dataset.call); return; }
        const ch = t.closest("[data-cheat]");
        if (ch && !paused && !helpOpen) { submitAction({ type: "cheat", key: ch.dataset.cheat }); }
    }

    function onKey(e) {
        if (destroyed) return;
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        const t = e.target;
        if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
        const code = e.code || "";
        const k = (e.key || "").toLowerCase();
        if (e.repeat) return; // tahan tombol tidak memicu aksi berulang

        /* prioritas UI: help → cheats → pause/Escape → restart → aksi game */
        if (code === "KeyH" || k === "h") { toggleHelp(); e.preventDefault(); return; }
        if (code === "KeyC" || k === "c") { if (!helpOpen) toggleCheats(); e.preventDefault(); return; }
        if (code === "KeyP" || code === "Escape" || k === "p" || k === "escape") {
            if (helpOpen) toggleHelp(false);
            else if (cheatOpen) toggleCheats(false);
            else togglePause();
            e.preventDefault(); return;
        }
        if (code === "KeyR" || k === "r") { if (state) restartGame(); e.preventDefault(); return; }
        if (helpOpen || cheatOpen || !state) return;
        if (paused) {
            if (code === "Space" || code === "Enter") { togglePause(false); e.preventDefault(); }
            return;
        }
        if (code === "Digit1" || code === "Numpad1" || k === "1") { selectCall("heads"); e.preventDefault(); return; }
        if (code === "Digit2" || code === "Numpad2" || k === "2" || code === "KeyT") { selectCall("tails"); e.preventDefault(); return; }
        if (code === "Space" || code === "Enter") {
            if (t && t.closest && t.closest("button")) return;
            e.preventDefault();
            tryFlip();
        }
    }

    root.addEventListener("click", handleClick);
    document.addEventListener("keydown", onKey);
    syncFreeze();

    /* ---------- wiring ---------- */
    if (online) {
        offs.push(room.onRoom((nextRoom) => { roomData = nextRoom; render(); }));
        if (room.isHost) {
            state = freshState();
            state.turn = state.first;
            publish();
            offs.push(room.onAction((action) => applyAction(action, 1)));
        } else {
            render();
            offs.push(room.onState((nextState) => { state = nextState; awaiting = false; render(); }));
        }
    } else {
        state = freshState();
        state.turn = state.first;
        render();
    }

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"coin-flip"));
            destroyed = true;
            root.removeEventListener("click", handleClick);
            document.removeEventListener("keydown", onKey);
            cancelTimer(resolveTimer);
            cancelTimer(botTimer);
            if (currentAnim) { currentAnim.cancel(); currentAnim = null; }
            if (shadowAnim) { try { shadowAnim.cancel(); } catch (e) { } shadowAnim = null; }
            timers.clear();
            for (const off of offs) {
                if (typeof off === "function") { try { off(); } catch (e) { } }
            }
        },
    };
}
/* ==== GAME: escape-room.js ==== */
/* Escape Room — petualangan singleplayer: kumpulkan petunjuk, buka pintu.
   Level dibangkitkan acak & divalidasi selalu bisa diselesaikan.        
   ✨ Improved: 3D design, detailed furniture, visual effects, bottom inventory bar */

import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- escape-room (.er-) — gameplay CSS (migrated to UI kit) ---- */
.game-app[data-er]{color:var(--gui-ink);font:600 11px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace;-webkit-user-select:none;user-select:none}
.game-app[data-er].game-fill>.game-panel.er-panel[data-board]{position:relative;display:flex;flex-direction:column;flex:1 1 auto;min-height:0;width:100%;padding:56px 8px 8px;border:1px solid var(--gui-line);border-radius:12px;overflow:hidden;background:#10151d;box-sizing:border-box}
.game-app[data-er].game-fill>.game-panel.er-panel[data-board]:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px)}
.game-app[data-er] [data-board] .gui-board-top{z-index:3}
.game-app[data-er] [data-board] .gui-ov{z-index:4}
.er-scene-wrapper{position:relative;flex:1 1 auto;min-height:0;width:100%;display:flex;align-items:center;justify-content:center;overflow:hidden;perspective:1400px;transform-style:preserve-3d;padding-bottom:4px}
.er-scene{display:block;width:100%;height:100%;max-height:100%;touch-action:none;transform:rotateX(3deg) rotateY(0deg);transform-origin:center bottom;transition:transform .4s cubic-bezier(.4,0,.2,1);filter:drop-shadow(0 15px 35px rgba(0,0,0,.5));background:radial-gradient(ellipse at center,#1a2235 0%,#0a0f16 100%);border-radius:12px}
.er-obj{cursor:pointer;transform-box:fill-box;transform-origin:center;transition:filter .25s ease,transform .25s ease}
.er-obj *{transform-box:fill-box;transform-origin:center}
.er-obj:hover{filter:brightness(1.15) drop-shadow(0 0 12px rgba(94,234,212,.6))}
.er-obj.er-sel{filter:brightness(1.25) drop-shadow(0 0 18px rgba(94,234,212,.8)) drop-shadow(0 0 4px #5eead4)}
.er-lab{fill:#667089;font-size:10px;font-family:inherit}
.er-sel .er-lab{fill:var(--gui-accent)}
.er-tiny{fill:var(--gui-accent);font-size:10px;letter-spacing:2px;font-family:inherit}
.er-locki{stroke:#8b93a7;stroke-width:1.5;fill:none}
.er-dot{fill:var(--gui-accent);animation:erPulse 2s ease-in-out infinite}
.er-drawer,.er-cushion,.er-ventgrid,.er-doorpanel{transition:transform .5s ease,opacity .5s}
.er-open .er-drawer{transform:translateX(16px)}
.er-looted .er-cushion{transform:rotate(-9deg) translateY(-3px)}
.er-open .er-ventgrid{transform:rotate(-14deg) translate(4px,6px);opacity:.45}
.er-toast{position:absolute;top:60px;left:50%;transform:translateX(-50%) translateY(-10px);z-index:5;max-width:88%;padding:8px 16px;border:1px solid var(--gui-line);border-radius:999px;background:#111831ee;color:var(--gui-ink);font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;pointer-events:none;opacity:0;transition:opacity .3s cubic-bezier(.4,0,.2,1),transform .3s cubic-bezier(.4,0,.2,1)}
.er-toast.show{opacity:1;transform:translateX(-50%) translateY(0)}
.er-ap{display:inline-flex;gap:4px;margin-left:4px;vertical-align:middle}
.er-ap i{width:7px;height:7px;border-radius:50%;background:var(--gui-line)}
.er-ap i.on{background:var(--gui-accent)}
.er-item{min-height:28px;padding:4px 9px;border:1px solid var(--gui-line);border-radius:8px;background:var(--gui-surface);color:var(--gui-ink);font:inherit;font-size:10px;cursor:pointer}
.er-item.armed{border-color:var(--gui-accent);box-shadow:0 0 0 1px var(--gui-accent);color:var(--gui-accent)}
.er-none{color:var(--gui-muted);font-size:10px}
.er-win{color:var(--gui-green)}
.er-lose{color:var(--gui-red)}
.er-lvrow{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;margin:0}
.er-lv{min-width:44px;min-height:44px;padding:8px;border:1px solid var(--gui-line);border-radius:9px;background:var(--gui-surface);color:var(--gui-ink);font:inherit;font-size:13px;font-weight:700;cursor:pointer}
.er-lv.on{border-color:var(--gui-accent);color:var(--gui-accent);background:var(--gui-accent-soft)}
.er-digitbar{display:flex;gap:8px;justify-content:center;margin-bottom:4px}
.er-digitbar span{width:40px;height:48px;display:grid;place-items:center;border:1px solid var(--gui-line);border-radius:10px;background:var(--gui-surface-soft);color:var(--gui-ink);font-size:22px;font-weight:700;font-variant-numeric:tabular-nums}
.er-padgrid{display:grid;grid-template-columns:repeat(3,minmax(0,64px));gap:8px;justify-content:center;margin:8px 0}
.er-padgrid button{min-height:44px;border:1px solid var(--gui-line);border-radius:9px;background:var(--gui-surface);color:var(--gui-ink);font:inherit;font-size:15px;font-weight:700;cursor:pointer}
.er-padgrid button:hover{border-color:var(--gui-accent)}
.er-list{margin:0;padding-left:18px;text-align:left;font-size:12px;line-height:1.8;color:var(--gui-ink)}
.er-list b{color:var(--gui-accent);font-weight:700}
.er-list .dim{color:var(--gui-muted)}
.er-code{margin-bottom:8px;color:var(--gui-accent);font-size:15px;font-weight:700;letter-spacing:4px}
.er-bottom-bar{position:relative;flex:0 0 auto;width:100%;background:linear-gradient(180deg,rgba(16,21,29,.85) 0%,rgba(10,15,22,.98) 100%);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);border:1px solid #2a3140;border-top:1px solid rgba(94,234,212,.15);border-radius:12px;padding:10px 14px;display:flex;align-items:center;gap:12px;margin-top:8px;box-shadow:0 -4px 20px rgba(0,0,0,.3),inset 0 1px 0 rgba(255,255,255,.05);flex-wrap:wrap;box-sizing:border-box}
.er-bottom-section{display:flex;align-items:center;gap:8px}
.er-bottom-label{font-size:10px;color:#667089;text-transform:uppercase;letter-spacing:.5px;font-weight:600;display:flex;flex-direction:column;gap:4px}
.er-clue-progress{display:flex;gap:5px;align-items:center}
.er-clue-dot{width:14px;height:14px;border-radius:50%;background:#161c28;border:2px solid #2a3140;transition:all .4s cubic-bezier(.4,0,.2,1);position:relative}
.er-clue-dot.found{background:#5eead4;border-color:#5eead4;box-shadow:0 0 12px #5eead4,0 0 4px #5eead4;animation:erDotPop .5s ease-out}
.er-inv-slot{width:48px;height:48px;border:2px solid #2a3140;border-radius:10px;background:linear-gradient(135deg,#161c28 0%,#0f1520 100%);display:flex;align-items:center;justify-content:center;font-size:24px;cursor:pointer;transition:all .2s cubic-bezier(.4,0,.2,1);position:relative;box-shadow:inset 0 1px 2px rgba(0,0,0,.4)}
.er-inv-slot.empty{opacity:.4;cursor:default}
.er-inv-slot.armed{border-color:#5eead4;box-shadow:0 0 0 2px rgba(94,234,212,.3),0 0 15px rgba(94,234,212,.5),inset 0 0 10px rgba(94,234,212,.1);transform:translateY(-3px) scale(1.05);background:linear-gradient(135deg,#1a2a35 0%,#0f1a25 100%)}
.er-inv-slot.armed::after{content:'✓';position:absolute;bottom:-4px;right:-4px;background:#5eead4;color:#0a0f16;width:18px;height:18px;border-radius:50%;font-size:11px;display:flex;align-items:center;justify-content:center;font-weight:bold;border:2px solid #0a0f16}
.er-inv-slot:not(.empty):hover{border-color:#5eead4;transform:translateY(-2px);box-shadow:0 4px 12px rgba(94,234,212,.2)}
.er-inv-slot .er-inv-label{position:absolute;bottom:-22px;left:50%;transform:translateX(-50%);font-size:9px;color:#8b93a7;white-space:nowrap;opacity:0;transition:opacity .2s;pointer-events:none}
.er-inv-slot:hover .er-inv-label{opacity:1}
.er-action-btn{width:40px;height:40px;border:1px solid #2a3140;border-radius:8px;background:#161c28;color:#8b93a7;cursor:pointer;display:flex;align-items:center;justify-content:center;transition:all .2s;font-size:16px}
.er-action-btn:hover{border-color:#5eead4;color:#5eead4;background:#1b2130}
.er-divider{width:1px;height:32px;background:linear-gradient(180deg,transparent,#2a3140,transparent)}
.er-particle{pointer-events:none;animation:erParticleFly var(--duration,1s) cubic-bezier(.25,.46,.45,.94) forwards}
.er-uv-beam{animation:erUvSweep 1.2s ease-out;pointer-events:none}
.er-ambient-glow{animation:erAmbient 4s ease-in-out infinite}
.er-obj.er-fx-clue{animation:erCluePulse .8s ease-out}
.er-obj.er-fx-item{animation:erItemBounce .6s ease-out}
.er-obj.er-fx-unlock{animation:erUnlockFlash .8s ease-out}
.er-obj.er-fx-deny{animation:erDenyShake .4s ease-out}
.er-fx-uv{animation:erGlow 1s ease}
.er-fx-win .er-doorpanel{animation:erDoor 1s ease forwards}
.er-fx-badcode{animation:erBadCode .4s ease-out}
@keyframes erCluePulse{0%{filter:brightness(1)}40%{filter:brightness(2.5) drop-shadow(0 0 30px #5eead4) drop-shadow(0 0 60px #5eead4)}100%{filter:brightness(1.25) drop-shadow(0 0 18px rgba(94,234,212,.8))}}
@keyframes erItemBounce{0%,100%{transform:translateY(0)}30%{transform:translateY(-8px)}60%{transform:translateY(-3px)}}
@keyframes erUnlockFlash{0%{filter:brightness(1)}50%{filter:brightness(3) drop-shadow(0 0 20px #fbbf24)}100%{filter:brightness(1.15)}}
@keyframes erDenyShake{0%,100%{transform:translateX(0)}20%{transform:translateX(-6px)}40%{transform:translateX(6px)}60%{transform:translateX(-4px)}80%{transform:translateX(4px)}}
@keyframes erParticleFly{0%{opacity:1;transform:translate(0,0) scale(1) rotate(0deg)}100%{opacity:0;transform:translate(var(--dx,0px),var(--dy,-100px)) scale(.3) rotate(var(--rot,180deg))}}
@keyframes erUvSweep{0%{opacity:0;transform:scale(.5)}50%{opacity:.8}100%{opacity:0;transform:scale(1.5)}}
@keyframes erAmbient{0%,100%{opacity:.3}50%{opacity:.5}}
@keyframes erDotPop{0%{transform:scale(0)}50%{transform:scale(1.4)}100%{transform:scale(1)}}
@keyframes erBadCode{0%,100%{transform:translateX(0)}10%,50%,90%{transform:translateX(-4px)}30%,70%{transform:translateX(4px)}}
@keyframes erPulse{0%,100%{opacity:.35}50%{opacity:1}}
@keyframes erGlow{0%,100%{filter:none}50%{filter:drop-shadow(0 0 10px rgba(94,234,212,.9))}}
@keyframes erDoor{to{transform:perspective(600px) rotateY(-62deg);opacity:.55}}
@media (max-width:640px){
.game-app[data-er].game-fill>.game-panel.er-panel[data-board]{flex:0 0 auto;min-height:min(70dvh,620px);padding-top:52px}
.game-app[data-er].game-fill>.game-panel.er-panel[data-board]:has(.gui-ov:not([hidden])){min-height:min(70dvh,620px)}
.er-scene-wrapper{flex:0 0 auto;min-height:0}
.er-scene{height:auto;aspect-ratio:720/440}
.er-item{min-height:32px}
.er-bottom-bar{gap:8px;padding:8px 10px}
.er-inv-slot{width:42px;height:42px;font-size:20px}
.er-action-btn{width:36px;height:36px;font-size:14px}
}
@media (prefers-reduced-motion:reduce){.er-obj,.er-drawer,.er-cushion,.er-ventgrid,.er-doorpanel,.er-toast,.er-particle,.er-inv-slot,.er-action-btn,.er-clue-dot{transition:none}.er-dot,.er-obj.er-fx-clue,.er-obj.er-fx-item,.er-obj.er-fx-unlock,.er-obj.er-fx-deny,.er-fx-uv,.er-fx-win .er-doorpanel,.er-fx-badcode,.er-particle,.er-uv-beam,.er-ambient-glow,.er-clue-dot.found{animation:none}}
`;


export const META = {
    id: "escape-room",
    name: "Escape Room",
    category: "adventure",
    catLabel: "Adventure",
    desc: "Ruang terkunci dengan kode acak — kumpulkan petunjuk dan keluar sebelum giliran habis.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="26" y="8" width="16" height="32" rx="2"/><circle cx="38" cy="26" r="1.6"/><path d="M26 14H8M6 14v-4h2v4"/><circle cx="16" cy="28" r="8"/><path d="M16 24v4l3 2"/></svg>',
    bg: ["#99f6e4", "#2dd4bf"],
    bestKey: "escapeRoomCampaign_v1",
};

/* ---------------- aturan murni ---------------- */
const AP_TURN = 3;
const MAX_ROUNDS = 30;
const CAMPAIGN_LEVELS = 100;
const PROGRESS_KEY = "escapeRoomCampaign_v1";
const OLD_PROGRESS_KEYS = ["escapeRoomBest", "escapeRoomBestTime"];
const CARRIER_LABEL = { clock: "Jam", books: "Buku merah", blooms: "Bunga", desk: "Laci meja", vent: "Ventilasi", safe: "Brankas", poster: "Poster" };
const CARRIER_ICON = { clock: "🕒", books: "📕", blooms: "🌸", desk: "🗄️", vent: "🪟", safe: "🔒", poster: "🖼️" };
const OBJ_LABEL = { door: "pintu", painting: "lukisan", poster: "poster", clock: "jam", books: "rak buku", blooms: "tanaman", desk: "laci meja", vent: "ventilasi", safe: "brankas", rug: "karpet", sofa: "sofa", bin: "tempat sampah" };

function clearLegacyProgress() {
    try { for (const k of OLD_PROGRESS_KEYS) localStorage.removeItem(k); } catch (_) {}
}
function loadProgress() {
    clearLegacyProgress();
    try {
        const raw = JSON.parse(localStorage.getItem(PROGRESS_KEY) || "null");
        if (raw && raw.schemaVersion === 1) {
            return {
                schemaVersion: 1,
                unlocked: Math.max(1, Math.min(CAMPAIGN_LEVELS + 9999, parseInt(raw.unlocked, 10) || 1)),
                bestLevel: Math.max(0, parseInt(raw.bestLevel, 10) || 0),
                bestTurns: Math.max(0, parseInt(raw.bestTurns, 10) || 0),
            };
        }
    } catch (_) {}
    return { schemaVersion: 1, unlocked: 1, bestLevel: 0, bestTurns: 0 };
}
function saveProgress(p) {
    try {
        localStorage.setItem(PROGRESS_KEY, JSON.stringify({
            schemaVersion: 1,
            unlocked: Math.max(1, Math.min(CAMPAIGN_LEVELS + 9999, p.unlocked | 0)),
            bestLevel: Math.max(0, p.bestLevel | 0),
            bestTurns: Math.max(0, p.bestTurns | 0),
        }));
    } catch (_) {}
}

const LEVEL_THEMES = [
    "Ruang Belajar", "Kantor", "Arsip", "Galeri", "Brankas Bawah Tanah",
    "Lobi Hotel", "Laboratorium", "Perpustakaan", "Studio Seni", "Ruang Kontrol",
    "Gudang Tua", "Kabinet Rahasia", "Ruang Musik", "Observatorium", "Bengkel",
    "Ruang Peta", "Apotek Lama", "Ruang Arsip Rahasia", "Kamar Kapten", "Ruang Jam",
];
function levelName(n) {
    const id = Math.max(1, n | 0);
    if (id <= CAMPAIGN_LEVELS) return LEVEL_THEMES[(id - 1) % LEVEL_THEMES.length] + " " + id;
    return "Endless Room " + id;
}
const ITEM_LABEL = { key: "Kunci", screwdriver: "Obeng", crowbar: "Linggis", uv: "Senter UV" };
const ITEM_ICON = { key: "🔑", screwdriver: "🪛", crowbar: "🧰", uv: "🔦" };
const CONTAINER_REQ = { desk: "key", vent: "screwdriver", safe: "crowbar" };
const FREE_SOURCES = ["rug", "sofa", "bin"];
const FREE_CARRIERS = ["clock", "books", "blooms"];
const NAV_ORDER = ["painting", "poster", "clock", "books", "vent", "desk", "safe", "blooms", "sofa", "bin", "rug", "door"];
const BLOOM_POS = [[524, 262], [548, 252], [572, 254], [596, 264], [536, 240], [566, 236], [590, 242], [548, 228], [578, 226]];

function mulberry32(a) {
    return function () {
        a |= 0; a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t ^ 14)) >>> 0) / 4294967296;
    };
}
const ri = (rng, n) => Math.floor(rng() * n);
const pick = (rng, arr) => arr[ri(rng, arr.length)];
function shuffle(rng, arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = ri(rng, i + 1);[a[i], a[j]] = [a[j], a[i]]; }
    return a;
}

function clueFor(rng, carrier, digit, level) {
    if (carrier === "clock") return { digit, text: "Jam berhenti tepat di angka " + digit + "." };
    if (carrier === "books") return { digit, text: digit + " punggung buku berwarna merah." };
    if (carrier === "blooms") return { digit, text: digit + " bunga sedang mekar." };
    if (carrier === "poster") {
        return level >= 5
            ? { digit, text: "Coretan UV: " + "|".repeat(digit) + " (" + digit + " goresan)." }
            : { digit, text: "Tinta UV memunculkan angka " + digit + "." };
    }
    if (level <= 1) return { digit, text: "Secarik kertas: angka " + digit + "." };
    const r = rng();
    if (r < 0.45) { const a = ri(rng, digit + 1); return { digit, text: "Catatan: '" + a + " + " + (digit - a) + "'." }; }
    if (r < 0.8 || level < 3) { const b = 1 + ri(rng, 9); return { digit, text: "Catatan: '" + (digit + b) + " − " + b + "'." }; }
    return { digit, text: "Catatan: 'setengah dari " + digit * 2 + "'." };
}

function clueForStatic(carrier, digit, level) {
    if (carrier === "clock") return { digit, text: "Jam berhenti tepat di angka " + digit + "." };
    if (carrier === "books") return { digit, text: digit + " punggung buku berwarna merah." };
    if (carrier === "blooms") return { digit, text: digit + " bunga sedang mekar." };
    if (carrier === "poster") {
        return level >= 41
            ? { digit, text: "Coretan UV: " + "|".repeat(digit) + " (" + digit + " goresan)." }
            : { digit, text: "Tinta UV memunculkan angka " + digit + "." };
    }
    // container/paper clues - deterministic by digit/level
    const v = (digit + level) % 3;
    if (level <= 15) return { digit, text: "Secarik kertas: angka " + digit + "." };
    if (v === 0) { const a = Math.floor(digit / 2); return { digit, text: "Catatan: '" + a + " + " + (digit - a) + "'." }; }
    if (v === 1) { const b = 1 + (level % 9); return { digit, text: "Catatan: '" + (digit + b) + " − " + b + "'." }; }
    return { digit, text: "Catatan: 'setengah dari " + (digit * 2) + "'." };
}

function validateLayout(L) {
    const items = new Set(["key"]);
    const open = {};
    for (const c of ["desk", "vent", "safe"]) {
        if (!L.containers.includes(c)) continue;
        if (items.has(CONTAINER_REQ[c])) {
            open[c] = true;
            const it = L.contents[c].item;
            if (it) items.add(it);
        }
    }
    const acc = (id) =>
        id === "painting" || FREE_CARRIERS.includes(id) ? true
            : id === "poster" ? L.poster && items.has("uv")
                : Boolean(open[id]);
    return L.carriers.every(acc) && acc(L.orderLoc);
}

function buildLayoutFromSpec(spec) {
    const { level, seed, containers, poster, keySource, carriers, order, orderLoc, digitMap } = spec;
    const contents = { desk: {}, vent: {}, safe: {} };
    if (containers.includes("vent")) contents.desk.item = "screwdriver";
    if (containers.includes("safe")) contents.vent.item = "crowbar";
    if (poster) contents.safe.item = "uv";
    for (const c of containers) {
        if (c === orderLoc) contents[c].order = true;
        if (carriers.includes(c)) contents[c].clue = true;
    }
    const clues = {};
    for (const c of carriers) {
        const d = digitMap[c];
        clues[c] = clueForStatic(c, d, level);
    }
    const code = order.map((c) => clues[c].digit).join("");
    const layout = {
        level, seed: seed >>> 0, containers: containers.slice(), poster: !!poster,
        contents, carriers: carriers.slice(), order: order.slice(), clues, code,
        orderLoc, keySource, name: levelName(level),
        objective: { type: "escape", codeLen: 4, maxRounds: MAX_ROUNDS },
        hazard: { apPerTurn: AP_TURN, wrongCodeApPenalty: 2 },
    };
    return layout;
}

function genLayout(level, seed) {
    const rng = mulberry32(seed >>> 0);
    const tier = Math.max(1, level | 0);
    const containers = ["desk"];
    if (tier >= 2) containers.push("vent");
    if (tier >= 3) containers.push("safe");
    const poster = tier >= 4;
    const contents = { desk: {}, vent: {}, safe: {} };
    if (containers.includes("vent")) contents.desk.item = "screwdriver";
    if (containers.includes("safe")) contents.vent.item = "crowbar";
    if (poster) contents.safe.item = "uv";
    const lockedPool = containers.concat(poster ? ["poster"] : []);
    let carriers = poster ? ["poster"] : [];
    carriers.push(pick(rng, containers));
    const rest = shuffle(rng, FREE_CARRIERS.concat(lockedPool.filter((c) => !carriers.includes(c))));
    for (const c of rest) { if (carriers.length >= 4) break; carriers.push(c); }
    carriers = shuffle(rng, carriers);
    const order = shuffle(rng, carriers);
    const clues = {};
    for (const c of carriers) clues[c] = clueFor(rng, c, 1 + ri(rng, 9), tier);
    const code = order.map((c) => clues[c].digit).join("");
    const orderLoc = tier <= 1 ? "painting" : pick(rng, containers);
    for (const c of containers) {
        if (c === orderLoc) contents[c].order = true;
        if (carriers.includes(c)) contents[c].clue = true;
    }
    return {
        level: tier, seed: seed >>> 0, containers, poster, contents, carriers, order, clues, code, orderLoc,
        keySource: pick(rng, FREE_SOURCES), name: levelName(tier),
        objective: { type: "escape", codeLen: 4, maxRounds: MAX_ROUNDS },
        hazard: { apPerTurn: AP_TURN, wrongCodeApPenalty: 2 },
        endless: tier > CAMPAIGN_LEVELS,
    };
}

function buildStaticLevels() {
    const KS = FREE_SOURCES;
    const CONT = {
        A: ["desk"],
        B: ["desk", "vent"],
        C: ["desk", "vent", "safe"],
    };
    // 100 handcrafted curated specs. Each: [keySource, orderLoc, c1,c2,c3,c4, d1,d2,d3,d4]
    // containers/poster derived by tier: 1-10 A/no, 11-20 B/no, 21-40 C/no, 41-100 C/yes
    const SPECS = [
        // 1-10: Ruang Belajar tutorial, desk only, painting order, 3 free + desk carriers
        ["rug","painting","clock","books","blooms","desk",1,2,3,4],
        ["sofa","painting","books","clock","desk","blooms",3,1,4,2],
        ["bin","painting","blooms","desk","clock","books",5,2,1,3],
        ["rug","painting","clock","blooms","books","desk",2,4,1,5],
        ["sofa","painting","desk","clock","books","blooms",6,3,2,1],
        ["bin","painting","books","blooms","desk","clock",4,5,2,3],
        ["rug","painting","clock","desk","blooms","books",7,1,3,2],
        ["sofa","painting","blooms","books","clock","desk",2,6,4,1],
        ["bin","painting","desk","blooms","books","clock",3,1,5,4],
        ["rug","painting","books","clock","desk","blooms",8,2,1,6],
        // 11-20: Kantor, add vent, order can be in desk/vent
        ["sofa","desk","clock","books","vent","blooms",2,3,4,1],
        ["bin","vent","books","vent","clock","desk",5,1,2,3],
        ["rug","desk","blooms","clock","desk","vent",1,6,2,4],
        ["sofa","vent","clock","vent","books","blooms",3,2,5,1],
        ["bin","desk","desk","books","clock","vent",4,1,3,2],
        ["rug","vent","vent","blooms","clock","books",2,7,1,4],
        ["sofa","desk","books","desk","vent","clock",6,3,1,2],
        ["bin","vent","clock","books","vent","blooms",1,4,3,5],
        ["rug","desk","blooms","vent","desk","clock",5,2,4,1],
        ["sofa","vent","desk","clock","blooms","vent",3,8,2,1],
        // 21-30: add safe, no poster
        ["bin","desk","clock","desk","safe","books",4,1,2,3],
        ["rug","vent","books","safe","vent","clock",2,5,1,6],
        ["sofa","safe","blooms","desk","clock","safe",3,2,7,1],
        ["bin","desk","safe","books","desk","blooms",1,4,3,2],
        ["rug","vent","clock","vent","safe","books",6,1,2,5],
        ["sofa","safe","desk","blooms","safe","clock",2,3,1,4],
        ["bin","desk","books","clock","desk","safe",5,2,6,1],
        ["rug","vent","safe","vent","books","blooms",1,3,4,2],
        ["sofa","safe","clock","safe","desk","books",7,2,1,3],
        ["bin","desk","blooms","desk","vent","safe",2,4,1,5],
        // 31-40: safe, harder combos
        ["rug","vent","desk","safe","clock","books",3,1,5,2],
        ["sofa","safe","vent","clock","safe","blooms",4,6,1,3],
        ["bin","desk","books","desk","safe","vent",2,1,3,4],
        ["rug","vent","safe","blooms","vent","desk",5,2,4,1],
        ["sofa","safe","clock","books","safe","desk",1,7,2,3],
        ["bin","desk","vent","desk","blooms","safe",6,3,1,2],
        ["rug","vent","books","safe","clock","vent",2,1,4,5],
        ["sofa","safe","desk","vent","safe","books",3,2,5,1],
        ["bin","desk","blooms","clock","desk","vent",8,1,2,4],
        ["rug","safe","safe","books","blooms","desk",1,3,2,6],
        // 41-50: poster+UV appears, all containers
        ["sofa","desk","poster","clock","desk","books",2,4,1,3],
        ["bin","vent","clock","poster","vent","blooms",5,1,3,2],
        ["rug","safe","books","desk","poster","clock",3,2,6,1],
        ["sofa","desk","poster","blooms","safe","desk",1,4,2,5],
        ["bin","vent","vent","poster","clock","books",6,2,1,3],
        ["rug","safe","desk","books","poster","safe",2,5,1,4],
        ["sofa","desk","clock","poster","desk","blooms",4,3,2,1],
        ["bin","vent","poster","vent","books","safe",1,2,7,3],
        ["rug","safe","blooms","poster","clock","desk",3,1,4,2],
        ["sofa","desk","safe","desk","poster","books",5,2,1,6],
        // 51-60: poster mixes, trickier orderLoc
        ["bin","vent","clock","books","poster","vent",2,3,4,1],
        ["rug","safe","poster","desk","blooms","safe",7,1,2,3],
        ["sofa","desk","books","poster","clock","desk",1,5,3,2],
        ["bin","vent","vent","blooms","poster","safe",4,2,1,6],
        ["rug","safe","desk","poster","books","clock",3,1,5,2],
        ["sofa","desk","poster","safe","desk","blooms",2,6,1,4],
        ["bin","vent","clock","vent","poster","books",8,1,2,3],
        ["rug","safe","blooms","desk","safe","poster",1,3,4,2],
        ["sofa","desk","books","clock","poster","vent",5,2,1,7],
        ["bin","safe","poster","books","desk","safe",2,4,3,1],
        // 61-70: advanced, order in safe/vent often
        ["rug","vent","safe","poster","vent","clock",3,1,2,5],
        ["sofa","safe","desk","books","poster","safe",6,2,4,1],
        ["bin","desk","clock","safe","desk","poster",1,3,5,2],
        ["rug","vent","poster","vent","blooms","desk",4,2,1,3],
        ["sofa","safe","books","poster","safe","clock",2,7,1,4],
        ["bin","desk","vent","desk","poster","blooms",5,1,3,2],
        ["rug","vent","clock","books","vent","poster",1,4,2,6],
        ["sofa","safe","poster","safe","desk","books",3,2,5,1],
        ["bin","desk","blooms","poster","clock","safe",8,1,2,4],
        ["rug","vent","desk","vent","poster","books",2,3,1,5],
        // 71-80: complex, all features
        ["sofa","safe","poster","clock","safe","desk",4,1,6,2],
        ["bin","desk","books","poster","vent","safe",1,5,2,3],
        ["rug","vent","safe","blooms","poster","vent",7,2,1,4],
        ["sofa","safe","clock","desk","safe","poster",3,1,4,2],
        ["bin","desk","poster","books","desk","vent",2,6,3,1],
        ["rug","vent","vent","poster","safe","clock",5,1,2,4],
        ["sofa","safe","books","safe","poster","blooms",1,3,2,8],
        ["bin","desk","desk","clock","poster","safe",4,2,5,1],
        ["rug","vent","poster","vent","books","desk",6,3,1,2],
        ["sofa","safe","blooms","poster","safe","clock",2,1,4,7],
        // 81-90: hard, varied order locations
        ["bin","desk","clock","poster","desk","safe",3,5,1,2],
        ["rug","vent","books","safe","poster","vent",1,2,6,4],
        ["sofa","safe","poster","desk","clock","safe",4,1,3,2],
        ["bin","desk","vent","books","desk","poster",7,2,1,5],
        ["rug","vent","safe","poster","vent","blooms",2,3,4,1],
        ["sofa","safe","desk","clock","poster","safe",5,1,2,6],
        ["bin","desk","poster","desk","books","vent",1,4,3,2],
        ["rug","vent","blooms","poster","safe","clock",8,2,1,3],
        ["sofa","safe","books","vent","poster","safe",3,1,5,2],
        ["bin","desk","clock","poster","desk","books",2,6,1,4],
        // 91-100: master, all mechanics tight
        ["rug","vent","poster","safe","vent","clock",4,1,2,7],
        ["sofa","safe","desk","poster","books","safe",1,3,5,2],
        ["bin","desk","books","clock","poster","vent",6,2,1,3],
        ["rug","vent","safe","poster","desk","blooms",2,4,1,5],
        ["sofa","safe","clock","books","safe","poster",3,1,7,2],
        ["bin","desk","poster","vent","desk","clock",5,2,3,1],
        ["rug","vent","books","poster","safe","desk",1,8,2,4],
        ["sofa","safe","desk","clock","poster","books",4,3,1,6],
        ["bin","desk","poster","blooms","vent","safe",2,1,5,3],
        ["rug","safe","clock","poster","desk","books",7,2,4,1],
    ];

    const levels = [];
    for (let i = 0; i < CAMPAIGN_LEVELS; i++) {
        const level = i + 1;
        const s = SPECS[i];
        const containers = level <= 10 ? CONT.A.slice() : level <= 20 ? CONT.B.slice() : CONT.C.slice();
        const poster = level >= 41;
        const [keySource, orderLoc, c1, c2, c3, c4, d1, d2, d3, d4] = s;
        const order = [c1, c2, c3, c4];
        const carriers = Array.from(new Set(order));
        // Ensure all carriers are accessible in this tier; fix if needed.
        const allowedCarriers = new Set(FREE_CARRIERS.concat(containers).concat(poster ? ["poster"] : []));
        for (let k = 0; k < carriers.length; k++) {
            if (!allowedCarriers.has(carriers[k])) carriers[k] = "desk";
        }
        for (let k = 0; k < order.length; k++) {
            if (!allowedCarriers.has(order[k])) order[k] = "desk";
        }
        // make sure order has 4 entries and all are in carriers
        for (const c of order) if (!carriers.includes(c)) carriers.push(c);
        // ensure exactly 4 carriers for consistency
        while (carriers.length < 4) {
            const candidate = ["clock","books","blooms","desk","vent","safe","poster"].find((c) => allowedCarriers.has(c) && !carriers.includes(c));
            if (!candidate) break;
            carriers.push(candidate);
        }
        if (carriers.length > 4) carriers.length = 4;
        // ensure order uses only carriers
        for (let k = 0; k < 4; k++) if (!carriers.includes(order[k])) order[k] = carriers[k % carriers.length];

        const digitMap = {};
        const ds = [d1, d2, d3, d4];
        order.forEach((c, idx) => { digitMap[c] = Math.max(1, Math.min(9, ds[idx] | 0)); });
        // fill any carrier missing digit (shouldn't happen)
        for (const c of carriers) if (!digitMap[c]) digitMap[c] = 1 + ((level + c.length) % 9);

        let fixedOrderLoc = orderLoc;
        if (fixedOrderLoc !== "painting" && !containers.includes(fixedOrderLoc)) fixedOrderLoc = containers[0];
        if (level === 1) fixedOrderLoc = "painting";

        const spec = {
            level, seed: ((level * 2654435761) >>> 0),
            containers, poster, keySource: KS.includes(keySource) ? keySource : "rug",
            carriers, order, orderLoc: fixedOrderLoc, digitMap,
        };
        let layout = buildLayoutFromSpec(spec);
        if (!validateLayout(layout)) {
            // deterministic repair: put order in painting and ensure carriers accessible
            spec.orderLoc = "painting";
            layout = buildLayoutFromSpec(spec);
            if (!validateLayout(layout)) {
                // fallback: simple safe layout
                spec.carriers = ["clock","books","blooms","desk"].filter((c) => allowedCarriers.has(c)).slice(0,4);
                while (spec.carriers.length < 4) spec.carriers.push("desk");
                spec.order = spec.carriers.slice();
                spec.digitMap = { [spec.carriers[0]]:1,[spec.carriers[1]]:2,[spec.carriers[2]]:3,[spec.carriers[3]]:4 };
                layout = buildLayoutFromSpec(spec);
            }
        }
        layout.id = level;
        levels.push(layout);
    }
    return levels;
}

const STATIC_LEVELS = buildStaticLevels();

function getLevelLayout(levelNum) {
    const n = Math.max(1, levelNum | 0);
    if (n <= CAMPAIGN_LEVELS) return STATIC_LEVELS[n - 1];
    // 101+ endless generator: deterministic seed per level, validated
    let seed = ((n * 1103515245 + 12345) >>> 0);
    for (let tries = 0; tries < 40; tries++) {
        const layout = genLayout(n, seed + tries * 1013);
        if (validateLayout(layout)) return layout;
    }
    return genLayout(n, seed);
}

function makeState(level) {
    const n = Math.max(1, parseInt(level, 10) || 1);
    const layout = getLevelLayout(n);
    return {
        phase: "play", level: n, layout,
        ap: AP_TURN, turnsTaken: 0,
        known: {}, orderKnown: false,
        items: { key: false, screwdriver: false, crowbar: false, uv: false },
        keyFound: false,
        open: { desk: false, vent: false, safe: false },
        looted: { rug: false, sofa: false, bin: false },
        revealed: { poster: false },
        winner: null, cheated: false,
        startedAt: Date.now(),
        fx: { n: 0 },
    };
}

/* ================================================================ */
export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"escape-room"), GAME_CSS);
    const { category = META.category, onExit = () => { } } = context;
    let state = null;

    let uiOverlay = null;
    let cheatsOpen = false;
    let helpOpen = true;
    let paused = false;
    let uiLevel = Math.max(1, campaignProgress.unlocked || 1);
    let padVal = "";
    let armedItem = null;
    let sel = 0;
    let lastFxN = 0;
    let cheatCodeShown = false;
    let destroyed = false;
    let campaignProgress = loadProgress();
    saveProgress(campaignProgress);
    let best = campaignProgress.bestTurns || 0;

    const timers = new Map();
    let deferredTimers = [];
    let pauseStart = 0;

    function later(key, fn, ms) {
        clearTimer(key);
        if (paused) { deferredTimers.push({ key, fn, wait: Math.max(0, ms) }); return; }
        const id = setTimeout(() => {
            timers.delete(key);
            if (!destroyed && !paused) fn();
        }, ms);
        timers.set(key, { id, due: Date.now() + ms, fn });
    }
    function clearTimer(key) {
        const rec = timers.get(key);
        if (rec) { clearTimeout(rec.id); timers.delete(key); }
        deferredTimers = deferredTimers.filter((t) => t.key !== key);
    }
    function clearTimers() {
        for (const rec of timers.values()) clearTimeout(rec.id);
        timers.clear();
        deferredTimers = [];
    }
    function pauseTimers() {
        const now = Date.now();
        for (const [key, rec] of timers) {
            clearTimeout(rec.id);
            deferredTimers.push({ key, fn: rec.fn, wait: Math.max(0, rec.due - now) });
        }
        timers.clear();
    }
    function resumeTimers() {
        const queue = deferredTimers;
        deferredTimers = [];
        for (const t of queue) later(t.key, t.fn, t.wait);
    }

    createGameShell(root, {
        prefix: "er",
        boardClass: "er-panel",
        category,
        hud: {
            hiddenChips: ["score", "hp", "items"],
            keys: { time: "time" },
        },
        info: [
            { raw: '<span class="gui-chip">RONDE <b data-hud="round">–</b>/' + MAX_ROUNDS + '</span>' },
            { raw: '<span class="gui-chip">AP <span class="er-ap" data-hud="ap"></span></span>' },
            { raw: '<span class="gui-chip" data-el="bestChip">BEST <b data-hud="best">–</b></span>' },
            { raw: '<span class="gui-chip" data-el="statusChip"><b data-sub>—</b> · <span data-status>Siap</span></span>' },
            { raw: '<span class="gui-chip" data-el="items"></span>' },
        ],
        controls: [
            { label: "Catatan", icon: "notebook", attrs: ' data-act="notes"' },
            { label: "Akhiri", icon: "next", attrs: ' data-act="end" data-el="endBtn"' },
        ],
        board: {
            type: "builder",
            build(board, { mk }) {
                const wrapper = mk("div", { class: "er-scene-wrapper", "data-el": "sceneWrapper" }, board);
                const svg = mk("svg", {
                    class: "er-scene", viewBox: "0 0 720 440",
                    preserveAspectRatio: "xMidYMid meet",
                    "aria-label": "Ruang escape room", "data-el": "scene",
                }, wrapper);
                mk("g", { "data-el": "world" }, svg);
                mk("g", { "data-el": "particles" }, svg);
                mk("div", { class: "er-toast", "data-el": "toast" }, board);
                mk("div", { class: "er-bottom-bar", "data-el": "bottomBar" }, board);
                return { svg };
            },
        },
        overlays: {
            start: {
                title: "Escape Room",
                body: '<p data-el="startInfo"></p>' +
                    '<div class="er-lvrow" style="align-items:center;margin-bottom:8px">' +
                    '<button class="er-lv" type="button" data-act="level-prev" data-el="levelPrev" aria-label="Level sebelumnya">−</button>' +
                    '<span class="gui-chip">LEVEL <b data-el="startLevelNum">1</b></span>' +
                    '<button class="er-lv" type="button" data-act="level-next" data-el="levelNext" aria-label="Level berikutnya">+</button>' +
                    '</div>' +
                    '<div class="er-lvrow" data-el="levels">' +
                    '<button class="er-lv" type="button" data-level="1">1</button>' +
                    '<button class="er-lv" type="button" data-level="10">10</button>' +
                    '<button class="er-lv" type="button" data-level="25">25</button>' +
                    '<button class="er-lv" type="button" data-level="50">50</button>' +
                    '<button class="er-lv" type="button" data-level="75">75</button>' +
                    '<button class="er-lv" type="button" data-level="100">100</button>' +
                    '</div>',
                primary: "Mulai", primaryAction: "start",
                primaryAttrs: ' data-el="startBtn" data-act="start"',
            },
            over: {
                title: '<span data-el="ovTitle"></span>',
                body: '<p data-el="ovSub"></p>',
                actions: [
                    { label: "Level berikutnya", attrs: ' data-act="next" data-el="nextBtn"' },
                    { label: "Ulangi level", attrs: ' data-act="replay"' },
                ],
            },
            keypad: {
                title: "Keypad pintu",
                closeLabel: "Tutup", closeAction: "close",
                body: '<p data-el="padMsg">Masukkan 4 digit.</p>' +
                    '<div class="er-digitbar"><span data-d="0"></span><span data-d="1"></span><span data-d="2"></span><span data-d="3"></span></div>' +
                    '<div class="er-padgrid" data-el="pad"><button type="button" data-k="1">1</button><button type="button" data-k="2">2</button><button type="button" data-k="3">3</button><button type="button" data-k="4">4</button><button type="button" data-k="5">5</button><button type="button" data-k="6">6</button><button type="button" data-k="7">7</button><button type="button" data-k="8">8</button><button type="button" data-k="9">9</button><button type="button" data-k="clr">clr</button><button type="button" data-k="0">0</button><button type="button" data-k="ok">ok</button></div>',
            },
            notes: {
                title: "Catatan",
                closeLabel: "Tutup", closeAction: "close",
                body: '<ul class="er-list" data-el="noteList"></ul>',
            },
            cheats: {
                title: "Cheat",
                closeLabel: "Tutup", closeAction: "close",
                paragraphs: ["Bantuan saat terjebak — kecuali kode, semua tetap memakai AP."],
                cardActions: [{ key: "cheat", value: "clues", label: "Semua petunjuk" }, { key: "cheat", value: "order", label: "Buka urutan" }, { key: "cheat", value: "items", label: "Semua item" }, { key: "cheat", value: "unlock", label: "Buka semua wadah" }, { key: "cheat", value: "code", label: "Lihat kode" }, { key: "cheat", value: "autofill", label: "Isi keypad otomatis" }, { key: "cheat", value: "ap", label: "AP penuh" }, { key: "cheat", value: "win", label: "Menang instan" }],
                footHTML: '<div class="gui-foot"><div class="er-code" data-el="cheatCode" hidden></div></div>',
            },
            pause: { title: "Paused", primary: "Resume", primaryAction: "resume" },
            help: {
                title: "How to play",
                closeLabel: "Close", closeAction: "help-close",
                sections: [
                    {
                        title: "Desktop", items: [
                            'Klik objek atau <span class="gui-kbd">←</span> <span class="gui-kbd">→</span> untuk memilih, <span class="gui-kbd">Enter</span> memeriksa.',
                            '<span class="gui-kbd">I</span> paksa periksa · <span class="gui-kbd">U</span> pakai item · <span class="gui-kbd">K</span> keypad.',
                            '<span class="gui-kbd">N</span> catatan · <span class="gui-kbd">E</span> akhir giliran · <span class="gui-kbd">R</span> ulang.',
                            '<span class="gui-kbd">H</span> bantuan · <span class="gui-kbd">C</span> cheat · <span class="gui-kbd">P</span> jeda · <span class="gui-kbd">Esc</span> tutup.',
                        ]
                    },
                    {
                        title: "Sentuhan", items: [
                            "Gunakan tombol di bawah papan: prev / aksi / next / item / pad / catatan / giliran.",
                            "Semua informasi ada di bar atas; ketuk ikon untuk Help, Cheats, Pause, Restart, Exit.",
                            "Gunakan bottom bar untuk melihat inventaris dan progress petunjuk.",
                        ]
                    },
                    {
                        title: "Aturan", items: [
                            "Kumpulkan empat digit petunjuk, lalu buka pintu lewat keypad sebelum giliran habis.",
                            "Petunjuk tersembunyi di jam, buku, bunga, poster dan wadah terkunci; baca di Catatan.",
                            "Kunci ada di karpet/sofa/sampah. Obeng, linggis dan senter UV dari wadah.",
                            "Urutan petunjuk tersimpan di lukisan atau wadah tertentu.",
                            "Setiap aksi memakai 1 AP; salah kode −2 AP. Tombol Akhiri memulihkan AP.",
                        ]
                    },
                ],
                note: "Tekan H untuk membuka panduan ini",
                primary: "Got it", primaryAction: "help-close",
            },
        },
        pad: {
            build(padEl, { mk }) {
                const row = mk("div", { class: "gui-actions" }, padEl);
                for (const [virt, label] of [
                    ["prev", "PREV"], ["act", "AKSI"], ["next", "NEXT"], ["item", "ITEM"],
                    ["pad", "PAD"], ["notes", "CAT"], ["end", "GILIRAN"], ["cheat", "CHEAT"],
                ]) {
                    const attrs = { class: "gui-key", type: "button", "data-virt": virt, "aria-label": label };
                    if (virt === "cheat") attrs["data-el"] = "touchCheat";
                    const b = mk("button", attrs, row);
                    b.textContent = label;
                }
            },
        },
    });

    if (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) {
        root.querySelector(".game-app")?.classList.add("touch");
    }

    root.querySelectorAll("[data-ui-action]").forEach((b) => {
        const elMap = { cheats: "cheatBtn", pause: "pauseBtn", restart: "restartBtn" };
        const elName = elMap[b.dataset.uiAction];
        if (elName) b.dataset.el = elName;
        if ((b.dataset.uiAction === "restart" || b.dataset.uiAction === "cheats") && !b.dataset.act) {
            b.dataset.act = b.dataset.uiAction;
        }
    });
    root.querySelectorAll("[data-close]").forEach((b) => { b.dataset.act = "close"; });

    const $ = (s) => root.querySelector(s);
    const world = $('[data-el="world"]');
    const particles = $('[data-el="particles"]');
    const sceneSvg = $('[data-el="scene"]');
    const toast = $('[data-el="toast"]');
    const statusEl = $("[data-status]");
    const subEl = $("[data-sub]");
    const hud = {
        level: $('[data-hud="level"]'), round: $('[data-hud="round"]'), time: $('[data-hud="time"]'),
        ap: $('[data-hud="ap"]'), best: $('[data-hud="best"]'),
    };
    const itemsEl = $('[data-el="items"]');
    const ov = {
        start: $('[data-ov="start"]'), over: $('[data-ov="over"]'), keypad: $('[data-ov="keypad"]'),
        notes: $('[data-ov="notes"]'), cheats: $('[data-ov="cheats"]'), pause: $('[data-ov="pause"]'), help: $('[data-ov="help"]'),
    };
    const pauseBtn = $('[data-el="pauseBtn"]');
    const cheatBtn = $('[data-el="cheatBtn"]');
    const endBtn = $('[data-el="endBtn"]');
    const restartBtn = $('[data-el="restartBtn"]');
    const padCardEl = ov.keypad?.querySelector(".gui-card");
    if (padCardEl) padCardEl.dataset.el = "padCard";
    const setToggleLabel = (node, text) => {
        if (!node) return;
        const first = node.firstChild;
        if (first && first.nodeType === 3) first.nodeValue = text;
        else node.textContent = text;
    };
    const show = (el) => el.removeAttribute("hidden");
    const hide = (el) => el.setAttribute("hidden", "");

    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) {
            cheatsOpen = false;
            uiOverlay = null;
            if (paused) togglePause(false);
        }
        render();
    }
    function toggleCheats(on) {
        const next = typeof on === "boolean" ? on : !cheatsOpen;
        if (next === cheatsOpen) return;
        cheatsOpen = next;
        if (cheatsOpen) { uiOverlay = null; if (paused) togglePause(false); }
        render();
    }
    function togglePause(on) {
        if (!state || state.phase !== "play") return;
        const next = typeof on === "boolean" ? on : !paused;
        if (next === paused) return;
        paused = next;
        if (paused) {
            pauseStart = Date.now();
            cheatsOpen = false;
            uiOverlay = null;
            pauseTimers();
        } else {
            if (pauseStart && state.startedAt) state.startedAt += Date.now() - pauseStart;
            pauseStart = 0;
            resumeTimers();
        }
        render();
    }
    function restartGame() {
        helpOpen = false;
        cheatsOpen = false;
        uiOverlay = null;
        padVal = "";
        armedItem = null;
        if (paused) togglePause(false);
        const level = state && state.layout ? state.level : uiLevel;
        submitAction({ type: "start", level });
    }

    function persistProgress() { saveProgress(campaignProgress); }
    function recordWin(level, turns) {
        if (level > (campaignProgress.bestLevel || 0)) campaignProgress.bestLevel = level;
        if (!campaignProgress.bestTurns || turns < campaignProgress.bestTurns) {
            campaignProgress.bestTurns = turns;
            best = turns;
        }
        const nextUnlock = Math.min(CAMPAIGN_LEVELS + 9999, level + 1);
        if (nextUnlock > (campaignProgress.unlocked || 1)) campaignProgress.unlocked = nextUnlock;
        uiLevel = Math.max(uiLevel, nextUnlock);
        persistProgress();
    }

    const fmtTime = (s) => Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");
    const orderText = () => "Urutan: " + state.layout.order.map((c) => CARRIER_LABEL[c]).join(" → ") + ".";

    function setFx(kind, id, pub, priv) {
        state.fx = { n: (state.fx?.n || 0) + 1, kind, id, pub: pub || "", priv: priv || "" };
    }
    function revealContainer(c) {
        const k = state.layout.contents[c]; const bits = [];
        if (k.clue) { state.known[c] = true; bits.push(state.layout.clues[c].text); }
        if (k.order) { state.orderKnown = true; bits.push(orderText()); }
        return bits.join(" ");
    }
    function passTurn() {
        state.turnsTaken++;
        if (state.turnsTaken >= MAX_ROUNDS) {
            state.phase = "over"; state.winner = -1;
            setFx("look", null, "Giliran habis — kunci macet. Coba level ini lagi.", "");
            return;
        }
        state.ap = AP_TURN;
    }

    /* ---- Particle system for visual effects ---- */
    function spawnParticles(x, y, color, count = 12) {
        if (!particles) return;
        for (let i = 0; i < count; i++) {
            const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
            const distance = 40 + Math.random() * 60;
            const dx = Math.cos(angle) * distance;
            const dy = Math.sin(angle) * distance;
            const duration = 0.6 + Math.random() * 0.4;
            const rot = (Math.random() - 0.5) * 720;
            const size = 3 + Math.random() * 4;
            const shape = Math.random() > 0.5 ? 'circle' : 'rect';

            let el;
            if (shape === 'circle') {
                el = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
                el.setAttribute('cx', x);
                el.setAttribute('cy', y);
                el.setAttribute('r', size / 2);
            } else {
                el = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
                el.setAttribute('x', x - size / 2);
                el.setAttribute('y', y - size / 2);
                el.setAttribute('width', size);
                el.setAttribute('height', size);
                el.setAttribute('rx', 1);
            }
            el.setAttribute('fill', color);
            el.classList.add('er-particle');
            el.style.setProperty('--dx', dx + 'px');
            el.style.setProperty('--dy', dy + 'px');
            el.style.setProperty('--duration', duration + 's');
            el.style.setProperty('--rot', rot + 'deg');
            el.style.transformOrigin = x + 'px ' + y + 'px';

            particles.appendChild(el);
            setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, duration * 1000 + 50);
        }
    }

    function getObjCenter(id) {
        const positions = {
            door: [654, 221], painting: [128, 107], poster: [251, 116],
            clock: [332, 112], books: [518, 118], vent: [108, 223],
            desk: [245, 268], safe: [510, 330], blooms: [560, 300],
            sofa: [115, 345], rug: [320, 402], bin: [418, 363]
        };
        return positions[id] || [360, 220];
    }

    function applyCheat(key) {
        const L = state.layout;
        switch (key) {
            case "clues": L.carriers.forEach((c) => { state.known[c] = true; }); setFx("clue", null, "Cheat: semua petunjuk terbuka.", ""); break;
            case "order": state.orderKnown = true; setFx("clue", null, "Cheat: urutan terbuka.", orderText()); break;
            case "items": Object.keys(state.items).forEach((k) => { state.items[k] = true; }); state.keyFound = true; setFx("item", null, "Cheat: semua item didapatkan.", ""); break;
            case "unlock":
                L.containers.forEach((c) => { state.open[c] = true; const it = L.contents[c].item; if (it) state.items[it] = true; });
                setFx("unlock", null, "Cheat: semua wadah terbuka.", ""); break;
            case "code": cheatCodeShown = true; setFx("look", null, "Cheat: kode ditampilkan.", "Kode: " + L.code); break;
            case "autofill": padVal = L.code; cheatsOpen = false; uiOverlay = "keypad"; setFx("look", null, "Cheat: keypad diisi otomatis.", ""); break;
            case "ap": state.ap = 9; setFx("look", null, "Cheat: AP diisi penuh.", ""); break;
            case "win": state.winner = 0; state.phase = "over"; setFx("win", "door", "Cheat: pintu terbuka paksa.", ""); break;
        }
    }

    function applyAction(action) {
        if (!state || !action || typeof action !== "object") return;
        const t = action.type;

        if (t === "start") {
            if (state.phase === "play") return;
            const unlocked = Math.max(1, campaignProgress.unlocked || 1);
            const lv = Math.min(unlocked, Math.max(1, parseInt(action.level, 10) || 1));
            state = makeState(lv);
            uiOverlay = null; padVal = ""; armedItem = null; cheatCodeShown = false; sel = 0;
            publish(); return;
        }
        if (t === "cheat") {
            if (state.phase !== "play") return;
            applyCheat(String(action.key || "")); state.cheated = true;
            publish(); return;
        }
        if (state.phase !== "play") return;
        if (t === "end") {
            passTurn();
            if (state.phase === "play") setFx("look", null, "Kamu mengakhiri giliran.", "");
            publish(); return;
        }
        if (state.ap <= 0) return;

        const L = state.layout;
        const id = String(action.id || "");

        if (t === "inspect") {
            if (!NAV_ORDER.includes(id) || id === "door") return;
            state.ap--;
            if (FREE_SOURCES.includes(id)) {
                state.looted[id] = true;
                if (L.keySource === id && !state.keyFound) {
                    state.keyFound = true; state.items.key = true;
                    setFx("item", id, "Kamu menemukan kunci kecil di " + OBJ_LABEL[id] + "!", "Kunci kuningan masuk inventaris.");
                } else setFx("look", id, "Kamu memeriksa " + OBJ_LABEL[id] + " — kosong.", "");
            } else if (FREE_CARRIERS.includes(id)) {
                if (L.carriers.includes(id)) {
                    state.known[id] = true;
                    setFx("clue", id, "Kamu mencatat sesuatu dari " + OBJ_LABEL[id] + ".", L.clues[id].text);
                } else setFx("look", id, "Tidak ada yang istimewa di " + OBJ_LABEL[id] + ".", "");
            } else if (L.containers.includes(id)) {
                if (state.open[id]) {
                    const txt = revealContainer(id);
                    setFx("clue", id, "Kamu membaca isi " + OBJ_LABEL[id] + ".", txt || "Wadah itu kosong.");
                } else setFx("look", id, OBJ_LABEL[id] + " terkunci.", "");
            } else if (id === "poster" && L.poster) {
                if (state.revealed.poster) {
                    state.known.poster = true;
                    setFx("clue", id, "Kamu membaca poster.", L.clues.poster.text);
                } else setFx("look", id, "Poster itu tampak kosong.", "");
            } else if (id === "painting") {
                if (L.orderLoc === "painting") {
                    state.orderKnown = true;
                    setFx("clue", id, "Kamu menemukan goresan di balik lukisan.", orderText());
                } else setFx("look", id, "Hanya lukisan pantai biasa.", "");
            } else return;
        } else if (t === "use") {
            const item = String(action.item || "");
            if (!ITEM_LABEL[item] || !state.items[item] || !NAV_ORDER.includes(id)) return;
            state.ap--;
            if (id === "poster" && item === "uv" && L.poster && !state.revealed.poster) {
                state.revealed.poster = true; state.known.poster = true;
                setFx("uv", id, "Sinar UV menyapu poster — tulisan tersembunyi muncul!", L.clues.poster.text);
            } else if (L.containers.includes(id) && CONTAINER_REQ[id] === item && !state.open[id]) {
                state.open[id] = true; state.items[item] = false;
                const c = L.contents[id];
                if (c.item) state.items[c.item] = true;
                const txt = revealContainer(id);
                setFx("unlock", id,
                    "Kamu membuka " + OBJ_LABEL[id] + (c.item ? " — ada " + ITEM_LABEL[c.item] + " di dalam!" : "!"),
                    txt || (c.item ? ITEM_LABEL[c.item] + " masuk inventaris." : ""));
            } else {
                setFx("deny", id, ITEM_LABEL[item] + " tidak cocok dengan " + (OBJ_LABEL[id] || "itu") + ".", "");
            }
        } else if (t === "code") {
            const v = String(action.value || "");
            if (!/^\d{4}$/.test(v)) return;
            if (v === L.code) {
                state.winner = 0; state.phase = "over"; state.turnsTaken++;
                setFx("win", "door", "Kode benar — kunci terbuka. Kamu lolos!", "");
                if (!state.cheated) recordWin(state.level, state.turnsTaken);
                else { // still unlock progression but don't record cheated best
                    const nextUnlock = Math.min(CAMPAIGN_LEVELS + 9999, state.level + 1);
                    if (nextUnlock > (campaignProgress.unlocked || 1)) { campaignProgress.unlocked = nextUnlock; persistProgress(); }
                    uiLevel = Math.max(uiLevel, nextUnlock);
                }
            } else {
                state.ap = Math.max(0, state.ap - 2);
                setFx("badcode", null, "Kode salah. Keypad menolak (−2 AP).", "");
            }
        } else return;

        if (state.phase === "play" && state.ap <= 0) passTurn();
        publish();
    }

    function submitAction(action) { applyAction(action); }

    function publish() { render(); }

    function presentIds() {
        if (!state || !state.layout) return ["door"];
        const L = state.layout;
        return NAV_ORDER.filter((id) =>
            id === "vent" || id === "safe" ? L.containers.includes(id) : id === "poster" ? L.poster : true);
    }

    function lockIcon(x, y) {
        return '<path class="er-locki" d="M' + x + " " + y + " h10 v8 h-10 z M" + (x + 2) + " " + y + " v-3 a3 3 0 0 1 6 0 v3" + '"/>';
    }

    /* ---- Enhanced 3D SVG scene with detailed furniture ---- */
    function svgDefs() {
        return `
        <defs>
            <linearGradient id="er-wallGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#1e293b"/>
                <stop offset="50%" stop-color="#141c2b"/>
                <stop offset="100%" stop-color="#0c1220"/>
            </linearGradient>
            <linearGradient id="er-floorGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#1a2332"/>
                <stop offset="100%" stop-color="#0a0f16"/>
            </linearGradient>
            <linearGradient id="er-woodGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#5c4a3a"/>
                <stop offset="30%" stop-color="#4a3a2a"/>
                <stop offset="70%" stop-color="#3d2f22"/>
                <stop offset="100%" stop-color="#2d2218"/>
            </linearGradient>
            <linearGradient id="er-woodDark" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#3d2f22"/>
                <stop offset="100%" stop-color="#251a12"/>
            </linearGradient>
            <linearGradient id="er-metalGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#4a5568"/>
                <stop offset="50%" stop-color="#2d3748"/>
                <stop offset="100%" stop-color="#1a202c"/>
            </linearGradient>
            <linearGradient id="er-goldGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stop-color="#fcd34d"/>
                <stop offset="50%" stop-color="#d97706"/>
                <stop offset="100%" stop-color="#92400e"/>
            </linearGradient>
            <linearGradient id="er-doorPanel" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#2d3748"/>
                <stop offset="50%" stop-color="#1f2937"/>
                <stop offset="100%" stop-color="#111827"/>
            </linearGradient>
            <linearGradient id="er-cushionGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#4a5568"/>
                <stop offset="100%" stop-color="#2d3748"/>
            </linearGradient>
            <linearGradient id="er-potGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#92400e"/>
                <stop offset="100%" stop-color="#78350f"/>
            </linearGradient>
            <radialGradient id="er-lampGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stop-color="#fde68a" stop-opacity="0.8"/>
                <stop offset="60%" stop-color="#f59e0b" stop-opacity="0.3"/>
                <stop offset="100%" stop-color="#f59e0b" stop-opacity="0"/>
            </radialGradient>
            <radialGradient id="er-uvGrad" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stop-color="#a855f7" stop-opacity="0.9"/>
                <stop offset="40%" stop-color="#7c3aed" stop-opacity="0.5"/>
                <stop offset="100%" stop-color="#7c3aed" stop-opacity="0"/>
            </radialGradient>
            <radialGradient id="er-ambientLight" cx="50%" cy="20%" r="70%">
                <stop offset="0%" stop-color="#5eead4" stop-opacity="0.08"/>
                <stop offset="100%" stop-color="#5eead4" stop-opacity="0"/>
            </radialGradient>
            <pattern id="er-woodPattern" patternUnits="userSpaceOnUse" width="40" height="12" patternTransform="rotate(5)">
                <rect width="40" height="12" fill="#3d2f22"/>
                <path d="M0 4 Q10 2 20 5 T40 4" stroke="#4a3a2a" stroke-width="0.8" fill="none" opacity="0.6"/>
                <path d="M0 8 Q15 6 30 9 T40 8" stroke="#2d2218" stroke-width="0.5" fill="none" opacity="0.4"/>
            </pattern>
            <filter id="er-shadow" x="-20%" y="-20%" width="140%" height="140%">
                <feGaussianBlur in="SourceAlpha" stdDeviation="3"/>
                <feOffset dx="2" dy="4" result="offsetblur"/>
                <feComponentTransfer><feFuncA type="linear" slope="0.35"/></feComponentTransfer>
                <feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge>
            </filter>
            <filter id="er-glow">
                <feGaussianBlur stdDeviation="2.5" result="coloredBlur"/>
                <feMerge><feMergeNode in="coloredBlur"/><feMergeNode in="SourceGraphic"/></feMerge>
            </filter>
            <filter id="er-innerShadow">
                <feOffset dx="0" dy="2"/>
                <feGaussianBlur stdDeviation="2" result="offset-blur"/>
                <feComposite operator="out" in="SourceGraphic" in2="offset-blur" result="inverse"/>
                <feFlood flood-color="#000" flood-opacity="0.4" result="color"/>
                <feComposite operator="in" in="color" in2="inverse" result="shadow"/>
                <feComposite operator="over" in="shadow" in2="SourceGraphic"/>
            </filter>
        </defs>
        `;
    }

    function sceneSVG() {
        if (!state || !state.layout)
            return '<rect x="2" y="2" width="716" height="436" rx="14" fill="#10151d" stroke="#2a3140"/><text x="360" y="220" fill="#667089" font-size="14" text-anchor="middle">Menyiapkan ruangan…</text>';
        const L = state.layout, k = state.known;
        const ids = presentIds();
        if (sel >= ids.length) sel = 0;
        const selId = ids[sel];
        const cls = (id, extra) => "er-obj" + (id === selId ? " er-sel" : "") + (extra ? " " + extra : "");
        const p = [];

        p.push(svgDefs());

        // Room background - wall
        p.push('<rect x="0" y="0" width="720" height="440" rx="12" fill="url(#er-wallGrad)"/>');

        // Ambient ceiling light glow
        p.push('<rect class="er-ambient-glow" x="0" y="0" width="720" height="250" fill="url(#er-ambientLight)" pointer-events="none"/>');

        // Wall texture/pattern lines
        for (let i = 0; i < 8; i++) {
            p.push('<line x1="0" y1="' + (i * 55 + 30) + '" x2="720" y2="' + (i * 55 + 30) + '" stroke="#1a2332" stroke-width="0.5" opacity="0.3"/>');
        }

        // Floor with perspective grid
        p.push('<path d="M0 340 L720 340 L720 440 L0 440 Z" fill="url(#er-floorGrad)"/>');
        // Floor planks
        for (let i = 0; i < 12; i++) {
            const x = i * 60;
            p.push('<line x1="' + x + '" y1="340" x2="' + (x - 20) + '" y2="440" stroke="#0f1520" stroke-width="1" opacity="0.4"/>');
        }
        p.push('<line x1="0" y1="340" x2="720" y2="340" stroke="#2a3140" stroke-width="2"/>');
        p.push('<line x1="0" y1="380" x2="720" y2="380" stroke="#0a0f16" stroke-width="0.5" opacity="0.3"/>');
        p.push('<line x1="0" y1="410" x2="720" y2="410" stroke="#0a0f16" stroke-width="0.5" opacity="0.3"/>');

        // ===== DOOR (detailed 3D wooden door) =====
        p.push('<g data-obj="door" class="' + cls("door") + '" filter="url(#er-shadow)">');
        // Door frame
        p.push('<rect x="600" y="80" width="110" height="280" rx="4" fill="url(#er-woodDark)"/>');
        p.push('<rect x="604" y="84" width="102" height="272" rx="3" fill="url(#er-woodGrad)"/>');
        // Door panels with 3D effect
        p.push('<rect x="612" y="92" width="86" height="100" rx="4" fill="url(#er-doorPanel)" stroke="#0a0f16" stroke-width="1"/>');
        p.push('<rect x="614" y="94" width="82" height="2" fill="#4a5568" opacity="0.3"/>');
        p.push('<rect x="612" y="210" width="86" height="100" rx="4" fill="url(#er-doorPanel)" stroke="#0a0f16" stroke-width="1"/>');
        p.push('<rect x="614" y="212" width="82" height="2" fill="#4a5568" opacity="0.3"/>');
        // Door handle (gold)
        p.push('<circle cx="685" cy="220" r="7" fill="url(#er-goldGrad)" filter="url(#er-glow)"/>');
        p.push('<circle cx="685" cy="220" r="3" fill="#92400e"/>');
        p.push('<rect x="681" y="220" width="8" height="14" rx="2" fill="url(#er-goldGrad)"/>');
        // Keypad with LED glow
        p.push('<rect x="616" y="110" width="50" height="28" rx="3" fill="#0a0f16" stroke="#5eead4" stroke-width="1"/>');
        p.push('<text x="641" y="128" class="er-tiny" text-anchor="middle" fill="#5eead4" filter="url(#er-glow)">• • • •</text>');
        // Keypad indicator LED
        p.push('<circle cx="672" cy="124" r="2" fill="#5eead4" filter="url(#er-glow)"/>');
        p.push('<text x="655" y="370" class="er-lab" text-anchor="middle">pintu</text>');
        p.push('</g>');

        // ===== PAINTING (framed landscape) =====
        p.push('<g data-obj="painting" class="' + cls("painting") + '" filter="url(#er-shadow)">');
        // Ornate gold frame
        p.push('<rect x="58" y="58" width="140" height="98" rx="4" fill="url(#er-goldGrad)"/>');
        p.push('<rect x="62" y="62" width="132" height="90" rx="2" fill="#1a202c"/>');
        // Canvas with landscape
        p.push('<rect x="66" y="66" width="124" height="82" rx="2" fill="#2d3748"/>');
        // Sky gradient
        p.push('<rect x="66" y="66" width="124" height="40" fill="#4a5568"/>');
        // Mountains
        p.push('<path d="M66 106 L100 75 L130 95 L160 70 L190 100 L190 148 L66 148 Z" fill="#374151"/>');
        // Sun/moon
        p.push('<circle cx="165" cy="82" r="8" fill="#fcd34d" opacity="0.8"/>');
        // Sea
        p.push('<path d="M66 120 Q100 115 130 120 T190 120 L190 148 L66 148 Z" fill="#1e3a5f"/>');
        // Order icons on painting if known
        if (state.orderKnown && L.orderLoc === "painting") {
            p.push('<rect x="75" y="82" width="106" height="20" rx="4" fill="rgba(94,234,212,0.15)"/>');
            p.push('<text x="128" y="96" class="er-tiny" text-anchor="middle" fill="#5eead4" font-size="14">' + L.order.map((c) => CARRIER_ICON[c]).join(" ") + "</text>");
        }
        p.push('<text x="128" y="168" class="er-lab" text-anchor="middle">lukisan</text>');
        p.push('</g>');

        // ===== POSTER (with UV reveal animation) =====
        if (L.poster) {
            p.push('<g data-obj="poster" class="' + cls("poster") + '" filter="url(#er-shadow)">');
            // Poster paper
            p.push('<rect x="210" y="60" width="80" height="110" rx="3" fill="#e5e7eb"/>');
            p.push('<rect x="210" y="60" width="80" height="110" rx="3" fill="#f3f4f6" opacity="0.5"/>');
            // Tape strips
            p.push('<rect x="220" y="55" width="20" height="8" fill="#fbbf24" opacity="0.6" transform="rotate(-5 230 59)"/>');
            p.push('<rect x="258" y="55" width="20" height="8" fill="#fbbf24" opacity="0.6" transform="rotate(5 268 59)"/>');
            // Poster content
            if (state.revealed.poster) {
                // UV revealed text with glow
                p.push('<g filter="url(#er-glow)">');
                p.push('<path d="M222 85 h56" stroke="#a855f7" stroke-width="2" stroke-linecap="round" opacity="0.9"/>');
                p.push('<path d="M222 100 h42" stroke="#a855f7" stroke-width="2" stroke-linecap="round" opacity="0.9"/>');
                p.push('<path d="M222 115 h50" stroke="#a855f7" stroke-width="2" stroke-linecap="round" opacity="0.9"/>');
                p.push('<text x="250" y="145" text-anchor="middle" fill="#a855f7" font-size="18">✦</text>');
                p.push('</g>');
                // UV beam effect
                p.push('<ellipse class="er-uv-beam" cx="250" cy="110" rx="50" ry="60" fill="url(#er-uvGrad)" opacity="0.4"/>');
            } else {
                // Blank poster with slight texture
                p.push('<rect x="218" y="75" width="64" height="3" fill="#d1d5db" rx="1"/>');
                p.push('<rect x="218" y="90" width="50" height="3" fill="#d1d5db" rx="1"/>');
                p.push('<rect x="218" y="105" width="58" height="3" fill="#d1d5db" rx="1"/>');
                if (!state.items.uv) {
                    p.push(lockIcon(242, 108));
                } else {
                    // Hint that UV is needed
                    p.push('<text x="250" y="115" text-anchor="middle" fill="#9ca3af" font-size="10" font-style="italic">???</text>');
                }
            }
            if (k.poster) p.push('<circle cx="284" cy="68" r="4" fill="#5eead4" filter="url(#er-glow)"/>');
            p.push('<text x="250" y="186" class="er-lab" text-anchor="middle">poster</text>');
            p.push('</g>');
        }

        // ===== CLOCK (ornate wall clock with pendulum style) =====
        const cd = k.clock ? L.clues.clock.digit : null;
        const handAngle = cd ? cd * 30 : 0;
        p.push('<g data-obj="clock" class="' + cls("clock") + '" filter="url(#er-shadow)">');
        // Clock body (wooden frame)
        p.push('<circle cx="332" cy="112" r="44" fill="url(#er-woodGrad)"/>');
        p.push('<circle cx="332" cy="112" r="40" fill="#1a202c" stroke="url(#er-goldGrad)" stroke-width="3"/>');
        p.push('<circle cx="332" cy="112" r="36" fill="#f5f5f4"/>');
        // Roman numerals
        const numerals = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
        numerals.forEach((num, i) => {
            const angle = (i * 30 - 90) * Math.PI / 180;
            const nx = 332 + Math.cos(angle) * 28;
            const ny = 112 + Math.sin(angle) * 28;
            p.push('<text x="' + nx + '" y="' + (ny + 4) + '" text-anchor="middle" fill="#1a202c" font-size="7" font-weight="bold">' + num + '</text>');
        });
        // Clock hands
        p.push('<line x1="332" y1="112" x2="332" y2="88" stroke="#1a202c" stroke-width="3" stroke-linecap="round" transform="rotate(' + handAngle + ' 332 112)"/>');
        p.push('<line x1="332" y1="112" x2="332" y2="82" stroke="#dc2626" stroke-width="2" stroke-linecap="round" transform="rotate(' + (cd ? cd * 30 + 180 : 90) + ' 332 112)"/>');
        p.push('<circle cx="332" cy="112" r="4" fill="#1a202c"/>');
        p.push('<circle cx="332" cy="112" r="2" fill="url(#er-goldGrad)"/>');
        // Digital display if clue found
        if (cd) {
            p.push('<rect x="320" y="132" width="24" height="12" rx="2" fill="#0a0f16"/>');
            p.push('<text x="332" y="142" text-anchor="middle" fill="#5eead4" font-size="9" font-family="monospace" filter="url(#er-glow)">' + cd + '</text>');
            p.push('<circle cx="360" cy="84" r="4" fill="#5eead4" filter="url(#er-glow)"/>');
        }
        p.push('<text x="332" y="170" class="er-lab" text-anchor="middle">jam</text>');
        p.push('</g>');

        // ===== BOOKSHELF (detailed with varied books) =====
        const bd = k.books ? L.clues.books.digit : 0;
        p.push('<g data-obj="books" class="' + cls("books") + '" filter="url(#er-shadow)">');
        // Shelf frame
        p.push('<rect x="424" y="58" width="188" height="118" rx="4" fill="url(#er-woodDark)"/>');
        p.push('<rect x="428" y="62" width="180" height="110" rx="2" fill="url(#er-woodGrad)"/>');
        // Shelves
        p.push('<rect x="428" y="95" width="180" height="4" fill="#2d2218"/>');
        p.push('<rect x="428" y="130" width="180" height="4" fill="#2d2218"/>');
        // Top shelf books
        const bookColors = ['#dc2626', '#2563eb', '#16a34a', '#9333ea', '#ea580c', '#0891b2', '#4f46e5', '#db2777', '#ca8a04', '#059669', '#7c3aed', '#be123c'];
        let bx = 432;
        for (let i = 0; i < 11; i++) {
            const bw = 10 + (i % 3) * 2;
            const bh = 26 + (i % 4) * 2;
            const by = 95 - bh;
            const color = i < bd ? '#dc2626' : bookColors[i % bookColors.length];
            const pulled = i < bd && i === bd - 1 ? ' transform="rotate(-5 ' + (bx + bw / 2) + ' ' + (by + bh / 2) + ')"' : '';
            p.push('<rect x="' + bx + '" y="' + by + '" width="' + bw + '" height="' + bh + '" rx="1" fill="' + color + '" stroke="#0a0f16" stroke-width="0.5"' + pulled + '/>');
            // Book spine detail
            p.push('<line x1="' + (bx + 2) + '" y1="' + (by + 4) + '" x2="' + (bx + 2) + '" y2="' + (by + bh - 4) + '" stroke="rgba(0,0,0,0.3)" stroke-width="1"/>');
            p.push('<line x1="' + (bx + bw - 2) + '" y1="' + (by + 4) + '" x2="' + (bx + bw - 2) + '" y2="' + (by + bh - 4) + '" stroke="rgba(255,255,255,0.1)" stroke-width="0.5"/>');
            bx += bw + 2;
        }
        // Middle shelf books (fewer)
        bx = 434;
        for (let i = 0; i < 7; i++) {
            const bw = 12 + (i % 2) * 3;
            const bh = 28;
            const by = 130 - bh;
            const color = bookColors[(i + 5) % bookColors.length];
            p.push('<rect x="' + bx + '" y="' + by + '" width="' + bw + '" height="' + bh + '" rx="1" fill="' + color + '" stroke="#0a0f16" stroke-width="0.5"/>');
            bx += bw + 3;
        }
        // Bottom shelf - decorative items
        p.push('<circle cx="445" cy="158" r="8" fill="#92400e"/>'); // globe
        p.push('<rect x="470" y="148" width="20" height="18" fill="#1e40af"/>'); // book stack
        p.push('<rect x="472" y="150" width="20" height="18" fill="#1e3a8a"/>');
        if (k.books) p.push('<circle cx="606" cy="64" r="4" fill="#5eead4" filter="url(#er-glow)"/>');
        p.push('<text x="518" y="190" class="er-lab" text-anchor="middle">rak buku</text>');
        p.push('</g>');

        // ===== VENT (metal grille with depth) =====
        if (L.containers.includes("vent")) {
            p.push('<g data-obj="vent" class="' + cls("vent", state.open.vent ? "er-open" : "") + '" filter="url(#er-shadow)">');
            // Vent frame
            p.push('<rect x="58" y="190" width="100" height="66" rx="4" fill="url(#er-metalGrad)" stroke="#1a202c" stroke-width="1.5"/>');
            p.push('<rect x="64" y="196" width="88" height="54" rx="2" fill="' + (state.open.vent ? "#0a0f16" : "#1a202c") + '"/>');
            // Grille slats with 3D effect
            for (let i = 0; i < 5; i++) {
                const sy = 200 + i * 10;
                p.push('<rect x="68" y="' + sy + '" width="80" height="3" rx="1" fill="' + (state.open.vent ? '#2d3748' : '#4a5568') + '"/>');
                p.push('<rect x="68" y="' + (sy + 3) + '" width="80" height="2" rx="1" fill="' + (state.open.vent ? '#1a202c' : '#2d3748') + '"/>');
            }
            // Screws
            p.push('<circle cx="66" cy="198" r="2" fill="#718096"/>');
            p.push('<circle cx="150" cy="198" r="2" fill="#718096"/>');
            p.push('<circle cx="66" cy="248" r="2" fill="#718096"/>');
            p.push('<circle cx="150" cy="248" r="2" fill="#718096"/>');
            if (!state.open.vent) p.push(lockIcon(146, 184));
            if (k.vent) p.push('<circle cx="152" cy="200" r="4" fill="#5eead4" filter="url(#er-glow)"/>');
            p.push('<text x="108" y="272" class="er-lab" text-anchor="middle">ventilasi</text>');
            p.push('</g>');
        }

        // ===== DESK (detailed wooden desk with lamp and drawers) =====
        p.push('<g data-obj="desk" class="' + cls("desk", state.open.desk ? "er-open" : "") + '" filter="url(#er-shadow)">');
        // Desk shadow on floor
        p.push('<ellipse cx="245" cy="385" rx="100" ry="12" fill="#0a0f16" opacity="0.5"/>');
        // Desk legs
        p.push('<rect x="160" y="285" width="10" height="95" fill="url(#er-woodDark)"/>');
        p.push('<rect x="320" y="285" width="10" height="95" fill="url(#er-woodDark)"/>');
        p.push('<rect x="168" y="340" width="154" height="6" fill="url(#er-woodDark)"/>');
        // Desk top
        p.push('<rect x="150" y="272" width="190" height="16" rx="3" fill="url(#er-woodGrad)"/>');
        p.push('<rect x="150" y="272" width="190" height="3" fill="#5c4a3a" opacity="0.4"/>');
        // Wood grain
        p.push('<rect x="150" y="272" width="190" height="16" rx="3" fill="url(#er-woodPattern)" opacity="0.3"/>');
        // Desk lamp (turned on with glow)
        p.push('<rect x="295" y="250" width="4" height="22" fill="#4a5568"/>');
        p.push('<path d="M285 240 L315 240 L305 250 L295 250 Z" fill="#1a202c"/>');
        p.push('<ellipse cx="300" cy="270" rx="25" ry="8" fill="url(#er-lampGlow)" class="er-ambient-glow"/>');
        // Items on desk
        p.push('<rect x="175" y="260" width="30" height="12" rx="1" fill="#e5e7eb"/>'); // paper
        p.push('<rect x="178" y="263" width="24" height="1" fill="#9ca3af"/>');
        p.push('<rect x="178" y="266" width="18" height="1" fill="#9ca3af"/>');
        p.push('<circle cx="230" cy="266" r="5" fill="#dc2626"/>'); // red pen holder
        p.push('<line x1="230" y1="255" x2="230" y2="265" stroke="#1a202c" stroke-width="2"/>');
        // Drawer
        p.push('<rect class="er-drawer" x="190" y="230" width="110" height="42" rx="4" fill="' + (state.open.desk ? "#0a0f16" : "#2d3748") + '" stroke="#1a202c" stroke-width="2"/>');
        if (state.open.desk) {
            // Open drawer showing contents
            p.push('<rect x="195" y="235" width="100" height="32" fill="#1a202c"/>');
            p.push('<circle cx="245" cy="251" r="6" fill="url(#er-goldGrad)"/>'); // key/item inside
        } else {
            p.push('<rect x="195" y="235" width="100" height="32" rx="2" fill="url(#er-woodGrad)"/>');
            p.push('<circle class="er-drawer" cx="245" cy="251" r="5" fill="url(#er-goldGrad)"/>');
            p.push(lockIcon(280, 240));
        }
        if (k.desk) p.push('<circle cx="294" cy="236" r="4" fill="#5eead4" filter="url(#er-glow)"/>');
        p.push('<text x="245" y="398" class="er-lab" text-anchor="middle">meja &amp; laci</text>');
        p.push('</g>');

        // ===== SAFE (heavy metal safe with dial) =====
        if (L.containers.includes("safe")) {
            p.push('<g data-obj="safe" class="' + cls("safe", state.open.safe ? "er-open" : "") + '" filter="url(#er-shadow)">');
            // Safe shadow
            p.push('<ellipse cx="510" cy="378" rx="48" ry="8" fill="#0a0f16" opacity="0.5"/>');
            // Safe body
            p.push('<rect x="462" y="286" width="96" height="86" rx="6" fill="url(#er-metalGrad)" stroke="#0a0f16" stroke-width="2"/>');
            p.push('<rect x="462" y="286" width="96" height="4" fill="#4a5568" opacity="0.4"/>');
            // Safe door
            p.push('<rect x="470" y="294" width="80" height="70" rx="3" fill="' + (state.open.safe ? "#0a0f16" : "#1f2937") + '" stroke="#0a0f16" stroke-width="1.5"/>');
            if (state.open.safe) {
                // Open safe showing interior
                p.push('<rect x="474" y="298" width="72" height="62" fill="#111827"/>');
                p.push('<rect x="480" y="310" width="60" height="4" fill="#4a5568"/>');
                p.push('<circle cx="510" cy="330" r="8" fill="url(#er-goldGrad)" filter="url(#er-glow)"/>');
            } else {
                // Combination dial
                p.push('<circle cx="510" cy="325" r="16" fill="#1a202c" stroke="#4a5568" stroke-width="2"/>');
                p.push('<circle cx="510" cy="325" r="12" fill="#2d3748"/>');
                // Dial numbers
                for (let i = 0; i < 12; i++) {
                    const angle = (i * 30 - 90) * Math.PI / 180;
                    const nx = 510 + Math.cos(angle) * 14;
                    const ny = 325 + Math.sin(angle) * 14;
                    p.push('<line x1="' + nx + '" y1="' + ny + '" x2="' + (510 + Math.cos(angle) * 10) + '" y2="' + (325 + Math.sin(angle) * 10) + '" stroke="#718096" stroke-width="1"/>');
                }
                p.push('<line x1="510" y1="325" x2="510" y2="315" stroke="#dc2626" stroke-width="2" stroke-linecap="round"/>');
                p.push('<circle cx="510" cy="325" r="3" fill="#dc2626"/>');
                // Handle
                p.push('<rect x="480" y="352" width="60" height="8" rx="4" fill="url(#er-goldGrad)"/>');
                p.push('<circle cx="480" cy="356" r="5" fill="url(#er-goldGrad)"/>');
                p.push('<circle cx="540" cy="356" r="5" fill="url(#er-goldGrad)"/>');
                p.push(lockIcon(540, 280));
            }
            // Rivets
            p.push('<circle cx="468" cy="292" r="2" fill="#718096"/>');
            p.push('<circle cx="552" cy="292" r="2" fill="#718096"/>');
            p.push('<circle cx="468" cy="366" r="2" fill="#718096"/>');
            p.push('<circle cx="552" cy="366" r="2" fill="#718096"/>');
            if (k.safe) p.push('<circle cx="554" cy="298" r="4" fill="#5eead4" filter="url(#er-glow)"/>');
            p.push('<text x="510" y="386" class="er-lab" text-anchor="middle">brankas</text>');
            p.push('</g>');
        }

        // ===== PLANT/BLOOMS (ceramic pot with flowers) =====
        const fd = k.blooms ? L.clues.blooms.digit : 0;
        p.push('<g data-obj="blooms" class="' + cls("blooms") + '" filter="url(#er-shadow)">');
        // Plant shadow
        p.push('<ellipse cx="560" cy="385" rx="35" ry="6" fill="#0a0f16" opacity="0.4"/>');
        // Ceramic pot
        p.push('<path d="M530 330 L535 380 L585 380 L590 330 Z" fill="url(#er-potGrad)" stroke="#451a03" stroke-width="1.5"/>');
        p.push('<rect x="525" y="324" width="70" height="10" rx="3" fill="#78350f"/>');
        p.push('<rect x="525" y="324" width="70" height="3" fill="#92400e" opacity="0.5"/>');
        // Pot rim detail
        p.push('<ellipse cx="560" cy="328" rx="32" ry="3" fill="#451a03" opacity="0.3"/>');
        // Soil
        p.push('<ellipse cx="560" cy="328" rx="28" ry="4" fill="#2d1810"/>');
        // Leaves and stems
        p.push('<path d="M560 326 Q552 280 538 255" fill="none" stroke="#166534" stroke-width="4" stroke-linecap="round"/>');
        p.push('<path d="M560 326 Q560 270 565 240" fill="none" stroke="#15803d" stroke-width="4" stroke-linecap="round"/>');
        p.push('<path d="M560 326 Q572 275 590 252" fill="none" stroke="#166534" stroke-width="4" stroke-linecap="round"/>');
        // Leaf shapes
        p.push('<ellipse cx="540" cy="260" rx="10" ry="5" fill="#15803d" transform="rotate(-25 540 260)"/>');
        p.push('<ellipse cx="566" cy="245" rx="9" ry="5" fill="#166534" transform="rotate(5 566 245)"/>');
        p.push('<ellipse cx="588" cy="258" rx="10" ry="5" fill="#15803d" transform="rotate(30 588 258)"/>');
        // Flowers (bloom when clue found)
        BLOOM_POS.forEach((pos, i) => {
            if (i < fd) {
                // Full bloomed flower with petals
                const [fx, fy] = pos;
                const colors = ['#f472b6', '#ec4899', '#db2777', '#f9a8d4'];
                const color = colors[i % colors.length];
                // Petals
                for (let p2 = 0; p2 < 5; p2++) {
                    const angle = (p2 * 72) * Math.PI / 180;
                    const px = fx + Math.cos(angle) * 5;
                    const py = fy + Math.sin(angle) * 5;
                    p.push('<circle cx="' + px + '" cy="' + py + '" r="4" fill="' + color + '" opacity="0.9"/>');
                }
                p.push('<circle cx="' + fx + '" cy="' + fy + '" r="3" fill="#fbbf24"/>');
            } else {
                // Bud
                p.push('<circle cx="' + pos[0] + '" cy="' + pos[1] + '" r="3.5" fill="#2d3748"/>');
            }
        });
        if (k.blooms) p.push('<circle cx="602" cy="232" r="4" fill="#5eead4" filter="url(#er-glow)"/>');
        p.push('<text x="560" y="398" class="er-lab" text-anchor="middle">tanaman</text>');
        p.push('</g>');

        // ===== SOFA (detailed 3D sofa with cushions) =====
        p.push('<g data-obj="sofa" class="' + cls("sofa", state.looted.sofa ? "er-looted" : "") + '" filter="url(#er-shadow)">');
        // Sofa shadow
        p.push('<ellipse cx="115" cy="382" rx="80" ry="10" fill="#0a0f16" opacity="0.5"/>');
        // Sofa base
        p.push('<rect x="34" y="336" width="160" height="40" rx="10" fill="#1f2937" stroke="#111827" stroke-width="1.5"/>');
        // Back rest
        p.push('<rect x="34" y="308" width="160" height="32" rx="10" fill="#374151" stroke="#1f2937" stroke-width="1"/>');
        p.push('<rect x="36" y="310" width="156" height="4" fill="#4b5563" opacity="0.4"/>');
        // Arm rests
        p.push('<rect x="28" y="315" width="20" height="55" rx="8" fill="#374151" stroke="#1f2937" stroke-width="1"/>');
        p.push('<rect x="180" y="315" width="20" height="55" rx="8" fill="#374151" stroke="#1f2937" stroke-width="1"/>');
        // Seat cushions
        p.push('<rect x="44" y="340" width="65" height="22" rx="8" fill="url(#er-cushionGrad)" stroke="#1f2937" stroke-width="0.5"/>');
        p.push('<rect x="119" y="340" width="65" height="22" rx="8" fill="url(#er-cushionGrad)" stroke="#1f2937" stroke-width="0.5"/>');
        // Cushion details (stitching)
        p.push('<line x1="76" y1="342" x2="76" y2="360" stroke="#1f2937" stroke-width="1" opacity="0.4"/>');
        p.push('<line x1="152" y1="342" x2="152" y2="360" stroke="#1f2937" stroke-width="1" opacity="0.4"/>');
        // Throw pillows
        p.push('<rect x="50" y="318" width="22" height="16" rx="4" fill="#7c3aed" opacity="0.9"/>');
        p.push('<rect x="156" y="318" width="22" height="16" rx="4" fill="#0891b2" opacity="0.9"/>');
        // Legs
        p.push('<rect x="48" y="372" width="6" height="10" fill="#1a202c"/>');
        p.push('<rect x="174" y="372" width="6" height="10" fill="#1a202c"/>');
        if (state.looted.sofa) {
            p.push('<text x="115" y="352" text-anchor="middle" fill="#6b7280" font-size="9">✓</text>');
        }
        p.push('<text x="115" y="396" class="er-lab" text-anchor="middle">sofa</text>');
        p.push('</g>');

        // ===== RUG (patterned rug on floor) =====
        p.push('<g data-obj="rug" class="' + cls("rug") + '">');
        if (state.looted.rug) {
            // Rolled up rug
            p.push('<ellipse cx="380" cy="410" rx="70" ry="15" fill="#1f2937" stroke="#111827" stroke-width="1.5"/>');
            p.push('<ellipse cx="380" cy="408" rx="65" ry="12" fill="none" stroke="#374151" stroke-width="1"/>');
            p.push('<rect x="315" y="405" width="130" height="10" rx="5" fill="url(#er-woodGrad)"/>');
            // Pattern on rolled rug
            for (let i = 0; i < 5; i++) {
                p.push('<line x1="' + (330 + i * 25) + '" y1="408" x2="' + (330 + i * 25) + '" y2="412" stroke="#dc2626" stroke-width="1" opacity="0.5"/>');
            }
        } else {
            // Flat rug with pattern
            p.push('<ellipse cx="320" cy="405" rx="120" ry="22" fill="#1f2937" stroke="#111827" stroke-width="2"/>');
            p.push('<ellipse cx="320" cy="405" rx="105" ry="18" fill="none" stroke="#4b5563" stroke-width="1"/>');
            p.push('<ellipse cx="320" cy="405" rx="85" ry="14" fill="none" stroke="#6b7280" stroke-width="0.5"/>');
            // Pattern details
            for (let i = 0; i < 8; i++) {
                const angle = (i * 45) * Math.PI / 180;
                const x1 = 320 + Math.cos(angle) * 40;
                const y1 = 405 + Math.sin(angle) * 8;
                const x2 = 320 + Math.cos(angle) * 70;
                const y2 = 405 + Math.sin(angle) * 14;
                p.push('<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="#dc2626" stroke-width="1.5" opacity="0.6"/>');
            }
            // Center medallion
            p.push('<circle cx="320" cy="405" r="8" fill="#dc2626" opacity="0.7"/>');
            p.push('<circle cx="320" cy="405" r="4" fill="#fbbf24" opacity="0.8"/>');
        }
        p.push('<text x="320" y="438" class="er-lab" text-anchor="middle">karpet</text>');
        p.push('</g>');

        // ===== BIN (metal trash can) =====
        p.push('<g data-obj="bin" class="' + cls("bin", state.looted.bin ? "er-looted" : "") + '" filter="url(#er-shadow)">');
        // Bin shadow
        p.push('<ellipse cx="418" cy="395" rx="22" ry="5" fill="#0a0f16" opacity="0.4"/>');
        if (state.looted.bin) {
            // Tipped over bin
            p.push('<g transform="rotate(25 418 375)">');
            p.push('<path d="M398 340 L404 386 L432 386 L438 340 Z" fill="url(#er-metalGrad)" stroke="#111827" stroke-width="1.5"/>');
            p.push('<ellipse cx="418" cy="340" rx="20" ry="5" fill="#1a202c" stroke="#111827" stroke-width="1"/>');
            p.push('<rect x="395" y="336" width="46" height="4" fill="#4a5568"/>');
            p.push('</g>');
            // Scattered trash
            p.push('<rect x="440" y="378" width="15" height="10" rx="2" fill="#e5e7eb" transform="rotate(15 447 383)"/>');
            p.push('<circle cx="452" cy="388" r="4" fill="#dc2626" opacity="0.7"/>');
        } else {
            // Upright bin
            p.push('<path d="M398 340 L404 386 L432 386 L438 340 Z" fill="url(#er-metalGrad)" stroke="#111827" stroke-width="1.5"/>');
            p.push('<ellipse cx="418" cy="340" rx="20" ry="5" fill="#1a202c" stroke="#111827" stroke-width="1"/>');
            p.push('<ellipse cx="418" cy="342" rx="16" ry="3" fill="#0a0f16"/>');
            // Rim
            p.push('<rect x="395" y="336" width="46" height="4" fill="#4a5568"/>');
            p.push('<rect x="395" y="336" width="46" height="1" fill="#718096" opacity="0.5"/>');
            // Vertical ridges
            for (let i = 0; i < 6; i++) {
                const rx = 402 + i * 6;
                p.push('<line x1="' + rx + '" y1="342" x2="' + (rx + 2) + '" y2="384" stroke="#111827" stroke-width="0.5" opacity="0.4"/>');
            }
        }
        p.push('<text x="418" y="406" class="er-lab" text-anchor="middle">sampah</text>');
        p.push('</g>');

        return p.join("");
    }

    /* ---- Bottom bar rendering with inventory and clue progress ---- */
    function renderBottomBar() {
        const bar = $('[data-el="bottomBar"]');
        if (!bar || !state || !state.layout) { bar && (bar.innerHTML = ''); return; }

        const L = state.layout;
        const totalClues = L.carriers.length;
        const foundClues = L.carriers.filter(c => state.known[c]).length;
        const orderStatus = state.orderKnown ? 1 : 0;
        const totalProgress = totalClues + 1;
        const currentProgress = foundClues + orderStatus;

        const html = [];

        // Left section: Clue progress
        html.push('<div class="er-bottom-section">');
        html.push('<div class="er-bottom-label">');
        html.push('<span>🔍 Petunjuk</span>');
        html.push('<div class="er-clue-progress" title="' + foundClues + '/' + totalClues + ' petunjuk ditemukan">');
        for (let i = 0; i < totalClues; i++) {
            const carrier = L.carriers[i];
            html.push('<div class="er-clue-dot' + (state.known[carrier] ? ' found' : '') + '" title="' + CARRIER_LABEL[carrier] + '"></div>');
        }
        html.push('</div>');
        html.push('</div>');
        html.push('<div class="er-clue-dot' + (state.orderKnown ? ' found' : '') + '" title="Urutan" style="background:' + (state.orderKnown ? '#fbbf24' : '#161c28') + ';border-color:' + (state.orderKnown ? '#fbbf24' : '#2a3140') + '"></div>');
        html.push('</div>');

        // Divider
        html.push('<div class="er-divider"></div>');

        // Middle section: Inventory items
        html.push('<div class="er-bottom-section" style="flex:1;overflow-x:auto">');
        html.push('<div class="er-bottom-label">');
        html.push('<span>🎒 Inventaris</span>');
        html.push('<div style="display:flex;gap:6px">');
        const allItems = Object.keys(state.items);
        allItems.forEach(i => {
            const hasItem = state.items[i];
            const isArmed = armedItem === i;
            html.push('<div class="er-inv-slot' + (hasItem ? '' : ' empty') + (isArmed ? ' armed' : '') + '" data-item="' + i + '" title="' + ITEM_LABEL[i] + (hasItem ? ' (klik untuk equip)' : ' (belum ditemukan)') + '">');
            if (hasItem) {
                html.push('<span>' + (ITEM_ICON[i] || '•') + '</span>');
                html.push('<span class="er-inv-label">' + ITEM_LABEL[i] + '</span>');
            } else {
                html.push('<span style="color:#4a5568;font-size:20px">+</span>');
            }
            html.push('</div>');
        });
        html.push('</div>');
        html.push('</div>');
        html.push('</div>');

        // Divider
        html.push('<div class="er-divider"></div>');

        // Right section: Quick actions
        html.push('<div class="er-bottom-section">');
        html.push('<div class="er-bottom-label">');
        html.push('<span>⚡ Aksi</span>');
        html.push('<div style="display:flex;gap:6px">');
        html.push('<button class="er-action-btn" data-virt="notes" title="Buka catatan (N)">📝</button>');
        html.push('<button class="er-action-btn" data-virt="pad" title="Keypad pintu (K)">🔢</button>');
        html.push('<button class="er-action-btn" data-virt="end" title="Akhiri giliran (E)">⏭</button>');
        html.push('</div>');
        html.push('</div>');
        html.push('</div>');

        bar.innerHTML = html.join('');
    }

    function renderNotes() {
        if (!state || !state.layout) return;
        const L = state.layout, k = state.known;
        const rows = [];
        ["clock", "books", "blooms", "desk", "vent", "safe", "poster"].forEach((c) => {
            if (!L.carriers.includes(c)) return;
            rows.push(k[c]
                ? "<li>" + CARRIER_LABEL[c] + " — <b>" + L.clues[c].text + "</b></li>"
                : '<li class="dim">' + CARRIER_LABEL[c] + " — belum ditemukan</li>");
        });
        rows.push(state.orderKnown
            ? "<li>Urutan: <b>" + L.order.map((c) => CARRIER_LABEL[c]).join(" → ") + "</b></li>"
            : '<li class="dim">Urutan: belum diketahui</li>');
        const its = Object.keys(state.items).filter((i) => state.items[i]).map((i) => ITEM_LABEL[i]);
        rows.push('<li class="dim">Inventaris: ' + (its.length ? its.join(", ") : "kosong") + "</li>");
        $('[data-el="noteList"]').innerHTML = rows.join("");
    }

    function updatePad() {
        root.querySelectorAll(".er-digitbar span").forEach((el, i) => { el.textContent = padVal[i] || ""; });
    }

    function render() {
        if (destroyed) return;
        const phase = state ? state.phase : "ready";
        if (phase !== "play") { uiOverlay = null; cheatsOpen = false; }
        if (helpOpen || paused) uiOverlay = null;

        subEl.textContent = state && state.layout
            ? (state.layout.name || levelName(state.level)) + " · Pemain tunggal"
            : "Pilih level";
        statusEl.textContent = !state ? "Menyiapkan…"
            : phase === "ready" ? "Siap"
                : phase === "over" ? (state.winner === 0 ? "Kamu lolos!" : "Giliran habis")
                    : "Bermain";

        hud.level.textContent = state ? String(state.level) : "–";
        hud.round.textContent = state && state.layout ? String(Math.min(MAX_ROUNDS, state.turnsTaken + 1)) : "–";
        hud.best.textContent = best ? best + " giliran" : "–";
        const ap = state && phase === "play" ? state.ap : 0;
        hud.ap.innerHTML = [0, 1, 2].map((i) => '<i class="' + (i < ap ? "on" : "") + '"></i>').join("");

        if (state && state.layout) {
            show(itemsEl);
            const its = Object.keys(state.items).filter((i) => state.items[i]);
            itemsEl.innerHTML = its.length
                ? its.map((i) => '<button type="button" class="er-item' + (armedItem === i ? " armed" : "") + '" data-item="' + i + '">' + ITEM_ICON[i] + ' ' + ITEM_LABEL[i] + "</button>").join("")
                : '<span class="er-none">inventaris kosong</span>';
            if (armedItem && !state.items[armedItem]) armedItem = null;
        } else { itemsEl.innerHTML = ""; hide(itemsEl); }

        world.innerHTML = sceneSVG();
        renderBottomBar();

        const mainModal = helpOpen || cheatsOpen || paused;
        ((phase === "ready" || !state) && !mainModal) ? show(ov.start) : hide(ov.start);
        (phase === "over" && !mainModal) ? show(ov.over) : hide(ov.over);
        (uiOverlay === "keypad" && !mainModal) ? show(ov.keypad) : hide(ov.keypad);
        (uiOverlay === "notes" && !mainModal) ? (renderNotes(), show(ov.notes)) : hide(ov.notes);
        (cheatsOpen && !helpOpen) ? show(ov.cheats) : hide(ov.cheats);
        (paused && !helpOpen && !cheatsOpen) ? show(ov.pause) : hide(ov.pause);
        helpOpen ? show(ov.help) : hide(ov.help);

        if (phase === "ready" || !state) {
            const unlocked = Math.max(1, campaignProgress.unlocked || 1);
            const endless = uiLevel > CAMPAIGN_LEVELS;
            $('[data-el="startInfo"]').textContent = "Level " + uiLevel + " — " + levelName(uiLevel) + (endless ? " (Endless)" : "") + " · Terbuka sampai " + Math.min(unlocked, CAMPAIGN_LEVELS + 9999);
            const sln = $('[data-el="startLevelNum"]');
            if (sln) sln.textContent = String(uiLevel);
            show($('[data-el="startBtn"]'));
            root.querySelectorAll("[data-level]").forEach((b) => {
                const lv = +b.dataset.level;
                b.classList.toggle("on", lv === uiLevel);
                b.disabled = lv > unlocked;
            });
            const prevBtn = $('[data-act="level-prev"]');
            const nextBtnPick = $('[data-act="level-next"]');
            if (prevBtn) prevBtn.disabled = uiLevel <= 1;
            if (nextBtnPick) nextBtnPick.disabled = uiLevel >= unlocked;
        }
        if (phase === "over") {
            const win = state.winner === 0;
            const title = $('[data-el="ovTitle"]');
            title.textContent = win ? "Kamu lolos!" : "Giliran habis";
            title.className = win ? "er-win" : "er-lose";
            const secs = Math.max(0, (Date.now() - state.startedAt) / 1000);
            const cleared100 = win && state.level === CAMPAIGN_LEVELS;
            $('[data-el="ovSub"]').textContent = "Level " + state.level + " — " + levelName(state.level) +
                " · Giliran: " + state.turnsTaken + " · Waktu: " + fmtTime(secs) +
                (state.cheated ? " · (cheat aktif)" : "") +
                (cleared100 ? " · Endless 101+ terbuka!" : "");
            $('[data-el="nextBtn"]').disabled = false;
        }
        if (cheatsOpen) {
            const cc = $('[data-el="cheatCode"]');
            cheatCodeShown && state && state.layout ? (cc.textContent = state.layout.code, show(cc)) : hide(cc);
        }
        updatePad();

        endBtn.disabled = !state || phase !== "play" || Boolean(mainModal);
        show(cheatBtn);
        cheatBtn.classList.toggle("on", cheatsOpen);
        show($('[data-el="touchCheat"]'));
        show(restartBtn);
        if (pauseBtn) {
            const label = pauseBtn.querySelector(".gui-btn-label");
            if (label) label.textContent = paused ? "Resume" : "Pause";
            pauseBtn.setAttribute("aria-label", paused ? "Resume" : "Pause");
            pauseBtn.disabled = phase !== "play";
        }

        const fx = state && state.fx;
        if (fx && fx.n !== lastFxN) {
            lastFxN = fx.n;
            if (fx.id) {
                const g = world.querySelector('[data-obj="' + fx.id + '"]');
                if (g) g.classList.add("er-fx-" + fx.kind);

                // Spawn particles based on effect type
                const center = getObjCenter(fx.id);
                if (fx.kind === "clue") {
                    spawnParticles(center[0], center[1], "#5eead4", 16);
                } else if (fx.kind === "item") {
                    spawnParticles(center[0], center[1], "#fbbf24", 20);
                } else if (fx.kind === "unlock") {
                    spawnParticles(center[0], center[1], "#a855f7", 18);
                } else if (fx.kind === "uv") {
                    spawnParticles(center[0], center[1], "#c084fc", 24);
                } else if (fx.kind === "deny") {
                    spawnParticles(center[0], center[1], "#ef4444", 8);
                }
            }

            if (fx.kind === "win") {
                // Victory celebration - multiple particle bursts
                const door = getObjCenter("door");
                for (let i = 0; i < 3; i++) {
                    setTimeout(() => {
                        spawnParticles(door[0] + (Math.random() - 0.5) * 60, door[1] + (Math.random() - 0.5) * 80, "#5eead4", 15);
                        spawnParticles(door[0] + (Math.random() - 0.5) * 60, door[1] + (Math.random() - 0.5) * 80, "#fbbf24", 12);
                    }, i * 200);
                }
                padVal = ""; updatePad();
            }
            if (fx.kind === "badcode") {
                $('[data-el="padCard"]')?.classList.add("er-fx-badcode");
                later("fx-badcode", () => $('[data-el="padCard"]')?.classList.remove("er-fx-badcode"), 450);
                padVal = ""; updatePad();
                $('[data-el="padMsg"]').textContent = "Kode salah. Coba lagi.";
            }
            const text = fx.priv || fx.pub;
            if (text) {
                toast.textContent = text;
                toast.classList.add("show");
                later("toast", () => toast.classList.remove("show"), 3200);
            }
        }
    }

    function padPress(k) {
        if (paused || helpOpen || cheatsOpen) return;
        if (k === "clr") padVal = "";
        else if (k === "ok") {
            if (padVal.length === 4) {
                $('[data-el="padMsg"]').textContent = "Memeriksa…";
                submitAction({ type: "code", value: padVal });
            } else $('[data-el="padMsg"]').textContent = "Butuh 4 digit.";
        } else if (padVal.length < 4) padVal += k;
        updatePad();
    }

    function actOn(id, forceInspect) {
        if (paused || helpOpen || cheatsOpen) return;
        if (!state || state.phase !== "play") return;
        if (id === "door") { uiOverlay = "keypad"; padVal = ""; $('[data-el="padMsg"]').textContent = "Masukkan 4 digit."; render(); return; }
        if (armedItem && !forceInspect) { submitAction({ type: "use", item: armedItem, id }); armedItem = null; }
        else submitAction({ type: "inspect", id });
    }

    function handleAct(act) {
        switch (act) {
            case "start": submitAction({ type: "start", level: uiLevel }); break;
            case "replay": submitAction({ type: "start", level: state ? state.level : uiLevel }); break;
            case "next": submitAction({ type: "start", level: (state ? state.level : uiLevel) + 1 }); break;
            case "restart": restartGame(); break;
            case "resume": togglePause(false); break;
            case "end": if (!paused && !helpOpen && !cheatsOpen && state && state.phase === "play") submitAction({ type: "end" }); break;
            case "notes": if (!paused && !helpOpen && !cheatsOpen) { uiOverlay = uiOverlay === "notes" ? null : "notes"; render(); } break;
            case "cheats": toggleCheats(); break;
            case "close": uiOverlay = null; cheatsOpen = false; render(); break;
            case "level-prev": uiLevel = Math.max(1, uiLevel - 1); render(); break;
            case "level-next": uiLevel = Math.min(Math.max(1, campaignProgress.unlocked || 1), uiLevel + 1); render(); break;
        }
    }

    function handleVirt(v) {
        if (paused || helpOpen || cheatsOpen) return;
        const ids = presentIds();
        switch (v) {
            case "prev": sel = (sel - 1 + ids.length) % ids.length; render(); break;
            case "next": sel = (sel + 1) % ids.length; render(); break;
            case "act": actOn(ids[sel]); break;
            case "item": {
                if (!state) break;
                const its = Object.keys(state.items).filter((i) => state.items[i]);
                armedItem = !its.length ? null : its[(its.indexOf(armedItem) + 1) % its.length];
                render(); break;
            }
            case "pad": actOn("door"); break;
            case "notes": handleAct("notes"); break;
            case "end": handleAct("end"); break;
            case "cheat": handleAct("cheats"); break;
        }
    }

    function handleClick(event) {
        const el = event.target.closest("[data-exit],[data-help],[data-help-close],[data-pause],[data-act],[data-obj],[data-k],[data-item],[data-level],[data-cheat],[data-virt]");
        if (!el) return;
        if (el.hasAttribute("data-exit")) { onExit(); return; }
        if (el.hasAttribute("data-help")) { toggleHelp(); return; }
        if (el.hasAttribute("data-help-close")) { toggleHelp(false); return; }
        if (el.hasAttribute("data-pause")) { togglePause(); return; }
        if (el.dataset.act) { handleAct(el.dataset.act); return; }
        if (el.dataset.level) {
            const unlocked = Math.max(1, campaignProgress.unlocked || 1);
            uiLevel = Math.min(unlocked, Math.max(1, +el.dataset.level || 1));
            render();
            return;
        }
        if (el.dataset.k) { padPress(el.dataset.k); return; }
        if (el.dataset.item) {
            if (paused || helpOpen || cheatsOpen) return;
            // In bottom bar, toggle equip; in top HUD, same
            if (state && state.items[el.dataset.item]) {
                armedItem = armedItem === el.dataset.item ? null : el.dataset.item;
            }
            render();
            return;
        }
        if (el.dataset.cheat) { submitAction({ type: "cheat", key: el.dataset.cheat }); return; }
        if (el.dataset.virt) { handleVirt(el.dataset.virt); return; }
        if (el.dataset.obj) {
            const ids = presentIds();
            const idx = ids.indexOf(el.dataset.obj);
            if (idx >= 0) sel = idx;
            actOn(el.dataset.obj);
        }
    }

    function onKey(e) {
        if (destroyed || e.ctrlKey || e.metaKey || e.altKey) return;
        const tag = (e.target && e.target.tagName) || "";
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (e.target && e.target.isContentEditable)) return;
        const code = e.code || "";
        const k = e.key;
        if (code === "KeyH" || k === "?") { if (!e.repeat) toggleHelp(); e.preventDefault(); return; }
        if (code === "KeyC") { if (!e.repeat && !helpOpen) toggleCheats(); e.preventDefault(); return; }
        if (code === "KeyP") { if (!e.repeat && !helpOpen && !cheatsOpen) togglePause(); e.preventDefault(); return; }
        if (k === "Escape") {
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) toggleCheats(false);
            else if (paused) togglePause(false);
            else if (uiOverlay) { uiOverlay = null; render(); }
            else if (armedItem) { armedItem = null; render(); }
            e.preventDefault(); return;
        }
        if (code === "KeyR") { if (!e.repeat) restartGame(); e.preventDefault(); return; }
        if (!state) return;
        if (helpOpen || cheatsOpen || paused) { e.preventDefault(); return; }
        if (uiOverlay === "keypad") {
            if (/^[0-9]$/.test(k)) { e.preventDefault(); padPress(k); }
            else if (k === "Enter") { e.preventDefault(); padPress("ok"); }
            else if (k === "Backspace") { e.preventDefault(); padPress("clr"); }
            return;
        }
        if (tag === "BUTTON") return;
        if (state.phase === "ready" && (k === "Enter" || k === " ")) { e.preventDefault(); submitAction({ type: "start", level: uiLevel }); return; }
        if (state.phase !== "play") return;
        const ids = presentIds();
        if (k === "ArrowLeft" || k === "ArrowRight") {
            e.preventDefault();
            sel = (sel + (k === "ArrowRight" ? 1 : -1) + ids.length) % ids.length;
            render(); return;
        }
        if (k === "Enter" || k === " ") { e.preventDefault(); actOn(ids[sel]); return; }
        const low = k.toLowerCase();
        if (low === "i") actOn(ids[sel], true);
        else if (low === "u") { if (armedItem) actOn(ids[sel]); }
        else if (low === "n") handleAct("notes");
        else if (low === "k") actOn("door");
        else if (low === "e") handleAct("end");
    }

    function onWheel(e) {
        if (!state || state.phase !== "play" || uiOverlay || paused || helpOpen || cheatsOpen) return;
        e.preventDefault();
        const ids = presentIds();
        sel = (sel + (e.deltaY > 0 ? 1 : -1) + ids.length) % ids.length;
        render();
    }
    function onHover(e) {
        if (paused || helpOpen || cheatsOpen || uiOverlay) return;
        const g = e.target.closest ? e.target.closest("[data-obj]") : null;
        if (!g) return;
        const idx = presentIds().indexOf(g.dataset.obj);
        if (idx >= 0 && idx !== sel) { sel = idx; render(); }
    }

    root.addEventListener("click", handleClick);
    document.addEventListener("keydown", onKey);
    sceneSvg.addEventListener("wheel", onWheel, { passive: false });
    sceneSvg.addEventListener("pointerover", onHover);

    const clockTimer = setInterval(() => {
        if (paused || !state || state.phase !== "play") return;
        hud.time.textContent = fmtTime((Date.now() - state.startedAt) / 1000);
    }, 500);

    state = { phase: "ready", level: 1, fx: { n: 0 } };
    render();

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"escape-room"));
            destroyed = true;
            root.removeEventListener("click", handleClick);
            document.removeEventListener("keydown", onKey);
            sceneSvg.removeEventListener("wheel", onWheel);
            sceneSvg.removeEventListener("pointerover", onHover);
            clearTimers(); clearInterval(clockTimer);
            root.replaceChildren();
        },
    };
}
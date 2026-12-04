/*
 * pattern-party.js â€” Pattern Party (kids)
 * ---------------------------------------------------------------
 * Mengikuti template game baru:
 *   1. META di bawah (id harus sama dengan nama file tanpa .js).
 *   2. Logika game ada di mount().
 *   3. Setelah edit, jalankan: node tools/build-games-manifest.mjs
 *
 * Mode:
 *   - Singleplayer: temukan aturan pola dan pilih ubin berikutnya.
 * Random per match (di-generate host lalu di-publish ke semua klien):
 *   - seed level  -> soal acak tapi DIJAMIN bisa diselesaikan.
 *   - giliran pertama (siapa jalan duluan).
 *   - kursi pemain (multiplayer: host/guest bisa duduk di seat 0/1 acak).
 */

import { iconSVG } from "../JS/icons.js";
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- pattern-party (.pp-) ---- */
.game-app.pp.game-fill > .pp-panel[data-board]{position:relative;flex:1 1 auto;min-height:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:72px 16px 16px;overflow:hidden}
.game-app.pp.game-fill > .pp-panel[data-board]:has(.gui-ov:not([hidden])){min-height:min(70dvh,620px)}
.pp-stage{position:relative;display:flex;flex-direction:column;align-items:center;gap:14px;width:min(100%,560px);margin:0 auto}
.pp-row{display:flex;align-items:center;justify-content:center;gap:10px;width:100%;flex-wrap:nowrap}
.pp-tile{width:clamp(52px,11vw,88px);max-width:100%;aspect-ratio:1/1;border:2px solid var(--gui-line);border-radius:16px;background:var(--gui-surface);display:grid;place-items:center;padding:8px;box-shadow:0 2px 0 color-mix(in srgb,var(--gui-line) 60%,transparent);flex:0 1 88px;min-width:0}
.pp-tile svg{width:100%;height:100%;display:block}
.pp-hole{border-style:dashed;border-color:var(--gui-accent);background:color-mix(in srgb,var(--gui-accent-soft) 55%,var(--gui-surface));color:var(--gui-accent)}
.pp-hole.filled{border-style:solid}
.pp-q{font:800 clamp(28px,5vw,40px)/1 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--gui-accent);opacity:.8}
.pp-prompt{font:700 13px/1.4 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--gui-muted);text-align:center;letter-spacing:.02em}
.pp-opts{gap:12px}
.pp-opt{cursor:pointer;padding:8px;position:relative;transition:transform .12s ease,border-color .12s ease,box-shadow .12s ease,background .12s ease}
.pp-opt:hover:not(:disabled){transform:translateY(-2px);border-color:var(--gui-accent);box-shadow:0 6px 14px rgba(0,0,0,.08)}
.pp-opt:active:not(:disabled){transform:translateY(0)}
.pp-opt:disabled{cursor:default}
.pp-opt.sel{border-color:var(--gui-accent);box-shadow:0 0 0 3px var(--gui-accent-soft)}
.pp-opt.hint{border-color:var(--gui-green);box-shadow:0 0 0 3px color-mix(in srgb,var(--gui-green) 20%,transparent)}
.pp-opt.right{border-color:var(--gui-green);background:color-mix(in srgb,var(--gui-green) 14%,var(--gui-surface))}
.pp-opt.wrong{border-color:var(--gui-red);background:color-mix(in srgb,var(--gui-red) 12%,var(--gui-surface))}
.pp-opt.dim,.pp-opt.cut{opacity:.35}
.pp-opt.cut{filter:grayscale(.5)}
.pp-kbd{position:absolute;top:6px;left:6px;min-width:20px;height:20px;padding:0 4px;border-radius:6px;background:var(--gui-surface-soft);border:1px solid var(--gui-line);color:var(--gui-muted);font:700 10px/20px ui-monospace,SFMono-Regular,Menlo,monospace;text-align:center}
.pp-fb{min-height:24px;font:700 13px/1.4 ui-monospace,SFMono-Regular,Menlo,monospace;text-align:center;color:var(--gui-muted)}
.pp-fb.ok{color:var(--gui-green)}
.pp-fb.bad{color:var(--gui-red)}
.pp-fb.wait{color:var(--gui-muted)}
.pp-status{gap:8px}
.pp-dots{display:inline-flex;align-items:center;gap:4px;padding:4px 8px}
.pp-dot{width:8px;height:8px;border-radius:50%;background:var(--gui-line);flex:none}
.pp-dot.ok{background:var(--gui-green)}
.pp-dot.bad{background:var(--gui-red)}
.pp-dot.now{background:var(--gui-accent);box-shadow:0 0 0 3px var(--gui-accent-soft)}
.pp-burst{position:absolute;inset:0;pointer-events:none;overflow:visible}
.pp-star{position:absolute;width:18px;height:18px;margin:-9px 0 0 -9px;animation:pp-burst .85s ease-out forwards}
.pp-star svg{width:100%;height:100%;display:block}
@keyframes pp-burst{0%{opacity:0;transform:translate(0,0) scale(.4)}20%{opacity:1}100%{opacity:0;transform:translate(var(--pp-dx),var(--pp-dy)) scale(1)}}
.pp-pop{animation:pp-pop .35s ease-out}
@keyframes pp-pop{0%{transform:scale(.7);opacity:.5}60%{transform:scale(1.08)}100%{transform:scale(1);opacity:1}}
.pp-toast{position:absolute;left:50%;top:10px;transform:translateX(-50%) translateY(-8px);padding:8px 14px;border-radius:999px;background:var(--gui-surface);border:1px solid var(--gui-line);color:var(--gui-ink);font:700 11px/1 ui-monospace,SFMono-Regular,Menlo,monospace;box-shadow:var(--gui-shadow);opacity:0;pointer-events:none;z-index:2;white-space:nowrap}
.pp-toast.show{animation:pp-toast 1.8s ease forwards}
@keyframes pp-toast{0%{opacity:0;transform:translateX(-50%) translateY(-8px)}12%{opacity:1;transform:translateX(-50%) translateY(0)}75%{opacity:1;transform:translateX(-50%) translateY(0)}100%{opacity:0;transform:translateX(-50%) translateY(-8px)}}
.game-app.pp .gui-pad.custom-pad{display:none;justify-content:center;gap:10px;padding:8px 0 0}
.gui.touch .game-app.pp .gui-pad.custom-pad{display:flex}
.pp-pad-btn{min-width:64px;min-height:52px;padding:10px 16px;border:1px solid var(--gui-line);border-radius:14px;background:var(--gui-surface);color:var(--gui-ink);font:800 14px/1 ui-monospace,SFMono-Regular,Menlo,monospace;cursor:pointer;touch-action:manipulation;display:inline-flex;align-items:center;justify-content:center}
.pp-pad-btn svg{width:18px;height:18px;display:block;flex:none}
.pp-pad-btn:active:not(:disabled),.pp-pad-btn:hover:not(:disabled){border-color:var(--gui-accent);color:var(--gui-accent);background:var(--gui-accent-soft)}
.pp-pad-btn:disabled{opacity:.45;cursor:default}
.pp-pad-ok{min-width:96px;background:var(--gui-accent-soft);border-color:var(--gui-accent);color:var(--gui-accent)}
.pp-ov-actions{display:flex;flex-direction:column;gap:10px;margin-top:14px}
.pp-ov-actions .gui-btn{width:100%}
.pp-note{margin:10px 0 0;font:600 11px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--gui-muted)}
.pp-cheat-dot{width:8px;height:8px;border-radius:50%;background:var(--gui-amber);margin-left:4px;flex:none;display:inline-block}
@media (max-width:640px){
  .game-app.pp.game-fill > .pp-panel[data-board]{padding:96px 12px 12px;gap:10px}
  .game-app.pp.game-fill > .pp-panel[data-board]:has(.gui-ov:not([hidden])){min-height:min(70dvh,620px)}
  .pp-stage{gap:12px}
  .pp-row{gap:8px}
  .pp-tile{width:clamp(48px,17vw,72px);border-radius:14px;padding:6px}
  .pp-prompt{font-size:12px}
  .pp-kbd{display:none}
  .pp-fb{font-size:12px;min-height:20px}
  .pp-toast{font-size:10px;max-width:calc(100% - 16px);white-space:normal;text-align:center}
}
@media (prefers-reduced-motion:reduce){
  .pp-star,.pp-pop,.pp-toast.show,.pp-opt{animation:none !important;transition:none !important}
}
`;


export const META = {
    id: "pattern-party", // harus sama dengan nama file (tanpa .js)
    name: "Pattern Party",
    category: "kids",
    catLabel: "Kids",
    desc: "Spot the rule and tap the tile that comes next in this singleplayer pattern puzzle.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="17" width="12" height="14" rx="3"/><circle cx="9" cy="24" r="4.5"/><rect x="18" y="17" width="12" height="14" rx="3"/><rect x="21.5" y="21.5" width="5" height="5" rx="1"/><rect x="33" y="17" width="12" height="14" rx="3" stroke-dasharray="4 3"/><path d="M36.5 21.2c0-2.7 5-3.3 5 .3 0 2-2.4 2-2.4 4.2"/><path d="M39.1 28.9v.01"/></svg>',
    bg: ["#c4b5fd", "#a78bfa"],
    bestKey: "patternPartyCampaign_v1",
};

/* ================================================================
 * CAMPAIGN CONTRACT (GAME_LEVEL_AUDIT.md, kids category)
 * - 100 handcrafted predefined levels in this same file.
 * - Level 101+ = endless generator ronde.
 * - Old progress reset/versioned (patternPartyBest ignored).
 * - Level shape: { id, seq, options, answerIdx, timer, kind, label }
 *   seq = 4 shown tiles + 5th is the answer tile; options = 3 choices.
 * ================================================================ */
const CAMPAIGN_LEVELS = 100;
const PROGRESS_KEY = "patternPartyCampaign_v1";
const PROGRESS_SCHEMA = 1;
const LEGACY_BEST_KEY = "patternPartyBest";

const SHAPES = ["circle", "square", "triangle", "diamond", "star"];
const COLORS = ["red", "blue", "yellow", "green", "purple"];

const LABELS = {
    ab: "Alternating shapes",
    abColor: "Alternating colors",
    abc: "Three-shape cycle",
    aab: "Two-and-one rhythm",
    aabb: "Pair rhythm",
    abb: "One-and-two rhythm",
    abcColor: "Three-color cycle",
    abSync: "Shapes + colors together",
    wave: "Bouncing pattern",
    abcd: "Four-shape cycle",
    mix23: "Mixed cycles: 2 shapes x 3 colors",
    mix32: "Mixed cycles: 3 shapes x 2 colors",
};

/* xorshift32 + avalanche mix, deterministic per seed. */
function makeRng(seed) {
    let s = (Math.imul(seed >>> 0, 2654435761) + 2) >>> 0;
    s = Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) >>> 0;
    s = Math.imul(s ^ (s >>> 12), 0x297a2d39) >>> 0;
    s = (s ^ (s >>> 15)) >>> 0;
    if (s === 0) s = 0x9e3779b9;
    return function () {
        s ^= s << 13; s >>>= 0;
        s ^= s >>> 17;
        s ^= s << 5;  s >>>= 0;
        return s / 4294967296;
    };
}

/* Fisher-Yates ber-seed; tidak memutasi input. */
function shuffle(arr, r) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(r() * (i + 1));
        const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
}

const tile = (shape, color) => ({ shape, color });
const tkey = (t) => t.shape + ":" + t.color;
const cloneTile = (t) => ({ shape: t.shape, color: t.color });
const clonePattern = (p) => ({
    id: p.id,
    seq: p.seq.map(cloneTile),
    options: p.options.map(cloneTile),
    answerIdx: p.answerIdx,
    timer: p.timer,
    kind: p.kind,
    label: p.label || LABELS[p.kind] || p.kind,
});

/* Build a level object from explicit handcrafted data. */
function lvl(id, seq, options, answerIdx, timer, kind) {
    return { id, seq: seq.map(cloneTile), options: options.map(cloneTile), answerIdx, timer, kind, label: LABELS[kind] || kind };
}

/* ---------- 100 handcrafted predefined levels ----------
 * Curve: 1-20 intro (no timer, simple AB/ABC/color), 21-40 rhythm+color cycles,
 * 41-60 sync/wave/abcd (gentle timer), 61-80 mixed cycles (shorter timer),
 * 81-100 mastery mix (tight but fair timer). All kid-friendly, clear visuals.
 */
const LEVELS = Object.freeze([
    // 1-10: Alternating shapes (AB), single color, no timer
    lvl(1,  [tile("circle","blue"),tile("square","blue"),tile("circle","blue"),tile("square","blue"),tile("circle","blue")], [tile("circle","blue"),tile("triangle","blue"),tile("square","blue")], 0, 0, "ab"),
    lvl(2,  [tile("square","red"),tile("triangle","red"),tile("square","red"),tile("triangle","red"),tile("square","red")], [tile("diamond","red"),tile("square","red"),tile("triangle","red")], 1, 0, "ab"),
    lvl(3,  [tile("star","yellow"),tile("circle","yellow"),tile("star","yellow"),tile("circle","yellow"),tile("star","yellow")], [tile("star","yellow"),tile("circle","yellow"),tile("diamond","yellow")], 0, 0, "ab"),
    lvl(4,  [tile("diamond","green"),tile("star","green"),tile("diamond","green"),tile("star","green"),tile("diamond","green")], [tile("star","green"),tile("triangle","green"),tile("diamond","green")], 2, 0, "ab"),
    lvl(5,  [tile("triangle","purple"),tile("diamond","purple"),tile("triangle","purple"),tile("diamond","purple"),tile("triangle","purple")], [tile("triangle","purple"),tile("circle","purple"),tile("diamond","purple")], 0, 0, "ab"),
    // 6-10: Alternating colors (abColor), same shape, no timer
    lvl(6,  [tile("circle","red"),tile("circle","blue"),tile("circle","red"),tile("circle","blue"),tile("circle","red")], [tile("circle","yellow"),tile("circle","red"),tile("circle","blue")], 1, 0, "abColor"),
    lvl(7,  [tile("square","green"),tile("square","yellow"),tile("square","green"),tile("square","yellow"),tile("square","green")], [tile("square","green"),tile("square","purple"),tile("square","yellow")], 0, 0, "abColor"),
    lvl(8,  [tile("star","purple"),tile("star","red"),tile("star","purple"),tile("star","red"),tile("star","purple")], [tile("star","red"),tile("star","purple"),tile("star","blue")], 1, 0, "abColor"),
    lvl(9,  [tile("triangle","blue"),tile("triangle","green"),tile("triangle","blue"),tile("triangle","green"),tile("triangle","blue")], [tile("triangle","blue"),tile("triangle","green"),tile("triangle","yellow")], 0, 0, "abColor"),
    lvl(10, [tile("diamond","yellow"),tile("diamond","purple"),tile("diamond","yellow"),tile("diamond","purple"),tile("diamond","yellow")], [tile("diamond","red"),tile("diamond","yellow"),tile("diamond","purple")], 1, 0, "abColor"),

    // 11-20: Three-shape cycle (ABC), no timer
    lvl(11, [tile("circle","red"),tile("square","red"),tile("triangle","red"),tile("circle","red"),tile("square","red")], [tile("square","red"),tile("triangle","red"),tile("star","red")], 0, 0, "abc"),
    lvl(12, [tile("star","blue"),tile("diamond","blue"),tile("circle","blue"),tile("star","blue"),tile("diamond","blue")], [tile("circle","blue"),tile("diamond","blue"),tile("square","blue")], 1, 0, "abc"),
    lvl(13, [tile("triangle","green"),tile("circle","green"),tile("star","green"),tile("triangle","green"),tile("circle","green")], [tile("star","green"),tile("circle","green"),tile("diamond","green")], 1, 0, "abc"),
    lvl(14, [tile("square","yellow"),tile("diamond","yellow"),tile("triangle","yellow"),tile("square","yellow"),tile("diamond","yellow")], [tile("diamond","yellow"),tile("circle","yellow"),tile("triangle","yellow")], 0, 0, "abc"),
    lvl(15, [tile("diamond","purple"),tile("star","purple"),tile("square","purple"),tile("diamond","purple"),tile("star","purple")], [tile("square","purple"),tile("star","purple"),tile("circle","purple")], 1, 0, "abc"),
    lvl(16, [tile("circle","green"),tile("triangle","green"),tile("diamond","green"),tile("circle","green"),tile("triangle","green")], [tile("triangle","green"),tile("star","green"),tile("diamond","green")], 0, 0, "abc"),
    lvl(17, [tile("star","red"),tile("square","red"),tile("circle","red"),tile("star","red"),tile("square","red")], [tile("diamond","red"),tile("square","red"),tile("circle","red")], 1, 0, "abc"),
    lvl(18, [tile("triangle","blue"),tile("diamond","blue"),tile("star","blue"),tile("triangle","blue"),tile("diamond","blue")], [tile("star","blue"),tile("circle","blue"),tile("diamond","blue")], 2, 0, "abc"),
    lvl(19, [tile("square","purple"),tile("circle","purple"),tile("diamond","purple"),tile("square","purple"),tile("circle","purple")], [tile("diamond","purple"),tile("circle","purple"),tile("star","purple")], 1, 0, "abc"),
    lvl(20, [tile("diamond","yellow"),tile("triangle","yellow"),tile("circle","yellow"),tile("diamond","yellow"),tile("triangle","yellow")], [tile("triangle","yellow"),tile("square","yellow"),tile("circle","yellow")], 0, 0, "abc"),

    // 21-30: Rhythm patterns (AAB/AABB/ABB), no timer
    lvl(21, [tile("circle","red"),tile("circle","red"),tile("square","red"),tile("circle","red"),tile("circle","red")], [tile("circle","red"),tile("square","red"),tile("triangle","red")], 0, 0, "aab"),
    lvl(22, [tile("star","blue"),tile("star","blue"),tile("triangle","blue"),tile("star","blue"),tile("star","blue")], [tile("diamond","blue"),tile("star","blue"),tile("triangle","blue")], 1, 0, "aab"),
    lvl(23, [tile("diamond","green"),tile("diamond","green"),tile("circle","green"),tile("diamond","green"),tile("diamond","green")], [tile("diamond","green"),tile("star","green"),tile("circle","green")], 0, 0, "aab"),
    lvl(24, [tile("square","yellow"),tile("square","yellow"),tile("star","yellow"),tile("star","yellow"),tile("square","yellow")], [tile("square","yellow"),tile("triangle","yellow"),tile("star","yellow")], 0, 0, "aabb"),
    lvl(25, [tile("triangle","purple"),tile("triangle","purple"),tile("diamond","purple"),tile("diamond","purple"),tile("triangle","purple")], [tile("circle","purple"),tile("triangle","purple"),tile("diamond","purple")], 1, 0, "aabb"),
    lvl(26, [tile("circle","green"),tile("circle","green"),tile("star","green"),tile("star","green"),tile("circle","green")], [tile("star","green"),tile("circle","green"),tile("square","green")], 1, 0, "aabb"),
    lvl(27, [tile("star","red"),tile("diamond","red"),tile("diamond","red"),tile("star","red"),tile("diamond","red")], [tile("diamond","red"),tile("star","red"),tile("circle","red")], 0, 0, "abb"),
    lvl(28, [tile("circle","blue"),tile("triangle","blue"),tile("triangle","blue"),tile("circle","blue"),tile("triangle","blue")], [tile("square","blue"),tile("triangle","blue"),tile("circle","blue")], 1, 0, "abb"),
    lvl(29, [tile("square","yellow"),tile("circle","yellow"),tile("circle","yellow"),tile("square","yellow"),tile("circle","yellow")], [tile("circle","yellow"),tile("diamond","yellow"),tile("square","yellow")], 0, 0, "abb"),
    lvl(30, [tile("diamond","purple"),tile("star","purple"),tile("star","purple"),tile("diamond","purple"),tile("star","purple")], [tile("triangle","purple"),tile("star","purple"),tile("diamond","purple")], 1, 0, "abb"),

    // 31-40: Three-color cycle (abcColor), gentle timer introduced at 36
    lvl(31, [tile("circle","red"),tile("circle","blue"),tile("circle","green"),tile("circle","red"),tile("circle","blue")], [tile("circle","blue"),tile("circle","yellow"),tile("circle","green")], 0, 0, "abcColor"),
    lvl(32, [tile("square","yellow"),tile("square","purple"),tile("square","red"),tile("square","yellow"),tile("square","purple")], [tile("square","green"),tile("square","purple"),tile("square","red")], 1, 0, "abcColor"),
    lvl(33, [tile("star","green"),tile("star","blue"),tile("star","yellow"),tile("star","green"),tile("star","blue")], [tile("star","blue"),tile("star","red"),tile("star","yellow")], 0, 0, "abcColor"),
    lvl(34, [tile("triangle","purple"),tile("triangle","red"),tile("triangle","blue"),tile("triangle","purple"),tile("triangle","red")], [tile("triangle","green"),tile("triangle","red"),tile("triangle","blue")], 1, 0, "abcColor"),
    lvl(35, [tile("diamond","blue"),tile("diamond","yellow"),tile("diamond","purple"),tile("diamond","blue"),tile("diamond","yellow")], [tile("diamond","yellow"),tile("diamond","purple"),tile("diamond","red")], 0, 0, "abcColor"),
    lvl(36, [tile("circle","green"),tile("circle","red"),tile("circle","yellow"),tile("circle","green"),tile("circle","red")], [tile("circle","red"),tile("circle","blue"),tile("circle","yellow")], 0, 22, "abcColor"),
    lvl(37, [tile("star","red"),tile("star","purple"),tile("star","green"),tile("star","red"),tile("star","purple")], [tile("star","blue"),tile("star","purple"),tile("star","green")], 1, 22, "abcColor"),
    lvl(38, [tile("square","blue"),tile("square","green"),tile("square","red"),tile("square","blue"),tile("square","green")], [tile("square","green"),tile("square","yellow"),tile("square","red")], 0, 20, "abcColor"),
    lvl(39, [tile("triangle","yellow"),tile("triangle","blue"),tile("triangle","purple"),tile("triangle","yellow"),tile("triangle","blue")], [tile("triangle","red"),tile("triangle","blue"),tile("triangle","purple")], 1, 20, "abcColor"),
    lvl(40, [tile("diamond","red"),tile("diamond","green"),tile("diamond","blue"),tile("diamond","red"),tile("diamond","green")], [tile("diamond","green"),tile("diamond","yellow"),tile("diamond","blue")], 0, 20, "abcColor"),

    // 41-50: Shapes+colors together (abSync), timer
    lvl(41, [tile("circle","red"),tile("square","blue"),tile("circle","red"),tile("square","blue"),tile("circle","red")], [tile("circle","red"),tile("square","red"),tile("circle","blue")], 0, 20, "abSync"),
    lvl(42, [tile("star","green"),tile("triangle","yellow"),tile("star","green"),tile("triangle","yellow"),tile("star","green")], [tile("triangle","green"),tile("star","green"),tile("star","yellow")], 1, 20, "abSync"),
    lvl(43, [tile("diamond","purple"),tile("circle","red"),tile("diamond","purple"),tile("circle","red"),tile("diamond","purple")], [tile("diamond","purple"),tile("diamond","red"),tile("circle","purple")], 0, 18, "abSync"),
    lvl(44, [tile("triangle","blue"),tile("star","yellow"),tile("triangle","blue"),tile("star","yellow"),tile("triangle","blue")], [tile("triangle","yellow"),tile("star","blue"),tile("triangle","blue")], 2, 18, "abSync"),
    lvl(45, [tile("square","green"),tile("diamond","purple"),tile("square","green"),tile("diamond","purple"),tile("square","green")], [tile("square","green"),tile("diamond","green"),tile("square","purple")], 0, 18, "abSync"),
    lvl(46, [tile("circle","yellow"),tile("star","blue"),tile("circle","yellow"),tile("star","blue"),tile("circle","yellow")], [tile("circle","blue"),tile("circle","yellow"),tile("star","yellow")], 1, 17, "abSync"),
    lvl(47, [tile("diamond","red"),tile("triangle","green"),tile("diamond","red"),tile("triangle","green"),tile("diamond","red")], [tile("diamond","red"),tile("triangle","red"),tile("diamond","green")], 0, 17, "abSync"),
    lvl(48, [tile("star","purple"),tile("square","yellow"),tile("star","purple"),tile("square","yellow"),tile("star","purple")], [tile("star","yellow"),tile("square","purple"),tile("star","purple")], 2, 16, "abSync"),
    lvl(49, [tile("triangle","red"),tile("circle","green"),tile("triangle","red"),tile("circle","green"),tile("triangle","red")], [tile("triangle","red"),tile("circle","red"),tile("triangle","green")], 0, 16, "abSync"),
    lvl(50, [tile("square","blue"),tile("diamond","red"),tile("square","blue"),tile("diamond","red"),tile("square","blue")], [tile("square","red"),tile("diamond","blue"),tile("square","blue")], 2, 16, "abSync"),

    // 51-60: Bouncing/wave + four-shape cycle (abcd), timer
    lvl(51, [tile("circle","red"),tile("square","red"),tile("triangle","red"),tile("square","red"),tile("circle","red")], [tile("circle","red"),tile("triangle","red"),tile("star","red")], 0, 16, "wave"),
    lvl(52, [tile("star","blue"),tile("diamond","blue"),tile("circle","blue"),tile("diamond","blue"),tile("star","blue")], [tile("square","blue"),tile("star","blue"),tile("circle","blue")], 1, 16, "wave"),
    lvl(53, [tile("triangle","green"),tile("star","green"),tile("diamond","green"),tile("star","green"),tile("triangle","green")], [tile("triangle","green"),tile("circle","green"),tile("diamond","green")], 0, 15, "wave"),
    lvl(54, [tile("square","purple"),tile("circle","purple"),tile("star","purple"),tile("circle","purple"),tile("square","purple")], [tile("diamond","purple"),tile("square","purple"),tile("star","purple")], 1, 15, "wave"),
    lvl(55, [tile("diamond","yellow"),tile("triangle","yellow"),tile("square","yellow"),tile("triangle","yellow"),tile("diamond","yellow")], [tile("diamond","yellow"),tile("square","yellow"),tile("circle","yellow")], 0, 15, "wave"),
    lvl(56, [tile("circle","red"),tile("square","red"),tile("triangle","red"),tile("diamond","red"),tile("circle","red")], [tile("circle","red"),tile("star","red"),tile("diamond","red")], 0, 15, "abcd"),
    lvl(57, [tile("star","blue"),tile("circle","blue"),tile("diamond","blue"),tile("square","blue"),tile("star","blue")], [tile("triangle","blue"),tile("star","blue"),tile("square","blue")], 1, 14, "abcd"),
    lvl(58, [tile("triangle","green"),tile("diamond","green"),tile("star","green"),tile("circle","green"),tile("triangle","green")], [tile("triangle","green"),tile("square","green"),tile("circle","green")], 0, 14, "abcd"),
    lvl(59, [tile("square","purple"),tile("star","purple"),tile("circle","purple"),tile("triangle","purple"),tile("square","purple")], [tile("diamond","purple"),tile("square","purple"),tile("triangle","purple")], 1, 14, "abcd"),
    lvl(60, [tile("diamond","yellow"),tile("circle","yellow"),tile("square","yellow"),tile("star","yellow"),tile("diamond","yellow")], [tile("diamond","yellow"),tile("triangle","yellow"),tile("star","yellow")], 0, 14, "abcd"),

    // 61-70: Mixed 2 shapes x 3 colors (mix23), timer
    lvl(61, [tile("circle","red"),tile("square","blue"),tile("circle","green"),tile("square","red"),tile("circle","blue")], [tile("circle","blue"),tile("circle","red"),tile("square","blue")], 0, 14, "mix23"),
    lvl(62, [tile("star","yellow"),tile("triangle","purple"),tile("star","red"),tile("triangle","yellow"),tile("star","purple")], [tile("triangle","purple"),tile("star","purple"),tile("star","yellow")], 1, 14, "mix23"),
    lvl(63, [tile("diamond","green"),tile("circle","blue"),tile("diamond","yellow"),tile("circle","green"),tile("diamond","blue")], [tile("diamond","blue"),tile("circle","blue"),tile("diamond","green")], 0, 13, "mix23"),
    lvl(64, [tile("square","purple"),tile("star","red"),tile("square","green"),tile("star","purple"),tile("square","red")], [tile("square","purple"),tile("square","red"),tile("star","red")], 1, 13, "mix23"),
    lvl(65, [tile("triangle","blue"),tile("diamond","yellow"),tile("triangle","red"),tile("diamond","blue"),tile("triangle","yellow")], [tile("triangle","yellow"),tile("diamond","yellow"),tile("triangle","blue")], 0, 13, "mix23"),
    lvl(66, [tile("circle","green"),tile("star","purple"),tile("circle","yellow"),tile("star","green"),tile("circle","purple")], [tile("star","purple"),tile("circle","purple"),tile("circle","green")], 1, 13, "mix23"),
    lvl(67, [tile("diamond","red"),tile("square","blue"),tile("diamond","green"),tile("square","red"),tile("diamond","blue")], [tile("diamond","blue"),tile("diamond","red"),tile("square","blue")], 0, 12, "mix23"),
    lvl(68, [tile("star","yellow"),tile("circle","red"),tile("star","purple"),tile("circle","yellow"),tile("star","red")], [tile("circle","red"),tile("star","red"),tile("star","yellow")], 1, 12, "mix23"),
    lvl(69, [tile("triangle","green"),tile("diamond","purple"),tile("triangle","blue"),tile("diamond","green"),tile("triangle","purple")], [tile("triangle","purple"),tile("triangle","green"),tile("diamond","purple")], 0, 12, "mix23"),
    lvl(70, [tile("square","red"),tile("triangle","yellow"),tile("square","blue"),tile("triangle","red"),tile("square","yellow")], [tile("square","red"),tile("square","yellow"),tile("triangle","yellow")], 1, 12, "mix23"),

    // 71-80: Mixed 3 shapes x 2 colors (mix32), timer
    lvl(71, [tile("circle","red"),tile("square","blue"),tile("triangle","red"),tile("circle","blue"),tile("square","red")], [tile("square","red"),tile("square","blue"),tile("circle","red")], 0, 12, "mix32"),
    lvl(72, [tile("star","green"),tile("diamond","yellow"),tile("circle","green"),tile("star","yellow"),tile("diamond","green")], [tile("diamond","yellow"),tile("diamond","green"),tile("star","green")], 1, 12, "mix32"),
    lvl(73, [tile("triangle","purple"),tile("circle","red"),tile("star","purple"),tile("triangle","red"),tile("circle","purple")], [tile("circle","purple"),tile("circle","red"),tile("triangle","purple")], 0, 11, "mix32"),
    lvl(74, [tile("square","blue"),tile("diamond","green"),tile("triangle","blue"),tile("square","green"),tile("diamond","blue")], [tile("diamond","green"),tile("diamond","blue"),tile("square","blue")], 1, 11, "mix32"),
    lvl(75, [tile("circle","yellow"),tile("star","purple"),tile("square","yellow"),tile("circle","purple"),tile("star","yellow")], [tile("star","yellow"),tile("star","purple"),tile("circle","yellow")], 0, 11, "mix32"),
    lvl(76, [tile("diamond","red"),tile("triangle","blue"),tile("star","red"),tile("diamond","blue"),tile("triangle","red")], [tile("triangle","blue"),tile("triangle","red"),tile("diamond","red")], 1, 11, "mix32"),
    lvl(77, [tile("square","green"),tile("circle","yellow"),tile("diamond","green"),tile("square","yellow"),tile("circle","green")], [tile("circle","green"),tile("circle","yellow"),tile("square","green")], 0, 10, "mix32"),
    lvl(78, [tile("star","blue"),tile("triangle","red"),tile("circle","blue"),tile("star","red"),tile("triangle","blue")], [tile("triangle","red"),tile("triangle","blue"),tile("star","blue")], 1, 10, "mix32"),
    lvl(79, [tile("diamond","purple"),tile("square","green"),tile("star","purple"),tile("diamond","green"),tile("square","purple")], [tile("square","purple"),tile("square","green"),tile("diamond","purple")], 0, 10, "mix32"),
    lvl(80, [tile("circle","red"),tile("triangle","yellow"),tile("diamond","red"),tile("circle","yellow"),tile("triangle","red")], [tile("triangle","yellow"),tile("triangle","red"),tile("circle","red")], 1, 10, "mix32"),

    // 81-90: Mastery mix - harder combos, tighter timer
    lvl(81, [tile("star","blue"),tile("diamond","red"),tile("star","blue"),tile("diamond","red"),tile("star","blue")], [tile("star","blue"),tile("star","red"),tile("diamond","blue")], 0, 10, "abSync"),
    lvl(82, [tile("circle","green"),tile("square","green"),tile("triangle","green"),tile("circle","green"),tile("square","green")], [tile("triangle","green"),tile("square","green"),tile("diamond","green")], 1, 10, "abc"),
    lvl(83, [tile("triangle","yellow"),tile("circle","yellow"),tile("diamond","yellow"),tile("circle","yellow"),tile("triangle","yellow")], [tile("triangle","yellow"),tile("star","yellow"),tile("diamond","yellow")], 0, 9, "wave"),
    lvl(84, [tile("square","purple"),tile("star","purple"),tile("diamond","purple"),tile("circle","purple"),tile("square","purple")], [tile("square","purple"),tile("triangle","purple"),tile("circle","purple")], 0, 9, "abcd"),
    lvl(85, [tile("diamond","red"),tile("circle","blue"),tile("diamond","green"),tile("circle","red"),tile("diamond","blue")], [tile("diamond","blue"),tile("circle","blue"),tile("diamond","red")], 0, 9, "mix23"),
    lvl(86, [tile("star","yellow"),tile("triangle","purple"),tile("square","yellow"),tile("star","purple"),tile("triangle","yellow")], [tile("triangle","yellow"),tile("triangle","purple"),tile("star","yellow")], 0, 9, "mix32"),
    lvl(87, [tile("circle","red"),tile("circle","green"),tile("circle","blue"),tile("circle","red"),tile("circle","green")], [tile("circle","green"),tile("circle","yellow"),tile("circle","blue")], 0, 9, "abcColor"),
    lvl(88, [tile("square","blue"),tile("triangle","blue"),tile("triangle","blue"),tile("square","blue"),tile("triangle","blue")], [tile("star","blue"),tile("triangle","blue"),tile("square","blue")], 1, 8, "abb"),
    lvl(89, [tile("diamond","green"),tile("star","yellow"),tile("diamond","green"),tile("star","yellow"),tile("diamond","green")], [tile("diamond","green"),tile("diamond","yellow"),tile("star","green")], 0, 8, "abSync"),
    lvl(90, [tile("circle","purple"),tile("square","red"),tile("circle","green"),tile("square","purple"),tile("circle","red")], [tile("circle","red"),tile("square","red"),tile("circle","purple")], 0, 8, "mix23"),

    // 91-100: Final stretch - all types, tight but fair timers
    lvl(91, [tile("star","red"),tile("circle","blue"),tile("diamond","red"),tile("star","blue"),tile("circle","red")], [tile("circle","red"),tile("circle","blue"),tile("star","red")], 0, 8, "mix32"),
    lvl(92, [tile("triangle","green"),tile("square","green"),tile("star","green"),tile("triangle","green"),tile("square","green")], [tile("star","green"),tile("circle","green"),tile("square","green")], 2, 8, "abc"),
    lvl(93, [tile("diamond","yellow"),tile("circle","yellow"),tile("star","yellow"),tile("circle","yellow"),tile("diamond","yellow")], [tile("diamond","yellow"),tile("triangle","yellow"),tile("star","yellow")], 0, 8, "wave"),
    lvl(94, [tile("square","blue"),tile("triangle","red"),tile("square","blue"),tile("triangle","red"),tile("square","blue")], [tile("square","blue"),tile("triangle","blue"),tile("square","red")], 0, 7, "abSync"),
    lvl(95, [tile("circle","purple"),tile("diamond","purple"),tile("star","purple"),tile("square","purple"),tile("circle","purple")], [tile("circle","purple"),tile("triangle","purple"),tile("square","purple")], 0, 7, "abcd"),
    lvl(96, [tile("star","green"),tile("circle","yellow"),tile("star","red"),tile("circle","green"),tile("star","yellow")], [tile("circle","yellow"),tile("star","yellow"),tile("star","green")], 1, 7, "mix23"),
    lvl(97, [tile("triangle","blue"),tile("diamond","purple"),tile("circle","blue"),tile("triangle","purple"),tile("diamond","blue")], [tile("diamond","blue"),tile("diamond","purple"),tile("triangle","blue")], 0, 7, "mix32"),
    lvl(98, [tile("square","red"),tile("square","yellow"),tile("square","green"),tile("square","red"),tile("square","yellow")], [tile("square","yellow"),tile("square","blue"),tile("square","green")], 0, 7, "abcColor"),
    lvl(99, [tile("diamond","purple"),tile("star","green"),tile("circle","purple"),tile("star","green"),tile("diamond","purple")], [tile("diamond","purple"),tile("circle","green"),tile("diamond","green")], 0, 7, "abSync"),
    lvl(100,[tile("circle","red"),tile("square","blue"),tile("triangle","green"),tile("diamond","yellow"),tile("circle","red")], [tile("circle","red"),tile("star","red"),tile("diamond","red")], 0, 7, "abcd"),
]);

/* ---------- Endless generator (101+) ----------
 * Deterministic per level number, uses existing makePattern logic style.
 * Produces the same shape as LEVELS entries. */
function generateEndlessLevel(n) {
    const id = Math.max(CAMPAIGN_LEVELS + 1, Math.floor(n || CAMPAIGN_LEVELS + 1));
    const seed = (Math.imul(id, 0x9e3779b9) ^ 0xA53C9E1D) >>> 0;
    const r = makeRng(seed);
    const pick = (a) => a[Math.floor(r() * a.length) % a.length];
    const other = (a, not) => pick(a.filter((x) => x !== not));
    const sample = (a, k) => shuffle(a, r).slice(0, k);

    const tier = id - CAMPAIGN_LEVELS; // 1..∞
    const pool = tier <= 20 ? ["abSync", "wave", "abcd", "abcColor"]
        : tier <= 50 ? ["abSync", "wave", "abcd", "mix23", "mix32"]
            : ["mix23", "mix32", "abSync", "wave", "abcd"];
    const kind = pick(pool);
    const col = pick(COLORS);

    let seq, answer, focus;
    if (kind === "ab") {
        const a = pick(SHAPES), b = other(SHAPES, a);
        const A = tile(a, col), B = tile(b, col);
        seq = [A, B, A, B]; answer = A; focus = "shape";
    } else if (kind === "abColor") {
        const s = pick(SHAPES), ca = pick(COLORS), cb = other(COLORS, ca);
        const A = tile(s, ca), B = tile(s, cb);
        seq = [A, B, A, B]; answer = A; focus = "color";
    } else if (kind === "abc") {
        const [a, b, c] = sample(SHAPES, 3);
        const T = [tile(a, col), tile(b, col), tile(c, col)];
        seq = [T[0], T[1], T[2], T[0]]; answer = T[1]; focus = "shape";
    } else if (kind === "aab") {
        const a = pick(SHAPES), b = other(SHAPES, a);
        const A = tile(a, col), B = tile(b, col);
        seq = [A, A, B, A]; answer = A; focus = "shape";
    } else if (kind === "aabb") {
        const a = pick(SHAPES), b = other(SHAPES, a);
        const A = tile(a, col), B = tile(b, col);
        seq = [A, A, B, B]; answer = A; focus = "shape";
    } else if (kind === "abb") {
        const a = pick(SHAPES), b = other(SHAPES, a);
        const A = tile(a, col), B = tile(b, col);
        seq = [A, B, B, A]; answer = B; focus = "shape";
    } else if (kind === "abcColor") {
        const s = pick(SHAPES);
        const [c0, c1, c2] = sample(COLORS, 3);
        const T = [tile(s, c0), tile(s, c1), tile(s, c2)];
        seq = [T[0], T[1], T[2], T[0]]; answer = T[1]; focus = "color";
    } else if (kind === "abSync") {
        const a = pick(SHAPES), b = other(SHAPES, a);
        const ca = pick(COLORS), cb = other(COLORS, ca);
        const A = tile(a, ca), B = tile(b, cb);
        seq = [A, B, A, B]; answer = A; focus = "both";
    } else if (kind === "wave") {
        const [a, b, c] = sample(SHAPES, 3);
        const A = tile(a, col), B = tile(b, col), C = tile(c, col);
        seq = [A, B, C, B]; answer = A; focus = "shape";
    } else if (kind === "abcd") {
        const [a, b, c, d] = sample(SHAPES, 4);
        const T = [tile(a, col), tile(b, col), tile(c, col), tile(d, col)];
        seq = [T[0], T[1], T[2], T[3]]; answer = T[0]; focus = "shape";
    } else if (kind === "mix23") {
        const [a, b] = sample(SHAPES, 2);
        const [c0, c1, c2] = sample(COLORS, 3);
        seq = [tile(a, c0), tile(b, c1), tile(a, c2), tile(b, c0)];
        answer = tile(a, c1); focus = "both";
    } else { // mix32
        const [a, b, c] = sample(SHAPES, 3);
        const [c0, c1] = sample(COLORS, 2);
        seq = [tile(a, c0), tile(b, c1), tile(c, c0), tile(a, c1)];
        answer = tile(b, c0); focus = "both";
    }

    let ds;
    if (focus === "shape") {
        ds = shuffle(SHAPES.filter((s) => s !== answer.shape).map((s) => tile(s, answer.color)), r).slice(0, 2);
    } else if (focus === "color") {
        ds = shuffle(COLORS.filter((c) => c !== answer.color).map((c) => tile(answer.shape, c)), r).slice(0, 2);
    } else {
        const one = [];
        for (const s of SHAPES) for (const c of COLORS) {
            const shared = (s === answer.shape ? 1 : 0) + (c === answer.color ? 1 : 0);
            if (shared === 1) one.push(tile(s, c));
        }
        ds = shuffle(one, r).slice(0, 2);
    }
    if (ds.length < 2) {
        outer: for (const s of SHAPES) for (const c of COLORS) {
            const t = tile(s, c);
            if (tkey(t) !== tkey(answer) && !ds.some((d) => tkey(d) === tkey(t))) {
                ds.push(t);
                if (ds.length === 2) break outer;
            }
        }
    }

    seq = [...seq, answer];
    const options = shuffle([answer, ds[0], ds[1]], r);
    const answerIdx = options.indexOf(answer);
    // Endless timer: ramps down gently, floor at 6s for kids-fair play.
    const timer = Math.max(6, 12 - Math.floor(tier / 25));
    return { id, seq, options, answerIdx, timer, kind, label: LABELS[kind] };
}

const endlessCache = new Map();
function getLevel(n) {
    const id = Math.max(1, Math.floor(Number(n) || 1));
    if (id <= CAMPAIGN_LEVELS) return clonePattern(LEVELS[id - 1]);
    if (!endlessCache.has(id)) endlessCache.set(id, generateEndlessLevel(id));
    return clonePattern(endlessCache.get(id));
}

/* Keep makePattern/check as compatibility exports for tests/tools. */
function makePattern(levelOrRound, seed = 1) {
    // Campaign mode: level number maps directly. Seed arg kept for compatibility.
    const n = Math.max(1, Math.floor(Number(levelOrRound) || 1));
    if (n <= CAMPAIGN_LEVELS) return getLevel(n);
    // For 101+ allow seed to vary endless sequence when explicitly requested.
    if (seed !== 1) {
        const p = generateEndlessLevel(n);
        // Mix seed lightly by reshuffling options deterministically; answer stays same tile.
        const r = makeRng((seed ^ Math.imul(n, 0x85ebca6b)) >>> 0);
        const options = shuffle(p.options, r);
        return { ...p, options, answerIdx: options.findIndex((o) => tkey(o) === tkey(p.seq[4])) };
    }
    return getLevel(n);
}

function check(pattern, i) {
    return i === pattern.answerIdx;
}

/* ---------- Progress (versioned, resets old progress) ---------- */
function freshProgress() {
    return { schema: PROGRESS_SCHEMA, unlocked: 1, bestLevel: 0, bestScore: 0 };
}
function loadProgress() {
    try {
        const raw = JSON.parse(localStorage.getItem(PROGRESS_KEY) || "null");
        if (!raw || raw.schema !== PROGRESS_SCHEMA) return freshProgress();
        const unlocked = Math.max(1, Math.min(9999, Math.floor(Number(raw.unlocked) || 1)));
        const bestLevel = Math.max(0, Math.min(9999, Math.floor(Number(raw.bestLevel) || 0)));
        const bestScore = Math.max(0, Math.min(999999, Math.floor(Number(raw.bestScore) || 0)));
        return { schema: PROGRESS_SCHEMA, unlocked, bestLevel, bestScore };
    } catch {
        return freshProgress();
    }
}
function saveProgress(p) {
    try { localStorage.setItem(PROGRESS_KEY, JSON.stringify({ ...p, schema: PROGRESS_SCHEMA })); } catch {}
}

export const _test = {
    CAMPAIGN_LEVELS, PROGRESS_KEY, PROGRESS_SCHEMA, LEGACY_BEST_KEY,
    SHAPES, COLORS, LABELS, LEVELS, makeRng, shuffle, makePattern, check, getLevel, generateEndlessLevel,
    loadProgress, saveProgress, freshProgress,
};

/* ================================================================
 * RENDER HELPERS (pure string builders)
 * ================================================================ */
const PALETTE = {
    red: { f: "#ef4444", e: "#b91c1c" },
    blue: { f: "#3b82f6", e: "#1d4ed8" },
    yellow: { f: "#facc15", e: "#a16207" },
    green: { f: "#22c55e", e: "#15803d" },
    purple: { f: "#a855f7", e: "#7e22ce" },
};

function shapeSvg(shape, color) {
    const p = PALETTE[color] || PALETTE.red;
    const a = 'fill="' + p.f + '" stroke="' + p.e + '" stroke-width="2.5" stroke-linejoin="round"';
    let inner;
    if (shape === "circle") inner = '<circle cx="24" cy="24" r="13.5" ' + a + "/>";
    else if (shape === "square") inner = '<rect x="10.5" y="10.5" width="27" height="27" rx="6" ' + a + "/>";
    else if (shape === "triangle") inner = '<polygon points="24,8.5 40.5,40 7.5,40" ' + a + "/>";
    else if (shape === "diamond") inner = '<polygon points="24,6.5 41.5,24 24,41.5 6.5,24" ' + a + "/>";
    else inner = '<polygon points="24,7 28.7,17.6 40.2,18.4 31.4,25.9 34.2,37.1 24,30.9 13.8,37.1 16.6,25.9 7.8,18.4 19.3,17.6" ' + a + "/>";
    return '<svg viewBox="0 0 48 48" preserveAspectRatio="xMidYMid meet" aria-hidden="true">' + inner + "</svg>";
}

const STAR_SVG = '<svg viewBox="0 0 48 48" aria-hidden="true"><polygon points="24,10 27.5,19.2 37.3,19.7 29.7,25.9 32.2,35.3 24,30 15.8,35.3 18.3,25.9 10.7,19.7 20.5,19.2" fill="currentColor"/></svg>';
const PRAISE = ["Great job!", "Nice one!", "You got it!", "Super!", "Perfect!", "Awesome!", "Well done!", "Brilliant!", "Fantastic!", "Party star!"];

/* ================================================================
 * MOUNT
 * ================================================================ */
export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"pattern-party"), GAME_CSS);
    const { mode = "ai", room = null, playerName = "Player", onExit = () => { } } = context;
    const online = mode === "room" && Boolean(room);
    const playerIndex = online && !room.isHost ? 1 : 0; // 0 = host, 1 = guest (koneksi)
    let roomData = room?.room || null;
    let state = null;

    const $ = (s) => root.querySelector(s);
    const $$ = (s) => Array.from(root.querySelectorAll(s));
    const isAuthority = () => !online || room.isHost;
    const mySeat = () => 0;
    const seatOf = () => 0;
    const myTurn = () => Boolean(state && state.phase === "playing");
    const patNow = () => (state && state.phase !== "lobby" ? getLevel(state.level) : getLevel(1));
    const cutIdx = () => (myTurn() && cheats.fifty ? (patNow().answerIdx + 1) % 3 : -1);
    const nameOf = (seat) => (seat === 0 ? (playerName || "You") : "Unlocked");

    const demoRow =
        [["circle", "blue"], ["square", "blue"], ["circle", "blue"], ["square", "blue"]]
            .map(([s, c]) => '<div class="pp-tile">' + shapeSvg(s, c) + "</div>")
            .join("") +
        '<div class="pp-tile pp-hole filled">' + shapeSvg("circle", "blue") + "</div>";

    /* ---------------- shell (UI kit) ---------------- */
    createGameShell(root, {
      prefix: "pp",
      boardClass: "pp-panel",
      category: context.category || META.category,
      hud: {
        values: { round: "1 / 100" },
        hiddenChips: ["score", "best", "turn"],
      },
      info: [
        { raw: '<span class="gui-chip pp-status"><i class="game-status-dot"></i><span data-status aria-live="polite">Ready</span></span>' },
        { raw: '<span class="gui-chip" data-card="0"><b data-name="0">You</b> <b data-score="0">0</b></span>' },
        { raw: '<span class="gui-chip" data-card="1"><b data-name="1">Unlocked</b> <b data-score="1">1</b></span>' },
        { raw: '<span class="gui-chip">TIME <b data-timer>--</b></span>' },
        { raw: '<span class="gui-chip pp-dots" data-dots></span>' },
        { raw: '<span class="gui-chip">RULE <b data-tag></b></span>' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          const stage = mk("div", { class: "pp-stage", "data-stage": "" }, board);
          mk("div", { class: "pp-row", "data-seq": "" }, stage);
          mk("div", { class: "pp-prompt", text: "Which tile comes next?" }, stage);
          mk("div", { class: "pp-row pp-opts", "data-opts": "", role: "group", "aria-label": "Answer tiles" }, stage);
          mk("div", { class: "pp-fb", "data-fb": "", "aria-live": "polite" }, stage);
          mk("div", { class: "pp-burst", "data-burst": "" }, stage);
          mk("div", { class: "pp-toast", "data-toast": "" }, stage);
          return {};
        },
      },
      overlays: {
        start: {
          title: "Pattern Party",
          body: `<p>Look at the row of tiles, find the repeating rule, and pick the tile that finishes it. 100 handcrafted levels, then endless rounds from level 101+.</p>
            <div class="pp-ov-actions" data-start-local>
              <button type="button" class="gui-btn gui-primary" data-act="start" data-opp="solo">Play</button>
            </div>
            <p class="pp-note" data-best-line hidden></p>`,
          actions: [{ label: "How to play", attrs: ' data-act="help"' }],
        },
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Find the rule", paragraphs: [
              "Four tiles follow a secret rule - shapes, colors, or both. The dashed box is the missing tile.",
              "Find the rule. Example: circle, square, circle, square... the next tile is a circle.",
              demoRow,
              `Tap the matching tile below, or press <span class="gui-kbd">1</span>-<span class="gui-kbd">3</span>. One pick per level - no second try!`,
              "Levels 1-100 are handcrafted. Level 101+ is endless. Some levels have a timer.",
            ] },
            { title: "Desktop", items: [
              '<span class="gui-kbd">1</span> <span class="gui-kbd">2</span> <span class="gui-kbd">3</span> pick a tile · <span class="gui-kbd">←</span> <span class="gui-kbd">→</span> move the selection · <span class="gui-kbd">Enter</span>/<span class="gui-kbd">Space</span> confirm',
              '<span class="gui-kbd">R</span> restart level · <span class="gui-kbd">H</span> help · <span class="gui-kbd">C</span> cheat lab · <span class="gui-kbd">P</span>/<span class="gui-kbd">Esc</span> pause or close',
            ] },
            { title: "Mobile", items: [
              "Tap tiles directly or use the PICK pad under the board.",
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
        cheat: {
          title: "Cheat lab",
          closeLabel: "Close", closeAction: "cheats-close",
          paragraphs: ['<p class="pp-note">Hint, 50/50 and Auto only change your own screen. "+1 point" adds to your session score.</p>'],
          toggles: [
            { key: "cheat", value: "hint", label: "Answer hint" },
            { key: "cheat", value: "fifty", label: "50 / 50" },
            { key: "cheat", value: "auto", label: "Auto answer" },
          ],
          cardActions: [{ key: "cheatact", value: "cheat-point", label: "+1 point for me" }],
        },
        pause: { title: "Paused", primary: "Resume", primaryAction: "resume" },
        over: {
          title: '<span data-over-title>Level complete!</span>',
          body: '<p data-over-scores></p><p data-over-sub></p><p class="pp-note" data-over-best hidden></p>',
          primary: "Continue", primaryAction: "restart",
        },
      },
      pad: {
        build(padEl, { mk }) {
          const left = mk("button", { type: "button", class: "pp-pad-btn", "data-pad": "left", "aria-label": "Select previous tile" }, padEl);
          left.innerHTML = iconSVG("arrowLeft", { size: 18 });
          mk("button", { type: "button", class: "pp-pad-btn pp-pad-ok", "data-pad": "ok", "aria-label": "Pick selected tile", text: "PICK" }, padEl);
          const right = mk("button", { type: "button", class: "pp-pad-btn", "data-pad": "right", "aria-label": "Select next tile" }, padEl);
          right.innerHTML = iconSVG("arrowRight", { size: 18 });
        },
      },
    });

    /* UI-kit alias: tombol standar & aksi cheat memakai data-act/data-cheat lama. */
    root.querySelectorAll("[data-ui-action]").forEach((b) => { b.dataset.act = b.dataset.uiAction; });
    root.querySelectorAll("[data-cheatact]").forEach((b) => { b.dataset.act = b.dataset.cheatact; });
    const cheatDot = document.createElement("span");
    cheatDot.className = "pp-cheat-dot";
    cheatDot.dataset.cheatDot = "";
    cheatDot.hidden = true;
    const cheatsBtnHost = root.querySelector("[data-cheats]");
    if (cheatsBtnHost) cheatsBtnHost.appendChild(cheatDot);

    /* ---------------- refs ---------------- */
    const statusEl = $("[data-status]");
    const cards = [$('[data-card="0"]'), $('[data-card="1"]')];
    const names = [$('[data-name="0"]'), $('[data-name="1"]')];
    const scores = [$('[data-score="0"]'), $('[data-score="1"]')];
    const roundEl = $('[data-hud="round"]');
    const timerEl = $("[data-timer]");
    const dotsEl = $("[data-dots]");
    const tagEl = $("[data-tag]");
    const seqEl = $("[data-seq]");
    const optsEl = $("[data-opts]");
    const fbEl = $("[data-fb]");
    const stageEl = $("[data-stage]");
    const burstEl = $("[data-burst]");
    const toastEl = $("[data-toast]");
    const ovStart = $('[data-ov="start"]');
    const ovHelp = $('[data-ov="help"]');
    const ovCheat = $('[data-ov="cheat"]');
    const ovPause = $('[data-ov="pause"]');
    const ovOver = $('[data-ov="over"]');
    const helpBtn = $("[data-help]");
    const cheatsBtn = $("[data-cheats]");
    const pauseBtn = $("[data-pause]");
    const startLocal = $("[data-start-local]");
    const overTitle = $("[data-over-title]");
    const overScores = $("[data-over-scores]");
    const overSub = $("[data-over-sub]");
    const overBest = $("[data-over-best]");
    const bestLine = $("[data-best-line]");
    const restartBtn = $("[data-restart]");
    const padBtns = $$("[data-pad]");
    const cheatInputs = $$("[data-cheat]");

    /* ---------------- local (tidak di-sync) ---------------- */
    let destroyed = false;
    let helpOpen = true, cheatOpen = false, paused = false;
    let clockShift = 0, perfShift = 0, pauseAt = 0, perfPauseAt = 0;
    const shiftedNow = () => Date.now() - clockShift;
    const shiftedPerf = () => performance.now() - perfShift;
    try { localStorage.setItem("patternPartyHelpSeen", "1"); } catch (e) { /* storage blocked */ }
    let sel = 0, selVisible = false;
    const cheats = { hint: false, fifty: false, auto: false };
    let nextTimer = null, actorTimer = null, burstTimer = null, actorKey = "";
    let timerTickId = null;
    let lastFx = "", lastGid = 0, lastLevelKey = "";

    let progress = online ? freshProgress() : loadProgress();
    function persistProgress() { if (!online) saveProgress(progress); }

    /* Semua timer game lewat wrapper ini: saat pause/help/cheat timer dibekukan,
     * lalu dipasang ulang dengan sisa durasi saat lanjut (anchor waktu digeser). */
    let frozenNow = helpOpen || cheatOpen || paused;
    const pending = new Map();
    let timerSeq = 0;
    function armTimer(rec, delay) {
        rec.left = Math.max(0, Number(delay) || 0);
        rec.due = shiftedNow() + rec.left;
        rec.handle = setTimeout(() => {
            pending.delete(rec.id);
            if (!destroyed) rec.fn();
        }, rec.left);
    }
    function setGameTimer(fn, delay) {
        const id = ++timerSeq;
        const rec = { id, fn, handle: null, left: Math.max(0, Number(delay) || 0), due: 0 };
        pending.set(id, rec);
        if (!frozenNow) armTimer(rec, rec.left);
        return id;
    }
    function clearGameTimer(id) {
        if (id == null) return;
        const rec = pending.get(id);
        if (!rec) return;
        if (rec.handle !== null) clearTimeout(rec.handle);
        pending.delete(id);
    }
    function freezeGameTimers() {
        for (const rec of pending.values()) {
            if (rec.handle !== null) {
                clearTimeout(rec.handle);
                rec.handle = null;
                rec.left = Math.max(0, rec.due - shiftedNow());
            }
        }
    }
    function thawGameTimers() {
        for (const rec of pending.values()) if (rec.handle === null) armTimer(rec, rec.left);
    }
    function syncFreeze() {
        const f = paused || helpOpen || cheatOpen;
        if (f === frozenNow) return;
        frozenNow = f;
        if (f) freezeGameTimers(); else thawGameTimers();
    }

    function clearRoundTimers() {
        clearGameTimer(nextTimer); nextTimer = null;
        clearGameTimer(actorTimer); actorTimer = null; actorKey = "";
        clearGameTimer(timerTickId); timerTickId = null;
    }

    /* ---------------- level/timer helpers ---------------- */
    function patFor(st) {
        const lv = st && st.level ? st.level : 1;
        return getLevel(lv);
    }
    function startLevelTimer() {
        clearGameTimer(timerTickId); timerTickId = null;
        if (!state || state.phase !== "playing") return;
        const pat = patFor(state);
        const sec = Math.max(0, Math.floor(Number(pat.timer) || 0));
        state.timeLeft = sec;
        state.timeTotal = sec;
        if (sec <= 0) return;
        const tick = () => {
            timerTickId = null;
            if (destroyed || !state || state.phase !== "playing") return;
            state.timeLeft = Math.max(0, (Number(state.timeLeft) || 0) - 1);
            if (state.timeLeft <= 0) {
                submitAction({ type: "timeout", level: state.level });
                return;
            }
            render();
            timerTickId = setGameTimer(tick, 1000);
        };
        timerTickId = setGameTimer(tick, 1000);
    }

    /* ---------------- state factory ---------------- */
    function lobbyState() {
        const startLevel = Math.max(1, Math.floor(progress.unlocked || 1));
        return { v: 2, gid: 0, phase: "lobby", mode: "solo", level: startLevel, turn: 0, seats: [0, 1], scores: [0, 0], picked: null, ok: null, timeLeft: 0, timeTotal: 0 };
    }

    function newGame(startAt) {
        clearRoundTimers();
        const lvlStart = Math.max(1, Math.floor(Number(startAt) || progress.unlocked || 1));
        state = {
            v: 2,
            gid: (Math.random() * 0x7fffffff) | 0,
            phase: "playing",
            mode: "solo",
            level: lvlStart,
            turn: 0,
            seats: [0, 1],
            scores: [0, 0],
            picked: null,
            ok: null,
            timeLeft: 0,
            timeTotal: 0,
        };
        startLevelTimer();
        publish();
    }

    /* ---------------- render ---------------- */
    function render() {
        if (destroyed) return;
        const st = state;
        const pat = patNow();
        const solo = Boolean(st && st.mode === "solo");
        const playing = Boolean(st && st.phase === "playing");
        const reveal = Boolean(st && (st.phase === "reveal" || st.phase === "over"));
        const mine = myTurn();
        const cut = mine && cheats.fifty ? (pat.answerIdx + 1) % 3 : -1;

        const rk = st ? st.gid + ":" + st.level : "";
        if (rk !== lastLevelKey) { lastLevelKey = rk; sel = 0; selVisible = false; }

        /* status chip */
        let status = "Ready";
        if (!st) status = "Ready";
        else if (st.phase === "lobby") status = "Ready";
        else if (playing) status = pat.timer > 0 ? "Your turn - watch the timer" : "Your turn";
        else if (st.phase === "reveal") status = st.ok ? "Correct!" : "Try again!";
        else status = "Level complete!";
        if (paused) status = "Paused";
        statusEl.textContent = status;

        /* scoreboard: You = session correct, Unlocked = campaign unlocked */
        names[0].textContent = nameOf(0, st);
        scores[0].textContent = st ? String(st.scores[0]) : "0";
        names[1].textContent = "Unlocked";
        scores[1].textContent = String(Math.max(1, progress.unlocked || 1));
        cards[0].classList.toggle("is-turn", Boolean(playing));
        cards[1].classList.remove("is-turn");

        /* level + timer + dots */
        const lv = st && st.phase !== "lobby" ? st.level : Math.max(1, progress.unlocked || 1);
        const lvLabel = lv > CAMPAIGN_LEVELS ? "Endless " + lv : lv + " / " + CAMPAIGN_LEVELS;
        roundEl.textContent = lvLabel;
        const tLeft = st ? Math.max(0, Math.floor(Number(st.timeLeft) || 0)) : 0;
        const tTotal = st ? Math.max(0, Math.floor(Number(st.timeTotal) || 0)) : 0;
        timerEl.textContent = tTotal > 0 ? tLeft + "s" : "--";
        timerEl.style.color = (tTotal > 0 && tLeft <= 5 && playing) ? "var(--gui-red)" : "";

        // dots: show 10 recent levels around current
        const dotStart = Math.max(1, lv - 4);
        const dotCount = 10;
        dotsEl.innerHTML = Array.from({ length: dotCount }, (_, i) => {
            const n = dotStart + i;
            let c = "pp-dot";
            if (n < lv) c += " ok";
            else if (n === lv && st && st.phase !== "lobby" && st.phase !== "over") c += " now";
            return '<span class="' + c + '" title="Level ' + n + '"></span>';
        }).join("");

        tagEl.textContent = pat.label;

        const fxKey = st ? st.gid + ":" + st.level : "";
        const fresh = Boolean(st && st.phase === "reveal" && fxKey !== lastFx);

        /* baris soal + lubang */
        seqEl.innerHTML = pat.seq.map((t, i) => {
            if (i < 4) return '<div class="pp-tile">' + shapeSvg(t.shape, t.color) + "</div>";
            const ans = pat.seq[4];
            return reveal
                ? '<div class="pp-tile pp-hole filled' + (fresh ? " pp-pop" : "") + '" data-hole>' + shapeSvg(ans.shape, ans.color) + "</div>"
                : '<div class="pp-tile pp-hole" data-hole><span class="pp-q">?</span></div>';
        }).join("");

        /* opsi jawaban */
        optsEl.innerHTML = pat.options.map((t, i) => {
            const cls = ["pp-tile", "pp-opt"];
            let dis = true;
            if (playing) {
                if (mine) {
                    dis = i === cut;
                    if (i === cut) cls.push("cut");
                    if (cheats.hint && i === pat.answerIdx) cls.push("hint");
                    if (selVisible && i === sel && i !== cut) cls.push("sel");
                } else cls.push("dim");
            } else if (reveal) {
                if (i === pat.answerIdx) cls.push("right");
                else if (st.phase === "reveal" && i === st.picked && !st.ok) cls.push("wrong");
                else cls.push("dim");
            }
            return '<button type="button" class="' + cls.join(" ") + '" data-opt="' + i + '" aria-label="' + t.color + " " + t.shape + '"' + (dis ? " disabled" : "") + '><span class="pp-kbd">' + (i + 1) + "</span>" + shapeSvg(t.shape, t.color) + "</button>";
        }).join("");

        /* feedback */
        fbEl.className = "pp-fb";
        fbEl.textContent = "";
        if (st) {
            if (st.phase === "reveal") {
                fbEl.classList.add(st.ok ? "ok" : "bad");
                if (st.ok) {
                    const isMilestone = st.level === CAMPAIGN_LEVELS;
                    fbEl.textContent = isMilestone ? "Level 100 complete! Endless mode unlocked!" : PRAISE[(Math.max(0, st.level - 1)) % PRAISE.length];
                } else {
                    fbEl.textContent = st.picked === -1 ? "Time's up! Look at the green tile." : "Oops! The green tile was next.";
                }
            } else if (playing && !mine) {
                fbEl.classList.add("wait");
                fbEl.textContent = "Watch the pattern...";
            }
        }

        /* pad + HUD controls */
        padBtns.forEach((b) => { b.disabled = !mine || paused; });
        restartBtn.hidden = !st || st.phase === "lobby";
        cheatDot.hidden = !(cheats.hint || cheats.fifty || cheats.auto);
        const pauseLabel = pauseBtn.querySelector(".gui-btn-label");
        if (pauseLabel) pauseLabel.textContent = paused ? "Resume" : "Pause";
        pauseBtn.setAttribute("aria-label", paused ? "Resume" : "Pause");
        pauseBtn.hidden = online;
        pauseBtn.disabled = !st || st.phase === "lobby";
        cheatsBtn.setAttribute("aria-label", cheatDot.hidden ? "Cheats" : "Cheats active");
        cheatsBtn.classList.toggle("on", !cheatDot.hidden);
        helpBtn.setAttribute("aria-expanded", String(helpOpen));

        /* overlays: help > cheats > pause > phase */
        ovStart.hidden = Boolean(st && st.phase !== "lobby") || paused || helpOpen || cheatOpen;
        startLocal.hidden = online;
        ovOver.hidden = !st || st.phase !== "over" || paused || helpOpen || cheatOpen;
        ovPause.hidden = !paused || helpOpen || cheatOpen;
        ovHelp.hidden = !helpOpen;
        ovCheat.hidden = !cheatOpen || helpOpen;

        /* cheat controls */
        cheatInputs.forEach((inp) => {
            const k = inp.dataset.cheat;
            const em = inp.querySelector("em");
            if (em) em.textContent = cheats[k] ? "ON" : "OFF";
            inp.classList.toggle("on", Boolean(cheats[k]));
            inp.setAttribute("aria-pressed", String(Boolean(cheats[k])));
            inp.disabled = false;
        });

        const bestLineTxt = progress.bestLevel > 0 ? "Best level: " + progress.bestLevel + " · Session best: " + progress.bestScore : "";
        bestLine.hidden = !bestLineTxt;
        bestLine.textContent = bestLineTxt;

        /* hasil akhir / milestone overlay */
        if (st && st.phase === "over") {
            const cleared = st.scores[0];
            const at = st.level;
            const milestone = at > CAMPAIGN_LEVELS;
            overTitle.textContent = milestone ? "Endless run!" : "Level complete!";
            overScores.textContent = "Level " + at + (at > CAMPAIGN_LEVELS ? " (endless)" : " / " + CAMPAIGN_LEVELS) + " · Correct: " + cleared;
            overSub.textContent = milestone
                ? "You're in endless mode. Keep going!"
                : "Great work! Ready for the next level?";
            overBest.hidden = progress.bestLevel <= 0;
            overBest.textContent = "Best level: " + progress.bestLevel + " · Session best: " + progress.bestScore;
            const overPrimary = ovOver.querySelector('[data-act="restart"]');
            if (overPrimary) overPrimary.textContent = "Continue";
        }

        /* toast on new level/game */
        if (st && st.phase === "playing" && st.gid && st.gid !== lastGid) {
            lastGid = st.gid;
            announce(st.level > CAMPAIGN_LEVELS ? "Endless level " + st.level + "!" : "Level " + st.level + " - good luck!");
        }

        /* efek hanya sekali per transisi */
        if (fresh) { lastFx = fxKey; if (st.ok) burst(); }

        syncFreeze();
        scheduleActors();
    }

    function announce(text) {
        toastEl.textContent = text;
        toastEl.classList.remove("show");
        void toastEl.offsetWidth; /* restart animasi */
        toastEl.classList.add("show");
    }

    function burst() {
        const hole = $('[data-hole]');
        if (!hole) return;
        clearGameTimer(burstTimer);
        burstEl.innerHTML = "";
        const bb = stageEl.getBoundingClientRect();
        const hb = hole.getBoundingClientRect();
        const cx = hb.left - bb.left + hb.width / 2;
        const cy = hb.top - bb.top + hb.height / 2;
        const cols = ["#fbbf24", "#f472b6", "#34d399", "#60a5fa", "#a78bfa"];
        for (let i = 0; i < 10; i++) {
            const ang = (Math.PI / 5) * i + 0.31;
            const dist = 58 + (i % 3) * 24;
            const el = document.createElement("div");
            el.className = "pp-star";
            el.style.left = cx.toFixed(1) + "px";
            el.style.top = cy.toFixed(1) + "px";
            el.style.setProperty("--pp-dx", (Math.cos(ang) * dist).toFixed(1) + "px");
            el.style.setProperty("--pp-dy", (Math.sin(ang) * dist).toFixed(1) + "px");
            el.style.color = cols[i % cols.length];
            el.innerHTML = STAR_SVG;
            burstEl.appendChild(el);
        }
        burstTimer = setGameTimer(() => { burstTimer = null; burstEl.innerHTML = ""; }, 950);
    }

    /* ---------------- auto-answer ---------------- */
    function scheduleActors() {
        if (destroyed) return;
        let key = "", fn = null, delay = 0;
        if (state && state.phase === "playing" && myTurn() && cheats.auto) {
            key = "auto:" + state.gid + ":" + state.level;
            delay = 650;
            fn = () => submitAction({ type: "pick", i: getLevel(state.level).answerIdx, level: state.level });
        }
        if (key !== actorKey) {
            clearGameTimer(actorTimer);
            actorTimer = null;
            actorKey = key;
            if (fn) actorTimer = setGameTimer(() => { actorTimer = null; fn(); }, delay);
        }
    }

    /* ---------------- canonical state flow ---------------- */
    function publish() {
        render();
        /* Hanya host yang menulis state kanonik ke Firebase. */
        if (online && room.isHost) Promise.resolve(room.publishState(state)).catch(console.warn);
    }

    function advance() {
        nextTimer = null;
        if (destroyed || !state || state.phase !== "reveal") return;
        if (state.ok) {
            const nextLevel = state.level + 1;
            state.level = nextLevel;
            state.phase = "playing";
            state.picked = null;
            state.ok = null;
            startLevelTimer();
            publish();
            return;
        }
        // wrong/timeout: retry same level
        state.phase = "playing";
        state.picked = null;
        state.ok = null;
        startLevelTimer();
        publish();
    }

    function applyAction(action, actor) {
        if (!state || !action || typeof action.type !== "string") return;
        const seat = seatOf(actor);
        if (action.type === "start") {
            if (state.phase !== "lobby" && state.phase !== "over") return;
            newGame(state.level || progress.unlocked || 1);
            return;
        }
        if (action.type === "restart") {
            if (state.phase === "lobby") { newGame(progress.unlocked || 1); return; }
            // restart current level
            clearRoundTimers();
            state.phase = "playing";
            state.picked = null;
            state.ok = null;
            startLevelTimer();
            publish();
            return;
        }
        if (action.type === "lobby") {
            clearRoundTimers();
            state = lobbyState();
            publish();
            return;
        }
        if (action.type === "cheatPoint") {
            if (state.phase !== "playing" && state.phase !== "reveal") return;
            state.scores[seat] = Math.min(9999, (state.scores[seat] || 0) + 1);
            progress.bestScore = Math.max(progress.bestScore || 0, state.scores[seat]);
            persistProgress();
            publish();
            return;
        }
        if (action.type === "timeout") {
            if (state.phase !== "playing") return;
            if (action.level !== state.level) return;
            const pat = getLevel(state.level);
            state.picked = -1;
            state.ok = false;
            state.phase = "reveal";
            clearGameTimer(timerTickId); timerTickId = null;
            publish();
            nextTimer = setGameTimer(advance, 1700);
            return;
        }
        if (action.type === "pick") {
            if (state.phase !== "playing") return;
            if (seat !== state.turn) return;
            if (action.level !== state.level) return;
            const i = Number(action.i);
            if (!Number.isInteger(i) || i < 0 || i > 2) return;
            const pat = getLevel(state.level);
            const ok = check(pat, i);
            state.picked = i;
            state.ok = ok;
            state.phase = "reveal";
            clearGameTimer(timerTickId); timerTickId = null;
            if (ok) {
                state.scores[seat] = (state.scores[seat] || 0) + 1;
                const nextUnlock = Math.max(progress.unlocked || 1, state.level + 1);
                progress.unlocked = nextUnlock;
                progress.bestLevel = Math.max(progress.bestLevel || 0, state.level);
                progress.bestScore = Math.max(progress.bestScore || 0, state.scores[seat]);
                persistProgress();
            }
            publish();
            nextTimer = setGameTimer(advance, ok ? 1150 : 1700);
        }
    }

    function submitAction(action) {
        if (online && !room.isHost) {
            Promise.resolve(room.sendAction(action)).catch(console.warn);
            return;
        }
        applyAction(action, playerIndex);
    }

    /* ---------------- input: mouse / touch ---------------- */
    function moveSel(dir) {
        if (!myTurn() || helpOpen || cheatOpen || paused) return;
        let n = sel;
        for (let k = 0; k < 3; k++) {
            n = (n + dir + 3) % 3;
            if (n !== cutIdx()) break;
        }
        sel = n;
        selVisible = true;
        render();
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
    }
    function setPaused(on) {
        if (online) return;
        const next = typeof on === "boolean" ? on : !paused;
        if (next === paused) { render(); return; }
        if (next) {
            pauseAt = shiftedNow();
            perfPauseAt = shiftedPerf();
            helpOpen = false;
            cheatOpen = false;
        } else {
            /* Resume: geser anchor Date.now()/performance.now() agar tidak loncat. */
            clockShift += shiftedNow() - pauseAt;
            perfShift += shiftedPerf() - perfPauseAt;
        }
        paused = next;
        render();
    }

    function handleClick(event) {
        const el = event.target.closest("[data-exit],[data-help],[data-help-close],[data-cheats],[data-cheats-close],[data-pause],[data-resume],[data-restart],[data-act],[data-opt],[data-pad],[data-cheat]");
        if (!el) return;
        if (el.hasAttribute("data-exit")) { onExit(); return; }
        if (el.hasAttribute("data-help")) { toggleHelp(); return; }
        if (el.hasAttribute("data-help-close")) { toggleHelp(false); return; }
        if (el.hasAttribute("data-cheats")) { toggleCheats(); return; }
        if (el.hasAttribute("data-cheats-close")) { toggleCheats(false); return; }
        if (el.hasAttribute("data-pause")) { setPaused(!paused); return; }
        if (el.hasAttribute("data-resume")) { setPaused(false); return; }
        if (el.hasAttribute("data-restart")) { helpOpen = false; cheatOpen = false; paused = false; submitAction({ type: "restart" }); return; }
        if (el.dataset.cheat) {
            cheats[el.dataset.cheat] = !cheats[el.dataset.cheat];
            if (el.dataset.cheat === "fifty" && el.checked && sel === cutIdx()) moveSel(1);
            render();
            return;
        }
        if (el.dataset.pad) {
            if (helpOpen || cheatOpen || paused) return;
            if (el.dataset.pad === "ok") {
                if (myTurn() && sel !== cutIdx()) submitAction({ type: "pick", i: sel, level: state.level });
            } else moveSel(el.dataset.pad === "left" ? -1 : 1);
            return;
        }
        if (el.dataset.act) {
            const a = el.dataset.act;
            if (a === "start") { helpOpen = false; cheatOpen = false; paused = false; submitAction({ type: "start" }); }
            else if (a === "restart") { helpOpen = false; cheatOpen = false; paused = false; submitAction({ type: "restart" }); }
            else if (a === "lobby") submitAction({ type: "lobby" });
            else if (a === "help") toggleHelp(true);
            else if (a === "cheats") toggleCheats(false);
            else if (a === "cheat-point") submitAction({ type: "cheatPoint" });
            return;
        }
        if (el.dataset.opt !== undefined) {
            if (helpOpen || cheatOpen || paused) return;
            const i = parseInt(el.dataset.opt, 10);
            if (myTurn() && i !== cutIdx()) submitAction({ type: "pick", i, level: state.level });
        }
    }

    /* ---------------- input: keyboard (desktop) ---------------- */
    function onKey(e) {
        if (destroyed || !root.isConnected) return;
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        const t = e.target;
        if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) && !root.contains(t)) return;
        const k = e.key;
        /* prioritas: help â†’ cheats â†’ pause â†’ Escape â†’ aksi game (H/C/P/R) */
        if (k === "h" || k === "H" || k === "?") { toggleHelp(); e.preventDefault(); return; }
        if (k === "c" || k === "C") { toggleCheats(); e.preventDefault(); return; }
        if (k === "p" || k === "P") {
            if (helpOpen) toggleHelp(false);
            else if (cheatOpen) toggleCheats(false);
            else setPaused(!paused);
            e.preventDefault(); return;
        }
        if (k === "Escape") {
            if (helpOpen) toggleHelp(false);
            else if (cheatOpen) toggleCheats(false);
            else if (paused) setPaused(false);
            e.preventDefault(); return;
        }
        if (k === "r" || k === "R") {
            if (!helpOpen && !cheatOpen && !paused && state && state.phase !== "lobby") submitAction({ type: "restart" });
            e.preventDefault(); return;
        }
        if (helpOpen || cheatOpen || paused) return;
        if (!state) return;
        /* Enter/Space pada tombol yang ter-focus dibiarkan native (klik). */
        const nativeBtn = (k === "Enter" || k === " ") && t && t.tagName === "BUTTON" && root.contains(t);
        if (state.phase === "lobby") {
            if (k === "Enter" && !nativeBtn && (!online || room.isHost)) { submitAction({ type: "start" }); e.preventDefault(); }
            return;
        }
        if (state.phase === "over") {
            if (k === "Enter" && !nativeBtn) { submitAction({ type: "restart" }); e.preventDefault(); }
            return;
        }
        if (state.phase !== "playing" || !myTurn()) return;
        if (k === "1" || k === "2" || k === "3") {
            const i = Number(k) - 1;
            if (i !== cutIdx()) submitAction({ type: "pick", i, level: state.level });
            e.preventDefault();
            return;
        }
        if (k === "ArrowLeft" || k === "ArrowRight") { moveSel(k === "ArrowLeft" ? -1 : 1); e.preventDefault(); return; }
        if ((k === "Enter" || k === " ") && !nativeBtn) {
            if (selVisible) { if (sel !== cutIdx()) submitAction({ type: "pick", i: sel, level: state.level }); }
            else { selVisible = true; render(); }
            e.preventDefault();
        }
    }

    /* ---------------- boot ---------------- */
    const subs = [];
    const sub = (fn) => { try { const u = fn(); if (typeof u === "function") subs.push(u); } catch (err) { console.warn(err); } };

    root.addEventListener("click", handleClick);
    document.addEventListener("keydown", onKey);

    if (online) {
        sub(() => room.onRoom((nextRoom) => { roomData = nextRoom; render(); }));
        if (room.isHost) {
            state = lobbyState();
            publish();
            sub(() => room.onAction((action) => applyAction(action, 1)));
        } else {
            sub(() => room.onState((nextState) => { state = nextState; render(); }));
            render(); /* layar tunggu sampai state pertama tiba */
        }
    } else {
        state = lobbyState();
        render();
    }

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"pattern-party"));
            destroyed = true;
            clearRoundTimers();
            clearGameTimer(burstTimer);
            pending.clear();
            root.removeEventListener("click", handleClick);
            document.removeEventListener("keydown", onKey);
            subs.forEach((u) => { try { u(); } catch (err) { /* ignore */ } });
            root.replaceChildren();
        },
    };
}

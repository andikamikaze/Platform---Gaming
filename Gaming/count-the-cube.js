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
    const LIVES = 3;
    const HW = 22,
        Q = 11,
        SH = 24; /* iso geometry */

    /* Campaign progress (versioned). Legacy random-session keys are cleaned so old
       progress never leaks into the predefined campaign. */
    const PROGRESS_KEY = "countTheCubeCampaignV1";
    const LEGACY_KEYS = ["countTheCubeBest", "countTheCubeProgress", "count-the-cube-progress", "countTheCubeCampaignV0"];

    function clearLegacyProgress() {
        try {
            for (const k of LEGACY_KEYS) localStorage.removeItem(k);
        } catch (_) { /* storage unavailable */ }
    }
    function loadProgress() {
        clearLegacyProgress();
        try {
            const raw = localStorage.getItem(PROGRESS_KEY);
            if (!raw) return { level: 1, bestLevel: 1, bestScore: 0 };
            const p = JSON.parse(raw);
            const level = Math.max(1, Math.floor(Number(p && p.level) || 1));
            const bestLevel = Math.max(1, Math.floor(Number(p && p.bestLevel) || 1));
            const bestScore = Math.max(0, Math.floor(Number(p && p.bestScore) || 0));
            return { level, bestLevel, bestScore };
        } catch (_) {
            return { level: 1, bestLevel: 1, bestScore: 0 };
        }
    }
    function saveProgress(p) {
        try {
            localStorage.setItem(PROGRESS_KEY, JSON.stringify({
                level: Math.max(1, Math.floor(Number(p.level) || 1)),
                bestLevel: Math.max(1, Math.floor(Number(p.bestLevel) || 1)),
                bestScore: Math.max(0, Math.floor(Number(p.bestScore) || 0)),
            }));
        } catch (_) { /* storage unavailable */ }
    }

    const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
    const total = (h) => h.reduce((a, b) => a + b, 0);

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

    /* 100 handcrafted predefined levels (static, in-file). Each level is a curated
       3D cube arrangement: count every cube including hidden ones. */
    const LEVELS = [
  { id: 1, n: 3, heights: [1,1,0,1,2,1,0,1,1], hint: "Warm up: scan each column." },
  { id: 2, n: 3, heights: [1,0,1,2,1,1,1,1,1], hint: "Warm up: watch the corners." },
  { id: 3, n: 3, heights: [2,1,0,1,1,1,0,1,2], hint: "Warm up: compare rows." },
  { id: 4, n: 3, heights: [1,2,1,0,1,0,1,2,1], hint: "Warm up: one tall center." },
  { id: 5, n: 3, heights: [2,0,2,1,1,1,2,0,2], hint: "Warm up: symmetric stack." },
  { id: 6, n: 3, heights: [1,1,1,1,3,1,1,1,1], hint: "Warm up: find the peak." },
  { id: 7, n: 3, heights: [2,1,2,1,0,1,2,1,2], hint: "Warm up: checker pattern." },
  { id: 8, n: 3, heights: [0,2,1,2,1,2,1,2,0], hint: "Warm up: hollow middle." },
  { id: 9, n: 3, heights: [3,1,0,1,2,1,0,1,3], hint: "Warm up: three tall corners." },
  { id: 10, n: 3, heights: [2,2,1,1,1,1,1,2,2], hint: "Warm up: almost even." },
  { id: 11, n: 3, heights: [2,1,2,1,3,1,2,1,2], hint: "Step up: taller columns appear." },
  { id: 12, n: 3, heights: [3,0,2,1,2,1,2,0,3], hint: "Step up: look behind tall blocks." },
  { id: 13, n: 3, heights: [1,3,1,2,1,2,1,3,1], hint: "Step up: alternating heights." },
  { id: 14, n: 3, heights: [2,2,0,2,3,2,0,2,2], hint: "Step up: a ring forms." },
  { id: 15, n: 3, heights: [3,2,1,2,1,2,1,2,3], hint: "Step up: rising edges." },
  { id: 16, n: 3, heights: [1,2,3,2,1,2,3,2,1], hint: "Step up: zigzag heights." },
  { id: 17, n: 3, heights: [3,1,3,1,2,1,3,1,3], hint: "Step up: three-high towers." },
  { id: 18, n: 3, heights: [2,3,2,0,2,0,2,3,2], hint: "Step up: gaps matter." },
  { id: 19, n: 3, heights: [3,3,1,2,1,2,1,3,3], hint: "Step up: mixed heights." },
  { id: 20, n: 3, heights: [2,2,2,2,4,2,2,2,2], hint: "Step up: a 4-cube tower." },
  { id: 21, n: 3, heights: [3,2,3,2,3,2,3,2,3], hint: "Tricky: uneven towers." },
  { id: 22, n: 3, heights: [4,1,2,1,3,1,2,1,4], hint: "Tricky: hidden corners." },
  { id: 23, n: 3, heights: [2,4,1,3,2,3,1,4,2], hint: "Tricky: offset peaks." },
  { id: 24, n: 3, heights: [3,3,2,3,1,3,2,3,3], hint: "Tricky: dense middle." },
  { id: 25, n: 3, heights: [4,2,3,1,3,1,3,2,4], hint: "Tricky: tall border." },
  { id: 26, n: 3, heights: [1,4,2,4,2,4,2,4,1], hint: "Tricky: alternating towers." },
  { id: 27, n: 3, heights: [3,4,2,2,3,2,2,4,3], hint: "Tricky: layered steps." },
  { id: 28, n: 3, heights: [4,3,2,3,4,3,2,3,4], hint: "Tricky: high ring." },
  { id: 29, n: 3, heights: [2,3,4,3,2,3,4,3,2], hint: "Tricky: inner dip." },
  { id: 30, n: 3, heights: [4,4,2,3,2,3,2,4,4], hint: "Tricky: almost full." },
  { id: 31, n: 4, heights: [1,1,0,1,1,2,1,0,0,1,2,1,1,0,1,1], hint: "4x4: wider grid." },
  { id: 32, n: 4, heights: [2,1,1,0,1,2,1,1,1,1,2,1,0,1,1,2], hint: "4x4: scan all rows." },
  { id: 33, n: 4, heights: [1,2,0,2,2,1,2,1,0,2,1,2,2,1,2,1], hint: "4x4: checker towers." },
  { id: 34, n: 4, heights: [2,0,2,1,1,2,1,2,2,1,2,1,1,2,0,2], hint: "4x4: diagonal rise." },
  { id: 35, n: 4, heights: [1,1,2,1,2,3,1,2,1,1,3,1,2,1,2,1], hint: "4x4: center bump." },
  { id: 36, n: 4, heights: [2,2,1,1,1,3,2,1,1,2,3,1,1,1,2,2], hint: "4x4: twin peaks." },
  { id: 37, n: 4, heights: [3,1,2,0,1,2,1,2,2,1,2,1,0,2,1,3], hint: "4x4: corner towers." },
  { id: 38, n: 4, heights: [2,1,2,2,1,3,1,2,2,1,3,1,2,2,1,2], hint: "4x4: ridges." },
  { id: 39, n: 4, heights: [1,3,1,2,2,1,2,1,1,2,1,2,2,1,3,1], hint: "4x4: split heights." },
  { id: 40, n: 4, heights: [2,2,2,1,2,3,2,2,1,2,3,2,2,1,2,2], hint: "4x4: steady climb." },
  { id: 41, n: 4, heights: [3,2,1,2,2,3,2,1,1,2,3,2,2,1,2,3], hint: "Mid: mixed 1-3." },
  { id: 42, n: 4, heights: [2,3,2,1,3,1,3,2,2,3,1,3,1,2,3,2], hint: "Mid: crossed ridges." },
  { id: 43, n: 4, heights: [3,1,3,1,2,4,2,2,1,2,4,2,3,1,3,1], hint: "Mid: one 4-tower." },
  { id: 44, n: 4, heights: [2,2,3,2,3,1,2,3,2,3,1,2,3,2,2,3], hint: "Mid: wave pattern." },
  { id: 45, n: 4, heights: [4,1,2,3,1,3,2,1,2,2,3,2,3,1,2,4], hint: "Mid: corner anchors." },
  { id: 46, n: 4, heights: [2,3,3,2,3,2,1,3,3,1,2,3,2,3,3,2], hint: "Mid: mirrored stacks." },
  { id: 47, n: 4, heights: [3,2,4,1,2,3,2,3,1,2,3,2,4,3,2,3], hint: "Mid: rising diagonal." },
  { id: 48, n: 4, heights: [1,4,2,3,3,2,3,2,2,3,2,3,3,2,4,1], hint: "Mid: alternating bands." },
  { id: 49, n: 4, heights: [4,2,3,2,2,4,1,3,3,1,4,2,2,3,2,4], hint: "Mid: four corners." },
  { id: 50, n: 4, heights: [3,3,2,4,2,1,4,2,4,2,1,3,2,4,3,2], hint: "Mid: hidden pocket." },
  { id: 51, n: 4, heights: [4,3,2,3,3,4,3,2,2,3,4,3,3,2,3,4], hint: "Higher: 4s appear." },
  { id: 52, n: 4, heights: [3,4,1,4,2,3,4,2,4,2,3,3,1,4,2,3], hint: "Higher: uneven ridge." },
  { id: 53, n: 4, heights: [4,2,4,2,3,5,1,3,2,1,5,3,4,2,4,2], hint: "Higher: twin 5-towers." },
  { id: 54, n: 4, heights: [3,4,3,3,4,2,4,2,3,4,2,4,3,3,4,3], hint: "Higher: dense grid." },
  { id: 55, n: 4, heights: [5,2,3,4,2,4,2,3,3,2,4,2,4,3,2,5], hint: "Higher: border peaks." },
  { id: 56, n: 4, heights: [4,3,4,2,3,5,3,4,2,3,5,3,4,2,4,3], hint: "Higher: central spike." },
  { id: 57, n: 4, heights: [3,5,2,4,4,2,4,3,2,4,2,4,4,3,5,2], hint: "Higher: scattered highs." },
  { id: 58, n: 4, heights: [5,3,4,3,3,4,2,4,4,2,4,3,3,4,3,5], hint: "Higher: tall frame." },
  { id: 59, n: 4, heights: [4,4,3,5,3,2,5,3,5,3,2,4,3,5,4,3], hint: "Higher: pockets hide cubes." },
  { id: 60, n: 4, heights: [5,4,3,4,4,5,2,3,3,2,5,4,4,3,4,5], hint: "Higher: near-max mix." },
  { id: 61, n: 4, heights: [4,5,3,4,5,2,4,3,3,4,2,5,4,3,5,4], hint: "Tricky: occluded center." },
  { id: 62, n: 4, heights: [5,3,5,2,4,4,3,5,2,3,4,4,5,2,5,3], hint: "Tricky: staggered towers." },
  { id: 63, n: 4, heights: [3,5,4,5,4,3,5,2,5,2,3,4,4,5,4,3], hint: "Tricky: offset walls." },
  { id: 64, n: 4, heights: [5,4,5,3,4,5,2,4,3,2,5,4,5,3,4,5], hint: "Tricky: layered canopy." },
  { id: 65, n: 4, heights: [4,5,4,5,5,3,4,3,4,4,3,5,5,4,5,4], hint: "Tricky: repeating peaks." },
  { id: 66, n: 4, heights: [5,5,3,4,4,2,5,3,3,5,2,4,4,3,5,5], hint: "Tricky: corner traps." },
  { id: 67, n: 4, heights: [6,3,4,5,3,5,3,4,4,3,5,3,5,4,3,6], hint: "Tricky: 6-cube tower." },
  { id: 68, n: 4, heights: [5,4,6,3,4,5,4,5,3,4,5,4,6,3,4,5], hint: "Tricky: high cross." },
  { id: 69, n: 4, heights: [4,6,3,5,5,3,5,4,3,5,3,5,5,4,6,3], hint: "Tricky: hidden valley." },
  { id: 70, n: 4, heights: [6,4,5,4,5,6,3,5,4,3,6,4,5,4,5,6], hint: "Tricky: tall ring." },
  { id: 71, n: 4, heights: [5,6,4,5,6,3,5,4,4,5,3,6,5,4,6,5], hint: "Dense: count carefully." },
  { id: 72, n: 4, heights: [6,5,6,4,5,4,3,5,6,3,4,5,4,6,5,6], hint: "Dense: few lows." },
  { id: 73, n: 4, heights: [5,6,5,6,4,5,6,4,6,4,5,5,5,6,4,5], hint: "Dense: alternating highs." },
  { id: 74, n: 4, heights: [6,4,6,5,5,6,4,6,4,6,5,4,6,5,4,6], hint: "Dense: checker peaks." },
  { id: 75, n: 4, heights: [6,6,4,5,5,3,6,4,4,6,3,5,5,4,6,6], hint: "Dense: buried center." },
  { id: 76, n: 4, heights: [5,6,6,5,6,4,5,6,5,6,4,5,6,5,6,4], hint: "Dense: tall rows." },
  { id: 77, n: 4, heights: [6,5,6,6,4,6,5,4,6,5,6,4,5,6,5,6], hint: "Dense: almost towers." },
  { id: 78, n: 4, heights: [6,6,5,6,5,4,6,5,6,5,4,6,5,6,6,5], hint: "Dense: one low gap." },
  { id: 79, n: 4, heights: [6,6,6,5,6,5,4,6,5,4,6,5,6,5,6,6], hint: "Dense: very tall." },
  { id: 80, n: 4, heights: [6,6,6,6,5,6,5,5,6,5,6,5,5,6,6,6], hint: "Dense: final 4x4." },
  { id: 81, n: 5, heights: [1,2,1,0,1,2,1,2,1,2,1,2,3,2,1,0,1,2,1,0,1,2,1,2,1], hint: "5x5: bigger board." },
  { id: 82, n: 5, heights: [2,1,2,1,2,1,3,1,3,1,2,1,2,1,2,1,3,1,3,1,2,1,2,1,2], hint: "5x5: cross pattern." },
  { id: 83, n: 5, heights: [2,2,1,2,2,1,3,2,3,1,2,2,1,2,2,1,3,2,3,1,2,2,1,2,2], hint: "5x5: ringed center." },
  { id: 84, n: 5, heights: [3,1,2,1,3,1,2,3,2,1,2,3,1,3,2,1,2,3,2,1,3,1,2,1,3], hint: "5x5: corner towers." },
  { id: 85, n: 5, heights: [2,3,2,3,2,3,1,3,1,3,2,3,2,3,2,3,1,3,1,3,2,3,2,3,2], hint: "5x5: checkerboard." },
  { id: 86, n: 5, heights: [3,2,3,2,3,2,4,1,4,2,3,1,3,1,3,2,4,1,4,2,3,2,3,2,3], hint: "5x5: center plus." },
  { id: 87, n: 5, heights: [1,3,2,3,1,3,2,4,2,3,2,4,1,4,2,3,2,4,2,3,1,3,2,3,1], hint: "5x5: diamond." },
  { id: 88, n: 5, heights: [3,3,2,3,3,2,4,3,4,2,3,2,4,2,3,2,4,3,4,2,3,3,2,3,3], hint: "5x5: layered rings." },
  { id: 89, n: 5, heights: [4,2,3,2,4,2,3,4,3,2,3,4,2,4,3,2,3,4,3,2,4,2,3,2,4], hint: "5x5: edge towers." },
  { id: 90, n: 5, heights: [3,4,2,4,3,4,2,3,2,4,2,3,5,3,2,4,2,3,2,4,3,4,2,4,3], hint: "5x5: tall center." },
  { id: 91, n: 5, heights: [4,3,4,3,4,3,5,2,5,3,4,2,4,2,4,3,5,2,5,3,4,3,4,3,4], hint: "Hard: wide canopy." },
  { id: 92, n: 5, heights: [5,2,4,2,5,3,4,3,4,3,4,3,5,3,4,3,4,3,4,3,5,2,4,2,5], hint: "Hard: alternating peaks." },
  { id: 93, n: 5, heights: [4,4,3,4,4,3,5,4,5,3,4,4,2,4,4,3,5,4,5,3,4,4,3,4,4], hint: "Hard: hidden inner ring." },
  { id: 94, n: 5, heights: [5,3,5,3,5,4,4,2,4,4,3,5,4,5,3,4,4,2,4,4,5,3,5,3,5], hint: "Hard: tall frame." },
  { id: 95, n: 5, heights: [4,4,3,4,4,4,3,4,3,4,3,4,4,4,3,4,3,4,3,4,4,4,3,4,4], hint: "Hard: woven heights." },
  { id: 96, n: 5, heights: [5,4,4,4,5,4,5,2,5,4,4,2,4,2,4,4,5,2,5,4,5,4,4,4,5], hint: "Hard: 5-cube spikes." },
  { id: 97, n: 5, heights: [5,3,5,3,5,4,5,4,5,4,5,4,5,4,5,4,5,4,5,4,5,3,5,3,5], hint: "Hard: ridge lines." },
  { id: 98, n: 5, heights: [5,5,4,5,5,4,5,4,5,4,5,4,3,4,5,4,5,4,5,4,5,5,4,5,5], hint: "Hard: dense towers." },
  { id: 99, n: 5, heights: [5,4,5,4,5,5,5,3,5,5,4,5,4,5,4,5,5,3,5,5,5,4,5,4,5], hint: "Hard: high corners." },
  { id: 100, n: 5, heights: [5,4,5,4,5,4,5,4,5,4,5,4,5,4,5,4,5,4,5,4,5,4,5,4,5], hint: "Hard: master stack." }
    ];

    /* Deterministic seeded RNG for endless 101+ levels. */
    function makeRng(seed) {
        let s = (seed >>> 0) || 1;
        return function rand() {
            s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
            return s / 4294967296;
        };
    }
    function seededInt(rand, a, b) {
        return a + Math.floor(rand() * (b - a + 1));
    }

    function endlessConfig(levelNum) {
        const t = Math.max(0, levelNum - 101);
        const n = t < 40 ? 5 : 5; /* keep 5x5 for readability; difficulty via density/height */
        const maxH = Math.min(8, 5 + Math.floor(t / 25));
        const minTotal = Math.min(90, 55 + Math.floor(t * 0.6));
        const minFilled = Math.min(n * n, Math.ceil(n * n * (0.72 + Math.min(0.18, t * 0.002))));
        return { n, maxH, minTotal, minFilled };
    }

    function generateEndlessLevel(levelNum) {
        const cfg = endlessConfig(levelNum);
        const { n, maxH, minTotal, minFilled } = cfg;
        const rand = makeRng((levelNum * 2654435761) ^ 0xC0FFEE);
        for (let t = 0; t < 120; t++) {
            const h = [];
            for (let i = 0; i < n * n; i++) h.push(seededInt(rand, 0, maxH));
            const tot = total(h);
            const filled = h.filter((v) => v > 0).length;
            const tall = h.filter((v) => v >= 3).length;
            if (tot >= minTotal && tot <= 140 && filled >= minFilled && tall >= 3 && hasHidden(h, n)) {
                return { id: levelNum, n, heights: h, hint: "Endless: count every cube.", endless: true };
            }
        }
        /* deterministic fallback */
        const h = new Array(n * n).fill(4);
        const c = Math.floor(n / 2);
        h[c * n + c] = Math.min(8, maxH);
        h[0] = Math.max(1, maxH - 1);
        h[n * n - 1] = Math.max(1, maxH - 2);
        return { id: levelNum, n, heights: h, hint: "Endless: count every cube.", endless: true };
    }

    function getLevelDef(levelNum) {
        if (levelNum <= LEVELS.length) {
            const base = LEVELS[levelNum - 1];
            return { id: base.id, n: base.n, heights: base.heights.slice(), hint: base.hint || "", endless: false };
        }
        return generateEndlessLevel(levelNum);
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
      hud: { values: { round: "1/100", score: 0, lives: LIVES }, hiddenChips: ["time"] },
      info: [
        { raw: '<span class="gui-chip cc-status-chip"><span class="cc-status-dot"></span><span data-status aria-live="polite">Count the cubes</span></span>' },
      ],
      controls: [
        { label: "Rotate", icon: "rotateCw", attrs: ' data-act="rotate"' },
        { label: "Check", attrs: ' data-act="submit"' },
        { label: "Next level", attrs: ' data-act="next"', hidden: true },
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
              "Clear 100 handcrafted levels, then continue into endless seeded challenges from level 101+.",
              "If you run out of lives the run ends; restart begins from level 1 (best level is kept).",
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

    function freshState(startLevel) {
        const progress = loadProgress();
        const levelNum = Math.max(1, Math.floor(Number(startLevel) || progress.level || 1));
        const def = getLevelDef(levelNum);
        const st = {
            phase: "play",
            level: levelNum,
            score: 0,
            lives: LIVES,
            n: def.n,
            heights: def.heights.slice(),
            answer: total(def.heights),
            hint: def.hint || "",
            endless: !!def.endless,
            last: null,
            endReason: null,
            bestLevel: Math.max(progress.bestLevel || 1, levelNum),
            bestScore: progress.bestScore || 0,
        };
        persistCampaign(st);
        return st;
    }

    function persistCampaign(st) {
        if (!st) return;
        const bestLevel = Math.max(1, Math.floor(Number(st.bestLevel) || 1), Math.floor(Number(st.level) || 1));
        const bestScore = Math.max(0, Math.floor(Number(st.bestScore) || 0), Math.floor(Number(st.score) || 0));
        st.bestLevel = bestLevel;
        st.bestScore = bestScore;
        saveProgress({ level: Math.max(1, Math.floor(Number(st.level) || 1)), bestLevel, bestScore });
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
        const key = state.level + "|" + state.heights.join(",");
        if (key !== puzzleKey) {
            puzzleKey = key;
            viewRot = 0;
            inputEl.value = "";
        }
        const levelLabel = state.level <= LEVELS.length ? (state.level + "/" + LEVELS.length) : ("Endless " + state.level);
        ui.setChip("round", levelLabel);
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
            const ending = state.lives <= 0;
            nextBtn.textContent = ending ? "See results" : "Next level";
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
        else statusEl.textContent = state.hint || (state.level > LEVELS.length ? "Endless: count the cubes" : "Count the cubes");

        if (state.phase === "over") {
            overTitleEl.textContent = state.endReason === "lives" ? "Game over" : "Well done!";
            overReasonEl.textContent =
                "Score " + state.score + " | Level " + state.level + (state.level > LEVELS.length ? " (endless)" : " / " + LEVELS.length) +
                " | Best level " + state.bestLevel +
                (state.endReason === "lives" ? " - out of lives" : "");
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
                persistCampaign(state);
            } else {
                const nextLevel = state.level + 1;
                const def = getLevelDef(nextLevel);
                state.level = nextLevel;
                state.n = def.n;
                state.heights = def.heights.slice();
                state.answer = total(state.heights);
                state.hint = def.hint || "";
                state.endless = !!def.endless;
                state.last = null;
                state.phase = "play";
                if (state.level > state.bestLevel) state.bestLevel = state.level;
                persistCampaign(state);
            }
        } else if (action.type === "restart") {
            const bestLevel = state ? state.bestLevel : 1;
            const bestScore = state ? state.bestScore : 0;
            state = freshState(1);
            state.bestLevel = Math.max(state.bestLevel, bestLevel || 1);
            state.bestScore = Math.max(state.bestScore, bestScore || 0);
            persistCampaign(state);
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

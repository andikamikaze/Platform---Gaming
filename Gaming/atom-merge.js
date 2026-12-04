/* ==== GAME: atom-merge.js ====
   Atom Merge - single-player Suika-style merge puzzle: H > He > Li > Be > B > C.
   Register its metadata + module path in GAMES inside app.js.

   There is no opponent, no bot and no turn-taking: you keep dropping atoms and
   build your own score. Random starting seats, bot aiming and online rooms are
   gone.

   The drop queue is NOT random: a fixed pair cycle (H,H,He,He,Li,Li) keeps
   every game solvable up to Carbon. No tutorial text, no virtual d-pad:
   mouse/keyboard on desktop, drag + release on touch.
*/

import { iconSVG } from "../JS/icons.js";
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- atom-merge (.am-) ---- */
.game-app[data-am] > .game-panel[data-board]{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:420px;padding:56px 10px 10px;box-sizing:border-box}
.game-app[data-am] > .game-panel[data-board]:has(.gui-ov:not([hidden])){min-height:min(70dvh,620px)}
.game-app[data-am] [data-board] .gui-board-top{z-index:3}
.game-app[data-am] [data-board] .gui-ov{z-index:4}
.am-player{display:flex;align-items:center;gap:8px;padding:6px 10px;border:1px solid rgba(128,128,128,.25);border-radius:12px;min-width:168px;transition:border-color .2s}
.am-player.is-active{border-color:currentColor}
.am-pdot{width:7px;height:7px;border-radius:50%;background:rgba(128,128,128,.35);flex:none}
.am-player.is-active .am-pdot{background:#34d399}
.am-meta{display:inline-flex;align-items:center;gap:10px;white-space:nowrap}
.am-pname{color:var(--gui-ink);font-weight:700}
.am-pscore{color:var(--gui-ink);font-weight:700;font-variant-numeric:tabular-nums}
.am-pbest{display:inline-flex;align-items:center;justify-content:center;min-width:26px;height:18px;padding:0 5px;border-radius:6px;font-size:9px;font-weight:800;color:#20263b}
.am-queue{display:inline-flex;align-items:center;gap:8px;padding-left:10px;border-left:1px solid var(--gui-line)}
.am-q{display:inline-flex;align-items:center;gap:5px}
.am-q em{font-style:normal;font-size:9px;letter-spacing:.05em;color:var(--gui-muted)}
.am-q b{display:inline-flex;align-items:center;justify-content:center;min-width:24px;height:18px;padding:0 5px;border-radius:6px;background:rgba(128,128,128,.14);font-size:11px}
.am-tiers{gap:4px}
.am-tier{display:inline-flex;align-items:center;gap:3px;opacity:.45;transition:opacity .2s}
.am-tier.is-reached,.am-tier.is-current,.am-tier.is-goal{opacity:1}
.am-tier.is-goal b{ text-decoration:underline; text-decoration-thickness:2px; text-underline-offset:2px; }
.am-tier b{font-weight:800}
.am-tier i{font-style:normal;font-size:9px;color:var(--gui-muted)}
.am-sep{color:var(--gui-muted);opacity:.7;margin:0 2px}
.game-app[data-am] [data-cheat-els]{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-bottom:14px}
.game-app[data-am] [data-cheat-els]::before{content:"Set next drop";flex:1 0 100%;margin-bottom:2px;font:700 9px/1 ui-monospace,monospace;letter-spacing:.12em;color:var(--gui-muted);text-transform:uppercase}
.game-app[data-am] .am-elbtn{display:inline-flex;align-items:center;justify-content:center;min-width:34px;height:30px;padding:0 8px;border:1px solid var(--gui-line);border-radius:8px;background:var(--gui-surface-soft);color:var(--c,var(--gui-ink));font-size:11px;font-weight:800;cursor:pointer}
.game-app[data-am] .am-elbtn:hover{border-color:var(--c)}
.game-app[data-am] .am-elbtn.is-on{border-color:var(--c);background:var(--c);color:#20263b;box-shadow:0 0 0 2px color-mix(in srgb,var(--c) 28%,transparent)}
.game-app[data-am] [data-ov="cheat"] .gui-toggle{min-height:48px;border-radius:12px}
.game-app[data-am] [data-ov="cheat"] .gui-toggle em{padding:3px 6px;border-radius:6px;background:rgba(128,128,128,.14);letter-spacing:.06em}
.game-app[data-am] [data-ov="cheat"] .gui-toggle.on em{color:var(--gui-accent);background:color-mix(in srgb,var(--gui-accent) 16%,transparent)}
.am-svg{display:block;width:100%;height:auto;aspect-ratio:520/420;max-height:100%;margin:0 auto;touch-action:none;-webkit-user-select:none;user-select:none}
.am-svg.is-mine{cursor:crosshair}
.am-arena{fill:rgba(128,128,128,.05);stroke:rgba(128,128,128,.4);stroke-width:1.5}
.am-pop{transform-box:fill-box;transform-origin:center;animation:am-pop .3s ease-out}
@keyframes am-pop{0%{transform:scale(.4)}60%{transform:scale(1.12)}100%{transform:scale(1)}}
@keyframes am-warn{50%{stroke-opacity:.3}}
@media (max-width:560px){
.am-player{min-width:0;flex:1}
}
.am :where(svg,canvas,img){max-width:100%;height:auto}
@media (max-width:640px){
.game-app[data-am] > .game-panel[data-board]{padding-top:72px;min-height:360px}
.am-player{min-width:0;padding:4px 8px}
}
`;


export const META = {
    id: "atom-merge",
    name: "Atom Merge",
    category: "puzzle",
    catLabel: "Puzzle",
    desc: "Drop and merge atoms through 100 handcrafted campaign levels, then endless 101+ generator.",
    art: `<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="15" r="7"/><circle cx="16" cy="28" r="7"/><path d="M23 24h7"/><path d="M27.5 20.5 31.5 24l-4 3.5"/><circle cx="38.5" cy="24" r="9"/><text x="9" y="15" dy=".35em" font-size="7" font-family="inherit" text-anchor="middle" fill="currentColor" stroke="none">H</text><text x="16" y="28" dy=".35em" font-size="7" font-family="inherit" text-anchor="middle" fill="currentColor" stroke="none">H</text><text x="38.5" y="24" dy=".35em" font-size="8" font-weight="700" font-family="inherit" text-anchor="middle" fill="currentColor" stroke="none">He</text></svg>`,
    bg: ["#cffafe", "#a5f3fc"],
    bestKey: "atomMergeCampaign_v1",
};

export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"atom-merge"), GAME_CSS);
    const { playerName = "Player", onExit = () => { } , category = META.category} = context;
    let state = null;

    /* ---------- constants + pure physics (no DOM) ---------- */
    const ELEMENTS = [
        { symbol: "H", radius: 14, color: "#f2a0a0", ink: "#c05050", score: 10 },
        { symbol: "He", radius: 18, color: "#f2cd84", ink: "#b07d2a", score: 20 },
        { symbol: "Li", radius: 22, color: "#bcd98f", ink: "#6d8f3a", score: 30 },
        { symbol: "Be", radius: 26, color: "#8fd8b8", ink: "#2f8f6b", score: 40 },
        { symbol: "B", radius: 30, color: "#8fd2e0", ink: "#2f8fa3", score: 50 },
        { symbol: "C", radius: 34, color: "#b9a7ee", ink: "#7a5fc0", score: 60 },
    ];
    const SEQ = [0, 0, 1, 1, 2, 2]; // deterministic, always-solvable pair cycle
    const W = 520, L = 10, R = 510, FLOOR = 410, DANGER_Y = 88, DROP_Y = 42;
    const GRAV = 1500, REST_W = 0.45, REST_P = 0.4, ITER = 6, SUBSTEPS = 2;
    const AGE_GATE = 0.25, SETTLE_V = 45, DANGER_T = 2.5;

    /* ---------- campaign: 100 handcrafted predefined + 101+ endless ---------- */
    const CAMPAIGN_LEVELS = 100;
    const PROGRESS_KEY = "atomMergeCampaign_v1";
    const OLD_KEYS = ["atomMergeBest", "atom-merge-best", "atomMergeProgress"];

    function mulberry32(seed) {
        let t = seed >>> 0;
        return function () {
            t += 0x6d2b79f5;
            let r = Math.imul(t ^ (t >>> 15), 1 | t);
            r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
            return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
        };
    }

    // start atoms: {el, x, y} placed with zero velocity, age>=1 (settled).
    // queue: element indices; cycles when exhausted. Must contain enough pairs to reach goalEl.
    const LEVELS = [
        // 1-10: basics - create He/Li
        { id: 1, goalEl: 1, queue: [0,0,0,0,1,1], start: [] },
        { id: 2, goalEl: 1, queue: [0,0,0,0,0,0], start: [] },
        { id: 3, goalEl: 1, queue: [0,0,1,0,0,1], start: [{ el: 0, x: 120, y: 396 }] },
        { id: 4, goalEl: 2, queue: [0,0,1,1,0,0,1,1], start: [] },
        { id: 5, goalEl: 2, queue: [0,0,1,1,2,2], start: [] },
        { id: 6, goalEl: 2, queue: [0,0,0,0,1,1,1,1], start: [{ el: 0, x: 260, y: 396 }] },
        { id: 7, goalEl: 2, queue: [0,1,0,1,0,1,0,1], start: [{ el: 1, x: 100, y: 392 }] },
        { id: 8, goalEl: 2, queue: [0,0,1,1,0,0,1,1,2,2], start: [{ el: 0, x: 420, y: 396 }] },
        { id: 9, goalEl: 3, queue: [0,0,1,1,2,2,0,0,1,1,2,2], start: [] },
        { id: 10, goalEl: 3, queue: [0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 0, x: 80, y: 396 }, { el: 0, x: 440, y: 396 }] },
        // 11-20: Be target, light preloads
        { id: 11, goalEl: 3, queue: [0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 1, x: 260, y: 392 }] },
        { id: 12, goalEl: 3, queue: [0,0,0,0,1,1,2,2,1,1,2,2], start: [{ el: 0, x: 150, y: 396 }, { el: 1, x: 370, y: 392 }] },
        { id: 13, goalEl: 3, queue: [0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 2, x: 260, y: 388 }] },
        { id: 14, goalEl: 3, queue: [0,0,1,1,0,0,1,1,2,2,2,2], start: [{ el: 0, x: 110, y: 396 }, { el: 0, x: 410, y: 396 }] },
        { id: 15, goalEl: 3, queue: [0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 1, x: 130, y: 392 }, { el: 1, x: 390, y: 392 }] },
        { id: 16, goalEl: 4, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [] },
        { id: 17, goalEl: 4, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 0, x: 260, y: 396 }] },
        { id: 18, goalEl: 4, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 1, x: 100, y: 392 }, { el: 1, x: 420, y: 392 }] },
        { id: 19, goalEl: 4, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 2, x: 260, y: 388 }] },
        { id: 20, goalEl: 4, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 0, x: 80, y: 396 }, { el: 0, x: 260, y: 396 }, { el: 0, x: 440, y: 396 }] },
        // 21-30: B target, more preloads
        { id: 21, goalEl: 4, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 1, x: 160, y: 392 }, { el: 2, x: 360, y: 388 }] },
        { id: 22, goalEl: 4, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 2, x: 130, y: 388 }, { el: 2, x: 390, y: 388 }] },
        { id: 23, goalEl: 4, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 1, x: 90, y: 392 }, { el: 1, x: 260, y: 392 }, { el: 1, x: 430, y: 392 }] },
        { id: 24, goalEl: 4, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 3, x: 260, y: 384 }] },
        { id: 25, goalEl: 4, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 0, x: 70, y: 396 }, { el: 1, x: 200, y: 392 }, { el: 1, x: 320, y: 392 }, { el: 0, x: 450, y: 396 }] },
        { id: 26, goalEl: 4, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 2, x: 100, y: 388 }, { el: 0, x: 260, y: 396 }, { el: 2, x: 420, y: 388 }] },
        { id: 27, goalEl: 4, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 1, x: 120, y: 392 }, { el: 2, x: 260, y: 388 }, { el: 1, x: 400, y: 392 }] },
        { id: 28, goalEl: 4, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 0, x: 60, y: 396 }, { el: 0, x: 150, y: 396 }, { el: 0, x: 370, y: 396 }, { el: 0, x: 460, y: 396 }] },
        { id: 29, goalEl: 4, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 3, x: 150, y: 384 }, { el: 1, x: 370, y: 392 }] },
        { id: 30, goalEl: 4, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 2, x: 90, y: 388 }, { el: 2, x: 260, y: 388 }, { el: 2, x: 430, y: 388 }] },
        // 31-40: Carbon target introduced
        { id: 31, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [] },
        { id: 32, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 0, x: 120, y: 396 }, { el: 0, x: 400, y: 396 }] },
        { id: 33, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 1, x: 260, y: 392 }] },
        { id: 34, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 1, x: 140, y: 392 }, { el: 1, x: 380, y: 392 }] },
        { id: 35, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 2, x: 260, y: 388 }] },
        { id: 36, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 0, x: 80, y: 396 }, { el: 1, x: 260, y: 392 }, { el: 0, x: 440, y: 396 }] },
        { id: 37, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 2, x: 120, y: 388 }, { el: 2, x: 400, y: 388 }] },
        { id: 38, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 1, x: 100, y: 392 }, { el: 2, x: 260, y: 388 }, { el: 1, x: 420, y: 392 }] },
        { id: 39, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 3, x: 260, y: 384 }] },
        { id: 40, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 0, x: 70, y: 396 }, { el: 0, x: 170, y: 396 }, { el: 0, x: 350, y: 396 }, { el: 0, x: 450, y: 396 }] },
        // 41-50: Carbon with denser starts
        { id: 41, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 2, x: 90, y: 388 }, { el: 1, x: 260, y: 392 }, { el: 2, x: 430, y: 388 }] },
        { id: 42, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 3, x: 140, y: 384 }, { el: 3, x: 380, y: 384 }] },
        { id: 43, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 1, x: 80, y: 392 }, { el: 1, x: 200, y: 392 }, { el: 1, x: 320, y: 392 }, { el: 1, x: 440, y: 392 }] },
        { id: 44, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 2, x: 110, y: 388 }, { el: 2, x: 260, y: 388 }, { el: 2, x: 410, y: 388 }] },
        { id: 45, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 3, x: 260, y: 384 }, { el: 1, x: 120, y: 392 }, { el: 1, x: 400, y: 392 }] },
        { id: 46, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 0, x: 60, y: 396 }, { el: 2, x: 180, y: 388 }, { el: 2, x: 340, y: 388 }, { el: 0, x: 460, y: 396 }] },
        { id: 47, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 4, x: 260, y: 380 }] },
        { id: 48, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 3, x: 100, y: 384 }, { el: 2, x: 260, y: 388 }, { el: 3, x: 420, y: 384 }] },
        { id: 49, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 1, x: 70, y: 392 }, { el: 2, x: 170, y: 388 }, { el: 2, x: 350, y: 388 }, { el: 1, x: 450, y: 392 }] },
        { id: 50, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 2, x: 80, y: 388 }, { el: 3, x: 260, y: 384 }, { el: 2, x: 440, y: 388 }] },
        // 51-60: tighter queues / crowded
        { id: 51, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 1, x: 60, y: 392 }, { el: 1, x: 160, y: 392 }, { el: 1, x: 360, y: 392 }, { el: 1, x: 460, y: 392 }] },
        { id: 52, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 3, x: 120, y: 384 }, { el: 3, x: 260, y: 384 }, { el: 3, x: 400, y: 384 }] },
        { id: 53, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 2, x: 70, y: 388 }, { el: 2, x: 190, y: 388 }, { el: 2, x: 330, y: 388 }, { el: 2, x: 450, y: 388 }] },
        { id: 54, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 4, x: 160, y: 380 }, { el: 2, x: 360, y: 388 }] },
        { id: 55, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 4, x: 260, y: 380 }, { el: 1, x: 100, y: 392 }, { el: 1, x: 420, y: 392 }] },
        { id: 56, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 3, x: 90, y: 384 }, { el: 3, x: 260, y: 384 }, { el: 3, x: 430, y: 384 }] },
        { id: 57, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 2, x: 60, y: 388 }, { el: 3, x: 200, y: 384 }, { el: 3, x: 320, y: 384 }, { el: 2, x: 460, y: 388 }] },
        { id: 58, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 4, x: 140, y: 380 }, { el: 4, x: 380, y: 380 }] },
        { id: 59, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 1, x: 60, y: 392 }, { el: 2, x: 150, y: 388 }, { el: 3, x: 260, y: 384 }, { el: 2, x: 370, y: 388 }, { el: 1, x: 460, y: 392 }] },
        { id: 60, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 3, x: 80, y: 384 }, { el: 4, x: 260, y: 380 }, { el: 3, x: 440, y: 384 }] },
        // 61-70: advanced C
        { id: 61, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 2, x: 60, y: 388 }, { el: 2, x: 150, y: 388 }, { el: 2, x: 370, y: 388 }, { el: 2, x: 460, y: 388 }] },
        { id: 62, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 4, x: 120, y: 380 }, { el: 3, x: 260, y: 384 }, { el: 4, x: 400, y: 380 }] },
        { id: 63, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 3, x: 70, y: 384 }, { el: 3, x: 180, y: 384 }, { el: 3, x: 340, y: 384 }, { el: 3, x: 450, y: 384 }] },
        { id: 64, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 4, x: 100, y: 380 }, { el: 4, x: 260, y: 380 }, { el: 4, x: 420, y: 380 }] },
        { id: 65, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 2, x: 60, y: 388 }, { el: 3, x: 160, y: 384 }, { el: 4, x: 260, y: 380 }, { el: 3, x: 360, y: 384 }, { el: 2, x: 460, y: 388 }] },
        { id: 66, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 1, x: 50, y: 392 }, { el: 2, x: 130, y: 388 }, { el: 3, x: 260, y: 384 }, { el: 2, x: 390, y: 388 }, { el: 1, x: 470, y: 392 }] },
        { id: 67, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 4, x: 80, y: 380 }, { el: 3, x: 200, y: 384 }, { el: 3, x: 320, y: 384 }, { el: 4, x: 440, y: 380 }] },
        { id: 68, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 3, x: 60, y: 384 }, { el: 4, x: 170, y: 380 }, { el: 4, x: 350, y: 380 }, { el: 3, x: 460, y: 384 }] },
        { id: 69, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 2, x: 50, y: 388 }, { el: 2, x: 140, y: 388 }, { el: 3, x: 260, y: 384 }, { el: 2, x: 380, y: 388 }, { el: 2, x: 470, y: 388 }] },
        { id: 70, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 4, x: 110, y: 380 }, { el: 4, x: 260, y: 380 }, { el: 4, x: 410, y: 380 }] },
        // 71-80: hard C
        { id: 71, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 3, x: 60, y: 384 }, { el: 3, x: 150, y: 384 }, { el: 3, x: 370, y: 384 }, { el: 3, x: 460, y: 384 }] },
        { id: 72, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 4, x: 90, y: 380 }, { el: 4, x: 200, y: 380 }, { el: 4, x: 320, y: 380 }, { el: 4, x: 430, y: 380 }] },
        { id: 73, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 2, x: 50, y: 388 }, { el: 3, x: 140, y: 384 }, { el: 4, x: 260, y: 380 }, { el: 3, x: 380, y: 384 }, { el: 2, x: 470, y: 388 }] },
        { id: 74, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 3, x: 70, y: 384 }, { el: 4, x: 170, y: 380 }, { el: 3, x: 260, y: 384 }, { el: 4, x: 350, y: 380 }, { el: 3, x: 450, y: 384 }] },
        { id: 75, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 4, x: 70, y: 380 }, { el: 4, x: 170, y: 380 }, { el: 4, x: 350, y: 380 }, { el: 4, x: 450, y: 380 }] },
        { id: 76, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 2, x: 60, y: 388 }, { el: 2, x: 140, y: 388 }, { el: 3, x: 260, y: 384 }, { el: 2, x: 380, y: 388 }, { el: 2, x: 460, y: 388 }] },
        { id: 77, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 3, x: 50, y: 384 }, { el: 3, x: 140, y: 384 }, { el: 4, x: 260, y: 380 }, { el: 3, x: 380, y: 384 }, { el: 3, x: 470, y: 384 }] },
        { id: 78, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 4, x: 60, y: 380 }, { el: 3, x: 160, y: 384 }, { el: 3, x: 360, y: 384 }, { el: 4, x: 460, y: 380 }] },
        { id: 79, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 4, x: 80, y: 380 }, { el: 4, x: 180, y: 380 }, { el: 3, x: 320, y: 384 }, { el: 4, x: 440, y: 380 }] },
        { id: 80, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 3, x: 60, y: 384 }, { el: 4, x: 150, y: 380 }, { el: 4, x: 370, y: 380 }, { el: 3, x: 460, y: 384 }] },
        // 81-90: very hard C
        { id: 81, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 4, x: 60, y: 380 }, { el: 4, x: 150, y: 380 }, { el: 4, x: 370, y: 380 }, { el: 4, x: 460, y: 380 }] },
        { id: 82, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 3, x: 50, y: 384 }, { el: 4, x: 140, y: 380 }, { el: 4, x: 380, y: 380 }, { el: 3, x: 470, y: 384 }] },
        { id: 83, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 4, x: 70, y: 380 }, { el: 3, x: 170, y: 384 }, { el: 4, x: 260, y: 380 }, { el: 3, x: 350, y: 384 }, { el: 4, x: 450, y: 380 }] },
        { id: 84, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 2, x: 50, y: 388 }, { el: 3, x: 130, y: 384 }, { el: 3, x: 260, y: 384 }, { el: 3, x: 390, y: 384 }, { el: 2, x: 470, y: 388 }] },
        { id: 85, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 4, x: 60, y: 380 }, { el: 4, x: 160, y: 380 }, { el: 3, x: 260, y: 384 }, { el: 4, x: 360, y: 380 }, { el: 4, x: 460, y: 380 }] },
        { id: 86, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 3, x: 50, y: 384 }, { el: 3, x: 130, y: 384 }, { el: 4, x: 260, y: 380 }, { el: 3, x: 390, y: 384 }, { el: 3, x: 470, y: 384 }] },
        { id: 87, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 4, x: 70, y: 380 }, { el: 4, x: 160, y: 380 }, { el: 4, x: 360, y: 380 }, { el: 4, x: 450, y: 380 }] },
        { id: 88, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 3, x: 60, y: 384 }, { el: 4, x: 140, y: 380 }, { el: 4, x: 260, y: 380 }, { el: 4, x: 380, y: 380 }, { el: 3, x: 460, y: 384 }] },
        { id: 89, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 4, x: 60, y: 380 }, { el: 4, x: 140, y: 380 }, { el: 4, x: 380, y: 380 }, { el: 4, x: 460, y: 380 }] },
        { id: 90, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 3, x: 50, y: 384 }, { el: 4, x: 130, y: 380 }, { el: 3, x: 260, y: 384 }, { el: 4, x: 390, y: 380 }, { el: 3, x: 470, y: 384 }] },
        // 91-100: milestone C
        { id: 91, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 4, x: 50, y: 380 }, { el: 4, x: 130, y: 380 }, { el: 4, x: 390, y: 380 }, { el: 4, x: 470, y: 380 }] },
        { id: 92, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 3, x: 50, y: 384 }, { el: 4, x: 130, y: 380 }, { el: 4, x: 260, y: 380 }, { el: 4, x: 390, y: 380 }, { el: 3, x: 470, y: 384 }] },
        { id: 93, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 4, x: 60, y: 380 }, { el: 4, x: 140, y: 380 }, { el: 4, x: 260, y: 380 }, { el: 4, x: 380, y: 380 }, { el: 4, x: 460, y: 380 }] },
        { id: 94, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 2, x: 50, y: 388 }, { el: 3, x: 120, y: 384 }, { el: 4, x: 200, y: 380 }, { el: 4, x: 320, y: 380 }, { el: 3, x: 400, y: 384 }, { el: 2, x: 470, y: 388 }] },
        { id: 95, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 4, x: 50, y: 380 }, { el: 4, x: 130, y: 380 }, { el: 3, x: 260, y: 384 }, { el: 4, x: 390, y: 380 }, { el: 4, x: 470, y: 380 }] },
        { id: 96, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 4, x: 60, y: 380 }, { el: 3, x: 140, y: 384 }, { el: 4, x: 220, y: 380 }, { el: 4, x: 300, y: 380 }, { el: 3, x: 380, y: 384 }, { el: 4, x: 460, y: 380 }] },
        { id: 97, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 3, x: 50, y: 384 }, { el: 4, x: 120, y: 380 }, { el: 4, x: 200, y: 380 }, { el: 4, x: 320, y: 380 }, { el: 4, x: 400, y: 380 }, { el: 3, x: 470, y: 384 }] },
        { id: 98, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 4, x: 50, y: 380 }, { el: 4, x: 120, y: 380 }, { el: 4, x: 200, y: 380 }, { el: 4, x: 320, y: 380 }, { el: 4, x: 400, y: 380 }, { el: 4, x: 470, y: 380 }] },
        { id: 99, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 3, x: 40, y: 384 }, { el: 4, x: 110, y: 380 }, { el: 4, x: 190, y: 380 }, { el: 4, x: 330, y: 380 }, { el: 4, x: 410, y: 380 }, { el: 3, x: 480, y: 384 }] },
        { id: 100, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 4, x: 50, y: 380 }, { el: 4, x: 120, y: 380 }, { el: 4, x: 190, y: 380 }, { el: 3, x: 260, y: 384 }, { el: 4, x: 330, y: 380 }, { el: 4, x: 400, y: 380 }, { el: 4, x: 470, y: 380 }] },
    ];

    function getLevelConfig(n) {
        if (n <= CAMPAIGN_LEVELS) return LEVELS[n - 1];
        return generateLevel(n);
    }

    function generateLevel(n) {
        const seed = (n * 2654435761) >>> 0;
        const rng = mulberry32(seed);
        const tier = Math.min(5, 3 + Math.floor((n - 101) / 30)); // 3..5
        const goalEl = tier === 3 ? (rng() < 0.5 ? 4 : 5) : 5;
        // queue: default pair cycle, occasionally add an extra pair for variety
        const queue = SEQ.slice();
        if (rng() < 0.3) queue.push(0, 0);
        if (rng() < 0.2) queue.push(1, 1);
        // preplaced start atoms: 0-5 atoms, placed on floor with spacing
        const count = Math.min(5, Math.floor(rng() * 4) + (n > 130 ? 1 : 0));
        const start = [];
        const usedX = [];
        for (let i = 0; i < count; i++) {
            const el = Math.min(4, 1 + Math.floor(rng() * 4));
            const r = ELEMENTS[el].radius;
            let x = 60 + Math.floor(rng() * (W - 120));
            let tries = 0;
            while (tries < 30 && usedX.some((ux) => Math.abs(ux.x - x) < ux.r + r + 6)) {
                x = 60 + Math.floor(rng() * (W - 120));
                tries++;
            }
            usedX.push({ x, r });
            start.push({ el, x, y: FLOOR - r });
        }
        return { id: n, goalEl, queue, start, endless: true };
    }

    function loadProgress() {
        try {
            const raw = localStorage.getItem(PROGRESS_KEY);
            if (!raw) return { unlocked: 1 };
            const parsed = JSON.parse(raw);
            const unlocked = Math.max(1, Math.min(CAMPAIGN_LEVELS + 9999, parseInt(parsed.unlocked, 10) || 1));
            return { unlocked };
        } catch (_) { return { unlocked: 1 }; }
    }
    function saveProgress(p) {
        try { localStorage.setItem(PROGRESS_KEY, JSON.stringify({ unlocked: Math.max(1, p.unlocked | 0) })); } catch (_) {}
    }
    function resetOldProgress() {
        try { for (const k of OLD_KEYS) localStorage.removeItem(k); } catch (_) {}
    }

    const clampAim = (x, r) => Math.max(L + r + 2, Math.min(R - r - 2, x));

    function clampWall(a) {
        const r = ELEMENTS[a.el].radius;
        if (a.x < L + r) { a.x = L + r; if (a.vx < 0) a.vx = -a.vx * REST_W; }
        if (a.x > R - r) { a.x = R - r; if (a.vx > 0) a.vx = -a.vx * REST_W; }
        if (a.y > FLOOR - r) { a.y = FLOOR - r; if (a.vy > 0) a.vy = -a.vy * REST_W; a.vx *= 0.94; }
        if (a.y < r + 2) { a.y = r + 2; if (a.vy < 0) a.vy = -a.vy * REST_W; }
    }

    /* Deterministic advance (no DOM, no random). Same-element pairs older than
       AGE_GATE skip collision so they can sink into each other and merge. */
    function stepPhysics(atoms, dt, grav) {
        for (let i = 0; i < atoms.length; i++) {
            const a = atoms[i];
            a.vy += grav * dt;
            a.x += a.vx * dt;
            a.y += a.vy * dt;
            a.age += dt;
        }
        for (let it = 0; it < ITER; it++) {
            for (let i = 0; i < atoms.length; i++) {
                for (let j = i + 1; j < atoms.length; j++) {
                    const a = atoms[i], b = atoms[j];
                    if (a.el === b.el && a.age > AGE_GATE && b.age > AGE_GATE) continue;
                    const ra = ELEMENTS[a.el].radius, rb = ELEMENTS[b.el].radius;
                    const min = ra + rb;
                    let dx = b.x - a.x, dy = b.y - a.y;
                    let d2 = dx * dx + dy * dy;
                    if (d2 === 0) { dx = 0.01; dy = 0.01; d2 = 0.0002; }
                    if (d2 >= min * min) continue;
                    const d = Math.sqrt(d2);
                    const nx = dx / d, ny = dy / d;
                    const overlap = min - d;
                    const ma = ra * ra, mb = rb * rb, tot = ma + mb;
                    a.x -= nx * overlap * (mb / tot);
                    a.y -= ny * overlap * (mb / tot);
                    b.x += nx * overlap * (ma / tot);
                    b.y += ny * overlap * (ma / tot);
                    if (it === 0) {
                        const rvn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
                        if (rvn < 0) {
                            const imp = (-(1 + REST_P) * rvn) / (1 / ma + 1 / mb);
                            a.vx -= (imp * nx) / ma;
                            a.vy -= (imp * ny) / ma;
                            b.vx += (imp * nx) / mb;
                            b.vy += (imp * ny) / mb;
                        }
                    }
                }
            }
            for (let i = 0; i < atoms.length; i++) clampWall(atoms[i]);
        }
        return atoms;
    }

    /* ---------- shell (minimalist, no tutorial, no virtual d-pad) ---------- */  const kitUI = createGameShell(root, {
    prefix: "am",
    boardClass: "game-panel",
    category: context.category || META.category,
    hud: { },
    info: [
    { raw: "<span class=\"game-status gui-chip\"><i class=\"game-status-dot\"></i><span data-status=\"\" aria-live=\"polite\">Ready</span></span>" },
    { raw: "<span class=\"gui-chip\"><em>Level</em><b data-level=\"\">1</b></span>" },
    { raw: "<span class=\"gui-chip\"><em>Goal</em><b data-goal=\"\">He</b></span>" },
    { raw: "<div class=\"am-meta gui-chip\">\r\n      <div class=\"am-player\" data-player=\"0\">\r\n        <span class=\"am-pdot\"></span><span class=\"am-pseat\">You</span>\r\n        <span class=\"am-pname\" data-pname=\"\">-</span>\r\n        <span class=\"am-pscore\" data-pscore=\"\">0</span>\r\n        <span class=\"am-pbest\" data-pbest=\"\">-</span>\r\n      </div>\r\n      <div class=\"am-queue\">\r\n        <span class=\"am-q\"><em>Drop</em><b data-q-cur=\"\">H</b></span>\r\n        <span class=\"am-q\"><em>Next</em><b data-q-next=\"\">H</b></span>\r\n      </div>\r\n    </div>" },
    { raw: "<div class=\"am-tiers gui-chip\" data-tiers=\"\" aria-label=\"Periodic tiers\"></div>" }
    ],
    controls: [],
    board: {
      type: "builder",
      build(board, { mk }) {
        board.insertAdjacentHTML("beforeend", "<svg class=\"am-svg\" viewBox=\"0 0 520 420\" role=\"img\" aria-label=\"Atom Merge arena\">\r\n      <rect class=\"am-arena\" x=\"10\" y=\"1\" width=\"500\" height=\"409\" rx=\"8\"></rect>\r\n      <line class=\"am-danger\" x1=\"10\" y1=\"88\" x2=\"510\" y2=\"88\"></line>\r\n      <line class=\"am-guide\" data-guide=\"\" x1=\"260\" y1=\"60\" x2=\"260\" y2=\"408\" opacity=\"0\"></line>\r\n      <g data-atoms=\"\"></g>\r\n      <g data-drop=\"\" opacity=\"0\">\r\n        <circle class=\"am-skin\" data-drop-cir=\"\" r=\"14\" fill=\"#f2a0a0\"></circle>\r\n        <text class=\"am-sym\" data-drop-txt=\"\" dy=\".34em\" text-anchor=\"middle\" font-size=\"14\">H</text>\r\n      </g>\r\n    </svg>");
      },
    },
    overlays: {
      help: {
        title: "How to play",
        closeLabel: "Close", closeAction: "help-close",
        sections: [
      { title: "Goal", items: ["Merge matching atoms: H → He → Li → Be → B → C.","Reach the level goal element to clear the level; letting atoms rest above the red line loses.","100 handcrafted campaign levels, then endless 101+ generated levels."], paragraphs: [] },
      { title: "Controls", items: ["Move the pointer or drag to aim, release/click to drop.","← / → aim · Space or Enter drop.","C cheats · P pause · R restart · H help."], paragraphs: [] }
        ],
        note: "Press H to reopen this guide",
        primary: "Got it", primaryAction: "help-close",
      },
      cheat: {
        title: "Cheats",
        closeLabel: "Close", closeAction: "cheat-close",
        toggles: [
      { key: "cheat-toggle", value: "lowGrav", label: "Low gravity" },
      { key: "cheat-toggle", value: "shield", label: "Overflow shield" }
        ],
        cardActions: [
      { key: "cheat-act", value: "clearTop", label: "Clear above line" },
      { key: "cheat-act", value: "clearArena", label: "Clear arena" },
      { key: "cheat-act", value: "win", label: "Win now" }
        ],
      },
      pause: {
        title: "Paused",
        primary: "Resume", primaryAction: "resume",
      },
    result: {
      title: "<span data-result-title></span>",
      body: "<p data-result-sub=\"\"></p><p data-result-level=\"\" style=\"margin:0 0 12px;font-weight:700\"></p><div style=\"display:flex;gap:8px;justify-content:center;flex-wrap:wrap\"><button class=\"game-action-button\" type=\"button\" data-next=\"\">Next level</button><button class=\"game-action-button\" type=\"button\" data-restart=\"\">Restart level</button></div>",
    }
    },
  });

  if (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) kitUI.app.classList.add("touch");
  (() => { const c = root.querySelector('[data-ov="cheat"] .gui-body'); if (c && !root.querySelector('[data-cheat-els]')) c.insertAdjacentHTML('afterbegin', '<div data-cheat-els></div>'); })();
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
  root.querySelectorAll(".gui-hud .gui-btn-label").forEach((s) => s.classList.add("am-hlbl"));
  root.querySelector('[data-ov="result"]')?.setAttribute("data-result", "");


    /* ---------- refs ---------- */
    const $ = (s, r) => (r || root).querySelector(s);
    const NS = "http://www.w3.org/2000/svg";
    const mk = (tag, attrs, parent) => {
        const el = document.createElementNS(NS, tag);
        for (const k in attrs) el.setAttribute(k, attrs[k]);
        if (parent) parent.appendChild(el);
        return el;
    };
    const svg = $(".am-svg");
    const gAtoms = $("[data-atoms]");
    const guide = $("[data-guide]");
    const dropG = $("[data-drop]");
    const dropCir = $("[data-drop-cir]");
    const dropTxt = $("[data-drop-txt]");
    const statusEl = $("[data-status]");
    const qCur = $("[data-q-cur]");
    const qNext = $("[data-q-next]");
    const resultEl = $("[data-result]");
    const resultTitle = $("[data-result-title]");
    const resultSub = $("[data-result-sub]");
    const resultLevelEl = $("[data-result-level]");
    const levelEl = $("[data-level]");
    const goalElDom = $("[data-goal]");
    const cheatOverlay = $('[data-ov="cheat"]');
    const ovHelp = $('[data-ov="help"]'), ovPause = $('[data-ov="pause"]');
    const pauseBtn = $("[data-pause-btn]");
    const pBox = $('[data-player="0"]');
    const pName = $("[data-pname]", pBox);
    const pScore = $("[data-pscore]", pBox);
    const pBest = $("[data-pbest]", pBox);

    /* periodic tier list: H > He > Li > Be > B > C */
    const tiersEl = $("[data-tiers]");
    tiersEl.innerHTML = ELEMENTS.map(
        (e, i) =>
            '<span class="am-tier" data-tier="' + i + '"><b>' + e.symbol + "</b><i>+" + e.score + "</i></span>"
    ).join('<span class="am-sep">&#8594;</span>');
    const tierEls = Array.from(tiersEl.querySelectorAll("[data-tier]"));

    const cheatElsBox = $("[data-cheat-els]");
    cheatElsBox.innerHTML = ELEMENTS.map(
        (e, i) =>
            '<button class="am-elbtn" type="button" data-cheat-el="' + i + '" style="--c:' + e.color + '">' + e.symbol + "</button>"
    ).join("");
    const cheatElBtns = Array.from(cheatElsBox.querySelectorAll("[data-cheat-el]"));
    const togGrav = $('[data-cheat-toggle="lowGrav"]');
    const togShield = $('[data-cheat-toggle="shield"]');

    /* ---------- local (non-synced) UI state ---------- */
    let aimX = W / 2;
    let shownEl = -1;
    let cheatOpen = false;
    let helpOpen = false, paused = false;
    let seenHelp = true;
    try { seenHelp = localStorage.getItem("atomMergeHelpSeen") === "1"; } catch (err) { seenHelp = true; }
    if (!seenHelp) {
        helpOpen = true;
        try { localStorage.setItem("atomMergeHelpSeen", "1"); } catch (err) { /* storage blocked */ }
    }
    let pointerAiming = false;
    let rafId = 0;
    let lastT = 0;
    const atomEls = new Map(); // atom id -> svg group

    resetOldProgress();
    let campaignProgress = loadProgress();
    saveProgress(campaignProgress);

    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatOpen = false;
        render();
    }
    function togglePause(on) {
        paused = typeof on === "boolean" ? on : !paused;
        if (paused) { cheatOpen = false; pointerAiming = false; }
        render();
    }

    const currentQueue = () => (state && state.queue ? state.queue : SEQ);
    const currentEl = () => (state.override !== null ? state.override : currentQueue()[state.seq % currentQueue().length]);
    const canDrop = () => !!state && state.phase === "playing" && !state.resolving;

    /* ---------- rendering ---------- */
    const fsFor = (el) => Math.max(10, Math.round(el.radius * (el.symbol.length > 1 ? 0.82 : 0.98)));

    function renderDropper() {
        if (!state || state.phase !== "playing") {
            dropG.setAttribute("opacity", "0");
            guide.setAttribute("opacity", "0");
            return;
        }
        const cur = currentEl();
        const el = ELEMENTS[cur];
        const mine = canDrop();
        const x = mine ? clampAim(aimX, el.radius) : W / 2;
        if (mine) aimX = x;
        guide.setAttribute("x1", x);
        guide.setAttribute("x2", x);
        guide.setAttribute("y1", DROP_Y + el.radius + 4);
        guide.setAttribute("opacity", mine ? "1" : "0");
        dropG.setAttribute("transform", "translate(" + x + " " + DROP_Y + ")");
        dropG.setAttribute("opacity", state.resolving ? "0.25" : mine ? "1" : "0.4");
        if (shownEl !== cur) {
            shownEl = cur;
            dropCir.setAttribute("r", el.radius);
            dropCir.setAttribute("fill", el.color);
            dropTxt.setAttribute("font-size", fsFor(el));
            dropTxt.textContent = el.symbol;
        }
    }

    function renderAtoms() {
        const alive = new Set();
        const list = state ? state.atoms : [];
        for (let i = 0; i < list.length; i++) {
            const a = list[i];
            alive.add(a.id);
            let g = atomEls.get(a.id);
            if (g && Number(g.dataset.el) !== a.el) { g.remove(); atomEls.delete(a.id); g = null; }
            if (!g) {
                g = mk("g", {}, gAtoms);
                g.dataset.el = a.el;
                const inner = mk("g", { class: a.pop ? "am-pop" : "" }, g);
                const el = ELEMENTS[a.el];
                mk("circle", { r: el.radius, fill: el.color, class: "am-skin" }, inner);
                const t = mk("text", { dy: ".34em", "font-size": fsFor(el), "text-anchor": "middle", class: "am-sym" }, inner);
                t.textContent = el.symbol;
                a.pop = false;
                atomEls.set(a.id, g);
            }
            g.setAttribute("transform", "translate(" + a.x + " " + a.y + ")");
            g.classList.toggle("am-warn", (a.aboveT || 0) > 0.05);
        }
        atomEls.forEach((g, id) => {
            if (!alive.has(id)) { g.remove(); atomEls.delete(id); }
        });
    }

    function render() {
        ovHelp.hidden = !helpOpen;
        ovPause.hidden = !paused || helpOpen;
        if (pauseBtn) {
            const want = paused ? "play" : "pause";
            if (pauseBtn.dataset.iconState !== want) {
                pauseBtn.dataset.iconState = want;
                const ico = pauseBtn.querySelector("svg");
                if (ico) ico.outerHTML = iconSVG(want, { size: 14 });
                const label = pauseBtn.querySelector(".am-hlbl");
                if (label) label.textContent = paused ? "Resume" : "Pause";
            }
        }
        const st = state;
        const mine = canDrop() && !paused && !helpOpen;
        svg.classList.toggle("is-mine", mine);

        /* status */
        let status = "Ready";
        if (st) {
            if (st.phase === "over") status = st.won ? "You win" : "Game over";
            else if (st.resolving) status = "Resolving";
            else status = "Your turn";
        }
        statusEl.textContent = status;

        /* player */
        pName.textContent = st ? st.name : playerName || "Player";
        pScore.textContent = st ? st.score : 0;
        const b = st ? st.best : -1;
        pBest.textContent = b >= 0 ? ELEMENTS[b].symbol : "-";
        pBest.style.background = b >= 0 ? ELEMENTS[b].color : "";
        pBest.style.color = b >= 0 ? "#20263b" : "";
        pBox.classList.toggle("is-active", !!st && st.phase === "playing");

        /* level / goal / queue */
        const cur = st ? currentEl() : 0;
        const q = st ? st.queue : SEQ;
        const nxt = q[(st ? st.seq + 1 : 1) % q.length];
        if (levelEl) levelEl.textContent = st ? (st.endless ? `${st.level}+` : `${st.level}/${CAMPAIGN_LEVELS}`) : "1";
        if (goalElDom) {
            const ge = st ? st.goalEl : 1;
            goalElDom.textContent = ELEMENTS[ge].symbol;
            goalElDom.style.color = ELEMENTS[ge].ink;
        }
        qCur.textContent = ELEMENTS[cur].symbol;
        qCur.style.color = ELEMENTS[cur].ink;
        qNext.textContent = ELEMENTS[nxt].symbol;
        qNext.style.color = ELEMENTS[nxt].ink;

        /* tier list */
        const maxBest = st ? st.best : -1;
        for (let i = 0; i < tierEls.length; i++) {
            const reached = i <= maxBest;
            tierEls[i].classList.toggle("is-reached", reached);
            tierEls[i].classList.toggle("is-current", !!st && st.phase === "playing" && i === cur);
            tierEls[i].classList.toggle("is-goal", !!st && i === st.goalEl);
            tierEls[i].querySelector("b").style.color = reached || (!!st && i === st.goalEl) ? ELEMENTS[i].ink : "";
        }

        renderDropper();
        renderAtoms();
        if (paused || helpOpen) {
            dropG.setAttribute("opacity", "0");
            guide.setAttribute("opacity", "0");
        }

        /* result overlay */
        const over = !!st && st.phase === "over";
        resultEl.hidden = !over || helpOpen || paused;
        if (over) {
            const goalSym = ELEMENTS[st.goalEl].symbol;
            resultTitle.textContent = st.won ? "Level cleared!" : "Game over";
            resultSub.textContent = st.won
                ? `Reached ${goalSym} - Score ${st.score}`
                : `Arena overflowed before ${goalSym} - Score ${st.score}`;
            if (resultLevelEl) {
                const nextN = st.level + 1;
                resultLevelEl.textContent = st.won
                    ? (nextN > CAMPAIGN_LEVELS ? `Level ${st.level} cleared! Endless mode from ${nextN}.` : `Level ${st.level} cleared! Next: ${nextN}.`)
                    : `Level ${st.level}${st.endless ? " (Endless)" : `/${CAMPAIGN_LEVELS}`}`;
            }
            const nextBtn = root.querySelector("[data-next]");
            if (nextBtn) {
                nextBtn.hidden = !st.won;
                nextBtn.textContent = st.level >= CAMPAIGN_LEVELS ? "Next endless" : "Next level";
            }
        }

        /* cheat overlay */
        cheatOverlay.hidden = !cheatOpen || helpOpen || paused;
        if (cheatOpen && st) {
            cheatElBtns.forEach((b, i) => b.classList.toggle("is-on", st.override === i));
            const setToggle = (btn, on) => {
                btn.classList.toggle("on", on);
                const em = btn.querySelector("em");
                if (em) em.textContent = on ? "ON" : "OFF";
            };
            setToggle(togGrav, !!st.lowGrav);
            setToggle(togShield, !!st.shield);
        }
    }

    /* ---------- game flow ---------- */
    function publish() {
        render();
    }

    function loadLevel(n) {
        const levelNum = Math.max(1, n | 0);
        const cfg = getLevelConfig(levelNum);
        const atoms = [];
        let uid = 0;
        for (let i = 0; i < (cfg.start || []).length; i++) {
            const s = cfg.start[i];
            const el = Math.max(0, Math.min(ELEMENTS.length - 1, s.el | 0));
            const r = ELEMENTS[el].radius;
            atoms.push({
                id: ++uid, el,
                x: clampAim(Number(s.x) || W / 2, r),
                y: Math.max(r + 2, Math.min(FLOOR - r, Number(s.y) || (FLOOR - r))),
                vx: 0, vy: 0, age: 1, aboveT: 0, pop: false,
            });
        }
        state = {
            phase: "playing",
            level: levelNum,
            goalEl: Math.max(1, Math.min(ELEMENTS.length - 1, cfg.goalEl | 0)),
            queue: (cfg.queue && cfg.queue.length ? cfg.queue : SEQ).slice(),
            endless: !!cfg.endless,
            atoms,
            seq: 0, uid,
            name: playerName || "Player",
            score: 0, best: -1,
            resolving: false,
            resolveT: 0, stableT: 0, pendingAt: 0,
            pendingWin: false, pendingLose: false,
            won: false, reason: "",
            override: null, lowGrav: false, shield: false,
        };
        aimX = W / 2;
        shownEl = -1;
        cheatOpen = false;
        // if start atoms already satisfy goal (shouldn't happen), keep playing
        publish();
    }

    function newGame() { loadLevel(state ? state.level : campaignProgress.unlocked); }

    function doDrop(x) {
        const cur = currentEl();
        const el = ELEMENTS[cur];
        state.atoms.push({
            id: ++state.uid, el: cur,
            x: clampAim(x, el.radius), y: DROP_Y,
            vx: 0, vy: 60, age: 0, aboveT: 0, pop: false,
        });
        state.override = null;
        state.seq++;
        if (cur > state.best) state.best = cur;
        state.resolving = true;
        state.resolveT = 0;
        state.stableT = 0;
        state.pendingAt = 0;
        state.pendingWin = false;
        state.pendingLose = false;
        publish();
    }

    function mergePass() {
        const atoms = state.atoms;
        const dead = new Set();
        const spawned = [];
        for (let i = 0; i < atoms.length; i++) {
            const a = atoms[i];
            if (dead.has(a.id)) continue;
            for (let j = i + 1; j < atoms.length; j++) {
                const b = atoms[j];
                if (dead.has(b.id) || b.el !== a.el) continue;
                if (a.age <= AGE_GATE || b.age <= AGE_GATE) continue;
                const r = ELEMENTS[a.el].radius;
                const dx = b.x - a.x, dy = b.y - a.y;
                const need = r * 2 * 0.85;
                if (dx * dx + dy * dy > need * need) continue;
                dead.add(a.id);
                dead.add(b.id);
                if (a.el >= ELEMENTS.length - 1) {
                    state.score += 150; // two Carbon annihilate for a big bonus
                } else {
                    const ni = a.el + 1;
                    state.score += ELEMENTS[ni].score;
                    if (ni > state.best) state.best = ni;
                    if (!state.pendingWin && ni >= state.goalEl) {
                        state.pendingWin = true;
                        state.pendingAt = state.resolveT;
                    }
                    spawned.push({
                        id: ++state.uid, el: ni,
                        x: (a.x + b.x) / 2, y: (a.y + b.y) / 2,
                        vx: (a.vx + b.vx) * 0.25, vy: (a.vy + b.vy) * 0.25,
                        age: 0, aboveT: 0, pop: true,
                    });
                }
                break;
            }
        }
        if (dead.size) state.atoms = atoms.filter((a) => !dead.has(a.id)).concat(spawned);
    }

    function dangerPass(dt) {
        for (let i = 0; i < state.atoms.length; i++) {
            const a = state.atoms[i];
            const sp2 = a.vx * a.vx + a.vy * a.vy;
            if (!state.shield && a.age > 0.5 && sp2 < SETTLE_V * SETTLE_V && a.y < DANGER_Y) {
                a.aboveT += dt;
                if (a.aboveT > DANGER_T && !state.pendingLose) state.pendingLose = true;
            } else {
                a.aboveT = 0;
            }
        }
    }

    function finishTurn() {
        state.resolving = false;
        if (state.pendingWin) {
            state.phase = "over";
            state.won = true;
            state.reason = "goal";
            const nextUnlock = Math.max(campaignProgress.unlocked, state.level + 1);
            if (nextUnlock !== campaignProgress.unlocked) {
                campaignProgress = { unlocked: nextUnlock };
                saveProgress(campaignProgress);
            }
        } else if (state.pendingLose) {
            state.phase = "over";
            state.won = false;
            state.reason = "overflow";
        }
        publish();
    }

    function simulate(dt) {
        const grav = GRAV * (state.lowGrav ? 0.35 : 1);
        for (let s = 0; s < SUBSTEPS; s++) stepPhysics(state.atoms, dt / SUBSTEPS, grav);
        mergePass();
        dangerPass(dt);
        state.resolveT += dt;
        const settled = state.atoms.every(
            (a) => a.age > 0.35 && a.vx * a.vx + a.vy * a.vy < SETTLE_V * SETTLE_V
        );
        state.stableT = settled ? state.stableT + dt : 0;
        const winShown = state.pendingWin && state.resolveT - state.pendingAt > 0.7;
        if (winShown || state.pendingLose || state.stableT > 0.3 || state.resolveT > 6) finishTurn();
    }

    /* ---------- cheats (single player only) ---------- */
    function applyCheat(action) {
        if (!state) return;
        switch (action.cheat) {
            case "setEl":
                if (state.phase === "playing" && Number.isInteger(action.value) &&
                    action.value >= 0 && action.value < ELEMENTS.length) state.override = action.value;
                break;
            case "toggle":
                if (action.value === "lowGrav" || action.value === "shield") state[action.value] = !state[action.value];
                break;
            case "clearTop":
                state.atoms = state.atoms.filter((a) => a.y - ELEMENTS[a.el].radius >= DANGER_Y);
                break;
            case "clearArena":
                state.atoms = [];
                break;
            case "win":
                if (state.phase === "playing") {
                    state.phase = "over";
                    state.resolving = false;
                    state.won = true;
                    state.reason = "goal";
                    const nextUnlock = Math.max(campaignProgress.unlocked, state.level + 1);
                    if (nextUnlock !== campaignProgress.unlocked) {
                        campaignProgress = { unlocked: nextUnlock };
                        saveProgress(campaignProgress);
                    }
                }
                break;
            default:
                return;
        }
        publish();
    }

    /* ---------- actions ---------- */
    function applyAction(action) {
        if (!state || !action || typeof action.type !== "string") return;
        switch (action.type) {
            case "drop": {
                if (state.phase !== "playing" || state.resolving) return;
                const x = Number(action.x);
                if (!Number.isFinite(x)) return;
                doDrop(x);
                break;
            }
            case "next":
                loadLevel((state ? state.level : 1) + 1);
                helpOpen = false; paused = false;
                render();
                break;
            case "restart":
                newGame();
                helpOpen = false; paused = false;
                render();
                break;
            case "cheat":
                applyCheat(action);
                break;
        }
    }

    /* ---------- input: mouse + keyboard + touch, no virtual buttons ---------- */
    function svgX(e) {
        const rect = svg.getBoundingClientRect();
        const scale = Math.min(rect.width / W, rect.height / 420) || 1;
        const offX = (rect.width - W * scale) / 2;
        return (e.clientX - rect.left - offX) / scale;
    }
    const onPointerMove = (e) => { if (canDrop() && !cheatOpen && !paused && !helpOpen) aimX = svgX(e); };
    const onPointerDown = (e) => {
        if (!canDrop() || cheatOpen || paused || helpOpen) return;
        pointerAiming = true;
        aimX = svgX(e);
        if (svg.setPointerCapture) { try { svg.setPointerCapture(e.pointerId); } catch (err) { /* noop */ } }
    };
    const onPointerUp = (e) => {
        if (!pointerAiming) return;
        pointerAiming = false;
        if (!canDrop() || cheatOpen || paused || helpOpen) return;
        aimX = svgX(e);
        applyAction({ type: "drop", x: aimX });
    };
    const onPointerCancel = () => { pointerAiming = false; };
    const onCtx = (e) => e.preventDefault();

    svg.addEventListener("pointermove", onPointerMove);
    svg.addEventListener("pointerdown", onPointerDown);
    svg.addEventListener("pointerup", onPointerUp);
    svg.addEventListener("pointercancel", onPointerCancel);
    svg.addEventListener("contextmenu", onCtx);

    const onKey = (e) => {
        if (!root.isConnected || !state) return;
        const t = e.target;
        const tag = t && t.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (t && t.isContentEditable)) return;
        if (tag === "BUTTON" && (e.key === " " || e.key === "Enter")) return; // let native click work
        if (helpOpen) {
            if (e.key === "Escape" || e.key === "h" || e.key === "H" || e.key === "Enter" || e.key === " ") toggleHelp(false);
            return;
        }
        if (paused) {
            if (e.key === "p" || e.key === "P" || e.key === "Escape" || e.key === "Enter" || e.key === " ") togglePause(false);
            return;
        }
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
            if (!canDrop() || cheatOpen) return;
            e.preventDefault();
            aimX += e.key === "ArrowLeft" ? -16 : 16;
        } else if (e.key === " " || e.key === "Enter") {
            if (!canDrop() || cheatOpen) return;
            e.preventDefault();
            applyAction({ type: "drop", x: aimX });
        } else if (e.key === "h" || e.key === "H") {
            toggleHelp();
        } else if (e.key === "p" || e.key === "P") {
            togglePause();
        } else if (e.key === "c" || e.key === "C") {
            cheatOpen = !cheatOpen;
            render();
        } else if (e.key === "r" || e.key === "R") {
            applyAction({ type: "restart" });
        } else if (e.key === "Escape") {
            if (cheatOpen) { cheatOpen = false; render(); }
        }
    };
    document.addEventListener("keydown", onKey);

    function handleClick(event) {
        const t = event.target;
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-resume]")) { togglePause(false); return; }
        if (t.closest("[data-pause-btn]")) { togglePause(); return; }
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-next]")) { applyAction({ type: "next" }); return; }
        if (t.closest("[data-restart]")) { applyAction({ type: "restart" }); return; }
        if (t.closest("[data-cheat-open]")) { cheatOpen = true; render(); return; }
        if (t.closest("[data-cheat-close]")) { cheatOpen = false; render(); return; }
        const elBtn = t.closest("[data-cheat-el]");
        if (elBtn) { applyAction({ type: "cheat", cheat: "setEl", value: Number(elBtn.dataset.cheatEl) }); return; }
        const tog = t.closest("[data-cheat-toggle]");
        if (tog) { applyAction({ type: "cheat", cheat: "toggle", value: tog.dataset.cheatToggle }); return; }
        const act = t.closest("[data-cheat-act]");
        if (act) { applyAction({ type: "cheat", cheat: act.dataset.cheatAct }); return; }
    }
    root.addEventListener("click", handleClick);

    /* ---------- main loop ---------- */
    function tick(t) {
        rafId = requestAnimationFrame(tick);
        let dt = (t - lastT) / 1000;
        lastT = t;
        if (!(dt > 0)) dt = 0.016;
        if (dt > 0.032) dt = 0.032;
        if (state && !paused && state.phase === "playing" && state.resolving) simulate(dt);
        render();
    }

    /* ---------- boot ---------- */
    newGame();

    lastT = performance.now();
    rafId = requestAnimationFrame(tick);
    render();

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"atom-merge"));
            cancelAnimationFrame(rafId);
            root.removeEventListener("click", handleClick);
            document.removeEventListener("keydown", onKey);
            svg.removeEventListener("pointermove", onPointerMove);
            svg.removeEventListener("pointerdown", onPointerDown);
            svg.removeEventListener("pointerup", onPointerUp);
            svg.removeEventListener("pointercancel", onPointerCancel);
            svg.removeEventListener("contextmenu", onCtx);
        },
    };
}

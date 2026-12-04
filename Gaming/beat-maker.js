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
.bm-cell.target{box-shadow:inset 0 0 0 2px color-mix(in srgb,var(--gui-accent) 75%,#fff);background:color-mix(in srgb,var(--gui-accent) 18%,var(--bm-cell))}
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
    const CAMPAIGN_LEVELS = 100;
    const CAMPAIGN_SCHEMA = 1;
    const STORAGE_KEY = "beatMakerCampaign_v1";
    const LEGACY_STORAGE_KEYS = ["beatMakerCampaign_v0", "beat-maker-campaign", "beatMakerProgress"];

    const rnd = (n) => Math.floor(Math.random() * n);
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const cellKey = (r, s) => r * STEPS + s;
    const seqKey = (seq) => seq.map((c) => c.r + ":" + c.s).sort().join("|");

    function makeLevel(id, name, bpm, windowMs, targetScore, seq) {
        const clean = [];
        const seen = new Set();
        for (const c of seq) {
            const r = clamp(c.r | 0, 0, ROWS - 1);
            const s = clamp(c.s | 0, 0, STEPS - 1);
            const k = cellKey(r, s);
            if (seen.has(k)) continue;
            seen.add(k);
            clean.push({ r, s });
        }
        clean.sort((a, b) => (a.s - b.s) || (a.r - b.r));
        return { id, name, bpm, windowMs, targetScore, seq: clean };
    }

    function buildHandcraftedLevels() {
        const L = [];
        const push = (id, name, bpm, windowMs, targetScore, seq) => L.push(makeLevel(id, name, bpm, windowMs, targetScore, seq));
        const k = (s) => [0, s];
        const sn = (s) => [1, s];
        const cp = (s) => [2, s];
        const hh = (s) => [3, s];
        const oh = (s) => [4, s];
        const tm = (s) => [5, s];
        const rm = (s) => [6, s];
        const cb = (s) => [7, s];
        const every = (r, step, start = 0) => { const out = []; for (let s = start; s < STEPS; s += step) out.push([r, s]); return out; };
        const pat = (...parts) => parts.flat().map(([r, s]) => ({ r, s }));

        // 1-10: core groove basics (kick/snare/hat)
        push(1, "First Pulse", 84, 140, 60, pat([k(0), k(8), sn(4), sn(12)]));
        push(2, "Four on Floor", 88, 135, 62, pat(every(0, 4), [sn(4), sn(12)]));
        push(3, "Backbeat", 90, 130, 64, pat(every(0, 4), [sn(4), sn(12), hh(0), hh(8)]));
        push(4, "Hat Steps", 92, 130, 66, pat(every(0, 4), [sn(4), sn(12)], every(3, 4)));
        push(5, "Offbeat Kick", 94, 125, 68, pat([k(0), k(6), k(8), k(14), sn(4), sn(12)], every(3, 4)));
        push(6, "Clap Intro", 96, 125, 70, pat(every(0, 4), [sn(4), sn(12), cp(4), cp(12)], every(3, 4)));
        push(7, "Steady Eight", 98, 120, 72, pat(every(0, 4), [sn(4), sn(12)], every(3, 2)));
        push(8, "Syncopation 1", 100, 120, 74, pat([k(0), k(3), k(8), k(11), sn(4), sn(12)], every(3, 2)));
        push(9, "Tom Accent", 102, 118, 75, pat([k(0), k(8), sn(4), sn(12)], every(3, 2), [tm(14)]));
        push(10, "Groove Check", 104, 115, 76, pat([k(0), k(6), k(8), k(14), sn(4), sn(12), cp(12)], every(3, 2), [tm(15)]));

        // 11-20: hats, open hats, rim
        push(11, "Open Hat Lift", 106, 115, 77, pat(every(0, 4), [sn(4), sn(12)], every(3, 2), [oh(6), oh(14)]));
        push(12, "Rim Click", 108, 112, 78, pat(every(0, 4), [sn(4), sn(12)], every(3, 2), [rm(2), rm(10)]));
        push(13, "Disco Push", 110, 112, 79, pat(every(0, 2), [sn(4), sn(12)], every(3, 2), [oh(14)]));
        push(14, "Clap Layer", 110, 110, 80, pat(every(0, 4), [sn(4), sn(12), cp(4), cp(12)], every(3, 2), [rm(15)]));
        push(15, "Tom Roll Lite", 112, 110, 80, pat([k(0), k(8), k(10), sn(4), sn(12)], every(3, 2), [tm(13), tm(14), tm(15)]));
        push(16, "Cowbell Tap", 112, 108, 81, pat(every(0, 4), [sn(4), sn(12)], every(3, 2), [cb(0), cb(8)]));
        push(17, "Funk Skip", 114, 108, 81, pat([k(0), k(3), k(7), k(8), k(11), sn(4), sn(12)], every(3, 2), [oh(6)]));
        push(18, "Rim Groove", 114, 106, 82, pat([k(0), k(8), k(10), sn(4), sn(12)], every(3, 2), [rm(1), rm(9), oh(14)]));
        push(19, "Hat Gallop", 116, 106, 82, pat(every(0, 4), [sn(4), sn(12)], [hh(0), hh(2), hh(3), hh(4), hh(6), hh(7), hh(8), hh(10), hh(11), hh(12), hh(14), hh(15)]));
        push(20, "Pocket Beat", 116, 105, 83, pat([k(0), k(6), k(8), k(14), sn(4), sn(12), cp(12)], [hh(0), hh(2), hh(4), hh(6), hh(8), hh(10), hh(12), hh(14)], [rm(3), oh(14)]));

        // 21-30: denser grooves
        push(21, "Drive", 118, 105, 83, pat(every(0, 4), [sn(4), sn(12)], every(3, 2), [k(10), cp(12)]));
        push(22, "Syncopation 2", 118, 104, 84, pat([k(0), k(2), k(8), k(10), sn(4), sn(12)], every(3, 2), [oh(6), oh(14)]));
        push(23, "Percussion Pop", 120, 104, 84, pat(every(0, 4), [sn(4), sn(12)], every(3, 2), [rm(2), rm(10), cb(15)]));
        push(24, "Tom Bridge", 120, 102, 85, pat([k(0), k(8), sn(4), sn(12)], every(3, 2), [tm(13), tm(14), tm(15), cb(0)]));
        push(25, "Breakbeat Lite", 122, 102, 85, pat([k(0), k(7), k(8), k(10), sn(4), sn(12)], every(3, 2), [oh(6), rm(9)]));
        push(26, "Club Clap", 122, 100, 86, pat(every(0, 4), [sn(4), sn(12), cp(4), cp(12)], every(3, 2), [cb(2), cb(10)]));
        push(27, "Offgrid Feel", 124, 100, 86, pat([k(0), k(3), k(6), k(8), k(11), k(14), sn(4), sn(12)], every(3, 2), [oh(14)]));
        push(28, "Rim Shot Run", 124, 98, 87, pat([k(0), k(8), sn(4), sn(12)], every(3, 2), [rm(1), rm(3), rm(9), rm(11), cp(4)]));
        push(29, "Cowbell Funk", 126, 98, 87, pat([k(0), k(6), k(8), k(14), sn(4), sn(12)], every(3, 2), [cb(0), cb(4), cb(8), cb(12)]));
        push(30, "Midpoint Mix", 126, 96, 88, pat([k(0), k(3), k(8), k(10), sn(4), sn(12), cp(12)], every(3, 2), [oh(6), oh(14), tm(15)]));

        // 31-40: more instruments, faster
        push(31, "Turbo Hats", 128, 96, 88, pat(every(0, 4), [sn(4), sn(12)], every(3, 1, 0).filter((_, i) => i % 2 === 0), [oh(6), oh(14)]));
        push(32, "Kick Maze", 128, 95, 88, pat([k(0), k(2), k(6), k(8), k(10), k(14), sn(4), sn(12)], every(3, 2), [cp(12)]));
        push(33, "Snare Ghost", 130, 95, 89, pat(every(0, 4), [sn(4), sn(7), sn(12)], every(3, 2), [rm(15)]));
        push(34, "Tribal Tom", 130, 94, 89, pat([k(0), k(8), sn(4), sn(12)], every(3, 2), [tm(2), tm(3), tm(10), tm(11), cb(0)]));
        push(35, "Neon Clap", 132, 94, 89, pat([k(0), k(6), k(8), k(14), sn(4), sn(12), cp(4), cp(12)], every(3, 2), [oh(14), rm(1)]));
        push(36, "Double Rim", 132, 92, 90, pat(every(0, 4), [sn(4), sn(12)], every(3, 2), [rm(1), rm(2), rm(9), rm(10), oh(6)]));
        push(37, "Bass Punch", 134, 92, 90, pat([k(0), k(1), k(4), k(8), k(9), k(12), sn(4), sn(12)], every(3, 2), [cp(12)]));
        push(38, "Hat Sprint", 134, 91, 90, pat([k(0), k(8), sn(4), sn(12)], every(3, 1), [oh(6), oh(14)]));
        push(39, "Cowbell Drive", 136, 91, 91, pat([k(0), k(6), k(8), k(14), sn(4), sn(12)], every(3, 2), [cb(0), cb(2), cb(8), cb(10), tm(15)]));
        push(40, "Pressure", 136, 90, 91, pat([k(0), k(3), k(7), k(8), k(11), k(15), sn(4), sn(12)], every(3, 2), [cp(4), cp(12), oh(14)]));

        // 41-50: complex patterns
        push(41, "Crossfire", 138, 90, 91, pat([k(0), k(5), k(8), k(13), sn(4), sn(12)], every(3, 2), [rm(2), rm(10), oh(6), oh(14)]));
        push(42, "Tom Cascade", 138, 88, 92, pat([k(0), k(8), sn(4), sn(12)], every(3, 2), [tm(5), tm(6), tm(7), tm(13), tm(14), tm(15)]));
        push(43, "Broken Beat", 140, 88, 92, pat([k(0), k(3), k(6), k(10), k(14), sn(4), sn(12)], every(3, 2), [cp(12), rm(9)]));
        push(44, "Alarm", 140, 87, 92, pat(every(0, 4), [sn(4), sn(12)], every(3, 2), [cb(1), cb(5), cb(9), cb(13), oh(14)]));
        push(45, "Snare Rush", 142, 87, 93, pat([k(0), k(8), sn(4), sn(6), sn(12), sn(14)], every(3, 2), [rm(2), rm(10)]));
        push(46, "Full Kit", 142, 86, 93, pat([k(0), k(8), sn(4), sn(12), cp(4), cp(12)], every(3, 2), [oh(6), oh(14), tm(15), rm(1)]));
        push(47, "Stutter", 144, 86, 93, pat([k(0), k(1), k(8), k(9), sn(4), sn(12)], every(3, 2), [hh(2), hh(6), hh(10), hh(14), cb(0)]));
        push(48, "Perc Storm", 144, 85, 94, pat([k(0), k(6), k(8), k(14), sn(4), sn(12)], every(3, 2), [rm(1), rm(3), rm(9), rm(11), tm(15)]));
        push(49, "Open Close", 146, 85, 94, pat(every(0, 4), [sn(4), sn(12)], [hh(0), hh(2), hh(4), hh(8), hh(10), hh(12), oh(6), oh(14)], [cp(12)]));
        push(50, "Half Century", 146, 84, 94, pat([k(0), k(3), k(7), k(8), k(11), k(15), sn(4), sn(12), cp(12)], every(3, 2), [oh(6), oh(14), rm(1), tm(13), cb(0)]));

        // 51-60: high density
        push(51, "Engine", 148, 84, 94, pat([k(0), k(2), k(8), k(10), sn(4), sn(12)], every(3, 1), [cp(4), cp(12)]));
        push(52, "Rimfire", 148, 83, 95, pat([k(0), k(6), k(8), k(14), sn(4), sn(12)], every(3, 2), [rm(0), rm(2), rm(4), rm(8), rm(10), rm(12), oh(14)]));
        push(53, "Tom Thunder", 150, 83, 95, pat([k(0), k(8), sn(4), sn(12)], every(3, 2), [tm(1), tm(2), tm(3), tm(9), tm(10), tm(11), cb(8)]));
        push(54, "Sync Blitz", 150, 82, 95, pat([k(0), k(3), k(5), k(8), k(11), k(13), sn(4), sn(12)], every(3, 2), [cp(12), oh(6), oh(14)]));
        push(55, "Cowbell Riot", 152, 82, 95, pat([k(0), k(8), sn(4), sn(12)], every(3, 2), [cb(0), cb(1), cb(4), cb(5), cb(8), cb(9), cb(12), cb(13)]));
        push(56, "Ghost Grid", 152, 81, 96, pat([k(0), k(7), k(8), k(15), sn(4), sn(12)], every(3, 2), [rm(3), rm(6), rm(11), rm(14), cp(4)]));
        push(57, "Double Time", 154, 81, 96, pat(every(0, 2), [sn(4), sn(12)], every(3, 2), [oh(6), oh(14)]));
        push(58, "Clap Trap", 154, 80, 96, pat([k(0), k(6), k(8), k(14), sn(4), sn(12)], every(3, 2), [cp(2), cp(4), cp(10), cp(12), rm(1)]));
        push(59, "Polyrhythm Hint", 156, 80, 96, pat([k(0), k(3), k(6), k(9), k(12), sn(4), sn(12)], every(3, 2), [tm(14), tm(15), oh(10)]));
        push(60, "Relentless", 156, 79, 97, pat([k(0), k(2), k(4), k(8), k(10), k(12), sn(4), sn(12)], every(3, 1), [cp(12), oh(14)]));

        // 61-70: advanced
        push(61, "Breakdown", 158, 79, 97, pat([k(0), k(7), k(8), k(15), sn(4), sn(12)], every(3, 2), [rm(1), rm(5), rm(9), rm(13), tm(14)]));
        push(62, "Hat Storm", 158, 78, 97, pat([k(0), k(8), sn(4), sn(12)], every(3, 1), [oh(4), oh(12), cp(12)]));
        push(63, "Kick Drums", 160, 78, 97, pat([k(0), k(1), k(3), k(8), k(9), k(11), sn(4), sn(12)], every(3, 2), [tm(6), tm(14), cb(0)]));
        push(64, "Metal March", 160, 77, 97, pat(every(0, 2), [sn(4), sn(12)], every(3, 2), [cb(0), cb(4), cb(8), cb(12), rm(2)]));
        push(65, "Snare Web", 162, 77, 98, pat([k(0), k(8), sn(2), sn(4), sn(6), sn(10), sn(12), sn(14)], every(3, 2), [oh(14)]));
        push(66, "Tom Engine", 162, 76, 98, pat([k(0), k(4), k(8), k(12), sn(4), sn(12)], every(3, 2), [tm(1), tm(2), tm(3), tm(5), tm(6), tm(7), tm(9), tm(10), tm(11), tm(13), tm(14), tm(15)]));
        push(67, "Rim Machine", 164, 76, 98, pat([k(0), k(6), k(8), k(14), sn(4), sn(12)], every(3, 2), [rm(0), rm(1), rm(2), rm(3), rm(8), rm(9), rm(10), rm(11)]));
        push(68, "Full Assault", 164, 75, 98, pat([k(0), k(3), k(6), k(8), k(11), k(14), sn(4), sn(12), cp(4), cp(12)], every(3, 2), [oh(6), oh(14), tm(15)]));
        push(69, "Chaos Order", 166, 75, 98, pat([k(0), k(2), k(5), k(8), k(10), k(13), sn(4), sn(12)], every(3, 1), [rm(7), rm(15), cb(0)]));
        push(70, "Seventy", 166, 74, 98, pat([k(0), k(3), k(7), k(8), k(11), k(15), sn(4), sn(12)], every(3, 2), [cp(4), cp(12), rm(1), rm(9), tm(14), oh(6), oh(14)]));

        // 71-80: expert
        push(71, "Precision", 168, 74, 99, pat([k(0), k(4), k(6), k(8), k(12), k(14), sn(4), sn(12)], every(3, 2), [rm(1), rm(3), rm(9), rm(11), oh(2), oh(10)]));
        push(72, "Velocity", 168, 73, 99, pat(every(0, 2), [sn(4), sn(12)], every(3, 1), [cp(12), oh(14)]));
        push(73, "Dense Grid", 170, 73, 99, pat([k(0), k(2), k(6), k(8), k(10), k(14), sn(4), sn(12)], every(3, 2), [cp(4), cp(12), tm(13), tm(15), rm(1), rm(9)]));
        push(74, "Cowbell Fury", 170, 72, 99, pat([k(0), k(8), sn(4), sn(12)], every(3, 2), [cb(0), cb(2), cb(4), cb(6), cb(8), cb(10), cb(12), cb(14), oh(14)]));
        push(75, "Tightrope", 172, 72, 99, pat([k(0), k(3), k(5), k(7), k(8), k(11), k(13), k(15), sn(4), sn(12)], every(3, 2), [rm(2), rm(10), oh(6)]));
        push(76, "Snare Barrage", 172, 71, 99, pat([k(0), k(8), sn(2), sn(4), sn(6), sn(8), sn(10), sn(12), sn(14)], every(3, 2), [cp(4), cp(12)]));
        push(77, "All Hands", 174, 71, 99, pat([k(0), k(6), k(8), k(14), sn(4), sn(12), cp(4), cp(12)], every(3, 2), [hh(1), hh(3), hh(5), hh(7), hh(9), hh(11), hh(13), hh(15), oh(2), oh(10)]));
        push(78, "Fracture", 174, 70, 99, pat([k(0), k(1), k(6), k(8), k(9), k(14), sn(4), sn(12)], every(3, 2), [rm(3), rm(7), rm(11), rm(15), tm(13), cb(0)]));
        push(79, "Overdrive", 176, 70, 99, pat(every(0, 2), [sn(4), sn(12), cp(12)], every(3, 1), [tm(14), tm(15), oh(6)]));
        push(80, "Eighty", 176, 69, 99, pat([k(0), k(3), k(6), k(8), k(11), k(14), sn(4), sn(12)], every(3, 2), [cp(4), cp(12), rm(1), rm(2), rm(9), rm(10), oh(6), oh(14), tm(15), cb(0)]));

        // 81-90: master
        push(81, "Master Beat", 178, 69, 100, pat([k(0), k(2), k(4), k(6), k(8), k(10), k(12), k(14), sn(4), sn(12)], every(3, 2), [cp(12), oh(14), rm(1)]));
        push(82, "Cross Rhythm", 178, 68, 100, pat([k(0), k(3), k(5), k(8), k(11), k(13), sn(4), sn(12)], every(3, 1), [cb(0), cb(8), tm(15)]));
        push(83, "Full Spectrum", 180, 68, 100, pat([k(0), k(6), k(8), k(14), sn(4), sn(12), cp(4), cp(12)], every(3, 2), [oh(6), oh(14), rm(1), rm(9), tm(13), tm(15), cb(0), cb(8)]));
        push(84, "No Mercy", 180, 67, 100, pat([k(0), k(1), k(3), k(6), k(8), k(9), k(11), k(14), sn(4), sn(12)], every(3, 2), [cp(12), rm(2), rm(10), oh(6), oh(14)]));
        push(85, "Thunder Roll", 182, 67, 100, pat([k(0), k(8), sn(4), sn(12)], every(3, 1), [tm(1), tm(2), tm(3), tm(5), tm(6), tm(7), tm(9), tm(10), tm(11), tm(13), tm(14), tm(15)]));
        push(86, "Staccato", 182, 66, 100, pat([k(0), k(2), k(4), k(6), k(8), k(10), k(12), k(14), sn(4), sn(12)], every(3, 2), [rm(1), rm(3), rm(5), rm(7), rm(9), rm(11), rm(13), rm(15)]));
        push(87, "Pressure Cooker", 184, 66, 100, pat([k(0), k(3), k(7), k(8), k(11), k(15), sn(4), sn(12), cp(4), cp(12)], every(3, 1), [oh(6), oh(14)]));
        push(88, "Iron Groove", 184, 65, 100, pat(every(0, 2), [sn(4), sn(12)], every(3, 2), [cb(0), cb(2), cb(4), cb(6), cb(8), cb(10), cb(12), cb(14), tm(15)]));
        push(89, "Frantic", 186, 65, 100, pat([k(0), k(1), k(4), k(6), k(8), k(9), k(12), k(14), sn(4), sn(12)], every(3, 2), [cp(12), rm(2), rm(3), rm(10), rm(11), oh(6), oh(14)]));
        push(90, "Ninety", 186, 64, 100, pat([k(0), k(3), k(6), k(8), k(11), k(14), sn(4), sn(12), cp(4), cp(12)], every(3, 1), [oh(14), tm(13), tm(15), rm(1), cb(0)]));

        // 91-100: finale
        push(91, "Redline", 188, 64, 100, pat([k(0), k(2), k(5), k(8), k(10), k(13), sn(4), sn(12)], every(3, 1), [cp(4), cp(12), rm(7), rm(15)]));
        push(92, "Total Kit", 188, 63, 100, pat([k(0), k(6), k(8), k(14), sn(4), sn(12), cp(4), cp(12)], every(3, 2), [oh(6), oh(14), tm(1), tm(3), tm(9), tm(11), rm(2), rm(10), cb(0), cb(8)]));
        push(93, "Afterburner", 190, 63, 100, pat(every(0, 2), [sn(4), sn(12)], every(3, 1), [cp(4), cp(12), tm(15), oh(6), oh(14)]));
        push(94, "Gauntlet", 190, 62, 100, pat([k(0), k(1), k(3), k(5), k(8), k(9), k(11), k(13), sn(4), sn(12)], every(3, 2), [cp(12), rm(2), rm(6), rm(10), rm(14), oh(7), oh(15)]));
        push(95, "Storm", 192, 62, 100, pat([k(0), k(3), k(6), k(8), k(11), k(14), sn(4), sn(12), cp(4), cp(12)], every(3, 1), [rm(1), rm(9), tm(13), tm(14), tm(15), oh(2)]));
        push(96, "Blackout", 192, 61, 100, pat([k(0), k(2), k(4), k(6), k(8), k(10), k(12), k(14), sn(4), sn(12)], every(3, 1), [cp(4), cp(12), cb(1), cb(5), cb(9), cb(13)]));
        push(97, "Final Form", 194, 61, 100, pat([k(0), k(3), k(5), k(7), k(8), k(11), k(13), k(15), sn(4), sn(12), cp(4), cp(12)], every(3, 2), [oh(6), oh(14), rm(1), rm(2), rm(9), rm(10), tm(14), cb(0)]));
        push(98, "Encore", 196, 60, 100, pat(every(0, 2), [sn(4), sn(12)], every(3, 1), [cp(4), cp(12), rm(1), rm(5), rm(9), rm(13), tm(15), cb(0), cb(8)]));
        push(99, "Last Call", 198, 60, 100, pat([k(0), k(1), k(3), k(6), k(7), k(8), k(9), k(11), k(14), k(15), sn(4), sn(12), cp(4), cp(12)], every(3, 1), [oh(2), oh(10), rm(5), rm(13), tm(14)]));
        push(100, "Beat Master", 200, 58, 100, pat([k(0), k(2), k(3), k(6), k(8), k(10), k(11), k(14), sn(4), sn(12), cp(4), cp(12)], every(3, 1), [oh(6), oh(14), rm(1), rm(5), rm(9), rm(13), tm(7), tm(15), cb(0), cb(8)]));

        return L;
    }

    const LEVELS = buildHandcraftedLevels();

    function mulberry32(seed) {
        let t = seed >>> 0;
        return () => {
            t += 0x6d2b79f5;
            let r = Math.imul(t ^ (t >>> 15), 1 | t);
            r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
            return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
        };
    }

    function generateLevel(levelNum) {
        const n = Math.max(CAMPAIGN_LEVELS + 1, levelNum | 0);
        const tier = n - CAMPAIGN_LEVELS;
        const rng = mulberry32(n * 2654435761 >>> 0);
        const bpm = clamp(110 + Math.floor(tier * 1.5) + Math.floor(rng() * 20), 110, 220);
        const windowMs = clamp(70 - Math.floor(tier / 10), 40, 70);
        const targetScore = clamp(85 + Math.floor(tier / 15), 85, 100);
        const density = clamp(0.18 + tier * 0.002 + rng() * 0.08, 0.18, 0.62);
        const seq = [];
        const pushCell = (r, s) => {
            const k = cellKey(r, s);
            if (!seq.some((c) => cellKey(c.r, c.s) === k)) seq.push({ r, s });
        };
        for (let s = 0; s < STEPS; s += 4) pushCell(0, s); // kick anchor
        pushCell(1, 4); pushCell(1, 12); // snare backbeat
        for (let s = 0; s < STEPS; s++) {
            if (rng() < density * 0.55) pushCell(3, s); // hats
            for (let r = 0; r < ROWS; r++) {
                if (r === 0 || r === 1 || r === 3) continue;
                const chance = density * (r === 2 ? 0.22 : r === 4 ? 0.18 : r === 5 ? 0.14 : r === 6 ? 0.12 : 0.1);
                if (rng() < chance) pushCell(r, s);
            }
        }
        // ensure solvable/playable minimum
        if (seq.length < 6) { pushCell(3, 0); pushCell(3, 8); pushCell(2, 12); }
        seq.sort((a, b) => (a.s - b.s) || (a.r - b.r));
        return { id: n, name: "Endless " + n, bpm, windowMs, targetScore, seq, generated: true };
    }

    function getLevel(levelNum) {
        const n = Math.max(1, levelNum | 0);
        if (n <= CAMPAIGN_LEVELS) return LEVELS[n - 1];
        return generateLevel(n);
    }

    function defaultCampaign() {
        return { schema: CAMPAIGN_SCHEMA, unlocked: 1, completed: {}, bestScore: {}, lastLevel: 1 };
    }

    function loadCampaign() {
        try {
            for (const k of LEGACY_STORAGE_KEYS) localStorage.removeItem(k);
            const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
            if (!raw || raw.schema !== CAMPAIGN_SCHEMA) return defaultCampaign();
            const c = defaultCampaign();
            c.unlocked = clamp(raw.unlocked | 0, 1, CAMPAIGN_LEVELS + 9999);
            c.lastLevel = clamp(raw.lastLevel | 0, 1, c.unlocked);
            c.completed = (raw.completed && typeof raw.completed === "object") ? raw.completed : {};
            c.bestScore = (raw.bestScore && typeof raw.bestScore === "object") ? raw.bestScore : {};
            return c;
        } catch (_) {
            return defaultCampaign();
        }
    }

    function saveCampaign(c) {
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(c)); } catch (_) { /* ignore */ }
    }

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

    // Campaign (solo): 100 handcrafted levels, 101+ endless generator.
    let campaign = !online ? loadCampaign() : null;
    let campaignMode = !online;
    let campaignLevelNum = campaign ? clamp(campaign.lastLevel | 0, 1, Math.max(1, campaign.unlocked | 0)) : 1;
    let campaignTarget = null;
    let campaignScore = 0;
    let campaignCleared = false;
    let freeSeqBackup = null;

    function currentLevel() {
        return getLevel(campaignLevelNum);
    }
    function calcCampaignScore(targetSeq, playerSeq) {
        const tSet = new Set(targetSeq.map((c) => cellKey(c.r, c.s)));
        const pSet = new Set(playerSeq.map((c) => cellKey(c.r, c.s)));
        let hit = 0;
        for (const k of tSet) if (pSet.has(k)) hit++;
        const wrong = Math.max(0, pSet.size - hit);
        const total = Math.max(1, tSet.size);
        return clamp(Math.round(((hit - wrong * 0.5) / total) * 100), 0, 100);
    }
    function applyCampaignLevel(levelNum, keepMsg) {
        if (!campaign) return;
        campaignLevelNum = clamp(levelNum | 0, 1, Math.max(1, campaign.unlocked | 0));
        campaign.lastLevel = campaignLevelNum;
        campaignTarget = getLevel(campaignLevelNum);
        campaignCleared = false;
        campaignScore = campaign.bestScore[String(campaignLevelNum)] | 0;
        bpm = campaignTarget.bpm || DEFAULT_BPM;
        if (state) {
            state.seq = [];
            state.phase = "edit";
        }
        saveCampaign(campaign);
        if (!keepMsg) syncTransport();
    }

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
        { raw: '<span class="gui-chip" data-chip="level">LV <b data-hud="level">1</b></span>' },
        { raw: '<span class="gui-chip" data-chip="target">TARGET <b data-hud="target">0%</b></span>' },
        { raw: '<span class="gui-chip" data-chip="score">SCORE <b data-hud="score">0%</b></span>' },
        { raw: '<span class="gui-chip" data-chip="bmscore">TEMPO <b data-hud="bmscore">120</b></span>' },
        { key: "chain", label: "CHAIN", value: "0/" + MAX_CHAIN },
        { raw: '<span class="gui-chip bm-note" data-chip="note"><span data-hud="note">Add one hit</span></span>' },
      ],
      controls: [
        { label: "Play", icon: "play", attrs: ' data-listen aria-label="Play" title="Play / Stop (L)"' },
        { label: "Check", icon: "check", attrs: ' data-check aria-label="Check pattern" title="Check pattern (Enter in campaign)"' },
        { label: "Clear", icon: "trash", attrs: ' data-clear aria-label="Clear pattern" title="Clear pattern"' },
        { label: "Prev", icon: "chevronLeft", attrs: ' data-level="-1" aria-label="Previous level" title="Previous level"' },
        { label: "Next", icon: "chevronRight", attrs: ' data-level="1" aria-label="Next level" title="Next level"' },
        { label: "Free", icon: "music", attrs: ' data-mode-toggle aria-label="Toggle free play" title="Toggle campaign/free play"' },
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
              '<span class="gui-kbd">L</span> play / stop · <span class="gui-kbd">M</span> mute · <span class="gui-kbd">R</span> clear/restart',
              '<span class="gui-kbd">C</span> check (campaign) / cheats (online) · <span class="gui-kbd">H</span> help · <span class="gui-kbd">P</span>/<span class="gui-kbd">Esc</span> pause',
            ] },
            { title: "Mobile", items: [
              "Tap pads to build a beat, then tap Play. Use Check in campaign to score your pattern.",
              "Use Prev/Next to move through unlocked campaign levels, or Free for sandbox play.",
            ] },
            { title: "Solo campaign", items: [
              "100 handcrafted levels: recreate the target pattern shown on the grid.",
              "Each level sets BPM, timing window, and target score. Press Check to score your pattern.",
              "Reach the target score to clear the level and unlock the next one.",
              "Level 101+ continues as endless generated patterns with rising difficulty.",
            ] },
            { title: "Free play / Online", items: [
              "Free play: build any beat, loop it, and adjust tempo freely.",
              "Online duel: players alternate adding one hit; repeat the chain in order or lose a life.",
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
        level: q('[data-hud="level"]'),
        target: q('[data-hud="target"]'),
        score: q('[data-hud="score"]'),
        tempoChip: q('[data-chip="bmscore"]'),
        levelChip: q('[data-chip="level"]'),
        targetChip: q('[data-chip="target"]'),
        scoreChip: q('[data-chip="score"]'),
        lives: [q('[data-plives="0"]'), q('[data-plives="1"]')],
        chips: [q('[data-chip="p0"]'), q('[data-chip="p1"]')],
    };
    const listenBtn = q("[data-listen]");
    const clearBtn = q("[data-clear]");
    const checkBtn = q("[data-check]");
    const modeBtn = q("[data-mode-toggle]");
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
        const over = !!state && (state.phase === "over" || campaignCleared);
        ov.over.hidden = !over || cheatsOpen || helpOpen || paused;
        ov.pause.hidden = !paused || cheatsOpen || helpOpen;
        ov.cheat.hidden = !cheatsOpen || helpOpen;
        ov.help.hidden = !helpOpen;
        if (restartBtn) restartBtn.disabled = !online ? false : !over;
    }

    function updateTurnUI() {
        if (!state) return;
        const me = mySeat();
        const mine = state.turn === me;
        const over = state.phase === "over";
        const solo = !online;
        const camp = solo && campaignMode && campaignTarget;

        hud.mode.textContent = camp ? "Campaign" : solo ? "Solo" : "Online";
        hud.seat.textContent = "P" + (me + 1);
        hud.turn.textContent = solo
            ? (over ? "Finished" : paused ? "Paused" : campaignCleared ? "Cleared" : playing ? "Playing" : "Ready")
            : over ? "Finished" : paused ? "Paused" : previewing ? "Listen"
                : mine ? (state.phase === "add" ? "Your turn" : "Repeat") : "Rival";

        if (camp) {
            const tgt = campaignTarget;
            hud.note.textContent = campaignCleared
                ? `Level ${campaignLevelNum} cleared! Score ${campaignScore}%`
                : `Recreate the target pattern. Target ${tgt.targetScore}% \u00b7 BPM ${tgt.bpm}`;
            if (hud.level) hud.level.textContent = String(campaignLevelNum);
            if (hud.target) hud.target.textContent = tgt.targetScore + "%";
            if (hud.score) hud.score.textContent = campaignScore + "%";
        } else if (solo) {
            hud.note.textContent = playing ? "Step " + (playStep + 1) + "/" + STEPS + " \u00b7 " + state.seq.length + " hits"
                : state.seq.length ? "Tap pads to edit \u00b7 Play to loop" : "Tap pads to build a beat";
            if (hud.level) hud.level.textContent = "—";
            if (hud.target) hud.target.textContent = "—";
            if (hud.score) hud.score.textContent = "—";
        } else {
            hud.note.textContent = over ? "" : previewing ? "\u2026"
                : mine ? (state.phase === "add" ? "Add one hit" : "Repeat " + state.progress + "/" + state.seq.length)
                    : seatLabel(state.turn) + " is playing";
        }

        if (hud.levelChip) hud.levelChip.hidden = !camp;
        if (hud.targetChip) hud.targetChip.hidden = !camp;
        if (hud.scoreChip) hud.scoreChip.hidden = !camp;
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
        const targetSet = camp ? new Set(campaignTarget.seq.map((c) => cellKey(c.r, c.s))) : new Set();
        const used = cheats.mark && !solo ? active : new Set();
        const hint = !solo && cheats.hint && mine && state.phase === "replay" && !previewing ? state.seq[state.progress] : null;
        cellEls.forEach((el) => {
            const r = Number(el.dataset.r), s = Number(el.dataset.s), k = cellKey(r, s);
            const on = solo && active.has(k);
            el.classList.toggle("on", on);
            el.setAttribute("aria-pressed", String(on));
            el.classList.toggle("target", camp && targetSet.has(k) && !on);
            el.classList.toggle("used", used.has(k));
            el.classList.toggle("hint", !!hint && hint.r === r && hint.s === s);
            el.classList.toggle("cursor", kbMode && cursor.r === r && cursor.s === s);
        });

        listenBtn.disabled = solo
            ? (paused || helpOpen || cheatsOpen)
            : (!state.seq.length || previewing || over || paused || helpOpen || cheatsOpen);
        if (clearBtn) clearBtn.hidden = !solo;
        if (checkBtn) checkBtn.hidden = !camp;
        if (modeBtn) {
            modeBtn.hidden = !solo;
            const mLabel = modeBtn.querySelector(".gui-btn-label");
            if (mLabel) mLabel.textContent = campaignMode ? "Free" : "Campaign";
            modeBtn.setAttribute("aria-label", campaignMode ? "Switch to free play" : "Switch to campaign");
        }
        root.querySelectorAll("[data-level]").forEach((b) => { b.hidden = !camp; });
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
        } else if (camp && campaignCleared) {
            overTitle.textContent = `Level ${campaignLevelNum} Clear`;
            const next = campaignLevelNum + 1;
            overSub.textContent = `Score ${campaignScore}% (target ${campaignTarget.targetScore}%). ${next > CAMPAIGN_LEVELS ? "Endless mode continues from level 101+." : "Next: level " + next + "."}`;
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
    function checkCampaign() {
        if (!state || online || !campaignMode || !campaignTarget) return;
        campaignScore = calcCampaignScore(campaignTarget.seq, state.seq);
        const passed = campaignScore >= (campaignTarget.targetScore | 0);
        campaignCleared = passed;
        const key = String(campaignLevelNum);
        const prevBest = campaign.bestScore[key] | 0;
        if (campaignScore > prevBest) campaign.bestScore[key] = campaignScore;
        if (passed) {
            campaign.completed[key] = true;
            if (campaign.unlocked <= campaignLevelNum) campaign.unlocked = campaignLevelNum + 1;
        }
        campaign.lastLevel = campaignLevelNum;
        saveCampaign(campaign);
        if (passed) stopSeq();
        render();
    }

    function changeCampaignLevel(delta) {
        if (!campaign || online || !campaignMode) return;
        const next = clamp(campaignLevelNum + delta, 1, Math.max(1, campaign.unlocked | 0));
        if (next === campaignLevelNum) return;
        stopSeq();
        campaignCleared = false;
        applyCampaignLevel(next);
        render();
    }

    function toggleCampaignMode() {
        if (!campaign || online) return;
        stopSeq();
        campaignMode = !campaignMode;
        campaignCleared = false;
        if (campaignMode) {
            if (freeSeqBackup) { /* keep backup */ }
            applyCampaignLevel(campaignLevelNum);
        } else {
            freeSeqBackup = state ? state.seq.slice() : [];
            bpm = DEFAULT_BPM;
            if (state) { state.seq = freeSeqBackup.slice(); state.phase = "edit"; }
        }
        render();
    }

    function clearPattern() {
        if (!state || online) return;
        stopSeq();
        state.seq = [];
        campaignCleared = false;
        if (campaignMode) campaignScore = 0;
        render();
    }
    function togglePad(r, s) {
        if (!state || online || helpOpen || cheatsOpen || paused || state.phase === "over") return;
        if (campaignCleared) campaignCleared = false;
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
        if (!online) {
            if (campaignMode && campaignCleared) {
                stopSeq();
                campaignCleared = false;
                const next = Math.min(campaign.unlocked, campaignLevelNum + 1);
                applyCampaignLevel(next);
                render();
                return;
            }
            clearPattern();
            render();
            return;
        }
        render();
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
        if (t.closest("[data-check]")) { checkCampaign(); return; }
        const levelBtn = t.closest("[data-level]");
        if (levelBtn) { changeCampaignLevel(Number(levelBtn.dataset.level) || 0); return; }
        if (t.closest("[data-mode-toggle]")) { toggleCampaignMode(); return; }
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
        if (code === "KeyC") {
            if (!helpOpen && online) { cheatsOpen = !cheatsOpen; render(); }
            else if (!helpOpen && !online && campaignMode) { checkCampaign(); }
            e.preventDefault(); return;
        }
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
        if (campaignMode) applyCampaignLevel(campaignLevelNum, true);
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

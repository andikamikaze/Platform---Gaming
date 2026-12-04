/* ==== emoji-guess.js ==== */
/*
  Emoji Guess - pictogram word puzzle (singleplayer).
  Format template: export META + export mount(root, context).
  1. id META = nama file tanpa .js  -> "emoji-guess"
  2. Setelah menaruh file ini, jalankan: node tools/build-games-manifest.mjs
  Tidak ada karakter emoji: semua ikon adalah inline SVG buatan tangan.
  Layout: HUD bar (info + tombol ikon), board penuh tinggi, overlay
  help/cheats/pause/result di dalam board. "How to play" selalu tampil
  lebih dulu setiap kali game dibuka.
*/

import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- emoji-guess (.eg-) ---- */
.eg{color:var(--gui-ink);font:600 12px/1.45 ui-monospace,SFMono-Regular,Menlo,monospace;-webkit-user-select:none;user-select:none}
.eg.game-fill>.eg-board[data-board]{position:relative;display:flex;flex-direction:column;flex:1 1 auto;min-height:0;width:100%;padding:56px 16px 16px;overflow:hidden;border:1px solid var(--gui-line);border-radius:12px;background:var(--gui-surface-soft)}
.eg.game-fill>.eg-board[data-board] .gui-board-top{z-index:3}
.eg.game-fill>.eg-board[data-board] .gui-ov{z-index:4}
.eg.game-fill>.eg-board[data-board]:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px)}
.eg .gui-info .eg-seat.on{border-color:var(--gui-accent);color:var(--gui-accent)}
.eg-cat{color:var(--gui-accent);font-weight:800;letter-spacing:.04em;text-transform:uppercase}
.eg-dotstat{display:inline-block;flex:none;width:8px;height:8px;border-radius:50%;background:var(--gui-green)}
.eg-play{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:clamp(8px,2vh,16px);flex:1 1 auto;min-height:0;width:100%;max-width:720px;margin:0 auto}
.eg-pics{display:flex;align-items:center;justify-content:center;gap:clamp(8px,3vw,18px);flex:0 0 auto;width:100%}
.eg-pic{display:grid;place-items:center;width:clamp(72px,16vw,124px);aspect-ratio:1;padding:12px;border:1px solid var(--gui-line);border-radius:18px;background:var(--gui-surface);color:var(--gui-accent);box-shadow:0 6px 20px rgba(0,0,0,.14),inset 0 1px 0 rgba(255,255,255,.06)}
.eg-pic svg{display:block;width:100%;height:100%}
.eg-plus{flex:none;color:var(--gui-muted);font-size:clamp(18px,4vw,30px);font-weight:800}
.eg-mask{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:5px;flex:0 0 auto;max-width:100%;min-height:42px}
.eg-slot{display:grid;place-items:center;min-width:clamp(24px,6vw,34px);height:clamp(32px,7vw,42px);padding:0 3px;border:1px solid var(--gui-line);border-bottom-width:3px;border-radius:7px;background:var(--gui-surface);color:var(--gui-ink);font-size:clamp(16px,4vw,22px);font-weight:800;line-height:1;text-transform:lowercase}
.eg-slot.on{border-color:var(--gui-accent);background:var(--gui-accent-soft);color:var(--gui-accent)}
.eg-tries{display:flex;align-items:center;justify-content:center;gap:7px;flex:0 0 auto;min-height:10px}
.eg-dot{width:9px;height:9px;border-radius:50%;background:var(--gui-line)}
.eg-dot.on{background:var(--gui-accent);box-shadow:0 0 0 3px var(--gui-accent-soft)}
.eg-row{display:flex;gap:8px;flex:0 0 auto;width:min(100%,420px)}
.eg-input{flex:1 1 auto;min-width:0;padding:10px 12px;border:1px solid var(--gui-line);border-radius:10px;background:var(--gui-surface);color:var(--gui-ink);font:inherit;font-size:14px;letter-spacing:.08em;overflow:hidden;text-overflow:ellipsis}
.eg-input::placeholder{color:var(--gui-muted);letter-spacing:normal}
.eg-input:disabled{opacity:.55;cursor:not-allowed}
.eg-btn{flex:none;min-height:40px;padding:8px 18px;border:1px solid var(--gui-line);border-radius:10px;background:var(--gui-surface);color:var(--gui-ink);font:inherit;font-size:11px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;cursor:pointer}
.eg-btn.primary{background:var(--gui-accent);border-color:var(--gui-accent);color:var(--gui-on-primary)}
.eg-btn:disabled{opacity:.45;cursor:not-allowed}
.eg-fb{flex:0 0 auto;min-height:18px;text-align:center;color:var(--gui-muted);font-size:11px;font-weight:700}
.eg-fb.good{color:var(--gui-green)}
.eg-fb.bad{color:var(--gui-red)}
.eg-keys{display:flex;flex-direction:column;align-items:center;gap:5px;flex:none;width:min(100%,620px);padding-top:8px;border-top:1px solid var(--gui-line)}
.eg-keys.off{opacity:.4;pointer-events:none}
.eg-krow{display:flex;justify-content:center;gap:4px;width:100%}
.eg-key{flex:1 1 0;min-width:0;max-width:44px;height:38px;border:1px solid var(--gui-line);border-radius:7px;background:var(--gui-surface);color:var(--gui-ink);font:inherit;font-size:12px;font-weight:700;cursor:pointer;touch-action:manipulation}
.eg-key.wide{max-width:68px;font-size:10px;letter-spacing:.04em}
.eg-key:hover:not(:disabled){border-color:var(--gui-accent);color:var(--gui-accent)}
.eg-key:disabled{opacity:.45;cursor:not-allowed}
@media (max-width:640px){
.eg.game-fill>.eg-board[data-board]{padding:52px 10px 10px}
.eg-play{gap:10px}
.eg-pic{width:clamp(64px,22vw,96px);padding:10px;border-radius:14px}
.eg-row{width:100%}
.eg-btn{min-height:44px;padding:8px 14px}
.eg-input{font-size:12px}
.eg-key{height:44px;font-size:11px}
}
@media (pointer:coarse){.eg-key{min-height:44px}}
@media (prefers-reduced-motion:reduce){.eg *{transition-duration:.01ms!important}}
`;


export const META = {
    id: "emoji-guess",
    name: "Emoji Guess",
    category: "trivia",
    catLabel: "Trivia",
    desc: "Two pictograms, one word - solve as many as you can.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="17" cy="17" r="10"/><circle cx="33" cy="29" r="8"/><path d="M25 21l4 4"/><path d="M37 17c1 3 0 5-2 7M40 13c2 5 1 9-3 12"/></svg>',
    bg: ["#fed7aa", "#f97316"],
    bestKey: "emojiGuessWins",
};

/* ---------------- rules / campaign ---------------- */
const CAMPAIGN_LEVELS = 100;
const TRIES = 5;    // kesempatan tebak per kartu
const HINTS = 2;    // hint per level
const PROGRESS_KEY = "emojiGuessCampaignV1";
const PROGRESS_SCHEMA = 1;

function defaultProgress() {
    return { schema: PROGRESS_SCHEMA, highestCleared: 0, endlessBest: CAMPAIGN_LEVELS };
}
function loadProgress() {
    try {
        const raw = JSON.parse(localStorage.getItem(PROGRESS_KEY) || "null");
        if (raw && raw.schema === PROGRESS_SCHEMA) {
            return {
                schema: PROGRESS_SCHEMA,
                highestCleared: Math.max(0, Math.min(CAMPAIGN_LEVELS, raw.highestCleared | 0)),
                endlessBest: Math.max(CAMPAIGN_LEVELS, raw.endlessBest | 0),
            };
        }
    } catch (e) { /* ignore */ }
    // Old progress key (emojiGuessWins) intentionally ignored - campaign reset.
    return defaultProgress();
}
function saveProgress(p) {
    try {
        localStorage.setItem(PROGRESS_KEY, JSON.stringify({
            schema: PROGRESS_SCHEMA,
            highestCleared: Math.max(0, Math.min(CAMPAIGN_LEVELS, p.highestCleared | 0)),
            endlessBest: Math.max(CAMPAIGN_LEVELS, p.endlessBest | 0),
        }));
    } catch (e) { /* ignore */ }
}

/* ---------------- pictogram library (48x48 stroke icons) ---------------- */
const PIC = {
    sun: '<circle cx="24" cy="24" r="8"/><path d="M24 8v5m0 22v5M8 24h5m22 0h5M12 12l3.5 3.5m17 17l3.5 3.5m0-24l-3.5 3.5m-17 17L12 36"/>',
    flower: '<circle cx="24" cy="24" r="5"/><circle cx="24" cy="12" r="5"/><circle cx="35" cy="20" r="5"/><circle cx="31" cy="33" r="5"/><circle cx="17" cy="33" r="5"/><circle cx="13" cy="20" r="5"/>',
    snowflake: '<path d="M24 6v36M9 15l30 18M39 15L9 33"/><path d="M19 9l5 5 5-5M19 39l5-5 5 5M8 20l6 4-6 4M40 20l-6 4 6 4"/>',
    person: '<circle cx="24" cy="13" r="6"/><path d="M14 40c0-8 4-13 10-13s10 5 10 13"/>',
    raincloud: '<path d="M14 26a8 8 0 0 1 2-15.8A10 10 0 0 1 35 13a7 7 0 0 1 1 13z"/><path d="M17 31l-2 6m8-6l-2 6m8-6l-2 6"/>',
    arc: '<path d="M6 34a18 18 0 0 1 36 0"/><path d="M13 34a11 11 0 0 1 22 0"/><path d="M20 34a4 4 0 0 1 8 0"/>',
    star: '<path d="M24 6l5.2 11.4 12.1 1.1-9.1 8.2 2.7 12L24 32.2 13.1 38.7l2.7-12-9.1-8.2 12.1-1.1z"/>',
    fish: '<path d="M8 24c6-8 14-11 22-8l8-6-2 9 2 9-8-6c-8 3-16 0-22-8z"/><circle cx="15" cy="22" r="1.4"/>',
    drop: '<path d="M24 8s10 12 10 19a10 10 0 0 1-20 0C14 20 24 8 24 8z"/>',
    falldown: '<path d="M24 8v24"/><path d="M15 25l9 9 9-9"/><path d="M12 42h24"/>',
    earth: '<circle cx="24" cy="24" r="15"/><ellipse cx="24" cy="24" rx="7" ry="15"/><path d="M9 24h30"/>',
    crack: '<path d="M8 10l10 8-6 6 12 6-5 7 9 5"/><path d="M4 24h6"/>',
    bulb: '<path d="M24 8a10 10 0 0 1 6 18c-1.4 1-2 2.4-2 4h-8c0-1.6-.6-3-2-4a10 10 0 0 1 6-18z"/><path d="M20 34h8m-7 4h6"/>',
    house: '<path d="M8 22L24 8l16 14"/><path d="M12 20v20h24V20"/><path d="M20 40v-9h8v9"/>',
    dunes: '<path d="M4 34c6-8 12-8 18-4s14 4 22-4"/><path d="M4 40c7-6 13-6 19-2s13 2 21-4"/>',
    castle: '<path d="M10 40V16l4 3 4-3 4 3 4-3 4 3 4-3 4 3v24z"/><path d="M10 40h28"/><path d="M20 40v-8h8v8"/><path d="M14 22h4m12 0h4"/>',
    key: '<circle cx="17" cy="17" r="7"/><path d="M22 22l14 14m-5-1l4-4m-9 3l4-4"/>',
    board: '<rect x="8" y="12" width="32" height="24" rx="3"/><path d="M14 18h8m8 0h4M14 25h4m8 0h10M14 31h14"/>',
    glasses: '<circle cx="14" cy="26" r="7"/><circle cx="34" cy="26" r="7"/><path d="M21 26c1.5-2 4.5-2 6 0M7 24L4 20m37 4l3-4"/>',
    pine: '<path d="M24 6l8 11h-5l7 10h-5l6 9H13l6-9h-5l7-10h-5z"/><path d="M24 36v6"/>',
    apple: '<circle cx="24" cy="28" r="13"/><path d="M24 15c1-5 5-7 8-7-1 5-4 7-8 7z"/>',
    melon: '<path d="M6 28a18 18 0 0 0 36 0z"/><path d="M11 28a13 13 0 0 0 26 0"/><circle cx="19" cy="32" r="1.2"/><circle cx="26" cy="34" r="1.2"/><circle cx="30" cy="30" r="1.2"/>',
    flame: '<path d="M24 6c2 7 10 10 10 19a10 10 0 0 1-20 0c0-5 3-7 5-11 1 3 3 4 5 4-2-4-2-8 0-12z"/>',
    bug: '<ellipse cx="24" cy="27" rx="6" ry="9"/><path d="M18 20c-5-3-9-2-11 1 3 2 7 2 11 1m18-2c5-3 9-2 11 1-3 2-7 2-11 1"/><path d="M20 36l-3 5m11-5l3 5M18 27h-5m16 0h5"/>',
    moon: '<path d="M30 8a14 14 0 1 0 10 24A16 16 0 0 1 30 8z"/>',
    ball: '<circle cx="24" cy="24" r="15"/><path d="M9 24c8-6 22-6 30 0M24 9c-6 8-6 22 0 30"/>',
    lightning: '<path d="M26 6L14 28h8l-4 14 16-24h-9z"/>',
    sword: '<path d="M21 28V12l3-6 3 6v16"/><path d="M15 28h18"/><path d="M24 28v10"/><circle cx="24" cy="41" r="2.5"/>',
    shell: '<path d="M24 40C13 33 8 24 11 15a14 14 0 0 1 26 0c3 9-2 18-13 25z"/><path d="M24 40V9M24 40L14 13M24 40l10-27"/>',
    worm: '<path d="M8 34c4-8 8-8 12-2s8 6 12-2 6-8 8-4"/><circle cx="38" cy="25" r="1.3"/>',
    book: '<path d="M24 12c-4-3-10-4-16-3v26c6-1 12 0 16 3 4-3 10-4 16-3V9c-6-1-12 0-16 3z"/><path d="M24 12v26"/>',
    bed: '<path d="M6 14v24"/><path d="M6 30h36v8"/><path d="M20 30v-5h15a7 7 0 0 1 7 7"/><circle cx="13" cy="25" r="3.5"/>',
    bird: '<path d="M12 30c0-9 6-15 14-15 7 0 11 5 11 11 0 8-6 12-14 12H8l6-6z"/><path d="M37 22l6 2-6 2"/><circle cx="31" cy="20" r="1.3"/><path d="M22 38v4m6-4v4"/>',
    door: '<rect x="14" y="8" width="20" height="32" rx="2"/><circle cx="29" cy="25" r="1.6"/><path d="M10 40h28"/>',
    bell: '<path d="M24 8c-7 0-11 5-11 12v8l-4 6h30l-4-6v-8c0-7-4-12-11-12z"/><path d="M20 38a4 4 0 0 0 8 0"/><path d="M24 5v3"/>',
    ring: '<circle cx="24" cy="28" r="11"/><path d="M18 12l6-6 6 6-6 7z"/>',
    hole: '<ellipse cx="24" cy="30" rx="14" ry="7"/><ellipse cx="24" cy="30" rx="7" ry="3.5"/>',
    cup: '<path d="M10 16h24v12a10 10 0 0 1-10 10h-4a10 10 0 0 1-10-10z"/><path d="M34 18h4a5 5 0 0 1 0 10h-4"/>',
    cake: '<path d="M12 40V26h24v14"/><path d="M8 40h32"/><path d="M12 31c2 2.5 4 2.5 6 0s4-2.5 6 0 4 2.5 6 0 4-2.5 6 0"/><path d="M24 22v-4"/><circle cx="24" cy="14" r="2"/>',
    pan: '<path d="M8 26h26v4a8 8 0 0 1-8 8H16a8 8 0 0 1-8-8z"/><path d="M34 28h10"/>',
    cone: '<path d="M24 8L34 36H14z"/><path d="M10 40h28"/><path d="M19 22h10"/>',
    coat: '<path d="M18 8l6 4 6-4 8 6-4 8-2-2v20H16V20l-2 2-4-8z"/><path d="M24 12v28"/>',
    tent: '<path d="M24 10L6 38h36z"/><path d="M24 18l8 20h-16z"/>',
    bone: '<path d="M16 21c-6-4-12 2-8 7-4 5 2 11 8 7h16c6 4 12-2 8-7 4-5-2-11-8-7z"/>',
    stone: '<path d="M14 38L6 28l6-12 14-6 12 8 4 12-8 8z"/><path d="M12 16l10 8 16-6M22 24l-4 14"/>',
    paper: '<path d="M14 6h14l8 8v28H14z"/><path d="M28 6v8h8"/><path d="M19 22h12M19 28h12M19 34h8"/>',
    wave: '<path d="M8 36c0-14 10-24 22-24 8 0 12 6 12 11s-4 9-9 9c-4 0-7-3-7-7 0-3 2-5 5-5"/><path d="M6 40h36"/>',
    bowl: '<path d="M8 22h32c0 9-7 16-16 16S8 31 8 22z"/><path d="M18 42h12"/><path d="M24 38v4"/>',
    wheel: '<circle cx="24" cy="24" r="15"/><circle cx="24" cy="24" r="4"/><path d="M24 9v11m0 8v11M9 24h11m8 0h11M13 13l8 8m6 6l8 8M35 13l-8 8m-6 6l-8 8"/>',
    sail: '<path d="M22 6v30"/><path d="M22 8c10 4 14 14 14 26H22"/><path d="M22 14c-6 3-9 9-9 20h9"/>',
    boat: '<path d="M8 30h32l-6 10H14z"/><path d="M18 30v-8h12v8"/><path d="M24 22v-6l6 2-6 2"/>',
    horse: '<path d="M12 38V26l4-8 6-4 8 2 4 6 2 6v10"/><path d="M16 38v4m8-4v4m8-4v4M30 16l4-4m-14 6l-4 2"/><circle cx="33" cy="20" r="1.2"/>',
    shoe: '<path d="M8 34h18l8-6 6 4v6H8z"/><path d="M8 34v-8h14v8"/>',
    hand: '<path d="M18 40V24m0 4V16m6 12V14m6 14V16m6 14V20m0 12V20c0-2 3-2 3 0v14c0 6-4 10-10 10h-4c-5 0-9-2-11-6l-4-8c-1-2 2-4 4-2l4 4"/>',
    eye: '<path d="M4 24s7-12 20-12 20 12 20 12-7 12-20 12S4 24 4 24z"/><circle cx="24" cy="24" r="6"/><circle cx="24" cy="24" r="2.5"/>',
    clock: '<circle cx="24" cy="24" r="15"/><path d="M24 14v10l7 4"/>',
    bag: '<path d="M10 18h28v22H10z"/><path d="M17 18v-4a7 7 0 0 1 14 0v4"/><path d="M10 24h28"/>',
    box: '<path d="M8 16l16-8 16 8v16l-16 8-16-8z"/><path d="M8 16l16 8 16-8M24 24v16"/>',
    brush: '<path d="M34 8l6 6-16 16-8 2 2-8z"/><path d="M18 30c-3 0-6 2-6 6 4 0 8-1 10-4"/>',
    corn: '<path d="M18 10c4 0 8 4 8 14s-4 14-8 14-8-4-8-14 4-14 8-14z"/><path d="M26 14c4 2 8 2 12 0-2 6-6 10-12 12"/>',
    hat: '<path d="M8 34h32"/><path d="M14 34V20a10 10 0 0 1 20 0v14"/><path d="M12 26h24"/>',
    drum: '<ellipse cx="24" cy="16" rx="12" ry="5"/><path d="M12 16v16c0 3 5 5 12 5s12-2 12-5V16"/><path d="M12 22l12 10 12-10"/>',
    heart: '<path d="M24 40S8 30 8 20a8 8 0 0 1 16-2 8 8 0 0 1 16 2c0 10-16 20-16 20z"/>',
    crown: '<path d="M8 36l4-20 8 8 4-12 4 12 8-8 4 20z"/><path d="M8 36h32v4H8z"/>',
    note: '<path d="M16 10h20v24"/><path d="M16 34a5 4 0 1 0 0 .1zM36 30a5 4 0 1 0 0 .1z"/><path d="M16 18h20"/>',
    foot: '<path d="M18 8c4 0 7 3 7 7v4l7 8c2 3 2 7-1 10-3 3-8 4-12 2l-5-3c-3-2-4-6-2-9l6-9v-3c0-4 0-7 0-7z"/><circle cx="20" cy="10" r="1.5"/>',
    back: '<path d="M14 8v32"/><path d="M34 16L14 24l20 8"/>',
    mail: '<rect x="6" y="12" width="36" height="24" rx="3"/><path d="M6 15l18 13 18-13"/>',
    tooth: '<path d="M12 18c0-8 5-10 12-10s12 2 12 10c0 6-2 8-3 14-1 5-2 8-4 8s-3-4-5-4-3 4-5 4-3-3-4-8c-1-6-3-8-3-14z"/>',
    cow: '<path d="M10 30V20l4-6h20l4 6v10"/><path d="M14 30v8m20-8v8M10 24h-4m32 0h4"/><ellipse cx="24" cy="30" rx="7" ry="5"/><circle cx="21" cy="29" r="1"/><circle cx="27" cy="29" r="1"/>',
};

/* ---------------- campaign levels (100 handcrafted) ---------------- */
/* Data shape per level: id, question, options, answer, explanation, word, pics, cat.
   question/options/answer/explanation follow the trivia campaign shape; word/pics/cat
   drive the emoji-guess gameplay. Levels 1-100 are static handcrafted data. */
const LEVELS = [
    { id: 1, word: "sunflower", pics: ["sun", "flower"], cat: "Nature", question: "What word do these pictograms form?", options: ["sunflower", "rainflower", "sunlight", "moonflower"], answer: "sunflower", explanation: "A sunflower is a tall plant with a large yellow flower head that turns toward the sun." },
    { id: 2, word: "snowman", pics: ["snowflake", "person"], cat: "Nature", question: "What word do these pictograms form?", options: ["snowman", "rainman", "snowfall", "iceman"], answer: "snowman", explanation: "A snowman is a figure made of packed snow, usually shaped like a person." },
    { id: 3, word: "rainbow", pics: ["raincloud", "arc"], cat: "Nature", question: "What word do these pictograms form?", options: ["rainbow", "rainfall", "raincoat", "sunbow"], answer: "rainbow", explanation: "A rainbow is a colorful arc that appears in the sky when sunlight passes through rain." },
    { id: 4, word: "cupcake", pics: ["cup", "cake"], cat: "Food", question: "What word do these pictograms form?", options: ["cupcake", "pancake", "teacake", "cupboard"], answer: "cupcake", explanation: "A cupcake is a small cake baked in a cup-shaped container." },
    { id: 5, word: "starfish", pics: ["star", "fish"], cat: "Nature", question: "What word do these pictograms form?", options: ["starfish", "sunfish", "swordfish", "goldfish"], answer: "starfish", explanation: "A starfish is a sea animal with a star-shaped body." },
    { id: 6, word: "doorbell", pics: ["door", "bell"], cat: "Things", question: "What word do these pictograms form?", options: ["doorbell", "doorknob", "doorstop", "handbell"], answer: "doorbell", explanation: "A doorbell is a bell or buzzer at a door that visitors press to signal their arrival." },
    { id: 7, word: "keyhole", pics: ["key", "hole"], cat: "Things", question: "What word do these pictograms form?", options: ["keyhole", "keyring", "lockbox", "keynote"], answer: "keyhole", explanation: "A keyhole is the hole in a lock where a key is inserted." },
    { id: 8, word: "firefly", pics: ["flame", "bug"], cat: "Nature", question: "What word do these pictograms form?", options: ["firefly", "housefly", "bedbug", "firebug"], answer: "firefly", explanation: "A firefly is a beetle that produces light from its body at night." },
    { id: 9, word: "bookworm", pics: ["book", "worm"], cat: "Things", question: "What word do these pictograms form?", options: ["bookworm", "earthworm", "bookcase", "hookworm"], answer: "bookworm", explanation: "A bookworm is a person who loves reading books." },
    { id: 10, word: "raincoat", pics: ["raincloud", "coat"], cat: "Things", question: "What word do these pictograms form?", options: ["raincoat", "rainbow", "overcoat", "rainfall"], answer: "raincoat", explanation: "A raincoat is a waterproof coat worn to stay dry in the rain." },
    { id: 11, word: "birdhouse", pics: ["bird", "house"], cat: "Places", question: "What word do these pictograms form?", options: ["birdhouse", "treehouse", "lighthouse", "firehouse"], answer: "birdhouse", explanation: "A birdhouse is a small shelter made for birds to nest in." },
    { id: 12, word: "pancake", pics: ["pan", "cake"], cat: "Food", question: "What word do these pictograms form?", options: ["pancake", "cupcake", "mooncake", "hotcake"], answer: "pancake", explanation: "A pancake is a flat cake made from batter and cooked in a pan." },
    { id: 13, word: "snowball", pics: ["snowflake", "ball"], cat: "Nature", question: "What word do these pictograms form?", options: ["snowball", "fireball", "football", "snowfall"], answer: "snowball", explanation: "A snowball is a ball made of packed snow, often thrown in play." },
    { id: 14, word: "bedbug", pics: ["bed", "bug"], cat: "Nature", question: "What word do these pictograms form?", options: ["bedbug", "firefly", "housefly", "ladybug"], answer: "bedbug", explanation: "A bedbug is a small insect that can live in beds and bite people." },
    { id: 15, word: "sailboat", pics: ["sail", "boat"], cat: "Things", question: "What word do these pictograms form?", options: ["sailboat", "houseboat", "rowboat", "speedboat"], answer: "sailboat", explanation: "A sailboat is a boat propelled by sails using wind power." },
    { id: 16, word: "sunlight", pics: ["sun", "bulb"], cat: "Nature", question: "What word do these pictograms form?", options: ["sunlight", "moonlight", "starlight", "sunrise"], answer: "sunlight", explanation: "Sunlight is the natural light that comes from the sun." },
    { id: 17, word: "keyring", pics: ["key", "ring"], cat: "Things", question: "What word do these pictograms form?", options: ["keyring", "keyhole", "earring", "ringtone"], answer: "keyring", explanation: "A keyring is a ring that holds keys together." },
    { id: 18, word: "housefly", pics: ["house", "bug"], cat: "Nature", question: "What word do these pictograms form?", options: ["housefly", "firefly", "butterfly", "bedbug"], answer: "housefly", explanation: "A housefly is a common fly often found in and around houses." },
    { id: 19, word: "fishbowl", pics: ["fish", "bowl"], cat: "Things", question: "What word do these pictograms form?", options: ["fishbowl", "dustbowl", "fruitbowl", "fishpond"], answer: "fishbowl", explanation: "A fishbowl is a round glass bowl used for keeping pet fish." },
    { id: 20, word: "moonlight", pics: ["moon", "bulb"], cat: "Nature", question: "What word do these pictograms form?", options: ["moonlight", "sunlight", "starlight", "flashlight"], answer: "moonlight", explanation: "Moonlight is the light reflected from the moon." },
    { id: 21, word: "campfire", pics: ["tent", "flame"], cat: "Nature", question: "What word do these pictograms form?", options: ["campfire", "bonfire", "wildfire", "firehouse"], answer: "campfire", explanation: "A campfire is an outdoor fire made at a campsite for warmth or cooking." },
    { id: 22, word: "raindrop", pics: ["raincloud", "drop"], cat: "Nature", question: "What word do these pictograms form?", options: ["raindrop", "snowdrop", "teardrop", "dewdrop"], answer: "raindrop", explanation: "A raindrop is a single drop of rain." },
    { id: 23, word: "treehouse", pics: ["pine", "house"], cat: "Places", question: "What word do these pictograms form?", options: ["treehouse", "birdhouse", "lighthouse", "houseboat"], answer: "treehouse", explanation: "A treehouse is a small house built among the branches of a tree." },
    { id: 24, word: "pineapple", pics: ["pine", "apple"], cat: "Food", question: "What word do these pictograms form?", options: ["pineapple", "crabapple", "applepie", "pinecone"], answer: "pineapple", explanation: "A pineapple is a tropical fruit with sweet yellow flesh and a spiky skin." },
    { id: 25, word: "starlight", pics: ["star", "bulb"], cat: "Nature", question: "What word do these pictograms form?", options: ["starlight", "sunlight", "moonlight", "spotlight"], answer: "starlight", explanation: "Starlight is the light that comes from stars." },
    { id: 26, word: "fireball", pics: ["flame", "ball"], cat: "Nature", question: "What word do these pictograms form?", options: ["fireball", "snowball", "football", "eyeball"], answer: "fireball", explanation: "A fireball is a ball of fire or a very bright meteor." },
    { id: 27, word: "keyboard", pics: ["key", "board"], cat: "Things", question: "What word do these pictograms form?", options: ["keyboard", "surfboard", "cardboard", "clipboard"], answer: "keyboard", explanation: "A keyboard is a set of keys used to type on a computer or typewriter." },
    { id: 28, word: "sunglasses", pics: ["sun", "glasses"], cat: "Things", question: "What word do these pictograms form?", options: ["sunglasses", "eyeglasses", "hourglass", "wineglass"], answer: "sunglasses", explanation: "Sunglasses are glasses with dark lenses that protect eyes from sunlight." },
    { id: 29, word: "watermelon", pics: ["drop", "melon"], cat: "Food", question: "What word do these pictograms form?", options: ["watermelon", "muskmelon", "waterfall", "waterwheel"], answer: "watermelon", explanation: "A watermelon is a large fruit with green rind, red flesh, and black seeds." },
    { id: 30, word: "lighthouse", pics: ["bulb", "house"], cat: "Places", question: "What word do these pictograms form?", options: ["lighthouse", "birdhouse", "firehouse", "treehouse"], answer: "lighthouse", explanation: "A lighthouse is a tower with a bright light that guides ships at sea." },
    { id: 31, word: "earthworm", pics: ["earth", "worm"], cat: "Nature", question: "What word do these pictograms form?", options: ["earthworm", "bookworm", "silkworm", "glowworm"], answer: "earthworm", explanation: "An earthworm is a worm that lives in soil and helps improve it." },
    { id: 32, word: "sandcastle", pics: ["dunes", "castle"], cat: "Places", question: "What word do these pictograms form?", options: ["sandcastle", "sandstone", "castle", "sandpaper"], answer: "sandcastle", explanation: "A sandcastle is a model castle built out of sand, usually at the beach." },
    { id: 33, word: "snowfall", pics: ["snowflake", "falldown"], cat: "Nature", question: "What word do these pictograms form?", options: ["snowfall", "rainfall", "nightfall", "waterfall"], answer: "snowfall", explanation: "Snowfall is the fall of snow from the sky." },
    { id: 34, word: "rainfall", pics: ["raincloud", "falldown"], cat: "Nature", question: "What word do these pictograms form?", options: ["rainfall", "snowfall", "waterfall", "nightfall"], answer: "rainfall", explanation: "Rainfall is the amount of rain that falls in a place over time." },
    { id: 35, word: "flashlight", pics: ["lightning", "bulb"], cat: "Things", question: "What word do these pictograms form?", options: ["flashlight", "sunlight", "moonlight", "spotlight"], answer: "flashlight", explanation: "A flashlight is a small portable electric light held in the hand." },
    { id: 36, word: "swordfish", pics: ["sword", "fish"], cat: "Nature", question: "What word do these pictograms form?", options: ["swordfish", "starfish", "shellfish", "sunfish"], answer: "swordfish", explanation: "A swordfish is a large ocean fish with a long, sword-like bill." },
    { id: 37, word: "houseboat", pics: ["house", "boat"], cat: "Places", question: "What word do these pictograms form?", options: ["houseboat", "sailboat", "rowboat", "steamboat"], answer: "houseboat", explanation: "A houseboat is a boat designed or adapted to be lived in." },
    { id: 38, word: "pinecone", pics: ["pine", "cone"], cat: "Nature", question: "What word do these pictograms form?", options: ["pinecone", "pineapple", "icecream", "snowcone"], answer: "pinecone", explanation: "A pinecone is the woody cone that contains the seeds of a pine tree." },
    { id: 39, word: "waterfall", pics: ["drop", "falldown"], cat: "Nature", question: "What word do these pictograms form?", options: ["waterfall", "rainfall", "snowfall", "nightfall"], answer: "waterfall", explanation: "A waterfall is water falling from a height, such as over a cliff." },
    { id: 40, word: "flowerbed", pics: ["flower", "bed"], cat: "Nature", question: "What word do these pictograms form?", options: ["flowerbed", "flowerpot", "riverbed", "seedbed"], answer: "flowerbed", explanation: "A flowerbed is an area of ground where flowers are grown." },
    { id: 41, word: "surfboard", pics: ["wave", "board"], cat: "Things", question: "What word do these pictograms form?", options: ["surfboard", "keyboard", "cardboard", "snowboard"], answer: "surfboard", explanation: "A surfboard is a long board used for riding ocean waves." },
    { id: 42, word: "mooncake", pics: ["moon", "cake"], cat: "Food", question: "What word do these pictograms form?", options: ["mooncake", "cupcake", "pancake", "fruitcake"], answer: "mooncake", explanation: "A mooncake is a traditional pastry eaten during the Mid-Autumn Festival." },
    { id: 43, word: "firehouse", pics: ["flame", "house"], cat: "Places", question: "What word do these pictograms form?", options: ["firehouse", "lighthouse", "treehouse", "birdhouse"], answer: "firehouse", explanation: "A firehouse is a station where firefighters and fire trucks are based." },
    { id: 44, word: "sunfish", pics: ["sun", "fish"], cat: "Nature", question: "What word do these pictograms form?", options: ["sunfish", "starfish", "swordfish", "shellfish"], answer: "sunfish", explanation: "A sunfish is a large ocean fish known for its round, flat body." },
    { id: 45, word: "bonfire", pics: ["bone", "flame"], cat: "Nature", question: "What word do these pictograms form?", options: ["bonfire", "campfire", "wildfire", "gunfire"], answer: "bonfire", explanation: "A bonfire is a large outdoor fire, often for celebration or burning waste." },
    { id: 46, word: "sandpaper", pics: ["dunes", "paper"], cat: "Things", question: "What word do these pictograms form?", options: ["sandpaper", "newspaper", "wallpaper", "notepaper"], answer: "sandpaper", explanation: "Sandpaper is paper with a rough surface used for smoothing materials." },
    { id: 47, word: "shellfish", pics: ["shell", "fish"], cat: "Nature", question: "What word do these pictograms form?", options: ["shellfish", "starfish", "swordfish", "jellyfish"], answer: "shellfish", explanation: "Shellfish are sea animals with shells, such as clams, crabs, or shrimp." },
    { id: 48, word: "waterwheel", pics: ["drop", "wheel"], cat: "Things", question: "What word do these pictograms form?", options: ["waterwheel", "pinwheel", "cartwheel", "steering"], answer: "waterwheel", explanation: "A waterwheel is a large wheel turned by flowing water to power machinery." },
    { id: 49, word: "nightfall", pics: ["moon", "falldown"], cat: "Nature", question: "What word do these pictograms form?", options: ["nightfall", "waterfall", "snowfall", "rainfall"], answer: "nightfall", explanation: "Nightfall is the time in the evening when it becomes dark." },
    { id: 50, word: "rockstar", pics: ["stone", "star"], cat: "Things", question: "What word do these pictograms form?", options: ["rockstar", "superstar", "popstar", "rockband"], answer: "rockstar", explanation: "A rockstar is a famous rock musician or someone very admired." },
    { id: 51, word: "moonstone", pics: ["moon", "stone"], cat: "Things", question: "What word do these pictograms form?", options: ["moonstone", "sandstone", "gemstone", "keystone"], answer: "moonstone", explanation: "Moonstone is a gem that shows a soft, moon-like glow." },
    { id: 52, word: "sandstone", pics: ["dunes", "stone"], cat: "Nature", question: "What word do these pictograms form?", options: ["sandstone", "moonstone", "limestone", "gravestone"], answer: "sandstone", explanation: "Sandstone is a rock made of sand grains pressed together over time." },
    { id: 53, word: "snowdrop", pics: ["snowflake", "drop"], cat: "Nature", question: "What word do these pictograms form?", options: ["snowdrop", "raindrop", "teardrop", "dewdrop"], answer: "snowdrop", explanation: "A snowdrop is a small white flower that blooms early in spring." },
    { id: 54, word: "earthquake", pics: ["earth", "crack"], cat: "Nature", question: "What word do these pictograms form?", options: ["earthquake", "heartbreak", "landslide", "aftershock"], answer: "earthquake", explanation: "An earthquake is a sudden shaking of the ground caused by movement in Earth's crust." },
    { id: 55, word: "horseshoe", pics: ["horse", "shoe"], cat: "Things", question: "What word do these pictograms form?", options: ["horseshoe", "horseback", "snowshoe", "shoelace"], answer: "horseshoe", explanation: "A horseshoe is a U-shaped metal plate nailed to a horse's hoof for protection." },
    { id: 56, word: "handbag", pics: ["hand", "bag"], cat: "Things", question: "What word do these pictograms form?", options: ["handbag", "backpack", "sandbag", "mailbag"], answer: "handbag", explanation: "A handbag is a small bag carried by hand or on the shoulder." },
    { id: 57, word: "eyeball", pics: ["eye", "ball"], cat: "Things", question: "What word do these pictograms form?", options: ["eyeball", "fireball", "snowball", "football"], answer: "eyeball", explanation: "An eyeball is the round part of the eye inside the eye socket." },
    { id: 58, word: "clockwork", pics: ["clock", "wheel"], cat: "Things", question: "What word do these pictograms form?", options: ["clockwork", "homework", "teamwork", "network"], answer: "clockwork", explanation: "Clockwork refers to the mechanism of gears and springs inside a clock or mechanical device." },
    { id: 59, word: "mailbox", pics: ["mail", "box"], cat: "Things", question: "What word do these pictograms form?", options: ["mailbox", "toolbox", "sandbox", "matchbox"], answer: "mailbox", explanation: "A mailbox is a box where incoming mail is delivered." },
    { id: 60, word: "toothbrush", pics: ["tooth", "brush"], cat: "Things", question: "What word do these pictograms form?", options: ["toothbrush", "hairbrush", "paintbrush", "toothpaste"], answer: "toothbrush", explanation: "A toothbrush is a brush used for cleaning teeth." },
    { id: 61, word: "cornbread", pics: ["corn", "cake"], cat: "Food", question: "What word do these pictograms form?", options: ["cornbread", "shortbread", "gingerbread", "flatbread"], answer: "cornbread", explanation: "Cornbread is bread made from cornmeal." },
    { id: 62, word: "cowbell", pics: ["cow", "bell"], cat: "Things", question: "What word do these pictograms form?", options: ["cowbell", "doorbell", "dumbbell", "bluebell"], answer: "cowbell", explanation: "A cowbell is a bell hung around a cow's neck so its location can be heard." },
    { id: 63, word: "sunhat", pics: ["sun", "hat"], cat: "Things", question: "What word do these pictograms form?", options: ["sunhat", "cowboy", "tophat", "helmet"], answer: "sunhat", explanation: "A sunhat is a hat designed to shade the face and head from the sun." },
    { id: 64, word: "heartbeat", pics: ["heart", "drum"], cat: "Nature", question: "What word do these pictograms form?", options: ["heartbeat", "heartburn", "heartwood", "heartland"], answer: "heartbeat", explanation: "A heartbeat is the regular pulsing movement of the heart." },
    { id: 65, word: "keystone", pics: ["key", "stone"], cat: "Things", question: "What word do these pictograms form?", options: ["keystone", "moonstone", "sandstone", "cobblestone"], answer: "keystone", explanation: "A keystone is the central stone at the top of an arch that holds the other stones in place." },
    { id: 66, word: "footnote", pics: ["foot", "note"], cat: "Things", question: "What word do these pictograms form?", options: ["footnote", "keynote", "banknote", "footstep"], answer: "footnote", explanation: "A footnote is a note printed at the bottom of a page giving extra information." },
    { id: 67, word: "backbone", pics: ["back", "bone"], cat: "Nature", question: "What word do these pictograms form?", options: ["backbone", "wishbone", "jawbone", "tailbone"], answer: "backbone", explanation: "The backbone is the spine, the column of bones supporting the body." },
    { id: 68, word: "horseback", pics: ["horse", "back"], cat: "Things", question: "What word do these pictograms form?", options: ["horseback", "horseshoe", "drawback", "fallback"], answer: "horseback", explanation: "Horseback means on the back of a horse, as in horseback riding." },
    { id: 69, word: "eyedrop", pics: ["eye", "drop"], cat: "Things", question: "What word do these pictograms form?", options: ["eyedrop", "raindrop", "snowdrop", "teardrop"], answer: "eyedrop", explanation: "An eyedrop is a drop of liquid medicine put into the eye." },
    { id: 70, word: "handbell", pics: ["hand", "bell"], cat: "Things", question: "What word do these pictograms form?", options: ["handbell", "doorbell", "cowbell", "dumbbell"], answer: "handbell", explanation: "A handbell is a bell designed to be rung by hand." },
    { id: 71, word: "sunbeam", pics: ["sun", "lightning"], cat: "Nature", question: "What word do these pictograms form?", options: ["sunbeam", "moonbeam", "sunburn", "sunlight"], answer: "sunbeam", explanation: "A sunbeam is a ray of sunlight shining down from the sky." },
    { id: 72, word: "sunburn", pics: ["sun", "flame"], cat: "Nature", question: "What word do these pictograms form?", options: ["sunburn", "sunbeam", "sunrise", "sunset"], answer: "sunburn", explanation: "Sunburn is redness and pain of the skin caused by too much sun exposure." },
    { id: 73, word: "bookcase", pics: ["book", "box"], cat: "Things", question: "What word do these pictograms form?", options: ["bookcase", "bookworm", "suitcase", "briefcase"], answer: "bookcase", explanation: "A bookcase is a piece of furniture with shelves for holding books." },
    { id: 74, word: "rainbird", pics: ["raincloud", "bird"], cat: "Nature", question: "What word do these pictograms form?", options: ["rainbird", "bluebird", "songbird", "blackbird"], answer: "rainbird", explanation: "A rainbird is a bird believed to sing before rain; it can also refer to certain cuckoo species." },
    { id: 75, word: "starboard", pics: ["star", "board"], cat: "Things", question: "What word do these pictograms form?", options: ["starboard", "surfboard", "keyboard", "cardboard"], answer: "starboard", explanation: "Starboard is the right-hand side of a ship or aircraft when facing forward." },
    { id: 76, word: "horsefly", pics: ["horse", "bug"], cat: "Nature", question: "What word do these pictograms form?", options: ["horsefly", "housefly", "firefly", "butterfly"], answer: "horsefly", explanation: "A horsefly is a large biting fly that often feeds on the blood of horses." },
    { id: 77, word: "snowbird", pics: ["snowflake", "bird"], cat: "Nature", question: "What word do these pictograms form?", options: ["snowbird", "bluebird", "songbird", "hummingbird"], answer: "snowbird", explanation: "A snowbird is a person who moves to a warmer place during winter, or a type of bird seen in snow." },
    { id: 78, word: "keynote", pics: ["key", "note"], cat: "Things", question: "What word do these pictograms form?", options: ["keynote", "footnote", "banknote", "denote"], answer: "keynote", explanation: "A keynote is the main idea or central theme of a speech or event." },
    { id: 79, word: "bagpipe", pics: ["bag", "note"], cat: "Things", question: "What word do these pictograms form?", options: ["bagpipe", "windpipe", "drainpipe", "tailpipe"], answer: "bagpipe", explanation: "A bagpipe is a musical instrument with pipes and a bag that the player squeezes." },
    { id: 80, word: "eyeglass", pics: ["eye", "glasses"], cat: "Things", question: "What word do these pictograms form?", options: ["eyeglass", "sunglass", "hourglass", "spyglass"], answer: "eyeglass", explanation: "An eyeglass is a lens for correcting vision, or a single lens worn in front of the eye." },
    { id: 81, word: "moonflower", pics: ["moon", "flower"], cat: "Nature", question: "What word do these pictograms form?", options: ["moonflower", "sunflower", "wallflower", "wildflower"], answer: "moonflower", explanation: "A moonflower is a plant with flowers that open in the evening." },
    { id: 82, word: "firebird", pics: ["flame", "bird"], cat: "Nature", question: "What word do these pictograms form?", options: ["firebird", "snowbird", "bluebird", "songbird"], answer: "firebird", explanation: "A firebird is a mythical bird associated with fire, appearing in many folk tales." },
    { id: 83, word: "cornfield", pics: ["corn", "dunes"], cat: "Nature", question: "What word do these pictograms form?", options: ["cornfield", "cornbread", "battlefield", "airfield"], answer: "cornfield", explanation: "A cornfield is a field where corn is grown." },
    { id: 84, word: "sunbird", pics: ["sun", "bird"], cat: "Nature", question: "What word do these pictograms form?", options: ["sunbird", "snowbird", "songbird", "firebird"], answer: "sunbird", explanation: "A sunbird is a small, brightly colored tropical bird that feeds on nectar." },
    { id: 85, word: "handbook", pics: ["hand", "book"], cat: "Things", question: "What word do these pictograms form?", options: ["handbook", "notebook", "cookbook", "textbook"], answer: "handbook", explanation: "A handbook is a small book giving useful facts or instructions." },
    { id: 86, word: "toothache", pics: ["tooth", "crack"], cat: "Nature", question: "What word do these pictograms form?", options: ["toothache", "headache", "backache", "earache"], answer: "toothache", explanation: "A toothache is pain in or around a tooth." },
    { id: 87, word: "heartwood", pics: ["heart", "pine"], cat: "Nature", question: "What word do these pictograms form?", options: ["heartwood", "hardwood", "firewood", "driftwood"], answer: "heartwood", explanation: "Heartwood is the dense inner part of a tree trunk." },
    { id: 88, word: "moonbeam", pics: ["moon", "lightning"], cat: "Nature", question: "What word do these pictograms form?", options: ["moonbeam", "sunbeam", "moonlight", "laserbeam"], answer: "moonbeam", explanation: "A moonbeam is a ray of light from the moon." },
    { id: 89, word: "backdrop", pics: ["back", "drop"], cat: "Things", question: "What word do these pictograms form?", options: ["backdrop", "raindrop", "snowdrop", "teardrop"], answer: "backdrop", explanation: "A backdrop is a painted background used on a stage, or the setting for an event." },
    { id: 90, word: "hatbox", pics: ["hat", "box"], cat: "Things", question: "What word do these pictograms form?", options: ["hatbox", "mailbox", "toolbox", "matchbox"], answer: "hatbox", explanation: "A hatbox is a box for storing or transporting a hat." },
    { id: 91, word: "footprint", pics: ["foot", "paper"], cat: "Things", question: "What word do these pictograms form?", options: ["footprint", "blueprint", "handprint", "newsprint"], answer: "footprint", explanation: "A footprint is an impression left by a foot on a surface." },
    { id: 92, word: "drumbeat", pics: ["drum", "heart"], cat: "Things", question: "What word do these pictograms form?", options: ["drumbeat", "heartbeat", "backbeat", "upbeat"], answer: "drumbeat", explanation: "A drumbeat is a stroke or rhythm made by a drum." },
    { id: 93, word: "bullseye", pics: ["cow", "eye"], cat: "Things", question: "What word do these pictograms form?", options: ["bullseye", "fisheye", "hawkeye", "buckeye"], answer: "bullseye", explanation: "A bullseye is the center of a target in archery or darts." },
    { id: 94, word: "starship", pics: ["star", "boat"], cat: "Things", question: "What word do these pictograms form?", options: ["starship", "warship", "airship", "flagship"], answer: "starship", explanation: "A starship is a spacecraft designed for travel between stars, often in science fiction." },
    { id: 95, word: "corncob", pics: ["corn", "bone"], cat: "Food", question: "What word do these pictograms form?", options: ["corncob", "cornbread", "popcorn", "cornmeal"], answer: "corncob", explanation: "A corncob is the central core of an ear of corn, where the kernels grow." },
    { id: 96, word: "notebook", pics: ["note", "book"], cat: "Things", question: "What word do these pictograms form?", options: ["notebook", "handbook", "cookbook", "yearbook"], answer: "notebook", explanation: "A notebook is a book of blank pages for writing notes." },
    { id: 97, word: "brainstorm", pics: ["bulb", "raincloud"], cat: "Things", question: "What word do these pictograms form?", options: ["brainstorm", "rainstorm", "sandstorm", "snowstorm"], answer: "brainstorm", explanation: "A brainstorm is a sudden good idea, or a group session for generating ideas." },
    { id: 98, word: "timekeeper", pics: ["clock", "key"], cat: "Things", question: "What word do these pictograms form?", options: ["timekeeper", "gatekeeper", "shopkeeper", "bookkeeper"], answer: "timekeeper", explanation: "A timekeeper is a person who records or keeps track of time." },
    { id: 99, word: "heartbreak", pics: ["heart", "crack"], cat: "Nature", question: "What word do these pictograms form?", options: ["heartbreak", "earthquake", "outbreak", "daybreak"], answer: "heartbreak", explanation: "Heartbreak is overwhelming sadness, especially from losing someone or something loved." },
    { id: 100, word: "handwheel", pics: ["hand", "wheel"], cat: "Things", question: "What word do these pictograms form?", options: ["handwheel", "cartwheel", "pinwheel", "flywheel"], answer: "handwheel", explanation: "A handwheel is a wheel operated by hand to control a machine or mechanism." },
];

/* ---------------- pure helpers ---------------- */
function shuffle(a) {
    const arr = a.slice();
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
}
function norm(s) {
    return String(s).toLowerCase().replace(/[^a-z0-9]/g, "");
}
/* Card is solvable when both icons exist, answer is a reasonable a-z word, and hint can reveal letters. */
function isSolvable(c) {
    return (
        c && Array.isArray(c.pics) && c.pics.length === 2 &&
        c.pics.every((k) => PIC[k]) &&
        /^[a-z]{4,14}$/.test(c.word) &&
        new Set(c.word).size >= 3
    );
}
function seededRng(seed) {
    let t = (seed >>> 0) || 1;
    return function () {
        t += 0x6D2B79F5;
        let x = Math.imul(t ^ (t >>> 15), 1 | t);
        x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
        return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
}
function shuffleSeeded(a, seed) {
    const arr = a.slice();
    const rnd = seededRng(seed);
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(rnd() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
}
const LEVEL_BY_ID = new Map(LEVELS.map((l) => [l.id, l]));
const GENERATOR_POOL = LEVELS.filter(isSolvable);
function cloneLevel(l, id) {
    return {
        id: id == null ? l.id : id,
        word: l.word,
        pics: l.pics.slice(),
        cat: l.cat,
        question: l.question || "What word do these pictograms form?",
        options: Array.isArray(l.options) ? l.options.slice() : [l.word],
        answer: l.answer || l.word,
        explanation: l.explanation || "",
        endless: !!l.endless,
    };
}
/* Level 1-100: handcrafted static data. Level 101+: endless generator from question bank/rules. */
function getEndlessLevel(n) {
    const tier = Math.max(1, n - CAMPAIGN_LEVELS);
    const pool = shuffleSeeded(GENERATOR_POOL, n * 2654435761);
    const pick = pool[(tier - 1) % pool.length];
    const base = cloneLevel(pick, n);
    base.endless = true;
    // Deterministic option shuffle per endless level to keep it fresh while fair.
    const opts = shuffleSeeded(base.options, n * 1013904223 + 17);
    if (!opts.includes(base.answer)) opts[0] = base.answer;
    base.options = opts.slice(0, 4);
    return base;
}
function getLevel(n) {
    const num = Math.max(1, Math.floor(n));
    if (num <= CAMPAIGN_LEVELS) return cloneLevel(LEVEL_BY_ID.get(num) || LEVELS[0], num);
    return getEndlessLevel(num);
}
function levelLabel(n) {
    return n > CAMPAIGN_LEVELS ? `Endless ${n - CAMPAIGN_LEVELS}` : `${n}/${CAMPAIGN_LEVELS}`;
}
function picSvg(key) {
    return '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + PIC[key] + "</svg>";
}

/* ================================================================ */
export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"emoji-guess"), GAME_CSS);
    const { onExit = () => { } } = context;

    const coarse = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    let virtualOpen = coarse; // keyboard virtual otomatis terbuka di perangkat sentuh
    let cheatOpen = false;
    let helpOpen = true; // "How to play" selalu tampil lebih dulu saat game dibuka
    let paused = false;
    let frozen = false;
    let state = null;
    let lastKey = "";
    let progress = loadProgress();
    function bestLabel() {
        const c = Math.max(0, Math.min(CAMPAIGN_LEVELS, progress.highestCleared | 0));
        if (c >= CAMPAIGN_LEVELS) return `100+${Math.max(0, (progress.endlessBest | 0) - CAMPAIGN_LEVELS)}`;
        return String(c);
    }
    function persistProgress() { saveProgress(progress); }
    /* ---------------- shell dari UI kit bersama ---------------- */
    const ui = createGameShell(root, {
      prefix: "eg",
      category: context.category || META.category,
      hud: {
        keys: { score: "cleared" },
        values: { round: "1/" + CAMPAIGN_LEVELS, score: 0, cleared: 0, tries: TRIES, best: bestLabel() },
      },
      info: [
        { raw: '<span class="gui-chip eg-seat" data-seat="0"><span data-name="0">Cleared</span> <b data-score="0">0</b></span>' },
        { raw: '<span class="gui-chip" data-hud="cat"><span class="eg-cat" data-cat>&nbsp;</span></span>' },
        { raw: '<span class="gui-chip"><i class="eg-dotstat"></i><span data-status>Ready</span></span>' },
        { raw: '<span class="gui-chip">HINTS <b data-hud="hints" data-hints>' + HINTS + '</b></span>' },
      ],
      controls: [
        { label: "Hint", icon: "lightbulb", attrs: ' data-hint aria-label="Hint" title="Reveal a letter (?)"' },
        { label: "Keys", icon: "keyboard", attrs: ' data-keys aria-pressed="false" aria-label="Toggle on-screen keyboard" title="On-screen keyboard"' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          const play = mk("div", { class: "eg-play", "data-play": "" }, board);
          mk("div", { class: "eg-pics", "data-pics": "" }, play);
          mk("div", { class: "eg-mask", "data-mask": "" }, play);
          mk("div", { class: "eg-tries", "data-tries": "", "aria-label": "Tries left" }, play);
          const row = mk("div", { class: "eg-row" }, play);
          mk("input", { class: "eg-input", "data-input": "", maxlength: "24", autocomplete: "off", autocapitalize: "off", spellcheck: "false", placeholder: "answer", "aria-label": "Your guess" }, row);
          mk("button", { class: "eg-btn primary", type: "button", "data-act": "submit", text: "Guess" }, row);
          mk("div", { class: "eg-fb", "data-fb": "" }, play);
          const kbd = mk("div", { class: "eg-keys", "data-kbd": "", hidden: "" }, play);
          ["qwertyuiop", "asdfghjkl", "zxcvbnm"].forEach((line, i) => {
            const kr = mk("div", { class: "eg-krow" }, kbd);
            for (const ch of line) mk("button", { type: "button", class: "eg-key", "data-key": ch, text: ch }, kr);
            if (i === 2) {
              mk("button", { type: "button", class: "eg-key wide", "data-key": "back", "aria-label": "Backspace", text: "\u2190" }, kr);
              mk("button", { type: "button", class: "eg-key wide", "data-key": "enter", "aria-label": "Guess", text: "Go" }, kr);
            }
          });
          return {};
        },
      },
      overlays: {
        cheat: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "cheats-close",
          toggles: [
            { key: "cheat", value: "reveal", label: "Reveal answer" },
            { key: "cheat", value: "solve", label: "Solve this card" },
            { key: "cheat", value: "hint", label: "Free letter" },
            { key: "cheat", value: "tries", label: "Refill tries" },
          ],
        },
        over: {
          title: '<span data-ovtitle>Level complete</span>',
          body: '<p data-ovscore></p><p data-ovsub></p>',
          note: "Campaign progress is saved in this browser",
          primary: "Next level", primaryAction: "next-level",
        },
        pause: {
          title: "Paused",
          primary: "Resume", primaryAction: "resume",
        },
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Desktop", items: [
              'Guess the word from the two pictograms. Type it in the input and press <span class="gui-kbd">Enter</span> or Guess.',
              '<span class="gui-kbd">?</span> reveals a letter &middot; <span class="gui-kbd">Backspace</span> deletes a character.',
              '<span class="gui-kbd">H</span> help &middot; <span class="gui-kbd">C</span> cheats &middot; <span class="gui-kbd">P</span>/<span class="gui-kbd">Esc</span> pause &middot; <span class="gui-kbd">R</span> restart.',
            ] },
            { title: "Mobile", items: [
              'Tap <span class="gui-kbd">Keys</span> to toggle the on-screen keyboard, then tap letters and Go.',
            ] },
            { title: "Rules", items: [
              "Campaign: 100 handcrafted emoji puzzle levels, then endless generated levels from 101+.",
              TRIES + " guesses per level and " + HINTS + " hints per level. A missed level reveals the answer and lets you retry.",
              "Clear each level to unlock the next one. Your campaign progress is saved in this browser.",
              "Levels 1-100 are curated and static; level 101+ is generated endlessly from the question bank.",
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
      },
    });

    /* ---------------- refs ---------------- */
    const $ = (s) => root.querySelector(s);
    const statusEl = $("[data-status]");
    const seatEl = $('[data-seat="0"]');
    const scoreEls = [$('[data-hud="score"]'), $('[data-score="0"]')].filter(Boolean);
    const roundEl = $('[data-hud="round"]'), catEl = $("[data-cat]");
    const triesNumEl = $('[data-hud="tries"]'), hintsEl = $("[data-hints]"), bestEl = $('[data-hud="best"]');
    const picsEl = $("[data-pics]"), maskEl = $("[data-mask]"), triesEl = $("[data-tries]");
    const inputEl = $("[data-input]"), guessBtn = $('[data-act="submit"]'), fbEl = $("[data-fb]");
    const kbdEl = $("[data-kbd]"), hintBtn = $("[data-hint]"), keysBtn = $("[data-keys]"), restartBtn = $("[data-restart]");
    const pauseBtnEl = $("[data-pause]");
    const ov = {
        cheat: $('[data-ov="cheat"]'), over: $('[data-ov="over"]'),
        pause: $('[data-ov="pause"]'), help: $('[data-ov="help"]'),
    };
    const ovTitle = $("[data-ovtitle]"), ovScore = $("[data-ovscore]"), ovSub = $("[data-ovsub]");
    const ovNextBtn = $('[data-ov="over"] [data-act="next-level"]');
    const ovOverNote = $('[data-ov="over"] .gui-note');
    const cheatBtns = {
        reveal: $('[data-cheat="reveal"]'), solve: $('[data-cheat="solve"]'),
        hint: $('[data-cheat="hint"]'), tries: $('[data-cheat="tries"]'),
    };

    /* ---------------- timers (bisa dibekukan saat pause/help/cheats) ---------------- */
    const timers = new Map();
    let timerSeq = 0;
    function armTimer(rec) {
        rec.startedAt = Date.now();
        rec.handle = setTimeout(() => {
            timers.delete(rec.id);
            rec.handle = 0;
            if (!frozen) rec.fn();
        }, Math.max(0, rec.remaining));
    }
    function after(ms, fn) {
        const id = ++timerSeq;
        const rec = { id, fn, remaining: ms, startedAt: 0, handle: 0 };
        timers.set(id, rec);
        if (!frozen) armTimer(rec); // saat beku, timer baru dipasang saat resume
    }
    function clearTimers() {
        for (const rec of timers.values()) if (rec.handle) clearTimeout(rec.handle);
        timers.clear();
    }
    function freezeTimers() {
        for (const rec of timers.values()) {
            if (!rec.handle) continue;
            clearTimeout(rec.handle);
            rec.handle = 0;
            rec.remaining = Math.max(0, rec.remaining - (Date.now() - rec.startedAt));
        }
    }
    function resumeTimers() {
        for (const rec of timers.values()) if (!rec.handle) armTimer(rec);
    }
    function syncFreeze() {
        const next = paused || helpOpen || cheatOpen;
        if (next === frozen) return;
        frozen = next;
        if (frozen) freezeTimers();
        else resumeTimers();
    }

    /* ---------------- overlay / mode toggles ---------------- */
    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatOpen = false;
        syncFreeze();
        render();
    }
    function toggleCheats(on) {
        cheatOpen = typeof on === "boolean" ? on : !cheatOpen;
        if (cheatOpen) { helpOpen = false; paused = false; }
        syncFreeze();
        render();
    }
    function togglePause(on) {
        paused = typeof on === "boolean" ? on : !paused;
        if (paused) { cheatOpen = false; helpOpen = false; }
        syncFreeze();
        render();
    }
    function syncOverlays() {
        const over = Boolean(state && state.phase === "over");
        ov.over.hidden = !over || cheatOpen || helpOpen || paused;
        ov.cheat.hidden = !cheatOpen || helpOpen || paused;
        ov.pause.hidden = !paused || cheatOpen || helpOpen;
        ov.help.hidden = !helpOpen;
        keysBtn.setAttribute("aria-pressed", virtualOpen ? "true" : "false");
        const label = pauseBtnEl.querySelector(".gui-btn-label");
        if (label) label.textContent = paused ? "Resume" : "Pause";
        pauseBtnEl.setAttribute("aria-label", paused ? "Resume" : "Pause");
        pauseBtnEl.title = paused ? "Resume (P)" : "Pause (P)";
    }
    function restartGame() {
        paused = false;
        helpOpen = false;
        cheatOpen = false;
        syncFreeze();
        submitAction({ type: "restart" });
    }

    /* ---------------- render ---------------- */
    function render() {
        kbdEl.hidden = !virtualOpen;
        if (!state) {
            statusEl.textContent = "Loading…";
            triesNumEl.textContent = "—";
            hintsEl.textContent = "—";
            bestEl.textContent = bestLabel();
            inputEl.disabled = true; guessBtn.disabled = true; hintBtn.disabled = true;
            restartBtn.disabled = true;
            kbdEl.classList.add("off");
            syncOverlays();
            return;
        }
        const card = state.card;
        const mine = state.phase === "play" && !state.lock && !frozen;

        statusEl.textContent = frozen ? "Paused"
            : state.phase === "over" ? (state.overKind === "failed" ? "Level failed" : "Level cleared")
                : state.lock ? "Next level…"
                    : "Your turn";

        for (const el of scoreEls) el.textContent = String(state.cleared);
        seatEl.classList.toggle("on", state.phase === "play" && mine);
        triesNumEl.textContent = String(state.tries);
        hintsEl.textContent = String(state.hints);
        bestEl.textContent = bestLabel();
        roundEl.textContent = levelLabel(state.levelNum);
        catEl.textContent = card.cat;
        picsEl.innerHTML =
            '<div class="eg-pic">' + picSvg(card.pics[0]) + "</div>" +
            '<div class="eg-plus">+</div>' +
            '<div class="eg-pic">' + picSvg(card.pics[1]) + "</div>";

        const rev = new Set(state.revealed);
        maskEl.innerHTML = card.word.split("").map((ch) =>
            '<span class="eg-slot' + (rev.has(ch) ? " on" : "") + '">' + (rev.has(ch) ? ch : "") + "</span>"
        ).join("");
        triesEl.innerHTML = Array.from({ length: TRIES }, (_, i) =>
            '<span class="eg-dot' + (i < state.tries ? " on" : "") + '"></span>'
        ).join("");

        inputEl.disabled = !mine;
        inputEl.placeholder = mine ? "answer" : "—";
        guessBtn.disabled = !mine;
        hintBtn.disabled = !mine || state.hints <= 0;
        const hintLabel = hintBtn.querySelector(".gui-btn-label");
        if (hintLabel) hintLabel.textContent = "Hint · " + state.hints;
        hintBtn.setAttribute("aria-label", "Reveal a letter, " + state.hints + " left");
        hintBtn.title = "Reveal a letter, " + state.hints + " left (?)";
        restartBtn.disabled = false;
        kbdEl.classList.toggle("off", !mine);
        // Cheat buttons stay active while cheat panel is open (it freezes timers).
        for (const k in cheatBtns) cheatBtns[k].disabled = state.phase !== "play" || state.lock || (frozen && !cheatOpen);

        fbEl.textContent = state.fb ? state.fb.text : "";
        fbEl.className = "eg-fb" + (state.fb && state.fb.tone !== "info" ? " " + state.fb.tone : "");

        const key = state.nonce + ":" + state.levelNum;
        if (key !== lastKey) {
            lastKey = key;
            inputEl.value = "";
            if (mine && !coarse) { try { inputEl.focus({ preventScroll: true }); } catch (e) { } }
        }

        if (state.phase === "over") {
            if (cheatOpen || paused) { cheatOpen = false; paused = false; syncFreeze(); }
            const cleared = state.overKind !== "failed";
            const endless = state.levelNum > CAMPAIGN_LEVELS;
            const milestone = cleared && state.levelNum === CAMPAIGN_LEVELS;
            ovTitle.textContent = state.overKind === "failed" ? "Level failed"
                : milestone ? "Campaign complete!"
                    : endless ? "Endless level cleared!" : "Level cleared!";
            ovScore.textContent = cleared
                ? `Level ${levelLabel(state.levelNum)} cleared · Total cleared: ${state.cleared}`
                : `Answer: ${card.word} · Level ${levelLabel(state.levelNum)}`;
            const explain = card.explanation ? ` ${card.explanation}` : "";
            ovSub.textContent = (cleared ? `Correct: ${card.word}.` : "Try again when ready.") + explain + (state.cheated ? " · cheats used" : "");
            if (ovNextBtn) {
                ovNextBtn.textContent = cleared ? (milestone ? "Start endless" : "Next level") : "Retry level";
                ovNextBtn.dataset.act = cleared ? "next-level" : "retry-level";
            }
            if (ovOverNote) {
                ovOverNote.textContent = milestone
                    ? "You cleared all 100 handcrafted levels. Level 101+ is endless generated from the question bank."
                    : "Campaign progress is saved in this browser.";
            }
        } else {
            if (ovNextBtn) { ovNextBtn.textContent = "Next level"; ovNextBtn.dataset.act = "next-level"; }
            if (ovOverNote) ovOverNote.textContent = "Campaign progress is saved in this browser.";
        }
        syncOverlays();
    }

    function publish() {
        render();
    }

    /* ---------------- game setup ---------------- */
    function loadLevel(levelNum, opts = {}) {
        clearTimers();
        const n = Math.max(1, Math.floor(levelNum));
        const card = getLevel(n);
        state = {
            nonce: Math.random().toString(36).slice(2),
            phase: "play",
            levelNum: n,
            card,
            tries: TRIES,
            revealed: [],
            cleared: opts.cleared != null ? opts.cleared : (state ? state.cleared : 0),
            hints: HINTS,
            lock: false,
            fb: { tone: "info", text: opts.text || (n === 1 ? "Guess the word from the two pictograms" : `Level ${levelLabel(n)} — guess the word`) },
            cheated: false,
            overKind: null,
        };
        publish();
    }

    function newGame() {
        progress = loadProgress();
        const clearedBase = Math.max(0, progress.highestCleared | 0);
        let resume = Math.min(CAMPAIGN_LEVELS, clearedBase) + 1;
        if (clearedBase >= CAMPAIGN_LEVELS) resume = Math.max(CAMPAIGN_LEVELS + 1, (progress.endlessBest | 0));
        resume = Math.max(1, resume);
        loadLevel(resume, { cleared: clearedBase, text: `Level ${levelLabel(resume)} — guess the word from the two pictograms` });
    }

    function restartLevel() {
        if (!state) { newGame(); return; }
        loadLevel(state.levelNum, { cleared: state.cleared, text: `Restarted level ${levelLabel(state.levelNum)}` });
    }

    function nextLevel() {
        if (!state) { newGame(); return; }
        const n = Math.max(1, state.levelNum + 1);
        loadLevel(n, { cleared: state.cleared, text: `Level ${levelLabel(n)} — guess the word` });
    }

    function retryLevel() {
        if (!state) { newGame(); return; }
        loadLevel(state.levelNum, { cleared: state.cleared, text: `Try again — level ${levelLabel(state.levelNum)}` });
    }

    function recordClear() {
        if (!state) return;
        const n = state.levelNum;
        if (n <= CAMPAIGN_LEVELS) {
            progress.highestCleared = Math.max(progress.highestCleared | 0, n);
        } else {
            progress.highestCleared = Math.max(progress.highestCleared | 0, CAMPAIGN_LEVELS);
            progress.endlessBest = Math.max(progress.endlessBest | 0, n);
        }
        persistProgress();
    }

    function completeLevel(success) {
        if (!state) return;
        state.phase = "over";
        state.lock = false;
        state.overKind = success ? "cleared" : "failed";
        if (success) {
            state.cleared++;
            recordClear();
        }
        publish();
    }

    function revealLetter(card) {
        const hidden = [...new Set(card.word)].filter((ch) => !state.revealed.includes(ch));
        if (!hidden.length) return false;
        state.revealed.push(hidden[Math.floor(Math.random() * hidden.length)]);
        return true;
    }

    function failCard(card, text) {
        state.tries = 0;
        state.revealed = [...card.word];
        state.lock = true;
        state.fb = { tone: "bad", text };
        publish();
        after(1400, () => completeLevel(false));
    }

    /* ---------------- reducer (singleplayer) ---------------- */
    function applyAction(action) {
        if (!state || !action || typeof action !== "object") return;
        if (action.type === "restart") { restartLevel(); return; }
        if (action.type === "next-level") { nextLevel(); return; }
        if (action.type === "retry-level") { retryLevel(); return; }
        if (state.phase !== "play") return;
        const card = state.card;
        if (action.type === "cheat") { applyCheat(action.id, card); return; }
        if (state.lock || frozen) return;

        if (action.type === "guess") {
            const v = norm(action.value);
            if (!v) return;
            if (v === norm(card.word)) {
                state.revealed = [...card.word];
                state.lock = true;
                state.fb = { tone: "good", text: "Correct — “" + card.word + "”" };
                publish();
                after(900, () => completeLevel(true));
            } else {
                state.tries--;
                if (state.tries <= 0) {
                    failCard(card, "Missed — it was “" + card.word + "”");
                } else {
                    state.fb = { tone: "bad", text: "Not it — " + state.tries + " tries left" };
                    publish();
                }
            }
        } else if (action.type === "hint") {
            if (state.hints <= 0) return;
            if (!revealLetter(card)) return;
            state.hints--;
            state.fb = { tone: "info", text: "Revealed a letter" };
            publish();
        } else if (action.type === "giveup") {
            failCard(card, "Gave up — it was “" + card.word + "”");
        }
    }

    function applyCheat(id, card) {
        if (state.lock || paused || helpOpen) return;
        if (id === "reveal") {
            state.revealed = [...card.word];
        } else if (id === "hint") {
            if (!revealLetter(card)) return;
        } else if (id === "tries") {
            state.tries = TRIES;
        } else if (id === "solve") {
            state.revealed = [...card.word];
            state.lock = true;
            state.cheated = true;
            state.fb = { tone: "good", text: "Solved “" + card.word + "” (cheat)" };
            publish();
            after(900, () => completeLevel(true));
            return;
        } else {
            return;
        }
        state.cheated = true;
        const label = { reveal: "answer revealed", hint: "free letter", tries: "tries refilled" }[id];
        state.fb = { tone: "info", text: "Cheat: " + label };
        publish();
    }

    function submitAction(action) {
        applyAction(action);
    }

    /* ---------------- input helpers ---------------- */
    function typeChar(ch) {
        if (frozen || inputEl.disabled) return;
        if (inputEl.value.length < 24) inputEl.value += ch;
        if (!coarse) { try { inputEl.focus({ preventScroll: true }); } catch (e) { } }
    }
    function syncInputMode() {
        // Saat keyboard virtual aktif di layar sentuh, sembunyikan keyboard OS.
        inputEl.readOnly = coarse && virtualOpen;
        inputEl.setAttribute("inputmode", coarse && virtualOpen ? "none" : "text");
    }
    function handleEscape() {
        if (helpOpen) toggleHelp(false);
        else if (cheatOpen) toggleCheats(false);
        else if (paused) togglePause(false);
        else if (virtualOpen && coarse) { virtualOpen = false; syncInputMode(); render(); }
        else { try { inputEl.blur(); } catch (e) { } }
    }

    /* ---------------- events: mouse + keyboard fisik + tombol virtual ---------------- */
    function handleClick(event) {
        const t = event.target;
        if (!t || !t.closest) return;
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-cheats]")) { toggleCheats(); return; }
        if (t.closest("[data-cheats-close]")) { toggleCheats(false); return; }
        if (t.closest("[data-pause]")) { togglePause(); return; }
        if (t.closest("[data-resume]")) { togglePause(false); return; }
        if (t.closest("[data-restart]")) { restartGame(); return; }
        if (t.closest("[data-hint]")) { submitAction({ type: "hint" }); return; }
        if (t.closest("[data-keys]")) { virtualOpen = !virtualOpen; syncInputMode(); render(); return; }
        const kb = t.closest("[data-key]");
        if (kb) {
            if (!inputEl.disabled && !frozen) {
                const k = kb.dataset.key;
                if (k === "enter") submitAction({ type: "guess", value: inputEl.value });
                else if (k === "back") inputEl.value = inputEl.value.slice(0, -1);
                else typeChar(k);
            }
            return;
        }
        const ch = t.closest("[data-cheat]");
        if (ch) { if (cheatOpen && !paused && !helpOpen) submitAction({ type: "cheat", id: ch.dataset.cheat }); return; }
        const btn = t.closest("[data-act]");
        if (!btn) return;
        const a = btn.dataset.act;
        if (a === "submit") submitAction({ type: "guess", value: inputEl.value });
        else if (a === "restart") submitAction({ type: "restart" });
        else if (a === "next-level") submitAction({ type: "next-level" });
        else if (a === "retry-level") submitAction({ type: "retry-level" });
    }

    function onInputKey(e) {
        if (e.key === "Enter") {
            e.preventDefault();
            if (!frozen) submitAction({ type: "guess", value: inputEl.value });
        } else if (e.key === "Escape") {
            e.preventDefault();
            handleEscape();
        } else if (inputEl.readOnly && e.key.length === 1 && /[a-z0-9 ]/i.test(e.key)) {
            e.preventDefault();
            typeChar(e.key.toLowerCase());
        }
    }

    function onDocKey(e) {
        if (e.target === inputEl) return; // input owns typing + its own Enter/Esc
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        const k = e.key, code = e.code || "";
        const is = (letter) => code === "Key" + letter || k === letter.toLowerCase() || k === letter.toUpperCase();
        /* prioritas: help -> cheats -> pause/Escape -> aksi game */
        if (is("H")) { e.preventDefault(); toggleHelp(); return; }
        if (is("C")) { e.preventDefault(); if (!helpOpen && !paused) toggleCheats(); return; }
        if (is("P") || k === "Escape") {
            e.preventDefault();
            if (k === "Escape") handleEscape();
            else togglePause();
            return;
        }
        if (is("R")) { e.preventDefault(); restartGame(); return; }
        if (!state || frozen) return;
        if (state.phase === "over") {
            if (k === "Enter") {
                e.preventDefault();
                submitAction({ type: state.overKind === "failed" ? "retry-level" : "next-level" });
            }
            return;
        }
        if (k === "?") { e.preventDefault(); submitAction({ type: "hint" }); return; }
        if (inputEl.disabled) return;
        if (k === "Enter") { e.preventDefault(); submitAction({ type: "guess", value: inputEl.value }); }
        else if (k === "Backspace") { e.preventDefault(); inputEl.value = inputEl.value.slice(0, -1); }
        else if (k.length === 1 && /[a-z0-9 ]/i.test(k)) {
            e.preventDefault();
            typeChar(k.toLowerCase());
        }
    }

    root.addEventListener("click", handleClick);
    inputEl.addEventListener("keydown", onInputKey);
    document.addEventListener("keydown", onDocKey);
    syncInputMode();

    /* ---------------- wiring: singleplayer ---------------- */
    syncFreeze(); // bantuan awal ikut membekukan timer sebelum state dibuat
    newGame();
    render();

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"emoji-guess"));
            clearTimers();
            root.removeEventListener("click", handleClick);
            inputEl.removeEventListener("keydown", onInputKey);
            document.removeEventListener("keydown", onDocKey);
            root.replaceChildren();
        },
    };
}
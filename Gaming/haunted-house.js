/* ==== games/haunted-house.js ==== */
/*
  Haunted House - realtime 2D side-scroll escape (template module).
  1. META.id must equal the file name without .js  ->  haunted-house.js
  2. All game logic lives in mount(root, context).
  3. After editing run: node tools/build-games-manifest.mjs
*/

export const META = {
    id: "haunted-house",
    name: "Haunted House",
    category: "adventure",
    catLabel: "Adventure",
    desc: "Explore a dark side-view house, find 4 code clues, keep your light alive and escape the ghost.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="39" cy="9" r="3.5"/><path d="M6 24L24 8l18 16"/><path d="M9 23v19h30V23"/><path d="M20 42V31a4 4 0 0 1 8 0v11"/><path d="M14 16v6M34 16v6"/></svg>',
    bg: ["#e9d5ff", "#a855f7"],
    bestKey: "hauntedHouseBestTime",
};

import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- haunted-house (.hh-) — papan & gameplay ---- */
.game-app[data-hh]{color:var(--gui-ink);font:600 11px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace;-webkit-user-select:none;user-select:none}
.game-app[data-hh] [data-board] .gui-board-top{z-index:3}
.game-app[data-hh] [data-board] .gui-ov{z-index:4}
.game-app[data-hh].game-fill>.game-panel.hh-panel[data-board]{position:relative;display:block;flex:1 1 auto;min-height:320px;width:100%;padding:56px 0 0;border:1px solid var(--gui-line);border-radius:12px;overflow:hidden;background:#080c14;box-sizing:border-box}
.game-app[data-hh].game-fill>.game-panel.hh-panel[data-board]:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px)}
.hh-canvas{display:block;width:100%;height:100%;touch-action:none}
.hh-panel:has(.gui-ov:not([hidden]))>.hh-canvas{position:absolute;left:0;top:calc(50% + 28px);width:100%;height:auto;aspect-ratio:16/9;transform:translateY(-50%)}
.hh-toast{position:absolute;left:50%;top:62px;z-index:5;transform:translateX(-50%);max-width:86%;padding:7px 14px;border:1px solid #46536f;border-radius:999px;background:#111831ee;color:#e7eaf2;font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;pointer-events:none;opacity:0;transition:opacity .18s}
.hh-flash{position:absolute;inset:0;z-index:3;pointer-events:none;opacity:0;background:radial-gradient(circle at 50% 50%,rgba(248,113,113,.12),rgba(127,29,29,.78))}
.hh-batt{display:inline-block;vertical-align:middle;width:54px;height:5px;border-radius:3px;overflow:hidden;background:var(--gui-line)}
.hh-batt i{display:block;height:100%;width:100%;background:#22d3ee;transition:width .15s linear}
.hh-dot{display:inline-block;flex:none;width:8px;height:8px;border-radius:50%}
.hh .gui-card{font:600 11px/1.6 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--gui-ink)}
.hh-list{margin:0;padding-left:18px;text-align:left;color:var(--gui-ink);font-size:12px;line-height:1.8}
.hh-list b{color:var(--gui-accent)}
.hh-digits{display:flex;justify-content:center;gap:8px;margin:0 0 12px}
.hh-digits span{display:grid;place-items:center;width:42px;height:50px;border:1px solid var(--gui-line);border-radius:10px;background:var(--gui-surface-soft);color:var(--gui-ink);font-size:22px;font-weight:700;font-variant-numeric:tabular-nums}
.hh-pad{display:grid;grid-template-columns:repeat(3,minmax(0,64px));gap:8px;justify-content:center;margin-top:8px}
.hh-pad button{min-height:44px;border:1px solid var(--gui-line);border-radius:9px;background:var(--gui-surface);color:var(--gui-ink);font:inherit;font-size:15px;font-weight:700;cursor:pointer}
.hh-pad button:hover{border-color:var(--gui-accent)}
@keyframes hhShake{0%,100%{transform:translateX(0)}25%{transform:translateX(-6px)}75%{transform:translateX(6px)}}
.hh-shake{animation:hhShake .36s ease}
.game-app[data-hh].touch>.gui-pad.custom-pad{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:0;padding:10px 14px;border:1px solid var(--gui-line);border-radius:12px;background:var(--gui-surface)}
.hh-touch-layout{display:flex;align-items:center;justify-content:space-between;gap:12px;width:100%}
.hh-dpad{display:grid;grid-template-columns:repeat(3,46px);grid-template-rows:repeat(3,44px);gap:4px}
.hh-row{display:contents}
.hh-dpad [data-vk="u"]{grid-area:1/2}
.hh-dpad [data-vk="l"]{grid-area:2/1}
.hh-dpad [data-vk="d"]{grid-area:3/2}
.hh-dpad [data-vk="r"]{grid-area:2/3}
.hh-acts{display:flex;gap:8px}
.hh-acts [data-va="match"]{color:var(--gui-amber);border-color:var(--gui-amber)}
.hh-acts [data-va="flash"]{color:#22d3ee;border-color:#22d3ee}
.hh-acts [data-va="interact"]{color:var(--gui-accent);border-color:var(--gui-accent)}
@media (pointer:coarse){.game-app[data-hh]>.gui-pad.custom-pad{display:flex}}
@media (max-width:640px){
  .game-app[data-hh].game-fill>.game-panel.hh-panel[data-board]{padding-top:108px;border-radius:10px;min-height:260px}
  .game-app[data-hh].game-fill>.game-panel.hh-panel[data-board]:has(.gui-ov:not([hidden])){min-height:min(70dvh,620px)}
  .hh-panel:has(.gui-ov:not([hidden]))>.hh-canvas{top:calc(50% + 54px)}
  .hh-dpad{grid-template-columns:repeat(3,42px);grid-template-rows:repeat(3,42px);gap:3px}
  .hh-acts .gui-key{width:56px;height:56px}
  .hh-toast{top:114px;font-size:10px}
}
@media (prefers-reduced-motion:reduce){.hh-shake{animation:none}.hh-batt i,.hh-toast{transition:none}}
`;


/* ================= pure helpers (also used by tests) ================= */

const VIEW_W = 960, VIEW_H = 540, WORLD_H = 600;
const FLOOR_Y = [110, 250, 390, 530];        // attic, upper, ground, basement
const ROOM_H = 118;
const GAME_SECONDS = 240;
const NERVES = 3;
const PLAYER_SPEED = 175;
const STAIR_SPEED = 0.9;                     // stair progress per second
const GHOST_HUNT = 102, GHOST_ROAM = 62, GHOST_FLEE = 155;
const CHASE_P = 0.7;
const DORM_S = 5;                            // head start when the coin toss favors players
const INV_S = 2.5;
const MATCH_S = 8;
const BATTERY_DRAIN = 2.4;                   // % per second while the torch is on
const CATCH_R = 26;
const STAIR_HALF = 35;                       // half horizontal run of a staircase
const CLUE_KINDS = ["books", "clock", "roses", "calendar"];

const STORAGE_KEY = "hauntedHouseCampaign_v1";
const PROGRESS_SCHEMA = 1;
const CAMPAIGN_LEVELS = 100;
const ENDLESS_BASE = CAMPAIGN_LEVELS + 1;

function loadProgress() {
    try {
        const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
        if (raw && raw.schemaVersion === PROGRESS_SCHEMA) {
            return {
                schemaVersion: PROGRESS_SCHEMA,
                maxUnlocked: Math.max(1, Math.min(ENDLESS_BASE + 999, raw.maxUnlocked | 0)),
                bestTimes: raw.bestTimes && typeof raw.bestTimes === "object" ? raw.bestTimes : {},
            };
        }
    } catch (e) { /* ignore */ }
    // Old random/best-time progress is intentionally not migrated into campaign.
    return { schemaVersion: PROGRESS_SCHEMA, maxUnlocked: 1, bestTimes: {} };
}
function saveProgress(p) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(p)); } catch (e) { /* ignore */ }
}

const LEVELS = [
  {"id":1,"name":"Foyer Whispers","objective":"Gather all clues, find the key, and escape.","seed":107919,"time":259,"nerves":3,"rooms":{"attic":3,"upper":4,"ground":4,"basement":3},"doors":{"openChance":0.279},"lamps":{"startLitChance":0.219},"ghost":{"hunt":89,"roam":55,"flee":170,"dorm":5.5,"chaseP":0.58,"repathHunt":[0.7,0.42],"repathRoam":[1.1,0.55]},"items":{"batteries":3,"matches":3,"salts":2},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":2,"name":"Dusty Hall","objective":"Find 4 clues and escape the front door.","seed":115838,"time":258,"nerves":3,"rooms":{"attic":3,"upper":4,"ground":4,"basement":3},"doors":{"openChance":0.278},"lamps":{"startLitChance":0.218},"ghost":{"hunt":89,"roam":55,"flee":169,"dorm":5.4,"chaseP":0.58,"repathHunt":[0.69,0.41],"repathRoam":[1.09,0.55]},"items":{"batteries":3,"matches":3,"salts":2},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":3,"name":"Creaking Stairs","objective":"Escape the house with the full code.","seed":123757,"time":257,"nerves":3,"rooms":{"attic":3,"upper":4,"ground":4,"basement":3},"doors":{"openChance":0.276},"lamps":{"startLitChance":0.217},"ghost":{"hunt":90,"roam":56,"flee":169,"dorm":5.4,"chaseP":0.59,"repathHunt":[0.69,0.41],"repathRoam":[1.09,0.55]},"items":{"batteries":3,"matches":3,"salts":2},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":4,"name":"Flicker","objective":"Find 4 clues and escape the front door.","seed":131676,"time":256,"nerves":3,"rooms":{"attic":3,"upper":4,"ground":4,"basement":3},"doors":{"openChance":0.275},"lamps":{"startLitChance":0.216},"ghost":{"hunt":90,"roam":56,"flee":169,"dorm":5.4,"chaseP":0.59,"repathHunt":[0.69,0.41],"repathRoam":[1.08,0.54]},"items":{"batteries":3,"matches":3,"salts":2},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":5,"name":"Cold Draft","objective":"Find 4 clues and escape the front door.","seed":139595,"time":256,"nerves":3,"rooms":{"attic":3,"upper":4,"ground":4,"basement":3},"doors":{"openChance":0.274},"lamps":{"startLitChance":0.215},"ghost":{"hunt":91,"roam":56,"flee":168,"dorm":5.3,"chaseP":0.59,"repathHunt":[0.68,0.41],"repathRoam":[1.08,0.54]},"items":{"batteries":3,"matches":3,"salts":2},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":6,"name":"Locked Memory","objective":"Find 4 clues and escape the front door.","seed":147514,"time":255,"nerves":3,"rooms":{"attic":3,"upper":4,"ground":4,"basement":3},"doors":{"openChance":0.273},"lamps":{"startLitChance":0.214},"ghost":{"hunt":91,"roam":56,"flee":168,"dorm":5.3,"chaseP":0.59,"repathHunt":[0.68,0.41],"repathRoam":[1.08,0.54]},"items":{"batteries":3,"matches":3,"salts":2},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":7,"name":"Pale Portrait","objective":"Uncover the code and flee before the ghost closes in.","seed":155433,"time":254,"nerves":3,"rooms":{"attic":3,"upper":4,"ground":4,"basement":3},"doors":{"openChance":0.272},"lamps":{"startLitChance":0.213},"ghost":{"hunt":92,"roam":57,"flee":168,"dorm":5.3,"chaseP":0.6,"repathHunt":[0.68,0.41],"repathRoam":[1.07,0.54]},"items":{"batteries":3,"matches":3,"salts":2},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":8,"name":"Shuttered Room","objective":"Escape the house with the full code.","seed":163352,"time":253,"nerves":3,"rooms":{"attic":3,"upper":4,"ground":4,"basement":3},"doors":{"openChance":0.27},"lamps":{"startLitChance":0.212},"ghost":{"hunt":92,"roam":57,"flee":167,"dorm":5.2,"chaseP":0.6,"repathHunt":[0.68,0.41],"repathRoam":[1.07,0.54]},"items":{"batteries":3,"matches":3,"salts":2},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":9,"name":"Echoes","objective":"Find the clues in the dark and unlock your way out.","seed":171271,"time":252,"nerves":3,"rooms":{"attic":3,"upper":4,"ground":4,"basement":3},"doors":{"openChance":0.269},"lamps":{"startLitChance":0.211},"ghost":{"hunt":93,"roam":57,"flee":167,"dorm":5.2,"chaseP":0.6,"repathHunt":[0.67,0.4],"repathRoam":[1.06,0.53]},"items":{"batteries":3,"matches":3,"salts":2},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":10,"name":"First Escape","objective":"Find the clues in the dark and unlock your way out.","seed":179190,"time":251,"nerves":3,"rooms":{"attic":3,"upper":4,"ground":4,"basement":3},"doors":{"openChance":0.268},"lamps":{"startLitChance":0.21},"ghost":{"hunt":94,"roam":57,"flee":167,"dorm":5.2,"chaseP":0.6,"repathHunt":[0.67,0.4],"repathRoam":[1.06,0.53]},"items":{"batteries":3,"matches":3,"salts":2},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":11,"name":"Shadow Pantry","objective":"Gather all clues, find the key, and escape.","seed":187109,"time":250,"nerves":3,"rooms":{"attic":3,"upper":4,"ground":4,"basement":3},"doors":{"openChance":0.267},"lamps":{"startLitChance":0.209},"ghost":{"hunt":94,"roam":57,"flee":166,"dorm":5.1,"chaseP":0.6,"repathHunt":[0.67,0.4],"repathRoam":[1.06,0.53]},"items":{"batteries":3,"matches":3,"salts":2},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":12,"name":"Broken Clock","objective":"Gather all clues, find the key, and escape.","seed":195028,"time":249,"nerves":3,"rooms":{"attic":3,"upper":4,"ground":4,"basement":3},"doors":{"openChance":0.266},"lamps":{"startLitChance":0.208},"ghost":{"hunt":95,"roam":58,"flee":166,"dorm":5.1,"chaseP":0.61,"repathHunt":[0.66,0.4],"repathRoam":[1.05,0.53]},"items":{"batteries":3,"matches":3,"salts":2},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":13,"name":"Red Nursery","objective":"Uncover the code and flee before the ghost closes in.","seed":202947,"time":248,"nerves":3,"rooms":{"attic":3,"upper":4,"ground":4,"basement":3},"doors":{"openChance":0.264},"lamps":{"startLitChance":0.207},"ghost":{"hunt":95,"roam":58,"flee":165,"dorm":5,"chaseP":0.61,"repathHunt":[0.66,0.4],"repathRoam":[1.05,0.53]},"items":{"batteries":3,"matches":3,"salts":2},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":14,"name":"Attic Rats","objective":"Escape the house with the full code.","seed":210866,"time":247,"nerves":3,"rooms":{"attic":3,"upper":4,"ground":4,"basement":3},"doors":{"openChance":0.263},"lamps":{"startLitChance":0.206},"ghost":{"hunt":96,"roam":58,"flee":165,"dorm":5,"chaseP":0.61,"repathHunt":[0.66,0.4],"repathRoam":[1.04,0.52]},"items":{"batteries":3,"matches":3,"salts":2},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":15,"name":"Soot Cellar","objective":"Gather all clues, find the key, and escape.","seed":218785,"time":247,"nerves":3,"rooms":{"attic":3,"upper":4,"ground":4,"basement":3},"doors":{"openChance":0.262},"lamps":{"startLitChance":0.205},"ghost":{"hunt":96,"roam":58,"flee":165,"dorm":5,"chaseP":0.61,"repathHunt":[0.65,0.39],"repathRoam":[1.04,0.52]},"items":{"batteries":3,"matches":3,"salts":2},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":16,"name":"Mirror Hall","objective":"Gather all clues, find the key, and escape.","seed":226704,"time":246,"nerves":3,"rooms":{"attic":3,"upper":4,"ground":4,"basement":3},"doors":{"openChance":0.261},"lamps":{"startLitChance":0.204},"ghost":{"hunt":97,"roam":59,"flee":164,"dorm":4.9,"chaseP":0.62,"repathHunt":[0.65,0.39],"repathRoam":[1.04,0.52]},"items":{"batteries":3,"matches":3,"salts":2},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":17,"name":"Hidden Latch","objective":"Escape the house with the full code.","seed":234623,"time":245,"nerves":3,"rooms":{"attic":3,"upper":4,"ground":4,"basement":3},"doors":{"openChance":0.26},"lamps":{"startLitChance":0.203},"ghost":{"hunt":97,"roam":59,"flee":164,"dorm":4.9,"chaseP":0.62,"repathHunt":[0.65,0.39],"repathRoam":[1.03,0.52]},"items":{"batteries":3,"matches":3,"salts":2},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":18,"name":"Whispering Pipes","objective":"Gather all clues, find the key, and escape.","seed":242542,"time":244,"nerves":3,"rooms":{"attic":3,"upper":4,"ground":4,"basement":3},"doors":{"openChance":0.258},"lamps":{"startLitChance":0.202},"ghost":{"hunt":98,"roam":59,"flee":164,"dorm":4.9,"chaseP":0.62,"repathHunt":[0.65,0.39],"repathRoam":[1.03,0.52]},"items":{"batteries":3,"matches":3,"salts":2},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":19,"name":"Dim Study","objective":"Gather all clues, find the key, and escape.","seed":250461,"time":243,"nerves":3,"rooms":{"attic":3,"upper":4,"ground":4,"basement":3},"doors":{"openChance":0.257},"lamps":{"startLitChance":0.201},"ghost":{"hunt":98,"roam":59,"flee":163,"dorm":4.8,"chaseP":0.62,"repathHunt":[0.64,0.38],"repathRoam":[1.02,0.51]},"items":{"batteries":3,"matches":3,"salts":2},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":20,"name":"Night Watch","objective":"Escape the house with the full code.","seed":258380,"time":242,"nerves":3,"rooms":{"attic":3,"upper":4,"ground":4,"basement":3},"doors":{"openChance":0.256},"lamps":{"startLitChance":0.2},"ghost":{"hunt":99,"roam":59,"flee":163,"dorm":4.8,"chaseP":0.62,"repathHunt":[0.64,0.38],"repathRoam":[1.02,0.51]},"items":{"batteries":3,"matches":3,"salts":2},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":21,"name":"Iron Gate","objective":"Find the clues in the dark and unlock your way out.","seed":266299,"time":241,"nerves":3,"rooms":{"attic":3,"upper":4,"ground":4,"basement":3},"doors":{"openChance":0.255},"lamps":{"startLitChance":0.199},"ghost":{"hunt":100,"roam":60,"flee":163,"dorm":4.8,"chaseP":0.63,"repathHunt":[0.64,0.38],"repathRoam":[1.02,0.51]},"items":{"batteries":3,"matches":2,"salts":2},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":22,"name":"Candle Row","objective":"Gather all clues, find the key, and escape.","seed":274218,"time":240,"nerves":3,"rooms":{"attic":3,"upper":4,"ground":4,"basement":3},"doors":{"openChance":0.254},"lamps":{"startLitChance":0.198},"ghost":{"hunt":100,"roam":60,"flee":162,"dorm":4.7,"chaseP":0.63,"repathHunt":[0.63,0.38],"repathRoam":[1.01,0.51]},"items":{"batteries":3,"matches":2,"salts":2},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":23,"name":"Fog Parlor","objective":"Uncover the code and flee before the ghost closes in.","seed":282137,"time":239,"nerves":3,"rooms":{"attic":3,"upper":4,"ground":4,"basement":3},"doors":{"openChance":0.252},"lamps":{"startLitChance":0.197},"ghost":{"hunt":101,"roam":60,"flee":162,"dorm":4.7,"chaseP":0.63,"repathHunt":[0.63,0.38],"repathRoam":[1.01,0.51]},"items":{"batteries":3,"matches":2,"salts":2},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":24,"name":"Silent Library","objective":"Uncover the code and flee before the ghost closes in.","seed":290056,"time":238,"nerves":3,"rooms":{"attic":3,"upper":4,"ground":4,"basement":3},"doors":{"openChance":0.251},"lamps":{"startLitChance":0.196},"ghost":{"hunt":101,"roam":60,"flee":162,"dorm":4.7,"chaseP":0.63,"repathHunt":[0.63,0.38],"repathRoam":[1,0.5]},"items":{"batteries":3,"matches":2,"salts":2},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":25,"name":"Rust Key","objective":"Uncover the code and flee before the ghost closes in.","seed":297975,"time":238,"nerves":3,"rooms":{"attic":3,"upper":4,"ground":4,"basement":3},"doors":{"openChance":0.25},"lamps":{"startLitChance":0.195},"ghost":{"hunt":102,"roam":61,"flee":161,"dorm":4.6,"chaseP":0.64,"repathHunt":[0.63,0.38],"repathRoam":[1,0.5]},"items":{"batteries":3,"matches":2,"salts":2},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":26,"name":"Bone Corridor","objective":"Gather all clues, find the key, and escape.","seed":305894,"time":237,"nerves":3,"rooms":{"attic":4,"upper":5,"ground":5,"basement":4},"doors":{"openChance":0.249},"lamps":{"startLitChance":0.194},"ghost":{"hunt":102,"roam":61,"flee":161,"dorm":4.6,"chaseP":0.64,"repathHunt":[0.62,0.37],"repathRoam":[1,0.5]},"items":{"batteries":3,"matches":2,"salts":2},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":27,"name":"Hollow Steps","objective":"Find 4 clues and escape the front door.","seed":313813,"time":236,"nerves":3,"rooms":{"attic":4,"upper":5,"ground":5,"basement":4},"doors":{"openChance":0.248},"lamps":{"startLitChance":0.193},"ghost":{"hunt":103,"roam":61,"flee":161,"dorm":4.6,"chaseP":0.64,"repathHunt":[0.62,0.37],"repathRoam":[0.99,0.49]},"items":{"batteries":3,"matches":2,"salts":2},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":28,"name":"Grave Kitchen","objective":"Escape the house with the full code.","seed":321732,"time":235,"nerves":3,"rooms":{"attic":4,"upper":5,"ground":5,"basement":4},"doors":{"openChance":0.246},"lamps":{"startLitChance":0.192},"ghost":{"hunt":103,"roam":61,"flee":160,"dorm":4.5,"chaseP":0.64,"repathHunt":[0.62,0.37],"repathRoam":[0.99,0.49]},"items":{"batteries":3,"matches":2,"salts":2},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":29,"name":"Moth Attic","objective":"Find 4 clues and escape the front door.","seed":329651,"time":234,"nerves":3,"rooms":{"attic":4,"upper":5,"ground":5,"basement":4},"doors":{"openChance":0.245},"lamps":{"startLitChance":0.191},"ghost":{"hunt":104,"roam":61,"flee":160,"dorm":4.5,"chaseP":0.64,"repathHunt":[0.61,0.37],"repathRoam":[0.98,0.49]},"items":{"batteries":3,"matches":2,"salts":2},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":30,"name":"Chill Vault","objective":"Find 4 clues and escape the front door.","seed":337570,"time":233,"nerves":3,"rooms":{"attic":4,"upper":5,"ground":5,"basement":4},"doors":{"openChance":0.244},"lamps":{"startLitChance":0.19},"ghost":{"hunt":105,"roam":62,"flee":160,"dorm":4.5,"chaseP":0.65,"repathHunt":[0.61,0.37],"repathRoam":[0.98,0.49]},"items":{"batteries":3,"matches":2,"salts":2},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":31,"name":"Spider Dining","objective":"Escape the house with the full code.","seed":345489,"time":232,"nerves":3,"rooms":{"attic":4,"upper":5,"ground":5,"basement":4},"doors":{"openChance":0.243},"lamps":{"startLitChance":0.189},"ghost":{"hunt":105,"roam":62,"flee":159,"dorm":4.4,"chaseP":0.65,"repathHunt":[0.61,0.37],"repathRoam":[0.98,0.49]},"items":{"batteries":3,"matches":2,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":32,"name":"Ash Bedroom","objective":"Escape the house with the full code.","seed":353408,"time":231,"nerves":3,"rooms":{"attic":4,"upper":5,"ground":5,"basement":4},"doors":{"openChance":0.242},"lamps":{"startLitChance":0.188},"ghost":{"hunt":106,"roam":62,"flee":159,"dorm":4.4,"chaseP":0.65,"repathHunt":[0.6,0.36],"repathRoam":[0.97,0.48]},"items":{"batteries":3,"matches":2,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":33,"name":"Dread Landing","objective":"Find 4 clues and escape the front door.","seed":361327,"time":230,"nerves":3,"rooms":{"attic":4,"upper":5,"ground":5,"basement":4},"doors":{"openChance":0.24},"lamps":{"startLitChance":0.187},"ghost":{"hunt":106,"roam":62,"flee":158,"dorm":4.3,"chaseP":0.65,"repathHunt":[0.6,0.36],"repathRoam":[0.97,0.48]},"items":{"batteries":3,"matches":2,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":34,"name":"Crooked Door","objective":"Find 4 clues and escape the front door.","seed":369246,"time":229,"nerves":3,"rooms":{"attic":4,"upper":5,"ground":5,"basement":4},"doors":{"openChance":0.239},"lamps":{"startLitChance":0.186},"ghost":{"hunt":107,"roam":62,"flee":158,"dorm":4.3,"chaseP":0.65,"repathHunt":[0.6,0.36],"repathRoam":[0.96,0.48]},"items":{"batteries":3,"matches":2,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":35,"name":"Sighing Walls","objective":"Gather all clues, find the key, and escape.","seed":377165,"time":229,"nerves":3,"rooms":{"attic":4,"upper":5,"ground":5,"basement":4},"doors":{"openChance":0.238},"lamps":{"startLitChance":0.185},"ghost":{"hunt":107,"roam":63,"flee":158,"dorm":4.3,"chaseP":0.66,"repathHunt":[0.59,0.35],"repathRoam":[0.96,0.48]},"items":{"batteries":3,"matches":2,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":36,"name":"Gloom Gallery","objective":"Uncover the code and flee before the ghost closes in.","seed":385084,"time":228,"nerves":3,"rooms":{"attic":4,"upper":5,"ground":5,"basement":4},"doors":{"openChance":0.237},"lamps":{"startLitChance":0.184},"ghost":{"hunt":108,"roam":63,"flee":157,"dorm":4.2,"chaseP":0.66,"repathHunt":[0.59,0.35],"repathRoam":[0.96,0.48]},"items":{"batteries":3,"matches":2,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":37,"name":"Dead End","objective":"Uncover the code and flee before the ghost closes in.","seed":393003,"time":227,"nerves":3,"rooms":{"attic":4,"upper":5,"ground":5,"basement":4},"doors":{"openChance":0.236},"lamps":{"startLitChance":0.183},"ghost":{"hunt":108,"roam":63,"flee":157,"dorm":4.2,"chaseP":0.66,"repathHunt":[0.59,0.35],"repathRoam":[0.95,0.47]},"items":{"batteries":3,"matches":2,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":38,"name":"Wick and Wax","objective":"Find the clues in the dark and unlock your way out.","seed":400922,"time":226,"nerves":3,"rooms":{"attic":4,"upper":5,"ground":5,"basement":4},"doors":{"openChance":0.234},"lamps":{"startLitChance":0.182},"ghost":{"hunt":109,"roam":63,"flee":157,"dorm":4.2,"chaseP":0.66,"repathHunt":[0.59,0.35],"repathRoam":[0.95,0.47]},"items":{"batteries":3,"matches":2,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":39,"name":"Salt Line","objective":"Uncover the code and flee before the ghost closes in.","seed":408841,"time":225,"nerves":3,"rooms":{"attic":4,"upper":5,"ground":5,"basement":4},"doors":{"openChance":0.233},"lamps":{"startLitChance":0.181},"ghost":{"hunt":109,"roam":64,"flee":156,"dorm":4.1,"chaseP":0.67,"repathHunt":[0.58,0.35],"repathRoam":[0.94,0.47]},"items":{"batteries":3,"matches":2,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":40,"name":"Black Window","objective":"Gather all clues, find the key, and escape.","seed":416760,"time":224,"nerves":3,"rooms":{"attic":4,"upper":5,"ground":5,"basement":4},"doors":{"openChance":0.232},"lamps":{"startLitChance":0.18},"ghost":{"hunt":110,"roam":64,"flee":156,"dorm":4.1,"chaseP":0.67,"repathHunt":[0.58,0.35],"repathRoam":[0.94,0.47]},"items":{"batteries":3,"matches":2,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":41,"name":"Rattle Chain","objective":"Uncover the code and flee before the ghost closes in.","seed":424679,"time":223,"nerves":3,"rooms":{"attic":4,"upper":5,"ground":5,"basement":4},"doors":{"openChance":0.231},"lamps":{"startLitChance":0.179},"ghost":{"hunt":111,"roam":64,"flee":156,"dorm":4.1,"chaseP":0.67,"repathHunt":[0.58,0.35],"repathRoam":[0.94,0.47]},"items":{"batteries":2,"matches":2,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":42,"name":"Storm Cellar","objective":"Gather all clues, find the key, and escape.","seed":432598,"time":222,"nerves":3,"rooms":{"attic":4,"upper":5,"ground":5,"basement":4},"doors":{"openChance":0.23},"lamps":{"startLitChance":0.178},"ghost":{"hunt":111,"roam":64,"flee":155,"dorm":4,"chaseP":0.67,"repathHunt":[0.57,0.34],"repathRoam":[0.93,0.47]},"items":{"batteries":2,"matches":2,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":43,"name":"Forgotten Toy","objective":"Find the clues in the dark and unlock your way out.","seed":440517,"time":221,"nerves":3,"rooms":{"attic":4,"upper":5,"ground":5,"basement":4},"doors":{"openChance":0.228},"lamps":{"startLitChance":0.177},"ghost":{"hunt":112,"roam":64,"flee":155,"dorm":4,"chaseP":0.67,"repathHunt":[0.57,0.34],"repathRoam":[0.93,0.47]},"items":{"batteries":2,"matches":2,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":44,"name":"Crimson Hall","objective":"Escape the house with the full code.","seed":448436,"time":220,"nerves":3,"rooms":{"attic":4,"upper":5,"ground":5,"basement":4},"doors":{"openChance":0.227},"lamps":{"startLitChance":0.176},"ghost":{"hunt":112,"roam":65,"flee":155,"dorm":4,"chaseP":0.68,"repathHunt":[0.57,0.34],"repathRoam":[0.92,0.46]},"items":{"batteries":2,"matches":2,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":45,"name":"Deep Hollow","objective":"Find the clues in the dark and unlock your way out.","seed":456355,"time":220,"nerves":3,"rooms":{"attic":4,"upper":5,"ground":5,"basement":4},"doors":{"openChance":0.226},"lamps":{"startLitChance":0.175},"ghost":{"hunt":113,"roam":65,"flee":154,"dorm":3.9,"chaseP":0.68,"repathHunt":[0.56,0.34],"repathRoam":[0.92,0.46]},"items":{"batteries":2,"matches":2,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":46,"name":"Hush Hour","objective":"Gather all clues, find the key, and escape.","seed":464274,"time":219,"nerves":3,"rooms":{"attic":4,"upper":5,"ground":5,"basement":4},"doors":{"openChance":0.225},"lamps":{"startLitChance":0.174},"ghost":{"hunt":113,"roam":65,"flee":154,"dorm":3.9,"chaseP":0.68,"repathHunt":[0.56,0.34],"repathRoam":[0.92,0.46]},"items":{"batteries":2,"matches":2,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":47,"name":"Bleak Stair","objective":"Find 4 clues and escape the front door.","seed":472193,"time":218,"nerves":3,"rooms":{"attic":4,"upper":5,"ground":5,"basement":4},"doors":{"openChance":0.224},"lamps":{"startLitChance":0.173},"ghost":{"hunt":114,"roam":65,"flee":154,"dorm":3.9,"chaseP":0.68,"repathHunt":[0.56,0.34],"repathRoam":[0.91,0.46]},"items":{"batteries":2,"matches":2,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":48,"name":"Phantom Cook","objective":"Gather all clues, find the key, and escape.","seed":480112,"time":217,"nerves":3,"rooms":{"attic":4,"upper":5,"ground":5,"basement":4},"doors":{"openChance":0.222},"lamps":{"startLitChance":0.172},"ghost":{"hunt":114,"roam":66,"flee":153,"dorm":3.8,"chaseP":0.69,"repathHunt":[0.56,0.34],"repathRoam":[0.91,0.46]},"items":{"batteries":2,"matches":2,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":49,"name":"Crypt Nook","objective":"Gather all clues, find the key, and escape.","seed":488031,"time":216,"nerves":3,"rooms":{"attic":4,"upper":5,"ground":5,"basement":4},"doors":{"openChance":0.221},"lamps":{"startLitChance":0.171},"ghost":{"hunt":115,"roam":66,"flee":153,"dorm":3.8,"chaseP":0.69,"repathHunt":[0.55,0.33],"repathRoam":[0.9,0.45]},"items":{"batteries":2,"matches":2,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":50,"name":"Warden Attic","objective":"Escape the house with the full code.","seed":495950,"time":215,"nerves":3,"rooms":{"attic":4,"upper":5,"ground":5,"basement":4},"doors":{"openChance":0.22},"lamps":{"startLitChance":0.17},"ghost":{"hunt":116,"roam":66,"flee":153,"dorm":3.8,"chaseP":0.69,"repathHunt":[0.55,0.33],"repathRoam":[0.9,0.45]},"items":{"batteries":2,"matches":2,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":51,"name":"Thorn Parlor","objective":"Find the clues in the dark and unlock your way out.","seed":503869,"time":214,"nerves":3,"rooms":{"attic":4,"upper":5,"ground":5,"basement":4},"doors":{"openChance":0.219},"lamps":{"startLitChance":0.169},"ghost":{"hunt":116,"roam":66,"flee":152,"dorm":3.7,"chaseP":0.69,"repathHunt":[0.55,0.33],"repathRoam":[0.9,0.45]},"items":{"batteries":2,"matches":2,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":52,"name":"Iron Lung","objective":"Find the clues in the dark and unlock your way out.","seed":511788,"time":213,"nerves":3,"rooms":{"attic":4,"upper":5,"ground":5,"basement":4},"doors":{"openChance":0.218},"lamps":{"startLitChance":0.168},"ghost":{"hunt":117,"roam":66,"flee":152,"dorm":3.7,"chaseP":0.69,"repathHunt":[0.54,0.32],"repathRoam":[0.89,0.45]},"items":{"batteries":2,"matches":2,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":53,"name":"Night Ledger","objective":"Find 4 clues and escape the front door.","seed":519707,"time":212,"nerves":3,"rooms":{"attic":4,"upper":5,"ground":5,"basement":4},"doors":{"openChance":0.216},"lamps":{"startLitChance":0.167},"ghost":{"hunt":117,"roam":67,"flee":151,"dorm":3.6,"chaseP":0.7,"repathHunt":[0.54,0.32],"repathRoam":[0.89,0.45]},"items":{"batteries":2,"matches":2,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":54,"name":"Pale Cellar","objective":"Find 4 clues and escape the front door.","seed":527626,"time":211,"nerves":3,"rooms":{"attic":4,"upper":5,"ground":5,"basement":4},"doors":{"openChance":0.215},"lamps":{"startLitChance":0.166},"ghost":{"hunt":118,"roam":67,"flee":151,"dorm":3.6,"chaseP":0.7,"repathHunt":[0.54,0.32],"repathRoam":[0.88,0.44]},"items":{"batteries":2,"matches":2,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":55,"name":"Grim Foyer","objective":"Find 4 clues and escape the front door.","seed":535545,"time":211,"nerves":3,"rooms":{"attic":4,"upper":5,"ground":5,"basement":4},"doors":{"openChance":0.214},"lamps":{"startLitChance":0.165},"ghost":{"hunt":118,"roam":67,"flee":151,"dorm":3.6,"chaseP":0.7,"repathHunt":[0.53,0.32],"repathRoam":[0.88,0.44]},"items":{"batteries":2,"matches":2,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":56,"name":"Howl Passage","objective":"Find the clues in the dark and unlock your way out.","seed":543464,"time":210,"nerves":3,"rooms":{"attic":4,"upper":5,"ground":5,"basement":4},"doors":{"openChance":0.213},"lamps":{"startLitChance":0.164},"ghost":{"hunt":119,"roam":67,"flee":150,"dorm":3.5,"chaseP":0.7,"repathHunt":[0.53,0.32],"repathRoam":[0.88,0.44]},"items":{"batteries":2,"matches":2,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":57,"name":"Cinder Room","objective":"Find 4 clues and escape the front door.","seed":551383,"time":209,"nerves":3,"rooms":{"attic":4,"upper":5,"ground":5,"basement":4},"doors":{"openChance":0.212},"lamps":{"startLitChance":0.163},"ghost":{"hunt":119,"roam":68,"flee":150,"dorm":3.5,"chaseP":0.71,"repathHunt":[0.53,0.32],"repathRoam":[0.87,0.43]},"items":{"batteries":2,"matches":2,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":58,"name":"Dusklight","objective":"Uncover the code and flee before the ghost closes in.","seed":559302,"time":208,"nerves":3,"rooms":{"attic":4,"upper":5,"ground":5,"basement":4},"doors":{"openChance":0.21},"lamps":{"startLitChance":0.162},"ghost":{"hunt":120,"roam":68,"flee":150,"dorm":3.5,"chaseP":0.71,"repathHunt":[0.53,0.32],"repathRoam":[0.87,0.43]},"items":{"batteries":2,"matches":2,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":59,"name":"Ruin Study","objective":"Gather all clues, find the key, and escape.","seed":567221,"time":207,"nerves":3,"rooms":{"attic":4,"upper":5,"ground":5,"basement":4},"doors":{"openChance":0.209},"lamps":{"startLitChance":0.161},"ghost":{"hunt":120,"roam":68,"flee":149,"dorm":3.4,"chaseP":0.71,"repathHunt":[0.52,0.31],"repathRoam":[0.86,0.43]},"items":{"batteries":2,"matches":2,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":60,"name":"Sable Kitchen","objective":"Escape the house with the full code.","seed":575140,"time":206,"nerves":3,"rooms":{"attic":4,"upper":5,"ground":5,"basement":4},"doors":{"openChance":0.208},"lamps":{"startLitChance":0.16},"ghost":{"hunt":121,"roam":68,"flee":149,"dorm":3.4,"chaseP":0.71,"repathHunt":[0.52,0.31],"repathRoam":[0.86,0.43]},"items":{"batteries":2,"matches":2,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":61,"name":"Witch Mark","objective":"Escape the house with the full code.","seed":583059,"time":205,"nerves":2,"rooms":{"attic":4,"upper":5,"ground":5,"basement":4},"doors":{"openChance":0.207},"lamps":{"startLitChance":0.159},"ghost":{"hunt":122,"roam":68,"flee":149,"dorm":3.4,"chaseP":0.71,"repathHunt":[0.52,0.31],"repathRoam":[0.86,0.43]},"items":{"batteries":2,"matches":2,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":62,"name":"Grave Draft","objective":"Find the clues in the dark and unlock your way out.","seed":590978,"time":204,"nerves":2,"rooms":{"attic":4,"upper":5,"ground":5,"basement":4},"doors":{"openChance":0.206},"lamps":{"startLitChance":0.158},"ghost":{"hunt":122,"roam":69,"flee":148,"dorm":3.3,"chaseP":0.72,"repathHunt":[0.51,0.31],"repathRoam":[0.85,0.42]},"items":{"batteries":2,"matches":2,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":63,"name":"Hollow Bell","objective":"Escape the house with the full code.","seed":598897,"time":203,"nerves":2,"rooms":{"attic":4,"upper":5,"ground":5,"basement":4},"doors":{"openChance":0.204},"lamps":{"startLitChance":0.157},"ghost":{"hunt":123,"roam":69,"flee":148,"dorm":3.3,"chaseP":0.72,"repathHunt":[0.51,0.31],"repathRoam":[0.85,0.42]},"items":{"batteries":2,"matches":2,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":64,"name":"Murk Vault","objective":"Uncover the code and flee before the ghost closes in.","seed":606816,"time":202,"nerves":2,"rooms":{"attic":4,"upper":5,"ground":5,"basement":4},"doors":{"openChance":0.203},"lamps":{"startLitChance":0.156},"ghost":{"hunt":123,"roam":69,"flee":148,"dorm":3.3,"chaseP":0.72,"repathHunt":[0.51,0.31],"repathRoam":[0.84,0.42]},"items":{"batteries":2,"matches":2,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":65,"name":"Deadbolt","objective":"Escape the house with the full code.","seed":614735,"time":202,"nerves":2,"rooms":{"attic":4,"upper":5,"ground":5,"basement":4},"doors":{"openChance":0.202},"lamps":{"startLitChance":0.155},"ghost":{"hunt":124,"roam":69,"flee":147,"dorm":3.2,"chaseP":0.72,"repathHunt":[0.5,0.3],"repathRoam":[0.84,0.42]},"items":{"batteries":2,"matches":2,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":66,"name":"Shiver Hall","objective":"Uncover the code and flee before the ghost closes in.","seed":622654,"time":201,"nerves":2,"rooms":{"attic":4,"upper":5,"ground":5,"basement":4},"doors":{"openChance":0.201},"lamps":{"startLitChance":0.154},"ghost":{"hunt":124,"roam":70,"flee":147,"dorm":3.2,"chaseP":0.73,"repathHunt":[0.5,0.3],"repathRoam":[0.84,0.42]},"items":{"batteries":2,"matches":2,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":67,"name":"Gallows Nook","objective":"Escape the house with the full code.","seed":630573,"time":200,"nerves":2,"rooms":{"attic":4,"upper":5,"ground":5,"basement":4},"doors":{"openChance":0.2},"lamps":{"startLitChance":0.153},"ghost":{"hunt":125,"roam":70,"flee":147,"dorm":3.2,"chaseP":0.73,"repathHunt":[0.5,0.3],"repathRoam":[0.83,0.41]},"items":{"batteries":2,"matches":2,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":68,"name":"Blackout","objective":"Escape the house with the full code.","seed":638492,"time":199,"nerves":2,"rooms":{"attic":4,"upper":5,"ground":5,"basement":4},"doors":{"openChance":0.198},"lamps":{"startLitChance":0.152},"ghost":{"hunt":125,"roam":70,"flee":146,"dorm":3.1,"chaseP":0.73,"repathHunt":[0.5,0.3],"repathRoam":[0.83,0.41]},"items":{"batteries":2,"matches":2,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":69,"name":"Last Candle","objective":"Escape the house with the full code.","seed":646411,"time":198,"nerves":2,"rooms":{"attic":4,"upper":5,"ground":5,"basement":4},"doors":{"openChance":0.197},"lamps":{"startLitChance":0.151},"ghost":{"hunt":126,"roam":70,"flee":146,"dorm":3.1,"chaseP":0.73,"repathHunt":[0.49,0.29],"repathRoam":[0.82,0.41]},"items":{"batteries":2,"matches":2,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":70,"name":"Raven Room","objective":"Find the clues in the dark and unlock your way out.","seed":654330,"time":197,"nerves":2,"rooms":{"attic":4,"upper":5,"ground":5,"basement":4},"doors":{"openChance":0.196},"lamps":{"startLitChance":0.15},"ghost":{"hunt":127,"roam":70,"flee":146,"dorm":3,"chaseP":0.73,"repathHunt":[0.49,0.29],"repathRoam":[0.82,0.41]},"items":{"batteries":2,"matches":2,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":71,"name":"Tomb Stairs","objective":"Find 4 clues and escape the front door.","seed":662249,"time":196,"nerves":2,"rooms":{"attic":4,"upper":5,"ground":5,"basement":4},"doors":{"openChance":0.195},"lamps":{"startLitChance":0.149},"ghost":{"hunt":127,"roam":71,"flee":145,"dorm":3,"chaseP":0.74,"repathHunt":[0.49,0.29],"repathRoam":[0.82,0.41]},"items":{"batteries":2,"matches":2,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":72,"name":"Ashen Gate","objective":"Find the clues in the dark and unlock your way out.","seed":670168,"time":195,"nerves":2,"rooms":{"attic":4,"upper":5,"ground":5,"basement":4},"doors":{"openChance":0.194},"lamps":{"startLitChance":0.148},"ghost":{"hunt":128,"roam":71,"flee":145,"dorm":3,"chaseP":0.74,"repathHunt":[0.48,0.29],"repathRoam":[0.81,0.41]},"items":{"batteries":2,"matches":2,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":73,"name":"Bleeding Wall","objective":"Find 4 clues and escape the front door.","seed":678087,"time":194,"nerves":2,"rooms":{"attic":4,"upper":5,"ground":5,"basement":4},"doors":{"openChance":0.192},"lamps":{"startLitChance":0.147},"ghost":{"hunt":128,"roam":71,"flee":144,"dorm":2.9,"chaseP":0.74,"repathHunt":[0.48,0.29],"repathRoam":[0.81,0.41]},"items":{"batteries":2,"matches":2,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":74,"name":"Frost Cellar","objective":"Find the clues in the dark and unlock your way out.","seed":686006,"time":193,"nerves":2,"rooms":{"attic":4,"upper":5,"ground":5,"basement":4},"doors":{"openChance":0.191},"lamps":{"startLitChance":0.146},"ghost":{"hunt":129,"roam":71,"flee":144,"dorm":2.9,"chaseP":0.74,"repathHunt":[0.48,0.29],"repathRoam":[0.8,0.4]},"items":{"batteries":2,"matches":2,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":75,"name":"Doom Parlor","objective":"Find the clues in the dark and unlock your way out.","seed":693925,"time":193,"nerves":2,"rooms":{"attic":4,"upper":5,"ground":5,"basement":4},"doors":{"openChance":0.19},"lamps":{"startLitChance":0.145},"ghost":{"hunt":129,"roam":72,"flee":144,"dorm":2.9,"chaseP":0.74,"repathHunt":[0.47,0.28],"repathRoam":[0.8,0.4]},"items":{"batteries":2,"matches":2,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":76,"name":"Wail Attic","objective":"Escape the house with the full code.","seed":701844,"time":192,"nerves":2,"rooms":{"attic":4,"upper":6,"ground":6,"basement":4},"doors":{"openChance":0.189},"lamps":{"startLitChance":0.144},"ghost":{"hunt":130,"roam":72,"flee":143,"dorm":2.8,"chaseP":0.75,"repathHunt":[0.47,0.28],"repathRoam":[0.8,0.4]},"items":{"batteries":2,"matches":2,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":77,"name":"No Return","objective":"Uncover the code and flee before the ghost closes in.","seed":709763,"time":191,"nerves":2,"rooms":{"attic":4,"upper":6,"ground":6,"basement":4},"doors":{"openChance":0.188},"lamps":{"startLitChance":0.143},"ghost":{"hunt":130,"roam":72,"flee":143,"dorm":2.8,"chaseP":0.75,"repathHunt":[0.47,0.28],"repathRoam":[0.79,0.4]},"items":{"batteries":2,"matches":2,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":78,"name":"Iron Silence","objective":"Uncover the code and flee before the ghost closes in.","seed":717682,"time":190,"nerves":2,"rooms":{"attic":4,"upper":6,"ground":6,"basement":4},"doors":{"openChance":0.186},"lamps":{"startLitChance":0.142},"ghost":{"hunt":131,"roam":72,"flee":143,"dorm":2.8,"chaseP":0.75,"repathHunt":[0.47,0.28],"repathRoam":[0.79,0.4]},"items":{"batteries":2,"matches":2,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":79,"name":"Cryptic Map","objective":"Find the clues in the dark and unlock your way out.","seed":725601,"time":189,"nerves":2,"rooms":{"attic":4,"upper":6,"ground":6,"basement":4},"doors":{"openChance":0.185},"lamps":{"startLitChance":0.141},"ghost":{"hunt":131,"roam":72,"flee":142,"dorm":2.7,"chaseP":0.75,"repathHunt":[0.46,0.28],"repathRoam":[0.78,0.39]},"items":{"batteries":2,"matches":2,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":80,"name":"Haunt Core","objective":"Gather all clues, find the key, and escape.","seed":733520,"time":188,"nerves":2,"rooms":{"attic":4,"upper":6,"ground":6,"basement":4},"doors":{"openChance":0.184},"lamps":{"startLitChance":0.14},"ghost":{"hunt":132,"roam":73,"flee":142,"dorm":2.7,"chaseP":0.76,"repathHunt":[0.46,0.28],"repathRoam":[0.78,0.39]},"items":{"batteries":2,"matches":2,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":81,"name":"Midnight Lock","objective":"Find 4 clues and escape the front door.","seed":741439,"time":187,"nerves":2,"rooms":{"attic":4,"upper":6,"ground":6,"basement":4},"doors":{"openChance":0.183},"lamps":{"startLitChance":0.139},"ghost":{"hunt":133,"roam":73,"flee":142,"dorm":2.7,"chaseP":0.76,"repathHunt":[0.46,0.28],"repathRoam":[0.78,0.39]},"items":{"batteries":2,"matches":1,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":82,"name":"Soul Pantry","objective":"Find 4 clues and escape the front door.","seed":749358,"time":186,"nerves":2,"rooms":{"attic":4,"upper":6,"ground":6,"basement":4},"doors":{"openChance":0.182},"lamps":{"startLitChance":0.138},"ghost":{"hunt":133,"roam":73,"flee":141,"dorm":2.6,"chaseP":0.76,"repathHunt":[0.45,0.27],"repathRoam":[0.77,0.39]},"items":{"batteries":2,"matches":1,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":83,"name":"Void Stairs","objective":"Find 4 clues and escape the front door.","seed":757277,"time":185,"nerves":2,"rooms":{"attic":4,"upper":6,"ground":6,"basement":4},"doors":{"openChance":0.18},"lamps":{"startLitChance":0.137},"ghost":{"hunt":134,"roam":73,"flee":141,"dorm":2.6,"chaseP":0.76,"repathHunt":[0.45,0.27],"repathRoam":[0.77,0.39]},"items":{"batteries":2,"matches":1,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":84,"name":"Dusk Requiem","objective":"Gather all clues, find the key, and escape.","seed":765196,"time":184,"nerves":2,"rooms":{"attic":4,"upper":6,"ground":6,"basement":4},"doors":{"openChance":0.179},"lamps":{"startLitChance":0.136},"ghost":{"hunt":134,"roam":73,"flee":141,"dorm":2.6,"chaseP":0.76,"repathHunt":[0.45,0.27],"repathRoam":[0.76,0.38]},"items":{"batteries":2,"matches":1,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":85,"name":"Bone Chapel","objective":"Uncover the code and flee before the ghost closes in.","seed":773115,"time":184,"nerves":2,"rooms":{"attic":4,"upper":6,"ground":6,"basement":4},"doors":{"openChance":0.178},"lamps":{"startLitChance":0.135},"ghost":{"hunt":135,"roam":74,"flee":140,"dorm":2.5,"chaseP":0.77,"repathHunt":[0.44,0.26],"repathRoam":[0.76,0.38]},"items":{"batteries":2,"matches":1,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":86,"name":"Final Ledger","objective":"Find 4 clues and escape the front door.","seed":781034,"time":183,"nerves":2,"rooms":{"attic":4,"upper":6,"ground":6,"basement":4},"doors":{"openChance":0.177},"lamps":{"startLitChance":0.134},"ghost":{"hunt":135,"roam":74,"flee":140,"dorm":2.5,"chaseP":0.77,"repathHunt":[0.44,0.26],"repathRoam":[0.76,0.38]},"items":{"batteries":2,"matches":1,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":87,"name":"Grim Reliquary","objective":"Find the clues in the dark and unlock your way out.","seed":788953,"time":182,"nerves":2,"rooms":{"attic":4,"upper":6,"ground":6,"basement":4},"doors":{"openChance":0.176},"lamps":{"startLitChance":0.133},"ghost":{"hunt":136,"roam":74,"flee":140,"dorm":2.5,"chaseP":0.77,"repathHunt":[0.44,0.26],"repathRoam":[0.75,0.38]},"items":{"batteries":2,"matches":1,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":88,"name":"Blood Omen","objective":"Find the clues in the dark and unlock your way out.","seed":796872,"time":181,"nerves":2,"rooms":{"attic":4,"upper":6,"ground":6,"basement":4},"doors":{"openChance":0.174},"lamps":{"startLitChance":0.132},"ghost":{"hunt":136,"roam":74,"flee":139,"dorm":2.4,"chaseP":0.77,"repathHunt":[0.44,0.26],"repathRoam":[0.75,0.38]},"items":{"batteries":2,"matches":1,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":89,"name":"Abyss Hall","objective":"Find the clues in the dark and unlock your way out.","seed":804791,"time":180,"nerves":2,"rooms":{"attic":4,"upper":6,"ground":6,"basement":4},"doors":{"openChance":0.173},"lamps":{"startLitChance":0.131},"ghost":{"hunt":137,"roam":75,"flee":139,"dorm":2.4,"chaseP":0.78,"repathHunt":[0.43,0.26],"repathRoam":[0.74,0.37]},"items":{"batteries":2,"matches":1,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":90,"name":"Wraith Kitchen","objective":"Gather all clues, find the key, and escape.","seed":812710,"time":179,"nerves":2,"rooms":{"attic":4,"upper":6,"ground":6,"basement":4},"doors":{"openChance":0.172},"lamps":{"startLitChance":0.13},"ghost":{"hunt":138,"roam":75,"flee":139,"dorm":2.3,"chaseP":0.78,"repathHunt":[0.43,0.26],"repathRoam":[0.74,0.37]},"items":{"batteries":2,"matches":1,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":91,"name":"Nightmare Vault","objective":"Find 4 clues and escape the front door.","seed":820629,"time":178,"nerves":2,"rooms":{"attic":4,"upper":6,"ground":6,"basement":4},"doors":{"openChance":0.171},"lamps":{"startLitChance":0.129},"ghost":{"hunt":138,"roam":75,"flee":138,"dorm":2.3,"chaseP":0.78,"repathHunt":[0.43,0.26],"repathRoam":[0.74,0.37]},"items":{"batteries":2,"matches":1,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":92,"name":"Phantom Core","objective":"Find 4 clues and escape the front door.","seed":828548,"time":177,"nerves":2,"rooms":{"attic":4,"upper":6,"ground":6,"basement":4},"doors":{"openChance":0.17},"lamps":{"startLitChance":0.128},"ghost":{"hunt":139,"roam":75,"flee":138,"dorm":2.3,"chaseP":0.78,"repathHunt":[0.42,0.25],"repathRoam":[0.73,0.36]},"items":{"batteries":2,"matches":1,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":93,"name":"Dread Apex","objective":"Escape the house with the full code.","seed":836467,"time":176,"nerves":2,"rooms":{"attic":4,"upper":6,"ground":6,"basement":4},"doors":{"openChance":0.168},"lamps":{"startLitChance":0.127},"ghost":{"hunt":139,"roam":75,"flee":137,"dorm":2.2,"chaseP":0.78,"repathHunt":[0.42,0.25],"repathRoam":[0.73,0.36]},"items":{"batteries":2,"matches":1,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":94,"name":"The Last Key","objective":"Escape the house with the full code.","seed":844386,"time":175,"nerves":2,"rooms":{"attic":4,"upper":6,"ground":6,"basement":4},"doors":{"openChance":0.167},"lamps":{"startLitChance":0.126},"ghost":{"hunt":140,"roam":76,"flee":137,"dorm":2.2,"chaseP":0.79,"repathHunt":[0.42,0.25],"repathRoam":[0.72,0.36]},"items":{"batteries":2,"matches":1,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":95,"name":"House Heart","objective":"Find 4 clues and escape the front door.","seed":852305,"time":175,"nerves":2,"rooms":{"attic":4,"upper":6,"ground":6,"basement":4},"doors":{"openChance":0.166},"lamps":{"startLitChance":0.125},"ghost":{"hunt":140,"roam":76,"flee":137,"dorm":2.2,"chaseP":0.79,"repathHunt":[0.41,0.25],"repathRoam":[0.72,0.36]},"items":{"batteries":2,"matches":1,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":96,"name":"Black Mass","objective":"Escape the house with the full code.","seed":860224,"time":174,"nerves":2,"rooms":{"attic":4,"upper":6,"ground":6,"basement":4},"doors":{"openChance":0.165},"lamps":{"startLitChance":0.124},"ghost":{"hunt":141,"roam":76,"flee":136,"dorm":2.1,"chaseP":0.79,"repathHunt":[0.41,0.25],"repathRoam":[0.72,0.36]},"items":{"batteries":2,"matches":1,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":97,"name":"Final Breath","objective":"Uncover the code and flee before the ghost closes in.","seed":868143,"time":173,"nerves":2,"rooms":{"attic":4,"upper":6,"ground":6,"basement":4},"doors":{"openChance":0.164},"lamps":{"startLitChance":0.123},"ghost":{"hunt":141,"roam":76,"flee":136,"dorm":2.1,"chaseP":0.79,"repathHunt":[0.41,0.25],"repathRoam":[0.71,0.35]},"items":{"batteries":2,"matches":1,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":98,"name":"The Long Dark","objective":"Gather all clues, find the key, and escape.","seed":876062,"time":172,"nerves":2,"rooms":{"attic":4,"upper":6,"ground":6,"basement":4},"doors":{"openChance":0.162},"lamps":{"startLitChance":0.122},"ghost":{"hunt":142,"roam":77,"flee":136,"dorm":2.1,"chaseP":0.8,"repathHunt":[0.41,0.25],"repathRoam":[0.71,0.35]},"items":{"batteries":2,"matches":1,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":99,"name":"Nocturne","objective":"Gather all clues, find the key, and escape.","seed":883981,"time":171,"nerves":2,"rooms":{"attic":4,"upper":6,"ground":6,"basement":4},"doors":{"openChance":0.161},"lamps":{"startLitChance":0.121},"ghost":{"hunt":142,"roam":77,"flee":135,"dorm":2,"chaseP":0.8,"repathHunt":[0.4,0.24],"repathRoam":[0.7,0.35]},"items":{"batteries":2,"matches":1,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true},
  {"id":100,"name":"The Hundredth Door","objective":"Escape the house with the full code.","seed":891900,"time":170,"nerves":2,"rooms":{"attic":4,"upper":6,"ground":6,"basement":4},"doors":{"openChance":0.16},"lamps":{"startLitChance":0.12},"ghost":{"hunt":143,"roam":77,"flee":135,"dorm":2,"chaseP":0.8,"repathHunt":[0.4,0.24],"repathRoam":[0.7,0.35]},"items":{"batteries":2,"matches":1,"salts":1},"requiredClues":4,"hasNote":true,"hasKey":true}
];

function generateCampaignLevel(levelNum) {
    const n = Math.max(ENDLESS_BASE, levelNum | 0);
    const t = Math.min(1, (n - 100) / 120);
    const seed = (n * 2654435761) >>> 0;
    const roomBoost = n >= 140 ? 2 : 1;
    return {
        id: n,
        name: "Endless Haunt " + (n - 100),
        objective: "Find 4 clues and escape the endless house.",
        seed,
        time: Math.max(140, Math.round(170 - t * 25)),
        nerves: n >= 160 ? 2 : 2,
        rooms: { attic: 4, upper: 5 + roomBoost, ground: 5 + roomBoost, basement: 4 },
        doors: { openChance: Math.max(0.1, +(0.16 - t * 0.04).toFixed(3)) },
        lamps: { startLitChance: Math.max(0.07, +(0.12 - t * 0.03).toFixed(3)) },
        ghost: {
            hunt: Math.round(143 + t * 35),
            roam: Math.round(77 + t * 18),
            flee: Math.round(135 - t * 15),
            dorm: Math.max(1.2, +(2 - t * 0.6).toFixed(1)),
            chaseP: Math.min(0.88, +(0.8 + t * 0.06).toFixed(2)),
            repathHunt: [Math.max(0.25, +(0.4 - t * 0.1).toFixed(2)), Math.max(0.15, +(0.24 - t * 0.06).toFixed(2))],
            repathRoam: [Math.max(0.35, +(0.7 - t * 0.2).toFixed(2)), Math.max(0.2, +(0.35 - t * 0.1).toFixed(2))],
        },
        items: { batteries: n >= 130 ? 1 : 2, matches: 1, salts: n >= 150 ? 0 : 1 },
        requiredClues: 4,
        hasNote: true,
        hasKey: true,
        endless: true,
    };
}

function getLevelDef(levelNum) {
    const n = Math.max(1, levelNum | 0);
    if (n <= CAMPAIGN_LEVELS) return LEVELS[n - 1];
    return generateCampaignLevel(n);
}

function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
        a |= 0; a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
function codeOf(d) { return "" + d.books + d.clock + d.roses + d.calendar; }

/* Random house: 4 floors, rooms separated by doors, stairs between floors.
   The basement hatch is locked; the brass key never spawns in the basement,
   so every generated house is provably finishable (validated below).
   Level config drives room counts, door/lamp chances, and item placement. */
function genLevel(levelDefOrSeed) {
    const cfg = typeof levelDefOrSeed === "number" ? { seed: levelDefOrSeed >>> 0 } : (levelDefOrSeed || {});
    const seed = (cfg.seed >>> 0) || 1;
    const rnd = mulberry32(seed);
    const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
    const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
    const shuffle = (arr) => {
        const a = arr.slice();
        for (let i = a.length - 1; i > 0; i--) {
            const j = Math.floor(rnd() * (i + 1));
            const tmp = a[i]; a[i] = a[j]; a[j] = tmp;
        }
        return a;
    };
    const roomCfg = cfg.rooms || {};
    const defs = [
        { name: "Attic", types: ["Attic", "Storage", "Crawl Space"], n: Math.max(2, roomCfg.attic || 3) },
        { name: "Upper Floor", types: ["Bedroom", "Study", "Library", "Bathroom"], n: Math.max(3, roomCfg.upper || 4) },
        { name: "Ground Floor", types: ["Kitchen", "Dining", "Living Room", "Hall"], n: Math.max(3, roomCfg.ground || 4) },
        { name: "Basement", types: ["Cellar", "Boiler Room", "Wine Cellar"], n: Math.max(2, roomCfg.basement || 3) },
    ];
    const doorOpenChance = cfg.doors && typeof cfg.doors.openChance === "number" ? cfg.doors.openChance : 0.22;
    const lampChance = cfg.lamps && typeof cfg.lamps.startLitChance === "number" ? cfg.lamps.startLitChance : 0.15;
    const itemCfg = cfg.items || {};
    const batteriesCount = Math.max(0, itemCfg.batteries == null ? 3 : itemCfg.batteries | 0);
    const matchesCount = Math.max(0, itemCfg.matches == null ? 2 : itemCfg.matches | 0);
    const saltsCount = Math.max(0, itemCfg.salts == null ? 1 : itemCfg.salts | 0);
    const hasNote = cfg.hasNote !== false;
    const hasKey = cfg.hasKey !== false;

    const foyerRight = rnd() < 0.5;
    const rooms = [], doors = [], stairs = [], items = [], floors = [];
    let worldW = 0;

    defs.forEach((d, f) => {
        let types = [];
        for (let i = 0; i < d.n; i++) types.push(pick(d.types));
        if (f === 2) types = foyerRight ? types.concat("Foyer") : ["Foyer"].concat(types);
        let x = 40;
        const fr = [], ids = [];
        types.forEach((t, i) => {
            const w = ri(200, 270);
            const room = { id: f + ":" + i, f, i, x0: x, x1: x + w, type: t, sw: null, lampOn: false };
            if (t === "Foyer" || rnd() < 0.55) room.sw = { x: x + ri(45, w - 45) };
            room.lampOn = t === "Foyer" ? true : rnd() < lampChance;
            rooms.push(room); fr.push(room); ids.push(room.id);
            x += w;
        });
        floors.push({ f, name: d.name, y: FLOOR_Y[f], x0: 40, x1: x, rooms: ids });
        worldW = Math.max(worldW, x + 40);
        for (let i = 1; i < fr.length; i++)
            doors.push({ id: "d" + doors.length, f, x: fr[i].x0, open: rnd() < doorOpenChance });
    });

    const byId = {};
    rooms.forEach((r) => { byId[r.id] = r; });
    const roomAt = (f, x) => {
        const fr = floors[f].rooms;
        for (const id of fr) { const r = byId[id]; if (x >= r.x0 && x <= r.x1) return r; }
        return byId[x < floors[f].x0 ? fr[0] : fr[fr.length - 1]];
    };

    for (let f = 0; f < 3; f++) {
        const span0 = Math.max(floors[f].x0, floors[f + 1].x0) + 70;
        const span1 = Math.min(floors[f].x1, floors[f + 1].x1) - 70;
        const n = rnd() < 0.35 ? 2 : 1;
        const placed = [];
        for (let k = 0; k < n; k++) {
            let sx = null;
            for (let a = 0; a < 60; a++) {
                const cand = ri(span0, span1);
                const okD = doors.every((d) =>
                    (d.f !== f && d.f !== f + 1) ||
                    (Math.abs(d.x - (cand - STAIR_HALF)) > 30 && Math.abs(d.x - (cand + STAIR_HALF)) > 30));
                const okS = placed.every((p) => Math.abs(p - cand) > 150);
                if (okD && okS) { sx = cand; break; }
            }
            if (sx == null) sx = Math.round(span0 + ((span1 - span0) * (k + 1)) / (n + 1));
            placed.push(sx);
            const ra = roomAt(f, sx + STAIR_HALF).id;
            const rb = roomAt(f + 1, sx - STAIR_HALF).id;
            stairs.push({ id: "s" + stairs.length, x: sx, fTop: f, fBot: f + 1, ra, rb, locked: f + 1 === 3 });
        }
    }

    const foyer = rooms.find((r) => r.type === "Foyer");
    const exit = { f: 2, x: foyerRight ? floors[2].x1 - 10 : 50 };
    /* score-based placement: first fully-clear spot, else the least-bad one (no stacking) */
    const placeIn = (room, kind) => {
        const obs = [];
        doors.forEach((d) => { if (d.f === room.f) obs.push({ x: d.x, r: 26 }); });
        stairs.forEach((s) => {
            if (s.fTop === room.f || s.fBot === room.f) {
                obs.push({ x: s.x - STAIR_HALF, r: 30 }); obs.push({ x: s.x + STAIR_HALF, r: 30 });
            }
        });
        if (room.sw) obs.push({ x: room.sw.x, r: 22 });
        items.forEach((it) => { if (it.f === room.f) obs.push({ x: it.x, r: 34 }); });
        const lo = room.x0 + 42, hi = room.x1 - 42;
        let bestX = Math.round((lo + hi) / 2), bestScore = -Infinity;
        for (let a = 0; a < 90; a++) {
            const cand = a === 0 ? Math.round((lo + hi) / 2) : ri(lo, hi);
            let score = Infinity;
            for (const o of obs) { const d = Math.abs(cand - o.x) - o.r; if (d < score) score = d; }
            if (score >= 0) { bestX = cand; break; }
            if (score > bestScore) { bestScore = score; bestX = cand; }
        }
        items.push({ id: "i" + items.length, kind, f: room.f, x: bestX, room: room.id, taken: false });
    };
    const free = shuffle(rooms.filter((r) => r.type !== "Foyer"));
    CLUE_KINDS.forEach((k, idx) => { if (free[idx]) placeIn(free[idx], "clue-" + k); });
    let freeIdx = CLUE_KINDS.length;
    if (hasNote && free[freeIdx]) { placeIn(free[freeIdx], "note"); freeIdx++; }
    if (hasKey) placeIn(pick(rooms.filter((r) => r.f !== 3)), "key");
    for (let k = 0; k < batteriesCount; k++) placeIn(pick(rooms), "battery");
    for (let k = 0; k < matchesCount; k++) placeIn(pick(rooms), "matches");
    for (let k = 0; k < saltsCount; k++) placeIn(pick(rooms.filter((r) => r.f === 3)), "salts");

    const digits = {};
    CLUE_KINDS.forEach((k) => { digits[k] = ri(0, 9); });
    const fc = (foyer.x0 + foyer.x1) / 2;
    const attic = floors[0].rooms.map((id) => byId[id])
        .sort((a, b) => Math.abs((b.x0 + b.x1) / 2 - fc) - Math.abs((a.x0 + a.x1) / 2 - fc))[0];
    return {
        seed, worldW, foyerRight, floors, rooms, doors, stairs, items, exit, digits,
        spawn: { f: 2, x: Math.round(fc) },
        ghostSpawn: { f: 0, x: Math.round((attic.x0 + attic.x1) / 2) },
        levelDef: cfg,
    };
}

/* room graph: doors connect neighbors, stairs connect two rooms across floors */
function buildAdj(level, ignoreLocks) {
    const adj = {};
    level.rooms.forEach((r) => { adj[r.id] = []; });
    level.floors.forEach((fl) => {
        for (let i = 1; i < fl.rooms.length; i++) {
            adj[fl.rooms[i - 1]].push({ to: fl.rooms[i], stair: null });
            adj[fl.rooms[i]].push({ to: fl.rooms[i - 1], stair: null });
        }
    });
    level.stairs.forEach((s) => {
        if (s.locked && !ignoreLocks) return;
        adj[s.ra].push({ to: s.rb, stair: s.id });
        adj[s.rb].push({ to: s.ra, stair: s.id });
    });
    return adj;
}
/* to === null -> Set of reachable rooms, otherwise shortest path (array) or null */
function bfs(adj, from, to) {
    const prev = {}; prev[from] = null;
    const q = [from];
    while (q.length) {
        const cur = q.shift();
        if (to !== null && cur === to) break;
        for (const e of adj[cur]) if (!(e.to in prev)) { prev[e.to] = cur; q.push(e.to); }
    }
    if (to === null) return new Set(Object.keys(prev));
    if (!(to in prev)) return null;
    const path = [];
    let cur = to;
    while (cur !== null) { path.push(cur); cur = prev[cur]; }
    return path.reverse();
}
function isSolvable(level) {
    const foyer = level.rooms.find((r) => r.type === "Foyer").id;
    const key = level.items.find((i) => i.kind === "key");
    const reachLocked = bfs(buildAdj(level, false), foyer, null);
    if (key && !reachLocked.has(key.room)) return false;      // key must be reachable without the basement
    const reachAll = bfs(buildAdj(level, true), foyer, null);
    return level.rooms.every((r) => reachAll.has(r.id));
}
function makeLevel(levelDefOrSeed) {
    const def = typeof levelDefOrSeed === "number" ? { seed: levelDefOrSeed >>> 0 } : (levelDefOrSeed || {});
    let s = (def.seed >>> 0) || 1;
    let lvl = genLevel({ ...def, seed: s });
    for (let i = 0; i < 30 && !isSolvable(lvl); i++) {
        s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
        lvl = genLevel({ ...def, seed: s });
    }
    return lvl;
}
/* turn a room path into ghost waypoints (walk / stair) */
function ghostWaypoints(level, path) {
    const byId = {}; level.rooms.forEach((r) => { byId[r.id] = r; });
    const sById = {}; level.stairs.forEach((s) => { sById[s.id] = s; });
    const adj = buildAdj(level, true);
    const wps = [];
    for (let k = 1; k < path.length; k++) {
        const a = byId[path[k - 1]], b = byId[path[k]];
        const edge = adj[a.id].find((e) => e.to === b.id);
        if (!edge) continue;
        if (!edge.stair) {
            wps.push({ t: "walk", f: a.f, x: Math.round((b.x0 + b.x1) / 2) });
        } else {
            const s = sById[edge.stair];
            const up = a.f === s.fBot;
            wps.push({ t: "walk", f: a.f, x: s.x + (up ? -STAIR_HALF : STAIR_HALF) });
            wps.push({ t: "stair", id: s.id, to: up ? 1 : 0 });
        }
    }
    return wps;
}

export const _test = { mulberry32, genLevel, makeLevel, buildAdj, bfs, isSolvable, ghostWaypoints, codeOf, CLUE_KINDS, LEVELS, CAMPAIGN_LEVELS, getLevelDef, generateCampaignLevel, STORAGE_KEY, PROGRESS_SCHEMA };

/* ============================ mount ============================ */

export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"haunted-house"), GAME_CSS);
    const { onExit = () => { } } = context;

    let state = null;
    const input = { l: 0, r: 0, u: 0, d: 0 };
    let raf = 0, lastT = 0, clock = 0, destroyed = false;
    const ui = { help: false, journal: false, cheats: false, keypad: false, pad: "", padMsg: "Enter the 4-digit code." };
    const seen = { toast: -1, scare: -1, wrong: -1, phase: "" };
    const cam = { x: 0, y: 0 };
    const rp = {};                       // smoothed render positions (guest interpolation)
    let toastT = 0, flashT = 0, hover = null;
    let progress = loadProgress();
    let currentLevelNum = Math.max(1, progress.maxUnlocked || 1);
    // Legacy best-time key is no longer used for campaign progression; campaign uses STORAGE_KEY.

    /* UI lokal: jeda membekukan simulasi; panduan tampil setiap kali game dibuka. */
    let paused = false, pauseAnchor = 0;
    ui.help = true;

    /* ------------------------------ DOM ------------------------------ */
    const shell = createGameShell(root, {
      prefix: "hh",
      boardClass: "hh-panel",
      category: context.category || META.category,
      hud: {
        hiddenChips: ["score", "hp", "items"],
        keys: { time: "time", level: "level" },
      },
      info: [
        { raw: '<span class="gui-chip" data-el="nerveChip" title="Nerves">Nerve <span data-hud="nerves"></span></span>' },
        { raw: '<span class="gui-chip" title="Flashlight battery">Torch <span class="hh-batt"><i data-hud="batt"></i></span></span>' },
        { raw: '<span class="gui-chip" data-el="matchChip">Matches <b data-hud="matches">2</b></span>' },
        { raw: '<span class="gui-chip">Clues <b data-hud="clues">0/4</b></span>' },
        { raw: '<span class="gui-chip">Ghost <b data-hud="ghost">-</b></span>' },
        { raw: '<span class="gui-chip" data-el="statusChip">Status <b data-status>Ready</b></span>' },
      ],
      controls: [
        { label: "Journal", icon: "bookOpen", attrs: ' data-act="journal" data-el="journalBtn"' },
      ],
      board: { type: "canvas", className: "hh-canvas", width: 960, height: 540 },
      onBuild(sh) {
        sh.mk("div", { class: "hh-toast", "data-el": "toast" }, sh.board);
        sh.mk("div", { class: "hh-flash", "data-el": "flash" }, sh.board);
      },
      overlays: {
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Goal", paragraphs: [
              "Find the <b>4 digits</b> hidden in the house and the note that tells their order, then unlock the <b>front door in the Foyer</b>. Clear <b>100 handcrafted campaign levels</b>, then survive endless haunted houses from Level 101+.",
            ] },
            { title: "Controls", items: [
              '<span class="gui-kbd">A / D</span> or arrows - move left / right',
              '<span class="gui-kbd">W / S</span> - climb stairs up / down',
              '<span class="gui-kbd">E</span> / click - inspect, open doors, flip switches',
              '<span class="gui-kbd">F</span> - flashlight (drains battery, repels the ghost)',
              '<span class="gui-kbd">M</span> - strike a match (short glow, repels the ghost)',
              '<span class="gui-kbd">J / C / P / R</span> - journal / cheats / pause / restart',
              '<span class="gui-kbd">H / Esc</span> - help / close overlay',
            ] },
            { title: "Rules", paragraphs: [
              "Lit rooms are safe - the ghost refuses to enter. The basement hatch is locked; the brass key is somewhere upstairs. Salts in the basement restore a nerve.",
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
          primaryAttrs: ' data-el="helpPrimary"',
        },
        journal: {
          title: "Clue journal",
          closeLabel: "Close", closeAction: "closejournal",
          body: '<ul class="hh-list" data-el="journalList"></ul>',
        },
        keypad: {
          title: "Front door keypad",
          closeLabel: "Close", closeAction: "closepad",
          body: '<p data-el="padMsg">Enter the 4-digit code.</p>' +
            '<div class="hh-digits"><span data-d="0"></span><span data-d="1"></span><span data-d="2"></span><span data-d="3"></span></div>' +
            '<div class="hh-pad" data-el="pad"><button data-k="1">1</button><button data-k="2">2</button><button data-k="3">3</button><button data-k="4">4</button><button data-k="5">5</button><button data-k="6">6</button><button data-k="7">7</button><button data-k="8">8</button><button data-k="9">9</button><button data-k="clr">clr</button><button data-k="0">0</button><button data-k="ok">ok</button></div>',
        },
        cheats: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "closecheats",
          paragraphs: ["Using cheats disables your best-time record."],
          toggles: [{ key: "cheat", value: "god", label: "Invincible", hint: "ghost can't hurt you" }, { key: "cheat", value: "freeze", label: "Freeze ghost", hint: "it stops moving" }, { key: "cheat", value: "light", label: "Lights on", hint: "see the whole house" }, { key: "cheat", value: "power", label: "Infinite power", hint: "battery & matches" }, { key: "cheat", value: "reveal", label: "Reveal code", hint: "digits shown in journal" }],
          cardActions: [
            { key: "act", value: "cheatTime", label: "+60 seconds", attrs: ' data-act="cheatTime"' },
          ],
        },
        pause: { title: "Paused", primary: "Resume", primaryAction: "resume" },
        end: {
          title: '<span data-el="endTitle">Game over</span>',
          body: '<p data-el="endSub"></p><p data-el="endLevel" style="margin-top:6px;color:var(--gui-ink-muted)"></p>',
          cardActions: [
            { key: "act", value: "nextlevel", label: "Next Level", attrs: ' data-act="nextlevel" data-el="nextBtn"' },
            { key: "act", value: "restart", label: "Retry Level", attrs: ' data-act="restart"' },
          ],
          primary: "",
        },
      },
      pad: {
        build(padEl, { mk }) {
          padEl.dataset.el = "touch";
          padEl.hidden = true;
          const layout = mk("div", { class: "hh-touch-layout" }, padEl);
          const dpad = mk("div", { class: "hh-dpad" }, layout);
          mk("button", { class: "gui-key", type: "button", "data-vk": "u", "aria-label": "Up", text: "U" }, dpad);
          const row = mk("div", { class: "hh-row" }, dpad);
          for (const [vk, label] of [["l","L"],["d","D"],["r","R"]])
            mk("button", { class: "gui-key", type: "button", "data-vk": vk, "aria-label": label, text: label }, row);
          const acts = mk("div", { class: "hh-acts" }, layout);
          for (const [va, label] of [["match","M"],["flash","F"],["interact","E"]])
            mk("button", { class: "gui-key", type: "button", "data-va": va, "aria-label": label, text: label }, acts);
        },
      },
    });

    const $ = (s) => root.querySelector(s);
    const cv = shell.canvas;
    const ctx = cv.getContext("2d");
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = VIEW_W * dpr; cv.height = VIEW_H * dpr;
    cv.style.aspectRatio = VIEW_W + "/" + VIEW_H;
    const light = document.createElement("canvas");
    light.width = VIEW_W * dpr; light.height = VIEW_H * dpr;
    const lctx = light.getContext("2d");
    const toastEl = $('[data-el="toast"]'), flashEl = $('[data-el="flash"]');
    const statusEl = $("[data-status]");
    const hud = {
        nerves: $('[data-hud="nerves"]'), time: $('[data-hud="time"]'), batt: $('[data-hud="batt"]'),
        matches: $('[data-hud="matches"]'), clues: $('[data-hud="clues"]'), ghost: $('[data-hud="ghost"]'),
    };
    const ov = {
        help: $('[data-ov="help"]'), journal: $('[data-ov="journal"]'), keypad: $('[data-ov="keypad"]'),
        cheats: $('[data-ov="cheats"]'), pause: $('[data-ov="pause"]'), end: $('[data-ov="end"]'),
    };
    const buttons = {
        help: $("[data-help]"), cheats: $("[data-cheats]"), pause: $("[data-pause]"),
        journal: $('[data-el="journalBtn"]'),
    };
    root.querySelectorAll("[data-closejournal],[data-closepad],[data-closecheats]").forEach((b) => {
        if (b.hasAttribute("data-closejournal")) b.dataset.act = "closejournal";
        else if (b.hasAttribute("data-closepad")) b.dataset.act = "closepad";
        else b.dataset.act = "closecheats";
    });
    const padCardEl = ov.keypad.querySelector(".gui-card");
    if (padCardEl) padCardEl.dataset.el = "padCard";
    const isTouch = window.matchMedia("(pointer: coarse)").matches || "ontouchstart" in window;
    if (isTouch) {
        shell.app.classList.add("touch");
        $('[data-el="touch"]').removeAttribute("hidden");
    }

    /* --------------------------- state helpers --------------------------- */

    function freshState(levelNum) {
        const def = getLevelDef(levelNum);
        const level = makeLevel(def);
        const nervesMax = Math.max(1, def.nerves || NERVES);
        const player = {
            f: level.spawn.f, x: level.spawn.x, stair: null,
            face: 1, battery: 100, flash: false, matches: 2, matchT: 0, inv: 0,
        };
        return {
            phase: "intro", seed: level.seed, level, player,
            levelNum: Math.max(1, levelNum | 0),
            levelDef: def,
            ghost: { f: level.ghostSpawn.f, x: level.ghostSpawn.x, stair: null, wps: [], wi: 0, repathT: 0, dormT: 0, fleeT: 0, mood: "roam" },
            nerves: nervesMax, nervesMax: nervesMax, timeLeft: Math.max(30, def.time || GAME_SECONDS),
            found: { books: null, clock: null, roses: null, calendar: null },
            orderKnown: false, hasKey: false, firstMove: "",
            cheats: { god: false, freeze: false, light: false, power: false, reveal: false },
            cheatsUsed: false, toast: { id: 0, text: "" }, fx: { scare: 0, wrong: 0 },
            result: "", timeUsed: 0,
        };
    }
    function toast(text) { state.toast = { id: state.toast.id + 1, text }; }
    const stairById = (id) => state.level.stairs.find((s) => s.id === id);
    const roomAt = (f, x) => {
        const fl = state.level.floors[f];
        for (const id of fl.rooms) {
            const r = state.level.rooms.find((rr) => rr.id === id);
            if (x >= r.x0 && x <= r.x1) return r;
        }
        const ids = fl.rooms;
        return state.level.rooms.find((rr) => rr.id === (x < fl.x0 ? ids[0] : ids[ids.length - 1]));
    };
    const playerY = (p) => {
        if (!p.stair) return FLOOR_Y[p.f];
        const s = stairById(p.stair.id);
        return s ? FLOOR_Y[s.fBot] + (FLOOR_Y[s.fTop] - FLOOR_Y[s.fBot]) * p.stair.t : FLOOR_Y[p.f];
    };
    const ghostY = (g) => {
        if (!g.stair) return FLOOR_Y[g.f];
        const s = stairById(g.stair.id);
        return s ? FLOOR_Y[s.fBot] + (FLOOR_Y[s.fTop] - FLOOR_Y[s.fBot]) * g.stair.t : FLOOR_Y[g.f];
    };

    function startRun(levelNum) {
        const prevFx = state ? state.fx : null;
        const prevToast = state ? state.toast : null;
        const lvlNum = Math.max(1, levelNum || currentLevelNum || 1);
        currentLevelNum = lvlNum;
        state = freshState(lvlNum);
        if (prevFx) { state.fx = prevFx; state.toast = prevToast; }
        const def = state.levelDef;
        const p = state.player;
        const sp = state.level.spawn;
        p.f = sp.f; p.x = sp.x; p.stair = null; p.face = 1;
        p.battery = 100; p.flash = false; p.matches = 2; p.matchT = 0; p.inv = 0;
        const lv = state.level;
        const dormS = def.ghost?.dorm ?? DORM_S;
        state.ghost = { f: lv.ghostSpawn.f, x: lv.ghostSpawn.x, stair: null, wps: [], wi: 0, repathT: 0, dormT: 0, fleeT: 0, mood: "roam" };
        state.nerves = Math.max(1, def.nerves || NERVES);
        state.nervesMax = state.nerves;
        state.timeLeft = Math.max(30, def.time || GAME_SECONDS);
        state.found = { books: null, clock: null, roses: null, calendar: null };
        state.orderKnown = false; state.hasKey = false;
        state.cheats = { god: false, freeze: false, light: false, power: false, reveal: false };
        state.cheatsUsed = false; state.result = ""; state.timeUsed = 0;
        state.firstMove = Math.random() < 0.5 ? "player" : "ghost";
        state.ghost.dormT = state.firstMove === "player" ? dormS : 0;
        state.phase = "playing";
        ui.keypad = false; ui.pad = "";
        input.l = input.r = input.u = input.d = 0;
        toast(state.firstMove === "player"
            ? "Level " + lvlNum + ": you move first - ghost dormant for " + dormS + "s."
            : "Level " + lvlNum + ": the ghost moves first - it is already awake!");

        refreshInput();
    }
    function endRun(win, reason) {
        state.phase = win ? "won" : "lost";
        state.result = reason;
        const total = Math.max(30, state.levelDef?.time || GAME_SECONDS);
        state.timeUsed = Math.max(0, Math.round(total - state.timeLeft));
        state.canAdvance = false;
        if (win && !state.cheatsUsed) {
            const lvl = state.levelNum || 1;
            progress.maxUnlocked = Math.max(progress.maxUnlocked || 1, lvl + 1);
            const prev = Number(progress.bestTimes[String(lvl)]);
            if (!prev || state.timeUsed < prev) progress.bestTimes[String(lvl)] = state.timeUsed;
            saveProgress(progress);
            state.canAdvance = true;
        } else if (win) {
            state.canAdvance = true; // can advance but no record
        }
    }

    /* --------------------------- simulation (host only) --------------------------- */

    function stepPlayer(p, inp, dt) {
        if (p.inv > 0) p.inv -= dt;
        if (p.matchT > 0) p.matchT -= dt;
        if (p.flash && !state.cheats.power) {
            p.battery -= BATTERY_DRAIN * dt;
            if (p.battery <= 0) { p.battery = 0; p.flash = false; }
        }
        if (p.stair) {
            const s = stairById(p.stair.id);
            const dir = (inp.u ? 1 : 0) - (inp.d ? 1 : 0);
            p.stair.t += dir * STAIR_SPEED * dt;
            if (p.stair.t >= 1) { p.f = s.fTop; p.x = s.x + STAIR_HALF; p.stair = null; }
            else if (p.stair.t <= 0) { p.f = s.fBot; p.x = s.x - STAIR_HALF; p.stair = null; }
            else p.x = s.x - STAIR_HALF + 2 * STAIR_HALF * p.stair.t;
            return;
        }
        const dir = (inp.r ? 1 : 0) - (inp.l ? 1 : 0);
        if (dir) {
            p.face = dir;
            const fl = state.level.floors[p.f];
            let nx = Math.max(fl.x0 + 12, Math.min(fl.x1 - 12, p.x + dir * PLAYER_SPEED * dt));
            for (const d of state.level.doors) {
                if (d.f !== p.f || d.open) continue;
                if (dir > 0 && p.x <= d.x - 10 && nx > d.x - 10) nx = d.x - 10;
                if (dir < 0 && p.x >= d.x + 10 && nx < d.x + 10) nx = d.x + 10;
            }
            p.x = nx;
        }
        if (inp.u || inp.d) {
            for (const s of state.level.stairs) {
                if (inp.u && p.f === s.fBot && Math.abs(p.x - (s.x - STAIR_HALF)) < 24) {
                    if (!s.locked) p.stair = { id: s.id, t: 0 };
                    break;
                }
                if (inp.d && p.f === s.fTop && Math.abs(p.x - (s.x + STAIR_HALF)) < 24) {
                    if (!s.locked) p.stair = { id: s.id, t: 1 };
                    break;
                }
            }
        }
    }

    function ghostRoomKey(g) {
        if (g.stair) { const s = stairById(g.stair.id); return g.stair.t < 0.5 ? s.rb : s.ra; }
        return roomAt(g.f, g.x).id;
    }
    function repathGhost() {
        const g = state.ghost, lv = state.level;
        const prey = state.player;
        const unlit = lv.rooms.filter((r) => !r.lampOn);
        let targetKey;
        const gd = state.levelDef?.ghost || {};
        const chaseP = gd.chaseP ?? CHASE_P;
        const repathH = gd.repathHunt || [0.5, 0.3];
        const repathR = gd.repathRoam || [0.9, 0.6];
        if (g.fleeT > 0) {
            let bd = -1; targetKey = ghostRoomKey(g);
            for (const r of unlit) {
                const d = Math.abs((r.x0 + r.x1) / 2 - prey.x) + Math.abs(r.f - prey.f) * 300;
                if (d > bd) { bd = d; targetKey = r.id; }
            }
            g.mood = "flee";
        } else if (Math.random() < chaseP) {
            const rk = roomAt(prey.f, prey.x).id;
            const lit = lv.rooms.find((r) => r.id === rk).lampOn;
            targetKey = lit ? (unlit.length ? unlit[(Math.random() * unlit.length) | 0].id : rk) : rk;
            g.mood = lit ? "roam" : "hunt";
        } else {
            targetKey = unlit.length ? unlit[(Math.random() * unlit.length) | 0].id : ghostRoomKey(g);
            g.mood = "roam";
        }
        const path = bfs(buildAdj(lv, true), ghostRoomKey(g), targetKey);
        g.wps = path && path.length > 1 ? ghostWaypoints(lv, path) : [];
        g.wi = 0;
        g.repathT = g.mood === "hunt" ? repathH[0] + Math.random() * repathH[1] : repathR[0] + Math.random() * repathR[1];
    }
    function stepGhost(dt) {
        const g = state.ghost;
        if (state.cheats.freeze || g.dormT > 0) { if (g.dormT > 0) g.dormT -= dt; return; }
        if (g.fleeT > 0) g.fleeT -= dt;
        const gy = ghostY(g);
        const gr = state.level.rooms.find((r) => r.id === ghostRoomKey(g));
        if (gr && gr.lampOn && g.fleeT <= 0) { g.fleeT = 2.5; g.repathT = 0; }
        const p = state.player;
        const dx = g.x - p.x, dy = gy - playerY(p);
        const beam = p.flash && (p.battery > 0 || state.cheats.power) && dx * p.face > 0 && Math.abs(dx) < 210 && Math.abs(dy) < 70;
        const match = p.matchT > 0 && Math.abs(dx) < 120 && Math.abs(dy) < 70;
        if ((beam || match) && g.fleeT <= 0.4) { g.fleeT = 2.2; g.repathT = 0; }
        if (!g.stair) {
            g.repathT -= dt;
            if (g.repathT <= 0) repathGhost();
        }
        const gd = state.levelDef?.ghost || {};
        const speed = g.fleeT > 0 ? (gd.flee ?? GHOST_FLEE) : g.mood === "hunt" ? (gd.hunt ?? GHOST_HUNT) : (gd.roam ?? GHOST_ROAM);
        const wp = g.wps[g.wi];
        if (wp) {
            if (wp.t === "walk") {
                const dx = wp.x - g.x;
                g.x += Math.sign(dx) * Math.min(Math.abs(dx), speed * dt);
                if (Math.abs(wp.x - g.x) < 2) { g.x = wp.x; g.wi++; }
            } else {
                const s = stairById(wp.id);
                if (!g.stair) g.stair = { id: s.id, t: g.f === s.fBot ? 0 : 1 };
                const dir = wp.to === 1 ? 1 : -1;
                g.stair.t += dir * 0.8 * dt;
                g.x = s.x - STAIR_HALF + 2 * STAIR_HALF * Math.max(0, Math.min(1, g.stair.t));
                if ((dir > 0 && g.stair.t >= 1) || (dir < 0 && g.stair.t <= 0)) {
                    g.f = wp.to === 1 ? s.fTop : s.fBot;
                    g.x = s.x + (wp.to === 1 ? STAIR_HALF : -STAIR_HALF);
                    g.stair = null; g.wi++;
                }
            }
        }
        if (state.cheats.god || p.inv > 0) return;
        if (Math.abs(g.x - p.x) < CATCH_R && Math.abs(ghostY(g) - playerY(p)) < 40) {
            state.nerves -= 1; state.fx.scare += 1; p.inv = INV_S;
            let bd = -1, far = state.level.rooms[0];
            for (const r of state.level.rooms) {
                const d = Math.abs((r.x0 + r.x1) / 2 - p.x) + Math.abs(r.f - p.f) * 300;
                if (d > bd) { bd = d; far = r; }
            }
            g.f = far.f; g.x = (far.x0 + far.x1) / 2; g.stair = null; g.wps = []; g.wi = 0; g.fleeT = 3; g.repathT = 3;
            if (state.nerves <= 0) endRun(false, "The ghost drained your last nerve.");
            else toast("The ghost touched you - 1 nerve lost. It flees across the house.");
        }
    }
    function simulate(dt) {
        if (!state || state.phase !== "playing") return;
        state.timeLeft -= dt;
        if (state.timeLeft <= 0) { state.timeLeft = 0; endRun(false, "Midnight struck before you escaped."); return; }
        stepPlayer(state.player, input, dt);
        stepGhost(dt);
    }

    /* --------------------------- interactions --------------------------- */

    function targetsFor(p) {
        if (p.stair) return [];
        const lv = state.level, out = [];
        const add = (kind, id, x, f, r) => {
            if (f === p.f && Math.abs(x - p.x) <= r) out.push({ kind, id, x, f, r, d: Math.abs(x - p.x) });
        };
        lv.items.forEach((it) => { if (!it.taken) add("item", it.id, it.x, it.f, 42); });
        lv.rooms.forEach((rm) => { if (rm.sw) add("switch", rm.id, rm.sw.x, rm.f, 42); });
        lv.doors.forEach((d) => add("door", d.id, d.x, d.f, 46));
        lv.stairs.forEach((s) => {
            if (s.locked) { add("hatch", s.id, s.x - STAIR_HALF, s.fBot, 42); add("hatch", s.id, s.x + STAIR_HALF, s.fTop, 42); }
        });
        add("exit", "exit", lv.exit.x, lv.exit.f, 62);
        out.sort((a, b) => a.d - b.d);
        return out;
    }
    const nearestTarget = (p) => targetsFor(p)[0] || null;

    function doInteract(p, t) {
        const lv = state.level;
        if (t.kind === "item") {
            const it = lv.items.find((i) => i.id === t.id);
            if (!it || it.taken) return;
            it.taken = true;
            if (it.kind.indexOf("clue-") === 0) {
                const k = it.kind.slice(5);
                state.found[k] = lv.digits[k];
                toast("Clue found - " + k + ": " + lv.digits[k] + ".");
            } else if (it.kind === "note") { state.orderKnown = true; toast("Torn note: the order is books, clock, roses, calendar."); }
            else if (it.kind === "key") { state.hasKey = true; toast("A brass key! It should open the basement hatch."); }
            else if (it.kind === "battery") { p.battery = Math.min(100, p.battery + 60); toast("Battery pack: torch +60%."); }
            else if (it.kind === "matches") { p.matches = Math.min(6, p.matches + 2); toast("Matchbox: +2 matches."); }
            else if (it.kind === "salts") { state.nerves = Math.min(state.nervesMax || NERVES, state.nerves + 1); toast("Calming salts - 1 nerve restored."); }
        } else if (t.kind === "switch") {
            const rm = lv.rooms.find((r) => r.id === t.id);
            rm.lampOn = !rm.lampOn;
            toast(rm.lampOn ? "Lights on - the ghost refuses to enter lit rooms." : "Lights off.");
        } else if (t.kind === "door") {
            const d = lv.doors.find((x) => x.id === t.id);
            d.open = !d.open;
            const pl = state.player;
            if (!d.open && pl.f === d.f && !pl.stair && Math.abs(pl.x - d.x) < 12)
                pl.x = d.x + (pl.x >= d.x ? 12 : -12);
        } else if (t.kind === "hatch") {
            const s = stairById(t.id);
            if (state.hasKey) { s.locked = false; toast("The basement hatch unlocks with a click."); }
            else toast("Locked. A brass key must be hidden somewhere upstairs.");
        }

    }

    function applyAction(a) {
        if (!state || !a || typeof a !== "object") return;
        /* Jeda membekukan aksi game; restart/start tetap diizinkan. */
        if (paused && a.type !== "restart" && a.type !== "start") return;
        const p = state.player;
        switch (a.type) {
            case "input": {
                const i = a.input || {};
                input.l = i.l ? 1 : 0; input.r = i.r ? 1 : 0;
                input.u = i.u ? 1 : 0; input.d = i.d ? 1 : 0;
                break;
            }
            case "start": if (state.phase === "intro") startRun(); break;
            case "restart": startRun(); break;
            case "flash":
                if (state.phase !== "playing") break;
                if (!p.flash && p.battery <= 0 && !state.cheats.power) { toast("The battery is dead. Find a battery pack.");  }
                else { p.flash = !p.flash;  }
                break;
            case "match":
                if (state.phase !== "playing" || p.matchT > 0) break;
                if (p.matches > 0 || state.cheats.power) {
                    if (!state.cheats.power) p.matches -= 1;
                    p.matchT = MATCH_S;
                } else { toast("No matches left.");  }
                break;
            case "interact": {
                if (state.phase !== "playing") break;
                const list = targetsFor(p);
                const t = (a.id && list.find((x) => x.id === a.id)) || list[0] || null;
                if (!t) { toast("Nothing within reach.");  }
                else if (t.kind !== "exit") doInteract(p, t);
                break;
            }
            case "stair": {
                if (state.phase !== "playing" || p.stair) break;
                const s = stairById(a.id);
                if (!s) break;
                if (s.locked) { toast(state.hasKey ? "Press E at the hatch to unlock it first." : "The basement hatch is locked.");  break; }
                if (a.dir === "up" && p.f === s.fBot && Math.abs(p.x - (s.x - STAIR_HALF)) < 30) { p.stair = { id: s.id, t: 0 };  }
                else if (a.dir === "down" && p.f === s.fTop && Math.abs(p.x - (s.x + STAIR_HALF)) < 30) { p.stair = { id: s.id, t: 1 };  }
                break;
            }
            case "code": {
                if (state.phase !== "playing") break;
                const near = p.f === state.level.exit.f && !p.stair && Math.abs(p.x - state.level.exit.x) < 70;
                if (!near) { toast("Stand at the front door in the Foyer first.");  break; }
                if (typeof a.value === "string" && a.value === codeOf(state.level.digits))
                    endRun(true, "The keypad beeps - the front door swings open.");
                else { state.fx.wrong += 1; toast("Wrong code.");  }
                break;
            }
            case "cheat": {
                state.cheatsUsed = true;
                if (a.key === "time") { state.timeLeft = Math.min(999, state.timeLeft + 60); toast("+60 seconds."); }
                else if (a.key in state.cheats) { state.cheats[a.key] = !state.cheats[a.key]; toast("Cheat " + a.key + ": " + (state.cheats[a.key] ? "ON" : "OFF")); }

                break;
            }
        }
    }

    /* --------------------------- rendering --------------------------- */

    function rr(c, x, y, w, h, r) {
        c.beginPath();
        c.moveTo(x + r, y);
        c.arcTo(x + w, y, x + w, y + h, r);
        c.arcTo(x + w, y + h, x, y + h, r);
        c.arcTo(x, y + h, x, y, r);
        c.arcTo(x, y, x + w, y, r);
        c.closePath();
    }
    function furniture(c, rm) {
        const y = FLOOR_Y[rm.f], cx = (rm.x0 + rm.x1) / 2;
        const c1 = "#1d2537", c2 = "#2c3852";
        const R = (x, yy, w, h, col) => { c.fillStyle = col; c.fillRect(x, yy, w, h); };
        switch (rm.type) {
            case "Bedroom": R(cx - 60, y - 26, 120, 26, c1); R(cx - 66, y - 42, 12, 42, c2); R(cx - 48, y - 34, 28, 10, c2); break;
            case "Study": R(cx - 50, y - 30, 100, 8, c2); R(cx - 44, y - 22, 8, 22, c1); R(cx + 36, y - 22, 8, 22, c1); R(cx - 18, y - 46, 36, 16, c1); break;
            case "Library": R(cx - 55, y - 72, 110, 72, c1); for (let i = 0; i < 5; i++) { R(cx - 47 + i * 20, y - 64, 12, 26, c2); R(cx - 47 + i * 20, y - 32, 12, 24, c2); } break;
            case "Bathroom": R(cx - 45, y - 24, 90, 24, c2); R(cx - 38, y - 30, 76, 8, c1); break;
            case "Kitchen": R(cx - 55, y - 30, 110, 30, c1); R(cx - 55, y - 36, 110, 6, c2); c.strokeStyle = c2; c.lineWidth = 3; c.beginPath(); c.arc(cx - 18, y - 46, 9, 0, 7); c.stroke(); break;
            case "Dining": R(cx - 60, y - 28, 120, 8, c2); R(cx - 50, y - 20, 8, 20, c1); R(cx + 42, y - 20, 8, 20, c1); R(cx - 8, y - 44, 16, 16, c1); break;
            case "Living Room": R(cx - 60, y - 24, 120, 24, c1); R(cx - 66, y - 40, 12, 40, c2); R(cx + 54, y - 40, 12, 40, c2); break;
            case "Hall": R(cx - 40, y - 62, 80, 4, c2); R(cx - 30, y - 58, 4, 22, c2); R(cx + 26, y - 58, 4, 22, c2); break;
            case "Foyer": R(cx - 34, y - 4, 68, 4, c2); break;
            case "Attic": R(cx - 52, y - 30, 44, 30, c1); R(cx + 8, y - 22, 40, 22, c1); break;
            case "Storage": case "Cellar": R(cx - 56, y - 28, 40, 28, c1); R(cx - 10, y - 38, 42, 38, c1); R(cx + 38, y - 20, 26, 20, c1); break;
            case "Crawl Space": R(cx - 40, y - 14, 80, 14, c1); break;
            case "Boiler Room": c.fillStyle = c1; c.beginPath(); c.arc(cx, y - 26, 24, 0, 7); c.fill(); R(cx - 4, y - 66, 8, 22, c2); break;
            case "Wine Cellar": R(cx - 50, y - 52, 100, 52, c1); for (let i = 0; i < 4; i++) { c.fillStyle = c2; c.beginPath(); c.arc(cx - 36 + i * 24, y - 26, 7, 0, 7); c.fill(); } break;
            default: R(cx - 40, y - 24, 80, 24, c1);
        }
    }
    function drawItem(c, it) {
        const y = FLOOR_Y[it.f] - 16;
        c.save(); c.translate(it.x, y);
        const k = it.kind;
        if (k.indexOf("clue-") === 0) {
            c.fillStyle = "#fbbf24"; rr(c, -9, -9, 18, 18, 4); c.fill();
            c.fillStyle = "#0a0e17";
            const sub = k.slice(5);
            if (sub === "books") { c.fillRect(-5, -5, 3, 10); c.fillRect(-1, -5, 3, 10); c.fillRect(3, -5, 3, 10); }
            else if (sub === "clock") { c.beginPath(); c.arc(0, 0, 5, 0, 7); c.fill(); c.strokeStyle = "#fbbf24"; c.lineWidth = 1.5; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -3); c.stroke(); }
            else if (sub === "roses") { c.beginPath(); c.arc(-3, -2, 2.4, 0, 7); c.arc(3, -2, 2.4, 0, 7); c.arc(0, 3, 2.4, 0, 7); c.fill(); }
            else { c.fillRect(-5, -5, 10, 10); c.fillStyle = "#fbbf24"; c.fillRect(-5, -5, 10, 3); }
        } else if (k === "note") { c.fillStyle = "#e7eaf2"; c.fillRect(-7, -9, 14, 18); c.strokeStyle = "#8b93a7"; c.lineWidth = 1.5; c.beginPath(); c.moveTo(-4, -4); c.lineTo(4, -4); c.moveTo(-4, 0); c.lineTo(4, 0); c.moveTo(-4, 4); c.lineTo(2, 4); c.stroke(); }
        else if (k === "key") { c.strokeStyle = "#fde68a"; c.lineWidth = 2.5; c.beginPath(); c.arc(-3, -3, 4, 0, 7); c.moveTo(0, 0); c.lineTo(7, 7); c.moveTo(4, 4); c.lineTo(7, 1); c.stroke(); }
        else if (k === "battery") { c.fillStyle = "#34d399"; rr(c, -6, -8, 12, 16, 3); c.fill(); c.fillRect(-2, -11, 4, 3); }
        else if (k === "matches") { c.strokeStyle = "#d6b98c"; c.lineWidth = 2.5; c.beginPath(); c.moveTo(-4, 8); c.lineTo(4, -6); c.stroke(); c.fillStyle = "#f87171"; c.beginPath(); c.arc(4, -6, 3, 0, 7); c.fill(); }
        else if (k === "salts") { c.fillStyle = "#38bdf8"; rr(c, -7, -7, 14, 14, 3); c.fill(); c.fillStyle = "#0a0e17"; c.fillRect(-4, -2, 8, 4); }
        c.restore();
    }
    function drawPlayer(c, p) {
        const pos = rp.p0; if (!pos) return;
        const col = "#22d3ee";
        const blink = p.inv > 0 && Math.floor(clock * 12) % 2 === 0;
        c.globalAlpha = blink ? 0.35 : 1;
        c.fillStyle = col; rr(c, pos.x - 8, pos.y - 30, 16, 28, 7); c.fill();
        c.fillStyle = "#e7eaf2"; c.beginPath(); c.arc(pos.x, pos.y - 37, 7, 0, 7); c.fill();
        c.fillStyle = "#0a0e17"; c.fillRect(pos.x + p.face * 2 - 1, pos.y - 39, 3, 3);
        if (p.flash && (p.battery > 0 || state.cheats.power)) { c.fillStyle = "#fde68a"; c.fillRect(pos.x + p.face * 9 - 3, pos.y - 24, 7, 5); }
        if (p.matchT > 0) {
            const fx = pos.x - p.face * 11;
            c.fillStyle = "#fb923c"; c.beginPath(); c.arc(fx, pos.y - 26, 3.5 + Math.sin(clock * 20) * 1, 0, 7); c.fill();
        }
        c.font = "600 10px system-ui, sans-serif"; c.textAlign = "center";
        c.fillStyle = col;
        c.fillText("You", pos.x, pos.y - 50);
        c.globalAlpha = 1;
    }
    function drawGhost(c) {
        const pos = rp.ghost; if (!pos) return;
        const g = state.ghost;
        const bob = Math.sin(clock * 2.2) * 5;
        const x = pos.x, y = pos.y - 26 + bob;
        c.globalAlpha = g.dormT > 0 ? 0.35 : 0.8;
        c.fillStyle = "#c7d2fe";
        c.beginPath();
        c.moveTo(x - 20, y + 18);
        c.lineTo(x - 20, y - 4);
        c.arc(x, y - 4, 20, Math.PI, 0);
        c.lineTo(x + 20, y + 18);
        for (let i = 0; i < 4; i++) c.quadraticCurveTo(x + 20 - 10 * i - 5, y + 12 + (i % 2 ? 6 : 0), x + 20 - 10 * (i + 1), y + 18);
        c.closePath(); c.fill();
        c.fillStyle = "#1e1b4b";
        c.beginPath(); c.arc(x - 7, y - 6, 3, 0, 7); c.arc(x + 7, y - 6, 3, 0, 7); c.fill();
        if (g.dormT > 0) { c.font = "700 12px system-ui"; c.fillStyle = "#8b93a7"; c.fillText("z z", x + 22, y - 18); }
        c.globalAlpha = 1;
    }

    function draw(dt) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = "#0a0e17"; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
        if (!state) {
            ctx.fillStyle = "#8b93a7"; ctx.font = "500 15px system-ui, sans-serif"; ctx.textAlign = "center";
            ctx.fillText("Waiting for the host to open the house...", VIEW_W / 2, VIEW_H / 2);
            return;
        }
        const lv = state.level;
        const targets = {
            p0: { x: state.player.x, y: playerY(state.player) },
            ghost: { x: state.ghost.x, y: ghostY(state.ghost) },
        };
        for (const id in targets) {
            if (!rp[id]) rp[id] = { x: targets[id].x, y: targets[id].y };
            rp[id].x = targets[id].x;
            rp[id].y = targets[id].y;
        }
        const mePos = rp.p0;
        const tx = Math.max(0, Math.min(lv.worldW - VIEW_W, mePos.x - VIEW_W / 2));
        const ty = Math.max(0, Math.min(WORLD_H - VIEW_H, mePos.y - VIEW_H / 2 - 30));
        const ck = 1 - Math.exp(-dt * 6);
        cam.x += (tx - cam.x) * ck; cam.y += (ty - cam.y) * ck;

        ctx.save();
        ctx.translate(-cam.x, -cam.y);
        /* house shell */
        lv.floors.forEach((fl) => {
            const y = fl.y;
            ctx.fillStyle = "#141a2b"; ctx.fillRect(fl.x0 - 10, y, fl.x1 - fl.x0 + 20, 10);
            ctx.strokeStyle = "#26304a"; ctx.lineWidth = 2;
            ctx.strokeRect(fl.x0 - 10, y - ROOM_H, fl.x1 - fl.x0 + 20, ROOM_H + 10);
        });
        const attic = lv.floors[0];
        ctx.strokeStyle = "#26304a"; ctx.lineWidth = 2; ctx.beginPath();
        ctx.moveTo(attic.x0 - 24, attic.y - ROOM_H);
        ctx.lineTo((attic.x0 + attic.x1) / 2, attic.y - ROOM_H - 42);
        ctx.lineTo(attic.x1 + 24, attic.y - ROOM_H); ctx.stroke();
        /* rooms */
        lv.rooms.forEach((rm) => {
            const y = FLOOR_Y[rm.f];
            if (rm.lampOn) { ctx.fillStyle = "#221d10"; ctx.fillRect(rm.x0, y - ROOM_H, rm.x1 - rm.x0, ROOM_H); }
            if (rm.i > 0) { ctx.strokeStyle = "#26304a"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(rm.x0, y - ROOM_H); ctx.lineTo(rm.x0, y); ctx.stroke(); }
            ctx.font = "600 10px system-ui, sans-serif"; ctx.textAlign = "left";
            ctx.fillStyle = rm.lampOn ? "#a89968" : "#4d5670";
            ctx.fillText(rm.type.toUpperCase(), rm.x0 + 10, y - ROOM_H + 16);
            furniture(ctx, rm);
            if (rm.sw) {
                ctx.fillStyle = "#2c3852"; ctx.fillRect(rm.sw.x - 5, y - 66, 10, 16);
                ctx.fillStyle = rm.lampOn ? "#fbbf24" : "#4d5670";
                ctx.fillRect(rm.sw.x - 3, rm.lampOn ? y - 64 : y - 56, 6, 6);
            }
            if (rm.lampOn) {
                const cx = (rm.x0 + rm.x1) / 2;
                ctx.strokeStyle = "#4d5670"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx, y - ROOM_H); ctx.lineTo(cx, y - ROOM_H + 14); ctx.stroke();
                ctx.fillStyle = "#fde68a"; ctx.beginPath(); ctx.arc(cx, y - ROOM_H + 20, 6, 0, 7); ctx.fill();
            }
        });
        /* stairs */
        lv.stairs.forEach((s) => {
            const yT = FLOOR_Y[s.fTop], yB = FLOOR_Y[s.fBot];
            ctx.strokeStyle = s.locked ? "#3d3050" : "#33405f"; ctx.lineWidth = 3;
            ctx.beginPath();
            const steps = 6;
            for (let i = 0; i <= steps; i++) {
                const sx = s.x - STAIR_HALF + (2 * STAIR_HALF * i) / steps;
                const sy = yB + ((yT - yB) * i) / steps;
                if (i === 0) ctx.moveTo(sx, sy); else { ctx.lineTo(sx, sy + (yT - yB) / steps); ctx.lineTo(sx, sy); }
            }
            ctx.stroke();
            if (s.locked) {
                const lx = s.x - STAIR_HALF, ly = yB - 14;
                ctx.strokeStyle = "#f87171"; ctx.lineWidth = 2.5;
                ctx.strokeRect(lx - 7, ly - 4, 14, 11);
                ctx.beginPath(); ctx.arc(lx, ly - 4, 5, Math.PI, 0); ctx.stroke();
            }
        });
        /* doors */
        lv.doors.forEach((d) => {
            const y = FLOOR_Y[d.f];
            if (d.open) {
                ctx.strokeStyle = "#3b476b"; ctx.lineWidth = 2;
                ctx.strokeRect(d.x - 5, y - 72, 10, 72);
                ctx.globalAlpha = 0.5; ctx.fillStyle = "#3b476b";
                ctx.fillRect(d.x - 5, y - 72, 3, 72); ctx.globalAlpha = 1;
            } else {
                ctx.fillStyle = "#46536f"; rr(ctx, d.x - 6, y - 74, 12, 74, 3); ctx.fill();
                ctx.fillStyle = "#fde68a"; ctx.beginPath(); ctx.arc(d.x + 2, y - 36, 2, 0, 7); ctx.fill();
            }
        });
        /* exit */
        {
            const y = FLOOR_Y[lv.exit.f], x = lv.exit.x;
            ctx.fillStyle = state.phase === "won" ? "#14532d" : "#3f2d12";
            rr(ctx, x - 22, y - 96, 44, 96, 5); ctx.fill();
            ctx.strokeStyle = state.phase === "won" ? "#4ade80" : "#a16207"; ctx.lineWidth = 2;
            rr(ctx, x - 22, y - 96, 44, 96, 5); ctx.stroke();
            ctx.fillStyle = "#0a0e17"; ctx.fillRect(x - 9, y - 72, 18, 24);
            ctx.fillStyle = "#fde68a";
            for (let i = 0; i < 6; i++) ctx.fillRect(x - 6 + (i % 3) * 5, y - 68 + Math.floor(i / 3) * 8, 3, 3);
            ctx.font = "700 10px system-ui"; ctx.textAlign = "center"; ctx.fillStyle = "#fde68a";
            ctx.fillText("EXIT", x, y - 102);
        }
        /* items */
        lv.items.forEach((it) => { if (!it.taken) drawItem(ctx, it); });
        /* actors */
        drawPlayer(ctx, state.player);
        drawGhost(ctx);
        /* hover / in-range highlight */
        if (hover && hover.ok && state.phase === "playing") {
            ctx.strokeStyle = "#22d3ee"; ctx.lineWidth = 1.5; ctx.setLineDash([4, 4]);
            ctx.beginPath(); ctx.arc(hover.x, FLOOR_Y[hover.f] - 24, 24, 0, 7); ctx.stroke();
            ctx.setLineDash([]);
        }
        ctx.restore();

        /* lighting pass */
        if (!state.cheats.light) {
            lctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            lctx.clearRect(0, 0, VIEW_W, VIEW_H);
            lctx.fillStyle = "rgba(4,6,13,0.93)"; lctx.fillRect(0, 0, VIEW_W, VIEW_H);
            lctx.globalCompositeOperation = "destination-out";
            lctx.save(); lctx.translate(-cam.x, -cam.y);
            const hole = (x, y, r, a) => {
                const g = lctx.createRadialGradient(x, y, 0, x, y, r);
                g.addColorStop(0, "rgba(0,0,0," + a + ")"); g.addColorStop(1, "rgba(0,0,0,0)");
                lctx.fillStyle = g; lctx.beginPath(); lctx.arc(x, y, r, 0, 7); lctx.fill();
            };
            lv.rooms.forEach((rm) => {
                if (!rm.lampOn) return;
                lctx.fillStyle = "rgba(0,0,0,0.96)";
                lctx.fillRect(rm.x0, FLOOR_Y[rm.f] - ROOM_H, rm.x1 - rm.x0, ROOM_H);
            });
            {
                const p = state.player, pos = rp.p0;
                hole(pos.x, pos.y - 22, 68, 0.85);
                if (p.flash && (p.battery > 0 || state.cheats.power)) {
                    lctx.save();
                    lctx.beginPath();
                    lctx.moveTo(pos.x, pos.y - 24);
                    lctx.lineTo(pos.x + p.face * 235, pos.y - 78);
                    lctx.lineTo(pos.x + p.face * 235, pos.y + 26);
                    lctx.closePath(); lctx.clip();
                    hole(pos.x + p.face * 90, pos.y - 24, 210, 0.95);
                    lctx.restore();
                }
                if (p.matchT > 0) hole(pos.x, pos.y - 24, 120 + Math.sin(clock * 18) * 6, 0.95);
            }
            hole(rp.ghost.x, rp.ghost.y - 26, 44, 0.5);
            hole(lv.exit.x, FLOOR_Y[lv.exit.f] - 50, 42, 0.45);
            lv.items.forEach((it) => { if (!it.taken) hole(it.x, FLOOR_Y[it.f] - 16, 17, 0.4); });
            lctx.restore();
            lctx.globalCompositeOperation = "source-over";
            ctx.drawImage(light, 0, 0, VIEW_W, VIEW_H);
        }

        /* minimap */
        {
            const mw = 150, mx = VIEW_W - mw - 16, my = 14, sc = mw / lv.worldW;
            ctx.fillStyle = "#0d1220cc"; rr(ctx, mx - 10, my - 8, mw + 20, 4 * 16 + 10, 8); ctx.fill();
            ctx.font = "600 9px system-ui"; ctx.textAlign = "left";
            const letters = ["A", "U", "G", "B"];
            lv.floors.forEach((fl, f) => {
                ctx.fillStyle = "#4d5670"; ctx.fillText(letters[f], mx - 8, my + f * 16 + 8);
                lv.rooms.forEach((rm) => {
                    if (rm.f !== f) return;
                    ctx.fillStyle = rm.lampOn ? "#3a331a" : "#1b2236";
                    ctx.fillRect(mx + rm.x0 * sc, my + f * 16, (rm.x1 - rm.x0) * sc - 1, 10);
                });
            });
            ctx.fillStyle = "#fde68a"; ctx.fillRect(mx + lv.exit.x * sc - 1, my + lv.exit.f * 16, 3, 10);
            ctx.fillStyle = "#22d3ee";
            ctx.beginPath();
            ctx.arc(mx + state.player.x * sc, my + state.player.f * 16 + 5, 3, 0, 7);
            ctx.fill();
            ctx.fillStyle = "#f87171";
            ctx.beginPath(); ctx.arc(mx + state.ghost.x * sc, my + state.ghost.f * 16 + 5, 3 + Math.sin(clock * 4), 0, 7); ctx.fill();
        }
    }

    /* --------------------------- HUD & overlays --------------------------- */

    const hudCache = {};
    const setTxt = (el, key, val) => { if (hudCache[key] !== val) { hudCache[key] = val; el.textContent = val; } };
    const fmt = (t) => Math.floor(t / 60) + ":" + String(Math.floor(t % 60)).padStart(2, "0");

    function syncHud() {
        if (!state) { setTxt(statusEl, "status", "Ready"); return; }
        shell.setChip("level", String(state.levelNum || 1));
        const me = state.player;
        const nervesMax = state.nervesMax || NERVES;
        let dots = "";
        for (let i = 0; i < nervesMax; i++)
            dots += '<span class="hh-dot" style="background:' + (i < state.nerves ? "#f87171" : "#2a3350") + '"></span>';
        if (hudCache.nerves !== dots) { hudCache.nerves = dots; hud.nerves.innerHTML = dots; }
        setTxt(hud.time, "time", fmt(Math.max(0, state.timeLeft)));
        const bw = Math.round(me.battery) + "%";
        if (hudCache.batt !== bw) { hudCache.batt = bw; hud.batt.style.width = bw; hud.batt.style.background = me.battery > 30 ? "#22d3ee" : "#f87171"; }
        setTxt(hud.matches, "matches", state.cheats.power ? "\u221e" : String(me.matches));
        const found = CLUE_KINDS.filter((k) => state.found[k] !== null && state.found[k] !== undefined).length;
        setTxt(hud.clues, "clues", found + "/4");
        const g = state.ghost;
        let gt;
        if (state.cheats.freeze) gt = "frozen";
        else if (g.dormT > 0) gt = "dormant " + Math.ceil(g.dormT) + "s";
        else {
            const near = Math.abs(g.x - me.x) < 160 && Math.abs(ghostY(g) - playerY(me)) < 80;
            gt = near ? "CLOSE!" : g.mood === "hunt" ? "hunting" : g.mood === "flee" ? "fleeing" : "roaming";
        }
        setTxt(hud.ghost, "ghost", gt);
        hud.ghost.style.color = gt === "CLOSE!" ? "#f87171" : "";
        setTxt(statusEl, "status", paused ? "Paused" :
            state.phase === "intro" ? "Ready" : state.phase === "playing" ? "Playing" : state.phase === "won" ? "Escaped" : "Caught");

        /* Label teks tombol ikon diperbarui lewat span, bukan textContent. */
        const plabel = buttons.pause.querySelector(".gui-btn-label");
        if (plabel) plabel.textContent = paused ? "Resume" : "Pause";
        buttons.pause.setAttribute("aria-label", paused ? "Resume" : "Pause");
        buttons.pause.title = paused ? "Resume (P)" : "Pause (P)";
        buttons.pause.disabled = !(state.phase === "playing" || paused);
        buttons.cheats.classList.toggle("on", Object.keys(state.cheats).some((k) => state.cheats[k]));
        buttons.journal.classList.toggle("on", ui.journal);
    }

    function renderJournal() {
        const labels = { books: "Books clue", clock: "Clock clue", roses: "Roses clue", calendar: "Calendar clue" };
        const rows = CLUE_KINDS.map((k) => {
            const v = state.found[k];
            const shown = v !== null && v !== undefined ? v : state.cheats.reveal ? state.level.digits[k] + " (cheat)" : null;
            return "<li>" + labels[k] + " - " + (shown !== null ? "digit <b>" + shown + "</b>" : "not found") + "</li>";
        });
        rows.push("<li>Order: " + (state.orderKnown || state.cheats.reveal ? "<b>books, clock, roses, calendar</b>" : "unknown - find the torn note") + "</li>");
        rows.push("<li>Basement key: " + (state.hasKey ? "<b>found</b>" : "missing") + "</li>");
        if (state.cheats.reveal) rows.push("<li>Code: <b>" + codeOf(state.level.digits) + "</b></li>");
        $('[data-el="journalList"]').innerHTML = rows.join("");
    }
    function updatePad() {
        root.querySelectorAll(".hh-digits span").forEach((el, i) => { el.textContent = ui.pad[i] || ""; });
        $('[data-el="padMsg"]').textContent = ui.padMsg;
    }
    function syncOverlays() {
        const ph = state ? state.phase : "waiting";
        const modal = ui.help || ui.cheats || paused;
        ov.help.hidden = !(ui.help || ph === "intro");
        const helpPrimary = $('[data-el="helpPrimary"]');
        if (helpPrimary) helpPrimary.textContent = ph === "intro" ? "Start" : "Got it";
        ov.journal.hidden = !ui.journal || ph === "intro" || modal;
        ov.keypad.hidden = !ui.keypad || ph !== "playing" || modal;
        ov.cheats.hidden = !ui.cheats || ui.help;
        ov.pause.hidden = !paused || ui.help || ui.cheats;
        ov.end.hidden = !(ph === "won" || ph === "lost") || modal;
        if (ui.journal && state && !ov.journal.hidden) {
            const sig = JSON.stringify([state.found, state.orderKnown, state.hasKey, state.cheats.reveal]);
            if (hudCache.journal !== sig) { hudCache.journal = sig; renderJournal(); }
        }
        if (ui.cheats && state && !ov.cheats.hidden) root.querySelectorAll("[data-cheat]").forEach((c) => {
            const on = Boolean(state.cheats[c.dataset.cheat]);
            c.classList.toggle("on", on);
            c.setAttribute("aria-pressed", String(on));
            const em = c.querySelector("em");
            if (em) em.textContent = on ? "ON" : "OFF";
        });
    }

    /* Overlay saling menekan: help → cheats → pause. */
    function toggleHelp(on) {
        ui.help = typeof on === "boolean" ? on : !ui.help;
        if (ui.help) {
            ui.cheats = false; ui.journal = false; ui.keypad = false;
            if (paused) togglePause(false);
        }
    }
    function toggleCheats(on) {
        const next = typeof on === "boolean" ? on : !ui.cheats;
        if (next === ui.cheats) return;
        ui.cheats = next;
        if (ui.cheats) { ui.journal = false; ui.keypad = false; if (paused) togglePause(false); }
    }
    function togglePause(on) {
        if (!state || (state.phase !== "playing" && !paused)) return;
        const next = typeof on === "boolean" ? on : !paused;
        if (next === paused) return;
        paused = next;
        if (paused) {
            pauseAnchor = Date.now();
            ui.cheats = false; ui.journal = false; ui.keypad = false;
            hover = null;
            held.key = { l: 0, r: 0, u: 0, d: 0 };
            held.touch = { l: 0, r: 0, u: 0, d: 0 };
            refreshInput();
        } else {
            /* Geser anchor waktu: durasi jeda tidak ikut terhitung. */
            if (pauseAnchor) pauseAnchor = 0;
            lastT = 0;
        }
    }
    function restartGame() {
        /* Saat intro, biarkan panduan tetap tampil - belum ada sesi untuk diulang. */
        if (state && state.phase === "intro") return;
        ui.help = false; ui.cheats = false; ui.journal = false; ui.keypad = false;
        if (paused) togglePause(false);
        applyAction({ type: "restart" });
    }

    function localToast(text) { toastEl.textContent = text; toastT = 2.4; }
    function openKeypad() { ui.pad = ""; ui.padMsg = "Enter the 4-digit code."; ui.keypad = true; updatePad(); }
    function padPress(k) {
        if (k === "clr") { ui.pad = ""; ui.padMsg = "Enter the 4-digit code."; }
        else if (k === "ok") {
            if (ui.pad.length !== 4) ui.padMsg = "You need all 4 digits.";
            else { applyAction({ type: "code", value: ui.pad }); ui.pad = ""; ui.padMsg = "Checking..."; }
        } else if (ui.pad.length < 4) ui.pad += k;
        updatePad();
    }
    function watchState() {
        if (!state) return;
        if (state.toast.id !== seen.toast) {
            seen.toast = state.toast.id;
            if (state.toast.text) { toastEl.textContent = state.toast.text; toastT = 3.4; }
        }
        if (state.fx.scare !== seen.scare) {
            if (seen.scare >= 0) flashT = 0.8;
            seen.scare = state.fx.scare;
        }
        if (state.fx.wrong !== seen.wrong) {
            if (seen.wrong >= 0) {
                ui.padMsg = "Wrong code - try again."; ui.pad = ""; updatePad();
                const card = $('[data-el="padCard"]');
                card.classList.remove("hh-shake"); void card.offsetWidth; card.classList.add("hh-shake");
            }
            seen.wrong = state.fx.wrong;
        }
        if (state.phase !== seen.phase) {
            seen.phase = state.phase;
            if (state.phase === "won" || state.phase === "lost") {
                const win = state.phase === "won";
                const lvl = state.levelNum || 1;
                const def = state.levelDef || getLevelDef(lvl);
                $('[data-el="endTitle"]').textContent = win ? (lvl >= CAMPAIGN_LEVELS ? "Level " + lvl + " cleared!" : "Level " + lvl + " escaped!") : "The house kept you";
                $('[data-el="endTitle"]').style.color = win ? "#4ade80" : "#f87171";
                const found = CLUE_KINDS.filter((k) => state.found[k] !== null && state.found[k] !== undefined).length;
                const bestT = progress.bestTimes[String(lvl)];
                $('[data-el="endSub"]').textContent = state.result + " Clues " + found + "/4 · Time " + fmt(state.timeUsed) +
                    (bestT ? " · Best " + fmt(bestT) : "") + (state.cheatsUsed ? " · cheats used (no record)" : "");
                const endLevel = $('[data-el="endLevel"]');
                if (endLevel) {
                    if (win) {
                        const next = lvl + 1;
                        endLevel.textContent = next > CAMPAIGN_LEVELS ? "Endless Level " + next + " unlocked!" : "Level " + next + " unlocked!";
                    } else {
                        endLevel.textContent = "Level " + lvl + " — " + (def.name || "Haunted House");
                    }
                }
                const nextBtn = $('[data-el="nextBtn"]');
                if (nextBtn) {
                    nextBtn.style.display = win ? "" : "none";
                    nextBtn.textContent = (lvl + 1) > CAMPAIGN_LEVELS ? "Next Endless" : "Next Level";
                }
                ui.keypad = false; ui.cheats = false; ui.journal = false;
            }
            if (state.phase === "playing") { ui.pad = ""; ui.padMsg = "Enter the 4-digit code."; updatePad(); }
        }
    }

    /* --------------------------- input --------------------------- */

    const held = { key: { l: 0, r: 0, u: 0, d: 0 }, touch: { l: 0, r: 0, u: 0, d: 0 } };
    let lastSig = "";
    function refreshInput() {
        const i = {
            l: held.key.l || held.touch.l ? 1 : 0, r: held.key.r || held.touch.r ? 1 : 0,
            u: held.key.u || held.touch.u ? 1 : 0, d: held.key.d || held.touch.d ? 1 : 0,
        };
        const sig = "" + i.l + i.r + i.u + i.d;
        if (sig === lastSig) return;
        lastSig = sig;
        applyAction({ type: "input", input: i });
    }
    function interactLocal() {
        if (!state || state.phase !== "playing" || paused || ui.help || ui.cheats || ui.journal || ui.keypad) return;
        const me = state.player;
        const t = nearestTarget(me);
        if (t && t.kind === "exit") { openKeypad(); return; }
        applyAction({ type: "interact", id: t ? t.id : null });
    }
    const KEYMAP = {
        ArrowLeft: "l", a: "l", A: "l", ArrowRight: "r", d: "r", D: "r",
        ArrowUp: "u", w: "u", W: "u", ArrowDown: "d", s: "d", S: "d",
    };
    function onKeyDown(e) {
        if (destroyed || !root.isConnected || !state) return;
        const code = e.code || "";
        const k = e.key.toLowerCase();

        /* Keypad menyimpan inputnya sendiri. */
        if (ui.keypad && state.phase === "playing" && !paused && !ui.help && !ui.cheats) {
            if (/^[0-9]$/.test(e.key)) { e.preventDefault(); padPress(e.key); return; }
            if (code === "Enter") { e.preventDefault(); padPress("ok"); return; }
            if (e.key === "Backspace") { e.preventDefault(); padPress("clr"); return; }
            if (e.key === "Escape") { e.preventDefault(); ui.keypad = false; return; }
            return;
        }

        /* Prioritas: help → cheats → pause → Escape/Enter → aksi game. */
        if (code === "KeyH" || e.key === "?") { e.preventDefault(); toggleHelp(); return; }
        if (code === "KeyC") { e.preventDefault(); if (!ui.help) toggleCheats(); return; }
        if (code === "KeyP") { e.preventDefault(); if (!ui.help && !ui.cheats) togglePause(); return; }
        if (code === "KeyR") { e.preventDefault(); restartGame(); return; }
        if (e.key === "Escape" || code === "Enter") {
            e.preventDefault();
            if (ui.help) toggleHelp(false);
            else if (ui.cheats) toggleCheats(false);
            else if (paused) togglePause(false);
            else if (ui.keypad) ui.keypad = false;
            else if (code === "Enter" && !e.repeat) {
                if (state.phase === "intro") { ui.help = false; applyAction({ type: "start" }); }
                else if (state.phase === "won" || state.phase === "lost") restartGame();
                else interactLocal();
            }
            return;
        }
        if (ui.help || ui.cheats || paused || ui.journal || ui.keypad) return;
        if (k === "e") { e.preventDefault(); if (!e.repeat) interactLocal(); return; }
        if (k === "f") { if (!e.repeat) applyAction({ type: "flash" }); return; }
        if (k === "m") { if (!e.repeat) applyAction({ type: "match" }); return; }
        if (k === "j") { ui.journal = !ui.journal; if (ui.journal) { ui.cheats = false; if (paused) togglePause(false); } return; }
        const dir = KEYMAP[e.key];
        if (dir) { e.preventDefault(); held.key[dir] = 1; refreshInput(); }
    }
    function onKeyUp(e) {
        const dir = KEYMAP[e.key];
        if (dir) { held.key[dir] = 0; refreshInput(); }
    }
    function onBlur() {
        held.key = { l: 0, r: 0, u: 0, d: 0 }; held.touch = { l: 0, r: 0, u: 0, d: 0 };
        refreshInput();
    }
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);

    /* mouse: hover + click interactables on the canvas */
    function canvasWorld(e) {
        const rect = cv.getBoundingClientRect();
        return {
            x: ((e.clientX - rect.left) * VIEW_W) / rect.width + cam.x,
            y: ((e.clientY - rect.top) * VIEW_H) / rect.height + cam.y,
        };
    }
    function hitTest(w) {
        if (!state) return null;
        const lv = state.level;
        for (const it of lv.items) {
            if (it.taken) continue;
            const y = FLOOR_Y[it.f];
            if (Math.abs(w.x - it.x) < 20 && w.y > y - 42 && w.y < y + 6) return { kind: "item", id: it.id, x: it.x, f: it.f, r: 42 };
        }
        for (const rm of lv.rooms) {
            if (!rm.sw) continue;
            const y = FLOOR_Y[rm.f];
            if (Math.abs(w.x - rm.sw.x) < 16 && w.y > y - 82 && w.y < y - 40) return { kind: "switch", id: rm.id, x: rm.sw.x, f: rm.f, r: 42 };
        }
        for (const d of lv.doors) {
            const y = FLOOR_Y[d.f];
            if (Math.abs(w.x - d.x) < 16 && w.y > y - 80 && w.y < y + 6) return { kind: "door", id: d.id, x: d.x, f: d.f, r: 46 };
        }
        {
            const y = FLOOR_Y[lv.exit.f];
            if (Math.abs(w.x - lv.exit.x) < 28 && w.y > y - 104 && w.y < y + 6) return { kind: "exit", id: "exit", x: lv.exit.x, f: lv.exit.f, r: 62 };
        }
        for (const s of lv.stairs) {
            const yB = FLOOR_Y[s.fBot], yT = FLOOR_Y[s.fTop];
            if (Math.abs(w.x - (s.x - STAIR_HALF)) < 26 && w.y > yB - 60 && w.y < yB + 8) return { kind: "stair", id: s.id, dir: "up", x: s.x - STAIR_HALF, f: s.fBot, r: 30 };
            if (Math.abs(w.x - (s.x + STAIR_HALF)) < 26 && w.y > yT - 60 && w.y < yT + 8) return { kind: "stair", id: s.id, dir: "down", x: s.x + STAIR_HALF, f: s.fTop, r: 30 };
        }
        return null;
    }
    function onPointerMove(e) {
        if (!state || state.phase !== "playing" || paused || ui.help || ui.cheats || ui.journal) {
            hover = null; cv.style.cursor = "default"; return;
        }
        const h = hitTest(canvasWorld(e));
        if (h) {
            const me = state.player;
            h.ok = !me.stair && h.f === me.f && Math.abs(h.x - me.x) <= h.r;
        }
        hover = h;
        cv.style.cursor = h && h.ok ? "pointer" : "default";
    }
    function onPointerDown(e) {
        if (!state || state.phase !== "playing" || paused || ui.help || ui.cheats || ui.journal || ui.keypad) return;
        const h = hitTest(canvasWorld(e));
        if (!h) return;
        const me = state.player;
        if (me.stair) { localToast("Finish the stairs first."); return; }
        if (h.f !== me.f || Math.abs(h.x - me.x) > h.r) { localToast("Move closer to interact."); return; }
        if (h.kind === "exit") { openKeypad(); return; }
        if (h.kind === "stair") { applyAction({ type: "stair", id: h.id, dir: h.dir }); return; }
        applyAction({ type: "interact", id: h.id });
    }
    cv.addEventListener("pointermove", onPointerMove);
    cv.addEventListener("pointerdown", onPointerDown);

    /* touch: virtual d-pad + action buttons */
    root.querySelectorAll("[data-vk]").forEach((b) => {
        const k = b.dataset.vk;
        const down = (e) => { e.preventDefault(); if (paused || ui.help || ui.cheats || ui.journal || ui.keypad) return; held.touch[k] = 1; refreshInput(); };
        const up = (e) => { e.preventDefault(); held.touch[k] = 0; refreshInput(); };
        b.addEventListener("pointerdown", down);
        b.addEventListener("pointerup", up);
        b.addEventListener("pointercancel", up);
        b.addEventListener("pointerleave", up);
    });

    /* buttons */
    function onClick(e) {
        const el = e.target.closest("[data-act],[data-k],[data-exit],[data-va],[data-help],[data-help-close],[data-cheats],[data-pause],[data-resume],[data-restart],[data-cheat],[data-cheat-close]");
        if (!el) return;
        if (el.hasAttribute("data-exit")) { onExit(); return; }
        if (el.hasAttribute("data-help")) { toggleHelp(); return; }
        if (el.hasAttribute("data-help-close")) {
            if (state && state.phase === "intro") { ui.help = false; applyAction({ type: "start" }); }
            else toggleHelp(false);
            return;
        }
        if (el.hasAttribute("data-cheats")) { if (!ui.help) toggleCheats(); return; }
        if (el.hasAttribute("data-pause")) { if (!ui.help && !ui.cheats) togglePause(); return; }
        if (el.hasAttribute("data-resume")) { togglePause(false); return; }
        if (el.hasAttribute("data-restart")) { restartGame(); return; }
        const ch = el.closest("[data-cheat]");
        if (ch) { if (!paused && !ui.help) applyAction({ type: "cheat", key: ch.dataset.cheat }); return; }
        switch (el.dataset.act) {
            case "start": ui.help = false; applyAction({ type: "start" }); return;
            case "restart": restartGame(); return;
            case "nextlevel": if (state && (state.phase === "won" || state.canAdvance)) { ui.help=false; ui.cheats=false; ui.journal=false; ui.keypad=false; if (paused) togglePause(false); startRun((state.levelNum||1)+1); } return;
            case "journal": ui.journal = !ui.journal; if (ui.journal) { ui.cheats = false; if (paused) togglePause(false); } return;
            case "help": toggleHelp(); return;
            case "cheats": toggleCheats(); return;
            case "closehelp": toggleHelp(false); return;
            case "closejournal": ui.journal = false; return;
            case "closecheats": toggleCheats(false); return;
            case "closepad": ui.keypad = false; return;
            case "cheatTime": if (!paused) applyAction({ type: "cheat", key: "time" }); return;
        }
        if (el.dataset.k) { if (!paused && !ui.help && !ui.cheats) padPress(el.dataset.k); return; }
        if (el.dataset.va === "interact") { interactLocal(); return; }
        if (paused || ui.help || ui.cheats || ui.journal) return;
        if (el.dataset.va === "flash") { applyAction({ type: "flash" }); return; }
        if (el.dataset.va === "match") { applyAction({ type: "match" }); }
    }
    function onChange(e) {
        const c = e.target.closest("[data-cheat]");
        if (c) applyAction({ type: "cheat", key: c.dataset.cheat });
    }
    root.addEventListener("click", onClick);
    root.addEventListener("change", onChange);

    /* --------------------------- main loop --------------------------- */

    function frame(t) {
        if (destroyed) return;
        raf = requestAnimationFrame(frame);
        if (!lastT) lastT = t;
        let dt = (t - lastT) / 1000; lastT = t;
        /* Jeda: dt = 0 membuat timer, ghost dan efek benar-benar berhenti. */
        if (paused) dt = 0;
        if (!(dt > 0)) dt = 0;
        if (dt > 0.05) dt = 0.05;
        clock += dt;
        if (!paused) simulate(dt);
        watchState();
        syncHud();
        syncOverlays();
        draw(dt);
        if (toastT > 0) { toastT -= dt; toastEl.style.opacity = toastT <= 0 ? "0" : String(Math.min(1, toastT / 0.4)); }
        if (flashT > 0) { flashT -= dt; flashEl.style.opacity = String(Math.max(0, flashT / 0.8) * 0.9); }
        else flashEl.style.opacity = "0";
    }

    /* --------------------------- wiring --------------------------- */

    state = freshState(currentLevelNum);
    raf = requestAnimationFrame(frame);

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"haunted-house"));
            destroyed = true;
            if (raf) cancelAnimationFrame(raf);
            document.removeEventListener("keydown", onKeyDown);
            document.removeEventListener("keyup", onKeyUp);
            window.removeEventListener("blur", onBlur);
            root.removeEventListener("click", onClick);
            root.removeEventListener("change", onChange);
            cv.removeEventListener("pointermove", onPointerMove);
            cv.removeEventListener("pointerdown", onPointerDown);
        },
    };
}

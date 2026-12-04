/* ==== GAME: rock-paper-scissors.js ==== */

/* =============================================================
ROCK PAPER SCISSORS — ESM / mount() template
Classic duel vs the machine: simultaneous reveal after a
three-count, first to five round wins takes the match.
Rock, paper and scissors are drawn as pure SVG icons.

Layout: single HUD bar + fill-height board + internal help,
cheat, pause, start and result overlays. Engine rules unchanged.
============================================================= */


import { iconSVG } from "../JS/icons.js";
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- rock-paper-scissors (.rps-) ---- */
.game-app[data-rps] > .game-panel[data-board]{position:relative;display:flex;overflow:hidden;border-radius:12px;background:radial-gradient(circle at 50% 35%,rgba(168,85,247,.12),rgba(8,16,30,.36))}
.game-app[data-rps] > .game-panel[data-board]:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px)}
.rps-arena{width:100%;height:100%;min-height:0;display:flex;flex-direction:column;align-items:center;justify-content:space-evenly;gap:8px;padding:56px 10px 10px;box-sizing:border-box}
.rps-call{font-size:clamp(16px,4vw,20px);font-weight:800;color:#fde047;min-height:26px;line-height:1.3;text-align:center}
.rps-hands{display:flex;align-items:center;justify-content:center;gap:clamp(14px,6vw,34px);width:100%}
.rps-hand-col{display:flex;flex-direction:column;align-items:center;gap:8px}
.rps-hand{width:clamp(84px,22vw,130px);max-height:26vh;aspect-ratio:1;border-radius:14px;background:#182148;border:1px solid rgba(255,255,255,.14);display:grid;place-items:center;color:#c7d2fe;transition:transform .15s,border-color .2s,box-shadow .2s;position:relative}
.rps-hand svg{width:56%;height:56%}
.rps-hand.foe{color:#fca5a5}
.rps-hand.win{border-color:#34d399;box-shadow:0 0 0 3px #34d39944;transform:scale(1.06)}
.rps-hand.lose{border-color:#f87171;opacity:.75;transform:scale(.94)}
.rps-hand.bump{animation:rps-bump .35s}
@keyframes rps-bump{0%,100%{transform:translateY(0)}30%{transform:translateY(-12px)}60%{transform:translateY(3px)}}
.rps-name{font-size:11px;font-weight:800;letter-spacing:.08em;color:#8b93a7;text-transform:uppercase;text-align:center}
.rps-vs{font-size:14px;font-weight:800;color:#64748b;align-self:center}
.rps-result{font-size:clamp(18px,5vw,21px);font-weight:800;min-height:28px;line-height:1.3;text-align:center}
.rps-result.win{color:#34d399}
.rps-result.lose{color:#f87171}
.rps-result.tie{color:#fbbf24}
.rps-picks{display:flex;gap:10px;justify-content:center;flex-wrap:wrap}
.rps-pick{width:clamp(68px,18vw,88px);height:clamp(68px,18vw,88px);aspect-ratio:1;padding:0;display:grid;place-items:center;border-radius:14px;border:1px solid rgba(255,255,255,.18);background:#182148;color:#e5e7eb;cursor:pointer;transition:border-color .15s,background .15s}
.rps-pick:hover:not(:disabled){border-color:#a855f7;background:rgba(168,85,247,.12)}
.rps-pick:disabled{opacity:.4;cursor:default}
.rps-pick svg{width:64%;height:64%;color:#c7d2fe}
.rps-win{color:#34d399}
.rps-lose{color:#f87171}
@media (max-width:640px){
  .game-app[data-rps] > .game-panel[data-board]:not(:has(.gui-ov:not([hidden]))){aspect-ratio:1;flex:0 0 auto}
  .rps-arena{padding:52px 8px 8px;gap:6px}
  .rps-hands{gap:14px}
  .rps-picks{gap:8px}
}
@media (prefers-reduced-motion:reduce){.rps-hand,.rps-pick{animation:none!important;transition:none!important}}
`;

const MOVES = ["rock", "paper", "scissors"];
const LABEL = { rock: "Rock", paper: "Paper", scissors: "Scissors" };
const BEATS = { rock: "scissors", paper: "rock", scissors: "paper" };
/* The move that loses to a given move — also used by the "rig" cheat. */
const LOSER = { rock: "scissors", paper: "rock", scissors: "paper" };
const COUNTER = { rock: "paper", paper: "scissors", scissors: "rock" };
const CAMPAIGN_LEVELS = 100;
const PROGRESS_KEY = "rpsCampaign_v1";
const PROGRESS_SCHEMA = 1;
const DEFAULT_TARGET = 5;

/* returns 1 if a beats b, -1 if b beats a, 0 tie */
function judge(a, b) {
    if (a === b) return 0;
    return BEATS[a] === b ? 1 : -1;
}

function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }
function mulberry32(seed) {
    let t = seed >>> 0;
    return function () {
        t += 0x6d2b79f5;
        let r = Math.imul(t ^ (t >>> 15), 1 | t);
        r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
        return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
}
function pickWeighted(rng, weights) {
    const total = MOVES.reduce((s, m) => s + Math.max(0, Number(weights[m]) || 0), 0) || 1;
    let r = rng() * total;
    for (const m of MOVES) {
        r -= Math.max(0, Number(weights[m]) || 0);
        if (r < 0) return m;
    }
    return "scissors";
}

function loadProgress() {
    try {
        const raw = JSON.parse(localStorage.getItem(PROGRESS_KEY) || "null");
        if (raw && raw.schema === PROGRESS_SCHEMA) {
            return {
                schema: PROGRESS_SCHEMA,
                maxUnlocked: clamp(Number(raw.maxUnlocked) || 1, 1, 9999),
                bestLevel: clamp(Number(raw.bestLevel) || 0, 0, 9999),
            };
        }
    } catch (_) { /* ignore */ }
    return { schema: PROGRESS_SCHEMA, maxUnlocked: 1, bestLevel: 0 };
}
function saveProgress(p) {
    try { localStorage.setItem(PROGRESS_KEY, JSON.stringify(p)); } catch (_) { /* ignore */ }
}

/* ---------- 100 handcrafted campaign scenarios ----------
   Each level: { id, name, target, pattern }
   pattern types:
   - random
   - sequence: { type:"sequence", moves:[...] }
   - favorite: { type:"favorite", move, weight }
   - weighted: { type:"weighted", rock,paper,scissors }
   - react: { type:"react", mode:"counter-last"|"copy-last"|"lose-last"|"counter-favorite" }
   - adaptive: { type:"adaptive" } counters player's most-used move
   - mixed: { type:"mixed", modes:[...patterns...] } cycles by round index
*/
const LEVELS = [
    { id: 1, name: "Warm Up", target: 3, pattern: { type: "random" } },
    { id: 2, name: "Rock Fan", target: 3, pattern: { type: "favorite", move: "rock", weight: 0.75 } },
    { id: 3, name: "Paper Fan", target: 3, pattern: { type: "favorite", move: "paper", weight: 0.75 } },
    { id: 4, name: "Scissors Fan", target: 3, pattern: { type: "favorite", move: "scissors", weight: 0.75 } },
    { id: 5, name: "Simple Loop", target: 3, pattern: { type: "sequence", moves: ["rock", "paper", "scissors"] } },
    { id: 6, name: "Reverse Loop", target: 3, pattern: { type: "sequence", moves: ["scissors", "paper", "rock"] } },
    { id: 7, name: "Double Rock", target: 3, pattern: { type: "sequence", moves: ["rock", "rock", "paper", "scissors"] } },
    { id: 8, name: "Double Paper", target: 3, pattern: { type: "sequence", moves: ["paper", "paper", "scissors", "rock"] } },
    { id: 9, name: "Double Scissors", target: 3, pattern: { type: "sequence", moves: ["scissors", "scissors", "rock", "paper"] } },
    { id: 10, name: "First Duel", target: 4, pattern: { type: "random" } },
    { id: 11, name: "Copycat", target: 4, pattern: { type: "react", mode: "copy-last" } },
    { id: 12, name: "Sore Loser", target: 4, pattern: { type: "react", mode: "lose-last" } },
    { id: 13, name: "Rock Heavy", target: 4, pattern: { type: "weighted", rock: 6, paper: 2, scissors: 2 } },
    { id: 14, name: "Paper Heavy", target: 4, pattern: { type: "weighted", rock: 2, paper: 6, scissors: 2 } },
    { id: 15, name: "Scissors Heavy", target: 4, pattern: { type: "weighted", rock: 2, paper: 2, scissors: 6 } },
    { id: 16, name: "Two Step", target: 4, pattern: { type: "sequence", moves: ["rock", "rock", "scissors", "scissors", "paper", "paper"] } },
    { id: 17, name: "Stutter", target: 4, pattern: { type: "sequence", moves: ["paper", "scissors", "scissors", "rock", "rock", "paper"] } },
    { id: 18, name: "Counter Novice", target: 4, pattern: { type: "react", mode: "counter-last" } },
    { id: 19, name: "Mixed Signals", target: 4, pattern: { type: "mixed", modes: [{ type: "favorite", move: "rock", weight: 0.7 }, { type: "random" }] } },
    { id: 20, name: "Steady Hand", target: 4, pattern: { type: "random" } },
    { id: 21, name: "Rocky Road", target: 4, pattern: { type: "sequence", moves: ["rock", "paper", "rock", "scissors", "rock"] } },
    { id: 22, name: "Paper Trail", target: 4, pattern: { type: "sequence", moves: ["paper", "scissors", "paper", "rock", "paper"] } },
    { id: 23, name: "Blade Runner", target: 4, pattern: { type: "sequence", moves: ["scissors", "rock", "scissors", "paper", "scissors"] } },
    { id: 24, name: "Counter Punch", target: 4, pattern: { type: "react", mode: "counter-last" } },
    { id: 25, name: "Mirror Match", target: 5, pattern: { type: "react", mode: "copy-last" } },
    { id: 26, name: "Feint Left", target: 5, pattern: { type: "mixed", modes: [{ type: "sequence", moves: ["rock", "rock", "paper"] }, { type: "random" }] } },
    { id: 27, name: "Feint Right", target: 5, pattern: { type: "mixed", modes: [{ type: "sequence", moves: ["scissors", "scissors", "rock"] }, { type: "random" }] } },
    { id: 28, name: "Feint Center", target: 5, pattern: { type: "mixed", modes: [{ type: "sequence", moves: ["paper", "paper", "scissors"] }, { type: "random" }] } },
    { id: 29, name: "Adaptive Pup", target: 5, pattern: { type: "adaptive" } },
    { id: 30, name: "Rhythm Break", target: 5, pattern: { type: "sequence", moves: ["rock", "scissors", "rock", "paper", "scissors", "paper"] } },
    { id: 31, name: "Stone Wall", target: 5, pattern: { type: "favorite", move: "rock", weight: 0.6 } },
    { id: 32, name: "Paper Wall", target: 5, pattern: { type: "favorite", move: "paper", weight: 0.6 } },
    { id: 33, name: "Blade Wall", target: 5, pattern: { type: "favorite", move: "scissors", weight: 0.6 } },
    { id: 34, name: "Counter Cycle", target: 5, pattern: { type: "mixed", modes: [{ type: "react", mode: "counter-last" }, { type: "sequence", moves: ["rock", "paper", "scissors"] }] } },
    { id: 35, name: "Mind Reader", target: 5, pattern: { type: "adaptive" } },
    { id: 36, name: "Loose Cannon", target: 5, pattern: { type: "weighted", rock: 5, paper: 3, scissors: 2 } },
    { id: 37, name: "Tight Script", target: 5, pattern: { type: "sequence", moves: ["rock", "paper", "paper", "scissors", "rock", "scissors"] } },
    { id: 38, name: "Bait and Switch", target: 5, pattern: { type: "mixed", modes: [{ type: "react", mode: "copy-last" }, { type: "react", mode: "counter-last" }] } },
    { id: 39, name: "Triple Threat", target: 5, pattern: { type: "sequence", moves: ["rock", "rock", "rock", "paper", "scissors", "paper"] } },
    { id: 40, name: "Midway Trial", target: 5, pattern: { type: "random" } },
    { id: 41, name: "The Professor", target: 5, pattern: { type: "adaptive" } },
    { id: 42, name: "Clockwork", target: 5, pattern: { type: "sequence", moves: ["paper", "scissors", "rock", "rock", "scissors", "paper"] } },
    { id: 43, name: "Heavy Counter", target: 5, pattern: { type: "mixed", modes: [{ type: "react", mode: "counter-last" }, { type: "react", mode: "counter-last" }, { type: "random" }] } },
    { id: 44, name: "False Favorite", target: 5, pattern: { type: "mixed", modes: [{ type: "favorite", move: "rock", weight: 0.8 }, { type: "favorite", move: "paper", weight: 0.8 }] } },
    { id: 45, name: "Scissor Storm", target: 5, pattern: { type: "weighted", rock: 1, paper: 2, scissors: 7 } },
    { id: 46, name: "Rock Slide", target: 5, pattern: { type: "weighted", rock: 7, paper: 2, scissors: 1 } },
    { id: 47, name: "Paper Blizzard", target: 5, pattern: { type: "weighted", rock: 2, paper: 7, scissors: 1 } },
    { id: 48, name: "Echo Chamber", target: 5, pattern: { type: "react", mode: "copy-last" } },
    { id: 49, name: "Reverse Psych", target: 5, pattern: { type: "react", mode: "lose-last" } },
    { id: 50, name: "Halfway Boss", target: 6, pattern: { type: "mixed", modes: [{ type: "adaptive" }, { type: "react", mode: "counter-last" }] } },
    { id: 51, name: "Pattern Hunter", target: 6, pattern: { type: "adaptive" } },
    { id: 52, name: "Zigzag", target: 6, pattern: { type: "sequence", moves: ["rock", "scissors", "paper", "rock", "scissors", "paper", "rock"] } },
    { id: 53, name: "Double Bluff", target: 6, pattern: { type: "mixed", modes: [{ type: "sequence", moves: ["rock", "rock", "paper"] }, { type: "react", mode: "counter-last" }] } },
    { id: 54, name: "Weight Shift", target: 6, pattern: { type: "mixed", modes: [{ type: "weighted", rock: 6, paper: 2, scissors: 2 }, { type: "weighted", rock: 2, paper: 6, scissors: 2 }, { type: "weighted", rock: 2, paper: 2, scissors: 6 }] } },
    { id: 55, name: "Counter Master", target: 6, pattern: { type: "react", mode: "counter-last" } },
    { id: 56, name: "Slow Burn", target: 6, pattern: { type: "sequence", moves: ["rock", "rock", "paper", "paper", "scissors", "scissors", "rock"] } },
    { id: 57, name: "Chaos Light", target: 6, pattern: { type: "mixed", modes: [{ type: "random" }, { type: "sequence", moves: ["paper", "rock", "scissors"] }] } },
    { id: 58, name: "Punisher", target: 6, pattern: { type: "mixed", modes: [{ type: "react", mode: "counter-last" }, { type: "adaptive" }, { type: "react", mode: "counter-last" }] } },
    { id: 59, name: "Mirror Trap", target: 6, pattern: { type: "mixed", modes: [{ type: "react", mode: "copy-last" }, { type: "random" }, { type: "react", mode: "copy-last" }] } },
    { id: 60, name: "Veteran", target: 6, pattern: { type: "adaptive" } },
    { id: 61, name: "Sawtooth", target: 6, pattern: { type: "sequence", moves: ["rock", "paper", "scissors", "scissors", "paper", "rock"] } },
    { id: 62, name: "Stone Rain", target: 6, pattern: { type: "mixed", modes: [{ type: "favorite", move: "rock", weight: 0.65 }, { type: "react", mode: "counter-last" }] } },
    { id: 63, name: "Paper Cut", target: 6, pattern: { type: "mixed", modes: [{ type: "favorite", move: "paper", weight: 0.65 }, { type: "react", mode: "counter-last" }] } },
    { id: 64, name: "Scissor Dance", target: 6, pattern: { type: "mixed", modes: [{ type: "favorite", move: "scissors", weight: 0.65 }, { type: "react", mode: "counter-last" }] } },
    { id: 65, name: "The Gambit", target: 6, pattern: { type: "mixed", modes: [{ type: "react", mode: "lose-last" }, { type: "react", mode: "counter-last" }, { type: "react", mode: "counter-last" }] } },
    { id: 66, name: "Cyclone", target: 6, pattern: { type: "sequence", moves: ["scissors", "rock", "paper", "paper", "rock", "scissors", "rock"] } },
    { id: 67, name: "Cold Read", target: 6, pattern: { type: "adaptive" } },
    { id: 68, name: "Rhythm Trap", target: 6, pattern: { type: "mixed", modes: [{ type: "sequence", moves: ["rock", "rock", "paper", "scissors"] }, { type: "adaptive" }] } },
    { id: 69, name: "Forked Path", target: 6, pattern: { type: "mixed", modes: [{ type: "weighted", rock: 5, paper: 4, scissors: 1 }, { type: "weighted", rock: 1, paper: 4, scissors: 5 }] } },
    { id: 70, name: "Pressure Point", target: 7, pattern: { type: "mixed", modes: [{ type: "react", mode: "counter-last" }, { type: "adaptive" }] } },
    { id: 71, name: "Iron Will", target: 7, pattern: { type: "adaptive" } },
    { id: 72, name: "Deceiver", target: 7, pattern: { type: "mixed", modes: [{ type: "react", mode: "copy-last" }, { type: "react", mode: "counter-last" }, { type: "adaptive" }] } },
    { id: 73, name: "Turbulence", target: 7, pattern: { type: "mixed", modes: [{ type: "random" }, { type: "react", mode: "counter-last" }, { type: "random" }] } },
    { id: 74, name: "Stone Script", target: 7, pattern: { type: "sequence", moves: ["rock", "scissors", "scissors", "paper", "rock", "paper", "scissors"] } },
    { id: 75, name: "Mind Game", target: 7, pattern: { type: "mixed", modes: [{ type: "adaptive" }, { type: "adaptive" }, { type: "react", mode: "counter-last" }] } },
    { id: 76, name: "Hard Counter", target: 7, pattern: { type: "react", mode: "counter-last" } },
    { id: 77, name: "Shifting Sand", target: 7, pattern: { type: "mixed", modes: [{ type: "favorite", move: "rock", weight: 0.55 }, { type: "favorite", move: "scissors", weight: 0.55 }, { type: "favorite", move: "paper", weight: 0.55 }] } },
    { id: 78, name: "Pattern Lock", target: 7, pattern: { type: "mixed", modes: [{ type: "sequence", moves: ["paper", "rock", "rock", "scissors"] }, { type: "react", mode: "counter-last" }] } },
    { id: 79, name: "The Analyst", target: 7, pattern: { type: "adaptive" } },
    { id: 80, name: "Gauntlet", target: 7, pattern: { type: "mixed", modes: [{ type: "react", mode: "counter-last" }, { type: "random" }, { type: "adaptive" }] } },
    { id: 81, name: "Blade Master", target: 7, pattern: { type: "mixed", modes: [{ type: "weighted", rock: 1, paper: 3, scissors: 6 }, { type: "react", mode: "counter-last" }] } },
    { id: 82, name: "Stone Master", target: 7, pattern: { type: "mixed", modes: [{ type: "weighted", rock: 6, paper: 3, scissors: 1 }, { type: "react", mode: "counter-last" }] } },
    { id: 83, name: "Paper Master", target: 7, pattern: { type: "mixed", modes: [{ type: "weighted", rock: 3, paper: 6, scissors: 1 }, { type: "react", mode: "counter-last" }] } },
    { id: 84, name: "Mirror Maze", target: 7, pattern: { type: "mixed", modes: [{ type: "react", mode: "copy-last" }, { type: "adaptive" }, { type: "react", mode: "counter-last" }] } },
    { id: 85, name: "Calculated", target: 7, pattern: { type: "mixed", modes: [{ type: "adaptive" }, { type: "sequence", moves: ["rock", "paper", "scissors", "rock", "scissors"] }] } },
    { id: 86, name: "Relentless", target: 8, pattern: { type: "mixed", modes: [{ type: "react", mode: "counter-last" }, { type: "adaptive" }, { type: "react", mode: "counter-last" }] } },
    { id: 87, name: "Shadow", target: 8, pattern: { type: "mixed", modes: [{ type: "react", mode: "copy-last" }, { type: "react", mode: "counter-last" }] } },
    { id: 88, name: "The Oracle", target: 8, pattern: { type: "adaptive" } },
    { id: 89, name: "Storm Cycle", target: 8, pattern: { type: "mixed", modes: [{ type: "sequence", moves: ["scissors", "scissors", "rock", "paper", "paper", "rock"] }, { type: "adaptive" }] } },
    { id: 90, name: "Endgame Tactician", target: 8, pattern: { type: "mixed", modes: [{ type: "adaptive" }, { type: "react", mode: "counter-last" }, { type: "random" }, { type: "adaptive" }] } },
    { id: 91, name: "Granite", target: 8, pattern: { type: "mixed", modes: [{ type: "favorite", move: "rock", weight: 0.5 }, { type: "adaptive" }] } },
    { id: 92, name: "Vellum", target: 8, pattern: { type: "mixed", modes: [{ type: "favorite", move: "paper", weight: 0.5 }, { type: "adaptive" }] } },
    { id: 93, name: "Razor", target: 8, pattern: { type: "mixed", modes: [{ type: "favorite", move: "scissors", weight: 0.5 }, { type: "adaptive" }] } },
    { id: 94, name: "False Random", target: 8, pattern: { type: "mixed", modes: [{ type: "random" }, { type: "react", mode: "counter-last" }, { type: "adaptive" }] } },
    { id: 95, name: "Deep Read", target: 8, pattern: { type: "mixed", modes: [{ type: "adaptive" }, { type: "adaptive" }, { type: "react", mode: "counter-last" }] } },
    { id: 96, name: "The Wall", target: 8, pattern: { type: "mixed", modes: [{ type: "react", mode: "counter-last" }, { type: "react", mode: "counter-last" }, { type: "adaptive" }] } },
    { id: 97, name: "Final Feint", target: 9, pattern: { type: "mixed", modes: [{ type: "react", mode: "copy-last" }, { type: "adaptive" }, { type: "react", mode: "counter-last" }, { type: "random" }] } },
    { id: 98, name: "Last Stand", target: 9, pattern: { type: "mixed", modes: [{ type: "adaptive" }, { type: "react", mode: "counter-last" }, { type: "adaptive" }] } },
    { id: 99, name: "Grandmaster", target: 9, pattern: { type: "mixed", modes: [{ type: "adaptive" }, { type: "react", mode: "counter-last" }, { type: "adaptive" }, { type: "react", mode: "counter-last" }] } },
    { id: 100, name: "The Machine Mind", target: 10, pattern: { type: "mixed", modes: [{ type: "adaptive" }, { type: "react", mode: "counter-last" }, { type: "adaptive" }, { type: "react", mode: "copy-last" }, { type: "adaptive" }] } },
];

function generateEndlessLevel(levelNum) {
    const n = Math.max(CAMPAIGN_LEVELS + 1, levelNum | 0);
    const tier = n - CAMPAIGN_LEVELS;
    const rng = mulberry32((n * 2654435761) >>> 0);
    const patternPool = [
        { type: "adaptive" },
        { type: "react", mode: "counter-last" },
        { type: "react", mode: "copy-last" },
        { type: "random" },
        { type: "weighted", rock: 3 + Math.floor(rng() * 5), paper: 3 + Math.floor(rng() * 5), scissors: 3 + Math.floor(rng() * 5) },
        { type: "sequence", moves: Array.from({ length: 5 + (tier % 4) }, () => MOVES[Math.floor(rng() * 3)]) },
    ];
    const modeCount = 2 + (tier % 4); // 2..5
    const modes = [];
    for (let i = 0; i < modeCount; i++) modes.push(patternPool[(tier + i * 2) % patternPool.length]);
    // ensure at least one adaptive/counter in harder endless levels
    if (!modes.some((m) => m.type === "adaptive" || (m.type === "react" && m.mode === "counter-last"))) {
        modes[0] = { type: "adaptive" };
    }
    const target = clamp(7 + Math.floor(tier / 8), 7, 12);
    return {
        id: n,
        name: `Endless ${tier}`,
        target,
        pattern: modes.length === 1 ? modes[0] : { type: "mixed", modes },
        endless: true,
    };
}

function getLevelDef(levelNum) {
    const n = Math.max(1, levelNum | 0);
    if (n <= CAMPAIGN_LEVELS) return LEVELS[n - 1];
    return generateEndlessLevel(n);
}

function aiMoveFromPattern(pattern, ctx) {
    const rng = mulberry32(((ctx.levelNum * 1103515245 + ctx.round * 1013904223 + ctx.youWins * 97 + ctx.foeWins * 131) >>> 0));
    const lastPlayer = ctx.lastPlayer || null;
    const resolve = (p) => {
        if (!p || p.type === "random") return MOVES[Math.floor(rng() * 3)];
        if (p.type === "sequence") {
            const seq = Array.isArray(p.moves) && p.moves.length ? p.moves : MOVES;
            const m = seq[ctx.round % seq.length];
            return MOVES.includes(m) ? m : MOVES[Math.floor(rng() * 3)];
        }
        if (p.type === "favorite") {
            const fav = MOVES.includes(p.move) ? p.move : "rock";
            const w = clamp(Number(p.weight) || 0.7, 0, 1);
            if (rng() < w) return fav;
            return MOVES[Math.floor(rng() * 3)];
        }
        if (p.type === "weighted") return pickWeighted(rng, p);
        if (p.type === "react") {
            if (!lastPlayer) return MOVES[Math.floor(rng() * 3)];
            if (p.mode === "counter-last") return COUNTER[lastPlayer];
            if (p.mode === "copy-last") return lastPlayer;
            if (p.mode === "lose-last") return BEATS[lastPlayer];
            if (p.mode === "counter-favorite") return COUNTER[ctx.playerFavorite || lastPlayer];
            return MOVES[Math.floor(rng() * 3)];
        }
        if (p.type === "adaptive") {
            const counts = ctx.playerCounts || { rock: 0, paper: 0, scissors: 0 };
            const entries = MOVES.map((m) => [m, counts[m] || 0]).sort((a, b) => b[1] - a[1]);
            if (entries[0][1] === 0) return MOVES[Math.floor(rng() * 3)];
            const top = entries.filter((e) => e[1] === entries[0][1]).map((e) => e[0]);
            const predicted = top[Math.floor(rng() * top.length)];
            return COUNTER[predicted];
        }
        if (p.type === "mixed") {
            const modes = Array.isArray(p.modes) && p.modes.length ? p.modes : [{ type: "random" }];
            return resolve(modes[ctx.round % modes.length]);
        }
        return MOVES[Math.floor(rng() * 3)];
    };
    const m = resolve(pattern);
    return MOVES.includes(m) ? m : "rock";
}

const TEST = { MOVES, LEVELS, CAMPAIGN_LEVELS, PROGRESS_KEY, PROGRESS_SCHEMA, judge, getLevelDef, generateEndlessLevel, aiMoveFromPattern };

/* ---------- SVG move icons ---------- */
function moveSvg(kind, size) {
    const s = size || 96;
    const head =
        'viewBox="0 0 48 48" width="' +
        s +
        '" height="' +
        s +
        '" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';
    if (kind === "rock")
        return (
            "<svg " +
            head +
            '><path d="M12 34c-3-2-4-6-2-10l4-9c1-2 3-3 5-2l3 2 1-5c.5-2 3-3 5-2l10 5c2 1 3 3 2 5l-2 12c-.5 4-4 7-8 7H18c-2.5 0-4.5-1-6-3z"/><path d="M18 22l3 4m0-9l3 4m2-8l2 5"/></svg>'
        );
    if (kind === "paper")
        return (
            "<svg " +
            head +
            '><path d="M12 6h16l8 8v28H12z"/><path d="M28 6v8h8"/><path d="M18 22h12M18 28h12M18 34h8"/></svg>'
        );
    return (
        "<svg " +
        head +
        '><circle cx="13" cy="34" r="5"/><circle cx="23" cy="38" r="5"/><path d="M16 30L36 8m-9 26L38 17"/><path d="M33 5l7 5-4 6-7-5z"/></svg>'
    );
}
const Q_SVG =
    '<svg viewBox="0 0 48 48" width="96" height="96" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 19a7 7 0 1 1 10 6c-2 1-3 2-3 5"/><circle cx="24" cy="37" r="1.6" fill="currentColor" stroke="none"/></svg>';

export const META = {
    id: "rock-paper-scissors",
    name: "Rock Paper Scissors",
    category: "trivia",
    catLabel: "Trivia",
    desc: "Campaign 100 level skenario AI terkurasi, lalu endless dari level 101+.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="14" cy="34" r="6"/><path d="M17 31L34 10"/><path d="M31 8l7 5-4 6-7-5z"/><path d="M8 12h12m-6-6v12"/></svg>',
    bg: ["#e9d5ff", "#a855f7"],
    _test: TEST,
};

export function mount(root, context = {}) {
    ensureGameStyle(META.id, GAME_CSS);
    const { onExit = () => { } } = context;
    const $ = (s, r) => (r || root).querySelector(s);

    /* ---------- first-run internal help ---------- */
    const HELP_KEY = "rockPaperScissorsHelpSeen";
    let seenHelp = true;
    try { seenHelp = localStorage.getItem(HELP_KEY) === "1"; } catch (_) { seenHelp = true; }
    let helpOpen = !seenHelp;
    if (!seenHelp) {
        try { localStorage.setItem(HELP_KEY, "1"); } catch (_) { /* storage blocked */ }
    }

    /* ---------- shell dari UI kit bersama ---------- */
    const ui = createGameShell(root, {
      prefix: "rps",
      category: context.category || META.category,
      hud: {
        keys: { score: "you" },
        values: { round: 1, you: 0 },
        hiddenChips: ["tries", "best"],
      },
      info: [
        { key: "level", label: "LEVEL", value: "1" },
        { key: "foe", label: "MACHINE", value: 0 },
        { key: "first", label: "TARGET", value: DEFAULT_TARGET },
        { raw: '<span class="gui-chip" data-hud="tell" hidden>TELL —</span>' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          const arena = mk("div", { class: "rps-arena" }, board);
          mk("div", { class: "rps-call", "data-el": "call", text: "Pick your throw" }, arena);
          const hands = mk("div", { class: "rps-hands" }, arena);
          const mine = mk("div", { class: "rps-hand-col" }, hands);
          mk("div", { class: "rps-hand", "data-el": "you" }, mine);
          mk("div", { class: "rps-name", text: "You" }, mine);
          mk("div", { class: "rps-vs", text: "VS" }, hands);
          const foe = mk("div", { class: "rps-hand-col" }, hands);
          mk("div", { class: "rps-hand foe", "data-el": "foe" }, foe);
          mk("div", { class: "rps-name", text: "Machine" }, foe);
          mk("div", { class: "rps-result", "data-el": "result" }, arena);
          const picks = mk("div", { class: "rps-picks", "data-el": "picks" }, arena);
          for (const move of MOVES) {
            const b = mk("button", { class: "rps-pick", type: "button", "data-move": move, "aria-label": LABEL[move] }, picks);
            b.innerHTML = moveSvg(move, 52);
          }
          return {};
        },
      },
      overlays: {
        start: {
          title: "Rock Paper Scissors Campaign",
          paragraphs: [
            "100 handcrafted duel scenarios, then endless AI patterns from level 101+. Each level sets a target score and a machine behavior pattern.",
            "Pick a throw after the count. Rock beats scissors, scissors beat paper, paper beats rock. Reach the target before the machine does.",
          ],
          note: "Press Space to start",
          primary: "Start level", primaryAction: "start",
        },
        over: {
          title: '<span data-el="overTitle">Level complete</span>',
          body: '<p data-el="overReason"></p><div class="gui-actions" style="margin-top:10px;justify-content:center;gap:8px;flex-wrap:wrap"><button class="gui-btn" type="button" data-act="retry">Retry level</button><button class="gui-btn gui-primary" type="button" data-act="next" data-el="nextBtn">Next level</button></div>',
          note: "Press R to retry · N/Enter for next level",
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
            { key: "cheat", value: "rig", label: "Rig the machine to lose" },
            { key: "cheat", value: "reveal", label: "Reveal the machine's throw" },
            { key: "cheat", value: "fast", label: "Skip the countdown" },
          ],
          cardActions: [{ key: "cheatact", value: "win", label: "Win the level instantly" }],
        },
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Desktop", items: [
              'Click a throw, or press <span class="gui-kbd">1</span> Rock, <span class="gui-kbd">2</span> Paper, <span class="gui-kbd">3</span> Scissors.',
              '<span class="gui-kbd">Space</span> starts from the ready screen.',
              '<span class="gui-kbd">H</span> help &middot; <span class="gui-kbd">C</span> cheats &middot; <span class="gui-kbd">P</span> pause &middot; <span class="gui-kbd">R</span> retry/restart',
            ] },
            { title: "Mobile", items: [
              "Tap a throw in the arena; both hands stay hidden until the three-count ends.",
              "Use the HUD buttons for Help, Cheats, Pause, Restart and Exit.",
            ] },
            { title: "Campaign", items: [
              "Levels 1-100 are handcrafted scenarios with curated AI patterns and targets.",
              "Level 101+ uses an endless generator with escalating AI patterns.",
              "Win a level to unlock the next. Losing lets you retry the same level.",
              "Progress is saved in this browser with a campaign version key.",
              "Cheats: rig the machine to lose, reveal its throw, skip the countdown or win instantly.",
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
      },
    });

    /* ---------- element refs ---------- */
    const youEl = $('[data-el="you"]'),
        foeEl = $('[data-el="foe"]'),
        callEl = $('[data-el="call"]'),
        resultEl = $('[data-el="result"]'),
        picksEl = $('[data-el="picks"]');
    const hud = {
        you: $('[data-hud="you"]'),
        foe: $('[data-hud="foe"]'),
        round: $('[data-hud="round"]'),
        level: $('[data-hud="level"]'),
        first: $('[data-hud="first"]'),
        tell: $('[data-hud="tell"]'),
    };
    const ov = {
        start: $('[data-ov="start"]'),
        over: $('[data-ov="over"]'),
        pause: $('[data-ov="pause"]'),
        cheat: $('[data-ov="cheat"]'),
        help: $('[data-ov="help"]'),
    };
    const ovTitle = $('[data-el="overTitle"]', ov.over);
    const ovReason = $('[data-el="overReason"]', ov.over);
    const nextBtn = $('[data-el="nextBtn"]', ov.over);
    const pauseBtn = $("[data-pause]");
    const overPrimary = ov.over.querySelector('[data-ui-action="restart"]');
    if (overPrimary) overPrimary.hidden = true;

    /* UI-kit alias: tombol overlay memakai data-act/data-cheat seperti game lama. */
    root.querySelectorAll("[data-ui-action]").forEach((b) => { b.dataset.act = b.dataset.uiAction; });
    root.querySelectorAll("[data-cheatact]").forEach((b) => { b.dataset.act = "cheat-" + b.dataset.cheatact; });
    youEl.innerHTML = Q_SVG;
    foeEl.innerHTML = Q_SVG;

    /* ---------- state ---------- */
    let alive = true;
    let started = false, over = false, busy = false;
    let you = 0, foe = 0, roundNo = 1;
    let plannedAi = "rock";
    let cheatsOpen = false, paused = false;
    let lastLevelWon = false;
    let progress = loadProgress();
    saveProgress(progress);
    let levelNum = Math.max(1, progress.maxUnlocked || 1);
    let levelDef = getLevelDef(levelNum);
    let playerCounts = { rock: 0, paper: 0, scissors: 0 };
    let lastPlayerMove = null;
    let roundsPlayed = 0;
    const cheats = { rig: false, reveal: false, fast: false };

    /* Pause-aware timers: keep Date.now() due anchors and replay only the
       remaining delay on resume so the countdown never jumps ahead. */
    let timerSeq = 0;
    const timers = new Map();
    let deferred = [];
    let frozen = false;
    let pauseStart = 0, pauseOffset = 0;
    const wallNow = () => Date.now() - pauseOffset;

    function clearAfter(key) {
        const rec = timers.get(key);
        if (rec) { clearTimeout(rec.id); timers.delete(key); }
        deferred = deferred.filter((t) => t.key !== key);
    }
    function after(ms, fn, key) {
        if (key !== undefined) clearAfter(key);
        const idKey = key === undefined ? ++timerSeq : key;
        if (frozen) { deferred.push({ key: idKey, fn, wait: Math.max(0, ms) }); return idKey; }
        const id = setTimeout(() => {
            timers.delete(idKey);
            if (alive && !frozen) fn();
        }, ms);
        timers.set(idKey, { id, due: wallNow() + ms, fn });
        return idKey;
    }
    function clearTimers() {
        for (const rec of timers.values()) clearTimeout(rec.id);
        timers.clear();
        deferred = [];
    }
    function freezeTimers() {
        if (frozen) return;
        frozen = true;
        pauseStart = performance.now();
        const now = wallNow();
        for (const [key, rec] of timers) {
            clearTimeout(rec.id);
            deferred.push({ key, fn: rec.fn, wait: Math.max(0, rec.due - now) });
        }
        timers.clear();
    }
    function thawTimers() {
        if (!frozen) return;
        if (pauseStart) pauseOffset += performance.now() - pauseStart;
        pauseStart = 0;
        frozen = false;
        const queue = deferred;
        deferred = [];
        for (const t of queue) after(t.wait, t.fn, t.key);
    }

    const blocked = () => helpOpen || cheatsOpen || paused;

    function planAi() {
        plannedAi = aiMoveFromPattern(levelDef.pattern, {
            levelNum,
            round: roundsPlayed,
            youWins: you,
            foeWins: foe,
            lastPlayer: lastPlayerMove,
            playerCounts: { ...playerCounts },
        });
    }

    /* Consume the pre-planned throw so a revealed tell matches the reveal. */
    function machineMove(move) {
        const m = cheats.rig && move ? LOSER[move] : plannedAi || aiMoveFromPattern(levelDef.pattern, { levelNum, round: roundsPlayed, youWins: you, foeWins: foe, lastPlayer: lastPlayerMove, playerCounts: { ...playerCounts } });
        plannedAi = null;
        return m;
    }

    function updateHud() {
        hud.you.textContent = String(you);
        hud.foe.textContent = String(foe);
        hud.round.textContent = String(roundNo);
        if (hud.level) hud.level.textContent = levelNum > CAMPAIGN_LEVELS ? `E${levelNum - CAMPAIGN_LEVELS}` : String(levelNum);
        if (hud.first) hud.first.textContent = String(levelDef.target);
        hud.tell.hidden = !(cheats.reveal && plannedAi && started && !over);
        hud.tell.textContent = cheats.rig
            ? "TELL: RIGGED"
            : "TELL: " + LABEL[plannedAi || "rock"].toUpperCase();
    }
    function setPicksEnabled(on) {
        Array.from(picksEl.children).forEach((b) => (b.disabled = !on));
    }
    function bumpHands() {
        [youEl, foeEl].forEach((el) => {
            el.classList.remove("bump");
            void el.offsetWidth;
            el.classList.add("bump");
        });
    }
    function clearMarks() {
        youEl.classList.remove("win", "lose");
        foeEl.classList.remove("win", "lose");
    }

    /* ---------- engine flow (unchanged rules) ---------- */
    function throwMove(move) {
        if (busy || over || !started || blocked()) return;
        busy = true;
        syncUI();
        clearMarks();
        resultEl.textContent = "";
        resultEl.className = "rps-result";
        youEl.innerHTML = Q_SVG;
        foeEl.innerHTML = Q_SVG;
        const calls = ["Rock...", "Paper...", "Scissors...", "Shoot!"];
        const step = cheats.fast ? 120 : 420;
        calls.forEach((c, i) => {
            after(i * step, () => {
                if (over) return;
                callEl.textContent = c;
                if (i < calls.length - 1) bumpHands();
            });
        });
        after(calls.length * step, () => {
            if (over) return;
            /* simultaneous reveal */
            const ai = machineMove(move);
            playerCounts[move] = (playerCounts[move] || 0) + 1;
            lastPlayerMove = move;
            roundsPlayed++;
            youEl.innerHTML = moveSvg(move);
            foeEl.innerHTML = moveSvg(ai);
            callEl.textContent = LABEL[move] + " vs " + LABEL[ai];
            const res = judge(move, ai);
            if (res === 1) {
                you++;
                youEl.classList.add("win");
                foeEl.classList.add("lose");
                resultEl.textContent = "You take the round!";
                resultEl.className = "rps-result win";
            } else if (res === -1) {
                foe++;
                foeEl.classList.add("win");
                youEl.classList.add("lose");
                resultEl.textContent = "Machine takes the round!";
                resultEl.className = "rps-result lose";
            } else {
                resultEl.textContent = "Tie - throw again!";
                resultEl.className = "rps-result tie";
            }
            updateHud();
            if (you >= levelDef.target || foe >= levelDef.target) {
                const won = you >= levelDef.target;
                after(cheats.fast ? 300 : 1000, () => finish(won));
                return;
            }
            roundNo++;
            after(cheats.fast ? 250 : 900, () => {
                if (over) return;
                busy = false;
                planAi();
                updateHud();
                syncUI();
                callEl.textContent = "Pick your throw";
            });
        });
    }

    function finish(won) {
        over = true;
        lastLevelWon = won;
        plannedAi = null;
        const def = levelDef;
        ovTitle.className = won ? "mgp-win rps-win" : "mgp-lose rps-lose";
        if (won) {
            const next = levelNum + 1;
            const unlockedNext = Math.max(progress.maxUnlocked, Math.min(9999, next));
            if (unlockedNext !== progress.maxUnlocked || levelNum > progress.bestLevel) {
                progress = { ...progress, maxUnlocked: unlockedNext, bestLevel: Math.max(progress.bestLevel, levelNum) };
                saveProgress(progress);
            }
            const clearedCampaign = levelNum === CAMPAIGN_LEVELS;
            ovTitle.textContent = clearedCampaign ? "Level 100 Clear!" : (levelNum > CAMPAIGN_LEVELS ? `Endless ${levelNum - CAMPAIGN_LEVELS} Clear!` : "Level Clear!");
            ovReason.textContent = clearedCampaign
                ? `You beat "${def.name}" ${you}-${foe}. Campaign 100 level selesai — Endless 101+ terbuka!`
                : `You beat "${def.name}" ${you}-${foe} in ${roundNo} rounds. Level ${next}${next > CAMPAIGN_LEVELS ? " (Endless)" : ""} unlocked.`;
            if (nextBtn) {
                nextBtn.hidden = false;
                nextBtn.textContent = clearedCampaign ? "Start Endless 101" : "Next level";
            }
        } else {
            ovTitle.textContent = levelNum > CAMPAIGN_LEVELS ? "Endless Run Failed" : "Level Failed";
            ovReason.textContent = `Machine wins "${def.name}" ${foe}-${you}. Target was first to ${def.target}. Retry this level.`;
            if (nextBtn) nextBtn.hidden = true;
        }
        updateHud();
        syncUI();
    }

    function startLevel(n) {
        clearTimers();
        const requested = Math.max(1, n == null ? (progress.maxUnlocked || 1) : (n | 0));
        levelNum = clamp(requested, 1, Math.max(progress.maxUnlocked || 1, 1));
        levelDef = getLevelDef(levelNum);
        you = 0;
        foe = 0;
        roundNo = 1;
        roundsPlayed = 0;
        playerCounts = { rock: 0, paper: 0, scissors: 0 };
        lastPlayerMove = null;
        lastLevelWon = false;
        over = false;
        busy = false;
        started = true;
        helpOpen = false;
        cheatsOpen = false;
        paused = false;
        planAi();
        ovTitle.className = "";
        clearMarks();
        youEl.innerHTML = Q_SVG;
        foeEl.innerHTML = Q_SVG;
        callEl.textContent = `${levelDef.name} — first to ${levelDef.target}`;
        resultEl.textContent = "";
        resultEl.className = "rps-result";
        updateHud();
        syncUI();
    }

    function startGame() { startLevel(levelNum || progress.maxUnlocked || 1); }

    /* ---------- overlay / control wiring ---------- */
    function cheatsUiSync() {
        root.querySelectorAll("[data-cheat]").forEach((b) => {
            const on = Boolean(cheats[b.dataset.cheat]);
            b.classList.toggle("on", on);
            b.setAttribute("aria-pressed", String(on));
            const em = b.querySelector("em");
            if (em) em.textContent = on ? "ON" : "OFF";
        });
    }
    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatsOpen = false;
        syncUI();
    }
    function toggleCheats(on) {
        cheatsOpen = typeof on === "boolean" ? on : !cheatsOpen;
        if (cheatsOpen) helpOpen = false;
        syncUI();
        if (cheatsOpen) cheatsUiSync();
    }
    function togglePause(on) {
        const next = typeof on === "boolean" ? on : !paused;
        if (next === paused) return;
        paused = next;
        syncUI();
    }
    function cheatWin() {
        if (!started || over) return;
        cheatsOpen = false;
        you = levelDef.target;
        foe = Math.min(foe, Math.max(0, levelDef.target - 1));
        finish(true);
    }

    function syncUI() {
        const freeze = helpOpen || cheatsOpen || paused;
        if (freeze && !frozen) freezeTimers();
        else if (!freeze && frozen) thawTimers();
        ov.start.hidden = started || freeze;
        ov.over.hidden = !over || freeze;
        ov.pause.hidden = !paused || helpOpen || cheatsOpen;
        ov.cheat.hidden = !cheatsOpen || helpOpen;
        ov.help.hidden = !helpOpen;
        setPicksEnabled(started && !over && !busy && !freeze);
        if (pauseBtn) {
            const iconName = paused ? "play" : "pause";
            const label = paused ? "Resume" : "Pause";
            if (pauseBtn.dataset.iconState !== iconName) {
                pauseBtn.dataset.iconState = iconName;
                ui.setButton("pause", { label, icon: iconName });
            } else {
                ui.setButton("pause", { label });
            }
            pauseBtn.setAttribute("title", paused ? "Resume (P)" : "Pause (P)");
        }
        if (cheatsOpen) cheatsUiSync();
        updateHud();
    }

    /* ---------- events ---------- */
    const onPick = (e) => {
        const el = e.target.closest ? e.target.closest("[data-move]") : null;
        if (el) throwMove(el.dataset.move);
    };
    function handleClick(e) {
        if (!alive) return;
        const t = e.target;
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-help]")) { toggleHelp(); root.focus({ preventScroll: true }); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); root.focus({ preventScroll: true }); return; }
        if (t.closest("[data-cheats]")) { toggleCheats(); root.focus({ preventScroll: true }); return; }
        if (t.closest("[data-cheat-close]")) { toggleCheats(false); root.focus({ preventScroll: true }); return; }
        if (t.closest("[data-pause]")) { togglePause(); root.focus({ preventScroll: true }); return; }
        if (t.closest("[data-resume]")) { togglePause(false); root.focus({ preventScroll: true }); return; }
        if (t.closest("[data-restart]")) { startLevel(levelNum); root.focus({ preventScroll: true }); return; }
        const sw = t.closest("[data-cheat]");
        if (sw) {
            const k = sw.dataset.cheat;
            if (k in cheats) {
                cheats[k] = !cheats[k];
                cheatsUiSync();
                updateHud();
            }
            return;
        }
        const act = t.closest("[data-act]");
        if (act) {
            const a = act.dataset.act;
            if (a === "start") startLevel(progress.maxUnlocked || 1);
            else if (a === "retry") startLevel(levelNum);
            else if (a === "next") startLevel(lastLevelWon ? levelNum + 1 : levelNum);
            else if (a === "cheat-win") cheatWin();
            root.focus({ preventScroll: true });
        }
    }
    function handleKey(e) {
        if (!alive) return;
        const k = e.key;
        const code = e.code || "";
        const tag = (e.target && e.target.tagName) || "";
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
        /* priority: help → cheats → pause → Escape → restart → game actions */
        if (code === "KeyH" || k === "?") {
            if (!e.repeat) toggleHelp();
            e.preventDefault(); return;
        }
        if (code === "KeyC") {
            if (!e.repeat && !helpOpen) toggleCheats();
            e.preventDefault(); return;
        }
        if (code === "KeyP") {
            if (!e.repeat && !helpOpen && !cheatsOpen) togglePause();
            e.preventDefault(); return;
        }
        if (k === "Escape") {
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) toggleCheats(false);
            else if (paused) togglePause(false);
            e.preventDefault(); return;
        }
        if (code === "KeyR") {
            if (!e.repeat && !helpOpen && !cheatsOpen) startLevel(levelNum);
            e.preventDefault(); return;
        }
        if (code === "KeyN") {
            if (!e.repeat && !helpOpen && !cheatsOpen && over && lastLevelWon) startLevel(levelNum + 1);
            e.preventDefault(); return;
        }
        if (tag === "BUTTON") return;
        if (frozen) { e.preventDefault(); return; }
        if (k === "1") throwMove("rock");
        else if (k === "2") throwMove("paper");
        else if (k === "3") throwMove("scissors");
        else if (k === " " || code === "Space" || k === "Enter") {
            e.preventDefault();
            if (!started) startLevel(progress.maxUnlocked || 1);
            else if (over) startLevel(lastLevelWon ? levelNum + 1 : levelNum);
        }
    }

    root.tabIndex = 0;
    root.addEventListener("click", handleClick);
    picksEl.addEventListener("pointerdown", onPick);
    root.addEventListener("keydown", handleKey);

    /* ---------- boot ---------- */
    updateHud();
    syncUI();
    cheatsUiSync();
    root.focus({ preventScroll: true });

    return {
        destroy() {
            alive = false;
            clearTimers();
            root.removeEventListener("click", handleClick);
            picksEl.removeEventListener("pointerdown", onPick);
            root.removeEventListener("keydown", handleKey);
            removeGameStyle(META.id);
            root.replaceChildren();
        },
    };
}

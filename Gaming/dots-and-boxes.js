import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

/* ==== GAME: dots-and-boxes.js ==== */
/* Dots and Boxes - campaign 100 handcrafted levels + endless 101+.
   Board category: each level = curated position/setup vs AI with objective.
   Level 101+ uses deterministic seeded generator (position/setup/AI/objective).
   Progress is versioned and reset from old pre-campaign rounds.
   Controls: hover/tap edges, arrows/WASD + Enter/Space, H help, C cheats,
   P pause, R restart, U undo, N next level, Esc close. */

const GAME_CSS = `
/* ---- dots-and-boxes (.dab-) ---- */
.game-app[data-dab]{color:var(--gui-ink);font:600 11px/1.4 ui-monospace,SFMono-Regular,Menlo,monospace;-webkit-user-select:none;user-select:none}
.game-app[data-dab].game-fill>.dab-panel[data-board]{position:relative;display:flex;align-items:center;justify-content:center;flex:1 1 auto;min-width:0;min-height:0;width:100%;aspect-ratio:auto;padding:58px clamp(8px,1.5vw,16px) clamp(8px,1.5vw,16px);border:1px solid var(--gui-line);border-radius:12px;background:var(--gui-surface-soft);overflow:hidden}
.game-app[data-dab].game-fill>.dab-panel[data-board]:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px);aspect-ratio:auto}
.game-app[data-dab] .dab-svg{display:block;width:100%;height:100%;min-height:0;max-height:100%;touch-action:manipulation;-webkit-user-select:none;user-select:none}
.game-app[data-dab] .dab-hit{cursor:pointer}
.game-app[data-dab] .dab-cdot{display:inline-block;flex:none;width:8px;height:8px;border-radius:50%;background:var(--gui-muted)}
.game-app[data-dab] .dab-pulse{animation:dab-pulse 1.2s ease-in-out infinite}
@keyframes dab-pulse{50%{opacity:.3}}
@media (max-width:640px){
.game-app[data-dab].game-fill>.dab-panel[data-board]{padding:96px 6px 6px}
.game-app[data-dab].game-fill>.dab-panel[data-board]:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px)}
}
@media (prefers-reduced-motion:reduce){.game-app[data-dab] .dab-pulse{animation:none}}
`;

export const META = {
    id: "dots-and-boxes",
    name: "Dots and Boxes",
    category: "board",
    catLabel: "Board",
    desc: "Draw lines and close boxes to outscore your rival. 100 campaign levels + endless positions from 101+.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M10 10h28M10 10v28M38 10v28M10 38h28"/><rect x="13" y="13" width="18" height="18" rx="3" fill="currentColor" fill-opacity=".25" stroke="none"/><circle cx="10" cy="10" r="3" fill="currentColor" stroke="none"/><circle cx="38" cy="10" r="3" fill="currentColor" stroke="none"/><circle cx="24" cy="24" r="3" fill="currentColor" stroke="none"/><circle cx="10" cy="38" r="3" fill="currentColor" stroke="none"/><circle cx="38" cy="38" r="3" fill="currentColor" stroke="none"/></svg>',
    bg: ["#e0e7ff", "#818cf8"],
};
/* ---------- campaign data (static, handcrafted) ---------- */
const CAMPAIGN_SCHEMA = "dots-boxes-campaign-v1";
const CAMPAIGN_KEY = "dotsBoxesCampaignV1";
const LEGACY_KEYS = ["dotsBoxesBest", "dotsBoxesProgress", "dots-and-boxes-best"]; // no old progress existed, but guard
const MAX_PREDEF = 100;

function L(id, name, size, aiDumb, turn, objective, preEdges, preBoxes) {
    return { id, name, size, aiDumb, turn, objective, preEdges: preEdges || [], preBoxes: preBoxes || [] };
}
// objective: { type: "win" } | { type: "winBy", n } | { type: "minScore", n } | { type: "maxDiff", n } (lose by at most n? no, not fun)
// turn: "p" player, "b" bot, "r" random
// preEdges: [ [key, seat], ... ] seat 1=player-color owner drawn, 2=bot-color owner drawn
// preBoxes: [ [r,c,seat], ... ]

const LEVELS = [
    // 1-10: Tutorial / easy (empty boards, dumb bot, just win)
    L(1,  "First Dots",      3, 0.95, "p", {type:"win"}, [], []),
    L(2,  "Tiny Square",     3, 0.90, "p", {type:"win"}, [], []),
    L(3,  "Open Grid",       3, 0.85, "r", {type:"win"}, [], []),
    L(4,  "Warm Up",         4, 0.90, "p", {type:"win"}, [], []),
    L(5,  "Easy Lines",      4, 0.85, "p", {type:"win"}, [], []),
    L(6,  "First Corner",    3, 0.80, "p", {type:"win"}, [["h-0-0",1],["v-0-0",1]], []),
    L(7,  "Bot Sleeps",      4, 0.85, "b", {type:"win"}, [], []),
    L(8,  "Wide Open",       4, 0.80, "r", {type:"win"}, [], []),
    L(9,  "Gifted Edge",     3, 0.75, "p", {type:"win"}, [["h-0-0",1],["h-1-0",1],["v-0-0",1]], [[0,0,1]]),
    L(10, "First Win",       4, 0.75, "p", {type:"win"}, [], []),

    // 11-20: Learn positions (small pre-setups, bot slightly smarter)
    L(11, "Half Done",       3, 0.70, "p", {type:"win"}, [["h-0-1",2],["h-1-1",2],["v-0-2",2],["v-0-1",1]], [[0,1,2]]),
    L(12, "Corner Fight",    4, 0.70, "p", {type:"win"}, [["h-0-0",1],["v-0-0",1],["h-1-0",2]], []),
    L(13, "Two Boxes",      3, 0.65, "r", {type:"win"}, [["h-0-0",1],["h-1-0",1],["v-0-0",1],["v-0-1",1]], [[0,0,1]]),
    L(14, "Split Start",     4, 0.65, "b", {type:"win"}, [["h-0-1",1],["h-0-2",2],["v-1-0",2],["v-2-4",1]], []),
    L(15, "Chain Seed",      4, 0.60, "p", {type:"win"}, [["h-1-1",1],["h-2-1",1],["v-1-1",2],["v-1-2",2]], []),
    L(16, "Three Corners",   3, 0.60, "p", {type:"win"}, [["h-0-0",1],["v-0-0",1],["h-0-2",2],["v-0-3",2],["h-3-0",2],["v-3-0",2]], []),
    L(17, "Middle Push",     4, 0.60, "r", {type:"win"}, [["h-2-1",1],["h-2-2",1],["v-1-2",2],["v-2-2",2],["v-3-2",1]], []),
    L(18, "Bot Ahead",       3, 0.55, "p", {type:"win"}, [["h-0-0",2],["h-1-0",2],["v-0-0",2],["v-0-1",2],["h-0-2",1],["v-0-3",1]], [[0,0,2]]),
    L(19, "Neat Rows",       4, 0.55, "p", {type:"win"}, [["h-0-0",1],["h-0-1",2],["h-0-2",1],["h-0-3",2]], []),
    L(20, "Steady Hand",     4, 0.55, "b", {type:"win"}, [], []),

    // 21-35: Basic tactics (pre-claimed boxes, need to win)
    L(21, "One Behind",      4, 0.50, "p", {type:"win"}, [["h-0-0",2],["h-1-0",2],["v-0-0",2],["v-0-1",2]], [[0,0,2]]),
    L(22, "Trade Off",       4, 0.50, "p", {type:"win"}, [["h-0-3",1],["h-1-3",1],["v-0-3",1],["v-0-4",1],["h-3-0",2],["h-4-0",2],["v-3-0",2],["v-3-1",2]], [[0,3,1],[3,0,2]]),
    L(23, "Center Box",      4, 0.50, "r", {type:"win"}, [["h-1-1",1],["h-2-1",2],["v-1-1",2],["v-1-2",1],["h-1-2",2],["h-2-2",1],["v-1-3",1],["v-2-1",2]], []),
    L(24, "Edge Race",       3, 0.45, "p", {type:"win"}, [["h-0-1",1],["h-1-1",2],["h-2-1",1],["h-3-1",2]], []),
    L(25, "Two Ahead",       4, 0.45, "p", {type:"win"}, [["h-0-0",2],["h-1-0",2],["v-0-0",2],["v-0-1",2],["h-0-1",2],["h-1-1",2],["v-0-2",2]], [[0,0,2],[0,1,2]]),
    L(26, "L Shape",         4, 0.45, "b", {type:"win"}, [["h-2-0",1],["v-2-0",1],["v-3-0",1],["h-4-0",2],["v-2-1",2],["v-3-1",1],["h-2-1",2]], []),
    L(27, "Box Hunt",        4, 0.45, "p", {type:"minScore", n:9}, [], []),
    L(28, "Mirror",          4, 0.40, "r", {type:"win"}, [["h-0-0",1],["h-1-0",1],["v-0-0",1],["v-0-1",1],["h-3-3",2],["h-4-3",2],["v-3-3",2],["v-3-4",2]], [[0,0,1],[3,3,2]]),
    L(29, "Snaking",         4, 0.40, "p", {type:"win"}, [["h-1-0",1],["h-1-1",2],["h-1-2",1],["h-1-3",2],["h-3-0",2],["h-3-1",1],["h-3-2",2],["h-3-3",1]], []),
    L(30, "Close Call",      3, 0.40, "b", {type:"win"}, [["h-0-0",2],["h-1-0",2],["v-0-0",2],["v-0-1",2],["h-2-2",1],["h-3-2",1],["v-2-2",1],["v-2-3",1]], [[0,0,2],[2,2,1]]),
    L(31, "Open Middle",     4, 0.40, "p", {type:"win"}, [["v-0-2",1],["v-1-2",2],["v-2-2",1],["v-3-2",2]], []),
    L(32, "Four Corners",    4, 0.35, "r", {type:"win"}, [["h-0-0",1],["v-0-0",1],["h-0-3",2],["v-0-4",2],["h-4-0",2],["v-4-0",1],["h-4-3",1],["v-4-4",2]], []),
    L(33, "Bot's Turn",      4, 0.35, "b", {type:"win"}, [["h-1-1",1],["h-1-2",2],["v-1-1",1],["v-2-3",2]], []),
    L(34, "Score Nine",      4, 0.35, "p", {type:"minScore", n:9}, [], []),
    L(35, "Narrow Lead",     4, 0.35, "p", {type:"win"}, [["h-0-0",2],["h-1-0",2],["v-0-0",2],["v-0-1",2],["h-0-3",1],["h-1-3",1],["v-0-3",1],["v-0-4",1]], [[0,0,2],[0,3,1]]),
    // 36-50: Intermediate (mixed setups, objectives)
    L(36, "Margin Two",      4, 0.35, "p", {type:"winBy", n:2}, [], []),
    L(37, "Bot Grabs",       4, 0.30, "b", {type:"win"}, [["h-3-3",2],["h-4-3",2],["v-3-3",2],["v-3-4",2]], [[3,3,2]]),
    L(38, "Clean Board",     4, 0.30, "p", {type:"win"}, [], []),
    L(39, "Side Lines",      4, 0.30, "r", {type:"win"}, [["v-0-0",1],["v-1-0",2],["v-2-0",1],["v-3-0",2],["v-0-4",2],["v-1-4",1],["v-2-4",2],["v-3-4",1]], []),
    L(40, "Score Ten",       4, 0.30, "p", {type:"minScore", n:10}, [], []),
    L(41, "Tight Game",      4, 0.28, "b", {type:"win"}, [["h-0-0",1],["h-1-0",1],["v-0-0",1],["v-0-1",1],["h-0-3",2],["h-1-3",2],["v-0-3",2],["v-0-4",2]], [[0,0,1],[0,3,2]]),
    L(42, "Cross Roads",     4, 0.28, "p", {type:"win"}, [["h-2-0",1],["h-2-1",2],["h-2-2",1],["h-2-3",2],["v-0-2",2],["v-1-2",1],["v-2-2",2],["v-3-2",1]], []),
    L(43, "Bot Smartens",    4, 0.25, "r", {type:"win"}, [], []),
    L(44, "Corner Trap",     4, 0.25, "p", {type:"win"}, [["h-0-0",2],["h-1-0",2],["v-0-0",2],["v-0-1",2],["h-3-3",2],["h-4-3",2],["v-3-3",2],["v-3-4",2]], [[0,0,2],[3,3,2]]),
    L(45, "Win By Two",      4, 0.25, "p", {type:"winBy", n:2}, [], []),
    L(46, "Zigzag",          4, 0.25, "b", {type:"win"}, [["h-0-1",1],["h-1-2",2],["h-2-1",1],["h-3-2",2],["v-1-1",2],["v-2-3",1]], []),
    L(47, "Three Claimed",   4, 0.22, "p", {type:"win"}, [["h-0-0",1],["h-1-0",1],["v-0-0",1],["v-0-1",1],["h-0-2",2],["h-1-2",2],["v-0-2",2],["v-0-3",2],["h-3-1",2],["h-4-1",2],["v-3-1",2],["v-3-2",2]], [[0,0,1],[0,2,2],[3,1,2]]),
    L(48, "Patient Play",    4, 0.22, "r", {type:"win"}, [], []),
    L(49, "Score Eleven",    4, 0.22, "p", {type:"minScore", n:11}, [], []),
    L(50, "Midpoint",        4, 0.20, "b", {type:"winBy", n:2}, [], []),

    // 51-65: Challenging (bot smarter, tricky positions)
    L(51, "Smart Bot",       4, 0.18, "p", {type:"win"}, [], []),
    L(52, "Behind Start",    4, 0.18, "p", {type:"win"}, [["h-0-0",2],["h-1-0",2],["v-0-0",2],["v-0-1",2],["h-0-1",2],["h-1-1",2],["v-0-2",2]], [[0,0,2],[0,1,2]]),
    L(53, "Diagonal",        4, 0.18, "r", {type:"win"}, [["h-0-0",1],["h-1-0",1],["v-0-0",1],["v-0-1",1],["h-1-1",2],["h-2-1",2],["v-1-1",2],["v-1-2",2],["h-2-2",1],["h-3-2",1],["v-2-2",1],["v-2-3",1],["h-3-3",2],["h-4-3",2],["v-3-3",2],["v-3-4",2]], [[0,0,1],[1,1,2],[2,2,1],[3,3,2]]),
    L(54, "Thin Margin",     4, 0.16, "b", {type:"win"}, [], []),
    L(55, "Win By Two+",     4, 0.16, "p", {type:"winBy", n:2}, [], []),
    L(56, "Trap Door",       4, 0.16, "p", {type:"win"}, [["h-1-1",1],["h-1-2",1],["h-2-1",2],["h-2-2",2],["v-1-1",2],["v-1-3",2],["v-2-1",1],["v-2-3",1]], []),
    L(57, "Bot Pressure",    4, 0.15, "b", {type:"win"}, [["h-2-3",2],["h-3-3",2],["v-2-3",2],["v-2-4",2]], [[2,3,2]]),
    L(58, "Score Ten+",      4, 0.15, "p", {type:"minScore", n:10}, [["h-0-2",2],["h-1-2",2],["v-0-2",2],["v-0-3",2]], [[0,2,2]]),
    L(59, "Long Chain",      4, 0.14, "r", {type:"win"}, [["h-1-0",1],["h-1-1",1],["h-1-2",1],["h-1-3",2],["h-3-0",2],["h-3-1",2],["h-3-2",2],["h-3-3",1]], []),
    L(60, "Even Fight",      4, 0.14, "p", {type:"win"}, [["h-0-0",1],["h-1-0",1],["v-0-0",1],["v-0-1",1],["h-3-3",2],["h-4-3",2],["v-3-3",2],["v-3-4",2]], [[0,0,1],[3,3,2]]),
    L(61, "No Mistakes",     4, 0.12, "b", {type:"win"}, [], []),
    L(62, "Late Push",       4, 0.12, "p", {type:"win"}, [["h-0-1",1],["h-0-2",2],["h-4-1",2],["h-4-2",1],["v-1-0",2],["v-2-0",1],["v-1-4",1],["v-2-4",2]], []),
    L(63, "Margin Three",    4, 0.12, "p", {type:"winBy", n:3}, [], []),
    L(64, "Bot Lead",        4, 0.10, "r", {type:"win"}, [["h-0-0",2],["h-1-0",2],["v-0-0",2],["v-0-1",2],["h-0-3",2],["h-1-3",2],["v-0-3",2],["v-0-4",2]], [[0,0,2],[0,3,2]]),
    L(65, "Sharp Mind",      4, 0.10, "p", {type:"win"}, [], []),
    // 66-80: Hard (pre-disadvantage, must play well)
    L(66, "Comeback",        4, 0.10, "p", {type:"win"}, [["h-0-0",2],["h-1-0",2],["v-0-0",2],["v-0-1",2],["h-2-0",2],["h-3-0",2],["v-2-0",2],["v-2-1",2]], [[0,0,2],[2,0,2]]),
    L(67, "Tiny Tactics",    3, 0.08, "b", {type:"win"}, [], []),
    L(68, "Big Board",       5, 0.20, "p", {type:"win"}, [], []),
    L(69, "Score Twelve",    4, 0.10, "p", {type:"minScore", n:12}, [], []),
    L(70, "Bot First",       4, 0.08, "b", {type:"win"}, [], []),
    L(71, "Split Field",     4, 0.08, "r", {type:"win"}, [["h-2-0",2],["h-2-1",1],["h-2-2",2],["h-2-3",1],["v-0-2",1],["v-1-2",2],["v-2-2",1],["v-3-2",2]], []),
    L(72, "Margin Three+",   4, 0.08, "p", {type:"winBy", n:3}, [], []),
    L(73, "Big Board II",    5, 0.15, "r", {type:"win"}, [], []),
    L(74, "Corner Siege",    4, 0.08, "p", {type:"win"}, [["h-0-0",2],["h-1-0",2],["v-0-0",2],["v-0-1",2],["h-0-3",2],["h-1-3",2],["v-0-3",2],["v-0-4",2],["h-3-0",1],["h-4-0",1],["v-3-0",1],["v-3-1",1]], [[0,0,2],[0,3,2],[3,0,1]]),
    L(75, "No Gifts",        4, 0.06, "b", {type:"win"}, [], []),
    L(76, "Score Thirteen",  5, 0.15, "p", {type:"minScore", n:13}, [], []),
    L(77, "Tight Grid",      3, 0.05, "p", {type:"winBy", n:2}, [], []),
    L(78, "Bot Fortress",    4, 0.06, "r", {type:"win"}, [["h-3-2",2],["h-4-2",2],["v-3-2",2],["v-3-3",2],["h-3-3",2],["h-4-3",2],["v-3-4",2]], [[3,2,2],[3,3,2]]),
    L(79, "Endgame Drill",   4, 0.06, "p", {type:"win"}, [["h-0-0",1],["h-1-0",1],["v-0-0",1],["v-0-1",1],["h-0-1",2],["h-1-1",2],["v-0-2",2],["h-0-2",1],["h-1-2",1],["v-0-3",1],["h-0-3",2],["h-1-3",2],["v-0-4",2],["h-2-0",2],["h-3-0",2],["v-2-0",2],["v-2-1",2]], [[0,0,1],[0,1,2],[0,2,1],[0,3,2],[2,0,2]]),
    L(80, "Big Board III",   5, 0.12, "b", {type:"win"}, [], []),

    // 81-95: Expert (tight positions, smart bot)
    L(81, "Expert Entry",    4, 0.05, "p", {type:"win"}, [], []),
    L(82, "Margin Four",     4, 0.05, "p", {type:"winBy", n:4}, [], []),
    L(83, "Bot Starts",      4, 0.05, "b", {type:"win"}, [], []),
    L(84, "Big Score",       5, 0.12, "p", {type:"minScore", n:14}, [], []),
    L(85, "Last Stand",      4, 0.04, "r", {type:"win"}, [["h-0-0",2],["h-1-0",2],["v-0-0",2],["v-0-1",2],["h-0-3",2],["h-1-3",2],["v-0-3",2],["v-0-4",2],["h-3-0",2],["h-4-0",2],["v-3-0",2],["v-3-1",2]], [[0,0,2],[0,3,2],[3,0,2]]),
    L(86, "Five By Five",    5, 0.10, "p", {type:"win"}, [], []),
    L(87, "Minimal Slip",    4, 0.04, "p", {type:"winBy", n:2}, [["h-2-2",2],["h-3-2",2],["v-2-2",2],["v-2-3",2]], [[2,2,2]]),
    L(88, "Counterplay",     4, 0.04, "b", {type:"win"}, [["h-1-0",1],["h-1-3",1],["h-3-0",2],["h-3-3",2],["v-0-1",2],["v-0-3",1],["v-3-1",1],["v-3-3",2]], []),
    L(89, "Big Board IV",    5, 0.10, "r", {type:"winBy", n:2}, [], []),
    L(90, "Precision",       4, 0.03, "p", {type:"minScore", n:10}, [], []),
    L(91, "Hard Corner",     3, 0.03, "b", {type:"win"}, [["h-0-0",2],["h-1-0",2],["v-0-0",2],["v-0-1",2]], [[0,0,2]]),
    L(92, "Endurance",       5, 0.08, "b", {type:"win"}, [], []),
    L(93, "Almost Perfect",  4, 0.03, "p", {type:"winBy", n:4}, [], []),
    L(94, "Master Grid",     5, 0.08, "p", {type:"win"}, [["h-0-0",1],["h-1-0",1],["v-0-0",1],["v-0-1",1],["h-4-4",2],["h-5-4",2],["v-4-4",2],["v-4-5",2]], [[0,0,1],[4,4,2]]),
    L(95, "The Gauntlet",    4, 0.02, "b", {type:"win"}, [["h-1-1",2],["h-2-1",2],["v-1-1",2],["v-1-2",2]], [[1,1,2]]),

    // 96-100: Milestone
    L(96, "Penultimate",     4, 0.02, "p", {type:"winBy", n:2}, [], []),
    L(97, "Big Finale Setup",5, 0.06, "r", {type:"win"}, [], []),
    L(98, "No Mercy",        4, 0.01, "b", {type:"winBy", n:2}, [], []),
    L(99, "Grand Master",    5, 0.05, "p", {type:"minScore", n:15}, [], []),
    L(100,"Centennial Box",  5, 0.04, "b", {type:"winBy", n:3}, [["h-0-0",2],["h-1-0",2],["v-0-0",2],["v-0-1",2],["h-0-4",1],["h-1-4",1],["v-0-4",1],["v-0-5",1]], [[0,0,2],[0,4,1]]),
];
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function seededRand(seed) {
    let t = (seed >>> 0) || 1;
    return function () {
        t += 0x6D2B79F5;
        let r = Math.imul(t ^ (t >>> 15), t | 1);
        r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
        return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
}
function generateLevel(levelNum) {
    // Endless 101+: deterministic seeded positions. Difficulty ramps slowly.
    const n = levelNum - 100; // 1-based endless index
    const r = seededRand(((levelNum * 1103515245) + 12345) >>> 0);
    const sizeRoll = r();
    const size = sizeRoll < 0.25 ? 3 : sizeRoll < 0.75 ? 4 : 5;
    const aiDumb = clamp(0.18 - n * 0.002, 0.01, 0.18);
    const turns = ["p", "b", "r"];
    const turn = turns[(levelNum + ((r() * 3) | 0)) % 3];
    const objRoll = r();
    let objective;
    if (objRoll < 0.45) objective = { type: "win" };
    else if (objRoll < 0.7) objective = { type: "winBy", n: 2 + (((n / 10) | 0) % 3) }; // 2-4
    else objective = { type: "minScore", n: Math.ceil(size * size * (0.56 + Math.min(0.12, n * 0.002))) };

    // Pre-setup: place a few complete boxes (balanced-ish) to create a position.
    const totalBoxes = size * size;
    const preCount = Math.min(totalBoxes - 2, 2 + ((r() * Math.min(6, 2 + ((n / 8) | 0))) | 0));
    const indices = [];
    for (let i = 0; i < totalBoxes; i++) indices.push(i);
    for (let i = indices.length - 1; i > 0; i--) { const j = (r() * (i + 1)) | 0; const t = indices[i]; indices[i] = indices[j]; indices[j] = t; }
    const preBoxes = [];
    let pCount = 0, bCount = 0;
    for (let k = 0; k < preCount && k < indices.length; k++) {
        const idx = indices[k];
        const rr = (idx / size) | 0, cc = idx % size;
        let seat;
        if (bCount < pCount) seat = 2;
        else if (pCount < bCount) seat = 1;
        else seat = (k % 2 === 0) ? 2 : 1; // slight bot bias on ties
        if (seat === 2 && bCount >= Math.ceil(preCount / 2) + 1) seat = 1;
        if (seat === 1 && pCount >= Math.ceil(preCount / 2)) seat = 2;
        preBoxes.push([rr, cc, seat]);
        if (seat === 1) pCount++; else bCount++;
    }
    // A few loose edges for texture (kept sparse; loader will ignore conflicts).
    const preEdges = [];
    const looseCount = (r() * 4) | 0;
    for (let i = 0; i < looseCount; i++) {
        const horiz = r() < 0.5;
        const er = horiz ? ((r() * (size + 1)) | 0) : ((r() * size) | 0);
        const ec = horiz ? ((r() * size) | 0) : ((r() * (size + 1)) | 0);
        const key = `${horiz ? "h" : "v"}-${er}-${ec}`;
        const seat = r() < 0.5 ? 1 : 2;
        if (!preEdges.some((e) => e[0] === key)) preEdges.push([key, seat]);
    }

    const names = ["Endless Grid", "Endless Duel", "Endless Box", "Endless Lines", "Endless Trap", "Endless Edge"];
    return {
        id: levelNum,
        name: `${names[levelNum % names.length]} ${n}`,
        size, aiDumb, turn, objective, preEdges, preBoxes,
        endless: true,
    };
}

function getLevelDef(levelNum) {
    if (levelNum <= MAX_PREDEF) return LEVELS[levelNum - 1];
    return generateLevel(levelNum);
}

function loadCampaign() {
    try {
        const raw = localStorage.getItem(CAMPAIGN_KEY);
        if (!raw) return { schema: CAMPAIGN_SCHEMA, unlocked: 1, completed: 0, bestLevel: 0 };
        const data = JSON.parse(raw);
        if (!data || data.schema !== CAMPAIGN_SCHEMA) return { schema: CAMPAIGN_SCHEMA, unlocked: 1, completed: 0, bestLevel: 0 };
        return {
            schema: CAMPAIGN_SCHEMA,
            unlocked: clamp(Number(data.unlocked) || 1, 1, 9999),
            completed: clamp(Number(data.completed) || 0, 0, 9999),
            bestLevel: clamp(Number(data.bestLevel) || 0, 0, 9999),
        };
    } catch {
        return { schema: CAMPAIGN_SCHEMA, unlocked: 1, completed: 0, bestLevel: 0 };
    }
}
function saveCampaign(prog) {
    try { localStorage.setItem(CAMPAIGN_KEY, JSON.stringify(prog)); } catch { /* ignore */ }
}
function resetLegacyProgress() {
    try { for (const k of LEGACY_KEYS) localStorage.removeItem(k); } catch { /* ignore */ }
}
export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"dots-and-boxes"), GAME_CSS);
    const { mode = "ai", room = null, playerName = "Player", onExit = () => { } } = context;
    const online = mode === "room" && Boolean(room);
    let roomData = room?.room || null;

    /* ---------- board state (dynamic per level) ---------- */
    let NB = 4, GAP = 72, PAD = 36;
    let KEYS = [];
    let COL = { 1: "#6366f1", 2: "#f43f5e" };
    const NAME = { 1: "indigo", 2: "rose" };
    const dx = (c) => PAD + GAP * c;
    const dy = (r) => PAD + GAP * r;
    const eKey = (t, r, c) => `${t}-${r}-${c}`;
    function rebuildKeys() {
        KEYS = [];
        for (let r = 0; r <= NB; r++) for (let c = 0; c < NB; c++) KEYS.push(eKey("h", r, c));
        for (let r = 0; r < NB; r++) for (let c = 0; c <= NB; c++) KEYS.push(eKey("v", r, c));
    }
    const parse = (k) => { const [t, r, c] = k.split("-"); return { t, r: +r, c: +c }; };
    const ends = (k) => { const { t, r, c } = parse(k); return { x1: dx(c), y1: dy(r), x2: dx(c) + (t === "h" ? GAP : 0), y2: dy(r) + (t === "v" ? GAP : 0) }; };
    const mid = (k) => { const { t, r, c } = parse(k); return { x: dx(c) + (t === "h" ? GAP / 2 : 0), y: dy(r) + (t === "v" ? GAP / 2 : 0) }; };
    const boxEdges = (r, c) => [eKey("h", r, c), eKey("h", r + 1, c), eKey("v", r, c), eKey("v", r, c + 1)];
    const adjBoxes = (k) => {
        const { t, r, c } = parse(k); const out = [];
        if (t === "h") { if (r > 0) out.push([r - 1, c]); if (r < NB) out.push([r, c]); }
        else { if (c > 0) out.push([r, c - 1]); if (c < NB) out.push([r, c]); }
        return out;
    };
    rebuildKeys();

    /* ---------- campaign / progress ---------- */
    resetLegacyProgress();
    let campaign = loadCampaign();
    let currentLevel = clamp(campaign.unlocked || 1, 1, 9999);
    let levelDef = null;
    let levelClear = false;

    /* ---------- local state ---------- */
    let state = null;
    let history = [];
    let destroyed = false;
    let cursor = KEYS[0], hoverKey = null, hintKey = null;
    let cheatOpen = false, dumbBot = false, showCounts = false, flashMsg = "";
    let helpOpen = true, paused = false;
    let pauseStart = 0, pauseOffset = 0;
    const nowMs = () => Date.now() - pauseOffset;

    /* Pause-aware timers */
    const timers = new Map();
    let deferredTimers = [];
    function later(key, fn, ms) {
        clearTimer(key);
        if (paused || destroyed) {
            if (paused && !destroyed) deferredTimers.push({ key, fn, wait: Math.max(0, ms) });
            return;
        }
        const id = setTimeout(() => {
            timers.delete(key);
            if (!destroyed && !paused) fn();
        }, ms);
        timers.set(key, { id, due: nowMs() + ms, fn });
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
        const now = nowMs();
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
    const sideCount = (r, c) => boxEdges(r, c).reduce((n, k) => n + (state.edges[k] ? 1 : 0), 0);
    const gainOf = (k) => adjBoxes(k).reduce((n, [r, c]) => n + (!state.boxes[r * NB + c] && sideCount(r, c) === 3 ? 1 : 0), 0);
    const givesThird = (k) => adjBoxes(k).some(([r, c]) => !state.boxes[r * NB + c] && sideCount(r, c) === 2);
    const freeKeys = () => KEYS.filter((k) => !state.edges[k]);

    function objectiveText(def) {
        if (!def || !def.objective) return "Win the round";
        const o = def.objective;
        if (o.type === "winBy") return `Win by ${o.n}+ boxes`;
        if (o.type === "minScore") return `Score at least ${o.n} boxes`;
        return "Win the round";
    }
    function meetsObjective(def, st, me) {
        if (!st) return false;
        const you = st.scores[me - 1];
        const them = st.scores[(3 - me) - 1];
        const o = (def && def.objective) || { type: "win" };
        if (o.type === "winBy") return (you - them) >= (Number(o.n) || 1);
        if (o.type === "minScore") return you >= (Number(o.n) || 1) && you > them;
        return you > them;
    }

    function freshStateFromLevel(def) {
        const edges = {}; KEYS.forEach((k) => (edges[k] = 0));
        const boxes = Array(NB * NB).fill(0);
        const scores = [0, 0];
        let claimed = 0;

        // Apply pre-claimed boxes first (and force their 4 edges).
        for (const pb of (def.preBoxes || [])) {
            const r = Number(pb[0]), c = Number(pb[1]), seat = Number(pb[2]) === 2 ? 2 : 1;
            if (r < 0 || c < 0 || r >= NB || c >= NB) continue;
            const i = r * NB + c;
            if (boxes[i]) continue;
            for (const k of boxEdges(r, c)) edges[k] = seat;
            boxes[i] = seat;
            scores[seat - 1]++;
            claimed++;
        }
        // Apply loose pre-edges (do not override box edges; do not auto-claim new boxes unfairly).
        for (const pe of (def.preEdges || [])) {
            const k = String(pe[0]);
            const seat = Number(pe[1]) === 2 ? 2 : 1;
            if (!(k in edges)) continue;
            if (edges[k]) continue;
            edges[k] = seat;
        }
        // Auto-claim any boxes completed by loose edges (consistent state).
        for (let r = 0; r < NB; r++) for (let c = 0; c < NB; c++) {
            const i = r * NB + c;
            if (boxes[i]) continue;
            const bEdges = boxEdges(r, c);
            if (bEdges.every((k) => edges[k])) {
                // owner: majority of edge owners, fallback seat 2
                const c1 = bEdges.filter((k) => edges[k] === 1).length;
                const c2 = bEdges.filter((k) => edges[k] === 2).length;
                const owner = c1 > c2 ? 1 : 2;
                boxes[i] = owner;
                scores[owner - 1]++;
                claimed++;
            }
        }

        // Starter
        let turn;
        if (online) {
            turn = Math.random() < 0.5 ? 1 : 2;
        } else {
            const t = def.turn || "r";
            if (t === "p") turn = 1; // player is seat 1 in solo
            else if (t === "b") turn = 2;
            else turn = Math.random() < 0.5 ? 1 : 2;
        }
        // If board somehow already full (shouldn't happen), mark over.
        const over = claimed >= NB * NB;
        return {
            edges, boxes, scores, claimed,
            turn,
            swap: online ? Math.random() < 0.5 : false,
            over,
            last: null,
        };
    }

    function normalize(s) {
        const edges = {}; KEYS.forEach((k) => (edges[k] = Number(s?.edges?.[k]) || 0));
        return {
            edges,
            boxes: Array.from({ length: NB * NB }, (_, i) => Number(s?.boxes?.[i]) || 0),
            scores: [Number(s?.scores?.[0]) || 0, Number(s?.scores?.[1]) || 0],
            claimed: Number(s?.claimed) || 0,
            turn: Number(s?.turn) === 2 ? 2 : 1,
            swap: Boolean(s?.swap), over: Boolean(s?.over),
            last: typeof s?.last === "string" ? s.last : null,
        };
    }
    const hostSeat = () => (state && state.swap ? 2 : 1);
    const mySeat = () => (online ? (state ? (room.isHost ? hostSeat() : 3 - hostSeat()) : 1) : 1);
    const oppSeat = () => 3 - mySeat();
    const myTurn = () => Boolean(state) && !state.over && state.turn === mySeat();
    const canPlay = () => myTurn() && !paused && !helpOpen && !cheatOpen;
    /* ---------- shell (UI kit) ---------- */
    const ui = createGameShell(root, {
      prefix: "dab",
      boardClass: "dab-panel",
      category: context.category || META.category,
      hud: { hiddenChips: ["turn", "round", "score", "best"] },
      info: [
        { raw: '<span class="gui-chip">Level <b data-level>1</b><span data-level-total> / 100</span></span>' },
        { raw: '<span class="gui-chip"><i class="dab-cdot" data-turn-dot></i><b data-turn>Ready</b></span>' },
        { raw: '<span class="gui-chip"><span data-status>Ready</span></span>' },
        { raw: '<span class="gui-chip"><i class="dab-cdot" data-you-dot></i>You <b data-you>0</b></span>' },
        { raw: '<span class="gui-chip"><i class="dab-cdot" data-opp-dot></i><span data-opp-name>Bot</span> <b data-opp>0</b></span>' },
        { raw: '<span class="gui-chip">Left <b data-left>16</b></span>' },
        { raw: '<span class="gui-chip" data-objective>Win the round</span>' },
        { raw: '<span class="gui-chip" data-mode>Solo</span>' },
      ],
      controls: [
        { label: "Hint", icon: "lightbulb", hidden: online, attrs: ' data-hint aria-label="Best move hint" title="Best move hint"' },
        { label: "Next", icon: "arrow-right", hidden: online, attrs: ' data-next aria-label="Next level" title="Next level (N)"' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          const svg = mk("svg", { class: "dab-svg", viewBox: "0 0 360 360", preserveAspectRatio: "xMidYMid meet", role: "img", "aria-label": "Dots and Boxes board" }, board);
          return { svg };
        },
      },
      overlays: {
        result: {
          title: '<span data-el="resultTitle">Draw</span>',
          body: '<p data-el="resultScore">0 - 0</p><p data-el="resultObj" style="margin-top:6px;font-size:12px;opacity:.85"></p>',
          note: "Press R to retry · N for next level",
          primary: "Next level", primaryAction: "next",
          secondary: "Retry", secondaryAction: "restart",
        },
        cheat: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "cheats-close",
          note: "AI mode only",
          toggles: [
            { key: "cheat", value: "hint", label: "Best move", hint: "HUD Hint" },
            { key: "cheat", value: "claim", label: "Auto-claim boxes" },
            { key: "cheat", value: "undo", label: "Undo move", hint: "U" },
            { key: "cheat", value: "skip", label: "Skip bot turn" },
            { key: "cheat", value: "dumb", label: "Random bot" },
            { key: "cheat", value: "counts", label: "Show side counts" },
          ],
        },
        pause: { title: "Paused", primary: "Resume", primaryAction: "resume" },
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Desktop", items: [
              "Click an edge between two dots to draw a line.",
              '<span class="gui-kbd">↑ ↓ ← →</span> / <span class="gui-kbd">WASD</span> aim, <span class="gui-kbd">Enter</span> / <span class="gui-kbd">Space</span> draw.',
              '<span class="gui-kbd">H</span> help · <span class="gui-kbd">C</span> cheats · <span class="gui-kbd">P</span> pause · <span class="gui-kbd">R</span> restart · <span class="gui-kbd">N</span> next · <span class="gui-kbd">U</span> undo · <span class="gui-kbd">Esc</span> close',
            ] },
            { title: "Mobile", items: [
              "Tap an edge to draw; the D-pad below the board aims and OK draws.",
              "Use the HUD buttons for Hint, Help, Cheats, Pause, Restart and Exit.",
            ] },
            { title: "Rules", items: [
              "Draw a box's 4th side to claim it and score a point.",
              "Claiming a box grants another turn; otherwise the turn passes.",
              "Meet the level objective to clear the level. Levels 1-100 are handcrafted; 101+ are endless generated positions.",
              "Cheats (hint, auto-claim, undo, skip, random bot, side counts) are AI-mode only.",
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
      },
      pad: { dpad: true, actions: [{ pad: "ok", label: "OK" }] },
    });

    /* UI-kit alias: standard D-pad uses u/l/r/d, game handlers use up/left/right/down. */
    const PAD_ALIAS = { u: "up", l: "left", r: "right", d: "down" };
    root.querySelectorAll("[data-pad]").forEach((b) => {
        const mapped = PAD_ALIAS[b.getAttribute("data-pad")];
        if (mapped) b.setAttribute("data-pad", mapped);
    });
    /* ---------- refs ---------- */
    const $ = (s) => root.querySelector(s);
    const svg = $(".dab-svg");
    let lineEls = {}, hitEls = {}, boxEls = [], countEls = [], cursorEl = null;
    let gBoxes, gCounts, gGuides, gLines, gDots, gHits;

    const statusEl = $("[data-status]");
    const turnEl = $("[data-turn]"), turnDot = $("[data-turn-dot]");
    const hudYou = $("[data-you]"), hudOpp = $("[data-opp]"), hudLeft = $("[data-left]");
    const youDot = $("[data-you-dot]"), oppDot = $("[data-opp-dot]"), oppName = $("[data-opp-name]");
    const modeEl = $("[data-mode]");
    const levelEl = $("[data-level]"), levelTotalEl = $("[data-level-total]");
    const objectiveEl = $("[data-objective]");
    const resultTitle = $('[data-el="resultTitle"]'), resultScore = $('[data-el="resultScore"]'), resultObj = $('[data-el="resultObj"]');
    const ov = {
        result: $('[data-ov="result"]'), cheat: $('[data-ov="cheat"]'),
        pause: $('[data-ov="pause"]'), help: $('[data-ov="help"]'),
    };
    const padOk = $('[data-pad="ok"]');
    const cheatsBtn = $("[data-cheats]"), pauseBtn = $("[data-pause]");
    const nextBtn = $("[data-next]");
    const cheatBtns = {};
    ["hint", "claim", "undo", "skip", "dumb", "counts"].forEach((id) => (cheatBtns[id] = $(`[data-cheat="${id}"]`)));

    function mk(tag, attrs, parent) {
        const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
        for (const [k, v] of Object.entries(attrs || {})) el.setAttribute(k, String(v));
        if (parent) parent.appendChild(el);
        return el;
    }

    function buildBoardSvg() {
        if (!svg) return;
        while (svg.firstChild) svg.removeChild(svg.firstChild);
        lineEls = {}; hitEls = {}; boxEls = []; countEls = [];
        const sizePx = PAD * 2 + GAP * NB;
        svg.setAttribute("viewBox", `0 0 ${sizePx} ${sizePx}`);
        gBoxes = mk("g", {}, svg);
        gCounts = mk("g", {}, svg);
        gGuides = mk("g", {}, svg);
        gLines = mk("g", {}, svg);
        cursorEl = mk("line", { "data-cursor": "", stroke: "#6366f1", "stroke-width": 6, "stroke-linecap": "round", "stroke-dasharray": "1 11", opacity: 0 }, svg);
        gDots = mk("g", {}, svg);
        gHits = mk("g", {}, svg);

        for (let r = 0; r < NB; r++) for (let c = 0; c < NB; c++) {
            const i = r * NB + c;
            const rect = mk("rect", { "data-box": i, x: dx(c) + 7, y: dy(r) + 7, width: GAP - 14, height: GAP - 14, rx: 10, fill: "#fff", "fill-opacity": 0 }, gBoxes);
            const txt = mk("text", { "data-count": i, x: dx(c) + GAP / 2, y: dy(r) + GAP / 2 + 5, "text-anchor": "middle", "font-size": 15, "font-weight": 600, fill: "#94a3b8", opacity: 0 }, gCounts);
            txt.textContent = "0";
            boxEls[i] = rect; countEls[i] = txt;
        }
        for (const k of KEYS) {
            const { x1, y1, x2, y2 } = ends(k);
            const geo = { x1, y1, x2, y2 };
            mk("line", { ...geo, stroke: "#e2e8f0", "stroke-width": 3, "stroke-linecap": "round" }, gGuides);
            const line = mk("line", { "data-line": k, ...geo, stroke: "transparent", "stroke-width": 5, "stroke-linecap": "round", opacity: 0 }, gLines);
            const hit = mk("line", { "data-hit": k, class: "dab-hit", ...geo, stroke: "#000", "stroke-opacity": 0, "stroke-width": 26, "stroke-linecap": "round", style: "pointer-events:stroke" }, gHits);
            lineEls[k] = line; hitEls[k] = hit;
        }
        for (let r = 0; r <= NB; r++) for (let c = 0; c <= NB; c++)
            mk("circle", { cx: dx(c), cy: dy(r), r: 5.5, fill: "#64748b" }, gDots);
    }
    /* ---------- core rules ---------- */
    function playEdge(k, seat) {
        if (!state || state.over || state.turn !== seat || !state.edges.hasOwnProperty(k) || state.edges[k]) return false;
        state.edges[k] = seat;
        let gained = 0;
        for (const [r, c] of adjBoxes(k)) {
            const i = r * NB + c;
            if (!state.boxes[i] && boxEdges(r, c).every((bk) => state.edges[bk])) {
                state.boxes[i] = seat;
                state.scores[seat - 1]++;
                gained++;
            }
        }
        state.claimed += gained;
        state.last = k;
        if (state.claimed === NB * NB) state.over = true;
        else if (!gained) state.turn = 3 - seat;
        return true;
    }

    function effectiveDumb() {
        if (dumbBot) return 1;
        const base = levelDef ? Number(levelDef.aiDumb) : 0.2;
        return clamp(base, 0, 1);
    }

    function pickMove(dumbRate) {
        const free = freeKeys();
        if (!free.length) return null;
        if (Math.random() < dumbRate) return free[(Math.random() * free.length) | 0];
        let best = null, bg = 0;
        for (const k of free) { const g = gainOf(k); if (g > bg) { bg = g; best = k; } }
        if (best) return best;
        const safe = free.filter((k) => !givesThird(k));
        const pool = safe.length ? safe : free;
        return pool[(Math.random() * pool.length) | 0];
    }

    function ensureCursor() {
        if (!state || !state.edges[cursor]) return;
        const free = freeKeys();
        if (!free.length) return;
        const m = mid(cursor);
        let best = free[0], bd = Infinity;
        for (const k of free) { const p = mid(k); const d = (p.x - m.x) ** 2 + (p.y - m.y) ** 2; if (d < bd) { bd = d; best = k; } }
        cursor = best;
    }

    function render() {
        if (destroyed) return;
        const st = state, me = mySeat(), opp = oppSeat(), canAct = canPlay();
        KEYS.forEach((k) => {
            const el = lineEls[k]; if (!el) return;
            const o = st ? st.edges[k] : 0;
            if (o) { el.setAttribute("stroke", COL[o]); el.setAttribute("opacity", "1"); }
            else if (canAct && k === hoverKey) { el.setAttribute("stroke", COL[me]); el.setAttribute("opacity", ".4"); }
            else el.setAttribute("opacity", "0");
            const hit = hitEls[k];
            if (hit) {
                hit.style.pointerEvents = o ? "none" : "stroke";
                hit.style.cursor = canAct && !o ? "pointer" : "default";
            }
        });
        for (let i = 0; i < NB * NB; i++) {
            const o = st ? st.boxes[i] : 0;
            const bEl = boxEls[i], cEl = countEls[i];
            if (bEl) { bEl.setAttribute("fill", o ? COL[o] : "#fff"); bEl.setAttribute("fill-opacity", o ? ".16" : "0"); }
            if (cEl) {
                const r = (i / NB) | 0, c = i % NB;
                const n = st && !o ? sideCount(r, c) : 0;
                cEl.textContent = String(n);
                cEl.setAttribute("opacity", showCounts && st && !o && !st.over ? "1" : "0");
            }
        }
        if (cursorEl) {
            if (canAct && st && !st.edges[cursor]) {
                const { x1, y1, x2, y2 } = ends(cursor);
                cursorEl.setAttribute("x1", x1); cursorEl.setAttribute("y1", y1);
                cursorEl.setAttribute("x2", x2); cursorEl.setAttribute("y2", y2);
                cursorEl.setAttribute("stroke", COL[me]);
                cursorEl.setAttribute("opacity", ".55");
                cursorEl.classList.toggle("dab-pulse", hintKey === cursor);
            } else cursorEl.setAttribute("opacity", "0");
        }

        const you = st ? st.scores[me - 1] : 0, them = st ? st.scores[opp - 1] : 0;
        const win = meetsObjective(levelDef, st, me);
        const outcome = !st ? "Ready" : (!st.over ? "In progress" : (win ? "Level Clear!" : (you === them ? "Draw" : "You lose")));
        hudYou.textContent = you; hudOpp.textContent = them;
        hudLeft.textContent = st ? NB * NB - st.claimed : NB * NB;
        youDot.style.background = COL[me]; oppDot.style.background = COL[opp];
        oppName.textContent = online ? "Rival" : "Bot";
        modeEl.textContent = online ? "Room" : (currentLevel > MAX_PREDEF ? "Endless" : "Campaign");
        turnEl.textContent = st ? (st.turn === me ? "You" : online ? "Rival" : "Bot") : "-";
        if (levelEl) levelEl.textContent = String(currentLevel);
        if (levelTotalEl) levelTotalEl.textContent = currentLevel > MAX_PREDEF ? " / ∞" : " / 100";
        if (objectiveEl) objectiveEl.textContent = online ? "Win the round" : objectiveText(levelDef);

        let msg, pulse = false;
        if (!st) msg = online ? "Waiting for host." : "Ready";
        else if (paused) msg = "Paused";
        else if (helpOpen) msg = "How to play";
        else if (cheatOpen) msg = "Cheats";
        else if (st.over) msg = online ? (you > them ? "You win" : you < them ? "Rival wins" : "Draw") : (win ? "Level clear!" : (you === them ? "Draw - try again" : "Objective failed - try again"));
        else if (canAct) msg = "Your turn";
        else { msg = online ? "Rival's turn" : "Bot thinking."; pulse = true; }
        if (flashMsg && !paused && !helpOpen) msg = flashMsg;
        statusEl.textContent = msg;
        turnDot.style.background = st && !st.over ? COL[st.turn] : "#94a3b8";
        turnDot.classList.toggle("dab-pulse", pulse);

        if (st && st.over) {
            const onlineOutcome = you > them ? "You win" : you < them ? "Rival wins" : "Draw";
            resultTitle.textContent = online ? onlineOutcome : outcome;
            resultScore.textContent = `${you} - ${them}`;
            if (resultObj) resultObj.textContent = online ? "" : `Objective: ${objectiveText(levelDef)}${win ? " ✓" : ""}`;
        } else {
            if (resultObj) resultObj.textContent = "";
        }

        // show next button only when solo and cleared
        if (nextBtn) {
            const showNext = !online && st && st.over && win;
            nextBtn.disabled = !showNext;
            nextBtn.style.opacity = showNext ? "1" : ".5";
        }

        syncUI();
        if (cheatBtns.hint) cheatBtns.hint.disabled = !myTurn();
        if (cheatBtns.claim) cheatBtns.claim.disabled = !myTurn();
        if (cheatBtns.undo) cheatBtns.undo.disabled = !history.length;
        if (cheatBtns.skip) cheatBtns.skip.disabled = !(st && !st.over && st.turn === 2);
        if (cheatBtns.dumb) { cheatBtns.dumb.setAttribute("aria-pressed", String(dumbBot)); cheatBtns.dumb.classList.toggle("on", dumbBot); const em = cheatBtns.dumb.querySelector("em"); if (em) em.textContent = dumbBot ? "ON" : "OFF"; }
        if (cheatBtns.counts) { cheatBtns.counts.setAttribute("aria-pressed", String(showCounts)); cheatBtns.counts.classList.toggle("on", showCounts); const em = cheatBtns.counts.querySelector("em"); if (em) em.textContent = showCounts ? "ON" : "OFF"; }
        if (padOk) padOk.disabled = !canAct;

        scheduleAI();
    }

    function flash(msg) { flashMsg = msg; later("flash", () => { flashMsg = ""; render(); }, 1600); }
    /* ---------- overlays + pause ---------- */
    function syncUI() {
        ov.result.hidden = !(state && state.over) || cheatOpen || helpOpen || paused;
        ov.cheat.hidden = !cheatOpen || helpOpen;
        ov.pause.hidden = !paused || helpOpen;
        ov.help.hidden = !helpOpen;
        if (cheatsBtn) cheatsBtn.classList.toggle("on", cheatOpen);
        ui.setButton("pause", { label: paused ? "Resume" : "Pause" });
        if (pauseBtn) pauseBtn.setAttribute("title", paused ? "Resume (P)" : "Pause (P)");
    }

    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatOpen = false;
        render();
        root.focus?.({ preventScroll: true });
    }

    function toggleCheats(on) {
        if (online) return;
        cheatOpen = typeof on === "boolean" ? on : !cheatOpen;
        if (cheatOpen) helpOpen = false;
        render();
        root.focus?.({ preventScroll: true });
    }

    function togglePause(on) {
        if (online) return;
        const next = typeof on === "boolean" ? on : !paused;
        if (next === paused) return;
        paused = next;
        if (paused) {
            if (cheatsBtn) cheatsBtn.classList.remove("on");
            cheatOpen = false;
            pauseStart = Date.now();
            pauseTimers();
        } else {
            if (pauseStart) pauseOffset += Date.now() - pauseStart;
            pauseStart = 0;
            resumeTimers();
        }
        render();
        root.focus?.({ preventScroll: true });
    }

    function loadLevel(levelNum, opts = {}) {
        helpOpen = false;
        cheatOpen = false;
        if (paused) togglePause(false);
        clearTimers();
        history = []; hintKey = null; hoverKey = null; levelClear = false;
        currentLevel = clamp(Number(levelNum) || 1, 1, 9999);
        levelDef = online ? { id: 0, name: "Room", size: 4, aiDumb: 0.2, turn: "r", objective: { type: "win" }, preEdges: [], preBoxes: [] } : getLevelDef(currentLevel);

        const nextSize = clamp(Number(levelDef.size) || 4, 3, 6);
        if (nextSize !== NB || KEYS.length === 0 || !svg || !svg.firstChild) {
            NB = nextSize;
            // adjust gap/pad for readability across sizes
            if (NB <= 3) { GAP = 84; PAD = 42; }
            else if (NB === 4) { GAP = 72; PAD = 36; }
            else if (NB === 5) { GAP = 58; PAD = 30; }
            else { GAP = 48; PAD = 26; }
            rebuildKeys();
            buildBoardSvg();
        }
        cursor = KEYS[0];
        state = freshStateFromLevel(levelDef);
        ensureCursor();
        const me = mySeat();
        const who = state.turn === me ? "you start" : (online ? "rival starts" : "bot starts");
        flash(online ? `You play ${NAME[me]} · ${who}` : `Level ${currentLevel}: ${levelDef.name} · ${who}`);
        publish();
    }

    function restartRound() {
        if (online) {
            submitAction({ type: "restart" });
            return;
        }
        loadLevel(currentLevel);
    }

    function nextLevel() {
        if (online) return;
        const target = currentLevel + 1;
        if (state && state.over && meetsObjective(levelDef, state, mySeat())) {
            loadLevel(target);
        } else if (campaign.unlocked >= target) {
            loadLevel(target);
        } else {
            flash("Clear this level first");
            render();
        }
    }

    function onLevelCleared() {
        if (online || !state || !levelDef) return;
        const me = mySeat();
        if (!state.over || !meetsObjective(levelDef, state, me)) return;
        if (levelClear) return;
        levelClear = true;
        const cleared = currentLevel;
        if (campaign.completed < cleared) campaign.completed = cleared;
        if (campaign.bestLevel < cleared) campaign.bestLevel = cleared;
        if (campaign.unlocked < cleared + 1) campaign.unlocked = cleared + 1;
        campaign.schema = CAMPAIGN_SCHEMA;
        saveCampaign(campaign);
        flash(cleared >= MAX_PREDEF ? `Level ${cleared} clear! Endless unlocked.` : `Level ${cleared} clear!`);
    }

    /* ---------- sync (host-authoritative when online) ---------- */
    function publish() {
        ensureCursor();
        render();
        if (!online) onLevelCleared();
        if (online && room.isHost) room.publishState(state).catch(console.warn);
    }

    function applyAction(action, seat) {
        if (destroyed || !action || !state) return;
        if (action.type === "restart") {
            if (online) {
                // online: fresh random round (keep original behavior)
                clearTimers();
                history = []; hintKey = null; hoverKey = null;
                state = freshStateFromLevel({ size: NB, turn: "r", preEdges: [], preBoxes: [] });
                cursor = KEYS[0];
                const me = mySeat();
                flash(`You play ${NAME[me]} · ${state.turn === me ? "you start" : "rival starts"}`);
                publish();
            } else {
                loadLevel(currentLevel);
            }
            return;
        }
        if (action.type !== "edge") return;
        const k = action.key;
        if (typeof k !== "string" || !(k in state.edges)) return;
        if (state.over || state.turn !== seat) return;
        if (playEdge(k, seat)) publish();
    }

    function submitAction(action) {
        if (online && !room.isHost) { room.sendAction(action).catch(console.warn); return; }
        applyAction(action, mySeat());
    }
    /* ---------- bot (AI mode only) ---------- */
    function scheduleAI() {
        if (online || destroyed || paused || helpOpen || cheatOpen || !state || state.over || state.turn !== 2) return;
        if (timers.has("ai") || deferredTimers.some((t) => t.key === "ai")) return;
        const delay = dumbBot ? 320 : (effectiveDumb() > 0.5 ? 380 : 560);
        later("ai", () => { aiMove(); }, delay);
    }
    function aiMove() {
        if (destroyed || paused || helpOpen || cheatOpen || !state || state.over || state.turn !== 2) return;
        const k = pickMove(effectiveDumb());
        if (!k) { state.over = true; publish(); return; }
        playEdge(k, 2);
        publish();
    }

    /* ---------- cheats (AI mode only) ---------- */
    const pushHistory = () => { history.push(JSON.stringify(state)); if (history.length > 120) history.shift(); };
    function cheat(id) {
        if (online || !state || paused || helpOpen) return;
        if (id === "hint" || id === "claim" || id === "undo" || id === "skip") cheatOpen = false;
        if (id === "hint") {
            if (!myTurn()) return;
            const k = pickMove(0);
            if (k) { hintKey = k; cursor = k; flash("Best move highlighted"); }
            render(); return;
        }
        if (id === "claim") {
            if (!myTurn()) return;
            if (!freeKeys().some((f) => gainOf(f) > 0)) { flash("No open boxes"); render(); return; }
            pushHistory();
            const before = state.claimed;
            while (!state.over) {
                const k = freeKeys().find((f) => gainOf(f) > 0);
                if (!k) break;
                playEdge(k, 1);
            }
            flash(`Auto-claimed ${state.claimed - before} box(es)`);
            publish(); return;
        }
        if (id === "undo") {
            if (!history.length) return;
            clearTimers();
            state = JSON.parse(history.pop());
            hintKey = null;
            flash("Move undone");
            publish(); return;
        }
        if (id === "skip") {
            if (state.over || state.turn !== 2) return;
            pushHistory();
            clearTimers();
            state.turn = 1;
            flash("Bot turn skipped");
            publish(); return;
        }
        if (id === "dumb") { dumbBot = !dumbBot; flash(dumbBot ? "Bot: random moves" : "Bot: level AI"); render(); return; }
        if (id === "counts") { showCounts = !showCounts; render(); return; }
    }

    /* ---------- input: mouse / keyboard / virtual pad ---------- */
    function moveCursor(dir) {
        if (!state || paused || helpOpen || cheatOpen) return;
        const vec = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[dir];
        const m = mid(cursor);
        const scan = (pool) => {
            let best = null, bs = Infinity;
            for (const k of pool) {
                if (k === cursor) continue;
                const p = mid(k);
                const ddx = p.x - m.x, ddy = p.y - m.y;
                const along = ddx * vec[0] + ddy * vec[1];
                if (along <= 0) continue;
                const perp = Math.abs(ddx * vec[1] - ddy * vec[0]);
                const score = along + perp * 2.5;
                if (score < bs) { bs = score; best = k; }
            }
            return best;
        };
        const best = scan(freeKeys()) || scan(KEYS);
        if (best) { cursor = best; hintKey = null; render(); }
    }

    function humanPlay(k) {
        if (!canPlay() || !state.edges.hasOwnProperty(k) || state.edges[k]) return;
        if (!online) pushHistory();
        hintKey = null; hoverKey = null;
        submitAction({ type: "edge", key: k });
    }
    const placeCursor = () => humanPlay(cursor);

    function handleClick(event) {
        const t = event.target;
        if (!t || !t.closest) return;
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-cheats]")) { toggleCheats(); return; }
        if (t.closest("[data-cheats-close]")) { toggleCheats(false); return; }
        if (t.closest("[data-pause]")) { togglePause(); return; }
        if (t.closest("[data-resume]")) { togglePause(false); return; }
        if (t.closest("[data-restart]")) { restartRound(); return; }
        if (t.closest("[data-next]")) { nextLevel(); return; }
        if (t.closest("[data-hint]")) { cheat("hint"); return; }
        const ch = t.closest("[data-cheat]");
        if (ch) { cheat(ch.getAttribute("data-cheat")); return; }
        const pad = t.closest("[data-pad]");
        if (pad) { const d = pad.getAttribute("data-pad"); if (d === "ok") placeCursor(); else moveCursor(d); return; }
        const hit = t.closest("[data-hit]");
        if (hit) humanPlay(hit.getAttribute("data-hit"));
    }
    function handleOver(e) {
        const h = e.target.closest?.("[data-hit]");
        if (h) { hoverKey = h.getAttribute("data-hit"); render(); }
    }
    function handleOut(e) {
        const h = e.target.closest?.("[data-hit]");
        if (h && hoverKey === h.getAttribute("data-hit")) { hoverKey = null; render(); }
    }
    function handleKey(e) {
        if (destroyed || !root.isConnected || e.ctrlKey || e.metaKey || e.altKey) return;
        const tag = e.target?.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || e.target?.isContentEditable) return;
        const code = e.code || "";
        const k = e.key, low = k.toLowerCase();
        if (code === "KeyH" || k === "?") { if (!e.repeat) toggleHelp(); e.preventDefault(); return; }
        if (code === "KeyC") { if (!e.repeat && !online) toggleCheats(); e.preventDefault(); return; }
        if (code === "KeyP") { if (!e.repeat && !online && !helpOpen && !cheatOpen) togglePause(); e.preventDefault(); return; }
        if (k === "Escape") {
            if (helpOpen) toggleHelp(false);
            else if (cheatOpen) toggleCheats(false);
            else if (paused) togglePause(false);
            e.preventDefault(); return;
        }
        if (code === "KeyR") { if (!e.repeat) restartRound(); e.preventDefault(); return; }
        if (code === "KeyN") { if (!e.repeat && !online) nextLevel(); e.preventDefault(); return; }
        if (tag === "BUTTON") return;
        if (helpOpen || cheatOpen || paused) { e.preventDefault(); return; }
        const dir = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right", w: "up", s: "down", a: "left", d: "right" }[k] ||
            { w: "up", s: "down", a: "left", d: "right" }[low];
        if (dir) { moveCursor(dir); e.preventDefault(); return; }
        if (k === "Enter" || k === " ") { placeCursor(); e.preventDefault(); return; }
        if (code === "KeyU") { cheat("undo"); e.preventDefault(); }
    }
    /* ---------- boot ---------- */
    root.addEventListener("click", handleClick);
    root.addEventListener("pointerover", handleOver);
    root.addEventListener("pointerout", handleOut);
    document.addEventListener("keydown", handleKey);

    if (online) {
        room.onRoom((nextRoom) => { if (destroyed) return; roomData = nextRoom; render(); });
        if (room.isHost) {
            loadLevel(1); // host owns canonical state; random swap + starter
            room.onAction((action) => { if (!destroyed) applyAction(action, 3 - hostSeat()); });
        } else {
            // guest waits for host state; still build a board
            loadLevel(1);
            state = null;
            render();
            room.onState((nextState) => {
                if (destroyed || !nextState) return;
                // If host sends a different board size in future, we keep 4x4 (current online contract).
                state = normalize(nextState);
                ensureCursor();
                render();
            });
        }
    } else {
        loadLevel(currentLevel);
    }

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"dots-and-boxes"));
            destroyed = true;
            clearTimers();
            root.removeEventListener("click", handleClick);
            root.removeEventListener("pointerover", handleOver);
            root.removeEventListener("pointerout", handleOut);
            document.removeEventListener("keydown", handleKey);
            root.replaceChildren();
        },
    };
}

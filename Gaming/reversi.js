/* ==== GAME: reversi.js ==== */

/* =============================================================
REVERSI (OTHELLO) — ESM / mount() template
Campaign: 100 handcrafted levels (curated setups/positions/objectives)
+ endless 101+ generator. Black (you) vs white (AI). Standard
8-direction flips, legal-move rings, auto pass, game ends
when neither side can move. AI = greedy weight matrix (corners
best, X-squares worst) + flips, 600ms think delay; Easy =
random legal move. Inline SVG, CSS flip animation. No canvas,
no emoji, no external assets.

Layout: single HUD bar + fill-height board + internal help,
cheat, pause and result overlays. Engine rules unchanged.
============================================================= */

import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- reversi (.rv-) ---- */
.game-app[data-rv].game-fill{display:flex;flex-direction:column;gap:10px;width:100%;max-width:620px;margin:0 auto;min-height:0}
.game-app[data-rv] > .rv-panel[data-board]{position:relative;display:flex;align-items:center;justify-content:center;flex:1 1 auto;min-width:0;min-height:min(60vh,480px);width:100%;padding:60px 8px 8px;border:1px solid var(--gui-line);border-radius:14px;background:var(--gui-surface-soft);overflow:hidden}
.rv .rv-wrap{position:relative;display:flex;align-items:center;justify-content:center;width:100%;height:100%;min-width:0;min-height:0}
.rv .rv-svg{display:block;width:auto;height:100%;max-width:100%;max-height:100%;aspect-ratio:1/1;touch-action:manipulation;user-select:none;-webkit-user-select:none}
.rv .rv-cell{cursor:pointer}
.rv .rv-cell.rv-play{cursor:pointer}
.rv .rv-disc{stroke-width:2}
.rv .rv-disc.rv-b{fill:#0d1526;stroke:#33415e}
.rv .rv-disc.rv-w{fill:#f4f6fb;stroke:#b9c2d4}
.rv .rv-ring{fill:none;stroke:rgba(255,255,255,.9);stroke-width:4;pointer-events:none}
.rv .rv-hint{fill:#facc15;opacity:.95;pointer-events:none}
.rv .rv-cursor{fill:none;stroke:#fde047;stroke-width:3;rx:6;ry:6}
.rv .rv-marker{fill:#facc15}
.rv .rv-toast{position:absolute;left:50%;bottom:12px;transform:translateX(-50%);padding:7px 12px;border-radius:999px;background:rgba(13,21,38,.82);color:#fff;font:600 12px/1.2 system-ui,sans-serif;opacity:0;pointer-events:none;transition:opacity .18s ease;white-space:nowrap;z-index:2}
.rv .rv-toast.rv-on{opacity:1}
.rv .rv-think{opacity:.75}
.rv .rv-win{color:var(--gui-green,#16a34a)}
.rv .rv-lose{color:var(--gui-red,#dc2626)}
.rv .rv-pop{animation:rv-pop .18s ease-out;transform-box:fill-box;transform-origin:center}
.rv .rv-flip{animation:rv-flip .3s ease;transform-box:fill-box;transform-origin:center}
@keyframes rv-pop{0%{transform:scale(.35);opacity:.4}100%{transform:scale(1);opacity:1}}
@keyframes rv-flip{0%{transform:scaleX(1)}50%{transform:scaleX(.08)}100%{transform:scaleX(1)}}
@media (max-width:640px){
  .game-app[data-rv].game-fill{gap:8px;max-width:100%}
  .game-app[data-rv] > .rv-panel[data-board]{padding:76px 4px 4px;border-radius:10px;min-height:min(56vh,420px)}
  .rv .rv-toast{font-size:11px;bottom:8px}
}
`;

export const META = {
    id: "reversi",
    name: "Reversi",
    category: "board",
    catLabel: "Board",
    desc: "Flip AI discs by trapping them between yours. Clear 100 campaign levels, then endless 101+.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" aria-hidden="true"><rect x="5" y="5" width="38" height="38" rx="6" fill="#2f7d4f"/><circle cx="17" cy="17" r="6.5" fill="#f4f6fb"/><circle cx="31" cy="17" r="6.5" fill="#0d1526"/><circle cx="17" cy="31" r="6.5" fill="#0d1526"/><circle cx="31" cy="31" r="6.5" fill="#f4f6fb"/></svg>',
    bg: ["#bbf7d0", "#4ade80"],
};

/* ---------- campaign data (100 handcrafted) ---------- */
const CAMPAIGN_SCHEMA = 2;
const PROGRESS_KEY = "reversiCampaignV2";
const MAX_LEVEL = 100;

const LEVELS = [
  // 1-10: Standard start, Easy AI, learn to win
  { id: 1,  name: "First Flip",      board: null, turn: 1, ai: "easy",   objective: { type: "win" } },
  { id: 2,  name: "Corner Curious",  board: null, turn: 1, ai: "easy",   objective: { type: "win" } },
  { id: 3,  name: "Edge Steps",      board: null, turn: 1, ai: "easy",   objective: { type: "win" } },
  { id: 4,  name: "Safe Moves",      board: null, turn: 1, ai: "easy",   objective: { type: "win" } },
  { id: 5,  name: "Build Up",        board: null, turn: 1, ai: "easy",   objective: { type: "win" } },
  { id: 6,  name: "Steady Hands",    board: null, turn: 1, ai: "easy",   objective: { type: "win" } },
  { id: 7,  name: "Hold Center",     board: null, turn: 1, ai: "easy",   objective: { type: "win" } },
  { id: 8,  name: "Quiet Push",      board: null, turn: 1, ai: "easy",   objective: { type: "win" } },
  { id: 9,  name: "Clean Finish",    board: null, turn: 1, ai: "easy",   objective: { type: "win" } },
  { id: 10, name: "Easy Mastery",    board: null, turn: 1, ai: "easy",   objective: { type: "win" } },
  // 11-20: Easy AI, win by margin
  { id: 11, name: "Small Lead",      board: null, turn: 1, ai: "easy",   objective: { type: "winBy", margin: 4 } },
  { id: 12, name: "Growing Lead",    board: null, turn: 1, ai: "easy",   objective: { type: "winBy", margin: 4 } },
  { id: 13, name: "Comfort Gap",     board: null, turn: 1, ai: "easy",   objective: { type: "winBy", margin: 6 } },
  { id: 14, name: "Confident Win",   board: null, turn: 1, ai: "easy",   objective: { type: "winBy", margin: 6 } },
  { id: 15, name: "Wide Margin",     board: null, turn: 1, ai: "easy",   objective: { type: "winBy", margin: 8 } },
  { id: 16, name: "Big Swing",       board: null, turn: 1, ai: "easy",   objective: { type: "winBy", margin: 8 } },
  { id: 17, name: "Disc Tide",       board: null, turn: 1, ai: "easy",   objective: { type: "winBy", margin: 10 } },
  { id: 18, name: "Board Control",   board: null, turn: 1, ai: "easy",   objective: { type: "winBy", margin: 10 } },
  { id: 19, name: "Strong Finish",   board: null, turn: 1, ai: "easy",   objective: { type: "winBy", margin: 12 } },
  { id: 20, name: "Easy Champion",   board: null, turn: 1, ai: "easy",   objective: { type: "winBy", margin: 12 } },
  // 21-30: Greedy AI, just win then small margin
  { id: 21, name: "Greedy Rival",    board: null, turn: 1, ai: "greedy", objective: { type: "win" } },
  { id: 22, name: "Sharp Reply",     board: null, turn: 1, ai: "greedy", objective: { type: "win" } },
  { id: 23, name: "Corner Fight",    board: null, turn: 1, ai: "greedy", objective: { type: "win" } },
  { id: 24, name: "Mind the X",      board: null, turn: 1, ai: "greedy", objective: { type: "win" } },
  { id: 25, name: "Greedy Test",     board: null, turn: 1, ai: "greedy", objective: { type: "win" } },
  { id: 26, name: "Narrow Edge",     board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 2 } },
  { id: 27, name: "Hold Lead",       board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 2 } },
  { id: 28, name: "Measured Win",    board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 4 } },
  { id: 29, name: "Solid Gap",       board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 4 } },
  { id: 30, name: "Firm Control",    board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 4 } },
  // 31-40: Greedy AI, bigger margin
  { id: 31, name: "Push Ahead",      board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 6 } },
  { id: 32, name: "No Mercy",        board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 6 } },
  { id: 33, name: "Disc Harvest",    board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 8 } },
  { id: 34, name: "Corner King",     board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 8 } },
  { id: 35, name: "Board Sweep",     board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 10 } },
  { id: 36, name: "Dominant",        board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 10 } },
  { id: 37, name: "Total Control",   board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 12 } },
  { id: 38, name: "Crushing",        board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 12 } },
  { id: 39, name: "Masterclass",     board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 14 } },
  { id: 40, name: "Greedy Champion", board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 16 } },
  // 41-60: Curated midgame positions (handcrafted setups)
  { id: 41, name: "Opening Cross", board: ["........","........","..WBBB..","...WB...","...BW...","........","........","........"], turn: 2, ai: "greedy", objective: { type: "win" } },
  { id: 42, name: "Early Edge",    board: ["........","........","........","...WBB..","..WWBW..","..BBB...","........","........"], turn: 2, ai: "greedy", objective: { type: "win" } },
  { id: 43, name: "North Wall",    board: ["........","...W....","..WW....","..WWB...","..WWW...","........","........","........"], turn: 2, ai: "greedy", objective: { type: "win" } },
  { id: 44, name: "West Side",     board: ["........","........","..WWW...","..BBW...","..BBW...","..B.....","........","........"], turn: 1, ai: "greedy", objective: { type: "winBy", margin: 2 } },
  { id: 45, name: "East Lane",     board: ["........","........",".....B..","...WBB..","...WBB..","...WWW..","........","........"], turn: 1, ai: "greedy", objective: { type: "winBy", margin: 2 } },
  { id: 46, name: "Center Hold",   board: ["........","........","...BW...","...WBB..","..WWBW..","...BB...","........","........"], turn: 1, ai: "greedy", objective: { type: "winBy", margin: 2 } },
  { id: 47, name: "Cross Roads",   board: ["........","........","...BW...","..BBBB..","..WWWB..","....W...","........","........"], turn: 2, ai: "greedy", objective: { type: "winBy", margin: 4 } },
  { id: 48, name: "Wide Open",     board: ["........","..W..W..",".BBBWW..","..WWWW..","..WWW...","........","........","........"], turn: 1, ai: "greedy", objective: { type: "win" } },
  { id: 49, name: "Pocket Fight",  board: ["........","........","....W...","..BBBB..","...BWB..","....W...","........","........"], turn: 1, ai: "greedy", objective: { type: "winBy", margin: 6 } },
  { id: 50, name: "Open Ring",     board: ["........","...W....","..WWWB..","..BBBB..","...BBB..","...BW...","........","........"], turn: 1, ai: "greedy", objective: { type: "win" } },
  { id: 51, name: "Side Sweep",    board: ["........","....WB..","..WWWB..","..BBWW..","...BWW..","..BWWW..","........","........"], turn: 1, ai: "greedy", objective: { type: "winBy", margin: 4 } },
  { id: 52, name: "Clamp Down",    board: ["........",".....W..","..WWWW..","..WWWW..","..WBWW..","..B.B...","........","........"], turn: 1, ai: "greedy", objective: { type: "winBy", margin: 4 } },
  { id: 53, name: "Pressure Point",board: ["........",".....W..","..WB.W..","..WWBW..","..WBW...","..B.BW..","........","........"], turn: 2, ai: "greedy", objective: { type: "winBy", margin: 10 } },
  { id: 54, name: "Spiral Start",  board: ["........","....BW..","..BBBB..","..BWB.W.","..BWWBB.","...WWW..","........","........"], turn: 1, ai: "greedy", objective: { type: "winBy", margin: 10 } },
  { id: 55, name: "Late Push",     board: ["........",".W..BW..",".BWWWW..",".BBBBW..","..WBBW..","..B.B...","........","........"], turn: 2, ai: "greedy", objective: { type: "win" } },
  { id: 56, name: "Narrow Gate",   board: ["........","..BBB...","..BBBB..","..BBB...","..BBBB..","..BWWW..","........","........"], turn: 1, ai: "greedy", objective: { type: "winBy", margin: 4 } },
  { id: 57, name: "Counter Turn",  board: ["........","........","..WBBB..","..WWWW..","..WWW...","..WWWW..","..WWW...","........"], turn: 2, ai: "greedy", objective: { type: "winBy", margin: 6 } },
  { id: 58, name: "Edge Lock",     board: ["....W...","...WW...","..WBWB..",".WWWWB..","..WWWB..","...W.W..","........","........"], turn: 1, ai: "greedy", objective: { type: "winBy", margin: 6 } },
  { id: 59, name: "Hard Corner",   board: [".....B..","..B..B..","..BBWB..","..BWBB..","..WBBB..","...BW...","........","........"], turn: 2, ai: "greedy", objective: { type: "winBy", margin: 8 } },
  { id: 60, name: "Tough Trade",   board: ["........","........","..WWWB..","..BBBB..","...BWB..","..BWBB..","..WBBB..","........"], turn: 1, ai: "greedy", objective: { type: "winBy", margin: 8 } },
  // 61-70: Greedy, tough standard campaigns
  { id: 61, name: "Veteran",        board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 6 } },
  { id: 62, name: "Tactician",      board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 8 } },
  { id: 63, name: "Strategist",     board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 8 } },
  { id: 64, name: "Precision",      board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 10 } },
  { id: 65, name: "Calculated",     board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 10 } },
  { id: 66, name: "Iron Will",      board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 12 } },
  { id: 67, name: "Relentless",     board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 12 } },
  { id: 68, name: "No Mistakes",    board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 14 } },
  { id: 69, name: "Power Play",     board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 14 } },
  { id: 70, name: "The Wall",       board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 16 } },
  // 71-80: More curated positions
  { id: 71, name: "Thin Margin",   board: ["........","..BWWW..","..WBWW..",".B.WBW..",".WWWWW..","..BBBW..","........","........"], turn: 1, ai: "greedy", objective: { type: "winBy", margin: 12 } },
  { id: 72, name: "Minefield",     board: ["........",".WWWWW..",".BBBWW..","..BWBW..","..BWWW..","..BW.W..","........","........"], turn: 2, ai: "greedy", objective: { type: "winBy", margin: 8 } },
  { id: 73, name: "Storm Front",   board: ["........","..B.....","..B.....","..BWWW..","...WWW..","...W.W..","........","........"], turn: 1, ai: "greedy", objective: { type: "winBy", margin: 8 } },
  { id: 74, name: "Cold Edge",     board: ["........",".BBBBB..","..WWWBW.","..WBBWW.","..WWWWW.","..B.BW..","........","........"], turn: 1, ai: "greedy", objective: { type: "winBy", margin: 10 } },
  { id: 75, name: "Grand Push",    board: ["........","........","..WBBB..","..BBBBB.","..BWW.B.","..BBBWB.",".WWWWW..","........"], turn: 2, ai: "greedy", objective: { type: "winBy", margin: 4 } },
  { id: 76, name: "Grand Clash",   board: ["........","...WWWB.","..WWWWB.","...WBWB.","..WBWBB.","..BWWBB.","....W...","........"], turn: 1, ai: "greedy", objective: { type: "winBy", margin: 6 } },
  { id: 77, name: "Grand Lock",    board: ["........","..WWWB..","...BBWB.","...BW.B.","..WWBWB.","..W.W.W.","..WWWW..","........"], turn: 1, ai: "greedy", objective: { type: "winBy", margin: 8 } },
  { id: 78, name: "Grand Wave",    board: ["........","....WWB.","...W.WB.","..WWWWB.","...WB.B.","..WBB...","..BWWW..","........"], turn: 1, ai: "greedy", objective: { type: "winBy", margin: 8 } },
  { id: 79, name: "Grand Siege",   board: ["........","..BBBW..","..BBW...","...BB...","..BBWBW.","...W.WW.","..WWWWW.","........"], turn: 1, ai: "greedy", objective: { type: "winBy", margin: 10 } },
  { id: 80, name: "Grand Storm",   board: ["........",".BBBBB..","..WWWBW.","..WBB.W.","..WWBBW.","..BBBBB.","....BW..","........"], turn: 2, ai: "greedy", objective: { type: "winBy", margin: 10 } },
  // 81-90: Expert standard campaigns
  { id: 81, name: "Expert 1",       board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 10 } },
  { id: 82, name: "Expert 2",       board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 12 } },
  { id: 83, name: "Expert 3",       board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 12 } },
  { id: 84, name: "Expert 4",       board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 14 } },
  { id: 85, name: "Expert 5",       board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 14 } },
  { id: 86, name: "Expert 6",       board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 16 } },
  { id: 87, name: "Expert 7",       board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 16 } },
  { id: 88, name: "Expert 8",       board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 18 } },
  { id: 89, name: "Expert 9",       board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 18 } },
  { id: 90, name: "Expert 10",      board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 20 } },
  // 91-100: Master standard campaigns
  { id: 91, name: "Master 1",       board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 10 } },
  { id: 92, name: "Master 2",       board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 12 } },
  { id: 93, name: "Master 3",       board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 14 } },
  { id: 94, name: "Master 4",       board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 16 } },
  { id: 95, name: "Master 5",       board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 18 } },
  { id: 96, name: "Master 6",       board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 20 } },
  { id: 97, name: "Master 7",       board: null, turn: 1, ai: "greedy", objective: { type: "minDiscs", count: 40 } },
  { id: 98, name: "Master 8",       board: null, turn: 1, ai: "greedy", objective: { type: "minDiscs", count: 44 } },
  { id: 99, name: "Master 9",       board: null, turn: 1, ai: "greedy", objective: { type: "minDiscs", count: 48 } },
  { id: 100, name: "Grandmaster",   board: null, turn: 1, ai: "greedy", objective: { type: "minDiscs", count: 52 } },
];

function mulberry32(seed) {
  let t = seed >>> 0;
  return function () {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), t | 1);
    r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function parseBoardRows(rows) {
  if (!Array.isArray(rows) || rows.length !== 8) return null;
  const g = [];
  for (let r = 0; r < 8; r++) {
    const row = String(rows[r] || "");
    if (row.length !== 8) return null;
    const line = [];
    for (let c = 0; c < 8; c++) {
      const ch = row[c];
      line.push(ch === "B" ? 1 : ch === "W" ? 2 : 0);
    }
    g.push(line);
  }
  return g;
}

function cloneGrid(g) { return g.map((r) => r.slice()); }

function stdGrid() {
  const g = Array.from({ length: 8 }, () => Array(8).fill(0));
  g[3][3] = 2; g[4][4] = 2; g[3][4] = 1; g[4][3] = 1;
  return g;
}

function gridLegalMoves(g, p) {
  const DIRS = [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]];
  const out = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (g[r][c]) continue;
      let ok = false;
      for (const d of DIRS) {
        let rr = r + d[0], cc = c + d[1], line = 0;
        while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && g[rr][cc] === 3 - p) { line++; rr += d[0]; cc += d[1]; }
        if (line && rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && g[rr][cc] === p) { ok = true; break; }
      }
      if (ok) out.push({ r, c });
    }
  }
  return out;
}

function applyMoveSimple(g, r, c, p) {
  const DIRS = [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]];
  const n = cloneGrid(g);
  n[r][c] = p;
  for (const d of DIRS) {
    let rr = r + d[0], cc = c + d[1];
    const line = [];
    while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && n[rr][cc] === 3 - p) { line.push([rr, cc]); rr += d[0]; cc += d[1]; }
    if (line.length && rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && n[rr][cc] === p) {
      for (const [fr, fc] of line) n[fr][fc] = p;
    }
  }
  return n;
}

function gridToRows(g) {
  return g.map((r) => r.map((v) => (v === 1 ? "B" : v === 2 ? "W" : ".")).join(""));
}

function generateEndlessLevel(levelNum) {
  // Deterministic endless generator for 101+. Produces a curated-style setup:
  // play N random legal moves from start to create a midgame position, then
  // assign AI difficulty and objective based on level.
  const seed = (levelNum * 2654435761) >>> 0;
  const rnd = mulberry32(seed);
  let g = stdGrid();
  let p = 1;
  const movesToPlay = 6 + Math.floor(rnd() * 18); // 6..23 plies
  for (let i = 0; i < movesToPlay; i++) {
    let ms = gridLegalMoves(g, p);
    if (!ms.length) {
      p = 3 - p;
      ms = gridLegalMoves(g, p);
      if (!ms.length) break;
    }
    const pick = ms[Math.floor(rnd() * ms.length)];
    g = applyMoveSimple(g, pick.r, pick.c, p);
    p = 3 - p;
  }
  // Ensure position is not finished
  let bMoves = gridLegalMoves(g, 1);
  let wMoves = gridLegalMoves(g, 2);
  if (!bMoves.length && !wMoves.length) {
    g = stdGrid();
    p = 1;
    bMoves = gridLegalMoves(g, 1);
  }
  // Prefer player to move when possible
  let turn = 1;
  if (!bMoves.length && wMoves.length) turn = 2;
  else if (bMoves.length) turn = 1;
  else turn = 2;

  const tier = levelNum - 100;
  const ai = "greedy";
  let objective;
  if (tier % 5 === 0) objective = { type: "minDiscs", count: Math.min(44, 34 + Math.floor(tier / 10) * 2) };
  else if (tier % 3 === 0) objective = { type: "winBy", margin: Math.min(20, 6 + Math.floor(tier / 6) * 2) };
  else objective = { type: "win" };

  return {
    id: levelNum,
    name: "Endless " + levelNum,
    board: gridToRows(g),
    turn,
    ai,
    objective,
    endless: true,
  };
}

function getLevel(levelNum) {
  const n = Math.max(1, Math.floor(Number(levelNum) || 1));
  if (n <= MAX_LEVEL) return LEVELS[n - 1];
  return generateEndlessLevel(n);
}

function objectiveText(obj) {
  if (!obj) return "Win the game.";
  if (obj.type === "winBy") return "Win by " + (obj.margin || 2) + "+ discs.";
  if (obj.type === "minDiscs") return "Finish with " + (obj.count || 40) + "+ discs (and win).";
  return "Win the game.";
}

function objectiveMet(obj, b, w) {
  if (b <= w) return false; // must win
  if (!obj || obj.type === "win") return true;
  if (obj.type === "winBy") return (b - w) >= (obj.margin || 2);
  if (obj.type === "minDiscs") return b >= (obj.count || 40);
  return b > w;
}

function loadProgress() {
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    if (!raw) return { schema: CAMPAIGN_SCHEMA, maxUnlocked: 1, lastLevel: 1 };
    const data = JSON.parse(raw);
    if (!data || data.schema !== CAMPAIGN_SCHEMA) {
      return { schema: CAMPAIGN_SCHEMA, maxUnlocked: 1, lastLevel: 1 };
    }
    const maxUnlocked = Math.max(1, Math.floor(Number(data.maxUnlocked) || 1));
    const lastLevel = Math.max(1, Math.min(maxUnlocked, Math.floor(Number(data.lastLevel) || 1)));
    return { schema: CAMPAIGN_SCHEMA, maxUnlocked, lastLevel };
  } catch (_) {
    return { schema: CAMPAIGN_SCHEMA, maxUnlocked: 1, lastLevel: 1 };
  }
}

function saveProgress(progress) {
  try { localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress)); } catch (_) { /* storage blocked */ }
}

function resetLegacyProgress() {
  // Versioned key (reversiCampaignV2) ensures old random/progress state cannot leak.
  // Also clear any legacy keys if they existed in older builds.
  try {
    localStorage.removeItem("reversiProgress");
    localStorage.removeItem("reversiBest");
    localStorage.removeItem("reversiLevel");
  } catch (_) { /* ignore */ }
}


export function mount(root, context = {}) {
    ensureGameStyle(META.id, GAME_CSS);
    const { onExit = () => { } } = context;
    const $ = (s, r) => (r || root).querySelector(s);

    /* ---------- first-run internal help ---------- */
    const HELP_KEY = "reversiHelpSeen";
    let seenHelp = true;
    try { seenHelp = localStorage.getItem(HELP_KEY) === "1"; } catch (_) { seenHelp = true; }
    let helpOpen = !seenHelp;
    if (!seenHelp) {
        try { localStorage.setItem(HELP_KEY, "1"); } catch (_) { /* storage blocked */ }
    }

    resetLegacyProgress();
    let progress = loadProgress();

    /* ---------- shell (UI kit) ---------- */
    const ui = createGameShell(root, {
      prefix: "rv",
      boardClass: "rv-panel",
      category: context.category || META.category,
      hud: {
        hiddenChips: ["round", "score", "best"],
        values: { turn: "Your turn" },
      },
      info: [
        { raw: '<span class="gui-chip">LVL <b data-hud="level">1</b></span>' },
        { raw: '<span class="gui-chip">YOU <b data-hud="you">2</b></span>' },
        { raw: '<span class="gui-chip">AI <b data-hud="ai">2</b></span>' },
        { raw: '<span class="gui-chip gui-grow" data-hud="objective">Win the game.</span>' },
      ],
      controls: [
        { label: "AI: Greedy", attrs: ' data-act="diff" data-ui-action="diff" title="Toggle AI difficulty"' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          const wrap = mk("div", { class: "rv-wrap" }, board);
          const svg = mk("svg", { class: "rv-svg", viewBox: "0 0 464 464", preserveAspectRatio: "xMidYMid meet", role: "img", "aria-label": "Reversi board" }, wrap);
          mk("rect", { x: 4, y: 4, width: 456, height: 456, rx: 10, fill: "none", stroke: "#17472f", "stroke-width": 5 }, svg);
          for (const cls of ["rv-cells", "rv-rings", "rv-hints", "rv-discs"]) mk("g", { class: cls }, svg);
          mk("rect", { class: "rv-cursor", width: 56, height: 56, "pointer-events": "none", hidden: "" }, svg);
          mk("circle", { class: "rv-marker", r: 5, "pointer-events": "none", style: "display:none" }, svg);
          mk("div", { class: "rv-toast" }, wrap);
          return { svg };
        },
      },
      overlays: {
        over: {
          title: '<span data-el="ovTitle">Game over</span>',
          body: '<p data-el="ovReason"></p><p class="gui-sub" data-el="ovObj" style="margin-top:8px;opacity:.85"></p>',
          primary: "Play again", primaryAction: "restart",
        },
        pause: { title: "Paused", primary: "Resume", primaryAction: "resume" },
        cheat: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "cheat-close",
          toggles: [
            { key: "cheat", value: "auto", label: "Auto-play your moves" },
            { key: "cheat", value: "hint", label: "Reveal AI best reply" },
          ],
          cardActions: [
            { key: "act", value: "cheat-flip", label: "Flip a random AI disc" },
            { key: "act", value: "cheat-win", label: "Win instantly" },
          ],
        },
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Desktop", items: [
              "Click any ringed cell to place a black disc.",
              '<span class="gui-kbd">← ↑ → ↓</span> move the cursor, <span class="gui-kbd">Enter</span> place a disc.',
              '<span class="gui-kbd">H</span> help · <span class="gui-kbd">C</span> cheats · <span class="gui-kbd">P</span> pause · <span class="gui-kbd">R</span> restart',
            ] },
            { title: "Mobile", items: [
              "Tap a ringed cell; rings mark every legal move.",
              "Use the HUD buttons for Help, Cheats, Pause, Restart and Exit.",
            ] },
            { title: "Campaign", items: [
              "Levels 1-100 are handcrafted campaign setups (positions/objectives/AI).",
              "Level 101+ is endless: deterministic generated positions and objectives.",
              "Meet the level objective to unlock the next level.",
              "You play black and move first unless a setup states otherwise.",
              "A move flips every AI disc trapped in a straight line between your new disc and another of yours.",
              "If a side has no legal move its turn passes automatically.",
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
      },
    });
    const mk = ui.mk;

    /* ---------- element refs ---------- */
    const gCells = $(".rv-cells");
    const gRings = $(".rv-rings");
    const gHints = $(".rv-hints");
    const gDiscs = $(".rv-discs");
    const marker = $(".rv-marker");
    const cursorEl = $(".rv-cursor");
    const toastEl = $(".rv-toast");
    const hud = {
        level: $('[data-hud="level"]'),
        you: $('[data-hud="you"]'),
        ai: $('[data-hud="ai"]'),
        turn: $('[data-hud="turn"]'),
        objective: $('[data-hud="objective"]'),
    };
    const ov = {
        over: $('[data-ov="over"]'),
        pause: $('[data-ov="pause"]'),
        cheat: $('[data-ov="cheat"]'),
        help: $('[data-ov="help"]'),
    };
    const ovTitle = $('[data-el="ovTitle"]', ov.over);
    const ovReason = $('[data-el="ovReason"]', ov.over);
    const ovObj = $('[data-el="ovObj"]', ov.over);
    const diffBtn = $('[data-act="diff"]');
    const diffLabel = diffBtn.querySelector(".gui-btn-label");
    const pauseBtn = $("[data-pause]");
    const overCard = ov.over.querySelector(".gui-overlay-card");
    let nextBtn = overCard ? overCard.querySelector('[data-act="next"]') : null;
    if (overCard && !nextBtn) {
      nextBtn = document.createElement("button");
      nextBtn.className = "gui-btn gui-primary";
      nextBtn.type = "button";
      nextBtn.dataset.act = "next";
      nextBtn.dataset.uiAction = "next";
      nextBtn.textContent = "Next level";
      nextBtn.style.display = "none";
      const actions = overCard.querySelector(".gui-overlay-actions") || overCard;
      actions.insertBefore(nextBtn, actions.firstChild);
    }
    const restartBtn = overCard ? overCard.querySelector('[data-act="restart"]') : null;

    const N = 8,
        CELL = 56,
        PAD = 8;
    const cxOf = (c) => PAD + CELL * c + CELL / 2;
    const cyOf = (r) => PAD + CELL * r + CELL / 2;
    const DIRS = [
        [-1, -1],
        [-1, 0],
        [-1, 1],
        [0, -1],
        [0, 1],
        [1, -1],
        [1, 0],
        [1, 1],
    ];
    const WT = [
        [120, -20, 20, 5, 5, 20, -20, 120],
        [-20, -40, -5, -5, -5, -5, -40, -20],
        [20, -5, 15, 3, 3, 15, -5, 20],
        [5, -5, 3, 3, 3, 3, -5, 5],
        [5, -5, 3, 3, 3, 3, -5, 5],
        [20, -5, 15, 3, 3, 15, -5, 20],
        [-20, -40, -5, -5, -5, -5, -40, -20],
        [120, -20, 20, 5, 5, 20, -20, 120],
    ];

    /* ---------- state ---------- */
    let grid,
        discEls,
        cellEls,
        turn,
        over,
        started = true,
        active = true,
        alive = true;
    let diff = "greedy";
    let resultOpen = false;
    let cheatsOpen = false;
    let paused = false;
    let kb = false;
    let cursor = 3 * N + 3;
    const cheats = { auto: false, hint: false };
    let levelNum = Math.max(1, progress.lastLevel || 1);
    let levelDef = getLevel(levelNum);
    let lastResultWon = false;

    /* Pause-aware timers */
    let timerSeq = 0;
    const timers = new Map();
    let deferred = [];
    let frozen = false;
    let pauseStart = 0, pauseOffset = 0;
    const perfNow = () => performance.now() - pauseOffset;

    function clearLater(key) {
        const rec = timers.get(key);
        if (rec) { clearTimeout(rec.id); timers.delete(key); }
        deferred = deferred.filter((t) => t.key !== key);
    }
    function later(fn, ms, key) {
        if (key !== undefined) clearLater(key);
        const idKey = key === undefined ? ++timerSeq : key;
        if (frozen) { deferred.push({ key: idKey, fn, wait: Math.max(0, ms) }); return idKey; }
        const id = setTimeout(() => {
            timers.delete(idKey);
            if (alive && !frozen) fn();
        }, ms);
        timers.set(idKey, { id, due: Date.now() + ms, fn });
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
        const now = Date.now();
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
        for (const t of queue) later(t.fn, t.wait, t.key);
    }

    /* ---------- cells ---------- */
    cellEls = [];
    for (let r = 0; r < N; r++) {
        cellEls.push([]);
        for (let c = 0; c < N; c++) {
            const rc = mk(
                "rect",
                {
                    x: PAD + CELL * c,
                    y: PAD + CELL * r,
                    width: CELL,
                    height: CELL,
                    fill: (r + c) % 2 ? "#357f56" : "#3a8a5f",
                    class: "rv-cell",
                },
                gCells,
            );
            rc.addEventListener("pointerdown", () => humanPlay(r, c));
            cellEls[r].push(rc);
        }
    }

    /* ---------- rules (unchanged engine) ---------- */
    function flipsFor(r, c, p) {
        if (grid[r][c]) return null;
        let all = null;
        for (const d of DIRS) {
            let rr = r + d[0],
                cc = c + d[1];
            const line = [];
            while (
                rr >= 0 &&
                rr < N &&
                cc >= 0 &&
                cc < N &&
                grid[rr][cc] === 3 - p
            ) {
                line.push([rr, cc]);
                rr += d[0];
                cc += d[1];
            }
            if (
                line.length &&
                rr >= 0 &&
                rr < N &&
                cc >= 0 &&
                cc < N &&
                grid[rr][cc] === p
            ) {
                if (!all) all = [];
                all = all.concat(line);
            }
        }
        return all;
    }

    function legalMoves(p) {
        const out = [];
        for (let r = 0; r < N; r++)
            for (let c = 0; c < N; c++) {
                const f = flipsFor(r, c, p);
                if (f) out.push({ r, c, flips: f });
            }
        return out;
    }

    function counts() {
        let b = 0,
            w = 0;
        for (let r = 0; r < N; r++)
            for (let c = 0; c < N; c++) {
                if (grid[r][c] === 1) b++;
                else if (grid[r][c] === 2) w++;
            }
        return { b, w };
    }

    function bestMove(list) {
        let best = -Infinity, pick = list[0];
        for (const m of list) {
            const s = WT[m.r][m.c] * 3 + m.flips.length;
            if (s > best) { best = s; pick = m; }
        }
        return pick;
    }

    /* ---------- rendering ---------- */
    function syncDiscs(flips, pr, pc) {
        const fmap = new Map();
        if (flips)
            flips.forEach((f, i) => fmap.set(f[0] + "_" + f[1], i));
        for (let r = 0; r < N; r++)
            for (let c = 0; c < N; c++) {
                const v = grid[r][c];
                let el = discEls[r][c];
                if (!v) {
                    if (el) {
                        el.remove();
                        discEls[r][c] = null;
                    }
                    continue;
                }
                if (!el) {
                    el = mk(
                        "circle",
                        {
                            cx: cxOf(c),
                            cy: cyOf(r),
                            r: 23,
                            class: "rv-disc " + (v === 1 ? "rv-b" : "rv-w"),
                        },
                        gDiscs,
                    );
                    discEls[r][c] = el;
                    if (pr === r && pc === c) el.classList.add("rv-pop");
                    continue;
                }
                const idx = fmap.get(r + "_" + c);
                if (idx !== undefined) {
                    const to = v;
                    later(() => el.classList.add("rv-flip"), idx * 45);
                    later(
                        () => {
                            el.style.fill = to === 1 ? "#0d1526" : "#f4f6fb";
                            el.style.stroke = to === 1 ? "#33415e" : "#b9c2d4";
                        },
                        idx * 45 + 150,
                    );
                    later(
                        () => {
                            el.classList.remove("rv-flip");
                            el.setAttribute(
                                "class",
                                "rv-disc " + (to === 1 ? "rv-b" : "rv-w"),
                            );
                            el.style.fill = "";
                            el.style.stroke = "";
                        },
                        idx * 45 + 330,
                    );
                } else {
                    el.setAttribute(
                        "class",
                        "rv-disc " + (v === 1 ? "rv-b" : "rv-w"),
                    );
                }
            }
    }

    function renderRings() {
        gRings.innerHTML = "";
        const play = active && started && !over && turn === 1 && !frozen;
        for (let r = 0; r < N; r++)
            for (let c = 0; c < N; c++) {
                const legal = play && !!flipsFor(r, c, 1);
                cellEls[r][c].classList.toggle("rv-play", legal);
                if (legal)
                    mk(
                        "circle",
                        { cx: cxOf(c), cy: cyOf(r), r: 9, class: "rv-ring" },
                        gRings,
                    );
            }
        gHints.innerHTML = "";
        if (cheats.hint && play) {
            const ms = legalMoves(1);
            if (ms.length) {
                const m = bestMove(ms);
                mk(
                    "circle",
                    { cx: cxOf(m.c), cy: cyOf(m.r), r: 6, class: "rv-hint" },
                    gHints,
                );
            }
        }
        renderCursor();
    }

    function renderCursor() {
        cursorEl.hidden = !kb || frozen || over || turn !== 1;
        cursorEl.setAttribute("x", PAD + CELL * (cursor & 7));
        cursorEl.setAttribute("y", PAD + CELL * (cursor >> 3));
    }

    function setMarker(r, c) {
        marker.setAttribute("cx", cxOf(c));
        marker.setAttribute("cy", cyOf(r));
        marker.style.display = "";
    }

    function updateHud() {
        const n = counts();
        hud.you.textContent = n.b;
        hud.ai.textContent = n.w;
        hud.level.textContent = String(levelNum);
        hud.objective.textContent = objectiveText(levelDef.objective);
        hud.turn.classList.remove("rv-think");
        if (over) hud.turn.textContent = "Game over";
        else if (turn === 1) hud.turn.textContent = "Your turn";
        else {
            hud.turn.textContent = "AI thinking";
            hud.turn.classList.add("rv-think");
        }
        diffLabel.textContent = diff === "greedy" ? "Greedy" : "Easy";
    }

    function toast(msg) {
        toastEl.textContent = msg;
        toastEl.classList.add("rv-on");
        later(() => toastEl.classList.remove("rv-on"), 1600, "toast");
    }

    /* ---------- overlay / control wiring ---------- */
    function syncUI() {
        const freeze = helpOpen || cheatsOpen || paused;
        if (freeze && !frozen) freezeTimers();
        else if (!freeze && frozen) thawTimers();
        ov.over.hidden = !resultOpen || cheatsOpen || helpOpen || paused;
        ov.pause.hidden = !paused || cheatsOpen || helpOpen;
        ov.cheat.hidden = !cheatsOpen || helpOpen;
        ov.help.hidden = !helpOpen;
        ui.setButton("pause", { label: paused ? "Resume" : "Pause" });
        pauseBtn.setAttribute("title", paused ? "Resume (P)" : "Pause (P)");
        cheatsOpen && cheatsOpenUiSync();
        renderRings();
    }

    function cheatsOpenUiSync() {
        root.querySelectorAll("[data-cheat]").forEach((input) => {
            const on = Boolean(cheats[input.dataset.cheat]);
            input.classList.toggle("on", on);
            const em = input.querySelector("em");
            if (em) em.textContent = on ? "ON" : "OFF";
        });
    }

    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatsOpen = false;
        syncUI();
    }
    function toggleCheats(on) {
        if (!alive) return;
        cheatsOpen = typeof on === "boolean" ? on : !cheatsOpen;
        if (cheatsOpen) helpOpen = false;
        syncUI();
        cheatsOpenUiSync();
        if (cheatsOpen && cheats.auto) armAuto();
    }
    function togglePause(on) {
        if (!alive) return;
        const next = typeof on === "boolean" ? on : !paused;
        if (next === paused) return;
        paused = next;
        syncUI();
    }
    function toggleDiff() {
        diff = diff === "greedy" ? "easy" : "greedy";
        diffLabel.textContent = diff === "greedy" ? "Greedy" : "Easy";
        toast("AI difficulty: " + diffLabel.textContent + ".");
    }

    /* ---------- turn flow (unchanged engine) ---------- */
    function humanPlay(r, c) {
        if (!active || !started || over || turn !== 1 || frozen) return;
        const f = flipsFor(r, c, 1);
        if (!f) return;
        place(r, c, 1, f);
    }

    function place(r, c, p, flips) {
        grid[r][c] = p;
        for (const f of flips) grid[f[0]][f[1]] = p;
        syncDiscs(flips, r, c);
        setMarker(r, c);
        updateHud();
        advance(p);
    }

    function advance(p) {
        const o = 3 - p;
        const mo = legalMoves(o);
        if (mo.length) {
            turn = o;
            renderRings();
            updateHud();
            if (o === 2) later(aiMove, 600, "ai");
            else armAuto();
            return;
        }
        const mp = legalMoves(p);
        if (mp.length) {
            toast(
                o === 1
                    ? "You have no legal moves. Your turn passes."
                    : "The AI has no legal moves. It passes.",
            );
            turn = p;
            renderRings();
            updateHud();
            if (p === 2) later(aiMove, 1100, "ai");
            else armAuto();
            return;
        }
        endGame();
    }

    /* ---------- AI ---------- */
    function aiMove() {
        if (!active || over || turn !== 2 || frozen) return;
        const ms = legalMoves(2);
        if (!ms.length) return;
        let pick;
        if (diff === "easy") {
            pick = ms[Math.floor(Math.random() * ms.length)];
        } else {
            let best = -Infinity;
            for (const m of ms) {
                const s = WT[m.r][m.c] * 3 + m.flips.length;
                if (s > best) {
                    best = s;
                    pick = m;
                }
            }
        }
        place(pick.r, pick.c, 2, pick.flips);
    }

    function armAuto() {
        if (!cheats.auto || frozen || over || !active || turn !== 1) return;
        later(autoPlay, 420, "auto");
    }
    function autoPlay() {
        if (!alive || !active || over || turn !== 1 || frozen) return;
        const ms = legalMoves(1);
        if (!ms.length) return;
        const m = bestMove(ms);
        place(m.r, m.c, 1, m.flips);
    }

    function cheatFlip() {
        if (over) return;
        const whites = [];
        for (let r = 0; r < N; r++)
            for (let c = 0; c < N; c++)
                if (grid[r][c] === 2) whites.push([r, c]);
        if (!whites.length) { toast("No AI discs to flip."); return; }
        const [r, c] = whites[Math.floor(Math.random() * whites.length)];
        grid[r][c] = 1;
        syncDiscs(null, -1, -1);
        updateHud();
        renderRings();
        toast("One AI disc flipped to black.");
    }
    function cheatWin() {
        if (over) return;
        // Win the game strongly to satisfy objective
        for (let r = 0; r < N; r++)
            for (let c = 0; c < N; c++)
                if (grid[r][c] !== 1) grid[r][c] = 1;
        syncDiscs(null, -1, -1);
        updateHud();
        cheatsOpen = false;
        endGame();
        syncUI();
    }

    /* ---------- end ---------- */
    function endGame() {
        over = true;
        renderRings();
        updateHud();
        later(showOver, 750, "over");
    }

    function showOver() {
        if (!over || !alive) return;
        resultOpen = true;
        const n = counts();
        const final = "Final score: you " + n.b + " - " + n.w + " AI.";
        const met = objectiveMet(levelDef.objective, n.b, n.w);
        lastResultWon = met;
        ovTitle.classList.remove("mgp-win", "mgp-lose", "rv-win", "rv-lose");
        if (met) {
            ovTitle.textContent = "Level " + levelNum + " clear!";
            ovTitle.classList.add("mgp-win", "rv-win");
            ovReason.textContent = "Objective complete. " + final;
            if (levelNum >= progress.maxUnlocked) {
                progress.maxUnlocked = levelNum + 1;
            }
            progress.lastLevel = Math.max(1, levelNum + 1);
            progress.schema = CAMPAIGN_SCHEMA;
            saveProgress(progress);
        } else if (n.b > n.w) {
            ovTitle.textContent = "Win, but objective missed";
            ovTitle.classList.add("mgp-win", "rv-win");
            ovReason.textContent = "You won the game, but not the level objective. " + final;
        } else if (n.w > n.b) {
            ovTitle.textContent = "AI wins";
            ovTitle.classList.add("mgp-lose", "rv-lose");
            ovReason.textContent = "The AI holds the majority of discs. " + final;
        } else {
            ovTitle.textContent = "Draw";
            ovReason.textContent = "Discs are split evenly, 32 - 32. " + final;
        }
        ovObj.textContent = "Objective: " + objectiveText(levelDef.objective) + (levelNum > MAX_LEVEL ? " (Endless)" : " (Level " + levelNum + "/" + MAX_LEVEL + ")");
        if (nextBtn) {
            nextBtn.style.display = met ? "" : "none";
            nextBtn.textContent = levelNum >= MAX_LEVEL ? "Next endless level" : "Next level";
        }
        if (restartBtn) restartBtn.textContent = met ? "Replay level" : "Try again";
        syncUI();
    }

    /* ---------- round management ---------- */
    function loadLevelBoard(def) {
        const parsed = parseBoardRows(def.board);
        grid = parsed ? cloneGrid(parsed) : stdGrid();
        turn = def.turn === 2 ? 2 : 1;
        // sanity: ensure discs exist
        let hasB = false, hasW = false;
        for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) { if (grid[r][c] === 1) hasB = true; if (grid[r][c] === 2) hasW = true; }
        if (!hasB || !hasW) { grid = stdGrid(); turn = 1; }
        gDiscs.innerHTML = "";
        discEls = Array.from({ length: N }, () => new Array(N).fill(null));
        marker.style.display = "none";
        over = false;
        lastResultWon = false;
        syncDiscs(null, -1, -1);
        renderRings();
        updateHud();
        // Handle initial pass if needed
        const ms = legalMoves(turn);
        if (!ms.length) {
            const other = 3 - turn;
            const mo = legalMoves(other);
            if (!mo.length) {
                endGame();
                return;
            }
            toast((turn === 1 ? "You have" : "The AI has") + " no legal moves. Turn passes.");
            turn = other;
            renderRings();
            updateHud();
        }
        if (turn === 2) later(aiMove, 600, "ai");
        else armAuto();
    }

    function resetBoard() {
        loadLevelBoard(levelDef);
    }

    function setLevel(n) {
        levelNum = Math.max(1, Math.floor(Number(n) || 1));
        levelDef = getLevel(levelNum);
        diff = levelDef.ai === "easy" ? "easy" : "greedy";
        diffLabel.textContent = diff === "greedy" ? "Greedy" : "Easy";
        progress.lastLevel = levelNum;
        progress.schema = CAMPAIGN_SCHEMA;
        saveProgress(progress);
    }

    function newGame() {
        clearTimers();
        frozen = false;
        pauseStart = 0;
        helpOpen = false;
        cheatsOpen = false;
        paused = false;
        resultOpen = false;
        started = true;
        active = true;
        resetBoard();
        syncUI();
        cheatsOpenUiSync();
        root.focus({ preventScroll: true });
    }

    function loadAndStart(n) {
        setLevel(n);
        newGame();
    }

    function nextLevel() {
        if (!alive) return;
        const next = Math.max(1, levelNum + 1);
        loadAndStart(next);
    }

    function handleClick(event) {
        const t = event.target;
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-help]")) { toggleHelp(); root.focus({ preventScroll: true }); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); root.focus({ preventScroll: true }); return; }
        if (t.closest("[data-cheats]")) { toggleCheats(); root.focus({ preventScroll: true }); return; }
        if (t.closest("[data-cheat-close]")) { toggleCheats(false); root.focus({ preventScroll: true }); return; }
        const cheatToggle = t.closest("[data-cheat]");
        if (cheatToggle) {
            const k = cheatToggle.dataset.cheat;
            if (k in cheats) {
                cheats[k] = !cheats[k];
                if (k === "hint") renderRings();
                if (k === "auto" && cheats[k]) armAuto();
                cheatsOpenUiSync();
            }
            return;
        }
        if (t.closest("[data-pause]")) { togglePause(); root.focus({ preventScroll: true }); return; }
        if (t.closest("[data-resume]")) { togglePause(false); root.focus({ preventScroll: true }); return; }
        if (t.closest("[data-next]")) { nextLevel(); root.focus({ preventScroll: true }); return; }
        if (t.closest("[data-restart]")) { newGame(); root.focus({ preventScroll: true }); return; }
        const act = t.closest("[data-act]");
        if (act) {
            const a = act.dataset.act;
            if (a === "diff") toggleDiff();
            else if (a === "cheat-flip") cheatFlip();
            else if (a === "cheat-win") cheatWin();
            else if (a === "next") nextLevel();
            root.focus({ preventScroll: true });
        }
    }

    function handleChange(event) {
        const t = event.target;
        if (t.dataset && t.dataset.cheat) {
            cheats[t.dataset.cheat] = Boolean(t.checked);
            if (t.dataset.cheat === "hint") renderRings();
            if (t.dataset.cheat === "auto" && t.checked) armAuto();
        }
    }

    function handleKey(e) {
        if (!alive) return;
        const k = e.key;
        const code = e.code || "";
        const tag = (e.target && e.target.tagName) || "";
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
        /* priority: help -> cheats -> pause -> Escape -> restart -> game actions */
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
            if (!e.repeat && !helpOpen && !cheatsOpen) newGame();
            e.preventDefault(); return;
        }
        if (code === "KeyN") {
            if (!e.repeat && !helpOpen && !cheatsOpen && resultOpen && lastResultWon) nextLevel();
            e.preventDefault(); return;
        }
        if (tag === "BUTTON") return;
        if (frozen) { e.preventDefault(); return; }
        if (k === "ArrowUp" || k === "ArrowDown" || k === "ArrowLeft" || k === "ArrowRight") {
            e.preventDefault();
            kb = true;
            let r = cursor >> 3, c = cursor & 7;
            if (k === "ArrowUp") r = Math.max(0, r - 1);
            else if (k === "ArrowDown") r = Math.min(N - 1, r + 1);
            else if (k === "ArrowLeft") c = Math.max(0, c - 1);
            else c = Math.min(N - 1, c + 1);
            cursor = r * N + c;
            renderCursor();
            return;
        }
        if (k === "Enter" || k === " ") {
            e.preventDefault();
            kb = true;
            humanPlay(cursor >> 3, cursor & 7);
        }
    }

    root.tabIndex = 0;
    root.addEventListener("click", handleClick);
    root.addEventListener("change", handleChange);
    root.addEventListener("keydown", handleKey);

    /* ---------- boot ---------- */
    setLevel(levelNum);
    resetBoard();
    syncUI();
    root.focus({ preventScroll: true });

    return {
        destroy() {
            alive = false;
            active = false;
            clearTimers();
            root.removeEventListener("click", handleClick);
            root.removeEventListener("change", handleChange);
            root.removeEventListener("keydown", handleKey);
            removeGameStyle(META.id);
            root.replaceChildren();
        },
    };
}

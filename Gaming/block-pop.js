import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

export const META = {
  id: "block-pop",
  name: "Block Pop",
  category: "puzzle",
  catLabel: "Puzzle",
  desc: "Tap groups of matching blocks to pop them, trigger power-ups, and clear level goals.",
  bg: ["#fbcfe8", "#c084fc"],
};

const STORAGE_KEY = "blockPopProgress_v2";
const PROGRESS_SCHEMA = 2;
const CAMPAIGN_LEVELS = 100;

const COLORS = [
  { id: "red",    name: "Red",    hex: "#ef4444", edge: "#b91c1c", soft: "#fee2e2", symbol: "heart" },
  { id: "yellow", name: "Yellow", hex: "#f59e0b", edge: "#b45309", soft: "#fef3c7", symbol: "star" },
  { id: "blue",   name: "Blue",   hex: "#3b82f6", edge: "#1d4ed8", soft: "#dbeafe", symbol: "drop" },
  { id: "green",  name: "Green",  hex: "#22c55e", edge: "#15803d", soft: "#dcfce7", symbol: "flower" },
  { id: "purple", name: "Purple", hex: "#a855f7", edge: "#7e22ce", soft: "#f3e8ff", symbol: "moon" },
];
const COLOR_BY_ID = Object.fromEntries(COLORS.map((c) => [c.id, c]));

const SYMBOL_SVG = {
  heart: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.2C6.1 15.1 2.5 11.9 2.5 8.3 2.5 5.6 4.6 3.5 7.3 3.5c1.5 0 3 .7 4 1.9 1-1.2 2.5-1.9 4-1.9 2.7 0 4.8 2.1 4.8 4.8 0 3.6-3.6 6.8-8.1 11.9l-.7.6-.3-.6z" fill="currentColor"/></svg>',
  star: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.2l2.7 5.4 6 .9-4.3 4.2 1 6-5.4-2.9-5.4 2.9 1-6L3.3 9.5l6-.9L12 3.2z" fill="currentColor"/></svg>',
  drop: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8c2.7 4 7 8.6 7 12.3A7 7 0 1 1 5 15.1c0-3.7 4.3-8.3 7-12.3z" fill="currentColor"/></svg>',
  flower: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 8.2a2.3 2.3 0 1 1 0 4.6 2.3 2.3 0 0 1 0-4.6zm0-5.7c1.7 0 3.1 1.4 3.1 3.1 0 .4-.1.8-.2 1.2.4-.1.8-.2 1.2-.2 1.7 0 3.1 1.4 3.1 3.1s-1.4 3.1-3.1 3.1c-.4 0-.8-.1-1.2-.2.1.4.2.8.2 1.2 0 1.7-1.4 3.1-3.1 3.1s-3.1-1.4-3.1-3.1c0-.4.1-.8.2-1.2-.4.1-.8.2-1.2.2-1.7 0-3.1-1.4-3.1-3.1s1.4-3.1 3.1-3.1c.4 0 .8.1 1.2.2-.1-.4-.2-.8-.2-1.2 0-1.7 1.4-3.1 3.1-3.1z" fill="currentColor"/></svg>',
  moon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.8 3a8.8 8.8 0 1 0 6.2 15 7.4 7.4 0 0 1-9.1-9.1A8.7 8.7 0 0 0 14.8 3z" fill="currentColor"/></svg>',
};

const POWER_SVG = {
  rocket: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3l7 7-4.2 1.4L13 15.2 8.8 11l3.8-3.8L14 3z" fill="currentColor"/><path d="M7.4 13.2l3.4 3.4-2.2 2.2H5v-3.6l2.4-2z" fill="currentColor" opacity=".85"/><path d="M5 19l2-2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  bomb: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="13" r="7" fill="currentColor"/><path d="M16 6l2-2m-1 5l3-1m-6-2l1-3" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="8.7" cy="10.8" r="1.3" fill="rgba(255,255,255,.45)"/></svg>',
  rainbow: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4l2 4 4 .6-2.9 2.8.7 4.1L12 13.6 8.2 15.5l.7-4.1L6 8.6 10 8l2-4z" fill="currentColor"/></svg>',
};

const LEVELS = [
  { id:   1, moves: 22, colors: 4, goals: [{ type: "score", value: 1120 }], seed: 101 },
  { id:   2, moves: 22, colors: 4, goals: [{ type: "score", value: 1240 }], seed: 102 },
  { id:   3, moves: 22, colors: 4, goals: [{ type: "collect", color: "red", value: 15 }], seed: 103 },
  { id:   4, moves: 21, colors: 4, goals: [{ type: "score", value: 1480 }], seed: 104 },
  { id:   5, moves: 21, colors: 4, goals: [{ type: "score", value: 1600 }], seed: 105 },
  { id:   6, moves: 21, colors: 4, goals: [{ type: "collect", color: "yellow", value: 17 }], seed: 106 },
  { id:   7, moves: 20, colors: 4, goals: [{ type: "score", value: 1840 }], seed: 107 },
  { id:   8, moves: 20, colors: 4, goals: [{ type: "score", value: 1960 }], seed: 108 },
  { id:   9, moves: 20, colors: 4, goals: [{ type: "collect", color: "blue", value: 18 }], seed: 109 },
  { id:  10, moves: 19, colors: 4, goals: [{ type: "score", value: 2200 }], seed: 110 },
  { id:  11, moves: 19, colors: 4, goals: [{ type: "score", value: 2320 }], seed: 111 },
  { id:  12, moves: 19, colors: 4, goals: [{ type: "score", value: 2440 }, { type: "collect", color: "yellow", value: 15 }], seed: 112 },
  { id:  13, moves: 19, colors: 4, goals: [{ type: "score", value: 2560 }], seed: 113 },
  { id:  14, moves: 19, colors: 4, goals: [{ type: "collect", color: "green", value: 20 }], seed: 114 },
  { id:  15, moves: 19, colors: 4, goals: [{ type: "score", value: 2800 }], seed: 115 },
  { id:  16, moves: 18, colors: 4, goals: [{ type: "score", value: 2920 }, { type: "collect", color: "red", value: 17 }], seed: 116 },
  { id:  17, moves: 18, colors: 4, goals: [{ type: "score", value: 3040 }], seed: 117 },
  { id:  18, moves: 18, colors: 4, goals: [{ type: "collect", color: "blue", value: 22 }], seed: 118 },
  { id:  19, moves: 18, colors: 5, goals: [{ type: "score", value: 3280 }], seed: 119 },
  { id:  20, moves: 18, colors: 5, goals: [{ type: "score", value: 3400 }, { type: "collect", color: "purple", value: 19 }], seed: 120 },
  { id:  21, moves: 17, colors: 5, goals: [{ type: "score", value: 3520 }], seed: 121 },
  { id:  22, moves: 17, colors: 5, goals: [{ type: "collect", color: "yellow", value: 24 }], seed: 122 },
  { id:  23, moves: 17, colors: 5, goals: [{ type: "score", value: 3760 }], seed: 123 },
  { id:  24, moves: 17, colors: 5, goals: [{ type: "score", value: 3880 }, { type: "collect", color: "green", value: 21 }], seed: 124 },
  { id:  25, moves: 17, colors: 5, goals: [{ type: "score", value: 4000 }], seed: 125 },
  { id:  26, moves: 17, colors: 5, goals: [{ type: "score", value: 4140 }], seed: 126 },
  { id:  27, moves: 17, colors: 5, goals: [{ type: "score", value: 4280 }, { type: "collect", color: "yellow", value: 20 }], seed: 127 },
  { id:  28, moves: 17, colors: 5, goals: [{ type: "collect", color: "blue", value: 23 }], seed: 128 },
  { id:  29, moves: 17, colors: 5, goals: [{ type: "score", value: 4560 }], seed: 129 },
  { id:  30, moves: 17, colors: 5, goals: [{ type: "score", value: 4700 }, { type: "collect", color: "purple", value: 21 }], seed: 130 },
  { id:  31, moves: 17, colors: 5, goals: [{ type: "collect", color: "red", value: 24 }], seed: 131 },
  { id:  32, moves: 17, colors: 5, goals: [{ type: "score", value: 4980 }], seed: 132 },
  { id:  33, moves: 17, colors: 5, goals: [{ type: "score", value: 5120 }, { type: "collect", color: "blue", value: 22 }], seed: 133 },
  { id:  34, moves: 16, colors: 5, goals: [{ type: "collect", color: "green", value: 25 }], seed: 134 },
  { id:  35, moves: 16, colors: 5, goals: [{ type: "score", value: 5400 }], seed: 135 },
  { id:  36, moves: 16, colors: 5, goals: [{ type: "score", value: 5540 }, { type: "collect", color: "red", value: 23 }], seed: 136 },
  { id:  37, moves: 16, colors: 5, goals: [{ type: "collect", color: "yellow", value: 26 }], seed: 137 },
  { id:  38, moves: 16, colors: 5, goals: [{ type: "score", value: 5820 }], seed: 138 },
  { id:  39, moves: 16, colors: 5, goals: [{ type: "score", value: 5960 }, { type: "collect", color: "green", value: 24 }], seed: 139 },
  { id:  40, moves: 16, colors: 5, goals: [{ type: "collect", color: "purple", value: 27 }], seed: 140 },
  { id:  41, moves: 16, colors: 5, goals: [{ type: "score", value: 6240 }], seed: 141 },
  { id:  42, moves: 15, colors: 5, goals: [{ type: "score", value: 6380 }, { type: "collect", color: "yellow", value: 25 }], seed: 142 },
  { id:  43, moves: 15, colors: 5, goals: [{ type: "collect", color: "blue", value: 28 }], seed: 143 },
  { id:  44, moves: 15, colors: 5, goals: [{ type: "score", value: 6660 }], seed: 144 },
  { id:  45, moves: 15, colors: 5, goals: [{ type: "score", value: 6800 }, { type: "collect", color: "purple", value: 26 }], seed: 145 },
  { id:  46, moves: 15, colors: 5, goals: [{ type: "collect", color: "red", value: 29 }], seed: 146 },
  { id:  47, moves: 15, colors: 5, goals: [{ type: "score", value: 7080 }], seed: 147 },
  { id:  48, moves: 15, colors: 5, goals: [{ type: "score", value: 7220 }, { type: "collect", color: "blue", value: 27 }], seed: 148 },
  { id:  49, moves: 15, colors: 5, goals: [{ type: "collect", color: "green", value: 30 }], seed: 149 },
  { id:  50, moves: 14, colors: 5, goals: [{ type: "score", value: 7500 }], seed: 150 },
  { id:  51, moves: 15, colors: 5, goals: [{ type: "score", value: 7650 }], seed: 151 },
  { id:  52, moves: 15, colors: 5, goals: [{ type: "score", value: 7800 }, { type: "collect", color: "yellow", value: 24 }], seed: 152 },
  { id:  53, moves: 15, colors: 5, goals: [{ type: "score", value: 7950 }], seed: 153 },
  { id:  54, moves: 15, colors: 5, goals: [{ type: "score", value: 8100 }, { type: "collect", color: "green", value: 25 }], seed: 154 },
  { id:  55, moves: 15, colors: 5, goals: [{ type: "score", value: 8250 }], seed: 155 },
  { id:  56, moves: 15, colors: 5, goals: [{ type: "score", value: 8400 }, { type: "collect", color: "red", value: 25 }], seed: 156 },
  { id:  57, moves: 15, colors: 5, goals: [{ type: "score", value: 8550 }], seed: 157 },
  { id:  58, moves: 15, colors: 5, goals: [{ type: "score", value: 8700 }, { type: "collect", color: "blue", value: 26 }], seed: 158 },
  { id:  59, moves: 15, colors: 5, goals: [{ type: "score", value: 8850 }], seed: 159 },
  { id:  60, moves: 15, colors: 5, goals: [{ type: "score", value: 9000 }, { type: "collect", color: "purple", value: 26 }], seed: 160 },
  { id:  61, moves: 14, colors: 5, goals: [{ type: "score", value: 9150 }], seed: 161 },
  { id:  62, moves: 14, colors: 5, goals: [{ type: "score", value: 9300 }, { type: "collect", color: "yellow", value: 27 }], seed: 162 },
  { id:  63, moves: 14, colors: 5, goals: [{ type: "score", value: 9450 }], seed: 163 },
  { id:  64, moves: 14, colors: 5, goals: [{ type: "score", value: 9600 }, { type: "collect", color: "green", value: 27 }], seed: 164 },
  { id:  65, moves: 14, colors: 5, goals: [{ type: "score", value: 9750 }], seed: 165 },
  { id:  66, moves: 14, colors: 5, goals: [{ type: "score", value: 9900 }, { type: "collect", color: "red", value: 28 }], seed: 166 },
  { id:  67, moves: 14, colors: 5, goals: [{ type: "score", value: 10050 }], seed: 167 },
  { id:  68, moves: 14, colors: 5, goals: [{ type: "score", value: 10200 }, { type: "collect", color: "blue", value: 28 }], seed: 168 },
  { id:  69, moves: 14, colors: 5, goals: [{ type: "score", value: 10350 }], seed: 169 },
  { id:  70, moves: 14, colors: 5, goals: [{ type: "score", value: 10500 }, { type: "collect", color: "purple", value: 29 }], seed: 170 },
  { id:  71, moves: 13, colors: 5, goals: [{ type: "score", value: 10650 }], seed: 171 },
  { id:  72, moves: 13, colors: 5, goals: [{ type: "score", value: 10800 }, { type: "collect", color: "yellow", value: 29 }], seed: 172 },
  { id:  73, moves: 13, colors: 5, goals: [{ type: "score", value: 10950 }], seed: 173 },
  { id:  74, moves: 13, colors: 5, goals: [{ type: "score", value: 11100 }, { type: "collect", color: "green", value: 30 }], seed: 174 },
  { id:  75, moves: 13, colors: 5, goals: [{ type: "score", value: 11250 }], seed: 175 },
  { id:  76, moves: 13, colors: 5, goals: [{ type: "score", value: 11360 }, { type: "collect", color: "red", value: 30 }], seed: 176 },
  { id:  77, moves: 13, colors: 5, goals: [{ type: "score", value: 11520 }], seed: 177 },
  { id:  78, moves: 13, colors: 5, goals: [{ type: "score", value: 11680 }, { type: "collect", color: "blue", value: 28 }, { type: "collect", color: "purple", value: 20 }], seed: 178 },
  { id:  79, moves: 13, colors: 5, goals: [{ type: "score", value: 11840 }, { type: "collect", color: "green", value: 31 }], seed: 179 },
  { id:  80, moves: 13, colors: 5, goals: [{ type: "score", value: 12000 }], seed: 180 },
  { id:  81, moves: 13, colors: 5, goals: [{ type: "score", value: 12160 }, { type: "collect", color: "red", value: 29 }, { type: "collect", color: "blue", value: 21 }], seed: 181 },
  { id:  82, moves: 13, colors: 5, goals: [{ type: "score", value: 12320 }, { type: "collect", color: "yellow", value: 31 }], seed: 182 },
  { id:  83, moves: 13, colors: 5, goals: [{ type: "score", value: 12480 }], seed: 183 },
  { id:  84, moves: 13, colors: 5, goals: [{ type: "score", value: 12640 }, { type: "collect", color: "green", value: 29 }, { type: "collect", color: "red", value: 21 }], seed: 184 },
  { id:  85, moves: 13, colors: 5, goals: [{ type: "score", value: 12800 }, { type: "collect", color: "purple", value: 32 }], seed: 185 },
  { id:  86, moves: 13, colors: 5, goals: [{ type: "score", value: 12960 }], seed: 186 },
  { id:  87, moves: 13, colors: 5, goals: [{ type: "score", value: 13120 }, { type: "collect", color: "yellow", value: 30 }, { type: "collect", color: "green", value: 22 }], seed: 187 },
  { id:  88, moves: 13, colors: 5, goals: [{ type: "score", value: 13280 }, { type: "collect", color: "blue", value: 33 }], seed: 188 },
  { id:  89, moves: 12, colors: 5, goals: [{ type: "score", value: 13440 }], seed: 189 },
  { id:  90, moves: 12, colors: 5, goals: [{ type: "score", value: 13600 }, { type: "collect", color: "purple", value: 31 }, { type: "collect", color: "yellow", value: 22 }], seed: 190 },
  { id:  91, moves: 12, colors: 5, goals: [{ type: "score", value: 13760 }, { type: "collect", color: "red", value: 34 }], seed: 191 },
  { id:  92, moves: 12, colors: 5, goals: [{ type: "score", value: 13920 }], seed: 192 },
  { id:  93, moves: 12, colors: 5, goals: [{ type: "score", value: 14080 }, { type: "collect", color: "blue", value: 31 }, { type: "collect", color: "purple", value: 23 }], seed: 193 },
  { id:  94, moves: 12, colors: 5, goals: [{ type: "score", value: 14240 }, { type: "collect", color: "green", value: 34 }], seed: 194 },
  { id:  95, moves: 12, colors: 5, goals: [{ type: "score", value: 14400 }], seed: 195 },
  { id:  96, moves: 12, colors: 5, goals: [{ type: "score", value: 14560 }, { type: "collect", color: "red", value: 32 }, { type: "collect", color: "blue", value: 23 }], seed: 196 },
  { id:  97, moves: 12, colors: 5, goals: [{ type: "score", value: 14720 }, { type: "collect", color: "yellow", value: 35 }], seed: 197 },
  { id:  98, moves: 12, colors: 5, goals: [{ type: "score", value: 14880 }], seed: 198 },
  { id:  99, moves: 12, colors: 5, goals: [{ type: "score", value: 15040 }, { type: "collect", color: "green", value: 32 }, { type: "collect", color: "red", value: 24 }], seed: 199 },
  { id: 100, moves: 12, colors: 5, goals: [{ type: "score", value: 15200 }, { type: "collect", color: "purple", value: 36 }], seed: 200 },
];

const LEVEL_BY_ID = Object.fromEntries(LEVELS.map((l) => [l.id, l]));

const GAME_CSS = `
.bp-game{width:100%;}
.bp-shell{display:flex;flex-direction:column;gap:10px;height:100%;min-height:0;padding:10px;box-sizing:border-box;}
.bp-status{display:flex;flex-wrap:wrap;gap:8px;align-items:center;color:var(--gui-muted,#64748b);font-size:12px;}
.bp-status b{color:var(--gui-text,#0f172a);}
.bp-goals{display:flex;flex-wrap:wrap;gap:6px;}
.bp-goal{display:inline-flex;align-items:center;gap:6px;padding:4px 8px;border-radius:999px;background:rgba(255,255,255,.72);border:1px solid rgba(148,163,184,.28);font-size:11px;font-weight:700;color:#334155;}
.bp-goal.is-done{background:rgba(34,197,94,.14);border-color:rgba(34,197,94,.28);color:#166534;}
.bp-goal-dot{width:10px;height:10px;border-radius:50%;flex:none;}
.bp-board-wrap{flex:1 1 auto;min-height:0;display:flex;align-items:center;justify-content:center;padding:4px;}
.bp-grid{display:grid;grid-template-columns:repeat(9,minmax(0,1fr));gap:clamp(3px,.7vmin,6px);width:min(100%,62vh,560px);aspect-ratio:1/1;padding:clamp(6px,1vmin,10px);border-radius:18px;background:linear-gradient(180deg,rgba(255,255,255,.85),rgba(241,245,249,.9));box-shadow:inset 0 1px 0 rgba(255,255,255,.9),0 10px 30px rgba(15,23,42,.08);border:1px solid rgba(148,163,184,.22);box-sizing:border-box;}
.bp-cell{appearance:none;border:0;padding:0;margin:0;border-radius:14%;position:relative;cursor:pointer;min-width:0;min-height:0;aspect-ratio:1/1;background:var(--bp-color,#cbd5e1);color:#fff;box-shadow:inset 0 -4px 0 rgba(0,0,0,.12),inset 0 2px 0 rgba(255,255,255,.35);transition:transform .12s ease,filter .12s ease,opacity .18s ease;touch-action:manipulation;}
.bp-cell:focus-visible{outline:3px solid var(--gui-focus,#2563eb);outline-offset:2px;z-index:2;}
.bp-cell:hover{filter:brightness(1.03);}
.bp-cell.is-empty{background:rgba(148,163,184,.12);box-shadow:inset 0 0 0 1px rgba(148,163,184,.12);cursor:default;}
.bp-cell.is-hint{animation:bp-hint 1s ease-in-out infinite;z-index:1;}
.bp-cell.is-shake{animation:bp-shake .28s linear;}
.bp-cell.is-pop{animation:bp-pop .22s ease forwards;pointer-events:none;}
.bp-cell.is-spawn{animation:bp-spawn .24s ease;}
.bp-sym{position:absolute;inset:0;display:grid;place-items:center;color:rgba(255,255,255,.96);pointer-events:none;}
.bp-sym svg{width:58%;height:58%;display:block;filter:drop-shadow(0 1px 0 rgba(0,0,0,.12));}
.bp-power{position:absolute;inset:0;display:grid;place-items:center;color:#fff;pointer-events:none;}
.bp-power svg{width:66%;height:66%;display:block;filter:drop-shadow(0 2px 2px rgba(0,0,0,.18));}
.bp-cell.power-rocket{background:linear-gradient(180deg,#fb7185,#e11d48);}
.bp-cell.power-bomb{background:linear-gradient(180deg,#475569,#1e293b);}
.bp-cell.power-rainbow{background:linear-gradient(135deg,#ef4444,#f59e0b,#22c55e,#3b82f6,#a855f7);}
.bp-toast{position:absolute;left:50%;bottom:12px;transform:translateX(-50%) translateY(8px);background:rgba(15,23,42,.88);color:#fff;padding:8px 12px;border-radius:999px;font-size:12px;font-weight:700;opacity:0;pointer-events:none;transition:opacity .18s ease,transform .18s ease;z-index:5;max-width:calc(100% - 24px);text-align:center;}
.bp-toast.show{opacity:1;transform:translateX(-50%) translateY(0);}
.bp-over-stars{display:flex;gap:8px;justify-content:center;font-size:28px;line-height:1;margin:4px 0 10px;color:#cbd5e1;}
.bp-over-stars .on{color:#f59e0b;}
.bp-over-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:10px 0;}
.bp-over-stat{padding:10px 8px;border-radius:12px;background:rgba(148,163,184,.1);text-align:center;}
.bp-over-stat span{display:block;font-size:11px;color:var(--gui-muted,#64748b);font-weight:700;}
.bp-over-stat b{display:block;font-size:18px;color:var(--gui-text,#0f172a);}
@keyframes bp-pop{0%{transform:scale(1);opacity:1}100%{transform:scale(.2);opacity:0}}
@keyframes bp-spawn{0%{transform:translateY(-18%) scale(.85);opacity:.2}100%{transform:translateY(0) scale(1);opacity:1}}
@keyframes bp-hint{0%,100%{transform:scale(1);filter:brightness(1)}50%{transform:scale(1.04);filter:brightness(1.12)}}
@keyframes bp-shake{0%,100%{transform:translateX(0)}25%{transform:translateX(-2px)}75%{transform:translateX(2px)}}
@media (max-width:640px){.bp-shell{padding:8px;gap:8px;}.bp-grid{width:min(100%,58vh,520px);gap:4px;padding:6px;border-radius:14px;}.bp-status{font-size:11px;}}
@media (prefers-reduced-motion:reduce){.bp-cell,.bp-toast{animation:none!important;transition:none!important}}
`;

function mulberry32(seed) {
  let a = seed >>> 0;
  return function rand() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function generateEndlessLevel(n) {
  // Deterministic endless campaign level for 101+. Fair/playable: board auto-shuffles when no moves.
  const seed = 1000 + n * 37;
  const r = mulberry32(seed);
  const tier = Math.max(1, n - CAMPAIGN_LEVELS);
  const moves = Math.max(11, 13 - Math.floor(tier / 40));
  const colors = 5;
  const scoreBase = 14800 + Math.min(tier, 60) * 120 + Math.floor(r() * 400);
  const score = Math.max(12000, Math.round(scoreBase / 10) * 10);
  const goals = [{ type: "score", value: score }];
  const roll = r();
  if (roll < 0.55) {
    const color = COLORS[Math.floor(r() * COLORS.length)].id;
    const collect = Math.min(55, 28 + Math.floor(tier / 4) + Math.floor(r() * 8));
    goals.push({ type: "collect", color, value: collect });
  } else if (roll < 0.78) {
    const c1 = COLORS[Math.floor(r() * COLORS.length)].id;
    let c2 = COLORS[Math.floor(r() * COLORS.length)].id;
    if (c2 === c1) c2 = COLORS[(COLORS.findIndex((x) => x.id === c1) + 2) % COLORS.length].id;
    goals.push({ type: "collect", color: c1, value: Math.min(45, 26 + Math.floor(tier / 5) + Math.floor(r() * 6)) });
    goals.push({ type: "collect", color: c2, value: Math.min(35, 20 + Math.floor(tier / 6) + Math.floor(r() * 5)) });
  }
  return { id: n, moves, colors, goals, seed, endless: true };
}

function getLevel(n) {
  if (n <= CAMPAIGN_LEVELS) return LEVEL_BY_ID[n] || LEVELS[0];
  return generateEndlessLevel(n);
}

function freshProgress() {
  return { schema: PROGRESS_SCHEMA, unlocked: 1, bestScore: 0, stars: {}, seenHelp: false };
}
function loadProgress() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    if (raw.schema !== PROGRESS_SCHEMA) return freshProgress();
    const unlocked = Math.max(1, Math.floor(Number(raw.unlocked) || 1));
    const bestScore = Math.max(0, Number(raw.bestScore) || 0);
    const stars = raw.stars && typeof raw.stars === "object" ? raw.stars : {};
    const seenHelp = !!raw.seenHelp;
    return { schema: PROGRESS_SCHEMA, unlocked, bestScore, stars, seenHelp };
  } catch {
    return freshProgress();
  }
}
function saveProgress(p) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...p, schema: PROGRESS_SCHEMA })); } catch {}
}

function cloneBoard(board) { return board.map((row) => row.map((cell) => (cell ? { ...cell } : null))); }

function makeCell(colorId, power = null) {
  return { color: colorId, power, id: Math.random().toString(36).slice(2, 10) };
}

function randomColorId(rand, count) {
  return COLORS[Math.floor(rand() * count)].id;
}

function createBoard(rows, cols, colorCount, rand) {
  const board = Array.from({ length: rows }, () => Array(cols).fill(null));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) board[r][c] = makeCell(randomColorId(rand, colorCount));
  }
  return board;
}

function inBounds(board, r, c) { return r >= 0 && c >= 0 && r < board.length && c < board[0].length; }

function floodGroup(board, r, c) {
  const start = board[r][c];
  if (!start || start.power) return [];
  const target = start.color;
  const seen = new Set([r + "," + c]);
  const stack = [[r, c]];
  const out = [];
  while (stack.length) {
    const [cr, cc] = stack.pop();
    out.push([cr, cc]);
    for (const [dr, dc] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const nr = cr + dr, nc = cc + dc, key = nr + "," + nc;
      if (!inBounds(board, nr, nc) || seen.has(key)) continue;
      const cell = board[nr][nc];
      if (!cell || cell.power || cell.color !== target) continue;
      seen.add(key);
      stack.push([nr, nc]);
    }
  }
  return out;
}

function hasValidMove(board) {
  for (let r = 0; r < board.length; r++) {
    for (let c = 0; c < board[0].length; c++) {
      const cell = board[r][c];
      if (!cell) continue;
      if (cell.power) return true;
      if (floodGroup(board, r, c).length >= 2) return true;
    }
  }
  return false;
}

function findHintGroup(board) {
  let best = null;
  for (let r = 0; r < board.length; r++) {
    for (let c = 0; c < board[0].length; c++) {
      const cell = board[r][c];
      if (!cell || cell.power) continue;
      const g = floodGroup(board, r, c);
      if (g.length >= 2 && (!best || g.length > best.length)) best = g;
    }
  }
  if (best) return best;
  for (let r = 0; r < board.length; r++) for (let c = 0; c < board[0].length; c++) if (board[r][c]?.power) return [[r, c]];
  return [];
}

function shuffleBoard(board, colorCount, rand) {
  const cells = [];
  for (let r = 0; r < board.length; r++) for (let c = 0; c < board[0].length; c++) if (board[r][c]) cells.push(board[r][c]);
  for (let i = cells.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = cells[i]; cells[i] = cells[j]; cells[j] = tmp;
  }
  let k = 0;
  for (let r = 0; r < board.length; r++) for (let c = 0; c < board[0].length; c++) if (board[r][c]) board[r][c] = cells[k++];
  // ensure valid move
  for (let attempt = 0; attempt < 30 && !hasValidMove(board); attempt++) {
    if (cells.length >= 2) {
      const a = cells[0], b = cells[1];
      b.color = a.color; b.power = null;
    } else {
      board[0][0] = makeCell(randomColorId(rand, colorCount));
      if (board[0][1]) board[0][1] = makeCell(board[0][0].color);
    }
  }
  if (!hasValidMove(board) && board[0][0] && board[0][1]) { board[0][1].color = board[0][0].color; board[0][1].power = null; }
}

function collapseBoard(board, colorCount, rand) {
  const rows = board.length, cols = board[0].length;
  const spawned = [];
  for (let c = 0; c < cols; c++) {
    const stack = [];
    for (let r = rows - 1; r >= 0; r--) if (board[r][c]) stack.push(board[r][c]);
    for (let r = rows - 1; r >= 0; r--) {
      const idx = rows - 1 - r;
      if (idx < stack.length) board[r][c] = stack[idx];
      else { board[r][c] = makeCell(randomColorId(rand, colorCount)); spawned.push([r, c]); }
    }
  }
  return spawned;
}

function scoreForGroup(n) {
  if (n >= 10) return n * 40;
  if (n >= 8) return n * 30;
  if (n >= 6) return n * 20;
  if (n >= 4) return n * 15;
  return n * 10;
}
function powerForGroup(n) {
  if (n >= 10) return "rainbow";
  if (n >= 8) return "bomb";
  if (n >= 6) return "rocket";
  return null;
}

function goalText(goal) {
  if (goal.type === "score") return `Score ${goal.value}`;
  if (goal.type === "collect") return `Collect ${goal.value} ${COLOR_BY_ID[goal.color]?.name || goal.color}`;
  return "Goal";
}
function goalProgress(goal, state) {
  if (goal.type === "score") return Math.min(state.score, goal.value);
  if (goal.type === "collect") return Math.min(state.collected[goal.color] || 0, goal.value);
  return 0;
}
function goalsMet(level, state) { return level.goals.every((g) => goalProgress(g, state) >= g.value); }
function starRating(level, state) {
  const target = level.goals.find((g) => g.type === "score")?.value || 0;
  if (target <= 0) return goalsMet(level, state) ? 3 : 0;
  if (state.score >= target * 2) return 3;
  if (state.score >= Math.ceil(target * 1.5)) return 2;
  if (state.score >= target) return 1;
  return 0;
}

export function mount(root, context = {}) {
  ensureGameStyle(META.id, GAME_CSS);
  const { category = META.category, onExit = () => {} } = context;

  let progress = loadProgress();
  let levelNum = Math.max(1, progress.unlocked || 1);
  let level = getLevel(levelNum);
  let rand = mulberry32(level.seed);
  let state = null;
  let destroyed = false;
  let busy = false;
  let helpOpen = false;
  let cheatsOpen = false;
  let pauseOpen = false;
  let overOpen = false;
  let overData = null;
  let hintCells = [];
  let idleTimer = null;
  let toastTimer = null;
  let animTimer = null;

  const ui = createGameShell(root, {
    prefix: "bp",
    category,
    hud: {
      keys: { level: "level", score: "score", best: "best", time: "time", moves: "moves" },
      hiddenChips: ["time"],
    },
    info: [
      { key: "goal", label: "GOAL", value: "—" },
      { key: "movesleft", label: "LEFT", value: "0" },
    ],
    controls: [
      { label: "Hint", icon: "lightbulb", attrs: ' data-act="hint" aria-label="Hint"' },
      { label: "Shuffle", icon: "repeat", attrs: ' data-act="shuffle" aria-label="Shuffle"' },
    ],
    board: {
      type: "builder",
      build(board, { mk }) {
        const shell = mk("div", { class: "bp-shell" }, board);
        const status = mk("div", { class: "bp-status" }, shell);
        mk("span", { "data-status": "", text: "Tap a group of 2+ matching blocks." }, status);
        mk("div", { class: "bp-goals", "data-goals": "" }, shell);
        const wrap = mk("div", { class: "bp-board-wrap" }, shell);
        const grid = mk("div", { class: "bp-grid", "data-grid": "", role: "grid", "aria-label": "Block Pop board" }, wrap);
        for (let i = 0; i < 81; i++) {
          mk("button", { type: "button", class: "bp-cell is-empty", "data-cell": String(i), "aria-label": "Empty cell" }, grid);
        }
        mk("div", { class: "bp-toast", "data-toast": "", "aria-live": "polite" }, board);
        return { grid, goalsEl: shell.querySelector("[data-goals]"), statusEl: shell.querySelector("[data-status]"), toastEl: board.querySelector("[data-toast]") };
      },
    },
    overlays: {
      help: {
        title: "How to play",
        closeLabel: "Close",
        closeAction: "help-close",
        sections: [
          { title: "Goal", items: [
            "Clear the level goal before you run out of moves.",
            "Goals can be a target score, collecting a specific color, or both.",
          ] },
          { title: "Controls", items: [
            "Tap a group of 2 or more adjacent blocks of the same color to pop them.",
            "Single isolated blocks do nothing and do not consume a move.",
            "Use Hint to highlight a good move, or Shuffle when you want a fresh board layout.",
          ] },
          { title: "Power-ups", items: [
            "Rocket (group 6-7): tap it to clear a row or column.",
            "Bomb (group 8-9): tap it to clear a 3x3 area.",
            "Rainbow (group 10+): tap it to clear all blocks of one color.",
            "Power-ups appear at the tapped cell and consume 1 move when used.",
          ] },
        ],
        note: "Press H to reopen this guide. After a short idle, a valid move will pulse.",
        primary: "Got it",
        primaryAction: "help-close",
      },
      cheats: {
        title: "Cheats",
        closeLabel: "Close",
        closeAction: "cheat-close",
        cardActions: [
          { key: "cheatact", value: "moves", label: "+5 moves" },
          { key: "cheatact", value: "score", label: "+500 score" },
          { key: "cheatact", value: "power", label: "Spawn power-up" },
          { key: "cheatact", value: "clear", label: "Clear one color" },
        ],
      },
      pause: {
        title: "Paused",
        primary: "Resume",
        primaryAction: "resume",
      },
      over: {
        title: "Level complete",
        body: '<div class="bp-over-stars" data-stars></div><div class="bp-over-stats"><div class="bp-over-stat"><span>Score</span><b data-over-score>0</b></div><div class="bp-over-stat"><span>Moves</span><b data-over-moves>0</b></div><div class="bp-over-stat"><span>Best</span><b data-over-best>0</b></div></div><p class="gui-note" data-over-note></p>',
        primary: "Next level",
        primaryAction: "next",
        actions: [
          { label: "Replay", attrs: ' data-act="replay"' },
          { label: "Home", attrs: ' data-act="home"' },
        ],
      },
    },
  });

  const $ = (s) => root.querySelector(s);
  const gridEl = ui.grid || $("[data-grid]");
  const goalsEl = ui.goalsEl || $("[data-goals]");
  const statusEl = ui.statusEl || $("[data-status]");
  const toastEl = ui.toastEl || $("[data-toast]");

  function isFrozen() { return destroyed || helpOpen || cheatsOpen || pauseOpen || overOpen; }

  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { if (!destroyed) toastEl.classList.remove("show"); }, 1400);
  }

  function resetIdle() {
    clearTimeout(idleTimer);
    hintCells = [];
    paintHints();
    if (isFrozen() || busy || !state) return;
    idleTimer = setTimeout(() => {
      if (destroyed || isFrozen() || busy || !state) return;
      hintCells = findHintGroup(state.board);
      paintHints();
    }, 4500);
  }

  function paintHints() {
    const set = new Set(hintCells.map(([r, c]) => r + "," + c));
    gridEl.querySelectorAll("[data-cell]").forEach((btn) => {
      const idx = Number(btn.dataset.cell);
      const r = Math.floor(idx / 9), c = idx % 9;
      btn.classList.toggle("is-hint", set.has(r + "," + c));
    });
  }

  function cellLabel(cell) {
    if (!cell) return "Empty cell";
    if (cell.power) return `${cell.power} power-up`;
    const col = COLOR_BY_ID[cell.color];
    return `${col?.name || cell.color} ${col?.symbol || "block"}`;
  }

  function renderBoard(spawnedSet = null) {
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        const idx = r * 9 + c;
        const btn = gridEl.querySelector(`[data-cell="${idx}"]`);
        const cell = state.board[r][c];
        btn.className = "bp-cell";
        btn.dataset.r = String(r);
        btn.dataset.c = String(c);
        if (!cell) {
          btn.classList.add("is-empty");
          btn.innerHTML = "";
          btn.setAttribute("aria-label", `Row ${r + 1} column ${c + 1}, empty`);
          continue;
        }
        const col = COLOR_BY_ID[cell.color];
        btn.style.setProperty("--bp-color", col?.hex || "#94a3b8");
        btn.style.background = cell.power ? "" : `linear-gradient(180deg, ${col?.hex || "#94a3b8"}, ${col?.edge || "#64748b"})`;
        if (cell.power) btn.classList.add(`power-${cell.power}`);
        if (spawnedSet && spawnedSet.has(r + "," + c)) btn.classList.add("is-spawn");
        btn.innerHTML = cell.power
          ? `<span class="bp-power">${POWER_SVG[cell.power] || ""}</span>`
          : `<span class="bp-sym">${SYMBOL_SVG[col?.symbol] || ""}</span>`;
        btn.setAttribute("aria-label", `Row ${r + 1} column ${c + 1}, ${cellLabel(cell)}`);
      }
    }
    paintHints();
  }

  function renderHUD() {
    ui.setChip("level", String(levelNum));
    ui.setChip("score", String(state.score));
    ui.setChip("best", String(progress.bestScore || 0));
    ui.setChip("moves", String(state.moves));
    ui.setChip("goal", level.goals.map(goalText).join(" + "));
    ui.setChip("movesleft", String(state.moves));
    goalsEl.innerHTML = level.goals.map((g) => {
      const cur = goalProgress(g, state);
      const done = cur >= g.value;
      const dot = g.type === "collect" ? `<span class="bp-goal-dot" style="background:${COLOR_BY_ID[g.color]?.hex || '#94a3b8'}"></span>` : "";
      return `<span class="bp-goal${done ? " is-done" : ""}">${dot}${goalText(g)} ${cur}/${g.value}</span>`;
    }).join("");
    statusEl.textContent = goalsMet(level, state) ? "Goals complete! Use remaining moves or finish the level." : "Tap a group of 2+ matching blocks.";
  }

  function renderAll(spawnedSet = null) {
    renderHUD();
    renderBoard(spawnedSet);
    updateOverlayState();
  }

  function updateOverlayState() {
    ui.overlay("help").hidden = !helpOpen;
    ui.overlay("cheats").hidden = !cheatsOpen;
    ui.overlay("pause").hidden = !pauseOpen;
    ui.overlay("over").hidden = !overOpen;
    ui.setButton("pause", { label: pauseOpen ? "Resume" : "Pause", icon: pauseOpen ? "play" : "pause" });
  }

  function setOverlay(name, on) {
    const was = { helpOpen, cheatsOpen, pauseOpen };
    if (name === "help") helpOpen = typeof on === "boolean" ? on : !helpOpen;
    if (name === "cheats") cheatsOpen = typeof on === "boolean" ? on : !cheatsOpen;
    if (name === "pause") pauseOpen = typeof on === "boolean" ? on : !pauseOpen;
    if (helpOpen) { cheatsOpen = false; pauseOpen = false; }
    if (cheatsOpen) { helpOpen = false; pauseOpen = false; }
    if (pauseOpen) { helpOpen = false; cheatsOpen = false; }
    if (isFrozen()) { clearTimeout(idleTimer); }
    else if (was.helpOpen || was.cheatsOpen || was.pauseOpen) { resetIdle(); }
    updateOverlayState();
  }

  function closeOverlays() {
    helpOpen = cheatsOpen = pauseOpen = false;
    updateOverlayState();
    resetIdle();
  }

  function persistProgress() {
    progress.bestScore = Math.max(progress.bestScore || 0, state.score || 0);
    saveProgress(progress);
  }

  function endLevel(won) {
    overOpen = true;
    overData = { won, score: state.score, moves: Math.max(0, state.moves), best: progress.bestScore || 0 };
    if (won) {
      const stars = starRating(level, state);
      const prev = Number(progress.stars[level.id] || 0);
      progress.stars[level.id] = Math.max(prev, stars);
      progress.unlocked = Math.max(progress.unlocked || 1, level.id + 1);
      progress.bestScore = Math.max(progress.bestScore || 0, state.score);
      saveProgress(progress);
      ui.overlay("over").querySelector(".gui-head h3").textContent = level.id === CAMPAIGN_LEVELS ? "Campaign complete!" : "Level complete";
      ui.setButton("restart", { label: "Restart" });
      const primary = ui.overlay("over").querySelector('[data-ui-action="next"],[data-act="next"]');
      if (primary) primary.textContent = level.id === CAMPAIGN_LEVELS ? "Start endless" : "Next level";
      ui.overlay("over").querySelector("[data-stars]").innerHTML = [1,2,3].map((i) => `<span class="${i <= stars ? "on" : ""}">?</span>`).join("");
      if (level.id === CAMPAIGN_LEVELS) ui.overlay("over").querySelector("[data-over-note]").textContent = "You cleared all 100 handcrafted levels! Level 101+ continues with endless generated levels.";
      else if (level.id > CAMPAIGN_LEVELS) ui.overlay("over").querySelector("[data-over-note]").textContent = `Endless level ${level.id} cleared. Ready for level ${level.id + 1}?`;
      else ui.overlay("over").querySelector("[data-over-note]").textContent = `Level ${level.id} cleared. Ready for level ${level.id + 1}?`;
    } else {
      persistProgress();
      ui.overlay("over").querySelector(".gui-head h3").textContent = "Out of moves";
      const primary = ui.overlay("over").querySelector('[data-ui-action="next"],[data-act="next"]');
      if (primary) primary.textContent = "Retry";
      ui.overlay("over").querySelector("[data-stars]").innerHTML = [1,2,3].map(() => `<span>?</span>`).join("");
      ui.overlay("over").querySelector("[data-over-note]").textContent = "No moves left. Try again or use cheats from the HUD to practice.";
    }
    ui.overlay("over").querySelector("[data-over-score]").textContent = String(state.score);
    ui.overlay("over").querySelector("[data-over-moves]").textContent = String(Math.max(0, state.moves));
    ui.overlay("over").querySelector("[data-over-best]").textContent = String(progress.bestScore || 0);
    updateOverlayState();
  }

  function checkEnd() {
    if (goalsMet(level, state)) { endLevel(true); return true; }
    if (state.moves <= 0) { endLevel(false); return true; }
    return false;
  }

  function afterBoardChange(spawned = []) {
    const spawnedSet = new Set(spawned.map(([r, c]) => r + "," + c));
    if (!hasValidMove(state.board)) {
      shuffleBoard(state.board, level.colors, rand);
      toast("No moves left - board shuffled");
    }
    renderAll(spawnedSet);
    persistProgress();
    if (!checkEnd()) resetIdle();
  }

  function applyPop(group, tapR, tapC) {
    if (busy || !state || isFrozen()) return;
    if (group.length < 2) return;
    busy = true;
    clearTimeout(idleTimer);
    hintCells = [];
    const power = powerForGroup(group.length);
    const gained = scoreForGroup(group.length);
    for (const [r, c] of group) {
      const cell = state.board[r][c];
      if (cell && !cell.power) state.collected[cell.color] = (state.collected[cell.color] || 0) + 1;
      state.board[r][c] = null;
    }
    if (power) state.board[tapR][tapC] = { color: randomColorId(rand, level.colors), power, id: Math.random().toString(36).slice(2, 10) };
    state.score += gained;
    state.moves = Math.max(0, state.moves - 1);
    // animate pop by briefly rendering popped state
    renderHUD();
    // mark pop cells
    for (const [r, c] of group) {
      if (power && r === tapR && c === tapC) continue;
      const btn = gridEl.querySelector(`[data-cell="${r * 9 + c}"]`);
      if (btn) btn.classList.add("is-pop");
    }
    clearTimeout(animTimer);
    animTimer = setTimeout(() => {
      if (destroyed) return;
      const spawned = collapseBoard(state.board, level.colors, rand);
      busy = false;
      afterBoardChange(spawned);
    }, 170);
  }

  function applyPower(r, c) {
    if (busy || !state || isFrozen()) return;
    const cell = state.board[r][c];
    if (!cell || !cell.power) return;
    busy = true;
    clearTimeout(idleTimer);
    hintCells = [];
    const targets = new Set();
    if (cell.power === "rocket") {
      let rowCount = 0, colCount = 0;
      for (let i = 0; i < 9; i++) { if (state.board[r][i]) rowCount++; if (state.board[i][c]) colCount++; }
      const clearRow = rowCount >= colCount;
      for (let i = 0; i < 9; i++) {
        const rr = clearRow ? r : i;
        const cc = clearRow ? i : c;
        if (state.board[rr][cc]) targets.add(rr + "," + cc);
      }
    } else if (cell.power === "bomb") {
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        const nr = r + dr, nc = c + dc;
        if (inBounds(state.board, nr, nc) && state.board[nr][nc]) targets.add(nr + "," + nc);
      }
    } else if (cell.power === "rainbow") {
      // clear most common color on board; fallback to tapped color
      const counts = {};
      for (let rr = 0; rr < 9; rr++) for (let cc = 0; cc < 9; cc++) {
        const t = state.board[rr][cc];
        if (t && !t.power) counts[t.color] = (counts[t.color] || 0) + 1;
      }
      let targetColor = cell.color;
      let best = -1;
      for (const [k, v] of Object.entries(counts)) if (v > best) { best = v; targetColor = k; }
      for (let rr = 0; rr < 9; rr++) for (let cc = 0; cc < 9; cc++) {
        const t = state.board[rr][cc];
        if (t && !t.power && t.color === targetColor) targets.add(rr + "," + cc);
      }
      targets.add(r + "," + c);
    }
    let gained = 0;
    for (const key of targets) {
      const [rr, cc] = key.split(",").map(Number);
      const t = state.board[rr][cc];
      if (!t) continue;
      if (!t.power) { state.collected[t.color] = (state.collected[t.color] || 0) + 1; gained += 10; }
      else gained += 30;
      state.board[rr][cc] = null;
    }
    state.score += gained;
    state.moves = Math.max(0, state.moves - 1);
    renderHUD();
    for (const key of targets) {
      const [rr, cc] = key.split(",").map(Number);
      const btn = gridEl.querySelector(`[data-cell="${rr * 9 + cc}"]`);
      if (btn) btn.classList.add("is-pop");
    }
    clearTimeout(animTimer);
    animTimer = setTimeout(() => {
      if (destroyed) return;
      const spawned = collapseBoard(state.board, level.colors, rand);
      busy = false;
      afterBoardChange(spawned);
    }, 180);
  }

  function handleCellTap(r, c) {
    if (destroyed || busy || isFrozen() || !state) return;
    const cell = state.board[r][c];
    if (!cell) return;
    resetIdle();
    if (cell.power) { applyPower(r, c); return; }
    const group = floodGroup(state.board, r, c);
    if (group.length < 2) {
      const btn = gridEl.querySelector(`[data-cell="${r * 9 + c}"]`);
      if (btn) { btn.classList.remove("is-shake"); void btn.offsetWidth; btn.classList.add("is-shake"); }
      return;
    }
    applyPop(group, r, c);
  }

  function newStateForLevel(lvl) {
    const r = mulberry32((lvl.seed || lvl.id) + Math.floor(Math.random() * 10000));
    // use deterministic base seed mixed with time for replay variety
    rand = r;
    const board = createBoard(9, 9, lvl.colors, rand);
    // avoid starting with no moves
    for (let i = 0; i < 20 && !hasValidMove(board); i++) shuffleBoard(board, lvl.colors, rand);
    return {
      board,
      score: 0,
      moves: lvl.moves,
      collected: Object.fromEntries(COLORS.map((c) => [c.id, 0])),
    };
  }

  function loadLevel(n) {
    levelNum = Math.max(1, Math.floor(n));
    level = getLevel(levelNum);
    state = newStateForLevel(level);
    overOpen = false; overData = null;
    helpOpen = false; cheatsOpen = false; pauseOpen = false;
    busy = false;
    hintCells = [];
    clearTimeout(animTimer);
    renderAll();
    resetIdle();
  }

  function doRestart() {
    overOpen = false; overData = null;
    closeOverlays();
    loadLevel(levelNum);
  }

  function doHint() {
    if (isFrozen() || busy || !state) return;
    hintCells = findHintGroup(state.board);
    paintHints();
    if (hintCells.length) toast("Hint highlighted");
    else toast("No moves available");
  }

  function doShuffle() {
    if (isFrozen() || busy || !state) return;
    shuffleBoard(state.board, level.colors, rand);
    hintCells = [];
    renderAll();
    toast("Board shuffled");
    resetIdle();
  }

  function doCheat(kind) {
    if (!state || busy) return;
    if (kind === "moves") {
      state.moves += 5;
      if (overOpen && overData && !overData.won) { overOpen = false; overData = null; }
      toast("+5 moves");
    } else if (kind === "score") {
      state.score += 500;
      progress.bestScore = Math.max(progress.bestScore || 0, state.score);
      toast("+500 score");
    } else if (kind === "power") {
      const empties = [];
      for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) if (state.board[r][c] && !state.board[r][c].power) empties.push([r, c]);
      if (!empties.length) { toast("No space for power-up"); return; }
      const [r, c] = empties[Math.floor(rand() * empties.length)];
      const powers = ["rocket", "bomb", "rainbow"];
      state.board[r][c].power = powers[Math.floor(rand() * powers.length)];
      toast("Power-up spawned");
    } else if (kind === "clear") {
      const counts = {};
      for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) { const t = state.board[r][c]; if (t && !t.power) counts[t.color] = (counts[t.color] || 0) + 1; }
      const colors = Object.keys(counts);
      if (!colors.length) { toast("No color to clear"); return; }
      const target = colors[Math.floor(rand() * colors.length)];
      let gained = 0;
      for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) {
        const t = state.board[r][c];
        if (t && !t.power && t.color === target) { state.collected[target] = (state.collected[target] || 0) + 1; gained += 10; state.board[r][c] = null; }
      }
      state.score += gained;
      const spawned = collapseBoard(state.board, level.colors, rand);
      toast(`Cleared ${COLOR_BY_ID[target]?.name || target} blocks`);
      afterBoardChange(spawned);
      return;
    } else return;
    renderAll();
    persistProgress();
    if (!checkEnd()) resetIdle();
  }

  function handleAction(act, el) {
    if (act === "help" || act === "help-open") { setOverlay("help"); return; }
    if (act === "help-close") { setOverlay("help", false); return; }
    if (act === "cheats" || act === "cheat-open") { setOverlay("cheats"); return; }
    if (act === "cheat-close") { setOverlay("cheats", false); return; }
    if (act === "pause") { setOverlay("pause"); return; }
    if (act === "resume") { setOverlay("pause", false); return; }
    if (act === "restart") { doRestart(); return; }
    if (act === "exit") { onExit(); return; }
    if (act === "hint") { doHint(); return; }
    if (act === "shuffle") { doShuffle(); return; }
    if (act === "next") {
      if (overOpen && overData && !overData.won) { overOpen = false; overData = null; loadLevel(levelNum); return; }
      overOpen = false; overData = null;
      loadLevel(levelNum + 1);
      return;
    }
    if (act === "replay") { overOpen = false; loadLevel(levelNum); return; }
    if (act === "home") { overOpen = false; loadLevel(1); return; }
  }

  function handleClick(e) {
    if (destroyed) return;
    const cheatAct = e.target.closest("[data-cheatact]");
    if (cheatAct) { doCheat(cheatAct.dataset.cheatact); return; }
    const actionEl = e.target.closest("[data-ui-action],[data-act]");
    if (actionEl) {
      const act = actionEl.dataset.uiAction || actionEl.dataset.act;
      if (actionEl.closest("[data-cell]")) { /* handled below */ }
      else { handleAction(act, actionEl); return; }
    }
    const cellBtn = e.target.closest("[data-cell]");
    if (cellBtn) {
      const r = Number(cellBtn.dataset.r), c = Number(cellBtn.dataset.c);
      if (Number.isFinite(r) && Number.isFinite(c)) handleCellTap(r, c);
    }
  }

  function handleKey(e) {
    if (destroyed) return;
    const tag = e.target && e.target.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || e.isComposing) return;
    const k = e.key.toLower();
    if (k === "h") { e.preventDefault(); setOverlay("help"); return; }
    if (k === "c") { e.preventDefault(); setOverlay("cheats"); return; }
    if (k === "p" || k === "escape") {
      e.preventDefault();
      if (helpOpen) setOverlay("help", false);
      else if (cheatsOpen) setOverlay("cheats", false);
      else if (overOpen) { /* no-op, use buttons */ }
      else setOverlay("pause");
      return;
    }
    if (k === "r" && (e.ctrlKey || e.metaKey)) return;
  }

  root.addEventListener("click", handleClick);
  document.addEventListener("keydown", handleKey);

  loadLevel(levelNum);
  // show help on very first play
  if (!progress.seenHelp) {
    progress.seenHelp = true;
    saveProgress(progress);
    setOverlay("help", true);
  }

  return {
    destroy() {
      destroyed = true;
      clearTimeout(idleTimer);
      clearTimeout(toastTimer);
      clearTimeout(animTimer);
      root.removeEventListener("click", handleClick);
      document.removeEventListener("keydown", handleKey);
      removeGameStyle(META.id);
      root.replaceChildren();
    },
  };
}

/*
  Block Puzzle - polyomino fitting puzzle (singleplayer, Relax mode).
  100 handcrafted/verified levels, 5 tiers. 8x8 board, 16 tetromino pieces.
  Level 101+ uses a deterministic endless generator. Drag/drop, rotate/flip, undo, reset, 3 hints, stars, local progress.
*/
import { iconSVG } from "../JS/icons.js";
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

export const META = {
  id: "block-puzzle",
  name: "Block Puzzle",
  category: "puzzle",
  catLabel: "Puzzle",
  desc: "Fit every polyomino piece onto the board. 100 handcrafted levels, then endless from 101+. Relax mode.",
  bg: ["#fde68a", "#f59e0b"],
  bestKey: "blockPuzzleBest",
};

const STORAGE_KEY = "blockPuzzleProgress_v2";
const LEGACY_STORAGE_KEYS = ["blockPuzzleProgress_v1"];
const SETTINGS_KEY = "blockPuzzleSettings_v1";

const SHAPES = {
  L: [[0, 0], [1, 0], [2, 0], [2, 1]],
  T: [[0, 0], [0, 1], [0, 2], [1, 1]],
  I: [[0, 0], [1, 0], [2, 0], [3, 0]],
  S: [[0, 1], [0, 2], [1, 0], [1, 1]],
};
const COLORS = {
  green: { fill: "#4ade80", dark: "#16a34a", edge: "#166534" },
  red: { fill: "#f87171", dark: "#dc2626", edge: "#991b1b" },
  blue: { fill: "#60a5fa", dark: "#2563eb", edge: "#1e40af" },
  yellow: { fill: "#facc15", dark: "#ca8a04", edge: "#854d0e" },
};
const PATTERNS = {
  green: "dots",
  red: "diamond",
  blue: "ring",
  yellow: "star",
};

function norm(cells) {
  let minR = Math.min(...cells.map((c) => c[0]));
  let minC = Math.min(...cells.map((c) => c[1]));
  const n = cells.map(([r, c]) => [r - minR, c - minC]);
  n.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  return n;
}
function rot90(cells) { return norm(cells.map(([r, c]) => [c, -r])); }
function flipH(cells) { return norm(cells.map(([r, c]) => [r, -c])); }
function transform(cells, rot, flip) {
  let c = cells.map((x) => x.slice());
  if (flip) c = flipH(c);
  const r = ((rot % 4) + 4) % 4;
  for (let i = 0; i < r; i++) c = rot90(c);
  return norm(c);
}

const PIECES = [];
for (const color of ["green", "red", "blue", "yellow"]) {
  for (const [sname, cells] of Object.entries(SHAPES)) {
    const id = `${color[0].toUpperCase()}${sname}`;
    PIECES.push({ id, color, shape: sname, base: norm(cells) });
  }
}
const PIECE_BY_ID = Object.fromEntries(PIECES.map((p) => [p.id, p]));

// 100 handcrafted verified levels. Each solution is a complete 8x8 tiling; locked pieces are pre-placed.
// Level 101+ is generated endlessly by generateEndlessLevel(n).
const LEVELS = [
  {"id":1,"tier":"Beginner","board":{"w":8,"h":8},"lockedPieces":[{"id":"GL","x":4,"y":5,"rot":3,"flip":1},{"id":"GT","x":3,"y":1,"rot":0,"flip":0},{"id":"GI","x":4,"y":0,"rot":1,"flip":0},{"id":"RL","x":0,"y":6,"rot":1,"flip":1},{"id":"RT","x":2,"y":1,"rot":3,"flip":0},{"id":"RI","x":0,"y":1,"rot":0,"flip":0},{"id":"RS","x":0,"y":5,"rot":0,"flip":1},{"id":"BL","x":6,"y":5,"rot":0,"flip":1},{"id":"BT","x":6,"y":2,"rot":1,"flip":0},{"id":"BI","x":1,"y":1,"rot":0,"flip":0},{"id":"YL","x":3,"y":6,"rot":3,"flip":0},{"id":"YT","x":4,"y":3,"rot":2,"flip":0},{"id":"YI","x":0,"y":0,"rot":1,"flip":0},{"id":"YS","x":2,"y":3,"rot":0,"flip":0}],"trayPieces":["GS","BS"],"parTimeSec":40,"solution":[{"id":"GS","x":5,"y":1,"rot":0,"flip":0},{"id":"BS","x":2,"y":5,"rot":0,"flip":1}]},
  {"id":2,"tier":"Beginner","board":{"w":8,"h":8},"lockedPieces":[{"id":"GL","x":3,"y":6,"rot":1,"flip":0},{"id":"GI","x":0,"y":0,"rot":1,"flip":0},{"id":"GS","x":0,"y":2,"rot":0,"flip":1},{"id":"RL","x":6,"y":5,"rot":2,"flip":0},{"id":"RT","x":0,"y":5,"rot":3,"flip":0},{"id":"RI","x":4,"y":1,"rot":1,"flip":0},{"id":"RS","x":4,"y":2,"rot":0,"flip":0},{"id":"BL","x":4,"y":6,"rot":3,"flip":0},{"id":"BT","x":2,"y":4,"rot":0,"flip":0},{"id":"BS","x":0,"y":3,"rot":1,"flip":0},{"id":"YL","x":1,"y":5,"rot":0,"flip":1},{"id":"YT","x":6,"y":2,"rot":1,"flip":0},{"id":"YI","x":0,"y":1,"rot":1,"flip":0},{"id":"YS","x":4,"y":4,"rot":0,"flip":0}],"trayPieces":["GT","BI"],"parTimeSec":40,"solution":[{"id":"GT","x":2,"y":2,"rot":0,"flip":0},{"id":"BI","x":4,"y":0,"rot":1,"flip":0}]},
  {"id":3,"tier":"Beginner","board":{"w":8,"h":8},"lockedPieces":[{"id":"GT","x":4,"y":1,"rot":0,"flip":0},{"id":"GI","x":0,"y":1,"rot":0,"flip":0},{"id":"GS","x":3,"y":3,"rot":0,"flip":0},{"id":"RL","x":0,"y":6,"rot":1,"flip":1},{"id":"RT","x":5,"y":3,"rot":2,"flip":0},{"id":"RI","x":0,"y":0,"rot":1,"flip":0},{"id":"RS","x":0,"y":5,"rot":0,"flip":1},{"id":"BL","x":3,"y":6,"rot":3,"flip":0},{"id":"BT","x":6,"y":1,"rot":1,"flip":0},{"id":"BI","x":1,"y":1,"rot":0,"flip":0},{"id":"YL","x":4,"y":5,"rot":3,"flip":1},{"id":"YT","x":2,"y":2,"rot":3,"flip":0},{"id":"YI","x":4,"y":0,"rot":1,"flip":0},{"id":"YS","x":2,"y":1,"rot":0,"flip":1}],"trayPieces":["GL","BS"],"parTimeSec":40,"solution":[{"id":"GL","x":6,"y":5,"rot":0,"flip":1},{"id":"BS","x":2,"y":5,"rot":0,"flip":1}]},
  {"id":4,"tier":"Beginner","board":{"w":8,"h":8},"lockedPieces":[{"id":"GL","x":0,"y":6,"rot":1,"flip":1},{"id":"GI","x":1,"y":1,"rot":0,"flip":0},{"id":"GS","x":4,"y":1,"rot":0,"flip":0},{"id":"RL","x":6,"y":5,"rot":0,"flip":1},{"id":"RT","x":4,"y":3,"rot":0,"flip":0},{"id":"RI","x":0,"y":0,"rot":1,"flip":0},{"id":"RS","x":0,"y":5,"rot":0,"flip":1},{"id":"BT","x":2,"y":2,"rot":3,"flip":0},{"id":"BI","x":0,"y":1,"rot":0,"flip":0},{"id":"BS","x":2,"y":4,"rot":0,"flip":0},{"id":"YL","x":4,"y":5,"rot":1,"flip":1},{"id":"YT","x":6,"y":1,"rot":1,"flip":0},{"id":"YS","x":5,"y":4,"rot":0,"flip":0}],"trayPieces":["GT","BL","YI"],"parTimeSec":60,"solution":[{"id":"GT","x":2,"y":1,"rot":0,"flip":0},{"id":"BL","x":3,"y":6,"rot":1,"flip":1},{"id":"YI","x":4,"y":0,"rot":1,"flip":0}]},
  {"id":5,"tier":"Beginner","board":{"w":8,"h":8},"lockedPieces":[{"id":"GT","x":6,"y":1,"rot":1,"flip":0},{"id":"GI","x":0,"y":1,"rot":0,"flip":0},{"id":"RL","x":6,"y":5,"rot":0,"flip":1},{"id":"RT","x":4,"y":1,"rot":0,"flip":0},{"id":"RS","x":0,"y":5,"rot":0,"flip":1},{"id":"BL","x":4,"y":5,"rot":3,"flip":1},{"id":"BT","x":5,"y":3,"rot":2,"flip":0},{"id":"BI","x":1,"y":1,"rot":0,"flip":0},{"id":"BS","x":3,"y":3,"rot":0,"flip":0},{"id":"YL","x":3,"y":6,"rot":3,"flip":0},{"id":"YT","x":2,"y":2,"rot":3,"flip":0},{"id":"YI","x":4,"y":0,"rot":1,"flip":0},{"id":"YS","x":2,"y":1,"rot":0,"flip":1}],"trayPieces":["GL","GS","RI"],"parTimeSec":60,"solution":[{"id":"GL","x":0,"y":6,"rot":1,"flip":1},{"id":"GS","x":2,"y":5,"rot":0,"flip":1},{"id":"RI","x":0,"y":0,"rot":1,"flip":0}]},
  {"id":6,"tier":"Beginner","board":{"w":8,"h":8},"lockedPieces":[{"id":"GL","x":5,"y":6,"rot":3,"flip":0},{"id":"GT","x":4,"y":3,"rot":1,"flip":0},{"id":"GI","x":0,"y":0,"rot":1,"flip":0},{"id":"GS","x":1,"y":2,"rot":1,"flip":0},{"id":"RL","x":4,"y":5,"rot":3,"flip":0},{"id":"RT","x":6,"y":3,"rot":1,"flip":0},{"id":"BL","x":0,"y":5,"rot":0,"flip":0},{"id":"BT","x":3,"y":4,"rot":3,"flip":0},{"id":"BS","x":6,"y":1,"rot":1,"flip":1},{"id":"YL","x":2,"y":6,"rot":1,"flip":1},{"id":"YT","x":1,"y":4,"rot":3,"flip":0},{"id":"YI","x":1,"y":1,"rot":1,"flip":0},{"id":"YS","x":2,"y":2,"rot":0,"flip":1}],"trayPieces":["RI","RS","BI"],"parTimeSec":60,"solution":[{"id":"RI","x":4,"y":0,"rot":1,"flip":0},{"id":"RS","x":4,"y":1,"rot":0,"flip":0},{"id":"BI","x":0,"y":1,"rot":0,"flip":0}]},
  {"id":7,"tier":"Beginner","board":{"w":8,"h":8},"lockedPieces":[{"id":"GL","x":6,"y":5,"rot":0,"flip":1},{"id":"GT","x":4,"y":3,"rot":1,"flip":0},{"id":"GI","x":0,"y":1,"rot":1,"flip":0},{"id":"GS","x":6,"y":3,"rot":1,"flip":1},{"id":"RL","x":3,"y":6,"rot":1,"flip":1},{"id":"RT","x":5,"y":2,"rot":0,"flip":0},{"id":"RI","x":0,"y":0,"rot":1,"flip":0},{"id":"RS","x":0,"y":4,"rot":1,"flip":0},{"id":"BT","x":2,"y":4,"rot":3,"flip":0},{"id":"BS","x":0,"y":2,"rot":1,"flip":0},{"id":"YT","x":1,"y":2,"rot":0,"flip":0},{"id":"YI","x":4,"y":1,"rot":1,"flip":0},{"id":"YS","x":3,"y":2,"rot":1,"flip":1}],"trayPieces":["BL","BI","YL"],"parTimeSec":60,"solution":[{"id":"BL","x":0,"y":6,"rot":1,"flip":1},{"id":"BI","x":4,"y":0,"rot":1,"flip":0},{"id":"YL","x":4,"y":5,"rot":1,"flip":1}]},
  {"id":8,"tier":"Beginner","board":{"w":8,"h":8},"lockedPieces":[{"id":"GL","x":6,"y":5,"rot":0,"flip":1},{"id":"GT","x":6,"y":1,"rot":1,"flip":0},{"id":"GI","x":0,"y":1,"rot":0,"flip":0},{"id":"GS","x":4,"y":1,"rot":0,"flip":0},{"id":"RL","x":3,"y":6,"rot":3,"flip":0},{"id":"RT","x":5,"y":3,"rot":2,"flip":0},{"id":"BL","x":4,"y":5,"rot":3,"flip":1},{"id":"BI","x":0,"y":0,"rot":1,"flip":0},{"id":"BS","x":3,"y":3,"rot":0,"flip":0},{"id":"YL","x":0,"y":6,"rot":1,"flip":1},{"id":"YT","x":2,"y":1,"rot":0,"flip":0},{"id":"YI","x":1,"y":1,"rot":0,"flip":0},{"id":"YS","x":0,"y":5,"rot":0,"flip":1}],"trayPieces":["RI","RS","BT"],"parTimeSec":60,"solution":[{"id":"RI","x":4,"y":0,"rot":1,"flip":0},{"id":"RS","x":2,"y":5,"rot":0,"flip":1},{"id":"BT","x":2,"y":2,"rot":3,"flip":0}]},
  {"id":9,"tier":"Beginner","board":{"w":8,"h":8},"lockedPieces":[{"id":"GT","x":0,"y":4,"rot":1,"flip":0},{"id":"GI","x":1,"y":1,"rot":1,"flip":0},{"id":"RL","x":4,"y":5,"rot":1,"flip":1},{"id":"RT","x":6,"y":1,"rot":1,"flip":0},{"id":"RI","x":0,"y":1,"rot":0,"flip":0},{"id":"RS","x":2,"y":2,"rot":0,"flip":1},{"id":"BL","x":0,"y":6,"rot":1,"flip":1},{"id":"BI","x":4,"y":0,"rot":1,"flip":0},{"id":"BS","x":2,"y":4,"rot":1,"flip":1},{"id":"YL","x":6,"y":5,"rot":0,"flip":1},{"id":"YI","x":0,"y":0,"rot":1,"flip":0},{"id":"YS","x":1,"y":2,"rot":1,"flip":0}],"trayPieces":["GL","GS","BT","YT"],"parTimeSec":80,"solution":[{"id":"GL","x":3,"y":6,"rot":1,"flip":1},{"id":"GS","x":4,"y":1,"rot":0,"flip":0},{"id":"BT","x":6,"y":3,"rot":3,"flip":0},{"id":"YT","x":4,"y":3,"rot":1,"flip":0}]},
  {"id":10,"tier":"Beginner","board":{"w":8,"h":8},"lockedPieces":[{"id":"GL","x":0,"y":6,"rot":1,"flip":1},{"id":"GT","x":2,"y":1,"rot":0,"flip":0},{"id":"GI","x":0,"y":0,"rot":1,"flip":0},{"id":"RL","x":3,"y":6,"rot":3,"flip":0},{"id":"RI","x":1,"y":1,"rot":0,"flip":0},{"id":"BL","x":6,"y":5,"rot":0,"flip":1},{"id":"BI","x":4,"y":0,"rot":1,"flip":0},{"id":"BS","x":4,"y":1,"rot":0,"flip":0},{"id":"YL","x":4,"y":5,"rot":3,"flip":1},{"id":"YT","x":6,"y":1,"rot":1,"flip":0},{"id":"YI","x":0,"y":1,"rot":0,"flip":0},{"id":"YS","x":2,"y":5,"rot":0,"flip":1}],"trayPieces":["GS","RT","RS","BT"],"parTimeSec":80,"solution":[{"id":"GS","x":3,"y":3,"rot":0,"flip":0},{"id":"RT","x":2,"y":2,"rot":3,"flip":0},{"id":"RS","x":0,"y":5,"rot":0,"flip":1},{"id":"BT","x":5,"y":3,"rot":2,"flip":0}]},
  {"id":11,"tier":"Beginner","board":{"w":8,"h":8},"lockedPieces":[{"id":"GL","x":4,"y":5,"rot":3,"flip":0},{"id":"GT","x":0,"y":4,"rot":0,"flip":0},{"id":"GI","x":0,"y":0,"rot":0,"flip":0},{"id":"RL","x":5,"y":6,"rot":3,"flip":0},{"id":"RT","x":0,"y":5,"rot":3,"flip":0},{"id":"RI","x":1,"y":0,"rot":0,"flip":0},{"id":"RS","x":4,"y":0,"rot":1,"flip":0},{"id":"BL","x":1,"y":5,"rot":0,"flip":1},{"id":"BT","x":5,"y":0,"rot":0,"flip":0},{"id":"BI","x":2,"y":0,"rot":0,"flip":0},{"id":"BS","x":3,"y":4,"rot":0,"flip":1},{"id":"YI","x":3,"y":0,"rot":0,"flip":0}],"trayPieces":["GS","YL","YT","YS"],"parTimeSec":80,"solution":[{"id":"GS","x":6,"y":3,"rot":1,"flip":0},{"id":"YL","x":3,"y":5,"rot":0,"flip":0},{"id":"YT","x":6,"y":1,"rot":1,"flip":0},{"id":"YS","x":4,"y":2,"rot":1,"flip":0}]},
  {"id":12,"tier":"Beginner","board":{"w":8,"h":8},"lockedPieces":[{"id":"GL","x":4,"y":6,"rot":3,"flip":0},{"id":"GT","x":0,"y":5,"rot":3,"flip":0},{"id":"GI","x":0,"y":0,"rot":1,"flip":0},{"id":"GS","x":0,"y":3,"rot":1,"flip":0},{"id":"RL","x":3,"y":6,"rot":1,"flip":0},{"id":"RI","x":4,"y":1,"rot":1,"flip":0},{"id":"RS","x":4,"y":2,"rot":0,"flip":0},{"id":"BL","x":1,"y":5,"rot":0,"flip":1},{"id":"YL","x":6,"y":5,"rot":2,"flip":0},{"id":"YT","x":6,"y":2,"rot":1,"flip":0},{"id":"YI","x":0,"y":1,"rot":1,"flip":0},{"id":"YS","x":2,"y":4,"rot":0,"flip":1}],"trayPieces":["RT","BT","BI","BS"],"parTimeSec":80,"solution":[{"id":"RT","x":2,"y":2,"rot":0,"flip":0},{"id":"BT","x":4,"y":4,"rot":0,"flip":0},{"id":"BI","x":4,"y":0,"rot":1,"flip":0},{"id":"BS","x":0,"y":2,"rot":0,"flip":1}]},
  {"id":13,"tier":"Beginner","board":{"w":8,"h":8},"lockedPieces":[{"id":"GT","x":3,"y":1,"rot":0,"flip":0},{"id":"GI","x":4,"y":0,"rot":1,"flip":0},{"id":"GS","x":5,"y":1,"rot":0,"flip":0},{"id":"RL","x":0,"y":6,"rot":1,"flip":1},{"id":"RI","x":0,"y":1,"rot":0,"flip":0},{"id":"RS","x":0,"y":5,"rot":0,"flip":1},{"id":"BL","x":6,"y":5,"rot":0,"flip":1},{"id":"BT","x":6,"y":2,"rot":1,"flip":0},{"id":"BI","x":1,"y":1,"rot":0,"flip":0},{"id":"BS","x":2,"y":5,"rot":0,"flip":1},{"id":"YT","x":4,"y":3,"rot":2,"flip":0},{"id":"YS","x":2,"y":3,"rot":0,"flip":0}],"trayPieces":["GL","RT","YL","YI"],"parTimeSec":80,"solution":[{"id":"GL","x":4,"y":5,"rot":3,"flip":1},{"id":"RT","x":2,"y":1,"rot":3,"flip":0},{"id":"YL","x":3,"y":6,"rot":3,"flip":0},{"id":"YI","x":0,"y":0,"rot":1,"flip":0}]},
  {"id":14,"tier":"Beginner","board":{"w":8,"h":8},"lockedPieces":[{"id":"GT","x":2,"y":2,"rot":0,"flip":0},{"id":"GI","x":0,"y":0,"rot":1,"flip":0},{"id":"GS","x":0,"y":2,"rot":0,"flip":1},{"id":"RL","x":6,"y":5,"rot":2,"flip":0},{"id":"RT","x":0,"y":5,"rot":3,"flip":0},{"id":"RI","x":4,"y":1,"rot":1,"flip":0},{"id":"RS","x":4,"y":2,"rot":0,"flip":0},{"id":"BL","x":4,"y":6,"rot":3,"flip":0},{"id":"BT","x":2,"y":4,"rot":0,"flip":0},{"id":"BI","x":4,"y":0,"rot":1,"flip":0},{"id":"YL","x":1,"y":5,"rot":0,"flip":1},{"id":"YS","x":4,"y":4,"rot":0,"flip":0}],"trayPieces":["GL","BS","YT","YI"],"parTimeSec":80,"solution":[{"id":"GL","x":3,"y":6,"rot":1,"flip":0},{"id":"BS","x":0,"y":3,"rot":1,"flip":0},{"id":"YT","x":6,"y":2,"rot":1,"flip":0},{"id":"YI","x":0,"y":1,"rot":1,"flip":0}]},
  {"id":15,"tier":"Beginner","board":{"w":8,"h":8},"lockedPieces":[{"id":"GL","x":6,"y":5,"rot":0,"flip":1},{"id":"GT","x":4,"y":1,"rot":0,"flip":0},{"id":"GI","x":0,"y":1,"rot":0,"flip":0},{"id":"GS","x":3,"y":3,"rot":0,"flip":0},{"id":"RL","x":0,"y":6,"rot":1,"flip":1},{"id":"RT","x":5,"y":3,"rot":2,"flip":0},{"id":"RI","x":0,"y":0,"rot":1,"flip":0},{"id":"RS","x":0,"y":5,"rot":0,"flip":1},{"id":"BI","x":1,"y":1,"rot":0,"flip":0},{"id":"BS","x":2,"y":5,"rot":0,"flip":1},{"id":"YL","x":4,"y":5,"rot":3,"flip":1},{"id":"YT","x":2,"y":2,"rot":3,"flip":0}],"trayPieces":["BL","BT","YI","YS"],"parTimeSec":80,"solution":[{"id":"BL","x":3,"y":6,"rot":3,"flip":0},{"id":"BT","x":6,"y":1,"rot":1,"flip":0},{"id":"YI","x":4,"y":0,"rot":1,"flip":0},{"id":"YS","x":2,"y":1,"rot":0,"flip":1}]},
  {"id":16,"tier":"Intermediate","board":{"w":8,"h":8},"lockedPieces":[{"id":"GT","x":2,"y":1,"rot":0,"flip":0},{"id":"GI","x":1,"y":1,"rot":0,"flip":0},{"id":"GS","x":4,"y":1,"rot":0,"flip":0},{"id":"RL","x":6,"y":5,"rot":0,"flip":1},{"id":"RT","x":4,"y":3,"rot":0,"flip":0},{"id":"BL","x":3,"y":6,"rot":1,"flip":1},{"id":"BT","x":2,"y":2,"rot":3,"flip":0},{"id":"BI","x":0,"y":1,"rot":0,"flip":0},{"id":"YL","x":4,"y":5,"rot":1,"flip":1},{"id":"YI","x":4,"y":0,"rot":1,"flip":0},{"id":"YS","x":5,"y":4,"rot":0,"flip":0}],"trayPieces":["GL","RI","RS","BS","YT"],"parTimeSec":100,"solution":[{"id":"GL","x":0,"y":6,"rot":1,"flip":1},{"id":"RI","x":0,"y":0,"rot":1,"flip":0},{"id":"RS","x":0,"y":5,"rot":0,"flip":1},{"id":"BS","x":2,"y":4,"rot":0,"flip":0},{"id":"YT","x":6,"y":1,"rot":1,"flip":0}]},
  {"id":17,"tier":"Intermediate","board":{"w":8,"h":8},"lockedPieces":[{"id":"GL","x":0,"y":6,"rot":1,"flip":1},{"id":"GT","x":6,"y":1,"rot":1,"flip":0},{"id":"GI","x":0,"y":1,"rot":0,"flip":0},{"id":"GS","x":2,"y":5,"rot":0,"flip":1},{"id":"RI","x":0,"y":0,"rot":1,"flip":0},{"id":"BL","x":4,"y":5,"rot":3,"flip":1},{"id":"BT","x":5,"y":3,"rot":2,"flip":0},{"id":"BI","x":1,"y":1,"rot":0,"flip":0},{"id":"BS","x":3,"y":3,"rot":0,"flip":0},{"id":"YT","x":2,"y":2,"rot":3,"flip":0},{"id":"YS","x":2,"y":1,"rot":0,"flip":1}],"trayPieces":["RL","RT","RS","YL","YI"],"parTimeSec":100,"solution":[{"id":"RL","x":6,"y":5,"rot":0,"flip":1},{"id":"RT","x":4,"y":1,"rot":0,"flip":0},{"id":"RS","x":0,"y":5,"rot":0,"flip":1},{"id":"YL","x":3,"y":6,"rot":3,"flip":0},{"id":"YI","x":4,"y":0,"rot":1,"flip":0}]},
  {"id":18,"tier":"Intermediate","board":{"w":8,"h":8},"lockedPieces":[{"id":"GL","x":5,"y":6,"rot":3,"flip":0},{"id":"GT","x":4,"y":3,"rot":1,"flip":0},{"id":"GS","x":1,"y":2,"rot":1,"flip":0},{"id":"RT","x":6,"y":3,"rot":1,"flip":0},{"id":"RS","x":4,"y":1,"rot":0,"flip":0},{"id":"BT","x":3,"y":4,"rot":3,"flip":0},{"id":"BI","x":0,"y":1,"rot":0,"flip":0},{"id":"BS","x":6,"y":1,"rot":1,"flip":1},{"id":"YT","x":1,"y":4,"rot":3,"flip":0},{"id":"YI","x":1,"y":1,"rot":1,"flip":0},{"id":"YS","x":2,"y":2,"rot":0,"flip":1}],"trayPieces":["GI","RL","RI","BL","YL"],"parTimeSec":100,"solution":[{"id":"GI","x":0,"y":0,"rot":1,"flip":0},{"id":"RL","x":4,"y":5,"rot":3,"flip":0},{"id":"RI","x":4,"y":0,"rot":1,"flip":0},{"id":"BL","x":0,"y":5,"rot":0,"flip":0},{"id":"YL","x":2,"y":6,"rot":1,"flip":1}]},
  {"id":19,"tier":"Intermediate","board":{"w":8,"h":8},"lockedPieces":[{"id":"GL","x":6,"y":5,"rot":0,"flip":1},{"id":"RT","x":5,"y":2,"rot":0,"flip":0},{"id":"RI","x":0,"y":0,"rot":1,"flip":0},{"id":"RS","x":0,"y":4,"rot":1,"flip":0},{"id":"BL","x":0,"y":6,"rot":1,"flip":1},{"id":"BT","x":2,"y":4,"rot":3,"flip":0},{"id":"BS","x":0,"y":2,"rot":1,"flip":0},{"id":"YT","x":1,"y":2,"rot":0,"flip":0},{"id":"YI","x":4,"y":1,"rot":1,"flip":0},{"id":"YS","x":3,"y":2,"rot":1,"flip":1}],"trayPieces":["GT","GI","GS","RL","BI","YL"],"parTimeSec":120,"solution":[{"id":"GT","x":4,"y":3,"rot":1,"flip":0},{"id":"GI","x":0,"y":1,"rot":1,"flip":0},{"id":"GS","x":6,"y":3,"rot":1,"flip":1},{"id":"RL","x":3,"y":6,"rot":1,"flip":1},{"id":"BI","x":4,"y":0,"rot":1,"flip":0},{"id":"YL","x":4,"y":5,"rot":1,"flip":1}]},
  {"id":20,"tier":"Intermediate","board":{"w":8,"h":8},"lockedPieces":[{"id":"GT","x":6,"y":1,"rot":1,"flip":0},{"id":"GI","x":0,"y":1,"rot":0,"flip":0},{"id":"GS","x":4,"y":1,"rot":0,"flip":0},{"id":"RL","x":3,"y":6,"rot":3,"flip":0},{"id":"RT","x":5,"y":3,"rot":2,"flip":0},{"id":"RS","x":2,"y":5,"rot":0,"flip":1},{"id":"BT","x":2,"y":2,"rot":3,"flip":0},{"id":"BS","x":3,"y":3,"rot":0,"flip":0},{"id":"YL","x":0,"y":6,"rot":1,"flip":1},{"id":"YT","x":2,"y":1,"rot":0,"flip":0}],"trayPieces":["GL","RI","BL","BI","YI","YS"],"parTimeSec":120,"solution":[{"id":"GL","x":6,"y":5,"rot":0,"flip":1},{"id":"RI","x":4,"y":0,"rot":1,"flip":0},{"id":"BL","x":4,"y":5,"rot":3,"flip":1},{"id":"BI","x":0,"y":0,"rot":1,"flip":0},{"id":"YI","x":1,"y":1,"rot":0,"flip":0},{"id":"YS","x":0,"y":5,"rot":0,"flip":1}]},
  {"id":21,"tier":"Intermediate","board":{"w":8,"h":8},"lockedPieces":[{"id":"GL","x":3,"y":6,"rot":1,"flip":1},{"id":"GT","x":0,"y":4,"rot":1,"flip":0},{"id":"RI","x":0,"y":1,"rot":0,"flip":0},{"id":"RS","x":2,"y":2,"rot":0,"flip":1},{"id":"BL","x":0,"y":6,"rot":1,"flip":1},{"id":"BT","x":6,"y":3,"rot":3,"flip":0},{"id":"BS","x":2,"y":4,"rot":1,"flip":1},{"id":"YL","x":6,"y":5,"rot":0,"flip":1},{"id":"YT","x":4,"y":3,"rot":1,"flip":0},{"id":"YS","x":1,"y":2,"rot":1,"flip":0}],"trayPieces":["GI","GS","RL","RT","BI","YI"],"parTimeSec":120,"solution":[{"id":"GI","x":1,"y":1,"rot":1,"flip":0},{"id":"GS","x":4,"y":1,"rot":0,"flip":0},{"id":"RL","x":4,"y":5,"rot":1,"flip":1},{"id":"RT","x":6,"y":1,"rot":1,"flip":0},{"id":"BI","x":4,"y":0,"rot":1,"flip":0},{"id":"YI","x":0,"y":0,"rot":1,"flip":0}]},
  {"id":22,"tier":"Intermediate","board":{"w":8,"h":8},"lockedPieces":[{"id":"GL","x":0,"y":6,"rot":1,"flip":1},{"id":"GI","x":0,"y":0,"rot":1,"flip":0},{"id":"GS","x":3,"y":3,"rot":0,"flip":0},{"id":"RL","x":3,"y":6,"rot":3,"flip":0},{"id":"RT","x":2,"y":2,"rot":3,"flip":0},{"id":"BT","x":5,"y":3,"rot":2,"flip":0},{"id":"BS","x":4,"y":1,"rot":0,"flip":0},{"id":"YL","x":4,"y":5,"rot":3,"flip":1},{"id":"YI","x":0,"y":1,"rot":0,"flip":0},{"id":"YS","x":2,"y":5,"rot":0,"flip":1}],"trayPieces":["GT","RI","RS","BL","BI","YT"],"parTimeSec":120,"solution":[{"id":"GT","x":2,"y":1,"rot":0,"flip":0},{"id":"RI","x":1,"y":1,"rot":0,"flip":0},{"id":"RS","x":0,"y":5,"rot":0,"flip":1},{"id":"BL","x":6,"y":5,"rot":0,"flip":1},{"id":"BI","x":4,"y":0,"rot":1,"flip":0},{"id":"YT","x":6,"y":1,"rot":1,"flip":0}]},
  {"id":23,"tier":"Intermediate","board":{"w":8,"h":8},"lockedPieces":[{"id":"GL","x":4,"y":5,"rot":3,"flip":0},{"id":"GT","x":0,"y":4,"rot":0,"flip":0},{"id":"GS","x":6,"y":3,"rot":1,"flip":0},{"id":"RT","x":0,"y":5,"rot":3,"flip":0},{"id":"RI","x":1,"y":0,"rot":0,"flip":0},{"id":"BL","x":1,"y":5,"rot":0,"flip":1},{"id":"BT","x":5,"y":0,"rot":0,"flip":0},{"id":"YL","x":3,"y":5,"rot":0,"flip":0},{"id":"YI","x":3,"y":0,"rot":0,"flip":0}],"trayPieces":["GI","RL","RS","BI","BS","YT","YS"],"parTimeSec":140,"solution":[{"id":"GI","x":0,"y":0,"rot":0,"flip":0},{"id":"RL","x":5,"y":6,"rot":3,"flip":0},{"id":"RS","x":4,"y":0,"rot":1,"flip":0},{"id":"BI","x":2,"y":0,"rot":0,"flip":0},{"id":"BS","x":3,"y":4,"rot":0,"flip":1},{"id":"YT","x":6,"y":1,"rot":1,"flip":0},{"id":"YS","x":4,"y":2,"rot":1,"flip":0}]},
  {"id":24,"tier":"Intermediate","board":{"w":8,"h":8},"lockedPieces":[{"id":"GL","x":4,"y":6,"rot":3,"flip":0},{"id":"GT","x":0,"y":5,"rot":3,"flip":0},{"id":"GI","x":0,"y":0,"rot":1,"flip":0},{"id":"RT","x":2,"y":2,"rot":0,"flip":0},{"id":"BL","x":1,"y":5,"rot":0,"flip":1},{"id":"BT","x":4,"y":4,"rot":0,"flip":0},{"id":"YL","x":6,"y":5,"rot":2,"flip":0},{"id":"YT","x":6,"y":2,"rot":1,"flip":0},{"id":"YS","x":2,"y":4,"rot":0,"flip":1}],"trayPieces":["GS","RL","RI","RS","BI","BS","YI"],"parTimeSec":140,"solution":[{"id":"GS","x":0,"y":3,"rot":1,"flip":0},{"id":"RL","x":3,"y":6,"rot":1,"flip":0},{"id":"RI","x":4,"y":1,"rot":1,"flip":0},{"id":"RS","x":4,"y":2,"rot":0,"flip":0},{"id":"BI","x":4,"y":0,"rot":1,"flip":0},{"id":"BS","x":0,"y":2,"rot":0,"flip":1},{"id":"YI","x":0,"y":1,"rot":1,"flip":0}]},
  {"id":25,"tier":"Intermediate","board":{"w":8,"h":8},"lockedPieces":[{"id":"GL","x":4,"y":5,"rot":3,"flip":1},{"id":"GT","x":3,"y":1,"rot":0,"flip":0},{"id":"RT","x":2,"y":1,"rot":3,"flip":0},{"id":"RI","x":0,"y":1,"rot":0,"flip":0},{"id":"RS","x":0,"y":5,"rot":0,"flip":1},{"id":"BL","x":6,"y":5,"rot":0,"flip":1},{"id":"BT","x":6,"y":2,"rot":1,"flip":0},{"id":"YT","x":4,"y":3,"rot":2,"flip":0},{"id":"YI","x":0,"y":0,"rot":1,"flip":0}],"trayPieces":["GI","GS","RL","BI","BS","YL","YS"],"parTimeSec":140,"solution":[{"id":"GI","x":4,"y":0,"rot":1,"flip":0},{"id":"GS","x":5,"y":1,"rot":0,"flip":0},{"id":"RL","x":0,"y":6,"rot":1,"flip":1},{"id":"BI","x":1,"y":1,"rot":0,"flip":0},{"id":"BS","x":2,"y":5,"rot":0,"flip":1},{"id":"YL","x":3,"y":6,"rot":3,"flip":0},{"id":"YS","x":2,"y":3,"rot":0,"flip":0}]},
  {"id":26,"tier":"Intermediate","board":{"w":8,"h":8},"lockedPieces":[{"id":"GL","x":3,"y":6,"rot":1,"flip":0},{"id":"GS","x":0,"y":2,"rot":0,"flip":1},{"id":"RL","x":6,"y":5,"rot":2,"flip":0},{"id":"RI","x":4,"y":1,"rot":1,"flip":0},{"id":"RS","x":4,"y":2,"rot":0,"flip":0},{"id":"BL","x":4,"y":6,"rot":3,"flip":0},{"id":"BI","x":4,"y":0,"rot":1,"flip":0},{"id":"YL","x":1,"y":5,"rot":0,"flip":1},{"id":"YI","x":0,"y":1,"rot":1,"flip":0}],"trayPieces":["GT","GI","RT","BT","BS","YT","YS"],"parTimeSec":140,"solution":[{"id":"GT","x":2,"y":2,"rot":0,"flip":0},{"id":"GI","x":0,"y":0,"rot":1,"flip":0},{"id":"RT","x":0,"y":5,"rot":3,"flip":0},{"id":"BT","x":2,"y":4,"rot":0,"flip":0},{"id":"BS","x":0,"y":3,"rot":1,"flip":0},{"id":"YT","x":6,"y":2,"rot":1,"flip":0},{"id":"YS","x":4,"y":4,"rot":0,"flip":0}]},
  {"id":27,"tier":"Intermediate","board":{"w":8,"h":8},"lockedPieces":[{"id":"GL","x":6,"y":5,"rot":0,"flip":1},{"id":"GT","x":4,"y":1,"rot":0,"flip":0},{"id":"GI","x":0,"y":1,"rot":0,"flip":0},{"id":"GS","x":3,"y":3,"rot":0,"flip":0},{"id":"BL","x":3,"y":6,"rot":3,"flip":0},{"id":"BI","x":1,"y":1,"rot":0,"flip":0},{"id":"BS","x":2,"y":5,"rot":0,"flip":1},{"id":"YS","x":2,"y":1,"rot":0,"flip":1}],"trayPieces":["RL","RT","RI","RS","BT","YL","YT","YI"],"parTimeSec":160,"solution":[{"id":"RL","x":0,"y":6,"rot":1,"flip":1},{"id":"RT","x":5,"y":3,"rot":2,"flip":0},{"id":"RI","x":0,"y":0,"rot":1,"flip":0},{"id":"RS","x":0,"y":5,"rot":0,"flip":1},{"id":"BT","x":6,"y":1,"rot":1,"flip":0},{"id":"YL","x":4,"y":5,"rot":3,"flip":1},{"id":"YT","x":2,"y":2,"rot":3,"flip":0},{"id":"YI","x":4,"y":0,"rot":1,"flip":0}]},
  {"id":28,"tier":"Intermediate","board":{"w":8,"h":8},"lockedPieces":[{"id":"GT","x":2,"y":1,"rot":0,"flip":0},{"id":"GI","x":1,"y":1,"rot":0,"flip":0},{"id":"RT","x":4,"y":3,"rot":0,"flip":0},{"id":"RS","x":0,"y":5,"rot":0,"flip":1},{"id":"BL","x":3,"y":6,"rot":1,"flip":1},{"id":"BT","x":2,"y":2,"rot":3,"flip":0},{"id":"BS","x":2,"y":4,"rot":0,"flip":0},{"id":"YI","x":4,"y":0,"rot":1,"flip":0}],"trayPieces":["GL","GS","RL","RI","BI","YL","YT","YS"],"parTimeSec":160,"solution":[{"id":"GL","x":0,"y":6,"rot":1,"flip":1},{"id":"GS","x":4,"y":1,"rot":0,"flip":0},{"id":"RL","x":6,"y":5,"rot":0,"flip":1},{"id":"RI","x":0,"y":0,"rot":1,"flip":0},{"id":"BI","x":0,"y":1,"rot":0,"flip":0},{"id":"YL","x":4,"y":5,"rot":1,"flip":1},{"id":"YT","x":6,"y":1,"rot":1,"flip":0},{"id":"YS","x":5,"y":4,"rot":0,"flip":0}]},
  {"id":29,"tier":"Intermediate","board":{"w":8,"h":8},"lockedPieces":[{"id":"GI","x":0,"y":1,"rot":0,"flip":0},{"id":"GS","x":2,"y":5,"rot":0,"flip":1},{"id":"RL","x":6,"y":5,"rot":0,"flip":1},{"id":"RT","x":4,"y":1,"rot":0,"flip":0},{"id":"RI","x":0,"y":0,"rot":1,"flip":0},{"id":"BL","x":4,"y":5,"rot":3,"flip":1},{"id":"YI","x":4,"y":0,"rot":1,"flip":0},{"id":"YS","x":2,"y":1,"rot":0,"flip":1}],"trayPieces":["GL","GT","RS","BT","BI","BS","YL","YT"],"parTimeSec":160,"solution":[{"id":"GL","x":0,"y":6,"rot":1,"flip":1},{"id":"GT","x":6,"y":1,"rot":1,"flip":0},{"id":"RS","x":0,"y":5,"rot":0,"flip":1},{"id":"BT","x":5,"y":3,"rot":2,"flip":0},{"id":"BI","x":1,"y":1,"rot":0,"flip":0},{"id":"BS","x":3,"y":3,"rot":0,"flip":0},{"id":"YL","x":3,"y":6,"rot":3,"flip":0},{"id":"YT","x":2,"y":2,"rot":3,"flip":0}]},
  {"id":30,"tier":"Intermediate","board":{"w":8,"h":8},"lockedPieces":[{"id":"GL","x":5,"y":6,"rot":3,"flip":0},{"id":"GI","x":0,"y":0,"rot":1,"flip":0},{"id":"GS","x":1,"y":2,"rot":1,"flip":0},{"id":"RT","x":6,"y":3,"rot":1,"flip":0},{"id":"RS","x":4,"y":1,"rot":0,"flip":0},{"id":"BT","x":3,"y":4,"rot":3,"flip":0},{"id":"YL","x":2,"y":6,"rot":1,"flip":1},{"id":"YT","x":1,"y":4,"rot":3,"flip":0}],"trayPieces":["GT","RL","RI","BL","BI","BS","YI","YS"],"parTimeSec":160,"solution":[{"id":"GT","x":4,"y":3,"rot":1,"flip":0},{"id":"RL","x":4,"y":5,"rot":3,"flip":0},{"id":"RI","x":4,"y":0,"rot":1,"flip":0},{"id":"BL","x":0,"y":5,"rot":0,"flip":0},{"id":"BI","x":0,"y":1,"rot":0,"flip":0},{"id":"BS","x":6,"y":1,"rot":1,"flip":1},{"id":"YI","x":1,"y":1,"rot":1,"flip":0},{"id":"YS","x":2,"y":2,"rot":0,"flip":1}]},
  {"id":31,"tier":"Advanced","board":{"w":8,"h":8},"lockedPieces":[{"id":"GL","x":6,"y":5,"rot":0,"flip":1},{"id":"GI","x":0,"y":1,"rot":1,"flip":0},{"id":"GS","x":6,"y":3,"rot":1,"flip":1},{"id":"RL","x":3,"y":6,"rot":1,"flip":1},{"id":"RT","x":5,"y":2,"rot":0,"flip":0},{"id":"BT","x":2,"y":4,"rot":3,"flip":0},{"id":"YT","x":1,"y":2,"rot":0,"flip":0}],"trayPieces":["GT","RI","RS","BL","BI","BS","YL","YI","YS"],"parTimeSec":180,"solution":[{"id":"GT","x":4,"y":3,"rot":1,"flip":0},{"id":"RI","x":0,"y":0,"rot":1,"flip":0},{"id":"RS","x":0,"y":4,"rot":1,"flip":0},{"id":"BL","x":0,"y":6,"rot":1,"flip":1},{"id":"BI","x":4,"y":0,"rot":1,"flip":0},{"id":"BS","x":0,"y":2,"rot":1,"flip":0},{"id":"YL","x":4,"y":5,"rot":1,"flip":1},{"id":"YI","x":4,"y":1,"rot":1,"flip":0},{"id":"YS","x":3,"y":2,"rot":1,"flip":1}]},
  {"id":32,"tier":"Advanced","board":{"w":8,"h":8},"lockedPieces":[{"id":"RL","x":3,"y":6,"rot":3,"flip":0},{"id":"RT","x":5,"y":3,"rot":2,"flip":0},{"id":"RI","x":4,"y":0,"rot":1,"flip":0},{"id":"BT","x":2,"y":2,"rot":3,"flip":0},{"id":"BS","x":3,"y":3,"rot":0,"flip":0},{"id":"YT","x":2,"y":1,"rot":0,"flip":0},{"id":"YS","x":0,"y":5,"rot":0,"flip":1}],"trayPieces":["GL","GT","GI","GS","RS","BL","BI","YL","YI"],"parTimeSec":180,"solution":[{"id":"GL","x":6,"y":5,"rot":0,"flip":1},{"id":"GT","x":6,"y":1,"rot":1,"flip":0},{"id":"GI","x":0,"y":1,"rot":0,"flip":0},{"id":"GS","x":4,"y":1,"rot":0,"flip":0},{"id":"RS","x":2,"y":5,"rot":0,"flip":1},{"id":"BL","x":4,"y":5,"rot":3,"flip":1},{"id":"BI","x":0,"y":0,"rot":1,"flip":0},{"id":"YL","x":0,"y":6,"rot":1,"flip":1},{"id":"YI","x":1,"y":1,"rot":0,"flip":0}]},
  {"id":33,"tier":"Advanced","board":{"w":8,"h":8},"lockedPieces":[{"id":"GL","x":3,"y":6,"rot":1,"flip":1},{"id":"GT","x":0,"y":4,"rot":1,"flip":0},{"id":"GS","x":4,"y":1,"rot":0,"flip":0},{"id":"RI","x":0,"y":1,"rot":0,"flip":0},{"id":"BI","x":4,"y":0,"rot":1,"flip":0},{"id":"YI","x":0,"y":0,"rot":1,"flip":0},{"id":"YS","x":1,"y":2,"rot":1,"flip":0}],"trayPieces":["GI","RL","RT","RS","BL","BT","BS","YL","YT"],"parTimeSec":180,"solution":[{"id":"GI","x":1,"y":1,"rot":1,"flip":0},{"id":"RL","x":4,"y":5,"rot":1,"flip":1},{"id":"RT","x":6,"y":1,"rot":1,"flip":0},{"id":"RS","x":2,"y":2,"rot":0,"flip":1},{"id":"BL","x":0,"y":6,"rot":1,"flip":1},{"id":"BT","x":6,"y":3,"rot":3,"flip":0},{"id":"BS","x":2,"y":4,"rot":1,"flip":1},{"id":"YL","x":6,"y":5,"rot":0,"flip":1},{"id":"YT","x":4,"y":3,"rot":1,"flip":0}]},
  {"id":34,"tier":"Advanced","board":{"w":8,"h":8},"lockedPieces":[{"id":"GI","x":0,"y":0,"rot":1,"flip":0},{"id":"RT","x":2,"y":2,"rot":3,"flip":0},{"id":"RS","x":0,"y":5,"rot":0,"flip":1},{"id":"BL","x":6,"y":5,"rot":0,"flip":1},{"id":"YL","x":4,"y":5,"rot":3,"flip":1},{"id":"YT","x":6,"y":1,"rot":1,"flip":0}],"trayPieces":["GL","GT","GS","RL","RI","BT","BI","BS","YI","YS"],"parTimeSec":200,"solution":[{"id":"GL","x":0,"y":6,"rot":1,"flip":1},{"id":"GT","x":2,"y":1,"rot":0,"flip":0},{"id":"GS","x":3,"y":3,"rot":0,"flip":0},{"id":"RL","x":3,"y":6,"rot":3,"flip":0},{"id":"RI","x":1,"y":1,"rot":0,"flip":0},{"id":"BT","x":5,"y":3,"rot":2,"flip":0},{"id":"BI","x":4,"y":0,"rot":1,"flip":0},{"id":"BS","x":4,"y":1,"rot":0,"flip":0},{"id":"YI","x":0,"y":1,"rot":0,"flip":0},{"id":"YS","x":2,"y":5,"rot":0,"flip":1}]},
  {"id":35,"tier":"Advanced","board":{"w":8,"h":8},"lockedPieces":[{"id":"GL","x":4,"y":5,"rot":3,"flip":0},{"id":"GI","x":0,"y":0,"rot":0,"flip":0},{"id":"GS","x":6,"y":3,"rot":1,"flip":0},{"id":"RL","x":5,"y":6,"rot":3,"flip":0},{"id":"BS","x":3,"y":4,"rot":0,"flip":1},{"id":"YL","x":3,"y":5,"rot":0,"flip":0}],"trayPieces":["GT","RT","RI","RS","BL","BT","BI","YT","YI","YS"],"parTimeSec":200,"solution":[{"id":"GT","x":0,"y":4,"rot":0,"flip":0},{"id":"RT","x":0,"y":5,"rot":3,"flip":0},{"id":"RI","x":1,"y":0,"rot":0,"flip":0},{"id":"RS","x":4,"y":0,"rot":1,"flip":0},{"id":"BL","x":1,"y":5,"rot":0,"flip":1},{"id":"BT","x":5,"y":0,"rot":0,"flip":0},{"id":"BI","x":2,"y":0,"rot":0,"flip":0},{"id":"YT","x":6,"y":1,"rot":1,"flip":0},{"id":"YI","x":3,"y":0,"rot":0,"flip":0},{"id":"YS","x":4,"y":2,"rot":1,"flip":0}]},
  {"id":36,"tier":"Advanced","board":{"w":8,"h":8},"lockedPieces":[{"id":"GT","x":0,"y":5,"rot":3,"flip":0},{"id":"GS","x":0,"y":3,"rot":1,"flip":0},{"id":"RL","x":3,"y":6,"rot":1,"flip":0},{"id":"RS","x":4,"y":2,"rot":0,"flip":0},{"id":"YI","x":0,"y":1,"rot":1,"flip":0},{"id":"YS","x":2,"y":4,"rot":0,"flip":1}],"trayPieces":["GL","GI","RT","RI","BL","BT","BI","BS","YL","YT"],"parTimeSec":200,"solution":[{"id":"GL","x":4,"y":6,"rot":3,"flip":0},{"id":"GI","x":0,"y":0,"rot":1,"flip":0},{"id":"RT","x":2,"y":2,"rot":0,"flip":0},{"id":"RI","x":4,"y":1,"rot":1,"flip":0},{"id":"BL","x":1,"y":5,"rot":0,"flip":1},{"id":"BT","x":4,"y":4,"rot":0,"flip":0},{"id":"BI","x":4,"y":0,"rot":1,"flip":0},{"id":"BS","x":0,"y":2,"rot":0,"flip":1},{"id":"YL","x":6,"y":5,"rot":2,"flip":0},{"id":"YT","x":6,"y":2,"rot":1,"flip":0}]},
  {"id":37,"tier":"Advanced","board":{"w":8,"h":8},"lockedPieces":[{"id":"GT","x":3,"y":1,"rot":0,"flip":0},{"id":"RT","x":2,"y":1,"rot":3,"flip":0},{"id":"RS","x":0,"y":5,"rot":0,"flip":1},{"id":"BL","x":6,"y":5,"rot":0,"flip":1},{"id":"BS","x":2,"y":5,"rot":0,"flip":1},{"id":"YS","x":2,"y":3,"rot":0,"flip":0}],"trayPieces":["GL","GI","GS","RL","RI","BT","BI","YL","YT","YI"],"parTimeSec":200,"solution":[{"id":"GL","x":4,"y":5,"rot":3,"flip":1},{"id":"GI","x":4,"y":0,"rot":1,"flip":0},{"id":"GS","x":5,"y":1,"rot":0,"flip":0},{"id":"RL","x":0,"y":6,"rot":1,"flip":1},{"id":"RI","x":0,"y":1,"rot":0,"flip":0},{"id":"BT","x":6,"y":2,"rot":1,"flip":0},{"id":"BI","x":1,"y":1,"rot":0,"flip":0},{"id":"YL","x":3,"y":6,"rot":3,"flip":0},{"id":"YT","x":4,"y":3,"rot":2,"flip":0},{"id":"YI","x":0,"y":0,"rot":1,"flip":0}]},
  {"id":38,"tier":"Advanced","board":{"w":8,"h":8},"lockedPieces":[{"id":"GL","x":3,"y":6,"rot":1,"flip":0},{"id":"RT","x":0,"y":5,"rot":3,"flip":0},{"id":"RI","x":4,"y":1,"rot":1,"flip":0},{"id":"YT","x":6,"y":2,"rot":1,"flip":0},{"id":"YS","x":4,"y":4,"rot":0,"flip":0}],"trayPieces":["GT","GI","GS","RL","RS","BL","BT","BI","BS","YL","YI"],"parTimeSec":220,"solution":[{"id":"GT","x":2,"y":2,"rot":0,"flip":0},{"id":"GI","x":0,"y":0,"rot":1,"flip":0},{"id":"GS","x":0,"y":2,"rot":0,"flip":1},{"id":"RL","x":6,"y":5,"rot":2,"flip":0},{"id":"RS","x":4,"y":2,"rot":0,"flip":0},{"id":"BL","x":4,"y":6,"rot":3,"flip":0},{"id":"BT","x":2,"y":4,"rot":0,"flip":0},{"id":"BI","x":4,"y":0,"rot":1,"flip":0},{"id":"BS","x":0,"y":3,"rot":1,"flip":0},{"id":"YL","x":1,"y":5,"rot":0,"flip":1},{"id":"YI","x":0,"y":1,"rot":1,"flip":0}]},
  {"id":39,"tier":"Advanced","board":{"w":8,"h":8},"lockedPieces":[{"id":"GI","x":0,"y":1,"rot":0,"flip":0},{"id":"GS","x":3,"y":3,"rot":0,"flip":0},{"id":"RL","x":0,"y":6,"rot":1,"flip":1},{"id":"RT","x":5,"y":3,"rot":2,"flip":0},{"id":"YI","x":4,"y":0,"rot":1,"flip":0}],"trayPieces":["GL","GT","RI","RS","BL","BT","BI","BS","YL","YT","YS"],"parTimeSec":220,"solution":[{"id":"GL","x":6,"y":5,"rot":0,"flip":1},{"id":"GT","x":4,"y":1,"rot":0,"flip":0},{"id":"RI","x":0,"y":0,"rot":1,"flip":0},{"id":"RS","x":0,"y":5,"rot":0,"flip":1},{"id":"BL","x":3,"y":6,"rot":3,"flip":0},{"id":"BT","x":6,"y":1,"rot":1,"flip":0},{"id":"BI","x":1,"y":1,"rot":0,"flip":0},{"id":"BS","x":2,"y":5,"rot":0,"flip":1},{"id":"YL","x":4,"y":5,"rot":3,"flip":1},{"id":"YT","x":2,"y":2,"rot":3,"flip":0},{"id":"YS","x":2,"y":1,"rot":0,"flip":1}]},
  {"id":40,"tier":"Advanced","board":{"w":8,"h":8},"lockedPieces":[{"id":"GS","x":4,"y":1,"rot":0,"flip":0},{"id":"RL","x":6,"y":5,"rot":0,"flip":1},{"id":"RS","x":0,"y":5,"rot":0,"flip":1},{"id":"BS","x":2,"y":4,"rot":0,"flip":0},{"id":"YT","x":6,"y":1,"rot":1,"flip":0}],"trayPieces":["GL","GT","GI","RT","RI","BL","BT","BI","YL","YI","YS"],"parTimeSec":220,"solution":[{"id":"GL","x":0,"y":6,"rot":1,"flip":1},{"id":"GT","x":2,"y":1,"rot":0,"flip":0},{"id":"GI","x":1,"y":1,"rot":0,"flip":0},{"id":"RT","x":4,"y":3,"rot":0,"flip":0},{"id":"RI","x":0,"y":0,"rot":1,"flip":0},{"id":"BL","x":3,"y":6,"rot":1,"flip":1},{"id":"BT","x":2,"y":2,"rot":3,"flip":0},{"id":"BI","x":0,"y":1,"rot":0,"flip":0},{"id":"YL","x":4,"y":5,"rot":1,"flip":1},{"id":"YI","x":4,"y":0,"rot":1,"flip":0},{"id":"YS","x":5,"y":4,"rot":0,"flip":0}]},
  {"id":41,"tier":"Advanced","board":{"w":8,"h":8},"lockedPieces":[{"id":"GL","x":0,"y":6,"rot":1,"flip":1},{"id":"GI","x":0,"y":1,"rot":0,"flip":0},{"id":"GS","x":2,"y":5,"rot":0,"flip":1},{"id":"BS","x":3,"y":3,"rot":0,"flip":0},{"id":"YT","x":2,"y":2,"rot":3,"flip":0}],"trayPieces":["GT","RL","RT","RI","RS","BL","BT","BI","YL","YI","YS"],"parTimeSec":220,"solution":[{"id":"GT","x":6,"y":1,"rot":1,"flip":0},{"id":"RL","x":6,"y":5,"rot":0,"flip":1},{"id":"RT","x":4,"y":1,"rot":0,"flip":0},{"id":"RI","x":0,"y":0,"rot":1,"flip":0},{"id":"RS","x":0,"y":5,"rot":0,"flip":1},{"id":"BL","x":4,"y":5,"rot":3,"flip":1},{"id":"BT","x":5,"y":3,"rot":2,"flip":0},{"id":"BI","x":1,"y":1,"rot":0,"flip":0},{"id":"YL","x":3,"y":6,"rot":3,"flip":0},{"id":"YI","x":4,"y":0,"rot":1,"flip":0},{"id":"YS","x":2,"y":1,"rot":0,"flip":1}]},
  {"id":42,"tier":"Advanced","board":{"w":8,"h":8},"lockedPieces":[{"id":"GS","x":1,"y":2,"rot":1,"flip":0},{"id":"RS","x":4,"y":1,"rot":0,"flip":0},{"id":"BT","x":3,"y":4,"rot":3,"flip":0},{"id":"BS","x":6,"y":1,"rot":1,"flip":1}],"trayPieces":["GL","GT","GI","RL","RT","RI","BL","BI","YL","YT","YI","YS"],"parTimeSec":240,"solution":[{"id":"GL","x":5,"y":6,"rot":3,"flip":0},{"id":"GT","x":4,"y":3,"rot":1,"flip":0},{"id":"GI","x":0,"y":0,"rot":1,"flip":0},{"id":"RL","x":4,"y":5,"rot":3,"flip":0},{"id":"RT","x":6,"y":3,"rot":1,"flip":0},{"id":"RI","x":4,"y":0,"rot":1,"flip":0},{"id":"BL","x":0,"y":5,"rot":0,"flip":0},{"id":"BI","x":0,"y":1,"rot":0,"flip":0},{"id":"YL","x":2,"y":6,"rot":1,"flip":1},{"id":"YT","x":1,"y":4,"rot":3,"flip":0},{"id":"YI","x":1,"y":1,"rot":1,"flip":0},{"id":"YS","x":2,"y":2,"rot":0,"flip":1}]},
  {"id":43,"tier":"Advanced","board":{"w":8,"h":8},"lockedPieces":[{"id":"GL","x":6,"y":5,"rot":0,"flip":1},{"id":"GI","x":0,"y":1,"rot":1,"flip":0},{"id":"GS","x":6,"y":3,"rot":1,"flip":1},{"id":"YT","x":1,"y":2,"rot":0,"flip":0}],"trayPieces":["GT","RL","RT","RI","RS","BL","BT","BI","BS","YL","YI","YS"],"parTimeSec":240,"solution":[{"id":"GT","x":4,"y":3,"rot":1,"flip":0},{"id":"RL","x":3,"y":6,"rot":1,"flip":1},{"id":"RT","x":5,"y":2,"rot":0,"flip":0},{"id":"RI","x":0,"y":0,"rot":1,"flip":0},{"id":"RS","x":0,"y":4,"rot":1,"flip":0},{"id":"BL","x":0,"y":6,"rot":1,"flip":1},{"id":"BT","x":2,"y":4,"rot":3,"flip":0},{"id":"BI","x":4,"y":0,"rot":1,"flip":0},{"id":"BS","x":0,"y":2,"rot":1,"flip":0},{"id":"YL","x":4,"y":5,"rot":1,"flip":1},{"id":"YI","x":4,"y":1,"rot":1,"flip":0},{"id":"YS","x":3,"y":2,"rot":1,"flip":1}]},
  {"id":44,"tier":"Advanced","board":{"w":8,"h":8},"lockedPieces":[{"id":"GS","x":4,"y":1,"rot":0,"flip":0},{"id":"RS","x":2,"y":5,"rot":0,"flip":1},{"id":"BI","x":0,"y":0,"rot":1,"flip":0},{"id":"YS","x":0,"y":5,"rot":0,"flip":1}],"trayPieces":["GL","GT","GI","RL","RT","RI","BL","BT","BS","YL","YT","YI"],"parTimeSec":240,"solution":[{"id":"GL","x":6,"y":5,"rot":0,"flip":1},{"id":"GT","x":6,"y":1,"rot":1,"flip":0},{"id":"GI","x":0,"y":1,"rot":0,"flip":0},{"id":"RL","x":3,"y":6,"rot":3,"flip":0},{"id":"RT","x":5,"y":3,"rot":2,"flip":0},{"id":"RI","x":4,"y":0,"rot":1,"flip":0},{"id":"BL","x":4,"y":5,"rot":3,"flip":1},{"id":"BT","x":2,"y":2,"rot":3,"flip":0},{"id":"BS","x":3,"y":3,"rot":0,"flip":0},{"id":"YL","x":0,"y":6,"rot":1,"flip":1},{"id":"YT","x":2,"y":1,"rot":0,"flip":0},{"id":"YI","x":1,"y":1,"rot":0,"flip":0}]},
  {"id":45,"tier":"Advanced","board":{"w":8,"h":8},"lockedPieces":[{"id":"GI","x":1,"y":1,"rot":1,"flip":0},{"id":"GS","x":4,"y":1,"rot":0,"flip":0},{"id":"RL","x":4,"y":5,"rot":1,"flip":1},{"id":"BS","x":2,"y":4,"rot":1,"flip":1}],"trayPieces":["GL","GT","RT","RI","RS","BL","BT","BI","YL","YT","YI","YS"],"parTimeSec":240,"solution":[{"id":"GL","x":3,"y":6,"rot":1,"flip":1},{"id":"GT","x":0,"y":4,"rot":1,"flip":0},{"id":"RT","x":6,"y":1,"rot":1,"flip":0},{"id":"RI","x":0,"y":1,"rot":0,"flip":0},{"id":"RS","x":2,"y":2,"rot":0,"flip":1},{"id":"BL","x":0,"y":6,"rot":1,"flip":1},{"id":"BT","x":6,"y":3,"rot":3,"flip":0},{"id":"BI","x":4,"y":0,"rot":1,"flip":0},{"id":"YL","x":6,"y":5,"rot":0,"flip":1},{"id":"YT","x":4,"y":3,"rot":1,"flip":0},{"id":"YI","x":0,"y":0,"rot":1,"flip":0},{"id":"YS","x":1,"y":2,"rot":1,"flip":0}]},
  {"id":46,"tier":"Expert","board":{"w":8,"h":8},"lockedPieces":[{"id":"RL","x":3,"y":6,"rot":3,"flip":0},{"id":"RT","x":2,"y":2,"rot":3,"flip":0},{"id":"YI","x":0,"y":1,"rot":0,"flip":0}],"trayPieces":["GL","GT","GI","GS","RI","RS","BL","BT","BI","BS","YL","YT","YS"],"parTimeSec":260,"solution":[{"id":"GL","x":0,"y":6,"rot":1,"flip":1},{"id":"GT","x":2,"y":1,"rot":0,"flip":0},{"id":"GI","x":0,"y":0,"rot":1,"flip":0},{"id":"GS","x":3,"y":3,"rot":0,"flip":0},{"id":"RI","x":1,"y":1,"rot":0,"flip":0},{"id":"RS","x":0,"y":5,"rot":0,"flip":1},{"id":"BL","x":6,"y":5,"rot":0,"flip":1},{"id":"BT","x":5,"y":3,"rot":2,"flip":0},{"id":"BI","x":4,"y":0,"rot":1,"flip":0},{"id":"BS","x":4,"y":1,"rot":0,"flip":0},{"id":"YL","x":4,"y":5,"rot":3,"flip":1},{"id":"YT","x":6,"y":1,"rot":1,"flip":0},{"id":"YS","x":2,"y":5,"rot":0,"flip":1}]},
  {"id":47,"tier":"Expert","board":{"w":8,"h":8},"lockedPieces":[{"id":"GS","x":6,"y":3,"rot":1,"flip":0},{"id":"BI","x":2,"y":0,"rot":0,"flip":0},{"id":"BS","x":3,"y":4,"rot":0,"flip":1}],"trayPieces":["GL","GT","GI","RL","RT","RI","RS","BL","BT","YL","YT","YI","YS"],"parTimeSec":260,"solution":[{"id":"GL","x":4,"y":5,"rot":3,"flip":0},{"id":"GT","x":0,"y":4,"rot":0,"flip":0},{"id":"GI","x":0,"y":0,"rot":0,"flip":0},{"id":"RL","x":5,"y":6,"rot":3,"flip":0},{"id":"RT","x":0,"y":5,"rot":3,"flip":0},{"id":"RI","x":1,"y":0,"rot":0,"flip":0},{"id":"RS","x":4,"y":0,"rot":1,"flip":0},{"id":"BL","x":1,"y":5,"rot":0,"flip":1},{"id":"BT","x":5,"y":0,"rot":0,"flip":0},{"id":"YL","x":3,"y":5,"rot":0,"flip":0},{"id":"YT","x":6,"y":1,"rot":1,"flip":0},{"id":"YI","x":3,"y":0,"rot":0,"flip":0},{"id":"YS","x":4,"y":2,"rot":1,"flip":0}]},
  {"id":48,"tier":"Expert","board":{"w":8,"h":8},"lockedPieces":[{"id":"GL","x":4,"y":6,"rot":3,"flip":0},{"id":"RS","x":4,"y":2,"rot":0,"flip":0},{"id":"BI","x":4,"y":0,"rot":1,"flip":0}],"trayPieces":["GT","GI","GS","RL","RT","RI","BL","BT","BS","YL","YT","YI","YS"],"parTimeSec":260,"solution":[{"id":"GT","x":0,"y":5,"rot":3,"flip":0},{"id":"GI","x":0,"y":0,"rot":1,"flip":0},{"id":"GS","x":0,"y":3,"rot":1,"flip":0},{"id":"RL","x":3,"y":6,"rot":1,"flip":0},{"id":"RT","x":2,"y":2,"rot":0,"flip":0},{"id":"RI","x":4,"y":1,"rot":1,"flip":0},{"id":"BL","x":1,"y":5,"rot":0,"flip":1},{"id":"BT","x":4,"y":4,"rot":0,"flip":0},{"id":"BS","x":0,"y":2,"rot":0,"flip":1},{"id":"YL","x":6,"y":5,"rot":2,"flip":0},{"id":"YT","x":6,"y":2,"rot":1,"flip":0},{"id":"YI","x":0,"y":1,"rot":1,"flip":0},{"id":"YS","x":2,"y":4,"rot":0,"flip":1}]},
  {"id":49,"tier":"Expert","board":{"w":8,"h":8},"lockedPieces":[{"id":"GT","x":3,"y":1,"rot":0,"flip":0},{"id":"BI","x":1,"y":1,"rot":0,"flip":0}],"trayPieces":["GL","GI","GS","RL","RT","RI","RS","BL","BT","BS","YL","YT","YI","YS"],"parTimeSec":280,"solution":[{"id":"GL","x":4,"y":5,"rot":3,"flip":1},{"id":"GI","x":4,"y":0,"rot":1,"flip":0},{"id":"GS","x":5,"y":1,"rot":0,"flip":0},{"id":"RL","x":0,"y":6,"rot":1,"flip":1},{"id":"RT","x":2,"y":1,"rot":3,"flip":0},{"id":"RI","x":0,"y":1,"rot":0,"flip":0},{"id":"RS","x":0,"y":5,"rot":0,"flip":1},{"id":"BL","x":6,"y":5,"rot":0,"flip":1},{"id":"BT","x":6,"y":2,"rot":1,"flip":0},{"id":"BS","x":2,"y":5,"rot":0,"flip":1},{"id":"YL","x":3,"y":6,"rot":3,"flip":0},{"id":"YT","x":4,"y":3,"rot":2,"flip":0},{"id":"YI","x":0,"y":0,"rot":1,"flip":0},{"id":"YS","x":2,"y":3,"rot":0,"flip":0}]},
  {"id":50,"tier":"Expert","board":{"w":8,"h":8},"lockedPieces":[{"id":"RL","x":6,"y":5,"rot":2,"flip":0},{"id":"BI","x":4,"y":0,"rot":1,"flip":0}],"trayPieces":["GL","GT","GI","GS","RT","RI","RS","BL","BT","BS","YL","YT","YI","YS"],"parTimeSec":280,"solution":[{"id":"GL","x":3,"y":6,"rot":1,"flip":0},{"id":"GT","x":2,"y":2,"rot":0,"flip":0},{"id":"GI","x":0,"y":0,"rot":1,"flip":0},{"id":"GS","x":0,"y":2,"rot":0,"flip":1},{"id":"RT","x":0,"y":5,"rot":3,"flip":0},{"id":"RI","x":4,"y":1,"rot":1,"flip":0},{"id":"RS","x":4,"y":2,"rot":0,"flip":0},{"id":"BL","x":4,"y":6,"rot":3,"flip":0},{"id":"BT","x":2,"y":4,"rot":0,"flip":0},{"id":"BS","x":0,"y":3,"rot":1,"flip":0},{"id":"YL","x":1,"y":5,"rot":0,"flip":1},{"id":"YT","x":6,"y":2,"rot":1,"flip":0},{"id":"YI","x":0,"y":1,"rot":1,"flip":0},{"id":"YS","x":4,"y":4,"rot":0,"flip":0}]},
  {"id":51,"tier":"Expert","board":{"w":8,"h":8},"lockedPieces":[{"id":"BT","x":6,"y":1,"rot":1,"flip":0},{"id":"BI","x":1,"y":1,"rot":0,"flip":0}],"trayPieces":["GL","GT","GI","GS","RL","RT","RI","RS","BL","BS","YL","YT","YI","YS"],"parTimeSec":280,"solution":[{"id":"GL","x":6,"y":5,"rot":0,"flip":1},{"id":"GT","x":4,"y":1,"rot":0,"flip":0},{"id":"GI","x":0,"y":1,"rot":0,"flip":0},{"id":"GS","x":3,"y":3,"rot":0,"flip":0},{"id":"RL","x":0,"y":6,"rot":1,"flip":1},{"id":"RT","x":5,"y":3,"rot":2,"flip":0},{"id":"RI","x":0,"y":0,"rot":1,"flip":0},{"id":"RS","x":0,"y":5,"rot":0,"flip":1},{"id":"BL","x":3,"y":6,"rot":3,"flip":0},{"id":"BS","x":2,"y":5,"rot":0,"flip":1},{"id":"YL","x":4,"y":5,"rot":3,"flip":1},{"id":"YT","x":2,"y":2,"rot":3,"flip":0},{"id":"YI","x":4,"y":0,"rot":1,"flip":0},{"id":"YS","x":2,"y":1,"rot":0,"flip":1}]},
  {"id":52,"tier":"Expert","board":{"w":8,"h":8},"lockedPieces":[{"id":"BL","x":3,"y":6,"rot":1,"flip":1},{"id":"YI","x":4,"y":0,"rot":1,"flip":0}],"trayPieces":["GL","GT","GI","GS","RL","RT","RI","RS","BT","BI","BS","YL","YT","YS"],"parTimeSec":280,"solution":[{"id":"GL","x":0,"y":6,"rot":1,"flip":1},{"id":"GT","x":2,"y":1,"rot":0,"flip":0},{"id":"GI","x":1,"y":1,"rot":0,"flip":0},{"id":"GS","x":4,"y":1,"rot":0,"flip":0},{"id":"RL","x":6,"y":5,"rot":0,"flip":1},{"id":"RT","x":4,"y":3,"rot":0,"flip":0},{"id":"RI","x":0,"y":0,"rot":1,"flip":0},{"id":"RS","x":0,"y":5,"rot":0,"flip":1},{"id":"BT","x":2,"y":2,"rot":3,"flip":0},{"id":"BI","x":0,"y":1,"rot":0,"flip":0},{"id":"BS","x":2,"y":4,"rot":0,"flip":0},{"id":"YL","x":4,"y":5,"rot":1,"flip":1},{"id":"YT","x":6,"y":1,"rot":1,"flip":0},{"id":"YS","x":5,"y":4,"rot":0,"flip":0}]},
  {"id":53,"tier":"Expert","board":{"w":8,"h":8},"lockedPieces":[{"id":"RS","x":0,"y":5,"rot":0,"flip":1}],"trayPieces":["GL","GT","GI","GS","RL","RT","RI","BL","BT","BI","BS","YL","YT","YI","YS"],"parTimeSec":300,"solution":[{"id":"GL","x":0,"y":6,"rot":1,"flip":1},{"id":"GT","x":6,"y":1,"rot":1,"flip":0},{"id":"GI","x":0,"y":1,"rot":0,"flip":0},{"id":"GS","x":2,"y":5,"rot":0,"flip":1},{"id":"RL","x":6,"y":5,"rot":0,"flip":1},{"id":"RT","x":4,"y":1,"rot":0,"flip":0},{"id":"RI","x":0,"y":0,"rot":1,"flip":0},{"id":"BL","x":4,"y":5,"rot":3,"flip":1},{"id":"BT","x":5,"y":3,"rot":2,"flip":0},{"id":"BI","x":1,"y":1,"rot":0,"flip":0},{"id":"BS","x":3,"y":3,"rot":0,"flip":0},{"id":"YL","x":3,"y":6,"rot":3,"flip":0},{"id":"YT","x":2,"y":2,"rot":3,"flip":0},{"id":"YI","x":4,"y":0,"rot":1,"flip":0},{"id":"YS","x":2,"y":1,"rot":0,"flip":1}]},
  {"id":54,"tier":"Expert","board":{"w":8,"h":8},"lockedPieces":[{"id":"RL","x":4,"y":5,"rot":3,"flip":0}],"trayPieces":["GL","GT","GI","GS","RT","RI","RS","BL","BT","BI","BS","YL","YT","YI","YS"],"parTimeSec":300,"solution":[{"id":"GL","x":5,"y":6,"rot":3,"flip":0},{"id":"GT","x":4,"y":3,"rot":1,"flip":0},{"id":"GI","x":0,"y":0,"rot":1,"flip":0},{"id":"GS","x":1,"y":2,"rot":1,"flip":0},{"id":"RT","x":6,"y":3,"rot":1,"flip":0},{"id":"RI","x":4,"y":0,"rot":1,"flip":0},{"id":"RS","x":4,"y":1,"rot":0,"flip":0},{"id":"BL","x":0,"y":5,"rot":0,"flip":0},{"id":"BT","x":3,"y":4,"rot":3,"flip":0},{"id":"BI","x":0,"y":1,"rot":0,"flip":0},{"id":"BS","x":6,"y":1,"rot":1,"flip":1},{"id":"YL","x":2,"y":6,"rot":1,"flip":1},{"id":"YT","x":1,"y":4,"rot":3,"flip":0},{"id":"YI","x":1,"y":1,"rot":1,"flip":0},{"id":"YS","x":2,"y":2,"rot":0,"flip":1}]},
  {"id":55,"tier":"Expert","board":{"w":8,"h":8},"lockedPieces":[{"id":"GS","x":6,"y":3,"rot":1,"flip":1}],"trayPieces":["GL","GT","GI","RL","RT","RI","RS","BL","BT","BI","BS","YL","YT","YI","YS"],"parTimeSec":300,"solution":[{"id":"GL","x":6,"y":5,"rot":0,"flip":1},{"id":"GT","x":4,"y":3,"rot":1,"flip":0},{"id":"GI","x":0,"y":1,"rot":1,"flip":0},{"id":"RL","x":3,"y":6,"rot":1,"flip":1},{"id":"RT","x":5,"y":2,"rot":0,"flip":0},{"id":"RI","x":0,"y":0,"rot":1,"flip":0},{"id":"RS","x":0,"y":4,"rot":1,"flip":0},{"id":"BL","x":0,"y":6,"rot":1,"flip":1},{"id":"BT","x":2,"y":4,"rot":3,"flip":0},{"id":"BI","x":4,"y":0,"rot":1,"flip":0},{"id":"BS","x":0,"y":2,"rot":1,"flip":0},{"id":"YL","x":4,"y":5,"rot":1,"flip":1},{"id":"YT","x":1,"y":2,"rot":0,"flip":0},{"id":"YI","x":4,"y":1,"rot":1,"flip":0},{"id":"YS","x":3,"y":2,"rot":1,"flip":1}]},
  {"id":56,"tier":"Expert","board":{"w":8,"h":8},"lockedPieces":[{"id":"GT","x":6,"y":1,"rot":1,"flip":0}],"trayPieces":["GL","GI","GS","RL","RT","RI","RS","BL","BT","BI","BS","YL","YT","YI","YS"],"parTimeSec":300,"solution":[{"id":"GL","x":6,"y":5,"rot":0,"flip":1},{"id":"GI","x":0,"y":1,"rot":0,"flip":0},{"id":"GS","x":4,"y":1,"rot":0,"flip":0},{"id":"RL","x":3,"y":6,"rot":3,"flip":0},{"id":"RT","x":5,"y":3,"rot":2,"flip":0},{"id":"RI","x":4,"y":0,"rot":1,"flip":0},{"id":"RS","x":2,"y":5,"rot":0,"flip":1},{"id":"BL","x":4,"y":5,"rot":3,"flip":1},{"id":"BT","x":2,"y":2,"rot":3,"flip":0},{"id":"BI","x":0,"y":0,"rot":1,"flip":0},{"id":"BS","x":3,"y":3,"rot":0,"flip":0},{"id":"YL","x":0,"y":6,"rot":1,"flip":1},{"id":"YT","x":2,"y":1,"rot":0,"flip":0},{"id":"YI","x":1,"y":1,"rot":0,"flip":0},{"id":"YS","x":0,"y":5,"rot":0,"flip":1}]},
  {"id":57,"tier":"Expert","board":{"w":8,"h":8},"lockedPieces":[],"trayPieces":["GL","GT","GI","GS","RL","RT","RI","RS","BL","BT","BI","BS","YL","YT","YI","YS"],"parTimeSec":320,"solution":[{"id":"GL","x":3,"y":6,"rot":1,"flip":1},{"id":"GT","x":0,"y":4,"rot":1,"flip":0},{"id":"GI","x":1,"y":1,"rot":1,"flip":0},{"id":"GS","x":4,"y":1,"rot":0,"flip":0},{"id":"RL","x":4,"y":5,"rot":1,"flip":1},{"id":"RT","x":6,"y":1,"rot":1,"flip":0},{"id":"RI","x":0,"y":1,"rot":0,"flip":0},{"id":"RS","x":2,"y":2,"rot":0,"flip":1},{"id":"BL","x":0,"y":6,"rot":1,"flip":1},{"id":"BT","x":6,"y":3,"rot":3,"flip":0},{"id":"BI","x":4,"y":0,"rot":1,"flip":0},{"id":"BS","x":2,"y":4,"rot":1,"flip":1},{"id":"YL","x":6,"y":5,"rot":0,"flip":1},{"id":"YT","x":4,"y":3,"rot":1,"flip":0},{"id":"YI","x":0,"y":0,"rot":1,"flip":0},{"id":"YS","x":1,"y":2,"rot":1,"flip":0}]},
  {"id":58,"tier":"Expert","board":{"w":8,"h":8},"lockedPieces":[],"trayPieces":["GL","GT","GI","GS","RL","RT","RI","RS","BL","BT","BI","BS","YL","YT","YI","YS"],"parTimeSec":320,"solution":[{"id":"GL","x":0,"y":6,"rot":1,"flip":1},{"id":"GT","x":2,"y":1,"rot":0,"flip":0},{"id":"GI","x":0,"y":0,"rot":1,"flip":0},{"id":"GS","x":3,"y":3,"rot":0,"flip":0},{"id":"RL","x":3,"y":6,"rot":3,"flip":0},{"id":"RT","x":2,"y":2,"rot":3,"flip":0},{"id":"RI","x":1,"y":1,"rot":0,"flip":0},{"id":"RS","x":0,"y":5,"rot":0,"flip":1},{"id":"BL","x":6,"y":5,"rot":0,"flip":1},{"id":"BT","x":5,"y":3,"rot":2,"flip":0},{"id":"BI","x":4,"y":0,"rot":1,"flip":0},{"id":"BS","x":4,"y":1,"rot":0,"flip":0},{"id":"YL","x":4,"y":5,"rot":3,"flip":1},{"id":"YT","x":6,"y":1,"rot":1,"flip":0},{"id":"YI","x":0,"y":1,"rot":0,"flip":0},{"id":"YS","x":2,"y":5,"rot":0,"flip":1}]},
  {"id":59,"tier":"Expert","board":{"w":8,"h":8},"lockedPieces":[],"trayPieces":["GL","GT","GI","GS","RL","RT","RI","RS","BL","BT","BI","BS","YL","YT","YI","YS"],"parTimeSec":320,"solution":[{"id":"GL","x":4,"y":5,"rot":3,"flip":0},{"id":"GT","x":0,"y":4,"rot":0,"flip":0},{"id":"GI","x":0,"y":0,"rot":0,"flip":0},{"id":"GS","x":6,"y":3,"rot":1,"flip":0},{"id":"RL","x":5,"y":6,"rot":3,"flip":0},{"id":"RT","x":0,"y":5,"rot":3,"flip":0},{"id":"RI","x":1,"y":0,"rot":0,"flip":0},{"id":"RS","x":4,"y":0,"rot":1,"flip":0},{"id":"BL","x":1,"y":5,"rot":0,"flip":1},{"id":"BT","x":5,"y":0,"rot":0,"flip":0},{"id":"BI","x":2,"y":0,"rot":0,"flip":0},{"id":"BS","x":3,"y":4,"rot":0,"flip":1},{"id":"YL","x":3,"y":5,"rot":0,"flip":0},{"id":"YT","x":6,"y":1,"rot":1,"flip":0},{"id":"YI","x":3,"y":0,"rot":0,"flip":0},{"id":"YS","x":4,"y":2,"rot":1,"flip":0}]},
  {"id":60,"tier":"Expert","board":{"w":8,"h":8},"lockedPieces":[],"trayPieces":["GL","GT","GI","GS","RL","RT","RI","RS","BL","BT","BI","BS","YL","YT","YI","YS"],"parTimeSec":320,"solution":[{"id":"GL","x":4,"y":6,"rot":3,"flip":0},{"id":"GT","x":0,"y":5,"rot":3,"flip":0},{"id":"GI","x":0,"y":0,"rot":1,"flip":0},{"id":"GS","x":0,"y":3,"rot":1,"flip":0},{"id":"RL","x":3,"y":6,"rot":1,"flip":0},{"id":"RT","x":2,"y":2,"rot":0,"flip":0},{"id":"RI","x":4,"y":1,"rot":1,"flip":0},{"id":"RS","x":4,"y":2,"rot":0,"flip":0},{"id":"BL","x":1,"y":5,"rot":0,"flip":1},{"id":"BT","x":4,"y":4,"rot":0,"flip":0},{"id":"BI","x":4,"y":0,"rot":1,"flip":0},{"id":"BS","x":0,"y":2,"rot":0,"flip":1},{"id":"YL","x":6,"y":5,"rot":2,"flip":0},{"id":"YT","x":6,"y":2,"rot":1,"flip":0},{"id":"YI","x":0,"y":1,"rot":1,"flip":0},{"id":"YS","x":2,"y":4,"rot":0,"flip":1}]},
  {"id":61,"tier":"Expert","board":{"w":8,"h":8},"lockedPieces":[{"id":"BL","x":1,"y":3,"rot":2,"flip":0},{"id":"BI","x":3,"y":3,"rot":0,"flip":0}],"trayPieces":["GL","GI","GT","GS","RL","RT","RI","RS","BS","YI","BT","YS","YT","YL"],"parTimeSec":260,"solution":[{"id":"GL","x":0,"y":0,"rot":0,"flip":0},{"id":"GI","x":1,"y":0,"rot":1,"flip":0},{"id":"GT","x":5,"y":0,"rot":0,"flip":0},{"id":"GS","x":1,"y":1,"rot":0,"flip":1},{"id":"RL","x":3,"y":1,"rot":2,"flip":0},{"id":"RT","x":5,"y":1,"rot":3,"flip":0},{"id":"RI","x":7,"y":1,"rot":0,"flip":0},{"id":"RS","x":0,"y":3,"rot":1,"flip":0},{"id":"BS","x":5,"y":3,"rot":1,"flip":1},{"id":"YI","x":4,"y":4,"rot":0,"flip":0},{"id":"BT","x":0,"y":5,"rot":3,"flip":0},{"id":"YS","x":5,"y":5,"rot":0,"flip":0},{"id":"YT","x":1,"y":6,"rot":2,"flip":0},{"id":"YL","x":5,"y":6,"rot":3,"flip":0}]},
  {"id":62,"tier":"Expert","board":{"w":8,"h":8},"lockedPieces":[{"id":"BL","x":1,"y":3,"rot":2,"flip":0},{"id":"BI","x":3,"y":3,"rot":0,"flip":0}],"trayPieces":["GL","GI","GT","GS","RL","RT","RI","RS","BS","YI","BT","YS","YL","YT"],"parTimeSec":260,"solution":[{"id":"GL","x":0,"y":0,"rot":0,"flip":0},{"id":"GI","x":1,"y":0,"rot":1,"flip":0},{"id":"GT","x":5,"y":0,"rot":0,"flip":0},{"id":"GS","x":1,"y":1,"rot":0,"flip":1},{"id":"RL","x":3,"y":1,"rot":2,"flip":0},{"id":"RT","x":5,"y":1,"rot":3,"flip":0},{"id":"RI","x":7,"y":1,"rot":0,"flip":0},{"id":"RS","x":0,"y":3,"rot":1,"flip":0},{"id":"BS","x":5,"y":3,"rot":1,"flip":1},{"id":"YI","x":4,"y":4,"rot":0,"flip":0},{"id":"BT","x":0,"y":5,"rot":3,"flip":0},{"id":"YS","x":5,"y":5,"rot":1,"flip":1},{"id":"YL","x":6,"y":5,"rot":0,"flip":1},{"id":"YT","x":1,"y":6,"rot":2,"flip":0}]},
  {"id":63,"tier":"Expert","board":{"w":8,"h":8},"lockedPieces":[{"id":"BL","x":1,"y":3,"rot":2,"flip":0},{"id":"BI","x":3,"y":3,"rot":0,"flip":0}],"trayPieces":["GL","GI","GT","GS","RL","RT","RI","RS","BS","YI","YT","YS","BT","YL"],"parTimeSec":260,"solution":[{"id":"GL","x":0,"y":0,"rot":0,"flip":0},{"id":"GI","x":1,"y":0,"rot":1,"flip":0},{"id":"GT","x":5,"y":0,"rot":0,"flip":0},{"id":"GS","x":1,"y":1,"rot":0,"flip":1},{"id":"RL","x":3,"y":1,"rot":2,"flip":0},{"id":"RT","x":5,"y":1,"rot":3,"flip":0},{"id":"RI","x":7,"y":1,"rot":0,"flip":0},{"id":"RS","x":0,"y":3,"rot":1,"flip":0},{"id":"BS","x":5,"y":3,"rot":1,"flip":1},{"id":"YI","x":4,"y":4,"rot":0,"flip":0},{"id":"YT","x":0,"y":5,"rot":3,"flip":0},{"id":"YS","x":5,"y":5,"rot":0,"flip":0},{"id":"BT","x":1,"y":6,"rot":2,"flip":0},{"id":"YL","x":5,"y":6,"rot":3,"flip":0}]},
  {"id":64,"tier":"Expert","board":{"w":8,"h":8},"lockedPieces":[{"id":"BL","x":1,"y":3,"rot":2,"flip":0},{"id":"BI","x":3,"y":3,"rot":0,"flip":0}],"trayPieces":["GL","GI","GT","GS","RL","RT","RI","RS","BS","YI","YT","YS","YL","BT"],"parTimeSec":260,"solution":[{"id":"GL","x":0,"y":0,"rot":0,"flip":0},{"id":"GI","x":1,"y":0,"rot":1,"flip":0},{"id":"GT","x":5,"y":0,"rot":0,"flip":0},{"id":"GS","x":1,"y":1,"rot":0,"flip":1},{"id":"RL","x":3,"y":1,"rot":2,"flip":0},{"id":"RT","x":5,"y":1,"rot":3,"flip":0},{"id":"RI","x":7,"y":1,"rot":0,"flip":0},{"id":"RS","x":0,"y":3,"rot":1,"flip":0},{"id":"BS","x":5,"y":3,"rot":1,"flip":1},{"id":"YI","x":4,"y":4,"rot":0,"flip":0},{"id":"YT","x":0,"y":5,"rot":3,"flip":0},{"id":"YS","x":5,"y":5,"rot":1,"flip":1},{"id":"YL","x":6,"y":5,"rot":0,"flip":1},{"id":"BT","x":1,"y":6,"rot":2,"flip":0}]},
  {"id":65,"tier":"Expert","board":{"w":8,"h":8},"lockedPieces":[{"id":"BL","x":1,"y":3,"rot":2,"flip":0},{"id":"BI","x":3,"y":3,"rot":0,"flip":0}],"trayPieces":["GL","GI","GT","GS","RL","RT","RI","RS","YS","YI","BT","BS","YT","YL"],"parTimeSec":260,"solution":[{"id":"GL","x":0,"y":0,"rot":0,"flip":0},{"id":"GI","x":1,"y":0,"rot":1,"flip":0},{"id":"GT","x":5,"y":0,"rot":0,"flip":0},{"id":"GS","x":1,"y":1,"rot":0,"flip":1},{"id":"RL","x":3,"y":1,"rot":2,"flip":0},{"id":"RT","x":5,"y":1,"rot":3,"flip":0},{"id":"RI","x":7,"y":1,"rot":0,"flip":0},{"id":"RS","x":0,"y":3,"rot":1,"flip":0},{"id":"YS","x":5,"y":3,"rot":1,"flip":1},{"id":"YI","x":4,"y":4,"rot":0,"flip":0},{"id":"BT","x":0,"y":5,"rot":3,"flip":0},{"id":"BS","x":5,"y":5,"rot":0,"flip":0},{"id":"YT","x":1,"y":6,"rot":2,"flip":0},{"id":"YL","x":5,"y":6,"rot":3,"flip":0}]},
  {"id":66,"tier":"Expert","board":{"w":8,"h":8},"lockedPieces":[{"id":"BI","x":3,"y":3,"rot":0,"flip":0}],"trayPieces":["GL","GI","GT","GS","RL","RT","RI","RS","BL","YS","YI","BT","BS","YL","YT"],"parTimeSec":280,"solution":[{"id":"GL","x":0,"y":0,"rot":0,"flip":0},{"id":"GI","x":1,"y":0,"rot":1,"flip":0},{"id":"GT","x":5,"y":0,"rot":0,"flip":0},{"id":"GS","x":1,"y":1,"rot":0,"flip":1},{"id":"RL","x":3,"y":1,"rot":2,"flip":0},{"id":"RT","x":5,"y":1,"rot":3,"flip":0},{"id":"RI","x":7,"y":1,"rot":0,"flip":0},{"id":"RS","x":0,"y":3,"rot":1,"flip":0},{"id":"BL","x":1,"y":3,"rot":2,"flip":0},{"id":"YS","x":5,"y":3,"rot":1,"flip":1},{"id":"YI","x":4,"y":4,"rot":0,"flip":0},{"id":"BT","x":0,"y":5,"rot":3,"flip":0},{"id":"BS","x":5,"y":5,"rot":1,"flip":1},{"id":"YL","x":6,"y":5,"rot":0,"flip":1},{"id":"YT","x":1,"y":6,"rot":2,"flip":0}]},
  {"id":67,"tier":"Expert","board":{"w":8,"h":8},"lockedPieces":[{"id":"BI","x":3,"y":3,"rot":0,"flip":0}],"trayPieces":["GL","GI","GT","GS","RL","RT","RI","RS","BL","YS","YI","YT","BS","BT","YL"],"parTimeSec":280,"solution":[{"id":"GL","x":0,"y":0,"rot":0,"flip":0},{"id":"GI","x":1,"y":0,"rot":1,"flip":0},{"id":"GT","x":5,"y":0,"rot":0,"flip":0},{"id":"GS","x":1,"y":1,"rot":0,"flip":1},{"id":"RL","x":3,"y":1,"rot":2,"flip":0},{"id":"RT","x":5,"y":1,"rot":3,"flip":0},{"id":"RI","x":7,"y":1,"rot":0,"flip":0},{"id":"RS","x":0,"y":3,"rot":1,"flip":0},{"id":"BL","x":1,"y":3,"rot":2,"flip":0},{"id":"YS","x":5,"y":3,"rot":1,"flip":1},{"id":"YI","x":4,"y":4,"rot":0,"flip":0},{"id":"YT","x":0,"y":5,"rot":3,"flip":0},{"id":"BS","x":5,"y":5,"rot":0,"flip":0},{"id":"BT","x":1,"y":6,"rot":2,"flip":0},{"id":"YL","x":5,"y":6,"rot":3,"flip":0}]},
  {"id":68,"tier":"Expert","board":{"w":8,"h":8},"lockedPieces":[{"id":"BI","x":3,"y":3,"rot":0,"flip":0}],"trayPieces":["GL","GI","GT","GS","RL","RT","RI","RS","BL","YS","YI","YT","BS","YL","BT"],"parTimeSec":280,"solution":[{"id":"GL","x":0,"y":0,"rot":0,"flip":0},{"id":"GI","x":1,"y":0,"rot":1,"flip":0},{"id":"GT","x":5,"y":0,"rot":0,"flip":0},{"id":"GS","x":1,"y":1,"rot":0,"flip":1},{"id":"RL","x":3,"y":1,"rot":2,"flip":0},{"id":"RT","x":5,"y":1,"rot":3,"flip":0},{"id":"RI","x":7,"y":1,"rot":0,"flip":0},{"id":"RS","x":0,"y":3,"rot":1,"flip":0},{"id":"BL","x":1,"y":3,"rot":2,"flip":0},{"id":"YS","x":5,"y":3,"rot":1,"flip":1},{"id":"YI","x":4,"y":4,"rot":0,"flip":0},{"id":"YT","x":0,"y":5,"rot":3,"flip":0},{"id":"BS","x":5,"y":5,"rot":1,"flip":1},{"id":"YL","x":6,"y":5,"rot":0,"flip":1},{"id":"BT","x":1,"y":6,"rot":2,"flip":0}]},
  {"id":69,"tier":"Expert","board":{"w":8,"h":8},"lockedPieces":[{"id":"BI","x":6,"y":3,"rot":0,"flip":0}],"trayPieces":["GL","GI","GT","GS","RL","RT","RI","RS","BL","BS","YI","BT","YS","YL","YT"],"parTimeSec":280,"solution":[{"id":"GL","x":0,"y":0,"rot":0,"flip":0},{"id":"GI","x":1,"y":0,"rot":1,"flip":0},{"id":"GT","x":5,"y":0,"rot":0,"flip":0},{"id":"GS","x":1,"y":1,"rot":0,"flip":1},{"id":"RL","x":3,"y":1,"rot":2,"flip":0},{"id":"RT","x":5,"y":1,"rot":3,"flip":0},{"id":"RI","x":7,"y":1,"rot":0,"flip":0},{"id":"RS","x":0,"y":3,"rot":1,"flip":0},{"id":"BL","x":1,"y":3,"rot":2,"flip":0},{"id":"BS","x":3,"y":3,"rot":1,"flip":0},{"id":"YI","x":5,"y":4,"rot":0,"flip":0},{"id":"BT","x":0,"y":5,"rot":3,"flip":0},{"id":"YS","x":3,"y":5,"rot":1,"flip":0},{"id":"YL","x":6,"y":5,"rot":0,"flip":1},{"id":"YT","x":1,"y":6,"rot":2,"flip":0}]},
  {"id":70,"tier":"Expert","board":{"w":8,"h":8},"lockedPieces":[{"id":"BI","x":6,"y":3,"rot":0,"flip":0}],"trayPieces":["GL","GI","GT","GS","RL","RT","RI","RS","BL","BS","YI","YT","YS","YL","BT"],"parTimeSec":280,"solution":[{"id":"GL","x":0,"y":0,"rot":0,"flip":0},{"id":"GI","x":1,"y":0,"rot":1,"flip":0},{"id":"GT","x":5,"y":0,"rot":0,"flip":0},{"id":"GS","x":1,"y":1,"rot":0,"flip":1},{"id":"RL","x":3,"y":1,"rot":2,"flip":0},{"id":"RT","x":5,"y":1,"rot":3,"flip":0},{"id":"RI","x":7,"y":1,"rot":0,"flip":0},{"id":"RS","x":0,"y":3,"rot":1,"flip":0},{"id":"BL","x":1,"y":3,"rot":2,"flip":0},{"id":"BS","x":3,"y":3,"rot":1,"flip":0},{"id":"YI","x":5,"y":4,"rot":0,"flip":0},{"id":"YT","x":0,"y":5,"rot":3,"flip":0},{"id":"YS","x":3,"y":5,"rot":1,"flip":0},{"id":"YL","x":6,"y":5,"rot":0,"flip":1},{"id":"BT","x":1,"y":6,"rot":2,"flip":0}]},
  {"id":71,"tier":"Expert","board":{"w":8,"h":8},"lockedPieces":[],"trayPieces":["GL","GI","GT","GS","RL","RT","RI","RS","BL","BS","YI","BI","BT","YS","YL","YT"],"parTimeSec":300,"solution":[{"id":"GL","x":0,"y":0,"rot":0,"flip":0},{"id":"GI","x":1,"y":0,"rot":1,"flip":0},{"id":"GT","x":5,"y":0,"rot":0,"flip":0},{"id":"GS","x":1,"y":1,"rot":0,"flip":1},{"id":"RL","x":3,"y":1,"rot":2,"flip":0},{"id":"RT","x":5,"y":1,"rot":3,"flip":0},{"id":"RI","x":7,"y":1,"rot":0,"flip":0},{"id":"RS","x":0,"y":3,"rot":1,"flip":0},{"id":"BL","x":1,"y":3,"rot":2,"flip":0},{"id":"BS","x":3,"y":3,"rot":1,"flip":0},{"id":"YI","x":6,"y":3,"rot":0,"flip":0},{"id":"BI","x":5,"y":4,"rot":0,"flip":0},{"id":"BT","x":0,"y":5,"rot":3,"flip":0},{"id":"YS","x":3,"y":5,"rot":1,"flip":0},{"id":"YL","x":6,"y":5,"rot":0,"flip":1},{"id":"YT","x":1,"y":6,"rot":2,"flip":0}]},
  {"id":72,"tier":"Expert","board":{"w":8,"h":8},"lockedPieces":[],"trayPieces":["GL","GI","GT","GS","RL","RT","RI","RS","BL","BS","YI","BI","YT","YS","YL","BT"],"parTimeSec":300,"solution":[{"id":"GL","x":0,"y":0,"rot":0,"flip":0},{"id":"GI","x":1,"y":0,"rot":1,"flip":0},{"id":"GT","x":5,"y":0,"rot":0,"flip":0},{"id":"GS","x":1,"y":1,"rot":0,"flip":1},{"id":"RL","x":3,"y":1,"rot":2,"flip":0},{"id":"RT","x":5,"y":1,"rot":3,"flip":0},{"id":"RI","x":7,"y":1,"rot":0,"flip":0},{"id":"RS","x":0,"y":3,"rot":1,"flip":0},{"id":"BL","x":1,"y":3,"rot":2,"flip":0},{"id":"BS","x":3,"y":3,"rot":1,"flip":0},{"id":"YI","x":6,"y":3,"rot":0,"flip":0},{"id":"BI","x":5,"y":4,"rot":0,"flip":0},{"id":"YT","x":0,"y":5,"rot":3,"flip":0},{"id":"YS","x":3,"y":5,"rot":1,"flip":0},{"id":"YL","x":6,"y":5,"rot":0,"flip":1},{"id":"BT","x":1,"y":6,"rot":2,"flip":0}]},
  {"id":73,"tier":"Expert","board":{"w":8,"h":8},"lockedPieces":[],"trayPieces":["GL","GI","GT","GS","RL","RT","RI","RS","BL","YI","BS","BI","BT","YS","YT","YL"],"parTimeSec":300,"solution":[{"id":"GL","x":0,"y":0,"rot":0,"flip":0},{"id":"GI","x":1,"y":0,"rot":1,"flip":0},{"id":"GT","x":5,"y":0,"rot":0,"flip":0},{"id":"GS","x":1,"y":1,"rot":0,"flip":1},{"id":"RL","x":3,"y":1,"rot":2,"flip":0},{"id":"RT","x":5,"y":1,"rot":3,"flip":0},{"id":"RI","x":7,"y":1,"rot":0,"flip":0},{"id":"RS","x":0,"y":3,"rot":1,"flip":0},{"id":"BL","x":1,"y":3,"rot":2,"flip":0},{"id":"YI","x":3,"y":3,"rot":0,"flip":0},{"id":"BS","x":5,"y":3,"rot":1,"flip":1},{"id":"BI","x":4,"y":4,"rot":0,"flip":0},{"id":"BT","x":0,"y":5,"rot":3,"flip":0},{"id":"YS","x":5,"y":5,"rot":0,"flip":0},{"id":"YT","x":1,"y":6,"rot":2,"flip":0},{"id":"YL","x":5,"y":6,"rot":3,"flip":0}]},
  {"id":74,"tier":"Expert","board":{"w":8,"h":8},"lockedPieces":[],"trayPieces":["GL","GI","GT","GS","RL","RT","RI","RS","BL","YI","BS","BI","BT","YS","YL","YT"],"parTimeSec":300,"solution":[{"id":"GL","x":0,"y":0,"rot":0,"flip":0},{"id":"GI","x":1,"y":0,"rot":1,"flip":0},{"id":"GT","x":5,"y":0,"rot":0,"flip":0},{"id":"GS","x":1,"y":1,"rot":0,"flip":1},{"id":"RL","x":3,"y":1,"rot":2,"flip":0},{"id":"RT","x":5,"y":1,"rot":3,"flip":0},{"id":"RI","x":7,"y":1,"rot":0,"flip":0},{"id":"RS","x":0,"y":3,"rot":1,"flip":0},{"id":"BL","x":1,"y":3,"rot":2,"flip":0},{"id":"YI","x":3,"y":3,"rot":0,"flip":0},{"id":"BS","x":5,"y":3,"rot":1,"flip":1},{"id":"BI","x":4,"y":4,"rot":0,"flip":0},{"id":"BT","x":0,"y":5,"rot":3,"flip":0},{"id":"YS","x":5,"y":5,"rot":1,"flip":1},{"id":"YL","x":6,"y":5,"rot":0,"flip":1},{"id":"YT","x":1,"y":6,"rot":2,"flip":0}]},
  {"id":75,"tier":"Expert","board":{"w":8,"h":8},"lockedPieces":[],"trayPieces":["GL","GI","GT","GS","RL","RT","RI","RS","BL","YI","BS","BI","YT","YS","BT","YL"],"parTimeSec":300,"solution":[{"id":"GL","x":0,"y":0,"rot":0,"flip":0},{"id":"GI","x":1,"y":0,"rot":1,"flip":0},{"id":"GT","x":5,"y":0,"rot":0,"flip":0},{"id":"GS","x":1,"y":1,"rot":0,"flip":1},{"id":"RL","x":3,"y":1,"rot":2,"flip":0},{"id":"RT","x":5,"y":1,"rot":3,"flip":0},{"id":"RI","x":7,"y":1,"rot":0,"flip":0},{"id":"RS","x":0,"y":3,"rot":1,"flip":0},{"id":"BL","x":1,"y":3,"rot":2,"flip":0},{"id":"YI","x":3,"y":3,"rot":0,"flip":0},{"id":"BS","x":5,"y":3,"rot":1,"flip":1},{"id":"BI","x":4,"y":4,"rot":0,"flip":0},{"id":"YT","x":0,"y":5,"rot":3,"flip":0},{"id":"YS","x":5,"y":5,"rot":0,"flip":0},{"id":"BT","x":1,"y":6,"rot":2,"flip":0},{"id":"YL","x":5,"y":6,"rot":3,"flip":0}]},
  {"id":76,"tier":"Expert","board":{"w":8,"h":8},"lockedPieces":[],"trayPieces":["GL","GI","GT","GS","RL","RT","RI","RS","BL","YI","BS","BI","YT","YS","YL","BT"],"parTimeSec":300,"solution":[{"id":"GL","x":0,"y":0,"rot":0,"flip":0},{"id":"GI","x":1,"y":0,"rot":1,"flip":0},{"id":"GT","x":5,"y":0,"rot":0,"flip":0},{"id":"GS","x":1,"y":1,"rot":0,"flip":1},{"id":"RL","x":3,"y":1,"rot":2,"flip":0},{"id":"RT","x":5,"y":1,"rot":3,"flip":0},{"id":"RI","x":7,"y":1,"rot":0,"flip":0},{"id":"RS","x":0,"y":3,"rot":1,"flip":0},{"id":"BL","x":1,"y":3,"rot":2,"flip":0},{"id":"YI","x":3,"y":3,"rot":0,"flip":0},{"id":"BS","x":5,"y":3,"rot":1,"flip":1},{"id":"BI","x":4,"y":4,"rot":0,"flip":0},{"id":"YT","x":0,"y":5,"rot":3,"flip":0},{"id":"YS","x":5,"y":5,"rot":1,"flip":1},{"id":"YL","x":6,"y":5,"rot":0,"flip":1},{"id":"BT","x":1,"y":6,"rot":2,"flip":0}]},
  {"id":77,"tier":"Expert","board":{"w":8,"h":8},"lockedPieces":[],"trayPieces":["GL","GI","GT","GS","RL","RT","RI","RS","BL","YI","YS","BI","BT","BS","YT","YL"],"parTimeSec":300,"solution":[{"id":"GL","x":0,"y":0,"rot":0,"flip":0},{"id":"GI","x":1,"y":0,"rot":1,"flip":0},{"id":"GT","x":5,"y":0,"rot":0,"flip":0},{"id":"GS","x":1,"y":1,"rot":0,"flip":1},{"id":"RL","x":3,"y":1,"rot":2,"flip":0},{"id":"RT","x":5,"y":1,"rot":3,"flip":0},{"id":"RI","x":7,"y":1,"rot":0,"flip":0},{"id":"RS","x":0,"y":3,"rot":1,"flip":0},{"id":"BL","x":1,"y":3,"rot":2,"flip":0},{"id":"YI","x":3,"y":3,"rot":0,"flip":0},{"id":"YS","x":5,"y":3,"rot":1,"flip":1},{"id":"BI","x":4,"y":4,"rot":0,"flip":0},{"id":"BT","x":0,"y":5,"rot":3,"flip":0},{"id":"BS","x":5,"y":5,"rot":0,"flip":0},{"id":"YT","x":1,"y":6,"rot":2,"flip":0},{"id":"YL","x":5,"y":6,"rot":3,"flip":0}]},
  {"id":78,"tier":"Expert","board":{"w":8,"h":8},"lockedPieces":[],"trayPieces":["GL","GI","GT","GS","RL","RT","RI","RS","BL","YI","YS","BI","BT","BS","YL","YT"],"parTimeSec":300,"solution":[{"id":"GL","x":0,"y":0,"rot":0,"flip":0},{"id":"GI","x":1,"y":0,"rot":1,"flip":0},{"id":"GT","x":5,"y":0,"rot":0,"flip":0},{"id":"GS","x":1,"y":1,"rot":0,"flip":1},{"id":"RL","x":3,"y":1,"rot":2,"flip":0},{"id":"RT","x":5,"y":1,"rot":3,"flip":0},{"id":"RI","x":7,"y":1,"rot":0,"flip":0},{"id":"RS","x":0,"y":3,"rot":1,"flip":0},{"id":"BL","x":1,"y":3,"rot":2,"flip":0},{"id":"YI","x":3,"y":3,"rot":0,"flip":0},{"id":"YS","x":5,"y":3,"rot":1,"flip":1},{"id":"BI","x":4,"y":4,"rot":0,"flip":0},{"id":"BT","x":0,"y":5,"rot":3,"flip":0},{"id":"BS","x":5,"y":5,"rot":1,"flip":1},{"id":"YL","x":6,"y":5,"rot":0,"flip":1},{"id":"YT","x":1,"y":6,"rot":2,"flip":0}]},
  {"id":79,"tier":"Expert","board":{"w":8,"h":8},"lockedPieces":[],"trayPieces":["GL","GI","GT","GS","RL","RT","RI","RS","BL","YI","YS","BI","YT","BS","BT","YL"],"parTimeSec":300,"solution":[{"id":"GL","x":0,"y":0,"rot":0,"flip":0},{"id":"GI","x":1,"y":0,"rot":1,"flip":0},{"id":"GT","x":5,"y":0,"rot":0,"flip":0},{"id":"GS","x":1,"y":1,"rot":0,"flip":1},{"id":"RL","x":3,"y":1,"rot":2,"flip":0},{"id":"RT","x":5,"y":1,"rot":3,"flip":0},{"id":"RI","x":7,"y":1,"rot":0,"flip":0},{"id":"RS","x":0,"y":3,"rot":1,"flip":0},{"id":"BL","x":1,"y":3,"rot":2,"flip":0},{"id":"YI","x":3,"y":3,"rot":0,"flip":0},{"id":"YS","x":5,"y":3,"rot":1,"flip":1},{"id":"BI","x":4,"y":4,"rot":0,"flip":0},{"id":"YT","x":0,"y":5,"rot":3,"flip":0},{"id":"BS","x":5,"y":5,"rot":0,"flip":0},{"id":"BT","x":1,"y":6,"rot":2,"flip":0},{"id":"YL","x":5,"y":6,"rot":3,"flip":0}]},
  {"id":80,"tier":"Expert","board":{"w":8,"h":8},"lockedPieces":[],"trayPieces":["GL","GI","GT","GS","RL","RT","RI","RS","BL","YI","YS","BI","YT","BS","YL","BT"],"parTimeSec":300,"solution":[{"id":"GL","x":0,"y":0,"rot":0,"flip":0},{"id":"GI","x":1,"y":0,"rot":1,"flip":0},{"id":"GT","x":5,"y":0,"rot":0,"flip":0},{"id":"GS","x":1,"y":1,"rot":0,"flip":1},{"id":"RL","x":3,"y":1,"rot":2,"flip":0},{"id":"RT","x":5,"y":1,"rot":3,"flip":0},{"id":"RI","x":7,"y":1,"rot":0,"flip":0},{"id":"RS","x":0,"y":3,"rot":1,"flip":0},{"id":"BL","x":1,"y":3,"rot":2,"flip":0},{"id":"YI","x":3,"y":3,"rot":0,"flip":0},{"id":"YS","x":5,"y":3,"rot":1,"flip":1},{"id":"BI","x":4,"y":4,"rot":0,"flip":0},{"id":"YT","x":0,"y":5,"rot":3,"flip":0},{"id":"BS","x":5,"y":5,"rot":1,"flip":1},{"id":"YL","x":6,"y":5,"rot":0,"flip":1},{"id":"BT","x":1,"y":6,"rot":2,"flip":0}]},
  {"id":81,"tier":"Master","board":{"w":8,"h":8},"lockedPieces":[],"trayPieces":["GL","GI","GT","GS","RL","RT","RI","RS","BL","YS","BI","YI","BT","BS","YL","YT"],"parTimeSec":280,"solution":[{"id":"GL","x":0,"y":0,"rot":0,"flip":0},{"id":"GI","x":1,"y":0,"rot":1,"flip":0},{"id":"GT","x":5,"y":0,"rot":0,"flip":0},{"id":"GS","x":1,"y":1,"rot":0,"flip":1},{"id":"RL","x":3,"y":1,"rot":2,"flip":0},{"id":"RT","x":5,"y":1,"rot":3,"flip":0},{"id":"RI","x":7,"y":1,"rot":0,"flip":0},{"id":"RS","x":0,"y":3,"rot":1,"flip":0},{"id":"BL","x":1,"y":3,"rot":2,"flip":0},{"id":"YS","x":3,"y":3,"rot":1,"flip":0},{"id":"BI","x":6,"y":3,"rot":0,"flip":0},{"id":"YI","x":5,"y":4,"rot":0,"flip":0},{"id":"BT","x":0,"y":5,"rot":3,"flip":0},{"id":"BS","x":3,"y":5,"rot":1,"flip":0},{"id":"YL","x":6,"y":5,"rot":0,"flip":1},{"id":"YT","x":1,"y":6,"rot":2,"flip":0}]},
  {"id":82,"tier":"Master","board":{"w":8,"h":8},"lockedPieces":[],"trayPieces":["GL","GI","GT","GS","RL","RT","RI","RS","BL","YS","BI","YI","YT","BS","YL","BT"],"parTimeSec":280,"solution":[{"id":"GL","x":0,"y":0,"rot":0,"flip":0},{"id":"GI","x":1,"y":0,"rot":1,"flip":0},{"id":"GT","x":5,"y":0,"rot":0,"flip":0},{"id":"GS","x":1,"y":1,"rot":0,"flip":1},{"id":"RL","x":3,"y":1,"rot":2,"flip":0},{"id":"RT","x":5,"y":1,"rot":3,"flip":0},{"id":"RI","x":7,"y":1,"rot":0,"flip":0},{"id":"RS","x":0,"y":3,"rot":1,"flip":0},{"id":"BL","x":1,"y":3,"rot":2,"flip":0},{"id":"YS","x":3,"y":3,"rot":1,"flip":0},{"id":"BI","x":6,"y":3,"rot":0,"flip":0},{"id":"YI","x":5,"y":4,"rot":0,"flip":0},{"id":"YT","x":0,"y":5,"rot":3,"flip":0},{"id":"BS","x":3,"y":5,"rot":1,"flip":0},{"id":"YL","x":6,"y":5,"rot":0,"flip":1},{"id":"BT","x":1,"y":6,"rot":2,"flip":0}]},
  {"id":83,"tier":"Master","board":{"w":8,"h":8},"lockedPieces":[],"trayPieces":["GL","GI","GT","GS","RL","RT","RI","RS","BL","YS","YI","BI","BT","BS","YL","YT"],"parTimeSec":280,"solution":[{"id":"GL","x":0,"y":0,"rot":0,"flip":0},{"id":"GI","x":1,"y":0,"rot":1,"flip":0},{"id":"GT","x":5,"y":0,"rot":0,"flip":0},{"id":"GS","x":1,"y":1,"rot":0,"flip":1},{"id":"RL","x":3,"y":1,"rot":2,"flip":0},{"id":"RT","x":5,"y":1,"rot":3,"flip":0},{"id":"RI","x":7,"y":1,"rot":0,"flip":0},{"id":"RS","x":0,"y":3,"rot":1,"flip":0},{"id":"BL","x":1,"y":3,"rot":2,"flip":0},{"id":"YS","x":3,"y":3,"rot":1,"flip":0},{"id":"YI","x":6,"y":3,"rot":0,"flip":0},{"id":"BI","x":5,"y":4,"rot":0,"flip":0},{"id":"BT","x":0,"y":5,"rot":3,"flip":0},{"id":"BS","x":3,"y":5,"rot":1,"flip":0},{"id":"YL","x":6,"y":5,"rot":0,"flip":1},{"id":"YT","x":1,"y":6,"rot":2,"flip":0}]},
  {"id":84,"tier":"Master","board":{"w":8,"h":8},"lockedPieces":[],"trayPieces":["GL","GI","GT","GS","RL","RT","RI","RS","BL","YS","YI","BI","YT","BS","YL","BT"],"parTimeSec":280,"solution":[{"id":"GL","x":0,"y":0,"rot":0,"flip":0},{"id":"GI","x":1,"y":0,"rot":1,"flip":0},{"id":"GT","x":5,"y":0,"rot":0,"flip":0},{"id":"GS","x":1,"y":1,"rot":0,"flip":1},{"id":"RL","x":3,"y":1,"rot":2,"flip":0},{"id":"RT","x":5,"y":1,"rot":3,"flip":0},{"id":"RI","x":7,"y":1,"rot":0,"flip":0},{"id":"RS","x":0,"y":3,"rot":1,"flip":0},{"id":"BL","x":1,"y":3,"rot":2,"flip":0},{"id":"YS","x":3,"y":3,"rot":1,"flip":0},{"id":"YI","x":6,"y":3,"rot":0,"flip":0},{"id":"BI","x":5,"y":4,"rot":0,"flip":0},{"id":"YT","x":0,"y":5,"rot":3,"flip":0},{"id":"BS","x":3,"y":5,"rot":1,"flip":0},{"id":"YL","x":6,"y":5,"rot":0,"flip":1},{"id":"BT","x":1,"y":6,"rot":2,"flip":0}]},
  {"id":85,"tier":"Master","board":{"w":8,"h":8},"lockedPieces":[],"trayPieces":["GL","GI","GT","GS","RL","RT","RI","RS","BT","BI","BS","YT","BL","YL","YS","YI"],"parTimeSec":280,"solution":[{"id":"GL","x":0,"y":0,"rot":0,"flip":0},{"id":"GI","x":1,"y":0,"rot":1,"flip":0},{"id":"GT","x":5,"y":0,"rot":0,"flip":0},{"id":"GS","x":1,"y":1,"rot":0,"flip":1},{"id":"RL","x":3,"y":1,"rot":2,"flip":0},{"id":"RT","x":5,"y":1,"rot":3,"flip":0},{"id":"RI","x":7,"y":1,"rot":0,"flip":0},{"id":"RS","x":0,"y":3,"rot":1,"flip":0},{"id":"BT","x":1,"y":3,"rot":0,"flip":0},{"id":"BI","x":6,"y":3,"rot":0,"flip":0},{"id":"BS","x":2,"y":4,"rot":0,"flip":0},{"id":"YT","x":4,"y":4,"rot":1,"flip":0},{"id":"BL","x":0,"y":5,"rot":1,"flip":1},{"id":"YL","x":6,"y":5,"rot":0,"flip":1},{"id":"YS","x":3,"y":6,"rot":0,"flip":1},{"id":"YI","x":0,"y":7,"rot":1,"flip":0}]},
  {"id":86,"tier":"Master","board":{"w":8,"h":8},"lockedPieces":[],"trayPieces":["GL","GI","GT","GS","RL","RT","RI","RS","BT","BI","BS","YT","YL","BL","YS","YI"],"parTimeSec":280,"solution":[{"id":"GL","x":0,"y":0,"rot":0,"flip":0},{"id":"GI","x":1,"y":0,"rot":1,"flip":0},{"id":"GT","x":5,"y":0,"rot":0,"flip":0},{"id":"GS","x":1,"y":1,"rot":0,"flip":1},{"id":"RL","x":3,"y":1,"rot":2,"flip":0},{"id":"RT","x":5,"y":1,"rot":3,"flip":0},{"id":"RI","x":7,"y":1,"rot":0,"flip":0},{"id":"RS","x":0,"y":3,"rot":1,"flip":0},{"id":"BT","x":1,"y":3,"rot":0,"flip":0},{"id":"BI","x":6,"y":3,"rot":0,"flip":0},{"id":"BS","x":2,"y":4,"rot":0,"flip":0},{"id":"YT","x":4,"y":4,"rot":1,"flip":0},{"id":"YL","x":0,"y":5,"rot":1,"flip":1},{"id":"BL","x":6,"y":5,"rot":0,"flip":1},{"id":"YS","x":3,"y":6,"rot":0,"flip":1},{"id":"YI","x":0,"y":7,"rot":1,"flip":0}]},
  {"id":87,"tier":"Master","board":{"w":8,"h":8},"lockedPieces":[],"trayPieces":["GL","GI","GT","GS","RL","RT","RI","RS","BT","BI","BS","YI","BL","YT","YL","YS"],"parTimeSec":280,"solution":[{"id":"GL","x":0,"y":0,"rot":0,"flip":0},{"id":"GI","x":1,"y":0,"rot":1,"flip":0},{"id":"GT","x":5,"y":0,"rot":0,"flip":0},{"id":"GS","x":1,"y":1,"rot":0,"flip":1},{"id":"RL","x":3,"y":1,"rot":2,"flip":0},{"id":"RT","x":5,"y":1,"rot":3,"flip":0},{"id":"RI","x":7,"y":1,"rot":0,"flip":0},{"id":"RS","x":0,"y":3,"rot":1,"flip":0},{"id":"BT","x":1,"y":3,"rot":0,"flip":0},{"id":"BI","x":6,"y":3,"rot":0,"flip":0},{"id":"BS","x":2,"y":4,"rot":0,"flip":0},{"id":"YI","x":5,"y":4,"rot":0,"flip":0},{"id":"BL","x":0,"y":5,"rot":0,"flip":0},{"id":"YT","x":3,"y":5,"rot":1,"flip":0},{"id":"YL","x":6,"y":5,"rot":0,"flip":1},{"id":"YS","x":1,"y":6,"rot":0,"flip":1}]},
  {"id":88,"tier":"Master","board":{"w":8,"h":8},"lockedPieces":[],"trayPieces":["GL","GI","GT","GS","RL","RT","RI","RS","BT","BI","BS","YI","YL","YT","BL","YS"],"parTimeSec":280,"solution":[{"id":"GL","x":0,"y":0,"rot":0,"flip":0},{"id":"GI","x":1,"y":0,"rot":1,"flip":0},{"id":"GT","x":5,"y":0,"rot":0,"flip":0},{"id":"GS","x":1,"y":1,"rot":0,"flip":1},{"id":"RL","x":3,"y":1,"rot":2,"flip":0},{"id":"RT","x":5,"y":1,"rot":3,"flip":0},{"id":"RI","x":7,"y":1,"rot":0,"flip":0},{"id":"RS","x":0,"y":3,"rot":1,"flip":0},{"id":"BT","x":1,"y":3,"rot":0,"flip":0},{"id":"BI","x":6,"y":3,"rot":0,"flip":0},{"id":"BS","x":2,"y":4,"rot":0,"flip":0},{"id":"YI","x":5,"y":4,"rot":0,"flip":0},{"id":"YL","x":0,"y":5,"rot":0,"flip":0},{"id":"YT","x":3,"y":5,"rot":1,"flip":0},{"id":"BL","x":6,"y":5,"rot":0,"flip":1},{"id":"YS","x":1,"y":6,"rot":0,"flip":1}]},
  {"id":89,"tier":"Master","board":{"w":8,"h":8},"lockedPieces":[],"trayPieces":["GL","GI","GT","GS","RL","RT","RI","RS","BT","BI","BS","YI","YT","BL","YL","YS"],"parTimeSec":280,"solution":[{"id":"GL","x":0,"y":0,"rot":0,"flip":0},{"id":"GI","x":1,"y":0,"rot":1,"flip":0},{"id":"GT","x":5,"y":0,"rot":0,"flip":0},{"id":"GS","x":1,"y":1,"rot":0,"flip":1},{"id":"RL","x":3,"y":1,"rot":2,"flip":0},{"id":"RT","x":5,"y":1,"rot":3,"flip":0},{"id":"RI","x":7,"y":1,"rot":0,"flip":0},{"id":"RS","x":0,"y":3,"rot":1,"flip":0},{"id":"BT","x":1,"y":3,"rot":0,"flip":0},{"id":"BI","x":6,"y":3,"rot":0,"flip":0},{"id":"BS","x":2,"y":4,"rot":0,"flip":0},{"id":"YI","x":5,"y":4,"rot":0,"flip":0},{"id":"YT","x":0,"y":5,"rot":3,"flip":0},{"id":"BL","x":3,"y":5,"rot":0,"flip":1},{"id":"YL","x":6,"y":5,"rot":0,"flip":1},{"id":"YS","x":1,"y":6,"rot":0,"flip":0}]},
  {"id":90,"tier":"Master","board":{"w":8,"h":8},"lockedPieces":[],"trayPieces":["GL","GI","GT","GS","RL","RT","RI","RS","BT","BI","BS","YI","YT","YL","BL","YS"],"parTimeSec":280,"solution":[{"id":"GL","x":0,"y":0,"rot":0,"flip":0},{"id":"GI","x":1,"y":0,"rot":1,"flip":0},{"id":"GT","x":5,"y":0,"rot":0,"flip":0},{"id":"GS","x":1,"y":1,"rot":0,"flip":1},{"id":"RL","x":3,"y":1,"rot":2,"flip":0},{"id":"RT","x":5,"y":1,"rot":3,"flip":0},{"id":"RI","x":7,"y":1,"rot":0,"flip":0},{"id":"RS","x":0,"y":3,"rot":1,"flip":0},{"id":"BT","x":1,"y":3,"rot":0,"flip":0},{"id":"BI","x":6,"y":3,"rot":0,"flip":0},{"id":"BS","x":2,"y":4,"rot":0,"flip":0},{"id":"YI","x":5,"y":4,"rot":0,"flip":0},{"id":"YT","x":0,"y":5,"rot":3,"flip":0},{"id":"YL","x":3,"y":5,"rot":0,"flip":1},{"id":"BL","x":6,"y":5,"rot":0,"flip":1},{"id":"YS","x":1,"y":6,"rot":0,"flip":0}]},
  {"id":91,"tier":"Master","board":{"w":8,"h":8},"lockedPieces":[],"trayPieces":["GL","GI","GT","GS","RL","RT","RI","RS","BT","BI","YS","YT","BL","YL","BS","YI"],"parTimeSec":260,"solution":[{"id":"GL","x":0,"y":0,"rot":0,"flip":0},{"id":"GI","x":1,"y":0,"rot":1,"flip":0},{"id":"GT","x":5,"y":0,"rot":0,"flip":0},{"id":"GS","x":1,"y":1,"rot":0,"flip":1},{"id":"RL","x":3,"y":1,"rot":2,"flip":0},{"id":"RT","x":5,"y":1,"rot":3,"flip":0},{"id":"RI","x":7,"y":1,"rot":0,"flip":0},{"id":"RS","x":0,"y":3,"rot":1,"flip":0},{"id":"BT","x":1,"y":3,"rot":0,"flip":0},{"id":"BI","x":6,"y":3,"rot":0,"flip":0},{"id":"YS","x":2,"y":4,"rot":0,"flip":0},{"id":"YT","x":4,"y":4,"rot":1,"flip":0},{"id":"BL","x":0,"y":5,"rot":1,"flip":1},{"id":"YL","x":6,"y":5,"rot":0,"flip":1},{"id":"BS","x":3,"y":6,"rot":0,"flip":1},{"id":"YI","x":0,"y":7,"rot":1,"flip":0}]},
  {"id":92,"tier":"Master","board":{"w":8,"h":8},"lockedPieces":[],"trayPieces":["GL","GI","GT","GS","RL","RT","RI","RS","BT","BI","YS","YT","YL","BL","BS","YI"],"parTimeSec":260,"solution":[{"id":"GL","x":0,"y":0,"rot":0,"flip":0},{"id":"GI","x":1,"y":0,"rot":1,"flip":0},{"id":"GT","x":5,"y":0,"rot":0,"flip":0},{"id":"GS","x":1,"y":1,"rot":0,"flip":1},{"id":"RL","x":3,"y":1,"rot":2,"flip":0},{"id":"RT","x":5,"y":1,"rot":3,"flip":0},{"id":"RI","x":7,"y":1,"rot":0,"flip":0},{"id":"RS","x":0,"y":3,"rot":1,"flip":0},{"id":"BT","x":1,"y":3,"rot":0,"flip":0},{"id":"BI","x":6,"y":3,"rot":0,"flip":0},{"id":"YS","x":2,"y":4,"rot":0,"flip":0},{"id":"YT","x":4,"y":4,"rot":1,"flip":0},{"id":"YL","x":0,"y":5,"rot":1,"flip":1},{"id":"BL","x":6,"y":5,"rot":0,"flip":1},{"id":"BS","x":3,"y":6,"rot":0,"flip":1},{"id":"YI","x":0,"y":7,"rot":1,"flip":0}]},
  {"id":93,"tier":"Master","board":{"w":8,"h":8},"lockedPieces":[],"trayPieces":["GL","GI","GT","GS","RL","RT","RI","RS","BT","BI","YS","YI","BL","YT","YL","BS"],"parTimeSec":260,"solution":[{"id":"GL","x":0,"y":0,"rot":0,"flip":0},{"id":"GI","x":1,"y":0,"rot":1,"flip":0},{"id":"GT","x":5,"y":0,"rot":0,"flip":0},{"id":"GS","x":1,"y":1,"rot":0,"flip":1},{"id":"RL","x":3,"y":1,"rot":2,"flip":0},{"id":"RT","x":5,"y":1,"rot":3,"flip":0},{"id":"RI","x":7,"y":1,"rot":0,"flip":0},{"id":"RS","x":0,"y":3,"rot":1,"flip":0},{"id":"BT","x":1,"y":3,"rot":0,"flip":0},{"id":"BI","x":6,"y":3,"rot":0,"flip":0},{"id":"YS","x":2,"y":4,"rot":0,"flip":0},{"id":"YI","x":5,"y":4,"rot":0,"flip":0},{"id":"BL","x":0,"y":5,"rot":0,"flip":0},{"id":"YT","x":3,"y":5,"rot":1,"flip":0},{"id":"YL","x":6,"y":5,"rot":0,"flip":1},{"id":"BS","x":1,"y":6,"rot":0,"flip":1}]},
  {"id":94,"tier":"Master","board":{"w":8,"h":8},"lockedPieces":[],"trayPieces":["GL","GI","GT","GS","RL","RT","RI","RS","BT","BI","YS","YI","YL","YT","BL","BS"],"parTimeSec":260,"solution":[{"id":"GL","x":0,"y":0,"rot":0,"flip":0},{"id":"GI","x":1,"y":0,"rot":1,"flip":0},{"id":"GT","x":5,"y":0,"rot":0,"flip":0},{"id":"GS","x":1,"y":1,"rot":0,"flip":1},{"id":"RL","x":3,"y":1,"rot":2,"flip":0},{"id":"RT","x":5,"y":1,"rot":3,"flip":0},{"id":"RI","x":7,"y":1,"rot":0,"flip":0},{"id":"RS","x":0,"y":3,"rot":1,"flip":0},{"id":"BT","x":1,"y":3,"rot":0,"flip":0},{"id":"BI","x":6,"y":3,"rot":0,"flip":0},{"id":"YS","x":2,"y":4,"rot":0,"flip":0},{"id":"YI","x":5,"y":4,"rot":0,"flip":0},{"id":"YL","x":0,"y":5,"rot":0,"flip":0},{"id":"YT","x":3,"y":5,"rot":1,"flip":0},{"id":"BL","x":6,"y":5,"rot":0,"flip":1},{"id":"BS","x":1,"y":6,"rot":0,"flip":1}]},
  {"id":95,"tier":"Master","board":{"w":8,"h":8},"lockedPieces":[],"trayPieces":["GL","GI","GT","GS","RL","RT","RI","RS","BT","BI","YS","YI","YT","BL","YL","BS"],"parTimeSec":260,"solution":[{"id":"GL","x":0,"y":0,"rot":0,"flip":0},{"id":"GI","x":1,"y":0,"rot":1,"flip":0},{"id":"GT","x":5,"y":0,"rot":0,"flip":0},{"id":"GS","x":1,"y":1,"rot":0,"flip":1},{"id":"RL","x":3,"y":1,"rot":2,"flip":0},{"id":"RT","x":5,"y":1,"rot":3,"flip":0},{"id":"RI","x":7,"y":1,"rot":0,"flip":0},{"id":"RS","x":0,"y":3,"rot":1,"flip":0},{"id":"BT","x":1,"y":3,"rot":0,"flip":0},{"id":"BI","x":6,"y":3,"rot":0,"flip":0},{"id":"YS","x":2,"y":4,"rot":0,"flip":0},{"id":"YI","x":5,"y":4,"rot":0,"flip":0},{"id":"YT","x":0,"y":5,"rot":3,"flip":0},{"id":"BL","x":3,"y":5,"rot":0,"flip":1},{"id":"YL","x":6,"y":5,"rot":0,"flip":1},{"id":"BS","x":1,"y":6,"rot":0,"flip":0}]},
  {"id":96,"tier":"Master","board":{"w":8,"h":8},"lockedPieces":[],"trayPieces":["GL","GI","GT","GS","RL","RT","RI","RS","BT","BI","YS","YI","YT","YL","BL","BS"],"parTimeSec":260,"solution":[{"id":"GL","x":0,"y":0,"rot":0,"flip":0},{"id":"GI","x":1,"y":0,"rot":1,"flip":0},{"id":"GT","x":5,"y":0,"rot":0,"flip":0},{"id":"GS","x":1,"y":1,"rot":0,"flip":1},{"id":"RL","x":3,"y":1,"rot":2,"flip":0},{"id":"RT","x":5,"y":1,"rot":3,"flip":0},{"id":"RI","x":7,"y":1,"rot":0,"flip":0},{"id":"RS","x":0,"y":3,"rot":1,"flip":0},{"id":"BT","x":1,"y":3,"rot":0,"flip":0},{"id":"BI","x":6,"y":3,"rot":0,"flip":0},{"id":"YS","x":2,"y":4,"rot":0,"flip":0},{"id":"YI","x":5,"y":4,"rot":0,"flip":0},{"id":"YT","x":0,"y":5,"rot":3,"flip":0},{"id":"YL","x":3,"y":5,"rot":0,"flip":1},{"id":"BL","x":6,"y":5,"rot":0,"flip":1},{"id":"BS","x":1,"y":6,"rot":0,"flip":0}]},
  {"id":97,"tier":"Master","board":{"w":8,"h":8},"lockedPieces":[],"trayPieces":["GL","GI","GT","GS","RL","RT","RI","RS","BT","BS","BI","YI","BL","YT","YS","YL"],"parTimeSec":260,"solution":[{"id":"GL","x":0,"y":0,"rot":0,"flip":0},{"id":"GI","x":1,"y":0,"rot":1,"flip":0},{"id":"GT","x":5,"y":0,"rot":0,"flip":0},{"id":"GS","x":1,"y":1,"rot":0,"flip":1},{"id":"RL","x":3,"y":1,"rot":2,"flip":0},{"id":"RT","x":5,"y":1,"rot":3,"flip":0},{"id":"RI","x":7,"y":1,"rot":0,"flip":0},{"id":"RS","x":0,"y":3,"rot":1,"flip":0},{"id":"BT","x":1,"y":3,"rot":0,"flip":0},{"id":"BS","x":5,"y":3,"rot":1,"flip":1},{"id":"BI","x":3,"y":4,"rot":0,"flip":0},{"id":"YI","x":4,"y":4,"rot":0,"flip":0},{"id":"BL","x":0,"y":5,"rot":0,"flip":0},{"id":"YT","x":1,"y":5,"rot":1,"flip":0},{"id":"YS","x":5,"y":5,"rot":0,"flip":0},{"id":"YL","x":5,"y":6,"rot":3,"flip":0}]},
  {"id":98,"tier":"Master","board":{"w":8,"h":8},"lockedPieces":[],"trayPieces":["GL","GI","GT","GS","RL","RT","RI","RS","BT","BS","BI","YI","BL","YT","YS","YL"],"parTimeSec":260,"solution":[{"id":"GL","x":0,"y":0,"rot":0,"flip":0},{"id":"GI","x":1,"y":0,"rot":1,"flip":0},{"id":"GT","x":5,"y":0,"rot":0,"flip":0},{"id":"GS","x":1,"y":1,"rot":0,"flip":1},{"id":"RL","x":3,"y":1,"rot":2,"flip":0},{"id":"RT","x":5,"y":1,"rot":3,"flip":0},{"id":"RI","x":7,"y":1,"rot":0,"flip":0},{"id":"RS","x":0,"y":3,"rot":1,"flip":0},{"id":"BT","x":1,"y":3,"rot":0,"flip":0},{"id":"BS","x":5,"y":3,"rot":1,"flip":1},{"id":"BI","x":3,"y":4,"rot":0,"flip":0},{"id":"YI","x":4,"y":4,"rot":0,"flip":0},{"id":"BL","x":0,"y":5,"rot":0,"flip":0},{"id":"YT","x":1,"y":5,"rot":1,"flip":0},{"id":"YS","x":5,"y":5,"rot":1,"flip":1},{"id":"YL","x":6,"y":5,"rot":0,"flip":1}]},
  {"id":99,"tier":"Master","board":{"w":8,"h":8},"lockedPieces":[],"trayPieces":["GL","GI","GT","GS","RL","RT","RI","RS","BT","BS","BI","YI","YL","YT","YS","BL"],"parTimeSec":260,"solution":[{"id":"GL","x":0,"y":0,"rot":0,"flip":0},{"id":"GI","x":1,"y":0,"rot":1,"flip":0},{"id":"GT","x":5,"y":0,"rot":0,"flip":0},{"id":"GS","x":1,"y":1,"rot":0,"flip":1},{"id":"RL","x":3,"y":1,"rot":2,"flip":0},{"id":"RT","x":5,"y":1,"rot":3,"flip":0},{"id":"RI","x":7,"y":1,"rot":0,"flip":0},{"id":"RS","x":0,"y":3,"rot":1,"flip":0},{"id":"BT","x":1,"y":3,"rot":0,"flip":0},{"id":"BS","x":5,"y":3,"rot":1,"flip":1},{"id":"BI","x":3,"y":4,"rot":0,"flip":0},{"id":"YI","x":4,"y":4,"rot":0,"flip":0},{"id":"YL","x":0,"y":5,"rot":0,"flip":0},{"id":"YT","x":1,"y":5,"rot":1,"flip":0},{"id":"YS","x":5,"y":5,"rot":0,"flip":0},{"id":"BL","x":5,"y":6,"rot":3,"flip":0}]},
  {"id":100,"tier":"Master","board":{"w":8,"h":8},"lockedPieces":[],"trayPieces":["GL","GI","GT","GS","RL","RT","RI","RS","BT","BS","BI","YI","YL","YT","YS","BL"],"parTimeSec":260,"solution":[{"id":"GL","x":0,"y":0,"rot":0,"flip":0},{"id":"GI","x":1,"y":0,"rot":1,"flip":0},{"id":"GT","x":5,"y":0,"rot":0,"flip":0},{"id":"GS","x":1,"y":1,"rot":0,"flip":1},{"id":"RL","x":3,"y":1,"rot":2,"flip":0},{"id":"RT","x":5,"y":1,"rot":3,"flip":0},{"id":"RI","x":7,"y":1,"rot":0,"flip":0},{"id":"RS","x":0,"y":3,"rot":1,"flip":0},{"id":"BT","x":1,"y":3,"rot":0,"flip":0},{"id":"BS","x":5,"y":3,"rot":1,"flip":1},{"id":"BI","x":3,"y":4,"rot":0,"flip":0},{"id":"YI","x":4,"y":4,"rot":0,"flip":0},{"id":"YL","x":0,"y":5,"rot":0,"flip":0},{"id":"YT","x":1,"y":5,"rot":1,"flip":0},{"id":"YS","x":5,"y":5,"rot":1,"flip":1},{"id":"BL","x":6,"y":5,"rot":0,"flip":1}]},
];


const LEVEL_BY_ID = Object.fromEntries(LEVELS.map((l) => [l.id, l]));

// ---- Endless generator (101+) ----
function bpzSeed(n) { let x = (n | 0) ^ 0x9e3779b9; return function () { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return (x >>> 0) / 4294967296; }; }
function bpzShuffle(arr, rnd) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
let _bpzPlacements = null;
function bpzPlacements() {
  if (_bpzPlacements) return _bpzPlacements;
  const out = {};
  for (const p of PIECES) {
    const shapeSet = new Set(); const forms = [];
    for (let flip = 0; flip < 2; flip++) for (let rot = 0; rot < 4; rot++) {
      const cells = cellsFor(p.id, rot, flip);
      const sk = cells.map((c) => c.join(",")).join(";");
      if (shapeSet.has(sk)) continue; shapeSet.add(sk);
      forms.push({ rot, flip, cells });
    }
    const pls = [];
    for (const f of forms) {
      let maxR = 0, maxC = 0;
      for (const [r, c] of f.cells) { if (r > maxR) maxR = r; if (c > maxC) maxC = c; }
      for (let y = 0; y <= 7 - maxR; y++) for (let x = 0; x <= 7 - maxC; x++) pls.push({ id: p.id, x, y, rot: f.rot, flip: f.flip, cells: f.cells });
    }
    out[p.id] = pls;
  }
  _bpzPlacements = out;
  return out;
}
function generateEndlessLevel(n) {
  const rnd = bpzSeed(n * 2654435761);
  const pieceOrder = bpzShuffle(PIECES.map((p) => p.id), rnd);
  const plsBy = bpzPlacements();
  const ordered = {};
  for (const id of pieceOrder) ordered[id] = bpzShuffle(plsBy[id], rnd);
  const board = Array(64).fill(null);
  const used = new Set();
  const sol = [];
  function firstEmpty() { for (let i = 0; i < 64; i++) if (board[i] === null) return i; return -1; }
  function canPl(pl) { for (const [dr, dc] of pl.cells) { const idx = (pl.y + dr) * 8 + (pl.x + dc); if (board[idx] !== null) return false; } return true; }
  function placePl(pl) { for (const [dr, dc] of pl.cells) board[(pl.y + dr) * 8 + (pl.x + dc)] = pl.id; }
  function unplacePl(pl) { for (const [dr, dc] of pl.cells) board[(pl.y + dr) * 8 + (pl.x + dc)] = null; }
  function solve() {
    const empty = firstEmpty();
    if (empty === -1) return true;
    const er = Math.floor(empty / 8), ec = empty % 8;
    for (const pid of pieceOrder) {
      if (used.has(pid)) continue;
      const pls = ordered[pid];
      for (let i = 0; i < pls.length; i++) {
        const pl = pls[i];
        let covers = false;
        for (let k = 0; k < pl.cells.length; k++) { const dr = pl.cells[k][0], dc = pl.cells[k][1]; if (pl.y + dr === er && pl.x + dc === ec) { covers = true; break; } }
        if (!covers) continue;
        if (!canPl(pl)) continue;
        used.add(pid); placePl(pl); sol.push(pl);
        if (solve()) return true;
        sol.pop(); unplacePl(pl); used.delete(pid);
      }
    }
    return false;
  }
  solve();
  // Fallback: if somehow not solved (should not happen), reuse level 100 solution
  const finalSol = sol.length === 16 ? sol : LEVELS[99].solution.map((s) => ({ ...s, cells: cellsFor(s.id, s.rot, s.flip) }));
  const solNorm = finalSol.map((s) => ({ id: s.id, x: s.x, y: s.y, rot: s.rot, flip: s.flip }));
  // Difficulty curve for endless: mostly 0 locked, occasional 1 locked early 101+
  const lockedCount = n <= 110 ? (n % 3 === 0 ? 1 : 0) : 0;
  const idsSorted = solNorm.map((x) => x.id).slice().sort();
  const lockedIds = new Set(idsSorted.slice(0, lockedCount));
  const lockedPieces = solNorm.filter((x) => lockedIds.has(x.id)).map((x) => ({ id: x.id, x: x.x, y: x.y, rot: x.rot, flip: x.flip }));
  const trayPieces = solNorm.filter((x) => !lockedIds.has(x.id)).map((x) => x.id);
  const solution = solNorm.filter((x) => !lockedIds.has(x.id)).map((x) => ({ id: x.id, x: x.x, y: x.y, rot: x.rot, flip: x.flip }));
  return { id: n, tier: "Endless", board: { w: 8, h: 8 }, lockedPieces, trayPieces, parTimeSec: 280, solution, endless: true };
}
function getLevel(n) {
  const num = Math.max(1, Math.floor(n));
  if (num <= LEVELS.length) return LEVEL_BY_ID[num] || LEVELS[0];
  return generateEndlessLevel(num);
}


const GAME_CSS = `
/* ---- block-puzzle (.bpz-) ---- */
.bpz-board{position:relative;display:flex;flex-direction:column;min-height:0;padding:12px;border:1px solid var(--gui-line);border-radius:14px;background:var(--gui-surface-soft);overflow:hidden}
.bpz.game-fill > .bpz-board{flex:1 1 auto;min-height:0}
.bpz-board:has(.gui-board-top){padding-top:72px}
.bpz-board:has(.gui-ov:not([hidden])){min-height:min(72dvh,640px)}
.bpz-wrap{display:flex;flex-direction:column;gap:12px;flex:1 1 auto;min-height:0;overflow:auto;overscroll-behavior:contain}
.bpz-stage{display:grid;grid-template-columns:minmax(0,1fr) minmax(220px,300px);gap:14px;align-items:start;min-height:0}
.bpz-board-area{display:flex;flex-direction:column;align-items:center;gap:10px;min-width:0}
.bpz-grid{position:relative;width:min(100%,480px);aspect-ratio:1/1;background:#e7dcc8;border:1px solid #c8b89a;border-radius:14px;box-shadow:inset 0 2px 8px rgba(0,0,0,.08);touch-action:none;user-select:none;-webkit-user-select:none}
.bpz-cells{position:absolute;inset:8px;display:grid;grid-template-columns:repeat(8,1fr);grid-template-rows:repeat(8,1fr);gap:2px}
.bpz-cell{background:rgba(255,255,255,.55);border-radius:4px;box-shadow:inset 0 1px 2px rgba(0,0,0,.08)}
.bpz-cell.is-hint{background:rgba(250,204,21,.45);box-shadow:inset 0 0 0 2px rgba(234,179,8,.8)}
.bpz-pieces-layer{position:absolute;inset:8px;pointer-events:none}
.bpz-placed{position:absolute;pointer-events:auto;cursor:grab;touch-action:none}
.bpz-placed.is-locked{cursor:default}
.bpz-placed.is-dragging{opacity:.35;cursor:grabbing}
.bpz-placed.is-selected .bpz-piece-body{outline:3px solid #1d4ed8;outline-offset:1px}
.bpz-piece-body{position:relative;width:100%;height:100%}
.bpz-block{position:absolute;border-radius:5px;box-shadow:inset 0 1px 0 rgba(255,255,255,.45), inset 0 -2px 0 rgba(0,0,0,.12), 0 1px 2px rgba(0,0,0,.15)}
.bpz-block::after{content:"";position:absolute;inset:18%;border-radius:3px;opacity:.35;background:currentColor}
.bpz-pattern-dots .bpz-block::after{inset:28%;border-radius:50%}
.bpz-pattern-diamond .bpz-block::after{inset:26%;border-radius:2px;transform:rotate(45deg)}
.bpz-pattern-ring .bpz-block::after{inset:22%;border-radius:50%;background:transparent;border:2px solid currentColor;opacity:.45}
.bpz-pattern-star .bpz-block::after{inset:20%;border-radius:2px;clip-path:polygon(50% 0%,61% 35%,98% 35%,68% 57%,79% 91%,50% 70%,21% 91%,32% 57%,2% 35%,39% 35%)}
.bpz-ghost{position:absolute;inset:8px;pointer-events:none;z-index:4}
.bpz-ghost-cell{position:absolute;border-radius:5px}
.bpz-ghost-cell.ok{background:rgba(74,222,128,.45);box-shadow:inset 0 0 0 2px rgba(22,163,74,.8)}
.bpz-ghost-cell.bad{background:rgba(248,113,113,.45);box-shadow:inset 0 0 0 2px rgba(220,38,38,.8)}
.bpz-tray{background:var(--gui-surface);border:1px solid var(--gui-line);border-radius:14px;padding:10px;min-height:0;display:flex;flex-direction:column;gap:8px}
.bpz-tray-head{display:flex;align-items:center;justify-content:space-between;font:700 11px/1 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.06em;color:var(--gui-muted);text-transform:uppercase}
.bpz-tray-list{display:flex;flex-wrap:wrap;gap:8px;align-content:flex-start;min-height:120px;max-height:min(52vh,420px);overflow:auto;padding:2px}
.bpz-tray-piece{position:relative;border:1px solid transparent;border-radius:12px;background:transparent;padding:8px;cursor:grab;touch-action:none;-webkit-tap-highlight-color:transparent}
.bpz-tray-piece:hover{background:rgba(15,23,42,.04)}
.bpz-tray-piece.is-selected{background:var(--gui-accent-soft,#eef2ff);border-color:rgba(59,130,246,.35)}
.bpz-tray-piece.is-dragging{opacity:.35}
.bpz-tray-piece .bpz-piece-body{width:var(--pw);height:var(--ph)}
.bpz-tray-empty{width:100%;padding:18px 10px;text-align:center;font:600 12px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--gui-muted)}
.bpz-float{position:fixed;z-index:1000;pointer-events:none;filter:drop-shadow(0 8px 18px rgba(0,0,0,.25))}
.bpz-float .bpz-piece-body{width:var(--pw);height:var(--ph)}
.bpz-toast{position:absolute;left:50%;bottom:14px;transform:translateX(-50%) translateY(8px);padding:8px 12px;border-radius:999px;background:rgba(22,24,29,.88);color:#fff;font:600 11px/1 ui-monospace,SFMono-Regular,Menlo,monospace;opacity:0;pointer-events:none;transition:opacity .18s,transform .18s;z-index:5;white-space:nowrap}
.bpz-toast.show{opacity:1;transform:translateX(-50%) translateY(0)}
.bpz-legend{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;font:600 11px/1 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--gui-muted)}
.bpz-legend span{display:inline-flex;align-items:center;gap:5px}
.bpz-legend i{width:10px;height:10px;border-radius:3px;display:inline-block}
.bpz-stars{font-size:28px;letter-spacing:2px;color:#f59e0b;text-align:center;margin:4px 0}
.bpz-over-meta{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;margin:0 0 12px;font:600 11px/1 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--gui-muted)}
.bpz-over-meta span{padding:4px 8px;border:1px solid var(--gui-line);border-radius:999px;background:var(--gui-surface)}
.bpz-shake{animation:bpz-shake .28s}
@keyframes bpz-shake{0%,100%{transform:translateX(0)}25%{transform:translateX(-4px)}50%{transform:translateX(4px)}75%{transform:translateX(-2px)}}
@media (max-width:900px){
  .bpz-stage{grid-template-columns:minmax(0,1fr)}
  .bpz-tray-list{max-height:220px}
}
@media (max-width:560px){
  .bpz-board:has(.gui-board-top){padding-top:96px}
  .bpz-grid{width:min(100%,420px)}
  .bpz-cells,.bpz-pieces-layer,.bpz-ghost{inset:6px}
}
`;
function loadJSON(key, fallback) {
  try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch { return fallback; }
}
function saveJSON(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* ignore */ }
}

function cellsFor(id, rot, flip) {
  const p = PIECE_BY_ID[id];
  return transform(p.base, rot, flip);
}
function pieceSize(cells) {
  let maxR = 0, maxC = 0;
  for (const [r, c] of cells) { if (r > maxR) maxR = r; if (c > maxC) maxC = c; }
  return { rows: maxR + 1, cols: maxC + 1 };
}

function makeInitialState(level) {
  const board = Array.from({ length: level.board.h }, () => Array(level.board.w).fill(null));
  const placed = {};
  for (const lp of level.lockedPieces) {
    const cells = cellsFor(lp.id, lp.rot, lp.flip);
    placed[lp.id] = { ...lp, locked: true, cells };
    for (const [dr, dc] of cells) board[lp.y + dr][lp.x + dc] = lp.id;
  }
  const tray = {};
  for (const id of level.trayPieces) tray[id] = { id, rot: 0, flip: 0 };
  return { board, placed, tray };
}

function cloneState(s) {
  return {
    board: s.board.map((row) => row.slice()),
    placed: Object.fromEntries(Object.entries(s.placed).map(([k, v]) => [k, { ...v, cells: v.cells.map((c) => c.slice()) }])),
    tray: Object.fromEntries(Object.entries(s.tray).map(([k, v]) => [k, { ...v }])),
  };
}

function canPlace(board, cells, y, x, ignoreId = null) {
  const h = board.length, w = board[0].length;
  for (const [dr, dc] of cells) {
    const nr = y + dr, nc = x + dc;
    if (nr < 0 || nc < 0 || nr >= h || nc >= w) return false;
    const occ = board[nr][nc];
    if (occ && occ !== ignoreId) return false;
  }
  return true;
}
function placeOnBoard(board, id, cells, y, x) {
  for (const [dr, dc] of cells) board[y + dr][x + dc] = id;
}
function removeFromBoard(board, id, cells, y, x) {
  for (const [dr, dc] of cells) { if (board[y + dr][x + dc] === id) board[y + dr][x + dc] = null; }
}
function isWin(level, state) {
  if (Object.keys(state.tray).length > 0) return false;
  for (let r = 0; r < level.board.h; r++) for (let c = 0; c < level.board.w; c++) if (!state.board[r][c]) return false;
  return true;
}
function starsFor(hintsUsed, elapsedSec, parTimeSec) {
  if (hintsUsed === 0 && elapsedSec <= parTimeSec) return 3;
  if (hintsUsed <= 1 || elapsedSec > parTimeSec) return 2;
  return 1;
}
function fmtTime(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
}

const GAME_CSS_USED = GAME_CSS; // reference to keep linter calm if needed
void GAME_CSS_USED;

export function mount(root, context = {}) {
  ensureGameStyle(META.id, GAME_CSS);
  const { category = META.category, onExit = () => {} } = context;

  // Reset legacy progress from pre-campaign versions
  for (const k of LEGACY_STORAGE_KEYS) { try { localStorage.removeItem(k); } catch {} }
  let progress = loadJSON(STORAGE_KEY, { unlocked: 1, stars: {}, bestScore: 0, schema: 2 });
  if (!progress || progress.schema !== 2) progress = { unlocked: 1, stars: {}, bestScore: 0, schema: 2 };
  if (!progress.unlocked) progress.unlocked = 1;
  if (!progress.stars) progress.stars = {};
  if (!progress.bestScore) progress.bestScore = 0;
  let settings = loadJSON(SETTINGS_KEY, { colorBlind: false });
  if (typeof settings.colorBlind !== "boolean") settings.colorBlind = false;

  let levelNum = Math.max(1, Math.floor(progress.unlocked || 1));
  let level = getLevel(levelNum);
  let state = makeInitialState(level);
  let undoStack = [];
  let selectedId = null;
  let hintCells = [];
  let hintsUsed = 0;
  let moves = 0;
  let startedAt = Date.now();
  let elapsedFrozen = 0;
  let freezeAt = 0;
  let tickTimer = null;
  let helpOpen = false;
  let cheatsOpen = false;
  let paused = false;
  let overOpen = false;
  let overData = null;
  let toastTimer = null;
  let destroyed = false;

  // Drag state
  let drag = null; // {id, from:'tray'|'board', origX, origY, rot, flip, cells, offsetR, offsetC, pointerId, el, ghostEl, startClient}
  let suppressClick = false;

  const ui = createGameShell(root, {
    prefix: "bpz",
    boardClass: "bpz-board",
    category,
    hud: {
      keys: { level: "level", score: "score", best: "best", time: "time", moves: "moves" },
      values: { level: 1, score: 0, best: progress.bestScore || 0, time: "0:00", moves: 0 },
    },
    info: [
      { key: "tier", label: "TIER", value: "Beginner" },
      { key: "hints", label: "HINTS", value: "3" },
      { key: "left", label: "LEFT", value: "0" },
    ],
    controls: [
      { label: "Undo", icon: "rotateCcw", attrs: ' data-act="undo" aria-label="Undo"' },
      { label: "Hint", icon: "lightbulb", attrs: ' data-act="hint" aria-label="Hint"' },
      { label: "Rotate", icon: "rotateCw", attrs: ' data-act="rotate" aria-label="Rotate piece"' },
      { label: "Flip", icon: "arrowLeftRight", attrs: ' data-act="flip" aria-label="Flip piece"' },
    ],
    board: {
      type: "builder",
      build(board, { mk }) {
        const wrap = mk("div", { class: "bpz-wrap" }, board);
        const stage = mk("div", { class: "bpz-stage" }, wrap);
        const boardArea = mk("div", { class: "bpz-board-area" }, stage);
        const grid = mk("div", { class: "bpz-grid", "data-grid": "" }, boardArea);
        const cells = mk("div", { class: "bpz-cells", "data-cells": "" }, grid);
        for (let i = 0; i < 64; i++) mk("div", { class: "bpz-cell", "data-cell-idx": String(i) }, cells);
        mk("div", { class: "bpz-pieces-layer", "data-placed-layer": "" }, grid);
        mk("div", { class: "bpz-ghost", "data-ghost": "" }, grid);
        const legend = mk("div", { class: "bpz-legend" }, boardArea);
        legend.innerHTML = `<span><i style="background:#4ade80"></i>Green</span><span><i style="background:#f87171"></i>Red</span><span><i style="background:#60a5fa"></i>Blue</span><span><i style="background:#facc15"></i>Yellow</span>`;
        const tray = mk("div", { class: "bpz-tray" }, stage);
        const head = mk("div", { class: "bpz-tray-head" }, tray);
        mk("span", { text: "Pieces" }, head);
        mk("span", { "data-tray-count": "", text: "" }, head);
        mk("div", { class: "bpz-tray-list", "data-tray": "" }, tray);
        mk("div", { class: "bpz-toast", "data-toast": "", "aria-live": "polite" }, board);
        return {};
      },
    },
    overlays: {
      help: {
        title: "How to play",
        closeLabel: "Close",
        closeAction: "help-close",
        sections: [
          { title: "Desktop", items: [
            "Drag a piece from the tray onto the board, or drag a placed piece to move it.",
            "Click a piece to select it, then press <span class=\"gui-kbd\">R</span> to rotate or <span class=\"gui-kbd\">F</span> to flip.",
            "Double-click a selected piece to flip it. Use <span class=\"gui-kbd\">Ctrl+Z</span> to undo.",
            "Press <span class=\"gui-kbd\">H</span> for help, <span class=\"gui-kbd\">C</span> for cheats, <span class=\"gui-kbd\">P</span> to pause.",
          ] },
          { title: "Mobile", items: [
            "Drag a piece from the tray onto the board. Tap a piece to select it.",
            "Use Rotate and Flip buttons for the selected piece. Double-tap a piece to flip.",
            "Drag a placed piece off the board or to a new spot to reposition it.",
          ] },
          { title: "Rules", items: [
            "Fill every empty cell on the 8x8 board using all tray pieces.",
            "Pieces cannot overlap, go outside the board, or cover locked pieces.",
            "Locked pieces (darker outline) cannot be moved. You can remove and re-place your pieces freely.",
            "Use Hint to reveal the correct position of one piece (3 free hints per level).",
          ] },
        ],
        note: "Press H to reopen this guide",
        primary: "Got it",
        primaryAction: "help-close",
      },
      cheats: {
        title: "Cheats",
        closeLabel: "Close",
        closeAction: "cheat-close",
        toggles: [
          { key: "cheat", value: "cb", label: "Color-blind patterns" },
        ],
        cardActions: [
          { key: "cheatact", value: "reveal", label: "Reveal one piece" },
          { key: "cheatact", value: "solve", label: "Solve level" },
        ],
      },
      pause: {
        title: "Paused",
        primary: "Resume",
        primaryAction: "resume",
      },
      over: {
        title: "Level complete",
        body: '<div class="bpz-stars" data-stars></div><div class="bpz-over-meta"><span data-over-time></span><span data-over-hints></span><span data-over-moves></span></div><p class="gui-note" data-over-note></p>',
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
  const gridEl = $("[data-grid]");
  const placedLayer = $("[data-placed-layer]");
  const ghostLayer = $("[data-ghost]");
  const trayEl = $("[data-tray]");
  const trayCountEl = $("[data-tray-count]");
  const toastEl = $("[data-toast]");

  function isFrozen() { return paused || helpOpen || cheatsOpen || overOpen; }
  function currentElapsed() { return elapsedFrozen + (freezeAt ? 0 : (Date.now() - startedAt)); }
  function syncFreeze() {
    const f = isFrozen();
    if (f && !freezeAt) { freezeAt = Date.now(); elapsedFrozen += freezeAt - startedAt; }
    else if (!f && freezeAt) { startedAt = Date.now(); freezeAt = 0; }
  }
  function saveProgress() { saveJSON(STORAGE_KEY, progress); }
  function saveSettings() { saveJSON(SETTINGS_KEY, settings); }

  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), 1400);
  }

  function updateHUD() {
    ui.setChip("level", String(levelNum));
    const score = Object.values(progress.stars).reduce((a, b) => a + b, 0);
    ui.setChip("score", String(score));
    ui.setChip("best", String(progress.bestScore || 0));
    ui.setChip("time", fmtTime(currentElapsed()));
    ui.setChip("moves", String(moves));
    ui.setChip("tier", level.tier);
    ui.setChip("hints", String(Math.max(0, 3 - hintsUsed)));
    ui.setChip("left", String(Object.keys(state.tray).length));
    trayCountEl.textContent = Object.keys(state.tray).length + " left";
  }

  function pieceBodyHTML(id, rot, flip, cellSize, showPattern) {
    const p = PIECE_BY_ID[id];
    const cells = cellsFor(id, rot, flip);
    const sz = pieceSize(cells);
    const c = COLORS[p.color];
    const patClass = showPattern ? ` bpz-pattern-${PATTERNS[p.color]}` : "";
    let blocks = "";
    for (const [dr, dc] of cells) {
      blocks += `<span class="bpz-block${patClass}" style="left:${dc * cellSize}px;top:${dr * cellSize}px;width:${cellSize - 2}px;height:${cellSize - 2}px;background:linear-gradient(180deg,${c.fill},${c.dark});color:${c.edge}"></span>`;
    }
    return { html: `<div class="bpz-piece-body" style="width:${sz.cols * cellSize}px;height:${sz.rows * cellSize}px">${blocks}</div>`, w: sz.cols * cellSize, h: sz.rows * cellSize, cells, sz };
  }

  function gridMetrics() {
    const cellsRect = ui.board.querySelector(".bpz-cells").getBoundingClientRect();
    const gap = 2;
    const cell = (cellsRect.width - gap * 7) / 8;
    return { left: cellsRect.left, top: cellsRect.top, cell, step: cell + gap, width: cellsRect.width };
  }

  function renderBoard() {
    // cells hint highlight
    const hintSet = new Set(hintCells.map(([r, c]) => r * 8 + c));
    ui.board.querySelectorAll(".bpz-cell").forEach((el, i) => el.classList.toggle("is-hint", hintSet.has(i)));

    // placed pieces
    placedLayer.innerHTML = "";
    const metrics = gridMetrics();
    // We need relative positioning inside pieces layer (which matches cells inset)
    const layerRect = placedLayer.getBoundingClientRect();
    const step = metrics.step;
    const cell = metrics.cell;
    // But layerRect may be 0 if hidden; use percentage-like calc via style
    // Better compute from known layout: cells are in 8x8 grid with gap 2
    // Use CSS grid positioning by absolute px relative to layer
    const layerW = placedLayer.clientWidth || metrics.width;
    const cSize = (layerW - 14) / 8; // gap 2 *7 =14
    for (const [id, pl] of Object.entries(state.placed)) {
      const cells = pl.cells || cellsFor(id, pl.rot, pl.flip);
      const sz = pieceSize(cells);
      const el = document.createElement("div");
      el.className = "bpz-placed" + (pl.locked ? " is-locked" : "") + (selectedId === id ? " is-selected" : "") + (drag && drag.id === id && drag.from === "board" ? " is-dragging" : "");
      el.dataset.placedId = id;
      el.style.left = (pl.x * (cSize + 2)) + "px";
      el.style.top = (pl.y * (cSize + 2)) + "px";
      el.style.width = (sz.cols * (cSize + 2) - 2) + "px";
      el.style.height = (sz.rows * (cSize + 2) - 2) + "px";
      const body = pieceBodyHTML(id, pl.rot, pl.flip, cSize + 2, settings.colorBlind);
      el.innerHTML = body.html;
      // adjust block sizes to cell+gap
      el.querySelectorAll(".bpz-block").forEach((b, i) => {
        const [dr, dc] = cells[i];
        b.style.left = (dc * (cSize + 2)) + "px";
        b.style.top = (dr * (cSize + 2)) + "px";
        b.style.width = cSize + "px";
        b.style.height = cSize + "px";
      });
      el.querySelector(".bpz-piece-body").style.width = (sz.cols * (cSize + 2) - 2) + "px";
      el.querySelector(".bpz-piece-body").style.height = (sz.rows * (cSize + 2) - 2) + "px";
      placedLayer.appendChild(el);
    }
  }

  function renderTray() {
    trayEl.innerHTML = "";
    const ids = Object.keys(state.tray);
    if (!ids.length) {
      trayEl.innerHTML = '<div class="bpz-tray-empty">All pieces placed</div>';
      return;
    }
    const trayCell = 28;
    for (const id of ids) {
      const t = state.tray[id];
      const cells = cellsFor(id, t.rot, t.flip);
      const sz = pieceSize(cells);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "bpz-tray-piece" + (selectedId === id ? " is-selected" : "") + (drag && drag.id === id && drag.from === "tray" ? " is-dragging" : "");
      btn.dataset.trayId = id;
      btn.style.setProperty("--pw", (sz.cols * trayCell) + "px");
      btn.style.setProperty("--ph", (sz.rows * trayCell) + "px");
      btn.setAttribute("aria-label", `Piece ${id}`);
      const body = pieceBodyHTML(id, t.rot, t.flip, trayCell, settings.colorBlind);
      btn.innerHTML = body.html;
      btn.querySelectorAll(".bpz-block").forEach((b, i) => {
        const [dr, dc] = cells[i];
        b.style.left = (dc * trayCell) + "px";
        b.style.top = (dr * trayCell) + "px";
        b.style.width = (trayCell - 2) + "px";
        b.style.height = (trayCell - 2) + "px";
      });
      btn.querySelector(".bpz-piece-body").style.width = (sz.cols * trayCell) + "px";
      btn.querySelector(".bpz-piece-body").style.height = (sz.rows * trayCell) + "px";
      trayEl.appendChild(btn);
    }
  }

  function renderGhost(cells, boardY, boardX, valid) {
    ghostLayer.innerHTML = "";
    if (!cells) return;
    const layerW = ghostLayer.clientWidth || 1;
    const cSize = (layerW - 14) / 8;
    for (const [dr, dc] of cells) {
      const r = boardY + dr, c = boardX + dc;
      if (r < 0 || c < 0 || r >= 8 || c >= 8) continue;
      const el = document.createElement("div");
      el.className = "bpz-ghost-cell " + (valid ? "ok" : "bad");
      el.style.left = (c * (cSize + 2)) + "px";
      el.style.top = (r * (cSize + 2)) + "px";
      el.style.width = cSize + "px";
      el.style.height = cSize + "px";
      ghostLayer.appendChild(el);
    }
  }

  function clearGhost() { ghostLayer.innerHTML = ""; }

  function renderAll() {
    updateHUD();
    renderBoard();
    renderTray();
  }

  function pushUndo() {
    undoStack.push({ state: cloneState(state), moves, hintsUsed, hintCells: hintCells.map((c) => c.slice()) });
    if (undoStack.length > 200) undoStack.shift();
  }

  function pickUpFromBoard(id) {
    const pl = state.placed[id];
    if (!pl || pl.locked) return null;
    removeFromBoard(state.board, id, pl.cells || cellsFor(id, pl.rot, pl.flip), pl.y, pl.x);
    delete state.placed[id];
    state.tray[id] = { id, rot: pl.rot, flip: pl.flip };
    if (selectedId === id) selectedId = id;
    return pl;
  }

  function tryPlace(id, rot, flip, boardY, boardX) {
    const cells = cellsFor(id, rot, flip);
    if (!canPlace(state.board, cells, boardY, boardX, id)) return false;
    // remove from tray
    delete state.tray[id];
    placeOnBoard(state.board, id, cells, boardY, boardX);
    state.placed[id] = { id, x: boardX, y: boardY, rot, flip, locked: false, cells };
    return true;
  }

  function boardPosFromPointer(clientX, clientY) {
    const layerRect = ghostLayer.getBoundingClientRect();
    const cSize = (layerRect.width - 14) / 8;
    const step = cSize + 2;
    const x = clientX - layerRect.left;
    const y = clientY - layerRect.top;
    const col = Math.floor(x / step);
    const row = Math.floor(y / step);
    return { row, col, cSize, step };
  }

  function startDrag(id, from, e) {
    if (isFrozen() || overOpen) return;
    const p = from === "board" ? state.placed[id] : state.tray[id];
    if (!p) return;
    if (from === "board" && p.locked) return;
    e.preventDefault();
    const rot = p.rot, flip = p.flip;
    const cells = cellsFor(id, rot, flip);
    const sz = pieceSize(cells);
    const cSize = 34;
    selectedId = id;
    // create float
    const float = document.createElement("div");
    float.className = "bpz-float";
    const body = pieceBodyHTML(id, rot, flip, cSize, settings.colorBlind);
    float.innerHTML = body.html;
    float.style.setProperty("--pw", body.w + "px");
    float.style.setProperty("--ph", body.h + "px");
    float.querySelectorAll(".bpz-block").forEach((b, i) => {
      const [dr, dc] = cells[i];
      b.style.left = (dc * cSize) + "px";
      b.style.top = (dr * cSize) + "px";
      b.style.width = (cSize - 2) + "px";
      b.style.height = (cSize - 2) + "px";
    });
    float.querySelector(".bpz-piece-body").style.width = body.w + "px";
    float.querySelector(".bpz-piece-body").style.height = body.h + "px";
    document.body.appendChild(float);

    // compute offset so piece feels natural
    let offsetR = Math.floor(sz.rows / 2), offsetC = Math.floor(sz.cols / 2);
    // if dragging from board, compute offset from pointer relative to piece origin
    if (from === "board") {
      const bp = boardPosFromPointer(e.clientX, e.clientY);
      offsetR = Math.max(0, Math.min(sz.rows - 1, bp.row - p.y));
      offsetC = Math.max(0, Math.min(sz.cols - 1, bp.col - p.x));
      pushUndo();
      pickUpFromBoard(id);
    } else {
      pushUndo();
    }

    drag = { id, from, rot, flip, cells, offsetR, offsetC, float, pointerId: e.pointerId, moved: false, startX: e.clientX, startY: e.clientY };
    moveFloat(e.clientX, e.clientY);
    updateDragGhost(e.clientX, e.clientY);
    renderAll();
    try { (e.target.closest("[data-placed-id],[data-tray-id]") || root).setPointerCapture(e.pointerId); } catch {}
  }

  function moveFloat(cx, cy) {
    if (!drag) return;
    const cSize = 34;
    drag.float.style.left = (cx - drag.offsetC * cSize - cSize / 2) + "px";
    drag.float.style.top = (cy - drag.offsetR * cSize - cSize / 2) + "px";
  }

  function updateDragGhost(cx, cy) {
    if (!drag) return;
    const pos = boardPosFromPointer(cx, cy);
    const placeY = pos.row - drag.offsetR;
    const placeX = pos.col - drag.offsetC;
    const valid = canPlace(state.board, drag.cells, placeY, placeX, drag.id);
    drag.placeY = placeY; drag.placeX = placeX; drag.valid = valid;
    renderGhost(drag.cells, placeY, placeX, valid);
  }

  function endDrag(cx, cy) {
    if (!drag) return;
    const d = drag;
    moveFloat(cx, cy);
    updateDragGhost(cx, cy);
    const { id, rot, flip, placeY, placeX, valid } = d;
    d.float.remove();
    clearGhost();
    drag = null;

    if (valid) {
      tryPlace(id, rot, flip, placeY, placeX);
      moves++;
      hintCells = [];
      toast("");
      renderAll();
      checkWin();
    } else {
      // return to tray - it's already in tray from pickUp/start
      state.tray[id] = { id, rot, flip };
      // undo the pushUndo we did at start? No, keep it as a move (picked up and returned) - but better to revert if it was just a failed drop from tray with no change.
      // Simplify: if it was from tray and not placed, revert the undo snapshot
      const last = undoStack[undoStack.length - 1];
      if (last && d.from === "tray") {
        // restore
        state = last.state; moves = last.moves; hintsUsed = last.hintsUsed; hintCells = last.hintCells.map(c=>c.slice());
        undoStack.pop();
      } else {
        // from board, keep in tray as a valid action
        moves++;
      }
      selectedId = id;
      toast("Invalid placement");
      renderAll();
      // gentle shake on tray piece
      requestAnimationFrame(() => {
        const el = trayEl.querySelector(`[data-tray-id="${id}"]`);
        if (el) { el.classList.add("bpz-shake"); setTimeout(() => el.classList.remove("bpz-shake"), 300); }
      });
    }
  }

  function cancelDrag() {
    if (!drag) return;
    const d = drag;
    d.float.remove();
    clearGhost();
    drag = null;
    // restore from undo
    const last = undoStack.pop();
    if (last) { state = last.state; moves = last.moves; hintsUsed = last.hintsUsed; hintCells = last.hintCells.map(c=>c.slice()); }
    renderAll();
  }

  function rotateSelected() {
    if (isFrozen() || overOpen) return;
    const id = selectedId;
    if (!id) { toast("Select a piece first"); return; }
    if (state.tray[id]) {
      pushUndo();
      state.tray[id].rot = (state.tray[id].rot + 1) % 4;
      renderAll();
      return;
    }
    const pl = state.placed[id];
    if (!pl || pl.locked) return;
    pushUndo();
    const newRot = (pl.rot + 1) % 4;
    const newCells = cellsFor(id, newRot, pl.flip);
    removeFromBoard(state.board, id, pl.cells || cellsFor(id, pl.rot, pl.flip), pl.y, pl.x);
    if (canPlace(state.board, newCells, pl.y, pl.x, id)) {
      pl.rot = newRot; pl.cells = newCells;
      placeOnBoard(state.board, id, newCells, pl.y, pl.x);
      moves++;
      renderAll();
      checkWin();
    } else {
      // revert - put back
      placeOnBoard(state.board, id, pl.cells || cellsFor(id, pl.rot, pl.flip), pl.y, pl.x);
      undoStack.pop();
      toast("Cannot rotate here");
    }
  }

  function flipSelected() {
    if (isFrozen() || overOpen) return;
    const id = selectedId;
    if (!id) { toast("Select a piece first"); return; }
    if (state.tray[id]) {
      pushUndo();
      state.tray[id].flip = state.tray[id].flip ? 0 : 1;
      renderAll();
      return;
    }
    const pl = state.placed[id];
    if (!pl || pl.locked) return;
    pushUndo();
    const newFlip = pl.flip ? 0 : 1;
    const newCells = cellsFor(id, pl.rot, newFlip);
    removeFromBoard(state.board, id, pl.cells || cellsFor(id, pl.rot, pl.flip), pl.y, pl.x);
    if (canPlace(state.board, newCells, pl.y, pl.x, id)) {
      pl.flip = newFlip; pl.cells = newCells;
      placeOnBoard(state.board, id, newCells, pl.y, pl.x);
      moves++;
      renderAll();
      checkWin();
    } else {
      placeOnBoard(state.board, id, pl.cells || cellsFor(id, pl.rot, pl.flip), pl.y, pl.x);
      undoStack.pop();
      toast("Cannot flip here");
    }
  }

  function doUndo() {
    if (isFrozen() || overOpen) return;
    const last = undoStack.pop();
    if (!last) { toast("Nothing to undo"); return; }
    state = last.state; moves = last.moves; hintsUsed = last.hintsUsed; hintCells = last.hintCells.map(c=>c.slice());
    renderAll();
  }

  function doReset() {
    if (isFrozen()) { if (paused) togglePause(false); }
    pushUndo();
    state = makeInitialState(level);
    undoStack = [];
    selectedId = null;
    hintCells = [];
    hintsUsed = 0;
    moves = 0;
    startedAt = Date.now(); elapsedFrozen = 0; freezeAt = 0;
    overOpen = false; overData = null;
    ui.hide("over");
    renderAll();
    toast("Level reset");
  }

  function doHint() {
    if (isFrozen() || overOpen) return;
    if (hintsUsed >= 3) { toast("No hints left"); return; }
    // find a tray piece whose solution placement is not currently satisfied
    const sol = level.solution || [];
    const candidates = sol.filter((s) => state.tray[s.id]);
    if (!candidates.length) { toast("No hint available"); return; }
    // prefer selected piece if in tray
    let pick = candidates.find((s) => s.id === selectedId) || candidates[0];
    hintsUsed++;
    hintCells = cellsFor(pick.id, pick.rot, pick.flip).map(([dr, dc]) => [pick.y + dr, pick.x + dc]);
    toast("Hint: highlighted area");
    renderAll();
  }

  function checkWin() {
    if (!isWin(level, state)) return;
    const elapsed = Math.floor(currentElapsed() / 1000);
    const stars = starsFor(hintsUsed, elapsed, level.parTimeSec);
    const prev = progress.stars[levelNum] || 0;
    if (stars > prev) progress.stars[levelNum] = stars;
    const score = Object.values(progress.stars).reduce((a, b) => a + b, 0);
    progress.bestScore = Math.max(progress.bestScore || 0, score);
    if (levelNum >= progress.unlocked) progress.unlocked = levelNum + 1;
    saveProgress();
    overData = { stars, elapsed, hintsUsed, moves, score };
    overOpen = true;
    syncFreeze();
    showOver();
    renderAll();
  }

  function showOver() {
    ui.show("over");
    const ov = ui.overlay("over");
    const starsEl = ov.querySelector("[data-stars]");
    const tEl = ov.querySelector("[data-over-time]");
    const hEl = ov.querySelector("[data-over-hints]");
    const mEl = ov.querySelector("[data-over-moves]");
    const nEl = ov.querySelector("[data-over-note]");
    if (starsEl) starsEl.textContent = "★".repeat(overData.stars) + "☆".repeat(3 - overData.stars);
    if (tEl) tEl.textContent = "Time " + fmtTime(overData.elapsed * 1000);
    if (hEl) hEl.textContent = "Hints " + overData.hintsUsed;
    if (mEl) mEl.textContent = "Moves " + overData.moves;
    const isLastHandcrafted = levelNum === LEVELS.length;
    const msg = isLastHandcrafted
      ? `Level 100 cleared! Endless mode unlocked. Score ${overData.score}.`
      : `Level ${levelNum} cleared. Score ${overData.score}.`;
    if (nEl) nEl.textContent = msg;
    const nextBtn = ov.querySelector('[data-ui-action="next"]');
    if (nextBtn) { nextBtn.disabled = false; nextBtn.textContent = isLastHandcrafted ? "Start Endless" : "Next level"; }
  }

  function loadLevel(n) {
    levelNum = Math.max(1, Math.floor(n));
    level = getLevel(levelNum);
    state = makeInitialState(level);
    undoStack = [];
    selectedId = null;
    hintCells = [];
    hintsUsed = 0;
    moves = 0;
    startedAt = Date.now(); elapsedFrozen = 0; freezeAt = 0;
    overOpen = false; overData = null;
    ui.hide("over");
    syncFreeze();
    renderAll();
  }

  function toggleHelp(on) { helpOpen = typeof on === "boolean" ? on : !helpOpen; if (helpOpen) { cheatsOpen = false; paused = false; } syncFreeze(); ui.overlay("help").hidden = !helpOpen; ui.overlay("cheats").hidden = !cheatsOpen; ui.overlay("pause").hidden = !paused; if (overOpen) ui.overlay("over").hidden = helpOpen; }
  function toggleCheats(on) { cheatsOpen = typeof on === "boolean" ? on : !cheatsOpen; if (cheatsOpen) { helpOpen = false; paused = false; } syncFreeze(); ui.overlay("help").hidden = !helpOpen; ui.overlay("cheats").hidden = !cheatsOpen; ui.overlay("pause").hidden = !paused; if (overOpen) ui.overlay("over").hidden = cheatsOpen; updateCheatUI(); }
  function togglePause(on) { paused = typeof on === "boolean" ? on : !paused; if (paused) { helpOpen = false; cheatsOpen = false; } syncFreeze(); ui.overlay("help").hidden = !helpOpen; ui.overlay("cheats").hidden = !cheatsOpen; ui.overlay("pause").hidden = !paused; if (overOpen) ui.overlay("over").hidden = paused; ui.setButton("pause", { label: paused ? "Resume" : "Pause", icon: paused ? "play" : "pause" }); }
  function updateCheatUI() {
    const ov = ui.overlay("cheats");
    ov.querySelectorAll("[data-cheat]").forEach((btn) => {
      const k = btn.dataset.cheat;
      if (k === "cb") { const on = settings.colorBlind; btn.classList.toggle("on", on); btn.querySelector("em").textContent = on ? "ON" : "OFF"; }
    });
  }

  function handleAction(act, el) {
    if (act === "help" || act === "help-open") { toggleHelp(); return; }
    if (act === "help-close") { toggleHelp(false); return; }
    if (act === "cheats" || act === "cheat-open") { toggleCheats(); return; }
    if (act === "cheat-close" || act === "close-cheat") { toggleCheats(false); return; }
    if (act === "pause") { togglePause(); return; }
    if (act === "resume") { togglePause(false); return; }
    if (act === "restart") { doReset(); return; }
    if (act === "exit") { onExit(); return; }
    if (act === "next") { overOpen = false; loadLevel(levelNum + 1); return; }
    if (act === "undo") { doUndo(); return; }
    if (act === "hint") { doHint(); return; }
    if (act === "rotate") { rotateSelected(); return; }
    if (act === "flip") { flipSelected(); return; }
    if (act === "replay") { overOpen = false; loadLevel(levelNum); return; }
    if (act === "home") { overOpen = false; loadLevel(1); return; }
  }

  function handleClick(e) {
    if (destroyed) return;
    const cheatBtn = e.target.closest("[data-cheat]");
    if (cheatBtn) {
      const k = cheatBtn.dataset.cheat;
      if (k === "cb") { settings.colorBlind = !settings.colorBlind; saveSettings(); updateCheatUI(); renderAll(); }
      return;
    }
    const cheatAct = e.target.closest("[data-cheatact]");
    if (cheatAct) {
      const k = cheatAct.dataset.cheatact;
      if (k === "reveal") { doHint(); } // reuse hint, but allow even if used? better give a free reveal
      if (k === "solve") { doSolveCheat(); }
      return;
    }
    const actionEl = e.target.closest("[data-ui-action],[data-act]");
    if (actionEl) {
      const act = actionEl.dataset.uiAction || actionEl.dataset.act;
      // Ignore tray/placed clicks that are handled by pointer
      if (actionEl.dataset.trayId || actionEl.dataset.placedId) return;
      handleAction(act, actionEl);
      return;
    }
    // Select tray piece by click (if not dragged)
    const trayPiece = e.target.closest("[data-tray-id]");
    if (trayPiece && !suppressClick) {
      const id = trayPiece.dataset.trayId;
      if (state.tray[id]) { selectedId = selectedId === id ? null : id; renderAll(); }
      return;
    }
    const placedPiece = e.target.closest("[data-placed-id]");
    if (placedPiece && !suppressClick) {
      const id = placedPiece.dataset.placedId;
      if (state.placed[id] && !state.placed[id].locked) { selectedId = selectedId === id ? null : id; renderAll(); }
    }
  }

  function doSolveCheat() {
    if (isFrozen() || overOpen) return;
    pushUndo();
    // place all remaining tray pieces according to solution
    const sol = level.solution || [];
    for (const s of sol) {
      if (state.tray[s.id]) {
        const cells = cellsFor(s.id, s.rot, s.flip);
        if (canPlace(state.board, cells, s.y, s.x, s.id)) {
          delete state.tray[s.id];
          placeOnBoard(state.board, s.id, cells, s.y, s.x);
          state.placed[s.id] = { id: s.id, x: s.x, y: s.y, rot: s.rot, flip: s.flip, locked: false, cells };
        }
      }
    }
    renderAll();
    checkWin();
  }

  function handleDblClick(e) {
    const t = e.target.closest("[data-tray-id],[data-placed-id]");
    if (!t) return;
    const id = t.dataset.trayId || t.dataset.placedId;
    if (!id) return;
    selectedId = id;
    flipSelected();
  }

  function handlePointerDown(e) {
    if (destroyed) return;
    if (e.button !== undefined && e.button !== 0) return;
    const t = e.target;
    if (!t || !t.closest) return;
    if (t.closest("button[data-ui-action],button[data-act],[data-cheat],[data-cheatact],.gui-ov")) return;
    const trayPiece = t.closest("[data-tray-id]");
    if (trayPiece) { startDrag(trayPiece.dataset.trayId, "tray", e); return; }
    const placedPiece = t.closest("[data-placed-id]");
    if (placedPiece) {
      const id = placedPiece.dataset.placedId;
      if (state.placed[id] && !state.placed[id].locked) startDrag(id, "board", e);
    }
  }

  function handlePointerMove(e) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    if (Math.abs(e.clientX - drag.startX) > 4 || Math.abs(e.clientY - drag.startY) > 4) drag.moved = true;
    moveFloat(e.clientX, e.clientY);
    updateDragGhost(e.clientX, e.clientY);
  }

  function handlePointerUp(e) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    suppressClick = true;
    setTimeout(() => { suppressClick = false; }, 0);
    endDrag(e.clientX, e.clientY);
  }

  function handleKey(e) {
    if (destroyed) return;
    const tag = (e.target && e.target.tagName) || "";
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(tag)) return;
    if (e.ctrlKey || e.metaKey) {
      if (e.key.toLowerCase() === "z") { e.preventDefault(); doUndo(); }
      return;
    }
    const k = e.key.toLower();
    if (k === "h") { e.preventDefault(); toggleHelp(); return; }
    if (k === "c") { e.preventDefault(); toggleCheats(); return; }
    if (k === "p") { e.preventDefault(); togglePause(); return; }
    if (k === "escape") { e.preventDefault(); if (helpOpen) toggleHelp(false); else if (cheatsOpen) toggleCheats(false); else if (paused) togglePause(false); return; }
    if (helpOpen || cheatsOpen || paused || overOpen) return;
    if (k === "r") { e.preventDefault(); rotateSelected(); return; }
    if (k === "f") { e.preventDefault(); flipSelected(); return; }
  }

  function handleResize() {
    if (destroyed) return;
    renderBoard();
    clearGhost();
  }

  root.addEventListener("click", handleClick);
  root.addEventListener("dblclick", handleDblClick);
  root.addEventListener("pointerdown", handlePointerDown);
  document.addEventListener("pointermove", handlePointerMove);
  document.addEventListener("pointerup", handlePointerUp);
  document.addEventListener("pointercancel", handlePointerUp);
  document.addEventListener("keydown", handleKey);
  window.addEventListener("resize", handleResize);

  tickTimer = setInterval(() => {
    if (destroyed) return;
    if (!isFrozen() && !overOpen) ui.setChip("time", fmtTime(currentElapsed()));
  }, 500);

  // init
  ui.overlay("help").hidden = false; helpOpen = true; syncFreeze();
  renderAll();
  // ensure board renders after layout
  requestAnimationFrame(() => { if (!destroyed) renderAll(); });

  return {
    destroy() {
      destroyed = true;
      clearInterval(tickTimer);
      clearTimeout(toastTimer);
      cancelDrag();
      root.removeEventListener("click", handleClick);
      root.removeEventListener("dblclick", handleDblClick);
      root.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("pointermove", handlePointerMove);
      document.removeEventListener("pointerup", handlePointerUp);
      document.removeEventListener("pointercancel", handlePointerUp);
      document.removeEventListener("keydown", handleKey);
      window.removeEventListener("resize", handleResize);
      removeGameStyle(META.id);
      root.replaceChildren();
    },
  };
}

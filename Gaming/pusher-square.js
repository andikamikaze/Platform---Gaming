/*
  Pusher Square — Sokoban-style puzzle (singleplayer).
  Push every block onto a target. 20 handcrafted levels, undo, restart,
  level select, stars/par, local progress.
*/

import { iconSVG } from "../JS/icons.js";
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

export const META = {
  id: "pusher-square",
  name: "Pusher Square",
  category: "puzzle",
  catLabel: "Puzzle",
  desc: "Push blocks onto targets across 100 handcrafted Sokoban levels, then endless generated levels. Undo, restart, and chase par.",
  bg: ["#fde68a", "#b45309"],
  bestKey: "pusherSquareBest",
};

/* =============================================================
 * Pure game logic
 * ============================================================= */

export const DIRS = {
  up: { dr: -1, dc: 0 },
  down: { dr: 1, dc: 0 },
  left: { dr: 0, dc: -1 },
  right: { dr: 0, dc: 1 },
};

export function cloneGrid(grid) {
  return grid.map((row) => row.map((cell) => ({ ...cell })));
}

export function parseLevel(map) {
  const rows = map.length;
  const cols = Math.max(...map.map((r) => r.length));
  const grid = [];
  let pusher = null;
  let targets = 0;
  for (let r = 0; r < rows; r++) {
    const row = [];
    const line = map[r];
    for (let c = 0; c < cols; c++) {
      const ch = line[c] || " ";
      const cell = { wall: false, target: false, block: false };
      if (ch === "#") cell.wall = true;
      else if (ch === ".") { /* floor */ }
      else if (ch === "@") pusher = { r, c };
      else if (ch === "$") cell.block = true;
      else if (ch === "*") { cell.target = true; targets++; }
      else if (ch === "+") { cell.target = true; targets++; pusher = { r, c }; }
      else if (ch === "&") { cell.target = true; cell.block = true; targets++; }
      else if (ch === " ") { cell.wall = false; }
      row.push(cell);
    }
    grid.push(row);
  }
  if (!pusher) throw new Error("Level missing pusher");
  return { grid, pusher, rows, cols, targets };
}

export function isWon(state) {
  for (let r = 0; r < state.rows; r++) {
    for (let c = 0; c < state.cols; c++) {
      const cell = state.grid[r][c];
      if (cell.target && !cell.block) return false;
    }
  }
  return true;
}

export function inside(state, r, c) {
  return r >= 0 && c >= 0 && r < state.rows && c < state.cols;
}

export function move(state, dirName) {
  const dir = DIRS[dirName];
  if (!dir) return { state, moved: false, pushed: false };
  const { dr, dc } = dir;
  const nr = state.pusher.r + dr;
  const nc = state.pusher.c + dc;
  if (!inside(state, nr, nc)) return { state, moved: false, pushed: false };
  const dest = state.grid[nr][nc];
  if (dest.wall) return { state, moved: false, pushed: false };

  const grid = cloneGrid(state.grid);
  let pushed = false;
  if (dest.block) {
    const br = nr + dr;
    const bc = nc + dc;
    if (!inside(state, br, bc)) return { state, moved: false, pushed: false };
    const behind = grid[br][bc];
    if (behind.wall || behind.block) return { state, moved: false, pushed: false };
    grid[nr][nc].block = false;
    behind.block = true;
    pushed = true;
  }

  const next = {
    grid,
    pusher: { r: nr, c: nc },
    rows: state.rows,
    cols: state.cols,
    targets: state.targets,
  };
  return { state: next, moved: true, pushed };
}

export function countBlocksOnTargets(state) {
  let n = 0;
  for (let r = 0; r < state.rows; r++) {
    for (let c = 0; c < state.cols; c++) {
      const cell = state.grid[r][c];
      if (cell.target && cell.block) n++;
    }
  }
  return n;
}

export function starsForMoves(moves, par) {
  if (moves <= par) return 3;
  if (moves <= Math.ceil(par * 1.25)) return 2;
  return 1;
}

/* =============================================================
 * Seeded RNG + endless generator (level 101+)
 * Reverse-pull generation guarantees solvability.
 * ============================================================= */

function mulberry32(seed) {
  let t = seed >>> 0;
  return function rand() {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), t | 1);
    r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function levelSeed(levelNum) {
  // Deterministic seed per level number.
  let h = 2166136261 ^ (levelNum * 2654435761);
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^ (h >>> 16)) >>> 0;
}

function shuffle(arr, rand) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

const DIR_LIST = [DIRS.up, DIRS.down, DIRS.left, DIRS.right];

function inBoundsGrid(grid, r, c) {
  return r >= 0 && c >= 0 && r < grid.length && c < grid[0].length;
}

function isFreeForPull(grid, r, c) {
  return inBoundsGrid(grid, r, c) && !grid[r][c].wall && !grid[r][c].block;
}

// Reverse move: pusher can walk to adjacent empty (no wall, no box) - same as forward walk.
// Or pusher can pull a box: if box is adjacent in dir D from pusher, and cell behind pusher opposite D is free,
// then box moves to pusher pos, pusher moves to behind-pusher.
function randomReverseMove(grid, pusher, rand) {
  const dirs = shuffle(DIR_LIST.slice(), rand);
  for (const d of dirs) {
    const nr = pusher.r + d.dr;
    const nc = pusher.c + d.dc;
    if (!inBoundsGrid(grid, nr, nc) || grid[nr][nc].wall) continue;
    if (grid[nr][nc].block) {
      // Try pull: pusher steps back opposite d, box moves into pusher
      const br = pusher.r - d.dr;
      const bc = pusher.c - d.dc;
      if (isFreeForPull(grid, br, bc)) {
        grid[nr][nc].block = false;
        grid[pusher.r][pusher.c].block = true;
        pusher.r = br;
        pusher.c = bc;
        return true;
      }
    } else {
      // Walk: just move pusher
      pusher.r = nr;
      pusher.c = nc;
      return true;
    }
  }
  return false;
}

function countOnTargets(grid) {
  let n = 0;
  for (let r = 0; r < grid.length; r++) for (let c = 0; c < grid[0].length; c++) if (grid[r][c].target && grid[r][c].block) n++;
  return n;
}

function countTargets(grid) {
  let n = 0;
  for (let r = 0; r < grid.length; r++) for (let c = 0; c < grid[0].length; c++) if (grid[r][c].target) n++;
  return n;
}

function gridToMap(grid, pusher) {
  return grid.map((row, r) => row.map((cell, c) => {
    if (cell.wall) return "#";
    const isP = pusher.r === r && pusher.c === c;
    if (cell.target && cell.block) return "&";
    if (cell.target && isP) return "+";
    if (cell.target) return "*";
    if (cell.block) return "$";
    if (isP) return "@";
    return " ";
  }).join(""));
}

function hasDeadCorner(grid, pusher) {
  // Simple deadlock check: box in a corner (two perpendicular walls) not on target is dead.
  for (let r = 0; r < grid.length; r++) {
    for (let c = 0; c < grid[0].length; c++) {
      const cell = grid[r][c];
      if (!cell.block || cell.target) continue;
      const up = !inBoundsGrid(grid, r - 1, c) || grid[r - 1][c].wall;
      const down = !inBoundsGrid(grid, r + 1, c) || grid[r + 1][c].wall;
      const left = !inBoundsGrid(grid, r, c - 1) || grid[r][c - 1].wall;
      const right = !inBoundsGrid(grid, r, c + 1) || grid[r][c + 1].wall;
      if ((up || down) && (left || right)) return true;
    }
  }
  return false;
}

export function generateEndlessLevel(levelNum) {
  const n = Math.max(101, levelNum | 0);
  const rand = mulberry32(levelSeed(n));
  const tier = n - 101;
  const W = 7 + Math.min(4, Math.floor(tier / 20)); // 7..11
  const H = 7 + Math.min(4, Math.floor((tier + 10) / 20));
  const boxCount = 2 + Math.min(4, Math.floor(tier / 15)); // 2..6
  const innerWalls = Math.min(8, 1 + Math.floor(tier / 10));
  const scrambleSteps = 80 + tier * 8;

  for (let attempt = 0; attempt < 60; attempt++) {
    const grid = [];
    for (let r = 0; r < H; r++) {
      const row = [];
      for (let c = 0; c < W; c++) {
        const wall = r === 0 || c === 0 || r === H - 1 || c === W - 1;
        row.push({ wall, target: false, block: false });
      }
      grid.push(row);
    }

    // Place some internal walls (avoid blocking border ring too much)
    let placedWalls = 0;
    let wallTries = 0;
    while (placedWalls < innerWalls && wallTries < 200) {
      wallTries++;
      const r = 1 + Math.floor(rand() * (H - 2));
      const c = 1 + Math.floor(rand() * (W - 2));
      if (grid[r][c].wall) continue;
      grid[r][c].wall = true;
      // Avoid creating 1x1 sealed cells by simple check: ensure at least 2 open neighbors
      let openN = 0;
      for (const d of DIR_LIST) { const nr = r + d.dr, nc = c + d.dc; if (inBoundsGrid(grid, nr, nc) && !grid[nr][nc].wall) openN++; }
      if (openN < 2) { grid[r][c].wall = false; continue; }
      placedWalls++;
    }

    const floorCells = [];
    for (let r = 1; r < H - 1; r++) for (let c = 1; c < W - 1; c++) if (!grid[r][c].wall) floorCells.push({ r, c });
    if (floorCells.length < boxCount + 2) continue;
    shuffle(floorCells, rand);

    const targets = floorCells.slice(0, boxCount);
    for (const t of targets) { grid[t.r][t.c].target = true; grid[t.r][t.c].block = true; }
    const pusher = { r: floorCells[boxCount].r, c: floorCells[boxCount].c };

    // Scramble by reverse moves
    for (let i = 0; i < scrambleSteps; i++) randomReverseMove(grid, pusher, rand);

    const onTargets = countOnTargets(grid);
    const totalTargets = countTargets(grid);
    if (totalTargets !== boxCount) continue;
    if (onTargets === totalTargets) continue; // already solved
    if (hasDeadCorner(grid, pusher)) continue;
    // Ensure pusher not on a box (shouldn't happen)
    if (grid[pusher.r][pusher.c].block) continue;

    const map = gridToMap(grid, pusher);
    const par = Math.max(8, Math.round(scrambleSteps * 0.35 + boxCount * 4));
    return { id: n, name: `Endless ${n - 100}`, par, map, endless: true };
  }

  // Fallback: simple guaranteed room
  const size = 7;
  const grid = [];
  for (let r = 0; r < size; r++) {
    const row = [];
    for (let c = 0; c < size; c++) row.push({ wall: r === 0 || c === 0 || r === size - 1 || c === size - 1, target: false, block: false });
    grid.push(row);
  }
  grid[2][2].target = true; grid[2][2].block = true;
  grid[2][4].target = true; grid[2][4].block = true;
  const pusher = { r: 4, c: 3 };
  const fbRand = mulberry32(levelSeed(n) ^ 0x9e3779b9);
  for (let i = 0; i < 120; i++) randomReverseMove(grid, pusher, fbRand);
  return { id: n, name: `Endless ${n - 100}`, par: 30, map: gridToMap(grid, pusher), endless: true };
}

/* =============================================================
 * Levels (20 handcrafted, increasing difficulty)
 * Legend: # wall . floor @ pusher $ block * target + pusher on target & block on target
 * ============================================================= */

export const LEVELS = [
  // 1-20: Original handcrafted
  { id: 1, name: "First Push", par: 2, map: ["#####","#@  #","# $*#","#   #","#####"] },
  { id: 2, name: "Easy Corner", par: 2, map: ["######","#@   #","# $* #","#    #","######"] },
  { id: 3, name: "Two Boxes", par: 4, map: ["######","#@*  #","# $  #","# $* #","######"] },
  { id: 4, name: "Around Wall", par: 3, map: ["######","#   @#","# ## #","# *$ #","######"] },
  { id: 5, name: "Double Push", par: 4, map: ["######","# @  #","# $$ #","# ** #","######"] },
  { id: 6, name: "Small Room", par: 10, map: ["#######","# $*  #","# # #@#","#  *$ #","#     #","#######"] },
  { id: 7, name: "Three Crates", par: 11, map: ["#######","#     #","# $$ #","# *#* #","#  @  #","#######"] },
  { id: 8, name: "Side Path", par: 8, map: ["########","# *  * #","#@$##$ #","#      #","########"] },
  { id: 9, name: "Back and Forth", par: 7, map: ["#######","#    @#","#$###$#","#*   *#","#     #","#######"] },
  { id: 10, name: "Storage Unit", par: 2, map: ["########","# &  & #","# #  # #","# $*   #","#@     #","########"] },
  { id: 11, name: "Four Corners", par: 10, map: ["########","#*    &#","# $@   #","#*$ $ *#","########"] },
  { id: 12, name: "The Maze", par: 6, map: ["########","#@&    #","# #### #","# #    #","# $  * #","########"] },
  { id: 13, name: "Triple Stack", par: 13, map: ["########","#      #","# &* * #","# $ @$ #","#      #","########"] },
  { id: 14, name: "Warehouse", par: 4, map: ["#########","#@*   & #","# $# #  #","#   &   #","#       #","#########"] },
  { id: 15, name: "Box Shuffle", par: 3, map: ["########","# $ *  #","#@# ## #","# &  & #","#      #","########"] },
  { id: 16, name: "Narrow Room", par: 12, map: ["#########","# $ *   #","# ## ## #","# * $ & #","#   @   #","#########"] },
  { id: 17, name: "Five Blocks", par: 12, map: ["#########","# @     #","# &&&** #","#   $ $ #","#       #","#########"] },
  { id: 18, name: "Cross Halls", par: 3, map: ["#########","#@$*#   #","#$#   # #","#*     &#","# #   # #","#  &#   #","#########"] },
  { id: 19, name: "Tight Squeeze", par: 4, map: ["#########","# &   & #","# # # # #","# $ *   #","# # # # #","#@&     #","#########"] },
  { id: 20, name: "Final Depot", par: 16, map: ["##########","# $ **   #","# ##  ## #","#        #","# ## $##@#","#        #","##########"] },

  // 21-40: Fundamentals (baked, deterministic, solvable)
  { id: 21, name: "Step Aside", par: 9, map: ["######","#@   #","# $$ #","# *  #","# *  #","######"] },
  { id: 22, name: "Box Line", par: 8, map: ["#######","#  @  #","# $$$ #","# *** #","#     #","#######"] },
  { id: 23, name: "Corner Pocket", par: 6, map: ["###########","#       #@#","#    #  &$#","#       # #","#   &     #","#     * $ #","# # &  # *#","#  #      #","#     & # #","#       # #","###########"] },
  { id: 24, name: "Sliding Door", par: 27, map: ["########","#   *  #","# #$## #","# @ $  #","# #*## #","#      #","########"] },
  { id: 25, name: "Twin Lanes", par: 52, map: ["########","# @    #","# $$ $ #","# # ## #","# * * *#","#      #","########"] },
  { id: 26, name: "Turn Around", par: 22, map: ["#######","#  *  #","# #$# #","# @ $ #","# #*# #","#     #","#######"] },
  { id: 27, name: "Three Rooms", par: 1, map: ["###########","##@$*     #","# #   &# &#","#    &    #","#   #     #","#         #","### &#    #","##        #","# &       #","#         #","###########"] },
  { id: 28, name: "Cargo Bay", par: 18, map: ["########","# **   #","# $$   #","# @# # #","# *  $ #","#      #","########"] },
  { id: 29, name: "The Hook", par: 13, map: ["###########","#  # $ *  #","##* $*& & #","#@$       #","#$        #","# #       #","#  #      #","#*    #   #","#  #  #  ##","#         #","###########"] },
  { id: 30, name: "Zigzag", par: 7, map: ["###########","#         #","#        &#","#       &@#","#   #   $$#","# #     #*#","##    * & #","#         #","#  ##     #","# &    ## #","###########"] },
  { id: 31, name: "Pair Up", par: 4, map: ["########","#  **  #","# #$$# #","#  @   #","#      #","########"] },
  { id: 32, name: "Long Push", par: 8, map: ["#########","#@      #","# $$$   #","# ***   #","#       #","#########"] },
  { id: 33, name: "Blockade", par: 22, map: ["########","#  & * #","# #$#$ #","# @    #","# # #  #","#  *   #","########"] },
  { id: 34, name: "Split", par: 19, map: ["########","# *  * #","#  $$  #","# #@#  #","#  $$  #","# *  * #","########"] },
  { id: 35, name: "Stairs", par: 39, map: ["########","#     @#","# $#$  #","#  $   #","# **#  #","# *    #","########"] },
  { id: 36, name: "Pocket", par: 12, map: ["#######","# &** #","# $ $ #","#  @  #","#  $  #","#  *  #","#######"] },
  { id: 37, name: "Corridor", par: 25, map: ["##########","# @      #","# #####$ #","# *      #","# #####$ #","# *      #","##########"] },
  { id: 38, name: "Swap", par: 33, map: ["########","# *  $ #","# #@## #","# $  * #","# # ## #","# *  $ #","########"] },
  { id: 39, name: "Vault", par: 8, map: ["#########","#  ***  #","# #$$$# #","#   @   #","# #   # #","#       #","#########"] },
  { id: 40, name: "Crossroads", par: 10, map: ["#########","#   *   #","# # $ # #","#* $@$ *#","# # $ # #","#   *   #","#########"] },

  // 41-60: Intermediate
  { id: 41, name: "Depot Shift", par: 11, map: ["##########","#  *  *  #","# #$##$# #","#   @    #","# #$##$# #","#  *  *  #","##########"] },
  { id: 42, name: "Narrow Pass", par: 3, map: ["###########","#@$  *    #","# ##&     #","##        #","#      #  #","#        &#","#     #&  #","###     & #","#      #  #","#     &   #","###########"] },
  { id: 43, name: "Storage Row", par: 13, map: ["##########","# @      #","# $$$$$  #","# *****  #","#        #","##########"] },
  { id: 44, name: "Back Room", par: 9, map: ["###########","#         #","#&    # & #","#     # ###","#&        #","#      #  #","#  *      #","#*$  #    #","#  $     ##","# #@$  *  #","###########"] },
  { id: 45, name: "Spiral", par: 16, map: ["###########","#  ##     #","#  #  # & #","#&   &@#  #","#     $   #","#  #*     #","#       * #","#   # $   #","#         #","#      $*##","###########"] },
  { id: 46, name: "Two Doors", par: 1, map: ["###########","#   #    ##","#         #","#&       &#","##  #    &#","#@$*     ##","#&     #  #","#     #   #","#&        #","#      #  #","###########"] },
  { id: 47, name: "Loading Dock", par: 13, map: ["##########","#  **  **#","#  $$  $$#","#   @    #","#        #","##########"] },
  { id: 48, name: "Box Garden", par: 25, map: ["###########","##        #","#&        #","##  *     #","#&&   *   #","#         #","##      # #","#@$* #    #","## #$$    #","#    #    #","###########"] },
  { id: 49, name: "The Cell", par: 23, map: ["########","# **** #","# $  $ #","# $  $ #","#  @   #","########"] },
  { id: 50, name: "Halfway", par: 15, map: ["###########","##&#    # #","#     #   #","#       $*#","#  #      #","#     *  $#","#       $@#","# #  #  *&#","#         #","##      & #","###########"] },
  { id: 51, name: "Tight Depot", par: 2, map: ["###########","#    & &  #","#&    #   #","#@$ *    &#","##        #","#       # #","#       # #","#         #","#  &   # ##","###       #","###########"] },
  { id: 52, name: "Offset", par: 20, map: ["##########","# @  *   #","# $$ # $ #","# *  # * #","#    #   #","##########"] },
  { id: 53, name: "Four Rooms", par: 1, map: ["###########","#         #","#   & #   #","##        #","#@&&      #","#$ &    # #","#* ##     #","#       # #","#    &    #","#  #    # #","###########"] },
  { id: 54, name: "The Bend", par: 11, map: ["###########","# &       #","#      #  #","#    #    #","#      &  #","#     #   #","#   #     #","#   ##$   #","#&    *   #","#@$*  & ###","###########"] },
  { id: 55, name: "Triple Lane", par: 14, map: ["###########","# #    ## #","#*        #","##        #","# $       #","#   #    &#","#  #@#    #","#   $   & #","#*$  * #  #","#     &   #","###########"] },
  { id: 56, name: "Pincer", par: 31, map: ["#########","#&  @  *#","# $#$#$ #","#  # #  #","#  * *  #","#       #","#########"] },
  { id: 57, name: "Shuffle Box", par: 9, map: ["##########","#  &  &  #","# &  $  #","# # @  # #","# &    * #","#        #","##########"] },
  { id: 58, name: "Side Store", par: 22, map: ["#########","# * # * #","# $ # $ #","# * # * #","# $ @ $ #","#   #   #","#########"] },
  { id: 59, name: "Crate Maze", par: 8, map: ["###########","#         #","# # * $ * #","##       &#","#       $@#","#     &  $#","# #  # # *#","#&        #","#  ##     #","#  #      #","###########"] },
  { id: 60, name: "The Yard", par: 17, map: ["###########","#  * * *  #","# #$#$#$# #","#    @    #","# #$#$#$# #","#  * * *  #","###########"] },

  // 61-80: Advanced
  { id: 61, name: "Deep Storage", par: 13, map: ["###########","#@$      *#","#$ $ #&   #","#*#       #","#  *      #","##   #    #","##  #   # #","# &&      #","#         #","#      #  #","###########"] },
  { id: 62, name: "Switchback", par: 3, map: ["###########","#   &@$  *#","#  # &    #","#    &    #","# #       #","#  #   #  #","#&    #   #","#         #","# &  #  # #","##        #","###########"] },
  { id: 63, name: "Quarters", par: 14, map: ["###########","#@$   * # #","#$&       #","# $ *     #","#      #  #","#*     # ##","# #     # #","# &     # #","#   #     #","#   &     #","###########"] },
  { id: 64, name: "The Lock", par: 15, map: ["###########","#    #    #","#    $*   #","#        ##","#       # #","#         #","#  #      #","#  # &#   #","#    &  & #","#   &@# #&#","###########"] },
  { id: 65, name: "Freight", par: 18, map: ["###########","#&      * #","# &    #$ #","#         #","#         #","#         #","#  #   $# #","# #  #$*  #","#  # #    #","#   #@&*  #","###########"] },
  { id: 66, name: "Narrow Yard", par: 2, map: ["###########","#  &@&# # #","#   $  ## #","#  #      #","#&  *     #","# # &     #","#    # #  #","#        &#","#         #","#         #","###########"] },
  { id: 67, name: "Cross Dock", par: 10, map: ["###########","#    *    #","#  # $ #  #","# *$ @ $* #","#  # $ #  #","#    *    #","###########"] },
  { id: 68, name: "Block Party", par: 14, map: ["###########","#  &      #","#      #  #","#   #    ##","# ** $   *#","#*$$      #","#       # #","# &#     ##","#$    #   #","#@#       #","###########"] },
  { id: 69, name: "The Grid", par: 13, map: ["###########","# * # * # #","# $ # $ # #","#   @     #","# $ # $ # #","# * # * # #","###########"] },
  { id: 70, name: "Long Haul", par: 5, map: ["###########","#   &#    #","#        ##","#         #","#        &#","# &       #","#  # &    #","#   ### #*#","#   *   $$#","#       #@#","###########"] },
  { id: 71, name: "Warehouse 71", par: 16, map: ["###########","#         #","#  #& #   #","#         #","#  &  #   #","#   $     #","# ##+$    #","#   #   # #","# $   *   #","# * #    &#","###########"] },
  { id: 72, name: "Tight Turns", par: 15, map: ["###########","#    &*$  #","#  &    $*#","#         #","#   #     #","#    *    #","#         #","####      #","# #@#$  & #","# #   #   #","###########"] },
  { id: 73, name: "Six Pack", par: 21, map: ["###########","#  ***  * #","# #$$$# $ #","#   @     #","# #$$$# $ #","#  ***  * #","###########"] },
  { id: 74, name: "The Funnel", par: 14, map: ["###########","#@        #","# ####### #","# # *** # #","# # $$$ # #","#         #","###########"] },
  { id: 75, name: "Split Bay", par: 15, map: ["###########","#      && #","#   *  $@##","#   *   # #","#  #$   * #","#       $ #","#   #     #","#   #  # &#","#      # ##","#         #","###########"] },
  { id: 76, name: "Corner Work", par: 8, map: ["###########","#&      & #","#         #","#  #      #","#  ##     #","# #*      #","#   $ &   #","#    #*   #","#&#   $   #","#    #@#  #","###########"] },
  { id: 77, name: "Heavy Load", par: 22, map: ["############","#  **  **  #","# #$$##$$# #","#    @     #","# #$$##$$# #","#  **  **  #","############"] },
  { id: 78, name: "The Maze 78", par: 47, map: ["###########","#@  #   * #","# $ # #$# #","# # # # # #","# * $   * #","#   # #   #","###########"] },
  { id: 79, name: "Cargo Stack", par: 12, map: ["###########","#&    &   #","#       # #","#         #","#        ##","#      *  #","##    #   #","#  #     ##","#   # $&# #","#   * $@$*#","###########"] },
  { id: 80, name: "Final Push", par: 12, map: ["###########","#    #    #","#         #","#  #      #","# &      ##","#         #","#  * &    #","#   # #* ##","#     $$# #","##    $+& #","###########"] },

  // 81-100: Expert / milestone
  { id: 81, name: "Expert 81", par: 10, map: ["###########","# #  *  $@#","##    *$ ##","### *$  #&#","#       & #","#         #","#    #    #","# &       #","#   #     #","#         #","###########"] },
  { id: 82, name: "Labyrinth", par: 3, map: ["###########","#  #     ##","#  #  #   #","#     ##& #","# #       #","##        #","#         #","#*&     & #","#$        #","#@$*    & #","###########"] },
  { id: 83, name: "Nine Crates", par: 3, map: ["###########","#         #","# &#    # #","#        &#","#      #  #","#       # #","# *       #","#      & ##","#&$   #   #","#@$* #   ##","###########"] },
  { id: 84, name: "The Chamber", par: 2, map: ["###########","#   &     #","##        #","#    #  # #","#     #   #","#     ##  #","#&      & #","#        ##","#   &  *$ #","# #     &@#","###########"] },
  { id: 85, name: "Double Depot", par: 2, map: ["###########","#   & * $@#","#        &#","# #      ##","#       & #","# #       #","# ##      #","#         #","#  ## #&  #","#     &   #","###########"] },
  { id: 86, name: "Grand Hall", par: 18, map: ["###########","#    #    #","#        &#","#   #   #*#","#   #  # $#","#   #     #","#       $ #","#    $ ** #","#   *   $ #","#   #  #@&#","###########"] },
  { id: 87, name: "Zigzag Depot", par: 16, map: ["###########","#         #","#   #   # #","#  $*# &  #","#        ##","#    $   ##","#    *    #","#       #*#","##       $#","# &  #  &@#","###########"] },
  { id: 88, name: "The Fortress", par: 20, map: ["###########","#   #     #","##     $ ##","#@$  * *  #","#& #      #","#   #  # ##","#       $ #","# #       #","#&   *    #","# &       #","###########"] },
  { id: 89, name: "Master Row", par: 10, map: ["###########","#    &    #","#  & #    #","##  * #   #","#  &$  #* #","#         #","#        ##","##  &   $@#","#      #  #","#       # #","###########"] },
  { id: 90, name: "Crossfire", par: 17, map: ["#############","#    * *    #","# ## $#$ ## #","# * $ @ $ * #","# ## $#$ ## #","#    * *    #","#############"] },
  { id: 91, name: "The Vault 91", par: 18, map: ["###########","#* $      #","# #@&  #  #","#* $ #   ##","#*$   $*  #","#     #   #","# # #     #","#         #","##        #","#  &      #","###########"] },
  { id: 92, name: "Deep Maze", par: 2, map: ["###########","#         #","#  #   # ##","#     #   #","#&       &#","#&    #   #","#&      # #","#       & #","##        #","#@$ *#    #","###########"] },
  { id: 93, name: "Tenfold", par: 9, map: ["###########","#         #","#   &  ####","##&#    & #","#         #","#   #     #","#*       ##","#      &  #","#$  $   * #","#@#       #","###########"] },
  { id: 94, name: "The Gauntlet", par: 1, map: ["###########","#        &#","#  #      #","#         #","#  #    & #","#     ##  #","#    # & ##","#&   #    #","#        ##","# &    *$@#","###########"] },
  { id: 95, name: "Grand Storage", par: 6, map: ["###########","#         #","#  & #    #","#     # # #","#         #","#  &  &#  #","#&    #   #","#      #  #","## $      #","#@$**   # #","###########"] },
  { id: 96, name: "The Puzzle", par: 28, map: ["###############","#  *  *  *  * #","# #$##$##$##$ #","#      @      #","# #$##$##$##$ #","#  *  *  *  * #","###############"] },
  { id: 97, name: "Iron Works", par: 11, map: ["###########","# ##      #","#         #","#  &      #","##        #","#  &      #","#         #","#&# # #   #","#      #$ #","#   &* $+##","###########"] },
  { id: 98, name: "Master Depot", par: 18, map: ["###########","#  &&     #","#   &     #","#    *    #","##    #   #","#    $@#*##","#     $$  #","##  #    ##","#         #","# # *     #","###########"] },
  { id: 99, name: "Penultimate", par: 16, map: ["###########","#   *   # #","#      $@##","#   $*  $ #","#   #  #  #","#         #","#       * #","#   #     #","#   # &   #","# &# &#   #","###########"] },
  { id: 100, name: "Grandmaster", par: 24, map: ["###########","#     &   #","##        #","#@#       #","#$ # #    #","#*    # * #","#  #      #","##  $    $#","#*$ # * $*#","#         #","###########"] },
];

export const PREDEFINED_COUNT = LEVELS.length;
export const LEVEL_COUNT = LEVELS.length;





/* =============================================================
 * Styles
 * ============================================================= */

const GAME_CSS = `
.psq-board{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:320px;padding:56px 10px 10px;box-sizing:border-box;overflow:hidden}
.psq-board:has(.gui-ov:not([hidden])){min-height:min(72dvh,620px)}
.psq-stage{width:100%;height:100%;display:flex;align-items:center;justify-content:center;min-height:0}
.psq-canvas{display:block;max-width:100%;max-height:100%;width:auto;height:auto;border-radius:12px;touch-action:none;image-rendering:auto;box-shadow:0 8px 24px rgba(15,23,42,.12)}
.psq-levels{display:grid;grid-template-columns:repeat(auto-fill,minmax(72px,1fr));gap:8px}
.psq-level-btn{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;min-height:64px;padding:8px 6px;border-radius:12px;border:1px solid var(--gui-line,#d7deea);background:var(--gui-surface-soft,#f8fafc);color:var(--gui-ink,#0f172a);font:inherit;cursor:pointer;transition:transform .12s ease,border-color .12s ease,background .12s ease}
.psq-level-btn:hover:not(:disabled){transform:translateY(-1px);border-color:var(--gui-accent,#2563eb)}
.psq-level-btn:disabled{opacity:.45;cursor:default}
.psq-level-btn.is-current{border-color:var(--gui-accent,#2563eb);background:var(--gui-accent-soft,#e0ecff)}
.psq-level-btn b{font-size:14px;line-height:1}
.psq-level-btn small{font-size:10px;line-height:1;color:var(--gui-muted,#475569);letter-spacing:.02em}
.psq-stars{color:#d97706;font-size:11px;line-height:1;letter-spacing:1px}
.psq-level-meta{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;color:var(--gui-muted,#475569);font-size:12px}
.psq-level-meta span{padding:4px 8px;border-radius:999px;background:var(--gui-surface-soft,#f8fafc);border:1px solid var(--gui-line,#d7deea)}
.psq-ov-sub{margin:0 0 12px;font-size:13px;color:var(--gui-muted,#475569);line-height:1.5}
@media (max-width:640px){.psq-board{padding:72px 8px 8px;min-height:280px}.psq-levels{grid-template-columns:repeat(auto-fill,minmax(64px,1fr))}}
`;

/* =============================================================
 * Persistence
 * ============================================================= */

const SAVE_KEY = "pusherSquareProgress_v2";
const LEGACY_SAVE_KEYS = ["pusherSquareProgress"];
const PROGRESS_VERSION = 2;

function loadProgress() {
  try {
    // Drop legacy progress so old random/pre-campaign state cannot leak.
    for (const k of LEGACY_SAVE_KEYS) { try { localStorage.removeItem(k); } catch { /* ignore */ } }
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return { version: PROGRESS_VERSION, unlocked: 1, levels: {} };
    const data = JSON.parse(raw);
    if (!data || typeof data !== "object" || data.version !== PROGRESS_VERSION) {
      return { version: PROGRESS_VERSION, unlocked: 1, levels: {} };
    }
    return {
      version: PROGRESS_VERSION,
      unlocked: Math.max(1, Math.floor(Number(data.unlocked) || 1)),
      levels: data.levels && typeof data.levels === "object" ? data.levels : {},
    };
  } catch {
    return { version: PROGRESS_VERSION, unlocked: 1, levels: {} };
  }
}

function saveProgress(progress) {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify({ ...progress, version: PROGRESS_VERSION })); } catch { /* ignore */ }
}

function bestMovesFor(progress, levelId) {
  const rec = progress.levels[String(levelId)];
  return rec && Number.isFinite(rec.bestMoves) ? rec.bestMoves : null;
}

function starsFor(progress, levelId) {
  const rec = progress.levels[String(levelId)];
  return rec && Number.isFinite(rec.stars) ? rec.stars : 0;
}

/* =============================================================
 * Rendering
 * ============================================================= */

const COLORS = {
  bg: "#f8fafc",
  floor: "#eef2f7",
  floorAlt: "#e7edf5",
  wall: "#334155",
  wallEdge: "#1e293b",
  target: "#f59e0b",
  targetInner: "#fde68a",
  box: "#b45309",
  boxEdge: "#92400e",
  boxOnTarget: "#059669",
  boxOnTargetEdge: "#047857",
  pusher: "#2563eb",
  pusherEdge: "#1d4ed8",
  text: "#0f172a",
};

function drawLevel(ctx, state, tile, anim) {
  const w = state.cols * tile;
  const h = state.rows * tile;
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);

  const ox = Math.floor((ctx.canvas.width - w) / 2);
  const oy = Math.floor((ctx.canvas.height - h) / 2);

  for (let r = 0; r < state.rows; r++) {
    for (let c = 0; c < state.cols; c++) {
      const cell = state.grid[r][c];
      const x = ox + c * tile;
      const y = oy + r * tile;
      if (cell.wall) {
        ctx.fillStyle = COLORS.wall;
        ctx.fillRect(x, y, tile, tile);
        ctx.strokeStyle = COLORS.wallEdge;
        ctx.strokeRect(x + 0.5, y + 0.5, tile - 1, tile - 1);
      } else {
        ctx.fillStyle = (r + c) % 2 === 0 ? COLORS.floor : COLORS.floorAlt;
        ctx.fillRect(x, y, tile, tile);
        if (cell.target) {
          const pad = tile * 0.22;
          ctx.fillStyle = COLORS.targetInner;
          ctx.beginPath();
          ctx.arc(x + tile / 2, y + tile / 2, tile * 0.22, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = COLORS.target;
          ctx.lineWidth = Math.max(2, tile * 0.08);
          ctx.stroke();
          ctx.lineWidth = 1;
          ctx.strokeStyle = "rgba(245,158,11,.35)";
          ctx.strokeRect(x + pad, y + pad, tile - pad * 2, tile - pad * 2);
        }
      }
    }
  }

  // boxes
  for (let r = 0; r < state.rows; r++) {
    for (let c = 0; c < state.cols; c++) {
      const cell = state.grid[r][c];
      if (!cell.block) continue;
      const x = ox + c * tile;
      const y = oy + r * tile;
      const on = cell.target;
      const pad = tile * 0.12;
      ctx.fillStyle = on ? COLORS.boxOnTarget : COLORS.box;
      roundRect(ctx, x + pad, y + pad, tile - pad * 2, tile - pad * 2, Math.max(4, tile * 0.12));
      ctx.fill();
      ctx.strokeStyle = on ? COLORS.boxOnTargetEdge : COLORS.boxEdge;
      ctx.lineWidth = Math.max(2, tile * 0.06);
      ctx.stroke();
      ctx.lineWidth = 1;
      ctx.strokeStyle = "rgba(255,255,255,.25)";
      ctx.strokeRect(x + pad + 4, y + pad + 4, tile - pad * 2 - 8, tile - pad * 2 - 8);
    }
  }

  // pusher
  const pr = anim ? anim.r : state.pusher.r;
  const pc = anim ? anim.c : state.pusher.c;
  const px = ox + pc * tile;
  const py = oy + pr * tile;
  const pad = tile * 0.18;
  ctx.fillStyle = COLORS.pusher;
  roundRect(ctx, px + pad, py + pad, tile - pad * 2, tile - pad * 2, Math.max(5, tile * 0.16));
  ctx.fill();
  ctx.strokeStyle = COLORS.pusherEdge;
  ctx.lineWidth = Math.max(2, tile * 0.06);
  ctx.stroke();
  ctx.lineWidth = 1;
  ctx.fillStyle = "rgba(255,255,255,.9)";
  const eye = tile * 0.06;
  ctx.beginPath(); ctx.arc(px + tile * 0.38, py + tile * 0.42, eye, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(px + tile * 0.62, py + tile * 0.42, eye, 0, Math.PI * 2); ctx.fill();
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function fitCanvas(canvas, stage, state) {
  const rect = stage.getBoundingClientRect();
  const maxW = Math.max(120, Math.floor(rect.width - 8));
  const maxH = Math.max(120, Math.floor(rect.height - 8));
  const tile = Math.max(16, Math.floor(Math.min(maxW / state.cols, maxH / state.rows)));
  const w = tile * state.cols;
  const h = tile * state.rows;
  const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
  canvas.style.width = w + "px";
  canvas.style.height = h + "px";
  canvas.width = Math.floor(w * dpr);
  canvas.height = Math.floor(h * dpr);
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { tile, ctx };
}

/* =============================================================
 * Mount
 * ============================================================= */

export function mount(root, context = {}) {
  ensureGameStyle(META.id, GAME_CSS);
  const { category = META.category, onExit = () => {} } = context;

  let progress = loadProgress();
  let levelIndex = Math.max(0, Math.floor(Number(progress.unlocked) || 1) - 1);
  let state = null;
  let initialState = null;
  let moves = 0;
  let history = [];
  let won = false;
  let paused = false;
  let cheatsOpen = false;
  let helpOpen = false;
  let levelsOpen = false;
  let destroyed = false;
  let raf = 0;
  let anim = null;

  const ui = createGameShell(root, {
    prefix: "psq",
    boardClass: "psq-board",
    category,
    hud: {
      keys: { moves: "moves" },
      hiddenChips: ["score", "time"],
    },
    info: [
      { key: "par", label: "PAR" },
      { key: "stars", label: "STARS" },
      { raw: '<span class="gui-chip" data-chip="status"><span class="gui-chip-label">STATUS</span> <b data-hud="status">Ready</b></span>' },
    ],
    controls: [
      { label: "Undo", icon: "rotateCcw", attrs: ' data-act="undo" aria-label="Undo"' },
      { label: "Levels", icon: "grid", attrs: ' data-act="levels" aria-label="Level select"' },
    ],
    board: {
      type: "builder",
      build(board) {
        const stage = document.createElement("div");
        stage.className = "psq-stage";
        stage.setAttribute("data-stage", "");
        const canvas = document.createElement("canvas");
        canvas.className = "psq-canvas";
        canvas.setAttribute("data-canvas", "");
        canvas.setAttribute("aria-label", "Pusher Square board");
        canvas.tabIndex = 0;
        stage.append(canvas);
        board.append(stage);
        return { stage, canvas };
      },
    },
    overlays: {
      help: {
        title: "How to play",
        closeLabel: "Close", closeAction: "help-close",
        sections: [
          { title: "Desktop", items: [
            "Arrow keys or WASD — move the pusher.",
            "Z or Ctrl+Z — undo last move.",
            "R — restart the level.",
          ] },
          { title: "Mobile", items: [
            "Swipe on the board or use the D-pad to move.",
            "Use Undo to step back one move.",
          ] },
          { title: "Rules", paragraphs: [
            "Push every block onto a target tile. You can push a block only if the tile behind it is empty floor or a target. Blocks cannot be pushed into walls or other blocks, and cannot be pulled. Complete the level with fewer moves to earn more stars.",
          ] },
        ],
        note: "Press H to reopen this guide",
        primary: "Got it", primaryAction: "help-close",
      },
      cheats: {
        title: "Cheats",
        closeLabel: "Close", closeAction: "cheat-close",
        cardActions: [
          { key: "cheat", value: "unlock", label: "Unlock all levels" },
          { key: "cheat", value: "skip", label: "Skip level" },
          { key: "cheat", value: "solve", label: "Complete level" },
        ],
        note: "Cheats are for testing and practice.",
      },
      pause: {
        title: "Paused",
        primary: "Resume", primaryAction: "resume",
      },
      over: {
        title: '<span data-res-title>Level Complete</span>',
        body: '<p class="psq-ov-sub" data-res-sub></p><div class="gui-stats"><div class="gui-stat-box"><u>Moves</u><b data-res-moves>0</b></div><div class="gui-stat-box"><u>Par</u><b data-res-par>0</b></div><div class="gui-stat-box"><u>Stars</u><b data-res-stars>0</b></div><div class="gui-stat-box"><u>Best</u><b data-res-best>—</b></div></div>',
        primary: "Next Level", primaryAction: "next-level",
        actions: [{ label: "Replay", attrs: ' data-act="replay"' }, { label: "Levels", attrs: ' data-act="levels"' }],
      },
      levels: {
        title: "Levels",
        closeLabel: "Close", closeAction: "levels-close",
        body: '<div class="psq-level-meta" data-level-meta></div><div class="psq-levels" data-level-grid></div>',
      },
    },
    pad: { dpad: true, actions: [] },
  });

  const canvas = ui.canvas;
  const stage = ui.stage;
  const ctx = canvas.getContext("2d");
  const levelMetaEl = root.querySelector("[data-level-meta]");
  const levelGridEl = root.querySelector("[data-level-grid]");
  const resTitleEl = root.querySelector("[data-res-title]");
  const resSubEl = root.querySelector("[data-res-sub]");
  const resMovesEl = root.querySelector("[data-res-moves]");
  const resParEl = root.querySelector("[data-res-par]");
  const resStarsEl = root.querySelector("[data-res-stars]");
  const resBestEl = root.querySelector("[data-res-best]");

  function isPredefinedIndex(index) { return index >= 0 && index < PREDEFINED_COUNT; }
  function levelIdFromIndex(index) { return index + 1; }

  function currentLevel() {
    if (isPredefinedIndex(levelIndex)) return LEVELS[levelIndex];
    return generateEndlessLevel(levelIdFromIndex(levelIndex));
  }

  function loadLevel(index, opts = {}) {
    const maxIndex = Math.max(PREDEFINED_COUNT - 1, Math.floor(Number(progress.unlocked) || 1) - 1);
    levelIndex = Math.max(0, Math.min(maxIndex, Math.floor(index)));
    const lvl = currentLevel();
    initialState = parseLevel(lvl.map);
    state = parseLevel(lvl.map);
    moves = 0;
    history = [];
    won = false;
    paused = false;
    cheatsOpen = false;
    levelsOpen = false;
    anim = null;
    if (!opts.keepHelp) helpOpen = false;
    render();
  }

  function syncHud() {
    const lvl = currentLevel();
    ui.setChip("level", lvl.id > PREDEFINED_COUNT ? `${lvl.id}/∞` : `${lvl.id}/${PREDEFINED_COUNT}`);
    ui.setChip("moves", String(moves));
    const best = bestMovesFor(progress, lvl.id);
    ui.setChip("best", best == null ? "—" : String(best));
    ui.setChip("par", String(lvl.par));
    ui.setChip("stars", starsText(starsFor(progress, lvl.id)));
    ui.setChip("status", won ? "Complete" : paused ? "Paused" : (lvl.id > PREDEFINED_COUNT ? "Endless" : "Playing"));
    ui.setButton("pause", { label: paused ? "Resume" : "Pause", icon: paused ? "play" : "pause" });
  }

  function starsText(n) {
    const k = Math.max(0, Math.min(3, n | 0));
    return k === 0 ? "—" : "★".repeat(k) + "☆".repeat(3 - k);
  }

  function renderLevelSelect() {
    if (!levelGridEl) return;
    const unlocked = Math.max(1, Math.floor(Number(progress.unlocked) || 1));
    let done = 0;
    for (let i = 1; i <= PREDEFINED_COUNT; i++) if (starsFor(progress, i) > 0) done++;
    const endlessUnlocked = Math.max(0, unlocked - PREDEFINED_COUNT);
    if (levelMetaEl) {
      const endlessNote = endlessUnlocked > 0 ? ` <span>Endless ${PREDEFINED_COUNT + 1}+</span>` : "";
      levelMetaEl.innerHTML = `<span>${done}/${PREDEFINED_COUNT} completed</span><span>Unlocked ${Math.min(unlocked, PREDEFINED_COUNT)}/${PREDEFINED_COUNT}</span>${endlessNote}`;
    }
    const predefinedHtml = LEVELS.map((lvl) => {
      const locked = lvl.id > unlocked;
      const cur = lvl.id - 1 === levelIndex;
      const st = starsFor(progress, lvl.id);
      const best = bestMovesFor(progress, lvl.id);
      const star = st > 0 ? "★".repeat(st) + "☆".repeat(3 - st) : "☆☆☆";
      return `<button type="button" class="psq-level-btn${cur ? " is-current" : ""}" data-level="${lvl.id}" ${locked ? "disabled" : ""} aria-label="Level ${lvl.id}${locked ? " locked" : ""}">
        <b>${lvl.id}</b>
        <span class="psq-stars" aria-hidden="true">${star}</span>
        <small>${locked ? "Locked" : (best == null ? `Par ${lvl.par}` : `Best ${best}`)}</small>
      </button>`;
    }).join("");
    let endlessHtml = "";
    if (unlocked > PREDEFINED_COUNT) {
      const curEndless = levelIndex >= PREDEFINED_COUNT ? levelIdFromIndex(levelIndex) : PREDEFINED_COUNT + 1;
      endlessHtml = `<div style="grid-column:1/-1;margin-top:6px;color:var(--gui-muted,#475569);font-size:12px;font-weight:700">Endless</div>
        <button type="button" class="psq-level-btn${levelIndex >= PREDEFINED_COUNT ? " is-current" : ""}" data-level="${curEndless}" aria-label="Endless level ${curEndless}">
          <b>${curEndless}</b>
          <span class="psq-stars" aria-hidden="true">∞</span>
          <small>Generator</small>
        </button>`;
    }
    levelGridEl.innerHTML = predefinedHtml + endlessHtml;
  }

  function renderWin() {
    if (!resTitleEl) return;
    const lvl = currentLevel();
    const st = starsForMoves(moves, lvl.par);
    const best = bestMovesFor(progress, lvl.id);
    const isLastPredefined = lvl.id === PREDEFINED_COUNT;
    const isEndless = lvl.id > PREDEFINED_COUNT;
    resTitleEl.textContent = isLastPredefined ? "Campaign Complete" : isEndless ? "Endless Level Complete" : "Level Complete";
    resSubEl.textContent = isLastPredefined
      ? `You finished ${lvl.name}. Endless generated levels start at 101.`
      : isEndless
      ? `${lvl.name} cleared. The generator has another puzzle ready.`
      : `${lvl.name} cleared. Push on to the next puzzle.`;
    resMovesEl.textContent = String(moves);
    resParEl.textContent = String(lvl.par);
    resStarsEl.textContent = starsText(st);
    resBestEl.textContent = best == null ? "—" : String(best);
    const nextBtn = root.querySelector('[data-ui-action="next-level"]');
    if (nextBtn) {
      nextBtn.textContent = isEndless ? "Next Endless" : "Next Level";
      nextBtn.setAttribute("data-ui-action", "next-level");
    }
  }

  function render() {
    if (destroyed) return;
    syncHud();
    renderLevelSelect();
    if (state) {
      const fit = fitCanvas(canvas, stage, state);
      drawLevel(fit.ctx, state, fit.tile, anim);
    }
    ui.overlay("help").hidden = !helpOpen;
    ui.overlay("cheats").hidden = !cheatsOpen;
    ui.overlay("pause").hidden = !paused || won;
    ui.overlay("levels").hidden = !levelsOpen;
    ui.overlay("over").hidden = !won;
    if (won) renderWin();
  }

  function completeLevel() {
    if (won) return;
    won = true;
    const lvl = currentLevel();
    const st = starsForMoves(moves, lvl.par);
    const key = String(lvl.id);
    const prev = progress.levels[key] || {};
    const nextBest = prev.bestMoves == null ? moves : Math.min(prev.bestMoves, moves);
    const nextStars = Math.max(prev.stars || 0, st);
    progress.levels[key] = { bestMoves: nextBest, stars: nextStars };
    progress.unlocked = Math.max(progress.unlocked, lvl.id + 1);
    saveProgress(progress);
    render();
  }

  function doMove(dir) {
    if (destroyed || won || paused || helpOpen || cheatsOpen || levelsOpen) return;
    const res = move(state, dir);
    if (!res.moved) return;
    history.push({ state, moves });
    state = res.state;
    moves += 1;
    if (isWon(state)) completeLevel();
    else render();
  }

  function undo() {
    if (destroyed || won || paused || helpOpen || cheatsOpen || levelsOpen) return;
    const prev = history.pop();
    if (!prev) return;
    state = prev.state;
    moves = prev.moves;
    render();
  }

  function restart() {
    if (destroyed) return;
    state = parseLevel(currentLevel().map);
    initialState = parseLevel(currentLevel().map);
    moves = 0;
    history = [];
    won = false;
    paused = false;
    anim = null;
    render();
  }

  function openLevels(open) {
    levelsOpen = open;
    if (levelsOpen) { paused = false; cheatsOpen = false; helpOpen = false; }
    render();
  }

  function openHelp(open) {
    helpOpen = open;
    if (helpOpen) { cheatsOpen = false; levelsOpen = false; }
    render();
  }

  function openCheats(open) {
    cheatsOpen = open;
    if (cheatsOpen) { helpOpen = false; levelsOpen = false; }
    render();
  }

  function togglePause() {
    if (won) return;
    paused = !paused;
    if (paused) { cheatsOpen = false; helpOpen = false; levelsOpen = false; }
    render();
  }

  function nextLevel() {
    const lvl = currentLevel();
    loadLevel(lvl.id); // id is 1-based, index = id; works for predefined and endless
  }

  function applyCheat(value) {
    if (value === "unlock") {
      progress.unlocked = Math.max(progress.unlocked, PREDEFINED_COUNT);
      saveProgress(progress);
      render();
    } else if (value === "skip") {
      const lvl = currentLevel();
      progress.unlocked = Math.max(progress.unlocked, lvl.id + 1);
      saveProgress(progress);
      loadLevel(lvl.id);
    } else if (value === "solve") {
      if (!won) {
        // mark complete with large move count? better to just complete with current moves
        // but we need to fill targets - easier to force win state by placing boxes on targets
        const g = cloneGrid(state.grid);
        for (let r = 0; r < state.rows; r++) for (let c = 0; c < state.cols; c++) { if (g[r][c].target) g[r][c].block = true; else g[r][c].block = false; }
        state = { ...state, grid: g };
        completeLevel();
      }
    }
  }


  function onOverlayAction(action, el) {
    if (action === "help" || action === "help-close") return openHelp(action === "help" ? !helpOpen : false);
    if (action === "cheats" || action === "cheat-close") return openCheats(action === "cheats" ? !cheatsOpen : false);
    if (action === "pause") return togglePause();
    if (action === "resume") { paused = false; return render(); }
    if (action === "restart") return restart();
    if (action === "exit") return onExit();
    if (action === "levels-close") return openLevels(false);
    if (action === "next-level") return nextLevel();
    return false;
  }

  function handleClick(e) {
    if (destroyed) return;
    const t = e.target;
    if (!t || !t.closest) return;

    const levelBtn = t.closest("[data-level]");
    if (levelBtn && !levelBtn.disabled) {
      const id = Number(levelBtn.dataset.level);
      if (Number.isFinite(id)) {
        loadLevel(id - 1);
      }
      return;
    }

    const cheatBtn = t.closest("[data-cheat]");
    if (cheatBtn) {
      applyCheat(cheatBtn.dataset.cheat);
      return;
    }

    const act = t.closest("[data-act]");
    if (act) {
      const a = act.dataset.act;
      if (a === "undo") return undo();
      if (a === "levels") return openLevels(true);
      if (a === "replay") { won = false; return restart(); }
    }

    const padBtn = t.closest("[data-pad]");
    if (padBtn) {
      const d = padBtn.dataset.pad;
      if (d === "u") doMove("up");
      else if (d === "d") doMove("down");
      else if (d === "l") doMove("left");
      else if (d === "r") doMove("right");
      return;
    }

    const uiBtn = t.closest("[data-ui-action]");
    if (uiBtn) {
      const action = uiBtn.dataset.uiAction;
      onOverlayAction(action, uiBtn);
    }
  }

  function handleKey(e) {
    if (destroyed || !root.isConnected) return;
    if (e.target && e.target.closest && e.target.closest("input,textarea,select,[contenteditable='true']")) return;
    const code = e.code;
    const key = e.key;

    if (code === "Escape") {
      if (helpOpen) { openHelp(false); e.preventDefault(); return; }
      if (cheatsOpen) { openCheats(false); e.preventDefault(); return; }
      if (levelsOpen) { openLevels(false); e.preventDefault(); return; }
      if (won) { return; }
      togglePause(); e.preventDefault(); return;
    }

    if (!e.ctrlKey && !e.metaKey && !e.altKey && (code === "KeyH" || key === "h" || key === "H")) { openHelp(!helpOpen); e.preventDefault(); return; }
    if (!e.ctrlKey && !e.metaKey && !e.altKey && (code === "KeyC" || key === "c" || key === "C")) { openCheats(!cheatsOpen); e.preventDefault(); return; }

    if ((e.ctrlKey || e.metaKey) && (key === "z" || key === "Z")) {
      undo();
      e.preventDefault();
      return;
    }
    if (!e.ctrlKey && !e.metaKey && !e.altKey && (key === "z" || key === "Z")) {
      undo();
      e.preventDefault();
      return;
    }
    if (!e.ctrlKey && !e.metaKey && !e.altKey && (key === "r" || key === "R")) {
      restart();
      e.preventDefault();
      return;
    }

    if (helpOpen || cheatsOpen || levelsOpen || paused || won) return;

    let dir = null;
    if (code === "ArrowUp" || code === "KeyW") dir = "up";
    else if (code === "ArrowDown" || code === "KeyS") dir = "down";
    else if (code === "ArrowLeft" || code === "KeyA") dir = "left";
    else if (code === "ArrowRight" || code === "KeyD") dir = "right";
    if (dir) {
      doMove(dir);
      e.preventDefault();
    }
  }

  let touchStart = null;
  function onPointerDown(e) {
    if (destroyed) return;
    if (e.pointerType === "mouse") return;
    if (!stage.contains(e.target)) return;
    touchStart = { x: e.clientX, y: e.clientY, id: e.pointerId };
  }
  function onPointerUp(e) {
    if (!touchStart || e.pointerId !== touchStart.id) return;
    const dx = e.clientX - touchStart.x;
    const dy = e.clientY - touchStart.y;
    touchStart = null;
    if (helpOpen || cheatsOpen || levelsOpen || paused || won) return;
    const ax = Math.abs(dx);
    const ay = Math.abs(dy);
    const min = 24;
    if (Math.max(ax, ay) < min) return;
    if (ax > ay) doMove(dx > 0 ? "right" : "left");
    else doMove(dy > 0 ? "down" : "up");
  }
  function onPointerCancel() { touchStart = null; }

  function onResize() {
    if (destroyed) return;
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(render);
  }

  root.addEventListener("click", handleClick);
  document.addEventListener("keydown", handleKey);
  stage.addEventListener("pointerdown", onPointerDown, { passive: true });
  stage.addEventListener("pointerup", onPointerUp, { passive: true });
  stage.addEventListener("pointercancel", onPointerCancel, { passive: true });
  window.addEventListener("resize", onResize);

  loadLevel(levelIndex, { keepHelp: true });
  render();

  return {
    destroy() {
      destroyed = true;
      cancelAnimationFrame(raf);
      root.removeEventListener("click", handleClick);
      document.removeEventListener("keydown", handleKey);
      stage.removeEventListener("pointerdown", onPointerDown);
      stage.removeEventListener("pointerup", onPointerUp);
      stage.removeEventListener("pointercancel", onPointerCancel);
      window.removeEventListener("resize", onResize);
      removeGameStyle(META.id);
      root.replaceChildren();
    },
  };
}

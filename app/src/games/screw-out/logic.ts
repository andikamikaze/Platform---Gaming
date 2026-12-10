/*
 * Pure Screw Out rules, solver and endless generator, ported from
 * Gaming/screw-out.js. No Phaser, no DOM: shared by the scene, the
 * campaign data and the tests.
 *
 * A board is a stack of panels. A screw can only be turned when no living
 * panel with a higher z covers its position. Turned screws land in a tray
 * that holds three colours; the third screw of a colour clears its slot.
 * Removing every screw of a panel pops it loose. The level is clear when
 * no panel is left alive.
 */

export const BOARD_W = 400;
export const BOARD_H = 300;
export const TRAY_CAPACITY = 3;
export const CLEAR_COUNT = 3;
export const CAMPAIGN_LEVELS = 100;

export type ScrewColor = "r" | "a" | "b" | "g" | "v";
export type PanelShape = "rect" | "ellipse" | "hex" | "diamond" | "octa";

export const SCREW_COLORS: readonly ScrewColor[] = ["r", "a", "b", "g", "v"];

export const SCREW_HEX: Record<ScrewColor, string> = {
  r: "#ef4444",
  a: "#f59e0b",
  b: "#3b82f6",
  g: "#10b981",
  v: "#a78bfa",
};

export const SCREW_NAME: Record<ScrewColor, string> = {
  r: "red",
  a: "amber",
  b: "blue",
  g: "green",
  v: "violet",
};

export const PANEL_HEX: readonly string[] = [
  "#818cf8",
  "#f472b6",
  "#34d399",
  "#fbbf24",
  "#22d3ee",
  "#a78bfa",
  "#fb7185",
  "#4ade80",
];

export const PANEL_SHAPES: readonly PanelShape[] = ["rect", "ellipse", "hex", "diamond", "octa"];

/** Runtime screw (level screws get `out`/`loose` state on load). */
export interface Screw {
  x: number;
  y: number;
  c: ScrewColor;
  tight: boolean;
  out: boolean;
  loose: boolean;
}

/** Runtime panel. */
export interface Panel {
  shape: PanelShape;
  x: number;
  y: number;
  w: number;
  h: number;
  z: number;
  color: string;
  alive: boolean;
  screws: Screw[];
}

export interface Slot {
  c: ScrewColor;
  n: number;
}

export interface BoardState {
  panels: Panel[];
  slots: Slot[];
}

export interface ScrewRef {
  pi: number;
  si: number;
}

/** Plain serialisable screw stored in level data. */
export interface LevelScrew {
  x: number;
  y: number;
  c: ScrewColor;
  tight?: boolean;
}

/** Plain serialisable panel stored in level data. */
export interface LevelPanel {
  shape: PanelShape;
  x: number;
  y: number;
  w: number;
  h: number;
  z: number;
  color: string;
  screws: LevelScrew[];
}

export type PanelGeometry = Pick<Panel, "shape" | "x" | "y" | "w" | "h">;

export function isScrewColor(value: string): value is ScrewColor {
  return (SCREW_COLORS as readonly string[]).includes(value);
}

/* -------------------------------------------------------------------------- */
/* Geometry (legacy shapePoints / inside)                                      */
/* -------------------------------------------------------------------------- */

export function shapePoints(p: PanelGeometry): Array<[number, number]> | null {
  const { x, y, w, h } = p;
  const cx = x + w / 2;
  const cy = y + h / 2;
  if (p.shape === "hex") {
    return [
      [x + 0.25 * w, y],
      [x + 0.75 * w, y],
      [x + w, cy],
      [x + 0.75 * w, y + h],
      [x + 0.25 * w, y + h],
      [x, cy],
    ];
  }
  if (p.shape === "diamond") {
    return [
      [cx, y],
      [x + w, cy],
      [cx, y + h],
      [x, cy],
    ];
  }
  if (p.shape === "octa") {
    const t = Math.min(w, h) * 0.24;
    return [
      [x + t, y],
      [x + w - t, y],
      [x + w, y + t],
      [x + w, y + h - t],
      [x + w - t, y + h],
      [x + t, y + h],
      [x, y + h - t],
      [x, y + t],
    ];
  }
  return null;
}

export function insidePanel(p: PanelGeometry, x: number, y: number): boolean {
  if (p.shape === "ellipse") {
    const rx = p.w / 2;
    const ry = p.h / 2;
    const dx = (x - (p.x + rx)) / rx;
    const dy = (y - (p.y + ry)) / ry;
    return dx * dx + dy * dy <= 1;
  }
  const points = shapePoints(p);
  if (!points) return x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h;
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const pi = points[i];
    const pj = points[j];
    if (!pi || !pj) continue;
    const [xi, yi] = pi;
    const [xj, yj] = pj;
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/* -------------------------------------------------------------------------- */
/* Board state helpers                                                         */
/* -------------------------------------------------------------------------- */

export function toPanels(panels: readonly LevelPanel[]): Panel[] {
  return panels.map((p) => ({
    shape: p.shape,
    x: p.x,
    y: p.y,
    w: p.w,
    h: p.h,
    z: p.z,
    color: p.color,
    alive: true,
    screws: p.screws.map((s) => ({
      x: s.x,
      y: s.y,
      c: s.c,
      tight: s.tight === true,
      out: false,
      loose: false,
    })),
  }));
}

export function toLevelPanels(panels: readonly Panel[]): LevelPanel[] {
  return panels.map((p) => ({
    shape: p.shape,
    x: p.x,
    y: p.y,
    w: p.w,
    h: p.h,
    z: p.z,
    color: p.color,
    screws: p.screws.map((s) => (s.tight ? { x: s.x, y: s.y, c: s.c, tight: true } : { x: s.x, y: s.y, c: s.c })),
  }));
}

export function clonePanel(p: Panel): Panel {
  return { ...p, screws: p.screws.map((s) => ({ ...s })) };
}

export function cloneState(state: BoardState): BoardState {
  return { panels: state.panels.map(clonePanel), slots: state.slots.map((s) => ({ ...s })) };
}

export function isAccessible(state: BoardState, pi: number, si: number): boolean {
  const p = state.panels[pi];
  const s = p?.screws[si];
  if (!p || !p.alive || !s || s.out) return false;
  for (const q of state.panels) {
    if (q.alive && q.z > p.z && insidePanel(q, s.x, s.y)) return false;
  }
  return true;
}

export interface AccessibleScrew extends ScrewRef {
  screw: Screw;
}

/** Every screw the player can turn right now, in panel/screw order. */
export function accessibleScrews(state: BoardState): AccessibleScrew[] {
  const out: AccessibleScrew[] = [];
  state.panels.forEach((p, pi) => {
    p.screws.forEach((screw, si) => {
      if (isAccessible(state, pi, si)) out.push({ pi, si, screw });
    });
  });
  return out;
}

export function isLevelClear(state: BoardState): boolean {
  return state.panels.every((p) => !p.alive);
}

/** Tray full and every reachable screw is a fresh colour: the match is lost. */
export function isStuck(state: BoardState): boolean {
  if (isLevelClear(state)) return false;
  if (state.slots.length < TRAY_CAPACITY) return false;
  const accessible = accessibleScrews(state);
  if (!accessible.length) return true;
  return accessible.every((a) => !state.slots.some((sl) => sl.c === a.screw.c));
}

export type PickFailure = "gone" | "buried" | "full";

export interface PickOutcome {
  ok: boolean;
  reason: PickFailure | "";
  state: BoardState;
  loosened: boolean;
  cleared: boolean;
  removedPanel: boolean;
  levelClear: boolean;
  stuck: boolean;
}

/**
 * Turns one screw. Ported verbatim from the legacy applyPick: tight screws
 * loosen on the first pick and extract on the second.
 */
export function applyPick(prev: BoardState, pi: number, si: number): PickOutcome {
  const state = cloneState(prev);
  const fail = (reason: PickFailure): PickOutcome => ({
    ok: false,
    reason,
    state: prev,
    loosened: false,
    cleared: false,
    removedPanel: false,
    levelClear: isLevelClear(prev),
    stuck: isStuck(prev),
  });

  const panel = state.panels[pi];
  const screw = panel?.screws[si];
  if (!panel || !panel.alive || !screw || screw.out) return fail("gone");
  if (!isAccessible(state, pi, si)) return fail("buried");

  const slot = state.slots.find((sl) => sl.c === screw.c);
  if (!slot && state.slots.length >= TRAY_CAPACITY) return fail("full");

  if (screw.tight && !screw.loose) {
    screw.loose = true;
    return {
      ok: true,
      reason: "",
      state,
      loosened: true,
      cleared: false,
      removedPanel: false,
      levelClear: false,
      stuck: isStuck(state),
    };
  }

  screw.out = true;
  let cleared = false;
  if (slot) {
    slot.n += 1;
    if (slot.n >= CLEAR_COUNT) {
      state.slots = state.slots.filter((sl) => sl !== slot);
      cleared = true;
    }
  } else {
    state.slots.push({ c: screw.c, n: 1 });
  }

  const removedPanel = panel.screws.every((s) => s.out);
  if (removedPanel) panel.alive = false;

  return {
    ok: true,
    reason: "",
    state,
    loosened: false,
    cleared,
    removedPanel,
    levelClear: isLevelClear(state),
    stuck: isStuck(state),
  };
}

/**
 * Legacy bestMove heuristic (bot, hint and auto-play). The legacy random
 * tie-break is dropped so the choice is deterministic: ties keep the first
 * accessible screw in board order.
 */
export function bestMove(state: BoardState): ScrewRef | null {
  const accessible = accessibleScrews(state);
  const legal = accessible.filter(
    (a) => state.slots.some((sl) => sl.c === a.screw.c) || state.slots.length < TRAY_CAPACITY,
  );
  if (!legal.length) return null;

  let best: AccessibleScrew | null = null;
  let bestScore = -Infinity;
  for (const a of legal) {
    const slot = state.slots.find((sl) => sl.c === a.screw.c);
    let score = 0;
    if (slot) score += slot.n === 2 ? 100 : 40;
    else score += 8 + accessible.filter((x) => x.screw.c === a.screw.c).length * 3 - state.slots.length * 6;

    const panel = state.panels[a.pi];
    if (panel) {
      const left = panel.screws.filter((x) => !x.out).length;
      if (left === 1 && !(a.screw.tight && !a.screw.loose)) score += 26;
      for (const q of state.panels) {
        if (!q.alive || q.z >= panel.z) continue;
        for (const qs of q.screws) if (!qs.out && insidePanel(panel, qs.x, qs.y)) score += 4;
      }
    }
    if (a.screw.tight && !a.screw.loose) score -= 7;
    if (score > bestScore) {
      bestScore = score;
      best = a;
    }
  }
  return best ? { pi: best.pi, si: best.si } : null;
}

/* -------------------------------------------------------------------------- */
/* Solver                                                                      */
/* -------------------------------------------------------------------------- */

export interface SolveInfo {
  solvable: boolean;
  firstMove: ScrewRef | null;
  nodes: number;
  /** True when the node budget ran out before a conclusion. */
  exhausted: boolean;
}

const DEFAULT_SOLVE_BUDGET = 200_000;

/**
 * Depth-first search with memoisation on (screws out, tray). Tight screws are
 * collapsed to their extraction: loosening never changes the tray, and the
 * extraction is only offered when it is legal anyway, so no real solution is
 * lost. Returns the first move of the found line (used by the solve cheat).
 */
export function solveState(state: BoardState, options: { maxNodes?: number } = {}): SolveInfo {
  const maxNodes = options.maxNodes ?? DEFAULT_SOLVE_BUDGET;
  const panels = state.panels.map(clonePanel);
  let slots = state.slots.map((s) => ({ ...s }));
  const remainingAtStart = panels.reduce(
    (sum, p) => sum + p.screws.filter((s) => !s.out).length,
    0,
  );
  const seen = new Set<string>();
  const path: ScrewRef[] = [];
  let nodes = 0;
  let exhausted = false;

  const board = (): BoardState => ({ panels, slots });

  const key = (): string => {
    let bits = "";
    for (const p of panels) for (const s of p.screws) bits += s.out ? "1" : "0";
    const tray = slots
      .map((s) => s.c + s.n)
      .sort()
      .join("");
    return `${bits}|${tray}`;
  };

  const apply = (ref: ScrewRef): { pushed: boolean; wasAlive: boolean } | null => {
    const panel = panels[ref.pi];
    const screw = panel?.screws[ref.si];
    if (!panel || !screw) return null;
    screw.out = true;
    const slot = slots.find((sl) => sl.c === screw.c);
    let pushed = false;
    if (slot) {
      slot.n += 1;
      if (slot.n >= CLEAR_COUNT) slots = slots.filter((sl) => sl !== slot);
    } else {
      slots = [...slots, { c: screw.c, n: 1 }];
      pushed = true;
    }
    const wasAlive = panel.alive;
    if (panel.screws.every((s) => s.out)) panel.alive = false;
    return { pushed, wasAlive };
  };

  const undo = (ref: ScrewRef, record: { pushed: boolean; wasAlive: boolean }): void => {
    const panel = panels[ref.pi];
    const screw = panel?.screws[ref.si];
    if (!panel || !screw) return;
    if (!record.wasAlive) panel.alive = true;
    if (record.pushed) {
      slots = slots.filter((sl) => sl.c !== screw.c);
    } else {
      const slot = slots.find((sl) => sl.c === screw.c);
      if (slot) {
        slot.n -= 1;
        if (slot.n === 0) slots = slots.filter((sl) => sl !== slot);
      } else {
        slots = [...slots, { c: screw.c, n: 2 }];
      }
    }
    screw.out = false;
  };

  const legalMoves = (): ScrewRef[] => {
    const moves: ScrewRef[] = [];
    const current = board();
    panels.forEach((p, pi) => {
      if (!p.alive) return;
      p.screws.forEach((s, si) => {
        if (s.out) return;
        if (!isAccessible(current, pi, si)) return;
        if (slots.length >= TRAY_CAPACITY && !slots.some((sl) => sl.c === s.c)) return;
        moves.push({ pi, si });
      });
    });
    const score = (ref: ScrewRef): number => {
      const panel = panels[ref.pi];
      const screw = panel?.screws[ref.si];
      if (!panel || !screw) return 0;
      const slot = slots.find((sl) => sl.c === screw.c);
      let value = slot ? (slot.n === 2 ? 100 : 40) : 8 - slots.length * 6;
      const left = panel.screws.filter((s) => !s.out).length;
      if (left === 1) value += 26;
      if (screw.tight && !screw.loose) value -= 7;
      for (const q of panels) {
        if (!q.alive || q.z >= panel.z) continue;
        for (const qs of q.screws) if (!qs.out && insidePanel(panel, qs.x, qs.y)) value += 4;
      }
      return value;
    };
    moves.sort((a, b) => score(b) - score(a));
    return moves;
  };

  const dfs = (remaining: number): boolean => {
    if (remaining === 0) return slots.length === 0;
    nodes += 1;
    if (nodes > maxNodes) {
      exhausted = true;
      return false;
    }
    const k = key();
    if (seen.has(k)) return false;
    seen.add(k);
    if (isStuck(board())) return false;

    for (const move of legalMoves()) {
      path.push(move);
      const record = apply(move);
      if (record && dfs(remaining - 1)) return true;
      if (record) undo(move, record);
      path.pop();
      if (exhausted) return false;
    }
    return false;
  };

  const solvable = dfs(remainingAtStart);
  return {
    solvable,
    firstMove: solvable ? (path[0] ?? null) : null,
    nodes,
    exhausted,
  };
}

/** Solve a fresh board from level data (no tray contents yet). */
export function solveLevel(panels: readonly LevelPanel[], options: { maxNodes?: number } = {}): SolveInfo {
  return solveState({ panels: toPanels(panels), slots: [] }, options);
}

/* -------------------------------------------------------------------------- */
/* Level structural checks                                                     */
/* -------------------------------------------------------------------------- */

export interface PanelProblem {
  code: string;
  message: string;
}

export function validateLevelPanels(panels: readonly LevelPanel[]): PanelProblem[] {
  const problems: PanelProblem[] = [];
  const push = (code: string, message: string): void => {
    problems.push({ code, message });
  };

  if (panels.length === 0) push("screw-out/no-panels", "A level needs at least one panel.");

  const zs = new Set<number>();
  const positions = new Set<string>();
  const colorCounts = new Map<ScrewColor, number>();

  panels.forEach((panel, pi) => {
    if (!PANEL_SHAPES.includes(panel.shape)) push("screw-out/panel-shape", `Panel ${pi} has shape "${panel.shape}".`);
    if (!Number.isFinite(panel.x) || !Number.isFinite(panel.y) || !Number.isFinite(panel.w) || !Number.isFinite(panel.h)) {
      push("screw-out/panel-geometry", `Panel ${pi} has non-finite geometry.`);
    } else if (panel.w <= 0 || panel.h <= 0) {
      push("screw-out/panel-size", `Panel ${pi} has an empty size.`);
    } else if (
      panel.x < 0 ||
      panel.y < 0 ||
      panel.x + panel.w > BOARD_W ||
      panel.y + panel.h > BOARD_H
    ) {
      push("screw-out/panel-bounds", `Panel ${pi} leaves the ${BOARD_W}x${BOARD_H} board.`);
    }
    if (!Number.isInteger(panel.z)) push("screw-out/panel-z", `Panel ${pi} has a non-integer z.`);
    else if (zs.has(panel.z)) push("screw-out/panel-z", `Two panels share z ${panel.z}.`);
    else zs.add(panel.z);
    if (typeof panel.color !== "string" || panel.color.length === 0) {
      push("screw-out/panel-color", `Panel ${pi} has no colour.`);
    }
    if (panel.screws.length === 0) push("screw-out/panel-screws", `Panel ${pi} has no screws.`);

    panel.screws.forEach((screw, si) => {
      if (!isScrewColor(screw.c)) {
        push("screw-out/screw-color", `Screw ${pi}:${si} has colour "${String(screw.c)}".`);
      } else {
        colorCounts.set(screw.c, (colorCounts.get(screw.c) ?? 0) + 1);
      }
      if (!Number.isFinite(screw.x) || !Number.isFinite(screw.y)) {
        push("screw-out/screw-position", `Screw ${pi}:${si} has a non-finite position.`);
        return;
      }
      if (!insidePanel(panel, screw.x, screw.y)) {
        push("screw-out/screw-outside-panel", `Screw ${pi}:${si} is outside its panel shape.`);
      }
      const key = `${screw.x},${screw.y}`;
      if (positions.has(key)) push("screw-out/screw-duplicate", `Two screws share position ${key}.`);
      positions.add(key);
    });
  });

  for (const [color, count] of colorCounts) {
    if (count % CLEAR_COUNT !== 0) {
      push(
        "screw-out/color-count",
        `Colour ${SCREW_NAME[color]} has ${count} screws; a finished tray needs a multiple of ${CLEAR_COUNT}.`,
      );
    }
  }

  return problems;
}

/* -------------------------------------------------------------------------- */
/* Deterministic endless generator (legacy mulberry32 + candidate builder)     */
/* -------------------------------------------------------------------------- */

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function next(): number {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t = (t ^ ((t + Math.imul(t ^ (t >>> 7), t | 61)) >>> 0)) >>> 0;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function ri(rnd: () => number, a: number, b: number): number {
  const lo = Math.round(a);
  let hi = Math.round(b);
  if (hi < lo) hi = lo;
  return lo + Math.floor(rnd() * (hi - lo + 1));
}

function pick<T>(rnd: () => number, items: readonly T[]): T | undefined {
  return items[ri(rnd, 0, items.length - 1)];
}

function shuffle<T>(rnd: () => number, items: readonly T[]): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = ri(rnd, 0, i);
    const a = out[i];
    const b = out[j];
    if (a === undefined || b === undefined) continue;
    out[i] = b;
    out[j] = a;
  }
  return out;
}

function placeScrew(rnd: () => number, panel: Panel, all: Screw[]): boolean {
  for (let k = 0; k < 80; k += 1) {
    const sx = ri(rnd, panel.x + 13, panel.x + panel.w - 13);
    const sy = ri(rnd, panel.y + 13, panel.y + panel.h - 13);
    if (
      !insidePanel(panel, sx, sy) ||
      !insidePanel(panel, sx - 11, sy) ||
      !insidePanel(panel, sx + 11, sy) ||
      !insidePanel(panel, sx, sy - 11) ||
      !insidePanel(panel, sx, sy + 11)
    ) {
      continue;
    }
    if (all.some((q) => (sx - q.x) * (sx - q.x) + (sy - q.y) * (sy - q.y) < 27 * 27)) continue;
    const screw: Screw = { x: sx, y: sy, c: "r", out: false, tight: false, loose: false };
    panel.screws.push(screw);
    all.push(screw);
    return true;
  }
  return false;
}

interface Candidate {
  panels: Panel[];
  solution: ScrewRef[];
  time: number;
  buried: number;
}

function buildCandidateEndless(
  rnd: () => number,
  diff: number,
  levelNum: number,
  versus: boolean,
): Candidate | null {
  const n = Math.min(6, 5 + (diff >= 3 ? 1 : 0));
  const colorsN = diff < 3.5 ? 4 : 5;
  const pattern = pick(rnd, ["scatter", "cascade", "center", "columns", "diagonal", "ring"]) ?? "scatter";
  const panels: Panel[] = [];
  const all: Screw[] = [];

  for (let k = 0; k < n; k += 1) {
    const w = ri(rnd, 90, 175);
    const h = ri(rnd, 60, 125);
    let x: number;
    let y: number;
    if (pattern === "cascade") {
      const f = k / Math.max(1, n - 1);
      x = 14 + f * (BOARD_W - 28 - w) + ri(rnd, -18, 18);
      y = 14 + f * (BOARD_H - 28 - h) + ri(rnd, -14, 14);
    } else if (pattern === "center") {
      x = (BOARD_W - w) / 2 + ri(rnd, -55, 55);
      y = (BOARD_H - h) / 2 + ri(rnd, -40, 40);
    } else if (pattern === "columns") {
      x = 14 + (k % 2) * (BOARD_W / 2 - 20) + ri(rnd, 0, Math.max(0, BOARD_W / 2 - w + 10));
      y = ri(rnd, 14, BOARD_H - 14 - h);
    } else if (pattern === "diagonal") {
      const f = k / Math.max(1, n - 1);
      x = 14 + f * (BOARD_W - 28 - w) + ri(rnd, -10, 10);
      y = BOARD_H - 14 - h - f * (BOARD_H - 28 - h) + ri(rnd, -10, 10);
    } else if (pattern === "ring") {
      const angle = (k / n) * Math.PI * 2;
      const radius = Math.min(BOARD_W, BOARD_H) * 0.22;
      x = (BOARD_W - w) / 2 + Math.cos(angle) * radius + ri(rnd, -8, 8);
      y = (BOARD_H - h) / 2 + Math.sin(angle) * radius + ri(rnd, -8, 8);
    } else {
      x = ri(rnd, 14, BOARD_W - 14 - w);
      y = ri(rnd, 14, BOARD_H - 14 - h);
    }
    x = Math.round(Math.max(10, Math.min(BOARD_W - 10 - w, x)));
    y = Math.round(Math.max(10, Math.min(BOARD_H - 10 - h, y)));

    let color = pick(rnd, PANEL_HEX) ?? "#818cf8";
    const previous = panels[panels.length - 1];
    if (previous && color === previous.color) {
      color = PANEL_HEX[(PANEL_HEX.indexOf(color) + 1) % PANEL_HEX.length] ?? color;
    }

    const panel: Panel = {
      shape: pick(rnd, PANEL_SHAPES) ?? "rect",
      x,
      y,
      w,
      h,
      z: n - k,
      color,
      alive: true,
      screws: [],
    };
    const target = ri(rnd, 3, diff >= 4 ? 6 : 5);
    for (let t = 0; t < target; t += 1) placeScrew(rnd, panel, all);
    if (panel.screws.length < 2) return null;
    panels.push(panel);
  }

  let total = all.length;
  let guard = 0;
  while (total % 3 !== 0 && guard < 60) {
    const panel = pick(rnd, panels);
    if (panel && panel.screws.length < 6 && placeScrew(rnd, panel, all)) total += 1;
    guard += 1;
  }
  if (total % 3 !== 0) return null;

  const tightRate = Math.min(0.18 + diff * 0.03, 0.32);
  for (const screw of all) screw.tight = rnd() < tightRate;

  const solution: ScrewRef[] = [];
  panels.forEach((panel, pi) => panel.screws.forEach((_, si) => solution.push({ pi, si })));

  const palette = shuffle(rnd, SCREW_COLORS).slice(0, colorsN);
  const triples = total / 3;
  const colors: ScrewColor[] = [];
  for (let t = 0; t < triples; t += 1) {
    const color = pick(rnd, palette) ?? "r";
    colors.push(color, color, color);
  }
  for (let pair = 0; pair < triples - 1; pair += 2) {
    for (let k = 0; k < 2; k += 1) {
      if (rnd() < (k === 0 ? 0.6 : 0.3)) {
        const i = ri(rnd, pair * 3, pair * 3 + 2);
        const j = ri(rnd, pair * 3 + 3, pair * 3 + 5);
        const a = colors[i];
        const b = colors[j];
        if (a !== undefined && b !== undefined) {
          colors[i] = b;
          colors[j] = a;
        }
      }
    }
  }
  solution.forEach((ref, index) => {
    const screw = panels[ref.pi]?.screws[ref.si];
    const color = colors[index];
    if (screw && color) screw.c = color;
  });

  const probe: BoardState = { panels, slots: [] };
  let buried = 0;
  panels.forEach((panel, pi) =>
    panel.screws.forEach((_, si) => {
      if (!isAccessible(probe, pi, si)) buried += 1;
    }),
  );

  const base = 95 + Math.min(25, Math.floor((levelNum - 101) * 0.5));
  const time = Math.round(base * (versus ? 1.5 : 1));
  return { panels, solution, time, buried };
}

function validateSolution(panels: readonly Panel[], solution: readonly ScrewRef[]): boolean {
  let state: BoardState = { panels: panels.map(clonePanel), slots: [] };
  for (const ref of solution) {
    let extracted = false;
    for (let k = 0; k < 2 && !extracted; k += 1) {
      const result = applyPick(state, ref.pi, ref.si);
      if (!result.ok) return false;
      state = result.state;
      if (state.panels[ref.pi]?.screws[ref.si]?.out) extracted = true;
    }
    if (isStuck(state)) return false;
  }
  return isLevelClear(state) && state.slots.length === 0;
}

function fallbackLevel(level: number, versus: boolean): Candidate {
  const defs: Array<[string, number, number, number, number, number, ScrewColor]> = [
    ["#818cf8", 30, 25, 200, 110, 3, "r"],
    ["#34d399", 170, 35, 200, 115, 2, "a"],
    ["#fbbf24", 80, 160, 250, 115, 1, "b"],
  ];
  const panels: Panel[] = [];
  const solution: ScrewRef[] = [];
  defs.forEach(([color, x, y, w, h, z, c], pi) => {
    const panel: Panel = { shape: "rect", x, y, w, h, z, color, alive: true, screws: [] };
    for (let k = 0; k < 3; k += 1) {
      panel.screws.push({ x: x + 30 + k * 60, y: y + 30 + k * 25, c, out: false, tight: false, loose: false });
      solution.push({ pi, si: k });
    }
    panels.push(panel);
  });
  return { panels, solution, time: Math.round((60 + 30 * level) * (versus ? 1.5 : 1)), buried: 0 };
}

const ENDLESS_BASE_SEED = 0x5e0c7a11;

function genEndlessLevel(seed: number, levelNum: number, versus: boolean): Candidate {
  const tier = Math.max(0, levelNum - CAMPAIGN_LEVELS - 1);
  const diff = Math.min(2 + tier / 30, 5);
  for (let attempt = 0; attempt < 24; attempt += 1) {
    const rnd = mulberry32((seed + attempt * 7919 + levelNum * 1013) >>> 0);
    const level = buildCandidateEndless(rnd, diff, levelNum, versus);
    if (level && validateSolution(level.panels, level.solution) && (level.buried > 0 || attempt >= 12)) {
      return level;
    }
  }
  return fallbackLevel(Math.min(2, Math.floor(diff)), versus);
}

export interface GeneratedLevel {
  panels: LevelPanel[];
  time: number;
}

/** Deterministic endless level for index 101+ (same index => same board). */
export function generateEndlessLevel(index: number): GeneratedLevel {
  const levelNum = Math.max(CAMPAIGN_LEVELS + 1, Math.floor(index));
  const level = genEndlessLevel(ENDLESS_BASE_SEED, levelNum, false);
  return { panels: toLevelPanels(level.panels), time: level.time };
}

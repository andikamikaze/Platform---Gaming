/*
 * Campaign data for golf-mini. Levels 1-100 are the handcrafted LEVELS table
 * ported verbatim from Gaming/golf-mini.js; 101+ is the legacy deterministic
 * endless generator (pure seeded hash of the level number, never Math.random).
 */
import { defineCampaign, getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import {
  SAND_MULT_DEFAULT,
  clamp,
  type GolfAi,
  type GolfArena,
  type GolfHole,
  type GolfLevelData,
  type GolfShot,
  type PolyPoint,
  type RectSpec,
} from "./logic";

export const CAMPAIGN_LEVELS = 100;

/* Loose JSON shapes of the legacy tables. */
interface LegacyHole {
  name: string;
  par: number;
  poly: number[][];
  walls: number[][];
  water: number[][];
  sand: number[][];
  tee: { x: number; y: number };
  cup: { x: number; y: number };
}

interface LegacyArena {
  frictionMult: number;
  sandMult: number;
  windX: number;
  windY: number;
  cupR: number;
}

interface LegacyAi {
  name: string;
  level: number;
  target: number;
}

interface LegacyLevel {
  id: number;
  name: string;
  par: number;
  targetStrokes: number;
  ai: LegacyAi;
  arena: LegacyArena;
  hole: LegacyHole;
}

function toPoint(raw: readonly number[]): PolyPoint {
  return [raw[0] ?? 0, raw[1] ?? 0];
}

function toRect(raw: readonly number[]): RectSpec {
  return [raw[0] ?? 0, raw[1] ?? 0, raw[2] ?? 0, raw[3] ?? 0];
}

function toHole(raw: LegacyHole): GolfHole {
  return {
    name: raw.name,
    par: raw.par,
    poly: raw.poly.map(toPoint),
    walls: raw.walls.map(toRect),
    water: raw.water.map(toRect),
    sand: raw.sand.map(toRect),
    tee: { x: raw.tee.x, y: raw.tee.y },
    cup: { x: raw.cup.x, y: raw.cup.y },
  };
}

function toArena(raw: LegacyArena): GolfArena {
  return {
    frictionMult: raw.frictionMult,
    sandMult: raw.sandMult,
    windX: raw.windX,
    windY: raw.windY,
    cupR: raw.cupR,
  };
}

function toAi(raw: LegacyAi): GolfAi {
  return { name: raw.name, level: raw.level, target: raw.target };
}

function toLevel(raw: LegacyLevel): GolfLevelData {
  return {
    id: raw.id,
    name: raw.name,
    par: raw.par,
    targetStrokes: raw.targetStrokes,
    ai: toAi(raw.ai),
    arena: toArena(raw.arena),
    hole: toHole(raw.hole),
  };
}

function at<T>(items: readonly T[], index: number): T {
  const item = items[index];
  if (item === undefined) throw new Error(`Missing entry ${index}`);
  return item;
}

/* Ported verbatim from the LEVELS table in Gaming/golf-mini.js (100 holes). */
const LEGACY_LEVELS: readonly LegacyLevel[] = [
  {"id":1,"name":"Open Lane 1-1","par":2,"targetStrokes":5,"ai":{"name":"Rookie Bot","level":1,"target":3},"arena":{"frictionMult":1,"sandMult":3.4,"windX":0,"windY":0,"cupR":11},"hole":{"name":"Open Lane","par":2,"poly":[[60,120],[500,120],[500,290],[60,290]],"walls":[[60,120,500,120],[500,120,500,290],[500,290,60,290],[60,290,60,120],[280,120,280,178],[280,232,280,290]],"water":[],"sand":[],"tee":{"x":97,"y":199},"cup":{"x":463,"y":211}}},
  {"id":2,"name":"Dogleg Bank 1-2","par":3,"targetStrokes":5,"ai":{"name":"Caddy Chip","level":1,"target":3},"arena":{"frictionMult":1,"sandMult":3.4,"windX":0,"windY":0,"cupR":11},"hole":{"name":"Dogleg Bank","par":3,"poly":[[40,240],[40,360],[300,360],[420,240],[520,240],[520,60],[300,60],[300,240]],"walls":[[40,240,40,360],[40,360,300,360],[300,360,420,240],[420,240,520,240],[520,240,520,60],[520,60,300,60],[300,60,300,240],[40,240,300,240]],"water":[],"sand":[],"tee":{"x":85,"y":294},"cup":{"x":470,"y":146}}},
  {"id":3,"name":"Twin Ponds 1-3","par":3,"targetStrokes":5,"ai":{"name":"Green Joe","level":1,"target":3},"arena":{"frictionMult":1,"sandMult":3.4,"windX":0,"windY":0,"cupR":11},"hole":{"name":"Twin Ponds","par":3,"poly":[[40,60],[520,60],[520,340],[40,340]],"walls":[[40,60,520,60],[520,60,520,340],[520,340,40,340],[40,340,40,60]],"water":[[240,100,90,140],[240,284,90,56]],"sand":[],"tee":{"x":103,"y":256},"cup":{"x":457,"y":268}}},
  {"id":4,"name":"Serpentine 1-4","par":4,"targetStrokes":6,"ai":{"name":"Putter Pam","level":1,"target":5},"arena":{"frictionMult":1,"sandMult":3.4,"windX":0,"windY":0,"cupR":11},"hole":{"name":"Serpentine","par":4,"poly":[[40,60],[520,60],[520,370],[40,370]],"walls":[[40,60,520,60],[520,60,520,370],[520,370,40,370],[40,370,40,60],[40,280,440,280],[120,160,520,160]],"water":[],"sand":[],"tee":{"x":67,"y":325},"cup":{"x":103,"y":110}}},
  {"id":5,"name":"Bunker Alley 1-5","par":2,"targetStrokes":4,"ai":{"name":"Iron Ivy","level":1,"target":2},"arena":{"frictionMult":1,"sandMult":3.4,"windX":0,"windY":0,"cupR":11},"hole":{"name":"Bunker Alley","par":2,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60]],"water":[[360,70,160,100]],"sand":[[185,75,55,55],[150,150,120,55]],"tee":{"x":85,"y":120},"cup":{"x":290,"y":108}}},
  {"id":6,"name":"Pinch Point 1-6","par":2,"targetStrokes":4,"ai":{"name":"Bunker Ben","level":2,"target":2},"arena":{"frictionMult":1,"sandMult":3.4,"windX":0,"windY":0,"cupR":11},"hole":{"name":"Pinch Point","par":2,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60],[240,60,340,160],[240,360,340,260]],"water":[],"sand":[],"tee":{"x":103,"y":210},"cup":{"x":462,"y":210}}},
  {"id":7,"name":"Sand Trap 1-7","par":2,"targetStrokes":4,"ai":{"name":"Eagle Eve","level":2,"target":3},"arena":{"frictionMult":1,"sandMult":3.4,"windX":0,"windY":0,"cupR":11},"hole":{"name":"Sand Trap","par":2,"poly":[[40,80],[520,80],[520,340],[40,340]],"walls":[[40,80,520,80],[520,80,520,340],[520,340,40,340],[40,340,40,80]],"water":[],"sand":[[200,100,160,80],[200,240,160,80]],"tee":{"x":82,"y":216},"cup":{"x":478,"y":204}}},
  {"id":8,"name":"Island Hop 1-8","par":3,"targetStrokes":5,"ai":{"name":"Wind Walt","level":2,"target":3},"arena":{"frictionMult":1,"sandMult":3.4,"windX":0,"windY":0,"cupR":11},"hole":{"name":"Island Hop","par":3,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60]],"water":[[170,60,60,120],[330,240,60,120]],"sand":[[250,170,60,60]],"tee":{"x":90,"y":306},"cup":{"x":470,"y":114}}},
  {"id":9,"name":"Long Corridor 1-9","par":2,"targetStrokes":4,"ai":{"name":"Pro Paige","level":2,"target":2},"arena":{"frictionMult":1,"sandMult":3.4,"windX":0,"windY":0,"cupR":11},"hole":{"name":"Long Corridor","par":2,"poly":[[40,160],[520,160],[520,260],[40,260]],"walls":[[40,160,520,160],[520,160,520,260],[520,260,40,260],[40,260,40,160],[200,160,200,200],[360,220,360,260]],"water":[],"sand":[[260,170,40,30]],"tee":{"x":88,"y":216},"cup":{"x":472,"y":204}}},
  {"id":10,"name":"The Fork 1-10","par":3,"targetStrokes":5,"ai":{"name":"Ace Aria","level":2,"target":4},"arena":{"frictionMult":1,"sandMult":3.4,"windX":0,"windY":0,"cupR":11},"hole":{"name":"The Fork","par":3,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60],[180,140,380,140],[180,140,180,280],[380,140,380,280]],"water":[[200,160,160,100]],"sand":[],"tee":{"x":82,"y":222},"cup":{"x":478,"y":198}}},
  {"id":11,"name":"Open Lane 2-1","par":2,"targetStrokes":5,"ai":{"name":"Master Max","level":2,"target":3},"arena":{"frictionMult":1.03,"sandMult":3.52,"windX":0,"windY":0,"cupR":11},"hole":{"name":"Open Lane","par":2,"poly":[[60,120],[500,120],[500,290],[60,290]],"walls":[[60,120,500,120],[500,120,500,290],[500,290,60,290],[60,290,60,120],[280,120,280,178],[280,232,280,290]],"water":[],"sand":[],"tee":{"x":97,"y":199},"cup":{"x":463,"y":211}}},
  {"id":12,"name":"Dogleg Bank 2-2","par":3,"targetStrokes":5,"ai":{"name":"Rookie Bot","level":2,"target":3},"arena":{"frictionMult":1.03,"sandMult":3.52,"windX":0,"windY":0,"cupR":11},"hole":{"name":"Dogleg Bank","par":3,"poly":[[40,240],[40,360],[300,360],[420,240],[520,240],[520,60],[300,60],[300,240]],"walls":[[40,240,40,360],[40,360,300,360],[300,360,420,240],[420,240,520,240],[520,240,520,60],[520,60,300,60],[300,60,300,240],[40,240,300,240]],"water":[],"sand":[],"tee":{"x":85,"y":294},"cup":{"x":470,"y":146}}},
  {"id":13,"name":"Twin Ponds 2-3","par":3,"targetStrokes":5,"ai":{"name":"Caddy Chip","level":2,"target":3},"arena":{"frictionMult":1.03,"sandMult":3.52,"windX":0,"windY":0,"cupR":11},"hole":{"name":"Twin Ponds","par":3,"poly":[[40,60],[520,60],[520,340],[40,340]],"walls":[[40,60,520,60],[520,60,520,340],[520,340,40,340],[40,340,40,60]],"water":[[240,100,90,140],[240,284,90,56]],"sand":[],"tee":{"x":103,"y":256},"cup":{"x":457,"y":268}}},
  {"id":14,"name":"Serpentine 2-4","par":4,"targetStrokes":6,"ai":{"name":"Green Joe","level":2,"target":5},"arena":{"frictionMult":1.03,"sandMult":3.52,"windX":0,"windY":0,"cupR":11},"hole":{"name":"Serpentine","par":4,"poly":[[40,60],[520,60],[520,370],[40,370]],"walls":[[40,60,520,60],[520,60,520,370],[520,370,40,370],[40,370,40,60],[40,280,440,280],[120,160,520,160]],"water":[],"sand":[],"tee":{"x":67,"y":325},"cup":{"x":103,"y":110}}},
  {"id":15,"name":"Bunker Alley 2-5","par":2,"targetStrokes":4,"ai":{"name":"Putter Pam","level":2,"target":2},"arena":{"frictionMult":1.03,"sandMult":3.52,"windX":0,"windY":0,"cupR":11},"hole":{"name":"Bunker Alley","par":2,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60]],"water":[[360,70,160,100]],"sand":[[185,75,55,55],[150,150,120,55]],"tee":{"x":85,"y":120},"cup":{"x":290,"y":108}}},
  {"id":16,"name":"Pinch Point 2-6","par":2,"targetStrokes":4,"ai":{"name":"Iron Ivy","level":3,"target":2},"arena":{"frictionMult":1.03,"sandMult":3.52,"windX":0,"windY":0,"cupR":11},"hole":{"name":"Pinch Point","par":2,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60],[240,60,340,160],[240,360,340,260]],"water":[],"sand":[],"tee":{"x":103,"y":210},"cup":{"x":462,"y":210}}},
  {"id":17,"name":"Sand Trap 2-7","par":2,"targetStrokes":4,"ai":{"name":"Bunker Ben","level":3,"target":3},"arena":{"frictionMult":1.03,"sandMult":3.52,"windX":0,"windY":0,"cupR":11},"hole":{"name":"Sand Trap","par":2,"poly":[[40,80],[520,80],[520,340],[40,340]],"walls":[[40,80,520,80],[520,80,520,340],[520,340,40,340],[40,340,40,80]],"water":[],"sand":[[200,100,160,80],[200,240,160,80]],"tee":{"x":82,"y":216},"cup":{"x":478,"y":204}}},
  {"id":18,"name":"Island Hop 2-8","par":3,"targetStrokes":5,"ai":{"name":"Eagle Eve","level":3,"target":3},"arena":{"frictionMult":1.03,"sandMult":3.52,"windX":0,"windY":0,"cupR":11},"hole":{"name":"Island Hop","par":3,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60]],"water":[[170,60,60,120],[330,240,60,120]],"sand":[[250,170,60,60]],"tee":{"x":90,"y":306},"cup":{"x":470,"y":114}}},
  {"id":19,"name":"Long Corridor 2-9","par":2,"targetStrokes":4,"ai":{"name":"Wind Walt","level":3,"target":2},"arena":{"frictionMult":1.03,"sandMult":3.52,"windX":0,"windY":0,"cupR":11},"hole":{"name":"Long Corridor","par":2,"poly":[[40,160],[520,160],[520,260],[40,260]],"walls":[[40,160,520,160],[520,160,520,260],[520,260,40,260],[40,260,40,160],[200,160,200,200],[360,220,360,260]],"water":[],"sand":[[260,170,40,30]],"tee":{"x":88,"y":216},"cup":{"x":472,"y":204}}},
  {"id":20,"name":"The Fork 2-10","par":3,"targetStrokes":5,"ai":{"name":"Pro Paige","level":3,"target":4},"arena":{"frictionMult":1.03,"sandMult":3.52,"windX":0,"windY":0,"cupR":11},"hole":{"name":"The Fork","par":3,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60],[180,140,380,140],[180,140,180,280],[380,140,380,280]],"water":[[200,160,160,100]],"sand":[],"tee":{"x":82,"y":222},"cup":{"x":478,"y":198}}},
  {"id":21,"name":"Open Lane 3-1","par":2,"targetStrokes":5,"ai":{"name":"Legend Leo","level":3,"target":3},"arena":{"frictionMult":1.06,"sandMult":3.64,"windX":0,"windY":0,"cupR":11},"hole":{"name":"Open Lane","par":2,"poly":[[60,120],[500,120],[500,290],[60,290]],"walls":[[60,120,500,120],[500,120,500,290],[500,290,60,290],[60,290,60,120],[280,120,280,178],[280,232,280,290]],"water":[],"sand":[[244,184,50,40]],"tee":{"x":97,"y":199},"cup":{"x":463,"y":211}}},
  {"id":22,"name":"Dogleg Bank 3-2","par":3,"targetStrokes":5,"ai":{"name":"Master Max","level":3,"target":3},"arena":{"frictionMult":1.06,"sandMult":3.64,"windX":0,"windY":0,"cupR":11},"hole":{"name":"Dogleg Bank","par":3,"poly":[[40,240],[40,360],[300,360],[420,240],[520,240],[520,60],[300,60],[300,240]],"walls":[[40,240,40,360],[40,360,300,360],[300,360,420,240],[420,240,520,240],[520,240,520,60],[520,60,300,60],[300,60,300,240],[40,240,300,240]],"water":[],"sand":[],"tee":{"x":85,"y":294},"cup":{"x":470,"y":146}}},
  {"id":23,"name":"Twin Ponds 3-3","par":3,"targetStrokes":5,"ai":{"name":"Rookie Bot","level":3,"target":3},"arena":{"frictionMult":1.06,"sandMult":3.64,"windX":0,"windY":0,"cupR":11},"hole":{"name":"Twin Ponds","par":3,"poly":[[40,60],[520,60],[520,340],[40,340]],"walls":[[40,60,520,60],[520,60,520,340],[520,340,40,340],[40,340,40,60]],"water":[[240,100,90,140],[240,284,90,56]],"sand":[[276,184,50,40]],"tee":{"x":103,"y":256},"cup":{"x":457,"y":268}}},
  {"id":24,"name":"Serpentine 3-4","par":4,"targetStrokes":6,"ai":{"name":"Caddy Chip","level":3,"target":5},"arena":{"frictionMult":1.06,"sandMult":3.64,"windX":0,"windY":0,"cupR":11},"hole":{"name":"Serpentine","par":4,"poly":[[40,60],[520,60],[520,370],[40,370]],"walls":[[40,60,520,60],[520,60,520,370],[520,370,40,370],[40,370,40,60],[40,280,440,280],[120,160,520,160]],"water":[],"sand":[],"tee":{"x":67,"y":325},"cup":{"x":103,"y":110}}},
  {"id":25,"name":"Bunker Alley 3-5","par":2,"targetStrokes":4,"ai":{"name":"Green Joe","level":3,"target":2},"arena":{"frictionMult":1.06,"sandMult":3.64,"windX":0,"windY":0,"cupR":11},"hole":{"name":"Bunker Alley","par":2,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60]],"water":[[360,70,160,100]],"sand":[[185,75,55,55],[150,150,120,55]],"tee":{"x":85,"y":120},"cup":{"x":290,"y":108}}},
  {"id":26,"name":"Pinch Point 3-6","par":2,"targetStrokes":4,"ai":{"name":"Putter Pam","level":4,"target":2},"arena":{"frictionMult":1.06,"sandMult":3.64,"windX":0,"windY":0,"cupR":11},"hole":{"name":"Pinch Point","par":2,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60],[240,60,340,160],[240,360,340,260]],"water":[],"sand":[],"tee":{"x":103,"y":210},"cup":{"x":462,"y":210}}},
  {"id":27,"name":"Sand Trap 3-7","par":2,"targetStrokes":4,"ai":{"name":"Iron Ivy","level":4,"target":3},"arena":{"frictionMult":1.06,"sandMult":3.64,"windX":0,"windY":0,"cupR":11},"hole":{"name":"Sand Trap","par":2,"poly":[[40,80],[520,80],[520,340],[40,340]],"walls":[[40,80,520,80],[520,80,520,340],[520,340,40,340],[40,340,40,80]],"water":[],"sand":[[200,100,160,80],[200,240,160,80]],"tee":{"x":82,"y":216},"cup":{"x":478,"y":204}}},
  {"id":28,"name":"Island Hop 3-8","par":3,"targetStrokes":5,"ai":{"name":"Bunker Ben","level":4,"target":3},"arena":{"frictionMult":1.06,"sandMult":3.64,"windX":0,"windY":0,"cupR":11},"hole":{"name":"Island Hop","par":3,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60]],"water":[[170,60,60,120],[330,240,60,120]],"sand":[[250,170,60,60]],"tee":{"x":90,"y":306},"cup":{"x":470,"y":114}}},
  {"id":29,"name":"Long Corridor 3-9","par":2,"targetStrokes":4,"ai":{"name":"Eagle Eve","level":4,"target":2},"arena":{"frictionMult":1.06,"sandMult":3.64,"windX":0,"windY":0,"cupR":11},"hole":{"name":"Long Corridor","par":2,"poly":[[40,160],[520,160],[520,260],[40,260]],"walls":[[40,160,520,160],[520,160,520,260],[520,260,40,260],[40,260,40,160],[200,160,200,200],[360,220,360,260]],"water":[],"sand":[[260,170,40,30]],"tee":{"x":88,"y":216},"cup":{"x":472,"y":204}}},
  {"id":30,"name":"The Fork 3-10","par":3,"targetStrokes":5,"ai":{"name":"Wind Walt","level":4,"target":4},"arena":{"frictionMult":1.06,"sandMult":3.64,"windX":0,"windY":0,"cupR":11},"hole":{"name":"The Fork","par":3,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60],[180,140,380,140],[180,140,180,280],[380,140,380,280]],"water":[[200,160,160,100]],"sand":[],"tee":{"x":82,"y":222},"cup":{"x":478,"y":198}}},
  {"id":31,"name":"Open Lane 4-1","par":2,"targetStrokes":5,"ai":{"name":"Ace Aria","level":4,"target":3},"arena":{"frictionMult":1.09,"sandMult":3.76,"windX":-8,"windY":0,"cupR":11},"hole":{"name":"Open Lane","par":2,"poly":[[60,120],[500,120],[500,290],[60,290]],"walls":[[60,120,500,120],[500,120,500,290],[500,290,60,290],[60,290,60,120],[280,120,280,178],[280,232,280,290]],"water":[],"sand":[[244,184,50,40]],"tee":{"x":97,"y":199},"cup":{"x":463,"y":211}}},
  {"id":32,"name":"Dogleg Bank 4-2","par":3,"targetStrokes":5,"ai":{"name":"Legend Leo","level":4,"target":3},"arena":{"frictionMult":1.09,"sandMult":3.76,"windX":-4,"windY":0,"cupR":11},"hole":{"name":"Dogleg Bank","par":3,"poly":[[40,240],[40,360],[300,360],[420,240],[520,240],[520,60],[300,60],[300,240]],"walls":[[40,240,40,360],[40,360,300,360],[300,360,420,240],[420,240,520,240],[520,240,520,60],[520,60,300,60],[300,60,300,240],[40,240,300,240]],"water":[],"sand":[],"tee":{"x":85,"y":294},"cup":{"x":470,"y":146}}},
  {"id":33,"name":"Twin Ponds 4-3","par":3,"targetStrokes":5,"ai":{"name":"Master Max","level":4,"target":3},"arena":{"frictionMult":1.09,"sandMult":3.76,"windX":0,"windY":0,"cupR":11},"hole":{"name":"Twin Ponds","par":3,"poly":[[40,60],[520,60],[520,340],[40,340]],"walls":[[40,60,520,60],[520,60,520,340],[520,340,40,340],[40,340,40,60]],"water":[[240,100,90,140],[240,284,90,56]],"sand":[[276,184,50,40]],"tee":{"x":103,"y":256},"cup":{"x":457,"y":268}}},
  {"id":34,"name":"Serpentine 4-4","par":4,"targetStrokes":6,"ai":{"name":"Rookie Bot","level":4,"target":5},"arena":{"frictionMult":1.09,"sandMult":3.76,"windX":4,"windY":0,"cupR":11},"hole":{"name":"Serpentine","par":4,"poly":[[40,60],[520,60],[520,370],[40,370]],"walls":[[40,60,520,60],[520,60,520,370],[520,370,40,370],[40,370,40,60],[40,280,440,280],[120,160,520,160]],"water":[],"sand":[],"tee":{"x":67,"y":325},"cup":{"x":103,"y":110}}},
  {"id":35,"name":"Bunker Alley 4-5","par":2,"targetStrokes":4,"ai":{"name":"Caddy Chip","level":4,"target":2},"arena":{"frictionMult":1.09,"sandMult":3.76,"windX":8,"windY":0,"cupR":11},"hole":{"name":"Bunker Alley","par":2,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60]],"water":[[360,70,160,100]],"sand":[[185,75,55,55],[150,150,120,55]],"tee":{"x":85,"y":120},"cup":{"x":290,"y":108}}},
  {"id":36,"name":"Pinch Point 4-6","par":2,"targetStrokes":4,"ai":{"name":"Green Joe","level":5,"target":2},"arena":{"frictionMult":1.09,"sandMult":3.76,"windX":-8,"windY":0,"cupR":11},"hole":{"name":"Pinch Point","par":2,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60],[240,60,340,160],[240,360,340,260]],"water":[],"sand":[],"tee":{"x":103,"y":210},"cup":{"x":462,"y":210}}},
  {"id":37,"name":"Sand Trap 4-7","par":2,"targetStrokes":4,"ai":{"name":"Putter Pam","level":5,"target":3},"arena":{"frictionMult":1.09,"sandMult":3.76,"windX":-4,"windY":0,"cupR":11},"hole":{"name":"Sand Trap","par":2,"poly":[[40,80],[520,80],[520,340],[40,340]],"walls":[[40,80,520,80],[520,80,520,340],[520,340,40,340],[40,340,40,80]],"water":[],"sand":[[200,100,160,80],[200,240,160,80]],"tee":{"x":82,"y":216},"cup":{"x":478,"y":204}}},
  {"id":38,"name":"Island Hop 4-8","par":3,"targetStrokes":5,"ai":{"name":"Iron Ivy","level":5,"target":3},"arena":{"frictionMult":1.09,"sandMult":3.76,"windX":0,"windY":0,"cupR":11},"hole":{"name":"Island Hop","par":3,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60]],"water":[[170,60,60,120],[330,240,60,120]],"sand":[[250,170,60,60]],"tee":{"x":90,"y":306},"cup":{"x":470,"y":114}}},
  {"id":39,"name":"Long Corridor 4-9","par":2,"targetStrokes":4,"ai":{"name":"Bunker Ben","level":5,"target":2},"arena":{"frictionMult":1.09,"sandMult":3.76,"windX":4,"windY":0,"cupR":11},"hole":{"name":"Long Corridor","par":2,"poly":[[40,160],[520,160],[520,260],[40,260]],"walls":[[40,160,520,160],[520,160,520,260],[520,260,40,260],[40,260,40,160],[200,160,200,200],[360,220,360,260]],"water":[],"sand":[[260,170,40,30]],"tee":{"x":88,"y":216},"cup":{"x":472,"y":204}}},
  {"id":40,"name":"The Fork 4-10","par":3,"targetStrokes":5,"ai":{"name":"Eagle Eve","level":5,"target":4},"arena":{"frictionMult":1.09,"sandMult":3.76,"windX":8,"windY":0,"cupR":11},"hole":{"name":"The Fork","par":3,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60],[180,140,380,140],[180,140,180,280],[380,140,380,280]],"water":[[200,160,160,100]],"sand":[],"tee":{"x":82,"y":222},"cup":{"x":478,"y":198}}},
  {"id":41,"name":"Open Lane 5-1","par":2,"targetStrokes":5,"ai":{"name":"Pro Paige","level":5,"target":3},"arena":{"frictionMult":1.12,"sandMult":3.88,"windX":-8,"windY":0,"cupR":10.5},"hole":{"name":"Open Lane","par":2,"poly":[[60,120],[500,120],[500,290],[60,290]],"walls":[[60,120,500,120],[500,120,500,290],[500,290,60,290],[60,290,60,120],[280,120,280,178],[280,232,280,290]],"water":[[252,260,50,50]],"sand":[[244,184,50,40]],"tee":{"x":97,"y":199},"cup":{"x":463,"y":211}}},
  {"id":42,"name":"Dogleg Bank 5-2","par":3,"targetStrokes":5,"ai":{"name":"Ace Aria","level":5,"target":3},"arena":{"frictionMult":1.12,"sandMult":3.88,"windX":-4,"windY":0,"cupR":10.5},"hole":{"name":"Dogleg Bank","par":3,"poly":[[40,240],[40,360],[300,360],[420,240],[520,240],[520,60],[300,60],[300,240]],"walls":[[40,240,40,360],[40,360,300,360],[300,360,420,240],[420,240,520,240],[520,240,520,60],[520,60,300,60],[300,60,300,240],[40,240,300,240]],"water":[],"sand":[],"tee":{"x":85,"y":294},"cup":{"x":470,"y":146}}},
  {"id":43,"name":"Twin Ponds 5-3","par":3,"targetStrokes":5,"ai":{"name":"Legend Leo","level":5,"target":3},"arena":{"frictionMult":1.12,"sandMult":3.88,"windX":0,"windY":0,"cupR":10.5},"hole":{"name":"Twin Ponds","par":3,"poly":[[40,60],[520,60],[520,340],[40,340]],"walls":[[40,60,520,60],[520,60,520,340],[520,340,40,340],[40,340,40,60]],"water":[[240,100,90,140],[240,284,90,56]],"sand":[[276,184,50,40]],"tee":{"x":103,"y":256},"cup":{"x":457,"y":268}}},
  {"id":44,"name":"Serpentine 5-4","par":4,"targetStrokes":6,"ai":{"name":"Master Max","level":5,"target":5},"arena":{"frictionMult":1.12,"sandMult":3.88,"windX":4,"windY":0,"cupR":10.5},"hole":{"name":"Serpentine","par":4,"poly":[[40,60],[520,60],[520,370],[40,370]],"walls":[[40,60,520,60],[520,60,520,370],[520,370,40,370],[40,370,40,60],[40,280,440,280],[120,160,520,160]],"water":[[252,260,50,50]],"sand":[],"tee":{"x":67,"y":325},"cup":{"x":103,"y":110}}},
  {"id":45,"name":"Bunker Alley 5-5","par":2,"targetStrokes":4,"ai":{"name":"Rookie Bot","level":5,"target":2},"arena":{"frictionMult":1.12,"sandMult":3.88,"windX":8,"windY":0,"cupR":10.5},"hole":{"name":"Bunker Alley","par":2,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60]],"water":[[360,70,160,100]],"sand":[[185,75,55,55],[150,150,120,55]],"tee":{"x":85,"y":120},"cup":{"x":290,"y":108}}},
  {"id":46,"name":"Pinch Point 5-6","par":2,"targetStrokes":4,"ai":{"name":"Caddy Chip","level":6,"target":2},"arena":{"frictionMult":1.12,"sandMult":3.88,"windX":-8,"windY":0,"cupR":10.5},"hole":{"name":"Pinch Point","par":2,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60],[240,60,340,160],[240,360,340,260]],"water":[],"sand":[],"tee":{"x":103,"y":210},"cup":{"x":462,"y":210}}},
  {"id":47,"name":"Sand Trap 5-7","par":2,"targetStrokes":4,"ai":{"name":"Green Joe","level":6,"target":3},"arena":{"frictionMult":1.12,"sandMult":3.88,"windX":-4,"windY":0,"cupR":10.5},"hole":{"name":"Sand Trap","par":2,"poly":[[40,80],[520,80],[520,340],[40,340]],"walls":[[40,80,520,80],[520,80,520,340],[520,340,40,340],[40,340,40,80]],"water":[[252,260,50,50]],"sand":[[200,100,160,80],[200,240,160,80]],"tee":{"x":82,"y":216},"cup":{"x":478,"y":204}}},
  {"id":48,"name":"Island Hop 5-8","par":3,"targetStrokes":5,"ai":{"name":"Putter Pam","level":6,"target":3},"arena":{"frictionMult":1.12,"sandMult":3.88,"windX":0,"windY":0,"cupR":10.5},"hole":{"name":"Island Hop","par":3,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60]],"water":[[170,60,60,120],[330,240,60,120]],"sand":[[250,170,60,60]],"tee":{"x":90,"y":306},"cup":{"x":470,"y":114}}},
  {"id":49,"name":"Long Corridor 5-9","par":2,"targetStrokes":4,"ai":{"name":"Iron Ivy","level":6,"target":2},"arena":{"frictionMult":1.12,"sandMult":3.88,"windX":4,"windY":0,"cupR":10.5},"hole":{"name":"Long Corridor","par":2,"poly":[[40,160],[520,160],[520,260],[40,260]],"walls":[[40,160,520,160],[520,160,520,260],[520,260,40,260],[40,260,40,160],[200,160,200,200],[360,220,360,260]],"water":[],"sand":[[260,170,40,30]],"tee":{"x":88,"y":216},"cup":{"x":472,"y":204}}},
  {"id":50,"name":"The Fork 5-10","par":3,"targetStrokes":5,"ai":{"name":"Bunker Ben","level":6,"target":4},"arena":{"frictionMult":1.12,"sandMult":3.88,"windX":8,"windY":0,"cupR":10.5},"hole":{"name":"The Fork","par":3,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60],[180,140,380,140],[180,140,180,280],[380,140,380,280]],"water":[[200,160,160,100]],"sand":[],"tee":{"x":82,"y":222},"cup":{"x":478,"y":198}}},
  {"id":51,"name":"Open Lane 6-1","par":3,"targetStrokes":6,"ai":{"name":"Wind Walt","level":6,"target":4},"arena":{"frictionMult":1.15,"sandMult":4,"windX":-8,"windY":0,"cupR":10.5},"hole":{"name":"Open Lane","par":2,"poly":[[60,120],[500,120],[500,290],[60,290]],"walls":[[60,120,500,120],[500,120,500,290],[500,290,60,290],[60,290,60,120],[280,120,280,178],[280,232,280,290]],"water":[[252,260,50,50]],"sand":[[244,184,50,40]],"tee":{"x":97,"y":199},"cup":{"x":463,"y":211}}},
  {"id":52,"name":"Dogleg Bank 6-2","par":4,"targetStrokes":6,"ai":{"name":"Pro Paige","level":6,"target":4},"arena":{"frictionMult":1.15,"sandMult":4,"windX":-4,"windY":0,"cupR":10.5},"hole":{"name":"Dogleg Bank","par":3,"poly":[[40,240],[40,360],[300,360],[420,240],[520,240],[520,60],[300,60],[300,240]],"walls":[[40,240,40,360],[40,360,300,360],[300,360,420,240],[420,240,520,240],[520,240,520,60],[520,60,300,60],[300,60,300,240],[40,240,300,240]],"water":[],"sand":[],"tee":{"x":85,"y":294},"cup":{"x":470,"y":146}}},
  {"id":53,"name":"Twin Ponds 6-3","par":4,"targetStrokes":6,"ai":{"name":"Ace Aria","level":6,"target":4},"arena":{"frictionMult":1.15,"sandMult":4,"windX":0,"windY":0,"cupR":10.5},"hole":{"name":"Twin Ponds","par":3,"poly":[[40,60],[520,60],[520,340],[40,340]],"walls":[[40,60,520,60],[520,60,520,340],[520,340,40,340],[40,340,40,60]],"water":[[240,100,90,140],[240,284,90,56]],"sand":[[276,184,50,40]],"tee":{"x":103,"y":256},"cup":{"x":457,"y":268}}},
  {"id":54,"name":"Serpentine 6-4","par":5,"targetStrokes":7,"ai":{"name":"Legend Leo","level":6,"target":6},"arena":{"frictionMult":1.15,"sandMult":4,"windX":4,"windY":0,"cupR":10.5},"hole":{"name":"Serpentine","par":4,"poly":[[40,60],[520,60],[520,370],[40,370]],"walls":[[40,60,520,60],[520,60,520,370],[520,370,40,370],[40,370,40,60],[40,280,440,280],[120,160,520,160]],"water":[[252,260,50,50]],"sand":[],"tee":{"x":67,"y":325},"cup":{"x":103,"y":110}}},
  {"id":55,"name":"Bunker Alley 6-5","par":3,"targetStrokes":5,"ai":{"name":"Master Max","level":6,"target":3},"arena":{"frictionMult":1.15,"sandMult":4,"windX":8,"windY":0,"cupR":10.5},"hole":{"name":"Bunker Alley","par":2,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60]],"water":[[360,70,160,100]],"sand":[[185,75,55,55],[150,150,120,55]],"tee":{"x":85,"y":120},"cup":{"x":290,"y":108}}},
  {"id":56,"name":"Pinch Point 6-6","par":3,"targetStrokes":5,"ai":{"name":"Rookie Bot","level":7,"target":3},"arena":{"frictionMult":1.15,"sandMult":4,"windX":-8,"windY":0,"cupR":10.5},"hole":{"name":"Pinch Point","par":2,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60],[240,60,340,160],[240,360,340,260]],"water":[],"sand":[],"tee":{"x":103,"y":210},"cup":{"x":462,"y":210}}},
  {"id":57,"name":"Sand Trap 6-7","par":3,"targetStrokes":5,"ai":{"name":"Caddy Chip","level":7,"target":4},"arena":{"frictionMult":1.15,"sandMult":4,"windX":-4,"windY":0,"cupR":10.5},"hole":{"name":"Sand Trap","par":2,"poly":[[40,80],[520,80],[520,340],[40,340]],"walls":[[40,80,520,80],[520,80,520,340],[520,340,40,340],[40,340,40,80]],"water":[[252,260,50,50]],"sand":[[200,100,160,80],[200,240,160,80]],"tee":{"x":82,"y":216},"cup":{"x":478,"y":204}}},
  {"id":58,"name":"Island Hop 6-8","par":4,"targetStrokes":6,"ai":{"name":"Green Joe","level":7,"target":4},"arena":{"frictionMult":1.15,"sandMult":4,"windX":0,"windY":0,"cupR":10.5},"hole":{"name":"Island Hop","par":3,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60]],"water":[[170,60,60,120],[330,240,60,120]],"sand":[[250,170,60,60]],"tee":{"x":90,"y":306},"cup":{"x":470,"y":114}}},
  {"id":59,"name":"Long Corridor 6-9","par":3,"targetStrokes":5,"ai":{"name":"Putter Pam","level":7,"target":3},"arena":{"frictionMult":1.15,"sandMult":4,"windX":4,"windY":0,"cupR":10.5},"hole":{"name":"Long Corridor","par":2,"poly":[[40,160],[520,160],[520,260],[40,260]],"walls":[[40,160,520,160],[520,160,520,260],[520,260,40,260],[40,260,40,160],[200,160,200,200],[360,220,360,260]],"water":[],"sand":[[260,170,40,30]],"tee":{"x":88,"y":216},"cup":{"x":472,"y":204}}},
  {"id":60,"name":"The Fork 6-10","par":4,"targetStrokes":6,"ai":{"name":"Iron Ivy","level":7,"target":5},"arena":{"frictionMult":1.15,"sandMult":4,"windX":8,"windY":0,"cupR":10.5},"hole":{"name":"The Fork","par":3,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60],[180,140,380,140],[180,140,180,280],[380,140,380,280]],"water":[[200,160,160,100]],"sand":[],"tee":{"x":82,"y":222},"cup":{"x":478,"y":198}}},
  {"id":61,"name":"Open Lane 7-1","par":3,"targetStrokes":6,"ai":{"name":"Eagle Eve","level":7,"target":4},"arena":{"frictionMult":1.18,"sandMult":4.12,"windX":-8,"windY":-3,"cupR":10.5},"hole":{"name":"Open Lane","par":2,"poly":[[60,120],[500,120],[500,290],[60,290]],"walls":[[60,120,500,120],[500,120,500,290],[500,290,60,290],[60,290,60,120],[280,120,280,178],[280,232,280,290]],"water":[[252,260,50,50]],"sand":[[244,184,50,40]],"tee":{"x":97,"y":199},"cup":{"x":463,"y":211}}},
  {"id":62,"name":"Dogleg Bank 7-2","par":4,"targetStrokes":6,"ai":{"name":"Wind Walt","level":7,"target":4},"arena":{"frictionMult":1.18,"sandMult":4.12,"windX":-4,"windY":0,"cupR":10.5},"hole":{"name":"Dogleg Bank","par":3,"poly":[[40,240],[40,360],[300,360],[420,240],[520,240],[520,60],[300,60],[300,240]],"walls":[[40,240,40,360],[40,360,300,360],[300,360,420,240],[420,240,520,240],[520,240,520,60],[520,60,300,60],[300,60,300,240],[40,240,300,240],[150,200,150,260]],"water":[],"sand":[],"tee":{"x":85,"y":294},"cup":{"x":470,"y":146}}},
  {"id":63,"name":"Twin Ponds 7-3","par":4,"targetStrokes":6,"ai":{"name":"Pro Paige","level":7,"target":4},"arena":{"frictionMult":1.18,"sandMult":4.12,"windX":0,"windY":3,"cupR":10.5},"hole":{"name":"Twin Ponds","par":3,"poly":[[40,60],[520,60],[520,340],[40,340]],"walls":[[40,60,520,60],[520,60,520,340],[520,340,40,340],[40,340,40,60]],"water":[[240,100,90,140],[240,284,90,56]],"sand":[[276,184,50,40]],"tee":{"x":103,"y":256},"cup":{"x":457,"y":268}}},
  {"id":64,"name":"Serpentine 7-4","par":5,"targetStrokes":7,"ai":{"name":"Ace Aria","level":7,"target":6},"arena":{"frictionMult":1.18,"sandMult":4.12,"windX":4,"windY":-3,"cupR":10.5},"hole":{"name":"Serpentine","par":4,"poly":[[40,60],[520,60],[520,370],[40,370]],"walls":[[40,60,520,60],[520,60,520,370],[520,370,40,370],[40,370,40,60],[40,280,440,280],[120,160,520,160],[170,200,170,260]],"water":[[252,260,50,50]],"sand":[],"tee":{"x":67,"y":325},"cup":{"x":103,"y":110}}},
  {"id":65,"name":"Bunker Alley 7-5","par":3,"targetStrokes":5,"ai":{"name":"Legend Leo","level":7,"target":3},"arena":{"frictionMult":1.18,"sandMult":4.12,"windX":8,"windY":0,"cupR":10.5},"hole":{"name":"Bunker Alley","par":2,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60]],"water":[[360,70,160,100]],"sand":[[185,75,55,55],[150,150,120,55]],"tee":{"x":85,"y":120},"cup":{"x":290,"y":108}}},
  {"id":66,"name":"Pinch Point 7-6","par":3,"targetStrokes":5,"ai":{"name":"Master Max","level":8,"target":3},"arena":{"frictionMult":1.18,"sandMult":4.12,"windX":-8,"windY":3,"cupR":10.5},"hole":{"name":"Pinch Point","par":2,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60],[240,60,340,160],[240,360,340,260],[190,200,190,260]],"water":[],"sand":[],"tee":{"x":103,"y":210},"cup":{"x":462,"y":210}}},
  {"id":67,"name":"Sand Trap 7-7","par":3,"targetStrokes":5,"ai":{"name":"Rookie Bot","level":8,"target":4},"arena":{"frictionMult":1.18,"sandMult":4.12,"windX":-4,"windY":-3,"cupR":10.5},"hole":{"name":"Sand Trap","par":2,"poly":[[40,80],[520,80],[520,340],[40,340]],"walls":[[40,80,520,80],[520,80,520,340],[520,340,40,340],[40,340,40,80]],"water":[[252,260,50,50]],"sand":[[200,100,160,80],[200,240,160,80]],"tee":{"x":82,"y":216},"cup":{"x":478,"y":204}}},
  {"id":68,"name":"Island Hop 7-8","par":4,"targetStrokes":6,"ai":{"name":"Caddy Chip","level":8,"target":4},"arena":{"frictionMult":1.18,"sandMult":4.12,"windX":0,"windY":0,"cupR":10.5},"hole":{"name":"Island Hop","par":3,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60],[210,200,210,260]],"water":[[170,60,60,120],[330,240,60,120]],"sand":[[250,170,60,60]],"tee":{"x":90,"y":306},"cup":{"x":470,"y":114}}},
  {"id":69,"name":"Long Corridor 7-9","par":3,"targetStrokes":5,"ai":{"name":"Green Joe","level":8,"target":3},"arena":{"frictionMult":1.18,"sandMult":4.12,"windX":4,"windY":3,"cupR":10.5},"hole":{"name":"Long Corridor","par":2,"poly":[[40,160],[520,160],[520,260],[40,260]],"walls":[[40,160,520,160],[520,160,520,260],[520,260,40,260],[40,260,40,160],[200,160,200,200],[360,220,360,260]],"water":[],"sand":[[260,170,40,30]],"tee":{"x":88,"y":216},"cup":{"x":472,"y":204}}},
  {"id":70,"name":"The Fork 7-10","par":4,"targetStrokes":6,"ai":{"name":"Putter Pam","level":8,"target":5},"arena":{"frictionMult":1.18,"sandMult":4.12,"windX":8,"windY":-3,"cupR":10.5},"hole":{"name":"The Fork","par":3,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60],[180,140,380,140],[180,140,180,280],[380,140,380,280],[230,200,230,260]],"water":[[200,160,160,100]],"sand":[],"tee":{"x":82,"y":222},"cup":{"x":478,"y":198}}},
  {"id":71,"name":"Open Lane 8-1","par":3,"targetStrokes":6,"ai":{"name":"Bunker Ben","level":8,"target":4},"arena":{"frictionMult":1.21,"sandMult":4.24,"windX":-8,"windY":-3,"cupR":10},"hole":{"name":"Open Lane","par":2,"poly":[[60,120],[500,120],[500,290],[60,290]],"walls":[[60,120,500,120],[500,120,500,290],[500,290,60,290],[60,290,60,120],[280,120,280,178],[280,232,280,290]],"water":[[252,260,50,50]],"sand":[[244,184,50,40]],"tee":{"x":97,"y":199},"cup":{"x":463,"y":211}}},
  {"id":72,"name":"Dogleg Bank 8-2","par":4,"targetStrokes":6,"ai":{"name":"Eagle Eve","level":8,"target":4},"arena":{"frictionMult":1.21,"sandMult":4.24,"windX":-4,"windY":0,"cupR":10},"hole":{"name":"Dogleg Bank","par":3,"poly":[[40,240],[40,360],[300,360],[420,240],[520,240],[520,60],[300,60],[300,240]],"walls":[[40,240,40,360],[40,360,300,360],[300,360,420,240],[420,240,520,240],[520,240,520,60],[520,60,300,60],[300,60,300,240],[40,240,300,240],[150,200,150,260]],"water":[],"sand":[],"tee":{"x":85,"y":294},"cup":{"x":470,"y":146}}},
  {"id":73,"name":"Twin Ponds 8-3","par":4,"targetStrokes":6,"ai":{"name":"Wind Walt","level":8,"target":4},"arena":{"frictionMult":1.21,"sandMult":4.24,"windX":0,"windY":3,"cupR":10},"hole":{"name":"Twin Ponds","par":3,"poly":[[40,60],[520,60],[520,340],[40,340]],"walls":[[40,60,520,60],[520,60,520,340],[520,340,40,340],[40,340,40,60]],"water":[[240,100,90,140],[240,284,90,56]],"sand":[[276,184,50,40]],"tee":{"x":103,"y":256},"cup":{"x":457,"y":268}}},
  {"id":74,"name":"Serpentine 8-4","par":5,"targetStrokes":7,"ai":{"name":"Pro Paige","level":8,"target":6},"arena":{"frictionMult":1.21,"sandMult":4.24,"windX":4,"windY":-3,"cupR":10},"hole":{"name":"Serpentine","par":4,"poly":[[40,60],[520,60],[520,370],[40,370]],"walls":[[40,60,520,60],[520,60,520,370],[520,370,40,370],[40,370,40,60],[40,280,440,280],[120,160,520,160],[170,200,170,260]],"water":[[252,260,50,50]],"sand":[],"tee":{"x":67,"y":325},"cup":{"x":103,"y":110}}},
  {"id":75,"name":"Bunker Alley 8-5","par":3,"targetStrokes":5,"ai":{"name":"Ace Aria","level":8,"target":3},"arena":{"frictionMult":1.21,"sandMult":4.24,"windX":8,"windY":0,"cupR":10},"hole":{"name":"Bunker Alley","par":2,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60]],"water":[[360,70,160,100]],"sand":[[185,75,55,55],[150,150,120,55]],"tee":{"x":85,"y":120},"cup":{"x":290,"y":108}}},
  {"id":76,"name":"Pinch Point 8-6","par":3,"targetStrokes":5,"ai":{"name":"Legend Leo","level":9,"target":3},"arena":{"frictionMult":1.21,"sandMult":4.24,"windX":-8,"windY":3,"cupR":10},"hole":{"name":"Pinch Point","par":2,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60],[240,60,340,160],[240,360,340,260],[190,200,190,260]],"water":[],"sand":[],"tee":{"x":103,"y":210},"cup":{"x":462,"y":210}}},
  {"id":77,"name":"Sand Trap 8-7","par":3,"targetStrokes":5,"ai":{"name":"Master Max","level":9,"target":4},"arena":{"frictionMult":1.21,"sandMult":4.24,"windX":-4,"windY":-3,"cupR":10},"hole":{"name":"Sand Trap","par":2,"poly":[[40,80],[520,80],[520,340],[40,340]],"walls":[[40,80,520,80],[520,80,520,340],[520,340,40,340],[40,340,40,80]],"water":[[252,260,50,50]],"sand":[[200,100,160,80],[200,240,160,80]],"tee":{"x":82,"y":216},"cup":{"x":478,"y":204}}},
  {"id":78,"name":"Island Hop 8-8","par":4,"targetStrokes":6,"ai":{"name":"Rookie Bot","level":9,"target":4},"arena":{"frictionMult":1.21,"sandMult":4.24,"windX":0,"windY":0,"cupR":10},"hole":{"name":"Island Hop","par":3,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60],[210,200,210,260]],"water":[[170,60,60,120],[330,240,60,120]],"sand":[[250,170,60,60]],"tee":{"x":90,"y":306},"cup":{"x":470,"y":114}}},
  {"id":79,"name":"Long Corridor 8-9","par":3,"targetStrokes":5,"ai":{"name":"Caddy Chip","level":9,"target":3},"arena":{"frictionMult":1.21,"sandMult":4.24,"windX":4,"windY":3,"cupR":10},"hole":{"name":"Long Corridor","par":2,"poly":[[40,160],[520,160],[520,260],[40,260]],"walls":[[40,160,520,160],[520,160,520,260],[520,260,40,260],[40,260,40,160],[200,160,200,200],[360,220,360,260]],"water":[],"sand":[[260,170,40,30]],"tee":{"x":88,"y":216},"cup":{"x":472,"y":204}}},
  {"id":80,"name":"The Fork 8-10","par":4,"targetStrokes":6,"ai":{"name":"Green Joe","level":9,"target":5},"arena":{"frictionMult":1.21,"sandMult":4.24,"windX":8,"windY":-3,"cupR":10},"hole":{"name":"The Fork","par":3,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60],[180,140,380,140],[180,140,180,280],[380,140,380,280],[230,200,230,260]],"water":[[200,160,160,100]],"sand":[],"tee":{"x":82,"y":222},"cup":{"x":478,"y":198}}},
  {"id":81,"name":"Open Lane 9-1","par":4,"targetStrokes":7,"ai":{"name":"Iron Ivy","level":9,"target":5},"arena":{"frictionMult":1.24,"sandMult":4.36,"windX":-8,"windY":-3,"cupR":10},"hole":{"name":"Open Lane","par":2,"poly":[[60,120],[500,120],[500,290],[60,290]],"walls":[[60,120,500,120],[500,120,500,290],[500,290,60,290],[60,290,60,120],[280,120,280,178],[280,232,280,290]],"water":[[252,260,50,50]],"sand":[[244,184,50,40]],"tee":{"x":97,"y":199},"cup":{"x":463,"y":211}}},
  {"id":82,"name":"Dogleg Bank 9-2","par":5,"targetStrokes":7,"ai":{"name":"Bunker Ben","level":9,"target":5},"arena":{"frictionMult":1.24,"sandMult":4.36,"windX":-4,"windY":0,"cupR":10},"hole":{"name":"Dogleg Bank","par":3,"poly":[[40,240],[40,360],[300,360],[420,240],[520,240],[520,60],[300,60],[300,240]],"walls":[[40,240,40,360],[40,360,300,360],[300,360,420,240],[420,240,520,240],[520,240,520,60],[520,60,300,60],[300,60,300,240],[40,240,300,240],[150,200,150,260]],"water":[],"sand":[[128,100,40,35]],"tee":{"x":85,"y":294},"cup":{"x":470,"y":146}}},
  {"id":83,"name":"Twin Ponds 9-3","par":5,"targetStrokes":7,"ai":{"name":"Eagle Eve","level":9,"target":5},"arena":{"frictionMult":1.24,"sandMult":4.36,"windX":0,"windY":3,"cupR":10},"hole":{"name":"Twin Ponds","par":3,"poly":[[40,60],[520,60],[520,340],[40,340]],"walls":[[40,60,520,60],[520,60,520,340],[520,340,40,340],[40,340,40,60]],"water":[[240,100,90,140],[240,284,90,56]],"sand":[[276,184,50,40]],"tee":{"x":103,"y":256},"cup":{"x":457,"y":268}}},
  {"id":84,"name":"Serpentine 9-4","par":6,"targetStrokes":8,"ai":{"name":"Wind Walt","level":9,"target":7},"arena":{"frictionMult":1.24,"sandMult":4.36,"windX":4,"windY":-3,"cupR":10},"hole":{"name":"Serpentine","par":4,"poly":[[40,60],[520,60],[520,370],[40,370]],"walls":[[40,60,520,60],[520,60,520,370],[520,370,40,370],[40,370,40,60],[40,280,440,280],[120,160,520,160],[170,200,170,260]],"water":[[252,260,50,50]],"sand":[],"tee":{"x":67,"y":325},"cup":{"x":103,"y":110}}},
  {"id":85,"name":"Bunker Alley 9-5","par":4,"targetStrokes":6,"ai":{"name":"Pro Paige","level":9,"target":4},"arena":{"frictionMult":1.24,"sandMult":4.36,"windX":8,"windY":0,"cupR":10},"hole":{"name":"Bunker Alley","par":2,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60]],"water":[[360,70,160,100]],"sand":[[185,75,55,55],[150,150,120,55],[152,100,40,35]],"tee":{"x":85,"y":120},"cup":{"x":290,"y":108}}},
  {"id":86,"name":"Pinch Point 9-6","par":4,"targetStrokes":6,"ai":{"name":"Ace Aria","level":10,"target":4},"arena":{"frictionMult":1.24,"sandMult":4.36,"windX":-8,"windY":3,"cupR":10},"hole":{"name":"Pinch Point","par":2,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60],[240,60,340,160],[240,360,340,260],[190,200,190,260]],"water":[],"sand":[],"tee":{"x":103,"y":210},"cup":{"x":462,"y":210}}},
  {"id":87,"name":"Sand Trap 9-7","par":4,"targetStrokes":6,"ai":{"name":"Legend Leo","level":10,"target":5},"arena":{"frictionMult":1.24,"sandMult":4.36,"windX":-4,"windY":-3,"cupR":10},"hole":{"name":"Sand Trap","par":2,"poly":[[40,80],[520,80],[520,340],[40,340]],"walls":[[40,80,520,80],[520,80,520,340],[520,340,40,340],[40,340,40,80]],"water":[[252,260,50,50]],"sand":[[200,100,160,80],[200,240,160,80]],"tee":{"x":82,"y":216},"cup":{"x":478,"y":204}}},
  {"id":88,"name":"Island Hop 9-8","par":5,"targetStrokes":7,"ai":{"name":"Master Max","level":10,"target":5},"arena":{"frictionMult":1.24,"sandMult":4.36,"windX":0,"windY":0,"cupR":10},"hole":{"name":"Island Hop","par":3,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60],[210,200,210,260]],"water":[[170,60,60,120],[330,240,60,120]],"sand":[[250,170,60,60],[176,100,40,35]],"tee":{"x":90,"y":306},"cup":{"x":470,"y":114}}},
  {"id":89,"name":"Long Corridor 9-9","par":4,"targetStrokes":6,"ai":{"name":"Rookie Bot","level":10,"target":4},"arena":{"frictionMult":1.24,"sandMult":4.36,"windX":4,"windY":3,"cupR":10},"hole":{"name":"Long Corridor","par":2,"poly":[[40,160],[520,160],[520,260],[40,260]],"walls":[[40,160,520,160],[520,160,520,260],[520,260,40,260],[40,260,40,160],[200,160,200,200],[360,220,360,260]],"water":[],"sand":[[260,170,40,30]],"tee":{"x":88,"y":216},"cup":{"x":472,"y":204}}},
  {"id":90,"name":"The Fork 9-10","par":5,"targetStrokes":7,"ai":{"name":"Caddy Chip","level":10,"target":6},"arena":{"frictionMult":1.24,"sandMult":4.36,"windX":8,"windY":-3,"cupR":10},"hole":{"name":"The Fork","par":3,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60],[180,140,380,140],[180,140,180,280],[380,140,380,280],[230,200,230,260]],"water":[[200,160,160,100]],"sand":[],"tee":{"x":82,"y":222},"cup":{"x":478,"y":198}}},
  {"id":91,"name":"Open Lane 10-1","par":4,"targetStrokes":7,"ai":{"name":"Putter Pam","level":10,"target":5},"arena":{"frictionMult":1.27,"sandMult":4.48,"windX":-8,"windY":-3,"cupR":10},"hole":{"name":"Open Lane","par":2,"poly":[[60,120],[500,120],[500,290],[60,290]],"walls":[[60,120,500,120],[500,120,500,290],[500,290,60,290],[60,290,60,120],[280,120,280,178],[280,232,280,290]],"water":[[252,260,50,50]],"sand":[[244,184,50,40]],"tee":{"x":97,"y":199},"cup":{"x":463,"y":211}}},
  {"id":92,"name":"Dogleg Bank 10-2","par":5,"targetStrokes":7,"ai":{"name":"Iron Ivy","level":10,"target":5},"arena":{"frictionMult":1.27,"sandMult":4.48,"windX":-4,"windY":0,"cupR":10},"hole":{"name":"Dogleg Bank","par":3,"poly":[[40,240],[40,360],[300,360],[420,240],[520,240],[520,60],[300,60],[300,240]],"walls":[[40,240,40,360],[40,360,300,360],[300,360,420,240],[420,240,520,240],[520,240,520,60],[520,60,300,60],[300,60,300,240],[40,240,300,240],[150,200,150,260]],"water":[],"sand":[[128,100,40,35]],"tee":{"x":85,"y":294},"cup":{"x":470,"y":146}}},
  {"id":93,"name":"Twin Ponds 10-3","par":5,"targetStrokes":7,"ai":{"name":"Bunker Ben","level":10,"target":5},"arena":{"frictionMult":1.27,"sandMult":4.48,"windX":0,"windY":3,"cupR":10},"hole":{"name":"Twin Ponds","par":3,"poly":[[40,60],[520,60],[520,340],[40,340]],"walls":[[40,60,520,60],[520,60,520,340],[520,340,40,340],[40,340,40,60]],"water":[[240,100,90,140],[240,284,90,56]],"sand":[[276,184,50,40]],"tee":{"x":103,"y":256},"cup":{"x":457,"y":268}}},
  {"id":94,"name":"Serpentine 10-4","par":6,"targetStrokes":8,"ai":{"name":"Eagle Eve","level":10,"target":7},"arena":{"frictionMult":1.27,"sandMult":4.48,"windX":4,"windY":-3,"cupR":10},"hole":{"name":"Serpentine","par":4,"poly":[[40,60],[520,60],[520,370],[40,370]],"walls":[[40,60,520,60],[520,60,520,370],[520,370,40,370],[40,370,40,60],[40,280,440,280],[120,160,520,160],[170,200,170,260]],"water":[[252,260,50,50]],"sand":[],"tee":{"x":67,"y":325},"cup":{"x":103,"y":110}}},
  {"id":95,"name":"Bunker Alley 10-5","par":4,"targetStrokes":6,"ai":{"name":"Wind Walt","level":10,"target":4},"arena":{"frictionMult":1.27,"sandMult":4.48,"windX":8,"windY":0,"cupR":10},"hole":{"name":"Bunker Alley","par":2,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60]],"water":[[360,70,160,100]],"sand":[[185,75,55,55],[150,150,120,55],[152,100,40,35]],"tee":{"x":85,"y":120},"cup":{"x":290,"y":108}}},
  {"id":96,"name":"Pinch Point 10-6","par":4,"targetStrokes":6,"ai":{"name":"Pro Paige","level":10,"target":4},"arena":{"frictionMult":1.27,"sandMult":4.48,"windX":-8,"windY":3,"cupR":10},"hole":{"name":"Pinch Point","par":2,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60],[240,60,340,160],[240,360,340,260],[190,200,190,260]],"water":[],"sand":[],"tee":{"x":103,"y":210},"cup":{"x":462,"y":210}}},
  {"id":97,"name":"Sand Trap 10-7","par":4,"targetStrokes":6,"ai":{"name":"Ace Aria","level":10,"target":5},"arena":{"frictionMult":1.27,"sandMult":4.48,"windX":-4,"windY":-3,"cupR":10},"hole":{"name":"Sand Trap","par":2,"poly":[[40,80],[520,80],[520,340],[40,340]],"walls":[[40,80,520,80],[520,80,520,340],[520,340,40,340],[40,340,40,80]],"water":[[252,260,50,50]],"sand":[[200,100,160,80],[200,240,160,80]],"tee":{"x":82,"y":216},"cup":{"x":478,"y":204}}},
  {"id":98,"name":"Island Hop 10-8","par":5,"targetStrokes":7,"ai":{"name":"Legend Leo","level":10,"target":5},"arena":{"frictionMult":1.27,"sandMult":4.48,"windX":0,"windY":0,"cupR":10},"hole":{"name":"Island Hop","par":3,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60],[210,200,210,260]],"water":[[170,60,60,120],[330,240,60,120]],"sand":[[250,170,60,60],[176,100,40,35]],"tee":{"x":90,"y":306},"cup":{"x":470,"y":114}}},
  {"id":99,"name":"Long Corridor 10-9","par":4,"targetStrokes":6,"ai":{"name":"Master Max","level":10,"target":4},"arena":{"frictionMult":1.27,"sandMult":4.48,"windX":4,"windY":3,"cupR":10},"hole":{"name":"Long Corridor","par":2,"poly":[[40,160],[520,160],[520,260],[40,260]],"walls":[[40,160,520,160],[520,160,520,260],[520,260,40,260],[40,260,40,160],[200,160,200,200],[360,220,360,260]],"water":[],"sand":[[260,170,40,30]],"tee":{"x":88,"y":216},"cup":{"x":472,"y":204}}},
  {"id":100,"name":"The Fork 10-10","par":5,"targetStrokes":7,"ai":{"name":"Rookie Bot","level":10,"target":6},"arena":{"frictionMult":1.27,"sandMult":4.48,"windX":8,"windY":-3,"cupR":10},"hole":{"name":"The Fork","par":3,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60],[180,140,380,140],[180,140,180,280],[380,140,380,280],[230,200,230,260]],"water":[[200,160,160,100]],"sand":[],"tee":{"x":82,"y":222},"cup":{"x":478,"y":198}}},
];

/* Base hole geometries for the endless generator (101+), legacy GEN_BASES. */
const GEN_BASES: readonly LegacyHole[] = [
  {"name":"Open Lane","par":2,"poly":[[60,120],[500,120],[500,290],[60,290]],"walls":[[60,120,500,120],[500,120,500,290],[500,290,60,290],[60,290,60,120],[280,120,280,178],[280,232,280,290]],"water":[],"sand":[],"tee":{"x":105,"y":205},"cup":{"x":455,"y":205}},
  {"name":"Dogleg Bank","par":3,"poly":[[40,240],[40,360],[300,360],[420,240],[520,240],[520,60],[300,60],[300,240]],"walls":[[40,240,40,360],[40,360,300,360],[300,360,420,240],[420,240,520,240],[520,240,520,60],[520,60,300,60],[300,60,300,240],[40,240,300,240]],"water":[],"sand":[],"tee":{"x":85,"y":300},"cup":{"x":470,"y":140}},
  {"name":"Twin Ponds","par":3,"poly":[[40,60],[520,60],[520,340],[40,340]],"walls":[[40,60,520,60],[520,60,520,340],[520,340,40,340],[40,340,40,60]],"water":[[240,100,90,140],[240,284,90,56]],"sand":[],"tee":{"x":95,"y":262},"cup":{"x":465,"y":262}},
  {"name":"Serpentine","par":4,"poly":[[40,60],[520,60],[520,370],[40,370]],"walls":[[40,60,520,60],[520,60,520,370],[520,370,40,370],[40,370,40,60],[40,280,440,280],[120,160,520,160]],"water":[],"sand":[],"tee":{"x":75,"y":325},"cup":{"x":95,"y":110}},
  {"name":"Bunker Alley","par":2,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60]],"water":[[360,70,160,100]],"sand":[[185,75,55,55],[150,150,120,55]],"tee":{"x":85,"y":120},"cup":{"x":290,"y":108}},
  {"name":"Pinch Point","par":2,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60],[240,60,340,160],[240,360,340,260]],"water":[],"sand":[],"tee":{"x":95,"y":210},"cup":{"x":470,"y":210}},
  {"name":"Sand Trap","par":2,"poly":[[40,80],[520,80],[520,340],[40,340]],"walls":[[40,80,520,80],[520,80,520,340],[520,340,40,340],[40,340,40,80]],"water":[],"sand":[[200,100,160,80],[200,240,160,80]],"tee":{"x":90,"y":210},"cup":{"x":470,"y":210}},
  {"name":"Island Hop","par":3,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60]],"water":[[170,60,60,120],[330,240,60,120]],"sand":[[250,170,60,60]],"tee":{"x":90,"y":300},"cup":{"x":470,"y":120}},
  {"name":"Long Corridor","par":2,"poly":[[40,160],[520,160],[520,260],[40,260]],"walls":[[40,160,520,160],[520,160,520,260],[520,260,40,260],[40,260,40,160],[200,160,200,200],[360,220,360,260]],"water":[],"sand":[[260,170,40,30]],"tee":{"x":80,"y":210},"cup":{"x":480,"y":210}},
  {"name":"The Fork","par":3,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60],[180,140,380,140],[180,140,180,280],[380,140,380,280]],"water":[[200,160,160,100]],"sand":[],"tee":{"x":90,"y":210},"cup":{"x":470,"y":210}},
];

/* Legacy six-hole course kept for the physics regression test. */
export const CLASSIC_HOLES: readonly GolfHole[] = [
  {"name":"Open Lane","par":2,"poly":[[60,120],[500,120],[500,290],[60,290]],"walls":[[60,120,500,120],[500,120,500,290],[500,290,60,290],[60,290,60,120],[280,120,280,178],[280,232,280,290]],"water":[],"sand":[],"tee":{"x":105,"y":205},"cup":{"x":455,"y":205}},
  {"name":"Dogleg Bank","par":3,"poly":[[40,240],[40,360],[300,360],[420,240],[520,240],[520,60],[300,60],[300,240]],"walls":[[40,240,40,360],[40,360,300,360],[300,360,420,240],[420,240,520,240],[520,240,520,60],[520,60,300,60],[300,60,300,240],[40,240,300,240]],"water":[],"sand":[],"tee":{"x":85,"y":300},"cup":{"x":470,"y":140}},
  {"name":"Twin Ponds","par":3,"poly":[[40,60],[520,60],[520,340],[40,340]],"walls":[[40,60,520,60],[520,60,520,340],[520,340,40,340],[40,340,40,60]],"water":[[240,100,90,140],[240,284,90,56]],"sand":[],"tee":{"x":95,"y":262},"cup":{"x":465,"y":262}},
  {"name":"Serpentine","par":4,"poly":[[40,60],[520,60],[520,370],[40,370]],"walls":[[40,60,520,60],[520,60,520,370],[520,370,40,370],[40,370,40,60],[40,280,440,280],[120,160,520,160]],"water":[],"sand":[],"tee":{"x":75,"y":325},"cup":{"x":95,"y":110}},
  {"name":"Bunker Alley","par":2,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60]],"water":[[360,70,160,100]],"sand":[[185,75,55,55],[150,150,120,55]],"tee":{"x":85,"y":120},"cup":{"x":290,"y":108}},
  {"name":"Pinch Point","par":2,"poly":[[40,60],[520,60],[520,360],[40,360]],"walls":[[40,60,520,60],[520,60,520,360],[520,360,40,360],[40,360,40,60],[240,60,340,160],[240,360,340,260]],"water":[],"sand":[],"tee":{"x":95,"y":210},"cup":{"x":470,"y":210}},
];

/* Scripted completions of CLASSIC_HOLES found with the legacy physics. */
export const CLASSIC_SOLUTIONS: readonly (readonly GolfShot[])[] = [
  [{"angle":0,"power":0.85}],
  [{"angle":0,"power":0.78},{"angle":322,"power":0.29}],
  [{"angle":0,"power":0.9}],
  [{"angle":0,"power":0.86},{"angle":270,"power":0.1},{"angle":180,"power":0.78},{"angle":264.3,"power":0.3}],
  [{"angle":356.6,"power":0.85}],
  [{"angle":0,"power":0.9}],
];

const AI_NAMES = [
  "Rookie Bot",
  "Caddy Chip",
  "Green Joe",
  "Putter Pam",
  "Iron Ivy",
  "Bunker Ben",
  "Eagle Eve",
  "Wind Walt",
  "Pro Paige",
  "Ace Aria",
  "Legend Leo",
  "Master Max",
];

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/** Legacy hash-based RNG: deterministic per level number. */
function seededRand(n: number): number {
  let x = (n | 0) ^ 0x6d2b79f5;
  x = Math.imul(x ^ (x >>> 15), x | 1);
  x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
}

function pickSeeded<T>(items: readonly T[], n: number): T {
  return at(items, Math.floor(seededRand(n) * items.length) % items.length);
}

/**
 * Legacy endless generator, ported 1:1: cycles the ten base holes, shifts the
 * tee/cup, adds walls, sand and water as the tier rises, and scales par,
 * friction, cup size and wind with the level number.
 */
export function generateEndless(index: number): GolfLevelData {
  const n = Math.max(101, Math.floor(index));
  const base = clone(at(GEN_BASES, (n - 101) % GEN_BASES.length));
  const tier = Math.floor((n - 101) / 10);
  const v = (n - 101) % 10;
  const dx = ((v % 3) - 1) * (6 + (n % 5));
  const dy = (Math.floor(v / 3) - 1) * (4 + (n % 3));
  base.tee = {
    x: Math.max(60, Math.min(500, base.tee.x + dx)),
    y: Math.max(80, Math.min(340, base.tee.y + dy)),
  };
  base.cup = {
    x: Math.max(60, Math.min(500, base.cup.x - dx)),
    y: Math.max(80, Math.min(340, base.cup.y - dy)),
  };
  if (tier >= 1 && base.sand.length === 0 && v % 2 === 0) base.sand.push([250 + dx, 185 + dy, 55, 40]);
  if (tier >= 2 && base.water.length === 0 && v % 3 === 0) base.water.push([255 + dx, 255, 55, 50]);
  if (v % 2 === 1) {
    const wallX = 150 + ((n * 7) % 180);
    base.walls.push([wallX, 200, wallX, 260]);
  }
  if (tier >= 3 && v % 4 === 1) base.sand.push([120 + (n % 60), 100, 40, 35]);

  const par = base.par + Math.min(3, Math.floor(tier / 2)) + (v >= 7 ? 1 : 0);
  const targetStrokes = par + 2 + (v % 4 === 0 ? 1 : 0);
  const aiTarget = Math.max(1, par + (v % 3 === 0 ? 1 : 0));
  const cupR = Math.max(9, 11 - Math.min(2, tier * 0.2));
  const frictionMult = Math.min(1.45, 1 + Math.min(tier, 10) * 0.03);
  const sandMult = Math.min(5.2, SAND_MULT_DEFAULT + Math.min(tier, 10) * 0.12);
  const windCap = Math.min(10, 4 + tier);
  const windX = ((v % 5) - 2) * Math.min(windCap, 2 + tier);
  const windY = tier >= 2 ? ((v % 3) - 1) * Math.min(4, 1 + Math.floor(tier / 2)) : 0;

  return {
    id: n,
    name: `${base.name} Endless ${n}`,
    par,
    targetStrokes,
    ai: {
      name: pickSeeded(AI_NAMES, n),
      level: Math.min(10, 1 + Math.min(tier, 8) + (v > 4 ? 1 : 0)),
      target: aiTarget,
    },
    arena: {
      frictionMult: Number(frictionMult.toFixed(2)),
      sandMult: Number(sandMult.toFixed(2)),
      windX,
      windY,
      cupR: Number(cupR.toFixed(2)),
    },
    hole: toHole(base),
  };
}

function difficultyFor(index: number): number {
  return clamp(Math.ceil(index / 10), 1, 10);
}

export const golfMiniCampaign: LevelCampaign<GolfLevelData> = defineCampaign({
  gameId: "golf-mini",
  levels: staticLevels(
    "golf-mini",
    LEGACY_LEVELS.map(toLevel),
    { difficulty: difficultyFor },
  ),
  generate(index) {
    return {
      id: `golf-mini-${index}`,
      index,
      difficulty: 10,
      data: generateEndless(index),
    };
  },
});

export function levelConfig(index: number): GolfLevelData {
  return getLevel(golfMiniCampaign, index).data;
}
